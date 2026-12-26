"use strict";
const $=id=>document.getElementById(id);
let eba,macro,labour,dataset;
const s={tab:'overview',market:'NO',book:'sme',i:4,limit:3.5,flow:70,growth:-4,case:'scope',mode:'ratio',peer:true};
const palette={NO:'#f6cd83',FI:'#7de2de',SE:'#b9a0f7',IS:'#ff927c',DK:'#72affd'};
const mark=c=>c===s.market?'#f7ce86':c==='NO'?palette[s.market]:palette[c];
const series=(c=s.market,b=s.book)=>eba.values[c][b];
const obs=(c=s.market,b=s.book,i=s.i)=>series(c,b)[i];
const change=(c=s.market,b=s.book,h=1)=>s.i>=h?Math.round((obs(c,b)-obs(c,b,s.i-h))*100):null;
const sim=(c=s.market,g=s.growth,x=s.flow)=>simulate(obs(c),s.limit,x,g);
const median=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];
const currentQ=()=>eba.quarters[s.i];
function flag(c){
  const colors={NO:['#c1253c','#fff','#14376a'],DK:['#c6243a','#fff'],IS:['#195395','#fff','#de3446'],FI:['#fff','#21509a'],SE:['#1363a2','#f8d14b']}[c];
  return '<svg class="flag" viewBox="0 0 28 18" aria-hidden="true"><path fill="'+colors[0]+'" d="M0 0h28v18H0z"/><path stroke="'+colors[1]+'" stroke-width="'+(colors[2]?5:3.5)+'" d="M10 0v18M0 9h28"/>'+(colors[2]?'<path stroke="'+colors[2]+'" stroke-width="2.6" d="M10 0v18M0 9h28"/>':'')+'</svg>';
}
function selectOptions(obj,key){return Object.entries(obj).map(([v,l])=>'<option value="'+v+'" '+(v==key?'selected':'')+'>'+l+'</option>').join('')}
function country(c){return flag(c)+' '+names[c]}
function link(url,l){return '<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+l+'</a>'}
function metric(title,num,desc='',cls=''){return '<div class="metric '+cls+'"><span>'+title+'</span><strong>'+num+'</strong>'+(desc?'<small>'+desc+'</small>':'')+'</div>'}
function slider(id,label,value,min,max,step,unit,d=0,sign=false){
  return '<div class="slide"><label for="'+id+'">'+label+'<output for="'+id+'" id="v-'+id+'">'+(sign?signed(value,d):fmt(value,d))+unit+'</output></label><input type="range" data-unit="'+unit+'" data-dec="'+d+'" data-sign="'+sign+'" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" style="--pct:'+100*(value-min)/(max-min)+'%"></div>';
}
function smallIcon(k) {
  const shapes={scope:'M12 3v18M5 21h14M4 6h16M5 6l-4 9h8L5 6zm14 0-4 9h8l-4-9z',cash:'M3 4v16h18M7 15l4-5 3 3 7-9',watch:'M2 12Q12-4 22 12 12 28 2 12M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',npv:'M6 4h12v16H6zM9 8h6m-6 4h3m-3 4h6',irb:'M4 20v-4m6 4V9m6 11V4m5 16H1'};
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+shapes[k]+'"/></svg>';
}
function lead(){
  s.flow=Math.max(minFlow(obs()),s.flow);
  const n=names[s.market],b=books[s.book],dy=change(),s2=change(s.market,'s2');
  const movement=x=>x===null?'':x===0?'unchanged':(x>0?'up ':'down ')+Math.abs(x)+' bp';
  const p= n+' · '+b+' · '+qLabel(currentQ());
  $('tagline').textContent={
    overview:s.i>0?n+' · '+({sme:'SME',hh:'Household',mortgage:'Mortgage',nfc:'Corporate',cre:'CRE-backed'})[s.book]+' NPL ratio '+movement(dy)+' QoQ. Whole-book Stage 2 '+movement(s2)+'.':'Compare non-performing loans across five Nordic markets and test a risk limit.',
    motion:'Track credit quality through time. Select a market to inspect its path.',
    stress:'What change in the problem loan balance would bring this portfolio to its limit?',
    macro:'Compare credit signals with the labour market, house prices and business distress.',
    cases:'Test a credit decision against European Banking Authority guidance.'
  }[s.tab];
  $('flag').innerHTML=flag(s.market);
  $('market').value=s.market;$('book').value=s.book;$('date').value=s.i;
  $('book').style.width=({sme:5,hh:8.2,nfc:7.8,mortgage:13,cre:12.6}[s.book])+'em';
  document.querySelectorAll('nav button').forEach(el=>el.dataset.tab===s.tab?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current'));
  return p;
}
function overview(){
  const delta=change(), current=obs(),y=change(s.market,s.book,4);
  return `<div class="split">
    <section class="card chartCard">
    <div class="row"><h2>Non-performing loans</h2><button class="switch" data-act="peers" aria-pressed="${s.peer}"><i></i>Nordic peers</button></div>
    <div class="summary"><b>${pct(current)}</b><span>${flag(s.market)} ${names[s.market]} · ${books[s.book]}</span><span class="dim">${delta===null?'First period':(delta===0?'Flat':bp(delta))+' QoQ'}${y===null?'':' &nbsp; · &nbsp; '+bp(y)+' YoY'}</span></div>
    <div class="plot" id="lines"></div>
    <div class="legend">${[s.market,...countries.filter(c=>s.peer&&c!==s.market)].map(c=>`<button data-country="${c}" aria-pressed="${s.market===c}"><i style="--line:${mark(c)}"></i>${names[c]}</button>`).join('')}</div>
    </section>
    <section class="card gauge"><div class="row"><h2>Limit utilisation</h2><span class="label">Scenario</span></div>
    <div id="dial"></div>${limitInput()}
    <button data-tab="stress" class="outline wide">Run reverse stress test</button></section>
    </div>
    <div class="ribbon"><div class="ribbonIcon">${smallIcon('scope')}</div><div><div class="brow">Quarterly case · EBA guidance</div><h3>${casePrompt()}</h3></div><button class="outline" data-case="scope">Explore the case</button></div>
    ${matrix()}
    <div class="secHeading"><h2>Credit decisions</h2><span>Interactive EBA cases</span></div><div class="caseTiles">${Object.entries(caseNames).slice(1).map(([k,n])=>`<button data-case="${k}" class="card">${smallIcon(k)}<b>${n}</b><span>${prompts[k]}</span></button>`).join('')}</div>`;
}
const limitInput=()=>slider('limit','Illustrative NPL limit',s.limit,.25,8,.05,'%',2);
function casePrompt(){const c=countries.slice().sort((a,b)=>obs(b)-obs(a))[0];return names[c]+' · '+({sme:'SME',hh:'Household',mortgage:'Mortgage',nfc:'Corporate',cre:'CRE-backed'})[s.book]+' NPLs at '+pct(obs(c))+'. Does the 5% test apply?'}
function gauge(){
  const p=obs()/s.limit, gap=Math.round((s.limit-obs())*100);
  const pt=(v,r)=>[170+r*Math.cos(Math.PI*(1.12*v/1.25+.94)),156+r*Math.sin(Math.PI*(1.12*v/1.25+.94))].map(a=>fmtRaw(a)).join(' ');
  const arc=(a,b,r,col,w)=>`<path d="M${pt(a,r)} A${r} ${r} 0 ${(b-a)>1.116?1:0} 1 ${pt(b,r)}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
  const boundary=sim(s.market,0,0).uncertain;
  const pos=Math.min(p,1.25),tone=boundary?'var(--gold)':p>=1?'var(--hot)':p>=.85-1e-9?'var(--gold)':'var(--sea)';
  $('dial').innerHTML=`<svg viewBox="0 0 340 195" role="img" aria-label="${pct(p*100,0)} of illustrative limit">
  ${arc(0,.85,123,'#254657',12)}${arc(.86,1,123,'#735d3e',12)}${arc(1.01,1.25,123,'#69414b',12)}
  ${arc(0,Math.min(.85,pos),123,'#69d8d0',12)}${pos>.86?arc(.86,Math.min(1,pos),123,'#f3c583',12):''}${pos>1.01?arc(1.01,pos,123,'#ff907d',12):''}
  ${Array.from({length:51},(_,j)=>`<path d="M${pt(j/40,136)} L${pt(j/40,j%5?141:146)}" stroke="${j===40?'#ffbf82':'#8198b2'}" stroke-width="${j===40?2:1}" opacity="${j%5?.55:1}"/>`).join('')}
  <circle cx="${pt(pos,123).split(' ')[0]}" cy="${pt(pos,123).split(' ')[1]}" r="8" fill="${tone}" stroke="#e6ffff" stroke-width="3"/>
  <g text-anchor="middle"><text x="170" y="121" font-size="50" fill="#f5f6fa" font-family="Georgia">${pct(100*p,0)}</text>
  <text x="170" y="147" font-size="15" fill="${tone}">${boundary?'Check precision':p>1?'Above limit':p===1?'At limit':p>=.85-1e-9?'Near limit':'Within limit'}</text>
  <text x="170" y="187" font-size="16" fill="#dce4ef">${Math.abs(gap)} bp ${gap<0?'over limit':'headroom'}</text>
  <text x="34" y="147" font-size="13" fill="#bac9db">0</text><text x="306" y="147" font-size="13" fill="#bac9db">125%</text></g></svg>`;
}
const fmtRaw=x=>Math.round(x*100)/100;
function lines(){
  const el=$('lines'); if(!el)return;
  const w=el.clientWidth||660,h=el.clientHeight||240;
  const list=countries.filter(c=>c!==s.market&&s.peer).concat(s.market);
  const first=Math.max(0,s.i-4), count=1+s.i-first, ids=Array.from({length:count},(_,j)=>j+first);
  const mx=Math.max(s.limit,...list.flatMap(c=>ids.map(i=>obs(c,s.book,i))));
  const step=mx>4?2:mx>2?1:mx>1?.5:.25,top=Math.ceil((mx+.001)/step)*step;
  const width=w-70,base=h-31,X=j=>44+(count===1?width/2:j*width/(count-1)),Y=v=>base-(base-15)*v/top;
  const dots=list.map(c=>ids.map((i,j)=>[X(j),Y(obs(c,s.book,i))]));
  const tagY=Math.max(12,Y(s.limit)-13);
  el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" role="img" aria-label="Quarterly NPL comparisons. Exact figures available in the data export.">
  <defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#f5c777" stop-opacity=".26"/><stop offset="1" stop-color="#f5c777" stop-opacity=".018"/></linearGradient></defs>
  ${Array.from({length:top/step+1},(_,i)=>`<path d="M44 ${Y(i*step)}H${w-22}" stroke="#2b4056"/><text fill="#afc0d3" font-size="12" x="34" y="${Y(i*step)+4}" text-anchor="end">${fmt(i*step,step<.5?2:step<1?1:0)}%</text>`).join('')}
  <path d="M44 ${Y(s.limit)}H${w-22}" stroke="#f8b278" stroke-dasharray="5 5" opacity=".8"/>
  ${list.map((c,k)=>{const a=dots[k],main=c===s.market;return (main?`<path fill="url(#fill)" d="M${a[0][0]} ${base} L${a.join(' L')} L${a.at(-1)[0]} ${base}Z"/>`:'')+`
    <path d="M${a.join(' L')}" stroke="${mark(c)}" opacity="${main?1:.83}" stroke-width="${main?3.3:2}" fill="none" stroke-linejoin="round"/>
    ${a.map(([x,y],j)=>`<circle cx="${x}" cy="${y}" r="${main?4.7:3}" fill="${main?mark(c):'#102238'}" stroke="${main?'#13243a':mark(c)}" stroke-width="1.7"/>`).join('')}`}).join('')}
  <rect x="${w-118}" y="${tagY-11}" width="105" height="21" rx="4" fill="#302c2b"/><text x="${w-65}" y="${tagY+4}" font-size="12" text-anchor="middle" fill="#ffd19b">Limit ${pct(s.limit,2)}</text>
  ${ids.map((i,j)=>`<text x="${X(j)}" y="${base+24}" fill="#b5c5d6" font-size="12" text-anchor="middle">${qLabel(eba.quarters[i]).replace(' 20',' ’')}</text>`).join('')}
  <path id="pointer" visibility="hidden" stroke="#acc9d9" stroke-dasharray="4 2"/></svg><div class="tip" hidden></div>
  ${ids.map((i,j)=>`<button class="hoverArea" data-j="${j}" aria-label="${qLabel(eba.quarters[i])}, ${list.map(c=>names[c]+' '+pct(obs(c,s.book,i))).join(', ')}" style="left:${Math.max(0,X(j)-width/Math.max(1,count-1)/2)}px;width:${Math.min(w-X(j)+width/Math.max(1,count-1)/2,width/Math.max(1,count-1))}px"></button>`).join('')}`;
  const tip=el.querySelector('.tip'),line=$('pointer');function hide(){tip.hidden=true;line.setAttribute('visibility','hidden')}
  el.querySelectorAll('button').forEach(b=>{
    function show(){
      const j=+b.dataset.j,x=X(j),i=ids[j];line.setAttribute('d','M'+x+' 12V'+base);line.setAttribute('visibility','visible');
      tip.innerHTML='<b>'+qLabel(eba.quarters[i])+'</b>'+[...list].sort((a,b)=>obs(b,s.book,i)-obs(a,s.book,i)).map(c=>'<div style="color:'+mark(c)+'">'+names[c]+'<b>'+pct(obs(c,s.book,i))+'</b></div>').join('');
      tip.hidden=false;tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x>w/2?x-tip.offsetWidth-10:x+10))+'px';
    }b.onpointerenter=show;b.onfocus=show;b.onclick=show;b.onblur=hide;
  });el.onpointerleave=hide;
}

