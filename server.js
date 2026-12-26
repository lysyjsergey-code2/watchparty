// Сервер: реєстрація/вхід, кімнати, синхронізація відео, чат, сигналізація для голосу (WebRTC)
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const { WebSocketServer } = require("ws");
const P = require("./pet.js");
const T = require("./together.js");
const B = require("./bots.js");

const PORT = process.env.PORT || 3000;
const DATA = process.env.DATA_DIR || path.join(__dirname, "data");
fs.mkdirSync(DATA, { recursive: true });
const DB_URL = process.env.DATABASE_URL;
const UF = path.join(DATA, "users.json"), SF = path.join(DATA, "secret.txt");

// Сховище: Postgres (якщо є DATABASE_URL), інакше файли в папці data
const dayKey = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Kyiv" }); // 2026-12-19
let store;
if (DB_URL) {
  const { Pool } = require("pg");
  const pool = new Pool({ connectionString: DB_URL, ssl: { rejectUnauthorized: false }, max: 4 });
  pool.on("error", (e) => console.error("Помилка бази (ігнорую):", e.message));
  const q = (sql, p) => pool.query(sql, p);
  const ready = (async () => {
    await q("CREATE TABLE IF NOT EXISTS users (key TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL)");
    await q("ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now()");
    await q("CREATE TABLE IF NOT EXISTS usage (key TEXT PRIMARY KEY, name TEXT NOT NULL, seconds DOUBLE PRECISION NOT NULL DEFAULT 0)");
    await q("CREATE TABLE IF NOT EXISTS visits (day TEXT NOT NULL, key TEXT NOT NULL, PRIMARY KEY (day, key))");
    await q("CREATE TABLE IF NOT EXISTS mutes (key TEXT PRIMARY KEY, name TEXT NOT NULL, until_ms BIGINT NOT NULL)");
    await q("CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, pet JSONB NOT NULL, created_ms BIGINT NOT NULL, last_seen_ms BIGINT NOT NULL)");
    await q("CREATE TABLE IF NOT EXISTS gchat (id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL, ts TIMESTAMPTZ NOT NULL DEFAULT now())");
  })();
  ready.then(() => console.log("База даних підключена, таблиці готові"), (e) => console.error("НЕ ВДАЛОСЯ підключитись до бази:", e.message));
  let msgN = 0;
  store = {
    async get(k) { await ready; return (await q("SELECT name,salt,hash FROM users WHERE key=$1", [k])).rows[0] || null; },
    async create(k, u) { await ready; return (await q("INSERT INTO users(key,name,salt,hash) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING", [k, u.name, u.salt, u.hash])).rowCount === 1; },
    async addMsg(e) {
      await ready; await q("INSERT INTO gchat(name,text) VALUES($1,$2)", [e.from, e.text]);
      if (++msgN % 50 === 0) await q("DELETE FROM gchat WHERE ts < now() - interval '30 days' OR id <= (SELECT COALESCE(MAX(id),0) - 1000 FROM gchat)");
    },
    async recentMsgs(n) { await ready; return (await q("SELECT name,text FROM (SELECT id,name,text FROM gchat ORDER BY id DESC LIMIT $1) t ORDER BY id ASC", [n])).rows.map((r) => ({ from: r.name, text: r.text })); },
    async visit(d, k) { await ready; await q("INSERT INTO visits(day,key) VALUES($1,$2) ON CONFLICT DO NOTHING", [d, k]); },
    async addSeconds(batch) { await ready; for (const [k, v] of batch) await q("INSERT INTO usage(key,name,seconds) VALUES($1,$2,$3) ON CONFLICT (key) DO UPDATE SET seconds = usage.seconds + EXCLUDED.seconds, name = EXCLUDED.name", [k, v.name, v.sec]); },
    async setMute(k, name, until) { await ready; await q("INSERT INTO mutes(key,name,until_ms) VALUES($1,$2,$3) ON CONFLICT (key) DO UPDATE SET name=EXCLUDED.name, until_ms=EXCLUDED.until_ms", [k, name, Math.round(until)]); },
    async delMute(k) { await ready; await q("DELETE FROM mutes WHERE key=$1", [k]); },
    async allMutes() { await ready; return (await q("SELECT key,name,until_ms FROM mutes")).rows.map((r) => ({ key: r.key, name: r.name, until: Number(r.until_ms) })); },
    async getRoom(code) { await ready; const r = (await q("SELECT pet,created_ms,last_seen_ms FROM rooms WHERE code=$1", [code])).rows[0]; return r ? { pet: r.pet, created: Number(r.created_ms), last: Number(r.last_seen_ms) } : null; },
    async saveRoom(code, pet, created) { await ready; await q("INSERT INTO rooms(code,pet,created_ms,last_seen_ms) VALUES($1,$2,$3,$4) ON CONFLICT (code) DO UPDATE SET pet=EXCLUDED.pet, last_seen_ms=EXCLUDED.last_seen_ms", [code, JSON.stringify(pet), created, Date.now()]); },
    async cleanRooms(olderMs) { await ready; await q("DELETE FROM rooms WHERE last_seen_ms < $1", [Date.now() - olderMs]); },
    async top(n) { await ready; return (await q("SELECT key,name,seconds FROM usage ORDER BY seconds DESC LIMIT $1", [n])).rows; },
    async visitorsOn(d) { await ready; return (await q("SELECT count(*)::int AS c FROM visits WHERE day=$1", [d])).rows[0].c; },
    async daily(n) { await ready; return (await q("SELECT day, count(*)::int AS count FROM visits GROUP BY day ORDER BY day DESC LIMIT $1", [n])).rows; },
    async counts(d) {
      await ready;
      const one = async (sql, p) => (await q(sql, p)).rows[0].c;
      return {
        users: await one("SELECT count(*)::int AS c FROM users"),
        newToday: await one("SELECT count(*)::int AS c FROM users WHERE to_char(created_at AT TIME ZONE 'Europe/Kyiv','YYYY-MM-DD')=$1", [d]),
        messages: await one("SELECT count(*)::int AS c FROM gchat"),
        messagesToday: await one("SELECT count(*)::int AS c FROM gchat WHERE to_char(ts AT TIME ZONE 'Europe/Kyiv','YYYY-MM-DD')=$1", [d]),
        totalSeconds: await one("SELECT COALESCE(sum(seconds),0)::float AS c FROM usage"),
      };
    },
  };
  console.log("Дані зберігаються в базі даних (Postgres)");
} else {
  const users = fs.existsSync(UF) ? JSON.parse(fs.readFileSync(UF, "utf8")) : {};
  const STF = path.join(DATA, "stats.json");
  const st = fs.existsSync(STF) ? JSON.parse(fs.readFileSync(STF, "utf8")) : { usage: {}, visits: {}, msgs: [], mutes: {} };
  const saveSt = () => fs.writeFileSync(STF, JSON.stringify(st));
  const RF = path.join(DATA, "rooms.json");
  const rms = fs.existsSync(RF) ? JSON.parse(fs.readFileSync(RF, "utf8")) : {};
  const saveRms = () => fs.writeFileSync(RF, JSON.stringify(rms));
  const kyiv = (ts) => new Date(ts).toLocaleDateString("sv-SE", { timeZone: "Europe/Kyiv" });
  store = {
    async get(k) { return users[k] || null; },
    async create(k, u) { if (users[k]) return false; users[k] = { ...u, created: Date.now() }; fs.writeFileSync(UF, JSON.stringify(users)); return true; },
    async addMsg(e) { st.msgs.push({ name: e.from, text: e.text, ts: Date.now() }); if (st.msgs.length > 1000) st.msgs.splice(0, st.msgs.length - 1000); saveSt(); },
    async recentMsgs(n) { return st.msgs.slice(-n).map((x) => ({ from: x.name, text: x.text })); },
    async visit(d, k) { const a = (st.visits[d] = st.visits[d] || []); if (!a.includes(k)) { a.push(k); saveSt(); } },
    async addSeconds(batch) { batch.forEach(([k, v]) => { const u = (st.usage[k] = st.usage[k] || { name: v.name, seconds: 0 }); u.name = v.name; u.seconds += v.sec; }); saveSt(); },
    async setMute(k, name, until) { (st.mutes = st.mutes || {})[k] = { name, until }; saveSt(); },
    async delMute(k) { if (st.mutes) delete st.mutes[k]; saveSt(); },
    async allMutes() { return Object.entries(st.mutes || {}).map(([key, m]) => ({ key, name: m.name, until: m.until })); },
    async getRoom(code) { const r = rms[code]; return r ? { pet: r.pet, created: r.created, last: r.last } : null; },
    async saveRoom(code, pet, created) { rms[code] = { pet, created, last: Date.now() }; saveRms(); },
    async cleanRooms(olderMs) { const lim = Date.now() - olderMs; Object.keys(rms).forEach((k) => { if (rms[k].last < lim) delete rms[k]; }); saveRms(); },
    async top(n) { return Object.entries(st.usage).map(([key, u]) => ({ key, name: u.name, seconds: u.seconds })).sort((a, b) => b.seconds - a.seconds).slice(0, n); },
    async visitorsOn(d) { return (st.visits[d] || []).length; },
    async daily(n) { return Object.keys(st.visits).sort().reverse().slice(0, n).map((day) => ({ day, count: st.visits[day].length })); },
    async counts(d) {
      return {
        users: Object.keys(users).length,
        newToday: Object.values(users).filter((u) => u.created && kyiv(u.created) === d).length,
        messages: st.msgs.length,
        messagesToday: st.msgs.filter((m) => kyiv(m.ts) === d).length,
        totalSeconds: Object.values(st.usage).reduce((a, u) => a + u.seconds, 0),
      };
    },
  };
  console.log("Дані зберігаються у файлах у папці " + DATA);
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
// Адміни: Sergey завжди, плюс будь-які імена через ADMIN_USER (через кому)
const GUEST = "guest:"; // двокрапка заборонена в іменах, тому з акаунтами не перетнеться
const isGuest = (key) => key.startsWith(GUEST);
const ADMINS = new Set(["sergey", ...(process.env.ADMIN_USER || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean)]);

// --- облік візитів і часу на сайті ---
const seenVisit = new Set();
function markVisit(key) {
  if (isGuest(key)) return;
  const d = dayKey(), k = d + "|" + key;
  if (seenVisit.has(k)) return;
  if (seenVisit.size > 5000) seenVisit.clear();
  seenVisit.add(k);
  store.visit(d, key).catch((e) => console.error("visit:", e.message));
}
const pend = new Map(); // key -> {name, sec}: час, ще не записаний у базу
const primary = (me) => { for (const c of allClients) if (c.key === me.key) return c === me; return true; }; // кілька вкладок = один користувач
function credit(me) {
  const now = Date.now(), sec = Math.min((now - me.mark) / 1000, 660);
  me.mark = now;
  if (sec <= 0 || isGuest(me.key) || !primary(me)) return;
  const p = pend.get(me.key) || { name: me.name, sec: 0 };
  p.sec += sec; p.name = me.name; pend.set(me.key, p);
}
async function flush() {
  allClients.forEach(credit);
  if (!pend.size) return;
  const batch = [...pend]; pend.clear();
  try { await store.addSeconds(batch); }
  catch (e) { console.error("Не вдалося зберегти статистику:", e.message); batch.forEach(([k, v]) => { const p = pend.get(k) || { name: v.name, sec: 0 }; p.sec += v.sec; pend.set(k, p); }); }
}
let flushT = null;
const soonFlush = () => { clearTimeout(flushT); flushT = setTimeout(flush, 3000); };
setInterval(flush, 10 * 60e3); // рідко, щоб безкоштовна база могла «засинати»
const mutes = new Map(); // key -> {name, until}
store.allMutes().then((rows) => rows.forEach((r) => mutes.set(r.key, { name: r.name, until: r.until })), (e) => console.error("allMutes:", e.message));
function muteLeft(key) {
  const m = mutes.get(key);
  if (!m) return 0;
  if (m.until <= Date.now()) { mutes.delete(key); store.delMute(key).catch(() => {}); return 0; }
  return m.until;
}
const untilText = (u) => u >= 8e15 ? "назавжди" : "до " + new Date(u).toLocaleString("uk-UA", { timeZone: "Europe/Kyiv", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
function tellUser(key, msg) { allClients.forEach((c) => { if (c.key === key) send(c, { t: "toast", msg }); }); }
async function doMute(name, minutes) {
  const key = String(name || "").trim().toLowerCase();
  if (!key) return { error: "Вкажи імʼя акаунта." };
  if (ADMINS.has(key)) return { error: "Адміна замутити не можна." };
  const u = await store.get(key);
  if (!u) return { error: "Акаунта «" + name + "» не існує." };
  const until = minutes > 0 ? Date.now() + minutes * 60000 : 9e15;
  mutes.set(key, { name: u.name, until });
  await store.setMute(key, u.name, until);
  tellUser(key, "🔇 Адмін вимкнув тобі чат " + untilText(until));
  return { ok: true, name: u.name, until };
}
async function doUnmute(name) {
  const key = String(name || "").trim().toLowerCase();
  if (!mutes.has(key)) return { error: "Цей акаунт не в муті." };
  const nm = mutes.get(key).name;
  mutes.delete(key); await store.delMute(key);
  tellUser(key, "🔊 Адмін зняв з тебе мут");
  return { ok: true, name: nm };
}
let sumCache = { t: 0, v: null };
async function summary() {
  if (Date.now() - sumCache.t > 120000) {
    const d = dayKey(), c = await store.counts(d);
    sumCache = { t: Date.now(), v: { today: await store.visitorsOn(d), newToday: c.newToday, users: c.users } };
  }
  return { ...sumCache.v, online: onlineN(), ai: !!bots.ai };
}
const onlineN = () => new Set([...allClients].map((c) => c.key)).size;

async function topList(n) {
  const rows = await store.top(40), now = Date.now();
  const map = new Map(rows.map((r) => [r.key, { name: r.name, seconds: r.seconds }]));
  const add = (k, name, sec) => { const e = map.get(k) || { name, seconds: 0 }; e.seconds += sec; map.set(k, e); };
  pend.forEach((v, k) => add(k, v.name, v.sec));
  const seen = new Set();
  allClients.forEach((c) => { if (seen.has(c.key) || isGuest(c.key)) return; seen.add(c.key); add(c.key, c.name, (now - c.mark) / 1000); });
  return [...map.values()].sort((a, b) => b.seconds - a.seconds).slice(0, n).map((e) => ({ name: e.name, seconds: Math.round(e.seconds) }));
}
async function publicStats() {
  return { today: await store.visitorsOn(dayKey()), online: onlineN(), top: await topList(10) };
}
async function adminStats() {
  const d = dayKey(), c = await store.counts(d);
  const list = [...rooms].filter(([, r]) => r.clients.size).map(([code, r]) => ({ code, people: [...r.clients.values()].map((x) => x.name), video: r.video ? r.video.src : null }));
  return {
    day: d, users: c.users, newToday: c.newToday, today: await store.visitorsOn(d), online: onlineN(),
    roomsActive: list.length, roomsTotal: rooms.size, rooms: list,
    messages: c.messages, messagesToday: c.messagesToday,
    totalSeconds: Math.round(c.totalSeconds), daily: (await store.daily(14)).reverse(),
    top: await topList(20), uptime: Math.round(process.uptime()),
    mutes: [...mutes].filter(([k]) => muteLeft(k)).map(([, m]) => ({ name: m.name, until: m.until >= 8e15 ? null : m.until })),
  };
}

// --- HTTP ---
// Захист від підбору пароля й масових реєстрацій. На Render усі запити йдуть через проксі, тому адресу беремо із заголовка.
const hits = new Map(); // ключ -> {n, t}
const WIN = 10 * 60e3;
const clientIp = (req) => String(req.headers["x-forwarded-for"] || "").split(",")[0].trim().slice(0, 64) || req.socket.remoteAddress;
const hitN = (k) => { const h = hits.get(k); return h && Date.now() - h.t < WIN ? h.n : 0; };
const hit = (k) => { const n = hitN(k), h = hits.get(k); hits.set(k, { n: n + 1, t: n ? h.t : Date.now() }); };
setInterval(() => { const n = Date.now(); hits.forEach((h, k) => { if (n - h.t > WIN) hits.delete(k); }); }, WIN).unref();
const joinFails = new Map(); // захист від підбору кодів кімнат (за акаунтом)
function json(res, code, obj) { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); }
function body(req) {
  return new Promise((ok, no) => {
    let s = ""; req.on("data", (c) => { s += c; if (s.length > 4096) { no(); req.destroy(); } });
    req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch { no(); } });
  });
}
const rooms = new Map();
const gLog = [];            // загальний чат: останні 100 повідомлень (зберігаються в базі на 30 днів)
store.recentMsgs(100).then((r) => gLog.push(...r), (e) => console.error("recentMsgs:", e.message));
const allClients = new Set(); // усі, хто зараз на сайті
// Спільний Мурчик кімнати: стан живе на сервері (рибки, XP, речі), рахується за серверним часом
const petPub = (room, extra) => P.publicState(room.pet, Date.now(), extra);
const ROOM_TTL = 30 * 864e5;           // кімнату (разом із Мурчиком) можна відновити 30 днів після останньої активності
const dirtyRooms = new Set();
const markDirty = (code) => dirtyRooms.add(code);
const roomCode = (room) => { for (const [c, r] of rooms) if (r === room) return c; return null; };
async function flushRooms() {
  for (const code of [...dirtyRooms]) {
    dirtyRooms.delete(code);
    const r = rooms.get(code); if (!r) continue;
    P.tick(r.pet, Date.now()); packVideo(r);
    try { await store.saveRoom(code, r.pet, r.created); } catch (e) { dirtyRooms.add(code); console.error("saveRoom:", e.message); }
  }
}
setInterval(flushRooms, 20000);
store.cleanRooms(ROOM_TTL).catch(() => {});
setInterval(() => store.cleanRooms(ROOM_TTL).catch(() => {}), 24 * 3600e3);
const restoring = new Map();
// Відео й черга кімнати зберігаються разом із Мурчиком: наступного дня можна продовжити з того ж місця
// YouTube: 11 знаків; Twitch: tw:c:канал, tw:v:запис, tw:k:кліп
const okVid = (id) => typeof id === "string" && /^(?:[\w-]{11}|tw:c:[a-z0-9_]{2,25}|tw:v:\d{5,15}|tw:k:[\w-]{4,120})$/.test(id), srcOf = (id) => (id.startsWith("tw:") ? "tw" : "yt");
const nowTime = (v) => (v.playing ? v.time + (Date.now() - v.ts) / 1000 : v.time);
function packVideo(room) { room.pet.vid = room.video ? { id: room.video.id, time: Math.max(0, Math.round((room.emptyAt && room.video.playing ? room.video.time + Math.max(0, room.emptyAt - room.video.ts) / 1000 : nowTime(room.video)) * 10) / 10), p: room.video.playing && !room.emptyAt, ts: Date.now() } : null; room.pet.vq = room.queue.slice(0, 15); }
function unpackVideo(room) {
  const v = room.pet.vid, ok = okVid;
  if (v && ok(v.id)) {
    const gap = Date.now() - (Number(v.ts) || 0), live = !!v.p && gap < 120000; // короткий перезапуск сервера посеред перегляду не ставить на паузу
    room.video = { id: v.id, src: srcOf(v.id), playing: live, time: (Number(v.time) || 0) + (live ? gap / 1000 : 0), ts: Date.now() };
  }
  if (Array.isArray(room.pet.vq)) room.queue = room.pet.vq.filter(ok).slice(0, 15);
}
function makeRoom(pet, created) { return { clients: new Map(), video: null, queue: [], pet, created: created || Date.now() }; }
async function restoreRoom(code) {
  if (rooms.has(code)) return rooms.get(code);
  if (restoring.has(code)) return restoring.get(code);
  const p = (async () => {
    const rec = await store.getRoom(code);
    if (!rec || Date.now() - rec.last > ROOM_TTL) return null;
    if (rooms.has(code)) return rooms.get(code);
    const room = makeRoom(P.revive(rec.pet, Date.now()), rec.created);
    unpackVideo(room);
    rooms.set(code, room);
    return room;
  })().finally(() => restoring.delete(code));
  restoring.set(code, p);
  return p;
}
function broadcastPet(room, me, r) {
  markDirty(roomCode(room));
  all(room, { t: "pet", pet: petPub(room), act: r.act, item: r.item || null, from: me ? me.name : "", gain: r.gain || null, spent: r.spent || 0 });
}
// «Ми разом»: кожному свій вигляд, бо чужу відповідь видно лише після власної
const sendTg = (room, me) => send(me, { t: "tg", s: T.view(room.pet, room.created, dayKey(), me.key), g: T.gameView(room.game, me.key) });
function broadcastTg(room, save) { if (save) markDirty(roomCode(room)); room.clients.forEach((c) => sendTg(room, c)); }
// Нарахування рибок за перегляд: раз на 15 с, лише поки відео грає й є жива вкладка з сигналом hb
setInterval(() => {
  const now = Date.now(), day = dayKey();
  for (const [code, room] of rooms) {
    if (!room.clients.size) continue;
    const active = new Set([...room.clients.values()].filter((c) => now - (c.hb || 0) < 60000).map((c) => c.key)).size; // унікальні акаунти: друга вкладка бонус не дає
    const r = P.earn(room.pet, { playing: !!(room.video && room.video.playing), active, day }, now);
    if (active >= 2 && room.video && room.video.playing) {
      const w = T.watch(room.pet, day, 15000);
      if (w) {
        all(room, { t: "tgday", streak: w.streak, fish: w.fish }); broadcastTg(room, true);
        all(room, { t: "pet", pet: petPub(room), act: "sync", from: "" });
      }
    }
    if (r.fish > 0 || r.levelUp) { markDirty(code); all(room, { t: "pet", pet: P.publicState(room.pet, now), act: "earn", from: "", gain: { fish: r.fish, xp: r.xp, levelUp: r.levelUp, unlocked: r.unlocked } }); }
  }
}, 15000);
function newCode() {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let c;
  do { c = Array.from({ length: 5 }, () => a[crypto.randomInt(a.length)]).join(""); } while (rooms.has(c));
  return c;
}

