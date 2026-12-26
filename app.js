
const DATA_B64=null;
const DATA_URL="data.json.gz";
let DB=null,STR=null,DB_RECORD=null,updatePromise=null,lastVersionCheckAt=0,playerRefs=[],playerSearchIndex=[],globalSearchIndex=[],globalSearchResults=[],currentPid=null,currentAll=[],filtered=[],shown=60,sortMode='new',deferredInstall=null;
const globalSearchDiagnostics={buildMs:null,lastSearchMs:null,lastQuery:'',entries:0};
const databaseUpdateDiagnostics={localVersion:null,availableVersion:null,lastAttempt:null,lastSuccess:null,lastUpdated:null,lastError:null,lastReason:null};
const UPDATE=WZDBUpdate;
const CORE=WZAppCore;
function eventDateForRow(season,rowIndex){const ei=eventFromRow(season,rowIndex);return ei===null?'':eventData(season,ei)?.eventDate||''}
function sortResultRefs(rows,direction=sortMode){const model=(rows||[]).map(([season,row,rowIndex],fallback)=>{const order=Number.isInteger(rowIndex)?rowIndex:fallback;return {season,order,eventDate:eventDateForRow(season,order),ref:[season,row,rowIndex]}});return CORE.sortPlayerResults(model,direction).map(record=>record.ref)}
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ł/g,'l').trim().replace(/\s+/g,' ');
const clean=s=>String(s??'').trim().replace(/\s+/g,' '), val=i=>i?STR[i]:'';
const sleep=()=>new Promise(r=>setTimeout(r,0));
function b64bytes(s){const bin=atob(s),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a}
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.remove('hidden');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.add('hidden'),2600)}
function progress(on,title='',detail='',pct=0){$('progress').classList.toggle('hidden',!on);if(on){$('progressTitle').textContent=title;$('progressDetail').textContent=detail;$('progressBar').style.width=Math.max(0,Math.min(100,pct))+'%'}}
function setProgress(title,detail,pct){progress(true,title,detail,pct)}
function fmtDate(s){if(!s)return '';const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[3]}.${m[2]}.${m[1]}`:s}
function fmtBirthDate(s){return UPDATE.formatBirthDateWithAge(s)}
function excelDate(v){const s=clean(v);if(!s||s==='?'||s==='#VALUE!'||s==='-')return '';if(/^\d+(?:\.\d+)?$/.test(s)){const n=Number(s);if(n>10000&&n<80000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(n)*86400000);return d.toISOString().slice(0,10)}}return s}
function basePoints(s){return CORE.basePoints(s)}
function getJSON(k,d){try{return JSON.parse(localStorage.getItem(k)||'')||d}catch{return d}}
function favorites(){return getJSON('wz2:favs',[])} function recents(){return getJSON('wz2:recent',[])}
function setList(k,a){try{localStorage.setItem(k,JSON.stringify(a))}catch{}}
function findPidByKey(k){
  if(!k)return -1;
  const exact=DB.players.findIndex(p=>p[3]===k);
  if(exact>=0)return exact;
  // Stare linki usuwały ł. Przy kolizji nie wybieramy zawodnika na ślepo.
  const legacy=DB.players.flatMap((p,i)=>norm(p[3])===k?[i]:[]);
  return legacy.length===1 ? legacy[0] : -1;
}

async function ungzipBytes(bytes){if(!('DecompressionStream'in window))throw Error('Przeglądarka nie obsługuje dekompresji GZIP. Użyj aktualnego Chrome, Edge lub Safari.');const s=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));return await new Response(s).text()}
async function loadDefault(){let text;if(DATA_B64){text=await ungzipBytes(b64bytes(DATA_B64))}else{const r=await fetch(DATA_URL);if(!r.ok)throw Error('Nie można odczytać wbudowanej bazy.');const s=r.body.pipeThrough(new DecompressionStream('gzip'));text=await new Response(s).text()}return JSON.parse(text)}
function openIDB(){return new Promise((res,rej)=>{if(!('indexedDB'in window)){rej(Error('Brak IndexedDB'));return}const q=indexedDB.open('wyniki-zuzlowe-v2',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function idbGet(k){const db=await openIDB();return await new Promise((res,rej)=>{const q=db.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function idbPut(k,v){const db=await openIDB();return await new Promise((res,rej)=>{const q=db.transaction('kv','readwrite').objectStore('kv').put(v,k);q.onsuccess=()=>res();q.onerror=()=>rej(q.error)})}
async function idbDel(k){const db=await openIDB();return await new Promise((res,rej)=>{const q=db.transaction('kv','readwrite').objectStore('kv').delete(k);q.onsuccess=()=>res();q.onerror=()=>rej(q.error)})}
async function saveCustomDB(db,metadata={},compressedBytes=null){const now=new Date().toISOString();let blob,encoding;if(compressedBytes){blob=new Blob([compressedBytes],{type:'application/gzip'});encoding='gzip'}else{const txt=JSON.stringify(db);if('CompressionStream'in window){const s=new Blob([txt]).stream().pipeThrough(new CompressionStream('gzip'));blob=await new Response(s).blob();encoding='gzip'}else{blob=new Blob([txt],{type:'application/json'});encoding='text'}}const record={blob,encoding,source:db.source,savedAt:now,built:metadata.built||db.built||now,wzdb_sha256:metadata.wzdb_sha256||null,source_sha256:metadata.source_sha256||null,lastChecked:metadata.lastChecked||null,lastUpdatedAt:metadata.lastUpdatedAt||now};await idbPut('customDB',record);DB_RECORD=record;return record}
async function loadStoredDB(){try{const record=await idbGet('customDB');if(!record||!record.blob)return null;let text;if(record.encoding==='gzip'){const s=record.blob.stream().pipeThrough(new DecompressionStream('gzip'));text=await new Response(s).text()}else text=await record.blob.text();return {db:JSON.parse(text),record}}catch(e){console.warn('Nie można odczytać lokalnej bazy WZDB.',e);return null}}
async function loadCustomDB(){const stored=await loadStoredDB();return stored?.db||null}

function renderDatabaseMeta(){if(!DB)return;const automatic=!!DB_RECORD?.wzdb_sha256;$('dbStatus').textContent=automatic?'Automatyczna aktualizacja aktywna':'Baza lokalna • oczekuje na synchronizację';$('dbVersion').textContent=UPDATE.formatLocalDateTime(DB_RECORD?.built||DB.built);$('dbLastChecked').textContent=UPDATE.formatLocalDateTime(DB_RECORD?.lastChecked);if(automatic){$('sourceName').textContent='Automatyczna baza WZDB';$('dbInfo').textContent=`${DB.stats.rows.toLocaleString('pl-PL')} wyników • ${UPDATE.formatLocalDateTime(DB_RECORD.built)}`}}
function validateDownloadedDB(db){if(!db||db.version!==4||!Array.isArray(db.strings)||db.strings[0]!==''||!Array.isArray(db.players)||!db.years||typeof db.years!=='object'||!db.stats||!Number.isFinite(db.stats.rows)||!Number.isFinite(db.stats.players))throw Error('Pobrany plik nie jest prawidłową bazą WZDB v4.');if(db.players.length!==db.stats.players||Object.values(db.years).reduce((sum,rows)=>sum+rows.length,0)!==db.stats.rows)throw Error('Niekompletna baza WZDB.');return db}
async function parseWZDB(bytes){return validateDownloadedDB(JSON.parse(await ungzipBytes(bytes)))}
async function activateUpdatedDB(db){const playerKey=currentPid!==null&&DB?.players?.[currentPid]?.[3];await activateDB(db);if(playerKey){const pid=findPidByKey(playerKey);if(pid>=0)selectPlayer(pid)}}
function updateDiagnosticLog(reason,availableVersion=null,error=null){databaseUpdateDiagnostics.localVersion=DB_RECORD?.wzdb_sha256||null;databaseUpdateDiagnostics.availableVersion=availableVersion?.wzdb_sha256||databaseUpdateDiagnostics.availableVersion;databaseUpdateDiagnostics.lastUpdated=DB_RECORD?.lastUpdatedAt||DB_RECORD?.savedAt||null;databaseUpdateDiagnostics.lastError=error?(error.message||String(error)):null;databaseUpdateDiagnostics.lastReason=reason;console.info('[WZDB] Stan aktualizacji',{...databaseUpdateDiagnostics})}
window.getWZDBDiagnostics=()=>({...databaseUpdateDiagnostics});
async function checkDatabaseUpdate({manual=false,firstRun=false,reason='background'}={}){if(updatePromise)return updatePromise;updatePromise=(async()=>{const showProgress=!DB&&(manual||firstRun),previousDB=DB,previousRecord=DB_RECORD;let checkedAt=null,availableVersion=null;databaseUpdateDiagnostics.lastAttempt=new Date().toISOString();databaseUpdateDiagnostics.lastReason=reason;try{const result=await UPDATE.synchronizeDatabase({localRecord:reason==="reset"?null:DB_RECORD,fetchVersionImpl:()=>UPDATE.fetchVersion(),downloadDatabaseImpl:version=>UPDATE.downloadDatabase(version),parseDatabase:async bytes=>{const candidate=await parseWZDB(bytes);prepareDatabase(candidate);return candidate},persistDatabase:async(db,version,bytes)=>{await saveCustomDB(db,{built:version.built,wzdb_sha256:version.wzdb_sha256,source_sha256:version.source_sha256,lastChecked:checkedAt,lastUpdatedAt:checkedAt},bytes)},activateDatabase:db=>activateUpdatedDB(db),rollbackDatabase:async()=>{if(previousRecord){await idbPut('customDB',previousRecord);DB_RECORD=previousRecord}else{await idbDel('customDB');DB_RECORD=null}if(previousDB)await activateUpdatedDB(previousDB);else DB=null},onStage:(stage,payload)=>{if(stage==='checking'){if(manual&&DB)toast('Sprawdzam aktualizacje bazy…');if(showProgress)setProgress('Aktualizacja bazy','Sprawdzam najnowszą wersję WZDB…',12);else if($('dbStatus'))$('dbStatus').textContent='Sprawdzam aktualizacje…'}else if(stage==='checked'){availableVersion=payload.version;checkedAt=new Date().toISOString();lastVersionCheckAt=Date.now();databaseUpdateDiagnostics.lastSuccess=checkedAt;updateDiagnosticLog(reason,availableVersion)}else if(stage==='downloading'&&showProgress)setProgress('Aktualizacja bazy','Pobieram aktualny plik WZDB…',42);else if(stage==='parsing'&&showProgress)setProgress('Aktualizacja bazy','Sprawdzam i rozpakowuję bazę…',72);else if(stage==='persisting'&&showProgress)setProgress('Aktualizacja bazy','Zapisuję bazę na urządzeniu…',88);else if(stage==='activating'&&showProgress)setProgress('Aktualizacja bazy','Buduję indeks wyszukiwania…',96)}});if(!result.updated){DB_RECORD={...DB_RECORD,built:result.version.built,source_sha256:result.version.source_sha256,lastChecked:checkedAt};await idbPut('customDB',DB_RECORD);renderDatabaseMeta();progress(false);if(manual)toast('Baza jest aktualna');return false}progress(false);if(manual)$('dataModal').classList.add('hidden');updateDiagnosticLog(reason,result.version);if(previousDB)toast('Baza danych została zaktualizowana.');return true}catch(e){progress(false);renderDatabaseMeta();updateDiagnosticLog(reason,availableVersion,e);console.error('Aktualizacja WZDB nie powiodła się.',e);if(manual||firstRun||!DB)toast('Błąd aktualizacji: '+(e.message||String(e)));if(!DB){$('sourceName').textContent='Nie udało się pobrać bazy';$('sourceDetails').textContent='Brak sieci nie usuwa zapisanych danych. Po odzyskaniu połączenia aktualizacja zostanie ponowiona.';$('dataModal').classList.remove('hidden')}return false}finally{updatePromise=null}})();return updatePromise}

function requestLifecycleDatabaseCheck(reason,force=false){const lastChecked=lastVersionCheckAt||DB_RECORD?.lastChecked;if(!UPDATE.shouldCheckVersion({online:navigator.onLine!==false,visible:!document.hidden,force,lastChecked}))return;void checkDatabaseUpdate({reason})}

async function activateDB(db){const indexes=prepareDatabase(db);
  DB=db;STR=db.strings;
  comparisonRows.clear();
  analysisEvents=new Map(indexes.eventIndex.map(event=>[event.key,event]));
  ({playerRefs,eventIndex,rowEventMap,eventKeyMap,eventRefKeys,rowHomeAwayMap,teamClassification,playerSearchIndex,globalSearchIndex}=indexes);
  globalSearchResults=[];
  globalSearchDiagnostics.buildMs=indexes.buildMs;
  globalSearchDiagnostics.entries=globalSearchIndex.length;
  $('dbInfo').textContent=`${DB.stats.rows.toLocaleString('pl-PL')} wyników • ${DB.stats.from}–${DB.stats.to}`;$('sourceName').textContent=DB.imported && !/^https?:/i.test(DB.source) ? DB.source : 'Automatyczna baza WZDB';$('sourceDetails').textContent=`${DB.stats.rows.toLocaleString('pl-PL')} wyników • ${DB.stats.players.toLocaleString('pl-PL')} zawodników • ${DB.stats.seasons} sezonów (${DB.stats.from}–${DB.stats.to})${DB.imported?' • baza wczytana na urządzeniu':' • baza wbudowana'}`;currentPid=null;currentAll=[];filtered=[];$('q').value='';$('profile').classList.add('hidden');$('filtersPanel').classList.add('hidden');$('resultsSection').classList.add('hidden');$('home').classList.remove('hidden');renderHome()}
async function startup(){try{setProgress('Uruchamianie aplikacji','Sprawdzam zapisaną bazę danych…',20);const stored=await loadStoredDB();if(stored){DB_RECORD=stored.record;setProgress('Uruchamianie aplikacji','Buduję indeks wyszukiwania…',80);await activateDB(stored.db);progress(false);if(navigator.onLine!==false)void checkDatabaseUpdate({reason:'startup'});return}await checkDatabaseUpdate({firstRun:true,reason:'first-run'})}catch(e){progress(false);$('dataModal').classList.remove('hidden');toast('Błąd uruchamiania: '+(e.message||String(e)))}}

function renderHome(){const f=favorites().map(k=>findPidByKey(k)).filter(x=>x>=0),r=recents().map(k=>findPidByKey(k)).filter(x=>x>=0);const render=(ids,box,empty)=>{$(box).innerHTML=ids.length?ids.map(pid=>{const p=DB.players[pid],n=playerRefs[pid]?.length||0;return `<div class="quick" role="button" tabindex="0" data-pid="${pid}"><b>${esc(p[0])}</b><span>${esc(val(p[1])||'—')} • ${n.toLocaleString('pl-PL')} wyników</span></div>`}).join(''):`<div class="empty" style="grid-column:1/-1;padding:12px">${empty}</div>`};renderLatestEvents();render(f,'favGrid','Dodaj gwiazdkę przy profilu zawodnika, aby pojawił się tutaj.');render(r,'recentGrid','Ostatnio otwierani zawodnicy pojawią się tutaj.');document.querySelectorAll('.quick[data-pid]').forEach(x=>x.onclick=()=>selectPlayer(+x.dataset.pid))}
function goHome(){$('profile').classList.add('hidden');$('filtersPanel').classList.add('hidden');$('resultsSection').classList.add('hidden');$('home').classList.remove('hidden');$('q').value='';currentPid=null;renderHome();scrollTo({top:0,behavior:'auto'})}
function suggestionMeta(pid,db=DB,refs=playerRefs){const val=i=>i?db.strings[i]:'';const p=db.players[pid],parts=[];if(val(p[1]))parts.push(val(p[1]));if(p[2])parts.push(fmtBirthDate(p[2]));parts.push(`${(refs[pid]?.length||0).toLocaleString('pl-PL')} wyników`);return parts.join(' • ')}
function rankedPlayers(value,limit=12){return CORE.rankPlayers(playerSearchIndex,value,limit)}
function globalSearch(value){const started=performance.now(),result=CORE.searchGlobal(globalSearchIndex,value);globalSearchDiagnostics.lastSearchMs=performance.now()-started;globalSearchDiagnostics.lastQuery=String(value||'');return result}
function openGlobalSearchResult(hit){if(!hit)return;if(hit.type==='player')selectPlayer(hit.pid);else if(hit.type==='event'){const ref=eventKeyMap.get(hit.eventKey);if(ref)openEventDetail(ref[0],ref[1],'home')}else if(hit.type==='track'||hit.type==='team')openDirectory(hit.type==='team',hit.display);else openEventsWithFilters(hit.filters||{})}
function suggest(){const q=norm($('q').value),box=$('suggest');if(q.length<2){box.classList.add('hidden');return}const search=globalSearch(q),labels={player:'Zawodnicy',event:'Wydarzenia',track:'Tory',team:'Drużyny',competition:'Rozgrywki'},badges={player:'zawodnik',event:'event',track:'tor',team:'drużyna',competition:'rozgrywki'};globalSearchResults=search.results;if(!globalSearchResults.length){box.innerHTML='<div class="suggestItem"><span>Brak wyników</span></div>';box.classList.remove('hidden');return}box.innerHTML=Object.entries(search.groups).filter(([,hits])=>hits.length).map(([type,hits])=>`<div class="suggestGroup"><div class="suggestGroupTitle">${labels[type]}</div>${hits.map(hit=>{const index=globalSearchResults.indexOf(hit),favorite=hit.type==='player'&&favorites().includes(hit.playerKey);return `<div class="suggestItem" role="button" tabindex="0" data-global-hit="${index}"><div><b>${highlightHit(hit.display,q)}</b><span>${esc(hit.meta||'')}</span></div>${favorite?'<i class="suggestFav" aria-label="Ulubiony"><svg class="glyph" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z"/></svg></i>':`<span class="suggestType">${badges[type]}</span>`}</div>`}).join('')}</div>`).join('');box.classList.remove('hidden');box.querySelectorAll('[data-global-hit]').forEach(node=>node.onclick=()=>openGlobalSearchResult(globalSearchResults[+node.dataset.globalHit]))}
function findByText(){const hit=globalSearch($('q').value).top;if(hit)openGlobalSearchResult(hit);else toast('Nie znaleziono wyniku')}
window.getGlobalSearchDiagnostics=()=>({...globalSearchDiagnostics});
function addRecent(k){let a=recents().filter(x=>x!==k);a.unshift(k);setList('wz2:recent',a.slice(0,8))}
function updateFavButton(){if(currentPid===null)return;const on=favorites().includes(DB.players[currentPid][3]);$('favBtn').classList.toggle('on',on);$('favBtn').setAttribute('aria-pressed',String(on));$('favBtn').setAttribute('aria-label',on?'Usuń z ulubionych':'Dodaj do ulubionych');$('favBtn').title=on?'Usuń z ulubionych':'Dodaj do ulubionych'}
function toggleFav(){if(currentPid===null)return;const k=DB.players[currentPid][3];let a=favorites();if(a.includes(k)){a=a.filter(x=>x!==k);toast('Usunięto z ulubionych')}else{a.unshift(k);toast('Dodano do ulubionych')}setList('wz2:favs',a);updateFavButton();renderHome()}
function selectPlayer(pid){currentPid=pid;const p=DB.players[pid];$('q').value=p[0];$('suggest').classList.add('hidden');$('home').classList.add('hidden');$('profile').classList.remove('hidden');$('filtersPanel').classList.remove('hidden');$('resultsSection').classList.remove('hidden');$('playerName').textContent=p[0];const meta=[];if(val(p[1]))meta.push(val(p[1]));if(p[2])meta.push('ur. '+fmtBirthDate(p[2]));$('playerMeta').textContent=meta.join(' • ')||'Brak dodatkowych danych';currentAll=(playerRefs[pid]||[]).map(([y,i])=>[y,DB.years[y][i]]);addRecent(p[3]);updateFavButton();fillFilters();applyFilters();if(!routeApplying)document.querySelector('#profile').scrollIntoView({behavior:'auto',block:'start'})}
function options(id,set,first,sorter){const a=(/^(cmp|event)(League|Comp)$/.test(id)?CORE.filterLabels(set):[...set]).filter(Boolean);if(sorter)a.sort(sorter);else a.sort((x,y)=>x.localeCompare(y,'pl'));$(id).innerHTML=`<option value="">${esc(first)}</option>`+a.map(v=>`<option>${esc(v)}</option>`).join('')}
function fillFilters(){const sets={season:new Set(),league:new Set(),comp:new Set(),track:new Set()};for(const [y,r] of currentAll){sets.season.add(y);sets.league.add(val(r[8]));sets.comp.add(val(r[10]));sets.track.add(val(r[9]))}options('season',sets.season,'Wszystkie sezony',(a,b)=>b-a);options('league',sets.league,'Wszystkie ligi / kraje');options('comp',sets.comp,'Wszystkie rozgrywki');options('track',sets.track,'Wszystkie tory');$('within').value=''}
function applyFilters(){if(currentPid===null)return;shown=60;const fy=$('season').value,fl=$('league').value,fc=$('comp').value,ft=$('track').value,fq=norm($('within').value);filtered=sortResultRefs(currentAll.filter(([y,r])=>{if(fy&&y!==fy)return false;if(fl&&val(r[8])!==fl)return false;if(fc&&val(r[10])!==fc)return false;if(ft&&val(r[9])!==ft)return false;if(fq){const hay=norm([val(r[3]),val(r[4]),val(r[5]),val(r[6]),val(r[7]),val(r[8]),val(r[9]),val(r[10]),val(r[11]),val(r[13])].join(' '));if(!hay.includes(fq))return false}return true}));renderStats();renderPlayerAnalytics();renderResults()}
function clearFilters(){['season','league','comp','track'].forEach(x=>$(x).value='');$('within').value='';applyFilters()}
function renderStats(){const pts=filtered.map(x=>basePoints(val(x[1][1]))).filter(x=>x!==null),avg=pts.length?pts.reduce((a,b)=>a+b,0)/pts.length:null,best=pts.length?Math.max(...pts):null;$('statCount').textContent=filtered.length.toLocaleString('pl-PL');$('statSeasons').textContent=new Set(filtered.map(x=>x[0])).size;$('statAvg').textContent=avg===null?'—':avg.toFixed(2).replace('.',',');$('statBest').textContent=best===null?'—':String(best).replace('.',',');$('resultCount').textContent=`${filtered.length.toLocaleString('pl-PL')} wyników`}
function card(r){const pts=val(r[1])||'—',heats=val(r[2]),e=val(r[3]),f=val(r[4]),g=val(r[5]),h=val(r[6]),score=val(r[7]),league=val(r[8]),track=val(r[9]),comp=val(r[10]),round=val(r[11]),cap=val(r[12]),notes=val(r[13]);const team=!!(g&&h&&score),title=comp||league||'Wynik',sec=[league,track,round].filter(Boolean).join(' • ');let mid='';if(team)mid=`<div class="match"><span><b>${esc(g)}</b> – ${esc(h)}</span><span><b>${esc(score)}</b></span></div>`;else{const ex=[e,f,g,h].filter(Boolean);if(ex.length)mid=`<div class="extras">${esc(ex.join(' • '))}</div>`}const extra=[cap?`Pojemność: ${cap}`:'',notes?`Uwagi: ${notes}`:''].filter(Boolean).join(' • ');return `<article class="card"><div class="cardTop"><div><div class="eventTitle">${esc(title)}</div><div class="secondary">${esc(sec)}</div></div><div class="pts">${esc(pts)}<small>pkt</small></div></div>${mid}${heats?`<div class="heat">Biegi: ${heatMarkup(heats)}</div>`:''}${extra?`<div class="extras">${esc(extra)}</div>`:''}</article>`}
function renderResults(){const box=$('results');if(!filtered.length){box.innerHTML='<div class="panel empty">Brak wyników dla wybranych filtrów. <button data-reset class="miniBtn">Wyczyść filtry</button></div>';$('loadMore').classList.add('hidden');$('shownInfo').textContent='';return}const part=filtered.slice(0,shown);let html='',last='';for(const [y,r] of part){if(y!==last){html+=`<div class="yearHead"><b>${esc(y)}</b></div>`;last=y}html+=card(r)}box.innerHTML=html;$('loadMore').classList.toggle('hidden',shown>=filtered.length);$('shownInfo').textContent=`Pokazano ${Math.min(shown,filtered.length)} z ${filtered.length}`}

/* Minimal local XLSX/XLSM reader. It only reads the XML parts needed by this database. */
const TD=new TextDecoder('utf-8');
function xmlUnescape(s){return String(s||'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)))}
function xattr(s,n){const m=s.match(new RegExp('(?:^|\\s)'+n.replace(':','\\:')+'="([^"]*)"'));return m?xmlUnescape(m[1]):''}
class ZipReader{constructor(ab){this.ab=ab;this.dv=new DataView(ab);this.entries=new Map();this.init()}u16(o){return this.dv.getUint16(o,true)}u32(o){return this.dv.getUint32(o,true)}init(){let e=-1,start=Math.max(0,this.ab.byteLength-65557);for(let i=this.ab.byteLength-22;i>=start;i--){if(this.u32(i)===0x06054b50){e=i;break}}if(e<0)throw Error('Nie rozpoznano struktury pliku XLSM/XLSX.');const cnt=this.u16(e+10),off=this.u32(e+16);let p=off;for(let i=0;i<cnt;i++){if(this.u32(p)!==0x02014b50)throw Error('Uszkodzony katalog ZIP w pliku.');const method=this.u16(p+10),cs=this.u32(p+20),us=this.u32(p+24),nl=this.u16(p+28),xl=this.u16(p+30),cl=this.u16(p+32),lo=this.u32(p+42),name=TD.decode(new Uint8Array(this.ab,p+46,nl));this.entries.set(name,{method,cs,us,lo});p+=46+nl+xl+cl}}async bytes(name){const e=this.entries.get(name);if(!e)throw Error('Brak elementu '+name);const p=e.lo,nl=this.u16(p+26),xl=this.u16(p+28),ds=p+30+nl+xl,b=new Uint8Array(this.ab,ds,e.cs);if(e.method===0)return b;if(e.method===8){try{const s=new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}catch{throw Error('Ta przeglądarka nie obsługuje lokalnego odczytu XLSM. Użyj aktualnego Chrome lub Edge.')}}throw Error('Nieobsługiwana metoda kompresji w pliku.')}async text(name){return TD.decode(await this.bytes(name))}}
function resolvePath(base,target){if(target.startsWith('/'))return target.slice(1);const p=base.split('/');p.pop();for(const x of target.split('/')){if(x==='..')p.pop();else if(x!=='.'&&x)p.push(x)}return p.join('/')}
function parseSheets(wb,rels){const rm={};for(const m of rels.matchAll(/<Relationship\b([^>]*)\/?\s*>/g)){const a=m[1],id=xattr(a,'Id'),t=xattr(a,'Target');if(id&&t)rm[id]=resolvePath('xl/workbook.xml',t)}const out=[];for(const m of wb.matchAll(/<sheet\b([^>]*)\/?\s*>/g)){const a=m[1],name=xattr(a,'name'),rid=xattr(a,'r:id');if(name&&rid&&rm[rid])out.push([name,rm[rid]])}return out}
function parseShared(xml){const out=[];for(const m of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)){let s='';for(const t of m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g))s+=xmlUnescape(t[1]);out.push(s)}return out}
function colIndex(ref){const m=ref.match(/^[A-Z]+/);if(!m)return -1;let n=0;for(const ch of m[0])n=n*26+ch.charCodeAt(0)-64;return n-1}
function cellValue(a,body,shared){const t=xattr(a,'t');if(t==='inlineStr'){let s='';for(const m of body.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g))s+=xmlUnescape(m[1]);return s}const vm=body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/),v=vm?xmlUnescape(vm[1]):'';if(t==='s'&&v!=='')return shared[+v]??'';return v}
function eachRow(xml,shared,minRow,maxCol,fn){for(const m of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)){const rn=+(xattr(m[1],'r')||0);if(rn<minRow)continue;const row=[];for(const c of m[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){const a=c[1]||'',ref=xattr(a,'r');if(!ref)continue;const ci=colIndex(ref);if(ci<0||ci>maxCol)continue;row[ci]=cellValue(a,c[2]||'',shared)}fn(row,rn)}}
async function importWorkbook(file){if(!/\.(xlsx|xlsm)$/i.test(file.name))throw Error('Wybierz plik .xlsm lub .xlsx.');setProgress('Aktualizacja bazy','Odczytuję plik z telefonu…',4);const ab=await file.arrayBuffer(),zr=new ZipReader(ab);setProgress('Aktualizacja bazy','Odczytuję strukturę skoroszytu…',8);const wb=await zr.text('xl/workbook.xml'),rels=await zr.text('xl/_rels/workbook.xml.rels'),sheets=parseSheets(wb,rels);const years=sheets.filter(x=>/^[1-9]\d{3}$/.test(x[0])).sort((a,b)=>+b[0]-+a[0]),metaSheet=sheets.find(x=>x[0].toLowerCase()==='zawodnicy');if(!years.length)throw Error('Nie znaleziono arkuszy sezonów (np. 2026, 2025).');let shared=[];if(zr.entries.has('xl/sharedStrings.xml')){setProgress('Aktualizacja bazy','Odczytuję słownik tekstów…',12);shared=parseShared(await zr.text('xl/sharedStrings.xml'))}const meta=new Map();if(metaSheet){setProgress('Aktualizacja bazy','Odczytuję bazę zawodników…',18);const xml=await zr.text(metaSheet[1]);eachRow(xml,shared,2,2,row=>{const name=clean(row[0]);if(!name)return;meta.set(norm(name),[name,clean(row[1]),excelDate(row[2])])})}const strings=[''],sm=new Map([['',0]]);function S(v){v=clean(v);if(!v)return 0;let i=sm.get(v);if(i===undefined){i=strings.length;strings.push(v);sm.set(v,i)}return i}const players=[],pm=new Map();function pidFor(name){name=clean(name);const k=norm(name);if(!k)return null;let id=pm.get(k);if(id!==undefined)return id;const mm=meta.get(k)||[name,'',''];id=players.length;players.push([mm[0],S(mm[1]),mm[2],k]);pm.set(k,id);return id}const byYear={},eventsByYear={},sourceDiagnostics=[],totalSheets=years.length;let rowTotal=0;for(let si=0;si<years.length;si++){const [y,path]=years[si];setProgress('Aktualizacja bazy',`Przetwarzam sezon ${y} (${si+1}/${totalSheets})…`,22+Math.round((si/totalSheets)*62));const rows=[],ev=[];let evStart=0,prevKey=null,prevRn=null,eventDateCells=[],sourceStartRn=null;const finishEvent=()=>{if(rows.length<=evStart)return;const resolution=CORE.resolveEventDate(eventDateCells),eventRef=[evStart,rows.length-evStart];if(resolution.eventDate)eventRef.push(1,[],S(resolution.eventDate));else if(resolution.eventDateConflict)eventRef.push(1,[],null);if(resolution.eventDateConflict)sourceDiagnostics.push({type:resolution.invalidValues.length?'invalid_source_date':'source_conflict',season:+y,event_index:ev.length,start:evStart,count:rows.length-evStart,source_rows:[sourceStartRn,prevRn],dates:resolution.eventDateCandidates,invalid_values:resolution.invalidValues});ev.push(eventRef)};const xml=await zr.text(path);eachRow(xml,shared,4,16,(row,rn)=>{const name=clean(row[1]);if(!name)return;const pid=pidFor(name);if(pid===null)return;const rec=[pid,S(row[2]),S(row[3]),S(row[4]),S(row[5]),S(row[6]),S(row[7]),S(row[8]),S(row[9]),S(row[10]),S(row[11]),S(row[12]),S(row[14]),S(row[15]),S(row[0])],key=[rec[5],rec[6],rec[7],rec[8],rec[9],rec[10],rec[11],rec[12]].join('|');if(prevKey===null||key!==prevKey){finishEvent();evStart=rows.length;eventDateCells=[];sourceStartRn=rn}rows.push(rec);eventDateCells.push({value:row[16],row:rn});prevKey=key;prevRn=rn;rowTotal++});finishEvent();if(rows.length){byYear[y]=rows;eventsByYear[y]=ev;}await sleep()}for(const [k,m] of meta){if(!pm.has(k)){const id=players.length;players.push([m[0],S(m[1]),m[2],k]);pm.set(k,id)}}setProgress('Aktualizacja bazy','Finalizuję nową bazę…',88);const ys=Object.keys(byYear);if(!ys.length)throw Error("Brak wyników w arkuszach sezonów.");return {version:4,source:file.name,built:new Date().toISOString().slice(0,16).replace('T',' '),imported:true,eventDateDiagnostics:sourceDiagnostics,strings,players,years:byYear,events:eventsByYear,stats:{rows:rowTotal,players:players.length,events:Object.values(eventsByYear).reduce((n,a)=>n+a.length,0),seasons:ys.length,from:ys.reduce((a,b)=>+a<+b?a:b),to:ys.reduce((a,b)=>+a>+b?a:b)}}}
async function handleFile(file){try{const db=await importWorkbook(file);setProgress('Aktualizacja bazy','Zapisuję bazę na urządzeniu…',94);let persisted=true;try{await saveCustomDB(db)}catch{persisted=false}setProgress('Aktualizacja bazy','Buduję indeks wyszukiwania…',98);await activateDB(db);progress(false);$('dataModal').classList.add('hidden');toast(persisted?'Baza została zaktualizowana i zapisana':'Baza zaktualizowana. Przeglądarka nie pozwoliła jej trwale zapisać.')}catch(e){progress(false);toast(e.message||String(e));console.error(e)}finally{$('fileInput').value=''}}
async function resetDefault(){
  if(updatePromise){toast('Aktualizacja jest już w toku');return}
  if(DB&&!confirm('Zastąpić lokalną bazę aktualną wersją WZDB po poprawnym pobraniu?'))return;
  await checkDatabaseUpdate({manual:true,reason:'reset'});
}

$('q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();findByText();$('suggest').classList.add('hidden')}});$('go').onclick=findByText;document.addEventListener('click',e=>{if(!e.target.closest('.searchWrap'))$('suggest').classList.add('hidden')});$('clearFilters').onclick=clearFilters;$('loadMore').onclick=()=>{const start=shown;shown+=60;renderResults(start)};$('sort').onchange=e=>{sortMode=e.target.value;applyFilters()};$('favBtn').onclick=toggleFav;$('brand').onclick=goHome;$('dataBtn').onclick=()=>$('dataModal').classList.remove('hidden');$('closeData').onclick=()=>$('dataModal').classList.add('hidden');$('refreshDB').onclick=()=>checkDatabaseUpdate({manual:true,reason:'manual'});$('dataModal').addEventListener('click',e=>{if(e.target===$('dataModal'))$('dataModal').classList.add('hidden')});$('fileInput').onchange=e=>{const f=e.target.files&&e.target.files[0];if(!f){toast('Nie wybrano pliku');return}progress(true,'Aktualizacja bazy','Przygotowuję plik '+f.name+'…',1);setTimeout(()=>handleFile(f),30)};$('resetDB').onclick=resetDefault;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('installBtn').classList.remove('hidden')});$('installBtn').onclick=async()=>{if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('installBtn').classList.add('hidden')}};
window.addEventListener('online',()=>requestLifecycleDatabaseCheck('online',true));
window.addEventListener('focus',()=>requestLifecycleDatabaseCheck('focus'));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)requestLifecycleDatabaseCheck('resume')});
setInterval(()=>requestLifecycleDatabaseCheck('periodic'),UPDATE.DEFAULT_CHECK_INTERVAL_MS);

// ===== v3: porównanie + jawna kolejność wyników w sezonie =====
let cmpPidA=null,cmpPidB=null,preCompareView='home',cmpShownA=40,cmpShownB=40,cmpResultRowsA=[],cmpResultRowsB=[];

const _activateDBV2=activateDB;
activateDB=async function(db){$('compareSection')?.classList.add('hidden');cmpPidA=null;cmpPidB=null;return await _activateDBV2(db)};

function hideMainViews(){
  $('home').classList.add('hidden');$('profile').classList.add('hidden');$('filtersPanel').classList.add('hidden');$('resultsSection').classList.add('hidden');
}
function openCompare(prefillPid=null, second=null, scope={}, restored=null){
  preCompareView=currentPid!==null?'profile':'home';hideMainViews();$('compareSection').classList.remove('hidden');
  cmpPidA=prefillPid;
  cmpPidB=second;
  comparisonKeys=[scope.playerA||'',scope.playerB||''];
  $('cmpA').value=DB.players[cmpPidA]?.[0]||'';
  $('cmpB').value=DB.players[cmpPidB]?.[0]||'';
  $('cmpShared').open=!!restored?.shared;
  $('cmpAdvanced').open=!!restored?.advanced;
  document.querySelector('#compareFiltersPanel details').open=!!restored?.facets;
  $('compareFiltersPanel').classList.remove('hidden');
  cmpFillFilters(CORE.analysisScope(scope));
  renderComparison(restored);
  $('cmpSugA').classList.add('hidden');$('cmpSugB').classList.add('hidden');
  if(!routeApplying)setTimeout(()=>$('compareSection').scrollIntoView({behavior:'auto',block:'start'}),10);
}
function closeCompare(){
  $('compareSection').classList.add('hidden');
  if(preCompareView==='profile'&&currentPid!==null){$('profile').classList.remove('hidden');$('filtersPanel').classList.remove('hidden');$('resultsSection').classList.remove('hidden')}else{$('home').classList.remove('hidden');renderHome()}
  scrollTo({top:0,behavior:'auto'});
}
const _goHomeV2=goHome;
goHome=function(){ $('compareSection').classList.add('hidden'); _goHomeV2(); };

// W obrębie każdego sezonu niższy wiersz arkusza oznacza nowszy wynik i jest wyświetlany wcześniej.
const _selectPlayerV2=selectPlayer;
selectPlayer=function(pid){
  currentPid=pid;const p=DB.players[pid];$('q').value=p[0];$('suggest').classList.add('hidden');$('compareSection').classList.add('hidden');$('home').classList.add('hidden');$('profile').classList.remove('hidden');$('filtersPanel').classList.remove('hidden');$('resultsSection').classList.remove('hidden');$('playerName').textContent=p[0];const meta=[];if(val(p[1]))meta.push(val(p[1]));if(p[2])meta.push('ur. '+fmtBirthDate(p[2]));$('playerMeta').textContent=meta.join(' • ')||'Brak dodatkowych danych';currentAll=(playerRefs[pid]||[]).map(([y,i])=>[y,DB.years[y][i],i]);addRecent(p[3]);updateFavButton();
  profileRows=metricRecords(currentAll);
  fillLocationChoices(profileRows,Object.fromEntries(profileLocations.map(k=>[k,k])));
  applyFilters();if(!routeApplying)document.querySelector('#profile').scrollIntoView({behavior:'auto',block:'start'})
};
applyFilters=function(){if(currentPid===null)return;shown=60;const fy=$('season').value,fl=$('league').value,fc=$('comp').value,ft=$('track').value,fq=norm($('within').value);filtered=sortResultRefs(currentAll.filter(([y,r])=>{if(fy&&y!==fy)return false;if(fl&&val(r[8])!==fl)return false;if(fc&&val(r[10])!==fc)return false;if(ft&&val(r[9])!==ft)return false;if(fq){const hay=norm([val(r[3]),val(r[4]),val(r[5]),val(r[6]),val(r[7]),val(r[8]),val(r[9]),val(r[10]),val(r[11]),val(r[13])].join(' '));if(!hay.includes(fq))return false}return true}));renderStats();renderPlayerAnalytics();renderResults()};

function cmpFindPid(text){
  const key=CORE.playerDeepLinkKey(text);
  if(!key)return null;
  const exact=findPidByKey(key);
  return exact>=0 ? exact : rankedPlayers(text,1)[0]?.pid??null;
}
function cmpSuggest(which){const inp=$(which==='A'?'cmpA':'cmpB'),box=$(which==='A'?'cmpSugA':'cmpSugB'),q=norm(inp.value);if(q.length<2){box.classList.add('hidden');return}const hits=rankedPlayers(q,10);box.innerHTML=hits.length?hits.map(({pid})=>{const p=DB.players[pid];return `<div class="cmpSugItem" data-cmp="${which}" data-pid="${pid}"><b>${esc(p[0])}</b><span>${esc(suggestionMeta(pid))}</span></div>`}).join(''):'<div class="cmpEmpty">Brak zawodnika</div>';box.classList.remove('hidden');box.querySelectorAll('[data-pid]').forEach(x=>x.onclick=()=>{const pid=+x.dataset.pid;if(which==='A'){cmpPidA=pid;$('cmpA').value=DB.players[pid][0]}else{cmpPidB=pid;$('cmpB').value=DB.players[pid][0]}box.classList.add('hidden');comparisonKeys[which==='A'?0:1]='';cmpFillFilters();renderComparison();persistHistoryContext()})}
function cmpRows(pid){return (playerRefs[pid]||[]).map(([y,i])=>[y,DB.years[y][i],i])}
function comparisonVenue([,row]){return Stats.trackKey({track:val(row[9]),league:val(row[8])})}
let comparisonRows = new Map();
function cmpFilterRows(pid, filters){
  return WZActivity.scopedRecords(comparisonRows.get(pid),filters,DB.players[pid]?.[2],false);
}
function metricRecords(rows){return rows.map(([season,row])=>({season,points:val(row[1]),heats:val(row[2]),league:val(row[8]),track:val(row[9]),competition:val(row[10]),home:val(row[5]),away:val(row[6])}))}
function cmpMetric(rows){return CORE.playerMetric(metricRecords(rows))}
function fmtNum(x,d=2){return x===null||x===undefined?'—':Number(x).toFixed(d).replace('.',',')}
function fmtScore(x){return x===null||x===undefined?'—':Number(x).toLocaleString('pl-PL',{maximumFractionDigits:2})}
function fmtPointsMetric(metric){return metric.numeric?`${fmtScore(metric.total)}${metric.bonus?`+${fmtScore(metric.bonus)}`:''}`:'—'}
function cmpDifference(a,b,digits=2){if(a===null||a===undefined||b===null||b===undefined)return '—';const diff=a-b;if(Math.abs(diff)<1e-9)return 'bez różnicy';const winner=diff>0?DB.players[cmpPidA][0]:DB.players[cmpPidB][0];return `+${Math.abs(diff).toFixed(digits).replace('.',',')} dla ${winner}`}
function cmpFillFilters(previous=comparisonFilters()){
  const left=cmpRows(cmpPidA),right=cmpRows(cmpPidB),rows=[...left,...right],sets={season:new Set(),league:new Set(),comp:new Set()};for(const [y,r] of rows){sets.season.add(y);sets.league.add(val(r[8]));sets.comp.add(val(r[10]))}options('cmpSeason',sets.season,'Wszystkie sezony',(a,b)=>b-a);options('cmpLeague',sets.league,'Wszystkie ligi / kraje');options('cmpComp',sets.comp,'Wszystkie rozgrywki');const tracks=CORE.comparisonTrackOptions(left.map(comparisonVenue),right.map(comparisonVenue));$('cmpTrack').innerHTML='<option value="">Wszystkie tory</option>'+tracks.map(track=>`<option value="${esc(track.value)}">${esc(track.value)} • ${track.scope==='both'?'obaj':track.scope==='left'?'tylko A':'tylko B'}</option>`).join('');
  comparisonRows = new Map([[cmpPidA, metricRecords(left)], [cmpPidB, metricRecords(right)]]);
  const records = [...comparisonRows.values()].flat();
  fillLocationChoices(records, {...compareFields,rawTrack:null});
  options('cmpCapacity',new Set(records.map(r=>r.capacity)),'Wszystkie');
  const source=CORE.canonicalDisplayValues(records.map(r=>r.track),'track');
  options('cmpSource',new Set(source),'Wszystkie');
  $('cmpTracks').replaceChildren(...source.map(name=>new Option(name,name)));
  restoreComparison(previous);
}

function comparisonResultCard(item){const [y,r,index]=item,points=val(r[1])||'—',heats=val(r[2]),league=val(r[8]),track=val(r[9]),competition=val(r[10]),round=val(r[11]),home=val(r[5]),away=val(r[6]),teams=[home,away].filter(Boolean).join(' – '),ei=eventFromRow(y,index);return `<article class="cmpResultCard${ei===null?'':' clickable'}" ${ei===null?'':`tabindex="0" role="button" data-cmp-event-y="${esc(y)}" data-cmp-event-i="${ei}"`}><div><div class="eventYear">${esc(eventDateForRow(y,index)?fmtDate(eventDateForRow(y,index)):y)}</div><h4>${esc(competition||league||'Wynik')}</h4><p>${esc([track,league,round,teams].filter(Boolean).join(' • '))}</p>${heats?`<small>Biegi: ${heatMarkup(heats)}</small>`:''}</div><strong>${esc(points)}<small>pkt</small></strong></article>`}
function renderComparisonResultColumn(id,rows,player,side){const shown=side==='A'?cmpShownA:cmpShownB,sorted=sortResultRefs(rows,'new'),visible=sorted.slice(0,shown),track=$('cmpTrack').value,empty=track?`Brak startów na torze ${track}`:'Brak startów dla wybranego zakresu',countLabel=rows.length===1?'1 wynik / start':`${rows.length.toLocaleString('pl-PL')} wyników / startów`;$(id).innerHTML=`<div class="cmpResultHead"><div><h3>${esc(player[0])}</h3><span>${countLabel}</span></div></div><div class="cmpResultItems">${visible.map(comparisonResultCard).join('')||`<div class="cmpResultEmpty">${esc(empty)}</div>`}</div>${shown<rows.length?`<button class="miniBtn cmpResultMore" data-cmp-more="${side}">Pokaż kolejne (${Math.min(40,rows.length-shown)})</button>`:''}`;$(id).querySelectorAll('[data-cmp-event-y]').forEach(card=>card.onclick=()=>openEventDetail(card.dataset.cmpEventY,+card.dataset.cmpEventI,'compare'));$(id).querySelector('[data-cmp-more]')?.addEventListener('click',()=>{if(side==='A')cmpShownA+=40;else cmpShownB+=40;renderComparisonResults()})}
function renderComparisonResults(){if(cmpPidA===null||cmpPidB===null)return;renderComparisonResultColumn('cmpResultsA',cmpResultRowsA,DB.players[cmpPidA],'A');renderComparisonResultColumn('cmpResultsB',cmpResultRowsB,DB.players[cmpPidB],'B')}
function renderComparison(restored=null){syncCompareFilters();if(comparisonStatus())return;cmpShownA=cmpShownB=$('cmpTrack').value?Infinity:12;if(restored?.hasComparison){cmpShownA=restored.listA||cmpShownA;cmpShownB=restored.listB||cmpShownB}const filters=comparisonFilters(),left=cmpFilterRows(cmpPidA,filters),right=cmpFilterRows(cmpPidB,filters);
  const a=left.map(r=>r.ref),b=right.map(r=>r.ref),ma=CORE.playerMetric(left),mb=CORE.playerMetric(right),pa=DB.players[cmpPidA],pb=DB.players[cmpPidB],scope=comparisonScope();cmpResultRowsA=a;cmpResultRowsB=b;$('cmpScope').textContent=`Porównanie: ${scope}`;const noStarts=rows=>$('cmpTrack').value?`Brak startów na torze ${$('cmpTrack').value}`:'Brak startów dla wybranego zakresu';$('cmpNames').innerHTML=`<div class="cmpName"><b>${esc(pa[0])}</b><span>${a.length.toLocaleString('pl-PL')} wyników w wybranym zakresie</span>${a.length?'':`<small>${esc(noStarts(a))}</small>`}</div><div class="cmpName"><b>${esc(pb[0])}</b><span>${b.length.toLocaleString('pl-PL')} wyników w wybranym zakresie</span>${b.length?'':`<small>${esc(noStarts(b))}</small>`}</div>`;renderComparisonResults();compareTracks(a,b);const metrics=[{label:'Liczba startów',av:ma.starts,bv:mb.starts,format:x=>x.toLocaleString('pl-PL'),digits:0},{label:'Liczba biegów',av:ma.heats,bv:mb.heats,format:x=>x.toLocaleString('pl-PL'),digits:0},{label:'Punkty',av:ma.total,bv:mb.total,format:fmtScore,digits:2},{label:'Bonusy',av:ma.bonus,bv:mb.bonus,format:fmtScore,digits:2},{label:'Punkty + bonus',av:ma.totalWithBonus,bv:mb.totalWithBonus,format:fmtScore,digits:2},{label:'Średnia pkt / wynik',av:ma.avg,bv:mb.avg,format:x=>fmtNum(x),digits:2},{label:'Średnia biegowa z bonusami',av:ma.heatAvg,bv:mb.heatAvg,format:x=>fmtNum(x,3),digits:3},{label:'Najlepszy wynik',av:ma.best,bv:mb.best,format:fmtScore,digits:2},{label:'Liczba sezonów',av:ma.seasons,bv:mb.seasons,format:x=>x.toLocaleString('pl-PL'),digits:0}];let overall=`<div class="cmpTableHead"><span>Statystyka</span><b>${esc(pa[0])}</b><b>${esc(pb[0])}</b></div>`;for(const metric of metrics)overall+=comparisonRow(metric,a.length,b.length);orderComparison($('cmpTrack').value);overall+=`<div class="cmpTableRow"><span>Najlepszy sezon wg średniej biegowej</span><b>${ma.bestHeatSeason?`${esc(ma.bestHeatSeason.season)} • ${fmtNum(ma.bestHeatSeason.heatAvg,3)}`:'—'}</b><b>${mb.bestHeatSeason?`${esc(mb.bestHeatSeason.season)} • ${fmtNum(mb.bestHeatSeason.heatAvg,3)}`:'—'}</b><small>średnia biegowa z bonusami</small></div>`;$('cmpOverall').innerHTML=overall;
  renderComparisonChart(ma.seasonStats,mb.seasonStats,pa[0],pb[0]);$('cmpChartTitle').textContent=`Średnia biegowa z bonusami sezon po sezonie${$('cmpTrack').value?` • ${$('cmpTrack').value}`:''}`;
  const years=[...new Set([...a.map(x=>x[0]),...b.map(x=>x[0])])].sort((x,y)=>+y-+x);let html='';for(const y of years){const ay=a.filter(x=>x[0]===y),by=b.filter(x=>x[0]===y),am=cmpMetric(ay),bm=cmpMetric(by);const mini=(pid,m)=>`<div class="cmpSeasonPlayer"><b>${esc(DB.players[pid][0])}</b><div class="cmpMini"><span>Starty: <b>${m.starts}</b></span><span>Biegi: <b>${m.heats}</b></span><span>Pkt: <b>${fmtPointsMetric(m)}</b></span><span>Bonusy: <b>${m.bonus}</b></span><span>Śr. pkt: <b>${fmtNum(m.avg)}</b></span><span>Śr. biegowa z bonusami: <b>${fmtNum(m.heatAvg,3)}</b></span><span>Max: <b>${fmtScore(m.best)}</b></span></div>${m.starts?'':'<small class="noStarts">Brak startów w tym sezonie</small>'}</div>`;html+=`<div class="cmpSeason"><div class="cmpSeasonYear">${esc(y)}</div><div class="cmpSeasonCols">${mini(cmpPidA,am)}${mini(cmpPidB,bm)}</div></div>`}$('cmpSeasons').innerHTML=html||'<div class="panel cmpEmpty">Brak wyników dla wybranych filtrów.</div>';renderComparisonForm(a,b,pa,pb);renderCommonEvents(a,b,restored?.commonShown);$('compareOutput').classList.remove('hidden')}
function runComparison(){
  const selected = (side,pid) => {
    const text=$('cmp'+side).value.trim();
    if(!text)return null;
    return DB.players[pid]?.[0]===text ? pid : cmpFindPid(text);
  };
  cmpPidA=selected('A',cmpPidA);
  cmpPidB=selected('B',cmpPidB);
  comparisonKeys=['',''];
  cmpFillFilters();
  persistHistoryContext();
  renderComparison();
  requestAnimationFrame(()=>{
    if(!$('compareSection').classList.contains('hidden'))
      $('compareFiltersPanel').scrollIntoView({behavior:'auto',block:'start'});
  });
}
function clearCompareFilters(){restoreComparison({});renderComparison();persistHistoryContext()}

$('brand').onclick=goHome;$('compareBtn').onclick=()=>openCompare(currentRoute().view==='player'?currentPid:null);$('homeCompare').onclick=()=>openCompare(null);$('profileCompare').onclick=()=>openCompare(currentPid);$('compareBack').onclick=closeCompare;$('cmpA').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();cmpPidA=cmpFindPid($('cmpA').value);$('cmpSugA').classList.add('hidden');cmpFillFilters();renderComparison();persistHistoryContext()}});$('cmpB').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();cmpPidB=cmpFindPid($('cmpB').value);$('cmpSugB').classList.add('hidden');runComparison()}});$('runCompare').onclick=runComparison;$('cmpClear').onclick=clearCompareFilters;document.addEventListener('click',e=>{if(!e.target.closest('.cmpPicker')){$('cmpSugA').classList.add('hidden');$('cmpSugB').classList.add('hidden')}});


// ===== v4: moduł Mecze i zawody =====
let analysisEvents=new Map(),eventIndex=[],rowEventMap={},eventKeyMap=new Map(),eventRefKeys=new Map(),eventFiltered=[],eventShown=60,eventTimeMode='all',eventTeamFilter='',currentEvent=null,eventReturnView='events';

function evKey(r){return [r[5],r[6],r[7],r[8],r[9],r[10],r[11],r[12]].join('|')}
function ensureEvents(DB,val){
  if(!DB.events)DB.events={};
  DB.eventDateDiagnostics=Array.isArray(DB.eventDateDiagnostics)?[...DB.eventDateDiagnostics]:[];
  for(const y of Object.keys(DB.years)){
    const rows=DB.years[y];
    if(!Array.isArray(DB.events[y])||!DB.events[y].length){
      const ev=[];let start=0,prev=null;
      for(let i=0;i<rows.length;i++){const k=evKey(rows[i]);if(prev===null||k!==prev){if(i>start)ev.push([start,i-start]);start=i}prev=k}
      if(rows.length>start)ev.push([start,rows.length-start]);DB.events[y]=ev;
    }
    const physical=DB.events[y].map(([start,count,fragmentCount,teams,eventDateIndex])=>{const r=rows[start],eventDate=typeof eventDateIndex==='string'?eventDateIndex:val(eventDateIndex);return {start,count,fragmentCount,teams,eventDate,season:y,home:val(r[5]),away:val(r[6]),score:val(r[7]),league:val(r[8]),track:val(r[9]),competition:val(r[10]),round:val(r[11]),capacity:val(r[12])}});
    const logical=CORE.mergeAdjacentEvents(physical),conflicts=logical.filter(event=>event.eventDateConflict);
    for(const event of conflicts){const diagnostic={season:y,start:event.start,count:event.count,dates:event.eventDateCandidates};DB.eventDateDiagnostics.push(diagnostic);console.error('Sprzeczne eventDate w fragmentach wydarzenia; data nie została przypisana.',diagnostic)}
    DB.events[y]=logical.map(event=>[event.start,event.count,event.fragmentCount,event.teams,event.eventDate||'']);
  }

}
function eventData(y,ei,db=DB,read=val){const e=db.events[y]?.[ei];if(!e)return null;const [start,count,fragmentCount=1,teams=[],eventDate='']=e,r=db.years[y][start],classicTeam=CORE.hasClassicTeamStructure({home:read(r[5]),away:read(r[6]),score:read(r[7])}),multiTeam=fragmentCount>1&&teams.length>1;return {y,ei,start,count,r,classicTeam,multiTeam,team:classicTeam||multiTeam,fragmentCount,teams,eventDate}}
function eventIdentity(d,read=val){const r=d.r;return {season:d.y,home:d.multiTeam?'':read(r[5]),away:d.multiTeam?'':read(r[6]),score:d.multiTeam?'':read(r[7]),league:read(r[8]),track:read(r[9]),competition:read(r[10]),round:read(r[11]),capacity:read(r[12])}}
// Weak keys release superseded databases after a successful activation.
const preparedDatabases = new WeakMap();
function prepareDatabase(DB){
  if(preparedDatabases.has(DB)) return preparedDatabases.get(DB);
  const val=i=>i?DB.strings[i]:'';
  const playerRefs=Array.from({length:DB.players.length},()=>[]);const ys=Object.keys(DB.years).sort((a,b)=>b-a);for(const y of ys){const rows=DB.years[y];for(let i=0;i<rows.length;i++){const pid=rows[i][0];if(playerRefs[pid])playerRefs[pid].push([y,i])}}
  ensureEvents(DB,val);
  const eventIndex=[],rowEventMap={},eventKeyMap=new Map(),eventRefKeys=new Map();
  for(const y of ys){const rows=DB.years[y],evs=DB.events[y]||[],map=new Int32Array(rows.length);map.fill(-1);rowEventMap[y]=map;
    const signatures=new Map();
    for(let ei=0;ei<evs.length;ei++){const d=eventData(y,ei,DB,val);if(!d)continue;for(let j=d.start;j<d.start+d.count&&j<map.length;j++)map[j]=ei;const r=d.r,identity=eventIdentity(d,val),signature=CORE.eventSignature(identity),ordinal=signatures.get(signature)||0,key=CORE.stableEventKey(identity,ordinal);signatures.set(signature,ordinal+1);eventKeyMap.set(key,[y,ei]);eventRefKeys.set(`${y}:${ei}`,key);const home=val(r[5]),away=val(r[6]),league=val(r[8]),track=val(r[9]),competition=val(r[10]),round=val(r[11]),title=eventTitle(d,val),teamKeys=[...new Set([home,away,...d.teams.map(team=>team.name)].filter(Boolean))],searchText=[title,home,away,val(r[7]),league,track,competition,round,...d.teams.map(team=>`${team.name} ${team.score}`)].join(' ');eventIndex.push({season:y,eventIndex:ei,order:ei,key,eventDate:d.eventDate||'',title,capacity:val(r[12]),type:CORE.eventType(d),classicTeam:d.classicTeam,multiTeam:d.multiTeam,league,track,competition,round,home,away,teamKeys,searchText})}
  }
  if(DB.stats)DB.stats.events=eventIndex.length;
const rowHomeAwayMap={},teamClassification={events:0,classified:0,rows:0,classifiedRows:0};
  for(const y of Object.keys(DB.years)){const rows=DB.years[y],sides=Array(rows.length).fill('UNKNOWN');rowHomeAwayMap[y]=sides;
    for(const [start,count] of DB.events[y]||[]){const eventRows=rows.slice(start,start+count),first=eventRows[0];if(!first||!val(first[5])||!val(first[6])||!val(first[7]))continue;
      teamClassification.events++;teamClassification.rows+=count;
      const classified=CORE.classifyTeamEvent(eventRows.map(row=>({points:val(row[1]),home:val(row[5]),away:val(row[6]),score:val(row[7])})),{home:val(first[5]),away:val(first[6]),score:val(first[7])});
      if(!classified.classified)continue;teamClassification.classified++;teamClassification.classifiedRows+=count;classified.sides.forEach((side,index)=>{sides[start+index]=side});
    }
  }
  const playerSearchIndex=DB.players.map((player,pid)=>({pid,id:pid,key:player[3],tokens:player[3].split(' ')}));const searchStarted=performance.now();const globalSearchIndex=CORE.buildGlobalSearchIndex({players:DB.players.map((player,pid)=>({pid,display:player[0],key:player[3],meta:suggestionMeta(pid,DB,playerRefs),count:playerRefs[pid]?.length||0})),events:eventIndex});
  const indexes={playerRefs,eventIndex,rowEventMap,eventKeyMap,eventRefKeys,rowHomeAwayMap,teamClassification,playerSearchIndex,globalSearchIndex,buildMs:performance.now()-searchStarted};
  preparedDatabases.set(DB,indexes);
  return indexes;
}
function hideEventViews(){$('eventsSection')?.classList.add('hidden');$('eventDetail')?.classList.add('hidden')}
const _activateDBV3=activateDB;
activateDB=async function(db){hideEventViews();await _activateDBV3(db);$('sourceDetails').textContent+=` • ${eventIndex.length.toLocaleString('pl-PL')} wydarzeń`;renderDatabaseMeta()};
const _goHomeV3=goHome;
goHome=function(){hideEventViews();$('searchPanel').classList.remove('hidden');_goHomeV3();};
const _selectPlayerV3=selectPlayer;
selectPlayer=function(pid){hideEventViews();$('searchPanel').classList.remove('hidden');$('compareSection').classList.add('hidden');return _selectPlayerV3(pid)};
const _openCompareV3=openCompare;
openCompare=function(...args){hideEventViews();$('searchPanel').classList.remove('hidden');return _openCompareV3(...args)};

function fillEventFilters(){const s={season:new Set(),league:new Set(),track:[],comp:new Set()};for(const event of eventIndex){s.season.add(event.season);s.league.add(event.league);s.track.push(event.track);s.comp.add(event.competition)}options('eventSeason',s.season,'Wszystkie sezony',(a,b)=>+b-+a);options('eventLeague',s.league,'Wszystkie ligi / kraje');options('eventTrack',new Set(CORE.canonicalDisplayValues(s.track,'track')),'Wszystkie tory');options('eventComp',s.comp,'Wszystkie rozgrywki')}
function openEvents(){currentEvent=null;$('searchPanel').classList.add('hidden');$('home').classList.add('hidden');$('profile').classList.add('hidden');$('filtersPanel').classList.add('hidden');$('resultsSection').classList.add('hidden');$('compareSection').classList.add('hidden');$('eventDetail').classList.add('hidden');$('eventsSection').classList.remove('hidden');fillEventFilters();applyEventFilters();scrollTo({top:0,behavior:'auto'})}
function openEventsWithFilters(filters={}){openEvents();eventTeamFilter=filters.team||'';setControlValues({eventTrack:filters.track||'',eventLeague:filters.league||'',eventComp:filters.competition||''});applyEventFilters();persistHistoryContext()}
function eventTitle(d,read=val){const r=d.r,h=read(r[5]),g=read(r[6]);return d.classicTeam?`${h} – ${g}`:(read(r[10])||read(r[8])||read(r[9])||'Zawody')}
function eventCardHTML(d){const r=d.r,score=d.classicTeam?val(r[7]):'',league=val(r[8]),track=val(r[9]),comp=val(r[10]),round=val(r[11]),meta=[league,track,d.team?comp:'',round,val(r[12])].filter(Boolean).join(' • '),kind=d.multiTeam?'zawody wielodrużynowe':d.classicTeam?'mecz drużynowy':'zawody indywidualne';return `<article class="eventCard" role="button" tabindex="0" data-event-y="${d.y}" data-event-i="${d.ei}"><div class="eventCardTop"><div style="min-width:0"><div class="eventYear">${esc(d.eventDate?fmtDate(d.eventDate):d.y)}</div><h3>${esc(eventTitle(d))}</h3>${eventFinal(d)}<div class="eventMeta">${esc(meta)}</div></div>${score?`<div class="scorePill">${esc(score)}</div>`:''}</div><div class="eventFoot"><span class="eventKind">${kind} • ${d.count} uczestników</span><span class="eventOpen">Otwórz →</span></div></article>`}
function eventFilterState(){return {search:$('eventQ').value,season:$('eventSeason').value,type:$('eventType').value,league:$('eventLeague').value,track:$('eventTrack').value,competition:$('eventComp').value,team:eventTeamFilter,time:eventTimeMode,sort:$('eventSort').value||'newest'}}
function renderEventQuickFilters(){const filters=eventFilterState(),types=[['','Wszystkie'],['team','Mecze'],['individual','Indywidualne'],['multi','Wielodrużynowe']],times=[['all','Wszystkie'],['latest','Najnowsze'],['7d','7 dni'],['30d','30 dni']],facets=CORE.eventFilterFacets(eventIndex,filters);$('eventTypeChips').innerHTML=types.map(([value,label])=>`<button class="${filters.type===value?'active':''}" data-event-type-chip="${value}">${label}</button>`).join('');$('eventTimeChips').innerHTML=times.map(([value,label])=>`<button class="${eventTimeMode===value?'active':''}" data-event-time-chip="${value}">${label}</button>`).join('');$('eventLeagueChips').innerHTML=facets.leagues.map(({value,count})=>`<button class="${filters.league===value?'active':''}" data-event-league-chip="${esc(value)}">${esc(value)} <small>${count}</small></button>`).join('');$('eventTypeChips').querySelectorAll('[data-event-type-chip]').forEach(button=>button.onclick=()=>{$('eventType').value=button.dataset.eventTypeChip;applyEventFilters();persistHistoryContext()});$('eventTimeChips').querySelectorAll('[data-event-time-chip]').forEach(button=>button.onclick=()=>{eventTimeMode=button.dataset.eventTimeChip||'all';applyEventFilters();persistHistoryContext()});$('eventLeagueChips').querySelectorAll('[data-event-league-chip]').forEach(button=>button.onclick=()=>{$('eventLeague').value=$('eventLeague').value===button.dataset.eventLeagueChip?'':button.dataset.eventLeagueChip;applyEventFilters();persistHistoryContext()})}
function renderEventSearchScope(){const box=$('eventSearchScope');if(!eventTeamFilter){box.classList.add('hidden');box.innerHTML='';return}box.innerHTML=`<span>Drużyna: <b>${esc(eventTeamFilter)}</b></span><button type="button" data-clear-event-team>× Wyczyść</button>`;box.classList.remove('hidden');box.querySelector('[data-clear-event-team]').onclick=()=>{eventTeamFilter='';applyEventFilters();persistHistoryContext()}}
function applyEventFilters(){eventShown=60;eventFiltered=CORE.filterEvents(eventIndex,eventFilterState());renderEventQuickFilters();renderEventSearchScope();renderEventList()}
function renderEventList(){syncEventFilters();const box=$('eventList');$('eventCount').textContent=`${eventFiltered.length.toLocaleString('pl-PL')} wydarzeń`;$('eventShown').textContent=eventFiltered.length?`Pokazano ${Math.min(eventShown,eventFiltered.length)} z ${eventFiltered.length}`:'';if(!eventFiltered.length){box.innerHTML='<div class="panel eventEmpty">Brak meczów lub zawodów dla wybranych kryteriów.</div>';$('eventMore').classList.add('hidden');return}const part=eventFiltered.slice(0,eventShown);let html='',last='';for(const event of part){if(event.season!==last){html+=`<div class="yearHead"><b>${esc(event.season)}</b></div>`;last=event.season}html+=eventCardHTML(eventData(event.season,event.eventIndex))}box.innerHTML=html;box.querySelectorAll('[data-event-y]').forEach(x=>x.onclick=()=>openEventDetail(x.dataset.eventY,+x.dataset.eventI,'events'));$('eventMore').classList.toggle('hidden',eventShown>=eventFiltered.length)}
function clearEventFilters(){$('eventQ').value='';['eventSeason','eventLeague','eventTrack','eventComp','eventType'].forEach(id=>$(id).value='');eventTimeMode='all';eventTeamFilter='';$('eventSort').value='newest';applyEventFilters();persistHistoryContext()}
function participantHTML(r){const pid=r[0],p=DB.players[pid],pts=val(r[1])||'—',heats=val(r[2]),place=[val(r[3]),val(r[4])].filter(Boolean).join(' '),notes=val(r[13]),startNumber=val(r[14]);const sub=[heats?`Biegi: ${heatMarkup(heats)}`:'',esc(place),esc(notes)].filter(Boolean).join(' • ');return `<div class="participant"><div class="participantMain"><div class="participantName" tabindex="0" role="button" data-participant-pid="${pid}">${esc(p?.[0]||'—')}${startNumber?` <span class="startNumber">#${esc(startNumber)}</span>`:''}</div>${sub?`<div class="participantSub">${sub}</div>`:''}</div><div class="participantPts">${esc(pts)}<small>pkt</small></div></div>`}
function openEventDetail(y,ei,from='events'){const d=eventData(String(y),+ei);if(!d)return;currentEvent=[String(y),+ei];eventReturnView=from;hideMainViews();$('compareSection').classList.add('hidden');$('playerAnalytics').classList.add('hidden');$('eventsSection').classList.add('hidden');$('searchPanel').classList.add('hidden');$('eventDetail').classList.remove('hidden');const r=d.r,score=d.classicTeam?val(r[7]):'',league=val(r[8]),track=val(r[9]),comp=val(r[10]),round=val(r[11]),cap=val(r[12]);$('eventDetailYear').textContent=d.eventDate?fmtDate(d.eventDate):d.y;$('eventDetailTitle').textContent=eventTitle(d);$('eventDetailScore').textContent=score||'';$('eventDetailScore').classList.toggle('hidden',!score);$('eventDetailMeta').textContent=[league,track,comp,round,cap?`Pojemność: ${cap}`:'',`${d.count} uczestników`].filter(Boolean).join(' • ');$('eventTeams').innerHTML=d.multiTeam?d.teams.map(team=>`<span><b>${esc(team.name)}</b>${team.score?` ${esc(team.score)} pkt`:''}</span>`).join(''):'';$('eventTeams').classList.toggle('hidden',!d.multiTeam);const rows=DB.years[d.y].slice(d.start,d.start+d.count);$('participants').innerHTML=participantList(d,rows);$('participants').querySelectorAll('[data-participant-pid]').forEach(x=>x.onclick=()=>selectPlayer(+x.dataset.participantPid));scrollTo({top:0,behavior:'auto'})}
function closeEventDetail(){if(eventReturnView==='profile'&&currentPid!==null){$('eventDetail').classList.add('hidden');selectPlayer(currentPid)}else{$('eventDetail').classList.add('hidden');$('eventsSection').classList.remove('hidden');$('searchPanel').classList.add('hidden');scrollTo({top:0,behavior:'auto'})}}
function eventFromRow(y,i){const ei=rowEventMap[y]?.[i];return Number.isInteger(ei)&&ei>=0?ei:null}
renderResults=function(start=0){
  const box=$("results");
  if(!filtered.length){
    box.innerHTML='<div class="panel empty">Brak wyników dla wybranych filtrów. <button data-reset class="miniBtn">Wyczyść filtry</button></div>';
    $("loadMore").classList.add("hidden");
    $("shownInfo").textContent="";
    return;
  }
  let html="", last=filtered[start-1]?.[0];
  const count=Math.min(shown,filtered.length);
  for(let n=start; n<count; n++){
    const [year,row,index]=filtered[n];
    if(year!==last){
      html+=`<div class="yearHead"><b>${esc(year)}</b></div>`;
      last=year;
    }
    html+=resultDetails(year,row,index);
  }
  if(start) box.insertAdjacentHTML("beforeend",html);
  else box.innerHTML=html;
  $("loadMore").classList.toggle("hidden",count>=filtered.length);
  $("shownInfo").textContent=`Pokazano ${count} z ${filtered.length}`;
};
$("results").addEventListener("click",event=>{
  const button=event.target.closest("button");
  if(!button)return;
  if(button.dataset.profileEventY)
    openEventDetail(button.dataset.profileEventY,+button.dataset.profileEventI,"profile");
  else if(button.matches("[data-track-history]"))
    openTrackHistory(button.dataset.trackHistory);
});


$('eventsBtn').onclick=openEvents;$('homeEvents').onclick=openEvents;$('eventsBack').onclick=goHome;$('eventDetailBack').onclick=closeEventDetail;$('eventSearchBtn').onclick=applyEventFilters;$('eventQ').addEventListener('input',applyEventFilters);$('eventQ').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyEventFilters()}});['eventSeason','eventType','eventLeague','eventTrack','eventComp','eventSort'].forEach(id=>$(id).addEventListener('change',applyEventFilters));$('eventClear').onclick=clearEventFilters;$('eventMore').onclick=()=>{eventShown+=60;renderEventList()};

// ===== v4.3: analityka, deep-linki i naturalna historia widoków =====
let routeApplying=false,initialRouteApplied=false;

function renderLatestEvents(){
  const box=$('latestEvents');if(!box)return;
  const newestSeason=eventIndex[0]?.season;
  const refs=CORE.latestEventRefs(eventIndex.filter(event=>event.season===newestSeason).map(event=>({season:event.season,order:event.order,eventDate:event.eventDate,key:event.key,y:event.season,ei:event.eventIndex})),10);
  box.innerHTML=refs.length?refs.map(({y,ei})=>eventCardHTML(eventData(y,ei))).join(''):'<div class="empty">Najnowsze wydarzenia pojawią się po wczytaniu bazy.</div>';
  box.querySelectorAll('[data-event-y]').forEach(x=>x.onclick=()=>openEventDetail(x.dataset.eventY,+x.dataset.eventI,'home'));
}

function chartSeries(containerId,valueId,series){
  const box=$(containerId),status=$(valueId);if(!box)return;
  const years=[...new Set(series.flatMap(item=>item.stats.filter(x=>x.avg!==null).map(x=>x.season)))].sort((a,b)=>+a-+b);
  const values=series.flatMap(item=>item.stats.map(x=>x.avg).filter(x=>x!==null));
  if(!years.length||!values.length){box.innerHTML='<div class="chartEmpty">Brak liczbowych wyników do narysowania wykresu.</div>';if(status)status.textContent='';return}
  const width=720,height=260,left=42,right=18,top=20,bottom=42,plotW=width-left-right,plotH=height-top-bottom,maxY=Math.max(1,Math.ceil(Math.max(...values))),yearX=new Map(years.map((year,index)=>[year,left+(years.length===1?plotW/2:index*plotW/(years.length-1))]));
  let svg=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Wykres średniej biegowej w sezonach">`;
  for(let i=0;i<=4;i++){const value=maxY*(4-i)/4,y=top+i*plotH/4;svg+=`<line class="chartGrid" x1="${left}" y1="${y}" x2="${width-right}" y2="${y}"></line><text class="chartAxis" x="${left-7}" y="${y+4}" text-anchor="end">${fmtNum(value,1)}</text>`}
  const labelStep=Math.max(1,Math.ceil(years.length/8));years.forEach((year,index)=>{if(index%labelStep===0||index===years.length-1)svg+=`<text class="chartAxis" x="${yearX.get(year)}" y="${height-15}" text-anchor="middle">${esc(year)}</text>`});
  series.forEach((item,seriesIndex)=>{const points=item.stats.filter(x=>x.avg!==null).sort((a,b)=>+a.season-+b.season).map(stat=>({stat,x:yearX.get(stat.season),y:top+(maxY-stat.avg)*plotH/maxY}));if(points.length>1)svg+=`<path class="chartLine" style="stroke:${item.color}" d="${points.map((point,index)=>`${index?'L':'M'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ')}"></path>`;for(const point of points){const label=`${item.name} • ${point.stat.season}: ${fmtNum(point.stat.avg,3)} pkt/bieg`;svg+=`<g class="chartPoint" tabindex="0" data-chart-label="${esc(label)}"><circle cx="${point.x}" cy="${point.y}" r="${seriesIndex?5:5.5}" style="fill:${item.color}"></circle><title>${esc(label)}</title></g>`}});
  svg+='</svg>';box.innerHTML=svg;
  const show=e=>{if(status)status.textContent=e.currentTarget.dataset.chartLabel};box.querySelectorAll('[data-chart-label]').forEach(point=>{point.addEventListener('pointerenter',show);point.addEventListener('focus',show);point.addEventListener('click',show)});if(status){const latest=series.flatMap(item=>item.stats.filter(x=>x.avg!==null).map(stat=>({item,stat}))).sort((a,b)=>+b.stat.season-+a.stat.season)[0];status.textContent=latest?`${latest.item.name} • ${latest.stat.season}: ${fmtNum(latest.stat.avg,3)} pkt/bieg`:''}
}

function playerScope(){const parts=[$('track').value,$('season').value&&`sezon ${$('season').value}`,$('league').value,$('comp').value,$('within').value&&`„${$('within').value.trim()}”`].filter(Boolean);return parts.length?parts.join(' • '):'cała kariera'}

renderStats=function(){const metric=cmpMetric(filtered),active=playerScope()!=='cała kariera';$('statCount').textContent=metric.starts.toLocaleString('pl-PL');$('statHeats').textContent=metric.heats.toLocaleString('pl-PL');$('statPoints').textContent=fmtPointsMetric(metric);$('statSeasons').textContent=metric.seasons.toLocaleString('pl-PL');$('statAvg').textContent=fmtNum(metric.avg);$('statHeatAvg').textContent=fmtNum(metric.heatAvg,3);$('statBest').textContent=fmtScore(metric.best);$('statScope').textContent=`Statystyki: ${playerScope()}`;$('statsClear').classList.toggle('hidden',!active);$('resultCount').textContent=`${filtered.length.toLocaleString('pl-PL')} wyników`};

function renderPlayerAnalytics(){
  if(currentPid===null)return;$('playerAnalytics').classList.remove('hidden');
  const records=metricRecords(filtered);expandedStats(records);trackList(records);const stats=CORE.seasonStats(records);
  $('seasonStats').innerHTML=stats.map(item=>`<article class="seasonStat"><strong>${esc(item.season)}</strong><div><span>Starty <b>${item.starts.toLocaleString('pl-PL')}</b></span><span>Biegi <b>${item.heats.toLocaleString('pl-PL')}</b></span><span>Punkty <b>${fmtScore(item.total)}${item.bonus?`+${fmtScore(item.bonus)}`:''}</b></span><span>Bonusy <b>${fmtScore(item.bonus)}</b></span><span>Śr. pkt / wynik <b>${fmtNum(item.avg)}</b></span><span>Śr. biegowa z bonusami <b>${fmtNum(item.heatAvg,3)}</b></span><span>Najlepszy wynik <b>${fmtScore(item.best)}</b></span></div></article>`).join('')||'<div class="empty">Brak wyników sezonowych dla wybranych filtrów.</div>';
  $('playerChartTitle').textContent=`Średnia biegowa z bonusami w sezonach${$('track').value?` • ${$('track').value}`:''}`;
  chartSeries('playerChart','playerChartValue',[{name:DB.players[currentPid][0],stats:stats.map(item=>({...item,avg:item.heatAvg})),color:'var(--secondary)'}]);
}

function renderComparisonChart(leftStats,rightStats,leftName,rightName){chartSeries('cmpChart','cmpChartValue',[{name:leftName,stats:leftStats.map(item=>({...item,avg:item.heatAvg})),color:'var(--secondary)'},{name:rightName,stats:rightStats.map(item=>({...item,avg:item.heatAvg})),color:'var(--primary)'}]);$('cmpLegend').innerHTML=`<span><i style="background:var(--secondary)"></i>${esc(leftName)}</span><span><i style="background:var(--primary)"></i>${esc(rightName)}</span>`}

function comparisonEventRows(rows){
  const unique=new Map();
  for(const [y,row,index] of rows){const ei=eventFromRow(y,index);if(ei===null)continue;const key=eventRefKeys.get(`${y}:${ei}`),d=eventData(y,ei);if(!key||!d||unique.has(key))continue;unique.set(key,{key,y,ei,eventDate:d.eventDate||'',points:val(row[1]),heats:val(row[2]),title:eventTitle(d),track:val(d.r[9]),competition:val(d.r[10]),league:val(d.r[8]),round:val(d.r[11])})}
  return [...unique.values()];
}

function renderCommonEvents(leftRows,rightRows,limit){
  const result=CORE.commonEvents(comparisonEventRows(leftRows),comparisonEventRows(rightRows)),leftName=DB.players[cmpPidA][0],rightName=DB.players[cmpPidB][0];
  const track=$('cmpTrack').value,league=$('cmpLeague').value,scope=track?` na torze ${track}`:league?` w lidze ${league}`:'';$('cmpCommonTitle').textContent=track?'Wspólne zawody na tym torze':league?'Wspólne zawody w tej lidze':'Wspólne zawody';$('cmpResultsTitle').textContent=track?'Wszystkie wyniki obu zawodników na tym torze':league?'Wszystkie wyniki obu zawodników w tej lidze':'Wszystkie wyniki obu zawodników w wybranym zakresie';$('commonSummary').innerHTML=`<b>Wspólne zawody${esc(scope)}: ${result.events.length.toLocaleString('pl-PL')}</b><div><span>${esc(leftName)} lepszy: <strong>${result.leftWins}</strong></span><span>${esc(rightName)} lepszy: <strong>${result.rightWins}</strong></span><span>Remisy: <strong>${result.ties}</strong></span></div><div class="commonAverages"><span>Średnia — ${esc(leftName)}: <strong>${fmtNum(result.leftAverage)}</strong></span><span>${esc(rightName)}: <strong>${fmtNum(result.rightAverage)}</strong></span></div><small>Bilans obejmuje wyłącznie ${result.compared.toLocaleString('pl-PL')} wspólnych wydarzeń z porównywalnym wynikiem i stabilnym eventKey.</small>`;
  const events=result.events.sort((a,b)=>String(b.left.eventDate||'').localeCompare(String(a.left.eventDate||''))||+b.left.y-+a.left.y||b.left.ei-a.left.ei);
  let count=limit||20;
  function showCommon(){
  $('commonEvents').innerHTML=events.length?events.slice(0,count).map(item=>{const diff=item.difference===null?'Brak porównywalnej wartości':item.difference===0?'Różnica: 0 pkt • remis':`Różnica: +${fmtScore(Math.abs(item.difference))} pkt dla ${item.difference>0?leftName:rightName}`;return `<article class="commonEvent" role="button" tabindex="0" data-common-event="${esc(item.key)}"><div class="eventYear">${esc(item.left.eventDate?fmtDate(item.left.eventDate):item.left.y)}</div><h3>${esc(item.left.competition||item.left.title)}</h3><div class="eventMeta">${esc([item.left.league,item.left.track,item.left.round].filter(Boolean).join(' • '))}</div><div class="commonScores"><span>${esc(leftName)} <b>${esc(item.left.points||'—')} pkt</b></span><span>${esc(rightName)} <b>${esc(item.right.points||'—')} pkt</b></span></div><small>${esc(diff)} • Otwórz wydarzenie →</small></article>`}).join(''):'<div class="panel cmpEmpty">Brak wspólnych wydarzeń dla wybranych filtrów.</div>';
  $('commonEvents').querySelectorAll('[data-common-event]').forEach(card=>card.onclick=()=>{const ref=eventKeyMap.get(card.dataset.commonEvent);if(ref)openEventDetail(ref[0],ref[1],'compare')});
  if(count<events.length){
    const more=document.createElement('button');
    more.className='miniBtn';
    more.textContent=`Kolejne wspólne zawody (${count} z ${events.length})`;
    more.onclick=()=>{count+=40;showCommon()};
    $('commonEvents').append(more);
  }
  }
  showCommon();

}

function currentRoute(){
  const rankForm = $('rankForm');
  if (rankForm && $('explore').open) return {view:'rankings', filters:rankForm.rankFilters || Object.fromEntries(new FormData(rankForm))};
  if(!$('eventDetail').classList.contains('hidden')&&currentEvent){const key=eventRefKeys.get(`${currentEvent[0]}:${currentEvent[1]}`);if(key)return {view:'event',eventKey:key}}
  if(!$('compareSection').classList.contains('hidden'))return comparisonRoute();
  if(!$('eventsSection').classList.contains('hidden')){const filters=eventFilterState();return {view:'events',eventSeason:filters.season,eventType:filters.type,eventLeague:filters.league,eventTrack:filters.track,eventCompetition:filters.competition,eventSearch:filters.search,eventTeam:filters.team,eventTime:filters.time==='all'?'':filters.time,eventSort:filters.sort==='newest'?'':filters.sort}}
  if(currentPid!==null&&!$('profile').classList.contains('hidden'))return {view:'player',playerKey:DB.players[currentPid][3]};
  return {view:'home'};
}

function controlValues(ids){const values={};for(const id of ids){const node=$(id);if(node)values[id]=node.value}return values}
function filterOption(node,value){
 if(!/^(league|comp|(?:event|cmp)(?:League|Comp))$/.test(node.id))return value;
 return [...node.options].find(o=>CORE.filterLabel(o.value)===CORE.filterLabel(value))?.value??value;
}
function setControlValues(values={}){for(const [id,value] of Object.entries(values)){const node=$(id);if(!node)continue;const next=value??'',choice=filterOption(node,next),isTextControl=node.tagName==='INPUT'||node.tagName==='TEXTAREA',hasOption=node.options&&[...node.options].some(option=>option.value===choice);if(isTextControl||hasOption)node.value=choice;
    else if(/^event(Season|League|Track|Comp|Type)$/.test(id))setProfileChoice(node,choice)}}
function captureViewContext(){
  const route=currentRoute(),context={route,scrollY:Math.max(0,Math.round(window.scrollY||0))};
  if(route.view==='player')Object.assign(context,{controls:controlValues(['season','league','comp','track','within','sort','resultMode']),openRows:[...document.querySelectorAll('.resultLine')].flatMap((line,i)=>line.open?[i]:[]),shown});
  if(route.view==='events')Object.assign(context,{controls:controlValues(['eventQ','eventSeason','eventType','eventLeague','eventTrack','eventComp','eventSort']),eventTimeMode,eventTeamFilter,eventShown});
  if(route.view==='rankings')context.ranking=$('rankForm').snapshot?.();
  if(route.view==='player')context.temporary=temporaryProfile;
  if(route.view==='compare' || route.view==='player'){
    const focused=document.activeElement, data=focused?.dataset;
    const y=data?.cmpEventY || data?.profileEventY, i=data?.cmpEventI || data?.profileEventI;
    context.focusEvent=data?.commonEvent || (y && eventRefKeys.get(`${y}:${i}`));
  }
  if(route.view==='compare')Object.assign(context,{advanced:$('cmpAdvanced').open,facets:document.querySelector('#compareFiltersPanel details').open,shared:$('cmpShared').open,listA:cmpShownA,listB:cmpShownB,commonShown:$('commonEvents').querySelectorAll('[data-common-event]').length,controls:controlValues(['cmpSeason','cmpLeague','cmpComp','cmpTrack']),hasComparison:cmpPidA!==null&&cmpPidB!==null});
  if(route.view==='event')context.eventReturnView=eventReturnView;
  return context;
}

function persistHistoryContext(){if(routeApplying||!DB||(history.state?.route?.view==='rankings'&&!$('returnExplore').hidden&&!$('explore').open))return;const context=captureViewContext();rememberProfile(context.route);history.replaceState({wz43:true,route:context.route,context},'',CORE.urlForRoute(location.href,context.route))}
function pushCurrentRoute(){if(routeApplying||!DB)return;const route=currentRoute(),context=captureViewContext();rememberProfile(route);history.pushState({wz43:true,route,context},'',CORE.urlForRoute(location.href,route))}

async function restoreScroll(value){await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));scrollTo({top:Number(value)||0,behavior:'instant'})}
async function applyRoute(route,context=null){
  const next=CORE.normalizeRoute(route);routeApplying=true;
  $('returnExplore').hidden=true;
  try{
    if ($('explore').open && $('rankForm') && next.view!=='rankings') $('explore').close();
    if(next.view==='rankings'){
      goHome();
      await openRanks('',next.filters,context?.ranking);
    }
    else if(next.view==='player'){const pid=findPidByKey(next.playerKey);if(pid<0){goHome();toast('Nie znaleziono zawodnika z udostępnionego linku')}else{selectPlayer(pid,profileSettings(next,context),!!context?.temporary)}}
    else if(next.view==='events'){openEvents();setControlValues({eventSeason:next.eventSeason,eventType:next.eventType,eventLeague:next.eventLeague,eventTrack:next.eventTrack,eventComp:next.eventCompetition,eventQ:next.eventSearch,eventSort:next.eventSort||'newest'});eventTimeMode=context?.eventTimeMode||next.eventTime||'all';eventTeamFilter=context?.eventTeamFilter||next.eventTeam||'';if(context?.controls)setControlValues(context.controls);applyEventFilters();eventShown=Math.max(60,Number(context?.eventShown)||60);renderEventList()}
    else if(next.view==='compare'){
      const a=findPidByKey(next.playerA),b=findPidByKey(next.playerB);
      openCompare(a>=0?a:null,b>=0?b:null,next,context);
    }
    else if(next.view==='event'){const ref=eventKeyMap.get(next.eventKey);if(!ref){goHome();toast('Nie znaleziono wydarzenia z udostępnionego linku')}else openEventDetail(ref[0],ref[1],context?.eventReturnView||'events')}
    else goHome();
  }finally{routeApplying=false}
  if(context&&next.view!=='player')await restoreScroll(context.scrollY);
  if(next.view==='compare')restoreEventFocus(context);
}

