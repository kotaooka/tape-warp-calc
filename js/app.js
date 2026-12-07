(function () {
  'use strict';
  const W = window.WARP, V = window.VIEW3D;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const sig = (v, d = 3) => {
    if (!Number.isFinite(v)) return '―';
    if (v === 0) return '0';
    const a = Math.abs(v), e = Math.floor(Math.log10(a));
    if (a < 1e-4 || a >= 1e9) return v.toExponential(Math.max(0, d - 1)).replace('e+', 'e');
    const dec = Math.max(0, d - 1 - e);
    return v.toLocaleString('ja-JP', { minimumFractionDigits: Math.min(dec, 6), maximumFractionDigits: Math.min(dec, 6) });
  };
  const plain = v => Number.isFinite(v) ? v.toLocaleString('ja-JP', { maximumFractionDigits: 6 }) : '―';
  const times = r => r >= 100 ? '100倍超' : `${sig(r, 2)}倍`;
  function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 2200); }
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const KEY = 'tape-warp-calc-inputs';
  const NUM_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
  const num = s => { const v = String(s ?? '').trim().replace(/[０-９．－＋ｅＥ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)); return v === '' || NUM_RE.test(v) ? v : 'x'; };

  const TEXT = ['Et', 'L', 'b', 'p', 'a', 'sigmaAllow', 'epsAllow', 'sf'];
  const PART = ['E', 'nu', 't', 'B', 'd'];
  const ex = W.EXAMPLE;
  function fromExample() {
    const s = { tape: ex.tape, cond: ex.cond, sub: ex.sub, press: ex.press, shape: ex.shape, allow: ex.allow };
    TEXT.forEach(k => { s[k] = String(ex[k] ?? ''); });
    for (const P of ['A', 'B']) { s[`${P}_mat`] = ex[P].mat; PART.forEach(k => { s[`${P}_${k}`] = String(ex[P][k]); }); }
    return s;
  }
  let st = Object.assign(fromExample(), store.get(KEY) || {});

  $('tape').innerHTML = W.TAPES.map(t => `<option value="${t.id}">${t.id}（${t.h.toFixed(1)} mm・${t.color}）</option>`).join('');
  $('cond').innerHTML = W.CONDITIONS.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  $('allow').innerHTML = W.ALLOW.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('');
  for (const P of ['A', 'B']) $(`${P}_mat`).innerHTML = W.MATERIALS.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('');

  function syncMat(P) {
    const m = W.MATERIALS.find(x => x.id === st[`${P}_mat`]) || W.MATERIALS[0];
    const fixed = m.id !== 'custom';
    for (const k of ['E', 'nu']) {
      const el = $(`${P}_${k}`);
      el.disabled = fixed;
      if (m.id === 'rigid') el.value = '―';
      else if (fixed) el.value = String(m[k === 'E' ? 'E' : 'nu']);
      else el.value = st[`${P}_${k}`] ?? '';
    }
  }
  function fill() {
    const def = fromExample();
    ['tape', 'cond', 'sub', 'allow', 'A_mat', 'B_mat'].forEach(k => { $(k).value = st[k]; if ($(k).value !== st[k]) { st[k] = def[k]; $(k).value = st[k]; } });
    if (!['roller', 'platen'].includes(st.press)) st.press = def.press;
    if (!['bow', 'end'].includes(st.shape)) st.shape = def.shape;
    TEXT.forEach(k => { $(k).value = st[k] ?? ''; });
    for (const P of ['A', 'B']) { PART.forEach(k => { $(`${P}_${k}`).value = st[`${P}_${k}`] ?? ''; }); syncMat(P); }
    syncControls();
  }
  function syncControls() {
    document.querySelectorAll('#press button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.press)));
    $('pBox').hidden = st.press === 'platen';
    $('sigBox').hidden = st.allow !== 'custom';
    document.querySelectorAll('#shape button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.shape)));
    const end = st.shape === 'end';
    $('aBox').hidden = !end; $('aHint').hidden = !end;
    $('partsHint').textContent = end
      ? '反りは、反った端が平らな部分から浮く量です。2枚の反った端が開く向き（剥がれにいちばん厳しい向き）で判定し、同じ向きに反った場合も参考に出します。材質を選ぶと、23°Cの代表的な弾性率とポアソン比が入ります。'
      : '反りは、定盤に置いたとき長さLの中央が浮く量（弓なり量）です。2枚が中央で当たって両端に隙間ができる向き（剥がれにいちばん厳しい向き）で判定し、中央に隙間ができる向きと、同じ向きに反った場合も参考に出します。材質を選ぶと、23°Cの代表的な弾性率とポアソン比が入ります。';
  }
  function readInputs() {
    const part = P => {
      const m = st[`${P}_mat`], o = { mat: m, t: num(st[`${P}_t`]), B: num(st[`${P}_B`]), d: num(st[`${P}_d`]) };
      if (m === 'custom') { o.E = num(st[`${P}_E`]); o.nu = num(st[`${P}_nu`]); }
      return o;
    };
    const o = { tape: st.tape, cond: st.cond, sub: st.sub, press: st.press, shape: st.shape, allow: st.allow, A: part('A'), B: part('B') };
    TEXT.forEach(k => { o[k] = num(st[k]); });
    return o;
  }

  const onInput = e => {
    const id = e.target.id;
    if (!id) return;
    if (e.target.tagName === 'SELECT' || e.target.type === 'text') {
      if (/^[AB]_(E|nu)$/.test(id) && e.target.disabled) return;
      st[id] = e.target.value;
      if (/^[AB]_mat$/.test(id)) syncMat(id[0]);
      if (id === 'allow') syncControls();
      store.set(KEY, st); render();
    }
  };
  document.querySelectorAll('main input[type="text"], main select').forEach(el => { el.addEventListener('input', onInput); el.addEventListener('change', onInput); });
  document.querySelectorAll('#press button').forEach(b => b.addEventListener('click', () => { st.press = b.dataset.v; syncControls(); store.set(KEY, st); render(); }));
  document.querySelectorAll('#shape button').forEach(b => b.addEventListener('click', () => { st.shape = b.dataset.v; syncControls(); store.set(KEY, st); render(); }));
  $('example').addEventListener('click', () => { st = fromExample(); store.set(KEY, st); fill(); render(); toast('例の値を入れました'); });
  $('clear').addEventListener('click', () => {
    TEXT.forEach(k => { st[k] = ''; });
    for (const P of ['A', 'B']) PART.forEach(k => { st[`${P}_${k}`] = ''; });
    store.set(KEY, st); fill(); render();
  });

  let res = null, t = 2, raf = 0;
  const FIELD_OF = k => k.replace('.', '_');
  const SOFT = 4;
  const BAD_TEXT = {
    tape: '品番', cond: '試験条件', a: '反っている長さ（0.01mm以上でL以下）', shape: '反りの形', Et: 'フォームの弾性率', L: '貼る長さ', b: 'テープ幅（板幅以下の正の値）', p: '圧着圧力', sf: '剥離の安全率（1以上）',
    sigmaAllow: '許容応力', epsAllow: '許容ひずみ', 'A.t': '部品Aの板厚', 'A.B': '部品Aの板幅', 'A.d': '部品Aの反り（0以上）', 'A.E': '部品Aの弾性率', 'A.nu': '部品Aのポアソン比（0以上0.5未満）',
    'B.t': '部品Bの板厚', 'B.B': '部品Bの板幅', 'B.d': '部品Bの反り（0以上）', 'B.E': '部品Bの弾性率', 'B.nu': '部品Bのポアソン比（0以上0.5未満）', 'A.mat': '部品Aの材質', 'B.mat': '部品Bの材質'
  };

  function renderVerdict() {
    const v = $('verdict');
    if (res.error) { v.innerHTML = `<div class="mark">― 計算できません</div><div class="kpi wide" style="grid-column:2/-1"><span>${esc(res.error)}</span></div>`; return; }
    const lim = res.limits;
    const names = { sigma: '端の応力', eps: '端のひずみ', G: '剥離エネルギー', gap: '隙間' };
    const gov = Object.keys(lim).filter(k => lim[k] !== null).sort((a, b) => lim[a] - lim[b])[0];
    v.innerHTML = `<div class="mark ${res.ok ? 'ok' : 'ng'}">${res.ok ? '○ 貼れます' : '✕ 剥がれるおそれ'}</div>
      ${res.out.S ? `<div class="kpi"><span>反りの合計の上限（A + B）</span><b>${esc(sig(res.range))}</b><small>mm 超</small><small class="outr" style="display:block;margin:0">浅い反りの範囲では制限なし（式の範囲外）</small></div>
      <div class="kpi"><span>2枚で等分するときの上限（各）</span><b>${esc(sig(res.range / 2))}</b><small>mm 超</small></div>` : `<div class="kpi"><span>反りの合計の上限（A + B）</span><b>${esc(sig(res.S))}</b><small>mm</small></div>
      <div class="kpi"><span>2枚で等分するときの上限（各）</span><b>${esc(sig(res.S / 2))}</b><small>mm</small></div>`}
      <div class="kpi wide"><span>入れた反りの合計${res.out.S ? '（式の範囲 R = ' + esc(sig(res.range)) + ' mm）' : `（上限を決めているのは${names[gov]}）`}</span><b>${esc(plain(+res.dsum.toPrecision(12)))}</b><small>${res.out.S ? 'mm' : `mm（上限の${esc(sig(res.dsum / res.S, 2))}倍）`}</small></div>`;
  }

  let copyRows = [];
  function renderResults() {
    document.querySelectorAll('main input.bad, main select.bad').forEach(el => { el.classList.remove('bad'); el.removeAttribute('aria-invalid'); });
    const msgs = [];
    if (res.error) {
      (res.bad || []).forEach(k => { const el = $(FIELD_OF(k)); if (el) { el.classList.add('bad'); el.setAttribute('aria-invalid', 'true'); } });
      const list = (res.bad || []).map(k => BAD_TEXT[k] || k);
      msgs.push(`<div class="msg err">× ${esc(res.error)}${list.length ? `（${esc([...new Set(list)].join('、'))}）` : ''}</div>`);
      $('msgs').innerHTML = msgs.join(''); $('res').innerHTML = ''; copyRows = [];
      return;
    }
    const L = res.L;
    if (res.endSlope > 0.04) msgs.push(`<div class="msg warn">! 反りが${res.shape === 'end' ? '反っている長さaの2%' : '長さの1%'}を超えています。浅い円弧とみなす計算の誤差が大きくなるので、目安として見てください。</div>`);
    if ((res.A.rigid || res.B.rigid) && res.h < 1.1) msgs.push('<div class="msg info">3Mは、金属やガラスのような曲がりにくい材料どうしを貼るときは厚さ1.1mm以上のテープを勧めています。相手を剛体とみなすときの目安にしてください。</div>');
    if (res.betaL < SOFT) msgs.push('<div class="msg info">テープが板に比べて柔らかく、離したあと板は元の反りの近くまで戻り、テープは全体が伸び縮みします（βL = ' + esc(sig(res.betaL, 2)) + '）。</div>');
    $('msgs').innerHTML = msgs.join('');
    const mark = c => c.ok === null ? '<span class="judge na">― 判定なし</span>' : c.ok ? `<span class="judge ok">○ ${esc(times(c.ratio))}</span>` : `<span class="judge ng">✕ ${esc(times(c.ratio))}</span>`;
    const C = res.checks;
    const kPa = v => sig(v * 1000);
    const rows = [
      ['端の応力', `許容 ${plain(+(res.sigAllow * 1000).toPrecision(12))} kPa`, kPa(res.sigma), 'kPa', C.sigma],
      ['端の引張の合計（片端）', `端から${sig(res.tensionLen, 2)} mmの範囲の合計。端の線荷重 ${sig(res.lineLoad)} N/mm${res.out.S ? '' : `、上限Sのとき ${sig(res.forceAtS)} N`}`, sig(res.force), 'N', { ok: null }],
      [`端のひずみ（伸び ${sig(res.uEnd * 1000)} µm）`, res.epsAllow === null ? '許容ひずみ未入力' : `許容 ${plain(+(res.epsAllow * 100).toPrecision(12))} %`, sig(res.eps * 100), '%', C.eps],
      ['剥離エネルギー', `許容 ${sig(res.Gc / res.sf * 1000)} J/m²（剥離強さ ${plain(res.peel)} N/cm × 2 ÷ 安全率 ${plain(res.sf)}）`, sig(res.G * 1000), 'J/m²', C.G],
      res.platen ? ['隙間', '平板で挟むので判定しません', sig(res.dsum), 'mm', C.gap] : ['隙間（圧着で閉じるか）', res.out.gap ? `閉じられる量 ${sig(res.range)} mm超（式の範囲外。十分に閉じる）` : `閉じられる量 ${sig(res.closure)} mm`, sig(res.dsum), 'mm', C.gap]
    ];
    const ref = [
      res.center && ['中央に隙間ができる向き（参考）', `内側の引張（端から${sig(L / 2 - res.xMin, 2)} mm）`, kPa(res.center.sigma), 'kPa', { ok: res.center.sigma <= res.sigAllow * (1 + 1e-12), ratio: res.center.ratio }],
      ['同じ向きに反った場合（参考）', `反りの差 ${plain(+res.ddiff.toPrecision(12))} mm`, kPa(res.same.sigma), 'kPa', { ok: res.same.ok, ratio: res.same.ratio }]
    ].filter(Boolean);
    $('res').innerHTML = `<table class="res">${[...rows, ...ref].map(r => `<tr><th>${esc(r[0])}<small>${esc(r[1])}</small></th><td>${esc(r[2])}<span class="u">${esc(r[3])}</span>${mark(r[4])}</td></tr>`).join('')}</table>`;
    copyRows = [
      ['項目', '値', '単位', '許容', '判定'],
      ['品番', res.tape.id, '', '', ''], ['反りの形', res.shape === 'end' ? '片端だけ反る' : '弓なり', '', '', ''], ...(res.shape === 'end' ? [['反っている長さ a', res.a, 'mm', '', '']] : []), ['テープ厚 h', res.h, 'mm', '', ''], ['貼る長さ L', L, 'mm', '', ''], ['テープ幅 b', res.b, 'mm', '', ''],
      ['部品Aの反り', res.A.d, 'mm', '', ''], ['部品Bの反り', res.B.d, 'mm', '', ''],
      ['反りの合計の上限 S', res.out.S ? `>${res.range}` : res.S, 'mm', '', res.out.S ? '式の範囲外' : ''],
      ['端の伸び', res.uEnd * 1000, 'µm', '', ''],
      ['端の応力', res.sigma * 1000, 'kPa', res.sigAllow * 1000, C.sigma.ok ? '○' : '✕'],
      ['端の引張の合計（片端）', res.force, 'N', '', ''],
      ['端の線荷重', res.lineLoad, 'N/mm', '', ''],
      ['端のひずみ', res.eps * 100, '%', res.epsAllow === null ? '' : res.epsAllow * 100, C.eps.ok === null ? '' : C.eps.ok ? '○' : '✕'],
      ['剥離エネルギー', res.G * 1000, 'J/m²', res.Gc / res.sf * 1000, C.G.ok ? '○' : '✕'],
      ['隙間', res.dsum, 'mm', res.platen ? '' : res.out.gap ? `>${res.range}（式の範囲外）` : res.closure, C.gap.ok === null ? '' : C.gap.ok ? '○' : '✕']
    ];
  }

  const nice = V.nice;
  const niceUp = v => { const e = Math.floor(Math.log10(v)), f = v / 10 ** e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * 10 ** e; };

  function drawSide() {
    const el = $('side');
    document.querySelectorAll('#phase button').forEach(b => b.setAttribute('aria-pressed', String(Math.round(t) === +b.dataset.v)));
    $('t').setAttribute('aria-valuetext', t < 0.5 ? '貼る前' : t < 1.5 ? '圧着' : '離したあと');
    if (res.error) { el.innerHTML = ''; $('scaleNote').textContent = ''; $('sideLegend').innerHTML = ''; return; }
    if (view === '3d') { draw3d(); return; }
    const lay = V.layout(res, t);
    const { Wd, H, x0, x1, hasWarp, Xw, Xu, Xt, tA, tB, tp, pre, rel, D, X, yA, yB, tTop } = lay;
    let g = `<svg viewBox="0 0 ${Wd} ${H}" role="img" aria-label="横から見た図">`;
    for (let i = 0; i < D.length - 1; i++) {
      const over = rel > 0.5 && D[i].sigma > res.sigAllow;
      const c = over ? 'var(--ng)' : 'var(--ok)';
      g += `<polygon points="${X[i]},${tTop[i]} ${X[i + 1]},${tTop[i + 1]} ${X[i + 1]},${yB[i + 1]} ${X[i]},${yB[i]}" fill="${c}" fill-opacity="${over ? 0.8 : 0.45}" stroke="${c}" stroke-opacity="${over ? 0.8 : 0.45}" stroke-width=".6"/>`;
    }
    const path = (top, bot) => `M${X.map((x, i) => `${x.toFixed(1)},${top[i].toFixed(1)}`).join(' L')} L${X.map((x, i) => `${x.toFixed(1)},${bot[i].toFixed(1)}`).reverse().join(' L')}Z`;
    g += `<path d="${path(yA.map(y => y - tA), yA)}" fill="var(--ink2)"/><path d="${path(yB, yB.map(y => y + tB))}" fill="var(--muted)"/>`;
    const n = D.length - 1;
    if (pre > 0.03) {
      g += `<line x1="${X[n] + 8}" y1="${yA[n]}" x2="${X[n] + 8}" y2="${tTop[n]}" stroke="var(--ink)" stroke-width="1"/><line x1="${X[n] + 4}" y1="${yA[n]}" x2="${X[n] + 12}" y2="${yA[n]}" stroke="var(--ink)"/><line x1="${X[n] + 4}" y1="${tTop[n]}" x2="${X[n] + 12}" y2="${tTop[n]}" stroke="var(--ink)"/>`;
      const ly = res.shape === 'end' ? Math.min(yA[n] - tA - 8, H - 30) : (yA[n] + tTop[n]) / 2 + 4;
      g += `<text x="${X[n] - 4}" y="${ly}" text-anchor="end" font-family="IBM Plex Mono" font-size="12" fill="var(--ink)">隙間 ${esc(sig(res.dsum * pre))} mm</text>`;
    }
    if (t > 0.03 && t <= 1) {
      g += `<text x="${Wd / 2}" y="20" text-anchor="middle" font-family="BIZ UDPGothic" font-size="12" fill="var(--accent)">${res.platen ? '平板で挟んで圧着' : `圧着 ${esc(plain(res.p))} kPa`}</text>`;
      g += [0.15, 0.5, 0.85].map(f => `<path d="M${x0 + f * (x1 - x0)} 28 v${14 * t} m-6 -8 l6 8 l6 -8" stroke="var(--accent)" stroke-width="2" fill="none"/>`).join('');
    }
    if (rel > 0.5) g += `<text x="${x1}" y="${H - 8}" text-anchor="end" font-family="IBM Plex Mono" font-size="12" fill="${res.checks.sigma.ok ? 'var(--ok)' : 'var(--ng)'}">端の伸び ${esc(sig(res.uEnd * 1000))} µm ／ ${esc(sig(res.sigma * 1000))} kPa</text>`;
    g += `<text x="${x0}" y="${H - 8}" font-family="BIZ UDPGothic" font-size="11" fill="var(--muted)">${t < 0.5 ? '貼る前' : t < 1.5 ? '圧着' : '離したあと'}</text>`;
    g += '</svg>';
    el.innerHTML = g;
    sideNotes(lay);
  }
  function sideNotes({ hasWarp, Xw, Xu, Xt }) {
    const fx = v => `×${v.toLocaleString('ja-JP', { maximumFractionDigits: 6 })}`;
    const parts = [];
    if (hasWarp) parts.push(`反り ${fx(Xw)}`, `テープの伸び ${fx(Xu)}`);
    if (Xt !== 1) parts.push(`厚さ ${fx(Xt)}`);
    $('scaleNote').textContent = parts.length ? `縦の向きの倍率（長さに対して）：${parts.join('、')}` : '縦横とも同じ縮尺で描いています';
    const mat = P => res[P].rigid ? '剛体' : `${res[P].mat.id === 'custom' ? '任意' : res[P].mat.id} ${plain(res[P].t)} mm`;
    $('sideLegend').innerHTML = `<span style="--c:var(--ink2)">部品A（${esc(mat('A'))}）</span><span style="--c:var(--muted)">部品B（${esc(mat('B'))}）</span><span style="--c:var(--ok)">テープ（${esc(res.tape.id)}）</span><span style="--c:var(--ng)">許容応力を超えた所</span>`;
  }

  function axes(Wd, H, m, xs, ys, xl, yl, sx, sy, fmtX, fmtY) {
    let g = '';
    xs.forEach(v => { g += `<line x1="${sx(v)}" y1="${m.t}" x2="${sx(v)}" y2="${H - m.b}" stroke="var(--grid)"/><text x="${sx(v)}" y="${H - m.b + 14}" text-anchor="middle" fill="var(--muted)">${esc(fmtX(v))}</text>`; });
    ys.forEach(v => { g += `<line x1="${m.l}" y1="${sy(v)}" x2="${Wd - m.r}" y2="${sy(v)}" stroke="var(--grid)"/><text x="${m.l - 6}" y="${sy(v) + 3}" text-anchor="end" fill="var(--muted)">${esc(fmtY(v))}</text>`; });
    g += `<text x="${(Wd + m.l - m.r) / 2}" y="${H - 6}" text-anchor="middle" fill="var(--ink2)" font-family="BIZ UDPGothic" font-size="11">${esc(xl)}</text>`;
    g += `<text transform="translate(12 ${(H - m.b + m.t) / 2}) rotate(-90)" text-anchor="middle" fill="var(--ink2)" font-family="BIZ UDPGothic" font-size="11">${esc(yl)}</text>`;
    return g;
  }
  const ticks = (hi, n = 5) => { const st = niceUp(hi / n); const a = []; for (let v = 0; v <= hi + st * 1e-6; v += st) a.push(+v.toPrecision(12)); return a; };
  const tickFmt = step => v => v.toLocaleString('ja-JP', { maximumFractionDigits: Math.max(0, -Math.floor(Math.log10(step)) + (step / 10 ** Math.floor(Math.log10(step)) === 1 ? 0 : 1)) });

  const VIEW_KEY = 'tape-warp-calc-view';
  let view = store.get(VIEW_KEY) === '3d' ? '3d' : 'side';
  const DEF3 = V.DEFAULT_VIEW;
  let cam = { ...DEF3 };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const rgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h); const n = m ? parseInt(m[1], 16) : 0x888888; return [n >> 16, (n >> 8) & 255, n & 255]; };
  const shadeOf = (c, k) => `rgb(${c.map(v => Math.round(v * k)).join(',')})`;
  function draw3d() {
    const el = $('side');
    const lay = V.layout(res, t), m = V.mesh(res, lay);
    const Wd = 640, H = 300;
    const p = V.project(m, cam, { W: Wd, H, cx: Wd / 2, cy: H / 2, fitView: DEF3 });
    const col = { A: rgb(css('--ink2')), B: rgb(css('--muted')), T: rgb(css('--ok')), X: rgb(css('--ng')) };
    let g = `<svg viewBox="0 0 ${Wd} ${H}" role="img" aria-label="立体の図（ドラッグで回せます）">`;
    for (const f of p.faces) {
      const c = f.body === 'T' ? (f.over ? col.X : col.T) : col[f.body];
      const pts = f.v.map(i => `${p.pts[i][0].toFixed(1)},${p.pts[i][1].toFixed(1)}`).join(' ');
      const fill = shadeOf(c, f.shade);
      g += `<polygon points="${pts}" fill="${fill}" stroke="${fill}" stroke-width=".5" stroke-linejoin="round"/>`;
    }
    if (t > 0.03 && t <= 1) g += `<text x="${Wd / 2}" y="20" text-anchor="middle" font-family="BIZ UDPGothic" font-size="12" fill="var(--accent)">${res.platen ? '平板で挟んで圧着' : `圧着 ${esc(plain(res.p))} kPa`}</text>`;
    if (lay.rel > 0.5) g += `<text x="${Wd - 40}" y="${H - 8}" text-anchor="end" font-family="IBM Plex Mono" font-size="12" fill="${res.checks.sigma.ok ? 'var(--ok)' : 'var(--ng)'}">端の伸び ${esc(sig(res.uEnd * 1000))} µm ／ ${esc(sig(res.sigma * 1000))} kPa</text>`;
    g += `<text x="40" y="${H - 8}" font-family="BIZ UDPGothic" font-size="11" fill="var(--muted)">${t < 0.5 ? '貼る前' : t < 1.5 ? '圧着' : '離したあと'}</text>`;
    el.innerHTML = g + '</svg>';
    sideNotes(lay);
  }
  function showView() {
    document.querySelectorAll('#viewMode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === view)));
    $('viewTitle').textContent = view === '3d' ? '立体の図' : '横から見た図';
    $('note3d').hidden = view !== '3d';
    $('side').classList.toggle('v3d', view === '3d');
    if (view === '3d') $('side').tabIndex = 0; else $('side').removeAttribute('tabindex');
  }
  document.querySelectorAll('#viewMode button').forEach(b => b.addEventListener('click', () => { view = b.dataset.v; store.set(VIEW_KEY, view); showView(); if (res && !res.error) drawSide(); }));
  {
    const el = $('side'), ptrs = new Map();
    let pinch = 0;
    const redraw = () => { if (view === '3d' && res && !res.error) draw3d(); };
    const clampP = v => Math.max(-1.5, Math.min(1.5, v));
    el.addEventListener('pointerdown', e => { if (view !== '3d' || (e.pointerType === 'mouse' && e.button !== 0)) return; el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); el.classList.add('dragging'); });
    el.addEventListener('pointermove', e => {
      if (view !== '3d' || !ptrs.has(e.pointerId)) return;
      const [px, py] = ptrs.get(e.pointerId);
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) cam.zoom = Math.max(0.3, Math.min(8, cam.zoom * d / pinch));
        pinch = d;
      } else {
        cam.yaw += (e.clientX - px) * 0.01; cam.pitch = clampP(cam.pitch + (e.clientY - py) * 0.01);
      }
      redraw();
    });
    const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; if (!ptrs.size) el.classList.remove('dragging'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    el.addEventListener('wheel', e => { if (view !== '3d') return; e.preventDefault(); cam.zoom = Math.max(0.3, Math.min(8, cam.zoom * Math.exp(-e.deltaY * 0.0015))); redraw(); }, { passive: false });
    el.addEventListener('dblclick', () => { if (view !== '3d') return; cam = { ...DEF3 }; redraw(); });
    el.addEventListener('keydown', e => {
      if (view !== '3d') return;
      const k = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
      if (k) { cam.yaw += k[0]; cam.pitch = clampP(cam.pitch + k[1]); }
      else if (e.key === '+' || e.key === '=') cam.zoom = Math.min(8, cam.zoom * 1.2);
      else if (e.key === '-') cam.zoom = Math.max(0.3, cam.zoom / 1.2);
      else if (e.key === 'Home' || e.key === '0') cam = { ...DEF3 };
      else return;
      e.preventDefault(); redraw();
    });
  }

  function drawRegion() {
    const el = $('region');
    if (res.error) { el.innerHTML = ''; return; }
    const Wd = 360, H = 290, m = { l: 50, r: 14, t: 12, b: 38 }, S = Math.min(res.S, res.range);
    const mx = niceUp(Math.max(S * 1.4, res.A.d * 1.15, res.B.d * 1.15) / 5) * 5;
    const sx = v => m.l + v / mx * (Wd - m.l - m.r), sy = v => H - m.b - v / mx * (H - m.t - m.b);
    const tk = ticks(mx), f = tickFmt(tk[1] - tk[0]);
    let g = `<svg viewBox="0 0 ${Wd} ${H}" font-family="IBM Plex Mono" font-size="10" role="img" aria-label="貼れる反りの範囲">`;
    g += axes(Wd, H, m, tk, tk, '部品Aの反り δA [mm]', '部品Bの反り δB [mm]', sx, sy, f, f);
    g += `<defs><clipPath id="rc"><rect x="${m.l}" y="${m.t}" width="${Wd - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs><g clip-path="url(#rc)">`;
    const big = mx * 2;
    g += `<polygon points="${sx(0)},${sy(S)} ${sx(big - S)},${sy(big)} ${sx(big)},${sy(big)} ${sx(big)},${sy(big - S)} ${sx(S)},${sy(0)} ${sx(0)},${sy(0)}" fill="var(--s1)" fill-opacity=".08" stroke="var(--s1)" stroke-dasharray="4 3"/>`;
    g += `<polygon points="${sx(0)},${sy(0)} ${sx(S)},${sy(0)} ${sx(0)},${sy(S)}" fill="var(--ok)" fill-opacity=".35" stroke="var(--ok)"${res.out.S ? ' stroke-dasharray="2 3"' : ''}/>`;
    if (res.out.S) g += `<polygon points="${sx(S)},${sy(0)} ${sx(big)},${sy(0)} ${sx(big)},${sy(big)} ${sx(0)},${sy(big)} ${sx(0)},${sy(S)}" fill="var(--muted)" fill-opacity=".14"/>`;
    g += '</g>';
    const px = sx(res.A.d), py = sy(res.B.d);
    g += `<circle cx="${px}" cy="${py}" r="5" fill="var(--ng)" stroke="var(--surface)" stroke-width="1.5"/>`;
    const right = px > Wd * 0.62;
    g += `<text x="${right ? px - 8 : px + 8}" y="${py - 8}" text-anchor="${right ? 'end' : 'start'}" fill="var(--ng)" font-family="BIZ UDPGothic">入力（${esc(plain(res.A.d))}, ${esc(plain(res.B.d))}）</text>`;
    g += `<text x="${sx(S) + 4}" y="${sy(0) - 6}" fill="var(--ok)">${esc(sig(S))}${res.out.S ? ' 超' : ''}</text>`;
    if (res.out.S) g += `<text x="${sx(S * 0.62)}" y="${sy(S * 0.62) - 6}" fill="var(--muted)" font-family="BIZ UDPGothic">この先は式の範囲外</text>`;
    el.innerHTML = g + '</svg>';
  }

  function drawDist() {
    const el = $('dist');
    if (res.error) { el.innerHTML = ''; $('distNote').textContent = ''; return; }
    const Wd = 360, H = 290, m = { l: 50, r: 14, t: 12, b: 38 }, L = res.L;
    const D = res.dist.map(d => ({ x: d.x, u: d.u * 1000 }));
    const ua = res.sigAllow / res.ks * 1000, ue = res.epsAllow === null ? null : res.epsAllow * res.h * 1000;
    let hi = Math.max(...D.map(d => d.u), ua * 1.1, ue === null ? 0 : ue * 1.05), lo = Math.min(...D.map(d => d.u), 0);
    if (hi <= 0) hi = 1;
    const span = hi - lo, st = niceUp(span / 6);
    const y0 = Math.floor(lo / st) * st, y1 = Math.ceil(hi / st) * st;
    const sx = x => m.l + (x + L / 2) / L * (Wd - m.l - m.r), sy = v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
    const xs = [-L / 2, -L / 4, 0, L / 4, L / 2], ys = []; for (let v = y0; v <= y1 + st * 1e-6; v += st) ys.push(+v.toPrecision(12));
    let g = `<svg viewBox="0 0 ${Wd} ${H}" font-family="IBM Plex Mono" font-size="10" role="img" aria-label="テープの伸びの分布">`;
    g += axes(Wd, H, m, xs, ys, '位置 x [mm]（中央が0）', 'テープの伸び [µm]', sx, sy, v => plain(+v.toPrecision(6)), tickFmt(st));
    g += `<line x1="${m.l}" y1="${sy(0)}" x2="${Wd - m.r}" y2="${sy(0)}" stroke="var(--muted)"/>`;
    if (ua <= y1) g += `<line x1="${m.l}" y1="${sy(ua)}" x2="${Wd - m.r}" y2="${sy(ua)}" stroke="var(--ng)" stroke-dasharray="4 3"/>`;
    if (ue !== null && ue <= y1) g += `<line x1="${m.l}" y1="${sy(ue)}" x2="${Wd - m.r}" y2="${sy(ue)}" stroke="var(--warn)" stroke-dasharray="2 3"/>`;
    g += `<polyline fill="none" stroke="var(--s1)" stroke-width="2" points="${D.map(d => `${sx(d.x).toFixed(1)},${sy(d.u).toFixed(1)}`).join(' ')}"/>`;
    el.innerHTML = g + '</svg>';
    $('epsLegend').hidden = ue === null;
    $('distNote').textContent = res.shape === 'end'
      ? `反った端から約${sig(res.tensionLen, 2)}mmの範囲に引張が集まります。反りの始まりの近くや、aがLに近いときやテープが柔らかいときは反っていない側の端にも引張が出ますが、いちばん大きいのは反った端の値（判定に使う値）です。`
      : res.betaL >= SOFT
        ? `端から約${sig(res.tensionLen, 2)}mmの範囲に引張が集まり、その内側は少し圧縮になります。中ほどはほとんど伸びません。`
        : 'テープが板に比べて柔らかいので、テープ全体が伸び縮みします。';
  }

  function stopPlay() { if (raf) { cancelAnimationFrame(raf); raf = 0; $('play').textContent = '貼る流れを動かす'; } }
  $('t').addEventListener('input', () => { stopPlay(); t = $('t').value / 100; drawSide(); });
  document.querySelectorAll('#phase button').forEach(b => b.addEventListener('click', () => { stopPlay(); t = +b.dataset.v; $('t').value = t * 100; drawSide(); }));
  $('play').addEventListener('click', () => {
    if (raf) { stopPlay(); return; }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { t = 2; $('t').value = 200; drawSide(); return; }
    const t0 = performance.now(), dur = 3200;
    $('play').textContent = '止める';
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      t = k < 0.1 ? 0 : k < 0.45 ? (k - 0.1) / 0.35 : k < 0.6 ? 1 : k < 0.9 ? 1 + (k - 0.6) / 0.3 : 2;
      $('t').value = t * 100; drawSide();
      if (k < 1) raf = requestAnimationFrame(step); else { raf = 0; $('play').textContent = '貼る流れを動かす'; }
    };
    raf = requestAnimationFrame(step);
  });

  function renderView() { if (!res) return; drawSide(); drawRegion(); drawDist(); }
  const subs = s => esc(s).replace(/_([A-Za-z端]+)/g, '<sub>$1</sub>');
  function renderExplain() {
    const rows = W.explainRows(res);
    if (!rows.length) { $('live').innerHTML = `<p class="hint">${esc(res.error || '入力を確かめてください。')}</p>`; return; }
    $('live').innerHTML = `<table class="live">${rows.map(r => `<tr${r.key === 'S' ? ' class="key"' : ''}><th><b>${esc(r.label)}</b><span class="f">${subs(r.formula)}</span><small>= ${subs(r.sub)}</small></th><td>${r.out ? `${esc(sig(res.range, 3))}<span class="u">${esc(r.unit)} 超</span><span class="outr" style="display:block">式の範囲外</span>` : `${r.value === Infinity ? '∞' : esc(sig(r.value, 4))}<span class="u">${esc(r.unit)}</span>`}</td></tr>`).join('')}</table>`;
  }
  function render() { res = W.analyze(readInputs()); renderVerdict(); renderResults(); renderExplain(); if (tab === 'calc') renderView(); }

  const TAB_KEY = 'tape-warp-calc-tab';
  let tab = store.get(TAB_KEY) === 'explain' ? 'explain' : 'calc';
  const tabBtns = document.querySelectorAll('nav.tabs button');
  function showTab() {
    tabBtns.forEach(b => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    $('calcPanel').hidden = tab !== 'calc'; $('explainPanel').hidden = tab !== 'explain';
    if (tab !== 'calc') stopPlay(); else if (res) renderView();
  }
  function setTab(v, scroll = true) { tab = v; store.set(TAB_KEY, tab); showTab(); if (scroll) window.scrollTo(0, 0); }
  tabBtns.forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('tabsNav').addEventListener('keydown', e => {
    const list = [...tabBtns], i = list.findIndex(b => b.dataset.tab === tab);
    const j = { ArrowRight: i + 1, ArrowLeft: i - 1 + list.length, Home: 0, End: list.length - 1 }[e.key];
    if (j === undefined) return;
    const n = list[j % list.length];
    setTab(n.dataset.tab, false); n.focus(); e.preventDefault();
  });
  document.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.goto)));

  $('copy').addEventListener('click', () => {
    if (!copyRows.length) { toast('先に正しい値を入れてください'); return; }
    const text = copyRows.map(r => r.join('\t')).join('\n');
    const done = () => toast('コピーしました。Excelに貼り付けられます');
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
      ta.remove(); toast(ok ? 'コピーしました。Excelに貼り付けられます' : 'コピーできませんでした。表を選んでコピーしてください');
    }
  });

  const THEMES = ['auto', 'light', 'dark'], THEME_LABEL = { auto: '表示：自動', light: '表示：ライト', dark: '表示：ダーク' }, THEME_KEY = 'qc-workbench-theme';
  const readTheme = () => { try { const v = localStorage.getItem(THEME_KEY); return THEMES.includes(v) ? v : 'auto'; } catch (e) { return 'auto'; } };
  let theme = readTheme();
  function applyTheme(v) {
    if (v === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = v;
    $('themeBtn').textContent = THEME_LABEL[v];
    if (res && !res.error && view === '3d' && tab === 'calc') draw3d();
  }
  $('themeBtn').addEventListener('click', () => {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % 3];
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) { }
    applyTheme(theme);
  });
  window.addEventListener('storage', e => { if (e.key === THEME_KEY || e.key === null) { theme = readTheme(); applyTheme(theme); } });
  applyTheme(theme);
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (res && !res.error && view === '3d' && tab === 'calc') draw3d(); }); } catch (e) { }

  fill(); showView(); showTab(); render();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
          const w = reg.installing; if (!w) return;
          w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('新しい版を取り込みました。開き直すと反映されます'); });
        });
      }).catch(() => { });
    });
  }
})();
