"""Independent Decimal validation of the illustrative underwriting engine."""
import itertools
import os
from decimal import Decimal as D, localcontext
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PROFILE = dict(gross=60000,net=3500,expenses=1700,existing=30000,existingPayment=350,
               loan=160000,collateral=200000,secured=0,years=25,rate=5)
POLICY = dict(maxDTI=4.5,maxLTV=85,maxDSTI=40,minBuffer=250,rateShock=3,incomeShock=10)


def decimal_dict(values):
    return {k:D(str(v)) for k,v in values.items()}


def payment(loan, years, annual_rate):
    with localcontext() as context:
        context.prec = 50
        periods = int(years * 12)
        rate = annual_rate / 1200
        factor = (1 + rate) ** periods
        return loan / periods if not rate else loan * rate * factor / (factor - 1)


def calculate(profile, policy, product, stressed):
    rate = profile['rate'] + (policy['rateShock'] if stressed else 0)
    income_factor = 1 - (policy['incomeShock']/100 if stressed else 0)
    installment = payment(profile['loan'], profile['years'], rate)
    paid = profile['existingPayment'] + installment
    return dict(dti=(profile['loan']+profile['existing'])/(income_factor*profile['gross']),
                ltv=100*(profile['loan']+profile['secured'])/profile['collateral']
                    if product=='mortgage' else None,
                dsti=100*paid/(income_factor*profile['net']), installment=installment,
                payment=paid, buffer=income_factor*profile['net']-profile['expenses']-paid)


def acceptance(profile,policy,product):
    base = calculate(profile,policy,product,False)
    stress = calculate(profile,policy,product,True)
    eps = D('1e-9')
    checks = dict(dti=base['dti'] <= policy['maxDTI']+eps,
                  ltv=base['ltv'] is None or base['ltv'] <= policy['maxLTV']+eps,
                  dsti=stress['dsti'] <= policy['maxDSTI']+eps,
                  buffer=stress['buffer']+eps >= policy['minBuffer'])
    return base,stress,checks


def synthetic_grid(product):
    mortgage = product == 'mortgage'
    axes = ([40000,60000,80000,100000],['0.2','1','2'],['.35','.50','.65'],
            ['1.5','2.5','3.5'] if mortgage else ['.20','.45','.70'],
            ['.65','.80','.95'] if mortgage else ['1'])
    for income,debt,expenses,loan,ltv in itertools.product(*axes):
        gross = D(income)
        net = gross*D('.7')/12
        existing = gross*D(debt)
        new = gross*D(loan)
        yield dict(gross=gross,net=net,expenses=net*D(expenses),existing=existing,
                   existingPayment=payment(existing,D(10),D(8)),loan=new,secured=D(0),
                   collateral=new/D(ltv),years=D(25 if mortgage else 5),rate=D(5 if mortgage else 10))


def portfolio(product,policy):
    profiles = list(synthetic_grid(product))
    strict = dict(policy,maxDTI=max(D(0),policy['maxDTI']-D('.5')),
                  maxLTV=max(D(0),policy['maxLTV']-5),maxDSTI=max(D(0),policy['maxDSTI']-5),
                  minBuffer=policy['minBuffer']+100)
    loose = dict(policy,maxDTI=policy['maxDTI']+D('.5'),
                 maxLTV=min(D(100),policy['maxLTV']+5),maxDSTI=min(D(100),policy['maxDSTI']+5),
                 minBuffer=max(D(0),policy['minBuffer']-100))
    future = dict(policy,rateShock=policy['rateShock']+2,incomeShock=policy['incomeShock']+10)
    for name,rules in [('Tighter',strict),('Selected',policy),('Looser',loose)]:
        accepted = [profile for profile in profiles if all(acceptance(profile,rules,product)[2].values())]
        vulnerable = [profile for profile in accepted if calculate(profile,future,product,True)['buffer']<0]
        yield name,len(profiles),len(accepted),len(vulnerable)


def assert_number(actual,expected):
    if expected is None:
        assert actual=='—',actual
    else:
        assert abs(D(actual)-expected)<=D('.00500001'),(actual,expected)


