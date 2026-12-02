// Public disclosure comparison. Country-level controls do not apply to this dataset.
const cr9DataURL = new URL('cr9-2025.json', document.currentScript.src);
let cr9Request;
let cr9Class;
let cr9Level = 'band';

function renderCR9Panel(container) {
  const section = document.createElement('div');
  section.className = 'cr9-panel';
  section.innerHTML = `<h3>2025 EU CR9 · descriptive PD comparison</h3>
    <p>SEB Group Pillar 3, Table 17, 31 December 2025. This external disclosure illustrates calibration methodology for aggregated PD bands. It does not establish the performance of a Nordic portfolio. The shared country and year controls apply only to the annual indicators above.</p>
    <p><a href="https://webapp.sebgroup.com/mb/mblib.nsf/alldocsbyunid/9CC8E92D98272C90C1258DAF004E1F7F/%24FILE/Pillar_3_tables_2025_Q4.xlsx">Original XLSX</a> · <a href="https://webapp.sebgroup.com/mb/mblib.nsf/alldocsbyunid/823997216F4EE08EC1258DBD002B9B86/%24FILE/Pillar_3_tables_2025_Q4.pdf">Original PDF</a> · <a href="source-qa/seb-eu-cr9-2025.csv" download>Extract CSV</a></p>
    <p role="status" id="cr9-status">Loading disclosure…</p>
    <div id="cr9-controls" hidden>
      <form aria-label="EU CR9 filters">
        <label>Exposure class<select id="cr9-class"></select></label>
        <label>Band level<select id="cr9-level"><option value="band">Primary bands</option><option value="sub_band">Nested sub-bands</option></select></label>
      </form>
      <p id="cr9-coverage" role="status"></p>
      <p>Primary bands and nested sub-bands overlap. Select one level at a time. Comparison includes only class-level rows with a reported average PD and a reported default rate that reconciles to the disclosed cohort counts. TOTAL rows are excluded because the aggregate averaging inputs are unavailable. Missing cells remain blank (—).</p>
      <p><span style="color:#e1c591">● Average PD</span> · <span style="color:#82d4dd">● Observed default rate</span></p>
      <div id="cr9-chart"></div>
      <div class="scroll"><table id="cr9-table"><thead><tr><th scope="col">PD band (%)</th><th scope="col">Obligors</th><th scope="col">Defaults</th><th scope="col">Observed rate (%)</th><th scope="col">Average PD (%)</th><th scope="col">Count rate (%)</th><th scope="col">Observed − PD (pp)</th><th scope="col">Comparison</th></tr></thead><tbody></tbody></table></div>
      <p>Count rate = 100 × defaults / previous-year obligors. Regulatory column (e) can average overlapping or non-overlapping one-year windows. The difference shown in percentage points uses the disclosed observed rate and average PD. A one-year aggregated comparison is descriptive and does not support discrimination metrics or statistical conclusions about model calibration.</p>
    </div>`;
  container.append(section);
  cr9Request ??= fetch(cr9DataURL).then(response => {
    if (!response.ok) throw new Error('EU CR9 disclosure unavailable');
    return response.json();
  }).catch(error => {
    cr9Request = null;
    throw error;
  });
  cr9Request.then(rows => {
    if (!section.isConnected) return;
    const classes = [...new Set(rows.filter(row => row.exposure_class !== 'TOTAL')
      .map(row => `${row.approach} · ${row.exposure_class}`))];
    const classSelect = section.querySelector('#cr9-class');
    const levelSelect = section.querySelector('#cr9-level');
    for (const name of classes) classSelect.add(new Option(name, name));
    if (classes.includes(cr9Class)) classSelect.value = cr9Class;
    levelSelect.value = cr9Level;
    const percent = value => value == null ? '—' : value.toFixed(4);
    const count = value => value == null ? '—' : value.toLocaleString('en-GB');
    function draw() {
      cr9Class = classSelect.value;
      cr9Level = levelSelect.value;
      const selected = rows.filter(row => `${row.approach} · ${row.exposure_class}` === classSelect.value
        && row.band_level === levelSelect.value);
      const checked = selected.filter(row => row.eligible);
      section.querySelector('#cr9-coverage').textContent =
        `${checked.length} of ${selected.length} disclosed rows eligible for comparison. ${selected.length - checked.length} omitted from chart.`;
      const body = section.querySelector('tbody');
      body.replaceChildren();
      for (const row of selected) {
        const tr = document.createElement('tr');
        tr.dataset.worksheetRow = row.worksheet_row;
        const values = [row.pd_band_percent, count(row.previous_year_obligors), count(row.defaulted_during_year),
          percent(row.observed_default_rate_percent), percent(row.average_pd_percent), percent(row.count_rate_percent),
          row.eligible ? percent(row.observed_default_rate_percent - row.average_pd_percent) : '—',
          row.eligible ? 'Included' : 'Omitted'];
        for (const [i, value] of values.entries()) {
          const cell = document.createElement(i ? 'td' : 'th');
          if (!i) cell.scope = 'row';
          cell.textContent = value;
          tr.append(cell);
        }
        body.append(tr);
      }
      const chart = section.querySelector('#cr9-chart');
      chart.replaceChildren();
      if (!checked.length) {
        chart.textContent = 'No eligible comparisons for this selection.';
        return;
      }
      const max = Math.max(1, ...checked.flatMap(row => [row.average_pd_percent, row.observed_default_rate_percent]));
      const scale = document.createElement('p');
      scale.textContent = `Rate scale: 0–${max.toFixed(2)}%`;
      chart.append(scale);
      for (const row of checked) {
        const bar = document.createElement('div');
        bar.className = 'cr9-bar';
        const label = document.createElement('span');
        label.textContent = row.pd_band_percent;
        bar.append(label);
        for (const [key, color] of [['average_pd_percent', '#e1c591'], ['observed_default_rate_percent', '#82d4dd']]) {
          const track = document.createElement('div');
          track.className = 'cr9-track';
          const fill = document.createElement('span');
          fill.style.width = `${100 * row[key] / max}%`;
          fill.style.background = color;
          const rate = document.createElement('span');
          rate.textContent = `${percent(row[key])}%`;
          track.append(fill, rate);
          bar.append(track);
        }
        chart.append(bar);
      }
    }
    classSelect.onchange = draw;
    levelSelect.onchange = draw;
    section.querySelector('#cr9-controls form').onsubmit = event => event.preventDefault();
    section.querySelector('#cr9-status').textContent = '';
    section.querySelector('#cr9-controls').hidden = false;
    draw();
  }).catch(() => {
    if (section.isConnected) section.querySelector('#cr9-status').textContent =
      'EU CR9 data could not be loaded. Use the disclosed source links above.';
  });
}
