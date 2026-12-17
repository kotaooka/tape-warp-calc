# 開発者向け情報（tape-warp-calc）

利用者向けの説明は [README.md](../README.md)、仕様は [SPEC.md](../SPEC.md) にあります。

## ファイル構成

```
index.html             画面（スタイルを含む）。日本語版
en/index.html          英語版の画面。tools/make-en.js が index.html と i18n/en.json から作る（手で直さない）
i18n/en.json           英語の訳（日本語の文 → 英語の文の辞書）
js/i18n.js             画面の文を <html lang> に合わせて訳す I18N.t()。{0} などに値を差し込む
js/i18n-en.js          英語の辞書（window.I18N_EN）。tools/make-en.js が作る（手で直さない）
js/tape-data.js        GT7100 の品番・厚さ・180° 剥離・せん断の表、樹脂の代表値、許容応力の選択肢。Node でも読み込み可
js/warp.js             計算（曲げ剛性、2 枚の梁を Winkler 床でつないだ戻りの解、隙間、判定と上限、例の値）。Node でも読み込み可
js/app.js              画面処理（入力、判定の表、横から見た図と再生、許容域の図、伸びの分布、テーマ、入力の保存、Service Worker の登録）
sw.js                  オフライン用のキャッシュ処理（Service Worker）
manifest.webmanifest   アプリとして追加するための設定
og.png / og-en.png     SNS 共有用の画像（tools/make_og.py で作る。英語は --en）
README.en.md           英語の README
icons/                 アプリアイコン（tools/make_icons.py で作る）
docs/screenshots/      README 用のスクリーンショット（tools/screenshots.py で撮る）
tests/test.js          検算テスト
tests/make_expected.py 独立した実装（scipy の solve_bvp）で期待値 tests/expected.json を作る
tests/cantilever.js    cantilever-calc（片持ち梁のたわみ計算）の js/cantilever.js の写し。1 点で押す形の照合に使う
scripts/               漏れの検査（check-leaks.py）と画面の自動検査（check-web.mjs）
design/                合意したデザイン案
.github/workflows/     push 時の自動テストとセキュリティ検査
```

## 更新して公開するとき

- GitHub Pages は main ブランチのルートを公開しています
- 公開しているファイルを変えたら `sw.js` の `VERSION` を上げる。新しいファイルは `ASSETS` に足す

## 英語版

- 画面の文を変えたら、`i18n/en.json` に訳を足して `node tools/make-en.js` を実行する。訳が無い文があると、一覧を出して終了コード 1 で止まる
- `js/` の画面の文は `t('日本語の文')` で囲む。値は `t('隙間 {0} mm', x)` のように `{0}` で差し込む（テンプレート文字列に日本語を直接書かない）。`js/warp.js` の解説の表の文も同じ（Node では差し込みだけ行う）。材質・試験条件などの名前は `js/tape-data.js` に日本語で置き、画面に出すときに `t()` で訳す
- `index.html` の文は、`<b>`・`<sub>`・`<strong>`・`<tspan>` などを中に含む段落（p・li・td・label・SVG の text など）は中身を丸ごと 1 つの文として辞書に置く（タグごと訳す）。それ以外は文字の部分ごと
- 英語は数値と単位の間を空け（`20 °C`）、生成のときに改行しない空白（U+00A0）に置き換える。英語版では数値に桁区切りを入れない（`app.js` の `loc`）
- `node tests/test.js` が、訳の漏れ・使っていない訳・生成したファイルの食い違い・英語版に残った日本語・`{0}` の不一致を確かめる
- 画面の動作は `node tools/check-en.js`（Playwright）で確かめる。日本語版と英語版に同じ入力（正常・境界・不正）を入れて数値が一致すること、全部の選択肢・反りの形・圧着の方法・図の見せ方・貼る流れ・ボタン・解説タブのあとで英語版に日本語が残らないこと、言語のリンク、コンソールのエラー

## テスト

```
node tests/test.js    # 不一致があれば終了コード 1
```

期待値を作り直すとき（計算の条件を足したときだけ）：

```
pip install numpy scipy
python tests/make_expected.py
```

## 実装のメモ

