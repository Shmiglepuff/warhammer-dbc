// module/automation/combat/reactions/defense-score.mjs
import { potenceActive } from "../../../elite/chaos-rules.mjs";
// Точный калькулятор лучшей защиты (Уклонение / Парирование / Вираж техники) с полным breakdown.

import {
  NS,
  clamp,
  getFlag,
  actorItems,
  hasItemBySlugOrPattern
} from "../../core/utils.mjs";
import { SKILL_RANK_BONUS, QUALITY_PARRY_MOD } from "../../core/rules-math.mjs";
import { talentTestMods } from "../../../constants/talent-mechanics.mjs";
import { weaponCanParryFlexible } from "../../../weapons/aeldari-drukhari.mjs";
import {
  isFrenziedActor,
  actorHasBattleRage,
  isReactionBlockedByCondition
} from "./pool.mjs";
import { evaluateFatiguePenalty } from "./fatigue.mjs";

export const STANCE_DEFENSE_MODS = Object.freeze({
  standard:    { dodgeBonus: 0,  parryBonus: 0 },
  aggressive:  { dodgeBonus: 0,  parryBonus: 0 },
  defensive:   { dodgeBonus: 0,  parryBonus: 0 },
  covering:    { dodgeBonus: 0,  parryBonus: 0 },
  springing:   { dodgeBonus: 10, parryBonus: -10 },
  rapidstrike: { dodgeBonus: 0,  parryBonus: 0 }
});

export const BALANCE_PARRY_MOD = Object.freeze({
  "-2": null,
  "-1": -10,
  "0": 0,
  "1": 10,
  "2": 15
});

function weaponModParryEffects(actor, weapon) {
  const out = { balanceMod: 0, balanceSet: "", attackMod: 0, parryMod: 0, addProps: [], removeProps: new Set() };
  if (!actor || !weapon) return out;
  for (const mod of actorItems(actor)) {
    if (mod?.type !== "weaponMod" || mod.system?.installedOn !== weapon.id) continue;
    const fx = mod.system?.effects;
    if (!fx) continue;
    out.balanceMod += Number(fx.balanceMod) || 0;
    if (fx.balanceSet !== "" && fx.balanceSet !== null && fx.balanceSet !== undefined && Number.isFinite(Number(fx.balanceSet))) {
      out.balanceSet = Number(fx.balanceSet);
    }
    out.attackMod += Number(fx.attackMod) || 0;
    out.parryMod += Number(fx.parryMod) || 0;
    for (const p of (fx.addProps || [])) out.addProps.push(p);
    for (const k of (fx.removeProps || [])) out.removeProps.add(String(k || "").toLowerCase());
  }
  return out;
}

function weaponHasProp(weapon, key, ruPattern = null, modFx = null) {
  const lowerKey = key.toLowerCase();
  if (modFx?.removeProps?.has?.(lowerKey)) return false;
  const props = weapon?.system?.weaponProps;
  if (Array.isArray(props)) {
    for (const p of props) {
      const pk = typeof p === "string" ? p : p?.key;
      if (String(pk || "").toLowerCase() === lowerKey) return true;
    }
  }
  if (Array.isArray(modFx?.addProps)) {
    for (const p of modFx.addProps) {
      const pk = typeof p === "string" ? p : p?.key;
      if (String(pk || "").toLowerCase() === lowerKey) return true;
    }
  }
  if (ruPattern && ruPattern.test(String(weapon?.system?.special || ""))) return true;
  return false;
}

