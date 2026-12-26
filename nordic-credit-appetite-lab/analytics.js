const Core=(()=>{
'use strict';
const regions={IS:'Iceland',NO:'Norway',FI:'Finland',DK:'Denmark',SE:'Sweden'};
const keys=Object.keys(regions);
const segments={sme:'SME loans',hh:'Household loans',mortgage:'Residential mortgages',nfc:'Corporate loans',cre:'CRE-secured loans'};
const caps={sme:3.5,hh:2,mortgage:1.5,nfc:2.5,cre:2.5};
function checkSeries(d){
 if(d.quarters.length<13 || d.quarters.some((q,i)=>q!==(2023+Math.floor((i+2)/4))+'-Q'+(1+(2+i)%4)||!/^https:\/\/(www\.)?eba\.europa\.eu\//.test(d.sources[q]))) throw Error('Inconsistent period or source');
 for(const c of keys)for(const b of [...Object.keys(segments),'s2']){
  const row=d.values[c][b];
  if(row.length!==d.quarters.length||row.some(n=>!Number.isFinite(n)||n<0||n>=100))throw Error('Bad observation');
 }
}
const delta=(x,y)=>Math.round((x-y)*100);
const median=v=>[...v].sort((a,b)=>a-b)[2];
function stats(d,b,i){
 const m=median(keys.map(c=>d.values[c][b][i]));
 return keys.map(c=>{const a=d.values[c][b],n=a[i];return {c,n,m,q:i?delta(n,a[i-1]):null,y:i>=4?delta(n,a[i-4]):null,gap:delta(n,m),history:a.slice(0,i+1)}});
}
function shift(d,b,c,first){
 const a=d.values[c][b];
 return a.reduce((k,n,i)=>i>=Math.max(first,1)&&Math.abs(delta(n,a[i-1]))>=Math.abs(delta(a[k],a[k-1]))?i:k,Math.max(first,1));
}
const ceiling=(n,limit,growth)=>(limit*(1+growth/100)-n)*100/(1-n/100);
const minimum=n=>Math.ceil(-n*100/(1-n/100)-1e-8);
function stress(n,L,g,f){
 const end=v=>Math.max(0,v+(1-v/100)*f/100)/(1+g/100);
 const low=end(n-.05),high=end(n+.05),ratio=end(n),target=ceiling(n,L,g),margin=(L-ratio)*100;
 const status=low>L+1e-8?'Above limit':high<L-1e-8?'Below limit':'Rounding sensitive';
 return {ratio,low,high,target,margin,status,required:target-f};
}
return {checkSeries,keys,segments,stats,shift,ceiling,minimum,stress};

})();if(typeof module!=="undefined")module.exports=Core;
