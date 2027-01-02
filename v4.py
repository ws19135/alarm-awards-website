import json
import re
"""V4 品牌體驗：首頁與新模組（聲音探索、測驗、創作者、知識沙龍、品牌合作）。

由 build.py 呼叫 build(b)，b 是 build.py 本身，共用它的資料與版型函式。
"""
b = None
DISCOVERY = QUIZ = CREATORS = EVENTS = FLAGS = None

STATUS = {'completed': '已完成', 'upcoming': '籌備中', 'open': '開放報名', 'closed': '已截止'}


def build(module):
    global b, DISCOVERY, QUIZ, CREATORS, EVENTS
    b = module
    DISCOVERY, QUIZ = b.DISCOVERY, b.QUIZ
    CREATORS, EVENTS = b.load('data/creators.json'), b.load('data/events.json')
    validate()
    home()
    for flag, fn in (('discover', discover), ('quiz', quiz), ('creators', creators), ('events', events), ('partners', partners)):
        if b.FLAGS[flag]:
            fn()


def validate():
    for key in DISCOVERY['shows']:
        assert key in b.SHOWS, f'discovery.json 找不到節目 {key}'
    assert set(DISCOVERY['shows']) == set(b.SHOWS), '每個節目都要有主題標籤'
    for s in DISCOVERY['scenarios']:
        assert set(s['shows']) <= set(b.SHOWS), s['id']
    for t in QUIZ['types'].values():
        assert set(t['shows']) <= set(b.SHOWS)
    for q in QUIZ['questions']:
        assert {o['type'] for o in q['options']} <= set(QUIZ['types'])
    ids = [c['creator_id'] for c in CREATORS]
    assert len(ids) == len(set(ids)), '創作者 ID 重複'
    known = {a['winner'] for e in b.EDITIONS for a in e['awards']}
    for c in CREATORS:
        assert set(c['podcast_ids']) <= set(b.SHOWS) and set(c['award_names']) <= known, c['creator_id']
    assert known == {n for c in CREATORS for n in c['award_names']}, '有得獎者沒有對應的創作者資料'
    for e in EVENTS:
        assert set(e['creator_ids']) <= set(ids), e['id']


def records(slug):
    return [(e, a) for e in reversed(b.EDITIONS) for a in e['awards'] if a['show'] == slug]


def pick_card(slug, r, extra=''):
    """一張節目卡：封面、名稱、主持人、得獎紀錄、推薦原因、收聽與收藏。"""
    h, show, meta = b.h, b.SHOWS[slug], DISCOVERY['shows'][slug]
    recs = records(slug)
    hosts = '、'.join(c['name'] for c in CREATORS if slug in c['podcast_ids'])
    awards = '、'.join(f'{e["year"]} {a["award"]}' for e, a in recs)
    art, listen = b.cover(show, r)
    return (f'<article class="pick" data-show="{slug}">{art}<div class="pick-body"><h3><a href="{r}winners/{slug}/">{h(show["name"])}</a></h3>'
            f'<p class="pick-host">{h(hosts)}</p><p class="pick-reason">{h(meta["reason"])}</p>'
            f'<p class="pick-award">{h(awards)}</p><div class="pick-actions">'
            f'{b.external(listen, "去收聽", "btn primary")}{b.fav_button(slug, show["name"])}{extra}</div></div></article>')


def cover_tile(slug, r, caption):
    h, show = b.h, b.SHOWS[slug]
    return (f'<li data-slot><a href="{r}winners/{slug}/"><img src="{r}{b.cover_path(show)}" alt="{h(show["name"])} 節目封面" '
            f'width="600" height="600" loading="lazy" decoding="async"><strong>{h(show["name"])}</strong><span>{h(caption)}</span></a></li>')


