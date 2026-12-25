"""Use a fresh Chromium profile. Arguments: old PWA folder, new PWA folder, WZDB fixture folder."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright

old, new, db = (Path(s).resolve() for s in sys.argv[1:])
source = old
version = json.loads((old / "package.json").read_text())["version"]
target = json.loads((new / "package.json").read_text())["version"]
cache = "wz-v" + target.replace(".", "-") + "-preview"
manifest = json.loads((db / "version.json").read_text())
bad = False
errors = []


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=str(source))

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


def data(route):
    if "version.json" in route.request.url:
        version_info = dict(manifest, wzdb_sha256="a"*64) if bad else manifest
        payload = json.dumps(version_info).encode()
    else:
        payload = b"incomplete" if bad else (db / "latest.wzdb").read_bytes()
    route.fulfill(body=payload, headers={"Access-Control-Allow-Origin": "*"})


with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server, sync_playwright() as pw:
    url = f"http://127.0.0.1:{server.server_port}/"
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    context = browser.new_context()
    context.route("https://raw.githubusercontent.com/**", data)
    page = context.new_page()
    page.set_default_timeout(90000)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    ready = "typeof DB!='undefined' && DB && eventIndex.length===23199 && !updatePromise && navigator.serviceWorker.controller"
    page.goto(url)
    page.wait_for_function(ready)
    js = page.evaluate
    js("""selectPlayer(findPidByKey('bartosz zmarzlik'));toggleFav();goHome();
        localStorage.setItem('wz-theme','dark');localStorage.setItem('wz-results','full')""")
    if version == "6.5.0":
        js("openDataQuality()")
        page.locator(".dqIssue summary").first.click()
        review = page.locator("[data-review]").first
        key = review.get_attribute("data-review")
        review.select_option("W trakcie weryfikacji")
        review.select_option("Potwierdzony")
        js("goHome()")
    print("before",version,js("caches.keys()"),js("favorites()"))
    stored = "idbGet('customDB').then(x=>[x.savedAt,x.wzdb_sha256,x.blob.size])"
    before = js(stored)
    assert before[1] == manifest["wzdb_sha256"]
    # The previous worker guards the first installation against reload loops for 5 s.
    page.wait_for_function("!Object.keys(sessionStorage).some(k=>k.startsWith('wz-pwa-controller-reload-'))")
    source = new
    page.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)")
    page.wait_for_function("async key=>(await caches.keys()).includes(key)", arg=cache)
    print("new cache installed",cache)
    page.wait_for_function("document.querySelector('.appVersion')?.textContent==='v"+target+"'")
    page.wait_for_function(ready)
    assert js("caches.keys()") == [cache]
    assert js(stored) == before
    assert js("favorites().includes('bartosz zmarzlik') && document.documentElement.dataset.theme==='dark' && $('resultMode').value==='full'")
    if version == "6.5.0":
        js("openDataQuality()")
        history = js("key=>reviews.get(key).map(x=>x.status)",key)
        assert history == ["W trakcie weryfikacji","Potwierdzony"]
        assert review.input_value() == "Potwierdzony"
        print("OK audit history",history)
        js("goHome()")
    js("""selectPlayer(findPidByKey('bartosz zmarzlik'));
        $('season').value='2026';$('league').value='Ekstraliga';applyFilters();
        $('thresholdLine').value='10,5';$('thresholdPoints').value='pointsBonus';setPlayerView('threshold')""")
    bad = True
    js("checkDatabaseUpdate({manual:true})")
    assert js("!!databaseUpdateDiagnostics.lastError && eventIndex.length===23199")
    assert js(stored) == before
    bad = False
    assert js("checkDatabaseUpdate({manual:true,reason:'reset'})")
    assert js("playerView==='threshold' && filtered.length===18")
    js("goHome()")
    # Stop intercepting requests before simulating a disconnected network.
    context.unroute("https://raw.githubusercontent.com/**", data)
    page.wait_for_load_state("load")
    print("offline",page.url,js("caches.keys()"),js("document.querySelector('.appVersion').textContent"))
    context.set_offline(True)
    page.reload()
    page.wait_for_function(ready)
    js("selectPlayer(findPidByKey('brady kurtz'))")
    assert js("""playerView==='threshold' && $('season').value==='2026' && $('league').value==='Ekstraliga'
        && $('thresholdLine').value==='10,5' && $('thresholdPoints').value==='pointsBonus'
        && filtered.length===18 && favorites().includes('bartosz zmarzlik')""")
    if version == "6.5.0":
        assert js("key=>reviews.get(key).length",key)==2
    assert not errors,errors
    print("OK",version,"->",target,"automatic reload, cache, database, preferences, failed transfer, retry, offline profile")
    browser.close()
    server.shutdown()
