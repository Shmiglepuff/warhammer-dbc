// module/loyalists/actions/shared.mjs
// Общие примитивы действий элитных двигателей (Астропаты + Благословлённый).
import {
  actorItemsArray,
  applyChatMode,
  chatMode,
  healCriticalThenWoundsPatch,
  replaceFlag,
  unsoakableWoundDamagePatch
} from "../../helpers/utils.mjs";
import { gi } from "../../helpers/gi.mjs";
import { esc } from "../../helpers/html.mjs";
import { SKILL_RANKS } from "../../constants/characteristics.mjs";
import { SYS } from "../shared.mjs";

export const DialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2 || null;

export const itemsOf = actorItemsArray;
export const hasTalent = (actor, rx) => actorItemsArray(actor).some(i => i?.type === "talent" && rx.test(String(i.name || "")));
export const charTotal = (actor, k) => Number(actor?.system?.characteristics?.[k]?.total) || 0;
export const charBonus = (actor, k) => {
  const c = actor?.system?.characteristics?.[k];
  if (c?.bonus !== undefined && c?.bonus !== null && Number.isFinite(Number(c.bonus))) return Math.max(0, Number(c.bonus));
  return Math.max(0, Math.floor((Number(c?.total) || 0) / 10));
};
export const bprOf = (actor) => Math.max(1, Number(actor?.system?.psyker?.rating) || 1);
export const corOf = (actor) => Number(actor?.system?.corruption?.value) || 0;

/** Порог навыка (или группового навыка) с учётом ранга и характеристики. */
export function actorSkillThreshold(actor, skillKey, charKey, groupSpecRx = null) {
  if (groupSpecRx) {
    const grp = actor?.system?.groupSkills?.[skillKey];
    if (Array.isArray(grp)) {
      let best = null;
      for (const e of grp) {
        if (!groupSpecRx.test(String(e?.specialty || e?.name || ""))) continue;
        const tot = Number.isFinite(Number(e.total))
          ? Number(e.total)
          : charTotal(actor, e.char || charKey) + (SKILL_RANKS[e.rank]?.bonus ?? -20);
        if (best === null || tot > best) best = tot;
      }
      if (best !== null) return best;
    }
    return charTotal(actor, charKey) - 20;
  }
  const sk = actor?.system?.skills?.[skillKey];
  if (sk && Number.isFinite(Number(sk.total))) return Number(sk.total);
  const rankBonus = sk?.rank ? (SKILL_RANKS[sk.rank]?.bonus ?? -20) : -20;
  return charTotal(actor, charKey) + rankBonus;
}

const RANK_STEPS_ABOVE_0 = { untrained: 0, knows: 0, trained: 1, veteran: 2, expert: 3, master: 4 };
export function commandStepsAbove0(actor) {
  const r = String(actor?.system?.skills?.command?.rank || "untrained").toLowerCase();
  return RANK_STEPS_ABOVE_0[r] ?? 0;
}

export function firstTargetActor() {
  const targets = globalThis.game?.user?.targets;
  if (!targets) return null;
  for (const t of targets) {
    if (t?.actor) return { token: t, actor: t.actor };
  }
  return null;
}

export function allTargetActors() {
  const targets = globalThis.game?.user?.targets;
  const out = [];
  if (!targets) return out;
  for (const t of targets) {
    if (t?.actor) out.push({ token: t, actor: t.actor });
  }
  return out;
}

export function canEditActor(targetActor) {
  if (!targetActor) return false;
  if (globalThis.game?.user?.isGM) return true;
  return Boolean(targetActor.isOwner);
}

/** Добавить Усталость с проверкой порога без сознания (T.b + W.b). */
export async function addFatigue(actor, delta) {
  const cur = Number(actor?.system?.fatigue?.value) || 0;
  const max = Number(actor?.system?.fatigue?.max) || (charBonus(actor, "t") + charBonus(actor, "wp")) || 1;
  const next = Math.max(0, cur + delta);
  const upd = {
    "system.fatigue.value": next,
    "system.conditions.fatigued": next > 0,
    "system.conditions.fatiguedLevel": next
  };
  let collapsed = false;
  if (delta > 0 && next >= max) {
    upd["system.conditions.unconscious"] = true;
    collapsed = true;
  }
  await actor.update(upd);
  return { before: cur, after: next, max, collapsed };
}

