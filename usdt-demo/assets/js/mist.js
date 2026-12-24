/* ==========================================================================
   香りの霧
   もやの形をした小さな絵（assets/images/effects/mist.webp）にフレーバーの色をつけ、
   何枚も重ねて、湯気のように立ちのぼらせます。商品ページと支払いの完了画面で使います。
   --------------------------------------------------------------------------
   使い方:
     var fog = MistFog.create(canvas, { max: 26 });
     fog.color("#e0303b");                         // これから出る霧の色
     fog.emit([{ x: 120, y: 40, rate: 6 }]);       // 出し続ける所（[] で止める）
     fog.burst({ x: 120, y: 90, w: 80, h: 140, n: 10 }); // 一度だけ、ふわっと出す
     fog.run();                                    // 動かす（ほかの描画と一緒に回すときは step(dt)）
   ・やわらかい絵なので、画面の画素より粗く描いて軽くしています
   ・画面の外・別のタブ・霧が消えたあとは、自動で止まります
   ・描くのが追いつかない端末では、自動で粗く・少なくして軽くします
   ・端末で「動きを減らす」を選んでいる人には動かしません（still() で止まった霧だけを描きます）
   ・吸い込み口から出る煙は、どの香りでも白（SMOKE）。香りの色をつけるのは、まわりのもやだけです
   ========================================================================== */
