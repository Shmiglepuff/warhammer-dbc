// module/combat/initiative.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Инициатива DoomBC (стр. 32, таланты стр. 60-110) — считается сама.
//   1d10 + лучший из бонусов: A.b; I.b (Combat Formation); P.b (Combat Sense)
//   + модификаторы (Paranoia +2, Combat Formation +1, трейты, поле листа)
//   + Fastest Hand: только ножи/пистолеты — +WS.b / +BS.b;
//   Lightning Reflexes — 2d10, берётся больший; ничья — выше A (дробная часть).
//   Орда — A.b существ; техника — Инициатива водителя (командира, стрелка).
//  Автоброс: кто попал в бой — сразу бросает (NPC без игроков — скрытно для ГМа),
//  на старте боя добрасываются пропущенные. Отключается настройкой мира.
// ─────────────────────────────────────────────────────────────────────────────
import { ownedTalents } from "../constants/talent-mechanics.mjs";
import { hasElite } from "../helpers/elites.mjs";
import { getAstartesHouseruleMods } from "../helpers/houserules.mjs";
import { safeUuidSync } from "../helpers/actor-resolve.mjs";
import { actorItemsArray } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";

const SYS = "warhammer-dbc";
const SETTING = "autoInitiative";
const isKnife = (w) => /(^|;)\s*Нож/.test(String(w.system?.special || "")) || /Нож|Кинжал|Knife|Dagger/i.test(w.name);
const isPistol = (w) => w.system?.weaponClass === "pistol";

const ELDAR_INIT_RACES = new Set(["azuriane", "drukhari", "ynnari", "harlequin", "exodite"]);
const ELDAR_INIT_TRAIT_RE = /Eldarten|Эльдартен|Эльдарское Тело|Druchiiten|Друкхиитен|Друкхарийское Тело|Oteshii|Отешии|Серые Люди/i;
const LIGHTNING_REFLEXES_RE = /Lightning Reflexes|Молниеносные Рефлексы/i;

/** Проверить наличие тройного броска Инициативы Аэльдари (Eldarten / Druchiiten / Oteshii). */
export function hasEldarTripleInit(actor) {
  if (!actor) return false;
  const sys = actor.system || {};
  if (ELDAR_INIT_RACES.has(sys.race)) return true;
  if (sys.subrace === "grayman") return true;
  return actorItemsArray(actor).some(i => i?.type === "trait" && ELDAR_INIT_TRAIT_RE.test(String(i.name || "")));
}

/**
 * Формула кубов Инициативы актора:
 *  • Аэльдари (Eldarten/Druchiiten/Oteshii) + Lightning Reflexes → 4d10kh
 *  • Аэльдари (Eldarten/Druchiiten/Oteshii)                     → 3d10kh
 *  • Прочие + Lightning Reflexes                                → 2d10kh
 *  • Прочие                                                     → 1d10
 */
export function initiativeDiceFormula(actor) {
  if (!actor || actor.type === "ship" || actor.type === "horde") return "1d10";
  if (actor.type === "vehicle") {
    const op = vehicleOperator(actor);
    return op ? initiativeDiceFormula(op) : "1d10";
  }
  const tal = ownedTalents(actor);
  const lr = tal.has("Lightning Reflexes")
    || actorItemsArray(actor).some(i => i?.type === "talent" && LIGHTNING_REFLEXES_RE.test(String(i.name || "")));
  if (hasEldarTripleInit(actor)) return lr ? "4d10kh" : "3d10kh";
  return lr ? "2d10kh" : "1d10";
}

/** Кто «ведёт» технику в бою (пилот → мехвод → командир → стрелок). */
function vehicleOperator(actor) {
  const crew = Array.isArray(actor.system?.stations) ? actor.system.stations : [];
  const seat = ["pilot", "driver", "commander", "gunner"].map(r => crew.find(s => s.role === r && s.uuid)).find(Boolean);
  if (!seat) return null;
  const doc = safeUuidSync(seat.uuid);
  const op = doc?.actor ?? doc;
  return op && op !== actor ? op : null;
}

