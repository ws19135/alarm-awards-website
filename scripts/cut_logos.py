#!/usr/bin/env python3
"""合作夥伴標誌去背（原圖皆為白底），裁掉留白後另存 *-t.png；原檔保留。"""
import json
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
for data in sorted((ROOT / 'data/editions').glob('*.json')):
    d = json.loads(data.read_text(encoding='utf-8'))
    text = data.read_text(encoding='utf-8')
    for item in d.get('co_organizers', []) + d.get('sponsors', []):
        src = ROOT / item['logo']
        if src.stem.endswith('-t'):
            continue
        a = np.array(Image.open(src).convert('RGB')).astype(float)
        # 越接近白色越透明；邊緣像素把白底色扣掉，避免在底色上出現白邊
        alpha = np.clip((255 - a.min(2) - 8) / 64, 0, 1)
        safe = np.maximum(alpha, 1e-3)[..., None]
        rgb = np.clip((a - (1 - alpha[..., None]) * 255) / safe, 0, 255)
        out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
        ys, xs = np.where(alpha > 0.06)
        out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        dst = src.with_name(src.stem + '-t.png')
        Image.fromarray(out, 'RGBA').save(dst, optimize=True)
        old = item['logo']
        new = str(dst.relative_to(ROOT))
        block = text[text.index(f'"{old}"'):]
        head, tail = text[:text.index(f'"{old}"')], block
        end = tail.index('}')
        seg = tail[:end].replace(f'"{old}"', f'"{new}"')
        seg = seg.replace(f'"width": {item["width"]}', f'"width": {out.shape[1]}').replace(f'"height": {item["height"]}', f'"height": {out.shape[0]}')
        text = head + seg + tail[end:]
        print(new, out.shape[1], out.shape[0])
    data.write_text(text, encoding='utf-8')