def ceremony_gallery(e, r):
    """典禮與沙龍的活動圖，放在年度時光機的該屆裡。"""
    h, g = b.h, e['gathering']

    def shot(path, alt, caption, width, height, cls):
        return (f'<figure class="{cls}"><a href="{b.web(path)}" data-lightbox="{h(caption)}">{b.picture(path, r, alt, width, height, sizes="(max-width:900px) 50vw, 25vw")}</a>'
                f'<figcaption>{h(caption)}</figcaption></figure>')

    return ('<div class="journey-gallery" id="ceremony"><h3>回到石垣島典禮現場</h3>'
            f'<p>{h(g["intro"])}</p><div class="photo-grid">'
            + shot(g['ceremony']['image'], f'{g["ceremony"]["title"]}海報', g['ceremony']['title'], g['ceremony']['width'], g['ceremony']['height'], 'p-poster')
            + ''.join(shot(x['image'], f'{x["title"]} 活動圖', f'知識沙龍・{x["title"]}', x['width'], x['height'], 'p-salon') for x in g['salons'])
            + '</div></div>')


def journey_panel(e, r):
    h = b.h
    n = b.zh(e['number'])
    gallery = ceremony_gallery(e, r) if e.get('gathering') else ''
    image = ''
    if e.get('photo'):
        p = e['photo']
        image = b.picture(p['image'], r, p['alt'], p['width'], p['height'])
    elif not gallery:
        image = b.picture('assets/img/next-stage.jpg', r, '下一屆的舞台意象', 1300, 732, sizes='(max-width:900px) 100vw, 55vw')
    text = e['description']
    if e.get('intro'):
        text = ''.join(e['intro'][0])
    stats = ''.join(f'<div><dt>{h(t)}</dt><dd>{h(v)}</dd></div>' for v, t in e['stats'])
    stats = f'<dl class="journey-stats">{stats}</dl>' if stats else ''
    cta = f'看第{n}屆完整回顧' if e['status'] == 'completed' else f'看第{n}屆籌備消息'
    link = f'<a class="btn primary" href="{r}{e["year"]}/">{cta}</a>'
    copy = (f'<div class="journey-copy"><p class="journey-year">{e["year"]}<span>{h(e["status_label"])}</span></p>'
            f'<h3>{h(e["title"])}</h3><p>{h(text)}</p>')
    # 有典禮活動圖的屆次不再重複放主視覺
    inside = (copy + link + '</div>' + stats + gallery) if gallery else (f'<div class="journey-art">{image}</div>' + copy + stats + link + '</div>')
    return f'<div class="journey-panel{" with-gallery" if gallery else ""}" id="journey-{e["year"]}" data-year="{e["year"]}">{inside}</div>'


def ring_order():
    """各屆得獎節目（依節目去重，保留名單順序）。星環與名人堂共用同一份得獎資料。"""
    return {str(e['year']): list(dict.fromkeys(a['show'] for a in e['awards'])) for e in b.EDITIONS if e.get('awards')}


def constellation():
    order = ring_order()
    years = sorted(order, reverse=True)
    buttons = ''.join(
        f'<button type="button" data-year="{y}" aria-pressed="{"true" if i == 0 else "false"}">{y} 得獎節目</button>'
        for i, y in enumerate(years))
    # 沒有 JavaScript 時整塊隱藏，下面的封面牆與完整名單照常
    return (
        '<div class="na-ring" hidden>'
        f'<div class="na-seg" role="group" aria-label="屆次">{buttons}</div>'
        '<div class="na-constellation"><div class="na-stage" id="na-stage" tabindex="0" role="group" aria-label="得獎節目星環，左右方向鍵切換，Enter 查看介紹">'
        '<canvas id="na-ring-gl" aria-hidden="true"></canvas>'
        f'<div class="na-core"><span>NOW AWARDS</span><b id="na-year">{years[0]}</b></div><ul id="na-ring"></ul></div>'
        '<aside id="na-panel" hidden aria-live="polite" aria-label="節目介紹"></aside></div>'
        '<div class="na-ctrl"><button type="button" id="na-prev" aria-label="上一個">←</button>'
        '<button type="button" id="na-auto" aria-pressed="true">暫停轉動</button>'
        '<button type="button" id="na-next" aria-label="下一個">→</button></div></div>')


