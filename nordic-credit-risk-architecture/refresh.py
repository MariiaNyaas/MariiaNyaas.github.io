"""Refresh the annual World Bank panel. Publish only a fully validated pair of files."""
import csv
import io
import json
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from pathlib import Path
from subprocess import check_output
from tempfile import TemporaryDirectory

SERIES = {
    "FP.CPI.TOTL.ZG": "Consumer price inflation (annual %)",
    "NE.CON.PRVT.KD.ZG": "Household consumption growth (annual %)",
    "FR.INR.LEND": "Lending interest rate (%)",
    "NV.IND.MANF.ZS": "Manufacturing value added (% of GDP)",
    "NE.EXP.GNFS.ZS": "Exports of goods and services (% of GDP)",
    "FB.BNK.CAPA.ZS": "Bank capital to assets (%)",
    "EG.USE.COMM.FO.ZS": "Fossil fuel energy consumption (% of total)",
    "FB.AST.NPER.ZS": "Bank nonperforming loans (% of gross loans)",
    "SL.UEM.TOTL.ZS": "Unemployment (% of labour force, modelled ILO estimate)",
    "NY.GDP.MKTP.KD.ZG": "Real GDP growth (annual %)",
    "FS.AST.PRVT.GD.ZS": "Domestic credit to private sector by banks (% of GDP)",
}
COUNTRIES = dict(DNK="Denmark", FIN="Finland", NOR="Norway", SWE="Sweden")
BASE = "https://api.worldbank.org/v2/country/DNK;FIN;NOR;SWE/indicator/"
ROOT = Path(__file__).resolve().parent

FIRST = 2008
JSON_NAME = "observations.json"
CSV_NAME = "observations.csv"


def read_api(url):
    raw = check_output([
        "curl", "-fsSL", "--proto", "=https", "--proto-redir", "=https",
        "--connect-timeout", "10", "--max-time", "30", "--retry", "3",
        "--retry-max-time", "90", url,
    ])
    return json.loads(raw)


def download(code, last, previous, today, fetch):
    size = max(100, (last - FIRST + 1) * len(COUNTRIES))
    url = f"{BASE}{code}?date={FIRST}:{last}&format=json&per_page={size}"
    meta, rows = fetch(url)
    if int(meta["pages"]) != 1 or str(meta.get("sourceid", "2")) != "2":
        raise ValueError(f"{code}: unexpected WDI source or pagination")
    if not isinstance(rows, list) or int(meta.get("total", len(rows))) != len(rows):
        raise ValueError(f"{code}: incomplete World Bank response")
    updated = date.fromisoformat(meta["lastupdated"])
    if updated > today or (previous and updated < date.fromisoformat(previous["source_updated"])):
        raise ValueError(f"{code}: invalid or regressing publication date {updated}")

    values = {country: {} for country in COUNTRIES}
    for row in rows:
        country, year, value = row["countryiso3code"], int(row["date"]), row["value"]
        if row["indicator"]["id"] != code or country not in COUNTRIES or not FIRST <= year <= last:
            raise ValueError(f"{code}: unexpected observation for {country} {year}")
        if year in values[country]:
            raise ValueError(f"{code}: duplicate observation for {country} {year}")
        if value is not None and (type(value) not in (int, float) or not math.isfinite(value)):
            raise ValueError(f"{code}: invalid value for {country} {year}")
        values[country][year] = value

    # A reported null is distinct from a missing API row. WDI can omit a new
    # year before any data for that year have been released.
    if not any(v is not None for series in values.values() for v in series.values()):
        raise ValueError(f"{code}: no observations")
    last_absent = all(last not in data for data in values.values())
    for country, data in values.items():
        prior = dict(previous["countries"][country]) if previous else {}
        for year in range(FIRST, last + 1):
            if year not in data and (year < last or not last_absent):
                raise ValueError(f"{code}: missing API row for {country} {year}")
            if prior.get(year) is not None and data.get(year) is None:
                raise ValueError(f"{code}: lost published value for {country} {year}")

    return {
        "label": SERIES[code], "source": url, "source_updated": updated.isoformat(),
        "countries": {country: [[year, data.get(year)] for year in range(FIRST, last + 1)]
                      for country, data in values.items()},
    }


def build(previous, today, fetch=read_api):
    old = previous["series"] if previous else {}
    if previous and (set(old) != set(SERIES) or previous["countries"] != COUNTRIES):
        raise ValueError("Published indicators or countries changed. Check the panel before replacing it.")
    prior_last = max((year for item in old.values() for series in item["countries"].values()
                      for year, _ in series), default=FIRST - 1)
    last = max(today.year - 1, prior_last)
    with ThreadPoolExecutor(max_workers=4) as pool:
        tasks = {code: pool.submit(download, code, last, old.get(code), today, fetch) for code in SERIES}
        series = {code: task.result() for code, task in tasks.items()}

    # Avoid landing on an entirely empty year in January.
    columns = [rows for item in series.values() for rows in item["countries"].values()]
    while last > prior_last and all(rows[-1][1] is None for rows in columns):
        for rows in columns:
            rows.pop()
        last -= 1
    return {"countries": COUNTRIES, "series": series}


def serialize(panel):
    buf = io.StringIO(newline="")
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(["indicator", "country", "year", "value"])
    for code, item in panel["series"].items():
        for country, rows in item["countries"].items():
            writer.writerows((code, country, year, value) for year, value in rows)
    return {CSV_NAME: buf.getvalue(), JSON_NAME: json.dumps(panel, indent=2, allow_nan=False) + "\n"}


def refresh(root=ROOT, today=None, fetch=read_api):
    today = today or datetime.now(timezone.utc).date()
    source = root / JSON_NAME
    previous = json.loads(source.read_text(encoding="utf-8")) if source.exists() else None
    panel = build(previous, today, fetch)
    output = serialize(panel)
    # No public files are touched until both representations have been generated.
    with TemporaryDirectory(dir=root) as directory:
        temp = Path(directory)
        for name, contents in output.items():
            (temp / name).write_text(contents, encoding="utf-8", newline="")
        for name in output:
            (temp / name).replace(root / name)
    end = panel["series"]["FB.AST.NPER.ZS"]["countries"]["DNK"][-1][0]
    print(f"Validated {len(SERIES)} indicators for {len(COUNTRIES)} countries, {FIRST}–{end}.")


if __name__ == "__main__":
    refresh()
