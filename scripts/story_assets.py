#!/usr/bin/env python3
"""首頁 3D 開場故事的衍生圖。需要 numpy、opencv-python。

- covers.webp：第二屆所有入圍節目封面，依 data/nominees/2026.json 的順序拼成一張（每列 8 個）。
- face-1~3.webp：小鬧的臉攤平成貼圖，嘴巴全開、半開、微開，說話時輪流使用。
  原圖：motion-lab/story/mascot-1672.webp（Owner 提供）。
assets/vendor/three.js 由 motion-lab/story/three-entry.js 打包（three 0.186.1，MIT）：
  npx esbuild three-entry.js --bundle --minify --format=esm --target=es2020 --legal-comments=inline
"""
import json
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets/img/story'
OUT.mkdir(parents=True, exist_ok=True)
COLS, CELL = 8, 200

shows = json.loads((ROOT / 'data/nominees/2026.json').read_text(encoding='utf-8'))['shows']
rows = -(-len(shows) // COLS)
sheet = np.zeros((rows * CELL, COLS * CELL, 3), np.uint8)
for i, show in enumerate(shows):
    img = cv2.imread(str(ROOT / f'assets/img/nominees/2026/{show["slug"]}.webp'))
    y, x = i // COLS * CELL, i % COLS * CELL
    sheet[y:y + CELL, x:x + CELL] = cv2.resize(img, (CELL, CELL), interpolation=cv2.INTER_AREA)
cv2.imwrite(str(OUT / 'covers.webp'), sheet, [cv2.IMWRITE_WEBP_QUALITY, 82])

src = cv2.imread(str(ROOT / 'motion-lab/story/mascot-1672.webp'))
k, size, turn = src.shape[1] / 1200, 768, np.radians(11)
u, v = np.meshgrid(np.linspace(-1, 1, size), np.linspace(-1, 1, size))
rx, ry = 180 * k, 139 * k                       # 臉是傾斜 11 度的橢圓，中心 (557, 275)
px = 557 * k + np.cos(turn) * u * rx - np.sin(turn) * v * ry
py = 275 * k + np.sin(turn) * u * rx + np.cos(turn) * v * ry


def face(open_):
    """沿嘴巴的角度往上收合；open_=1 為原圖。"""
    a, mx, my, h, end = np.radians(13), 730, 372, 78, 2.1
    p = (px - mx) * np.cos(a) + (py - my) * np.sin(a)
    n = -(px - mx) * np.sin(a) + (py - my) * np.cos(a)
    w, t = np.clip(1 - np.abs(p / 66) ** 6, 0, 1), n / h
    s = np.where(t < 0, t, np.where(t < open_, t / open_, np.where(t < end, 1 + (t - open_) * (end - 1) / (end - open_), t)))
    n = ((1 - w) * t + w * s) * h
    return cv2.remap(src, (mx + p * np.cos(a) - n * np.sin(a)).astype(np.float32),
                     (my + p * np.sin(a) + n * np.cos(a)).astype(np.float32), cv2.INTER_CUBIC)


for name, open_ in ((1, 1), (2, .62), (3, .36)):
    cv2.imwrite(str(OUT / f'face-{name}.webp'), face(open_), [cv2.IMWRITE_WEBP_QUALITY, 82])
