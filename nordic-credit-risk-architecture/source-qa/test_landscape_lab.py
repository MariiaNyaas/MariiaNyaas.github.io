"""Independent reference calculations and interactive landscape QA."""
import csv,itertools,json,os
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
import numpy as np
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent;QA=ROOT/'source-qa'
DATA=json.loads((ROOT/'landscape-data.json').read_text());WDI=json.loads((ROOT/'observations.json').read_text())
CODES={'DNK':'DK','FIN':'FI','NOR':'NO','SWE':'SE'}
METRICS=['hhCreditGDP','nfcCreditGDP','hhCreditGrowth','nfcCreditGrowth','hhDSR','nfcDSR','policyRate','hpi','unemp','growth','manufacturing','exports']
def load(f):return list(csv.DictReader((QA/f).open()))
credit=load('bis-landscape-credit.csv');policy=load('bis-landscape-rates.csv');nfc=load('bis-landscape-dsr-nfc.csv');hh=load('bis-dsr-households-2008-25.csv')
assert [len(t) for t in [credit,policy,nfc,hh]]==[1152,864,288,288]
assert all(r['OBS_CONF']=='F' and r['OBS_STATUS']=='A' and not r['OBS_PRE_BREAK'] for r in credit+policy+nfc+hh)
for r in credit:
    assert (r['UNIT_MULT'],r['UNIT_MEASURE'],r['DECIMALS'])==('0','367','1') if r['UNIT_TYPE']=='770' else (r['UNIT_MULT'],r['DECIMALS'])==('9','3')
assert all(r['UNIT_MEASURE']=='368' and r['UNIT_MULT']=='0' for r in policy)
assert all(r['UNIT_MEASURE']=='367' and r['UNIT_MULT']=='0' for r in nfc+hh)
meta=json.loads((QA/'bis-landscape-source-metadata.json').read_text());assert meta['units']['368']=='Per cent per year'
cs={(r['BORROWERS_CTY'],r['TC_BORROWERS'],r['UNIT_TYPE'],r['TIME_PERIOD']):float(r['OBS_VALUE']) for r in credit}
ps={(r['REF_AREA'],r['TIME_PERIOD']):float(r['OBS_VALUE']) for r in policy}
ds={(r['BORROWERS_CTY'],r['DSR_BORROWERS'],r['TIME_PERIOD']):float(r['OBS_VALUE']) for r in nfc+hh}
assert len(cs)==1152 and len(ps)==864 and len(ds)==576
ext={}
for c,g in CODES.items():
    for y in range(2008,2026):
        q=f'{y}-Q4';p=f'{y-1}-Q4'
        r={'market':c,'year':y,'policyRate':ps['XM' if g=='FI' else g,f'{y}-12']}
        for label,s in [('hh','H'),('nfc','N')]:
            r[label+'CreditGDP']=cs[g,s,'770',q]
            r[label+'CreditGrowth']=None if y==2008 else (cs[g,s,'XDC',q]-cs[g,s,'XDC',p])/cs[g,s,'XDC',p]*100
            r[label+'DSR']=ds[g,s,q]
        ext[c,y]=r
for r in DATA['rows']:
    for k,v in ext[r['market'],r['year']].items():
        if isinstance(v,float):assert abs(r[k]-v)<1e-10,(r,k,v)
        else:assert r[k]==v
assert len(DATA['rows'])==72 and len(ext)==72
hpi={(r['market'],r['year']):(r['hpi'],r['hpi_flag']) for r in json.loads((ROOT/'warning-data.json').read_text())['rows']}
w={k:{c:dict(v) for c,v in s['countries'].items()} for k,s in WDI['series'].items()}
mapkeys={'unemp':'SL.UEM.TOTL.ZS','growth':'NY.GDP.MKTP.KD.ZG','manufacturing':'NV.IND.MANF.ZS','exports':'NE.EXP.GNFS.ZS','npl':'FB.AST.NPER.ZS'}
def val(k,c,y):
    if k in mapkeys:return w[mapkeys[k]][c].get(y)
    if k=='hpi':
        x,f=hpi.get((c,y),(None,None));return None if f else x
    return ext.get((c,y),{}).get(k)
