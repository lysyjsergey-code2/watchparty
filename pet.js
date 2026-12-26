// Мурчик: спільний стан кімнати. Уся логіка на сервері; час тільки серверний.
// Чисті функції (без мережі й бази), тому легко тестуються.

const MAX_LEVEL = 20;
const DAY_FISH_CAP = 300;        // ліміт рибок за добу на кімнату
const DAY_XP_CAP = 600;          // ліміт XP за дії за добу
const SLOTS = ["head", "face", "neck", "mouth", "hand"];

// ---------- Каталог (дані; щоб додати річ — додай рядок) ----------
// kind: acc (аксесуар, slot), outfit (covers = які слоти закриває), bed, toy, food, fx, bg
const ITEMS = [
  // їжа (витратна, купується на кожне годування; kibble безкоштовна)
  { id: "kibble", kind: "food", name: "Корм", emoji: "🥣", price: 0, level: 1, food: 25, love: 0, energy: 0, xp: 3 },
  { id: "milk", kind: "food", name: "Молочко", emoji: "🥛", price: 3, level: 1, food: 20, love: 4, energy: 6, xp: 4 },
  { id: "tuna", kind: "food", name: "Тунець", emoji: "🐟", price: 8, level: 2, food: 35, love: 8, energy: 0, xp: 6 },
  { id: "tangerine", kind: "food", name: "Мандаринка", emoji: "🍊", price: 4, level: 1, food: 14, love: 3, energy: 4, xp: 3 },
  { id: "olivie", kind: "food", name: "Олів'є", emoji: "🥗", price: 14, level: 2, food: 32, love: 10, energy: 6, xp: 8 },
  { id: "cake", kind: "food", name: "Тортик", emoji: "🍰", price: 20, level: 5, food: 30, love: 20, energy: 10, xp: 12 },
  // іграшки
  { id: "ball", kind: "toy", name: "М'ячик", emoji: "⚽", price: 0, level: 1, fun: 18, energy: -8, xp: 5 },
  { id: "mouse", kind: "toy", name: "Мишка", emoji: "🐭", price: 30, level: 2, fun: 24, energy: -9, xp: 6 },
  { id: "yarn", kind: "toy", name: "Клубок", emoji: "🧶", price: 40, level: 3, fun: 26, energy: -8, xp: 7 },
  { id: "bellball", kind: "toy", name: "Дзвінкий м'яч", emoji: "🔔", price: 50, level: 4, fun: 28, energy: -10, xp: 8 },
  { id: "laser", kind: "toy", name: "Лазерна точка", emoji: "🔴", price: 80, level: 5, fun: 34, energy: -14, xp: 10 },
  { id: "plush", kind: "toy", name: "Плюшева рибка", emoji: "🧸", price: 120, level: 7, fun: 38, energy: -10, xp: 12 },
  // ліжечка (bonus = множник відновлення сну)
  { id: "bed_pillow", kind: "bed", name: "Подушка", emoji: "🛏️", price: 0, level: 1, bonus: 1.0 },
  { id: "bed_basket", kind: "bed", name: "Кошик", emoji: "🧺", price: 80, level: 3, bonus: 1.3 },
  { id: "bed_tent", kind: "bed", name: "Намет", emoji: "⛺", price: 160, level: 6, bonus: 1.6 },
  { id: "bed_castle", kind: "bed", name: "Замок", emoji: "🏰", price: 400, level: 10, bonus: 2.0 },
  // аксесуари
  { id: "bow", kind: "acc", slot: "neck", name: "Бантик", emoji: "🎀", price: 15, level: 1 },
  { id: "glasses_round", kind: "acc", slot: "face", name: "Круглі окуляри", emoji: "👓", price: 20, level: 1 },
  { id: "bell_collar", kind: "acc", slot: "neck", name: "Нашийник з дзвіночком", emoji: "🔔", price: 25, level: 2 },
  { id: "hat_party", kind: "acc", slot: "head", name: "Святковий ковпак", emoji: "🎉", price: 30, level: 2 },
  { id: "flower", kind: "acc", slot: "head", name: "Квітка", emoji: "🌼", price: 35, level: 3 },
  { id: "glasses_sun", kind: "acc", slot: "face", name: "Сонцезахисні окуляри", emoji: "🕶️", price: 60, level: 3 },
  { id: "scarf", kind: "acc", slot: "neck", name: "Шарфик", emoji: "🧣", price: 50, level: 4 },
  { id: "headphones", kind: "acc", slot: "head", name: "Навушники", emoji: "🎧", price: 90, level: 5 },
  { id: "butterfly", kind: "acc", slot: "face", name: "Метелик на носі", emoji: "🦋", price: 75, level: 2 },
  { id: "wreath", kind: "acc", slot: "head", name: "Вінок із квітів", emoji: "🌸", price: 85, level: 3 },
  { id: "scarf_snow", kind: "acc", slot: "neck", name: "Шарф зі сніжинками", emoji: "🧣", price: 65, level: 2 },
  { id: "glasses_deal", kind: "acc", slot: "face", name: "Мем-окуляри «Deal with it»", emoji: "😎", price: 140, level: 4 },
  { id: "gold_chain", kind: "acc", slot: "neck", name: "Золотий ланцюг", emoji: "⛓️", price: 260, level: 8 },
  { id: "garland", kind: "acc", slot: "neck", name: "Гірлянда", emoji: "💡", price: 45, level: 2 },
  { id: "hat_santa", kind: "acc", slot: "head", name: "Шапка Діда Мороза", emoji: "🎅", price: 70, level: 2 },
  { id: "hat_deer", kind: "acc", slot: "head", name: "Рогі оленя", emoji: "🦌", price: 90, level: 3 },
  { id: "beer_lviv", kind: "acc", slot: "hand", name: "Львівське різдвяне", emoji: "🍺", price: 120, level: 3 },
  { id: "champagne", kind: "acc", slot: "hand", name: "Шампанське", emoji: "🍾", price: 160, level: 5 },
  { id: "cigar", kind: "acc", slot: "mouth", name: "Сигара", emoji: "🚬", price: 600, level: 12 },
  { id: "crown", kind: "acc", slot: "head", name: "Корона", emoji: "👑", price: 200, level: 7 },
  // костюми (закривають слоти; аксесуари в цих слотах зберігаються й повертаються після зняття)
  { id: "out_pirate", kind: "outfit", name: "Пірат", emoji: "🏴‍☠️", price: 150, level: 4, covers: ["head", "face", "neck"] },
  { id: "out_chef", kind: "outfit", name: "Шеф-кухар", emoji: "👨‍🍳", price: 180, level: 5, covers: ["head"] },
  { id: "out_ninja", kind: "outfit", name: "Ніндзя", emoji: "🥷", price: 220, level: 6, covers: ["head", "face"] },
  { id: "out_astro", kind: "outfit", name: "Космонавт", emoji: "🧑‍🚀", price: 300, level: 8, covers: ["head", "face", "neck"] },
  { id: "out_hero", kind: "outfit", name: "Супергерой", emoji: "🦸", price: 350, level: 9, covers: ["neck", "face"] },
  { id: "out_santa", kind: "outfit", name: "Дід Мороз", emoji: "🎅", price: 260, level: 6, covers: ["head", "neck"] },
  { id: "out_sweater", kind: "outfit", name: "Новорічний светр", emoji: "🧶", price: 140, level: 2, covers: ["neck"] },
  { id: "out_soldier", kind: "outfit", name: "Ветеран", emoji: "🪖", price: 320, level: 7, covers: ["head", "neck"] },
  { id: "out_king", kind: "outfit", name: "Король", emoji: "🤴", price: 450, level: 10, covers: ["head", "neck"] },
  // ефекти та фони
  { id: "fx_hearts", kind: "fx", name: "Сердечка", emoji: "💖", price: 60, level: 3 },
  { id: "fx_stars", kind: "fx", name: "Зірки", emoji: "✨", price: 100, level: 5 },
  { id: "fx_confetti", kind: "fx", name: "Конфеті", emoji: "🎊", price: 120, level: 6 },
  { id: "fx_snow", kind: "fx", name: "Сніг", emoji: "❄️", price: 90, level: 2 },
  { id: "fx_fireworks", kind: "fx", name: "Салют", emoji: "🎆", price: 180, level: 6 },
  { id: "fx_aura", kind: "fx", name: "Сяйво", emoji: "🌟", price: 300, level: 9 },
  { id: "bg_cozy", kind: "bg", name: "Затишна вітальня", emoji: "🛋️", price: 0, level: 1 },
  { id: "bg_newyear", kind: "bg", name: "Новорічна ніч", emoji: "🎄", price: 110, level: 2 },
  { id: "bg_meadow", kind: "bg", name: "Галявина", emoji: "🌼", price: 80, level: 2 },
  { id: "bg_mug", kind: "bg", name: "Поліцейське фото", emoji: "🚨", price: 160, level: 4 },
  { id: "bg_boom", kind: "bg", name: "Епічний вибух", emoji: "💥", price: 300, level: 7 },
  { id: "bg_sunset", kind: "bg", name: "Захід у полі", emoji: "🌅", price: 120, level: 3 },
  { id: "bg_xmas", kind: "bg", name: "Різдво біля каміна", emoji: "🎁", price: 130, level: 2 },
  { id: "bg_front", kind: "bg", name: "Воєнне кіно", emoji: "🎖️", price: 220, level: 6 },
  { id: "bg_nuke", kind: "bg", name: "Повний апокаліпсис", emoji: "🔥", price: 450, level: 10 },
  { id: "bg_space", kind: "bg", name: "Космос", emoji: "🌌", price: 150, level: 5 },
  { id: "bg_beach", kind: "bg", name: "Пляж", emoji: "🏖️", price: 200, level: 8 },
];
const BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const FREE_START = ITEMS.filter((i) => i.price === 0 && i.kind !== "food").map((i) => i.id); // ball, bed_pillow, bg_cozy

