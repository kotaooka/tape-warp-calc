# 判定を 3 段階にする 実装計画

状態：進行中

- 仕様：SPEC.md（追加：判定を 3 段階にする（v1.7））
- 目的：静荷重の目安（安全側）と剥離強さ（剥がれ側）を両端に置き、総合判定を ○ 貼れます／△ 試作で確かめる／✕ 剥がれるおそれ（✕ 隙間が閉じない）の 3 段階にする
- 方針：計算は `js/warp.js` の `analyze()` に剥離の力 q = k_s·∫u⁺dx と、段ごとの上限 S・S_剥、総合の段 `level` を足す。今の `ok`（○✕）は `level === 'ok'` と同じ意味で残し、画面とテストは `level` を使う。期待値は `tests/make_expected.py`（scipy）の解を積分した値と、半無限梁の閉じた式

## 全体の制約
- 期待値は Claude の計算でなく、閉じた式か scipy の独立した解から取る（CLAUDE.md）
- 画面の文は `t()` で囲み、`i18n/en.json` に訳を足して `node tools/make-en.js`
- 公開ファイルを変えたら `sw.js` の `VERSION` を v1.7.0 に上げる

## ファイル構成
| ファイル | 新規／変更 | 役割 |
|---|---|---|
| `tests/make_expected.py` | 変更 | 弓なり・片端・ボルトの各例で ∫u⁺dx（`tint`）を出す |
| `tests/expected.json` | 変更 | 上の出力 |
| `tests/test.js` | 変更 | 剥離の力・上限・3 段階の境目のテスト |
| `js/warp.js` | 変更 | 剥離の力・S_剥・level、解説の表の行 |
| `js/app.js` | 変更 | 上の帯・判定の表・許容域の図・横から見た図の色・コピー・動荷重の注意 |
| `index.html` | 変更 | 凡例・解説の「5. 判定」「6. 上限」、注意の色のスタイル |
| `i18n/en.json`・`en/`・`js/i18n-en.js` | 変更 | 英語版 |
| `README.md`・`README.en.md` | 変更 | できること・計算の定義・計算の検証 |
| `sw.js` | 変更 | VERSION |

## 作業 1：剥離の力と 3 段階の判定（計算）

対応する完了の条件：SPEC.md v1.7 の表の 1〜5 行

- [x] `tests/make_expected.py` に ∫u⁺dx を足し、`tests/expected.json` を作り直す
- [x] 失敗するテストを書く：伸びの積分を scipy・閉じた式と照合、剥離の力 = k_s·∫u⁺dx、許容 = P/10/安全率、S_剥・S、例は △、境目 ±1%、隙間が閉じないと gap、平板・ピン
- [x] 実行して失敗を確かめる：`node tests/test.js`
- [x] `analyze()` に `peelForce`・`peelAllow`・`limits.peel`・`Speel`・`level`・`checks.peel` を足す。`S0` に剥離の力を足す
- [x] 通ることを確かめる → コミット

## 作業 2：画面（計算タブ）

対応する完了の条件：v1.7 の表の 6 行（スクリーンショット）

- [x] 上の帯：3 段階の印、安全の上限 S（各 S/2 を添える）、剥がれの上限 S_剥、入れた合計
- [x] 判定の表：剥離の力の行（引張の合計を説明に）、応力・ひずみの超えは △
- [x] 許容域の図：S までの緑、S_剥 までの注意の色、凡例
- [x] 横から見た図・3D：許容応力を超えたテープを注意の色に
- [x] 動荷重を選んだときの注意、コピーの行
- [x] ブラウザで確かめる → コミット

## 作業 3：解説タブ・英語版・README

対応する完了の条件：v1.7 の表の 7 行

- [ ] 解説の「5. 判定」「6. 上限」を書き直し、「今の入力での計算」に剥離の力・S_剥 の行を足す（テスト：行の値が結果と同じ）
- [ ] `i18n/en.json` に訳 → `node tools/make-en.js`・`node tools/check-en.js`
- [ ] README・README.en の更新、`sw.js` の VERSION → コミット

## 最後の確認
- [ ] `node tools/make-en.js`・`node tests/test.js`・`python scripts/check-leaks.py .`
- [ ] check-web（375・1280 px × ライト・ダーク）とスクリーンショット（`tools/screenshots.py`）
- [ ] qc-workbench-new-tool の `references/verify.md`
