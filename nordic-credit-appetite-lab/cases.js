"use strict";
const caseNames={scope:'The 5% test',npv:'Forbearance',cash:'SME lending',watch:'Watchlist',irb:'Rating overrides'};
const prompts={scope:'Which portfolio is in scope?',npv:'Can a small concession still signal default?',cash:'Can strong collateral carry the loan?',watch:'Does a late certificate merit escalation?',irb:'How do expert upgrades perform?'};
const refs={
 scope:['EBA/GL/2018/06 · ¶¶8, 11–15','https://eba.europa.eu/sites/default/files/documents/10180/2425705/371ff4ba-d7db-4fa9-a3c7-231cb9c2a26a/Final%20Guidelines%20on%20management%20of%20non-performing%20and%20forborne%20exposures.pdf#page=14'],
 npv:['EBA/GL/2016/07 · ¶51','https://www.eba.europa.eu/documents/10180/1721448/052c260f-da9a-4c86-8f0a-09a1d8ae56e7/Guidelines%20on%20default%20definition%20%28EBA-GL-2016-07%29_EN.pdf#page=13'],
 update:['EBA/GL/2026/05 · amended ¶¶52–55','https://www.eba.europa.eu/sites/default/files/2026-05/35b162ff-9373-4fdb-87f2-7b775e1c2cfd/Amending%20Guidelines%20on%20definition%20of%20default.pdf#page=28'],
 cash:['EBA/GL/2020/06 · ¶¶118–122, 128–131, 137–138','https://www.eba.europa.eu/sites/default/files/document_library/Publications/Guidelines/2020/Guidelines%20on%20loan%20origination%20and%20monitoring/884283/EBA%20GL%202020%2006%20Final%20Report%20on%20GL%20on%20loan%20origination%20and%20monitoring.pdf#page=38'],
 irb:['EBA/GL/2017/16 · ¶¶203–207','https://www.eba.europa.eu/documents/10180/2033363/6b062012-45d6-4655-af04-801d26493ed0/Guidelines%20on%20PD%20and%20LGD%20estimation%20%28EBA-GL-2017-16%29.pdf#page=98']
};
refs.watch=['EBA/GL/2020/06 · ¶¶267, 269–272, 274–277',refs.cash[1].replace('page=38','page=64')];
refs.rates=['EBA/GL/2017/16 · ¶¶73–77',refs.irb[1].replace('page=98','page=67')];
const original={scope:{group:3.8,solo:5.2,cluster:true,deterioration:false},npv:{after:99200,cap:1,balloon:true,doubt:false,npe:false},cash:{cash:240,loss:15,hike:200},watch:{late:true,client:false,waiver:false,liquid:false},irb:{up:120,def:6,ceiling:10}};
const inputs=JSON.parse(JSON.stringify(original));
const refLinks=k=>(k==='npv'?['npv','update']:k==='irb'?['irb','rates']:[k]).map(n=>link(refs[n][1],refs[n][0])).join(' ');
const euro=n=>'€'+Math.round(n).toLocaleString('en-GB');
function tick(key,txt){return '<label class="check"><input id="'+key+'" type="checkbox" '+(inputs[s.case][key]?'checked':'')+'>'+txt+'</label>'}
function caseContent(k){
  const x=inputs[k];
  if(k==='scope'){
    const list=[x.group>=5?'consolidated group':'',x.solo>=5?'solo subsidiary':''].filter(Boolean);
    const below=list.length===2?'':list.length===0?'both levels':x.group<5?'the group':'the subsidiary';
    const trigger=list.length?'Apply sections 4 and 5 on NPE strategy and governance at '+(list.length===2?'both levels. ':'the level that meets the threshold. '):'Neither level meets the numerical test. ';
    const additional=!below?'The 5% test is sufficient at each level.':x.deterioration?
      'The supervisor should also require sections 4 and 5 for '+below+' given its finding of deteriorating asset quality (¶13).':
      x.cluster?'Below 5%, the supervisor may require sections 4 and 5 for the affected portfolio (¶12).':
      'Check for signs of deteriorating asset quality even below 5% (¶13).';
    return {
      title:'Who needs a non-performing exposure strategy?',
      fact:casePrompt()+' A country or product ratio cannot establish the trigger. Test a fictional banking group and one subsidiary, with no intermediate subgroup.',
      controls:slider('group','Group gross NPL ratio',x.group,1,8,.1,'%',1)+slider('solo','Subsidiary gross NPL ratio',x.solo,1,8,.1,'%',1)+tick('cluster','A sector portfolio has a material concentration of non-performing exposures')+tick('deterioration','The supervisor identifies deteriorating asset quality at both levels'),
      num:list.length+' of 2',unit:'at or above 5%',head:list.length?'Review the '+list.join(' and the '):x.deterioration?'Supervisory action below 5%':x.cluster?'Review the concentrated portfolio':'No numerical trigger at either level',
      why:trigger+additional,
      action:'Reconcile gross NPLs and loans at each level, including any sub-consolidated entities. Document supervisory decisions. All credit institutions should apply sections 6–9 proportionately.',
      twist:'Set both ratios to 4.9%. Compare a sector concentration with a supervisory finding of deterioration. Then move one ratio to exactly 5%.',
      proof:'Entity NPL schedules, consolidation perimeter, inflows, forborne balances and geographic or sector concentrations.',
      record:'Gross NPL ratio · group '+pct(x.group)+', subsidiary '+pct(x.solo)+'. Sector concentration '+(x.cluster?'present':'absent')+'. Supervisory finding of deterioration at both levels '+(x.deterioration?'yes':'no')+'.'
    };
  }
  if(k==='npv'){
    const {doPct,vs,boundary}=diminished(100000,x.after,x.cap),def=vs>0||x.npe||x.doubt;
    const test=vs>0?'The reduction exceeds the institution’s threshold (¶52). ':vs===0?'Equality alone does not trigger default under ¶52. ':doPct<0?'The revised present value is higher. Other signs of unlikeliness to pay still matter (¶53). ':'The reduction falls below the threshold. ';
    const findings=(x.npe?'Forborne non-performing exposures under CRR Articles 47a and 47b should be classified as defaulted (¶54). ':'')+
      (x.doubt?'Reasonable doubts about full, timely repayment support classifying the obligor as defaulted.':def?'':x.balloon?'The final lump sum warrants investigation. Verify how the borrower will fund it.':'Check other indicators of unlikeliness to pay before reaching a conclusion.');
    return {
      title:'Does the concession imply default?',
      fact:'A bank grants a forbearance measure. Original expected cash flows, including unpaid interest and fees, have a net present value (NPV) of €100,000. Both schedules use the original effective interest rate.',
      controls:slider('after','Revised present value, €',x.after,96000,101000,50,'')+slider('cap','Institution threshold',x.cap,.1,1,.05,'%',2)+tick('balloon','A large final payment is due')+tick('doubt','A documented assessment finds reasonable doubt about full, timely repayment')+tick('npe','The exposure is already forborne and non-performing'),
      num:pct(Math.abs(doPct),2),unit:doPct<0?'increase in NPV':'reduction in NPV',head:def?'Default indicated':vs===0?'At the boundary · review required':x.balloon?'Challenge the final payment':'Complete the unlikeliness-to-pay review',
      why:(test+findings).trim(),
      action:(def?'Record the default, its basis and the affected exposures.':'Obtain the repayment plan, assess other grounds for default and document the conclusion.')+' A revised NPV below '+euro(boundary)+' triggers the numerical test.',
      twist:'Try €99,200 at 1.00%, then lower the threshold to 0.75%. Recompute the percentage reduction from original NPV for each forbearance measure. The EBA ceiling is 1%.',
      proof:'Original effective rate, both cash-flow schedules, concessions, past restructurings, grace periods and verified repayment sources.',
      record:'Before €100,000 · after '+euro(x.after)+' · threshold '+pct(x.cap,2)+'. '+['balloon','doubt','npe'].map((v,i)=>['Final lump sum','Repayment doubt','Forborne NPE'][i]+(x[v]?' yes':' no')).join(' · ')+'.'
    };
  }
  if(k==='cash'){
    const a=stressCash(x.cash,x.loss,x.hike);
    const gap=Math.abs(a.buffer)<1e-6?0:a.buffer,room=Math.abs(a.rateRoom)<1e-6?0:a.rateRoom;
    const coverage=fmt(a.ratio,gap!==0&&Math.abs(a.ratio-1)<.005?4:2);
    return {
      title:'Can the business service the loan?',
      fact:'A small trading company seeks a €2m floating-rate loan secured by a €3m warehouse. First-year debt service is €180k before stress. Assume immediate repricing and principal paid at year-end. Operating cash flow must fund repayment.',
      controls:slider('cash','Annual cash available, €k',x.cash,150,350,5,'')+slider('loss','Cash-flow decline',x.loss,0,50,1,'%')+slider('hike','Interest rate rise',x.hike,0,500,25,' bp'),
      num:coverage+'×',unit:'cash coverage',head:gap===0?'No cushion under stress':gap<0?'Close the funding gap':'Verify the remaining buffer',
      why:'Cash of '+euro(a.stressed*1000)+' against '+euro(a.debt*1000)+' due '+(gap===0?'leaves no surplus.':'leaves a '+euro(Math.abs(gap)*1000)+(gap<0?' shortfall.':' surplus.'))+' Collateral may reduce loss severity. It cannot establish operating repayment capacity.',
      action:(gap<0?'Seek lower debt service or a revised structure and repeat the test before approval.':'Challenge forecasts, other liabilities and headroom before deciding.')+' '+(room<0?'Even at the original rate, cash falls short.':room===0?'Even the original rate leaves no cushion.':'A rise of '+fmt(room,Number.isInteger(Math.round(room*100)/100)?0:2)+' bp from the original rate brings coverage to 1×.'),
      twist:'Hold collateral constant as rates rise. Divide stressed cash available for debt service by first-year interest and principal. This sensitivity and the 1× break-even point are illustrative.',
      proof:'Cash-flow bridge, tax and working capital, other creditors, rate reset dates, collateral valuation and enforceable security.',
      record:'Available cash '+euro(x.cash*1000)+' · decline '+pct(x.loss,0)+' · floating rate shock '+bp(x.hike)+'.'
    };
  }
  if(k==='watch'){
    const n=[x.late,x.client,x.waiver,x.liquid].filter(Boolean).length;
    return {
      title:'Escalate or keep monitoring?',
      fact:'Payments are current and the relationship manager proposes renewal. The bank’s policy treats each event below as an early warning trigger.',
      controls:tick('late','The covenant certificate arrived late')+tick('client','The largest customer terminated its contract')+tick('waiver','The borrower requested a covenant waiver')+tick('liquid','Cash forecasts show a funding gap within 90 days'),
      num:String(n),unit:n===1?'warning signal':'warning signals',head:x.liquid?'Urgent repayment assessment':x.client||x.waiver?'Escalate for a watchlist review':n?'Investigate the reporting delay':'Continue scheduled monitoring',
      why:x.liquid?'Verify the liquidity gap and committed funding immediately. Assess unlikeliness to pay independently, even with payments current.':x.client||x.waiver?'Check the effect on debt service, ratings and covenants. For any waiver, assess financial difficulty and possible forbearance.':n?'Reconcile the certificate and recalculate covenants. Delay alone does not establish default or mandate watchlisting.':'No warning sign is selected in this example. Complete normal renewal checks.',
      action:n?'Intensify monitoring now. Obtain updated figures, assess severity and escalate without delay to the credit decision-maker. Record and communicate the watchlist decision, owner and next review.':'Confirm the reporting schedule and assigned owner. Reassess on new evidence.',
      twist:'Select only the funding gap, then only the late certificate. Compare urgency and evidence. The count has no regulatory weight.',
      proof:'Covenant calculations, correspondence, cash forecast, rating review, watchlist rationale, exit criteria and reporting to senior management.',
      record:['Late certificate','Lost customer','Waiver request','Funding gap'].filter((_,i)=>[x.late,x.client,x.waiver,x.liquid][i]).join(' · ')||'No selected warnings.'
    };
  }
  const a=rating(x.up,x.def);
  return {
    title:'Are judgemental upgrades adding risk?',
    fact:'One internal ratings-based (IRB) model, one calibration segment. Start with one rating each for 1,000 non-defaulted corporate borrowers with outstanding obligations. The only overrides are 20 downgrades and the upgrades below. In the upgrades’ original grade, 15 of 500 unchanged peers default within a year.',
    controls:slider('up','Upgraded borrowers',x.up,50,250,5,'')+slider('def','One-year defaults among upgrades',x.def,0,20,1,'')+slider('ceiling','Internal override maximum',x.ceiling,5,25,1,'%'),
    num:pct(a.freq),unit:'override rate',head:a.freq>x.ceiling?'Escalate the policy breach':'Check override performance',
    why:a.n+' of 1,000 ratings were overridden. Defaults among upgrades reached '+pct(a.observed,2)+' ('+x.def+'/'+x.up+') versus 3.00% among unchanged peers ('+signed(a.excess,2)+' pp). Selection and small counts limit inference.',
    action:(a.freq>x.ceiling?'Record the breach and take remedial action under model policy. ':'Document overrides even within the internal maximum. ')+'Compare predictive performance before and after overrides by direction, person responsible and vintage.',
    twist:'Vary defaults at a fixed upgrade count. For formal one-year grade rates, use opening grades after overrides. Retain exits and migrations in the opening cohort and count each defaulting borrower once.',
    proof:'Original and final grades, rationale, date, staff making and approving overrides, outcomes, exits and model policy. The maximum is illustrative.',
    record:x.up+' upgrades · '+x.def+' subsequent defaults · 20 downgrades · internal maximum '+pct(x.ceiling,0)+'.'
  };
}
function decision(c){
 return `<div class="resultnumber"><b>${c.num}</b><span>${c.unit}</span></div><h2>${c.head}</h2><p>${c.why}</p><div class="brow">Suggested next step</div><p>${c.action}</p>`;
}
function cases(){
 const k=s.case,c=caseContent(k);
 return `<div class="caseNav">${Object.entries(caseNames).map(([key,n])=>`<button data-case="${key}" aria-pressed="${k===key}">${smallIcon(key)}${n}</button>`).join('')}</div>
 <section class="split equal"><div class="card facts"><div class="row"><div class="brow">Illustrative case</div><button data-act="resetcase">Reset case</button></div><h2>${c.title}</h2><p>${c.fact}</p><div class="choices">${c.controls}</div></div>
 <div class="card assessment"><div class="brow">Credit risk assessment</div><div aria-live="polite" id="decision">${decision(c)}</div><div class="refs">${refLinks(k)}</div></div></section>
 <section class="card after"><div><h3>Test the judgement</h3><p>${c.twist}</p></div><div><h3>Evidence to request</h3><p>${c.proof}</p></div></section>
 <p class="disclaimer">EU guidance as at 26 December 2026. ${k==='npv'?'EBA/GL/2026/05 applies from 19 October 2026. '+link('https://sedlabanki.is/log-og-reglur/nr/vidmidunarreglur-eba-um-skilgreiningu-a-vanefndum-samkvaemt-178-gr-reglugerdar-esb-nr-575-2013-crr','Iceland’s Circular 30/2026')+' gives the same date. '+link('https://www.finanstilsynet.no/tilsyn/arkiv-fellessider-tilsyn/modul-for-kredittrisiko/modul-for-kredittrisiko---evaluering-av-styring-og-kontroll/','Norway’s supervisory guidance')+' cites the amendment. ':''}Case inputs are hypothetical. Market filters do not determine jurisdiction. For Norway and Iceland, confirm the underlying EEA rules and national supervisory practice.</p>`;
}
