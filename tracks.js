function selectField(name, label, options, initial = "", blank = "Wszystkie") {
  return `<label>${esc(label)}<select name="${name}">${blank ? `<option value="">${esc(blank)}</option>` : ""}${options
    .map((x) => {
      const [key, title] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(key)}" ${String(key) === String(initial) ? "selected" : ""}>${esc(title)}</option>`;
    })
    .join("")}</select></label>`;
}
const types = [
  ["team", "Mecze"],
  ["multi", "Wielodrużynowe"],
  ["individual", "Indywidualne"],
];
const numericCollator = new Intl.Collator("pl", {numeric:true});
const unique = values => [...new Set(values.filter(Boolean))].sort(numericCollator.compare);
function ranges(rows) {
  const years = unique(rows.map((r) => r.season)).reverse();
  return (
    selectField("from", "Od sezonu", years) +
    selectField("to", "Do sezonu", years) +
    selectField(
      "country",
      "Kraj rozgrywek",
      unique(rows.map((r) => Stats.country(r.league))),
    ) +
    selectField(
      "competition",
      "Rozgrywki",
      CORE.filterLabels(unique(rows.map((r) => r.competition))),
    ) +
    selectField("type", "Rodzaj", types)
  );
}
function minima(starts = 1) {
  return (
    selectField("min", "Min. występów", [1, 3, 5, 10, 20], starts, "") +
    '<label>Min. biegów<input name="rides" type="number" min="0" step="1" value="0"></label>'
  );
}
function matchScope(r, f) {
  return (
    (!f.from || +r.season >= +f.from) &&
    (!f.to || +r.season <= +f.to) &&
    (!f.country || Stats.country(r.league) === f.country) &&
    (!f.competition ||
      CORE.filterLabel(r.competition) === CORE.filterLabel(f.competition)) &&
    (!f.type || f.type === r.type)
  );
}
function sampleLabel(s) {
  return s.starts < 5 ? " · mała próba" : "";
}
function trackList(records) {
  const root = $("playerTracks");
  const rows = records.map((r) => ({
    ...r,
    type: CORE.eventType(
      eventData(r.season, eventFromRow(r.season, r.rowIndex)),
    ),
  }));
  const cols = [
    ["track", "Tor"],
    ["country", "Kraj*"],
    ["starts", "Starty"],
    ["heats", "Biegi"],
    ["total", "Pkt"],
    ["bonus", "Bonus"],
    ["avg", "Pkt/start"],
    ["heatAvg", "Śr. z bon."],
    ["median", "Mediana"],
    ["best", "Maks."],
    ["winPct", "Trójki %"],
    ["last", "Ostatnia znana data"],
  ];
  root.innerHTML = `<summary>Tory zawodnika · ${new Set(rows.filter((r) => r.track).map(Stats.trackKey)).size}</summary><form class="scopeGrid">${ranges(rows) + minima()}${selectField("sort", "Sortuj", cols, "starts", "")}${selectField(
    "dir",
    "Kierunek",
    [
      ["desc", "Malejąco"],
      ["asc", "Rosnąco"],
    ],
    "desc",
    "",
  )}</form><p class="sub">W zakresie filtrów profilu. * Kraj rozgrywek według źródła. Mała próba poniżej 5 występów.</p><div class="trackData"></div>`;
  const form = root.querySelector("form"),
    box = root.querySelector(".trackData");
  for (const field of form.elements) {
    const value = trackPreferences[field.name];
    if (value) setProfileChoice(field, value);
  }
  let selected = null;
  function render() {
    const f = Object.fromEntries(new FormData(form));
    const entries = [
      ...Stats.groups(
        rows.filter((r) => r.track && matchScope(r, f)),
        Stats.trackKey,
      ),
    ]
      .map(([track, list]) => {
        const country =
          unique(list.map((r) => Stats.country(r.league))).join(", ") || "—";
        const last = list
          .map((r) => r.eventDate)
          .filter(Boolean)
          .sort()
          .at(-1);
        return { ...Stats.summary(list), track, country, last, list };
      })
      .filter((s) => s.starts >= +f.min && s.heats >= +f.rides);
    entries.sort((a, b) => Stats.compare(a[f.sort], b[f.sort], f.dir));
    const cells = (s, i) => [
      `<button class="textAction" data-track-index="${i}">${esc(s.track)}${sampleLabel(s)}</button>`,
      esc(s.country),
      s.starts,
      s.heats || "—",
      fmtScore(s.total),
      fmtScore(s.bonus),
      fmtNum(s.avg),
      rate(s.heatAvg),
      fmtNum(s.median),
      fmtScore(s.best),
      percent(s.winPct),
      esc(fmtDate(s.last) || "—"),
    ];
    const target = entries.find((x) => x.track === selected);
    if (!entries.length) {
      box.innerHTML = '<p class="empty">Brak wyników dla wybranych filtrów.</p>';
      return;
    }
    if (!target) {
      box.innerHTML = statsTable(
        cols.map((c) => c[1]),
        entries.map(cells),
      );
      box.querySelectorAll("button[data-track-index]").forEach(
        (btn) =>
          (btn.onclick = () => {
            selected = entries[+btn.dataset.trackIndex].track;
            render();
            box.querySelector("button").focus();
          }),
      );
      return;
    }
    const list = CORE.sortPlayerResults(target.list, "new");
    box.innerHTML = `<button class="miniBtn">← Wszystkie tory</button><h3>${esc(selected)}</h3><p>${esc(target.country)} · ${target.heats} biegów · ${fmtScore(target.total)} pkt · bonusy ${fmtScore(target.bonus)} · maks. ${fmtScore(target.best)} · trójki ${percent(target.winPct)} · ostatnia data ${esc(fmtDate(target.last) || "—")}</p>${tiles(
      [
        ["Starty", target.starts],
        ["Pkt/start", fmtNum(target.avg)],
        ["Śr. z bonusami", rate(target.heatAvg)],
        ["Mediana", fmtNum(target.median)],
      ],
    )}
 ${fold(
   "Wszystkie wyniki · " + list.length,
   statsTable(
     ["Data / sezon", "Wynik", "Biegi", "Rozgrywki"],
     list.map((r) => [
       esc(fmtDate(r.eventDate) || r.season),
       esc(r.points || "—"),
       heatMarkup(r.heats),
       esc(r.competition),
     ]),
   ),
   true,
 )}
 ${formBlock("Ostatnie 5", CORE.formStats(list, 5))}
 ${fold(
   "Sezony",
   groupSummary(list, (r) => r.season),
 )}${fold(
   "Rozgrywki",
   groupSummary(list, (r) => CORE.filterLabel(r.competition)),
 )}
 ${fold("Rozkład punktów", distribution(target))}
 <label>Próg punktowy <input type="number" step=".5" value="8.5"></label><p aria-live="polite"></p>`;
    box.querySelector("button").onclick = () => {
      selected = null;
      render();
      root.querySelector("summary").focus();
    };
    const input = box.querySelector("input");
    input.value = trackPreferences.line || "8.5";
    input.onchange = () => {
      trackPreferences.line = input.value;
      persistHistoryContext();
    };
    input.oninput = () => {
      const t = CORE.analyzeThreshold(list, input.value);
      box.querySelector("p[aria-live]").textContent =
        t.sample && input.value !== ""
          ? `Powyżej ${t.over} · równo ${t.push} · poniżej ${t.under} · próba ${t.sample}`
          : "Brak danych";
    };
    input.oninput();
  }
  form.onsubmit = (e) => e.preventDefault();
  form.onchange = () => {
    Object.assign(trackPreferences, Object.fromEntries(new FormData(form)));
    persistHistoryContext();
    selected = null;
    render();
  };
  root.ontoggle = () => {
    if (root.open) render();
  };
  if (root.open) render();
}
function compareTracks(left, right) {
  const box = $("compareTracks");
  if (!$("cmpTrack").value) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = fold(
    "Forma i rozkład na torze",
    [left, right]
      .map((rows, i) => {
        const r = metricRecords(rows),
          s = Stats.summary(r);
        return (
          `<h3>${esc(DB.players[i ? cmpPidB : cmpPidA][0])}</h3>` +
          tiles([
            ["Mediana", fmtNum(s.median)],
            ["Trójki", percent(s.winPct)],
            ["Pkt/start · 5", fmtNum(CORE.formStats(r, 5).average)],
            ["Pkt/start · 10", fmtNum(CORE.formStats(r, 10).average)],
          ]) +
          distribution(s)
        );
      })
      .join(""),
  );
}
