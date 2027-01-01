"""鬧鐘獎網站產生器：python3 build.py [輸出資料夾，預設 _site]

資料放 data/，版面放這裡。新增一屆只要加 data/editions/<年份>.json。
只用 Python 標準函式庫。
"""
import datetime
import html
import json
import pathlib
import re
import shutil
import sys

import v4

ROOT = pathlib.Path(__file__).resolve().parent


def load(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))


SITE = load('data/site.json')
SHOWS = {s['slug']: s for s in load('data/shows.json')}
EDITIONS = sorted((load(p.relative_to(ROOT).as_posix()) for p in (ROOT / 'data/editions').glob('*.json')),
                  key=lambda e: e['year'])
EDITORIAL = load('data/editorial.json')
DISCOVERY = load('data/discovery.json')
QUIZ = load('data/quiz.json')
FLAGS = load('data/feature-flags.json')


def validate():
    assert len(SHOWS) == len(load('data/shows.json')), '節目 slug 重複'
    for slug in SHOWS:
        assert re.fullmatch(r'[a-z0-9-]+', slug), f'節目 slug 只能用小寫英數與 -：{slug}'
    for key in ('year', 'number'):
        values = [e[key] for e in EDITIONS]
        assert len(values) == len(set(values)), f'屆次資料的 {key} 重複'
    for e in EDITIONS:
        assert e['status'] in ('archive', 'completed', 'upcoming'), f"{e['year']} status 不認得"
        for a in e['awards']:
            assert a['show'] in SHOWS, f"{e['year']}「{a['award']}」找不到節目 {a['show']}，請先加到 data/shows.json"
            assert a['category'] in ('regular', 'special'), f"{e['year']} 獎項類別只能是 regular / special"
        if e.get('nominees'):
            slugs = [x['slug'] for x in load(e['nominees'])['shows']]
            assert len(slugs) == len(set(slugs)), f"{e['year']} 入圍名單 slug 重複"
            for slug in slugs:
                assert re.fullmatch(r'[a-z0-9-]+', slug), f'入圍節目 slug 只能用小寫英數與 -：{slug}'
                assert (ROOT / f"assets/img/nominees/{e['year']}/{slug}.webp").exists(), f"{e['year']} 缺入圍封面：{slug}.webp"
            lost = [a['show'] for a in e['awards'] if a['show'] not in slugs]
            assert not lost, f"{e['year']} 得獎節目不在入圍名單：{lost}"
        if e.get('voices'):
            assert e.get('nominees'), f"{e['year']} 迴響牆的節目名稱與封面取自入圍名單，請先設定 nominees"
            for x in load(e['voices'])['items']:
                assert x['show'] in slugs, f"{e['year']} 迴響牆找不到入圍節目：{x['show']}"
                assert x['kind'] in ('episode', 'article'), f"{e['year']} 迴響牆 kind 只能是 episode / article"
                assert x['url'].startswith('https://'), f"{e['year']} 迴響牆連結需為 https：{x['url']}"
                assert not x['date'] or re.fullmatch(r'\d{4}-\d{2}-\d{2}', x['date']), f"{e['year']} 迴響牆日期格式：{x['date']}"
    for kind in ('press', 'articles'):
        for x in EDITORIAL[kind]:
            assert re.fullmatch(r'[a-z0-9-]+', x['id']), x['id']
    completed = [e for e in EDITIONS if e['status'] == 'completed']
    assert completed, '至少要有一屆 status = completed'


def h(value):
    return html.escape(str(value), quote=True)


def zh(n):
    d = '零一二三四五六七八九'
    if n < 10:
        return d[n]
    tens, ones = divmod(n, 10)
    return ('' if tens == 1 else d[tens]) + '十' + (d[ones] if ones else '')


validate()
LATEST = [e for e in EDITIONS if e['status'] == 'completed'][-1]
UPCOMING = next((e for e in EDITIONS if e['status'] == 'upcoming' and e['year'] > LATEST['year']), None)


def absolute(path):
    return SITE['base_url'] + path


def external(url, label, cls=''):
    c = f' class="{cls}"' if cls else ''
    return f'<a{c} href="{h(url)}" target="_blank" rel="noopener noreferrer">{label}</a>'


def jsonld(data):
    return ('<script type="application/ld+json">'
            + json.dumps(data, ensure_ascii=False).replace('<', '\\u003c') + '</script>')


def web(path):
    """有 WebP 版本就用 WebP（scripts/optimize_assets.py 產生）。"""
    candidate = re.sub(r'\.(jpg|png)$', '.webp', path)
    return candidate if (ROOT / candidate).exists() else path


