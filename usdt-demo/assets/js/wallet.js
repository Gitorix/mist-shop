/* ウォレットとのやりとり（接続・ネットワーク切り替え・残高・USDTの送金）。設定は config/payment.config.js。
   外部のサービスやライブラリは使わず、ブラウザに入っているウォレット
   （拡張機能や、ウォレットアプリの中のブラウザ）に直接お願いします。 */
(function () {
  var C = window.MIST_PAY_CONFIG;
  var USDT_DEC = BigInt(C.usdt.decimals);

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function pad64(hex) { return String(hex).replace(/^0x/i, "").toLowerCase().padStart(64, "0"); }
  function toBig(hex) { return hex && hex !== "0x" ? BigInt(hex) : 0n; }
  function randomHex(n) {
    var a = new Uint8Array(n);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }
  // 最小単位 → 表示用の文字（小数2桁、切り捨て）
  function format(units, decimals) {
    var d = BigInt(decimals);
    var cents = units / (10n ** (d - 2n));
    var s = cents.toString().padStart(3, "0");
    return s.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + s.slice(-2);
  }
  function centsToUnits(cents) { return BigInt(cents) * 10n ** (USDT_DEC - 2n); }

  /* ---------- ウォレットを探す ---------- */
  // EIP-6963：入っているウォレットが名乗り出るしくみ（複数のウォレットが入っていても選べる）
  var found = [];
  window.addEventListener("eip6963:announceProvider", function (e) {
    var d = e.detail;
    if (!d || !d.info || !d.provider) return;
    if (found.some(function (w) { return w.id === d.info.uuid || w.provider === d.provider; })) return;
    found.push({
      id: d.info.uuid,
      name: String(d.info.name || "ウォレット").slice(0, 40),
      icon: /^data:image\//.test(d.info.icon || "") ? d.info.icon : "",
      rdns: d.info.rdns || "",
      provider: d.provider,
    });
  });
  function legacyName(p) {
    if (p.isTrust || p.isTrustWallet) return "Trust Wallet";
    if (p.isOkxWallet || p.isOKExWallet) return "OKX Wallet";
    if (p.isBinance) return "Binance Wallet";
    if (p.isCoinbaseWallet) return "Coinbase Wallet";
    if (p.isTokenPocket) return "TokenPocket";
    if (p.isBitKeep) return "Bitget Wallet";
    if (p.isMetaMask) return "MetaMask";
    return "ブラウザのウォレット";
  }
  function discover() {
    try { window.dispatchEvent(new Event("eip6963:requestProvider")); } catch (e) {}
    return sleep(400).then(function () {
      var list = found.slice();
      var legacy = window.ethereum;
      if (legacy && !list.some(function (w) { return w.provider === legacy; }) && !list.length) {
        list.push({ id: "legacy", name: legacyName(legacy), icon: "", provider: legacy });
      }
      return list;
    });
  }

  /* ---------- デモ用ウォレット（架空。お金は動きません） ---------- */
  function demoProvider() {
    var addr = C.demoWallet.address.toLowerCase();
    var chain = C.chain.chainId;
    var usdt = centsToUnits(Math.round(C.demoWallet.usdt * 100));
    var bnb = BigInt(Math.round(C.demoWallet.bnb * 1e6)) * 10n ** 12n;
    var pending = {};
    return {
      isDemo: true,
      on: function () {},
      removeListener: function () {},
      request: function (a) {
        var p = a.params || [];
        return sleep(250).then(function () {
          switch (a.method) {
            case "eth_requestAccounts": return sleep(500).then(function () { return [addr]; });
            case "eth_accounts": return [addr];
            case "eth_chainId": return chain;
            case "wallet_switchEthereumChain": chain = p[0].chainId; return null;
            case "eth_call": return "0x" + pad64(usdt.toString(16));
            case "eth_getBalance": return "0x" + bnb.toString(16);
            case "eth_estimateGas": return "0xc350";
            case "eth_gasPrice": return "0x5f5e100";
            case "eth_sendTransaction":
              return sleep(1200).then(function () {
                var h = "0x" + randomHex(32);
                pending[h] = Date.now() + 2200;
                return h;
              });
            case "eth_getTransactionReceipt":
              return pending[p[0]] && Date.now() >= pending[p[0]] ? { status: "0x1", transactionHash: p[0], from: addr } : null;
            default:
              var err = new Error("unsupported");
              err.code = 4200;
              throw err;
          }
        });
      },
    };
  }

  /* ---------- 接続・ネットワーク・残高 ---------- */
  function connect(provider) {
    return provider.request({ method: "eth_requestAccounts" }).then(function (acc) {
      if (!acc || !acc.length) throw new Error("アカウントが選ばれませんでした");
      return String(acc[0]).toLowerCase();
    });
  }
  function chainId(provider) {
    return provider.request({ method: "eth_chainId" }).then(function (id) { return String(id).toLowerCase(); });
  }
  function ensureChain(provider) {
    return provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: C.chain.chainId }] })
      .catch(function (err) {
        // このネットワークがウォレットに入っていないときは追加をお願いする
        var code = err && (err.code || (err.data && err.data.originalError && err.data.originalError.code));
        if (code !== 4902 && !/Unrecognized chain|not added|unknown chain/i.test(String(err && err.message))) throw err;
        return provider.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: C.chain.chainId,
            chainName: C.chain.name,
            nativeCurrency: C.chain.nativeCurrency,
            rpcUrls: C.chain.rpcUrls,
            blockExplorerUrls: [C.chain.explorer],
          }],
        });
      })
      .then(function () { return chainId(provider); })
      .then(function (id) {
        if (id !== C.chain.chainId) throw new Error(C.chain.name + " に切り替わりませんでした");
        return id;
      });
  }
  function balances(provider, address) {
    var call = provider.request({
      method: "eth_call",
      params: [{ to: C.usdt.address, data: "0x70a08231" + pad64(address) }, "latest"],
    });
    var gas = provider.request({ method: "eth_getBalance", params: [address, "latest"] });
    return Promise.all([call, gas]).then(function (r) { return { usdt: toBig(r[0]), bnb: toBig(r[1]) }; });
  }

  /* ---------- USDT を送る ---------- */
  function transferData(to, units) {
    return "0xa9059cbb" + pad64(to) + pad64(units.toString(16));
  }
  // ガス代（BNB）の見積もり。見積もれないときは null
  function gasCost(provider, from, to, units) {
    var tx = { from: from, to: C.usdt.address, data: transferData(to, units), value: "0x0" };
    return Promise.all([
      provider.request({ method: "eth_estimateGas", params: [tx] }),
      provider.request({ method: "eth_gasPrice" }),
    ]).then(function (r) { return toBig(r[0]) * toBig(r[1]); }, function () { return null; });
  }
  function sendUsdt(provider, from, to, units) {
    return provider.request({
      method: "eth_sendTransaction",
      params: [{ from: from, to: C.usdt.address, data: transferData(to, units), value: "0x0" }],
    });
  }
  function waitReceipt(provider, hash, timeoutMs) {
    var end = Date.now() + (timeoutMs || 180000);
    function tick() {
      return provider.request({ method: "eth_getTransactionReceipt", params: [hash] }).catch(function () { return null; })
        .then(function (rc) {
          if (rc && rc.status) return rc;
          if (Date.now() > end) return null; // 時間切れ（送金そのものは届く可能性がある）
          return sleep(2000).then(tick);
        });
    }
    return tick();
  }
  // デモで本物のウォレットをつないだときの確認（署名だけ。送金もガス代もなし）
  function signDemo(provider, address, text) {
    var bytes = new TextEncoder().encode(text);
    var hex = "0x" + Array.prototype.map.call(bytes, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    return provider.request({ method: "personal_sign", params: [hex, address] });
  }

  /* ---------- スマホ：ウォレットのアプリで開き直す ---------- */
  var APPS = {
    metamask: { name: "MetaMask", link: function (u) { return "https://metamask.app.link/dapp/" + u.replace(/^https?:\/\//, ""); } },
    trust: { name: "Trust Wallet", link: function (u) { return "https://link.trustwallet.com/open_url?coin_id=20000714&url=" + encodeURIComponent(u); } },
    okx: {
      name: "OKX Wallet",
      link: function (u) {
        return "https://web3.okx.com/download?deeplink=" + encodeURIComponent("okx://wallet/dapp/url?dappUrl=" + encodeURIComponent(u));
      },
    },
  };
  function appLinks(url) {
    return (C.walletApps || []).filter(function (k) { return APPS[k]; }).map(function (k) {
      return { id: k, name: APPS[k].name, href: APPS[k].link(url) };
    });
  }

  // ウォレットのエラーを、お客様向けの言葉にする
  function explain(err) {
    var code = err && (err.code || (err.data && err.data.code));
    var msg = String((err && (err.shortMessage || err.message)) || "");
    if (code === 4001 || code === "ACTION_REJECTED" || /reject|denied|cancel/i.test(msg)) return "ウォレットで取り消されました。もう一度押すとやり直せます。";
    if (code === -32002) return "ウォレットの画面に確認が出ています。ウォレットを開いて操作してください。";
    if (/insufficient funds|gas/i.test(msg)) return "手数料（ガス代）の BNB が足りないようです。少し（0.0005 BNB 程度）入れてからお試しください。";
    return msg ? "うまくいきませんでした：" + msg : "うまくいきませんでした。もう一度お試しください。";
  }

  window.Wallet = {
    discover: discover,
    demoProvider: demoProvider,
    connect: connect,
    chainId: chainId,
    ensureChain: ensureChain,
    balances: balances,
    gasCost: gasCost,
    sendUsdt: sendUsdt,
    waitReceipt: waitReceipt,
    signDemo: signDemo,
    appLinks: appLinks,
    explain: explain,
    format: format,
    centsToUnits: centsToUnits,
    randomHex: randomHex,
    sleep: sleep,
  };
})();
