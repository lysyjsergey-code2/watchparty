// «Ми разом»: серія днів, події з відліком, питання дня, гра «4 в ряд». Чисті функції, без мережі.
// Стан лежить у pet.tg, тому зберігається разом із кімнатою в тій самій таблиці бази.
const QUESTIONS = [
  "Яке відео ти б переглядав(-ла) зі мною нескінченно?",
  "Що сьогодні змусило тебе усміхнутися?",
  "Куди поїдемо, якщо квитки безкоштовні й виїзд завтра?",
  "Яка моя звичка тебе найбільше смішить?",
  "Який момент із нами ти б пережив(-ла) ще раз?",
  "Яка пісня нагадує тобі про мене?",
  "Що приготуємо разом, коли побачимось?",
  "Яким було твоє перше враження про мене?",
  "Чого ти навчився(-лась) від мене?",
  "Якби ми були дуетом у фільмі, то в якому?",
  "Що для тебе ідеальний вечір удвох?",
  "Яку суперсилу ти б мені подарував(-ла)?",
  "Який мем описує тебе сьогодні?",
  "Що ти любиш у нас найбільше?",
  "Який подарунок ти запамʼятав(-ла) назавжди?",
  "Про що ти мріяв(-ла) в дитинстві?",
  "Якби Мурчик умів говорити, що б він про нас розповів?",
  "Що ми маємо спробувати разом цього року?",
  "Яка страва тебе завжди рятує в поганий день?",
  "За що ти вдячний(-на) цьому тижню?",
  "Який серіал ти готовий(-а) почати з нуля?",
  "Що б ти взяв(-ла) на безлюдний острів, крім мене?",
  "Коли ти востаннє сміявся(-лась) до сліз?",
  "Яку дрібницю я роблю, а тобі від неї тепло?",
  "Море, гори чи диван? Чому?",
  "Яке слово найкраще описує нас?",
  "Чого ти боявся(-лась) раніше, а тепер ні?",
  "Який комплімент ти хотів(-ла) б чути частіше?",
  "Що ти зробив(-ла) б із мільйоном за один день?",
  "Якою ти бачиш нашу ідеальну квартиру?",
  "Який фільм тебе розчулив найбільше?",
  "Хто з нас швидше засне під час фільму?",
  "Що ти хочеш, щоб я запитував(-ла) частіше?",
  "Який запах повертає тебе в дитинство?",
  "Яку гру ти в мене точно виграєш?",
  "Що найсмішніше сталося з нами?",
  "Яке свято ти любиш найбільше і чому?",
  "Якби ми відкрили кафе, як би воно називалося?",
  "Що тебе надихає останнім часом?",
  "Яким одним словом опишеш свій день?",
  "Який вигляд має твій ідеальний недільний ранок?",
  "Кого з відомих людей ти б запросив(-ла) на вечерю?",
  "Що ти досі не наважився(-лась) мені розповісти смішного?",
  "Яку традицію ми маємо завести?",
  "Що б ти сказав(-ла) собі пʼять років тому?",
  "Яке відео з YouTube ти памʼятаєш найдовше?",
  "За що ти любиш наш чат?",
  "Що ти візьмеш із собою в новий рік, а що залишиш?",
  "Яка їжа має бути на нашому новорічному столі?",
  "Яке побажання ти загадаєш наступним?",
];

const NEED_MS = 5 * 60000;                       // стільки разом дивитись, щоб день зарахувався
const MILES = { 3: 30, 7: 100, 14: 150, 30: 400, 100: 1000 };
const DAY_BONUS = 15, Q_BONUS = 10, GAME_BONUS = 5, GAME_PAID = 3;
const isDay = (s) => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
const num = (d) => Math.round(Date.parse(d + "T00:00:00Z") / 864e5);
const fail = (error) => ({ ok: false, error });
const clean = (s, n) => String(s).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