/** Вычисляет дельту Инициативы от активных ActiveEffect (`wda.init` / `system.initiative`). */
function _aeInitDelta(actor, baseInit) {
  if (Number.isFinite(Number(actor?.system?.wda?.aeInit))) {
    return Number(actor.system.wda.aeInit);
  }
  const effects = typeof actor?.allApplicableEffects === "function"
    ? actor.allApplicableEffects()
    : actor?.effects;
  if (!effects) return 0;
  const list = Array.isArray(effects) ? effects : (Array.isArray(effects.contents) ? effects.contents : [...effects]);
  if (!list.length) return 0;

  const sustainedNames = new Set();
  for (const it of (actor.items ?? [])) {
    const isSustPsy = it?.type === "psychicPower" && it.system?.isSustained;
    const isSustTech = it?.type === "techPower" && (it.system?.sustained || it.system?.miracleType === "passive");
    if ((isSustPsy || isSustTech) && (it.system?.effects?.targetScope || "self") !== "enemies") {
      if (it.name) sustainedNames.add(String(it.name));
    }
  }

  const changes = [];
  let seq = 0;
  const legacyMap = { 0: "custom", 1: "multiply", 2: "add", 3: "downgrade", 4: "upgrade", 5: "override" };
  const prioMap = { custom: 0, multiply: 10, add: 20, subtract: 20, downgrade: 30, upgrade: 40, override: 50 };
  for (const ef of list) {
    if (!ef || ef.disabled === true || ef.isSuppressed === true) continue;
    const peName = ef.flags?.[SYS]?.psyEffect?.powerName;
    if (peName && sustainedNames.has(String(peName))) continue;
    const rawChanges = Array.isArray(ef.system?.changes)
      ? ef.system.changes
      : (Array.isArray(ef.changes) ? ef.changes : []);
    for (const ch of rawChanges) {
      const key = typeof ch?.key === "string" ? ch.key.trim() : "";
      if (key !== "wda.init" && key !== "system.initiative") continue;
      const val = Number(ch.value);
      if (!Number.isFinite(val)) continue;
      const mode = (typeof ch.type === "string" && ch.type.trim())
        ? ch.type.trim().toLowerCase()
        : (legacyMap[Number(ch.mode)] ?? "add");
      if (!mode || mode === "custom") continue;
      const priority = Number.isFinite(Number(ch.priority)) ? Number(ch.priority) : (prioMap[mode] ?? 20);
      changes.push({ mode, value: val, priority, seq: seq++ });
    }
  }
  if (!changes.length) return 0;
  changes.sort((a, b) => (a.priority - b.priority) || (a.seq - b.seq));

  let cur = Number(baseInit) || 0;
  for (const ch of changes) {
    if (ch.mode === "add") cur += ch.value;
    else if (ch.mode === "subtract") cur -= ch.value;
    else if (ch.mode === "multiply") cur *= ch.value;
    else if (ch.mode === "downgrade") cur = Math.min(cur, ch.value);
    else if (ch.mode === "upgrade") cur = Math.max(cur, ch.value);
    else if (ch.mode === "override") cur = ch.value;
  }
  return Math.round(cur) - (Number(baseInit) || 0);
}

