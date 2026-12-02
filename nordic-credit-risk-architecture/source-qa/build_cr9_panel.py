"""Prepare a reproducible class-level CR9 panel dataset from the staged source."""
import csv
import json
from decimal import Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent
FIELDS = (
    'previous_year_obligors', 'defaulted_during_year',
    'observed_default_rate_percent', 'exposure_weighted_pd_percent',
    'average_pd_percent', 'historical_default_rate_percent',
)
with (HERE / 'seb-eu-cr9-2025.csv').open(newline='') as stream:
    source = list(csv.DictReader(stream))

rows = []
for raw in source:
    row = {key: raw[key] for key in ('approach', 'exposure_class', 'band_level', 'pd_band_percent')}
    row['worksheet_row'] = int(raw['worksheet_row'])
    for key in FIELDS:
        value = raw[key]
        row[key] = None if value == '' else int(value) if key in FIELDS[:2] else float(value)
    n, d, reported, _, average_pd, _ = (row[key] for key in FIELDS)
    ratio = None if not n or d is None else Decimal(d) * 100 / Decimal(n)
    row['count_rate_percent'] = None if ratio is None else float(ratio)
    row['eligible'] = (
        row['exposure_class'] != 'TOTAL' and
        ratio is not None and reported is not None and average_pd is not None and
        abs(ratio - Decimal(raw['observed_default_rate_percent'])) <= Decimal('0.00005')
    )
    rows.append(row)

assert len(rows) == 255
assert sum(row['eligible'] for row in rows) == 54
assert sum(row['eligible'] and row['band_level'] == 'band' for row in rows) == 25
(HERE.parent / 'cr9-2025.json').write_text(json.dumps(rows, indent=2, allow_nan=False) + '\n')