function get(p) {
  const t = p.tg && typeof p.tg === "object" ? p.tg : (p.tg = {});
  if (!Array.isArray(t.ev)) t.ev = [];
  if (!Array.isArray(t.hist)) t.hist = [];
  for (const k of ["streak", "best", "days"]) if (!Number.isInteger(t[k])) t[k] = 0;
  if (!t.w) t.w = { day: "", ms: 0 };
  if (!t.g) t.g = { day: "", n: 0 };
  if (typeof t.last !== "string") t.last = "";
  return t;
}
function questionOf(seed, day) {
  let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return QUESTIONS[(h + num(day)) % QUESTIONS.length];
}
function roll(t, seed, day) {
  if (t.q && t.q.day === day) return;
  if (t.q && Object.keys(t.q.a).length > 1) { t.hist.unshift({ day: t.q.day, q: t.q.text, a: Object.values(t.q.a) }); t.hist.length = Math.min(t.hist.length, 14); }
  t.q = { day, text: questionOf(seed, day), a: {} };
}
// Викликається, коли двоє чи більше різних людей дивляться разом
function watch(p, day, dt) {
  const t = get(p);
  if (t.w.day !== day) t.w = { day, ms: 0 };
  if (t.last === day) return null;
  t.w.ms += dt;
  if (t.w.ms < NEED_MS) return null;
  t.streak = t.last && num(day) - num(t.last) === 1 ? t.streak + 1 : 1;
  t.last = day; t.days++; t.best = Math.max(t.best, t.streak);
  const fish = DAY_BONUS + (MILES[t.streak] || 0);
  p.fish += fish;
  return { streak: t.streak, fish };
}
function answer(p, seed, day, key, name, text) {
  const t = get(p); roll(t, seed, day);
  const v = clean(text, 200);
  if (!v) return fail("Напиши відповідь.");
  if (t.q.a[key]) return fail("Ти вже відповів(-ла) сьогодні. Нове питання буде завтра.");
  if (Object.keys(t.q.a).length >= 6) return fail("На це питання вже відповіли шестеро.");
  t.q.a[key] = { n: name, t: v };
  const both = Object.keys(t.q.a).length === 2;
  if (both) p.fish += Q_BONUS;
  return { ok: true, both, fish: both ? Q_BONUS : 0 };
}
function addEvent(p, title, date) {
  const t = get(p), n = clean(title, 40);
  if (!n) return fail("Дай події назву.");
  if (!isDay(date) || date < "1950-01-01" || date > "2100-01-01") return fail("Обери правильну дату.");
  if (t.ev.length >= 6) return fail("Максимум 6 подій. Видали якусь стару.");
  t.nid = (t.nid || 0) + 1;
  t.ev.push({ id: t.nid, n, d: date });
  return { ok: true };
}
function delEvent(p, id) {
  const t = get(p), i = t.ev.findIndex((e) => e.id === id);
  if (i < 0) return fail("Цю подію вже видалено.");
  t.ev.splice(i, 1); return { ok: true };
}
// Стан для конкретної людини: чужі відповіді видно лише після власної
function view(p, seed, day, key) {
  const t = get(p); roll(t, seed, day);
  const mine = t.q.a[key], list = Object.values(t.q.a);
  const live = t.last && num(day) - num(t.last) <= 1;
  return {
    streak: live ? t.streak : 0, best: t.best, days: t.days, today: t.last === day,
    min: t.last === day ? 5 : t.w.day === day ? Math.min(5, Math.floor(t.w.ms / 60000)) : 0, need: 5, day,
    ev: t.ev.map((e) => ({ id: e.id, n: e.n, left: num(e.d) - num(day), d: e.d })),
    q: { text: t.q.text, mine: mine ? mine.t : null, who: list.map((x) => x.n), a: mine && list.length > 1 ? list.map((x) => ({ n: x.n, t: x.t })) : null },
    hist: t.hist.filter((h) => h.a).slice(0, 7),
  };
}

// ---------- «4 в ряд»: 7×6, стан живе в памʼяті кімнати ----------
const W = 7, H = 6;
function newGame(key, name) { return { p: [{ key, n: name }], b: Array(W * H).fill(0), turn: 0, win: 0, line: null, lastMove: -1, id: Math.random().toString(36).slice(2, 8) }; }
function joinGame(g, key, name) {
  if (g.p.length > 1) return fail("У грі вже двоє.");
  if (g.p[0].key === key) return fail("Чекаємо на другого гравця.");
  g.p.push({ key, n: name }); return { ok: true };
}
function move(g, key, col) {
  if (g.p.length < 2) return fail("Чекаємо на другого гравця.");
  if (g.win) return fail("Гру завершено.");
  const me = g.p.findIndex((x) => x.key === key);
  if (me < 0) return fail("Ти глядач у цій грі.");
  if (me !== g.turn) return fail("Зараз не твій хід.");
  if (!Number.isInteger(col) || col < 0 || col >= W) return fail("Некоректний хід.");
  let r = H - 1; while (r >= 0 && g.b[r * W + col]) r--;
  if (r < 0) return fail("Стовпчик заповнений.");
  const v = me + 1; g.b[r * W + col] = v; g.lastMove = r * W + col;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const L = [r * W + col];
    for (const s of [1, -1]) for (let k = 1; k < 4; k++) {
      const x = col + dx * k * s, y = r + dy * k * s;
      if (x < 0 || y < 0 || x >= W || y >= H || g.b[y * W + x] !== v) break;
      L.push(y * W + x);
    }
    if (L.length >= 4) { g.win = v; g.line = L; return { ok: true, end: true }; }
  }
  if (g.b.every(Boolean)) { g.win = 3; return { ok: true, end: true }; }
  g.turn = 1 - g.turn; return { ok: true };
}
function gameFish(p, day) {
  const t = get(p); if (t.g.day !== day) t.g = { day, n: 0 };
  if (t.g.n >= GAME_PAID) return 0;
  t.g.n++; p.fish += GAME_BONUS; return GAME_BONUS;
}
const gameView = (g, key) => g ? { id: g.id, names: g.p.map((x) => x.n), me: g.p.findIndex((x) => x.key === key), b: g.b, turn: g.turn, win: g.win, line: g.line, last: g.lastMove } : null;

module.exports = { QUESTIONS, NEED_MS, get, watch, answer, addEvent, delEvent, view, questionOf, newGame, joinGame, move, gameFish, gameView };
