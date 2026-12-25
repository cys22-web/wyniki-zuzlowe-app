"""Regression against the 16 December WZDB fixture. Run with db directory, URL and output directory."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
db = Path(sys.argv[1]).resolve()
url = sys.argv[2]
out = Path(sys.argv[3]).resolve()
out.mkdir(parents=True, exist_ok=True)
issues = []
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport={'width':390,'height':844},has_touch=True,service_workers='block',reduced_motion='reduce')
    p.on('pageerror',lambda e: (print('page error',e),issues.append(str(e))))
    p.route('https://raw.githubusercontent.com/**',lambda r:r.fulfill(path=db/('version.json' if 'version.json' in r.request.url else 'latest.wzdb'),headers={'Access-Control-Allow-Origin':'*'}))
    p.goto(url)
    p.wait_for_function("DB && eventIndex.length && !updatePromise",timeout=60000)
    e=p.evaluate
    print('ready ms',e('performance.now()'),e('eventIndex.length'))
    for key,action in [('search','globalSearch("zmarz")'),('profile',"selectPlayer(findPidByKey('bartosz zmarzlik'))"),('filter',"""$('season').value='2026';applyFilters()"""),('compare',"""openCompare();$('cmpA').value='Chris Harris';$('cmpB').value='Jason Doyle';runComparison()""")]:
        print(key,e("()=>{let t=performance.now();"+action+";document.body.offsetHeight;return performance.now()-t}"))
    assert e("eventIndex.find(x=>x.track==='Stanowice'&&x.competition.includes('Miko'))?.eventDate")=='2026-12-06'
    assert e("metricRecords(cmpRows(findPidByKey('bartosz zmarzlik'))).filter(x=>x.date==='2026-09-20'&&x.track==='Leszno').map(x=>[x.points,x.heats])")==[["14+1","3,3,3,3,2*"]]
    def capture(view):
        e("scrollTo({top:0,behavior:'instant'})")
        for w in [320,360,390,430,768,1024,1440,1920]:
            p.set_viewport_size({'width':w,'height':920})
            if e('document.documentElement.scrollWidth>innerWidth+1'):issues.append([mode,view,w,'overflow'])
            if w in [390,1440] and (view in ['home','stats','form','compare'] or view.startswith('new')):p.screenshot(path=out/f'{mode}-{view}-{w}.png')
        p.set_viewport_size({'width':390,'height':844})
    for mode in ['dark','light']:
        e("m=>{$('theme').value=m;$('theme').onchange()}",mode)
        assert e('document.documentElement.dataset.theme')==mode
        for view,cmd in [('home','goHome()'),('player',"selectPlayer(findPidByKey('bartosz zmarzlik'))"),('form',"setPlayerView('form')"),('stats',"setPlayerView('stats')"),('threshold',"setPlayerView('threshold')"),('events','openEvents()'),('detail',"openEventDetail('2026',DB.events['2026'].findIndex(([start])=>rowHomeAwayMap['2026'][start]==='HOME'))"),('compare',"openCompare();$('cmpA').value='Chris Harris';$('cmpB').value='Jason Doyle';runComparison()"),('menu',"$('dataBtn').click()"),('quality',"$('dataQualityBtn').click()")]:
            e(cmd)
            if view=='quality':p.wait_for_timeout(1000)
            if view=='form':
                p.locator('#formChart [data-form-event]').first.tap(timeout=3000)
                assert p.locator('#formChartValue button').count()
            if view=='compare':assert e("!!($('cmpOverall').compareDocumentPosition($('cmpCommonTitle'))&4)")
            capture(view)
        p.set_default_timeout(90000)
        p.wait_for_selector('[data-review]',state='attached',timeout=60000)
        p.locator('.dqIssue summary').first.click()
        r=p.locator('[data-review]').first
        key=r.get_attribute('data-review')
        r.select_option('Potwierdzony')
        assert r.input_value()=='Potwierdzony'
        r.select_option('Rozwiązany')
        p.locator('#reviewState').select_option('Rozwiązany')
        assert p.locator('[data-review]').count()==1
        p.locator('#reviewState').select_option('')
        p.locator('#coverage summary').click()
        p.locator('#coverageKey').select_option('month')
        assert p.locator('#coverageBody tr').count()>10
        p.locator('#coverage summary').click()
        p.locator('#compareFiles summary').click()
        if mode=='dark':
            p.locator('#beforeDB').set_input_files(db/'latest.wzdb')
            p.locator('#afterDB').set_input_files(db/'latest.wzdb')
            p.locator('#diffStart').click()
            p.wait_for_selector('#diffCSV',timeout=120000)
            assert '· 0' in p.inner_text('#diffSummary')
            with p.expect_download() as downloaded:p.locator('#diffCSV').click()
            assert 'kind,key,player' in downloaded.value.path().read_text()
            assert e("eventIndex.length===23199")
        else:
            p.locator('#afterDB').set_input_files(db/'version.json')
            p.locator('#diffStart').click()
            p.wait_for_function("$('diffSummary').innerText.includes('Sprawdź pliki')")
        p.locator('#compareFiles summary').click()
        capture('newAudit')
        p.locator('.dqIssue summary').first.click()
        capture('newIssue')
        e("goHome();selectPlayer(findPidByKey('bartosz zmarzlik'));setPlayerView('stats')")
        assert e("$('extendedStats').innerText.includes('Mediana')")
        e("setPlayerView('form');document.querySelector('[data-form-limit=\"15\"]').click()")
        assert e("$('periodStats').innerText.includes('poprzednich 15')")
        e("setPlayerView('threshold');document.querySelector('[data-threshold-event]').click()")
        assert p.locator('#eventDetail').is_visible()
        e("goHome();selectPlayer(findPidByKey('bartosz zmarzlik'));setPlayerView('stats');$('playerTracks').open=true")
        p.wait_for_selector('[data-track-index]')
        p.locator('#playerTracks [name=min]').select_option('5')
        p.locator('#playerTracks [name=sort]').select_option('avg')
        p.locator('#playerTracks').scroll_into_view_if_needed()
        capture('newTracks')
        p.locator('[data-track-index]').first.click()
        assert 'Wszystkie wyniki' in p.inner_text('.trackData')
        p.locator('.trackData button').first.click()
        assert p.locator('[data-track-index]').count()>0
        e("goHome();openRanks('Leszno')")
        p.wait_for_selector('[data-player]')
        assert p.locator('[data-player]').count()>1
        p.locator('#rankForm [name=metric]').select_option('median')
        p.wait_for_selector('[data-player]')
        capture('newRanks')
        p.locator('[data-player]').first.click()
        p.locator('#returnExplore').click()
        assert p.locator('#rankForm [name=track]').input_value()=='Leszno'
        p.locator('[data-pick]').first.click()
        p.locator('[data-pick]').nth(1).click()
        assert e("cmpPidA!==cmpPidB && $('cmpTrack').value==='Leszno'")
        e("goHome();openDirectory(false,'Leszno')")
        assert p.locator('#entity .eventCard').count()
        for i in [1,2,3,0]:
            p.locator(f'[data-pane="{i}"]').click()
            assert p.inner_text('#entityContent').strip()
        capture('newTrack')
        p.locator('#closeExplore').click()
        e("openDirectory(true)")
        p.locator('[data-entity]').first.click()
        p.locator('[data-pane="1"]').click()
        assert p.locator('[data-roster]').count()
        p.locator('[data-pane="3"]').click()
        assert 'Zdobyte' in p.inner_text('#entityContent')
        capture('newTeam')
        p.locator('#closeExplore').click()
    print('issues',issues)
    assert not issues
    b.close()
