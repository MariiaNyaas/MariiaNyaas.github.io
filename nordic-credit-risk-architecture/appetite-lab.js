/* Retrospective, lagged threshold experiments; not an institutional appetite or predictive model. */
(() => {
  const NPL='FB.AST.NPER.ZS', GDP='NY.GDP.MKTP.KD.ZG';
  const fixedDefaults={[NPL]:2,'SL.UEM.TOTL.ZS':7,'FS.AST.PRVT.GD.ZS':100};
  const profiles={};
  const state={lookback:8,percentile:80,k:1,cycle:0.25,distress:0.5};
  const ruleNames={fixed:'Static',lp:'Country percentile',lv:'Country volatility',lc:'Country cycle',rp:'Regional percentile',rv:'Regional volatility',rc:'Regional cycle'};
  const num=x=>x==null?'—':x.toFixed(4);
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
  function quantile(a,p) {
    const sorted=[...a].sort((a,b)=>a-b), i=(sorted.length-1)*p/100, j=Math.floor(i);
    return sorted[j]+(i-j)*(sorted[Math.min(j+1,sorted.length-1)]-sorted[j]);
  }
  const sampleSD=a=>Math.sqrt(a.reduce((s,x)=>s+(x-mean(a))**2,0)/(a.length-1));
  const table=(caption,headers,rows,attrs=()=>'',cellAttrs=()=> '')=>'<div class="scroll"><table><caption>'+caption+'</caption><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map((row,i)=>'<tr '+attrs(i)+'><th scope="row">'+row[0]+'</th>'+row.slice(1).map((x,j)=>'<td '+cellAttrs(i,j)+'>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  function makeEngine(data,metric,settings,fixed) {
    const codes=Object.keys(data.countries);
    const get=(key,c,y)=>data.series[key].countries[c].find(r=>r[0]===y)?.[1]??null;
    function thresholds(c,y,regional) {
      const window=Array.from({length:settings.lookback},(_,i)=>y-settings.lookback+i);
      const use=regional?codes:[c];
      // Only complete years for the chosen universe; never fill missing observations.
      const ys=window.filter(t=>use.every(m=>get(metric,m,t)!=null));
      if(ys.length<5) return {p:null,v:null,c:null,n:ys.length};
      const values=ys.flatMap(t=>use.map(m=>get(metric,m,t)));
      const p=quantile(values,settings.percentile),v=Math.max(0,mean(values)+settings.k*sampleSD(values));
      // GDP gap uses past years only; if previous year or reference is unavailable, cycle variant is missing.
      const gYears=window.filter(t=>t<y-1 && use.every(m=>get(GDP,m,t)!=null));
      const last=use.map(m=>get(GDP,m,y-1));
      const gc=gYears.length>=4 && last.every(x=>x!=null)?mean(gYears.flatMap(t=>use.map(m=>get(GDP,m,t))))-mean(last):null;
      return {p,v,c:gc==null?null:Math.max(0,p-settings.cycle*Math.max(0,gc)),n:ys.length};
    }
    function row(c,y) {
      const x=get(metric,c,y), l=thresholds(c,y,false), r=thresholds(c,y,true);
      const now=get(NPL,c,y),next=get(NPL,c,y+1),delta=now==null||next==null?null:next-now;
      return {c,y,x,delta,target:delta==null?null:delta>settings.distress,ln:l.n,rn:r.n,thresholds:{fixed,lp:l.p,lv:l.v,lc:l.c,rp:r.p,rv:r.v,rc:r.c}};
    }
    return {row};
  }
  function statistics(rows,rule) {
    const valid=rows.filter(r=>r.x!=null&&r.thresholds[rule]!=null);
    const breaches=valid.filter(r=>r.x>r.thresholds[rule]).length;
    const fixedHits=valid.filter(r=>r.x>r.thresholds.fixed).length;
    const hidden=valid.filter(r=>r.x>r.thresholds.fixed&&r.x<=r.thresholds[rule]).length;
    const drifts=rows.slice(1).flatMap((r,i)=> {
      const prev=rows[i]; return r.y===prev.y+1&&r.thresholds[rule]!=null&&prev.thresholds[rule]!=null?[Math.abs(r.thresholds[rule]-prev.thresholds[rule])]:[];
    });
    return {valid:valid.length,breaches,fixedHits,hidden,drift:drifts.length?mean(drifts):null,driftN:drifts.length};
  }
  function confusion(rows,rule) {
    let tp=0,fp=0,fn=0,tn=0;
    for(const r of rows) {
      const hit=r.x>r.thresholds[rule];
      if(hit&&r.target)tp++;else if(hit)fp++;else if(r.target)fn++;else tn++;
    }
    return {tp,fp,fn,tn,fpr:fp+tn?100*fp/(fp+tn):null,fnr:fn+tp?100*fn/(fn+tp):null};
  }
  const fields=(label,k,value,min,max,step)=>'<label>'+label+'<input type="number" id="app-'+k+'" value="'+value+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
  window.renderAppetiteLab=(parent,data,markets,period,metric)=>{
    const fallback=fixedDefaults[metric]??5;
    const profile=profiles[metric]??(profiles[metric]={fixed:fallback,current:0.9*fallback,warning:0.8*fallback,limit:fallback,appetite:1.1*fallback,tolerance:1.2*fallback,capacity:1.5*fallback});
    const el=document.createElement('div');el.className='appetite-lab';parent.append(el);
    el.innerHTML='<h3>Risk appetite calibration — lagged historical experiment</h3><p>Selected measure: <a href="'+data.series[metric].source+'">'+data.series[metric].label+'</a>. Higher values are treated as adverse for this methodological example; high bank credit/GDP is an exposure context, not necessarily distress. All thresholds are illustrative, not actual lender, regulatory or national limits.</p>'+
      '<p>Annual WDI values are revised; this is a pseudo-out-of-sample historical exercise, not a real-time forecast. For year t, calibration uses only t−L to t−1 (including years before the selected display period). Country history requires ≥5 observed years; regional pooling uses all four markets only in complete common years (each country-year weighted equally). Percentiles use linear interpolation; volatility threshold is mean + k × sample SD, floored at zero. Cycle threshold = percentile − penalty × positive gap between earlier GDP growth mean and t−1 GDP growth, floored at zero. GDP reference requires ≥4 complete earlier years. No imputation. Alerts are strict exceedances, not equality.</p>'+
      '<form>'+fields('Static threshold (%)','fixed',profile.fixed,0,1000,'any')+
      '<label>Trailing window<select id="app-lookback">'+[5,8,10,12].map(v=>'<option value="'+v+'"'+(v===state.lookback?' selected':'')+'>'+v+' years</option>').join('')+'</select></label>'+
      fields('Historical percentile (%)','percentile',state.percentile,50,99,'any')+fields('Volatility k','k',state.k,0,4,'any')+fields('Cycle tightening (metric pp per GDP pp)','cycle',state.cycle,0,5,'any')+fields('Next-year NPL distress change (pp)','distress',state.distress,0,10,'any')+'<button type="button" id="app-reset">Reset calibration</button></form>'+
      '<div id="app-results" role="status"></div><h3>Illustrative capacity-to-warning waterfall</h3><p>Independent hypothetical levels in the selected measure (%), ordered warning ≤ operating limit ≤ appetite ≤ tolerance ≤ capacity. Capacity is not an economic/regulatory estimate; all values are user assumptions in the same units. Utilisation = current / limit; headroom = threshold − current. This waterfall is not calibrated from the retrospective thresholds above.</p>'+
      '<form>'+fields('Current risk (%)','current',profile.current,0,1000,'any')+fields('Early warning (%)','warning',profile.warning,0,1000,'any')+fields('Operating limit (%)','limit',profile.limit,0.000001,1000,'any')+fields('Appetite (%)','appetite',profile.appetite,0,1000,'any')+fields('Tolerance (%)','tolerance',profile.tolerance,0,1000,'any')+fields('Capacity (%)','capacity',profile.capacity,0,1000,'any')+'</form><div id="app-waterfall" role="status"></div>'+
      '<h4>Decision intelligence</h4><p>Observe static/dynamic differences and matched-sample error rates, not an optimal threshold. Dynamic trailing calibration may rise with adverse observations, masking a fixed warning; cycle tightening is one illustrative countermeasure. Business mix, reporting revisions and structural country differences may explain apparent shifts. Short, correlated samples and a stock-ratio outcome limit inference. Validate with time-stamped data, independent portfolio loss targets and governing-body approval before operational implementation.</p>';
    const read=k=>el.querySelector('#app-'+k).valueAsNumber;
    const set=(k,v)=>{el.querySelector('#app-'+k).value=v;};
    const valid=(k,lo,hi)=>Number.isFinite(read(k))&&read(k)>=lo&&read(k)<=hi;
    function refresh(){
      const out=el.querySelector('#app-results');if(![['fixed',0,1000],['percentile',50,99],['k',0,4],['cycle',0,5],['distress',0,10]].every(([k,a,b])=>valid(k,a,b))){out.innerHTML='<p data-app-error>Enter finite values within the displayed ranges.</p>';return;}
      for(const k of ['percentile','k','cycle','distress'])state[k]=read(k);state.lookback=+el.querySelector('#app-lookback').value;profile.fixed=read('fixed');
      const engine=makeEngine(data,metric,state,profile.fixed);
      const groups=markets.map(c=>period.map(y=>engine.row(c,y)));
      const allRules=Object.keys(ruleNames),summary=[],matched=[],history=[];
      groups.forEach((rows,i)=>{
        const market=data.countries[markets[i]];
        const common=rows.filter(r=>r.x!=null&&r.target!=null&&allRules.every(k=>r.thresholds[k]!=null));
        for(const rule of allRules){
          const s=statistics(rows,rule),m=confusion(common,rule);
          summary.push([market+' · '+ruleNames[rule],s.valid,s.breaches,num(s.valid?100*s.breaches/s.valid:null),s.fixedHits,s.hidden,num(s.fixedHits?100*s.hidden/s.fixedHits:null),num(s.drift),s.driftN]);
          matched.push([market+' · '+ruleNames[rule],common.length,m.tp,m.fp,m.fn,m.tn,num(m.fpr),num(m.fnr)]);
        }
        for(const r of rows)history.push(r);
      });
      out.innerHTML='<h4>Historical coverage and threshold behaviour</h4><p>Breaches / available target-year observations. “Fixed exceedance masked” means current observation exceeds the static threshold but not the alternative threshold. Threshold movement is mean absolute change across adjacent years with two thresholds (pp); no gap bridging. Different valid samples are explicitly reported.</p>'+
        table('All seven alternatives by market',['Market / method','Evaluable years','Breaches','Breach share (%)','Fixed exceedances on method sample','Fixed exceedances masked','Masked share (%)','Mean abs. threshold change (pp)','Adjacent pairs'],summary,i=>'data-app-summary="'+markets[Math.floor(i/7)]+':'+allRules[i%7]+'"')+
        '<h4>Matched-sample signal evaluation</h4><p>Distress target: subsequent annual NPL ratio increases by more than '+num(state.distress)+' pp. This is a future stock-ratio movement, not a borrower default event. For comparability, all seven rules use the same complete-case years within each market; targets beyond the selected display period may be used solely for evaluation. The latest year without a subsequent observation is excluded. FPR = FP / (FP+TN); FNR = FN / (FN+TP), undefined if denominator is zero. A matched sample of fewer than eight years is flagged as insufficient for robust inference; even larger samples are descriptive only. Zero matched years is no validation evidence.</p>'+
        '<p>'+markets.map((c,i)=>data.countries[c]+': '+matched[i*7][1]+' matched years'+(matched[i*7][1]<8?' — insufficient for robust inference':' — descriptive only')).join(' · ')+'</p>'+table('Historical confusion counts',['Market / method','Matched years','TP','FP','FN','TN','FPR (%)','FNR (%)'],matched,i=>'data-app-confusion="'+markets[Math.floor(i/7)]+':'+allRules[i%7]+'"')+
        '<details><summary>Inspect every historical threshold and coverage</summary>'+table('Thresholds and observations in percent; next-year NPL change in pp',['Market / year','Observed (%)','Country train years','Region train years',...allRules.map(k=>ruleNames[k]),'Next NPL Δ (pp)','Distress target'],history.map(r=>[data.countries[r.c]+' · '+r.y,num(r.x),r.ln,r.rn,...allRules.map(k=>num(r.thresholds[k])),num(r.delta),r.target==null?'—':r.target?'Yes':'No']),i=>'data-app-history="'+history[i].c+':'+history[i].y+'"')+'</details>';
    }
    function waterfall(){
      const out=el.querySelector('#app-waterfall');
      const keys=['warning','limit','appetite','tolerance','capacity'];
      if(!['current',...keys].every(k=>valid(k,k==='limit'?0.000001:0,1000))||keys.slice(1).some((k,i)=>read(k)<read(keys[i]))){out.innerHTML='<p data-app-water-error>Use finite nonnegative values, a positive limit, and ordered thresholds.</p>';return;}
      for(const k of ['current',...keys])profile[k]=read(k);
      const x=profile.current,hit=x>profile.capacity?'Capacity breach — immediate CRO and management body escalation':x>profile.tolerance?'Tolerance breach — Risk Committee / CRO escalation':x>profile.appetite?'Appetite breach — Risk Committee review':x>profile.limit?'Operating limit breach — portfolio owner action and 2LoD challenge':x>profile.warning?'Early warning — enhanced monitoring and owner review':'Within illustrative warning boundary';
      const scale=Math.max(1,x,profile.capacity);
      out.innerHTML='<p id="app-util">Limit utilisation: '+num(100*x/profile.limit)+'% · Current risk: '+num(x)+'%</p><p id="app-disposition">'+hit+'</p>'+
        table('Headroom and threshold levels',['Level','Threshold (%)','Headroom (pp)','Relative scale'],keys.map(k=>[k,num(profile[k]),num(profile[k]-x),'<meter aria-label="'+k+' threshold relative to chart maximum" min="0" max="'+scale+'" value="'+profile[k]+'"></meter>']),i=>'data-app-level="'+keys[i]+'"')+
        '<p>Equality is treated as reaching, not exceeding, the threshold. The highest breached boundary governs the illustrative route; real escalation policy may act at equality or use qualitative triggers. See Module 12 for independent challenge, action tracking and closure review.</p>';
    }
    for(const k of ['fixed','percentile','k','cycle','distress'])el.querySelector('#app-'+k).oninput=refresh;
    el.querySelector('#app-lookback').onchange=refresh;
    for(const k of ['current','warning','limit','appetite','tolerance','capacity'])el.querySelector('#app-'+k).oninput=waterfall;
    el.querySelector('#app-reset').onclick=()=>{Object.assign(state,{lookback:8,percentile:80,k:1,cycle:0.25,distress:0.5});Object.assign(profile,{fixed:fallback,current:0.9*fallback,warning:0.8*fallback,limit:fallback,appetite:1.1*fallback,tolerance:1.2*fallback,capacity:1.5*fallback});for(const k of ['lookback','percentile','k','cycle','distress'])set(k,state[k]);for(const k of Object.keys(profile))set(k,profile[k]);refresh();waterfall();};
    refresh();waterfall();
  };
})();
