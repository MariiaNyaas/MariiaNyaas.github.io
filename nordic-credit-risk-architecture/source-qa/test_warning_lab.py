"""Independent source coordinate/NumPy validation for annual early-warning analytics."""
import csv,itertools,json,os,statistics
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
import numpy as np
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent;QA=ROOT/'source-qa'
DATA=json.loads((ROOT/'warning-data.json').read_text())
WDI=json.loads((ROOT/'observations.json').read_text())
CODES={'DNK':'DK','FIN':'FI','NOR':'NO','SWE':'SE'}
NPL='FB.AST.NPER.ZS'
FEATURES=['unemp','gdp','cons','rate','credit','dsr','hpi','bankruptcy']
source={k:{c:dict(v) for c,v in d['countries'].items()} for k,d in WDI['series'].items()}
def rawcell(d,coords):
    i=0
    for k,n in zip(d['id'],d['size']):
        if coords[k] not in d['dimension'][k]['category']['index']:return None,None
        i=i*n+d['dimension'][k]['category']['index'][coords[k]]
    return d['value'].get(str(i)),d.get('status',{}).get(str(i))
hpi=json.loads((QA/'eurostat-hpi-2008-25.raw.json').read_text())
bank=json.loads((QA/'eurostat-bankruptcy-2015-25.raw.json').read_text())
assert hpi['dimension']['unit']['category']['label']['RCH_A_AVG']=='Annual average rate of change'
assert bank['dimension']['unit']['category']['label']['I21']=='Index, 2021=100'
unit=json.loads((QA/'bis-dsr-unit-367.json').read_text());assert unit['code']=='367' and unit['label']=='Per cent'
dsr={(r['BORROWERS_CTY'],r['TIME_PERIOD']):r for r in csv.DictReader((QA/'bis-dsr-households-2008-25.csv').open())}
assert len(dsr)==288 and all(r['UNIT_MEASURE']=='367' and r['UNIT_MULT']=='0' and r['OBS_STATUS']=='A' and r['OBS_CONF']=='F' for r in dsr.values())
ext={}
for c,g in CODES.items():
    for y in range(2008,2026):
        h,hf=rawcell(hpi,dict(freq='A',purchase='TOTAL',unit='RCH_A_AVG',geo=g,time=str(y)))
        quarters=[rawcell(bank,dict(freq='Q',indic_bt='BKRT',nace_r2='B-S_X_O_S94',s_adj='NSA',unit='I21',geo=g,time=f'{y}-Q{i}')) for i in range(1,5)]
        values=[x for x,f in quarters if x is not None]
        d=[float(dsr[g,f'{y}-Q{i}']['OBS_VALUE']) for i in range(1,5)]
        ext[c,y]={'market':c,'year':y,'hpi':h,'hpi_flag':hf,'bankruptcy_index':statistics.mean(values) if len(values)==4 else None,'bankruptcy_quarters':len(values),'bankruptcy_flags':sorted({f for x,f in quarters if f}),'dsr':statistics.mean(d),'dsr_quarters':4}
for r in DATA['rows']:
    for k,v in ext[r['market'],r['year']].items():assert r[k]==v,(r,k,v)
assert len(DATA['rows'])==72
assert sum(x['hpi'] is not None for x in ext.values())==72 and sum(x['bankruptcy_index'] is not None for x in ext.values())==33
def v(k,c,y):return source[k][c].get(y)
def delta(a,b):return a-b if a is not None and b is not None else None
def ch(k,c,y):return delta(v(k,c,y),v(k,c,y-1))
def bkg(c,y):
    a,b=(ext.get((c,i),{}) for i in (y,y-1))
    i,j=a.get('bankruptcy_index'),b.get('bankruptcy_index')
    if i is None or j is None or j<=0 or a.get('bankruptcy_flags') or b.get('bankruptcy_flags'):return None
    return 100*(i/j-1)
def x(k,c,y):
    e=ext.get((c,y),{});p=ext.get((c,y-1),{})
    if k=='unemp':return ch('SL.UEM.TOTL.ZS',c,y)
    if k=='gdp':return delta(0,v('NY.GDP.MKTP.KD.ZG',c,y))
    if k=='cons':return delta(0,v('NE.CON.PRVT.KD.ZG',c,y))
    if k=='rate':return ch('FR.INR.LEND',c,y)
    if k=='credit':return delta(ch('FS.AST.PRVT.GD.ZS',c,y),ch('FS.AST.PRVT.GD.ZS',c,y-1))
    if k=='dsr':return delta(e.get('dsr'),p.get('dsr'))
    if k=='hpi':return delta(0,e.get('hpi')) if not e.get('hpi_flag') else None
    if k=='bankruptcy':return delta(bkg(c,y),bkg(c,y-1))
def z(k,c,y,l):
    a=[x(k,c,t) for t in range(y-l,y) if x(k,c,t) is not None];b=x(k,c,y)
    if b is None or len(a)<5:return None
    s=np.std(a,ddof=1)
    return float((b-np.mean(a))/s) if s>0 else None
def corr(pairs):
    if len(pairs)<4:return None
    a,b=map(list,zip(*pairs))
    if np.std(a)==0 or np.std(b)==0:return None
    return float(np.corrcoef(a,b)[0,1])
