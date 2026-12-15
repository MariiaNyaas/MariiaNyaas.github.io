(() => {
'use strict';
const scene=document.getElementById('art-capital');
const stage=scene?.querySelector('.research-portrait');
if(!stage)return;
const artNote=document.getElementById('art-note'),motto=artNote.textContent;
const replies=['The plinth is extra.','I last changed hands in antiquity.','I have reservations about the reserve.','I was told the market was liquid.'];
let turn=0,restoreNote;
function appraise(){
  clearTimeout(restoreNote);
  artNote.textContent=replies[turn++%replies.length];
  restoreNote=setTimeout(()=>{artNote.textContent=motto},4800);
}
document.getElementById('ask-art').addEventListener('click',appraise);
const bust=document.getElementById('appraise');
let origin=null;
bust.addEventListener('pointerdown',e=>{origin=[e.clientX,e.clientY]});
bust.addEventListener('click',e=>{
  if(!e.detail||!origin||Math.hypot(e.clientX-origin[0],e.clientY-origin[1])<9)appraise();
  origin=null;
});

const model=stage.querySelector('.rp-model'),rendered=stage.querySelector('.rp-frame');
const root=document.documentElement,reduced=matchMedia('(prefers-reduced-motion: reduce)');
const isPaused=()=>root.dataset.still==='true'||(root.dataset.still!=='false'&&reduced.matches);
const rest=[-31,-5.4,-4.2],atlas={topology:[248,282,92],texture:'/assets/head/scan.jpg',packed:'/assets/head/geometry.bin'};
const image=src=>new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src});
let paused=isPaused(),near=false,visible=false,setup=false,draw=null,mode='',raf=0,last=0;
let cur=rest.slice(),goal=rest.slice(),lastPoint=null,watchdog=0,resetTouch=0;
const canDraw=()=>visible&&!paused&&!document.hidden;
function stop(){
  clearTimeout(watchdog);
  if(raf)cancelAnimationFrame(raf);
  raf=0;last=0;
}
function launch(){
  if(raf||!draw||!canDraw())return;
  const run=()=>{clearTimeout(watchdog);tick(performance.now())};
  raf=requestAnimationFrame(run);
  // Some embedded browsers throttle animation frames during pointer movement.
  watchdog=setTimeout(()=>{if(raf){cancelAnimationFrame(raf);run()}},68);
}
function tick(t){
  raf=0;
  if(!draw||!canDraw())return;
  const dt=last?Math.max(1,Math.min(100,t-last)):16;
  last=t;
  let error=0;
  for(let i=0;i<3;i++){
    const d=goal[i]-cur[i];
    cur[i]+=d*(1-Math.exp(-dt/(i===2?148:101)));
    error+=Math.abs(d);
  }
  try{draw(cur);stage.dataset.mode=mode}
  catch{draw=null;delete stage.dataset.mode;fallback();return}
  if(error>.035)launch();else last=0;
}
function aim(x,y){
  if(!canDraw())return;
  const b=stage.getBoundingClientRect();
  if(!b.width||!b.height)return;
  const cx=b.left+b.width*.5,cy=b.top+b.height*.41;
  const dx=Math.tanh((x-cx)/(b.width*.45)),dy=Math.tanh((y-cy)/(b.height*.34));
  goal=[dx*43,dy*12,dx*2.2];
  launch();
}
function reset(){
  clearTimeout(resetTouch);
  lastPoint=null;
  goal=rest.slice();
  launch();
}
function face(e){
  if(paused||e.isPrimary===false)return;
  const touch=e.pointerType==='touch'||e.type.startsWith('touch');
  if(touch&&!stage.parentElement.contains(e.target))return;
  const pt=e.touches?.[0]||e,x=pt.clientX,y=pt.clientY;
  if(!Number.isFinite(x)||!Number.isFinite(y))return;
  clearTimeout(resetTouch);
  lastPoint={x,y};aim(x,y);
  if(touch)resetTouch=setTimeout(reset,1900);
}
const opts={passive:true,capture:true};
if('PointerEvent' in window){
  for(const ev of ['pointerenter','pointermove','pointerdown'])scene.addEventListener(ev,face,opts);
  scene.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')reset()});
  scene.addEventListener('pointercancel',reset,opts);
}else{
  for(const ev of ['mousemove','mousedown','touchstart','touchmove'])scene.addEventListener(ev,face,opts);
  scene.addEventListener('mouseleave',reset);
}
scene.addEventListener('focusin',e=>{
  if(e.target.matches(':focus-visible')){
    const b=e.target.getBoundingClientRect();aim(b.left+b.width/2,b.top+b.height/2);
  }
});
scene.addEventListener('focusout',()=>{if(!lastPoint)reset()});
function realign(){
  if(canDraw()&&lastPoint)aim(lastPoint.x,lastPoint.y);
}
window.addEventListener('scroll',realign,{passive:true});
if('ResizeObserver'in window)new ResizeObserver(()=>{realign();launch()}).observe(stage);
function update(){
  if(near&&!paused&&!document.hidden)init();
  if(!canDraw()){stop();return}
  realign();launch();
}
function motion(){
  const next=isPaused();
  if(next===paused)return;
  paused=next;
  if(paused){
    clearTimeout(resetTouch);
    lastPoint=null;
    cur=rest.slice();goal=rest.slice();
    delete stage.dataset.mode;
  }
  update();
}
document.addEventListener('motionchange',motion);
document.addEventListener('visibilitychange',update);
reduced.addEventListener?.('change',motion);
if('IntersectionObserver' in window){
  new IntersectionObserver(([e])=>{near=e.isIntersecting;update()},{rootMargin:'420px 0px'}).observe(stage);
  new IntersectionObserver(([e])=>{
    visible=e.isIntersecting;
    if(!visible){reset();cur=rest.slice()}
    update();
  }).observe(stage);
}else{
  near=visible=true;
  update();
}
function ready(fn,kind){draw=fn;mode=kind;launch()}
// Orthographic projection of the original athlete's separate head and neck meshes.
function softwareRenderer(targetCanvas,vertices,topology,tex){
 const ctx=targetCanvas.getContext('2d',{alpha:true,willReadFrequently:true});
 if(!ctx)throw Error('2D canvas unavailable');
 const source=document.createElement('canvas'),tw=source.width=1536,th=source.height=1024;
 const texture=source.getContext('2d',{willReadFrequently:true});
 texture.drawImage(tex,0,0,tw,th);
 const pixels=texture.getImageData(0,0,tw,th).data;
 // Apply the display tone once so the moving canvas needs no GPU filter.
 for(let i=0;i<pixels.length;i+=4){
   const y=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
   for(let k=i;k<i+3;k++)pixels[k]=(.82*pixels[k]+.18*y)*1.0176-7.65
 }
 const [cols,head,neck]=topology,step=3,list=[],faces=[];
 function surface(start,rows){
   let last=-1;
   for(let r=0;;r=Math.min(rows-1,r+step)){
     const first=list.length/10;
     for(let c=0;c<cols;c+=step){
       const i=((start+r)*cols+c)*10;
       for(let j=0;j<10;j++)list.push(vertices[i+j]);
     }
     if(last>=0){
       const n=first-last;
       for(let j=0;j<n;j++){
         const k=(j+1)%n;
         faces.push(last+j,first+j,last+k,last+k,first+j,first+k);
       }
     }
     last=first;
     if(r===rows-1)break;
   }
 }
 surface(0,head);surface(head,neck);
 const v=Float32Array.from(list),indices=Uint32Array.from(faces),xyz=new Float32Array(v.length);
 const rad=Math.PI/180;
 let N=0,image,color,depth,alpha;
 const rgb=new Float64Array(3);
 function sample(u,v,w){
   u-=.5; v-=.5;
   const col=u|0,row=v|0,i=4*(row*tw+col),j=i+4*tw;
   const a=u-col,b=v-row,s=w*(1-b),t=w*b;
   const w0=s*(1-a),w1=s*a,w2=t*(1-a),w3=t*a;
   for(let k=0;k<3;k++)
     rgb[k]+=pixels[i+k]*w0+pixels[i+k+4]*w1+pixels[j+k]*w2+pixels[j+k+4]*w3;
 }
 return function draw([yaw,pitch,roll]){
   const size=Math.max(220,Math.min(600,Math.round((targetCanvas.clientWidth||480)*Math.min(2,Math.max(1.15,window.devicePixelRatio||1)))));
   if(N!==size){
     N=targetCanvas.width=targetCanvas.height=size;
     image=ctx.createImageData(N,N);color=image.data;depth=new Float32Array(N*N);
     alpha=new Uint8ClampedArray(N);
     for(let i=0;i<N;i++){
       const y=i/N;
       alpha[i]=y<=.75?255:y<.83?255-85*(y-.75)/.08:170*(.93-y)/.1
     }
   }
   depth.fill(-Infinity);color.fill(0);
   const scale=N/1100;
   let prev=-1,cy,sy,cp,sp,cr,sr;
   for(let i=0;i<v.length;i+=10){
     const w=v[i+8]*rad;
     if(prev!==w){
       prev=w;cy=Math.cos(yaw*w);sy=Math.sin(yaw*w);
       cp=Math.cos(pitch*w);sp=Math.sin(pitch*w);
       cr=Math.cos(roll*w);sr=Math.sin(roll*w);
     }
     const x=v[i],y=v[i+1]-70,z=v[i+2];
     const X=x*cr-y*sr,Y=x*sr+y*cr,Z=z*cp-Y*sp;
     xyz[i]=(Z*sy+X*cy+550)*scale-.5;
     xyz[i+1]=(z*sp+Y*cp+620)*scale-.5;
     xyz[i+2]=Z*cy-X*sy;
   }
   for(let j=0;j<indices.length;j+=3){
     const a=indices[j]*10,b=indices[j+1]*10,c=indices[j+2]*10;
     const x=xyz[a],y=xyz[a+1],bx=xyz[b],by=xyz[b+1],cx=xyz[c],cyy=xyz[c+1];
     const e=bx-x,f=by-y,g=cx-x,h=cyy-y,det=e*h-f*g;
     if(Math.abs(det)<1e-6)continue;
     const x0=Math.max(0,Math.ceil(Math.min(x,bx,cx))),x1=Math.min(N-1,Math.floor(Math.max(x,bx,cx)));
     const y0=Math.max(0,Math.ceil(Math.min(y,by,cyy))),y1=Math.min(N-1,Math.floor(Math.max(y,by,cyy)));
     const inv=1/det;
     for(let row=y0;row<=y1;row++){
       const dy=row-y;
       for(let col=x0;col<=x1;col++){
         const dx=col-x,B=(dx*h-dy*g)*inv,C=(dy*e-dx*f)*inv,A=1-B-C;
         if(A<-.00001||B<-.00001||C<-.00001)continue;
         const pos=row*N+col,z=xyz[a+2]*A+xyz[b+2]*B+xyz[c+2]*C;
         if(z<=depth[pos])continue;
         depth[pos]=z;
         const blend=v[a+7]*A+v[b+7]*B+v[c+7]*C,shade=v[a+9]*A+v[b+9]*B+v[c+9]*C;
         rgb[0]=rgb[1]=rgb[2]=0;
         if(blend<1)sample(v[a+3]*A+v[b+3]*B+v[c+3]*C,v[a+4]*A+v[b+4]*B+v[c+4]*C,(1-blend)*shade);
         if(blend>0)sample(v[a+5]*A+v[b+5]*B+v[c+5]*C,v[a+6]*A+v[b+6]*B+v[c+6]*C,blend*shade);
         const q=pos*4;color[q]=rgb[0];color[q+1]=rgb[1];color[q+2]=rgb[2];color[q+3]=alpha[row];
       }
     }
   }
   if(!color[((N>>1)*N+(N>>1))*4+3])throw Error('Incomplete frame');
   ctx.putImageData(image,0,0);
 };
}

