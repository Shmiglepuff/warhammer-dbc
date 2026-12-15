// module/helpers/hacking/core/assist.mjs
// Гибридный расчёт фор от навыков и экипировки персонажа для мини-игр взлома.

import {
  HACK_DIFFICULTY_TIERS,
  HACK_GAME_MAP,
  hackLevelToTier,
  resolveHackLevel
} from "../../../constants/hacking-minigames.mjs";
import { computeActorCyberDefense, resolveSkillEffectiveTotal } from "../../noosphere-hacking.mjs";
import { evaluateFatiguePenalty } from "../../fatigue.mjs";
import { clamp } from "../rng.mjs";

const LOCKPICK_TOOL_RE = /multikey|мультиключ|отмычк|lockpick|ауспекс|auspex|combi-?tool|комби-?инструмент|инструмент.*взлом/i;
const CYBER_TOOL_RE = /combi-?tool|комби-?инструмент|data-?slate|дата-?слэйт|инфопланшет|ауспекс|auspex|дешифратор|когитатор.*взлом|мехадендрит|mechadendrite|comm-?leech|комм-?пиявк/i;

function detectGearBonus(actor, isMechanical) {
  const items = actor?.items ? [...actor.items] : [];
  const rx = isMechanical ? LOCKPICK_TOOL_RE : CYBER_TOOL_RE;
  let bonus = 0;
  let label = "";
  for (const it of items) {
    if (!it || !["gear", "tool", "implant", "cybernetic"].includes(it.type)) continue;
    const nm = String(it.name || "");
    if (!rx.test(nm)) continue;
    const q = String(it.system?.quality || "common").toLowerCase();
    const b = q === "best" || q === "artisan" ? 20 : q === "good" ? 15 : 10;
    if (b > bonus) {
      bonus = b;
      label = nm.split("/")[0].trim();
    }
  }
  return { bonus, label };
}

/**
 * Рассчитывает профиль сложности и конкретные игровые форы от навыков персонажа.
 * Работает как с живым Actor, так и без него (тренировочный / чистый режим).
 */