def yn(v):return None if v is None else 'Yes' if v else 'No'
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
        page.goto(f'http://127.0.0.1:{server.server_port}/');page.locator('[data-module="3"]').click();page.locator('#ew-window').wait_for()
        conf=nrows=nlead=nsource=0
        weights=[[1,1,1,0,0,1,1,0],[1,0,0,0,0,0,0,0],[1,2,0,1,0,0,0,0],[0,0,0,0,1,1,0,0],[0,0,0,0,0,0,0,1],[0,1,1,0,0,3,2,0]]
        for i,(a,b) in enumerate(itertools.permutations(CODES,2)):
            page.select_option('#market',a);page.select_option('#peer',b);page.locator('#ew-window').wait_for()
            for j in range(3):
                L=[5,8,10,12][(i+j)%4];H=j+1;th=[0,0.75,1.5][i%3];T=[0,0.5,1][j];k=FEATURES[(i+j)%8];ws=weights[(i+j)%6]
                start=[2008,2014,2018][(i+j)%3];end=[2025,2022,2024][(i+j)%3]
                page.select_option('#start',str(start));page.select_option('#end',str(end));page.locator('#ew-window').wait_for()
                page.select_option('#ew-window',str(L));page.select_option('#ew-horizon',str(H));page.select_option('#ew-signal',k);page.fill('#ew-threshold',str(th));page.fill('#ew-target',str(T))
                for key,w in zip(FEATURES,ws):page.fill('#ew-w-'+key,str(w))
                dom=page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('[data-ew-history],[data-ew-features],[data-ew-source],[data-ew-summary],[data-ew-lead]')].map(e=>[e.attributes[0].name+':'+e.attributes[0].value,[...e.querySelectorAll('td')].map(x=>x.textContent)]))""")
                for c in (a,b):
                    sr=[];years=list(range(start,end+1))
                    for y in years:
                        inputs=[x(f,c,y) for f in FEATURES];zs=[z(f,c,y,L) for f in FEATURES];active=[(w,q) for w,q in zip(ws,zs) if w]
                        score=None if any(q is None for w,q in active) else float(np.average([q for w,q in active],weights=[w for w,q in active]))
                        t=delta(v(NPL,c,y+H),v(NPL,c,y));alarm=None if score is None else score>th;target=None if t is None else t>T
                        pairs=[(x(k,c,p),ch(NPL,c,p+H)) for p in range(y-L,y-H) if x(k,c,p) is not None and ch(NPL,c,p+H) is not None]
                        cmp(dom[f'data-ew-history:{c}:{y}'],[score,yn(alarm),t,yn(target),len(pairs),corr(pairs)])
                        cmp(dom[f'data-ew-features:{c}:{y}'],[*inputs,*zs])
                        e=ext[c,y]
                        cmp(dom[f'data-ew-source:{c}:{y}'],[e['hpi'],e['hpi_flag'],e['dsr'],4,e['bankruptcy_index'],e['bankruptcy_quarters'],', '.join(e['bankruptcy_flags']) or None,bkg(c,y)])
                        sr.append((score,alarm,target));nrows+=1;nsource+=1
                    common=[p for p in years if x(k,c,p) is not None and all(ch(NPL,c,p+h) is not None for h in range(4))]
                    for h in range(4):
                        cmp(dom[f'data-ew-lead:{c}:{h}'],[len(common),corr([(x(k,c,p),ch(NPL,c,p+h)) for p in common])]);nlead+=1
                    obs=[r for r in sr if r[0] is not None];matched=[r for r in obs if r[2] is not None]
                    tp=sum(a and t for _,a,t in matched);fp=sum(a and not t for _,a,t in matched);fn=sum(not a and t for _,a,t in matched);tn=sum(not a and not t for _,a,t in matched)
                    pos=tp+fn;neg=fp+tn
                    cmp(dom[f'data-ew-summary:{c}'],[len(obs),sum(r[1] for r in obs),len(matched),tp,fp,fn,tn,100*fp/neg if neg else None,100*fn/pos if pos else None,0,0,pos,neg,0 if neg else None,100 if pos else None])
                conf+=1
        page.locator('#ew-reset').click();page.fill('#ew-threshold','6');assert page.locator('[data-ew-error]').is_visible()
        page.fill('#ew-threshold','1');page.select_option('#ew-horizon','2')
        page.locator('[data-module="0"]').click();page.locator('[data-module="3"]').click();page.locator('#ew-horizon').wait_for()
        assert page.locator('#ew-horizon').input_value()=='2' and page.locator('#ew-threshold').input_value()=='1'
        for f in FEATURES:page.fill('#ew-w-'+f,'0')
        assert page.locator('[data-ew-error]').is_visible()
        page.locator('#ew-reset').click();page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors,errors
        browser.close()
    server.shutdown()
    print(f'Early warning QA: 72 reconstructed source rows, {conf} configurations, {nrows} historical scores and feature vectors, {nsource} displayed source rows, {nlead} lead-lag comparisons, {conf*2} confusion matrices; invalid states, reset/persistence and 390px layout passed.')
if __name__=='__main__':main()
