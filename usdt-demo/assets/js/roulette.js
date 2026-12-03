/* ==========================================================================
   フレーバーのルーレット
   本体画像を楕円の上に並べ、選んだものが一番上（てっぺん）へ回ってきます。
   --------------------------------------------------------------------------
   使い方:
     var r = MistRoulette.create({ wheel, orbit, items, options, onChange });
     r.select(3, true);   // 3番目をてっぺんへ（true = 利用者が選んだ）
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

    // 楕円の上に並べる。角度 0 が「てっぺん」
    function layout() {
      var W = wheel.clientWidth, H = wheel.clientHeight;
      var base = items[0] ? items[0].offsetHeight : 0;
      var rx = Math.max(40, W / 2 - base * 0.5);
      var ry = Math.max(40, H / 2 - base * 0.72);
      var cy = H / 2 + base * 0.1;
      // 中央の説明は、てっぺんの本体のすぐ下に置く
      wheel.parentNode.style.setProperty("--center-top", cy - ry + base * 0.65 + 16 + "px");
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
        var scale = 0.62 + 0.68 * near * near; // てっぺんほど大きく
        var s = items[i].style;
        s.transform =
          "translate(-50%,-50%) translate(" + (W / 2 + Math.sin(a) * rx) + "px," + (cy - c * ry) + "px) scale(" + scale + ")";
        s.zIndex = String(Math.round(near * 100));
        // 本体だけを薄くし、名前の文字は大きさも濃さも保つ（--s と --o は CSS で使用）
        s.setProperty("--s", scale.toFixed(4));
        s.setProperty("--o", (0.55 + 0.45 * near).toFixed(3));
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
      layout: layout,
    };
  }

  window.MistRoulette = { create: create };
})();
