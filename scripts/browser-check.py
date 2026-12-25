"""Run with python scripts/browser-check.py /path/to/db against the development server."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

db = Path(sys.argv[1]).resolve()
errors = []


def local_data(route):
    file = "version.json" if "version.json" in route.request.url else "latest.wzdb"
    route.fulfill(path=db / file, headers={"Access-Control-Allow-Origin": "*"})


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    page = browser.new_page(
        service_workers="block", reduced_motion="reduce",
        viewport={"width": 390, "height": 844},
    )
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("https://raw.githubusercontent.com/**", local_data)
    page.goto(sys.argv[2] if len(sys.argv)>2 else "http://localhost:3567/")
    page.wait_for_function("DB && eventIndex.length && !updatePromise")
    js = page.evaluate

    page.fill("#q", "Chris Harris")
    page.wait_for_selector("[data-global-hit]")
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    page.wait_for_selector("#profile")
    assert page.inner_text("#playerName") == "Chris Harris"
    page.click("#profileFilterToggle")
    page.select_option("#season", "2026")
    page.select_option("#track", "Leicester")
    page.click("#profileFilterToggle")
    for view in ["form", "stats", "threshold", "results"]:
        page.click(f"[data-player-view={view}]")
        assert js("[playerView,$('track').value,filtered.length]") == [view, "Leicester", 2]

    page.click(".resultLine summary")
    js("document.addEventListener('click',()=>window.atClick=scrollY,{capture:true,once:true})")
    page.locator("[data-profile-event-y]").first.click()
    page.wait_for_selector("#eventDetail")
    page.go_back()
    page.wait_for_function("document.querySelector('.resultLine')?.open && Math.abs(scrollY-atClick)<2")
    assert js("[$('season').value,$('track').value]") == ["2026", "Leicester"]
    page.click("[data-remove=track]")
    assert js("[$('season').value,$('track').value]") == ["2026", ""]
    page.select_option("#resultMode", "full")
    assert page.locator(".resultLine[open]").count() == 60
    page.click("[data-player-view=form]")
    page.locator("#formChart [data-form-event]").first.focus()
    page.keyboard.press("Enter")
    page.click("#formChartValue button")
    page.wait_for_selector("#eventDetail")
    page.go_back()
    page.wait_for_function("playerView==='form' && !document.querySelector('#playerStatsView.hidden')")

    assert js("""()=>{
        const box=document.createElement('div');
        const raw=new Set(Object.values(DB.years).flatMap(rows=>rows.map(r=>val(r[2]))));
        for(const text of raw){
          box.innerHTML=heatMarkup(text);
          if(box.textContent!==text) throw Error(text);
        }
        return raw.size;
    }""") == 70344
    js("""openCompare();$('cmpA').value='Chris Harris';$('cmpB').value='Jason Doyle';runComparison()""")
    for track in ["Leicester", "Albury-Wodonga"]:
        js("track=>{$('cmpTrack').value=track;renderComparison()}", track)
        assert js("$('cmpTrack').value") == track
        assert js("!!($('cmpResultsB').compareDocumentPosition($('cmpCommonTitle')) & 4)")
        for side in "AB":
            expected = js(f"cmpResultRows{side}.length")
            assert page.locator(f"#cmpResults{side} article").count() == expected
    assert js("[cmpResultRowsA.length,cmpResultRowsB.length]") == [0, 1]
    assert not errors, errors
    print("Chromium OK")
