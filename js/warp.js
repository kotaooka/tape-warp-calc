(function (root) {
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./tape-data.js') : root.TAPE_DATA;
  const { TAPES, MATERIALS, ALLOW, CONDITIONS } = DATA;

  const EXAMPLE = {
    tape: 'GT7108', cond: 'high', sub: 'min', Et: 0.4,
    L: 150, b: 12, press: 'roller', p: 100, shape: 'bow', a: 40, mount: 'strip', support: 'clamp', ell: null, e: 0,
    A: { mat: 'PC', E: 2400, nu: 0.37, t: 2, B: 30, d: 0.3 },
    B: { mat: 'ABS', E: 2300, nu: 0.35, t: 3, B: 30, d: 0.2 },
    allow: 'static', sigmaAllow: 1.7, epsAllow: '', sf: 2, push: 40, pushUnit: 'N'
  };
  const GF = 0.00980665;
  const P_REC = 100, P_TOL = 0.95;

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

  function piecewise(beta, xs, kap, fnd = null, left = 'free') {
    const lam = [[-beta, beta], [beta, beta]];
    const pw = (l, n) => { let re = 1, im = 0; for (let i = 0; i < n; i++) [re, im] = [re * l[0] - im * l[1], re * l[1] + im * l[0]]; return [re, im]; };
    const P = lam.map(l => [0, 1, 2, 3].map(n => pw(l, n)));
    const FALL = [[1, 1, 1, 1], [0, 1, 2, 3], [0, 0, 2, 6], [0, 0, 0, 6]];
    const basis = (j, x, n) => {
      if (fnd && !fnd[j]) {
        const Lj = xs[j + 1] - xs[j], tau = (x - xs[j]) / Lj;
        return [0, 1, 2, 3].map(m => m < n ? 0 : FALL[n][m] * tau ** (m - n) / Lj ** n);
      }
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
    if (left === 'clamp') { rows.push(row(0, xs[0], 0)); rhs.push(0); rows.push(row(0, xs[0], 1)); rhs.push(0); }
    else if (left === 'pin') { rows.push(row(0, xs[0], 0)); rhs.push(0); rows.push(row(0, xs[0], 2)); rhs.push(kap[0]); }
    else { rows.push(row(0, xs[0], 2)); rhs.push(kap[0]); rows.push(row(0, xs[0], 3)); rhs.push(0); }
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

  function springbackBolt({ EIA, EIB, k, L, a, kappa, x1, x2, support }) {
    const compliance = 1 / EIA + 1 / EIB;
    if (!(compliance > 0)) return { error: '2枚とも剛体では、板が平らに押し付けられないので計算できません。' };
    const beta = (k * compliance / 4) ** 0.25, h = L / 2, xj = h - a;
    const pts = [...new Set([-h, x1, x2, h, ...(xj > -h + 1e-12 * L ? [xj] : [])].map(v => +v.toPrecision(15)))].sort((p, q) => p - q).filter((v, i, arr) => i === 0 || v - arr[i - 1] > 1e-12 * L);
    const kap = [], fnd = [];
    for (let j = 0; j < pts.length - 1; j++) { const m = (pts[j] + pts[j + 1]) / 2; kap.push(m > xj ? kappa : 0); fnd.push(m > x1 && m < x2); }
    const u = piecewise(beta, pts, kap, fnd, support);
    const M = 4000;
    let iMax = 0, iMin = 0, vMax = -Infinity, vMin = Infinity;
    const at = i => x1 + (x2 - x1) * i / M;
    for (let i = 0; i <= M; i++) { const v = u(at(i)); if (v > vMax) { vMax = v; iMax = i; } if (v < vMin) { vMin = v; iMin = i; } }
    const refine = (i, sgn) => {
      let lo = at(Math.max(0, i - 1)), hi = at(Math.min(M, i + 1));
      for (let r = 0; r < 80; r++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (sgn * u(m1) > sgn * u(m2)) hi = m2; else lo = m1; }
      const xm = (lo + hi) / 2, cand = [at(i), xm].sort((p, q) => sgn * u(q) - sgn * u(p));
      return cand[0];
    };
    const xMax = refine(iMax, 1), xMin = refine(iMin, -1);
    const n = 4000, dz = (x2 - x1) / n;
    let integ = 0, tlen = 0;
    for (let i = 0; i <= n; i++) { const v = Math.max(0, u(x1 + i * dz)), w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2; integ += w * v; if (i < n && u(x1 + (i + 0.5) * dz) > 0) tlen += dz; }
    let neg = 0;
    for (let i = 0; i <= n; i++) neg += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * Math.max(0, -u(x1 + i * dz));
    return { beta, u, uEnd: Math.max(0, u(xMax)), xMax, uMin: u(xMin), xMin, tensionLen: tlen, tensionInt: integ * dz / 3, reverseInt: neg * dz / 3 };
  }

  function boltGap({ q, x1, x2, xb, C }) {
    const lo = Math.min(x1, xb), hi = Math.min(x2, xb);
    const near = hi > lo ? (xb * hi ** 3 / 6 - hi ** 4 / 24) - (xb * lo ** 3 / 6 - lo ** 4 / 24) : 0;
    const a2 = Math.max(x1, xb), b2 = x2;
    const far = b2 > a2 ? xb * xb * (3 * b2 * b2 / 2 - xb * b2) / 6 - xb * xb * (3 * a2 * a2 / 2 - xb * a2) / 6 : 0;
    return q * (near + far) * C;
  }

  function springbackCurl({ EIA, EIB, k, L, a, kappa }) {
    const compliance = 1 / EIA + 1 / EIB;
    if (!(compliance > 0)) return { error: '2枚とも剛体では、板が平らに押し付けられないので計算できません。' };
    const beta = (k * compliance / 4) ** 0.25, h = L / 2;
    const u = a >= L ? piecewise(beta, [-h, h], [kappa]) : piecewise(beta, [-h, h - a, h], [0, kappa]);
    return { beta, uEnd: u(h), u, ...tension(u, h, -h, beta) };
  }

  function pointDefl(x, xc) {
    return x <= xc ? x * x * (3 * xc - x) / 6 : xc * xc * (3 * x - xc) / 6;
  }

  function pressedShape({ point, support, L, x1, x2, ell, EIA, EIB, Preq, p, closure, dA, dB, shapeAt }) {
    const xc = (x1 + x2) / 2 + L / 2, dsum = dA + dB;
    if (support === 'pin') {
      const turn = d => x => d * shapeAt(xc - L / 2) * (x + L / 2) / xc;
      return { closed: true, A: turn(point ? dsum : dA), B: turn(point ? 0 : dB) };
    }
    const closed = dsum <= closure * (1 + 1e-12);
    if (point) {
      return { closed, A: x => Preq * pointDefl(x + L / 2, xc) / EIA, B: () => 0 };
    }
    const q = p / 1000 * ell * Math.min(1, dsum / closure);
    const defl = EI => x => boltGap({ q, x1: x1 + L / 2, x2: x2 + L / 2, xb: x + L / 2, C: 1 / EI });
    return { closed, A: defl(EIA), B: defl(EIB) };
  }

  function gapClosure({ p, b, L, arm, EIA, EIB }) {
    const q = p * b, a = arm === undefined ? L / 2 : arm;
    return q * a ** 4 / 8 * (1 / EIA + 1 / EIB);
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
    const platen = inp.press === 'platen', point = inp.press === 'point';
    const noGap = platen || (inp.mount === 'bolt' && inp.support === 'pin'), pushed = point && !noGap;
    const pushUnit = pushed ? inp.pushUnit : null;
    const push = pushed ? num(inp.push) * (pushUnit === 'gf' ? GF : 1) : null;
    if (pushed && !['N', 'gf'].includes(pushUnit)) bad.push('pushUnit');
    else if (pushed && !(push > 0)) bad.push('push');
    const shape = inp.shape === undefined || inp.shape === null || inp.shape === '' ? 'bow' : inp.shape;
    if (!['bow', 'end'].includes(shape)) bad.push('shape');
    const a = shape === 'end' ? num(inp.a) : null;
    if (shape === 'end' && !(a >= A_MIN && (!(L > 0) || a <= L * (1 + 1e-12)))) bad.push('a');
    if (!noGap && !point && !(p > 0)) bad.push('p');
    if (!(sf >= 1)) bad.push('sf');
    const allowRow = ALLOW.find(a => a.id === inp.allow) || ALLOW[0];
    const sigKPa = allowRow.id === 'custom' ? num(inp.sigmaAllow) : allowRow.kPa;
    if (!(sigKPa > 0)) bad.push('sigmaAllow');
    const epsIn = inp.epsAllow === '' || inp.epsAllow === null || inp.epsAllow === undefined ? null : num(inp.epsAllow);
    if (epsIn !== null && !(epsIn > 0)) bad.push('epsAllow');
    const A = part(inp, 'A', bad), B = part(inp, 'B', bad);
    const mount = inp.mount === undefined || inp.mount === null || inp.mount === '' ? 'strip' : inp.mount;
    if (!['strip', 'bolt'].includes(mount)) bad.push('mount');
    const bolt = mount === 'bolt';
    if (point && !bolt) bad.push('press');
    const support = !bolt ? null : inp.support === undefined || inp.support === null || inp.support === '' ? 'clamp' : inp.support;
    if (bolt && !['clamp', 'pin'].includes(support)) bad.push('support');
    const ell = bolt ? (inp.ell === undefined || inp.ell === null || inp.ell === '' ? Math.min(A.B, B.B) : num(inp.ell)) : null;
    const eOff = bolt ? (inp.e === undefined || inp.e === null || inp.e === '' ? 0 : num(inp.e)) : null;
    if (bolt) {
      if (!(ell > 0) || (A.B > 0 && B.B > 0 && ell > Math.min(A.B, B.B) * (1 + 1e-12))) bad.push('ell');
      if (!(eOff >= 0) || (L > 0 && b > 0 && eOff + b > L * (1 + 1e-12))) bad.push('e');
    } else if (b > 0 && A.B > 0 && B.B > 0 && b > Math.min(A.B, B.B)) bad.push('b');
    if (bad.length) return { error: '入力を確かめてください。', bad };

    const h = tape.h;
    const ks = Et / h, tw = bolt ? ell : b, k = ks * tw;
    const x2 = bolt ? L / 2 - eOff : L / 2, x1 = bolt ? Math.max(-L / 2, x2 - b) : -L / 2;
    const EIA = A.rigid ? Infinity : flexural(A.E, A.nu, A.B, A.t);
    const EIB = B.rigid ? Infinity : flexural(B.E, B.nu, B.B, B.t);
    const unit = bolt ? springbackBolt({ EIA, EIB, k, L, a: shape === 'end' ? Math.min(a, L) : L, kappa: shape === 'end' ? 2 / (a * a) : 8 / (L * L), x1, x2, support }) : shape === 'end' ? springbackCurl({ EIA, EIB, k, L, a: Math.min(a, L), kappa: 2 / (a * a) }) : springback({ EIA, EIB, k, L, kappa0: 8 / (L * L) });
    if (unit.error) return { error: unit.error, bad: ['A.mat', 'B.mat'] };

    const peelSub = inp.sub === 'paint' ? tape.peel.paint[cond] : inp.sub === 'pvc' ? tape.peel.pvc[cond] : Math.min(tape.peel.paint[cond], tape.peel.pvc[cond]);
    const Gc = 2 * peelSub / 10;
    const peelAllow = peelSub / 10 / sf;
    const peelUnit = ks * unit.tensionInt;
    const sigAllow = sigKPa / 1000;
    const epsAllow = epsIn === null ? null : epsIn / 100;

    const resp = dsum => {
      const uEnd = unit.uEnd * dsum;
      return { uEnd, sigma: ks * uEnd, eps: uEnd / h, G: 0.5 * ks * uEnd * uEnd };
    };
    const one = resp(1);
    const arm = shape === 'end' ? Math.min(a, L) : L / 2;
    const shapeAt = bolt && shape === 'bow' ? (x => 4 * ((x + L / 2) / L) ** 2) : shape === 'end' ? (x => x > L / 2 - a ? ((x - (L / 2 - a)) / a) ** 2 : 0) : (x => (2 * x / L) ** 2);
    let closure = null, closurePlate = null, gapEdge = null, need = null, xc = null;
    if (point && !noGap) {
      const C = 1 / EIA;
      xc = (x1 + x2) / 2;
      need = 0; closure = Infinity;
      for (const [x, name] of [[x1, 'inner'], [x2, 'outer']]) {
        const g = shapeAt(x);
        if (!(g > 0)) continue;
        const per = C * pointDefl(x + L / 2, xc + L / 2);
        if (g / per > need) { need = g / per; closure = push / need; closurePlate = push * per; gapEdge = { edge: name, gap: g, x, per }; }
      }
    } else if (bolt && !noGap) {
      const C = 1 / EIA + 1 / EIB, q = p / 1000 * ell;
      let best = Infinity;
      for (const [x, name] of [[x1, 'inner'], [x2, 'outer']]) {
        const g = shapeAt(x);
        if (!(g > 0)) continue;
        const pl = boltGap({ q, x1: x1 + L / 2, x2: x2 + L / 2, xb: x + L / 2, C });
        const lim = pl / g;
        if (lim < best) { best = lim; closurePlate = pl; gapEdge = { edge: name, gap: g, x }; }
      }
      closure = best;
    } else if (!noGap) {
      closure = closurePlate = gapClosure({ p: p / 1000, b, L, arm, EIA, EIB });
    }
    const limits = {
      sigma: one.sigma > 0 ? sigAllow / one.sigma : Infinity,
      eps: epsAllow === null ? null : one.eps > 0 ? epsAllow / one.eps : Infinity,
      peel: peelUnit > 0 ? peelAllow / peelUnit : Infinity,
      G: one.G > 0 ? Math.sqrt((Gc / sf) / one.G) : Infinity,
      gap: closure
    };
    const S = Math.min(...Object.values(limits).filter(v => v !== null));
    const S0 = Math.min(...['sigma', 'eps', 'peel', 'G'].map(k => limits[k]).filter(v => v !== null));
    const Speel = Math.min(...['peel', 'G', 'gap'].map(k => limits[k]).filter(v => v !== null));
    const range = shape === 'end' ? Math.min(a, L) / 50 : L / 100;
    const isOut = v => v === null ? null : v > range * (1 + 1e-12);
    const out = { sigma: isOut(limits.sigma), eps: isOut(limits.eps), peel: isOut(limits.peel), G: isOut(limits.G), gap: isOut(limits.gap), S: isOut(S), Speel: isOut(Speel) };

    const force = d => need === null ? null : d > 0 ? need * d : 0;
    const pressed = bolt && !platen ? pressedShape({ point, support, L, x1, x2, ell, EIA, EIB, Preq: need === null ? null : Math.min(push, force(A.d + B.d)), p, closure, dA: A.d, dB: B.d, shapeAt }) : null;
    const dsum = A.d + B.d, ddiff = Math.abs(A.d - B.d);
    const r = resp(dsum);
    const judge = (value, allow) => allow === null ? { value, allow, ratio: null, ok: null } : { value, allow, ratio: value === 0 ? 0 : value / allow, ok: value <= allow * (1 + 1e-12) };
    const checks = {
      sigma: judge(r.sigma, sigAllow),
      eps: judge(r.eps, epsAllow),
      peel: judge(peelUnit * dsum, peelAllow),
      G: judge(r.G, Gc / sf),
      gap: noGap ? { value: dsum, allow: null, ratio: null, ok: null } : judge(dsum, closure)
    };
    const level = checks.gap.ok === false ? 'gap' : checks.peel.ok === false || checks.G.ok === false ? 'peel' : checks.sigma.ok === false || checks.eps.ok === false ? 'try' : 'ok';
    const ok = level === 'ok';
    const sr = resp(ddiff);
    const refRow = (u, q, d) => {
      const ratio = { sigma: ks * u / sigAllow, eps: epsAllow === null ? 0 : u / h / epsAllow, peel: q / peelAllow, G: 0.5 * ks * u * u / (Gc / sf), gap: d === null || noGap || d === 0 ? 0 : d / closure };
      const worst = keys => keys.reduce((m, k) => (ratio[k] > ratio[m] ? k : m));
      const over = k => ratio[k] > 1 + 1e-12, hardBy = worst(['peel', 'G', 'gap']), softBy = worst(['sigma', 'eps']);
      const by = over(hardBy) ? hardBy : over(softBy) ? softBy : 'sigma';
      return { sigma: ks * u, eps: u / h, ratio: ratio[by], by, ok: !over(hardBy) && !over(softBy), hard: over(hardBy) };
    };
    const same = { dsum: ddiff, ...refRow(sr.uEnd, peelUnit * ddiff, ddiff) };
    const uRev = unit.uMin === undefined ? 0 : -Math.min(0, unit.uMin) * dsum;
    const center = shape === 'end' && !bolt ? null : refRow(uRev, bolt ? ks * unit.reverseInt * dsum : peelUnit * dsum, null);

    const N = 121;
    const xs = Array.from({ length: N }, (_, i) => -L / 2 + L * i / (N - 1));
    if (shape === 'end') { const a2 = Math.min(a, L); for (let i = 1; i < 80; i++) xs.push(L / 2 - a2 + a2 * i / 80); }
    if (bolt) for (let i = 0; i <= 60; i++) xs.push(x1 + (x2 - x1) * i / 60);
    xs.sort((p, q) => p - q);
    const dist = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 1e-9 * L).map(x => {
      const u = unit.u(x) * dsum;
      return { x, u, sigma: ks * u, tape: !bolt || (x >= x1 - 1e-9 * L && x <= x2 + 1e-9 * L) };
    });

    const sag = f => { let m = 0; for (let i = 0; i <= 1000; i++) m = Math.max(m, -f(-L / 2 + L * i / 1000)); return Math.max(m, -f(x1), -f(x2)); };
    const pressSag = pressed ? sag(x => dsum * shapeAt(x) - pressed.A(x) - pressed.B(x)) : 0, freeSag = bolt ? sag(x => unit.u(x) * dsum) : 0;
    const bend = noGap || dsum === 0 ? 0 : dsum / closure;
    const pressure = noGap ? null : (point ? push / (ell * b) * 1000 : p) * Math.max(0, 1 - bend);
    const pressRec = pressure === null || bend > 1 || pressure >= P_REC * P_TOL ? null : { kPa: P_REC + (point ? 0 : p * bend), force: point ? P_REC / 1000 * ell * b + need * dsum : null };

    return {
      tape, h, ks, k, EIA, EIB, beta: unit.beta, betaL: unit.beta * L,
      mount, support, ell, e: eOff, x1, x2, noGap, gapEdge, uAt: x => unit.u(x) * dsum, xMax: bolt ? unit.xMax : L / 2,
      M: (shape === 'end' ? 2 / (a * a) : 8 / (L * L)) * dsum / (1 / EIA + 1 / EIB),
      peel: peelSub, Gc, sigAllow, epsAllow, sf, peelAllow, peelForce: peelUnit * dsum, Speel, level,
      dsum, ddiff, uEnd: r.uEnd, sigma: r.sigma, eps: r.eps, G: r.G,
      kappa: (shape === 'end' ? 2 / (a * a) : 8 / (L * L)) * dsum, arm, closurePlate, Et,
      pressSag, freeSag, pressure, pressRec, overRange: dsum > range * (1 + 1e-12),
      shape, a, shapeAt, pressed,
      endSlope: shape === 'end' ? 2 * Math.max(A.d, B.d) / a : (bolt ? 8 : 4) * Math.max(A.d, B.d) / L,
      uMin: shape === 'end' && !bolt ? null : unit.uMin * dsum, xMin: shape === 'end' && !bolt ? null : unit.xMin,
      tensionLen: unit.tensionLen, tensionInt: unit.tensionInt * dsum,
      force: ks * tw * unit.tensionInt * dsum, lineLoad: r.sigma * tw, forceAtS: ks * tw * unit.tensionInt * S,
      center,
      closure, limits, S, range, out, checks, ok, same, dist,
      platen, A, B, L, b, p,
      press: platen ? 'platen' : point ? 'point' : 'roller', push, pushUnit, xc,
      pushNeed: need, Preq: need === null ? null : force(dsum), PreqS: need === null ? null : force(Math.min(S0, range)), PreqSOut: need === null ? null : S0 > range * (1 + 1e-12), S0
    };
  }

  function explainRows(r) {
    if (!r || r.error) return [];
    const f = v => !Number.isFinite(v) ? '∞' : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(3).replace(/\.?0+e/, 'e').replace('e-', ' × 10^-') : String(+v.toPrecision(4));
    const ei = (P, n) => P.rigid
      ? { key: `EI${n}`, label: t('部品{0}の曲げ剛性', n), formula: t('EI_{0} = ∞（剛体）', n), sub: t('剛体として扱う'), value: Infinity, unit: 'N·mm²' }
      : { key: `EI${n}`, label: t('部品{0}の曲げ剛性', n), formula: `EI_${n} = E·B·t³ / (12(1 − ν²))`, sub: `${f(P.E)} × ${f(P.B)} × ${f(P.t)}³ / (12 × (1 − ${f(P.nu)}²))`, value: r[`EI${n}`], unit: 'N·mm²' };
    const end = r.shape === 'end', bolt = r.mount === 'bolt';
    const inv = `1/${f(r.EIA)} + 1/${f(r.EIB)}`.replace(/1\/∞/g, '0');
    const ks = r.ks, uE = r.uEnd;
    const lim = r.limits;
    const rows = [
      ei(r.A, 'A'), ei(r.B, 'B'),
      bolt
        ? { key: 'k', label: t('テープのばね定数（長さ1mmあたり）'), formula: 'k = (E_t / h)·ℓ', sub: `(${f(r.Et)} / ${f(r.h)}) × ${f(r.ell)}`, value: r.k, unit: 'N/mm²' }
        : { key: 'k', label: t('テープのばね定数（長さ1mmあたり）'), formula: 'k = (E_t / h)·b', sub: `(${f(r.Et)} / ${f(r.h)}) × ${f(r.b)}`, value: r.k, unit: 'N/mm²' },
      { key: 'beta', label: t('板とテープの硬さの比'), formula: 'β = [k(1/EI_A + 1/EI_B) / 4]^(1/4)', sub: `[${f(r.k)} × (${inv}) / 4]^(1/4)`, value: r.beta, unit: '1/mm' },
      bolt
        ? { key: 'betaB', label: t('テープ幅の目安（1より小さいとテープの帯が一緒に傾く）'), formula: 'βb', sub: `${f(r.beta)} × ${f(r.b)}`, value: r.beta * r.b, unit: '' }
        : { key: 'betaL', label: t('長さの目安（4より大きいと端だけで支える）'), formula: 'βL', sub: `${f(r.beta)} × ${f(r.L)}`, value: r.betaL, unit: '' },
      end
        ? { key: 'kappa', label: t('戻ろうとする曲率'), formula: 'κ = 2(δ_A + δ_B) / a²', sub: `2 × ${f(r.dsum)} / ${f(r.a)}²`, value: r.kappa, unit: '1/mm' }
        : { key: 'kappa', label: t('戻ろうとする曲率'), formula: 'κ = 8(δ_A + δ_B) / L²', sub: `8 × ${f(r.dsum)} / ${f(r.L)}²`, value: r.kappa, unit: '1/mm' },
      ...(bolt ? [
        { key: 'M', label: t('板を平らにしておくモーメント'), formula: 'M = κ / (1/EI_A + 1/EI_B)', sub: `${f(r.kappa)} / (${inv})`, value: r.M, unit: 'N·mm' },
        ...(r.support === 'clamp' ? [{ key: 'sigRigid', label: t('ボルトの所が固定で、テープの帯が板より十分回りにくく、帯の中で板が曲がらないとき（βb が小さいとき）の縁の応力の目安（ピンでは使えない）'), formula: 'σ ≈ 6M / (ℓ·b²)', sub: t('6 × {0} / ({1} × {2}²) × 1000（MPa → kPa）', f(r.M), f(r.ell), f(r.b)), value: 6 * r.M / (r.ell * r.b * r.b) * 1000, unit: 'kPa' }] : [])
      ] : []),
      bolt
        ? { key: 'uEnd', label: t('テープの範囲でいちばん大きい伸び'), formula: t('u⁗ + 4β⁴u = 0（テープの範囲）と u⁗ = 0（ほか）を、ボルトで u = 0・{0} として解いた最大 u_端', r.support === 'pin' ? "u″ = κ" : "u′ = 0"), sub: t('板の端から {0} mm の所', f(r.L / 2 - r.xMax)), value: uE * 1000, unit: 'µm' }
        : { key: 'uEnd', label: t('端の伸び'), formula: t('u⁗ + 4β⁴u = 0 を解いた端の値 u_端'), sub: t('長い板なら κ / (2β²) = {0} µm', f(r.kappa / (2 * r.beta ** 2) * 1000)), value: uE * 1000, unit: 'µm' },
      { key: 'sigma', label: t('端の応力'), formula: t('σ = (E_t / h)·u_端'), sub: t('({0} MPa / {1} mm) × {2} mm × 1000（MPa → kPa）', f(r.Et), f(r.h), f(uE)), value: ks * uE * 1000, unit: 'kPa' },
      { key: 'sigAllow', label: t('許容応力（入力の値）'), formula: t('σ ≤ 許容応力'), sub: `${f(r.sigAllow * 1000)} kPa`, value: r.sigAllow * 1000, unit: 'kPa' },
      { key: 'eps', label: t('端のひずみ'), formula: t('ε = u_端 / h'), sub: t('{0} mm / {1} mm × 100（→ %）', f(uE), f(r.h)), value: uE / r.h * 100, unit: '%' },
      ...(r.epsAllow === null ? [] : [{ key: 'epsAllow', label: t('許容ひずみ（入力の値）'), formula: t('ε ≤ 許容ひずみ'), sub: `${f(r.epsAllow * 100)} %`, value: r.epsAllow * 100, unit: '%' }]),
      { key: 'G', label: t('剥離エネルギー'), formula: t('G = ½·(E_t / h)·u_端²'), sub: t('0.5 × ({0} / {1}) × {2}² × 1000（N/mm → J/m²）', f(r.Et), f(r.h), f(uE)), value: r.G * 1000, unit: 'J/m²' },
      { key: 'peel', label: t('剥離の力（引張の合計 ÷ {0}）', bolt ? 'ℓ' : 'b'), formula: 'q = (E_t / h)·∫u⁺dx', sub: t('({0} / {1}) × {2} mm²（∫u⁺dx は引張の部分の伸びの積分）', f(r.Et), f(r.h), f(r.tensionInt)), value: r.peelForce, unit: 'N/mm' },
      { key: 'peelAllow', label: t('許容の剥離の力'), formula: t('P / 安全率'), sub: t('{0} N/cm ÷ 10（→ N/mm）÷ {1}', f(r.peel), f(r.sf)), value: r.peelAllow, unit: 'N/mm' },
      { key: 'Gallow', label: t('許容の剥離エネルギー'), formula: t('G_c / 安全率 = 2P / 安全率'), sub: t('2 × {0} N/cm ÷ 10（→ N/mm）÷ {1} × 1000（→ J/m²）', f(r.peel), f(r.sf)), value: r.Gc / r.sf * 1000, unit: 'J/m²' }
    ];
    if (r.press === 'point' && !r.noGap) {
      rows.push({ out: r.out.gap, key: 'closure', label: t('押す力で閉じられる反りの合計'), formula: t('P·w(x) / EI_A ≥ 縁の元の隙間（押すのは部品A、Bは動かない）。w(x) = x²(3x_c − x)/6（x ≦ x_c）、x_c²(3x − x_c)/6（x > x_c）'), sub: r.out.gap ? t('式の範囲外（R = {0} を超える。十分に閉じる）', f(r.range)) : t('{0}の縁：板のたわみ {1} ÷ 反りの合計 1 mm あたりの元の隙間 {2}（P = {3} N、x_c = {4} mm）', t(r.gapEdge.edge === 'inner' ? 'テープの内側' : 'テープの外側'), f(r.closurePlate), f(r.gapEdge.gap), f(r.push), f(r.xc + r.L / 2)), value: r.closure, unit: 'mm' });
      const per = r.gapEdge ? r.gapEdge.per : null;
      const none = t('テープの所に元の隙間が無いので 0');
      rows.push({ key: 'Preq', label: t('入れた反りを閉じるのに要る力'), formula: t('P_要 = (δ_A + δ_B) × 縁の元の隙間 ÷ 1 N あたり閉じられる量（厳しい方の縁）'), sub: per === null ? none : `${f(r.dsum)} × ${f(r.gapEdge.gap)} / ${f(per)}`, value: r.Preq, unit: 'N' });
      rows.push({ key: 'PreqS', label: t('上限の反りを閉じるのに要る力'), formula: t('P_上限 = S_0 × 縁の元の隙間 ÷ 1 N あたり閉じられる量。S_0 は応力・ひずみ・剥離の力・剥離エネルギーで決まる上限のうち最小（R を超えるときは R）'), sub: per === null ? none : `${f(Math.min(r.S0, r.range))} × ${f(r.gapEdge.gap)} / ${f(per)}`, value: r.PreqS, unit: 'N' });
    } else if (bolt && !r.noGap) rows.push({ out: r.out.gap, key: 'closure', label: t('圧着で閉じられる反りの合計'), formula: t('テープの所だけに p·ℓ を掛けた片持ち梁のたわみ ≥ 縁の元の隙間'), sub: r.out.gap ? t('式の範囲外（R = {0} を超える。十分に閉じる）', f(r.range)) : t('{0}の縁：板のたわみ {1} ÷ 反りの合計 1 mm あたりの元の隙間 {2}（p = {3} kPa）', t(r.gapEdge.edge === 'inner' ? 'テープの内側' : 'テープの外側'), f(r.closurePlate), f(r.gapEdge.gap), f(r.p)), value: r.closure, unit: 'mm' });
    if (!bolt && !r.platen) rows.push({ out: r.out.gap, key: 'closure', label: t('圧着で閉じられる隙間'), formula: `p·b·${end ? 'a' : '(L/2)'}⁴/8 × (1/EI_A + 1/EI_B)`, sub: r.out.gap ? t('板のたわみが R = {0} を超えるので式の範囲外（十分に閉じる）。p = {1} kPa', f(r.range), f(r.p)) : t('板のたわみ {0}（p = {1} kPa）', f(r.closurePlate), f(r.p)), value: r.closure, unit: 'mm' });
    const names = { sigma: '応力', eps: 'ひずみ', peel: '剥離の力', G: '剥離エネルギー', gap: '隙間' };
    const part = k => (r.out[k] ? t('{0} {1} 超（範囲外）', t(names[k]), f(r.range)) : `${t(names[k])} ${f(lim[k])}`);
    const parts = Object.keys(lim).filter(k => lim[k] !== null).map(part);
    rows.push({ out: r.out.Speel, key: 'Speel', label: t('剥がれの上限（反りの合計。これを超えると ✕）'), formula: t('S_剥 = 剥離の力・剥離エネルギー・隙間の上限のうち最小'), sub: t('{0}。式の範囲 R = {1}', ['peel', 'G', 'gap'].filter(k => lim[k] !== null).map(part).join(t('、')), f(r.range)), value: r.Speel, unit: 'mm' });
    rows.push({ out: r.out.S, key: 'S', label: t('安全の上限（反りの合計。これまでなら ○）'), formula: t('S = 各判定の上限のうち最小'), sub: t('{0}。式の範囲 R = {1} = {2}', parts.join(t('、')), r.shape === 'end' ? 'a/50' : 'L/100', f(r.range)), value: r.S, unit: 'mm' });
    return rows;
  }

  const api = { TAPES, MATERIALS, ALLOW, CONDITIONS, EXAMPLE, GF, pointDefl, flexural, springback, springbackCurl, gapClosure, analyze, explainRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WARP = api;
})(typeof self !== 'undefined' ? self : this);
