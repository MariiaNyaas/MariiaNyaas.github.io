"""Independent coordinate unfolding and Decimal checks of the hypothetical transition panel."""
import json,itertools,os
from decimal import Decimal as D
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
DATA=json.loads((ROOT/'esg-2023-24.json').read_text())
MARKETS={'DNK':'DK','FIN':'FI','NOR':'NO','SWE':'SE'}
files={'energy':('pefa','TJ','NETDOM_EUSE'), 'co2':('co2','T','CO2'), 'gva':('gva','CP_MEUR','B1G')}
sources={}
for k,(name,unit,indicator) in files.items():
    raw=json.loads((ROOT/'source-qa'/f'eurostat-{name}-2023-24.raw.json').read_text())
    axes=[sorted(raw['dimension'][d]['category']['index'],key=raw['dimension'][d]['category']['index'].get) for d in raw['id']]
    assert unit in axes[raw['id'].index('unit')]
    assert any(indicator in x for x in axes)
    source={}
    for i,coords in enumerate(itertools.product(*axes)):
        d=dict(zip(raw['id'],coords))
        source[(d['geo'],d['nace_r2'],int(d['time']))]=(raw['value'].get(str(i)),raw.get('status',{}).get(str(i)))
    sources[k]=source
P=[(100,65,10,25000,50,60,2,5),(100,67,6,5000,120,130,1.5,4),(100,74,3,1500,40,35,3,6)]
KEYS=['revenue','energyCost','carbonCost','passThrough','earnings','margin','debtNew','cashCapex','interest','debtService','coverage','cashCoverage','collateralNew','pd','lgd','el']
def dd(x):return D(str(x))
def model(p,s):
    r,o,e,t,d,c,pd,interest=map(dd,p)
    a,b,ps,k,f,h,rs=map(dd,s)
    eextra=a*e/100;cextra=t*b/1000000;pas=(eextra+cextra)*ps/100
    sales=r+pas;profit=sales-o-e-eextra-cextra
    m=profit/sales*100
    borrowing=k*f/100;funded=k-borrowing;ead=d+borrowing
    intcost=(interest+rs)*ead/100
    service=intcost+ead/10
    cashcov=(profit-funded)/service; cov=profit/service
    coll=c-c*h/100
    baseprofit=r-o-e;basecov=baseprofit/(d*interest/100+d/10)
    pdefault=min(D(100),pd+max(D(0),(100*baseprofit/r-m))/5+2*max(D(0),basecov-cashcov))
    lgd=max(D(0),100-70*coll/ead)
    return dict(zip(KEYS,[sales,eextra,cextra,pas,profit,m,ead,funded,intcost,service,cov,cashcov,coll,pdefault,lgd,ead*pdefault*lgd/10000]))
def cmp(cells,values):
    assert len(cells)==len(values)
    for v,x in zip(cells,values):
        if x is None:assert v.startswith('—'),(v,x)
        else:assert abs(float(v.split(' (')[0])-float(x))<=.000050001,(v,x)
def main():
    assert [sum(v[0] is not None for v in sources[k].values()) for k in files]==[40,64,61]
    assert len(DATA['rows'])==64
    for r in DATA['rows']:
        for k in files:
            assert tuple(r[k].values())==sources[k][(MARKETS[r['market']],r['sector'],r['year'])]
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)));Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        options={'headless':True}
        if os.getenv('CHROMIUM_PATH'):options['executable_path']=os.environ['CHROMIUM_PATH']
        browser=p.chromium.launch(**options);page=browser.new_page(viewport={'width':1280,'height':900});errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/');page.locator('[data-module="10"]').click()
        cases=0
        for m,n,year in ((m,n,y) for m,n in itertools.permutations(MARKETS,2) for y in (2023,2024)):
            page.select_option('#market',m);page.select_option('#peer',n);page.select_option('#esg-year',str(year))
            rows=page.locator('.esg-emp-table tbody tr');rows.first.wait_for();assert rows.count()==16
            for i in range(16):
                row=rows.nth(i);code=row.get_attribute('data-esg-market');sector=row.get_attribute('data-esg-sector')
                assert code in (m,n)
                e,c,g=[sources[k][(MARKETS[code],sector,year)][0] for k in files]
                vals=[e,c,g,None if e is None or g is None or g<=0 else e/g,None if c is None or g is None or g<=0 else c/g]
                cmp(row.locator('td').all_text_contents(),vals)
            cases+=1
        combos=0
        for i,scenario in itertools.product(range(3),([0,0,0,0,0,0,0],[30,50,30,10,50,20,2],[300,1000,0,100,100,100,20],[300,1000,100,100,0,100,0],[0,0,100,20,50,0,0],[0,0,0,0,0,100,0],[0,0,0,0,0,0,20],[0,100,50,5,100,10,0])):
            page.select_option('#esg-profile',str(i))
            for key,v in zip(('energy','carbon','pass','capex','finance','haircut','rate'),scenario):page.fill('#esg-'+key,str(v))
            base,stress=model(P[i],[0]*7),model(P[i],scenario)
            for k in KEYS:
                row=page.locator(f'[data-esg-key="{k}"]')
                cmp(row.locator('td').all_text_contents(),[base[k],stress[k],stress[k]-base[k]])
            combos+=1
        page.fill('#esg-carbon','-1');assert page.locator('[data-esg-error]').is_visible()
        page.fill('#esg-carbon','50');page.select_option('#esg-year','2024')
        page.locator('[data-module="9"]').click();page.locator('[data-module="10"]').click()
        assert page.input_value('#esg-carbon')=='50' and page.input_value('#esg-year')=='2024'
        page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        browser.close()
    server.shutdown()
    print(f'ESG QA: 192 source slots, 64 country-sector-year rows, {cases} market/year combinations, {combos} scenarios, 390px layout and persistent controls passed.')
    for i,p in enumerate(P):
        b=model(p,[0]*7);s=model(p,[30,50,30,10,50,20,2])
        print(i,'margin',b['margin'],s['margin'],'cash coverage',b['cashCoverage'],s['cashCoverage'],'PD',b['pd'],s['pd'],'LGD',b['lgd'],s['lgd'])
if __name__=='__main__':main()
