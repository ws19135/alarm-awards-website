
/* B 版：原生 WebGL（不使用外部函式庫）。金屬管線、3D 金鈸、立體星環 */
const M = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  persp(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
  },
  move: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
  scale: (s) => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]),
  rx: (a) => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]),
  ry: (a) => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]),
  rz: (a) => new Float32Array([Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  chain: (...m) => m.reduce((a, b) => M.mul(a, b)),
};

const METAL_VS = `attribute vec3 p,n,t;attribute float g;uniform mat4 vp,m;varying vec3 P,N,T;varying float G;
void main(){vec4 w=m*vec4(p,1.);P=w.xyz;N=mat3(m)*n;T=mat3(m)*t;G=g;gl_Position=vp*w;}`;
const METAL_FS = `precision highp float;varying vec3 P,N,T;varying float G;uniform vec3 eye,light;uniform float groove;
float h(float x){return fract(sin(x*91.17)*43758.5453);}
void main(){vec3 n=normalize(N),v=normalize(eye-P),t=normalize(T);if(dot(n,v)<0.)n=-n;
vec3 r=reflect(-v,n);
vec3 env=mix(vec3(.10,.06,.02),vec3(.86,.68,.36),smoothstep(-.6,.55,r.y));
env+=vec3(1.,.93,.72)*smoothstep(.82,.99,sin(r.x*4.2+r.y*2.6+1.))*.55;
env+=vec3(.55,.38,.14)*smoothstep(.7,1.,sin(r.y*7.-r.x*2.))*.35;
vec3 l=normalize(light-P),hv=normalize(l+v);
float aniso=pow(max(0.,sqrt(max(0.,1.-pow(dot(normalize(t),hv),2.)))),48.)*max(0.,dot(n,l));
float spec=pow(max(dot(n,hv),0.),70.);
float brush=mix(1.,.86+.28*h(floor(G*groove)),step(.5,groove));
vec3 c=env*(.42+.58*max(dot(n,l),0.))*brush+vec3(1.,.9,.62)*(aniso*.55+spec*.7);
c+=vec3(.35,.22,.08)*pow(1.-max(dot(n,v),0.),3.);
gl_FragColor=vec4(c,1.);}`;
const CARD_VS = `attribute vec2 p;uniform mat4 mvp;varying vec2 u;void main(){u=p*.5+.5;gl_Position=mvp*vec4(p,0.,1.);}`;
const CARD_FS = `precision mediump float;varying vec2 u;uniform sampler2D tex;uniform float a,edge;
void main(){vec2 q=abs(u-.5)-.5+.09;float d=length(max(q,0.))-.09;if(d>0.)discard;
vec4 c=texture2D(tex,vec2(u.x,1.-u.y));
float b=smoothstep(-.035-.02*edge,-.02,d);c.rgb=mix(c.rgb,mix(vec3(.45,.34,.17),vec3(1.,.9,.62),edge),b);
gl_FragColor=vec4(c.rgb*(.35+.65*a),min(1.,a*1.6));}`;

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
  return p;
}

function mesh(gl, verts, idx) {
  const vb = gl.createBuffer(), ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  const big = verts.length / 10 > 65535;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(idx) : new Uint16Array(idx), gl.STATIC_DRAW);
  return { vb, ib, count: idx.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
}

/* 沿點列生成圓管；每個頂點：位置、法線、切線、沿線長度 */
function tube(gl, pts, radius, seg) {
  const v = [], idx = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const up = Math.abs(ty) > 0.999 && Math.abs(tz) < 0.001 ? [1, 0, 0] : Math.abs(tz) > 0.9 ? [0, 1, 0] : [0, 0, 1];
    let nx = ty * up[2] - tz * up[1], ny = tz * up[0] - tx * up[2], nz = tx * up[1] - ty * up[0];
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
    for (let k = 0; k <= seg; k++) {
      const q = (k / seg) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
      const mx = nx * c + bx * s, my = ny * c + by * s, mz = nz * c + bz * s;
      v.push(p[0] + mx * radius, p[1] + my * radius, p[2] + mz * radius, mx, my, mz, tx, ty, tz, p[3] || 0);
    }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * (seg + 1) + k, b = a + seg + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return mesh(gl, v, idx);
}

