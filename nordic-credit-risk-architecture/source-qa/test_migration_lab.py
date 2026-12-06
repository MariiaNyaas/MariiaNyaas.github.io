"""Independent exact-rational QA of the synthetic migration panel, including displayed cells."""
import os
from fractions import Fraction as F
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent.parent
SPECS={
'rating':(
 [[90,8,1,0,1],[5,84,8,2,1],[1,8,77,10,4],[0,2,10,73,15],[0,0,0,0,100]],
 [[80,13,4,1,2],[3,71,16,6,4],[0,4,63,22,11],[0,1,5,64,30],[0,0,0,0,100]],
 [[600,300,80,20,0],[300,400,230,70,0]]),
'arrears':(
 [[94,4,1,0,1],[45,40,10,3,2],[15,20,45,15,5],[8,7,15,45,25],[0,0,0,0,100]],
 [[88,8,2,0,2],[30,40,19,6,5],[8,12,40,25,15],[4,4,10,37,45],[0,0,0,0,100]],
 [[1000,0,0,0,0],[850,80,45,25,0]])}

def probabilities(b,a,w):
    result=[[F(x,100)*(1-F(w,100))+F(y,100)*F(w,100) for x,y in zip(br,ar)]
            for br,ar in zip(b,a)]
    assert all(sum(r)==1 and all(0<=p<=1 for p in r) for r in result)
    assert result[4]==[0,0,0,0,1]
    return result

def multiply(v,m):
    return [sum(v[i]*m[i][j] for i in range(5)) for j in range(5)]

def expected(initial, m, base, qmax, kind):
    current=list(map(F,initial)); ref=current[:]; rows=[]
    for q in range(qmax+1):
        rates=[None,None,None]
        if q:
            old=current[:]
            current=multiply(old,m);ref=multiply(ref,base)
            performing=sum(old[:4]);arrears=sum(old[1:4])
            assert current[4]>=old[4]
            if kind=='rating':
                rates[:2]=[100*sum(old[i]*m[i][j] for i in range(4) for j in range(4) if j<i)/performing,
                           100*sum(old[i]*m[i][j] for i in range(4) for j in range(4) if j>i)/performing]
            elif arrears:
                rates[:2]=[100*sum(old[i]*m[i][0] for i in range(1,4))/arrears,
                           100*sum(old[i]*m[i][j] for i in range(1,4) for j in range(i+1,5))/arrears]
            rates[2]=100*(current[4]-old[4])/performing
            assert all(x is None or 0<=x<=100 for x in rates)
        assert sum(current)==sum(ref)==1000 and all(v>=0 for v in current)
        rows.append([*current,sum(current),current[4]/10,ref[4]/10,*rates])
    return rows

def compare(display, expected):
    assert len(display)==len(expected),(display,expected)
    for x,y in zip(display,expected):
        if y is None: assert x=='—',(x,y)
        else: assert abs(float(x)-float(y))<=0.000050001,(x,float(y))

def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        options={'headless':True}
        if os.getenv('CHROMIUM_PATH'):options['executable_path']=os.environ['CHROMIUM_PATH']
        browser=p.chromium.launch(**options)
        page=browser.new_page(viewport={'width':1280,'height':900});errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.locator('[data-module="6"]').click()
        page.locator('.migration-lab').wait_for()
        combos=0; rows=0
        for kind,(b,a,cohorts) in SPECS.items():
            page.select_option('#migration-kind',kind)
            base=probabilities(b,a,0)
            for w in (0,25,50,75,100):
                m=probabilities(b,a,w)
                page.select_option('#migration-shock',str(w))
                for qmax in (1,2,4,8,12):
                    page.select_option('#migration-quarters',str(qmax))
                    tables=page.locator('.migration-matrix')
                    for ti,mat in enumerate([m,base,probabilities(b,a,100)]):
                        displayed=tables.nth(ti).locator('tbody tr')
                        for i,r in enumerate(mat):
                            compare(displayed.nth(i).locator('td').all_text_contents(),
                                    [*(100*x for x in r),100,50*sum(abs(x-y) for x,y in zip(r,base[i]))])
                    for vi,initial in enumerate(cohorts):
                        predicted=expected(initial,m,base,qmax,kind)
                        table=page.locator(f'.migration-vintage[data-vintage="{vi}"] tbody tr')
                        assert table.count()==len(predicted)
                        for qi,row in enumerate(predicted):
                            compare(table.nth(qi).locator('td').all_text_contents(),row)
                            rows+=1
                        assert predicted[-1][6]>=predicted[-1][7]
                    combos+=1
        page.locator('[data-module="0"]').click()
        assert page.locator('.migration-lab').count()==0
        page.locator('[data-module="6"]').click()
        assert page.input_value('#migration-kind')=='arrears'
        assert page.input_value('#migration-shock')=='100'
        assert page.input_value('#migration-quarters')=='12'
        page.select_option('#market','NOR')
        assert page.input_value('#migration-quarters')=='12'
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),page.evaluate('document.documentElement.scrollWidth')
        assert not errors,errors
        browser.close()
    server.shutdown()
    print(f'Migration QA: {combos} configurations, {rows} vintage-quarter rows, exact rational probabilities and expected stocks/flows, row sums, absorption, conservation, stress sensitivity, null denominators, persistent controls and 390px layout passed.')
    for kind,(b,a,cohorts) in SPECS.items():
        for i,initial in enumerate(cohorts):
            base=probabilities(b,a,0)
            end=expected(initial,probabilities(b,a,100),base,8,kind)[-1]
            print(f'{kind} vintage {i+1}: 8q cumulative default baseline {float(end[7]):.4f}%, adverse {float(end[6]):.4f}%')

if __name__=='__main__':main()