export function computeHackAssist(actor, {
  gameKey = "matrix",
  level = null,
  security = "medium",
  infoWard = 0,
  extraMod = 0,
  hybrid = true,
  skillWeight = "normal"
} = {}) {
  const effHybrid = hybrid !== false && skillWeight !== "off";
  const weightK = skillWeight === "strong" ? 1.45 : skillWeight === "light" ? 0.55 : skillWeight === "off" ? 0 : 1;
  const effLevel = resolveHackLevel(level ?? security, infoWard);
  const tier = hackLevelToTier(effLevel);
  const tierMeta = HACK_DIFFICULTY_TIERS[tier - 1] || HACK_DIFFICULTY_TIERS[2];
  const gameMeta = HACK_GAME_MAP[gameKey] || HACK_GAME_MAP.matrix;
  const isMechanical = gameMeta.skill === "security";
  const ward = Math.max(0, Math.trunc(Number(infoWard) || 0));
  const extMod = Number(extraMod) || 0;

  let techTotal = 0;
  let secTotal = 0;
  let uplinkMod = 0;
  let fatPen = 0;
  let gear = { bonus: 0, label: "" };
  let isTechpriest = false;

  if (actor?.system) {
    const def = computeActorCyberDefense(actor);
    techTotal = def.techUseTotal;
    secTotal = def.securityTotal;
    uplinkMod = (!isMechanical && def.connected) ? (def.uplink?.testMod || 0) : 0;
    fatPen = evaluateFatiguePenalty(actor, "int").penalty;
    gear = detectGearBonus(actor, isMechanical);
    isTechpriest = Boolean(def.isTechpriest);
  } else {
    techTotal = 35;
    secTotal = 35;
  }

  const baseSkill = isMechanical
    ? secTotal
    : Math.min(techTotal + uplinkMod, secTotal);
  const skillLabel = isMechanical
    ? `Security(I) ${secTotal}`
    : `min(Tech-Use ${techTotal}${uplinkMod ? `${uplinkMod > 0 ? "+" : ""}${uplinkMod}` : ""}, Security ${secTotal})`;

  const d100Threshold = clamp(
    baseSkill + tierMeta.mod + gear.bonus + fatPen + extMod,
    1,
    99
  );

  const delta = effHybrid && actor?.system ? (d100Threshold - 40) * weightK : 0;
  const assistRank = !effHybrid || !actor?.system
    ? 0
    : delta >= 35 ? 3
    : delta >= 20 ? 2
    : delta >= 8  ? 1
    : delta <= -20 ? -2
    : delta <= -8  ? -1
    : 0;

  // Лабиринт и отмычки сохраняют прежнюю кривую фор; у 5 логико-кибернетических игр на ур. 7–10
  // высокая криптозащита демпфирует форы, чтобы ур. 9–10 оставался напряжённым даже для техножреца.
  const keepClassicAssist = isMechanical || gameKey === "maze";
  const isHigh = !keepClassicAssist && effLevel >= 7;
  const isExtreme = !keepClassicAssist && effLevel >= 9;

  const timeStep = isExtreme ? 0.08 : isHigh ? 0.11 : 0.14;
  const tpBonus = isExtreme ? 0.05 : 0.08;
  const timeCap = isExtreme ? 1.25 : isHigh ? 1.38 : 1.65;
  const timeMult = clamp(1 + assistRank * timeStep * weightK + (effHybrid && isTechpriest && !isMechanical ? tpBonus * weightK : 0), 0.72, timeCap);
  const extraAttempts = !effHybrid ? 0
    : isExtreme ? (assistRank >= 2 ? 1 : 0)
    : isHigh ? (assistRank >= 1 ? 1 : 0)
    : (assistRank >= 2 ? 2 : assistRank >= 1 ? 1 : 0);
  const extraBuffer = !effHybrid ? 0
    : isExtreme ? (assistRank >= 3 ? 1 : 0)
    : isHigh ? (assistRank >= 2 ? 1 : 0)
    : (assistRank >= 2 ? 2 : assistRank >= 1 ? 1 : 0);
  const zoneScale = clamp(1 + assistRank * 0.12 * weightK, 0.8, 1.45);
  const hints = !effHybrid ? 0
    : isExtreme ? (assistRank >= 2 || (isTechpriest && assistRank >= 1) ? 1 : 0)
    : isHigh ? (assistRank >= 2 || isTechpriest ? 1 : 0)
    : (assistRank >= 2 || isTechpriest ? 2 : assistRank >= 0 ? 1 : 0);
  const mazeShield = (effHybrid && assistRank >= 2 && effLevel <= 6) ? 1 : 0;

  const chips = [];
  if (actor?.system && effHybrid) {
    const pct = Math.round((timeMult - 1) * 100);
    if (pct !== 0) chips.push({ tone: pct > 0 ? "ok" : "warn", text: `Время ${pct > 0 ? "+" : ""}${pct}%` });
    if (extraAttempts > 0) chips.push({ tone: "ok", text: `Попытки +${extraAttempts}` });
    if (gameKey === "matrix" && extraBuffer > 0) chips.push({ tone: "ok", text: `Буфер +${extraBuffer}` });
    if (gameKey === "lockpick" && zoneScale !== 1) {
      const zp = Math.round((zoneScale - 1) * 100);
      chips.push({ tone: zp > 0 ? "ok" : "warn", text: `Зона ${zp > 0 ? "+" : ""}${zp}%` });
    }
    if (gameKey === "maze" && mazeShield > 0) chips.push({ tone: "ok", text: `Щит касания ×${mazeShield}` });
    if (hints > 0) chips.push({ tone: "info", text: `Подсказки ×${hints}` });
    if (gear.bonus > 0) chips.push({ tone: "info", text: `${gear.label} (+${gear.bonus})` });
    if (isTechpriest && !isMechanical) chips.push({ tone: "info", text: "Дух Машины (+8% время)" });
  }
  if (ward > 0) chips.push({ tone: "warn", text: `Инфограждение ${ward}` });

  return {
    level: effLevel,
    tier,
    tierMeta,
    gameKey,
    gameMeta,
    isMechanical,
    infoWard: ward,
    techTotal,
    secTotal,
    uplinkMod,
    fatPen,
    gearBonus: gear.bonus,
    gearLabel: gear.label,
    skillLabel,
    d100Threshold,
    assistRank,
    timeMult,
    extraAttempts,
    extraBuffer,
    zoneScale,
    hints,
    mazeShield,
    chips
  };
}

export { resolveSkillEffectiveTotal };
