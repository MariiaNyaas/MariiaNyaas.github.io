"""Exercise all CR9 class/band selections in Chromium against the staging CSV."""
import csv
import os
from decimal import Decimal
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


def eligible(row):
    if not row['previous_year_obligors'] or not row['defaulted_during_year']:
        return False
    if not row['observed_default_rate_percent'] or not row['average_pd_percent']:
        return False
    n = Decimal(row['previous_year_obligors'])
    return n > 0 and abs(100 * Decimal(row['defaulted_during_year']) / n -
                         Decimal(row['observed_default_rate_percent'])) <= Decimal('0.00005')


def main():
    with (ROOT / 'source-qa/seb-eu-cr9-2025.csv').open(newline='') as stream:
        rows = [row for row in csv.DictReader(stream) if row['exposure_class'] != 'TOTAL']
    classes = sorted({f"{row['approach']} · {row['exposure_class']}" for row in rows})
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=ROOT))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
            page = browser.new_page(viewport={'width': 1280, 'height': 900})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.locator('[data-module="5"]').click()
            page.locator('#cr9-controls').wait_for(state='visible')
            assert sorted(page.locator('#cr9-class option').evaluate_all('(opts) => opts.map(o => o.value)')) == classes
            comparisons = configurations = 0
            for label in classes:
                page.locator('#cr9-class').select_option(label)
                for level in ('band', 'sub_band'):
                    page.locator('#cr9-level').select_option(level)
                    expected = [row for row in rows if f"{row['approach']} · {row['exposure_class']}" == label
                                and row['band_level'] == level]
                    included = [row for row in expected if eligible(row)]
                    rendered = page.locator('#cr9-table tbody tr')
                    assert rendered.count() == len(expected)
                    assert page.locator('.cr9-bar').count() == len(included)
                    assert page.locator('#cr9-coverage').inner_text().startswith(f'{len(included)} of {len(expected)}')
                    for row, tr in zip(expected, rendered.all(), strict=True):
                        assert tr.get_attribute('data-worksheet-row') == row['worksheet_row']
                        cells = tr.locator('th, td').all_text_contents()
                        assert cells[0] == row['pd_band_percent']
                        assert cells[1].replace(',', '') == (row['previous_year_obligors'] or '—')
                        assert cells[2].replace(',', '') == (row['defaulted_during_year'] or '—')
                        for i, field in enumerate(('observed_default_rate_percent', 'average_pd_percent'), 3):
                            raw = row[field]
                            assert cells[i] == '—' if not raw else Decimal(cells[i]) == Decimal(raw)
                        n = Decimal(row['previous_year_obligors'] or 0)
                        if n and row['defaulted_during_year']:
                            ratio = 100 * Decimal(row['defaulted_during_year']) / n
                            assert abs(Decimal(cells[5]) - ratio) <= Decimal('0.00005')
                        else:
                            assert cells[5] == '—'
                        if eligible(row):
                            assert cells[-1] == 'Included'
                            assert abs(Decimal(cells[6]) - (
                                Decimal(row['observed_default_rate_percent']) - Decimal(row['average_pd_percent']))) <= Decimal('0.00005')
                        else:
                            assert cells[-1] == 'Omitted' and cells[6] == '—'
                    configurations += 1
                    comparisons += len(included)
            assert comparisons == 54
            assert configurations == 26
            chosen = page.locator('#cr9-class').input_value()
            for module in range(12):
                page.locator(f'[data-module="{module}"]').click()
                assert page.locator('#title').inner_text().strip()
                assert 'could not be loaded' not in page.locator('#status').inner_text()
            page.locator('[data-module="0"]').click()
            assert page.locator('.cr9-panel').count() == 0
            page.locator('[data-module="5"]').click()
            page.locator('#cr9-controls').wait_for(state='visible')
            assert page.locator('#cr9-class').input_value() == chosen
            assert page.locator('#cr9-level').input_value() == 'sub_band'
            page.set_viewport_size({'width': 390, 'height': 844})
            assert page.locator('body').evaluate('e => e.scrollWidth <= window.innerWidth')
            assert not errors, errors
            print(f'CR9 browser QA: {configurations} selections, {comparisons} eligible comparisons, '
                  '12-module navigation smoke test and 390px viewport; no page errors')
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()
