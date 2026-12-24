/* ==========================================================================
   MIST 購入サイト 設定ファイル
   --------------------------------------------------------------------------
   サイトの内容（文言・フレーバー・成分・画像・価格・購入リンク）は
   すべてこのファイルで変更できます。HTML / CSS / JS を触る必要はありません。

   ・画像を差し替えるときは assets/images/ 以下に画像を置き、
     ここのパスを書き換えてください（PNG / WebP / SVG / JPG 可。
     成分・本体画像は「背景透過PNG」がおすすめです）。
   ・素材（降ってくるイラスト）は ingredients に登録し、flavors からキー名で使います。
   ・フレーバーを増やすときは flavors の { ... } を1つコピーして追加します。
   ・「※仮」と書いてある箇所は仮の内容です。正式な内容に置き換えてください。
   ========================================================================== */

window.MIST_CONFIG = {
  /* ---------- ブランド・共通 ---------- */
  brand: {
    name: "MIST MINER",
    sub: "MetaCarbon",
    series: "ヘルスブレス BOTANICAL SERIES",
    tagline: "香りを選ぶ。\n毎日を彩る。",
    // キャッチコピーを画像（ロゴ文字）で見せる場合のパス。空にすると上の tagline を文字で表示します
    // 画像のときも tagline の文字は検索エンジンと読み上げ用に使われます
    taglineImage: "assets/images/brand/tagline.webp",
    lead: "漢方発想のボタニカルフレーバー。気分とシーンで楽しむ、7つの香り。",
    logo: "", // ロゴ画像のパス（空ならテキストロゴを表示） 例: "assets/images/brand/logo.png"
    copyright: "© MetaCarbon",
  },

  /* ---------- ヒーロー（降ってくるアニメーション） ---------- */
  hero: {
    // 最初に表示するフレーバーの id（空なら一覧の先頭）
    featuredFlavorId: "ginseng-watermelon",
    // 全フレーバーを順番に自動再生するか
    autoplay: true,
    // 本体が完成してから次のフレーバーに移るまでの秒数
    holdSeconds: 4.5,
    // 何回目のバウンドで粒子になるか（1 = 最初に床に当たった瞬間）
    transformOnBounce: 1,
    // 落ちる速さ（大きいほど速い）と弾み方（0〜1）
    gravity: 2600,
    bounciness: 0.55,
    // 粒子が渦を巻いて漂う秒数 / 集まって本体になるまでの秒数
    swirlSeconds: 1.5,
    gatherSeconds: 2.0,
    // 粒子の細かさ（大きいほど細かいが重くなる。目安 24〜48）
    particleDetail: 36,
    eyebrow: "FLAVOR", // フレーバー名の上の小さな文字（パソコン）。うしろに「3 / 7」のような番号が付きます。"" にすると出しません
    ctaLabel: "このフレーバーを購入する",
    replayLabel: "もう一度見る",
    scrollHint: "SCROLL",
  },

  /* ---------- 香り選び（香りの地図） ----------
     choices には下の flavors の id を2つ指定します。
     profiles の x は左（甘め）から右（さっぱり）、y は上（シャキッと）から下（ほっこり）への位置（%）。
     香りから連想した編集上の目安です。機器や成分の測定値ではありません。
     imageNote は、選んだ香りの説明と購入ボタンのあいだに必ず出すことわり書きです（「|」は折り返してよい所）。 */
  guide: {
    imageNote: "あくまで、素材と香りのイメージです。|効果・効能をうたうものではありません。",
    moods: [
      { title: "すっきり切り替えたい", choices: ["maca-pepper-mint", "goji-lemon"] },
      { title: "甘い香りを楽しみたい", choices: ["licorice-grape", "ginseng-peach"] },
      { title: "みずみずしさがほしい", choices: ["ginseng-watermelon", "goji-aloe"] },
      { title: "ほっこりひと息つきたい", choices: ["monkfruit-greentea", "ginseng-peach"] },
    ],
    profiles: {
      "maca-pepper-mint": {
        x: 66, y: 20, accent: "スーッと涼しいミント",
        note: "ミントの清涼感に、マカとコショウのアクセント。柑橘の酸味より、すっと抜ける涼しさが好きな方に。",
      },
      "goji-lemon": {
        x: 76, y: 44, accent: "キュッと酸味のある柑橘",
        note: "小さな赤い枸杞の実に、レモンの鮮やかな香り。さっぱりとした柑橘の酸味が主役です。",
      },
      "licorice-grape": {
        x: 21, y: 75, accent: "熟したぶどうの濃い甘さ",
        note: "熟したぶどうを思わせる、ふくよかな香り。甘草のほのかな甘みが重なります。",
      },
      "ginseng-peach": {
        x: 30, y: 46, accent: "ふんわりやさしい桃の甘さ",
        note: "高麗人参に合わせたのは、白桃を思わせるやわらかな香り。ふわっと広がる果実の甘みが好みなら、この1本。",
      },
      "ginseng-watermelon": {
        x: 24, y: 21, accent: "果汁を感じるスイカの甘さ",
        note: "高麗人参と、切りたてのスイカを思わせる香り。果実の甘さも、みずみずしい軽さも楽しみたい方に。",
      },
      "goji-aloe": {
        x: 81, y: 71, accent: "すっきり軽いアロエ",
        note: "枸杞の実に、アロエの果肉を思わせるみずみずしさ。軽やかで、さっぱりとした香りです。",
      },
      "monkfruit-greentea": {
        x: 52, y: 77, accent: "まろやかな緑茶の香り",
        note: "緑茶の青々とした香りに、羅漢果のまろやかな甘みをひとさじ。果物とはひと味違う、やさしい組み合わせです。",
      },
    },
  },

  /* ---------- フレーバー一覧（楕円のルーレット） ---------- */
  lineup: {
    title: "7つのフレーバー",
    lead: "気になるフレーバーを選ぶと、てっぺんに回ってきます。",
    // 自動でゆっくり回すか（利用者がどれかを選んだ時点で止まります）
    autoRotate: true,
    // 自動で次のフレーバーへ進むまでの秒数
    intervalSeconds: 3.2,
    // 回る速さ（大きいほど速く、小さいほどゆったり）
    spinSpeed: 5,
    buyLabel: "購入へ", // USDT決済の設定がないときだけ使います（あるときは「円で購入」「USDTで購入」の2つのボタンになります）
    seeLabel: "変身を見る",
    // てっぺんのフレーバー名の右上に出すしるし（"" にすると出しません）
    currentLabel: "選択中",
  },

  /* ---------- 素材紹介セクション ---------- */
  botanicals: {
    title: "13の素材",
    lead: "漢方発想の素材と、香りの素材。2つが出会って、ひとつのフレーバーになります。", // ※仮
    hint: "小さな本体を押すと、その素材のフレーバーを選べます。", // "" にすると出しません
    kampoLabel: "漢方素材",
    flavorLabel: "フレーバー素材",
  },

  /* ---------- コンセプト ---------- */
  concept: {
    title: "漢方発想の素材を、\n香りで楽しむ。",
    body:
      "MIST MINER ヘルスブレスは、甘草・枸杞・高麗人参・マカ・羅漢果といった" +
      "漢方発想の素材をフレーバーに取り入れたボタニカルシリーズです。", // ※仮
    // icon: 見出しの上の小さな絵。zero（ゼロ）・flavors（フレーバーの色の点）・usb（充電）・app（アプリ）。書かなければ出しません
    points: [
      { icon: "zero", title: "ニコチン 0", text: "ニコチンを含みません。" },
      { icon: "flavors", title: "7 FLAVORS", text: "気分とシーンで選べる7つの香り。" },
      { icon: "usb", title: "Type-C 充電", text: "USB Type-Cで充電できます。" },
      { icon: "app", title: "MISTアプリ連携", text: "MISTアプリとつながる、DePIN体験。" },
    ],
    footnote: "※画像は開発中のイメージです。配合・仕様・表示内容は最終確認前です。アプリの対応状況・利用条件は販売店にご確認ください。",
  },

  /* ---------- ことばの説明 ----------
     コンセプト欄の文中に term の言葉があると、その言葉がリンクになり、押すと説明が開きます。
     term    : 文中で探す言葉（大文字・小文字も同じに書く）
     title   : 説明の見出し
     lead    : ひとことで言うと
     picture : たとえの絵（不要なら書かない）。上の段に身近なもの、いちばん下の段にこの言葉を置いて見比べます
               name  : 段の名前（例: 太陽光パネル）
               steps : [アイコン, 短い言葉] を3つ。左から右へ読みます（1つ7文字ほどまで）
               アイコン: solar（太陽光パネル）・bolt（電気）・yen（お金）・device（機器）・signal（通信・データ）・coin（報酬）
     steps   : しくみを3つの短い言葉で（[見出し, 説明] の組。横に並ぶので説明は15文字ほどまで。不要なら書かない）
     body    : このサイト（商品）との関係
     note    : 小さな注意書き
   ------------------------------------------------------------- */
  glossary: [
    {
      term: "DePIN",
      title: "DePIN（ディーピン）とは？",
      lead: "ざっくり言えば、「屋根の太陽光パネル」のデータ版です。",
      picture: [
        { name: "太陽光パネル", steps: [["solar", "屋根のパネルで"], ["bolt", "電気を出すと"], ["yen", "お金が入る"]] },
        { name: "DePIN", steps: [["device", "手元の機器で"], ["signal", "データを出すと"], ["coin", "報酬につながる"]] },
      ],
      body: "MIST MINER は、MISTアプリとつなぐと、この DePIN のしくみを体験できます。", // ※仮（アプリの内容が決まったら書き換え）
      note: "報酬はトークンで受け取るしくみが一般的ですが、お約束するものではありません。アプリの対応状況・利用条件は販売店にご確認ください。",
    },
  ],

  /* ---------- 素材（降ってくるイラスト）----------
     ここに登録した素材を、下の flavors から「キー名」で呼び出します。
     キー名      : 英数字の識別子（例: ginseng）
     name        : 表示名
     nameEn      : 英字表記
     kind        : "kampo"（漢方素材）または "flavor"（フレーバー素材）
     image       : 背景透過の画像（余白を切り詰めたものがきれいに動きます）
     thumb       : 上の画像を小さくしたもの（長いほうが360pxほど）。スマホや小さな表示ではこちらを使って軽くします。
                   image を差し替えたら thumb も差し替えてください（書かなければ image を使います）
     note        : 一言説明
   ------------------------------------------------------------- */
  ingredients: {
    licorice: { name: "甘草", nameEn: "LICORICE", kind: "kampo", image: "assets/images/ingredients/licorice.webp", thumb: "assets/images/ingredients/small/licorice.webp", note: "ほのかな甘みを持つ根。" },
    goji: { name: "枸杞", nameEn: "GOJI", kind: "kampo", image: "assets/images/ingredients/goji.webp", thumb: "assets/images/ingredients/small/goji.webp", note: "赤く小さな実。" },
    ginseng: { name: "高麗人参", nameEn: "GINSENG", kind: "kampo", image: "assets/images/ingredients/ginseng.webp", thumb: "assets/images/ingredients/small/ginseng.webp", note: "古くから親しまれてきた根。" },
    maca: { name: "マカ", nameEn: "MACA", kind: "kampo", image: "assets/images/ingredients/maca.webp", thumb: "assets/images/ingredients/small/maca.webp", note: "アンデス原産の根菜。" },
    pepper: { name: "コショウ", nameEn: "BLACK PEPPER", kind: "kampo", image: "assets/images/ingredients/pepper.webp", thumb: "assets/images/ingredients/small/pepper.webp", note: "ぴりっとしたスパイス。" },
    monkfruit: { name: "羅漢果", nameEn: "MONK FRUIT", kind: "kampo", image: "assets/images/ingredients/monkfruit.webp", thumb: "assets/images/ingredients/small/monkfruit.webp", note: "やさしい甘みの果実。" },
    mint: { name: "ミント", nameEn: "MINT", kind: "flavor", image: "assets/images/ingredients/mint.webp", thumb: "assets/images/ingredients/small/mint.webp", note: "すっきりとした清涼感。" },
    greentea: { name: "グリーンティー", nameEn: "GREEN TEA", kind: "flavor", image: "assets/images/ingredients/greentea.webp", thumb: "assets/images/ingredients/small/greentea.webp", note: "茶葉のさわやかな香り。" },
    aloe: { name: "アロエ", nameEn: "ALOE", kind: "flavor", image: "assets/images/ingredients/aloe.webp", thumb: "assets/images/ingredients/small/aloe.webp", note: "みずみずしい果肉。" },
    grape: { name: "グレープ", nameEn: "GRAPE", kind: "flavor", image: "assets/images/ingredients/grape.webp", thumb: "assets/images/ingredients/small/grape.webp", note: "芳醇な甘い香り。" },
    lemon: { name: "レモン", nameEn: "LEMON", kind: "flavor", image: "assets/images/ingredients/lemon.webp", thumb: "assets/images/ingredients/small/lemon.webp", note: "爽やかな酸味の香り。" },
    watermelon: { name: "ウォーターメロン", nameEn: "WATERMELON", kind: "flavor", image: "assets/images/ingredients/watermelon.webp", thumb: "assets/images/ingredients/small/watermelon.webp", note: "みずみずしい甘さ。" },
    peach: { name: "ピーチ", nameEn: "PEACH", kind: "flavor", image: "assets/images/ingredients/peach.webp", thumb: "assets/images/ingredients/small/peach.webp", note: "やわらかな甘い香り。" },
  },

  /* ---------- フレーバー一覧 ----------
     id            : 英数字の識別子
     name / nameEn : 表示名 / 英字表記
     isNew         : true で NEW バッジを表示
     color         : テーマカラー（粒子の光・ボタン・背景に使用）
     description   : 説明文
     productImage  : 電子シーシャ本体の画像（背景透過）
     ingredients   : 降ってくる素材のキー名（上の ingredients から選ぶ。2〜3個）
                     この素材が落ちて弾み、粒子になって集まり、本体になります
     price         : 価格（数値・税込）。0 のときは表示しません
     buyUrl        : 購入ボタンのリンク先。空のときは「販売準備中」になります
   ------------------------------------------------------------- */
  flavors: [
    {
      id: "licorice-grape",
      name: "甘草グレープ",
      nameEn: "LICORICE GRAPE",
      isNew: false,
      color: "#7446c4",
      description: "甘草のやさしい甘みに、みずみずしいグレープの香り。", // ※仮
      productImage: "assets/images/products/licorice-grape.webp", // ミント本体の画像を色替えしたもの
      ingredients: ["licorice", "grape"],
      price: 0, // ※未定
      buyUrl: "https://metacarbon.net/#/index", // 旧サイト（mist-shop）の「商品を購入する」と同じリンク先。フレーバー別の商品ページができたら差し替え
    },
    {
      id: "goji-lemon",
      name: "枸杞レモン",
      nameEn: "GOJI LEMON",
      isNew: false,
      color: "#e3ad0c",
      description: "枸杞の実に、爽やかなレモンを合わせた香り。", // ※仮
      productImage: "assets/images/products/goji-lemon.webp", // ミント本体の画像を色替えしたもの
      ingredients: ["goji", "lemon"],
      price: 0, // ※未定
      buyUrl: "https://metacarbon.net/#/index", // 旧サイト（mist-shop）の「商品を購入する」と同じリンク先。フレーバー別の商品ページができたら差し替え
    },
    {
      id: "ginseng-watermelon",
      name: "高麗人参ウォーターメロン",
      nameEn: "GINSENG WATERMELON",
      isNew: false,
      color: "#e0303b",
      description: "高麗人参に、みずみずしいスイカの香り。", // ※仮
      productImage: "assets/images/products/ginseng-watermelon.webp", // ミント本体の画像を色替えしたもの
      ingredients: ["ginseng", "watermelon"],
      price: 0, // ※未定
      buyUrl: "https://metacarbon.net/#/index", // 旧サイト（mist-shop）の「商品を購入する」と同じリンク先。フレーバー別の商品ページができたら差し替え
    },
    {
      id: "maca-pepper-mint",
      name: "マカ・コショウミント",
      nameEn: "MACA PEPPER MINT",
      isNew: false,
      color: "#35aee8",
      description: "マカとコショウのアクセントに、すっきりとしたミント。", // ※仮
      productImage: "assets/images/products/maca-pepper-mint.webp", // ミント本体の画像を色替えしたもの
      ingredients: ["maca", "pepper", "mint"],
      price: 0, // ※未定
      buyUrl: "https://metacarbon.net/#/index", // 旧サイト（mist-shop）の「商品を購入する」と同じリンク先。フレーバー別の商品ページができたら差し替え
    },
    {
      id: "monkfruit-greentea",
      name: "羅漢果グリーンティー",
      nameEn: "MONK FRUIT GREEN TEA",
      isNew: false,
      color: "#7f8f43", // くすんだ抹茶色
      description: "羅漢果のまろやかな甘みに、緑茶の香り。", // ※仮
      productImage: "assets/images/products/monkfruit-greentea.webp", // ミント本体の画像を色替えしたもの
      ingredients: ["monkfruit", "greentea"],
      price: 0, // ※未定
      buyUrl: "https://metacarbon.net/#/index", // 旧サイト（mist-shop）の「商品を購入する」と同じリンク先。フレーバー別の商品ページができたら差し替え
    },
    {
      id: "goji-aloe",
      name: "枸杞アロエ",
      nameEn: "GOJI ALOE",
      isNew: false,
      color: "#17a07c",
      description: "枸杞の実に、みずみずしいアロエの香り。", // ※仮
      productImage: "assets/images/products/goji-aloe.webp", // ミント本体の画像を色替えしたもの
      ingredients: ["goji", "aloe"],
      price: 0, // ※未定
      buyUrl: "https://metacarbon.net/#/index", // 旧サイト（mist-shop）の「商品を購入する」と同じリンク先。フレーバー別の商品ページができたら差し替え
    },
    {
      id: "ginseng-peach",
      name: "高麗人参ピーチ",
      nameEn: "GINSENG PEACH",
      isNew: false,
      color: "#ee7480",
      description: "高麗人参に、やわらかなピーチの香り。", // ※仮
      productImage: "assets/images/products/ginseng-peach.webp", // ミント本体の画像を色替えしたもの
      ingredients: ["ginseng", "peach"],
      price: 0, // ※未定
      buyUrl: "https://metacarbon.net/#/index", // 旧サイト（mist-shop）の「商品を購入する」と同じリンク先。フレーバー別の商品ページができたら差し替え
    },
  ],

  /* ---------- 購入 ----------
     購入ボタンはルーレットの中にあります。上の「購入する」とヒーローの「このフレーバーを購入する」を押すと、
     ルーレットへ移って、そのフレーバーの購入ボタンが弾みます。
     USDT決済（payment.config.js）があるときは「円で購入」「USDTで購入」の2つ、ないときは「購入へ」を出します */
  purchase: {
    comingSoonLabel: "販売準備中", // 購入リンク（buyUrl）がまだないフレーバーのボタン
    currency: "¥",
    taxLabel: "（税込）",
    // 円決済の行き先（フレーバーの buyUrl）に ?qty=1 を付けるか
    enableQuantity: true,
    // 円決済の行き先（公式ストアなど）を新しいタブで開くか
    openInNewTab: true,
    // 円決済のボタン：フレーバーの buyUrl（公式ストアなど）へ進みます。価格は flavors の price（0 なら出しません）
    yen: {
      kind: "円決済", // 読み上げ用の名前
      note: "公式ストアで購入", // 読み上げ用の説明
      short: "円で購入", // ルーレットのボタン
    },
    // ルーレットの下に小さく出す注意書き（[] にすると出しません）
    notes: [
      "20歳未満の方は使用しないでください。",
      "円決済は、公式ストア（別サイト）でのお手続きになります。", // ※仮
      "USDT決済は、MetaMask・Trust Wallet・OKX Wallet などのウォレットをつないで支払います（BNB Smart Chain／BEP20。手数料としてごく少しの BNB が必要です）。",
    ],
  },

  /* ---------- 年齢確認 ---------- */
  ageGate: {
    enabled: true,
    message: "当サイトは20歳以上の方を対象としています。\nあなたは20歳以上ですか？",
    yesLabel: "はい",
    noLabel: "いいえ",
    noRedirectUrl: "https://www.google.com/",
  },

  /* ---------- フッターリンク ---------- */
  footerLinks: [
    { label: "特定商取引法に基づく表記", url: "#" }, // ※仮
    { label: "プライバシーポリシー", url: "#" }, // ※仮
    { label: "お問い合わせ", url: "#" }, // ※仮
  ],
};
