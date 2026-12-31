/* Motion Lab：金色引導線、聲音星環、小鬧情境動作 */
'use strict';
const DATA = JSON.parse(document.getElementById('data').textContent);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const lowPower = (navigator.hardwareConcurrency || 8) <= 2 || Boolean(navigator.connection && navigator.connection.saveData);
const mobile = () => innerWidth <= 860;
const Lab = { plan: 'a', samples: [], length: 0, shown: 0, mouse: { x: -999, y: -999 }, renderB: null };

/* ---------- 路徑：依版面量出來，只走側邊與區塊之間的空白 ---------- */
function bez(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
}

function buildPath() {
  const W = document.documentElement.clientWidth;
  const top = (el) => el.getBoundingClientRect().top + scrollY;
  const nodes = $$('.node');
  const inner = $('#mission .inner').getBoundingClientRect();
  const margin = mobile() ? 22 : Math.max(44, inner.left / 2 - 6);
  const amp = mobile() ? 7 : Math.min(18, margin / 3);
  const xOf = (side) => (mobile() ? margin : side === 'left' ? margin : W - margin);
  const pts = []; // [x, y, 觸發用的 y]
  const add = (x, y, trigger) => pts.push([x, y, trigger === undefined ? y : trigger]);
  const curve = (a, b, c, d, n = 40) => { for (let i = 1; i <= n; i++) add(...bez(a, b, c, d, i / n)); };
  const down = (x, y0, y1) => {
    const n = Math.max(8, Math.round((y1 - y0) / 24));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      add(x + Math.sin(t * Math.PI * 2) * amp, y0 + (y1 - y0) * t);
    }
  };

  // 起點：主視覺下緣
  const kv = $('.kv');
  const startY = top(kv) + kv.offsetHeight * 0.72;
  add(xOf('right'), startY, 0);
  let cur = [xOf('right'), startY];

  nodes.forEach((node, i) => {
    const t = top(node), h = node.offsetHeight, x = xOf(node.dataset.side);
    const entry = [x, i === 0 ? startY + 40 : t + 26];
    if (i) curve(cur, [cur[0], cur[1] + 90], [entry[0], entry[1] - 90], entry);
    const exitY = t + h - 26;
    if (node.id === 'hall' && !mobile() && Lab.plan === 'a') {
      // 轉化為星環軌道：沿著封面的環繞路線走一圈（B 版改由 3D 金環接手）
      const r = stage.getBoundingClientRect();
      const rx = r.width / 2 - 81, ry = 118, cx = r.left + r.width / 2, cy = r.top + scrollY + r.height * 0.52 - 14;
      const early = cy - ry - 260, s0 = pts.length;
      down(x, entry[1], cy - ry);
      curve([x, cy - ry], [x, cy - ry * 0.4], [cx - rx, cy - 70], [cx - rx, cy]);
      for (let k = s0; k < pts.length; k++) pts[k][2] = Math.min(pts[k][2], early);
      const ringStart = pts.length;
      for (let k = 1; k <= 160; k++) {
        const a = Math.PI - (k / 160) * Math.PI * 2;
        add(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
      }
      for (let k = ringStart; k < pts.length; k++) pts[k][2] = early + ((k - ringStart) / 160) * (ry + 190);
      curve([cx - rx, cy], [cx - rx, cy + 90], [x, cy + ry * 0.7], [x, cy + ry + 40]);
      down(x, cy + ry + 40, exitY);
      cur = [x, exitY];
    } else if ((node.id === 'journey' || node.id === 'listen') && !mobile()) {
      // 轉化為時間軸：水平穿過節點；從同一側進入，避免斜切過文字
      const dots = node.id === 'journey'
        ? $$('.journey i').map((d) => d.getBoundingClientRect()).map((d) => [d.left + d.width / 2, d.top + d.height / 2])
        : $$('.five li').map((d) => d.getBoundingClientRect()).map((d) => [d.left + d.width / 2, d.top + 15]);
      const y = dots[0][1] + scrollY, right = x > W / 2, dir = right ? 1 : -1;
      const first = dots[0][0], last = dots[dots.length - 1][0];
      const from = right ? last + 100 : first - 100, to = right ? first - 100 : last + 100;
      down(x, entry[1], y - 90);
      curve([x, y - 90], [x, y - 25], [from + dir * 60, y], [from, y]);
      const s0 = pts.length;
      for (let k = 1; k <= 60; k++) add(from + (to - from) * (k / 60), y);
      for (let k = s0; k < pts.length; k++) pts[k][2] = y - 60 + ((k - s0) / 60) * 180;
      const out = xOf(right ? 'left' : 'right');
      curve([to, y], [to - dir * 50, y], [out, y + 20], [out, y + 100]);
      down(out, y + 100, exitY);
      cur = [out, exitY];
    } else if (node.id === 'next') {
      down(x, entry[1], t + h * 0.45);
      const f = $('.finale').getBoundingClientRect();
      const end = [f.left + f.width * (mobile() ? 0.04 : 0.12), f.top + scrollY + f.height / 2];
      curve([x, t + h * 0.45], [x, end[1]], [(x + end[0]) / 2, end[1]], end);
    } else {
      down(x, entry[1], exitY);
      cur = [x, exitY];
    }
  });

  // 等距取樣
  const step = lowPower ? 9 : 5;
  const out = [];
  let s = 0, trig = 0, carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0, t0] = pts[i - 1], [x1, y1, t1] = pts[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (!len) continue;
    const ang = Math.atan2(y1 - y0, x1 - x0);
    for (let d = carry; d < len; d += step) {
      const k = d / len;
      trig = Math.max(trig, t0 + (t1 - t0) * k);
      out.push({ x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, a: ang, s: s + d, t: trig });
    }
    carry = (carry - len) % step;
    if (carry < 0) carry += step;
    s += len;
  }
  Lab.samples = out;
  Lab.length = s;
}

