// 入圍展廳。節目內容已經寫在網頁裡，這支程式把它排成弧形展牆並處理互動。
// 上下捲動永遠交給網頁；只有左右滑、橫向滾輪與按鈕會轉動展牆。
(() => {
  const root = document.getElementById('nominees');
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const room = $('.nh-room'), stage = $('.nh-stage'), wall = $('.nh-wall'), dialog = $('.nh-dialog');
  const guide = $('.nh-nao'), face = guide.querySelector('img'), bubble = $('.nh-say');
  const award = $('.nh-award'), query = $('.nh-q'), mode = $('.nh-mode');
  const split = (v) => (v ? v.split('|') : []);

  const shows = [...wall.children].map((li) => ({
    li, button: li.firstElementChild, slug: li.dataset.slug, host: li.dataset.host, apple: li.dataset.apple,
    nom: split(li.dataset.nom), win: split(li.dataset.win),
    name: li.querySelector('.nh-name').textContent, img: li.querySelector('img'),
  }));
  // 每次造訪排列都不同，讓每個節目都有機會站在正中央
  for (let i = shows.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [shows[i], shows[j]] = [shows[j], shows[i]]; }
  const bySlug = Object.fromEntries(shows.map((s) => [s.slug, s]));
  const won = (s) => s.win.length > 0;
  const inAward = (s) => !award.value || s.nom.includes(award.value) || s.win.includes(award.value);

  const ROWS = 3, COLS = Math.ceil(shows.length / ROWS);
  shows.forEach((s, i) => { s.col = Math.floor(i / ROWS); s.row = i % ROWS; wall.append(s.li); });
  const tiles = shows.map((s) => ({ el: s.li, col: s.col, row: s.row }));
  for (let i = shows.length; i < COLS * ROWS; i++) {
    const el = make('li', { className: 'plaque' });
    el.setAttribute('aria-hidden', 'true');
    el.append('鬧鐘獎', make('small', { textContent: root.dataset.edition.replace('鬧鐘獎', '') }));
    wall.append(el);
    tiles.push({ el, col: Math.floor(i / ROWS), row: i % ROWS });
  }

  /* ---------- 展牆 ---------- */
  let G = {}, pos = 0, target = 0, vel = 0, raf = 0, last = 0, drag = null, seen = false;
  const listing = () => root.classList.contains('list');
  const wrap = (d) => ((d + COLS / 2) % COLS + COLS) % COLS - COLS / 2;
  function measure() {
    if (listing()) return;
    const w = room.clientWidth, h = room.clientHeight, small = w < 700;
    const P = small ? 800 : 1100, step = (small ? 17 : 15) * Math.PI / 180;
    const mh = Math.max(110, Math.min(small ? 150 : 190, h * 0.23));
    const top = small ? 74 : 94, bottom = h - mh * 1.12;
    const disp = Math.min((bottom - top) / 3.55, small ? w * 0.27 : 180);
    const k = 1.18 / step, cw = disp / (1 - 0.5 * k * disp / P), R = k * cw;
    const gap = (disp * 1.19) / (P / (P + 0.5 * R));
    G = { P, step, R, max: (small ? 48 : 64) * Math.PI / 180, per: small ? 125 : 210, near: small ? 1 : 3 };
    const set = (k2, v) => root.style.setProperty(k2, v);
    set('--p', `${P}px`); set('--cw', `${cw}px`); set('--oy', `${(top + bottom) / 2}px`); set('--mh', `${mh}px`);
    tiles.forEach((t) => { t.el.style.top = `${(t.row - 1) * gap - cw / 2}px`; });
    draw();
  }
  function draw() {
    if (listing()) return;
    tiles.forEach((t) => {
      const a = wrap(t.col - pos) * G.step, over = (Math.abs(a) - (G.max - 0.22)) / 0.22;
      const op = Math.max(0, Math.min(1, 1 - over));
      t.el.style.visibility = op ? 'visible' : 'hidden';
      t.el.style.opacity = op;
      t.el.style.transform = `translateZ(${G.R * 0.5}px) rotateY(${-a}rad) translateZ(${-G.R}px)`;
    });
  }
  function loop(t) {
    raf = 0;
    const dt = Math.min(48, t - (last || t)); last = t;
    let again = false;
    if (!drag) {
      if (Math.abs(vel) > 0.0004) { target += vel * dt; vel *= Math.pow(0.992, dt); if (Math.abs(vel) <= 0.0004) { target = Math.round(target); vel = 0; } }
      const d = target - pos;
      if (Math.abs(d) > 0.001) { pos += calm ? d : d * Math.min(1, dt * 0.009); draw(); again = true; walking(d); }
      else if (pos !== target) { pos = target; draw(); walking(0); }
      if (vel) again = true;
    }
    if (again) kick(); else last = 0;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const go = (col) => { vel = 0; target = pos + wrap(col - pos); kick(); };
  const turn = (n) => { vel = 0; target = Math.round(target) + n; kick(); };

  stage.addEventListener('pointerdown', (e) => {
    if (listing() || e.button > 0) return;
    const li = e.target.closest('li[data-slug]');
    drag = { x: e.clientX, y: e.clientY, start: pos, moved: 0, slug: li && li.dataset.slug, lx: e.clientX, lt: performance.now(), v: 0 };
    vel = 0;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    drag.moved = Math.max(drag.moved, Math.hypot(dx, e.clientY - drag.y));
    if (drag.moved < 8) return;
    stage.classList.add('dragging');
    const now = performance.now();
    drag.v = -(e.clientX - drag.lx) / G.per / Math.max(8, now - drag.lt);
    drag.lx = e.clientX; drag.lt = now;
    pos = target = drag.start - dx / G.per;
    draw(); walking(drag.v);
  });
  const release = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    stage.classList.remove('dragging');
    if (d.moved < 8) { if (d.slug && e.type === 'pointerup') open(d.slug); return; }
    vel = calm || performance.now() - d.lt > 90 ? 0 : Math.max(-0.012, Math.min(0.012, d.v));
    if (!vel) target = Math.round(pos);
    walking(0); kick();
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('wheel', (e) => {
    if (listing() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;   // 直向滾動留給網頁
    e.preventDefault();
    vel = 0; target += e.deltaX / 320; kick();
  }, { passive: false });
  shows.forEach((s) => {
    // 清單模式用一般點擊；展牆模式的滑鼠與觸控由 pointer 事件處理，這裡只接鍵盤
    s.button.addEventListener('click', (e) => { if (listing() || e.detail === 0) open(s.slug); });
    s.button.addEventListener('focus', () => { if (!listing() && s.button.matches(':focus-visible')) go(s.col); });
  });
  $('.nh-prev').onclick = () => turn(-2);
  $('.nh-next').onclick = () => turn(2);
  room.addEventListener('keydown', (e) => {
    if (listing() || /INPUT|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); turn(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); turn(1); }
  });

  /* ---------- 小鬧 ---------- */
  let sayTimer = 0, poseTimer = 0, moving = false;
  const nao = (name) => `${root.dataset.nao}nao-${name}.webp`;
  const pose = (name) => { face.src = nao(name); };
  function say(text, ms = 4200) {
    bubble.textContent = text; bubble.classList.remove('off');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => bubble.classList.add('off'), ms);
  }
  function walking(v) {
    if (calm) return;
    if (Math.abs(v) > 0.00001) {
      moving = true; clearTimeout(poseTimer);
      guide.classList.add('walk'); guide.classList.remove('bob');
      pose(v > 0 ? 'turn-4' : 'turn-2');
      poseTimer = setTimeout(stand, 260);
    } else if (moving) stand();
  }
  function stand(name = 'guide') {
    moving = false; clearTimeout(poseTimer);
    guide.classList.remove('walk'); guide.classList.toggle('bob', !calm);
    pose(name);
  }
  // 閒著的時候，小鬧會轉身看看展牆再轉回來（只在展廳出現在畫面上時）
  setInterval(() => {
    if (calm || !seen || moving || drag || dialog.open || listing() || document.hidden) return;
    ['turn-2', 'turn-3', 'turn-3', 'turn-4', 'turn-1', 'guide'].forEach((p, i) => setTimeout(() => { if (!moving) pose(p); }, i * 300));
  }, 9000);
  guide.onclick = () => {
    const pool = shows.filter(inAward);
    const s = pool[Math.floor(Math.random() * pool.length)];
    pose('forward'); say(`我幫你挑了《${s.name}》`, 2600); go(s.col);
    setTimeout(() => open(s.slug), calm ? 0 : 900);
  };

  /* ---------- 節目卡 ---------- */
  let current = null;
  const page = document.querySelector('link[rel=canonical]').href;
  const setHash = (hash) => history.replaceState(null, '', hash || location.pathname + location.search);
  const shareText = (s) => {
    const q = (list) => list.map((a) => `「${a}」`).join('');
    const rest = s.nom.filter((a) => !s.win.includes(a));
    const head = won(s)
      ? `《${s.name}》榮獲${root.dataset.edition}${q(s.win)}${rest.length ? `，並入圍${q(rest)}` : ''}。`
      : `《${s.name}》入圍${root.dataset.edition}${q(s.nom)}。`;
    return `${head}\n好聲音，值得被聽見。#鬧鐘獎\n${page}#nominee-${s.slug}`;
  };
  function fill(s) {
    current = s;
    const art = $('.nh-art');
    art.src = s.img.getAttribute('src'); art.alt = `${s.name}節目封面`; art.classList.toggle('w', won(s));
    dialog.querySelector('h3').textContent = s.name;
    $('.nh-host').textContent = s.host === s.name ? '' : s.host;
    const all = [...s.win, ...s.nom.filter((a) => !s.win.includes(a))];
    $('.nh-awards').replaceChildren(...all.map((a) => {
      const w = s.win.includes(a), li = make('li', { className: w ? 'w' : '' });
      li.append(make('span', { textContent: a }), make('em', { textContent: w ? '得獎' : '入圍' }));
      return li;
    }));
    const listen = $('.nh-listen');
    listen.hidden = !s.apple;
    if (s.apple) listen.href = `https://podcasts.apple.com/tw/podcast/id${s.apple}`;
    $('.nh-note').textContent = s.apple ? '' : '收聽連結整理中。';
    dialog.querySelector('textarea').hidden = true;
    $('.nh-copy').textContent = '複製分享文字';
    $('.nh-cheer').src = nao(won(s) ? 'celebrate' : 'thanks');
  }
  function open(slug) {
    const s = bySlug[slug];
    if (!s) return;
    fill(s);
    stand(won(s) ? 'celebrate' : 'thanks');
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    setHash(`#nominee-${slug}`);
  }
  function sibling(n) {
    const list = shows.filter((s) => inAward(s) && !s.li.hidden);
    const s = list[(list.indexOf(current) + n + list.length) % list.length] || current;
    open(s.slug);
    go(s.col);
  }
  $('.nh-back').onclick = () => sibling(-1);
  $('.nh-fwd').onclick = () => sibling(1);
  $('.nh-x').onclick = () => dialog.close();
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') sibling(-1); else if (e.key === 'ArrowRight') sibling(1); });
  dialog.addEventListener('close', () => { setHash(''); stand(); });
  $('.nh-copy').onclick = async () => {
    const text = shareText(current), box = dialog.querySelector('textarea');
    box.value = text;
    try { await navigator.clipboard.writeText(text); $('.nh-copy').textContent = '已複製 ✓'; }
    catch { box.hidden = false; box.select(); $('.nh-note').textContent = '請長按或框選下方文字複製。'; }
  };

  /* ---------- 篩選與清單 ---------- */
  let only = 'all';
  function filter() {
    const q = query.value.trim().toLocaleLowerCase();
    let shown = 0;
    shows.forEach((s) => {
      // 展牆用變暗表示不在這個獎項；清單直接收起。搜尋與得獎／入圍只作用在清單
      s.li.hidden = listing() && !((only === 'all' || (only === 'win') === won(s)) && (!q || `${s.name} ${s.host}`.toLocaleLowerCase().includes(q)));
      s.li.classList.toggle('dim', !inAward(s));
      s.button.tabIndex = !listing() && !inAward(s) ? -1 : 0;
      if (!s.li.hidden && inAward(s)) shown++;
    });
    $('.nh-empty').hidden = shown > 0;
  }
  award.onchange = () => {
    filter();
    if (listing()) return;
    if (!award.value) { stand(); say('全部節目都回來了。', 2000); return; }
    const hit = shows.filter(inAward);
    let best = 0, score = -1;   // 轉到能同時看見最多入圍者的角度
    for (let col = 0; col < COLS; col++) {
      const n = hit.filter((s) => Math.abs(wrap(s.col - col)) <= G.near).length;
      if (n > score) { score = n; best = col; }
    }
    go(best); stand('announce'); say(`「${award.value}」有 ${hit.length} 個節目，亮起來的就是！`);
  };
  query.oninput = filter;
  root.querySelectorAll('[data-nh]').forEach((b) => b.addEventListener('click', () => {
    only = b.dataset.nh;
    root.querySelectorAll('[data-nh]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    filter();
  }));
  mode.onclick = () => {
    const on = !listing();
    root.classList.toggle('list', on);
    mode.setAttribute('aria-pressed', String(on));
    mode.textContent = on ? '展廳' : '清單';
    if (on) tiles.forEach((t) => t.el.removeAttribute('style'));
    filter();
    measure();
    if (!on) root.scrollIntoView({ block: 'start' });
  };

  /* ---------- 啟動 ---------- */
  stand();
  measure();
  new ResizeObserver(measure).observe(room);
  // 快捲到展廳時才把封面與小鬧姿勢載齊
  new IntersectionObserver((entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    shows.forEach((s) => { s.img.loading = 'eager'; });
    ['turn-1', 'turn-2', 'turn-3', 'turn-4', 'celebrate', 'thanks', 'announce', 'forward'].forEach((p) => { new Image().src = nao(p); });
  }, { rootMargin: '800px' }).observe(room);
  let welcomed = false;
  new IntersectionObserver((entries) => {
    seen = entries[entries.length - 1].isIntersecting;
    if (!seen || welcomed || listing() || dialog.open) return;
    welcomed = true;
    if (!calm) { pos = -3; target = 0; draw(); kick(); }
    say('歡迎走進展廳！左右滑，點封面認識它。', 5500);
  }, { threshold: 0.45 }).observe(room);
  const fromHash = () => {
    const m = location.hash.match(/^#nominee-([a-z0-9-]+)$/);
    if (!m || !bySlug[m[1]]) return;
    welcomed = true;
    root.scrollIntoView({ block: 'start', behavior: 'instant' });
    go(bySlug[m[1]].col); open(m[1]);
  };
  addEventListener('hashchange', fromHash);
  fromHash();
})();