function restoreEventFocus(context){
  const key=context?.focusEvent;
  const ref=key && eventKeyMap.get(key);
  if(!ref)return;
  const [y,i]=ref;
  const link=[...$('commonEvents').querySelectorAll('[data-common-event]')].find(el=>el.dataset.commonEvent===key);
  const target=currentRoute().view==='player'?
    $('results').querySelector(`[data-profile-event-y="${y}"][data-profile-event-i="${i}"]`) :
    ($('cmpShared').open && link || $('compareOutput').querySelector(`[data-cmp-event-y="${y}"][data-cmp-event-i="${i}"]`));
  target?.focus({preventScroll:true});
}

async function shareUrl(title,url,copyOnly=false){
  if(!copyOnly && navigator.share){
    try{await navigator.share({title,url});return true}
    catch(error){if(error?.name==='AbortError')return true}
  }
  try{await navigator.clipboard.writeText(url)}
  catch{
    const input=document.createElement('textarea');
    input.value=url;input.style.position='fixed';input.style.opacity='0';
    document.body.appendChild(input);input.select();
    let ok=false;
    try{ok=document.execCommand('copy')}catch{}finally{input.remove()}
    if(!ok){toast('Nie udało się skopiować linku');return false}
  }
  toast('Link skopiowany');
  return true;
}

