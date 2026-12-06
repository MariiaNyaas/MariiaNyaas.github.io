# Nordic Credit Risk Architecture execution register

## 30 November 2026

Baseline on main: `84be4ac3e31a6f9aabd37f66de270a861281e586`. The two latest commits refresh the separate systemic risk monitor. The live Architecture source register still uses 11 annual World Bank WDI series. The Architecture last changed on main at `145085e` (comparable samples). Its 12 panels are available in the baseline, but **0/12 have a documented pass across data, quantitative, technical and editorial QA against the master brief**.

### Source acquisition and initial QA

- **IMF FSIC, flow 13.0.1.** [Dataset and metadata](https://data.imf.org/en/datasets/IMF.STA:FSIC) · [versioned structure](https://api.imf.org/external/sdmx/3.0/structure/dataflow/IMF.STA/FSIC/13.0.1?references=all) · [quarterly download](https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/FSIC/13.0.1/DNK+FIN+NOR+SWE.S12CFSI.AQ12_CFSI_PT+FSI688_CFSI_PT+FSI15_CFSI_PT+ROA_CFSI_PT.Q?c%5BTIME_PERIOD%5D=ge%3A2025-Q1%2Ble%3A2025-Q4). Retrieved 30 November 2026. Sector S12CFSI (deposit takers), frequency Q, 2025-Q1 to Q4, percent without scaling. Indicators: nonperforming loans to total gross loans (AQ12), CET1 to RWA (FSI15), regulatory capital to RWA (FSI688), and return on assets (ROA). The 58 reported values are finite and unique by country, indicator and quarter. Six of 64 slots are blank: Denmark NPL in Q1/Q3 and Sweden CET1 in all four quarters. Separate single-series queries confirmed those gaps. Percentages are transcribed without transformations. Observation-level revision status, publication dates and national consolidation/perimeter comparability remain unverified.
- **SEB Group Pillar 3, 31 December 2025.** [Official XLSX](https://webapp.sebgroup.com/mb/mblib.nsf/alldocsbyunid/9CC8E92D98272C90C1258DAF004E1F7F/%24FILE/Pillar_3_tables_2025_Q4.xlsx) · [PDF, Table 17](https://webapp.sebgroup.com/mb/mblib.nsf/alldocsbyunid/823997216F4EE08EC1258DBD002B9B86/%24FILE/Pillar_3_tables_2025_Q4.pdf). Retrieved 30 November 2026. Extracted 255 worksheet rows across 15 A-IRB/F-IRB sections including totals, retaining blank values, worksheet row numbers, and band nesting. The counts are obligors and defaults, while the four rate columns contain percentage points on the 0–100 scale. Parent bands and sub-bands overlap and must never be summed together. End-of-year disclosure; exact publication/revision history remains open. SHA-256 of the XLSX: `cc050ffeb68f2b6a3691c8e4dbf5568b770d58c4f2c7178715d5e60611ff38fa`.
- **SEB calculation exception.** Of 80 rows with a positive denominator and both a default count and reported rate, 65 agree with 100 × defaults / prior-year obligors at workbook rounding precision. Fifteen A-IRB total rows (142–156) differ. For example, row 143 implies 0.1322%, while SEB reports 0.1078%. Preserve both concepts and investigate the total methodology before using it in calibration. No inference about actual model performance is made from these arithmetic checks.

Reproduce with Python 3.10+ and openpyxl: `python extract.py imf-fsic-2025.sdmx.json /path/to/official-workbook.xlsx`. Outputs are staging extracts. They are not wired to the live panels.

### Next stage and release gate

1. Reconcile SEB total-rate methodology against disclosure notes and applicable template instructions. Record the disposition and verify class-level PD-band comparisons.
2. Verify IMF country metadata and permitted handling of source gaps. Keep coverage visible and do not impute it or splice quarterly IMF data into annual WDI observations.
3. Integrate and test the staged sources in the relevant panels. Complete the remaining functionality in the master brief (including underwriting, IRB, migration, default classification, sector stress, and governance) and document independent data, quantitative, browser and editorial QA per module.
4. Release after material issues are resolved and 12/12 modules pass. Verify the production site, entry card, sitemap, navigation, data and interactions after deployment.

A full-release date cannot yet be substantiated. First obtain the reconciliation and a tested panel candidate, then estimate the remaining work from the 12-module QA matrix.


## 1 December 2026

Reviewed the attached master brief (§§8, 15–17), GitHub main at [fa7a223](https://github.com/MariiaNyaas/MariiaNyaas.github.io/commit/fa7a2238a1e7eab03f85ee965437df910ffad97e), and the [live baseline](https://mariianyaas.github.io/nordic-credit-risk-architecture/). The live page returned HTTP 200 and still identified its data as annual World Development Indicators. The changes on main fix data lookup, stress validation and peer selection. The IMF and SEB extracts remain on this working branch.

### CR9 reconciliation

- Rebuilt both staged CSVs byte-for-byte from the committed IMF response and the official SEB workbook. Checked all 17 A-IRB TOTAL rows against the official PDF for PD band, obligors, defaults and the reported rate at PDF precision. The PDF renders blank workbook default and rate cells on the 100% default band as zero. Retain workbook blanks in the staged data.
- [EBA instructions applicable until June 2026](https://www.eba.europa.eu/sites/default/files/2025-02/5026c718-0651-4339-af89-826ac447ac4f/IT%20solutions%20%28instructions%29%20in%20all%20EU%20languages.zip), English document `FISMA-2024-01049 (01)-03-TRA/Original Document.DOCX`, section EU CR9, define column (e) as the arithmetic mean of one-year default rates and permit overlapping or non-overlapping observation windows. The ratio of the displayed counts in columns (d) and (c) measures the single disclosed cohort. The EBA definition explains why an equality test is insufficient to validate column (e). SEB's specific averaging windows and inputs are still unconfirmed, so the 15 reported totals cannot be independently reconstructed.
- Of the 80 rows with both counts and a reported rate, 65 match the single-cohort ratio at XLSX precision. All 15 differences fall in A-IRB TOTAL. At row 143 the ratio is 0.1322% and the reported column (e) value is 0.1078%, displayed as 0.11% in the PDF. Keep the source rate and any derived count ratio in separate columns. The staged data preserve the source values.
- 54 class-level rows have both a matching count-rate check and a reported average PD. There are 25 primary bands (19 A-IRB and six F-IRB) and 29 nested sub-bands (22 A-IRB and seven F-IRB). Use the checked primary-band rows for the first descriptive panel candidate. Show sub-bands as a drill-down and display coverage and omitted cells. Hold A-IRB TOTAL out of the comparative calibration view pending confirmation of SEB's averaging inputs. A one-year, aggregated disclosure supports a descriptive comparison. Discrimination, portfolio-level model validation and statistical inference require other evidence.
- Run `python check_cr9.py /path/to/official-report.pdf` beside the staged CSV. The check requires Poppler `pdftotext` and Python 3.10 or later.

### Module QA against the brief

Full QA passes: **0/12**. This inventory maps the current main-branch implementation to a material missing requirement for each module. It is a source review. Browser, accessibility and full independent quantitative checks remain open.

| Module | Current baseline | Open before full QA |
| --- | --- | --- |
| 01 Executive cockpit | Country snapshots and time series | Nordic heatmap, concentration and decision matrix |
| 02 Nordic landscape | Annual cross-country WDI comparison | Household and corporate leverage, debt service and housing transmission |
| 03 Risk appetite | Static threshold exceedances on common samples | Dynamic thresholds, stability tests and escalation |
| 04 Early warning | Exploratory lead–lag correlations | Real-time availability, out-of-sample and false-signal evaluation |
| 05 Origination | Lending-rate and demand proxies | Interactive affordability and underwriting engine |
| 06 IRB diagnostics | NPL and capital context | CR9 class panel and synthetic validation diagnostics |
| 07 Migration | Changes in aggregate NPL stock ratio | Transition matrices, vintages and conservation tests |
| 08 High-risk exposures | NPL and labour market context | Regulatory mapping and interactive classification |
| 09 Corporate and sector | Manufacturing, exports and aggregate credit | Sector leverage, interest coverage and stress |
| 10 Stress and capital | Illustrative PD/LGD/EAD expected loss | Multi-scenario credit and capital effects |
| 11 ESG credit transmission | Energy-use and manufacturing proxies | Sector and borrower sensitivity scenarios |
| 12 Governance | Series coverage and source dates | 2LoD decision workflow and escalation controls |

Next: build and test the descriptive class-level CR9 panel, and validate IMF observation metadata and country reporting perimeters before wiring the quarterly series into panels. Estimate release after the tested candidate and the remaining module implementations are sized. The existing 12 panels do not establish a release date for the full brief.


## 2 December 2026

Reviewed the brief and current main at `436b5675a693fd42ee1aed16a555d69b10d1a363`. Main's new commits refresh the separate systemic-risk monitor; this candidate incorporates the latest main Architecture dashboard fixes and remains isolated on the source QA branch.

### Module 06 — CR9 descriptive panel

- Added a reproducible JSON export from all 255 staged worksheet rows. Blank source cells remain null. A separately calculated cohort default rate uses 100 × defaults / prior-year obligors. The source observed rate and average PD remain distinct.
- Added an independent class and band-level selector to Rating & IRB Diagnostics, with coverage, omission counts, chart and worksheet-linked table rows. 54 class-level rows are eligible (25 primary bands, 29 nested sub-bands). All class rows remain visible in the table, including omitted rows. TOTAL rows remain in the extract; comparative charts exclude them. The regulatory averaging-window qualification is shown beside the table.
- Executed `python source-qa/build_cr9_panel.py`, `node --check cr9-panel.js` and `node --check dashboard.js`. Executed `CHROMIUM_PATH=/tmp/chromium python source-qa/test_cr9_panel.py` using headless Chromium and Playwright, against the candidate served locally. The test independently used the staged CSV: all 26 class/level controller selections, 54 included comparisons, source counts/rates, cohort division and rate-PD differences passed. All 12 tabs passed navigation smoke checks and no page exceptions were recorded. Fixed narrow viewport selector overflow; 390px layout check passed. This is a focused panel test, not full Module 06 validation or live-site QA. Install Playwright Chromium or supply an executable via CHROMIUM_PATH to reproduce.

### IMF FSI reporting perimeter and metadata

- Downloaded [Country Metadata Table 2, flow 1.0.0](https://data.imf.org/en/datasets/IMF.STA%3AFSI_COUNTRY_METADATA_TABLE_2), with a [versioned series query](https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/FSI_COUNTRY_METADATA_TABLE_2/1.0.0/DNK+FIN+NOR+SWE.AQ12_CFSI_PT+FSI15_CFSI_PT+FSI688_CFSI_PT+ROA_CFSI_PT.M?c%5BTIME_PERIOD%5D=ge%3A2025-M01%2Ble%3A2025-M12). Retained the SDMX JSON and reproducibly summarised the four metadata fields by country/indicator (script `extract_fsi_metadata.py`). 144 monthly metadata records were present, 12 of 16 requested series; for each returned pair the metadata values were constant across January–December. CET1 metadata was absent for all four countries. Metadata frequency M describes the metadata records, and must not be confused with the quarterly FSIC numerical observations.
- For NPL, regulatory capital/RWA and ROA, the reported consolidation code is CBCSDC in Denmark and Sweden (domestically controlled cross-border/cross-sector); CBCSDI in Finland (domestically incorporated cross-border/cross-sector); and Other in Norway. See IMF [2019 FSI Compilation Guide §6](https://www.imf.org/en/-/media/files/data/2019/2019-fsi-guide.pdf#page=88). Direct level rankings require caution; Norway's precise perimeter and the four CET1 perimeters remain open. As supplied, the metadata also contain legacy IAS 39 / Basel II labels and differing intra-group adjustments. They must be shown as the published metadata with a qualification that their current applicability has not been independently established.
- Rechecked the official [FSIC v13.0.1 structure](https://api.imf.org/external/sdmx/3.0/structure/dataflow/IMF.STA/FSIC/13.0.1?references=all): all four indicator definitions specify percent, and the staged observation response reports SCALE=0. Observation-level status, consolidation basis, accounting standards and precision are blank in the numerical SDMX response. Source metadata gaps must remain explicit; no imputation or annual/quarterly splicing is authorised.

### Release assessment

**0/12 full QA passes** under the master brief. Module 06 now has a locally tested empirical descriptive component; it still requires the synthetic validation diagnostics and full module QA. Browser navigation smoke checks of all 12 modules do not constitute full QA.

Next: wire the 2025 IMF quarterly observations into the country panels with explicit coverage and consolidation notes, then build the synthetic IRB diagnostics and the outstanding module-specific analytical functions. Validate and document each module against all four QA categories before publication. Planning effort is approximately 10–15 focused working days: 2–3 for data integration and source reconciliation, 5–8 for the substantive model/analytical panels and 3–4 for independent calculation, browser, editorial and release checks. Source access and outstanding scope may move this estimate. No calendar publication commitment is established.


## 3 December 2026

### Quarterly IMF FSI integration

- Re-queried the official [FSIC v13.0.1 quarterly endpoint](https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/FSIC/13.0.1/DNK+FIN+NOR+SWE.S12CFSI.AQ12_CFSI_PT+FSI688_CFSI_PT+FSI15_CFSI_PT+ROA_CFSI_PT.Q?c%5BTIME_PERIOD%5D=ge%3A2025-Q1%2Ble%3A2025-Q4) on 3 December. Compared the full keys and decimal strings with the 30 November retained SDMX response: 58/58 reported observations match, with the same six missing slots. The 64-row CSV matches the source response exactly. This verifies the sampled release; initial observation publication dates and revision histories remain unavailable.
- Added the reproducible `fsi-2025.json` export from the existing 64-slot data and 16 country/indicator metadata rows, retaining nulls, percent units and scale 0. Embedded the quarterly panel in modules 01, 02, 06, 08, 10 and 12. Country selectors are shared; annual year filters leave quarterly 2025 Q1–Q4 unchanged. Chart gaps and adjacent-quarter changes are explicit; no carry-forward or frequency interpolation. Country-level metadata show the actual consolidation codes and 12/12 or 0/12 metadata availability, with methodological limitations next to the comparison.
- Executed `python source-qa/build_fsi_panel.py`, `node --check fsi-panel.js`, `node --check dashboard.js` and `CHROMIUM_PATH=/tmp/chromium python source-qa/test_fsi_panel.py --fresh /path/to/fresh-fsic-response.json`. Passed all 48 ordered country-pair/indicator combinations, independently verifying displayed values, consecutive quarterly differences at four-decimal precision, observation coverage, metadata fields, chart points and line continuity. Verified inclusion in six intended modules, absence in the other six, independence from annual controls and absence of horizontal page overflow at 390px. No page exceptions were recorded.
- Re-ran the CR9 Playwright test: all 26 class/band selections and 54 eligible comparisons passed again, along with all 12 module navigation smoke checks and the mobile viewport check. The static site build completed and the output copies of both new FSI assets matched the source files. The tested candidate remains isolated on the QA branch.

### Release assessment

**0/12 full QA passes** against all master-brief requirements. The narrower quarterly FSI and descriptive CR9 components now have local quantitative and browser tests. Outstanding source limitations are Sweden CET1 and Denmark NPL gaps, unavailable CET1 metadata for all four countries, the exact Norwegian FSI consolidation perimeter and SEB's specific averaging inputs for the 15 A-IRB TOTAL rate rows. Missing data are explicitly displayed; independent reconstruction of the SEB totals remains open. The revised candidate is not deployed.

Next: implement the synthetic IRB validation laboratory (discrimination, calibration and drift), then the remaining underwriting, migration, classification, sector, risk appetite, early-warning, stress and governance requirements. Planning estimate: approximately 9–14 focused working days remaining, conditional on source access and full independent QA; publication is gated by 12/12 documented passes and successful production verification.


## 4 December 2026

### Module 06 — synthetic IRB validation laboratory

- Reviewed the master-brief Module 06 requirements and latest main `0f1d5a630674e3698a73337c8dfd0d75b0543a99`. Added `irb-synthetic.json`, a reproducible aggregate representation of two fully synthetic, disjoint one-year cohorts of 6,000 borrowers each. The data generator uses Python's deterministic PRNG with seed 20261204, eight preassigned rating grades, three DTI categories, specified cohort distributions and PD odds multipliers. Each grouped row carries obligor/default counts, TTC/PIT/challenger PDs and illustrative LGD/EAD. No real borrower records or bank-model estimates are used.
- Integrated independent cohort/model selectors into Module 06, alongside the existing IMF FSI and CR9 panels. Provides ROC curves (tie-aware AUC), Gini, KS, Brier score, observed/expected defaults, calibration by grade with 95% Wilson intervals, reference and challenger comparisons, PSI (grade) and CSI (DTI) with explicit smoothing, and arithmetic illustrative EL, LGD and EAD. Documented the assumed risk-grade assignment, TTC/PIT philosophy, model generation, limitations, and the independence from macro country/year filters. The challenger uses the same specified DTI factor as the simulated outcome process; performance is a methodological demonstration rather than independent evidence of challenger superiority.
- Results: reference TTC 182 observed versus 185.88 expected defaults (AUC 0.8004, O/E 0.9791); monitoring TTC 372 versus 252.88 (AUC 0.7819, O/E 1.4711); monitoring PIT 372 versus 360.7778 (same AUC 0.7819, O/E 1.0311); monitoring challenger AUC 0.7938, O/E 0.9515. Rating PSI 0.0962 and DTI CSI 0.1564. These values refer exclusively to the example cohorts.
- Independent calculation and browser QA: executed `python source-qa/build_irb_lab.py` twice (identical SHA-256 `65ce4a01fbbfb38e3f365269af8c2afeb6a29c35d7d96350c406265dd69a76bb`), JavaScript syntax checks, and `CHROMIUM_PATH=/tmp/chromium python source-qa/test_irb_lab.py`. All six cohort/model configurations, 48 grade calibration rows, 11 drift buckets, all metric cells and ROC coordinates passed independent sklearn/SciPy checks based on reconstructed equivalent individual outcomes. Browser navigation, selection persistence, shared market-filter interaction and 390px viewport passed. No page errors. Reproduction requires Python, NumPy, SciPy, scikit-learn, Playwright and Chromium.
- Ran the existing FSI test (48 market/indicator combinations) and CR9 test (26 class/level selections, 54 eligible comparisons) again; both passed. All 12 modules passed navigation smoke checks. Static site build completed; generated IRB assets matched the source files byte-for-byte.

### Release assessment

**0/12 full QA passes** against all master-brief requirements. Module 06 has a tested synthetic methodological lab plus the tested empirical CR9 and FSI components; final source, editorial, accessibility and release QA remain open. The outstanding FSI metadata and SEB TOTAL averaging inputs remain unresolved. No release to main.

Next: implement and independently validate the illustrative underwriting methodology engine (Module 05), then migration and regulatory classification laboratories, followed by the risk appetite, early-warning, sector, stress and governance requirements. Planning estimate 8–13 focused working days, conditional on source access, remaining implementation and full independent QA. Publication requires documented 12/12 QA and successful verification of the public deployment.


## 5 December 2026

### Module 05 — underwriting methodology laboratory

- Reviewed the original Module 05 specification and main at `23a07bc8ce4432f1f5dc696a415636330ba79c5c`. Added an explicitly illustrative mortgage/unsecured underwriting panel, independent of the empirical annual country series. It provides editable gross/net income, existing debt and servicing, loan amount/term/rate, housing collateral and prior secured debt (mortgage only), living costs, rate/income shocks and risk thresholds. Calculates DTI (times annual gross income), LTV, baseline and stressed DSTI, monthly annuity payment and residual cash-flow buffer. Explicit equality tests and invalid input handling are included. The thresholds are hypothetical, not regulatory or lender policy; this is not a credit decision tool.
- Added deterministic equal-weight synthetic sensitivity grids (324 mortgage profiles and 108 unsecured profiles). Three rule sets compare pass shares and negative-buffer shares among accepted profiles under an additional +2 percentage-point interest-rate / +10 percentage-point income-loss shock. These are illustrative sensitivities, not estimates of real approval rates or defaults. Grid assumptions and denominators are disclosed. No individual or bank data used.
- Default mortgage example: selected rules pass 16/324 (4.94%), of which 0 have a negative buffer under the further shock; looser rules pass 26/324 (8.02%), of which 2/26 (7.69%) have a negative buffer. Default unsecured example: selected 35/108 (32.41%), of which 3/35 (8.57%) have a negative buffer; looser 42/108 (38.89%), of which 6/42 (14.29%) have a negative buffer. These are synthetic scenario results only.
- Independent calculation and browser QA: `CHROMIUM_PATH=/tmp/chromium python source-qa/test_underwriting_lab.py` passed 8 profile/policy scenarios and 24 synthetic portfolios, including independent Python Decimal amortisation and grid computations, zero rate, boundary/invalid inputs, persistence across modules and country controls, and 390px viewport. Re-ran IRB (6 configurations, 48 grade rows, 11 drift buckets), FSI (48 market/indicator combinations, 58/64 observations) and CR9 (26 selections, 54 eligible comparisons) browser tests successfully. CR9 also exercised all 12 module tabs. These are scoped component and regression checks; they do not establish full module QA.

### Release assessment

**0/12 full QA passes** under the original brief. Module 05 now has a tested illustrative underwriting component; final source, model, editorial, accessibility and production checks remain open. Unresolved source gaps include six IMF FSI quarterly observations, missing CET1 reporting metadata for all four countries, the exact Norwegian reporting perimeter and SEB averaging inputs for 15 A-IRB TOTAL rows. No publication authorised by the QA gate.

Next: migration (Module 07), then interactive regulatory classification (Module 08), followed by the remaining risk appetite, early-warning, sector, stress, ESG, governance and full independent QA. Conditional planning estimate: 7–12 focused working days, not a fixed release date; dependent on source access, analytical scope and all 12 documented QA passes. Candidate remains isolated on the QA branch.


## 6 December 2026

### Module 07 — synthetic credit migration and vintage laboratory

- Reviewed the original Module 07 requirements and main at `46453cf`. Added an interactive, clearly labelled synthetic state-transition laboratory alongside the annual empirical NPL stock series. Distinct five-state rating and delinquency matrices, two starting vintage mixes per state space, five adverse-scenario weights (0–100%) and five horizons (1–12 quarters) are selectable. Baseline and fully adverse matrix assumptions are disclosed; default is absorbing, and the scenario matrix is a convex combination of the two probability matrices. Neither rating grades nor delinquency states are calibrated bank ratings or regulatory default definitions.
- Calculates expected quarterly obligor stocks for closed 1,000-obligor cohorts, cumulative defaults against a baseline, upgrades and non-default downgrades (rating), arrears cures and forward roll rates (delinquency), and new default migrations. Denominators are defined, zero denominators remain undefined, and expected fractional counts are distinguished from actual people. Matrix row sums and row-wise total variation versus baseline provide probability conservation and scenario sensitivity; this is not a test of empirical temporal stability. Vintage comparisons use time since model start, with origination versus seasoned snapshots explicitly identified in delinquency mode.
- In the illustrative stronger and weaker rating vintages, eight-quarter cumulative defaults are 15.1831% and 22.0646% in the baseline, versus 48.4014% and 59.3021% under the fully adverse matrix. Delinquency vintage examples: 9.8786% and 12.4379% baseline versus 27.7960% and 32.7739% adverse. These are assumed-model outcomes, not Nordic forecasts or bank observations.
- Independent exact-rational and browser QA: `CHROMIUM_PATH=/tmp/chromium python source-qa/test_migration_lab.py` passed all 50 selectable combinations and 640 vintage-quarter rows, with independently recomputed transition probabilities, expected stocks/flows, default absorption, probability and stock conservation, adverse sensitivity, null denominators, control persistence, and 390px viewport. No page exceptions. Re-ran the underwriting, IRB, FSI and CR9 browser tests successfully (8 profile scenarios/24 synthetic underwriting portfolios, 6 IRB configurations/48 grade rows/11 drift buckets, 48 IMF market/indicator combinations, 26 SEB selection combinations/54 eligible comparisons and 12-module navigation smoke). Static site build succeeded and migration JS/HTML output matched source bytes.

### Release assessment

**0/12 full QA passes** under the master brief. Module 07 now has a tested illustrative component, but empirical loan-level transition and full module validation remain open. Remaining source limitations: six missing IMF FSI quarterly observations, missing CET1 metadata for all four countries, Norway's precise reporting perimeter, and SEB averaging inputs for 15 A-IRB TOTAL rows. The candidate remains isolated on the QA branch; no release to main.

Next: Module 08 regulatory classification and watchlist methodology, followed by risk appetite, early warning, sector, stress, ESG and governance functionality and complete independent QA. Conditional planning estimate: 6–11 focused working days, not a guaranteed publication date. The lower bound presumes source issues can be resolved or responsibly qualified under the brief and no material validation failures; publication still requires all 12 full QA passes and live verification.
