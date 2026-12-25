/* ==========================================================================
   ヒーローアニメーション
   素材（漢方素材＋フレーバー素材）が上から降ってくる
     → 床で弾んだ瞬間に粒子へ砕ける
     → 粒子が渦を巻きながら立体的に漂う
     → 粒子が集まって電子シーシャ本体になる
     → 完成した本体の吸い口から白い煙が立ちのぼり、うしろにフレーバーの色のもやが漂う（mist.js）
     → 次のフレーバーに移るとき、本体は霧になって消える
   --------------------------------------------------------------------------
   使い方:
     var hero = MistHero.create({ stage, product, ring, canvas, mist, haze, options });
     hero.play({ color, productImage, ingredients: [{ image, thumb }, ...] }, onRevealed);
     hero.preload({ productImage, ingredients }); // 次のフレーバーの画像を先に読んでおく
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
    var phase = "idle"; // idle | loading | falling | swirl | gather | reveal | settled
    var sprites = [], parts = [], entries = [], sparks = [];
    var dev = null; // 本体の配置 { img, x, y, w, h }
    var ghost = null; // 霧になって消えていく、前のフレーバーの本体
    var glint = null; // 完成した瞬間、ガラスを走る光
    var idle = false; // 完成して画面が動かない間は、描き直しを休む（霧だけ動く）
    // 霧は別の画布に描く（本体の上へ、舞台の外までのぼれるように）。mx, my は舞台とのずれ
    var fog = el.mist && window.MistFog
      ? window.MistFog.create(el.mist, { manual: true, max: 36, breath: 4.4, wind: 20, fadeTop: 0.3 }) : null;
    // 本体のうしろに立ちこめる、香りの色のもや
    var back = fog && el.haze
      ? window.MistFog.create(el.haze, { manual: true, max: 12, wind: 12, fadeTop: 0.3, scale: 0.3, pace: 2, whites: [0.3, 0.55] }) : null;
    var mx = 0, my = 0;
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
      idle = false;
      if (fog) { fog.resize(); mx = -el.mist.offsetLeft; my = -el.mist.offsetTop; }
      if (back) back.resize();
    }

    /* ---------- 霧 ---------- */
    // 吸い口（画像の右上）から立ちのぼる煙。どの香りでも白
    function plume() {
      return {
        x: mx + dev.x + dev.w * 0.69, y: my + dev.y + dev.h * 0.035, w: dev.w * 0.14, rate: 9,
        size: dev.h * 0.33, start: 0.17, rise: 26 + dev.h * 0.17, life: 3.2, alpha: 0.95, soon: 0.07, spread: 16, top: true, colors: window.MistFog.SMOKE,
      };
    }
    // 本体のうしろの、香りの色のもや（この前を通る煙が、白く見える）
    function haze() {
      return {
        x: mx + dev.x + dev.w * 0.66, y: my + dev.y + dev.h * 0.02, w: dev.w * 1.3, h: dev.h * 0.4, rate: 2,
        size: dev.h * 0.54, start: 0.55, rise: 8 + dev.h * 0.05, life: 5, alpha: 0.5, spread: 30, soon: 0.2,
      };
    }
    function breathe() { fog.emit([plume()]); if (back) back.emit([haze()]); }
    // 本体のまわりに、ふわっと広がる霧（完成した瞬間と、消えるとき）
    function bloom(d, n, rise) {
      if (!fog) return;
      fog.burst({
        x: mx + d.x + d.w / 2, y: my + d.y + d.h * 0.52, w: d.w * 1.3, h: d.h * 0.8, n: n,
        size: d.h * 0.4, start: 0.5, rise: rise, life: 2.3, alpha: 0.5, spread: 60,
      });
    }

    function placeDevice(rec) {
      var iw = rec.img.naturalWidth || 3, ih = rec.img.naturalHeight || 5;
      var h = Math.min(H * 0.62, (W * 0.62) * (ih / iw));
      var w = h * (iw / ih);
      dev = { img: rec.img, w: w, h: h, x: W / 2 - w / 2, y: floorY - h };
      if (fog) fog.wind(Math.max(20, h * 0.12)); // 本体が大きいほど、霧も大きくゆらす
      var s = el.product.style;
      s.width = w + "px"; s.height = h + "px";
      s.left = dev.x + "px"; s.top = dev.y + "px";
    }

    function reset() {
      cancelAnimationFrame(raf); raf = 0;
      sprites = []; parts = []; entries = []; sparks = [];
      glint = null; idle = false;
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

    // 前のフレーバーの本体：少し浮き上がりながら薄れて、霧に変わる
    function drawGhost(dt) {
      ghost.t += dt / 0.55;
      if (ghost.t >= 1) { ghost = null; return; }
      var k = ramp(ghost.t, 0, 1), g = ghost;
      shadow(g.x + g.w / 2, g.w * 1.25, 1 - k);
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(g.img, g.x - g.w * 0.03 * k, g.y - g.h * 0.07 * k, g.w * (1 + 0.06 * k), g.h * (1 + 0.04 * k));
      ctx.globalAlpha = 1;
    }
    // 完成した本体のガラスを、ななめの光がひとすじ走る（本体の形で切り抜く）
    function drawGlint(dt) {
      glint.t += dt / 0.85;
      if (glint.t >= 1) { glint = null; return; }
      var c = glint.c, x = glint.x, w = c.width, h = c.height;
      x.globalCompositeOperation = "source-over";
      x.clearRect(0, 0, w, h);
      x.drawImage(dev.img, 0, 0, w, h);
      x.globalCompositeOperation = "source-in";
      var at = -0.6 * w + ease(glint.t) * (w * 2.2), g = x.createLinearGradient(at, 0, at + w * 0.75, h * 0.28);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.45, "rgba(255,255,255,0.18)");
      g.addColorStop(0.55, "rgba(255,255,255,0.85)");
      g.addColorStop(0.65, "rgba(255,255,255,0.18)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      ctx.drawImage(c, dev.x, dev.y, dev.w, dev.h);
    }

    /* ---------- 毎フレーム ---------- */
    function frame(now) {
      var dt = Math.min((now - last) / 1000, 0.033);
      last = now; clock += dt;
      if (idle) { // 完成したあとは、霧だけを動かす
        if (fog) fog.step(dt);
        if (back) back.step(dt);
        raf = requestAnimationFrame(frame);
        return;
      }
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
      if (ghost) drawGhost(dt);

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
          bloom(dev, 11, 34);
          if (fog) breathe();
          var gc = document.createElement("canvas");
          gc.width = Math.round(dev.w * dpr); gc.height = Math.round(dev.h * dpr);
          glint = { t: -0.3, c: gc, x: gc.getContext("2d") };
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

      if (glint) { if (glint.t < 0) glint.t += dt / 0.85; else drawGlint(dt); }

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
      ctx.globalAlpha = 1;
      if (fog) fog.step(dt);
      if (back) back.step(dt);
      if (phase === "settled" && !sparks.length && !glint && !ghost) idle = true;

      raf = requestAnimationFrame(frame);
    }

    /* ---------- 完成形だけを表示（動きを減らす設定の人／画像が無いとき） ---------- */
    function showStatic() {
      phase = "settled";
      el.product.style.opacity = "1";
      stillMist();
      if (onRevealed) onRevealed();
    }
    // 「動きを減らす」の人には、動かない霧をそえる
    function stillMist() {
      if (!fog || !dev || !reduced) return;
      fog.still(window.MistFog.trail(plume(), dev.h));
      if (back) back.still([Object.assign({ n: 7 }, haze())]);
    }
    // 狭い画面では、軽いほうの画像（thumb）で十分くっきり見える
    function srcsOf(flavor) {
      return (flavor.ingredients || []).map(function (i) { return (W && W < 560 && i.thumb) || i.image; }).filter(Boolean);
    }

    function play(flavor, cb) {
      var turn = ++token;
      // 完成した本体が出ているときは、霧に変えて消してから次へ
      if (!reduced && dev && (phase === "settled" || phase === "reveal")) {
        ghost = { img: dev.img, x: dev.x, y: dev.y, w: dev.w, h: dev.h, t: 0 };
        bloom(dev, 13, 58);
      }
      current = flavor;
      onRevealed = cb || null;
      color = flavor.color || color;
      phase = "loading";
      measure(); reset();
      if (fog) { fog.emit([]); fog.color(color); }
      if (back) { back.emit([]); back.clear(); back.color(color); } // 前の香りの色は、早めに晴らす
      if (!reduced && !paused) { last = performance.now(); raf = requestAnimationFrame(frame); }
      el.stage.style.setProperty("--flavor", color);
      el.product.src = flavor.productImage || "";
      Promise.all([load(flavor.productImage)].concat(srcsOf(flavor).map(load))).then(function (recs) {
        if (turn !== token) return; // 途中で別のフレーバーが選ばれた
        measure();
        if (!recs[0].ok) { showStatic(); return; }
        placeDevice(recs[0]);
        var ings = recs.slice(1).filter(function (r) { return r.ok; });
        if (reduced || !ings.length) { showStatic(); return; }
        buildSprites(ings);
        phase = "falling";
        clock = 0;
        if (!raf && !paused) { last = performance.now(); raf = requestAnimationFrame(frame); }
      });
    }
    // 次に出すフレーバーの画像を、先に読んでおく（切り替わりで待たせない）
    function preload(flavor) {
      if (!flavor) return;
      load(flavor.productImage);
      srcsOf(flavor).forEach(load);
    }

    var paused = false;
    function pause() { paused = true; cancelAnimationFrame(raf); raf = 0; }
    function resume() {
      paused = false;
      if (!raf && !reduced && phase !== "idle") {
        last = performance.now(); raf = requestAnimationFrame(frame);
      }
    }

    // パソコンでは、カーソルを動かすと近くの霧がそっと流れる（スマホのスクロールのじゃまはしない）
    if (fog && !reduced) {
      var px = 0, py = 0, pt = 0;
      el.stage.addEventListener("pointermove", function (e) {
        if (e.pointerType !== "mouse") return;
        var r = el.mist.getBoundingClientRect(), t = performance.now(), dt = Math.max(16, t - pt) / 1000;
        var x = e.clientX - r.left, y = e.clientY - r.top;
        if (t - pt < 120) fog.push(x, y, Math.max(-420, Math.min(420, (x - px) / dt)), Math.max(-420, Math.min(420, (y - py) / dt)), 120);
        px = x; py = y; pt = t;
      }, { passive: true });
    }

    var resizeTimer = 0;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (!current || phase === "idle" || phase === "loading") return;
        if (phase === "settled") {
          measure();
          placeDevice(cache[current.productImage]);
          if (reduced) stillMist(); else if (fog) breathe();
        } else {
          play(current, onRevealed); // 途中で画面サイズが変わったら最初から
        }
      }, 150);
    });

    return {
      play: play, pause: pause, resume: resume, preload: preload, isReduced: reduced,
      isDone: function () { return phase === "reveal" || phase === "settled"; },
    };
  }

  window.MistHero = { create: create };
})();