const _activateDBV43=activateDB;
activateDB=async function(db){await _activateDBV43(db);if(!initialRouteApplied){initialRouteApplied=true;const route=CORE.routeFromUrl(location.href);await applyRoute(route,history.state?.wz43 && CORE.urlForRoute(location.href,history.state.route)===CORE.urlForRoute(location.href,route) ? history.state.context : null);const context=captureViewContext();history.replaceState({wz43:true,route:context.route,context},'',CORE.urlForRoute(location.href,context.route))}};

activateUpdatedDB=async function(db){const hadDatabase=!!DB,context=hadDatabase?captureViewContext():null;await activateDB(db);if(context){await applyRoute(context.route,context);persistHistoryContext()}};

const _selectPlayerV43=selectPlayer;
selectPlayer=function(pid){const result=_selectPlayerV43(pid);if(!routeApplying)pushCurrentRoute();return result};
const _goHomeV43=goHome;
goHome=function(){$('playerAnalytics').classList.add('hidden');currentEvent=null;const result=_goHomeV43();if(!routeApplying)pushCurrentRoute();return result};
const _openEventsV43=openEvents;
openEvents=function(){$('playerAnalytics').classList.add('hidden');const result=_openEventsV43();if(!routeApplying)pushCurrentRoute();return result};
const _openCompareV43=openCompare;
openCompare=function(...args){$('playerAnalytics').classList.add('hidden');const result=_openCompareV43(...args);if(!routeApplying)pushCurrentRoute();return result};
const _openEventDetailV43=openEventDetail;
openEventDetail=function(y,ei,from='events'){$('playerAnalytics').classList.add('hidden');const result=_openEventDetailV43(y,ei,from);if(!routeApplying)pushCurrentRoute();return result};

