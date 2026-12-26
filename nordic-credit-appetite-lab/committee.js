'use strict';
function freshness(){
 const stamp=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Oslo'});
 const checks=Object.entries({eba:'EBA',u:'OECD',hpi:'House prices',bk:'Bankruptcies'}).map(([k,l])=>{
  const z=dataset.checks[k];
  return z?l+' · '+qLabel(z.period)+' (checked '+stamp(z.at)+')':l+' · base edition';
 });
 return '<strong>Data checks</strong> &nbsp; '+checks.join(' &nbsp; / &nbsp; ');
}
function figures(){
 const a=sim(),d=change(),stage=change(s.market,'s2'),y=change(s.market,s.book,4),m=median(countries.map(c=>obs(c)));
 const desc=v=>v===0?'held steady':v>0?'rose':'fell';
 const type={sme:'SME',hh:'Household',nfc:'Corporate',mortgage:'Mortgage',cre:'CRE-backed'}[s.book];
 const title=d===null?type+' NPLs at '+pct(obs())+'.':type+' NPL ratio '+desc(d)+'. Whole-book Stage 2 '+desc(stage)+'.';
 const action=a.uncertain?'Request unrounded balances before classifying the scenario.':a.thresholdGap<0?'Request a mitigation plan for the '+fmt(-a.thresholdGap,1)+' bp stressed excess.':a.status==='Near limit'?'Review the '+fmt(a.thresholdGap,1)+' bp margin before increasing exposure.':'Continue monitoring under the tested assumptions.';
 const challenge=d===null?'Establish a baseline and obtain the preceding quarter before assessing changes.':stage>0?'Check whether Stage 2 inflows are concentrated in this segment.':d>0?'Separate new defaults from cures, write-offs and changes in total lending.':'Reconcile the change in NPLs with new defaults, cures and changes in lending.';
 const conclusion='The market sample cannot establish an individual bank’s position.';
 const detail='At '+signed(s.growth,0)+'% loan growth, a net change of '+bp(s.flow)+' of opening performing loans takes the NPL ratio to '+pct(a.end,2)+' against an illustrative limit of '+pct(s.limit,2)+'.';
 const breakAt='At this growth rate the break-even net change is '+bp(a.capacity,1)+'. '+(a.capacity<0?'A reduction is needed to reach the limit.':'');
 const evidence='Portfolio Risk should return at the next committee with internal balances, migration by vintage, cures, write-offs and a reconciliation to the approved limit.';
 return {a,d,stage,y,m,title,action,challenge,conclusion,detail,breakAt,evidence};
}
function macroRows(){
 return Object.entries(seriesNames).map(([k,name])=>{
  const z=latest(s.market,k);
  return {name,measure:basis[k]+(z.flag?' · '+flagText(z.flag):''),v:mg(k,z.v),when:z.when?qLabel(z.when)+(z.when<currentQ()?' · lagged':''):'Unavailable',url:z.source};
 });
}
function memo(){
 const x=figures(),a=x.a,c=caseContent(s.case);
 dialog('Credit committee brief',`
 <div class="row"><strong>${country(s.market)} · ${books[s.book]} · ${qLabel(currentQ())}</strong><button data-act="print" class="primary">Print / PDF</button></div>
 <h3>${x.action}</h3><p>${x.title} ${x.challenge} ${x.conclusion}</p>
 <p>Segment NPL ratio <b>${pct(obs())}</b> · QoQ ${bp(x.d)} · YoY ${bp(x.y)} · Nordic median ${pct(x.m)}.<br>Stage 2 across the reporting sample <b>${pct(obs(s.market,'s2'))}</b> · QoQ ${bp(x.stage)}.</p>
 <h3>Scenario · ${a.status}</h3><p>${x.detail} Closing margin ${bp(a.thresholdGap,1)}. Published rounding gives a range of ${pct(a.low,2)} to ${pct(a.high,2)}. ${x.breakAt}</p>
 <h3>Economic context</h3><p>${macroRows().map(z=>z.name+' '+z.v+' · '+z.measure+' · '+z.when).join('<br>')}</p>
 <h3>Follow-up</h3><p>${x.evidence}</p><div class="refs">${dataLinks()}</div>
 <label class="check optCase"><input type="checkbox" id="optCase">Include separate EBA exercise · ${caseNames[s.case]}</label>
 <section id="caseAnnex" hidden><h3>Illustrative EBA exercise · ${c.title}</h3><p>${c.record}</p><p><b>${c.head}.</b> ${c.why} ${c.action}</p><p>Evidence · ${c.proof}</p><div class="refs">${refLinks(s.case)}</div></section>
 <p class="fine">Independent research · public aggregates and hypothetical stress assumptions. No internal credit decision is implied.</p>`);
 $('optCase').onchange=e=>$('caseAnnex').hidden=!e.target.checked;
}
const chapters=['Opening','Trajectory','Peers','Economy','Limit test','Decision'];
const deck={pos:0,rate:1,running:false,timer:null,stamp:0,slide:-1,frame:-1,resume:false};
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
function deckHTML(i){
 const x=figures(),a=x.a,headline=t=>'<h2>'+t+'</h2>',stat=(l,v)=>'<div><span>'+l+'</span><b>'+v+'</b></div>';
 const graph='<div id="deckGraph"></div>';
 const pair=(v,w)=>'<div class="ccPair">'+v+'<div class="ccFigures">'+w+'</div></div>';
 const note=v=>'<p class="ccNote">'+v+'</p>';
 if(i===0)return headline(x.title)+pair(graph,stat('NPL ratio · '+bp(x.d)+' QoQ',pct(obs()))+stat('Stage 2 · '+bp(x.stage)+' QoQ',pct(obs(s.market,'s2'))))+note('Gold tracks '+names[s.market]+'. Stage 2 covers the whole loan book. '+x.challenge);
 if(i===1)return headline(s.i>=4?'Where is risk building?':'Opening credit observations')+pair(graph,stat('Replay period','<span id="frameLabel"></span>')+stat('Selected NPL ratio','<span id="frameNPL"></span>')+stat('Change over one year','<span id="frameYoY"></span>'))+note(s.i>=4?'Higher positions mean faster annual deterioration. Moving right means a higher NPL ratio. Split markers have identical readings.':'A full year is needed to measure annual change. Only the observed quarters are shown.');
 if(i===2){
  const v=Math.round((obs()-x.m)*100);
  const headlineText=names[s.market]+(v===0?' matches the Nordic median.':' is '+Math.abs(v)+' bp '+(v>0?'above':'below')+' the Nordic median.');
  const same=countries.filter(c=>c!==s.market&&obs(c)===obs()&&x.y!==null&&change(c,s.book,4)!==x.y);
  const insight=same.length?names[s.market]+' and '+names[same[0]]+' both report '+pct(obs())+' today. The annual changes are '+bp(x.y)+' and '+bp(change(same[0],s.book,4))+' respectively.':'Five EBA reporting markets. Compare changes alongside levels.';
  const peerRows=countries.slice().sort((a,b)=>obs(b)-obs(a)).map(c=>`<tr class="${c===s.market?'ccPick':''}"><th>${country(c)}</th><td>${pct(obs(c))}</td><td>${bp(change(c))}</td><td>${bp(change(c,s.book,4))}</td></tr>`).join('');
  return headline(headlineText)+pair(''+'<table class="ccPeers"><thead><tr><th>Market</th><th>NPL</th><th>QoQ</th><th>YoY</th></tr></thead><tbody>'+peerRows+'</tbody></table>',stat('Unweighted median',pct(x.m))+stat('Annual change · '+s.market,bp(x.y)))+note(insight+' Differences in coverage and loan mix can affect the ranking.');
 }
 if(i===3)return headline('What could weaken repayment capacity?')+'<div class="ccMacro">'+macroRows().map(z=>'<div>'+stat(z.name,z.v)+'<p>'+z.measure+'<br>'+z.when+'</p></div>').join('')+'</div>'+note((['hh','mortgage'].includes(s.book)?'Test income loss and refinancing costs against borrower cash flow.':'Check arrears and refinancing needs by sector against internal borrower data.')+' Observations can lag the credit quarter. No causal link is assumed.');
 if(i===4)return headline(a.status+' · '+pct(a.end,2)+' vs '+pct(s.limit,2))+pair(graph,stat('Net addition · performing base',bp(s.flow))+stat('Loan growth',signed(s.growth,0)+'%')+stat('Break-even net change',bp(a.capacity,1)))+note('Gold marks the rounding band. The closing ratio could range from '+pct(a.low,2)+' to '+pct(a.high,2)+' due to publication precision alone. The limit is illustrative.');
 return headline(x.action)+'<div class="ccAsk"><div>'+stat('Closing margin',bp(a.thresholdGap,1))+'<p>'+x.detail+' '+x.breakAt+'</p></div><div><h3>Evidence requested</h3><p>'+x.challenge+' '+x.evidence+'</p></div></div>'+note(x.conclusion+' The committee brief records these assumptions and the source editions.');
}
function drawSlide(force=false){
 const d=deck, i=Math.min(5,Math.floor(d.pos/30));
 if(i!==d.slide||force){
  d.frame=-1;d.slide=i;
  $('chapter').textContent='0'+(i+1)+' / 06    ·    '+chapters[i];
  $('stage').innerHTML=deckHTML(i);$('stage').scrollTop=0;
  $('examine').textContent=i===5?'Open brief':i===4?'Edit stress':'Inspect data';
  for(const b of $('steps').children)b.setAttribute('aria-pressed',String(+b.dataset.go===i));
  if(i===0)Motion.plotIn($('deckGraph'),'line',s.i);
  if(i===4)Motion.frontierIn($('deckGraph'));
 }
 if(i===1){
  const first=s.i>=4?4:0,at=Math.min(s.i,first+Math.floor((d.pos-30)/27*(s.i-first+1)));
  if(d.frame!==at){
   Motion.plotIn($('deckGraph'),s.i>=4?'trail':'line',at,d.frame>=0&&d.frame+1===at);d.frame=at;
   $('frameLabel').textContent=qLabel(eba.quarters[at]);$('frameNPL').textContent=pct(obs(s.market,s.book,at));
   $('frameYoY').textContent=at>=4?bp(Math.round((obs(s.market,s.book,at)-obs(s.market,s.book,at-4))*100)):'—';
  }
 }
 $('runtime').textContent=clock(d.pos)+' / 3:00';
 $('ccProgress').style.width=100*d.pos/180+'%';
 $('back').disabled=!i;$('forward').disabled=i===5;
 $('toggleCC').textContent=d.running?'Pause':d.pos>=180?'Replay':'Play';
}
function runDeck(go){
 const d=deck;
 clearInterval(d.timer);d.running=go;
 if(go&&d.pos>=180)d.pos=0;
 d.stamp=performance.now();
 if(go)d.timer=setInterval(()=>{
  const now=performance.now();d.pos=Math.min(180,d.pos+(now-d.stamp)*d.rate/1000);d.stamp=now;
  if(d.pos>=180){clearInterval(d.timer);d.running=false}
  drawSlide();
 },125);
 drawSlide();
}
function moveDeck(i){
 deck.pos=Math.max(0,Math.min(5,i))*30;runDeck(deck.running);
}
function present(){
 Motion.stop();
 const t=$('theatre'),d=deck,restore=d.resume;
 if(!restore){d.pos=0;d.rate=1}
 if(restore&&d.inspect&&d.inspect.i===s.i&&d.inspect.market===s.market&&d.inspect.book===s.book){
  s.i=d.inspect.through;render();
 }
 d.inspect=null;
 d.resume=false;d.slide=-1;d.frame=-1;
 $('present').lastChild.textContent='Committee presentation';
 t.innerHTML=`<div class="ccShell">
 <div class="ccTop"><div><strong>Mariia Nyaas</strong><span>Credit Committee Presentation</span></div><button id="exitCC" aria-label="Close presentation">Close ×</button></div>
 <div class="ccHead"><span id="chapter" class="brow"></span><span>${country(s.market)} · ${books[s.book]} · ${qLabel(currentQ())}</span></div>
 <section id="stage"></section>
 <nav id="steps" aria-label="Chapters">${chapters.map((l,i)=>'<button data-go="'+i+'"><b>0'+(i+1)+'</b> <span>'+l+'</span></button>').join('')}</nav>
 <div class="track"><div id="ccProgress"></div></div>
 <div class="ccTools"><button id="back" aria-label="Previous slide">←</button><button class="primary" id="toggleCC">Pause</button><button id="forward" aria-label="Next slide">→</button>
 <button id="speedCC">${d.rate}×</button><output id="runtime"></output><button class="secondary" id="examine"></button></div></div>`;
 t.onclose=()=>{clearInterval(d.timer);d.running=false};
 t.showModal();
 $('exitCC').onclick=()=>t.close();
 $('speedCC').onclick=e=>{d.rate=d.rate===1?2:d.rate===2?.5:1;e.target.textContent=d.rate+'×'};
 $('toggleCC').onclick=()=>runDeck(!d.running);
 $('back').onclick=()=>moveDeck(d.slide-1);$('forward').onclick=()=>moveDeck(d.slide+1);
 $('steps').onclick=e=>{const b=e.target.closest('button');if(b)moveDeck(+b.dataset.go)};
 $('examine').onclick=()=>{
  runDeck(false);t.close();
  if(d.slide===5){memo();return}
  if(d.slide===1&&d.frame>=0){
   d.inspect={through:s.i,i:d.frame,market:s.market,book:s.book};s.i=d.frame;
  }
  d.resume=true;$('present').lastChild.textContent='Resume presentation';
  s.tab=['overview','motion','motion','macro','stress'][d.slide];
  history.replaceState(null,'',location.pathname+location.search+'#'+s.tab);
  render();window.scrollTo(0,0);
 };
 t.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();moveDeck(d.slide+(e.key==='ArrowLeft'?-1:1))}
  if(e.code==='Space'&&!e.repeat){e.preventDefault();runDeck(!d.running)}
 };
 runDeck(!restore);
}
window.addEventListener('resize',()=>{if($('theatre').open)drawSlide(true)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&$('theatre').open)runDeck(false)});

