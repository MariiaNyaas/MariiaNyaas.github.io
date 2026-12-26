"use strict";
const names = {NO:'Norway', SE:'Sweden', DK:'Denmark', FI:'Finland', IS:'Iceland'};
const books = {sme:'SMEs',hh:'Households',mortgage:'Residential mortgages',nfc:'Companies',cre:'Commercial property'};
const caps={sme:3.5,hh:2,mortgage:1.5,nfc:2.5,cre:2.5};
const countries=Object.keys(names);
const fmt=(n,d=1)=>Number.isFinite(n)?n.toFixed(d).replace(/^-0\.0+$/,'0.'+'0'.repeat(d)).replace('-','−'):'—';
const pct=(n,d=1)=>Number.isFinite(n)?fmt(n,d)+'%':'—';
const signed=(n,d=1)=>Number.isFinite(n)?(n>=.5/10**d?'+':'')+fmt(Math.abs(n)<.5/10**d?0:n,d):'—';
const bp=(n,d=0)=>Number.isFinite(n)?signed(n,d)+' bp':'—';
const qLabel=q=>q?q.slice(-2)+' '+q.slice(0,4):'—';
const round=(n,d=1)=>Math.round(n*10**d)/10**d;
function simulate(n,limit,x,g) {
  // n and limit are percent points. x is bp of performing loans, g is %.
  const growth=1+g/100, perf=1-n/100;
  const add=perf*x/100, end=(n+add)/growth, capacity=(limit*growth-n)*100/perf;
  const thresholdGap=(limit-end)*100;
  const low=Math.max(0,(n-.05+(perf+.0005)*x/100)/growth),high=Math.max(0,(n+.05+(perf-.0005)*x/100)/growth);
  const infeasible=n+add < -1e-8, uncertain=low<=limit+1e-8&&high>=limit-1e-8;
  return {end,capacity,add,thresholdGap,flow:add*100,denom:(end-n-add)*100,
    low,high,infeasible,uncertain,status:infeasible?'Infeasible':uncertain?'Rounding sensitive':thresholdGap<0?'Above limit':end>=.85*limit-1e-9?'Near limit':'Within limit'};
}
const minFlow=n=>Math.ceil(-n*100/(1-n/100)-1e-8);
function diminished(before,after,limit) {
  const doPct=(before-after)*100/before;
  return {doPct,vs:Math.abs(doPct-limit)<1e-10?0:Math.sign(doPct-limit),boundary:before*(1-limit/100)};
}
function stressCash(cash,loss,hike) {
  // € thousands, annual debt service on €2m floating-rate opening balance
  const stressed=cash*(1-loss/100),debt=180+2000*hike/10000;
  return {stressed,debt,ratio:stressed/debt,buffer:stressed-debt,rateRoom:(stressed-180)/2000*10000};
}
function rating(up,def) {
  const n=up+20, excess=(def/up-.03)*100;
  return {n,freq:n/10,excess,observed:100*def/up};
}
if(typeof module!=='undefined')module.exports={simulate,diminished,stressCash,rating};
