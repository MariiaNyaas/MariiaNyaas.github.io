(() => {
 const compose=document.getElementById('write-note');
 if(!compose)return;
 compose.addEventListener('click',()=>{
   const mailbox=['mariia','v','nyaas'].join('.');
   const host=['gmail','com'].join('.');
   const subject=encodeURIComponent('Conversation | Financial & Risk Intelligence');
   window.location.href='mailto:'+mailbox+'@'+host+'?subject='+subject;
 });
 compose.hidden=false;
})();
(() => {
 'use strict';
 const button=document.querySelector('.plume');
 const image=button.querySelector('img'),canvas=button.querySelector('canvas');
 const clip=document.getElementById('progress'),ink=button.querySelector('.ink');
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 const still=()=>document.documentElement.dataset.still==='true'||
  (document.documentElement.dataset.still!=='false'&&media.matches);
 const rad=Math.PI/180;
 const clamp=x=>Math.max(0,Math.min(1,x));
 const ease=x=>(x=clamp(x),x*x*x*(x*(x*6-15)+10));
 const lerp=(from,to,k)=>from+(to-from)*k;
 const curve=x=>1.12-.14*Math.exp(-.5*((x-.614)/.102)**2);
 const rest={x:.027,y:1.022,lean:0,tilt:0,roll:0};
 const duration=3850;
 let renderer,seen=false,ready=false,visible=false,elapsed=0,previous=0,playing=false,raf=0,timer=0;
 let aim=0,direction=0;
 // The origin is the ink point. Geometry is expressed in dial diameters.
 // The rachis curves lengthwise, with the two vanes cupped across it.
 function model(){
   const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:false,premultipliedAlpha:true,preserveDrawingBuffer:true});
   if(!gl)throw Error('No WebGL');
   const program=gl.createProgram();
   function shader(kind,src){
     const sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);
     if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
     gl.attachShader(program,sh);gl.deleteShader(sh);
   }
   shader(gl.VERTEX_SHADER,`
     attribute vec2 uv;
     uniform vec2 tip;
     uniform vec3 angle;
     varying mediump vec2 coords;
     varying mediump float spec;
     void main(){
       coords=uv;
       vec2 axis=normalize(vec2(.823,-.928));
       vec2 p=uv-vec2(.0606,.9745);
       float r=dot(p,axis);
       float w=dot(p,vec2(-axis.y,axis.x));
       float f=smoothstep(.09,.39,r);
       float z=f*(.09*sin(2.54*r)-1.1*w*w+.14*(r-.6)*w);
       vec3 ca=cos(angle),sa=sin(angle);
       float d=ca.z*w-sa.z*z;
       float b=sa.z*w+ca.z*z;
       float len=ca.y*r-sa.y*b;
       float depth=sa.y*r+ca.y*b;
       vec2 pos=tip+(vec2(ca.x,-sa.x)*len+vec2(sa.x,ca.x)*d)*(1.12/(1.+.085*depth));
       spec=f*(.08*sin(angle.x-.84)*sin(3.14*r)+.32*sa.z*(w*3.+.58));
       vec2 screen=(pos+vec2(.25,.3))/vec2(1.5,1.6);
       gl_Position=vec4(2.*screen.x-1.,1.-2.*screen.y,0.,1.);
     }`);
   shader(gl.FRAGMENT_SHADER,`
     precision mediump float;
     varying mediump vec2 coords;
     varying mediump float spec;
     uniform sampler2D tex;
     void main(){
       vec4 c=texture2D(tex,coords);
       c.rgb*=1.+spec;
       gl_FragColor=c;
     }`);
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   gl.useProgram(program);
   const N=50,vertices=[],indices=[];
   for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
     vertices.push(i/N,j/N);
     const k=i+j*(N+1);
     if(i<N&&j<N)indices.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1);
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
   const uv=gl.getAttribLocation(program,'uv');
   gl.enableVertexAttribArray(uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
   for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   const tip=gl.getUniformLocation(program,'tip'),angle=gl.getUniformLocation(program,'angle');
   return pose=>{
     gl.viewport(0,0,canvas.width,canvas.height);
     gl.clear(gl.COLOR_BUFFER_BIT);
     gl.uniform2f(tip,pose.x,pose.y);
     gl.uniform3f(angle,Math.atan2(.928,.823)+pose.lean*rad,pose.tilt*rad,pose.roll*rad);
     gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
     button.classList.add('rendered');
   };
 }
 // A rigid stylus can still draw on devices that do not offer WebGL.
 function simple(p){
   button.classList.remove('rendered');
   image.style.left=((p.x-.0606*1.12)*100)+'%';
   image.style.top=((p.y-.9745*1.12)*100)+'%';
   image.style.transform='rotate('+(-p.lean)+'deg) rotate(-48.43deg) rotateY('+p.tilt+'deg) rotateX('+p.roll+'deg) rotate(48.43deg)';
 }
 function poseAt(ms){
   const lift=ease(ms/620),write=ease((ms-620)/1600);
   const returnToMargin=ease((ms-2230)/950),tap=ease((ms-3340)/145),away=ease((ms-3485)/365);
   const sweep=lerp(.232,.996,write);
   const x=lerp(lerp(.027,sweep,lift),.027,returnToMargin);
   const y=lerp(lerp(rest.y,curve(sweep),lift),.993,returnToMargin)
     -.044*Math.sin(Math.PI*lift)-.118*Math.sin(Math.PI*returnToMargin)
     +.127*tap-.098*away;
   const active=lift*(1-returnToMargin);
   return {x,y,
     lean:(9+52*write)*active+4*Math.sin(returnToMargin*Math.PI)-1.4*(tap-away),
     tilt:(29+10*Math.exp(-.5*((sweep-.614)/.163)**2))*active+11*Math.sin(returnToMargin*Math.PI),
     roll:active*(-10+23*write)+Math.sin(Math.PI*returnToMargin)*10
   };
 }
 function paint(ms){
   const p=poseAt(ms);
   if(!playing){p.lean+=direction*3.2;p.roll+=direction*12;p.tilt+=Math.abs(direction)*6}
   renderer(p);
   clip.setAttribute('width',ms<620?0:ms>2220?1070:p.x*1000);
   ink.style.setProperty('--drop',String(ease((ms-3465)/115)));
 }
 function frame(now){
   raf=0;
   if(!visible||!ready||document.hidden||still())return;
   const dt=previous?Math.min(85,Math.max(0,now-previous)):16;
   previous=now;
   if(playing){
     elapsed=Math.min(duration,elapsed+dt);
     if(elapsed===duration){
       playing=false;button.classList.add('conclusion');
       clearTimeout(timer);timer=setTimeout(()=>button.classList.remove('conclusion'),4100);
     }
   }
   direction+=((playing?0:aim)-direction)*(1-Math.exp(-dt/140));
   paint(playing?elapsed:duration);
   if(playing||Math.abs(direction-aim)>.002)schedule();
   else previous=0;
 }
 function schedule(){
   if(!raf&&visible&&ready&&!document.hidden&&!still())raf=requestAnimationFrame(frame);
 }
 function replay(){
   if(!ready||still()||document.hidden)return;
   playing=seen=true;elapsed=previous=0;direction=0;
   clearTimeout(timer);button.classList.remove('conclusion');
   schedule();
 }
 function sync(){
   button.disabled=still()||!ready;
   if(!visible||document.hidden||still()){
     cancelAnimationFrame(raf);raf=previous=0;
     if(still()&&ready){playing=false;direction=0;paint(duration)}
     return;
   }
   if(ready&&!seen)replay();else schedule();
 }
 function resize(){
   const size=Math.max(270,Math.min(780,Math.round(button.getBoundingClientRect().width*Math.max(1.75,window.devicePixelRatio||1))));
   canvas.width=Math.round(size*1.5);canvas.height=Math.round(size*1.6);
   if(ready)paint(playing?elapsed:duration);
 }
 function init(){
   if(ready||!image.naturalWidth)return;
   try{renderer=model()}catch{renderer=simple}
   ready=true;resize();sync();
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer=simple;paint(playing?elapsed:duration)});
 canvas.addEventListener('webglcontextrestored',()=>{ready=false;init()});
 if(image.complete)init();else image.addEventListener('load',init,{once:true});
 button.addEventListener('click',replay);
 const scene=button.closest('.closing');
 scene.addEventListener('pointermove',e=>{
   if(still()||e.pointerType==='touch'||!visible)return;
   const b=button.getBoundingClientRect();
   aim=Math.tanh((e.clientX-b.left-b.width/2)/(b.width*.9));schedule();
 },{passive:true});
 scene.addEventListener('pointerleave',()=>{aim=0;schedule()});
 if('ResizeObserver' in window)new ResizeObserver(resize).observe(button);
 if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
   visible=entry.isIntersecting;
   sync();
 },{rootMargin:'0px 0px -24px 0px'}).observe(button.querySelector('#plume-note'));
 else {visible=true;sync()}
 document.addEventListener('visibilitychange',sync);
 document.addEventListener('motionchange',sync);
 media.addEventListener?.('change',sync);
})();
