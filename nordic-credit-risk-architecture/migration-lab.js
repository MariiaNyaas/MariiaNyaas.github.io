// Synthetic, closed obligor cohorts; no empirical bank transition observations.
const migrationSpecs = {
  rating: {
    states: ['Grade A (best)', 'Grade B', 'Grade C', 'Grade D', 'Default'],
    baseline: [[90,8,1,0,1],[5,84,8,2,1],[1,8,77,10,4],[0,2,10,73,15],[0,0,0,0,100]],
    adverse: [[80,13,4,1,2],[3,71,16,6,4],[0,4,63,22,11],[0,1,5,64,30],[0,0,0,0,100]],
    cohorts: [[600,300,80,20,0],[300,400,230,70,0]],
    labels: ['Vintage A · stronger starting mix','Vintage B · weaker starting mix'],
    note: 'Two hypothetical origination vintages of 1,000 performing obligors with distinct starting rating mixes. Compare at the same quarters since origination. Grades are ordinal and have no calibrated bank PD mapping.'
  },
  arrears: {
    states: ['Current (0 DPD)', '1–29 DPD', '30–59 DPD', '60–89 DPD', 'Default'],
    baseline: [[94,4,1,0,1],[45,40,10,3,2],[15,20,45,15,5],[8,7,15,45,25],[0,0,0,0,100]],
    adverse: [[88,8,2,0,2],[30,40,19,6,5],[8,12,40,25,15],[4,4,10,37,45],[0,0,0,0,100]],
    cohorts: [[1000,0,0,0,0],[850,80,45,25,0]],
    labels: ['Vintage A · origination snapshot','Vintage B · seasoned snapshot'],
    note: 'Two hypothetical 1,000-obligor snapshots: a new vintage and a seasoned vintage. Quarters measure time from the snapshot, not equal loan ages. Default is a separate absorbing model state, not a legal or regulatory definition of default.'
  }
};
const migrationState = {kind:'rating', shock:50, quarters:8};
function migrationMatrix(spec, shock) {
  return spec.baseline.map((row,i)=>row.map((v,j)=>
    ((100-shock)*v+shock*spec.adverse[i][j])/10000));
}
function migrationEvolution(initial, matrix, quarters) {
  let current=initial.slice();
  const out=[{stocks:current,upgrade:null,downgrade:null,defaultFlow:null,cure:null,roll:null}];
  for(let q=1;q<=quarters;q++){
    const flows=matrix.map((row,i)=>row.map(p=>p*current[i]));
    const next=matrix[0].map((_,j)=>flows.reduce((s,row)=>s+row[j],0));
    let upgrade=0,downgrade=0,defaultFlow=0,cure=0,roll=0;
    for(let i=0;i<4;i++){
      for(let j=0;j<4;j++){
        if(j<i) upgrade+=flows[i][j];
        if(j>i) downgrade+=flows[i][j];
      }
      defaultFlow+=flows[i][4];
      if(i>0){cure+=flows[i][0]; roll+=flows[i].slice(i+1).reduce((s,v)=>s+v,0);}
    }
    const performing=current.slice(0,4).reduce((s,v)=>s+v,0);
    const delinquent=current.slice(1,4).reduce((s,v)=>s+v,0);
    out.push({stocks:next,
      upgrade:performing>0?100*upgrade/performing:null,
      downgrade:performing>0?100*downgrade/performing:null,
      defaultFlow:performing>0?100*defaultFlow/performing:null,
      cure:delinquent>0?100*cure/delinquent:null,
      roll:delinquent>0?100*roll/delinquent:null});
    current=next;
  }
  return out;
}
function migrationFmt(x){return x===null?'—':x.toFixed(4);}
function migrationTable(matrix,spec) {
  return '<div class="scroll"><table class="migration-matrix"><caption>One-quarter transition probabilities (%) · rows from, columns to</caption><thead><tr><th scope="col">From / to</th>'+
    spec.states.map(x=>'<th scope="col">'+x+'</th>').join('')+
    '<th scope="col">Row total (%)</th><th scope="col">Distance vs baseline (pp)</th></tr></thead><tbody>'+
    matrix.map((row,i)=>'<tr><th scope="row">'+spec.states[i]+'</th>'+
      row.map(p=>'<td style="background-color:rgba(225,197,145,'+(p*.38).toFixed(3)+')">'+migrationFmt(100*p)+'</td>').join('')+
      '<td>'+migrationFmt(100*row.reduce((s,v)=>s+v,0))+'</td><td>'+
      migrationFmt(50*row.reduce((s,v,j)=>s+Math.abs(v-spec.baseline[i][j]/100),0))+'</td></tr>').join('')+'</tbody></table></div>';
}
function migrationPortfolio(spec,matrix,base,quarters,i,kind) {
  const evolution=migrationEvolution(spec.cohorts[i],matrix,quarters);
  const reference=migrationEvolution(spec.cohorts[i],base,quarters);
  const arrears=kind==='arrears';
  return '<h4>'+spec.labels[i]+'</h4><div class="scroll"><table class="migration-vintage" data-vintage="'+i+'"><caption>Expected fractional obligor counts in a closed cohort; rates in %</caption><thead><tr><th scope="col">Quarter</th>'+
    spec.states.map(x=>'<th scope="col">'+x+'</th>').join('')+
    '<th scope="col">Total</th><th scope="col">Cumulative default (%)</th><th scope="col">Baseline default (%)</th>'+
    (arrears?'<th scope="col">Arrears cure (%)</th><th scope="col">Arrears roll forward (%)</th>':'<th scope="col">Upgrade (%)</th><th scope="col">Downgrade to performing grade (%)</th>')+
    '<th scope="col">New default migration (%)</th></tr></thead><tbody>'+
    evolution.map((r,q)=>'<tr><th scope="row">'+q+'</th>'+r.stocks.map(v=>'<td>'+migrationFmt(v)+'</td>').join('')+
      '<td>'+migrationFmt(r.stocks.reduce((s,v)=>s+v,0))+'</td><td>'+migrationFmt(r.stocks[4]/10)+'</td><td>'+migrationFmt(reference[q].stocks[4]/10)+'</td>'+
      (arrears?'<td>'+migrationFmt(r.cure)+'</td><td>'+migrationFmt(r.roll)+'</td>':'<td>'+migrationFmt(r.upgrade)+'</td><td>'+migrationFmt(r.downgrade)+'</td>')+
      '<td>'+migrationFmt(r.defaultFlow)+'</td></tr>').join('')+'</tbody></table></div>';
}
function renderMigrationLab(parent) {
  const host=document.createElement('div');host.className='migration-lab';parent.append(host);
  host.innerHTML='<h3>Synthetic transition and vintage laboratory</h3><p>Methodological demonstration only: matrices and starting stocks are hypothetical. The annual NPL stock data above do not identify borrower transitions. No actual Nordic migration, cure or vintage rates are estimated.</p>'+
    '<form><label>Transition state space<select id="migration-kind"><option value="rating">Rating grades</option><option value="arrears">Delinquency states</option></select></label>'+
    '<label>Adverse scenario weight (%)<select id="migration-shock">'+[0,25,50,75,100].map(s=>'<option>'+s+'</option>').join('')+'</select></label>'+
    '<label>Projection horizon (quarters)<select id="migration-quarters">'+[1,2,4,8,12].map(q=>'<option>'+q+'</option>').join('')+'</select></label></form>'+
    '<div id="migration-results"></div>';
  const kind=host.querySelector('#migration-kind'),shock=host.querySelector('#migration-shock'),quarters=host.querySelector('#migration-quarters');
  kind.value=migrationState.kind;shock.value=migrationState.shock;quarters.value=migrationState.quarters;
  function update(){
    Object.assign(migrationState,{kind:kind.value,shock:Number(shock.value),quarters:Number(quarters.value)});
    const spec=migrationSpecs[migrationState.kind],matrix=migrationMatrix(spec,migrationState.shock),base=migrationMatrix(spec,0);
    host.querySelector('#migration-results').innerHTML='<p>'+spec.note+'</p><p>Scenario = (1 − weight) × baseline + weight × adverse matrix. The matrix is constant over the projection, with no originations, exits, repayments or default cures; default remains absorbing. Expected stocks evolve by row-vector multiplication. Distance is total variation (half the sum of absolute differences in row probabilities), in percentage points; it measures scenario sensitivity, not empirical temporal stability.</p>'+
      migrationTable(matrix,spec)+'<p>Upgrade/downgrade exclude default and divide by the starting performing stock; new default migration uses the same denominator. In delinquency mode, cure is movement from any arrears state to current; roll forward is movement from arrears to a worse state including default. Both divide by starting arrears stock. A zero denominator is shown as —. Cumulative default = default stock / initial cohort size. Fractional counts are model expectations, not actual people.</p>'+
      spec.cohorts.map((_,i)=>migrationPortfolio(spec,matrix,base,migrationState.quarters,i,migrationState.kind)).join('')+
      '<details><summary>Matrix assumptions: baseline and fully adverse</summary>'+migrationTable(base,spec).replace('One-quarter transition probabilities','Baseline one-quarter transition probabilities')+
      migrationTable(migrationMatrix(spec,100),spec).replace('One-quarter transition probabilities','Adverse one-quarter transition probabilities')+'</details>';
  }
  host.querySelector('form').addEventListener('change',update);
  host.querySelector('form').addEventListener('submit',e=>e.preventDefault());update();
}