// Статика (js, css, 3D-моделі): лише з public/, без виходу за межі папки, зі стисненням і кешем
const MIME = { ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".glb": "model/gltf-binary", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml" };
const gzCache = new Map();
function serveStatic(req, res) {
  const u = decodeURIComponent(req.url.split("?")[0]);
  const root = path.join(__dirname, "public");
  const f = path.normalize(path.join(root, u));
  const ext = path.extname(f).toLowerCase();
  if (!f.startsWith(root + path.sep) || !MIME[ext] || /[\0]/.test(u)) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
  fs.stat(f, (er, st) => {
    if (er || !st.isFile()) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    const h = { "Content-Type": MIME[ext], "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": "*" };
    const gz = /\bgzip\b/.test(req.headers["accept-encoding"] || "") && [".js", ".css", ".glb", ".json", ".svg"].includes(ext) && st.size > 1024;
    fs.readFile(f, (e2, buf) => {
      if (e2) { res.writeHead(500); return res.end(); }
      if (!gz) { h["Content-Length"] = buf.length; res.writeHead(200, h); return res.end(buf); }
      const key = f + ":" + st.mtimeMs; let z = gzCache.get(key);
      if (!z) { z = require("zlib").gzipSync(buf, { level: 6 }); gzCache.set(key, z); if (gzCache.size > 80) gzCache.delete(gzCache.keys().next().value); }
      h["Content-Encoding"] = "gzip"; h["Vary"] = "Accept-Encoding"; h["Content-Length"] = z.length; res.writeHead(200, h); res.end(z);
    });
  });
}
function servePage(res, name) {
  const f = [path.join(__dirname, "public", name), path.join(__dirname, name)].find((p) => fs.existsSync(p));
  if (!f) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Файл " + name + " не знайдено в репозиторії. Завантаж його на GitHub (в корінь або в папку public).");
  }
  const html = fs.readFileSync(f);
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && /^\/(js|css|assets)\//.test(req.url)) return serveStatic(req, res);
    if (req.method === "GET" && (req.url === "/" || req.url.startsWith("/?") || req.url.startsWith("/#"))) return servePage(res, "index.html");
    if (req.method === "POST" && (req.url === "/api/register" || req.url === "/api/login")) {
      const ip = clientIp(req);
      const { name, password } = await body(req);
      if (typeof name !== "string" || typeof password !== "string") return json(res, 400, { error: "Заповни імʼя та пароль." });
      const key = name.trim().toLowerCase();
      if (req.url === "/api/register") {
        if (hitN("r|" + ip) >= 20) return json(res, 429, { error: "Забагато реєстрацій із цієї мережі. Зачекай 10 хвилин." });
        if (!/^[\p{L}\p{N}_.-]{2,20}$/u.test(name.trim())) return json(res, 400, { error: "Імʼя: 2–20 символів, лише літери, цифри та _ . -" });
        if (password.length < 6) return json(res, 400, { error: "Пароль занадто короткий: потрібно щонайменше 6 символів." });
        const salt = crypto.randomBytes(16).toString("hex");
        const nu = { name: name.trim(), salt, hash: hash(password, salt) };
        if (!(await store.create(key, nu))) return json(res, 409, { error: "Таке імʼя вже зайняте. Обери інше або увійди." });
        hit("r|" + ip); markVisit(key);
        return json(res, 200, { token: sign(key, nu.name), name: nu.name });
      }
      const kPair = "l|" + ip + "|" + key.slice(0, 24), kName = "n|" + key.slice(0, 24), kIp = "i|" + ip;
      if (hitN(kPair) >= 8 || hitN(kName) >= 40 || hitN(kIp) >= 40) return json(res, 429, { error: "Забагато невдалих спроб. Зачекай 10 хвилин і спробуй знову." });
      const u = await store.get(key);
      if (!u || hash(password, u.salt) !== u.hash) {
        hit(kPair); hit(kName); hit(kIp);
        return json(res, 401, { error: "Невірне імʼя або пароль." });
      }
      hits.delete(kPair);
      markVisit(key);
      return json(res, 200, { token: sign(key, u.name), name: u.name });
    }
    // Гість за запрошенням: лише імʼя, без пароля. Акаунт у базі не створюється.
    if (req.method === "POST" && req.url === "/api/guest") {
      const ip = clientIp(req), { name, room: rc } = await body(req);
      if (hitN("g|" + ip) >= 30) return json(res, 429, { error: "Забагато спроб із цієї мережі. Зачекай 10 хвилин." });
      hit("g|" + ip);
      const nm = String(name || "").trim(), code = String(rc || "").toUpperCase();
      if (!/^[\p{L}\p{N}_.-]{2,20}$/u.test(nm)) return json(res, 400, { error: "Імʼя: 2–20 символів, лише літери, цифри та _ . -" });
      if (!/^[A-Z0-9]{5}$/.test(code) || !(await restoreRoom(code))) return json(res, 404, { error: "Кімнату не знайдено. Попроси нове посилання." });
      const shown = nm + " (гість)";
      return json(res, 200, { token: sign(GUEST + crypto.randomBytes(9).toString("hex"), shown), name: shown, guest: true });
    }
    if (req.method === "POST" && req.url === "/api/room") {
      const who = verify((req.headers.authorization || "").replace("Bearer ", ""));
      if (!who) return json(res, 401, { error: "Сесія закінчилась. Увійди знову." });
      if (isGuest(who.key)) return json(res, 403, { error: "Щоб мати свою кімнату й Мурчика, створи акаунт. Це 10 секунд." });
      const code = newCode();
      const room = makeRoom(P.newPet(Date.now()));
      rooms.set(code, room);
      await store.saveRoom(code, room.pet, room.created);
      setTimeout(() => { const r = rooms.get(code); if (r && !r.clients.size) rooms.delete(code); }, 10 * 60e3);
      return json(res, 200, { code });
    }
    if (req.method === "GET" && (req.url === "/admin" || req.url.startsWith("/admin?"))) return servePage(res, "admin.html");
    if (req.method === "GET" && req.url === "/api/stats") {
      if (!verify((req.headers.authorization || "").replace("Bearer ", ""))) return json(res, 401, { error: "Сесія закінчилась. Увійди знову." });
      return json(res, 200, await publicStats());
    }
    if (req.url.startsWith("/api/admin/")) {
      const who = verify((req.headers.authorization || "").replace("Bearer ", ""));
      if (!who) return json(res, 401, { error: "Спочатку увійди на головній сторінці сайту, потім онови цю сторінку." });
      if (!ADMINS.has(who.key)) return json(res, 403, { error: "У акаунта «" + who.name + "» немає доступу до адмінки." });
      if (req.method === "GET" && req.url === "/api/admin/stats") return json(res, 200, await adminStats());
      if (req.method === "POST" && (req.url === "/api/admin/mute" || req.url === "/api/admin/unmute")) {
        const b = await body(req);
        const mins = Math.min(Math.max(Number(b.minutes) || 0, 0), 525600);
        const r = req.url.endsWith("/unmute") ? await doUnmute(b.name) : await doMute(b.name, mins);
        return json(res, r.error ? 400 : 200, r);
      }
    }
    if (req.method === "GET" && req.url === "/api/summary") return json(res, 200, await summary());
    json(res, 404, { error: "Сторінку не знайдено." });
  } catch (e) { if (res.headersSent) return res.end(); if (!e) return json(res, 400, { error: "Некоректний запит." }); console.error(e); json(res, 500, { error: "Помилка сервера. Спробуй ще раз за хвилину." }); }
});

