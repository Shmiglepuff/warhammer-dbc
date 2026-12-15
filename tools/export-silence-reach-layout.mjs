// tools/export-silence-reach-layout.mjs
// Экспортирует чистую раскладку сектора «Предел Безмолвия» (без скрытых GM-систем и gmOnly-зон)
// в tools/blender/data/silence-reach-layout.json для ортографического 4K-рендера подложки в Blender.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildSilenceReachBlueprint } from "../module/apps/sector/preset-silence-reach.mjs";
import { SILENCE_REACH_MODEL_BY_KEY } from "../module/apps/sector/sector-models.mjs";
import { STAR_COLOR, ZONE_KINDS, W, H } from "../module/apps/sector/state-storage.mjs";
import { routeCurve } from "../module/apps/sector/map-backdrop.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_OUT = path.join(ROOT, "tools", "blender", "data", "silence-reach-layout.json");

function withFoundryStub(fn) {
  const prevFoundry = globalThis.foundry;
  const prevConst = globalThis.CONST;
  let seq = 1;
  globalThis.foundry = {
    ...(prevFoundry || {}),
    utils: {
      ...(prevFoundry?.utils || {}),
      randomID: (n = 16) => String(seq++).padStart(n, "0")
    }
  };
  globalThis.CONST = {
    ...(prevConst || {}),
    DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 }
  };
  try {
    return fn();
  } finally {
    if (prevFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = prevFoundry;
    if (prevConst === undefined) delete globalThis.CONST;
    else globalThis.CONST = prevConst;
  }
}

/**
 * Чистая функция сборки раскладки для подложки: включает ТОЛЬКО discovered-системы
 * и ТОЛЬКО зоны без `gmOnly` (никакой скрытой/GM-информации не запекается в арт!).
 */
export function buildSilenceReachLayoutData() {
  const bp = withFoundryStub(() => buildSilenceReachBlueprint());
  const ORBITER_TYPES = new Set(["planet", "gasGiant", "station", "derelict", "warpGate"]);
  const MAIN_WC = new Set(["hive", "forge", "shrine", "cardinal", "fortress", "agri", "ocean", "plague", "penal", "tomb"]);
  const ZONE_RANK = { innerCauldron: 0, primaryBiosphere: 1, outerReaches: 2 };

  const systems = (bp.systems || [])
    .filter(s => s.discovered !== false)
    .map(s => {
      const items = s.actorData?.items || [];
      const starItems = items.filter(i => i?.system?.bodyType === "star");
      const starIds = new Set(starItems.map(i => i._id || i.id).filter(Boolean));
      const stars = starItems.map(st => {
        const sc = st.system?.starClass || "yellowDwarf";
        return {
          name: st.name || s.name,
          starClass: sc,
          color: STAR_COLOR[sc] || STAR_COLOR.yellowDwarf
        };
      });
      const star = starItems[0];
      const starClass = star?.system?.starClass || "yellowDwarf";
      const model = s.key === "maw_of_silence"
        ? "blackhole-maw"
        : (SILENCE_REACH_MODEL_BY_KEY[s.key] ?? null);

      const directRaw = [];
      for (let i = 0; i < items.length; i++) {
        const b = items[i];
        const bt = b?.system?.bodyType;
        if (!ORBITER_TYPES.has(bt)) continue;
        const pid = b.system?.parentId || "";
        if (pid && !starIds.has(pid)) continue;
        // Строго без неразведанных/GM-спойлеров
        if (!b.system?.scouted && b.system?.signal) continue;
        directRaw.push({ b, i });
      }
      directRaw.sort((a, b) => {
        const za = ZONE_RANK[a.b.system?.zone] ?? 1;
        const zb = ZONE_RANK[b.b.system?.zone] ?? 1;
        if (za !== zb) return za - zb;
        const oa = Number.isFinite(Number(a.b.system?.orbitOrder)) ? Number(a.b.system.orbitOrder) : 999;
        const ob = Number.isFinite(Number(b.b.system?.orbitOrder)) ? Number(b.b.system.orbitOrder) : 999;
        if (oa !== ob) return oa - ob;
        return a.i - b.i;
      });
      let picked = directRaw.map(x => x.b);
      const mainBody = picked.find(b => b.system?.worldClass && MAIN_WC.has(b.system.worldClass))
        || picked.find(b => b.system?.bodyType === "planet")
        || picked[0]
        || null;
      if (picked.length > 5) {
        const top5 = picked.slice(0, 5);
        if (mainBody && !top5.includes(mainBody)) top5[4] = mainBody;
        picked = top5;
      }
      const bodies = picked.map(b => ({
        name: b.name,
        bodyType: b.system?.bodyType || "planet",
        worldClass: b.system?.worldClass || "",
        isMain: b === mainBody,
        model: b.flags?.["warhammer-dbc"]?.sectorModel || null
      }));

      return {
        key: s.key,
        name: s.name,
        region: s.region,
        pos: s.pos,
        starClass,
        starColor: STAR_COLOR[starClass] || STAR_COLOR.yellowDwarf,
        starConfig: s.actorData?.system?.starConfig || "Одиночная",
        stars,
        bodies,
        discovered: true,
        isKey: !!s.flags?.key,
        isLost: !!s.flags?.lost,
        model
      };
    });

  const zones = (bp.zones || [])
    .filter(z => !z.gmOnly)
    .map(z => ({
      name: z.name,
      kind: z.kind,
      color: ZONE_KINDS[z.kind]?.color || "#9844e8",
      poly: z.poly,
      gmOnly: false
    }));

  const subsectors = (bp.subsectors || [])
    .filter(sb => !sb.gmOnly)
    .map(sb => ({
      name: sb.name,
      color: sb.color || "#9c8a5a",
      poly: sb.poly || []
    }));

  const posByKey = new Map(systems.map(s => [s.key, s.pos]));
  const allPublicPos = systems.map(s => s.pos);
  const routes = [];
  for (const [ak, bk, kind, _note, gmOnly = false] of (bp.routes || [])) {
    if (gmOnly) continue;
    const aPos = posByKey.get(ak);
    const bPos = posByKey.get(bk);
    if (!aPos || !bPos) continue;
    const id = `${ak}_${bk}`;
    const c = routeCurve(aPos, bPos, id, allPublicPos);
    routes.push({
      id,
      aPos,
      bPos,
      cx: Number(c.cx.toFixed(2)),
      cy: Number(c.cy.toFixed(2)),
      kind: kind || "stable"
    });
  }

  const labels = (bp.labels || [])
    .filter(l => !l.gmOnly)
    .map(l => ({
      text: l.text,
      pos: l.pos,
      kind: l.kind || "region"
    }));

  return {
    width: W,
    height: H,
    sectorPoly: bp.sector?.poly || [],
    subsectors,
    systems,
    zones,
    routes,
    labels
  };
}

if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("export-silence-reach-layout.mjs")) {
  const outPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_OUT;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const data = buildSilenceReachLayoutData();
  fs.writeFileSync(outPath, JSON.stringify(data, null, 2), "utf8");
  console.log(`Exported Silence Reach layout -> ${outPath} (${data.systems.length} systems, ${data.subsectors.length} subsectors, ${data.zones.length} zones, ${data.routes.length} routes)`);
}
