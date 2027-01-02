/* 首頁開場故事（3D）：有人開口 → 聲波點亮所有入圍節目 → 金鈸敲響，封面退場，回到主視覺。
   由 gravity.js 在裝置合適時才載入；載入失敗會退回原本的開場。 */
import * as THREE from './vendor/three.js';

const COLS = 8;                                // covers.webp 每列張數，和 scripts/story_assets.py 一致
const SAY = 3.6, BOOM = 8.6, END = 12.6;       // 開口、金鈸敲響、封面全部退場（秒）
const SPEED = 2.6, WAVES = [SAY, 5, 6.4, BOOM]; // 聲波速度與出發時間
const REST = 24;                               // 演完後這麼久沒有互動，就慢慢停下來省電
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => 1 - Math.pow(1 - clamp(t), 4);
const lerp = (a, b, t) => a + (b - a) * t;
let tex;

const IMAGES = {
  wall: './img/kv-2026.webp', cymbal: './img/gravity/cymbal-face.webp', covers: './img/story/covers.webp',
  face1: './img/story/face-1.webp', face2: './img/story/face-2.webp', face3: './img/story/face-3.webp',
};
async function loadImages() {
  const loader = new THREE.TextureLoader();
  const list = await Promise.all(Object.entries(IMAGES).map(async ([name, path]) => {
    const t = await loader.loadAsync(new URL(path, import.meta.url).href);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return [name, t];
  }));
  return Object.fromEntries(list);
}

