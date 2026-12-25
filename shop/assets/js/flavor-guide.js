/* ==========================================================================
   香りの地図と、2問のガイド。購入欄と同じ商品データを使う。
   質問は3体のキャラクター（buddies.js）のふきだし。選ばれた1本は、3体が地図のほうから
   とことこ運んできて、みんなで持ち上げる。
   --------------------------------------------------------------------------
   ・吸い込み口から出る煙は、どの香りでも白（mist.js の SMOKE）。香りの色をつけるのは、まわりのもやだけ
   ・名前・説明・購入ボタンは、運んでいる途中でも最初から出ていて押せる。絵のあたりを押すと、すぐに運び終わる
   ・buddies.js や mist.js を読み込まなければ、その演出なしで同じように選べる
   ・端末で「動きを減らす」を選んでいる人には、持ち上げている絵を動かさずに出す
   ========================================================================== */
(function () {
  "use strict";

  var STEAM = ["#c3cedd"];    // 白い紙の上に出る白い煙は、ごく薄い影の色で描く（3体の頭の吸い込み口から）
  var MOUTH = 0.177;          // 吸い込み口の位置（本体の中心から右へ、幅に対する割合）
  var reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function create(shop) {
    var config = shop.config;
    if (!config || !config.profiles || !config.moods) return;
    var el = shop.el, profiles = config.profiles;
    var $ = function (id) { return document.getElementById(id); };
    var byId = function (id) { return shop.flavors[shop.byId(id)]; };
    function available(id) {
      var p = profiles[id];
      return byId(id) && p && Number.isFinite(p.x) && Number.isFinite(p.y);
    }
    var moods = config.moods.filter(function (m) {
      return m.choices.length === 2 && m.choices[0] !== m.choices[1] && m.choices.every(available);
    });
    if (!moods.length) return;

    var mood = null, preview = null, pair = [], page = "guideFirst";
    var points = [], panel = $("guidePanel"), map = $("guideMap");

    function picture(src, cls) {
      var img = el("img", cls);
      img.alt = "";
      img.src = src;
      img.draggable = false;
      return img;
    }
    function fruit(f) {
      var ingredients = shop.ingsOf(f);
      return ingredients[ingredients.length - 1];
    }
    // 「|」で区切った文を、なるべくその区切りで折り返すように入れる
    function phrases(node, text) {
      node.textContent = "";
      String(text || "").split("|").forEach(function (t) { if (t) node.appendChild(el("span", "name-part", t)); });
    }
    function settleText(node) { if (window.MistPhrase) window.MistPhrase.apply(node); } // 改行の位置を先に決めてから、高さを測る
    function headerHeight() { var h = $("siteHeader"); return h ? h.offsetHeight : 0; }

    /* ---------- 3体のキャラクターと、煙・もや ----------
       位置はすべて、2つの面をまとめた枠（guideSpread）の左上から数える */
    var spread = $("guideSpread"), still = $("guideStill");
    var veil = spread.appendChild(el("canvas", "guide-haze"));   // 本体のうしろ：香りの色のもや
    var layer = spread.appendChild(el("div", "guide-crew"));     // 3体
    var canvas = spread.appendChild(el("canvas", "guide-mist")); // いちばん手前：白い煙や、足もとの土けむり
    [veil, layer, canvas].forEach(function (n) { n.setAttribute("aria-hidden", "true"); });
    var PAD = 0, LIFT = 70; // 霧の絵は、左の面（質問・結果）より左右（PAD）と上（LIFT）に広い
    var fog = window.MistFog ? window.MistFog.create(canvas, { max: 48, wind: 6, scale: 0.6 }) : null;
    var back = window.MistFog ? window.MistFog.create(veil, { max: 30, wind: 7, scale: 0.34, pace: 2, whites: [0.3, 0.55] }) : null;
    var smoke = { x: 0, y: 0, w: 4, h: 2, rate: 0, size: 40, start: 0.16, rise: 26, life: 2.6, alpha: 1, soon: 0.06, spread: 8, top: true, colors: window.MistFog && window.MistFog.SMOKE };
    var haze = { x: 0, y: 0, rate: 0, start: 0.6, rise: 6, life: 5, alpha: 0.5, spread: 20 }, floor = { x: 0, y: 0, rate: 0, start: 0.6, rise: 3, life: 4.6, alpha: 0.4, flat: 0.34, spread: 24 };
    var hue = "#b08a3e", bottle = null, crowd = null, view = null, busy = false, holding = false, changed = 0, aha = 0, away = 0;

    function burst(x, y, o, behind) { if (fog) (behind ? back : fog).burst(Object.assign({ x: x + PAD, y: y + LIFT, n: 2, size: 26, start: 0.4, alpha: 0.6, rise: 22, life: 1.1, soon: 0.08, spread: 26 }, o)); }
    var crew = window.MistBuddies ? window.MistBuddies.create(layer, {
      watch: panel,
      margin: function () { return PAD; },
      puff: function (x, y, n) { burst(x, y, { n: n, size: 26, rise: 52, start: 0.3, alpha: 0.9, colors: STEAM }); },                 // 頭の吸い込み口からも、白い煙
      cloud: function (x, y, h) { burst(x, y, { n: 5, w: h * 0.5, h: h * 0.6, size: h * 0.5, colors: ["#d9c48f", "#e9dcb8"] }); },  // 消える・現れる
      dust: function (x, y) { burst(x, y - 3, { n: 1, size: 12, rise: 9, life: 0.7, alpha: 0.75, colors: ["#c9ad6b"] }); },         // 足もと
    }) : null;
    $("guide").classList.toggle("has-crew", !!crew);

    function box(e) {
      var x = 0, y = 0;
      for (var n = e; n && n !== spread; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
      return { l: x, t: y, w: e.offsetWidth, h: e.offsetHeight, cx: x + e.offsetWidth / 2, b: y + e.offsetHeight };
    }
    function measure() { // 霧の絵の広さと、本体を置く場所
      PAD = Math.max(0, spread.offsetLeft - $("guide").offsetLeft);
      [[canvas, 340], [veil, 60]].forEach(function (c) { // 地図の側は、3体が来る所（手前の霧）と、もやのはし（うしろの霧）まで
        c[0].style.left = -PAD + "px"; c[0].style.top = -LIFT + "px";
        c[0].style.width = PAD + Math.min(spread.offsetWidth + PAD, panel.offsetWidth + c[1]) + "px"; c[0].style.height = panel.offsetHeight + LIFT + 30 + "px";
      });
      if (fog) { fog.resize(); back.resize(); }
      if (!bottle || page !== "guideResult") { view = null; return; }
      view = { still: box(still), home: box(crowd), w: bottle.offsetWidth, h: bottle.offsetHeight };
    }
    // 本体の中心を (x, y) に置く。deg は傾き、o は濃さ、q はのびちぢみ（1 = もとの形）
    function put(x, y, deg, o, q) {
      if (!view) return;
      var a = deg * Math.PI / 180, dx = view.w * MOUTH, dy = -view.h * 0.485;
      q = q || 1;
      bottle.style.opacity = o;
      bottle.style.transform = "translate3d(" + (x - view.still.l - view.w / 2).toFixed(2) + "px," + (y - view.still.t - view.h / 2 + (1 - q) * view.h / 2).toFixed(2) + "px,0) rotate(" + deg.toFixed(2) + "deg) scale(" + (2 - q).toFixed(4) + "," + q.toFixed(4) + ")";
      // 煙の出る所は、いつも吸い込み口の先
      smoke.x = x + dx * Math.cos(a) - dy * Math.sin(a) + PAD;
      smoke.y = y + dx * Math.sin(a) + dy * Math.cos(a) + LIFT;
    }
    // 吸い込み口から白い煙。うしろと足もとには、香りの色のもや（白い煙が、白く見えるように）
    function breathe(on) {
      if (!view) return;
      var S = view.still, h = view.h;
      Object.assign(smoke, on ? { w: view.w * 0.08, size: h * 0.27, rise: h * 0.19, drift: h * 0.24, rate: 9, life: 3 } : { w: view.w * 0.08, size: h * 0.17, rise: 20, drift: 0, rate: 6, life: 1.5 });
      Object.assign(haze, { x: S.cx + S.w * 0.13 + PAD, y: S.t + S.h * 0.2 + LIFT, w: S.w * 0.5, h: S.h * 0.3, size: S.h * 0.34, rate: on ? 2.4 : 0, colors: [hue] });
      Object.assign(floor, { x: S.cx + PAD, y: view.home.b + LIFT, w: S.w * 0.72, h: 8, size: S.h * 0.32, rate: on ? 1.6 : 0.4, colors: [hue] });
      if (fog) { fog.emit([smoke]); back.emit([haze, floor]); }
    }
    function hush() { if (fog) { fog.emit([]); back.emit([]); back.clear(); } } // 前の香りの色は、早めに晴らす

    // 3体に渡す荷物。立てた本体は、3体の手の上に乗る
    function load() {
      var H = view.home, far = spread.offsetWidth - view.still.cx + PAD + view.h / 2 + 16;
      return {
        x: H.cx, floor: H.b, long: view.h, thick: view.w, h: H.h, home: H, hold: true, wait: away,
        from: H.cx + Math.min(far, Math.max(H.h * 4.4, view.h * 1.7)), // 地図のほうから来る
        begin: function (x) { // 香りの色のもやの中から出てくる
          breathe(false);
          burst(x, H.b - H.h * 1.1, { n: 10, w: view.h, h: view.h * 0.7, size: view.h * 0.5, alpha: 0.75, rise: 8, life: 1.3, spread: 46, soon: 0.04, colors: [hue, "#e9dcb8", hue] });
        },
        set: put,
        land: function () { // 手の上に立った：香りの色のもやが広がって、素材が左右へ飛び出す
          busy = false; holding = true;
          still.classList.remove("is-coming");
          var S = view.still;
          burst(S.cx, H.b - H.h * 0.86 - view.h * 0.5, { n: 12, w: view.h, h: view.h * 0.8, size: view.h * 0.62, alpha: 0.6, rise: 12, life: 3, spread: 110, colors: [hue] }, true);
          burst(S.cx, H.b - 4, { n: 6, w: S.w * 0.5, h: 6, size: S.h * 0.16, rise: 9, life: 1.2, spread: 130, colors: ["#dcc892", hue] });
          breathe(true);
        },
      };
    }
    function present() { // 結果の絵を見せる
      var carry = crew && crew.ready() && !reduced, again = holding;
      measure();
      busy = holding = false;
      hush();
      if (!view) return;
      if (carry) {
        busy = true;
        still.classList.add("is-coming");
        $("guideResult").classList.toggle("is-fresh", !again); // 質問から来たときは、3体が飛び出してから文字を出す
        put(-9999, 0, 0, 0);
        if (again) crew.swap(load()); else crew.carry(load());
      } else stand();
    }
    function stand() { // 動かさずに、できあがりの形にする
      busy = false;
      still.classList.remove("is-coming");
      if (!view) return;
      if (crew && crew.ready()) { crew.hold(load()); holding = true; }
      else { still.classList.add("is-floor"); put(view.still.cx, view.home.b - view.h / 2, 0, 1); } // キャラクターの絵がないとき：床に立てる
      breathe(true);
      if (fog && reduced) { // 動かない絵：煙は、少しずつ広がりながら右上へ
        fog.still(window.MistFog.trail(smoke, view.h));
        back.still([Object.assign({}, haze, { n: 7 }), Object.assign({}, floor, { n: 4 })]);
      }
    }
    function gather(jump) { // 質問のふきだしのとなりに並んで、考える
      if (!crew || page === "guideResult") return;
      crew.home(box($(page).querySelector(".guide-cast")), "think", { now: jump });
      crew.options([].map.call($(page).querySelectorAll(".guide-choice"), function (b) { var r = box(b); return { x: r.cx, y: r.t + r.h / 2 }; }));
    }
    // 指やカーソルをのせた答えを、3体で一緒に見る
    function watch(button, i) {
      if (!crew) return;
      button.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") crew.look(i); });
      button.addEventListener("pointerdown", function () { crew.look(i); });
      button.addEventListener("focus", function () { if (button.matches(":focus-visible")) crew.look(i); });
      ["pointerleave", "pointercancel", "blur"].forEach(function (t) { button.addEventListener(t, function () { crew.look(-1); }); });
    }

    /* ---------- 質問・結果の切り替え ---------- */
    function changePage(next, heading) {
      shop.pause && shop.pause();
      var hop = page === "guideFirst" && next === "guideSecond";
      page = next;
      changed = performance.now();
      ["guideFirst", "guideSecond", "guideResult"].forEach(function (id) {
        $(id).hidden = id !== page;
      });
      $("guide").classList.toggle("is-result", page === "guideResult");
      points.forEach(function (point) {
        var id = point.getAttribute("data-flavor");
        point.setAttribute("aria-pressed", String(preview === id));
        point.classList.toggle("is-candidate", !preview && pair.indexOf(id) !== -1);
      });
      // 線の終点にもボトルと同じ百分率を使い、画面の縦横比が変わっても一致させる。
      var targets = preview ? [preview] : pair;
      [$("guideTrailA"), $("guideTrailB")].forEach(function (line, index) {
        var target = profiles[targets[index]];
        line.setAttribute("x2", (target ? target.x : 50) + "%");
        line.setAttribute("y2", (target ? target.y : 50) + "%");
      });
      $(heading).focus({ preventScroll: true });
      if (page !== "guideResult") {
        if (crew) crew.finish(true); // 運んでいる途中なら、そこで切り上げる
        busy = holding = false;
        hush();
        measure();
        gather();
        if (hop && crew) { // 答えが決まって「！」。頭の上の「！」と重ならないように、上の行はひと呼吸おいて出す
          crew.hop();
          clearTimeout(aha);
          $("guide").classList.toggle("is-aha", crew.ready() && !reduced);
          aha = setTimeout(function () { $("guide").classList.remove("is-aha"); }, 560);
        }
      }
      reveal();
    }
    // 画面内で選んだときは動かさず、縦並びの地図から選んだときだけ結果まで戻す。
    function reveal() {
      var bounds = panel.getBoundingClientRect();
      away = bounds.top < headerHeight() - 4 && bounds.bottom < window.innerHeight * 0.8 ? 0.35 : 0; // 画面の外から戻るときは、着くころに演出を始める
      if (bounds.top < headerHeight() - 4 || bounds.bottom > window.innerHeight) {
        panel.scrollIntoView({ block: "start" });
      }
    }
    function reset() {
      mood = preview = null;
      pair = [];
      changePage("guideFirst", "guideQ1");
    }
    function askSecond(m) {
      mood = m;
      pair = m.choices;
      preview = null;
      $("guideAnswer").textContent = m.title;
      var list = $("guideOptions");
      list.textContent = "";
      pair.forEach(function (id, i) {
        var f = byId(id), option = el("button", "guide-choice guide-option");
        option.type = "button";
        option.style.setProperty("--tone", f.color);
        var ingredient = fruit(f);
        if (ingredient) option.appendChild(picture(ingredient.thumb || ingredient.image, "guide-fruit"));
        var text = el("span");
        text.appendChild(el("strong", null, profiles[id].accent));
        var name = el("small");
        shop.setName(name, f);
        text.appendChild(name);
        option.appendChild(text);
        option.addEventListener("click", function () { showResult(id); });
        watch(option, i);
        list.appendChild(option);
      });
      changePage("guideSecond", "guideQ2");
    }
    function fillResult(id) {
      var f = byId(id);
      $("guideCaption").textContent = mood ? "今の気分におすすめの香り" : "地図で選んだ香り";
      shop.setName($("guideName"), f);
      $("guideEnglish").textContent = f.nameEn || "";
      $("guideReason").textContent = profiles[id].note || f.description;
      var other = byId(pair.find(function (key) { return key !== id; }));
      $("guideOther").hidden = !other;
      if (other) {
        shop.setName($("guideOtherName"), other);
        $("guideOtherImage").src = other.productImage;
      }
      $("guideEdit").hidden = !mood;
      $("guideMapBack").hidden = !!mood;
      $("guideSaid").textContent = "";
    }
    function showResult(id) {
      if (!available(id)) return;
      if (id === preview && page === "guideResult") { reveal(); return; } // いま見ている香りを、もう一度押したとき（運びなおさず、結果まで戻すだけ）
      if (page === "guideSecond" && performance.now() - changed < 300) return; // すばやい2度押しで、次の質問まで答えてしまわないように
      var f = byId(id);
      if (crew) crew.finish(true);
      if (bottle && holding && fog && view && !reduced) { // 持ちかえる前の本体は、もやになって消える
        burst(view.still.cx, view.home.b - view.home.h * 0.86 - view.h / 2, { n: 6, w: view.w * 0.7, h: view.h * 0.7, size: view.h * 0.4, start: 0.5, alpha: 0.6, rise: 26, life: 1.3, soon: 0.06, spread: 60, colors: [hue] }, true);
      }
      preview = id;
      hue = f.color;
      panel.style.setProperty("--flavor", f.color);
      fillResult(id);
      still.textContent = "";
      still.classList.remove("is-floor");
      shop.ingsOf(f).forEach(function (ingredient) {
        still.appendChild(picture(ingredient.thumb || ingredient.image, "guide-ingredient"));
      });
      crowd = still.appendChild(el("span", "guide-crowd")); // 3体の立つ場所
      bottle = still.appendChild(picture(f.productImage, "guide-bottle"));
      changePage("guideResult", "guideName");
      present();
    }

    moods.forEach(function (m, i) {
      var button = el("button", "guide-choice");
      button.type = "button";
      var art = el("span", "guide-pair");
      m.choices.forEach(function (id) {
        var ingredient = fruit(byId(id));
        if (ingredient) art.appendChild(picture(ingredient.thumb || ingredient.image));
      });
      button.appendChild(art);
      button.appendChild(el("strong", null, m.title));
      button.addEventListener("click", function () { askSecond(m); });
      watch(button, i);
      $("guideMoods").appendChild(button);
    });

    // 地図の読み上げ順は上から下へ。地図からは質問を飛ばして全商品を見られる。
    Object.keys(profiles).filter(available).sort(function (a, b) {
      return profiles[a].y - profiles[b].y;
    }).forEach(function (id) {
      var f = byId(id), p = profiles[id], ing = fruit(f);
      var point = el("button", "guide-point");
      point.type = "button";
      point.style.left = p.x + "%";
      point.style.top = p.y + "%";
      point.style.setProperty("--tone", f.color);
      point.setAttribute("data-flavor", id);
      point.setAttribute("aria-pressed", "false");
      point.setAttribute("aria-label", f.name + "、" + p.accent);
      point.title = f.name;
      point.appendChild(picture(f.productImage));
      point.appendChild(el("span", null, ing ? ing.name : f.name));
      point.addEventListener("click", function () {
        // 地図から直接見た場合も、同じ気分に対応するもう一つの候補と比較できる。
        if (pair.indexOf(id) < 0) {
          mood = null;
          var match = moods.find(function (m) { return m.choices.indexOf(id) >= 0; });
          pair = match ? match.choices : [id];
        }
        showResult(id);
      });
      map.appendChild(point);
      points.push(point);
    });

    $("guideBack").addEventListener("click", reset);
    $("guideReset").addEventListener("click", reset);
    $("guideEdit").addEventListener("click", function () { if (mood) askSecond(mood); });
    $("guideOther").addEventListener("click", function () {
      showResult(pair.find(function (id) { return id !== preview; }));
    });
    $("guidePick").addEventListener("click", function () {
      var index = shop.byId(preview), said = index >= 0 ? shop.select(index) : "";
      if (said) phrases($("guideSaid"), said);
    });
    // 文が増えるなどして絵の場所がずれたら、3体と本体もいっしょに動かす
    function follow() {
      if (page !== "guideResult" || !view) return;
      var now = box(still);
      if (now.l === view.still.l && now.t === view.still.t && now.w === view.still.w && now.h === view.still.h) return;
      if (busy) crew.finish();
      measure(); stand();
    }
    if ("ResizeObserver" in window) new ResizeObserver(follow).observe($("guideResult"));
    // 運んでいる途中に絵のあたりを押すと、すぐに運び終わる（答えを押したときの同じ1回は数えない）
    panel.addEventListener("click", function (e) {
      if (busy && performance.now() - changed > 300 && !(e.target.closest && e.target.closest("button, a"))) crew.finish();
    });

    phrases($("guideImage"), config.imageNote);
    if ($("navGuide")) $("navGuide").hidden = false;
    $("guide").hidden = false;
    if ($("scrollHint") && $("scrollHint").tagName === "A") {
      $("scrollHint").href = "#guide";
      $("scrollHint").setAttribute("aria-label", "香り選びへ");
    }

    /* ---------- 広さに合わせる ---------- */
    // 説明の行数が香りごとに違っても、ボタンの場所や地図が上下に動かないように、いちばん高いものにそろえる
    function level() {
      var reason = $("guideReason"), keep = reason.textContent, result = $("guideResult"), most = 0;
      var off = result.hidden;
      result.hidden = false;
      reason.style.minHeight = "";
      Object.keys(profiles).filter(available).forEach(function (id) {
        reason.textContent = profiles[id].note || byId(id).description;
        settleText(reason);
        most = Math.max(most, reason.offsetHeight);
      });
      reason.textContent = keep;
      reason.style.minHeight = most + "px";
      result.hidden = off;
    }
    var width = 0;
    function fit(jump) {
      if (crew && busy) crew.finish(); // 運んでいる途中なら、すぐに運び終える
      level();
      measure();
      if (page === "guideResult") stand(); else gather(jump);
    }
    pair = moods[0].choices; fillResult(pair[0]); pair = []; // 高さを測るため、仮の中身を入れておく
    width = spread.offsetWidth;
    fit();
    if (fog) { fog.run(); back.run(); }
    window.addEventListener("resize", function () {
      if (spread.offsetWidth !== width) { width = spread.offsetWidth; fit(true); } // 高さだけの変化（スマホのアドレスバーなど）では何もしない
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!busy) fit(); });
    if (crew) window.MistBuddies.whenReady(function () { if (page === "guideResult" && !holding && !busy) stand(); });

    return {
      visibleChoice: function () {
        if (!preview) return -1;
        var rect = $("guideName").getBoundingClientRect();
        return rect.top >= headerHeight() && rect.bottom <= window.innerHeight
          ? shop.byId(preview) : -1;
      },
    };
  }

  window.MistGuide = { create: create };
})();
