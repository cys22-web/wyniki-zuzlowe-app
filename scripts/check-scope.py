"""Lokalny Chromium, syntetyczna WZDB. Uruchom z katalogu aplikacji, podaj katalog wyników."""
import base64
import hashlib
import json
import runpy
import sys
import zipfile
from io import BytesIO
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1])
sys.argv = ["check-activity", "scope", str(out)]
suite = runpy.run_path("scripts/check-activity.py")
data = suite["ranking_fixture"]()
errors = []


def excel():
    stream = BytesIO()
    with zipfile.ZipFile(stream, "w", zipfile.ZIP_DEFLATED) as z:
        sheets, rels = [], []
        for i,year in enumerate([2176, 2027, 2175, 2028]):
            sheets.append(f'<sheet name="{year}" r:id="r{i}"/>')
            rels.append(f'<Relationship Id="r{i}" Target="worksheets/s{i}.xml"/>')
            fields = {} if year==2176 else dict(A=1,B="Test",C="3",J="Polska",K="Krosno",Q=f"{year}-03-01")
            row = "".join(f'<c r="{k}4" t="inlineStr"><is><t>{v}</t></is></c>' for k,v in fields.items())
            z.writestr(f"xl/worksheets/s{i}.xml",f'<worksheet><sheetData><row r="4">{row}</row></sheetData></worksheet>')
        z.writestr("xl/workbook.xml","<workbook><sheets>"+"".join(sheets)+"</sheets></workbook>")
        z.writestr("xl/_rels/workbook.xml.rels","<Relationships>"+"".join(rels)+"</Relationships>")
    return base64.b64encode(stream.getvalue()).decode()


def load():
    global payload, manifest
    payload = suite["packed"](data)
    manifest = json.dumps(dict(version=4,wzdb_sha256=hashlib.sha256(payload).hexdigest(),
                               built="2026-01-01T00:00:00Z")).encode()


def session(width, link):
    ctx = browser.new_context(viewport={"width":width,"height":920},service_workers="block",
                              reduced_motion="reduce")
    ctx.route("https://raw.githubusercontent.com/**",lambda r:r.fulfill(
        body=manifest if "version.json" in r.request.url else payload,
        headers={"Access-Control-Allow-Origin":"*"}))
    p = ctx.new_page()
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.add_init_script("""localStorage.setItem("wz2:profile:v1",JSON.stringify({
                      version:1,season:'2025',track:'Pardubice'}))""")
    p.goto(link)
    p.wait_for_function(suite["ready"])
    return p


