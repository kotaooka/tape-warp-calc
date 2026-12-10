# ボルトの形でテープの中央を 1 点で押す 実装計画

状態：進行中

- 仕様：SPEC.md（追加：ボルトの形でテープの中央を 1 点で押す（v1.6））
- 目的：板幅・板厚・ボルトからの距離を決めたとき、貼れる反りの上限と、それを平らに押し付けるのに要る力を同じ画面で出す
- 方針：圧着の方法に `press: 'point'` を足し、ボルトの形の隙間の判定だけを、帯に掛けた圧力の代わりに 1 点の力のたわみで行う。ほかの判定（応力・ひずみ・剥離）は変えない
- 作業前：テスト 857 件すべて合格

## 全体の制約
- 単位は mm・N・MPa。gf は入力のときだけ N に直す（1 gf = 0.00980665 N）
- 期待値は `tests/make_expected.py`（scipy の `solve_bvp`）と cantilever-calc の `forward()` から取る
- 画面の文は `t()` で囲み、`i18n/en.json` に訳を足す

## ファイル構成
| ファイル | 新規／変更 | 役割 |
|---|---|---|
| `js/warp.js` | 変更 | `press: 'point'`、入力 `P`・`Punit`、1 点の力のたわみ `pointDefl`、要る力 `Preq`・`PreqS`、解説の行 |
| `tests/make_expected.py` | 変更 | 片持ち梁の途中の集中荷重を `solve_bvp` で解く `point_cantilever`、`expected.json` の `point` |
| `tests/cantilever.js` | 新規 | cantilever-calc の `js/cantilever.js` の写し（照合用） |
| `tests/test.js` | 変更 | 1 点で押す形のテスト |
| `index.html`・`js/app.js` | 変更 | 圧着の方法のボタン、押す力と単位の入力、判定の表・参考の行・コピー、横から見た図と 3D の矢印 |
| `i18n/en.json` | 変更 | 訳 |
| `README.md`・`README.en.md`・`sw.js`・`docs/screenshots/` | 変更 | 説明・版・画像 |

## 作業 1：計算
対応する完了の条件：たわみと scipy の照合、cantilever-calc との照合、要る力でちょうど閉じる、ピン・既存の結果が変わらない、不正な入力・gf の換算
- [x] `make_expected.py` に `point_cantilever` を足し、`expected.json` を作り直す
- [x] 失敗するテストを書く → `node tests/test.js` で失敗を確かめる
- [x] `warp.js` を実装して全テストを通す
- [x] コミット

## 作業 2：画面
対応する完了の条件：保存、矢印、375・1280 px のライト・ダーク
- [x] ボタン・入力・表・図・コピーを足す
- [x] 訳を足して `node tools/make-en.js`・`node tools/check-en.js`
- [x] check-web とスクリーンショット
- [x] コミット

## 作業 3：説明と公開の準備
- [x] README（できること・計算の定義・計算の検証）、`sw.js` の版を v1.6.0 に
- [x] `docs/screenshots/` は新しいモードを写していないので撮り直さない（確認用に 320・375・1280 px × ライト・ダーク × 日英を別に撮った）
- [x] コミット

## 最後の確認
- [x] `node tools/make-en.js`・`node tests/test.js`・`python scripts/check-leaks.py .`
- [ ] qc-workbench-new-tool の `references/verify.md`
