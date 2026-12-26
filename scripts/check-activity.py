"""Local Chromium acceptance. Synthetic WZDB only. Run from repository root."""
import csv
import gzip
import hashlib
import json
import statistics
import sys
import tempfile
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

source = Path.cwd()
mode = sys.argv[1]
output = Path(sys.argv[2])
output.mkdir(parents=True, exist_ok=True)
errors = []


def fixture(large=False):
    strings = ["", "Australia", "Polska", "Liga testowa", "Puchar", "Krosno", "Toruń",
               "Pardubice", "Obiekt testowy", "3", "2", "0", "d", "w", "1"]
    players = [[f"Zawodnik {i:04d}", 1 if i < 2 else 2, "2007-01-02" if i != 3 else "", f"zawodnik {i:04d}"]
               for i in range(5389 if large else 135)]
    years, events = {}, {}

    def add(year, track, ids, date="", points=9, competition=4, teams=None, round_id=0):
        rows = years.setdefault(str(year), [])
        events.setdefault(str(year), []).append([len(rows), len(ids), 2 if teams else 1, teams or [], date])
        for pid in ids:
            rows.append([pid, points, points, 0, 0, 0, 0, 0, 3, track, competition, round_id, 0, 0, 14])

    if large:
        # Dodatkowe lata, ta sama liczebność obsady.
        seasons = 25 if mode=="growth" else 17
        for i in range(34000 if mode=="growth" else 23037):
            ids=[((i//seasons)*14+i%seasons+j) % len(players) for j in range(5 if i==23036 else 14)]
            # Keep one long history for checking both pagers on the same input.
            if i<120 and 0 not in ids:
                ids[0]=0
            add(2010+i%seasons, 5+i%4, ids,
                f"{2010+i%seasons}-05-{i%28+1:02d}", points=9+i%3)
    else:
        add(2026, 5, [0, 1, 0], "2026-03-01", 11)
        add(2026, 5, [0, 1], "2026-04-01", 12)
        add(2026, 5, [0, 1], "2026-05-01", 13)
        add(2026, 6, [0, 1], "2026-06-01", 9)
        add(2026, 7, [0, 1], "", 10)
        add(2025, 5, [0, 1], "2025-02-01")
        add(2025, 7, [0, 1], "2025-04-01", 10)
        add(2026, 0, [2], points=0)
        add(2026, 8, [3], "2026-04-19", 0)
        for i in range(5):
            add(2026, 6, list(range(4, 135)), f"2026-09-0{i+1}", 9+i%3, 3)
    return {"version":4,"strings":strings,"players":players,"years":years,"events":events,
            "stats":{"players":len(players),"rows":sum(map(len,years.values())),"events":sum(map(len,events.values())),
                     "seasons":len(years),"from":min(years),"to":max(years)}}


def packed(db):
    return gzip.compress(json.dumps(db, separators=(",",":")).encode(), mtime=0)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args):
        super().__init__(*args,directory=str(source))

    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        super().end_headers()

    def log_message(self,*args):
        pass


@contextmanager
def serve():
    with ThreadingHTTPServer(("127.0.0.1",0), Handler) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()


def session(pw, folder, url, payload, offline=False, pwa=False):
    ctx=pw.chromium.launch_persistent_context(folder,executable_path="/usr/bin/chromium",
        viewport={"width":390,"height":920},has_touch=True,reduced_motion="reduce",
        service_workers="allow" if pwa else "block",offline=offline,
        args=["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
    if not offline:
        manifest=json.dumps({"version":4,"wzdb_sha256":hashlib.sha256(payload).hexdigest(),
                             "built":"2026-01-01T00:00:00Z"}).encode()

        def mock(route):
            if route.request.url.startswith(url):
                return route.continue_()
            if route.request.url.startswith("https://raw.githubusercontent.com/"):
                return route.fulfill(body=manifest if "version.json" in route.request.url else payload,
                                     headers={"Access-Control-Allow-Origin":"*"})
            route.abort()
        ctx.route("**/*",mock)
    page=ctx.pages[0]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda e: print(e.text[:140]) if e.type=="error" and "Failed to load" not in e.text else None)
    page.set_default_timeout(60000)
    page.goto(url)
    page.wait_for_function(ready+(" && navigator.serviceWorker.controller" if pwa else ""))
    assert not errors,errors
    return ctx,page


ready="typeof DB!=='undefined' && DB && eventIndex.length && !updatePromise"


def check(page):
    js=page.evaluate
    def choose(key,v):
        page.select_option(f'#rankForm [name={key}]',v)
        page.wait_for_function("$('rankStatus').textContent!=='Obliczanie…'")

    def values(pid=0):
        return js("""pid=>Array.from(document.querySelectorAll('[data-pid="'+pid+'"][data-measure]'),b=>Number(b.lastChild.textContent))""",pid)

    def back():
        page.click("#rankBack")

    def capture(name):
        page.screenshot(path=output/(name+".png"))

    page.click("#rankOpen")
    page.wait_for_selector("[data-player]")
    assert page.input_value("[name=metric]")=="heatAvg"
    assert page.input_value("#rankForm [name=min]")=="5"
    choose("metric","form")
    assert page.locator("[data-player]").count()>0
    choose("metric","sd")
    assert page.locator("[data-player]").count()>0
    assert page.inner_text('[data-player="4"]').endswith("0004")
    assert page.locator('#rankTable tbody tr').filter(has_text="Zawodnik 0004").locator("strong").inner_text()=="1,10"
    choose("metric","form")
    assert page.locator('#rankTable tbody tr').filter(has_text="Zawodnik 0004").locator("strong").inner_text()=="2,00"
    print("OK legacy defaults, form, sd")
    choose("metric","events")
    assert page.input_value("#rankForm [name=year]")=="2026"
    assert values()==[5,3,2],values()
    assert page.locator("#rankTable tbody tr").count()==60
    choose("span","range")
    assert values()==[7,3,2]
    choose("first","2026")
    choose("last","2025")
    assert "późniejszy" in page.inner_text("#rankStatus")
    choose("span","career")
    assert values()==[7,3,2]
    choose("span","year")
    for metric in ("events","tracks","countries"):
        choose("metric",metric)
        assert values()==[5,3,2]
        choose("year","2025")
        assert values()==[2,2,2]
        choose("year","2026")
    js("""()=>{for(const y of ['2025','2026','2025']){
        const n=$('rankForm').elements.namedItem('year');n.value=y;n.dispatchEvent(new Event('change',{bubbles:true}))}}""")
    page.wait_for_function("$('rankStatus').textContent!=='Obliczanie…'")
    assert values()==[2,2,2]
    choose("metric","tracks")
    assert values()==[2,2,2]
    choose("year","2026")
    page.click("#rankForm summary")
    choose("nation","Australia")
    assert page.locator("#rankTable tbody tr").count()==2
    choose("metric","countries")
    assert page.locator("#rankTable tbody tr").count()==2
    choose("age","senior")
    assert "Brak wyników" in page.inner_text("#rankStatus")
    choose("age","")
    choose("nation","")
    page.click("#rankForm summary")
    print("OK filters, all years, reversed range, race")
    for theme in ["light","dark"]:
        js("v=>{$('theme').value=v;$('theme').onchange()}",theme)
        for width in [320,390,768,1440]:
            page.set_viewport_size({"width":width,"height":920})
            for metric in ("events","tracks","countries"):
                js("hub.scrollTop=0")
                choose("metric",metric)
                assert js("hub.scrollWidth<=hub.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1"),width
                assert values()==[5,3,2],values()
                if width in [390,1440]:capture(f"{theme}-{width}-{metric}")
                button=page.locator(f'[data-measure={metric}][data-pid="0"]')
                if width<768: button.tap()
                else: button.press("Enter")
                assert page.locator("#activityItems button").count()=={"events":5,"tracks":3,"countries":2}[metric]
                assert js("hub.scrollWidth<=hub.clientWidth+1")
                if width in [390,1440]:capture(f"{theme}-{width}-{metric}-detail")
                if metric!="events":
                    page.locator("[data-group]").first.click()
                    assert page.locator("[data-occurrence]").count()==(3 if metric=="tracks" else 4)
                page.locator("[data-occurrence]").first.click()
                assert page.locator("#eventDetail").is_visible()
                page.click("#returnExplore")
                assert page.locator("#rankDetail").is_visible()
                if metric!="events":back()
                back()
                assert page.input_value("#rankForm [name=metric]")==metric
            print("OK",theme,width,"3 metrics and details")
    page.click("#rankMore")
    page.click("#rankMore")
    assert values(2)==[1,0,0]
    page.locator('[data-measure=countries][data-pid="2"]').click()
    assert "Kraj nieustalony" in page.inner_text("#activityItems")
    capture("missing")
    back()
    top=js("hub.scrollTop")
    page.locator('[data-player="2"]').click()
    assert js("currentPid===2")
    page.click("#returnExplore")
    assert abs(js("hub.scrollTop")-top)<3
    assert page.locator("#rankTable tbody tr").count()==135
    page.locator('[data-pick="0"]').click()
    page.locator('[data-pick="1"]').click()
    assert js("cmpPidA===0 && cmpPidB===1")
    page.click("#returnExplore")
    assert page.locator("#rankTable tbody tr").count()==135
    choose("metric","form")
    assert page.input_value("#rankForm [name=min]")=="5"
    assert js("!document.querySelector('#rankForm [name=period]').disabled")
    print("OK paging, unknown, profile, compare, return, scroll")
    page.click("#closeExplore")
    js("selectPlayer(0);$('season').value='2025';applyFilters();setPlayerView('threshold');selectPlayer(1)")
    assert js("playerView==='threshold' && filtered.length===2")
    js("selectPlayer(2)")
    assert js("filtered.length===0 && $('season').value==='2025' && !$('profileEmpty').classList.contains('hidden')")
    js("$('keepProfile').click();selectPlayer(1)")
    assert js("!$('season').value && playerView==='results'")
    js("$('keepProfile').click();$('season').value='2026';applyFilters();persistHistoryContext()")
    page.goto(page.url.split("?")[0]+"?player=zawodnik%200000&season=2025&view=threshold&line=9.5")
    page.wait_for_function(ready)
    assert js("currentPid===0 && playerView==='threshold' && $('season').value==='2025' && filtered.length===2")
    js("setPlayerView('results')")
    assert js("$('resultMode').value==='dense' && !!document.querySelector('.raceHeats')")
    for mode_name in ("compact","full","dense"):
        page.select_option("#resultMode",mode_name)
        assert page.locator(".raceHeats").first.is_visible()==(mode_name!="compact")
    print("OK profile memory, empty, disabled, explicit URL and result modes")
    js("goHome();openDataQuality()")
    page.locator("#compareFiles summary").click()
    def diff(score):
        db=fixture()
        db["years"]={"2026":[db["years"]["2026"][0]]*2}
        db["events"]={"2026":[[i,1,2,[{"name":"X","score":score if i else "3"},{"name":"Y","score":"2"}],f"2026-02-0{i+1}"] for i in range(2)]}
        db["stats"].update({"rows":2,"seasons":1,"events":2})
        return {"name":"demo.wzdb","mimeType":"application/gzip","buffer":packed(db)}
    page.locator("#beforeDB").set_input_files(diff("3"))
    for score,n in [("3",0),("4",1)]:
        page.locator("#afterDB").set_input_files(diff(score))
        page.click("#diffStart")
        with page.expect_download() as downloaded:page.click("#diffCSV")
        with downloaded.value.path().open(encoding="utf-8-sig",newline="") as fp:
            rows=list(csv.DictReader(fp))
        assert len(rows)==n,rows
        if n:
            assert rows[0]["kind"]=="Niejednoznaczne wydarzenia · weryfikacja"
            assert rows[0]["kind"] in page.inner_text("#diffSummary")
            capture("diff")
    print("OK worker gzip, CSV, identical files and teams")
    js("goHome();openRanks();$('rankForm').elements.metric.value='events';$('rankForm').requestSubmit();hub.close()")
    page.wait_for_timeout(150)
    assert not js("$('rankTable').childElementCount")
    js("""async()=>{openRanks();$('rankForm').elements.metric.value='events';$('rankForm').requestSubmit();
        const next=structuredClone(DB); next.players[0][0]='Nowy 0000';await activateDB(next)}""")
    page.wait_for_timeout(150)
    assert js("!hub.open && !$('rankForm')")
    js("openRanks()")
    choose("metric","events")
    assert page.inner_text('[data-player="0"]')=="Nowy 0000"
    print("OK close, DB swap during calculation")
    assert not errors,errors


def check_ranking_links(page, context):
    page.click("#rankOpen")
    page.select_option("#rankForm [name=metric]", "events")
    page.select_option("#rankForm [name=venueCountry]", "Australia")
    page.wait_for_function("!document.getElementById('rankCopy').disabled")
    assert page.locator('[data-pid="0"][data-measure="events"]').inner_text().endswith("2")
    page.fill("#rankTrackSearch", "ipswich")
    assert page.locator('#rankForm [name=venueTrack] option').all_text_contents() == [
        "Wszystkie", "Ipswich (AUS)", "Ipswich (GBR)"]
    page.fill("#rankTrackSearch", "Masarna")
    assert page.locator('#rankForm [name=venueTrack] option').all_text_contents() == [
        "Wszystkie", "Avesta"]
    page.select_option("#rankForm [name=venueCountry]", "")
    page.select_option("#rankForm [name=venueTrack]", "avesta")
    page.wait_for_function("!document.getElementById('rankCopy').disabled")
    assert page.locator('[data-pid="1"][data-measure="events"]').inner_text().endswith("2")

    context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.click("#rankCopy")
    page.wait_for_function("navigator.clipboard.readText().then(s=>s.includes('rank.venueTrack=avesta'))")
    link = page.evaluate("navigator.clipboard.readText()")
    page.goto(link)
    page.wait_for_function(ready)
    page.wait_for_function("!document.getElementById('rankCopy').disabled")
    assert page.input_value("#rankForm [name=venueTrack]") == "avesta"
    assert page.input_value("#rankForm [name=metric]") == "events"
    assert page.locator('[data-pid="1"][data-measure="events"]').inner_text().endswith("2")
    page.locator('[data-pid="1"][data-measure="events"]').click()
    page.locator("#activityItems button").first.click()
    page.wait_for_selector("#eventDetail", state="visible")
    page.go_back()
    page.wait_for_function("!document.getElementById('rankCopy').disabled")
    assert page.input_value("#rankForm [name=venueTrack]") == "avesta"
    page.click("#closeExplore")
    page.wait_for_function("!new URL(location.href).searchParams.has('rank.venueTrack')")
    page.click("#rankOpen")
    page.click("#closeExplore")
    page.wait_for_function("new URL(location.href).searchParams.get('view') !== 'rankings'")

    page.evaluate("openDataQuality()")
    page.click("#missingLocations summary")
    assert page.locator("#missingLocationRows [data-location-event]").count() == 2
    with page.expect_download() as downloaded:
        page.click("#missingLocationExport")
    with Path(downloaded.value.path()).open(encoding="utf-8-sig", newline="") as stream:
        issues = list(csv.DictReader(stream))
    assert {issue["reason"] for issue in issues} == {"Tor i kraj nieustalone", "Kraj nieustalony"}
    page.locator("#missingLocationRows [data-location-event]").first.click()
    page.wait_for_selector("#eventDetail", state="visible")
    page.go_back()
    page.wait_for_selector("#missingLocationRows [data-location-event]", state="visible")
    assert page.locator("#missingLocations").get_attribute("open") is not None
    assert not errors, errors
    print("OK venue country, aliases, ambiguous track names, ranking links, history, missing locations and CSV")


def ranking_fixture():
    db = fixture()
    strings = db["strings"]
    def add(track, league, pid, day):
        for value in (track, league):
            if value not in strings:
                strings.append(value)
        rows = db["years"]["2026"]
        db["events"]["2026"].append([len(rows), 1, 1, [], f"2026-10-{day}"])
        rows.append([pid, 9, 9, 0, 0, 0, 0, 0, strings.index(league),
                     strings.index(track), 4, 0, 0, 0, 14])
    add("Gillman", "International", 0, "01")
    add("Ipswich", "Australia", 0, "02")
    add("Ipswich", "Championship", 0, "03")
    add("Masarna", "Allsvenskan", 1, "04")
    add("Avesta", "Szwecja", 1, "05")
    db["stats"]["rows"] += 5
    db["stats"]["events"] += 5
    return db


def main():
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder, serve() as url:
        payload=packed(ranking_fixture() if mode=="ranking-links" else fixture(mode in ("bench","growth")))
        if mode=="upgrade":
            upgrade(pw,folder,url,payload)
            return
        ctx,page=session(pw,folder,url,payload)
        try:
            if mode in ("bench","growth"):bench(page)
            elif mode=="ranking-links":check_ranking_links(page,ctx)
            else:check(page)
        except Exception:
            page.screenshot(path=output/"error.png")
            print(errors)
            raise
        finally:
            ctx.close()


def upgrade(pw,folder,url,payload):
    global source
    target=source
    source=Path(sys.argv[3]).resolve()
    old_version=json.loads((source / "package.json").read_text())["version"]
    new_version=json.loads((target / "package.json").read_text())["version"]
    release=tuple(map(int, new_version.split(".")))
    old_key="wz-pwa-controller-reload-v"+old_version.replace(".", "")
    old_cache="wz-v"+old_version.replace(".", "-")+"-preview"
    new_cache="wz-v"+new_version.replace(".", "-")+"-preview"
    ctx,page=session(pw,folder,url,payload,pwa=True)
    js=page.evaluate
    page.wait_for_function("key=>!sessionStorage.getItem(key)", arg=old_key)
    assert page.text_content(".appVersion")=="v"+old_version
    assert js("caches.keys()")==[old_cache]
    js("""selectPlayer(0);toggleFav();$('season').value='2025';applyFilters();
        $('thresholdLine').value='10,5';$('thresholdPoints').value='pointsBonus';
        setPlayerView('threshold');$('resultMode').value='compact';$('resultMode').onchange();
        $('theme').value='dark';$('theme').onchange();goHome();openDataQuality()""")
    page.locator(".dqIssue summary").first.click()
    status=page.locator("[data-review]").first
    key=status.get_attribute("data-review")
    for value in ["W trakcie weryfikacji","Potwierdzony"]:
        status.select_option(value)
    js("goHome()")
    record="idbGet('customDB').then(x=>[x.savedAt,x.wzdb_sha256,x.blob.size])"
    before=js(record)
    assert before[1]==hashlib.sha256(payload).hexdigest()
    # History API replacements also emit framenavigated. Count full documents.
    page.add_init_script("sessionStorage.testDocumentCount=Number(sessionStorage.testDocumentCount||0)+1")
    source=target
    js("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)")
    page.wait_for_function("v=>document.querySelector('.appVersion')?.textContent==='v'+v", arg=new_version)
    page.wait_for_function(ready)
    page.wait_for_timeout(6000)
    assert js("sessionStorage.testDocumentCount")=="1",js("sessionStorage.testDocumentCount")
    print(f"OK same origin {old_version} -> {new_version}, one controller reload")
    for offline in [False,True]:
        if offline:
            ctx,page=session(pw,folder,url,payload,offline=True,pwa=True)
            js=page.evaluate
            assert not js("navigator.onLine")
        assert js("caches.keys()")==[new_cache]
        assert js(record)==before
        assert js("favorites().includes('zawodnik 0000') && document.documentElement.dataset.theme==='dark' && $('resultMode').value==='compact'")
        js("selectPlayer(1)")
        assert js("playerView==='threshold' && $('season').value==='2025' && filtered.length===2 && $('thresholdLine').value==='10,5' && $('thresholdPoints').value==='pointsBonus'")
        js("goHome();openDataQuality()")
        assert js("key=>reviews.get(key).map(x=>x.status)",key)==["W trakcie weryfikacji","Potwierdzony"]
        page.wait_for_selector("[data-review]",state="attached")
        assert page.locator("[data-review]").first.input_value()=="Potwierdzony"
        js("goHome();openRanks()")
        page.select_option("#rankForm [name=metric]","countries")
        assert page.inner_text('[data-pid="0"][data-measure=countries]').endswith("2")
        if release >= (6, 5, 3):
            assert js("""["Berwick", "Gillman"].map(track=>WZLocations.resolve({track, season:2026}).country)""")==[
                "Wielka Brytania","Australia"]
        if release >= (6, 5, 4):
            assert js("""[["Ipswich","Championship"], ["Newcastle","Premiership"], ["Ipswich (AUS)","Australia"]]
                .map(([track, league])=>WZLocations.resolve({track, league, season:2026}).country)""")==[
                "Wielka Brytania","Wielka Brytania","Australia"]
        if release >= (6, 5, 5):
            assert js("""["Fjelsted","Thurrock","Terenzano","Auburn","City of Industry","Wolfslake",
                "Moorwinkelsdam","Moorwinkelsdamm","Dohren","Elgane","Lamothe Landerron","Lamothe-Landerron"]
                .map(track=>WZLocations.resolve({track, season:2026, league:"International"}).country)""")==[
                "Dania","Wielka Brytania","Włochy","USA","USA","Niemcy",
                "Niemcy","Niemcy","Niemcy","Norwegia","Francja","Francja"]
        if release >= (6, 5, 6):
            assert js("""["Grudziądza","Luedinghausen","Albury-Wodonga","Balkbrug","Mjosa","Lejonen","Tayac"]
                .map(track=>WZLocations.resolve({track, season:2026}).country)""")==[
                "Polska","Niemcy","Australia","Holandia","Norwegia","Szwecja","Francja"]
        if release >= (6, 5, 7):
            assert js("""["Swingfield","St. Macaire","Forus","Zweibruecken","Walkerville","Napean","Natsbach"]
                .map(track=>WZLocations.resolve({track, season:2026}).country)""")==[
                "Wielka Brytania","Francja","Norwegia","Niemcy","RPA","Australia","Austria"]
        if release >= (6, 5, 8):
            assert js("""["Masarna","Avesta","Queensland","Kent","Niska"]
                .map(track=>WZLocations.resolve({track, season:2026}).country)""")==[
                "Szwecja","Szwecja","Australia","Wielka Brytania","Niemcy"]
            assert js("WZLocations.resolve({track:'Masarna', season:2016}).label")=="Avesta"
        if release >= (6, 5, 9):
            assert js("""["Welland","Industry Hills","Jarfalla","Kohtla Nymme","Sybin","Mozires"]
                .map(track=>WZLocations.resolve({track, season:2026}).country)""")==[
                "Kanada","USA","Szwecja","Estonia","Rumunia","Francja"]
            assert js("WZLocations.resolve({track:'#N/A', season:2013}).track")==""
        print("OK","offline process restart" if offline else "after upgrade","cache, DB, filters, favorites, mode, theme, review history, countries")
        assert not errors,errors
        ctx.close()


def bench(page):
    page.set_viewport_size({"width":1440,"height":1000})
    js=page.evaluate
    if mode=="growth":
        assert js("DB.stats.rows===475991 && eventIndex.length===34000 && eventIndex[0].season==='2034'")
    else:
        assert js("DB.stats.rows===322509 && eventIndex.length===23037")
    print("Chromium",page.context.browser.version if page.context.browser else js("navigator.userAgent"),"1440x1000",js("DB.stats"))
    js("""()=>{
        const f={metric:"events",from:"",to:"",minimum:"1"};
        window.sample=async()=>{
            const cache=WZActivity.createCache(DB,eventIndex);
            async function measure(filters){
                const start=performance.now();
                const data=await cache(filters,()=>true,sleep);
                const sorted=WZActivity.order(data.rows,filters.metric);
                if(sorted.length!==5389)throw Error('Missing people');
                return performance.now()-start;
            }
            const first=await measure(f), repeated=await measure(f);
            const year=await measure({...f,from:"2026",to:"2026"});
            const start=performance.now();
            openRanks();
            const form=$('rankForm');
            form.elements.metric.value='events';
            form.elements.span.value='career';
            await form.onchange();
            document.body.offsetHeight;
            if(document.querySelectorAll('#rankTable tbody tr').length!==60)throw Error('Missing rows');
            const visible=performance.now()-start;
            hub.close();
            await sleep(0);
            return {first,repeated,year,visible};
        }
    }""")
    runs=[]
    for i in range(6):
        result=js("sample()")
        print("warmup" if not i else "trial",i,result)
        if i:runs.append(result)
    print("median_ms",json.dumps({k:round(statistics.median(r[k] for r in runs),2) for k in runs[0]}))
    js("""async()=>{openRanks();const f=$('rankForm');f.elements.metric.value='events';
           f.elements.span.value='career';await f.onchange()}""")
    page.click('[data-pid="0"][data-measure="events"]')
    assert page.locator("[data-occurrence]").count()==60
    page.click("#detailMore")
    assert page.locator("[data-occurrence]").count()==120
    page.locator("[data-occurrence]").nth(67).click()
    page.click("#returnExplore")
    assert page.locator("[data-occurrence]").count()==120
    page.click("#rankBack")
    page.click("#closeExplore")
    js("selectPlayer(0)")
    page.locator(".resultLine").first.locator("summary").click()
    page.click("#loadMore")
    assert page.locator(".resultLine").count()==120 and js("document.querySelector('.resultLine').open")
    page.locator(".raceEvent").nth(65).click()
    assert page.locator("#eventDetail").is_visible()
    print("OK 60 + 60 rows, expanded entry preserved, event from second page")
    assert not errors,errors


if __name__=="__main__":
    main()
