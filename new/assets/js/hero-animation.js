/* ==========================================================================
   ヒーローアニメーション
   素材（漢方素材＋フレーバー素材）が上から降ってくる
     → 床で弾んだ瞬間に粒子へ砕ける
     → 粒子が渦を巻きながら立体的に漂う
     → 粒子が集まって電子シーシャ本体になる
   --------------------------------------------------------------------------
   使い方:
     var hero = MistHero.create({ stage, product, ring, canvas, options });
     hero.play({ color, productImage, ingredients: [{ image }, ...] }, onRevealed);
   速さ・弾み方・粒子の細かさは site.config.js の hero で調整できます。
   粒子は「素材画像を細かいタイルに切ったもの」なので、画像を差し替えると
   粒子の色や形も自動で変わります。ライブラリは使っていません。
   ========================================================================== */
(function () {
  "use strict";

  var FOCAL = 900; // 遠近感の強さ（小さいほど強い）

  function create(el) {
    var opt = Object.assign(
      {
        gravity: 2600, bounciness: 0.55, transformOnBounce: 1,
        swirlSeconds: 1.5, gatherSeconds: 2.0, particleDetail: 36,
      },
      el.options || {}
    );
    var ctx = el.canvas.getContext("2d");
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var W = 0, H = 0, floorY = 0, dpr = 1;
    var raf = 0, last = 0, clock = 0, token = 0;
    var phase = "idle"; // idle | falling | swirl | gather | reveal | settled
    var sprites = [], parts = [], entries = [], mist = [], sparks = [];
    var dev = null; // 本体の配置 { img, x, y, w, h }
    var color = "#b08a3e";
    var current = null, onRevealed = null;
    var lastShatter = 0, gatherStart = 0, revealStart = 0;
    var cache = {};

    /* ---------- 画像の読み込み（タイルごとの不透明度も調べておく） ---------- */
    function load(src) {
      if (cache[src]) return cache[src].promise;
      var rec = (cache[src] = { img: new Image(), ok: false });
      rec.promise = new Promise(function (resolve) {
        rec.img.onload = function () { rec.ok = true; resolve(rec); };
        rec.img.onerror = function () { resolve(rec); };
        rec.img.src = src;
      });
      return rec.promise;
    }
    // 画像を cols×rows に縮めて、空っぽのタイルを見つける。
    // ファイルを直接開いた場合（file://）は調べられないので、全タイルを使う。
    function alphaMap(rec, cols, rows) {
      var key = cols + "x" + rows;
      rec.maps = rec.maps || {};
      if (key in rec.maps) return rec.maps[key];
      var map = null;
      try {
        var c = document.createElement("canvas");
        c.width = cols; c.height = rows;
        var x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(rec.img, 0, 0, cols, rows);
        var d = x.getImageData(0, 0, cols, rows).data;
        map = new Uint8Array(cols * rows);
        for (var i = 0; i < map.length; i++) map[i] = d[i * 4 + 3];
      } catch (e) { map = null; }
      rec.maps[key] = map;
      return map;
    }

    // 画像を丸い粒の集まりに描き直したもの（粒子をなめらかな丸で描くため）
    var CELL = 14;
    function dotAtlas(rec, cols, rows) {
      var key = "dots" + cols + "x" + rows;
      rec.maps = rec.maps || {};
      if (rec.maps[key]) return rec.maps[key];
      var c = document.createElement("canvas");
      c.width = cols * CELL; c.height = rows * CELL;
      var x = c.getContext("2d");
      x.drawImage(rec.img, 0, 0, c.width, c.height);
      x.globalCompositeOperation = "destination-in";
      x.beginPath();
      for (var r = 0; r < rows; r++) {
        for (var q = 0; q < cols; q++) {
          var px = (q + 0.5) * CELL, py = (r + 0.5) * CELL;
          x.moveTo(px + CELL * 0.46, py);
          x.arc(px, py, CELL * 0.46, 0, 6.2832);
        }
      }
      x.fill();
      return (rec.maps[key] = c);
    }

    function measure() {
      var r = el.stage.getBoundingClientRect();
      W = r.width; H = r.height;
      floorY = H * 0.84;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.canvas.width = Math.round(W * dpr);
      el.canvas.height = Math.round(H * dpr);
    }

    function placeDevice(rec) {
      var iw = rec.img.naturalWidth || 3, ih = rec.img.naturalHeight || 5;
      var h = Math.min(H * 0.62, (W * 0.62) * (ih / iw));
      var w = h * (iw / ih);
      dev = { img: rec.img, w: w, h: h, x: W / 2 - w / 2, y: floorY - h };
      var s = el.product.style;
      s.width = w + "px"; s.height = h + "px";
      s.left = dev.x + "px"; s.top = dev.y + "px";
    }

    function reset() {
      cancelAnimationFrame(raf); raf = 0;
      sprites = []; parts = []; entries = []; mist = []; sparks = [];
      clock = 0;
      el.product.style.opacity = "0";
      el.product.style.transform = "none";
      el.ring.classList.remove("is-on");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
    }

    /* ---------- 1. 降ってくる素材 ---------- */
    function buildSprites(recs) {
      var n = recs.length;
      var box = Math.min(H * 0.32, (W * 0.86) / Math.max(n, 2));
      var gap = n === 2 ? box * 0.58 : box * 0.98;
      recs.forEach(function (rec, i) {
        var iw = rec.img.naturalWidth, ih = rec.img.naturalHeight;
        var k = box / Math.max(iw, ih);
        var off = n === 1 ? 0 : n === 2 ? (i ? 1 : -1) : i - (n - 1) / 2;
        sprites.push({
          rec: rec, w: iw * k, h: ih * k,
          x: W / 2 + off * gap,
          y: -40 - i * H * 0.16, // 下端のY。少しずつ時間差で落ちる
          vy: 0,
          rot: (i % 2 ? 1 : -1) * (14 + Math.random() * 10),
          vrot: (i % 2 ? -1 : 1) * (20 + Math.random() * 25),
          tilt: Math.random() * 6.28,
          squash: 0, bounces: 0, delay: i * 0.2, alive: true,
        });
      });
    }

    /* ---------- 2. 弾んだ瞬間、タイル状の粒子に砕ける ---------- */
    function shatter(s) {
      s.alive = false;
      var detail = Math.max(10, Math.round(opt.particleDetail * 0.66));
      var big = Math.max(s.w, s.h);
      var cols = Math.max(4, Math.round((detail * s.w) / big));
      var rows = Math.max(4, Math.round((detail * s.h) / big));
      var map = alphaMap(s.rec, cols, rows);
      var dots = dotAtlas(s.rec, cols, rows);
      var iw = s.rec.img.naturalWidth, ih = s.rec.img.naturalHeight;
      var tw = s.w / cols, th = s.h / rows;
      var a = (s.rot * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          if (map && map[r * cols + c] < 24) continue;
          var lx = (c + 0.5) * tw - s.w / 2;
          var ly = (r + 0.5) * th - s.h;
          var out = Math.atan2(ly + s.h / 2, lx);
          var sp = 140 + Math.random() * 240;
          parts.push({
            img: s.rec.img, dots: dots,
            sx: (c * iw) / cols, sy: (r * ih) / rows, sw: iw / cols, sh: ih / rows,
            ax: c * CELL, ay: r * CELL,
            size: Math.max(tw, th),
            x: s.x + lx * ca - ly * sa, y: s.y + lx * sa + ly * ca, z: 0,
            // 跳ね返りの勢いで、ふわっと上へ広がる
            vx: Math.cos(out) * sp, vy: Math.sin(out) * sp * 0.5 - 300 - Math.random() * 320,
            vz: (Math.random() - 0.5) * 520,
            ang: a,
            // 渦の中での持ち場（半径と高さ）。粒ごとに少しずつ違う
            orbit: 0.35 + Math.random() * 0.9, lift: Math.random() - 0.5, seed: Math.random() * 6.28,
            born: clock,
          });
        }
      }
      for (var i = 0; i < 16; i++) addSpark(s.x + (Math.random() - 0.5) * s.w, floorY - Math.random() * 20, 1);
      ringAt(s.x);
      lastShatter = clock;
    }

    function addSpark(x, y, power) {
      var a = Math.random() * Math.PI * 2, sp = (140 + Math.random() * 420) * power;
      sparks.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 240 * power,
        r: 1.5 + Math.random() * 3.5, life: 0, max: 0.5 + Math.random() * 0.7,
        c: Math.random() < 0.5 ? color : Math.random() < 0.5 ? "#ffffff" : "#e8c77a",
      });
    }
    function addMist(x, y, n) {
      for (var i = 0; i < n; i++) {
        mist.push({
          x: x + (Math.random() - 0.5) * W * 0.3, y: y - Math.random() * H * 0.15,
          vx: (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 70,
          r: 34 + Math.random() * 60, life: 0, max: 1.8 + Math.random() * 2,
        });
      }
    }
    function ringAt(x) {
      el.ring.style.left = x + "px";
      el.ring.style.top = floorY + "px";
      el.ring.classList.remove("is-on");
      void el.ring.offsetWidth;
      el.ring.classList.add("is-on");
    }

    /* ---------- 3. 粒子の行き先（本体画像のタイル）を決める ---------- */
    function buildGather() {
      var rec = cache[current.productImage];
      var rows = Math.max(12, opt.particleDetail);
      var cols = Math.max(6, Math.round((rows * dev.w) / dev.h));
      var map = alphaMap(rec, cols, rows);
      dev.dots = dotAtlas(rec, cols, rows);
      var iw = dev.img.naturalWidth, ih = dev.img.naturalHeight;
      var tw = dev.w / cols, th = dev.h / rows;
      var targets = [];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          if (map && map[r * cols + c] < 10) continue;
          targets.push({
            sx: (c * iw) / cols, sy: (r * ih) / rows, sw: iw / cols, sh: ih / rows,
            ax: c * CELL, ay: r * CELL,
            x: dev.x + (c + 0.5) * tw, y: dev.y + (r + 0.5) * th,
            w: tw, h: th, row: r / rows,
          });
        }
      }
      // 行き先をシャッフル（素材の粒がまんべんなく本体の各所へ飛ぶように）
      for (var i = targets.length - 1; i > 0; i--) {
        var j = (Math.random() * (i + 1)) | 0, t = targets[i];
        targets[i] = targets[j]; targets[j] = t;
      }
      var K = parts.length, M = targets.length, N = Math.max(K, M);
      var spread = opt.gatherSeconds * 0.4;
      entries = [];
      for (var n = 0; n < N; n++) {
        var p = parts[n % K], tg = targets[n % M];
        if (n >= K) {
          // 本体のタイルのほうが多いときは、粒を分身させて数を合わせる
          p = Object.assign({}, p, { orbit: 0.35 + Math.random() * 0.9, lift: Math.random() - 0.5, seed: Math.random() * 6.28, clone: true });
          parts.push(p);
        }
        entries.push({
          p: p, t: tg, src: !p.clone, dst: n < M,
          // 下から積み上がるように、下のタイルほど早く到着
          delay: (1 - tg.row) * spread * 0.75 + Math.random() * spread * 0.25,
        });
      }
    }

    /* ---------- 描画の小道具 ---------- */
    function shadow(x, w, k) {
      if (k <= 0.01) return;
      ctx.save();
      ctx.translate(x, floorY + 4);
      ctx.scale(1, 0.16);
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.5);
      g.addColorStop(0, "rgba(20,28,58," + 0.34 * k + ")");
      g.addColorStop(1, "rgba(20,28,58,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, w * 0.5, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
    // 奥行き z を画面上の位置と大きさに変換
    function project(x, y, z) {
      var k = FOCAL / (FOCAL + Math.max(z, -FOCAL * 0.6));
      var cy = floorY - H * 0.38;
      return { x: W / 2 + (x - W / 2) * k, y: cy + (y - cy) * k, k: k };
    }
    function tile(img, sx, sy, sw, sh, x, y, w, h, ang, alpha) {
      if (alpha <= 0.01) return;
      var c = Math.cos(ang) * dpr, s = Math.sin(ang) * dpr;
      ctx.setTransform(c, s, -s, c, x * dpr, y * dpr);
      ctx.globalAlpha = alpha > 1 ? 1 : alpha;
      ctx.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    }
    // 動き出しも止まり際もなめらかな補間（速度も加速度も 0 から始まり 0 で終わる）
    function ease(u) { return u * u * u * (u * (u * 6 - 15) + 10); }
    function ramp(v, a, b) { v = (v - a) / (b - a); return v < 0 ? 0 : v > 1 ? 1 : v * v * (3 - 2 * v); }

    // 粒子を「渦の流れ」に乗せて動かす。力を足すのではなく、
    // 流れの速度へ少しずつ寄せていくので、動きがカクつかない。
    function flow(p, dt, cx, cy, g) {
      var age = clock - p.born;
      var grip = ramp(age, 0.05, 0.9) * 3.4; // 砕けた直後は自由に飛び、徐々に渦へ
      var dx = p.x - cx, dz = p.z;
      var R = Math.sqrt(dx * dx + dz * dz) + 0.001;
      var home = H * 0.2 * p.orbit;
      var w = 2.6 / (0.6 + p.orbit * 0.6); // 内側ほど速く回る
      var push = ((home - R) * 2.2) / R;
      var tx = -dz * w + dx * push;
      var tz = dx * w + dz * push;
      var ty = (cy + p.lift * H * 0.34 + Math.sin(clock * 1.4 + p.seed) * 8 - p.y) * 2.2;
      var b = 1 - Math.exp(-dt * grip);
      var free = Math.pow(0.35, dt);
      p.vx = p.vx * free; p.vy = (p.vy + g * 0.1 * (1 - b) * dt) * free; p.vz = p.vz * free;
      p.vx += (tx - p.vx) * b; p.vy += (ty - p.vy) * b; p.vz += (tz - p.vz) * b;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.ang *= Math.pow(0.02, dt); // 回転は静かに止める
    }
    function dot(atlas, ax, ay, x, y, size, alpha) {
      if (alpha <= 0.01) return;
      ctx.globalAlpha = alpha > 1 ? 1 : alpha;
      ctx.drawImage(atlas, ax, ay, CELL, CELL, x - size / 2, y - size / 2, size, size);
    }

    /* ---------- 毎フレーム ---------- */
    function frame(now) {
      var dt = Math.min((now - last) / 1000, 0.033);
      last = now; clock += dt;
      var g = opt.gravity, i;
      var cx = W / 2, cy = floorY - H * 0.4;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      // 粒子だけになったら、前のコマを少し残して尾を引かせる（動きがなめらかに見える）
      var trail = phase === "swirl" || phase === "gather";
      if (trail) {
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "rgba(0,0,0," + (1 - Math.pow(0.55, dt * 60)) + ")";
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = "source-over";
      } else {
        ctx.clearRect(0, 0, W, H);
      }

      /* 落ちてくる素材 */
      for (i = 0; i < sprites.length; i++) {
        var s = sprites[i];
        if (!s.alive) continue;
        if (s.delay > 0) { s.delay -= dt; continue; }
        s.vy += g * dt; s.y += s.vy * dt;
        s.rot += s.vrot * dt; s.tilt += dt * 2.6;
        if (s.y >= floorY && s.vy > 0) {
          s.y = floorY; s.bounces++;
          if (s.bounces >= opt.transformOnBounce) { shatter(s); continue; }
          s.squash = Math.min(0.34, s.vy / 3400);
          s.vy = -s.vy * opt.bounciness; s.vrot *= -0.5;
        }
        s.squash *= Math.pow(0.0006, dt);
        var hgt = Math.max(0, floorY - s.y);
        shadow(s.x, s.w * 0.9, Math.max(0.2, 1 - hgt / (H * 0.9)));
        var a = (s.rot * Math.PI) / 180;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(a);
        // 横方向に伸び縮みさせて、くるりと立体的に回って見せる
        ctx.scale((1 + s.squash) * (0.82 + 0.18 * Math.cos(s.tilt)), 1 - s.squash);
        ctx.drawImage(s.rec.img, -s.w / 2, -s.h, s.w, s.h);
        ctx.restore();
      }
      if (phase === "falling" && sprites.every(function (q) { return !q.alive; })) phase = "swirl";

      /* 粒子：渦を巻いて漂う */
      var p, pr, sz;
      if (phase === "falling" || phase === "swirl") {
        for (i = 0; i < parts.length; i++) {
          p = parts[i];
          flow(p, dt, cx, cy, g);
          var age = clock - p.born;
          pr = project(p.x, p.y, p.z);
          var crack = 1 - ramp(age, 0, 0.3); // 砕けた瞬間は絵の破片、すぐ丸い粒へ
          sz = p.size * (1.25 - 0.3 * ramp(age, 0, 0.6)) * pr.k;
          if (crack > 0.01) tile(p.img, p.sx, p.sy, p.sw, p.sh, pr.x, pr.y, p.size * pr.k, p.size * pr.k, p.ang, crack);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          dot(p.dots, p.ax, p.ay, pr.x, pr.y, sz, 1 - crack);
        }
        ctx.globalAlpha = 1;
        if (phase === "swirl" && clock - lastShatter >= opt.swirlSeconds) {
          buildGather(); gatherStart = clock; phase = "gather";
        }
      }

      /* 粒子：集まって本体になる */
      if (phase === "gather" || phase === "reveal") {
        var dur = opt.gatherSeconds * 0.6, done = true;
        var fade = phase === "reveal" ? Math.max(0, 1 - (clock - revealStart) / 0.3) : 1;
        if (phase === "gather") for (i = 0; i < parts.length; i++) flow(parts[i], dt, cx, cy, g);
        for (i = 0; i < entries.length; i++) {
          var e = entries[i];
          p = e.p;
          var u = (clock - gatherStart - e.delay) / dur;
          if (u < 1) done = false;
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          // 渦に乗ったままの位置から、本体の持ち場へ少しずつ寄せる（途切れ目がない）
          var k = ease(u), inv = 1 - k;
          pr = project(p.x * inv + e.t.x * k, p.y * inv + e.t.y * k, p.z * inv);
          sz = p.size * 0.95 * pr.k;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          if (e.src) dot(p.dots, p.ax, p.ay, pr.x, pr.y, sz, (1 - ramp(k, 0.05, 0.55)) * fade);
          if (e.dst) {
            // 色が本体の色へ移り、最後に四角いタイルになってぴったり並ぶ
            var tsz = (sz * inv + Math.max(e.t.w, e.t.h) * 1.15 * k);
            dot(dev.dots, e.t.ax, e.t.ay, pr.x, pr.y, tsz, ramp(k, 0.05, 0.55) * (1 - ramp(k, 0.72, 0.97)) * fade);
            var sq = ramp(k, 0.68, 0.97);
            if (sq > 0.01) {
              tile(dev.img, e.t.sx, e.t.sy, e.t.sw, e.t.sh, pr.x, pr.y,
                (e.t.w + 0.7) * pr.k, (e.t.h + 0.7) * pr.k, 0, sq * fade);
            }
          }
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = 1;
        if (phase === "gather" && done) {
          // 完成：くっきりした本体画像に切り替える
          phase = "reveal"; revealStart = clock;
          el.product.style.opacity = "1";
          ringAt(W / 2);
          addMist(W / 2, floorY - dev.h * 0.5, 12);
          for (i = 0; i < 40; i++) addSpark(W / 2 + (Math.random() - 0.5) * dev.w, dev.y + Math.random() * dev.h, 0.8);
          if (onRevealed) onRevealed();
        }
        if (phase === "reveal") {
          var rt = clock - revealStart;
          var pulse = 1 + 0.07 * Math.exp(-rt * 7) * Math.cos(rt * 16);
          el.product.style.transform = "scale(" + pulse + ")";
          if (rt > 0.8) { phase = "settled"; entries = []; parts = []; el.product.style.transform = "none"; }
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (dev && (phase === "gather" || phase === "reveal" || phase === "settled")) {
        var prog = phase === "gather" ? Math.min(1, (clock - gatherStart) / opt.gatherSeconds) : 1;
        ctx.globalCompositeOperation = "destination-over"; // 影は本体の後ろに
        shadow(W / 2, dev.w * 1.25, trail ? prog * 0.45 : prog); // 尾を引かせている間は濃くなりすぎないように
        ctx.globalCompositeOperation = "source-over";
      }

      /* 光の粒 */
      for (i = sparks.length - 1; i >= 0; i--) {
        var k2 = sparks[i];
        k2.life += dt;
        if (k2.life >= k2.max) { sparks.splice(i, 1); continue; }
        var t = k2.life / k2.max;
        k2.vy += g * 0.3 * dt; k2.x += k2.vx * dt; k2.y += k2.vy * dt;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = k2.c;
        ctx.beginPath(); ctx.arc(k2.x, k2.y, k2.r * (1 - t * 0.5), 0, 6.2832); ctx.fill();
      }
      /* ミスト */
      for (i = mist.length - 1; i >= 0; i--) {
        var m = mist[i];
        m.life += dt;
        if (m.life >= m.max) { mist.splice(i, 1); continue; }
        var mt = m.life / m.max, rr = m.r * (1 + mt * 1.4);
        m.x += m.vx * dt; m.y += m.vy * dt;
        var grd = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, rr);
        grd.addColorStop(0, "rgba(255,255,255,0.5)");
        grd.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = Math.sin(Math.PI * mt) * 0.7;
        ctx.fillStyle = grd;
        ctx.beginPath(); ctx.arc(m.x, m.y, rr, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (phase === "settled" && Math.random() < dt * 1.4) addMist(W / 2, dev.y + dev.h * 0.1, 1);

      raf = requestAnimationFrame(frame);
    }

    /* ---------- 完成形だけを表示（動きを減らす設定の人／画像が無いとき） ---------- */
    function showStatic() {
      phase = "settled";
      el.product.style.opacity = "1";
      if (onRevealed) onRevealed();
    }

    function play(flavor, cb) {
      var my = ++token;
      current = flavor;
      onRevealed = cb || null;
      color = flavor.color || color;
      phase = "loading";
      measure(); reset();
      el.stage.style.setProperty("--flavor", color);
      el.product.src = flavor.productImage || "";
      var srcs = (flavor.ingredients || []).map(function (i) { return i.image; }).filter(Boolean);
      Promise.all([load(flavor.productImage)].concat(srcs.map(load))).then(function (recs) {
        if (my !== token) return; // 途中で別のフレーバーが選ばれた
        measure();
        if (!recs[0].ok) { showStatic(); return; }
        placeDevice(recs[0]);
        var ings = recs.slice(1).filter(function (r) { return r.ok; });
        if (reduced || !ings.length) { showStatic(); return; }
        buildSprites(ings);
        phase = "falling";
        last = performance.now();
        raf = requestAnimationFrame(frame);
      });
    }

    function pause() { cancelAnimationFrame(raf); raf = 0; }
    function resume() {
      if (!raf && !reduced && phase !== "idle" && phase !== "loading") {
        last = performance.now(); raf = requestAnimationFrame(frame);
      }
    }

    var resizeTimer = 0;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (!current || phase === "idle" || phase === "loading") return;
        if (phase === "settled") {
          measure();
          placeDevice(cache[current.productImage]);
        } else {
          play(current, onRevealed); // 途中で画面サイズが変わったら最初から
        }
      }, 150);
    });

    return { play: play, pause: pause, resume: resume, isReduced: reduced };
  }

  window.MistHero = { create: create };
})();