def gravity_data(r):
    """動畫要用的圖片與節目資料放在隱藏區塊；圖片 loading=lazy，程式用到才下載。"""
    h = b.h
    order = ring_order()
    names = ['cymbal-face', 'kv-2026-chars'] + ['nao-forward', 'nao-turn-1']
    images = ''.join(
        f'<img data-img="{n.replace("cymbal-face", "cymbal").replace("kv-2026-chars", "chars")}" src="assets/img/gravity/{n}.webp" alt="" loading="lazy">' for n in names)
    shows = ''
    for slug in dict.fromkeys(s for slugs in order.values() for s in slugs):
        show = b.SHOWS[slug]
        history = [[e['year'], a['award'], a['winner']] for e in b.EDITIONS for a in e.get('awards', []) if a['show'] == slug]
        small = f'assets/img/nominees/{b.LATEST["year"]}/{slug}.webp'   # 星環只顯示 150px，用小圖
        cover = small if (b.ROOT / small).exists() else b.cover_path(show)
        shows += (
            f'<div data-show="{slug}" data-name="{h(show["name"])}" data-intro="{h(DISCOVERY["shows"][slug]["reason"])}" '
            f'data-history="{h(json.dumps(history, ensure_ascii=False))}">'
            f'<img src="{r}{b.web(cover)}" alt="" loading="lazy">'
            f'<a href="https://podcasts.apple.com/tw/podcast/id{show["apple_id"]}" target="_blank" rel="noopener">收聽節目</a>'
            f'<a href="winners/{slug}/">節目頁面</a></div>')
    return f'<div class="na-data" id="na-data" hidden data-order="{h(json.dumps(order))}">{images}{shows}</div>'


def listening(e, r, n):
    """五個階段與評審介紹。內容直接讀 content/<年>/method.html，兩處永遠一致。"""
    h = b.h
    source = (b.ROOT / f'content/{e["year"]}/method.html').read_text(encoding='utf-8')
    labels = re.findall(r'<label for="step\d"><span>\d+</span>(.*?)</label>', source)
    panels = re.findall(r'<article class="step-panel p\d"><h3>.*?</h3><p>(.*?)</p>', source)
    tracks = re.findall(r'<h4>(.*?)</h4>', source)
    judges = re.findall(r'<img src="\.\./assets/img/judges/(\w+)\.jpg" alt="(.*?)"[^>]*><div><small>(.*?)</small>'
                        r'<strong>(.*?)</strong><em>(.*?)</em><ul>(.*?)</ul>', source)
    director = re.search(r'<div class="judges"><span>(.*?)</span>', source)
    assert len(labels) == len(panels) == len(judges) == 5 and len(tracks) == 3, '評選頁的結構改了，首頁解析要跟著改'
    steps = ''
    for i, (label, text) in enumerate(zip(labels, panels), 1):
        extra = '<ul class="tracks">' + ''.join(f'<li>{t}</li>' for t in tracks) + '</ul>' if 'AI' in label else ''
        steps += f'<li class="{"final" if i == 5 else ""}"><b>{i:02}</b><h3>{label}</h3><p>{text}</p>{extra}</li>'
    people = ''.join(
        f'<li><img src="assets/img/judges/{key}.webp" alt="{alt}" width="345" height="502" loading="lazy" decoding="async">'
        f'<div><small>{title}</small><h3>{name}</h3><em>{quote}</em><ul>{points}</ul></div></li>'
        for key, alt, title, name, quote, points in judges)
    return (
        '<section class="v4-listen" id="method"><div class="wrap"><div class="v4-head"><h2>不只流量，更看見價值。</h2>'
        f'<p>第{n}屆採 AI 輔助初篩，最終得獎名單由專業評審團裁決。</p></div>'
        f'<h3 class="listen-sub">評選五階段</h3><ol class="stage-flow">{steps}</ol>'
        f'<h3 class="listen-sub">五大評審長</h3><ul class="judge-list">{people}</ul>'
        + (f'<p class="listen-note">{director[1]}</p>' if director else '')
        + f'<p class="v4-more"><a class="btn primary" href="{e["year"]}/#method">看完整評選機制</a></p></div></section>')


