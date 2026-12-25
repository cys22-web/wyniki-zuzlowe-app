const Stats = WZStats;
const percent = (x) => (x == null ? "—" : fmtNum(x, 1) + "%");
const rate = (x) => fmtNum(x, 3);
function statsTable(labels, body) {
  if (!body.length) return '<p class="sub">Brak danych dla tego zakresu.</p>';
  return `<div class="tableWrap metricsTable" tabindex="0"><table><thead><tr>${labels.map((l) => `<th scope="col">${l}</th>`).join("")}</tr></thead><tbody>${body.map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function fold(title, html, open = false) {
  return `<details class="analysisFold" ${open ? "open" : ""}><summary>${esc(title)}</summary>${html}</details>`;
}
function tiles(items) {
  return (
    '<div class="metricGrid">' +
    items
      .map(
        ([name, value]) =>
          `<div><span>${esc(name)}</span><strong>${value}</strong></div>`,
      )
      .join("") +
    "</div>"
  );
}
function bars(counts, n) {
  if (!n) return "<p>Brak danych</p>";
  return Array.from(
    counts,
    ([label, count]) =>
      `<div class="barRow"><span>${esc(label)}</span><progress aria-label="${esc(label)}" max="${n}" value="${count}"></progress><b>${count} · ${percent(Stats.pct(count, n))}</b></div>`,
  ).join("");
}
function distribution(s) {
  return bars(
    [...s.distribution].map(([v, arr]) => [fmtScore(v) + " pkt", arr.length]),
    s.numeric,
  );
}
function ridePanel(s) {
  const names = new Map([
    ["3", "3 pkt"],
    ["2", "2 pkt"],
    ["1", "1 pkt"],
    ["0", "0 pkt"],
    ["d", "Defekt"],
    ["u", "Upadek"],
    ["w", "Wykluczenie"],
    ["f", "Symbol f"],
  ]);
  for (const key of s.counts.keys())
    if (!names.has(key)) names.set(key, key + " pkt");
  return `<p>Próba · ${s.parsed} rozpoznanych biegów. Nieukończenia liczone oddzielnie od zera.</p>${bars(
    [...names].map(([k, v]) => [v, s.counts.get(k) || 0]),
    s.parsed,
  )}
 ${s.unresolved.size ? "<p>Pominięte symbole · " + [...s.unresolved].map(([k, n]) => esc(k) + " × " + n).join(", ") + "</p>" : ""}
 <p>Trójki w zgodnych zapisach 0–3 · ${s.wins ?? "—"} / ${s.winSample}. Komplety samych trójek · ${s.complete} / ${s.checked} (${percent(s.completePct)}). To przybliżenie zwycięstw przy standardowej punktacji.</p>`;
}
function groupSummary(rows, key, labels = {}) {
  return statsTable(
    [
      "Grupa",
      "Starty",
      "Biegi",
      "Pkt",
      "Bonus",
      "Pkt/start",
      "Śr. z bon.",
      "Śr. bez bon.",
      "Trójki %",
      "Rozkład pkt",
    ],
    [...Stats.groups(rows, key)]
      .sort(([a], [b]) =>
        String(a).localeCompare(String(b), "pl", { numeric: true }),
      )
      .map(([k, list]) => {
        const s = Stats.summary(list);
        return [
          esc(Object.hasOwn(labels, k) ? labels[k] : k),
          s.starts,
          s.heats || "—",
          fmtScore(s.total),
          fmtScore(s.bonus),
          fmtNum(s.avg),
          rate(s.heatAvg),
          rate(s.plainAvg),
          percent(s.winPct),
          fold("Pokaż", distribution(s)),
        ];
      }),
  );
}
function expandedStats(records) {
  const s = Stats.summary(records);
  const side = (k) => records.filter((r) => r.homeAway === k);
  const home = Stats.summary(side("HOME")),
    away = Stats.summary(side("AWAY"));
  const diff = (k) =>
    home[k] == null || away[k] == null ? "—" : fmtNum(home[k] - away[k], 3);
  const counts = (r) => {
    const h = Stats.rides(r.heats);
    return h.unknown.length ? null : h.outcomes.length || null;
  };
  $("extendedStats").innerHTML =
    tiles([
      ["Mediana", fmtNum(s.median)],
      ["Odch. standardowe", fmtNum(s.sd)],
      ["Q1 – Q3", fmtNum(s.q1) + " – " + fmtNum(s.q3)],
      ["Min – maks.", fmtScore(s.min) + " – " + fmtScore(s.max)],
      ["Śr. bez bonusów", rate(s.plainAvg)],
      ["Trójki (0–3)", percent(s.winPct)],
    ]) +
    `<p class="sub">Punktacja · ${s.numeric}/${s.starts} występów. Bonusy · ${s.bonusN}/${s.starts}. Średnia bez bonusów obejmuje ${s.rideN} biegów ze zgodną sumą.</p>` +
    fold("Wyniki biegów", ridePanel(s)) +
    fold(
      "Regularność i progi",
      distribution(s) +
        [5, 8, 10, 12]
          .map((line) => {
            const a = CORE.analyzeThreshold(records, line);
            return `<p>Powyżej ${line} pkt · ${a.over}/${a.sample} (${percent(Stats.pct(a.over, a.sample))})</p>`;
          })
          .join("") +
        "<p>Q1–Q3 obejmuje środkową połowę rozkładu. Porównuj wyniki przy tej samej liczbie biegów.</p>",
    ) +
    fold("Według liczby biegów", groupSummary(records, counts)) +
    fold(
      "Dom i wyjazd",
      groupSummary(
        records,
        (r) => (["HOME", "AWAY"].includes(r.homeAway) ? r.homeAway : null),
        { HOME: "Dom", AWAY: "Wyjazd" },
      ) +
        `<p>Dom minus wyjazd · ${diff("avg")} pkt/start, ${diff("heatAvg")} pkt/bieg z bonusami. Poza klasyfikacją · ${s.starts - home.starts - away.starts}.</p>`,
    ) +
    fold(
      "Tabela sezonów",
      groupSummary(records, (r) => r.season),
    ) +
    fold(
      "Jak liczymy",
      "<p>Średnia punktowa obejmuje wyniki z rozpoznaną liczbą punktów. Średnia z bonusami korzysta z rozpoznanych biegów i dostępnych bonusów. Średnia bez bonusów w tabelach wymaga zgodności punktów i gwiazdek. Odchylenie populacyjne, kwartyle interpolowane liniowo. Pełne zasady opisano w METODYKA.md.</p>",
    );
}
function formPeriod(records) {
  const {
    now,
    current: s,
    prior,
    delta,
    heatDelta,
    medianDelta,
  } = Stats.form(records, formChartLimit);
  const label =
    formChartLimit === "all" ? "Cały zakres" : `Ostatnie ${formChartLimit}`;
  $("periodStats").innerHTML =
    `<h3>${label} · ${now.length} występów</h3>` +
    tiles([
      ["Pkt/start", fmtNum(s.avg)],
      ["Śr. z bonusami", rate(s.heatAvg)],
      ["Mediana", fmtNum(s.median)],
    ]) +
    (formChartLimit === "all"
      ? ""
      : prior
        ? `<p>Zmiana względem poprzednich ${now.length} występów · ${fmtNum(delta)} pkt/start, ${rate(heatDelta)} pkt/bieg, mediana ${fmtNum(medianDelta)}.</p>`
        : "<p>Za mało występów do porównania dwóch pełnych okresów.</p>") +
    `<p class="sub">Najnowsze wyniki · ${
      now
        .slice(0, 20)
        .map((r) => esc(r.points || "—"))
        .join(" · ") || "—"
    }</p>`;
}
