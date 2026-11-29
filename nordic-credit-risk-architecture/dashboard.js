const fmt = (value) => value === null ? '—' : value.toFixed(2);
const npl = 'FB.AST.NPER.ZS';
const labour = 'SL.UEM.TOTL.ZS';
const colors = ['#ceb382', '#82d4dd', '#f4f1eb', '#e4a6be'];
const statusLine = document.querySelector('#status');

function render(data) {
  const countries = Object.entries(data.countries);
  const select = document.querySelector('#indicator');
  for (const [code, series] of Object.entries(data.series)) {
    select.add(new Option(series.label, code));
    document.querySelector('#sources').insertAdjacentHTML('beforeend',
      `<li><a href="${series.source}">${series.label} (${code})</a> · Source catalogue updated ${series.source_updated}</li>`);
  }
  for (const [code, country] of countries) {
    const metrics = [npl, labour].flatMap(key => {
      const [, prior] = data.series[key].countries[code].at(-2);
      const [, current] = data.series[key].countries[code].at(-1);
      return [current, prior === null || current === null ? null : current - prior];
    });
    document.querySelector('#snapshot tbody').insertAdjacentHTML('beforeend',
      `<tr><th scope="row">${country}</th>${metrics.map(value => `<td>${fmt(value)}</td>`).join('')}</tr>`);
  }
  function draw() {
    const series = data.series[select.value];
    const years = series.countries.DNK.map(([year]) => year);
    const values = Object.values(series.countries).flat().map(([, value]) => value).filter(value => value !== null);
    const min = Math.min(0, ...values);
    const max = Math.max(1, ...values);
    const x = year => 65 + 650 * (year - years[0]) / (years.at(-1) - years[0]);
    const y = value => 230 - 200 * (value - min) / (max - min);
    const ticks = Array.from({length: 5}, (_, i) => min + i * (max - min) / 4);
    const grid = ticks.map(value => `<path d="M65 ${y(value)} H715" stroke="#536175"/><text x="58" y="${y(value) + 4}" text-anchor="end">${value.toFixed(1)}</text>`).join('');
    const lines = countries.map(([code], i) => {
      let penDown = false;
      const path = series.countries[code].map(([year, value]) => {
        if (value === null) {
          penDown = false;
          return '';
        }
        const command = penDown ? 'L' : 'M';
        penDown = true;
        return `${command}${x(year)} ${y(value)}`;
      }).join(' ');
      return `<path d="${path}" fill="none" stroke="${colors[i]}" stroke-width="3"/>`;
    }).join('');
    const labels = [2008, 2012, 2016, 2020, 2025].map(year =>
      `<text x="${x(year)}" y="256" text-anchor="middle">${year}</text>`).join('');
    document.querySelector('#chart').innerHTML =
      `<svg viewBox="0 0 750 275" role="img" aria-label="${series.label}, annual country series. Exact values are in the chart data table." fill="#f4f1eb" font-size="16">${grid}${lines}${labels}</svg>`;
    document.querySelector('#legend').innerHTML = countries.map(([, country], i) =>
      `<span style="color:${colors[i]}">● ${country}</span>`).join(' · ');
    document.querySelector('#history').innerHTML = `<caption>${series.label}</caption><thead><tr><th scope="col">Year</th>${countries.map(([, country]) => `<th scope="col">${country}</th>`).join('')}</tr></thead><tbody>${years.map((year, i) =>
      `<tr><th scope="row">${year}</th>${countries.map(([code]) => `<td>${fmt(series.countries[code][i][1])}</td>`).join('')}</tr>`).join('')}</tbody>`;
    statusLine.textContent = series.label;
  }
  select.addEventListener('change', draw);
  draw();
}

fetch('observations.json').then(response => {
  if (!response.ok) throw new Error('Dataset unavailable');
  return response.json();
}).then(render).catch(() => {
  statusLine.textContent = 'The chart data could not be loaded. Download the CSV in Methods and Data.';
});
