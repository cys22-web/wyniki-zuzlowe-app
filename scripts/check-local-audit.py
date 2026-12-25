"""Playwright + Chromium. Pass directory with the WZDB pair and local server URL."""
import base64
import csv
import gzip
import json
from io import BytesIO
from pathlib import Path
import sys
import zipfile
from playwright.sync_api import sync_playwright


def workbook():
    stream = BytesIO()
    with zipfile.ZipFile(stream, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("xl/workbook.xml", '<workbook><sheets><sheet name="2026" r:id="r1"/></sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>')
        rows = []
        for n in (4, 5):
            fields = {"A": n, "B": f"Test {n}", "C": "3+1", "D": "2*,1", "Q": f"2026-03-0{n}"}
            cells = "".join(f'<c r="{k}{n}" t="inlineStr"><is><t>{v}</t></is></c>' for k, v in fields.items())
            rows.append(f'<row r="{n}">{cells}</row>')
        z.writestr("xl/worksheets/sheet1.xml", '<worksheet><sheetData>' + "".join(rows) + '</sheetData></worksheet>')
    return base64.b64encode(stream.getvalue()).decode()


folder = Path(sys.argv[1]).resolve()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    page = browser.new_page(service_workers="block")
    page.set_default_timeout(90000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("https://raw.githubusercontent.com/**", lambda route: route.fulfill(
        path=folder / ("version.json" if "version.json" in route.request.url else "latest.wzdb"),
        headers={"Access-Control-Allow-Origin": "*"}))
    page.goto(sys.argv[2])
    ready = "typeof DB !== 'undefined' && DB && eventIndex.length && !updatePromise"
    page.wait_for_function(ready)
    js = page.evaluate
    for ext in ("xlsm", "xlsx"):
        result = js("""async ([bytes,ext])=>{
          const db=await importWorkbook(new File([b64bytes(bytes)],'test.'+ext));
          progress(false);
          const row=db.years['2026'][0];
          return [db.stats.rows,db.strings[row[14]],db.strings[row[1]],db.eventDateDiagnostics[0]?.type];
        }""", [workbook(), ext])
        assert result == [2, "4", "3+1", "source_conflict"], result
        print(ext, result)
    js("openDataQuality()")
    page.locator(".dqIssue summary").first.click()
    status = page.locator("[data-review]").first
    key = status.get_attribute("data-review")
    for value in ("W trakcie weryfikacji", "Odrzucony"):
        status.select_option(value)
    page.reload()
    page.wait_for_function(ready)
    js("openDataQuality()")
    page.locator("#reviewState").select_option("Odrzucony")
    page.wait_for_selector("[data-review]", state="attached")
    assert status.get_attribute("data-review") == key
    with page.expect_download() as downloaded:
        page.locator("#dataQualityExport").click()
    with downloaded.value.path().open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 1 and rows[0]["status"] == "Odrzucony"
    assert "W trakcie weryfikacji" in rows[0]["history"]
    assert rows[0]["reviewId"] == key
    assert not errors, errors
    print("OK · status after reload, CSV with history")
    # Same event and rider, changed score and date. No row-index matching.
    def fixture(label, points, date):
        db = {"version": 4, "strings": ["", points, "Test", date], "players": [["A", 0, "", "a"]],
              "events": {"2026": [[0, 1, 1, [], 3]]}, "years": {"2026": [[0, 1, 0, 0, 0, 0, 0, 0, 0, 2]]},
              "stats": {"rows": 1, "players": 1, "events": 1}}
        return {"name": label + ".wzdb", "mimeType": "application/gzip",
                "buffer": gzip.compress(json.dumps(db).encode())}

    before = js("[eventIndex.length,DB.stats.rows,DB_RECORD.wzdb_sha256]")
    page.locator("#compareFiles summary").click()
    page.locator("#beforeDB").set_input_files(fixture("old", "3", "2026-03-01"))
    page.locator("#afterDB").set_input_files(fixture("new", "2", ""))
    page.locator("#diffStart").click()
    with page.expect_download() as downloaded:
        page.locator("#diffCSV").click()
    with downloaded.value.path().open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    assert [(r["kind"], r["before"], r["after"]) for r in rows] == [
        ("Data", "2026-03-01", ""), ("Punkty", "3", "2")], rows
    assert rows[0]["loss"] and not rows[1]["loss"]
    assert before == js("[eventIndex.length,DB.stats.rows,DB_RECORD.wzdb_sha256]")
    assert not errors, errors
    print("OK · two WZDB files, missing date, changed points, active database unchanged")
    browser.close()
