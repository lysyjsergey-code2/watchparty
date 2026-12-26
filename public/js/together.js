/* «Ми разом»: серія днів, питання дня, події, гра «4 в ряд». Дані приходять із сервера. */
(function (g) {
  "use strict";
  var root, send, toast, S = null, G = null, tab = "q", open = false, seen = "", E = {}, prevGame = "";
  function $(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function btn(c, x, f) { var b = $("button", c, x); b.type = "button"; b.onclick = f; return b; }
  function plural(n, a, b, c) { n = Math.abs(n); var d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c; }
  function days(n) { return Math.abs(n) + " " + plural(n, "день", "дні", "днів"); }
  function when(e) { return e.left === 0 ? "сьогодні 🎉" : e.left === 1 ? "завтра" : e.left > 0 ? "через " + days(e.left) : days(e.left) + " тому"; }
  function nice(d) { var p = d.split("-"); return p[2] + "." + p[1] + "." + p[0]; }

  function init(o) {
    root = o.root; send = o.send; toast = o.toast;
    E.head = btn("tg-head", null, function () { open = !open; draw(); }); E.sum = $("span", "tg-sum"); E.dot = $("i", "dot"); E.arr = $("span", "tg-arr", "▼");
    E.head.append(E.sum, E.dot, E.arr);
    E.body = $("div", "tg-body");
    E.tabs = $("div", "tg-tabs"); E.tb = {};
    [["q", "❓ Питання"], ["e", "📅 Події"], ["g", "🎮 Гра"]].forEach(function (x) { E.tb[x[0]] = btn("tg-tab", x[1], function () { tab = x[0]; draw(); }); E.tabs.append(E.tb[x[0]]); });
    // серія
    E.str = $("div", "tg-streak");
    // питання
    E.q = $("div"); E.qt = $("div", "tg-q"); E.qa = $("div"); E.qf = $("form", "row"); E.qi = $("input"); E.qi.maxLength = 200; E.qi.placeholder = "Твоя відповідь…"; E.qi.setAttribute("aria-label", "Відповідь на питання дня"); E.qi.enterKeyHint = "send";
    var qb = $("button", "", "➤"); qb.type = "submit"; qb.setAttribute("aria-label", "Надіслати відповідь"); E.qf.append(E.qi, qb);
    E.qf.onsubmit = function (ev) { ev.preventDefault(); var v = E.qi.value.trim(); if (v) send({ t: "tgans", text: v }); };
    E.qh = $("div"); E.q.append(E.qt, E.qa, E.qf, E.qh);
    // події
    E.e = $("div"); E.el = $("div"); E.ny = btn("ghost tg-ny", "🎄 Додати Новий рік", function () { send({ t: "tgadd", title: "Новий рік 🎄", date: nextNY() }); });
    E.ef = $("form", "tg-form"); E.en = $("input"); E.en.maxLength = 40; E.en.placeholder = "Наша зустріч, річниця…"; E.en.setAttribute("aria-label", "Назва події");
    E.ed = $("input"); E.ed.type = "date"; E.ed.setAttribute("aria-label", "Дата події"); var eb = $("button", "", "Додати"); eb.type = "submit"; E.ef.append(E.en, E.ed, eb);
    E.ef.onsubmit = function (ev) { ev.preventDefault(); if (!E.en.value.trim() || !E.ed.value) { toast("Впиши назву й обери дату"); return; } send({ t: "tgadd", title: E.en.value, date: E.ed.value }); E.wait = E.en.value.trim(); };
    E.e.append(E.el, E.ny, E.ef);
    E.g = $("div");
    E.body.append(E.str, E.tabs, E.q, E.e, E.g);
    root.append(E.head, E.body); draw();
  }
  function nextNY() { return (Number(S.day.slice(0, 4)) + 1) + "-01-01"; }

  function onServer(m) {
    if (m.t === "tgday") { toast("🔥 " + days(m.streak) + " поспіль разом! +" + m.fish + " 🐟"); return; }
    if (m.t === "tgnote") { toast(m.msg); if (m.game && !open) tab = "g"; return; }
    var old = S; S = m.s; G = m.g;
    if (old && !old.q.mine && S.q.mine) E.qi.value = "";
    if (E.wait && old && S.ev.length > old.ev.length) { E.en.value = ""; E.ed.value = ""; E.wait = ""; }
    draw();
  }
  function hot() { return !!S && ((!S.q.mine) || (G && !G.win && (G.me === G.turn && G.names.length > 1 || G.me < 0 && G.names.length === 1))); }

  function draw() {
    root.hidden = !S; if (!S) return;
    root.classList.toggle("open", open); E.body.hidden = !open; E.arr.textContent = open ? "▲" : "▼"; E.head.setAttribute("aria-expanded", String(open));
    var up = S.ev.filter(function (e) { return e.left >= 0; }).sort(function (a, b) { return a.left - b.left; })[0];
    var myTurn = G && !G.win && G.names.length > 1 && G.me === G.turn, invite = G && G.names.length === 1 && G.me < 0;
    E.sum.textContent = "🔥 " + S.streak + "   " + (invite ? "🎮 Тебе кличуть у гру" : myTurn ? "🎮 Твій хід" : up ? up.n + " " + when(up) : S.q.mine ? "Ми разом" : "❓ Питання дня");
    E.dot.hidden = !hot();
    if (!open) return;
    E.str.textContent = "";
    [["🔥 " + S.streak, "поспіль"], ["🏆 " + S.best, "рекорд"], ["🍿 " + S.days, plural(S.days, "день", "дні", "днів") + " разом"]].forEach(function (x) { var d = $("div"); d.append($("b", "", x[0]), $("span", "", x[1])); E.str.append(d); });
    var hint = $("p", "tg-hint", S.today ? "✓ Сьогоднішній день зараховано" : "Подивіться сьогодні 5 хвилин удвох, щоб день зарахувався: " + S.min + "/" + S.need + " хв"); E.str.append(hint);
    Object.keys(E.tb).forEach(function (k) { E.tb[k].classList.toggle("on", k === tab); E[k].hidden = k !== tab; });
    drawQ(); drawE(); drawG();
  }
  function ans(list) { var w = $("div"); list.forEach(function (a) { var r = $("div", "tg-ans"); r.append($("b", "", a.n), $("span", "", a.t)); w.append(r); }); return w; }
  function drawQ() {
    var q = S.q; E.qt.textContent = q.text; E.qa.textContent = ""; E.qf.hidden = !!q.mine;
    if (q.a) E.qa.append(ans(q.a));
    else if (q.mine) E.qa.append(ans([{ n: "Ти", t: q.mine }]), $("p", "tg-hint", "🔒 Відповіді відкриються, коли відповість ще хтось. Тоді ж +10 🐟"));
    else E.qa.append($("p", "tg-hint", q.who.length ? "🔒 Вже відповіли: " + q.who.join(", ") + ". Відповідь побачиш після своєї" : "Чужу відповідь видно лише після твоєї"));
    E.qh.textContent = "";
    if (S.hist.length) { var d = $("details", "tg-hist"); d.append($("summary", "", "Попередні питання")); if (E.histOpen) d.open = true; d.ontoggle = function () { E.histOpen = d.open; }; S.hist.forEach(function (h) { d.append($("div", "tg-q sm", h.q), ans(h.a)); }); E.qh.append(d); }
  }
  function drawE() {
    E.el.textContent = "";
    if (!S.ev.length) E.el.append($("p", "tg-hint", "Додай дату зустрічі, річницю чи день народження. Відлік бачите обоє."));
    S.ev.slice().sort(function (a, b) { return (a.left < 0) - (b.left < 0) || Math.abs(a.left) - Math.abs(b.left); }).forEach(function (e) {
      var r = $("div", "tg-ev" + (e.left === 0 ? " now" : "")), t = $("div"); t.append($("b", "", e.n), $("span", "", nice(e.d)));
      var x = btn("ghost tg-x", "×", function () { if (confirm("Видалити «" + e.n + "»?")) send({ t: "tgdel", id: e.id }); }); x.setAttribute("aria-label", "Видалити " + e.n);
      r.append(t, $("strong", "", when(e)), x); E.el.append(r);
    });
    var ny = nextNY(); E.ny.hidden = S.ev.some(function (e) { return e.d === ny; }) || S.ev.length >= 6; E.ef.hidden = S.ev.length >= 6;
  }
  function drawG() {
    var sig = JSON.stringify(G); if (sig === prevGame && E.g.firstChild) return; prevGame = sig;
    E.g.textContent = "";
    var start = function () { send({ t: "game", act: "new" }); };
    if (!G) { E.g.append($("p", "tg-hint", "«4 в ряд»: збери чотири свої фішки в лінію раніше за суперника. За перші 3 партії на день +5 🐟."), btn("wide", "Почати гру", start)); return; }
    var names = G.names, st;
    if (names.length < 2) {
      E.g.append($("p", "tg-hint", G.me === 0 ? "Чекаємо, поки хтось приєднається…" : names[0] + " кличе тебе зіграти в «4 в ряд»"));
      if (G.me < 0) E.g.append(btn("wide", "Прийняти виклик", function () { send({ t: "game", act: "join" }); })); else E.g.append(btn("ghost wide", "Скасувати", function () { send({ t: "game", act: "quit" }); }));
      return;
    }
    st = G.win === 3 ? "Нічия 🤝" : G.win ? (G.me === G.win - 1 ? "Перемога! 🏆" : G.me < 0 ? "Перемога: " + names[G.win - 1] : names[G.win - 1] + " перемагає. Реванш?") : G.me === G.turn ? "Твій хід" : "Ходить " + names[G.turn];
    var pl = $("div", "tg-pl"); names.forEach(function (n, i) { var s = $("span", !G.win && G.turn === i ? "act" : ""); s.append($("i", "c" + (i + 1)), document.createTextNode(n)); pl.append(s); });
    var state = $("div", "tg-st", st); state.setAttribute("role", "status");
    var bd = $("div", "tg-bd" + (!G.win && G.me === G.turn ? " my" : ""));
    for (var c = 0; c < 7; c++) (function (c) {
      var col = btn("tg-col", null, function () { if (!G.win && G.me === G.turn) send({ t: "game", act: "move", col: c }); }); col.setAttribute("aria-label", "Стовпчик " + (c + 1)); col.disabled = !!G.win || G.me !== G.turn || !!G.b[c];
      for (var r = 0; r < 6; r++) { var i = r * 7 + c; col.append($("i", (G.b[i] ? "c" + G.b[i] : "") + (i === G.last ? " last" : "") + (G.line && G.line.indexOf(i) >= 0 ? " win" : ""))); }
      bd.append(col);
    })(c);
    E.g.append(pl, state, bd);
    if (G.win) E.g.append(btn("wide", "Ще раз", start)); else if (G.me >= 0) E.g.append(btn("ghost tg-ny", "Здатися й закрити", function () { if (confirm("Закрити гру для обох?")) send({ t: "game", act: "quit" }); }));
  }
  function reset() { S = G = null; open = false; prevGame = ""; tab = "q"; if (root) draw(); }
  g.TogetherUI = { init: init, onServer: onServer, streak: function () { return S ? S.streak : 0; }, reset: reset };
})(window);