/* 目前捲動位置對應到線的哪個長度（往回捲就收回） */
function progressLength() {
  const S = Lab.samples;
  if (!S.length) return 0;
  if (calm.matches) return Lab.length;
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
  if (atEnd) return Lab.length;
  const line = scrollY + innerHeight * 0.66;
  let lo = 0, hi = S.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (S[mid].t <= line) lo = mid; else hi = mid - 1;
  }
  return S[lo].s;
}

/* ---------- 金鈸（示意元件：完整原始雙鈸素材尚未提供） ---------- */
function cymbal(ctx, x, y, r, tilt, squash, glint) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(1, squash);
  ctx.beginPath(); ctx.arc(0, r * 0.09, r, 0, Math.PI * 2); ctx.fillStyle = '#4a3212'; ctx.fill();
  const g = ctx.createConicGradient(glint, 0, 0);
  ['#8a6228', '#f6e3ae', '#9a7030', '#5e4119', '#e9c987', '#fff1c6', '#8f6629', '#6b4a1c', '#d9b877', '#8a6228']
    .forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 0.6;
  for (let k = 3; k < r; k += 2.6) {
    ctx.beginPath(); ctx.arc(0, 0, k, 0, Math.PI * 2);
    ctx.strokeStyle = k % 5.2 < 2.6 ? 'rgba(255,240,200,.16)' : 'rgba(60,38,8,.2)';
    ctx.stroke();
  }
  const bell = ctx.createRadialGradient(-r * 0.09, -r * 0.1, 1, 0, 0, r * 0.28);
  bell.addColorStop(0, '#fff4d2'); bell.addColorStop(0.45, '#d4ad66'); bell.addColorStop(1, '#6e4c1d');
  ctx.beginPath(); ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2); ctx.fillStyle = bell; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r - 1, 0, Math.PI * 2); ctx.strokeStyle = '#fbe9bb'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
}

