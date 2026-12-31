"""把 assets/img 的 JPG 轉成 WebP（寬圖另出 800px 版）。

新增照片後在本機跑一次，產出的 .webp 一起 commit；網站建置與部署不需要 Pillow。
需要：pip install pillow
"""
import pathlib

from PIL import Image

IMG = pathlib.Path(__file__).resolve().parents[1] / 'assets/img'


def save(image, target, quality=80):
    image.save(target, 'WEBP', quality=quality, method=6)
    print(f'{target.relative_to(IMG)}  {image.size[0]}x{image.size[1]}  {target.stat().st_size // 1024} KB')


for source in sorted(IMG.rglob('*.jpg')):
    with Image.open(source) as opened:
        image = opened.convert('RGB')
    if source.name == 'mascot.jpg':
        # 小鬧在橫幅中央，裁成正方形當頭像用（不改造型、不重新生成）
        save(image.crop((253, 0, 928, 675)).resize((520, 520), Image.LANCZOS), source.with_suffix('.webp'), 82)
        continue
    save(image, source.with_suffix('.webp'))
    width, height = image.size
    if width > 1000:
        save(image.resize((800, round(height * 800 / width)), Image.LANCZOS),
             source.with_name(source.stem + '-800.webp'))