def home():
    h, r = b.h, ''
    e, up = b.LATEST, b.UPCOMING
    n = b.zh(e['number'])
    kv = e['kv']
    nominees = len(json.loads((b.ROOT / e['nominees']).read_text(encoding='utf-8'))['shows'])

    opening = (
        f'<section class="v4-opening"><div class="v4-kv" id="kv" data-nominees="{nominees}">'
        + b.picture(kv['image'], r, kv['alt'], 1600, 900, priority=True)
        + '<img class="kv-plate" src="assets/img/gravity/kv-2026-plate.webp" srcset="assets/img/gravity/kv-2026-plate-800.webp 800w, assets/img/gravity/kv-2026-plate.webp 1600w" sizes="100vw" alt="" width="1600" height="900" decoding="async">'
        + '<button type="button" class="kv-strike" id="kv-strike"><span>敲一下金鈸</span></button>'
        '<div class="kv-guide" id="kv-guide" hidden><img src="assets/img/mascot.webp" alt="" width="96" height="96">'
        '<div><p id="kv-line" aria-live="polite">叮！你把我叫醒了。想聽點什麼？</p>'
        '<a href="discover/">幫我挑一個節目</a><a href="winners/">看得獎名單</a></div></div></div>'
        '<div class="wrap v4-title"><h1>好聲音，<br>值得被聽見。</h1>'
        # 3D 開場前兩幕的旁白，只在故事播放時顯示
        '<p class="story-line" data-s="1" aria-hidden="true">夜深了，有人<br>對著麥克風開口。</p>'
        '<p class="story-line" data-s="2" aria-hidden="true">一個人聽見，<br>又一個人聽見。</p>'
        '<div><p class="v4-claim">讓好聲音被聽見，讓創作者被看見。</p>'
        f'<p>{h(e["hero_lead"])}</p><div class="actions"><a class="btn primary" href="#hall">探索第{n}屆得獎節目</a>'
        + (f'<a class="btn outline" href="{up["year"]}/">第{b.zh(up["number"])}屆最新消息</a>' if up else '')
        + '</div></div></div></section>')

    mission = (
        '<section class="v4-mission" id="mission"><div class="wrap"><h2><span>好的聲音不只是陪伴，</span><br><span>更能喚醒思考、</span><span>創造改變。</span></h2>'
        '<div class="mission-body"><p>鬧鐘獎由盛德好整合行銷主辦。我們希望透過專業評選與獎項肯定，讓優秀的 Podcast 內容與創作者被更多人看見。</p>'
        '<dl><div><dt>給聽眾</dt><dd>從得獎節目裡，找到下一個值得收聽的聲音。</dd></div>'
        '<div><dt>給創作者</dt><dd>讓長期耕耘的作品被認真聆聽、被公開肯定。</dd></div>'
        '<div><dt>給產業與品牌</dt><dd>在典禮與知識沙龍裡，認識彼此、開始合作。</dd></div></dl></div></div></section>')

    editions = b.EDITIONS
    tabs = ''.join(
        f'<button type="button" role="tab" id="tab-{x["year"]}" aria-controls="journey-{x["year"]}" data-year="{x["year"]}" '
        f'aria-selected="{"true" if x is e else "false"}" tabindex="{0 if x is e else -1}"><strong>{x["year"]}</strong><span>第{b.zh(x["number"])}屆</span></button>'
        for x in editions)
    journey = (
        '<section class="v4-journey" id="editions"><div class="wrap"><div class="v4-head"><h2>每一屆，都是新的聲音。</h2>'
        '<p>點年份，回到那一年的現場。</p></div>'
        f'<div class="journey-tabs" role="tablist" aria-label="選擇屆數">{tabs}</div>'
        f'<div class="journey-panels">{"".join(journey_panel(x, r) for x in editions)}</div></div></section>')

    # 榮耀名人堂以聲音星環呈現；沒有 JavaScript 時改列封面
    seen = {}
    for a in e['awards']:
        seen.setdefault(a['show'], []).append(a['award'])
    tiles = ''.join(cover_tile(slug, r, '、'.join(v)) for slug, v in seen.items())
    hall = (
        '<section class="v4-hall" id="hall"><span id="winners"></span><div class="wrap"><div class="v4-head"><h2>聲音星環</h2>'
        f'<p>{e["year"]} 共 {len(e["awards"])} 座獎項、{len(seen)} 個得獎節目。拖曳、左右滑動或用方向鍵轉動，點一張封面看它的故事。</p></div>'
        + constellation() + f'<noscript><ul class="cover-wall">{tiles}</ul></noscript>'
        '<p class="v4-more"><a class="btn primary" href="winners/">看完整得獎名單</a></p></div></section>')

    chips = ''.join(f'<li><a href="discover/#{s["id"]}">{h(s["label"])}</a></li>' for s in DISCOVERY['scenarios'])
    discovery = (
        '<section class="v4-discovery" id="discovery"><div class="wrap"><img src="assets/img/mascot-900.webp" alt="小鬧" width="900" height="900" loading="lazy">'
        f'<div><h2><span>今天，想聽</span><span>什麼樣的聲音？</span></h2><p>選一個心情，小鬧從得獎節目裡幫你挑。</p><ul class="mood-list">{chips}</ul>'
        '<p class="v4-sublink"><a href="quiz/">或做 7 題小測驗，看看你的聆聽人格</a></p></div></div></section>')

    names = ''.join(f'<li><a href="creators/{c["creator_id"]}/">{h(c["name"])}</a></li>' for c in CREATORS)
    talks = ''.join(
        f'<li><a href="events/#{x["id"]}"><time datetime="{x["date"]}">{x["date"][5:].replace("-", "/")}</time>'
        f'<span><strong>{h(x["title"])}</strong><small>{h("、".join(s[0] for s in x["speakers"]))}</small></span></a></li>'
        for x in EVENTS if x['type'] == '知識沙龍')
    community = (
        '<section class="v4-community" id="community"><div class="wrap"><div><h2>聲音背後的人</h2>'
        f'<p>歷屆得獎創作者。一個節目可能有好幾位主持人，一位主持人也不只一個身分。</p><ul class="name-cloud">{names}</ul>'
        '<a class="btn outline" href="creators/">認識創作者</a></div><div><h2>知識沙龍</h2>'
        f'<p>典禮之外，創作者坐下來聊睡眠、理財與人生。</p><ol class="talk-list">{talks}</ol>'
        '<a class="btn outline" href="events/">看所有活動</a></div></div></section>')

    press = b.press_list()
    stories = b.EDITORIAL['articles']
    lead = stories[-1]
    rows = [('press', x) for x in press[:2]] + [('articles', x) for x in stories[:-1]]
    listing = ''.join(
        f'<li><a href="{k}/{x["id"]}.html"><span>{h(x["category"])}・{h(x.get("date") or str(x["year"]))}</span><strong>{h(x["title"])}</strong></a></li>'
        for k, x in rows)
    media = (
        '<section class="v4-media" id="news"><span id="articles"></span><div class="wrap"><div class="v4-head"><h2>鬧鐘響了！</h2>'
        '<p><a href="news/">新聞中心</a>　<a href="articles/">品牌文章</a></p></div><div class="media-layout">'
        f'<a class="media-lead" href="articles/{lead["id"]}.html">'
        + b.picture('assets/img/next-stage.jpg', r, '舞台燈光意象', 1300, 732, sizes='(max-width:900px) 100vw, 58vw')
        + f'<span>{h(lead["category"])}</span><h3>{h(lead["title"])}</h3><p>{h(lead["summary"])}</p></a>'
        f'<ul class="media-rows">{listing}</ul></div>')

    partner = (
        '<div class="home-partners" id="partners"><h3>一起讓好聲音走得更遠</h3>'
        f'<p class="partners-lead">{e["year"]} 第{n}屆合作夥伴</p>{b.logo_groups(e, r)}'
        '<p class="v4-more"><a class="btn primary" href="partners/">了解合作方式</a></p></div>')

    # 最後一段：下一屆邀請與常見問題
    answers = ''.join(f'<details><summary>{h(q)}</summary><p>{h(a)}</p></details>' for q, a in b.SITE['faq'])
    ask = f'<div class="wrap home-faq" id="faq"><h3>小鬧幫你找答案。</h3><div>{answers}</div></div>'
    closing = b.next_section(r, up, ask) if up else f'<section class="next">{ask}</section>'
    body = opening + mission + hall + discovery + journey + community + listening(e, r, n) + media + partner + '</div></section>' + closing
    body += gravity_data(r)
    b.page('', b.SITE['home_title'], b.SITE['description'], body, guide='home',
           schema=[{'@context': 'https://schema.org', '@type': 'WebSite', 'name': f'{b.SITE["name"]} {b.SITE["name_en"]}',
                    'url': b.SITE['base_url'], 'inLanguage': 'zh-Hant-TW', 'publisher': b.organization()},
                   dict({'@context': 'https://schema.org'}, **b.organization())])


