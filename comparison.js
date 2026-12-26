// Pola porównania i ich odpowiedniki w jawnym zakresie analizy.
const compareFields = {
  season: "cmpSeason", league: "cmpLeague", competition: "cmpComp", rawTrack: "cmpTrack",
  fromSeason: "cmpFrom", toSeason: "cmpTo", fromDate: "cmpFromDate", toDate: "cmpToDate",
  country: "cmpCountry", venueCountry: "cmpVenueCountry", venueTrack: "cmpVenueTrack",
  raceType: "cmpType", capacity: "cmpCapacity", age: "cmpAge", homeAway: "cmpPlace",
  lastN: "cmpLast", leagueFamily: "cmpFamily", within: "cmpWithin", track: "cmpSource",
};
let compareInvalid = "", comparisonKeys = ["", ""];
const profileLocations = ["country", "venueCountry", "venueTrack", "rawTrack", "age"];

function fillLocationChoices(rows, ids) {
  const venues = WZActivity.venueOptions(rows, WZActivity.venueFor);
  for (const [field, values] of Object.entries({
    venueCountry: venues.countries,
    country: unique(rows.map(r => Stats.country(r.league))),
    venueTrack: venues.tracks.map(t => [t.key, t.label]),
    rawTrack: ids.rawTrack ? unique(rows.map(Stats.trackKey)) : [],
    age: [["u21","Do 21 lat"],["senior","Od 22 lat"]],
  })) {
    const node = $(ids[field]);
    if (!node) continue;
    const value = node.value;
    const choices = [new Option("Wszystkie", "")];
    for (const entry of values) {
      const [key,label] = Array.isArray(entry) ? entry : [entry,entry];
      choices.push(new Option(label,key));
    }
    node.replaceChildren(...choices);
    setProfileChoice(node, value);
  }
}

function comparisonFilters() {
  const values = Object.fromEntries(Object.entries(compareFields).map(([k,id]) => [k,$(id).value]));
  values.tracks = [...$("cmpTracks").selectedOptions].map(o => o.value);
  values.trackMode = $("cmpMode").value;
  return CORE.analysisScope({...values, invalidScope:compareInvalid});
}
function restoreComparison(scope) {
  compareInvalid = scope.invalidScope || "";
  for (const [key,id] of Object.entries(compareFields)) {
    const node = $(id);
    const value = String(scope[key] || "");
    setProfileChoice(node, filterOption(node,value));
  }
  $("cmpMode").value = scope.trackMode || "include";
  const tracks = new Set(scope.tracks || []);
  for (const t of tracks) setProfileChoice($("cmpTracks"), t);
  for (const option of $("cmpTracks").options) option.selected = tracks.has(option.value);
  $("cmpSource").disabled = !!tracks.size;
}
function comparisonRoute() {
  return {view:"compare", playerA:DB.players[cmpPidA]?.[3] || comparisonKeys[0],
    playerB:DB.players[cmpPidB]?.[3] || comparisonKeys[1], ...comparisonFilters()};
}
function comparisonScope() {
  const parts = [];
  for (const id of Object.values(compareFields)) {
    const node = $(id);
    if (node.value) parts.push(node.labels[0].firstChild.textContent.trim() + " " +
      (node.selectedOptions?.[0]?.textContent || node.value));
  }
  const tracks = [...$("cmpTracks").selectedOptions].map(o => o.textContent);
  if (tracks.length) parts.push(($("cmpMode").value==="exclude" ? "Bez " : "Tory ") + tracks.join(", "));
  return parts.join(" • ") || "cała kariera";
}
function resetComparisonOutput() {
  cmpResultRowsA = [];
  cmpResultRowsB = [];
  $("compareOutput").classList.add("hidden");
  for (const id of ["cmpNames","cmpResultsA","cmpResultsB","cmpOverall","cmpForm","cmpChart",
    "cmpLegend","cmpChartValue","cmpSeasons","commonSummary","commonEvents","compareTracks"])
    $(id).replaceChildren();
}
function comparisonStatus() {
  const error = CORE.scopeError(comparisonFilters());
  const missing = comparisonKeys.filter((k,i) => k && [cmpPidA,cmpPidB][i] === null);
  const message = error || (missing.length ? "Nie znaleziono zawodnika · "+missing.join(", ") :
    cmpPidA === null || cmpPidB === null ? "Wybierz dwóch zawodników z bazy" :
    cmpPidA === cmpPidB ? "Wybierz dwóch różnych zawodników" : "");
  $("cmpNotice").textContent = message;
  $("cmpShare").disabled = $("cmpCopy").disabled = !!message;
  $("cmpLink").hidden = true;
  if (message) resetComparisonOutput();
  return message;
}
function setupComparison() {
  for (const id of ["cmpType","cmpPlace","cmpLast"]) {
    const original = $(({cmpType:"raceType",cmpPlace:"thresholdPlace",cmpLast:"thresholdLast"})[id]);
    $(id).innerHTML = original.innerHTML;
  }
  $("cmpLast").options[0].value = "";
  for (const id of [...Object.values(compareFields),"cmpTracks","cmpMode"]) {
    $(id).onchange = () => {
      if (id === "cmpTracks") {
        $("cmpSource").disabled = !!$("cmpTracks").selectedOptions.length;
        if ($("cmpSource").disabled) $("cmpSource").value = "";
      }
      renderComparison();
      persistHistoryContext();
    };
  }
  for (const [index,side] of ["A","B"].entries()) {
    $("cmp"+side).oninput = () => {
      comparisonKeys[index] = "";
      if (side==="A") cmpPidA = null;
      else cmpPidB = null;
      comparisonStatus();
      cmpSuggest(side);
      persistHistoryContext();
    };
  }
  for (const id of ["cmpCopy","cmpShare"]) $(id).onclick = async () => {
    const url = CORE.urlForRoute(location.href,comparisonRoute());
    if (!await shareUrl("Porównanie zawodników",url,id==="cmpCopy")) {
      $("cmpLink").hidden = false;
      $("cmpLink").value = url;
      $("cmpLink").select();
    }
  };
}
