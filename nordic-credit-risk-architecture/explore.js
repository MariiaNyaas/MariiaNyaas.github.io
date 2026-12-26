'use strict';
(()=>{
const metrics={
 'FB.AST.NPER.ZS':['Non-performing loans','Share of gross loans',0,4,.05,1.5],
 'SL.UEM.TOTL.ZS':['Unemployment','Share of the labour force',0,12,.25,6],
 'FP.CPI.TOTL.ZG':['CPI inflation','Annual change',-2,10,.25,2],
 'NY.GDP.MKTP.KD.ZG':['Real GDP growth','Annual change',-10,10,.25,2],
 'FS.AST.PRVT.GD.ZS':['Private credit','Bank credit to the private sector as a share of GDP',60,220,5,140],
 'FB.BNK.CAPA.ZS':['Bank capital','Share of total assets',0,12,.25,7],
 'NE.CON.PRVT.KD.ZG':['Household consumption','Annual growth',-6,10,.25,2],
 'FR.INR.LEND':['Lending interest rate','Annual lending rate',0,12,.25,5],
 'NV.IND.MANF.ZS':['Manufacturing','Value added as a share of GDP',0,30,.25,15],
 'NE.EXP.GNFS.ZS':['Exports','Goods and services as a share of GDP',0,100,.5,50],
 'EG.USE.COMM.FO.ZS':['Fossil fuels','Share of total energy consumption',0,100,.5,50]
};

const limits=new Map();
const slugs=['executive-risk','risk-landscape','risk-appetite','early-warning','origination','rating-irb','migration','high-risk','corporate','stress-testing','esg','governance'];
const {modules}=CreditModules;
const moduleIndex=()=>Math.max(0,slugs.indexOf(location.hash.slice(1)));
let credit,cells,available=[],active=moduleIndex(),a='DNK',b='FIN',metric='',duration,first,last,year,years=[],limit,timer=0,box=null,custom=false;
const fullCsv=$('fullCsv');
function parseCredit(raw){
 if(!raw?.countries||!raw.series)throw Error('Invalid credit release');
 let span;
 for(const key of Object.keys(metrics)){
  const s=raw.series[key];
  if(!s||!/^https:\/\/api\.worldbank\.org\/v2\/[A-Za-z0-9./;:?=_&%-]+$/.test(s.source)||!/^\d{4}-\d\d-\d\d$/.test(s.source_updated)||typeof s.label!=='string')throw Error('Invalid source metadata');
  for(const code of ['DNK','FIN','NOR','SWE']){
   if(raw.countries[code]!==countries[code])throw Error('Unexpected market');
   const data=s.countries[code];
   if(!Array.isArray(data)||!data.length||!data.some(z=>numbers(z[1]))&&code==='NOR'&&key==='FB.AST.NPER.ZS')throw Error('Missing core series');
   if(!span)span=data.length;
   if(data.length!==span||!data.every(([y,val],idx)=>y===2008+idx&&(val===null||numbers(val))))throw Error('Incomplete release');
  }
 }
 if(Object.keys(raw.countries).length!==4||Object.keys(raw.series).length!==Object.keys(metrics).length)throw Error('Unexpected schema');
 return raw;
}
function acceptCredit(incoming,old){
 const newer=Object.keys(metrics).every(k=>incoming.series[k].source_updated>=old.series[k].source_updated);
 return newer&&incoming.series['FB.AST.NPER.ZS'].countries.DNK.length>=old.series['FB.AST.NPER.ZS'].countries.DNK.length;
}
function init(data){
 const previous=available.at(-1);
 credit=data;
 cells=Object.fromEntries(Object.keys(metrics).map(k=>[k,Object.fromEntries(Object.entries(credit.series[k].countries).map(([c,vals])=>[c,Object.fromEntries(vals)]))]));
 available=credit.series['FB.AST.NPER.ZS'].countries.DNK.map(r=>r[0]);
 const max=available.at(-1);
 if(!previous||(!custom&&last===previous)){
  const length=duration||10,allTime=first===available[0];
  first=allTime?available[0]:Math.max(available[0],max-length+1);
  last=max;
  if(!year||year===previous)year=last;
 }
 $('creditView').hidden=false;
 for(const id of ['start','end'])html(id,available.map(y=>'<option>'+y+'</option>').join(''));
 if(!previous)activate(active);
 else setup();
}
function checkStatus(d,{here,latest}){
 const dates=Object.values(d.series).map(s=>s.source_updated).sort();
 const label=dates[0]===dates.at(-1)?dateLabel(dates[0]):dateLabel(dates[0])+' – '+dateLabel(dates.at(-1));
 set('source','World Bank · Source update '+label+(!latest&&!here?' · Refresh unavailable, retaining previous observations.':!latest?' · Using the published release.':''));
}
const refreshCredit=watchData({folder:'nordic-credit-risk-architecture',file:'observations.json',parse:parseCredit,accept:acceptCredit,render:init,afterCheck:checkStatus});

const v=(code,y)=>cells[metric][code][y]??null;
const both=y=>numbers(v(a,y))&&numbers(v(b,y));
const diff=y=>both(y)?Math.abs(v(a,y)-v(b,y)):null;
const gapUnit=()=>metric==='FB.AST.NPER.ZS'?'bp':'pp';
const gapValue=d=>gapUnit()==='bp'?(d*100).toFixed(d<.01?1:0):d.toFixed(2);
const gapText=y=>both(y)?gapValue(diff(y))+' '+gapUnit():'—';
function chooseYear(y,manual=false){
 if(manual)stop();
 year=Math.max(years[0],Math.min(last,y));
 $('year').value=year;set('yearOut',year);fill('year');
 all('#years button').forEach(el=>el.setAttribute('aria-current',String(+el.dataset.y===year)));
 all('#heatmap .marked').forEach(el=>el.classList.remove('marked'));
 all('#heatmap [data-col="'+year+'"]').forEach(el=>el.classList.add('marked'));
 const scroller=$('heatmap'), active=scroller.querySelector('thead .marked');
 if(active && scroller.scrollWidth>scroller.clientWidth){
  const bounds=scroller.getBoundingClientRect(), cell=active.getBoundingClientRect();
  const leftEdge=bounds.left+scroller.querySelector('th').getBoundingClientRect().width;
  if(cell.left<leftEdge)scroller.scrollLeft+=cell.left-leftEdge-2;
  else if(cell.right>bounds.right)scroller.scrollLeft+=cell.right-bounds.right+2;
 }
 const value=num=>numbers(num)?num.toFixed(2)+'<small>%</small>':'—';
 html('firstValue',value(v(a,year)));html('secondValue',value(v(b,year)));
 html('gap',both(year)?gapValue(diff(year))+'<small>'+gapUnit()+'</small>':'—');
 set('reading',year+'. '+countries[a]+' '+pct(v(a,year))+', '+countries[b]+' '+pct(v(b,year))+'. Absolute gap '+gapText(year));
 const first=years.find(both), current=gapText(year);
 if(!both(year))set('insight','A shared observation is unavailable for '+year+'. Gaps show missing data.');
 else if(first===year||gapText(first)===current)html('insight',countries[a]+' and '+countries[b]+' were <b>'+current+'</b> apart in '+year+'.');
 else html('insight','The gap between '+countries[a]+' and '+countries[b]+(diff(year)<diff(first)?' narrowed':' widened')+' from <b>'+gapText(first)+'</b> in '+first+' to <b>'+current+'</b> in '+year+'.');
 markYear();
 drawDetails();
}
function stop(){
 clearInterval(timer);timer=0;
 html('play',icon('playicon'));$('play').title='Play the selected years';$('play').setAttribute('aria-label',$('play').title);
}
function play(){
 if(timer){stop();return}
 if(year===last)chooseYear(years[0]);else chooseYear(year+1);
 if(year===last)return;
 html('play',icon('pauseicon'));$('play').title='Pause playback';$('play').setAttribute('aria-label',$('play').title);
 timer=setInterval(()=>{chooseYear(year+1);if(year>=last)stop()},1100);
}

function drawDetails(){
 CreditModules.draw({data:credit,active,a,b,metric,years,year,limit,
  setLimit:val=>{threshold(val);chart()},
  selectMetric:key=>{chooseMetric(key);$('creditView').scrollIntoView({block:'start'})},
  selectYear:y=>chooseYear(y,true)});
}
function chooseMetric(key){
 metric=key;
 limit=limits.get(key)??metrics[key][5];
 setup();
}
function period(key){
 const end=available.at(-1);
 first=key==='all'?available[0]:Math.max(available[0],end-Number(key)+1);
 last=end;year=end;custom=false;setup();
}
function activate(index){
 if(!credit)return;
 active=index;
 const [name,scope,subset]=modules[active];
 const keys=subset??Object.keys(metrics);
 set('title',name);set('scope',scope);
 document.title=name+' · Nordic Credit Risk Architecture · Mariia Nyaas';
 all('#modules a').forEach((el,i)=>el.setAttribute('aria-current',i===active?'page':'false'));
 // The executive view retains the entire indicator menu from the interactive overview.
 const list=active===0?Object.keys(metrics):keys;
 html('metric',options(Object.fromEntries(list.map(k=>[k,metrics[k]]))));
 $('metric').disabled=list.length===1;
 $('metric').previousElementSibling.style.visibility=list.length===1?'hidden':'visible';
 if(active===3&&!custom&&last-first<10)first=available[0];
 const hasRows=k=>[a,b].some(code=>available.some(y=>y>=first&&y<=last&&numbers(cells[k][code][y])));
 chooseMetric(keys.find(hasRows)||keys[0]);
}
function setup(){
 stop();
 years=range(first,last);duration=years.length;
 const [name,unit,min,max,step]=metrics[metric];
 $('start').value=first;$('end').value=last;
 $('play').disabled=duration===1;$('year').disabled=duration===1;
 set('metricName',name);set('unit',unit+' (%)');
 for(const [id,code] of [['market',a],['peer',b]]){
  $(id).value=code;html(id+'Name',country(code));
 }
 $('metric').value=metric;$('year').min=first;$('year').max=last;
 Object.assign($('limit'),{min:Math.min(min,limit),max:Math.max(max,limit),step,value:limit});
 all('#window button').forEach(el=>el.setAttribute('aria-pressed',String(last===available.at(-1)&&(el.dataset.duration==='all'?first===available[0]:+el.dataset.duration===duration))));
 makeAxis();makeTable();threshold(limit);chart();chooseYear(year);
}

function makeAxis(){
 const width=$('years').clientWidth;
 let n=Math.min(10,years.length);
 while(n>2&&Math.floor((duration-1)/(n-1))*width/(duration-1)<44)n--;
 html('years',Array.from({length:n},(_,i)=>years[Math.round(i*(years.length-1)/Math.max(1,n-1))]).map(y=>'<button style="left:'+(duration===1?50:(y-years[0])*100/(duration-1))+'%" data-y="'+y+'" aria-current="'+(y===year)+'">'+y+'</button>').join(''));
}
function niceStep(n){
 const base=10**Math.floor(Math.log10(n));return [1,1.5,2,2.5,3,4,5,6,8,10].map(x=>x*base).find(x=>x>=n)??10*base;
}
function chart(){
 if(!credit||!years.length)return;
 const w=$('plot').clientWidth,h=$('plot').clientHeight;if(!w||!h)return;
 const values=years.flatMap(y=>[v(a,y),v(b,y)]).filter(numbers);
 if(!values.length){
  box=null;html('plot','<p class="empty">No observations in this selection. Choose a different indicator, market or period.</p>');return;
 }
 const onScale=limit>=metrics[metric][2]&&limit<=metrics[metric][3];
 const low=Math.min(...values,onScale?limit:0,0),high=Math.max(...values,onScale?limit:0,0.001);
 const step=niceStep((high-low||1)/(w<460?4:5)),lo=Math.floor(low/step)*step,hi=Math.ceil(high/step)*step;
 const left=Number.parseFloat(getComputedStyle(document.querySelector('.scrub')).marginLeft),right=w-16,t=17,base=h-13;
 const x=y=>duration===1?(left+right)/2:left+(y-years[0])/(duration-1)*(right-left),y=num=>base-(num-lo)/(hi-lo)*(base-t);
 box={x,y,left,right,w,h,t,base};
 let svg='<svg viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg"><defs>';
 for(const [tag,color] of [['a',gold],['b',blue]])svg+='<linearGradient x1="0" x2="0" y1="0" y2="1" id="fill'+tag+'"><stop stop-color="'+color+'" stop-opacity=".16"/><stop offset="1" stop-color="'+color+'" stop-opacity=".005"/></linearGradient>';
 svg+='</defs>';
 const dec=Math.abs(step-Math.round(step))<1e-7?0:(Math.abs(step*10-Math.round(step*10))<1e-7?1:2);
 for(let j=0;j<=Math.round((hi-lo)/step);j++){
  const val=lo+j*step,top=y(val);
  svg+=line(left,top,right,top,Math.abs(val)<.001?'#9fc3e04d':'#b5d4eb24')+'<text x="'+(left-10)+'" y="'+(top+4)+'" fill="'+grey+'" text-anchor="end" font-size="'+(w<460?12:13)+'">'+val.toFixed(dec)+'%</text>';
 }
 for(const [c,col,tag] of [[a,gold,'a'],[b,blue,'b']]){
  let group=[];
  function add(){
   if(group.length>1){
    const path='M'+group.map(k=>x(k)+','+y(v(c,k))).join(' L');
    svg+='<path d="'+path+' L'+x(group[group.length-1])+','+base+' L'+x(group[0])+','+base+'Z" fill="url(#fill'+tag+')"/><path d="'+path+'" stroke="'+col+'" stroke-width="2.65" fill="none" stroke-linejoin="round" stroke-linecap="round"/>';
   }
   for(const k of group)svg+=dot(x(k),y(v(c,k)),w<420?2.45:3.3,col,'stroke="#10263a" stroke-width="1"');
   group=[];
  }
  for(const k of years){if(numbers(v(c,k)))group.push(k);else add()}add();
 }
 if(onScale)svg+=line(left,y(limit),right,y(limit),'#e7edf6a8','stroke-dasharray="5 5" stroke-width="1.2"');
 svg+='<g id="mark"></g></svg>';html('plot',svg);markYear();
}
function markYear(){
 if(!box||!$('mark'))return;
 const {x,y,t,base}=box,u=x(year);
 let s=line(u,t-4,u,base+4,'#f0deb670','stroke-width="1.1"');
 for(const [c,col] of [[a,gold],[b,blue]]){
  const n=v(c,year);if(numbers(n)){
   const z=y(n),rad=both(year)&&Math.abs(y(v(a,year))-y(v(b,year)))<11?3.6:5;
   s+=dot(u,z,rad+7,col,'opacity=".14"')+dot(u,z,rad,col,'stroke="#0e2137" stroke-width="1.5"');
  }
 }
 html('mark',s);
}
function plotAt(e){
 if(!box)return;const rect=$('plot').getBoundingClientRect();
 const y=Math.round((e.clientX-rect.left-box.left)/(box.right-box.left)*(duration-1))+years[0];
 if(y!==year)chooseYear(y,true);
}
function heatColor(n){
 const stops=[[21,50,78],[67,127,149],[165,204,193],[247,205,135]];
 const i=Math.min(2,Math.floor(n*3)),f=n*3-i;
 const color=stops[i].map((v,k)=>Math.round(v+f*(stops[i+1][k]-v)));
 const lum=color.map(v=>(v/255)**2.2).reduce((acc,v,j)=>acc+v*[.2126,.7152,.0722][j],0);
 return '--shade:rgb('+color.join(',')+');--ink:'+(lum<.19?'#fff':'#061628');
}
function makeTable(){
 const keys=Object.keys(credit.countries);
 const data=keys.flatMap(c=>years.map(y=>v(c,y))).filter(numbers);
 const lo=Math.min(...data),hi=Math.max(...data);
 let s='<table style="--min:'+(years.length*60+135)+'px" aria-label="'+metrics[metric][0]+' in percent"><thead><tr><th scope="col">Market · %</th>';
 for(const y of years)s+='<th scope="col" data-col="'+y+'"><button data-y="'+y+'">'+y+'</button></th>';
 s+='</tr></thead><tbody>';
 for(const c of keys){
  s+='<tr><th scope="row" class="'+(c===a?'gold':c===b?'blue':'')+'"><button data-market="'+c+'">'+country(c)+'</button></th>';
  for(const y of years){
   const n=v(c,y);
   s+='<td data-col="'+y+'"><button data-market="'+c+'" data-y="'+y+'" aria-label="'+countries[c]+', '+y+', '+(numbers(n)?pct(n):'unavailable')+'" '+(numbers(n)?'style="'+heatColor((n-lo)/(hi-lo||1))+'"':'disabled')+'>'+(numbers(n)?n.toFixed(2):'—')+'</button></td>';
  }
  s+='</tr>';
 }
 html('heatmap',s+'</tbody></table>');
 set('matrixNote',metrics[metric][0]+' (%). Select a cell to compare that market and year. A dash means no observation.');
}
function arc(){
 const min=+$('limit').min,max=+$('limit').max,r=(limit-min)/(max-min);
 const point=(n,d)=>[140-Math.cos(n*Math.PI)*d,140-Math.sin(n*Math.PI)*d];
 const path=(f,t,d)=>'M'+point(f,d).join(',')+' A'+d+' '+d+' 0 0 1 '+point(t,d).join(',');
 let s='<path d="'+path(0,1,108)+'" stroke="#39506b" stroke-width="7" fill="none" stroke-linecap="round"/>';
 if(r>0)s+='<path d="'+path(0,r,108)+'" stroke="'+gold+'" stroke-width="7" fill="none" stroke-linecap="round"/>';
 for(let j=0;j<=60;j++){
  const tick=j/60;
  s+=line(...point(tick,120),...point(tick,j%5===0?133:126),tick<=r?gold:'#59738e','stroke-width="'+(j%5===0?1.7:1)+'"');
 }
 s+=dot(...point(r,108),13,gold,'opacity=".12"')+dot(...point(r,108),6.5,gold,'stroke="#12243a" stroke-width="2"');
 html('arc',s);
}
function threshold(exact){
 limit=exact??Number($('limit').value);limits.set(metric,limit);
 if(exact!=null){
  const el=$('limit');
  el.min=Math.min(metrics[metric][2],exact);
  el.max=Math.max(metrics[metric][3],exact);
  el.value=exact;
 }
 fill('limit');arc();
 if(exact==null)CreditModules.updateLimit?.(limit);
 set('minLimit',$('limit').min+'%');set('maxLimit',$('limit').max+'%');
 const precision=metrics[metric][4]===5?0:2;
 const exactText=String(limit)+'%';
 const asText=Number(limit.toFixed(precision))===limit?pct(limit,precision):exactText.length>9?'≈'+Number(limit.toPrecision(5))+'%':exactText;
 $('cut').title=exactText;
 set('cut',asText);$('cut').style.fontSize=asText.length>8?'1.05rem':asText.length>6?'1.65rem':'';$('limit').setAttribute('aria-valuetext',$('cut').textContent);
 const shared=years.filter(both);
 html('counts',[a,b].map((c,i)=>{
  const over=shared.filter(y=>v(c,y)>limit).length;
  const blocks=years.map(y=>'<span class="'+(!both(y)?'absent':v(c,y)>limit?'lit':'')+'" title="'+y+' · '+(!both(y)?'Excluded':pct(v(c,y),3))+'"></span>').join('');
  return '<div class="tally '+(i?'blue':'gold')+'"><div class="row"><span class="nation">'+country(c)+'</span><strong>'+(shared.length?over:'—')+' <i>/ '+shared.length+'</i></strong></div><div class="blocks" aria-hidden="true">'+blocks+'</div></div>';
 }).join(''));
 set('coverage',duration===1?last+(shared.length?' · Both markets have data.':' · No shared observation.'):years[0]+'–'+last+' · '+shared.length+' of '+duration+' years have data for both markets.'+(shared.length<duration?' Stripes mark excluded years.':''));
}
function setByArc(e){
 const r=$('arc').getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=r.top+r.height*140/150-e.clientY;
 if(Math.hypot(x,y)<r.width*.24)return;
 const part=Math.atan2(Math.max(0,y),-x)/Math.PI;
 $('limit').value=+$('limit').min+part*($('limit').max-$('limit').min);threshold();chart();
}


function creditNotes(){
 stop();
 const s=credit?.series[metric];
 const indicator=s?'<h3>'+metrics[metric][0]+'</h3><p><a href="'+s.source+'" target="_blank" rel="noopener">World Bank · '+metric+'</a> · Source updated '+dateLabel(s.source_updated)+'.</p>':'';
 showNotes('<h3>Nordic Credit Risk Architecture</h3><p>Choose one of 12 dashboards, two markets and a date range. The executive and landscape views offer all 11 World Development Indicators. Annual observations use revised source data. Definitions and national reporting coverage can differ.</p>'+indicator+
 '<h3>Comparisons</h3><p>The gap is the absolute difference between unrounded observations. One percentage point (pp) equals 100 basis points (bp). The headline compares the selected year with the first shared observation in the displayed window.</p>'+
 '<p>Counts include values strictly above the dashed threshold, only in years with observations for both markets. Each strip runs from earliest to latest. Gaps mark missing data. The heatmap spans the lowest to highest visible observation.</p>'+
 '<h3>Interpretation</h3><p>Non-performing loans measure a stock relative to gross loans. Lending, cures, sales and write-offs can change the ratio independently of new defaults. Origination, IRB, migration and sector views provide aggregate context. Portfolio validation requires dated applications, ratings, transitions and realised defaults or losses aligned by exposure and observation window.</p>'+
 '<p><a target="_blank" rel="noopener" href="https://databank.worldbank.org/metadataglossary/world-development-indicators/series/FB.AST.NPER.ZS">World Bank NPL definition</a> · <a target="_blank" rel="noopener" href="https://www.bis.org/basel_framework/chapter/CRE/35.htm">Basel Framework CRE35</a></p>');
}
function download(){
 const rows=[['Indicator','World Bank code','Year',...Object.values(credit.countries).map(c=>c+' %'),'Market','Peer','Absolute gap pp','Threshold %','Shared year','Market above','Peer above','Source update']];
 for(const y of years)rows.push([metrics[metric][0],metric,y,...Object.keys(credit.countries).map(k=>v(k,y)),countries[a],countries[b],diff(y),limit,both(y),both(y)?v(a,y)>limit:'',both(y)?v(b,y)>limit:'',credit.series[metric].source_updated]);
 saveCSV(rows,'Nordic_'+metric+'_'+first+'-'+last+'.csv');
}
function bind(){
 html('market',options({DNK:'Denmark',FIN:'Finland',NOR:'Norway',SWE:'Sweden'}));
 html('peer',$('market').innerHTML);
 html('modules',modules.map(([title],idx)=>'<a href="#'+slugs[idx]+'" data-module="'+idx+'">'+title+'</a>').join(''));
 registerJump('chooseModule','modules');
 window.addEventListener('hashchange',()=>{if(active!==moduleIndex())activate(moduleIndex())});
 on('methods','click',creditNotes);
 on('download','click',download);
 fullCsv.onclick=e=>{
  if(!credit)return;
  e.preventDefault();
  const rows=[['indicator','country','year','value']];
  for(const [key,s] of Object.entries(credit.series))
   for(const [code,values] of Object.entries(s.countries))
    for(const [y,n] of values)rows.push([key,code,y,n]);
  saveCSV(rows,'observations.csv');
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 on('start','change',e=>{custom=true;first=+e.target.value;if(last<first)last=first;setup()});
 on('end','change',e=>{custom=true;last=+e.target.value;year=last;if(first>last)first=last;setup()});

 on('market','change',e=>{if(e.target.value===b)b=a;a=e.target.value;setup()});
 on('peer','change',e=>{if(e.target.value===a)a=b;b=e.target.value;setup()});
 on('metric','change',e=>{chooseMetric(e.target.value)});
 on('window','click',e=>{const btn=e.target.closest('button');if(btn){period(btn.dataset.duration)}});
 on('play','click',play);
 on('year','input',e=>chooseYear(+e.target.value,true));on('years','click',e=>{if(e.target.dataset.y)chooseYear(+e.target.dataset.y,true)});
 on('plot','pointerdown',e=>{if(e.button===0){stop();$('plot').setPointerCapture(e.pointerId);plotAt(e)}});
 on('plot','pointermove',e=>{if($('plot').hasPointerCapture(e.pointerId))plotAt(e)});
 on('plot','keydown',e=>{if(e.key==='Escape')stop()});
 on('heatmap','click',e=>{
  const btn=e.target.closest('button');if(!btn||btn.disabled)return;
  const c=btn.dataset.market,y=+btn.dataset.y;
  if(c&&c!==a&&(c!==b||!y)){if(c===b)b=a;a=c;setup()}
  if(y)chooseYear(y,true);
  if((c||y)&&window.innerWidth<781)$('creditView').scrollIntoView({block:'start'});
 });
 on('limit','input',()=>{threshold();chart()});on('resetLevel','click',()=>{limits.delete(metric);limit=metrics[metric][5];setup()});
 on('arc','pointerdown',e=>{$('arc').setPointerCapture(e.pointerId);setByArc(e)});
 on('arc','pointermove',e=>{if($('arc').hasPointerCapture(e.pointerId))setByArc(e)});
 new ResizeObserver(()=>{if(credit&&years.length){chart();makeAxis()}}).observe($('plot'));
}
bind();refreshCredit();
})();