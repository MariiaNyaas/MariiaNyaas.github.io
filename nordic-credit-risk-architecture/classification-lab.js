// Illustrative EU reference framework, not a production or national classification policy.
const classFields = [
 ['dpd','Contractual days past due (DPD)', 'number'],
 ['material','Applicable material arrears-duration trigger confirmed (>90 DPD, after materiality and counting checks)'],
 ['utp','Unlikeliness to pay in full confirmed (including qualifying distressed restructuring)'],
 ['impair','Credit impairment assessed under IFRS 9 (ordinary non-POCI asset)'],
 ['forborne','Concession due to financial difficulty assessed under CRR Art. 47b'],
 ['pull','Art. 47a(3) obligor pull-through trigger verified'],
 ['probation','Performing forborne exposure in Art. 47a(7) probation'],
 ['newFb','Additional forbearance granted during that probation'],
 ['signal','Other early-warning signal (illustrative internal policy)']
];
const classDefaults={dpd:0,material:'no',utp:'no',impair:'no',forborne:'no',pull:'no',probation:'no',newFb:'no',signal:'no'};
const classExample={
 current:{}, warning:{dpd:31,signal:'yes'}, utp:{utp:'yes',impair:'yes'},
 material:{dpd:91,material:'yes',impair:'unknown'}, immaterial:{dpd:91,material:'no',impair:'unknown'},
 modification:{forborne:'yes',impair:'unknown',utp:'unknown'},
 probation:{dpd:31,forborne:'yes',probation:'yes'},
 pull:{pull:'yes'}, unknown:{material:'unknown',utp:'unknown',impair:'unknown',forborne:'unknown',pull:'unknown',probation:'unknown',newFb:'unknown',signal:'unknown'}
};
const classState={...classDefaults,example:'current',cure:'ordinaryDefault',months:0,evidence:'unknown'};
const classCures={
 ordinaryDefault:{title:'Ordinary prudential default',months:3,
   evidence:'No remaining default trigger; review of behaviour, financial situation and likelihood of full repayment completed; any longer applicable minimum satisfied.',
   source:'EBA/GL/2016/07, section 7; Art. 178(5). See 2026 amendments.'},
 restructuring:{title:'Default due to distressed restructuring',months:12,
   evidence:'Clock from the latest relevant restructuring/default/grace-period event; regular scheduled payments, substantial payment where required, no remaining default trigger, and credible repayment assessment.',
   source:'EBA/GL/2016/07, section 7, paragraphs 72–73, as amended in 2026.'},
 nonforborne:{title:'Non-forborne NPE',months:0,
   evidence:'Default and accounting impairment exit criteria met; full timely repayment assessed likely; no amount >90 DPD; applicable NPE classification triggers no longer hold. No universal elapsed-period minimum is supplied here.',
   source:'CRR Art. 47a(4).'},
 forborneNpe:{title:'Forborne NPE → performing',months:12,
   evidence:'Clock from later of forbearance and NPE classification, no remaining Art. 47a(3) trigger, no arrears after modification, regular timely payment evidence and credible full repayment.',
   source:'CRR Art. 47a(6); probation continues under Art. 47a(7).'},
 probation:{title:'Performing forborne probation exit',months:24,
   evidence:'Clock since reclassification as performing under Art. 47a(6); timely payments over at least half the probation period with substantial aggregate principal or interest, and no exposure to obligor >30 DPD.',
   source:'CRR Art. 47a(7).'},
 accounting:{title:'Accounting credit-impairment review',months:0,
   evidence:'Credit impairment no longer supported by the applicable IFRS 9 assessment; reassess significant increase in credit risk separately. No automatic prudential probation rule is used.',
   source:'IFRS 9 Appendix A, 5.5 and 5.4.1–5.4.2; POCI excluded.'}
};
function classOr(values){return values.includes('yes')?'yes':values.includes('unknown')?'unknown':'no';}
function classAnd(a,b){return a==='no'||b==='no'?'no':a==='unknown'||b==='unknown'?'unknown':'yes';}
function classEvaluate(s){
 const directDefault=classOr([s.material,s.utp]);
 const probationFlag=classAnd(s.probation,classOr([s.newFb,s.dpd>30?'yes':'no']));
 const independentNpe=classOr([s.impair,s.pull,probationFlag]);
 // EBA GL paragraph 54: confirmed forborne NPE must be defaulted.
 const forborneNpe=classAnd(classOr([s.forborne,s.probation]),independentNpe);
 // Additional NPE indications prompt UTP review; do not assert a negative final default status.
 const defaultFlag=classOr([directDefault,forborneNpe,independentNpe==='no'?'no':'unknown']);
 // Do not propagate a review-only default flag to NPE when the independent NPE inputs already establish it.
 const npe=classOr([directDefault,independentNpe,forborneNpe]);
 const watch=classOr([s.signal,s.dpd>30?'yes':'no',s.forborne,s.probation,defaultFlag,s.impair,npe]);
 return {defaultFlag,stage3:s.impair,npe,forbearance:classOr([s.forborne,s.probation]),watch,probationFlag};
}
function classCure(s){
 const c=classCures[s.cure];
 if(!Number.isInteger(s.months)||s.months<0||s.months>1200)return 'invalid';
 if(s.months<c.months||s.evidence==='no')return 'hold';
 return s.evidence==='unknown'?'review':'eligible';
}
function classLabel(s){return {yes:'Trigger / evidence present',no:'No trigger shown in inputs',unknown:'Unresolved — investigate'}[s];}
function classSelect(id,value){return '<select id="'+id+'">'+[['no','No'],['yes','Yes'],['unknown','Unknown / unverified']].map(([v,l])=>'<option value="'+v+'"'+(value===v?' selected':'')+'>'+l+'</option>').join('')+'</select>';}
function renderClassificationLab(parent){
 const host=document.createElement('div');host.className='classification-lab';parent.append(host);
 host.innerHTML='<h3>High-risk exposure classification · illustrative EU reference</h3>'+
 '<p>Educational scenario only. Not a jurisdiction-specific, automated credit decision or reporting engine. The inputs are hypothetical findings made by separate expert assessments. Current classification triggers are not exit determinations; where historical status exists, apply the separate cure review below. The empirical IMF FSI and annual NPL data do not identify individual exposures.</p>'+
 '<details open><summary>Decision paths and scope</summary>'+
 '<ol><li><strong>Prudential default:</strong> assess material DPD under the applicable absolute and relative limits and documented clock, or UTP independently of arrears. Consider non-accrual, qualifying credit-related loss, distressed restructuring and bankruptcy indicators. CRR Art. 178 uses more than 90 days in the 2026 consolidated text. Retail may use facility-level assessment; group/obligor aggregation, technical arrears, cards, overdrafts and non-recourse factoring require special assessment. The historic 180-day discretion is not assumed in this 2026 reference.</li>'+
 '<li><strong>IFRS 9 credit impairment (commonly Stage 3):</strong> evaluate detrimental effects on estimated cash flows separately; significant financial difficulty, breach, distressed concession and bankruptcy may be evidence. Stage 2 significant increase in credit risk is distinct; the 30-day SICR and 90-day accounting default presumptions are rebuttable on appropriate evidence, not automatic Stage 3 rules. POCI assets excluded.</li>'+
 '<li><strong>NPE:</strong> default or accounting impairment, the applicable obligor pull-through (more than 20% of on-balance-sheet exposures >90 DPD, Art. 47a(3)), or performing-forborne probation with a further concession or >30 DPD. Scope here is an ordinary on-balance-sheet exposure; commitments likely unpaid and guarantees likely called have separate tests. Classifying as held for sale does not itself end NPE classification.</li>'+
 '<li><strong>Forbearance:</strong> assess concessions or refinancing because of existing or likely financial difficulty, including statutory examples in Art. 47b. Forbearance can be performing or non-performing; assess UTP, impairment and NPE independently. A mere commercial renegotiation is not necessarily forbearance. EBA default guidelines (2026 amendments, paragraphs 52–54 and 107) require a diminished-obligation assessment for concessions, with the maximum NPV-loss threshold of 1%; other UTP indicators still require review below that threshold. Confirmed forborne NPE must be treated as defaulted; other non-performing indications require UTP review.</li>'+
 '<li><strong>Watchlist:</strong> internal illustrative signal, not statutory default. Monitor arrears, covenant breach, liquidity loss and adverse external information; prioritise review, document evidence and escalate material cases to independent risk. Agree action plan, owner, due date, borrower contact, financial review and remediation (including sustainable restructuring where appropriate).</li></ol>'+
 '<p>Reference: <a href="https://eur-lex.europa.eu/eli/reg/2013/575/2026-01-01/eng">CRR consolidated 1 January 2026, Arts. 47a, 47b, 178</a> · <a href="https://eur-lex.europa.eu/eli/reg_del/2018/171/oj/eng">Delegated Regulation 2018/171, materiality</a> · <a href="https://www.eba.europa.eu/activities/single-rulebook/regulatory-activities/credit-risk/guidelines-application-definition-default?version=2026">EBA definition of default, 2026 amendments applicable 19 October 2026</a> · <a href="https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/">IFRS 9</a>. EU reference does not establish national or EEA implementation, supervisory threshold, accounting perimeter or institutional policy. Verify local rules before any professional application.</p></details>'+
 '<form class="class-controls"><label>Illustrative case<select id="classification-example">'+
 Object.entries({current:'No signals',warning:'31 DPD / early warning',utp:'UTP at 0 DPD',material:'91 DPD / material trigger',immaterial:'91 DPD / no material trigger',modification:'Forbearance / incomplete assessment',probation:'Probation / 31 DPD',pull:'NPE obligor pull-through',unknown:'Incomplete data',custom:'Custom inputs'}).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>'+
 classFields.map(([key,label,type])=>'<label>'+label+(type==='number'?'<input id="classification-'+key+'" type="number" min="0" max="36500" step="1" value="'+classState[key]+'">':classSelect('classification-'+key,classState[key]))+'</label>').join('')+'</form>'+
 '<div id="classification-results" role="status"></div>'+
 '<h4>Separate cure and probation review · historical status</h4><p>Never reset a classification just because arrears have been paid or the scenario has no current trigger. This is a separate hypothetical case, not a continuation of the inputs above. Select one historical status, time elapsed from its applicable event and whether all associated evidence has been reviewed. Review is not approval or automatic reclassification.</p>'+
 '<form class="class-cure-controls"><label>Review path<select id="classification-cure">'+Object.entries(classCures).map(([key,c])=>'<option value="'+key+'">'+c.title+'</option>').join('')+'</select></label><label>Completed calendar months since applicable event<input id="classification-months" type="number" min="0" max="1200" step="1" value="'+classState.months+'"></label><label>All path conditions independently confirmed'+classSelect('classification-evidence',classState.evidence)+'</label></form><div id="classification-cure-result" role="status"></div>';
 const get=id=>host.querySelector('#classification-'+id);
 const example=get('example');example.value=classState.example;get('cure').value=classState.cure;
 function update(){
   for(const [k,,type] of classFields)classState[k]=type==='number'?get(k).valueAsNumber:get(k).value;
   const r=host.querySelector('#classification-results');
   if(!Number.isInteger(classState.dpd)||classState.dpd<0||classState.dpd>36500||
       (classState.material==='yes'&&classState.dpd<=90)||
       (classState.probation==='yes'&&classState.forborne==='no')||
       (classState.newFb==='yes'&&(classState.probation==='no'||classState.forborne==='no'))){
     r.innerHTML='<p data-classification-error>Inconsistent or invalid inputs. Review DPD, material trigger and forborne probation evidence.</p>';return;
   }
   const v=classEvaluate(classState);
   const names={defaultFlag:'Prudential default trigger',stage3:'IFRS 9 credit-impairment evidence',npe:'Non-performing exposure trigger',forbearance:'Forbearance finding',watch:'Illustrative watchlist / escalation',probationFlag:'Probation re-entry trigger'};
   r.innerHTML='<div class="scroll"><table><caption>Independent flags · not final classifications</caption><tbody>'+Object.entries(names).map(([key,name])=>'<tr><th scope="row">'+name+'</th><td data-classification-flag="'+key+'" data-value="'+v[key]+'">'+classLabel(v[key])+'</td></tr>').join('')+'</tbody></table></div>'+
     '<p>'+(v.defaultFlag==='yes'||v.npe==='yes'||v.stage3==='yes'?'Priority independent risk and accounting review; assess remediation and required reporting.':Object.values(v).includes('unknown')?'Obtain missing evidence, preserve existing status and escalate unresolved findings.':v.watch==='yes'?'Assign watchlist owner and follow-up; assess financial position and support options.':'Continue regular monitoring; no current trigger in supplied inputs.')+'</p>';
 }
 function updateCure(){
   Object.assign(classState,{cure:get('cure').value,months:get('months').valueAsNumber,evidence:get('evidence').value});
   const c=classCures[classState.cure],v=classCure(classState);
   const msg={invalid:'Invalid elapsed time.',hold:'Retain status; minimum time or evidence condition not satisfied.',review:'Evidence incomplete; retain status and investigate.',eligible:'Minimum screen met on supplied assumptions; refer for documented independent exit review. No status change.'}[v];
   host.querySelector('#classification-cure-result').innerHTML='<p><strong>'+c.title+'</strong> · '+(c.months?('Minimum '+c.months+' calendar months'):'No generic elapsed-time rule modelled')+'. '+c.evidence+' <em>'+c.source+'</em></p><p data-cure-value="'+v+'">'+msg+'</p>';
 }
 example.addEventListener('change',()=>{if(example.value==='custom')return;
   Object.assign(classState,classDefaults,classExample[example.value],{example:example.value});
   for(const [k] of classFields)get(k).value=classState[k];update();
 });
 for(const [k] of classFields)get(k).addEventListener('input',()=>{classState.example='custom';example.value='custom';update();});
 for(const k of ['cure','months','evidence'])get(k).addEventListener('input',updateCure);
 for(const form of host.querySelectorAll('form'))form.addEventListener('submit',e=>e.preventDefault());
 update();updateCure();
}