def intro(title, text, r, crumbs, extra=''):
    return (f'<section class="v4-intro"><div class="wrap">{b.breadcrumbs(crumbs, r)}<h1>{title}</h1><p>{text}</p>{extra}</div></section>')


def discover():
    h, r = b.h, '../'
    buttons = ''.join(f'<li><a href="#{s["id"]}" data-mood="{s["id"]}">{h(s["label"])}</a></li>' for s in DISCOVERY['scenarios'])
    groups = ''
    for s in DISCOVERY['scenarios']:
        cards = ''.join(pick_card(x, r) for x in s['shows'])
        groups += (f'<section class="mood" id="{s["id"]}"><h2>{h(s["label"])}</h2><div class="pick-list">{cards}</div>'
                   '<button type="button" class="btn darkbtn again">再推薦一個</button></section>')
    pool = ''.join(pick_card(x, r) for x in b.SHOWS)
    body = (intro('小鬧聲音探索器', '選一個現在的心情，小鬧從歷屆得獎節目裡挑一個給你。', r, [('聲音探索', None)],
                  f'<ul class="mood-list" id="mood-list">{buttons}</ul>')
            + f'<div class="v4-light"><div class="wrap" id="moods">{groups}</div>'
            '<div class="wrap" id="favorites"><h2>我的收藏</h2><p class="v4-note">只存在你這台裝置的瀏覽器裡，不需要登入。</p>'
            f'<p id="fav-empty">還沒有收藏。按節目卡上的愛心，就會放到這裡。</p><div class="pick-list" id="fav-list">{pool}</div></div>'
            f'<div class="wrap"><p class="v4-note">推薦依據：{h(DISCOVERY["source"])}。</p>'
            '<p class="v4-more"><a class="btn darkbtn" href="../quiz/">做聆聽人格小測驗</a></p></div></div>')
    b.page('discover/', '聲音探索器｜鬧鐘獎得獎 Podcast 推薦', '依心情與收聽情境，從鬧鐘獎歷屆得獎節目中找到下一個想聽的 Podcast。', body, guide='discover')


