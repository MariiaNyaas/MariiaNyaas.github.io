"""Build reproducible annual source panel from the retained BIS/Eurostat extracts."""
import csv,itertools,json,statistics
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
QA=ROOT/'source-qa'
CODES={'DNK':'DK','FIN':'FI','NOR':'NO','SWE':'SE'}
HPI='https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hpi_a?lang=en&purchase=TOTAL&unit=RCH_A_AVG&geo=DK&geo=FI&geo=NO&geo=SE&sinceTimePeriod=2008&untilTimePeriod=2025'
BK='https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/sts_rb_q?lang=en&indic_bt=BKRT&nace_r2=B-S_X_O_S94&s_adj=NSA&unit=I21&geo=DK&geo=FI&geo=NO&geo=SE&sinceTimePeriod=2008-Q1&untilTimePeriod=2025-Q4'
DSR='https://stats.bis.org/api/v2/data/dataflow/BIS/WS_DSR/1.0/Q.DK+FI+NO+SE.H?startPeriod=2008-Q1&endPeriod=2025-Q4'
def unpack(fn,selection):
    d=json.loads((QA/fn).read_text())
    axes=[sorted(d['dimension'][k]['category']['index'],key=d['dimension'][k]['category']['index'].get) for k in d['id']]
    assert all(axes[d['id'].index(k)]==[v] for k,v in selection.items())
    assert d['size']==list(map(len,axes))
    out={}
    for i,coords in enumerate(itertools.product(*axes)):
        c=dict(zip(d['id'],coords))
        out[c['geo'],c['time']]=(d['value'].get(str(i)),d.get('status',{}).get(str(i)))
    return d,out
hpi,h=unpack('eurostat-hpi-2008-25.raw.json',{'freq':'A','purchase':'TOTAL','unit':'RCH_A_AVG'})
bk,b=unpack('eurostat-bankruptcy-2015-25.raw.json',{'freq':'Q','indic_bt':'BKRT','nace_r2':'B-S_X_O_S94','s_adj':'NSA','unit':'I21'})
ds={}
for r in csv.DictReader((QA/'bis-dsr-households-2008-25.csv').open()):
    assert (r['FREQ'],r['DSR_BORROWERS'],r['UNIT_MEASURE'],r['UNIT_MULT'])==('Q','H','367','0')
    assert r['OBS_STATUS']=='A' and r['OBS_CONF']=='F' and not r['OBS_PRE_BREAK']
    key=(r['BORROWERS_CTY'],r['TIME_PERIOD']);assert key not in ds
    ds[key]=float(r['OBS_VALUE'])
def year_mean(series,c,y):
    qs=[series.get((c,f'{y}-Q{i}'),(None,None)) for i in range(1,5)]
    n=sum(x[0] is not None for x in qs)
    flags=sorted(set(x[1] for x in qs if x[1]))
    return statistics.mean(x[0] for x in qs) if n==4 else None,n,flags
rows=[]
for code,c in CODES.items():
    for y in range(2008,2026):
        hv,hf=h.get((c,str(y)),(None,None))
        bv,bn,bf=year_mean(b,c,y)
        dv,dn,df=year_mean({k:(v,None) for k,v in ds.items()},c,y)
        rows.append({'market':code,'year':y,'hpi':hv,'hpi_flag':hf,'bankruptcy_index':bv,'bankruptcy_quarters':bn,'bankruptcy_flags':bf,'dsr':dv,'dsr_quarters':dn})
result={'retrieved':'2026-12-13','sources':{'hpi':{'url':HPI,'updated':hpi['updated'],'unit':'Annual average rate of change (%)','catalogue':'https://ec.europa.eu/eurostat/databrowser/view/prc_hpi_a/default/table'},'bankruptcy':{'url':BK,'updated':bk['updated'],'unit':'Index 2021=100, non-seasonally-adjusted; annual mean of four quarters','catalogue':'https://ec.europa.eu/eurostat/databrowser/view/sts_rb_q/default/table'},'dsr':{'url':DSR,'unit':'Percent of income; annual mean of four quarterly BIS estimates','catalogue':'https://data.bis.org/topics/DSR/data','terms':'https://data.bis.org/help/legal'}},'rows':rows}
(ROOT/'warning-data.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
print('annual rows',len(rows),'HPI',sum(r['hpi'] is not None for r in rows),'bankruptcy indices',sum(r['bankruptcy_index'] is not None for r in rows),'DSR',sum(r['dsr'] is not None for r in rows))