// --- Персонажі чату (боти): завжди з позначкою bot, у базу й статистику не потрапляють ---
const bots = B.create({ ai: require("./bots_ai.js").create({ key: process.env.GROQ_API_KEY, models: process.env.GROQ_MODELS, url: process.env.GROQ_URL, perDay: process.env.GROQ_PER_DAY }) });
const botGlobal = {
  typing: (who) => allClients.forEach((c) => send(c, { t: "gtype", who })),
  say: (who, text, to) => { gLog.push({ from: who, text, bot: 1 }); if (gLog.filter((x) => x.bot).length > 30) gLog.splice(gLog.findIndex((x) => x.bot), 1); if (gLog.length > 100) gLog.shift(); allClients.forEach((c) => send(c, { t: "gchat", from: who, text, bot: 1, to: to || "" })); },
};
const botRoom = (room) => ({ priv: 1, typing: () => {}, say: (who, text) => all(room, { t: "chat", from: who, text, bot: 1 }) });
setInterval(() => { const n = Date.now(); bots.tick(botGlobal, [...allClients].filter((c) => n - (c.hb || 0) < 60000).length); }, 3000);

// --- WebSocket ---
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16384 });
let nextId = 1;
const send = (c, o) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
const others = (room, me, o) => room.clients.forEach((c) => c !== me && send(c, o));
const all = (room, o) => room.clients.forEach((c) => send(c, o));
const fail = (ws, code, msg) => { ws.send(JSON.stringify({ t: "error", msg })); ws.close(code, "x"); };