/** Нанести непоглощаемый урон (сначала Раны, затем Крит). */
export async function applyUnsoakableDamage(targetActor, amount) {
  const dmg = Math.max(0, Number(amount) || 0);
  if (!dmg || !targetActor) return null;
  const res = unsoakableWoundDamagePatch(targetActor.system || {}, dmg);
  await targetActor.update(res.updates);
  return { prevV: res.prevValue, value: res.value, prevC: res.prevCritical, critical: res.critical };
}

/** Лечение Ран (сначала Крит, затем Раны до max) + снятие Кровотечения и Усталости за 1 update. */
export async function healWoundsAndBleed(targetActor, amount, { clearFatigue = 0 } = {}) {
  const h = healCriticalThenWoundsPatch(targetActor.system || {}, amount);
  const upd = { ...h.updates };
  const hadBleed = Boolean(targetActor.system?.conditions?.bleeding);
  if (hadBleed) upd["system.conditions.bleeding"] = false;
  let fatInfo = null;
  if (clearFatigue > 0) {
    const f = Number(targetActor.system?.fatigue?.value) || 0;
    if (f > 0) {
      const nf = Math.max(0, f - clearFatigue);
      upd["system.fatigue.value"] = nf;
      upd["system.conditions.fatigued"] = nf > 0;
      upd["system.conditions.fatiguedLevel"] = nf;
      fatInfo = { before: f, after: nf };
    }
  }
  if (Object.keys(upd).length) await targetActor.update(upd);
  return { w: h.prevWounds, nw: h.nextWounds, crit: h.prevCrit, nextCrit: h.nextCrit, hadBleed, fatInfo };
}

/**
 * Установить слот заряда (psy / atk / def / mentalDef) на указанном актёре.
 * Использует replaceFlag для защиты от ловушки глубокого слияния Foundry setFlag.
 */
export function buildChargeSlotMerge(prev, slot, patch, label, engineId) {
  const merged = prev ? { ...prev } : {};
  if (slot === "psy") {
    delete merged.psyEpr; delete merged.psyPhen; delete merged.psyTest;
    delete merged.sigilliteRuneStrike; delete merged.stackPsyEpr;
    delete merged.runeStrikeStacks; delete merged.runeStrikeSpent;
    delete merged.noWarpShockBelow75;
    Object.assign(merged, patch, { psyName: label, psyEngineId: engineId, name: label });
  } else if (slot === "atk") {
    delete merged.atkChar; delete merged.atkHit; delete merged.atkDmg; delete merged.atkPen; delete merged.atkDice;
    Object.assign(merged, patch, { atkName: label, atkEngineId: engineId });
    if (!merged.psyName) merged.name = label;
  } else if (slot === "def") {
    delete merged.def;
    Object.assign(merged, patch, { defName: label, defEngineId: engineId });
    if (!merged.psyName && !merged.atkName) merged.name = label;
  } else if (slot === "mentalDef") {
    delete merged.mentalDef; delete merged.mentalDefReroll;
    Object.assign(merged, patch, { mentalDefName: label, mentalDefEngineId: engineId });
    if (!merged.psyName && !merged.atkName && !merged.defName) merged.name = label;
  }
  return merged;
}

export async function setChargeSlot(targetActor, slot, patch, label, engineId) {
  const prev = targetActor.getFlag?.(SYS, "lengCharge") || null;
  const merged = buildChargeSlotMerge(prev, slot, patch, label, engineId);
  await replaceFlag(targetActor, SYS, "lengCharge", merged);
}

export async function rollD100(formula = "1d100") {
  return await new Roll(formula).evaluate();
}

export async function postEngineCard(actor, engine, title, lines, { rolls = [], subtitle = "", footer = "" } = {}) {
  if (typeof ChatMessage === "undefined") return;
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls,
    sound: rolls.length ? CONFIG?.sounds?.dice : undefined,
    content: `<div class="wh-roll-result wh-leng-card">
      <div class="roll-header">${gi(engine.icon)} ${esc(title)}</div>
      ${subtitle ? `<div class="roll-threshold">${subtitle}</div>` : ""}
      ${lines.map(l => `<div class="roll-outcome">${l}</div>`).join("")}
      ${footer ? `<div class="roll-threshold" style="opacity:.78">${footer}</div>` : ""}
    </div>`
  }, chatMode()));
}

export const getCombatUse = (actor, key) => Number(actor?.getFlag?.(SYS, "lengUses")?.[key]) || 0;

export async function incCombatUse(actor, key) {
  const cur = actor.getFlag?.(SYS, "lengUses") || {};
  const next = { ...cur, [key]: (Number(cur[key]) || 0) + 1 };
  await actor.setFlag(SYS, "lengUses", next);
  return next[key];
}
