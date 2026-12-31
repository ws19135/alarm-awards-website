"""Fetch public podcast artwork by the exact, reviewed Apple Podcast show IDs.

The build publishes only downloaded artwork, not fabricated replacements.
A failed source is reported explicitly; the frontend shows a neutral unavailable state.
"""
import json, pathlib, sys, time, urllib.request, urllib.parse, re, html
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser

root=pathlib.Path(__file__).resolve().parents[1]
data={s['name']:{'id':s['apple_id'],'source':'https://podcasts.apple.com/tw/podcast/id'+s['apple_id']}
      for s in json.loads((root/'data/shows.json').read_text(encoding='utf-8'))}
out=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else root/'assets/podcast-covers'
out.mkdir(parents=True,exist_ok=True)
headers={'User-Agent':'Mozilla/5.0 (compatible; NOWAwards/3.2; podcast directory)','Accept':'*/*'}

def get(url):
    req=urllib.request.Request(url,headers=headers)
    with urllib.request.urlopen(req,timeout=20) as r:
        return r.read(10_000_001),r.headers.get('Content-Type','')

class Meta(HTMLParser):
    def __init__(self):
        super().__init__();self.image=None
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='meta' and a.get('property')=='og:image':
            self.image=a.get('content')

def lookup(id,source):
    for country in ('tw','us'):
        try:
            raw,_=get('https://itunes.apple.com/lookup?'+urllib.parse.urlencode({'id':id,'country':country,'entity':'podcast'}))
            results=json.loads(raw)['results']
            for r in results:
                if str(r.get('collectionId'))==id or str(r.get('trackId'))==id:
                    art=r.get('artworkUrl600') or r.get('artworkUrl100')
                    if art:return art,r.get('collectionName') or r.get('trackName')
        except Exception:
            pass
    raw,_=get(source)
    parser=Meta();parser.feed(raw.decode('utf-8',errors='replace'))
    if parser.image:return parser.image,None
    raise ValueError('No artwork found in official show metadata')

def fetch(item):
    title,info=item
    id=info['id'];source=info['source']
    for attempt in range(2):
        try:
            url,name=lookup(id,source)
            parsed=urllib.parse.urlparse(url)
            if parsed.scheme!='https' or not parsed.hostname or not parsed.hostname.endswith('.mzstatic.com'):
                raise ValueError('Unexpected artwork domain')
            # Apple artwork endpoints support JPEG renditions; no fake covers.
            candidate=re.sub(r'/\d+x\d+[^/]*\.(?:png|webp|jpg|jpeg)(?:\?.*)?$', '/600x600bb.jpg',url,flags=re.I)
            raw,ctype=get(candidate)
            if len(raw)>10_000_000 or not raw.startswith(b'\xff\xd8\xff'):
                raw,ctype=get(url)
            if not (1000<len(raw)<=10_000_000 and raw.startswith(b'\xff\xd8\xff')):
                raise ValueError('Artwork was not a valid JPEG')
            (out/(id+'.jpg')).write_bytes(raw)
            return {'title':title,'id':id,'source':source,'artwork':url,'status':'ok','bytes':len(raw),'feedTitle':name}
        except Exception as e:
            err=str(e)
            time.sleep(1)
    return {'title':title,'id':id,'source':source,'status':'unavailable','error':err[:180]}

with ThreadPoolExecutor(max_workers=4) as pool:
    results=list(pool.map(fetch,data.items()))
(out/'manifest.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
for r in results:print(r['status'],r['id'],r['title'],r.get('error',''))
ok=sum(r['status']=='ok' for r in results)
print(f'PODCAST_COVERS_OK={ok}/{len(results)}')
if not ok:sys.exit('No official artwork downloaded; keep previous live deployment.')
