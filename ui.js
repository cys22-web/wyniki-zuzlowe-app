/* Warstwa prezentacji. Nigdy nie odtwarza zapisu z wartości liczbowych. */
function heatMarkup(raw) {
  return String(raw)
    .split(",")
    .map((part) => {
      const symbol = part.trim().toLowerCase();
      const tone = /^[0-3]\*?$/.test(symbol)
        ? "p" + symbol[0]
        : /^(w|u|d|t|ns|f)(\/\w+)?$/.test(symbol)
          ? symbol[0]
          : "";
      return tone
        ? `<span class="ride ${tone}">${esc(part)}</span>`
        : esc(part);
    })
    .join(",");
}

const countryGenitive = {
  Polska: "Polski", Argentyna: "Argentyny", Australia: "Australii", Dania: "Danii",
  Niemcy: "Niemiec", Szwecja: "Szwecji", Czechy: "Czech", "Wielka Brytania": "Wielkiej Brytanii",
  Chorwacja: "Chorwacji", Słowenia: "Słowenii", Włochy: "Włoch", Austria: "Austrii",
  Ukraina: "Ukrainy", Rumunia: "Rumunii", Rosja: "Rosji", Finlandia: "Finlandii",
  Norwegia: "Norwegii", Węgry: "Węgier", Francja: "Francji", Słowacja: "Słowacji",
  Belgia: "Belgii", Łotwa: "Łotwy", Holandia: "Holandii", Bułgaria: "Bułgarii",
  "Nowa Zelandia": "Nowej Zelandii", Estonia: "Estonii", Kanada: "Kanady"
};

