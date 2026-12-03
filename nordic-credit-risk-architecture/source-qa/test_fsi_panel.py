"""Reconcile quarterly panel data against official SDMX and exercise its controls."""
import argparse
import csv
import json
import os
from decimal import Decimal
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
QA = ROOT / 'source-qa'
MARKETS = {'DNK': 'Denmark', 'FIN': 'Finland', 'NOR': 'Norway', 'SWE': 'Sweden'}
INDICATORS = ('AQ12_CFSI_PT', 'FSI15_CFSI_PT', 'FSI688_CFSI_PT', 'ROA_CFSI_PT')
QUARTERS = [f'2025-Q{i}' for i in range(1, 5)]


def read_sdmx(path):
    document = json.loads(path.read_text())['data']
    dataset, = document['dataSets']
    structure = document['structures'][dataset['structure']]
    dims = structure['dimensions']['series']
    periods = structure['dimensions']['observation'][0]['values']
    assert [d['id'] for d in dims] == ['COUNTRY', 'SECTOR', 'INDICATOR', 'FREQUENCY']
    observations = {}
    for key, series in dataset['series'].items():
        country, sector, indicator, frequency = [dim['values'][int(index)]['id']
                                                for dim, index in zip(dims, key.split(':'), strict=True)]
        assert country in MARKETS and indicator in INDICATORS and sector == 'S12CFSI' and frequency == 'Q'
        for index, raw in series['observations'].items():
            quarter = periods[int(index)]['value']
            identity = country, indicator, quarter
            assert quarter in QUARTERS and identity not in observations
            observations[identity] = Decimal(str(raw[0]))
    return observations


def check_display(cell, expected):
    if expected is None:
        assert cell == '—', cell
    else:
        assert abs(Decimal(cell) - expected) <= Decimal('0.000050001'), (cell, expected)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--fresh', type=Path, help='Optional fresh official FSIC query response')
    args = ap.parse_args()
    values = read_sdmx(QA / 'imf-fsic-2025.sdmx.json')
    assert len(values) == 58
    if args.fresh:
        assert values == read_sdmx(args.fresh)
    with (QA / 'imf-fsic-2025.csv').open(newline='') as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == 64
    assert len({(r['country'], r['indicator'], r['quarter']) for r in rows}) == 64
    for r in rows:
        assert values.get((r['country'], r['indicator'], r['quarter'])) == (
            Decimal(r['percent']) if r['percent'] else None)
    with (QA / 'imf-fsi-metadata-2025.csv').open(newline='') as stream:
        metadata = {(r['country'], r['indicator']): r for r in csv.DictReader(stream)}
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=ROOT))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
            page = browser.new_page(viewport={'width': 1280, 'height': 900})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.locator('#fsi-controls').wait_for(state='visible')
            configurations = 0
            for market in MARKETS:
                page.locator('#market').select_option(market)
                for peer in MARKETS:
                    if peer == market:
                        continue
                    page.locator('#peer').select_option(peer)
                    page.locator('#fsi-controls').wait_for(state='visible')
                    for indicator in INDICATORS:
                        page.locator('#fsi-indicator').select_option(indicator)
                        rows = page.locator('#fsi-values tbody tr').all()
                        assert len(rows) == 4
                        for i, row in enumerate(rows):
                            cells = row.locator('th,td').all_text_contents()
                            assert cells[0] == QUARTERS[i]
                            for j, country in enumerate((market, peer)):
                                current = values.get((country, indicator, QUARTERS[i]))
                                previous = values.get((country, indicator, QUARTERS[i-1])) if i else None
                                check_display(cells[1+2*j], current)
                                check_display(cells[2+2*j], current - previous
                                              if current is not None and previous is not None else None)
                        expected_points, expected_segments = 0, 0
                        for i, country in enumerate((market, peer)):
                            series = [values.get((country, indicator, q)) for q in QUARTERS]
                            count = sum(value is not None for value in series)
                            assert f'{MARKETS[country]}: {count}/4' in page.locator('#fsi-coverage').inner_text()
                            expected_points += count
                            expected_segments += sum(a is not None and b is not None
                                                     for a, b in zip(series, series[1:]))
                            meta = metadata[country, indicator]
                            fields = ('consolidation_basis', 'definition', 'intragroup_adjustments', 'accounting_standards')
                            expected = [MARKETS[country], f"{meta['metadata_months']}/12",
                                        *[meta[f] or '—' for f in fields]]
                            assert page.locator('#fsi-metadata tbody tr').nth(i).locator('th,td').all_text_contents() == expected
                            actual_quarters = page.locator(f'.fsi-point[data-country="{country}"]').evaluate_all(
                                '(nodes) => nodes.map(n => n.dataset.quarter)')
                            assert actual_quarters == [q for q, v in zip(QUARTERS, series) if v is not None]
                        assert page.locator('.fsi-point').count() == expected_points
                        assert page.locator('.fsi-segment').count() == expected_segments
                        configurations += 1
            assert configurations == 48
            for module in range(12):
                page.locator(f'[data-module="{module}"]').click()
                if module in (0, 1, 5, 7, 9, 11):
                    page.locator('#fsi-controls').wait_for(state='visible')
                    assert page.locator('#fsi-values tbody tr').count() == 4
                else:
                    assert page.locator('.fsi-panel').count() == 0
            page.locator('#end').select_option('2020')
            page.locator('#fsi-controls').wait_for(state='visible')
            assert page.locator('#fsi-values tbody th').all_text_contents() == QUARTERS
            page.set_viewport_size({'width': 390, 'height': 844})
            for module in (0, 1, 5, 7, 9, 11):
                page.locator(f'[data-module="{module}"]').click()
                page.locator('#fsi-controls').wait_for(state='visible')
                assert page.locator('body').evaluate('e => e.scrollWidth <= window.innerWidth')
            assert not errors, errors
            print('FSI QA: 64 slots, 58 observations, 48 market/indicator combinations, '
                  'all source values/changes/coverage/metadata and chart gaps, six modules, '
                  'fixed quarterly period, 390px viewport; no page errors')
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()
