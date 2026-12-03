"""Build the quarterly FSI panel from the retained official data and metadata."""
import csv
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
COUNTRIES = {'DNK': 'Denmark', 'FIN': 'Finland', 'NOR': 'Norway', 'SWE': 'Sweden'}
INDICATORS = {
    'AQ12_CFSI_PT': 'Nonperforming loans / total gross loans',
    'FSI15_CFSI_PT': 'Common equity Tier 1 capital / risk-weighted assets',
    'FSI688_CFSI_PT': 'Regulatory capital / risk-weighted assets',
    'ROA_CFSI_PT': 'Return on assets',
}
QUARTERS = [f'2025-Q{q}' for q in range(1, 5)]

with (HERE / 'imf-fsic-2025.csv').open(newline='') as stream:
    rows = list(csv.DictReader(stream))
with (HERE / 'imf-fsi-metadata-2025.csv').open(newline='') as stream:
    metadata_rows = list(csv.DictReader(stream))

values = {}
for row in rows:
    key = row['country'], row['indicator'], row['quarter']
    assert row['sector'] == 'S12CFSI' and key not in values
    value = float(row['percent']) if row['percent'] else None
    assert value is None or math.isfinite(value)
    values[key] = value

metadata = {(row['country'], row['indicator']): row for row in metadata_rows}
assert len(metadata) == len(metadata_rows) == 16
assert set(values) == {(country, indicator, quarter) for country in COUNTRIES
                       for indicator in INDICATORS for quarter in QUARTERS}
assert sum(value is not None for value in values.values()) == 58
series = {}
for indicator, label in INDICATORS.items():
    countries = {}
    for country in COUNTRIES:
        info = metadata[country, indicator]
        countries[country] = {
            'values': [values[country, indicator, quarter] for quarter in QUARTERS],
            'metadata': {'months': int(info['metadata_months']),
                         **{key: info[key] or None for key in (
                             'definition', 'consolidation_basis',
                             'intragroup_adjustments', 'accounting_standards')}},
        }
    series[indicator] = {'label': label, 'countries': countries}
output = {'flow': 'IMF.STA:FSIC(13.0.1)', 'sector': 'S12CFSI', 'frequency': 'Q',
          'unit': 'percent', 'scale': 0, 'countries': COUNTRIES, 'quarters': QUARTERS,
          'series': series}
(HERE.parent / 'fsi-2025.json').write_text(json.dumps(output, indent=2, allow_nan=False) + '\n')
