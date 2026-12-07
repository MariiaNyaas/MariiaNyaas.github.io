"""Independent case-based and truth-table QA, not a regulatory compliance opinion."""
import itertools
import os
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent.parent
FLAGS=['defaultFlag','stage3','npe','forbearance','watch','probationFlag']
# Expected cases separately mapped from Arts 47a/47b/178 and EBA GL 52-54, 59.
CASES={
 'current': ['no','no','no','no','no','no'],
 'warning': ['no','no','no','no','yes','no'],
 'utp': ['yes','yes','yes','no','yes','no'],
 'material': ['yes','unknown','yes','no','yes','no'],
 'immaterial': ['unknown','unknown','unknown','no','yes','no'],
 'modification': ['unknown','unknown','unknown','yes','yes','no'],
 'probation': ['yes','no','yes','yes','yes','yes'],
 'pull': ['unknown','no','yes','no','yes','no'],
 'unknown': ['unknown']*6,
}
CURES={'ordinaryDefault':3,'restructuring':12,'nonforborne':0,'forborneNpe':12,'probation':24,'accounting':0}

def independent(s):
    # Use sets of possible binary assessments; missing inputs are not silently false.
    def vals(v): return [False,True] if v=='unknown' else [v=='yes']
    def tr(v): return 'unknown' if len(v)>1 else ('yes' if True in v else 'no')
    states={k:vals(v) for k,v in s.items() if k!='dpd'}
    keys=list(states)
    outputs=[set() for _ in FLAGS]
    for combination in itertools.product(*(states[k] for k in keys)):
        x=dict(zip(keys,combination))
        p=x['probation'] and (x['newFb'] or s['dpd']>30)
        independent_npe=x['impair'] or x['pull'] or p
        concession=x['forborne'] or x['probation']
        direct=x['material'] or x['utp']
        npe=direct or independent_npe
        # In non-forborne NPE cases, ascertain other evidence of UTP.
        # A positive direct trigger or forborne NPE resolves default.
        d=[True] if direct or (concession and independent_npe) else ([False,True] if independent_npe else [False])
        for default in d:
            w=x['signal'] or s['dpd']>30 or concession or default or x['impair'] or npe
            for o,v in zip(outputs,[default,x['impair'],npe,concession,w,p]):o.add(v)
    return [tr(o) for o in outputs]

def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        kwargs={'headless':True}
        if os.getenv('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
        browser=p.chromium.launch(**kwargs)
        page=browser.new_page(viewport={'width':1280,'height':900}); err=[]
        page.on('pageerror',lambda e:err.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.locator('[data-module="7"]').click()
        page.locator('.classification-lab').wait_for()
        def read():return [page.locator(f'[data-classification-flag="{k}"]').get_attribute('data-value') for k in FLAGS]
        for case,exp in CASES.items():
            page.select_option('#classification-example',case)
            assert read()==exp,(case,read(),exp)
        # Exhaustive truth table in browser JS, independent Python scenario expansion.
        keys=['material','utp','impair','forborne','pull','probation','newFb','signal']
        scenarios=[]
        for dpd in (0,30,31,90,91):
            for combo in itertools.product(('no','yes','unknown'),repeat=8):
                s=dict(zip(keys,combo),dpd=dpd)
                if (s['material']=='yes' and dpd<=90) or (s['probation']=='yes' and s['forborne']=='no') or (s['newFb']=='yes' and (s['probation']=='no' or s['forborne']=='no')):continue
                scenarios.append(s)
        actual=page.evaluate('(cases)=>cases.map(s=>{const r=classEvaluate(s);return [r.defaultFlag,r.stage3,r.npe,r.forbearance,r.watch,r.probationFlag]})',scenarios)
        for s,r in zip(scenarios,actual):
            exp=independent(s)
            # Strong Kleene logic is conservative where inputs relate; a pending flag may be more conservative than exact possible-world result.
            for a,e in zip(r,exp):
                assert a==e or (a=='unknown' and e!='unknown'),(s,r,exp)
        page.select_option('#classification-example','material')
        page.fill('#classification-dpd','90')
        assert page.locator('[data-classification-error]').is_visible()
        page.fill('#classification-dpd','91')
        assert read()[0]=='yes'
        page.fill('#classification-dpd','')
        assert page.locator('[data-classification-error]').is_visible()
        page.select_option('#classification-example','current')
        page.select_option('#classification-probation','yes')
        assert page.locator('[data-classification-error]').is_visible()
        page.select_option('#classification-forborne','yes')
        page.fill('#classification-dpd','30')
        assert read()[2]=='no'
        page.fill('#classification-dpd','31')
        assert read()[0]==read()[2]=='yes'
        count=0
        for path,m in CURES.items():
            page.select_option('#classification-cure',path)
            for elapsed in sorted(set([0,max(0,m-1),m,m+1])):
                page.fill('#classification-months',str(elapsed))
                for evidence in ('yes','no','unknown'):
                    page.select_option('#classification-evidence',evidence)
                    exp='hold' if elapsed<m or evidence=='no' else 'review' if evidence=='unknown' else 'eligible'
                    assert page.locator('[data-cure-value]').get_attribute('data-cure-value')==exp
                    count+=1
        page.fill('#classification-months','-1')
        assert page.locator('[data-cure-value="invalid"]').is_visible()
        page.fill('#classification-months','24')
        page.select_option('#classification-evidence','yes')
        page.locator('[data-module="6"]').click()
        assert not page.locator('.classification-lab').count()
        page.locator('[data-module="7"]').click()
        assert page.input_value('#classification-dpd')=='31'
        assert page.input_value('#classification-months')=='24'
        page.select_option('#market','NOR')
        assert page.input_value('#classification-dpd')=='31'
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not err,err
        browser.close()
    server.shutdown()
    print(f'Classification QA: {len(CASES)} named cases, {len(scenarios)} valid truth-table combinations, {count} cure screens, invalid and boundary inputs, persistence and 390px viewport passed.')

if __name__=='__main__':main()
