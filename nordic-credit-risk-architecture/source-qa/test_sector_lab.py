"""Independent SBS JSON-stat decoding and Decimal scenario cell validation."""
import itertools,json,os
from decimal import Decimal as D
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
RAW=json.loads((ROOT/'source-qa/eurostat-sbs-2024.raw.json').read_text())
DATA=json.loads((ROOT/'sector-sbs-2024.json').read_text())
# Independent coordinate enumeration (rather than offset recurrence).
axes=[sorted(RAW['dimension'][k]['category']['index'],key=RAW['dimension'][k]['category']['index'].get) for k in RAW['id']]
coordinates={key:(RAW['value'].get(str(i)),RAW['status'].get(str(i))) for i,key in enumerate(itertools.product(*axes))}
MARKETS={'DNK':'DK','FIN':'FI','NOR':'NO','SWE':'SE'}
IND=['ENT_NR','EMP_NR','NETTUR_MEUR','GOS_MEUR','GOR_PC']
SIZES=['0-9','10-19','20-49','50-249']
def source(m,s,i,z='TOTAL'):return coordinates[('A',i,s,z,MARKETS[m],'2024')]
def empir(m,s):
    vals=[source(m,s,i)[0] for i in IND]
    small=[source(m,s,'EMP_NR',z)[0] for z in SIZES]
    share=None if any(x is None for x in small) or not vals[1] else 100*sum(small)/vals[1]
    return [*vals,share]
def cmp(cells,expected):
    assert len(cells)==len(expected),(cells,expected)
    for x,y in zip(cells,expected):
        if y is None:assert x.startswith('—'),(x,y)
        else: assert abs(float(x.strip('%'))-float(y))<=.005000001,(x,y)
# Independent decimal assumptions from disclosed scenario table.
PARAMS=[
 ('1.8','5','.05','.24','.40','.30','.13','.50'),
 ('1.1','6','.06','.62','.18','.65','.16','.70'),
 ('.65','6','.08','.64','.22','1.3','.20','.70'),
 ('1','5','.06','.65','.19','.40','.55','.60'),
 ('.70','5','.10','.58','.21','.45','.22','.60'),
 ('.45','5','.12','.45','.35','.60','.08','.50')]
def model(par,h,r,e,size):
    debt_rate,base_rate,pay,var,fixed,elastic,energy,repricing=map(D,par)
    smaller=size=='sme'; factor=D('1.15') if smaller else D(1)
    h,r,e=map(lambda x:D(str(x)),(h,r,e))
    sales=D(100)-h*elastic*factor
    variable_cost=var*sales+var*sales*energy*e/D(100)
    fixed_cost=D(100)*fixed+(D(2) if smaller else D(0))
    ebitda=sales-variable_cost-fixed_cost
    debt=debt_rate*D(100)*factor
    interest=(base_rate+(D(1) if smaller else D(0))+r*repricing)*debt/D(100)
    coverage=ebitda/(interest+debt*pay)
    return [sales,ebitda/sales*100,debt/ebitda if ebitda>0 else None,ebitda/interest,coverage]