window.addEventListener('popstate',event=>{if(!DB)return;const route=event.state?.route||CORE.routeFromUrl(location.href);
  if(route.view==='rankings' && $('explore').open && $('rankForm') &&
     CORE.urlForRoute(location.href,currentRoute())===CORE.urlForRoute(location.href,route))return;
  void applyRoute(route,event.state?.context||null)});
$('brand').onclick=()=>goHome();$('eventsBtn').onclick=()=>openEvents();$('homeEvents').onclick=()=>openEvents();$('latestAll').onclick=()=>openEvents();
$('compareBack').onclick=()=>history.length>1?history.back():goHome();$('eventsBack').onclick=()=>history.length>1?history.back():goHome();$('eventDetailBack').onclick=()=>history.length>1?history.back():goHome();
$('playerShare').onclick=()=>{if(currentPid!==null)void shareUrl(`Wyniki: ${DB.players[currentPid][0]}`,CORE.formatPlayerUrl(location.href,DB.players[currentPid][3]))};
$('eventShare').onclick=()=>{if(currentEvent){const key=eventRefKeys.get(`${currentEvent[0]}:${currentEvent[1]}`),d=eventData(currentEvent[0],currentEvent[1]);if(key&&d)void shareUrl(`Wyniki: ${eventTitle(d)}`,CORE.formatEventUrl(location.href,key))}};
$('statsClear').onclick=clearFilters;
$('sort').addEventListener('change',persistHistoryContext);$('loadMore').addEventListener('click',persistHistoryContext);
['eventSeason','eventType','eventLeague','eventTrack','eventComp','eventSort'].forEach(id=>$(id).addEventListener('change',persistHistoryContext));$('eventQ').addEventListener('input',persistHistoryContext);$('eventMore').addEventListener('click',persistHistoryContext);


