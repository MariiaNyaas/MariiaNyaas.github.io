"""Reproduce the staged 2025 extracts from the source files in the register."""
import csv
import json
import math
import sys
from pathlib import Path

from openpyxl import load_workbook

OUT = Path(__file__).resolve().parent
MARKETS = ('DNK', 'FIN', 'NOR', 'SWE')
INDICATORS = ('AQ12_CFSI_PT', 'FSI15_CFSI_PT', 'FSI688_CFSI_PT', 'ROA_CFSI_PT')
QUARTERS = tuple(f'2025-Q{q}' for q in range(1, 5))


def write_rows(name, fields, rows):
    with (OUT / name).open('w', encoding='utf-8', newline='') as file:
        writer = csv.writer(file, lineterminator='\n')
        writer.writerow(fields)
        writer.writerows(rows)


def extract_fsi(path):
    data = json.loads(path.read_text())['data']
    dataset, = data['dataSets']
    dimensions = data['structures'][dataset['structure']]['dimensions']
    assert [dim['id'] for dim in dimensions['series']] == [
        'COUNTRY', 'SECTOR', 'INDICATOR', 'FREQUENCY']
    time, = dimensions['observation']
    assert time['id'] == 'TIME_PERIOD'
    assert {period['value'] for period in time['values']} <= set(QUARTERS)
    observed = {}
    for series_key, series in dataset['series'].items():
        country, sector, indicator, frequency = (
            dim['values'][int(index)]['id']
            for dim, index in zip(dimensions['series'], series_key.split(':'), strict=True))
        assert country in MARKETS and indicator in INDICATORS
        assert sector == 'S12CFSI' and frequency == 'Q'
        for position, cell in series['observations'].items():
            key = country, indicator, time['values'][int(position)]['value']
            assert key not in observed and math.isfinite(float(cell[0]))
            observed[key] = cell[0]
    write_rows('imf-fsic-2025.csv', ('country', 'sector', 'indicator', 'quarter', 'percent'),
               ((c, 'S12CFSI', i, q, observed.get((c, i, q)))
                for c in MARKETS for i in INDICATORS for q in QUARTERS))
    print('IMF reported slots:', len(observed), 'of', len(MARKETS)*len(INDICATORS)*len(QUARTERS))
    for country in MARKETS:
        print(country, {indicator: [q for q in QUARTERS if (country, indicator, q) not in observed]
                        for indicator in INDICATORS})


def extract_cr9(path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    sheet = workbook['EU CR9']
    approach = exposure_class = None
    rows = []
    matched = 0
    discrepancies = []
    for number, (_, label, band, obligors, defaults, observed, weighted, mean, historical) in enumerate(sheet.values, 1):
        if label in ('A-IRB', 'F-IRB') and band == 'PD range':
            approach = label
        if label == 'a' and band == 'b':
            assert (obligors, defaults, observed, weighted, mean, historical) == tuple('cdefgh')
            exposure_class = None
            continue
        if approach and exposure_class is None and label and band is None and obligors is None:
            if label.startswith('31 Dec'):
                assert label == '31 Dec 2025, SEK m'
            elif label != approach:
                exposure_class = ' '.join(label.split())
        if not isinstance(band, str) or not band.lstrip()[:1].isdigit():
            continue
        assert approach and exposure_class
        level = 'sub_band' if band != band.lstrip() else 'band'
        assert all(value is None or isinstance(value, int) and value >= 0 for value in (obligors, defaults))
        assert all(value is None or 0 <= value <= 100 for value in (observed, weighted, mean, historical))
        if obligors and defaults is not None and observed is not None:
            if abs(100 * defaults / obligors - observed) <= 0.000050001:
                matched += 1
            else:
                discrepancies.append(number)
        rows.append((number, approach, exposure_class, level, band.strip(), obligors, defaults,
                     observed, weighted, mean, historical))
    workbook.close()
    assert len({(r[1], r[2]) for r in rows}) == 15
    write_rows('seb-eu-cr9-2025.csv',
               ('worksheet_row', 'approach', 'exposure_class', 'band_level', 'pd_band_percent',
                'previous_year_obligors', 'defaulted_during_year', 'observed_default_rate_percent',
                'exposure_weighted_pd_percent', 'average_pd_percent', 'historical_default_rate_percent'), rows)
    print('SEB extracted rows:', len(rows), 'matched rounded default rate:', matched,
          'unreconciled worksheet rows:', discrepancies)


if __name__ == '__main__':
    extract_fsi(Path(sys.argv[1]))
    extract_cr9(Path(sys.argv[2]))