def quiz():
    h, r = b.h, '../'
    items = ''
    for i, q in enumerate(QUIZ['questions'], 1):
        opts = ''.join(f'<label><input type="radio" name="q{i}" value="{o["type"]}"><span>{h(o["label"])}</span></label>' for o in q['options'])
        items += f'<fieldset data-step="{i}"><legend><small>第 {i} 題，共 {len(QUIZ["questions"])} 題</small>{h(q["q"])}</legend>{opts}</fieldset>'
    results = ''
    for key, t in QUIZ['types'].items():
        cards = ''.join(pick_card(x, r) for x in t['shows'])
        results += (f'<section class="result" id="result-{key}" data-type="{key}" data-name="{h(t["name"])}" data-text="{h(t["text"])}" hidden>'
                    f'<img src="../assets/img/mascot.webp" alt="小鬧" width="200" height="200"><h2>{h(t["name"])}</h2><p>{h(t["text"])}</p>'
                    f'<div class="result-actions"><button type="button" class="btn primary make-card">產生分享卡</button>'
                    '<button type="button" class="btn outline restart">重新測驗</button></div>'
                    f'<h3>適合你的三個節目</h3><div class="pick-list">{cards}</div></section>')
    body = (intro('你的聆聽人格', f'7 題，大約 1 分鐘。{h(QUIZ["notice"])}', r, [('聲音探索', 'discover/'), ('聆聽人格測驗', None)])
            + f'<div class="v4-quiz"><div class="wrap"><noscript><p>看結果需要開啟 JavaScript。</p></noscript><form id="quiz">{items}'
            '<div class="quiz-nav"><button type="button" class="btn outline" id="quiz-back">上一題</button>'
            '<progress id="quiz-progress" value="0" max="7" aria-label="作答進度"></progress></div></form>'
            f'{results}<div id="share" hidden><img id="share-image" alt="聆聽人格分享卡" width="1080" height="1920">'
            '<p><a class="btn primary" id="share-download" download="now-awards-listening-type.png">下載分享卡</a></p>'
            '<p class="v4-note">手機也可以長按圖片存到相簿。</p></div></div></div>')
    b.page('quiz/', '聆聽人格小測驗｜鬧鐘獎', '7 題找出你的聆聽偏好，並獲得得獎 Podcast 推薦與分享卡。', body, guide='discover')