// ===== v4.4: profil zawodnika, filtry kaskadowe i analiza progu =====
let playerView='results',rowHomeAwayMap={},teamClassification={events:0,classified:0,rows:0,classifiedRows:0};



metricRecords=function(rows){return (rows||[]).map(([season,row,index],fallback)=>{const rowIndex=Number.isInteger(index)?index:fallback,ei=eventFromRow(season,rowIndex),key=ei===null?'':eventRefKeys.get(`${season}:${ei}`)||'',event=analysisEvents.get(key);return {season,event,type:event?.type,capacity:event?.capacity,eventDate:event?.eventDate||'',date:event?.eventDate||'',points:val(row[1]),heats:val(row[2]),startNumber:val(row[14]),league:val(row[8]),track:val(row[9]),competition:val(row[10]),home:val(row[5]),away:val(row[6]),score:val(row[7]),round:val(row[11]),homeAway:rowHomeAwayMap[season]?.[rowIndex]||'UNKNOWN',order:rowIndex,rowIndex,eventKey:key,ref:[season,row,rowIndex]}})};

function playerFilterValues(){const tracks=[...advancedTrackSelection];return {season:$('season').value,league:$('league').value,competition:$('comp').value,track:tracks.length?'':$('track').value,tracks,trackMode:advancedTrackMode,search:$('within').value}}
function setSelectOptions(id,values,label,current){const node=$(id),safe=[...values];if(id==='track')current=safe.find(v=>CORE.canonicalTrackKey(v)===CORE.canonicalTrackKey(current))||current;if(id==="league"||id==="comp")current=safe.find(v=>CORE.filterLabel(v)===CORE.filterLabel(current))||current;if(current&&!safe.includes(current))safe.unshift(current);node.innerHTML=`<option value="">${esc(label)}</option>`+safe.map(value=>`<option value="${esc(value)}">${esc(value)}${value===current&&!values.includes(value)?' · brak dopasowania':''}</option>`).join('');node.value=current||''}
function refreshPlayerFilterOptions(){if(currentPid===null)return;const filters=playerFilterValues(),available=CORE.cascadingFilterOptions(profileRows,filters);
  setSelectOptions('capacity',unique(profileRows.map(r=>r.capacity)),'Wszystkie klasy',$('capacity').value);
  const known=new Set(available.track.map(CORE.canonicalTrackKey));
  missingTracks=new Set(filters.tracks.map(CORE.canonicalTrackKey).filter(k=>!known.has(k)));
  setSelectOptions('season',available.season,'Wszystkie sezony',filters.season);setSelectOptions('league',available.league,'Wszystkie ligi / kraje',filters.league);setSelectOptions('comp',available.competition,'Wszystkie rozgrywki',filters.competition);setSelectOptions('track',available.track,advancedTrackSelection.size?'Tor pojedynczy wyłączony':'Wszystkie tory',filters.track);$('track').disabled=advancedTrackSelection.size>0;renderAdvancedTrackOptions(available.track)}
playerScope=function(){const parts=[$('season').value,$('league').value,$('comp').value,$('track').value,$('within').value&&`„${$('within').value.trim()}”`].filter(Boolean);return parts.length?parts.join(' • '):'Cała kariera'};

function setPlayerView(view,{historyUpdate=true,render=true}={}){playerView=['results','form','stats','threshold'].includes(view)?view:'results';$('resultsSection').classList.toggle('hidden',playerView!=='results');$('playerStatsView').classList.toggle('hidden',!['form','stats'].includes(playerView));$('playerStatsView').classList.toggle('formOnly',playerView==='form');$('thresholdView').classList.toggle('hidden',playerView!=='threshold');$('playerTabs').querySelectorAll('[data-player-view]').forEach(button=>{const active=button.dataset.playerView===playerView;button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active))});syncProfileEmpty();if(render){if(playerView==='form')renderCurrentForm();if(playerView==='stats')renderPlayerAnalytics();if(playerView==='threshold')renderThreshold()}if(historyUpdate&&!routeApplying)persistHistoryContext()}
function hidePlayerV44(){$('profileEmpty').classList.add('hidden');$('playerNav').classList.add('hidden');$('playerStatsView').classList.add('hidden');$('thresholdView').classList.add('hidden')}

applyFilters=function(){if(currentPid===null)return;shown=60;const model=CORE.filterRecords(metricRecords(currentAll),playerFilterValues());filtered=CORE.sortPlayerResults(model,sortMode).map(record=>record.ref);refreshPlayerFilterOptions();renderStats();renderPlayerAnalytics();renderResults();$('playerScope').textContent=playerScope();renderThreshold()};

