"""Independent expectations for reference filters, RACI, jurisdiction and workflow."""
import itertools, os
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent.parent
# Reviewed source mapping, separate from JS definitions.
EXPECTED={
 'G01':('law','Framework'),'G02':('law','Appetite'),'G03':('guidance','Framework'),
 'G04':('law','Origination'),'G05':('guidance','Origination'),'G06':('guidance','Monitoring'),
 'G07':('law','Classification'),'G08':('accounting','Classification'),'G09':('guidance','Models'),
 'G10':('law','Models'),'G11':('law','Models'),'G12':('guidance','Models'),'G13':('law','Capital'),
 'G14':('practice','Monitoring'),'G15':('practice','Remediation'),'G16':('practice','Framework')}
MARKETS={'DNK':('Denmark','full CRD VI'),'FIN':('Finland','partial CRD VI'),
         'NOR':('Norway','01 Apr 2025'),'SWE':('Sweden','full CRD VI')}
ROUTES={'limit':'Portfolio / Risk Committee','model':'Model Risk Committee',
        'impairment':'Impairment Committee','regulatory':'Regulatory Change / Risk Committee'}
def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        opt={'headless':True}
        if os.getenv('CHROMIUM_PATH'):opt['executable_path']=os.environ['CHROMIUM_PATH']
        browser=p.chromium.launch(**opt)
        page=browser.new_page(viewport={'width':1280,'height':900});errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.locator('[data-module="11"]').click()
        gov=page.locator('.governance-lab')
        assert gov.is_visible()
        # 12 ordered market pairs with correct provision notes.
        for a,b in itertools.permutations(MARKETS,2):
            page.select_option('#market',a);page.select_option('#peer',b)
            jurisdictions=gov.locator('table').first.locator('tbody tr')
            assert jurisdictions.count()==2
            for row,k in zip(jurisdictions.all(),(a,b)):
                name,fragment=MARKETS[k]
                assert row.locator('th').inner_text()==name
                assert fragment in row.inner_text()
        # Exact matrix row identifiers and mandatory columns; no invented law for internal proposals.
        count=0
        stages=['all',*sorted({v[1] for v in EXPECTED.values()})]
        for kind,stage in itertools.product(['all','law','guidance','accounting','practice'],stages):
            page.select_option('#gov-kind',kind);page.select_option('#gov-stage',stage)
            expected=[k for k,(a,b) in EXPECTED.items() if (kind=='all' or a==kind) and (stage=='all' or b==stage)]
            rows=page.locator('#gov-matrix tbody tr')
            assert rows.locator('th').all_inner_texts()==expected
            assert page.locator('#gov-count').inner_text().startswith(f'{len(expected)} of 16')
            for row,k in zip(rows.all(),expected):
                assert row.locator('td').count()==10
                assert all(x.strip() for x in row.locator('td').all_inner_texts())
                if EXPECTED[k][0]=='practice':
                    assert row.locator('a').count()==0
                else:
                    assert row.locator('a').count()==1
                    assert row.locator('a').get_attribute('href').startswith('https://')
            count+=1
        page.locator('#gov-reset').click()
        raci=gov.locator('table').filter(has=page.locator('caption',has_text='One accountable role per activity'))
        assert raci.locator('tbody tr').count()==8
        for row in raci.locator('tbody tr').all():
            cells=row.locator('td').all_inner_texts()
            assert len(cells)==6 and sum('A' in c for c in cells)==1 and any('R' in c for c in cells)
            assert all(c in ('A','R','C','I','A/R') for c in cells)
            if row.locator('th').inner_text()=='Independent model validation':assert cells[1]=='C' and cells[4]=='R'
            if row.locator('th').inner_text()!='Audit plan and independent assurance':assert cells[5]=='I'
        # Independent table of disposition as tuple by verified, severity, challenge, action.
        decisions={}
        for v,z,c,a in itertools.product(['no','yes'],['material','critical'],['pending','accepted'],['open','submitted','retested']):
            if z=='critical':
                label='Precautionary critical escalation' if v=='no' else 'Escalate immediately'
            elif v=='no':label='Verify evidence'
            elif c=='pending':label='Independent challenge unresolved'
            elif a!='retested':label='Remediation required'
            else:label='Eligible for closure review'
            decisions[(v,z,c,a)]=label
        tested=eligible=0
        for scenario in ROUTES:
            page.select_option('#gov-scenario',scenario)
            for (v,z,c,a),label in decisions.items():
                for key,val in [('verified',v),('severity',z),('challenge',c),('action',a)]:
                    page.select_option('#gov-'+key,val)
                result=page.locator('#gov-decision tbody tr')
                assert result.locator('th').inner_text()==label
                parts=result.locator('td').all_inner_texts()
                assert len(parts)==3 and all(parts)
                if label!='Verify evidence':assert ROUTES[scenario] in parts[0]
                if label=='Eligible for closure review':
                    assert 'Not automatic closure' in parts[2];eligible+=1
                else:assert 'closure' in parts[2].lower()
                tested+=1
        page.select_option('#gov-kind','guidance');page.select_option('#gov-stage','Models')
        page.select_option('#gov-scenario','impairment')
        page.locator('[data-module="0"]').click();page.locator('[data-module="11"]').click()
        assert page.locator('#gov-kind').input_value()=='guidance'
        assert page.locator('#gov-stage').input_value()=='Models'
        assert page.locator('#gov-scenario').input_value()=='impairment'
        page.locator('#gov-reset').click()
        assert page.locator('#gov-matrix tbody tr').count()==16
        assert page.locator('#gov-decision tbody th').inner_text()=='Verify evidence'
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors,errors
        browser.close()
    server.shutdown()
    print(f'PASS: 12 jurisdiction pairs, {count} traceability filters, 16 mapped entries, 8 RACI rows, {tested} workflow combinations ({eligible} eligible for review only), persistence/reset/mobile; no page exceptions.')
if __name__=='__main__':main()