/* 銅鈸：中央鈸帽＋淺碟面，切線走圓周方向做出同心髮絲紋 */
function disc(gl) {
  const prof = [[0.001, 0.17], [0.1, 0.162], [0.18, 0.128], [0.245, 0.07], [0.29, 0.05], [0.55, 0.036], [0.8, 0.018], [0.97, 0], [1, -0.012], [0.975, -0.026], [0.6, 0], [0.29, 0.014], [0.001, 0.12]];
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

function scene(canvasEl) {
  const gl = canvasEl.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  if (!gl) return null;
  gl.getExtension('OES_element_index_uint');
  const metal = program(gl, METAL_VS, METAL_FS), card = program(gl, CARD_VS, CARD_FS);
  const loc = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
  const S = {
    gl, metal, card, disc: disc(gl),
    mu: loc(metal, ['vp', 'm', 'eye', 'light', 'groove']), cu: loc(card, ['mvp', 'tex', 'a', 'edge']),
    attr: ['p', 'n', 't', 'g'].map((n) => gl.getAttribLocation(metal, n)), cp: gl.getAttribLocation(card, 'p'),
    quad: gl.createBuffer(), textures: new Map(),
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, S.quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  return S;
}

function begin(S, vp, eye, light, w, h) {
  const gl = S.gl;
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  S.vp = vp; S.eye = eye; S.light = light;
}

function drawMetal(S, m, model, groove, count) {
  const gl = S.gl;
  gl.useProgram(S.metal);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
  [[3, 0], [3, 12], [3, 24], [1, 36]].forEach(([n, off], i) => {
    if (S.attr[i] < 0) return;
    gl.enableVertexAttribArray(S.attr[i]);
    gl.vertexAttribPointer(S.attr[i], n, gl.FLOAT, false, 40, off);
  });
  gl.uniformMatrix4fv(S.mu.vp, false, S.vp);
  gl.uniformMatrix4fv(S.mu.m, false, model);
  gl.uniform3fv(S.mu.eye, S.eye);
  gl.uniform3fv(S.mu.light, S.light);
  gl.uniform1f(S.mu.groove, groove);
  gl.drawElements(gl.TRIANGLES, count === undefined ? m.count : count, m.type, 0);
  S.attr.forEach((a) => a >= 0 && gl.disableVertexAttribArray(a));
}

/* ---- 立體金線 ---- */
let TG = null, RG = null, threadMesh = null, ringMesh = null, threadDirty = true;
const THREAD_SEG = 12;

function zOf(s) { return Math.sin(s * 0.0062) * 55 + Math.sin(s * 0.0021) * 30; }

Lab.renderB = () => {
  const gc = $('#thread-gl');
  const { w, h, dpr } = size(gc, 1.75);
  const S = TG, sc = scrollY, P = Lab.samples;
  if (!S || !P.length) return;
  const fov = 0.62, D = h / (2 * Math.tan(fov / 2));
  if (threadDirty) {
    if (threadMesh) { S.gl.deleteBuffer(threadMesh.vb); S.gl.deleteBuffer(threadMesh.ib); }
    // 世界座標：x 向右、y 向上（取負的文件座標）
    threadMesh = tube(S.gl, P.map((p) => [p.x, -p.y, zOf(p.s), p.s]), mobile() ? 4.6 : 7, THREAD_SEG);
    threadDirty = false;
  }
  const cy = -(sc + h / 2);
  // 透視相機跟著捲動平移；z=0 平面上 1 單位＝1 像素
  const vp = M.mul(M.persp(fov, w / h, 10, D * 4), M.move(-w / 2, -cy, -D));
  const mx = Lab.mouse.x < 0 ? w * 0.7 : Lab.mouse.x, my = Lab.mouse.y < 0 ? h * 0.2 : Lab.mouse.y;
  begin(S, vp, [w / 2, cy, D], [mx, -(sc + my) + 160, 420], Math.round(w * dpr), Math.round(h * dpr));
  let n = 0;
  while (n < P.length && P[n].s <= Lab.shown) n++;
  if (n > 1) drawMetal(S, threadMesh, M.move(0, 0, 0), 0.12, (n - 1) * THREAD_SEG * 6);
  const tip = P[n - 1];
  if (tip && Lab.shown < Lab.length - 4) {
    const r = mobile() ? 14 : 30, roll = Lab.shown * 0.012, gap = r * 0.18 + Math.abs(Math.sin(roll)) * r * 0.2;
    const at = M.move(tip.x, -tip.y, zOf(tip.s) + 16);
    drawMetal(S, S.disc, M.chain(at, M.move(-gap, r * 0.1, gap), M.rx(-0.5), M.ry(-0.5 + Math.sin(roll) * 0.25), M.scale(r)), 90);
    drawMetal(S, S.disc, M.chain(at, M.move(gap, -r * 0.2, -gap), M.rx(-0.35), M.ry(0.55), M.scale(r * 0.85)), 90);
  }
};

/* ---- 立體星環 ---- */
function medal(text) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#20170d'; x.fillRect(0, 0, 256, 256);
  cymbal(x, 128, 128, 118, 0, 1, 1.2);
  x.fillStyle = '#1c1206'; x.font = '900 92px "Noto Serif TC",serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 128, 132);
  return c;
}

function texture(S, key, make) {
  let t = S.textures.get(key);
  if (t) return t;
  const gl = S.gl;
  t = { tex: gl.createTexture(), ready: false };
  S.textures.set(key, t);
  const upload = (source) => {
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    t.ready = true;
  };
  const src = make();
  if (typeof src === 'string') {
    const img = new Image();
    img.onload = () => { upload(img); place(); };
    img.src = src;
  } else upload(src);
  return t;
}

Lab.placeB = () => {
  const S = RG;
  if (!S) return;
  const rc = $('#ring-gl');
  const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(devicePixelRatio || 1, 1.75);
  if (rc.width !== Math.round(w * dpr) || rc.height !== Math.round(h * dpr)) { rc.width = Math.round(w * dpr); rc.height = Math.round(h * dpr); }
  const fov = 0.62, D = h / (2 * Math.tan(fov / 2));
  const half = mobile() ? 40 : 60, css = mobile() ? 104 : 150;
  const Rx = Math.max(50, w / 2 - half * 1.5), Rz = Math.min(Rx * 0.62, D * 0.34);
  const tilt = mobile() ? 0.22 : 0.3;
  const view = M.chain(M.move(0, 0, -D), M.rx(tilt), M.move(0, mobile() ? -6 : -12, 0));
  const vp = M.mul(M.persp(fov, w / h, 10, D * 4), view);
  begin(S, vp, [0, D * Math.sin(tilt), D * Math.cos(tilt)], [Lab.mouse.x > 0 ? Lab.mouse.x - w : -260, 420, 520], rc.width, rc.height);
  if (!ringMesh || ringMesh.Rx !== Rx) {
    const pts = [];
    for (let k = 0; k <= 180; k++) { const q = (k / 180) * Math.PI * 2; pts.push([Math.sin(q) * Rx, -half - 16, Math.cos(q) * Rz, k * 9]); }
    ringMesh = tube(S.gl, pts, mobile() ? 2.6 : 4.5, 10); ringMesh.Rx = Rx;
  }
  drawMetal(S, ringMesh, M.move(0, 0, 0), 0.12);
  const t = performance.now() / 1000, spinA = calm.matches ? 0.5 : t * 0.55 + Ring.angle;
  const cr = mobile() ? 38 : 76, clap = calm.matches ? 0 : Math.abs(Math.sin(t * 1.3)) * cr * 0.12;
  drawMetal(S, S.disc, M.chain(M.move(-cr * 0.28 - clap, 6, 0), M.ry(spinA * 0.4 % 0.9 - 0.75), M.rx(-0.25), M.scale(cr)), 110);
  drawMetal(S, S.disc, M.chain(M.move(cr * 0.42 + clap, -12, -cr * 0.3), M.ry(0.75 - spinA * 0.3 % 0.7), M.rx(-0.2), M.scale(cr * 0.82)), 110);

  const front = frontIndex(), gl = S.gl;
  const cards = [...list.children].map((li, i) => {
    const q = Ring.angle + i * stepAngle();
    return { li, i, q, x: Math.sin(q) * Rx, z: Math.cos(q) * Rz };
  }).sort((a, b) => a.z - b.z);
  gl.useProgram(S.card);
  gl.uniform1i(S.cu.tex, 0);
  for (const c of cards) {
    const depth = (Math.cos(c.q) + 1) / 2;
    const k = half * (c.i === Ring.selected ? 1.18 : 1);
    const model = M.chain(M.move(c.x, c.i === Ring.selected ? 8 : 0, c.z), M.ry(Math.sin(c.q) * 0.6), M.scale(k));
    const item = Ring.items[c.i], show = DATA.shows[item.slug];
    const useMedal = Ring.mode === 'creators' || !show.cover;
    const tx = texture(S, useMedal ? `m:${item.label}` : item.slug, () => (useMedal ? medal(item.label.slice(0, 1)) : show.cover));
    if (tx.ready) {
      gl.useProgram(S.card);
      gl.bindBuffer(gl.ARRAY_BUFFER, S.quad);
      gl.enableVertexAttribArray(S.cp);
      gl.vertexAttribPointer(S.cp, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, tx.tex);
      gl.uniformMatrix4fv(S.cu.mvp, false, M.mul(vp, model));
      const dim = Ring.selected >= 0 && c.i !== Ring.selected ? 0.55 : 1;
      gl.uniform1f(S.cu.a, (0.12 + 0.88 * depth) * dim);
      gl.uniform1f(S.cu.edge, c.i === front || c.i === Ring.selected ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // 把透明按鈕對齊投影位置：點擊、鍵盤、螢幕閱讀器沿用同一套
    const mvp = M.mul(vp, model), cw = mvp[15];
    const sx = (mvp[12] / cw) * (w / 2), sy = -(mvp[13] / cw) * (h / 2);
    const px = Math.abs((mvp[5] / cw) * (h / 2)) * 2;
    c.li.style.transform = `translate3d(${sx}px, ${sy - h * 0.02}px, 0) scale(${px / css})`;
    c.li.style.zIndex = Math.round(depth * 100) + (c.i === front ? 2 : 0);
    c.li.style.opacity = 1;
    c.li.classList.toggle('front', c.i === front);
  }
};

Lab.initB = () => {
  if (TG && RG) return true;
  try {
    TG = scene($('#thread-gl'));
    RG = scene($('#ring-gl'));
  } catch (err) {
    console.warn('WebGL 初始化失敗：', err.message);
    TG = RG = null;
  }
  if (!TG || !RG) return false;
  [$('#thread-gl'), $('#ring-gl')].forEach((c) => c.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); TG = RG = threadMesh = ringMesh = null; threadDirty = true; setPlan('a');
  }));
  return true;
};
Lab.onLayout = () => { threadDirty = true; };
Lab.onRing = () => {};

/* ---------- 啟動 ---------- */
fillRing();
setPlan(location.hash === '#b' ? 'b' : 'a');
