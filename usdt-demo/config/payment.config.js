/* ==========================================================================
   USDT 決済（ウォレット接続）設定ファイル
   --------------------------------------------------------------------------
   支払いページ（checkout.html）と管理画面のデモ（admin.html）の設定です。
   商品・フレーバー・サイトの文言は config/site.config.js のままです。

   お支払いのしくみ
     購入者が支払いページでウォレット（MetaMask・Trust Wallet・OKX Wallet など）を
     接続し、ウォレットの確認画面で承認して USDT を支払います。
     接続したウォレットのアドレスは、名前・住所と一緒に注文に記録されます。
     受け取りは1つのアドレスだけです（server/Code.gs の receive.evm）。

   ★ いまは mode: "demo" です。お金は動きません。
     「デモ用ウォレット」なら、何も用意しなくても最後まで試せます。
     本物のウォレットを接続した場合も送金はせず、確認のための署名（無料）だけを求めます。
     デモの注文はこのブラウザの中だけに保存され、管理画面（admin.html）で見られます。

   本番にするとき
     1. ../server/Code.gs を Google スプレッドシートの Apps Script に設置する
        （受取アドレス・価格・通知先メールは Code.gs の CONFIG に書く。手順は ../README.md）
     2. 表示された URL（…/exec）を appsScriptUrl に貼る
     3. mode を "live" にする
   ========================================================================== */

window.MIST_PAY_CONFIG = {
  mode: "demo", // "demo" または "live"
  appsScriptUrl: "", // 例: "https://script.google.com/macros/s/xxxx/exec"

  /* ---------- 価格（USDT） ----------
     フレーバーの id ごとに決められます。書いていないものは default。
     ※ 実際の請求額は server/Code.gs の prices で決まります。同じ値にしてください。 */
  prices: {
    default: 30, // ※仮
    // "ginseng-peach": 32,
  },
  shippingFee: 0, // 送料（USDT）。0 なら「無料」と表示（Code.gs の shippingFee と同じに）
  maxQuantity: 10, // 1回に買える数の上限（Code.gs の maxQuantity と同じに）

  // 支払いに使うネットワーク（BNB Smart Chain）。ふだんは変更しません
  chain: {
    id: "bsc", // server/Code.gs の networks の id
    chainId: "0x38", // 56
    name: "BNB Smart Chain",
    standard: "BEP20",
    rpcUrls: ["https://bsc-dataseed.bnbchain.org"], // ウォレットにこのネットワークが入っていないときに追加する
    nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
    explorer: "https://bscscan.com",
  },
  usdt: { address: "0x55d398326f99059fF775485246999027B3197955", decimals: 18 },

  /* 本番の受取アドレスは server/Code.gs に書きます（注文を作るたびに Code.gs から送られてきます）。
     ここはデモで表示するダミーです */
  demoReceiveAddress: "0x0000000000000000000000000000000000DE0001",

  // デモ用ウォレット（架空）。残高もデモの値です
  demoWallet: { name: "デモ用ウォレット", address: "0x20506bdbd0f94827dc9eaed19273ea03684c44e0", usdt: 120, bnb: 0.02 },

  /* スマホの通常のブラウザ（Safari・Chrome）にはウォレットが入っていないため、
     ウォレットのアプリの中でこのページを開き直すボタンを出します。出すアプリと順番
     （"metamask" / "trust" / "okx"） */
  walletApps: ["metamask", "trust", "okx"],

  /* ---------- お届け先の入力 ---------- */
  checkout: {
    // お届け先メモ：使ったお届け先を購入者のブラウザに保存し、次からは選ぶだけで進めるようにする
    // （保存先は購入者のブラウザの中だけで、ショップには送られません。false にすると出しません）
    addressBook: true,
    addressBookMax: 10, // メモできる件数
    // mode: "demo" のとき、メモが空なら入力欄にこの見本を入れておく（入力なしで最後まで試せるように）
    demoSample: {
      name: "見本 太郎",
      email: "sample@example.com",
      phone: "090-0000-0000",
      postal: "100-0001",
      address: "東京都千代田区千代田1-1（見本）",
    },
    // 項目を減らすときは、Code.gs の requiredFields からも外してください
    fields: [
      { key: "name", label: "お名前", type: "text", required: true, autocomplete: "name" },
      { key: "phone", label: "電話番号", type: "tel", required: true, autocomplete: "tel" },
      { key: "postal", label: "郵便番号", type: "text", required: true, autocomplete: "postal-code", placeholder: "123-4567", inputmode: "numeric" },
      { key: "address", label: "住所", type: "text", required: true, autocomplete: "street-address" },
      { key: "email", label: "メールアドレス", type: "email", required: true, autocomplete: "email", note: "お支払いの確認と、発送のお知らせを送ります" },
    ],
  },

  /* ---------- 画面の文言 ---------- */
  text: {
    pageTitle: "USDTでお支払い",
    buyButton: "USDTで購入する",
    // 商品サイトのルーレットの「USDTで購入」ボタン（「円で購入」と並べます）
    usdtBanner: {
      kind: "USDT決済", // 読み上げ用の名前
      note: "ウォレットで支払う",
      short: "USDTで購入", // ボタンの文字
    },
    demoBanner: "デモサイトです。お金は動きません（ウォレットを接続しても送金はしません）。",
    // ステップ1の「用意するもの」。icon は wallet（ウォレット）・usdt（USDT）・bnb（BNB）。items: [] にすると出しません
    needs: {
      title: "用意するもの",
      items: [
        { icon: "wallet", title: "ウォレット", text: "MetaMask など" },
        { icon: "usdt", title: "USDT", text: "BNB Smart Chain のもの" },
        { icon: "bnb", title: "BNB", text: "手数料に、ごく少し" },
      ],
    },
    completeTitle: "お支払いが完了しました",
    completeBody: "ご注文ありがとうございます。お支払いに使ったウォレットは、ご注文と結びつけて記録しました。発送の準備ができしだいご連絡します。", // ※仮
    notes: [
      "20歳未満の方は使用しないでください。",
      "お支払いは BNB Smart Chain（BEP20）の USDT です。手数料（ガス代）として、ごく少しの BNB がかかります。",
      "暗号資産の価格変動にかかわらず、表示の USDT 金額でのお支払いとなります。", // ※仮
      "返品・返金の条件は特定商取引法に基づく表記をご確認ください。", // ※仮
    ],
  },
};
