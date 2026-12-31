#!/usr/bin/env python3
"""由正式主視覺產生互動開場與 3D 金鈸要用的衍生圖（主視覺原檔不改）。

- kv-2026-plate*.webp：三個字先留白的底圖（字在純黑區，逐列補黑）。
- cymbal-face.webp：右側金鈸「攤平」成正圓紋理，讓引導線上的 3D 金鈸和主視覺一致。
- 由 motion-lab/assets 複製小鬧姿勢（原圖為 Owner 提供的角色展示板）。
"""
import shutil
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMG, OUT = ROOT / 'assets/img', ROOT / 'assets/img/gravity'
OUT.mkdir(parents=True, exist_ok=True)

kv = np.array(Image.open(IMG / 'kv-2026.jpg').convert('RGB')).astype(float)
x0, x1, y0, y1 = 716, 884, 232, 634
plate = kv.copy()
for y in range(y0, y1):
    left, right = kv[y, x0 - 8:x0].mean(0), kv[y, x1:x1 + 8].mean(0)
    t = np.linspace(0, 1, x1 - x0)[:, None]
    plate[y, x0:x1] = left * (1 - t) + right * t
for k in range(10):  # 上下緣羽化
    a = (k + 1) / 11
    for y in (y0 + k, y1 - 1 - k):
        plate[y, x0:x1] = plate[y, x0:x1] * a + kv[y, x0:x1] * (1 - a) if kv[y, x0:x1].max() < 60 else plate[y, x0:x1]
p = Image.fromarray(plate.clip(0, 255).astype(np.uint8))
p.save(OUT / 'kv-2026-plate.webp', 'WEBP', quality=84, method=6)
p.resize((800, 450), Image.LANCZOS).save(OUT / 'kv-2026-plate-800.webp', 'WEBP', quality=82, method=6)

# 只有筆畫的文字圖層：浮現時不帶底色方框
diff = np.abs(kv - plate).max(2)[y0:y1, x0:x1]
glyph = np.dstack([kv[y0:y1, x0:x1], np.clip((diff - 5) / 45, 0, 1) * 255])
Image.fromarray(glyph.clip(0, 255).astype(np.uint8), 'RGBA').save(OUT / 'kv-2026-chars.webp', 'WEBP', quality=90, method=6)

# 右側金鈸：由邊緣取樣點做橢圓擬合
rim = np.array([(1135, 152), (981, 265), (995, 215), (1005, 320), (1060, 400), (1145, 485), (1270, 570),
                (1370, 625), (1470, 650), (1220, 162), (1345, 200), (1445, 240), (1570, 320), (1035, 180)], float)
hub = np.array([1371.0, 388.0])  # 髮絲紋的放射中心
s = rim - hub
D = np.stack([s[:, 0] ** 2, s[:, 0] * s[:, 1], s[:, 1] ** 2, s[:, 0], s[:, 1]], 1)
A, B, C, E, F = np.linalg.lstsq(D, np.ones(len(s)), rcond=None)[0]
Q = np.array([[A, B / 2], [B / 2, C]])
c = -0.5 * np.linalg.solve(Q, [E, F])
w, V = np.linalg.eigh(Q / (1 + c @ Q @ c))
M = V @ np.diag(1 / np.sqrt(w)) @ V.T
print('橢圓中心', (hub + c).round(), '半軸', (1 / np.sqrt(w)).round())

N = 512
yy, xx = np.mgrid[0:N, 0:N]
u, v = (xx - N / 2 + .5) / (N / 2), (yy - N / 2 + .5) / (N / 2)
r = np.hypot(u, v)


def sample(u_, v_, rr):
    th = np.arctan2(v_, u_)
    d = np.stack([np.cos(th), np.sin(th)], -1) @ M.T
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    # 由放射中心沿 d 走到橢圓邊界
    a = np.einsum('...i,ij,...j->...', d, Q, d)
    b = d @ np.array([E, F])
    t = (-b + np.sqrt(np.maximum(b * b + 4 * a, 0))) / (2 * a)
    pt = hub + d * (t * np.minimum(rr, 0.975))[..., None]
    px, py = pt[..., 0], pt[..., 1]
    ix, iy = np.clip(px, 0, 1598), np.clip(py, 0, 898)
    fx, fy = ix % 1, iy % 1
    ix, iy = ix.astype(int), iy.astype(int)
    col = (kv[iy, ix] * ((1 - fx) * (1 - fy))[..., None] + kv[iy, ix + 1] * (fx * (1 - fy))[..., None]
           + kv[iy + 1, ix] * ((1 - fx) * fy)[..., None] + kv[iy + 1, ix + 1] * (fx * fy)[..., None])
    return col, np.clip((px - 1470) / 120, 0, 1)


col, outside = sample(u, v, r)          # outside：靠近畫面右緣的程度 0~1
mirror, _ = sample(-u, -v, r)          # 畫面外的部分用對側紋理補
col = col * (1 - outside[..., None]) + mirror * outside[..., None]
alpha = (np.clip((1.0 - r) * N / 2, 0, 1) * 255)[..., None]
face = Image.fromarray(np.concatenate([col, alpha], -1).clip(0, 255).astype(np.uint8), 'RGBA')
face.save(OUT / 'cymbal-face.webp', 'WEBP', quality=88, method=6)

for f in (ROOT / 'motion-lab/assets').glob('nao-*.webp'):
    shutil.copy(f, OUT / f.name)
print('完成', sorted(x.name for x in OUT.iterdir()))
