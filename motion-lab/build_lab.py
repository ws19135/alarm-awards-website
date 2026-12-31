#!/usr/bin/env python3
"""Motion Lab（V4.1 原型）：讀現有資料，產出單一自足 HTML。

用法：python3 motion-lab/build_lab.py <節目封面資料夾> [輸出檔]
封面檔名為 <apple_id>.jpg（scripts/fetch_podcast_covers.py 下載的那批）。
原型不進正式網站：build.py 不會讀這個資料夾。
"""
import base64, io, json, re, sys
from html import escape
from pathlib import Path
from PIL import Image

LAB = Path(__file__).resolve().parent
ROOT = LAB.parent
SITE = 'https://ws19135.github.io/alarm-awards-website/'


def load(name):
    return json.loads((ROOT / 'data' / name).read_text(encoding='utf-8'))


def uri(path, width=None, quality=78, alpha=False):
    """圖片縮圖後轉成 data URI。"""
    im = Image.open(path)
    im = im.convert('RGBA' if alpha else 'RGB')
    if width and im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=quality, lossless=(path.name == 'thread.webp'), method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()


def collect(covers):
    shows = {s['slug']: s for s in load('shows.json')}
    discovery = load('discovery.json')
    editorial = load('editorial.json')
    editions = {y: load(f'editions/{y}.json') for y in (2025, 2026)}
    used = {a['show'] for e in editions.values() for a in e['awards']}
    out = {}
    for slug in sorted(used):
        s = shows[slug]
        cover = ROOT / s['cover'] if 'cover' in s else covers / f"{s['apple_id']}.jpg"
        history = [{'year': y, 'award': a['award'], 'winner': a['winner']}
                   for y, e in editions.items() for a in e['awards'] if a['show'] == slug]
        related = [{'title': r['title'], 'url': SITE + ('articles/' if 'category' not in r else 'press/') + r['id'] + '/'}
                   for r in editorial['press']
                   if s['name'] in json.dumps(r, ensure_ascii=False)]
        out[slug] = {
            'name': s['name'],
            'cover': uri(cover, 320, 76) if cover.exists() else '',
            'history': history,
            'intro': discovery['shows'].get(slug, {}).get('reason', ''),
            'topics': discovery['shows'].get(slug, {}).get('topics', []),
            'listen': f"https://podcasts.apple.com/tw/podcast/id{s['apple_id']}",
            'page': f'{SITE}winners/{slug}/',
            'related': related,
        }
    order = {str(y): list(dict.fromkeys(a['show'] for a in e['awards'])) for y, e in editions.items()}
    return out, order, editions, discovery