// ---------- Рівні ----------
const xpNeed = (lvl) => 60 * lvl;                  // скільки XP треба, щоб піднятись з lvl на lvl+1
function levelOf(xp) { let l = 1, left = xp; while (l < MAX_LEVEL && left >= xpNeed(l)) { left -= xpNeed(l); l++; } return { level: l, into: l >= MAX_LEVEL ? 0 : left, need: l >= MAX_LEVEL ? 0 : xpNeed(l) }; }

// ---------- Створення / міграція ----------
function newPet(now, old) {
  const p = {
    v: 2, name: (old && old.name) || "Мурчик", xp: 0, fish: 20,
    food: (old && old.food != null) ? old.food : 70, love: (old && old.love != null) ? old.love : 60, energy: 80, fun: 60,
    ts: now, sleep: null,
    owned: [...FREE_START],
    acc: { head: null, face: null, neck: null, mouth: null, hand: null },
    outfit: null, bed: "bed_pillow", fx: null, bg: "bg_cozy",
    earn: { streakMs: 0, lastTick: now, pausedMs: 0, frac: 0, day: "", dayFish: 0, dayXp: 0, xpFrac: 0 },
    stat: { fed: 0, petted: 0, played: 0, slept: 0, watchSec: 0, bought: 0 },
  };
  return p;
}
function revive(data, now) {
  if (!data || typeof data !== "object") return newPet(now);
  if (data.v === 2) { const p = Object.assign(newPet(now), data); p.earn = Object.assign(newPet(now).earn, data.earn); p.acc = Object.assign({ head: null, face: null, neck: null, mouth: null, hand: null }, data.acc); p.stat = Object.assign(newPet(now).stat, data.stat); return p; }
  return newPet(now, data);
}

