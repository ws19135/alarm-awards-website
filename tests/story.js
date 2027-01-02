// 首頁 3D 開場故事測試：三幕、封面退場、各尺寸版面、退回機制。
//   python3 build.py && (cd _site && python3 -m http.server 8765)
//   node tests/story.js
const { chromium } = require('playwright');

const URL = 'http://127.0.0.1:8765/';
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
// 測試機沒有顯示卡：拿掉「軟體繪圖就不用」的條件，才跑得到 3D 故事
const ALLOW = () => { for (const P of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) { const g = P.getParameter; P.getParameter = function (k) { return k === 37446 ? 'Test GPU' : g.call(this, k); }; } };
let pass = 0, fail = 0;
const ok = (c, n, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' ' + x : ''}`); };

(async () => {
  const b = await chromium.launch({ args: GL });
  const open = async ({ hash = '', allow = true, block, ...opt } = {}) => {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 }, ...opt });
    if (allow) await c.addInitScript(ALLOW);
    if (block) await c.route(block, (r) => r.abort());
    const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto(URL + hash, { waitUntil: 'load' });
    return p;
  };
  const done = (p) => p.context().close();
  const ready = (p) => p.waitForFunction(() => window.naGravity && naGravity.story && naGravity.story.time > 0, null, { timeout: 30000 });
  const at = (p, t) => p.waitForFunction((x) => naGravity.story.time >= x, t, { timeout: 60000 });
  const state = (p) => p.evaluate(() => {
    const on = (s) => getComputedStyle(document.querySelector(s)).opacity > 0.9;
    return { on: naGravity.intro.on, act: document.querySelector('.v4-opening').dataset.act, shown: naGravity.G.shown, h1: on('.v4-title h1'), s1: on('.story-line[data-s="1"]'), s2: on('.story-line[data-s="2"]'), replay: document.querySelector('.kv-replay').textContent };
  });

  // 三幕
  let p = await open(); await ready(p); await at(p, 1);
  let s = await state(p);
  ok(s.on && s.act === '1' && s.s1 && !s.h1 && s.shown === 0, '第一幕：旁白一、金線還沒出現', JSON.stringify(s));
  ok(await p.evaluate(() => Number(document.querySelector('#kv').dataset.nominees)) === 32, '使用第二屆 32 個入圍節目');
  await at(p, 5); s = await state(p);
  ok(s.act === '2' && s.s2 && !s.s1, '第二幕：旁白二', JSON.stringify(s));
  await p.click('.kv-replay'); await p.waitForTimeout(900); s = await state(p);
  ok(s.act === '3' && s.h1 && !s.s2 && s.replay === '重看開場', '「跳過開場」直接到第三幕，出現主標', JSON.stringify(s));
  await p.waitForFunction(() => !naGravity.intro.on, null, { timeout: 40000 });
  await p.evaluate(() => scrollTo({ top: 420, behavior: 'instant' })); await p.waitForTimeout(1500);
  ok((await state(p)).shown > 100, '故事結束後金線開始延伸');
  const line = await p.evaluate(() => naGravity.G.samples[0].y > document.querySelector('.v4-kv').getBoundingClientRect().bottom + scrollY);
  ok(line, '金線從主視覺下方開始，不畫進畫面裡');
  await p.evaluate(() => scrollTo({ top: 1400, behavior: 'instant' })); await p.waitForTimeout(700);
  ok(!(await p.evaluate(() => naGravity.story.moving)), '捲離主視覺後停止運算');
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(700);
  ok(await p.evaluate(() => naGravity.story.moving), '捲回來繼續');
  await p.click('#kv-strike'); await p.waitForTimeout(500);
  ok(await p.isVisible('#kv-guide'), '「敲一下金鈸」仍可用，導覽框出現');
  await p.click('.kv-replay'); await p.waitForTimeout(600);
  ok((await state(p)).act === '1', '「重看開場」從第一幕重播');
  await p.evaluate(() => scrollTo({ top: 500, behavior: 'instant' })); await p.waitForTimeout(400);
  ok(!(await state(p)).on, '開場中往下捲，不擋閱讀');
  ok(!p.errs.length, '沒有程式錯誤', p.errs.join(' | '));
  await done(p);

  // 各尺寸：文字不被切、不互相重疊、金線不穿文字、不橫向超出
  const sizes = [[320, 700], [390, 844], [768, 1024], [900, 700], [1024, 768], [1280, 640], [1440, 900], [1920, 1000]];
  const check = async ([w, h]) => {
    const q = await open({ viewport: { width: w, height: h }, hash: '#main' }); await ready(q); await q.waitForTimeout(900);
    const r = await q.evaluate(() => {
      const box = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
      const H = document.querySelector('.v4-opening').getBoundingClientRect();
      const text = [...document.querySelectorAll('.v4-title h1,.story-line,.v4-title div>p,.v4-title .btn')].map(box);
      const cut = text.some((t) => t.left < 0 || t.right > innerWidth || t.top < H.top || t.bottom > H.bottom);
      const lines = [...document.querySelectorAll('.v4-title h1,.story-line')].map((e) => Math.round(box(e).height / parseFloat(getComputedStyle(e).lineHeight)));
      const ctl = [...document.querySelectorAll('.kv-replay,.kv-strike')].map((e) => e.getBoundingClientRect());
      const hit = ctl.some((c) => text.some((t) => c.left < t.right && c.right > t.left && c.top < t.bottom && c.bottom > t.top)) || (ctl[0].right > ctl[1].left && ctl[0].left < ctl[1].right);
      const all = []; const walk = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT); let n;
      while ((n = walk.nextNode())) { const el = n.parentElement; if (!n.textContent.trim() || el.closest('.na-data,.kv-guide,#na-stage') || !el.checkVisibility({ visibilityProperty: true })) continue; const g = document.createRange(); g.selectNodeContents(n); for (const t of g.getClientRects()) all.push([t, n.textContent.trim().slice(0, 12)]); }
      const rad = innerWidth <= 860 ? 4 : 9, bad = new Set();
      for (const o of naGravity.G.samples) for (const [t, name] of all) { const y = o.y - scrollY; if (o.x + rad > t.left && o.x - rad < t.right && y + rad > t.top && y - rad < t.bottom) bad.add(name); }
      return { cut, lines, hit, bad: [...bad].slice(0, 4), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, on: naGravity.intro.on, act: document.querySelector('.v4-opening').dataset.act };
    });
    ok(!r.cut && !r.hit && r.lines.every((x) => x === 2) && !r.bad.length && r.over <= 0 && !r.on && r.act === '3' && !q.errs.length, `${w}×${h} 版面正常`, JSON.stringify(r));
    if (process.env.SHOT) await q.screenshot({ path: `${process.env.SHOT}/size-${w}.jpg`, type: 'jpeg' });
    await done(q);
  };
  for (let i = 0; i < sizes.length; i += 2) await Promise.all(sizes.slice(i, i + 2).map(check));

  // 退回機制
  const classic = (q) => q.evaluate(() => ({ cls: document.documentElement.className, gl: Boolean(document.querySelector('.story-gl')), line: getComputedStyle(document.querySelector('.story-line')).display, art: getComputedStyle(document.querySelector('.v4-kv>img:not(.kv-plate)')).opacity, on: naGravity.intro.on, h1: getComputedStyle(document.querySelector('.v4-title h1')).opacity }));
  for (const [name, opt] of [['程式載不到', { block: '**/story.js' }], ['圖片載不到', { block: '**/story/covers.webp' }], ['沒有顯示卡', { allow: false }]]) {
    p = await open(opt); await p.waitForTimeout(6500); s = await classic(p);
    ok(!s.cls.includes('na-story') && !s.gl && s.line === 'none' && s.art === '1' && s.h1 === '1' && !s.on && !p.errs.length, `${name}：退回原本的開場與主視覺`, JSON.stringify(s));
    await done(p);
  }
  p = await open(); await ready(p);
  await p.evaluate(() => document.querySelector('.story-gl').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()); await p.waitForTimeout(700); s = await classic(p);
  ok(!s.cls.includes('na-story') && !s.gl && s.art === '1' && s.h1 === '1' && !p.errs.length, '顯示卡中斷：退回主視覺', JSON.stringify(s)); await done(p);
  p = await open({ reducedMotion: 'reduce' }); await p.waitForTimeout(700); s = await classic(p);
  const asked = await p.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('vendor/three')));
  ok(!s.gl && s.art === '1' && s.h1 === '1' && !asked, '減少動態：靜態主視覺，也不下載 3D 程式'); await done(p);

  console.log(`\n${pass} PASS / ${fail} FAIL`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
