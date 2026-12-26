(() => {
'use strict';
// The application owns country, quarter, segment and scenario. Only replay state is local.
let view='trail', order='change', speed=1, playing=false, timer, observer, root;
const node=id=>document.getElementById('mtn-'+id);
const from=()=>view==='trail'?4:0;
const end=()=>eba.quarters.length-1;
const q=i=>qLabel(eba.quarters[i]);
const short=i=>q(i).replace(' 20',' ’');
const delta=(a,b)=>Math.round((a-b)*100);
const sign=n=>signed(n,0);
const colorSet=()=>Object.fromEntries(countries.map(c=>[c,mark(c)]));
const ceiling=(n,L,g)=>simulate(n,L,0,g).capacity;
function stats(){
 const i=s.i;
 const middle=countries.map(c=>eba.values[c][s.book][i]).sort((x,y)=>x-y)[2];
 return countries.map(c=>{
  const v=eba.values[c][s.book],n=v[i];
  return {c,n,m:middle,gap:delta(n,middle),q:i?delta(n,v[i-1]):null,y:i>=4?delta(n,v[i-4]):null,history:v.slice(0,i+1)};
 });
}
function largest(){
 let best=0,magnitude=-1;
 const a=eba.values[s.market][s.book];
 for(let i=Math.max(1,from());i<a.length;i++){
  const move=Math.abs(delta(a[i],a[i-1]));
  if(move>=magnitude){best=i;magnitude=move}
 }
 return best;
}
function marks(start,last,count){
 const steps=Math.min(last-start,count);
 if(!steps)return [start];
 return Array.from({length:steps+1},(_,k)=>start+Math.round(k*(last-start)/steps));
}
const path=(p,att)=>'<path d="M'+p.map(t=>t.map(x=>+x.toFixed(2)).join(' ')).join('L')+'" fill="none" '+att+'/>';
const txt=(x,y,t,anchor='middle',cls='')=>`<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}">${t}</text>`;
const point=(x,y,r,fill,att='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${att}/>`;
const startSvg=(w,h,title)=>`<svg class="mtn-svg" role="img" aria-label="${title}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
const bound=(n,l,h)=>Math.min(h,Math.max(l,n));
function ticks(min,max,step){const t=[];for(let i=min;i<=max+1e-6;i+=step)t.push(i);return t}
function plotIn(el,mode='trail',index=s.i,animate=false){
 drawPlot(el,mode,index,false,animate);
}
function drawPlot(el,mode,index,interactive,update){
 const last=end(),at=bound(index,0,last),isMap=mode==='trail'&&at>=4,first=isMap?4:0;
 const W=el.clientWidth,H=el.clientHeight,mobile=W<520;
 if(!W||!H)return;
 update=update&&at>first;
 const colors=colorSet();
 const left=mobile?38:52,right=W-(isMap?15:mobile?42:92),top=32,bottom=H-39,width=right-left,height=bottom-top;
 const all=countries.map(c=>eba.values[c][s.book]),max=Math.max(...all.flat()),xs=max>2.5?1:.5;
 const xmax=Math.ceil((max+.12)/xs)*xs;
 const changes=all.flatMap(v=>v.slice(4).map((n,i)=>delta(n,v[i])));
 const spread=Math.max(0,...changes)-Math.min(0,...changes);
 const ys=spread>300?100:spread>120?50:20;
 const high=isMap?Math.ceil((Math.max(0,...changes)+ys*.175)/ys)*ys:xmax;
 const low=isMap?Math.floor((Math.min(0,...changes)-ys*.175)/ys)*ys:0;
 const X=x=>left+x/(isMap?xmax:(last||1))*width;
 const Y=y=>bottom-(y-low)*height/(high-low);
 const coords=(v,i)=>isMap?[X(v[i]),Y(delta(v[i],v[i-4]))]:[X(i),Y(v[i])];
 const range=ticks(first,at,1);
 let svg=startSvg(W,H,(isMap?'NPL ratio against year-on-year change':'NPL ratios over time')+' · '+q(at));
 if(isMap)svg+=`<rect x="${left}" y="${top}" width="${width}" height="${Y(0)-top}" fill="#fca87e" opacity=".056"/><rect x="${left}" y="${Y(0)}" width="${width}" height="${bottom-Y(0)}" fill="#53ccbc" opacity=".045"/>`;
 svg+=txt(left,16,isMap?'Annual change · bp':'NPL ratio · %','start','axisTitle');
 if(isMap)svg+=txt(right,16,W<290?'NPL %':'NPL ratio · %','end','axisTitle');
 for(const t of ticks(low,high,isMap?ys:xs))svg+=path([[left,Y(t)],[right,Y(t)]],'class="'+(t===0?'mtn-zero':'mtn-grid')+'"')+txt(left-9,Y(t)+4,isMap?sign(t):pct(t,xs===.5?1:0),'end');
 const xt=isMap?ticks(0,xmax,xs):marks(0,last,Math.max(1,Math.floor(width/62)));
 xt.forEach((t,i)=>{
   if(isMap&&i>0 && i<xt.length-1 && (i%Math.ceil((xt.length-1)*38/width)||X(xmax)-X(t)<35))return;
   svg+=path([[X(t),top],[X(t),bottom]],'class="mtn-grid"')+txt(X(t),bottom+23,isMap?pct(t,xs===.5?1:0):short(t));
 });
 
 if(!isMap)svg+=path([[X(at),top],[X(at),bottom]],'stroke="#c8d7e3" stroke-opacity=".44" stroke-dasharray="3 4"');
 const order=countries.filter(c=>c!==s.market).concat(s.market);
 const dots=order.map(c=>{const v=eba.values[c][s.book];const [x,y]=coords(v,at);return {c,x,y,v}});
 for(const {c,x,y,v} of dots){
   const on=c===s.market,color=colors[c],arr=range.map(i=>coords(v,i));
   if(!isMap&&on&&arr.length>1)svg+=`<path d="M${arr.join(' L')}L${x} ${bottom} L${left} ${bottom}Z" fill="${color}" opacity=".06"/>`;
   for(let j=1;j<arr.length;j++){
     const alpha=isMap?(.1+.9*((j/arr.length)**1.45))*(on?1:.58):on?1:.66;
     const att='stroke="'+color+'" stroke-width="'+(on?3:1.9)+'" opacity="'+alpha+'" stroke-linecap="round"';
     svg+=path([arr[j-1],arr[j]],att+(update&&j===arr.length-1?' class="mtn-draw" pathLength="1"':''));
     const [xx,yy]=arr[j-1];svg+=point(xx,yy,on?3:2.3,color,'opacity="'+alpha+'"');
   }
 }
 let labels='',rects=[];
 const rail=[...dots].sort((a,b)=>a.y-b.y||a.c.localeCompare(b.c));
 if(!isMap){
   let edge=top-3;
   for(const z of rail){z.labelY=Math.max(edge,z.y-12);edge=z.labelY+28}
   edge=bottom-21;
   for(const z of rail.reverse()){z.labelY=Math.min(edge,z.labelY);edge=z.labelY-28}
 }
 for(const dot of [...dots].reverse()){
   const {c,x,y}=dot,focus=c===s.market;
   const text=mobile?c:names[c],w=mobile?35:Math.max(70,Math.round(text.length*7.7+18)),h=24;
   let best=1e9,L,T;
   const opts=isMap?[ [14,-12],[-w-14,-12],[10,-35],[-w-10,-35],[10,11],[-w-10,11],[-w/2,18],[-w/2,-42] ]:[[14,-12],[-w-14,-12]];
   for(const [i,[dx,dy]] of opts.entries())for(let e of [0,28,-28,56,-56,84,-84,112,-112,140,-140,168,-168]){
     const l=bound(x+dx,left-3,W-w-1),t=bound(y+dy+e,top-5,bottom-h+3);
     const loss=i*(isMap?2:100)+Math.abs(e)+Math.abs(x+dx-l)+Math.abs(y+dy+e-t)+rects.filter(([a,b,r,f])=>a<l+w+2&&r>l-2&&b<t+h+3&&f>t-3).length*2000+
     dots.filter(o=>l-10<o.x&&l+w+10>o.x&&t-10<o.y&&t+h+10>o.y).length*600;
     if(loss<best){best=loss;L=l;T=t}
   }
   if(!isMap){T=dot.labelY;L=Math.min(x+14,W-w-1)}
   rects.push([L,T,L+w,T+h]);
   svg+=path([[x,y],[bound(x,L,L+w),bound(y,T,T+h)]],'class="mtn-guide" stroke="'+colors[c]+'" opacity=".7"');
   const title=names[c]+' · '+pct(dot.v[at])+' · '+(at>=4?bp(delta(dot.v[at],dot.v[at-4]))+' YoY':q(at));
   labels+='<g class="mtn-tag" '+(interactive?'data-m-country="'+c+'"':'')+'><title>'+title+'</title><rect x="'+L+'" y="'+T+'" width="'+w+'" height="'+h+'" rx="5" fill="'+(focus?colors[c]:'#0b1e33')+'"/><text x="'+(L+w/2)+'" y="'+(T+16)+'" text-anchor="middle" style="fill:'+(focus?'#09182a':colors[c])+'">'+text+'</text></g>';
 }
 if(isMap&&!mobile){
  for(const [y,label,cls] of [[top+21,'RISING','north'],[bottom-13,'FALLING','south']]){
   const clear=![...rects,...dots.map(d=>[d.x-9,d.y-9,d.x+9,d.y+9])].some(([x,t,r,b])=>x<left+88&&r>left+7&&t<y+6&&b>y-15);
   if(clear&&Math.abs(y-Y(0))>15)svg+=txt(left+13,y,label,'start',cls);
  }
 }
 const grouped=new Map();
 for(const {x,y,c} of dots){
   const id=x+','+y;
   if(!grouped.has(id))grouped.set(id,[]);
   grouped.get(id).push(c)
 }
 for(const [k,cs] of grouped){
  const [x,y]=k.split(',').map(Number);
  const focus=cs.includes(s.market),color=colors[cs.at(-1)];
  if(update&&cs.length===1){
    const [xx,yy]=coords(eba.values[cs[0]][s.book],at-1);
    svg+='<g class="mtn-arrive" style="--fromX:'+(xx-x)+'px;--fromY:'+(yy-y)+'px">';
  }
  if(focus)svg+=point(x,y,17,color,'fill-opacity=".13"')+point(x,y,12,'none','stroke="'+color+'" stroke-opacity=".55"');
  if(cs.length===1)svg+=point(x,y,focus?7:5.8,color,'stroke="#09172b" stroke-width="1.7"');
  else cs.forEach((c,j)=>{const p=i=>[x+8*Math.cos(i*2*Math.PI/cs.length),y+8*Math.sin(i*2*Math.PI/cs.length)];svg+='<path d="M'+x+' '+y+' L'+p(j)+' A8 8 0 0 1 '+p(j+1)+'Z" fill="'+colors[c]+'"/>'});
  if(update&&cs.length===1)svg+='</g>';
 }
 el.innerHTML=svg+'<g class="'+(update?'mtn-stepping':'')+'">'+labels+'</g></svg>';
}
function spark(v,c,w=144,h=38,full=false){
 const last=(full?end():v.length-1)||1,colors=colorSet();
 const ymax=Math.max(.1,...countries.map(k=>Math.max(...eba.values[k][s.book])))*1.04,lo=0;
 const xy=v.map((val,i)=>[5+i*(w-12)/last,h-6-(h-12)*(val-lo)/(ymax-lo)]);
 const [x,y]=xy.at(-1);
 let svg=`<svg class="mtn-spark" viewBox="0 0 ${w} ${h}" aria-hidden="true">`;
 if(full){
   svg+=path([[5,h-5],[w-7,h-5]],'stroke="#36506b"');
   if(xy.length>1)svg+=`<path d="M${xy.join(' L')}L${x} ${h-5}L5 ${h-5}Z" fill="${colors[c]}" opacity=".1"/>`;
   xy.forEach(([xx,yy])=>{svg+=point(xx,yy,2.7,colors[c])})
 }
 return svg+path(xy,'stroke="'+colors[c]+'" stroke-width="2.1" stroke-linejoin="round"')+point(x,y,full?4.6:3.4,colors[c])+'</svg>';
}
function why(a){
 const diff=a.y==null?a.q:a.y,j=a.y==null?s.i-1:s.i-4;
 if(!s.i)return 'Use this initial observation as a baseline. The next quarter adds a change measure.';
 if(!diff)return 'The ratio is unchanged from '+(a.y==null?'last quarter':'a year ago')+'. Compare new problem loans with cures, disposals and write-offs. Offsetting movements can leave the ratio flat.';
 if(a.n===0)return 'The published ratio rounds to zero. Check unrounded balances before inferring loan growth.';
 const needed=(a.history[j]/a.n-1)*100;
 return 'If the problem balance had stayed flat, total loans would have had to '+(needed<0?'shrink':'grow')+' by roughly '+pct(Math.abs(needed))+' '+(a.y==null?'in one quarter':'in one year')+'. Check the actual loan balances.';
}
function assessment(a){
 const thing=a.gap===0?'At the five-market median':Math.abs(a.gap)+' bp '+(a.gap>0?'above':'below')+' the five-market median';
 const m=plate(s.market);
 if(s.i===0)return thing+'.';
 const dir=a.q>0?'rose':a.q<0?'fell':'was flat';
 if(s.i>=4&&a.q*a.y<0)return 'The ratio '+dir+' this quarter but is still '+(a.y>0?'higher':'lower')+' than a year ago. '+thing+'.';
 if(s.i>=4&&a.q*m.q<0)return 'The segment ratio '+dir+' this quarter. Whole-book Stage 2 moved the other way ('+bp(m.q)+'). The populations differ.';
 if(a.q&&s.i>=4&&Math.abs(a.q)===Math.max(...a.history.slice(1).map((n,j)=>Math.abs(delta(n,a.history[j])))))return 'The latest '+Math.abs(a.q)+' bp '+(a.q>0?'rise':'fall')+' ranks among the largest quarterly moves since '+q(0)+'.';
 if(s.i>=5&&a.y!==null&&a.y!==0&&Math.abs(a.y)<Math.abs(a.history[s.i-1]-a.history[s.i-5])*100-.001&&a.q*a.y>0)return 'The annual gap has narrowed, though the ratio '+dir+' again this quarter. '+thing+'.';
 return thing+' of '+pct(a.m)+'. '+(a.q?'The ratio '+dir+' from '+pct(a.history.at(-2))+' this quarter.':'No quarterly change at published precision.');
}
function plate(c){const v=eba.values[c].s2;return {n:v[s.i],q:s.i?delta(v[s.i],v[s.i-1]):null,y:s.i>=4?delta(v[s.i],v[s.i-4]):null}}
function frontierIn(el,interactive=false){
 const W=el.clientWidth,H=el.clientHeight;
 if(!W||!H)return;
 const left=53,right=W-23,top=32,bottom=H-37,L=s.limit,n=eba.values[s.market][s.book][s.i];
 const lo=ceiling(n+.05,L,-20),hi=ceiling(n-.05,L,20);
 const step=Math.max(10,Math.ceil((Math.max(hi,s.flow,0)-Math.min(lo,s.flow,0))/60)*10);
 const min=Math.floor((Math.min(lo,s.flow,0)-.12*step)/step)*step,max=Math.ceil((Math.max(hi,s.flow,0)+.12*step)/step)*step;
 const X=g=>left+(g+20)*(right-left)/40,Y=f=>bottom-(f-min)*(bottom-top)/(max-min);

 const diagonal=v=>[-20,20].map(g=>[X(g),Y(ceiling(v,L,g))]);
 const high=diagonal(n-.05),low=diagonal(n+.05);
 let svg=startSvg(W,H,'Net change in NPL balances against total loan growth')+txt(left,15,W<320?'Net · bp':'Net change · bp','start','axisTitle')+txt(right,15,W<320?'Growth · %':'Loan growth · %','end','axisTitle');
 svg+=`<path d="M${left} ${top}H${right}L${high[1]} L${high[0]}Z" fill="#fd8674" opacity=".105"/>
 <path d="M${left} ${bottom}H${right}L${low[1]} L${low[0]}Z" fill="#38bfae" opacity=".12"/>
 <path d="M${high[0]}L${high[1]} L${low[1]} L${low[0]}Z" fill="#f6cc82" opacity=".36"/>`;
 for(const g of [-20,-10,0,10,20])svg+=path([[X(g),top],[X(g),bottom]],'class="mtn-grid"')+txt(X(g),bottom+23,sign(g)+'%');
 for(const f of ticks(min,max,step))svg+=path([[left,Y(f)],[right,Y(f)]],'class="'+(f?'mtn-grid':'mtn-zero')+'"')+txt(left-9,Y(f)+4,sign(f),'end');
 if(min<minFlow(n))svg+=`<rect x="${left}" y="${Y(minFlow(n))}" width="${right-left}" height="${bottom-Y(minFlow(n))}" fill="#0d1d31" opacity=".89"/>`;
 svg+=path(diagonal(n),'stroke="#f3c582" stroke-width="2.3"');
 const x=X(s.growth),y=Y(s.flow);
 svg+=path([[left,y],[x,y],[x,bottom]],'stroke="#f9ffff" opacity=".7" stroke-dasharray="3 4"')+point(x,y,13,'#fff','opacity=".16"')+point(x,y,6,'white','stroke="#081827" stroke-width="1.5"');
 el.innerHTML=svg+'</svg>';
 if(!interactive)return;
 el.onclick=e=>{
  const box=el.getBoundingClientRect(),x=(e.clientX-box.left)*W/box.width,y=(e.clientY-box.top)*H/box.height;
  if(x<left||x>right||y<top||y>bottom)return;
  const growth=Math.round(40*(x-left)/(right-left)-20);
  const flow=bound(Math.round(min+(bottom-y)*(max-min)/(bottom-top)),minFlow(n),1000);
  applyScenario(flow,growth);
 };

}

function frontierHTML(){
 return '<section class="card mtn-frontier"><div class="row"><h2>Limit boundary</h2><span class="label" id="mtn-boundary-title"></span></div>'+
 '<p class="note">Select a point to test how loan growth and the change in problem loans interact. The gold line marks break-even. Its band reflects rounding in the opening NPL ratio.</p>'+
 '<div id="mtn-boundary"></div><div class="mtn-key"><span class="sea">Below limit</span><span class="gold">Rounding sensitive</span><span class="hot">Above limit</span><span>Selected scenario</span></div>'+
 '<p class="note">Net change is measured in basis points of opening performing loans. Negative values reduce the problem balance.</p></section>';
}
let boundaryObserver,boundary;
function refreshFrontier(){
 const el=node('boundary');
 if(!el)return;
 node('boundary-title').textContent=names[s.market]+' · '+pct(s.limit,2)+' limit';
 frontierIn(el,true);
 if(boundary!==el){
  boundaryObserver?.disconnect();
  boundary=el;
  boundaryObserver=new ResizeObserver(()=>{if(el.isConnected)frontierIn(el,true)});
  boundaryObserver.observe(el);
 }
}
function html(){
 return `<div id="mtn-root">
 <section class="card mtn-canvas">
 <div class="mtn-main">
  <div class="row"><div><h2 id="mtn-title"></h2><p class="note" id="mtn-caption"></p></div>
   <div class="seg"><button data-m-mode="trail">Risk map</button><button data-m-mode="line">History</button></div>
  </div>
  <div id="mtn-plot"></div>
  <div id="mtn-markets" aria-label="Market selection">${countries.map(c=>'<button data-m-country="'+c+'"><i></i>'+names[c]+'</button>').join('')}</div>
  <div class="mtn-player">
   <div class="row">
   <button id="mtn-play" class="primary" data-m-action="play">Play</button>
   <button data-m-action="speed" id="mtn-speed" aria-label="Playback speed" title="Change replay speed"></button>
   <button id="mtn-jump" data-m-action="jump" title="Go to the largest absolute quarterly move in the visible period">Largest move</button>
   <strong id="mtn-stamp"></strong>
   </div>
   <input type="range" id="mtn-scrub" step="1" aria-label="Replay quarter">
   <div id="mtn-marks"></div>
  </div>
 </div>
 <aside class="mtn-focus">
  <div class="row"><span class="brow">Market focus</span><span class="note" id="mtn-period"></span></div>
  <h2 id="mtn-country"></h2>
  <div id="mtn-stat"></div><div id="mtn-trace"></div>
  <div id="mtn-reading"></div>
  <div id="mtn-why"><h3>Check the denominator</h3><p></p></div>
  <button class="outline" data-tab="stress">Test the limit</button>
 </aside></section>
 <section class="card mtn-peers">
  <div class="row"><h2 id="mtn-comparison"></h2><div class="seg"><button data-m-order="level">NPL ratio</button><button data-m-order="change">Annual change</button></div></div>
  <p class="note">${books[s.book]} · Select a market to inspect it. All five charts share the same scale.</p>
  <div class="table"><table><thead><tr><th>Reporting market</th><th id="mtn-lookback">History</th><th>NPL ratio</th><th>Quarterly Δ</th><th>Annual Δ</th><th>vs. median</th></tr></thead><tbody id="mtn-rows"></tbody></table></div>
 </section></div>`;
}
function focus(a){
 node('period').textContent=q(s.i);
 node('country').innerHTML=flag(a.c)+names[a.c];
 node('stat').innerHTML=`<div><b>${pct(a.n)}</b>NPL ratio</div><div><b>${bp(a.q)}</b>Quarterly</div><div><b>${bp(a.y)}</b>Annual</div>`;
 node('trace').innerHTML=spark(a.history,a.c,320,76,true)+'<div class="row note"><span>'+short(0)+'</span><span>'+short(end())+'</span></div>';
 node('reading').textContent=assessment(a);
 node('why').querySelector('p').textContent=why(a);
}
function table(rows){
 const sort=s.i<4?'level':order;
 node('comparison').textContent='Five markets · '+q(s.i);
 node('lookback').textContent=s.i?short(0)+' – '+short(s.i):short(0);
 rows.sort((a,b)=>sort==='level'?b.n-a.n:b.y-a.y||b.n-a.n);
 node('rows').innerHTML=rows.map(r=>`<tr data-m-country="${r.c}" class="${r.c===s.market?'selected':''}"><th scope="row"><button data-m-country="${r.c}" aria-pressed="${r.c===s.market}">${flag(r.c)}${names[r.c]}</button></th><td>${spark(r.history,r.c)}</td><td>${pct(r.n)}</td><td>${bp(r.q)}</td><td class="${r.y>0?'hot':r.y<0?'sea':''}">${bp(r.y)}</td><td>${bp(r.gap)}</td></tr>`).join('');
 root.querySelectorAll('[data-m-order]').forEach(b=>{
  b.setAttribute('aria-pressed',b.dataset.mOrder===sort);
  b.disabled=b.dataset.mOrder==='change'&&s.i<4;
 });
}
function controls(){
 if(!root?.isConnected)return;
 node('play').innerHTML=playing?'<i class="mtn-pause"></i>Pause':'<i class="mtn-play"></i>'+(s.i===end()?'Replay':'Play');
 node('speed').textContent=speed+'×';
 node('speed').setAttribute('aria-label','Playback speed '+speed+'×');
}
function pause(){clearTimeout(timer);playing=false;controls()}
function stop(){
 pause();
 // A dialog also pauses playback. Only release observers if the screen was replaced.
 queueMicrotask(()=>{
  if(!root?.isConnected){observer?.disconnect();root=null}
  if(!boundary?.isConnected){boundaryObserver?.disconnect();boundary=null}
 });
}
function tick(){
 clearTimeout(timer);
 if(!playing)return;
 timer=setTimeout(()=>{
  if(!root?.isConnected||s.tab!=='motion'||document.hidden||document.querySelector('dialog[open]')){pause();return}
  if(s.i<end())s.i++;
  if(s.i===end())playing=false;
  paint(true);
  tick();
 },1900/speed);
}
function chart(update=false){
 const el=node('plot');
 if(!el)return;
 drawPlot(el,view,s.i,true,update);
 const stamps=marks(from(),end(),el.clientWidth<344?3:4);
 const html=stamps.map(i=>{
  const pos=(i-from())/Math.max(1,end()-from());
  return '<button data-m-quarter="'+i+'" style="left:'+100*pos+'%;transform:translateX('+(-100*pos)+'%)">'+short(i)+'</button>';
 }).join('');
 if(node('marks').innerHTML!==html)node('marks').innerHTML=html;
}
function paint(update=false){
 if(s.i===0)s.mode='ratio';
 lead();
 const rows=stats(),map=view==='trail',scrub=node('scrub');
 node('title').textContent=map?'Credit trajectories':'NPL history';
 node('caption').textContent=map?'NPL ratio and annual change':'Quarterly non-performing loan ratios';
 root.querySelectorAll('[data-m-mode]').forEach(b=>{
  b.setAttribute('aria-pressed',b.dataset.mMode===view);
  b.disabled=b.dataset.mMode==='trail'&&end()<4;
 });
 node('markets').querySelectorAll('button').forEach(b=>{
  b.setAttribute('aria-pressed',b.dataset.mCountry===s.market);
  b.style.setProperty('--mtn-color',mark(b.dataset.mCountry));
 });
 node('stamp').textContent=q(s.i);
 scrub.min=from();scrub.max=end();scrub.value=s.i;
 scrub.setAttribute('aria-valuetext',q(s.i));
 scrub.style.setProperty('--pct',100*(s.i-from())/Math.max(1,end()-from())+'%');
 node('play').disabled=from()===end();
 focus(rows.find(r=>r.c===s.market));
 table(rows);chart(update);controls();
}
function mount(){
 root=node('root');
 if(!root)return;
 if(s.i<4)view='line';
 node('scrub').oninput=e=>{e.stopPropagation();pause();s.i=Number(e.target.value);paint()};
 root.onclick=e=>{
  const target=e.target.closest('[data-m-mode],[data-m-country],[data-m-action],[data-m-order],[data-m-quarter]');
  if(!target)return;
  const {mCountry,mMode,mAction,mOrder,mQuarter}=target.dataset;
  if(mAction==='speed'){speed=speed===1?2:speed===2?0.5:1;controls();tick();return}
  if(mAction==='play'){
   if(playing)return pause();
   if(s.i===end())s.i=from();
   playing=true;paint();tick();return;
  }
  pause();
  const tablePick=!!target.closest('table');
  if(mCountry)s.market=mCountry;
  if(mMode){view=mMode;s.i=Math.max(s.i,from())}
  if(mOrder)order=mOrder;
  if(mQuarter!=null)s.i=Number(mQuarter);
  if(mAction==='jump')s.i=largest();
  paint();
  if(tablePick){root.scrollIntoView({block:'start'});node('markets').querySelector('[aria-pressed="true"]').focus({preventScroll:true})}
 };
 paint();
 observer?.disconnect();
 observer=new ResizeObserver(()=>{if(root?.isConnected)chart()});
 observer.observe(node('plot'));
}
window.Motion={html,mount,stop,plotIn,frontierIn,frontierHTML,refreshFrontier};
})();

