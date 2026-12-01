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
