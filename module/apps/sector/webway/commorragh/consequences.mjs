// Derived effects are public only to the extent that their sources are visible.
// Recompute on the filtered graph so a hidden rift never outlines a secret road.
export const isConflict = e => e.kind === "siege" || e.kind === "uprising";

export function effectFields(row = {}, isNode = false) {
  const flag = {
    damage: Math.max(0, Math.min(100, Math.round(Number(row.damage) || 0))),
    rift: Boolean(row.rift),
    siege: Boolean(row.siege),
    uprising: Boolean(row.uprising)
  };
  if (isNode) {
    flag.conflictProgress = Math.max(0, Math.min(100, Math.round(Number(row.conflictProgress) || 0)));
    flag.attackerId = typeof row.attackerId === "string" ? row.attackerId.slice(0, 100) : "";
  }
  return flag;
}

/**
 * Source of truth on the GM side: active event IDs, never a subtractive counter.
 * A public archive has no GM events. Keep its already-filtered effects intact.
 */
export function applyConsequences(data, events = data.campaign?.events ?? []) {
  if (!events.some(e => e.kind === "dysjunction" || isConflict(e))) return data;
  const nodes = new Map(), hits = new Map();
  for (const n of data.nodes) {
    Object.assign(n, effectFields(undefined, true));
    nodes.set(n.id, n);
  }
  for (const event of events) {
    if (!event.active) continue;
    if (event.kind === "dysjunction") {
      for (const id of event.linkIds) hits.set(id, (hits.get(id) || 0) + 1);
    } else if (isConflict(event)) {
      const n = nodes.get(event.nodeId);
      if (!n) continue;
      n[event.kind] = true;
      n.conflictProgress = event.progress;
      n.attackerId = event.attackerId;
    }
  }
  for (const l of data.links) {
    Object.assign(l, effectFields());
    const a = nodes.get(l.fromId), b = nodes.get(l.toId);
    if (!a || !b) continue;
    l.siege = a.siege || b.siege;
    l.uprising = a.uprising || b.uprising;
    const count = hits.get(l.id);
    if (!count) continue;
    l.rift = true;
    l.damage = Math.min(100, 55 * count);
    for (const n of [a, b]) {
      n.rift = true;
      n.damage = Math.min(100, n.damage + 20 * count);
    }
  }
  return data;
}