let loadingFrames=false;
async function fallback(){
  if(loadingFrames)return;
  if(paused){setup=false;return}
  loadingFrames=true;
  try{
    const response=await fetch('/assets/head/poses.json');
    if(!response.ok)return;
    const urls=await response.json();
    const frames=new Map();
    let shown=-1;
    function nearest([a,b]){
      const x=a*6/43+6,y=b/6+2;
      let closest=Infinity,n=shown;
      for(const k of frames.keys()){
        const distance=(k%13-x)**2+(Math.floor(k/13)-y)**2;
        if(distance<closest){n=k;closest=distance}
      }
      if(n!==shown){rendered.src=frames.get(n).src;shown=n}
    }
    const order=[28,32,26,38,6,58,...urls.map((_,k)=>k)];
    for(const i of new Set(order)){
      image(urls[i]).then(pic=>{
        frames.set(i,pic);
        if(frames.size===2)ready(nearest,'frames');
        else if(frames.size>2)launch();
      }).catch(()=>{});
    }
  }catch{/* The original portrait stays visible if the network is offline. */}
}
async function init(){
 if(setup||paused)return;setup=true;
 try{
 
 if(typeof DecompressionStream!=='function')throw Error('Using rendered poses');
 const [cols,skull,neck]=atlas.topology,n=cols*(skull+neck);
 const meshRequest=fetch(atlas.packed).then(response=>{
   if(!response.ok||!response.body)throw Error('Model unavailable');
   return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 });
 const [data,tex]=await Promise.all([meshRequest,image(atlas.texture)]);
 const diff=new Int16Array(data),v=new Float32Array(n*10);
 if(diff.length!==v.length)throw Error('Missing vertex data');
 for(let j=0;j<10;j++){
   let value=0;
   for(let i=0;i<n;i++){
     value=(value+diff[j*n+i])<<16>>16;
     v[i*10+j]=value/(j<3?32:j<7?16:16000)
   }
 }
 ready(softwareRenderer(model,v,atlas.topology,tex),'soft');
 }catch{fallback()}
}
})();
