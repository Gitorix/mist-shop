/* ==========================================================================
   管理画面（デモ）の動き。本番では Google スプレッドシートの「注文」シートがこの役目です。
   デモの注文は store.js（このブラウザの中だけ）から読みます。
   ========================================================================== */
(function () {
  "use strict";
  var SC = window.MIST_CONFIG || {};
  var PC = window.MIST_PAY_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  var filter = "all";
  var query = "";
  var SEED_KEY = "mist-usdt-demo-v2-seeded";

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function time(t) { if (!t) return ""; var d = new Date(t); return d.getFullYear() + "/" + pad(d.getMonth() + 1) + "/" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function short(s) { return s ? s.slice(0, 8) + "…" + s.slice(-6) : "—"; }
  function stateOf(o) { return o.status === "paid" ? (o.shipped ? "shipped" : "paid") : "awaiting"; }
  var LABEL = { awaiting: "入金待ち", paid: "入金済み", shipped: "発送済み" };
  function itemsText(o) { return o.items.map(function (i) { return i.name + " ×" + i.qty; }).join("、"); }
  function sameAddr(a, b) { return !!a && !!b && a.toLowerCase() === b.toLowerCase(); }
  function flavorById(id) { return (SC.flavors || []).filter(function (f) { return f.id === id; })[0] || null; }
  function unitCents(id) {
    var p = PC.prices || {};
    return Math.round(Number(p[id] != null ? p[id] : (p["default"] || 0)) * 100);
  }
  // 検索語を含む部分を目立たせる
  function hl(text) {
    var t = String(text == null ? "" : text);
    if (!query) return esc(t);
    var i = t.toLowerCase().indexOf(query);
    if (i < 0) return esc(t);
    return esc(t.slice(0, i)) + "<mark>" + esc(t.slice(i, i + query.length)) + "</mark>" + esc(t.slice(i + query.length));
  }

  // 初めて開いたとき、見本の注文を3件入れておく
  function seed() {
    var seeded = false;
    try { seeded = localStorage.getItem(SEED_KEY) === "1"; } catch (e) {}
    if (seeded) return;
    var now = Date.now(), h = 3600000;
    var samples = [
      { name: "見本 花子", phone: "080-1111-2222", postal: "530-0001", address: "大阪府大阪市北区梅田1-1（見本）", email: "hanako@example.com", item: "goji-lemon", qty: 2, ago: 26 * h, wallet: "MetaMask", paid: true, shipped: true },
      { name: "見本 次郎", phone: "070-3333-4444", postal: "460-0008", address: "愛知県名古屋市中区栄3-3（見本）", email: "jiro@example.com", item: "ginseng-peach", qty: 1, ago: 3 * h, wallet: "Trust Wallet", paid: true, shipped: false },
      { name: "見本 三郎", phone: "090-5555-6666", postal: "810-0001", address: "福岡県福岡市中央区天神2-2（見本）", email: "saburo@example.com", item: "licorice-grape", qty: 1, ago: 0.1 * h, wallet: "OKX Wallet", paid: false },
    ];
    var list = DemoStore.list();
    samples.forEach(function (s, i) {
      var f = flavorById(s.item) || (SC.flavors || [])[i] || { id: s.item, name: s.item };
      var created = now - s.ago;
      var total = unitCents(f.id) * s.qty + Math.round(Number(PC.shippingFee || 0) * 100);
      var wallet = DemoStore.fakeAddress();
      list.push({
        id: "MM-SAMPLE-" + (i + 1), sample: true, createdAt: created, expiresAt: created + 30 * 60000,
        status: s.paid ? "paid" : "awaiting",
        customer: { name: s.name, phone: s.phone, postal: s.postal, address: s.address, email: s.email },
        items: [{ id: f.id, name: f.name, qty: s.qty }],
        totalCents: total, amountCents: total, network: (PC.chain || {}).id || "bsc", address: PC.demoReceiveAddress,
        wallet: wallet, walletName: s.wallet,
        from: s.paid ? wallet : "", txHash: s.paid ? DemoStore.fakeTx() : "",
        paidAt: s.paid ? created + 2 * 60000 : 0, shipped: !!s.shipped, memo: "",
      });
    });
    DemoStore.save(list);
    try { localStorage.setItem(SEED_KEY, "1"); } catch (e) {}
  }

  function matches(o) {
    if (!query) return true;
    var c = o.customer;
    return [o.id, c.name, c.phone, c.email, c.postal, c.address, o.wallet, o.walletName, o.txHash, itemsText(o)]
      .some(function (v) { return String(v || "").toLowerCase().indexOf(query) >= 0; });
  }

  function render() {
    var list = DemoStore.list().slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    var n = { awaiting: 0, paid: 0, shipped: 0 }, sum = 0;
    list.forEach(function (o) { n[stateOf(o)]++; if (o.status === "paid") sum += o.amountCents; });
    $("k-await").textContent = n.awaiting;
    $("k-paid").textContent = n.paid;
    $("k-ship").textContent = n.shipped;
    $("k-sum").textContent = (sum / 100).toFixed(2) + " USDT";

    var rows = list.filter(function (o) { return (filter === "all" || stateOf(o) === filter) && matches(o); });
    if (!rows.length) {
      $("rows").innerHTML = '<tr><td colspan="11" class="empty">該当する注文はありません</td></tr>';
      return;
    }
    $("rows").innerHTML = rows.map(function (o) {
      var st = stateOf(o), c = o.customer;
      // ウォレットアドレスは、検索に当たったときは全体を出す
      var full = query && String(o.wallet).toLowerCase().indexOf(query) >= 0;
      var walletHtml = '<span class="mono' + (full ? "" : " short") + '" title="' + esc(o.wallet) + '">' + (full ? hl(o.wallet) : esc(short(o.wallet))) + "</span>" +
        "<small>" + hl(o.walletName) + "</small>" +
        (o.status === "paid" && sameAddr(o.from, o.wallet) ? '<span class="match">✓ 送金元と一致</span>' : "");
      var itemsHtml = o.items.map(function (i) {
        var f = flavorById(i.id);
        return '<span class="item-dot" style="--c:' + esc(f ? f.color : "") + '"></span>' + hl(i.name + " ×" + i.qty);
      }).join("<br>");
      function td(k, html, cls) { return '<td data-k="' + k + '"' + (cls ? ' class="' + cls + '"' : "") + "><div>" + html + "</div></td>"; }
      return "<tr>" +
        td("注文番号", "<b>" + hl(o.id) + "</b>" + (o.sample ? '<span class="sample">見本</span>' : "")) +
        td("受付日時", esc(time(o.createdAt))) +
        td("状態", '<span class="pill ' + st + '">' + LABEL[st] + "</span>") +
        td("お名前", hl(c.name)) +
        td("電話", hl(c.phone)) +
        td("お届け先", "〒" + hl(c.postal) + " " + hl(c.address)) +
        td("商品", itemsHtml) +
        td("金額(USDT)", (o.amountCents / 100).toFixed(2), "num") +
        td("支払いウォレット", walletHtml, "wal") +
        td("TXID", '<span class="mono short" title="' + esc(o.txHash) + '">' + esc(short(o.txHash)) + "</span>") +
        td("発送済み", '<input type="checkbox" aria-label="発送済み" data-ship="' + esc(o.id) + '"' + (o.shipped ? " checked" : "") + (o.status === "paid" ? "" : " disabled") + ">") +
        "</tr>";
    }).join("");
  }

  function csv() {
    var head = ["注文番号", "受付日時", "状態", "お名前", "電話", "郵便番号", "住所", "メール", "商品", "金額(USDT)", "購入者ウォレット", "ウォレットの種類", "送金元アドレス", "TXID", "発送済み"];
    var lines = [head].concat(DemoStore.list().map(function (o) {
      var c = o.customer;
      return [o.id, time(o.createdAt), LABEL[stateOf(o)], c.name, c.phone, c.postal, c.address, c.email, itemsText(o), (o.amountCents / 100).toFixed(2), o.wallet, o.walletName, o.from, o.txHash, o.shipped ? "済" : ""];
    }));
    var text = "﻿" + lines.map(function (r) { return r.map(function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }).join(","); }).join("\r\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    a.download = "orders-demo.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ---------- 共通部分 ---------- */
  var brand = $("brandLink");
  var nm = document.createElement("span"); nm.className = "brand-name"; nm.textContent = (SC.brand && SC.brand.name) || "MIST MINER";
  brand.appendChild(nm);
  if (SC.brand && SC.brand.sub) { var sb = document.createElement("span"); sb.className = "brand-sub"; sb.textContent = SC.brand.sub; brand.appendChild(sb); }
  $("copyright").textContent = (SC.brand && SC.brand.copyright) || "";
  $("recv").textContent = (PC.demoReceiveAddress || "") + "（" + ((PC.chain || {}).name || "") + "）";

  $("tabs").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    filter = b.getAttribute("data-f");
    Array.prototype.forEach.call($("tabs").children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
    render();
  });
  $("q").addEventListener("input", function () { query = $("q").value.trim().toLowerCase(); render(); });
  $("rows").addEventListener("change", function (e) {
    var id = e.target.getAttribute("data-ship");
    if (!id) return;
    var o = DemoStore.get(id);
    if (!o) return;
    o.shipped = e.target.checked;
    DemoStore.put(o);
    render();
  });
  $("csv").onclick = csv;
  $("reset").onclick = function () {
    DemoStore.save([]);
    try { localStorage.removeItem(SEED_KEY); } catch (e) {}
    seed();
    render();
  };
  window.addEventListener("storage", render);
  seed();
  render();
})();
