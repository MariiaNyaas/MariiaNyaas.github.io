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