def awards_of(c):
    return [(e, a) for e in reversed(b.EDITIONS) for a in e['awards']
            if a['show'] in c['podcast_ids'] and a['winner'] in c['award_names']]


def creators():
    h = b.h
    r = '../'
    cards = ''
    for c in CREATORS:
        show = b.SHOWS[c['podcast_ids'][0]]
        won = '、'.join(f'{e["year"]} {a["award"]}' for e, a in awards_of(c))
        cards += (f'<li><a href="{c["creator_id"]}/"><img src="{r}{b.cover_path(show)}" alt="" width="600" height="600" loading="lazy">'
                  f'<span><strong>{h(c["name"])}</strong><em>{h(show["name"])}</em><small>{h(won)}</small></span></a></li>')
    body = (intro('創作者聚落', '歷屆鬧鐘獎得獎創作者與他們的節目。想合作或更正資料，歡迎透過官方 Facebook 聯繫主辦團隊。', r, [('創作者', None)])
            + f'<div class="v4-light"><div class="wrap"><ul class="creator-list">{cards}</ul></div></div>')
    b.page('creators/', 'Podcast 創作者｜鬧鐘獎歷屆得獎者', '認識鬧鐘獎歷屆得獎 Podcast 創作者、節目與獎項紀錄。', body, guide='winners')

    r = '../../'
    for c in CREATORS:
        rows = ''.join(f'<li><a href="{r}{e["year"]}/">{e["year"]} 第{b.zh(e["number"])}屆</a><strong>{h(a["award"])}</strong></li>' for e, a in awards_of(c))
        events_ = ''.join(f'<li><a href="{r}events/#{x["id"]}">{h(x["title"])}</a></li>' for x in EVENTS if c['creator_id'] in x['creator_ids'])
        cards = ''.join(pick_card(x, r) for x in c['podcast_ids'])
        body = (intro(h(c['name']), h(c['biography'] or '鬧鐘獎得獎創作者。'), r, [('創作者', 'creators/'), (c['name'], None)])
                + f'<div class="v4-light"><div class="wrap"><h2>得獎紀錄</h2><ul class="record-list">{rows}</ul>'
                + (f'<h2>活動足跡</h2><ul class="record-list">{events_}</ul>' if events_ else '')
                + f'<h2>節目</h2><div class="pick-list">{cards}</div></div></div>')
        # 只有得獎資料的人物頁先不放進 sitemap，有專訪或介紹後再開
        b.page(f'creators/{c["creator_id"]}/', f'{c["name"]}｜鬧鐘獎得獎創作者', f'{c["name"]} 的鬧鐘獎得獎紀錄與 Podcast 節目。', body,
               guide='winners', listed=bool(c['biography']),
               schema={'@context': 'https://schema.org', '@type': 'Person', 'name': c['name'],
                       'award': [f'第{b.zh(e["number"])}屆鬧鐘獎 {a["award"]}' for e, a in awards_of(c)]})


