// Methodological example using only hypothetical profiles and rules.
const uwFields = [
  ['gross', 'Gross annual income', 60000, 1, 1e8, 1],
  ['net', 'Net monthly income', 3500, 1, 1e8, 1],
  ['expenses', 'Monthly essential expenses, excluding debt service', 1700, 0, 1e8, 1],
  ['existing', 'Existing total debt', 30000, 0, 1e9, 1],
  ['existingPayment', 'Existing monthly debt payments', 350, 0, 1e8, 1],
  ['loan', 'Requested loan', 160000, 1, 1e9, 1],
  ['collateral', 'Collateral market value (mortgage)', 200000, 1, 1e9, 1],
  ['secured', 'Existing debt secured on this collateral', 0, 0, 1e9, 1],
  ['years', 'Term (years)', 25, 1, 40, 1],
  ['rate', 'Annual nominal interest rate (%)', 5, 0, 30, 0.1],
];
const uwRules = [
  ['maxDTI', 'Maximum DTI (× gross annual income)', 4.5, 0, 20, 0.1],
  ['maxLTV', 'Maximum LTV (%)', 85, 0, 100, 1],
  ['maxDSTI', 'Maximum stressed DSTI (% net income)', 40, 0, 100, 1],
  ['minBuffer', 'Minimum stressed monthly buffer', 250, 0, 1e8, 1],
  ['rateShock', 'Interest rate shock (pp)', 3, 0, 20, 0.1],
  ['incomeShock', 'Income reduction (%)', 10, 0, 80, 1],
];
const uwState = Object.fromEntries([...uwFields, ...uwRules].map(([key,,value]) => [key,value]));
uwState.product = 'mortgage';

function uwPayment(loan, years, annualRate) {
  const months = years * 12;
  const rate = annualRate / 1200;
  return rate === 0 ? loan / months : loan * rate / -Math.expm1(-months * Math.log1p(rate));
}

function uwMetrics(profile, policy, product, stressed) {
  const incomeFactor = stressed ? 1 - policy.incomeShock / 100 : 1;
  const rate = profile.rate + (stressed ? policy.rateShock : 0);
  const instalment = uwPayment(profile.loan, profile.years, rate);
  const payment = instalment + profile.existingPayment;
  const net = profile.net * incomeFactor;
  const gross = profile.gross * incomeFactor;
  const dti = (profile.existing + profile.loan) / gross;
  const ltv = product === 'mortgage' ? 100 * (profile.secured + profile.loan) / profile.collateral : null;
  return {dti, ltv, dsti: 100 * payment / net, instalment, payment,
    buffer: net - profile.expenses - payment};
}

function uwEvaluate(profile, policy, product) {
  const base = uwMetrics(profile, policy, product, false);
  const stressed = uwMetrics(profile, policy, product, true);
  const epsilon = 1e-9;
  const checks = {
    dti: base.dti - policy.maxDTI <= epsilon,
    ltv: base.ltv === null || base.ltv - policy.maxLTV <= epsilon,
    dsti: stressed.dsti - policy.maxDSTI <= epsilon,
    buffer: policy.minBuffer - stressed.buffer <= epsilon,
  };
  return {base, stressed, checks, passes: Object.values(checks).every(Boolean)};
}

// Enumerated equal-weight stress profiles; no population weights or observed applicants.
function uwProfiles(product) {
  const profiles = [];
  const mortgage = product === 'mortgage';
  const loanRatios = mortgage ? [1.5, 2.5, 3.5] : [.20, .45, .70];
  const collateralRatios = mortgage ? [.65, .80, .95] : [null];
  for (const gross of [40000,60000,80000,100000]) {
    for (const debtRatio of [.2,1,2]) {
      for (const expenseShare of [.35,.50,.65]) {
        for (const loanRatio of loanRatios) {
          for (const ltv of collateralRatios) {
            const net = gross * .7 / 12;
            const existing = gross * debtRatio;
            const loan = gross * loanRatio;
            profiles.push({gross, net, expenses: net * expenseShare, existing,
              existingPayment: uwPayment(existing,10,8), loan, secured:0,
              collateral: ltv === null ? null : loan / ltv,
              years: mortgage ? 25 : 5, rate: mortgage ? 5 : 10});
          }
        }
      }
    }
  }
  return profiles;
}