function effectiveWeaponBalance(weapon, modBalance = 0, balanceSet = "") {
  if (!weapon) return -1;
  const sys = weapon.system || {};
  const cls = sys.weaponClass || "melee";
  const hasSet = balanceSet !== "" && balanceSet !== null && balanceSet !== undefined && Number.isFinite(Number(balanceSet));
  const isMeleeOrThrown = cls === "melee" || (cls === "thrown" && sys.weaponType !== "grenade");
  if (!isMeleeOrThrown) {
    return hasSet ? clamp(Number(balanceSet), -2, 2) : (cls === "pistol" ? -1 : -2);
  }
  const base = hasSet ? Number(balanceSet) : ((parseInt(sys.balance ?? 0, 10) || 0) + (Number(modBalance) || 0));
  const gripsStr = String(sys.grips || "");
  const grips = gripsStr.match(/П\+Л|1р|2р|Об|Бл|Кл|Мх|Ног|Гол|Хв|П|Л/g) || [];
  const prim = grips[0] || "";
  const chosen = getFlag(weapon, NS, "hudGrip") || prim;
  if (potenceActive(weapon)) return -2;
  let raw = base;
  if (chosen === "Бл" || chosen === "Хв") raw = -2;
  else if (chosen === "1р" && prim && prim !== "1р") raw = base - 1;
  return clamp(raw, -2, 2);
}

function evaluateParryWeapon(actor, { unarmedAttack = false } = {}) {
  const items = actorItems(actor);
  const equipped = items.filter(i => i.type === "weapon" && i.system?.equipped);
  const meleeList = equipped.filter(i => i.system?.weaponClass === "melee" || (i.system?.weaponClass === "thrown" && i.system?.weaponType !== "grenade"));
  const mainId = getFlag(actor, NS, "hudMainHand");
  const offId = getFlag(actor, NS, "hudOffHand");

  const meleeWeapon = meleeList.find(w => w.id === mainId)
    || meleeList.find(w => w.id === offId)
    || meleeList[0]
    || null;
  const pistols = equipped.filter(w => w.system?.weaponClass === "pistol");
  const rangedFallback = !meleeWeapon
    ? (pistols.find(w => w.id === mainId) || pistols.find(w => w.id === offId) || pistols[0]
      || equipped.find(w => w.id === mainId) || equipped.find(w => w.id === offId) || equipped[0] || null)
    : null;
  const parryWeapon = meleeWeapon || rangedFallback;

  if (parryWeapon) {
    const isMelee = Boolean(meleeWeapon);
    const modFx = weaponModParryEffects(actor, parryWeapon);
    const balance = effectiveWeaponBalance(parryWeapon, modFx.balanceMod, modFx.balanceSet);
    const balanceMod = BALANCE_PARRY_MOD[String(balance)];
    if (balanceMod === null || balanceMod === undefined) {
      return { valid: false, weapon: parryWeapon, balance, balanceMod: null, total: -9999, parts: [] };
    }
    const qMod = isMelee ? (QUALITY_PARRY_MOD[String(parryWeapon.system?.quality || "common").toLowerCase()] ?? 0) : 0;
    const defensive = weaponHasProp(parryWeapon, "defensive", /Защитн|Defensive/i, modFx) ? 15 : 0;
    const dueling = (weaponHasProp(parryWeapon, "duelingWeapon", /Дуэлянт|Dueling/i, modFx) || weaponHasProp(parryWeapon, "dueling", null, modFx)) ? 10 : 0;
    const armsMod = unarmedAttack ? 20 : 0;
    const modAtk = Number(modFx.attackMod) || 0;
    const modParry = Number(modFx.parryMod) || 0;
    const parts = [];
    if (balanceMod !== 0) parts.push(`баланс ${balanceMod > 0 ? "+" : ""}${balanceMod}`);
    if (qMod !== 0) parts.push(`качество ${qMod > 0 ? "+" : ""}${qMod}`);
    if (defensive) parts.push(`Защитное +${defensive}`);
    if (dueling) parts.push(`Дуэлянтское +${dueling}`);
    if (modAtk) parts.push(`мод. оружия ${modAtk > 0 ? "+" : ""}${modAtk}`);
    if (modParry) parts.push(`мод. парир. ${modParry > 0 ? "+" : ""}${modParry}`);
    if (armsMod) parts.push(`против безоружного +${armsMod}`);
    return {
      valid: true,
      weapon: parryWeapon,
      balance,
      balanceMod,
      qMod,
      defensive,
      dueling,
      armsMod,
      total: balanceMod + qMod + defensive + dueling + modAtk + modParry + armsMod,
      parts
    };
  }

  const balanceMod = -10;
  const armsMod = unarmedAttack ? 0 : -20;
  return {
    valid: true,
    weapon: null,
    balance: -1,
    balanceMod,
    qMod: 0,
    defensive: 0,
    dueling: 0,
    armsMod,
    total: balanceMod + armsMod,
    parts: ["безоружный баланс −10", ...(armsMod ? [`безоружный против оружия ${armsMod}`] : [])]
  };
}

