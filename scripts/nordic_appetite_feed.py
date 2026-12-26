"""Validate a Nordic Credit Appetite Lab release and emit public-only JSON.

Read a feed on stdin. Supply the previously published feed's path to check
continuity and reject silent EBA restatements. Uses only Python stdlib.
"""
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

CODES = ('DK','FI','IS','NO','SE')
FIELDS = ('hh','mortgage','nfc','sme','cre','s2')
HOSTS = {'eba':{'eba.europa.eu','www.eba.europa.eu'},
         'u':{'oecd.org','www.oecd.org','sdmx.oecd.org'},
         'hpi':{'ec.europa.eu'},'bk':{'ec.europa.eu'}}

def require(ok):
    if not ok:
        raise ValueError('Incomplete or inconsistent release')

def qi(q):
    require(isinstance(q,str) and re.fullmatch(r'20\d\d-Q[1-4]',q))
    n = int(q[:4])*4 + int(q[-1])-1
    now = datetime.now(timezone.utc)
    require(n < now.year*4 + (now.month-1)//3)
    return n

def source(k,url):
    require(isinstance(url,str) and len(url)<800 and not re.search(r"""[\s"'<>,\\\x60]""",url))
    u = urlsplit(url)
    require(u.scheme=='https' and u.netloc in HOSTS[k])
    if k=='eba':
        require(url.startswith('https://') and u.path.lower().endswith('.pdf'))
    return url

def row(vals,n,kind):
    require(len(vals)==n and isinstance(vals,list))
    for x in vals:
        if kind!='eba' and x is None:
            continue
        require(type(x) in (int,float))
        require(0<=x<100 if kind in ('eba','u') else -100<=x<=1500)
        if kind=='eba':
            require(abs(x*10-round(x*10))<1e-6)
    return vals

def prepare(d,old=None):
    out = {'references':{},'origins':{},'checks':{}}
    for key in ('eba','labour','macro'):
        src=d[key]
        qs=src['quarters']
        n=len(qs)
        require(n and qs==sorted(set(qs)))
        tuple(map(qi,qs))
        if old:
            require(set(old[key]['quarters']).issubset(qs))
        dst=out[key]={'quarters':qs,'values':{}}
        if key=='eba':
            require(n>=13 and qs[0]=='2023-Q3' and qi(qs[-1])-qi(qs[0])==n-1)
            dst['sources']={q:source('eba',src['sources'][q]) for q in qs}
        if key=='macro':
            dst['flags']={}
        for c in CODES:
            v=src['values'][c]
            if key=='eba':
                dst['values'][c]={f:row(v[f],n,'eba') for f in FIELDS}
                if old:
                    for f in FIELDS:
                        prev=old[key]['values'][c][f]
                        require(v[f][:len(prev)]==prev)
            elif key=='labour':
                dst['values'][c]=row(v,n,'u')
            else:
                dst['values'][c]={f:row(v[f],n,f) for f in ('hpi','bk')}
                flags=dst['flags'][c]={}
                for k in ('hpi','bk'):
                    flag=src['flags'][c][k]
                    require(isinstance(flag,list) and len(flag)==n and all(re.fullmatch('[A-Za-z ]{0,15}',t) for t in flag))
                    flags[k]=flag
    for k in HOSTS:
        key={'eba':'eba','u':'labour'}.get(k,'macro')
        z=d['checks'][k]
        dt=datetime.fromisoformat(z['at'].replace('Z','+00:00'))
        require(dt.tzinfo is not None and dt<=datetime.now(timezone.utc))
        qs=out[key]['quarters']
        require(z['period'] in qs)
        if old:
            require(qi(z['period'])>=qi(old['checks'][k]['period']))
            require(dt>=datetime.fromisoformat(old['checks'][k]['at'].replace('Z','+00:00')))
        out['checks'][k]={'period':z['period'],'at':dt.isoformat().replace('+00:00','Z'),'source':source(k,z['source'])}
        if k=='eba':
            require(z['period']==qs[-1])
            continue
        refs=out['references'][k]={}
        exceptions=out['origins'][k]={}
        for i,q in enumerate(qs):
            raw=d['references'][k].get(q)
            if raw:
                refs[q]=source(k,raw)
            for c in CODES:
                v=out[key]['values'][c]
                n=(v if k=='u' else v[k])[i]
                if old and q in old[key]['quarters']:
                    ov=old[key]['values'][c]
                    if (ov if k=='u' else ov[k])[old[key]['quarters'].index(q)] is not None:
                        require(n is not None)
                if n is None:
                    continue
                ref=source(k,d.get('origins',{}).get(k,{}).get(q,{}).get(c,raw))
                if ref!=raw:
                    exceptions.setdefault(q,{})[c]=ref
        require(z['period'] in refs or z['period'] in exceptions)
    return out

if __name__=='__main__':
    prev=json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv)>1 else None
    print(json.dumps(prepare(json.load(sys.stdin),prev),ensure_ascii=False,separators=(',',':')))

