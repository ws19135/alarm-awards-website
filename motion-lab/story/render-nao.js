// 用首頁開場的 3D 小鬧算出各種姿勢的去背圖，取代舊的放大去背圖。
//   python3 build.py && (cd _site && python3 -m http.server 8765)
//   node motion-lab/story/render-nao.js <輸出資料夾>   → nao-*.png，再轉成 webp 放進 assets/img/gravity/
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const out = process.argv[2];
// turn：身體轉向；lean：左右傾斜；arm：舉手；step：跨步；jump：離地；mouth：1 全開、2 半開、3 微開
const POSES = {
  'turn-1': { turn: -0.12, arm: 0.1, mouth: 1 },
  'turn-2': { turn: 1.05, arm: 0.1, mouth: 1 },
  'turn-3': { turn: 3.14, arm: 0.1, mouth: 1 },
  'turn-4': { turn: -1.05, arm: 0.1, mouth: 1 },
  forward: { turn: -0.45, lean: 0.1, arm: 0.35, step: 0.5, mouth: 1 },
  guide: { turn: 0.3, lean: -0.05, arm: -0.3, mouth: 2 },
  celebrate: { turn: -0.15, lean: 0.14, arm: -0.35, step: 0.35, jump: 1, mouth: 1 },
  announce: { turn: -0.5, lean: 0.12, arm: -0.2, mouth: 1 },
  thanks: { turn: 0.1, lean: -0.1, arm: 0.45, nod: 0.3, mouth: 3 },
  think: { turn: 0.35, lean: 0.16, arm: 0.3, mouth: 3 },
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:8765/winners/');
  const images = await page.evaluate(async (poses) => {
    const { THREE, studio, nao3d, tex } = await (await import('/assets/story.js')).parts();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(1000, 900, false);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1000 / 900, 0.1, 50);
    studio(scene, renderer);
    const sun = new THREE.DirectionalLight('#ffe2b0', 1.5); sun.position.set(-2, 7, 5); scene.add(sun);
    camera.position.set(0.2, 0.35, 9.6); camera.lookAt(0.2, -0.05, 0);
    const n = nao3d(); scene.add(n.G);
    const skin = [];
    n.G.traverse((o) => { if (o.material && o.material.map && o.geometry.type === 'CircleGeometry') skin.push(o); });
    const done = {};
    for (const [name, p] of Object.entries(poses)) {
      n.G.rotation.set(p.nod || 0, p.turn, p.lean || 0);
      n.arm.rotation.z = p.arm || 0;
      n.l1.rotation.x = p.step || 0; n.l2.rotation.x = -(p.step || 0);
      n.l1.userData.knee.rotation.x = p.jump ? 0.45 : 0; n.l2.userData.knee.rotation.x = p.jump ? 0.45 : (p.step || 0) * 0.5;
      skin[0].material.map = skin[0].material.emissiveMap = tex[`face${p.mouth}`];
      renderer.render(scene, camera);
      done[name] = renderer.domElement.toDataURL('image/png');
    }
    return done;
  }, POSES);
  for (const [name, url] of Object.entries(images)) fs.writeFileSync(path.join(out, `nao-${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
  await browser.close();
})();