- **単位**：長さ mm、力 N、応力・弾性率 MPa（N/mm²）。画面では応力を kPa、伸びを µm、剥離エネルギーを J/m²（= N/mm × 1000）で出す。180° 剥離強さは N/cm なので 10 で割って N/mm にする
- **戻りの解**（`springback`）：相対の開き u(x) を対称解 C1·cosh βx·cos βx + C2·sinh βx·sin βx とし、x = L/2 で u'' = κ0、u''' = 0 の 2 元連立で C1・C2 を出す。βL が大きいと cosh があふれるので、cosh βx・sinh βx を cosh(βL/2) で割った形（指数の差）で計算する
- **片端だけ反る形**（`springbackCurl`）：区間ごとに一定の元の曲率を持つ梁を `piecewise` で解く。各区間の解を、左端から減る e^(−βτ)(cos βτ, sin βτ) と右端から減る e^(βτ)(cos βτ, sin βτ)（τ は区間の端からの距離）の 4 つの組み合わせで表すので、βL が大きくてもあふれない。両端で u'' = κ、u''' = 0、境目で u・u'・u''' が連続、u'' が曲率の差だけ跳ぶ条件を、部分ピボットのガウスの消去で解く。反った端は x = +L/2
- **片端ボルト＋横向き**（`springbackBolt`）：`piecewise` に区間ごとの床の有無 `fnd` と左端の条件 `left`（'clamp'：u = u' = 0、'pin'：u = 0・u'' = κ）を渡す。床の無い区間は多項式 1, τ, τ², τ³（τ は区間の長さで割った値）で表す。ボルトは x = −L/2、テープの帯は [L/2 − e − b, L/2 − e]。帯の中の最大・最小は 4000 分割のあと三分探索で詰める。隙間は `boltGap`（帯だけに q = p·ℓ を掛けた片持ち梁の、縁の位置のたわみ）。`dist` は全長の点に `tape` の印を付け、帯の中を 60 分割で足す（横から見た図・3D は全長、分布の図は帯の中だけを使う）。期待値は `tests/make_expected.py` の `bolt_beams`（solve_ivp の射撃法、lstsq で残差を確かめる）
- **テープの中央を 1 点で押す**（`press: 'point'`、片端ボルトだけ）：押す力は `push` と `pushUnit`（'N'・'gf'。gf は `GF` = 0.00980665 を掛けて N にする）。押す点はボルトから x_c = L − e − b/2。`pointDefl(x, xc)` は EI = 1 の片持ち梁の途中に力 1 を掛けたたわみ。縁ごとに 1 N あたり閉じられる量（押すのは部品 A だけなので板 w/EI_A。テープの縮みは足さない）で元の隙間を割り、大きい方を `pushNeed`（反りの合計 1 mm を閉じる力）とする。`Preq` = pushNeed × 反りの合計、`PreqS` = pushNeed × 応力・ひずみ・剥離で決まる上限 `S0`。ピンでは隙間を判定せず、どれも null。期待値は `tests/make_expected.py` の `point_cantilever`（solve_bvp で押す点の前後を 8 つの状態で解く）と、`tests/cantilever.js` の `forward()`
- **圧着の図**（`pressed`）：ボルトの形のローラー・1 点だけにある、部品ごとの押し下げ量の関数 A(x)・B(x) と、閉じたか `closed`。力は隙間がちょうど閉じる大きさで止める。ほかの形は null で、図は平らに描く。`js/view3d.js` の `layout` が、貼る前 → 押した形 → 離したあとを補間し、ボルトの形では板が重ならず枠に収まるように反り・伸びの倍率（Xw・Xu）を抑え、テープの厚さだけ別の倍率（Xh）で描く。押す道具 `tool` と裏の台 `base` は側面図と 3D（body 'P'・'S'）で同じ位置を使う
- **圧着の注意**：`pressure`（テープに掛かる圧力の目安。1 点なら (P − P_要)/(ℓ·b)、ローラーなら p·(1 − 反りの合計/閉じられる反りの合計)）が 100 kPa の 95% に足りないと `pressRec`、板の中ほどが近づく量 `pressSag`（押している間）・`freeSag`（離したあと）がテープの厚さを超えると注意を出す。反りの合計が R を超えると `overRange`。どれも判定は変えない。ピンでは押す力・圧着圧力を読まない（`push`・`pressure` は null）
- **端の引張の合計**（`tension`）：反った端から内側へ 4000 分割で伸びが 0 になる所を探し、二分法で詰めてから、シンプソン則（2000 分割）で伸びを積分する
- **内側の最小**：u を 4000 分割で探してから三分探索で詰める。中央に隙間ができる向きの引張は、この最小値の符号を変えたもの
- **向き**：u'' = κ0 > 0 は、2 枚が中央で当たり両端が開く向き。端の u が正（引張）になる。横から見た図も、貼る前は両端に隙間ができる形で描く
- **上限 S と S_剥**：単位の反り（δA + δB = 1 mm）で一度解き、応力・ひずみ・剥離の力・隙間は比例、剥離エネルギーは 2 乗に比例するとして各上限を出す。S_剥 = min(剥離の力, 剥離エネルギー, 隙間)、S = 全部の最小
- **剥離の力**（`peelForce`）：q = k_s·∫u⁺dx（N/mm）。∫u⁺dx は `tension` の積分（ボルトの形は帯の中の正の部分）で、引張の合計 F を b（ボルトの形は ℓ）で割った値と同じ。許容は `peelAllow` = P/10/安全率
- **総合判定**（`level`）：'gap'（隙間が閉じない）→ 'peel'（剥離の力か剥離エネルギーが超える）→ 'try'（応力かひずみが超える）→ 'ok' の順に見る。`ok` は `level === 'ok'`。期待値は `tests/make_expected.py` の `tint`（scipy の解を 20001 点の台形則で積分）
- **剛体**：1/EI = 0。2 枚とも剛体はエラー
- **入力の保存**：localStorage のキー `tape-warp-calc-inputs`。読み書きはすべて try/catch で囲み、保存できない環境でも動く
- **テーマ**：QC Workbench の全ツールで共通のキー `qc-workbench-theme`