const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));

// ---------- Плин часу (ледачий перерахунок за серверним часом) ----------
function tick(p, now) {
  let dt = (now - p.ts) / 60000;
  if (dt <= 0) { return p; }
  dt = Math.min(dt, 60 * 24 * 3);                  // не більше 3 діб за раз
  const bonus = p.sleep ? (BY_ID[p.bed] ? BY_ID[p.bed].bonus || 1 : 1) : 0;
  if (p.sleep) {
    // сон: енергія росте, голод повільніше, нудьга повільніше
    const need = (100 - p.energy) / (2.0 * bonus);   // хвилин до повної енергії
    const sleepMin = Math.min(dt, need);
    p.energy = clamp(p.energy + sleepMin * 2.0 * bonus);
    p.food = clamp(p.food - dt * 0.2);
    p.love = clamp(p.love - dt * 0.1);
    p.fun = clamp(p.fun - dt * 0.1);
    if (p.energy >= 99.9) { p.sleep = null; p.stat.slept++; }   // прокинувся сам
  } else {
    p.food = clamp(p.food - dt * 0.6);
    p.love = clamp(p.love - dt * 0.35);
    p.fun = clamp(p.fun - dt * 0.5);
    p.energy = clamp(p.energy - dt * 0.3);
  }
  p.ts = now;
  return p;
}

function moodOf(p) {
  if (p.sleep) return "sleepy";
  if (p.love < 25) return "offended";
  if (p.food < 25) return "hungry";
  if (p.energy < 20) return "sleepy";
  if (p.fun < 40 && p.energy >= 45) return "playful";
  return "happy";
}

