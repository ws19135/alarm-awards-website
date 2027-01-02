// V4 互動：金鈸、年度時光機、名人堂輪替、收藏與收藏章、聲音探索、測驗與分享卡、照片放大。
// 內容都已寫在網頁裡；這支程式沒載入時，所有資訊仍可閱讀。
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const behavior = calm ? 'auto' : 'smooth';

  // 只存在這台裝置；瀏覽器不允許時就當次有效
  const memory = {};
  const read = (key) => {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return memory[key] || []; }
  };
  const write = (key, value) => {
    memory[key] = value;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 無痕模式等 */ }
  };

  // 收藏章
  const paintStamps = () => {
    const got = read('na-stamps');
    $$('[data-stamp]').forEach((el) => el.classList.toggle('got', got.includes(el.dataset.stamp)));
  };
  const stamp = (name) => {
    const got = read('na-stamps');
    if (!got.includes(name)) write('na-stamps', [...got, name]);
    paintStamps();
  };

  // 收藏節目
  const paintFavs = () => {
    const favs = read('na-fav');
    $$('[data-fav]').forEach((b) => b.setAttribute('aria-pressed', String(favs.includes(b.dataset.fav))));
    $$('#fav-list .pick').forEach((el) => el.classList.toggle('is-fav', favs.includes(el.dataset.show)));
    if ($('#fav-empty')) $('#fav-empty').hidden = favs.length > 0;
  };
  $$('[data-fav]').forEach((b) => b.addEventListener('click', () => {
    const favs = read('na-fav');
    const slug = b.dataset.fav;
    write('na-fav', favs.includes(slug) ? favs.filter((x) => x !== slug) : [...favs, slug]);
    paintFavs();
    document.dispatchEvent(new CustomEvent('favschange'));
  }));
  paintFavs();
  paintStamps();
  if ($('#reset-local')) $('#reset-local').addEventListener('click', () => {
    write('na-fav', []);
    write('na-stamps', []);
    paintFavs();
    paintStamps();
    document.dispatchEvent(new CustomEvent('favschange'));
  });
  if ($('[data-witness]')) stamp('witness');

  // 敲金鈸（不發出聲音）
  const strike = $('#kv-strike');
  if (strike) {
    const kv = $('#kv');
    const lines = ['叮！你把我叫醒了。想聽點什麼？', '再敲一下，好聲音就在附近。', '我推薦你去聲音探索器逛逛。', '下一次鐘響，也許是你的節目。'];
    let times = 0;
    strike.addEventListener('click', () => {
      kv.classList.remove('struck');
      $$('.wave', kv).forEach((w) => w.remove());
      void kv.getBoundingClientRect();
      kv.classList.add('struck');
      const box = kv.getBoundingClientRect();
      const at = strike.getBoundingClientRect();
      [0, 160, 320].forEach((delay) => {
        const wave = document.createElement('span');
        wave.className = 'wave';
        wave.style.left = `${at.left + at.width / 2 - box.left}px`;
        wave.style.top = `${at.top + at.height / 2 - box.top}px`;
        wave.style.animationDelay = `${delay}ms`;
        wave.addEventListener('animationend', () => wave.remove());
        kv.append(wave);
      });
      $('#kv-guide').hidden = false;
      $('#kv-line').textContent = lines[times++ % lines.length];
      stamp('ring');
    });
  }

  // 年度時光機
  const journey = $('#editions');
  if (journey && $('[role=tablist]', journey)) {
    const tabs = $$('[role=tab]', journey);
    const panels = $$('.journey-panel', journey);
    const select = (i, focus) => {
      const k = (i + tabs.length) % tabs.length;
      tabs.forEach((t, n) => { t.setAttribute('aria-selected', String(n === k)); t.tabIndex = n === k ? 0 : -1; });
      panels.forEach((p, n) => p.classList.toggle('is-active', n === k));
      if (focus) tabs[k].focus();
    };
    const current = () => tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    panels.forEach((p) => p.setAttribute('role', 'tabpanel'));
    journey.classList.add('journey-ready');
    select(current());
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i));
      t.addEventListener('keydown', (e) => {
        const move = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (move === undefined) return;
        e.preventDefault();
        select(move, true);
      });
    });
    let start = null;
    const stage = $('.journey-panels', journey);
    stage.addEventListener('touchstart', (e) => { start = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start[0];
      const dy = e.changedTouches[0].clientY - start[1];
      start = null;
      const next = current() + (dx < 0 ? 1 : -1);
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && next >= 0 && next < tabs.length) select(next);
    });
  }

  // 聲音探索：一次推薦一個
  const moods = $$('.mood');
  if (moods.length) {
    const links = $$('[data-mood]');
    const pick = (section, previous) => {
      const cards = $$('.pick', section);
      const pool = cards.filter((c) => c !== previous);
      const chosen = pool[Math.floor(Math.random() * pool.length)] || cards[0];
      cards.forEach((c) => { c.hidden = c !== chosen; });
      return chosen;
    };
    const open = (id, scroll) => {
      const section = moods.find((m) => m.id === id);
      if (!section) return;
      moods.forEach((m) => { m.hidden = m !== section; });
      links.forEach((a) => a.setAttribute('aria-current', String(a.dataset.mood === id)));
      pick(section);
      stamp('explore');
      if (scroll) section.scrollIntoView({ behavior, block: 'start' });
    };
    $('#moods').classList.add('moods-ready');
    moods.forEach((m) => {
      m.hidden = true;
      const again = $('.again', m);
      again.addEventListener('click', () => pick(m, $$('.pick', m).find((c) => !c.hidden)));
    });
    links.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); open(a.dataset.mood, true); }));
    const fromHash = () => location.hash.slice(1).split('--').pop();
    // 網址指向情境以外的位置（例如 #favorites）時，仍先顯示第一個情境
    open(moods.some((m) => m.id === fromHash()) ? fromHash() : moods[0].id);
    const anchor = document.getElementById(fromHash());
    if (anchor) anchor.scrollIntoView();
    addEventListener('hashchange', () => open(fromHash(), true));
  }

  // 聆聽人格測驗
  const form = $('#quiz');
  if (form) {
    const steps = $$('fieldset', form);
    const results = $$('.result');
    const back = $('#quiz-back');
    const progress = $('#quiz-progress');
    const answers = [];
    let step = 0;
    let timer;
    const show = () => {
      steps.forEach((f, i) => { f.hidden = i !== step; });
      back.disabled = step === 0;
      progress.value = step;
    };
    const finish = () => {
      const score = {};
      answers.forEach((type) => { score[type] = (score[type] || 0) + 1; });
      const top = Math.max(...Object.values(score));
      const winner = [...answers].reverse().find((type) => score[type] === top); // 同分看最後一次的選擇
      form.hidden = true;
      results.forEach((r) => { r.hidden = r.dataset.type !== winner; });
      stamp('explore');
      const section = results.find((r) => r.dataset.type === winner);
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
      section.scrollIntoView({ behavior, block: 'start' });
    };
    form.closest('.v4-quiz').classList.add('quiz-ready');
    show();
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('change', (e) => {
      answers[step] = e.target.value;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (step < steps.length - 1) { step++; show(); $('input', steps[step]).focus({ preventScroll: true }); } else finish();
      }, 260);
    });
    // 已選過的答案再點一次也要能往下走
    form.addEventListener('click', (e) => {
      if (e.target.matches('input') && answers[step] === e.target.value && e.detail) {
        e.target.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    back.addEventListener('click', () => { clearTimeout(timer); if (step) { step--; show(); } });
    $$('.restart').forEach((b) => b.addEventListener('click', () => {
      form.reset();
      answers.length = 0;
      step = 0;
      results.forEach((r) => { r.hidden = true; });
      $('#share').hidden = true;
      form.hidden = false;
      show();
      form.scrollIntoView({ behavior, block: 'start' });
    }));
    $$('.make-card').forEach((b) => b.addEventListener('click', () => shareCard(b.closest('.result'))));
  }

  async function shareCard(result) {
    const serif = '"NOW Serif","Noto Serif TC","Songti TC",serif';
    const picture = $('img', result);
    try {
      await Promise.all([document.fonts.load(`900 120px ${serif}`, result.dataset.name), picture.decode()]);
    } catch { /* 字型或圖片載不到就用系統預設 */ }
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const c = canvas.getContext('2d');
    c.fillStyle = '#080604';
    c.fillRect(0, 0, 1080, 1920);
    c.strokeStyle = '#dab56e';
    for (let r = 260; r <= 700; r += 62) {
      c.globalAlpha = 0.34 * (1 - (r - 260) / 520);
      c.beginPath();
      c.arc(540, 640, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.textAlign = 'center';
    const text = (value, y, size, color, weight = 600, family = serif) => {
      c.fillStyle = color;
      c.font = `${weight} ${size}px ${family}`;
      c.fillText(value, 540, y);
    };
    text('鬧鐘獎  NOW AWARDS', 150, 44, '#dab56e', 900);
    text('我的聆聽人格', 240, 34, '#c9bba0');
    if (picture.naturalWidth) {
      c.save();
      c.beginPath();
      c.arc(540, 640, 250, 0, Math.PI * 2);
      c.clip();
      c.drawImage(picture, 290, 390, 500, 500);
      c.restore();
    }
    text(result.dataset.name, 1080, 112, '#ecd3a1', 900);
    c.font = `400 40px ${serif}`;
    let line = '';
    let y = 1180;
    for (const ch of result.dataset.text) {
      if (c.measureText(line + ch).width > 840 && !'，。、！？」'.includes(ch)) {
        text(line, y, 40, '#f4eee2', 400);
        line = '';
        y += 68;
      }
      line += ch;
    }
    text(line, y, 40, '#f4eee2', 400);
    text('推薦收聽', 1450, 32, '#dab56e', 900);
    $$('.pick h3', result).forEach((h, i) => text(h.textContent, 1525 + i * 66, 40, '#f4eee2'));
    text('ws19135.github.io/alarm-awards-website', 1790, 30, '#c9bba0', 400, 'sans-serif');
    text('聲音探索小測驗，僅供娛樂，非心理測驗', 1850, 26, '#8d8069', 400, 'sans-serif');

    const url = canvas.toDataURL('image/png');
    $('#share-image').src = url;
    $('#share-download').href = url;
    $('#share').hidden = false;
    $('#share').scrollIntoView({ behavior, block: 'start' });
  }

  // 照片放大
  const zoomable = $$('[data-lightbox]');
  if (zoomable.length) {
    let box = $('#lightbox');
    if (!box) {
      box = document.createElement('dialog');
      box.id = 'lightbox';
      box.className = 'lightbox';
      box.innerHTML = '<img alt=""><p></p><button type="button">關閉</button>';
      document.body.append(box);
      box.addEventListener('click', (e) => { if (e.target !== box.querySelector('img')) box.close(); });
    }
    zoomable.forEach((a) => a.addEventListener('click', (e) => {
      if (!box.showModal) return;
      e.preventDefault();
      $('img', box).src = a.dataset.full || a.href;
      $('img', box).alt = a.dataset.lightbox;
      $('p', box).textContent = a.dataset.lightbox;
      box.showModal();
    }));
  }

  // 典禮照片與活動卡：捲到才浮現
  if (!calm && 'IntersectionObserver' in window) {
    const watch = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('seen');
      watch.unobserve(entry.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    $$('.photo-grid figure, .gather-card').forEach((el) => {
      if (el.getBoundingClientRect().top < innerHeight) return;
      el.classList.add('reveal');
      watch.observe(el);
    });
  }
})();

// 手機：往下讀時「問小鬧」先收起，停下來或往上捲再出現
(() => {
  const box = document.querySelector('.helper'), panel = document.querySelector('#helper-panel');
  if (!box) return;
  let last = scrollY, timer;
  const show = () => box.classList.remove('tucked');
  addEventListener('scroll', () => {
    const y = scrollY, d = y - last;
    if (Math.abs(d) < 4) return;
    last = y;
    clearTimeout(timer);
    if (d > 0 && panel.hidden && innerWidth <= 860) { box.classList.add('tucked'); timer = setTimeout(show, 900); } else show();
  }, { passive: true });
  box.addEventListener('focusin', show);
})();

// 年度頁：捲到哪一段，頁內導覽就亮哪一段
(() => {
  const rail = document.querySelector('.story-rail');
  if (!rail) return;
  const head = document.querySelector('header');
  const links = [...rail.querySelectorAll('a')];
  const parts = links.map((a) => document.querySelector(a.getAttribute('href')));
  let now = -1, queued = false;
  const paint = () => {
    queued = false;
    document.documentElement.style.setProperty('--head-h', `${head.offsetHeight}px`);
    const line = head.offsetHeight + rail.offsetHeight + innerHeight * 0.25;
    let k = -1;
    parts.forEach((p, i) => { if (p && p.getBoundingClientRect().top <= line) k = i; });
    if (k === now) return;
    now = k;
    links.forEach((a, i) => { if (i === k) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    if (k >= 0) { const ol = rail.querySelector('ol'); ol.scrollTo({ left: links[k].offsetLeft - ol.clientWidth / 2 + links[k].offsetWidth / 2 }); }
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  paint();
})();
