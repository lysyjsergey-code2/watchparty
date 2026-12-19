/* Murchyk3D — єдина 3D-сцена Мурчика (Three.js r128 + GLTFLoader).
 *
 * Модуль нічого не знає про сервер, WebSocket чи магазин: на вхід лише стан (setPet) і події (react),
 * на вихід — статус завантаження (onStatus) і дотик до кота (onTap).
 *
 *  - Three.js і GLTFLoader вантажаться ліниво (лише коли сцену справді змонтовано), з двох CDN по черзі.
 *  - Моделі речей вантажаться лише коли річ одягнено/потрібно, кешуються, невикористані вивільняються (dispose).
 *  - Речі кріпляться до кісток скелета Мурчика (extras.bone у GLB) з урахуванням bind-pose.
 *  - Якщо Three.js/модель/WebGL не завантажились — onStatus("failed"), інтерфейс показує емодзі-запасний варіант.
 *  - Рендер зупиняється, коли сцена не видна або вкладка прихована; на слабких пристроях/iOS — легка модель і менший DPR.
 */
(function (g) {
  "use strict";
  var THREE_URLS = [
    "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js",
    "https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js"
  ];
  var LOADER_URLS = [
    "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js",
    "https://unpkg.com/three@0.128.0/examples/js/loaders/GLTFLoader.js"
  ];
  var ASSET_VER = "4";
  var BED_LIFT = { bed_pillow: 0.10, bed_basket: 0.16, bed_tent: 0.05, bed_castle: 0.06 };
  var TOY_POS = [1.25, 0, 0.95];
  var CACHE_IDLE_MAX = 8;

  // ---------- ліниве завантаження скриптів ----------
  function loadScript(urls, check, timeoutMs) {
    return new Promise(function (resolve, reject) {
      if (check()) return resolve();
      var i = 0;
      (function next() {
        if (i >= urls.length) return reject(new Error("CDN недоступний: " + urls[urls.length - 1]));
        var url = urls[i++], s = document.createElement("script"), done = false;
        var t = setTimeout(function () { if (!done) { done = true; s.remove(); next(); } }, timeoutMs || 12000);
        s.src = url; s.async = true; s.crossOrigin = "anonymous";
        s.onload = function () { if (done) return; done = true; clearTimeout(t); check() ? resolve() : next(); };
        s.onerror = function () { if (done) return; done = true; clearTimeout(t); s.remove(); next(); };
        document.head.appendChild(s);
      })();
    });
  }
  var threeP = null;
  function ensureThree() {
    if (!threeP) {
      threeP = loadScript(THREE_URLS, function () { return !!g.THREE; })
        .then(function () { return loadScript(LOADER_URLS, function () { return !!(g.THREE && g.THREE.GLTFLoader); }); })
        .catch(function (e) { threeP = null; throw e; });
    }
    return threeP;
  }

  function detectLow() {
    var ua = navigator.userAgent || "";
    var ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
    return ios || mem <= 4 || cores <= 4;
  }
  var D2R = Math.PI / 180;

  function create(opts) {
    opts = opts || {};
    var canvas = opts.canvas || document.createElement("canvas");
    var base = (opts.base || "/assets").replace(/\/$/, "");
    var low = opts.quality ? opts.quality === "low" : detectLow();
    var onStatus = opts.onStatus || function () {};
    var onTap = opts.onTap || function () {};
    var onItem = opts.onItem || function () {};
    var EXPR = g.MURCHYK_EXPR || { neutral: {} };

    var T = null;                 // THREE
    var renderer, scene, camera, catGroup, props, fxGroup, shadow, aura;
    var loader, model = null, bones = {}, driven = {}, cur = {};
    var status = "idle", destroyed = false, raf = 0, active = true, visible = true, container = null;
    var lastFrame = 0, clock = 0, io = null, ro = null, lostHandler, restoredHandler;
    var pet = { mood: "happy", sleeping: false, display: {}, level: 1 };
    var attached = {};            // "slot:id" -> [{obj, bone}]
    var cache = {};               // id -> {p, scene, refs, last, disposed}
    var bedId = null, bedObj = null, toyId = null, toyObj = null, toyPhase = 0;
    var reaction = null, blink = { next: 2.5, t: -1 }, twitch = { next: 4, t: -1, side: 0 };
    var look = { x: 0, y: 0, tx: 0, ty: 0 };
    var cam = { az: 18, el: 8, d: 7, ty: 1.2, tz: 0, mode: "full", tgt: null };
    var particles = [], emojiTex = {}, fxClock = 0;

    function setStatus(s, why) { status = s; try { onStatus(s, why || ""); } catch (e) {} }

    // ---------- завантаження моделей ----------
    function loadGLB(url) {
      return new Promise(function (res, rej) {
        var done = false, t = setTimeout(function () { if (!done) { done = true; rej(new Error("таймаут: " + url)); } }, 25000);
        loader.load(url + "?v=" + ASSET_VER, function (gltf) { if (done) return; done = true; clearTimeout(t); res(gltf); },
          undefined, function (e) { if (done) return; done = true; clearTimeout(t); rej(e instanceof Error ? e : new Error("не вдалося завантажити " + url)); });
      });
    }
    function acquire(id) {
      var c = cache[id];
      if (!c) {
        c = cache[id] = { refs: 0, last: Date.now(), scene: null, disposed: false };
        c.p = loadGLB(base + "/items/" + id + ".glb").then(function (gltf) { c.scene = gltf.scene; return c; }, function (e) { delete cache[id]; throw e; });
      }
      c.refs++; c.last = Date.now();
      return c.p;
    }
    function release(id) {
      var c = cache[id]; if (!c) return;
      c.refs = Math.max(0, c.refs - 1); c.last = Date.now();
      var idle = Object.keys(cache).filter(function (k) { return cache[k].refs === 0 && cache[k].scene; });
      if (idle.length > CACHE_IDLE_MAX) {
        idle.sort(function (a, b) { return cache[a].last - cache[b].last; });
        idle.slice(0, idle.length - CACHE_IDLE_MAX).forEach(evict);
      }
    }
    function disposeTree(root) {
      root.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { for (var k in m) { if (m[k] && m[k].isTexture) m[k].dispose(); } m.dispose(); }); }
      });
    }
    function evict(id) { var c = cache[id]; if (!c) return; if (c.scene) disposeTree(c.scene); delete cache[id]; }

    // ---------- речі на кістках ----------
    function boneInfo(name) { return bones[name] || null; }
    function attachItem(slot, id) {
      var key = slot + ":" + id;
      if (attached[key]) return;
      attached[key] = [];
      acquire(id).then(function (c) {
        if (destroyed || !attached[key]) return;   // уже знято: release зробив detachItem
        var kids = c.scene.children.slice(), n = 0;
        kids.forEach(function (k) {
          var bn = k.userData && k.userData.bone, bi = bn && boneInfo(bn);
          if (!bi) { console.warn("Murchyk3D: у речі", id, "немає кістки", bn); return; }
          var o = k.clone(true);
          o.matrixAutoUpdate = false; o.matrix.copy(bi.inv || new T.Matrix4()); o.matrixWorldNeedsUpdate = true; o.frustumCulled = false;
          o.traverse(function (m) { m.frustumCulled = false; if (m.material) { (Array.isArray(m.material) ? m.material : [m.material]).forEach(function (mt) { mt.side = T.DoubleSide; }); } });
          bi.obj.add(o); attached[key].push({ obj: o, bone: bi.obj }); n++;
        });
        if (!n) throw new Error("річ «" + id + "» не прикріпилась (немає відповідних кісток)");
        onItem(id, null);
      }).catch(function (e) {
        console.error("Murchyk3D item:", id, e);
        var list = attached[key]; delete attached[key];
        if (list) list.forEach(function (a) { if (a.obj.parent) a.obj.parent.remove(a.obj); });
        onItem(id, String(e && e.message || e));
      });
    }
    function detachItem(key) {
      var list = attached[key]; delete attached[key];
      if (list) list.forEach(function (a) { if (a.obj.parent) a.obj.parent.remove(a.obj); });
      release(key.split(":")[1]);
    }
    function syncDisplay() {
      if (!model) return;
      var d = pet.display || {}, want = {};
      ["head", "face", "neck", "outfit"].forEach(function (s) { if (d[s]) want[s + ":" + d[s]] = [s, d[s]]; });
      Object.keys(attached).forEach(function (k) { if (!want[k]) detachItem(k); });
      Object.keys(want).forEach(function (k) { attachItem(want[k][0], want[k][1]); });
      setBed(d.bed || "bed_pillow");
      fxId = d.fx || null;
      setAura(fxId === "fx_aura");
    }
    var fxId = null;

    // ---------- ліжечко та іграшка (в єдиній сцені) ----------
    function setBed(id) {
      if (id === bedId) return; var prev = bedId; bedId = id;
      acquire(id).then(function (c) {
        if (destroyed || bedId !== id) { release(id); return; }
        if (bedObj) { props.remove(bedObj); if (prev) release(prev); }
        bedObj = c.scene.clone(true); props.add(bedObj);
        catGroup.position.y = BED_LIFT[id] || 0.08;
      }, function () { /* ліжечко не завантажилось — кіт просто стоїть на підлозі */ });
    }
    function setToy(id) {
      if (id === toyId) return; var prev = toyId; toyId = id;
      if (toyObj) { props.remove(toyObj); toyObj = null; if (prev) release(prev); }
      if (!id || !model) return;
      acquire(id).then(function (c) {
        if (destroyed || toyId !== id) { release(id); return; }
        toyObj = c.scene.clone(true); toyObj.position.set(TOY_POS[0], 0, TOY_POS[2]); toyObj.rotation.y = -0.5; props.add(toyObj);
      }, function () {});
    }

    // ---------- емодзі-частинки (сердечка, zZz, конфеті) ----------
    function emojiTexture(e) {
      if (emojiTex[e]) return emojiTex[e];
      var c = document.createElement("canvas"); c.width = c.height = 64;
      var x = c.getContext("2d"); x.font = "48px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(e, 32, 36);
      var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; emojiTex[e] = t; return t;
    }
    function spawn(e, n, o) {
      if (!T || !fxGroup) return;
      o = o || {};
      for (var i = 0; i < n && particles.length < 40; i++) {
        var m = new T.SpriteMaterial({ map: emojiTexture(e), transparent: true, depthWrite: false });
        var sp = new T.Sprite(m), s = (o.size || 0.45) * (0.8 + Math.random() * 0.5);
        sp.scale.set(s, s, 1);
        var a = Math.random() * Math.PI * 2, r = o.spread == null ? 0.5 : o.spread;
        sp.position.set((o.x || 0) + Math.cos(a) * r * Math.random(), (o.y || 2.2) + Math.random() * 0.3, (o.z || 0.3) + Math.sin(a) * r * 0.5);
        fxGroup.add(sp);
        particles.push({ sp: sp, vx: (Math.random() - 0.5) * (o.vx == null ? 0.4 : o.vx), vy: (o.vy == null ? 0.9 : o.vy) + Math.random() * 0.4, life: 0, max: (o.life || 1.6) + Math.random() * 0.5 });
      }
    }
    function stepParticles(dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i]; p.life += dt;
        var k = p.life / p.max;
        if (k >= 1) { fxGroup.remove(p.sp); p.sp.material.dispose(); particles.splice(i, 1); continue; }
        p.sp.position.x += p.vx * dt; p.sp.position.y += p.vy * dt; p.sp.material.opacity = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
      }
    }
    function setAura(on) {
      if (!aura) return;
      aura.visible = !!on;
    }

    // ---------- пози та анімація ----------
    function exprFor() {
      if (reaction && reaction.expr && EXPR[reaction.expr]) return EXPR[reaction.expr];
      if (pet.sleeping) return EXPR.sleepy || EXPR.neutral;
      var m = pet.mood;
      if (m === "hungry" && EXPR.hungry) return EXPR.hungry;
      if (m === "sleepy" && EXPR.sleepy) return EXPR.sleepy;
      if (m === "playful" && EXPR.playful) return EXPR.playful;
      if (m === "offended" && EXPR.offended) return EXPR.offended;
      return EXPR.neutral || {};
    }
    var REACTIONS = {
      pet:    { dur: 2.2, expr: "happy", fx: ["💗", 5, { y: 2.3, spread: 0.45 }] },
      feed:   { dur: 2.0, expr: "happy", chew: true, fx: ["🍖", 2, { y: 1.8, spread: 0.3, vy: 0.3 }] },
      play:   { dur: 2.4, expr: "playful", hop: true, fx: ["✨", 4, { y: 1.6, spread: 0.8 }] },
      full:   { dur: 1.2, expr: "offended", shake: true },
      petfull:{ dur: 1.0, expr: "happy" },
      buy:    { dur: 1.6, expr: "happy", hop: true, fx: ["🐟", 4, { y: 2.2 }] },
      equip:  { dur: 1.4, expr: "happy", fx: ["✨", 4, { y: 2.2 }] },
      levelup:{ dur: 3.0, expr: "surprised", then: "happy", hop: true, fx: ["🎉", 10, { y: 1.8, spread: 1.0, vx: 1.2, vy: 1.6 }] },
      sleep:  { dur: 0.8, expr: "sleepy" },
      wake:   { dur: 1.2, expr: "surprised" },
      rename: { dur: 1.2, expr: "happy" },
      emoji:  { dur: 1.2, expr: "happy" }
    };
    function react(name, o) {
      var d = REACTIONS[name]; if (!d) return;
      reaction = { d: d, t: 0, name: name };
      if (d.fx) spawn(d.fx[0], d.fx[1], d.fx[2]);
      if (name === "emoji" && o && o.emoji) spawn(o.emoji, 3, { y: 2.2, spread: 0.5 });
      if (o && o.toy && name === "play") setToy(o.toy);
    }
    function ensureCur(n) { if (!cur[n]) { var b = bones[n]; cur[n] = { r: [0, 0, 0], s: b ? b.s0.slice() : [1, 1, 1], t: [0, 0, 0] }; } return cur[n]; }
    function approach(a, b, k) { return a + (b - a) * k; }

    function animate(dt) {
      clock += dt;
      var pose = exprFor(), k = 1 - Math.exp(-14 * dt);
      var add = {};                                       // адитивні шари: ім'я -> {r:[],t:[],sm:[множник масштабу]}
      function A(n) { return add[n] || (add[n] = { r: [0, 0, 0], t: [0, 0, 0], sm: [1, 1, 1] }); }
      var mood = pet.sleeping ? "sleep" : pet.mood;
      // реакція
      var rt = 0;
      if (reaction) {
        reaction.t += dt; rt = reaction.t;
        if (reaction.d.then && rt > reaction.d.dur * 0.35) { pose = EXPR[reaction.d.then] || pose; }
        if (rt >= reaction.d.dur) reaction = null;
      }
      // згладжування поз
      Object.keys(driven).forEach(function (n) {
        var c = ensureCur(n), b = bones[n]; if (!b) return;
        var r = pose[n] || [0, 0, 0], s = pose[n + "_s"] || b.s0, t = pose[n + "_t"] || [0, 0, 0];
        for (var i = 0; i < 3; i++) { c.r[i] = approach(c.r[i], r[i], k); c.s[i] = approach(c.s[i], s[i], k); c.t[i] = approach(c.t[i], t[i], k); }
      });
      // дихання
      var br = Math.sin(clock * (pet.sleeping ? 1.3 : 2.1)) * (pet.sleeping ? 0.02 : 0.012);
      ["spine1", "spine2"].forEach(function (n) { var a = A(n); a.sm[1] *= 1 + br; a.sm[0] *= 1 - br * 0.4; a.sm[2] *= 1 - br * 0.4; });
      // хвіст
      var amp = mood === "playful" ? 16 : mood === "sleep" || mood === "sleepy" ? 3 : mood === "offended" ? 4 : 8;
      if (reaction && reaction.d.hop) amp = 26;
      for (var i = 2; i <= 6; i++) A("tail" + i).r[2] += Math.sin(clock * (amp > 12 ? 5 : 1.7) - i * 0.55) * amp * (0.5 + i * 0.12);
      // кліпання (не коли очі вже закриті виразом)
      var closed = !!(pose.lash_a_L_s || pose.lash_u_L_s) || (pose.lid_L && pose.lid_L[0] > 100);
      blink.next -= dt;
      if (blink.next <= 0 && blink.t < 0 && !closed && !pet.sleeping) { blink.t = 0; blink.next = 2.2 + Math.random() * 3.5; }
      if (blink.t >= 0) { blink.t += dt; var bp = blink.t / 0.18; if (bp >= 1) blink.t = -1; else { var v = Math.sin(bp * Math.PI) * 150; A("lid_L").r[0] = Math.max(A("lid_L").r[0], v); A("lid_R").r[0] = Math.max(A("lid_R").r[0], v); } }
      // сіпання вуха
      twitch.next -= dt;
      if (twitch.next <= 0 && twitch.t < 0) { twitch.t = 0; twitch.next = 3 + Math.random() * 5; twitch.side = Math.random() < 0.5 ? "ear1_L" : "ear1_R"; }
      if (twitch.t >= 0) { twitch.t += dt; var tp = twitch.t / 0.25; if (tp >= 1) twitch.t = -1; else A(twitch.side).r[0] += -Math.sin(tp * Math.PI * 3) * 9; }
      // погляд за вказівником
      look.x = approach(look.x, look.tx, 1 - Math.exp(-6 * dt)); look.y = approach(look.y, look.ty, 1 - Math.exp(-6 * dt));
      if (!pet.sleeping && !closed) { A("eye_L").r[1] += look.x * 14; A("eye_R").r[1] += look.x * 14; A("eye_L").r[0] += look.y * 10; A("eye_R").r[0] += look.y * 10; A("head").r[1] += look.x * 9; A("head").r[0] += look.y * 5; }
      // реакції: жування, стрибок, мотання головою
      var cy = 0;
      if (reaction) {
        var d = reaction.d, ph = rt / d.dur;
        if (d.chew) { var ch = 0.05 + 0.32 * Math.max(0, Math.sin(rt * 11)); A("mouth").sm[1] *= ch / 0.05 > 1 ? ch / 0.05 : 1; }
        if (d.hop) cy = Math.abs(Math.sin(rt * 7)) * 0.28 * (1 - ph);
        if (d.shake) A("head").r[1] += Math.sin(rt * 22) * 14 * (1 - ph);
        if (reaction.name === "pet") { A("head").r[2] += Math.sin(rt * 9) * 3; A("root").sm[1] *= 1 - 0.03 * Math.abs(Math.sin(rt * 6)); }
      }
      if (catGroup) catGroup.position.y = (BED_LIFT[bedId] || 0.08) + cy;
      // застосувати до кісток
      Object.keys(driven).forEach(function (n) {
        var b = bones[n]; if (!b) return; var c = cur[n], a = add[n];
        b.obj.rotation.set((c.r[0] + (a ? a.r[0] : 0)) * D2R, (c.r[1] + (a ? a.r[1] : 0)) * D2R, (c.r[2] + (a ? a.r[2] : 0)) * D2R);
        b.obj.position.set(b.p0[0] + c.t[0] + (a ? a.t[0] : 0), b.p0[1] + c.t[1] + (a ? a.t[1] : 0), b.p0[2] + c.t[2] + (a ? a.t[2] : 0));
        b.obj.scale.set(c.s[0] * (a ? a.sm[0] : 1), c.s[1] * (a ? a.sm[1] : 1), c.s[2] * (a ? a.sm[2] : 1));
      });
      // сон: zZz
      fxClock += dt;
      if (pet.sleeping && fxClock > 1.4) { fxClock = 0; spawn("💤", 1, { x: 0.5, y: 2.3, z: 0.2, spread: 0.1, size: 0.5, vx: 0.15, vy: 0.45, life: 2.4 }); }
      else if (!pet.sleeping && fxId && fxClock > (fxId === "fx_stars" ? 0.5 : 0.8)) {
        fxClock = 0;
        var em = fxId === "fx_hearts" ? "💖" : fxId === "fx_stars" ? "✨" : fxId === "fx_confetti" ? "🎊" : null;
        if (em) spawn(em, 1, { y: 1.2, spread: 1.0, size: 0.35, vy: 0.5, life: 2.2 });
      }
      // іграшка підстрибує під час гри
      if (toyObj) { toyPhase += dt * (reaction && reaction.d.hop ? 8 : 0); toyObj.position.y = reaction && reaction.d.hop ? Math.abs(Math.sin(toyPhase)) * 0.35 : 0; toyObj.rotation.y += reaction && reaction.d.hop ? dt * 4 : 0; }
      if (aura && aura.visible) { var sc = 3.6 + Math.sin(clock * 2) * 0.2; aura.scale.set(sc, sc, 1); }
      stepParticles(dt);
      // камера
      if (cam.tgt) {
        var kk = 1 - Math.exp(-5 * dt);
        cam.az = approach(cam.az, cam.tgt.az, kk); cam.el = approach(cam.el, cam.tgt.el, kk); cam.d = approach(cam.d, cam.tgt.d, kk); cam.ty = approach(cam.ty, cam.tgt.ty, kk); cam.tz = approach(cam.tz, cam.tgt.tz, kk);
      }
      placeCamera();
    }

    function placeCamera() {
      var az = cam.az * D2R, el = cam.el * D2R;
      camera.position.set(Math.sin(az) * Math.cos(el) * cam.d, cam.ty + Math.sin(el) * cam.d, cam.tz + Math.cos(az) * Math.cos(el) * cam.d);
      camera.lookAt(0, cam.ty, cam.tz);
    }
    function camTarget(mode) {
      var w = container ? container.clientWidth : 300, h = container ? container.clientHeight : 300, asp = Math.max(0.3, w / Math.max(1, h));
      var t = Math.tan(camera.fov * D2R / 2), needH = mode === "face" ? 1.5 : mode === "bust" ? 2.3 : 3.3, needW = mode === "face" ? 1.7 : mode === "bust" ? 2.4 : 3.5;
      var d = Math.max(needH / (2 * t), needW / (2 * t * asp));
      return mode === "face" ? { az: 14, el: 5, d: d, ty: 1.66, tz: 0.3 } : mode === "bust" ? { az: 14, el: 6, d: d, ty: 1.5, tz: 0.15 } : { az: 18, el: 9, d: d, ty: 1.2, tz: 0 };
    }
    function setCamera(mode, instant) {
      cam.mode = mode; if (!camera) return;
      cam.tgt = camTarget(mode);
      if (instant) { cam.az = cam.tgt.az; cam.el = cam.tgt.el; cam.d = cam.tgt.d; cam.ty = cam.tgt.ty; cam.tz = cam.tgt.tz; }
    }

    // ---------- цикл рендеру ----------
    function frame(ts) {
      raf = 0;
      if (destroyed) return;
      // поки сцена не готова/не видна/неактивна — цикл зупиняється (економія батареї), його будять IntersectionObserver, setActive, visibilitychange
      if (status !== "ready" || !active || !visible || document.hidden) { lastFrame = ts; return; }
      schedule();
      var minDt = low ? (reaction ? 33 : 42) : (container && container.clientHeight < 140 ? 33 : 16);
      if (ts - lastFrame < minDt) return;
      var dt = Math.min(0.1, (ts - lastFrame) / 1000); lastFrame = ts;
      try { animate(dt); renderer.render(scene, camera); } catch (e) { console.error("Murchyk3D:", e); setStatus("failed", String(e && e.message || e)); }
    }
    function schedule() { if (!raf && !destroyed) raf = requestAnimationFrame(frame); }

    function resize() {
      if (!renderer || !container) return;
      var w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      setCamera(cam.mode, true);
    }

    // ---------- ініціалізація сцени ----------
    function buildScene() {
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: !low, alpha: true, powerPreference: "low-power" });
      renderer.outputEncoding = T.sRGBEncoding;
      renderer.setClearColor(0x000000, 0);
      scene = new T.Scene();
      camera = new T.PerspectiveCamera(30, 1, 0.1, 60);
      scene.add(new T.HemisphereLight(0xbfc8ff, 0x5a4a52, 0.75));
      var key = new T.DirectionalLight(0xfff0dc, 0.85); key.position.set(3, 5, 4); scene.add(key);
      var fill = new T.DirectionalLight(0x8aa0ff, 0.28); fill.position.set(-4, 2, 2); scene.add(fill);
      var rim = new T.DirectionalLight(0xffc9a0, 0.35); rim.position.set(-2, 3, -5); scene.add(rim);
      catGroup = new T.Group(); props = new T.Group(); fxGroup = new T.Group();
      scene.add(props); scene.add(catGroup); scene.add(fxGroup);
      // м'яка тінь-пляма
      var sc = document.createElement("canvas"); sc.width = sc.height = 64; var sx = sc.getContext("2d");
      var gr = sx.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, "rgba(0,0,0,.45)"); gr.addColorStop(1, "rgba(0,0,0,0)"); sx.fillStyle = gr; sx.fillRect(0, 0, 64, 64);
      shadow = new T.Mesh(new T.PlaneGeometry(3.2, 3.2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; props.add(shadow);
      // сяйво (ефект fx_aura)
      var ac = document.createElement("canvas"); ac.width = ac.height = 64; var ax = ac.getContext("2d");
      var ag = ax.createRadialGradient(32, 32, 4, 32, 32, 31); ag.addColorStop(0, "rgba(255,230,140,.55)"); ag.addColorStop(1, "rgba(255,200,80,0)"); ax.fillStyle = ag; ax.fillRect(0, 0, 64, 64);
      aura = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(ac), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      aura.position.set(0, 1.3, -0.6); aura.visible = false; scene.add(aura);
      loader = new T.GLTFLoader();
      lostHandler = function (e) { e.preventDefault(); setStatus("failed", "WebGL-контекст втрачено"); };
      restoredHandler = function () { if (model) setStatus("ready"); };
      canvas.addEventListener("webglcontextlost", lostHandler); canvas.addEventListener("webglcontextrestored", restoredHandler);
    }
    function loadCat() {
      return loadGLB(base + (low ? "/murchyk_lite.glb" : "/murchyk.glb")).then(function (gltf) {
        model = gltf.scene;
        model.traverse(function (o) {
          if (o.isSkinnedMesh) { o.frustumCulled = false; }
          if (o.isBone) {
            o.rotation.order = "ZYX";
            bones[o.name] = { obj: o, p0: [o.position.x, o.position.y, o.position.z], s0: [o.scale.x, o.scale.y, o.scale.z], inv: null };
          }
        });
        var sk = null; model.traverse(function (o) { if (o.isSkinnedMesh && !sk) sk = o; });
        if (!sk || !sk.skeleton) throw new Error("у GLB немає скелета");
        sk.skeleton.bones.forEach(function (b, i) { if (bones[b.name]) bones[b.name].inv = sk.skeleton.boneInverses[i].clone(); });
        // запасний варіант: якщо для кістки немає bind-матриці зі скелета, беремо її поточну світову матрицю (поза спокою)
        model.updateMatrixWorld(true);
        Object.keys(bones).forEach(function (n) { if (!bones[n].inv) bones[n].inv = new T.Matrix4().copy(bones[n].obj.matrixWorld).invert(); });
        // які кістки керуються позами
        Object.keys(EXPR).forEach(function (en) { Object.keys(EXPR[en]).forEach(function (key) { var n = key.replace(/_[st]$/, ""); if (bones[n]) driven[n] = 1; }); });
        ["spine1", "spine2", "root", "mouth", "lid_L", "lid_R", "eye_L", "eye_R", "head", "ear1_L", "ear1_R", "tail2", "tail3", "tail4", "tail5", "tail6"].forEach(function (n) { if (bones[n]) driven[n] = 1; });
        catGroup.add(model);
      });
    }
    function init() {
      if (status !== "idle") return;
      setStatus("loading");
      ensureThree().then(function () {
        if (destroyed) return;
        T = g.THREE; buildScene(); resize(); setCamera(cam.mode, true);
        return loadCat();
      }).then(function () {
        if (destroyed || !model) return;
        setStatus("ready"); syncDisplay(); schedule();
      }).catch(function (e) { console.error("Murchyk3D:", e); setStatus("failed", String(e && e.message || e)); });
    }

    // ---------- вказівник / дотик ----------
    function onMove(ev) {
      var r = canvas.getBoundingClientRect(); if (!r.width) return;
      look.tx = Math.max(-1, Math.min(1, ((ev.clientX - r.left) / r.width - 0.5) * 2));
      look.ty = Math.max(-1, Math.min(1, ((ev.clientY - r.top) / r.height - 0.5) * 2));
    }
    function onLeave() { look.tx = 0; look.ty = 0; }
    function onClick() { onTap(); }
    canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerleave", onLeave); canvas.addEventListener("click", onClick);
    canvas.style.touchAction = "manipulation"; canvas.style.width = "100%"; canvas.style.height = "100%"; canvas.style.display = "block";
    function onVis() { if (!document.hidden) schedule(); }
    document.addEventListener("visibilitychange", onVis);

    var api = {
      canvas: canvas,
      get status() { return status; },
      get isLow() { return low; },
      mount: function (el) {
        container = el;
        if (canvas.parentNode !== el) el.appendChild(canvas);
        if (io) io.disconnect(); if (ro) ro.disconnect();
        if ("IntersectionObserver" in window) { io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) schedule(); }); io.observe(el); }
        if ("ResizeObserver" in window) { ro = new ResizeObserver(function () { resize(); }); ro.observe(el); }
        if (status === "idle") init(); else resize();
        schedule();
      },
      setPet: function (p) {
        if (!p) return; pet = { mood: p.mood || "happy", sleeping: !!p.sleeping, display: p.display || {}, level: p.level || 1 };
        syncDisplay();
      },
      react: react, setToy: setToy, setCamera: setCamera,
      spawnEmoji: function (e) { spawn(e, 3, { y: 2.2, spread: 0.5 }); },
      setActive: function (a) { active = !!a; if (a) schedule(); },
      retry: function () { if (status === "failed" && !renderer) { status = "idle"; init(); } },
      resize: resize,
      destroy: function () {
        destroyed = true; if (raf) cancelAnimationFrame(raf);
        if (io) io.disconnect(); if (ro) ro.disconnect();
        document.removeEventListener("visibilitychange", onVis); canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerleave", onLeave); canvas.removeEventListener("click", onClick);
        canvas.removeEventListener("webglcontextlost", lostHandler); canvas.removeEventListener("webglcontextrestored", restoredHandler);
        Object.keys(attached).forEach(detachItem);
        particles.forEach(function (p) { p.sp.material.dispose(); }); particles = [];
        Object.keys(cache).forEach(evict);
        Object.keys(emojiTex).forEach(function (k) { emojiTex[k].dispose(); });
        if (model) disposeTree(model);
        if (scene) scene.traverse(function (o) { if (o.isSprite || o.isMesh) { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } if (o.geometry) o.geometry.dispose(); } });
        if (renderer) { renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); }
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      }
    };
    return api;
  }

  g.Murchyk3D = { create: create, _ensureThree: ensureThree };
})(window);
