(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Cantilever = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const GF = 0.00980665;

  function spring(E, b, h, L) {
    const I = b * h * h * h / 12;
    return { I, k: 3 * E * I / (L * L * L) };
  }

  function spread({ E, b, h, L, th, pe, tl }) {
    const kMin = spring(E * (1 - pe / 100), b, h - th, L + tl).k;
    const kMax = spring(E * (1 + pe / 100), b, h + th, L - tl).k;
    return {
      kMin, kMax,
      kh: [spring(E, b, h - th, L).k, spring(E, b, h + th, L).k],
      ke: [E * (1 - pe / 100), E * (1 + pe / 100)],
      kl: [spring(E, b, h, L + tl).k, spring(E, b, h, L - tl).k],
    };
  }

  const half = (lo, hi, mid) => (hi - lo) / 2 / mid * 100;

  function common(x, k, I, P, d) {
    const M = P * x.L;
    const sigma = 6 * M / (x.b * x.h * x.h);
    return { I, k, P, Pgf: P / GF, d, M, sigma, eps: sigma / x.E };
  }

  function forward(x) {
    const { I, k } = spring(x.E, x.b, x.h, x.L);
    const s = spread(x);
    const P = k * x.d;
    return Object.assign(common(x, k, I, P, x.d), {
      kMin: s.kMin, kMax: s.kMax, lo: s.kMin * x.d, hi: s.kMax * x.d,
      cH: half(s.kh[0], s.kh[1], k), cE: x.pe, cL: half(s.kl[0], s.kl[1], k),
    });
  }

  function inverse(x) {
    const { I, k } = spring(x.E, x.b, x.h, x.L);
    const s = spread(x);
    const d = x.P / k;
    const P = x.P;
    const r = k / x.E;
    return Object.assign(common(x, k, I, P, d), {
      kMin: s.kMin, kMax: s.kMax, lo: P / s.kMax, hi: P / s.kMin,
      cH: half(P / s.kh[1], P / s.kh[0], d), cE: half(P / (r * s.ke[1]), P / (r * s.ke[0]), d),
      cL: half(P / s.kl[1], P / s.kl[0], d),
    });
  }

  function parseNum(s) {
    if (typeof s === 'number') return s;
    if (s === undefined || s === null) return NaN;
    const z = String(s).trim()
      .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/[．。]/g, '.').replace(/[−－ー‐–—]/g, '-').replace(/[＋]/g, '+');
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(z)) return NaN;
    return Number(z);
  }

  const EMAX = 1e6, LMAX = 1e5, PMAX = 1e6;
  const MSG = {
    empty: '数値を入れてください。',
    comma: 'コンマは使えません。小数点は「.」で入れてください。',
    huge: '大きすぎて計算できない数値です。',
    E: '0より大きく1000000 MPaより小さい値を入れてください。',
    len: '0より大きく100000 mmより小さい値を入れてください。',
    d: '0より大きく、距離Lより小さい値を入れてください。',
    P: '0より大きく1000000 N（約101971621 gf）より小さい値を入れてください。',
    th: '0以上で、板厚より小さい値を入れてください。',
    pe: '0以上100より小さい値を入れてください。',
    tl: '0以上で、距離Lより小さい値を入れてください。',
  };

  function validate(raw, mode) {
    const errors = {};
    const values = {};
    function read(key, ok, msg) {
      const s = raw[key] === undefined || raw[key] === null ? '' : String(raw[key]).trim();
      if (s === '') { errors[key] = MSG.empty; return; }
      if (/[,，]/.test(s)) { errors[key] = MSG.comma; return; }
      const v = parseNum(s);
      if (Number.isNaN(v)) { errors[key] = MSG.empty; return; }
      if (!Number.isFinite(v)) { errors[key] = MSG.huge; return; }
      if (!ok(v)) { errors[key] = MSG[msg]; return; }
      values[key] = v;
    }
    const pos = max => v => v > 0 && v < max;
    read('E', pos(EMAX), 'E');
    read('b', pos(LMAX), 'len');
    read('h', pos(LMAX), 'len');
    read('L', pos(LMAX), 'len');
    const L = values.L, h = values.h;
    if (mode === 'inverse') {
      const g = raw.unit === 'gf' ? GF : 1;
      read('P', v => v > 0 && v * g < PMAX, 'P');
      if ('P' in values) values.P *= g;
    } else {
      read('d', v => v > 0 && (L === undefined || v < L), 'd');
    }
    read('th', v => v >= 0 && (h === undefined || v < h), 'th');
    read('pe', v => v >= 0 && v < 100, 'pe');
    read('tl', v => v >= 0 && (L === undefined || v < L), 'tl');
    return { ok: Object.keys(errors).length === 0, errors, values };
  }

  function notes(v, r, mode) {
    const out = [];
    if (r.d >= v.L) return ['tooLarge'];
    if ((mode === 'inverse' ? r.hi : r.d) >= v.L - (v.tl || 0)) out.push('rangeOver');
    if (r.d / v.L > 0.1) out.push('large');
    if (v.L < 10 * v.h * (1 - 1e-12)) out.push('short');
    return out;
  }

  const STEPS = [0.2, 0.5, 1, 1.5, 2];
  function table(v, d) {
    return STEPS.map(m => Object.assign(forward(Object.assign({}, v, { d: d * m })), { hit: m === 1 }));
  }

  return { GF, forward, inverse, parseNum, validate, notes, table, STEPS };
});
