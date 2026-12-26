/* Murchyk2D — 2D-Мурчик (SVG). Сіро-смугастий кіт за фото користувача, намальований векторно (власна ілюстрація, без чужих ресурсів).
 * Лише SVG + CSS-анімації (transform/opacity): без WebGL, без CDN, без бібліотек — легко для iPhone.
 * API (сумісне з попереднім 3D-модулем): Murchyk2D.create({onTap,onStatus}) → { mount(el), setPet(state), react(name,opts),
 *   setCamera('bust'|'full'), setActive(bool), spawnEmoji(e), resize(), retry(), destroy(), status }
 * Стан (state) — публічний стан із сервера: mood, sleeping, display{head,face,neck,outfit,bed,fx}, level.
 */
(function (g) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";

  // ---------- фото-кіт: координати у системі ФОТО (736×718), світ = фото + зсув (0,80) ----------
  var IMG = "/assets/murchyk.webp?v=3";
  var BODYP = "M573 101L557 98L532 107L454 187L420 194L398 192L383 187L370 187L359 193L289 191L250 141L228 119L215 113L204 118L199 129L205 175L203 197L212 212L213 225L207 245L189 282L184 305L163 341L168 367L166 411L156 422L155 443L146 478L147 536L145 582L150 673L155 695L589 693L604 603L600 463L593 442L590 416L574 398L577 379L583 367L586 340L575 327L577 297L563 272L557 238L557 224L565 215L575 189L583 142L581 114Z";
  function mir(s) { return '<g transform="translate(400 0) scale(-1 1)">' + s + "</g>"; }
  var INK = "#2c2a2c", MOUTH = "#5a3b3a", FURC = "#b7b2a6";
  var EL = { x: 270, y: 266 }, ER = { x: 482, y: 269 };
  var DEFS = '<defs>' +
    '<radialGradient id="m2fur" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + FURC + '"/><stop offset=".66" stop-color="' + FURC + '"/><stop offset="1" stop-color="' + FURC + '" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="m2glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffe28a" stop-opacity=".75"/><stop offset="1" stop-color="#ffe28a" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="m2gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#d9a21f"/></linearGradient>' +
    '<linearGradient id="m2glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9efff" stop-opacity=".34"/><stop offset="1" stop-color="#9fd0ff" stop-opacity=".1"/></linearGradient>' +
    '<radialGradient id="m2ea" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="currentColor" stop-opacity=".95"/><stop offset=".55" stop-color="currentColor" stop-opacity=".45"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient><radialGradient id="m2red" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff1f1f" stop-opacity=".5"/><stop offset=".6" stop-color="#ff1f1f" stop-opacity=".3"/><stop offset="1" stop-color="#ff1f1f" stop-opacity="0"/></radialGradient><radialGradient id="m2mg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff"/><stop offset=".62" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>' +
    '<mask id="m2mL" maskUnits="userSpaceOnUse" x="150" y="180" width="240" height="180"><ellipse cx="270" cy="268" rx="70" ry="58" fill="url(#m2mg)"/></mask>' +
    '<mask id="m2mR" maskUnits="userSpaceOnUse" x="362" y="180" width="240" height="180"><ellipse cx="482" cy="271" rx="70" ry="58" fill="url(#m2mg)"/></mask>' +
    '<clipPath id="m2clipBody"><path d="' + BODYP + '"/></clipPath>' +
    '<clipPath id="m2clipConeP"><path d="M164 92L204 6L238 92Z"/></clipPath>' +
    '</defs>';
  function patch(e, rx, ry) { return '<ellipse cx="' + e.x + '" cy="' + (e.y + 2) + '" rx="' + (rx || 66) + '" ry="' + (ry || 54) + '" fill="url(#m2fur)"/>'; }
  function stroke(d, w, c) { return '<path d="' + d + '" fill="none" stroke="' + (c || INK) + '" stroke-width="' + (w || 9) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function arcUp(e) { return patch(e) + stroke("M" + (e.x - 46) + " " + (e.y + 10) + "Q" + e.x + " " + (e.y - 36) + " " + (e.x + 46) + " " + (e.y + 10), 10); }
  function arcDown(e) { return patch(e) + stroke("M" + (e.x - 46) + " " + (e.y - 4) + "Q" + e.x + " " + (e.y + 28) + " " + (e.x + 46) + " " + (e.y - 4), 8); }
  function brow(x1, y1, x2, y2, qx, qy, w) { return stroke("M" + x1 + " " + y1 + "Q" + qx + " " + qy + " " + x2 + " " + y2, w || 8, "#4a4846"); }
  function lidPoly(e, pts, line) { return '<g mask="url(#' + (e === EL ? "m2mL" : "m2mR") + ')"><polygon points="' + pts + '" fill="' + FURC + '"/></g>' + (line ? stroke(line, 7) : ""); }
  function lid(e) { return '<g class="m2-lid">' + patch(e, 64, 52) + stroke("M" + (e.x - 46) + " " + (e.y + 2) + "Q" + e.x + " " + (e.y + 26) + " " + (e.x + 46) + " " + (e.y + 2), 7) + "</g>"; }
  function blush() { return '<ellipse cx="228" cy="338" rx="34" ry="18" fill="#f08f93" opacity=".42"/><ellipse cx="528" cy="340" rx="34" ry="18" fill="#f08f93" opacity=".42"/>'; }
  var MX = 376, MY = 398; // під носом
  var M = {
    none: "",
    grin: '<path d="M' + (MX - 52) + " " + MY + "Q" + MX + " " + (MY + 62) + " " + (MX + 52) + " " + MY + "Q" + MX + " " + (MY + 10) + " " + (MX - 52) + " " + MY + 'Z" fill="#7b2f35" stroke="' + MOUTH + '" stroke-width="4" stroke-linejoin="round"/><path d="M' + (MX - 26) + " " + (MY + 34) + "Q" + MX + " " + (MY + 62) + " " + (MX + 26) + " " + (MY + 34) + "Q" + MX + " " + (MY + 22) + " " + (MX - 26) + " " + (MY + 34) + 'Z" fill="#ec7f8c"/>',
    smile: stroke("M" + (MX - 46) + " " + (MY + 4) + "Q" + (MX - 22) + " " + (MY + 26) + " " + MX + " " + (MY + 6) + "Q" + (MX + 22) + " " + (MY + 26) + " " + (MX + 46) + " " + (MY + 4), 5, MOUTH),
    flat: stroke("M" + (MX - 40) + " " + (MY + 10) + "Q" + MX + " " + (MY + 18) + " " + (MX + 40) + " " + (MY + 10), 5, MOUTH),
    frown: stroke("M" + (MX - 50) + " " + (MY + 26) + "Q" + (MX - 24) + " " + (MY + 4) + " " + MX + " " + (MY + 12) + "Q" + (MX + 24) + " " + (MY + 4) + " " + (MX + 50) + " " + (MY + 26), 5.5, MOUTH),
    o: '<ellipse cx="' + MX + '" cy="' + (MY + 26) + '" rx="22" ry="30" fill="#6a2630" stroke="' + MOUTH + '" stroke-width="4"/><ellipse cx="' + MX + '" cy="' + (MY + 40) + '" rx="12" ry="9" fill="#d46a78"/>',
    open: '<path d="M' + (MX - 34) + " " + MY + "Q" + MX + " " + (MY + 54) + " " + (MX + 34) + " " + MY + "Q" + MX + " " + (MY + 8) + " " + (MX - 34) + " " + MY + 'Z" fill="#7b2f35" stroke="' + MOUTH + '" stroke-width="4" stroke-linejoin="round"/>'
  };
  // великі «мультяшні» очі поверх фото: склера + зіниця + блиски
  function bigEye(e, o) {
    o = o || {}; var rx = o.rx || 50, ry = o.ry || 46, pr = o.pr || 24, dx = o.dx || 0, dy = o.dy || 0, x = e.x, y = e.y + 2;
    return patch(e, 70, 58) + '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="#fbfaf6" stroke="' + INK + '" stroke-width="6"/>' +
      '<circle cx="' + (x + dx) + '" cy="' + (y + dy) + '" r="' + pr + '" fill="#15110d"/><circle cx="' + (x + dx) + '" cy="' + (y + dy) + '" r="' + (pr - 5) + '" fill="none" stroke="#6b5424" stroke-width="2.4" opacity=".7"/>' +
      '<circle cx="' + (x + dx - pr * 0.36) + '" cy="' + (y + dy - pr * 0.38) + '" r="' + (pr * 0.34) + '" fill="#fff"/><circle cx="' + (x + dx + pr * 0.38) + '" cy="' + (y + dy + pr * 0.4) + '" r="' + (pr * 0.17) + '" fill="#fff" opacity=".9"/>' +
      (o.wet ? '<path d="M' + (x - rx + 6) + " " + (y + ry - 10) + "Q" + x + " " + (y + ry + 4) + " " + (x + rx - 6) + " " + (y + ry - 10) + '" fill="none" stroke="#9fd8ff" stroke-width="5" stroke-linecap="round" opacity=".85"/>' : "");
  }
  function heartEye(e) { var x = e.x, y = e.y + 4; return patch(e, 70, 58) + '<path transform="translate(' + x + " " + y + ') scale(1.9)" d="M0 24C-30 4 -26 -20 -10 -20C-3 -20 0 -14 0 -10C0 -14 3 -20 10 -20C26 -20 30 4 0 24Z" fill="#ff3d6e" stroke="#a8123c" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="' + (x - 16) + '" cy="' + (y - 22) + '" rx="8" ry="5" fill="#fff" opacity=".85" transform="rotate(-30 ' + (x - 16) + " " + (y - 22) + ')"/>'; }
  function flameEye(e) { var x = e.x, y = e.y + 2; return patch(e, 70, 58) + '<path transform="translate(' + x + " " + y + ') scale(1.6)" d="M0 -34C8 -20 24 -10 22 8C20 24 8 30 0 30C-10 30 -22 22 -22 6C-22 -6 -12 -10 -10 -22C-4 -16 -2 -24 0 -34Z" fill="#ff7a1a" stroke="#a83a00" stroke-width="2.4"/><path transform="translate(' + x + " " + (y + 6) + ') scale(1.6)" d="M0 -14C5 -6 12 -2 11 8C10 16 4 19 0 19C-6 19 -11 14 -11 7C-11 0 -4 -4 0 -14Z" fill="#ffd23a"/>'; }
  function star4(x, y, r, c) { return '<path d="M' + x + " " + (y - r) + "Q" + (x + r * 0.2) + " " + (y - r * 0.2) + " " + (x + r) + " " + y + "Q" + (x + r * 0.2) + " " + (y + r * 0.2) + " " + x + " " + (y + r) + "Q" + (x - r * 0.2) + " " + (y + r * 0.2) + " " + (x - r) + " " + y + "Q" + (x - r * 0.2) + " " + (y - r * 0.2) + " " + x + " " + (y - r) + 'Z" fill="' + (c || "#ffe28a") + '" stroke="#e0a21a" stroke-width="1.5"/>'; }
  function tear(x, y) { return '<path class="m2-tr" d="M' + x + " " + y + "Q" + (x + 13) + " " + (y + 24) + " " + x + " " + (y + 34) + "Q" + (x - 13) + " " + (y + 24) + " " + x + " " + y + 'Z" fill="#8fd3ff" stroke="#3e9be0" stroke-width="2"/>'; }
  function vein(x, y) { return '<g transform="translate(' + x + " " + y + ')" stroke="#e2182c" stroke-width="7" stroke-linecap="round" fill="none"><path d="M-22 -8Q-8 -8 -8 -22M22 -8Q8 -8 8 -22M-22 8Q-8 8 -8 22M22 8Q8 8 8 22"/></g>'; }
  function redface() { return '<ellipse cx="376" cy="310" rx="250" ry="190" fill="url(#m2red)"/>'; }
  var SMIRK = stroke("M" + (MX - 46) + " " + (MY + 18) + "Q" + (MX - 4) + " " + (MY + 14) + " " + (MX + 22) + " " + (MY + 6) + "Q" + (MX + 40) + " " + (MY - 2) + " " + (MX + 54) + " " + (MY - 14), 6, MOUTH);
  var EXPR = {
    neutral: function () { return ""; },
    happy: function () { return arcUp(EL) + arcUp(ER) + blush() + blush() + M.grin + star4(188, 330, 14) + star4(566, 332, 12) + star4(560, 208, 10, "#fff2b0"); },
    love: function () { return heartEye(EL) + heartEye(ER) + blush() + blush() + M.smile; },
    lol: function () { return arcUp(EL) + arcUp(ER) + blush() + M.grin + tear(EL.x - 40, EL.y + 26) + tear(ER.x + 40, ER.y + 28) + '<path d="M' + (MX - 58) + " " + (MY - 6) + "Q" + MX + " " + (MY + 90) + " " + (MX + 58) + " " + (MY - 6) + 'Z" fill="#7b2f35" stroke="' + MOUTH + '" stroke-width="4" opacity=".0"/>'; },
    hype: function () { return flameEye(EL) + flameEye(ER) + M.grin; },
    smug: function () {
      return lidPoly(EL, (EL.x - 70) + "," + (EL.y - 64) + " " + (EL.x + 70) + "," + (EL.y - 64) + " " + (EL.x + 70) + "," + (EL.y - 4) + " " + (EL.x - 70) + "," + (EL.y - 4), "M" + (EL.x - 58) + " " + (EL.y - 4) + "L" + (EL.x + 58) + " " + (EL.y - 4)) +
        lidPoly(ER, (ER.x - 70) + "," + (ER.y - 64) + " " + (ER.x + 70) + "," + (ER.y - 64) + " " + (ER.x + 70) + "," + (ER.y - 4) + " " + (ER.x - 70) + "," + (ER.y - 4), "M" + (ER.x - 58) + " " + (ER.y - 4) + "L" + (ER.x + 58) + " " + (ER.y - 4)) +
        brow(ER.x - 48, ER.y - 58, ER.x + 50, ER.y - 78, ER.x, ER.y - 84, 8) + SMIRK;
    },
    surprised: function () { return bigEye(EL, { rx: 54, ry: 50, pr: 15 }) + bigEye(ER, { rx: 54, ry: 50, pr: 15 }) + brow(EL.x - 50, EL.y - 62, EL.x + 46, EL.y - 70, EL.x - 2, EL.y - 96) + brow(ER.x - 46, ER.y - 70, ER.x + 50, ER.y - 62, ER.x + 2, ER.y - 96) + M.o + '<g stroke="#4cc9f0" stroke-width="5" stroke-linecap="round"><path d="M178 214L164 196M570 214L584 196M376 186V162"/></g>'; },
    angry: function () {
      return redface() + lidPoly(EL, (EL.x - 70) + "," + (EL.y - 64) + " " + (EL.x + 70) + "," + (EL.y - 64) + " " + (EL.x + 70) + "," + (EL.y + 14) + " " + (EL.x - 70) + "," + (EL.y - 28), "M" + (EL.x - 62) + " " + (EL.y - 26) + "L" + (EL.x + 66) + " " + (EL.y + 14)) +
        lidPoly(ER, (ER.x - 70) + "," + (ER.y - 64) + " " + (ER.x + 70) + "," + (ER.y - 64) + " " + (ER.x + 70) + "," + (ER.y - 30) + " " + (ER.x - 70) + "," + (ER.y + 14), "M" + (ER.x + 62) + " " + (ER.y - 28) + "L" + (ER.x - 66) + " " + (ER.y + 14)) +
        brow(EL.x - 54, EL.y - 56, EL.x + 52, EL.y - 28, EL.x, EL.y - 54, 11) + brow(ER.x + 54, ER.y - 56, ER.x - 52, ER.y - 28, ER.x, ER.y - 54, 11) +
        '<path d="M' + (MX - 44) + " " + (MY + 6) + "Q" + MX + " " + (MY + 34) + " " + (MX + 44) + " " + (MY + 6) + "Q" + MX + " " + (MY + 22) + " " + (MX - 44) + " " + (MY + 6) + 'Z" fill="#fff" stroke="' + MOUTH + '" stroke-width="4"/><path d="M' + (MX - 22) + " " + (MY + 12) + "V" + (MY + 22) + "M" + MX + " " + (MY + 16) + "V" + (MY + 26) + "M" + (MX + 22) + " " + (MY + 12) + "V" + (MY + 22) + '" stroke="' + MOUTH + '" stroke-width="2.5"/>' + vein(560, 160);
    },
    sad: function () {
      return bigEye(EL, { rx: 50, ry: 46, pr: 34, dy: 6, wet: 1 }) + bigEye(ER, { rx: 50, ry: 46, pr: 34, dy: 6, wet: 1 }) + brow(EL.x - 50, EL.y - 40, EL.x + 46, EL.y - 70, EL.x, EL.y - 52, 8) + brow(ER.x - 46, ER.y - 70, ER.x + 50, ER.y - 40, ER.x, ER.y - 52, 8) +
        tear(EL.x - 30, EL.y + 40) + tear(ER.x + 30, ER.y + 40) + M.frown;
    },
    cry: function () { return bigEye(EL, { rx: 50, ry: 46, pr: 36, dy: 8, wet: 1 }) + bigEye(ER, { rx: 50, ry: 46, pr: 36, dy: 8, wet: 1 }) + brow(EL.x - 50, EL.y - 38, EL.x + 46, EL.y - 72, EL.x, EL.y - 50, 8) + brow(ER.x - 46, ER.y - 72, ER.x + 50, ER.y - 38, ER.x, ER.y - 50, 8) + tear(EL.x - 24, EL.y + 40) + tear(EL.x + 24, EL.y + 46) + tear(ER.x - 24, ER.y + 46) + tear(ER.x + 24, ER.y + 40) + M.o; },
    sleepy: function () {
      return lidPoly(EL, (EL.x - 70) + "," + (EL.y - 64) + " " + (EL.x + 70) + "," + (EL.y - 64) + " " + (EL.x + 70) + "," + (EL.y + 4) + " " + (EL.x - 70) + "," + (EL.y + 4), "M" + (EL.x - 56) + " " + (EL.y + 4) + "Q" + EL.x + " " + (EL.y + 16) + " " + (EL.x + 56) + " " + (EL.y + 4)) +
        lidPoly(ER, (ER.x - 70) + "," + (ER.y - 64) + " " + (ER.x + 70) + "," + (ER.y - 64) + " " + (ER.x + 70) + "," + (ER.y + 4) + " " + (ER.x - 70) + "," + (ER.y + 4), "M" + (ER.x - 56) + " " + (ER.y + 4) + "Q" + ER.x + " " + (ER.y + 16) + " " + (ER.x + 56) + " " + (ER.y + 4)) + M.open +
        '<ellipse cx="' + (MX + 62) + '" cy="' + (MY + 14) + '" rx="12" ry="9" fill="#bfe4ff" opacity=".85"/>';
    },
    hungry: function () { return bigEye(EL, { rx: 54, ry: 50, pr: 40, dy: 2, wet: 1 }) + bigEye(ER, { rx: 54, ry: 50, pr: 40, dy: 2, wet: 1 }) + brow(EL.x - 48, EL.y - 42, EL.x + 46, EL.y - 70, EL.x, EL.y - 64, 7) + brow(ER.x - 46, ER.y - 70, ER.x + 48, ER.y - 42, ER.x, ER.y - 64, 7) + M.open + '<path d="M' + (MX + 30) + " " + (MY + 22) + "Q" + (MX + 44) + " " + (MY + 54) + " " + (MX + 30) + " " + (MY + 70) + "Q" + (MX + 16) + " " + (MY + 54) + " " + (MX + 30) + " " + (MY + 22) + 'Z" fill="#bfe4ff" stroke="#3e9be0" stroke-width="2"/>'; },
    playful: function () { return bigEye(EL, { rx: 52, ry: 48, pr: 30, dx: -10, dy: -8 }) + bigEye(ER, { rx: 52, ry: 48, pr: 30, dx: -10, dy: -8 }) + brow(EL.x - 48, EL.y - 60, EL.x + 46, EL.y - 58, EL.x, EL.y - 88) + brow(ER.x - 46, ER.y - 58, ER.x + 48, ER.y - 60, ER.x, ER.y - 88) + M.grin + star4(560, 200, 12, "#ffe28a") + star4(190, 210, 10, "#ffe28a"); },
    offended: function () {
      return lidPoly(EL, (EL.x - 70) + "," + (EL.y - 64) + " " + (EL.x + 70) + "," + (EL.y - 64) + " " + (EL.x + 70) + "," + (EL.y - 8) + " " + (EL.x - 70) + "," + (EL.y - 8), "M" + (EL.x - 60) + " " + (EL.y - 8) + "L" + (EL.x + 60) + " " + (EL.y - 8)) +
        lidPoly(ER, (ER.x - 70) + "," + (ER.y - 64) + " " + (ER.x + 70) + "," + (ER.y - 64) + " " + (ER.x + 70) + "," + (ER.y - 8) + " " + (ER.x - 70) + "," + (ER.y - 8), "M" + (ER.x - 60) + " " + (ER.y - 8) + "L" + (ER.x + 60) + " " + (ER.y - 8)) + blush() + blush() + M.frown +
        '<path d="M' + (MX - 70) + ' ' + (MY + 10) + 'Q' + (MX - 100) + ' ' + (MY - 30) + ' ' + (MX - 150) + ' ' + (MY - 28) + '" fill="none" stroke="#ffffff" stroke-width="0"/>' + '<circle cx="520" cy="170" r="22" fill="#fff" opacity=".0"/>';
    },
    sleeping: function () { return arcDown(EL) + arcDown(ER) + M.smile + '<ellipse cx="' + (MX + 60) + '" cy="' + (MY + 18) + '" rx="13" ry="10" fill="#bfe4ff" opacity=".8"/>'; },
    chewA: function () { return arcUp(EL) + arcUp(ER) + blush() + blush() + M.open; },
    chewB: function () { return arcUp(EL) + arcUp(ER) + blush() + blush() + M.flat; }
  };
  var CANBLINK = { neutral: 1 };

  // ---------- предмети ----------
  var P = function (d, a) { return '<path d="' + d + '" ' + (a || "") + "/>"; };
  var ITEM = {
    // голова
    hat_party: { head: '<ellipse cx="202" cy="92" rx="40" ry="9" fill="#f0a6d6"/><path d="M164 92L204 6L238 92Z" fill="#ff8fcf"/><g clip-path="url(#m2clipConeP)" stroke="#fff" stroke-width="7" opacity=".9"><path d="M150 70L260 50M150 52L260 32M150 88L260 68"/></g><circle cx="204" cy="5" r="10" fill="#ff4d6d"/><ellipse cx="201" cy="2" rx="3.5" ry="2.5" fill="#fff" opacity=".6"/>' },
    flower: { head: '<g transform="translate(128 92)"><g fill="#fff" stroke="#d9d9e8" stroke-width="1.2"><circle cx="0" cy="-17" r="10"/><circle cx="16" cy="-6" r="10"/><circle cx="10" cy="14" r="10"/><circle cx="-10" cy="14" r="10"/><circle cx="-16" cy="-6" r="10"/></g><circle r="9" fill="#ffc933" stroke="#d99a00" stroke-width="1.4"/></g><path d="M118 108Q96 112 90 98Q108 90 120 104Z" fill="#6fcf79"/>' },
    headphones: { head: '<path d="M80 170C70 -24 330 -24 320 170" fill="none" stroke="#3a3a46" stroke-width="13" stroke-linecap="round"/><path d="M80 170C70 -24 330 -24 320 170" fill="none" stroke="#5b5b6c" stroke-width="3" stroke-linecap="round" opacity=".7" transform="translate(0 -3)"/><g><rect x="58" y="138" width="40" height="72" rx="20" fill="#ec4a62"/><rect x="66" y="148" width="24" height="52" rx="12" fill="#55556a"/></g>' + mir('<rect x="58" y="138" width="40" height="72" rx="20" fill="#ec4a62"/><rect x="66" y="148" width="24" height="52" rx="12" fill="#55556a"/>') },
    crown: { head: '<path d="M140 94L132 44L166 70L200 34L234 70L268 44L260 94Z" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="2.5" stroke-linejoin="round"/><rect x="138" y="86" width="124" height="12" rx="5" fill="#e6b52e" stroke="#b27d0c" stroke-width="2"/><circle cx="200" cy="42" r="6" fill="#e8344e"/><circle cx="132" cy="44" r="5" fill="#3da5f5"/><circle cx="268" cy="44" r="5" fill="#3da5f5"/><circle cx="170" cy="92" r="4" fill="#e8344e"/><circle cx="230" cy="92" r="4" fill="#e8344e"/><circle cx="200" cy="92" r="4" fill="#3ddc97"/>' },
    // обличчя
    glasses_round: { face: '<g fill="url(#m2glass)" stroke="#2b2b34" stroke-width="5"><circle cx="148" cy="166" r="36"/><circle cx="252" cy="166" r="36"/></g><path d="M184 160Q200 148 216 160M112 160L84 150M288 160L316 150" fill="none" stroke="#2b2b34" stroke-width="5" stroke-linecap="round"/><path d="M128 146Q140 138 152 140" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" opacity=".8"/>' },
    glasses_sun: { face: '<g fill="#14141c" stroke="#08080c" stroke-width="4"><rect x="108" y="140" width="80" height="56" rx="22"/><rect x="212" y="140" width="80" height="56" rx="22"/></g><path d="M188 154Q200 146 212 154M108 152L82 144M292 152L318 144" fill="none" stroke="#08080c" stroke-width="5" stroke-linecap="round"/><path d="M120 152L142 148M224 152L246 148" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>' },
    // шия
    bow: { neck: '<g transform="translate(200 272)"><path d="M0 0L-44 -22Q-52 0 -44 22Z" fill="#ff5c8a" stroke="#c93663" stroke-width="2.4" stroke-linejoin="round"/><path d="M0 0L44 -22Q52 0 44 22Z" fill="#ff5c8a" stroke="#c93663" stroke-width="2.4" stroke-linejoin="round"/><rect x="-10" y="-12" width="20" height="24" rx="8" fill="#e8396c" stroke="#c93663" stroke-width="2"/><g fill="#fff" opacity=".8"><circle cx="-30" cy="-6" r="3"/><circle cx="-26" cy="8" r="3"/><circle cx="30" cy="-6" r="3"/><circle cx="26" cy="8" r="3"/></g></g>' },
    bell_collar: { neck: '<path d="M128 252Q200 296 272 252" fill="none" stroke="#d6455d" stroke-width="15" stroke-linecap="round"/><path d="M130 247Q200 289 270 247" fill="none" stroke="#f08a9b" stroke-width="3" opacity=".7"/><circle cx="200" cy="288" r="15" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="2"/><path d="M188 290H212" stroke="#8a5d08" stroke-width="2.5"/><circle cx="200" cy="296" r="3" fill="#8a5d08"/>' },
    scarf: { neck: '<path d="M124 250Q200 298 276 250" fill="none" stroke="#3f9bd8" stroke-width="28" stroke-linecap="round"/><path d="M130 244Q200 290 270 244" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="10 14" opacity=".85"/><path d="M236 272L270 280L276 352L236 346Z" fill="#3f9bd8" stroke="#2b78b0" stroke-width="2" stroke-linejoin="round"/><path d="M240 296L273 303M241 318L275 325" stroke="#fff" stroke-width="5" opacity=".85"/><path d="M240 349L274 355" stroke="#e8d27a" stroke-width="5" stroke-dasharray="3 4"/>' },
    // ---- костюми ----
    out_pirate: {
      head: '<path d="M92 118Q200 36 308 118Q304 140 200 128Q96 140 92 118Z" fill="#d83a3a" stroke="#9c2222" stroke-width="2.5" stroke-linejoin="round"/><g fill="#fff" opacity=".9"><circle cx="140" cy="100" r="4"/><circle cx="178" cy="88" r="4"/><circle cx="222" cy="88" r="4"/><circle cx="262" cy="100" r="4"/><circle cx="160" cy="114" r="3.5"/><circle cx="240" cy="114" r="3.5"/></g><path d="M306 114L336 100L330 132L312 124Z" fill="#d83a3a" stroke="#9c2222" stroke-width="2.5" stroke-linejoin="round"/>',
      face: '<path d="M96 120Q150 134 224 150M280 156Q306 146 314 130" fill="none" stroke="#14141a" stroke-width="4"/><ellipse cx="252" cy="166" rx="31" ry="27" fill="#14141a" stroke="#000" stroke-width="2"/><path d="M236 154Q248 148 262 152" stroke="#fff" stroke-width="3" opacity=".35" fill="none" stroke-linecap="round"/>',
      neck: '<path d="M142 254Q200 292 258 254L200 322Z" fill="#c92f2f" stroke="#8f1d1d" stroke-width="2.4" stroke-linejoin="round"/><circle cx="200" cy="284" r="9" fill="#fff"/><circle cx="196" cy="282" r="2.2" fill="#14141a"/><circle cx="204" cy="282" r="2.2" fill="#14141a"/><path d="M196 290H204" stroke="#14141a" stroke-width="2"/>',
      torso: '<g><rect x="80" y="262" width="240" height="140" fill="#f1f1ee"/><g fill="#26262e"><rect x="80" y="276" width="240" height="16"/><rect x="80" y="306" width="240" height="16"/><rect x="80" y="336" width="240" height="16"/></g><rect x="80" y="366" width="240" height="18" fill="#6b4224"/><rect x="186" y="364" width="28" height="22" rx="4" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="2"/></g>'
    },
    out_chef: {
      head: '<path d="M158 94Q150 70 164 56Q150 30 184 22Q204 4 226 22Q262 24 244 56Q256 72 246 94Z" fill="#fff" stroke="#cfd3dc" stroke-width="2.5" stroke-linejoin="round"/><rect x="156" y="84" width="92" height="16" rx="5" fill="#f1f3f7" stroke="#cfd3dc" stroke-width="2.5"/><path d="M180 36Q182 60 178 82M202 26V82M224 36Q222 60 226 82" stroke="#e3e6ee" stroke-width="3" fill="none"/>',
      torso: '<g><rect x="80" y="262" width="240" height="140" fill="#fff"/><path d="M200 262V402" stroke="#d3d6de" stroke-width="3"/><path d="M200 268L156 262M200 268L244 262" stroke="#d3d6de" stroke-width="3"/><g fill="#b9bfcc" stroke="#9aa2b3" stroke-width="1.5"><circle cx="184" cy="310" r="6"/><circle cx="184" cy="342" r="6"/><circle cx="184" cy="374" r="6"/><circle cx="216" cy="310" r="6"/><circle cx="216" cy="342" r="6"/><circle cx="216" cy="374" r="6"/></g><path d="M80 276Q200 300 320 276" fill="none" stroke="#d3d6de" stroke-width="3"/></g>'
    },
    out_ninja: {
      head: '<path d="M84 124Q200 88 316 124L316 150Q200 114 84 150Z" fill="#1d1d26" stroke="#000" stroke-width="2.5" stroke-linejoin="round"/><rect x="168" y="106" width="64" height="34" rx="6" fill="#c8ccd6" stroke="#7d8493" stroke-width="2.5"/><path d="M188 132Q200 106 212 132" fill="none" stroke="#5b6270" stroke-width="3" stroke-linecap="round"/><path d="M316 130L350 112L342 136L352 160L320 146Z" fill="#1d1d26" stroke="#000" stroke-width="2.5" stroke-linejoin="round"/>',
      neck: '<path d="M128 250Q200 296 272 250" fill="none" stroke="#c4232d" stroke-width="18" stroke-linecap="round"/><path d="M262 262L318 300L296 316L252 282Z" fill="#c4232d" stroke="#8d1720" stroke-width="2" stroke-linejoin="round"/>',
      torso: '<g><rect x="80" y="262" width="240" height="140" fill="#23232e"/><path d="M200 270V402" stroke="#3a3a48" stroke-width="3"/><path d="M110 330Q200 350 290 330" stroke="#3a3a48" stroke-width="3" fill="none"/><rect x="80" y="364" width="240" height="14" fill="#c4232d"/><circle cx="200" cy="371" r="8" fill="#8d1720"/></g>'
    },
    out_astro: {
      head: '', face: '<circle cx="200" cy="168" r="142" fill="url(#m2glass)" stroke="#e8edf5" stroke-width="9"/><circle cx="200" cy="168" r="142" fill="none" stroke="#9fb4d1" stroke-width="2" opacity=".7"/><path d="M96 90Q130 46 190 40" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".7"/><path d="M92 112Q96 104 102 98" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".6"/>',
      neck: '<ellipse cx="200" cy="268" rx="112" ry="22" fill="none" stroke="#e8edf5" stroke-width="16"/><ellipse cx="200" cy="268" rx="112" ry="22" fill="none" stroke="#9fb4d1" stroke-width="3" opacity=".8"/><circle cx="116" cy="272" r="7" fill="#e8344e"/><circle cx="284" cy="272" r="7" fill="#3da5f5"/>',
      torso: '<g><rect x="80" y="262" width="240" height="140" fill="#f4f6fa"/><path d="M200 280V402" stroke="#cfd6e4" stroke-width="3"/><rect x="150" y="304" width="100" height="42" rx="8" fill="#d9deea" stroke="#9fb0c9" stroke-width="2"/><circle cx="172" cy="325" r="7" fill="#3da5f5"/><circle cx="200" cy="325" r="7" fill="#ffcf33"/><circle cx="228" cy="325" r="7" fill="#e8344e"/><rect x="80" y="368" width="240" height="14" fill="#9fb0c9"/><circle cx="270" cy="296" r="15" fill="#2d56c9" stroke="#fff" stroke-width="3"/><path d="M270 286L273 293L281 294L275 299L277 307L270 303L263 307L265 299L259 294L267 293Z" fill="#fff"/></g>'
    },
    out_hero: {
      back: '<path d="M126 262Q30 330 56 436L344 436Q370 330 274 262Z" fill="#c5283a" stroke="#8d1727" stroke-width="2.5" stroke-linejoin="round"/><path d="M140 280Q80 340 96 432M260 280Q320 340 304 432" fill="none" stroke="#e24b5c" stroke-width="3" opacity=".7"/>',
      face: '<path fill-rule="evenodd" d="M96 150Q200 118 304 150L304 190Q200 160 96 190Z M148 166m-38 0a38 29 0 1 0 76 0a38 29 0 1 0 -76 0Z M252 166m-38 0a38 29 0 1 0 76 0a38 29 0 1 0 -76 0Z" fill="#2a5bd7" stroke="#183a96" stroke-width="2.5"/><path fill-rule="evenodd" d="M96 150Q200 118 304 150L304 190Q200 160 96 190Z M148 166m-38 0a38 29 0 1 0 76 0a38 29 0 1 0 -76 0Z M252 166m-38 0a38 29 0 1 0 76 0a38 29 0 1 0 -76 0Z" fill="none" stroke="#183a96" stroke-width="2.5"/>',
      neck: '<path d="M132 258Q200 292 268 258" fill="none" stroke="#e8b928" stroke-width="5" stroke-linecap="round"/><circle cx="138" cy="260" r="9" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="2"/><circle cx="262" cy="260" r="9" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="2"/>',
      torso: '<g><rect x="80" y="262" width="240" height="140" fill="#2a5bd7"/><path d="M168 292L232 292L232 332Q200 356 168 332Z" fill="#ffd23a" stroke="#c49100" stroke-width="2.5" stroke-linejoin="round"/><path d="M204 298L190 322H202L196 342L214 316H202Z" fill="#c5283a"/><rect x="80" y="368" width="240" height="14" fill="#e8b928"/></g>'
    },
    out_king: {
      back: '<path d="M126 262Q44 330 62 436L338 436Q356 330 274 262Z" fill="#9d1c33" stroke="#6b1023" stroke-width="2.5" stroke-linejoin="round"/>',
      head: '<path d="M138 96L128 40L166 68L200 28L234 68L272 40L262 96Z" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="2.5" stroke-linejoin="round"/><rect x="136" y="88" width="128" height="14" rx="5" fill="#e6b52e" stroke="#b27d0c" stroke-width="2"/><circle cx="200" cy="38" r="7" fill="#3da5f5"/><circle cx="128" cy="40" r="5.5" fill="#e8344e"/><circle cx="272" cy="40" r="5.5" fill="#e8344e"/><circle cx="166" cy="95" r="4.5" fill="#3ddc97"/><circle cx="234" cy="95" r="4.5" fill="#3ddc97"/>',
      neck: '<path d="M116 252Q200 306 284 252Q290 276 270 284Q200 316 130 284Q110 276 116 252Z" fill="#fbfaf6" stroke="#d6d3c8" stroke-width="2.4" stroke-linejoin="round"/><g fill="#26262e"><circle cx="150" cy="280" r="3.5"/><circle cx="180" cy="296" r="3.5"/><circle cx="220" cy="296" r="3.5"/><circle cx="250" cy="280" r="3.5"/><circle cx="200" cy="304" r="3.5"/></g>',
      torso: '<g><rect x="80" y="262" width="240" height="140" fill="#b3223c"/><path d="M200 290V402" stroke="#e8b928" stroke-width="10"/><g fill="#26262e" opacity=".9"><circle cx="140" cy="330" r="4"/><circle cx="160" cy="360" r="4"/><circle cx="260" cy="330" r="4"/><circle cx="240" cy="360" r="4"/></g><rect x="80" y="388" width="240" height="14" fill="#fbfaf6"/></g>'
    }
  };

  // ---- нові предмети: мемні та новорічні (координати «мультяшної» сітки, як і решта) ----
  function bulbs(n) { var o = ""; var cols = ["#ff4b5c", "#ffd23a", "#4cc9f0", "#7ae582", "#c77dff", "#ff9f1c"];
    for (var i = 0; i < n; i++) { var t = (i + 0.5) / n, x = (1 - t) * (1 - t) * 120 + 2 * (1 - t) * t * 200 + t * t * 280, y = (1 - t) * (1 - t) * 250 + 2 * (1 - t) * t * 306 + t * t * 250;
      o += '<g><circle class="m2-tw" style="animation-delay:' + (i * 0.27).toFixed(2) + 's" cx="' + x.toFixed(1) + '" cy="' + (y + 7).toFixed(1) + '" r="6.5" fill="' + cols[i % 6] + '" stroke="#1d3a24" stroke-width="1.2"/></g>'; } return o; }
  var SANTA_HAT = '<path d="M140 98C146 44 196 12 244 26C272 34 284 62 290 86L272 98Z" fill="#d8283a" stroke="#9c1626" stroke-width="2.5" stroke-linejoin="round"/><path d="M170 90Q200 40 246 38" fill="none" stroke="#f06a77" stroke-width="5" stroke-linecap="round" opacity=".7"/><rect x="128" y="88" width="152" height="22" rx="11" fill="#fff" stroke="#d9dce6" stroke-width="2"/><circle cx="292" cy="86" r="14" fill="#fff" stroke="#d9dce6" stroke-width="2"/>';
  var SNOWFL = function (x, y, c) { return '<g stroke="' + c + '" stroke-width="2.4" stroke-linecap="round"><path d="M' + (x - 6) + " " + y + "H" + (x + 6) + "M" + x + " " + (y - 6) + "V" + (y + 6) + "M" + (x - 4) + " " + (y - 4) + "L" + (x + 4) + " " + (y + 4) + "M" + (x + 4) + " " + (y - 4) + "L" + (x - 4) + " " + (y + 4) + '"/></g>'; };
  var NEW = {
    cigar: { mouth: '<g transform="translate(203 234) rotate(-12) scale(1.3)"><rect x="0" y="-5.5" width="58" height="11" rx="5.5" fill="#7a4a22" stroke="#4a2a10" stroke-width="1.6"/><path d="M4 -2.5H54" stroke="#a8693a" stroke-width="1.6" opacity=".8"/><rect x="13" y="-5.5" width="8" height="11" fill="#d6455d"/><rect x="15.5" y="-5.5" width="3" height="11" fill="url(#m2gold)"/><rect x="52" y="-5.5" width="9" height="11" rx="4" fill="#cfc9c0"/><circle cx="60" cy="0" r="4.4" fill="#ff6a1f"/><circle cx="60" cy="0" r="2.2" fill="#ffd36a"/>' +
      '<g fill="#eee"><circle class="m2-sm" style="animation-delay:0s" cx="62" cy="-6" r="4"/><circle class="m2-sm" style="animation-delay:.9s" cx="62" cy="-6" r="3.2"/><circle class="m2-sm" style="animation-delay:1.8s" cx="62" cy="-6" r="4.4"/></g></g>' },
    gold_chain: { neck: '<path d="M126 254Q200 306 274 254" fill="none" stroke="#b27d0c" stroke-width="7.5" stroke-linecap="round" stroke-dasharray="7 3"/><path d="M126 254Q200 306 274 254" fill="none" stroke="#ffe27a" stroke-width="4" stroke-linecap="round" stroke-dasharray="7 3"/><circle cx="200" cy="299" r="15" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="2.5"/><text x="200" y="306" text-anchor="middle" font-size="20" font-weight="800" font-family="Arial,sans-serif" fill="#8a5d08">$</text>' },
    garland: { neck: '<path d="M120 250Q200 306 280 250" fill="none" stroke="#2a6b3a" stroke-width="4" stroke-linecap="round"/>' + bulbs(7) },
    glasses_deal: { face: '<g fill="#0c0c10"><rect x="100" y="150" width="96" height="22"/><rect x="108" y="172" width="80" height="18"/><rect x="120" y="190" width="56" height="12"/><rect x="204" y="150" width="96" height="22"/><rect x="212" y="172" width="80" height="18"/><rect x="224" y="190" width="56" height="12"/><rect x="188" y="152" width="24" height="12"/><rect x="84" y="148" width="18" height="8"/><rect x="298" y="148" width="18" height="8"/></g><g fill="#fff" opacity=".85"><rect x="112" y="155" width="14" height="6"/><rect x="216" y="155" width="14" height="6"/></g>' },
    hat_santa: { head: SANTA_HAT },
    hat_deer: { head: '<g fill="none" stroke="#7a4a22" stroke-width="8" stroke-linecap="round"><path d="M138 98Q128 60 114 30M126 66Q108 62 96 46M134 82Q148 66 152 52"/>' + mir('<path d="M138 98Q128 60 114 30M126 66Q108 62 96 46M134 82Q148 66 152 52"/>') + '</g><g fill="none" stroke="#a8693a" stroke-width="2.5" stroke-linecap="round" opacity=".8"><path d="M140 94Q131 60 118 36"/>' + mir('<path d="M140 94Q131 60 118 36"/>') + '</g>' },
    beer_lviv: { hand: '<g transform="translate(262 -52) scale(1.22) rotate(4 0 350)"><path d="M-9 306H9V326Q9 332 14 338V392Q14 398 8 398H-8Q-14 398 -14 392V338Q-9 332 -9 326Z" fill="#6b3a14" stroke="#3a1d08" stroke-width="2"/><rect x="-10" y="298" width="20" height="9" rx="2" fill="#d6283a" stroke="#8a1424" stroke-width="1.5"/><rect x="-14" y="346" width="28" height="30" fill="#f7f0dc" stroke="#b3122b" stroke-width="1.5"/><rect x="-14" y="346" width="28" height="7" fill="#b3122b"/><text x="0" y="364" text-anchor="middle" font-size="5.6" font-weight="800" font-family="Arial,sans-serif" fill="#b3122b">ЛЬВІВСЬКЕ</text><text x="0" y="371" text-anchor="middle" font-size="4.4" font-weight="700" font-family="Arial,sans-serif" fill="#1f6b3a">РІЗДВЯНЕ</text><path d="M-6 340Q-2 336 2 340Q-2 344 -6 340ZM2 340Q6 336 10 340Q6 344 2 340Z" fill="#2f9a4f"/><circle cx="2" cy="341" r="2.2" fill="#d6283a"/><path d="M-9 345Q0 342 9 345" fill="none" stroke="#fff" stroke-width="1" opacity=".5"/><ellipse cx="0" cy="388" rx="20" ry="13" fill="#b4afa2" stroke="#8a8578" stroke-width="1.8"/><path d="M-9 382V394M0 380V396M9 382V394" stroke="#8a8578" stroke-width="1.6" stroke-linecap="round"/></g>' },
    champagne: { hand: '<g transform="translate(262 -52) scale(1.22) rotate(4 0 350)"><path d="M-7 300H7V338Q15 350 15 362V394Q15 399 9 399H-9Q-15 399 -15 394V362Q-7 350 -7 338Z" fill="#1f4d2b" stroke="#0e2915" stroke-width="2"/><rect x="-8" y="296" width="16" height="26" rx="2" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="1.5"/><rect x="-15" y="358" width="30" height="26" fill="#f4e7b0" stroke="#b27d0c" stroke-width="1.5"/><text x="0" y="375" text-anchor="middle" font-size="6" font-weight="800" font-family="Arial,sans-serif" fill="#8a5d08">2027</text><circle class="m2-sm" style="animation-delay:.2s" cx="0" cy="292" r="3.4" fill="#fff"/><circle class="m2-sm" style="animation-delay:1.1s" cx="4" cy="292" r="2.6" fill="#fff"/><ellipse cx="0" cy="392" rx="20" ry="12" fill="#b4afa2" stroke="#8a8578" stroke-width="1.8"/><path d="M-9 386V397M0 384V399M9 386V397" stroke="#8a8578" stroke-width="1.6" stroke-linecap="round"/></g>' },
    out_santa: {
      head: SANTA_HAT,
      neck: '<path d="M122 252Q200 304 278 252" fill="none" stroke="#fff" stroke-width="24" stroke-linecap="round"/><path d="M122 252Q200 304 278 252" fill="none" stroke="#e6e9f2" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>',
      torso: '<g><rect x="80" y="262" width="240" height="140" fill="#d8283a"/><rect x="186" y="262" width="28" height="140" fill="#fff"/><rect x="80" y="356" width="240" height="18" fill="#1c1c24"/><rect x="184" y="352" width="32" height="26" rx="4" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="2.5"/><rect x="192" y="359" width="16" height="12" rx="2" fill="#1c1c24"/><rect x="80" y="388" width="240" height="14" fill="#fff"/><g fill="#fff"><circle cx="150" cy="300" r="3"/><circle cx="250" cy="310" r="3"/><circle cx="130" cy="330" r="2.5"/><circle cx="270" cy="338" r="2.5"/></g></g>'
    },
    out_sweater: {
      neck: '<path d="M124 250Q200 300 276 250" fill="none" stroke="#8e1a22" stroke-width="22" stroke-linecap="round"/><path d="M128 247Q200 295 272 247" fill="none" stroke="#c4414a" stroke-width="3" stroke-dasharray="3 5" stroke-linecap="round" opacity=".8"/>',
      torso: '<g><rect x="80" y="262" width="240" height="140" fill="#b3222c"/><rect x="80" y="296" width="240" height="14" fill="#f4f1e6"/><rect x="80" y="352" width="240" height="14" fill="#f4f1e6"/><g stroke="#2f7a4a" stroke-width="3" fill="none"><path d="M80 303H320M80 359H320" stroke-dasharray="5 5"/></g>' + [[120, 328], [160, 330], [200, 328], [240, 330], [280, 328]].map(function (p) { return SNOWFL(p[0], p[1], "#fff"); }).join("") + [[120, 384], [160, 386], [200, 384], [240, 386], [280, 384]].map(function (p) { return SNOWFL(p[0], p[1], "#f4f1e6"); }).join("") + '<rect x="80" y="394" width="240" height="8" fill="#8e1a22"/></g>'
    }
  };
  // за мотивами мемів: метелик, вінок, зимовий шарф
  NEW.butterfly = { face: '<g transform="translate(202 196) rotate(-14) scale(.62)" stroke="#b5651d" stroke-width="1.6" stroke-linejoin="round"><path d="M0 0C-8 -34 -44 -40 -46 -20C-47 -4 -22 2 0 0Z" fill="#ffc06a"/><path d="M0 0C8 -34 44 -40 46 -20C47 -4 22 2 0 0Z" fill="#ffc06a"/><path d="M0 0C-20 2 -34 12 -28 22C-20 32 -4 16 0 0Z" fill="#ffe0ad"/><path d="M0 0C20 2 34 12 28 22C20 32 4 16 0 0Z" fill="#ffe0ad"/><g fill="#fff" stroke="none"><circle cx="-34" cy="-19" r="4"/><circle cx="34" cy="-19" r="4"/><circle cx="-20" cy="14" r="2.6"/><circle cx="20" cy="14" r="2.6"/></g><path d="M0 -10V14" stroke="#4a2a10" stroke-width="5" stroke-linecap="round"/><path d="M-1 -10Q-6 -20 -12 -22M1 -10Q6 -20 12 -22" stroke="#4a2a10" fill="none" stroke-linecap="round"/></g>' };
  NEW.wreath = { head: (function () {
    var o = '<path d="M122 96Q200 52 284 94" fill="none" stroke="#3f8f46" stroke-width="11" stroke-linecap="round"/>', c = ["#fff", "#c77dff", "#ffd23a", "#fff", "#6a8bff", "#fff", "#ff8fb8", "#ffd23a", "#fff"];
    for (var i = 0; i < 9; i++) { var t = i / 8, x = (1 - t) * (1 - t) * 122 + 2 * t * (1 - t) * 200 + t * t * 284, y = (1 - t) * (1 - t) * 96 + 2 * t * (1 - t) * 52 + t * t * 94, r = i % 3 ? 7 : 8.6; o += '<path d="M' + (x - 14) + " " + (y + 5) + "Q" + (x - 8) + " " + (y - 18) + " " + (x + 2) + " " + (y - 16) + "Q" + x + " " + y + " " + (x - 14) + " " + (y + 5) + 'Z" fill="#58b35c"/>'; for (var a = 0; a < 6; a++) o += '<circle cx="' + (x + r * Math.cos(a * 1.047)).toFixed(1) + '" cy="' + (y + r * Math.sin(a * 1.047)).toFixed(1) + '" r="' + (r * .62).toFixed(1) + '" fill="' + c[i] + '" stroke="rgba(0,0,0,.18)" stroke-width=".8"/>'; o += '<circle cx="' + x + '" cy="' + y + '" r="' + r * .55 + '" fill="' + (c[i] === "#ffd23a" ? "#b8690f" : "#ffc02e") + '"/>'; }
    return o; })() };
  NEW.scarf_snow = { neck: '<path d="M122 250Q200 300 278 250" fill="none" stroke="#a3142a" stroke-width="34" stroke-linecap="round"/><path d="M122 250Q200 300 278 250" fill="none" stroke="#d3263d" stroke-width="29" stroke-linecap="round"/><path d="M226 272L264 278L272 346L230 342Z" fill="#d3263d" stroke="#a3142a" stroke-width="2.5" stroke-linejoin="round"/><path d="M233 343V354M243 344V356M253 345V356M263 346V357" stroke="#d3263d" stroke-width="5" stroke-linecap="round"/>' + SNOWFL(152, 263, "#fff") + SNOWFL(200, 275, "#fff") + SNOWFL(248, 263, "#fff") + SNOWFL(249, 316, "#fff") };
  // речі, вирізані з мемів: координати фото (736×718), сидять на тій самій морді
  function pic(slot, name, x, y, w, h) { return '<g transform="translate(16.99 ' + (slot === "head" ? -21.11 : 36.89) + ') scale(.48544)"><image href="/assets/meme/' + name + '.webp?v=1" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" preserveAspectRatio="none"/></g>'; }
  function inPhoto(slot, s) { return '<g transform="translate(16.99 ' + (slot === "head" ? -21.11 : 36.89) + ') scale(.48544)">' + s + "</g>"; }
  SANTA_HAT = pic("head", "hat_santa", 276, 58.7, 394, 277.3);
  NEW.wreath = { head: pic("head", "wreath", 160, 101.3, 460, 194.7) };
  NEW.hat_party = { head: pic("head", "hat_party", 256.7, -30.7, 286, 266.7) };
  NEW.scarf_snow = { neck: inPhoto("neck", '<path d="M' + [0, 1, 2, 3, 4, 5, 6].map(function (i) { return (232 + i * 19) + " 648v" + (30 + i % 2 * 6); }).join("M") + '" stroke="#a80f1c" stroke-width="13" stroke-linecap="round"/>') + pic("neck", "scarf_snow", 153.3, 440, 448.7, 216) };
  NEW.out_soldier = (function () {
    var c = ["#6f7a4e", "#8d8a5c", "#4c5a3a", "#a39a70", "#39442d"], px = "", seed = 7, R = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (var y = 455; y < 740; y += 13) for (var x = 130; x < 625; x += 13) if (R() < .62) px += '<rect x="' + x + '" y="' + y + '" width="' + (R() < .4 ? 26 : 13) + '" height="13" fill="' + c[Math.floor(R() * 5)] + '"/>';
    var net = ""; for (var i = 0; i < 17; i++) net += "M" + (170 + i * 26) + " 80l-110 170M" + (170 + i * 26) + " 80l110 170";
    return {
      torso: '<g transform="translate(16.99 36.89) scale(.48544)"><rect x="120" y="455" width="520" height="290" fill="#7c8258"/>' + px + '<path d="M376 470V745" stroke="#333c27" stroke-width="7"/><path d="M196 590h96v66h-96zM462 590h96v66h-96z" fill="#69734a" stroke="#333c27" stroke-width="5"/><path d="M196 610h96M462 610h96" stroke="#333c27" stroke-width="4"/><g transform="translate(476 545)"><rect width="66" height="18" fill="#2f7de1"/><rect y="18" width="66" height="18" fill="#ffd400"/><rect width="66" height="36" fill="none" stroke="#333c27" stroke-width="4"/></g></g>',
      neck: inPhoto("neck", '<path d="M170 452Q280 520 372 548L340 590Q230 560 158 490ZM582 452Q474 520 380 548L412 590Q524 560 594 490Z" fill="#68734a" stroke="#333c27" stroke-width="6" stroke-linejoin="round"/>'),
      head: inPhoto("head", '<defs><radialGradient id="m2helm" cx="38%" cy="18%" r="95%"><stop offset="0" stop-color="#a5a673"/><stop offset=".45" stop-color="#757a4d"/><stop offset="1" stop-color="#363c25"/></radialGradient><clipPath id="m2helmc"><path d="M186 236C176 60 572 52 570 236Q378 184 186 236Z"/></clipPath></defs><path d="M200 232Q176 330 210 402M556 232Q584 330 548 402" fill="none" stroke="#3b3324" stroke-width="13" stroke-linecap="round"/><path d="M186 236C176 60 572 52 570 236Q378 184 186 236Z" fill="url(#m2helm)" stroke="#2c311e" stroke-width="5" stroke-linejoin="round"/><g clip-path="url(#m2helmc)"><path d="' + net + '" stroke="#2c311e" stroke-width="2.6" opacity=".45" fill="none"/></g><path d="M184 240Q378 186 572 240" fill="none" stroke="#2c311e" stroke-width="13" stroke-linecap="round"/><path d="M186 235Q378 181 570 235" fill="none" stroke="#8f9160" stroke-width="4" stroke-linecap="round" opacity=".8"/>')
    };
  })();
  for (var nk in NEW) ITEM[nk] = NEW[nk];
  ITEM.hat_santa.head = SANTA_HAT; ITEM.out_santa.head = ITEM.hat_santa.head; ITEM.out_chef.head = '<g transform="translate(0 -14)">' + ITEM.out_chef.head + '</g>';
  // рукави костюмів (малюються на передніх лапах)
  function SL(x, c, cuff, extra) {
    return '<rect x="' + (x - 24) + '" y="318" width="48" height="56" rx="15" fill="' + c + '" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/>' + (extra ? extra(x) : "") + (cuff ? '<rect x="' + (x - 24) + '" y="364" width="48" height="11" rx="5" fill="' + cuff + '"/>' : "");
  }
  var SLEEVE = {
    out_pirate: function (x) { return SL(x, "#f1f1ee", "#c92f2f", function (x) { return '<rect x="' + (x - 24) + '" y="332" width="48" height="10" fill="#26262e"/><rect x="' + (x - 24) + '" y="350" width="48" height="10" fill="#26262e"/>'; }); },
    out_chef: function (x) { return SL(x, "#fff", "#d3d6de"); },
    out_ninja: function (x) { return SL(x, "#23232e", "#c4232d"); },
    out_astro: function (x) { return SL(x, "#f4f6fa", "#9fb0c9"); },
    out_hero: function (x) { return SL(x, "#2a5bd7", "#e8b928"); },
    out_king: function (x) { return SL(x, "#b3223c", "#fbfaf6"); }
  };
  // ліжечка: back — за котом, front — перед лапами
  var BED = {
    bed_pillow: { back: '<ellipse cx="200" cy="420" rx="176" ry="30" fill="#7566d8" stroke="#4e3fa8" stroke-width="2.5"/><ellipse cx="200" cy="412" rx="150" ry="18" fill="#8a7cf0"/>', front: '<path d="M30 424Q200 470 370 424Q360 452 200 456Q40 452 30 424Z" fill="#6455c9" stroke="#4e3fa8" stroke-width="2.5" stroke-linejoin="round"/><circle cx="200" cy="440" r="5" fill="#cfc8ff"/><circle cx="110" cy="436" r="4" fill="#cfc8ff"/><circle cx="290" cy="436" r="4" fill="#cfc8ff"/>' },
    bed_basket: { back: '<ellipse cx="200" cy="400" rx="168" ry="30" fill="#7a5530" stroke="#4e3418" stroke-width="2.5"/><ellipse cx="200" cy="400" rx="148" ry="22" fill="#3b2a18"/>', front: '<path d="M32 402Q200 456 368 402L350 450Q200 482 50 450Z" fill="#c8924f" stroke="#7a5530" stroke-width="2.5" stroke-linejoin="round"/><g stroke="#9b6c36" stroke-width="3" fill="none"><path d="M42 420Q200 470 358 420M46 436Q200 484 354 436"/><path d="M90 412V462M140 424V470M200 430V474M260 424V470M310 412V462" stroke-width="2.4" opacity=".7"/></g>' },
    bed_tent: { back: '<path d="M10 442L200 -4L390 442Z" fill="#3da9a0" stroke="#237a73" stroke-width="3" stroke-linejoin="round"/><path d="M200 -4L120 442M200 -4L280 442" stroke="#2d8a82" stroke-width="3" opacity=".7"/><path d="M200 60L116 442H284Z" fill="#1c5c56"/><circle cx="200" cy="-6" r="6" fill="#ffe28a"/>', front: '<path d="M10 442L120 210L158 442Z" fill="#46bdb3" stroke="#237a73" stroke-width="3" stroke-linejoin="round"/><path d="M390 442L280 210L242 442Z" fill="#46bdb3" stroke="#237a73" stroke-width="3" stroke-linejoin="round"/><path d="M10 442H390" stroke="#237a73" stroke-width="4"/>' },
    bed_castle: { back: '<g stroke="#6b6f7c" stroke-width="2.5" stroke-linejoin="round"><rect x="40" y="190" width="320" height="252" fill="#a9adba"/><path d="M40 190V166H66V190ZM94 190V166H120V190ZM148 190V166H174V190ZM226 190V166H252V190ZM280 190V166H306V190ZM334 190V166H360V190Z" fill="#a9adba"/><rect x="14" y="120" width="70" height="322" fill="#b9bdc9"/><rect x="316" y="120" width="70" height="322" fill="#b9bdc9"/><path d="M8 120L49 56L90 120Z" fill="#d1405a"/><path d="M310 120L351 56L392 120Z" fill="#d1405a"/><path d="M49 56V28M351 56V28" stroke="#4a4e5a" stroke-width="3"/><path d="M49 28L74 36L49 44ZM351 28L376 36L351 44Z" fill="#ffd23a" stroke="#c49100" stroke-width="1.5"/></g><g fill="#7f8493"><rect x="34" y="170" width="14" height="30" rx="7"/><rect x="352" y="170" width="14" height="30" rx="7"/></g>', front: '<g stroke="#6b6f7c" stroke-width="2.5"><rect x="14" y="414" width="372" height="40" fill="#c4c8d4"/><path d="M14 434H386M80 414V434M160 414V434M240 414V434M320 414V434M40 434V454M120 434V454M200 434V454M280 434V454M360 434V454" fill="none" stroke-width="2"/></g>' }
  };
  // іграшки (з'являються під час гри)
  var TOY = {
    ball: '<circle r="22" fill="#e8483f" stroke="#a82c25" stroke-width="2.5"/><path d="M-22 0Q0 -12 22 0" fill="none" stroke="#fff" stroke-width="4"/><circle cx="-7" cy="-9" r="5" fill="#fff" opacity=".5"/>',
    mouse: '<ellipse rx="28" ry="17" fill="#9aa0ad" stroke="#6b7180" stroke-width="2.5"/><circle cx="-20" cy="-14" r="9" fill="#f2b6c1" stroke="#6b7180" stroke-width="2"/><circle cx="-6" cy="-18" r="9" fill="#f2b6c1" stroke="#6b7180" stroke-width="2"/><circle cx="-27" cy="1" r="3" fill="#14141a"/><circle cx="-30" cy="4" r="3" fill="#e8483f"/><path d="M26 0Q46 -2 52 -18" fill="none" stroke="#e7a1ad" stroke-width="4" stroke-linecap="round"/>',
    yarn: '<circle r="22" fill="#f06ca8" stroke="#b83c78" stroke-width="2.5"/><path d="M-18 -8Q0 4 18 -10M-20 2Q0 16 20 2M-12 14Q2 8 14 16" fill="none" stroke="#ffd0e6" stroke-width="3"/><path d="M14 18Q36 30 52 16" fill="none" stroke="#f06ca8" stroke-width="4" stroke-linecap="round"/>',
    bellball: '<circle r="22" fill="url(#m2gold)" stroke="#b27d0c" stroke-width="2.5"/><path d="M-22 4H22" stroke="#8a5d08" stroke-width="3"/><circle cy="12" r="4" fill="#8a5d08"/><circle cx="-8" cy="-9" r="5" fill="#fff" opacity=".55"/>',
    laser: '<circle r="34" fill="#ff3b3b" opacity=".28"/><circle r="20" fill="#ff3b3b" opacity=".45"/><circle r="9" fill="#ff5a5a"/><circle r="3.5" fill="#fff"/>',
    plush: '<path d="M-34 0Q-18 -22 8 -18Q26 -16 36 -26L34 -2L38 22Q22 12 8 16Q-18 20 -34 0Z" fill="#3ac4c0" stroke="#237a77" stroke-width="2.5" stroke-linejoin="round"/><circle cx="-20" cy="-3" r="3.6" fill="#14141a"/><path d="M-4 -12Q4 0 -2 12" fill="none" stroke="#237a77" stroke-width="2.5"/><circle cx="-23" cy="-5" r="1.2" fill="#fff"/>'
  };
  var BOWL = '<g><ellipse cx="200" cy="432" rx="52" ry="14" fill="#5a5a66" stroke="#3a3a44" stroke-width="2.5"/><path d="M150 426Q200 446 250 426Q248 438 200 444Q152 438 150 426Z" fill="#7a7a88"/><ellipse cx="200" cy="424" rx="40" ry="9" fill="#8a5a38"/><g fill="#a8714a"><circle cx="180" cy="421" r="5"/><circle cx="198" cy="424" r="5"/><circle cx="216" cy="421" r="5"/><circle cx="190" cy="427" r="4"/><circle cx="208" cy="427" r="4"/></g></g>';
  // постійні ефекти
  var FX = {
    fx_hearts: '<g fill="#ff6b9a">' + [0, 1, 2, 3].map(function (i) { return '<path class="m2-fl" style="animation-delay:' + (i * 0.9) + 's" d="M' + (90 + i * 70) + ' 300c-10-14-26-2-14 12l14 14 14-14c12-14-4-26-14-12z"/>'; }).join("") + "</g>",
    fx_stars: '<g fill="#ffe28a">' + [[60, 120], [340, 100], [330, 250], [70, 270], [200, -20]].map(function (p, i) { return '<path class="m2-tw" style="animation-delay:' + (i * 0.5) + 's" d="M' + p[0] + " " + (p[1] - 13) + "L" + (p[0] + 4) + " " + (p[1] - 4) + "L" + (p[0] + 13) + " " + p[1] + "L" + (p[0] + 4) + " " + (p[1] + 4) + "L" + p[0] + " " + (p[1] + 13) + "L" + (p[0] - 4) + " " + (p[1] + 4) + "L" + (p[0] - 13) + " " + p[1] + "L" + (p[0] - 4) + " " + (p[1] - 4) + 'Z"/>'; }).join("") + "</g>",
    fx_confetti: [["#ff5c8a", 40], ["#ffd23a", 100], ["#4cc9f0", 160], ["#7ae582", 230], ["#c77dff", 290], ["#ff9f1c", 350]].map(function (c, i) { return '<rect class="m2-cf" style="animation-delay:' + (i * 0.45) + 's" x="' + c[1] + '" y="-40" width="9" height="14" rx="2" fill="' + c[0] + '"/>'; }).join("")
  };


  function FXNEW() {
    var fl = ""; for (var k = 0; k < 16; k++) { var x = -20 + k * 27 + (k % 3) * 6; fl += '<circle class="m2-cf" style="animation-delay:' + (k * 0.37).toFixed(2) + "s;animation-duration:" + (3.4 + (k % 4) * 0.7).toFixed(1) + 's" cx="' + x + '" cy="-30" r="' + (3 + (k % 3)) + '" fill="#fff"/>'; }
    FX.fx_snow = '<g opacity=".95">' + fl + "</g>";
    var cols = ["#ff5c8a", "#ffd23a", "#4cc9f0", "#7ae582"], fw = "";
    [[60, 40], [340, 70], [210, -10], [320, 220]].forEach(function (p, n) {
      var rays = ""; for (var a = 0; a < 10; a++) { rays += '<path d="M0 -9L0 -30" stroke="' + cols[(n + a) % 4] + '" stroke-width="3.4" stroke-linecap="round" transform="rotate(' + a * 36 + ')"/><circle cx="0" cy="-38" r="2.4" fill="' + cols[(n + a + 1) % 4] + '" transform="rotate(' + (a * 36 + 18) + ')"/>'; }
      fw += '<g transform="translate(' + p[0] + " " + p[1] + ')"><g class="m2-fw" style="animation-delay:' + (n * 0.6).toFixed(1) + 's">' + rays + "</g></g>";
    });
    FX.fx_fireworks = fw;
  }
  FXNEW();
  // ---------- CSS (вставляється один раз) ----------
  var CSS = ".m2{position:absolute;left:0;top:0;right:0;bottom:0;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;cursor:pointer}" +
    ".m2 svg{width:100%;height:100%;display:block;overflow:visible}.m2-breath,.m2-headb,.m2-headw,.m2-bodyw,.m2-tail,.m2-earL,.m2-earR,.m2-lid,.m2-pawR,.m2-look,.m2-fl,.m2-tw,.m2-cf,.m2-aura,.m2-toy,.m2-bowl{transform-box:fill-box}" +
    ".m2-breath{transform-origin:50% 100%;animation:m2b 3.8s ease-in-out infinite}@keyframes m2b{0%,100%{transform:scale(1,1)}50%{transform:scale(1.012,1.022)}}" +
    ".m2-headb{transform-origin:50% 100%;animation:m2hb 3.8s ease-in-out infinite}@keyframes m2hb{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.6px)}}" +
    ".m2-bodyw,.m2-headw{transform-origin:50% 100%;transition:transform .5s ease}" +
    ".m2-tail{transform-origin:2% 92%;animation:m2t 3.4s ease-in-out infinite}@keyframes m2t{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(7deg)}}" +
    ".m2-earL{transform-origin:70% 100%;transition:transform .35s ease}.m2-earR{transform-origin:30% 100%;transition:transform .35s ease}" +
    ".m2.e-angry .m2-earL,.m2.e-offended .m2-earL{transform:rotate(-24deg)}.m2.e-angry .m2-earR,.m2.e-offended .m2-earR{transform:rotate(24deg)}" +
    ".m2.e-sad .m2-earL,.m2.e-sleepy .m2-earL,.m2.e-sleeping .m2-earL{transform:rotate(-13deg)}.m2.e-sad .m2-earR,.m2.e-sleepy .m2-earR,.m2.e-sleeping .m2-earR{transform:rotate(13deg)}" +
    ".m2.e-playful .m2-earL,.m2.e-surprised .m2-earL{transform:rotate(5deg) translateY(-3px)}.m2.e-playful .m2-earR,.m2.e-surprised .m2-earR{transform:rotate(-5deg) translateY(-3px)}" +
    ".m2.tw-L .m2-earL{animation:m2twL .38s ease-in-out}.m2.tw-R .m2-earR{animation:m2twR .38s ease-in-out}" +
    "@keyframes m2twL{0%,100%{transform:rotate(0)}40%{transform:rotate(-14deg)}70%{transform:rotate(4deg)}}@keyframes m2twR{0%,100%{transform:rotate(0)}40%{transform:rotate(14deg)}70%{transform:rotate(-4deg)}}" +
    ".m2 .m2-ex{display:none}.m2.e-love .x-love,.m2.e-lol .x-lol,.m2.e-hype .x-hype,.m2.e-smug .x-smug,.m2.e-cry .x-cry,.m2.e-neutral .x-neutral,.m2.e-happy .x-happy,.m2.e-surprised .x-surprised,.m2.e-angry .x-angry,.m2.e-sad .x-sad,.m2.e-sleepy .x-sleepy,.m2.e-hungry .x-hungry,.m2.e-playful .x-playful,.m2.e-offended .x-offended,.m2.e-sleeping .x-sleeping{display:inline}" +
    ".m2.e-chew .x-chewA{display:inline;animation:m2chewA .5s steps(1) infinite}.m2.e-chew .x-chewB{display:inline;animation:m2chewB .5s steps(1) infinite}@keyframes m2chewA{0%{opacity:1}50%{opacity:0}100%{opacity:1}}@keyframes m2chewB{0%{opacity:0}50%{opacity:1}100%{opacity:0}}" +
    ".m2 .m2-lid{opacity:0;transform-origin:50% 0%;transform:scaleY(0);display:none}.m2.cb .m2-lid{display:inline}.m2.blink .m2-lid{animation:m2bl .17s ease-in-out}@keyframes m2bl{0%{transform:scaleY(0);opacity:1}50%{transform:scaleY(1);opacity:1}100%{transform:scaleY(0);opacity:1}}" +
    ".m2.look-l .m2-look{transform:translateX(-5px)}.m2.look-r .m2-look{transform:translateX(5px)}.m2 .m2-look{transition:transform .25s}" +
    ".m2 .m2-pawR{transform-origin:50% 0%}.m2 .m2-toy,.m2 .m2-bowl{display:none}" +
    /* реакції */
    ".m2.r-pet .m2-headw{animation:m2pet 1.7s ease-in-out}@keyframes m2pet{0%{transform:none}15%{transform:translateY(-7px) rotate(-4deg)}40%{transform:translateY(-4px) rotate(3deg)}65%{transform:translateY(-6px) rotate(-3deg)}100%{transform:none}}" +
    ".m2.r-pet .m2-bodyw{animation:m2purr .09s linear 16}@keyframes m2purr{0%,100%{transform:translateX(0)}50%{transform:translateX(1.2px)}}" +
    ".m2.r-feed .m2-bowl{display:inline;animation:m2fade 2.6s ease-in-out}@keyframes m2fade{0%{opacity:0;transform:translateY(14px)}12%,85%{opacity:1;transform:none}100%{opacity:0;transform:translateY(8px)}}" +
    ".m2.r-feed .m2-headw{animation:m2chew .5s ease-in-out 5}@keyframes m2chew{0%,100%{transform:none}50%{transform:translateY(5px) rotate(1.5deg)}}" +
    ".m2.r-play .m2-toy{display:inline;animation:m2toy .65s ease-in-out 4}@keyframes m2toy{0%,100%{transform:translate(0,0) rotate(0)}25%{transform:translate(-22px,-34px) rotate(-30deg)}50%{transform:translate(8px,-12px) rotate(20deg)}75%{transform:translate(26px,-30px) rotate(40deg)}}" +
    ".m2.r-play .m2-pawR{animation:m2swipe .65s ease-in-out 4}@keyframes m2swipe{0%,100%{transform:rotate(0)}45%{transform:rotate(-28deg) translateY(-8px)}}" +
    ".m2.r-play .m2-bodyw{animation:m2wob .65s ease-in-out 4}@keyframes m2wob{0%,100%{transform:none}50%{transform:translateX(-4px) rotate(-1.4deg)}}" +
    ".m2.r-play .m2-headw{animation:m2look .65s ease-in-out 4}@keyframes m2look{0%,100%{transform:rotate(3deg)}50%{transform:rotate(-4deg) translateY(-3px)}}" +
    ".m2.sleeping .m2-headw{transform:translateY(16px) rotate(-5deg)}.m2.sleeping .m2-bodyw{transform:scale(1.02,.96)}.m2.sleeping .m2-breath{animation-duration:5.4s}.m2.sleeping .m2-tail{animation-duration:7s}" +
    ".m2.r-wake .m2-bodyw{animation:m2str 1.1s ease-in-out}@keyframes m2str{0%{transform:scale(1.02,.96)}35%{transform:scale(.95,1.1)}70%{transform:scale(1.05,.95)}100%{transform:none}}" +
    ".m2.r-no .m2-headw{animation:m2no .6s ease-in-out 2}@keyframes m2no{0%,100%{transform:none}25%{transform:rotate(-7deg)}75%{transform:rotate(7deg)}}" +
    ".m2.r-jump .m2-bodyw{animation:m2jump 1s ease-out}.m2.r-jump .m2-headw{animation:m2jump 1s ease-out}@keyframes m2jump{0%{transform:none}25%{transform:translateY(-34px) scale(.97,1.05)}50%{transform:none}70%{transform:translateY(-14px)}100%{transform:none}}" +
    ".m2.r-pop .m2-bodyw{animation:m2pop .55s ease-out}@keyframes m2pop{0%{transform:none}30%{transform:scale(1.06,1.04)}100%{transform:none}}" +
    ".m2.r-nod .m2-headw{animation:m2nod .8s ease-in-out}@keyframes m2nod{0%,100%{transform:none}30%{transform:rotate(6deg) translateY(4px)}60%{transform:rotate(-2deg)}}" +
    /* ефекти */
    ".m2-fl{animation:m2fl 3.6s ease-in infinite;opacity:0}@keyframes m2fl{0%{transform:translateY(0) scale(.7);opacity:0}15%{opacity:.95}100%{transform:translateY(-120px) scale(1.15);opacity:0}}" +
    ".m2-tw{animation:m2tw 2s ease-in-out infinite;transform-origin:50% 50%}@keyframes m2tw{0%,100%{transform:scale(.3);opacity:.2}50%{transform:scale(1.1) rotate(20deg);opacity:1}}" +
    ".m2-cf{animation:m2cf 3.2s linear infinite;opacity:0}@keyframes m2cf{0%{transform:translateY(0) rotate(0);opacity:1}100%{transform:translateY(470px) rotate(420deg);opacity:1}}" +
    ".m2-aura{animation:m2au 3s ease-in-out infinite;transform-origin:50% 50%}@keyframes m2au{0%,100%{transform:scale(.94);opacity:.75}50%{transform:scale(1.06);opacity:1}}" +
    /* частинки */
    ".m2-fx{position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;overflow:hidden}.m2-p{position:absolute;font-size:18px;line-height:1;opacity:0;animation:m2p 1.7s ease-out forwards;will-change:transform,opacity}" +
    "@keyframes m2p{0%{transform:translate(0,0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translate(var(--dx,0),var(--dy,-70px)) scale(1.1);opacity:0}}" +
    ".m2-off *{animation-play-state:paused!important}" +
    "@media (prefers-reduced-motion:reduce){.m2-breath,.m2-headb,.m2-tail,.m2-fl,.m2-tw,.m2-cf,.m2-aura{animation:none!important}}";

  var CSS2 = ".m2-sm{animation:m2sm 2.7s ease-out infinite;opacity:0;transform-box:fill-box;transform-origin:50% 50%}@keyframes m2sm{0%{transform:translate(0,0) scale(.5);opacity:0}15%{opacity:.8}100%{transform:translate(12px,-46px) scale(2.2);opacity:0}}" +
    ".m2-fw{animation:m2fw 2.6s ease-out infinite;opacity:0;transform-box:fill-box;transform-origin:50% 50%}@keyframes m2fw{0%{transform:scale(.1);opacity:1}65%{opacity:1}100%{transform:scale(1.6);opacity:0}}" +
    ".m2-tr{animation:m2tr 1.5s ease-in infinite;transform-box:fill-box}@keyframes m2tr{0%{transform:translateY(-4px) scale(.8);opacity:.9}100%{transform:translateY(26px) scale(1);opacity:0}}" +
    ".m2-ea{opacity:0;transition:opacity .35s}.m2 svg{color:#ffd23a}" +
    ".m2.e-happy .m2-ea,.m2.e-lol .m2-ea{opacity:.7}.m2.e-love .m2-ea{opacity:.8}.m2.e-love svg{color:#ff5c8a}.m2.e-angry svg{color:#ff2a2a}.m2.e-angry .m2-ea{opacity:.9;animation:m2au 0.8s ease-in-out infinite}" +
    ".m2.e-sad .m2-ea,.m2.e-cry .m2-ea{opacity:.75}.m2.e-sad svg,.m2.e-cry svg{color:#4aa3ff}.m2.e-surprised .m2-ea{opacity:.8}.m2.e-surprised svg{color:#fff3a0}.m2.e-hype .m2-ea{opacity:.9}.m2.e-hype svg{color:#ff7a1a}" +
    ".m2.e-hungry .m2-ea,.m2.e-playful .m2-ea{opacity:.5}.m2.e-playful svg{color:#7ae582}.m2.e-hungry svg{color:#ffb347}.m2.e-offended .m2-ea{opacity:.6}.m2.e-offended svg{color:#c77dff}.m2.e-sleeping .m2-ea,.m2.e-sleepy .m2-ea{opacity:.55}.m2.e-sleeping svg,.m2.e-sleepy svg{color:#6a7bff}.m2.e-smug .m2-ea{opacity:.55}.m2.e-smug svg{color:#c77dff}" +
    ".m2.e-angry .m2-twg{animation:m2shk .1s linear infinite}@keyframes m2shk{0%,100%{transform:translate(-2px,0)}50%{transform:translate(2px,1px)}}" +
    ".m2.e-happy .m2-twg,.m2.e-playful .m2-twg{animation:m2bob .7s ease-in-out infinite}@keyframes m2bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}" +
    ".m2.e-lol .m2-twg{animation:m2lol .22s ease-in-out infinite}@keyframes m2lol{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-5px) rotate(2deg)}}" +
    ".m2.e-surprised .m2-twg{animation:m2sur .45s ease-out}@keyframes m2sur{0%{transform:scale(1.0)}35%{transform:scale(1.08,1.1)}100%{transform:scale(1)}}" +
    ".m2.e-cry .m2-twg,.m2.e-sad .m2-twg{animation:m2cry .3s linear infinite}@keyframes m2cry{0%,100%{transform:translateX(-1px)}50%{transform:translateX(1px)}}" +
    ".m2.e-love .m2-twg{animation:m2love .8s ease-in-out infinite}@keyframes m2love{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}";
  CSS += CSS2;
  var cssDone = false;
  function injectCss() { if (cssDone) return; cssDone = true; var s = document.createElement("style"); s.setAttribute("data-m2", "1"); s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

  // ---------- збирання SVG ----------
  function exprSvg() { return Object.keys(EXPR).map(function (k) { return '<g class="m2-ex x-' + k + '">' + EXPR[k]() + "</g>"; }).join(""); }
  var CT = 'translate(-35 4) scale(2.06)', CP = 'translate(-35 -76) scale(2.06)';
  function buildSvg() {
    return '<svg xmlns="' + NS + '" viewBox="150 70 460 520" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Мурчик">' + DEFS +
      '<circle class="m2-ea" cx="385" cy="520" r="430" fill="url(#m2ea)"/><g class="L-fxb"></g><g transform="' + CT + '"><g transform="translate(0 -30)" class="L-bedb"></g><g class="L-back"></g></g>' +
      '<g class="m2-bodyw"><g class="m2-breath"><g class="m2-headw"><g class="m2-headb"><g class="m2-twg">' +
      '<g transform="translate(0 80)"><image href="' + IMG + '" x="0" y="0" width="736" height="718" preserveAspectRatio="none"/>' +
      '<g clip-path="url(#m2clipBody)"><g transform="' + CP + '" class="L-torso"></g></g>' + exprSvg() + lid(EL) + lid(ER) + '</g>' +
      '<g transform="' + CT + '"><g class="L-neck"></g><g class="L-face"></g><g class="L-mouth"></g><g class="L-ohead"></g><g transform="translate(0 58)" class="L-head"></g></g>' +
      '</g></g></g></g></g>' +
      '<g transform="' + CT + '"><g transform="translate(0 -30)"><g class="m2-toy"></g><g class="m2-bowl">' + BOWL + '</g><g class="L-bedf"></g></g><g class="L-hand"></g></g>' +
      '<g transform="' + CT + '" class="L-fxfw"><g class="L-fxf"></g></g></svg>';
  }

  // ---------- екземпляр ----------
  function create(opts) {
    opts = opts || {};
    var onStatus = opts.onStatus || function () {}, onTap = opts.onTap || function () {};
    var host = null, wrap = null, svg = null, fxl = null, L = {}, st = null, status = "idle", active = true, destroyed = false;
    var base = "neutral", over = null, overT = 0, shown = {}, timers = {}, particles = 0, zT = 0, rcls = "", rT = 0, cam = "bust";

    function q(c) { return svg.querySelector("." + c); }
    function setCls(c, on) { wrap.classList.toggle(c, !!on); }
    function exprName() { return st && st.sleeping ? "sleeping" : (over || base); }
    function applyExpr() {
      var e = exprName(), cl = wrap.className.replace(/\be-\w+/g, "").replace(/\s+/g, " ").trim();
      wrap.className = cl + " e-" + e; setCls("cb", !!CANBLINK[e]); wrap.classList.toggle("sleeping", !!(st && st.sleeping));
    }
    function setOver(name, ms) { over = name; clearTimeout(overT); applyExpr(); if (ms && EMO_FX[name] && typeof burst === "function") burst(EMO_FX[name], 3); if (ms) overT = setTimeout(function () { over = null; applyExpr(); }, ms); }
    function computeBase() {
      if (!st) return "neutral";
      if (st.sleeping) return "sleeping";
      return { hungry: "hungry", sleepy: "sleepy", playful: "playful", offended: "offended" }[st.mood] || "neutral";
    }
    function part(items, key) { return items.map(function (id) { return id && ITEM[id] && ITEM[id][key] ? ITEM[id][key] : ""; }).join(""); }
    function renderItems() {
      var d = (st && st.display) || {}, out = d.outfit, s = [d.head, d.face, d.neck, d.mouth, d.hand, out, d.bed, d.fx].join("|");
      if (shown.k === s) return; shown.k = s;
      var acc = [d.head, d.face, d.neck];
      L.back.innerHTML = out && ITEM[out] && ITEM[out].back || "";
      L.torso.innerHTML = out && ITEM[out] && ITEM[out].torso || "";
      var OH = { out_pirate: "translate(200 143) scale(.8 .46) translate(-200 -143)", out_ninja: "translate(0 -2) translate(0 136) scale(1 .7) translate(0 -136)" }, oh = out && ITEM[out] && ITEM[out].head || "";
      L.ohead.setAttribute("transform", OH[out] || "translate(0 58)"); L.ohead.innerHTML = oh;
      L.head.innerHTML = part([d.head], "head");
      L.mouth.innerHTML = part([d.mouth], "mouth"); L.hand.innerHTML = part([d.hand], "hand");
      L.face.innerHTML = (out && ITEM[out] && ITEM[out].face || "") + part([d.face], "face");
      L.neck.innerHTML = (out && ITEM[out] && ITEM[out].neck || "") + part([d.neck], "neck");
      L.bedb.innerHTML = d.bed && BED[d.bed] ? BED[d.bed].back : ""; L.bedf.innerHTML = d.bed && BED[d.bed] ? BED[d.bed].front : "";
      var fx = d.fx;
      L.fxb.innerHTML = fx === "fx_aura" ? '<circle class="m2-aura" cx="400" cy="520" r="470" fill="url(#m2glow)"/>' : "";
      L.fxf.innerHTML = fx && FX[fx] ? FX[fx] : fx === "fx_aura" ? FX.fx_stars : "";
    }
    // — частинки
    function spawn(text, o) {
      if (!fxl || particles > 16) return; o = o || {};
      var p = document.createElement("span"); p.className = "m2-p"; p.textContent = text;
      p.style.left = (o.x != null ? o.x : 30 + Math.random() * 40) + "%"; p.style.top = (o.y != null ? o.y : 30 + Math.random() * 25) + "%";
      p.style.setProperty("--dx", ((Math.random() - 0.5) * 50 | 0) + "px"); p.style.setProperty("--dy", (-(40 + Math.random() * 50) | 0) + "px");
      if (o.size) p.style.fontSize = o.size + "px";
      fxl.appendChild(p); particles++;
      var done = function () { if (p.parentNode) { p.parentNode.removeChild(p); particles--; } };
      p.addEventListener("animationend", done); setTimeout(done, 2200);
    }
    function burst(list, n) { for (var i = 0; i < n; i++) (function (i) { setTimeout(function () { if (!destroyed) spawn(list[i % list.length]); }, i * 110); })(i); }
    // — реакції
    function rclass(c, ms) { clearTimeout(rT); if (rcls) wrap.classList.remove(rcls); rcls = c; void wrap.offsetWidth; wrap.classList.add(c); rT = setTimeout(function () { wrap.classList.remove(c); rcls = ""; }, ms); }
    var EMOJI_X = { "❤️": "love", "🥰": "love", "👏": "happy", "😂": "lol", "😮": "surprised", "😢": "cry", "🔥": "hype", "🍿": "smug" };
    var EMO_FX = { angry: ["💢"], love: ["💕", "💗"], lol: ["😂"], cry: ["💧"], hype: ["🔥"], smug: ["😏"], surprised: ["❗"] };
    var R = {
      pet: function () { rclass("r-pet", 1800); setOver("love", 1900); burst(["💗", "💖", "💕"], 4); },
      feed: function () { rclass("r-feed", 2700); setOver("chew", 2600); burst(["✨"], 2); },
      play: function (o) { var toy = o && o.toy; L.toy = L.toy || q("m2-toy"); L.toy.innerHTML = '<g transform="translate(300 372)">' + (TOY[toy] || TOY.ball) + "</g>"; rclass("r-play", 2700); setOver("playful", 2700); setCls("look-l", 0); },
      full: function () { rclass("r-no", 1300); setOver("offended", 1300); spawn("😸"); },
      petfull: function () { rclass("r-pet", 1800); setOver("happy", 1900); burst(["💞"], 2); },
      buy: function () { rclass("r-pop", 600); setOver("surprised", 700); setTimeout(function () { if (!destroyed) setOver("happy", 1100); }, 700); burst(["🎁", "✨", "✨"], 3); },
      equip: function () { rclass("r-pop", 600); setOver("happy", 1300); burst(["✨", "⭐"], 3); },
      levelup: function () { rclass("r-jump", 1000); setOver("happy", 2200); burst(["🎉", "⭐", "✨", "🎊", "🌟"], 8); },
      sleep: function () { clearInterval(zT); zT = setInterval(function () { if (st && st.sleeping && active && !document.hidden) spawn("💤", { x: 56 + Math.random() * 12, y: 28, size: 16 }); else if (!st || !st.sleeping) clearInterval(zT); }, 1800); },
      wake: function () { clearInterval(zT); rclass("r-wake", 1200); setOver("surprised", 900); spawn("❗", { x: 56, y: 22 }); },
      rename: function () { rclass("r-nod", 900); setOver("happy", 1000); },
      emoji: function (o) { var e = o && o.emoji; var x = EMOJI_X[e]; if (x) setOver(x, 1400); if (e) spawn(e, { size: 22 }); }
    };

    // — таймери «живості»
    function loopBlink() { clearTimeout(timers.b); timers.b = setTimeout(function () { if (destroyed) return; if (active && !document.hidden && CANBLINK[exprName()]) { wrap.classList.remove("blink"); void wrap.offsetWidth; wrap.classList.add("blink"); if (Math.random() < 0.2) setTimeout(function () { if (!destroyed) { wrap.classList.remove("blink"); void wrap.offsetWidth; wrap.classList.add("blink"); } }, 260); } loopBlink(); }, 2400 + Math.random() * 3600); }
    function loopEar() { clearTimeout(timers.e); timers.e = setTimeout(function () { if (destroyed) return; if (active && !document.hidden && !(st && st.sleeping)) { var c = Math.random() < 0.5 ? "tw-L" : "tw-R"; wrap.classList.add(c); setTimeout(function () { wrap.classList.remove(c); }, 420); } loopEar(); }, 4500 + Math.random() * 6000); }
    function loopLook() { clearTimeout(timers.l); timers.l = setTimeout(function () { if (destroyed) return; if (active && !document.hidden && CANBLINK[exprName()] && !rcls) { var r = Math.random(); setCls("look-l", r < 0.25); setCls("look-r", r > 0.75); } loopLook(); }, 2800 + Math.random() * 3500); }

    var api = {
      get status() { return status; }, get isLow() { return false; },
      mount: function (el) {
        injectCss(); host = el;
        wrap = document.createElement("div"); wrap.className = "m2 e-neutral cb"; wrap.innerHTML = buildSvg();
        svg = wrap.firstChild; fxl = document.createElement("div"); fxl.className = "m2-fx"; wrap.appendChild(fxl);
        ["fxb", "bedb", "back", "torso", "mouth", "hand", "ohead", "head", "face", "neck", "bedf", "fxf"].forEach(function (k) { L[k] = q("L-" + k); });
        wrap.addEventListener("click", function (e) { onTap(e); });
        host.insertBefore(wrap, host.firstChild); status = "ready"; api.setCamera(cam, true); applyExpr(); loopBlink(); loopEar(); loopLook(); onStatus("ready");
      },
      setPet: function (s) {
        var was = st && st.sleeping; st = s; if (!wrap) return;
        base = computeBase(); renderItems(); applyExpr();
        if (s.sleeping && !was) R.sleep(); if (!s.sleeping && was) clearInterval(zT);
      },
      react: function (name, o) { if (!wrap || destroyed || !R[name]) return; R[name](o || {}); },
      setToy: function () {},
      _expr: function (n) { setOver(n, 0); },
      setCamera: function (m) { cam = m === "full" ? "full" : "bust"; if (svg) svg.setAttribute("viewBox", cam === "full" ? "-10 -20 780 1040" : "150 70 460 520"); },
      spawnEmoji: function (e) { spawn(e); },
      setActive: function (a) { active = !!a; if (wrap) wrap.classList.toggle("m2-off", !active); },
      resize: function () {}, retry: function () {},
      destroy: function () { destroyed = true; Object.keys(timers).forEach(function (k) { clearTimeout(timers[k]); }); clearTimeout(overT); clearTimeout(rT); clearInterval(zT); if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap); wrap = svg = null; }
    };
    return api;
  }

  g.Murchyk2D = { create: create, _art: { EXPR: EXPR, ITEM: ITEM, BED: BED, TOY: TOY, FX: FX } };
})(window);
