const summaryMetrics = [
  ["heatAvg", "Śr. biegowa z bonusami"],
  ["plainAvg", "Śr. biegowa bez bonusów"],
  ["avg", "Pkt/start"],
  ["median", "Mediana"],
  ["starts", "Starty"],
  ["heats", "Biegi"],
  ["total", "Punkty"],
  ["bonus", "Bonusy"],
  ["wins", "Trójki"],
  ["winPct", "Trójki %"],
];
const rankingMetrics = [
  ...summaryMetrics,
  ["form", "Forma · pkt/start"],
  ["sd", "Odchylenie · rosnąco"],
  ...WZActivity.metrics,
];
const hub = document.getElementById("explore");
let rankingDB = null,
  hubReturn = null;
function leaveHub(action) {
  const top = hub.scrollTop;
  const trigger = document.activeElement;
  if ($("rankForm")) persistHistoryContext();
  hub.close();
  hubReturn = () => {
    hub.showModal();
    if (hub.contains(trigger)) trigger.focus({ preventScroll: true });
    hub.scrollTop = top;
    $("returnExplore").hidden = true;
    if ($("rankForm") && history.state?.route?.view !== "rankings") history.back();
  };
  $("returnExplore").hidden = false;
  action();
}
document.getElementById("returnExplore").onclick = () => hubReturn?.();
document.getElementById("closeExplore").onclick = () => hub.close();
document.getElementById("rankOpen").onclick = () => openRanks();
function openRanks(venue = "", initialFilters = {}, restored = null) {
  if (!DB) return;
  if (!routeApplying && !$("rankForm")?.closest("dialog")?.open) persistHistoryContext();
  rankingDB = DB;
  hubReturn = null;
  $("returnExplore").hidden = true;
  $("exploreTitle").textContent = "Rankingi";
  const root = $("exploreBody");
  const venueOptions = WZActivity.venueOptions(eventIndex);
  const years = unique(eventIndex.map((ev) => ev.season)).reverse();
  const yearField = (name, title, initial) =>
    selectField(name, title, years, initial, name==="year" ? "" : "Bez granicy");
  root.innerHTML = `<section id="rankMain"><form id="rankForm"><div class="scopeGrid">
 ${selectField("metric", "Klasyfikacja", rankingMetrics, "heatAvg", "")}
 ${selectField(
   "span",
   "Okres",
   [
     ["year", "Rok"],
     ["range", "Zakres lat"],
     ["career", "Cała kariera"],
   ],
   "year",
   "",
 )}
 ${yearField("year", "Rok", years[0])}
 ${yearField("first", "Od sezonu", years.at(-1))}
 ${yearField("last", "Do sezonu", years[0])}
 ${selectField("minimum", "Min. zawodów", [1, 3, 5, 10, 20], 1, "")}
 ${selectField("track", "Tor w danych źródłowych", unique(eventIndex.map(Stats.trackKey)), venue)}
 ${selectField("period", "Forma · ostatnie", [5, 10, 20], 5, "")}${minima(5)}
 ${selectField("venueCountry", "Kraj rozegrania zawodów", venueOptions.countries)}
 <label>Szukaj toru<input id="rankTrackSearch" type="search" autocomplete="off" placeholder="Np. Masarna lub Ipswich"></label>
 ${selectField("venueTrack", "Rozpoznany tor", [])}
 </div>${fold(
   "Sezony, rozgrywki i zawodnicy",
   `<div class="scopeGrid">${ranges(eventIndex)}
 ${selectField("league", "Liga / kraj", CORE.filterLabels(unique(eventIndex.map((r) => r.league))))}
 ${selectField("nation", "Narodowość", unique(DB.players.map((p) => val(p[1]))))}
 ${selectField("age", "Wiek w dniu zawodów", [
   ["u21", "Do 21 lat"],
   ["senior", "Od 22 lat"],
 ])}
 <label>Ostatni start od<input type="date" name="since"></label></div>`,
 )}
 <button class="primary">Przelicz ranking</button>
 <button class="miniBtn" id="rankCopy" type="button" disabled>Kopiuj link</button>
 <label id="rankLinkLabel" hidden>Link do rankingu<input id="rankLink" readonly></label></form>
 <p class="sub" id="rankHelp">Trójki oznaczają zwycięstwa przy standardowej punktacji. Wiek wymaga obu dat. Forma wymaga pełnej próby. Sprawdź datę ostatniego startu.</p>
 <p class="sub" id="activityHelp" hidden>Jeden udział na zawodnika i zawody, także bez zapisanych biegów. Liczymy rozpoznane tory i kraje rozegrania zawodów. Wybierz liczbę, aby sprawdzić szczegóły.</p>
 <p class="sub">Tylko w rankingu obowiązują minima, narodowość, ostatni start od i kolejność. Forma przenosi ostatnie N występów osobno dla każdego zawodnika.</p>
 <div id="rankStatus" role="status"></div><div id="rankTable"></div><button class="miniBtn" id="rankMore">Pokaż więcej</button></section><section id="rankDetail" hidden></section>`;
  if (!hub.open) hub.showModal();
  hub.scrollTop = 0;
  const form = $("rankForm"),
    cache = new Map(),
    activityCache = WZActivity.createCache(DB, eventIndex);
  let activityResult;
  const input = (name) => form.elements.namedItem(name);
  const trackSearch = $("rankTrackSearch");
  const trackChoice = input("venueTrack");
  function showTrackOptions() {
    const current = trackChoice.value;
    const search = CORE.canonicalTrackKey(trackSearch.value);
    const options = [new Option("Wszystkie", "")];
    for (const track of venueOptions.tracks) {
      if (!search || track.key === current || [...track.names].some(name => name.includes(search)))
        options.push(new Option(track.label, track.key));
    }
    if (search && options.length === 1) {
      const empty = new Option("Brak pasujących torów", "");
      empty.disabled = true;
      options.push(empty);
    }
    trackChoice.replaceChildren(...options);
    setProfileChoice(trackChoice, current);
  }
  showTrackOptions();
  if (initialFilters.span==="range") {
    input("first").value="";
    input("last").value="";
  }
  for (const [name, value] of Object.entries(initialFilters)) {
    const field = input(name);
    if (field?.tagName === "SELECT") setProfileChoice(field, value);
    if (field?.tagName === "INPUT" && ["rides", "since"].includes(name)) {
      field.value = value;
      if (!field.checkValidity()) field.value = field.defaultValue;
    }
  }
  trackSearch.oninput = showTrackOptions;
  trackSearch.onkeydown = (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    trackChoice.focus();
  };
  function config() {
    const active = WZActivity.active(input("metric").value),
      period = input("span").value;
    const field = (name, visible) => {
      const el = input(name);
      el.disabled = !visible;
      el.parentElement.hidden = !visible;
    };
    form.classList.toggle("activity", active);
    for (const name of ["min", "rides", "period", "from", "to"])
      field(name, !active);
    for (const name of ["span", "minimum"]) field(name, active);
    field("year", active && period === "year");
    for (const name of ["first", "last"])
      field(name, active && period === "range");
    $("rankHelp").hidden = active;
    $("activityHelp").hidden = !active;
    const f = settings();
    if (initialFilters.invalidScope) f.invalidScope = "1";
    form.rankFilters = f;
    return f;
  }
  let generation = 0,
    limit = 60,
    pick = null,
    ordered = [];
  let applied = {};
  form.snapshot = () => ({
    limit, top:hub.scrollTop, pick:DB.players[pick]?.[3],
    detail:form.detail?.(), expanded:form.querySelector("details")?.open,
    focus:DB.players[document.activeElement?.dataset?.player ?? document.activeElement?.dataset?.pick]?.[3],
    playerFocus:document.activeElement?.hasAttribute("data-player"),
  });
  const settings = () => Object.fromEntries(new FormData(form));
  $("rankCopy").onclick = async () => {
    const link = CORE.urlForRoute(location.href, { view: "rankings", filters: form.rankFilters });
    try {
      await navigator.clipboard.writeText(link);
      toast("Skopiowano link do rankingu");
    } catch {
      $("rankLink").value = link;
      $("rankLinkLabel").hidden = false;
      $("rankLink").select();
    }
  };
  function show() {
    $("rankCopy").disabled = false;
    const f = form.rankFilters,
      metric = f.metric;
    if (restored) {
      limit = Math.max(60, restored.limit || 60);
      const pid=findPidByKey(restored.pick);
      pick=ordered.some(r=>r.pid===pid)?pid:null;
    }
    const visible = ordered.slice(0, limit);
    $("rankStatus").textContent =
      `${ordered.length} zawodników · ${rankingMetrics.find(([id]) => id === metric)[1]}` +
      (pick !== null ? " · Do porównania z " + DB.players[pick][0] : "");
    if (WZActivity.active(metric)) {
      const a = activityResult;
      const notes = [];
      if (!ordered.length) notes.push("Brak wyników dla wybranych filtrów.");
      if (a.unknownTrack || a.unknownCountry)
        notes.push(
          `Rozpoznane lokalizacje · udziały ${a.total} · bez toru ${a.unknownTrack} · bez kraju ${a.unknownCountry}`,
        );
      if (a.missing.age)
        notes.push(
          `Pominięte udziały bez danych do obliczenia wieku · ${a.missing.age}`,
        );
      if (a.missing.since)
        notes.push(
          `Pominięci zawodnicy bez wymaganej daty · ${a.missing.since}`,
        );
      if (notes.length) {
        const note = document.createElement("small");
        note.textContent = notes.join(" · ");
        $("rankStatus").append(note);
      }
      $("rankTable").innerHTML = activityTable(visible, metric, pick);
      $("rankMore").hidden = ordered.length <= limit;
      return;
    }
    if (!ordered.length) $("rankStatus").textContent += " · Brak wyników dla wybranych filtrów.";
    $("rankTable").innerHTML = statsTable(
      [
        "#",
        "Zawodnik",
        esc(rankingMetrics.find(([id]) => id === metric)[1]),
        "Starty",
        "Biegi",
        "Pkt",
        "Ostatnia znana data",
        "Porównaj",
      ],
      visible.map((r) => [
        r.place,
        `<button class="textAction" data-player="${r.pid}">${esc(DB.players[r.pid][0])}</button><small>${esc(val(DB.players[r.pid][1]))}</small>`,
        `<strong>${["avg", "median", "sd", "form"].includes(metric) ? fmtNum(r.value) : metric.endsWith("Avg") ? rate(r.value) : metric === "winPct" ? percent(r.value) : fmtScore(r.value)}</strong>`,
        r.starts,
        r.heats || "—",
        fmtScore(r.total),
        esc(fmtDate(r.date) || "Brak daty") +
          (r.stale ? " · nieaktualny lub brak daty" : ""),
        `<button class="miniBtn" data-pick="${r.pid}">${pick === r.pid ? "Anuluj" : pick === null ? "Wybierz" : "Porównaj"}</button>`,
      ]),
    );
    $("rankMore").hidden = ordered.length <= limit;
  }
  async function calculate() {
    const run = ++generation,
      f = config();
    const valid = () =>
      run === generation && root.contains(form) && hub.open && DB === rankingDB;
    ordered = [];
    pick = null;
    applied = WZActivity.rankingScope(f);
    limit = 60;
    if (history.state?.route?.view === "rankings") persistHistoryContext();
    $("rankCopy").disabled = true;
    $("rankLinkLabel").hidden = true;
    $("rankStatus").textContent = "Obliczanie…";
    $("rankMore").hidden = true;
    $("rankTable").replaceChildren();
    const error = CORE.scopeError(applied);
    if (error || !form.checkValidity()) {
      $("rankStatus").textContent = error || "Sprawdź wartości filtrów.";
      return;
    }
    if (WZActivity.active(f.metric)) {
      const result = await activityCache(f, valid, sleep);
      if (!valid() || !result) return;
      activityResult = result;
      ordered = WZActivity.order(result.rows, f.metric);
      show();
      return;
    }
    const key = JSON.stringify({
      ...f,
      metric: f.metric === "form" ? "form" : "summary",
      min: "",
      rides: "",
      since: "",
      period: f.metric === "form" ? f.period : "",
    });
    if (!cache.has(key)) {
      const data = new Map(),
        output = [];
      for (let i = 0; i < eventIndex.length; i++) {
        if (i % 1500 === 0) {
          await sleep(0);
          if (!valid()) return;
        }
        const ev = eventIndex[i];
        if (!WZActivity.matchesEvent(ev, applied)) continue;
        const [start, count] = DB.events[ev.season][ev.eventIndex],
          rows = DB.years[ev.season];
        for (let j = start; j < start + count; j++) {
          const row = rows[j],
            pid = row[0],
            player = DB.players[pid];
          if (f.nation && val(player[1]) !== f.nation) continue;
          if (!WZActivity.matchesAge(player[2], ev.eventDate, f.age)) continue;
          if (!data.has(pid)) data.set(pid, []);
          data.get(pid).push({
            season: ev.season,
            eventDate: ev.eventDate,
            order: j,
            points: val(row[1]),
            heats: val(row[2]),
          });
        }
      }
      for (const [pid, list] of data) {
        if (output.length % 150 === 0) {
          await sleep(0);
          if (!valid()) return;
        }
        const s = Stats.summary(list),
          date = list.reduce((v, r) => (v > r.eventDate ? v : r.eventDate), "");
        const last =
          f.metric === "form" ? CORE.lastRecords(list, +f.period) : [];
        const formValue =
          last.length === +f.period &&
          last.every((r) => CORE.parsePointsBreakdown(r.points).pointsReliable)
            ? CORE.playerMetric(last).avg
            : null;
        const stale =
          !date ||
          Date.now() - Date.parse(date) > 365 * 86400000 ||
          list.some((r) => !r.eventDate && +r.season >= +date.slice(0, 4));
        output.push({
          pid,
          date,
          stale,
          form: formValue,
          ...Object.fromEntries(summaryMetrics.map(([k]) => [k, s[k]])),
          heats: s.heats || null,
          sd: s.numeric > 1 ? s.sd : null,
        });
      }
      if (cache.size >= 4) cache.delete(cache.keys().next().value);
      cache.set(key, output);
    }
    ordered = Stats.ranking(
      cache
        .get(key)
        .filter(
          (r) =>
            r.starts >= +f.min &&
            (r.heats || 0) >= +f.rides &&
            (!f.since || r.date >= f.since),
        ),
      f.metric,
    );
    limit = 60;
    show();
  }
  hub.onclose = () => {
    if (hub.open || !root.contains(form)) return;
    generation++;
    if ($("returnExplore").hidden && history.state?.route?.view === "rankings")
      persistHistoryContext();
  };
  form.onchange = (event = {}) => {
    if (event.target === trackSearch || event.target === $("rankLink")) return;
    if (event.target === trackChoice && trackChoice.value) input("track").value = "";
    if (event.target === input("track") && input("track").value) trackChoice.value = "";
    delete initialFilters.invalidScope;
    return calculate();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    delete initialFilters.invalidScope;
    return calculate();
  };
  $("rankMore").onclick = () => {
    limit += 60;
    show();
  };
  $("rankTable").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.measure) {
      const row = ordered.find((r) => r.pid === Number(b.dataset.pid));
      if (row) openActivityDetail(row, b);
      return;
    }
    if (b.dataset.player)
      return leaveHub(() => selectPlayer(+b.dataset.player, cleanProfile(applied), true));
    const id = +b.dataset.pick;
    if (pick === null || pick === id) {
      pick = pick === id ? null : id;
      show();
      return;
    }
    const pair = {playerA:DB.players[pick][3], playerB:DB.players[id][3], ...applied};
    leaveHub(() => openCompare(findPidByKey(pair.playerA),findPidByKey(pair.playerB),pair));
  };
  config();
  if (!routeApplying && history.state?.route?.view !== "rankings") pushCurrentRoute();
  return calculate().then(() => {
    if (!restored || !root.contains(form) || !hub.open) return;
    const details = form.querySelector("details");
    if (details) details.open = !!restored.expanded;
    hub.scrollTop = restored.top;
    if (restored.focus != null) {
      const pid = findPidByKey(restored.focus);
      form.parentElement.querySelector(`[data-${restored.playerFocus?"player":"pick"}="${pid}"]`)?.focus({preventScroll:true});
    }
    if (restored.detail) {
      const d = restored.detail, row=ordered.find(r=>DB.players[r.pid][3]===d.key);
      const button = row && $("rankTable").querySelector(`[data-pid="${row.pid}"][data-measure="${d.metric}"]`);
      if (button) openActivityDetail(row,button,d);
    }
    restored=null;
  });
}
function resetExplore() {
  hub.close();
  $("exploreBody").replaceChildren();
  hubReturn = null;
  $("returnExplore").hidden = true;
  rankingDB = null;
}

