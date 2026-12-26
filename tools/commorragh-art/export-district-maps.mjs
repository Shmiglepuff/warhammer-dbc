// Only the built-in city is exported. This command never reads a Foundry world.
import fs from "node:fs";
import path from "node:path";
import { COMMORRAGH_DATA, normalizeDioramaData } from "../../module/apps/sector/webway/webway-diorama-data.mjs";
import { hasDistrict } from "../../module/apps/sector/webway/commorragh/district.mjs";
import { arrivalDeck, lowerDeck } from "../../module/apps/sector/webway/workshop/gravity.mjs";
import { makeMap } from "../../module/apps/sector/webway/workshop/model.mjs";
import { validateMap } from "../../module/apps/sector/webway/workshop/data.mjs";
import { scenesForDistrict } from "../../module/apps/sector/webway/workshop/set-dressing.mjs";

const districts = normalizeDioramaData(COMMORRAGH_DATA).nodes.filter(hasDistrict);
const first = "corespur-black-heart";
districts.sort((a, b) => Number(b.id === first) - Number(a.id === first));
if (!districts.length || districts[0].id !== first) throw Error("Missing Corespur");
fs.mkdirSync("dist", { recursive: true });
const out = fs.mkdtempSync(path.join("dist", "commorragh-maps-"));

for (const [index, district] of districts.entries()) {
  const draft = makeMap(district, district.name, "sky-auto", 320, district.id);
  const map = validateMap(scenesForDistrict(draft));
  map.gmOnly = true;
  map.knownTo = [];
  const json = JSON.stringify(map);
  const check = validateMap(JSON.parse(json));
  if (!check.gmOnly || check.knownTo.length || !arrivalDeck(check.nodes) ||
      check.nodes.filter(lowerDeck).length !== 3 || !check.hasTraffic || check.routes.length !== 2 ||
      check.nodes.some(n => n.kitId?.startsWith("citizen"))) {
    throw Error("Unexpected district content " + district.id);
  }
  const name = district.name.replace(/[\\/:*?"<>|]+/g, " –").trim();
  const file = String(index + 1).padStart(2, "0") + " " + name + ".json";
  fs.writeFileSync(path.join(out, file), json);
}
fs.copyFileSync("COMMORRAGH-DISTRICTS.md", path.join(out, "COMMORRAGH-DISTRICTS.md"));
console.log(out);
