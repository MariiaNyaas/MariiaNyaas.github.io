const $ = id => document.getElementById(id);
const datasetURL = new URL('./observations.json', document.currentScript.src);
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
const fmt = value => value == null ? '—' : value.toFixed(2);
const delta = (a, b) => a == null || b == null ? null : a - b;

function initialise(data) {
  const series = data.series;
  const keys = Object.keys(series);
  const countries = Object.entries(data.countries);
  const years = series[npl].countries.DNK.map(([year]) => year);
  const observations = Object.fromEntries(keys.map(key => [
    key, Object.fromEntries(countries.map(([code]) => [
      code, new Map(series[key].countries[code])
    ]))
  ]));
  const value = (key, market, year) => observations[key][market].get(year) ?? null;
  let active = 0;
  let indicator;
  let selectedYear = years.at(-1);
  const thresholds = new Map();
  const scenario = [100, 2, 40, 1, 10, 0];
  const controls = ['market', 'peer', 'start', 'end'];
  for (const id of controls) {
    const choices = ['market', 'peer'].includes(id) ? countries : years.map(year => [year, year]);
    for (const [code, name] of choices) $(id).add(new Option(name, code));
  }
  $('market').value = 'FIN';
  $('peer').value = 'SWE';
  $('end').value = years.at(-1);
  function restrictComparison() {
    for (const option of $('peer').options) {
      option.disabled = option.value === $('market').value;
    }
    if ($('peer').value === $('market').value) {
      $('peer').value = countries.find(([code]) => code !== $('market').value)[0];
    }
  }
  restrictComparison();
  $('modules').innerHTML = modules.map(([name], index) =>
    `<button type="button" data-module="${index}">${name}</button>`).join('');

  function draw() {
    const [market, peer, first, last] = controls.map(id => $(id).value);
    const period = years.filter(year => year >= Number(first) && year <= Number(last));
    const markets = [market, peer];
    const [name, scope, subset] = modules[active];
    const metrics = (subset ?? keys).filter(key => key in series);
    indicator = metrics.includes(indicator) ? indicator : metrics[0];
    selectedYear = period.includes(selectedYear) ? selectedYear : period.at(-1);
    $('title').textContent = name;
    $('scope').textContent = scope;
    for (const button of $('modules').children) {
      button.setAttribute('aria-current', Number(button.dataset.module) === active ? 'page' : 'false');
    }
    const table = (head, rows) => `<div class="scroll"><table><thead><tr>${head.map(item =>
      `<th scope="col">${item}</th>`).join('')}</tr></thead><tbody>${rows.map(([label, ...cells]) =>
      `<tr><th scope="row">${label}</th>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const source = key => `<a href="${series[key].source}">${series[key].label}</a>`;
    const header = markets.map(code => data.countries[code]);
    const commonYears = key => period.filter(year => markets.every(code => value(key, code, year) !== null));
    $('panel').onclick = null;
    if (active === 11) {
      $('panel').innerHTML = table(['Series', 'Catalogue date', ...header], metrics.map(key =>
        [source(key), series[key].source_updated, ...markets.map(code =>
          `${period.filter(year => value(key, code, year) !== null).length}/${period.length}`)]));
      renderFSIPanel($('panel'), markets, active);
      $('status').textContent = '';
      return;
    }
    const points = markets.flatMap(code => period.map(year => value(indicator, code, year))).filter(v => v !== null);
    const lo = Math.min(0, ...points);
    const hi = Math.max(1, ...points);
    const x = i => 60 + 650 * i / Math.max(1, period.length - 1);
    const y = v => 210 - 175 * (v - lo) / (hi - lo);
    const colors = ['#e1c591', '#82d4dd'];
    const grid = Array.from({length: 5}, (_, i) => lo + i * (hi - lo) / 4).map(v =>
      `<path d="M60 ${y(v)} H710" stroke="#536175"/><text x="52" y="${y(v) + 4}" text-anchor="end">${v.toFixed(1)}</text>`).join('');
    const traces = markets.map((code, index) => {
      let previous = null;
      const color = colors[index];
      return period.map((year, i) => {
        const observation = value(indicator, code, year);
        const line = previous !== null && observation !== null
          ? `<path d="M${x(i - 1)} ${y(previous)} L${x(i)} ${y(observation)}" stroke="${color}" stroke-width="2"/>` : '';
        previous = observation;
        return observation === null ? '' : line + `<circle cx="${x(i)}" cy="${y(observation)}"
          r="${year === selectedYear ? 7 : 4}" fill="${color}" data-year="${year}"><title>${data.countries[code]} · ${year} · ${fmt(observation)}%</title></circle>`;
      }).join('');
    }).join('');
    const snapshot = table(['Indicator', ...header.flatMap(country => [`${country} (%)`, 'Annual Δ (pp)'])],
      metrics.map(key => [source(key), ...markets.flatMap(code => {
        const current = value(key, code, selectedYear);
        return [fmt(current), fmt(delta(current, value(key, code, selectedYear - 1)))];
      })]));
    $('panel').innerHTML = `<form><label>Chart indicator<select id="indicator">${metrics.map(key =>
      `<option value="${key}" ${key === indicator ? 'selected' : ''}>${series[key].label}</option>`).join('')}</select></label>
      <label>Inspect year<select id="year">${period.map(year =>
      `<option ${year === selectedYear ? 'selected' : ''}>${year}</option>`).join('')}</select></label></form>
      <p>${header.map((country, i) => `<span style="color:${colors[i]}">● ${country}</span>`).join(' · ')}</p>
      ${points.length ? `<svg viewBox="0 0 750 250" fill="currentColor" font-size="14" aria-label="Historical series in percent">${grid}${traces}
      ${period.map((year, i) => i % Math.ceil(period.length / 6) === 0 || i === period.length - 1
        ? `<text x="${x(i)}" y="236" text-anchor="middle">${year}</text>` : '').join('')}</svg>` : '<p>No observations for this selection.</p>'}
      <h3>${selectedYear} market comparison</h3><p>Annual changes use the previous calendar year, even when it precedes the selected range.</p>${snapshot}
      <details id="history"><summary>Historical observations</summary>${table(['Year', ...header], period.map(year =>
        [year, ...markets.map(code => fmt(value(indicator, code, year)))]))}</details>`;
    if (active === 3) {
      const lags = [0, 1, 2];
      const annualChange = (key, code, year) => delta(value(key, code, year), value(key, code, year - 1));
      const rows = metrics.filter(key => key !== npl).flatMap(key => {
        const comparable = period.slice(1, -2).filter(year => markets.every(code =>
          annualChange(key, code, year) !== null &&
          lags.every(lag => annualChange(npl, code, year + lag) !== null)));
        return lags.map(lag => [
          `${series[key].label} · ${lag}y lead`,
          ...markets.map(code => {
            const pairs = comparable.map(year => [
              annualChange(key, code, year), annualChange(npl, code, year + lag)
            ]);
          const count = pairs.length;
          if (count < 8) return `— (n=${count})`;
          const mean = column => pairs.reduce((sum, pair) => sum + pair[column], 0) / count;
          const a = mean(0);
          const b = mean(1);
          const centred = pairs.map(([left, right]) => [left - a, right - b]);
          const ss = column => centred.reduce((sum, row) => sum + row[column] ** 2, 0);
          const denominator = Math.sqrt(ss(0) * ss(1));
          const covariance = centred.reduce((sum, [left, right]) => sum + left * right, 0);
          return `${fmt(denominator > 0 ? covariance / denominator : null)} (n=${count})`;
        })
        ]);
      });
      $('panel').insertAdjacentHTML('beforeend', `<h3>Lead–lag diagnostics</h3>
        <p>Pearson correlation of annual percentage-point changes with contemporaneous or later changes in NPL. Each signal uses identical starting years across lags and selected markets. The table reports the sample size for each market. At least eight paired observations and positive variance in both series are required. The eight-pair rule is a display filter, and the coefficients remain exploratory. Revised data, serial dependence and multiple comparisons limit inference. No real-time or out-of-sample validation is performed.</p>
        ${table(['Signal and lead', ...header], rows)}`);
    }
    if (active === 2) {
      const yearsWithData = commonYears(indicator);
      const threshold = thresholds.get(indicator) ?? '';
      $('panel').insertAdjacentHTML('beforeend', `<label>Illustrative threshold (%)<input id="threshold" type="number" step="any" value="${threshold}"></label><p>Common coverage: ${yearsWithData.length} of ${period.length} selected years.</p><output id="breaches"></output>`);
      const update = () => {
        const cutoff = $('threshold').valueAsNumber;
        thresholds.set(indicator, Number.isFinite(cutoff) ? cutoff : '');
        if (!yearsWithData.length) {
          $('breaches').textContent = 'No common observations in the selected period.';
          return;
        }
        $('breaches').textContent = Number.isFinite(cutoff) ? markets.map(code => {
          const count = yearsWithData.filter(year => value(indicator, code, year) > cutoff).length;
          return `${data.countries[code]}: ${count}/${yearsWithData.length} years (${fmt(100 * count / yearsWithData.length)}%) above threshold`;
        }).join(' · ') : 'Enter a threshold for this indicator.';
      };
      $('threshold').oninput = update;
      update();
    }
    if ([0, 1, 5, 7, 9].includes(active)) renderFSIPanel($('panel'), markets, active);
    if (active === 4) renderUnderwritingLab($('panel'));
    if (active === 6) renderMigrationLab($('panel'));
    if (active === 7) renderClassificationLab($('panel'));
    if (active === 8) renderSectorLab($('panel'), markets);
    if (active === 5) {
      renderCR9Panel($('panel'));
      renderIRBLab($('panel'));
    }
    if (active === 9) {
      const labels = ['EAD (millions in the currency of your choice)', 'Baseline PD (%)', 'Baseline LGD (%)', 'PD shock (pp)', 'LGD shock (pp)', 'EAD shock (%)'];
      $('panel').insertAdjacentHTML('beforeend', `<h3>Illustrative loss sensitivity</h3><form id="scenario">${labels.map((label, i) =>
        `<label>${label}<input required type="number" step="any" min="${i < 3 ? 0 : -100}" ${i ? 'max="100"' : ''} value="${scenario[i]}"></label>`).join('')}</form><output id="loss"></output><p>Use the same currency for all scenario amounts. Uses a single 12-month PD and one performing exposure bucket. The decomposition applies PD, then LGD, then EAD. Interactions are allocated to the factor applied later. Outputs are sensitivity estimates, with no provisions, risk-weighted assets or capital-ratio projection.</p>`);
      const update = () => {
        $('scenario').querySelectorAll('input').forEach((input, i) => { scenario[i] = input.valueAsNumber; });
        const [ead, pd, lgd, pdShock, lgdShock, eadShock] = scenario;
        const stressedPD = pd + pdShock;
        const stressedLGD = lgd + lgdShock;
        const base = ead * (pd / 100) * (lgd / 100);
        const stressedEAD = ead * (1 + eadShock / 100);
        const afterPD = ead * (stressedPD / 100) * (lgd / 100);
        const afterLGD = ead * (stressedPD / 100) * (stressedLGD / 100);
        const stress = stressedEAD * (stressedPD / 100) * (stressedLGD / 100);
        $('loss').textContent = $('scenario').checkValidity() && [base, stress, stressedEAD].every(Number.isFinite)
          && [stressedPD, stressedLGD].every(v => v >= 0 && v <= 100)
          ? `Baseline ${fmt(base)}m · Stressed ${fmt(stress)}m · Change ${fmt(stress - base)}m. Sequential contributions: PD ${fmt(afterPD - base)}m, LGD ${fmt(afterLGD - afterPD)}m, EAD ${fmt(stress - afterLGD)}m.`
          : 'Enter valid exposures and keep baseline and stressed probabilities and loss rates within 0–100%.';
      };
      $('scenario').oninput = update;
      $('scenario').onsubmit = event => event.preventDefault();
      update();
    }
    $('indicator').onchange = event => { indicator = event.target.value; draw(); $('indicator').focus(); };
    const selectYear = year => { selectedYear = year; draw(); $('year').focus(); };
    $('year').onchange = event => selectYear(Number(event.target.value));
    $('panel').onclick = event => {
      if (event.target.dataset.year) selectYear(Number(event.target.dataset.year));
    };
    $('status').textContent = `${period.length} annual periods · — indicates missing data · Changes use unrounded observations`;
  }

  $('modules').onclick = event => {
    if (!event.target.matches('[data-module]')) return;
    active = Number(event.target.dataset.module);
    indicator = undefined;
    draw();
  };
  $('filters').onchange = event => {
    if (event.target.id === 'market') restrictComparison();
    if (+$('start').value > +$('end').value) {
      const other = event.target.id === 'start' ? 'end' : 'start';
      $(other).value = event.target.value;
    }
    if (event.target.id === 'end') selectedYear = Number($('end').value);
    draw();
  };
  draw();
}

fetch(datasetURL).then(response => {
  if (!response.ok) throw new Error('Dataset unavailable');
  return response.json();
}).then(data => {
  try {
    initialise(data);
  } catch (error) {
    console.error(error);
    $('status').textContent = 'The dashboards could not be initialized. The full CSV is available below.';
  }
}, error => {
  console.error(error);
  $('status').textContent = 'The dataset could not be loaded. The full CSV is available below.';
});
