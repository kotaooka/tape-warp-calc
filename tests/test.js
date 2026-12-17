const W = require('../js/warp.js');
const V = require('../js/view3d.js');
const EXP = require('./expected.json');
let n = 0; const fails = [];
function check(name, got, exp, tol = 1e-9) {
  n++;
  const ok = got === exp || (typeof got === 'number' && typeof exp === 'number' && Math.abs(got - exp) <= tol * Math.max(Math.abs(exp), 1e-12));
  if (!ok) fails.push(`${name}: 計算 ${got} / 期待 ${exp}`);
}
const truthy = (name, v) => check(name, !!v, true);
let maxRel = 0;
function rel(name, got, exp, tol) {
  const r = Math.abs(got - exp) / Math.max(Math.abs(exp), 1e-12);
  if (Math.abs(exp) > 1e-9) maxRel = Math.max(maxRel, r);
  check(name, got, exp, tol);
}

// 1. TDS（3M GT7100 Series Technical Data Sheet, 2025年12月版）の表。PDF から写した値
const TDS = {
  ids: ['GT7102', 'GT7104', 'GT7106', 'GT7108', 'GT7110', 'GT7112', 'GT7116', 'GT7120', 'GT7125', 'GT7130', 'GT7135', 'GT7140'],
  thick: [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.6, 2.0, 2.5, 3.0, 3.5, 4.0],
  peel: {
    paint: {
      immediate: [6.9, 8.5, 9.4, 10.2, 10.8, 11.4, 12.4, 12.7, 13.4, 13.8, 14.8, 15.3],
      normal: [8.2, 11.0, 11.5, 12.6, 13.7, 14.9, 16.1, 17.4, 19.2, 21.2, 23.5, 25.3],
      high: [5.2, 6.1, 7.0, 7.5, 7.7, 8.1, 8.4, 8.6, 9.0, 9.4, 9.4, 9.6],
      aging: [12.7, 14.2, 15.8, 17.4, 18.2, 19.7, 22.2, 24.5, 26.8, 29.6, 31.4, 32.1],
      water: [9.9, 12.1, 13.5, 15.3, 15.9, 16.5, 19.3, 21.2, 23.5, 25.7, 27.2, 28.9]
    },
    pvc: {
      immediate: [10.5, 12.0, 13.0, 14.2, 15.5, 16.9, 19.2, 20.9, 23.5, 24.3, 24.6, 25.8],
      normal: [11.8, 12.8, 13.8, 14.7, 16.0, 17.0, 19.2, 21.0, 23.3, 24.5, 25.1, 25.9],
      high: [5.5, 6.2, 7.2, 8.1, 8.3, 8.5, 9.3, 9.5, 9.7, 10.2, 10.5, 10.5],
      aging: [4.0, 8.0, 10.9, 13.4, 15.0, 16.2, 18.6, 20.5, 23.2, 26.0, 29.0, 31.1],
      water: [9.1, 10.8, 12.5, 14.0, 15.0, 16.2, 18.6, 20.3, 22.1, 24.8, 27.0, 28.7]
    }
  },
  shear: {
    immediate: [0.84, 0.75, 0.73, 0.70, 0.66, 0.61, 0.56, 0.52, 0.48, 0.47, 0.45, 0.45],
    normal: [0.86, 0.79, 0.75, 0.71, 0.65, 0.61, 0.56, 0.52, 0.49, 0.47, 0.45, 0.45],
    high: [0.28, 0.24, 0.23, 0.22, 0.21, 0.20, 0.19, 0.18, 0.17, 0.16, 0.15, 0.15],
    water: [0.84, 0.75, 0.71, 0.67, 0.63, 0.58, 0.53, 0.49, 0.47, 0.46, 0.44, 0.42],
    gasoline: [0.83, 0.75, 0.72, 0.69, 0.63, 0.60, 0.52, 0.48, 0.47, 0.45, 0.44, 0.44],
    wax: [0.75, 0.69, 0.64, 0.61, 0.58, 0.53, 0.47, 0.43, 0.40, 0.40, 0.39, 0.38]
  }
};
let tdsN = 0;
check('品番の数', W.TAPES.length, 12);
TDS.ids.forEach((id, i) => {
  const t = W.TAPES.find(x => x.id === id);
  truthy(`${id} がある`, t);
  if (!t) return;
  check(`${id} 厚さ`, t.h, TDS.thick[i]); tdsN++;
  for (const s of ['paint', 'pvc']) for (const c of Object.keys(TDS.peel[s])) { check(`${id} 剥離 ${s} ${c}`, t.peel[s][c], TDS.peel[s][c][i]); tdsN++; }
  for (const c of Object.keys(TDS.shear)) { check(`${id} せん断 ${c}`, t.shear[c], TDS.shear[c][i]); tdsN++; }
});

// 2. 曲げ剛性 EI = E·B·t³ / (12(1−ν²))
check('曲げ剛性', W.flexural(2400, 0.37, 30, 2), 2400 * 30 * 8 / 12 / (1 - 0.37 ** 2));

// 3. 独立した実装（tests/make_expected.py：scipy の solve_bvp で 2 本の梁を別々に解いた値）との照合
for (const c of EXP.two) {
  const r = W.springback({ EIA: c.EIA, EIB: c.EIB, k: c.k, L: c.L, kappa0: c.kA + c.kB });
  c.x.forEach((x, i) => rel(`${c.name} βL=${c.betaL.toFixed(1)} u(${x})`, r.u(x), c.u[i], 1e-4));
  rel(`${c.name} 端の伸び`, r.uEnd, c.u[c.u.length - 1], 1e-4);
}
for (const c of EXP.rigid) {
  const r = W.springback({ EIA: c.EIA, EIB: Infinity, k: c.k, L: c.L, kappa0: c.kappa });
  c.x.forEach((x, i) => rel(`${c.name} u(${x})`, r.u(x), c.u[i], 1e-4));
}

// 3b. 片端だけ反った形（tests/make_expected.py：scipy の solve_ivp で左端から積分する射撃法で、区間ごとの曲率を与えて解いた値）
for (const c of EXP.curl) {
  const EIB = c.EIB === null ? Infinity : c.EIB;
  const r = W.springbackCurl({ EIA: c.EIA, EIB, k: c.k, L: c.L, a: c.a, kappa: c.kappa });
  const big = Math.max(...c.u.map(Math.abs));
  c.x.forEach((x, i) => {
    n++;
    const d = Math.abs(r.u(x) - c.u[i]);
    if (Math.abs(c.u[i]) > 0.05 * big) maxRel = Math.max(maxRel, d / Math.abs(c.u[i]));
    if (!(d <= 1e-4 * big)) fails.push(`${c.name} u(${x}): 計算 ${r.u(x)} / 期待 ${c.u[i]}`);
  });
  rel(`${c.name} βa=${c.betaA.toFixed(1)} 反った端の伸び`, r.uEnd, c.u[c.u.length - 1], 1e-4);
}
// a = L は全長で一様な曲率なので、弓なりの閉じた解（同じ κ0）と一致する
for (const [EIA, EIB, k, L] of [[5e4, 8e4, 15, 150], [800, Infinity, 2, 60], [3e5, 3e5, 40, 400]]) {
  const kap = 2e-4, c = W.springbackCurl({ EIA, EIB, k, L, a: L, kappa: kap }), b = W.springback({ EIA, EIB, k, L, kappa0: kap });
  [-L / 2, -L / 5, 0, L / 3, L / 2].forEach(x => check(`a = L は弓なりと同じ L=${L} u(${x.toFixed(1)})`, c.u(x), b.u(x), 1e-9 * Math.max(1, Math.abs(b.uEnd / (b.u(x) || 1e-300)))));
}
// βa が大きいと、反った端は半無限梁と同じ κ/(2β²)
{
  const EI = 5e4, k = 15, L = 3000, a = 1000, kap = 1e-4;
  const r = W.springbackCurl({ EIA: EI, EIB: Infinity, k, L, a, kappa: kap });
  const beta = (k / EI / 4) ** 0.25;
  truthy('βa が十分大きい', beta * a > 20);
  check('βa が大きいとき 反った端の伸び', r.uEnd, kap / (2 * beta * beta), 1e-6);
  check('βa が大きいとき 反っていない端は伸び 0', Math.abs(r.u(-L / 2)) < 1e-12 * r.uEnd, true);
}
// とても長い L でも、引張の範囲を見落とさない（半無限梁の閉じた式と照合）
{
  const EI = 5e4, k = 15, kap = 1e-4, beta = (k / EI / 4) ** 0.25;
  const zl = Math.PI / (4 * beta), zi = kap / (2 * beta ** 3) * Math.exp(-Math.PI / 4) * Math.SQRT1_2;
  const bw = W.springback({ EIA: EI, EIB: Infinity, k, L: 1e6, kappa0: kap });
  check('L = 1e6 の弓なり 引張域の長さ', bw.tensionLen, zl, 1e-6);
  check('L = 1e6 の弓なり 伸びの積分', bw.tensionInt, zi, 1e-5);
  const cu = W.springbackCurl({ EIA: EI, EIB: Infinity, k, L: 1e5, a: 1000, kappa: kap });
  check('L = 1e5 の片端 引張域の長さ', cu.tensionLen, zl, 1e-6);
  check('L = 1e5 の片端 伸びの積分', cu.tensionInt, zi, 1e-5);
}
// 片端の形でも、全長でいちばん大きい伸びは反った端（判定に使う値）
for (const [L, f, k] of [[150, 0.05, 15], [150, 0.27, 15], [150, 0.93, 15], [60, 0.5, 0.5], [600, 0.1, 50], [20, 1, 0.5], [150, 0.6, 500]]) {
  const r = W.springbackCurl({ EIA: 5e4, EIB: 8e4, k, L, a: f * L, kappa: 1 });
  let m = -Infinity; for (let i = 0; i <= 4000; i++) m = Math.max(m, r.u(-L / 2 + L * i / 4000));
  truthy(`片端 L=${L} a/L=${f} 全長の最大は反った端`, m <= r.uEnd * (1 + 1e-9));
}
// 片端の形でも、引張と圧縮の合計はつり合う
for (const [EIA, EIB, k, L, a] of [[5e4, 8e4, 15, 150, 30], [800, Infinity, 2, 60, 50], [3e5, 3e5, 40, 1000, 100]]) {
  const r = W.springbackCurl({ EIA, EIB, k, L, a, kappa: 1e-4 });
  const N = 200000; let tot = 0, abs = 0;
  for (let i = 0; i <= N; i++) { const x = -L / 2 + L * i / N, w = (i === 0 || i === N) ? 0.5 : 1; tot += w * r.u(x); abs += w * Math.abs(r.u(x)); }
  truthy(`片端 引張と圧縮がつり合う a=${a}`, Math.abs(tot) / abs < 1e-6);
  truthy(`片端 引張域は反った端から a=${a}`, r.tensionInt > 0 && r.tensionLen > 0 && r.tensionLen < L);
}