def check(p):
    js=p.evaluate
    keys="rows=>metricRecords(rows).map(r=>r.eventKey).sort()"
    js("openRanks('',{metric:'events',span:'year',year:'2026',track:'Krosno'})")
    expected=js("""()=>eventIndex.filter(e=>e.season==='2026'&&e.track==='Krosno')
       .flatMap(e=>{const [start,n]=DB.events[e.season][e.eventIndex];
          return DB.years[e.season].slice(start,start+n).filter(r=>r[0]===0).map(()=>e.key)}).sort()""")
    assert len(expected)==4
    p.click('[data-player="0"]')
    for tab in ["stats","form","threshold","results"]:
        p.click(f"[data-player-view={tab}]")
        assert js(f"({keys})(filtered)")==expected
        assert js("profileFilteredModel.length===4")
    p.locator(".resultLine summary").first.click()
    p.locator("[data-profile-event-y]").first.click()
    p.go_back()
    p.wait_for_function("document.querySelector('.resultLine')?.open")
    assert js(f"({keys})(filtered)")==expected
    p.go_back()
    p.wait_for_selector('[data-pick="0"]')
    p.click('[data-pick="0"]')
    before=js("history.length")
    p.click('[data-pick="1"]')
    assert js("history.length")<=before+1
    assert js("history.state.route.view==='compare' && history.state.route.rawTrack==='Krosno'")
    assert js(f"({keys})(cmpResultRowsA)")==expected
    assert js("cmpResultRowsB.length===3")
    p.locator("#cmpResultsA article").first.click()
    p.click("#eventDetailBack")
    p.wait_for_selector("#cmpResultsA article")
    assert js(f"({keys})(cmpResultRowsA)")==expected
    p.go_back()
    p.wait_for_selector('[data-pick="0"]')
    p.go_forward()
    p.wait_for_selector("#cmpResultsA article")
    p.reload()
    p.wait_for_function(suite["ready"])
    assert js(f"({keys})(cmpResultRowsA)")==expected
    p.context.grant_permissions(["clipboard-read","clipboard-write"])
    p.click("#cmpCopy")
    link=js("navigator.clipboard.readText()")
    assert "cmp.a=zawodnik+0000" in link
    for width in [320,390,768,1440]:
        p.set_viewport_size({"width":width,"height":920})
        js("$('cmpAdvanced').open=true")
        assert js("document.documentElement.scrollWidth<=innerWidth+1"),width
    p.screenshot(path=out/"scope.png")
    other=session(390,link)
    assert other.evaluate(f"({keys})(cmpResultRowsA)")==expected
    other.context.close()
    print("OK ranking, profil, wszystkie zakładki, porównanie, wydarzenia, historia, druga sesja")
    p.click("#cmpClear")
    assert js("cmpPidA===0 && cmpPidB===1 && cmpResultRowsA.length>4")
    p.fill("#cmpB","")
    assert js("!cmpResultRowsA.length && !$('cmpOverall').children.length")
    p.fill("#cmpB","Zawodnik 0000")
    p.click("#runCompare")
    assert "różnych" in p.inner_text("#cmpNotice")
    js("goHome();selectPlayer(1);clearProfileFiltersV45();$('fromSeason').value='2026';$('venueTrack').value='avesta';applyFilters();persistHistoryContext()")
    p.click("#profileCompare")
    p.fill("#cmpB","Zawodnik 0000")
    p.click("#runCompare")
    assert js("cmpPidA===1 && cmpPidB===0 && cmpResultRowsA.length===2 && !cmpResultRowsB.length")
    js("goHome();openCompare()")
    assert js("!Object.keys(comparisonFilters()).length && cmpPidA===null")
    for suffix in ["&cmp.venueTrack=nieznany","&cmp.fromDate=2027-02-29","&cmp.a2=x&cmp.fromSeason=2028&cmp.toSeason=2024"]:
        p.goto(link+suffix)
        p.wait_for_function(suite["ready"])
        assert js("!cmpResultRowsA.length && !cmpResultRowsB.length")
    p.goto(url+"?view=rankings&rank.metric=events&rank.track=Obcy")
    p.wait_for_function(suite["ready"])
    assert js("$('rankForm').elements.track.value==='Obcy' && !$('rankTable').childElementCount")
    p.goto(url+"?view=rankings&rank.metric=events&rank.span=range&rank.first=2025")
    p.wait_for_function(suite["ready"])
    assert js("$('rankForm').elements.last.value===''")
    p.click('[data-pick="0"]')
    p.select_option('#rankForm [name=first]','2026')
    p.wait_for_function("!$('rankCopy').disabled")
    assert js("document.querySelector('[data-pick]').textContent==='Wybierz'")
    p.click('[data-pid="0"][data-measure="events"]')
    p.locator('[data-occurrence]').first.click()
    p.go_back()
    p.wait_for_selector("#activityItems button")
    assert js("!$('rankDetail').hidden")
    print("OK zmiana pary, brak dopasowania, PID zero, nieprawidłowe daty i zakresy")
    p.goto(link)
    p.wait_for_function(suite["ready"])
    for day in ("2026-12-31","2027-01-01"):
        p.clock.set_fixed_time(day+"T12:00:00Z")
        assert js("latestDataQualitySeason()==='2026' && eventIndex[0].season==='2026'")
    data["players"][0],data["players"][1]=data["players"][1],data["players"][0]
    for rows in data["years"].values():
        for row in rows:
            if row[0]<2:
                row[0]=1-row[0]
    for year in ("2027","2028","2175"):
        data["years"][year]=[[i,9,9,0,0,0,0,0,2,5,4,0,0,0,14] for i in [0,1]]
        data["events"][year]=[[0,2,1,[],year+"-03-01"]]
        data["stats"]["rows"]+=2
        data["stats"]["events"]+=1
        data["stats"]["seasons"]+=1
        data["stats"]["to"]=year
        load()
        assert js("checkDatabaseUpdate({manual:true})")
        assert js("cmpPidA===1 && cmpPidB===0 && cmpResultRowsA.length===4")
        assert js(f"({keys})(cmpResultRowsA)")==expected
        assert js("y=>latestDataQualitySeason()===y && eventIndex[0].season===y && $('latestEvents').querySelector('[data-event-y]').dataset.eventY===y && catalogue(false).get('Krosno').some(r=>r.season===y)",year)
        js("goHome();openRanks('',{metric:'events'})")
        assert js("y=>$('rankForm').elements.year.value===y",year)
        p.click('[data-player="1"]')
        assert js("y=>filtered.length===1 && filtered[0][0]===y",year)
        p.goto(link)
        p.wait_for_function(suite["ready"])
    for ext in ["xlsx","xlsm"]:
        assert js("""async ([bytes,ext])=>{
          const db=await importWorkbook(new File([b64bytes(bytes)],'test.'+ext));
          progress(false);return [db.stats.to,db.stats.seasons,Object.keys(db.years)];
        }""",[excel(),ext])==["2175",3,["2027","2028","2175"]]
    js("goHome();openRanks('',{metric:'form',min:'1',period:'5'})")
    p.click('[data-pick="0"]')
    p.click('[data-pick="1"]')
    assert js("cmpResultRowsA.length===5 && cmpResultRowsB.length===5 && comparisonFilters().lastN===5")
    print("OK aktualizacje SHA, zmiana indeksów PID, 31 XII / 1 I, 2027, 2028, 2175, import XLSM/XLSX")
    assert not errors,errors


with suite["serve"]() as url, sync_playwright() as pw:
    load()
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    page=session(390,url)
    try:
        check(page)
    finally:
        if errors:
            print(errors)
        browser.close()