def main():
    assert len(coordinates)==800 and len(RAW['value'])==693 and len(RAW['status'])==11
    assert len(DATA['rows'])==32
    labels=RAW['dimension']['indic_sbs']['category']['label']
    assert all(x in labels[k].lower() for k,x in [('ENT_NR','number'),('EMP_NR','number'),('NETTUR_MEUR','million euro'),('GOS_MEUR','million euro'),('GOR_PC','percentage')])
    for row in DATA['rows']:
        m,s=row['market'],row['sector']
        for k in IND:
            assert tuple(row['total'][k].values())==source(m,s,k)
        for z in SIZES:
            assert tuple(row['employment_under250'][z].values())==source(m,s,'EMP_NR',z)
        t=row['total']; assert abs(100*t['GOS_MEUR']['value']/t['NETTUR_MEUR']['value']-t['GOR_PC']['value'])<.005
        if all(v['value'] is not None for v in row['employment_under250'].values()):
            assert 0<=empir(m,s)[-1]<=100
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        opts={'headless':True}
        if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
        browser=p.chromium.launch(**opts);page=browser.new_page(viewport={'width':1280,'height':900});errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/');page.locator('[data-module="8"]').click()
        pairs=0
        for m,n in itertools.permutations(MARKETS,2):
            page.select_option('#market',m);page.select_option('#peer',n)
            rows=page.locator('.sector-sbs tbody tr');rows.first.wait_for()
            assert rows.count()==16
            assert {rows.nth(i).get_attribute('data-market') for i in range(16)}=={m,n}
            for i in range(16):
                row=rows.nth(i);m1=row.get_attribute('data-market');s=row.get_attribute('data-sector')
                cmp(row.locator('td').all_text_contents(),empir(m1,s))
            pairs+=1
        cases=0; matrices=0
        for size,h,r,e,weights in itertools.product(('sme','large'),(0,10,50),(0,2,20),(0,15,100),([30,20,20,15,10,5],[1,1,1,1,1,1],[0,0,100,0,0,0])):
            page.select_option('#sector-size',size)
            for k,v in [('household',h),('rate',r),('energy',e)]:page.fill('#sector-'+k,str(v))
            for i,v in enumerate(weights):page.fill('#sector-weight-'+str(i),str(v))
            w=[D(v)/D(sum(weights)) for v in weights];hhi=10000*sum(x*x for x in w)
            base=[model(par,0,0,0,size) for par in PARAMS];stress=[model(par,h,r,e,size) for par in PARAMS]
            cmp([page.locator(s).inner_text() for s in ('[data-sector-hhi]','[data-sector-effective]','[data-sector-base-shortfall]','[data-sector-stress-shortfall]')],
                [hhi,10000/hhi,100*sum(w[i] for i,x in enumerate(base) if x[4]<1),100*sum(w[i] for i,x in enumerate(stress) if x[4]<1)])
            for i in range(6):
                b,s=base[i],stress[i]
                cmp(page.locator('.sector-stress tbody tr').nth(i).locator('td').all_text_contents(),[100*w[i],s[0],b[1],s[1],s[2],b[3],s[3],b[4],s[4]])
            cases+=1
        for size,e,i in itertools.product(('sme','large'),(0,15,100),range(6)):
            page.select_option('#sector-size',size);page.fill('#sector-energy',str(e));page.select_option('#sector-selected',str(i))
            for j,h in enumerate([0,5,10,20,30]):
                cmp(page.locator('.sector-matrix tbody tr').nth(j).locator('td').all_text_contents(),[model(PARAMS[i],h,r,e,size)[4] for r in [0,1,2,4,6]])
            matrices+=1
        for i in range(6):page.fill('#sector-weight-'+str(i),'0')
        assert page.locator('[data-sector-error]').is_visible()
        page.fill('#sector-weight-0','1')
        assert page.locator('[data-sector-hhi]').inner_text()=='10000.00'
        page.fill('#sector-rate','-1');assert page.locator('[data-sector-error]').is_visible()
        page.fill('#sector-rate','2')
        page.locator('[data-module="7"]').click();page.locator('[data-module="8"]').click()
        assert page.input_value('#sector-rate')=='2'
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        browser.close()
    server.shutdown()
    print(f'Sector QA: 800 raw cells, 32 extracted rows, {pairs} ordered market pairs, {cases} portfolio cases, {matrices} sensitivity matrices; independent decimal calculations and 390px layout passed.')
    print('Default portfolio:')
    w=[30,20,20,15,10,5]
    print('HHI',sum(v*v for v in w))
    for name,par in enumerate(PARAMS):print(name, [float(x) if x is not None else None for x in model(par,10,2,15,'sme')])
    print('base shortfall',sum(v for v,p in zip(w,PARAMS) if model(p,0,0,0,'sme')[4]<1),'stress shortfall',sum(v for v,p in zip(w,PARAMS) if model(p,10,2,15,'sme')[4]<1))

if __name__=='__main__':main()
