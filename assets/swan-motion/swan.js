(()=>{
"use strict";
// One compact, delta-encoded copy of the approved, articulated V4.2 mesh.
// The vertex layout is identical for the two renderers.
const base='/assets/observer-v42/', assets='/assets/swan-motion/';
const loadImage=src=>new Promise((resolve,reject)=>{
 const image=new Image();image.decoding='async';image.onload=()=>resolve(image);
 image.onerror=reject;image.src=src;
});
async function geometry(){
 const response=await fetch(assets+'flight.bin');
 if(!response.ok)throw Error('Swan geometry unavailable');
 let raw=await response.arrayBuffer();
 if(new Uint8Array(raw)[0]===31&&new Uint8Array(raw)[1]===139)
    raw=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const n=64760,nf=388548;
 if(raw.byteLength!==(n*9+nf)*2)throw Error('Incomplete swan geometry');
 const src=new Int16Array(raw),verts=new Float32Array(n*9),faces=new Uint16Array(nf);
 let k=0;
 for(let j=0;j<9;j++)for(let i=0,p=0;i<n;i++){
   p=(p+src[k++])<<16>>16;verts[i*9+j]=p/32767
 }
 for(let i=0,p=0;i<nf;i++){p=(p+src[k++])&65535;if(p>=n)throw Error('Invalid index');faces[i]=p}
 return {verts,faces}
}
// Orthographic software renderer for devices where WebGL is unavailable.
// Only the head and flexible neck need to be rasterised for each new pose.
function software({verts:v,faces},tex){
 const target=fallback.getContext('2d',{alpha:true,willReadFrequently:true});
 if(!target)throw Error('Missing 2D rendering context');
 const src=document.createElement('canvas'),T=src.width=src.height=1024;
 const read=src.getContext('2d',{willReadFrequently:true});
 read.drawImage(tex,0,0,T,T);
 const pixels=read.getImageData(0,0,T,T).data;
 const stationary=[],moving=[],mobile=[],fixed=[],proj=new Float32Array(v.length);
 const D=Math.hypot(.81,.59),C=.81/D,S=.59/D;
 for(let i=0;i<v.length;i+=9){
   const u=v[i]-.225,s=v[i+1]+.006;
   proj[i+3]=C*u-S*s;proj[i+4]=S*u+C*s;proj[i+5]=v[i+2]-.53;
   proj[i+6]=v[i+6]*T-.5;proj[i+7]=v[i+7]*T-.5;
   (v[i+8]>.00001?mobile:fixed).push(i)
 }
 for(let j=0;j<faces.length;j+=3){
   const a=9*faces[j],b=9*faces[j+1],c=9*faces[j+2];
   (Math.max(v[a+8],v[b+8],v[c+8])>.00001?moving:stationary).push(a,b,c)
 }
 const stat=Uint32Array.from(stationary),dyn=Uint32Array.from(moving);
 let N=0,img,col,depth,restCol,restDepth;
 function project(idx,yaw,pitch,roll){
   const sc=N*.47;
   let prev=-1,cr,sr,cp,sp,c,s;
   for(let l=0;l<idx.length;l++){
     const i=idx[l],w=v[i+8];
     if(w!==prev){
       prev=w;cr=Math.cos(roll*w);sr=Math.sin(roll*w);
       cp=Math.cos(pitch*w);sp=Math.sin(pitch*w);
       c=Math.cos(yaw*w-Math.atan2(S,C));s=Math.sin(yaw*w-Math.atan2(S,C))
     }
     const u=proj[i+3],r=proj[i+4],z=proj[i+5],b=r*cr-z*sr,h=r*sr+z*cr;
     const a=u*cp+h*sp;
     proj[i]=(c*a-s*b+.225)*sc+N*.5-.5;
     proj[i+1]=(.4925*N)-(h*cp-u*sp+.53)*sc-.5;
     proj[i+2]=s*a+c*b-.006;
     proj[i+8]=1+w*(.06*Math.abs(-.203*v[i+3]-.913*v[i+4]+.355*v[i+5])-.06)
   }
 }
 function raster(list){
  for(let q=0;q<list.length;q+=3){
   const a=list[q],b=list[q+1],c=list[q+2];
   const X=proj[a],Y=proj[a+1],x1=proj[b],y1=proj[b+1],x2=proj[c],y2=proj[c+1];
   const r=x1-X,s=y1-Y,t=x2-X,u=y2-Y,det=r*u-s*t;
   if(Math.abs(det)<.00001)continue;
   const minX=Math.max(0,Math.ceil(Math.min(X,x1,x2))),maxX=Math.min(N-1,Math.floor(Math.max(X,x1,x2)));
   const minY=Math.max(0,Math.ceil(Math.min(Y,y1,y2))),maxY=Math.min(N-1,Math.floor(Math.max(Y,y1,y2)));
   const inv=1/det;
   for(let y=minY;y<=maxY;y++){
    const dy=y-Y;
    for(let x=minX;x<=maxX;x++){
     const dx=x-X,B=(dx*u-dy*t)*inv,F=(dy*r-dx*s)*inv,A=1-B-F;
     if(A<-.00002||B<-.00002||F<-.00002)continue;
     const at=y*N+x,z=proj[a+2]*A+proj[b+2]*B+proj[c+2]*F;
     if(z>=depth[at])continue;
     depth[at]=z;
     const tx=proj[a+6]*A+proj[b+6]*B+proj[c+6]*F,ty=proj[a+7]*A+proj[b+7]*B+proj[c+7]*F;
     const j=tx|0,k=ty|0,ix=4*(j+T*k),iy=ix+T*4;
     const f=tx-j,h=ty-k,weight=(proj[a+8]*A+proj[b+8]*B+proj[c+8]*F)*1.048;
     const w0=weight*(1-f)*(1-h),w1=weight*f*(1-h),w2=weight*(1-f)*h,w3=weight*f*h;
     const p=at<<2;
     for(let channel=0;channel<3;channel++){
      const j0=ix+channel,j1=iy+channel;
      col[p+channel]=pixels[j0]*w0+pixels[j0+4]*w1+pixels[j1]*w2+pixels[j1+4]*w3-2
     }
     col[p+3]=255
    }
   }
  }
 }
 return (yaw,pitch,roll,sz)=>{
  const next=Math.min(680,Math.max(280,sz));
  if(N!==next){
   N=fallback.width=fallback.height=next;
   img=target.createImageData(N,N);col=img.data;depth=new Float32Array(N*N);depth.fill(Infinity);
   project(fixed,0,0,0);raster(stat);restCol=col.slice();restDepth=depth.slice()
  }
  depth.set(restDepth);col.set(restCol);project(mobile,yaw,pitch,roll);raster(dyn);
  target.putImageData(img,0,0)
 }
}
  function webgl({verts,faces},image){
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:false});if(!gl)throw Error('WebGL unavailable');
  function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
    const vs=shader(gl.VERTEX_SHADER,`
      precision highp float;
      attribute vec3 aPos,aNormal;attribute vec2 aUV;attribute float aWeight;uniform vec3 uPose;varying vec2 vUV;varying vec3 vNormal;varying float vW;
      vec3 turn(vec3 p,vec3 k,float a){return p*cos(a)+cross(k,p)*sin(a)+k*dot(k,p)*(1.-cos(a));}
      void main(){
        vec3 pivot=vec3(.225,-.006,.53),side=normalize(vec3(.59,.81,0.));
        float yaw=uPose.x*aWeight,pitch=uPose.y*aWeight,roll=uPose.z*aWeight;
        vec3 fwd=normalize(vec3(.81,-.59,0.));
        vec3 p=aPos-pivot;
        p=turn(turn(turn(p,fwd,roll),side,pitch),vec3(0.,0.,1.),yaw)+pivot;
        vec3 n=turn(turn(turn(aNormal,fwd,roll),side,pitch),vec3(0.,0.,1.),yaw);
        gl_Position=vec4(p.x*.94,p.z*.94+.015,p.y*.3,1.);vUV=aUV;vNormal=n;vW=aWeight;
      }`);
    const fs=shader(gl.FRAGMENT_SHADER,`
      precision mediump float;uniform sampler2D uTex;varying vec2 vUV;varying vec3 vNormal;varying float vW;
      void main(){vec3 tex=texture2D(uTex,vUV).rgb;
        float d=clamp(dot(normalize(vNormal),normalize(vec3(-.2,-.9,.35))),-1.,1.);
        float shade=mix(1.,.94+.06*abs(d),vW);gl_FragColor=vec4(tex*shade*1.048-.008,1.);}
      `);
    let p=gl.createProgram();gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);
    let vb=gl.createBuffer(),ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,verts,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,faces,gl.STATIC_DRAW);
    for(let [name,num,offset] of [['aPos',3,0],['aNormal',3,12],['aUV',2,24],['aWeight',1,32]]){let at=gl.getAttribLocation(p,name);gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,num,gl.FLOAT,false,36,offset)}
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);gl.disable(gl.CULL_FACE);
    const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);

    const pose=gl.getUniformLocation(p,'uPose');
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Swan GPU unavailable');
    return (yaw,pitch,roll,sz)=>{
     if(canvas.width!==sz||canvas.height!==sz){canvas.width=canvas.height=sz;gl.viewport(0,0,sz,sz)}
     gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
     gl.uniform3f(pose,yaw,pitch,roll);
     gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_SHORT,0)
    }
  }