// Jedno źródło opisów dla wszystkich trzech trybów. Zachowujemy pisownię WZDB.
function resultDetails(year, row, index) {
  const ei = eventFromRow(year, index);
  const event = ei === null ? null : eventData(year, ei);
  const [points, heats, place, stage, home, away, score, league, track,
    competition, round, capacity, notes, number] = row.slice(1).map(val);
  const mode = $("resultMode").value;
  const compact = mode === "compact";
  const used = new Set();
  function distinct(...fields) {
    return fields.filter(field => {
      const key = CORE.filterLabel(field);
      if (!key || used.has(key)) return false;
      used.add(key);
      return true;
    });
  }
  const title = distinct(event?.eventDate ? fmtDate(event.eventDate) : year, track);
  // W nazwach mistrzostw kraj bywa w dopełniaczu, np. „IM Argentyny”.
  const country = Stats.country(league);
  const name = " " + CORE.filterLabel(competition).replace(/[^\p{L}\p{N}]+/gu, " ") + " ";
  const namedCountry = country && [country, countryGenitive[country]].some(
    word => word && name.includes(" " + CORE.filterLabel(word) + " ")
  );
  const description = distinct(namedCountry ? "" : league, competition, round, capacity);
  // Nazwa gospodarzy może być identyczna z nazwą toru.
  const teams = [home, away].filter(Boolean);
  for (const team of teams) used.add(CORE.filterLabel(team));
  const start = number?.trim().replace(/^#+\s*/, "");
  const breakdown = CORE.parsePointsBreakdown(points);
  const parsed = CORE.parseHeats(heats);
  const rides = parsed.rides;
  const average = formChartValue({ points, heats }, "heat", breakdown, parsed);
  const meanLabel = breakdown.pointsReliable && !breakdown.reliable ? "Śr. bez bonusów" : "Śr. z bonusami";
  const final = [place && /^\d+$/.test(place) && stage ? place + "." : place, stage].filter(Boolean).join(" ");
  const detail = distinct(notes);
  const bib = start ? ` <span class="raceNumber" aria-label="Numer startowy ${esc(start)}">#${esc(start)}</span>` : "";
  const summary = `<span class="raceTitle">${esc(title.join(" · "))}${bib}</span>
    <span class="racePoints">${esc(points || "—")} <small>pkt</small></span>
    ${description.length ? `<span class="raceSeries">${esc(description.join(" · "))}</span>` : ""}`;
  const teamLine = teams.length ? `<span class="raceTeams">${esc(teams.join(" – "))}${score ? ` <b>${esc(score)}</b>` : ""}</span>` : "";
  const results = `<span class="raceHeats">${heats ? heatMarkup(heats) : "—"}${final ? ` <span class="raceFinal">· ${esc(final)}</span>` : ""}</span>`;
  const rate = `<span class="raceRate">${rides || "—"} bieg. · <span>${meanLabel} <b>${average === null ? "—" : fmtNum(average, 3)}</b></span></span>`;
  const extra = [!teams.length && score, ...detail].filter(Boolean);
  return `<article class="raceEntry">
    <details class="resultLine" data-mode="${mode}" ${mode === "full" ? "open" : ""}>
      <summary>${summary} ${compact ? "" : teamLine} <span class="raceFigures">${compact ? "" : results} ${rate}</span></summary>
      <div class="raceMore">${compact ? teamLine + results : ""}
        ${extra.length ? `<span class="raceNotes">${esc(extra.join(" · "))}</span>` : ""}
        ${track ? `<button class="trackHistoryAction" data-track-history="${esc(track)}">Historia na tym torze</button>` : ""}
      </div>
    </details>
    ${ei === null ? "" : `<button class="raceEvent" data-profile-event-y="${esc(year)}" data-profile-event-i="${ei}" title="Pełne wyniki zawodów" aria-label="Pełne wyniki zawodów · ${esc(title.join(" · "))}"><svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`}
  </article>`;
}

function participantList(d, rows) {
  const sides = rowHomeAwayMap[d.y]?.slice(d.start, d.start + d.count);
  if (
    !d.classicTeam ||
    d.multiTeam ||
    !sides?.length ||
    sides.includes("UNKNOWN")
  ) {
    return rows.map(participantHTML).join("");
  }
  const score = val(d.r[7]).match(/^(\d+)\s*[:–-]\s*(\d+)$/);
  return (
    '<div class="teamGrid">' +
    ["HOME", "AWAY"]
      .map((side, i) => {
        const won = score && +score[i + 1] > +score[2 - i];
        return `<section><h3 class="${won ? "winner" : ""}">${esc(val(d.r[5 + i]))} ${score?.[i + 1] || ""}</h3>
      ${rows
        .filter((_, j) => sides[j] === side)
        .map(participantHTML)
        .join("")}</section>`;
      })
      .join("") +
    "</div>"
  );
}

function eventFinal(d) {
  if (d.team) return "";
  const finalists = DB.years[d.y]
    .slice(d.start, d.start + d.count)
    .filter((r) => val(r[3]) === "1" && /^miejsce w finale$/i.test(val(r[4])));
  return finalists.length === 1
    ? `<div class="winner">1. w finale · ${esc(DB.players[finalists[0][0]][0])}</div>`
    : "";
}

// Tylko średnie i najlepszy wynik mają tu kierunek przewagi.
function comparisonRow(metric, left, right) {
  const { label, av, bv, format, digits } = metric;
  const comparable =
    left && right && Number.isFinite(av) && Number.isFinite(bv);
  const ranked = comparable && /^(Średnia|Najlepszy wynik)/.test(label);
  const maximum = Math.max(av, bv);
  function cell(value, count, other) {
    const bar =
      ranked && maximum > 0 && Math.min(av, bv) >= 0
        ? `<i style="width:${(100 * value) / maximum}%"></i>`
        : "";
    return `<b class="${ranked && value > other ? "better" : ""}">${count && Number.isFinite(value) ? esc(format(value)) : "—"}${bar}</b>`;
  }
  return `<div class="cmpTableRow"><span>${esc(label)}</span>${cell(av, left, bv)}${cell(bv, right, av)}
    <small>${comparable ? esc(cmpDifference(av, bv, digits)) : "Brak porównania"}</small></div>`;
}

function orderComparison(track) {
  const lists = $("cmpResultsA").parentElement;
  const stats = $("cmpOverall").parentElement;
  const shared = $("cmpShared");
  if (track) lists.after(stats, shared);
  else {
    $("cmpResultsTitle").before(stats, shared);
  }
}

function highlightHit(display, query) {
  const start = norm(display).indexOf(query);
  if (start < 0) return esc(display);
  const end = start + query.length;
  return (
    esc(display.slice(0, start)) +
    "<mark>" +
    esc(display.slice(start, end)) +
    "</mark>" +
    esc(display.slice(end))
  );
}

function setupSearch() {
  const input = $("q"),
    box = $("suggest");
  let timer;
  input.setAttribute("aria-controls", "suggest");
  input.addEventListener("input", () => {
    clearTimeout(timer);
    box.classList.add("hidden");
    if (norm(input.value).length >= 2)
      timer = setTimeout(() => {
        if (document.activeElement === input) suggest();
      }, 120);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === "Escape") clearTimeout(timer);
    if (event.key === "Escape") box.classList.add("hidden");
    if (event.key === "ArrowDown" && !box.classList.contains("hidden")) {
      event.preventDefault();
      box.querySelector("[data-global-hit]")?.focus();
    }
  });
  box.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      box.classList.add("hidden");
      input.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const items = [...box.querySelectorAll("[data-global-hit]")];
    const index =
      items.indexOf(event.target) + (event.key === "ArrowDown" ? 1 : -1);
    (items[index] || input).focus();
  });
}

