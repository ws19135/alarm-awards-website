from pathlib import Path
import json, re, html
p=Path(__file__).resolve().parent
f=p/'index.html'
data=json.loads((p/'data/editorial.json').read_text())
s=f.read_text()
s,n=re.subn(r'const EDITORIAL=.*?;\s*const IS_PREVIEW=',lambda m:'const EDITORIAL='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\nconst IS_PREVIEW=',s,count=1,flags=re.S)
assert n==1, 'Missing editorial block'
f.write_text(s)
e=lambda x:html.escape(str(x),quote=True)
for kind in ('press','articles'):
    (p/kind).mkdir(exist_ok=True)
    for x in data[kind]:
        assert re.fullmatch(r'[a-z0-9-]+',x['id'])
        sect='news' if kind=='press' else 'articles'
        note='主辦方提供標題與媒體清單；內文為摘要整理，非新聞稿逐字全文。' if kind=='press' else '網站編輯示範草稿，待正式審稿發布。'
        body=''.join(f'<h2>{e(a)}</h2><p>{e(b)}</p>' for a,b in x['body'])
        refs=''.join(f'<a href="{e(b)}" target="_blank" rel="noopener noreferrer">{e(a)} ↗</a>' for a,b in x['sources'])
        sources=f'<div class="sources"><h2>媒體與參考來源</h2>{refs}</div>' if refs else ''
        title=e(x['title'])
        summary=e(x['summary'])
        category=e(x['category'])
        year=e(x['year'])
        date=' / '+e(x['date']) if x.get('date') else ''
        page=f'<!DOCTYPE html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="description" content="{summary}"><title>{title}｜鬧鐘獎</title><link rel="stylesheet" href="../assets/reader.css"></head><body><header><div class="wrap nav"><a class="brand" href="../index.html">鬧鐘獎 <small>NOW AWARDS</small></a><a class="btn primary" href="../index.html#{sect}">返回列表</a></div></header><main class="wrap" style="max-width:760px"><article class="reader-body"><div class="eyebrow">{category} / {year}{date}</div><h1>{title}</h1><p class="reader-note">{note}</p>{body}{sources}<a class="btn darkbtn" href="../index.html#winners">探索榮耀名人堂 →</a></article></main></body></html>'
        (p/kind/(x['id']+'.html')).write_text(page)
