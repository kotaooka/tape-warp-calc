(function (root) {
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./tape-data.js') : root.TAPE_DATA;
  const { TAPES, MATERIALS, ALLOW, CONDITIONS } = DATA;

  const EXAMPLE = {
    tape: 'GT7108', cond: 'high', sub: 'min', Et: 1.0,
    L: 150, b: 12, press: 'roller', p: 100,
    A: { mat: 'PC', E: 2400, nu: 0.37, t: 2, B: 30, d: 0.3 },
    B: { mat: 'ABS', E: 2300, nu: 0.35, t: 3, B: 30, d: 0.2 },
    allow: 'static', sigmaAllow: 1.7, epsAllow: '', sf: 2
  };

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
    let z = 0;
    if (u(h) > 0) {
      let prev = h;
      for (let i = M - 1; i >= 0; i--) { const x = h * i / M; if (u(x) <= 0) { let p = x, q = prev; for (let j = 0; j < 80; j++) { const m = (p + q) / 2; if (u(m) <= 0) p = m; else q = m; } z = (p + q) / 2; break; } prev = x; }
    }
    const n = 2000, dz = (h - z) / n;
    let integ = u(z) + u(h);
    for (let i = 1; i < n; i++) integ += (i % 2 ? 4 : 2) * u(z + i * dz);
    integ *= dz / 3;
    return { beta, uEnd: u(h), u, uMin: Math.min(bu, u(lo)), xMin: lo, tensionLen: h - z, tensionInt: u(h) > 0 ? integ : 0 };
  }

  function gapClosure({ p, b, L, EIA, EIB, h, Et }) {
    const q = p * b, a = L / 2;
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
    const unit = springback({ EIA, EIB, k, L, kappa0: 8 / (L * L) });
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
    const closure = platen ? null : gapClosure({ p: p / 1000, b, L, EIA, EIB, h, Et });
    const limits = {
      sigma: sigAllow / one.sigma,
      eps: epsAllow === null ? null : epsAllow / one.eps,
      G: Math.sqrt((Gc / sf) / one.G),
      gap: closure
    };
    const S = Math.min(...Object.values(limits).filter(v => v !== null));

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
    const dist = Array.from({ length: N }, (_, i) => {
      const x = -L / 2 + L * i / (N - 1);
      const u = unit.u(x) * dsum;
      return { x, u, sigma: ks * u };
    });

    return {
      tape, h, ks, k, EIA, EIB, beta: unit.beta, betaL: unit.beta * L,
      peel: peelSub, Gc, sigAllow, epsAllow, sf,
      dsum, ddiff, uEnd: r.uEnd, sigma: r.sigma, eps: r.eps, G: r.G,
      uMin: unit.uMin * dsum, xMin: unit.xMin,
      tensionLen: unit.tensionLen, tensionInt: unit.tensionInt * dsum,
      force: ks * b * unit.tensionInt * dsum, lineLoad: r.sigma * b, forceAtS: ks * b * unit.tensionInt * S,
      center: { sigma: -ks * unit.uMin * dsum, eps: -unit.uMin * dsum / h, ratio: -ks * unit.uMin * dsum / sigAllow },
      closure, limits, S, checks, ok, same, dist,
      platen, A, B, L, b, p
    };
  }

  const api = { TAPES, MATERIALS, ALLOW, CONDITIONS, EXAMPLE, flexural, springback, gapClosure, analyze };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WARP = api;
})(typeof self !== 'undefined' ? self : this);