def delta(k,c,y):
    a,b=val(k,c,y),val(k,c,y-1);return None if a is None or b is None else a-b
def flag(k,c,y):return hpi.get((c,y),(None,None))[1] if k=='hpi' else None
def cmp(got,expected):
    assert len(got)==len(expected),(got,expected)
    for g,e in zip(got,expected):
        if e is None:assert g=='—',(g,e)
        elif isinstance(e,str):assert g==e,(g,e)
        else:assert abs(float(g)-e)<0.00005001,(g,e)
def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=ROOT));Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1280,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/');page.locator('[data-module="1"]').click();page.locator('#land-metric').wait_for()
        count=snaps=hist=diagn=0
        for i,(a,b) in enumerate(itertools.permutations(CODES,2)):
            page.select_option('#market',a);page.select_option('#peer',b)
            for j in range(3):
                years=list(range([2008,2014,2018][(i+j)%3],[2025,2022,2024][(i+j)%3]+1))
                L=[5,8,10,12][(i+j)%4];H=j;sector=['hh','nfc'][(i+j)%2];k=METRICS[(i*3+j)%12];year=years[0] if j==0 else years[-1]
                page.select_option('#start',str(years[0]));page.select_option('#end',str(years[-1]));page.select_option('#year',str(year));page.locator('#land-metric').wait_for()
                page.select_option('#land-metric',k);page.select_option('#land-window',str(L));page.select_option('#land-horizon',str(H));page.select_option('#land-sector',sector)
                dom=page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('[data-land-history],[data-land-snapshot],[data-land-diagnostic],[data-land-gap]')].map(e=>[e.attributes[0].name+':'+e.attributes[0].value,[...e.querySelectorAll('td')].map(x=>x.textContent)]))""")
                for m in METRICS:
                    exp=[]
                    for c in (a,b):
                        x=val(m,c,year);p=[val(m,c,t) for t in range(year-L,year) if val(m,c,t) is not None]
                        z=(x-np.mean(p))/np.std(p,ddof=1) if x is not None and len(p)>=5 and np.std(p,ddof=1)>0 else None
                        exp.extend([x,delta(m,c,year),len(p),z,flag(m,c,year)])
                    cmp(dom[f'data-land-snapshot:{m}'][1:],exp);snaps+=1
                for c in (a,b):
                    for t in years:
                        cmp(dom[f'data-land-history:{c}:{t}'],[val(k,c,t),delta(k,c,t),flag(k,c,t)]);hist+=1
                    for q,(x,y) in enumerate([('policyRate',sector+'DSR'),('unemp','npl'),('hpi','npl')]):
                        pairs=[]
                        for t in years:
                            u=val(x,c,t) if x=='hpi' else delta(x,c,t);v=delta(y,c,t+H)
                            if t+H in years and u is not None and v is not None:pairs.append((u,v))
                        r=None
                        if len(pairs)>=5:
                            u,v=zip(*pairs)
                            if np.std(u)>0 and np.std(v)>0:r=np.corrcoef(u,v)[0,1]
                        cmp(dom[f'data-land-diagnostic:{c}:{q}'],[len(pairs),r]);diagn+=1
                for gi,m in enumerate(['hhCreditGrowth','nfcCreditGrowth']):
                    u,v=val(m,a,year),val(m,b,year);cmp(dom[f'data-land-gap:{gi}'],[u,v,None if u is None or v is None else u-v])
                assert page.locator('#land-chart').count()==1
                count+=1
        page.select_option('#land-metric','nfcCreditGrowth');page.select_option('#land-sector','nfc')
        page.locator('[data-module="0"]').click();page.locator('[data-module="1"]').click();page.locator('#land-metric').wait_for()
        assert page.locator('#land-metric').input_value()=='nfcCreditGrowth' and page.locator('#land-sector').input_value()=='nfc'
        page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors;browser.close()
    server.shutdown()
    print(f'Landscape QA: 72 reconstructed annual rows, {count} configurations, {snaps} snapshot comparisons, {hist} market-year historical rows, {diagn} correlation diagnostics, persistence/mobile; no page errors.')
if __name__=='__main__':main()