// 4. 半無限梁の閉じた式（Hetényi「Beams on Elastic Foundation」：端にモーメント M0 を受ける半無限梁の端のたわみ 2M0β²/k）。M0 = EI·κ0 で u_end = κ0 / (2β²)
for (const [EI, k, L] of [[50000, 15, 400], [2e6, 5, 3000], [800, 30, 200]]) {
  const kappa0 = 1e-4;
  const r = W.springback({ EIA: EI, EIB: Infinity, k, L, kappa0 });
  const beta = (k / EI / 4) ** 0.25;
  truthy(`βL=${(beta * L).toFixed(0)} が十分大きい`, beta * L > 20);
  check(`半無限梁 βL=${(beta * L).toFixed(0)} 端の伸び`, r.uEnd, kappa0 / (2 * beta * beta), 1e-6);
  check(`半無限梁 βL=${(beta * L).toFixed(0)} β`, r.beta, beta, 1e-12);
  // 同じ式のたわみ u(y) ∝ e^(−βy)(cos βy − sin βy) は βy = π/2 で最小 −e^(−π/2) 倍（中央に隙間ができる向きの、内側の引張の最大）
  check(`半無限梁 βL=${(beta * L).toFixed(0)} 内側の最小`, r.uMin, -Math.exp(-Math.PI / 2) * kappa0 / (2 * beta * beta), 1e-5);
  // 端の引張の合計：∫₀^{π/(4β)} e^(−βy)(cos βy − sin βy) dy = e^(−π/4)·sin(π/4)/β なので、片端の引張域の伸びの積分は κ0/(2β³)·e^(−π/4)·sin(π/4)、長さは π/(4β)
  check(`半無限梁 βL=${(beta * L).toFixed(0)} 片端の引張域の長さ`, r.tensionLen, Math.PI / (4 * beta), 1e-6);
  check(`半無限梁 βL=${(beta * L).toFixed(0)} 片端の伸びの積分`, r.tensionInt, kappa0 / (2 * beta ** 3) * Math.exp(-Math.PI / 4) * Math.SQRT1_2, 1e-5);
}
// 外から力が掛からないので、テープの引張の合計と圧縮の合計はつり合う（伸びの全長の積分が 0）
for (const [EIA, EIB, k, L] of [[5e4, 8e4, 15, 150], [800, Infinity, 2, 60], [3e5, 3e5, 40, 1000]]) {
  const r = W.springback({ EIA, EIB, k, L, kappa0: 1e-4 });
  const N = 200000; let tot = 0, abs = 0;
  for (let i = 0; i <= N; i++) { const x = -L / 2 + L * i / N, w = (i === 0 || i === N) ? 0.5 : 1; tot += w * r.u(x); abs += w * Math.abs(r.u(x)); }
  truthy(`引張と圧縮がつり合う βL=${(r.beta * L).toFixed(1)}`, Math.abs(tot) / abs < 1e-6);
  truthy(`引張域の積分は正 βL=${(r.beta * L).toFixed(1)}`, r.tensionInt > 0 && r.tensionLen > 0 && r.tensionLen < L / 2);
}
{
  const r = W.springback({ EIA: 1e5, EIB: 1e5, k: 200, L: 5000, kappa0: 1e-4 });
  truthy('とても長くても有限の値', Number.isFinite(r.uEnd) && Number.isFinite(r.u(0)));
}

// 5. 反り 0 なら伸び 0。両方とも剛体なら計算できない
check('反り 0 の端の伸び', W.springback({ EIA: 5e4, EIB: 5e4, k: 15, L: 150, kappa0: 0 }).uEnd, 0);
truthy('両方とも剛体はエラー', W.springback({ EIA: Infinity, EIB: Infinity, k: 15, L: 150, kappa0: 1e-4 }).error);

// 6. 隙間：片持ち梁に等分布荷重 q を掛けたときの先端のたわみ qa⁴/(8EI)（機械工学便覧）の 2 枚分。テープの縮みは足さない
{
  const p = 0.1, b = 12, L = 150, EIA = 5e4, EIB = 2e5;
  const q = p * b, a = L / 2;
  check('閉じられる量', W.gapClosure({ p, b, L, EIA, EIB }), q * a ** 4 / (8 * EIA) + q * a ** 4 / (8 * EIB), 1e-12);
  check('剛体どうしは閉じない', W.gapClosure({ p, b, L, EIA: Infinity, EIB: Infinity }), 0);
}