function thresholdRecords(){const place=$('thresholdPlace').value;return CORE.filterRecords(metricRecords(filtered),{homeAway:place})}
function thresholdNumber(value,digits=1){return value===null||value===undefined?'—':Number(value).toLocaleString('pl-PL',{minimumFractionDigits:digits,maximumFractionDigits:digits})}
function thresholdChart(analysis){if(!analysis.sample)return '<div class="chartEmpty">Brak liczbowych wyników do narysowania wykresu.</div>';const items=analysis.results,width=720,height=250,left=38,right=18,top=20,bottom=35,plotW=width-left-right,plotH=height-top-bottom,max=Math.max(analysis.threshold,...items.map(item=>item.value),1),min=Math.min(0,analysis.threshold,...items.map(item=>item.value)),range=Math.max(1,max-min),x=index=>left+(items.length===1?plotW/2:index*plotW/(items.length-1)),y=value=>top+(max-value)*plotH/range,thresholdY=y(analysis.threshold);let svg=`<svg class="thresholdChart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Kolejne wyniki względem progu ${analysis.threshold}">`;for(let i=0;i<=4;i++){const value=max-(range*i/4),gy=top+i*plotH/4;svg+=`<line class="chartGrid" x1="${left}" y1="${gy}" x2="${width-right}" y2="${gy}"></line><text class="chartAxis" x="${left-6}" y="${gy+4}" text-anchor="end">${thresholdNumber(value,1)}</text>`}svg+=`<line class="thresholdLine" x1="${left}" y1="${thresholdY}" x2="${width-right}" y2="${thresholdY}"></line><text class="chartAxis" x="${width-right}" y="${Math.max(12,thresholdY-5)}" text-anchor="end">próg ${thresholdNumber(analysis.threshold,1)}</text>`;if(items.length>1)svg+=`<path class="resultLine" d="${items.map((item,index)=>`${index?'L':'M'} ${x(index)} ${y(item.value)}`).join(' ')}"></path>`;items.forEach((item,index)=>{svg+=`<circle class="${item.outcome.toLowerCase()}Point" cx="${x(index)}" cy="${y(item.value)}" r="5"><title>${item.record.season} • ${thresholdNumber(item.value,1)} pkt • ${item.outcome}</title></circle>`});return svg+'</svg>'}
function renderThreshold(){if(currentPid===null||!$('thresholdOutput'))return;const line=$('thresholdLine').value,lastN=+$('thresholdLast').value,pointsMode=$('thresholdPoints').value,analysis=CORE.analyzeThreshold(thresholdRecords(),line,{lastN,pointsMode}),outcome=(name,count,pct)=>`<div class="thresholdOutcome ${name.toLowerCase()}"><strong>${name}</strong><b>${count}/${analysis.sample}</b><span>${thresholdNumber(pct,1)}%</span>${analysis.sample?`<progress max="100" value="${pct}" aria-label="${name}"></progress>`:''}</div>`,metric=(label,value,digits=1)=>`<div class="thresholdMetric"><strong>${thresholdNumber(value,digits)}</strong><span>${label}</span></div>`;
  if(analysis.threshold===null){$('thresholdOutput').innerHTML='<div class="panel empty">Wpisz prawidłową wartość progu.</div>';return}
  const newestAnalysis=CORE.sortPlayerResults(analysis.results.map(item=>({...item,...item.record})),'new'),list=newestAnalysis.map(item=>{const r=item.record,click=item.record.eventKey?' clickable':'',when=r.eventDate?fmtDate(r.eventDate):r.season;return `<article class="thresholdRecord${click}" ${item.record.eventKey?`role="button" tabindex="0" data-threshold-event="${esc(item.record.eventKey)}"`:''}><div><h4>${esc(when)} • ${esc(r.track||r.competition||r.league||'Wynik')}</h4><p>${esc([r.league,r.competition,r.home&&r.away?`${r.home} – ${r.away}`:'',r.homeAway==='HOME'?'dom':r.homeAway==='AWAY'?'wyjazd':''].filter(Boolean).join(' • '))}</p>${r.heats?`<div class="thresholdHeats">Biegi: ${esc(r.heats)}</div>`:''}${r.startNumber?`<div class="thresholdStart">Numer startowy: #${esc(r.startNumber)}</div>`:''}</div><div class="thresholdValue"><b>${esc(r.points||'—')} pkt</b><span class="thresholdBadge ${item.outcome.toLowerCase()}">${item.outcome} ${thresholdNumber(analysis.threshold,1)}</span></div></article>`}).join('');
  $('thresholdOutput').innerHTML=`<div class="panel"><div class="comparisonScope">Analiza progu: ${thresholdNumber(analysis.threshold,1)} pkt • ${esc(playerScope())}</div><div class="thresholdSummary">${outcome('Powyżej',analysis.over,analysis.overPct)}${outcome('Poniżej',analysis.under,analysis.underPct)}${outcome('Równo',analysis.push,analysis.pushPct)}</div><div class="thresholdSample">Próba: <b>${analysis.sample} startów</b> • ${analysis.sampleLabel}</div><div class="thresholdMetrics">${metric('średnia',analysis.mean)}${metric('mediana',analysis.median)}${metric('minimum',analysis.min)}${metric('maksimum',analysis.max)}${metric(pointsMode==='pointsBonus'?'średnia biegowa z bonusami':'średnia biegowa bez bonusów',analysis.heatAverage,3)}${metric('śr. liczba biegów',analysis.averageHeats,2)}${metric('odchylenie standardowe',analysis.standardDeviation,2)}${metric('rozpoznane biegi',analysis.heats,0)}</div><div class="chartHeading"><h3>Kolejne wyniki i linia progu</h3></div><div class="chartBox">${thresholdChart(analysis)}</div><p class="thresholdDisclaimer">To historyczny opis próby, nie prognoza ani rekomendacja zakładu. Przy opcji „Punkty + bonusy” niejednoznaczne zapisy są pomijane.</p></div><div class="thresholdListTitle">Rekordy użyte do analizy</div>${list||'<div class="panel empty">Brak wiarygodnych wyników liczbowych dla wybranego zakresu.</div>'}`;
  $('thresholdOutput').querySelectorAll('[data-threshold-event]').forEach(card=>card.onclick=()=>{const ref=eventKeyMap.get(card.dataset.thresholdEvent);if(ref)openEventDetail(ref[0],ref[1],'profile')});
  $('quickThresholds').querySelectorAll('button').forEach(button=>button.classList.toggle('active',Number(button.dataset.line)===analysis.threshold));
}

const _selectPlayerV44=selectPlayer;
selectPlayer=function(pid,state=profileSettings()){
  restoreProfile(state);
  const result=_selectPlayerV44(pid);
  $('playerNav').classList.remove('hidden');
  setPlayerView(playerView,{historyUpdate:false,render:false});
  return result;
};
const _goHomeV44=goHome;goHome=function(){hidePlayerV44();return _goHomeV44()};
const _openEventsV44=openEvents;openEvents=function(){hidePlayerV44();return _openEventsV44()};
const _openCompareV44=openCompare;openCompare=function(...args){hidePlayerV44();return _openCompareV44(...args)};
const _openEventDetailV44=openEventDetail;openEventDetail=function(y,ei,from='events'){if(!routeApplying)persistHistoryContext();hidePlayerV44();return _openEventDetailV44(y,ei,from)};

const _currentRouteV44=currentRoute;
currentRoute=function(){const route=_currentRouteV44();if(route.view!=='player')return route;return {...route,profileView:playerView,threshold:$('thresholdLine').value,season:$('season').value,league:$('league').value,competition:$('comp').value,track:advancedTrackSelection.size?'':$('track').value,tracks:[...advancedTrackSelection],trackMode:advancedTrackMode,homeAway:$('thresholdPlace').value,lastN:+$('thresholdLast').value,pointsMode:$('thresholdPoints').value}};
const _captureViewContextV44=captureViewContext;
captureViewContext=function(){const context=_captureViewContextV44();if(context.route.view==='player'){context.controls={...(context.controls||{}),...controlValues(['thresholdLine','thresholdPlace','thresholdLast','thresholdPoints'])};context.playerView=playerView;context.analysis=cleanProfile({...context.route,sort:sortMode,trackPreferences})}return context};
$('quickThresholds').innerHTML=[5.5,6.5,7.5,8.5,9.5,10.5,11.5].map(line=>`<button type="button" data-line="${line}">${String(line).replace('.',',')}</button>`).join('');
$('quickThresholds').querySelectorAll('button').forEach(button=>button.onclick=()=>{$('thresholdLine').value=String(button.dataset.line).replace('.',',');renderThreshold();persistHistoryContext()});
$('playerTabs').querySelectorAll('[data-player-view]').forEach(button=>button.onclick=()=>setPlayerView(button.dataset.playerView));
['season','league','comp','track'].forEach(id=>$(id).addEventListener('change',()=>{applyFilters();persistHistoryContext()}));
$('within').addEventListener('input',()=>{applyFilters();persistHistoryContext()});
['thresholdLine','thresholdPoints'].forEach(id=>$(id).addEventListener(id==='thresholdLine'?'input':'change',()=>{renderThreshold();persistHistoryContext()}));
$('playerShare').onclick=()=>{if(currentPid!==null)void shareUrl(`Wyniki: ${DB.players[currentPid][0]}`,CORE.urlForRoute(location.href,currentRoute()))};

// ===== v4.5: forma, szybkie filtry i rozszerzone porównanie =====
let profileFilteredModel=[],formChartMetric='points',advancedTrackSelection=new Set(),advancedTrackMode='include',advancedTrackQuery='',advancedTrackAvailable=[];

function renderAdvancedTrackOptions(values=advancedTrackAvailable){
  advancedTrackAvailable=CORE.canonicalDisplayValues([...(values||[]),...advancedTrackSelection],'track');
  const query=norm(advancedTrackQuery),visible=advancedTrackAvailable.filter(track=>!query||norm(track).includes(query));
  const selectedKeys=new Set([...advancedTrackSelection].map(CORE.canonicalTrackKey));
  if(!$('multiTrackPanel').classList.contains('hidden'))$('multiTrackOptions').innerHTML=visible.length?visible.map(track=>`<label class="multiTrackOption"><input type="checkbox" data-multi-track="${esc(track)}" ${selectedKeys.has(CORE.canonicalTrackKey(track))?'checked':''}><span>${esc(track)}${missingTracks.has(CORE.canonicalTrackKey(track))?' · brak dopasowania':''}</span></label>`).join(''):'<div class="empty">Brak torów pasujących do wyszukiwania.</div>';
  $('multiTrackCount').textContent=`${selectedKeys.size} wybranych`;
  $('multiTrackSummary').textContent=selectedKeys.size?`${advancedTrackMode==='exclude'?'Wszystkie poza':'Tylko wybrane'} • ${selectedKeys.size}`:'Filtr zaawansowany nieaktywny';
  document.querySelectorAll('input[name="multiTrackMode"]').forEach(input=>{input.checked=input.value===advancedTrackMode});
  $('multiTrackOptions').querySelectorAll('[data-multi-track]').forEach(input=>input.onchange=()=>{const key=CORE.canonicalTrackKey(input.dataset.multiTrack);for(const selected of [...advancedTrackSelection])if(CORE.canonicalTrackKey(selected)===key)advancedTrackSelection.delete(selected);if(input.checked)advancedTrackSelection.add(input.dataset.multiTrack);if(advancedTrackSelection.size)$('track').value='';applyFilters();persistHistoryContext()});
}

function toggleAdvancedTracks(){const panel=$('multiTrackPanel'),open=panel.classList.contains('hidden');panel.classList.toggle('hidden',!open);$('multiTrackToggle').setAttribute('aria-expanded',String(open));$('multiTrackToggle').textContent=open?'Ukryj wybór wielu torów':'Wybierz wiele torów';if(open)renderAdvancedTrackOptions()}
function clearAdvancedTracks(){advancedTrackSelection.clear();advancedTrackQuery='';$('multiTrackSearch').value='';applyFilters();persistHistoryContext()}

function startWord(value){const amount=Math.abs(Number(value)||0),lastTwo=amount%100,last=amount%10;return amount===1?'start':lastTwo>=12&&lastTwo<=14?'startów':last>=2&&last<=4?'starty':'startów'}
function formBlock(title,stats){const availability=stats.available<stats.requested?`<small>Dostępne ${stats.available} ${startWord(stats.available)}</small>`:'';return `<article class="formBlock"><div class="formBlockHead"><b>${title}</b>${availability}</div><div class="formResults">${stats.results.length?stats.results.map(result=>`<span>${esc(result)}</span>`).join(''):'<em>Brak wyników</em>'}</div><div class="formMetrics"><span>Średnia <b>${fmtNum(stats.average)} pkt</b></span><span>Śr. biegowa z bonusami <b>${fmtNum(stats.heatAverage,3)}</b></span></div></article>`}

function renderCurrentForm(){if(currentPid===null)return;const records=metricRecords(filtered),form=CORE.currentForm(records);$('currentForm').innerHTML=formBlock('Ostatnie 5',form.last5)+formBlock('Ostatnie 10',form.last10);renderFormChart(records)}

function formChartValue(record,metric,points=CORE.parsePointsBreakdown(record.points),heats=CORE.parseHeats(record.heats)){if(metric==='points')return points.pointsReliable?points.points:null;if(!points.pointsReliable||!heats.rides)return null;const total=points.reliable?points.totalWithBonus:points.points;return total/heats.rides}

function renderFormChart(records){const box=$('formChart'),status=$('formChartValue');if(!box)return;const recent=CORE.lastRecords(records,30),series=recent.map(record=>({record,value:formChartValue(record,formChartMetric)})).filter(item=>item.value!==null);$('formChartToggle').querySelectorAll('[data-form-metric]').forEach(button=>button.classList.toggle('active',button.dataset.formMetric===formChartMetric));if(!series.length){box.innerHTML='<div class="chartEmpty">Brak wiarygodnych danych do wykresu formy.</div>';status.textContent='';return}const moving=series.map((item,index)=>{const window=series.slice(Math.max(0,index-4),index+1);return window.reduce((sum,entry)=>sum+entry.value,0)/window.length}),width=720,height=250,left=38,right=18,top=20,bottom=35,plotW=width-left-right,plotH=height-top-bottom,max=Math.max(1,...series.map(item=>item.value)),min=Math.min(0,...series.map(item=>item.value)),range=Math.max(1,max-min),x=index=>left+(series.length===1?plotW/2:index*plotW/(series.length-1)),y=value=>top+(max-value)*plotH/range;let svg=`<svg class="formChart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Forma zawodnika w kolejnych startach">`;for(let i=0;i<=4;i++){const value=max-range*i/4,gy=top+i*plotH/4;svg+=`<line class="chartGrid" x1="${left}" y1="${gy}" x2="${width-right}" y2="${gy}"></line><text class="chartAxis" x="${left-6}" y="${gy+4}" text-anchor="end">${fmtNum(value,1)}</text>`}if(series.length>1){svg+=`<path class="formResultLine" d="${series.map((item,index)=>`${index?'L':'M'} ${x(index)} ${y(item.value)}`).join(' ')}"></path><path class="movingAverageLine" d="${moving.map((value,index)=>`${index?'L':'M'} ${x(index)} ${y(value)}`).join(' ')}"></path>`}series.forEach((item,index)=>{const record=item.record,heat=formChartValue(record,'heat'),label=[record.season,record.track,record.competition,`${record.points||'—'} pkt`,heat===null?'':`śr. biegowa ${fmtNum(heat,3)}`].filter(Boolean).join(' • ');svg+=`<g class="chartPoint" tabindex="0" data-form-label="${esc(label)}"><circle cx="${x(index)}" cy="${y(item.value)}" r="5"></circle><title>${esc(label)}</title></g>`});svg+='</svg>';box.innerHTML=svg;const show=event=>{status.textContent=event.currentTarget.dataset.formLabel};box.querySelectorAll('[data-form-label]').forEach(point=>{point.addEventListener('pointerenter',show);point.addEventListener('focus',show);point.addEventListener('click',show)});status.textContent=series.at(-1)?.record?[series.at(-1).record.season,series.at(-1).record.track,`${series.at(-1).record.points||'—'} pkt`].filter(Boolean).join(' • '):''}

function comparisonFormCard(player,form,regular){const stats=form.last10;return `<article class="cmpFormCard"><h4>${esc(player[0])}</h4><div class="cmpFormResults"><span>Ostatnie 5</span><b>${esc(form.last5.results.join(' • ')||'—')}</b></div><div class="cmpFormResults"><span>Ostatnie 10</span><b>${esc(stats.results.join(' • ')||'—')}</b></div><div class="cmpFormGrid"><span>Śr. 5 <b>${fmtNum(form.last5.average)}</b></span><span>Śr. biegowa z bonusami 5 <b>${fmtNum(form.last5.heatAverage,3)}</b></span><span>Śr. 10 <b>${fmtNum(stats.average)}</b></span><span>Śr. biegowa z bonusami 10 <b>${fmtNum(stats.heatAverage,3)}</b></span><span>Min / max <b>${fmtScore(stats.min)} / ${fmtScore(stats.max)}</b></span><span>Regularność σ <b>${fmtNum(stats.standardDeviation,2)}</b></span></div>${regular?'<small class="regularBadge">bardziej regularny w ostatnich 10</small>':''}</article>`}

function renderComparisonForm(leftRows,rightRows,leftPlayer,rightPlayer){const left=CORE.currentForm(metricRecords(leftRows)),right=CORE.currentForm(metricRecords(rightRows)),ls=left.last10.standardDeviation,rs=right.last10.standardDeviation,leftRegular=ls!==null&&rs!==null&&ls<rs,rightRegular=ls!==null&&rs!==null&&rs<ls;$('cmpForm').innerHTML=`<div class="analyticsTitle"><div><h3>Aktualna forma</h3><p>Ostatnie starty w zakresie wybranych filtrów. Niższe odchylenie oznacza większą regularność.</p></div></div><div class="cmpFormGridCards">${comparisonFormCard(leftPlayer,left,leftRegular)}${comparisonFormCard(rightPlayer,right,rightRegular)}</div>`}

function syncFastControls(){const place=$('thresholdPlace').value,last=$('thresholdLast').value;$('thresholdRangeChips').querySelectorAll('[data-threshold-last]').forEach(button=>button.classList.toggle('active',button.dataset.thresholdLast===last));$('thresholdPlaceChips').querySelectorAll('[data-threshold-place]').forEach(button=>button.classList.toggle('active',button.dataset.thresholdPlace===place));renderQuickProfileFilters()}

function renderQuickProfileFilters(){if(currentPid===null)return;const records=profileRows,seasons=[...new Set(records.map(record=>record.season))].sort((a,b)=>+b-+a),latest=seasons[0]||'',ekstraligaCompetition=records.find(record=>CORE.normalize(record.competition)==='ekstraliga')?.competition||'',ekstraligaLeague=records.find(record=>CORE.normalize(record.league)==='ekstraliga')?.league||'',buttons=[];if(latest)buttons.push({type:'season',value:latest,label:latest,active:$('season').value===latest});if(ekstraligaCompetition)buttons.push({type:'competition',value:ekstraligaCompetition,label:'Ekstraliga',active:$('comp').value===ekstraligaCompetition});else if(ekstraligaLeague)buttons.push({type:'league',value:ekstraligaLeague,label:'Ekstraliga',active:$('league').value===ekstraligaLeague});buttons.push({type:'place',value:'HOME',label:'Dom',active:$('thresholdPlace').value==='HOME'},{type:'place',value:'AWAY',label:'Wyjazd',active:$('thresholdPlace').value==='AWAY'},{type:'last',value:'5',label:'Ostatnie 5',active:$('thresholdLast').value==='5'},{type:'last',value:'10',label:'Ostatnie 10',active:$('thresholdLast').value==='10'});$('quickProfileFilters').innerHTML=buttons.map(item=>`<button class="${item.active?'active':''}" data-quick-type="${item.type}" data-quick-value="${esc(item.value)}">${esc(item.label)}</button>`).join('')+'<button class="clearChip" data-quick-type="clear">× Wyczyść</button>';$('quickProfileFilters').querySelectorAll('[data-quick-type]').forEach(button=>button.onclick=()=>{const type=button.dataset.quickType,value=button.dataset.quickValue;if(type==='season')$('season').value=$('season').value===value?'':value;else if(type==='league')$('league').value=$('league').value===value?'':value;else if(type==='competition')$('comp').value=$('comp').value===value?'':value;else if(type==='place')$('thresholdPlace').value=$('thresholdPlace').value===value?'':value;else if(type==='last')$('thresholdLast').value=$('thresholdLast').value===value?'0':value;else if(type==='clear'){clearProfileFiltersV45();return}applyFilters();persistHistoryContext()})}

function clearProfileFiltersV45(){['season','league','comp','track'].forEach(id=>$(id).value='');$('within').value='';$('thresholdPlace').value='';$('thresholdLast').value='0';advancedTrackSelection.clear();advancedTrackMode='include';advancedTrackQuery='';applyFilters();persistHistoryContext()}

playerScope=function(){const trackScope=advancedTrackSelection.size?`${advancedTrackMode==='exclude'?'bez':'tylko'}: ${[...advancedTrackSelection].join(', ')}`:$('track').value,parts=[$('season').value,$('league').value,$('comp').value,trackScope,$('thresholdPlace').value==='HOME'?'Dom':$('thresholdPlace').value==='AWAY'?'Wyjazd':'',+$('thresholdLast').value?`ostatnie ${$('thresholdLast').value}`:'',$('within').value&&`„${$('within').value.trim()}”`].filter(Boolean);return parts.length?parts.join(' • '):'Cała kariera'};

applyFilters=function(){if(currentPid===null)return;shown=60;const filters=playerFilterValues();
  profileFilteredModel=WZActivity.scopedRecords(profileRows,filters,DB.players[currentPid][2]);
  const scoped=profileFilteredModel;
  filtered=CORE.sortPlayerResults(scoped,sortMode).map(record=>record.ref);refreshPlayerFilterOptions();renderStats();renderResults();syncProfileEmpty();
  $('playerScope').textContent=playerScope();
  if(playerView==='stats')renderPlayerAnalytics();
  if(playerView==='form')renderCurrentForm();
  if(playerView==='threshold')renderThreshold();else syncFastControls()};

const _renderThresholdV45=renderThreshold;
renderThreshold=function(){_renderThresholdV45();if(currentPid===null||!$('thresholdOutput')||!profileFilteredModel.length){syncFastControls();return}const line=$('thresholdLine').value,pointsMode=$('thresholdPoints').value,lastN=+$('thresholdLast').value,analysis=CORE.analyzeThreshold(profileFilteredModel,line,{pointsMode,lastN}),trend=CORE.thresholdTrend(profileFilteredModel,line,{pointsMode}),summary=$('thresholdOutput').querySelector('.thresholdSummary'),sample=$('thresholdOutput').querySelector('.thresholdSample');if(summary){const streak=trend.streak.outcome?`${trend.streak.count} × ${trend.streak.outcome}`:'—';summary.insertAdjacentHTML('afterend',`<div class="thresholdTrends"><span>Ostatnie 5 <b>OVER ${trend.last5.over}/${trend.last5.sample}</b></span><span>Ostatnie 10 <b>OVER ${trend.last10.over}/${trend.last10.sample}</b></span><span>Aktualna seria <b>${streak}</b></span></div>`)}if(sample){let warning='';if(analysis.sample>=1&&analysis.sample<=5)warning='<div class="sampleWarning"> Mała próba – wynik może być mało reprezentatywny.</div>';else if(analysis.sample<=10&&analysis.sample>5)warning='<div class="sampleWarning limited"> Ograniczona próba – interpretuj wynik ostrożnie.</div>';sample.innerHTML=`Próba: <b>${analysis.sample} ${analysis.sample===1?'start':'startów'}</b>${warning}`}syncFastControls()};

$('thresholdRangeChips').innerHTML=[['5','Ostatnie 5'],['10','Ostatnie 10'],['20','Ostatnie 20'],['0','Wszystkie']].map(([value,label])=>`<button data-threshold-last="${value}">${label}</button>`).join('');
$('thresholdPlaceChips').innerHTML=[['','Wszystkie'],['HOME','Dom'],['AWAY','Wyjazd']].map(([value,label])=>`<button data-threshold-place="${value}">${label}</button>`).join('');
$('thresholdRangeChips').querySelectorAll('[data-threshold-last]').forEach(button=>button.onclick=()=>{$('thresholdLast').value=button.dataset.thresholdLast;applyFilters();persistHistoryContext()});
$('thresholdPlaceChips').querySelectorAll('[data-threshold-place]').forEach(button=>button.onclick=()=>{$('thresholdPlace').value=button.dataset.thresholdPlace;applyFilters();persistHistoryContext()});
$('formChartToggle').querySelectorAll('[data-form-metric]').forEach(button=>button.onclick=()=>{formChartMetric=button.dataset.formMetric;renderFormChart(metricRecords(filtered));persistHistoryContext()});

['thresholdPlace','thresholdLast'].forEach(id=>$(id).addEventListener('change',()=>{applyFilters();persistHistoryContext()}));
$('clearFilters').onclick=clearProfileFiltersV45;$('statsClear').onclick=clearProfileFiltersV45;
$('multiTrackToggle').onclick=toggleAdvancedTracks;
$('multiTrackSearch').oninput=event=>{advancedTrackQuery=event.target.value;renderAdvancedTrackOptions()};
$('multiTrackAll').onclick=()=>{const query=norm(advancedTrackQuery);for(const track of advancedTrackAvailable){if(!query||norm(track).includes(query))advancedTrackSelection.add(track)}$('track').value='';applyFilters();persistHistoryContext()};
$('multiTrackClear').onclick=clearAdvancedTracks;
document.querySelectorAll('input[name="multiTrackMode"]').forEach(input=>input.onchange=()=>{if(!input.checked)return;advancedTrackMode=input.value==='exclude'?'exclude':'include';applyFilters();persistHistoryContext()});

// ===== etap A: ligi profilu, historia toru i wykres formy =====
let activeLeagueFamily='',formChartLimit='10';

const _playerFilterValuesStageA=playerFilterValues;
playerFilterValues=function(){return {..._playerFilterValuesStageA(),leagueFamily:activeLeagueFamily,
  ...controlValues(scopeFields), within:$('within').value,homeAway:$('thresholdPlace').value,
  lastN:+$('thresholdLast').value,invalidScope:profileInvalid}};

renderQuickProfileFilters=function(){
  if(currentPid===null)return;
  const records=profileRows,seasons=[...new Set(records.map(record=>record.season))].sort((a,b)=>+b-+a),latest=seasons[0]||'',ekstraligaCompetition=records.find(record=>CORE.normalize(record.competition)==='ekstraliga')?.competition||'',ekstraligaLeague=records.find(record=>CORE.normalize(record.league)==='ekstraliga')?.league||'',buttons=[];
  if(latest)buttons.push({type:'season',value:latest,label:latest,active:$('season').value===latest});
  if(ekstraligaCompetition)buttons.push({type:'competition',value:ekstraligaCompetition,label:'Ekstraliga',active:$('comp').value===ekstraligaCompetition&&!activeLeagueFamily});
  else if(ekstraligaLeague)buttons.push({type:'league',value:ekstraligaLeague,label:'Ekstraliga',active:$('league').value===ekstraligaLeague&&!activeLeagueFamily});
  for(const family of CORE.leagueQuickFilters(records))buttons.push({type:'leagueFamily',value:family.id,label:family.label,active:activeLeagueFamily===family.id});
  buttons.push({type:'place',value:'HOME',label:'Dom',active:$('thresholdPlace').value==='HOME'},{type:'place',value:'AWAY',label:'Wyjazd',active:$('thresholdPlace').value==='AWAY'},{type:'last',value:'5',label:'Ostatnie 5',active:$('thresholdLast').value==='5'},{type:'last',value:'10',label:'Ostatnie 10',active:$('thresholdLast').value==='10'});
  $('quickProfileFilters').innerHTML=buttons.map(item=>`<button class="${item.active?'active':''}" data-quick-type="${item.type}" data-quick-value="${esc(item.value)}">${esc(item.label)}</button>`).join('')+'<button class="clearChip" data-quick-type="clear">× Wyczyść</button>';
  $('quickProfileFilters').querySelectorAll('[data-quick-type]').forEach(button=>button.onclick=()=>{
    const type=button.dataset.quickType,value=button.dataset.quickValue;
    if(type==='season')$('season').value=$('season').value===value?'':value;
    else if(type==='league'){$('league').value=$('league').value===value?'':value;activeLeagueFamily='';}
    else if(type==='competition'){$('comp').value=$('comp').value===value?'':value;activeLeagueFamily='';}
    else if(type==='leagueFamily'){activeLeagueFamily=activeLeagueFamily===value?'':value;$('league').value='';$('comp').value='';}
    else if(type==='place')$('thresholdPlace').value=$('thresholdPlace').value===value?'':value;
    else if(type==='last')$('thresholdLast').value=$('thresholdLast').value===value?'0':value;
    else if(type==='clear'){clearProfileFiltersV45();return;}
    applyFilters();persistHistoryContext();
  });
};

const _clearProfileFiltersStageA=clearProfileFiltersV45;
clearProfileFiltersV45=function(){resetProfileScope();activeLeagueFamily='';_clearProfileFiltersStageA()};

const _playerScopeStageA=playerScope;
playerScope=function(){
  const error=CORE.scopeError(CORE.analysisScope({...controlValues(scopeFields),invalidScope:profileInvalid}));
  if(error)return error;
  const parts=[];
  if(activeLeagueFamily)parts.push(CORE.leagueQuickFilters(profileRows).find(item=>item.id===activeLeagueFamily)?.label||activeLeagueFamily);
  scopeChips((label,value)=>parts.push(label+' '+value));
  const other=_playerScopeStageA();
  if(other!=='Cała kariera'||!parts.length)parts.push(other);
  return parts.join(' • ');
};

function renderTrackHistorySummary(){
  const box=$('trackHistorySummary'),track=!advancedTrackSelection.size?$('track').value:'';
  if(!box||!track||!filtered.length){box?.classList.add('hidden');return;}
  const history=CORE.trackHistory(profileFilteredModel,track),metric=history.metric,last5=history.last5.map(record=>record.points||'—').join(' • ')||'—';
  box.innerHTML=`<div class="trackHistoryHead"><div><span>Historia na torze</span><h3>${esc(track)}</h3></div><button class="miniBtn" data-clear-track-history>Wyczyść tor</button></div><div class="trackHistoryMetrics"><span>Starty <b>${metric.starts}</b></span><span>Biegi <b>${metric.heats}</b></span><span>Punkty <b>${fmtScore(metric.total)}</b></span><span>Bonusy <b>${fmtScore(metric.bonus)}</b></span><span>Śr. pkt/start <b>${fmtNum(metric.avg)}</b></span><span>Śr. biegowa z bonusami <b>${fmtNum(metric.heatAvg,3)}</b></span><span>Najlepszy wynik <b>${fmtScore(metric.best)}</b></span><span>Ostatnie 5 <b>${esc(last5)}</b></span></div>`;
  box.classList.remove('hidden');box.querySelector('[data-clear-track-history]').onclick=()=>{$('track').value='';applyFilters();persistHistoryContext()};
}

function openTrackHistory(track){
  const season=$('season').value;
  activeLeagueFamily='';advancedTrackSelection.clear();advancedTrackMode='include';advancedTrackQuery='';
  $('league').value='';$('comp').value='';$('within').value='';$('thresholdPlace').value='';$('thresholdLast').value='0';
  refreshPlayerFilterOptions();$('season').value=season;$('track').value=track;
  applyFilters();persistHistoryContext();scrollTo({top:$('playerNav').offsetTop||0,behavior:'auto'});
}

try {
  const mode=localStorage.getItem('wz-results');
  if(['compact','dense','full'].includes(mode)) $('resultMode').value=mode;
} catch {}
$('resultMode').onchange=()=>{
  const mode=$('resultMode').value;
  renderResults();
  try {localStorage.setItem('wz-results',mode)} catch {}
  persistHistoryContext();
};
renderFormChart=function(records){
  const box=$('formChart'),status=$('formChartValue');if(!box)return;
   formPeriod(records);const all=CORE.formSeries(records,formChartLimit,formChartMetric),available=all.filter(item=>item.value!==null).map(item=>({...item,label:[item.date?fmtDate(item.date):item.record.season,item.track,item.competition,item.round,`${item.record.points||'—'} pkt`,item.record.heats?`biegi (${CORE.parseHeats(item.record.heats).rides}): ${item.record.heats}`:'',item.heatAverage===null?'':`śr. biegowa bez bonusów ${fmtNum(item.heatAverage,3)}`].filter(Boolean).join(' • ')}));
  $('formChartToggle').querySelectorAll('[data-form-metric]').forEach(button=>button.classList.toggle('active',button.dataset.formMetric===formChartMetric));
  $('formChartRange').querySelectorAll('[data-form-limit]').forEach(button=>button.classList.toggle('active',button.dataset.formLimit===formChartLimit));
  if(!available.length){box.innerHTML='<div class="chartEmpty">Brak wiarygodnych danych do wykresu formy.</div>';status.textContent='';return;}
  const width=720,height=250,left=38,right=18,top=20,bottom=35,plotW=width-left-right,plotH=height-top-bottom,max=Math.max(1,...available.map(item=>item.value)),min=Math.min(0,...available.map(item=>item.value)),range=Math.max(1,max-min),x=index=>left+(available.length===1?plotW/2:index*plotW/(available.length-1)),y=value=>top+(max-value)*plotH/range,series=available.map((item,index)=>({...item,index,x:x(index),y:y(item.value)}));
  let svg=`<svg class="formChart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Forma zawodnika: ${esc(formChartLimit==='all'?'wszystkie wyniki':`ostatnie ${formChartLimit} wyników`)}">`;
  for(let i=0;i<=4;i++){const value=max-range*i/4,gy=top+i*plotH/4;svg+=`<line class="chartGrid" x1="${left}" y1="${gy}" x2="${width-right}" y2="${gy}"></line><text class="chartAxis" x="${left-6}" y="${gy+4}" text-anchor="end">${fmtNum(value,1)}</text>`;}
  if(series.length>1)svg+=`<path class="formResultLine" d="${series.map((item,index)=>`${index?'L':'M'} ${item.x} ${item.y}`).join(' ')}"></path>`;
  series.forEach(item=>{svg+=`<g class="chartPoint${item.eventKey?' clickable':''}" tabindex="0" role="button" aria-label="${esc(item.label)}" data-form-index="${item.index}" data-form-label="${esc(item.label)}" ${item.eventKey?`data-form-event="${esc(item.eventKey)}"`:''}><circle cx="${item.x}" cy="${item.y}" r="6"></circle><title>${esc(item.label)}</title></g>`;});
  svg+=`<text class="chartAxis" x="${left}" y="243">1</text><text class="chartAxis" text-anchor="end" x="${width-right}" y="243">Starty: ${series.length}</text>`;
  box.innerHTML=svg+'</svg>';const svgNode=box.querySelector('svg'),show=event=>{status.textContent=event.currentTarget.dataset.formLabel},itemForEvent=event=>{const point=event.target.closest?.('[data-form-event]');if(!point)return null;if(event.type==='click'&&!event.detail)return series[Number(point.dataset.formIndex)]||null;const matrix=svgNode.getScreenCTM();if(!matrix)return null;try{const position=svgNode.createSVGPoint();position.x=event.clientX;position.y=event.clientY;const local=position.matrixTransform(matrix.inverse());return CORE.formChartPointAtPosition(series,local.x,local.y)}catch{return null}};let pressedItem=null;
  box.querySelectorAll('[data-form-label]').forEach(point=>{point.addEventListener('pointerenter',show);point.addEventListener('focus',show)});
  svgNode.addEventListener('pointerdown',event=>{pressedItem=itemForEvent(event);if(pressedItem)status.textContent=pressedItem.label});
  svgNode.addEventListener('pointercancel',()=>{pressedItem=null});
  svgNode.addEventListener('click',event=>{const item=event.detail?(pressedItem||itemForEvent(event)):itemForEvent(event);pressedItem=null;if(!item?.eventKey)return;const ref=eventKeyMap.get(item.eventKey);if(ref){status.textContent=item.label+' ';const link=document.createElement('button');link.className='miniBtn';link.textContent='Otwórz zawody';link.onclick=()=>openEventDetail(ref[0],ref[1],'profile');status.append(link)}});
  status.textContent=[all.at(-1)?.date?fmtDate(all.at(-1).date):all.at(-1)?.record?.season,all.at(-1)?.track,all.at(-1)?.record?.points?`${all.at(-1).record.points} pkt`:''].filter(Boolean).join(' • ');
};

const _applyFiltersStageA=applyFilters;
applyFilters=function(){_applyFiltersStageA();renderTrackHistorySummary()};

const _currentRouteStageA=currentRoute;
currentRoute=function(){const route=_currentRouteStageA();return route.view==='player'?{...route,scope:'explicit',invalidScope:profileInvalid,leagueFamily:activeLeagueFamily,
    ...controlValues(scopeFields),within:$('within').value,profileSort:sortMode,
    formMetric:formChartMetric,formLimit:formChartLimit}:route};
const _applyRouteStageA=applyRoute;
applyRoute=async function(route,context=null){
  await _applyRouteStageA(route,context);
  if(route.view!=='player'||currentPid===null)return;
  rememberProfile(currentRoute());
  if(context){
    if(context.shown>60){shown=Math.min(filtered.length,context.shown);renderResults()}
    if(context.openRows){
      const expanded=new Set(context.openRows);
      document.querySelectorAll('#results .resultLine').forEach((line,i)=>{line.open=expanded.has(i)});
    }
    await restoreScroll(context.scrollY);
    restoreEventFocus(context);
  }
};

const _hidePlayerStageA=hidePlayerV44;
hidePlayerV44=function(){_hidePlayerStageA();$('trackHistorySummary').classList.add('hidden')};

$('formChartRange').querySelectorAll('[data-form-limit]').forEach(button=>button.onclick=()=>{formChartLimit=button.dataset.formLimit;renderFormChart(metricRecords(filtered));persistHistoryContext()});
$('formChartToggle').querySelectorAll('[data-form-metric]').forEach(button=>button.onclick=()=>{formChartMetric=button.dataset.formMetric;renderFormChart(metricRecords(filtered));persistHistoryContext()});
$('league').addEventListener('change',()=>{if(!activeLeagueFamily)return;activeLeagueFamily='';applyFilters();persistHistoryContext()});$('comp').addEventListener('change',()=>{if(!activeLeagueFamily||!$('comp').value)return;activeLeagueFamily='';applyFilters();persistHistoryContext()});
$('clearFilters').onclick=clearProfileFiltersV45;$('statsClear').onclick=clearProfileFiltersV45;

// ===== v5.0: lokalny panel jakości danych (audyt tylko na żądanie) =====
const DATA_QUALITY_CATEGORY_LABELS={
  scoring_format:'Format punktacji · informacja',repeated_result:'Powtórzony zawodnik w wydarzeniu',repeated_key:'Powielony klucz profilu',event_variant:'Zbliżone zawody',season_drop:'Spadek liczby wydarzeń',season_gap:'Przerwa sezonowa',round_gap:'Luka w rundach',
  split_candidate:'Kandydat do scalenia',small_event:'Podejrzanie małe wydarzenie',participant_outlier:'Nietypowa liczba uczestników',
  duplicate_event:'Możliwy duplikat wydarzenia',missing_date:'Brak daty',date_conflict:'Konflikt dat',start_number:'Numer startowy',
  track_alias_high:'Alias toru — HIGH',track_alias_review:'Alias toru — REVIEW',team_alias_high:'Alias drużyny — HIGH',
  team_alias_review:'Alias drużyny — REVIEW',player_duplicate:'Możliwy duplikat zawodnika',score_mismatch:'Niezgodność wyniku',
  points_heats:'Punkty / biegi',alias_safety:'Bezpieczeństwo aliasu'
};
let dataQualityReport=null,dataQualityHash='',dataQualityScope=null,dataQualityFiltered=[],dataQualityShown=80,dataQualityRunning=false;

function currentDataQualityHash(){return String(DB_RECORD?.wzdb_sha256||DB?.wzdb_sha256||DB_RECORD?.source_sha256||DB?.built||'local')}
function dataQualityNumber(value){return Number(value||0).toLocaleString('pl-PL')}
function dataQualityCategory(category){return DATA_QUALITY_CATEGORY_LABELS[category]||String(category||'Inne')}
function setDataQualityStatus(message,state='working'){$('dataQualityStatus').textContent=message;$('dataQualityStatus').dataset.state=state}
function hideDataQuality(){$('dataQualitySection').classList.add('hidden')}
function hideEverythingForDataQuality(){
  hideMainViews();
  for(const id of ['compareSection','eventsSection','eventDetail','searchPanel','playerNav','playerAnalytics','statsSection','thresholdSection','trackHistorySummary'])$(id)?.classList.add('hidden');
  $('dataModal').classList.add('hidden');
}

function dataQualityFilters(){return {season:$('dqSeason').value,confidence:$('dqConfidence').value,category:$('dqCategory').value,league:$('dqLeague').value,track:$('dqTrack').value,sort:$('dqSort').value}}
function dataQualitySeasons(){return Object.keys(DB?.years||{}).filter(y=>DB.years[y].length).sort((a,b)=>Number(b)-Number(a))}
function latestDataQualitySeason(){return dataQualitySeasons()[0]||''}
function fillDataQualityOptions(selectedSeason=dataQualityScope){
  const issues=dataQualityReport?.issues||[],keep={season:String(selectedSeason??''),category:$('dqCategory').value,league:$('dqLeague').value,track:$('dqTrack').value};
  const values=(field)=>[...new Set(issues.map(item=>item[field]).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'pl',{numeric:true}));
  const setOptions=(id,allLabel,list,label=value=>value)=>{const node=$(id);node.innerHTML=`<option value="">${esc(allLabel)}</option>`+list.map(value=>`<option value="${esc(value)}">${esc(label(value))}</option>`).join('')};
  setOptions('dqSeason','Wszystkie sezony',dataQualitySeasons());setOptions('dqCategory','Wszystkie typy',values('category'),dataQualityCategory);setOptions('dqLeague','Wszystkie ligi',values('league'));
  setOptions('dqTrack','Wszystkie canonical tracks',values('canonicalTrack'));
  for(const [field,value] of Object.entries(keep)){const node=$(`dq${field[0].toUpperCase()}${field.slice(1)}`);if(node&&[...node.options].some(option=>option.value===value))node.value=(value??'')}
}

function dataQualitySummaryTiles(summary){
  const tiles=[
    ['HIGH',summary.HIGH,'high'],['REVIEW',summary.REVIEW,'review'],['Zawody',summary.suspiciousEvents],['Mała obsada',summary.smallEvents],
    ['Duplikaty',summary.duplicateEvents],['Brak dat',summary.missingDates],['Konflikty dat',summary.dateConflicts],['Tory REVIEW',summary.trackReview],
    ['Drużyny REVIEW',summary.teamReview],['Zawodnicy REVIEW',summary.playerDuplicateCandidates]
  ];
  $('dataQualitySummary').innerHTML=tiles.map(([label,value,state])=>`<div class="dqTile" data-state="${state||'neutral'}"><span>${esc(label)}</span><strong>${dataQualityNumber(value)}</strong></div>`).join('');
}

function dataQualityIssueDetails(item){
  const playerInfo=player=>player?[player.name,player.key,player.birthDate,player.nationality,`${player.count||0} wyników`,(player.seasons||[]).join(', ')].filter(Boolean).join(' • '):'';
  const fields=[['Data',item.date],['Liga / kraj',item.league],['Tor',item.track],['Canonical track',item.canonicalTrack],['Rozgrywki',item.competition],['Runda',item.round],['Capacity',item.capacity],['Typ eventu',item.eventType],['Fragmenty',item.fragmentCount],['Zawodnik',item.player],['Wartość',item.value],['Typ problemu',item.problemType],['Logical events',item.logicalEvents],['Physical fragments',item.physicalFragments],['Uczestnicy',item.participantsTotal||item.participants||item.count],['Liczebności',item.participantCounts],['Nakład uczestników',item.maximumParticipantOverlap],['EventKey A',item.eventKeyA],['EventKey B',item.eventKeyB],['Uczestnicy A / B',item.category==='duplicate_event'?`${item.countA} / ${item.countB}`:''],['Podobieństwo uczestników',item.participantSimilarity!==undefined?`${(item.participantSimilarity*100).toFixed(1)}%`:''],['Wiersze',item.rowStart===null?'':`${item.rowStart}${item.rowEnd!==null&&item.rowEnd!==item.rowStart?`–${item.rowEnd}`:''}`],['Wariant A',item.variantA?`${item.variantA}${item.countA!==undefined?` • ${item.countA} wystąpień`:''}`:''],['Wariant B',item.variantB?`${item.variantB}${item.countB!==undefined?` • ${item.countB} wystąpień`:''}`:''],['Proponowany canonical',item.proposedCanonical],['Player A',playerInfo(item.playerA)],['Player B',playerInfo(item.playerB)],['Wynik zapisany',item.storedScore],['Wynik obliczony',item.calculatedScore],['Kandydaci daty',item.dateCandidates],['Sezony',item.seasons]];
  return fields.filter(([,value])=>value!==undefined&&value!==null&&value!==''&&(!Array.isArray(value)||value.length)).map(([label,value])=>`<div><span>${esc(label)}</span><b>${esc(Array.isArray(value)?value.join(' • '):value)}</b></div>`).join('');
}

function dataQualityIssueCard(item){
  const keys=[...new Set([item.eventKey,...(item.eventKeys||[])].filter(Boolean))],actions=[];
  for(const key of keys)actions.push(`<button class="miniBtn" data-dq-event="${esc(key)}">Otwórz zawody</button>`);
  for(const key of [...new Set([item.playerKey,item.playerKeyA,item.playerKeyB].filter(Boolean))])actions.push(`<button class="miniBtn" data-dq-player="${esc(key)}">Profil zawodnika</button>`);
  if(item.track)actions.push(`<button class="miniBtn" data-dq-track="${esc(item.track)}">Zawody na torze</button>`);
  const title=[item.competition,item.track,item.player,item.value].find(Boolean)||dataQualityCategory(item.category),meta=[item.season,item.date,item.league,item.round].filter(Boolean).join(' • ');
  return `<details class="dqIssue" data-confidence="${esc(item.confidence)}"><summary><span class="dqConfidence">${esc(item.confidence)}</span><div><small>${esc(dataQualityCategory(item.category))}</small><h3>${esc(title)}</h3><p>${esc(meta||'Zakres ogólny bazy')}</p></div></summary><div class="dqIssueBody">${reviewPanel(item)}<p>${esc(item.reason||'Wymaga ręcznej weryfikacji.')}</p><div class="dqIssueDetails">${dataQualityIssueDetails(item)}</div>${actions.length?`<div class="dqIssueActions">${actions.join('')}</div>`:''}</div></details>`;
}

function bindDataQualityIssueActions(){
  bindReviews();
  $('dataQualityList').querySelectorAll('[data-dq-event]').forEach(button=>button.onclick=event=>{event.preventDefault();const ref=eventKeyMap.get(button.dataset.dqEvent);if(ref)navigateFromDataQuality(()=>openEventDetail(ref[0],ref[1],'data-quality'));else toast('Nie znaleziono wydarzenia w aktualnej bazie')});
  $('dataQualityList').querySelectorAll('[data-dq-player]').forEach(button=>button.onclick=event=>{event.preventDefault();const pid=findPidByKey(button.dataset.dqPlayer);if(pid>=0)navigateFromDataQuality(()=>selectPlayer(pid));else toast('Nie znaleziono zawodnika w aktualnej bazie')});
  $('dataQualityList').querySelectorAll('[data-dq-track]').forEach(button=>button.onclick=event=>{event.preventDefault();navigateFromDataQuality(()=>openEventsWithFilters({track:button.dataset.dqTrack}))});
}

function navigateFromDataQuality(action){
  persistHistoryContext();const previousRouteApplying=routeApplying;routeApplying=true;
  try{action()}finally{routeApplying=previousRouteApplying}
  if(!previousRouteApplying)pushCurrentRoute();
}

function renderDataQuality(){
  if(!dataQualityReport)return;
  dataQualityFiltered=reviewFilter(WZDataQuality.filterIssues(dataQualityReport.issues,dataQualityFilters()));
  const diagnostics=dataQualityReport.diagnostics||{},season=$('dqSeason').value,seasonStats=season?diagnostics.seasonStats?.[season]:null,summary=WZDataQuality.summaryFor(dataQualityFiltered,diagnostics);
  $('dataQualityState').innerHTML=seasonStats?`<b>Sezon ${esc(season)}</b><span>${dataQualityNumber(seasonStats.records)} rekordów • ${dataQualityNumber(seasonStats.events)} wydarzeń • ${dataQualityNumber(seasonStats.datedEvents)} z datą</span>`:`<b>Wszystkie sezony</b><span>${dataQualityNumber(diagnostics.recordCount)} rekordów • ${dataQualityNumber(diagnostics.eventCount)} wydarzeń • audyt tylko do odczytu</span>`;
  dataQualitySummaryTiles(summary);$('dataQualityCount').textContent=`${dataQualityNumber(dataQualityFiltered.length)} sygnałów`;
  const visible=dataQualityFiltered.slice(0,dataQualityShown);$('dataQualityShown').textContent=visible.length?`Pokazano ${dataQualityNumber(visible.length)} z ${dataQualityNumber(dataQualityFiltered.length)}`:'';
  $('dataQualityList').innerHTML=visible.length?visible.map(dataQualityIssueCard).join(''):'<div class="panel empty">Brak sygnałów dla wybranych filtrów.</div>';
  $('dataQualityMore').classList.toggle('hidden',visible.length>=dataQualityFiltered.length);$('dataQualityExport').disabled=!dataQualityFiltered.length;bindDataQualityIssueActions();
}

async function runDataQualityAudit(force=false,season=$('dqSeason').value){
  if(!DB||dataQualityRunning)return;
  const hash=currentDataQualityHash(),scope=String(season||''),seasons=scope?[scope]:null;dataQualityRunning=true;$('dataQualityRerun').disabled=true;
  try{
    if(!force){
      const cached=await idbGet(WZDataQuality.auditCacheKey(hash,scope)).catch(()=>null);
      if(WZDataQuality.isAuditCacheCurrent(cached,hash,scope)&&cached.report.version===2){dataQualityReport=cached.report;dataQualityHash=hash;dataQualityScope=scope;fillDataQualityOptions(scope);renderDataQuality();setDataQualityStatus(`Audyt z pamięci podręcznej • ${new Date(dataQualityReport.generatedAt).toLocaleString('pl-PL')}`,'ready');return}
    }
    setDataQualityStatus(scope?`Przygotowuję audyt sezonu ${scope}…`:'Przygotowuję audyt wszystkich sezonów…');
    let report;
    if(typeof Worker!=='undefined')report=await new Promise((resolve,reject)=>{const worker=new Worker('data-quality-worker.js');worker.onmessage=event=>{const message=event.data||{};if(message.type==='progress')setDataQualityStatus(message.message);else if(message.type==='done'){worker.terminate();resolve(message.report)}else if(message.type==='error'){worker.terminate();reject(new Error(message.message))}};worker.onerror=error=>{worker.terminate();reject(new Error(error.message||'Błąd workera audytu'))};worker.postMessage({database:DB,hash,seasons})});
    else{await new Promise(resolve=>setTimeout(resolve));const started=performance.now(),buildStarted=performance.now(),input=WZDataQuality.buildAuditInput(DB,{hash,seasons}),buildMs=performance.now()-buildStarted;setDataQualityStatus('Analizuję jakość danych…');await new Promise(resolve=>setTimeout(resolve));report=WZDataQuality.auditDataQuality(input,{hash});report.buildMs=buildMs;report.totalMs=performance.now()-started}
    if(hash!==currentDataQualityHash())return;
    dataQualityReport=report;dataQualityHash=hash;dataQualityScope=scope;fillDataQualityOptions(scope);renderDataQuality();
    await idbPut(WZDataQuality.auditCacheKey(hash,scope),{hash,season:scope,report}).catch(()=>{});
    setDataQualityStatus(`Audyt gotowy • ${dataQualityNumber(report.issues.length)} sygnałów • ${Math.round(report.totalMs||report.durationMs)} ms`,'ready');
  }catch(error){setDataQualityStatus(`Audyt nie powiódł się: ${error.message||String(error)}`,'error')}
  finally{dataQualityRunning=false;$('dataQualityRerun').disabled=false}
}

async function openDataQuality({force=false,historyUpdate=true,season}={}){
  if(historyUpdate&&!routeApplying)persistHistoryContext();
  const hash=currentDataQualityHash();if(dataQualityHash!==hash){dataQualityReport=null;dataQualityHash='';dataQualityScope=null}
  const scope=String(season===undefined?(dataQualityScope===null?latestDataQualitySeason():dataQualityScope):(season||''));
  hideEverythingForDataQuality();$('dataQualitySection').classList.remove('hidden');fillDataQualityOptions(scope);scrollTo({top:0,behavior:'instant'});
  if(historyUpdate&&!routeApplying)pushCurrentRoute();
  if(dataQualityReport&&dataQualityScope===scope&&!force){renderDataQuality()}else await runDataQualityAudit(force,scope);
}

function exportDataQualityCSV(){
  if(!dataQualityFiltered.length)return;const csv=WZDataQuality.issuesToCSV(dataQualityFiltered),blob=new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`wz-data-quality-${$('dqSeason').value||'all'}.csv`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),0)
}

