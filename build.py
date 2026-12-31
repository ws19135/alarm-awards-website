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

ROOT = pathlib.Path(__file__).resolve().parent


def load(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))


SITE = load('data/site.json')
SHOWS = {s['slug']: s for s in load('data/shows.json')}
EDITIONS = sorted((load(p.relative_to(ROOT).as_posix()) for p in (ROOT / 'data/editions').glob('*.json')),
                  key=lambda e: e['year'])
EDITORIAL = load('data/editorial.json')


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


PAGES = {}
SITEMAP = []


def page(path, title, description, body, image=None, schema=None, listed=True):
    """path 是網址路徑（'' 為首頁，資料夾結尾加 /）。頁內連結一律用相對路徑，換網域不用改。"""
    file = path + 'index.html' if path == '' or path.endswith('/') else path
    r = '../' * file.count('/')
    home = r or './'
    image = image or LATEST['kv']['image']
    nav = [('歷屆盛典', f'{home}#editions'), ('榮耀名人堂', f'{r}winners/'),
           ('評選機制', f"{r}{LATEST['year']}/#method"), ('新聞中心', f'{r}news/'), ('品牌文章', f'{r}articles/')]
    links = ''.join(f'<a href="{u}">{t}</a>' for t, u in nav)
    pill = ''
    if UPCOMING:
        pill = f'<a class="pill primary" href="{r}{UPCOMING["year"]}/">第{zh(UPCOMING["number"])}屆 · {UPCOMING["year"]}</a>'
    mobile = ''.join(f'<a href="{u}">{t} ↗</a>' for t, u in (nav[1], nav[3], nav[4]))
    robots = '<meta name="robots" content="noindex,nofollow">' if SITE['noindex'] else ''
    helper_links = f'<a href="{r}winners/">🏆 找得獎節目</a><a href="{r}{LATEST["year"]}/#method">🎙 看評選機制</a>'
    if UPCOMING:
        helper_links += f'<a href="{r}{UPCOMING["year"]}/">🔔 關注第{zh(UPCOMING["number"])}屆</a>'
    helper_links += f'<a href="{r}news/">📰 看新聞與公告</a><a href="{r}articles/">✦ 讀品牌文章</a>'
    head = [
        '<meta charset="utf-8">', robots,
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<meta name="theme-color" content="#090705">',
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
        f'<link rel="icon" type="image/jpeg" href="{r}assets/img/mascot.jpg">',
        f'<link rel="stylesheet" href="{r}assets/site.css">',
        jsonld(schema) if schema else '',
    ]
    PAGES[file] = (
        '<!DOCTYPE html>\n<html lang="zh-Hant-TW"><head>\n' + '\n'.join(x for x in head if x) + '\n</head><body>\n'
        '<a class="skip" href="#main">跳至主要內容</a>'
        f'<header><div class="wrap nav"><a class="brand" href="{home}">{h(SITE["name"])}<small>{h(SITE["name_en"])}</small></a>'
        f'<nav aria-label="主要導覽">{links}{pill}</nav></div><div class="wrap mobile-editorial">{mobile}</div></header>\n'
        f'<main id="main">{body}</main>\n'
        f'<footer><div class="wrap"><b style="color:white;font-size:20px">{h(SITE["name"])}<small>{h(SITE["name_en"])}</small></b>'
        f'<p>主辦：{h(LATEST["organizer"])}</p>'
        f'<p>{external(SITE["facebook"], "Facebook")}<a href="{r}news/">新聞中心</a><a href="{r}articles/">品牌文章</a><a href="{home}#faq">常見問題</a></p>'
        f'<p>{h(SITE["footer_note"])}</p></div></footer>\n'
        '<aside aria-label="小鬧導覽" class="helper"><div class="helper-panel" hidden id="helper-panel"><strong>叮！我是小鬧（導覽原型）</strong>'
        f'<p>今天想找哪一種聲音？</p>{helper_links}</div>'
        '<button aria-controls="helper-panel" aria-expanded="false" class="helper-toggle" id="helper-toggle">◉ 問小鬧</button></aside>\n'
        f'<script src="{r}assets/site.js" defer></script>\n</body></html>\n')
    if listed:
        SITEMAP.append(path)


