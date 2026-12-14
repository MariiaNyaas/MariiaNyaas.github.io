"""Normalize BIS CSV API extracts, retaining all selected observed cells and metadata."""
import csv,hashlib,json,sys
from pathlib import Path
QA=Path(__file__).resolve().parent
INPUT=Path(sys.argv[1])
QUERIES={
 'credit':('https://stats.bis.org/api/v2/data/dataflow/BIS/WS_TC/2.0/Q.DK+FI+NO+SE.H+N.A.M.770+XDC.A?startPeriod=2008-Q1&endPeriod=2025-Q4',
 'FREQ BORROWERS_CTY TC_BORROWERS TC_LENDERS VALUATION UNIT_TYPE TC_ADJUST TIME_PERIOD OBS_VALUE UNIT_MULT UNIT_MEASURE OBS_STATUS OBS_CONF OBS_PRE_BREAK'),
 'rates':('https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/M.DK+FI+NO+SE+XM?startPeriod=2008-01&endPeriod=2025-12',
 'FREQ REF_AREA TIME_PERIOD OBS_VALUE UNIT_MEASURE UNIT_MULT DECIMALS OBS_STATUS OBS_CONF OBS_PRE_BREAK'),
 'dsr-nfc':('https://stats.bis.org/api/v2/data/dataflow/BIS/WS_DSR/1.0/Q.DK+FI+NO+SE.N?startPeriod=2008-Q1&endPeriod=2025-Q4',
 'FREQ BORROWERS_CTY DSR_BORROWERS TIME_PERIOD OBS_VALUE UNIT_MEASURE UNIT_MULT DECIMALS OBS_STATUS OBS_CONF OBS_PRE_BREAK')}
meta={}
for name,(url,fields) in QUERIES.items():
    fields=fields.split();p=INPUT/(name+'.csv')
    rows=list(csv.DictReader(p.open()));obs=[r for r in rows if r['OBS_VALUE']!='']
    # v2 has a metadata-only row for each TC series. Verify these carry no observation.
    assert all(not r['TIME_PERIOD'] for r in rows if r['OBS_VALUE']=='')
    if name=='credit':
        v1=[r for r in csv.DictReader((INPUT/'credit-v1.csv').open()) if r['OBS_VALUE']!='']
        lookup={tuple(r[k] for k in fields):r['DECIMALS'] for r in v1}
        assert len(lookup)==len(obs) and set(lookup)=={tuple(r[k] for k in fields) for r in obs}
        for r in obs:r['DECIMALS']=lookup[tuple(r[k] for k in fields)]
        fields+=['DECIMALS']
    else:
        v1=[r for r in csv.DictReader((INPUT/(name+'-v1.csv')).open()) if r['OBS_VALUE']!='']
        assert sorted(tuple(r[k] for k in fields) for r in v1)==sorted(tuple(r[k] for k in fields) for r in obs)
    out=QA/('bis-landscape-'+name+'.csv')
    with out.open('w',newline='') as fh:
        wr=csv.DictWriter(fh,fieldnames=fields,extrasaction='ignore',lineterminator='\n');wr.writeheader();wr.writerows(obs)
    distinct={}
    for key in ('TITLE_TS','TITLE','COMPILATION','SOURCE_REF','SUPP_INFO_BREAKS'):
        vals=sorted({r.get(key,'') for r in rows if r.get(key,'')})
        if vals:distinct[key]=vals
    meta[name]={'url':url,'retrieved':'2026-12-14','apiResponseSha256':hashlib.sha256(p.read_bytes()).hexdigest(),'observedCells':len(obs),'metadataOnlyRows':len(rows)-len(obs),'v1Crosscheck':len(v1),'distinctMetadata':distinct,'decimalSource':'v1 API; v2 TC observation decimals omitted' if name=='credit' else 'v2 API'}
meta['units']={'367':'Per cent','368':'Per cent per year','currencyMultiplier':9,'source':'https://stats.bis.org/api/v2/structure/dataflow/BIS/WS_CBPOL/1.0?references=all','terms':'https://data.bis.org/help/legal'}
(QA/'bis-landscape-source-metadata.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
