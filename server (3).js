// Сервер: реєстрація/вхід, кімнати, синхронізація відео, чат, сигналізація для голосу (WebRTC)
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const DATA = process.env.DATA_DIR || path.join(__dirname, "data");
fs.mkdirSync(DATA, { recursive: true });
const DB_URL = process.env.DATABASE_URL;
const UF = path.join(DATA, "users.json"), SF = path.join(DATA, "secret.txt");

// Сховище акаунтів: Postgres (якщо є DATABASE_URL), інакше файл
let store;
if (DB_URL) {
  const { Pool } = require("pg");
  const pool = new Pool({ connectionString: DB_URL, ssl: { rejectUnauthorized: false }, max: 4 });
  pool.on("error", (e) => console.error("Помилка бази (ігнорую):", e.message));
  const ready = pool.query("CREATE TABLE IF NOT EXISTS users (key TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL)");
  ready.then(() => console.log("База даних підключена, таблиця users готова"), (e) => console.error("НЕ ВДАЛОСЯ підключитись до бази:", e.message));
  store = {
    async get(k) { await ready; const r = await pool.query("SELECT name,salt,hash FROM users WHERE key=$1", [k]); return r.rows[0] || null; },
    async create(k, u) { await ready; const r = await pool.query("INSERT INTO users(key,name,salt,hash) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING", [k, u.name, u.salt, u.hash]); return r.rowCount === 1; },
  };
  console.log("Акаунти зберігаються в базі даних (Postgres)");
} else {
  const users = fs.existsSync(UF) ? JSON.parse(fs.readFileSync(UF, "utf8")) : {};
  store = {
    async get(k) { return users[k] || null; },
    async create(k, u) { if (users[k]) return false; users[k] = u; fs.writeFileSync(UF, JSON.stringify(users)); return true; },
  };
  console.log("Акаунти зберігаються у файлі " + UF);
}

let SECRET = process.env.SECRET;
if (!SECRET && DB_URL) SECRET = crypto.createHash("sha256").update("wp:" + DB_URL).digest("hex");
if (!SECRET) {
  if (fs.existsSync(SF)) SECRET = fs.readFileSync(SF, "utf8");
  else { SECRET = crypto.randomBytes(32).toString("hex"); fs.writeFileSync(SF, SECRET); }
}

// --- токени (підписані, без бази сесій) ---
const sign = (key, name) => {
  const body = key + "|" + name + "|" + (Date.now() + 30 * 864e5);
  return Buffer.from(body).toString("base64url") + "." + crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
};
const verify = (tok) => {
  try {
    const [p, s] = String(tok).split(".");
    const body = Buffer.from(p, "base64url").toString();
    const ok = crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
    if (s.length !== ok.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(ok))) return null;
    const [key, name, exp] = body.split("|");
    if (+exp < Date.now()) return null;
    return { key, name };
  } catch { return null; }
};
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString("hex");