/* ---------- A 版：把 PDF 金屬線材質沿路徑鋪上去 ---------- */
const canvas = $('#thread');
const ctx = canvas.getContext('2d');
const tex = new Image();
tex.src = DATA.thread;

function size(c, dprMax) {
  const dpr = Math.min(devicePixelRatio || 1, lowPower ? 1 : dprMax);
  const w = document.documentElement.clientWidth, h = innerHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  }
  return { w, h, dpr };
}

function drawA() {
  const { w, h, dpr } = size(canvas, 2);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!tex.complete || !Lab.samples.length) return;
  const sc = scrollY, S = Lab.samples;
  const thick = mobile() ? 9 : 14;
  const vis = [];
  for (const p of S) {
    if (p.s > Lab.shown) break;
    if (p.y > sc - 60 && p.y < sc + h + 60) vis.push(p);
  }
  // 柔光與落影
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [width, color, dy] of [[thick * 3.2, 'rgba(218,181,110,.07)', 0], [thick * 0.9, 'rgba(0,0,0,.6)', 7]]) {
    ctx.beginPath(); ctx.lineWidth = width; ctx.strokeStyle = color;
    vis.forEach((p, i) => (i && p.s - vis[i - 1].s < 20 ? ctx.lineTo(p.x, p.y - sc + dy) : ctx.moveTo(p.x, p.y - sc + dy)));
    ctx.stroke();
  }
  const span = tex.width - 14;
  for (const p of vis) {
    let u = (p.s * 0.55) % (span * 2);
    if (u > span) u = span * 2 - u; // 來回取樣，接縫看不出來
    const c = Math.cos(p.a), s = Math.sin(p.a);
    ctx.setTransform(c * dpr, s * dpr, -s * dpr, c * dpr, p.x * dpr, (p.y - sc) * dpr);
    ctx.drawImage(tex, u, 0, 6, tex.height, -0.5, -thick / 2, (lowPower ? 9 : 5) + 1.6, thick);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 滑鼠高光：只打在線上
  if (!mobile() && Lab.mouse.x > -100) {
    ctx.globalCompositeOperation = 'source-atop';
    const g = ctx.createRadialGradient(Lab.mouse.x, Lab.mouse.y, 0, Lab.mouse.x, Lab.mouse.y, 170);
    g.addColorStop(0, 'rgba(255,246,216,.5)'); g.addColorStop(1, 'rgba(255,246,216,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  // 線頭的雙鈸
  const tip = vis[vis.length - 1];
  if (tip && Math.abs(tip.s - Lab.shown) < 40 && Lab.shown < Lab.length - 4) {
    const r = mobile() ? 13 : 27, roll = Lab.shown * 0.012;
    const gap = r * 0.3 + Math.abs(Math.sin(roll)) * r * 0.2;
    cymbal(ctx, tip.x + gap, tip.y - sc + r * 0.18, r * 0.82, 0.35, 0.55, -roll);
    cymbal(ctx, tip.x - gap * 0.5, tip.y - sc - r * 0.12, r, -0.25 + Math.sin(roll) * 0.12, 0.62, roll);
  }
}

/* 結尾：兩面金鈸合擊＋聲波 */
const finale = $('.finale');
function drawFinale(wave) {
  const c = finale.getContext('2d');
  c.clearRect(0, 0, 720, 360);
  const r = finale.getBoundingClientRect();
  const k = calm.matches ? 1 : Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight * 0.75)));
  const gap = 66 + (1 - k) * 170;
  for (let i = 0; i < 4; i++) {
    const rr = 90 + i * 46 + wave * 46;
    c.beginPath(); c.ellipse(360, 180, rr * 1.5, rr * 0.62, 0, 0, Math.PI * 2);
    c.strokeStyle = `rgba(218,181,110,${(0.34 - i * 0.07) * k})`; c.lineWidth = 2; c.stroke();
  }
  cymbal(c, 360 + gap, 190, 112, 0.28, 0.72, 2.2 + k);
  cymbal(c, 360 - gap, 170, 112, -0.28, 0.72, -0.6 - k);
}

