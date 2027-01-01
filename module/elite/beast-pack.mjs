import { computeTokenDistanceMeters, unitToMetersFactor } from "../combat/tactical-geometry.mjs";
import { ns, sameActor, mastersPresent, hasMaster, ownsBeast, beastScope as scope } from "./beast-context.mjs";
import { isPackHunter } from "./beast-rules.mjs";

export { scope };
const tokens = () => globalThis.canvas?.tokens?.placeables ?? [];
const tokenId = token => token?.document?.uuid || token?.uuid;
const local = token => token?.object || token;
export function actorToken(actor) {
  const candidates = tokens().filter(t => sameActor(actor, t.actor));
  return candidates.find(t => t.controlled) || (candidates.length === 1 ? candidates[0] : null);
}
export function distance(a,b) {
  const grid = globalThis.canvas?.scene?.grid;
  if (!a || !b || !grid) return null;
  const flat = computeTokenDistanceMeters(a,b,{gridDistance:grid.distance, gridSize:grid.size, units:grid.units});
  const height = (Number(a.document?.elevation || 0) - Number(b.document?.elevation || 0)) * unitToMetersFactor(grid.units);
  return flat === null ? null : Math.hypot(flat,height);
}

const hunter = actor => Array.from(actor?.items ?? []).some(isPackHunter);
const attacks = token => token?.document?.flags?.[ns]?.beastHunt ?? [];
function sees(first, target) {
  if (!first || !target || !hunter(first.actor) || first.actor?.system?.conditions?.blinded
    || first.actor?.system?.conditions?.dead || target.document?.hidden) return false;
  const los = first.vision?.los;
  if (first.document?.sight?.enabled && los?.contains && !los.contains(target.center.x,target.center.y)) return false;
  const backend = globalThis.CONFIG?.Canvas?.polygonBackends?.sight;
  return !backend?.testCollision?.(first.center, target.center, { type:"sight", mode:"any" });
}

// Каждая стая хранит метку на участвовавших токенах. Метка первого
// нападавшего задаёт срок серии, даже если он атакует ещё раз.
export function huntState(attacker, target) {
  const id = tokenId(target);
  const records = [];
  if (!attacker || !id) return { bonus: 0 };
  for (const token of tokens()) {
    if (token.document.disposition !== attacker.document.disposition) continue;
    const record = attacks(token).find(r => r.scope === scope() && r.target === id);
    if (record && hunter(token.actor)) records.push({ token, record });
  }
  const first = records.find(r => r.record.first === tokenId(r.token));
  if (!first || !sees(first.token, target)) return { bonus: 0 };
  const n = records.filter(r => r.record.series === first.record.series && tokenId(r.token) !== tokenId(attacker)).length;
  return { bonus: Math.min(20,5*n), series: first.record.series, first: first.record.first };
}
export function beastAttack(actor, targets = []) {
  const list = Array.from(targets, local);
  const owners = mastersPresent(actor);
  if (list.some(t => hasMaster(t.actor) && ownsBeast(t.actor, actor))) return {blocked:"Зверь не может атаковать своего Укротителя."};
  if (owners.some(owner => controlledByPsyker(owner, actor))) return {blocked:"Под контролем разума зверь Укротителя бездействует."};
  if (!hunter(actor) || !list.length) return {bonus:0};
  const source = actorToken(actor);
  // Один общий бросок не должен повышать порог против непомеченной цели.
  return {pack:!!source, bonus:Math.min(...list.map(t => huntState(source, t).bonus))};
}
export function controlledByPsyker(owner, actor) {
  const marked = owner?.flags?.[ns]?.beastControlled || [];
  const c = actor?.system?.conditions;
  return !!(c?.mindControlled || c?.dominated || marked.some(r => r.uuid === actor.uuid && r.scope === scope()));
}

export async function recordPackAttack(actor, targets) {
  const source = actorToken(actor);
  if (!source?.document?.isOwner || !hunter(actor)) return;
  let records = attacks(source).filter(r => r.scope === scope() && tokens().some(t => tokenId(t) === r.target));
  for (const target of Array.from(targets,local)) {
    const id = tokenId(target);
    if (!id || id === tokenId(source)) continue;
    const state = huntState(source, target);
    if (!state.series && !sees(source,target)) continue;
    records = records.filter(r => r.target !== id);
    records.push({target:id,scope:scope(), first:state.first || tokenId(source),
      series:state.series || foundry.utils.randomID()});
  }
  await source.document.setFlag(ns,"beastHunt",records);
}

export async function clearLostSight() {
  const g = globalThis.game;
  if (g?.users) {
    const gm = g.users.activeGM;
    if (gm && gm !== g.user) return;
    if (!gm && g.user && !g.user.isGM) {
      const online = Array.from(g.users).filter(u => u?.active).map(u => String(u.id || "")).filter(Boolean).sort();
      if (online.length && online[0] !== g.user.id) return;
    }
  }
  const all = tokens();
  const hunters = all.filter(t => attacks(t).length > 0 && t.document?.isOwner);
  if (!hunters.length) return;
  const byId = new Map(all.map(t => [tokenId(t), t]));
  const batchUpdates = [];
  const fallback = [];
  for (const first of hunters) {
    const old = attacks(first);
    const fid = tokenId(first);
    const next = old.filter(r => {
      const target = byId.get(r.target);
      return r.scope === scope() && target && (r.first !== fid || sees(first, target));
    });
    if (next.length !== old.length) {
      if (first.document?.id && globalThis.canvas?.scene?.updateEmbeddedDocuments) {
        batchUpdates.push({ _id: first.document.id, [`flags.${ns}.beastHunt`]: next });
      } else {
        fallback.push([first.document, next]);
      }
    }
  }
  if (batchUpdates.length) {
    await globalThis.canvas.scene.updateEmbeddedDocuments("Token", batchUpdates);
  }
  for (const [doc, next] of fallback) await doc.setFlag(ns, "beastHunt", next);
}
