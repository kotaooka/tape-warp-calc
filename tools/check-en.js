const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { JA } = require('./make-en');

const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const KEY = 'tape-warp-calc-inputs';

function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

const BASE = {
  tape: 'GT7108', cond: 'high', sub: 'min', press: 'roller', shape: 'bow', mount: 'strip', support: 'clamp', allow: 'static',
  ell: '', e: '', push: '1', pushUnit: 'N', Et: '0.4', L: '150', b: '12', p: '100', a: '40', sigmaAllow: '1.7', epsAllow: '', sf: '2',
  A_mat: 'PC', A_E: '2400', A_nu: '0.37', A_t: '2', A_B: '30', A_d: '0.3',
  B_mat: 'ABS', B_E: '2300', B_nu: '0.35', B_t: '3', B_B: '30', B_d: '0.2'
};
const CASES = [
  {},
  { shape: 'end', a: '40', A_d: '0.5', B_d: '0.1' },
  { shape: 'end', a: '150', press: 'platen' },
  { allow: 'dynamic', epsAllow: '20', cond: 'aging', sub: 'paint', tape: 'GT7140' },
  { allow: 'custom', sigmaAllow: '1000', Et: '0.05', A_d: '0.01', B_d: '0' },
  { B_mat: 'rigid', tape: 'GT7102', A_d: '0.05', B_d: '0' },
  { A_mat: 'custom', A_E: '70000', A_nu: '0.3', A_t: '1', L: '1200', b: '25', A_B: '50', B_B: '50' },
  { Et: '0.0005', L: '40', A_d: '1', B_d: '0.8' },
  { A_d: '3', B_d: '2', sub: 'pvc', cond: 'water' },
  { L: '', b: 'x', A_nu: '0.6', a: '0' },
  { A_mat: 'rigid', B_mat: 'rigid' },
  { b: '40' },
  { shape: 'end', a: '200' },
  { L: '１５０', A_d: '０.３' },
  { mount: 'bolt' },
  { mount: 'bolt', support: 'pin', ell: '25', e: '20', L: '120', b: '19' },
  { mount: 'bolt', shape: 'end', a: '60', e: '10', b: '19', B_mat: 'rigid' },
  { mount: 'bolt', p: '1', A_d: '0.05', B_d: '0' },
  { mount: 'bolt', press: 'platen', Et: '0.002' },
  { mount: 'bolt', ell: '31', e: '-1' },
  { mount: 'bolt', e: '140' },
  { mount: 'bolt', p: '100', A_d: '0.02', B_d: '0.01' },
  { mount: 'bolt', press: 'point', push: '40', A_d: '0.02', B_d: '0.01', shape: 'end', a: '60' },
  { mount: 'bolt', press: 'point' },
  { mount: 'bolt', press: 'point', push: '5', pushUnit: 'gf', shape: 'end', a: '60', e: '10', b: '19' },
  { mount: 'bolt', press: 'point', push: '0.01', B_mat: 'rigid' },
  { mount: 'bolt', press: 'point', support: 'pin' },
  { mount: 'bolt', press: 'point', push: 'x' },
  { mount: 'strip', press: 'point' }
];

async function state(page) {
  return page.evaluate(() => {
    const nums = s => (s.replace(/,/g, '').match(/[-−+]?\d+(\.\d+)?(e[-+]?\d+)?/g) || []);
    const td = sel => [...document.querySelectorAll(sel)].map(e => nums(e.textContent));
    return {
      verdict: nums(document.getElementById('verdict').querySelectorAll('b').length ? [...document.getElementById('verdict').querySelectorAll('b')].map(b => b.textContent).join(' ') : ''),
      mark: document.querySelector('#verdict .mark').className,
      res: td('#res td'),
      ref: td('#ref td'),
      live: td('#live td'),
      msgs: document.querySelectorAll('#msgs .msg, #msgs p').length,
      bad: [...document.querySelectorAll('main .bad')].map(e => e.id),
      region: !!document.querySelector('#region svg'),
      paths: document.querySelectorAll('#dist polyline, #region polygon').length
    };
  });
}

async function leftovers(page) {
  await page.evaluate(() => document.querySelectorAll('#msgs details').forEach(d => { d.open = true; }));
  return page.evaluate(re => {
    const ja = new RegExp(re);
    const out = [];
    const text = document.body.innerText.replace('日本語', '');
    text.split('\n').forEach(l => { if (ja.test(l)) out.push(l); });
    document.querySelectorAll('svg text').forEach(el => { if (ja.test(el.textContent)) out.push('svg: ' + el.textContent); });
    document.querySelectorAll('[aria-label],[title],[placeholder],[alt],[aria-valuetext],optgroup[label]').forEach(el => {
      for (const a of ['aria-label', 'title', 'placeholder', 'alt', 'label', 'aria-valuetext']) { const v = el.getAttribute(a); if (v && ja.test(v)) out.push(`${a}=${v}`); }
    });
    document.querySelectorAll('option').forEach(o => { if (ja.test(o.textContent)) out.push(o.textContent); });
    for (const id of ['toast', 'scaleNote', 'distNote', 'partsHint', 'play']) { const el = document.getElementById(id); if (el && ja.test(el.textContent)) out.push(`#${id}: ${el.textContent}`); }
    if (ja.test(document.title)) out.push(document.title);
    return out;
  }, JA.source);
}

