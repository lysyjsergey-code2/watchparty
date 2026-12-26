/* Сцени для фону Мурчика та картки «Розшук» і «Вибух», якими можна поділитися. */
(function (g) {
  "use strict";
  // Фони за мотивами мемів: /assets/meme/*.webp
  var SCENE = { bg_boom: "boom", bg_mug: "mug", bg_meadow: "flowers", bg_sunset: "sunset", bg_xmas: "xmas", bg_front: "front", bg_nuke: "nuke" };
  function sceneUrl(id) { return SCENE[id] ? "/assets/meme/" + SCENE[id] + ".webp?v=1" : ""; }
  function cover(x, im, w, h) { var k = Math.max(w / im.width, h / im.height); x.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k); }
  function uri(s) { return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s); }

  var CRIMES = ["Подивився серію без своєї людини", "Зʼїв увесь попкорн на заставці", "Перемотав на найцікавішому", "Заснув на 12-й хвилині", "Заспойлерив фінал", "Поставив на паузу й пішов по чай", "Обирав відео довше, ніж дивився", "Витратив усі рибки на себе"];
  function load(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }); }
  var photos = {};
  function photoUri(href) {
    if (!photos[href]) { photos[href] = fetch(href).then(function (r) { if (!r.ok) throw new Error("photo"); return r.blob(); }).then(function (b) { return new Promise(function (ok, no) { var f = new FileReader(); f.onload = function () { ok(f.result); }; f.onerror = no; f.readAsDataURL(b); }); }); photos[href].catch(function () { delete photos[href]; }); }
    return photos[href];
  }
  // Мурчик у поточному одязі як окрема картинка
  function catImage(state, expr, extra, outfit) {
    var box = document.createElement("div"); box.style.cssText = "position:fixed;left:-2000px;top:0;width:460px;height:520px;pointer-events:none"; document.body.appendChild(box);
    var d = Object.assign({}, state.display || {}, { fx: null, bed: null }); if (outfit) { d.outfit = outfit; d.head = d.neck = d.face = null; }
    Object.keys(extra || {}).forEach(function (k) { if (!d[k]) d[k] = extra[k]; });
    var m = g.Murchyk2D.create({}); m.mount(box); m.setCamera("bust"); m.setPet(Object.assign({}, state, { sleeping: false, display: d })); m._expr(expr);
    var src = box.querySelector("svg"), c = src.cloneNode(true), A = src.querySelectorAll("*"), B = c.querySelectorAll("*"), kill = [];
    for (var i = 0; i < A.length; i++) { var s = getComputedStyle(A[i]); if (s.display === "none" && !A[i].closest("defs") || /m2-(lid|ea|sm|tr|toy|bowl)\b/.test(A[i].getAttribute("class") || "")) kill.push(B[i]); }
    kill.forEach(function (e) { e.remove(); });
    m.destroy(); box.remove();
    var ims = Array.prototype.slice.call(c.querySelectorAll("image"));
    c.setAttribute("viewBox", "80 -40 600 850"); c.setAttribute("width", "1200"); c.setAttribute("height", "1700"); c.removeAttribute("style");
    return Promise.all(ims.map(function (im) { return photoUri(im.getAttribute("href")).then(function (u) { im.setAttribute("href", u); }); })).then(function () { return load(uri(new XMLSerializer().serializeToString(c))); });
  }
  function wrapText(x, text, w) { var out = [], line = ""; text.split(" ").forEach(function (t) { var n = line ? line + " " + t : t; if (x.measureText(n).width > w && line) { out.push(line); line = t; } else line = n; }); out.push(line); return out; }
  function fit(x, text, w, size, weight) { do { x.font = weight + " " + size + "px Inter,system-ui,-apple-system,sans-serif"; size -= 4; } while (x.measureText(text).width > w && size > 24); }
  var BG = { mug: "bg_mug", boom: "bg_boom", vet: "bg_front" };
  function draw(cv, o) {
    var wanted = o.kind === "mug", x = cv.getContext("2d"); cv.width = 1080; cv.height = 1350;
    return Promise.all([load(sceneUrl(BG[o.kind])), catImage(o.pet, "neutral", o.kind === "boom" ? { face: "glasses_deal" } : null, o.kind === "vet" ? "out_soldier" : "")]).then(function (r) {
      function paint() {
        x.textBaseline = "alphabetic"; cover(x, r[0], 1080, 1350);
        if (wanted) x.drawImage(r[1], 110, 130, 860, 1218); else x.drawImage(r[1], 170, 270, 740, 1048);
        x.textAlign = "center";
        if (wanted) {
          x.fillStyle = "#16171c"; x.beginPath(); x.rect(90, 960, 900, 300); x.fill(); x.strokeStyle = "#fff"; x.lineWidth = 6; x.strokeRect(108, 978, 864, 264);
          x.fillStyle = "#fff"; fit(x, "Розшук: " + o.pet.name, 800, 72, "800"); x.fillText("Розшук: " + o.pet.name, 540, 1064);
          x.font = "600 46px Inter,system-ui,-apple-system,sans-serif"; var L = wrapText(x, o.crime, 780); L.forEach(function (t, i) { x.fillText(t, 540, (L.length > 1 ? 1136 : 1162) + i * 58); });
        } else {
          x.fillStyle = "#12141b"; x.fillRect(0, 1110, 1080, 240); x.fillStyle = "#fff";
          var t = o.kind === "vet" ? "«На три тиснемо play»" : o.streak > 1 ? "Ми дивимось разом " + o.streak + (o.streak % 10 === 1 && o.streak % 100 !== 11 ? "-й день" : "-й день") + " поспіль" : "Дивимось YouTube удвох"; fit(x, t, 960, 68, "800"); x.fillText(t, 540, 1200);
          if (o.kind === "vet") { x.font = "600 42px Inter,system-ui,-apple-system,sans-serif"; x.fillText("Він бачив речі, які не розвидіти", 540, 1254); }
        }
        if (wanted) { x.fillStyle = "#16171c"; x.fillRect(0, 1282, 1080, 68); }
        x.fillStyle = "#ffd23a"; x.font = "600 36px Inter,system-ui,-apple-system,sans-serif"; x.fillText(location.host, 540, wanted ? 1328 : o.kind === "vet" ? 1318 : 1280);
      }
      // Safari інколи не встигає розкодувати фото всередині SVG з першого разу
      paint(); return new Promise(function (ok) { setTimeout(function () { paint(); setTimeout(function () { paint(); ok(); }, 160); }, 120); });
    });
  }
  function open(o) {
    var kind = "mug", n = Math.floor(Math.random() * CRIMES.length), file = null, turn = 0, cv = document.createElement("canvas"), url = "";
    var bg = document.createElement("div"); bg.className = "mshare"; bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-label", "Фото Мурчика");
    bg.innerHTML = '<div class="mshare-in"><div class="mshare-t"><button type="button" class="ghost" data-k="mug">🚨 Розшук</button><button type="button" class="ghost" data-k="boom">💥 Вибух</button><button type="button" class="ghost" data-k="vet">🪖 Ветеран</button><button type="button" class="ghost mshare-x" aria-label="Закрити">×</button></div><div class="mshare-p"><img alt="Картка з Мурчиком" hidden><span>Фотографуємо…</span></div><button type="button" class="ghost" data-a="next">🎲 Інший злочин</button><button type="button" data-a="go" disabled>Поділитися</button><p>Або затисни картинку пальцем і збережи.</p></div>';
    document.body.appendChild(bg); var im = bg.querySelector("img"), wait = bg.querySelector(".mshare-p span"), go = bg.querySelector('[data-a="go"]'), nx = bg.querySelector('[data-a="next"]');
    function close() { turn = -1; bg.remove(); if (url) URL.revokeObjectURL(url); document.removeEventListener("keydown", esc); }
    function esc(e) { if (e.key === "Escape") close(); }
    function make() {
      var my = ++turn; go.disabled = true; wait.hidden = false; wait.textContent = "Фотографуємо…"; im.style.opacity = .4; nx.hidden = kind !== "mug";
      bg.querySelectorAll("[data-k]").forEach(function (b) { b.classList.toggle("on", b.dataset.k === kind); });
      var c = document.createElement("canvas");
      draw(c, { kind: kind, pet: o.pet, streak: o.streak, crime: CRIMES[n] }).then(function () { return new Promise(function (ok) { c.toBlob(ok, "image/jpeg", .92); }); }).then(function (b) {
        if (my !== turn) return; if (!b) throw new Error("blob");
        file = new File([b], "murchyk.jpg", { type: "image/jpeg" }); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); im.src = url; im.hidden = false; im.style.opacity = 1; wait.hidden = true; go.disabled = false;
      }).catch(function (e) { console.error("share", e); if (my === turn) wait.textContent = "Не вийшло зробити фото. Спробуй ще раз."; });
    }
    bg.onclick = function (e) {
      if (e.target === bg || e.target.closest(".mshare-x")) return close();
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.k) { if (kind !== b.dataset.k) { kind = b.dataset.k; make(); } }
      else if (b.dataset.a === "next") { n = (n + 1) % CRIMES.length; make(); }
      else if (b.dataset.a === "go" && file) {
        if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(function () {});
        else { var a = document.createElement("a"); a.href = url; a.download = "murchyk.jpg"; a.click(); }
      }
    };
    document.addEventListener("keydown", esc); make();
  }
  g.MurchykShare = { open: open, scene: sceneUrl };
})(window);