def build(covers, dest):
    shows, order, editions, discovery = collect(covers)
    events = load('events.json')
    e26 = editions[2026]
    a = LAB / 'assets'
    img = ROOT / 'assets/img'
    poses = {p.stem[4:]: uri(p, 300, 84, alpha=True) for p in sorted(a.glob('nao-*.webp'))}

    def nao(pose, cls=''):
        return f'<div class="nao {cls}" data-pose="{pose}" aria-hidden="true"><img src="{poses[pose]}" alt=""></div>'

    missing = [v['name'] for v in shows.values() if not v['cover']]
    rows = ''.join(
        f'<tr data-year="{y}"><td>{y}</td><td>{escape(x["award"])}</td>'
        f'<td>{escape(shows[x["show"]]["name"])}</td><td>{escape(x["winner"])}</td></tr>'
        for y in (2026, 2025) for x in editions[y]['awards'])
    chips = ''.join(
        f'<button type="button" class="chip" data-mood="{escape(m["id"])}">{escape(m.get("label") or m.get("title"))}</button>'
        for m in discovery['scenarios'])
    steps = ''.join(f'<li><b>0{i}</b><span>{t}</span></li>' for i, t in enumerate(
        ['研擬辦法', '資格審查', 'AI 初篩', '召集統整', '真人決審'], 1))
    talks = ''.join(
        f'<li><img src="{uri(ROOT / ev["image"], 420, 72)}" alt="{escape(ev["title"])}宣傳圖" loading="lazy">'
        f'<h3>{escape(ev["title"])}</h3><p>{ev["date"][5:].replace("-", "/")}　'
        f'{escape("、".join(s[0] for s in ev["speakers"]))}</p></li>'
        for ev in events if ev.get('type') == '知識沙龍')
    news = ''.join(
        f'<li><a href="{SITE}press/{r["id"]}/" target="_blank" rel="noopener"><time>{r["date"]}</time>{escape(r["title"])}</a></li>'
        for r in load('editorial.json')['press'])

    def section(node, side, body, extra=''):
        return f'<section class="node" id="{node}" data-node="{node}" data-side="{side}" {extra}><div class="inner">{body}</div></section>'

    body = ''.join([
        section('opening', 'right', f'''
<img class="kv" src="{uri(img / 'kv-2026-800.webp', 800, 80)}" alt="第二屆鬧鐘獎黑金金鈸主視覺">
<div class="hero-copy"><h1><span>好聲音，</span><span>值得被聽見。</span></h1>
<p class="claim">循著聲音，遇見榮耀。</p>
<p>往下滑，金線會帶你走過每一屆；往回滑，它原路收回。</p>
<button type="button" class="btn" id="strike">敲一下金鈸</button></div>'''),
        section('mission', 'left', f'''{nao('guide')}
<h2>讓好聲音被聽見，<br>讓創作者被看見。</h2>
<p>聲音把人串在一起。一條線，從創作者出發，經過每一場盛典，抵達正在聽的你。</p>'''),
        section('journey', 'right', f'''<h2>一屆接一屆，線不斷。</h2>
<ol class="journey">
<li><i></i><b>2025</b><h3>第一屆</h3><p>8 項榮耀，起點。</p></li>
<li><i></i><b>2026</b><h3>第二屆</h3><p>日本石垣島，19 大獎。</p></li>
<li><i></i><b>2027</b><h3>第三屆</h3><p>籌備中，正式資訊另行公告。</p></li></ol>'''),
        section('hall', 'left', f'''<h2>聲音星環</h2>
<p class="lead">拖曳、左右滑動或用方向鍵轉動；點一張封面，看它的故事。</p>
<div class="ring-tools">
  <div class="seg" role="group" aria-label="屆次"><button type="button" data-year="2026" aria-pressed="true">2026 得獎節目</button><button type="button" data-year="2025" aria-pressed="false">2025</button><button type="button" disabled title="尚未公布">2027 尚未公布</button></div>
  <div class="seg" role="group" aria-label="展示模式"><button type="button" data-mode="shows" aria-pressed="true">節目</button><button type="button" data-mode="creators" aria-pressed="false">創作者</button></div>
</div>
<p class="demo-note" id="demo-note" hidden></p>
<div class="constellation">
  <div class="stage" id="stage" tabindex="0" role="group" aria-label="得獎節目星環，左右方向鍵切換，Enter 查看介紹">
    <canvas id="ring-gl" aria-hidden="true"></canvas>
    <div class="core"><span>NOW AWARDS</span><b id="core-year">2026</b><span>第二屆 · 得獎</span></div>
    <ul id="ring"></ul>
  </div>
  <aside id="panel" hidden aria-live="polite"></aside>
</div>
<div class="ring-ctrl">
  <button type="button" id="ring-prev" aria-label="上一個">←</button>
  <button type="button" id="auto" aria-pressed="true">暫停轉動</button>
  <button type="button" id="ring-next" aria-label="下一個">→</button>
  <a href="#all-winners">完整得獎名單</a>
</div>
<details id="all-winners"><summary>完整得獎名單（2025＋2026，共 {sum(len(e['awards']) for e in editions.values())} 項）</summary>
<label class="search">搜尋 <input type="search" id="q" placeholder="節目、創作者或獎項"></label>
<div class="table-wrap"><table><thead><tr><th>屆</th><th>獎項</th><th>節目</th><th>得獎者</th></tr></thead><tbody>{rows}</tbody></table></div></details>'''),
        section('discovery', 'right', f'''{nao('think')}<h2>今天，想聽點什麼？</h2>
<div class="chips">{chips}</div><div class="pick" id="pick" aria-live="polite"><p>選一個心情，小鬧幫你挑一檔。</p></div>'''),
        section('ceremony', 'left', f'''{nao('celebrate', 'right')}<h2>站在一起的那一刻。</h2>
<div class="photos"><figure><img src="{uri(img / 'group-2025-800.webp', 800, 74)}" alt="第一屆鬧鐘獎合影" loading="lazy"><figcaption>2025 第一屆合影</figcaption></figure>
<figure><img src="{uri(img / 'trip/poster.webp', 600, 74)}" alt="第二屆石垣島典禮宣傳圖" loading="lazy"><figcaption>2026 石垣島典禮宣傳圖（現場照片待提供）</figcaption></figure></div>'''),
        section('listen', 'right', f'''<h2>不只流量，更看見價值。</h2><p class="lead">第二屆評選：AI 輔助初篩，得獎名單由專業評審團裁決。</p><ol class="five">{steps}</ol>'''),
        section('talks', 'left', f'''{nao('guide', 'right')}<h2>知識沙龍，在海風裡。</h2><ul class="talks">{talks}</ul>'''),
        section('media', 'right', f'''{nao('announce')}<h2>最新消息</h2><ul class="news">{news}</ul>'''),
        section('next', 'left', f'''{nao('forward')}<h2>下一次鐘響，<br>期待有你。</h2>
<p>第三屆籌備中。先把喜歡的聲音收好，我們明年見。</p>
<canvas class="finale" width="720" height="360" aria-hidden="true"></canvas>
<div class="turn"><button type="button" id="turn" aria-label="看小鬧的四個視角"><img src="{poses['turn-1']}" alt="小鬧正面"></button><p>點小鬧看四個視角（展示板的 4 張圖切換，不是 3D 模型）。</p></div>
{nao('thanks', 'inline')}'''),
    ])

    data = {
        'shows': shows, 'order': order, 'poses': poses,
        'thread': uri(a / 'thread.webp', alpha=True),
        'moods': [{'id': m['id'], 'topics': m.get('topics') or [m.get('topic')]} for m in discovery['scenarios']],
    }
    css = (LAB / 'lab.css').read_text(encoding='utf-8')
    js = (LAB / 'lab.js').read_text(encoding='utf-8') + (LAB / 'gl.js').read_text(encoding='utf-8')
    blob = json.dumps(data, ensure_ascii=False).replace('</', '<\\/')
    page = f'''<!doctype html>
<html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>鬧鐘獎 Motion Lab</title>
<meta name="claude:search" content="鬧鐘獎 NOW AWARDS 的動畫原型：金色引導線、小鬧情境動作與得獎節目聲音星環。可切換 A 版（2.5D）與 B 版（WebGL 立體）比較。">
<meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=Noto+Serif+TC:wght@600;900&display=swap">
<style>{css}</style></head>
<body data-plan="a">
<header class="bar"><strong>鬧鐘獎 Motion Lab</strong>
<div class="seg" role="group" aria-label="原型版本"><button type="button" data-plan="a" aria-pressed="true">A 輕量版</button><button type="button" data-plan="b" aria-pressed="false">B 立體版</button></div>
<span id="plan-note">SVG 路徑＋PDF 金屬材質＋2.5D 星環</span></header>
<canvas id="thread" aria-hidden="true"></canvas><canvas id="thread-gl" aria-hidden="true"></canvas>
<main>{body}</main>
<footer><p>原型僅供挑選動畫方向，尚未併入網站。節目介紹文字待主辦確認。</p></footer>
<script type="application/json" id="data">{blob}</script>
<script>{js}</script>
</body></html>'''
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(page, encoding='utf-8')
    print(f'{dest}  {dest.stat().st_size // 1024} KB  節目 {len(shows)} 檔'
          + (f'  缺封面：{"、".join(missing)}' if missing else ''))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    build(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else LAB / 'dist/index.html')