// 7. 全体の解析
const base = W.EXAMPLE;
const base1 = { ...base, Et: 1.0 };
{
  const r = W.analyze(base1);
  truthy('例は解析できる', !r.error);
  const c = EXP.two[0];
  rel('例の端の伸び（scipy と照合）', r.uEnd, c.u[c.u.length - 1], 1e-4);
  check('例の端の応力 = E/h × 伸び', r.sigma, 1.0 / 0.8 * r.uEnd, 1e-12);
  check('例のひずみ', r.eps, r.uEnd / 0.8, 1e-12);
  check('例の剥離エネルギー', r.G, 0.5 * (1.0 / 0.8) * r.uEnd ** 2, 1e-12);
  check('剥離強さは高温・低い方（塗装 7.5、PVC 8.1）', r.peel, 7.5);
  check('剥離に要るエネルギー G_c = 2P', r.Gc, 2 * 7.5 / 10, 1e-12);
  check('応力の上限（比例）', r.limits.sigma, 0.5 * 0.0017 / r.sigma, 1e-9);
  check('剥離エネルギーの上限（2 乗に比例）', r.limits.G, 0.5 * Math.sqrt((r.Gc / 2) / r.G), 1e-9);
  check('隙間の上限', r.limits.gap, r.closure, 1e-12);
  check('ひずみ未入力なら上限なし', r.limits.eps, null);
  check('上限 S は最小', r.S, Math.min(r.limits.sigma, r.limits.G, r.limits.gap), 1e-12);
  check('例は ✕', r.ok, false);
  check('応力で ✕', r.checks.sigma.ok, false);
  check('剥離エネルギーは ○', r.checks.G.ok, true);
  const same = W.analyze({ ...base1, A: { ...base.A }, B: { ...base.B } }).same;
  check('同じ向きは反りの差で計算', same.sigma / r.sigma, 0.1 / 0.5, 1e-9);
  check('中央に隙間ができる向きの引張 = 内側の最小の伸び × E/h', r.center.sigma, -r.uMin * (1.0 / 0.8), 1e-12);
  truthy('中央に隙間ができる向きの引張は、両端が開く向きより小さい', r.center.sigma < r.sigma);
}
{
  const r = W.analyze({ ...base, A: { ...base.A, d: 0.03 }, B: { ...base.B, d: 0.02 } });
  check('反りが小さければ ○', r.ok, true);
  check('上限は反りによらない', r.S, W.analyze(base).S, 1e-9);
}
{
  const r = W.analyze({ ...base, A: { ...base.A, d: 0 }, B: { ...base.B, d: 0 } });
  truthy('反り 0 でも上限が出る', !r.error && r.S > 0 && Number.isFinite(r.S));
  check('反り 0 は ○', r.ok, true);
}
{
  const r = W.analyze({ ...base, epsAllow: 0.5 });
  check('許容ひずみを入れると上限に入る', r.limits.eps, 0.5 * (0.005) / r.eps, 1e-9);
}
{
  const r = W.analyze({ ...base, press: 'platen' });
  check('平板で挟むと隙間は判定しない', r.limits.gap, null);
}
{
  const r = W.analyze({ ...base1, B: { ...base.B, mat: 'rigid' } });
  truthy('相手が剛体でも解析できる', !r.error);
  const c = EXP.rigid[0];
  rel('相手が剛体の端の伸び（scipy と照合）', r.uEnd, c.u[c.u.length - 1], 1e-4);
}
check('両方とも剛体はエラー', !!W.analyze({ ...base, A: { ...base.A, mat: 'rigid' }, B: { ...base.B, mat: 'rigid' } }).error, true);
for (const [k, v] of [['L', 0], ['b', -1], ['Et', 'abc'], ['L', '']]) {
  const r = W.analyze({ ...base, [k]: v });
  truthy(`不正な入力 ${k}=${JSON.stringify(v)} はエラー`, r.error && r.bad && r.bad.includes(k));
}
truthy('テープ幅が板幅より広いとエラー', W.analyze({ ...base, b: 40 }).error);
for (const [k, v] of [['Et', Infinity], ['L', '1e999'], ['sf', 'Infinity']]) {
  const r = W.analyze({ ...base, [k]: v });
  truthy(`有限でない入力 ${k}=${String(v)} はエラー`, r.error && r.bad && r.bad.includes(k));
}
truthy('表に無い材質はエラー', (W.analyze({ ...base, A: { ...base.A, mat: 'XYZ' } }).bad || []).includes('A.mat'));
{
  const r = W.analyze({ ...base, allow: 'dynamic', p: 50, L: 30, A: { ...base.A, t: 5, d: 0.08 }, B: { ...base.B, t: 5, d: 0.01 } });
  check('隙間が上限を決める例', r.S, r.limits.gap, 1e-12);
  check('同じ向きの判定は図の帯（|δA−δB| ≤ S）と一致する', r.same.ok, r.ddiff <= r.S);
}
{
  const r = W.analyze(base);
  check('片端の引張の合計 = k_s·b·(伸びの積分)', r.force, r.ks * r.b * r.tensionInt, 1e-12);
  check('端の線荷重 = 端の応力 × b', r.lineLoad, r.sigma * r.b, 1e-12);
  check('上限 S のときの片端の引張は反りの合計に比例', r.forceAtS, r.force * r.S / r.dsum, 1e-12);
}
{
  const inp = { ...base, shape: 'end', a: 40 };
  const r = W.analyze(inp);
  truthy('片端の形で計算できる', !r.error && r.shape === 'end');
  const EIA = W.flexural(2400, 0.37, 30, 2), EIB = W.flexural(2300, 0.35, 30, 3);
  check('片端の隙間の閉じられる量 = p·b·a⁴/8·Σ1/EI', r.closure, 0.1 * 12 * 40 ** 4 / 8 * (1 / EIA + 1 / EIB), 1e-12);
  const u1 = W.springbackCurl({ EIA, EIB, k: base.Et / 0.8 * 12, L: 150, a: 40, kappa: 2 * 0.5 / 40 ** 2 });
  check('片端の端の伸び（κ = 2δ/a²、δ = δA + δB）', r.uEnd, u1.uEnd, 1e-12);
  check('片端の上限は反りによらない', W.analyze({ ...inp, A: { ...base.A, d: 0.01 } }).S, r.S, 1e-9);
  truthy('片端では中央に隙間ができる向きを出さない', r.center === null);
  for (const a of [0, -5, 151, 'x', '', 0.005, 1e-7]) truthy(`片端の a=${JSON.stringify(a)} はエラー`, (W.analyze({ ...base, shape: 'end', a }).bad || []).includes('a'));
  truthy('弓なりでは a を見ない', !W.analyze({ ...base, shape: 'bow', a: '' }).error);
  truthy('表に無い形はエラー', (W.analyze({ ...base, shape: 'zigzag' }).bad || []).includes('shape'));
}
check('フォームの弾性率の既定は 3M の日本語版 TDS（GT71-J-1、2014-10）p.2 の GT7112 の 25% 圧縮荷重 0.10 MPa ÷ 0.25', base.Et, 0.10 / 0.25, 1e-12);
truthy('PA6 は BASF Ultramid B3S の吸湿後の値 1200 MPa（Produkt Information 09/2016 p.2）', W.MATERIALS.find(m => m.id === 'PA6' && m.E === 1200));
truthy('材質の表に PC がある', W.MATERIALS.find(m => m.id === 'PC' && m.E === 2400 && m.nu === 0.37));

// 8. 参考：Salmon ほか（3M）2013 PSTC の有限要素解析（ガラス 2440×1510×6.4 mm、反り 0.33 %（δ = 8.13 mm）、テープ 25 mm × 2.23 mm を周囲に貼り、フレームは剛体）。
//    論文は 3 次元・額縁貼りで、最大の引張 48 kPa は短辺の帯の内縁に出る。この 1 次元のモデルでは形が違うので一致はしない。
//    ガラス E = 72 GPa・ν = 0.22（論文に記載なし。一般的な値）、テープ E = 1.5 MPa、長辺の 2 本を b = 50 mm として、桁が合うことだけを見る
{
  const r = W.springback({ EIA: W.flexural(72000, 0.22, 1510, 6.4), EIB: Infinity, k: 1.5 / 2.23 * 50, L: 2440, kappa0: 8 * 8.13 / 2440 ** 2 });
  const sigEnd = 1.5 / 2.23 * r.uEnd * 1000, sigIn = -1.5 / 2.23 * r.uMin * 1000;
  truthy(`Salmon の例：端 ${sigEnd.toFixed(0)} kPa は論文の 48 kPa と同じ桁（0.5〜2 倍）`, sigEnd > 24 && sigEnd < 96);
  global.SALMON = { sigEnd, sigIn };
}

{
  const r = W.analyze(base), A = base.A, B = base.B;
  const EI = P => P.E * P.B * P.t ** 3 / (12 * (1 - P.nu ** 2));
  const h = 0.8, ks = base.Et / h, k = ks * base.b;
  const beta = (k * (1 / EI(A) + 1 / EI(B)) / 4) ** 0.25;
  const dsum = A.d + B.d;
  check('解説：反りの曲率（弓なり）κ = 8(δA + δB)/L²', r.kappa, 8 * dsum / base.L ** 2, 1e-15);
  const pl = base.p / 1000 * base.b * (base.L / 2) ** 4 / 8 * (1 / EI(A) + 1 / EI(B));
  check('解説：板のたわみで閉じる隙間 = p·b·(L/2)⁴/8 × (1/EI_A + 1/EI_B)', r.closurePlate, pl, 1e-12);
  check('解説：閉じられる隙間は板のたわみだけ（テープの縮みを足さない）', r.closure, pl, 1e-12);
  const rows = W.explainRows(r), get = key => rows.find(x => x.key === key);
  const want = {
    EIA: EI(A), EIB: EI(B), k, beta, betaL: beta * base.L, kappa: 8 * dsum / base.L ** 2,
    uEnd: r.uEnd * 1000, sigma: ks * r.uEnd * 1000, eps: r.uEnd / h * 100, G: 0.5 * ks * r.uEnd ** 2 * 1000,
    Gallow: 2 * 7.5 / 10 / 2 * 1000, sigAllow: 1.7, closure: pl,
    S: Math.min(1.7e-3 / (ks * r.uEnd / dsum), Math.sqrt((2 * 7.5 / 10 / 2) / (0.5 * ks * (r.uEnd / dsum) ** 2)), pl)
  };
  for (const [key, v] of Object.entries(want)) {
    const row = get(key);
    truthy(`解説の表に ${key} の行がある`, row && row.label && row.formula && row.sub && row.unit !== undefined);
    if (row) rel(`解説の表の ${key} = 式から別に出した値`, row.value, v, 1e-9);
  }
  const ex = W.analyze({ ...base, shape: 'end', a: 40 });
  check('解説：反りの曲率（片端）κ = 2(δA + δB)/a²', ex.kappa, 2 * dsum / 40 ** 2, 1e-15);
  check('解説：片端の隙間は長さ a の片持ち', ex.closurePlate, base.p / 1000 * base.b * 40 ** 4 / 8 * (1 / EI(A) + 1 / EI(B)), 1e-12);
  truthy('解説：片端の曲率の式は 2δ/a²', W.explainRows(ex).find(x => x.key === 'kappa').formula.includes('a²'));
  const rg = W.explainRows(W.analyze({ ...base, B: { ...base.B, mat: 'rigid' } }));
  check('解説：剛体の EI は無限大', rg.find(x => x.key === 'EIB').value, Infinity);
  const pt = W.explainRows(W.analyze({ ...base, press: 'platen' }));
  truthy('解説：平板で挟むときは隙間の行が無い', !pt.find(x => x.key === 'closure'));
  check('解説：許容ひずみを入れると表に出る', W.explainRows(W.analyze({ ...base, epsAllow: 0.5 })).find(x => x.key === 'epsAllow').value, 0.5, 1e-12);
  truthy('解説：許容ひずみ未入力なら行が無い', !rows.find(x => x.key === 'epsAllow'));
  check('解説：動荷重を選ぶと許容応力は 85 kPa', W.explainRows(W.analyze({ ...base, allow: 'dynamic' })).find(x => x.key === 'sigAllow').value, 85, 1e-9);
  check('解説：入力が不正なら表は空', W.explainRows(W.analyze({ ...base, L: 0 })).length, 0);
}

