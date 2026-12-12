"""Independent NumPy/reference counts and browser checks for lagged threshold experiments."""
import itertools,json,os,statistics
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
import numpy as np
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
DATA=json.loads((ROOT/'observations.json').read_text())
CODES=list(DATA['countries'])
NPL='FB.AST.NPER.ZS';GDP='NY.GDP.MKTP.KD.ZG'
METRICS=[NPL,'SL.UEM.TOTL.ZS','FS.AST.PRVT.GD.ZS']
RULES=['fixed','lp','lv','lc','rp','rv','rc']
SOURCE={k:{c:dict(rows) for c,rows in d['countries'].items()} for k,d in DATA['series'].items()}
def val(k,c,y):return SOURCE[k][c].get(y)
def train(k,c,y,L,p,z,pen,region):
    markets=CODES if region else [c]
    periods=[j for j in range(y-L,y) if all(val(k,a,j) is not None for a in markets)]
    if len(periods)<5:return [None]*3,len(periods)
    x=np.array([[val(k,a,j) for a in markets] for j in periods]).flatten()
    q=float(np.percentile(x,p));v=max(0,float(np.average(x)+z*np.std(x,ddof=1)))
    gy=[j for j in range(y-L,y-1) if all(val(GDP,a,j) is not None for a in markets)]
    if len(gy)<4 or any(val(GDP,a,y-1) is None for a in markets):cyc=None
    else:
        gap=statistics.mean(val(GDP,a,j) for j in gy for a in markets)-statistics.mean(val(GDP,a,y-1) for a in markets)
        cyc=max(0,q-pen*max(0,gap))
    return [q,v,cyc],len(periods)
def rows(k,c,years,params):
    fixed,L,p,z,pen,target=params
    out=[]
    for y in years:
        local,ln=train(k,c,y,L,p,z,pen,False);region,rn=train(k,c,y,L,p,z,pen,True)
        a,b=val(NPL,c,y),val(NPL,c,y+1)
        d=b-a if a is not None and b is not None else None
        out.append((y,val(k,c,y),ln,rn,[fixed,*local,*region],d,d>target if d is not None else None))
    return out
def cmp(got,expected):
    assert len(got)==len(expected),(got,expected)
    for g,e in zip(got,expected):
        if e is None:assert g=='—',(g,e)
        elif isinstance(e,str):assert g==e,(g,e)
        else:assert abs(float(g)-e)<0.00005001,(g,e)
