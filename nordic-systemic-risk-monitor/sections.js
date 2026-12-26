(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const put = (id, value) => { el(id).textContent = value; };
  const fmt = (n, decimals = 1) => Number.isFinite(n) ? n.toFixed(decimals) : '—';
  const scoreText = s => Number.isFinite(s) ? fmt(s) + ' / 100' : 'N/A';
  const label = {
    unemployment:'Unemployment', inflation:'CPI inflation', gdp:'GDP growth',
    credit:'Private credit / GDP', npl:'Bank non-performing loans', capital:'Bank capital / assets'
  };
  const presets = {
    base: [100, 75, 8], adverse: [200, 175, 14], severe: [350, 300, 22]
  };
  let records, selected, onChange, refresh, model, container;
  const date = value => {
    const d = new Date(value || '');
    return Number.isFinite(d.getTime())
      ? d.toLocaleString('en-GB', {timeZone:'UTC', day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'}) + ' UTC'
      : 'unavailable';
  };
  function track(id, text) {
    const control = el(id);
    control.style.setProperty('--pct', 100 * (control.value - control.min) / (control.max - control.min) + '%');
    control.setAttribute('aria-valuetext', text);
  }
  const bar = score => Number.isFinite(score)
    ? '<span class="mx-bar" aria-hidden="true"><span style="width:' + model.clamp(score) + '%"></span></span>'
    : '<span class="mx-bar mx-missing" aria-hidden="true"></span>';

  function renderData(metadata) {
    const {COUNTRIES, FACTORS, composite} = model;
    const total = COUNTRIES.length * FACTORS.length;
    const available = COUNTRIES.reduce((n, [code]) => n + composite(records[code]).n, 0);
    const status = String(metadata.status || 'unknown').replaceAll('_', ' ');
    const mode = (metadata.fallback || metadata.embedded) ? 'Saved snapshot' : 'Published data';
    put('mx-stamp', mode + ' · World Bank API · Source check ' + date(metadata.checked_at) + ' · ' + available + '/' + total + ' observations available');
    put('mx-provenance', 'Source status · ' + status + ' · Last successful retrieval ' + date(metadata.last_success) +
      (Number(metadata.failed_series) > 0 ? '. ' + metadata.failed_series + ' series failed to refresh. Previous values may be shown.' : '.'));
    el('mx-cards').innerHTML = COUNTRIES.map(([code, name, flag]) => {
      const {n, score} = composite(records[code]);
      return '<button type="button" class="mx-card" data-mx-code="' + code + '">' +
        '<span class="mx-label"><span aria-hidden="true">' + flag + '</span> ' + name + '</span>' +
        '<span class="mx-number">' + (score == null ? 'N/A' : fmt(score) + '<span class="mx-small"> / 100</span>') + '</span>' +
        bar(score) + '<span class="mx-small">' + n + '/6 factors' + (score == null ? ' · Insufficient data' : '') + '</span></button>';
    }).join('');
    const columns = FACTORS.map(([, indicator, title]) =>
      '<th scope="col"><a href="https://data.worldbank.org/indicator/' + encodeURIComponent(indicator) +
      '" title="' + indicator + '" target="_blank" rel="noopener">' + title + '</a></th>').join('');
    const rows = COUNTRIES.map(([code, name, flag]) => {
      const r = records[code] || {};
      const cells = FACTORS.map(([key]) => {
        const obs = r[key];
        const year = String(obs?.year || '');
        return '<td>' + fmt(obs?.value, 2) + '<small>' + (/^\d{4}$/.test(year) && Number.isFinite(obs?.value) ? year : '—') + '</small></td>';
      }).join('');
      return '<tr id="mx-row-' + code + '"><th scope="row"><span aria-hidden="true">' + flag + '</span> ' + name + '</th>' +
        cells + '<td>' + composite(r).n + '/6</td></tr>';
    }).join('');
    el('mx-table').innerHTML = '<thead><tr><th scope="col">Market</th>' + columns +
      '<th scope="col">Coverage</th></tr></thead><tbody>' + rows + '</tbody>';
  }

  function renderLens() {
    const lens = el('radar-factor').value;
    const keys = lens === 'macro' ? ['unemployment','inflation','gdp'] :
      lens === 'bank' ? ['credit','npl','capital'] : model.FACTORS.map(([k]) => k);
    const values = keys.map(key => {
      const obs = records[selected]?.[key];
      return {key, year: Number(obs?.year) || null, score: model.factorScore(key, obs?.value)};
    });
    const valid = values.filter(v => Number.isFinite(v.score));
    const enough = valid.length >= Math.ceil(keys.length * 2 / 3);
    const average = enough ? valid.reduce((n, v) => n + v.score, 0) / valid.length : null;
    const driver = enough ? [...valid].sort((a,b) => b.score - a.score)[0] : null;
    const years = valid.map(v => v.year).filter(Number.isFinite);
    const minYear = Math.min(...years), maxYear = Math.max(...years);
    put('radar-score', scoreText(average));
    put('radar-coverage', valid.length + '/' + keys.length + ' observed factors' + (enough ? '' : ' · Insufficient coverage'));
    put('radar-driver', driver ? label[driver.key] : 'N/A');
    put('radar-driver-note', driver ? 'Directional score ' + scoreText(driver.score) : 'Insufficient observations');
    put('radar-vintage', years.length ? (minYear === maxYear ? minYear : minYear + '–' + maxYear) : 'N/A');
    el('factor-bars').innerHTML = values.map(v => '<div class="mx-rank' + (v === driver ? ' mx-driver' : '') + '"><span>' +
      label[v.key] + '</span>' + bar(v.score) + '<span>' + fmt(v.score) + '</span></div>').join('');
  }

  function renderStress() {
    const u = +el('mx-u').value, i = +el('mx-i').value, c = +el('mx-c').value;
    for (const [id, text] of [['mx-u', '+' + fmt(u, 2) + ' pp'], ['mx-i', '+' + fmt(i, 2) + ' pp'], ['mx-c', c + '%']]) {
      put(id + 'out', text);
      track(id, text);
    }
    const r = records[selected] || {};
    const stressed = {...r};
    for (const [key, shock] of [['unemployment',u],['inflation',i]]) {
      if (Number.isFinite(r[key]?.value)) stressed[key] = {...r[key], value: r[key].value + shock};
    }
    const before = model.composite(r), after = model.composite(stressed);
    const change = before.score == null || after.score == null ? 'unavailable' : fmt(after.score - before.score) + ' index points';
    put('mx-stress-market', el('mx-country').selectedOptions[0].textContent + ' · Scenario score');
    put('mx-stress', scoreText(after.score));
    put('mx-stressnote', 'Baseline ' + fmt(before.score) + ' · Change ' + change + ' · ' + after.n + '/6 factors available.');
    put('mx-flownote', 'A ' + c + '% contraction in lending flows is a separate assumption. The index keeps the existing stock of credit unchanged.');
  }

  function renderALM() {
    const value = key => Math.max(0, Number(el('alm-' + key).value) || 0);
    const assets = value('assets'), liabilities = value('liab');
    const assetBeta = value('asset-beta') / 100, liabilityBeta = value('liab-beta') / 100;
    const rate = +el('alm-rate').value, spread = value('spread');
    const wholesale = Math.min(1, value('wholesale') / 100), rollover = Math.min(1, value('rollover') / 100);
    const nii = (assets * assetBeta - liabilities * liabilityBeta) * rate / 10000;
    const rateText = (rate >= 0 ? '+' : '') + rate + ' bp';
    const spreadText = '+' + spread + ' bp';
    put('alm-nii', (nii >= 0 ? '+' : '') + fmt(nii, 3));
    put('alm-cost', fmt(liabilities * wholesale * spread / 10000, 3));
    put('alm-buffer', fmt(value('liquidity') - value('outflow'), 2));
    put('alm-roll', fmt(liabilities * wholesale * rollover, 2));
    put('alm-rate-out', rateText);
    put('alm-spread-out', spreadText);
    track('alm-rate', rateText);
    track('alm-spread', spreadText);
  }

  function applyPreset(name) {
    if (presets[name]) {
      const [rate, spread, outflow] = presets[name];
      el('alm-rate').value = rate;
      el('alm-spread').value = spread;
      el('alm-outflow').value = outflow;
    }
    container.querySelectorAll('[data-scenario]').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.scenario === name)));
    renderALM();
  }

  function sync({selected: code, u, i}) {
    if (!container) return;
    const marketChanged = selected !== code;
    selected = code;
    el('mx-country').value = code;
    el('radar-country').value = code;
    if (u != null) el('mx-u').value = u;
    if (i != null) el('mx-i').value = i;
    if (marketChanged) {
      container.querySelectorAll('[data-mx-code]').forEach(button => {
        const active = button.dataset.mxCode === code;
        button.setAttribute('aria-pressed', String(active));
        el('mx-row-' + button.dataset.mxCode).classList.toggle('mx-active', active);
      });
      renderLens();
    }
    renderStress();
  }

  function change(code) {
    const state = {selected:code, u:+el('mx-u').value, i:+el('mx-i').value};
    sync(state);
    onChange(state);
  }

  function connect() {
    container = el('monitor-sections');
    for (const id of ['mx-country','radar-country']) {
      for (const [code, name] of model.COUNTRIES) el(id).add(new Option(name, code));
      el(id).addEventListener('change', event => change(event.target.value));
    }
    el('mx-cards').addEventListener('click', event => {
      const card = event.target.closest('[data-mx-code]');
      if (card) change(card.dataset.mxCode);
    });
    el('radar-factor').addEventListener('change', renderLens);
    for (const id of ['mx-u', 'mx-i']) el(id).addEventListener('input', () => change(selected));
    el('mx-c').addEventListener('input', renderStress);
    container.querySelectorAll('input[id^="alm-"]').forEach(input => input.addEventListener('input', () => applyPreset(null)));
    container.querySelectorAll('[data-scenario]').forEach(btn => btn.addEventListener('click', () => applyPreset(btn.dataset.scenario)));
    el('mx-refresh').addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = 'Checking data…';
      try { await refresh(); }
      catch { put('mx-stamp', 'Refresh unavailable. The last displayed observations remain in use.'); }
      finally { button.disabled = false; button.textContent = 'Refresh displayed data'; }
    });
    renderALM();
  }

  function draw(state) {
    model = window.NordicModel;
    records = state.records;
    onChange = state.onChange;
    refresh = state.refresh;
    if (!container) connect();
    renderData(state.metadata || {});
    selected = null;
    sync(state);
  }
  window.MonitorSections = {draw, sync};
})();
