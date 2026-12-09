(function (root) {
  'use strict';

  function nice(v) {
    if (!(v > 0) || !Number.isFinite(v)) return 1;
    const e = Math.floor(Math.log10(v)), f = v / 10 ** e;
    return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * 10 ** e;
  }

  function layout(res, t, Wd = 640, H = 240) {
    const x0 = 40, x1 = Wd - 40, L = res.L, s = (x1 - x0) / L, cy = 124;
    const sx = x => x0 + (x + L / 2) * s;
    const hasWarp = res.dsum > 0;
    const Xw = hasWarp ? nice(40 / (res.dsum * s)) : 1;
    const umax = Math.max(...res.dist.map(d => Math.abs(d.u)));
    const Xu = umax > 0 ? nice(26 / (umax * s)) : 1;
    const tmax = Math.max(res.A.t, res.B.t, res.h);
    const Xt = nice(22 / (tmax * s));
    const tA = Math.max(3, res.A.t * s * Xt), tB = Math.max(3, res.B.t * s * Xt), tp = Math.max(3, res.h * s * Xt);
    const fA = res.A.rigid ? 0 : (1 / res.EIA) / (1 / res.EIA + 1 / res.EIB), fB = 1 - fA;
    const pre = Math.max(0, 1 - Math.min(t, 1)), rel = Math.max(0, t - 1);
    const D = res.dist, X = D.map(d => sx(d.x));
    const bow = (x, d) => d * s * Xw * pre * res.shapeAt(x);
    const yA = D.map(d => cy - tp / 2 - bow(d.x, res.A.d) - d.u * rel * s * Xu * fA);
    const yB = D.map(d => cy + tp / 2 + bow(d.x, res.B.d) + d.u * rel * s * Xu * fB);
    const tTop = D.map((d, i) => rel > 0 ? yA[i] : yB[i] - tp);
    return { Wd, H, x0, x1, cy, s, hasWarp, Xw, Xu, Xt, tA, tB, tp, pre, rel, D, X, yA, yB, tTop };
  }

  function mesh(res, lay, maxSeg = 100) {
    const n = lay.D.length, step = Math.max(1, Math.ceil((n - 1) / maxSeg));
    const tp = i => lay.D[i].tape !== false;
    const set = new Set([n - 1]);
    for (let i = 0; i < n; i += step) set.add(i);
    for (let i = 1; i < n; i++) if (tp(i) !== tp(i - 1)) { set.add(i); set.add(i - 1); }
    const idx = [...set].sort((p, q) => p - q);
    const verts = [], body = [], keys = [];
    const cx = lay.Wd / 2;
    const add = (x, y, z, b) => { verts.push([x - cx, y - lay.cy, z]); body.push(b); return verts.length - 1; };
    const hA = res.A.B * lay.s / 2, hB = res.B.B * lay.s / 2, hT = (res.mount === 'bolt' ? res.ell : res.b) * lay.s / 2;
    idx.forEach(i => {
      const X = lay.X[i], k = {};
      k.AT = [add(X, lay.yA[i] - lay.tA, -hA, 'A'), add(X, lay.yA[i] - lay.tA, hA, 'A')];
      k.A = [add(X, lay.yA[i], -hA, 'A'), add(X, lay.yA[i], hA, 'A')];
      k.T = [add(X, lay.tTop[i], -hT, 'T'), add(X, lay.tTop[i], hT, 'T')];
      k.TB = [add(X, lay.yB[i], -hT, 'T'), add(X, lay.yB[i], hT, 'T')];
      k.B = [add(X, lay.yB[i], -hB, 'B'), add(X, lay.yB[i], hB, 'B')];
      k.BB = [add(X, lay.yB[i] + lay.tB, -hB, 'B'), add(X, lay.yB[i] + lay.tB, hB, 'B')];
      keys.push(k);
    });
    const over = idx.slice(0, -1).map(i => lay.rel > 0.5 && lay.D[i].sigma > res.sigAllow);
    const faces = [];
    const segTape = idx.slice(0, -1).map((i, j) => { for (let m = i; m <= idx[j + 1]; m++) if (!tp(m)) return false; return true; });
    const box = (b, top, bot, cls) => {
      const on = j => b !== 'T' || segTape[j];
      for (let j = 0; j < keys.length - 1; j++) {
        if (!on(j)) continue;
        const p = keys[j], q = keys[j + 1], o = b === 'T' && over[j];
        faces.push({ seg: j, body: b, kind: 'top', over: o, v: [p[top][0], q[top][0], q[top][1], p[top][1]], n0: [0, -1, 0] });
        faces.push({ seg: j, body: b, kind: 'bottom', over: o, v: [p[bot][0], p[bot][1], q[bot][1], q[bot][0]], n0: [0, 1, 0] });
        faces.push({ seg: j, body: b, kind: 'side', over: o, v: [p[top][1], q[top][1], q[bot][1], p[bot][1]], n0: [0, 0, 1] });
        faces.push({ seg: j, body: b, kind: 'side', over: o, v: [p[top][0], p[bot][0], q[bot][0], q[top][0]], n0: [0, 0, -1] });
      }
      for (let j = 0; j < keys.length - 1; j++) {
        if (!on(j)) continue;
        if (j === 0 || !on(j - 1)) { const f = keys[j]; faces.push({ seg: j, body: b, kind: 'end', over: b === 'T' && over[j], v: [f[top][0], f[top][1], f[bot][1], f[bot][0]], n0: [-1, 0, 0] }); }
        if (j === keys.length - 2 || !on(j + 1)) { const l = keys[j + 1]; faces.push({ seg: j, body: b, kind: 'end', over: b === 'T' && over[j], v: [l[top][0], l[bot][0], l[bot][1], l[top][1]], n0: [1, 0, 0] }); }
      }
    };
    box('A', 'AT', 'A');
    box('T', 'T', 'TB');
    box('B', 'B', 'BB');
    const upOf = key => keys.slice(0, -1).map((k, j) => {
      const a = verts[k[key][0]], c = verts[keys[j + 1][key][0]], dx = c[0] - a[0], dy = c[1] - a[1], m = Math.hypot(dx, dy) || 1;
      return [dy / m, -dx / m, 0];
    });
    const up = { AT: upOf('T'), TB: upOf('TB') };
    const vk = keys.map(k => ({ A: k.A[1], B: k.B[1], T: k.T[1], AT: k.AT[1], BB: k.BB[1] }));
    return { verts, body, faces, keys: vk, idx: idx.slice(), over, up };
  }

  const LIGHT = (() => { const l = [-0.35, -0.75, 0.55], m = Math.hypot(...l); return l.map(v => v / m); })();

  function rot(v, yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy;
    return [x, v[1] * cp + z1 * sp, -v[1] * sp + z1 * cp];
  }

  function radius(m) {
    let r = 0;
    for (const v of m.verts) r = Math.max(r, Math.hypot(v[0], v[1], v[2]));
    return r || 1;
  }

  function fitScale(m, view, W, H, pad = 20) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const v of m.verts) { const r = rot(v, view.yaw, view.pitch); x0 = Math.min(x0, r[0]); x1 = Math.max(x1, r[0]); y0 = Math.min(y0, r[1]); y1 = Math.max(y1, r[1]); }
    const bx = Math.max(2 * Math.abs(x0), 2 * Math.abs(x1), 1e-9), by = Math.max(2 * Math.abs(y0), 2 * Math.abs(y1), 1e-9);
    return Math.min((W - 2 * pad) / bx, (H - 2 * pad) / by);
  }

  function project(m, view, size) {
    const fit = size.fit !== undefined ? size.fit : Math.min(fitScale(m, size.fitView || view, size.W, size.H), fitScale(m, view, size.W, size.H));
    const k = fit * view.zoom;
    const pts = m.verts.map(v => { const r = rot(v, view.yaw, view.pitch); return [size.cx + r[0] * k, size.cy + r[1] * k, r[2]]; });
    const faces = [];
    for (const f of m.faces) {
      const a = m.verts[f.v[0]], b = m.verts[f.v[1]], c = m.verts[f.v[2]], d = m.verts[f.v[3]];
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const len = Math.hypot(...n);
      if (!(len > 1e-12)) continue;
      n = n.map(x => x / len);
      if (n[0] * f.n0[0] + n[1] * f.n0[1] + n[2] * f.n0[2] < 0) n = n.map(x => -x);
      const nr = rot(n, view.yaw, view.pitch);
      if (nr[2] <= 1e-9) continue;
      const depth = (pts[f.v[0]][2] + pts[f.v[1]][2] + pts[f.v[2]][2] + pts[f.v[3]][2]) / 4;
      const shade = 0.5 + 0.5 * Math.max(0, nr[0] * LIGHT[0] + nr[1] * LIGHT[1] + nr[2] * LIGHT[2]);
      faces.push({ v: f.v, seg: f.seg, body: f.body, kind: f.kind, over: f.over, depth, shade, nz: nr[2] });
    }
    const xNear = -Math.sin(view.yaw) * Math.cos(view.pitch) > 0;
    const sees = list => list.map(u => rot(u, view.yaw, view.pitch)[2] >= 0);
    const aAT = sees(m.up.AT), aTB = sees(m.up.TB);
    const LAYER = { B: 0, T: 1, A: 2 };
    faces.sort((p, q) => {
      if (p.seg !== q.seg) return xNear ? p.seg - q.seg : q.seg - p.seg;
      if (p.body !== q.body) {
        const pair = [p.body, q.body].sort().join('');
        const above = pair === 'BT' ? aTB[p.seg] : aAT[p.seg];
        return (above ? 1 : -1) * (LAYER[p.body] - LAYER[q.body]);
      }
      return p.depth - q.depth;
    });
    return { pts, faces, scale: k };
  }

  const DEFAULT_VIEW = { yaw: -0.5, pitch: 0.3, zoom: 1 };
  const api = { nice, layout, mesh, project, radius, fitScale, DEFAULT_VIEW };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VIEW3D = api;
})(typeof self !== 'undefined' ? self : this);
