"""Create an explicitly synthetic, reproducible one-year IRB validation dataset."""
import json
import random
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED = 20261204
COUNT = 6000
PD = (.004, .008, .015, .025, .045, .075, .13, .23)
DTI = ('Below 2x', '2x to below 4x', '4x or more')
DTI_ODDS = (.65, 1.0, 1.7)
COHORTS = {
    'reference': {'grade_weights': (20, 20, 18, 15, 12, 8, 5, 2),
                  'dti_weights': (40, 45, 15), 'macro_odds': 1.0},
    'monitoring': {'grade_weights': (12, 16, 18, 17, 15, 11, 7, 4),
                   'dti_weights': (25, 45, 30), 'macro_odds': 1.5},
}


def odds_adjust(p, multiplier):
    return p * multiplier / (1 - p + p * multiplier)


rng = random.Random(SEED)
records = []
for cohort, specification in COHORTS.items():
    groups = defaultdict(lambda: [0, 0])
    for _ in range(COUNT):
        grade = rng.choices(range(8), weights=specification['grade_weights'])[0]
        dti = rng.choices(range(3), weights=specification['dti_weights'])[0]
        true_pd = odds_adjust(PD[grade], DTI_ODDS[dti] * specification['macro_odds'])
        groups[grade, dti][0] += 1
        groups[grade, dti][1] += rng.random() < true_pd
    for (grade, dti), (obligors, defaults) in sorted(groups.items()):
        base_pd = PD[grade]
        macro_odds = specification['macro_odds']
        records.append({
            'cohort': cohort, 'grade': grade + 1, 'dti': DTI[dti],
            'obligors': obligors, 'defaults': defaults,
            'pd': {'ttc': base_pd, 'pit': odds_adjust(base_pd, macro_odds),
                   'challenger': odds_adjust(base_pd, macro_odds * DTI_ODDS[dti])},
            'lgd': .25 + .035 * grade + .025 * dti,
            'ead': obligors * (90000 + 15000 * grade + 25000 * dti),
        })

assert all(sum(row['obligors'] for row in records if row['cohort'] == c) == COUNT for c in COHORTS)
output = {'synthetic': True, 'seed': SEED, 'cohorts': COHORTS, 'grade_pd': PD,
          'dti_odds': dict(zip(DTI, DTI_ODDS)), 'rows': records}
(ROOT / 'irb-synthetic.json').write_text(json.dumps(output, indent=2, allow_nan=False) + '\n')
