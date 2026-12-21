// module/apps/sector/system-layout.mjs
// Геометрическая раскладка орбит/зон звёздной системы и достройка системы вокруг звезды.

import { STAR_CONFIGS, completeSystemPlan } from "../../constants/star-system.mjs";
import { resolveStarAppearance } from "../../constants/star-appearance.mjs";
import { visibleSystemZones } from "../../constants/system-zones.mjs";
import { worldNames } from "../../constants/star-view.mjs";
import { findSystemFlagAcrossAtlases } from "./atlas-store.mjs";
import {
  CX, CY, ZONE_BANDS, ZONE_ORDER, STAR_SIZE, ORBITING,
  rng, hashStr, isStar, masked, bodyLook, bodySize
} from "./system-look.mjs";

/** Рассчитать орбиты, зоны, пояса, статические объекты и точку Мандевилля системы. */
export function layoutSystem(actor, isGM) {
  const bodies = actor.items.filter(i => i.type === "celestialBody");
  const byId = new Map(bodies.map(b => [b.id, b]));
  const stars = bodies.filter(isStar);

  const gmap = new Map();
  for (const s of stars) {
    const g = Number(s.system.starGroup) || 0;
    if (!gmap.has(g)) gmap.set(g, []);
    gmap.get(g).push(s);
  }
  if (!gmap.size) gmap.set(0, []);
  const gkeys = [...gmap.keys()].sort((a, b) => a - b);
  const rnd = rng(hashStr(actor.id));
  const groups = gkeys.map((g, gi) => ({
    g, gi, ang: gi === 0 ? 0 : ((gi - 1) * 140 + 200 + rnd() * 40), c: [CX, CY],
    stars: gmap.get(g), starIds: new Set(gmap.get(g).map(s => s.id)), orbits: []
  }));
  const groupOf = id => groups.find(gr => gr.starIds.has(id)) || null;
  const visForMain = b => !isStar(b) && (isGM || b.system.scouted) && !masked(b, isGM);
  const mainId = bodies.find(b => visForMain(b) && b.system.worldClass && b.system.population?.size)?.id
              || bodies.find(b => visForMain(b) && b.system.population?.size)?.id || "";
  const kidsN = id => bodies.filter(m => m.system.parentId === id).length;

  const foot = b => {
    const s = b.system;
    if (s.bodyType === "asteroidBelt") return 15;
    const sz = bodySize(s, b.id === mainId), n = kidsN(b.id);
    const moons = n ? (sz / 2 + 9 + (n - 1) * 9 + 5) * 0.7 : 0;
    const ring = s.bodyType === "gasGiant" && bodyLook(s, b.id).ring ? sz * 0.95 : 0;
    return Math.max(sz / 2, moons, ring) + 4;
  };
  const finiteOpt = v => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v))) ? Number(v) : null;
  const zoneOf = b => b.system.zone && ZONE_BANDS[b.system.zone] ? b.system.zone : "primaryBiosphere";
  const ringSort = list => {
    const auto = list.filter(b => finiteOpt(b.system.orbitOrder) === null)
      .sort((a, b) => hashStr(a.id) - hashStr(b.id))
      .sort((a, b) => (a.system.bodyType === "gasGiant") - (b.system.bodyType === "gasGiant"));
    const manual = list.filter(b => finiteOpt(b.system.orbitOrder) !== null);
    if (!manual.length) return auto;
    const keyed = [
      ...auto.map((b, i) => ({ b, ord: ((i + 1) / (auto.length + 1)) * 1000, tie: i })),
      ...manual.map((b, i) => ({ b, ord: finiteOpt(b.system.orbitOrder), tie: 1000 + i }))
    ];
    keyed.sort((x, y) => (x.ord - y.ord) || (x.tie - y.tie));
    return keyed.map(x => x.b);
  };

  const statics = [], belts = [];
  const isInCycle = b => {
    const seen = new Set([b.id]);
    let pid = b.system.parentId;
    while (pid && byId.has(pid) && !isStar(byId.get(pid))) {
      if (seen.has(pid)) return true;
      seen.add(pid);
      pid = byId.get(pid).system.parentId;
    }
    return false;
  };
  const directTopIds = new Set(bodies.filter(b => !isStar(b) && (groupOf(b.system.parentId) || !byId.has(b.system.parentId) || isInCycle(b))).map(b => b.id));
  const canHostMoons = b => b && directTopIds.has(b.id) && ORBITING.has(b.system.bodyType) && b.system.bodyType !== "asteroidBelt";
  const top = bodies.filter(b => !isStar(b) && (directTopIds.has(b.id) || !canHostMoons(byId.get(b.system.parentId))));
  const attachMoons = rec => {
    const kids = bodies
      .filter(m => !isStar(m) && !directTopIds.has(m.id) && m.system.parentId === rec.b.id)
      .sort((a, b) => {
        const oa = finiteOpt(a.system.orbitOrder), ob = finiteOpt(b.system.orbitOrder);
        if (oa !== null && ob !== null) return oa - ob;
        if (oa !== null) return 1;
        if (ob !== null) return -1;
        return hashStr(a.id) - hashStr(b.id);
      });
    rec.moons = kids.map((m, mi) => {
      const ma = finiteOpt(m.system.orbitAngle);
      return {
        b: m,
        r: 16 + mi * 14,
        a0: ma !== null ? ma : ((55 + mi * 135 + (hashStr(m.id) % 40)) % 360),
        dur: 140 + mi * 55
      };
    });
    return rec;
  };

  const g0 = groups[0];
  const mine0 = top.filter(b => (groupOf(b.system.parentId) || g0) === g0);
  const starClearance = st => {
    const app = resolveStarAppearance(st);
    return app.hasExplicitSize ? app.clearanceR : (STAR_SIZE[st.system.starClass] || 94) * 0.74;
  };
  const starR = g0.stars.length
    ? Math.max(...g0.stars.map(starClearance), 44) * (g0.stars.length > 1 ? 1.52 : 1)
    : 22;
  const anySmallExplicit = g0.stars.length > 0 && g0.stars.every(s0 => {
    const app = resolveStarAppearance(s0);
    return app.hasExplicitSize && app.sizeTier <= 3;
  });
  let cur = g0.stars.length === 0
    ? 86
    : Math.max(anySmallExplicit ? 104 : 134, Math.round(starR + 60));
  const zoneR = {};
  for (const z of ZONE_ORDER) {
    const z0 = cur;
    const ring = ringSort(mine0.filter(b => zoneOf(b) === z && ORBITING.has(b.system.bodyType)));
    const nStat = mine0.filter(b => zoneOf(b) === z && !ORBITING.has(b.system.bodyType)).length;
    let prev = 0;
    ring.forEach((b, i) => {
      const f = foot(b);
      const r = cur + (i ? prev : 10) + f + (i ? 8 : 0);
      prev = f; cur = r;
      const a0 = finiteOpt(b.system.orbitAngle);
      const rec = { b, r, main: b.id === mainId };
      if (a0 !== null) rec.a0 = a0;
      if (b.system.bodyType === "asteroidBelt") belts.push({ ...rec, gr: g0 });
      else g0.orbits.push(attachMoons(rec));
    });
    cur += (ring.length ? prev : 0) + 18 + nStat * 10;
    cur = Math.max(cur, z0 + 100);
    zoneR[z] = [z0, cur];
  }
  g0.bioIn = zoneR.primaryBiosphere[0];
  g0.bioOut = zoneR.primaryBiosphere[1];

  const placeStatic = (b, gr, r0, r1, near) => {
    const pos = b.system.orbitPos;
    if (Array.isArray(pos) && pos.length === 2 && Number.isFinite(Number(pos[0])) && Number.isFinite(Number(pos[1]))) {
      statics.push({ b, x: Number(pos[0]), y: Number(pos[1]), gr });
      return;
    }
    const rr = rng(hashStr(b.id));
    let best = null, bestD = -1;
    for (let c = 0; c < 28; c++) {
      const r = r0 + 22 + rr() * Math.max(10, r1 - r0 - 44);
      const a = rr() * Math.PI * 2, p = [gr.c[0] + Math.cos(a) * r, gr.c[1] + Math.sin(a) * r];
      const dmin = Math.min(Infinity, ...statics.map(q => Math.hypot(q.x - p[0], q.y - p[1])));
      if (dmin > bestD) { bestD = dmin; best = p; }
      if (dmin > near) break;
    }
    statics.push({ b, x: best[0], y: best[1], gr });
  };
  for (const b of mine0.filter(x => !ORBITING.has(x.system.bodyType))) placeStatic(b, g0, ...zoneR[zoneOf(b)], 130);
  const outer = zoneR.outerReaches[1];

  for (const gr of groups.slice(1)) {
    const mine = top.filter(b => groupOf(b.system.parentId) === gr);
    const compStarR = gr.stars.length
      ? Math.max(...gr.stars.map(s0 => Math.round(starClearance(s0) * 0.50)), 34)
      : 34;
    let c2 = compStarR, prev = 0;
    const compOrbits = [];
    ringSort(mine.filter(b => ORBITING.has(b.system.bodyType))).forEach((b, i) => {
      const f = foot(b) * 0.55;
      const r = c2 + (i ? prev : 4) + f + (i ? 6 : 0);
      prev = f; c2 = r;
      const a0 = finiteOpt(b.system.orbitAngle);
      const rec = { b, r, main: b.id === mainId };
      if (a0 !== null) rec.a0 = a0;
      compOrbits.push(rec);
    });
    const compSpan = c2 + prev + 40;
    const rad = outer + 95 + compSpan;
    gr.c = [CX + Math.cos(gr.ang * Math.PI / 180) * rad, CY + Math.sin(gr.ang * Math.PI / 180) * rad];
    for (const rec of compOrbits) {
      if (rec.b.system.bodyType === "asteroidBelt") belts.push({ ...rec, gr });
      else gr.orbits.push(attachMoons(rec));
    }
    for (const b of mine.filter(x => !ORBITING.has(x.system.bodyType))) placeStatic(b, gr, 30, c2 + prev + 30, 40);
    gr.ext = rad + compSpan + 20;
  }

  const mvR = outer + 46;
  const ma = (rng(hashStr(actor.id + "mv"))() * 0.5 + 0.15) * Math.PI * 2;
  const mandeville = { x: CX + Math.cos(ma) * mvR, y: CY + Math.sin(ma) * mvR };
  const ext = Math.max(mvR + 60, ...groups.slice(1).map(g => g.ext || 0));
  const systemZones = visibleSystemZones(actor, isGM);
  return { groups, statics, belts, mandeville, byId, bodies, mainId, zoneR, ext, systemZones, hasStar: stars.length > 0 };
}