// --- HTTP ---
const fails = new Map(); // простий захист від підбору пароля
function json(res, code, obj) { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); }
function body(req) {
  return new Promise((ok, no) => {
    let s = ""; req.on("data", (c) => { s += c; if (s.length > 4096) { no(); req.destroy(); } });
    req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch { no(); } });
  });
}
const rooms = new Map();
const gLog = [];            // загальний чат: останні 100 повідомлень
const allClients = new Set(); // усі, хто зараз на сайті
// Спільний улюбленець кімнати: ситість і любов повільно зменшуються з часом
function petState(room) {
  const p = room.pet, now = Date.now(), dt = (now - p.ts) / 60000;
  p.food = Math.max(0, p.food - dt * 1);
  p.love = Math.max(0, p.love - dt * 0.5);
  p.ts = now;
  return { name: p.name, love: Math.round(p.love), food: Math.round(p.food) };
}
function newCode() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let c;
  do { c = Array.from({ length: 5 }, () => a[crypto.randomInt(a.length)]).join(""); } while (rooms.has(c));
  return c;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && (req.url === "/" || req.url.startsWith("/?") || req.url.startsWith("/#"))) {
      const cands = [path.join(__dirname, "public", "index.html"), path.join(__dirname, "index.html")];
      const f = cands.find((p) => fs.existsSync(p));
      if (!f) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("Файл index.html не знайдено в репозиторії. Завантаж index.html на GitHub (в корінь або в папку public).");
      }
      const html = fs.readFileSync(f);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }
    if (req.method === "POST" && (req.url === "/api/register" || req.url === "/api/login")) {
      const ip = req.socket.remoteAddress;
      const f = fails.get(ip) || { n: 0, t: 0 };
      if (f.n >= 8 && Date.now() - f.t < 10 * 60e3) return json(res, 429, { error: "Забагато невдалих спроб. Зачекай 10 хвилин і спробуй знову." });
      const { name, password } = await body(req);
      if (typeof name !== "string" || typeof password !== "string") return json(res, 400, { error: "Заповни імʼя та пароль." });
      const key = name.trim().toLowerCase();
      if (req.url === "/api/register") {
        if (!/^[\p{L}\p{N}_.-]{2,20}$/u.test(name.trim())) return json(res, 400, { error: "Імʼя: 2–20 символів, лише літери, цифри та _ . -" });
        if (password.length < 6) return json(res, 400, { error: "Пароль занадто короткий: потрібно щонайменше 6 символів." });
        const salt = crypto.randomBytes(16).toString("hex");
        const nu = { name: name.trim(), salt, hash: hash(password, salt) };
        if (!(await store.create(key, nu))) return json(res, 409, { error: "Таке імʼя вже зайняте. Обери інше або увійди." });
        return json(res, 200, { token: sign(key, nu.name), name: nu.name });
      }
      const u = await store.get(key);
      if (!u || hash(password, u.salt) !== u.hash) {
        fails.set(ip, { n: f.n + 1, t: Date.now() });
        return json(res, 401, { error: "Невірне імʼя або пароль." });
      }
      fails.delete(ip);
      return json(res, 200, { token: sign(key, u.name), name: u.name });
    }
    if (req.method === "POST" && req.url === "/api/room") {
      const who = verify((req.headers.authorization || "").replace("Bearer ", ""));
      if (!who) return json(res, 401, { error: "Сесія закінчилась. Увійди знову." });
      const code = newCode();
      rooms.set(code, { clients: new Map(), video: null, queue: [], pet: { name: "Мурчик", love: 60, food: 70, ts: Date.now() }, created: Date.now() });
      setTimeout(() => { const r = rooms.get(code); if (r && !r.clients.size) rooms.delete(code); }, 10 * 60e3);
      return json(res, 200, { code });
    }
    json(res, 404, { error: "Сторінку не знайдено." });
  } catch (e) { if (res.headersSent) return res.end(); if (!e) return json(res, 400, { error: "Некоректний запит." }); console.error(e); json(res, 500, { error: "Помилка сервера. Спробуй ще раз за хвилину." }); }
});

// --- WebSocket ---
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16384 });
let nextId = 1;
const send = (c, o) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
const others = (room, me, o) => room.clients.forEach((c) => c !== me && send(c, o));
const all = (room, o) => room.clients.forEach((c) => send(c, o));
const fail = (ws, code, msg) => { ws.send(JSON.stringify({ t: "error", msg })); ws.close(code, "x"); };