def heading(eyebrow, title, text='', side='', tag='h2'):
    side = side or (f'<p>{text}</p>' if text else '')
    return f'<div class="head"><div><div class="eyebrow">{eyebrow}</div><{tag}>{title}</{tag}></div>{side}</div>'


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
    search = ' '.join((a['award'], show['name'], a['winner'], str(edition['year']))).lower()
    return (f'<article class="winner" data-search="{h(search)}" data-category="{a["category"]}" data-year="{edition["year"]}" data-name="{h(show["name"])}">'
            f'{art}<div class="winner-body"><div class="winner-top"><span class="num">{label}WINNER / {index:02d}</span></div>'
            f'<h3><a href="{r}winners/{show["slug"]}/" style="text-decoration:none">{h(show["name"])}</a></h3>'
            f'<p>{h(a["winner"])}</p><span class="award">{h(a["award"])}</span>'
            f'{external(listen, "收聽節目 ↗", "winner-listen")}</div></article>')


def winner_browser(editions, r, show_year):
    cards = ''.join(winner_card(e, i, a, r, show_year) for e in editions for i, a in enumerate(e['awards'], 1))
    awards = [a for e in editions for a in e['awards']]
    regular = sum(a['category'] == 'regular' for a in awards)
    years = ''
    if show_year and len(editions) > 1:
        options = ''.join(f'<option value="{e["year"]}">{e["year"]} 第{e["number"]}屆</option>' for e in reversed(editions))
        years = f'<select id="winner-year" aria-label="得獎年度" class="filter"><option value="all">所有屆數</option>{options}</select>'
    return ('<div class="searchbar"><input aria-label="搜尋得獎者" id="search" placeholder="搜尋節目、獎項、創作者…" type="search">'
            '<button aria-pressed="true" class="filter" data-filter="all">全部</button>'
            f'<button aria-pressed="false" class="filter" data-filter="regular">{regular} 個一般獎項</button>'
            '<button aria-pressed="false" class="filter" data-filter="special">多元發展</button>'
            f'{years}<button class="btn darkbtn" id="random">✦ 小鬧推薦一個</button></div>'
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
        current = ' aria-current="page" aria-selected="true"' if e is selected else ''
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
    return (f'<section class="next" id="next"><div class="wrap"><div class="eyebrow">{number}NEXT CHAPTER · {e["year"]}</div>'
            f'<h2>下一次鐘響，<br>會不會是你？</h2><p>{h(e["next_text"])}</p>'
            f'{external(SITE["facebook"], f"追蹤第{zh(e['number'])}屆最新消息 ↗", "btn darkbtn")}</div></section>')


def faq(number=''):
    items = ''.join(f'<details><summary>{h(q)}</summary><p>{h(a)}</p></details>' for q, a in SITE['faq'])
    return (f'<section class="section faq" id="faq"><div class="wrap">{heading(number + "ASK US", "小鬧幫你找答案。")}{items}</div></section>')


def organization():
    return {'@type': 'Organization', 'name': f'{SITE["name"]} {SITE["name_en"]}', 'url': SITE['base_url'],
            'sameAs': [SITE['facebook']]}


def home():
    e, r = LATEST, ''
    n = zh(e['number'])
    pending = f'<a class="btn outline" href="{UPCOMING["year"]}/">第{zh(UPCOMING["number"])}屆{h(UPCOMING["status_label"])}</a>' if UPCOMING else ''
    speech = '第%s屆，下一次鐘響見！' % zh(UPCOMING['number']) if UPCOMING else '下一次鐘響見！'
    date = datetime.date.fromisoformat(e['date'])
    body = [
        '<section class="hero"><div class="brand-kv">'
        f'<img src="{e["kv"]["image"]}" alt="{h(e["kv"]["alt"])}" width="1600" height="900" fetchpriority="high">'
        f'<div class="kv-meta"><span>THE {e["number"]}{ordinal(e["number"])} NOW AWARDS · {e["year"]}</span><span>{date.month:02d}.{date.day:02d} / {h(e["venue_short"])}</span></div></div>'
        f'<div class="wrap hero-inner"><div><div class="eyebrow">{e["year"]} / 第{n}屆盛典回顧</div><h1>好聲音，<br>值得被<em>聽見。</em></h1>'
        f'<p>{h(e["hero_lead"])}</p><div class="actions"><a class="btn primary" href="#winners">探索第{n}屆得獎者 ↗</a>{pending}</div></div>'
        f'<div class="hero-art"><button aria-label="點擊小鬧，查看下一句導覽" class="ring-target" id="ring" data-next-line="{h(speech)}">'
        '<img alt="小鬧：金色銅鈸造型、眨眼揮手的角色" class="clock" id="clock" src="assets/img/mascot.jpg"></button>'
        '<div aria-live="polite" class="speech" id="speech">叮！今天想聽什麼？</div><span class="art-label">點擊小鬧 · 探索好聲音</span></div></div></section>',
        '<div class="ticker">WAKE UP ✦ LISTEN UP ✦ 好聲音值得被聽見 ✦ WAKE UP ✦ LISTEN UP</div>',
        '<section class="section" id="editions"><div class="wrap">'
        + heading('01 / THE JOURNEY', '每一屆，都是新的聲音。', '從創作者的第一次相聚，到跨海盛典，再到下一屆的期待。')
        + edition_cards(r, e)
        + f'<div class="edition-panel"><div><h3>{h(e["title"])}</h3><p>{h(e["description"])}</p>'
        f'<a class="btn darkbtn" href="{e["year"]}/">看第{n}屆完整回顧 ↗</a></div>{stats(e)}</div></div></section>',
        '<section class="section awards" id="winners"><div class="wrap">'
        + heading('02 / HALL OF FAME', f'{e["year"]} 榮耀名人堂', summary_line(e) + '用節目、獎項或創作者名稱找尋你的下一段好聲音。')
        + winner_browser([e], r, False) + source_note(e)
        + '<p><a class="btn darkbtn" href="winners/">看歷屆得獎節目 ↗</a></p></div></section>',
        '<section class="section method" id="method"><div class="wrap">'
        + heading(f'03 / HOW WE LISTEN · {e["year"]}', '不只流量，更看見價值。', f'第{n}屆採 AI 輔助初篩，最終得獎名單由專業評審團裁決。')
        + f'<a class="btn primary" href="{e["year"]}/#method">看完整評選機制 ↗</a></div></section>',
        '<section class="section awards" id="news"><div class="wrap">'
        + heading('04 / NEWSROOM', '鬧鐘響了！', side='<a class="btn darkbtn" href="news/">前往新聞中心 ↗</a>')
        + f'<div class="news-grid editorial-grid">{"".join(press_card(x, r) for x in press_list()[:3])}</div></div></section>',
        '<section class="section article-zone" id="articles"><div class="wrap">'
        + heading('05 / NOW STORIES', '聲音之外，還有故事。', '從創作者的聲音、評選背後的知識，到盛典的故事。')
        + f'<div class="news-grid editorial-grid">{"".join(editorial_card(x, "articles", r) for x in EDITORIAL["articles"][:3])}</div>'
        '<p><a class="btn primary" href="articles/">看全部文章 ↗</a></p></div></section>',
        next_section(r, UPCOMING, '06 / ') if UPCOMING else '',
        faq('07 / '),
    ]
    page('', SITE['home_title'], SITE['description'], ''.join(body),
         schema={'@context': 'https://schema.org', '@type': 'WebSite', 'name': f'{SITE["name"]} {SITE["name_en"]}',
                 'url': SITE['base_url'], 'inLanguage': 'zh-Hant-TW', 'publisher': organization()})


def ordinal(n):
    if 10 <= n % 100 <= 20:
        return 'TH'
    return {1: 'ST', 2: 'ND', 3: 'RD'}.get(n % 10, 'TH')


def story(e, r):
    paragraphs = ''.join('<p>' + '<br>'.join(h(line) for line in lines) + '</p>' for lines in e['intro'])
    photo = e.get('photo')
    figure = ''
    if photo:
        figure = (f'<figure><img src="{r}{photo["image"]}" alt="{h(photo["alt"])}" width="{photo["width"]}" height="{photo["height"]}">'
                  f'<figcaption>{h(photo["caption"])}</figcaption></figure>')
    note = f'<p class="note">{h(e["pending_note"])}</p>' if e.get('pending_note') else ''
    return f'<section class="section story"><div class="wrap"><h2>{h(e["title"])}</h2>{paragraphs}{figure}{note}</div></section>'


def partners(e, r):
    groups = ''
    for label, key in (('協辦單位', 'co_organizers'), ('贊助夥伴', 'sponsors')):
        items = e.get(key)
        if not items:
            continue
        cards = ''.join(f'<li><img src="{r}{x["logo"]}" alt="{h(x["name"])} 標誌" width="{x["width"]}" height="{x["height"]}" '
                        f'loading="lazy" decoding="async"><span>{h(x["name"])}</span></li>' for x in items)
        groups += f'<h3>{label}</h3><ul class="partner-grid">{cards}</ul>'
    if not groups:
        return ''
    return ('<section class="section partners" id="partners"><div class="wrap">'
            + heading(f'OUR PARTNERS · {e["year"]}', '合作夥伴', f'感謝一路支持第{zh(e["number"])}屆鬧鐘獎的夥伴。')
            + groups + '</div></section>')


def gathering(e, r):
    g = e['gathering']

    def card(x, cls=''):
        return (f'<figure class="gather-card{cls}"><img src="{r}{x["image"]}" alt="{h(x["title"])} 宣傳圖" '
                f'width="{x["width"]}" height="{x["height"]}" loading="lazy" decoding="async">'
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
            + heading(f'THE JOURNEY · {e["year"]}', f'第{n}屆鬧鐘獎', tag='h1')
            + edition_cards(r, e)
            + ('' if e.get('intro') else f'<div class="edition-panel"><div><h3>{h(e["title"])}</h3><p>{h(e["description"])}</p></div>{stats(e)}</div>')
            + '</div></section>']
    if e.get('intro'):
        body.append(story(e, r))
    body.append(partners(e, r))
    schema = None
    image = e.get('kv', e.get('photo', {})).get('image')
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
         image=image, schema=schema, listed=e['status'] != 'archive' or bool(e['awards'] or e.get('intro')))


