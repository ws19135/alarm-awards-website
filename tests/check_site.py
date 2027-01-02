"""建置後的內容與連結檢查：python3 build.py && python3 tests/check_site.py

確認原有內容沒有遺失（以 data/ 為準）、內部連結與錨點有效、noindex 保留。
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
SITE = ROOT / '_site'
pages = {p.relative_to(SITE).as_posix(): p.read_text(encoding='utf-8') for p in SITE.rglob('*.html')}
load = lambda n: json.loads((ROOT / n).read_text(encoding='utf-8'))
editions = {p.stem: load(p.relative_to(ROOT).as_posix()) for p in (ROOT / 'data/editions').glob('*.json')}
editorial = load('data/editorial.json')
shows = load('data/shows.json')
text = lambda name: html.unescape(pages[name])
results = []


def check(label, ok, detail=''):
    results.append(ok)
    print(('PASS' if ok else 'FAIL'), label, detail)


total = sum(len(e['awards']) for e in editions.values())
check('榮耀名人堂收錄所有得獎紀錄', text('winners/index.html').count('<article class="winner"') == total, f'{total} 筆')
for year, e in editions.items():
    page = text(f'{year}/index.html')
    missing = [a['award'] for a in e['awards'] if a['award'] not in page or a['winner'] not in page]
    check(f'{year} 年度頁得獎名單完整', not missing and page.count('<article class="winner"') == len(e['awards']), f'{len(e["awards"])} 座')
    if e.get('intro'):
        check(f'{year} 主辦方介紹文字逐字保留', all(line in page for p in e['intro'] for line in p))
    for item in e.get('sponsors', []) + e.get('co_organizers', []):
        check(f'{year} 合作夥伴 {item["name"]}', item['name'] in page and item['name'] in text('partners/index.html'))
for year, e in editions.items():
    if e.get('nominees'):
        names = [x['name'] for x in load(e['nominees'])['shows']]
        page = text(f'{year}/index.html')
        hall = page.split('id="nominees"', 1)[-1].split('id="gathering"', 1)[0]
        check(f'{year} 入圍展廳收錄所有節目', hall.count('<button type="button" class="nh-card">') == len(names)
              and all(f'<span class="nh-name">{n}</span>' in hall for n in names), f'{len(names)} 個')
        order = [page.find(f'id="{k}"') for k in ('winners', 'nominees', 'gathering', 'method', 'news', 'partners')]
        check(f'{year} 段落順序：得獎、入圍、典禮與沙龍、評選、新聞、夥伴', -1 not in order and order == sorted(order))
        rail = re.findall(r'<a href="#(\w+)">', page.split('class="story-rail"', 1)[1].split('</nav>', 1)[0])
        check(f'{year} 頁內導覽和段落同順序', rail == ['winners', 'nominees', 'gathering', 'method', 'news', 'partners'])
check('每個得獎節目都有獨立頁', all(f'winners/{s["slug"]}/index.html' in pages for s in shows
                               if any(a['show'] == s['slug'] for e in editions.values() for a in e['awards'])))
news = text('news/index.html')
check('媒體連結全部保留', all(m['url'] in news for m in editorial['media']), f'{len(editorial["media"])} 筆')
for kind, folder in (('press', 'press'), ('articles', 'articles')):
    for x in editorial[kind]:
        page = text(f'{folder}/{x["id"]}.html')
        check(f'{folder}/{x["id"]} 內文完整', x['title'] in page and all(p in page for _, p in x['body']))
method = text('2026/index.html')
check('評審長 5 位與照片', all(f'judges/{j}.jpg' in method or f'judges/{j}.webp' in method for j in ('hao', 'wei', 'wan', 'hsieh', 'andy')))
check('知識沙龍 4 場', text('events/index.html').count('知識沙龍</span>') == 4)
check('第三屆維持籌備中', '籌備中' in text('2027/index.html'))
check('首頁主標保留', '好聲音，<br>值得被聽見。' in pages['index.html'])
check('首頁 8 段', len(re.findall(r'<section[\s>]', pages['index.html'])) == 8)
check('頁尾沒有原型備註', not any('網站概念原型' in t for t in pages.values()))
sys.path.insert(0, str(ROOT / 'scripts'))
from fonts import site_chars
missing = {c for c in site_chars() - set(load('assets/fonts/chars.json')) if ord(c) > 0x2e7f}
check('標題字型包含全站用字（缺字請跑 scripts/fonts.py）', not missing, ''.join(sorted(missing))[:40])
check('每頁都有 noindex', all('content="noindex,nofollow"' in t for t in pages.values()), f'{len(pages)} 頁')
check('每頁只有一個 h1', not [n for n, t in pages.items() if len(re.findall(r'<h1[\s>]', t)) != 1],
      str([n for n, t in pages.items() if len(re.findall(r'<h1[\s>]', t)) != 1][:5]))
check('圖片都有 alt', not [n for n, t in pages.items() if re.search(r'<img(?![^>]*\balt=)[^>]*>', t)])

broken = []
for name, body in pages.items():
    ids = re.findall(r'\sid="([^"]+)"', body)
    if len(ids) != len(set(ids)):
        broken.append((name, '重複 id', sorted({i for i in ids if ids.count(i) > 1})[:3]))
    body = re.sub(r'<script[^>]*>.*?</script>', '', body, flags=re.S)
    for url in re.findall(r'\s(?:href|src)="([^"]*)"', body) + [u.split()[0] for s in re.findall(r'srcset="([^"]+)"', body) for u in s.split(',')]:
        if re.match(r'https?:|data:|mailto:', url) or 'podcast-covers' in url:
            continue
        path, _, frag = url.partition('#')
        target = (SITE / name) if not path else (SITE / name).parent / path
        if target.is_dir():
            target = target / 'index.html'
        if not target.exists():
            broken.append((name, url))
        elif frag and frag != 'main' and f'id="{frag}"' not in target.read_text(encoding='utf-8'):
            broken.append((name, url, '錨點'))
check('內部連結、圖片與錨點有效', not broken, str(broken[:8]))
sitemap = (SITE / 'sitemap.xml').read_text(encoding='utf-8')
check('sitemap 有新模組', all(f'/{p}/</loc>' in sitemap for p in ('discover', 'quiz', 'creators', 'events', 'partners')))
print(f'\n{sum(results)} / {len(results)} 通過')
sys.exit(0 if all(results) else 1)
