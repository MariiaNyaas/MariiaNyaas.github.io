"""Independently validate the synthetic browser diagnostics with sklearn and SciPy."""
import json
import math
import os
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

import numpy as np
from playwright.sync_api import sync_playwright
from scipy.stats import binomtest
from sklearn.metrics import brier_score_loss, roc_auc_score, roc_curve

ROOT = Path(__file__).resolve().parent.parent
MODELS = ('ttc', 'pit', 'challenger')


def expected(rows, model):
    actual = np.concatenate([np.array([1] * row['defaults'] +
        [0] * (row['obligors'] - row['defaults'])) for row in rows])
    scores = np.concatenate([np.full(row['obligors'], row['pd'][model]) for row in rows])
    fpr, tpr, _ = roc_curve(actual, scores, drop_intermediate=False)
    auc = roc_auc_score(actual, scores)
    ead = sum(row['ead'] for row in rows)
    return {
        'n': len(actual), 'defaults': int(actual.sum()), 'expected': float(scores.sum()),
        'auc': auc, 'gini': 2 * auc - 1, 'ks': max(abs(tpr - fpr)),
        'brier': brier_score_loss(actual, scores), 'oe': actual.sum() / scores.sum(),
        'weightedLGD': 100 * sum(row['ead'] * row['lgd'] for row in rows) / ead,
        'ead': ead / 1e6, 'el': sum(row['ead'] * row['lgd'] * row['pd'][model] for row in rows) / 1e6,
        'roc': np.column_stack([fpr, tpr]),
    }


def close(display, value):
    assert abs(float(display) - value) <= 0.00005001, (display, value)


def stability(rows, column):
    buckets = sorted({row[column] for row in rows})
    counts = {}
    for cohort in ('reference', 'monitoring'):
        count = Counter()
        for row in rows:
            if row['cohort'] == cohort:
                count[row[column]] += row['obligors']
        counts[cohort] = np.array([count[bucket] + 0.5 for bucket in buckets])
        counts[cohort] /= counts[cohort].sum()
    p, q = counts['reference'], counts['monitoring']
    return {str(label): (a, b, (b-a)*math.log(b/a)) for label, a, b in zip(buckets,p,q)}


def main():
    data = json.loads((ROOT / 'irb-synthetic.json').read_text())
    rows = data['rows']
    assert data['synthetic'] is True and data['seed'] == 20261204
    assert len(rows) == 48 and all(0 <= r['defaults'] <= r['obligors'] for r in rows)
    assert all(0 < p < 1 for r in rows for p in r['pd'].values())
    cohorts = {c: [r for r in rows if r['cohort'] == c] for c in ('reference','monitoring')}
    assert all(sum(r['obligors'] for r in sample) == 6000 for sample in cohorts.values())
    server = ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=ROOT))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
            page = browser.new_page(viewport={'width':1280,'height':900})
            errors = []
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.locator('[data-module="5"]').click()
            page.locator('#irb-controls').wait_for(state='visible')
            for c,sample in cohorts.items():
                page.locator('#irb-cohort').select_option(c)
                for model in MODELS:
                    page.locator('#irb-model').select_option(model)
                    other='ttc' if model=='challenger' else 'challenger'
                    checks=[expected(sample,model),expected(cohorts['reference'],model),expected(sample,other)]
                    for key,value in checks[0].items():
                        if key=='roc':
                            continue
                        cells=page.locator(f'#irb-metrics tr[data-metric="{key}"] td').all_text_contents()
                        assert len(cells)==3
                        for cell,result in zip(cells,checks,strict=True):
                            close(cell,result[key])
                    points=page.locator('.irb-selected-roc').get_attribute('points')
                    actual=np.array([[float(x),float(y)] for x,y in (p.split(',') for p in points.split())])
                    actual[:,0]=(actual[:,0]-50)/240
                    actual[:,1]=(275-actual[:,1])/240
                    np.testing.assert_allclose(actual,checks[0]['roc'],atol=1e-12)
                    for grade in range(1,9):
                        group=[r for r in sample if r['grade']==grade]
                        n=sum(r['obligors'] for r in group)
                        defaults=sum(r['defaults'] for r in group)
                        expected_count=sum(r['obligors']*r['pd'][model] for r in group)
                        cells=page.locator(f'#irb-calibration tr[data-metric="{grade}"] td').all_text_contents()
                        assert [int(cells[0]),int(cells[1])]==[n,defaults]
                        close(cells[2],100*expected_count/n)
                        close(cells[3],100*defaults/n)
                        ci=binomtest(defaults,n).proportion_ci(method='wilson')
                        for display,val in zip(cells[4].split('–'),(ci.low*100,ci.high*100),strict=True):
                            close(display,val)
                        close(cells[5],defaults/expected_count)
            st={'Grade':stability(rows,'grade'),'DTI':stability(rows,'dti')}
            assert page.locator('#irb-drift tbody tr').count()==11
            for tr in page.locator('#irb-drift tbody tr').all():
                cells=tr.locator('th,td').all_text_contents()
                for index,(display,val) in enumerate(zip(cells[2:],st[cells[0]][cells[1]],strict=True)):
                    close(display,val*100 if index < 2 else val)
            for dimension, label in [('Grade','Rating PSI'),('DTI','DTI CSI')]:
                value=sum(v[2] for v in st[dimension].values())
                assert f'{label} {value:.4f}' in page.locator('#irb-stability').inner_text()
            page.locator('[data-module="0"]').click()
            assert page.locator('.irb-lab').count()==0
            page.locator('[data-module="5"]').click()
            page.locator('#irb-controls').wait_for(state='visible')
            assert page.locator('#irb-cohort').input_value()=='monitoring'
            assert page.locator('#irb-model').input_value()=='challenger'
            page.locator('#market').select_option('NOR')
            page.locator('#irb-controls').wait_for(state='visible')
            assert page.locator('#irb-cohort').input_value()=='monitoring'
            assert page.locator('#irb-model').input_value()=='challenger'
            page.set_viewport_size({'width':390,'height':844})
            assert page.locator('body').evaluate('e=>e.scrollWidth<=window.innerWidth')
            assert not errors,errors
            print('IRB QA: 6 cohort/model configurations, 48 grade-calibration rows, 11 drift buckets, '
                  'ROC coordinates and all quantitative metrics agree with sklearn/SciPy; 390px layout passed')
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__=='__main__':
    main()