/* ---------- 繪製排程：只有捲動、滑鼠或版面變動時才畫 ---------- */
let queued = false;
function paint() {
  if (queued) return;
  queued = true;
  requestAnimationFrame((now) => {
    queued = false;
    const goal = progressLength();
    Lab.shown = calm.matches ? goal : Lab.shown + (goal - Lab.shown) * 0.22;
    if (Math.abs(goal - Lab.shown) < 1.5) Lab.shown = goal;
    if (Lab.plan === 'b' && Lab.renderB) Lab.renderB(now); else drawA();
    drawFinale(0);
    $$('.journey li, .five li').forEach((li) => li.classList.toggle('lit', li.getBoundingClientRect().top < innerHeight * 0.66));
    if (Lab.shown !== goal) paint();
  });
}

function layout() { buildPath(); if (Lab.onLayout) Lab.onLayout(); paint(); }

/* ---------- 聲音星環 ---------- */
const stage = $('#stage'), list = $('#ring'), panel = $('#panel');
const Ring = {
  year: '2026', mode: 'shows', items: [], angle: 0, goal: 0, velocity: 0, selected: -1,
  auto: !calm.matches, hold: false, visible: false, last: 0, running: false, positions: [],
};

function creatorsOf(year) {
  const seen = new Map();
  for (const slug of DATA.order[year]) {
    for (const h of DATA.shows[slug].history) {
      if (String(h.year) === year && !seen.has(h.winner)) seen.set(h.winner, slug);
    }
  }
  return [...seen].map(([name, slug]) => ({ slug, label: name }));
}

function fillRing() {
  Ring.items = Ring.mode === 'shows'
    ? DATA.order[Ring.year].map((slug) => ({ slug, label: DATA.shows[slug].name }))
    : creatorsOf(Ring.year);
  list.textContent = '';
  Ring.items.forEach((item, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), cap = document.createElement('span');
    b.type = 'button';
    b.setAttribute('aria-label', `${item.label}，查看介紹`);
    const cover = DATA.shows[item.slug].cover;
    if (Ring.mode === 'creators' || !cover) {
      const m = document.createElement('div'); m.className = 'medal'; m.textContent = item.label.slice(0, 1); b.append(m);
    } else {
      const img = new Image(); img.src = cover; img.alt = ''; b.append(img);
    }
    cap.textContent = item.label;
    b.addEventListener('click', (e) => { if (!Ring.dragged || e.detail === 0) select(i); });
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) turnTo(i); });
    li.append(b, cap);
    list.append(li);
  });
  Ring.angle = Ring.goal = 0; Ring.velocity = 0; Ring.selected = -1; panel.hidden = true;
  $('#core-year').textContent = Ring.year;
  $('.core span:last-child').textContent = `第${Ring.year === '2026' ? '二' : '一'}屆 · 得獎`;
  if (Lab.onRing) Lab.onRing();
  place();
}

const stepAngle = () => (Math.PI * 2) / Math.max(1, Ring.items.length);
const frontIndex = () => ((Math.round(-Ring.angle / stepAngle()) % Ring.items.length) + Ring.items.length) % Ring.items.length;

function place() {
  if (Lab.plan === 'b' && Lab.placeB) { Lab.placeB(); return; }
  const w = stage.clientWidth, item = mobile() ? 104 : 150;
  const rx = Math.max(60, w / 2 - item / 2 - 6), ry = mobile() ? 62 : 118;
  const front = frontIndex();
  [...list.children].forEach((li, i) => {
    const t = Ring.angle + i * stepAngle();
    const z = Math.cos(t), depth = (z + 1) / 2;
    const scale = 0.42 + 0.58 * depth * depth + (i === Ring.selected ? 0.16 : 0);
    li.style.transform = `translate3d(${Math.sin(t) * rx}px, ${z * ry - 14}px, 0) scale(${scale})`;
    li.style.zIndex = Math.round(depth * 100) + (i === front ? 2 : 0);
    li.style.opacity = (0.22 + 0.78 * depth) * (Ring.selected >= 0 && i !== Ring.selected ? 0.6 : 1);
    li.classList.toggle('front', i === front);
  });
}