## コードの根拠（規格・資料）

- 品番・厚さ・剥離・せん断：3M Acrylic Foam Tape GT7100 Series Technical Data Sheet（2025 年 12 月版）p.1〜3
- 静荷重 57 cm²/kg（1.7 kPa）・動荷重 12 lb/in²（85 kPa）：3M VHB Tape 4941 の TDS（2022 年 10 月版）p.4
- 圧着圧力 15 psi（100 kPa）：同 p.3。硬い面どうしではその 2〜3 倍の力が要ることがあると書かれている
- 硬い材料どうしは 45 mil（1.1 mm）以上：同 p.4（平面度が普通の硬い材料を貼るとき）
- フォームの弾性率の既定 0.4 MPa：3M「アクリルフォームテープ GT7100 シリーズ」日本語版 TDS（GT71-J-1、2014-10）p.2 の「圧縮荷重」のグラフ。GT7112 を 25 × 25 mm で約 10 mm に重ね、毎分 10 mm で厚さの 25% を縮めたときの荷重が 23°C で約 0.10 MPa（5°C で約 0.12 MPa）。0.10 ÷ 0.25 = 0.4 MPa を割線弾性率とした。この TDS の表の値（厚さ・剥離・せん断の 204 値）は英語版（2025-12）と同じ
- 参考（初版の既定 1.0 MPa の根拠）：3M「VHB Tapes Technical Data」2011 p.7（4941 系 G = 0.3 MPa）、Salmon ほか 2013 PSTC Table 1（G23F の Prony 級数）、Hennage 2004 Fig. 4.3-1
- 弾性床上の梁：M. Hetényi「Beams on Elastic Foundation」（半無限梁の端のモーメント）
- 隙間の閉じられる量：等分布荷重を受ける片持ち梁の先端のたわみ qa⁴/(8EI)（材料力学の教科書の公式）の 2 枚分。テープの縮みは、板がテープに当たったあとに起きるので足さない
- 片端ボルトの形：途中の範囲 [s1, s2] だけに等分布荷重 q を受ける片持ち梁の任意の点のたわみは、集中荷重の公式 y = P·s²(3x − s)/(6EI)（s ≤ x）、P·x²(3s − x)/(6EI)（s > x）（Roark's Formulas for Stress and Strain の片持ち梁の表、材料力学の教科書の公式）を荷重の範囲で積分したもの。固定（u = u′ = 0）とピン（u = 0、曲げモーメント 0）の境界条件、縁の応力の目安 6M/(ℓb²)（長方形断面の断面係数 ℓb²/6 で M を割ったもの）も同じく教科書の公式。反りの形をボルトの所で接線が平らな片持ちの形（端の隙間 4δ）とみなすのはこのツールの仮定（SPEC.md）
- 1 gf = 0.00980665 N：標準重力加速度 9.80665 m/s²（第 3 回国際度量衡総会 1901 年の定義値）
- 剥離の力の判定：端の引張の合計を幅で割った q を、180° 剥離試験の幅あたりの力（剥離強さ P）と同じものとみなして P/10/安全率 と比べるのは、このツールの仮定（SPEC.md v1.7）。剥離試験は速い試験なので、長く掛かる戻り力には甘い側の目安で、△ と ✕ の境に使う
- 剥離に要るエネルギー G_c = 2P：剥離角 θ の剥離試験のエネルギー解放率 G = P(1 − cos θ)（Kendall 1975）で θ = 180° としたもの
- 樹脂の弾性率（ISO 527、23°C）：
  - PC 2400：Covestro Makrolon 2405（https://protolabs.com/media/t1on53hr/makrolon-2405.pdf）
  - PMMA 3300：Röhm PLEXIGLAS 8N（https://www.ledil.com/wp-content/uploads/2020/09/PLEXIGLAS®-8N.pdf）
  - PC/ABS 2350：Covestro Bayblend T65 XF（https://www.protolabs.com/media/y5hnhojw/bayblend_t65_xf_iso_en.pdf）
  - PA6 1200（吸湿後）：BASF Ultramid B3S、Produkt Information 09/2016 p.2（https://okw.com/de/media/befe7b10-0fdb-11e3-959e-0050568225d7）
  - POM 2700：BASF Ultraform N2320 003 LEV AT（https://download.basf.com/p1/8a8082587fd4b608017fd63bc2aa5329/en/ULTRAFORM%25C2%25AE_N2320_003_LEV_AT）
  - PBT 2500：BASF Ultradur B 4500（https://download.basf.com/p1/8a8081c57fd4b609017fd66449853d71/en/ULTRADUR%25C2%25AE_B4500）
  - ABS 2300：INEOS Styrolution Terluran GP-22（https://protolabs.com/media/wyxjrany/terluran-gp-22.pdf）
  - PP 1400：LyondellBasell Moplen HP500N（販売店の資料：https://juyuans.com/wp-content/uploads/2024/06/PP-HP500N_TDS.pdf）
  - PS 3300：INEOS Styrolution PS 158N/L（販売店に置かれた写し：https://sushengpolymer.com/media/pdf/6F389a_Styrolution-PS-158N-L.pdf）
  - 硬質 PVC 3000：Röchling Trovidur EC N（https://www.roechling.com/fileadmin/assets/Technisches%20Datenblatt%20Trovidur%C2%AE%20EC%20N%20wei%C3%9F%20590993%20DE.pdf）