def size(path):
    """讀 WebP 的寬高，只用標準函式庫。"""
    data = (ROOT / web(path)).read_bytes()[:40]
    kind = data[12:16]
    if kind == b'VP8 ':
        return int.from_bytes(data[26:28], 'little') & 0x3fff, int.from_bytes(data[28:30], 'little') & 0x3fff
    if kind == b'VP8L':
        bits = int.from_bytes(data[21:25], 'little')
        return (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1
    if kind == b'VP8X':
        return int.from_bytes(data[24:27], 'little') + 1, int.from_bytes(data[27:30], 'little') + 1
    return 1600, 900


def picture(path, r, alt, width, height, priority=False, sizes='100vw'):
    src = web(path)
    small = re.sub(r'\.webp$', '-800.webp', src)
    attrs = ' fetchpriority="high"' if priority else ' loading="lazy" decoding="async"'
    if (ROOT / small).exists():
        attrs += f' srcset="{r}{small} 800w, {r}{src} {width}w" sizes="{sizes}"'
    return f'<img src="{r}{src}" alt="{h(alt)}" width="{width}" height="{height}"{attrs}>'


HEART = ('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3C5.4 16 3 12.700 3 9.200 3 6.600 5 4.700 7.500 4.700c1.800 0 3.400 1 4.500 2.600 '
         '1.100-1.600 2.700-2.600 4.500-2.600C19 4.700 21 6.600 21 9.200c0 3.500-2.400 6.800-9 11.100z"/></svg>')


def fav_button(slug, name):
    return f'<button type="button" class="fav" data-fav="{slug}" aria-pressed="false" aria-label="收藏 {h(name)}">{HEART}</button>'


def breadcrumbs(crumbs, r):
    """crumbs 是 [(名稱, 路徑或 None)]；同時輸出看得到的麵包屑與結構化資料。"""
    trail = [('首頁', '')] + crumbs
    items = ''.join(f'<li><a href="{r + path if (r + path) else "./"}">{h(name)}</a></li>' if path is not None
                    else f'<li aria-current="page">{h(name)}</li>' for name, path in trail)
    data = [dict({'@type': 'ListItem', 'position': i, 'name': name}, **({'item': absolute(path)} if path is not None else {}))
            for i, (name, path) in enumerate(trail, 1)]
    return (f'<nav class="crumbs" aria-label="麵包屑"><ol>{items}</ol></nav>'
            + jsonld({'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': data}))


PAGES = {}
SITEMAP = []

FONTS = ('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700'
         '&family=Noto+Serif+TC:wght@600;900&display=swap')

GUIDES = {
    'home': ('驚喜小鬧', '叮！要不要讓我挑一個意外的聲音？', [('給我驚喜', 'discover/#surprise'), ('做聆聽人格測驗', 'quiz/')]),
    'discover': ('聽音小鬧', '選個心情，我幫你挑節目。', [('聲音探索器', 'discover/'), ('聆聽人格測驗', 'quiz/'), ('我的收藏', 'discover/#favorites')]),
    'winners': ('榮耀小鬧', '這些聲音，值得再聽一次。', [('榮耀名人堂', 'winners/'), ('認識創作者', 'creators/')]),
    'method': ('知識小鬧', '想知道怎麼評的嗎？', [('評選五步驟', '2026/#method'), ('品牌文章', 'articles/')]),
    'event': ('旅行小鬧', '跟我回到石垣島。', [('盛典回顧', '2026/'), ('知識沙龍', 'events/')]),
    'news': ('新聞小鬧', '最新消息在這裡。', [('新聞中心', 'news/'), ('品牌文章', 'articles/')]),
    'partner': ('合作小鬧', '想一起做點什麼嗎？', [('品牌合作', 'partners/'), ('知識沙龍', 'events/')]),
}


def page(path, title, description, body, image=None, schema=None, listed=True, guide='home'):
    """path 是網址路徑（'' 為首頁，資料夾結尾加 /）。頁內連結一律用相對路徑，換網域不用改。"""
    file = path + 'index.html' if path == '' or path.endswith('/') else path
    r = '../' * file.count('/')
    home = r or './'
    image = image or LATEST['kv']['image']
    nav = [('年度盛典', f'{home}#editions'), ('榮耀名人堂', f'{r}winners/')]
    nav += [(t, f'{r}{u}') for flag, t, u in (('discover', '聲音探索', 'discover/'), ('creators', '創作者', 'creators/'),
                                              ('events', '知識沙龍', 'events/')) if FLAGS[flag]]
    nav += [('新聞媒體', f'{r}news/')]
    if FLAGS['partners']:
        nav.append(('品牌合作', f'{r}partners/'))
    links = ''.join(f'<a href="{u}">{t}</a>' for t, u in nav)
    drawer = links + f'<a href="{r}articles/">品牌文章</a><a href="{r}{LATEST["year"]}/#method">評選機制</a>'
    pill = ''
    if UPCOMING:
        pill = f'<a class="pill primary" href="{r}{UPCOMING["year"]}/">第{zh(UPCOMING["number"])}屆 · {UPCOMING["year"]}</a>'
    name, line, shortcuts = GUIDES[guide]
    helper_links = ''.join(f'<a href="{r}{u}">{t}</a>' for t, u in shortcuts)
    if UPCOMING:
        helper_links += f'<a href="{r}{UPCOMING["year"]}/">關注第{zh(UPCOMING["number"])}屆</a>'
    stamps = ''.join(f'<li data-stamp="{k}">{t}</li>' for k, t in (('ring', '初次鐘響'), ('explore', '聲音探索者'), ('witness', '榮耀見證者')))
    hall = 'id="nominees"' in body
    voices = 'id="voices"' in body
    robots = '<meta name="robots" content="noindex,nofollow">' if SITE['noindex'] else ''
    schemas = schema if isinstance(schema, list) else [schema] if schema else []
    footer_columns = (
        ('年度盛典', [(f'{e["year"]} 第{zh(e["number"])}屆', f'{r}{e["year"]}/') for e in reversed(EDITIONS)] + [('榮耀名人堂', f'{r}winners/')]),
        ('探索', [('聲音探索器', f'{r}discover/'), ('聆聽人格測驗', f'{r}quiz/'), ('創作者', f'{r}creators/'), ('知識沙龍', f'{r}events/')]),
        ('媒體與合作', [('新聞中心', f'{r}news/'), ('品牌文章', f'{r}articles/'), ('品牌合作', f'{r}partners/'), ('常見問題', f'{home}#faq')]),
    )
    columns = ''.join(f'<div><h2>{t}</h2>' + ''.join(f'<a href="{u}">{n}</a>' for n, u in items) + '</div>' for t, items in footer_columns)
    head = [
        '<meta charset="utf-8">', robots,
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
        '<meta name="theme-color" content="#080604">',
        "<script>document.documentElement.className='js'</script>",
        f'<title>{h(title)}</title>',
        f'<meta name="description" content="{h(description)}">',
        f'<link rel="canonical" href="{h(absolute(path))}">',
        '<meta property="og:type" content="website">',
        f'<meta property="og:site_name" content="{h(SITE["name"])} {h(SITE["name_en"])}">',
        '<meta property="og:locale" content="zh_TW">',
        f'<meta property="og:title" content="{h(title)}">',
        f'<meta property="og:description" content="{h(description)}">',
        f'<meta property="og:url" content="{h(absolute(path))}">',
        f'<meta property="og:image" content="{h(absolute(image))}">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<link rel="icon" type="image/webp" href="{r}assets/img/mascot.webp">',
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
        # 襯線標題字（SIL OFL）。非阻塞載入，載不到就用系統明體
        f'<link rel="stylesheet" href="{FONTS}" media="print" onload="this.media=\'all\'">',
        f'<link rel="stylesheet" href="{r}assets/site.css">',
        f'<link rel="stylesheet" href="{r}assets/v4.css">',
        f'<link rel="stylesheet" href="{r}assets/hall.css">' if hall else '',
        f'<link rel="stylesheet" href="{r}assets/voices.css">' if voices else '',
        # 首頁的聲音引力：先掛上版面與開場類別，避免文字閃一下；程式沒載入時 6 秒後自動復原
        *([f'<link rel="stylesheet" href="{r}assets/gravity.css">',
           "<script>(function(d){d.classList.add('na-gravity');if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!location.hash)d.classList.add('na-intro');"
           "window.naIntroGuard=setTimeout(function(){d.classList.remove('na-intro','na-gravity')},6000)})(document.documentElement)</script>"]
          if path == '' else []),
        *[jsonld(x) for x in schemas],
    ]
    PAGES[file] = (
        '<!DOCTYPE html>\n<html lang="zh-Hant-TW"><head>\n' + '\n'.join(x for x in head if x) + '\n</head><body>\n'
        '<a class="skip" href="#main">跳至主要內容</a>'
        f'<header><div class="wrap nav"><a class="brand" href="{home}">{h(SITE["name"])}<small>{h(SITE["name_en"])}</small></a>'
        f'<nav class="nav-wide" aria-label="主要導覽">{links}</nav><div class="nav-end">{pill}'
        f'<details class="nav-drawer"><summary>選單</summary><nav aria-label="手機導覽">{drawer}</nav></details></div></div></header>\n'
        f'<main id="main">{body}</main>\n'
        f'<footer><div class="wrap"><div class="foot-top"><div class="foot-brand"><b>{h(SITE["name"])}<small>{h(SITE["name_en"])}</small></b>'
        f'<p>讓好聲音被聽見，讓創作者被看見。</p><p>主辦：{h(LATEST["organizer"])}</p>'
        f'<p>{external(SITE["facebook"], "Facebook 官方粉專")}</p></div>{columns}</div>'
        f'<p class="foot-note">{h(SITE["footer_note"])}</p></div></footer>\n'
        f'<aside aria-label="小鬧導覽" class="helper"><div class="helper-panel" hidden id="helper-panel"><strong>{name}</strong>'
        f'<p>{line}</p>{helper_links}<div class="stamps"><p>你的收藏章</p><ul>{stamps}</ul>'
        '<button type="button" id="reset-local">清除收藏章與收藏</button></div></div>'
        '<button aria-controls="helper-panel" aria-expanded="false" class="helper-toggle" id="helper-toggle"><span>問小鬧</span></button></aside>\n'
        f'<script src="{r}assets/site.js" defer></script><script src="{r}assets/v4.js" defer></script>'
        + (f'<script src="{r}assets/gravity.js" defer></script>' if path == '' else '')
        + (f'<script src="{r}assets/hall.js" defer></script>' if hall else '') + '\n</body></html>\n')
    if listed:
        SITEMAP.append(path)


def heading(eyebrow, title, text='', side='', tag='h2'):
    # V4 起標題上方不再放小標；eyebrow 參數保留給舊呼叫
    side = side or (f'<p>{text}</p>' if text else '')
    return f'<div class="head"><{tag}>{title}</{tag}>{side}</div>'


def cover_path(show):
    # 節目改版換封面時，可在 shows.json 用 cover 指定得獎當時的圖
    return show.get('cover', f'assets/podcast-covers/{show["apple_id"]}.jpg')


def cover(show, r):
    url = f"https://podcasts.apple.com/tw/podcast/id{show['apple_id']}"
    img = (f'<img src="{r}{cover_path(show)}" alt="{h(show["name"])} 節目封面" '
           'width="600" height="600" loading="lazy" decoding="async">')
    return ('<div class="winner-cover has-cover"><div class="cover-fallback"><span class="cover-fallback-brand">NOW AWARDS</span>'
            '<span class="cover-fallback-note">官方封面暫未取得</span></div>'
            + external(url, img, 'cover-link') + '</div>'), url


def winner_card(edition, index, a, r, show_year):
    show = SHOWS[a['show']]
    art, listen = cover(show, r)
    label = f'{edition["year"]} / ' if show_year else ''
    topics = DISCOVERY['shows'][a['show']]['topics']
    search = ' '.join((a['award'], show['name'], a['winner'], str(edition['year']), *(DISCOVERY['topics'][t] for t in topics))).lower()
    return (f'<article class="winner" data-search="{h(search)}" data-category="{a["category"]}" data-year="{edition["year"]}" data-name="{h(show["name"])}" data-award="{h(a["award"])}" data-topics="{" ".join(topics)}" data-show="{show["slug"]}">'
            f'{art}<div class="winner-body"><div class="winner-top"><span class="num">{label}WINNER / {index:02d}</span></div>'
            f'<h3><a href="{r}winners/{show["slug"]}/" style="text-decoration:none">{h(show["name"])}</a></h3>'
            f'<p>{h(a["winner"])}</p><span class="award">{h(a["award"])}</span>'
            f'<div class="winner-actions">{external(listen, "收聽節目 ↗", "winner-listen")}{fav_button(show["slug"], show["name"])}</div></div></article>')


def winner_browser(editions, r, show_year):
    cards = ''.join(winner_card(e, i, a, r, show_year) for e in editions for i, a in enumerate(e['awards'], 1))
    cards = cards.replace(' loading="lazy"', ' fetchpriority="high"', 1).replace(' loading="lazy"', '', 3)  # 首屏封面不延後載入
    awards = [a for e in editions for a in e['awards']]
    regular = sum(a['category'] == 'regular' for a in awards)
    years = ''
    if show_year and len(editions) > 1:
        options = ''.join(f'<option value="{e["year"]}">{e["year"]} 第{e["number"]}屆</option>' for e in reversed(editions))
        years = f'<select id="winner-year" aria-label="得獎年度" class="filter"><option value="all">所有屆數</option>{options}</select>'
    names = dict.fromkeys(a['award'] for a in awards)
    award_select = ('<select id="winner-award" aria-label="獎項" class="filter"><option value="all">所有獎項</option>'
                    + ''.join(f'<option>{h(n)}</option>' for n in names) + '</select>')
    used = {t for a in awards for t in DISCOVERY['shows'][a['show']]['topics']}
    topic_select = ('<select id="winner-topic" aria-label="主題" class="filter"><option value="all">所有主題</option>'
                    + ''.join(f'<option value="{k}">{v}</option>' for k, v in DISCOVERY['topics'].items() if k in used) + '</select>')
    return ('<div class="searchbar"><input aria-label="搜尋得獎者" id="search" placeholder="搜尋節目、獎項、創作者、主題…" type="search">'
            '<button aria-pressed="true" class="filter" data-filter="all">全部</button>'
            f'<button aria-pressed="false" class="filter" data-filter="regular">{regular} 個一般獎項</button>'
            '<button aria-pressed="false" class="filter" data-filter="special">多元發展</button>'
            f'{years}{award_select}{topic_select}<button class="filter" id="only-fav" aria-pressed="false">只看收藏</button>'
            '<button class="btn darkbtn" id="random">小鬧推薦一個</button></div>'
            f'<div aria-live="polite" class="note" id="count">顯示 {len(awards)} / {len(awards)} 筆得獎紀錄</div>'
            f'<div class="winner-grid" id="winner-grid">{cards}</div>'
            '<p class="empty" id="winner-empty" hidden>找不到符合的紀錄，換個關鍵字試試！</p>')


def source_note(e):
    label = h(e['source']['label'])
    if e['source'].get('url'):
        label = external(e['source']['url'], label)
    return (f'<p class="note" style="margin-top:20px">名單來源：{label}。'
            '節目直達連結及官方得獎圖卡將於取得核准素材後加入。</p>')


def summary_line(e):
    return f'{len(e["awards"])} 座獎項，{len({a["show"] for a in e["awards"]})} 個得獎節目。'


def stats(e):
    if not e['stats']:
        return '<div class="stats"><p class="note">更多精彩內容，將在這裡陸續登場。</p></div>'
    return '<div class="stats">' + ''.join(f'<div class="stat"><strong>{h(v)}</strong><span>{h(t)}</span></div>' for v, t in e['stats']) + '</div>'


def edition_cards(r, selected):
    cards = []
    for e in EDITIONS:
        current = ' aria-current="page"' if e is selected else ''
        cards.append(f'<a class="edition" style="text-decoration:none" href="{r}{e["year"]}/"{current}><strong>{e["year"]}</strong>'
                     f'<small>第 {e["number"]:02d} 屆</small><span class="status">{h(e["status_label"])}</span></a>')
    return f'<div aria-label="選擇屆數" class="edition-tabs">{"".join(cards)}</div>'


def press_list():
    return sorted(EDITORIAL['press'], key=lambda x: x['date'], reverse=True)


def editorial_card(item, kind, r, extra=''):
    search = ' '.join([item['title'], item.get('summary', ''), item['category']] + [s[0] for s in item['sources']]).lower()
    label = '閱讀新聞整理 →' if kind == 'press' else '閱讀全文 →'
    summary = f'<p>{h(item["summary"])}</p>' if item.get('summary') else ''
    return (f'<a class="news-card editorial-card" href="{r}{kind}/{item["id"]}.html" data-search="{h(search)}" '
            f'data-type="{h(item["category"])}" data-year="{item["year"]}">'
            f'<div class="tag"><span class="type-label">{h(item["category"])}</span><span>{item["year"]}</span>'
            f'<span>{h(item.get("date") or "編輯草稿")}</span></div><h3>{h(item["title"])}</h3>{summary}{extra}'
            f'<span class="read">{label}</span></a>')


def press_card(item, r):
    extra = f'<p>{item["mediaCount"]} 筆媒體連結</p>' if item.get('mediaCount') else ''
    return editorial_card(item, 'press', r, extra)


def media_groups(years=None):
    out = []
    for campaign in press_list():
        if years and campaign['year'] not in years:
            continue
        links = [m for m in EDITORIAL['media'] if m['campaignId'] == campaign['id']]
        if not links:
            continue
        items = ''.join(
            f'<a href="{h(m["url"])}" target="_blank" rel="noopener noreferrer" title="{h(m["title"])}" '
            f'data-search="{h((m["title"] + " " + m["publisher"]).lower())}" data-type="{h(m["category"])}" data-year="{m["year"]}">{h(m["publisher"])} ↗</a>'
            for m in links)
        out.append(f'<details class="media-group"><summary>{h(campaign["date"])}｜{h(campaign["title"])}（{len(links)} 筆媒體連結）</summary>'
                   f'<div class="media-list">{items}</div></details>')
    return ''.join(out)


def next_section(r, e, number=''):
    return (f'<section class="next" id="next"><div class="wrap">'
            f'<h2>下一次鐘響，<br>會不會是你？</h2><p>{h(e["next_text"])}</p>'
            f'{external(SITE["facebook"], f"追蹤第{zh(e['number'])}屆最新消息 ↗", "btn darkbtn")}</div></section>')


def faq(number=''):
    items = ''.join(f'<details><summary>{h(q)}</summary><p>{h(a)}</p></details>' for q, a in SITE['faq'])
    return (f'<section class="section faq" id="faq"><div class="wrap">{heading(number + "ASK US", "小鬧幫你找答案。")}{items}</div></section>')


def organization():
    return {'@type': 'Organization', 'name': f'{SITE["name"]} {SITE["name_en"]}', 'url': SITE['base_url'],
            'sameAs': [SITE['facebook']]}


def ordinal(n):
    if 10 <= n % 100 <= 20:
        return 'TH'
    return {1: 'ST', 2: 'ND', 3: 'RD'}.get(n % 10, 'TH')


def story(e, r):
    paragraphs = ''.join('<p>' + '<br>'.join(h(line) for line in lines) + '</p>' for lines in e['intro'])
    photo = e.get('photo')
    figure = ''
    if photo:
        figure = (f'<figure><a href="{r}{web(photo["image"])}" data-lightbox="{h(photo["caption"])}">{picture(photo["image"], r, photo["alt"], photo["width"], photo["height"])}</a>'
                  f'<figcaption>{h(photo["caption"])}</figcaption></figure>')
    note = f'<p class="note">{h(e["pending_note"])}</p>' if e.get('pending_note') else ''
    return f'<section class="section story"><div class="wrap"><h2>{h(e["title"])}</h2>{paragraphs}{figure}{note}</div></section>'


def logo_wall(items, r):
    """每個標誌放進同樣大小的格子，寬度依面積換算，長條與方形看起來一樣大。"""
    cells = ''
    for x in items:
        ratio = x['width'] / x['height']
        width = min(168, (6800 * ratio) ** 0.5, 72 * ratio)
        cells += (f'<li><img src="{r}{x["logo"]}" alt="{h(x["name"])}" width="{x["width"]}" height="{x["height"]}" '
                  f'style="--w:{round(width)}px" loading="lazy" decoding="async"></li>')
    return f'<ul class="logo-wall">{cells}</ul>'


def logo_groups(e, r):
    """協辦單位與贊助夥伴分開列。"""
    return ''.join(f'<div class="partner-group"><h3>{label}</h3>{logo_wall(e[key], r)}</div>'
                   for label, key in (('協辦單位', 'co_organizers'), ('贊助夥伴', 'sponsors')) if e.get(key))


def partners(e, r):
    groups = logo_groups(e, r)
    if not groups:
        return ''
    return ('<section class="section partners" id="partners"><div class="wrap">'
            + heading(f'OUR PARTNERS · {e["year"]}', '合作夥伴', f'感謝一路支持第{zh(e["number"])}屆鬧鐘獎的夥伴。')
            + groups + '</div></section>')


def nominee_hall(e, r):
    """入圍展廳。名單在 e['nominees'] 指到的檔案；得獎獎項以該屆 awards 為準，不重複登記。
    沒有 JavaScript 時就是一面格狀封面牆。"""
    data = load(e['nominees'])
    wins = {}
    for a in e['awards']:
        wins.setdefault(a['show'], []).append(a['award'])
    folder = f'assets/img/nominees/{e["year"]}/'
    items = ''
    for x in data['shows']:
        won = wins.get(x['slug'], [])
        apple = SHOWS.get(x['slug'], {}).get('apple_id', '')
        meta = '得獎' if won else f'入圍 {len(x["nom"])} 項'
        items += (f'<li class="{"win" if won else ""}" data-slug="{x["slug"]}" data-host="{h(x["host"])}" data-apple="{apple}" '
                  f'data-nom="{h("|".join(x["nom"]))}" data-win="{h("|".join(won))}">'
                  f'<button type="button" class="nh-card"><img src="{r}{folder}{x["slug"]}.webp" alt="" width="360" height="360" loading="lazy" decoding="async">'
                  f'<span class="nh-name">{h(x["name"])}</span><span class="nh-meta">{meta}</span></button></li>')
    names = dict.fromkeys([a for x in data['shows'] for a in x['nom']] + [a['award'] for a in e['awards']])
    options = ''.join(f'<option>{h(a)}</option>' for a in names)
    total, winners = len(data['shows']), sum(x['slug'] in wins for x in data['shows'])
    seg = ''.join(f'<button type="button" class="nh-btn" data-nh="{k}" aria-pressed="{str(k == "all").lower()}">{t} {n}</button>'
                  for k, t, n in (('all', '全部', total), ('win', '得獎', winners), ('nom', '入圍', total - winners)))
    return (f'<section class="nh" id="nominees" aria-labelledby="nh-title" data-edition="第{zh(e["number"])}屆鬧鐘獎" data-nao="{r}assets/img/gravity/">'
            '<div class="nh-room">'
            f'<div class="nh-bar"><div class="nh-head"><h2 id="nh-title">入圍展廳</h2><p>{h(data["intro"])}</p></div><select class="nh-award" aria-label="依獎項看入圍節目"><option value="">全部獎項</option>{options}</select>'
            '<button type="button" class="nh-btn nh-mode" aria-pressed="false">清單</button></div>'
            '<div class="nh-filter"><input type="search" class="nh-q" placeholder="搜尋節目或主持人" aria-label="搜尋入圍節目或主持人">'
            f'<div class="nh-seg">{seg}</div></div>'
            f'<div class="nh-stage" role="group" aria-label="弧形展牆，左右拖曳或用方向鍵轉動"><ul class="nh-wall">{items}</ul></div>'
            '<p class="nh-empty" hidden>找不到符合的節目，換個關鍵字試試。</p>'
            '<div class="nh-guide"><div class="nh-podium"></div><div class="nh-say off" role="status"></div>'
            '<button type="button" class="nh-nao" aria-label="請小鬧幫我挑一個節目"><img alt="" width="400" height="360"></button></div>'
            '<button type="button" class="nh-btn nh-turn nh-prev" aria-label="展牆向左轉">←</button>'
            '<button type="button" class="nh-btn nh-turn nh-next" aria-label="展牆向右轉">→</button>'
            '</div>'
            '<dialog class="nh-dialog" aria-label="節目資訊"><button type="button" class="nh-btn nh-x" aria-label="關閉">✕</button>'
            '<div class="nh-show"><img class="nh-art" alt="" width="360" height="360"><div><h3></h3><p class="nh-host"></p><ul class="nh-awards"></ul>'
            '<div class="nh-acts"><a class="nh-btn nh-gold nh-listen" target="_blank" rel="noopener">收聽節目</a>'
            '<button type="button" class="nh-btn nh-copy">複製分享文字</button></div>'
            '<p class="nh-note"></p><textarea aria-label="分享文字" readonly hidden></textarea></div></div>'
            '<div class="nh-foot"><button type="button" class="nh-btn nh-back">上一個</button><img class="nh-cheer" alt="" width="62" height="52">'
            '<button type="button" class="nh-btn nh-fwd">下一個</button></div></dialog>'
            '</section>')


def voices_wall(e, r):
    """聲音迴響牆：節目公開單集與文章，只放標題和連結。節目名稱與封面沿用入圍名單。"""
    data = load(e['voices'])
    names = {x['slug']: x['name'] for x in load(e['nominees'])['shows']}
    cards = ''
    for x in data['items']:
        date = f'<time datetime="{x["date"]}">{x["date"][5:7]}/{x["date"][8:]}</time>' if x['date'] else ''
        go = '前往收聽' if x['kind'] == 'episode' else '閱讀全文'
        inner = (f'<img src="{r}assets/img/nominees/{e["year"]}/{x["show"]}.webp" alt="" width="96" height="96" loading="lazy" decoding="async">'
                 f'<span class="vc-body"><span class="vc-meta"><b>{h(names[x["show"]])}</b>{date}</span>'
                 f'<span class="vc-title">{h(x["title"])}</span>'
                 f'<span class="vc-go">{go} ↗<span class="sr-only">（另開新視窗）</span></span></span>')
        cards += f'<li>{external(x["url"], inner, "vc")}</li>'
    return ('<section class="section voices" id="voices" aria-labelledby="v-title"><div class="wrap">'
            f'<div class="v-head"><h2 id="v-title">聲音迴響牆</h2><p>{h(data["intro"])}</p></div>'
            f'<ul class="v-grid">{cards}</ul></div></section>')


def gathering(e, r):
    g = e['gathering']

    def card(x, cls=''):
        return (f'<figure class="gather-card{cls}"><a href="{r}{web(x["image"])}" data-lightbox="{h(x["title"])}">'
                f'{picture(x["image"], r, x["title"] + " 宣傳圖", x["width"], x["height"])}</a>'
                f'<figcaption><small>{h(x["date"])}</small><strong>{h(x["title"])}</strong><span>{h(x["people"])}</span></figcaption></figure>')

    invite = ''
    if UPCOMING:
        invite = (f'<div class="gather-invite"><p>{h(g["cta"])}</p>'
                  f'<a class="btn darkbtn" href="{r}{UPCOMING["year"]}/">看第{zh(UPCOMING["number"])}屆最新消息 ↗</a></div>')
    salons = ''.join(card(x) for x in g['salons'])
    return ('<section class="section gathering" id="gathering"><div class="wrap">'
            + heading('THE GATHERING · ISHIGAKI', h(g['title']), h(g['intro']))
            + f'<div class="gather-grid"><div class="gather-salons">{salons}</div>{card(g["ceremony"], " ceremony")}</div>'
            + invite + '</div></section>')


def edition_page(e):
    r = '../'
    n = zh(e['number'])
    title = f'第{n}屆鬧鐘獎（{e["year"]}）'
    body = ['<section class="section" id="editions"><div class="wrap">'
            + breadcrumbs([(f'{e["year"]} 第{n}屆', None)], r)
            + heading('', f'第{n}屆鬧鐘獎', tag='h1')
            + edition_cards(r, e)
            + ('' if e.get('intro') else f'<div class="edition-panel"><div><h2>{h(e["title"])}</h2><p>{h(e["description"])}</p></div>{stats(e)}</div>')
            + '</div></section>']
    if e.get('gathering'):
        steps = (('石垣島相聚', '#gathering'), ('知識沙龍', '../events/'), ('星光大道與頒獎', '#moments'),
                 *((('入圍展廳', '#nominees'),) if e.get('nominees') else ()), ('得獎節目', '#winners'), ('創作者', '../creators/'), ('評選機制', '#method'))
        body.append('<nav class="story-rail" aria-label="本屆回顧路線"><ol class="wrap">'
                    + ''.join(f'<li><a href="{u}">{t}</a></li>' for t, u in steps) + '</ol></nav>')
    if e.get('intro'):
        body.append(story(e, r))
    body.append(partners(e, r))
    schema = None
    image = e.get('kv', e.get('photo', {})).get('image')
    if e.get('nominees'):
        body.append(nominee_hall(e, r))
    if e['awards']:
        body.append('<section class="section awards" id="winners"><div class="wrap">'
                    + heading('HALL OF FAME', f'{e["year"]} 得獎名單', summary_line(e))
                    + winner_browser([e], r, False) + source_note(e) + '</div></section>')
    if e.get('method'):
        body.append((ROOT / e['method']).read_text(encoding='utf-8'))
    if e.get('moments'):
        moments = ''.join(f'<div class="moment"><strong>{h(t)}</strong><small>{h(d)}</small></div>' for t, d in e['moments'])
        body.append('<section class="section" id="moments"><div class="wrap">'
                    + heading('CEREMONY HIGHLIGHTS', '典禮亮點', h(e['moments_intro']))
                    + f'<div class="moments">{moments}</div><p class="note" style="margin-top:15px">{h(e["moments_note"])}</p></div></section>')
    if e.get('gathering'):
        body.append(gathering(e, r))
    press = [x for x in press_list() if x['year'] == e['year']]
    if press:
        body.append('<section class="section awards" id="news"><div class="wrap">' + heading('NEWSROOM', f'第{n}屆新聞')
                    + f'<div class="news-grid editorial-grid">{"".join(press_card(x, r) for x in press)}{media_groups({e["year"]})}</div></div></section>')
    if e.get('voices'):
        body.append(voices_wall(e, r))
    if e['status'] == 'upcoming':
        body.append(next_section(r, e) + faq())
    if e.get('date'):
        schema = {'@context': 'https://schema.org', '@type': 'Event', 'name': title, 'startDate': e['date'],
                  'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
                  'location': {'@type': 'Place', 'name': e['venue'], 'address': e['venue']},
                  'organizer': {'@type': 'Organization', 'name': e['organizer']},
                  'url': absolute(f'{e["year"]}/'), 'image': absolute(image)}
    suffix = {'completed': '得獎名單與盛典回顧', 'upcoming': '報名與最新消息', 'archive': '歷史回顧'}[e['status']]
    # 還沒有內容的舊屆次先不放進 sitemap
    page(f'{e["year"]}/', f'{title}{suffix}｜Podcast 大獎', e['description'], ''.join(body),
         image=image, schema=schema, listed=e['status'] != 'archive' or bool(e['awards'] or e.get('intro')),
         guide='event' if e['status'] == 'completed' else 'home')


def winners_pages():
    r = '../'
    with_awards = [e for e in EDITIONS if e['awards']]
    body = ('<section class="section awards" id="winners"><div class="wrap">'
            + heading('HALL OF FAME', '榮耀名人堂', '歷屆鬧鐘獎得獎 Podcast 節目。', tag='h1')
            + '<h2 class="sr-only">歷屆得獎節目</h2>' + winner_browser(list(reversed(with_awards)), r, True) + '</div></section>')
    page('winners/', '歷屆得獎 Podcast 節目｜鬧鐘獎榮耀名人堂', '歷屆鬧鐘獎得獎 Podcast 節目、主持人與獎項一次看。', body, guide='winners')
    for slug, show in SHOWS.items():
        records = [(e, a) for e in reversed(with_awards) for a in e['awards'] if a['show'] == slug]
        if not records:
            continue
        r = '../../'
        art, listen = cover(show, r)
        rows = '<ul class="record-list">' + ''.join(
            f'<li><a href="{r}{e["year"]}/">{e["year"]} 第{zh(e["number"])}屆</a><strong>{h(a["award"])}</strong><span>{h(a["winner"])}</span></li>'
            for e, a in records) + '</ul>'
        meta = DISCOVERY['shows'][slug]
        tags = ''.join(f'<li>{DISCOVERY["topics"][t]}</li>' for t in meta['topics'])
        others = [k for k in SHOWS if k != slug and set(DISCOVERY['shows'][k]['topics']) & set(meta['topics'])
                  and any(a['show'] == k for e in with_awards for a in e['awards'])]
        others.sort(key=lambda k: -len(set(DISCOVERY['shows'][k]['topics']) & set(meta['topics'])))
        related = ''.join(
            f'<li><a href="{r}winners/{k}/"><img src="{r}{cover_path(SHOWS[k])}" alt="" width="600" height="600" loading="lazy">'
            f'<strong>{h(SHOWS[k]["name"])}</strong></a></li>' for k in others[:4])
        names = '、'.join(f'{e["year"]}「{a["award"]}」' for e, a in records)
        description = f'{show["name"]} 榮獲鬧鐘獎：{names}。'
        body = ('<section class="section awards show-page" id="winners" data-witness><div class="wrap">'
                + breadcrumbs([('榮耀名人堂', 'winners/'), (show['name'], None)], r)
                + f'<div class="show-head"><div class="winner">{art}</div><div><h1>{h(show["name"])}</h1>'
                f'<ul class="tag-list">{tags}</ul><p>{h(meta["reason"])}</p>'
                + (f'<p class="reader-note">{h(show["note"])}</p>' if show.get('note') else '')
                + f'<div class="pick-actions">{external(listen, "到 Apple Podcasts 收聽 ↗", "btn darkbtn")}{fav_button(slug, show["name"])}</div></div></div>'
                f'<h2>得獎紀錄</h2>{rows}'
                + (f'<h2>你可能也喜歡</h2><ul class="related-list">{related}</ul>' if related else '')
                + f'<p><a class="btn darkbtn" href="{r}winners/">看其他得獎節目</a></p></div></section>')
        page(f'winners/{slug}/', f'{show["name"]}｜鬧鐘獎得獎 Podcast', description, body,
             image=cover_path(show),
             schema={'@context': 'https://schema.org', '@type': 'PodcastSeries', 'name': show['name'], 'url': listen,
                     'award': [f'第{zh(e["number"])}屆鬧鐘獎 {a["award"]}' for e, a in records]}, guide='winners')


def news_controls(kind, types):
    buttons = '<button class="filter" data-type-filter="all" aria-pressed="true">全部</button>' + ''.join(
        f'<button class="filter" data-type-filter="{h(t)}" aria-pressed="false">{h(t)}</button>' for t in types)
    options = ''.join(f'<option value="{e["year"]}">{e["year"]} 第{e["number"]}屆</option>' for e in reversed(EDITIONS))
    name = '新聞' if kind == 'news' else '文章'
    placeholder = '搜尋新聞、媒體名稱…' if kind == 'news' else '搜尋文章…'
    return (f'<div class="editorial-tools"><input id="list-search" type="search" aria-label="搜尋{name}" placeholder="{placeholder}">'
            f'{buttons}<select id="list-year" aria-label="{name}年度"><option value="all">所有屆數</option>{options}</select></div>')


def statline():
    spans = []
    for year in sorted({x['year'] for x in EDITORIAL['press']}, reverse=True):
        campaigns = sorted((x for x in EDITORIAL['press'] if x['year'] == year), key=lambda x: x['date'])
        number = next(e['number'] for e in EDITIONS if e['year'] == year)
        spans.append(f'{year} 第{zh(number)}屆 · {len(campaigns)} 波新聞稿')
        spans += [f'{c["short_label"]} {c["mediaCount"]} 筆連結' for c in campaigns if c.get('short_label')]
    return '<div class="news-statline">' + ''.join(f'<span>{h(t)}</span>' for t in spans) + '</div>'


def index_pages():
    r = '../'
    count = f'顯示 {len(EDITORIAL["press"])} 則新聞整理、{len(EDITORIAL["media"])} 筆媒體連結'
    body = ('<section class="section awards" id="news"><div class="wrap">'
            + heading('NEWSROOM', '鬧鐘響了！', side=external(SITE['facebook'], '前往 Facebook 最新公告 ↗', 'btn darkbtn'), tag='h1')
            + '<p class="note">新聞發布與媒體聯播索引。重要公告仍以 Facebook 官方粉專為準。</p>' + statline()
            + news_controls('news', ['新聞稿整理', '媒體報導']) + '<h2 class="sr-only">新聞列表</h2>'
            + f'<p class="note editorial-count" id="list-count" aria-live="polite" data-kind="news">{count}</p>'
            + f'<div class="news-grid editorial-grid" id="list">{"".join(press_card(x, r) for x in press_list())}{media_groups()}</div>'
            + '<p class="empty" id="list-empty" hidden>這個分類暫無內容，後續將依公告及審稿進度更新。</p>'
            + f'<p class="note" style="margin-top:20px">新聞稿頁使用主辦方提供的正式標題及媒體清單；內文為摘要整理，非新聞稿逐字全文。{len(EDITORIAL["media"])} 筆連結為新聞的媒體露出索引，不代表 {len(EDITORIAL["media"])} 篇獨立採訪。</p></div></section>')
    page('news/', '鬧鐘獎新聞中心｜Podcast 大獎新聞與媒體報導', '鬧鐘獎新聞發布與媒體報導索引。', body, guide='news')
    articles = EDITORIAL['articles']
    body = ('<section class="section article-zone" id="articles"><div class="wrap">'
            + heading('NOW STORIES', '聲音之外，還有故事。', '從創作者的聲音、評選背後的知識，到盛典的故事，讓好內容不只存在於頒獎的那一天。', tag='h1')
            + news_controls('articles', ['品牌觀點', '評選知識', '盛典故事']) + '<h2 class="sr-only">文章列表</h2>'
            + f'<p class="note editorial-count" id="list-count" aria-live="polite" data-kind="articles">顯示 {len(articles)} 筆文章</p>'
            + f'<div class="news-grid editorial-grid" id="list">{"".join(editorial_card(x, "articles", r) for x in articles)}</div>'
            + '<p class="empty" id="list-empty" hidden>這個分類暫無內容，後續將依公告及審稿進度更新。</p>'
            + '<p class="note" style="margin-top:20px">目前的示範文章為編輯草稿，正式發布前需主辦單位審稿；未來可擴充創作者專訪、得獎節目推薦與產業觀察。</p></div></section>')
    page('articles/', '鬧鐘獎品牌文章｜Podcast 觀點與盛典故事', '鬧鐘獎的 Podcast 觀點、評選知識與盛典故事。', body, guide='news')


def reading_pages():
    for kind in ('press', 'articles'):
        for x in EDITORIAL[kind]:
            r = '../'
            back = 'news/' if kind == 'press' else 'articles/'
            note = ('主辦方提供標題與媒體清單；內文為摘要整理，非新聞稿逐字全文。' if kind == 'press'
                    else '網站編輯示範草稿，待正式審稿發布。')
            text = ''.join(f'<h2>{h(a)}</h2><p>{h(b)}</p>' for a, b in x['body'])
            refs = ''
            if x['sources']:
                links = ''.join(external(b, h(a) + ' ↗') for a, b in x['sources'])
                title = '媒體聯播與報導索引' if kind == 'press' else '參考來源'
                box = 'media-list' if kind == 'press' else ''
                refs = f'<div class="sources"><h2>{title}</h2><div class="{box}">{links}</div></div>'
            date = f' / {h(x["date"])}' if x.get('date') else ''
            body = ('<div class="wrap" style="max-width:850px"><article class="reader-body">'
                    f'<p class="article-meta">{h(x["category"])} / {x["year"]}{date}</p><h1>{h(x["title"])}</h1>'
                    f'<p class="reader-note">{note}</p>{text}{refs}'
                    f'<p><a class="btn darkbtn" href="{r}{back}">返回列表</a> <a class="btn darkbtn" href="{r}winners/">探索榮耀名人堂 →</a></p></article></div>')
            schema = None
            if x.get('date'):
                schema = {'@context': 'https://schema.org', '@type': 'Article', 'headline': x['title'],
                          'datePublished': x['date'], 'publisher': organization()}
            page(f'{kind}/{x["id"]}.html', f'{x["title"]}｜鬧鐘獎', x['summary'], body, schema=schema, guide='news')


def main():
    out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / '_site').resolve()
    assert out != ROOT and out not in ROOT.parents, '輸出資料夾不可以是網站原始碼本身'
    v4.build(sys.modules[__name__])
    for e in EDITIONS:
        edition_page(e)
    winners_pages()
    index_pages()
    reading_pages()
    shutil.copytree(ROOT / 'assets', out / 'assets', dirs_exist_ok=True)
    for file, text in PAGES.items():
        target = out / file
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding='utf-8')
    urls = ''.join(f'<url><loc>{h(absolute(p))}</loc></url>' for p in SITEMAP)
    (out / 'sitemap.xml').write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n', encoding='utf-8')
    rules = 'Disallow: /' if SITE['noindex'] else f'Allow: /\nSitemap: {absolute("sitemap.xml")}'
    (out / 'robots.txt').write_text(f'User-agent: *\n{rules}\n', encoding='utf-8')
    (out / '.nojekyll').write_text('', encoding='utf-8')
    print(f'完成：{len(PAGES)} 頁 → {out}')


if __name__ == '__main__':
    main()