function spin() {
  if (Ring.running) return;
  Ring.running = true;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - (Ring.last || now)) / 1000);
    Ring.last = now;
    let moving = false;
    if (Ring.drag) moving = true;
    else if (Math.abs(Ring.velocity) > 0.15) {
      Ring.angle += Ring.velocity * dt; Ring.velocity *= Math.pow(0.04, dt);
      Ring.goal = Math.round(Ring.angle / stepAngle()) * stepAngle(); moving = true;
    } else if (Ring.auto && !Ring.hold && Ring.selected < 0 && !calm.matches) {
      Ring.angle += 0.12 * dt; Ring.goal = Ring.angle; moving = true;
    } else if (Math.abs(Ring.goal - Ring.angle) > 0.002) {
      Ring.angle += (Ring.goal - Ring.angle) * (calm.matches ? 1 : Math.min(1, dt * 7)); moving = true;
    }
    place();
    if (Lab.plan === 'b' && !calm.matches) moving = moving || Ring.auto; // 中央金鈸持續自轉
    if (moving && Ring.visible) requestAnimationFrame(frame);
    else { Ring.running = false; Ring.last = 0; }
  };
  requestAnimationFrame(frame);
}

function turnTo(i) {
  const want = -i * stepAngle();
  Ring.goal = want + Math.round((Ring.angle - want) / (Math.PI * 2)) * Math.PI * 2;
  Ring.velocity = 0;
  if (calm.matches) { Ring.angle = Ring.goal; place(); }
  spin();
}

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

function select(i) {
  const item = Ring.items[i], show = DATA.shows[item.slug];
  Ring.selected = i;
  turnTo(i);
  panel.textContent = '';
  const close = el('button', '✕', 'close'); close.type = 'button'; close.setAttribute('aria-label', '關閉介紹');
  close.onclick = closePanel;
  panel.append(close);
  if (show.cover) { const img = el('img', '', 'pc'); img.src = show.cover; img.alt = `${show.name}節目封面`; panel.append(img); }
  const inYear = show.history.filter((h) => String(h.year) === Ring.year);
  panel.append(el('span', `${Ring.year} 得獎者 Winner`, 'tag'), el('h3', show.name), el('p', [...new Set(inYear.map((h) => h.winner))].join('、')));
  const awards = el('ul');
  inYear.forEach((h) => awards.append(el('li', h.award)));
  panel.append(awards);
  if (show.intro) panel.append(el('p', show.intro), el('small', '簡介依節目 RSS 自述整理，待主辦確認'));
  const others = show.history.filter((h) => String(h.year) !== Ring.year);
  if (others.length) panel.append(el('p', `歷屆紀錄：${others.map((h) => `${h.year} ${h.award}`).join('、')}`));
  if (show.related.length) {
    const ul = el('ul');
    show.related.forEach((r) => { const a = el('a', r.title); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; const li = el('li'); li.append(a); ul.append(li); });
    panel.append(el('p', '相關報導'), ul);
  }
  const cta = el('div', '', 'cta');
  [['收聽節目', show.listen], ['節目頁面', show.page]].forEach(([t, u]) => { const a = el('a', t); a.href = u; a.target = '_blank'; a.rel = 'noopener'; cta.append(a); });
  panel.append(cta);
  panel.hidden = false;
  Lab.opener = list.children[i].querySelector('button');
  layout();
}

