import { modifier as aet } from "../../../constants/necrons/runtime.mjs";
import { xenosReactions } from "../../../elite/xenos-passives.mjs";
import { loyalReactions } from "../../../elite/loyal-passives.mjs";
// module/automation/combat/reactions/capacity.mjs
// Расчёт максимального типизированного пула Реакций актора на Раунд по правилам DoomBC
// (расы, Acrobatic Mastery / Eldarten, Step Aside, боевая стойка, Cruel Desire, ActiveEffect, Ярость).

import { elitePassives } from "../../../constants/elite-mechanics.mjs";
import {
  NS,
  getAutoFlag,
  actorItems,
  hasItemBySlugOrPattern,
  isDuplicateSustainedPsyEffect
} from "../../core/utils.mjs";
import {
  actorApplicableEffects,
  resolveFrenzyState
} from "../../core/actor-access.mjs";
import { getAstartesHouseruleMods } from "../../../helpers/houserules.mjs";
import { hasDanceOfDeath, hasLightShroud } from "../../../helpers/death-cult.mjs";

const FLAG_ELITE_REACTIONS = "eliteReactions";
const FLAG_EXTRA_REACTIONS = "extraReactions";

const ELDAR_EXTRA_REACT_RACES = new Set(["azuriane", "drukhari", "ynnari", "exodite"]);
const ELDAR_EXTRA_REACT_TRAIT_RE = /Eldarten|Эльдартен|Эльдарское Тело|Druchiiten|Друкхиитен|Друкхарийское Тело|Oteshii|Отешии|Серые Люди/i;
const ACROBATIC_MASTERY_RE = /Acrobatic Mastery|Акробатическое Мастерство/i;
const CRUEL_DESIRE_RE = /Cruel Desire|Жестокое Желание/i;
const COGNITION_OF_DANCE_RE = /Cognition of Dance|Познание Танца/i;

/** Проверить, активна ли на акторе Ярость (Frenzy). */
export function isFrenziedActor(actor) {
  return resolveFrenzyState(actor);
}

/** Проверить наличие таланта Battle Rage / Боевой Гнев (позволяет Парировать в Ярости). */
export function actorHasBattleRage(actor) {
  return hasItemBySlugOrPattern(actor, {
    slug: "battle-rage",
    pattern: /Battle\s*Rage|Боевой\s*Гнев|Боевая\s*Ярость/i,
    types: ["talent", "ability"]
  });
}

/** Проверка состояний, полностью блокирующих Реакции. */
export function isReactionBlockedByCondition(actor) {
  const c = actor?.system?.conditions || {};
  return Boolean(c.unconscious || c.stunned || c.helpless || c.stupor);
}