{
  const r = W.analyze(base);
  check('式の範囲 R（弓なり）= L/100', r.range, 150 / 100, 1e-12);
  check('例：S は範囲内', r.out.S, false);
  check('例：応力の上限は範囲内', r.out.sigma, false);
  check('例：剥離エネルギーの上限は範囲外', r.out.G, true);
  check('例：閉じられる隙間は範囲外', r.out.gap, true);
  check('例：許容ひずみ未入力なら範囲外の判定もなし', r.out.eps, null);
  const e = W.analyze({ ...base, shape: 'end', a: 40 });
  check('式の範囲 R（片端）= a/50', e.range, 40 / 50, 1e-12);
  check('平板で挟むなら隙間の範囲外の判定はなし', W.analyze({ ...base, press: 'platen' }).out.gap, null);
  const at = f => W.analyze({ ...base, sigmaAllow: 1.7 * f * r.range / r.limits.sigma, allow: 'custom' });
  check('応力の上限が R の少し手前なら範囲内', at(0.999).out.sigma, false);
  check('応力の上限が R を少し超えたら範囲外', at(1.001).out.sigma, true);
  check('S が R を超えたら S も範囲外', at(1.001).out.S, at(1.001).S > r.range);
  truthy('解説の表：範囲外の行に印', W.explainRows(r).find(x => x.key === 'closure').out === true);
  truthy('解説の表：範囲外の隙間の内訳に板の値を出さない', !W.explainRows(r).find(x => x.key === 'closure').sub.includes(`板のたわみ ${+r.closurePlate.toPrecision(4)}`));
  truthy('解説の表：範囲内の S に印なし', !W.explainRows(r).find(x => x.key === 'S').out);
}
{
  const bolt = { ...base, mount: 'bolt', press: 'point', push: 10, pushUnit: 'N' };
  const gapAt = (r, x) => r.dsum * r.shapeAt(x) - r.pressed.A(x) - r.pressed.B(x);
  for (const [name, inp] of [['弓なり', bolt], ['片端', { ...bolt, shape: 'end', a: 40 }], ['e=20', { ...bolt, e: 20 }]]) {
    const r = W.analyze(inp);
    check(`圧着の形：${name} 要る力以上なら閉じる`, r.pressed.closed, true);
    check(`圧着の形：${name} 厳しい方の縁の隙間がちょうど 0`, Math.abs(gapAt(r, r.gapEdge.x)) < 1e-12, true);
    check(`圧着の形：${name} ボルトでは動かない`, r.pressed.A(-r.L / 2), 0);
    const weak = W.analyze({ ...inp, push: r.Preq / 2 });
    check(`圧着の形：${name} 半分の力では閉じない`, weak.pressed.closed, false);
    check(`圧着の形：${name} 半分の力の押し下げは半分`, weak.pressed.A(r.x2), r.pressed.A(r.x2) / 2, 1e-9);
  }
  {
    const r = W.analyze({ ...bolt, press: 'roller', p: 1e-3 });
    const n = 4000, q = r.p / 1000 * r.ell, dx = (r.x2 - r.x1) / n;
    for (const x of [-30, r.x1, (r.x1 + r.x2) / 2, r.x2]) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += q * dx * W.pointDefl(x + r.L / 2, r.x1 + (i + 0.5) * dx + r.L / 2);
      check(`圧着の形：ローラー x=${x} 部品A`, r.pressed.A(x), sum / r.EIA, 1e-6);
      check(`圧着の形：ローラー x=${x} 部品B`, r.pressed.B(x), sum / r.EIB, 1e-6);
    }
  }
  {
    const r = W.analyze({ ...bolt, support: 'pin' }), xm = (r.x1 + r.x2) / 2;
    check('圧着の形：ピンは帯の中央で当たる', Math.abs(gapAt(r, xm)) < 1e-12, true);
  }
  for (const inp of [base, { ...bolt, press: 'platen' }]) {
    const r = W.analyze(inp), lay = V.layout(r, 1);
    truthy('圧着の形：全長に沿って貼る・平板では平ら', Math.max(...lay.yA) - Math.min(...lay.yA) < 1e-9 && !lay.tool);
  }
  for (const press of ['point', 'roller', 'platen']) for (const support of ['clamp', 'pin']) for (const shape of ['bow', 'end']) for (const b of [3, 12, 60]) for (const e of [0, 30]) for (const push of [0.01, 10]) {
    const r = W.analyze({ ...bolt, press, support, shape, a: 40, b, e, push });
    let overlap = 0, off = 0, toolOff = 0;
    for (let t = 0; t <= 2; t += 0.1) { const lay = V.layout(r, t); lay.yA.forEach((y, i) => { if (y > lay.yB[i] - 1) overlap++; if (y - lay.tA < 0 || lay.yB[i] + lay.tB > lay.H) off++; }); if (lay.tool && (lay.tool.top < 14 || Math.min(...lay.yA.slice(lay.tool.i0, lay.tool.i1 + 1)) - lay.tA - lay.tool.top > 18 + 1e-9)) toolOff++; if (lay.base && (lay.base.bottom > lay.H || lay.base.bottom - Math.max(...lay.yB.slice(lay.base.i0, lay.base.i1 + 1)) - lay.tB > 10 + 1e-9)) toolOff++; }
    check(`図：${press}・${support}・${shape}・b=${b}・e=${e}・P=${push} で道具と台が板に接して枠に収まる`, toolOff, 0);
    check(`図：${press}・${support}・${shape}・b=${b}・e=${e}・P=${push} で板が重ならない`, overlap, 0);
    check(`図：${press}・${support}・${shape}・b=${b}・e=${e}・P=${push} で枠に収まる`, off, 0);
  }
  for (const press of ['point', 'roller']) {
    const r = W.analyze({ ...bolt, press }), m = V.mesh(r, V.layout(r, 1));
    truthy(`3D：${press} の圧着に押す道具がある`, m.faces.some(f => f.body === 'P'));
    check(`3D：${press} の裏の台は 1 点で押すときだけ`, m.faces.some(f => f.body === 'S'), press === 'point');
    truthy(`3D：${press} の貼る前・離したあとに道具が無い`, [0, 1.5, 2].every(t => !V.mesh(r, V.layout(r, t)).faces.some(f => f.body === 'P')));
    truthy(`3D：${press} の道具の頂点に NaN が無い`, m.verts.every(v => v.every(Number.isFinite)));
  }
}
{
  const cases = [['例', base], ['片端', { ...base, shape: 'end', a: 40 }], ['剛体', { ...base, B: { ...base.B, mat: 'rigid' } }], ['幅違い', { ...base, b: 6, A: { ...base.A, B: 50 } }], ['反り 0', { ...base, A: { ...base.A, d: 0 }, B: { ...base.B, d: 0 } }]];
  for (const [name, inp] of cases) {
    const r = W.analyze(inp);
    for (const t of [0, 0.5, 1, 1.5, 2]) {
      const lay = V.layout(r, t), m = V.mesh(r, lay);
      truthy(`3D：${name} t=${t} の頂点に NaN が無い`, m.verts.every(v => v.every(Number.isFinite)));
      const p = V.project(m, { yaw: 0, pitch: 0, zoom: 1 }, { W: lay.Wd, H: lay.H, cx: lay.Wd / 2, cy: lay.cy, fit: 1 });
      let worst = 0;
      m.keys.forEach((k, j) => {
        const i = m.idx[j];
        const want = { A: lay.yA[i], B: lay.yB[i], T: lay.tTop[i], AT: lay.yA[i] - lay.tA, BB: lay.yB[i] + lay.tB };
        for (const [kind, vi] of Object.entries(k)) {
          const q = p.pts[vi];
          worst = Math.max(worst, Math.abs(q[0] - lay.X[i]), Math.abs(q[1] - want[kind]));
        }
      });
      check(`3D：${name} t=${t} を真横から見ると側面図と同じ座標`, worst < 1e-9, true);
      const zr = body => { const zs = m.verts.filter((_, vi) => m.body[vi] === body).map(v => v[2]); return Math.max(...zs) - Math.min(...zs); };
      check(`3D：${name} t=${t} 部品Aの幅`, zr('A'), r.A.B * lay.s, 1e-9);
      check(`3D：${name} t=${t} テープの幅`, zr('T'), r.b * lay.s, 1e-9);
      check(`3D：${name} t=${t} 部品Bの幅`, zr('B'), r.B.B * lay.s, 1e-9);
    }
  }
  const r = W.analyze(base), lay = V.layout(r, 2), m = V.mesh(r, lay);
  const front = V.project(m, { yaw: 0, pitch: 0, zoom: 1 }, { W: 640, H: 240, cx: 320, cy: 124, fit: 1 });
  truthy('3D：真横から見ると手前の側面が見え、奥の側面は描かない', front.faces.length > 0 && front.faces.every(f => f.nz > 0));
  const top = V.project(m, { yaw: 0, pitch: Math.PI / 2 - 1e-6, zoom: 1 }, { W: 640, H: 240, cx: 320, cy: 124, fit: 1 });
  truthy('3D：真上から見ると部品Aの上面が見える', top.faces.some(f => f.body === 'A' && f.kind === 'top'));
  truthy('3D：真上から見ると部品Bの下面は描かない', !top.faces.some(f => f.body === 'B' && f.kind === 'bottom'));
  const L3 = { B: 0, T: 1, A: 2 };
  truthy('3D：上から見ると、同じ区間では部品B → テープ → 部品Aの順に描く', top.faces.every((f, i) => i === 0 || top.faces[i - 1].seg !== f.seg || L3[top.faces[i - 1].body] <= L3[f.body]));
  const below = V.project(m, { yaw: 0.3, pitch: -0.6, zoom: 1 }, { W: 640, H: 240, cx: 320, cy: 124, fit: 1 });
  truthy('3D：下から見ると、同じ区間では部品A → テープ → 部品Bの順に描く', below.faces.every((f, i) => i === 0 || below.faces[i - 1].seg !== f.seg || L3[below.faces[i - 1].body] >= L3[f.body]));
  const sk = V.project(m, { yaw: -0.6, pitch: 0.4, zoom: 1 }, { W: 640, H: 240, cx: 320, cy: 124, fit: 1 }).faces.map(f => f.seg);
  truthy('3D：区間は奥から手前の順（右手前から見ると左の区間が先）', sk.every((v, i) => i === 0 || sk[i - 1] <= v));
  const fp = V.project(m, V.DEFAULT_VIEW, { W: 640, H: 300, cx: 320, cy: 150, fitView: V.DEFAULT_VIEW }).pts;
  truthy('3D：既定の向きで図の枠に収まる', fp.every(q => q[0] >= 19.99 && q[0] <= 620.01 && q[1] >= 19.99 && q[1] <= 280.01));
  truthy('3D：既定の向きで枠いっぱいに描く', Math.max(...fp.map(q => q[0])) - Math.min(...fp.map(q => q[0])) > 560 || Math.max(...fp.map(q => q[1])) - Math.min(...fp.map(q => q[1])) > 240);
  for (const [yaw, pitch] of [[-0.8, 0.8], [-1.5, 1.5], [1.2, -1.2], [3, 0.2]]) {
    const wide = W.analyze({ ...base, A: { ...base.A, B: 120 }, B: { ...base.B, B: 120 } }), wm = V.mesh(wide, V.layout(wide, 2));
    const q = V.project(wm, { yaw, pitch, zoom: 1 }, { W: 640, H: 300, cx: 320, cy: 150, fitView: V.DEFAULT_VIEW }).pts;
    truthy(`3D：回しても枠からはみ出さない（yaw ${yaw}, pitch ${pitch}、板幅 120）`, q.every(v => v[0] >= 19.99 && v[0] <= 620.01 && v[1] >= 19.99 && v[1] <= 280.01));
  }
  {
    const tw = W.analyze({ ...base, A: { ...base.A, d: 0.5 }, B: { ...base.B, d: 0 } });
    const rotZ = (v, yaw, pitch) => { const x = v[0] * Math.cos(yaw) + v[2] * Math.sin(yaw), z1 = -v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw); return -v[1] * Math.sin(pitch) + z1 * Math.cos(pitch); };
    let wrong = 0, pairs = 0;
    for (const t of [0, 0.5, 1, 2]) {
      const lay = V.layout(tw, t), tm = V.mesh(tw, lay);
      const upAt = (ys, j) => { const i0 = tm.idx[j], i1 = tm.idx[j + 1], dx = lay.X[i1] - lay.X[i0], dy = ys[i1] - ys[i0]; return [dy, -dx, 0]; };
      for (let yaw = -3; yaw <= 3; yaw += 0.3) for (let pitch = -1.4; pitch <= 1.41; pitch += 0.2) {
        const fc = V.project(tm, { yaw, pitch, zoom: 1 }, { W: 640, H: 300, cx: 320, cy: 150, fit: 1 }).faces;
        const L3 = { B: 0, T: 1, A: 2 };
        for (let i = 1; i < fc.length; i++) {
          const a = fc[i - 1], b = fc[i];
          if (a.seg !== b.seg || a.body === b.body) continue;
          const pair = [a.body, b.body].sort().join('');
          const n = pair === 'BT' ? upAt(lay.yB, a.seg) : upAt(lay.tTop, a.seg);
          const fromAbove = rotZ(n, yaw, pitch) >= 0;
          pairs++;
          if (fromAbove !== (L3[a.body] < L3[b.body])) wrong++;
        }
      }
    }
    truthy(`3D：同じ区間の層の順は、その2層の境の面のどちら側から見ているかで決まる（${pairs} 組）`, pairs > 1000 && wrong === 0);
  }
  truthy('3D：テープは許容応力を超えた所に印（離したあと）', V.mesh(r, V.layout(r, 2)).over.some(Boolean));
  truthy('3D：貼る前は印なし', !V.mesh(r, V.layout(r, 0)).over.some(Boolean));
}

