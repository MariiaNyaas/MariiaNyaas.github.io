// Official macro environmental context and a separate hypothetical firm transmission model.
const esgDataURL=new URL('esg-2023-24.json',document.currentScript.src);
let esgRequest;
const esgProfiles=[
 ['Energy-intensive manufacturing',100,65,10,25000,50,60,2,5],
 ['Commercial real estate',100,67,6,5000,120,130,1.5,4],
 ['Consumer services',100,74,3,1500,40,35,3,6]
];
// revenue, non-energy operating costs, energy costs (EUR m), model-priced tonnes, debt/EAD (m), collateral (m), baseline PD (%), debt rate (%)
const esgFields=[
 ['energy','Energy input price increase (%) · excludes incremental carbon charge',30,0,300],
 ['carbon','Incremental carbon price (€/tonne CO₂)',50,0,1000],
 ['pass','Share of incremental operating cost passed to customers (%)',30,0,100],
 ['capex','One-time transition investment (€m)',10,0,100],
 ['finance','Debt-financed share of investment (%)',50,0,100],
 ['haircut','Collateral value haircut (%)',20,0,100],
 ['rate','Interest rate increase (pp)',2,0,20]
];
const esgState={year:2023,profile:0,...Object.fromEntries(esgFields.map(([k,,v])=>[k,v]))};
function esgCalc(p,s){
 const [,baseRevenue,other,energy,tonnes,debt,collateral,pd0,r0]=p;
 const energyCost=energy*s.energy/100;
 const carbonCost=tonnes*s.carbon/1000000;
 const passThrough=(energyCost+carbonCost)*s.pass/100;
 const revenue=baseRevenue+passThrough;
 const earnings=revenue-other-energy-energyCost-carbonCost;
 const margin=100*earnings/revenue;
 const debtNew=debt+s.capex*s.finance/100;
 const cashCapex=s.capex*(1-s.finance/100);
 const interest=debtNew*(r0+s.rate)/100;
 const debtService=interest+.1*debtNew;
 const coverage=earnings/debtService;
 const cashCoverage=(earnings-cashCapex)/debtService;
 const collateralNew=collateral*(1-s.haircut/100);
 const lgd=Math.max(0,Math.min(100,100*(1-.7*collateralNew/debtNew)));
 const baseMargin=100*(baseRevenue-other-energy)/baseRevenue;
 const baseCoverage=(baseRevenue-other-energy)/(debt*(r0/100+.1));
 const pd=Math.max(0,Math.min(100,pd0+.2*Math.max(0,baseMargin-margin)+2*Math.max(0,baseCoverage-cashCoverage)));
 return {revenue,energyCost,carbonCost,passThrough,earnings,margin,debtNew,cashCapex,interest,debtService,coverage,cashCoverage,collateralNew,pd,lgd,el:debtNew*pd*lgd/10000};
}
function esgFmt(v,d=4){return v===null?'—':v.toFixed(d)}
function esgCell(v){return esgFmt(v.value)+(v.flag?' ('+v.flag+')':'')}
function esgDivide(n,d){return n.value===null||d.value===null||d.value<=0?null:n.value/d.value}
function renderESGLab(parent,markets){
 const host=document.createElement('div');host.className='esg-lab';parent.append(host);
 host.innerHTML='<h3>Environmental economic accounts · Eurostat</h3><p>Resident economic activities by NACE Rev. 2, not bank exposures or borrower-level emissions. Net domestic energy use includes non-energy uses and transformation losses; CO₂ is the published air-emissions-account measure, not verified EU ETS liability or all greenhouse gases. Intensity uses same-year nominal GVA (current €m), so price changes and sector composition affect comparisons. Manufacturing subsectors overlap with C; do not sum them. No inference of credit ratings from these statistics.</p>'+
 '<p><a href="https://doi.org/10.2908/ENV_AC_PEFA04">PEFA energy accounts</a> · <a href="https://doi.org/10.2908/ENV_AC_AINAH_R2">Air emissions accounts</a> · <a href="https://doi.org/10.2908/NAMA_10_A64">National accounts GVA</a> · <a href="esg-2023-24.json">Processed data and API links</a> · <a href="source-qa/eurostat-pefa-2023-24.raw.json">Energy extract</a> · <a href="source-qa/eurostat-co2-2023-24.raw.json">CO₂ extract</a> · <a href="source-qa/eurostat-gva-2023-24.raw.json">GVA extract</a></p>'+
 '<form><label>Environmental accounts year<select id="esg-year"><option>2023</option><option>2024</option></select></label></form><div id="esg-empirical" role="status">Loading environment data…</div>'+
 '<h3>Hypothetical transition-to-credit sensitivity</h3><p>Illustrative representative firms, not actual portfolios. All amounts in €m unless explicitly stated. Baseline energy costs, carbon-priced tonnes, debt/EAD and collateral are assumed, not inferred from national accounts. Carbon charge is an additional scenario price, not actual allowance price, coverage or exposure; energy shock excludes the incremental charge to avoid double counting. No ESG score.</p>'+
 '<form><label>Illustrative sector<select id="esg-profile">'+esgProfiles.map((p,i)=>'<option value="'+i+'">'+p[0]+'</option>').join('')+'</select></label>'+
 esgFields.map(([k,l,,min,max])=>'<label>'+l+'<input id="esg-'+k+'" type="number" step="any" min="'+min+'" max="'+max+'" value="'+esgState[k]+'"></label>').join('')+'</form><div id="esg-results" role="status"></div>'+
 '<details><summary>Assumptions and equations</summary><p>Additional energy cost = baseline energy cost × price increase; additional carbon cost = model-priced tonnes × price increment / 1,000,000. Revenue increases by the assumed cost pass-through (constant volumes); earnings proxy = revenue less unchanged non-energy costs, base and incremental energy and incremental carbon costs. Margin = earnings / revenue. Investment is one-time capital expenditure (not subtracted from earnings); debt-financed portion increases debt/EAD and remaining amount reduces available cash in the cash-coverage proxy. Interest applies to full debt for one year; principal = 10% of debt. Service-coverage proxy = earnings / (interest + principal); cash-coverage proxy subtracts cash-funded capex from earnings. No tax, working capital, volume reaction, cash balance or refinancing structure.</p>'+
 '<p>Hypothetical PD sensitivity adds 0.2 percentage points per positive margin decline (pp) plus 2 pp per positive decrease in cash-coverage multiple relative to baseline, bounded 0–100%. Hypothetical LGD proxy = max(0, 1 − 0.70 × post-haircut collateral / total debt), bounded 0–1. No unsecured recovery, seniority, time-to-recovery or correlation model. EL proxy = PD × LGD × EAD, not IFRS 9 ECL or prudential capital model. Coefficients are illustrative and not validated estimates. Concrete credit assessments require borrower financials, actual emissions obligations and collateral valuations.</p>'+
 '<div class="scroll"><table><caption>Disclosed illustrative assumptions</caption><thead><tr><th>Sector</th><th>Revenue €m</th><th>Non-energy costs €m</th><th>Energy costs €m</th><th>Carbon-priced tonnes</th><th>Debt/EAD €m</th><th>Collateral €m</th><th>Baseline PD %</th><th>Base interest %</th></tr></thead><tbody>'+esgProfiles.map(p=>'<tr><th scope="row">'+p[0]+'</th>'+p.slice(1).map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>';
 const get=k=>host.querySelector('#esg-'+k);
 get('year').value=esgState.year;get('profile').value=esgState.profile;
 esgRequest??=fetch(esgDataURL).then(r=>{if(!r.ok)throw Error('ESG extract unavailable');return r.json()}).catch(e=>{esgRequest=null;throw e});
 function empirical(){
   esgState.year=Number(get('year').value);
   esgRequest.then(data=>{
     if(!host.isConnected)return;
     const rows=data.rows.filter(r=>markets.includes(r.market)&&r.year===esgState.year);
     const coverage=key=>rows.filter(r=>r[key].value!==null).length;
     const ratios=key=>rows.filter(r=>esgDivide(r[key],r.gva)!==null).length;
     get('empirical').innerHTML='<p>Selected period '+esgState.year+' · market pair filters apply; annual WDI date filters do not. Coverage (of '+rows.length+'): energy '+coverage('energy')+', CO₂ '+coverage('co2')+', GVA '+coverage('gva')+', energy intensity '+ratios('energy')+', CO₂ intensity '+ratios('co2')+'. Retrieved '+data.retrieved+'. Source cube coverage and update dates: '+Object.values(data.sources).map(s=>s.dataset+' '+s.observed+'/'+s.expected+' ('+s.updated.slice(0,10)+')').join(' · ')+'.</p>'+
     '<div class="scroll"><table class="esg-emp-table"><caption>Observed macro indicators · — indicates unavailable</caption><thead><tr><th>Market / activity</th><th>Energy use (TJ)</th><th>CO₂ (tonnes)</th><th>GVA (€m)</th><th>Energy/GVA (TJ/€m)</th><th>CO₂/GVA (t/€m)</th></tr></thead><tbody>'+
       rows.map(r=>'<tr data-esg-market="'+r.market+'" data-esg-sector="'+r.sector+'"><th scope="row">'+r.market+' · '+r.sector+' '+data.labels[r.sector]+'</th>'+['energy','co2','gva'].map(k=>'<td>'+esgCell(r[k])+'</td>').join('')+'<td>'+esgFmt(esgDivide(r.energy,r.gva))+'</td><td>'+esgFmt(esgDivide(r.co2,r.gva))+'</td></tr>').join('')+'</tbody></table></div><p>2024 PEFA is available for Norway only in this source release; 2023 has all selected countries. Missing numerator or denominator leaves intensity missing; no interpolation or annual splicing.</p>';
   }).catch(()=>{if(host.isConnected)get('empirical').textContent='Environmental source data unavailable.'});
 }
 const labels={revenue:'Revenue',energyCost:'Incremental energy costs',carbonCost:'Incremental carbon costs',passThrough:'Cost pass-through',earnings:'Earnings proxy',margin:'Operating margin (%)',debtNew:'Debt / EAD',cashCapex:'Cash-funded capex',interest:'Interest',debtService:'Total debt service',coverage:'Service coverage (×)',cashCoverage:'Cash coverage after capex (×)',collateralNew:'Collateral value',pd:'Illustrative PD (%)',lgd:'Illustrative LGD (%)',el:'One-year EL proxy'};
 function update(){
   esgState.profile=Number(get('profile').value);
   for(const [k] of esgFields)esgState[k]=get(k).valueAsNumber;
   if(esgFields.some(([k,,,min,max])=>!Number.isFinite(esgState[k])||esgState[k]<min||esgState[k]>max)){
     get('results').innerHTML='<p data-esg-error>Enter valid scenario inputs in the stated ranges.</p>';return;
   }
   const p=esgProfiles[esgState.profile],zero=Object.fromEntries(esgFields.map(([k])=>[k,0])),base=esgCalc(p,zero),stress=esgCalc(p,esgState);
   get('results').innerHTML='<div class="scroll"><table class="esg-results-table"><caption>Baseline vs combined scenario · amounts €m except ratios and percentages</caption><thead><tr><th>Measure</th><th>Baseline</th><th>Stress</th><th>Change (pp for %)</th></tr></thead><tbody>'+
     Object.entries(labels).map(([k,l])=>'<tr data-esg-key="'+k+'"><th scope="row">'+l+'</th><td>'+esgFmt(base[k])+'</td><td>'+esgFmt(stress[k])+'</td><td>'+esgFmt(stress[k]-base[k])+'</td></tr>').join('')+'</tbody></table></div>';
 }
 get('year').addEventListener('change',empirical);
 host.querySelectorAll('form')[1].addEventListener('input',update);
 for(const form of host.querySelectorAll('form'))form.addEventListener('submit',e=>e.preventDefault());
 empirical();update();
}
