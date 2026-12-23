/* ==========================================================================
   フレーバーのルーレット
   本体画像を楕円の上に並べ、選んだものが一番上（てっぺん）へ回ってきます。
   スマホでは楕円を縦に伸ばし、てっぺんの3つと下の列の間に、中央の説明がすっぽり収まるようにします。
   --------------------------------------------------------------------------
   使い方:
     var r = MistRoulette.create({ wheel, orbit, items, options, onChange, centerHeight });
     r.select(3, true);   // 3番目をてっぺんへ（true = 利用者が選んだ）
     r.top();             // てっぺんの本体の位置と大きさ { x, y, w, h }
   回る速さや自動回転は site.config.js の lineup で調整できます。
   ========================================================================== */
(function () {
  "use strict";

  function create(cfg) {
    var wheel = cfg.wheel, items = cfg.items, n = items.length;
    var opt = Object.assign({ autoRotate: true, intervalSeconds: 3.2, spinSpeed: 5 }, cfg.options || {});
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var step = (Math.PI * 2) / Math.max(n, 1);
    var rot = 0, target = 0, index = 0;
    var raf = 0, last = 0, timer = 0;
    var auto = !!opt.autoRotate && !reduced && n > 1;
    var visible = false, hovering = false;
    var narrow = window.matchMedia ? window.matchMedia("(max-width: 760px)") : { matches: false };
    var crown = { x: 0, y: 0, w: 0, h: 0 }; // てっぺんの本体
    var TOP = 1.3; // てっぺんの本体の大きさ（倍率）

    function place(i, x, y, scale, z, o, labelO, labelUp) {
      var s = items[i].style;
      s.transform = "translate(-50%,-50%) translate(" + x.toFixed(2) + "px," + y.toFixed(2) + "px) scale(" + scale.toFixed(4) + ")";
      s.zIndex = String(z);
      // 本体だけを薄くし、名前の文字は大きさも濃さも保つ（--s・--o・--lo は CSS で使用）
      s.setProperty("--s", scale.toFixed(4));
      s.setProperty("--o", o.toFixed(3));
      s.setProperty("--lo", labelO.toFixed(3));
      items[i].classList.toggle("is-up", !!labelUp); // 名前を本体の上に出す
    }
    function crowned(x, y, base) {
      crown.h = base * TOP; crown.x = x; crown.y = y;
      crown.w = items[0] ? items[0].offsetWidth * TOP : 0;
    }

    /* ---- スマホ：縦に伸ばした輪。止まる場所を先に決め、その間をなめらかにつなぐ ---- */
    function ring(W, base) {
      var center = cfg.centerHeight ? cfg.centerHeight() : 280;
      var topY = base * TOP * 0.5 + 6, below = n - 3;
      var textTop = topY + base * TOP * 0.5 + 14;
      var small = 0.64, rowY = textTop + center + 22 + (base * small) / 2;
      var side = Math.min(W * 0.35, 150), wide = below > 1 ? Math.min(W * 0.375, 170) : 0;
      var slots = [{ x: 0, y: topY, s: TOP, o: 1 }, { x: side, y: topY + base * 0.17, s: 0.86, o: 0.96 }];
      for (var k = 0; k < below; k++) {
        var u = below > 1 ? 1 - (2 * k) / (below - 1) : 0; // 右端 1 → 左端 -1
        slots.push({ x: u * wide, y: rowY - 12 * u * u, s: small, o: 0.9 });
      }
      slots.push({ x: -side, y: slots[1].y, s: 0.86, o: 0.96 });
      return { slots: slots, textTop: textTop, topY: topY, rowY: rowY, wide: wide, height: rowY + (base * small) / 2 + 44 };
    }
    // 4点を通るなめらかな線（Catmull-Rom）
    function curve(a, b, c, d, t) {
      return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    }
    function layoutNarrow() {
      var W = wheel.clientWidth, base = items[0].offsetHeight, g = ring(W, base), S = g.slots;
      wheel.style.height = Math.ceil(g.height) + "px";
      wheel.parentNode.style.setProperty("--center-top", g.textTop + "px");
      crowned(W / 2, g.topY, base);
      if (cfg.orbit) {
        var o = cfg.orbit.style;
        o.width = g.wide * 2 + 24 + "px"; o.left = W / 2 - g.wide - 12 + "px";
        o.top = g.topY + "px"; o.height = g.rowY - g.topY + "px";
      }
      for (var i = 0; i < n; i++) {
        var t = (((i + rot / step) % n) + n) % n;
        var k = Math.floor(t + 1e-6), f = Math.max(0, t - k);
        k %= n;
        var a = S[(k + n - 1) % n], b = S[k], c = S[(k + 1) % n], d = S[(k + 2) % n];
        var gate = k === 1 || k === n - 2; // 説明の横を通りぬける区間：文字のじゃまをしないよう薄くする
        var o2 = b.o + (c.o - b.o) * f, near = f > 0.5 ? (k + 1) % n : k;
        if (gate) o2 *= 1 - 0.75 * Math.sin(Math.PI * f);
        place(i, W / 2 + curve(a.x, b.x, c.x, d.x, f), curve(a.y, b.y, c.y, d.y, f), b.s + (c.s - b.s) * f,
          near === 0 ? 100 : near === 1 || near === n - 1 ? 60 : 20, o2,
          near === 0 ? 0 : Math.max(0, 1 - Math.min(f, 1 - f) * 7), near === 1 || near === n - 1);
      }
    }

    // 楕円の上に並べる。角度 0 が「てっぺん」
    function layout() {
      if (!n) return;
      if (narrow.matches && n > 4) { layoutNarrow(); return; }
      wheel.style.height = "";
      var W = wheel.clientWidth, H = wheel.clientHeight;
      var base = items[0].offsetHeight;
      var rx = Math.max(40, W / 2 - base * 0.5);
      var ry = Math.max(40, H / 2 - base * 0.72);
      var cy = H / 2 + base * 0.1;
      // 中央の説明は、てっぺんの本体のすぐ下に置く
      wheel.parentNode.style.setProperty("--center-top", cy - ry + base * 0.65 + 16 + "px");
      crowned(W / 2, cy - ry, base);
      if (cfg.orbit) {
        cfg.orbit.style.width = rx * 2 + "px";
        cfg.orbit.style.height = ry * 2 + "px";
        cfg.orbit.style.left = W / 2 - rx + "px";
        cfg.orbit.style.top = cy - ry + "px";
      }
      for (var i = 0; i < n; i++) {
        var a = rot + i * step;
        var c = Math.cos(a); // 1 = てっぺん、-1 = 一番下
        var near = (c + 1) / 2;
        var scale = 0.62 + (TOP - 0.62) * near * near; // てっぺんほど大きく
        // てっぺんの名前は、すぐ下の中央に大きく出ているので、近づくほど消す
        place(i, W / 2 + Math.sin(a) * rx, cy - c * ry, scale, Math.round(near * 100), 0.68 + 0.32 * near,
          Math.min(1, Math.max(0, (0.97 - near) / 0.05)), false);
      }
    }

    function tick(now) {
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      var d = target - rot;
      rot += d * (1 - Math.exp(-dt * opt.spinSpeed)); // 近づくほどゆっくりになる
      if (Math.abs(d) < 0.0006) { rot = target; raf = 0; layout(); return; }
      layout();
      raf = requestAnimationFrame(tick);
    }
    function run() {
      if (reduced) { rot = target; layout(); return; }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }

    function mark() {
      for (var i = 0; i < n; i++) {
        items[i].classList.toggle("is-top", i === index);
        items[i].setAttribute("aria-pressed", i === index ? "true" : "false");
      }
    }

    // i 番目をてっぺんへ。近いほうの向きに回る
    function select(i, byUser) {
      i = ((i % n) + n) % n;
      if (byUser) stopAuto();
      var want = -i * step;
      target = want + Math.PI * 2 * Math.round((target - want) / (Math.PI * 2));
      var changed = i !== index;
      index = i;
      mark();
      run();
      if (cfg.onChange && (changed || byUser)) cfg.onChange(i, !!byUser);
    }

    /* ---- 自動でゆっくり回る（利用者が選んだら止まる） ---- */
    function schedule() {
      clearTimeout(timer);
      if (!auto || !visible || hovering || document.hidden) return;
      timer = setTimeout(function () { select(index + 1, false); schedule(); }, opt.intervalSeconds * 1000);
    }
    function stopAuto() { auto = false; clearTimeout(timer); }

    items.forEach(function (it, i) {
      it.addEventListener("click", function () { select(i, true); });
    });
    wheel.addEventListener("mouseenter", function () { hovering = true; clearTimeout(timer); });
    wheel.addEventListener("mouseleave", function () { hovering = false; schedule(); });
    wheel.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { select(index + 1, true); items[index].focus(); e.preventDefault(); }
      if (e.key === "ArrowLeft") { select(index - 1, true); items[index].focus(); e.preventDefault(); }
    });

    // 左右にスワイプして回す
    var startX = null;
    wheel.addEventListener("pointerdown", function (e) { startX = e.clientX; });
    wheel.addEventListener("pointerup", function (e) {
      if (startX == null) return;
      var dx = e.clientX - startX;
      startX = null;
      if (Math.abs(dx) > 48) select(index + (dx < 0 ? 1 : -1), true);
    });
    wheel.addEventListener("pointercancel", function () { startX = null; });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; schedule(); }, { threshold: 0.35 }).observe(wheel);
    } else { visible = true; }
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("resize", layout);
    window.addEventListener("load", layout);

    mark();
    layout();
    schedule();

    return {
      select: select,
      next: function () { select(index + 1, true); },
      prev: function () { select(index - 1, true); },
      index: function () { return index; },
      top: function () { return crown; },
      layout: layout,
    };
  }

  window.MistRoulette = { create: create };
})();
