"""Check staged CR9 arithmetic and reconcile its A-IRB total to the official PDF."""

import argparse
import csv
import re
from decimal import Decimal
from pathlib import Path
from subprocess import check_output

RATE = 'observed_default_rate_percent'
OBLIGORS = 'previous_year_obligors'
DEFAULTS = 'defaulted_during_year'
TOLERANCE = Decimal('0.00005')


def band_bounds(label):
    assert re.fullmatch(r'\d+\.\d+(?: to < ?\d+\.\d+| \(Default\))', label)
    return tuple(map(Decimal, re.findall(r'\d+\.\d+', label)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pdf', type=Path, help='SEB 2025 Pillar 3 PDF in the execution register')
    args = parser.parse_args()
    with Path(__file__).with_name('seb-eu-cr9-2025.csv').open(newline='') as stream:
        rows = list(csv.DictReader(stream))
    total = [r for r in rows if r['approach'] == 'A-IRB' and r['exposure_class'] == 'TOTAL']
    pdf = check_output(['pdftotext', '-layout', str(args.pdf), '-'], text=True)
    lines = pdf.splitlines()
    start = next(i for i, line in enumerate(lines) if '1,298,327' in line and 'TOTAL' in line)
    pdf_rows = [re.split(r'\s{2,}', line.strip())[-7:] for line in lines[start:start + 18]
                if re.search(r'\d\.\d{2}$', line)]
    for row, pdf_row in zip(total, pdf_rows, strict=True):
        assert band_bounds(row['pd_band_percent']) == band_bounds(pdf_row[0])
        assert int(row[OBLIGORS]) == int(pdf_row[1].replace(',', ''))
        assert int(row[DEFAULTS] or 0) == int(pdf_row[2].replace(',', ''))
        assert abs(Decimal(row[RATE] or 0) - Decimal(pdf_row[3])) <= Decimal('0.005')

    checked = [r for r in rows if r[RATE] and r[DEFAULTS] and int(r[OBLIGORS] or 0) > 0]
    class_rows = [r for r in checked if r['exposure_class'] != 'TOTAL' and r['average_pd_percent']]
    mismatches = [int(r['worksheet_row']) for r in checked
                  if abs(Decimal(r[RATE]) - 100 * Decimal(r[DEFAULTS]) / Decimal(r[OBLIGORS]))
                  > TOLERANCE]
    assert len(rows) == 255 and len(total) == 17 and len(checked) == 80
    assert mismatches == list(range(142, 157))
    assert len(class_rows) == 54
    assert all(int(r['worksheet_row']) not in mismatches for r in class_rows)
    print(f'PDF/XLSX A-IRB total rows matched: {len(total)}')
    print(f'Count-rate arithmetic: {len(checked) - len(mismatches)}/{len(checked)} matched')
    print('Unreconciled A-IRB total worksheet rows:', mismatches)
    print('Class-level rows with reconciled rate and reported average PD:', len(class_rows))
    for approach in ('A-IRB', 'F-IRB'):
        for level in ('band', 'sub_band'):
            print(approach, level, sum(r['approach'] == approach and r['band_level'] == level
                                       for r in class_rows))


if __name__ == '__main__':
    main()
