// Illustrative one-year portfolio mechanics. Assumptions are not estimated or regulatory risk weights.
const stressSegments=[
 ['Residential mortgage',45,1,20,35,.30,.40,.15,.20,.10,.8],
 ['Unsecured household',25,3,65,75,.45,.90,.25,.05,.10,.15],
 ['SME / corporate',20,2.5,45,85,.35,.30,.60,.10,.50,.3],
 ['Commercial real estate',10,2,35,80,.70,.20,.50,.60,.40,.7]
];
// Rate increase (pp), unemployment increase (pp), GDP fall (%), house price fall (%), corporate revenue fall (%), PD overlay (pp), LGD overlay (pp), EAD growth (%).
const stressNames=['Interest rate ↑ (pp)','Unemployment ↑ (pp)','GDP decline (%)','Housing price decline (%)','Corporate revenue decline (%)','Direct PD overlay (pp)','Direct LGD overlay (pp)','EAD growth (%)'];
const stressBounds=[20,20,30,60,60,100,100,100];
const stressPresets={baseline:[0,0,0,0,0,0,0,0],adverse:[2,2,3,10,10,0,0,0],severe:[4,5,7,25,20,1,5,5]};
const stressState={shock:stressPresets.adverse.slice(),preset:'adverse',weights:stressSegments.map(x=>x[1]),ead:1000,capital:100,ppop:20,buffer:12,seed:20261209};
function stressCalc(s,shocks){
 const weights=s.weights.map(x=>x/s.weights.reduce((a,b)=>a+b,0));
 const [rate,u,g,h,rev,pdAdd,lgdAdd,eadGrowth]=shocks;
 const clamp=x=>Math.max(0,Math.min(100,x));
 const rows=stressSegments.map((p,i)=>{
   const [, ,pd0,lgd0,rwa,rC,uC,gC,hC,revC,coll]=p;
   const pd=clamp(pd0+rC*rate+uC*u+gC*g+hC*h+revC*rev+pdAdd);
   const lgd=clamp(lgd0+coll*h+lgdAdd);
   const ead=s.ead*weights[i]*(1+eadGrowth/100);
   return {pd,lgd,ead,loss:ead*pd*lgd/10000,rwa:ead*rwa/100};
 });
 const sum=k=>rows.reduce((a,b)=>a+b[k],0);
 const loss=sum('loss'),rwa=sum('rwa'),endCapital=s.capital+s.ppop-loss,ratio=100*endCapital/rwa;
 return {rows,loss,rwa,endCapital,ratio,headroom:endCapital-s.buffer*rwa/100,hhi:10000*weights.reduce((a,b)=>a+b*b,0)};
}
function stressScale(shock,k){return shock.map((v,i)=>Math.min(stressBounds[i],v*k));}
function stressReverse(s){
 const base=stressCalc(s,stressScale(s.shock,0));
 if(base.headroom<=0)return {scale:0,ratio:base.ratio};
 const max=stressCalc(s,stressScale(s.shock,10));
 if(max.headroom>0)return null;
 let lo=0,hi=10;
 for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(stressCalc(s,stressScale(s.shock,mid)).headroom<=0)hi=mid;else lo=mid;}
 return {scale:hi,ratio:stressCalc(s,stressScale(s.shock,hi)).ratio};
}
function stressMonte(s){
 let state=s.seed>>>0;const values=[];let breaches=0;
 for(let i=0;i<1000;i++){
   state=(Math.imul(1664525,state)+1013904223)>>>0;
   const k=.75+.5*state/4294967296;
   const result=stressCalc(s,stressScale(s.shock,k));values.push(result.loss);if(result.headroom<0)breaches++;
 }
 values.sort((a,b)=>a-b);
 return {p50:values[499],p95:values[949],breach:breaches/10};
}
function stressFmt(v,d=4){return v.toFixed(d);}
function renderStressLab(parent){
 const host=document.createElement('div');host.className='stress-lab';parent.append(host);
 const input=(key,label,value,min,max,step='any')=>'<label>'+label+'<input id="st-'+key+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
 host.innerHTML='<h3>Multi-segment capital sensitivity · hypothetical one-year horizon</h3><p>Educational scenario, not bank data, a forecast, regulatory capital calculation or IFRS 9 ECL model. The quarterly IMF FSI above are empirical context only. All amounts in a consistent arbitrary currency, millions. Starting exposures are performing. No real portfolio or jurisdiction-specific requirements inferred.</p>'+
 '<form><label>Scenario<select id="st-preset">'+Object.keys(stressPresets).concat('custom').map(k=>'<option value="'+k+'">'+k+'</option>').join('')+'</select></label>'+stressNames.map((v,i)=>input('shock-'+i,v,stressState.shock[i],0,stressBounds[i])).join('')+'</form>'+
 '<form>'+input('ead','Initial EAD (m)',stressState.ead,1,1000000)+input('capital','Starting illustrative CET1-like capital (m)',stressState.capital,0,1000000)+input('ppop','One-year pre-loss profit (m)',stressState.ppop,-1000000,1000000)+input('buffer','Illustrative ratio threshold (%)',stressState.buffer,0,100)+input('seed','Monte Carlo seed (integer)',stressState.seed,0,4294967295,1)+'</form>'+
 '<form aria-label="Hypothetical portfolio mix">'+stressSegments.map((p,i)=>input('weight-'+i,p[0]+' relative EAD units',stressState.weights[i],0,1000000)).join('')+'</form><div id="st-results" role="status"></div>'+
 '<details><summary>Assumptions and methodology</summary><p>PD (%) = baseline + macro shocks × displayed PD coefficients + direct overlay; LGD (%) = baseline + housing decline × collateral sensitivity + overlay. Bound both at 0–100%. EAD grows uniformly. One-year simple EL = EAD × PD × LGD; this is an illustrative expected-loss proxy, not the complete prudential EL framework or IFRS 9 ECL (no staging, lifetime probabilities, survival, discounting, scenario weights or provision reconciliation). For this stylised capital bridge alone, the full modeled EL is treated as a one-year realized loss against starting capital and assumed pre-loss profit, without existing allowances, taxes, distributions or other adjustments. RWA proxy = EAD × fixed illustrative density: no regulatory formula, migration, floors, market/operational risk or capital deductions. Ratio = ending capital / RWA proxy. Negative capital is retained. Headroom is ending capital less the selected percentage of RWA proxy; it is not a supervisory buffer requirement. HHI uses squared normalized exposure weights × 10,000.</p><p>Reverse stress increases the selected nonnegative shock vector by a common factor between 0 and 10, with individual shocks capped at their input limits. Finds first zero or negative headroom by bisection. If already at/below threshold, factor 0; if not reached in range, no crossing shown. All effects are monotone in this direction by construction. Monte Carlo uses 1,000 uniform common severity draws on [0.75,1.25), generated by a 32-bit LCG (a=1664525, c=1013904223, modulus 2^32), seed editable. Nearest-rank median and 95th percentile; breach frequency is share strictly below threshold. Distribution is arbitrary, with perfect common severity correlation, not estimated scenario probabilities or VaR.</p>'+
 '<div class="scroll"><table><caption>Assumed segment parameters · PD coefficients in percentage points per unit shock</caption><thead><tr><th>Segment</th><th>Base PD %</th><th>Base LGD %</th><th>RWA density %</th><th>Rate</th><th>Unemployment</th><th>GDP</th><th>Housing</th><th>Revenue</th><th>LGD housing</th></tr></thead><tbody>'+stressSegments.map(p=>'<tr><th scope="row">'+p[0]+'</th>'+p.slice(2).map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>';
 const get=k=>host.querySelector('#st-'+k);
 get('preset').value=stressState.preset;
 function update(){
   stressState.shock=stressNames.map((_,i)=>get('shock-'+i).valueAsNumber);
   for(const k of ['ead','capital','ppop','buffer','seed'])stressState[k]=get(k).valueAsNumber;
   stressState.weights=stressSegments.map((_,i)=>get('weight-'+i).valueAsNumber);
   const out=get('results');
   if(!Array.from(host.querySelectorAll('input')).every(i=>Number.isFinite(i.valueAsNumber)&&i.checkValidity())||!Number.isInteger(stressState.seed)||stressState.weights.reduce((a,b)=>a+b,0)<=0){
     out.innerHTML='<p data-st-error>Invalid scenario: use finite in-range inputs and nonzero total exposure weights.</p>';return;
   }
   const base=stressCalc(stressState,stressPresets.baseline),selected=stressCalc(stressState,stressState.shock);
   const all=[['Baseline',base],['Adverse',stressCalc(stressState,stressPresets.adverse)],['Severe adverse',stressCalc(stressState,stressPresets.severe)],['Selected',selected]];
   const rev=stressReverse(stressState),mc=stressMonte(stressState);
   out.innerHTML='<p>Concentration HHI: <strong data-st-hhi>'+stressFmt(selected.hhi)+'</strong></p><div class="scroll"><table class="st-summary"><caption>One-year expected-loss and capital bridge (amounts m; ratio %)</caption><thead><tr><th>Case</th><th>EL proxy</th><th>RWA proxy</th><th>Ending capital</th><th>Capital ratio</th><th>Headroom</th></tr></thead><tbody>'+all.map(([n,r])=>'<tr><th scope="row">'+n+'</th>'+['loss','rwa','endCapital','ratio','headroom'].map(k=>'<td class="'+(k==='headroom'&&r[k]<0?'sector-shortfall':'')+'">'+stressFmt(r[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
     '<div class="scroll"><table class="st-segments"><caption>Selected segment bridge</caption><thead><tr><th>Segment</th><th>EAD m</th><th>PD %</th><th>LGD %</th><th>EL m</th><th>RWA m</th></tr></thead><tbody>'+selected.rows.map((r,i)=>'<tr><th scope="row">'+stressSegments[i][0]+'</th>'+['ead','pd','lgd','loss','rwa'].map(k=>'<td>'+stressFmt(r[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
     '<p>Reverse stress: <strong data-st-reverse>'+(rev?stressFmt(rev.scale)+'×':'Not reached within 0–10×')+'</strong>'+(rev?' · threshold ratio '+stressFmt(rev.ratio)+'%':'')+'.</p><p>Illustrative Monte Carlo loss median <strong data-st-p50>'+stressFmt(mc.p50)+'</strong>m · 95th percentile <strong data-st-p95>'+stressFmt(mc.p95)+'</strong>m · threshold-breach frequency <strong data-st-breach>'+stressFmt(mc.breach,1)+'</strong>%.</p>';
 }
 get('preset').addEventListener('change',()=>{const p=get('preset').value;stressState.preset=p;if(stressPresets[p])stressPresets[p].forEach((x,i)=>get('shock-'+i).value=x);update();});
 for(let i=0;i<stressNames.length;i++)get('shock-'+i).addEventListener('input',()=>{stressState.preset='custom';get('preset').value='custom';});
 for(const f of host.querySelectorAll('form')){f.addEventListener('input',update);f.addEventListener('submit',e=>e.preventDefault());}
 update();
}
