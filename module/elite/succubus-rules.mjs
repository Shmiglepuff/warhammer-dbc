// Суккуб, «Аэльдари. Ответвления», §§45–49, 57–60, 72–75.
// Общая часть без импорта движка атаки и листов. Ссылки на цели — UUID акторов,
// на вход в базовый контакт — UUID конкретного токена.
import { NS } from "../helpers/html.mjs";
const names = new Map([
  ["storm of blades", "stance"], ["шторм клинков", "stance"],
  ["prerogative of strike", "counter"], ["прерогатива удара", "counter"],
  ["leader of brides of death", "leader"], ["предводительница невест смерти", "leader"],
  ["show-off", "show"], ["рисовка", "show"],
  ["gladiators of commoragh", "wych"], ["гладиаторы комморага", "wych"], ["гладиаторы комморрага", "wych"]
]);
export function succubusKey(item) {
  if (!item || item.system?.disabled || !["trait","talent"].includes(item.type)) return;
  for (const part of String(item.name || "").toLowerCase().replace(/[–—−]/g, "-").split("/")) {
    const key = names.get(part.trim());
    if (key && (item.type === "trait") === ["stance","wych"].includes(key)) return key;
  }
}
export const ruleOf = (actor, key) => Array.from(actor?.items?.values?.() ?? actor?.items ?? []).find(i => succubusKey(i) === key);
export const dataOf = (actor, key) => actor?.flags?.[NS]?.[key];
export const now = () => globalThis.game?.combat?.started ? game.combat : null;
export const sameRound = (state, combat = now()) => !!combat && state?.combat === combat.id && state.round === combat.round;
export const meleeWeapon = i => i?.type === "weapon" && !!i.system?.equipped
  && ["melee", "thrown"].includes(i.system.weaponClass) && i.system.weaponType !== "grenade";

export function pairedWeapons(actor) {
  const weapons = Array.from(actor?.items?.values?.() ?? actor?.items ?? []).filter(meleeWeapon);
  const hands = [dataOf(actor, "hudMainHand"), dataOf(actor, "hudOffHand")].filter(Boolean);
  return weapons.filter(w => weapons.some(other => w !== other && w.system.weaponType
    && other.system.weaponType === w.system.weaponType && hands.every(id => [w.id,other.id].includes(id))));
}

// Базы касаются, если расстояние между их границами равно нулю.
// Используем габариты токенов, включая увеличенные базы, а не досягаемость оружия.
export function basesTouch(a, b, size = a?.parent?.grid?.size) {
  if (!a || !b || a.id === b.id || a.parent !== b.parent || !(size > 0) || (a.elevation || 0) !== (b.elevation || 0)) return false;
  const dx = Math.max(a.x - b.x - b.width * size, b.x - a.x - a.width * size);
  const dy = Math.max(a.y - b.y - b.height * size, b.y - a.y - a.height * size);
  return Math.abs(Math.max(dx,dy)) <= 1;
}

export function currentShow(actor, combat = now()) {
  const data = dataOf(actor,"succubusShow");
  if (!combat || !data || data.combat !== combat.id || !ruleOf(actor,"show")) return;
  const elapsed = combat.round - data.round;
  if (elapsed < 0 || elapsed > 1) return;
  const index = combat.turns?.findIndex(c => c.id === data.source);
  if (elapsed === 1 && (index == null || index < 0 || combat.turn >= index)) return;
  return data;
}

export function showOffSuppresses(actor, combat = now()) {
  if (!combat || !actor?.uuid) return false;
  return [...(combat.combatants ?? [])].some(c => currentShow(c.actor,combat)?.failed?.includes(actor.uuid));
}

export function recentMelee(actor, combat, targets) {
  const old = dataOf(actor, "succubusMelee");
  const rounds = old?.combat === combat.id ? old.rounds.filter(r => r.round >= combat.round - 1 && r.round <= combat.round) : [];
  const previous = rounds.filter(r => r.round !== combat.round);
  const current = rounds.find(r => r.round === combat.round)?.targets || [];
  return { combat:combat.id, rounds:[...previous, {round:combat.round, targets:[...new Set([...current, ...targets])]}] };
}

// Один источник может дать оба бонуса. Дубли отрядов и одинаковые таланты
// разных командиров не умножают один и тот же эффект.
export function brideBonus(sources, target, joint, combat = now()) {
  let aimed = 0, display = 0;
  for (const {commander, presence} of sources) {
    if (joint && presence) {
      const history = dataOf(commander,"succubusMelee");
      const marked = target && combat && history?.combat === combat.id
        && history.rounds.some(r => r.round === combat.round - 1 && r.targets.includes(target.uuid));
      aimed = Math.max(aimed, marked ? 40 : 20);
    }
    if (target && currentShow(commander,combat)?.failed?.includes(target.uuid))
      display = Math.max(display, Number(commander.system?.characteristics?.inf?.bonus) || 0);
  }
  return { aimed, display, total: aimed + display };
}

export function counterCost(actor, enemy, free, combat = now()) {
  if (!combat || !enemy?.uuid) return null;
  const state = dataOf(actor, "succubusCounters");
  const normal = dataOf(actor, "counterAttackUsed");
  if (sameRound(state,combat) && state.targets.includes(enemy.uuid)) return null;
  if (!free && normal?.target === enemy.uuid) return null;
  return free ? 0 : 1;
}
export function stancePayment(budget, refund = false) {
  const v = refund ? 1 : -1;
  if (!budget || (!refund && (budget.ap < 1 || budget.react < 1 || !(budget.typed?.base > 0)))) return null;
  const typed = { ...budget.typed, base:budget.typed.base + v };
  return { ap:Math.min(budget.apMax,budget.ap + v), typed };
}
export const followUpStrike = (mode, hit) => mode === "charge" && hit?.hit && hit.deg >= 6;
