"""Reproduce same-year, same-NACE Eurostat aggregates; preserve missing values and flags."""
import json,itertools
from pathlib import Path
from math import prod
from urllib.parse import urlencode
ROOT=Path(__file__).resolve().parent.parent
specs={
'energy':('eurostat-pefa-2023-24.raw.json','ENV_AC_PEFA04',{'unit':'TJ','indic_pefa':'NETDOM_EUSE'}),
'co2':('eurostat-co2-2023-24.raw.json','ENV_AC_AINAH_R2',{'unit':'T','airpol':'CO2'}),
'gva':('eurostat-gva-2023-24.raw.json','NAMA_10_A64',{'unit':'CP_MEUR','na_item':'B1G'})}
geos={'DK':'DNK','FI':'FIN','NO':'NOR','SE':'SWE'}
sectors=['C','C17','C23','C24','F','G','I','L']
years=['2023','2024']
rows={(g,s,y):dict(market=geos[g],sector=s,year=int(y)) for g,s,y in itertools.product(geos,sectors,years)}
sources={}
labels=None
for key,(filename,dataset,filters) in specs.items():
    raw=json.loads((ROOT/'source-qa'/filename).read_text())
    assert raw['source']=='ESTAT' and raw['extension']['id']==dataset
    axes={d:raw['dimension'][d]['category']['index'] for d in raw['id']}
    assert prod(raw['size'])==64
    assert set(axes['geo'])==set(geos) and set(axes['nace_r2'])==set(sectors) and set(axes['time'])==set(years)
    assert set(axes['freq'])=={'A'}
    assert all(set(axes[k])=={v} for k,v in filters.items())
    query=[('lang','en')]+[(d,v) for d in raw['id'] for v in axes[d]]
    sources[key]=dict(dataset=dataset,updated=raw['updated'],observed=len(raw['value']),expected=64,
      unit=raw['dimension']['unit']['category']['label'][filters['unit']],
      source_url='https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/'+dataset.lower()+'?'+urlencode(query))
    labels=raw['dimension']['nace_r2']['category']['label']
    for (g,s,y),row in rows.items():
        d={'freq':'A','geo':g,'nace_r2':s,'time':y,**filters}
        off=0
        for dim,size in zip(raw['id'],raw['size']):off=off*size+axes[dim][d[dim]]
        row[key]=dict(value=raw['value'].get(str(off)),flag=raw.get('status',{}).get(str(off)))
out=dict(retrieved='2026-12-10',sources=sources,labels=labels,rows=list(rows.values()))
(ROOT/'esg-2023-24.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
print({k:v['observed'] for k,v in sources.items()},len(rows),'country-sector-year rows')
