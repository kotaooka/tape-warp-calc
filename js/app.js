(function () {
  'use strict';
  const W = window.WARP, V = window.VIEW3D, t = I18N.t;
  const EN = I18N.lang === 'en';
  const BASE = new URL('..', document.currentScript.src);
  const loc = (v, o) => v.toLocaleString('ja-JP', EN ? { ...o, useGrouping: false } : o);
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const sig = (v, d = 3) => {
    if (!Number.isFinite(v)) return '―';
    if (v === 0) return '0';
    const a = Math.abs(v), e = Math.floor(Math.log10(a));
    if (a < 1e-4 || a >= 1e9) return v.toExponential(Math.max(0, d - 1)).replace('e+', 'e');
    const dec = Math.max(0, d - 1 - e);
    return loc(v, { minimumFractionDigits: Math.min(dec, 6), maximumFractionDigits: Math.min(dec, 6) });
  };
  const plain = v => Number.isFinite(v) ? loc(v, { maximumFractionDigits: 6 }) : '―';
  const times = r => r >= 100 ? t('100倍超') : t('{0}倍', sig(r, 2));
  function toast(m) { const el = $('toast'); el.textContent = m; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { el.hidden = true; }, 2200); }
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const KEY = 'tape-warp-calc-inputs';
  const NUM_RE = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
  const num = s => { const v = String(s ?? '').trim().replace(/[０-９．－＋ｅＥ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)); return v === '' || NUM_RE.test(v) ? v : 'x'; };

  const TEXT = ['Et', 'L', 'b', 'p', 'push', 'a', 'ell', 'e', 'sigmaAllow', 'epsAllow', 'sf'];
  const PART = ['E', 'nu', 't', 'B', 'd'];
  const ex = W.EXAMPLE;
  function fromExample() {
    const s = { tape: ex.tape, cond: ex.cond, sub: ex.sub, press: ex.press, shape: ex.shape, mount: ex.mount, support: ex.support, allow: ex.allow, pushUnit: ex.pushUnit };
    TEXT.forEach(k => { s[k] = String(ex[k] ?? ''); });
    for (const P of ['A', 'B']) { s[`${P}_mat`] = ex[P].mat; PART.forEach(k => { s[`${P}_${k}`] = String(ex[P][k]); }); }
    return s;
  }
  let st = Object.assign(fromExample(), store.get(KEY) || {});

  $('tape').innerHTML = W.TAPES.map(tp => `<option value="${tp.id}">${esc(t('{0}（{1} mm・{2}）', tp.id, tp.h.toFixed(1), t(tp.color)))}</option>`).join('');
  $('cond').innerHTML = W.CONDITIONS.map(c => `<option value="${c.id}">${esc(t(c.name))}</option>`).join('');
  $('allow').innerHTML = W.ALLOW.map(a => `<option value="${a.id}">${esc(t(a.name))}</option>`).join('');
  for (const P of ['A', 'B']) $(`${P}_mat`).innerHTML = W.MATERIALS.map(m => `<option value="${m.id}">${esc(t(m.name))}</option>`).join('');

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
    ['tape', 'cond', 'sub', 'allow', 'pushUnit', 'A_mat', 'B_mat'].forEach(k => { $(k).value = st[k]; if ($(k).value !== st[k]) { st[k] = def[k]; $(k).value = st[k]; } });
    if (!['roller', 'platen', 'point'].includes(st.press)) st.press = def.press;
    if (!['bow', 'end'].includes(st.shape)) st.shape = def.shape;
    if (!['strip', 'bolt'].includes(st.mount)) st.mount = def.mount;
    if (!['clamp', 'pin'].includes(st.support)) st.support = def.support;
    TEXT.forEach(k => { $(k).value = st[k] ?? ''; });
    for (const P of ['A', 'B']) { PART.forEach(k => { $(`${P}_${k}`).value = st[`${P}_${k}`] ?? ''; }); syncMat(P); }
    syncControls();
  }
  function syncControls() {
    if (st.press === 'point' && st.mount !== 'bolt') st.press = 'roller';
    document.querySelectorAll('#press button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.press)));
    $('press').querySelector('[data-v="point"]').hidden = st.mount !== 'bolt';
    $('press').classList.toggle('c3', st.mount === 'bolt');
    const pin = st.mount === 'bolt' && st.support === 'pin';
    $('pBox').hidden = pin || st.press !== 'roller';
    $('pushBox').hidden = pin || st.press !== 'point';
    $('pHint').textContent = pin && st.press !== 'platen'
      ? t('ピンでは、板がボルトの所で回って隙間が閉じるとみなすので、押す力や圧力は計算に使いません。貼るときは、3Mが勧める約100kPaがテープに掛かるように押してください。')
      : st.press === 'point'
      ? t('部品Aの側から、テープの帯の中央を、帯の横の長さℓ全体に当たる道具で押し、部品Bは動かないとみなします。その力で隙間が閉じるかを判定し、閉じるのに要る力も出します。押す道具が板の端まで覆うときは、ローラー・手で圧着を選んでください。')
      : t('3Mはテープに約100kPaが掛かるように押すことを勧めています。平板で挟むと板は平らになるので、隙間の判定はしません。');
    $('sigBox').hidden = st.allow !== 'custom';
    document.querySelectorAll('#shape button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.shape)));
    const end = st.shape === 'end', bolt = st.mount === 'bolt';
    $('aBox').hidden = !end; $('aHint').hidden = !end;
    document.querySelectorAll('#mount button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.mount)));
    document.querySelectorAll('#support button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.support)));
    $('boltBox').hidden = !bolt; $('support').hidden = !bolt;
    $('Llabel').innerHTML = bolt ? t('ボルトから端まで <b>L</b> [mm]') : t('貼る長さ <b>L</b> [mm]');
    $('mountHint').textContent = bolt
      ? t('左端をボルトで2枚まとめて留め、右端から距離eの所に、幅bのテープを板の幅の向きに長さℓだけ貼るとみなします（ℓを空けると板幅）。反りδは長さLに対する量です。ピンではボルトの所で板が回れるので、隙間の判定はしません。')
      : t('反りの方向に沿って、幅bのテープを長さLの全体に貼るとみなします。板の幅いっぱいに貼るときは、bに板幅を入れてください。');
    $('partsHint').textContent = t(bolt && !end
      ? '反りは、長さLの板を定盤に置いたとき中央が浮く量（弓なり量）です。ボルトで留めると、反対の端の隙間は反りの合計の4倍になります。反対の端が開く向きで判定し、逆の向きと、同じ向きに反った場合も参考に出します。材質を選ぶと、23°Cの代表的な弾性率とポアソン比が入ります。'
      : end
      ? '反りは、反った端が平らな部分から浮く量です。2枚の反った端が開く向き（剥がれにいちばん厳しい向き）で判定し、同じ向きに反った場合も参考に出します。材質を選ぶと、23°Cの代表的な弾性率とポアソン比が入ります。'
      : '反りは、定盤に置いたとき長さLの中央が浮く量（弓なり量）です。2枚が中央で当たって両端に隙間ができる向き（剥がれにいちばん厳しい向き）で判定し、中央に隙間ができる向きと、同じ向きに反った場合も参考に出します。材質を選ぶと、23°Cの代表的な弾性率とポアソン比が入ります。');
  }
  function readInputs() {
    const part = P => {
      const m = st[`${P}_mat`], o = { mat: m, t: num(st[`${P}_t`]), B: num(st[`${P}_B`]), d: num(st[`${P}_d`]) };
      if (m === 'custom') { o.E = num(st[`${P}_E`]); o.nu = num(st[`${P}_nu`]); }
      return o;
    };
    const o = { tape: st.tape, cond: st.cond, sub: st.sub, press: st.press, shape: st.shape, mount: st.mount, support: st.support, allow: st.allow, pushUnit: st.pushUnit, A: part('A'), B: part('B') };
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
  document.querySelectorAll('#mount button').forEach(b => b.addEventListener('click', () => { st.mount = b.dataset.v; syncControls(); store.set(KEY, st); render(); }));
  document.querySelectorAll('#support button').forEach(b => b.addEventListener('click', () => { st.support = b.dataset.v; syncControls(); store.set(KEY, st); render(); }));
  $('example').addEventListener('click', () => { st = Object.assign(fromExample(), { mount: st.mount, support: st.support }); store.set(KEY, st); fill(); render(); toast(t('例の値を入れました')); });
  $('clear').addEventListener('click', () => {
    TEXT.forEach(k => { st[k] = ''; });
    for (const P of ['A', 'B']) PART.forEach(k => { st[`${P}_${k}`] = ''; });
    store.set(KEY, st); fill(); render();
  });

  let res = null, ph = 2, raf = 0;
  const FIELD_OF = k => k.replace('.', '_');
  const SOFT = 4;
  const BAD_TEXT = {
    tape: '品番', cond: '試験条件', mount: 'テープの貼り方', support: 'ボルトの所', ell: '横に貼る長さ（板幅以下の正の値）', e: '端からの距離（0以上で、e + b が L以下）', a: '反っている長さ（0.01mm以上でL以下）', shape: '反りの形', Et: 'フォームの弾性率', L: '貼る長さ', b: 'テープ幅（板幅以下の正の値）', p: '圧着圧力', push: '押す力（正の値）', pushUnit: '力の単位', press: '圧着の方法', sf: '剥離の安全率（1以上）',
    sigmaAllow: '許容応力', epsAllow: '許容ひずみ', 'A.t': '部品Aの板厚', 'A.B': '部品Aの板幅', 'A.d': '部品Aの反り（0以上）', 'A.E': '部品Aの弾性率', 'A.nu': '部品Aのポアソン比（0以上0.5未満）',
    'B.t': '部品Bの板厚', 'B.B': '部品Bの板幅', 'B.d': '部品Bの反り（0以上）', 'B.E': '部品Bの弾性率', 'B.nu': '部品Bのポアソン比（0以上0.5未満）', 'A.mat': '部品Aの材質', 'B.mat': '部品Bの材質'
  };

  function renderVerdict() {
    const v = $('verdict');
    if (res.error) { v.innerHTML = `<div class="mark">${esc(t('― 計算できません'))}</div><div class="kpi wide" style="grid-column:2/-1"><span>${esc(t(res.error))}</span></div>`; return; }
    const lim = res.limits;
    const names = { sigma: '端の応力', eps: '端のひずみ', peel: '剥離の力', G: '剥離エネルギー', gap: '隙間' };
    const gov = Object.keys(lim).filter(k => lim[k] !== null).sort((a, b) => lim[a] - lim[b])[0];
    const kpi = (label, val, unit, extra = '') => `<div class="kpi"><span>${esc(label)}</span><b>${esc(val)}</b><small>${esc(unit)}</small>${extra}</div>`;
    const sumLabel = res.out.S ? t('入れた反りの合計（式の範囲 R = {0} mm）', sig(res.range)) : t('入れた反りの合計（上限を決めているのは{0}）', t(names[gov]).replace(/^./, c => c.toLowerCase()));
    const outNote = '<small class="outr" style="display:block;margin:0">' + esc(t('浅い反りの範囲では制限なし（式の範囲外）')) + '</small>';
    const half = v => `<small class="outr" style="display:block;margin:0">${esc(t('2枚で等分するときは各 {0} mm', v))}</small>`;
    const limits = (res.out.S
      ? kpi(t('安全の上限（反りの合計 A + B）'), sig(res.range), t('mm 超'), outNote)
      : kpi(t('安全の上限（反りの合計 A + B）'), sig(res.S), 'mm', half(sig(res.S / 2))))
      + (res.out.Speel
        ? kpi(t('剥がれの上限（反りの合計 A + B）'), sig(res.range), t('mm 超'), outNote)
        : kpi(t('剥がれの上限（反りの合計 A + B）'), sig(res.Speel), 'mm'));
    const MARK = { ok: ['ok', '○ 貼れます'], try: ['warn', '△ 試作で確かめる'], peel: ['ng', '✕ 剥がれるおそれ'], gap: ['ng', '✕ 隙間が閉じない'] }[res.level];
    v.innerHTML = `<div class="mark ${MARK[0]}">${esc(t(MARK[1]))}</div>
      ${limits}
      <div class="kpi wide"><span>${esc(sumLabel)}</span><b>${esc(plain(+res.dsum.toPrecision(12)))}</b><small>${esc(res.out.S ? 'mm' : res.S > 0 ? t('mm（上限の{0}倍）', sig(res.dsum / res.S, 2)) : 'mm')}</small></div>`;
  }

  let copyRows = [];
  function renderResults() {
    document.querySelectorAll('main input.bad, main select.bad').forEach(el => { el.classList.remove('bad'); el.removeAttribute('aria-invalid'); });
    const msgs = [];
    if (res.error) {
      (res.bad || []).forEach(k => { const el = $(FIELD_OF(k)); if (el) { el.classList.add('bad'); el.setAttribute('aria-invalid', 'true'); } });
      const BT = st.mount === 'bolt' ? { ...BAD_TEXT, L: 'ボルトから端まで', b: 'テープ幅（正の値）' } : BAD_TEXT;
      const list = (res.bad || []).map(k => BT[k] ? t(BT[k]) : k);
      msgs.push(`<div class="msg err">× ${esc(list.length ? t('{0}（{1}）', t(res.error), [...new Set(list)].join(t('、'))) : t(res.error))}</div>`);
      $('msgs').innerHTML = msgs.join(''); $('res').innerHTML = ''; copyRows = [];
      return;
    }
    const L = res.L;
    const bolt = res.mount === 'bolt';
    const gf = res.pushUnit === 'gf', forceUnit = gf ? 'gf' : 'N';
    const forceNum = v => v === Infinity ? '∞' : sig(gf ? v / W.GF : v);
    const force = v => v === Infinity ? '∞' : gf ? t('{0} gf = {1} N', sig(v / W.GF), sig(v)) : t('{0} N', sig(v));
    const up3 = v => { const k = 10 ** (2 - Math.floor(Math.log10(v))); return Math.ceil(v * k * (1 - 1e-12)) / k; };
    const recText = r => r.force === null ? `${plain(up3(r.kPa))} kPa` : gf ? `${plain(up3(r.force / W.GF))} gf` : `${plain(up3(r.force))} N`;
    const edgeName = x => Math.abs(x - res.x2) < 1e-6 * res.L ? t('テープの外側の縁') : Math.abs(x - res.x1) < 1e-6 * res.L ? t('テープの内側の縁') : t('テープの帯の中（外側の縁から {0} mm）', sig(res.x2 - x, 2));
    if (res.overRange) msgs.push(`<div class="msg warn">! ${esc(t('反りの合計 {0} mm が、式の範囲の目安 R = {1} mm を超えています。浅い円弧とみなす計算の誤差が大きくなるので、判定は目安として見てください。', plain(+res.dsum.toPrecision(12)), sig(res.range)))}</div>`);
    else if (res.endSlope > 0.04) msgs.push(`<div class="msg warn">! ${esc(t('端の浮き（4δ）が長さLの2%を超えています。浅い円弧とみなす計算の誤差が大きくなるので、目安として見てください。'))}</div>`);
    if (res.pressRec) msgs.push(`<div class="msg warn">! ${esc(t('テープに掛かる圧力は、板を曲げる分を引くと約{0}kPaで、3Mが勧める約100kPaに足りません。隙間が閉じても、テープが密着しないことがあります。{1} で押すと約100kPaになります。', sig(res.pressure, 2), recText(res.pressRec)))}</div>`);
    if (res.pressSag > res.h) msgs.push(`<div class="msg warn">! ${esc(t('押すと板の中ほどが約{0}mm近づき、テープの厚さ{1}mmを超えるので、テープの所が閉じる前に板どうしが当たります。実際は要る力が増え、隙間が閉じないことがあります。', sig(res.pressSag, 2), plain(res.h)))}</div>`);
    if (res.freeSag > res.h) msgs.push(`<div class="msg warn">! ${esc(t('離したあと、板の中ほどが約{0}mm近づき、テープの厚さ{1}mmを超えるので、板どうしが当たります。当たる力は計算に入れていないので、判定は目安として見てください。', sig(res.freeSag, 2), plain(res.h)))}</div>`);
    if ((res.A.rigid || res.B.rigid) && res.h < 1.1) msgs.push(`<div class="msg info">${esc(t('3Mは、金属やガラスのような曲がりにくい材料どうしを貼るときは厚さ1.1mm以上のテープを勧めています。相手を剛体とみなすときの目安にしてください。'))}</div>`);
    if (res.level === 'try') msgs.push(`<div class="msg warn">△ ${esc(t('端の応力かひずみは許容を超えますが、剥離の力と剥離エネルギーは許容に達しません。公開データではこの間で剥がれるかを決められないので、実物を貼り、使う温度に置いて確かめてください。'))}</div>`);
    if (res.level === 'gap') msgs.push(`<div class="msg err">✕ ${esc(res.closure === 0 ? t('押すのは部品Aですが、剛体で曲がらないので隙間が閉じません。曲がる方を部品Aにするか、ローラー・手で圧着を選んでください。') : t('圧着で隙間が閉じないので、平らに貼れません。圧着の力を上げるか、反りを小さくしてください。'))}</div>`);
    if (st.allow === 'dynamic') msgs.push(`<div class="msg warn">! ${esc(t('許容応力に動荷重（短時間の力の目安）を選んでいます。反りの戻り力は貼っている間ずっと掛かるので、○の判定は甘くなります。'))}</div>`);
    if (!bolt && res.betaL < SOFT) msgs.push(`<div class="msg info">${esc(t('テープが板に比べて柔らかく、離したあと板は元の反りの近くまで戻り、テープは全体が伸び縮みします（βL = {0}）。', sig(res.betaL, 2)))}</div>`);
    $('msgs').innerHTML = msgs.join('');
    const mark = c => c.ok === null ? `<span class="judge na">${esc(t('― 判定なし'))}</span>` : c.ok ? `<span class="judge ok">○ ${esc(times(c.ratio))}</span>` : c.soft ? `<span class="judge warn">△ ${esc(times(c.ratio))}</span>` : `<span class="judge ng">✕ ${esc(times(c.ratio))}</span>`;
    const soft = c => ({ ...c, soft: true });
    const refMark = c => ({ ok: c.ok, ratio: c.ratio, soft: !c.hard });
    const refNote = c => c.ok || c.by === 'sigma' ? '' : t('。{0}が許容を超えます', t({ eps: '端のひずみ', peel: '剥離の力', G: '剥離エネルギー', gap: '隙間' }[c.by]));
    const noForce = t('部品Aが剛体で曲がらないので、どれだけ強く押しても閉じません');
    const C = res.checks;
    const kPa = v => sig(v * 1000);
    const rows = [
      [bolt ? t('テープの縁の応力（{0}）', edgeName(res.xMax)) : t('端の応力'), t('許容 {0} kPa', plain(+(res.sigAllow * 1000).toPrecision(12))), kPa(res.sigma), 'kPa', soft(C.sigma)],
      [bolt ? t('テープの縁のひずみ（伸び {0} µm）', sig(res.uEnd * 1000)) : t('端のひずみ（伸び {0} µm）', sig(res.uEnd * 1000)), res.epsAllow === null ? t('許容ひずみ未入力') : t('許容 {0} %', plain(+(res.epsAllow * 100).toPrecision(12))), sig(res.eps * 100), '%', soft(C.eps)],
      bolt ? [t('剥離の力（帯の引張の合計 ÷ ℓ）'), t('許容 {0} N/mm（剥離強さ {1} N/cm ÷ 10 ÷ 安全率 {2}）。引張の合計 {3} N（引張の範囲 {4} mm）', sig(res.peelAllow), plain(res.peel), plain(res.sf), sig(res.force), sig(res.tensionLen, 2)), sig(res.peelForce), 'N/mm', C.peel]
        : [t('剥離の力（端の引張の合計 ÷ b）'), t('許容 {0} N/mm（剥離強さ {1} N/cm ÷ 10 ÷ 安全率 {2}）。片端の引張の合計 {3} N（端から {4} mm の範囲）', sig(res.peelAllow), plain(res.peel), plain(res.sf), sig(res.force), sig(res.tensionLen, 2)), sig(res.peelForce), 'N/mm', C.peel],
      [t('剥離エネルギー'), t('許容 {0} J/m²（剥離強さ {1} N/cm × 2 ÷ 安全率 {2}）', sig(res.Gc / res.sf * 1000), plain(res.peel), plain(res.sf)), sig(res.G * 1000), 'J/m²', C.G],
      res.platen ? [t('隙間'), t('平板で挟むので判定しません'), sig(res.dsum), 'mm', C.gap]
        : bolt && res.support === 'pin' ? [t('隙間'), t('ピンでは板がボルトの所で回って閉じるので判定しません'), sig(res.dsum), 'mm', C.gap]
        : res.press === 'point' ? [t('隙間（押す力で閉じるか）'), res.out.gap ? t('閉じられる反りの合計 {0} mm超（式の範囲外。十分に閉じる）', sig(res.range)) : t('閉じられる反りの合計 {0} mm（{1}で決まる）', sig(res.closure), t(res.gapEdge.edge === 'inner' ? 'テープの内側の縁' : 'テープの外側の縁')), sig(res.dsum), 'mm', C.gap]
        : bolt ? [t('隙間（テープの所を圧着で閉じるか）'), res.out.gap ? t('閉じられる反りの合計 {0} mm超（式の範囲外。十分に閉じる）', sig(res.range)) : t('閉じられる反りの合計 {0} mm（{1}で決まる）', sig(res.closure), t(res.gapEdge.edge === 'inner' ? 'テープの内側の縁' : 'テープの外側の縁')), sig(res.dsum), 'mm', C.gap]
        : [t('隙間（圧着で閉じるか）'), res.out.gap ? t('閉じられる量 {0} mm超（式の範囲外。十分に閉じる）', sig(res.range)) : t('閉じられる量 {0} mm', sig(res.closure)), sig(res.dsum), 'mm', C.gap]
    ];
    const tip = res.shapeAt(L / 2);
    if (bolt && res.shape === 'bow') rows[4][1] += t('。値は反りの合計（板の端の隙間は {0} mm）', sig(res.dsum * tip));
    const ref = [
      bolt && [t('逆の向きに反った場合（参考）'), t('{0}の引張', edgeName(res.xMin)) + refNote(res.center), kPa(res.center.sigma), 'kPa', refMark(res.center)],
      !bolt && res.center && [t('中央に隙間ができる向き（参考）'), t('内側の引張（端から{0} mm）', sig(L / 2 - res.xMin, 2)) + refNote(res.center), kPa(res.center.sigma), 'kPa', refMark(res.center)],
      [t('同じ向きに反った場合（参考）'), t('反りの差 {0} mm', plain(+res.ddiff.toPrecision(12))) + refNote(res.same), kPa(res.same.sigma), 'kPa', refMark(res.same)],
      res.pushNeed !== null && [t('入れた反りを閉じるのに要る力（参考）'), res.Preq === Infinity ? noForce : t('これより強く押せば隙間が閉じる（押す力 {0}）', force(res.push)), forceNum(res.Preq), forceUnit, { ok: null }],
      res.pushNeed !== null && [t('上限の反りを閉じるのに要る力（参考）'), res.PreqS === Infinity ? noForce : res.PreqSOut ? t('応力・ひずみ・剥離で決まる上限が式の範囲 R = {0} mm を超えるので、R を閉じる力', sig(res.range)) : t('応力・ひずみ・剥離で決まる反りの合計の上限 {0} mm を閉じる力', sig(res.S0)), forceNum(res.PreqS), forceUnit, { ok: null }]
    ].filter(Boolean);
    $('res').innerHTML = `<table class="res">${[...rows, ...ref].map(r => `<tr><th>${esc(r[0])}<small>${esc(r[1])}</small></th><td>${esc(r[2])}<span class="u">${esc(r[3])}</span>${mark(r[4])}</td></tr>`).join('')}</table>`;
    const okMark = c => c.ok === null ? '' : c.ok ? '○' : '✕';
    const cu = res.pushUnit === 'gf' ? 'gf' : 'N', cf = v => v === Infinity ? '∞' : res.pushUnit === 'gf' ? +(v / W.GF).toPrecision(12) : v;
    copyRows = [
      [t('項目'), t('値'), t('単位'), t('許容'), t('判定')],
      [t('総合判定'), t({ ok: '○ 貼れます', try: '△ 試作で確かめる', peel: '✕ 剥がれるおそれ', gap: '✕ 隙間が閉じない' }[res.level]), '', '', ''],
      [t('品番'), res.tape.id, '', '', ''], [t('反りの形'), res.shape === 'end' ? t('片端だけ反る') : t('弓なり'), '', '', ''], ...(res.shape === 'end' ? [[t('反っている長さ a'), res.a, 'mm', '', '']] : []), [t('テープ厚 h'), res.h, 'mm', '', ''], ...(bolt ? [[t('テープの貼り方'), t('片端ボルト＋反対の端に横向き'), '', '', ''], [t('ボルトの所'), t(res.support === 'pin' ? 'ピン' : '固定'), '', '', ''], [t('ボルトから端まで L'), L, 'mm', '', ''], [t('テープ幅 b'), res.b, 'mm', '', ''], [t('横に貼る長さ ℓ'), res.ell, 'mm', '', ''], [t('端からの距離 e'), res.e, 'mm', '', '']] : [[t('貼る長さ L'), L, 'mm', '', ''], [t('テープ幅 b'), res.b, 'mm', '', '']]),
      [t('部品Aの反り'), res.A.d, 'mm', '', ''], [t('部品Bの反り'), res.B.d, 'mm', '', ''],
      [t('安全の上限 S（反りの合計）'), res.out.S ? `>${res.range}` : res.S, 'mm', '', res.out.S ? t('式の範囲外') : ''],
      [t('剥がれの上限 S_剥（反りの合計）'), res.out.Speel ? `>${res.range}` : res.Speel, 'mm', '', res.out.Speel ? t('式の範囲外') : ''],
      [t('端の伸び'), res.uEnd * 1000, 'µm', '', ''],
      [t('端の応力'), res.sigma * 1000, 'kPa', res.sigAllow * 1000, C.sigma.ok ? '○' : '△'],
      [t('端の引張の合計（片端）'), res.force, 'N', '', ''],
      [t('端の線荷重'), res.lineLoad, 'N/mm', '', ''],
      [t('端のひずみ'), res.eps * 100, '%', res.epsAllow === null ? '' : res.epsAllow * 100, C.eps.ok === false ? '△' : okMark(C.eps)],
      [t('剥離の力'), res.peelForce, 'N/mm', res.peelAllow, okMark(C.peel)],
      [t('剥離エネルギー'), res.G * 1000, 'J/m²', res.Gc / res.sf * 1000, C.G.ok ? '○' : '✕'],
      [t('隙間'), res.dsum, 'mm', res.platen ? '' : res.out.gap ? t('>{0}（式の範囲外）', res.range) : res.closure, okMark(C.gap)],
      ...(res.push !== null ? [[t('押す力 P'), cf(res.push), cu, '', ''], ...(res.pushNeed === null ? [] : [[t('入れた反りを閉じるのに要る力'), cf(res.Preq), cu, '', ''], [t('上限の反りを閉じるのに要る力'), cf(res.PreqS), cu, '', res.PreqSOut ? t('式の範囲 R を閉じる力') : '']])] : [])
    ];
  }

  const nice = V.nice;
  const niceUp = v => { const e = Math.floor(Math.log10(v)), f = v / 10 ** e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * 10 ** e; };

  const pressLabel = () => res.platen ? t('平板で挟んで圧着') : res.support === 'pin' ? t(res.press === 'point' ? 'テープの中央を押す' : 'ローラー・手で圧着') : res.press === 'point' ? (res.pushUnit === 'gf' ? t('テープの中央を {0} gf で押す', plain(+(res.push / W.GF).toPrecision(12))) : t('テープの中央を {0} N で押す', plain(res.push))) : t('圧着 {0} kPa', plain(res.p));
  const phaseName = () => ph < 0.5 ? t('貼る前') : ph < 1.5 ? t('圧着') : t('離したあと');
  function drawSide() {
    const el = $('side');
    document.querySelectorAll('#phase button').forEach(b => b.setAttribute('aria-pressed', String(Math.round(ph) === +b.dataset.v)));
    $('t').setAttribute('aria-valuetext', phaseName());
    if (res.error) { el.innerHTML = ''; $('scaleNote').textContent = ''; $('sideLegend').innerHTML = ''; return; }
    if (view === '3d') { draw3d(); return; }
    const lay = V.layout(res, ph);
    const { Wd, H, x0, x1, tA, tB, rel, D, X, yA, yB, tTop, gapEnd, tool, base } = lay;
    let g = `<svg viewBox="0 0 ${Wd} ${H}" role="img" aria-label="${esc(t('横から見た図'))}">`;
    for (let i = 0; i < D.length - 1; i++) {
      if (D[i].tape === false || D[i + 1].tape === false) continue;
      const over = rel > 0.5 && D[i].sigma > res.sigAllow;
      const c = over ? 'var(--warn)' : 'var(--ok)';
      g += `<polygon points="${X[i]},${tTop[i]} ${X[i + 1]},${tTop[i + 1]} ${X[i + 1]},${yB[i + 1]} ${X[i]},${yB[i]}" fill="${c}" fill-opacity="${over ? 0.8 : 0.45}" stroke="${c}" stroke-opacity="${over ? 0.8 : 0.45}" stroke-width=".6"/>`;
    }
    const path = (top, bot) => `M${X.map((x, i) => `${x.toFixed(1)},${top[i].toFixed(1)}`).join(' L')} L${X.map((x, i) => `${x.toFixed(1)},${bot[i].toFixed(1)}`).reverse().join(' L')}Z`;
    g += `<path d="${path(yA.map(y => y - tA), yA)}" fill="var(--ink2)"/><path d="${path(yB, yB.map(y => y + tB))}" fill="var(--muted)"/>`;
    const n = D.length - 1;
    if (res.mount === 'bolt') g += boltMark(X[0] + 7, yA[0] - tA - 7, yB[0] + tB + 7);
    if (base) {
      const on = D.map((d, i) => i).slice(base.i0, base.i1 + 1);
      g += `<path d="M${on.map(i => `${X[i].toFixed(1)},${(yB[i] + tB).toFixed(1)}`).join(' L')} L${X[base.i1].toFixed(1)},${base.bottom.toFixed(1)} L${X[base.i0].toFixed(1)},${base.bottom.toFixed(1)}Z" fill="var(--line)" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    }
    if (tool) {
      const on = D.map((d, i) => i).slice(tool.i0, tool.i1 + 1);
      g += `<path d="M${on.map(i => `${X[i].toFixed(1)},${(yA[i] - tA).toFixed(1)}`).join(' L')} L${X[tool.i1].toFixed(1)},${tool.top.toFixed(1)} L${X[tool.i0].toFixed(1)},${tool.top.toFixed(1)}Z" fill="var(--accent)"/>`;
    }
    if (rel === 0 && yB[n] - yA[n] - lay.tp > 2) {
      g += `<line x1="${X[n] + 8}" y1="${yA[n]}" x2="${X[n] + 8}" y2="${tTop[n]}" stroke="var(--ink)" stroke-width="1"/><line x1="${X[n] + 4}" y1="${yA[n]}" x2="${X[n] + 12}" y2="${yA[n]}" stroke="var(--ink)"/><line x1="${X[n] + 4}" y1="${tTop[n]}" x2="${X[n] + 12}" y2="${tTop[n]}" stroke="var(--ink)"/>`;
      const over = tool && res.shape === 'end', lx = over ? X[tool.i0] - 8 : X[n] - 4;
      const ly = over ? Math.max(14, tool.top + 8) : res.shape === 'end' ? Math.min(yA[n] - tA - 8, H - 30) : (yA[n] + tTop[n]) / 2 + 4;
      g += `<text x="${lx}" y="${ly}" text-anchor="end" font-family="IBM Plex Mono" font-size="12" fill="var(--ink)">${esc(t('隙間 {0} mm', sig(gapEnd)))}</text>`;
    }
    if (ph > 0.03 && ph <= 1) {
      g += `<text x="${Wd / 2}" y="20" text-anchor="middle" font-family="BIZ UDPGothic" font-size="12" fill="var(--accent)">${esc(pressLabel())}</text>`;
      const ti = D.map((d, i) => d.tape !== false ? i : -1).filter(i => i >= 0);
      const ax = res.press === 'point' ? [tool ? tool.x : (X[ti[0]] + X[ti[ti.length - 1]]) / 2] : res.mount === 'bolt' ? [0.2, 0.5, 0.8].map(f => X[ti[0]] * (1 - f) + X[ti[ti.length - 1]] * f) : [0.15, 0.5, 0.85].map(f => x0 + f * (x1 - x0));
      const len = tool ? Math.min(22 * ph, tool.top - 6) : 14 * ph, from = tool ? tool.top - 4 - len : 28;
      if (!tool || len >= 8) g += ax.map(xx => `<path d="M${xx.toFixed(1)} ${from.toFixed(1)} v${len.toFixed(1)} m-6 -8 l6 8 l6 -8" stroke="var(--accent)" stroke-width="2" fill="none"/>`).join('');
    }
    if (rel > 0.5) g += `<text x="${x1}" y="${H - 8}" text-anchor="end" font-family="IBM Plex Mono" font-size="12" fill="${res.checks.sigma.ok ? 'var(--ok)' : 'var(--warn)'}">${esc(t('端の伸び {0} µm ／ {1} kPa', sig(res.uEnd * 1000), sig(res.sigma * 1000)))}</text>`;
    g += `<text x="${x0}" y="${H - 8}" font-family="BIZ UDPGothic" font-size="11" fill="var(--muted)">${esc(phaseName())}</text>`;
    g += '</svg>';
    el.innerHTML = g;
    sideNotes(lay);
  }
  function sideNotes({ hasWarp, Xw, Xu, Xt, Xh, tool, base }) {
    const fx = v => `×${loc(v, { maximumFractionDigits: 6 })}`;
    const parts = [];
    if (hasWarp) parts.push(t('反り {0}', fx(Xw)), t('テープの伸び {0}', fx(Xu)));
    if (Xt !== 1) parts.push(t('厚さ {0}', fx(Xt)));
    if (Xh !== Xt) parts.push(t('テープの厚さ {0}', fx(Xh)));
    const held = !tool ? '' : res.support === 'pin' ? t('押している図は、板がボルトのまわりで回り、テープの中央で当たったときの形です。') : res.pressed.closed ? t('押している図は、テープの所だけを押し、隙間がちょうど閉じたときの形です。') : t('この力では隙間が閉じません。押している図は、その力での形です。');
    $('scaleNote').textContent = (held ? held + ' ' : '') + (parts.length ? t('縦の向きの倍率（長さに対して）：{0}', parts.join(t('、'))) : t('縦横とも同じ縮尺で描いています'));
    const mat = P => res[P].rigid ? t('剛体') : t('{0} {1} mm', res[P].mat.id === 'custom' ? t('任意') : res[P].mat.id, plain(res[P].t));
    $('sideLegend').innerHTML = `<span style="--c:var(--ink2)">${esc(t('部品A（{0}）', mat('A')))}</span><span style="--c:var(--muted)">${esc(t('部品B（{0}）', mat('B')))}</span><span style="--c:var(--ok)">${esc(t('テープ（{0}）', res.tape.id))}</span><span style="--c:var(--warn)">${esc(t('許容応力を超えた所'))}</span>${tool ? `<span style="--c:var(--accent)">${esc(t('押す道具'))}</span>` : ''}${base ? `<span class="dash" style="--c:var(--muted)">${esc(t('裏から支える台'))}</span>` : ''}`;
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
  const tickFmt = step => v => loc(v, { maximumFractionDigits: Math.max(0, -Math.floor(Math.log10(step)) + (step / 10 ** Math.floor(Math.log10(step)) === 1 ? 0 : 1)) });

  const VIEW_KEY = 'tape-warp-calc-view';
  let view = store.get(VIEW_KEY) === '3d' ? '3d' : 'side';
  const DEF3 = V.DEFAULT_VIEW;
  let cam = { ...DEF3 };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const rgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h); const n = m ? parseInt(m[1], 16) : 0x888888; return [n >> 16, (n >> 8) & 255, n & 255]; };
  const shadeOf = (c, k) => `rgb(${c.map(v => Math.round(v * k)).join(',')})`;
  function boltMark(x, ya, yb) {
    return `<g aria-hidden="true"><rect x="${(x - 3).toFixed(1)}" y="${ya.toFixed(1)}" width="6" height="${(yb - ya).toFixed(1)}" fill="var(--ink)"/><rect x="${(x - 8).toFixed(1)}" y="${(ya - 6).toFixed(1)}" width="16" height="6" rx="1.5" fill="var(--ink)"/><rect x="${(x - 8).toFixed(1)}" y="${yb.toFixed(1)}" width="16" height="5" rx="1.5" fill="var(--ink)"/></g>`;
  }
  function draw3d() {
    const el = $('side');
    const lay = V.layout(res, ph), m = V.mesh(res, lay);
    let bi = -1;
    if (res.mount === 'bolt') { const xb = lay.X[0] + 7 - lay.Wd / 2; bi = m.verts.length; m.verts.push([xb, lay.yA[0] - lay.tA - 10 - lay.cy, 0], [xb, lay.yB[0] + lay.tB + 8 - lay.cy, 0]); }
    let pi = -1;
    if (res.press === 'point' && ph > 0.03 && ph <= 1) {
      const xa = lay.tool.x - lay.Wd / 2, top = lay.tool.top - lay.cy;
      pi = m.verts.length; m.verts.push([xa, top - 30, 0], [xa, top - 3, 0]);
    }
    const Wd = 640, H = 300;
    const p = V.project(m, cam, { W: Wd, H, cx: Wd / 2, cy: H / 2, fitView: DEF3 });
    const col = { A: rgb(css('--ink2')), B: rgb(css('--muted')), T: rgb(css('--ok')), X: rgb(css('--warn')), P: rgb(css('--accent')), S: rgb(css('--line')) };
    let g = `<svg viewBox="0 0 ${Wd} ${H}" role="img" aria-label="${esc(t('立体の図（ドラッグで回せます）'))}">`;
    for (const f of p.faces) {
      const c = f.body === 'T' ? (f.over ? col.X : col.T) : col[f.body];
      const pts = f.v.map(i => `${p.pts[i][0].toFixed(1)},${p.pts[i][1].toFixed(1)}`).join(' ');
      const fill = shadeOf(c, f.shade);
      g += `<polygon points="${pts}" fill="${fill}" stroke="${fill}" stroke-width=".5" stroke-linejoin="round"/>`;
    }
    if (bi >= 0) {
      const a = p.pts[bi], b = p.pts[bi + 1];
      g += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/><circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="7" fill="var(--ink)"/>`;
    }
    if (pi >= 0) {
      const a = p.pts[pi], b = p.pts[pi + 1], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
      const h1 = [b[0] - 9 * ux + 5 * uy, b[1] - 9 * uy - 5 * ux], h2 = [b[0] - 9 * ux - 5 * uy, b[1] - 9 * uy + 5 * ux];
      g += `<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}M${h1[0].toFixed(1)} ${h1[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}L${h2[0].toFixed(1)} ${h2[1].toFixed(1)}" stroke="var(--accent)" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (ph > 0.03 && ph <= 1) g += `<text x="${Wd / 2}" y="20" text-anchor="middle" font-family="BIZ UDPGothic" font-size="12" fill="var(--accent)">${esc(pressLabel())}</text>`;
    if (lay.rel > 0.5) g += `<text x="${Wd - 40}" y="${H - 8}" text-anchor="end" font-family="IBM Plex Mono" font-size="12" fill="${res.checks.sigma.ok ? 'var(--ok)' : 'var(--warn)'}">${esc(t('端の伸び {0} µm ／ {1} kPa', sig(res.uEnd * 1000), sig(res.sigma * 1000)))}</text>`;
    g += `<text x="40" y="${H - 8}" font-family="BIZ UDPGothic" font-size="11" fill="var(--muted)">${esc(phaseName())}</text>`;
    el.innerHTML = g + '</svg>';
    sideNotes(lay);
  }
  function showView() {
    document.querySelectorAll('#viewMode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === view)));
    $('viewTitle').textContent = view === '3d' ? t('立体の図') : t('横から見た図');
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
    const Wd = 360, H = 290, m = { l: 50, r: 14, t: 12, b: 38 }, S = Math.min(res.S, res.range), Sp = Math.min(res.Speel, res.range);
    const mx = niceUp(Math.max(S * 1.4, Sp * 1.15, res.A.d * 1.15, res.B.d * 1.15, res.range * 0.1) / 5) * 5;
    const sx = v => m.l + v / mx * (Wd - m.l - m.r), sy = v => H - m.b - v / mx * (H - m.t - m.b);
    const tk = ticks(mx), f = tickFmt(tk[1] - tk[0]);
    let g = `<svg viewBox="0 0 ${Wd} ${H}" font-family="IBM Plex Mono" font-size="10" role="img" aria-label="${esc(t('貼れる反りの範囲'))}">`;
    g += axes(Wd, H, m, tk, tk, t('部品Aの反り δA [mm]'), t('部品Bの反り δB [mm]'), sx, sy, f, f);
    g += `<defs><clipPath id="rc"><rect x="${m.l}" y="${m.t}" width="${Wd - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs><g clip-path="url(#rc)">`;
    const big = mx * 2;
    g += `<polygon points="${sx(0)},${sy(S)} ${sx(big - S)},${sy(big)} ${sx(big)},${sy(big)} ${sx(big)},${sy(big - S)} ${sx(S)},${sy(0)} ${sx(0)},${sy(0)}" fill="var(--s1)" fill-opacity=".08" stroke="var(--s1)" stroke-dasharray="4 3"/>`;
    if (Sp > S) g += `<polygon points="${sx(S)},${sy(0)} ${sx(Sp)},${sy(0)} ${sx(0)},${sy(Sp)} ${sx(0)},${sy(S)}" fill="var(--warn)" fill-opacity=".28" stroke="var(--warn)"${res.out.Speel ? ' stroke-dasharray="2 3"' : ''}/>`;
    g += `<polygon points="${sx(0)},${sy(0)} ${sx(S)},${sy(0)} ${sx(0)},${sy(S)}" fill="var(--ok)" fill-opacity=".35" stroke="var(--ok)"${res.out.S ? ' stroke-dasharray="2 3"' : ''}/>`;
    if (res.out.Speel) g += `<polygon points="${sx(Sp)},${sy(0)} ${sx(big)},${sy(0)} ${sx(big)},${sy(big)} ${sx(0)},${sy(big)} ${sx(0)},${sy(Sp)}" fill="var(--muted)" fill-opacity=".14"/>`;
    g += '</g>';
    const px = sx(res.A.d), py = sy(res.B.d);
    g += `<circle cx="${px}" cy="${py}" r="5" fill="var(--ng)" stroke="var(--surface)" stroke-width="1.5"/>`;
    const right = px > Wd * 0.62;
    g += `<text x="${right ? px - 8 : px + 8}" y="${py - 8}" text-anchor="${right ? 'end' : 'start'}" fill="var(--ng)" font-family="BIZ UDPGothic">${esc(t('入力（{0}, {1}）', plain(res.A.d), plain(res.B.d)))}</text>`;
    const near = Sp > S && sx(Sp) - sx(S) < 40;
    g += `<text x="${sx(S) + 4}" y="${sy(0) - (near ? 18 : 6)}" fill="var(--ok)">${esc(res.out.S ? t('{0} 超', sig(S)) : sig(S))}</text>`;
    if (Sp > S) g += `<text x="${sx(Sp) + 4}" y="${sy(0) - 6}" fill="var(--warn)">${esc(res.out.Speel ? t('{0} 超', sig(Sp)) : sig(Sp))}</text>`;
    if (res.out.Speel) g += `<text x="${sx(Sp * 0.62)}" y="${sy(Sp * 0.62) - 6}" fill="var(--muted)" font-family="BIZ UDPGothic">${esc(t('この先は式の範囲外'))}</text>`;
    el.innerHTML = g + '</svg>';
  }

  function drawDist() {
    const el = $('dist');
    if (res.error) { el.innerHTML = ''; $('distNote').textContent = ''; return; }
    const Wd = 360, H = 290, m = { l: 50, r: 14, t: 12, b: 38 }, L = res.L;
    const bolt = res.mount === 'bolt';
    const D = res.dist.filter(d => d.tape !== false).map(d => ({ x: d.x, u: d.u * 1000 }));
    const ua = res.sigAllow / res.ks * 1000, ue = res.epsAllow === null ? null : res.epsAllow * res.h * 1000;
    let hi = Math.max(...D.map(d => d.u), ua * 1.1, ue === null ? 0 : ue * 1.05), lo = Math.min(...D.map(d => d.u), 0);
    if (hi <= 0) hi = 1;
    const span = hi - lo, st = niceUp(span / 6);
    const y0 = Math.floor(lo / st) * st, y1 = Math.ceil(hi / st) * st;
    const xa = bolt ? res.x1 : -L / 2, xb = bolt ? res.x2 : L / 2, xw = xb - xa;
    const sx = bolt ? (x => m.l + (xb - x) / xw * (Wd - m.l - m.r)) : (x => m.l + (x + L / 2) / L * (Wd - m.l - m.r)), sy = v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
    const xs = bolt ? [0, 0.25, 0.5, 0.75, 1].map(f => xb - f * xw) : [-L / 2, -L / 4, 0, L / 4, L / 2], ys = []; for (let v = y0; v <= y1 + st * 1e-6; v += st) ys.push(+v.toPrecision(12));
    let g = `<svg viewBox="0 0 ${Wd} ${H}" font-family="IBM Plex Mono" font-size="10" role="img" aria-label="${esc(t('テープの伸びの分布'))}">`;
    g += bolt
      ? axes(Wd, H, m, xs, ys, t('テープの外側の縁からの距離 [mm]'), t('テープの伸び [µm]'), sx, sy, v => plain(+(xb - v).toPrecision(6)), tickFmt(st))
      : axes(Wd, H, m, xs, ys, t('位置 x [mm]（中央が0）'), t('テープの伸び [µm]'), sx, sy, v => plain(+v.toPrecision(6)), tickFmt(st));
    g += `<line x1="${m.l}" y1="${sy(0)}" x2="${Wd - m.r}" y2="${sy(0)}" stroke="var(--muted)"/>`;
    if (ua <= y1) g += `<line x1="${m.l}" y1="${sy(ua)}" x2="${Wd - m.r}" y2="${sy(ua)}" stroke="var(--ng)" stroke-dasharray="4 3"/>`;
    if (ue !== null && ue <= y1) g += `<line x1="${m.l}" y1="${sy(ue)}" x2="${Wd - m.r}" y2="${sy(ue)}" stroke="var(--warn)" stroke-dasharray="2 3"/>`;
    g += `<polyline fill="none" stroke="var(--s1)" stroke-width="2" points="${D.map(d => `${sx(d.x).toFixed(1)},${sy(d.u).toFixed(1)}`).join(' ')}"/>`;
    el.innerHTML = g + '</svg>';
    $('epsLegend').hidden = ue === null;
    $('distNote').textContent = bolt
      ? t('横向きに貼ったテープの帯の中の伸びです。左が外側の縁（板の端の側）、右が内側の縁（ボルトの側）。板を平らにしておくモーメントを帯が受けるので、片方の縁が引っ張られ、反対の縁は押されます。') + (res.beta * res.b > 2
        ? t('いまのテープ幅では帯の中で板が曲がるので、bを広げても縁の応力はあまり下がりません（βb = {0}）。', sig(res.beta * res.b, 2))
        : t('テープ幅bを広げても、細い帯は帯ごと傾くので、縁の応力が逆に上がることがあります。どう変わるかは、bを変えて確かめてください（βb = {0}）。', sig(res.beta * res.b, 2)))
      : res.shape === 'end'
      ? t('反った端から約{0}mmの範囲に引張が集まります。反りの始まりの近くや、aがLに近いときやテープが柔らかいときは反っていない側の端にも引張が出ますが、いちばん大きいのは反った端の値（判定に使う値）です。', sig(res.tensionLen, 2))
      : res.betaL >= SOFT
        ? t('端から約{0}mmの範囲に引張が集まり、その内側は少し圧縮になります。中ほどはほとんど伸びません。', sig(res.tensionLen, 2))
        : t('テープが板に比べて柔らかいので、テープ全体が伸び縮みします。');
  }

  function stopPlay() { if (raf) { cancelAnimationFrame(raf); raf = 0; $('play').textContent = t('貼る流れを動かす'); } }
  $('t').addEventListener('input', () => { stopPlay(); ph = $('t').value / 100; drawSide(); });
  document.querySelectorAll('#phase button').forEach(b => b.addEventListener('click', () => { stopPlay(); ph = +b.dataset.v; $('t').value = ph * 100; drawSide(); }));
  $('play').addEventListener('click', () => {
    if (raf) { stopPlay(); return; }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { ph = 2; $('t').value = 200; drawSide(); return; }
    const t0 = performance.now(), dur = 3200;
    $('play').textContent = t('止める');
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      ph = k < 0.1 ? 0 : k < 0.45 ? (k - 0.1) / 0.35 : k < 0.6 ? 1 : k < 0.9 ? 1 + (k - 0.6) / 0.3 : 2;
      $('t').value = ph * 100; drawSide();
      if (k < 1) raf = requestAnimationFrame(step); else { raf = 0; $('play').textContent = t('貼る流れを動かす'); }
    };
    raf = requestAnimationFrame(step);
  });

  function renderView() { if (!res) return; drawSide(); drawRegion(); drawDist(); }
  const subs = s => esc(s).replace(/_([A-Za-z端剥]+)/g, '<sub>$1</sub>');
  function renderExplain() {
    const rows = W.explainRows(res);
    if (!rows.length) { $('live').innerHTML = `<p class="hint">${esc(t(res.error || '入力を確かめてください。'))}</p>`; return; }
    $('live').innerHTML = `<table class="live">${rows.map(r => `<tr${r.key === 'S' ? ' class="key"' : ''}><th><b>${esc(r.label)}</b><span class="f">${subs(r.formula)}</span><small>= ${subs(r.sub)}</small></th><td>${r.out ? `${esc(sig(res.range, 3))}<span class="u">${esc(t('mm 超'))}</span><span class="outr" style="display:block">${esc(t('式の範囲外'))}</span>` : `${r.value === Infinity ? '∞' : esc(sig(r.value, 4))}<span class="u">${esc(r.unit)}</span>`}</td></tr>`).join('')}</table>`;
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
    if (!copyRows.length) { toast(t('先に正しい値を入れてください')); return; }
    const text = copyRows.map(r => r.join('\t')).join('\n');
    const done = () => toast(t('コピーしました。Excelに貼り付けられます'));
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
      ta.remove(); toast(ok ? t('コピーしました。Excelに貼り付けられます') : t('コピーできませんでした。表を選んでコピーしてください'));
    }
  });

  const THEMES = ['auto', 'light', 'dark'], THEME_LABEL = { auto: t('表示：自動'), light: t('表示：ライト'), dark: t('表示：ダーク') }, THEME_KEY = 'qc-workbench-theme';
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
      navigator.serviceWorker.register(new URL('sw.js', BASE)).then(reg => {
        reg.addEventListener('updatefound', () => {
          const w = reg.installing; if (!w) return;
          w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast(t('新しい版を取り込みました。開き直すと反映されます')); });
        });
      }).catch(() => { });
    });
  }
})();