wss.on("connection", (ws, req) => {
  const q = new URL(req.url, "http://x").searchParams;
  const who = verify(q.get("token"));
  if (!who) return fail(ws, 4401, "Сесія закінчилась. Увійди знову.");
  const room = rooms.get(String(q.get("room") || "").toUpperCase());
  if (!room) return fail(ws, 4404, "Кімнату не знайдено. Перевір код або створи нову — кімната зникає, якщо в ній нікого немає 10 хвилин.");
  if (room.clients.size >= 6) return fail(ws, 4403, "У кімнаті вже 6 людей — це максимум.");

  const me = { id: String(nextId++), name: who.name, ws, alive: true };
  room.clients.set(me.id, me);
  allClients.add(me);
  ws.on("pong", () => (me.alive = true));

  let video = null;
  if (room.video) {
    video = { ...room.video };
    if (video.playing) video.time += (Date.now() - video.ts) / 1000;
  }
  send(me, { t: "welcome", you: me.id, name: me.name, peers: [...room.clients.values()].filter((c) => c !== me).map((c) => ({ id: c.id, name: c.name })), video, queue: room.queue, pet: petState(room), g: gLog.slice(-50), online: allClients.size });
  others(room, me, { t: "join", id: me.id, name: me.name });
  allClients.forEach((c) => send(c, { t: "online", n: allClients.size }));

  ws.on("message", (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const num = (x) => (typeof x === "number" && isFinite(x) ? x : 0);
    const drive = m.src === "drive";
    if (m.t === "load" && typeof m.id === "string" && (drive ? /^[\w-]{20,80}$/ : /^[\w-]{11}$/).test(m.id)) {
      room.video = { id: m.id, src: drive ? "drive" : "yt", playing: false, time: 0, ts: Date.now() };
      others(room, me, { t: "load", id: m.id, src: room.video.src, from: me.name });
    } else if (m.t === "enqueue" && /^[\w-]{11}$/.test(m.id)) {
      if (room.queue.length >= 15) return send(me, { t: "error2", msg: "Черга повна: максимум 15 відео." });
      room.queue.push(m.id);
      all(room, { t: "queue", q: room.queue, note: me.name + " додав(-ла) відео в чергу" });
    } else if (m.t === "dequeue" && Number.isInteger(m.i) && room.queue[m.i]) {
      room.queue.splice(m.i, 1);
      all(room, { t: "queue", q: room.queue });
    } else if (m.t === "next" && room.queue.length && (!room.video || m.cur === room.video.id)) {
      const id = room.queue.shift();
      room.video = { id, src: "yt", playing: true, time: 0, ts: Date.now() };
      all(room, { t: "load", id, src: "yt", play: true, from: me.name });
      all(room, { t: "queue", q: room.queue });
    } else if (m.t === "gchat" && typeof m.text === "string" && m.text.trim()) {
      if (Date.now() - (me.lastG || 0) < 1200) return send(me, { t: "error2", msg: "Не так швидко: зачекай секунду." });
      me.lastG = Date.now();
      const e = { from: me.name, text: m.text.trim().slice(0, 200) };
      gLog.push(e); if (gLog.length > 100) gLog.shift();
      allClients.forEach((c) => send(c, { t: "gchat", from: e.from, text: e.text }));
    } else if (m.t === "count") {
      all(room, { t: "count", from: me.name });
    } else if (m.t === "pet" && ["pet", "feed", "play"].includes(m.act)) {
      if (Date.now() - (me.lastPet || 0) < 400) return;
      me.lastPet = Date.now();
      petState(room);
      const p = room.pet; let act = m.act;
      if (act === "pet") p.love = Math.min(100, p.love + 8);
      else if (act === "play") { p.love = Math.min(100, p.love + 10); p.food = Math.max(0, p.food - 4); }
      else if (p.food > 95) act = "full";
      else p.food = Math.min(100, p.food + 25);
      all(room, { t: "pet", pet: petState(room), act, from: me.name });
    } else if (m.t === "petname" && typeof m.name === "string") {
      const n = m.name.replace(/[<>]/g, "").trim().slice(0, 16);
      if (n) { room.pet.name = n; all(room, { t: "pet", pet: petState(room), act: "rename", from: me.name }); }
    } else if (m.t === "petget") {
      send(me, { t: "pet", pet: petState(room), act: "sync", from: "" });
    } else if (m.t === "hug") {
      others(room, me, { t: "hug", from: me.name });
    } else if (m.t === "state" && room.video) {
      room.video.playing = !!m.playing; room.video.time = num(m.time); room.video.ts = Date.now();
      others(room, me, { t: "state", playing: !!m.playing, time: num(m.time), why: String(m.why || "").slice(0, 8), from: me.name });
    } else if (m.t === "emoji" && typeof m.e === "string" && m.e.length <= 8) {
      all(room, { t: "emoji", e: m.e, from: me.name });
    } else if (m.t === "chat" && typeof m.text === "string" && m.text.trim()) {
      all(room, { t: "chat", text: m.text.slice(0, 300), from: me.name });
    } else if (m.t === "rtc" && room.clients.get(String(m.to))) {
      send(room.clients.get(String(m.to)), { t: "rtc", from: me.id, data: m.data });
    }
  });
  ws.on("close", () => {
    room.clients.delete(me.id);
    allClients.delete(me);
    allClients.forEach((c) => send(c, { t: "online", n: allClients.size }));
    others(room, me, { t: "leave", id: me.id, name: me.name });
    if (!room.clients.size) setTimeout(() => { const r = [...rooms].find(([, v]) => v === room); if (r && !room.clients.size) rooms.delete(r[0]); }, 10 * 60e3);
  });
});
setInterval(() => wss.clients.forEach((w) => { /* пінг, щоб не рвалось через проксі */ w.ping(); }), 30000);

process.on("unhandledRejection", (e) => console.error("Необроблена помилка:", e));
process.on("uncaughtException", (e) => console.error("Критична помилка:", e));
server.listen(PORT, "0.0.0.0", () => console.log("Працює на http://localhost:" + PORT));
