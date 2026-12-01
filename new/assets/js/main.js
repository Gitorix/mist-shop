/* ==========================================================================
   ページ全体の組み立て
   config/site.config.js の内容を読み込んで、各セクションに流し込みます。
   内容の変更は基本的に site.config.js だけで完結します。
   ========================================================================== */
(function () {
  "use strict";

  var C = window.MIST_CONFIG;
  if (!C) { console.error("config/site.config.js が読み込めていません"); return; }
  var flavors = C.flavors || [];
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // フレーバーの ingredients（キー名の配列）を、素材の情報に変換する
  var LIB = C.ingredients || {};
  function ingsOf(flavor) {
    return (flavor.ingredients || []).map(function (key) {
      if (!LIB[key]) console.warn("site.config.js: 素材 \"" + key + "\" が ingredients に登録されていません");
      return LIB[key];
    }).filter(Boolean);
  }
  // 「高麗人参 ＋ ウォーターメロン」のような素材の並びを作る
  function recipe(ul, flavor) {
    ul.textContent = "";
    ingsOf(flavor).forEach(function (i, n) {
      // 「＋」は次の素材とひとまとまりにして、折り返しても行末に取り残されないようにする
      var li = el("li", "recipe-unit");
      if (n) li.appendChild(el("span", "recipe-plus", "＋"));
      var pill = el("span", "recipe-item");
      var img = el("img"); img.src = i.image; img.alt = ""; img.loading = "lazy";
      pill.appendChild(img);
      pill.appendChild(el("span", null, i.name));
      if (i.note) pill.title = i.note;
      li.appendChild(pill);
      ul.appendChild(li);
    });
  }
  // フレーバー名を入れる。狭い画面で折り返すときは、素材名の切れ目
  // （例: 高麗人参｜ウォーターメロン）で改行されるようにする
  function setName(node, flavor) {
    node.textContent = "";
    var name = flavor.name, cut = -1;
    ingsOf(flavor).forEach(function (i) {
      var at = name.lastIndexOf(i.name);
      if (at > 0 && at > cut) cut = at;
    });
    var parts = cut > 0 ? [name.slice(0, cut), name.slice(cut)] : [name];
    parts.forEach(function (t) { node.appendChild(el("span", "name-part", t)); });
  }
  function priceText(f) {
    if (!f.price) return "";
    return (C.purchase.currency || "¥") + Number(f.price).toLocaleString("ja-JP") + (C.purchase.taxLabel || "");
  }
  function byId(id) {
    for (var i = 0; i < flavors.length; i++) if (flavors[i].id === id) return i;
    return -1;
  }

  /* ---------- ブランド・共通 ---------- */
  document.title = C.brand.name + (C.brand.series ? " | " + C.brand.series : "");
  var meta = document.querySelector('meta[name="description"]');
  if (meta) meta.content = C.brand.lead || "";

  var brand = $("brandLink");
  if (C.brand.logo) {
    var logo = el("img", "brand-logo");
    logo.src = C.brand.logo; logo.alt = C.brand.name;
    brand.appendChild(logo);
  } else {
    brand.appendChild(el("span", "brand-name", C.brand.name));
    if (C.brand.sub) brand.appendChild(el("span", "brand-sub", C.brand.sub));
  }
  $("heroSeries").textContent = C.brand.series || "";
  if (C.brand.taglineImage) {
    // キャッチコピーを画像で表示（文字は alt に入れて、検索・読み上げに残す）
    var tl = el("img", "hero-tagline-img");
    tl.src = C.brand.taglineImage;
    tl.alt = (C.brand.tagline || "").replace(/\n/g, " ");
    $("heroTagline").appendChild(tl);
    $("heroTagline").classList.add("is-image");
  } else {
    $("heroTagline").textContent = C.brand.tagline || "";
  }
  $("heroLead").textContent = C.brand.lead || "";
  $("heroEyebrow").textContent = C.hero.eyebrow || "";
  $("heroCta").textContent = C.hero.ctaLabel || "購入する";
  $("heroReplay").textContent = C.hero.replayLabel || "もう一度見る";
  $("scrollHint").textContent = C.hero.scrollHint || "";
  $("copyright").textContent = C.brand.copyright || "";

  /* ---------- コンセプト ---------- */
  $("conceptTitle").textContent = C.concept.title || "";
  $("conceptBody").textContent = C.concept.body || "";
  (C.concept.points || []).forEach(function (p) {
    var li = el("li", "point");
    li.appendChild(el("p", "point-title", p.title));
    li.appendChild(el("p", "point-text", p.text));
    $("conceptPoints").appendChild(li);
  });
  $("conceptFootnote").textContent = C.concept.footnote || "";

  /* ---------- 素材紹介 ---------- */
  var B = C.botanicals || {};
  $("botanicalsTitle").textContent = B.title || "";
  $("botanicalsLead").textContent = B.lead || "";
  [["kampo", B.kampoLabel || "漢方素材"], ["flavor", B.flavorLabel || "フレーバー素材"]].forEach(function (grp) {
    var keys = Object.keys(LIB).filter(function (k) { return (LIB[k].kind || "kampo") === grp[0]; });
    if (!keys.length) return;
    var box = el("div", "botanical-group");
    box.appendChild(el("h3", "botanical-label", grp[1]));
    var ul = el("ul", "botanical-list");
    keys.forEach(function (k) {
      var i = LIB[k];
      var li = el("li", "botanical");
      var fig = el("div", "botanical-fig");
      var img = el("img"); img.src = i.image; img.alt = i.name; img.loading = "lazy";
      fig.appendChild(img);
      li.appendChild(fig);
      li.appendChild(el("p", "botanical-name", i.name));
      li.appendChild(el("p", "botanical-en", i.nameEn || ""));
      if (i.note) li.appendChild(el("p", "botanical-note", i.note));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    $("botanicalGroups").appendChild(box);
  });

  /* ---------- フッター ---------- */
  (C.footerLinks || []).forEach(function (l) {
    var li = el("li");
    var a = el("a", null, l.label);
    a.href = l.url || "#";
    li.appendChild(a);
    $("footerLinks").appendChild(li);
  });

  /* ---------- 購入セクション ---------- */
  var P = C.purchase;
  var selected = 0;
  $("purchaseTitle").textContent = P.title || "";
  $("purchaseLead").textContent = P.lead || "";
  (P.notes || []).forEach(function (n) { $("purchaseNotes").appendChild(el("li", null, n)); });

  if (P.enableQuantity) {
    $("qtyWrap").hidden = false;
    for (var q = 1; q <= (P.maxQuantity || 10); q++) {
      var o = el("option", null, String(q)); o.value = String(q);
      $("qtySelect").appendChild(o);
    }
    $("qtySelect").addEventListener("change", updateBuyLink);
  }

  flavors.forEach(function (f, i) {
    var b = el("button", "swatch");
    b.type = "button";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", f.name);
    b.title = f.name;
    b.style.setProperty("--c", f.color);
    b.addEventListener("click", function () { selectFlavor(i); });
    $("purchaseSwatches").appendChild(b);
  });

  function updateBuyLink() {
    var f = flavors[selected];
    var btn = $("buyButton");
    if (!f || !f.buyUrl || f.buyUrl === "#") {
      btn.textContent = P.comingSoonLabel || "販売準備中";
      btn.removeAttribute("href");
      btn.setAttribute("aria-disabled", "true");
      btn.classList.add("is-disabled");
      return;
    }
    var url = f.buyUrl;
    if (P.enableQuantity) url += (url.indexOf("?") < 0 ? "?" : "&") + "qty=" + encodeURIComponent($("qtySelect").value);
    btn.textContent = P.buttonLabel || "購入ページへ進む";
    btn.href = url;
    btn.removeAttribute("aria-disabled");
    btn.classList.remove("is-disabled");
    if (P.openInNewTab) { btn.target = "_blank"; btn.rel = "noopener"; } else { btn.removeAttribute("target"); }
  }

  function selectFlavor(i, fromRoulette) {
    var f = flavors[i];
    if (!f) return;
    selected = i;
    // ルーレットも同じフレーバーをてっぺんへ回す
    if (!fromRoulette && roulette) roulette.select(i, true);
    $("purchase").style.setProperty("--flavor", f.color);
    $("purchaseImage").src = f.productImage || "";
    $("purchaseImage").alt = f.name;
    setName($("purchaseName"), f);
    $("purchaseEn").textContent = f.nameEn || "";
    $("purchaseDesc").textContent = f.description || "";
    $("purchasePrice").textContent = priceText(f);
    recipe($("purchaseRecipe"), f);
    var pi = $("purchaseIngs");
    pi.textContent = "";
    ingsOf(f).forEach(function (ing, n) {
      var im = el("img", "purchase-ing purchase-ing-" + n);
      im.src = ing.image; im.alt = "";
      pi.appendChild(im);
    });
    var sw = $("purchaseSwatches").children;
    for (var k = 0; k < sw.length; k++) {
      sw[k].setAttribute("aria-checked", k === i ? "true" : "false");
    }
    updateBuyLink();
  }

  function goPurchase(i) {
    selectFlavor(i);
    $("purchase").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- フレーバー一覧（楕円のルーレット） ---------- */
  var L = C.lineup || {};
  $("lineupTitle").textContent = L.title || "フレーバー";
  $("lineupLead").textContent = L.lead || "";
  $("rouletteBuy").textContent = L.buyLabel || "購入へ";
  $("rouletteSee").textContent = L.seeLabel || "変身を見る";

  var wheelItems = flavors.map(function (f) {
    var b = el("button", "roulette-item");
    b.type = "button";
    b.setAttribute("aria-label", f.name);
    b.title = f.name;
    b.style.setProperty("--flavor", f.color);
    var img = el("img");
    img.src = f.productImage || ""; img.alt = ""; img.draggable = false;
    b.appendChild(img);
    var label = el("span", "roulette-label"); // 名前は常に表示
    setName(label, f);
    b.appendChild(label);
    $("rouletteWheel").appendChild(b);
    return b;
  });

  // てっぺんに来たフレーバーの情報を中央に出す
  function showInRoulette(i) {
    var f = flavors[i];
    $("roulette").style.setProperty("--flavor", f.color);
    $("rouletteBadge").hidden = !f.isNew;
    setName($("rouletteName"), f);
    $("rouletteEn").textContent = f.nameEn || "";
    $("rouletteDesc").textContent = f.description || "";
    $("roulettePrice").textContent = priceText(f);
    recipe($("rouletteRecipe"), f);
  }

  var roulette = window.MistRoulette.create({
    wheel: $("rouletteWheel"),
    orbit: $("rouletteOrbit"),
    items: wheelItems,
    options: L,
    onChange: function (i, byUser) {
      showInRoulette(i);
      // 利用者が選んだときだけ、購入欄の選択もそろえる（自動回転では変えない）
      if (byUser && i !== selected) selectFlavor(i, true);
    },
  });
  $("roulettePrev").addEventListener("click", function () { roulette.prev(); });
  $("rouletteNext").addEventListener("click", function () { roulette.next(); });
  $("rouletteBuy").addEventListener("click", function () { goPurchase(roulette.index()); });
  $("rouletteSee").addEventListener("click", function () {
    var i = roulette.index();
    stopAutoplay();
    $("hero").scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { playHero(i); }, 450);
  });

  /* ---------- ヒーロー ---------- */
  var hero = window.MistHero.create({
    stage: $("heroStage"),
    product: $("stageProduct"),
    ring: $("stageRing"),
    canvas: $("stageFx"),
    options: C.hero,
  });
  var current = Math.max(0, byId(C.hero.featuredFlavorId));
  var autoplay = !!C.hero.autoplay && !hero.isReduced && flavors.length > 1;
  var timer = 0;
  var heroVisible = true;

  flavors.forEach(function (f, i) {
    var d = el("button", "dot");
    d.type = "button";
    d.setAttribute("role", "tab");
    d.setAttribute("aria-label", f.name);
    d.title = f.name;
    d.style.setProperty("--c", f.color);
    d.addEventListener("click", function () { stopAutoplay(); playHero(i); });
    $("heroDots").appendChild(d);
  });

  function stopAutoplay() { autoplay = false; clearTimeout(timer); }

  function playHero(i) {
    clearTimeout(timer);
    current = (i + flavors.length) % flavors.length;
    var f = flavors[current];
    var panel = $("heroPanel");
    // フレーバー名は演出の途中も消さず、切り替わった時点ですぐ表示する
    setName($("heroFlavorName"), f);
    $("heroFlavorEn").textContent = f.nameEn || "";
    recipe($("heroRecipe"), f);
    panel.classList.add("is-shown");
    $("hero").style.setProperty("--flavor", f.color);
    var dots = $("heroDots").children;
    for (var k = 0; k < dots.length; k++) dots[k].setAttribute("aria-selected", k === current ? "true" : "false");

    hero.play({ color: f.color, productImage: f.productImage, ingredients: ingsOf(f) }, function () {
      // 電子シーシャが完成したら、少し待って次のフレーバーへ
      if (autoplay) {
        timer = setTimeout(function () {
          if (autoplay && heroVisible && !document.hidden) playHero(current + 1);
        }, (C.hero.holdSeconds || 4.5) * 1000);
      }
    });
  }

  $("heroCta").addEventListener("click", function (e) {
    e.preventDefault();
    stopAutoplay();
    goPurchase(current);
  });
  $("heroReplay").addEventListener("click", function () { stopAutoplay(); playHero(current); });

  // 画面外・別タブのときは止めて負荷を下げる
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      heroVisible = es[0].isIntersecting;
      if (heroVisible) {
        hero.resume();
        if (autoplay && $("heroPanel").classList.contains("is-shown")) {
          clearTimeout(timer);
          timer = setTimeout(function () { if (autoplay && heroVisible) playHero(current + 1); }, 1500);
        }
      } else { hero.pause(); clearTimeout(timer); }
    }, { threshold: 0.15 }).observe($("hero"));
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) hero.pause(); else if (heroVisible) hero.resume();
  });

  var header = $("siteHeader");
  window.addEventListener("scroll", function () {
    header.classList.toggle("is-scrolled", window.scrollY > 20);
  }, { passive: true });

  /* ---------- 年齢確認 → 開始 ---------- */
  function start() {
    showInRoulette(current);
    roulette.select(current, false);
    selectFlavor(current, true);
    playHero(current); // 画像の読み込みはアニメーション側で待ちます
  }

  var G = C.ageGate || {};
  var passed = false;
  try { passed = sessionStorage.getItem("mist-age-ok") === "1"; } catch (e) {}
  if (!flavors.length) return;
  if (G.enabled && !passed) {
    var gate = $("ageGate");
    $("ageBrand").textContent = C.brand.name;
    $("ageMessage").textContent = G.message || "";
    $("ageYes").textContent = G.yesLabel || "はい";
    $("ageNo").textContent = G.noLabel || "いいえ";
    gate.hidden = false;
    document.body.classList.add("is-locked");
    $("ageYes").addEventListener("click", function () {
      try { sessionStorage.setItem("mist-age-ok", "1"); } catch (e) {}
      gate.hidden = true;
      document.body.classList.remove("is-locked");
      start();
    });
    $("ageNo").addEventListener("click", function () {
      if (G.noRedirectUrl) location.href = G.noRedirectUrl;
    });
    $("ageYes").focus();
  } else {
    start();
  }
})();
