# MIST MINER 購入サイト

漢方素材とフレーバー素材のイラストが上から降ってきて、弾んだ瞬間に粒子へ砕け、その粒子が渦を巻きながら集まって対応するフレーバーの電子シーシャになります。完成後はそのまま購入へ進めます。
ビルド不要の静的サイトなので、`index.html` をブラウザで開くだけで動きます。公開時はフォルダごとサーバー（Netlify / Vercel / GitHub Pages / レンタルサーバーなど）に置いてください。

## 公開（GitHub Pages）

このサイトは GitHub の `Gitorix/mist-shop` リポジトリの `new/` フォルダに置いてあり、https://gitorix.github.io/mist-shop/new/ で公開されます。リポジトリ直下の旧ページ（https://gitorix.github.io/mist-shop/）はそのままです。
内容を変えたいときは、リポジトリの `new/config/site.config.js` を書き換えてコミットすれば、1〜2分で公開中のサイトに反映されます。
リポジトリ直下の `.nojekyll` は消さないでください（`_` で始まるファイルも配信されるようにするためのものです）。

- 新サイトを gitorix.github.io/mist-shop/ 本体にしたいとき: 旧ページの3ファイル（`index.html` / `hero.png` / `mist-character.png`）を `old/` などに移し、`new/` の中身をリポジトリ直下へ移します。
- 別のリポジトリで公開するとき: このフォルダの中身をリポジトリの一番上に置き、Settings → Pages で「Deploy from a branch」「main」「/(root)」を選びます。

## フォルダ構成

```
mist-site/
├── index.html                 ページの枠（基本的に触りません）
├── config/
│   └── site.config.js         ★内容はすべてここで変更します
└── assets/
    ├── css/style.css          見た目（色・フォントは冒頭の :root で変更）
    ├── js/hero-animation.js   降ってくる→弾んで粒子になる→集まって本体になる
    ├── js/roulette.js         フレーバーを楕円に並べて回すルーレット
    ├── js/main.js             設定を読み込んでページを組み立てる
    └── images/
        ├── ingredients/       素材の画像（漢方素材6種＋フレーバー素材7種）
        ├── products/          電子シーシャ本体の画像
        └── brand/             ロゴなど
```

## よくある変更（すべて `config/site.config.js`）

| やりたいこと | 書き換える場所 |
| --- | --- |
| 購入リンクを設定する | 各フレーバーの `buyUrl`（空のままだとボタンは「販売準備中」） |
| 価格を表示する | 各フレーバーの `price`（0 のままだと非表示） |
| フレーバーを追加・削除する | `flavors` の `{ ... }` を1つコピーして追加／削除 |
| 素材を追加する | `ingredients` に1行追加（キー名・名前・画像） |
| フレーバーに降らせる素材を変える | 各フレーバーの `ingredients: ["ginseng", "watermelon"]`（2〜3個） |
| キャッチコピーの画像（ロゴ文字） | `brand.taglineImage`（空にすると `brand.tagline` を文字で表示） |
| キャッチコピーなどの文言 | `brand` / `hero` / `lineup` / `botanicals` / `concept` / `purchase` |
| 最初に再生するフレーバー | `hero.featuredFlavorId` |
| 落ちる速さ・弾み方 | `hero.gravity` / `hero.bounciness` |
| 何回目のバウンドで粒子になるか | `hero.transformOnBounce` |
| 粒子が漂う時間・集まる時間 | `hero.swirlSeconds` / `hero.gatherSeconds` |
| 粒子の細かさ | `hero.particleDetail`（大きいほど細かく、重くなります） |
| ルーレットの自動回転・回る速さ | `lineup.autoRotate` / `lineup.intervalSeconds` / `lineup.spinSpeed` |
| 年齢確認を出す／出さない | `ageGate.enabled` |
| ロゴ画像を使う | `brand.logo` に画像パス |

## 画像の差し替え

1. 画像を **背景透過のPNGまたはWebP** で用意します。まわりの余白は切り詰めてください（粒子は画像をタイル状に切って作るので、余白が多いと絵が小さくなります）。素材は長辺 720px、本体は高さ 800px 程度で十分です。
2. 素材は `assets/images/ingredients/`、本体は `assets/images/products/` に置きます。
3. 同じファイル名で上書きすれば設定の変更は不要です。別名にした場合は `site.config.js` の `image` / `productImage` を書き換えます。

粒子の色と形は画像から自動で作られるので、画像を替えれば粒子も変わります。

## いま仮になっているもの

- 本体画像は「ミストミント-背景透過.png」を7色に色替えしたものです（元画像は `products/_original-mint.webp`）。フレーバーごとの正式な本体画像ができたら差し替えてください。
- 購入ボタンは、旧サイト（mist-shop）の「商品を購入する」と同じ https://metacarbon.net/#/index に飛びます。フレーバーごとの商品ページができたら各フレーバーの `buyUrl` を差し替えてください。
- 各フレーバーの説明文と素材の一言説明、価格、フッターのリンク先は未設定です。`site.config.js` 内の「※仮」「※未定」で検索できます。