def set_values(page,product,profile,policy):
    page.evaluate("""({product,values})=>{
        document.getElementById('uw-product').value=product;
        for(const [key,value] of Object.entries(values))document.getElementById('uw-'+key).value=value;
        document.getElementById('uw-product').dispatchEvent(new Event('input',{bubbles:true}));
    }""",{'product':product,'values':{**profile,**policy}})


def main():
    scenarios = [
        ('mortgage', {}, {}),
        ('mortgage', {'rate':0}, {'rateShock':0,'incomeShock':0}),
        ('mortgage', {'secured':30000}, {'maxLTV':95,'maxDSTI':70,'minBuffer':0}),
        ('mortgage', {'loan':240000,'collateral':300000,'existing':30000}, {'maxDTI':4.5,'maxLTV':80}),
        ('mortgage', {}, {'maxDTI':0,'maxLTV':0,'maxDSTI':0,'minBuffer':100000}),
        ('unsecured', {'loan':25000,'years':5,'rate':10}, {}),
        ('unsecured', {'loan':10000,'years':1,'rate':0}, {'incomeShock':80,'rateShock':20}),
        ('unsecured', {'existing':0,'existingPayment':0,'loan':24000,'years':5}, {'maxDTI':10,'maxDSTI':100,'minBuffer':0,'incomeShock':0,'rateShock':0}),
    ]
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=ROOT))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1280,'height':900})
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.locator('[data-module="4"]').click()
            assert page.locator('#uw-results').is_visible()
            for product,profile_changes,policy_changes in scenarios:
                profile={**PROFILE,**profile_changes}
                rule={**POLICY,**policy_changes}
                set_values(page,product,profile,rule)
                assert page.locator('#uw-results').is_visible()
                base,stress,checks=acceptance(decimal_dict(profile),decimal_dict(rule),product)
                for key in ('dti','ltv','dsti','instalment','payment','buffer'):
                    calc_key='installment' if key=='instalment' else key
                    cells=page.locator(f'#uw-metrics tr[data-metric="{key}"] td').all_text_contents()
                    assert_number(cells[0],base[calc_key])
                    assert_number(cells[1],stress[calc_key])
                    if key=='ltv' and product=='unsecured':
                        assert cells[2]=='Not applicable'
                    elif key in checks:
                        assert cells[2]==('Pass' if checks[key] else 'Outside limit')
                assert page.locator('#uw-decision').inner_text().startswith(
                    'Passes all' if all(checks.values()) else 'Outside')
                counts=[]
                for name,total,accepted,vulnerable in portfolio(product,decimal_dict(rule)):
                    cells=page.locator(f'#uw-tradeoff tr[data-metric="{name}"] td').all_text_contents()
                    assert cells[0]==f'{accepted}/{total}'
                    assert_number(cells[1],D(100)*accepted/total)
                    assert cells[2]==f'{vulnerable}/{accepted}'
                    assert_number(cells[3],D(100)*vulnerable/accepted if accepted else None)
                    counts.append(accepted)
                assert counts==sorted(counts)
            set_values(page,'mortgage',{**PROFILE,'gross':0},POLICY)
            assert page.locator('#uw-results').is_hidden()
            set_values(page,'mortgage',{**PROFILE,'secured':40000},POLICY)
            assert page.locator('#uw-results').is_hidden()
            set_values(page,'mortgage',{**PROFILE,'net':6000},POLICY)
            assert page.locator('#uw-results').is_hidden()
            set_values(page,'unsecured',{**PROFILE,'loan':10000,'years':5},POLICY)
            assert page.locator('#uw-collateral').is_disabled()
            page.locator('[data-module="0"]').click()
            assert not page.locator('.uw-lab').count()
            page.locator('[data-module="4"]').click()
            assert page.locator('#uw-product').input_value()=='unsecured'
            assert page.locator('#uw-loan').input_value()=='10000'
            page.locator('#market').select_option('NOR')
            assert page.locator('#uw-loan').input_value()=='10000'
            page.set_viewport_size({'width':390,'height':844})
            assert page.locator('body').evaluate('e=>e.scrollWidth<=window.innerWidth')
            assert not errors,errors
            print('Underwriting QA: eight profile/policy scenarios, 24 synthetic portfolios, '
                  'independent Decimal calculations, boundary/invalid inputs, persistent controls, mobile viewport passed')
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__=='__main__':
    main()
