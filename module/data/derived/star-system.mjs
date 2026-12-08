// module/data/derived/star-system.mjs

/** Сводка звёздной системы: подсчёт тел по типам и ресурсам. */
export function prepareStarSystemData(actor, system = actor.system) {
  const bodies = [...(actor?.items || [])].filter(i => i.type === "celestialBody");
  const counts = {};
  const RES_KEYS = ["ore", "promethium", "adamantium", "phlogiston", "organics",
    "plasteel", "weapons", "tech", "provisions", "manpower", "archeotech", "xenotech", "heretek"];
  const res = {};
  for (const k of RES_KEYS) res[k] = 0;
  let habitable = 0, stars = 0;
  for (const b of bodies) {
    const t = b.system.bodyType || "other";
    counts[t] = (counts[t] || 0) + 1;
    if (t === "star") stars++;
    const r = b.system.resources || {};
    const bonus = {};
    for (const imp of (b.system.improvements || [])) {
      for (const k in (imp.res || {})) {
        if (imp.cat === "military" && k === "weapons") continue;
        bonus[k] = (bonus[k] || 0) + Number(imp.res[k] || 0);
      }
    }
    for (const k of RES_KEYS) res[k] += (Number(r[k]) || 0) + (Number(bonus[k]) || 0);
    const h = b.system.habitability;
    if (h && h !== "inhospitable") habitable++;
  }
  system.derived = { total: bodies.length, counts, stars, habitable, resources: res };
}
