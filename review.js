const statuses = [
  "Nowy",
  "W trakcie weryfikacji",
  "Potwierdzony",
  "Odrzucony",
  "Rozwiązany",
];
const reviewPrefix = "wz2:review:";
const reviews = new Map();
function readReviews() {
  reviews.clear();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(reviewPrefix)) continue;
      const entry = getJSON(key, null);
      if (!entry || !statuses.includes(entry.status)) continue;
      if (!reviews.has(entry.id)) reviews.set(entry.id, []);
      reviews.get(entry.id).push(entry);
    }
    for (const list of reviews.values())
      list.sort((a, b) => a.time.localeCompare(b.time));
  } catch {
    toast("Historia lokalna jest niedostępna");
  }
}
function reviewFilter(list) {
  const current = $("reviewState").value;
  const out = [];
  for (const item of list) {
    const entries = reviews.get(item.reviewId) || [];
    const status = entries.at(-1)?.status || statuses[0];
    if (current && status !== current) continue;
    out.push({
      ...item,
      status,
      history: entries.map((e) => e.time + " · " + e.status).join(" | "),
    });
  }
  return out;
}
function reviewPanel(item) {
  return `<div class="reviewItem"><b>Nr ${esc(item.reviewId)} · istotność ${esc(item.severity)}</b>
 <p>${item.confidence === "HIGH" ? "Wysokie prawdopodobieństwo" : "Wymaga sprawdzenia"} · ${esc(item.suggestion)}</p>
 <label>Status lokalny <select data-review="${esc(item.reviewId)}">${statuses.map((v) => `<option ${v === item.status ? "selected" : ""}>${v}</option>`).join("")}</select></label>
 <div class="sub">${esc(item.history || "Brak wcześniejszych decyzji")}</div></div>`;
}
function bindReviews() {
  $("dataQualityList")
    .querySelectorAll("[data-review]")
    .forEach(
      (node) =>
        (node.onchange = () => {
          const id = node.dataset.review,
            time = new Date().toISOString();
          const entry = { id, time, status: node.value };
          try {
            localStorage.setItem(
              reviewPrefix +
                id +
                ":" +
                time +
                ":" +
                Math.random().toString(36).slice(2),
              JSON.stringify(entry),
            );
            if (!reviews.has(id)) reviews.set(id, []);
            reviews.get(id).push(entry);
            const open = node.closest("details").open;
            renderDataQuality();
            const current = $("dataQualityList").querySelector(
              '[data-review="' + id + '"]',
            );
            if (current && open) {
              current.closest("details").open = true;
              current.focus({ preventScroll: true });
            }
            toast("Zapisano lokalnie");
          } catch {
            node.value = reviews.get(id)?.at(-1)?.status || statuses[0];
            toast("Nie udało się zapisać statusu");
          }
        }),
    );
}
function clearCoverage() {
  $("coverageBody").replaceChildren();
  $("coverage").open = false;
}
function showCoverage() {
  const field = $("coverageKey").value;
  const key = (r) =>
    field === "country"
      ? Stats.country(r.league)
      : field === "month"
        ? r.eventDate?.slice(0, 7)
        : r[field];
  const list = [
    ...Stats.groups(eventIndex, (r) => key(r) || "Nieustalone"),
  ].sort(([a], [b]) => b.localeCompare(a, "pl", { numeric: true }));
  $("coverageBody").innerHTML = statsTable(
    ["Grupa", "Wydarzenia", "Z datą", "Rekordy"],
    list.map(([name, group]) => [
      esc(name),
      group.length,
      group.filter((e) => e.eventDate).length,
      group.reduce((n, r) => n + DB.events[r.season][r.eventIndex][1], 0),
    ]),
  );
}
function setupReviews() {
  $("reviewTools").innerHTML =
    `<label>Status weryfikacji <select id="reviewState"><option value="">Wszystkie</option>${statuses.map((s) => "<option>" + s + "</option>").join("")}</select></label>
 <p class="sub">Historia pozostaje w tej przeglądarce. Sygnały nie potwierdzają błędu źródła.</p>
 <details id="coverage" class="analysisFold"><summary>Kompletność całej bazy</summary>
 <label>Podział <select id="coverageKey"><option value="season">Sezon</option><option value="country">Kraj rozgrywek</option><option value="league">Liga / kraj</option><option value="competition">Rozgrywki</option><option value="track">Tor</option><option value="month">Miesiąc</option></select></label>
 <div id="coverageBody"></div></details>
 <details class="analysisFold" id="compareFiles"><summary>Porównaj pliki WZDB</summary>
 <p>Pliki są analizowane lokalnie. Baza aplikacji pozostanie bez zmian. Duże pliki mogą wymagać komputera.</p>
 <div class="scopeGrid"><label>Wcześniejsza baza<input id="beforeDB" type="file" accept=".wzdb"></label><label>Nowsza baza<input id="afterDB" type="file" accept=".wzdb"></label></div>
 <button class="miniBtn" id="diffStart">Porównaj</button> <button class="miniBtn" id="diffCSV" hidden>Eksportuj CSV</button><div role="status" id="diffSummary"></div></details>`;
  readReviews();
  window.addEventListener("storage", (e) => {
    if (e.key === null || e.key.startsWith(reviewPrefix)) {
      readReviews();
      if (dataQualityReport) renderDataQuality();
    }
  });
  $("reviewState").onchange = () => {
    dataQualityShown = 80;
    renderDataQuality();
  };
  $("coverage").ontoggle = () => {
    if ($("coverage").open) showCoverage();
  };
  $("coverageKey").onchange = showCoverage;
  let worker = null;
  function stop() {
    worker?.terminate();
    worker = null;
    $("diffStart").textContent = "Porównaj";
  }
  function clear() {
    stop();
    $("diffCSV").hidden = true;
    $("diffCSV").onclick = null;
    $("diffSummary").replaceChildren();
  }
  $("beforeDB").onchange = $("afterDB").onchange = clear;
  $("diffStart").onclick = () => {
    if (worker) {
      clear();
      return;
    }
    clear();
    const files = [$("beforeDB").files[0], $("afterDB").files[0]];
    const status = $("diffSummary");
    if (!files.every(Boolean)) {
      status.textContent = "Wybierz obie wersje WZDB.";
      return;
    }
    try {
      worker = new Worker("diff-worker.js");
      $("diffStart").textContent = "Anuluj";
      status.textContent = "Trwa porównanie…";
      worker.onerror = () => {
        stop();
        status.textContent = "Nie można porównać plików na tym urządzeniu.";
      };
      worker.onmessage = ({ data }) => {
        stop();
        if (data.error) {
          status.textContent = data.error;
          return;
        }
        status.innerHTML =
          `<p>Różnice i przypadki do sprawdzenia · ${data.count}</p>` +
          statsTable(
            ["Rodzaj", "Liczba"],
            data.summary.map(([k, n]) => [esc(k), n]),
          ) +
          statsTable(
            ["Pierwsze 30", "Identyfikator", "Zawodnik", "Przed", "Po"],
            data.preview.map((x) =>
              [x.kind, x.key, x.player, x.before, x.after].map(esc),
            ),
          );
        $("diffCSV").hidden = false;
        $("diffCSV").onclick = () => {
          const a = document.createElement("a"),
            url = URL.createObjectURL(data.csv);
          a.href = url;
          a.download = "porownanie-wzdb.csv";
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
        };
      };
      worker.postMessage(files);
    } catch {
      stop();
      status.textContent = "Porównanie wymaga obsługi Web Workers.";
    }
  };
}
