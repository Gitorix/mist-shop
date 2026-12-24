/* ==========================================================================
   3体のキャラクター（黄色・水色・紫）
   1枚の絵（assets/images/buddies/buddies-2.webp）に入れた体・手足・目と口を、コマごとに
   組み合わせて描き、考える・跳ねる・歩く・かつぐ、を動かします。
   --------------------------------------------------------------------------
   使い方:
     var crew = MistBuddies.create(箱の要素, {
       puff: function (x, y, n, who) {},   // 頭の吸い口から霧を吹くとき（位置は箱の左上から）
       cloud: function (x, y, h) {},       // 霧になって消える・現れるとき
       dust: function (x, y) {},           // 足もとの小さな土けむり
     });
     crew.home({ l, t, w, h }, "think");   // この場所に並ぶ。"think" は考える、"pose" はもとの絵の決めポーズ
     crew.options([{ x, y }, …]);          // 考えながら見くらべる所
     crew.look(2);                         // そのうちの1つを、みんなで見る（-1 で、またそれぞれ考える）
     crew.hop();                           // 答えが決まって、ぴょんと跳ねる
     crew.carry({ … });                    // 荷物をかついで、とことこ運んでくる（くわしくは下の carry）
     crew.carry({ …, hold: true });        // 運んできた荷物を床に置かずに、みんなで持ち上げておく
                                           // （水色は真下から、黄色と紫は中央を向いた半身で、下の角を両手でつかんで）
     crew.swap({ …, hold: true });         // 持ち上げているとき、ぽんっと別の荷物に持ちかえる
     crew.hold({ …, hold: true });         // 運ぶところを見せずに、持ち上げた形にする
     crew.finish();                        // 運んでいる途中なら、すぐに終わらせる
   ・画面の外や別のタブでは止まります。「動きを減らす」の人には、止まった絵だけを出します
   ========================================================================== */