/** Извлечь дополнительные элитные/психические Реакции из флагов, поддерживаемых психосил и всех применимых ActiveEffect. */
export function readExtraReactionBonuses(actor) {
  const out = { base: 0, evadeOnly: 0, dodgeOnly: 0, parryOnly: 0 };
  const sources = [
    getAutoFlag(actor, FLAG_ELITE_REACTIONS),
    getAutoFlag(actor, FLAG_EXTRA_REACTIONS),
    actor?.system?.extraReactions
  ];
  for (const src of sources) {
    if (src == null) continue;
    if (typeof src === "number" && Number.isFinite(src)) {
      out.base += Math.max(0, Math.floor(src));
    } else if (typeof src === "object") {
      out.base += Math.max(0, Math.floor(Number(src.base) || 0));
      out.evadeOnly += Math.max(0, Math.floor(Number(src.evadeOnly) || 0));
      out.dodgeOnly += Math.max(0, Math.floor(Number(src.dodgeOnly) || 0));
      out.parryOnly += Math.max(0, Math.floor(Number(src.parryOnly) || 0));
    }
  }

  if (actor?.system?.psyExtraReactions !== undefined && actor?.system?.psyExtraReactions !== null) {
    out.base += Math.max(0, Math.floor(Number(actor.system.psyExtraReactions) || 0));
  } else {
    for (const item of actorItems(actor)) {
      if (item?.type !== "psychicPower" || !item.system?.isSustained) continue;
      if ((item.system?.effects?.targetScope || "self") === "enemies") continue;
      const exR = Math.max(0, Math.floor(Number(item.system?.effects?.extraReactions) || 0));
      if (exR > 0) out.base += exR;
    }
  }

  if (actor?.system?.techExtraReactions !== undefined && actor?.system?.techExtraReactions !== null) {
    out.base += Math.max(0, Math.floor(Number(actor.system.techExtraReactions) || 0));
  } else {
    for (const item of actorItems(actor)) {
      if (item?.type !== "techPower" || !(item.system?.sustained || item.system?.miracleType === "passive")) continue;
      if ((item.system?.effects?.targetScope || "self") === "enemies") continue;
      const exR = Math.max(0, Math.floor(Number(item.system?.effects?.extraReactions) || 0));
      if (exR > 0) out.base += exR;
    }
  }

  if (actor?.system?.wda?.aeReactions !== undefined && actor?.system?.wda?.aeReactions !== null) {
    out.base += Math.max(0, Math.floor(Number(actor.system.wda.aeReactions) || 0));
  } else {
    for (const ef of actorApplicableEffects(actor)) {
      if (!ef || ef.disabled === true || ef.isSuppressed === true) continue;
      if (isDuplicateSustainedPsyEffect(actor, ef)) continue;
      const changes = Array.isArray(ef.system?.changes)
        ? ef.system.changes
        : (Array.isArray(ef.changes) ? ef.changes : []);
      let fromChange = false;
      for (const ch of changes) {
        if (String(ch?.key || "").trim() !== "wda.reactions") continue;
        const val = Number(String(ch.value ?? "").trim().replace(/\u2212/g, "-"));
        if (Number.isFinite(val) && val > 0) {
          out.base += Math.floor(val);
          fromChange = true;
        }
      }
      if (!fromChange) {
        const peReact = Math.max(0, Math.floor(Number(ef.flags?.[NS]?.psyEffect?.extraReactions) || 0));
        if (peReact > 0) out.base += peReact;
      }
    }
  }

  return out;
}

