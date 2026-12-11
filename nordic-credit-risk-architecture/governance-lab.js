/* Educational governance mapping; evidence references are not compliance attestations. */
(() => {
  const sources = {
    crr: ['CRR (575/2013), consolidated 01 Jan 2026','https://eur-lex.europa.eu/eli/reg/2013/575/2026-01-01/eng'],
    crr3: ['CRR III (2024/1623), Art. 2','https://eur-lex.europa.eu/eli/reg/2024/1623/oj/eng'],
    crd: ['CRD (2013/36/EU), Arts. 74, 76, 79','https://eur-lex.europa.eu/eli/dir/2013/36/oj/eng'],
    crd6: ['CRD VI (2024/1619), Art. 2','https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX%3A32024L1619'],
    trans: ['European Commission transposition status, 19 Nov 2026','https://finance.ec.europa.eu/regulation-and-supervision/financial-services-legislation/enforcement-and-infringements-banking-and-finance-law/monitoring-banking-and-finance-directives/capital-requirements-directive-vi_en'],
    ig: ['EBA internal governance, 2021 version','https://www.eba.europa.eu/activities/single-rulebook/regulatory-activities/internal-governance/guidelines-internal-governance-under-crd?version=2021'],
    igNew: ['EBA internal governance revision, 5 Nov 2026','https://eba.europa.eu/activities/single-rulebook/regulatory-activities/internal-governance/guidelines-internal-governance-under-crd?version=2025'],
    lom: ['EBA loan origination and monitoring (2020/06)','https://eba.europa.eu/activities/single-rulebook/regulatory-activities/credit-risk/guidelines-loan-origination-and-monitoring'],
    ecl: ['EBA credit risk management and ECL (2017/06)','https://www.eba.europa.eu/guidelines-credit-risk-management-practices-and-accounting-expected-credit-losses'],
    ifrs: ['IFRS 9 Financial Instruments','https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/'],
    ecb: ['ECB guide to internal models v4.1, 26 Jun 2026','https://www.bankingsupervision.europa.eu/ecb/pub/pdf/ssm.supervisory_guide_egim_202606.en.pdf'],
    dkAct: ['Denmark Financial Business Act, consolidated 2026 No. 432','https://www.retsinformation.dk/eli/lta/2026/432'],
    fiAct: ['Finland Credit Institutions Act 610/2014','https://www.finlex.fi/fi/lainsaadanto/2014/610'],
    seAct: ['Swedish Parliament: EU bank package, 2025/26:FiU41','https://www.riksdagen.se/sv/dokument-och-lagar/dokument/betankande/eus-bankpaket_hd01fiu41/'],
    noCrr: ['Norwegian FSA: CRR3 introduction, 1 Apr 2025','https://www.finanstilsynet.no/nyhetsarkiv/nyheter/2025/eus-endrede-kapitalkravsforordning-crr3-innfores-i-norge1.-april-2025'],
    noAct: ['Norway Act 19 Jun 2026 No. 40','https://lovdata.no/dokument/NL/lov/2026-06-19-40'],
    noComm: ['Norway partial commencement regulation 1151','https://lovdata.no/dokument/LTI/forskrift/2026-06-19-1151']
  };
  const labels = {law:'Binding EU regulation / national transposition required for directive',
    guidance:'Supervisory guidance',accounting:'Accounting standard (where applicable)',practice:'Illustrative internal practice'};
  // Requirement and legal classification are distinct from proposed metrics, controls and governance owners.
  const rows = [
    ['G01','law','Framework','crd','Art. 74: sound governance and internal controls','Unclear ownership','Open control exceptions (count)','Group framework and delegated authority inventory','Management body / 1LoD executives','Risk Committee → management body','Approved framework; delegation register; minutes'],
    ['G02','law','Appetite','crd','Art. 76: management body oversight of risk and risk strategy','Excess risk taking','Limit utilisation (%) and headroom (metric units)','Board-approved appetite with limits, warnings and exception authority','Management body; 1LoD portfolio owners','CRO challenge → Risk Committee → management body','Risk appetite statement; limit pack; decision record'],
    ['G03','guidance','Framework','ig','Independent risk management and internal control framework','Unchallenged or conflicted decisions','Outstanding independent challenges (count)','Separate reporting lines and documented dissent; no self-validation','CRO / independent 2LoD','Escalate unresolved disagreement to management body','Challenge log; organisation chart; sign-off'],
    ['G04','law','Origination','crd','Art. 79: sound credit-granting and administration criteria','Unaffordable or inadequately assessed lending','Policy exceptions / decisions (%)','Creditworthiness assessment; controlled authority; exception review','1LoD head of lending','Credit Committee; material deviations to CRO','Application evidence; decision rules; approvals'],
    ['G05','guidance','Origination','lom','Lifecycle governance and creditworthiness assessment','Weak underwriting and collateral valuation','Missing assessment / eligible applications (%)','File completeness gate and periodic independent file review','1LoD credit operations','Credit Committee; 2LoD challenge','Assessment files; collateral valuation; sampling results'],
    ['G06','guidance','Monitoring','lom','Monitoring of borrowers and credit facilities','Deterioration detected too late','Overdue reviews / due reviews (%)','Covenant monitoring, early warning triggers, watchlist action','1LoD portfolio monitoring','Portfolio Committee; escalation for material deterioration','Review schedules; trigger logs; actions'],
    ['G07','law','Classification','crr','Arts. 47a, 47b, 178: NPE, forbearance and default','Misclassification and delayed default recognition','Unresolved trigger reviews (count)','Separate classification rules and documented exceptions; reconciliation','1LoD credit administration','Credit Committee; 2LoD interpretation challenge','Default/NPE reconciliation; case files; rule version'],
    ['G08','accounting','Classification','ifrs','IFRS 9 section 5.5: impairment and expected credit losses','Understated loss allowance','Stage 2 / in-scope gross exposure (%); ECL (currency)','SICR and impairment methodology; scenario governance; finance reconciliation','Finance / impairment owner','Impairment Committee → management body','ECL bridge; assumptions; impairment minutes'],
    ['G09','guidance','Models','ecl','Sound credit-risk management supporting ECL','Inadequately governed forward-looking estimates','Unresolved ECL finding count','Review scenario weighting and management adjustments; independent challenge','Finance / ECL model owner','Impairment Committee; CRO dissent recorded','Validation evidence; overlay inventory; approvals'],
    ['G10','law','Models','crr','Arts. 143, 185: IRB permission and validation of parameter estimates','Misestimated capital parameters','Observed default versus PD (pp), LGD error (pp)','Independent validation against outcomes; documented deviations and remediation','IRB model owner; independent validation','Model Risk Committee; competent authority where required','Validation report; annual updates; permission records'],
    ['G11','law','Models','crr','Arts. 189–191: IRB governance, credit risk control and internal audit','Model oversight conflicts','Overdue validation or audit findings (count)','Separate credit risk control and independent audit; management reporting','Management body; credit risk control unit','Model Risk Committee; Audit Committee','Rating reports; audit reports; action log'],
    ['G12','guidance','Models','ecb','Overarching principles §§3–7 and credit-risk chapter A: model governance','Weak lineage and challenge','Models without current validation (count)','Model inventory, version controls, validation independence and change review','Model owner; independent validator','Model Risk Committee; supervisory liaison as appropriate','Model inventory; lineage; validation/change records'],
    ['G13','law','Capital','crr','Arts. 92, 465: capital requirements and output-floor transition','Incorrect RWA or inadequate capital headroom','CET1 ratio (%); capital headroom (pp)','Recalculate applicable floor and reconcile regulatory reports','Finance / capital management','Capital Committee → management body','Capital returns; calculation evidence; local transition register'],
    ['G14','practice','Monitoring',null,'Proposed internal management reporting cadence','Unseen portfolio concentration','Sector concentration (% of defined EAD); HHI','Monthly reconciled portfolio pack with definitions and denominator checks','1LoD portfolio owner','Portfolio Committee; CRO challenge','Pack; data-quality exceptions; minutes'],
    ['G15','practice','Remediation',null,'Proposed evidence-based closure of findings','Recurring unresolved control failures','Overdue actions (count); independently retested closures (%)','Named action owner, due date, evidence, independent retest before closure','1LoD issue owner; 2LoD challenger','Risk Committee; overdue critical items to management body','Issue log; change proof; retest; closure decision'],
    ['G16','practice','Framework',null,'Proposed regulatory change implementation','Missed effective dates or wrong entity scope','Open applicability assessments (count)','Entity-level applicability, legal interpretation, implementation gap and control mapping','Compliance / legal; 1LoD implementation owner','Change Committee → Risk Committee','Legal inventory; impact assessment; approved implementation plan']
  ];
  const countries = {
    DNK:['Denmark','EU CRR3 generally applies from 01 Jan 2025. Commission records full CRD VI transposition measures communicated, but a non-communication/incompleteness proceeding is listed (19 Nov 2026). Domestic reference: consolidated Financial Business Act No. 432 (2026); confirm specific amendments, provision dates and competent authority.',['crr3','crd6','trans','dkAct']],
    FIN:['Finland','EU CRR3 generally applies from 01 Jan 2025. Commission records partial CRD VI measures communicated (19 Nov 2026). ECB guidance may be relevant under SSM depending on entity and competence; check local provisions in the Credit Institutions Act 610/2014 (as amended) and supervisory scope.',['crr3','crd6','trans','ecb','fiAct']],
    NOR:['Norway','CRR3 introduced 01 Apr 2025; Q1 2025 reporting remained CRR2, Q2 onward CRR3. Act No. 40 adopted 19 Jun 2026, specified provisions commenced 01 Jul 2026. The remainder requires provision-level commencement and EEA verification; do not assume EU dates.',['noCrr','noAct','noComm']],
    SWE:['Sweden','EU CRR3 generally applies from 01 Jan 2025. Commission records full CRD VI transposition measures communicated, but a non-communication/incompleteness proceeding is listed (19 Nov 2026). Parliamentary decision on the bank package records legislative change dates of 01 Jul 2026 and 11 Jan 2027. Confirm provision-specific application.',['crr3','crd6','trans','seAct']]
  };
  const roles=['Management body','1LoD business / control owner','Finance','2LoD risk / compliance','Independent validation','3LoD audit'];
  const raci=[
    ['Risk appetite approval','A','R','C','C','I','I'],
    ['Origination and policy exceptions','I','A/R','C','C','I','I'],
    ['Impairment methodology approval','A','C','R','C','C','I'],
    ['Model development/change proposal','I','A/R','C','C','C','I'],
    ['Independent model validation','I','C','C','A','R','I'],
    ['Risk limit breach remediation','I','A/R','C','C','I','I'],
    ['Independent challenge and escalation','I','C','C','A/R','C','I'],
    ['Audit plan and independent assurance','A','I','I','I','I','R']
  ];
  const metrics=[
    ['Risk outcome','NPL / gross loans (%)','Defined reporting perimeter and date; distinguish from default flows'],
    ['Risk driver','New defaults / performing opening cohort (%)','Same cohort, exit and default rules'],
    ['Loss','Realised credit loss / average defined exposures (%)','Currency, period, recoveries and write-offs'],
    ['Capital','CET1 / applicable RWA (%)','Regulatory scope and applicable floor'],
    ['Exposure concentration','Sector EAD / total defined EAD (%)','Same exposure basis and non-overlapping sectors'],
    ['Control quality','Overdue findings / open findings (%)','Issue severity, due date and independent closure'],
    ['Appetite','Observed / upper limit × 100 (%)','Positive upper limit; lower limits require separate direction'],
  ];
  const state={kind:'all',stage:'all',scenario:'limit',verified:'no',severity:'material',action:'open',challenge:'pending'};
  const sourceLink = k => k ? '<a href="'+sources[k][1]+'">'+sources[k][0]+'</a>' : 'Internal proposal only';
  const table=(title,headers,entries)=>'<div class="scroll"><table><caption>'+title+'</caption><thead><tr>'+headers.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+entries.map(r=>'<tr><th scope="row">'+r[0]+'</th>'+r.slice(1).map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const options=(items,current)=>items.map(([k,label])=>'<option value="'+k+'"'+(k===current?' selected':'')+'>'+label+'</option>').join('');
  function workflow(s) {
    const committee={limit:'Portfolio / Risk Committee',model:'Model Risk Committee',impairment:'Impairment Committee',regulatory:'Regulatory Change / Risk Committee'}[s.scenario];
    if(s.verified==='no' && s.severity==='critical') return ['Precautionary critical escalation','CRO and 1LoD → '+committee,'Escalate suspected critical issue while reconciling evidence; preserve containment options','No closure while evidence is unresolved'];
    if(s.verified==='no') return ['Verify evidence','1LoD issue owner and 2LoD challenger','Reconcile data/evidence; log uncertainty and preserve escalation','No closure or unverified acceptance'];
    if(s.severity==='critical') return ['Escalate immediately','CRO and management body via '+committee,'Contain exposure or control failure; assign urgent remediation and consider reporting duties','Closure requires independent retest and authorised decision'];
    if(s.challenge!=='accepted') return ['Independent challenge unresolved','2LoD → '+committee,'Record dissent; escalate if unresolved; do not self-approve','No closure'];
    if(s.action!=='retested') return ['Remediation required','1LoD action owner → '+committee,'Assign dated actions, evidence and independent retest','No closure while action is open or unverified'];
    return ['Eligible for closure review',committee,'Review evidence, independent retest and residual risk; record decision','Not automatic closure; authorised approval required'];
  }
  window.renderGovernanceLab=(parent,markets)=>{
    const el=document.createElement('div'); el.className='governance-lab'; parent.append(el);
    el.innerHTML='<h3>Regulatory traceability &amp; independent challenge</h3><p>Reference review: 11 December 2026. Illustrative group architecture, not a statement of compliance or legal advice. The country selectors change jurisdiction notes, not legal conclusions; historical annual filters do not change this dated regulatory snapshot.</p>'+
      '<h4>Applicability and transition register</h4><p>CRR III generally applies in the EU from 1 January 2025, subject to Art. 2 exceptions and specific transitional rules (including output floor under Art. 465: optional transitional factors of 50%, 55%, 60%, 65% and 70% for 2025–2029 respectively; further derogations may apply). CRD VI requires national transposition: general application from 11 January 2026, with specified exceptions in Art. 2 including 11 January 2027 and 11 July 2026. EBA guidance is not legislation; confirm competent-authority compliance and application. The 2021 internal governance version applies from 5 December 2021; November 2026 revision is final but not yet applicable. Loan origination guidelines apply from 30 June 2021, with legacy monitoring data collection transition to 30 June 2024; ECL guidelines apply from 1 January 2018. IFRS 9 applies for annual periods from 1 January 2018 where adopted; verify endorsement and scope. ECB guide v4.1 is supervisory interpretation, not a separate binding law.</p>'+
      '<p>'+['crr3','crd6','ig','igNew','lom','ecl','ifrs','ecb'].map(sourceLink).join(' · ')+'</p>'+
      table('Selected jurisdiction checks',['Market','Status / limits','Evidence'],markets.map(k=>[countries[k][0],countries[k][1],countries[k][2].map(sourceLink).join(' · ')]))+
      '<p>National provision-level mapping, entity-specific permissions, competent-authority decisions, local buffers and individual transitional provisions remain open. The EU reference is not directly transplanted to Norway.</p>'+
      '<h4>Illustrative group credit risk framework</h4><p>Hierarchy: management-body-approved risk strategy and appetite → group credit policy → local entity standards and delegated authorities → product rules and lifecycle controls → monitored exceptions and remediation. First line owns exposures, decisions, data and controls; second line sets or challenges the framework independently, monitors aggregate risk and escalates unresolved issues; third line provides independent assurance. Local legal constraints override a generic internal example.</p><p><strong>Illustrative risk appetite statement:</strong> take credit risk only within agreed capacity, concentration, affordability and loss tolerance, with evidence-based underwriting and monitoring; material deterioration or a limit breach triggers documented challenge and corrective action. Proposed numeric thresholds belong in a separately calibrated and approved appetite schedule, not this legal reference.</p><p><strong>Management reporting example:</strong> report as-of date, entity and portfolio scope, numerator and denominator, current and prior levels, warning/limit, direction and headroom, data-quality exceptions, owner and due date, independent dissent, committee decision and evidence reference. Escalate a potentially critical issue even when validation is pending.</p>'+
      '<h4>Requirement → risk → metric → control → owner → escalation → evidence</h4><p>Only the reference and requirement columns describe external materials. All controls, metrics, roles, committees and evidence designs in this matrix are proposed examples.</p><form><label>Reference type<select id="gov-kind">'+options([['all','All'],...Object.entries(labels)],state.kind)+'</select></label><label>Credit lifecycle / theme<select id="gov-stage">'+options([['all','All'],...[...new Set(rows.map(r=>r[2]))].map(x=>[x,x])],state.stage)+'</select></label></form><p id="gov-count" role="status"></p><div id="gov-matrix"></div>'+
      '<h4>Illustrative risk metrics taxonomy</h4>'+table('Metric definitions',['Category','Metric & unit','Denominator / scope'],metrics)+
      '<h4>Illustrative RACI</h4><p>A = accountable; R = responsible; C = consulted; I = informed. Internal audit retains independent assurance and does not operate controls; validation must be independent of model development. Actual delegation and audit committee roles depend on institution governance.</p>'+
      table('One accountable role per activity',['Activity',...roles],raci)+
      '<h4>Committee decision workflow</h4><p>Hypothetical triage: evidence → containment / challenge → remediation → independent retest → authorised closure review. Materiality assessments and external reporting duties are institution-specific.</p><form>'+
      '<label>Issue<select id="gov-scenario">'+options([['limit','Risk appetite breach'],['model','Model validation finding'],['impairment','ECL finding'],['regulatory','Regulatory implementation gap']],state.scenario)+'</select></label>'+
      '<label>Evidence verified?<select id="gov-verified">'+options([['no','No / unresolved'],['yes','Yes']],state.verified)+'</select></label>'+
      '<label>Severity<select id="gov-severity">'+options([['material','Material'],['critical','Critical']],state.severity)+'</select></label>'+
      '<label>Independent challenge<select id="gov-challenge">'+options([['pending','Pending / dissent'],['accepted','Resolved with evidence']],state.challenge)+'</select></label>'+
      '<label>Remediation<select id="gov-action">'+options([['open','Open'],['submitted','Submitted, not independently retested'],['retested','Independent retest evidenced']],state.action)+'</select></label>'+
      '<button type="button" id="gov-reset">Reset governance controls</button></form><div id="gov-decision" role="status"></div>'+
      '<h4>Decision intelligence</h4><p><strong>Observe:</strong> published rules and guidance define different kinds of obligations; reporting completeness is not control effectiveness. <strong>Interpretation:</strong> traceability supports ownership and independent challenge; incomplete evidence cannot support closure. <strong>Alternative:</strong> apparent breaches may reflect scope, data quality or threshold definitions. <strong>What changes the interpretation:</strong> verified entity-level legal mapping, reconciled reports and independent testing. <strong>Action:</strong> confirm applicability and escalate material residual risk to the appropriate authorised body.</p>';
    function refresh(){
      const selected=rows.filter(r=>(state.kind==='all'||state.kind===r[1])&&(state.stage==='all'||state.stage===r[2]));
      el.querySelector('#gov-count').textContent=selected.length+' of '+rows.length+' mapped requirements / practices. No control-compliance status inferred.';
      el.querySelector('#gov-matrix').innerHTML=table('Regulatory and internal design traceability',['ID','Type','Theme','Source','Requirement / proposal','Risk','Metric','Control','Owner','Escalation','Evidence'],selected.map(r=>[r[0],labels[r[1]],r[2],sourceLink(r[3]),...r.slice(4)]));
      el.querySelector('#gov-decision').innerHTML=table('Illustrative decision output',['Disposition','Route','Required action','Closure gate'],[workflow(state)]);
    }
    for(const key of Object.keys(state)) el.querySelector('#gov-'+key).onchange=e=>{state[key]=e.target.value;refresh();};
    el.querySelector('#gov-reset').onclick=()=>{Object.assign(state,{kind:'all',stage:'all',scenario:'limit',verified:'no',severity:'material',action:'open',challenge:'pending'});for(const key of Object.keys(state))el.querySelector('#gov-'+key).value=state[key];refresh();};
    refresh();
  };
})();