(function () {
  "use strict";

  var SRC = "assets/images/effects/mist.webp", CELL = 192, COLS = 3, KINDS = 6;
  var reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var SMOKE = ["#ffffff"]; // 吸い込み口から出る煙の色（どのページでも、ここを使う）

  /* ---------- もやの絵を読み込み、色をつける（色ごとに1回だけ） ---------- */
  var atlas = new Image(), ready = false, waiting = [], tints = {};
  atlas.onload = function () { ready = true; waiting.splice(0).forEach(function (f) { f(); }); };
  atlas.src = SRC;
  function whenReady(f) { if (ready) f(); else waiting.push(f); }

  function hex(c) {
    c = String(c || "").replace("#", "");
    if (c.length === 3) c = c.replace(/(.)/g, "$1$1");
    var n = parseInt(c, 16);
    return isNaN(n) ? [176, 138, 62] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  // フレーバーの色に、white（0〜1）だけ白を混ぜた霧
  function tint(color, white) {
    var key = color + "/" + white;
    if (tints[key]) return tints[key];
    var a = hex(color).map(function (v) { return Math.round(v + (255 - v) * white); });
    var c = document.createElement("canvas");
    c.width = CELL * COLS; c.height = CELL * (KINDS / COLS);
    var x = c.getContext("2d");
    x.fillStyle = "rgb(" + a.join(",") + ")";
    x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = "destination-in";
    x.drawImage(atlas, 0, 0);
    return (tints[key] = c);
  }
  function smooth(t) { return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); }
  function between(a, b) { return a + Math.random() * (b - a); }

  function create(canvas, options) {
    var opt = Object.assign({
      max: 26,          // 同時に出す数の上限
      scale: 1,         // 描く細かさ（1 = 画面の1pxを1点で描く）
      whites: [0.42, 0.72], // 白の混ぜぐあい（この2つを混ぜて使う）
      wind: 16,         // 横のゆらぎの強さ
      breath: 0,        // 息づかいのように強弱をつける周期（秒。0 = 一定）
      fadeTop: 0,       // 上の端に近づくほど薄くする範囲（高さに対する割合）
      pace: 1,          // 何コマに1回描くか（ゆっくり動く、うしろのもやは 2 で十分なめらか）
    }, options || {});
    var ctx = canvas.getContext("2d");
    var W = 0, H = 0, puffs = [], emitters = [], hue = "#b08a3e", clock = Math.random() * 20, turn = 0, held = 0;

    function resize() {
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (w === W && h === H) return;
      W = w; H = h;
      canvas.width = Math.max(1, Math.round(W * opt.scale));
      canvas.height = Math.max(1, Math.round(H * opt.scale));
    }

    // e: { x, y, w, h（出る範囲）, colors（この中から選ぶ。なければ color() の色）, size（広がったときの半径）, rise（のぼる速さ）, life（秒）, alpha（濃さ）, soon（現れる早さ）,
    //      flat（たての平たさ。1 = まるい、0.4 = 床をはう霧）, drift（横へ流れる速さ。マイナスは左へ）, top（true なら、ほかの霧より手前に描く） }
    function add(e) {
      if (puffs.length >= opt.max) puffs.shift();
      var size = (e.size || 70) * between(0.75, 1.25), rise = e.rise == null ? 46 : e.rise;
      puffs.push({
        img: tint(e.colors ? e.colors[(Math.random() * e.colors.length) | 0] : hue, opt.whites[Math.random() < 0.6 ? 0 : 1]),
        kind: (Math.random() * KINDS) | 0,
        x: e.x + (Math.random() - 0.5) * (e.w || 0),
        y: e.y + (Math.random() - 0.5) * (e.h || 0),
        vx: (e.vx || 0) + (Math.random() - 0.5) * (e.spread == null ? 24 : e.spread),
        vy: -rise * between(1.2, 1.9), rise: -rise * between(0.45, 0.8),
        from: size * (e.start == null ? 0.22 : e.start), to: size,
        alpha: (e.alpha || 0.5) * between(0.75, 1.15),
        rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.5, flat: e.flat || 1, drift: e.drift || 0, top: !!e.top,
        life: 0, max: (e.life || 3.2) * between(0.8, 1.2), soon: e.soon || 0.16, sway: Math.random() * 6.28,
      });
    }

    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (var i = 0, n = puffs.length; i < n * 2; i++) { // 1周目は色のもや、2周目は手前の白い煙
        var p = puffs[i % n], u = p.life / p.max;
        if (p.top !== i >= n) continue;
        var r = p.from + (p.to - p.from) * (1 - (1 - u) * (1 - u)); // 出てすぐ広がり、だんだん落ち着く
        var a = p.alpha * smooth(u / p.soon) * (1 - smooth((u - 0.3) / 0.7));
        if (opt.fadeTop) a *= smooth((p.y - r * 0.5) / (H * opt.fadeTop));
        if (a < 0.004) continue;
        var c = Math.cos(p.rot) * opt.scale, s = Math.sin(p.rot) * opt.scale;
        ctx.setTransform(c, s * p.flat, -s, c * p.flat, p.x * opt.scale, p.y * opt.scale);
        ctx.globalAlpha = a > 1 ? 1 : a;
        ctx.drawImage(p.img, (p.kind % COLS) * CELL, ((p.kind / COLS) | 0) * CELL, CELL, CELL, -r, -r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    }

    // 1コマ進めて描く。まだ霧が残っていれば true
    function step(dt) {
      if (!ready || !W) return emitters.length > 0;
      held += dt;
      if (++turn % opt.pace) return true;
      dt = held; held = 0;
      clock += dt;
      var breath = opt.breath ? 0.55 + 0.9 * Math.pow(Math.max(0, Math.sin((clock * 6.2832) / opt.breath)), 1.5) : 1;
      emitters.forEach(function (e) {
        e.due = (e.due || 0) + dt * e.rate * (e.steady ? 1 : breath);
        while (e.due >= 1) { e.due--; add(e); }
      });
      for (var i = puffs.length - 1; i >= 0; i--) {
        var p = puffs[i];
        p.life += dt * (p.hurry || 1);
        if (p.life >= p.max) { puffs.splice(i, 1); continue; }
        // ゆるい空気の流れに乗せる
        var air = Math.sin(p.y * 0.012 + clock * 0.6 + p.sway * 0.35) * opt.wind;
        p.vx += (air + p.drift - p.vx) * Math.min(1, dt * 0.9);
        p.vy += (p.rise - p.vy) * Math.min(1, dt * 1.1);
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
      }
      draw();
      return puffs.length > 0 || emitters.length > 0;
    }

    /* ---------- 自分で動かすとき ---------- */
    var raf = 0, last = 0, seen = !("IntersectionObserver" in window), running = false, late = 0;
    // 描くのが追いつかないコマが続いたら、粗く・少なくする（やわらかい絵なので、見た目はほとんど変わらない）
    function lighten(ms) {
      late = ms > 22 ? late + 1 : Math.max(0, late - 0.5);
      if (late < 14 || opt.scale <= 0.3) return;
      late = 0;
      opt.scale = Math.max(0.3, opt.scale * 0.6);
      opt.max = Math.max(12, Math.round(opt.max * 0.8));
      W = 0; resize();
    }
    function loop(now) {
      var dt = Math.min((now - last) / 1000, 0.05);
      lighten(now - last);
      last = now;
      raf = step(dt) ? requestAnimationFrame(loop) : 0;
    }
    function wake() {
      if (raf || !running || !seen || document.hidden || reduced) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
    function sleep() { cancelAnimationFrame(raf); raf = 0; }
    if (!reduced && !opt.manual) {
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (es) {
          seen = es[es.length - 1].isIntersecting;
          if (seen) wake(); else sleep();
        }).observe(canvas);
      }
      document.addEventListener("visibilitychange", function () { if (document.hidden) sleep(); else wake(); });
      window.addEventListener("resize", function () { if (running) resize(); });
    }

    return {
      reduced: reduced,
      resize: resize,
      step: step,
      color: function (c) { hue = c || hue; },
      wind: function (v) { opt.wind = v; }, // 横のゆらぎの強さを変える（本体が大きいほど大きくゆらす）
      emit: function (list) { if (!reduced) { emitters = list || []; wake(); } },
      burst: function (e) {
        if (reduced) return;
        whenReady(function () { for (var i = 0; i < (e.n || 8); i++) add(e); wake(); });
      },
      // 近くの霧を、指やカーソルの動きでそっと流す
      push: function (x, y, vx, vy, reach) {
        puffs.forEach(function (p) {
          var dx = p.x - x, dy = p.y - y, k = 1 - Math.sqrt(dx * dx + dy * dy) / (reach || 110);
          if (k > 0) { p.vx += vx * k * 0.35; p.vy += vy * k * 0.35; }
        });
      },
      clear: function () { puffs.forEach(function (p) { p.hurry = 3.4; }); }, // いま出ている霧を、早めに晴らす（色を切り替えるとき）
      run: function () { running = true; resize(); wake(); },
      stop: function () { running = false; emitters = []; puffs = []; sleep(); if (W) draw(); },
      // はじめから霧が満ちている状態にする
      fill: function (e) {
        if (reduced) { this.still([e]); return; }
        whenReady(function () {
          for (var i = 0; i < (e.n || 12); i++) add(e);
          puffs.forEach(function (p) { p.life = p.max * Math.random() * 0.7; });
          wake();
        });
      },
      // 止まった霧を1枚だけ描く（「動きを減らす」の人向け）
      still: function (list) {
        whenReady(function () {
          resize();
          puffs = [];
          (list || []).forEach(function (e) { for (var i = 0; i < (e.n || 6); i++) add(e); });
          puffs.forEach(function (p) { p.life = p.max * 0.35; });
          draw();
        });
      },
    };
  }

  /* ---------- 年齢確認の画面：7つのフレーバーの色の霧が、うしろをゆっくり流れる ----------
     var close = MistFog.gate(gate, canvas, colors); … 閉じるときに close() */
  function gate(box, canvas, colors) {
    var fog = create(canvas, { max: 34, wind: 9, whites: [0.5, 0.72], scale: 0.4 });
    fog.resize();
    var w = canvas.clientWidth, h = canvas.clientHeight, size = Math.max(220, Math.min(w, h) * 0.62);
    var e = { x: w / 2, y: h * 0.56, w: w * 1.1, h: h * 0.95, size: size, start: 0.75, rise: 7, life: 10, alpha: 0.42, spread: 26, colors: colors, rate: 2.6, n: 24 };
    fog.fill(e);
    fog.emit([e]);
    fog.run();
    return function () {
      if (reduced) { box.hidden = true; return; }
      box.classList.add("is-leaving"); // 霧が晴れるように消える（style.css）
      setTimeout(function () { box.hidden = true; box.classList.remove("is-leaving"); fog.stop(); }, 650);
    };
  }

  // 止まった絵（still）で使う、少しずつ広がりながら右上へのぼる煙。h は本体の高さ
  function trail(e, h) {
    return [0, 1, 2, 3, 4].map(function (i) {
      return Object.assign({}, e, { n: 2, x: e.x + h * 0.014 * i * i, y: e.y - h * (0.03 + 0.055 * i), size: h * (0.06 + 0.028 * i), start: 0.9, spread: 0 });
    });
  }

  window.MistFog = { create: create, gate: gate, trail: trail, reduced: reduced, SMOKE: SMOKE };
})();