- 樹脂のポアソン比：
  - PC 0.37・ABS 0.35・PA6 0.39・POM 0.35・PS 0.35：Professional Plastics「Mechanical Properties of Plastic Materials」（https://www.professionalplastics.com/professionalplastics/content/downloads/MechanicalPropertiesofPlastics.pdf）
  - PMMA 0.37：Evonik PLEXIGLAS GS/XT Technical Information 2011 p.4
  - PBT 0.39・PP 0.42・硬質 PVC 0.38・PC/ABS 0.37：出典の無い一般的な値。曲げ剛性への影響は 1/(1−ν²) で数 % 以内

## ツールの使い方

### `tools/screenshots.py`

```
pip install playwright pillow && python -m playwright install chromium
npm pack @fontsource/biz-udpgothic @fontsource/ibm-plex-mono  → 展開したフォルダを FONT_DIR（既定 fonts/）に置く
python tools/screenshots.py [FONT_DIR]
```

- Python は 3.11 以上。スクリプトが一時的な HTTP サーバーを立ててページを開き、Google Fonts への要求を FONT_DIR のフォントで返す
- 日本語版のあとに英語版（`en-*.png`）も撮る

### `tools/make_og.py`・`tools/make_icons.py`

```
python tools/make_og.py [TTF のフォルダ]        # og.png
python tools/make_og.py --en [TTF のフォルダ]   # og-en.png
python tools/make_icons.py
```

- og.png は 1200×630、地の色 #1d5c96。字体は BIZ UDPゴシック（Windows に入っていれば指定は要らない）
