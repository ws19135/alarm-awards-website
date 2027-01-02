// 互動測試。先建置並開本機伺服器：
//   python3 build.py && (cd _site && python3 -m http.server 8765)
//   node tests/e2e.js [http://127.0.0.1:8765/]
const { chromium } = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:8765/';
const results = [];
const check = (label, ok, detail = '') => {
  results.push(ok);
  console.log(ok ? 'PASS' : 'FAIL', label, detail);
};
const paths = ['', 'discover/', 'quiz/', 'winners/', 'winners/hao-voice/', 'creators/', 'creators/caesar-hao/', 'events/',
  'partners/', '2025/', '2026/', '2027/', 'news/', 'articles/', 'press/2026-awards-results.html', 'articles/ai-and-human-judges.html'];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  };
  const go = (page, path = '') => page.goto(base + path, { waitUntil: 'load' });
  const visible = (page, sel) => page.locator(sel).filter({ visible: true }).count();

  const p = await open();
  await go(p);
  await p.click('#kv-strike');
  check('敲金鈸出現小鬧導覽與聲波', await p.locator('#kv-guide').isVisible() && await p.locator('.wave').count() === 3);
  await p.click('#helper-toggle');
  check('收藏章「初次鐘響」點亮', await p.locator('[data-stamp=ring].got').count() === 1);
  await p.keyboard.press('Escape');
  check('Esc 關閉小鬧面板', await p.locator('#helper-panel').isHidden());

  await p.click('#tab-2025');
  check('時光機：點 2025 切換內容', await visible(p, '.journey-panel') === 1 && await p.locator('#journey-2025').isVisible());
  await p.press('#tab-2025', 'ArrowRight');
  check('時光機：鍵盤右鍵到 2026', await p.locator('#journey-2026').isVisible());
  await p.press('#tab-2026', 'End');
  check('時光機：End 到 2027', await p.locator('#journey-2027').isVisible());
  check('首頁以聲音星環呈現 18 個得獎節目', await p.locator('#na-ring li').count() === 18);

  await p.click('#tab-2026');
  await p.locator('.photo-grid [data-lightbox]').first().click();
  check('照片放大開啟', await p.locator('#lightbox[open]').count() === 1);
  await p.keyboard.press('Escape');
  check('照片放大可用 Esc 關閉', await p.locator('#lightbox[open]').count() === 0);

  await go(p, 'discover/#wealth');
  check('聲音探索：網址指定情境', await visible(p, '.mood') === 1 && await p.locator('#wealth').isVisible());
  check('聲音探索：一次推薦一個', await visible(p, '#wealth .pick') === 1);
  const first = await p.locator('#wealth .pick:visible').getAttribute('data-show');
  await p.click('#wealth .again');
  const second = await p.locator('#wealth .pick:visible').getAttribute('data-show');
  check('聲音探索：再推薦一個會換節目', first !== second, `${first} → ${second}`);
  await p.click('[data-mood=intimacy]');
  check('聲音探索：切換情境', await p.locator('#intimacy').isVisible() && await p.locator('#wealth').isHidden());
  const liked = await p.locator('#intimacy .pick:visible').getAttribute('data-show');
  await p.locator('#intimacy .pick:visible .fav').click();
  check('收藏出現在「我的收藏」', await p.locator(`#fav-list .pick[data-show="${liked}"]`).isVisible() && await p.locator('#fav-empty').isHidden());
  await p.reload();
  check('重新整理後收藏仍在', await p.locator(`#fav-list .pick[data-show="${liked}"]`).isVisible());

  await go(p, 'discover/#favorites');
  check('聲音探索：從「我的收藏」進來仍有推薦', await visible(p, '.mood') === 1);

  await go(p, 'winners/');
  const all = await visible(p, '#winner-grid .winner');
  await p.click('#only-fav');
  const onlyFav = await p.locator('#winner-grid .winner:visible').evaluateAll((els) => [...new Set(els.map((e) => e.dataset.show))]);
  check('名人堂：只看收藏', onlyFav.length === 1 && onlyFav[0] === liked, onlyFav.join());
  await p.click('#only-fav');
  await p.selectOption('#winner-topic', 'money');
  const money = await p.locator('#winner-grid .winner:visible').evaluateAll((els) => els.every((e) => e.dataset.topics.includes('money')));
  check('名人堂：主題篩選', money && await visible(p, '#winner-grid .winner') < all);
  await p.selectOption('#winner-topic', 'all');
  await p.fill('#search', '郝旭烈');
  check('名人堂：用主持人名稱搜尋', await visible(p, '#winner-grid .winner') >= 1);
  await p.fill('#search', '');
  await p.selectOption('#winner-year', '2025');
  check('名人堂：年度篩選', await visible(p, '#winner-grid .winner') === 8);

  await go(p, 'winners/hao-voice/');
  await p.click('#helper-toggle');
  check('收藏章「榮耀見證者」點亮', await p.locator('[data-stamp=witness].got').count() === 1);
  await p.click('#reset-local');
  check('可清除收藏章與收藏', await p.locator('[data-stamp].got').count() === 0
    && await p.evaluate(() => localStorage.getItem('na-fav') === '[]'));

  await go(p, 'quiz/');
  for (let i = 1; i <= 7; i++) {
    await p.locator(`fieldset[data-step="${i}"] label`).first().click();
    await p.waitForTimeout(350);
  }
  check('測驗：7 題後顯示一個結果', await visible(p, '.result') === 1, await p.locator('.result:visible h2').textContent());
  await p.locator('.result:visible .make-card').click();
  await p.waitForSelector('#share-image[src^="data:image/png"]');
  const size = await p.locator('#share-image').evaluate(async (i) => { await i.decode(); return `${i.naturalWidth}x${i.naturalHeight}`; });
  check('分享卡為 1080x1920', size === '1080x1920', size);
  const download = p.waitForEvent('download');
  await p.click('#share-download');
  check('分享卡可下載', (await download).suggestedFilename().endsWith('.png'));
  await p.locator('.result:visible .restart').click();
  check('重新測驗回到第 1 題', await p.locator('fieldset[data-step="1"]').isVisible() && await visible(p, '.result') === 0);

  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await go(phone);
  await phone.click('.nav-drawer summary');
  check('手機選單展開', await phone.locator('.nav-drawer nav').isVisible());
  await phone.locator('.nav-drawer nav a', { hasText: '聲音探索' }).click();
  check('手機選單可前往聲音探索', phone.url().includes('/discover/'));
  await go(phone);
  const swipe = (from, to) => phone.locator('.journey-panels').evaluate((el, [a, b]) => {
    const touch = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(a)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { changedTouches: [touch(b)], bubbles: true }));
  }, [from, to]);
  await swipe(300, 80);
  check('時光機：左滑到下一屆', await phone.locator('#journey-2027').isVisible());
  await swipe(80, 300);
  check('時光機：右滑回上一屆', await phone.locator('#journey-2026').isVisible());

  const overflow = [];
  for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    const page = await open({ viewport: { width, height: 900 } });
    for (const path of paths) {
      await go(page, path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const clipped = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,.btn')]
        .filter((e) => e.offsetParent && (e.getBoundingClientRect().right > innerWidth + 1)).map((e) => e.textContent.slice(0, 20)));
      if (over > 0 || clipped.length) overflow.push(`${width} /${path} ${over} ${clipped.slice(0, 2)}`);
    }
    await page.context().close();
  }
  check(`8 種寬度 × ${paths.length} 頁沒有橫向溢出`, overflow.length === 0, overflow.slice(0, 6).join('; '));

  const plain = await open({ javaScriptEnabled: false });
  await go(plain);
  check('無 JavaScript：三屆內容都看得到', await visible(plain, '.journey-panel') === 3);
  check('無 JavaScript：名人堂列出 18 個封面', await visible(plain, '.v4-hall .cover-wall li') === 18);
  await go(plain, 'discover/');
  check('無 JavaScript：推薦情境全部可讀', await visible(plain, '.mood') === 6);

  const calm = await open({ reducedMotion: 'reduce' });
  await go(calm);
  check('減少動態：照片直接顯示', await calm.locator('.reveal').count() === 0);

  check('整段測試沒有 JavaScript 錯誤', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${results.filter(Boolean).length} / ${results.length} 通過`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