def events():
    h, r = b.h, '../'
    years = sorted({x['year'] for x in EVENTS}, reverse=True)
    blocks, schema = '', []
    up = b.UPCOMING
    if up:
        blocks += (f'<section class="event-year" id="y{up["year"]}"><h2>{up["year"]}<span>{STATUS["upcoming"]}</span></h2>'
                   f'<p>{h(up["next_text"])}</p><p>{b.external(b.SITE["facebook"], "到 Facebook 追蹤公告", "btn darkbtn")}</p></section>')
    for year in years:
        edition = next(e for e in b.EDITIONS if e['year'] == year)
        items = ''
        for x in [x for x in EVENTS if x['year'] == year]:
            when = f'{x["date"].replace("-", "/")}　{x["time"]}' if x['date'] else '日期待確認'
            speakers = ''.join(f'<li><strong>{h(n)}</strong>{h(t)}</li>' for n, t in x['speakers'])
            image = ''
            if x['image']:
                w_, ht = b.size(x['image'])
                image = (f'<a href="{r}{b.web(x["image"])}" data-lightbox="{h(x["title"])}">'
                         f'{b.picture(x["image"], r, x["title"], w_, ht, priority=not items and year == years[0])}</a>')
            items += (f'<article class="event" id="{x["id"]}"><div class="event-art">{image}</div><div>'
                      f'<p class="event-meta"><span>{h(x["type"])}</span><span>{STATUS[x["status"]]}</span></p><h3>{h(x["title"])}</h3>'
                      f'<p class="event-when">{h(when)}</p><p>{h(x["summary"])}</p>'
                      + (f'<ul class="speaker-list">{speakers}</ul>' if speakers else '') + '</div></article>')
            if x['date']:
                schema.append({'@context': 'https://schema.org', '@type': 'Event', 'name': x['title'], 'startDate': x['date'],
                               'location': {'@type': 'Place', 'name': edition['venue'], 'address': edition['venue']},
                               'organizer': {'@type': 'Organization', 'name': b.LATEST['organizer']}})
        blocks += (f'<section class="event-year" id="y{year}"><h2>{year}<span>第{b.zh(edition["number"])}屆</span></h2>{items}'
                   f'<p><a class="btn darkbtn" href="{r}{year}/">看第{b.zh(edition["number"])}屆回顧</a></p></section>')
    jump = ''.join(f'<li><a href="#y{y}">{y}</a></li>' for y in ([up['year']] if up else []) + years)
    body = (intro('知識沙龍與活動', '典禮之外的對談、講座與相聚。依年度整理。', r, [('知識沙龍', None)], f'<ul class="mood-list">{jump}</ul>')
            + f'<div class="v4-light"><div class="wrap">{blocks}</div></div>')
    b.page('events/', '知識沙龍與年度活動｜鬧鐘獎', '鬧鐘獎歷屆知識沙龍、講者與頒獎典禮活動紀錄。', body, guide='event', schema=schema)


def partners():
    h, r = b.h, '../'
    e = b.LATEST
    years = ''
    for x in reversed(b.EDITIONS):
        groups = b.logo_groups(x, r)
        if groups:
            years += f'<h3 class="year-head">{x["year"]} 第{b.zh(x["number"])}屆</h3>{groups}'
    facts = ''.join(f'<div><dt>{h(t)}</dt><dd>{h(v)}</dd></div>' for v, t in e['stats'])
    source = b.external(e['source']['url'], h(e['source']['label']))
    ways = (('年度盛典合作', '典禮現場、星光大道與頒獎時刻的品牌參與。'),
            ('知識沙龍合作', '以一個對大家有用的主題，和創作者坐下來聊。'),
            ('Podcast 內容合作', '節目專訪、口播或短影音，由節目方確認後執行。'),
            ('創作者跨界合作', '品牌與得獎創作者一起企劃內容或活動。'),
            ('活動體驗合作', '讓與會者在現場實際用到產品或服務。'),
            ('全年內容合作', '頒獎季之外的內容與聚會。'))
    rows = ''.join(f'<li><h3>{t}</h3><p>{d}</p></li>' for t, d in ways)
    body = (intro('品牌合作', '鬧鐘獎把 Podcast 創作者聚在一起。品牌可以在這裡認識他們，也和他們的聽眾相遇。', r, [('品牌合作', None)],
                  '<p class="actions">' + b.external(b.SITE['facebook'], '透過 Facebook 洽詢', 'btn primary') + '</p>')
            + '<div class="v4-light"><div class="wrap">'
            f'<h2>公開可查的成果</h2><dl class="journey-stats big">{facts}</dl>'
            f'<p class="v4-note">數字來源：{source}。新聞中心另有 {len(b.EDITORIAL["media"])} 筆媒體連結索引。</p>'
            f'<p><a class="btn darkbtn" href="{r}news/">看媒體露出</a> <a class="btn darkbtn" href="{r}events/">看知識沙龍</a></p>'
            '<h2>可以怎麼合作</h2><p class="v4-proposal">以下是企劃提案方向，實際形式與內容以主辦單位確認為準。</p>'
            f'<ul class="way-list">{rows}</ul><h2>歷屆合作夥伴</h2>{years}</div></div>')
    b.page('partners/', '品牌合作｜鬧鐘獎 NOW AWARDS', '了解鬧鐘獎的品牌合作方向、歷屆合作夥伴與公開活動成果。', body, guide='partner')