function setupFacets(prefix, ids, clear) {
  const grid = document.querySelector("." + prefix + "Filters");
  const panel = document.createElement("details");
  const summary = document.createElement("summary");
  const chips = document.createElement("div");
  chips.className = "activeFilterChips";
  grid.before(panel, chips);
  panel.append(summary, grid);
  function sync() {
    chips.replaceChildren();
    for (const id of ids) {
      const select = $(id);
      if (!select.value) continue;
      const button = document.createElement("button");
      const label = select.labels?.[0]?.firstChild?.textContent || "";
      const value = select.multiple ? [...select.selectedOptions].map(o=>o.textContent).join(", ") : select.selectedOptions?.[0]?.textContent || select.value;
      button.textContent = (prefix==="compare" ? label+" " : "") + value + " ×";
      button.setAttribute("aria-label", "Usuń filtr " + select.value);
      button.onclick = () => {
        select.value = "";
        select.dispatchEvent(new Event("change", { bubbles: true }));
      };
      chips.append(button);
    }
    summary.textContent = "Filtry · " + chips.childElementCount;
    $(clear).parentElement.classList.toggle(
      "emptyFilters",
      !chips.childElementCount,
    );
  }
  sync();
  return sync;
}

function setupControls() {
  setupSearch();
  document.querySelectorAll("label").forEach((label) => {
    const field = label.nextElementSibling;
    if (field?.matches("input,select") && field.id) label.htmlFor = field.id;
  });
  document.querySelectorAll("input[placeholder]").forEach((field) => {
    if (!field.labels.length && !field.hasAttribute("aria-label"))
      field.setAttribute("aria-label", field.placeholder);
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      !$("dataModal").classList.contains("hidden")
    ) {
      $("closeData").click();
      return;
    }
    if (!["Enter", " "].includes(event.key)) return;
    const target = event.target;
    if (target.matches("[role=button]:not(#brand)")) {
      event.preventDefault();
      target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
  });
  $("activeFilterChips").onclick = (event) => {
    const id = event.target.dataset.remove;
    if (!id) return;
    if (id === "family") activeLeagueFamily = "";
    else if (id === "tracks") clearAdvancedTracks();
    else $(id).value = id === "thresholdLast" ? "0" : "";
    applyFilters();
    persistHistoryContext();
  };
  $("results").addEventListener("click", (e) => {
    if (e.target.matches("[data-reset]")) $("clearFilters").click();
  });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
}

function watchNavigation() {
  const modal = $("dataModal");
  const app = document.querySelector("main");
  const nav = document.querySelector(".mobileNav");
  const sections = [
    "home",
    "eventsSection",
    "eventDetail",
    "compareSection",
    "dataQualitySection",
    "profile",
    "dataModal",
  ].map($);
  let returnTo;
  function refresh() {
    const visible = (id) => !$(id).classList.contains("hidden");
    const more = visible("dataModal");
    const name =
      more || visible("dataQualitySection")
        ? "more"
        : visible("compareSection")
          ? "compare"
          : visible("eventsSection") || visible("eventDetail")
            ? "events"
            : "home";
    for (const button of nav.querySelectorAll("button")) {
      if (button.dataset.mobileView === name)
        button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
    if (!app.contains(modal)) app.inert = more;
    nav.inert = more;
    if (more && !returnTo) {
      returnTo = document.activeElement;
      $("theme").focus({ preventScroll: true });
    } else if (!more && returnTo) {
      returnTo.focus({ preventScroll: true });
      returnTo = null;
    }
  }
  const observer = new MutationObserver(refresh);
  sections.forEach((section) =>
    observer.observe(section, { attributeFilter: ["class"] }),
  );
  refresh();
}
