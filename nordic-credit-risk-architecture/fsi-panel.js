// Keep quarterly IMF observations distinct from annual WDI and bank-level disclosures.
const fsiDataURL = new URL('fsi-2025.json', document.currentScript.src);
let fsiRequest;
const fsiSelection = new Map();
const fsiDefault = new Map([[5, 'FSI15_CFSI_PT'], [9, 'FSI688_CFSI_PT']]);

function renderFSIPanel(container, markets, module) {
  const panel = document.createElement('div');
  panel.className = 'fsi-panel';
  panel.innerHTML = `<h3>IMF Financial Soundness Indicators · 2025 quarterly</h3>
    <p>Deposit takers (S12CFSI), percent. Market and comparison filters apply. The period is fixed at 2025 Q1–Q4; annual date controls apply to the annual data above.</p>
    <p><a href="https://data.imf.org/en/datasets/IMF.STA%3AFSIC">IMF FSIC</a> · <a href="https://data.imf.org/en/datasets/IMF.STA%3AFSI_COUNTRY_METADATA_TABLE_2">Country metadata</a> · <a href="source-qa/imf-fsic-2025.csv" download>Quarterly CSV</a> · <a href="source-qa/imf-fsi-metadata-2025.csv" download>Metadata CSV</a></p>
    <p role="status" id="fsi-status">Loading IMF data…</p>
    <div id="fsi-controls" hidden>
      <form aria-label="Quarterly IMF FSI filters"><label>Quarterly indicator<select id="fsi-indicator"></select></label></form>
      <p id="fsi-coverage" role="status"></p>
      <p id="fsi-legend"></p>
      <div id="fsi-chart"></div>
      <div class="scroll"><table id="fsi-values"><thead></thead><tbody></tbody></table></div>
      <h4>Reporting perimeter and source metadata</h4>
      <div class="scroll"><table id="fsi-metadata"><thead><tr><th scope="col">Market</th><th scope="col">Metadata months</th><th scope="col">Consolidation basis</th><th scope="col">Definition</th><th scope="col">Intra-group adjustments</th><th scope="col">Accounting standards</th></tr></thead><tbody></tbody></table></div>
      <p>The table preserves the source metadata labels. CBCSDC covers domestically controlled institutions across borders and sectors, CBCSDI covers domestically incorporated institutions across borders and sectors, and Other requires national clarification. Legacy IAS 39/Basel II labels, missing CET1 metadata and unspecified Norwegian perimeters limit direct cross-country comparability. The current applicability of the supplied metadata remains unconfirmed. No country ranking or imputation is performed.</p>
      <p>QoQ change = current reported ratio − previous consecutive quarter, in percentage points. Missing observations or their adjacent changes appear as —. These banking-system ratios describe reported aggregate conditions; NPL stocks are distinct from new defaults and capital ratios are distinct from institution-specific loss absorbing capacity.</p>
    </div>`;
  container.append(panel);
  fsiRequest ??= fetch(fsiDataURL).then(response => {
    if (!response.ok) throw new Error('IMF FSI file unavailable');
    return response.json();
  }).catch(error => {
    fsiRequest = null;
    throw error;
  });
  fsiRequest.then(data => {
    if (!panel.isConnected) return;
    const select = panel.querySelector('#fsi-indicator');
    for (const [key, indicator] of Object.entries(data.series)) select.add(new Option(indicator.label, key));
    select.value = fsiSelection.get(module) ?? fsiDefault.get(module) ?? 'AQ12_CFSI_PT';
    const format = value => value == null ? '—' : value.toFixed(4);
    const change = (values, i) => i > 0 && values[i] != null && values[i - 1] != null
      ? values[i] - values[i - 1] : null;
    const colors = ['#e1c591', '#82d4dd'];
    const appendRow = (target, items, header = false) => {
      const row = document.createElement('tr');
      for (const [i, item] of items.entries()) {
        const cell = document.createElement(header || i === 0 ? 'th' : 'td');
        if (header || i === 0) cell.scope = header ? 'col' : 'row';
        cell.textContent = item;
        row.append(cell);
      }
      target.append(row);
      return row;
    };
    function draw() {
      fsiSelection.set(module, select.value);
      const indicator = data.series[select.value];
      const selected = markets.map(code => indicator.countries[code]);
      const labels = markets.map(code => data.countries[code]);
      const coverage = selected.map(item => item.values.filter(value => value != null).length);
      panel.querySelector('#fsi-coverage').textContent =
        labels.map((name, i) => `${name}: ${coverage[i]}/4 reported quarters`).join(' · ');
      const legend = panel.querySelector('#fsi-legend');
      legend.replaceChildren();
      labels.forEach((name, i) => {
        const span = document.createElement('span');
        span.style.color = colors[i];
        span.textContent = `${i ? ' · ' : ''}● ${name}`;
        legend.append(span);
      });
      const thead = panel.querySelector('#fsi-values thead');
      const tbody = panel.querySelector('#fsi-values tbody');
      thead.replaceChildren();
      tbody.replaceChildren();
      appendRow(thead, ['Quarter', ...labels.flatMap(label => [`${label} (%)`, 'QoQ (pp)'])], true);
      data.quarters.forEach((quarter, i) => {
        appendRow(tbody, [quarter, ...selected.flatMap(item => [format(item.values[i]), format(change(item.values, i))])]);
      });
      const meta = panel.querySelector('#fsi-metadata tbody');
      meta.replaceChildren();
      selected.forEach((item, index) => {
        const m = item.metadata;
        appendRow(meta, [labels[index], `${m.months}/12`, ...[
          m.consolidation_basis, m.definition, m.intragroup_adjustments, m.accounting_standards
        ].map(value => value ?? '—')]);
      });
      const points = selected.flatMap(item => item.values.filter(value => value != null));
      const chart = panel.querySelector('#fsi-chart');
      if (!points.length) {
        chart.textContent = 'No reported observations for the selected indicator and markets.';
        return;
      }
      const lo = Math.min(0, ...points);
      const hi = Math.max(1, ...points);
      const x = i => 65 + i * 195;
      const y = value => 205 - 165 * (value - lo) / (hi - lo);
      const grid = Array.from({length: 5}, (_, i) => lo + i * (hi - lo) / 4)
        .map(value => `<path d="M65 ${y(value)} H650" stroke="#536175"/><text x="55" y="${y(value) + 4}" text-anchor="end">${value.toFixed(2)}%</text>`).join('');
      const traces = selected.map((item, index) => item.values.map((value, i) => {
        if (value == null) return '';
        const previous = item.values[i - 1];
        const line = i > 0 && previous != null
          ? `<path class="fsi-segment" d="M${x(i - 1)} ${y(previous)} L${x(i)} ${y(value)}" stroke="${colors[index]}" stroke-width="2"/>` : '';
        return line + `<circle class="fsi-point" cx="${x(i)}" cy="${y(value)}" r="5" fill="${colors[index]}" data-country="${markets[index]}" data-quarter="${data.quarters[i]}"><title>${labels[index]} · ${data.quarters[i]} · ${format(value)}%</title></circle>`;
      }).join('')).join('');
      chart.innerHTML = `<svg role="img" aria-label="Quarterly IMF indicator, percent" viewBox="0 0 705 250" fill="currentColor" font-size="13">${grid}${traces}${data.quarters.map((quarter, i) =>
        `<text x="${x(i)}" y="232" text-anchor="middle">${quarter}</text>`).join('')}</svg>`;
    }
    select.onchange = draw;
    panel.querySelector('form').onsubmit = event => event.preventDefault();
    panel.querySelector('#fsi-status').textContent = '';
    panel.querySelector('#fsi-controls').hidden = false;
    draw();
  }).catch(() => {
    if (panel.isConnected) panel.querySelector('#fsi-status').textContent =
      'Quarterly IMF data could not be loaded. Use the source links above.';
  });
}
