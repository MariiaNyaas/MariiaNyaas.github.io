// Sector context from Eurostat; scenario weights and corporate profiles are independent hypothetical inputs.
const sectorDataURL=new URL('sector-sbs-2024.json',document.currentScript.src);
let sectorRequest;
const sectorProfiles=[
 // name, EAD units, debt/revenue, interest %, annual principal/debt, variable/turnover, fixed/revenue, household sensitivity, energy sensitivity, refinancing fraction
 ['Commercial real estate',30,1.80,5,.05,.24,.40,.30,.13,.50],
 ['Construction',20,1.10,6,.06,.62,.18,.65,.16,.70],
 ['Consumer retail and hospitality',20,.65,6,.08,.64,.22,1.30,.20,.70],
 ['Energy-intensive manufacturing',15,1.00,5,.06,.65,.19,.40,.55,.60],
 ['Other manufacturing',10,.70,5,.10,.58,.21,.45,.22,.60],
 ['Other business services',5,.45,5,.12,.45,.35,.60,.08,.50],
];
const sectorState={household:10,rate:2,energy:15,size:'sme',selected:0,weights:sectorProfiles.map(r=>r[1])};
function sectorModel(p,household,rate,energy,size){
 const [, ,debtRatio,r,amort,variable,fixed,sensitivity,energyShare,reprice]=p;
 const small=size==='sme';
 const revenue=100*(1-household/100*sensitivity*(small?1.15:1));
 const cost=variable*revenue*(1+energy/100*energyShare)+100*(fixed+(small?.02:0));
 const earnings=revenue-cost;
 const debt=100*debtRatio*(small?1.15:1);
 const interest=debt*(r+(small?1:0)+rate*reprice)/100;
 const principal=debt*amort;
 return {revenue,earnings,margin:100*earnings/revenue,debt,interest,principal,leverage:earnings>0?debt/earnings:null,icr:earnings/interest,dscr:earnings/(interest+principal)};
}
function sectorN(v,d=2){return v===null?'—':v.toFixed(d);}
function sectorFlag(v){return v.value===null?(v.flag?'— ('+v.flag.replace('|','')+')':'—'):sectorN(v.value);}
function renderSectorLab(parent,markets){
 const host=document.createElement('div');host.className='sector-lab';parent.append(host);
 host.innerHTML='<h3>Empirical sector context · Eurostat SBS 2024</h3><p>Selected business-economy activities by NACE Rev. 2, not banking exposures. Manufacturing subsectors overlap with manufacturing total; do not sum them. Real estate activities are not a measure of commercial-real-estate loans. Trade and hospitality provide consumption-sensitive context; paper, non-metallic mineral products and basic metals are illustrative energy-sensitive industries, not a comprehensive energy classification.</p><p><a href="https://doi.org/10.2908/SBS_SC_OVW">Eurostat SBS_SC_OVW</a> · <a href="source-qa/eurostat-sbs-2024.raw.json">Raw source extract</a> · <a href="sector-sbs-2024.json">Processed extract</a></p><div class="sector-empirical" role="status">Loading sector context…</div>'+
 '<h3>Hypothetical corporate balance-sheet sensitivity</h3><p>Six mutually exclusive illustrative bank segments, not estimates of Nordic bank exposure or firm defaults. Selected business size is a hypothetical vulnerability profile, not a legal SME definition. All representative firms start at revenue 100 arbitrary currency units; EAD weights are independently hypothetical.</p>'+
 '<form class="sector-shocks"><label>Household consumption decline (%)<input id="sector-household" type="number" min="0" max="50" step="1" value="'+sectorState.household+'"></label><label>Interest-rate increase (pp)<input id="sector-rate" type="number" min="0" max="20" step=".5" value="'+sectorState.rate+'"></label><label>Energy input cost increase (%)<input id="sector-energy" type="number" min="0" max="100" step="1" value="'+sectorState.energy+'"></label><label>Firm profile<select id="sector-size"><option value="sme">Illustrative smaller firm</option><option value="large">Illustrative larger firm</option></select></label></form>'+
 '<form class="sector-weights" aria-label="Hypothetical EAD weights">'+sectorProfiles.map((p,i)=>'<label>'+p[0]+' EAD units<input id="sector-weight-'+i+'" type="number" min="0" max="1000000" step="any" value="'+sectorState.weights[i]+'"></label>').join('')+'</form>'+
 '<div id="sector-results" role="status"></div><form><label>Sector for rate × consumption sensitivity<select id="sector-selected">'+sectorProfiles.map((p,i)=>'<option value="'+i+'">'+p[0]+'</option>').join('')+'</select></label></form><div id="sector-matrix"></div>'+
 '<details><summary>Scenario equations and assumptions</summary><p>R = 100 × (1 − household decline × consumer elasticity × size multiplier). Variable costs = baseline variable share × R × (1 + energy-cost shock × energy share); fixed costs remain at baseline. Smaller firms have a 1.15× demand elasticity and debt, +2 units fixed costs and +1 pp baseline interest. Earnings are a simplified EBITDA proxy (no tax, working-capital, rent accounting, investment or depreciation adjustments). Margin = earnings / R. Debt / positive earnings is undefined when earnings ≤ 0. Interest = debt × (base rate + repricing fraction × rate shock). Principal = debt × annual amortisation fraction. ICR = earnings / interest; service coverage = earnings / (interest + principal), not true cash-flow DSCR. Coverage below 1 is an illustrative shortfall signal, not a PD or default forecast. HHI = sum of squared normalised EAD weights × 10,000. Only the hypothetical segment weights determine HHI; EAD-weighted shortfall share classifies entire representative segments, not borrowers.</p>'+
 '<div class="scroll"><table><caption>Large-firm assumptions (fractions unless specified)</caption><thead><tr><th>Segment</th><th>Debt/revenue</th><th>Base rate (%)</th><th>Principal/debt</th><th>Variable costs/revenue</th><th>Fixed costs / baseline revenue</th><th>Demand elasticity</th><th>Energy share</th><th>Repricing fraction</th></tr></thead><tbody>'+sectorProfiles.map(p=>'<tr><th scope="row">'+p[0]+'</th>'+p.slice(2).map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>';
 const empirical=host.querySelector('.sector-empirical');
 sectorRequest??=fetch(sectorDataURL).then(r=>{if(!r.ok)throw Error('Source unavailable');return r.json();}).catch(e=>{sectorRequest=null;throw e;});
 sectorRequest.then(data=>{
   if(!host.isConnected)return;
   const rows=data.rows.filter(r=>markets.includes(r.market));
   const coverage=rows.filter(r=>r.total.EMP_NR.value>0&&Object.values(r.employment_under250).every(v=>v.value!==null)).length;
   empirical.innerHTML='<p>Fixed period 2024; selected markets apply, annual date filters do not. Source updated '+data.source_updated.slice(0,10)+', retrieved '+data.retrieved+'. Original selected API cube: '+data.raw_coverage.observed+'/'+data.raw_coverage.expected+' numerical cells, '+data.raw_coverage.confidential+' confidential. Employment-size proxy coverage: '+coverage+'/'+rows.length+' displayed country-sector rows.</p>'+
   '<div class="scroll"><table class="sector-sbs"><caption>Business statistics · selected markets</caption><thead><tr><th>Market / NACE</th><th>Enterprises (n)</th><th>Employment (persons)</th><th>Turnover (€m)</th><th>Gross operating surplus (€m)</th><th>Gross operating rate (%)</th><th>Employment in firms &lt;250 persons (%)</th></tr></thead><tbody>'+
   rows.map(r=>{const t=r.total,parts=Object.values(r.employment_under250),complete=parts.every(v=>v.value!==null)&&t.EMP_NR.value>0;const share=complete?100*parts.reduce((s,v)=>s+v.value,0)/t.EMP_NR.value:null;
       return '<tr data-market="'+r.market+'" data-sector="'+r.sector+'"><th scope="row">'+r.market+' · '+r.sector+' '+data.labels[r.sector]+'</th>'+['ENT_NR','EMP_NR','NETTUR_MEUR','GOS_MEUR','GOR_PC'].map(k=>'<td>'+sectorFlag(t[k])+'</td>').join('')+'<td>'+sectorN(share)+(share===null&&parts.some(v=>v.flag)?' (C)':'')+'</td></tr>'}).join('')+
   '</tbody></table></div><p>Employment-size share sums non-overlapping 0–9, 10–19, 20–49 and 50–249 persons-employed size classes and divides by sector total employment, only when all components are available. Not a statutory SME definition. Gross operating rate is the published SBS ratio, not interest coverage. C = confidential; — = unavailable; no imputation. These data do not contain bank sector exposures, leverage or loan performance.</p>';
 }).catch(()=>{if(host.isConnected)empirical.textContent='Eurostat data could not load.';});
 const get=id=>host.querySelector('#sector-'+id);
 get('size').value=sectorState.size;get('selected').value=sectorState.selected;
 function render(){
   const limits={household:50,rate:20,energy:100};
   for(const k of Object.keys(limits))sectorState[k]=get(k).valueAsNumber;
   sectorState.size=get('size').value;sectorState.selected=Number(get('selected').value);
   sectorState.weights=sectorProfiles.map((_,i)=>get('weight-'+i).valueAsNumber);
   const total=sectorState.weights.reduce((s,v)=>s+v,0);
   if(Object.entries(limits).some(([k,max])=>!Number.isFinite(sectorState[k])||sectorState[k]<0||sectorState[k]>max)||sectorState.weights.some(v=>!Number.isFinite(v)||v<0||v>1000000)||!(total>0)){
     get('results').innerHTML='<p data-sector-error>Enter finite shocks and nonnegative EAD weights with a positive total.</p>';get('matrix').innerHTML='';return;
   }
   const weights=sectorState.weights.map(v=>v/total),hhi=10000*weights.reduce((s,v)=>s+v*v,0);
   const base=sectorProfiles.map(p=>sectorModel(p,0,0,0,sectorState.size)),stress=sectorProfiles.map(p=>sectorModel(p,sectorState.household,sectorState.rate,sectorState.energy,sectorState.size));
   const share=(models,key)=>100*models.reduce((s,r,i)=>s+(r[key]<1?weights[i]:0),0);
   const cell=v=>'<td class="'+(v<1?'sector-shortfall':'sector-covered')+'">'+sectorN(v)+'</td>';
   get('results').innerHTML='<p>HHI <strong data-sector-hhi>'+sectorN(hhi)+'</strong> / 10,000 · Effective number of segments <strong data-sector-effective>'+sectorN(10000/hhi)+'</strong> · EAD-weighted service-coverage shortfall: baseline <strong data-sector-base-shortfall>'+sectorN(share(base,'dscr'))+'%</strong>, stress <strong data-sector-stress-shortfall>'+sectorN(share(stress,'dscr'))+'%</strong>.</p>'+
   '<div class="scroll"><table class="sector-stress"><caption>Sector sensitivity · ratios in multiples, margins and shares in %</caption><thead><tr><th>Segment</th><th>EAD share</th><th>Stress revenue</th><th>Base margin</th><th>Stress margin</th><th>Debt / earnings (stress)</th><th>Base ICR</th><th>Stress ICR</th><th>Base service coverage</th><th>Stress service coverage</th></tr></thead><tbody>'+
    stress.map((r,i)=>'<tr><th scope="row">'+sectorProfiles[i][0]+'</th>'+[weights[i]*100,r.revenue,base[i].margin,r.margin,r.leverage].map(v=>'<td>'+sectorN(v)+'</td>').join('')+cell(base[i].icr)+cell(r.icr)+cell(base[i].dscr)+cell(r.dscr)+'</tr>').join('')+'</tbody></table></div>';
   get('matrix').innerHTML='<h4>Rate × household consumption sensitivity · service coverage (×)</h4><p>Energy shock and firm size held at selected values. Highlighted shortfalls are below 1×; rates and consumption shocks are independent assumptions.</p><div class="scroll"><table class="sector-matrix"><thead><tr><th>Consumption decline / rate shock</th>'+[0,1,2,4,6].map(v=>'<th>'+v+' pp</th>').join('')+'</tr></thead><tbody>'+[0,5,10,20,30].map(h=>'<tr><th scope="row">'+h+'%</th>'+[0,1,2,4,6].map(r=>cell(sectorModel(sectorProfiles[sectorState.selected],h,r,sectorState.energy,sectorState.size).dscr)).join('')+'</tr>').join('')+'</tbody></table></div>';
 }
 for(const form of host.querySelectorAll('form')){form.addEventListener('input',render);form.addEventListener('submit',e=>e.preventDefault());}
 render();
}