/** Рассчитать детальный пул Реакций актора на Раунд по правилам DoomBC. */
export function calcDetailedReactions(actor) {
  if (!actor || aet(actor,"noReactions") || isReactionBlockedByCondition(actor)) {
    return { base: 0, evadeOnly: 0, dodgeOnly: 0, parryOnly: 0, painOnly: 0, total: 0, notes: [] };
  }

  const sys = actor.system || {};
  const items = actorItems(actor);

  const isTraitOrAbility = (i) => i?.type === "trait" || i?.type === "ability";
  const hasAcrobaticMastery = sys.race === "harlequin"
    || (sys.race === "ynnari" && sys.ynnariPast === "harlequin")
    || items.some(i => isTraitOrAbility(i) && ACROBATIC_MASTERY_RE.test(String(i.name || "")));
  const hasEldarExtraReact = !hasAcrobaticMastery && (
    ELDAR_EXTRA_REACT_RACES.has(sys.race)
    || sys.subrace === "grayman"
    || items.some(i => isTraitOrAbility(i) && ELDAR_EXTRA_REACT_TRAIT_RE.test(String(i.name || "")))
  );
  const racialReact = hasAcrobaticMastery ? 2 : (hasEldarExtraReact ? 1 : 0);

  const hasCruelDesire = hasItemBySlugOrPattern(actor, {
    slug: "cruel-desire",
    pattern: CRUEL_DESIRE_RE,
    types: ["talent", "ability"]
  });
  const hasCognitionOfDance = hasItemBySlugOrPattern(actor, {
    slug: "cognition-of-dance",
    pattern: COGNITION_OF_DANCE_RE,
    types: ["talent", "ability"]
  });

  const stepAsideItems = items.filter(i => (i?.type === "talent" || i?.type === "ability") && (
    String(i.system?.slug || "").toLowerCase() === "step-aside"
    || /\bStep Aside\b|Шаг в Сторону/i.test(String(i.name || ""))
  ));
  let stepAsideBonus = 0;
  if (stepAsideItems.length > 0) {
    if (hasAcrobaticMastery) {
      const perTotal = Number(sys.characteristics?.per?.total ?? sys.characteristics?.per?.base) || 0;
      const basePerB = Math.max(1, Math.floor(perTotal / 10));
      const ranks = stepAsideItems.reduce((sum, i) => sum + Math.max(1, Number(i.system?.rating ?? i.system?.rank) || 1), 0);
      stepAsideBonus = Math.min(basePerB, ranks);
    } else {
      stepAsideBonus = 1;
    }
  }
  const defStanceReact = sys.meleeStance === "defensive" ? 1 : 0;
  const danceOfDeathReact = (hasDanceOfDeath(actor) && hasLightShroud(actor)) ? 1 : 0;

  const extra = readExtraReactionBonuses(actor);
  const hrReact = getAstartesHouseruleMods(actor).reactions || 0;
  const vehSwerveReact = (
    actor.type === "vehicle"
    && Boolean(sys.derived?.extraSwerveReaction || sys.derived?.traitFlags?.extraSwerveReaction)
  ) ? 1 : 0;
  const vehCrewTalents = actor.type === "vehicle" ? (sys.derived?.crewTalents || {}) : {};
  const vehParryReact = Math.max(0, Number(vehCrewTalents.parryExtraReaction) || 0);
  const vehCrewBaseReact = Math.max(0, (Number(vehCrewTalents.extraReaction) || 0) - vehParryReact);

  const frenzied = isFrenziedActor(actor);
  const battleRage = frenzied ? actorHasBattleRage(actor) : false;

  const notes = [];
  if (hasAcrobaticMastery) notes.push("Acrobatic Mastery: +2 базовые Реакции");
  else if (hasEldarExtraReact) notes.push("Eldarten/Druchiiten/Oteshii: +1 базовая Реакция");
  if (danceOfDeathReact) notes.push("Dance of Death / Танец Смерти (Лёгкий Покров): +1 Реакция на Избегание");
  if (hasCognitionOfDance) notes.push("Cognition of Dance / Познание Танца: +1 Реакция (только Уклонение)");
  if (hasCruelDesire) notes.push("Cruel Desire / Жестокое Желание: +1 Реакция Боли (только таланты Боли)");

  const xenos = xenosReactions(actor);
  const loyal = loyalReactions(actor);
  if (xenos.base != null) notes.push("Последний Актёр · базовые Реакции равны A.b");
  if (xenos.parryOnly) notes.push("Гидрае · +" + xenos.parryOnly + " только для Парирования");
  notes.push(...(loyal.notes || []));
  if (vehParryReact > 0) notes.push(`Адамантиевое Парирование (экипаж): +${vehParryReact} Реакция (только Парирование)`);
  if (vehCrewBaseReact > 0) notes.push(`Таланты пилота: +${vehCrewBaseReact} базовая Реакция`);
  const base = Math.max(0, aet(actor,"reactions") + (xenos.base ?? (1 + racialReact)) + extra.base + hrReact + (loyal.base || 0) + vehCrewBaseReact);
  let evadeOnly = stepAsideBonus + defStanceReact + danceOfDeathReact + extra.evadeOnly + (loyal.evadeOnly || 0);
  let dodgeOnly = (loyal.dodgeOnly || 0) + extra.dodgeOnly + vehSwerveReact + (hasCognitionOfDance ? 1 : 0);
  let parryOnly = extra.parryOnly + (loyal.parryOnly || 0) + xenos.parryOnly + vehParryReact;
  if (elitePassives(items).has("guard") && (!frenzied || battleRage)) {
    parryOnly++;
    notes.push("Охранный Клинок · +1 Реакция только для Парирования");
  }
  const painOnly = hasCruelDesire ? 1 : 0;

  if (frenzied && !battleRage) {
    evadeOnly = 0;
    dodgeOnly = 0;
    parryOnly = 0;
  } else if (frenzied && battleRage) {
    dodgeOnly = 0;
  }

  return {
    base,
    evadeOnly,
    dodgeOnly,
    parryOnly,
    painOnly,
    total: base + evadeOnly + dodgeOnly + parryOnly + painOnly,
    notes
  };
}
