import { getLinkedMinions, docMatchesUuid } from "../automation/apps/minions/links.mjs";
import { isBeastMinion, isDocDefeated } from "../automation/apps/minions/rules.mjs";
import { isBeastMaster, beastSpecies, beastPrerequisite } from "./beast-rules.mjs";
import { safeFromUuidSync } from "../helpers/utils.mjs";

export const ns = "warhammer-dbc";
export const beastScope = () => globalThis.game?.combat?.started ? game.combat.id : "scene:" + (globalThis.canvas?.scene?.id || "");
export const sameActor = (a,b) => !!a && !!b && (a === b || docMatchesUuid(a, b.uuid));
export const hasMaster = actor => Array.from(actor?.items ?? []).some(isBeastMaster);
export function subjugationRequirement(actor, item) {
  const text = String(item?.system?.requirement || item?.system?.req || "");
  if (!/^Подчинить\s+\d/i.test(text.trim())) return null;
  const name = item?.name;
  const key = /Unusual Animals|Необычные Звери/i.test(name) ? "unusual" : beastSpecies(name);
  if (!["hellspider","fiend","khymera","barghesi","unusual"].includes(key)) return null;
  const counts = { razorwing:0,hellspider:0,khymera:0,fiend:0,barghesi:0 };
  const seen = new Set();
  for (const link of getLinkedMinions(actor)) {
    const ref = safeFromUuidSync(link.uuid) || globalThis.game?.actors?.get?.(link.uuid.replace(/^Actor\./,""));
    const doc = ref?.actor || ref;
    if (!doc?.uuid || seen.has(doc.uuid) || !isBeastMinion(link,doc)) continue;
    seen.add(doc.uuid);
    const kind = beastSpecies(doc.name) || beastSpecies(link.alias);
    if (kind) ++counts[kind];
  }
  const have = key === "hellspider" ? "Бритвокрылы "+counts.razorwing
    : ["khymera","fiend"].includes(key) ? "Адские Пауки "+counts.hellspider
    : (key === "unusual" ? "Бхаргези "+counts.barghesi+", " : "") + "Когтистые Дьяволы "+counts.fiend+", Кхимеры "+counts.khymera;
  return {text,have,ok:beastPrerequisite(key, counts)};
}
export function ownsBeast(owner, actor) {
  return !!actor && !!owner && !sameActor(owner, actor)
    && getLinkedMinions(owner).some(l => docMatchesUuid(actor, l.uuid) && isBeastMinion(l, actor));
}
export function mastersPresent(beast) {
  const combat = globalThis.game?.combat;
  const candidates = combat?.started ? Array.from(combat.combatants ?? []).filter(c => !c.defeated)
    : (globalThis.canvas?.tokens?.placeables ?? []);
  return Array.from(new Set(candidates.map(c => c.actor))).filter(actor =>
    actor && !isDocDefeated(actor) && ownsBeast(actor, beast) && hasMaster(actor));
}

export function beastMorale(actor, result, ctx = {}) {
  if (!actor || ctx.kind !== "morale" || !mastersPresent(actor).length) return result;
  result.beastMaster = true;
  if (ctx.supernatural) {
    result.moraleBonus += 30;
    result.moraleSources.push("Мастер Зверей +30 против сверхъестественного источника");
  } else {
    result.moraleAutoPass = true;
    result.moraleSources.push("Мастер Зверей · земной источник");
  }
  return result;
}

export function supernaturalSource(actor) {
  return ["demon","daemon","demonPrince"].includes(actor?.type)
    || Array.from(actor?.items ?? []).some(i => i.type === "trait" && !i.system?.disabled
      && /^(?:Daemonic\b|Демонический(?:\s|$)|Warp Predator|Варп-Хищник)/i.test(i.name));
}

// Привязка хранится у владельца в том же списке, которым управляет
// действие «Контроль разума». Повторная проверка не выключает эффект.
export async function beastMindControl(beast) {
  let applied = false;
  for (const owner of mastersPresent(beast)) {
    if (!owner.isOwner) continue;
    const link = getLinkedMinions(owner).find(l => docMatchesUuid(beast,l.uuid));
    if (!link) continue;
    const scope = beastScope();
    const saved = owner.flags?.[ns]?.beastControlled || [];
    if (!saved.some(r => r.uuid === beast.uuid && r.scope === scope)) {
      await owner.setFlag(ns,"beastControlled",[
        ...saved.filter(r => r.scope === scope),{scope,uuid:beast.uuid,link:link.uuid}
      ]);
    }
    applied = true;
  }
  return applied;
}
