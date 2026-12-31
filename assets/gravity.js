/* 首頁「聲音引力」：開場敲鈸、立體金色引導線、聲音星環、小鬧情境角色。
   內容都已寫在網頁裡；這支程式沒載入時，主視覺、文字與得獎名單完全照常。 */
(() => {
  'use strict';
  const home = document.querySelector('.v4-opening');
  const data = document.getElementById('na-data');
  if (!home || !data) return;
  const main = home.parentElement;
  const root = document.documentElement;
  const $ = (s, r = main) => r.querySelector(s);
  const $$ = (s, r = main) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lowPower = (navigator.hardwareConcurrency || 8) <= 2 || Boolean(navigator.connection && navigator.connection.saveData);
  const mobile = () => innerWidth <= 860;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (k) => 1 - Math.pow(1 - clamp(k), 3);
  const backOut = (k) => { const x = clamp(k) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; };

  /* ---------- 生命週期：離開首頁時把監聽與樣式收乾淨 ---------- */
  const ac = new AbortController();
  const observers = [];
  let dead = false;
  const on = (t, type, fn, opt = {}) => t.addEventListener(type, fn, { ...opt, signal: ac.signal });
  const teardown = () => {
    if (dead) return;
    dead = true;
    ac.abort();
    observers.forEach((o) => o.disconnect());
    root.classList.remove('na-gravity', 'na-intro');
  };
  const alive = () => { if (!dead && !home.isConnected) teardown(); return !dead; };
  on(window, 'hashchange', () => setTimeout(alive));
  clearTimeout(window.naIntroGuard);
  root.classList.add('na-gravity');

  const asset = (name) => {
    const el = data.querySelector(`[data-img="${name}"]`);
    const img = new Image();
    img.src = el.getAttribute('src');
    return img;
  };
  const make = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  const G = { samples: [], length: 0, shown: 0, gate: false, mouse: { x: -999, y: -999 } };

  /* =====================================================================
     一、開場：三個字先留白 → 小鬧走到右下 → 敲鈸 → 漣漪、震動、字浮現
     ===================================================================== */
  const kv = $('.v4-kv');
  const art = $('.v4-kv>img:not(.kv-plate)');
  const plate = $('.kv-plate');
  const fx = make('canvas', 'kv-fx');
  fx.setAttribute('aria-hidden', 'true');
  kv.append(fx);
  const fctx = fx.getContext('2d');
  const face = asset('cymbal');
  const walkImg = asset('nao-forward');
  const hitImg = asset('nao-turn-1');
  const glyphs = asset('chars'); // 三個字的透明圖層，左上角對應主視覺 (716, 232)
  const IW = 1600, IH = 900;
  const CHARS = [[726, 244, 148, 120], [726, 368, 148, 122], [726, 494, 148, 126]]; // 鬧、鐘、獎（主視覺座標）
  const T = { walk: [250, 1550], wind: [1550, 1950], hit: 1950, chars: [1990, 2260, 2530], end: 3300 };
  const intro = { start: 0, on: !calm, strikeAt: 0, seen: true };

  // 主視覺以 object-fit: cover 顯示，這裡換算圖上座標 → 畫面座標
  function cover() {
    const W = kv.clientWidth, H = art.clientHeight;
    const s = Math.max(W / IW, H / IH);
    return { W, H, s, ox: (W - IW * s) * 0.5, oy: (H - IH * s) * 0.45 };
  }
  function actor(c) {
    const h = c.H * (mobile() ? 0.44 : 0.47), w = h * (432 / 360);
    return { h, w, x: c.W * (mobile() ? 0.82 : 0.82), y: c.H - 3, r: h * 0.25 };
  }

  function handCymbal(x, y, r, turn, open) {
    if (!face.complete) return;
    fctx.save();
    fctx.translate(x, y);
    fctx.rotate(turn);
    fctx.scale(open, 1);
    fctx.fillStyle = '#4c300c';
    fctx.beginPath(); fctx.ellipse(r * 0.12, 0, r, r, 0, 0, Math.PI * 2); fctx.fill();
    fctx.drawImage(face, -r, -r, r * 2, r * 2);
    fctx.strokeStyle = '#f6dd96'; fctx.lineWidth = 1.2;
    fctx.beginPath(); fctx.arc(0, 0, r - 0.6, 0, Math.PI * 2); fctx.stroke();
    const bell = fctx.createRadialGradient(-r * 0.08, -r * 0.1, 0, 0, 0, r * 0.25);
    bell.addColorStop(0, '#fff3c6'); bell.addColorStop(0.55, '#c8993f'); bell.addColorStop(1, 'rgba(90,58,12,.2)');
    fctx.fillStyle = bell;
    fctx.beginPath(); fctx.arc(0, 0, r * 0.22, 0, Math.PI * 2); fctx.fill();
    fctx.restore();
  }

  function sprite(img, x, y, w, h, rot, sy) {
    if (!img.complete || !img.naturalWidth) return;
    fctx.save();
    fctx.translate(x, y);
    fctx.rotate(rot);
    fctx.scale(1 / Math.sqrt(sy), sy);
    const ww = img.naturalHeight ? h * (img.naturalWidth / img.naturalHeight) : w;
    fctx.drawImage(img, -ww / 2, -h, ww, h);
    fctx.restore();
  }

  /* 敲擊後的漣漪：先扭曲主視覺，再描金色波紋 */
  function ripples(c, px, py, since, bg) {
    const reach = c.W * 0.82;
    for (let i = 0; i < 4; i++) {
      const k = (since - i * 190) / 1250;
      if (k <= 0 || k >= 1) continue;
      const rad = 14 + ease(k) * reach, band = 16 + k * 30, a = 1 - k;
      if (i < 2 && bg && bg.complete && bg.naturalWidth) {
        const z = 1 + 0.045 * a;
        fctx.save();
        fctx.beginPath();
        fctx.arc(px, py, rad + band / 2, 0, Math.PI * 2);
        fctx.arc(px, py, Math.max(0, rad - band / 2), 0, Math.PI * 2, true);
        fctx.clip();
        fctx.translate(px, py); fctx.scale(z, z); fctx.translate(-px, -py);
        fctx.drawImage(bg, c.ox, c.oy, IW * c.s, IH * c.s);
        fctx.restore();
      }
      fctx.save();
      fctx.beginPath(); fctx.arc(px, py, rad, 0, Math.PI * 2);
      fctx.strokeStyle = `rgba(255,214,120,${a * 0.2})`; fctx.lineWidth = 4 + a * 14; fctx.stroke();
      fctx.strokeStyle = `rgba(255,236,180,${a * 0.85})`; fctx.lineWidth = 1 + a * 3; fctx.stroke();
      fctx.restore();
    }
  }

  function chars(c, t) {
    if (!glyphs.complete || !glyphs.naturalWidth) return;
    CHARS.forEach(([x, y, w, h], i) => {
      const k = (t - T.chars[i]) / 420;
      if (k <= 0) return;
      const grow = 1 + (1 - backOut(k)) * 0.45;
      const shake = k < 1.4 ? Math.sin(t * 0.085) * 4 * (1.4 - k) : 0;
      const dw = w * c.s * grow, dh = h * c.s * grow;
      const cx = c.ox + (x + w / 2) * c.s + shake, cy = c.oy + (y + h / 2) * c.s;
      fctx.save();
      fctx.globalAlpha = clamp(k * 2.4);
      fctx.drawImage(glyphs, x - 716, y - 232, w, h, cx - dw / 2, cy - dh / 2, dw, dh);
      if (k < 1) {
        fctx.globalCompositeOperation = 'lighter';
        fctx.globalAlpha = (1 - k) * 0.7;
        fctx.drawImage(glyphs, x - 716, y - 232, w, h, cx - dw / 2, cy - dh / 2, dw, dh);
      }
      fctx.restore();
    });
  }

  function drawKv(now) {
    const c = cover(), dpr = Math.min(devicePixelRatio || 1, lowPower ? 1 : 1.5);
    if (fx.width !== Math.round(c.W * dpr) || fx.height !== Math.round(c.H * dpr)) {
      fx.width = Math.round(c.W * dpr); fx.height = Math.round(c.H * dpr);
      fx.style.width = `${c.W}px`; fx.style.height = `${c.H}px`;
    }
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.clearRect(0, 0, c.W, c.H);
    const a = actor(c);
    const playing = intro.on;
    const t = playing ? now - intro.start : T.end + 1;
    const again = intro.strikeAt ? now - intro.strikeAt : 9999; // 再敲一次：350ms 蓄力後合擊

    let x = a.x, y = a.y, rot = 0, sy = 1, img = hitImg, hands = true;
    const REST = -112, BACK = -168, HIT = 4;           // 手鈸相對左手的角度（度）
    let ang = REST, open = 0.74;
    const swing = (ms) => {                             // 0~400ms：往後拉，最後 90ms 快速敲下
      if (ms < 310) return REST + (BACK - REST) * ease(ms / 310);
      return BACK + (HIT - BACK) * clamp((ms - 310) / 90);
    };

    if (playing && t < T.walk[1]) {                       // 走進來
      const k = clamp((t - T.walk[0]) / (T.walk[1] - T.walk[0]));
      const step = k * Math.PI * 6, hop = Math.abs(Math.sin(step));
      x = c.W + a.w * 0.7 + (a.x - c.W - a.w * 0.7) * (k * (2 - k) * 0.6 + k * 0.4);
      y = a.y - hop * a.h * 0.085;
      rot = Math.sin(step) * 0.075;
      sy = 0.965 + hop * 0.045;
      img = walkImg; hands = false;
    } else if (playing && t < T.hit) {                    // 蓄力、敲下
      const k = ease((t - T.wind[0]) / 310);
      rot = 0.12 * k; sy = 1 - 0.06 * k;
      ang = swing(t - T.wind[0]);
    } else {
      const since = playing ? t - T.hit : (again >= 400 ? again - 400 : 9999);
      if (again < 400) { const k = ease(again / 310); rot = 0.1 * k; sy = 1 - 0.05 * k; ang = swing(again); }
      else if (since < 700) {                              // 敲擊後的反彈
        const k = since / 700;
        rot = -0.13 * (1 - k) * Math.cos(k * 7); sy = 1 + 0.08 * (1 - k) * Math.cos(k * 11);
        ang = HIT + (REST - HIT) * ease((since - 160) / 540);
        open = 0.46 + 0.28 * ease((since - 160) / 540);
      }
    }

    const ww = a.h * (432 / 360);
    const hand = [x - ww / 2 + ww * 0.075, y - a.h * 0.65];
    const rad = (ang * Math.PI) / 180;
    const disc = [hand[0] + Math.cos(rad) * a.r * 0.86, hand[1] + Math.sin(rad) * a.r * 0.86];
    // 敲擊點：手鈸碰到身體鈸面的位置
    const px = hand[0] + a.r * 1.25, py = hand[1] + a.r * 0.1;
    const sinceIntro = playing ? t - T.hit : -1;
    const sinceAgain = again >= 400 && again < 2650 ? again - 400 : -1;
    if (sinceIntro >= 0) ripples(c, px, py, sinceIntro, plate);
    if (sinceAgain >= 0) ripples(c, px, py, sinceAgain, art);
    if (playing) chars(c, t);

    const front = ang > -55;
    if (hands && !front) handCymbal(disc[0], disc[1], a.r, (rad + Math.PI / 2) * 0.45, open);
    sprite(img, x, y, a.w, a.h, rot, sy);
    if (hands && front) handCymbal(disc[0], disc[1], a.r, 0.12, 0.5);
    const flash = playing ? sinceIntro : sinceAgain;
    if (flash >= 0 && flash < 420) {
      const k = 1 - flash / 420;
      const g = fctx.createRadialGradient(px, py, 0, px, py, a.r * 4);
      g.addColorStop(0, `rgba(255,248,214,${k * 0.75})`); g.addColorStop(1, 'rgba(255,220,130,0)');
      fctx.save(); fctx.globalCompositeOperation = 'lighter'; fctx.fillStyle = g;
      fctx.fillRect(px - a.r * 4, py - a.r * 4, a.r * 8, a.r * 8); fctx.restore();
    }
    intro.hot = { x, y, w: a.w, h: a.h };
  }

  function shake(power = 1) {
    if (calm || !kv.animate) return;
    const f = [0, -9, 8, -6, 5, -3, 2, -1, 0].map((v, i) => ({ transform: `translate(${v * power}px, ${(i % 2 ? 1 : -1) * Math.abs(v) * 0.35 * power}px) scale(${1 + Math.abs(v) * 0.0015})` }));
    kv.animate(f, { duration: 560, easing: 'linear' });
  }

  function finishIntro() {
    if (!intro.on) return;
    intro.on = false;
    root.classList.remove('na-intro');
    G.gate = true;
    paint();
  }

  let kvLoop = false, kvSeen = true;
  function animateKv() {
    if (kvLoop) return;
    kvLoop = true;
    const frame = (now) => {
      if (!alive()) return;
      const busy = intro.on || (intro.strikeAt && now - intro.strikeAt < 2700);
      drawKv(now);
      if (intro.on) {
        const t = now - intro.start;
        if (!intro.boomed && t >= T.hit) { intro.boomed = true; shake(1); G.gate = true; paint(); }
        if (t >= T.end) finishIntro();
      }
      if (busy && (kvSeen || intro.on)) requestAnimationFrame(frame);
      else kvLoop = false;
    };
    requestAnimationFrame(frame);
  }

  function startIntro() {
    intro.boomed = false;
    intro.strikeAt = 0;
    if (calm) { intro.on = false; root.classList.remove('na-intro'); G.gate = true; }
    else { intro.on = true; intro.start = performance.now(); root.classList.add('na-intro'); G.gate = false; G.shown = 0; showThread(false); }
    animateKv(); paint();
  }

  function strikeAgain() {
    if (intro.on) return;
    intro.strikeAt = performance.now();
    animateKv();
    setTimeout(() => alive() && shake(0.8), calm ? 0 : 400);
  }
  const strikeBtn = $('#kv-strike');
  on(strikeBtn, 'click', strikeAgain);
  const replay = make('button', 'kv-replay', '重看開場');
  replay.type = 'button';
  on(replay, 'click', startIntro);
  kv.append(replay);
  on(kv, 'click', (e) => {
    if (e.target.closest('button,a,.kv-guide') || !intro.hot) return;
    const r = fx.getBoundingClientRect(), h = intro.hot;
    const dx = e.clientX - r.left - h.x, dy = e.clientY - r.top - h.y;
    if (Math.abs(dx) < h.w * 0.7 && dy < 0 && dy > -h.h) strikeBtn.click();
  });
  observers.push(new IntersectionObserver(([e]) => { kvSeen = e.isIntersecting; if (kvSeen) animateKv(); }));
  observers[0].observe(kv);
  [face, walkImg, hitImg, art].forEach((img) => img.addEventListener('load', () => animateKv()));

  /* =====================================================================
     二、金色引導線：從主視覺的金鈸邊緣長出來
     ===================================================================== */
  const NODES = [
    ['.v4-opening', 'right'], ['.v4-mission', 'left', 'guide'], ['.v4-journey', 'right', 'forward'],
    ['.v4-hall', 'left', 'celebrate'], ['.v4-discovery', 'right'], ['.v4-ceremony', 'left', 'celebrate'],
    ['.v4-community', 'right', 'guide'], ['.v4-listen', 'left', 'think'], ['.v4-media', 'right', 'announce'],
    ['.v4-partners', 'left', 'thanks'], ['.next', 'right', 'forward'],
  ].filter(([s]) => $(s));

  NODES.forEach(([sel, side, pose]) => {
    const node = $(sel);
    node.classList.add('na-node');
    if (!pose) return;
    const d = make('div', `na-nao ${side}`);
    d.setAttribute('aria-hidden', 'true');
    d.dataset.pose = pose;
    node.append(d);
  });
  const dress = new IntersectionObserver((es) => es.forEach((e) => {
    const d = e.isIntersecting && e.target.querySelector(':scope>.na-nao');
    if (d && !d.firstChild) d.append(asset(`nao-${d.dataset.pose}`));
    if (d) dress.unobserve(e.target);
  }), { rootMargin: '300px' });
  $$('.na-node').forEach((n) => dress.observe(n));
  observers.push(dress);

  const bez = (p0, p1, p2, p3, t) => {
    const u = 1 - t;
    return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
  };

  function buildPath() {
    const W = root.clientWidth;
    const top = (el) => el.getBoundingClientRect().top + scrollY;
    const wrap = $('.v4-mission .wrap').getBoundingClientRect();
    const margin = mobile() ? 20 : Math.max(30, wrap.left / 2);
    const amp = mobile() ? 5 : Math.min(14, margin / 5);
    const xOf = (side) => (mobile() || side === 'left' ? margin : W - margin);
    const pts = [];
    const add = (x, y, trig) => pts.push([x, y, trig === undefined ? y : trig]);
    const curve = (a, b, c, d, n = 44) => { for (let i = 1; i <= n; i++) add(...bez(a, b, c, d, i / n)); };
    const down = (x, y0, y1) => {
      const n = Math.max(8, Math.round((y1 - y0) / 24));
      for (let i = 1; i <= n; i++) { const t = i / n; add(x + Math.sin(t * Math.PI * 2) * amp, y0 + (y1 - y0) * t); }
    };

    // 起點＝主視覺上的金鈸：桌面接右側大鈸的鈸帽中心，手機接左下那面的下緣
    const c = cover(), k = art.getBoundingClientRect();
    const on2 = (ix, iy) => [k.left + c.ox + ix * c.s, k.top + scrollY + c.oy + iy * c.s];
    const startY = k.top + scrollY;
    const s0 = mobile() ? on2(392, 560) : on2(1372, 389);
    const opening = $('.v4-opening');
    const x0 = xOf(mobile() ? 'left' : 'right');
    const enter = top(kv) + kv.offsetHeight + 46;
    add(s0[0], s0[1], startY);
    if (mobile()) curve(s0, [s0[0] - 14, s0[1] + 62], [x0, enter - 100], [x0, enter]);
    else curve(s0, [s0[0] + (x0 - s0[0]) * 0.9, s0[1] - 4], [x0, s0[1] + 120], [x0, enter], 70);
    let cur = [x0, enter];
    for (let i = 0; i < pts.length; i++) pts[i][2] = startY + i * 0.5;
    down(x0, enter, top(opening) + opening.offsetHeight - 24);
    cur = [x0, top(opening) + opening.offsetHeight - 24];

    NODES.slice(1).forEach(([sel, side]) => {
      const node = $(sel), t = top(node), h = node.offsetHeight, x = xOf(side);
      const entry = [x, t + 30], exitY = t + h - 26;
      curve(cur, [cur[0], cur[1] + 80], [entry[0], entry[1] - 80], entry);
      if ((sel === '.v4-journey' || sel === '.v4-listen') && !mobile()) {
        // 轉化為時間軸：水平穿過年份／五步驟上方
        const bar = sel === '.v4-journey' ? $('.journey-tabs') : $('.step-line');
        const items = [...bar.children].map((n) => n.getBoundingClientRect());
        const y = bar.getBoundingClientRect().top + scrollY - 22;
        const right = x > W / 2, dir = right ? 1 : -1;
        const lo = Math.min(...items.map((r) => r.left)), hi = Math.max(...items.map((r) => r.right));
        const from = right ? hi + 30 : lo - 30, to = right ? lo - 30 : hi + 30;
        const out = xOf(right ? 'left' : 'right');
        down(x, entry[1], y - 80);
        curve([x, y - 80], [x, y - 20], [from + dir * 40, y], [from, y]);
        const a0 = pts.length;
        for (let j = 1; j <= 60; j++) add(from + (to - from) * (j / 60), y);
        for (let j = a0; j < pts.length; j++) pts[j][2] = y - 60 + ((j - a0) / 60) * 170;
        curve([to, y], [to - dir * 40, y], [out, y + 20], [out, y + 110]);
        down(out, y + 110, exitY);
        cur = [out, exitY];
      } else if (sel === '.v4-hall' && !mobile() && !stageBox.hidden) {
        // 接上星環的金色軌道
        const r = stage.getBoundingClientRect();
        const link = ringAnchor();
        const lx = r.left + link.x, ly = r.top + scrollY + link.y;
        down(x, entry[1], ly - 110);
        curve([x, ly - 110], [x, ly - 30], [lx - 50, ly], [lx, ly]);
        curve([lx, ly], [lx - 50, ly], [x, ly + 40], [x, ly + 120]);
        down(x, ly + 120, exitY);
        cur = [x, exitY];
      } else if (sel === '.next') {
        const y = t + h * 0.55;
        down(x, entry[1], y);
        cur = [x, y];
      } else {
        down(x, entry[1], exitY);
        cur = [x, exitY];
      }
    });

    const step = lowPower ? 9 : 5;
    const out = [];
    let s = 0, trig = 0, carry = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay, at] = pts[i - 1], [bx, by, bt] = pts[i];
      const len = Math.hypot(bx - ax, by - ay);
      if (!len) continue;
      const ang = Math.atan2(by - ay, bx - ax);
      let d = carry;
      for (; d < len; d += step) {
        const q = d / len;
        trig = Math.max(trig, at + (bt - at) * q);
        out.push({ x: ax + (bx - ax) * q, y: ay + (by - ay) * q, a: ang, s: s + d, t: trig });
      }
      carry = d - len;
      s += len;
    }
    G.samples = out;
    G.length = s;
  }

  function goalLength() {
    const S = G.samples;
    if (!S.length || !G.gate) return 0;
    if (calm || scrollY + innerHeight >= root.scrollHeight - 4) return G.length;
    const line = scrollY + innerHeight * (0.68 + 0.32 * (1 - clamp(scrollY / 700)));
    let lo = 0, hi = S.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (S[mid].t <= line) lo = mid; else hi = mid - 1;
    }
    return S[lo].s;
  }

  /* =====================================================================
     三、WebGL：立體金屬線、主視覺紋理的金鈸、星環
     ===================================================================== */
  const M = {
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]); },
    move: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
    scale: (s) => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]),
    rx: (a) => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]),
    ry: (a) => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]),
    chain: (...m) => m.reduce((a, b) => M.mul(a, b)),
  };
  // 色階取自主視覺金鈸：深古銅 → 暖金 → 淡金高光
  const METAL_VS = `attribute vec3 p,n,t;attribute float g;uniform mat4 vp,m;varying vec3 P,N,T;varying float G;
void main(){vec4 w=m*vec4(p,1.);P=w.xyz;N=mat3(m)*n;T=mat3(m)*t;G=g;gl_Position=vp*w;}`;
  const METAL_FS = `precision highp float;varying vec3 P,N,T;varying float G;uniform vec3 eye,light;uniform float groove,shade;
float h(float x){return fract(sin(x*91.17)*43758.5453);}
void main(){if(shade>0.){gl_FragColor=vec4(.05,.03,0.,shade);return;}
vec3 n=normalize(N),v=normalize(eye-P),t=normalize(T);if(dot(n,v)<0.)n=-n;
vec3 r=reflect(-v,n);
float e=smoothstep(-.65,.6,r.y);
vec3 env=mix(vec3(.17,.095,.02),vec3(.70,.50,.19),smoothstep(0.,.55,e));env=mix(env,vec3(.98,.86,.52),smoothstep(.55,1.,e));
env+=vec3(1.,.96,.74)*smoothstep(.84,.99,sin(r.x*4.2+r.y*2.6+1.))*.5;
env+=vec3(.5,.33,.08)*smoothstep(.7,1.,sin(r.y*7.-r.x*2.))*.3;
vec3 l=normalize(light-P),hv=normalize(l+v);
float aniso=pow(max(0.,sqrt(max(0.,1.-pow(dot(t,hv),2.)))),48.)*max(0.,dot(n,l));
float brush=mix(1.,.86+.28*h(floor(G*groove)),step(.5,groove));
vec3 c=env*(.46+.56*max(dot(n,l),0.))*brush+vec3(1.,.93,.66)*(aniso*.5+pow(max(dot(n,hv),0.),70.)*.7);
gl_FragColor=vec4(c,1.);}`;
  const DISC_VS = `attribute vec3 p,n;uniform mat4 vp,m;uniform float turn;varying vec3 P,N;varying vec2 u;
void main(){vec4 w=m*vec4(p,1.);P=w.xyz;N=mat3(m)*n;float c=cos(turn),s=sin(turn);u=mat2(c,-s,s,c)*p.xy*.49+.5;gl_Position=vp*w;}`;
  const DISC_FS = `precision highp float;varying vec3 P,N;varying vec2 u;uniform sampler2D tex;uniform vec3 eye,light;
void main(){vec3 n=normalize(N),v=normalize(eye-P);if(dot(n,v)<0.)n=-n;vec3 l=normalize(light-P);
vec3 c=texture2D(tex,vec2(u.x,1.-u.y)).rgb;float d=max(dot(n,l),0.);
c=c*(.7+.5*d)+vec3(1.,.92,.66)*pow(max(dot(n,normalize(l+v)),0.),40.)*.55;
float rim=length(u-.5)*2.;c=mix(c,vec3(.98,.85,.5),smoothstep(.93,.975,rim)*.55);
gl_FragColor=vec4(c,1.);}`;
  const CARD_VS = `attribute vec2 p;uniform mat4 mvp;varying vec2 u;void main(){u=p*.5+.5;gl_Position=mvp*vec4(p,0.,1.);}`;
  const CARD_FS = `precision mediump float;varying vec2 u;uniform sampler2D tex;uniform float a,edge;
void main(){vec2 q=abs(u-.5)-.5+.09;float d=length(max(q,0.))-.09;if(d>0.)discard;
vec4 c=texture2D(tex,vec2(u.x,1.-u.y));float b=smoothstep(-.035-.02*edge,-.02,d);
c.rgb=mix(c.rgb,mix(vec3(.45,.34,.17),vec3(1.,.9,.62),edge),b);gl_FragColor=vec4(c.rgb*(.35+.65*a),min(1.,a*1.6));}`;

  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = {};
    ['vp', 'm', 'eye', 'light', 'groove', 'shade', 'turn', 'tex', 'mvp', 'a', 'edge'].forEach((n) => { loc[n] = gl.getUniformLocation(p, n); });
    return { p, u: loc, at: ['p', 'n', 't', 'g'].map((n) => gl.getAttribLocation(p, n)) };
  }
  function mesh(gl, v, idx) {
    const vb = gl.createBuffer(), ib = gl.createBuffer(), big = v.length / 10 > 65535;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(idx) : new Uint16Array(idx), gl.STATIC_DRAW);
    return { vb, ib, count: idx.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
  }
  function tube(gl, pts, radius, seg) {
    const v = [], idx = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const up = Math.abs(tz) > 0.9 ? [0, 1, 0] : [0, 0, 1];
      let nx = ty * up[2] - tz * up[1], ny = tz * up[0] - tx * up[2], nz = tx * up[1] - ty * up[0];
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const rad = typeof radius === 'function' ? radius(p) : radius;
      for (let k = 0; k <= seg; k++) {
        const q = (k / seg) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
        const mx = nx * c + bx * s, my = ny * c + by * s, mz = nz * c + bz * s;
        v.push(p[0] + mx * rad, p[1] + my * rad, p[2] + mz * rad, mx, my, mz, tx, ty, tz, p[3] || 0);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) {
      const a = i * (seg + 1) + k, b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    return mesh(gl, v, idx);
  }
  function discMesh(gl) {
    const prof = [[0.001, 0.17], [0.1, 0.162], [0.18, 0.128], [0.245, 0.07], [0.29, 0.05], [0.55, 0.036], [0.8, 0.018], [0.97, 0], [1, -0.012], [0.975, -0.03], [0.6, 0], [0.29, 0.014], [0.001, 0.12]];
    const seg = 72, v = [], idx = [];
    prof.forEach(([r, z], i) => {
      const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)];
      const dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz) || 1;
      for (let k = 0; k <= seg; k++) {
        const q = (k / seg) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
        v.push(c * r, s * r, z, (-dz / l) * c, (-dz / l) * s, dr / l, -s, c, 0, r);
      }
    });
    for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < seg; k++) {
      const a = i * (seg + 1) + k, b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    return mesh(gl, v, idx);
  }

  function scene(canvas) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
    if (!gl) return null;
    gl.getExtension('OES_element_index_uint');
    const S = { gl, metal: program(gl, METAL_VS, METAL_FS), disc: program(gl, DISC_VS, DISC_FS), card: program(gl, CARD_VS, CARD_FS), textures: new Map(), quad: gl.createBuffer() };
    S.cymbal = discMesh(gl);
    gl.bindBuffer(gl.ARRAY_BUFFER, S.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    return S;
  }
  function begin(S, vp, eye, light, w, h) {
    const gl = S.gl;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    S.vp = vp; S.eye = eye; S.light = light;
  }
  function bind(S, prog, m, sizes) {
    const gl = S.gl;
    gl.useProgram(prog.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    [[3, 0], [3, 12], [3, 24], [1, 36]].forEach(([n, off], i) => {
      if (prog.at[i] < 0 || i >= sizes) return;
      gl.enableVertexAttribArray(prog.at[i]);
      gl.vertexAttribPointer(prog.at[i], n, gl.FLOAT, false, 40, off);
    });
    gl.uniformMatrix4fv(prog.u.vp, false, S.vp);
    gl.uniform3fv(prog.u.eye, S.eye);
    gl.uniform3fv(prog.u.light, S.light);
  }
  const unbind = (S, prog) => prog.at.forEach((a) => a >= 0 && S.gl.disableVertexAttribArray(a));
  function drawMetal(S, m, model, groove, count, shade = 0) {
    bind(S, S.metal, m, 4);
    S.gl.uniformMatrix4fv(S.metal.u.m, false, model);
    S.gl.uniform1f(S.metal.u.groove, groove);
    S.gl.uniform1f(S.metal.u.shade, shade);
    S.gl.drawElements(S.gl.TRIANGLES, count === undefined ? m.count : count, m.type, 0);
    unbind(S, S.metal);
  }
  function texture(S, key, src, after) {
    let t = S.textures.get(key);
    if (t) return t;
    const gl = S.gl;
    t = { tex: gl.createTexture(), ready: false };
    S.textures.set(key, t);
    const img = new Image();
    img.onload = () => {
      if (!alive()) return;
      // 紋理要 2 的次方邊長才能在舊裝置穩定取樣
      const c = document.createElement('canvas'); c.width = c.height = 512;
      c.getContext('2d').drawImage(img, 0, 0, 512, 512);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      t.ready = true;
      after();
    };
    img.src = src;
    return t;
  }
  function drawCymbal(S, model, turn) {
    const t = texture(S, 'cymbal', face.src, () => { paint(); place(); });
    if (!t.ready) return;
    bind(S, S.disc, S.cymbal, 2);
    S.gl.bindTexture(S.gl.TEXTURE_2D, t.tex);
    S.gl.uniform1i(S.disc.u.tex, 0);
    S.gl.uniform1f(S.disc.u.turn, turn);
    S.gl.uniformMatrix4fv(S.disc.u.m, false, model);
    S.gl.drawElements(S.gl.TRIANGLES, S.cymbal.count, S.cymbal.type, 0);
    unbind(S, S.disc);
  }

  const threadCanvas = make('canvas', 'na-thread');
  threadCanvas.setAttribute('aria-hidden', 'true');
  main.append(threadCanvas);

  const stageBox = $('.na-ring');
  const stage = $('#na-stage'), list = $('#na-ring'), panel = $('#na-panel'), ringCanvas = $('#na-ring-gl');
  if (stageBox) stageBox.hidden = false;

  let TG = null, RG = null, ctx2d = null, flat = false;
  function gl3d(canvas) {
    try {
      const S = scene(canvas);
      if (S) on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); if (!flat) { useFlat(); layout(); } });
      return S;
    } catch (err) {
      console.warn('WebGL 無法使用，改用 2D 版：', err.message);
      return null;
    }
  }
  let tex2d = null;
  function useFlat() {
    flat = true;
    const c = make('canvas', 'na-thread');
    c.setAttribute('aria-hidden', 'true');
    threadCanvas.replaceWith(c);
    flatCanvas = c;
    ctx2d = c.getContext('2d');
    tex2d = asset('thread');
    tex2d.addEventListener('load', () => paint());
    ringCanvas.hidden = true;
    root.classList.add('na-flat');
  }
  let flatCanvas = null;

  function size(c, dprMax) {
    const dpr = Math.min(devicePixelRatio || 1, lowPower ? 1 : dprMax), w = root.clientWidth, h = innerHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    return { w, h, dpr };
  }

  let threadMesh = null, dirty = true;
  const SEG = 14;
  const zOf = (s) => (Math.sin(s * 0.0062) * 30 + Math.sin(s * 0.0021) * 14) * clamp(s / 500);

  function drawThread3d() {
    const { w, h, dpr } = size(threadCanvas, 1.75);
    const S = TG, sc = scrollY, P = G.samples;
    if (!P.length) return;
    const fov = 0.62, D = h / (2 * Math.tan(fov / 2));
    const thick = mobile() ? 4.6 : 7.2;
    if (dirty) {
      if (threadMesh) { S.gl.deleteBuffer(threadMesh.vb); S.gl.deleteBuffer(threadMesh.ib); }
      // 開頭一小段加粗成「接頭」，看得出線是從金鈸裝出來的
      threadMesh = tube(S.gl, P.map((p) => { const z = zOf(p.s); return [w / 2 + (p.x - w / 2) * ((D - z) / D), -p.y, z, p.s]; }), (p) => thick * (p[3] < 13 ? 1.85 : p[3] < 20 ? 1.35 : 1), SEG);
      dirty = false;
    }
    const cy = -(sc + h / 2);
    const vp = M.mul(M.persp(fov, w / h, 10, D * 4), M.move(-w / 2, -cy, -D));
    const mx = G.mouse.x < 0 ? w * 0.7 : G.mouse.x, my = G.mouse.y < 0 ? h * 0.2 : G.mouse.y;
    begin(S, vp, [w / 2, cy, D], [mx, -(sc + my) + 160, 420], Math.round(w * dpr), Math.round(h * dpr));
    let n = 0;
    while (n < P.length && P[n].s <= G.shown) n++;
    const count = (n - 1) * SEG * 6;
    if (n > 1) {
      S.gl.depthMask(false);
      drawMetal(S, threadMesh, M.move(5, -9, -20), 0, count, 0.3);   // 落影：淺色區塊上也看得出立體
      S.gl.depthMask(true);
      drawMetal(S, threadMesh, M.move(0, 0, 0), 0.12, count);
    }
    const tip = P[n - 1];
    if (tip && G.shown > 30) {
      const r = mobile() ? 14 : 30, roll = G.shown * 0.012, gap = r * 0.18 + Math.abs(Math.sin(roll)) * r * 0.2;
      const tz = zOf(tip.s) + 18;
      const at = M.move(w / 2 + (tip.x - w / 2) * ((D - tz) / D), -tip.y, tz);
      drawCymbal(S, M.chain(at, M.move(-gap, r * 0.1, gap), M.rx(-0.6), M.ry(-0.45 + Math.sin(roll) * 0.25), M.scale(r)), roll * 0.3);
      drawCymbal(S, M.chain(at, M.move(gap, -r * 0.24, -gap), M.rx(-0.4), M.ry(0.6), M.scale(r * 0.86)), -roll * 0.2 + 2);
    }
  }

  function drawThread2d() {
    const { w, h, dpr } = size(flatCanvas, 2);
    const ctx = ctx2d, sc = scrollY;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!tex2d.complete) return;
    const thick = mobile() ? 9 : 14, span = tex2d.width - 14, step = lowPower ? 9 : 5;
    for (const p of G.samples) {
      if (p.s > G.shown) break;
      if (p.y < sc - 40 || p.y > sc + h + 40) continue;
      let u = (p.s * 0.55) % (span * 2);
      if (u > span) u = span * 2 - u;
      const c = Math.cos(p.a), s = Math.sin(p.a);
      ctx.setTransform(c * dpr, s * dpr, -s * dpr, c * dpr, p.x * dpr, (p.y - sc) * dpr);
      ctx.drawImage(tex2d, u, 0, 6, tex2d.height, -0.5, -thick / 2, step + 1.6, thick);
    }
  }

  const showThread = (yes) => { $$('canvas.na-thread').forEach((c) => { c.style.visibility = yes ? '' : 'hidden'; }); };

  let queued = false;
  function paint() {
    if (queued || dead) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (!alive() || !G.gate) return;
      if (!flat && !TG) { TG = gl3d(threadCanvas); if (!TG) useFlat(); }
      showThread(true);
      const goal = goalLength();
      const gap = goal - G.shown;
      // 敲鈸後第一次長出來時放慢一點，看得到它從金鈸延伸
      G.shown = calm || Math.abs(gap) < 2 ? goal : G.shown + gap * (G.shown < 600 ? 0.09 : 0.22);
      if (flat) drawThread2d(); else drawThread3d();
      if (G.shown !== goal) paint();
    });
  }

  /* =====================================================================
     四、聲音星環
     ===================================================================== */
  const SHOWS = {};
  $$('[data-show]', data).forEach((el) => {
    SHOWS[el.dataset.show] = {
      name: el.dataset.name, intro: el.dataset.intro,
      history: JSON.parse(el.dataset.history),
      cover: el.querySelector('img') ? el.querySelector('img').getAttribute('src') : '',
      links: [...el.querySelectorAll('a')],
    };
  });
  const ORDER = JSON.parse(data.dataset.order);
  const Ring = { year: Object.keys(ORDER).sort().pop(), items: [], angle: 0, goal: 0, velocity: 0, selected: -1, auto: !calm, hold: false, visible: false, last: 0, running: false };
  const stepAngle = () => (Math.PI * 2) / Math.max(1, Ring.items.length);
  const frontIndex = () => ((Math.round(-Ring.angle / stepAngle()) % Ring.items.length) + Ring.items.length) % Ring.items.length;
  const geo = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    const half = mobile() ? 40 : 60, D = h / (2 * Math.tan(0.31));
    const Rx = mobile() ? w * 0.72 : Math.max(50, w / 2 - half * 1.5);
    return { w, h, half, D, Rx, Rz: Math.min(Rx * 0.62, D * 0.34), tilt: mobile() ? 0.22 : 0.3 };
  };
  const ringView = (g) => M.chain(M.move(0, 0, -g.D), M.rx(g.tilt), M.move(0, mobile() ? -6 : -12, 0));
  // 引導線接到金色軌道最左側的畫面座標
  function ringAnchor() {
    const g = geo();
    if (flat) return { x: g.w / 2 - g.Rx, y: g.h * 0.52 };
    const m = M.mul(M.persp(0.62, g.w / g.h, 10, g.D * 4), ringView(g));
    const p = [-g.Rx, -g.half - 16, 0];
    const at = [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
    return { x: (at[0] / at[3]) * (g.w / 2) + g.w / 2, y: g.h / 2 - (at[1] / at[3]) * (g.h / 2) };
  }

  let ringMesh = null;
  function place() {
    if (!stage || !Ring.near || !Ring.items.length) return;
    if (!flat && !RG) { RG = gl3d(ringCanvas); if (!RG) useFlat(); }
    const g = geo(), front = frontIndex(), css = mobile() ? 104 : 150;
    if (flat) {
      const rx = Math.max(60, g.w / 2 - css / 2 - 6), ry = mobile() ? 62 : 110;
      [...list.children].forEach((li, i) => {
        const z = Math.cos(Ring.angle + i * stepAngle()), depth = (z + 1) / 2;
        li.style.transform = `translate3d(${Math.sin(Ring.angle + i * stepAngle()) * rx}px, ${z * ry - 14}px, 0) scale(${0.42 + 0.58 * depth * depth + (i === Ring.selected ? 0.16 : 0)})`;
        li.style.zIndex = Math.round(depth * 100) + (i === front ? 2 : 0);
        li.style.opacity = (0.22 + 0.78 * depth) * (Ring.selected >= 0 && i !== Ring.selected ? 0.6 : 1);
        li.classList.toggle('front', i === front);
      });
      return;
    }
    const S = RG, dpr = Math.min(devicePixelRatio || 1, lowPower ? 1 : 1.75);
    if (ringCanvas.width !== Math.round(g.w * dpr) || ringCanvas.height !== Math.round(g.h * dpr)) { ringCanvas.width = Math.round(g.w * dpr); ringCanvas.height = Math.round(g.h * dpr); }
    const vp = M.mul(M.persp(0.62, g.w / g.h, 10, g.D * 4), ringView(g));
    begin(S, vp, [0, g.D * Math.sin(g.tilt), g.D * Math.cos(g.tilt)], [G.mouse.x > 0 ? G.mouse.x - g.w : -260, 420, 520], ringCanvas.width, ringCanvas.height);
    if (!ringMesh || ringMesh.Rx !== g.Rx) {
      const pts = [];
      for (let k = 0; k <= 180; k++) { const q = (k / 180) * Math.PI * 2; pts.push([Math.sin(q) * g.Rx, -g.half - 16, Math.cos(q) * g.Rz, k * 9]); }
      ringMesh = tube(S.gl, pts, mobile() ? 2.6 : 5, 12); ringMesh.Rx = g.Rx;
    }
    drawMetal(S, ringMesh, M.move(0, 0, 0), 0.12);
    const t = calm ? 1 : performance.now() / 1000;
    const cr = mobile() ? 38 : 76, clap = calm ? 0 : Math.abs(Math.sin(t * 1.3)) * cr * 0.12;
    drawCymbal(S, M.chain(M.move(-cr * 0.28 - clap, 6, 0), M.ry(Math.sin(t * 0.5 + Ring.angle * 0.4) * 0.45 - 0.35), M.rx(-0.25), M.scale(cr)), t * 0.12);
    drawCymbal(S, M.chain(M.move(cr * 0.42 + clap, -12, -cr * 0.3), M.ry(0.6 - Math.sin(t * 0.4) * 0.3), M.rx(-0.2), M.scale(cr * 0.82)), 2 - t * 0.1);

    const gl = S.gl, card = S.card;
    [...list.children].map((li, i) => {
      const q = Ring.angle + i * stepAngle();
      return { li, i, q, x: Math.sin(q) * g.Rx, z: Math.cos(q) * g.Rz };
    }).sort((a, b) => a.z - b.z).forEach((c) => {
      const depth = (Math.cos(c.q) + 1) / 2;
      const model = M.chain(M.move(c.x, c.i === Ring.selected ? 8 : 0, c.z), M.ry(Math.sin(c.q) * 0.6), M.scale(g.half * (c.i === Ring.selected ? 1.18 : 1)));
      const slug = Ring.items[c.i];
      const tx = texture(S, slug, SHOWS[slug].cover, () => place());
      if (tx.ready) {
        gl.useProgram(card.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, S.quad);
        gl.enableVertexAttribArray(card.at[0]);
        gl.vertexAttribPointer(card.at[0], 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, tx.tex);
        gl.uniform1i(card.u.tex, 0);
        gl.uniformMatrix4fv(card.u.mvp, false, M.mul(vp, model));
        gl.uniform1f(card.u.a, (0.12 + 0.88 * depth) * (Ring.selected >= 0 && c.i !== Ring.selected ? 0.55 : 1));
        gl.uniform1f(card.u.edge, c.i === front || c.i === Ring.selected ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      // 透明按鈕對齊投影位置：點擊、鍵盤、螢幕閱讀器用同一套
      const mvp = M.mul(vp, model), cw = mvp[15];
      const sx = (mvp[12] / cw) * (g.w / 2), sy = -(mvp[13] / cw) * (g.h / 2), px = Math.abs((mvp[5] / cw) * (g.h / 2)) * 2;
      c.li.style.transform = `translate3d(${sx}px, ${sy - g.h * 0.02}px, 0) scale(${px / css})`;
      c.li.style.zIndex = Math.round(depth * 100) + (c.i === front ? 2 : 0);
      c.li.classList.toggle('front', c.i === front);
    });
  }

  function spin() {
    if (Ring.running || dead) return;
    Ring.running = true;
    const frame = (now) => {
      if (!alive()) return;
      const dt = Math.min(0.05, (now - (Ring.last || now)) / 1000);
      Ring.last = now;
      let moving = false;
      if (Ring.drag) moving = true;
      else if (Math.abs(Ring.velocity) > 0.15) {
        Ring.angle += Ring.velocity * dt; Ring.velocity *= Math.pow(0.04, dt);
        Ring.goal = Math.round(Ring.angle / stepAngle()) * stepAngle(); moving = true;
      } else if (Ring.auto && !Ring.hold && Ring.selected < 0) {
        Ring.angle += 0.12 * dt; Ring.goal = Ring.angle; moving = true;
      } else if (Math.abs(Ring.goal - Ring.angle) > 0.002) {
        Ring.angle += (Ring.goal - Ring.angle) * (calm ? 1 : Math.min(1, dt * 7)); moving = true;
      }
      place();
      if (!flat && Ring.auto) moving = true; // 中央金鈸持續自轉（暫停鍵可停）
      if (moving && Ring.visible) requestAnimationFrame(frame);
      else { Ring.running = false; Ring.last = 0; }
    };
    requestAnimationFrame(frame);
  }
  function turnTo(i) {
    const want = -i * stepAngle();
    Ring.goal = want + Math.round((Ring.angle - want) / (Math.PI * 2)) * Math.PI * 2;
    Ring.velocity = 0;
    if (calm) { Ring.angle = Ring.goal; place(); }
    spin();
  }
  function setAuto(value) {
    Ring.auto = value;
    const b = $('#na-auto');
    b.setAttribute('aria-pressed', String(value));
    b.textContent = value ? '暫停轉動' : '開始轉動';
    spin();
  }
  function closePanel() {
    panel.hidden = true;
    Ring.selected = -1;
    if (Ring.opener) Ring.opener.focus({ preventScroll: true });
    layout(); spin();
  }
  function select(i) {
    const slug = Ring.items[i], show = SHOWS[slug];
    Ring.selected = i;
    turnTo(i);
    panel.textContent = '';
    const close = make('button', 'close', '✕'); close.type = 'button'; close.setAttribute('aria-label', '關閉介紹');
    close.onclick = closePanel;
    panel.append(close);
    if (show.cover) { const img = make('img', 'pc'); img.src = show.cover; img.alt = `${show.name}節目封面`; panel.append(img); }
    const now = show.history.filter((h) => String(h[0]) === Ring.year);
    panel.append(make('span', 'tag', `${Ring.year} 得獎者`), make('h3', '', show.name), make('p', '', [...new Set(now.map((h) => h[2]))].join('、')));
    const awards = make('ul');
    now.forEach((h) => awards.append(make('li', '', h[1])));
    panel.append(awards);
    if (show.intro) panel.append(make('p', '', show.intro));
    const others = show.history.filter((h) => String(h[0]) !== Ring.year);
    if (others.length) panel.append(make('p', 'past', `歷屆紀錄：${others.map((h) => `${h[0]} ${h[1]}`).join('、')}`));
    const cta = make('div', 'cta');
    show.links.forEach((a) => cta.append(a.cloneNode(true)));
    panel.append(cta);
    panel.hidden = false;
    Ring.opener = list.children[i].querySelector('button');
    layout();
  }
  const nudge = (d) => { const n = Ring.items.length, i = (frontIndex() + d + n) % n; if (!panel.hidden) select(i); else turnTo(i); };

  function fill() {
    Ring.items = ORDER[Ring.year];
    list.textContent = '';
    Ring.items.forEach((slug, i) => {
      const show = SHOWS[slug], li = make('li'), b = make('button'), img = new Image();
      b.type = 'button';
      b.setAttribute('aria-label', `${show.name}，查看介紹`);
      img.dataset.src = show.cover; img.alt = '';
      if (Ring.near) img.src = show.cover;
      b.append(img);
      b.addEventListener('click', (e) => { if (!Ring.dragged || e.detail === 0) select(i); });
      b.addEventListener('focus', () => { if (b.matches(':focus-visible')) turnTo(i); });
      li.append(b, make('span', '', show.name));
      list.append(li);
    });
    Ring.angle = Ring.goal = Ring.velocity = 0;
    Ring.selected = -1;
    panel.hidden = true;
    $('#na-year').textContent = Ring.year;
    place();
  }

  if (stage) {
    fill();
    on($('#na-prev'), 'click', () => { setAuto(false); nudge(-1); });
    on($('#na-next'), 'click', () => { setAuto(false); nudge(1); });
    on($('#na-auto'), 'click', () => setAuto(!Ring.auto));
    $$('[data-year]', stageBox).forEach((b) => on(b, 'click', () => {
      Ring.year = b.dataset.year;
      $$('[data-year]', stageBox).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      fill(); spin();
    }));
    on(stage, 'keydown', (e) => {
      setAuto(false);
      if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); nudge(1); }
      else if (e.key === 'Enter' && e.target === stage) { e.preventDefault(); select(frontIndex()); }
    });
    on(document, 'keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) closePanel(); });
    // 拖曳與左右滑動；touch-action: pan-y 保留整頁上下捲動
    on(stage, 'pointerdown', (e) => {
      setAuto(false);
      Ring.drag = { x: e.clientX, angle: Ring.angle, t: performance.now(), px: e.clientX };
      Ring.dragged = false; Ring.velocity = 0; spin();
    });
    on(window, 'pointermove', (e) => {
      if (!Ring.drag) return;
      const dx = e.clientX - Ring.drag.x, now = performance.now();
      if (Math.abs(dx) > 6) Ring.dragged = true;
      Ring.velocity = ((e.clientX - Ring.drag.px) * 0.007) / Math.max(0.016, (now - Ring.drag.t) / 1000);
      Ring.drag.px = e.clientX; Ring.drag.t = now;
      Ring.angle = Ring.drag.angle + dx * 0.007; Ring.goal = Ring.angle;
    });
    const release = () => {
      if (!Ring.drag) return;
      if (performance.now() - Ring.drag.t > 90) Ring.velocity = 0;
      Ring.drag = null;
      Ring.velocity = clamp(Ring.velocity, -6, 6);
      Ring.goal = Math.round(Ring.angle / stepAngle()) * stepAngle();
      spin();
    };
    on(window, 'pointerup', release);
    on(window, 'pointercancel', release);
    const io = new IntersectionObserver(([e]) => { Ring.visible = e.isIntersecting; if (Ring.visible) spin(); });
    io.observe(stage); observers.push(io);
    const nearby = new IntersectionObserver(([e]) => { if (e.isIntersecting && !Ring.near) { Ring.near = true; nearby.disconnect(); $$('img[data-src]', list).forEach((i) => { i.src = i.dataset.src; }); place(); spin(); } }, { rootMargin: '500px' });
    nearby.observe(stage); observers.push(nearby);
    if (calm) setAuto(false);
  }

  /* ---------- 版面、捲動 ---------- */
  let pending = false, built = '';
  const idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 400 }) : (fn) => setTimeout(fn, 60);
  function layout() {
    if (pending || dead) return;
    pending = true;
    idle(() => {
      pending = false;
      if (!alive()) return;
      buildPath();
      const end = G.samples[G.samples.length - 1];
      const sign = `${G.samples.length}|${Math.round(G.length)}|${end && Math.round(end.x)}|${root.clientWidth}x${innerHeight}|${flat}`;
      if (sign !== built) { built = sign; dirty = true; }
      place();
      paint();
    });
  }
  const seen = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in-view', e.isIntersecting)), { rootMargin: '-8% 0px -18% 0px' });
  $$('.na-node').forEach((n) => seen.observe(n));
  observers.push(seen);

  on(window, 'scroll', () => {
    if (intro.on && scrollY > 40) finishIntro();
    paint();
  }, { passive: true });
  on(window, 'pointermove', (e) => { if (e.pointerType === 'mouse') { G.mouse = { x: e.clientX, y: e.clientY }; paint(); } }, { passive: true });
  let resizeTimer, layoutTimer;
  on(window, 'resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { layout(); animateKv(); }, 140); });
  const ro = new ResizeObserver(() => { clearTimeout(layoutTimer); layoutTimer = setTimeout(layout, 90); });
  ro.observe(main); observers.push(ro);
  art.addEventListener('load', layout);
  if (document.fonts) document.fonts.ready.then(() => alive() && layout());

  // 給自動測試用的唯讀窗口
  window.naGravity = { G, Ring, intro, frontIndex, select, startIntro, get flat() { return flat; } };

  if (scrollY > 40) { intro.on = false; root.classList.remove('na-intro'); G.gate = true; animateKv(); layout(); }
  else { layout(); startIntro(); }
})();
