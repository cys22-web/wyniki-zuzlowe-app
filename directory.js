const catalogues = new WeakMap();
function catalogue(team) {
  if (!catalogues.has(DB)) {
    const tracks = new Map(),
      clubs = new Map();
    function add(map, name, ev) {
      if (!name) return;
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(ev);
    }
    for (const ev of eventIndex) {
      add(tracks, Stats.trackKey(ev), ev);
      if (ev.type !== "individual")
        for (const name of ev.teamKeys) add(clubs, name, ev);
    }
    catalogues.set(DB, { tracks, clubs });
  }
  return catalogues.get(DB)[team ? "clubs" : "tracks"];
}
function openDirectory(team, query = "") {
  if (!DB) return;
  const root = $("exploreBody"),
    map = catalogue(team);
  $("suggest").classList.add("hidden");
  $("returnExplore").hidden = true;
  hubReturn = null;
  $("exploreTitle").textContent = team ? "Drużyny" : "Tory";
  root.innerHTML = `<section id="catalog"><form class="scopeGrid"><label>${team ? "Nazwa" : "Nazwa lub miasto"}<input type="search" name="query" value="${esc(query)}"></label>${ranges(eventIndex)}${selectField("league", "Liga", CORE.filterLabels(unique(eventIndex.map((r) => r.league))))}</form>
 <p class="sub">Kraj rozgrywek pochodzi z pola ligi. Nazwy źródłowe pozostają oddzielne.</p><div id="catalogList"></div><button id="catalogMore" class="miniBtn">Pokaż więcej</button></section><section id="entity" hidden></section>`;
  if (!hub.open) hub.showModal();
  hub.scrollTop = 0;
  const form = root.querySelector("form"),
    list = $("catalogList");
  let limit = 60,
    results = [],
    last = 0;
  function render() {
    list.innerHTML = statsTable(
      [
        team ? "Drużyna" : "Tor",
        "Kraj rozgrywek",
        "Wydarzenia",
        "Ostatnie zawody",
      ],
      results.slice(0, limit).map(([name, events], i) => {
        const latest = events[0];
        return [
          `<button class="textAction" data-entity="${i}">${esc(name)}</button>`,
          esc(
            unique(events.map((r) => Stats.country(r.league))).join(", ") ||
              "—",
          ),
          events.length,
          esc(
            (fmtDate(latest.eventDate) || latest.season) + " · " + latest.title,
          ),
        ];
      }),
    );
    $("catalogMore").hidden = limit >= results.length;
  }
  function filter() {
    const f = Object.fromEntries(new FormData(form));
    limit = 60;
    results = [];
    for (const [name, events] of map) {
      if (!norm(name).includes(norm(f.query))) continue;
      const rows = events.filter(
        (r) =>
          matchScope(r, f) &&
          (!f.league ||
            CORE.filterLabel(f.league) === CORE.filterLabel(r.league)),
      );
      if (rows.length)
        results.push([name, CORE.sortPlayerResults(rows, "new")]);
    }
    results.sort(
      (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "pl"),
    );
    render();
  }
  form.onsubmit = (e) => e.preventDefault();
  form.oninput = filter;
  $("catalogMore").onclick = () => {
    limit += 60;
    render();
  };
  function detail(name) {
    const events = map.get(name);
    last = hub.scrollTop;
    $("catalog").hidden = true;
    const box = $("entity");
    box.hidden = false;
    const tabs = team
      ? ["Mecze", "Zawodnicy", "Sezony", "Statystyki"]
      : ["Zawody", "Zawodnicy", "Rankingi", "Statystyki"];
    const opponent = (ev) =>
      ev.type === "team" ? (ev.home === name ? ev.away : ev.home) : "";
    box.innerHTML = `<button class="miniBtn" id="catalogBack">← Lista</button><h2>${esc(name)}</h2>
 <p class="sub">Pełna historia · ${esc(unique(events.map((r) => Stats.country(r.league))).join(", ") || "kraj nieustalony")} · ${esc(unique(events.map((r) => r.season)).join(", "))}</p>
 <form class="scopeGrid">
 ${selectField("season", "Sezon", unique(events.map((e) => e.season)).reverse())}
 ${selectField("league", "Liga", CORE.filterLabels(unique(events.map((e) => e.league))))}
 ${team ? selectField("opponent", "Przeciwnik", unique(events.map(opponent))) + selectField("track", "Tor", unique(events.map(Stats.trackKey))) : ""}</form>
 <div id="entitySummary"></div>
 <div class="hubTabs">${tabs.map((t, i) => `<button class="miniBtn" data-pane="${i}">${t}</button>`).join("")}</div>
 <div id="entityContent"></div>`;
    const filters = box.querySelector("form"),
      content = $("entityContent");
    let tab = 0,
      page = 60,
      scope = [],
      roster,
      totals;
    $("catalogBack").onclick = () => {
      box.hidden = true;
      $("catalog").hidden = false;
      hub.scrollTop = last;
    };
    box.querySelectorAll("[data-pane]").forEach(
      (b) =>
        (b.onclick = () => {
          tab = +b.dataset.pane;
          page = 60;
          show();
        }),
    );
    function update() {
      const f = Object.fromEntries(new FormData(filters));
      scope = CORE.sortPlayerResults(
        events.filter(
          (ev) =>
            (!f.season || f.season === ev.season) &&
            (!f.league ||
              CORE.filterLabel(ev.league) === CORE.filterLabel(f.league)) &&
            (!f.opponent || opponent(ev) === f.opponent) &&
            (!f.track || Stats.trackKey(ev) === f.track),
        ),
        "new",
      );
      roster = new Map();
      totals = [];
      for (const ev of scope) {
        const d = eventData(ev.season, ev.eventIndex);
        const records = DB.years[ev.season].slice(d.start, d.start + d.count);
        if (team) {
          const score = Stats.matchResult(ev, name, val(d.r[7]));
          if (score) totals.push({ ...score, season: ev.season });
          if (
            !score ||
            records.some((r) => !CORE.parsePointsBreakdown(val(r[1])).reliable)
          )
            continue;
        }
        for (let i = 0; i < records.length; i++) {
          const row = records[i],
            pid = row[0];
          if (
            team &&
            rowHomeAwayMap[ev.season][d.start + i] !==
              (name === ev.home ? "HOME" : "AWAY")
          )
            continue;
          if (!roster.has(pid)) roster.set(pid, []);
          roster
            .get(pid)
            .push({
              season: ev.season,
              points: val(row[1]),
              heats: val(row[2]),
              eventDate: ev.eventDate,
              order: d.start + i,
            });
        }
      }
      $("entitySummary").innerHTML = tiles([
        ["Wydarzenia", scope.length],
        ["Zawodnicy", roster.size],
        ["Sezony", new Set(scope.map((r) => r.season)).size],
        ...(team ? [["Mecze z wynikiem", totals.length]] : []),
      ]);
      page = 60;
      show();
    }
    function show() {
      box
        .querySelectorAll("[data-pane]")
        .forEach((b) =>
          b.setAttribute("aria-pressed", String(tab === +b.dataset.pane)),
        );
      if (tab === 0) {
        content.innerHTML =
          scope
            .slice(0, page)
            .map((ev) => {
              const d = eventData(ev.season, ev.eventIndex);
              const score = team && Stats.matchResult(ev, name, val(d.r[7]));
              return (
                (score
                  ? `<p class="sub">${score.home ? "Dom" : "Wyjazd"} · ${score.for} : ${score.against}</p>`
                  : "") + eventCardHTML(d)
              );
            })
            .join("") || "<p>Brak wydarzeń</p>";
        for (const card of content.querySelectorAll("[data-event-y]"))
          card.onclick = () =>
            leaveHub(() =>
              openEventDetail(
                card.dataset.eventY,
                Number(card.dataset.eventI),
                "events",
              ),
            );
        if (page < scope.length) {
          const more = document.createElement("button");
          more.className = "miniBtn";
          more.textContent = "Pokaż więcej";
          more.onclick = () => {
            page += 60;
            show();
          };
          content.append(more);
        }
      } else if (tab === 1 || (!team && tab === 2)) {
        const ranking = tab === 2;
        let players = [...roster].map(([pid, list]) => ({
          pid,
          ...Stats.summary(list),
        }));
        if (ranking)
          players = Stats.ranking(
            players.filter((x) => x.starts >= 5),
            "heatAvg",
          );
        else players.sort((a, b) => b.starts - a.starts);
        content.innerHTML =
          (team
            ? '<p class="sub">Tylko rozpoznane składy z pełną punktacją. Wybierz sezon, by ograniczyć zestawienie.</p>'
            : "") +
          (ranking
            ? '<button class="miniBtn" id="fullRank">Pełny ranking toru</button><p>Średnia z bonusami · minimum 5 występów</p>'
            : "") +
          statsTable(
            [
              "Zawodnik",
              "Starty",
              "Pkt",
              "Bonus",
              "Śr. z bon.",
              "Śr. bez bon.",
            ],
            players.map((s) => [
              `<button class="textAction" data-roster="${s.pid}">${ranking ? s.place + ". " : ""}${esc(DB.players[s.pid][0])}</button>`,
              s.starts,
              fmtScore(s.total),
              fmtScore(s.bonus),
              rate(s.heatAvg),
              rate(s.plainAvg),
            ]),
          );
        const {season,league}=Object.fromEntries(new FormData(filters));
        if (ranking) $("fullRank").onclick = () => openRanks(name,{from:season,to:season,league});
        content
          .querySelectorAll("[data-roster]")
          .forEach(
            (b) =>
              (b.onclick = () =>
                leaveHub(() => team ? selectPlayer(+b.dataset.roster) :
                  selectPlayer(+b.dataset.roster,cleanProfile({season,league,rawTrack:name}),true))),
          );
      } else {
        const frequency = (key) =>
          statsTable(
            ["Nazwa", "Wydarzenia"],
            [...Stats.groups(scope, key)]
              .sort((a, b) => b[1].length - a[1].length)
              .map(([k, v]) => [esc(k), v.length]),
          );
        content.innerHTML = team
          ? statsTable(
              ["Zakres", "Mecze", "Z", "R", "P", "Zdobyte", "Stracone"],
              (tab === 2
                ? [...Stats.groups(totals, (r) => r.season)]
                : [
                    ["Razem", totals],
                    ["Dom", totals.filter((r) => r.home)],
                    ["Wyjazd", totals.filter((r) => !r.home)],
                  ]
              ).map(([k, list]) => [
                esc(k),
                list.length,
                ...[-1, 0, 1].map(
                  (n) =>
                    list.filter((r) => Math.sign(r.against - r.for) === n)
                      .length,
                ),
                ...["for", "against"].map((key) =>
                  list.length ? list.reduce((v, r) => v + r[key], 0) : "—",
                ),
              ]),
            ) +
            `<p>Poza bilansem · ${scope.length - totals.length} wydarzeń, w tym wielodrużynowe.</p>`
          : "<h3>Sezony</h3>" + frequency((r) => r.season);
        content.innerHTML +=
          "<h3>Rozgrywki</h3>" + frequency((r) => r.competition);
      }
    }
    filters.onchange = update;
    update();
    hub.scrollTop = 0;
  }
  list.onclick = (e) => {
    const b = e.target.closest("[data-entity]");
    if (b) detail(results[+b.dataset.entity][0]);
  };
  filter();
  if (query && map.has(query)) detail(query);
}
document.getElementById("tracksOpen").onclick = () => openDirectory(false);
document.getElementById("teamsOpen").onclick = () => openDirectory(true);