// 英語版（/en/）
{
  const fs = require('fs');
  const path = require('path');
  const EN = require('../tools/make-en.js');
  const { scan } = require('../tools/i18n-scan.js');
  const DICT = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'i18n', 'en.json'), 'utf8'));
  const built = EN.build();
  const onDisk = f => { try { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n'); } catch (e) { return null; } };
  const visible = html => html.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<script(?! type="application\/ld\+json")[\s\S]*?<\/script>/g, '');
  const same = (name, got, exp) => { n++; try { require('assert').deepStrictEqual(got, exp); } catch (e) { fails.push(`${name}: ${JSON.stringify(got).slice(0, 600)}`); } };
  same('英語版：index.html の文に全部訳がある', built.missing, []);
  truthy('英語版：en/index.html が作り直されている', onDisk('en/index.html') === built.html);
  truthy('英語版：js/i18n-en.js が作り直されている', onDisk('js/i18n-en.js') === built.js);
  same('英語版：en/index.html に日本語が残っていない（言語のリンクを除く）', visible(built.html).replace('>日本語</a>', '></a>').split('\n').filter(l => EN.JA.test(l)), []);
  const lits = scan();
  same('英語版：JS のテンプレート文字列に日本語を直接書かない', lits.templates.map(x => x.file + ': ' + x.text.slice(0, 80)), []);
  same('英語版：JS の日本語の文に全部訳がある', [...new Set(lits.strings.filter(s => EN.JA.test(s.text) && !(s.text in DICT)).map(s => s.text))], []);
  const usedKeys = new Set([...built.used, ...lits.strings.map(s => s.text)]);
  same('英語版：使っていない訳が無い', Object.keys(DICT).filter(k => !usedKeys.has(k)), []);
  const ph = s => (s.match(/\{\d+\}/g) || []).sort().join();
  same('英語版：訳に日本語が混ざらず、{0} などの差し込みが原文と同じ', Object.entries(DICT).filter(([k, v]) => EN.JA.test(v) || ph(v) !== ph(k)).map(([k]) => k), []);
  {
    global.I18N_EN = DICT;
    global.document = { documentElement: { lang: 'en' } };
    delete require.cache[require.resolve('../js/i18n.js')];
    require('../js/i18n.js');
    const en = [global.I18N.t('隙間 {0} mm', '0.5'), global.I18N.t('GT7102')];
    global.document.documentElement.lang = 'ja';
    delete require.cache[require.resolve('../js/i18n.js')];
    require('../js/i18n.js');
    const ja = global.I18N.t('隙間 {0} mm', '0.5');
    delete global.document; delete global.I18N; delete global.I18N_EN;
    same('英語版：t() が訳と差し込みを返す', [en, ja], [['Gap 0.5 mm', 'GT7102'], '隙間 0.5 mm']);
  }
}

