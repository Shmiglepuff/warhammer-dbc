// «Гладиаторы Комморага». До проверки щита владелец выбирает только кубик и размер усиления.
import { inOwnerTurn } from "../helpers/document-turn.mjs";
import { safeUuidSync } from "../helpers/actor-resolve.mjs";
import { xenoFlag, xenoOwned, xenosItems, arenaPenalty } from "./xenos-passives.mjs";

const NS = "warhammer-dbc";
const stateKey = "flags." + NS + ".wychArena";
export const arenaRound = () => globalThis.game?.combat?.started ? game.combat.id + "/" + game.combat.round : "";

export function arenaDamage(roll, paid, drugs, faces = 10) {
  const valid = [roll, paid, drugs, faces].every(Number.isSafeInteger) && roll > 0 && roll <= faces;
  const spent = valid ? Math.max(0, Math.min(faces - roll, paid)) : 0;
  const healed = valid ? Math.max(0, Math.min(Math.floor(spent / 2), drugs)) : 0;
  return { spent, healed, penalty: healed ? -2 * healed : 0, result: roll + spent };
}

// Эти четыре записи раздела «Друкхари / Рукопашное / Примитивное»
// в каталоге имеют тип exotic. После переноса на лист путь папки теряется.
const arenaBlades = /^(?:Клинок Суккуба|Ядовитый Клинок|Клинок Сестринства|Клинок Шаимеша?)$/i;
export function arenaWeapon(item) {
  const s = item?.system;
  if (!s || item.type !== "weapon" || s.weaponType === "grenade" || /гранат[аы]?|grenade/i.test(item.name)) return false;
  // Часть старых гранат обозначена explosive. Общая аннотация «метательное/граната»
  // встречается и в описаниях обычных дротиков, поэтому учитываем также тип.
  if (s.weaponClass === "thrown") return !(s.weaponType === "explosive" && /гранат|grenade/i.test([s.special, s.description].join(" ")));
  return Boolean(s.drukhari && (s.weaponType === "primitive" || s.weaponProps?.some?.(p => p?.key === "primitive")
    || (s.weaponType === "exotic" && String(item.name).split("/").some(n => arenaBlades.test(n.trim())))
    || /Друкхари\s*\/\s*Рукопашное\s*\/\s*Примитивное/i.test(s.description || "")));
}

export function arenaDrugs(actor) {
  return xenosItems(actor).filter(i => i.type === "drug" && i.system?.activeEffect?.isActive
    && !i.system.activeEffect.isAfterEffect && (["narcotic","stimulant"].includes(i.system.drugCategory)
      || (i.system.drugCategory === "medicine" && /\bstimm?\b|стимулятор|стимм/i.test(i.name)))).length;
}

// Сохраняем итог активных кубиков выбранного броска с учётом уже применённых прибавок.
export function arenaRoll(actor, item, dice, total, extraExtreme = 0) {
  if (!dice.length || !actor?.uuid || !arenaWeapon(item) || !xenoOwned(actor, "arena").length) return null;
  return { id: actor.uuid + ":" + foundry.utils.randomID(), dice, total, extraExtreme, round: arenaRound() };
}

export function arenaChoices(actor, messages = globalThis.game?.messages?.contents ?? []) {
  const last = messages.findLast(msg => {
    const atk = xenoFlag(msg, "attack");
    return atk?.actorUuid === actor.uuid;
  });
  const attack = xenoFlag(last, "attack");
  const weapon = actor.items?.get?.(attack?.itemId);
  const res = xenoFlag(last, "resolution");
  if (!attack?.hit || !attack.arenaRolls || !arenaWeapon(weapon) || res?.applied) return [];
  const used = xenoFlag(actor, "wychArena")?.used ?? [];
  const options = [];
  for (const [index, hit] of attack.arenaRolls.entries()) {
    if (!hit || hit.round !== arenaRound() || used.includes(hit.id) || index < (res?.evaded || 0) || res?.appliedHits?.includes(index)) continue;
    for (const [n, die] of hit.dice.entries()) {
      if (die.roll >= die.faces) continue;
      options.push({ id:hit.id, messageId:last.id, weaponId:weapon.id, index, n, ...die, total:hit.total });
    }
  }
  return options;
}

export function arenaAttacker(hit) {
  if (typeof hit !== "string" || !/^(?:Actor|Scene)\.[a-zA-Z0-9.]+:[a-zA-Z0-9]{16}$/.test(hit)) return null;
  const actor = safeUuidSync(hit.split(":")[0]);
  return actor?.uuid && xenoFlag(actor, "wychArena")?.pending?.id === hit ? actor : null;
}