function uwPortfolio(product, policy) {
  const profiles = uwProfiles(product);
  const variants = [
    ['Tighter', {...policy, maxDTI:Math.max(0,policy.maxDTI-.5),
      maxLTV:Math.max(0,policy.maxLTV-5), maxDSTI:Math.max(0,policy.maxDSTI-5),
      minBuffer:policy.minBuffer+100}],
    ['Selected',policy],
    ['Looser',{...policy, maxDTI:policy.maxDTI+.5, maxLTV:Math.min(100,policy.maxLTV+5),
      maxDSTI:Math.min(100,policy.maxDSTI+5), minBuffer:Math.max(0,policy.minBuffer-100)}],
  ];
  const further = {...policy, rateShock:policy.rateShock+2, incomeShock:policy.incomeShock+10};
  return variants.map(([name,rule]) => {
    const accepted = profiles.filter(profile => uwEvaluate(profile,rule,product).passes);
    const vulnerable = accepted.filter(profile => uwMetrics(profile,further,product,true).buffer < 0);
    return {name, total:profiles.length, accepted:accepted.length, vulnerable:vulnerable.length,
      approval:100*accepted.length/profiles.length,
      vulnerability:accepted.length ? 100*vulnerable.length/accepted.length : null};
  });
}

function renderUnderwritingLab(container) {
  const lab=document.createElement('div');
  lab.className='uw-lab';
  const fields = entries => entries.map(([key,label,,min,max,step]) =>
    `<label>${label}<input id="uw-${key}" type="number" min="${min}" max="${max}" step="${step}" required></label>`).join('');
  lab.innerHTML=`<h3>Illustrative underwriting laboratory</h3>
    <p><strong>Hypothetical only.</strong> Adjust assumptions and illustrative policy limits, using a single consistent currency. The lab calculates affordability and rule outcomes for a hypothetical profile. It is independent of the observed country/year data above and contains no actual lender or statutory underwriting policy.</p>
    <h4>Borrower profile</h4>
    <form id="uw-profile" aria-label="Hypothetical borrower profile">
      <label>Product<select id="uw-product"><option value="mortgage">Mortgage</option><option value="unsecured">Unsecured instalment loan</option></select></label>
      ${fields(uwFields)}
    </form>
    <h4>Illustrative limits and stresses</h4>
    <form id="uw-rules" aria-label="Hypothetical policy settings">${fields(uwRules)}</form>
    <p id="uw-status" role="status"></p>
    <div id="uw-results">
      <div class="scroll"><table id="uw-metrics"><thead><tr><th scope="col">Metric</th><th scope="col">Base</th><th scope="col">Stressed</th><th scope="col">Limit check</th></tr></thead><tbody></tbody></table></div>
      <p id="uw-decision" role="status"></p>
      <p>DTI = total post-origination debt / gross annual income. LTV includes prior debt on the same collateral; it is available for mortgages. DSTI = debt payments / monthly net income. Buffer = net income − essential expenses − debt payments. Both income measures decline by the selected shock. Mortgage collateral value, existing debt payments and essential expenses are held fixed. The new loan uses a constant-payment amortisation formula at each rate; fees and taxes beyond the net income input are omitted. Policy tests baseline DTI and LTV, stressed DSTI and stressed buffer. Equality passes, allowing a numerical tolerance of 10⁻⁹ in the stated units.</p>
      <h4>Illustrative policy trade-off across synthetic profiles</h4>
      <p id="uw-portfolio-scope"></p>
      <p>Equal-weight grid: annual gross income 40k, 60k, 80k or 100k; net income 70% of gross; existing debt 0.2×, 1× or 2× gross; essential expenses 35%, 50% or 65% of net income; mortgage loan 1.5×, 2.5× or 3.5× gross and LTV 65%, 80% or 95%; unsecured loan 0.2×, 0.45× or 0.7× gross. Prior collateral debt in the grid is zero. Mortgage terms are 25 years at 5%; unsecured terms are 5 years at 10%; existing debt amortises over 10 years at 8%. These rates and all policy limits are invented assumptions. The portfolio exercise varies only the selected policy limits and shocks, independently of the single profile above. Tighter/looser rule sets shift DTI by 0.5×, LTV and DSTI by 5 percentage points and minimum buffer by 100, bounded at zero or 100% where applicable.</p>
      <div class="scroll"><table id="uw-tradeoff"><thead><tr><th scope="col">Policy</th><th scope="col">Passes / profiles</th><th scope="col">Simulated pass rate (%)</th><th scope="col">Negative buffer after further shock / passes</th><th scope="col">Vulnerable share of passes (%)</th></tr></thead><tbody></tbody></table></div>
      <div id="uw-bars"></div>
      <p>Vulnerability is a negative disposable-income buffer among profiles passing the respective original policy after a further +2 pp rate shock and +10 pp income reduction, measured from the original base. It is a cash-flow sensitivity proxy. The equal-weight grid supplies no empirical approval-rate, default probability or causal estimates.</p>
    </div>`;
  container.append(lab);
  const get=key=>lab.querySelector(`#uw-${key}`);
  for (const key of Object.keys(uwState)) get(key).value=uwState[key];
  const fmt=value=>value===null?'—':value.toFixed(2);
  function append(target,values,key){
    const tr=document.createElement('tr');
    if(key)tr.dataset.metric=key;
    for(const [i,value] of values.entries()){
      const cell=document.createElement(i?'td':'th');
      if(!i)cell.scope='row';
      cell.textContent=value;
      tr.append(cell);
    }
    target.append(tr);
  }
  function draw(){
    uwState.product=get('product').value;
    const mortgage=uwState.product==='mortgage';
    for(const key of ['collateral','secured']){
      get(key).disabled=!mortgage;
      get(key).closest('label').hidden=!mortgage;
    }
    const fields=[...uwFields,...uwRules];
    for(const [key] of fields) if(!get(key).disabled) uwState[key]=get(key).valueAsNumber;
    const valid=lab.querySelector('#uw-profile').checkValidity() &&
      lab.querySelector('#uw-rules').checkValidity() &&
      uwState.net * 12 <= uwState.gross &&
      (!mortgage || uwState.secured<=uwState.existing);
    lab.querySelector('#uw-results').hidden=!valid;
    get('status').textContent=valid?'':'Enter valid income, loan and term. Annualised net income cannot exceed gross income; prior secured debt cannot exceed existing total debt.';
    if(!valid)return;
    const result=uwEvaluate(uwState,uwState,uwState.product);
    const metrics=[
      ['DTI (×)','dti'],['LTV (%)','ltv'],['DSTI (%)','dsti'],
      ['New monthly instalment','instalment'],['Total monthly debt payments','payment'],
      ['Monthly disposable-income buffer','buffer']];
    const body=lab.querySelector('#uw-metrics tbody');
    body.replaceChildren();
    for(const [label,key] of metrics){
      const test=key==='ltv'&&!mortgage?'Not applicable':
        key in result.checks?(result.checks[key]?'Pass':'Outside limit'):'—';
      append(body,[label,fmt(result.base[key]),fmt(result.stressed[key]),test],key);
    }
    get('decision').textContent=result.passes?'Passes all selected illustrative limits.':
      'Outside at least one selected illustrative limit.';
    const outcomes=uwPortfolio(uwState.product,uwState);
    get('portfolio-scope').textContent=`${outcomes[0].total} hypothetical profiles · ${mortgage?'mortgage':'unsecured'}`;
    const tradeoff=lab.querySelector('#uw-tradeoff tbody');
    tradeoff.replaceChildren();
    const bars=get('bars');
    bars.replaceChildren();
    for(const row of outcomes){
      append(tradeoff,[row.name,`${row.accepted}/${row.total}`,fmt(row.approval),
        `${row.vulnerable}/${row.accepted}`,fmt(row.vulnerability)],row.name);
      const bar=document.createElement('div');
      bar.className='cr9-bar';
      const label=document.createElement('span');label.textContent=row.name;bar.append(label);
      for(const [value,color] of [[row.approval,'#e1c591'],[row.vulnerability,'#82d4dd']]){
        const track=document.createElement('div');track.className='cr9-track';
        const fill=document.createElement('span');fill.style.width=`${value??0}%`;fill.style.background=color;
        const text=document.createElement('span');text.textContent=value===null?'—':`${fmt(value)}%`;
        track.append(fill,text);bar.append(track);
      }
      bars.append(bar);
    }
  }
  const legend=document.createElement('p');
  legend.innerHTML='<span style="color:#e1c591">● Simulated pass rate</span> · <span style="color:#82d4dd">● Vulnerable share among passes</span>';
  get('bars').before(legend);
  for(const form of lab.querySelectorAll('form')){
    form.oninput=draw;
    form.onsubmit=event=>event.preventDefault();
  }
  draw();
}
