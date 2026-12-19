/* PetUI — картка Мурчика (компактна/розгорнута), гардероб, дім, магазин.
 * Знає лише про стан із сервера (m.pet) і каталог (m.cat); усе, що змінює стан, іде на сервер через host.send().
 * 3D-сцена — окремий модуль Murchyk3D; якщо він не завантажився, показується емодзі-запасний варіант.
 */
(function (g) {
  "use strict";
  var MOOD = { happy: ["😊", "Щасливий"], hungry: ["😿", "Голодний"], sleepy: ["😴", "Сонний"], playful: ["😸", "Грайливий"], offended: ["😾", "Ображений"] };
  var KIND_LABEL = { outfit: "Костюми", acc: "Аксесуари", bed: "Ліжечка", toy: "Іграшки", fx: "Ефекти", bg: "Фони", food: "Їжа" };
  var SLOT_LABEL = { head: "Голова", face: "Обличчя", neck: "Шия" };
  var EMO_FB = { happy: "😺", hungry: "😿", sleepy: "😴", playful: "😸", offended: "😾" };

  var host = null, root = null, cat = [], byId = {}, S = null, inst = null, mode = "compact", tab = "wardrobe", shopFilter = "all", picker = null;
  var els = {}, connected = false, visible = true, tickTimer = null, busyUntil = 0, lastEvent = "", fbTimer = null, threeStatus = "idle";

  function $(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function it(id) { return byId[id] || null; }
  function lvl() { return S ? S.level : 1; }
  function owns(id) { return !!S && S.owned.indexOf(id) >= 0; }

  // ---------- каркас ----------
  function build() {
    root.innerHTML = "";
    root.className = "pc " + mode;
    var x = $("button", "pc-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Сховати улюбленця"); x.id = "petx";
    var stage = $("div", "pc-stage bg-cozy"); stage.id = "pcStage";
    var em = $("span", "pc-em", "🐱"); stage.appendChild(em);
    var spin = $("span", "pc-spin"); spin.hidden = true; stage.appendChild(spin);
    var bub = $("div", "bubble"); bub.id = "bubble"; bub.hidden = true; stage.appendChild(bub);
    var float = $("div", "pc-float"); stage.appendChild(float);
    var main = $("div", "pc-main");
    var l1 = $("div", "pc-l1"), nameB = $("button", "pc-name", "Мурчик ✏️"); nameB.type = "button"; nameB.id = "petname"; nameB.title = "Натисни, щоб перейменувати";
    var lv = $("span", "pc-lvl", "Рів. 1");
    l1.appendChild(nameB); l1.appendChild(lv);
    var l2 = $("div", "pc-l2"), mood = $("span", "pc-mood"), fish = $("span", "pc-fish", "🐟 0");
    fish.title = "Рибки: нараховуються за спільний перегляд"; l2.appendChild(mood); l2.appendChild(fish);
    var mini = $("div", "pc-mini"); l2.appendChild(mini);
    [["food", "🍖"], ["energy", "⚡"], ["fun", "🧶"]].forEach(function (p) {
      var b = $("div", "mb"); b.appendChild($("span", "", p[1])); var i = $("i"), bb = $("b"); i.appendChild(bb); b.appendChild(i); mini.appendChild(b); els["mini_" + p[0]] = bb;
    });
    var tg = $("button", "pc-toggle"); tg.type = "button"; tg.setAttribute("aria-expanded", "false"); tg.id = "pcToggle";
    main.appendChild(l1); main.appendChild(l2);
    var tick = $("div", "pc-tick"); tick.setAttribute("aria-live", "polite");
    var more = $("div", "pc-more"); more.id = "pcMore";
    root.appendChild(x); root.appendChild(stage); root.appendChild(main); root.appendChild(tg); root.appendChild(tick); root.appendChild(more);
    els = Object.assign(els, { x: x, stage: stage, em: em, spin: spin, bub: bub, float: float, name: nameB, lvl: lv, mood: mood, fish: fish, toggle: tg, tick: tick, more: more });
    nameB.onclick = rename; tg.onclick = function () { setMode(mode === "compact" ? "expanded" : "compact"); };
    stage.onclick = function (e) { if (e.target.closest("button")) return; if (inst && inst.status === "ready") return; act("pet"); };
    buildMore();
  }
  function buildMore() {
    var m = els.more; m.innerHTML = "";
    var xp = $("div", "pc-xp"); var xl = $("div", "xl"); var xs1 = $("span", "", ""), xs2 = $("span", "", ""); xl.appendChild(xs1); xl.appendChild(xs2);
    var xb = $("div", "xbar"), xi = $("b"); xb.appendChild(xi); xp.appendChild(xl); xp.appendChild(xb);
    var stats = $("div", "pc-stats");
    [["food", "🍖", "Ситість"], ["love", "❤️", "Любов"], ["energy", "⚡", "Енергія"], ["fun", "🧶", "Веселість"]].forEach(function (p) {
      var r = $("div", "sb"); r.appendChild($("span", "sl", p[1] + " " + p[2])); var i = $("i"), b = $("b"); i.appendChild(b); r.appendChild(i); var v = $("em", "sv", "0"); r.appendChild(v); stats.appendChild(r); els["st_" + p[0]] = b; els["sv_" + p[0]] = v;
    });
    var acts = $("div", "pc-acts");
    var bPet = btn("🤲 Погладити", function () { act("pet"); }), bFeed = btn("🍖 Нагодувати", function () { togglePicker("feed"); }), bPlay = btn("🧶 Пограти", function () { togglePicker("play"); }), bSleep = btn("😴 Спати", function () { act(S && S.sleeping ? "wake" : "sleep"); });
    [bPet, bFeed, bPlay, bSleep].forEach(function (b) { acts.appendChild(b); });
    var pick = $("div", "pc-picker"); pick.hidden = true;
    var tabs = $("div", "pc-tabs"); tabs.setAttribute("role", "tablist");
    [["wardrobe", "👗 Гардероб"], ["home", "🏠 Дім"], ["shop", "🛍️ Магазин"], ["stats", "📊 Стат."]].forEach(function (p) {
      var b = $("button", "pc-tab", p[1]); b.type = "button"; b.setAttribute("role", "tab"); b.dataset.tab = p[0]; b.onclick = function () { tab = p[0]; renderTab(); renderTabs(); }; tabs.appendChild(b);
    });
    var msg = $("div", "pc-msg"); msg.setAttribute("aria-live", "polite");
    var body = $("div", "pc-body");
    var warn = $("div", "pc-warn"); warn.hidden = true;
    [xp, stats, acts, pick, warn, tabs, body, msg].forEach(function (e) { m.appendChild(e); });
    els = Object.assign(els, { xpL: xs1, xpR: xs2, xpB: xi, bPet: bPet, bFeed: bFeed, bPlay: bPlay, bSleep: bSleep, picker: pick, tabs: tabs, body: body, msg: msg, warn: warn });
  }
  function btn(text, fn, cls) { var b = $("button", cls || "ghost", text); b.type = "button"; b.onclick = fn; return b; }

  var autoEquip = null;
  function camMode() { return mode === "expanded" ? "full" : "bust"; }
  // ---------- режими ----------
  function setMode(m) {
    mode = m; lsSet("wp_petmode", m);
    root.className = "pc " + mode + (S && S.sleeping ? " sleeping" : "");
    els.toggle.setAttribute("aria-expanded", m === "expanded" ? "true" : "false");
    els.toggle.textContent = ""; var tl = $("span", "tl", m === "expanded" ? "Згорнути ▴" : "Розгорнути ▾"), ts = $("span", "ts", m === "expanded" ? "▴" : "▾");
    els.toggle.appendChild(tl); els.toggle.appendChild(ts); els.toggle.setAttribute("aria-label", m === "expanded" ? "Згорнути картку Мурчика" : "Розгорнути картку Мурчика");
    els.more.hidden = m !== "expanded";
    if (m === "expanded") { renderAll(); } else { closePicker(); }
    try { document.documentElement.classList.toggle("pc-lock", m === "expanded" && window.matchMedia("(max-width:560px)").matches); } catch (e) {}
    if (inst) { inst.setCamera(camMode(), false); setTimeout(function () { inst && inst.resize(); }, 30); }
  }

  // ---------- 3D ----------
  function ensure3d() {
    if (inst || !visible || !g.Murchyk3D) { if (!g.Murchyk3D && !fbTimer) fallbackState("failed"); return; }
    try {
      inst = g.Murchyk3D.create({
        onStatus: function (s, why) { threeStatus = s; fallbackState(s, why); },
        onTap: function () { act("pet"); },
        onItem: function (id, err) { if (err) { msg("Річ «" + ((it(id) || {}).name || id) + "» не показалась на 3D-Мурчику: " + err); } }
      });
      inst.mount(els.stage);
      if (S) inst.setPet(S);
      inst.setCamera(camMode(), true);
    } catch (e) { console.error("PetUI/3D:", e); inst = null; fallbackState("failed", String(e && e.message || e)); }
  }
  function fallbackState(s, why) {
    root.dataset.three = s;
    els.spin.hidden = s !== "loading";
    els.stage.classList.toggle("has3d", s === "ready");
    if (els.warn) {
      if (s === "failed") { els.warn.hidden = false; els.warn.textContent = ""; els.warn.appendChild(document.createTextNode("3D-Мурчик не завантажився (інтернет або браузер) — показую спрощений вигляд. Усе інше працює. "));
        var r = btn("↻ Спробувати ще", function () { if (inst) { inst.retry(); } else { ensure3d(); } }, "mini ghost"); els.warn.appendChild(r); }
      else els.warn.hidden = true;
    }
  }

  // ---------- відображення ----------
  function renderAll() { if (!S) return; renderHead(); if (mode === "expanded") { renderStats(); renderTabs(); renderTab(); renderPicker(); } }
  function renderHead() {
    var mood = S.sleeping ? ["💤", "Спить"] : (MOOD[S.mood] || MOOD.happy);
    els.name.textContent = S.name + " ✏️"; els.lvl.textContent = "Рів. " + S.level; els.mood.textContent = ""; els.mood.appendChild(document.createTextNode(mood[0])); els.mood.appendChild($("span", "mt", " " + mood[1])); els.mood.title = mood[1];
    els.mood.className = "pc-mood m-" + (S.sleeping ? "sleep" : S.mood);
    els.fish.textContent = "🐟 " + S.fish;
    els.em.textContent = S.sleeping ? "😴" : (EMO_FB[S.mood] || "🐱");
    els.mini_food.style.width = S.food + "%"; els.mini_energy.style.width = S.energy + "%"; els.mini_fun.style.width = S.fun + "%";
    els.mini_food.parentNode.parentNode.title = "Ситість " + S.food + "%"; els.mini_energy.parentNode.parentNode.title = "Енергія " + S.energy + "%"; els.mini_fun.parentNode.parentNode.title = "Веселість " + S.fun + "%";
    root.className = "pc " + mode + (S.sleeping ? " sleeping" : "");
    var bg = (S.equipped && S.equipped.bg) || "bg_cozy"; els.stage.className = "pc-stage " + bg + (root.dataset.three === "ready" ? " has3d" : "");
    els.tick.textContent = lastEvent;
    els.tick.hidden = !lastEvent;
  }
  function renderStats() {
    ["food", "love", "energy", "fun"].forEach(function (k) { els["st_" + k].style.width = S[k] + "%"; els["sv_" + k].textContent = S[k] + "%"; });
    els.xpL.textContent = S.level >= 20 ? "Максимальний рівень" : "Рівень " + S.level; els.xpR.textContent = S.level >= 20 ? "" : S.xpInto + " / " + S.xpNeed + " XP";
    els.xpB.style.width = (S.xpNeed ? Math.round(100 * S.xpInto / S.xpNeed) : 100) + "%";
    els.bSleep.textContent = S.sleeping ? "☀️ Розбудити" : "😴 Спати";
    var busy = false;
    els.bPet.disabled = S.sleeping || !connected; els.bFeed.disabled = S.sleeping || !connected; els.bPlay.disabled = S.sleeping || !connected; els.bSleep.disabled = !connected;
  }
  function renderTabs() { Array.prototype.forEach.call(els.tabs.children, function (b) { var on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); }); }

  function tile(item, opts) {
    var t = $("div", "tile" + (opts.on ? " on" : "") + (opts.locked ? " locked" : ""));
    t.appendChild($("div", "te", opts.locked ? "🔒" : item.emoji));
    t.appendChild($("div", "tn", item.name));
    t.appendChild($("div", "ts", opts.sub || ""));
    if (opts.btn) { var b = btn(opts.btn.text, opts.btn.fn, opts.btn.cls || "ghost"); b.disabled = !!opts.btn.disabled || !connected; if (opts.btn.title) b.title = opts.btn.title; t.appendChild(b); }
    return t;
  }
  function section(title, tiles, hint) {
    var s = $("div", "sec"); s.appendChild($("h4", "", title)); if (hint) s.appendChild($("div", "hint", hint));
    var gr = $("div", "grid"); tiles.forEach(function (t) { gr.appendChild(t); }); s.appendChild(gr); return s;
  }
  function renderTab() {
    var b = els.body; b.innerHTML = "";
    if (!S) return;
    if (tab === "wardrobe") {
      var outs = cat.filter(function (i) { return i.kind === "outfit" && owns(i.id); });
      var cur = S.equipped.outfit;
      var ot = outs.map(function (i) { var on = cur === i.id; return tile(i, { on: on, sub: on ? "надіто" : "костюм", btn: { text: on ? "Зняти" : "Одягнути", fn: function () { send(on ? { t: "unequip", id: "outfit" } : { t: "equip", id: i.id }); } } }); });
      b.appendChild(section("Костюми", ot.length ? ot : [emptyNote("Костюмів ще немає — загляни в магазин 🛍️")], cur ? "Костюм ховає аксесуари на своїх місцях. Після зняття вони повернуться." : ""));
      var covers = cur && it(cur) ? it(cur).covers : [];
      ["head", "face", "neck"].forEach(function (slot) {
        var list = cat.filter(function (i) { return i.kind === "acc" && i.slot === slot && owns(i.id); });
        var eq = S.equipped[slot], hidden = covers.indexOf(slot) >= 0;
        var tiles = list.map(function (i) { var on = eq === i.id; return tile(i, { on: on, sub: on ? (hidden ? "під костюмом" : "надіто") : "", btn: { text: on ? "Зняти" : "Одягнути", fn: function () { send(on ? { t: "unequip", id: slot } : { t: "equip", id: i.id }); } } }); });
        b.appendChild(section(SLOT_LABEL[slot], tiles.length ? tiles : [emptyNote("Порожньо")]));
      });
    } else if (tab === "home") {
      [["bed", "Ліжечко", "bed"], ["toy", "Іграшки", null], ["fx", "Ефекти", "fx"], ["bg", "Фон", "bg"]].forEach(function (p) {
        var kind = p[0], list = cat.filter(function (i) { return i.kind === kind && owns(i.id); });
        var tiles = list.map(function (i) {
          if (kind === "toy") return tile(i, { sub: "+" + i.fun + " веселості", btn: { text: "Пограти", fn: function () { act("play", i.id); }, disabled: S.sleeping } });
          var on = S.equipped[kind] === i.id;
          return tile(i, { on: on, sub: kind === "bed" ? "сон ×" + i.bonus : "", btn: { text: on ? (kind === "fx" ? "Вимкнути" : "Обрано") : "Обрати", fn: function () { if (on && kind === "fx") send({ t: "unequip", id: "fx" }); else if (!on) send({ t: "equip", id: i.id }); }, disabled: on && kind !== "fx" } });
        });
        b.appendChild(section(p[1], tiles.length ? tiles : [emptyNote("Порожньо")]));
      });
    } else if (tab === "shop") {
      var chips = $("div", "chips");
      [["all", "Усе"], ["outfit", "Костюми"], ["acc", "Аксесуари"], ["bed", "Ліжечка"], ["toy", "Іграшки"], ["fx", "Ефекти"], ["bg", "Фони"]].forEach(function (p) {
        var c = $("button", "chip" + (shopFilter === p[0] ? " on" : ""), p[1]); c.type = "button"; c.onclick = function () { shopFilter = p[0]; renderTab(); }; chips.appendChild(c);
      });
      b.appendChild(chips);
      var list = cat.filter(function (i) { return i.kind !== "food" && !owns(i.id) && (shopFilter === "all" || i.kind === shopFilter); }).sort(function (a, c) { return a.level - c.level || a.price - c.price; });
      if (!list.length) b.appendChild(emptyNote("Тут усе куплено 🎉"));
      var tiles = list.map(function (i) {
        var locked = i.level > S.level, poor = S.fish < i.price;
        var why = locked ? "Відкриється з рівня " + i.level : poor ? "Бракує " + (i.price - S.fish) + " 🐟" : "";
        return tile(i, { locked: locked, sub: KIND_LABEL[i.kind] + " · " + (locked ? "рів. " + i.level : i.price + " 🐟"), btn: { text: locked ? "Рів. " + i.level : "Купити за " + i.price + " 🐟", disabled: locked || poor, title: why, cls: locked || poor ? "ghost" : "", fn: function () { if (i.kind === "acc" || i.kind === "outfit") { autoEquip = i.id; setTimeout(function () { autoEquip = null; }, 6000); } send({ t: "shop", id: i.id }); } } });
      });
      var gr = $("div", "grid"); tiles.forEach(function (t) { gr.appendChild(t); }); b.appendChild(gr);
      b.appendChild($("div", "hint", "Рибки нараховуються, коли ви разом дивитесь відео: чим довше без паузи — тим більше. Ліміт — " + S.fishCap + " за добу на кімнату."));
    } else {
      var st = S.stat || {};
      var rows = [["Рівень", S.level], ["Досвід (XP)", S.xp], ["Рибки", S.fish], ["Рибок сьогодні", S.fishToday + " / " + S.fishCap], ["Серія перегляду", S.streakMin + " хв"], ["Годувань", st.fed || 0], ["Погладжувань", st.petted || 0], ["Ігор", st.played || 0], ["Покупок", st.bought || 0], ["Разом дивились", Math.floor((st.watchSec || 0) / 60) + " хв"]];
      var dl = $("div", "pc-statlist"); rows.forEach(function (r) { var d = $("div", "sr"); d.appendChild($("span", "", r[0])); d.appendChild($("b", "", String(r[1]))); dl.appendChild(d); }); b.appendChild(dl);
      var nxt = cat.filter(function (i) { return i.level > S.level; }).sort(function (a, c) { return a.level - c.level; }).slice(0, 4);
      if (nxt.length) { var s = $("div", "sec"); s.appendChild($("h4", "", "Скоро відкриється")); var gr2 = $("div", "grid"); nxt.forEach(function (i) { gr2.appendChild(tile(i, { locked: true, sub: "рівень " + i.level })); }); s.appendChild(gr2); b.appendChild(s); }
    }
  }
  function emptyNote(t) { return $("div", "empty-note", t); }

  // ---------- вибір їжі/іграшки ----------
  function togglePicker(kind) { picker = picker === kind ? null : kind; renderPicker(); }
  function closePicker() { picker = null; if (els.picker) els.picker.hidden = true; }
  function renderPicker() {
    var p = els.picker; if (!p) return;
    if (!picker || !S) { p.hidden = true; return; }
    p.hidden = false; p.innerHTML = "";
    var list = cat.filter(function (i) { return i.kind === (picker === "feed" ? "food" : "toy") && (picker === "feed" || owns(i.id)); });
    p.appendChild($("div", "hint", picker === "feed" ? "Обери їжу (безкоштовний корм або смаколики за 🐟)" : "Обери іграшку (нові — в магазині)"));
    var row = $("div", "chips");
    list.forEach(function (i) {
      var locked = i.level > S.level, poor = picker === "feed" && S.fish < i.price;
      var c = $("button", "chip", i.emoji + " " + i.name + (picker === "feed" ? (i.price ? " · " + i.price + "🐟" : " · безкоштовно") : "")); c.type = "button";
      c.disabled = locked || poor || !connected; c.title = locked ? "З рівня " + i.level : poor ? "Бракує рибок" : "";
      c.onclick = function () { act(picker, i.id); closePicker(); }; row.appendChild(c);
    });
    p.appendChild(row);
  }

  // ---------- дії ----------
  function send(o) { if (!connected) { msg("Немає зв'язку з сервером. Спробуй за хвилину."); return; } host.send(o); }
  function act(a, item) { if (Date.now() < busyUntil) return; busyUntil = Date.now() + 350; send({ t: "petact", act: a, item: item }); }
  function rename() { var n = prompt("Як звати улюбленця?", S ? S.name : "Мурчик"); if (n && n.trim()) send({ t: "petname", name: n.trim().slice(0, 16) }); }
  function msg(t) { if (els.msg) { els.msg.textContent = t; clearTimeout(msg.t); msg.t = setTimeout(function () { els.msg.textContent = ""; }, 4000); } else if (host.toast) host.toast(t); }
  function say(t) { els.bub.textContent = t; els.bub.hidden = false; clearTimeout(say.t); say.t = setTimeout(function () { els.bub.hidden = true; }, 3200); }
  function floatText(t, cls) { var f = $("span", "fl " + (cls || ""), t); els.float.appendChild(f); setTimeout(function () { f.remove(); }, 1800); }

  var VERB = { pet: "погладив(-ла)", feed: "нагодував(-ла)", play: "пограв(-ла) з", sleep: "поклав(-ла) спати", wake: "розбудив(-ла)", buy: "купив(-ла)", equip: "одягнув(-ла)", unequip: "зняв(-ла)", rename: "перейменував(-ла)" };
  var SAY = { pet: "Мурр… 💗", feed: "Ням-ням! 🍖", play: "Ура, граємось! 🧶", full: "Я вже наївся 😸", petfull: "Мені вже так добре 😻", wake: "Ой! Що? Я не сплю 😳", sleep: "Добраніч… 💤", buy: "Нове! Дякую! 🎁", equip: "Мені пасує? 😎" };

  function onServer(m) {
    if (!m || !m.pet) return;
    var first = !S; var prevLvl = S ? S.level : m.pet.level;
    S = m.pet; var a = m.act;
    if (first) { ensure3d(); }
    if (inst) inst.setPet(S);
    renderHead(); if (mode === "expanded") { renderStats(); renderTabs(); renderTab(); renderPicker(); }
    if (!a || a === "sync") return;
    if (a === "earn") {
      if (m.gain && m.gain.fish) floatText("+" + m.gain.fish + " 🐟", "fish");
      if (m.gain && m.gain.levelUp) levelUp(m.gain);
      return;
    }
    if (a === "buy" && m.item && autoEquip === m.item) { autoEquip = null; var ai = it(m.item); if (ai) setTimeout(function () { if (connected) host.send({ t: "equip", id: ai.id }); }, 450); }
    var item = m.item ? it(m.item) : null, who = m.from || "";
    var rx = a === "unequip" ? "equip" : a;
    if (inst) { inst.react(rx, { toy: a === "play" ? m.item : null }); }
    if (SAY[a]) say(SAY[a]);
    if (m.gain && m.gain.xp) floatText("+" + m.gain.xp + " XP", "xp");
    if (m.spent) floatText("−" + m.spent + " 🐟", "spent");
    if (m.gain && m.gain.levelUp) levelUp(m.gain);
    var line = null;
    if (who && VERB[a]) { var target = a === "buy" || a === "equip" ? (item ? " «" + item.name + "»" : "") : a === "unequip" ? "" : a === "rename" ? " улюбленця" : a === "feed" && item && item.id !== "kibble" ? " (" + item.name + ")" : ""; line = who + " " + VERB[a] + (a === "play" || a === "pet" || a === "feed" || a === "sleep" || a === "wake" ? " " + S.name : "") + target; }
    if (line) { lastEvent = line; renderHead(); if (host.sys) host.sys(line); }
    if (a === "buy" && !first) { /* стан уже оновлено */ }
  }
  function levelUp(gain) {
    if (inst) inst.react("levelup");
    var names = (gain.unlocked || []).map(function (id) { return it(id) ? it(id).name : id; });
    var t = "🎉 " + S.name + " досяг(-ла) рівня " + S.level + "!" + (names.length ? " Відкрито: " + names.join(", ") : "");
    say("Новий рівень! 🎉"); if (host.toast) host.toast(t); if (host.sys) host.sys(t);
  }

  var api = {
    init: function (h) {
      host = h; root = h.root; mode = lsGet("wp_petmode", "compact") === "expanded" ? "expanded" : "compact";
      build(); setMode(mode);
      els.x.onclick = function () { if (host.onHide) host.onHide(); };
    },
    setCatalog: function (c) { cat = c || []; byId = {}; cat.forEach(function (i) { byId[i.id] = i; }); if (S) renderAll(); },
    onServer: onServer,
    onEmoji: function (e) { if (inst && inst.status === "ready") inst.react("emoji", { emoji: e }); },
    setConnected: function (c) { connected = !!c; if (S) renderAll(); },
    setVisible: function (v) { visible = !!v; if (!root) return; if (v) { ensure3d(); if (inst) inst.setActive(true); } else { if (inst) inst.setActive(false); try { document.documentElement.classList.remove("pc-lock"); } catch (e) {} } },
    getState: function () { return S; },
    mode: function () { return mode; },
    destroy: function () { if (inst) { inst.destroy(); inst = null; } }
  };
  g.PetUI = api;
})(window);