const activityLabels = {
  events: "Zawody",
  tracks: "Różne tory",
  countries: "Różne kraje",
};
function activityTable(rows, metric, pick) {
  if (!rows.length) return "";
  const header = Object.entries(activityLabels)
    .map(
      ([m, title]) =>
        `<th scope="col" ${metric === m ? 'aria-sort="descending"' : ""}>${title}</th>`,
    )
    .join("");
  return `<table class="activityTable"><thead><tr><th scope="col">Miejsce</th><th scope="col">Zawodnik</th>${header}<th scope="col">Porównaj</th></tr></thead><tbody>${rows
    .map((r) => {
      const name = esc(r.name);
      const cells = Object.entries(activityLabels)
        .map(
          ([m, title]) =>
            `<td class="${metric === m ? "leading" : ""}"><button data-pid="${r.pid}" data-measure="${m}" aria-label="${name} · ${title} · ${r[m]}"><span>${title}</span>${r[m]}</button></td>`,
        )
        .join("");
      const action =
        pick === r.pid ? "Anuluj" : pick === null ? "Wybierz" : "Porównaj";
      return `<tr><td>${r.place}</td><td><button class="textAction" data-player="${r.pid}">${name}</button><small>${esc(val(DB.players[r.pid][1]))}</small></td>${cells}<td><button class="miniBtn" data-pick="${r.pid}" aria-label="${action} · ${name}">${action}</button></td></tr>`;
    })
    .join("")}</tbody></table>`;
}
function openActivityDetail(row, trigger, saved=null) {
  const main = $("rankMain"),
    box = $("rankDetail"),
    top = saved?.top ?? hub.scrollTop;
  const metric = trigger.dataset.measure,
    byTrack = metric === "tracks";
  const missing = byTrack ? "Tor nieustalony" : "Kraj nieustalony";
  const list = metric === "events" ? null : WZActivity.groups(row, metric);
  let subgroup = null,
    limit = 60,
    outerLimit = 60,
    outerTop = 0;
  if (saved) {
    limit=saved.limit;
    outerLimit=saved.outerLimit;
    outerTop=saved.outerTop;
    subgroup=list?.find(group=>group.key===saved.subgroup) || null;
  }
  $("rankForm").detail=()=>({key:DB.players[row.pid][3],metric,subgroup:subgroup?.key,top,
    limit,outerLimit,outerTop,scroll:hub.scrollTop,focus:document.activeElement?.dataset.occurrence});
  main.hidden = true;
  box.hidden = false;
  function draw() {
    const grouped = list && subgroup === null;
    const items = grouped ? list : subgroup?.items || row.items;
    const title = subgroup ? subgroup.label || missing : activityLabels[metric];
    const count = subgroup ? items.length : row[metric];
    const totals = `Udziały · ${row.events} &nbsp; Bez toru · ${row.unknownTrack} &nbsp; Bez kraju · ${row.unknownCountry}`;
    box.innerHTML = `<button class="miniBtn" id="rankBack">← ${subgroup ? "Wróć do listy" : "Wróć do rankingu"}</button>
   <h3>${esc(row.name)}</h3><h4>${esc(title)} · ${count}</h4>
   <p class="sub">${totals}</p><div id="activityItems"></div><button class="miniBtn" id="detailMore">Pokaż więcej</button>`;
    function fill() {
      $("activityItems").innerHTML = items
        .slice(0, limit)
        .map((item, i) => {
          if (grouped)
            return `<button data-group="${i}"><span>${esc(item.label || missing)}</span><strong>${item.items.length} ›</strong></button>`;
          const { ev, venue } = item;
          return `<button data-occurrence="${i}"><span><b>${esc(fmtDate(ev.eventDate) || ev.season)} · ${esc(venue.label || "Tor nieustalony")}</b>
     <small>${esc([ev.competition || ev.league || "Brak nazwy rozgrywek", ev.round, venue.country || "Kraj nieustalony"].filter(Boolean).join(" · "))}</small></span><strong aria-hidden="true">›</strong></button>`;
        })
        .join("");
      $("detailMore").hidden = items.length <= limit;
    }
    fill();
    $("detailMore").onclick = () => {
      const n = limit;
      limit += 60;
      fill();
      $("activityItems").children[n]?.focus({ preventScroll: true });
    };
    $("rankBack").onclick = () => {
      if (subgroup) {
        const index = list.indexOf(subgroup);
        subgroup = null;
        limit = outerLimit;
        draw();
        $("activityItems").children[index].focus({ preventScroll: true });
        hub.scrollTop = outerTop;
        return;
      }
      $("rankForm").detail=null;
      box.hidden = true;
      box.replaceChildren();
      main.hidden = false;
      trigger.focus({ preventScroll: true });
      hub.scrollTop = top;
    };
    $("activityItems").onclick = (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      if (grouped) {
        outerTop = hub.scrollTop;
        outerLimit = limit;
        subgroup = list[+button.dataset.group];
        limit = 60;
        draw();
      } else {
        const { ev } = items[+button.dataset.occurrence];
        leaveHub(() => openEventDetail(ev.season, ev.eventIndex, "events"));
      }
    };
    $("rankBack").focus({ preventScroll: true });
    hub.scrollTop = 0;
  }
  draw();
  if(saved){
    $("activityItems").children[saved.focus]?.focus({preventScroll:true});
    hub.scrollTop=saved.scroll;
  }
}