wss.on("connection", async (ws, req) => {
  const q = new URL(req.url, "http://x").searchParams;
  const who = verify(q.get("token"));
  if (!who) return fail(ws, 4401, "Сесія закінчилась. Увійди знову.");
  const code = String(q.get("room") || "").toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(code)) return fail(ws, 4404, "Кімнату не знайдено. Перевір код або створи нову.");
  const jf = joinFails.get(who.key) || { n: 0, t: 0 };
  if (jf.n >= 10 && Date.now() - jf.t < 10 * 60e3) return fail(ws, 4429, "Забагато невдалих спроб знайти кімнату. Зачекай 10 хвилин.");
  let room;
  try { room = rooms.get(code) || (await restoreRoom(code)); } catch (e) { console.error("restoreRoom:", e.message); return fail(ws, 4500, "Тимчасова помилка. Спробуй ще раз за хвилину."); }
  if (!room) { joinFails.set(who.key, { n: (Date.now() - jf.t < 10 * 60e3 ? jf.n : 0) + 1, t: Date.now() }); return fail(ws, 4404, "Кімнату не знайдено. Перевір код або створи нову (кімнати зберігаються 30 днів після останнього візиту)."); }
  if (ws.readyState !== 1) return;
  if (room.clients.size >= 6) return fail(ws, 4403, "У кімнаті вже 6 людей — це максимум.");

  // усі виходили довше ніж на 20 с: відео чекає там, де його залишили
  if (!room.clients.size && room.emptyAt) {
    if (room.video && room.video.playing && Date.now() - room.emptyAt > 20000) room.video = { ...room.video, playing: false, time: room.video.time + Math.max(0, room.emptyAt - room.video.ts) / 1000, ts: Date.now() };
    room.emptyAt = 0;
  }
  const me = { id: String(nextId++), name: who.name, key: who.key, ws, alive: true, mark: Date.now() };
  room.clients.set(me.id, me);
  allClients.add(me);
  markVisit(me.key);
  ws.on("pong", () => (me.alive = true));

  let video = null;
  if (room.video) {
    video = { ...room.video };
    if (video.playing) video.time += (Date.now() - video.ts) / 1000;
  }
  send(me, { t: "welcome", you: me.id, name: me.name, peers: [...room.clients.values()].filter((c) => c !== me).map((c) => ({ id: c.id, name: c.name })), video, queue: room.queue, pet: petPub(room), cat: P.catalogPublic(), g: gLog.slice(-50), online: onlineN(), ai: !!bots.ai, admin: ADMINS.has(me.key), guest: isGuest(me.key) });
  bots.arrive(me.key);
  sendTg(room, me);
  others(room, me, { t: "join", id: me.id, name: me.name });
  allClients.forEach((c) => send(c, { t: "online", n: onlineN() }));

  ws.on("message", (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const num = (x) => (typeof x === "number" && isFinite(x) ? x : 0);
    const guardMute = () => { const u = muteLeft(me.key); if (!u) return false; send(me, { t: "error2", msg: "Тебе замутили в чатах " + untilText(u) + "." }); return true; };
    if (m.t === "load" && m.src !== "drive" && okVid(m.id)) {
      room.video = { id: m.id, src: srcOf(m.id), playing: false, time: 0, ts: Date.now() };
      others(room, me, { t: "load", id: m.id, src: room.video.src, from: me.name });
    } else if (m.t === "enqueue" && okVid(m.id)) {
      if (room.queue.length >= 15) return send(me, { t: "error2", msg: "Черга повна: максимум 15 відео." });
      room.queue.push(m.id);
      all(room, { t: "queue", q: room.queue, note: me.name + " додав(-ла) відео в чергу" });
    } else if (m.t === "dequeue" && Number.isInteger(m.i) && room.queue[m.i]) {
      room.queue.splice(m.i, 1);
      all(room, { t: "queue", q: room.queue });
    } else if (m.t === "next" && room.queue.length && (!room.video || m.cur === room.video.id)) {
      const id = room.queue.shift();
      room.video = { id, src: srcOf(id), playing: true, time: 0, ts: Date.now() };
      all(room, { t: "load", id, src: srcOf(id), play: true, from: me.name });
      all(room, { t: "queue", q: room.queue });
    } else if ((m.t === "mute" || m.t === "unmute") && ADMINS.has(me.key)) {
      const mins = Math.min(Math.max(Number(m.minutes) || 0, 0), 525600);
      (m.t === "mute" ? doMute(m.name, mins) : doUnmute(m.name)).then((r) => send(me, { t: "toast", msg: r.error || (m.t === "mute" ? "🔇 " + r.name + " замучено " + untilText(r.until) : "🔊 Мут знято з " + r.name) }));
    } else if (m.t === "gchat" && typeof m.text === "string" && m.text.trim()) {
      if (isGuest(me.key)) return send(me, { t: "error2", msg: "Загальний чат лише для тих, хто має акаунт." });
      if (guardMute()) return;
      if (Date.now() - (me.lastG || 0) < 1200) return send(me, { t: "error2", msg: "Не так швидко: зачекай секунду." });
      me.lastG = Date.now();
      const cmdB = /^\/боти\s+(стоп|старт)$/i.exec(m.text.trim());
      if (cmdB && ADMINS.has(me.key)) { bots.set(cmdB[1].toLowerCase() === "старт"); return send(me, { t: "toast", msg: bots.on ? "🤖 Боти знову в чаті" : "🤖 Боти замовкли" }); }
      if (/^\/боти$/i.test(m.text.trim()) && ADMINS.has(me.key)) { const a = bots.ai; return send(me, { t: "toast", msg: !a ? "🤖 ШІ вимкнено: немає GROQ_API_KEY" : "🤖 ШІ: " + a.spent + " з " + a.perDay + " запитів за добу, моделі " + a.models + (a.err ? ", остання помилка: " + a.err : "") }); }
      const cmdS = /^\/боти\s+(чемно|мат)$/i.exec(m.text.trim());
      if (cmdS && ADMINS.has(me.key)) { const v = bots.swear(cmdS[1].toLowerCase() === "мат"); return send(me, { t: "toast", msg: v ? "🤖 Боти знову без цензури" : "🤖 Боти більше не лаються" }); }
      const e = { from: me.name, text: m.text.trim().slice(0, 200) };
      gLog.push(e); if (gLog.length > 100) gLog.shift();
      store.addMsg(e).catch((er) => console.error("addMsg:", er.message));
      allClients.forEach((c) => send(c, { t: "gchat", from: e.from, text: e.text }));
      bots.human(botGlobal, me.name, e.text, () => { // загадка дня: рибки раз на добу на кімнату
        if (room.pet.egg === dayKey()) return 0;
        room.pet.egg = dayKey(); room.pet.fish += 25; markDirty(code);
        all(room, { t: "pet", pet: petPub(room), act: "sync", from: "" }); all(room, { t: "toast", msg: "🔎 Загадку відгадано! +25 🐟 для Мурчика" }); return 25;
      });
    } else if (m.t === "count") {
      all(room, { t: "count", from: me.name });
    } else if ((m.t === "petact" || m.t === "pet") && ["pet", "feed", "play", "sleep", "wake"].includes(m.act)) {
      if (Date.now() - (me.lastPet || 0) < 500) return;
      me.lastPet = Date.now();
      const item = typeof m.item === "string" ? m.item.slice(0, 24) : undefined;
      const r = P.act(room.pet, { act: m.act, item }, Date.now(), dayKey());
      if (!r.ok) return send(me, { t: "error2", msg: r.error });
      broadcastPet(room, me, r);
    } else if (m.t === "shop" && typeof m.id === "string") {
      if (Date.now() - (me.lastPet || 0) < 500) return;
      me.lastPet = Date.now();
      const r = P.buy(room.pet, m.id.slice(0, 24), Date.now(), dayKey());
      if (!r.ok) return send(me, { t: "error2", msg: r.error });
      broadcastPet(room, me, r);
    } else if ((m.t === "equip" || m.t === "unequip") && typeof m.id === "string") {
      if (Date.now() - (me.lastPet || 0) < 300) return;
      me.lastPet = Date.now();
      const r = m.t === "equip" ? P.equip(room.pet, m.id.slice(0, 24), Date.now()) : P.unequip(room.pet, m.id.slice(0, 24), Date.now());
      if (!r.ok) return send(me, { t: "error2", msg: r.error });
      broadcastPet(room, me, r);
    } else if (m.t === "hb") {
      if (m.vis !== false) me.hb = Date.now();
    } else if (m.t === "petname" && typeof m.name === "string") {
      const n = m.name.replace(/[<>]/g, "").trim().slice(0, 16);
      if (n) { room.pet.name = n; broadcastPet(room, me, { act: "rename" }); }
    } else if (m.t === "petget") {
      send(me, { t: "pet", pet: petPub(room), act: "sync", from: "" });
    } else if (m.t === "tgget") {
      if (Date.now() - (me.lastTgGet || 0) < 1000) return;
      me.lastTgGet = Date.now(); sendTg(room, me);
    } else if (["tgans", "tgadd", "tgdel", "game"].includes(m.t)) {
      if (m.t !== "game" && guardMute()) return;
      if (Date.now() - (me.lastTg || 0) < 250) return;
      me.lastTg = Date.now();
      let r, fish = 0;
      if (m.t === "tgans") { r = T.answer(room.pet, room.created, dayKey(), me.key, me.name, m.text || ""); fish = r.fish || 0; if (r.ok) others(room, me, { t: "tgnote", msg: r.both ? "💬 " + me.name + " теж відповів(-ла)! Дивіться відповіді" : "❓ " + me.name + " відповів(-ла) на питання дня. Твоя черга" }); }
      else if (m.t === "tgadd") r = T.addEvent(room.pet, m.title || "", m.date);
      else if (m.t === "tgdel") r = T.delEvent(room.pet, m.id);
      else if (m.act === "new") {
        const g = room.game, busy = g && !g.win && g.p.length > 1 && [...room.clients.values()].some((c) => c.key !== me.key && g.p.some((x) => x.key === c.key));
        if (busy && !g.p.some((x) => x.key === me.key)) r = { ok: false, error: "Зараз грають інші. Дочекайся кінця партії." };
        else {
          const prev = g && g.win && g.p.length > 1 ? g.p : null;
          room.game = T.newGame(me.key, me.name); r = { ok: true };
          const o = prev && prev.find((x) => x.key !== me.key);
          if (o && prev.some((x) => x.key === me.key) && [...room.clients.values()].some((c) => c.key === o.key)) T.joinGame(room.game, o.key, o.n);
          others(room, me, { t: "tgnote", msg: "🎮 " + me.name + " кличе в «4 в ряд»", game: true });
        }
      } else if (m.act === "join" && room.game) r = T.joinGame(room.game, me.key, me.name);
      else if (m.act === "move" && room.game) { r = T.move(room.game, me.key, m.col); if (r.end) fish = T.gameFish(room.pet, dayKey()); }
      else if (m.act === "quit" && room.game && (room.game.win || room.game.p.some((x) => x.key === me.key))) { room.game = null; r = { ok: true }; }
      else return;
      if (!r.ok) return send(me, { t: "error2", msg: r.error });
      broadcastTg(room, m.t !== "game" || fish > 0);
      if (fish) { all(room, { t: "pet", pet: petPub(room), act: "sync", from: "" }); all(room, { t: "toast", msg: "+" + fish + " 🐟 для Мурчика" }); }
    } else if (m.t === "hug") {
      others(room, me, { t: "hug", from: me.name });
    } else if (m.t === "state" && room.video) {
      room.video.playing = !!m.playing; room.video.time = num(m.time); room.video.ts = Date.now();
      others(room, me, { t: "state", playing: !!m.playing, time: num(m.time), why: String(m.why || "").slice(0, 8), from: me.name });
    } else if (m.t === "emoji" && typeof m.e === "string" && m.e.length <= 8) {
      all(room, { t: "emoji", e: m.e, from: me.name });
    } else if (m.t === "chat" && typeof m.text === "string" && m.text.trim()) {
      if (guardMute()) return;
      all(room, { t: "chat", text: m.text.slice(0, 300), from: me.name });
      if (Date.now() - (me.lastBot || 0) > 2500 && bots.room(botRoom(room), me.name, m.text.slice(0, 300))) me.lastBot = Date.now();
    } else if (m.t === "rtc" && room.clients.get(String(m.to))) {
      send(room.clients.get(String(m.to)), { t: "rtc", from: me.id, data: m.data });
    }
  });
  ws.on("close", () => {
    room.clients.delete(me.id);
    credit(me);
    allClients.delete(me);
    allClients.forEach((c) => { if (c.key === me.key) c.mark = Date.now(); });
    soonFlush();
    allClients.forEach((c) => send(c, { t: "online", n: onlineN() }));
    others(room, me, { t: "leave", id: me.id, name: me.name });
    if (!room.clients.size) { room.emptyAt = Date.now(); const c = roomCode(room); if (c) { markDirty(c); flushRooms(); } setTimeout(() => { const r = [...rooms].find(([, v]) => v === room); if (r && !room.clients.size) rooms.delete(r[0]); }, 10 * 60e3); }
  });
});
setInterval(() => wss.clients.forEach((w) => { /* пінг, щоб не рвалось через проксі */ w.ping(); }), 30000);

// при перезапуску Render: зберегти всі кімнати
let dying = false;
const bye = () => { if (dying) return; dying = true; [...rooms.keys()].forEach(markDirty); Promise.allSettled([flushRooms(), flush()]).then(() => process.exit(0)); setTimeout(() => process.exit(0), 8000); };
process.on("SIGTERM", bye); process.on("SIGINT", bye);
process.on("unhandledRejection", (e) => console.error("Необроблена помилка:", e));
process.on("uncaughtException", (e) => console.error("Критична помилка:", e));
server.listen(PORT, "0.0.0.0", () => console.log("Працює на http://localhost:" + PORT));
