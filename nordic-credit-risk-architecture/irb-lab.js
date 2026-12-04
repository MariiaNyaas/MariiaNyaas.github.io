// Synthetic cohorts demonstrate validation formulas; no data are taken from real borrowers.
const irbURL = new URL('irb-synthetic.json', document.currentScript.src);
let irbRequest;
let irbModel = 'ttc';
let irbCohort = 'monitoring';

function irbDiagnostics(rows, model) {
  const n = rows.reduce((sum, row) => sum + row.obligors, 0);
  const defaults = rows.reduce((sum, row) => sum + row.defaults, 0);
  const expected = rows.reduce((sum, row) => sum + row.obligors * row.pd[model], 0);
  const brier = rows.reduce((sum, row) => {
    const p = row.pd[model];
    return sum + row.defaults * (1-p)**2 + (row.obligors-row.defaults)*p**2;
  }, 0) / n;
  const ead = rows.reduce((sum, row) => sum + row.ead, 0);
  const el = rows.reduce((sum, row) => sum + row.ead * row.lgd * row.pd[model], 0);
  const weightedLGD = rows.reduce((sum, row) => sum + row.ead * row.lgd, 0) / ead;
  const scoreGroups = new Map();
  for (const row of rows) {
    const point = scoreGroups.get(row.pd[model]) ?? [0, 0];
    point[0] += row.defaults;
    point[1] += row.obligors - row.defaults;
    scoreGroups.set(row.pd[model], point);
  }
  const roc = [[0, 0]];
  let positives = 0, negatives = 0, auc = 0, ks = 0;
  for (const [, [d, good]] of [...scoreGroups].sort((a,b) => b[0]-a[0])) {
    positives += d;
    negatives += good;
    const point = [negatives/(n-defaults), positives/defaults];
    const previous = roc.at(-1);
    auc += (point[0]-previous[0])*(point[1]+previous[1])/2;
    ks = Math.max(ks, Math.abs(point[1]-point[0]));
    roc.push(point);
  }
  return {n, defaults, expected, brier, ead, el, weightedLGD, auc, gini:2*auc-1,
    ks, oe:defaults/expected, roc};
}

function irbStability(reference, monitoring, field) {
  const labels = [...new Set([...reference,...monitoring].map(row => row[field]))];
  return labels.map(label => {
    const share = sample => (sample.filter(row => row[field] === label)
      .reduce((sum,row) => sum + row.obligors,0)+0.5) /
      (sample.reduce((sum,row) => sum + row.obligors,0)+0.5*labels.length);
    const base=share(reference), current=share(monitoring);
    return {label, base, current, contribution:(current-base)*Math.log(current/base)};
  });
}

function irbWilson(defaults, n) {
  const p=defaults/n, z=1.959963984540054, denominator=1+z*z/n;
  const center=(p+z*z/(2*n))/denominator;
  const half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/denominator;
  return [Math.max(0,center-half),Math.min(1,center+half)];
}