(async () => {
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base.slice(0, -1) });
  const errors = [];
  const problems = [];
  const open = async (url, st, tab = 'calc') => {
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${url}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${url}: ${m.text()}`); });
    await page.goto(base);
    await page.evaluate(([k, v, t]) => { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); localStorage.setItem('tape-warp-calc-tab', JSON.stringify(t)); }, [KEY, st, tab]);
    await page.goto(base + url);
    await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
    return page;
  };
  let compared = 0;
  for (const c of CASES) {
    const st = { ...BASE, ...c };
    const ja = await open('', st), en = await open('en/', st);
    const a = await state(ja), b = await state(en);
    if (JSON.stringify(a) !== JSON.stringify(b)) problems.push(`数値が違う ${JSON.stringify(c)}\n  ja ${JSON.stringify(a)}\n  en ${JSON.stringify(b)}`);
    compared++;
    for (const p of ['0', '1', '2']) {
      const notes = [];
      for (const pg of [ja, en]) { await pg.click(`#phase button[data-v="${p}"]`); notes.push(await pg.evaluate(() => document.getElementById('figNote').textContent)); }
      const nums = notes.map(s => JSON.stringify(s.replace(/,/g, '').match(/\d+(\.\d+)?(e[-+]?\d+)?/g) || []));
      if (nums[0] !== nums[1] || /\de-/.test(notes.join(' '))) problems.push(`図の下の文が違うか、端数が出ている ${JSON.stringify(c)} ${p}: ${notes.join(' | ')}`);
    }
    for (const tab of ['calc', 'explain']) {
      if (tab === 'explain') await en.click('#tab-explain');
      for (const p of ['0', '1', '2']) {
        if (tab === 'calc') await en.click(`#phase button[data-v="${p}"]`);
        const left = await leftovers(en);
        if (left.length) problems.push(`英語版に日本語が残る ${JSON.stringify(c)} ${tab} ${p}: ${left.join(' | ')}`);
        if (tab === 'explain') break;
      }
    }
    await ja.close(); await en.close();
  }
  const en = await open('en/', null);
  const selects = await en.evaluate(() => [...document.querySelectorAll('main select')].map(s => [s.id, [...s.options].map(o => o.value)]));
  let options = 0;
  for (const [id, vals] of selects) {
    if (id === 'pushUnit') { await en.click('#mount button[data-v="bolt"]'); await en.click('#press button[data-v="point"]'); }
    for (const v of vals) {
      await en.selectOption('#' + id, v);
      options++;
      const left = await leftovers(en);
      if (left.length) problems.push(`英語版に日本語が残る（${id} = ${v}）: ${left.join(' | ')}`);
    }
    await en.click('#example');
  }
  const clicks = ['#shape button[data-v="end"]', '#press button[data-v="platen"]', '#mount button[data-v="bolt"]', '#press button[data-v="point"]', '#support button[data-v="pin"]', '#support button[data-v="clamp"]', '#mount button[data-v="strip"]', '#play', '#play', '#copy', '#shape button[data-v="bow"]', '#press button[data-v="roller"]', '#example', '#clear', '#copy', '#tab-explain', '#tab-calc', '#themeBtn', '#themeBtn', '#themeBtn'];
  for (const b of clicks) {
    await en.click(b);
    const left = await leftovers(en);
    if (left.length) problems.push(`英語版に日本語が残る（${b} の後）: ${left.join(' | ')}`);
  }
  const link = await en.evaluate(() => { const a = document.querySelector('a.lang'); return [a.getAttribute('href'), a.textContent, document.querySelector('a.home').getAttribute('href'), document.documentElement.lang]; });
  if (link[0] !== '../' || link[1] !== '日本語' || link[2] !== 'https://kotaooka.github.io/qc-workbench/en/' || link[3] !== 'en') problems.push('言語のリンクが違う: ' + link);
  const ja = await open('', null);
  await ja.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = false; }));
  await ja.click('#mount button[data-v="bolt"]');
  await ja.click('#press button[data-v="point"]');
  const noteOpen = () => ja.evaluate(() => document.querySelector('#msgs details').open);
  for (const [v, want] of [['10', true], ['11', false]]) {
    await ja.fill('#push', v);
    await ja.click('#msgs summary');
    if (await noteOpen() !== want) problems.push(`値を入れた直後に注意を押しても${want ? '開か' : '閉じ'}ない`);
  }
  await ja.click('#msgs summary');
  await ja.fill('#push', '12');
  if (!await noteOpen()) problems.push('値を変えると、開いた注意が閉じる');
  const isOpen = () => ja.evaluate(() => document.getElementById('more').open);
  await ja.evaluate(() => { const el = document.getElementById('sf'); el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  if (await isOpen()) problems.push('入力の途中で「詳しい設定」が開く');
  await ja.evaluate(() => document.getElementById('sf').dispatchEvent(new Event('change', { bubbles: true })));
  if (!await isOpen()) problems.push('誤った値があるのに「詳しい設定」が開かない');
  const jlink = await ja.evaluate(() => { const a = document.querySelector('a.lang'); return [a.getAttribute('href'), a.textContent, a.getAttribute('hreflang')]; });
  if (jlink.join() !== 'en/,English,en') problems.push('日本語版の言語のリンクが違う: ' + jlink);
  await browser.close();
  srv.close();
  errors.forEach(e => problems.push('コンソールのエラー ' + e));
  console.log(`日英の数値の比較 ${compared} 組、選択肢 ${options} 件、ボタン ${clicks.length} 回のあとの表示を確認`);
  if (problems.length) { problems.forEach(p => console.log('✕ ' + p)); process.exit(1); }
  console.log('問題なし');
})();