/** Состав броска Инициативы: { dice, bonus, tie, parts[] } (null — по ядру). */
export function initiativePlan(actor) {
  if (!actor) return null;
  if (actor.type === "starSystem") return null;
  // Пустотный корабль (Книга Пустоты v.2): 1d10 + бонус Обнаружения (DT).
  if (actor.type === "ship") {
    const dt = Number(actor.system?.derived?.dt ?? actor.system?.derived?.chars?.detection ?? actor.system?.detection) || 0;
    const dtBonus = Math.floor(Math.max(0, dt) / 10);
    return { dice: "1d10", bonus: dtBonus, tie: Math.min(999, Math.max(0, dt)) / 1000, tieLabel: "DT", parts: [`DT ${dt} (бонус +${dtBonus})`] };
  }
  if (actor.type === "vehicle") {
    const op = vehicleOperator(actor);
    if (!op) {
      const der = actor.system?.derived || {};
      if (der.autonomous && der.autonomousBS > 0) {
        const ab = Math.floor(der.autonomousBS / 10);
        return { dice: "1d10", bonus: ab, tie: Math.min(999, Math.max(0, der.autonomousBS)) / 1000, tieLabel: "BS", parts: [`Автопилот (BS ${der.autonomousBS} → +${ab})`] };
      }
      return { dice: "1d10", bonus: 0, tie: 0, tieLabel: "A", parts: ["без экипажа — только 1d10"] };
    }
    const p = initiativePlan(op);
    return p ? { ...p, parts: [`по ${esc(op.name)}`, ...p.parts] } : null;
  }
  const ch = actor.system?.characteristics || {};
  const b = (k) => Number(ch[k]?.bonus) || 0;
  // Дробная часть /1000 гарантирует, что при Ag ≥ 100 тайбрейк не переполняет целую часть Инициативы.
  const tie = Math.min(999, Math.max(0, Number(ch.ag?.total) || 0)) / 1000;
  if (actor.type === "horde") return { dice: "1d10", bonus: b("ag"), tie, parts: [`A.b ${b("ag")}`] };

  const tal = ownedTalents(actor);
  const has = (en) => tal.has(en);
  // Лучший бонус характеристики.
  let best = { k: "A", v: b("ag") };
  if (has("Combat Formation") && b("int") > best.v) best = { k: "I", v: b("int"), why: "Combat Formation" };
  if (has("Combat Sense") && b("per") > best.v) best = { k: "P", v: b("per"), why: "Combat Sense" };
  const parts = [`${best.k}.b ${best.v}${best.why ? ` (${best.why})` : ""}`];
  // Талант/трейт-модификаторы (Paranoia, Combat Formation…) и особенности силовой брони уже собраны листом (без двойного счёта).
  const tmod = Number(actor.system?.talentInitMod) || 0;
  const paInit = Number(actor.system?.powerArmour?.initMod) || 0;
  const pureTmod = tmod - paInit;
  if (pureTmod) parts.push(`таланты ${pureTmod >= 0 ? "+" : ""}${pureTmod}`);
  if (paInit) parts.push(`силовая броня ${paInit >= 0 ? "+" : ""}${paInit}`);
  const fieldMod = Number(actor.system?.initiativeMod) || 0;
  if (fieldMod) parts.push(`модиф. ${fieldMod >= 0 ? "+" : ""}${fieldMod}`);
  // Fastest Hand: только ножи и/или пистолеты в руках.
  let fast = 0;
  if (has("Fastest Hand")) {
    const eq = actorItemsArray(actor).filter(i => i.type === "weapon" && i.system?.equipped);
    if (eq.length && eq.every(w => isKnife(w) || isPistol(w))) {
      fast = Math.max(eq.some(isKnife) ? b("ws") : 0, eq.some(isPistol) ? b("bs") : 0);
      if (fast) parts.push(`Fastest Hand +${fast}`);
    }
  }
  const dice = initiativeDiceFormula(actor);
  if (dice === "4d10kh") parts.unshift("Аэльдари + Lightning Reflexes: 4d10, лучший");
  else if (dice === "3d10kh") parts.unshift("Аэльдари (Eldarten/Druchiiten/Oteshii): 3d10, лучший");
  else if (dice === "2d10kh") parts.unshift("Lightning Reflexes: 2d10, больший");
  // Арлекин — Мириада Масок: Маска Света даёт +1 к Инициативе (не складывается с talentInitMod).
  const isHarlequinMaskHost = actor.system?.race === "harlequin"
    || (actor.system?.race === "ynnari" && actor.system?.ynnariPast === "harlequin")
    || actorItemsArray(actor).some(i => i?.type === "trait" && /Myriad Masks|Мириада Масок/i.test(String(i.name || "")));
  const maskInit = Number(actor.system?.harlequinMaskPassive?.initMod)
    || ((isHarlequinMaskHost && actor.system?.harlequinRoleMask === "light") ? 1 : 0);
  if (maskInit) parts.push(`Маска Света +${maskInit}`);
  // Liber Noctis: Повелитель Когтя — +2 к Инициативе при названной Добыче.
  const claw = actor.getFlag?.(SYS, "nlClaw");
  const clawInit = (hasElite(actor, "Повелитель Когтя") && claw?.prey) ? 2 : 0;
  if (clawInit) parts.push(`Повелитель Когтя (Добыча) +${clawInit}`);
  // Хоумрул Астартес: +4 к Инициативе.
  const hrInit = getAstartesHouseruleMods(actor).init || 0;
  if (hrInit) parts.push(`Астартес (хоумрул) +${hrInit}`);
  // Модификаторы ActiveEffect (`wda.init` / `system.initiative`, включая баффы психосил).
  const preAeInit = best.v + tmod + maskInit + fieldMod + fast + clawInit + hrInit;
  const aeInit = _aeInitDelta(actor, preAeInit);
  if (aeInit) parts.push(`эффекты ${aeInit >= 0 ? "+" : ""}${aeInit}`);
  return { dice, bonus: preAeInit + aeInit, tie, parts };
}