export function queueArena(actor, choice, paid) {
  return inOwnerTurn(actor, "wychArena", async () => {
    const pick = arenaChoices(actor).find(c => c.id === choice?.id && c.n === choice.n);
    if (!pick || !actor.isOwner || !xenoOwned(actor, "arena").length || !Number.isSafeInteger(paid) || paid < 1) return false;
    const cost = Math.min(paid, pick.faces - pick.roll);
    if (cost >= actor.system.wounds.value) return false;
    await actor.update({ [stateKey + ".pending"]: { id:pick.id, messageId:pick.messageId, n:pick.n, paid:cost } });
    return true;
  });
}

/** Заявка сверяется с исходной карточкой и владельцем. Из данных цели сумма не считывается. */
export function pendingArena(actor, damage, target) {
  const pending = xenoFlag(actor, "wychArena")?.pending;
  if (!actor?.isOwner || !pending || pending.id !== damage.arenaHit || !xenoOwned(actor, "arena").length) return null;
  const msg = globalThis.game?.messages?.get?.(pending.messageId);
  const attack = xenoFlag(msg, "attack");
  const hit = attack?.arenaRolls?.find(h => h?.id === pending.id);
  const die = hit?.dice?.[pending.n];
  const targets = xenoFlag(msg, "targets");
  const weapon = actor.items?.get?.(attack?.itemId);
  if (!die || hit.round !== arenaRound() || attack.actorUuid !== actor.uuid || !arenaWeapon(weapon)
      || damage.weaponName !== weapon.name || damage.rawDamage !== hit.total
      || (damage.attackerTokenUuid && attack.tokenUuid !== damage.attackerTokenUuid)
      || (targets?.length && !targets.some(uuid => safeUuidSync(uuid)?.actor?.uuid === target?.uuid))) return null;
  const r = arenaDamage(die.roll, pending.paid, arenaDrugs(actor), die.faces);
  if (!r.spent || r.spent >= actor.system.wounds.value) return null;
  return { ...r, ...die, id:hit.id, n:pending.n, extreme:!damage.extreme && r.result >= die.threshold, extraExtreme:hit.extraExtreme };
}

// Раны, штраф и погашение заявки меняются одним обновлением, в том числе у двух владельцев.
async function updateArena(actor, payment, id = "") {
  const changes = {};
  if (id) {
    const used = xenoFlag(actor, "wychArena")?.used || [];
    changes[stateKey + ".used"] = [...used.slice(-49), id];
    changes[stateKey + ".pending"] = null;
  }
  if (payment) {
    changes["system.wounds.value"] = actor.system.wounds.value - payment.spent + payment.healed;
    if (payment.healed) {
      changes[stateKey + ".penalty"] = arenaPenalty(actor) + payment.penalty;
      changes[stateKey + ".round"] = arenaRound();
      changes[stateKey + ".expires"] = (globalThis.game?.time?.worldTime || 0) + (globalThis.CONFIG?.time?.roundTime || 6);
    }
  }
  await actor.update(changes);
}

export function settleArena(actor, damage, target, preview, blocked) {
  return inOwnerTurn(actor, "wychArena", async () => {
    const live = pendingArena(actor, damage, target);
    if (!live || live.id !== preview.id || live.n !== preview.n || live.spent !== preview.spent) return null;
    await updateArena(actor, blocked ? null : live, live.id);
    return blocked ? null : live;
  });
}

/** У Орды нет шага проверки поля. Для техники вызывается после пустотного щита и дефлектора. */
export async function finishArenaHit(target, damage, blocked = false) {
  const actor = arenaAttacker(damage.arenaHit);
  const preview = actor && pendingArena(actor, damage, target);
  return preview && settleArena(actor, damage, target, preview, blocked);
}

export function arenaNote(paid) {
  return `Гладиаторы Комморага · d${paid.faces} ${paid.roll} → ${paid.result} · потеряно ${paid.spent} · восстановлено ${paid.healed} · штраф ${paid.penalty}`;
}

export function externalArena(actor, weapon, roll, paid, faces) {
  return inOwnerTurn(actor, "wychArena", async () => {
    if (!actor.isOwner || !xenoOwned(actor, "arena").length || !arenaWeapon(weapon) || !weapon.system.equipped
      || actor.items.get(weapon.id) !== weapon) return null;
    const result = arenaDamage(roll, paid, arenaDrugs(actor), faces);
    if (!result.spent || actor.system.wounds.value <= result.spent) return null;
    await updateArena(actor, result);
    return result;
  });
}
