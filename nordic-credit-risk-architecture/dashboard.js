/* Public-data diagnostics shared by the twelve Nordic credit dashboards. */
(() => {
'use strict';
const npl = 'FB.AST.NPER.ZS';
const unemployment = 'SL.UEM.TOTL.ZS';
const growth = 'NY.GDP.MKTP.KD.ZG';
const credit = 'FS.AST.PRVT.GD.ZS';
const rates = 'FR.INR.LEND';
const capital = 'FB.BNK.CAPA.ZS';
const modules = [
  ['Executive Risk Cockpit', 'Compare selected-year levels and annual changes across the primary and comparison markets.', [npl, unemployment, growth, credit]],
  ['Nordic Risk Landscape', 'Compare annual banking and macroeconomic indicators across markets. Breaks in lines identify missing observations.'],
  ['Risk Appetite Calibration Lab', 'Compare illustrative upper thresholds on years with observations for both selected markets. A value equal to the threshold is excluded. Historical exceedances describe the sample and do not establish a risk appetite limit.', [npl, unemployment, credit]],
  ['Early Warning Intelligence', 'Review labour, consumption, inflation and output signals alongside reported NPLs. Annual revised observations support retrospective monitoring.', [unemployment, 'NE.CON.PRVT.KD.ZG', 'FP.CPI.TOTL.ZG', growth, npl]],
  ['Credit Origination & Underwriting', 'Review lending-rate and household-demand context. Assessing approval rates, affordability, vintages and score cutoffs requires origination records.', [rates, 'NE.CON.PRVT.KD.ZG', unemployment]],
  ['Rating & IRB Diagnostics', 'Track reported system-wide NPL and capital ratios for context. PD calibration and rank-order validation require obligor predictions and realised outcomes.', [npl, capital]],
  ['Credit Migration Intelligence', 'Track annual changes in the system-wide stock of nonperforming loans relative to gross loans. Transition matrices require matched borrower ratings at consecutive dates.', [npl]],
  ['High-Risk Exposures & Default', 'Review reported NPL stocks against conditions in the labour market. Cures, write-offs and inflows require separate stock-flow data.', [npl, unemployment]],
  ['Corporate & Sector Credit Risk', 'Compare manufacturing and export intensity alongside aggregate bank credit. Sector credit concentrations require exposure by industry.', ['NV.IND.MANF.ZS', 'NE.EXP.GNFS.ZS', credit]],
  ['Stress Testing & Capital Resilience', 'Apply independent PD, LGD and EAD shocks to an illustrative portfolio. The calculator uses expected loss = EAD × PD × LGD. Historical capital-to-assets ratios are shown for context.', [capital, npl, growth]],
  ['ESG Credit Risk Transmission', 'Explore historical fossil-fuel energy dependence as context for transition risk. Quantifying credit losses requires borrower exposure and sensitivity data.', ['EG.USE.COMM.FO.ZS', 'NV.IND.MANF.ZS']],
  ['Regulatory & 2LoD Governance', 'Inspect series coverage, missing observations and source catalogue dates for the selected markets and period.']
];
const defaults = [100, 2, 40, 1, 10, 0];
const scenario = defaults.map(String);
const finite = Number.isFinite;
const format = n => finite(n) ? n.toFixed(2) : '—';
const signed = n => finite(n) ? (n > 0 ? '+' : '') + format(n) : '—';
const change = (now, prev) => finite(now) && finite(prev) ? now - prev : null;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
const sourceLink = s => /^https:\/\//i.test(s.source)
  ? `<a href="${esc(s.source)}" target="_blank" rel="noopener" aria-label="World Bank source for ${esc(s.label)}" title="Open the World Bank source">
       <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5a9 9 0 0 1 8 1 9 9 0 0 1 8-1v14a9 9 0 0 0-8 1 9 9 0 0 0-8-1V5Zm8 1v14"/></svg></a>`
  : '';
const palette = ['gold','blue'];
const grid = (title, head, rows) => `
  <div class="scroll" role="region" aria-label="${esc(title)}" tabindex="0">
    <table aria-label="${esc(title)}"><thead><tr>${head.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>
  </div>`;
const cell = (text, style = '') => `<td class="${style}">${text}</td>`;
const row = (title, cells, attrs = '') => `<tr ${attrs}><th scope="row">${title}</th>${cells.join('')}</tr>`;
const panel = (title, body, extra = '') => `
  <section class="panel ${extra}">
    <h2>${title}</h2>${body}
  </section>`;
let state;
let layoutKey;
let observations;
let root;
let view;
const find = selector => root.querySelector(selector);

function read(key, c, y) {
  const n = observations[key]?.[c]?.get(y);
  return finite(n) ? n : null;
}
const annual = (k, c, y) => change(read(k,c,y), read(k,c,y-1));
const common = k => view.years.filter(y => view.codes.every(c => read(k,c,y) !== null));
function seriesName(key) {
  const s = view.series[key];
  return `<span class="cd-series">
    <button type="button" data-cd-key="${esc(key)}" aria-pressed="${key===view.metric}" title="Plot ${esc(s.label)}">${esc(s.label)}</button>
    ${sourceLink(s)}</span>`;
}
function titleYear(y) {
  return `<button type="button" data-cd-year="${y}">${y}</button>`;
}
function columns(label) {
  return [label, ...view.headers.flatMap((h, i) => [
    `<span class="${palette[i]}">${h} (%)</span>`, 'Annual Δ (pp)'
  ])];
}
function pair(key, year) {
  return view.codes.flatMap((c,i) => [
    cell(format(read(key,c,year)), palette[i]), cell(signed(annual(key,c,year)), 'cd-delta')
  ]);
}
function snapshots() {
  const {metric, metrics, years, series} = view;
  return `<section class="panel cd-comparison">
    <div class="row"><h2>Market comparison</h2>
      <label class="cd-year">Inspect year
        <select id="inspectYear">${years.map(y=>`<option value="${y}">${y}</option>`).join('')}</select>
      </label>
    </div>
    <p class="muted">Choose an indicator to plot it. The book beside its name opens the source.</p>
    ${grid('Market levels and annual changes',columns('Indicator'),metrics.map((k,i) =>
      row(seriesName(k),pair(k,state.year),`data-cd-index="${i}"`)))}
    <p class="fine">Changes in percentage points use unrounded values from consecutive calendar years, even when the previous year falls outside this period. A dash indicates missing data.</p>
    <details id="history">
      <summary>Historical observations</summary>
      <p class="muted">${esc(series[metric].label)} · Choose a year to inspect it.</p>
      ${grid('Historical observations',columns('Year'),years.map(y=>row(titleYear(y),pair(metric,y))))}
    </details>
  </section>`;
}
function markYear() {
  const {year} = state;
  const picker = find('#inspectYear');
  if (!picker) return;
  picker.value = year;
  root.querySelectorAll('tr[data-cd-index]').forEach(tr => {
    const k = view.metrics[+tr.dataset.cdIndex];
    view.codes.forEach((c,i) => {
      tr.cells[i*2+1].textContent = format(read(k,c,year));
      tr.cells[i*2+2].textContent = signed(annual(k,c,year));
    });
  });
  root.querySelectorAll('[data-cd-year]').forEach(button => {
    const selected = +button.dataset.cdYear === year;
    button.setAttribute('aria-current', String(selected));
    button.closest('tr').classList.toggle('cd-selected', selected);
  });
}
function coverage() {
  const {codes, headers, metrics, years, series} = view;
  const meter = (count,color) => cell(`
    <span class="cd-coverage">${count} / ${years.length}
      <span class="cd-track"><i style="width:${100*count/years.length}%"></i></span>
    </span>`,color);
  return panel('Source coverage',`
    <p class="muted">Observed years out of ${years.length} selected. Shared coverage counts years with a value for both markets.</p>
    ${grid('Series coverage by market', ['Series', 'Catalogue date', ...headers, 'Shared'], metrics.map(k =>
      row(seriesName(k),[
        cell(esc(series[k].source_updated || '—')),
        ...codes.map((c,i) => meter(years.filter(y=>read(k,c,y)!==null).length,palette[i])),
        meter(common(k).length,'cd-joint')
      ])))}
    <p class="fine">Catalogue dates describe the source release. Select an indicator to inspect the years it covers, or use the book to open its World Bank data.</p>`);
}

// Use the same eligible starting years for both markets and all three lead lengths.
function pearson(pairs) {
  const n = pairs.length;
  if (n < 8) return null;
  const mean = i => pairs.reduce((s,p)=>s+p[i],0) / n;
  const x = mean(0), y = mean(1);
  const centred = pairs.map(([l,r])=>[l-x,r-y]);
  const ss = i => centred.reduce((s,p)=>s+p[i]**2,0);
  const denom = Math.sqrt(ss(0)*ss(1));
  return denom > 0 ? centred.reduce((s,p)=>s+p[0]*p[1],0)/denom : null;
}
function leadLag() {
  const {metrics, years, codes, headers} = view;
  const lags = [0,1,2];
  const rows = metrics.filter(k=>k!==npl).flatMap(k => {
    const sample = years.slice(1,-2).filter(y => codes.every(c =>
      annual(k,c,y)!==null && lags.every(lag=>annual(npl,c,y+lag)!==null)));
    return lags.map(lag=>row(seriesName(k), [
      cell(lag===0 ? 'Same year' : lag===1 ? '1 year' : '2 years'),
      ...codes.map((c,i)=>{
        const r = pearson(sample.map(y=>[annual(k,c,y), annual(npl,c,y+lag)]));
        const bar = finite(r) ? `<span class="cd-track cd-pearson"><i style="left:${50+50*Math.min(0,r)}%;width:${50*Math.abs(r)}%"></i></span>` : '';
        return cell(`<span class="cd-coeff">${format(r)} <small>(n=${sample.length})</small>${bar}</span>`,palette[i]);
      })
    ]));
  });
  return panel('Lead–lag diagnostics',`
    <p class="muted">Pearson correlations compare annual changes in each signal with changes in the NPL ratio in the same year or one or two years later.</p>
    ${years.length<11 ? '<p class="cd-notice">Choose at least 11 calendar years to allow eight pairs across all three leads. Missing data may reduce the sample further.</p>' : ''}
    ${grid('Lead–lag correlations', ['Signal','Lead', ...headers], rows)}
    <p class="fine">For each signal, both markets and all three leads use identical starting years. The sample size is shown in parentheses. A coefficient requires at least eight pairs and positive variance in both series. This display filter does not validate the estimates. Revisions, serial dependence and multiple comparisons limit inference. No real-time or out-of-sample validation has been performed.</p>`);
}
function limitPanel() {
  return panel('Threshold calibration',`
    <p class="muted">${esc(view.series[view.metric].label)} · Only years with observations in both markets count.</p>
    <div class="cd-threshold">
      <label>Illustrative threshold (%)<input id="threshold" type="number" step="any" required></label>
      <output id="breaches" for="threshold"></output>
    </div>
    <p class="fine">The comparison uses unrounded values strictly above your threshold. Historical frequencies alone cannot establish a risk appetite limit.</p>`);
}
function updateLimit(n) {
  if (state?.active!==2) return;
  const field = find('#threshold');
  if (!field) return;
  if (finite(n) && field.valueAsNumber!==n) field.value = n;
  const {codes, headers, metric} = view;
  const shared = common(metric);
  const out = find('#breaches');
  if (!shared.length) out.textContent = 'No common observations in the selected period.';
  else if (!finite(n)) out.textContent = 'Enter a threshold for this indicator.';
  else out.innerHTML = codes.map((c,i)=>{
    const count=shared.filter(y=>read(metric,c,y)>n).length;
    return `<span class="${palette[i]}">${headers[i]}<strong>${format(100*count/shared.length)}%</strong>${count} of ${shared.length} years above threshold</span>`;
  }).join('');
}
function lossPanel() {
  const labels=['EAD (millions)', 'Baseline PD (%)', 'Baseline LGD (%)', 'PD shock (pp)', 'LGD shock (pp)', 'EAD shock (%)'];
  return panel('Illustrative loss sensitivity',`
    <p class="muted">Expected loss = EAD × PD × LGD. Use one currency for all amounts in millions.</p>
    <form id="scenario">
      ${labels.map((label,i)=>`<label>${label}<input type="number" required step="any" min="${i<3?0:-100}" ${i?'max="100"':''} value="${esc(scenario[i])}"></label>`).join('')}
    </form>
    <output id="loss"></output>
    <div class="row cd-reset"><p class="muted">PD is the 12-month probability of default. LGD measures loss given default. EAD is exposure at default.</p>
      <button type="button" id="resetLoss">Reset inputs</button>
    </div>
    <p class="fine">This example uses one performing exposure bucket. Contributions apply the PD shock first, followed by LGD and EAD. The later factor includes the interaction. The sensitivity excludes provisions, risk-weighted assets and capital-ratio projections.</p>`);
}
function computeLoss() {
  const form = find('#scenario');
  const values = Array.from(form.querySelectorAll('input'), (input,i)=>{
    scenario[i] = input.value;
    return input.valueAsNumber;
  });
  const [ead,pd,lgd,pdShock,lgdShock,eadShock] = values;
  const stressedPD = pd+pdShock, stressedLGD = lgd+lgdShock;
  const base = ead*(pd/100)*(lgd/100);
  const stressedEAD = ead*(1+eadShock/100);
  const afterPD = ead*(stressedPD/100)*(lgd/100);
  const afterLGD = ead*(stressedPD/100)*(stressedLGD/100);
  const stress = stressedEAD*(stressedPD/100)*(stressedLGD/100);
  const loss = find('#loss');
  if (!form.checkValidity() || ![base,stress,stressedEAD,afterPD,afterLGD].every(finite) ||
      ![stressedPD,stressedLGD].every(x=>x>=0 && x<=100)) {
    loss.textContent = 'Enter valid exposures and keep baseline and stressed probabilities and loss rates within 0–100%.';
    return;
  }
  const components = [['PD',afterPD-base],['LGD',afterLGD-afterPD],['EAD',stress-afterLGD]];
  loss.innerHTML = `
    <span class="blue">Baseline<strong>${format(base)}m</strong></span>
    <span class="gold">Stressed<strong>${format(stress)}m</strong></span>
    <span>Change<strong>${signed(stress-base)}m</strong></span>
    <span class="cd-effects">Sequential contributions · ${components.map(([k,n])=>k+' '+signed(n)+'m').join(' · ')}</span>`;
}
function bindControls() {
  root.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.cdKey) state.selectMetric(button.dataset.cdKey);
    else if (button.dataset.cdYear) state.selectYear(+button.dataset.cdYear);
    else if (button.id==='resetLoss') {
      find('#scenario').querySelectorAll('input').forEach((input,i)=>input.value=defaults[i]);
      computeLoss();
    }
  };
  if (find('#inspectYear')) find('#inspectYear').onchange = e => state.selectYear(+e.target.value);
  if (find('#threshold')) {
    find('#threshold').oninput = e => {
      const n = e.target.valueAsNumber;
      updateLimit(n);
      if (finite(n)) state.setLimit(n);
    };
    updateLimit(state.limit);
  }
  if (find('#scenario')) {
    find('#scenario').oninput = computeLoss;
    find('#scenario').onsubmit = e => e.preventDefault();
    computeLoss();
  }
}
function draw(next) {
  const {active, data, a, b, metric, years} = next;
  const host = document.getElementById('moduleDetail');
  const key = JSON.stringify([active, a, b, metric, years]);
  const prev = state;
  state = next;
  if (root===host && root.firstElementChild && key===layoutKey && data===prev?.data) {
    // Preserve focus, scroll positions, open history and unfinished numeric edits during playback.
    if (prev.year!==next.year) markYear();
    if (prev.limit!==next.limit) updateLimit(next.limit);
    return;
  }
  root = host;
  layoutKey = key;
  const historyOpen = find('#history')?.open;
  const {series,countries} = data;
  const codes = [a,b];
  const metrics = (modules[active][2] ?? Object.keys(series)).filter(k=>series[k]);
  view = {metric,metrics,series,years,codes,headers:codes.map(c=>esc(countries[c]))};
  observations = Object.fromEntries(metrics.map(k=>[k,Object.fromEntries(codes.map(c=>[
    c, new Map(series[k].countries[c] || [])
  ]))]));
  const specialized = {2:limitPanel,3:leadLag,9:lossPanel,11:coverage}[active];
  root.innerHTML = (specialized?specialized():'') + (active===11?'':snapshots());
  if (historyOpen && find('#history')) find('#history').open = true;
  bindControls();
  markYear();
}
window.CreditModules = {modules,draw,updateLimit};
})();
