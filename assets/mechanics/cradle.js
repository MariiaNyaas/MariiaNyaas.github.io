/* A Newton's cradle, for illustration only. Coordinates in the swing plane.
   The two outside balls exchange angular velocity at the vertical. */
(()=>{
'use strict';
const get=id=>document.getElementById(id),canvas=get('cradle'),pad=get('pendulum'),msg=get('cradle-help'),g=canvas.getContext('2d');
if(!g){pad.hidden=msg.hidden=true;return}
const W=1000,H=600,R=62,L=327,Y=84,limit=.55,floor=493,TAU=2*Math.PI;
const axis=i=>500+(i-2)*R*2;
const root=document.documentElement,still=()=>root.dataset.still==='true';
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const clamp=(x,m,M)=>Math.max(m,Math.min(M,x));
const grad=(q,s)=>{for(const [x,v]of s)q.addColorStop(x,v);return q};
let side=-1,a=.49,v=0,frame=0,view=false,last=0,held=null,drawW=0,hover=-1,first=true;
const metal=[[0,'#232329'],[.075,'#aaaeb0'],[.16,'#555960'],[.23,'#25272c'],[.46,'#0e1012'],[.63,'#15171a'],[.82,'#373a3f'],[.91,'#555859'],[1,'#070809']];
const machined=[[0,'#060709'],[.09,'#484c51'],[.21,'#96999c'],[.26,'#65686c'],[.49,'#24262b'],[.76,'#090a0c'],[.94,'#515356'],[1,'#101113']];
const plate=(x,y,w,h,r,stops=metal,vertical=true)=>{
 g.fillStyle=grad(g.createLinearGradient(x,y,vertical?x:x+w,vertical?y+h:y),stops);
 g.beginPath();g.roundRect(x,y,w,h,r);g.fill()
};
function stroke(x,y,X,Z,col,weight=1){
 g.beginPath();g.moveTo(x,y);g.lineTo(X,Z);g.lineWidth=weight;g.strokeStyle=col;g.stroke()
}
function halo(x,y,w,h,stops){
 g.save();g.translate(x,y);g.scale(w,h);g.fillStyle=grad(g.createRadialGradient(0,0,0,0,0,1),stops);g.fillRect(-1,-1,2,2);g.restore()
}
// Orthographic ray-cast sphere. The surface reflects a dark studio with two strip lights,
// a broad ceiling, the table surface and the adjacent steel spheres.
function sphere(left,right,variant){
 const n=176,texture=make(n,n),ctx=texture.getContext('2d'),pixels=ctx.createImageData(n,n),p=pixels.data;
 const glow=(d,w)=>Math.exp(-d*d/(w*w));
 const panel=(x,half,soft)=>.5-.5*Math.tanh((Math.abs(x)-half)/soft);
 for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k+=4){
  const x=(i+.5)*2/n-1,y=1-(j+.5)*2/n,r=x*x+y*y;
  if(r>=1)continue;
  const z=Math.sqrt(1-r),rx=2*z*x,ry=2*z*y,rz=2*z*z-1;
  const u=Math.atan2(rx,rz),h=Math.asin(ry),f=Math.pow(1-z,3);
  const yaw=variant*.115;
  let val=8+7*z+22*f+18*Math.max(0,y);
  val+=55*glow(u+1.05-yaw,1.06)*glow(h-.63,.71);
  val+=125*panel(u+1.16-yaw+.36*h,.174,.058)*panel(h-.54,.54,.145);
  val+=40*panel(u+.84-yaw+.36*h,.068,.028)*panel(h-.54,.54,.1);
  val+=47*glow(u+.48-yaw,.93)*glow(h-1.19,.31);
  val+=80*glow(h-1.10,.07)*glow(u+.24-yaw,.69);
  val+=95*panel(u-1.66-yaw+.15*h,.075,.055)*panel(h-.13,.75,.18);
  val+=30*glow(u-1.95-yaw,.38)*glow(h+.31,.84);
  val+=31*glow(h+.48,.19)*glow(u-.36,.96)+14*glow(h+.77,.54);
  val+=49*glow(z-.16,.079)*Math.max(0,y*.65-x*.51+.28)+22*f;
  val+=20*glow(y+.83,.06)*glow(x,.66);
  if(x<0?left:right){
    const t=2*Math.abs(rx)-z;
    const delta=t*t-4+4*Math.abs(x);
    if(t>0&&delta>-.08){
     const mix=.5+.5*Math.tanh(delta*19);
     val=val*(1-.56*mix)+mix*(8+24*glow(delta-.065,.094)+16*glow(y-.29,.13))
    }
    val*=1-.51*glow(1-Math.abs(x),.12)*glow(y,.51)
  }
  const grain=2*Math.sin(122*j+138*i+17*variant)*Math.cos(i*41-j*49);
  const signal=variant===-2?48*glow(u+1.94,.052)*glow(h+.006,.41):0;
  val+=grain*(.5+val/115);
  p[k]=val*.966+signal;p[k+1]=val*1.002;p[k+2]=val*1.044+1;p[k+3]=255*clamp((1-r)*n*.27,0,1)
 }
 ctx.putImageData(pixels,0,0);return texture
}
let skin=null;
function glass(){
 if(skin)return;
 skin=Array.from({length:5},(_,i)=>sphere(i>0,i<4,i-2));
 skin[5]=sphere(false,false,-2);skin[6]=sphere(false,false,2);
 skin[7]=sphere(false,true,-1);skin[8]=sphere(true,false,1)
}
function mount(){
 // Calibrated black steel suspension bar and its five pivot collars.
 halo(500,Y,432,50,[[0,'#000a'],[1,'#0000']]);
 plate(101,Y-20,798,20,8);
 for(let i=0;i<2;i++){
  const x=i?878:110;plate(x,Y-22,12,24,3,machined,false);
  plate(x+1,Y-21,1.3,22,0);
 }
 for(let n=-30;n<=30;n++){
   const x=500+n*12.4;
   stroke(x,Y-18,x,Y-(n%5?14:10),'#e8eaeb66',1.2);
 }
 for(let i=0;i<5;i++){
   const x=axis(i);
   plate(x-14,Y-24,28,30,4,machined,false);
   plate(x-13,Y-18,26,2,0);plate(x-13,Y,26,2,0);
   halo(x,Y-9,7,7,[[0,'#121315'],[.48,'#1c1e23'],[.58,'#767b82'],[.7,'#0c0e11'],[1,'#090a0b33']]);
   stroke(x-2,Y-8,x+2,Y-10,'#888b91',1.3)
 }
}
function positions(){
 return [0,1,2,3,4].map(i=>{
  const b=i===(side<0?0:4)?a*side:0;
  return {x:axis(i)+Math.sin(b)*L,y:Y+Math.cos(b)*L,b,i}
 })
}
function paint(){
 if(!skin||!drawW)return;
 const balls=positions(),scale=canvas.width/W;
 g.setTransform(scale,0,0,scale,0,0);g.clearRect(0,0,W,H);
 g.imageSmoothingEnabled=true;
 halo(500,floor,486,83,[[0,'#55586045'],[.52,'#45494e36'],[1,'#2c2d3100']]);
 halo(500,floor+4,490,29,[[0,'#000e'],[.72,'#0005'],[1,'#0000']]);
 // Angle marks trace the true arc of the lifted ball.
 for(const dir of [-1,1]){
   const ox=axis(dir<0?0:4);
   for(let j=1;j<=28;j++){
     let u=j*.0195*dir,s=L+R+28,e=s+(j%5===0?11:5);
     stroke(ox+Math.sin(u)*s,Y+Math.cos(u)*s,ox+Math.sin(u)*e,Y+Math.cos(u)*e,j%5===0?'#c4c7ca88':'#a1a4a968',1.2)
   }
 }
 const blend=clamp(a*6,0,1);
 for(const {x,y,b,i} of balls){
   const lift=Y+L-y;
   g.save();g.globalAlpha=.68*Math.exp(-lift/40);
   halo(x,floor-4,R*1.43+lift,17+lift*.18,[[0,'#000'],[.51,'#0009'],[1,'#0000']]);g.restore();
   // Specular reflection on the plinth.
   g.save();g.translate(x,2*floor-y-29);g.scale(1,-.58);g.globalAlpha=.11*Math.exp(-lift/22);
   g.drawImage(skin[i],-R,-R,2*R,2*R);g.restore();
   g.save();g.translate(axis(i),Y);g.rotate(-b);
   const wireEnd=L-R-9;
   for(const dir of [-1,1]){
     let sx=dir*8,sy=-1,ex=dir*2;
     stroke(sx,sy,ex,wireEnd,'#090a0c',3.1);
     stroke(sx,sy,ex,wireEnd,grad(g.createLinearGradient(0,sy,0,wireEnd),[[0,'#7a7d84'],[.27,'#d7d9dc'],[.39,'#727678'],[.69,'#414245'],[.92,'#a3a7ab'],[1,'#33373c']]),1.42)
   }
   plate(-4.6,wireEnd-8,9.2,17,1.4,machined,false);plate(-8,wireEnd+3,16,9,2,machined,false);
   plate(-10,wireEnd+7,20,5,1.8);
   g.restore();
   g.drawImage(skin[i],x-R,y-R,R*2,R*2);
   if(blend>0&&((side<0&&i<2)||(side>0&&i>2))){
    g.globalAlpha=blend;g.drawImage(skin[({0:5,1:7,3:8,4:6})[i]],x-R,y-R,R*2,R*2);g.globalAlpha=1;
   }
   if(hover===i && !held){
     g.beginPath();g.arc(x,y,R-1,Math.PI*1.1,Math.PI*1.9);g.strokeStyle='#c6cacc80';g.lineWidth=1.65;g.stroke()
   }
 }
 mount()
}
function resize(){
 const w=Math.max(1,Math.round(pad.getBoundingClientRect().width*Math.min(devicePixelRatio||1,2)));
 if(w===drawW)return;
 drawW=w;canvas.width=w;canvas.height=Math.round(w*H/W);paint()
}
function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0}
function advance(dt){
 // Semi-implicit small steps keep the pendulum bounded. Mild losses at each collision.
 const steps=Math.ceil(dt*240),h=dt/steps;
 for(let i=0;i<steps;i++){
  v+=(-10.65*Math.sin(a)-.065*v)*h;a+=v*h;
  if(a<0){a=-a;v=-v*.913;side=-side}
  if(a>limit){a=limit;v=0}
  if(a<.004&&Math.abs(v)<.013){a=0;v=0;break}
 }
}
function tick(now){
 frame=0;if(!view||document.hidden||held||still())return;
 const dt=last?Math.min(.06,(now-last)/1000):0;last=now;
 advance(dt);paint();if(a||v)frame=requestAnimationFrame(tick);else last=0
}
function run(){if(!frame&&!held&&view&&!document.hidden&&!still())frame=requestAnimationFrame(tick)}
function sync(){
 stop();held=null;
 const paused=still();
 msg.textContent=paused?'Motion paused.':'Drag an outer sphere or tap to release.';
 pad.disabled=paused;
 pad.style.cursor=paused?'default':'';
 
 paint();run()
}
const show=flag=>{
 view=flag;
 if(!view){stop();return}
 glass();resize();
 if(first){first=false;paint()}
 run()
};
if('IntersectionObserver'in window){
 new IntersectionObserver(rows=>show(rows[0].isIntersecting && rows[0].intersectionRatio>.18),{threshold:[0,.18,.2]}).observe(pad)
}else show(true);
new ResizeObserver(resize).observe(pad);
document.addEventListener('motionchange',sync);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else run()});
function coord(e){const b=pad.getBoundingClientRect();return (e.clientX-b.left)/b.width*W}
function nudge(dir){stop();side=dir;a=.52;v=0;paint();run()}
pad.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0||still())return;
 stop();
 const x=coord(e),dir=x<500?-1:1;
 held={id:e.pointerId,x,dir,a:side===dir?a:0,oldA:a,oldV:v,oldS:side,dragged:false};
 pad.setPointerCapture(e.pointerId)
});
pad.addEventListener('pointermove',e=>{
 if(still())return;
 const x=coord(e);
 if(!held){
   const target=x<375?0:x>625?4:-1;if(hover!==target){hover=target;paint()}return
 }
 if(held.id!==e.pointerId)return;
 const dx=(x-held.x)*held.dir;
 if(!held.dragged&&Math.abs(dx)<6)return;
 held.dragged=true;
 a=Math.asin(clamp(Math.sin(held.a)+dx/L,0,Math.sin(limit)));
 side=held.dir;v=0;paint()
});
pad.addEventListener('pointerleave',()=>{hover=-1;if(!held)paint()});
function release(e){
 if(!held||held.id!==e.pointerId)return;
 const info=held;held=null;
 if(e.type==='pointercancel'){side=info.oldS;a=info.oldA;v=info.oldV;run();return}
 if(!info.dragged)nudge(info.dir);else run()
}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(ev,release);
pad.addEventListener('click',e=>{if(e.detail===0&&!still())nudge(-side)});
sync()
})();
