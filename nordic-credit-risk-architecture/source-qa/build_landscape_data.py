"""Annual Q4/end-December BIS credit and DSR, linked to existing annual HPI and WDI data."""
import csv,json
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent;QA=ROOT/'source-qa'
codes={'DNK':'DK','FIN':'FI','NOR':'NO','SWE':'SE'}
currency={'DK':'DKK','FI':'EUR','NO':'NOK','SE':'SEK'}
def read(name):
    return list(csv.DictReader((QA/name).open()))
credit={}
for r in read('bis-landscape-credit.csv'):
    assert (r['FREQ'],r['TC_LENDERS'],r['VALUATION'],r['TC_ADJUST'],r['OBS_STATUS'],r['OBS_CONF'],r['OBS_PRE_BREAK'])==('Q','A','M','A','A','F','')
    assert (r['UNIT_MEASURE'],r['UNIT_MULT'])== (('367','0') if r['UNIT_TYPE']=='770' else (currency[r['BORROWERS_CTY']],'9'))
    k=(r['BORROWERS_CTY'],r['TC_BORROWERS'],r['UNIT_TYPE'],r['TIME_PERIOD']);assert k not in credit;credit[k]=float(r['OBS_VALUE'])
rates={}
for r in read('bis-landscape-rates.csv'):
    assert (r['FREQ'],r['UNIT_MEASURE'],r['UNIT_MULT'],r['OBS_STATUS'],r['OBS_CONF'],r['OBS_PRE_BREAK'])==('M','368','0','A','F','')
    k=(r['REF_AREA'],r['TIME_PERIOD']);assert k not in rates;rates[k]=float(r['OBS_VALUE'])
dsr={}
for f in ['bis-dsr-households-2008-25.csv','bis-landscape-dsr-nfc.csv']:
    for r in read(f):
        assert (r['FREQ'],r['UNIT_MEASURE'],r['UNIT_MULT'],r['OBS_STATUS'],r['OBS_CONF'],r['OBS_PRE_BREAK'])==('Q','367','0','A','F','')
        k=(r['BORROWERS_CTY'],r['DSR_BORROWERS'],r['TIME_PERIOD']);assert k not in dsr;dsr[k]=float(r['OBS_VALUE'])
rows=[]
for code,c in codes.items():
    for y in range(2008,2026):
        q=f'{y}-Q4';prev=f'{y-1}-Q4'
        row={'market':code,'year':y,'policyRate':rates.get(('XM' if c=='FI' else c,f'{y}-12'))}
        for sector,k in [('hh','H'),('nfc','N')]:
            x=credit.get((c,k,'XDC',q));p=credit.get((c,k,'XDC',prev))
            row[sector+'CreditGDP']=credit.get((c,k,'770',q))
            row[sector+'CreditGrowth']=None if x is None or p is None or p<=0 else 100*(x/p-1)
            row[sector+'DSR']=dsr.get((c,k,q))
        rows.append(row)
meta=json.loads((QA/'bis-landscape-source-metadata.json').read_text())
out={'retrieved':'2026-12-14','sources':{k:meta[k]['url'] for k in ['credit','rates','dsr-nfc']},'householdDSR':'https://data.bis.org/topics/DSR/data','rows':rows}
(ROOT/'landscape-data.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
print('annual rows',len(rows),'coverage', {k:sum(r[k] is not None for r in rows) for k in rows[0] if k not in ('market','year')})