function effective(p) {
  const cov = new Set(p.outfit ? BY_ID[p.outfit].covers : []);
  const d = {};
  for (const s of SLOTS) d[s] = cov.has(s) ? null : p.acc[s];
  d.outfit = p.outfit; d.bed = p.bed; d.fx = p.fx; d.bg = p.bg;
  return d;
}

function rateOf(streakMs, people) {
  const m = streakMs / 60000;
  const base = m < 15 ? 1 : m < 45 ? 2 : 3;
  return base * (people >= 2 ? 1.25 : 1);
}

function publicState(p, now, extra) {
  tick(p, now);
  const L = levelOf(p.xp);
  return {
    name: p.name, mood: moodOf(p), sleeping: !!p.sleep,
    love: Math.round(p.love), food: Math.round(p.food), energy: Math.round(p.energy), fun: Math.round(p.fun),
    xp: Math.floor(p.xp), level: L.level, xpInto: Math.floor(L.into), xpNeed: L.need,
    fish: Math.floor(p.fish), owned: p.owned.slice(), equipped: { head: p.acc.head, face: p.acc.face, neck: p.acc.neck, mouth: p.acc.mouth, hand: p.acc.hand, outfit: p.outfit, bed: p.bed, fx: p.fx, bg: p.bg },
    display: effective(p),
    streakMin: Math.floor(p.earn.streakMs / 60000), fishToday: p.earn.dayFish, fishCap: DAY_FISH_CAP,
    stat: p.stat, ts: now, ...(extra || {}),
  };
}
const catalogPublic = () => ITEMS.map((i) => ({ ...i }));

// ---------- Нарахування за перегляд ----------
// ctx: { playing, active (скільки людей з живим серцебиттям), day }. Викликається раз на ~15 с.
function earn(p, ctx, now) {
  const e = p.earn;
  if (e.day !== ctx.day) { e.day = ctx.day; e.dayFish = 0; e.dayXp = 0; }
  const dt = Math.min(now - e.lastTick, 30000);      // ніколи не «наздоганяє» пропущений час
  e.lastTick = now;
  if (dt <= 0) return { fish: 0, xp: 0 };
  if (!ctx.playing || ctx.active < 1) {
    e.pausedMs += dt;
    if (e.pausedMs > 5 * 60000) e.streakMs = 0;      // пауза понад 5 хв скидає серію
    return { fish: 0, xp: 0 };
  }
  e.pausedMs = 0;
  e.streakMs += dt;
  p.stat.watchSec += dt / 1000;
  if (e.dayFish >= DAY_FISH_CAP) return { fish: 0, xp: 0, capped: true };
  e.frac += (dt / 60000) * rateOf(e.streakMs, ctx.active);
  let whole = Math.floor(e.frac);
  if (whole > 0) {
    whole = Math.min(whole, DAY_FISH_CAP - e.dayFish);
    e.frac -= Math.floor(e.frac);
    e.dayFish += whole; p.fish += whole;
  }
  const lv0 = levelOf(p.xp).level;
  e.xpFrac += dt / 120000;                           // 1 XP за 2 хв перегляду
  const wx = Math.floor(e.xpFrac);
  if (wx > 0) { e.xpFrac -= wx; p.xp += wx; }
  const lv1 = levelOf(p.xp).level;
  return { fish: whole, xp: wx, levelUp: lv1 > lv0 ? lv1 : 0, unlocked: lv1 > lv0 ? unlockedAt(lv0, lv1) : [] };
}
function unlockedAt(from, to) { return ITEMS.filter((i) => i.level > from && i.level <= to).map((i) => i.id); }

function addXp(p, amount, day) {
  const e = p.earn;
  if (e.day !== day) { e.day = day; e.dayFish = 0; e.dayXp = 0; }
  const give = Math.max(0, Math.min(amount, DAY_XP_CAP - e.dayXp));
  const lv0 = levelOf(p.xp).level;
  p.xp += give; e.dayXp += give;
  const lv1 = levelOf(p.xp).level;
  return { xp: give, levelUp: lv1 > lv0 ? lv1 : 0, unlocked: lv1 > lv0 ? unlockedAt(lv0, lv1) : [] };
}