def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=ROOT));Thread(target=server.serve_forever,daemon=True).start()
    configs=histories=stats=signals=0
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1280,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/');page.locator('[data-module="2"]').click()
        for i,(a,b) in enumerate(itertools.permutations(CODES,2)):
            page.select_option('#market',a);page.select_option('#peer',b)
            for j,k in enumerate(METRICS):
                page.select_option('#indicator',k)
                start=[2008,2014,2018][(i+j)%3];end=[2025,2022,2024][(i+j)%3]
                page.select_option('#start',str(start));page.select_option('#end',str(end))
                fixed=[2,7,100][j]+(i%3)*0.1
                params=(fixed,[5,8,10,12][(i+j)%4],[50,80,99][i%3],[0,1,4][(i+j)%3],[0,0.25,5][i%3],[0,0.5,1][i%3])
                for key,value in zip(['fixed','lookback','percentile','k','cycle','distress'],params):
                    if key=='lookback':page.select_option('#app-lookback',str(value))
                    else:page.fill('#app-'+key,str(value))
                dom=page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('[data-app-history],[data-app-summary],[data-app-confusion]')].map(e=>[e.attributes[0].name+':'+e.attributes[0].value,[...e.querySelectorAll('td')].map(x=>x.textContent)]))""")
                for c in (a,b):
                    rs=rows(k,c,list(range(start,end+1)),params)
                    for y,x,ln,rn,t,d,hit in rs:
                        cmp(dom[f'data-app-history:{c}:{y}'],[x,ln,rn,*t,d,None if hit is None else 'Yes' if hit else 'No']);histories+=1
                    for n,rule in enumerate(RULES):
                        s=[r for r in rs if r[1] is not None and r[4][n] is not None]
                        breaches=sum(r[1]>r[4][n] for r in s)
                        fixedhits=sum(r[1]>fixed for r in s)
                        hidden=sum(r[1]>fixed and r[1]<=r[4][n] for r in s)
                        ds=[abs(r[4][n]-t[4][n]) for t,r in zip(rs,rs[1:]) if r[4][n] is not None and t[4][n] is not None]
                        cmp(dom[f'data-app-summary:{c}:{rule}'],[len(s),breaches,100*breaches/len(s) if s else None,fixedhits,hidden,100*hidden/fixedhits if fixedhits else None,statistics.mean(ds) if ds else None,len(ds)]);stats+=1
                        complete=[r for r in rs if r[1] is not None and r[6] is not None and all(t is not None for t in r[4])]
                        tp=sum(r[1]>r[4][n] and r[6] for r in complete);fp=sum(r[1]>r[4][n] and not r[6] for r in complete)
                        fn=sum(r[1]<=r[4][n] and r[6] for r in complete);tn=sum(r[1]<=r[4][n] and not r[6] for r in complete)
                        cmp(dom[f'data-app-confusion:{c}:{rule}'],[len(complete),tp,fp,fn,tn,100*fp/(fp+tn) if fp+tn else None,100*fn/(fn+tp) if fn+tp else None]);signals+=1
                configs+=1
        # Strict equality, invalid states, waterfall headroom and escalation.
        page.select_option('#indicator',NPL);page.locator('#app-reset').click()
        page.select_option('#market','FIN');page.select_option('#peer','NOR');page.select_option('#start','2024');page.select_option('#end','2024')
        x=val(NPL,'FIN',2024);assert x is not None
        page.fill('#app-fixed',str(x))
        cmp(page.locator('[data-app-summary="FIN:fixed"] td').all_text_contents(),[1,0,0,0,0,None,None,0])
        page.fill('#app-percentile','100');assert page.locator('[data-app-error]').is_visible()
        page.fill('#app-percentile','80');assert not page.locator('[data-app-error]').count()
        levels={'warning':1,'limit':2,'appetite':3,'tolerance':4,'capacity':5}
        for k,v in levels.items():page.fill('#app-'+k,str(v))
        routes=[(0,'Within'),(1,'Within'),(1.1,'Early warning'),(2,'Early warning'),(2.1,'Operating limit'),(3,'Operating limit'),(3.1,'Appetite'),(4.1,'Tolerance'),(5.1,'Capacity')]
        for value,route in routes:
            page.fill('#app-current',str(value));assert page.locator('#app-disposition').inner_text().startswith(route)
            assert abs(float(page.locator('#app-util').inner_text().split(': ')[1].split('%')[0])-50*value)<0.00005
            for k,v in levels.items():
                cmp(page.locator(f'[data-app-level="{k}"] td').all_text_contents()[:2],[v,v-value])
        page.fill('#app-limit','0');assert page.locator('[data-app-water-error]').is_visible()
        page.fill('#app-limit','2');page.fill('#app-appetite','1');assert page.locator('[data-app-water-error]').is_visible()
        page.fill('#app-appetite','3');page.fill('#app-current','3.1')
        page.locator('[data-module="0"]').click();page.locator('[data-module="2"]').click()
        assert page.locator('#app-current').input_value()=='3.1'
        page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors,errors
        browser.close()
    server.shutdown()
    print(f'Appetite QA: {configs} configurations, {histories} market-year rows, {stats} threshold summaries, {signals} confusion matrices, strict boundary, 9 escalation cases, invalid values, persistence and 390px viewport passed.')
if __name__=='__main__':main()
