"""Reproducibly extract selected Eurostat SBS 2024 rows without imputation."""
import json
import itertools
from pathlib import Path
from math import prod
from urllib.parse import urlencode

ROOT=Path(__file__).resolve().parent.parent
raw=json.loads((ROOT/'source-qa/eurostat-sbs-2024.raw.json').read_text())
dims=raw['id']; sizes=raw['size']
categories={k:raw['dimension'][k]['category']['index'] for k in dims}
assert raw['source']=='ESTAT' and raw['extension']['id']=='SBS_SC_OVW'
assert set(categories['geo'])=={'DK','FI','NO','SE'} and set(categories['time'])=={'2024'}
assert set(categories['nace_r2'])=={'C','C17','C23','C24','F','G','I','L'}
assert set(categories['size_emp'])=={'TOTAL','0-9','10-19','20-49','50-249'}
assert set(categories['indic_sbs'])=={'ENT_NR','EMP_NR','GOS_MEUR','GOR_PC','NETTUR_MEUR'}
assert prod(sizes)==800
assert set(raw['value']).isdisjoint(raw['status'])
def get(ind,sector,size,country):
    coords={'freq':'A','indic_sbs':ind,'nace_r2':sector,'size_emp':size,'geo':country,'time':'2024'}
    offset=0
    for dim,n in zip(dims,sizes):offset=offset*n+categories[dim][coords[dim]]
    return dict(value=raw['value'].get(str(offset)),flag=raw['status'].get(str(offset)))
rows=[]
codes={'DK':'DNK','FI':'FIN','NO':'NOR','SE':'SWE'}
for country,sector in itertools.product(categories['geo'],categories['nace_r2']):
    row=dict(market=codes[country],sector=sector)
    row['total']={i:get(i,sector,'TOTAL',country) for i in categories['indic_sbs']}
    row['employment_under250']={z:get('EMP_NR',sector,z,country) for z in categories['size_emp'] if z!='TOTAL'}
    rows.append(row)
params=[('lang','en'),('time','2024')]+[(k,v) for k in ('geo','nace_r2','indic_sbs','size_emp') for v in categories[k]]
url='https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/sbs_sc_ovw?'+urlencode(params)
out=dict(source='Eurostat SBS_SC_OVW',source_url=url,period=2024,source_updated=raw['updated'],retrieved='2026-12-08',
         labels=raw['dimension']['nace_r2']['category']['label'],rows=rows,
         raw_coverage=dict(expected=prod(sizes),observed=len(raw['value']),confidential=sum(v=='|C' for v in raw['status'].values())))
(ROOT/'sector-sbs-2024.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
print(out['raw_coverage'],len(rows),'country-sector rows')