// ---------- Дії ----------
const fail = (error) => ({ ok: false, error });
function act(p, a, now, day) {
  tick(p, now);
  const lvl = levelOf(p.xp).level;
  let gain = { xp: 0, levelUp: 0, unlocked: [] }, name = a.act, spent = 0;
  if (a.act === "wake") {
    if (!p.sleep) return fail("Мурчик не спить.");
    p.sleep = null; p.stat.slept++;
    gain = addXp(p, 0, day);
  } else if (a.act === "sleep") {
    if (p.sleep) return fail("Мурчик уже спить.");
    if (p.energy >= 75) return fail("Мурчик не хоче спати: він повний сил.");
    p.sleep = { since: now };
  } else if (p.sleep) {
    return fail("Мурчик спить. Не буди без потреби 😴");
  } else if (a.act === "pet") {
    if (p.love >= 98) { name = "petfull"; }
    else { p.love = clamp(p.love + 8); p.stat.petted++; gain = addXp(p, 2, day); }
  } else if (a.act === "feed") {
    const it = BY_ID[a.item || "kibble"];
    if (!it || it.kind !== "food") return fail("Невідома їжа.");
    if (lvl < it.level) return fail("Ця їжа відкриється з рівня " + it.level + ".");
    if (p.food > 92) { name = "full"; }
    else {
      if (p.fish < it.price) return fail("Не вистачає рибок: треба " + it.price + " 🐟.");
      p.fish -= it.price; spent = it.price;
      p.food = clamp(p.food + it.food); p.love = clamp(p.love + it.love); p.energy = clamp(p.energy + it.energy);
      p.stat.fed++; gain = addXp(p, it.xp, day);
    }
  } else if (a.act === "play") {
    const it = BY_ID[a.item || "ball"];
    if (!it || it.kind !== "toy") return fail("Невідома іграшка.");
    if (!p.owned.includes(it.id)) return fail("Спочатку купи цю іграшку.");
    if (p.energy < 12) return fail("Мурчик надто втомився для ігор. Нехай поспить.");
    if (p.food < 8) return fail("Мурчик занадто голодний для ігор.");
    p.fun = clamp(p.fun + it.fun); p.energy = clamp(p.energy + it.energy); p.food = clamp(p.food - 3); p.love = clamp(p.love + 4);
    p.stat.played++; gain = addXp(p, it.xp, day); name = "play";
    return { ok: true, act: name, item: it.id, gain, spent };
  } else return fail("Невідома дія.");
  return { ok: true, act: name, item: a.item || null, gain, spent };
}

function buy(p, id, now, day) {
  tick(p, now);
  const it = BY_ID[id];
  if (!it) return fail("Такого предмета немає.");
  if (it.kind === "food") return fail("Їжу купують під час годування.");
  if (p.owned.includes(id)) return fail("Це вже куплено.");
  const lvl = levelOf(p.xp).level;
  if (lvl < it.level) return fail("Відкриється з рівня " + it.level + ".");
  if (p.fish < it.price) return fail("Не вистачає рибок: треба " + it.price + " 🐟, є " + Math.floor(p.fish) + ".");
  p.fish -= it.price; p.owned.push(id); p.stat.bought++;
  const gain = addXp(p, Math.min(20, Math.round(it.price / 10)), day);
  return { ok: true, act: "buy", item: id, gain, spent: it.price };
}

function equip(p, id, now) {
  tick(p, now);
  const it = BY_ID[id];
  if (!it || ["food", "toy"].includes(it.kind)) return fail("Це не можна одягнути.");
  if (!p.owned.includes(id)) return fail("Спочатку купи це.");
  if (it.kind === "acc") p.acc[it.slot] = id;              // зберігається, навіть якщо костюм його зараз закриває
  else if (it.kind === "outfit") p.outfit = id;
  else if (it.kind === "bed") p.bed = id;
  else if (it.kind === "fx") p.fx = id;
  else if (it.kind === "bg") p.bg = id;
  return { ok: true, act: "equip", item: id, gain: { xp: 0, levelUp: 0, unlocked: [] }, spent: 0 };
}
function unequip(p, key, now) {
  tick(p, now);
  if (SLOTS.includes(key)) p.acc[key] = null;
  else if (key === "outfit") p.outfit = null;           // аксесуари під ним повертаються самі
  else if (key === "fx") p.fx = null;
  else return fail("Нічого знімати.");
  return { ok: true, act: "unequip", item: key, gain: { xp: 0, levelUp: 0, unlocked: [] }, spent: 0 };
}

module.exports = { ITEMS, BY_ID, MAX_LEVEL, DAY_FISH_CAP, DAY_XP_CAP, xpNeed, levelOf, newPet, revive, tick, moodOf, effective, publicState, catalogPublic, earn, addXp, act, buy, equip, unequip, rateOf };
