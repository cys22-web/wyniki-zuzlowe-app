const rankingMetrics = [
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
  ["form", "Forma · pkt/start"],
  ["sd", "Odchylenie · rosnąco"],
];
const hub = document.getElementById("explore");
let rankingDB = null,
  hubReturn = null;
function leaveHub(action) {
  const top = hub.scrollTop;
  hub.close();
  hubReturn = () => {
    hub.showModal();
    hub.scrollTop = top;
    $("returnExplore").hidden = true;
  };
  $("returnExplore").hidden = false;
  action();
}
document.getElementById("returnExplore").onclick = () => hubReturn?.();
document.getElementById("closeExplore").onclick = () => hub.close();
document.getElementById("rankOpen").onclick = () => openRanks();
function openRanks(venue = "") {
  if (!DB) return;
  rankingDB = DB;
  hubReturn = null;
  $("returnExplore").hidden = true;
  $("exploreTitle").textContent = "Rankingi";
  const root = $("exploreBody");
  root.innerHTML = `<form id="rankForm"><div class="scopeGrid">
 ${selectField("metric", "Klasyfikacja", rankingMetrics, "heatAvg", "")}
 ${selectField("track", "Tor", unique(eventIndex.map(Stats.trackKey)), venue)}
 ${selectField("period", "Forma · ostatnie", [5, 10, 20], 5, "")}${minima(5)}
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
 <button class="primary">Przelicz ranking</button></form>
 <p class="sub">Trójki oznaczają zwycięstwa przy standardowej punktacji. Wiek wymaga obu dat. Forma wymaga pełnej próby. Sprawdź datę ostatniego startu.</p>
 <div id="rankStatus" role="status"></div><div id="rankTable"></div><button class="miniBtn" id="rankMore">Pokaż więcej</button>`;
  if (!hub.open) hub.showModal();
  hub.scrollTop = 0;
  const form = $("rankForm"),
    cache = new Map();
  let generation = 0,
    limit = 60,
    pick = null,
    ordered = [];
  const settings = () => Object.fromEntries(new FormData(form));
  function show() {
    const f = settings(),
      metric = f.metric;
    const visible = ordered.slice(0, limit);
    $("rankStatus").textContent =
      `${ordered.length} zawodników · ${rankingMetrics.find(([id]) => id === metric)[1]}` +
      (pick !== null ? " · Do porównania z " + DB.players[pick][0] : "");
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
      f = settings();
    const key = JSON.stringify({
      ...f,
      metric: "",
      min: "",
      rides: "",
      since: "",
      period: f.metric === "form" ? f.period : "",
    });
    $("rankStatus").textContent = "Obliczanie…";
    $("rankMore").hidden = true;
    $("rankTable").replaceChildren();
    if (!cache.has(key)) {
      const data = new Map(),
        output = [];
      for (let i = 0; i < eventIndex.length; i++) {
        if (i % 1500 === 0) {
          await sleep(0);
          if (run !== generation || !root.contains(form) || DB !== rankingDB)
            return;
        }
        const ev = eventIndex[i];
        if (
          !matchScope(ev, f) ||
          (f.league &&
            CORE.filterLabel(ev.league) !== CORE.filterLabel(f.league)) ||
          (f.track && Stats.trackKey(ev) !== f.track)
        )
          continue;
        const [start, count] = DB.events[ev.season][ev.eventIndex],
          rows = DB.years[ev.season];
        for (let j = start; j < start + count; j++) {
          const row = rows[j],
            pid = row[0],
            player = DB.players[pid];
          if (f.nation && val(player[1]) !== f.nation) continue;
          if (f.age) {
            const age = Stats.age(player[2], ev.eventDate);
            if (age == null || age <= 21 !== (f.age === "u21")) continue;
          }
          if (!data.has(pid)) data.set(pid, []);
          data
            .get(pid)
            .push({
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
          if (run !== generation || !root.contains(form) || DB !== rankingDB)
            return;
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
          ...Object.fromEntries(
            rankingMetrics.slice(0, -2).map(([k]) => [k, s[k]]),
          ),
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
  form.onchange = calculate;
  form.onsubmit = (e) => {
    e.preventDefault();
    calculate();
  };
  $("rankMore").onclick = () => {
    limit += 60;
    show();
  };
  $("rankTable").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.player)
      return leaveHub(() => selectPlayer(+b.dataset.player));
    const id = +b.dataset.pick;
    if (pick === null || pick === id) {
      pick = pick === id ? null : id;
      show();
      return;
    }
    const venue = settings().track;
    leaveHub(() => {
      openCompare(pick);
      cmpPidA = pick;
      cmpPidB = id;
      $("cmpA").value = DB.players[pick][0];
      $("cmpB").value = DB.players[id][0];
      cmpFillFilters();
      clearCompareFilters();
      $("compareFiltersPanel").classList.remove("hidden");
      if (venue) {
        const option = [...$("cmpTrack").options].find(
          (o) => CORE.canonicalTrackKey(o.value) === CORE.canonicalTrackKey(venue),
        );
        if (option) {
          $("cmpTrack").value = option.value;
          renderComparison();
        } else toast("Brak toru w porównaniu. Wyświetlono całą karierę.");
      }
      pushCurrentRoute();
    });
  };
  calculate();
}
function resetExplore() {
  hub.close();
  $("exploreBody").replaceChildren();
  hubReturn = null;
  $("returnExplore").hidden = true;
  rankingDB = null;
}
