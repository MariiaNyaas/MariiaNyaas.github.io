'use strict';
(()=>{
const COUNTRIES=[['NOR','Norway','🇳🇴'],['SWE','Sweden','🇸🇪'],['DNK','Denmark','🇩🇰'],['FIN','Finland','🇫🇮'],['ISL','Iceland','🇮🇸']];
const FACTORS=[['unemployment','SL.UEM.TOTL.ZS','Unemployment'],['inflation','FP.CPI.TOTL.ZG','CPI inflation'],['gdp','NY.GDP.MKTP.KD.ZG','GDP growth'],['credit','FS.AST.PRVT.GD.ZS','Private credit / GDP'],['npl','FB.AST.NPER.ZS','Bank NPL'],['capital','FB.BNK.CAPA.ZS','Bank capital / assets']];
const clamp=x=>Math.max(0,Math.min(100,x));const fmt=x=>x==null?'—':Number(x).toFixed(1);
function factorScore(k,v){if(v==null)return null;return {unemployment:clamp((v-2)/10*100),inflation:clamp(Math.abs(v)/12*100),gdp:clamp(-v/8*100),credit:clamp((v-40)/160*100),npl:clamp(v/15*100),capital:clamp((8-v)/8*100)}[k]}
function composite(r){const vals=FACTORS.map(([k])=>factorScore(k,r?.[k]?.value)).filter(x=>x!=null);return {n:vals.length,score:vals.length>=4?vals.reduce((a,b)=>a+b,0)/vals.length:null}}
window.NordicModel={COUNTRIES,FACTORS,clamp,factorScore,composite};
const backup={"checked_at":"2026-12-26T11:40:00+00:00","countries":{"DNK":{"capital":{"indicator":"FB.BNK.CAPA.ZS","source":"World Bank Indicators API","value":5.316206,"year":"2025"},"credit":{"indicator":"FS.AST.PRVT.GD.ZS","source":"World Bank Indicators API","value":141.230899,"year":"2024"},"gdp":{"indicator":"NY.GDP.MKTP.KD.ZG","source":"World Bank Indicators API","value":3.454421,"year":"2025"},"inflation":{"indicator":"FP.CPI.TOTL.ZG","source":"World Bank Indicators API","value":1.890061,"year":"2025"},"npl":{"indicator":"FB.AST.NPER.ZS","source":"World Bank Indicators API","value":1.47148,"year":"2025"},"unemployment":{"indicator":"SL.UEM.TOTL.ZS","source":"World Bank Indicators API","value":5.529,"year":"2025"}},"FIN":{"capital":{"indicator":"FB.BNK.CAPA.ZS","source":"World Bank Indicators API","value":6.341385,"year":"2025"},"credit":{"indicator":"FS.AST.PRVT.GD.ZS","source":"World Bank Indicators API","value":91.971784,"year":"2024"},"gdp":{"indicator":"NY.GDP.MKTP.KD.ZG","source":"World Bank Indicators API","value":0.842841,"year":"2025"},"inflation":{"indicator":"FP.CPI.TOTL.ZG","source":"World Bank Indicators API","value":0.332787,"year":"2025"},"npl":{"indicator":"FB.AST.NPER.ZS","source":"World Bank Indicators API","value":1.41371,"year":"2025"},"unemployment":{"indicator":"SL.UEM.TOTL.ZS","source":"World Bank Indicators API","value":9.461,"year":"2025"}},"ISL":{"capital":{"indicator":"FB.BNK.CAPA.ZS","source":"World Bank Indicators API","value":12.983309,"year":"2025"},"credit":{"indicator":"FS.AST.PRVT.GD.ZS","source":"World Bank Indicators API","value":88.905484,"year":"2025"},"gdp":{"indicator":"NY.GDP.MKTP.KD.ZG","source":"World Bank Indicators API","value":1.085722,"year":"2025"},"inflation":{"indicator":"FP.CPI.TOTL.ZG","source":"World Bank Indicators API","value":4.090851,"year":"2025"},"npl":{"indicator":"FB.AST.NPER.ZS","source":"World Bank Indicators API","value":1.561314,"year":"2025"},"unemployment":{"indicator":"SL.UEM.TOTL.ZS","source":"World Bank Indicators API","value":3.625,"year":"2025"}},"NOR":{"capital":{"indicator":"FB.BNK.CAPA.ZS","source":"World Bank Indicators API","value":7.767857,"year":"2025"},"credit":{"indicator":"FS.AST.PRVT.GD.ZS","source":"World Bank Indicators API","value":125.770147,"year":"2025"},"gdp":{"indicator":"NY.GDP.MKTP.KD.ZG","source":"World Bank Indicators API","value":1.085282,"year":"2025"},"inflation":{"indicator":"FP.CPI.TOTL.ZG","source":"World Bank Indicators API","value":3.03967,"year":"2025"},"npl":{"indicator":"FB.AST.NPER.ZS","source":"World Bank Indicators API","value":0.448877,"year":"2025"},"unemployment":{"indicator":"SL.UEM.TOTL.ZS","source":"World Bank Indicators API","value":4.637,"year":"2025"}},"SWE":{"capital":{"indicator":"FB.BNK.CAPA.ZS","source":"World Bank Indicators API","value":5.828295,"year":"2025"},"credit":{"indicator":"FS.AST.PRVT.GD.ZS","source":"World Bank Indicators API","value":124.289268,"year":"2024"},"gdp":{"indicator":"NY.GDP.MKTP.KD.ZG","source":"World Bank Indicators API","value":1.396834,"year":"2025"},"inflation":{"indicator":"FP.CPI.TOTL.ZG","source":"World Bank Indicators API","value":0.679015,"year":"2025"},"npl":{"indicator":"FB.AST.NPER.ZS","source":"World Bank Indicators API","value":0.425544,"year":"2025"},"unemployment":{"indicator":"SL.UEM.TOTL.ZS","source":"World Bank Indicators API","value":8.694,"year":"2025"}}},"errors":[],"failed_series":0,"indicators":{"capital":"FB.BNK.CAPA.ZS","credit":"FS.AST.PRVT.GD.ZS","gdp":"NY.GDP.MKTP.KD.ZG","inflation":"FP.CPI.TOTL.ZG","npl":"FB.AST.NPER.ZS","unemployment":"SL.UEM.TOTL.ZS"},"last_success":"2026-12-26T11:40:00+00:00","methodology":"Latest non-null observations per country and series. Annual vintages vary. No imputation, no predictive claims.","source":"https://api.worldbank.org/v2/","status":"ok","successful_series":30};
let monitor,selected='NOR';
const labels={unemployment:'Unemployment',inflation:'CPI inflation',gdp:'Real GDP growth',credit:'Private credit / GDP',npl:'Non-performing loans',capital:'Capital / assets'};
const factors=Object.keys(labels);
const markets=Object.keys(countries);
function stress(c){
 const base=monitor.countries[c]||{},changed=JSON.parse(JSON.stringify(base));
 for(const [key,id] of [['unemployment','u'],['inflation','i']]){
  if(numbers(changed[key]?.value))changed[key].value+=+$(id).value;
 }
 const before=composite(base),after=composite(changed);
 return {c,base,changed,before:before.score,after:after.score,change:after.score==null?null:after.score-before.score,n:before.n};
}
function radar(row){
 const short=['Unemployment','Inflation','Credit','NPLs','Capital','GDP'];
 const order=['unemployment','inflation','credit','npl','capital','gdp'];
 const center=[186,149],pos=(j,r)=>[center[0]+Math.sin(j*Math.PI/3)*r,center[1]-Math.cos(j*Math.PI/3)*r];
 const vertices=(r)=>factors.map((k,j)=>pos(j,r).join(',')).join(' ');
 let plot='<svg viewBox="0 0 372 298" role="img" aria-label="Baseline and scenario factor scores for '+countries[selected]+'. Values are listed in the table below.">';
 for(let f=1;f<=5;f++)plot+='<polygon points="'+vertices(f*23)+'" fill="none" stroke="#b1cee437" stroke-width="1"/>';
 for(let j=0;j<6;j++){
  plot+=line(...center,...pos(j,115),'#d2deef36');
  const [x,y]=pos(j,140);
  plot+='<text x="'+x+'" y="'+(y+5)+'" text-anchor="middle" font-size="15" fill="#dae6f3">'+short[j]+'</text>';
 }
 for(const f of [20,60,100])plot+='<text x="180" y="'+(152-f*1.15)+'" text-anchor="end" font-size="13" fill="#a5b9cf">'+f+'</text>';
 for(const [data,color] of [[row.changed,gold],[row.base,blue]]){
  const pts=order.map((k,j)=>numbers(data[k]?.value)?pos(j,factorScore(k,data[k].value)*1.15):null);
  if(pts.every(Boolean))plot+='<polygon points="'+pts.map(p=>p.join(',')).join(' ')+'" fill="'+color+'" fill-opacity=".15" stroke="'+color+'" stroke-width="2.3" stroke-linejoin="round"/>';
  for(const p of pts.filter(Boolean))plot+=dot(...p,3.8,color,'stroke="#11263b" stroke-width="1.4"');
 }
 html('spider',plot+'</svg>');
}
function renderMonitor(){
 const u=+$('u').value,i=+$('i').value;
 for(const id of ['u','i']){set(id+'out','+'+(+$(id).value).toFixed(2)+' pp');$(id).setAttribute('aria-valuetext',$(id+'out').textContent);fill(id)}
 all('.presets button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.shocks===u+','+i)));
 const rows=markets.map(stress),row=rows.find(x=>x.c===selected);
 html('chosenName',country(selected));$('chosen').value=selected;

 const score=n=>numbers(n)?n.toFixed(1):'—';
 const change=n=>numbers(n)?(n>=0?'+':'')+n.toFixed(1):'—';
 const capped=rows.filter(x=>x.changed.unemployment?.value>=12).map(x=>countries[x.c]);
 set('sensitivity',rows.some(r=>r.n<6)?'Coverage varies. Scores exclude missing factors and require at least four observations. Check the source table before comparing markets.':capped.length?('The unemployment score reaches its ceiling at 12% in '+capped.join(' and ')+'. Further increases above that level leave this factor unchanged.'):u+i?'Each market has six observations. Within the linear range of the scales, equal shocks add the same number of points to each index.':'The bars show baseline scores. Choose a scenario to see the change in gold.');
 if(row.n>=4){
  const driver=factors.filter(k=>numbers(row.changed[k]?.value)).sort((x,y)=>factorScore(y,row.changed[y].value)-factorScore(x,row.changed[x].value))[0];
  const points=factorScore(driver,row.changed[driver].value)/row.n;
  set('driver',labels[driver]+' contributes the most to the '+(u+i?'scenario':'baseline')+' score in '+countries[selected]+', at '+points.toFixed(1)+' index points. '+row.n+'/6 factors observed.');
  html('insight',u+i?('The vulnerability score for '+countries[selected]+' is <b>'+score(row.before)+'</b> at baseline and <b>'+score(row.after)+'</b> under this scenario, out of 100.'):'At baseline, '+countries[selected]+' scores <b>'+score(row.before)+'</b> out of 100. Adjust either shock to compare the five markets.');
 }else{
  set('insight','Insufficient coverage for '+countries[selected]+'. Choose another market to compare scores.');
  set('driver',row.n+' of 6 observed factors. At least four are needed for a composite score.');
 }
 set('baseScore',score(row.before));set('shockScore',score(row.after));html('deltaScore',change(row.change)+'<small> pts</small>');radar(row);
 for(const x of rows){
  const el=$('rank'+x.c);
  el.setAttribute('aria-pressed',String(selected===x.c));
  el.setAttribute('aria-label',countries[x.c]+', baseline '+score(x.before)+', scenario '+score(x.after)+', change '+change(x.change)+' points');
  const bars=el.querySelectorAll('i');
  bars[0].style.width=(x.after??0)+'%';bars[1].style.width=(x.before??0)+'%';
  bars[1].style.background=x.change>=0?blue:gold;
  bars[0].style.background=x.change>=0?gold:blue;
  if(x.change<0){bars[0].style.width=x.before+'%';bars[1].style.width=x.after+'%'}
  const nums=el.querySelectorAll('.num');
  nums[0].textContent=score(x.before);nums[1].textContent=score(x.after);nums[2].textContent=change(x.change);
 }
 set('detailTitle',countries[selected]+' · Factor contributions');
 let t='<table><thead><tr>'+['Indicator','Year','Observed','Scenario','Baseline pts','Scenario pts'].map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>';
 for(const key of factors){
  const o=row.base[key]||{},c=row.changed[key]||{};
  const pts=obs=>row.n>=4&&numbers(obs.value)?(factorScore(key,obs.value)/row.n).toFixed(2):'—';
  t+='<tr><td>'+labels[key]+'</td><td>'+(o.year??'—')+'</td><td>'+pct(o.value)+'</td><td>'+pct(c.value)+'</td><td class="blue">'+pts(o)+'</td><td class="gold">'+pts(c)+'</td></tr>';
 }
 html('factorTable',t+'</tbody></table>');
 MonitorSections.sync({selected,u,i});
}
function scenario(u,i){$('u').value=u;$('i').value=i;renderMonitor()}
function monitorNotes(){
 showNotes('<h3>Nordic Financial Resilience Monitor</h3><p>The latest available annual observation is used for each market and factor. Each value carries its own reference year. Scheduled checks can detect revisions between annual releases.</p>'+
 '<h3>How to read the score</h3><p>The index averages available directional scores, each bounded between 0 and 100. At least four factors must be observed. The radar shows factor scores. The table divides each score by the number of observed factors to show its contribution.</p>'+
 '<p>Unemployment rises on a 2–12% scale, absolute CPI inflation on 0–12%, and GDP contraction on 0–8%. Positive GDP growth scores zero. Credit to GDP uses 40–200%, the NPL ratio 0–15%, and the capital-to-assets shortfall 0–8 percentage points below an illustrative 8% reference.</p>'+
 '<h3>Scenario limits</h3><p>Both shocks are added in percentage points to the original observations. GDP, outstanding credit, non-performing loans and capital stay fixed. Credit contraction is a separate flow scenario. The 8% reference is an assumption for accounting capital. It has no regulatory meaning. The results describe sensitivities and cannot predict a default or contagion.</p><p>Changes use unrounded values. Figures displayed to one decimal can differ slightly from the sum of rounded components.</p>'+
 '<p><a href="#model-governance">Methodology and model governance</a> · <a href="#validation">Validation register</a></p>');
 $('explain').querySelectorAll('a').forEach(el=>el.onclick=()=>$('notes').close());
}
function exportMonitor(){
 const rows=[['Country','Indicator','World Bank code','Year','Observed %','Scenario %','Baseline factor score','Scenario factor score','Baseline index','Scenario index','Unemployment shock pp','Inflation shock pp','Snapshot checked','Source status']];
 for(const c of markets){
  const r=stress(c);
  for(const key of factors){
   const raw=r.base[key]||{},adj=r.changed[key]||{};
   rows.push([countries[c],labels[key],raw.indicator,raw.year,raw.value,adj.value,factorScore(key,raw.value),factorScore(key,adj.value),r.before,r.after,$('u').value,$('i').value,monitor.checked_at,monitor.status]);
  }
 }
 saveCSV(rows,'Nordic_Resilience_Scenario.csv');
}
function validate(data){
 if(!Number.isFinite(Date.parse(data?.checked_at))||!data.countries)throw Error('Invalid release date');
 let count=0;
 for(const c of markets)for(const [k,indicator] of FACTORS){
  const obs=data.countries[c]?.[k];if(!obs)continue;
  if(obs.indicator!==indicator||!/^\d{4}$/.test(obs.year)||!numbers(obs.value))throw Error('Invalid source observation');
  count++;
 }
 if(!count)throw Error('Empty release');
 return data;
}
const coverage=d=>markets.reduce((n,c)=>n+factors.filter(k=>numbers(d.countries[c]?.[k]?.value)).length,0);
function accept(newData,old){
 return Date.parse(newData.checked_at)>=Date.parse(old.checked_at)&&coverage(newData)>=coverage(old);
}
function render(data,url){
 const initial=!monitor;monitor=data;
 const years=markets.flatMap(c=>factors.map(k=>Number(data.countries[c]?.[k]?.year))).filter(numbers);
 const span=[...new Set(years)].sort();
 set('vintages','Select a market to inspect its six factors. Observation years · '+span.join(', ')+'.');
 $('resView').hidden=false;$('monitor-sections').hidden=false;
 const records=Object.fromEntries(markets.map(c=>[c,data.countries[c]||{}]));
 MonitorSections.draw({records,metadata:{...data,embedded:url==='embedded'},selected,u:+$('u').value,i:+$('i').value,refresh:refreshMonitor,
 onChange:state=>{selected=state.selected;scenario(state.u,state.i)}});
 renderMonitor();
 if(initial&&location.hash)$(location.hash.slice(1))?.scrollIntoView();
}
function showStatus(d,{origin,here,latest}){
 const message=origin==='embedded'?'Saved snapshot':!latest&&!here?'Refresh unavailable · Last loaded':d.status==='ok'?'Source check':'Partial or stale data · Check';
 set('source',message+' · '+dateLabel(d.checked_at)+' · '+coverage(d)+'/30 indicators'+(latest||origin==='embedded'||!here?'':' · Published copy'));
}
const refreshMonitor=watchData({file:'data.json',folder:'nordic-systemic-risk-monitor',parse:validate,accept,render,backup,afterCheck:showStatus});
function bind(){
 html('chosen',options(countries));
 html('ranking',markets.map(c=>'<button class="rank" id="rank'+c+'" data-code="'+c+'"><span class="nation">'+country(c)+'</span><span class="rail"><i></i><i></i></span><span class="num blue"></span><span class="num gold"></span><span class="num"></span></button>').join(''));
 const menu={profile:'Vulnerability profile',regional:'Five Nordic markets',contributions:'Factor contributions','market-data':'Market observations','early-warning':'Early warning','transmission-lab':'Transmission lab',transmission:'Transmission pathways',treasury:'Treasury & ALM',decision:'Committee questions','model-governance':'Model governance',validation:'Validation register'};
 html('sectionList',Object.entries(menu).map(([id,name])=>'<a href="#'+id+'">'+name+'</a>').join(''));
 registerJump('chooseSection','sectionList');
 on('methods','click',monitorNotes);on('download','click',exportMonitor);

 on('chosen','change',e=>{selected=e.target.value;renderMonitor()});
 on('ranking','click',e=>{const el=e.target.closest('button');if(el){selected=el.dataset.code;renderMonitor();if(window.innerWidth<781)$('resView').scrollIntoView({block:'start'})}});
 for(const id of ['u','i'])on(id,'input',renderMonitor);
 all('[data-shocks]').forEach(el=>el.onclick=()=>scenario(...el.dataset.shocks.split(',').map(Number)));
 on('resetScenario','click',()=>scenario(0,0));
}
bind();refreshMonitor();
})();