/* Retrospective exploratory early-warning analytics. Not an operational default model. */
(() => {
  const URL_DATA=new URL('warning-data.json',document.currentScript.src);
  const NPL='FB.AST.NPER.ZS';
  const features=[
    ['unemp','Unemployment increase (pp)','WDI unemployment, annual change','SL.UEM.TOTL.ZS',1],
    ['gdp','Real GDP contraction signal (%)','Negative annual GDP growth','NY.GDP.MKTP.KD.ZG',1],
    ['cons','Household consumption weakness (%)','Negative annual consumption growth','NE.CON.PRVT.KD.ZG',1],
    ['rate','Lending-rate increase (pp)','WDI lending-rate annual change (coverage varies)','FR.INR.LEND',0],
    ['credit','Bank credit/GDP acceleration (pp)','Second annual difference of credit/GDP; not nominal credit growth','FS.AST.PRVT.GD.ZS',0],
    ['dsr','Household debt-service ratio increase (pp)','BIS estimated DSR, annual mean change','dsr',1],
    ['hpi','Residential price weakness (%)','Negative Eurostat annual average HPI growth','hpi',1],
    ['bankruptcy','Bankruptcy index growth acceleration (pp)','Change in annual growth of Eurostat bankruptcy index','bankruptcy',0]
  ];
  const state={window:8,horizon:1,threshold:0.75,target:0.5,signal:'unemp',weights:Object.fromEntries(features.map(f=>[f[0],f[4]]))};
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const sd=a=>Math.sqrt(a.reduce((s,x)=>s+(x-avg(a))**2,0)/(a.length-1));
  const diff=(a,b)=>a==null||b==null?null:a-b;
  const neg=x=>x==null?null:-x;
  const num=x=>x==null?'—':x.toFixed(4);
  const table=(caption,head,rows,attrs=()=> '')=>'<div class="scroll"><table><caption>'+caption+'</caption><thead><tr>'+head.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr '+attrs(i)+'><th scope="row">'+r[0]+'</th>'+r.slice(1).map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  function model(wdi,extra,s) {
    const ext=new Map(extra.rows.map(r=>[r.market+':'+r.year,r]));
    const v=(k,c,y)=>wdi.series[k].countries[c].find(r=>r[0]===y)?.[1]??null;
    const change=(k,c,y)=>diff(v(k,c,y),v(k,c,y-1));
    const e=(c,y)=>ext.get(c+':'+y);
    function bkGrowth(c,y){
      const a=e(c,y),b=e(c,y-1);
      if(!a||!b||a.bankruptcy_index==null||b.bankruptcy_index==null||b.bankruptcy_index<=0||a.bankruptcy_flags.length||b.bankruptcy_flags.length)return null;
      return 100*(a.bankruptcy_index/b.bankruptcy_index-1);
    }
    function x(key,c,y) {
      switch(key) {
        case 'unemp':return change('SL.UEM.TOTL.ZS',c,y);
        case 'gdp':return neg(v('NY.GDP.MKTP.KD.ZG',c,y));
        case 'cons':return neg(v('NE.CON.PRVT.KD.ZG',c,y));
        case 'rate':return change('FR.INR.LEND',c,y);
        case 'credit':return diff(change('FS.AST.PRVT.GD.ZS',c,y),change('FS.AST.PRVT.GD.ZS',c,y-1));
        case 'dsr':return diff(e(c,y)?.dsr,e(c,y-1)?.dsr);
        case 'hpi':return e(c,y)&&!e(c,y).hpi_flag?neg(e(c,y).hpi):null;
        case 'bankruptcy':return diff(bkGrowth(c,y),bkGrowth(c,y-1));
      }
    }
    function z(k,c,y) {
      const obs=x(k,c,y),past=Array.from({length:s.window},(_,i)=>x(k,c,y-s.window+i)).filter(v=>v!=null);
      if(obs==null||past.length<5)return null;
      const sigma=sd(past);return sigma>0?(obs-avg(past))/sigma:null;
    }
    function score(c,y){
      const keys=features.map(f=>f[0]).filter(k=>s.weights[k]>0);
      if(!keys.length)return null;
      const zs=keys.map(k=>z(k,c,y));
      return zs.some(v=>v==null)?null:zs.reduce((sum,v,i)=>sum+s.weights[keys[i]]*v,0)/keys.reduce((sum,k)=>sum+s.weights[k],0);
    }
    function corr(pairs){
      if(pairs.length<4)return null;
      const a=pairs.map(p=>p[0]),b=pairs.map(p=>p[1]),ma=avg(a),mb=avg(b);
      const da=a.map(x=>x-ma),db=b.map(x=>x-mb),den=Math.sqrt(da.reduce((t,x)=>t+x*x,0)*db.reduce((t,x)=>t+x*x,0));
      return den>0?da.reduce((t,x,i)=>t+x*db[i],0)/den:null;
    }
    const annual=(c,y)=>change(NPL,c,y);
    function lead(c,years,k){
      const common=years.filter(t=>x(k,c,t)!=null&&[0,1,2,3].every(h=>annual(c,t+h)!=null));
      return [0,1,2,3].map(h=>[common.length,corr(common.map(t=>[x(k,c,t),annual(c,t+h)]))]);
    }
    function row(c,y){
      const value=score(c,y),target=diff(v(NPL,c,y+s.horizon),v(NPL,c,y));
      const pairs=Array.from({length:s.window},(_,i)=>y-s.window+i).filter(t=>t+s.horizon<y&&x(s.signal,c,t)!=null&&annual(c,t+s.horizon)!=null).map(t=>[x(s.signal,c,t),annual(c,t+s.horizon)]);
      return {c,y,value,target,alarm:value==null?null:value>s.threshold,distress:target==null?null:target>s.target,roll:corr(pairs),rollN:pairs.length,inputs:features.map(f=>x(f[0],c,y)),zs:features.map(f=>z(f[0],c,y))};
    }
    return {row,lead,bkGrowth};
  }
  function metrics(rows) {
    const observed=rows.filter(r=>r.value!=null),matched=observed.filter(r=>r.target!=null);
    let tp=0,fp=0,fn=0,tn=0,btp=0,bfp=0,bfn=0,btn=0;
    for(const r of matched){
      if(r.alarm&&r.distress)tp++;else if(r.alarm)fp++;else if(r.distress)fn++;else tn++;
      // No-alarm benchmark, exactly the same target years.
      if(r.distress)bfn++;else btn++;
    }
    const format=(t,p,f,n)=>[t,p,f,n,num(p+n?100*p/(p+n):null),num(f+t?100*f/(f+t):null)];
    return [observed.length,observed.filter(r=>r.alarm).length,matched.length,...format(tp,fp,fn,tn),...format(btp,bfp,bfn,btn)];
  }
  const input=(k,label,v,lo,hi,step='any')=>'<label>'+label+'<input id="ew-'+k+'" type="number" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+v+'"></label>';
  const selector=(k,label,values,current)=>'<label>'+label+'<select id="ew-'+k+'">'+values.map(([v,l])=>'<option value="'+v+'"'+(v===current?' selected':'')+'>'+l+'</option>').join('')+'</select></label>';
  let promise;
  window.renderWarningLab=(parent,wdi,markets,period)=>{
    const el=document.createElement('div');el.className='warning-lab';parent.append(el);
    el.innerHTML='<h3>Early warning intelligence — historical signal laboratory</h3><p>Loading additional official data…</p>';
    promise??=fetch(URL_DATA).then(r=>{if(!r.ok)throw Error('Data unavailable');return r.json();});
    promise.then(extra=>{
      if(!el.isConnected)return;
      const src=extra.sources;
      el.innerHTML='<h3>Early warning intelligence — historical signal laboratory</h3><p>Annual WDI macro and bank NPL observations plus <a href="'+src.dsr.catalogue+'">BIS household and NPISH debt service ratios</a>, <a href="'+src.hpi.catalogue+'">Eurostat house price growth</a> and <a href="'+src.bankruptcy.catalogue+'">Eurostat bankruptcy declarations index</a> (retrieved 13 Dec 2026). BIS DSR is an estimated share of income used for principal and interest; compare within-country changes rather than absolute levels. Annual DSR/index = mean of four observed quarters. The bankruptcy index covers NACE B–S excluding O and S94 (industry, construction and market services, with specified exclusions), not the entire economy; declarations are not bank defaults or borrower counts. Incomplete years and flagged breaks are not used for growth/acceleration; flagged HPI values remain in source context but are excluded from the signal. Source values are revised, not point-in-time vintage estimates. BIS is the source of DSR data, not an endorser of this analysis.</p>'+
      '<p><a href="'+src.hpi.url+'">HPI API</a> · <a href="'+src.bankruptcy.url+'">Bankruptcy API</a> · <a href="'+src.dsr.url+'">BIS DSR extract</a> · <a href="https://www.bis.org/pages/statistics/dsr-documentation.pdf">BIS methodology</a> · <a href="'+src.dsr.terms+'">BIS data terms</a> · <a href="warning-data.json">Annual source data</a></p>'+
      '<p>Each feature is oriented so a larger value is assumed more adverse. The composite is a weighted mean of country-specific standardized features, using only the preceding L calendar years with ≥5 observed values and positive sample standard deviation per feature. All positive-weight inputs must exist; no silent imputation or weight redistribution. A signal is raised when score strictly exceeds the selected threshold. Weights and thresholds are user-chosen examples, not fitted or optimized. The exercise is pseudo-out-of-sample (no future values in calibration, but data vintages are revised and reporting lags not simulated).</p>'+
      '<form>'+selector('window','Trailing window',[5,8,10,12].map(v=>[v,v+' years']),state.window)+selector('horizon','Evaluation horizon',[1,2,3].map(v=>[v,v+' years']),state.horizon)+input('threshold','Signal threshold (z)',state.threshold,-5,5)+input('target','Distress threshold (NPL rise pp)',state.target,0,10)+selector('signal','Lead-lag / rolling feature',features.map(f=>[f[0],f[1]]),state.signal)+
      '<button type="button" id="ew-reset">Reset warning experiment</button></form><form>'+features.map(f=>input('w-'+f[0],f[1]+' weight',state.weights[f[0]],0,5)).join('')+'</form><div id="ew-results" role="status"></div>'+
      '<h4>Decision intelligence</h4><p>Adverse movements in debt service, employment, housing, activity and bankruptcies can flag conditions for investigation, but they may also reflect reporting changes or different structural conditions. The outcome here is a banking-system stock ratio, influenced by write-offs, cures, loan growth and classification. Short samples, missing inputs, revised data, overlapping horizons and correlated signals weaken inference. Confirm source vintages, actual portfolio arrears/defaults, calibration and causal assumptions before operational use; escalate verified material deterioration according to the governance framework rather than using the score as a lending decision.</p>';
      function refresh(){
        const out=el.querySelector('#ew-results');
        const read=k=>el.querySelector('#ew-'+k).valueAsNumber;
        const valid=(k,lo,hi)=>Number.isFinite(read(k))&&read(k)>=lo&&read(k)<=hi;
        if(!valid('threshold',-5,5)||!valid('target',0,10)||!features.every(f=>valid('w-'+f[0],0,5))||!features.some(f=>read('w-'+f[0])>0)){
          out.innerHTML='<p data-ew-error>Enter finite values within range, including at least one positive weight.</p>';return;
        }
        state.window=+el.querySelector('#ew-window').value;state.horizon=+el.querySelector('#ew-horizon').value;state.signal=el.querySelector('#ew-signal').value;state.threshold=read('threshold');state.target=read('target');features.forEach(f=>state.weights[f[0]]=read('w-'+f[0]));
        const m=model(wdi,extra,state),groups=markets.map(c=>period.map(y=>m.row(c,y))),history=groups.flat();
        const summary=groups.map((r,i)=>[wdi.countries[markets[i]],...metrics(r)]);
        const lead=markets.flatMap(c=>m.lead(c,period,state.signal).map(([n,r],h)=>[wdi.countries[c]+' · '+h+'y',n,num(r)]));
        const context=extra.rows.filter(r=>markets.includes(r.market)&&period.includes(r.year));
        out.innerHTML='<h4>Evaluation against a public distress proxy</h4><p>Target = NPL ratio in year t+h minus ratio in year t, strictly above selected pp threshold. A forecast at t can be evaluated even if its outcome falls after the selected display period; missing outcomes are excluded. No-alarm baseline uses exactly the same matched years. FPR=FP/(FP+TN); FNR=FN/(FN+TP); undefined denominators are missing. Fewer than eight matched years is insufficient for robust inference; even larger samples remain descriptive. No claimed default prediction.</p>'+
        table('Historical pseudo-OOS performance and no-alarm baseline',['Market','Score years','Alarms','Matched years','TP','FP','FN','TN','FPR (%)','FNR (%)','Baseline TP','Baseline FP','Baseline FN','Baseline TN','Baseline FPR (%)','Baseline FNR (%)'],summary,i=>'data-ew-summary="'+markets[i]+'"')+
        '<p>'+summary.map(r=>r[0]+': '+r[3]+' matched years'+(r[3]<8?' — insufficient for robust inference':' — descriptive only')).join(' · ')+'</p>'+
        '<h4>Leading and lagging indicators</h4><p>Pearson correlations of the selected adverse-oriented feature at t with annual NPL ratio change at t+h (h=0–3). Use a common origin-year sample across all horizons within each market; n≥4 and positive variance required; no p-values or causal inference. The rolling correlation for each year uses only origin years in its trailing window whose outcome year is strictly earlier than that year (h selected above). Correlation target is annual change, distinct from cumulative signal-evaluation target.</p>'+
        table('Lead–lag correlation, common sample',['Market / lead','Pairs','Pearson r'],lead,i=>'data-ew-lead="'+markets[Math.floor(i/4)]+':'+(i%4)+'"')+
        '<details open><summary>Score history, targets and rolling correlations</summary>'+table('Historical signals and outcome proxy',['Market / origin','Score (z)','Alarm','NPL cumulative Δ (pp)','Distress','Rolling pairs','Rolling r'],history.map(r=>[wdi.countries[r.c]+' · '+r.y,num(r.value),r.alarm==null?'—':r.alarm?'Yes':'No',num(r.target),r.distress==null?'—':r.distress?'Yes':'No',r.rollN,num(r.roll)]),i=>'data-ew-history="'+history[i].c+':'+history[i].y+'"')+'</details>'+
        '<details><summary>Feature values and lagged standardization</summary>'+table('Adverse-oriented features (units in headers), then standardized values (z)',['Market / year',...features.map(f=>f[1]),...features.map(f=>f[0]+' z')],history.map(r=>[wdi.countries[r.c]+' · '+r.y,...r.inputs.map(num),...r.zs.map(num)]),i=>'data-ew-features="'+history[i].c+':'+history[i].y+'"')+'</details>'+
        '<details><summary>Additional source values and coverage</summary>'+table('Official annual context (flags retained)',['Market / year','HPI growth (%)','HPI flag','BIS estimated DSR (%)','DSR quarters','Bankruptcy index (2021=100)','Bankruptcy quarters','Bankruptcy flags','Bankruptcy index growth (%)'],context.map(r=>[wdi.countries[r.market]+' · '+r.year,num(r.hpi),r.hpi_flag??'—',num(r.dsr),r.dsr_quarters,num(r.bankruptcy_index),r.bankruptcy_quarters,r.bankruptcy_flags.join(', ')||'—',num(m.bkGrowth(r.market,r.year))]),i=>'data-ew-source="'+context[i].market+':'+context[i].year+'"')+'</details>'+
        '<p>Source transformations: '+features.map(f=>'<a href="'+(wdi.series[f[3]]?.source??src[f[3]].catalogue)+'">'+f[1]+'</a>: '+f[2]).join(' · ')+'.</p>';
      }
      ['threshold','target',...features.map(f=>'w-'+f[0])].forEach(k=>el.querySelector('#ew-'+k).oninput=refresh);
      ['window','horizon','signal'].forEach(k=>el.querySelector('#ew-'+k).onchange=refresh);
      el.querySelector('#ew-reset').onclick=()=>{Object.assign(state,{window:8,horizon:1,threshold:0.75,target:0.5,signal:'unemp'});features.forEach(f=>state.weights[f[0]]=f[4]);['window','horizon','threshold','target','signal'].forEach(k=>el.querySelector('#ew-'+k).value=state[k]);features.forEach(f=>el.querySelector('#ew-w-'+f[0]).value=f[4]);refresh();};
      refresh();
    }).catch(()=>{if(el.isConnected)el.innerHTML='<h3>Early warning intelligence</h3><p>Additional data unavailable. Annual context remains above; retry on page reload.</p>';});
  };
})();
