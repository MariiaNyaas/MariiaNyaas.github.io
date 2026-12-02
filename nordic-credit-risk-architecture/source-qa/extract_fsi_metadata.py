"""Summarise official monthly IMF metadata for the quarterly FSIC series."""
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
markets = ('DNK', 'FIN', 'NOR', 'SWE')
indicators = ('AQ12_CFSI_PT', 'FSI15_CFSI_PT', 'FSI688_CFSI_PT', 'ROA_CFSI_PT')
months = {f'2025-M{m:02d}' for m in range(1, 13)}
data = json.loads((HERE / 'imf-fsi-metadata-2025.sdmx.json').read_text())['data']
dataset, = data['dataSets']
structure = data['structures'][dataset['structure']]
dimensions = structure['dimensions']['series']
assert [dimension['id'] for dimension in dimensions] == ['COUNTRY', 'INDICATOR', 'FREQUENCY']
measures = [measure['id'] for measure in structure['measures']['observation']]
assert measures == ['DEFINITION', 'CONSOLIDATION_BASIS', 'INTRAGROUP_ADJUSTMENTS', 'ACCOUNTING_STANDARDS']
periods = structure['dimensions']['observation'][0]['values']

observed = {}
for key, series in dataset['series'].items():
    country, indicator, frequency = [
        dim['values'][int(index)]['id']
        for dim, index in zip(dimensions, key.split(':'), strict=True)
    ]
    assert country in markets and indicator in indicators and frequency == 'M'
    values = {periods[int(index)]['value']: tuple(value) for index, value in series['observations'].items()}
    assert set(values) == months
    assert len(set(values.values())) == 1
    assert (country, indicator) not in observed
    observed[country, indicator] = next(iter(values.values()))

with (HERE / 'imf-fsi-metadata-2025.csv').open('w', newline='') as stream:
    writer = csv.writer(stream, lineterminator='\n')
    writer.writerow(['country', 'indicator', 'metadata_months', *[m.lower() for m in measures]])
    for country in markets:
        for indicator in indicators:
            value = observed.get((country, indicator))
            writer.writerow([country, indicator, 12 if value is not None else 0, *(value or (None,) * 4)])

assert len(observed) == 12
assert all((country, 'FSI15_CFSI_PT') not in observed for country in markets)
print(f'Metadata: {len(observed)}/16 country/indicator pairs, {12 * len(observed)} monthly records; four CET1 pairs absent')
