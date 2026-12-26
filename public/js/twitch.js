// Twitch у плеєрі: стріми (tw:c:канал), записи (tw:v:номер), кліпи (tw:k:назва).
// Стрім і запис керуються через офіційний Twitch.Player; кліпи Twitch показує без керування, тож вони не синхронізуються.
(function () {
  var MINW = 400, MINH = 300; // менший плеєр Twitch не підтримує, тому на телефоні малюємо більший і зменшуємо масштабом
  var RES = /^(videos?|directory|settings|downloads|jobs|search|subscriptions|inventory|wallet|drops|turbo|prime|store|p|u|user|following|friends|login|signup|embed|clip|clips|popout|moderator|collections|legal|about|team)$/;
  var lib = null;
  function load() {
    if (window.Twitch && window.Twitch.Player) return Promise.resolve();
    if (lib) return lib;
    lib = new Promise(function (ok, no) {
      var s = document.createElement("script"), t = setTimeout(function () { s.onerror(); }, 15000);
      s.src = "https://player.twitch.tv/js/embed/v1.js"; s.async = true;
      s.onload = function () { clearTimeout(t); window.Twitch && window.Twitch.Player ? ok() : s.onerror(); };
      s.onerror = function () { clearTimeout(t); lib = null; s.remove(); no(new Error("lib")); };
      document.head.appendChild(s);
    });
    return lib;
  }
  function parse(raw) {
    var s = String(raw || "").trim(); if (!/(^|\/\/|\.)twitch\.tv\//i.test(s)) return null;
    var u; try { u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); } catch (e) { return null; }
    var h = u.hostname.toLowerCase(), q = u.searchParams, m;
    if (h !== "twitch.tv" && !/\.twitch\.tv$/.test(h)) return null;
    var p = u.pathname.split("/").filter(Boolean);
    var clip = function (x) { return /^[\w-]{4,120}$/.test(x || "") ? "tw:k:" + x : null; };
    var vod = function (x) { m = /^v?(\d{5,15})$/.exec(x || ""); return m ? "tw:v:" + m[1] : null; };
    var chan = function (x) { x = String(x || "").toLowerCase(); return /^[a-z0-9_]{2,25}$/.test(x) && !RES.test(x) ? "tw:c:" + x : null; };
    if (h === "clips.twitch.tv") return clip(p[0] === "embed" ? q.get("clip") : p[0]);
    if (h === "player.twitch.tv") return q.get("channel") ? chan(q.get("channel")) : vod(q.get("video"));
    var k = p.indexOf("clip"); if (k >= 0 && p[k + 1]) return clip(p[k + 1]);
    if (p[0] === "videos" || p[0] === "video") return vod(p[1]);
    if ((p[1] === "v" || p[1] === "video") && p[2]) return vod(p[2]);
    return chan(p[0]);
  }
  function kind(id) { var m = /^tw:([cvk]):(.+)$/.exec(id || ""); return m ? { t: m[1], v: m[2] } : null; }
  function label(id) { var k = kind(id); return !k ? "" : k.t === "c" ? "Стрім " + k.v : k.t === "v" ? "Запис Twitch" : "Кліп Twitch"; }

  // cb: state(1 грає | 2 пауза | 0 кінець), time(сек), blocked(), error(текст), info(текст)
  function mount(host, id, cb) {
    var k = kind(id), dead = false, pl = null, ready = false, slow = null, timer = null, want = null, queued = null, remoteAt = 0, mute = 0, started = false, last = 2;
    var box = document.createElement("div"); box.className = "twbox"; box.id = "tw" + Math.random().toString(36).slice(2); host.appendChild(box);
    function fit() {
      var w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      var s = Math.max(1, MINW / w, MINH / h);
      box.style.width = Math.ceil(w * s) + "px"; box.style.height = Math.ceil(h * s) + "px"; box.style.transform = s > 1 ? "scale(" + 1 / s + ")" : "none";
    }
    fit(); var ro = window.ResizeObserver ? new ResizeObserver(fit) : null; if (ro) ro.observe(host); else window.addEventListener("resize", fit);
    var ctl = {
      live: k.t === "c", clip: k.t === "k",
      play: function () { if (!ready) { queued = true; return; } remoteAt = Date.now(); pl.play(); },
      pause: function () { if (!ready) { queued = false; return; } remoteAt = 0; pl.pause(); },
      seek: function (t) { if (k.t !== "v") return; want = { t: t, at: Date.now() }; if (ready) pl.seek(t); },
      unmute: function () { if (pl) { pl.setMuted(false); if (!pl.getVolume()) pl.setVolume(0.7); } },
      destroy: function () { dead = true; clearInterval(timer); clearTimeout(slow); if (ro) ro.disconnect(); else window.removeEventListener("resize", fit); box.remove(); }
    };
    if (ctl.clip) {
      var f = document.createElement("iframe"); f.allow = "autoplay; fullscreen; encrypted-media"; f.allowFullscreen = true;
      f.src = "https://clips.twitch.tv/embed?clip=" + encodeURIComponent(k.v) + "&parent=" + encodeURIComponent(location.hostname);
      box.appendChild(f); return ctl;
    }
    // поки перемотка ще не дійшла до потрібного місця, показуємо ціль, а не старий час
    function now() {
      var t = Number(pl.getCurrentTime()) || 0;
      if (want) { if (Math.abs(t - want.t) < 3 || (started && Date.now() - want.at > 8000)) want = null; else return want.t; }
      return t;
    }
    load().then(function () {
      if (dead) return;
      var P = window.Twitch.Player, o = { width: "100%", height: "100%", parent: [location.hostname], autoplay: false };
      if (ctl.live) { o.channel = k.v; o.autoplay = true; o.muted = true; } else // зі звуком браузер мовчки не дає стріму стартувати
        o.video = k.v;
      pl = new P(box.id, o);
      slow = setTimeout(function () { if (!dead && !ready) cb.info("Twitch вантажиться довше, ніж зазвичай. Зачекай ще трохи"); }, 8000);
      function onReady() {
        if (dead || ready) return; ready = true; clearTimeout(slow);
        if (want) pl.seek(want.t);
        if (queued) ctl.play(); else if (queued === false && ctl.live) ctl.pause();
      }
      pl.addEventListener(P.READY, onReady);
      // Для прямих ефірів Twitch часто не надсилає ні READY, ні PLAY/PAUSE (перевірено 26.12.2026), тому стан читаємо самі
      timer = setInterval(function () {
        if (dead) return; var s = {}, paused = true;
        try { s = pl.getPlaybackStats() || {}; paused = pl.isPaused(); if (!ready && s.displayResolution && (pl.getQualities() || []).length > 1) onReady(); } catch (e) { return; }
        if (!ready) return;
        if (!ctl.live) { cb.time(now()); return; }
        if (paused) { if (last === 1) { last = 2; cb.state(2); } }
        else if (s.bufferSize > 0 && last !== 1) { last = 1; cb.state(1); } // поки йде реклама чи завантаження, буфер порожній
      }, 500);
      pl.addEventListener(P.PLAY, function () { if (dead) return; if (!started) { started = true; if (want) { want.at = Date.now(); pl.seek(want.t); } } if (!ctl.live) cb.time(now(), true); last = 1; cb.state(1); });
      pl.addEventListener(P.PAUSE, function () {
        if (dead) return;
        if (Date.now() < mute) return;
        if (remoteAt && Date.now() - remoteAt < 1500) { // пауза одразу після запуску: або браузер заблокував, або натиснула людина
          setTimeout(function () { if (!dead && Date.now() >= mute && pl.isPaused() !== false) { last = 2; cb.state(2); } }, 500); return;
        }
        last = 2; cb.state(2);
      });
      function block() { if (Date.now() < mute) return; mute = Date.now() + 1500; remoteAt = 0; last = 2; cb.blocked(); }
      if (P.PLAYBACK_BLOCKED) pl.addEventListener(P.PLAYBACK_BLOCKED, function () { if (!dead) block(); });
      pl.addEventListener(P.ENDED, function () { if (!dead) cb.state(0); });
      if (P.OFFLINE) pl.addEventListener(P.OFFLINE, function () { clearTimeout(slow); if (!dead && ctl.live) cb.info("Канал " + k.v + " зараз не в ефірі"); });
    }).catch(function () { if (!dead) cb.error("Плеєр Twitch не завантажився. Перевір інтернет або вимкни блокувальник реклами."); });
    return ctl;
  }
  window.TwitchBox = { parse: parse, kind: kind, label: label, mount: mount };
})();