/* ---------- 零件 ---------- */
function dust(n, box, size = .035) {
  const pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = (Math.random() - .5) * box[k];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), r = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, '#fff'); r.addColorStop(.3, '#ffdf9a'); r.addColorStop(1, '#0000'); x.fillStyle = r; x.fillRect(0, 0, 32, 32);
  return new THREE.Points(g, new THREE.PointsMaterial({ size, map: new THREE.CanvasTexture(c), color: '#ffd68a', transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending }));
}
function shadow(w, d) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, '#000d'); r.addColorStop(1, '#0000'); x.fillStyle = r; x.fillRect(0, 0, 128, 128);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
}
function studio(scene, renderer) {
  const e = new THREE.Scene(); e.background = new THREE.Color('#1a1006');
  const bar = (c, i, sx, sy, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
  bar('#fff1cf', 7, 5, 2, 0, 7, 3); bar('#ffd590', 5, 1.4, 7, -7, 1, 3); bar('#ffe3b0', 6, 1, 7, 7, 2, 2); bar('#c27a2a', 2, 9, 3, 0, -6, 3); bar('#ffcf86', 2.2, 3, 3, 1, 1, 9);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(e, .03).texture;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
}
function disc(r, map, thick = .05, dome = .05) {
  const P = [[0, thick / 2 + dome * 1.5], [.1, thick / 2 + dome * 1.3], [.18, thick / 2 + dome], [.96, thick / 2], [1, thick / 4], [1, -thick / 4], [.96, -thick / 2], [0, -thick / 2 + dome * .6]].map(([x, y]) => new THREE.Vector2(x * r, y * r));
  const g = new THREE.LatheGeometry(P, 128), a = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < a.count; i++) uv.setXY(i, .5 + a.getX(i) / r * .485, .5 - a.getZ(i) / r * .485);
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, metalness: .72, roughness: .33, envMapIntensity: 1.25, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .32 }));
}
const gold = () => new THREE.MeshStandardMaterial({ color: '#efb050', metalness: .82, roughness: .34, envMapIntensity: 1.35, emissive: '#8a5210', emissiveIntensity: .42 });
function nao3d() {
  const G = new THREE.Group(), body = new THREE.Group(), M = gold(), u = 1 / 139, X = (x, y, z = 0) => new THREE.Vector3((x - 557) * u, (275 - y) * u, z);
  const tube = (pts, r, seg = 48) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 14), M);
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), M); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };
  const plate = (ax, ay, rot, map, face) => {
    const g = new THREE.Group(), t = .085, P = [[0, t], [.955, t], [.985, t * .8], [1, t * .35], [1, -t * .35], [.985, -t * .8], [.955, -t], [0, -t]].map(([x, y]) => new THREE.Vector2(x, y));
    const rim = new THREE.Mesh(new THREE.LatheGeometry(P, 128), M); rim.rotation.x = Math.PI / 2;
    const cap = (m, z, flip) => { const c = new THREE.Mesh(new THREE.CircleGeometry(.968, 96), new THREE.MeshStandardMaterial({ map: m, emissiveMap: m, emissive: '#fff', emissiveIntensity: .62, metalness: .25, roughness: .42, envMapIntensity: .55 })); c.position.z = z; if (flip) c.rotation.y = Math.PI; return c; };
    g.add(rim, cap(face || map, t + .002), cap(map, -t - .002, true)); g.scale.set(ax, ay, 1); const o = new THREE.Group(); o.add(g); o.rotation.z = rot; return o;
  };
  const face = tex.face1, cym = tex.cymbal;
  const front = plate(1.295, 1, -.19, cym, face), tail = plate(.9, .62, .56, cym); tail.position.copy(X(706, 380, -.3));
  const strap = tube([X(520, 140, -.1), X(552, 106, -.16), X(590, 89, -.2), X(630, 84, -.22), X(668, 92, -.24), X(704, 122, -.25), X(732, 168, -.26), X(762, 208, -.27), X(800, 230, -.28), X(845, 235, -.3), X(872, 250, -.31), X(878, 275, -.31), X(862, 298, -.3), X(800, 322, -.3)], .05, 96);
  body.add(front, tail, strap);
  const arm = new THREE.Group(), sh = X(392, 328); arm.position.copy(sh); const A = (x, y, z = 0) => X(x, y, z).sub(sh);
  arm.add(tube([A(405, 335), A(372, 318), A(352, 290), A(343, 262)], .085)); const hand = new THREE.Group(); hand.position.copy(A(336, 240)); hand.add(ball(.155, 0, 0, 0, 1, 1.05, .8));
  [[-.17, .1, .9], [-.07, .2, .28], [.06, .21, -.2], [.16, .05, -1.1]].forEach(([x, y, r]) => { const f = new THREE.Mesh(new THREE.CapsuleGeometry(.052, .13, 6, 12), M); f.position.set(x, y, .02); f.rotation.z = r; hand.add(f); }); arm.add(hand); body.add(arm);
  const leg = (x, z) => {
    const L = new THREE.Group(); L.position.set(x, -.86, z); const knee = new THREE.Group(); knee.position.y = -.26;
    L.add(tube([new THREE.Vector3(0, .1, 0), new THREE.Vector3(.01, -.1, 0), new THREE.Vector3(0, -.28, 0)], .1)); knee.add(tube([new THREE.Vector3(0, .02, 0), new THREE.Vector3(0, -.28, 0)], .1, 8));
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(.2, .06, 14, 40), M); cuff.rotation.x = Math.PI / 2; cuff.position.y = -.25; const ank = new THREE.Mesh(new THREE.CylinderGeometry(.19, .25, .24, 32), M); ank.position.y = -.36;
    const sole = new THREE.Mesh(new THREE.CylinderGeometry(.315, .315, .08, 40), M); sole.scale.z = 1.35; sole.position.set(0, -.64, .1); knee.add(cuff, ank, ball(.31, 0, -.47, .1, 1, .72, 1.3), sole); L.add(knee); L.userData = { knee }; G.add(L); return L;
  };
  const l1 = leg(-.42, 0), l2 = leg(.4, -.02); G.add(body); return { G, body, arm, hand, l1, l2, strap, tail };
}
function studioMic() {
  const G = new THREE.Group(), M = gold(), dark = new THREE.MeshStandardMaterial({ color: '#1c130a', metalness: .8, roughness: .35, envMapIntensity: 1.4 });
  const add = (g, m, x, y, z, p = G) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#e9b25a'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#2a1905';
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(i * 16 + (k % 2 ? 8 : 0) + 4, k * 16 + 8, 5.4, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 5); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mesh = new THREE.MeshStandardMaterial({ map: t, metalness: .75, roughness: .35, envMapIntensity: 1.4, emissive: '#6b400c', emissiveIntensity: .3 });
  add(new THREE.CylinderGeometry(.46, .5, .07, 64), dark, 0, .035, 0); add(new THREE.TorusGeometry(.47, .018, 10, 64), M, 0, .075, 0).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(.032, .032, 1.05, 20), M, 0, .58, 0);
  const head = new THREE.Group(); head.position.y = 1.5; G.add(head);
  const H = [[0, .56], [.13, .545], [.22, .49], [.265, .4], [.275, .28], [.275, .06]].map(([a, b]) => new THREE.Vector2(a, b)).reverse();
  add(new THREE.LatheGeometry(H, 64), mesh, 0, 0, 0, head); add(new THREE.CylinderGeometry(.285, .285, .06, 64), M, 0, .04, 0, head);
  add(new THREE.CylinderGeometry(.265, .23, .46, 64), dark, 0, -.22, 0, head); add(new THREE.CylinderGeometry(.235, .2, .05, 64), M, 0, -.47, 0, head);
  add(new THREE.TorusGeometry(.4, .028, 14, 72), M, 0, -.12, 0, head).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .6, r = add(new THREE.CylinderGeometry(.009, .009, .14, 8), M, Math.cos(a) * .33, -.12, Math.sin(a) * .33, head); r.rotation.set(0, -a, Math.PI / 2); }
  const lamp = add(new THREE.SphereGeometry(.032, 20, 14), new THREE.MeshBasicMaterial({ color: '#ff4a26', toneMapped: false }), 0, -.2, .262, head);
  return { G, head, lamp };
}

