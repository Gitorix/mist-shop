/* デモ用の注文置き場（このブラウザの中だけ）。購入画面と管理画面で共有します。
   本番（mode: "live"）では使わず、注文は Google スプレッドシートに記録されます。 */
(function () {
  var KEY = "mist-usdt-demo-v2-orders";
  var memory = null; // 保存できないブラウザ向け

  function load() {
    if (memory) return memory;
    try {
      var raw = window.localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      memory = [];
      return memory;
    }
  }
  function save(list) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(list));
    } catch (e) {
      memory = list;
    }
  }
  function hex(n) {
    var s = "";
    var chars = "0123456789abcdef";
    for (var i = 0; i < n; i++) s += chars[Math.floor(Math.random() * 16)];
    return s;
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function newId(list, t) {
    var d = new Date(t);
    var base = "MM-" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-";
    var chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    var id;
    do {
      id = base;
      for (var i = 0; i < 6; i++) id += chars[Math.floor(Math.random() * chars.length)];
    } while (list.some(function (o) { return o.id === id; }));
    return id;
  }

  window.DemoStore = {
    list: load,
    save: save,
    get: function (id) { return load().filter(function (o) { return o.id === id; })[0] || null; },
    put: function (order) {
      var list = load().filter(function (o) { return o.id !== order.id; });
      list.unshift(order);
      save(list);
    },
    // 注文を作る（お届け先と、支払いに使うウォレットを一緒に記録する）
    create: function (fields) {
      var list = load();
      var now = Date.now();
      var o = {
        id: newId(list, now),
        createdAt: now,
        expiresAt: now + 30 * 60000,
        status: "awaiting",
        customer: fields.customer,
        items: fields.items,
        totalCents: fields.totalCents,
        amountCents: fields.totalCents, // ウォレット払いは端数を付けない
        network: fields.network,
        address: fields.address, // 受取アドレス
        wallet: fields.wallet, // 購入者ウォレット（接続したウォレット）
        walletName: fields.walletName || "",
        from: "", // 送金元アドレス（入金の記録から）
        txHash: "",
        paidAt: 0,
        shipped: false,
        memo: "",
      };
      list.unshift(o);
      save(list);
      return o;
    },
    fakeTx: function () { return "0x" + hex(64); },
    fakeAddress: function () { return "0x" + hex(40); },
  };
})();
