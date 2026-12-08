(function (root) {
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./tape-data.js') : root.TAPE_DATA;
  const { TAPES, MATERIALS, ALLOW, CONDITIONS } = DATA;

  const EXAMPLE = {
    tape: 'GT7108', cond: 'high', sub: 'min', Et: 0.4,
    L: 150, b: 12, press: 'roller', p: 100, shape: 'bow', a: 40,
    A: { mat: 'PC', E: 2400, nu: 0.37, t: 2, B: 30, d: 0.3 },
    B: { mat: 'ABS', E: 2300, nu: 0.35, t: 3, B: 30, d: 0.2 },
    allow: 'static', sigmaAllow: 1.7, epsAllow: '', sf: 2
  };

  const A_MIN = 0.01;
  // 画面の文の訳（js/i18n.js）。Node では差し込みだけ行う
  const t = (s, ...a) => (root.I18N ? root.I18N.t(s, ...a) : s.replace(/\{(\d+)\}/g, (m, i) => (a[i] === undefined ? m : String(a[i]))));

  function flexural(E, nu, B, t) {
    if (E === Infinity) return Infinity;
    return E * B * t ** 3 / (12 * (1 - nu * nu));
  }

  function springback({ EIA, EIB, k, L, kappa0 }) {
    const compliance = 1 / EIA + 1 / EIB;
    if (!(compliance > 0)) return { error: '2枚とも剛体では、板が平らに押し付けられないので計算できません。' };
    const beta = (k * compliance / 4) ** 0.25;
    const h = L / 2;
    const e2h = Math.exp(-2 * beta * h);
    const chr = x => (Math.exp(beta * (Math.abs(x) - h)) + Math.exp(-beta * (Math.abs(x) + h))) / (1 + e2h);
    const shr = x => Math.sign(x) * (Math.exp(beta * (Math.abs(x) - h)) - Math.exp(-beta * (Math.abs(x) + h))) / (1 + e2h);
    const c = Math.cos(beta * h), s = Math.sin(beta * h), ch = chr(h), sh = shr(h);
    const b2 = beta * beta, b3 = b2 * beta;
    const a11 = -2 * b2 * sh * s, a12 = 2 * b2 * ch * c;
    const a21 = -2 * b3 * (ch * s + sh * c), a22 = 2 * b3 * (sh * c - ch * s);
    const det = a11 * a22 - a12 * a21;
    const C1 = (kappa0 * a22) / det, C2 = (-kappa0 * a21) / det;
    const u = x => C1 * chr(x) * Math.cos(beta * x) + C2 * shr(x) * Math.sin(beta * x);
    let lo = 0, best = 0, bu = u(0);
    const M = 4000;
    for (let i = 1; i <= M; i++) { const x = h * i / M, v = u(x); if (v < bu) { bu = v; best = i; } }
    let a = h * Math.max(0, best - 1) / M, c2 = h * Math.min(M, best + 1) / M;
    for (let i = 0; i < 80; i++) { const m1 = a + (c2 - a) / 3, m2 = c2 - (c2 - a) / 3; if (u(m1) < u(m2)) c2 = m2; else a = m1; }
    lo = (a + c2) / 2;
    return { beta, uEnd: u(h), u, uMin: Math.min(bu, u(lo)), xMin: lo, ...tension(u, h, 0, beta) };
  }

  function tension(u, xEnd, xFar, beta) {
    const M = 4000, full = xEnd - xFar;
    if (!(u(xEnd) > 0)) return { tensionLen: 0, tensionInt: 0 };
    let z = xFar, found = false;
    for (const span of [Math.min(full, 8 / beta), full]) {
      let prev = xEnd;
      for (let i = 1; i <= M && !found; i++) {
        const x = xEnd - span * i / M;
        if (u(x) <= 0) { let p = x, q = prev; for (let j = 0; j < 80; j++) { const m = (p + q) / 2; if (u(m) <= 0) p = m; else q = m; } z = (p + q) / 2; found = true; }
        prev = x;
      }
      if (found || span === full) break;
    }
    const n = 2000, dz = (xEnd - z) / n;
    let integ = u(z) + u(xEnd);
    for (let i = 1; i < n; i++) integ += (i % 2 ? 4 : 2) * u(z + i * dz);
    return { tensionLen: xEnd - z, tensionInt: integ * dz / 3 };
  }

  function solveLinear(A, y) {
    const n = y.length, M = A.map((r, i) => [...r, y[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
    return x;
  }

  function piecewise(beta, xs, kap) {
    const lam = [[-beta, beta], [beta, beta]];
    const pw = (l, n) => { let re = 1, im = 0; for (let i = 0; i < n; i++) [re, im] = [re * l[0] - im * l[1], re * l[1] + im * l[0]]; return [re, im]; };
    const P = lam.map(l => [0, 1, 2, 3].map(n => pw(l, n)));
    const basis = (j, x, n) => {
      const out = [];
      for (let s = 0; s < 2; s++) {
        const tau = s === 0 ? x - xs[j] : x - xs[j + 1];
        const e = Math.exp(lam[s][0] * tau), c = Math.cos(lam[s][1] * tau), sn = Math.sin(lam[s][1] * tau);
        const [pr, pi] = P[s][n];
        out.push(e * (pr * c - pi * sn), e * (pr * sn + pi * c));
      }
      return out;
    };
    const N = kap.length, rows = [], rhs = [];
    const row = (j, x, n, sign = 1, r = new Array(4 * N).fill(0)) => { basis(j, x, n).forEach((v, i) => { r[4 * j + i] += sign * v; }); return r; };
    rows.push(row(0, xs[0], 2)); rhs.push(kap[0]);
    rows.push(row(0, xs[0], 3)); rhs.push(0);
    for (let j = 0; j < N - 1; j++) {
      for (const n of [0, 1, 2, 3]) { rows.push(row(j + 1, xs[j + 1], n, -1, row(j, xs[j + 1], n))); rhs.push(n === 2 ? kap[j] - kap[j + 1] : 0); }
    }
    rows.push(row(N - 1, xs[N], 2)); rhs.push(kap[N - 1]);
    rows.push(row(N - 1, xs[N], 3)); rhs.push(0);
    const C = solveLinear(rows, rhs);
    return x => {
      let j = 0; while (j < N - 1 && x > xs[j + 1]) j++;
      const b = basis(j, x, 0);
      return C[4 * j] * b[0] + C[4 * j + 1] * b[1] + C[4 * j + 2] * b[2] + C[4 * j + 3] * b[3];
    };
  }

  function springbackCurl({ EIA, EIB, k, L, a, kappa }) {
    const compliance = 1 / EIA + 1 / EIB;
    if (!(compliance > 0)) return { error: '2枚とも剛体では、板が平らに押し付けられないので計算できません。' };
    const beta = (k * compliance / 4) ** 0.25, h = L / 2;
    const u = a >= L ? piecewise(beta, [-h, h], [kappa]) : piecewise(beta, [-h, h - a, h], [0, kappa]);
    return { beta, uEnd: u(h), u, ...tension(u, h, -h, beta) };
  }

  function gapClosure({ p, b, L, arm, EIA, EIB, h, Et }) {
    const q = p * b, a = arm === undefined ? L / 2 : arm;
    return q * a ** 4 / 8 * (1 / EIA + 1 / EIB) + p * h / Et;
  }

  const num = v => { if (v === '' || v === null || v === undefined) return NaN; const n = Number(v); return Number.isFinite(n) ? n : NaN; };

  function part(inp, key, bad) {
    const P = inp[key] || {};
    const found = MATERIALS.find(m => m.id === P.mat);
    if (!found) bad.push(`${key}.mat`);
    const mat = found || MATERIALS.find(m => m.id === 'custom');
    let E = mat.E, nu = mat.nu;
    if (mat.id === 'custom') {
      E = num(P.E); nu = num(P.nu);
      if (!(E > 0)) bad.push(`${key}.E`);
      if (!(nu >= 0 && nu < 0.5)) bad.push(`${key}.nu`);
    }
    const t = num(P.t), B = num(P.B), d = num(P.d);
    if (!(t > 0)) bad.push(`${key}.t`);
    if (!(B > 0)) bad.push(`${key}.B`);
    if (!(d >= 0)) bad.push(`${key}.d`);
    return { mat, E, nu, t, B, d, rigid: mat.id === 'rigid' };
  }

  function analyze(inp) {
    const bad = [];
    const tape = TAPES.find(t => t.id === inp.tape);
    if (!tape) bad.push('tape');
    const cond = CONDITIONS.find(c => c.id === inp.cond) ? inp.cond : null;
    if (!cond) bad.push('cond');
    const Et = num(inp.Et), L = num(inp.L), b = num(inp.b), p = num(inp.p), sf = num(inp.sf);
    if (!(Et > 0)) bad.push('Et');
    if (!(L > 0)) bad.push('L');
    if (!(b > 0)) bad.push('b');
    const platen = inp.press === 'platen';
    const shape = inp.shape === undefined || inp.shape === null || inp.shape === '' ? 'bow' : inp.shape;
    if (!['bow', 'end'].includes(shape)) bad.push('shape');
    const a = shape === 'end' ? num(inp.a) : null;
    if (shape === 'end' && !(a >= A_MIN && (!(L > 0) || a <= L * (1 + 1e-12)))) bad.push('a');
    if (!platen && !(p > 0)) bad.push('p');
    if (!(sf >= 1)) bad.push('sf');
    const allowRow = ALLOW.find(a => a.id === inp.allow) || ALLOW[0];
    const sigKPa = allowRow.id === 'custom' ? num(inp.sigmaAllow) : allowRow.kPa;
    if (!(sigKPa > 0)) bad.push('sigmaAllow');
    const epsIn = inp.epsAllow === '' || inp.epsAllow === null || inp.epsAllow === undefined ? null : num(inp.epsAllow);
    if (epsIn !== null && !(epsIn > 0)) bad.push('epsAllow');
    const A = part(inp, 'A', bad), B = part(inp, 'B', bad);
    if (b > 0 && A.B > 0 && B.B > 0 && b > Math.min(A.B, B.B)) bad.push('b');
    if (bad.length) return { error: '入力を確かめてください。', bad };

    const h = tape.h;
    const ks = Et / h, k = ks * b;
    const EIA = A.rigid ? Infinity : flexural(A.E, A.nu, A.B, A.t);
    const EIB = B.rigid ? Infinity : flexural(B.E, B.nu, B.B, B.t);
    const unit = shape === 'end' ? springbackCurl({ EIA, EIB, k, L, a: Math.min(a, L), kappa: 2 / (a * a) }) : springback({ EIA, EIB, k, L, kappa0: 8 / (L * L) });
    if (unit.error) return { error: unit.error, bad: ['A.mat', 'B.mat'] };

    const peelSub = inp.sub === 'paint' ? tape.peel.paint[cond] : inp.sub === 'pvc' ? tape.peel.pvc[cond] : Math.min(tape.peel.paint[cond], tape.peel.pvc[cond]);
    const Gc = 2 * peelSub / 10;
    const sigAllow = sigKPa / 1000;
    const epsAllow = epsIn === null ? null : epsIn / 100;

    const resp = dsum => {
      const uEnd = unit.uEnd * dsum;
      return { uEnd, sigma: ks * uEnd, eps: uEnd / h, G: 0.5 * ks * uEnd * uEnd };
    };
    const one = resp(1);
    const arm = shape === 'end' ? Math.min(a, L) : L / 2;
    const closure = platen ? null : gapClosure({ p: p / 1000, b, L, arm, EIA, EIB, h, Et });
    const closureTape = platen ? null : p / 1000 * h / Et;
    const closurePlate = platen ? null : closure - closureTape;
    const limits = {
      sigma: sigAllow / one.sigma,
      eps: epsAllow === null ? null : epsAllow / one.eps,
      G: Math.sqrt((Gc / sf) / one.G),
      gap: closure
    };
    const S = Math.min(...Object.values(limits).filter(v => v !== null));
    const range = shape === 'end' ? Math.min(a, L) / 50 : L / 100;
    const isOut = v => v === null ? null : v > range * (1 + 1e-12);
    const out = { sigma: isOut(limits.sigma), eps: isOut(limits.eps), G: isOut(limits.G), gap: isOut(limits.gap), S: isOut(S) };

    const dsum = A.d + B.d, ddiff = Math.abs(A.d - B.d);
    const r = resp(dsum);
    const judge = (value, allow) => allow === null ? { value, allow, ratio: null, ok: null } : { value, allow, ratio: value / allow, ok: value <= allow * (1 + 1e-12) };
    const checks = {
      sigma: judge(r.sigma, sigAllow),
      eps: judge(r.eps, epsAllow),
      G: judge(r.G, Gc / sf),
      gap: platen ? { value: dsum, allow: null, ratio: null, ok: null } : judge(dsum, closure)
    };
    const ok = Object.values(checks).every(c => c.ok !== false);
    const sr = resp(ddiff);
    const same = { dsum: ddiff, sigma: sr.sigma, ratio: sr.sigma / sigAllow, ok: sr.sigma <= sigAllow * (1 + 1e-12) && (epsAllow === null || sr.eps <= epsAllow) && sr.G <= Gc / sf * (1 + 1e-12) && (platen || ddiff <= closure * (1 + 1e-12)) };

    const N = 121;
    const xs = Array.from({ length: N }, (_, i) => -L / 2 + L * i / (N - 1));
    if (shape === 'end') { const a2 = Math.min(a, L); for (let i = 1; i < 80; i++) xs.push(L / 2 - a2 + a2 * i / 80); xs.sort((p, q) => p - q); }
    const dist = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 1e-9 * L).map(x => {
      const u = unit.u(x) * dsum;
      return { x, u, sigma: ks * u };
    });

    return {
      tape, h, ks, k, EIA, EIB, beta: unit.beta, betaL: unit.beta * L,
      peel: peelSub, Gc, sigAllow, epsAllow, sf,
      dsum, ddiff, uEnd: r.uEnd, sigma: r.sigma, eps: r.eps, G: r.G,
      kappa: (shape === 'end' ? 2 / (a * a) : 8 / (L * L)) * dsum, arm, closurePlate, closureTape, Et,
      shape, a, shapeAt: shape === 'end' ? (x => x > L / 2 - a ? ((x - (L / 2 - a)) / a) ** 2 : 0) : (x => (2 * x / L) ** 2),
      endSlope: shape === 'end' ? 2 * Math.max(A.d, B.d) / a : 4 * Math.max(A.d, B.d) / L,
      uMin: shape === 'end' ? null : unit.uMin * dsum, xMin: shape === 'end' ? null : unit.xMin,
      tensionLen: unit.tensionLen, tensionInt: unit.tensionInt * dsum,
      force: ks * b * unit.tensionInt * dsum, lineLoad: r.sigma * b, forceAtS: ks * b * unit.tensionInt * S,
      center: shape === 'end' ? null : { sigma: -ks * unit.uMin * dsum, eps: -unit.uMin * dsum / h, ratio: -ks * unit.uMin * dsum / sigAllow },
      closure, limits, S, range, out, checks, ok, same, dist,
      platen, A, B, L, b, p
    };
  }

  function explainRows(r) {
    if (!r || r.error) return [];
    const f = v => !Number.isFinite(v) ? '∞' : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(3).replace(/\.?0+e/, 'e').replace('e-', ' × 10^-') : String(+v.toPrecision(4));
    const ei = (P, n) => P.rigid
      ? { key: `EI${n}`, label: t('部品{0}の曲げ剛性', n), formula: t('EI_{0} = ∞（剛体）', n), sub: t('剛体として扱う'), value: Infinity, unit: 'N·mm²' }
      : { key: `EI${n}`, label: t('部品{0}の曲げ剛性', n), formula: `EI_${n} = E·B·t³ / (12(1 − ν²))`, sub: `${f(P.E)} × ${f(P.B)} × ${f(P.t)}³ / (12 × (1 − ${f(P.nu)}²))`, value: r[`EI${n}`], unit: 'N·mm²' };
    const end = r.shape === 'end';
    const inv = `1/${f(r.EIA)} + 1/${f(r.EIB)}`.replace(/1\/∞/g, '0');
    const ks = r.ks, uE = r.uEnd;
    const lim = r.limits;
    const rows = [
      ei(r.A, 'A'), ei(r.B, 'B'),
      { key: 'k', label: t('テープのばね定数（長さ1mmあたり）'), formula: 'k = (E_t / h)·b', sub: `(${f(r.Et)} / ${f(r.h)}) × ${f(r.b)}`, value: r.k, unit: 'N/mm²' },
      { key: 'beta', label: t('板とテープの硬さの比'), formula: 'β = [k(1/EI_A + 1/EI_B) / 4]^(1/4)', sub: `[${f(r.k)} × (${inv}) / 4]^(1/4)`, value: r.beta, unit: '1/mm' },
      { key: 'betaL', label: t('長さの目安（4より大きいと端だけで支える）'), formula: 'βL', sub: `${f(r.beta)} × ${f(r.L)}`, value: r.betaL, unit: '' },
      end
        ? { key: 'kappa', label: t('戻ろうとする曲率'), formula: 'κ = 2(δ_A + δ_B) / a²', sub: `2 × ${f(r.dsum)} / ${f(r.a)}²`, value: r.kappa, unit: '1/mm' }
        : { key: 'kappa', label: t('戻ろうとする曲率'), formula: 'κ = 8(δ_A + δ_B) / L²', sub: `8 × ${f(r.dsum)} / ${f(r.L)}²`, value: r.kappa, unit: '1/mm' },
      { key: 'uEnd', label: t('端の伸び'), formula: t('u⁗ + 4β⁴u = 0 を解いた端の値 u_端'), sub: t('長い板なら κ / (2β²) = {0} µm', f(r.kappa / (2 * r.beta ** 2) * 1000)), value: uE * 1000, unit: 'µm' },
      { key: 'sigma', label: t('端の応力'), formula: t('σ = (E_t / h)·u_端'), sub: t('({0} MPa / {1} mm) × {2} mm × 1000（MPa → kPa）', f(r.Et), f(r.h), f(uE)), value: ks * uE * 1000, unit: 'kPa' },
      { key: 'sigAllow', label: t('許容応力（入力の値）'), formula: t('σ ≤ 許容応力'), sub: `${f(r.sigAllow * 1000)} kPa`, value: r.sigAllow * 1000, unit: 'kPa' },
      { key: 'eps', label: t('端のひずみ'), formula: t('ε = u_端 / h'), sub: t('{0} mm / {1} mm × 100（→ %）', f(uE), f(r.h)), value: uE / r.h * 100, unit: '%' },
      ...(r.epsAllow === null ? [] : [{ key: 'epsAllow', label: t('許容ひずみ（入力の値）'), formula: t('ε ≤ 許容ひずみ'), sub: `${f(r.epsAllow * 100)} %`, value: r.epsAllow * 100, unit: '%' }]),
      { key: 'G', label: t('剥離エネルギー'), formula: t('G = ½·(E_t / h)·u_端²'), sub: t('0.5 × ({0} / {1}) × {2}² × 1000（N/mm → J/m²）', f(r.Et), f(r.h), f(uE)), value: r.G * 1000, unit: 'J/m²' },
      { key: 'Gallow', label: t('許容の剥離エネルギー'), formula: t('G_c / 安全率 = 2P / 安全率'), sub: t('2 × {0} N/cm ÷ 10（→ N/mm）÷ {1} × 1000（→ J/m²）', f(r.peel), f(r.sf)), value: r.Gc / r.sf * 1000, unit: 'J/m²' }
    ];
    if (!r.platen) rows.push({ out: r.out.gap, key: 'closure', label: t('圧着で閉じられる隙間'), formula: `p·b·${end ? 'a' : '(L/2)'}⁴/8 × (1/EI_A + 1/EI_B) + p·h / E_t`, sub: r.out.gap ? t('板のたわみが R = {0} を超えるので式の範囲外（十分に閉じる）。テープ {1}（p = {2} kPa）', f(r.range), f(r.closureTape), f(r.p)) : t('板 {0} + テープ {1}（p = {2} kPa）', f(r.closurePlate), f(r.closureTape), f(r.p)), value: r.closure, unit: 'mm' });
    const names = { sigma: '応力', eps: 'ひずみ', G: '剥離エネルギー', gap: '隙間' };
    const parts = Object.keys(lim).filter(k => lim[k] !== null).map(k => (r.out[k] ? t('{0} {1} 超（範囲外）', t(names[k]), f(r.range)) : `${t(names[k])} ${f(lim[k])}`));
    rows.push({ out: r.out.S, key: 'S', label: t('反りの合計の上限'), formula: t('S = 各判定の上限のうち最小'), sub: t('{0}。式の範囲 R = {1} = {2}', parts.join(t('、')), r.shape === 'end' ? 'a/50' : 'L/100', f(r.range)), value: r.S, unit: 'mm' });
    return rows;
  }

  const api = { TAPES, MATERIALS, ALLOW, CONDITIONS, EXAMPLE, flexural, springback, springbackCurl, gapClosure, analyze, explainRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WARP = api;
})(typeof self !== 'undefined' ? self : this);