def winners_pages():
    r = '../'
    with_awards = [e for e in EDITIONS if e['awards']]
    body = ('<section class="section awards" id="winners"><div class="wrap">'
            + heading('HALL OF FAME', '榮耀名人堂', '歷屆鬧鐘獎得獎 Podcast 節目。', tag='h1')
            + winner_browser(list(reversed(with_awards)), r, True) + '</div></section>')
    page('winners/', '歷屆得獎 Podcast 節目｜鬧鐘獎榮耀名人堂', '歷屆鬧鐘獎得獎 Podcast 節目、主持人與獎項一次看。', body)
    for slug, show in SHOWS.items():
        records = [(e, a) for e in reversed(with_awards) for a in e['awards'] if a['show'] == slug]
        if not records:
            continue
        r = '../../'
        art, listen = cover(show, r)
        rows = ''.join(
            f'<h2><a href="{r}{e["year"]}/">{e["year"]} 第{zh(e["number"])}屆</a>｜{h(a["award"])}</h2><p>得獎者：{h(a["winner"])}</p>'
            for e, a in records)
        names = '、'.join(f'{e["year"]}「{a["award"]}」' for e, a in records)
        description = f'{show["name"]} 榮獲鬧鐘獎：{names}。'
        body = ('<section class="section awards" id="winners"><div class="wrap" style="max-width:760px">'
                f'<div class="eyebrow">NOW AWARDS WINNER</div><h1 style="font-size:clamp(32px,6vw,52px)">{h(show["name"])}</h1>'
                f'<div class="winner" style="max-width:360px">{art}</div>'
                f'<article class="reader-body" style="padding-left:0;padding-right:0">'
                + (f'<p class="reader-note">{h(show["note"])}</p>' if show.get('note') else '') + f'{rows}'
                f'{external(listen, "到 Apple Podcasts 收聽 ↗", "btn darkbtn")} <a class="btn darkbtn" href="{r}winners/">看其他得獎節目 →</a></article></div></section>')
        page(f'winners/{slug}/', f'{show["name"]}｜鬧鐘獎得獎 Podcast', description, body,
             image=cover_path(show),
             schema={'@context': 'https://schema.org', '@type': 'PodcastSeries', 'name': show['name'], 'url': listen,
                     'award': [f'第{zh(e["number"])}屆鬧鐘獎 {a["award"]}' for e, a in records]})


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
            + news_controls('news', ['新聞稿整理', '媒體報導'])
            + f'<p class="note editorial-count" id="list-count" aria-live="polite" data-kind="news">{count}</p>'
            + f'<div class="news-grid editorial-grid" id="list">{"".join(press_card(x, r) for x in press_list())}{media_groups()}</div>'
            + '<p class="empty" id="list-empty" hidden>這個分類暫無內容，後續將依公告及審稿進度更新。</p>'
            + f'<p class="note" style="margin-top:20px">新聞稿頁使用主辦方提供的正式標題及媒體清單；內文為摘要整理，非新聞稿逐字全文。{len(EDITORIAL["media"])} 筆連結為新聞的媒體露出索引，不代表 {len(EDITORIAL["media"])} 篇獨立採訪。</p></div></section>')
    page('news/', '鬧鐘獎新聞中心｜Podcast 大獎新聞與媒體報導', '鬧鐘獎新聞發布與媒體報導索引。', body)
    articles = EDITORIAL['articles']
    body = ('<section class="section article-zone" id="articles"><div class="wrap">'
            + heading('NOW STORIES', '聲音之外，還有故事。', '從創作者的聲音、評選背後的知識，到盛典的故事，讓好內容不只存在於頒獎的那一天。', tag='h1')
            + news_controls('articles', ['品牌觀點', '評選知識', '盛典故事'])
            + f'<p class="note editorial-count" id="list-count" aria-live="polite" data-kind="articles">顯示 {len(articles)} 筆文章</p>'
            + f'<div class="news-grid editorial-grid" id="list">{"".join(editorial_card(x, "articles", r) for x in articles)}</div>'
            + '<p class="empty" id="list-empty" hidden>這個分類暫無內容，後續將依公告及審稿進度更新。</p>'
            + '<p class="note" style="margin-top:20px">目前的示範文章為編輯草稿，正式發布前需主辦單位審稿；未來可擴充創作者專訪、得獎節目推薦與產業觀察。</p></div></section>')
    page('articles/', '鬧鐘獎品牌文章｜Podcast 觀點與盛典故事', '鬧鐘獎的 Podcast 觀點、評選知識與盛典故事。', body)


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
                    f'<div class="eyebrow">{h(x["category"])} / {x["year"]}{date}</div><h1>{h(x["title"])}</h1>'
                    f'<p class="reader-note">{note}</p>{text}{refs}'
                    f'<p><a class="btn darkbtn" href="{r}{back}">返回列表</a> <a class="btn darkbtn" href="{r}winners/">探索榮耀名人堂 →</a></p></article></div>')
            schema = None
            if x.get('date'):
                schema = {'@context': 'https://schema.org', '@type': 'Article', 'headline': x['title'],
                          'datePublished': x['date'], 'publisher': organization()}
            page(f'{kind}/{x["id"]}.html', f'{x["title"]}｜鬧鐘獎', x['summary'], body, schema=schema)


def main():
    out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / '_site').resolve()
    assert out != ROOT and out not in ROOT.parents, '輸出資料夾不可以是網站原始碼本身'
    home()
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