(function () {
  "use strict";

  var SRC = "assets/images/buddies/buddies-2.webp";
  var U = 420;               // 絵の中の身長。下の数字は、足もとの真ん中を 0,0 とした位置（上がマイナス）
  var D = Math.PI / 180, TAU = Math.PI * 2;
  var reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  // 部品: [絵の中の x, y, 幅, 高さ, 置く場所 x, y]
  var PARTS = {
    yellow: {
      body: [228, 0, 241, 384, -120.1, -421.6], armDown: [726, 0, 43, 171, 99.4, -217.1], armIn: [0, 398, 165, 99, -133.3, -195.1],
      legL: [85, 671, 87, 57, -100.7, -56.1], legR: [700, 669, 88, 57, 11.9, -56.1], eyeL: [142, 598, 61, 30, -88.8, -266.9], eyeR: [0, 717, 62, 25, 18.8, -272.6],
      cheekL: [142, 636, 36, 27, -95.4, -239.6], cheekR: [180, 671, 35, 27, 54.6, -247.8], mouth: [0, 683, 60, 26, -30.4, -242.8],
      turn: [477, 0, 241, 384, -120.1, -421.6], gripSide: [726, 391, 89, 86, -46, -44], gripUnder: [700, 485, 89, 86, -46, -44], // 半身の体と、角をつかむ手（横のふち用・底のふち用）
    },
    blue: {
      body: [0, 0, 220, 390, -110.1, -421.5], legL: [777, 58, 24, 50, -43.8, -49.2], legR: [777, 116, 24, 50, 28.1, -49.2],
      armR: [777, 0, 35, 50, 98.4, -147.3], armL: [173, 398, 34, 49, -132.3, -146.9],
      heart0: [173, 455, 32, 35, -16, -35], heart1: [797, 485, 22, 23, -11, -23], heart2: [700, 392, 14, 13, -7, -13],
    },
    purple: {
      body: [228, 392, 241, 369, -120.1, -421.3], thumb: [726, 179, 73, 108, -174.1, -252.9], legL: [726, 295, 74, 88, -42.6, -86.9], legR: [700, 579, 85, 82, -33.5, -81.2],
      fist: [0, 598, 77, 77, 67.1, -206.3], leaf: [85, 598, 49, 65, 85.5, -263.3],
      turn: [477, 392, 215, 369, -110, -421.3], gripSide: [0, 505, 88, 85, -45.8, -43.8], gripUnder: [96, 505, 88, 85, -45.8, -43.8],
    },
  };
  // 紫の子の白目の形（黒目は、この中だけに描く）
  var EYES = [
    [[-89.7, -263], [-34.2, -259], [-34.6, -252.3], [-36.9, -244.6], [-42.9, -236.2], [-52, -230.1], [-62.7, -227.9], [-73.5, -230.1], [-82.2, -237.5], [-87.6, -246.9], [-89.6, -256.3]],
    [[-3.4, -258.5], [63.4, -257.5], [63.1, -250.9], [61.1, -243.9], [56.4, -236.8], [48.6, -230.5], [38.6, -226.4], [28.5, -225.3], [18.5, -227.1], [9.4, -232.5], [2.3, -240.9], [-2, -250.3]],
  ];
  var INK = { yellow: "#0b0503", blue: "#2b2724", purple: "#090d2a" };
  var SIZE = { yellow: 0.97, blue: 0.94, purple: 1 };      // 背の高さの、ほんの少しのちがい
  var WIDE = { yellow: 0.66, blue: 0.6, purple: 0.8 };     // 並ぶときの幅（背の高さに対して）
  var STEP = { yellow: [20, 15], blue: [15, 13], purple: [25, 19] }; // 歩幅と、足を上げる高さ
  var REACH = { yellow: 1.3, blue: 2.65, purple: 1 };      // かつぐときの腕の長さ（ふだんの何倍か）
  var WIDTH = 1.9, UP = 1.52, DOWN = 0.16;                 // 1体ぶんの絵の広さ（背の高さに対して）
  /* 荷物を持ち上げておくとき：水色は真下から。黄色は左下、紫は右下の角を、中央を向いた半身になって両手でつかむ
     side: 左右、gap: 荷物の横から体の真ん中まで（背の高さに対して）、grip: つかむ所（角のまるみの上。0 = 横のふち、90 = 底のふち）
     near / far: 手前の腕と、体のうしろから出る腕の、[つけ根 x, y, まがる所 x, y]（x は中央へ向かってプラス） */
  var HOLD = {
    yellow: { side: -1, gap: 0.3, grip: [14, 70], near: [74, -190, 112, -176], far: [70, -205, 112, -212], base: "#fcdc4e", low: "#d8902e", edge: 5 },
    purple: { side: 1, gap: 0.274, grip: [14, 70], near: [92, -178, 116, -168], far: [70, -200, 108, -208], base: "#8761c0", low: "#50408f", edge: 4.7 },
  };
  var RAISE = 0.32;                                        // そのときの、黄色と紫の足もとの高さ（水色より少し上。背の高さに対して）
  var CORNER = { r: 0.187, x: 0.015, y: 0.013 };           // 荷物の下の角のまるみと、絵のはしのすきま（荷物の太さに対して）

  /* ---------- 絵を読み込み、画面の細かさに合わせて縮めておく ---------- */
  var sheet = new Image(), ready = false, waiting = [], shrunk = {};
  sheet.onload = function () { ready = true; waiting.splice(0).forEach(function (f) { f(); }); };
  function whenReady(f) {
    if (ready) return f();
    waiting.push(f);
    if (!sheet.src) sheet.src = SRC;
  }
  function sized(k) {
    k = Math.min(1, Math.ceil(k * 20) / 20);
    if (shrunk[k]) return shrunk[k];
    var from = sheet, w = sheet.naturalWidth, h = sheet.naturalHeight, at = 1;
    do { // 半分ずつ縮めると、細い線がきれいに残る
      var next = Math.max(k, at / 2), c = document.createElement("canvas"), x = c.getContext("2d");
      c.width = Math.ceil(w * next); c.height = Math.ceil(h * next);
      x.imageSmoothingQuality = "high";
      x.drawImage(from, 0, 0, w * at, h * at, 0, 0, w * next, h * next);
      from = c; at = next;
    } while (at > k);
    return (shrunk[k] = { img: from, k: k });
  }

  function mix(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  /* ---------- ばね：目標へ、少しゆれながら近づく（[速さ, ゆれにくさ]） ---------- */
  var SPRING = {
    tilt: [12, 0.55], bob: [30, 0.8], sy: [24, 0.4], flip: [22, 1], turn: [13, 0.8], lx: [15, 1], ly: [15, 1], nod: [16, 0.7],
    aL: [15, 0.62], aR: [15, 0.62], dL: [18, 0.9], dR: [18, 0.9], up: [15, 0.62], chin: [13, 0.8], leaf: [16, 0.8], wig: [14, 0.35], fold: [15, 0.7],
    stride: [18, 1], heavy: [16, 1], joy: [16, 1], half: [24, 1], grab: [30, 0.7],
  };

  /* ---------- 1体 ---------- */
  function Buddy(kind, layer) {
    this.kind = kind; this.A = PARTS[kind];
    this.el = layer.appendChild(document.createElement("canvas"));
    this.el.className = "buddy"; this.el.setAttribute("aria-hidden", "true");
    this.el.style.cssText = "position:absolute;left:0;top:0;opacity:0;pointer-events:none;will-change:transform";
    this.c = this.el.getContext("2d");
    this.x = 0; this.y = 0; this.h = 80; this.o = 0; this.fade = 0; // 立つ場所・背の高さ・濃さ
    this.z = 0; this.vz = 0;                                        // 跳ねた高さ
    this.g = { tilt: 0, bob: 0, sy: 1, flip: 1, turn: 0, lx: 0, ly: 0, nod: 0, aL: 20, aR: 20, dL: 1, dR: 1, up: 0, chin: 0, leaf: 0, wig: 0, fold: 0, stride: 0, heavy: 0, joy: 0, half: 0, grab: 0 };
    this.s = Object.assign({}, this.g); this.v = {};
    this.phase = Math.random() * TAU; this.lid = 0; this.blink = 1 + Math.random() * 3;
    this.bits = []; this.due = 0;                                   // 汗やハートのつぶ
    this.act = "pose"; this.going = null; this.since = 0; this.seed = { yellow: 0, blue: 2.1, purple: 4.3 }[kind];
    this.mark = 0;
  }
  var P = Buddy.prototype;

  P.fit = function (h, dpr) {
    this.h = h * SIZE[this.kind];
    var w = Math.ceil(this.h * WIDTH), t = Math.ceil(this.h * (UP + DOWN));
    this.dpr = dpr;
    if (this.w !== w || this.t !== t || this.el.width !== Math.round(w * dpr)) {
      this.w = w; this.t = t;
      this.el.style.width = w + "px"; this.el.style.height = t + "px";
      this.el.width = Math.round(w * dpr); this.el.height = Math.round(t * dpr);
    }
  };

  P.jump = function (high, wait) { // high: 背の高さに対する高さ
    var b = this;
    b.leap = { wait: wait || 0, v: Math.sqrt(2 * 15 * high) };
  };

  P.step = function (dt, crew) {
    var b = this, s = b.s, v = b.v, g = b.g, t = crew.clock + b.seed;
    b.since += dt;
    ACT[b.going && !b.going.act ? "run" : b.act](b, t, crew, dt);

    // 行き先まで歩く
    if (b.going) {
      var m = b.going;
      if (m.wait > 0) m.wait -= dt;
      else {
        m.t += dt;
        var u = clamp(m.t / m.time, 0, 1), e = m.ease ? ease(u) : u, x = mix(m.x0, m.x1, e), y = mix(m.y0, m.y1, e);
        b.phase += (Math.abs(x - b.x) + Math.abs(y - b.y) * 0.6) / (b.h * 0.3) * Math.PI;
        b.x = x; b.y = y;
        if (u >= 1) { b.going = null; b.since = 0; g.stride = 0; if (m.then) m.then(); }
      }
    }
    // 跳ねる：しゃがむ → 飛ぶ → 着地でつぶれる
    if (b.leap) {
      b.leap.wait -= dt;
      if (b.leap.wait < 0.08) g.sy = 0.84;
      if (b.leap.wait <= 0) { b.vz = b.leap.v; s.sy = 1.14; v.sy = 0; b.leap = null; if (b.onLeap) { b.onLeap(b); } }
    }
    if (b.vz || b.z > 0) {
      b.vz -= 15 * dt; b.z += b.vz * dt;
      if (b.z <= 0) { b.z = 0; v.sy = -clamp(-b.vz * 1.9, 0, 7); b.vz = 0; }
    }
    // まばたき
    b.blink -= dt;
    if (b.blink < 0) b.blink = 2.2 + Math.random() * 3.4;
    b.lid = b.blink < 0.13 ? 1 : 0;

    var n = Math.ceil(dt / 0.009), q = dt / n;
    for (var k in g) {
      var w = SPRING[k][0], z = SPRING[k][1];
      for (var i = 0; i < n; i++) { v[k] = (v[k] || 0) + (w * w * (g[k] - s[k]) - 2 * z * w * (v[k] || 0)) * q; s[k] += v[k] * q; }
    }
    b.o += clamp(b.fade - b.o, -dt * 6, dt * 6);
    b.mark = Math.max(0, b.mark - dt);
    for (var j = b.bits.length - 1; j >= 0; j--) {
      var p = b.bits[j];
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
      if (p.life > p.max) b.bits.splice(j, 1);
    }
  };

  P.goTo = function (x, y, o) { // 歩いて（走って）行く
    var b = this, far = Math.sqrt((x - b.x) * (x - b.x) + (y - b.y) * (y - b.y));
    o = o || {};
    b.going = { x0: b.x, y0: b.y, x1: x, y1: y, t: 0, time: o.time || clamp(far / (b.h * (o.fast || 4.2)), 0.16, 0.9), wait: o.wait || 0, ease: o.ease !== false, then: o.then, act: o.act, dir: Math.abs(x - b.x) < b.h * 0.12 ? 0 : x > b.x ? 1 : -1 };
  };

  P.sweat = function (n) {
    for (var i = 0; i < n; i++) {
      var side = Math.random() < 0.5 ? -1 : 1;
      this.bits.push({ kind: "sweat", x: side * mix(70, 110, Math.random()), y: -mix(330, 390, Math.random()), vx: side * mix(90, 220, Math.random()), vy: -mix(160, 330, Math.random()), g: 900, life: 0, max: 0.55, r: mix(9, 14, Math.random()) });
    }
  };
  P.heart = function (i, x, y) {
    this.bits.push({ kind: "heart" + i, x: x, y: y, vx: mix(-6, 14, Math.random()), vy: -mix(34, 48, Math.random()), g: 6, life: 0, max: 2.3, r: 0, sway: Math.random() * TAU });
  };

  /* ---------- しぐさ：いま向かう先（g）を決める ---------- */
  function rest(g) { // どのしぐさも、まずはここから
    g.tilt = 0; g.bob = 0; g.sy = 1; g.turn = 0; g.flip = 1; g.lx = 0; g.ly = 0; g.nod = 0; g.aL = g.aR = 20; g.dL = g.dR = 1; g.up = 0; g.chin = 0; g.leaf = 0; g.wig = 0; g.fold = 0; g.stride = 0; g.heavy = 0; g.joy = 0; g.half = 0; g.grab = 0;
  }
  function gaze(b, crew, t) { // 見くらべる：3体がずれたタイミングで、ちがう答えを順に見る
    var list = crew.spots, to = null, i;
    if (crew.focus >= 0) to = list[crew.focus];
    else if (list.length) {
      i = Math.floor(t / 1.5);
      to = i % 4 === 3 ? { x: b.x, y: b.y - b.h * 3 } : list[(i * (b.kind === "purple" ? list.length - 1 : 1) + (b.kind === "yellow" ? 1 : 0)) % list.length]; // ときどき上を見て考える
    }
    if (!to) return;
    var dx = to.x - b.x, dy = to.y - (b.y - b.h * 0.6), far = Math.sqrt(dx * dx + dy * dy) || 1;
    b.g.lx = dx / far; b.g.ly = dy / far;
  }
  var ACT = {
    // もとの絵のポーズ：水色はにっこり霧のハート、紫は親指を立てて葉っぱ、黄色は胸に手
    pose: function (b, t, crew, dt) {
      var g = b.g;
      rest(g);
      g.sy = 1 + Math.sin(t * 2.4) * 0.012;
      if (b.kind === "blue") {
        g.tilt = Math.sin(t * 1.3) * 2.6; g.aL = g.aR = 24.7 + Math.sin(t * 2.6) * 7;
        b.due -= dt;
        if (b.due < 0 && !reduced) { b.due = 1.15; b.heart((b.nth = ((b.nth || 0) + 1) % 3), 34, -424); }
      } else if (b.kind === "purple") {
        g.tilt = 13 + Math.sin(t * 1.1) * 1.6; g.lx = 1; g.wig = Math.sin(t * 2.1) * 7;
      } else {
        g.fold = 1; g.tilt = Math.sin(t * 0.9) * 1.8; g.nod = Math.max(0, Math.sin(t * 1.15)) * 7; g.aR = 4.4;
      }
      if (b.since < 0.9 && b.proud) g.joy = 1; // 運び終わって、ほっとした顔
    },
    // 考える
    think: function (b, t, crew, dt) {
      var g = b.g, keen = crew.focus >= 0; // keen：指やカーソルの先を、みんなで見ているとき
      rest(g);
      gaze(b, crew, t);
      g.sy = 1 + Math.sin(t * 2.2) * 0.012;
      b.due -= dt;
      if (b.due < 0) { b.due = 2.4 + Math.random() * 2.6; if (!reduced && b.o > 0.9 && b.since > 0.6) crew.puff(b, 1); } // 考えごとの、小さな霧
      if (b.kind === "blue") {
        g.tilt = keen ? g.lx * 7 : Math.sin(t * 0.95) * 5;
        g.aL = g.aR = 24.7; g.chin = keen ? 0 : 1; // ほおに手をあてて「うーん」
      } else if (b.kind === "purple") {
        g.tilt = keen ? g.lx * 6 : 4 + Math.sin(t * 0.8) * 3; g.chin = keen ? 0 : 1; g.wig = Math.sin(t * 2.6) * 9;
      } else {
        g.fold = 1; g.aR = 4.4; g.tilt = keen ? g.lx * 5 : Math.sin(t * 0.75) * 3;
        g.nod = (keen ? 0 : Math.max(0, Math.sin(t * 1.9)) * 9); // 「うんうん」
      }
    },
    // 走る
    run: function (b, t) {
      var g = b.g, m = b.going, dir = m.dir, on = m.wait > 0 ? 0 : 1;
      rest(g);
      g.stride = on; g.turn = dir; g.lx = dir; g.flip = b.kind === "purple" && dir > 0 ? -1 : 1;
      g.tilt = dir * 6 * on + Math.sin(b.phase) * 4 * on; g.bob = Math.abs(Math.sin(b.phase)) * 13 * on;
      var swing = Math.sin(b.phase) * 34 * on;
      g.aL = 30 + swing; g.aR = 30 - swing; g.joy = b.glad ? 1 : 0;
    },
    // かついで歩く（場所は crew.carry が決める）
    carry: function (b, t, crew, dt) {
      var g = b.g, L = crew.load, dir = L.dir;
      rest(g);
      g.stride = L.move; g.turn = dir * 0.8; g.lx = dir; g.ly = -0.2; g.flip = b.kind === "purple" && dir > 0 ? -1 : 1;
      g.aL = g.aR = 176; g.dL = g.dR = REACH[b.kind]; g.up = 1; g.leaf = 1; g.heavy = 1;
      g.wig = Math.sin(t * 9) * 8;
      g.tilt = dir * mix(-2, 5, L.move) + Math.sin(b.phase) * 3.2 * L.move + L.lurch * dir * 9;
      g.bob = Math.abs(Math.sin(b.phase)) * 11 * L.move; g.sy = 0.96 - L.squat * 0.16;
      b.due -= dt;
      if (b.due < 0) { b.due = 0.2 + Math.random() * 0.24; b.sweat(1); }
    },
    // 荷物を受けとめる・持ち上げておく。3体で息を合わせて、いっしょにゆれる
    lift: function (b, t, crew) {
      var g = b.g, beat = crew.clock, H = HOLD[b.kind];
      rest(g);
      g.leaf = 1; g.wig = Math.sin(t * 3) * 6;
      g.joy = b.since < 2.6 || Math.sin(beat * 0.62 + b.seed) > 0.35 ? 1 : 0; // にこにこ。ときどき、荷物を見上げたり、こちらを見たり
      g.ly = Math.sin(beat * 0.9 + b.seed * 2) > 0 ? -0.8 : 0.1;
      g.sy = 1 + Math.sin(beat * 3.4) * 0.014;
      if (H) { // 中央を向いた半身で、角を両手でつかむ。荷物がゆれると、いっしょにのびちぢみする
        var sway = Math.sin(beat * 1.7 - 0.35);
        g.half = 1; g.grab = crew.held ? 1 : 0;
        g.lx = -H.side * 0.8; g.tilt = H.side * 3 + sway * 1.1; g.sy -= H.side * sway * 0.012;
      } else { // 真下から、両手で支える
        g.aL = g.aR = 176; g.dL = g.dR = REACH[b.kind]; g.up = 1; g.tilt = Math.sin(beat * 1.7) * 2.2;
      }
    },
    // ばんざい
    cheer: function (b, t) {
      var g = b.g;
      rest(g);
      g.aL = 150 + Math.sin(t * 17) * 16; g.aR = 150 - Math.sin(t * 17) * 16; g.dL = g.dR = b.kind === "blue" ? 1.75 : 1.05; g.up = b.kind === "purple" ? 0.8 : 1; g.joy = 1; g.leaf = b.kind === "purple" ? 1 : 0;
      g.tilt = Math.sin(t * 8.5) * 4;
    },
  };

  /* ---------- 描く ---------- */
  function put(c, S, p, dx, dy) { c.drawImage(S.img, p[0] * S.k, p[1] * S.k, p[2] * S.k, p[3] * S.k, p[4] + (dx || 0), p[5] + (dy || 0), p[2], p[3]); }
  function pivot(c, x, y, deg, sx, sy, f) { c.save(); c.translate(x, y); c.rotate(deg * D); c.scale(sx, sy); c.translate(-x, -y); f(); c.restore(); }
  function tube(c, x0, y0, cx, cy, x1, y1, w, o, fill, ink) {
    c.lineCap = "round"; c.lineJoin = "round";
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1);
    c.strokeStyle = ink; c.lineWidth = w + o * 2; c.stroke();
    c.strokeStyle = fill; c.lineWidth = w; c.stroke();
  }
  function line(c, pts, w, ink) {
    c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = ink; c.lineWidth = w;
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    if (pts.length === 6) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.stroke();
  }
  function dot(c, x, y, r, fill, ry) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, r, ry || r, 0, 0, TAU); c.fill(); }

  // 足：歩くときは、進むほうへつま先を向ける
  function legs(c, S, b, hips, own) {
    var A = b.A, s = b.s, st = STEP[b.kind], side = s.turn * s.stride > 0.3 ? 1 : s.turn * s.stride < -0.3 ? -1 : 0;
    if (b.kind === "purple" && side) side = -1; // 紫の子は、体ごと左右を返して向きを変える
    if (b.kind === "yellow") side = 0;
    c.save(); c.translate(-s.tilt * s.stride, -s.bob * s.stride * 0.6); c.translate(0, -50); c.rotate(s.tilt * s.stride * D); c.translate(0, 50);
    [0, 1].forEach(function (i) {
      var a = b.phase + i * Math.PI, x = -Math.cos(a) * st[0] * s.stride * (s.turn < 0 && b.kind !== "purple" ? -1 : b.kind === "purple" && s.turn * s.flip < 0 ? 1 : 1), y = Math.max(0, Math.sin(a)) * st[1] * s.stride;
      if (b.kind === "purple") x = -x;
      var n = side ? side > 0 : i, p = n ? A.legR : A.legL, dx = hips[i] - (own ? own[n ? 1 : 0] : 0);
      pivot(c, hips[i], -40, x * 0.5, 1, 1, function () { put(c, S, p, dx + x * 0.8, -y); });
    });
    c.restore();
  }

  /* 半身で、荷物の下の角を両手でつかむ。うしろの腕 → 足 → 体 → 手前の腕 → 両手 の順に重ねる。
     手は、荷物がゆれても、いつも角についていく。front は、体の上に描くもの（顔） */
  function holding(c, S, b, box, sway, feet, front) {
    var A = b.A, s = b.s, H = HOLD[b.kind], to = -H.side, open = (1 - clamp(s.grab, 0, 1.2)) * 13, side = spot(H.grip[0]), under = spot(H.grip[1]);
    limb(H.far, side, false);
    feet.forEach(function (f) { put(c, S, f[0], f[1], f[2]); });
    body(c, b, sway, function () { put(c, S, A.turn); front(); });
    limb(H.near, under, true);
    hand(A.gripSide, side); hand(A.gripUnder, under);

    // 角のまるみの上の点（t: 0 = 横のふち、90 = 底のふち）を、この子の絵の中の位置に直す。a は指の向き
    function spot(t) {
      var a = t * D, R = box.thick * CORNER.r, r = R + open * b.h / U, sy = clamp(s.sy, 0.6, 1.4), turn = box.deg * D;
      var u = H.side * (box.thick * (0.5 - CORNER.x) - R + r * Math.cos(a)) * (2 - box.q), v = (box.long / 2 - box.thick * CORNER.y - R + r * Math.sin(a)) * box.q;
      var x = box.x + u * Math.cos(turn) - v * Math.sin(turn), y = box.y + (1 - box.q) * box.long / 2 + u * Math.sin(turn) + v * Math.cos(turn);
      return { x: (x - b.x) / b.h * U * Math.sqrt(sy), y: ((y - b.y) / b.h + b.z) * U / sy, a: (-t - H.side * box.deg) * D };
    }
    function hand(p, at) { c.save(); c.translate(at.x, at.y); c.scale(to * 0.96, 0.96); c.rotate(at.a); put(c, S, p); c.restore(); }
    // 腕：体といっしょに動くつけ根から、手首まで。手前の腕のつけ根は、線をひかずに体の色になじませる
    function limb(p, at, blend) {
      var r = s.tilt * D, m = [0, 2].map(function (i) { var x = p[i] * to, y = p[i + 1] + 50; return [x * Math.cos(r) - y * Math.sin(r) - s.tilt * sway, -50 + x * Math.sin(r) + y * Math.cos(r) - s.bob]; });
      function path() { c.beginPath(); c.moveTo(m[0][0], m[0][1]); c.quadraticCurveTo(m[1][0], m[1][1], at.x - to * Math.cos(at.a) * 25, at.y - Math.sin(at.a) * 25); }
      c.save(); c.lineCap = blend ? "butt" : "round"; path(); c.strokeStyle = INK[b.kind]; c.lineWidth = 29 + H.edge * 2; c.stroke();
      c.lineCap = "round"; path(); c.strokeStyle = H.base; c.lineWidth = 29; c.stroke();
      c.lineCap = "butt"; c.translate(0, 9.6); path(); c.strokeStyle = H.low; c.globalAlpha = 0.5; c.lineWidth = 9; c.stroke(); c.restore();
    }
  }
  function ground(c, b) { // 少しおくに立っているように、足もとに影をおく
    var y = b.z * U / clamp(b.s.sy, 0.6, 1.4), g = c.createRadialGradient(0, 0, 10, 0, 0, 128);
    g.addColorStop(0, "rgba(64,41,51,.3)"); g.addColorStop(0.55, "rgba(64,41,51,.17)"); g.addColorStop(1, "rgba(64,41,51,0)");
    c.save(); c.globalAlpha = clamp(b.s.half, 0, 1) * clamp(1 - b.z * 2.6, 0.2, 1); c.translate(0, y + 1); c.scale(1, 0.13); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 128, 0, TAU); c.fill(); c.restore();
  }

  function drawBlue(c, S, b) {
    var A = b.A, s = b.s, ink = INK.blue;
    legs(c, S, b, [-32, 40.8], [-32, 40.8]);
    body(c, b, 1, function () {
      var cheek = clamp(s.chin, 0, 1);
      arm(-1, s.aL, s.dL); if (cheek < 0.3) arm(1, s.aR, s.dR);
      put(c, S, A.body);
      if (cheek >= 0.3) arm(1, s.aR, s.dR, cheek); // ほおにあてた手は、体の手前に
      c.save(); c.translate(s.turn * 17 + s.lx * 4, s.ly * 3);
      face();
      c.restore();
    });
    function arm(side, a, d, front) {
      var up = clamp((a - 60) / 90, 0, 1), len = front ? 99 : 41 * d, sx = side * 105, sy = -141 - up * 135; // 腕が短い子なので、上げるときは肩ごと上がる
      if (len < 56) {
        pivot(c, sx, sy, -side * (a - 24.7), 1, 1, function () { put(c, S, side < 0 ? A.armL : A.armR, 0, sy + 141); });
        return;
      }
      var x = sx + side * Math.sin(a * D) * len, y = sy + Math.cos(a * D) * len;
      if (front) { x = mix(118, 62, front); y = mix(-170, -214, front); tube(c, 107, mix(-141, -180, front), 110, mix(-160, -204, front), x + 6, y + 2, 14, 3.4, "#e3edf3", ink); }
      else tube(c, sx, sy, sx + side * 14, (sy + y) / 2, x, y + 6, 14, 3.4, "#e3edf3", ink);
      // 手：腕の先のまるみと、小さな親指
      c.save(); c.translate(x, y); c.rotate(front ? -68 * D : (180 - a) * side * D); c.scale(front ? -1 : side, 1);
      c.fillStyle = "#eef5f9"; c.strokeStyle = ink; c.lineWidth = 6.8; c.lineJoin = "round";
      c.beginPath(); c.ellipse(-8.5, 4, 3.6, 7, -32 * D, 0, TAU); c.stroke(); c.beginPath(); c.ellipse(0, -3, 8.6, 12, 0, 0, TAU); c.stroke(); c.fill();
      c.beginPath(); c.ellipse(-8.5, 4, 3.6, 7, -32 * D, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-7, 6); c.lineTo(7, 6); c.lineTo(7, 14); c.lineTo(-7, 14); c.fill();
      c.restore();
    }
    function face() {
      var ex = [-32.8, 34.3], y = -251.2;
      ex.forEach(function (x, i) {
        var m = i ? -1 : 1;
        if (s.heavy > 0.5) line(c, [x - 9 * m, y - 9, x + 7 * m, y, x - 9 * m, y + 9], 5.2, ink);              // ぎゅっ（＞＜）
        else if (s.joy > 0.5) line(c, [x - 10, y + 4, x, y - 13, x + 10, y + 4], 5.2, ink);                    // にこっ（＾＾）
        else if (b.lid) line(c, [x - 10, y, x, y + 6, x + 10, y], 4.6, ink);
        else {
          dot(c, x, y, 10.9, "#191a1c"); dot(c, x, y, 8.9, "#fdfdfd");
          var px = x + 0.2 + s.lx * 3.1, py = y + s.ly * 3.1;
          dot(c, px, py, 5.8, "#2f2824"); dot(c, px + 3, py - 2.9, 2.7, "#fff");
        }
      });
      if (s.heavy > 0.5) line(c, [-9, -240, 0.5, -246, 10, -240], 3, ink);
      else if (s.joy > 0.5) { c.fillStyle = "#c9636a"; c.strokeStyle = ink; c.lineWidth = 2.6; c.lineJoin = "round"; c.beginPath(); c.moveTo(-10, -244); c.quadraticCurveTo(0.5, -241, 11, -244); c.quadraticCurveTo(8, -229, 0.5, -229); c.quadraticCurveTo(-7, -229, -10, -244); c.closePath(); c.fill(); c.stroke(); }
      else { line(c, [-6.9, -243.2, 0.4, -235.4, 7.7, -243.2], 2.2, ink); line(c, [-6.9, -246.3, -6.7, -242.6, -10.1, -239.2], 2.2, ink); line(c, [7.7, -246.8, 7.5, -242.6, 11.2, -239.2], 2.2, ink); }
    }
  }

  function drawPurple(c, S, b, box) {
    var A = b.A, s = b.s, ink = INK.purple, half = s.half > 0.5 && box, up = clamp(s.up, 0, 1), chin = clamp(s.chin, 0, 1), fill = "#6a4aa5"; // この子は腕が短い。長く見える姿勢にしない
    if (half) { // 顔は、正面をせまくした絵に合わせて動かす
      holding(c, S, b, box, 1.9, [[A.legL, 48, -5], [A.legL, -38, 0]], function () {
        c.save(); c.translate(-18.6, -4.2); c.scale(0.72, 0.979); pupils(); c.restore();
        c.save(); c.translate(-18.6, 0); leaf(); c.restore();
      });
      return;
    }
    c.save(); c.scale(s.flip < 0 ? Math.min(-0.45, s.flip) : Math.max(0.45, s.flip), 1);
    legs(c, S, b, [-38, 38], [0, -5]);
    body(c, b, 1.9, function () {
      if (up > 0.45) { hand(-1); hand(1); } else if (chin < 0.5) pivot(c, -118, -167, s.wig * 0.35 - (up * 60), 1, 1, function () { put(c, S, A.thumb, chin * 60); });
      put(c, S, A.body);
      pupils();
      if (up <= 0.45) {
        leaf();
        pivot(c, 112, -140, s.wig * 0.3, 1, 1, function () { put(c, S, A.fist, chin * 3, chin * 14); });
        if (chin >= 0.5) fist(-1, mix(-116, -88, chin * 2 - 1), -186 + Math.abs(s.wig) * 0.3, -4 - s.wig * 0.4); // 口もとに手をあてて「うーん」。腕は、手のうしろにかくれて見えない
      } else leaf();
    });
    c.restore();
    function fist(side, x, y, deg) { c.save(); c.translate(x, y); c.scale(side, 1); c.rotate(deg * D); c.translate(-105.6, 167.8); put(c, S, A.fist); c.restore(); }
    function hand(side) { // かつぐ・ばんざい：体の上の角から、短い腕をのばす
      var v = (up - 0.2) / 0.8, y = mix(-170, -380, v), from = mix(-165, -296, v);
      tube(c, side * 104, from, side * 128, from - 16, side * 124, y + 24, 20, 4.4, fill, ink);
      fist(side, side * 124, y, -s.wig * 0.2);
    }
    function leaf() { // 手に持つ葉っぱ。運ぶときは、口にくわえる
      var k = clamp(s.leaf, 0, 1), x = mix(94 + chin * 4, 0, k), y = mix(-198 + chin * 14, -211, k);
      c.save(); c.translate(x, y); c.rotate((mix(chin * 10, 68, k) + s.wig * mix(0.5, 1, k)) * D); c.scale(mix(1, 0.9, k), mix(1, 0.9, k)); c.translate(-93, 198); put(c, S, A.leaf); c.restore();
    }
    function pupils() {
      var lx = s.lx * (s.flip < 0 && !half ? -1 : 1), off = (1 - clamp(lx, -1, 1)) * -14.5, low = clamp(s.ly, -0.4, 1) * 4;
      [[-44.6, -258, 13.4, 15.8, 5], [44.3, -257, 15.8, 18.1, 6.4]].forEach(function (e, i) {
        c.save(); c.beginPath(); EYES[i].forEach(function (p, j) { if (j) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath();
        if (b.lid) { c.fillStyle = "#875fbd"; c.fill(); c.strokeStyle = "#875fbd"; c.lineWidth = 5; c.stroke(); c.restore(); line(c, i ? [-6, -240, 30, -224, 66, -240] : [-92, -243, -62, -226, -32, -240], 5.4, ink); return; }
        c.clip();
        dot(c, e[0] + off, e[1] + low, e[2], "#0c1030", e[3]); dot(c, e[0] + off + e[4], e[1] + low + 1.6, 3.2, "#fff", 3.5);
        c.restore();
      });
    }
  }

  function drawYellow(c, S, b, box) {
    var A = b.A, s = b.s, high = s.aL > 62 || s.aR > 62, half = s.half > 0.5 && box;
    if (half) { holding(c, S, b, box, 1, [[A.legR, 0, -5], [A.legR, -108, 0]], face); return; }
    legs(c, S, b, [-58, 56], [-58, 56]);
    body(c, b, 1, function () {
      if (high) { arm(-1, s.aL, s.dL); arm(1, s.aR, s.dR); }
      put(c, S, A.body);
      face();
      if (!high) {
        arm(1, s.aR, s.dR);
        if (s.fold > 0.5) pivot(c, -120, -186, (1 - s.fold) * 40, 1, 1, function () { put(c, S, A.armIn, 0, s.nod * 0.15); });
        else arm(-1, s.aL, s.dL);
      }
    });
    function arm(side, a, d) {
      c.save(); c.scale(side, 1); c.translate(112, -195 - clamp((a - 70) / 90, 0, 1) * 16); c.rotate(-(a - 4.4) * D); c.scale(1, clamp(d, 0.8, 1.6)); c.translate(-112, 195);
      put(c, S, A.armDown); c.restore();
    }
    function face() {
      var heavy = s.heavy > 0.5, joy = s.joy > 0.5;
      c.save(); c.translate(half ? s.lx * 3 : s.turn * 15 + s.lx * 5, s.nod + s.ly * 4);
      part(A.cheekL); part(A.cheekR);
      [A.eyeL, A.eyeR].forEach(function (p, i) { part(p, i ? 49.8 : -58.3, i ? -260 : -252, heavy ? (i ? -16 : 16) : 0, 1, joy ? -1 : 1); });
      part(A.mouth, -0.4, -230, 0, heavy ? 0.7 : joy ? 1.15 : 1, heavy ? -0.8 : joy ? 1.2 : 1);
      c.restore();
    }
    function part(p, x, y, deg, kx, ky) { // 半身のときは、まるい体に沿って右へよせ、はしほど細くする
      var m = p[4] + p[2] / 2, f = Math.asin(m / 110), g = Math.min(1.12, f + 24 * D);
      c.save();
      if (half) { c.translate(Math.sin(g) * 110, 0); c.scale(Math.min(1, Math.cos(g) / Math.cos(f)), 1); c.translate(-m, 0); }
      pivot(c, x || 0, y || 0, deg || 0, kx || 1, ky || 1, function () { put(c, S, p); });
      c.restore();
    }
  }
  var DRAW = { yellow: drawYellow, blue: drawBlue, purple: drawPurple };

  function body(c, b, sway, f) { // 体は、足のつけ根から傾く
    var s = b.s;
    c.save(); c.translate(-s.tilt * sway, -s.bob); pivot(c, 0, -50, s.tilt, 1, 1, f); c.restore();
  }

  P.draw = function (S, box) { // box: 持ち上げている荷物の、いまの場所と傾き
    var b = this, c = b.c, k = b.h * b.dpr / U, sy = clamp(b.s.sy, 0.6, 1.4);
    b.el.style.opacity = b.o < 0.01 ? 0 : b.o > 0.99 ? 1 : b.o.toFixed(3);
    b.el.style.transform = "translate3d(" + (b.x - b.w / 2).toFixed(2) + "px," + (b.y - b.h * UP - b.z * b.h).toFixed(2) + "px,0)";
    if (b.o < 0.01) return;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, b.el.width, b.el.height);
    c.imageSmoothingQuality = "high";
    c.setTransform(k, 0, 0, k, b.el.width / 2, b.h * UP * b.dpr);
    c.save(); c.scale(1 / Math.sqrt(sy), sy);
    if (b.s.half > 0.02) ground(c, b);
    DRAW[b.kind](c, S, b, box);
    c.restore();
    // つぶ（汗・ハート）と、ひらめきの「！」
    b.bits.forEach(function (p) {
      var u = p.life / p.max;
      if (p.kind === "sweat") {
        c.globalAlpha = 1 - u * u; c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx) + Math.PI / 2);
        c.fillStyle = "#6fbfe8"; c.beginPath(); c.moveTo(0, -p.r * 1.7); c.quadraticCurveTo(p.r, -p.r * 0.3, p.r * 0.86, p.r * 0.3); c.arc(0, p.r * 0.2, p.r * 0.86, 0.1, Math.PI - 0.1); c.quadraticCurveTo(-p.r, -p.r * 0.3, 0, -p.r * 1.7); c.fill();
        dot(c, -p.r * 0.3, p.r * 0.2, p.r * 0.24, "#fff"); c.restore();
      } else {
        c.globalAlpha = ease(u * 5) * (1 - ease((u - 0.6) / 0.4)); var z = mix(0.6, 1.1, ease(u * 2));
        c.save(); c.translate(p.x + Math.sin(p.life * 2.4 + p.sway) * 7, p.y); c.scale(z, z); put(c, S, b.A[p.kind]); c.restore();
      }
    });
    c.globalAlpha = 1;
    if (b.mark > 0) {
      var m = 0.62 - b.mark, z = m < 0.12 ? ease(m / 0.12) * 1.25 : mix(1.25, 1, ease((m - 0.12) / 0.1));
      c.globalAlpha = clamp(b.mark / 0.14, 0, 1);
      c.save(); c.translate(b.kind === "blue" ? -34 : 86, -452); c.rotate((b.kind === "blue" ? -12 : 14) * D); c.scale(z, z);
      c.fillStyle = "#b08a3e"; c.beginPath(); c.moveTo(-10, -62); c.quadraticCurveTo(0, -74, 10, -62); c.lineTo(5.5, -16); c.quadraticCurveTo(0, -10, -5.5, -16); c.closePath(); c.fill(); dot(c, 0, 0, 8.4, "#b08a3e"); c.restore();
      c.globalAlpha = 1;
    }
  };

  /* ---------- 3体をまとめて動かす ---------- */
  function create(layer, opt) {
    opt = opt || {};
    var crew = { clock: Math.random() * 10, spots: [], focus: -1, load: null, held: false, box: null };
    var list = ["yellow", "purple", "blue"].map(function (k) { return new Buddy(k, layer); }), by = {};
    list.forEach(function (b) { by[b.kind] = b; });
    var LINE = [by.yellow, by.blue, by.purple]; // 左から並ぶ順
    var img = null, later = [], place = null, mood = "think", shown = false, height = 80;
    var party = null; // 運び終わって、喜んでいるところ
    var held = null;  // 持ち上げている荷物
    var HAND = 0.86;  // 荷物の底の高さ（背の高さに対して）
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    function after(sec, f) { later.push({ t: sec, f: f }); }
    function forget() { later = []; list.forEach(function (b) { b.leap = b.onLeap = null; b.glad = b.away = false; }); }
    function size(h) {
      height = h;
      list.forEach(function (b) { b.fit(h, dpr); });
      if (ready) img = sized(h * dpr / U);
    }
    // 並ぶ場所：箱の左右いっぱいに、体の幅に合わせて並べる
    function seats(box) {
      var sum = LINE.reduce(function (n, b) { return n + WIDE[b.kind]; }, 0), x = box.l, unit = box.w / sum;
      return LINE.map(function (b) { var w = WIDE[b.kind] * unit; x += w; return { x: x - w / 2 + (b.kind === "purple" ? w * 0.02 : 0), y: box.t + box.h }; });
    }
    // 荷物を持ち上げるときに立つ場所：水色は真下、黄色と紫は下の角のとなりで、少し上
    function posts(o) {
      return LINE.map(function (b) { var H = HOLD[b.kind]; return H ? { x: o.x + H.side * (o.thick / 2 + b.h * H.gap), y: o.floor - height * RAISE } : { x: o.x, y: o.floor }; });
    }
    function keep(o) { held = o; crew.held = !!o; }
    function puff(b, n) { if (opt.puff) opt.puff(b.x + b.h * 0.07, b.y - (b.z + 1) * b.h, n || 3, b.kind); }
    crew.puff = puff;
    function vanish(b) { // 霧になって、いったん消える
      if (b.o > 0.3 && opt.cloud) opt.cloud(b.x, b.y - b.h * 0.5, b.h);
      b.o = b.fade = 0;
    }

    /* 並ぶ。遠くにいるときは、霧になって消えて、その場所にぽんっと現れる */
    crew.home = function (box, how, o) {
      o = o || {};
      if (crew.load || party) return; // 運んでいる途中と、喜んでいるあいだは、終わってから並ぶ
      keep(null);
      var same = place && how === mood;
      place = box; mood = how || "think";
      if (Math.abs(box.h - height) > 0.5 || !img) size(box.h);
      var to = seats(box);
      LINE.forEach(function (b, i) {
        var p = to[i], far = Math.abs(p.x - b.x) + Math.abs(p.y - b.y);
        b.act = mood;
        if (reduced || o.now || !shown) { b.x = p.x; b.y = p.y; b.going = null; b.z = b.vz = 0; b.fade = 1; b.away = false; if (reduced || o.now) b.o = 1; return; }
        if (b.away) { b.x = p.x; b.y = p.y; return; } // 霧になって、これから現れるところ
        if (same && b.going && Math.abs(b.going.x1 - p.x) + Math.abs(b.going.y1 - p.y) < 60) { b.going.x1 = p.x; b.going.y1 = p.y; return; } // もう、そこへ向かっているところ
        if (far < 1 && b.fade) return;
        if (same && b.o > 0.5 && far < 60) { b.x = p.x; b.y = p.y; b.going = null; return; } // 画面の広さが変わっただけ
        if (far > height * 2.2 && !o.walk || b.o < 0.5) {
          vanish(b); b.going = null; b.x = p.x; b.y = p.y; b.bits = []; b.away = true;
          after(0.1 + i * 0.07, function () { b.away = false; b.fade = 1; b.o = 0.4; b.s.sy = 0.5; b.act = mood; b.jump(0.16); if (opt.cloud) opt.cloud(b.x, b.y - b.h * 0.4, b.h * 0.8); });
        } else b.goTo(p.x, p.y, { wait: i * 0.05, then: o.then });
      });
      if (!shown && !reduced && !o.now) enter(to);
      shown = true;
      if (reduced) freeze();
      paint();
      wake();
    };
    function freeze() { // 「動きを減らす」のとき：しぐさの、動かない絵だけを出す
      LINE.forEach(function (b) { b.since = 9; ACT[b.act](b, 0, crew, 0); Object.assign(b.s, b.g); b.lid = 0; });
      paint();
    }
    // 最初だけ、左からとことこ走ってくる
    function enter(to) {
      LINE.forEach(function (b, i) {
        b.x = -b.h * 0.7 - (2 - i) * b.h * 0.78 - (opt.margin ? opt.margin() : 0); b.y = to[i].y; b.o = b.fade = 1;
        b.goTo(to[i].x, to[i].y, { time: 0.95, wait: 0.1 + (2 - i) * 0.05, then: function () { b.jump(0.1); } });
      });
    }

    // 荷物の高さと傾き：3体の手の高さから決める
    function reach(b) { var up = HOLD[b.kind] ? RAISE : 0; return b.z * b.h + height * (up + (HAND - up + b.s.bob / U) * clamp(b.s.sy, 0.6, 1.4)); }
    function lay(o, x, y, deg, q) { crew.box = { x: x, y: y, deg: deg, q: q, thick: o.thick, long: o.long }; } // 角をつかむ手が、ついていく場所
    function ahead(o) { lay(o, o.x, o.floor - height * HAND - o.long / 2, 0, 1); }                              // これから受けとめる場所
    function bear() {
      var l = reach(by.yellow), m = reach(by.blue), r = reach(by.purple);
      lay(held, held.x, held.floor - (l + m * 1.4 + r) / 3.4 - held.long / 2, clamp((l - r) / held.thick / D * 0.5, -5, 5) + Math.sin(crew.clock * 1.7 - 0.35) * 1.3, held.q.at);
      held.set(crew.box.x, crew.box.y, crew.box.deg, 1, crew.box.q);
    }
    // 受けとめた：3体がぐっと沈んで、荷物もぷるんとゆれる
    function caught(o) {
      crew.load = null; keep(o); place = o.home; mood = "lift";
      held.q = { at: 0.88, v: 0 }; held.next = 1.5; held.times = 3;
      LINE.forEach(function (b, i) { b.act = "lift"; b.since = 0; b.glad = true; b.v.sy = -(4.6 + i * 0.5); });
      o.land();
      after(0.9, function () { LINE.forEach(function (b) { b.glad = false; }); if (o.told) o.told(); });
    }
    function heave() { // ときどき、息を合わせて「わっしょい」。何回かで落ち着く
      held.next = 7.5; held.times--;
      [0, 0.42].forEach(function (wait) { after(wait, function () { if (held) LINE.forEach(function (b) { b.since = 0; b.jump(0.11, 0.09); }); }); });
    }
    crew.hold = function (o) { // 運ぶところを見せずに、持ち上げた形にする
      forget(); party = null; crew.load = null; keep(o);
      size(o.h || o.home.h);
      var to = posts(o);
      LINE.forEach(function (b, i) { b.act = "lift"; b.since = 9; b.x = to[i].x; b.y = to[i].y; b.going = null; b.z = b.vz = 0; b.o = b.fade = 1; b.bits = []; b.mark = 0; ACT.lift(b, 0, crew, 0); Object.assign(b.s, b.g); b.v = {}; b.lid = 0; });
      held.q = { at: 1, v: 0 }; held.next = 4; held.times = reduced ? 0 : 2; place = o.home; mood = "lift"; shown = true;
      bear(); paint(); wake();
    };
    crew.swap = function (o) { // 持ち上げているとき：ぽんっと放して、上から来た別の荷物を受けとめる
      if (!held && mood !== "lift") return crew.carry(o);
      forget(); party = null; keep(null); ahead(o);
      crew.load = { o: o, dir: 1, t: -(o.wait || 0), stage: "drop", squat: 0, move: 0, lurch: 0 };
      LINE.forEach(function (b, i) { b.act = "lift"; b.since = 0; b.going = null; b.jump(0.09, (o.wait || 0) + i * 0.03); });
      wake();
    };

    crew.options = function (spots) { crew.spots = spots || []; crew.focus = -1; if (reduced) freeze(); };
    crew.look = function (i) { crew.focus = i; if (reduced) freeze(); wake(); };
    crew.hop = function () { // 答えが決まって「！」
      if (reduced || crew.load) return;
      LINE.forEach(function (b, i) {
        b.mark = 0.62 + i * 0.05; b.act = "cheer"; b.jump(0.2 + (b.kind === "blue" ? 0.08 : 0), i * 0.055);
        b.onLeap = function () { b.onLeap = null; puff(b, 2); };
        after(0.5 + i * 0.05, function () { if (!crew.load) { b.act = mood; } });
      });
      wake();
    };

    /* 荷物をかついで、とことこ運んでくる。
       o: { x（置く場所の中心）, floor（床の高さ）, long（荷物の長さ）, thick（太さ）, from（歩きはじめの中心 x）, h（運ぶときの背の高さ）, wait（始めるまで待つ秒数）,
            begin(x) … 歩きはじめるとき, set(x, y, 度, 濃さ) … 荷物の中心と傾きを知らせる,
            land() … 床に立ったとき, home … 運び終わって並ぶ場所, told() … 並び終わって、ひとこと言うとき }
       絵の用意ができていないとき（crew.ready() が false）と「動きを減らす」のときは、呼ばないでください */
    crew.carry = function (o) {
      forget(); party = null; keep(null);
      var dir = o.from < o.x ? 1 : -1, L = crew.load = { o: o, dir: dir, t: 0, x: o.from, move: 1, lurch: 0, squat: 0, stage: "leave", tilt: 0, vt: 0 };
      var gone = LINE.some(function (b) { return b.o >= 0.3; });
      // まず、いまいる所から勢いよく飛び出す
      function leave() {
        LINE.forEach(function (b, i) {
          if (b.o < 0.3) return;
          b.glad = true; b.act = "cheer"; b.jump(0.22, i * 0.03); b.mark = 0.62; b.onLeap = function () { b.onLeap = null; puff(b, 2); };
          after(0.24 + i * 0.02, function () { b.goTo(b.x - dir * b.h * 2.2, b.y, { time: 0.3, ease: false }); b.fade = 0; });
        });
      }
      if (o.wait) after(o.wait, leave); else leave();
      after((o.wait || 0) + (gone ? 0.46 : 0.1), start);
      function start() {
        L.stage = "walk"; L.t = 0;
        if (o.begin) o.begin(o.from);
        size(o.h || o.home.h);
        L.off = [-1, 0, 1].map(function (i) { return i * o.long * 0.325; });
        // 進むほうの先頭が紫の子（持ち上げるときは、並ぶ順のまま運ぶ。最後に入れかわらないように）
        L.row = dir > 0 || o.hold ? [by.yellow, by.blue, by.purple] : [by.purple, by.blue, by.yellow];
        L.row.forEach(function (b, i) { b.going = null; b.act = "carry"; b.glad = false; b.leap = null; b.z = b.vz = 0; b.bits = []; b.o = 0; b.fade = 1; b.phase = i * 2.1; b.due = 0.3 + i * 0.1; ["aL", "aR"].forEach(function (k) { b.s[k] = 176; }); b.s.up = b.s.leaf = b.s.heavy = b.s.stride = 1; b.s.dL = b.s.dR = REACH[b.kind]; b.s.turn = dir; b.s.flip = b.kind === "purple" && dir > 0 ? -1 : 1; b.s.fold = b.s.chin = b.s.joy = b.s.half = b.s.grab = 0; });
        L.time = clamp(Math.abs(o.x - o.from) / (height * 2.75), 1.25, 1.75);
      }
      wake();
    };
    function haul(dt) { // 1コマぶん運ぶ
      var L = crew.load, o = L.o, dir = L.dir;
      L.t += dt;
      if (L.stage === "walk") {
        var u = L.t / L.time;
        // まん中あたりで、ちょっとよろける
        L.lurch = u > 0.5 && u < 0.72 ? Math.sin((u - 0.5) / 0.22 * Math.PI) : 0;
        var x = mix(o.from, o.x, clamp(u + Math.sin(clamp((u - 0.42) / 0.4, 0, 1) * TAU) * 0.028, 0, 1)), d = Math.abs(x - L.x);
        L.x = x;
        L.row.forEach(function (b) {
          var was = Math.floor(b.phase / Math.PI);
          b.phase += d / (b.h * 0.27) * Math.PI;
          if (Math.floor(b.phase / Math.PI) !== was && opt.dust && b.kind !== "blue") opt.dust(b.x - dir * b.h * 0.2, b.y);
        });
        if (u >= 1) { L.stage = "stop"; L.t = 0; L.move = 0; L.vt += dir * 60; }
      } else if (L.stage === "stop") {
        L.squat = ease((L.t - 0.1) / 0.14);                       // よいしょ、とためて
        if (L.t > 0.3 && o.hold) {                                // ぽーんと立てて、黄色と紫は角のとなりへ跳びながら中央を向く
          L.stage = "toss"; L.t = 0; L.squat = 0; L.y0 = L.y; L.a0 = dir * 90 + L.tilt; ahead(o);
          var to = posts(o);
          L.row.forEach(function (b, i) { b.act = "lift"; b.since = 0; b.v.sy = 5; if (HOLD[b.kind]) b.jump(0.13); b.goTo(to[i].x, to[i].y, { time: 0.3, act: true }); });
        } else if (L.t > 0.3) {
          L.stage = "toss"; L.t = 0; L.squat = 0; L.y0 = L.y; L.a0 = dir * 90 + L.tilt;
          L.row.forEach(function (b, i) {                         // ぽーんと立てて、左右へよける
            b.act = "cheer"; b.jump(0.3, 0); b.leap.wait = 0;
            var side = i - 1, x = side ? o.x + side * (o.thick / 2 + b.h * 0.42) : o.x - dir * o.thick * 0.1;
            b.goTo(x, o.floor + (side ? 2 : b.h * 0.1), { time: 0.4, act: true });
            b.glad = true;
          });
        }
      }
      var low = 0, right = L.row ? L.row[2] : null, left = L.row ? L.row[0] : null;
      if (L.stage === "walk" || L.stage === "stop") {
        L.row.forEach(function (b, i) { b.x = L.x + L.off[i]; b.y = o.floor; low += b.s.bob * b.h / U / 3; });
        // 両はしの上下のずれと、よろけたぶんだけ、荷物が傾いてゆれる
        var want = ((left.s.bob - right.s.bob) * height / U) / (o.long * 0.65) / D * 0.9 + L.lurch * 7 * dir;
        L.vt += ((want - L.tilt) * 220 - L.vt * 13) * dt; L.tilt += L.vt * dt;
        L.y = o.floor - height * (HAND - L.squat * 0.13) - low - o.thick / 2;
        o.set(L.x + Math.sin(L.tilt * D) * 6, L.y, dir * 90 + L.tilt, L.stage === "walk" ? clamp(L.t / 0.2, 0, 1) : 1);
      } else if (L.stage === "toss") {
        var v = clamp(L.t / 0.42, 0, 1), y1 = o.floor - o.long / 2 - (o.hold ? height * HAND : 0);
        o.set(mix(L.x, o.x, v), mix(L.y0, y1, v) - Math.sin(v * Math.PI) * o.long * (o.hold ? 0.3 : 0.2), mix(L.a0, 0, ease(v * 1.12)), 1);
        if (v >= 1) { if (o.hold) caught(o); else land(); }
      } else if (L.stage === "drop") { // 上から落ちてくる
        var w = clamp((L.t - 0.12) / 0.3, 0, 1);
        o.set(o.x, o.floor - height * HAND - o.long / 2 - o.long * 0.62 * (1 - w * w), (1 - w) * -13, clamp((L.t - 0.12) / 0.1, 0, 1));
        if (w >= 1) caught(o);
      }
    }
    function land() { // 立った：素材が出てくる場所をあけて、下の列へ跳びうつり、ばんざい。それから決めポーズ
      var o = crew.load.o, to = seats(o.home);
      crew.load = null; party = o; place = o.home; mood = "pose";
      o.set(o.x, o.floor - o.long / 2, 0, 1);
      LINE.forEach(function (b, i) {
        var wait = i * 0.03;
        b.act = "cheer"; b.glad = b.proud = true;
        b.jump(0.36, wait); b.goTo(to[i].x, to[i].y, { time: 0.42, wait: wait, ease: false, act: true });
        after(0.52 + i * 0.05, function () { b.jump(0.18); });
      });
      [0, 1, 2].forEach(function (i) { after(0.45 + i * 0.14, function () { by.blue.heart(i, 26 + i * 7, -424); }); });
      after(0.95, settle);
      o.land();
    }
    function settle() {
      var o = party;
      party = null;
      LINE.forEach(function (b) { b.act = "pose"; b.since = 0; b.glad = false; b.fit(o.home.h, dpr); });
      if (o.told) o.told();
    }
    /* すぐに終わらせる（押して先へ進む・画面の広さが変わった・ほかの操作をした） */
    crew.finish = function (quiet) {
      var L = crew.load;
      forget();
      if (quiet) keep(null);
      LINE.forEach(function (b) { if (b.act === "cheer" || b.act === "carry") b.act = mood; });
      if (party) { var o = party; party = null; if (!quiet && o.told) o.told(); }
      if (!L) return false;
      crew.load = null;
      if (L.o.hold) { // 持ち上げた形にして終わる
        if (!quiet) { crew.hold(L.o); L.o.land(); if (L.o.told) L.o.told(); }
        return true;
      }
      L.o.set(L.o.x, L.o.floor - L.o.long / 2, 0, 1);
      if (!quiet) {
        L.o.land(); size(L.o.home.h);
        LINE.forEach(function (b) { b.o = 0; b.going = null; b.z = b.vz = 0; });
        crew.home(L.o.home, "pose");
        if (L.o.told) L.o.told();
      }
      return true;
    };
    crew.ready = function () { return !!img; };
    crew.buddies = by;

    /* ---------- 動かす ---------- */
    var raf = 0, last = 0, seen = !("IntersectionObserver" in window), odd = 0;
    function paint() { if (img) list.forEach(function (b) { b.draw(img, crew.box); }); }
    function calm() { // みんな立ち止まっているときは、1コマおきに描く
      return !crew.load && !later.length && list.every(function (b) { return !b.going && !b.leap && !b.z && !b.mark && b.act !== "cheer" && Math.abs(b.fade - b.o) < 0.01; });
    }
    function advance(dt) {
      crew.clock += dt;
      later.slice().forEach(function (j) { j.t -= dt; if (j.t <= 0 && later.indexOf(j) >= 0) { later.splice(later.indexOf(j), 1); j.f(); } });
      if (crew.load) haul(dt);
      list.forEach(function (b) { b.step(dt, crew); });
      if (held) { // 持ち上げている荷物は、手の上でぷるんとゆれて落ち着く
        var q = held.q;
        q.v += (676 * (1 - q.at) - 17 * q.v) * dt; q.at += q.v * dt;
        if (held.times > 0 && (held.next -= dt) < 0) heave();
        bear();
      }
    }
    crew.advance = advance; crew.paint = paint;
    function loop(now) {
      raf = requestAnimationFrame(loop);
      odd = !odd;
      if (calm() && odd) return;
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!img || !shown) return;
      advance(dt); paint();
    }
    function wake() {
      if (raf || reduced || !seen || document.hidden || opt.manual) return;
      last = performance.now(); raf = requestAnimationFrame(loop);
    }
    function sleep() { cancelAnimationFrame(raf); raf = 0; }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; if (seen) wake(); else sleep(); }).observe(opt.watch || layer);
    }
    document.addEventListener("visibilitychange", function () { if (document.hidden) sleep(); else wake(); });
    whenReady(function () { size(height); if (reduced && shown) freeze(); paint(); wake(); });
    return crew;
  }

  window.MistBuddies = { create: create, whenReady: whenReady };
})();
