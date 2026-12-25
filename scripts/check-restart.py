"""Two separate Chromium processes with one temporary profile. Arguments: WZDB folder, local URL."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

db = Path(sys.argv[1])
url = sys.argv[2]
errors = []
with TemporaryDirectory() as user_data, sync_playwright() as pw:
    for offline in [False, True]:
        context = pw.chromium.launch_persistent_context(
            user_data, executable_path="/usr/bin/chromium", offline=offline
        )
        if not offline:
            context.route("https://raw.githubusercontent.com/**", lambda route: route.fulfill(
                path=db / ("version.json" if "version.json" in route.request.url else "latest.wzdb"),
                headers={"Access-Control-Allow-Origin": "*"}))
        page = context.pages[0]
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.goto(url)
        page.wait_for_function(
            "typeof DB !== 'undefined' && DB && eventIndex.length === 23199 && !updatePromise && navigator.serviceWorker.controller",
            timeout=90000)
        js = page.evaluate
        if not offline:
            page.wait_for_function("!sessionStorage.getItem('wz-pwa-controller-reload-v651')")
            js("""selectPlayer(findPidByKey('bartosz zmarzlik'));toggleFav();
                  $('season').value='2026';$('league').value='Ekstraliga';applyFilters();
                  $('thresholdLine').value='10,5';$('thresholdPoints').value='pointsBonus';
                  setPlayerView('threshold');goHome()""")
            assert js("JSON.parse(localStorage.getItem(profileKey)).season==='2026'")
        else:
            assert not js("navigator.onLine")
            js("selectPlayer(findPidByKey('brady kurtz'))")
            assert js("""playerView==='threshold' && $('season').value==='2026' && $('league').value==='Ekstraliga'
                && $('thresholdLine').value==='10,5' && $('thresholdPoints').value==='pointsBonus'
                && filtered.length===18 && favorites().includes('bartosz zmarzlik')""")
        context.close()
        assert not errors, errors
        print("OK", "offline relaunch with saved filters, favorites and WZDB" if offline else "online startup and shutdown")
