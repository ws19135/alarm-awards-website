#!/usr/bin/env python3
"""把襯線標題字精簡成只含本站用到的字（SIL OFL）。需要 fonttools、brotli 與網路。

  python3 build.py && python3 scripts/fonts.py
內容新增了沒出現過的字時重跑一次；tests/check_site.py 會提醒。
"""
import html
import json
import re
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets/fonts'


def site_chars():
    """全站頁面與互動程式可能顯示的所有字。"""
    text = ''
    for page in (ROOT / '_site').rglob('*.html'):
        body = page.read_text(encoding='utf-8')
        text += ''.join(re.findall(r'(?:data-[\w-]+|alt)="([^"]*)"', body))
        body = re.sub(r'<script.*?</script>', '', body, flags=re.S)
        text += re.sub(r'<[^>]+>', '', body)
    for code in (ROOT / 'assets').glob('*.js'):
        text += code.read_text(encoding='utf-8')
    return {c for c in html.unescape(text) if c.isprintable()} | {chr(i) for i in range(32, 127)}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    chars = site_chars()
    url = 'https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@600;900&family=Cormorant+Garamond:wght@600;700'
    css = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'curl'})).read().decode()
    faces = re.findall(r"font-family: '(.*?)';.*?font-weight: (\d+);.*?url\((.*?)\)", css, re.S)
    assert len(faces) == 4, css
    for family, weight, src in faces:
        latin = 'Cormorant' in family
        with tempfile.TemporaryDirectory() as tmp:
            ttf = Path(tmp) / 'font.ttf'
            ttf.write_bytes(urllib.request.urlopen(src).read())
            want = Path(tmp) / 'chars.txt'
            want.write_text(''.join(sorted(c for c in chars if not latin or ord(c) < 0x250)), encoding='utf-8')
            name = f'{"latin" if latin else "serif"}-{weight}.woff2'
            subprocess.run(['pyftsubset', str(ttf), f'--text-file={want}', '--flavor=woff2', '--layout-features=kern,liga',
                            f'--output-file={OUT / name}'], check=True)
            print(name, (OUT / name).stat().st_size // 1024, 'KB')
    (OUT / 'chars.json').write_text(json.dumps(''.join(sorted(chars)), ensure_ascii=False), encoding='utf-8')


if __name__ == '__main__':
    main()