const _hideMainViewsDataQuality=hideMainViews;hideMainViews=function(){hideDataQuality();return _hideMainViewsDataQuality()};
const _goHomeDataQuality=goHome;goHome=function(){if(!routeApplying)persistHistoryContext();hideDataQuality();return _goHomeDataQuality()};
const _selectPlayerDataQuality=selectPlayer;selectPlayer=function(pid,state,temporary=false){if(!routeApplying)persistHistoryContext();temporaryProfile=temporary;hideDataQuality();return _selectPlayerDataQuality(pid,state)};
const _openEventsDataQuality=openEvents;openEvents=function(){if(!routeApplying)persistHistoryContext();hideDataQuality();return _openEventsDataQuality()};
const _openCompareDataQuality=openCompare;openCompare=function(first=null, second=null, scope=null, restored=null){
  const origin=scope===null && first!==null ? currentRoute() : null;
  if(!routeApplying)persistHistoryContext();
  hideDataQuality();
  return _openCompareDataQuality(first,second,scope ?? (origin?.view==='player'?origin:{}),restored);
};

const _currentRouteDataQuality=currentRoute;currentRoute=function(){return !$('dataQualitySection').classList.contains('hidden')?{view:'data-quality'}:_currentRouteDataQuality()};
const _captureViewContextDataQuality=captureViewContext;captureViewContext=function(){const context=_captureViewContextDataQuality();if(context.route.view==='data-quality')Object.assign(context,{controls:controlValues(['dqSeason','dqConfidence','dqCategory','dqLeague','dqTrack','dqSort']),dataQualityShown,missingLocationsOpen:$('missingLocations').open});return context};
const _applyRouteDataQuality=applyRoute;applyRoute=async function(route,context=null){const next=CORE.normalizeRoute(route);if(next.view!=='data-quality')return await _applyRouteDataQuality(route,context);routeApplying=true;try{const season=context?.controls&&Object.hasOwn(context.controls,'dqSeason')?context.controls.dqSeason:undefined;await openDataQuality({historyUpdate:false,season});if(context?.controls){setControlValues(context.controls);dataQualityShown=Math.max(80,Number(context.dataQualityShown)||80);renderDataQuality();$('missingLocations').open=Boolean(context.missingLocationsOpen)}}finally{routeApplying=false}if(context)await restoreScroll(context.scrollY)};