function closePanel() {
  panel.hidden = true;
  Ring.selected = -1;
  if (Lab.opener) Lab.opener.focus({ preventScroll: true });
  layout(); place(); spin();
}

const nudge = (d) => {
  const n = Ring.items.length, i = (frontIndex() + d + n) % n;
  if (!panel.hidden) select(i); else turnTo(i);
};
$('#ring-prev').onclick = () => nudge(-1);
$('#ring-next').onclick = () => nudge(1);
function setAuto(on) {
  Ring.auto = on;
  const b = $('#auto');
  b.setAttribute('aria-pressed', String(on));
  b.textContent = on ? '暫停轉動' : '開始轉動';
  spin();
}
$('#auto').onclick = () => setAuto(!Ring.auto);
// 使用者一開始操作就交出控制權：停止自動轉動，想看再按「開始轉動」
['ring-prev', 'ring-next'].forEach((id) => document.getElementById(id).addEventListener('click', () => setAuto(false)));
stage.addEventListener('pointerdown', () => setAuto(false));
stage.addEventListener('keydown', () => setAuto(false));
if (calm.matches) setAuto(false);
stage.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-1); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); nudge(1); }
  else if (e.key === 'Enter' && e.target === stage) { e.preventDefault(); select(frontIndex()); }
  else if (e.key === 'Escape') closePanel();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) closePanel(); });

