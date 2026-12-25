"""Median of paired Chromium samples. Arguments: WZDB fixture folder, 6.5.0 URL, 6.5.1 URL, optional width."""
from pathlib import Path
from statistics import median
import sys
import json
from playwright.sync_api import sync_playwright

db = Path(sys.argv[1])
width = int(sys.argv[4]) if len(sys.argv)>4 else 1440
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    pages, samples, errors = [], {}, []
    for version, url in zip(["6.5.0", "6.5.1"], sys.argv[2:4], strict=True):
        page = browser.new_page(viewport={"width":width, "height":1000}, has_touch=width<768, service_workers="block", reduced_motion="reduce")
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.route("https://raw.githubusercontent.com/**", lambda route: route.fulfill(
            path=db / ("version.json" if "version.json" in route.request.url else "latest.wzdb"),
            headers={"Access-Control-Allow-Origin":"*"}))
        page.goto(url)
        page.wait_for_function("DB && eventIndex.length === 23199 && !updatePromise", timeout=60000)
        assert page.text_content(".appVersion")=="v"+version
        page.evaluate("""()=>{
          const a=findPidByKey('bartosz zmarzlik'), b=findPidByKey('brady kurtz');
          const measure=fn=>{const t=performance.now();fn();document.body.offsetHeight;return performance.now()-t};
          window.sample=()=>{
            goHome();
            document.body.offsetHeight;
            const open=measure(()=>selectPlayer(a));
            const change=measure(()=>selectPlayer(b));
            const filter=measure(()=>{$('season').value='2026';applyFilters()});
            const count=filtered.length;
            clearProfileFiltersV45();
            document.body.offsetHeight;
            const long=measure(()=>{shown=600;renderResults()});
            if(document.querySelectorAll('.resultLine').length!==600)throw Error('Missing rows');
            return {open,change,filter,long,count};
          };
        }""")
        pages.append((version,page))
        samples[version]=[]
    for i in range(10):
        for version,page in (pages if i%2==0 else pages[::-1]):
            page.bring_to_front()
            sample = page.evaluate("sample()")
            if i>=2:
                samples[version].append(sample)
    assert len({r["count"] for group in samples.values() for r in group})==1
    assert not errors,errors
    result = {v:{k:round(median(r[k] for r in group),2) for k in group[0]} for v,group in samples.items()}
    print(json.dumps({"width":width,"median_ms":result,"samples":samples},indent=2))
    browser.close()
