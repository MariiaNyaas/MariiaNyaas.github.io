'use strict';
const $=id=>document.getElementById(id);
const all=q=>Array.from(document.querySelectorAll(q));
const on=(id,ev,f)=>$(id).addEventListener(ev,f);
const set=(id,s)=>$(id).textContent=s;
const html=(id,s)=>$(id).innerHTML=s;
const icon=id=>'<svg class="icon" aria-hidden="true"><use href="#'+id+'"/></svg>';
const countries={DNK:"Denmark",FIN:"Finland",NOR:"Norway",SWE:"Sweden",ISL:"Iceland"};
const gold="#f3ce8b",blue="#7ed9ea",grey="#afc3d9";

const numbers=Number.isFinite, pct=(x,n=2)=>numbers(x)?x.toFixed(n)+'%':'—';
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const flags={
 DNK:['#c51138','#fff'],FIN:['#f5f7fc','#12418e'],NOR:['#ce1833','#fff','#122957'],SWE:['#0a65a1','#ffd34d'],ISL:['#145099','#fff','#ce2137']
};
function flag(code){
 const [bg,s,t]=flags[code],cross=(color,width)=>'<path d="M7 0V14M0 7H21" stroke="'+color+'" stroke-width="'+width+'"/>';
 return '<svg viewBox="0 0 21 14" preserveAspectRatio="none" aria-hidden="true" class="flag"><rect width="21" height="14" fill="'+bg+'"/>'+cross(s,t?4:3)+(t?cross(t,2):'')+'</svg>';
}
const country=c=>flag(c)+countries[c];
function options(obj){return Object.keys(obj).map(key=>'<option value="'+key+'">'+(Array.isArray(obj[key])?obj[key][0]:obj[key])+'</option>').join('')}

function fill(id){
 const e=$(id);const r=(+e.value-Number(e.min))/(+e.max-Number(e.min)||1);
 e.style.setProperty('--pct',100*r+'%');
}
const line=(x1,y1,x2,y2,color,extra='')=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+color+'" '+extra+'/>';
const dot=(x,y,r,color,extra='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" '+extra+'/>';

function registerJump(trigger,list){
 const button=$(trigger),panel=$(list);
 function close(focus=false){panel.hidden=true;button.setAttribute('aria-expanded','false');if(focus)button.focus()}
 button.onclick=()=>{panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden))};
 panel.addEventListener('click',e=>{if(e.target.closest('button,a'))close()});
 document.addEventListener('click',e=>{if(!button.contains(e.target)&&!panel.contains(e.target))close()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)close(true)});
 button.parentElement.addEventListener('focusout',e=>{if(e.relatedTarget&&!button.parentElement.contains(e.relatedTarget))close()});
}
function showNotes(content){
 html('explain',content);
 $('notes').showModal();
}
on('close','click',()=>$('notes').close());
on('notes','click',e=>{
 if(e.target===$('notes')){
  const r=e.target.getBoundingClientRect();
  if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)e.target.close();
 }
});
function saveCSV(rows,filename){
 const data=rows.map(row=>row.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));
 link.download=filename;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}
function dateLabel(value){
 const stamp=new Date(value);
 return Number.isFinite(stamp.getTime())?stamp.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'unknown';
}
// A scheduled source commit can be newer than the last published Pages build.
// Load the Pages copy immediately, then prefer a validated, newer main-branch file.
function watchData({file,folder,parse,accept,render,backup,afterCheck}){
 let current, origin, inFlight, stamp=0;
 const remote='https://raw.githubusercontent.com/MariiaNyaas/MariiaNyaas.github.io/main/'+folder+'/'+file;
 async function get(url){
  const ctl=new AbortController(),id=setTimeout(()=>ctl.abort(),10000);
  try{
   const res=await fetch(url,{cache:'no-store',signal:ctl.signal,referrerPolicy:'no-referrer'});
   if(!res.ok)throw Error('HTTP '+res.status);
   const data=parse(await res.json());
   if(!data)throw Error('Invalid observations');
   return data;
  }finally{clearTimeout(id)}
 }
 function display(d,url){
  if(!current&&backup&&url!=='embedded'&&!accept(d,backup)){
   display(parse(backup),'embedded');return;
  }
  if(current&&!accept(d,current))return;
  if(current&&origin.startsWith(remote)&&!url.startsWith(remote)&&accept(current,d))return;
  const changed=!current||JSON.stringify(d)!==JSON.stringify(current);
  if(changed||origin==='embedded'){
   current=d;origin=url;
   $('rawJson').href=url==='embedded'?file:url;
   document.querySelectorAll('a[href="./'+file+'"]').forEach(a=>{a.dataset.observationLink='true'});
   document.querySelectorAll('[data-observation-link]').forEach(a=>a.href=$('rawJson').href);
   render(current,url);$('download').disabled=false;
  }
 }
 async function check(force=false){
  if(inFlight)return inFlight;
  if(!force&&Date.now()-stamp<3600000)return;
  $('refresh').disabled=true;$('refresh').setAttribute('aria-busy','true');
  inFlight=(async()=>{
   // Use a shared cache window on page loads. Explicit refreshes request a fresh copy.
   const version=force&&stamp?Date.now():Math.floor(Date.now()/300000);
   const localURL=file+'?release='+version, remoteURL=remote+'?release='+version;
   const local=get(localURL), upstream=get(remoteURL);
   const handle=async (promise,url)=>{
    let data;try{data=await promise}catch{return false}
    display(data,url);return true;
   };
   const [here,latest]=await Promise.all([handle(local,localURL),handle(upstream,remoteURL)]);
   if(!current&&backup)display(parse(backup),'embedded');
   if(current)afterCheck(current,{origin,here,latest});
   else{
    set('source','Data unavailable. Retry or use the source links below.');
    set('insight','The source could not be reached. The full CSV is available below.');
   }
  })();
  try{await inFlight}
  catch(err){console.error(err);set('source','Could not display this release. Retry or use the source links below.')}
  finally{inFlight=null;stamp=Date.now();$('refresh').disabled=false;$('refresh').removeAttribute('aria-busy')}
 }
 $('refresh').onclick=()=>check(true);
 setInterval(()=>{if(!document.hidden)check()},3600000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
 return ()=>check(true);
}
