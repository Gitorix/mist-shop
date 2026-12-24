/* ==========================================================================
   支払いページ（checkout.html）の動き
   1. ウォレットを接続 → 2. お届け先 → 3. お支払い（ウォレットで承認）→ 完了
   ・設定は config/payment.config.js（支払い）と config/site.config.js（商品・共通）
   ・ウォレットとのやりとりは wallet.js、デモの注文置き場は store.js
   ========================================================================== */
(function () {
  "use strict";

  var SC = window.MIST_CONFIG || {};
  var C = window.MIST_PAY_CONFIG;
  if (!C) { console.error("config/payment.config.js が読み込めていません"); return; }
  var T = C.text || {};
  var DEMO = C.mode !== "live";
  var W = window.Wallet;
  var $ = function (id) { return document.getElementById(id); };
  var EMBEDDED = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();
  var MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  var SHOP = (SC.brand && SC.brand.name) || "MIST MINER";
  var MAX_QTY = C.maxQuantity || 10;
  var params = new URLSearchParams(location.search);

  var state = {
    item: null, qty: 1, step: 1,
    provider: null, walletName: "", walletIcon: "", isDemoWallet: false,
    address: "", chainId: "", bal: null,
    customer: null, order: null, paying: false, done: false,
  };

  /* ---------- 小さな道具 ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function usdt(cents) { return (cents / 100).toFixed(2) + " USDT"; }
  function short(a) { return a ? a.slice(0, 6) + "…" + a.slice(-4) : ""; }
  // 最小単位 → 小数 places 桁の文字（切り捨て）
  function units(v, decimals, places) {
    var d = BigInt(decimals), p = BigInt(places);
    var n = (v / (10n ** (d - p))).toString().padStart(places + 1, "0");
    return n.slice(0, -places) + "." + n.slice(-places);
  }
  function userError(msg) { var e = new Error(msg); e.user = true; return e; }
  function showErr(id, msg) { $(id).textContent = msg || ""; $(id).hidden = !msg; }
  function flavorById(id) {
    var list = SC.flavors || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function unitCents(id) {
    var p = C.prices || {};
    return Math.round(Number(p[id] != null ? p[id] : (p["default"] || 0)) * 100);
  }
  function shippingCents() { return Math.round(Number(C.shippingFee || 0) * 100); }
  function subtotalCents() { return unitCents(state.item.id) * state.qty; }
  function totalCents() { return subtotalCents() + shippingCents(); }
  function netLabel() { return C.chain.name + "（" + C.chain.standard + "）"; }
  // フレーバー名。狭いときは素材名の切れ目（例: 羅漢果｜グリーンティー）で改行する（商品ページと同じ）
  function nameEl(tag, cls, f) {
    var node = el(tag, cls), name = f.name, cut = -1, lib = SC.ingredients || {};
    (f.ingredients || []).forEach(function (k) {
      var at = lib[k] ? name.lastIndexOf(lib[k].name) : -1;
      if (at > 0 && at > cut) cut = at;
    });
    (cut > 0 ? [name.slice(0, cut), name.slice(cut)] : [name]).forEach(function (t) { node.appendChild(el("span", "name-part", t)); });
    return node;
  }
  // 画面の下に短いお知らせを出す。action（{ label, fn }）を渡すと「元に戻す」などのボタンも付く
  var toastTimer = 0;
  function toast(msg, action) {
    var t = $("toast"), b = $("toastBtn");
    $("toastText").textContent = msg;
    b.hidden = !action;
    b.textContent = action ? action.label : "";
    b.onclick = action ? function () { hideToast(); action.fn(); } : null;
    t.classList.toggle("has-action", !!action);
    t.classList.add("is-shown");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, action ? 6000 : 2600);
  }
  function hideToast() {
    clearTimeout(toastTimer);
    $("toast").classList.remove("is-shown", "has-action");
    $("toastBtn").onclick = null;
  }

  /* ---------- 共通部分（ヘッダー・フッター・注意書き） ---------- */
  var brand = $("brandLink");
  brand.appendChild(el("span", "brand-name", SHOP));
  if (SC.brand && SC.brand.sub) brand.appendChild(el("span", "brand-sub", SC.brand.sub));
  $("pageTitle").textContent = T.pageTitle || "USDTでお支払い";
  document.title = (T.pageTitle || "USDTでお支払い") + " | " + SHOP;
  $("copyright").textContent = (SC.brand && SC.brand.copyright) || "";
  var links = (SC.footerLinks || []).slice();
  if (DEMO) links.push({ label: "管理画面（デモ）", url: "admin.html" });
  links.forEach(function (l) {
    var li = el("li"), a = el("a", null, l.label);
    a.href = l.url || "#";
    li.appendChild(a);
    $("footerLinks").appendChild(li);
  });
  (T.notes || []).forEach(function (n) { $("coNotes").appendChild(el("li", null, n)); });
  $("sumNet").textContent = netLabel() + "の USDT でお支払い";
  if (DEMO) {
    // （）の中の補足は、スマホでは出さない（1行におさめて、手続きの場所を広くとる）
    (T.demoBanner || "デモサイトです。お金は動きません。").split(/(（[^）]*）)/).forEach(function (t) {
      if (t) $("demoBannerText").appendChild(el("span", t.charAt(0) === "（" ? "banner-more" : null, t));
    });
    $("demoBanner").hidden = false;
  }

  /* ---------- ご注文内容 ---------- */
  // スマホでは1行にたたんでおき、ウォレットの接続がはじめの画面に見えるようにする
  if (window.matchMedia && window.matchMedia("(max-width: 860px)").matches) $("sumDetails").removeAttribute("open");
  function canEditQty() { return !state.done && !state.paying && state.step < 3; }
  function renderSummary() {
    var f = state.item, o = state.order;
    var ul = $("sumItems");
    ul.textContent = "";
    var li = el("li", "sum-item");
    li.style.setProperty("--flavor", f.color);
    var fig = el("div", "sum-fig");
    if (f.productImage) { var im = el("img"); im.src = f.productImage; im.alt = ""; fig.appendChild(im); }
    li.appendChild(fig);
    var info = el("div", "sum-info");
    info.appendChild(nameEl("p", "sum-name", f));
    info.appendChild(el("p", "sum-unit", usdt(unitCents(f.id)) + " × " + state.qty));
    if (canEditQty()) {
      var box = el("div", "sum-qty");
      var minus = el("button", "qty-btn", "−"), plus = el("button", "qty-btn", "＋");
      minus.type = plus.type = "button";
      minus.setAttribute("aria-label", "1つ減らす");
      plus.setAttribute("aria-label", "1つ増やす");
      minus.disabled = state.qty <= 1;
      plus.disabled = state.qty >= MAX_QTY;
      minus.addEventListener("click", function () { setQty(state.qty - 1); });
      plus.addEventListener("click", function () { setQty(state.qty + 1); });
      box.appendChild(minus);
      box.appendChild(el("span", "qty-num", String(state.qty)));
      box.appendChild(plus);
      info.appendChild(box);
    }
    li.appendChild(info);
    li.appendChild(el("p", "sum-line", usdt(subtotalCents())));
    ul.appendChild(li);
    if (!$("sumMiniFig").firstChild && f.productImage) { var mi = el("img"); mi.src = f.productImage; mi.alt = ""; $("sumMiniFig").appendChild(mi); }
    // 狭いときは「高麗人参｜ウォーターメロン ×1」で折り返す（×1 だけが次の行に残らないように）
    var mini = nameEl("span", null, f);
    mini.lastChild.textContent += "\u00a0×" + state.qty;
    $("sumMiniName").textContent = "";
    $("sumMiniName").appendChild(mini);
    $("sumSubtotal").textContent = usdt(subtotalCents());
    $("sumShipping").textContent = shippingCents() ? usdt(shippingCents()) : "無料";
    // 注文を作ったあとは、ショップ（Apps Script）が決めた請求額を表示する
    var total = o && (state.step === 3 || state.done) ? o.amountCents : totalCents();
    $("sumTotal").textContent = usdt(total);
    $("sumTotalMini").textContent = usdt(total);
  }
  function setQty(n) {
    state.qty = Math.max(1, Math.min(MAX_QTY, n));
    renderSummary();
    if (state.step === 1) refreshWallet(); // 残高が足りるかを見直す
    if (!$("noWallet").hidden) renderNoWallet(); // 「アプリで開く」のリンクにも数量を引き継ぐ
  }

  /* ---------- ステップの切り替え ---------- */
  function goto(n, noScroll) {
    state.step = n;
    [1, 2, 3].forEach(function (k) {
      $("step" + k).dataset.state = k < n ? "done" : k === n ? "active" : "todo";
    });
    renderSummary();
    if (!noScroll && n > 1) setTimeout(function () { $("step" + n).scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-goto]"), function (b) {
    b.addEventListener("click", function () {
      if (state.paying) return;
      var n = Number(b.getAttribute("data-goto"));
      goto(n);
      if (n === 1) enterWallet();
    });
  });

  /* ---------- 1. ウォレット ---------- */
  (function () {
    var N = T.needs || {};
    if (!N.items || !N.items.length) return;
    $("needsTitle").textContent = N.title || "用意するもの";
    N.items.forEach(function (n) {
      var li = el("li", "need"), ic = el("span", "need-icon");
      ic.setAttribute("data-icon", n.icon || "");
      ic.setAttribute("aria-hidden", "true");
      li.appendChild(ic);
      li.appendChild(el("b", "need-title", n.title));
      li.appendChild(el("span", "need-text", n.text || ""));
      $("needsList").appendChild(li);
    });
    $("needs").hidden = false;
  })();
  function iconHtml(icon, name) {
    return icon
      ? '<img class="wicon" src="' + esc(icon) + '" alt="">'
      : '<span class="wicon letter" aria-hidden="true">' + esc(String(name || "W").charAt(0)) + "</span>";
  }
  function enterWallet() {
    showErr("err1", "");
    if (state.address) {
      $("walletPick").hidden = true;
      $("walletOn").hidden = false;
      refreshWallet();
      return;
    }
    $("walletPick").hidden = false;
    $("walletOn").hidden = true;
    $("walletSearching").hidden = false;
    $("walletList").innerHTML = "";
    $("noWallet").hidden = true;
    $("walletTip").hidden = true;
    $("demoWalletBtn").hidden = !DEMO;
    $("demoTry").hidden = !DEMO;
    W.discover().then(function (list) {
      $("walletSearching").hidden = true;
      $("walletList").innerHTML = list.map(function (w, i) {
        return '<button type="button" class="wallet-btn" data-i="' + i + '">' + iconHtml(w.icon, w.name) +
          '<span class="wn">' + esc(w.name) + '</span><span class="go">接続する</span></button>';
      }).join("");
      Array.prototype.forEach.call($("walletList").children, function (b) {
        b.onclick = function () { useWallet(list[Number(b.getAttribute("data-i"))], b); };
      });
      $("walletTip").hidden = !list.length; // 押す前に、何が起こるかを知らせておく
      if (!list.length) renderNoWallet();
    });
  }
  function renderNoWallet() {
    var text, html = "";
    if (MOBILE) {
      text = "お使いのウォレットのアプリを選んでください。アプリの中でこのページがもう一度開き、そこで接続できます。";
      if (EMBEDDED) {
        text += "（アプリで開くボタンは、公開したサイトで表示されます）";
      } else {
        // 引き継ぐのは商品と数量だけ（お名前・住所はアプリで開いたあとに入力してもらう）
        var url = location.origin + location.pathname + "?item=" + encodeURIComponent(state.item.id) + "&qty=" + state.qty;
        html = W.appLinks(url).map(function (a) {
          return '<a class="wallet-btn" href="' + esc(a.href) + '" rel="noopener">' + iconHtml("", a.name) +
            '<span class="wn">' + esc(a.name) + '</span><span class="go">アプリで開く</span></a>';
        }).join("");
      }
    } else {
      text = "このブラウザにウォレットが見つかりませんでした。MetaMask などのウォレットの拡張機能を入れると接続できます。";
      html = '<a class="wallet-btn" href="https://metamask.io/download/" target="_blank" rel="noopener">' + iconHtml("", "MetaMask") +
        '<span class="wn">MetaMask を入れる</span><span class="go">公式サイト</span></a>';
    }
    $("noWalletText").textContent = text;
    $("appLinks").innerHTML = html;
    $("noWallet").hidden = false;
  }

  var listeners = null;
  function listen(provider) {
    if (listeners && state.provider && state.provider.removeListener) {
      state.provider.removeListener("accountsChanged", listeners.acc);
      state.provider.removeListener("chainChanged", listeners.chain);
    }
    listeners = {
      acc: function (accs) {
        if (!accs || !accs.length) { disconnect(); return; }
        var next = String(accs[0]).toLowerCase();
        if (next === state.address) return;
        state.address = next;
        toast("ウォレットのアカウントが切り替わりました");
        refreshWallet();
        if (state.step === 3 && state.order) renderReview();
      },
      chain: function (id) { state.chainId = String(id).toLowerCase(); refreshWallet(); },
    };
    if (provider.on) {
      provider.on("accountsChanged", listeners.acc);
      provider.on("chainChanged", listeners.chain);
    }
  }

  function useWallet(w, btn) {
    showErr("err1", "");
    if (btn) btn.classList.add("busy");
    W.connect(w.provider).then(function (addr) {
      listen(w.provider);
      state.provider = w.provider;
      state.walletName = w.name;
      state.walletIcon = w.icon || "";
      state.isDemoWallet = !!w.provider.isDemo;
      state.address = addr;
      return W.chainId(w.provider);
    }).then(function (id) {
      state.chainId = id;
      if (id !== C.chain.chainId) {
        // つないだら、まず BNB Smart Chain への切り替えをお願いする（断られたら切り替えボタンを出す）
        return W.ensureChain(state.provider).then(function (id2) { state.chainId = id2; }, function () {});
      }
    }).then(function () {
      $("walletPick").hidden = true;
      $("walletOn").hidden = false;
      refreshWallet();
    }).catch(function (err) {
      showErr("err1", W.explain(err));
    }).then(function () { if (btn) btn.classList.remove("busy"); });
  }
  // ウォレットに USDT や BNB を入れてこのページに戻ってきたら、残高を見直す
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && state.address && state.step === 1 && !state.isDemoWallet) refreshWallet();
  });
  function useDemoWallet() {
    useWallet({ name: C.demoWallet.name, icon: "", provider: W.demoProvider() }, $("demoWalletBtn"));
  }
  function disconnect() {
    state.provider = null; state.address = ""; state.chainId = ""; state.bal = null; state.order = null;
    goto(1);
    enterWallet();
  }

  function refreshWallet() {
    if (!state.address) return;
    var ok = state.chainId === C.chain.chainId;
    $("wIcon").innerHTML = iconHtml(state.walletIcon, state.walletName);
    $("wName").textContent = state.walletName;
    $("wAddr").textContent = state.address;
    $("wNet").textContent = ok ? C.chain.name : "ネットワークが違います";
    $("wNet").className = "net-chip " + (ok ? "ok" : "ng");
    $("switchNet").hidden = ok;
    $("switchNet").textContent = C.chain.name + " に切り替える";
    $("step1Done").innerHTML = esc(state.walletName) + '<span class="mono">' + esc(short(state.address)) + "</span>";
    $("wUsdt").textContent = "—";
    $("wBnb").textContent = "—";
    markShort(false, false);
    setWalletWarn("");
    $("toShip").disabled = !ok;
    if (!ok) {
      setWalletWarn("お支払いは " + netLabel() + "の USDT で行います。下のボタンで切り替えてください。");
      return;
    }
    var addr = state.address;
    W.balances(state.provider, addr).then(function (b) {
      if (addr !== state.address) return;
      state.bal = b;
      $("wUsdt").textContent = units(b.usdt, C.usdt.decimals, 2) + " USDT";
      $("wBnb").textContent = units(b.bnb, 18, 4) + " BNB";
      var need = W.centsToUnits(totalCents());
      var msgs = [];
      if (b.usdt < need) msgs.push("USDT が足りません（必要 " + usdt(totalCents()) + "）。" + netLabel() + "の USDT をこのウォレットに入れてください。ほかのネットワークの USDT は使えません。");
      if (b.bnb === 0n) msgs.push("手数料用の BNB がありません。ごく少しで足ります（目安 0.0005 BNB）。");
      markShort(b.usdt < need, b.bnb === 0n);
      var stop = !DEMO && msgs.length > 0;
      if (msgs.length) msgs.push(DEMO ? "デモなので、このまま進めます。" : "入れたあと、このページに戻ると進めます。");
      setWalletWarn(msgs);
      $("toShip").disabled = stop;
    }).catch(function () {
      setWalletWarn("残高を読み取れませんでした。このまま進めます。");
    });
  }
  // お知らせ（文、または文の配列＝1つずつ段落にする）
  function setWalletWarn(t) {
    var list = [].concat(t || []).filter(Boolean);
    $("wWarn").textContent = "";
    list.forEach(function (x) { $("wWarn").appendChild(el("p", null, x)); });
    $("wWarn").hidden = !list.length;
  }
  // 足りないほうの残高に印をつける
  function markShort(u, b) {
    $("wUsdt").parentNode.classList.toggle("is-short", u);
    $("wBnb").parentNode.classList.toggle("is-short", b);
  }

  /* ---------- 2. お届け先 ---------- */
  var CK = C.checkout || {};
  var FIELDS = CK.fields || [];
  var CHECKS = {
    name: [function (v) { return v.length > 0; }, "お名前を入力してください"],
    phone: [function (v) { return v.replace(/[^0-9]/g, "").length >= 10; }, "電話番号を入力してください"],
    postal: [function (v) { return /^\d{3}-?\d{4}$/.test(v); }, "7桁の郵便番号を入力してください"],
    address: [function (v) { return v.length > 4; }, "住所を入力してください"],
    email: [function (v) { return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v); }, "メールアドレスを正しく入力してください"],
  };
  // 全角の数字やハイフンで入力されても受け付ける
  function normalize(key, v) {
    v = String(v || "").trim();
    if (key === "phone" || key === "postal") {
      v = v.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }).replace(/[－ー−‐―]/g, "-");
    }
    return v;
  }
  function check(f, v) {
    var rule = CHECKS[f.key];
    if (!v) return f.required ? (rule ? rule[1] : "入力してください") : "";
    return rule && !rule[0](v) ? rule[1] : "";
  }
  function fieldOf(name) { return FIELDS.filter(function (f) { return f.key === name; })[0]; }
  var SAMPLE = DEMO && CK.demoSample ? CK.demoSample : null; // デモの見本の値（メモが空のときだけ入れる）
  function setupForm() {
    FIELDS.forEach(function (f) {
      var wrap = el("label", "field");
      var lab = el("span", "field-label", f.label);
      if (f.required) lab.appendChild(el("span", "req", "必須"));
      wrap.appendChild(lab);
      var inp = el("input");
      inp.type = f.type || "text";
      inp.name = f.key;
      inp.id = "f-" + f.key;
      if (f.autocomplete) inp.autocomplete = f.autocomplete;
      if (f.placeholder) inp.placeholder = f.placeholder;
      if (f.inputmode) inp.setAttribute("inputmode", f.inputmode);
      if (f.required) inp.required = true;
      wrap.appendChild(inp);
      if (f.note) wrap.appendChild(el("span", "field-note", f.note));
      wrap.appendChild(el("span", "field-error", ""));
      $("shipFields").appendChild(wrap);
    });
    if (SAMPLE && FIELDS.length) {
      var dn = el("p", "demo-note", "デモのため見本の値を入れてあります。そのまま下のボタンで進めます。");
      dn.id = "demoNote";
      dn.hidden = true;
      $("shipFields").parentNode.insertBefore(dn, $("shipFields"));
    }
    $("shipForm").addEventListener("input", function (e) {
      var inp = e.target, f = fieldOf(inp.name);
      if (!f || inp.getAttribute("aria-invalid") !== "true") return;
      if (!check(f, normalize(f.key, inp.value))) {
        inp.setAttribute("aria-invalid", "false");
        inp.parentNode.querySelector(".field-error").textContent = "";
      }
    });
    $("shipForm").addEventListener("submit", onShipSubmit);
    setupBook();
  }
  function customerText(c) { return [c.name, c.postal ? "〒" + c.postal : "", c.address].filter(Boolean).join("　"); }
  // 入力欄に値を入れる（null なら空にする）。エラーの表示も消す
  function fillFields(data) {
    FIELDS.forEach(function (f) {
      var inp = $("f-" + f.key);
      inp.value = (data && data[f.key]) || "";
      inp.setAttribute("aria-invalid", "false");
      inp.parentNode.querySelector(".field-error").textContent = "";
    });
    showErr("err2", "");
  }
  function currentFields() {
    var d = {};
    FIELDS.forEach(function (f) { d[f.key] = $("f-" + f.key).value; });
    return d;
  }
  // 入力欄を確かめて値をまとめる。足りない欄があればそこへ移って null を返す
  function readFields() {
    var data = {}, firstBad = null;
    FIELDS.forEach(function (f) {
      var inp = $("f-" + f.key);
      var v = normalize(f.key, inp.value);
      var msg = check(f, v);
      inp.parentNode.querySelector(".field-error").textContent = msg;
      inp.setAttribute("aria-invalid", msg ? "true" : "false");
      if (msg && !firstBad) firstBad = inp;
      data[f.key] = v;
    });
    if (firstBad) { firstBad.focus(); return null; }
    return data;
  }

  /* ---------- お届け先メモ（このブラウザの中だけに保存。ショップには送らない） ----------
     ・前回使ったお届け先が選ばれた状態で開くので、そのまま「このお届け先で支払いの確認へ」で進める
     ・「＋ 新しいお届け先を入力」で増やし、「編集」で直し、「削除」で減らせる（削除は「元に戻す」可） */
  var BOOK_KEY = "mist-address-book-v1";
  var BOOK_MAX = CK.addressBookMax || 10;
  // sel: 選んでいるメモ（"" は新しいお届け先）／edit: 編集中のメモ／draft: 新しいお届け先の書きかけ
  var book = { ok: CK.addressBook !== false, list: [], sel: "", edit: "", draft: null };
  function bookLoad() {
    if (!book.ok) return;
    try {
      localStorage.setItem(BOOK_KEY + "-check", "1");
      localStorage.removeItem(BOOK_KEY + "-check");
      var arr = JSON.parse(localStorage.getItem(BOOK_KEY) || "[]");
      book.list = (Array.isArray(arr) ? arr : []).filter(function (e) { return e && e.id && e.data && typeof e.data === "object"; });
    } catch (e) {
      book.ok = false; // 保存できないブラウザ（プライベートモードの一部など）ではメモを出さない
      book.list = [];
    }
  }
  function bookStore() {
    try { localStorage.setItem(BOOK_KEY, JSON.stringify(book.list)); return true; }
    catch (e) { toast("メモを保存できませんでした"); return false; }
  }
  function bookSorted() { return book.list.slice().sort(function (a, b) { return (b.usedAt || 0) - (a.usedAt || 0); }); }
  function bookGet(id) { return book.list.filter(function (e) { return e.id === id; })[0] || null; }
  function bookFull() { return book.list.length >= BOOK_MAX; }
  function sameData(a, b) { return FIELDS.every(function (f) { return String(a[f.key] || "") === String(b[f.key] || ""); }); }
  // メモに足す（同じ内容がすでにあればそれを使う）。メモの id を返す。いっぱいなら ""
  function bookAdd(data) {
    var hit = book.list.filter(function (e) { return sameData(e.data, data); })[0];
    if (hit) { hit.usedAt = Date.now(); bookStore(); return hit.id; }
    if (bookFull()) return "";
    var now = Date.now();
    var e = { id: "a" + now.toString(36) + Math.random().toString(36).slice(2, 6), data: data, savedAt: now, usedAt: now };
    book.list.push(e);
    if (!bookStore()) { book.list.pop(); return ""; }
    return e.id;
  }
  function bookUpdate(id, data) {
    var e = bookGet(id);
    if (!e) return bookAdd(data);
    e.data = data;
    e.usedAt = Date.now();
    bookStore();
    return id;
  }
  function bookTouch(id) { var e = bookGet(id); if (e) { e.usedAt = Date.now(); bookStore(); } }
  // pick: メモを選んでいる（入力欄は隠す）／edit: メモを編集中／new: 新しいお届け先を入力
  function bookMode() {
    if (!book.ok || !book.list.length || !book.sel) return "new";
    return book.edit ? "edit" : "pick";
  }
  function leaveNew() { if (bookMode() === "new") book.draft = currentFields(); }
  function fillNew() { fillFields(book.draft || (!book.list.length ? SAMPLE : null)); }
  function toPayText() { return bookMode() === "pick" ? "このお届け先で支払いの確認へ" : "支払いの確認へ"; }

  function bookItem(e) {
    var d = e.data, editing = e.id === book.edit, who = (d.name || "") + " 様";
    var item = el("div", "book-item" + (e.id === book.sel ? " is-selected" : "") + (editing ? " is-editing" : ""));
    var pick = el("label", "book-pick");
    var r = el("input");
    r.type = "radio"; r.name = "bookSel"; r.value = e.id; r.checked = e.id === book.sel;
    pick.appendChild(r);
    var tx = el("span", "book-text");
    tx.appendChild(el("b", "book-name", d.name ? who : "（お名前なし）"));
    var addr = [d.postal ? "〒" + d.postal : "", d.address].filter(Boolean).join(" ");
    if (addr) tx.appendChild(el("span", "book-addr", addr));
    var sub = [d.phone, d.email].filter(Boolean).join("・");
    if (sub) tx.appendChild(el("span", "book-sub", sub));
    if (editing) tx.appendChild(el("span", "book-flag", "編集中（下の入力欄で直せます）"));
    pick.appendChild(tx);
    item.appendChild(pick);
    var acts = el("div", "book-acts");
    var ed = el("button", "book-act", editing ? "やめる" : "編集");
    ed.type = "button";
    ed.setAttribute("data-edit", e.id);
    ed.setAttribute("aria-label", who + "のメモを" + (editing ? "編集するのをやめる" : "編集する"));
    var del = el("button", "book-act is-del", "削除");
    del.type = "button";
    del.setAttribute("data-del", e.id);
    del.setAttribute("aria-label", who + "のメモを削除する");
    acts.appendChild(ed);
    acts.appendChild(del);
    item.appendChild(acts);
    return item;
  }
  function renderBook() {
    var mode = bookMode(), list = bookSorted();
    var show = book.ok && list.length > 0;
    $("book").hidden = !show;
    if (show) {
      $("bookCount").textContent = list.length + "件" + (bookFull() ? "（上限）" : "");
      var box = $("bookList");
      box.textContent = "";
      list.forEach(function (e) { box.appendChild(bookItem(e)); });
      var nw = el("label", "book-item book-new" + (!book.sel ? " is-selected" : ""));
      var r = el("input");
      r.type = "radio"; r.name = "bookSel"; r.value = ""; r.checked = !book.sel;
      nw.appendChild(r);
      nw.appendChild(el("span", "book-new-text", "＋ 新しいお届け先を入力"));
      box.appendChild(nw);
    }
    $("shipFields").hidden = mode === "pick";
    var dn = $("demoNote");
    if (dn) dn.hidden = !(mode === "new" && !list.length);
    // 「メモに保存する」のチェック（新しいお届け先・編集のときだけ）
    var cb = $("bookSave"), full = mode === "new" && bookFull();
    $("bookSaveRow").hidden = !book.ok || mode === "pick";
    if (full) {
      cb.checked = false;
      cb.disabled = true;
      $("bookSaveText").textContent = "メモは" + BOOK_MAX + "件までです。不要なメモを削除すると保存できます。";
      $("bookSaveNote").textContent = "";
    } else {
      if (cb.disabled) cb.checked = true;
      cb.disabled = false;
      $("bookSaveText").textContent = mode === "edit" ? "メモもこの内容に更新する" : "このお届け先をメモに保存する（次から入力しなくて済みます）";
      $("bookSaveNote").textContent = mode === "edit" ? "" :
        (list.length ? "" : "メモはこのブラウザの中だけに保存されます。") + "共用のパソコン・スマホでは、チェックを外してください。";
    }
    $("bookSaveNote").hidden = !$("bookSaveNote").textContent;
    $("bookOnlyRow").hidden = !book.ok || mode === "pick" || full;
    $("toPay").textContent = toPayText();
  }
  function focusBook() {
    var r = $("bookList").querySelector("input:checked");
    if (r && !$("book").hidden) r.focus();
  }

  function pickBook(id) {
    if (state.paying) return;
    leaveNew();
    book.sel = id;
    book.edit = "";
    if (!id) { fillNew(); $("bookSave").checked = true; }
    showErr("err2", "");
    renderBook();
  }
  function toggleEdit(id) {
    if (state.paying) return;
    var e = bookGet(id);
    if (!e) return;
    leaveNew();
    if (book.edit === id) { // 「やめる」
      book.edit = "";
      fillFields(null);
      renderBook();
      focusBook();
      return;
    }
    book.sel = id;
    book.edit = id;
    fillFields(e.data);
    $("bookSave").checked = true;
    renderBook();
    var first = FIELDS[0] && $("f-" + FIELDS[0].key);
    if (first) first.focus();
  }
  function deleteBook(id) {
    if (state.paying) return;
    var at = -1;
    book.list.forEach(function (e, k) { if (e.id === id) at = k; });
    if (at < 0) return;
    leaveNew();
    var removed = book.list.splice(at, 1)[0], wasSel = book.sel === id;
    bookStore();
    if (book.edit === id) book.edit = "";
    if (wasSel) {
      var rest = bookSorted();
      book.sel = rest.length ? rest[0].id : "";
      if (!book.sel) fillNew();
    }
    renderBook();
    focusBook();
    var who = removed.data.name ? removed.data.name + " 様の" : "";
    toast(who + "メモを削除しました", {
      label: "元に戻す",
      fn: function () {
        if (bookGet(removed.id)) return;
        leaveNew();
        book.list.splice(Math.min(at, book.list.length), 0, removed);
        bookStore();
        if (wasSel || !book.sel) { book.sel = removed.id; book.edit = ""; }
        renderBook();
        focusBook();
      },
    });
  }
  // 注文には進まずに、メモへ保存だけする（お届け先をまとめて登録したいとき）
  function saveOnly() {
    if (state.paying) return;
    showErr("err2", "");
    var mode = bookMode(), data = readFields();
    if (!data) return;
    var id = mode === "edit" ? bookUpdate(book.edit, data) : bookAdd(data);
    if (!id) { showErr("err2", "メモは" + BOOK_MAX + "件までです。不要なメモを削除してから保存してください。"); return; }
    book.sel = id;
    book.edit = "";
    book.draft = null;
    renderBook();
    focusBook();
    toast(mode === "edit" ? "メモを更新しました" : "メモに保存しました");
  }
  function setupBook() {
    bookLoad();
    var list = bookSorted();
    if (book.ok && list.length) book.sel = list[0].id; // 前回使ったお届け先を選んでおく
    else fillNew();
    $("bookList").addEventListener("change", function (ev) {
      if (ev.target.name === "bookSel") pickBook(ev.target.value);
    });
    $("bookList").addEventListener("click", function (ev) {
      var b = ev.target.closest("button");
      if (!b) return;
      if (b.hasAttribute("data-edit")) toggleEdit(b.getAttribute("data-edit"));
      else if (b.hasAttribute("data-del")) deleteBook(b.getAttribute("data-del"));
    });
    $("bookOnly").addEventListener("click", saveOnly);
    renderBook();
  }

  function onShipSubmit(e) {
    e.preventDefault();
    if (state.paying) return;
    showErr("err2", "");
    var mode = bookMode(), data, keep = "";
    if (mode === "pick") {
      var entry = bookGet(book.sel);
      if (!entry) { book.sel = ""; renderBook(); return; }
      data = {};
      FIELDS.forEach(function (f) { data[f.key] = normalize(f.key, entry.data[f.key]); });
      var bad = FIELDS.some(function (f) { return !!check(f, data[f.key]); });
      if (bad) {
        // メモに足りない項目がある（入力欄が増えたときなど）→ 編集してもらう
        toggleEdit(entry.id);
        readFields();
        showErr("err2", "メモの内容に足りない項目があります。入力してから進んでください。");
        return;
      }
      keep = entry.id;
    } else {
      data = readFields();
      if (!data) return;
    }
    if (!state.address) { goto(1); enterWallet(); return; }
    // メモに残す（選んだメモは「最近使った」を更新、新しいお届け先・編集はチェックが入っていれば保存）
    if (mode === "pick") bookTouch(keep);
    else if (book.ok && $("bookSave").checked && !$("bookSave").disabled) keep = mode === "edit" ? bookUpdate(book.edit, data) : bookAdd(data);
    state.customer = data;
    var btn = $("toPay");
    btn.disabled = true;
    btn.textContent = "注文を受け付けています…";
    ensureOrder().then(function () {
      $("step2Done").textContent = customerText(data);
      renderReview();
      goto(3);
      // 「変更」で戻ったときは、いま使ったお届け先が選ばれている
      if (keep) { book.sel = keep; book.edit = ""; book.draft = null; }
      renderBook();
    }).catch(function (err) {
      showErr("err2", err.user ? err.message : "注文を受け付けられませんでした。時間をおいてお試しください。");
    }).then(function () {
      btn.disabled = false;
      btn.textContent = toPayText();
    });
  }

  /* ---------- 注文を作る（お届け先と、支払いに使うウォレットを一緒に記録） ---------- */
  function orderKey() {
    return JSON.stringify([state.item.id, state.qty, state.customer, state.address]);
  }
  function ensureOrder() {
    var o = state.order;
    if (o && o.key === orderKey() && o.status === "awaiting" && Date.now() < o.expiresAt - 60000) return Promise.resolve(o);
    return createOrder().then(function (n) { state.order = n; return n; });
  }
  function createOrder() {
    var f = state.item, key = orderKey();
    if (DEMO) {
      var d = DemoStore.create({
        customer: state.customer,
        items: [{ id: f.id, name: f.name, qty: state.qty }],
        totalCents: totalCents(),
        network: C.chain.id,
        address: C.demoReceiveAddress,
        wallet: state.address,
        walletName: state.walletName,
      });
      return W.sleep(500).then(function () {
        return { id: d.id, token: "", status: "awaiting", amountCents: d.amountCents, address: d.address, wallet: d.wallet, expiresAt: d.expiresAt, key: key };
      });
    }
    return fetch(C.appsScriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "create",
        items: [{ id: f.id, qty: state.qty }],
        network: C.chain.id,
        customer: state.customer,
        wallet: state.address,
      }),
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res.ok) throw userError(res.error || "注文を受け付けられませんでした");
      var o = res.order;
      if (!/^0x[0-9a-fA-F]{40}$/.test(o.address || "")) throw userError("受取アドレスが設定されていません。ショップにお問い合わせください。");
      return { id: o.id, token: o.token, status: o.status, amountCents: o.amountCents, address: o.address, wallet: state.address, expiresAt: o.expiresAt, key: key };
    });
  }

  /* ---------- 3. お支払い ---------- */
  // アドレスは、見くらべやすいように最初の6文字と最後の4文字を濃くする
  function addrHtml(a) {
    a = String(a || "");
    return '<span class="mono addr"><b>' + esc(a.slice(0, 6)) + "</b>" + esc(a.slice(6, -4)) + "<b>" + esc(a.slice(-4)) + "</b></span>";
  }
  function renderReview() {
    var o = state.order, c = state.customer, f = state.item;
    var rows = [
      ["注文番号", esc(o.id)],
      ["ご注文", esc(f.name + " ×" + state.qty)],
      ["お支払い額", '<b class="amount">' + esc(usdt(o.amountCents)) + "</b>"],
      ["支払いウォレット", esc(state.walletName) + addrHtml(state.address)],
      ["送金先", addrHtml(o.address) + "<small>" + esc(SHOP) + " の受取アドレス</small>"],
      ["ネットワーク", esc(netLabel())],
      ["お届け先", esc(c.name) + " 様<small>〒" + esc(c.postal) + " " + esc(c.address) + "</small>"],
    ];
    $("review").innerHTML = rows.map(function (r) { return "<div><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>"; }).join("");
    $("payCheck").innerHTML = '<p class="pay-check-title">ウォレットの画面で、次を見くらべて承認してください</p>' +
      '<ul><li><span class="ck" aria-hidden="true"></span><span class="ck-k">金額</span><b>' + esc(usdt(o.amountCents)) + "</b></li>" +
      '<li><span class="ck" aria-hidden="true"></span><span class="ck-k">送金先</span><b class="mono">' + esc(short(o.address)) + "</b></li></ul>";
    var notes = [
      "手数料（ガス代）として、ごく少しの BNB がかかります。",
      "このウォレットのアドレスは、お名前・お届け先と一緒にご注文に記録されます。",
    ];
    if (o.amountCents !== totalCents()) notes.unshift("お支払い額がサイトの表示（" + usdt(totalCents()) + "）と違います。ショップの設定をご確認ください。");
    if (DEMO && !state.isDemoWallet) notes.unshift("デモのため送金はしません。ウォレットには確認用の署名（無料）だけが表示されます。");
    $("payNotes").innerHTML = notes.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
    $("payBtn").textContent = usdt(o.amountCents) + " を支払う";
    renderSummary();
  }
  function setPay(t) {
    $("payStatus").hidden = !t;
    $("payStatusText").textContent = t || "";
  }
  function setPaying(on) {
    state.paying = on;
    document.body.classList.toggle("is-paying", on);
    $("payBtn").disabled = on;
    renderSummary();
  }
  function demoMessage(o) {
    return "【デモ】" + SHOP + " お支払いの確認\n注文番号：" + o.id + "\n金額：" + usdt(o.amountCents) +
      "\nお支払いに使うウォレット：" + state.address + "\n\nこれはデモです。送金は行われず、費用もかかりません。";
  }

  function pay() {
    if (state.paying) return;
    setPaying(true);
    showErr("err3", "");
    var p = state.provider, o, amount, hash;
    Promise.resolve().then(function () {
      if (!p || !state.address) throw userError("ウォレットの接続が切れました。もう一度接続してください。");
      if (state.chainId === C.chain.chainId) return;
      setPay(C.chain.name + " に切り替えています…");
      return W.ensureChain(p).then(function (id) { state.chainId = id; });
    }).then(function () {
      // 途中でウォレットのアカウントや数量が変わっていたら、注文を作り直す
      if (state.order && state.order.key === orderKey()) return;
      setPay("注文を作り直しています…");
      return ensureOrder().then(renderReview);
    }).then(function () {
      o = state.order;
      amount = W.centsToUnits(o.amountCents);
      if (DEMO) return;
      setPay("残高を確かめています…");
      return W.balances(p, state.address).then(function (b) {
        if (b.usdt < amount) throw userError("USDT が足りません（必要 " + usdt(o.amountCents) + "・残高 " + units(b.usdt, C.usdt.decimals, 2) + " USDT）。");
        return W.gasCost(p, state.address, o.address, amount).then(function (gas) {
          if (gas != null && b.bnb < gas) throw userError("手数料（ガス代）の BNB が足りません（必要 約 " + units(gas, 18, 6) + " BNB）。");
        });
      });
    }).then(function () {
      setPay("ウォレットで内容を確かめて、承認してください");
      if (DEMO && !state.isDemoWallet) {
        return W.signDemo(p, state.address, demoMessage(o)).then(function () {
          hash = DemoStore.fakeTx();
          setPay("確認しています…（デモ）");
          return W.sleep(1200).then(function () { return { status: "0x1" }; });
        });
      }
      return W.sendUsdt(p, state.address, o.address, amount).then(function (h) {
        hash = String(h).toLowerCase();
        if (!DEMO) reportTx(o, hash);
        setPay("ブロックチェーンで送金を確かめています…（数秒〜1分ほど）");
        return W.waitReceipt(p, hash);
      });
    }).then(function (rc) {
      if (rc && rc.status !== "0x1") {
        throw userError("送金が失敗しました。USDT は送られていません。残高と手数料用の BNB を確かめて、もう一度お試しください。");
      }
      o.status = "paid";
      if (DEMO) {
        var d = DemoStore.get(o.id);
        if (d) {
          d.status = "paid";
          d.from = state.address; // ブロックチェーン上の送金元（＝接続したウォレット）
          d.txHash = hash;
          d.paidAt = Date.now();
          DemoStore.put(d);
        }
      }
      setPay("");
      setPaying(false);
      finish(o, hash, !!rc);
    }).catch(function (err) {
      setPay("");
      setPaying(false);
      showErr("err3", err.user ? err.message : W.explain(err));
    });
  }

  // 送金の TXID をショップ（Apps Script）に知らせる。届かなくても、1分ごとの確認でブロックチェーンから照合される
  function reportTx(o, hash) {
    var tries = 0;
    (function send() {
      tries++;
      fetch(C.appsScriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "tx", id: o.id, token: o.token, txHash: hash }),
      }).then(function (r) { return r.json(); }).then(function (res) {
        if (!res.ok && tries < 3) setTimeout(send, tries * 3000);
      }).catch(function () { if (tries < 3) setTimeout(send, tries * 3000); });
    })();
  }

  /* ---------- 完了 ---------- */
  function finish(o, hash, confirmed) {
    var c = state.customer, f = state.item;
    state.done = true;
    [1, 2, 3].forEach(function (k) { $("step" + k).hidden = true; });
    $("doneMark").className = "done-mark" + (confirmed ? "" : " wait");
    $("doneMark").textContent = confirmed ? "✓" : "…";
    $("doneProduct").src = f.productImage || "";
    $("doneTitle").textContent = confirmed ? (T.completeTitle || "お支払いが完了しました") : "送金を受け付けました";
    $("doneBody").textContent = confirmed
      ? (T.completeBody || "ご注文ありがとうございます。発送の準備ができしだいご連絡します。")
      : "ブロックチェーンでの確認に時間がかかっています。確認できしだい、メールでお知らせします。";
    var txHtml = !DEMO && hash
      ? '<a class="mono" target="_blank" rel="noopener" href="' + esc(C.chain.explorer + "/tx/" + hash) + '">' + esc(short(hash)) + "</a>"
      : '<span class="mono">' + esc(short(hash)) + "</span>";
    var rows = [
      ["注文番号", esc(o.id)],
      ["ご注文", esc(f.name + " ×" + state.qty)],
      ["お支払い額", esc(usdt(o.amountCents))],
      ["お届け先", esc(c.name) + " 様<small>〒" + esc(c.postal) + " " + esc(c.address) + "</small>"],
      ["支払いウォレット", esc(state.walletName) + '<span class="mono">' + esc(state.address) + "</span>"],
      ["取引番号<small>TXID</small>", txHtml],
      ["確認メール", DEMO ? "デモのため送りません<small>本番では、入力したメールアドレスに届きます</small>" : esc(c.email) + "<small>お支払いの確認をお送りします</small>"],
    ];
    $("doneRows").innerHTML = rows.map(function (r) { return "<div><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>"; }).join("");
    $("toAdmin").hidden = !DEMO;
    $("done").hidden = false;
    renderSummary();
    window.scrollTo(0, 0);
    doneMist(f);
  }
  // 買ったフレーバーの本体から、香りの色のもやが広がり、白い煙が立つ（しばらくして自然に止まる）
  function doneMist(f) {
    if (!window.MistFog || !f.productImage) return;
    var c = $("doneMist"), p = $("doneProduct"), fog = window.MistFog.create(c, { max: 34, wind: 16, fadeTop: 0.22 });
    function go() {
      fog.color(f.color);
      fog.resize();
      var h = p.offsetHeight, w = p.offsetWidth, x = p.offsetLeft - c.offsetLeft, y = p.offsetTop - c.offsetTop;
      var plume = { x: x + w * 0.69, y: y + h * 0.035, w: w * 0.14, rate: 8, size: h * 0.36, start: 0.16, rise: 20 + h * 0.14, life: 2.6, alpha: 0.95, soon: 0.08, spread: 14, top: true, colors: MistFog.SMOKE };
      if (fog.reduced) { fog.still(MistFog.trail(plume, h)); return; }
      fog.run();
      fog.burst({ x: x + w / 2, y: y + h * 0.5, w: w * 1.6, h: h * 0.8, n: 12, size: h * 0.55, start: 0.5, rise: 16, life: 2.6, alpha: 0.45, spread: 70 });
      fog.emit([plume]);
      setTimeout(function () { fog.emit([]); }, 9000);
    }
    if (p.complete && p.naturalWidth) go(); else p.onload = go;
  }

  /* ---------- はじまり ---------- */
  $("demoWalletBtn").onclick = useDemoWallet;
  $("switchNet").onclick = function () {
    showErr("err1", "");
    W.ensureChain(state.provider).then(function (id) { state.chainId = id; refreshWallet(); }, function (err) { showErr("err1", W.explain(err)); });
  };
  $("changeWallet").onclick = function () { state.address = ""; state.order = null; enterWallet(); };
  $("toShip").onclick = function () { goto(2); };
  $("payBtn").onclick = pay;

  // 商品サイトから ?item=フレーバー&qty=数量 で開く（ウォレットのアプリで開き直したときも同じ）
  state.item = flavorById(params.get("item")) || flavorById((SC.hero || {}).featuredFlavorId) || (SC.flavors || [])[0];
  if (!state.item) { console.error("config/site.config.js にフレーバーがありません"); return; }
  var q0 = parseInt(params.get("qty"), 10);
  if (q0 >= 1) state.qty = Math.min(MAX_QTY, q0);
  document.body.style.setProperty("--flavor", state.item.color);
  setupForm();
  goto(1, true);
  enterWallet();

  /* ---------- 年齢確認（商品ページで済ませていれば出ません） ---------- */
  var G = SC.ageGate || {};
  var passed = false;
  try { passed = sessionStorage.getItem("mist-age-ok") === "1"; } catch (e) {}
  if (G.enabled && !passed) {
    var gate = $("ageGate");
    $("ageBrand").textContent = SHOP;
    $("ageMessage").textContent = G.message || "";
    $("ageYes").textContent = G.yesLabel || "はい";
    $("ageNo").textContent = G.noLabel || "いいえ";
    gate.hidden = false;
    document.body.classList.add("is-locked");
    var closeGate = window.MistFog
      ? window.MistFog.gate(gate, $("ageMist"), (SC.flavors || []).map(function (f) { return f.color; }))
      : function () { gate.hidden = true; };
    $("ageYes").addEventListener("click", function () {
      if (gate.classList.contains("is-leaving")) return;
      try { sessionStorage.setItem("mist-age-ok", "1"); } catch (e) {}
      closeGate();
      document.body.classList.remove("is-locked");
    });
    $("ageNo").addEventListener("click", function () { if (G.noRedirectUrl) location.href = G.noRedirectUrl; });
    $("ageYes").focus();
  }
})();
