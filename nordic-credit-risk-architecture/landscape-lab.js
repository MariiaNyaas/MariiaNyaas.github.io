/* Comparative structural context; BIS/Eurostat/WDI aggregate statistics are not bank exposures. */
(() => {
  const base=new URL('.',document.currentScript.src);
  let promise;
  const NPL='FB.AST.NPER.ZS';
  const definitions=[
    ['hhCreditGDP','Household and NPISH credit / GDP','%', 'BIS: all lenders, market value, break-adjusted, Q4'],
    ['nfcCreditGDP','Non-financial corporate credit / GDP','%', 'BIS: all lenders, market value, break-adjusted, Q4'],
    ['hhCreditGrowth','Household nominal credit growth','%', 'BIS: Q4 domestic-currency stock year-on-year growth, not new lending'],
    ['nfcCreditGrowth','Corporate nominal credit growth','%', 'BIS: Q4 domestic-currency stock year-on-year growth, not new lending'],
    ['hhDSR','Household estimated debt-service ratio','%', 'BIS: Q4, interest + principal relative to income; estimates'],
    ['nfcDSR','Corporate estimated debt-service ratio','%', 'BIS: Q4, interest + principal relative to income; estimates'],
    ['policyRate','Monetary policy rate','% p.a.', 'BIS: end-December; Finland uses euro area XM, not a Finnish lending rate'],
    ['hpi','Residential price growth','%', 'Eurostat: annual average change, all dwelling purchases'],
    ['unemp','Unemployment','%', 'WDI: modelled ILO estimate, annual'],
    ['growth','Real GDP growth','%', 'WDI: annual'],
    ['manufacturing','Manufacturing value added / GDP','%', 'WDI: annual'],
    ['exports','Exports of goods and services / GDP','%', 'WDI: annual']
  ];
  const state={metric:'hhCreditGDP',window:8,horizon:1,sector:'hh'};
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  const sd=a=>Math.sqrt(a.reduce((s,v)=>s+(v-mean(a))**2,0)/(a.length-1));
  const diff=(a,b)=>a==null||b==null?null:a-b;
  const num=x=>x==null?'—':x.toFixed(4);
  const table=(caption,head,rows,attr=()=> '')=>'<div class="scroll"><table><caption>'+caption+'</caption><thead><tr>'+head.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr '+attr(i)+'><th scope="row">'+r[0]+'</th>'+r.slice(1).map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const selectors=(k,label,choices,current)=>'<label>'+label+'<select id="land-'+k+'">'+choices.map(([v,l])=>'<option value="'+v+'"'+(v===current?' selected':'')+'>'+l+'</option>').join('')+'</select></label>';
  const mappings={unemp:'SL.UEM.TOTL.ZS',growth:'NY.GDP.MKTP.KD.ZG',manufacturing:'NV.IND.MANF.ZS',exports:'NE.EXP.GNFS.ZS'};
  function correlation(pairs) {
    if(pairs.length<5)return null;
    const a=pairs.map(r=>r[0]),b=pairs.map(r=>r[1]),ma=mean(a),mb=mean(b);
    const da=a.map(x=>x-ma),db=b.map(x=>x-mb),den=Math.sqrt(da.reduce((s,x)=>s+x*x,0)*db.reduce((s,x)=>s+x*x,0));
    return den>0?da.reduce((s,x,i)=>s+x*db[i],0)/den:null;
  }
  window.renderLandscapeLab=(parent,wdi,markets,period,selectedYear)=>{
    const el=document.createElement('div');el.className='landscape-lab';parent.append(el);
    el.innerHTML='<h3>Nordic credit and macro-financial landscape</h3><p>Loading official aggregate series…</p>';
    promise??=Promise.all(['landscape-data.json','warning-data.json'].map(f=>fetch(new URL(f,base)).then(r=>{if(!r.ok)throw Error(f);return r.json();})));
    promise.then(([data,extra])=>{
      if(!el.isConnected)return;
      const ex=new Map(extra.rows.map(r=>[r.market+':'+r.year,r])),bis=new Map(data.rows.map(r=>[r.market+':'+r.year,r]));
      const raw=(k,c,y)=>mappings[k]?wdi.series[mappings[k]].countries[c].find(r=>r[0]===y)?.[1]??null:k==='hpi'?ex.get(c+':'+y)?.hpi??null:bis.get(c+':'+y)?.[k]??null;
      const get=(k,c,y)=>k==='hpi'&&ex.get(c+':'+y)?.hpi_flag?null:raw(k,c,y);
      const getNPL=(c,y)=>wdi.series[NPL].countries[c].find(r=>r[0]===y)?.[1]??null;
      const delta=(k,c,y)=>diff(get(k,c,y),get(k,c,y-1));
      const annualNPL=(c,y)=>diff(getNPL(c,y),getNPL(c,y-1));
      const name=c=>wdi.countries[c];
      el.innerHTML='<h3>Nordic credit and macro-financial landscape</h3><p>Source: <a href="https://data.bis.org/topics/TOTAL_CREDIT/data">BIS credit to the non-financial sector</a>, <a href="https://data.bis.org/topics/DSR/data">BIS debt-service ratios</a>, <a href="https://data.bis.org/topics/CBPOL">BIS central bank policy rates</a>, <a href="https://ec.europa.eu/eurostat/databrowser/view/prc_hpi_a/default/table">Eurostat HPI</a> and World Bank WDI. Credit is Q4 all-sector lending to households/NPISHs and non-financial corporations, not bank-only credit; ratios use GDP, not borrower income or equity. Nominal growth uses break-adjusted Q4 domestic-currency stock changes, including effects other than new lending. BIS DSR is an estimate; within-country changes are more interpretable than absolute cross-country levels. Policy rates reflect different instruments; Finland uses euro-area policy. No causal rate-transmission or operational risk calibration asserted.</p>'+
      '<p><a href="'+data.sources.credit+'">BIS credit API</a> · <a href="'+data.sources.rates+'">BIS rates API</a> · <a href="'+data.sources['dsr-nfc']+'">BIS corporate DSR API</a> · <a href="landscape-data.json">Derived annual data</a> · <a href="https://data.bis.org/help/legal">BIS permitted-use terms</a>. BIS is the data source, not an endorser of the analysis.</p>'+
      '<form>'+selectors('metric','Historical comparison',definitions.map(d=>[d[0],d[1]]),state.metric)+selectors('window','Country reference window',[5,8,10,12].map(v=>[v,v+' years']),state.window)+selectors('horizon','Lead horizon',[0,1,2].map(v=>[v,v+' years']),state.horizon)+selectors('sector','Debt-service sector',[['hh','Households and NPISHs'],['nfc','Non-financial corporations']],state.sector)+'</form><div id="land-results" role="status"></div>'+
      '<h4>Decision intelligence</h4><p>Both cross-country levels and national historical deviations matter: high leverage may reflect institutional structures, while rising debt service may flag vulnerability. An observed association with rates or unemployment is not a causal response or borrower default forecast; income, maturities, fixed/floating rate mix, collateral and reporting perimeter can differ. Use a common risk taxonomy with country-specific evidence and independently validated thresholds; inspect underlying portfolios and contractual repricing before changing policy.</p>';
      function refresh(){
        state.metric=el.querySelector('#land-metric').value;state.window=+el.querySelector('#land-window').value;state.horizon=+el.querySelector('#land-horizon').value;state.sector=el.querySelector('#land-sector').value;
        const out=el.querySelector('#land-results'),y=selectedYear;
        const snap=definitions.map(([k,l,u,description])=>[l+' ('+u+')',description,...markets.flatMap(c=>{
          const x=get(k,c,y),flag=k==='hpi'?ex.get(c+':'+y)?.hpi_flag:null;
          const prev=Array.from({length:state.window},(_,i)=>get(k,c,y-state.window+i)).filter(v=>v!=null);
          const z=x!=null&&prev.length>=5&&sd(prev)>0?(x-mean(prev))/sd(prev):null;
          return [num(x),num(delta(k,c,y)),prev.length,num(z),flag??'—'];
        })]);
        const history=markets.flatMap(c=>period.map(t=>[name(c)+' · '+t,num(get(state.metric,c,t)),num(delta(state.metric,c,t)),state.metric==='hpi'?(ex.get(c+':'+t)?.hpi_flag??'—'):'—']));
        const diagnostics=markets.flatMap(c=>[
          ['Rate change → DSR change','policyRate',state.sector+'DSR'],
          ['Unemployment change → NPL change','unemp','npl'],
          ['House price growth → NPL change','hpi','npl']
        ].map(([l,x,z])=>{
          const pairs=period.filter(t=>period.includes(t+state.horizon)).flatMap(t=>{
            const a=x==='hpi'?get(x,c,t):delta(x,c,t),b=z==='npl'?annualNPL(c,t+state.horizon):delta(z,c,t+state.horizon);
            return a==null||b==null?[]:[[a,b]];
          });
          return [name(c)+' · '+l,pairs.length,num(correlation(pairs))];
        }));
        const m=definitions.find(r=>r[0]===state.metric);
        const gaps=['hhCreditGrowth','nfcCreditGrowth'].map(k=>[k==='hhCreditGrowth'?'Households / NPISHs':'Non-financial corporates',num(get(k,markets[0],y)),num(get(k,markets[1],y)),num(diff(get(k,markets[0],y),get(k,markets[1],y)))]);
        const valid=period.flatMap(t=>markets.map(c=>get(state.metric,c,t))).filter(v=>v!=null);
        out.innerHTML='<h4>'+y+' cross-country snapshot</h4><p>Δ is a change in percentage points (previous calendar year). Standardized deviation uses the selected number of preceding calendar years (including outside the display period), at least five valid values and positive sample SD; no cross-country risk ranking or calibrated warning threshold. HPI definition-differs flags are excluded from calculations and disclosed. Missing values are not imputed.</p>'+
          table('Level and history-relative deviation',['Metric','Measurement basis',...markets.flatMap(c=>[name(c)+' level','Δ (pp)','Reference n','Deviation (z)','Source flag'])],snap,i=>'data-land-snapshot="'+definitions[i][0]+'"')+
          '<h4>Nominal credit growth divergence</h4>'+table('Q4 year-on-year stock growth, percentage points of difference',['Sector',name(markets[0])+' (%)',name(markets[1])+' (%)','First minus second (pp)'],gaps,i=>'data-land-gap='+i)+'<h4>'+m[1]+' ('+m[2]+')</h4><p>'+markets.map((c,i)=>'<span style="color:'+['#e1c591','#82d4dd'][i]+'">● '+name(c)+'</span>').join(' · ')+'</p><canvas id="land-chart" width="760" height="260" role="img" aria-label="Historical comparison of '+m[1]+'"></canvas>'+
          '<details><summary>Historical data and coverage</summary>'+table('Common calendar display; gaps retained',['Market / year','Level ('+m[2]+')','Annual change (pp)','Source flag'],history,i=>'data-land-history="'+markets[Math.floor(i/period.length)]+':'+period[i%period.length]+'"')+'</details>'+
          '<h4>Transmission and sensitivity diagnostics</h4><p>Pearson correlations with selected lead h; signal and outcome calendar years are inside the selected display range. Policy/unemployment use annual year-end or annual-level changes respectively, housing uses annual growth. DSR and NPL targets use annual differences; at least five matched pairs and positive variance required. These are descriptive correlations, not pass-through coefficients or causal estimates. NPL is a bank-system stock ratio, not default incidence.</p>'+
          table('Country-specific historical correlations (lead '+state.horizon+'y)',['Market / signal → outcome','Matched pairs','Pearson r'],diagnostics,i=>'data-land-diagnostic="'+markets[Math.floor(i/3)]+':'+i%3+'"')+
          '<p>Structural differences are observable in leverage, nominal credit growth, monetary conditions, sector composition and openness. Common standards should not imply identical numeric limits where portfolios and market structures differ.</p>';
        const ctx=el.querySelector('#land-chart').getContext('2d'),W=760,H=260;
        ctx.fillStyle='#0e1929';ctx.fillRect(0,0,W,H);ctx.font='14px system-ui';ctx.fillStyle='#f4f1eb';
        if(!valid.length){ctx.fillText('No observations in this selection',25,35);return;}
        const lo=Math.min(0,...valid),hi=Math.max(1,...valid),px=i=>65+665*i/Math.max(1,period.length-1),py=v=>215-180*(v-lo)/(hi-lo);
        for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4,Y=py(v);ctx.strokeStyle='#536175';ctx.beginPath();ctx.moveTo(65,Y);ctx.lineTo(730,Y);ctx.stroke();ctx.textAlign='right';ctx.fillText(v.toFixed(1),58,Y+4);}
        markets.forEach((c,j)=>{ctx.strokeStyle=ctx.fillStyle=['#e1c591','#82d4dd'][j];ctx.lineWidth=2;let last=null;period.forEach((t,i)=>{
          const v=get(state.metric,c,t);if(v==null){last=null;return;}const x=px(i),Y=py(v);
          if(last){ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(x,Y);ctx.stroke();}ctx.beginPath();ctx.arc(x,Y,3.5,0,2*Math.PI);ctx.fill();last=[x,Y];
        });});
        ctx.fillStyle='#f4f1eb';ctx.textAlign='center';period.forEach((t,i)=>{if(i%Math.ceil(period.length/6)===0||i===period.length-1)ctx.fillText(t,px(i),244);});
      }
      ['metric','window','horizon','sector'].forEach(k=>el.querySelector('#land-'+k).onchange=refresh);refresh();
    }).catch(()=>{if(el.isConnected)el.innerHTML='<h3>Nordic landscape</h3><p>Additional source data unavailable; annual WDI context remains above.</p>';});
  };
})();
