const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const core = require("../app-core.js");
const read = (file) => fs.readFileSync(require.resolve("../" + file), "utf8");

const ui = {
  esc: (value) =>
    String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;"),
};
vm.runInNewContext(read("ui.js"), ui);

test("ride style preserves symbols, unconventional points, whitespace and order", () => {
  for (const raw of [
    "",
    "3,2*, 1,0,d,u,w,t",
    "7,6,5,4,0,-,w/2min,ns,,,",
    "(2*),3.3,1/2,?,Z/Z,2+1,  ",
  ]) {
    assert.equal(ui.heatMarkup(raw).replace(/<[^>]+>/g, ""), raw);
  }
  assert.equal(ui.heatMarkup("<i>&"), "&lt;i>&amp;");
  assert.match(ui.heatMarkup("2*"), /class="ride p2"/);
  assert.doesNotMatch(ui.heatMarkup("4,10,?"), /class=/);
});

test("form route preserves profile scope on round trip", () => {
  const route = {
    view: "player",
    playerKey: "chris harris",
    profileView: "form",
    season: "2026",
    track: "Leicester",
  };
  assert.deepEqual(
    core.routeFromUrl(core.urlForRoute("https://example.org/", route)),
    core.normalizeRoute(route),
  );
});

test("only track selection moves both complete rider lists above common events", () => {
  const actions = [];
  ui.$ = (id) => ({
    id,
    parentElement: {
      id: "stats",
      after(...nodes) {
        actions.push(["after", ...nodes.map((n) => n.id)]);
      },
    },
    before(...nodes) {
      actions.push(["before", ...nodes.map((n) => n.id)]);
    },
  });
  ui.orderComparison("Leicester");
  ui.orderComparison("");
  assert.deepEqual(actions, [
    ["after", "stats", "cmpShared"],
    ["before", "stats", "cmpShared"],
  ]);
});

test("comparison excludes missing samples and volumes from advantage styling", () => {
  ui.cmpDifference = () => "+1";
  const metric = { label: "Liczba startów", av: 15, bv: 14, format: String };
  assert.doesNotMatch(ui.comparisonRow(metric, 15, 14), /better|width:/);
  metric.label = "Średnia biegowa";
  assert.match(ui.comparisonRow(metric, 15, 14), /better/);
  assert.doesNotMatch(ui.comparisonRow(metric, 0, 14), /better|width:|>15/);
});

test("new scripts are cached and theme runs before first stylesheet", () => {
  const html = read("index.html");
  for (const asset of ["theme.js", "ui.js"]) {
    assert.ok(html.includes('src="' + asset + '"'));
    assert.ok(
      read("sw.js")
        .split("self.addEventListener")[0]
        .includes('"' + asset + '"'),
    );
  }
  assert.ok(html.indexOf("theme.js") < html.indexOf("style.css"));
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.start_url, "./");
});

test("filter labels fold only case and spaces, preserving event identity", () => {
  const values = ["I liga","I  Liga","II liga","I liga U21","Łódź","Lodz"];
  assert.equal(core.filterLabels(values).length,5);
  const rows = values.map(competition=>({competition,season:"2026"}));
  assert.equal(core.filterRecords(rows,{competition:"I LIGA"}).length,2);
  assert.equal(core.filterEvents(rows,{competition:"I LIGA"}).length,2);
  assert.equal(rows[1].competition,"I  Liga");
});
test("14+1 in five rides gives distinct labelled metrics",()=>{
  const rows=[{season:"2026",points:"14+1",heats:"3,3,3,3,2*"}];
  assert.equal(core.playerMetric(rows).heatAvg,3);
  assert.equal(core.formSeries(rows,1,"heat")[0].value,2.8);
  assert.match(read("index.html"),/data-form-metric="heat">Średnia biegowa bez bonusów/);
});

test("ukrycie źródła zachowuje lokalny import i ponowne pobranie WZDB",()=>{
  const html=read("index.html");
  assert.match(html,/accept="\.xlsm,\.xlsx/);
  assert.match(html,/id="resetDB"/);
  assert.doesNotMatch(html,/href="[^"]*\.xls[xm]?"/i);
  assert.match(read("app.js"),/Automatyczna baza WZDB/);
});