// ボルト＋横向きのテープ（tests/make_expected.py：scipy の solve_ivp で 2 本の梁を別々に、ボルトから端へ積分する射撃法で解いた値）
const TAPE_OF_H = { 0.4: 'GT7104', 0.8: 'GT7108', 2: 'GT7120' };
const boltInput = c => ({
  ...W.EXAMPLE, mount: 'bolt', support: c.support, tape: TAPE_OF_H[c.h], Et: c.Et, L: c.L, b: c.b, ell: c.ell, e: c.e,
  shape: c.a === null ? 'bow' : 'end', a: c.a === null ? 40 : c.a,
  A: { mat: 'PC', t: 2, B: 30, d: c.dA }, B: c.EIB === null ? { mat: 'rigid', t: 3, B: 30, d: c.dB } : { mat: 'ABS', t: 3, B: 30, d: c.dB }
});
for (const c of EXP.bolt) {
  const r = W.analyze(boltInput(c));
  truthy(`${c.name} は解析できる`, !r.error);
  if (r.error) continue;
  const big = Math.max(...c.u.map(Math.abs));
  c.x.forEach((x, i) => {
    n++;
    const got = r.uAt(x - c.L / 2), d = Math.abs(got - c.u[i]);
    if (Math.abs(c.u[i]) > 0.05 * big) maxRel = Math.max(maxRel, d / Math.abs(c.u[i]));
    if (!(d <= 1e-4 * big)) fails.push(`${c.name} u(${x}): 計算 ${got} / 期待 ${c.u[i]}`);
  });
  const inPatch = c.x.map((x, i) => [x, c.u[i]]).filter(([x]) => x >= c.x1 - 1e-9 && x <= c.x2 + 1e-9).map(([, u]) => u);
  truthy(`${c.name} テープの範囲のいちばん大きい伸び ≥ 期待の点の最大`, r.uEnd >= Math.max(...inPatch) * (1 - 1e-6));
  rel(`${c.name} 応力 = (E/h)·いちばん大きい伸び`, r.sigma, c.Et / c.h * r.uEnd, 1e-12);
  rel(`${c.name} 逆の向きの応力 = (E/h)·いちばん小さい伸び`, r.center.sigma, -c.Et / c.h * Math.min(0, r.uMin), 1e-12);
  check(`${c.name} 式の範囲 R`, r.range, c.a === null ? c.L / 100 : c.a / 50, 1e-12);
  if (c.support === 'pin') {
    check(`${c.name} ピンは隙間を判定しない`, r.limits.gap, null);
    const m = 4000, x1 = c.x1, dx = c.b / m; let mom = 0, sc = 0;
    for (let i = 0; i <= m; i++) { const x = x1 + i * dx, w = i === 0 || i === m ? 1 : i % 2 ? 4 : 2, u = r.uAt(x - c.L / 2); mom += w * x * u; sc += w * Math.abs(x * u); }
    truthy(`${c.name} ピンの回りのテープの力のモーメントは 0`, Math.abs(mom) < 1e-7 * sc);
  }
}
{
  const c = EXP.bolt.find(x => x.name === 'ボルト 固定 弓なり 例');
  const r = W.analyze(boltInput(c));
  const kap = 8 * 0.5 / 150 ** 2, C = 1 / c.EIA + 1 / c.EIB;
  const q = 0.1 * c.ell, x1 = c.x1, x2 = c.x2, m = 4000;
  const defl = x => { let s = 0; const ds = (x2 - x1) / m; for (let i = 0; i <= m; i++) { const t = x1 + i * ds, w = i === 0 || i === m ? 1 : i % 2 ? 4 : 2; s += w * (t <= x ? q * t * t * (3 * x - t) / 6 : q * x * x * (3 * t - x) / 6); } return s * ds / 3 * C; };
  const lim = Math.min(...[x1, x2].map(x => defl(x) / (8 / 150 ** 2 * x * x / 2)));
  rel('ボルト固定：隙間の上限 = 縁の隙間をテープの所だけの圧着で閉じられる反りの合計（内側・外側の厳しい方）', r.limits.gap, lim, 1e-6);
  check('ボルト固定：元の形は端で 4 × 反りの合計（弓なり）', r.shapeAt(75), 4, 1e-12);
  const M = kap / C;
  const ex = W.explainRows(r);
  rel('解説：板を平らにするモーメント M = κ / (1/EI_A + 1/EI_B)', ex.find(x => x.key === 'M').value, M, 1e-12);
  truthy('解説：ピンでは 6M/(ℓ·b²) の目安を出さない', !W.explainRows(W.analyze({ ...boltInput(c), support: 'pin' })).some(x => x.key === 'sigRigid'));
  rel('解説：βb が小さいときの縁の応力の目安 6M/(ℓ·b²)', ex.find(x => x.key === 'sigRigid').value, 6 * M / (30 * 144) * 1000, 1e-12);
  {
    const Lx = 1e8, inp = { ...boltInput(c), Et: 0.004, b: 6, L: Lx, A: { mat: 'PC', t: 2, B: 30, d: 0.3 * (Lx / 150) ** 2 }, B: { mat: 'ABS', t: 3, B: 30, d: 0.2 * (Lx / 150) ** 2 } };
    const st = W.analyze(inp), Mx = st.M;
    truthy('βb が十分小さい（テープの帯の中で板が曲がらない）', st.beta * 6 < 0.2);
    truthy('板の回りにくさに比べてテープの帯が十分硬い（板を平らに留めておける）', st.k * 6 ** 3 / 12 * (1 / st.EIA + 1 / st.EIB) * Lx > 4000);
    truthy('その両方のとき、縁の応力は 6M/(ℓ·b²) に1%以内で近づく', Math.abs(st.sigma / (6 * Mx / (30 * 36)) - 1) <= 0.01);
  }
  const pn = W.analyze({ ...boltInput(c), support: 'pin' });
  truthy('ピンは固定より厳しい（例）', pn.sigma > r.sigma);
  check('全長に沿う形では解説にモーメントの行が無い', !!W.explainRows(W.analyze(W.EXAMPLE)).find(x => x.key === 'M'), false);
  const bad = (k, v, key = k) => truthy(`ボルト：不正な入力 ${k}=${JSON.stringify(v)} はエラー`, (W.analyze({ ...boltInput(c), [k]: v }).bad || []).includes(key));
  bad('ell', 31); bad('ell', 0); bad('e', -1); bad('e', 140); bad('support', 'weld'); bad('mount', 'glue');
  check('ボルト：テープ幅 + 端からの距離 = L ちょうどは計算できる', !W.analyze({ ...boltInput(c), e: 138 }).error, true);
  const lay = V.layout(r, 2), mm = V.mesh(r, lay);
  const tz = mm.verts.filter((_, i) => mm.body[i] === 'T').map(v => v[2]);
  rel('3D：横向きのテープの横の長さは ℓ', Math.max(...tz) - Math.min(...tz), 30 * lay.s, 1e-9);
  const tf = mm.faces.filter(f => f.body === 'T');
  const xs = tf.flatMap(f => f.v.map(i => mm.verts[i][0] + lay.Wd / 2));
  const sx = x => lay.x0 + x * lay.s;
  truthy('3D：テープはテープの範囲の中だけに描く', tf.length > 0 && Math.min(...xs) >= sx(c.x1) - 1e-6 && Math.max(...xs) <= sx(c.x2) + 1e-6);
  truthy('分布の点：テープの印はテープの範囲の中だけ、範囲の外にも点がある（横から見た図用）', r.dist.filter(d => d.tape).every(d => d.x >= c.x1 - 75 - 1e-9 && d.x <= c.x2 - 75 + 1e-9) && r.dist.some(d => !d.tape) && r.dist.filter(d => d.tape).length >= 40);
  truthy('全長に沿う形は全部の点がテープ', W.analyze(W.EXAMPLE).dist.every(d => d.tape));
}

