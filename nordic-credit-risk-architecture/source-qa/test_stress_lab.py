"""Independent Decimal QA of synthetic stress calculations and browser outputs."""
import os,itertools
from decimal import Decimal as D
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
P=[('1','20','35','.30','.40','.15','.20','.10','.8'),
   ('3','65','75','.45','.90','.25','.05','.10','.15'),
   ('2.5','45','85','.35','.30','.60','.10','.50','.3'),
   ('2','35','80','.70','.20','.50','.60','.40','.7')]
PRESETS=[[0]*8,[2,2,3,10,10,0,0,0],[4,5,7,25,20,1,5,5]]
LIMITS=[20,20,30,60,60,100,100,100]
def model(s,shock):
    shock=list(map(D,map(str,shock)));weights=[D(x)/sum(s['weights']) for x in s['weights']]
    rows=[]
    for p,w in zip(P,weights):
        pd0,lgd0,density,*coef=map(D,p)
        pd=min(D(100),pd0+sum(a*b for a,b in zip(coef[:5],shock[:5]))+shock[5])
        lgd=min(D(100),lgd0+coef[5]*shock[3]+shock[6])
        ead=D(s['ead'])*w*(1+shock[7]/100)
        rows.append([ead,pd,lgd,ead*pd/100*lgd/100,ead*density/100])
    loss=sum(x[3] for x in rows);rwa=sum(x[4] for x in rows);cap=D(s['capital'])+D(s['ppop'])-loss
    return [loss,rwa,cap,cap/rwa*100,cap-rwa*D(s['buffer'])/100],rows,10000*sum(w*w for w in weights)
def scale(shock,k):return [min(D(m),D(str(v))*k) for v,m in zip(shock,LIMITS)]
def reverse(s,shock):
    if model(s,[0]*8)[0][-1]<=0:return D(0)
    if model(s,scale(shock,D(10)))[0][-1]>0:return None
    lo,hi=D(0),D(10)
    for i in range(45):
        mid=(hi+lo)/2
        if model(s,scale(shock,mid))[0][-1]<=0:hi=mid
        else:lo=mid
    return hi
def mc(s,shock):
    x=s['seed'];loss=[];breach=0
    for _ in range(1000):
        x=(1664525*x+1013904223)%2**32
        a=D(3)/4+D(x)/D(2**33)
        r=model(s,scale(shock,a))[0]
        loss.append(r[0]);breach+=r[-1]<0
    loss.sort()
    return loss[499],loss[949],D(breach)/10
def cmp(data,expected,eps=.000050001):
    assert len(data)==len(expected)
    for a,b in zip(data,expected):assert abs(float(a.strip('×%'))-float(b))<=eps,(a,b)
def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        kw={'headless':True}
        if os.getenv('CHROMIUM_PATH'):kw['executable_path']=os.environ['CHROMIUM_PATH']
        browser=p.chromium.launch(**kw);page=browser.new_page(viewport={'width':1280,'height':900});errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/');page.locator('[data-module="9"]').click()
        cases=0
        for cap,weights,shock,seed in itertools.product((50,100,400),([45,25,20,10],[0,1,0,0],[1,1,1,1]),[*PRESETS,[20,20,30,60,60,100,100,100]],(0,20261209)):
            s=dict(ead=1000,capital=cap,ppop=20,buffer=12,seed=seed,weights=weights)
            for k,v in s.items():
                if k!='weights':page.fill('#st-'+k,str(v))
            for i,v in enumerate(weights):page.fill(f'#st-weight-{i}',str(v))
            for i,v in enumerate(shock):page.fill(f'#st-shock-{i}',str(v))
            rows=page.locator('.st-summary tbody tr')
            for i,sh in enumerate([*PRESETS,shock]):
                cmp(rows.nth(i).locator('td').all_text_contents(),model(s,sh)[0])
            expected,seg,hhi=model(s,shock)
            for i,r in enumerate(seg):cmp(page.locator('.st-segments tbody tr').nth(i).locator('td').all_text_contents(),r)
            cmp([page.locator('[data-st-hhi]').inner_text()],[hhi])
            rev=reverse(s,shock);actual=page.locator('[data-st-reverse]').inner_text()
            if rev is None:assert actual.startswith('Not reached'),actual
            else:cmp([actual],[rev])
            p50,p95,breach=mc(s,shock)
            cmp([page.locator('[data-st-p50]').inner_text(),page.locator('[data-st-p95]').inner_text()],[p50,p95])
            cmp([page.locator('[data-st-breach]').inner_text()],[breach],.05000001)
            cases+=1
        page.select_option('#st-preset','adverse')
        assert [int(page.input_value(f'#st-shock-{i}')) for i in range(8)]==PRESETS[1]
        page.fill('#st-seed','1.5');assert page.locator('[data-st-error]').is_visible()
        page.fill('#st-seed','1')
        page.fill('#st-ead','0');assert page.locator('[data-st-error]').is_visible()
        page.fill('#st-ead','1000')
        for i in range(4):page.fill(f'#st-weight-{i}','0')
        assert page.locator('[data-st-error]').is_visible()
        page.fill('#st-weight-0','1');assert page.locator('[data-st-hhi]').inner_text()=='10000.0000'
        page.locator('[data-module="8"]').click();page.locator('[data-module="9"]').click()
        assert page.input_value('#st-seed')=='1'
        page.select_option('#market','NOR');assert page.input_value('#st-seed')=='1'
        page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        browser.close()
    server.shutdown()
    print(f'Stress QA: {cases} cases, {cases*4} scenario bridges, {cases*4} segment rows, {cases*1000} independent seeded draws, reverse stress, boundary cases, persistence and 390px layout passed.')
    s=dict(ead=1000,capital=100,ppop=20,buffer=12,seed=20261209,weights=[45,25,20,10])
    for k,shock in zip(['baseline','adverse','severe'],PRESETS):print(k,[float(x) for x in model(s,shock)[0]])
    print('severe reverse',reverse(s,PRESETS[2]),'MC',[float(x) for x in mc(s,PRESETS[2])])
if __name__=='__main__':main()