/** Участник боя с инициативой по правилам системы. */
const BaseCombatant = globalThis.Combatant ?? class {};
export class WhCombatant extends BaseCombatant {
  getInitiativeRoll(formula) {
    if (formula) return super.getInitiativeRoll(formula);
    const plan = initiativePlan(this.actor);
    if (!plan) return super.getInitiativeRoll(formula);
    const f = `${plan.dice} + ${plan.bonus} + ${plan.tie.toFixed(3)}`;
    return Roll.create(f, this.actor?.getRollData?.() ?? {});
  }
}

/** Бросить Инициативу участникам: игровым — открыто, NPC — для ГМа. */
export async function autoRollInitiative(combat, ids) {
  const need = ids.map(id => combat.combatants.get(id)).filter(c => c && c.initiative == null && c.actor);
  if (!need.length) return;
  const pcs = need.filter(c => c.hasPlayerOwner).map(c => c.id);
  const npcs = need.filter(c => !c.hasPlayerOwner).map(c => c.id);
  if (pcs.length) await combat.rollInitiative(pcs);
  if (npcs.length) {
    const isV14 = (globalThis.game?.release?.generation ?? 14) >= 14;
    await combat.rollInitiative(npcs, isV14 ? { messageMode: "gm" } : { messageOptions: { rollMode: "gmroll" } });
  }
}

let _initiativeRegistered = false;

export function registerInitiative() {
  if (_initiativeRegistered) return;
  _initiativeRegistered = true;
  CONFIG.Combatant.documentClass = WhCombatant;
  game.settings.register(SYS, SETTING, {
    name: "Автоброс Инициативы",
    hint: "Участник, добавленный в бой, сразу бросает Инициативу по правилам (A.b / I.b / P.b, Lightning Reflexes, Paranoia, Fastest Hand; техника — по водителю). NPC без игроков — скрытым броском для ГМа.",
    scope: "world", config: true, type: Boolean, default: true
  });

  // Добавили в бой — бросить (пачкой: токены обычно добавляют группой).
  const pending = new Map();
  Hooks.on("createCombatant", (cb) => {
    if (game.users.activeGM?.id !== game.user.id || !game.settings.get(SYS, SETTING)) return;
    const combat = cb.parent; if (!combat) return;
    const set = pending.get(combat.id) || { ids: new Set(), t: null };
    set.ids.add(cb.id); clearTimeout(set.t);
    set.t = setTimeout(() => {
      pending.delete(combat.id);
      if (game.combats?.has?.(combat.id)) {
        autoRollInitiative(combat, [...set.ids]).catch(err => console.warn("warhammer-dbc | autoRollInitiative:", err));
      }
    }, 250);
    pending.set(combat.id, set);
  });
  // Старт боя — добросить тех, кто остался без Инициативы.
  Hooks.on("combatStart", (combat) => {
    if (game.users.activeGM?.id !== game.user.id || !game.settings.get(SYS, SETTING)) return;
    autoRollInitiative(combat, combat.combatants.map(c => c.id));
  });

  // Карточка броска: из чего сложилась Инициатива.
  Hooks.on("preCreateChatMessage", (msg) => {
    if (!msg.getFlag("core", "initiativeRoll")) return;
    const sp = msg.speaker || {};
    const actor = (sp.scene && sp.token && game.scenes.get(sp.scene)?.tokens.get(sp.token)?.actor) || game.actors.get(sp.actor);
    const plan = initiativePlan(actor);
    if (!plan) return;
    const tieLbl = plan.tieLabel || "A";
    msg.updateSource({ flavor: `${msg.flavor || ""}<div class="wh-init-parts">${plan.parts.join(" · ")}${plan.tie ? ` · ничья — по ${tieLbl} (${Math.round(plan.tie * 1000)})` : ""}</div>` });
  });
}