/* ---------- 場景與三幕動作 ---------- */
function build({ scene, camera, renderer, p, count, onAct }) {
  studio(scene, renderer);
  const wallG = new THREE.CylinderGeometry(11, 11, 8.6, 64, 1, true, Math.PI * .5, Math.PI); wallG.scale(-1, 1, 1);
  // 原圖占中間 0.62π，兩側鏡射延伸，超寬螢幕才不會看到邊緣
  const wuv = wallG.attributes.uv; for (let k = 0; k < wuv.count; k++) wuv.setX(k, (wuv.getX(k) - .19) / .62);
  tex.wall.wrapS = THREE.MirroredRepeatWrapping;
  const wall = new THREE.Mesh(wallG, new THREE.MeshBasicMaterial({ map: tex.wall, toneMapped: false, side: THREE.DoubleSide })); wall.position.set(0, 3.1, 4.2); scene.add(wall);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(11, 96), new THREE.MeshStandardMaterial({ color: '#1b1107', metalness: .7, roughness: .3, envMapIntensity: .3, transparent: true, opacity: .84 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  // 聲波：以麥克風為圓心的金色粒子
  const pts = []; for (let r = 0; r < 74; r++) { const R = .55 + r * .135, c = Math.round(R * 36); for (let i = 0; i < c; i++) pts.push(R, i / c * Math.PI * 2 + r * .37, Math.random()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  const U = { t: { value: 0 }, h: { value: new THREE.Vector4(-9, -9, -9, -9) }, d: { value: 1 }, k: { value: 0 } };
  const sea = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float t,d,k;uniform vec4 h;varying float b;
      float w(float R,float s){float q=t-s;float x=R-q*${SPEED.toFixed(1)};return q>0.?(exp(-x*x*7.)+.45*exp(-(x+.55)*(x+.55)*11.))*exp(-q*.34)*step(q,7.):0.;}
      void main(){float R=position.x,a=position.y;float e=w(R,h.x)+w(R,h.y)+w(R,h.z)+w(R,h.w);
      float y=.03+e*.5*smoothstep(.3,1.6,R);vec4 m=modelViewMatrix*vec4(cos(a)*R,y,sin(a)*R,1.);
      b=(k*(.16+.16*position.z)+e*1.25)*smoothstep(10.4,5.,R);gl_PointSize=d*(1.4+e*2.3)*(13./-m.z);gl_Position=projectionMatrix*m;}`,
    fragmentShader: 'varying float b;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;gl_FragColor=vec4(mix(vec3(.85,.52,.18),vec3(1.,.9,.66),clamp(b,0.,1.))*b*smoothstep(.5,.1,r),1.);}' })); sea.renderOrder = 2; scene.add(sea);
  // 入圍節目封面：全部取自同一張拼圖，聲波經過才亮起來
  const rows = Math.ceil(count / COLS);
  const cards = Array.from({ length: count }, (_, i) => {
    const plane = new THREE.PlaneGeometry(.8, .8), uv = plane.attributes.uv, pad = .006;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (i % COLS + lerp(pad, 1 - pad, uv.getX(k))) / COLS, 1 - (Math.floor(i / COLS) + 1 - lerp(pad, 1 - pad, uv.getY(k))) / rows);
    const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: tex.covers, transparent: true, toneMapped: false })), rim = new THREE.Mesh(new THREE.PlaneGeometry(.85, .85), new THREE.MeshBasicMaterial({ color: '#f0c069', transparent: true, toneMapped: false })); rim.position.z = -.01; m.add(rim);
    const col = i % 8, row = (i * 3 + (i >> 3)) % 4, rnd = n => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); }; scene.add(m); m.renderOrder = 4; rim.renderOrder = 3;
    return { m, rim, off: rnd(3), sx: (col - 3.5) * 1.62 + (row % 2 ? .4 : -.4) + (rnd(1) - .5) * .3, sy: .8 + row * 1.02 + (rnd(2) - .5) * .22, sz: -2.2 - rnd(4) * 1.5 };
  });
  const { G: mic, head, lamp } = studioMic(); scene.add(mic); const n = nao3d(); scene.add(n.G);
  const mats = new Map(); [mic, n.G].forEach(o => o.traverse(c => { if (c.material?.emissive) mats.set(c.material, c.material.emissiveIntensity); }));
  const halo = dust(1, [0, 0, 0], 1.1); halo.material.color.set('#ff5a30'); scene.add(halo);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6.4, 64, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { o: { value: 1 } }, vertexShader: 'varying vec2 v;varying float f;void main(){v=uv;vec3 n=normalize(normalMatrix*normal);f=abs(n.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float o;varying vec2 v;varying float f;void main(){gl_FragColor=vec4(vec3(1.,.78,.44)*pow(f,2.)*.2*o*smoothstep(0.,.5,v.y),1.);}' })); cone.renderOrder = 5; scene.add(cone);
  const sh = shadow(2.4, 1.2); sh.rotation.x = -Math.PI / 2; scene.add(sh);
  const mouths = [tex.face1, tex.face2, tex.face3], skin = []; n.G.traverse(o => { if (o.material?.map && o.geometry.type === 'CircleGeometry') skin.push(o); }); const lips = skin[0].material; // 第一片＝正臉
  const cym = tex.cymbal, hang = [[-4, 4.1, .4, 1.5, .95, .35], [4.7, 4.2, -.4, 1.5, 1.05, -.45]].map(([x, y, z, r, a, b]) => { const o = new THREE.Group(); o.add(disc(r, cym, .035)); o.position.set(x, y, z); o.rotation.set(a, 0, b); scene.add(o); return { o, y }; });
  const mote = dust(220, [12, 6, 7]); mote.position.y = 2.8; scene.add(mote); const sun = new THREE.DirectionalLight('#ffe2b0', 1); sun.position.set(-2, 7, 5); scene.add(sun);
  let hit = -9, slot = 0, next = 14, narrow = false, act = 0;
  const seek = (t) => { U.h.value.set(...WAVES); next = Math.max(14, t + 4); hit = -9; slot = 0; act = 0; };
  seek(0);
  const resize = (aspect, h) => {
    narrow = aspect < 1.25;
    camera.fov = narrow ? 46 : Math.min(42, 36 * Math.max(1, 1.78 / aspect));
    U.d.value = h / 620 * renderer.getPixelRatio();
    wall.rotation.y = narrow ? .22 : .1; wall.scale.setScalar(narrow ? 1.18 : 1);
  };
  const strike = (t) => { hit = t; U.h.value.setComponent(slot++ % 4, t + .25); next = t + 6; };
  const update = (t) => {
    if (t > next) { U.h.value.setComponent(slot++ % 4, t); next = t + 5; }
    const now = t < SAY ? 1 : t < BOOM ? 2 : 3;
    if (now !== act) { act = now; onAct(act); }
    const hx = narrow ? 1.0 : 2.45, mx = narrow ? -.75 : .45, mz = .95;
    const show = ease((t - BOOM) / 1.8), two = ease((t - SAY) / 3.6), talk = t > SAY - .2 && t < BOOM - .4 ? 1 : 0, lit = lerp(.34, 1, Math.max(show, two * .45));
    U.t.value = t; U.k.value = ease((t - 2) / 4);
    // 鏡頭：貼近麥克風 → 拉高看聲音傳開 → 回到完整舞台
    const c0 = [mx - .5, 1.72, narrow ? 5.6 : 5.1], c1 = [narrow ? 0 : 1.1, 3.35, 9], c2 = [0, 2.05, 9.1], mix = (a, b, c) => lerp(lerp(a, b, two), c, show);
    camera.position.set(mix(c0[0], c1[0], c2[0]) + p.x * .5 + (1 - two) * Math.sin(t * .4) * .1, mix(c0[1], c1[1], c2[1]) + p.y * .22, mix(c0[2] - Math.min(t, SAY) * .05, c1[2], c2[2])); camera.lookAt(mix(mx + (narrow ? .25 : .1), narrow ? 0 : .5, 0), mix(1.35, 1.45, 2), 0);
    wall.material.color.setScalar(lerp(.002 + two * .01, .6, show)); scene.environmentIntensity = lit; sun.intensity = 1.5 * lit; mats.forEach((v, m) => { m.emissiveIntensity = v * lerp(.5, 1, clamp((lit - .34) / .66)); });
    // 小鬧
    const a = clamp((t - .5) / 2.5), walk = t > .5 ? 1 - clamp((t - 2.7) / .4) : 0, k = clamp((t - hit) / 1.1), b = clamp((t - BOOM + .35) / 1.1), j = (k < 1 ? Math.sin(k * Math.PI) * .6 : 0) + (b < 1 ? Math.sin(b * Math.PI) * .85 : 0), cyc = t * 9, x = lerp(hx + 4.4, hx, a * (2 - a)), z = lerp(-1.6, .55, a);
    n.G.scale.setScalar(.86); n.G.position.set(x, 1.55 + j + Math.abs(Math.sin(cyc)) * .08 * walk, z);
    const turn = lerp(lerp(-.95, -.62, clamp((t - 2.6) / .6)), -.1, show); n.G.rotation.set(0, turn + show * p.x * .5 + p.drag, Math.sin(cyc) * .07 * walk + talk * .07 * Math.sin(t * 2.2));
    [[n.l1, 0], [n.l2, Math.PI]].forEach(([l, o]) => { const sw = Math.sin(cyc + o); l.rotation.x = sw * .62 * walk - (j > .05 ? .5 : 0); l.userData.knee.rotation.x = Math.max(0, -Math.cos(cyc + o)) * .9 * walk + (j > .05 ? .9 : 0); });
    const beat = talk * Math.abs(Math.sin(t * 7.5)) * (.6 + .4 * Math.sin(t * 2.3)), hello = show * .8 + talk * .5;
    n.body.scale.set(1 + beat * .018, 1 + beat * .05, 1); n.body.rotation.set(-show * p.y * .12, 0, Math.sin(t * 1.8) * .03 * (1 - walk)); n.arm.rotation.z = Math.sin(t * (talk ? 4 : 8)) * .22 * hello; n.hand.rotation.z = Math.sin(t * 8 + .6) * .2 * hello; n.strap.rotation.z = Math.sin(t * 2.1) * .02 + beat * .02;
    const spoke = k < 1 && t > BOOM + 1 ? 1 : talk, open = spoke ? Math.abs(Math.sin(t * 8.5)) * (.65 + .35 * Math.sin(t * 3.1)) : 1, mouth = mouths[open > .55 ? 0 : open > .25 ? 1 : 2]; if (lips.map !== mouth) lips.map = lips.emissiveMap = mouth;
    sh.position.set(x, .012, z); sh.material.opacity = clamp(1 - j * .8);
    // 麥克風
    mic.position.set(mx, 0, mz); mic.rotation.y = .25; head.rotation.set(0, 0, -.16 + Math.sin(t * 26) * .006 * beat); const on = clamp((t - .6) / .25) * (t < SAY ? .7 + .3 * Math.sin(t * 5) : 1); lamp.material.color.setRGB(.25 + 1.1 * on, .05 + .2 * on, .03 + .08 * on); halo.position.set(mx + .05, 1.31, mz + .32); halo.material.opacity = on * .55;
    cone.position.set(mx, 3.1, mz); cone.material.uniforms.o.value = clamp(t / 1.2) * lerp(1, .35, Math.max(show, two));
    // 封面：黑暗中等待 → 聲波經過亮起 → 第三幕緩緩上升、淡出
    cards.forEach((q, i) => {
      const near = Math.hypot(q.sx - mx, q.sz - mz), heard = ease((t - SAY - near / SPEED) / .9), g = clamp((t - BOOM - .1 - q.off * 1.3) / 2.4), out = g * g * (3 - 2 * g);
      q.m.visible = out < 1; if (!q.m.visible) return;
      q.m.position.set(q.sx * (narrow ? .62 : 1) + .6, q.sy + Math.sin(t * .7 + i) * .05 + out * 1.1, q.sz - out * .8); q.m.rotation.y = -q.sx * .05;
      q.m.material.color.setScalar(lerp(.004, 1, heard)); q.m.material.opacity = (1 - out) * clamp(t / 1.5); q.rim.material.opacity = heard * .9 * (1 - out); q.m.scale.setScalar(1 + Math.sin(heard * Math.PI) * .2);
    });
    const ring = clamp((t - Math.max(BOOM, hit) - .2) / 3), kk = ring < 1 ? Math.sin(ring * 46) * .2 * (1 - ring) : 0; hang.forEach(({ o, y }, i) => { o.visible = show > 0; o.position.y = lerp(y + 4, y, show); o.children[0].rotation.y = t * .14; o.rotation.z = (i ? -.45 : .35) + Math.sin(t * .7 + i) * .04 + kk; }); mote.rotation.y = t * .02;
  };
  return { seek, resize, strike, update, nao: n.G };
}

/* ---------- 給 motion-lab/story/render-nao.js 算靜態圖用 ---------- */
export const parts = async () => { tex = await loadImages(); return { THREE, studio, nao3d, tex }; };

/* ---------- 對外：gravity.js 呼叫 ---------- */
export async function createStory({ host, count, signal, onAct, onBoom, onEnd, onLost, onNao }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'story-gl';
  canvas.setAttribute('aria-hidden', 'true');
  tex = await loadImages();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, .1, 80);
  scene.background = new THREE.Color('#060402');
  const p = { x: 0, y: 0, tx: 0, ty: 0, drag: 0, down: false, px: 0, moved: 0 };
  const show = build({ scene, camera, renderer, p, count, onAct });
  let ratio = Math.min(devicePixelRatio, innerWidth <= 860 ? 1.5 : 1.75);
  let t = 0, last = 0, raf = 0, seen = true, playing = false, boomed = false, ended = false, awake = 0, slow = 0, frames = 0, gone = false;

  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || gone) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    show.resize(w / h, h);
    camera.updateProjectionMatrix();
    if (playing) { show.update(t); renderer.render(scene, camera); }
  };
  const frame = (now) => {
    raf = 0;
    const real = last ? (now - last) / 1000 : 0, dt = Math.min(.1, real);
    last = now;
    awake = Math.max(0, awake - dt);
    t += dt * (ended ? clamp(awake / 2) : 1);      // 休息前最後兩秒逐漸慢下來
    p.x += (p.tx - p.x) * Math.min(1, dt * 4); p.y += (p.ty - p.y) * Math.min(1, dt * 4);
    if (!boomed && t >= BOOM) { boomed = true; onBoom(); }
    if (!ended && t >= END) { ended = true; awake = REST; onEnd(); }
    show.update(t);
    renderer.render(scene, camera);
    slow += real; frames++;                        // 跑不順時自動降低解析度
    if (frames === 40) { if (slow / frames > .034 && ratio > .75) { ratio = Math.max(.75, ratio * .75); size(); } slow = frames = 0; }
    run();
  };
  const run = () => { if (!raf && seen && playing && !gone && !(ended && awake <= 0)) raf = requestAnimationFrame(frame); };
  const rest = () => { cancelAnimationFrame(raf); raf = 0; last = 0; slow = frames = 0; };
  const wake = () => { if (!ended) return; awake = REST; if (!raf) last = 0; run(); };
  const play = (from = 0) => {
    t = from; p.drag = 0; boomed = ended = false; playing = true; last = 0;
    show.seek(from); run();
  };
  const strike = () => {
    if (t < BOOM) play(BOOM); else { show.strike(t); wake(); }
  };

  const on = (el, type, fn) => el.addEventListener(type, fn, { signal });
  const ray = new THREE.Raycaster();
  const overNao = (e) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
    return ray.intersectObject(show.nao, true).length > 0;
  };
  on(host, 'pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    p.tx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); p.ty = clamp(1 - (e.clientY - r.top) / r.height * 2, -1, 1);
    if (p.down) { p.drag += (e.clientX - p.px) * .009; p.moved += Math.abs(e.clientX - p.px); p.px = e.clientX; }
    wake();
  });
  on(host, 'pointerleave', () => { p.tx = p.ty = 0; });
  on(canvas, 'pointerdown', (e) => { p.down = true; p.px = e.clientX; p.moved = 0; wake(); });
  on(window, 'pointerup', (e) => { if (p.down && p.moved < 6 && e.target === canvas && overNao(e)) onNao(); p.down = false; });
  on(window, 'pointercancel', () => { p.down = false; });
  const sizes = new ResizeObserver(size);
  const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { last = 0; run(); } else rest(); }, { threshold: .05 });
  const stop = () => {
    if (gone) return;
    gone = true; rest(); sizes.disconnect(); view.disconnect(); canvas.remove(); renderer.dispose(); renderer.forceContextLoss();
  };
  on(canvas, 'webglcontextlost', () => { if (!gone) { stop(); onLost(); } });
  if (signal.aborted) { stop(); return null; }
  signal.addEventListener('abort', stop);

  host.prepend(canvas);
  size(); sizes.observe(canvas); view.observe(host);
  await renderer.compileAsync(scene, camera);
  return { play, strike, stop, BOOM, END, get time() { return t; }, get moving() { return Boolean(raf); } };
}