function renderIRBLab(container) {
  const panel=document.createElement('div');
  panel.className='irb-lab';
  panel.innerHTML=`<h3>Synthetic IRB validation laboratory</h3>
    <p><strong>Illustrative synthetic data only.</strong> Two disjoint simulated one-year cohorts of 6,000 borrowers each; model specifications and risk-grade boundaries are fixed before simulation. The market and year filters above apply only to published macro-financial observations. Results demonstrate model diagnostics and cannot establish empirical performance or regulatory compliance of any bank.</p>
    <p><a href="irb-synthetic.json" download>Download synthetic dataset</a> · <a href="source-qa/build_irb_lab.py">Reproduce cohort generation</a></p>
    <p id="irb-status" role="status">Loading synthetic cohorts…</p>
    <div id="irb-controls" hidden>
      <form aria-label="Synthetic validation filters">
        <label>Cohort<select id="irb-cohort"><option value="reference">Reference</option><option value="monitoring">Monitoring (adverse environment)</option></select></label>
        <label>Model<select id="irb-model"><option value="ttc">TTC grade PD</option><option value="pit">PIT macro-adjusted PD</option><option value="challenger">Illustrative challenger (PIT + DTI)</option></select></label>
      </form>
      <p>Eight preassigned grades use increasing TTC PDs. PIT multiplies default odds by the cohort macro factor; the challenger also uses a debt-to-income category. Monitoring has a shifted grade/DTI distribution and a 1.5× macro odds shock. The outcome generator uses the same assumed factors, so challenger performance is deliberately illustrative. No fitting or optimisation uses the observed defaults.</p>
      <div class="scroll"><table id="irb-metrics"><thead><tr><th scope="col">Metric</th><th scope="col">Selected model</th><th scope="col">Reference cohort</th><th scope="col">Other model on selected cohort</th></tr></thead><tbody></tbody></table></div>
      <p id="irb-interpretation"></p>
      <h4>ROC curve (discrimination)</h4><div id="irb-roc"></div>
      <h4>Calibration by grade · obligor-weighted</h4>
      <div id="irb-calibration-chart"></div>
      <div class="scroll"><table id="irb-calibration"><thead><tr><th scope="col">Grade</th><th scope="col">Obligors</th><th scope="col">Defaults</th><th scope="col">Mean PD (%)</th><th scope="col">Observed (%)</th><th scope="col">95% Wilson interval (%)</th><th scope="col">O/E</th></tr></thead><tbody></tbody></table></div>
      <h4>Stability · monitoring versus reference</h4>
      <p id="irb-stability"></p>
      <div class="scroll"><table id="irb-drift"><thead><tr><th scope="col">Dimension</th><th scope="col">Bucket</th><th scope="col">Reference share (%)</th><th scope="col">Monitoring share (%)</th><th scope="col">Contribution</th></tr></thead><tbody></tbody></table></div>
      <p>AUC uses the trapezoid area under the grouped ROC (half credit for ties); Gini = 2 AUC − 1; KS is the maximum absolute cumulative default–nondefault separation. Brier is mean squared PD error. O/E is observed defaults divided by summed obligor PDs. Wilson intervals assume independent Bernoulli outcomes. PSI/CSI use the sum of (monitoring share − reference share) × log(monitoring/reference), with 0.5 added to each bucket count before normalisation. Compare drift to portfolio-specific tolerances. EAD and LGD are illustrative fixed assumptions; expected loss = Σ PD × LGD × EAD (one-year arithmetic, without accounting staging or regulatory capital treatment).</p>
    </div>`;
  container.append(panel);
  irbRequest ??= fetch(irbURL).then(response=>{
    if(!response.ok) throw new Error('Synthetic cohort unavailable');
    return response.json();
  }).catch(error=>{irbRequest=null;throw error;});
  irbRequest.then(data=>{
    if(!panel.isConnected) return;
    const cohort=panel.querySelector('#irb-cohort'), model=panel.querySelector('#irb-model');
    cohort.value=irbCohort; model.value=irbModel;
    const reference=data.rows.filter(row=>row.cohort==='reference');
    const monitoring=data.rows.filter(row=>row.cohort==='monitoring');
    const formats={count:v=>v.toFixed(0), ratio:v=>v.toFixed(4),
      percent:v=>(v*100).toFixed(4), money:v=>(v/1e6).toFixed(4)};
    const append=(target,items,key)=>{
      const tr=document.createElement('tr');
      if(key) tr.dataset.metric=key;
      for(const [i,item] of items.entries()){
        const cell=document.createElement(i===0?'th':'td');
        if(i===0)cell.scope='row';
        cell.textContent=item;tr.append(cell);
      }
      target.append(tr);
    };
    function draw(){
      irbCohort=cohort.value;irbModel=model.value;
      const sample=cohort.value==='reference'?reference:monitoring;
      const other=model.value==='challenger'?'ttc':'challenger';
      const selected=irbDiagnostics(sample,model.value);
      const base=irbDiagnostics(reference,model.value);
      const alternative=irbDiagnostics(sample,other);
      panel.querySelector('#irb-metrics th:last-child').textContent =
        other==='ttc'?'TTC on selected cohort':'Challenger on selected cohort';
      const metrics=[
        ['Obligors','n','count'],['Observed defaults','defaults','count'],
        ['Expected defaults','expected','ratio'],['ROC AUC','auc','ratio'],
        ['Gini','gini','ratio'],['KS','ks','ratio'],['Brier score','brier','ratio'],
        ['Observed/expected','oe','ratio'],['Average LGD (%)','weightedLGD','percent'],
        ['EAD (illustrative currency, m)','ead','money'],['Expected loss (illustrative currency, m)','el','money']];
      const metricsBody=panel.querySelector('#irb-metrics tbody');
      metricsBody.replaceChildren();
      for(const [label,key,f] of metrics) append(metricsBody,[label,...[selected,base,alternative].map(m=>formats[f](m[key]))],key);
      panel.querySelector('#irb-interpretation').textContent =
        `Selected cohort observed/expected = ${selected.oe.toFixed(2)}. ${selected.oe>1?'Observed defaults exceed expected defaults.':'Observed defaults are at or below expected defaults.'} AUC measures rank ordering; a calibration shift can change O/E with unchanged score ranking.`;
      const axisX=v=>50+240*v, axisY=v=>275-240*v;
      const line=values=>values.map(([x,y])=>`${axisX(x)},${axisY(y)}`).join(' ');
      const axes=`<path d="M50 35 V275 H290" stroke="#acb8c6" fill="none"/><text x="170" y="305" text-anchor="middle">False-positive rate</text><text x="14" y="155" text-anchor="middle" transform="rotate(-90 14 155)">True-positive rate</text><text x="50" y="292">0</text><text x="286" y="292">1</text><text x="32" y="40">1</text>`;
      panel.querySelector('#irb-roc').innerHTML=`<svg role="img" aria-label="Synthetic ROC curves for selected and alternative models" viewBox="0 0 340 320" fill="currentColor" font-size="11">${axes}<path d="M50 275 L290 35" stroke="#536175" stroke-dasharray="5 4"/><polyline class="irb-selected-roc" points="${line(selected.roc)}" fill="none" stroke="#e1c591" stroke-width="2"/><polyline points="${line(alternative.roc)}" fill="none" stroke="#82d4dd" stroke-width="2"/></svg><p><span style="color:#e1c591">● Selected model</span> · <span style="color:#82d4dd">● ${other==='ttc'?'TTC':'Challenger'}</span></p>`;
      const calibration=panel.querySelector('#irb-calibration tbody');
      calibration.replaceChildren();
      const grades=Array.from({length:8},(_,index)=>{
        const grade=index+1;
        const group=sample.filter(row=>row.grade===grade);
        const result=irbDiagnostics(group,model.value);
        const pd=result.expected/result.n, observed=result.defaults/result.n;
        const [lower,upper]=irbWilson(result.defaults,result.n);
        append(calibration,[grade,result.n,result.defaults,formats.percent(pd),formats.percent(observed),
          `${formats.percent(lower)}–${formats.percent(upper)}`,formats.ratio(result.oe)],String(grade));
        return {grade,pd,observed,lower,upper};
      });
      const maximum=Math.max(...grades.map(g=>Math.max(g.pd,g.upper)));
      const px=v=>50+240*v/maximum, py=v=>275-240*v/maximum;
      panel.querySelector('#irb-calibration-chart').innerHTML=`<svg role="img" aria-label="Synthetic calibration by grade with Wilson intervals" viewBox="0 0 340 320" fill="currentColor" font-size="11"><path d="M50 35 V275 H290" stroke="#acb8c6" fill="none"/><path d="M50 275 L290 35" stroke="#536175" stroke-dasharray="5 4"/><text x="170" y="305" text-anchor="middle">Predicted PD</text><text x="14" y="155" text-anchor="middle" transform="rotate(-90 14 155)">Observed rate</text><text x="50" y="292">0%</text><text x="287" y="292" text-anchor="end">${formats.percent(maximum)}%</text><text x="46" y="35" text-anchor="end">${formats.percent(maximum)}%</text>${grades.map(g=>`<path d="M${px(g.pd)} ${py(g.lower)} V${py(g.upper)}" stroke="#82d4dd"/><circle cx="${px(g.pd)}" cy="${py(g.observed)}" r="4" fill="#e1c591"><title>Grade ${g.grade}: predicted ${formats.percent(g.pd)}%, observed ${formats.percent(g.observed)}%</title></circle>`).join('')}</svg>`;
      const drift=panel.querySelector('#irb-drift tbody');
      drift.replaceChildren();
      const psi=irbStability(reference,monitoring,'grade'), csi=irbStability(reference,monitoring,'dti');
      const total=items=>items.reduce((sum,item)=>sum+item.contribution,0);
      panel.querySelector('#irb-stability').textContent=`Rating PSI ${formats.ratio(total(psi))} · DTI CSI ${formats.ratio(total(csi))}`;
      for(const [label,items] of [['Grade',psi],['DTI',csi]]) for(const item of items)
        append(drift,[label,item.label,formats.percent(item.base),formats.percent(item.current),formats.ratio(item.contribution)]);
    }
    cohort.onchange=draw;model.onchange=draw;
    panel.querySelector('form').onsubmit=e=>e.preventDefault();
    panel.querySelector('#irb-status').textContent='';
    panel.querySelector('#irb-controls').hidden=false;draw();
  }).catch(()=>{if(panel.isConnected)panel.querySelector('#irb-status').textContent='Synthetic dataset unavailable.';});
}