// ボルトの形でテープの中央を 1 点で押す（tests/make_expected.py の point：scipy の solve_bvp で片持ち梁の途中の集中荷重を解いた値と、
// その値で出した要る力。tests/cantilever.js は cantilever-calc（片持ち梁のたわみ計算）の js/cantilever.js の写し）
{
  const CANT = require('./cantilever.js');
  const pushInput = (c, push, unit = 'N') => ({ ...boltInput({ ...c, support: 'clamp' }), A: { mat: 'PC', t: 2, B: 30, d: 0.3 }, B: c.EIB === null ? { mat: 'rigid', t: 3, B: 30, d: 0.2 } : { mat: 'ABS', t: 3, B: 30, d: 0.2 }, press: 'point', push, pushUnit: unit });
  for (const c of EXP.point) {
    [c.x1, c.x2, c.xc].forEach((x, i) => rel(`${c.name}：1 点の力のたわみ w(${x}) = scipy`, W.pointDefl(x, c.xc), c.w[i], 1e-6));
    const r = W.analyze(pushInput(c, 1));
    truthy(`${c.name}：1 点で押す形は解析できる`, !r.error);
    if (r.error) continue;
    rel(`${c.name}：反りの合計 0.5 mm を閉じるのに要る力 = scipy`, r.Preq, c.Preq, 1e-6);
    const at = W.analyze(pushInput(c, r.Preq));
    rel(`${c.name}：要る力で押すと隙間の比がちょうど 1`, at.checks.gap.ratio, 1, 1e-9);
    check(`${c.name}：要る力で押すと隙間は ○`, at.checks.gap.ok, true);
    check(`${c.name}：要る力より 1% 弱いと隙間は ✕`, W.analyze(pushInput(c, r.Preq * 0.99)).checks.gap.ok, false);
    const S0 = Math.min(...['sigma', 'eps', 'peel', 'G'].map(k => r.limits[k]).filter(v => v !== null));
    rel(`${c.name}：上限を閉じるのに要る力で押すと、隙間の上限は応力・ひずみ・剥離の上限（R まで）と同じ`, W.analyze(pushInput(c, r.PreqS)).limits.gap, Math.min(S0, r.range), 1e-9);
    const ex = W.explainRows(r);
    rel(`${c.name}：解説の要る力の行は結果の値`, ex.find(x => x.key === 'Preq').value, c.Preq, 1e-6);
    rel(`${c.name}：解説の上限の力の行は結果の値`, ex.find(x => x.key === 'PreqS').value, r.PreqS, 1e-12);
  }
  const c = EXP.point.find(x => x.name === 'ボルト 固定 相手が剛体');
  const EIA = W.flexural(2400, 0.37, 30, 2);
  const f = CANT.forward({ E: 2400 / (1 - 0.37 ** 2), b: 30, h: 2, L: c.xc, d: 0.1, th: 0, pe: 0, tl: 0 });
  rel('相手が剛体：押す位置のたわみ 0.1 mm の力が cantilever-calc の P = 3EI·δ/L³ と一致', 0.1 * EIA / W.pointDefl(c.xc, c.xc), f.P, 1e-9);
  rel('単位 gf：1000 gf は 9.80665 N と同じ', W.analyze(pushInput(c, 1000, 'gf')).limits.gap, W.analyze(pushInput(c, 9.80665)).limits.gap, 1e-12);
  check('単位 gf：100 gf は 0.980665 N として使う', W.analyze(pushInput(c, 100, 'gf')).push, 0.980665, 1e-12);
  {
    const z = W.analyze({ ...pushInput(c, 1), shape: 'end', a: 10, e: 20 });
    check('テープの所に元の隙間が無い：要る力は 0', z.Preq, 0);
    check('テープの所に元の隙間が無い：上限の力も 0（NaN にしない）', z.PreqS, 0);
    truthy('テープの所に元の隙間が無い：解説の行は数値の式を出さない', !W.explainRows(z).find(x => x.key === 'Preq').sub.includes('∞'));
  }
  {
    const flex = EXP.point.find(x => x.name === 'ボルト 固定 弓なり 例');
    rel('押すのは部品 A だけ：相手が ABS でも剛体でも要る力は同じ（scipy の値どうし）', flex.Preq, c.Preq, 1e-9);
    rel('押すのは部品 A だけ：相手が ABS でも剛体でも要る力は同じ（計算）', W.analyze(pushInput(flex, 1)).Preq, W.analyze(pushInput(c, 1)).Preq, 1e-12);
    const rigidA = d => W.analyze({ ...pushInput(flex, 1e6), A: { mat: 'rigid', t: 2, B: 30, d: 0 }, B: { mat: 'ABS', t: 3, B: 30, d } });
    check('部品 A が剛体なら、どれだけ強く押しても隙間は閉じない', rigidA(0.5).level, 'gap');
    check('部品 A が剛体なら、要る力は無限大', rigidA(0.5).Preq, Infinity);
    check('部品 A が剛体でも、反り 0 なら隙間は ○（NaN にしない）', [rigidA(0).checks.gap.ok, rigidA(0).checks.gap.ratio, rigidA(0).Preq].join(), 'true,0,0');
    truthy('部品 A が剛体でも図の座標に NaN が無い', [0, 1, 2].every(t => V.layout(rigidA(0.5), t).yA.every(Number.isFinite)));
  }
  const pin = W.analyze({ ...pushInput(c, 1), support: 'pin' });
  check('1 点で押す：ピンは隙間を判定しない', pin.limits.gap, null);
  check('1 点で押す：ピンは要る力を出さない', pin.Preq, null);
  for (const press of ['point', 'roller']) check(`ピンでは押す力・圧着圧力が空でも計算できる（${press}）`, !W.analyze({ ...pushInput(c, ''), press, p: '', support: 'pin' }).error, true);
  {
    const at = (o, push) => W.analyze({ ...W.EXAMPLE, mount: 'bolt', press: 'point', push, pushUnit: 'N', ...o });
    const req = EXP.point[0].Preq;
    check('圧力：板を曲げる力（scipy）＋ 36 N を 12 × 30 mm に掛けると 100 kPa（36 / 360 = 0.1 MPa）', at({}, 36 + req).pressure, 100, 1e-9);
    check('圧力：95 kPa の手前と先で注意が切り替わる', [at({}, 34.1 + req).pressRec !== null, at({}, 34.3 + req).pressRec !== null].join(), 'true,false');
    check('圧力：足りないと、板を曲げる力 + 36 N を出す', at({}, 10).pressRec.force, 36 + req, 1e-9);
    check('圧力：出した力で押すと注意が消える', at({}, at({}, 10).pressRec.force).pressRec, null);
    const stiff = { L: 60, A: { ...W.EXAMPLE.A, t: 5 }, B: { ...W.EXAMPLE.B, t: 5 } };
    const need5 = 0.5 * Math.max(...[48, 60].map(x => 4 * (x / 60) ** 2 / (W.pointDefl(x, 54) / (2400 * 30 * 125 / 12 / (1 - 0.37 ** 2)))));
    check('圧力：厚い板では 36 N 押しても足りない（板を曲げる分を引く）', at(stiff, 36).pressure, (36 - need5) / 360 * 1000, 1e-9);
    truthy('圧力：厚い板の 36 N には注意を出す', at(stiff, 36).pressRec);
    check('圧力：ローラーも板を曲げる分を引き、出した圧力で押すと注意が消える', (r => [r.pressRec !== null, at({ press: 'roller', p: r.pressRec.kPa }).pressRec].join())(at({ press: 'roller', p: 50 })), 'true,');
    check('圧力：隙間が閉じないときは圧力の注意を重ねない', [at({}, 0.01).level, at({}, 0.01).pressRec].join(), 'gap,');
    check('圧力：平板・ピンでは見ない', [at({ press: 'platen' }).pressRec, at({ support: 'pin' }, 1).pressRec].join(), ',');
    const pinned = at({ support: 'pin' }, 40);
    const xc = 144, want = 4 * 0.5 * (xc / 300) ** 2;
    check('中ほどの下がり：ピンは放物線と弦の差の最大 = δ·(x_c/L)²', pinned.pressSag, want, 1e-3);
    check('中ほどの下がり：平板で挟むときは押している間の下がりは 0', at({ press: 'platen' }).pressSag, 0);
    const rr = at({}, 40);
    const grid = (n, f) => Math.max(...Array.from({ length: n + 1 }, (_, i) => f(i / n)));
    const EA = 2400 * 30 * 8 / 12 / (1 - 0.37 ** 2);
    check('中ほどの下がり：固定で押している間 = P_要（scipy）のたわみ − 元の隙間 の最大', rr.pressSag, grid(1e5, s => { const x = 150 * s; return x > 144 ? 0 : req * x * x * (432 - x) / 6 / EA - 2 * s * s; }), 1e-4);
    const u0 = EXP.bolt[0], i1 = u0.x.findIndex(x => Math.abs(x - u0.x1 / 2) < 1e-6), i2 = u0.x.findIndex(x => Math.abs(x - u0.x1 * 0.75) < 1e-6);
    const [xa, ya, xb, yb] = [u0.x[i1], u0.u[i1], u0.x[i2], u0.u[i2]], c3 = (yb / xb ** 2 - ya / xa ** 2) / (xb - xa), c2 = ya / xa ** 2 - c3 * xa;
    check('中ほどの下がり：離したあと = scipy の 2 点を通る 3 次式（固定なので x² と x³）の最小', W.analyze(boltInput(u0)).freeSag, grid(1e5, s => { const x = u0.x1 * s; return -(c2 * x * x + c3 * x ** 3); }), 1e-4);
    truthy('中ほどの下がり：帯が全長でも見落とさない', W.analyze({ ...W.EXAMPLE, mount: 'bolt', tape: 'GT7102', b: 150, A: { ...W.EXAMPLE.A, d: 0.8 }, B: { ...W.EXAMPLE.B, d: 0.6 } }).pressSag > 0.2);
  }
  const roll = W.analyze(boltInput(EXP.bolt[0]));
  check('ローラーでは要る力を出さない', roll.Preq, null);
  truthy('全長に沿って貼る形では 1 点で押せない', (W.analyze({ ...W.EXAMPLE, press: 'point', push: 1, pushUnit: 'N' }).bad || []).includes('press'));
  for (const v of ['', 0, -1, 'x']) truthy(`1 点で押す：押す力 ${JSON.stringify(v)} はエラー`, (W.analyze(pushInput(c, v)).bad || []).includes('push'));
  truthy('1 点で押す：単位が N・gf 以外はエラー', (W.analyze(pushInput(c, 1, 'kg')).bad || []).includes('pushUnit'));
  check('1 点で押すときは圧着圧力が空でもよい', !W.analyze({ ...pushInput(c, 1), p: '' }).error, true);
  const ex = W.explainRows(W.analyze(pushInput(c, 1)));
  truthy('解説：1 点で押すときの隙間の行と要る力の行がある', ex.some(x => x.key === 'closure') && ex.some(x => x.key === 'Preq'));
}