function matrix(){
  const isRatio=s.mode==='ratio';
  const cols={hh:'Households',mortgage:'Mortgages',nfc:'Companies',sme:'SMEs',cre:'CRE secured',s2:'Stage 2'};
  return `<section class="card matrix"><div class="row"><h2>Nordic exposure map</h2><div class="seg"><button data-mode="ratio" aria-pressed="${isRatio}">Level</button><button data-mode="delta" aria-pressed="${!isRatio}" ${s.i===0?'disabled':''}>QoQ change</button></div></div>
  <p class="note">Select a portfolio cell to inspect it. Stage 2 covers the wider loan book.</p>
  <div class="table"><table><thead><tr><th>${qLabel(currentQ())}</th>${Object.values(cols).map(l=>'<th>'+l+'</th>').join('')}</tr></thead><tbody>${countries.map(c=>`<tr><th><button data-country="${c}">${country(c)}</button></th>${Object.keys(cols).map(k=>{
    const val=isRatio?obs(c,k):change(c,k),max=Math.max(1,...countries.map(v=>isRatio?obs(v,k):Math.abs(change(v,k))));
    const style='background:rgba('+(isRatio?'87,178,198':val>0?'238,129,116':'82,204,184')+','+(.045+.32*Math.abs(val)/max)+')';
    const tag=k==='s2'?'span':'button';
    return `<td><${tag} style="${style}" ${k==='s2'?'':'data-cell="'+c+'-'+k+'" aria-label="'+names[c]+' '+books[k]+' '+(isRatio?pct(val):bp(val))+'" aria-pressed="'+(s.market===c&&s.book===k)+'"'}>${isRatio?pct(val):bp(val)}</${tag}></td>`;
  }).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="note">${isRatio?'Brighter cells indicate higher ratios within each column.':'Coral indicates rising ratios. Teal indicates declines.'} Mortgages are a household subset. SME and commercial real estate (CRE) exposures can overlap within companies. Do not sum the columns.</div></section>`;
}
function stress(){
 return `<div class="split"><section class="card"><div class="row"><h2>Distance to the limit</h2><span class="label">One period</span></div><div id="stressResult"></div></section>
 <section class="card inputs"><div class="row"><h2>Scenario inputs</h2><button data-act="reset">Reset</button></div>
 ${limitInput()}${slider('flow','Net NPL change',s.flow,minFlow(obs()),1000,1,' bp',0,true)}${slider('growth','Loan book growth',s.growth,-20,20,1,'%',0,true)}
 <div class="choices presets"><button data-preset="0,0">Unchanged</button><button data-preset="70,-4">Contraction</button><button data-preset="20,15">Growth</button></div>
 <button class="outline" data-act="solve">Find break-even</button><p class="note">Negative net changes reduce the NPL balance. Net changes are measured against opening performing loans. Growth applies to total gross loans. All inputs are hypothetical.</p></section></div>
 ${Motion.frontierHTML()}<div id="sensitivity"></div><div id="comparison"></div>
 <section class="card after"><div><h3>Calibrating the limit</h3><p id="calibrate"></p></div>
 <div><h3>Challenge the denominator</h3><p id="trap"></p></div></section>`;
}
function stressResult(){
 const a=sim(),n=obs(),cap=a.capacity;
 const bridge=[['Starting NPL ratio',pct(n,2)],['NPL balance effect',bp(a.flow,1)],['Loan book effect',bp(a.denom,1)],['Closing NPL ratio',pct(a.end,2)]];
 const close=a.uncertain;
 $('stressResult').innerHTML=`<div class="metrics">${metric('Opening NPL',pct(n),names[s.market])}${metric('Scenario NPL',pct(a.end,2),a.status,close?'gold':a.thresholdGap<0?'hot':'sea')}${metric('Closing margin',bp(a.thresholdGap,1),'to '+pct(s.limit,2))}</div>
 <div class="bridge">${bridge.map(([l,b],j)=>{const start=[0,n,n+a.add,0][j],end=[n,n+a.add,a.end,a.end][j],mx=Math.max(n,a.end,n+a.add,s.limit);return `<div><span>${l}</span><i><b style="left:${100*Math.min(start,end)/mx}%;width:${100*Math.abs(end-start)/mx}%;background:var(--${['gold',a.add>=0?'hot':'sea',a.denom>=0?'hot':'sea','sea'][j]})"></b></i><strong>${b}</strong></div>`}).join('')}</div>
 <div class="stressNote"><b>${cap<0?'Net reduction needed':cap===0?'No capacity left':'Break-even addition'} · ${fmt(Math.abs(cap),1)} bp</b>
 <p>At ${signed(s.growth,0)}% book growth, ${cap<0?'the NPL balance must fall by':'the limit is reached at'} ${pct(Math.abs(cap)/100,3)} of opening performing loans${cap<0?' to reach the limit.':' in net additions.'}</p>
 ${close?'<p class="gold">The rounding interval straddles the limit. Obtain unrounded balances before classifying the result.</p>':''}</div>`;
 const rates=[-10,-5,0,5,10], flows=[0,25,50,75,100,150,200];
 $('sensitivity').innerHTML=`<div class="card matrix"><div class="row"><h2>Where does the decision change?</h2><span class="label">${names[s.market]} · ${books[s.book]}</span></div>
 <p class="note">Select any closing ratio to run that combination. Rows show net additions on performing loans. Columns show total loan growth. An asterisk marks a result sensitive to rounding in the published data.</p>
 <div class="table"><table class="surface"><thead><tr><th>Net addition</th>${rates.map(g=>'<th>'+signed(g,0)+'% growth</th>').join('')}</tr></thead>
 <tbody>${flows.map(f=>`<tr><th>${f} bp</th>${rates.map(g=>{const t=sim(s.market,g,f),u=t.uncertain;
 return `<td><button data-preset="${f},${g}" data-surface aria-pressed="${f===s.flow&&g===s.growth}" aria-label="${f} basis points, ${g}% growth, ${pct(t.end,2)} ${t.status}" class="${u?'uncertain':t.thresholdGap<-1e-7?'bad':t.end>=.85*s.limit-1e-9?'near':'ok'}">${pct(t.end,2)}${u?'*':''}</button></td>`}).join('')}</tr>`).join('')}</tbody></table></div>
 <div class="key"><span class="sea">Below 85% of limit</span><span class="gold">85–100% of limit</span><span class="hot">Above limit</span></div></div>`;
 const ranking=countries.map(c=>[c,sim(c)]).sort((x,y)=>x[1].capacity-y[1].capacity);
 $('comparison').innerHTML=`<div class="card matrix"><div class="row"><h2>Which market reaches the limit first?</h2></div><p class="note">Same ${pct(s.limit,2)} limit and same growth assumption, ordered by break-even net addition. Negative values indicate a required reduction. Infeasible means that the assumed reduction exceeds the opening NPL balance.</p>
 <div class="table"><table><thead><tr><th>${books[s.book]}</th><th>Opening</th><th>Break-even</th><th>Closing</th><th>Margin</th><th>Scenario</th></tr></thead>
 <tbody>${ranking.map(([c,z])=>`<tr class="${c===s.market?'selected':''}"><th><button data-country="${c}">${country(c)}</button></th><td>${pct(obs(c))}</td><td>${bp(z.capacity,1)}</td><td>${z.infeasible?'—':pct(z.end,2)}</td><td>${z.infeasible?'—':bp(z.thresholdGap,1)}</td><td class="${z.infeasible||z.uncertain?'gold':z.thresholdGap<0?'hot':'sea'}">${z.status}</td></tr>`).join('')}</tbody></table></div></div>`;
 Motion.refreshFrontier();
 const history=series().slice(0,s.i+1),breaches=history.filter(n=>n-.05>s.limit+1e-8).length,ambiguous=history.filter(n=>Math.abs(n-s.limit)<=.0500001).length;
 $('calibrate').textContent='The median for the five markets is '+pct(median(countries.map(c=>obs(c))))+'. '+names[s.market]+' clearly exceeded the illustrative limit in '+breaches+' of '+history.length+' observations. '+ambiguous+' fall within the rounding band. This short history supports a sensitivity check. Setting appetite also requires loss capacity, strategy and longer stressed history.';
 $('trap').textContent=(a.add>0&&a.end<n?'The problem loan balance rises while its ratio falls. ':s.growth>0?'Growth dilutes the ratio. ':s.growth<0?'Contraction amplifies the ratio. ':'The loan denominator is constant. ')+'With no loan growth, the same net change produces '+pct(n+a.add,2)+'. Publication rounding alone gives a scenario range of about '+fmt(a.low,2)+'–'+pct(a.high,2)+'.';
}
const seriesNames={u:'Unemployment',hpi:'House prices',bk:'Bankruptcy declarations'};
const basis={u:'% labour force · 15+ · SA',hpi:'YoY · all dwellings',bk:'QoQ · adjusted'};
function latest(c,k){
  const src=k==='u'?labour:macro,vals=k==='u'?labour.values[c]:macro.values[c][k];
  const i=src.quarters.findLastIndex((q,j)=>q<=currentQ()&&Number.isFinite(vals[j]));
  const when=src.quarters[i];
  return {when,v:vals[i],flag:k==='u'?'':macro.flags[c][k][i]||'',source:dataset.origins?.[k]?.[when]?.[c]||dataset.references[k][when],data:vals.slice(Math.max(0,i-3),i+1),dates:src.quarters.slice(Math.max(0,i-3),i+1)};
}
function flagText(t){
 const terms={i:'imputed',p:'provisional',b:'break in series',e:'estimated',u:'low reliability'};
 return [...String(t)].map(k=>terms[k]||k).join(', ');
}
function mg(k,v){return Number.isFinite(v)?(k==='u'?pct(v):signed(v)+'%'):'—'}
function macroCards(){
  const key=s.market,b=s.book;
  const retail=['hh','mortgage'].includes(b);
  return `<div class="macros">${Object.entries(seriesNames).map(([k,l])=>{
    const o=latest(key,k),max=Math.max(.1,...o.data.filter(Number.isFinite).map(Math.abs));
    return `<div class="card"><div class="row"><h3>${l}</h3></div><div class="resultnumber"><b>${mg(k,o.v)}</b><span>${qLabel(o.when)}</span></div><p class="note">${basis[k]}${o.flag?' · '+flagText(o.flag):''} ${o.source?link(o.source,'Source'):''}</p>
    <div class="minis">${o.data.map((v,i)=>Number.isFinite(v)?`<div><span>${mg(k,v)}</span><div><i style="height:${Math.abs(v)/max*47}%;${v<0?'top:50%;background:var(--hot)':'bottom:50%'}"></i></div><span>${qLabel(o.dates[i]).replace(' 20',' ’')}</span></div>`:'').join('')||'No reported value for this period'}</div></div>`}).join('')}</div>
    <div class="card after"><div><div class="brow">Credit challenge</div><h3>${names[key]} · ${books[b]}</h3>
    <p>${s.i===0?'Opening quarter in this sample.':'Segment NPL change '+bp(change())+' QoQ. Whole-book Stage 2 change '+bp(change(key,'s2'))+' QoQ.'} ${retail?'Check income verification and loan-to-value bands. Review arrears by origination vintage and employment sector.':'Cross-check borrower leverage, interest resets, sector mix and covenant exceptions. Request Stage 2 flows by segment before attributing a shift.'}</p></div>
    <div><div class="brow">Decision to examine</div><h3>${retail?'When should monitoring intensify?':'Is the borrower still resilient?'}</h3><p>${retail?'Test whether an early warning warrants escalation before payments are missed.':'Stress cash generation and debt service separately from the market indicators.'}</p><button class="outline" data-case="${retail?'watch':'cash'}">Open EBA case</button></div></div>
    <section class="card matrix"><h2>Market comparison</h2><p class="note">Latest available reference period through ${qLabel(currentQ())}. Periods differ. A dash means no eligible observation.</p>
    <div class="table"><table><thead><tr><th>Market</th><th>Segment NPL</th><th>Stage 2</th><th>Unemployment</th><th>House prices</th><th>Bankruptcies</th></tr></thead><tbody>
    ${countries.map(c=>`<tr class="${c===key?'selected':''}"><th><button data-country="${c}">${country(c)}</button></th><td>${pct(obs(c))}</td><td>${pct(obs(c,'s2'))}</td>${Object.keys(seriesNames).map(k=>{const z=latest(c,k);return '<td>'+mg(k,z.v)+(z.flag?' · '+flagText(z.flag):'')+'<small>'+qLabel(z.when)+'</small></td>'}).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Stage 2 covers the whole loan book. National bankruptcy procedures differ. Declarations do not measure credit defaults. Macroeconomic observations provide context, without estimating a causal impact. See Sources for data vintages.</p></section>`;
}
function dataLinks(){
 const prev=[s.i,s.i-1,s.i-4].filter(i=>i>=0);
 return [...new Set(prev.map(i=>eba.sources[eba.quarters[i]]))].map(u=>link(u,edition(u))).concat(Object.entries(seriesNames).map(([k,l])=>{const m=latest(s.market,k);return m.source?link(m.source,l+' · '+qLabel(m.when)):''}).filter(Boolean)).join(' · ')
}
function edition(url){
 const match=decodeURIComponent(url).match(/Q([1-4])[^0-9]*(20[0-9]{2})/i);
 return match?'EBA Q'+match[1]+' '+match[2]:'EBA Risk Dashboard'
}
function sourceLog(){
 return [...new Set(Object.values(eba.sources))].map(u=>'<div class="sourceRow">'+link(u,edition(u))+'<span>'+eba.quarters.filter(q=>eba.sources[q]===u).map(qLabel).join(' · ')+'</span></div>').join('');
}
function dialog(title,html){
 Motion.stop();
 $('dialogContent').innerHTML='<h2 id="modalTitle">'+title+'</h2>'+html;
 $('modal').showModal();$('modal').scrollTop=0;
}
function methods(){
 dialog('Sources & methodology',`<p>Independent research by Mariia Nyaas. The lab displays the most recently verified releases. Periods are observation dates. Historical replay can include revisions published later, so it is unsuitable for vintage backtesting. No individual bank’s exposures, limits or borrower records are used.</p>
 <div class="refs">${dataLinks()}</div>
 <details class="audit"><summary>Coverage and validation</summary><p>${eba.quarters.length} quarters · ${countries.length} markets · ${Object.keys(books).length} portfolios. The credit series contains ${eba.quarters.length*countries.length*Object.keys(books).length} segment NPL ratios and ${eba.quarters.length*countries.length} wider Stage 2 ratios. ${Object.values(seriesNames).length} macro indicators have separate release calendars.</p>
 <p>For the 26 December 2026 edition, 390 credit observations were checked against EBA tables. The Q2 2025 Iceland residential collateral ratio uses the 1.0% figure in the Q3 2025 edition. New credit quarters must be consecutive, complete for all five countries and linked to the source. Revisions to existing EBA values require review.</p>
 <p>The stress calculation was cross-checked against an independent balance sheet with 100 million opening units, including negative net flows and equality at the limit. The six presentation chapters and the brief use the same selected scenario. The tests verify arithmetic and consistency. They do not validate predictive power.</p>
 <p>${freshness()}</p></details>
 <h3>Quarterly credit observations</h3>
 <p>European Banking Authority Risk Dashboard, statistical annex, loans at amortised cost. Gross non-performing loans (NPLs) divided by gross loans in the same category. FINREP F 18.00, columns 0060 and 0010. Households and loans secured by residential property are rows 0150 and 0160. Non-financial companies, SMEs and loans secured by commercial property are rows 0120, 0130 and 0140.</p>
 <p>IFRS 9 Stage 2 is measured across loans at amortised cost, relative to stages 1–3 and purchased or originated credit-impaired loans. It cannot identify migration in an individual segment. Each country represents the EBA reporting sample, including subsidiaries. Borrower geography can differ and samples can change. No country totals are added.</p>
 <p>The weekly refresh checks for new quarters. Historical credit ratios retain the edition recorded below. Changes use published ratios rounded to 0.1 percentage point. One basis point (bp) equals 0.01 percentage point. The earliest quarter has no prior comparison.</p>
 ${sourceLog()}
 <h3>Risk map</h3><p>The horizontal axis shows the segment NPL ratio. The vertical axis shows the change over four quarters. A split point indicates the same reported coordinates. The first four quarters support the annual comparison and appear in History. Lines link quarterly observations, with no estimates between them. The denominator check solves for the change in total loans if the NPL balance stays constant. Market medians are unweighted.</p>
 <h3>Reverse stress calculation</h3>
 <p>Take 100 units of gross loans with NPL balance N. Let x be the net NPL addition in basis points of performing loans after netting cures, disposals and write-offs. Let g be total loan growth in decimal units, and L a limit in percentage points.</p>
 <p class="formula">Closing ratio = [N + (100 − N) × x / 10,000] / (1 + g)<br>Break-even x = 10,000 × [L × (1 + g) − N] / (100 − N)</p>
 <p>The waterfall assigns additions first and changes the denominator second. Closing margin measures the distance to the limit in ratio basis points. Break-even additions use a different denominator. A negative result requires a net reduction. Rounding sensitivity uses N ± 0.05 points, with balances floored at zero. The band measures published precision only. The break-even control rounds to the nearest whole basis point.</p>
 <p>The illustrative limits and near-limit marker at 85% of the limit are user scenarios. The gauge ends at 125% and the number continues beyond that. These assumptions have no regulatory status. The EBA 5% test concerns the institution and its reporting perimeter.</p>
 <h3>Macroeconomic readings</h3>
 <p>OECD quarterly data, unemployment ages 15+ as a share of the labour force, seasonally adjusted. Eurostat all-dwelling nominal house price change, annual. Eurostat business bankruptcy declarations, quarterly change, seasonally and calendar adjusted. Older readings are dated. Eurostat flags appear beside the observation where available. Imputed values are supplied by the statistical agency. Provisional readings can be revised. Raw status codes are retained in the CSV. Blanks indicate an unverified or unavailable value. Country-level procedures differ. Macro data provide context only. Missing data remain blank in the CSV.</p>
 <h3>Credit guidance</h3><p>Illustrative second-line assessments based on EU references as of 26 December 2026. The underlying legal texts and local application must be checked before taking an actual credit decision.</p>
 <div class="sourcelist">${Object.keys(caseNames).map(k=>'<p><b>'+caseNames[k]+'</b> '+refLinks(k)+'</p>').join('')}</div><button data-act="csv" class="primary">Export data · CSV</button>`);
}
function download(){
 const rows=[['country','portfolio','period','npl_pct','broad_stage2_pct','unemployment_15plus_pct','house_prices_yoy_pct','bankruptcy_qoq_pct','eba_source','scenario_limit_pct','scenario_net_added_bp_performing','scenario_growth_pct','scenario_closing_pct','scenario_margin_bp','scenario_break_even_bp_performing','scenario_status','u_source','hpi_source','bk_source','hpi_flags','bk_flags']];
 countries.forEach(c=>Object.keys(books).forEach(b=>eba.quarters.forEach((q,i)=>{
   const j=macro.quarters.indexOf(q),r=sim(c);
   const test=b===s.book&&i===s.i?[s.limit,s.flow,s.growth,r.infeasible?'':round(r.end,6),r.infeasible?'':round(r.thresholdGap,6),round(r.capacity,6),r.status]:Array(7).fill('');
   rows.push([c,books[b],q,obs(c,b,i),obs(c,'s2',i),labour.values[c][labour.quarters.indexOf(q)],macro.values[c].hpi[j],macro.values[c].bk[j],eba.sources[q],...test,...['u','hpi','bk'].map(k=>dataset.origins?.[k]?.[q]?.[c]||dataset.references[k][q]||''),macro.flags[c].hpi[j],macro.flags[c].bk[j]])
 })));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));a.download='Nordic-Credit-'+s.book+'-'+currentQ()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500);
}
function applyScenario(f,g){
 s.flow=Math.min(1000,Math.max(minFlow(obs()),Math.round(f)));s.growth=Math.min(20,Math.max(-20,Math.round(g)));
 render();
}
function render(){
 Motion.stop();if(s.i===0)s.mode='ratio';
 lead();$('screen').innerHTML=({overview,stress,macro:macroCards,cases,motion:Motion.html})[s.tab]();
 if(s.tab==='overview'){lines();gauge()}
 if(s.tab==='stress')stressResult();
 if(s.tab==='motion')Motion.mount();
 document.body.dataset.view=s.tab;
}
function book(k){if(k!==s.book){s.book=k;s.limit=caps[k]}}
function init(){
 const route=location.hash.slice(1).split('/');
 if(['stress','cases','macro','motion'].includes(route[0]))s.tab=route[0];
 if(Object.hasOwn(caseNames,route[1]))s.case=route[1];
 s.i=eba.quarters.length-1;
 $('market').innerHTML=selectOptions(names,s.market);$('book').innerHTML=selectOptions(books,s.book);
 $('date').innerHTML=eba.quarters.map((q,i)=>'<option value="'+i+'">'+qLabel(q)+'</option>').reverse().join('');
 $('market').onchange=e=>{s.market=e.target.value;render()};
 $('book').onchange=e=>{book(e.target.value);render()};
 $('date').onchange=e=>{s.i=+e.target.value;if(!s.i)s.mode='ratio';render()};
 $('present').onclick=present; $('checkline').innerHTML=freshness();
 $('memo').onclick=memo;$('method').onclick=methods;$('close').onclick=()=>$('modal').close();
 $('modal').onclick=e=>{const b=$('modal').getBoundingClientRect();if(e.target===$('modal')&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))$('modal').close()};
 document.addEventListener('click',e=>{
   const btn=e.target.closest('button');if(!btn)return;
   const d=btn.dataset;let top=false;
   if(d.tab){s.tab=d.tab;top=true}
   else if(d.case){top=s.tab!=='cases';s.case=d.case;s.tab='cases'}
   else if(d.mode)s.mode=d.mode;
   else if(d.preset){[s.flow,s.growth]=d.preset.split(',').map(Number);top=d.surface!==undefined}
   else if(d.country){s.market=d.country;top=!!btn.closest('.matrix')&&s.tab!=='stress'}
   else if(d.cell){let [c,b]=d.cell.split('-');s.market=c;book(b);top=true}
   else if(d.act==='solve'){applyScenario(sim().capacity,s.growth);return}
   else if(d.act==='reset'){s.flow=70;s.growth=-4;s.limit=caps[s.book]}
   else if(d.act==='resetcase')inputs[s.case]={...original[s.case]};
   else if(d.act==='peers')s.peer=!s.peer;
   else if(d.act==='csv')return download();
   else if(d.act==='print')return window.print();
   else if(d.act==='method')return methods();
   else return;
   render();if(d.tab||d.case)history.replaceState(null,'',location.pathname+location.search+(s.tab==='overview'?'':'#'+s.tab+(s.tab==='cases'?'/'+s.case:'')));if(top)window.scrollTo(0,0);
 });
 $('screen').addEventListener('input',e=>{
   const t=e.target;if(s.tab==='motion'||!['checkbox','range'].includes(t.type))return;
   const val=t.type==='checkbox'?t.checked:+t.value;
   if(t.type==='range'){
     t.style.setProperty('--pct',100*(val-t.min)/(t.max-t.min)+'%');
     $('v-'+t.id).textContent=(t.dataset.sign==='true'?signed:fmt)(val,+t.dataset.dec)+t.dataset.unit;
   }
   if(s.tab==='cases'){inputs[s.case][t.id]=val;$('decision').innerHTML=decision(caseContent(s.case))}
   else {s[t.id]=val;if(s.tab==='overview'){gauge();lines()}else stressResult()}
 });
 window.addEventListener('resize',()=>{if(s.tab==='overview')lines()});
 render();
}
async function loadPanel(){
 const resp=await fetch('./feed.json?v='+Math.floor(Date.now()/60000),{cache:'no-store',credentials:'omit'});
 if(!resp.ok)throw Error('Feed access');
 dataset=await resp.json();({eba,macro,labour}=dataset);Core.checkSeries(eba);init();
}
window.addEventListener('DOMContentLoaded',()=>loadPanel().catch(e=>{console.error(e);$('screen').innerHTML='<p class="card">Verified data could not be loaded. <a href="./">Reload this page</a></p>'}));