// 拖曳與左右滑動；touch-action: pan-y 保留整頁的上下捲動
stage.addEventListener('pointerdown', (e) => {
  Ring.drag = { x: e.clientX, angle: Ring.angle, t: performance.now(), px: e.clientX };
  Ring.dragged = false; Ring.velocity = 0; spin();
});
addEventListener('pointermove', (e) => {
  if (!Ring.drag) return;
  const dx = e.clientX - Ring.drag.x;
  if (Math.abs(dx) > 6) Ring.dragged = true;
  const now = performance.now();
  Ring.velocity = ((e.clientX - Ring.drag.px) * 0.007) / Math.max(0.016, (now - Ring.drag.t) / 1000);
  Ring.drag.px = e.clientX; Ring.drag.t = now;
  Ring.angle = Ring.drag.angle + dx * 0.007; Ring.goal = Ring.angle;
});
const release = () => {
  if (!Ring.drag) return;
  if (performance.now() - Ring.drag.t > 90) Ring.velocity = 0;
  Ring.drag = null;
  Ring.velocity = Math.max(-6, Math.min(6, Ring.velocity));
  Ring.goal = Math.round(Ring.angle / stepAngle()) * stepAngle();
  spin();
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
['pointerenter', 'focusin'].forEach((t) => stage.addEventListener(t, (e) => { if (e.pointerType !== 'touch') Ring.hold = true; }));
['pointerleave', 'focusout'].forEach((t) => stage.addEventListener(t, () => { Ring.hold = false; spin(); }));
new IntersectionObserver(([e]) => { Ring.visible = e.isIntersecting; if (Ring.visible) spin(); }).observe(stage);

$$('.ring-tools [data-year]').forEach((b) => { b.onclick = () => {
  Ring.year = b.dataset.year;
  $$('.ring-tools [data-year]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  fillRing(); spin();
}; });
function setMode(mode) {
  Ring.mode = mode;
  $$('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.mode === mode)));
  $('#demo-note').hidden = mode !== 'creators';
  fillRing(); spin();
}
$$('[data-mode]').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });

/* ---------- A / B 切換 ---------- */
function setPlan(plan) {
  if (plan === 'b' && !(Lab.initB && Lab.initB())) {
    $('#plan-note').textContent = '這台裝置無法使用 WebGL，已自動維持 A 版';
    plan = 'a';
  } else {
    $('#plan-note').textContent = plan === 'b' ? 'WebGL 立體金屬線＋3D 金鈸與軌道（角色仍為平面素材）' : 'PDF 金屬材質＋2.5D 星環，不需 WebGL';
  }
  if (!panel.hidden) closePanel();
  Lab.plan = plan;
  document.body.dataset.plan = plan;
  $$('.bar [data-plan]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.plan === plan)));
  const creators = $('[data-mode=creators]');
  creators.disabled = plan === 'a';
  creators.title = plan === 'a' ? '創作者照片到齊後開放' : '技術示意';
  $('#demo-note').hidden = plan !== 'b' || Ring.mode !== 'creators';
  $('#demo-note').textContent = 'B 版「創作者」是技術示意：用名字首字代替照片，尚未取得任何創作者肖像授權。';
  if (plan === 'a' && Ring.mode === 'creators') setMode('shows');
  layout(); place(); spin();
}
$$('.bar [data-plan]').forEach((b) => { b.onclick = () => setPlan(b.dataset.plan); });

/* ---------- 其他小互動 ---------- */
$$('.chip').forEach((b) => { b.onclick = () => {
  $$('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  const mood = DATA.moods.find((m) => m.id === b.dataset.mood);
  const fits = DATA.order['2026'].filter((s) => DATA.shows[s].topics.some((t) => mood.topics.includes(t)));
  const pool = fits.length ? fits : DATA.order['2026'];
  Lab.turn = (Lab.turn || 0) + 1;
  const show = DATA.shows[pool[Lab.turn % pool.length]];
  const box = $('#pick'); box.textContent = '';
  if (show.cover) { const img = el('img'); img.src = show.cover; img.alt = ''; box.append(img); }
  const text = el('div'), a = el('a', '收聽節目'); a.href = show.listen; a.target = '_blank'; a.rel = 'noopener';
  text.append(el('h3', show.name), el('p', show.intro), a);
  box.append(text);
  const pose = $('#discovery .nao img'); pose.src = DATA.poses.celebrate;
}; });

$('#q').oninput = (e) => {
  const q = e.target.value.trim().toLowerCase();
  $$('#all-winners tbody tr').forEach((tr) => { tr.hidden = q && !tr.textContent.toLowerCase().includes(q); });
};
$('a[href="#all-winners"]').onclick = () => { $('#all-winners').open = true; setTimeout(layout, 50); };
$('#all-winners').addEventListener('toggle', () => setTimeout(layout, 30));

let turnStep = 0;
$('#turn').onclick = () => {
  turnStep = (turnStep + 1) % 4;
  const img = $('#turn img');
  img.src = DATA.poses[`turn-${turnStep + 1}`];
  img.alt = `小鬧${['正面', '側面', '背面', '側面'][turnStep]}`;
};
$('#strike').onclick = () => {
  if (!calm.matches) {
    $('.kv').animate([{ filter: 'brightness(1.7)', transform: 'scale(1.012)' }, { filter: 'none', transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });
  }
  const from = scrollY, to = $('#mission').offsetTop - 80;
  if (calm.matches) { scrollTo(0, to); return; }
  const t0 = performance.now();
  const go = (now) => {
    const k = Math.min(1, (now - t0) / 900);
    scrollTo(0, from + (to - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
};

new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in-view', e.isIntersecting)), { rootMargin: '0px 0px -25% 0px' })
  .observe($('#opening'));
const seen = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in-view', e.isIntersecting)), { rootMargin: '-10% 0px -22% 0px' });
$$('.node').forEach((n) => seen.observe(n));

addEventListener('scroll', paint, { passive: true });
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  Lab.mouse = { x: e.clientX, y: e.clientY };
  paint();
}, { passive: true });
let lastWidth = innerWidth, resizeTimer;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (innerWidth !== lastWidth) { lastWidth = innerWidth; place(); } layout(); }, 120);
});
new ResizeObserver(() => { clearTimeout(Lab.ro); Lab.ro = setTimeout(layout, 80); }).observe($('main'));
tex.onload = paint;
document.fonts && document.fonts.ready.then(layout);