const _activateDBDataQuality=activateDB;activateDB=async function(db){resetExplore();clearCoverage();clearMissingLocations();dataQualityReport=null;dataQualityHash='';dataQualityScope=null;hideDataQuality();return await _activateDBDataQuality(db)};

$('dataQualityBtn').onclick=()=>void openDataQuality();
$('dataQualityBack').onclick=()=>{if(history.length>1)history.back();else void applyRoute({view:'home'})};
$('dataQualityRerun').onclick=()=>void runDataQualityAudit(true,$('dqSeason').value);$('dataQualityExport').onclick=exportDataQualityCSV;
$('dqSeason').onchange=()=>{dataQualityShown=80;persistHistoryContext();void runDataQualityAudit(false,$('dqSeason').value)};
for(const id of ['dqConfidence','dqCategory','dqLeague','dqTrack','dqSort'])$(id).onchange=()=>{dataQualityShown=80;renderDataQuality();persistHistoryContext()};
$('dqAllSeasons').onclick=()=>{$('dqSeason').value='';dataQualityShown=80;persistHistoryContext();void runDataQualityAudit(false,'')};
$('dqClear').onclick=()=>{setControlValues({dqConfidence:'all',dqCategory:'',dqLeague:'',dqTrack:'',dqSort:'confidence'});dataQualityShown=80;renderDataQuality();persistHistoryContext()};
$('dataQualityMore').onclick=()=>{dataQualityShown+=80;renderDataQuality();persistHistoryContext()};
window.getDataQualityDiagnostics=()=>({hash:dataQualityHash,scope:dataQualityScope,cacheKey:WZDataQuality.auditCacheKey(dataQualityHash,dataQualityScope||''),running:dataQualityRunning,report:dataQualityReport,filtered:dataQualityFiltered.length,shown:Math.min(dataQualityShown,dataQualityFiltered.length)});

// ===== light dashboard: presentation-only synchronization =====
function syncProfilePresentation(){
  const copy=(source,target)=>{if($(source)&&$(target))$(target).textContent=$(source).textContent};
  copy('statCount','profileStatStarts');copy('statAvg','profileStatAvg');copy('statHeatAvg','profileStatHeatAvg');copy('statBest','profileStatBest');
  const chips=[];
  const add=(label,value,id)=>{
    if(!value)return;
    const missing=$(id)?.selectedOptions?.[0]?.textContent.includes('brak dopasowania') ||
      id==='family' && !CORE.leagueQuickFilters(profileRows).some(f=>f.id===activeLeagueFamily);
    chips.push({id,text:`${label}: ${value}${missing?' · brak dopasowania':''}`});
  };
  scopeChips(add);
  add('Sezon',$('season')?.value,'season');add('Liga',$('league')?.value,'league');add('Rozgrywki',$('comp')?.value,'comp');add('Tor',$('track')?.value,'track');
  if(activeLeagueFamily)add('Liga',CORE.leagueQuickFilters(metricRecords(currentAll)).find(item=>item.id===activeLeagueFamily)?.label||activeLeagueFamily,'family');
  if(advancedTrackSelection.size)add(advancedTrackMode==='exclude'?'Bez torów':'Tory',advancedTrackSelection.size.toLocaleString('pl-PL')+(missingTracks.size?' · brak dopasowania dla '+missingTracks.size:''),'tracks');
  if($('thresholdPlace')?.value)add('Miejsce',$('thresholdPlace').value==='HOME'?'Dom':'Wyjazd','thresholdPlace');
  if(+$('thresholdLast')?.value)add('Zakres',`ostatnie ${$('thresholdLast').value}`,'thresholdLast');
  if($('within')?.value.trim())add('Szukaj',`„${$('within').value.trim()}”`,'within');
  $('activeFilterCount').textContent=String(chips.length);$('activeFilterCount').classList.toggle('isEmpty',!chips.length);
  $('activeFilterChips').innerHTML=chips.map(({id,text})=>`<button data-remove="${id}" aria-label="Usuń filtr ${esc(text)}">${esc(text)} ×</button>`).join('');
}

const _applyFiltersLightDashboard=applyFilters;
applyFilters=function(){const result=_applyFiltersLightDashboard();syncProfilePresentation();return result};

$('profileFilterToggle').onclick=()=>{const panel=$('filtersPanel'),expanded=panel.classList.toggle('mobileExpanded');panel.classList.toggle('mobileCollapsed',!expanded);$('profileFilterToggle').setAttribute('aria-expanded',String(expanded))};
$('homeFavorites').onclick=()=>$('favoritesHeading').scrollIntoView({behavior:'auto',block:'start'});
$('homeQuality').onclick=()=>$('dataQualityBtn').click();
$('mobileHome').onclick=()=>$('brand').click();$('mobileEvents').onclick=()=>$('eventsBtn').click();$('mobileCompare').onclick=()=>$('compareBtn').click();$('mobileMore').onclick=()=>$('dataBtn').click();
$('brand').addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();$('brand').click()}});
for(const id of ['season','league','comp','track','within','thresholdPlace','thresholdLast'])$(id)?.addEventListener(id==='within'?'input':'change',()=>queueMicrotask(syncProfilePresentation));

setupComparison();
const syncCompareFilters=setupFacets('compare',[...Object.values(compareFields),'cmpTracks'],'cmpClear');
const syncEventFilters=setupFacets('event',['eventSeason','eventType','eventLeague','eventTrack','eventComp'],'eventClear');
setupControls();
setupProfile();
setupReviews();
watchNavigation();
startup();
