"""Porównanie na identycznej lokalnej parze plików. Argumenty: db URL_660 URL_661 [liczba_par]."""
import json
import sys
import statistics
from pathlib import Path
from playwright.sync_api import sync_playwright

db = Path(sys.argv[1])
samples = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--enable-precise-memory-info"])
    for repeat in range(int(sys.argv[4]) if len(sys.argv)>4 else 3):
        for url in sys.argv[2:4][::(-1 if repeat%2 else 1)]:
            context = browser.new_context(service_workers="block", reduced_motion="reduce")
            page = context.new_page()
            page.route("https://raw.githubusercontent.com/**",lambda r:r.fulfill(
                path=db/("version.json" if "version.json" in r.request.url else "latest.wzdb"),
                headers={"Access-Control-Allow-Origin":"*"}))
            page.route("**/sample.wzdb", lambda r:r.fulfill(path=db/"latest.wzdb"))
            for phase in ("cold","warm"):
                page.goto(url)
                page.wait_for_function("DB && eventIndex.length && !updatePromise",timeout=90000)
                data = page.evaluate("""async()=>{
                  const sample={version:document.querySelector('.appVersion').textContent,
                    rows:DB.stats.rows,start:performance.now()};
                  const bytes=await (await fetch('sample.wzdb')).arrayBuffer();
                  let t=performance.now();
                  await parseWZDB(bytes);
                  sample.decode=performance.now()-t;
                  t=performance.now();
                  await openRanks('',{metric:'events',span:'career'});
                  sample.rank=performance.now()-t;
                  if (!$('rankTable').childElementCount) throw Error('rank');
                  hub.close();
                  await sleep(20);
                  const a=DB.players.length>2 && findPidByKey('chris harris')>=0?findPidByKey('chris harris'):0;
                  const b=findPidByKey('jason doyle')>=0?findPidByKey('jason doyle'):1;
                  t=performance.now();
                  selectPlayer(a);
                  sample.profile=performance.now()-t;
                  t=performance.now();
                  $('season').value=String(DB.stats.to);applyFilters();
                  sample.filter=performance.now()-t;
                  goHome();
                  t=performance.now();
                  openCompare();$('cmpA').value=DB.players[a][0];$('cmpB').value=DB.players[b][0];runComparison();
                  sample.compare=performance.now()-t;
                  if (!cmpResultRowsA.length || !cmpResultRowsB.length) throw Error('compare');
                  return sample;
                }""")
                cdp=context.new_cdp_session(page)
                cdp.send("HeapProfiler.collectGarbage")
                data["heap"]=cdp.send("Runtime.getHeapUsage")["usedSize"]/1048576
                cdp.detach()
                data["phase"]=phase
                samples.append(data)
                print(json.dumps(data),flush=True)
                page.evaluate("goHome()")
            context.close()
    browser.close()
for phase,version in sorted({(x['phase'],x['version']) for x in samples}):
    group=[x for x in samples if (x['phase'],x['version'])==(phase,version)]
    print(phase,version)
    for field in ('start','decode','rank','profile','filter','compare','heap'):
        seq=[x[field] for x in group]
        print(field,*(round(f(seq),1) for f in (statistics.median,min,max)))
