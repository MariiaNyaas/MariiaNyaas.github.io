"""Rebuild the release dataset from World Bank WDI observations."""
import csv
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
from urllib.request import urlopen

SERIES = {
    "FB.AST.NPER.ZS": "Bank nonperforming loans (% of gross loans)",
    "SL.UEM.TOTL.ZS": "Unemployment (% of labour force, modelled ILO estimate)",
    "NY.GDP.MKTP.KD.ZG": "Real GDP growth (annual %)",
    "FS.AST.PRVT.GD.ZS": "Domestic credit to private sector by banks (% of GDP)",
}
COUNTRIES = dict(DNK="Denmark", FIN="Finland", NOR="Norway", SWE="Sweden")
BASE = "https://api.worldbank.org/v2/country/DNK;FIN;NOR;SWE/indicator/"
ROOT = Path(__file__).resolve().parent

def download(code):
    url = f"{BASE}{code}?date=2008:2025&format=json&per_page=100"
    with urlopen(url, timeout=20) as response:
        meta, observations = json.load(response)
    assert meta["pages"] == 1
    values = {}
    for row in observations:
        country, year = row["countryiso3code"], int(row["date"])
        assert country in COUNTRIES and 2008 <= year <= 2025
        assert row["indicator"]["id"] == code and (country, year) not in values
        values[country, year] = row["value"]
    assert len(values) == 72
    return code, url, meta["lastupdated"], values

with ThreadPoolExecutor(max_workers=4) as executor:
    source = list(executor.map(download, SERIES))

data = {"countries": COUNTRIES, "series": {}}
with (ROOT / "observations.csv").open("w", newline="") as stream:
    writer = csv.writer(stream, lineterminator=chr(10))
    writer.writerow(["indicator", "country", "year", "value"])
    for code, url, updated, values in source:
        data["series"][code] = {
            "label": SERIES[code], "source": url, "source_updated": updated,
            "countries": {country: [[year, values[country, year]]
                                    for year in range(2008, 2026)]
                          for country in COUNTRIES},
        }
        writer.writerows((code, country, year, value)
                         for (country, year), value in sorted(values.items()))
(ROOT / "observations.json").write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
