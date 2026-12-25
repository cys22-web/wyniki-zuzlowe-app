"""Playwright + Chromium. WZDB 24bd643. Pass fixture folder, local URL and output folder."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

db = Path(sys.argv[1]).resolve()
url = sys.argv[2]
output = Path(sys.argv[3])
output.mkdir(parents=True, exist_ok=True)
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    page = browser.new_page(viewport={"width": 390, "height": 900}, has_touch=True,
                            service_workers="block", reduced_motion="reduce")
    page.set_default_timeout(45000)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("https://raw.githubusercontent.com/**", lambda route: route.fulfill(
        path=db / ("version.json" if "version.json" in route.request.url else "latest.wzdb"),
        headers={"Access-Control-Allow-Origin": "*"}))
    ready = "typeof DB !== 'undefined' && DB && eventIndex.length === 23199 && !updatePromise"
    page.goto(url)
    page.wait_for_function(ready)
    js = page.evaluate

    def search(name):
        page.fill("#q", name)
        page.locator("[data-global-hit]").filter(has_text=name).first.click()
        assert page.inner_text("#playerName") == name

    def capture(name):
        page.screenshot(path=output / (name + ".png"))

    def change(field, value):
        js("""([id,value])=>{
            const node=$(id);
            node.value=value;
            if (node.value!==value) throw Error(id + ' not available: ' + value);
            node.dispatchEvent(new Event(node.tagName==='INPUT'?'input':'change',{bubbles:true}));
        }""", [field,value])

    def criteria():
        return js("""[playerView,$('season').value,$('league').value,$('thresholdLine').value,
                   $('thresholdPoints').value,$('thresholdLast').value,$('thresholdPlace').value]""")

    z, k = "Bartosz Zmarzlik", "Brady Kurtz"
    assert js("$('keepProfile').checked && $('resultMode').value==='dense'")
    search(z)
    page.locator(".resultLine").first.locator("summary").tap()
    page.click("#loadMore")
    assert page.locator(".resultLine").count()==120
    assert js("document.querySelector('.resultLine').open")
    page.locator(".raceEvent").nth(65).click()
    assert page.locator("[data-participant-pid]").first.is_visible()
    page.click("#eventDetailBack")
    assert page.inner_text("#playerName")==z
    print("OK append, details and event navigation")
    page.click("#favBtn")
    page.click("#profileFilterToggle")
    page.select_option("#season","2026")
    page.select_option("#league","Ekstraliga")
    page.click("#profileFilterToggle")
    page.click("[data-player-view=threshold]")
    page.fill("#thresholdLine","10,5")
    page.select_option("#thresholdPoints","pointsBonus")
    page.click('[data-threshold-last="10"]')
    page.click('[data-threshold-place="HOME"]')
    expected = ["threshold","2026","Ekstraliga","10,5","pointsBonus","10","HOME"]
    assert criteria()==expected,criteria()
    for name in [z,k]:
        if name==k:
            search(name)
        assert criteria()==expected,criteria()
        assert js("filtered.length===7 && filtered.every(([y,r,i])=>y==='2026' && val(r[8])==='Ekstraliga' && rowHomeAwayMap[y][i]==='HOME')")
        assert js("filtered.map(([,r])=>val(r[1]))") == (["14","14","12","13+1","15","12","12+2"] if name==z else ["14","13+1","16+1","8+1","3+1","9","14+1"])
        js("scrollTo({top:$('profile').offsetTop-60,behavior:'instant'})")
        capture(name.split()[1])
    print("OK search and threshold",criteria())
    page.reload()
    page.wait_for_function(ready)
    assert criteria()==expected,criteria()
    js("goHome()")
    page.locator("#favGrid [data-pid]").first.click()
    assert criteria()==expected
    assert page.inner_text("#playerName")==z
    print("OK reload and favorite")
    js("setPlayerView('results')")
    change("resultMode","full")
    change("sort","old")
    page.locator("[data-profile-event-y]").first.click()
    page.locator("[data-participant-pid]").filter(has_not_text=z).first.click()
    assert criteria()==["results"]+expected[1:]
    assert js("$('resultMode').value==='full' && sortMode==='old'")
    js("selectPlayer(findPidByKey('bartosz zmarzlik'));clearProfileFiltersV45()")
    change("sort","new")
    change("resultMode","dense")
    change("season","2026")
    change("track","Lublin")
    card=page.locator(".resultLine").first
    for mode in ["dense","compact","full"]:
        change("resultMode",mode)
        assert card.locator(".raceHeats").is_visible()==(mode!="compact")
        assert card.locator(".raceNumber").count()==1
        assert card.locator(".raceTitle").inner_text().startswith("03.10.2026 · Lublin")
        assert card.locator(".raceRate b").inner_text()=="2,333"
        if mode=="compact":
            card.locator("summary").tap()
        text=card.inner_text()
        assert all(text.count(x)==1 for x in ["03.10.2026","Ekstraliga","Mecz o 3. miejsce","#13","14 pkt","3,3,d,3,2,3","Unia Leszno"]), text
        assert "Numer startowy:" not in text and "Biegi:" not in text
    print("OK participant and all modes")
    js("clearProfileFiltersV45();selectPlayer(findPidByKey('nicolas gomez'))")
    change("season","2026")
    change("track","Bahia Blanca")
    change("resultMode","dense")
    card=page.locator(".resultLine").filter(has_text="31.10.2026")
    assert card.locator(".raceRate b").inner_text()=="3,400"
    assert card.locator(".raceHeats").inner_text()=="3,3,3,3,3 · 2. miejsce w finale"
    assert card.locator(".raceNumber").inner_text()=="#2"
    assert card.locator(".raceSeries").inner_text()=="IM Argentyny (zimowe) · 4 runda"
    js("setPlayerView('form')")
    page.click('[data-form-limit="15"]')
    page.click('[data-form-metric="heat"]')
    search(z)
    assert js("filtered.length===0 && $('track').value==='Bahia Blanca' && formChartLimit==='15' && formChartMetric==='heat'")
    assert page.locator("#profileEmpty").is_visible()
    assert "brak dopasowania" in page.inner_text("#activeFilterChips")
    capture("brak")
    page.click("#profileEmpty button")
    assert js("filtered.length===currentAll.length && playerView==='form' && favorites().length && $('resultMode').value==='dense'")
    print("OK final, no results and clear")
    js("setPlayerView('stats')")
    js("$('playerTracks').open=true")
    page.select_option("#playerTracks [name=min]","5")
    page.select_option("#playerTracks [name=sort]","avg")
    search(k)
    assert page.input_value("#playerTracks [name=min]")=="5"
    assert page.input_value("#playerTracks [name=sort]")=="avg"
    js("setPlayerView('results');clearProfileFiltersV45();$('profileFilterToggle').click()")
    page.click("#multiTrackToggle")
    for t in ["Wrocław","Lublin"]:
        page.locator(f'[data-multi-track="{t}"]').check()
    page.check('input[name=multiTrackMode][value=exclude]')
    js("$('profileFilterToggle').click()")
    search(z)
    assert js("advancedTrackMode==='exclude' && advancedTrackSelection.size===2 && filtered.length>0 && filtered.every(([,r])=>!['Lublin','Wrocław'].includes(val(r[9])))")
    print("OK track analysis and multi-track")
    js("clearProfileFiltersV45();$('profileRange').open=true;$('profileFilterToggle').click()")
    for field,value in [("fromSeason","2025"),("toSeason","2026"),("fromDate","2026-10-01"),("toDate","2026-10-31"),("raceType","team")]:
        js("([key,v])=>{$(key).value=v;$(key).dispatchEvent(new Event('change'))}",[field,value])
    for width in [320,360,390,430,768,1024,1440,1920]:
        page.set_viewport_size({"width":width,"height":920})
        assert js("document.documentElement.scrollWidth<=innerWidth+1"),width
    search(k)
    assert js("filtered.length>0 && profileFilteredModel.every(r=>r.type==='team' && r.eventDate.startsWith('2026-10'))")
    change("within","Wrocław")
    change("sort","old")
    js("goHome()")
    page.reload()
    page.wait_for_function(ready)
    search(z)
    assert js("sortMode==='old' && $('within').value==='Wrocław' && $('fromSeason').value==='2025' && $('toDate').value==='2026-10-31'")
    print("OK date and season ranges, text, sort and relaunch")
    page.goto(url+"?player=brady%20kurtz&season=2026&league=Ekstraliga&view=threshold&line=9.5&track=Lublin")
    page.wait_for_function(ready)
    assert criteria()==["threshold","2026","Ekstraliga","9.5","points","0",""],criteria()
    assert js("$('track').value==='Lublin' && !$('within').value && !$('fromDate').value")
    js("$('clearFilters').click()")
    search(z)
    assert js("playerView==='threshold' && filtered.length===currentAll.length && !$('track').value")
    change("season","2026")
    page.click("#dataBtn")
    page.uncheck("#keepProfile")
    page.click("#closeData")
    search(k)
    assert js("!$('season').value && playerView==='results' && localStorage.getItem(profileKey)===null")
    page.goto(url)
    page.wait_for_function(ready)
    assert not js("$('keepProfile').checked")
    js("localStorage.setItem(keepKey,JSON.stringify('on'));localStorage.setItem(profileKey,'{broken')")
    page.reload()
    page.wait_for_function(ready)
    search(z)
    assert js("filtered.length===currentAll.length && playerView==='results'")
    assert not errors,errors
    print("OK explicit URL, reset, disabled memory and malformed storage")
    browser.close()