/**
 * Точный расчёт эффективных порогов Уклонения и Парирования (с полным breakdown).
 * Учитывает `absorption.noDodge` / `armorNoDodge` и передаёт `charKey` в `talentTestMods`.
 */
export function computeAccurateDefenseScores(actor, opts = {}) {
  const {
    canDodge: rawCanDodge = true,
    canParry: rawCanParry = false,
    dodgeMod = 0,
    parryMod = 0,
    attackerSize = null,
    unarmedAttack = false,
    attackerFlexible = false,
    commandBonus = 0,
    commandDodgeBonus = 0,
    commandParryBonus = 0,
    parrySizeBonus = 0,
    nightTerror = null,
    nightShift = 0,
    reactionPool = null
  } = opts;

  const breakdown = {
    dodge: [],
    parry: [],
    dodgeBlockedReason: "",
    parryBlockedReason: "",
    vehicleMode: null
  };

  if (!actor || actor.type === "horde" || actor.type === "ship") {
    breakdown.dodgeBlockedReason = "Тип актора не использует физическое Избегание.";
    breakdown.parryBlockedReason = "Тип актора не использует Парирование.";
    return { dodgeScore: null, parryScore: null, canDodge: false, canParry: false, vehiclePick: null, breakdown };
  }

  if (actor.type === "vehicle") {
    const der = actor.system?.derived || {};
    const allowEvade = Boolean(rawCanDodge) && dodgeMod > -900;
    const allowParry = Boolean(rawCanParry) && parryMod > -900;
    if (der.walker) {
      let walkerDodge = allowEvade;
      let walkerParry = allowParry;
      if (reactionPool) {
        const hasDodgeSlot = (Number(reactionPool.dodgeOnly) || 0) > 0
          || (Number(reactionPool.evadeOnly) || 0) > 0
          || (Number(reactionPool.base) || 0) > 0;
        const hasParrySlot = (Number(reactionPool.parryOnly) || 0) > 0
          || (Number(reactionPool.evadeOnly) || 0) > 0
          || (Number(reactionPool.base) || 0) > 0;
        if (!hasDodgeSlot) walkerDodge = false;
        if (!hasParrySlot) walkerParry = false;
      }
      breakdown.vehicleMode = "walker";
      if (!walkerDodge) breakdown.dodgeBlockedReason = !allowEvade ? "Уклонение недоступно для этой атаки." : "Нет доступного слота Реакции для Уклонения.";
      if (!walkerParry) breakdown.parryBlockedReason = !allowParry ? "Парирование недоступно для этой атаки." : "Нет доступного слота Реакции для Парирования.";
      const vehiclePick = walkerDodge ? "dodge" : (walkerParry ? "parry" : null);
      return { dodgeScore: null, parryScore: null, swerveScore: null, canDodge: walkerDodge, canParry: walkerParry, vehiclePick, breakdown };
    }
    let swerveOk = !der.swerveDisabled && allowEvade;
    if (!allowEvade) {
      breakdown.dodgeBlockedReason = "Вираж недоступен против этой атаки.";
    } else if (swerveOk && reactionPool) {
      const hasSwerveSlot = (Number(reactionPool.dodgeOnly) || 0) > 0
        || (Number(reactionPool.evadeOnly) || 0) > 0
        || (Number(reactionPool.base) || 0) > 0;
      if (!hasSwerveSlot) {
        swerveOk = false;
        breakdown.dodgeBlockedReason = "Нет доступного слота Реакции для Виража.";
      }
    }
    const op = Number(der.effectiveOperate ?? actor.system?.operate) || 0;
    const sMod = Number(der.swerveMod) || 0;
    const swerveScore = swerveOk ? (op + sMod + (Number(dodgeMod) || 0)) : null;
    breakdown.vehicleMode = swerveOk ? "swerve" : "disabled";
    if (swerveOk) {
      breakdown.dodge.push(`Operate ${op}`);
      if (sMod) breakdown.dodge.push(`Вираж ${sMod > 0 ? "+" : ""}${sMod}`);
      if (dodgeMod) breakdown.dodge.push(`атака ${dodgeMod > 0 ? "+" : ""}${dodgeMod}`);
    } else if (!breakdown.dodgeBlockedReason) {
      breakdown.dodgeBlockedReason = "Техника не может совершать Вираж.";
    }
    return {
      dodgeScore: swerveScore,
      parryScore: null,
      swerveScore,
      canDodge: false,
      canParry: false,
      vehiclePick: swerveOk ? "swerve" : null,
      breakdown
    };
  }

  if (isReactionBlockedByCondition(actor)) {
    breakdown.dodgeBlockedReason = "Состояние блокирует Реакции (Оглушён/Беспомощен/Ступор/Без сознания).";
    breakdown.parryBlockedReason = breakdown.dodgeBlockedReason;
    return { dodgeScore: null, parryScore: null, canDodge: false, canParry: false, vehiclePick: null, breakdown };
  }

  const sys = actor.system || {};
  const chars = sys.characteristics || {};
  const skills = sys.skills || {};
  const c = sys.conditions || {};
  const stanceKey = sys.meleeStance || "standard";
  const stance = STANCE_DEFENSE_MODS[stanceKey] || STANCE_DEFENSE_MODS.standard;

  let canDodge = Boolean(rawCanDodge) && dodgeMod > -900;
  let canParry = Boolean(rawCanParry) && parryMod > -900;

  if (canDodge && (sys.absorption?.noDodge || sys.armorNoDodge)) {
    canDodge = false;
    breakdown.dodgeBlockedReason = "Броня запрещает Уклонение.";
  }

  if (isFrenziedActor(actor)) {
    if (canDodge) {
      canDodge = false;
      breakdown.dodgeBlockedReason = "В состоянии Ярости (Frenzy) нельзя Уклоняться.";
    }
    if (canParry && !actorHasBattleRage(actor)) {
      canParry = false;
      breakdown.parryBlockedReason = "В состоянии Ярости (Frenzy) нельзя Парировать (нужен Battle Rage / Боевой Гнев).";
    }
  }

  if (reactionPool) {
    const hasDodgeSlot = (Number(reactionPool.dodgeOnly) || 0) > 0
      || (Number(reactionPool.evadeOnly) || 0) > 0
      || (Number(reactionPool.base) || 0) > 0;
    const hasParrySlot = (Number(reactionPool.parryOnly) || 0) > 0
      || (Number(reactionPool.evadeOnly) || 0) > 0
      || (Number(reactionPool.base) || 0) > 0;
    if (canDodge && !hasDodgeSlot) {
      canDodge = false;
      breakdown.dodgeBlockedReason = "Нет доступного слота Реакции для Уклонения.";
    }
    if (canParry && !hasParrySlot) {
      canParry = false;
      breakdown.parryBlockedReason = "Нет доступного слота Реакции для Парирования.";
    }
  }

  const pronePen = c.prone ? -20 : 0;
  const blindedPen = c.blinded ? -30 : 0;

  // ── Уклонение (Dodge / Ag) ────────────────────────────────────────────────
  let dodgeScore = null;
  if (canDodge) {
    const ag = Number(chars.ag?.total ?? chars.ag?.value ?? 0) || 0;
    const dRank = SKILL_RANK_BONUS[skills.dodge?.rank ?? "untrained"] ?? -20;
    const dMisc = Number(skills.dodge?.miscBonus) || 0;
    const stBonus = stance.dodgeBonus || 0;
    const cloneBonus = Number(sys.cloneField?.bonus) || 0;
    const holoBonus = Number(sys.holoField?.dodgeBonus) || 0;
    const fieldNimble = Number(sys.fieldNimble) || 0;
    const armorAgiMod = Number(sys.armorQualityMods?.agiMod) || 0;
    const fat = evaluateFatiguePenalty(actor, "ag", { nightTerror, nightShift });

    let talentBonus = 0;
    if (["character", "daemon", "demonPrince"].includes(actor.type)) {
      for (const t of talentTestMods(actor, { skillKey: "dodge", charKey: "ag" })) {
        if (!t.auto || !t.mod) continue;
        talentBonus += Number(t.mod) || 0;
        breakdown.dodge.push(`${t.talent || t.label} ${t.mod >= 0 ? "+" : ""}${t.mod}`);
      }
    }

    const cmd = (Number(commandBonus) || 0) + (Number(commandDodgeBonus) || 0);

    dodgeScore = ag + dRank + dMisc + stBonus + cloneBonus + holoBonus + fieldNimble
      + armorAgiMod + fat.penalty + pronePen + blindedPen + talentBonus + cmd + (Number(dodgeMod) || 0);

    breakdown.dodge.unshift(`Ag ${ag}`, `навык ${dRank >= 0 ? "+" : ""}${dRank}`);
    if (dMisc) breakdown.dodge.push(`мод. навыка ${dMisc > 0 ? "+" : ""}${dMisc}`);
    if (stBonus) breakdown.dodge.push(`стойка ${stBonus > 0 ? "+" : ""}${stBonus}`);
    if (cloneBonus) breakdown.dodge.push(`Клон-поле +${cloneBonus}`);
    if (holoBonus) breakdown.dodge.push(`Голо-поле +${holoBonus}`);
    if (fieldNimble) breakdown.dodge.push(`Рассеивающее поле +${fieldNimble}`);
    if (armorAgiMod) breakdown.dodge.push(`броня (качество) ${armorAgiMod}`);
    if (fat.penalty) breakdown.dodge.push(fat.reason);
    else if (fat.immune && (Number(sys.fatigue?.value) || 0) >= 1) breakdown.dodge.push(`${fat.reason} (±0)`);
    if (pronePen) breakdown.dodge.push(`лежит ${pronePen}`);
    if (blindedPen) breakdown.dodge.push(`ослеплён ${blindedPen}`);
    if (cmd) breakdown.dodge.push(`Командование ${cmd > 0 ? "+" : ""}${cmd}`);
    if (dodgeMod) breakdown.dodge.push(`атака ${dodgeMod > 0 ? "+" : ""}${dodgeMod}`);
  } else if (!breakdown.dodgeBlockedReason) {
    breakdown.dodgeBlockedReason = "Уклонение недоступно для этой атаки.";
  }

  // ── Парирование (Parry / WS) ──────────────────────────────────────────────
  let parryScore = null;
  if (canParry) {
    const ws = Number(chars.ws?.total ?? chars.ws?.value ?? 0) || 0;
    const pRank = SKILL_RANK_BONUS[skills.parry?.rank ?? "untrained"] ?? -20;
    const pMisc = Number(skills.parry?.miscBonus) || 0;
    const defSize = Number(sys.sizeTotal ?? sys.size) || 0;
    const rawSizeDiff = (attackerSize !== null && attackerSize !== undefined && Number.isFinite(Number(attackerSize)) && Number(attackerSize) > -90)
      ? (Number(attackerSize) - defSize)
      : 0;
    const sizeDiff = Math.max(0, rawSizeDiff - (Number(parrySizeBonus) || 0));

    if (sizeDiff >= 4) {
      canParry = false;
      breakdown.parryBlockedReason = `Разница Размеров +${sizeDiff} (4+ — парирование невозможно).`;
    } else if (sizeDiff > 0 && pRank < sizeDiff * 10) {
      canParry = false;
      breakdown.parryBlockedReason = `Разница Размеров +${sizeDiff} требует Parry +${sizeDiff * 10} (сейчас ${pRank >= 0 ? "+" : ""}${pRank}).`;
    } else {
      const weap = evaluateParryWeapon(actor, { unarmedAttack });
      if (!weap.valid) {
        canParry = false;
        breakdown.parryBlockedReason = `Оружием «${weap.weapon?.name || "?"}» нельзя парировать (Баланс ${weap.balance}).`;
      } else if (attackerFlexible && !weaponCanParryFlexible(weap.weapon)) {
        canParry = false;
        breakdown.parryBlockedReason = "Оружие атакующего Гибкое (Flexible) — парирование невозможно (кроме Силового Меча Арлекинов).";
      } else {
        const stBonus = stance.parryBonus || 0;
        const fat = evaluateFatiguePenalty(actor, "ws", { nightTerror, nightShift });

        let talentBonus = 0;
        let hasWallOfIronFaithAuto = false;
        if (["character", "daemon", "demonPrince"].includes(actor.type)) {
          for (const t of talentTestMods(actor, { skillKey: "parry", charKey: "ws" })) {
            if (!t.auto || !t.mod) continue;
            talentBonus += Number(t.mod) || 0;
            if (/Wall of Iron Faith/i.test(String(t.talent || t.key || ""))) hasWallOfIronFaithAuto = true;
            breakdown.parry.push(`${t.talent || t.label} ${t.mod >= 0 ? "+" : ""}${t.mod}`);
          }
        }
        const inDefOrCover = stanceKey === "defensive" || stanceKey === "covering";
        if (!hasWallOfIronFaithAuto && inDefOrCover && hasItemBySlugOrPattern(actor, {
          slug: "wall-of-iron-faith",
          pattern: /\bWall of Iron Faith\b|Стена Стойкости|\bShield Stance\b|Стойка Щита/i,
          types: ["talent"]
        })) {
          talentBonus += 10;
          breakdown.parry.push("Wall of Iron Faith +10");
        }

        const cmd = (Number(commandBonus) || 0) + (Number(commandParryBonus) || 0);

        parryScore = ws + pRank + pMisc + weap.total + stBonus + fat.penalty
          + pronePen + blindedPen + talentBonus + cmd + (Number(parryMod) || 0);

        breakdown.parry.unshift(`WS ${ws}`, `навык ${pRank >= 0 ? "+" : ""}${pRank}`, ...weap.parts);
        if (pMisc) breakdown.parry.push(`мод. навыка ${pMisc > 0 ? "+" : ""}${pMisc}`);
        if (stBonus) breakdown.parry.push(`стойка ${stBonus > 0 ? "+" : ""}${stBonus}`);
        if (fat.penalty) breakdown.parry.push(fat.reason);
        else if (fat.immune && (Number(sys.fatigue?.value) || 0) >= 1) breakdown.parry.push(`${fat.reason} (±0)`);
        if (pronePen) breakdown.parry.push(`лежит ${pronePen}`);
        if (blindedPen) breakdown.parry.push(`ослеплён ${blindedPen}`);
        if (cmd) breakdown.parry.push(`Командование ${cmd > 0 ? "+" : ""}${cmd}`);
        if (parryMod) breakdown.parry.push(`атака ${parryMod > 0 ? "+" : ""}${parryMod}`);
      }
    }
  } else if (!breakdown.parryBlockedReason) {
    breakdown.parryBlockedReason = "Парирование недоступно для этой атаки.";
  }

  return {
    dodgeScore,
    parryScore,
    canDodge: dodgeScore !== null,
    canParry: parryScore !== null,
    vehiclePick: null,
    breakdown
  };
}

/** Выбрать оптимальный способ защиты с учётом всех реальных порогов и ограничений. */
export function chooseAccurateBestDefense(actor, opts = {}) {
  const res = computeAccurateDefenseScores(actor, opts);
  if (res.vehiclePick !== null) {
    return {
      pick: res.vehiclePick,
      dodgeScore: res.dodgeScore,
      parryScore: res.parryScore,
      swerveScore: res.swerveScore ?? null,
      breakdown: res.breakdown
    };
  }
  if (!res.canDodge && !res.canParry) {
    return { pick: null, dodgeScore: null, parryScore: null, breakdown: res.breakdown };
  }
  if (res.canParry && !res.canDodge) {
    return { pick: "parry", dodgeScore: null, parryScore: res.parryScore, breakdown: res.breakdown };
  }
  if (res.canDodge && !res.canParry) {
    return { pick: "dodge", dodgeScore: res.dodgeScore, parryScore: null, breakdown: res.breakdown };
  }
  const pick = res.parryScore >= res.dodgeScore ? "parry" : "dodge";
  return {
    pick,
    dodgeScore: res.dodgeScore,
    parryScore: res.parryScore,
    breakdown: res.breakdown
  };
}