const $=id=>document.getElementById(id),stage=$('swan-stage'),scene=$('expertise'),poster=$('swan-image'),canvas=$('swan-canvas'),fallback=$('swan-fallback'),ask=$('swan-ask'),note=$('swan-note'),entry=scene.querySelector('.research-entry');
const switches=[$('motion-toggle'),...document.querySelectorAll('.motion-switch')];
const media=matchMedia('(prefers-reduced-motion: reduce)'),clamp=(v,l=-1,r=1)=>Math.max(l,Math.min(r,v));
const remarks=["I was promised anonymity.","A bold assumption.","Correlation noted.","I shall reserve judgment.","The model has questions.","Rather optimistic, isn't it?","Let's see the evidence.","Not quite a base case."];
let paused=media.matches,view=true,active=false,started=false,mesh=null,texture=null,renderer=null,kind='',side=0;
let x=0,y=0,lean=0,tx=0,ty=0,previous=0,raf=0,guard=0,wake=0,resetTap=0,hideNote=0;
let reaction=null,index=0,entered=false,aiming=false,point=null,held=null,lastSwipe=-Infinity,opinionAt=-Infinity;
let lastMove=null,lastDir=0,changes=[];
const frames=new Map(),pending=new Set();
const preview=new Image();preview.alt='';preview.className='first-poses';preview.setAttribute('aria-hidden','true');stage.insertBefore(preview,ask);
const visible=()=>view&&!document.hidden&&!paused;
function clearNote(){clearTimeout(hideNote);note.textContent='Reviewer 2 is pictured above.';note.classList.remove('comment')}
function sync(){
 const value=String(paused);
 if(document.documentElement.dataset.still!==value){
  document.documentElement.dataset.still=value;
  switches.forEach(b=>{b.textContent=paused?'Enable motion':'Pause motion';b.setAttribute('aria-pressed',value)});
  document.dispatchEvent(new Event('motionchange'))
 }
}
function stop(){cancelAnimationFrame(raf);clearTimeout(guard);clearTimeout(wake);raf=guard=wake=previous=0}
function request(){
 if(raf||!visible()||!active)return;
 const run=()=>{if(!raf)return;clearTimeout(guard);raf=0;tick(performance.now())};
 raf=requestAnimationFrame(run);
 guard=setTimeout(()=>{if(raf){cancelAnimationFrame(raf);run()}},80)
}
function dimensions(){
 const b=stage.getBoundingClientRect();
 side=Math.max(1,Math.round(Math.min(b.width,b.height)*Math.min(2,Math.max(1.17,devicePixelRatio||1))));
 if(visible()&&active)request()
}
function activate(){
 if(!visible()||(!renderer&&frames.size<2))return;
 active=true;
 if(!entered){
  entered=true;
  if(reaction)reaction.start=performance.now();
  else if(!aiming)glance();
 }
 request()
}
function queueGlance(delay=8500){
 clearTimeout(wake);
 if(!visible()||aiming)return;
 wake=setTimeout(()=>{if(visible()&&!aiming&&!reaction)glance()},delay)
}
function glance(){
 reaction={start:performance.now(),type:'look'};request()
}
function consult(volatile=false){
 if(volatile&&performance.now()-opinionAt<8500)return;
 clearTimeout(wake);clearTimeout(hideNote);
 opinionAt=performance.now();
 note.textContent='“'+(volatile?'Volatility noted.':remarks[index++%remarks.length])+'”';note.classList.add('comment');
 hideNote=setTimeout(clearNote,3850);
 if(paused)return;
 reaction={start:performance.now(),type:'reply'};
 request()
}
function direct(px,py){
 const b=stage.getBoundingClientRect();
 if(!b.width)return;
 const touch=point?.touch;
 tx=clamp((px-(b.left+b.width*.5))/(b.width*(touch ? .39:.74)));
 ty=clamp((py-(b.top+b.height*.42))/(b.height*(touch ? .47:.59)));
 request()
}
function aim(e){
 if(paused||e.isPrimary===false)return;
 const touch=e.pointerType==='touch'||e.type.startsWith('touch');
 if(touch&&!stage.contains(e.target)&&!held)return;
 const p=e.touches?.[0]||e;
 if(!Number.isFinite(p.clientX)||!Number.isFinite(p.clientY))return;
 if(!view&&stage.getBoundingClientRect().bottom>0){view=true;activate()}
 clearTimeout(resetTap);clearTimeout(wake);
 if(reaction&&(!touch||reaction.type==='look'||e.type==='pointerdown'||e.type==='touchstart'))reaction=null;
 point={x:p.clientX,y:p.clientY,touch};aiming=true;
 direct(point.x,point.y);
 if(!touch && e.type==='pointermove'){
  const now=performance.now();
  if(lastMove&&now-lastMove.time<225){
   const dx=point.x-lastMove.x;
   if(Math.abs(dx)>Math.max(32,scene.clientWidth*.04)){
    const dir=Math.sign(dx);
    if(lastDir&&dir!==lastDir)changes.push(now);
    changes=changes.filter(t=>now-t<1050);
    if(changes.length>=2){consult(true);changes=[]}
    lastDir=dir
   }
  }else{changes=[];lastDir=0}
  lastMove={x:point.x,time:now}
 }
}
function reset(){
 clearTimeout(resetTap);aiming=false;point=null;lastMove=null;changes=[];lastDir=0;tx=ty=0;
 request();queueGlance()
}
function down(e){
 if(e.isPrimary===false||paused)return;
 const p=e.touches?.[0]||e;
 if((e.pointerType==='touch'||e.touches)&&stage.contains(e.target)){
   held={x:p.clientX,y:p.clientY,id:e.pointerId};
   if(e.pointerId!=null&&ask.contains(e.target))try{ask.setPointerCapture(e.pointerId)}catch{}
 }
 aim(e)
}
function move(e){
 if(held){
  const p=e.touches?.[0]||e;
  if(Math.hypot(p.clientX-held.x,p.clientY-held.y)>7)held.swipe=true
 }
 aim(e)
}
function end(e){
 if(!held||e.isPrimary===false)return;
 if(held.swipe)lastSwipe=performance.now();
 held=null;clearTimeout(resetTap);resetTap=setTimeout(reset,1550)
}
function leave(e){if(!held&&e.pointerType!=='touch'&&!point?.touch)reset()}
const passive={capture:true,passive:true};
if('PointerEvent'in window){
 scene.addEventListener('pointerdown',down,passive);
 scene.addEventListener('pointermove',move,passive);
 scene.addEventListener('pointerup',end,passive);
 scene.addEventListener('pointercancel',end,passive);
 scene.addEventListener('pointerleave',leave);
}else{
 scene.addEventListener('mousemove',move,passive);scene.addEventListener('mouseleave',leave);
 scene.addEventListener('touchstart',down,passive);scene.addEventListener('touchmove',move,passive);
 scene.addEventListener('touchend',end,passive);scene.addEventListener('touchcancel',end,passive)
}
scene.addEventListener('focusin',e=>{
 if(e.target.closest('.discipline,.research-entry')){
   const b=e.target.getBoundingClientRect();aim({clientX:b.left+b.width*.5,clientY:b.top+b.height*.5,type:'focus'})
 }
});
scene.addEventListener('focusout',e=>{if(e.target.matches('.discipline,.research-entry'))reset()});
ask.addEventListener('click',e=>{if(!e.detail||performance.now()-lastSwipe>340)consult()});
function activity(){
 stop();
 if(!visible()){
  active=false;entered=false;point=null;aiming=false;reaction=null;held=null;tx=ty=0;
  clearTimeout(resetTap);if(paused){x=y=lean=0;delete stage.dataset.display}
  return
 }
 dimensions();init();activate()
}
function pause(p){paused=p;clearNote();sync();activity()}
switches.forEach(b=>b.addEventListener('click',()=>pause(!paused)));
if(media.addEventListener)media.addEventListener('change',e=>pause(e.matches));
else media.addListener?.(e=>pause(e.matches));
if('ResizeObserver'in window)new ResizeObserver(dimensions).observe(stage);else addEventListener('resize',dimensions);
if('IntersectionObserver'in window)new IntersectionObserver(entries=>{
 const v=entries[entries.length-1].isIntersecting;
 if(v!==view){view=v;activity()}
}).observe(stage);
document.addEventListener('visibilitychange',activity);
window.addEventListener('pageshow',e=>{if(e.persisted)activity()});
window.addEventListener('scroll',()=>{if(point&&!point.touch&&visible())direct(point.x,point.y)},{passive:true});
function tick(now){
 if(!active||!visible())return;
 const dt=previous?clamp(now-previous,1,65):16;previous=now;
 let gx=tx,gy=ty,gl=entry.matches(':hover')||document.activeElement===entry?-.58:0;
 if(reaction){
   const t=(now-reaction.start)/1000;
   if(reaction.type==='look'){
     if(t<.83){gx=-.39;gy=-.16;gl=.22}
     else if(t<1.27){gx=-.41;gy=.08;gl=.38}
     else if(t<2.15){gx=.35;gy=.14;gl=-.2}
     else reaction=null
   }else{
     if(t<.51){gx=-.45;gy=-.32;gl=.24}
     else if(t<1.04){gx=-.48;gy=.1;gl=.77}
     else if(t<1.37){gx=-.37;gy=.51;gl=.43}
     else if(t<1.91){gx=-.32;gy=-.11;gl=.18}
     else reaction=null
   }
   if(!reaction)queueGlance()
 }
 const k=1-Math.exp(-dt/(reaction ? 218 : 136));
 x+=(gx-x)*k;y+=(gy-y)*k;lean+=(gl-lean)*k;
 draw();
 if(reaction||Math.abs(gx-x)+Math.abs(gy-y)+Math.abs(gl-lean)>.0016)request();else previous=0
}
function loadPose(i){
 if(renderer||pending.has(i)||frames.has(i)||i<0||i>=45)return;
 pending.add(i);
 loadImage(assets+'poses/p'+i+'.webp').then(im=>{
  if(renderer)return;
  frames.set(i,im);activate()
 }).catch(()=>{}).finally(()=>pending.delete(i))
}
function renderPose(){
 const a=(x+1)*4,b=(y+1)*2,id=Math.round(a)+Math.round(b)*9;
 let min=Infinity,target=null;
 for(const [n,im] of frames){
  const dd=(a-n%9)**2+(b-Math.floor(n/9))**2;
  if(dd<min){min=dd;target=im}
 }
 if(!target)return;
 if(preview.src!==target.src)preview.src=target.src;
 if(stage.dataset.display!=='poses')stage.dataset.display='poses';
 if(failed)loadPose(id)
}
function useCPU(){
 if(!mesh||!texture)return;
 try{renderer=software(mesh,texture);kind='soft';activate()}
 catch{usePoses()}
}
let failed=false;
function usePoses(){
 renderer=null;failed=true;
 for(const id of [20,24,18,26,13,31,21,23,19,25,11,29])loadPose(id);
 activate()
}
function draw(){
 if(!renderer){renderPose();return}
 try{
  renderer(x<0?x*1.885:x*.46,y*.5,lean*.14,side);
  if(stage.dataset.display!==kind)stage.dataset.display=kind;
 }catch{
  if(kind==='gpu')useCPU();else usePoses()
 }
}
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();if(kind==='gpu')useCPU()
});
function init(){
 if(started)return;
 started=true;
 const posterReady=()=>{frames.set(22,poster);activate()};
 if(poster.complete&&poster.naturalWidth)posterReady();else poster.addEventListener('load',posterReady,{once:true});
 // These two genuine poses are enough to respond while the mesh streams.
 loadPose(20);loadPose(24);
 Promise.all([geometry(),loadImage(base+'plumage.jpg')]).then(([model,tex])=>{
  mesh=model;texture=tex;
  try{renderer=webgl(model,tex);kind='gpu';activate()}catch{useCPU()}
 }).catch(usePoses)
}
sync();activity();
})();