/** Главные миры системы: заселённые тела (для досье системы и карты). */
export function keyWorlds(actor, isGM) {
  return actor.items.filter(i => i.type === "celestialBody" && !isStar(i) && (isGM || i.system.scouted)
    && (i.system.population?.size || i.system.worldClass) && !masked(i, isGM));
}

/** Можно ли достраивать: звезда есть, прочих тел не больше одного. */
export function canComplete(actor) {
  const bodies = actor?.items?.filter(i => i.type === "celestialBody") || [];
  return bodies.some(isStar) && bodies.filter(b => !isStar(b)).length <= 1;
}

/** Достроить звёздную систему вокруг существующей звезды (только ГМ). */
export async function completeSystem(actor, { quiet = false } = {}) {
  if (!game.user.isGM || actor?.type !== "starSystem") return 0;
  const bodies = actor.items.filter(i => i.type === "celestialBody");
  const star = bodies.find(isStar);
  if (!star) { if (!quiet) ui.notifications.warn(`${actor.name}: нет звезды — сначала «Генератор» листа.`); return 0; }
  if (!canComplete(actor)) { if (!quiet) ui.notifications.info(`${actor.name}: система уже заполнена.`); return 0; }
  const main = bodies.find(b => !isStar(b)) || null;
  const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const plan = completeSystemPlan({
    inhabitants: actor.system.inhabitants || [], starClass: star.system.starClass, starId: star.id,
    main: main ? { id: main.id, name: main.name, system: main.toObject().system } : null,
    avoid: worldNames(), features: actor.system.systemFeatures || [],
    known: (actor.ownership?.default ?? 0) >= L.OBSERVER,
    key: !!findSystemFlagAcrossAtlases(game.settings.get("warhammer-dbc", "sectorAtlas"), actor.id)?.key
  });
  const existingZones = Array.isArray(actor.system.systemZones) ? actor.system.systemZones : [];
  await actor.update({
    "system.starConfig": STAR_CONFIGS[plan.config] || actor.system.starConfig || "",
    "system.systemFeatures": [...new Set([...(actor.system.systemFeatures || []), ...plan.features])],
    ...(!existingZones.length && plan.systemZones?.length ? { "system.systemZones": plan.systemZones } : {})
  });
  await star.update(plan.starPatch);
  if (main && plan.mainPatch) await main.update(plan.mainPatch);
  if (plan.create.length) await actor.createEmbeddedDocuments("Item", plan.create, { keepId: true });
  if (!quiet) ui.notifications.info(`${actor.name}: добавлено тел — ${plan.create.length}.`);
  return plan.create.length;
}