// 判定の 3 段階（v1.7）。剥離の力 q = (E_t/h)·∫u⁺dx を 180° 剥離強さ ÷ 10 ÷ 安全率と比べる。
// ∫u⁺dx の期待値は tests/make_expected.py の tint（scipy の解を細かい格子で積分した値）
for (const c of EXP.two) {
  const r = W.springback({ EIA: c.EIA, EIB: c.EIB, k: c.k, L: c.L, kappa0: c.kA + c.kB });
  rel(`${c.name} 端の伸びの積分 = scipy`, r.tensionInt, c.tint, 1e-4);
}
for (const c of EXP.curl) {
  const r = W.springbackCurl({ EIA: c.EIA, EIB: c.EIB === null ? Infinity : c.EIB, k: c.k, L: c.L, a: c.a, kappa: c.kappa });
  rel(`${c.name} 反った端の伸びの積分 = scipy`, r.tensionInt, c.tint, 1e-4);
}
for (const c of EXP.bolt) {
  const r = W.analyze(boltInput(c));
  rel(`${c.name} 帯の伸びの正の部分の積分 = scipy`, r.tensionInt, c.tint, 1e-4);
  rel(`${c.name} 剥離の力 = (E_t/h)·∫u⁺dx（scipy）`, r.peelForce, c.Et / c.h * c.tint, 1e-4);
  rel(`${c.name} 剥離の力 = 引張の合計 ÷ ℓ`, r.peelForce, r.force / c.ell, 1e-12);
}
{
  const c = EXP.two[0];
  const r = W.analyze(base1);
  rel('例（E_t = 1）の剥離の力 = (E_t/h)·∫u⁺dx（scipy）', r.peelForce, 1.0 / 0.8 * c.tint, 1e-4);
  rel('剥離の力 = 引張の合計 ÷ b', r.peelForce, r.force / 12, 1e-12);
  check('許容の剥離の力 = 7.5 N/cm ÷ 10 ÷ 安全率 2', r.peelAllow, 0.375, 1e-12);
  check('剥離の力の上限（比例）', r.limits.peel, 0.5 * 0.375 / r.peelForce, 1e-9);
  check('剥がれの上限 S_剥 = min(剥離の力, 剥離エネルギー, 隙間)', r.Speel, Math.min(r.limits.peel, r.limits.G, r.limits.gap), 1e-12);
  check('安全の上限 S = min(応力, S_剥)', r.S, Math.min(r.limits.sigma, r.Speel), 1e-12);
  check('剥離の力の判定は ○', r.checks.peel.ok, true);
}
{
  const r = W.analyze(base);
  check('例（静荷重）は △ 試作で確かめる', r.level, 'try');
  check('例の安全の上限 S = 0.114 mm（応力で決まる）', +r.S.toFixed(3), 0.114);
  check('例の S_剥 は式の範囲外', r.out.Speel, true);
  check('△ のとき ok は false', r.ok, false);
  const sfAt = k => r.peel / 10 / (r.peelForce * k);
  check('剥離の力が許容の 1% 下なら △', W.analyze({ ...base, sf: sfAt(1.01) }).level, 'try');
  truthy('境目の安全率は 1 以上（入力として正しい）', sfAt(0.99) >= 1);
  check('剥離の力が許容の 1% 上なら ✕ 剥がれる', W.analyze({ ...base, sf: sfAt(0.99) }).level, 'peel');
  const big = W.analyze({ ...base, sf: 30 });
  check('安全率 30 では例の剥離の力が超え、S_剥 は式の範囲内', big.out.Speel, false);
  check('剥離の力が超えると ✕ 剥がれる', big.level, 'peel');
  check('剥離の力の判定は ✕', big.checks.peel.ok, false);
  check('隙間が閉じないと ✕ 隙間が閉じない（剥離より先）', W.analyze({ ...base, p: 0.01, A: { ...base.A, d: 20 }, B: { ...base.B, d: 10 } }).level, 'gap');
  check('隙間だけ閉じないときも ✕ 隙間が閉じない', W.analyze({ ...base, p: 0.01 }).level, 'gap');
  const beyond = d => W.analyze({ ...base, allow: 'dynamic', A: { ...base.A, d }, B: { ...base.B, d } });
  check('式の範囲：片方ずつは 1% 以下でも、合計が R を超えたら印を出す', [beyond(0.74).overRange, beyond(0.76).overRange].join(), 'false,true');
  const refs = W.analyze({ ...base, mount: 'bolt' });
  check('参考の行：応力だけの超過は ✕ にしない', [refs.center.ok, refs.center.hard].join(), 'false,false');
  check('参考の行：剥離まで超えたら ✕', W.analyze({ ...base, mount: 'bolt', sf: 1000 }).center.hard, true);
  const gs = W.analyze({ ...base, p: 0.01 }).same;
  check('参考の行：超えたのが隙間なら、印も倍率も隙間のもの', [gs.ok, gs.hard, gs.by, gs.ratio > 1].join(), 'false,true,gap,true');
  check('参考の行：全長の「中央に隙間」も剥離の力を見る', W.analyze({ ...base, sf: 30 }).center.by, 'peel');
  check('参考の行：同じ向きも剥離の力を見る', W.analyze({ ...base, sf: 1000 }).same.hard, true);
  const small = W.analyze({ ...base, A: { ...base.A, d: 0.03 }, B: { ...base.B, d: 0.02 } });
  check('反りが小さければ ○ 貼れます', small.level, 'ok');
  check('○ のとき ok は true', small.ok, true);
  check('許容ひずみを超えると △', W.analyze({ ...base, allow: 'dynamic', epsAllow: 0.01 }).level, 'try');
  check('平板で挟む例も △', W.analyze({ ...base, press: 'platen' }).level, 'try');
  check('動荷重なら例は ○', W.analyze({ ...base, allow: 'dynamic' }).level, 'ok');
}
{
  const r = W.analyze(base1), ex = W.explainRows(r), row = k => ex.find(x => x.key === k);
  rel('解説：剥離の力の行 = (E_t/h)·∫u⁺dx（scipy）', row('peel').value, 1.0 / 0.8 * EXP.two[0].tint, 1e-4);
  check('解説：許容の剥離の力の行 = 7.5 ÷ 10 ÷ 2', row('peelAllow').value, 0.375, 1e-12);
  check('解説：剥がれの上限の行は S_剥', row('Speel').value, r.Speel, 1e-12);
  check('解説：例（静荷重）の剥がれの上限は式の範囲外の印', !!W.explainRows(W.analyze(base)).find(x => x.key === 'Speel').out, true);
  truthy('解説：剥がれの上限の行は安全の上限の行の前', ex.findIndex(x => x.key === 'Speel') === ex.findIndex(x => x.key === 'S') - 1);
}
for (const c of EXP.bolt.filter(x => x.support === 'pin')) {
  const r = W.analyze(boltInput(c));
  check(`${c.name}：ピンは隙間で ✕ にならない`, r.level !== 'gap', true);
  check(`${c.name}：ピンの剥離の力の判定 = (E_t/h)·∫u⁺dx（scipy）と許容の比較`, r.checks.peel.ok, c.Et / c.h * c.tint <= r.peelAllow);
  check(`${c.name}：ピンでも剥離の力が超えると ✕ 剥がれる`, W.analyze({ ...boltInput(c), sf: r.peel / 10 / (c.Et / c.h * c.tint) * 1.01 }).level, 'peel');
}

if (fails.length) {
  console.log(fails.join('\n'));
  console.log(`\n${fails.length} / ${n} 件が不一致`);
  process.exit(1);
}
console.log(`${n} 件すべて一致（TDS の値 ${tdsN} 件、scipy との最大の相対差 ${maxRel.toExponential(1)}）`);
console.log(`参考：Salmon ほか 2013 の例は、端 ${SALMON.sigEnd.toFixed(1)} kPa・内側 ${SALMON.sigIn.toFixed(1)} kPa（論文の有限要素解析は 48 kPa）`);
