// module/automation/combat/two-weapon/rules.mjs
// Чистые правила боя двумя оружиями (Two-Weapon Fighting), Быстрой перезарядки (Rapid Reload),
// Быстрого выхватывания (Quick Draw) и расчёта порога атаки одной руки.

import {
  NS,
  getFlag,
  actorItems,
  findItemsBySlugOrPattern,
  hasItemBySlugOrPattern,
  pluralRu
} from "../../core/utils.mjs";
import {
  QUALITY_MELEE_MOD,
  isMeleeWeapon,
  isRangedWeapon,
  isPistolWeapon,
  isThrownWeapon,
  isKnifeWeapon,
  isSwordWeapon,
  isFistOrUnarmedWeapon,
  isOneHandedWeapon
} from "../../core/rules-math.mjs";
import { MELEE_STANCES } from "../../../constants/combat.mjs";
import { hasChaosRule, lightningFingers, ordinatorLoader, potenceActive } from "../../../elite/chaos-rules.mjs";
import { resolveWeaponRigState, countRigReloadMagazines } from "../../../constants/rig.mjs";
import { resolveCombatTraits } from "../../../constants/combat-traits-mechanics.mjs";
import { evaluateFatiguePenalty } from "../reactions/fatigue.mjs";

/** Проверить наличие Two-Weapon Wielder, покрывающего выбранную пару оружия. */
function checkTwoWeaponWielder(actor, primaryWeapon, offhandWeapon) {
  const items = findItemsBySlugOrPattern(actor, {
    slug: "two-weapon-wielder",
    pattern: /Two[\s-]?Weapon[\s-]?Wielder|Два Оружия/i,
    types: ["talent", "ability"]
  });
  if (items.length === 0) return { has: false, matchedSpecs: [] };

  const needsMelee = isMeleeWeapon(primaryWeapon) || isMeleeWeapon(offhandWeapon);
  const needsRanged = isRangedWeapon(primaryWeapon) || isRangedWeapon(offhandWeapon);

  let coversMelee = false;
  let coversRanged = false;
  const specs = [];

  for (const it of items) {
    const rawName = String(it.name || "");
    const paren = rawName.match(/\(([^)]+)\)/)?.[1] || "";
    const spec = `${it.system?.specialization || ""} ${paren}`.trim().toLowerCase();
    if (!spec || /both|оба|обе|все|all|ballistic.*melee|melee.*ranged/i.test(spec)) {
      coversMelee = true;
      coversRanged = true;
      specs.push(spec || "оба");
      continue;
    }
    if (/melee|рукоп|ближ/i.test(spec)) {
      coversMelee = true;
      specs.push("Melee");
    }
    if (/ranged|ballistic|стрел|дальн/i.test(spec)) {
      coversRanged = true;
      specs.push("Ranged");
    }
  }

  const ok = (!needsMelee || coversMelee) && (!needsRanged || coversRanged);
  return { has: ok, matchedSpecs: [...new Set(specs)] };
}

/** Рассчитать штрафы за атаку двумя оружиями по правилам DoomBC Core. */
export function calcTwoWeaponPenalty(actor, primaryWeapon, offhandWeapon) {
  const tww = checkTwoWeaponWielder(actor, primaryWeapon, offhandWeapon);
  const hasTWW = tww.has;
  const hasTWM = hasItemBySlugOrPattern(actor, {
    slug: "two-weapon-master",
    pattern: /Two[\s-]?Weapon[\s-]?Master|Мастер Двух Оружий/i,
    types: ["talent", "ability"]
  });
  const hasAmbidextrous = hasItemBySlugOrPattern(actor, {
    slug: "ambidextrous",
    pattern: /\bAmbidextrous\b|Амбидекстр/i,
    types: ["talent", "ability"]
  });
  const { extraArms } = resolveCombatTraits(actor);
  const hasMultipleArms = extraArms > 0;
  const maxHands = hasMultipleArms ? (1 + extraArms) : 2;
  const extraOffhandAttacks = extraArms;

  const matchedTalents = [];
  const notes = [];

  if (hasTWM) {
    matchedTalents.push("Two-Weapon Master (0)");
    if (hasMultipleArms) {
      matchedTalents.push(`Multiple Arms (${extraArms})`);
      notes.push(`Множественные Конечности (${extraArms}): доступно рук ${maxHands} (${extraArms} доп.).`);
    }
    notes.push("Two-Weapon Master полностью снимает штрафы за бой двумя оружиями.");
    return {
      mainHandPenalty: 0,
      offHandPenalty: 0,
      dualBasePenalty: 0,
      offhandExtraPenalty: 0,
      hasTwoWeaponWielder: hasTWW,
      hasTwoWeaponMaster: true,
      hasAmbidextrous,
      hasMultipleArms,
      extraArms,
      maxHands,
      extraOffhandAttacks,
      canCombineAction: true,
      matchedTalents,
      notes
    };
  }

  let dualPenalty = -20;
  let reduction = 0;

  if (hasTWW) {
    matchedTalents.push("Two-Weapon Wielder");
  } else if (!hasMultipleArms) {
    notes.push("Без Two-Weapon Wielder нельзя объединять атаки в одно действие.");
  }

  if (hasMultipleArms) {
    reduction += 10;
    matchedTalents.push(`Multiple Arms (${extraArms}) (+10)`);
    notes.push(`Множественные Конечности (${extraArms}): доступно рук ${maxHands} (${extraArms} доп.), объединение атак без Two-Weapon Wielder, штраф парного боя снижен на +10.`);
  }

  if (hasAmbidextrous) {
    reduction += 10;
    matchedTalents.push("Ambidextrous (+10)");
  }

  // В этой проверке оба оружия уже выбраны для стрельбы из разных рук.
  const outgun = hasChaosRule(actor, "outgun");
  const pistol = w => isPistolWeapon(w) || (outgun && w?.system?.weaponClass === "basic");
  const pairChecks = [
    {
      slug: "blade-dancer",
      pattern: /\bBlade Dancer\b|Танцор с Клинками/i,
      label: "Blade Dancer (+10)",
      matches: () => isSwordWeapon(primaryWeapon) && isSwordWeapon(offhandWeapon)
    },
    {
      slug: "gunslinger",
      pattern: /\bGunslinger\b|Македонец/i,
      label: "Gunslinger (+10)",
      matches: () => pistol(primaryWeapon) && pistol(offhandWeapon)
    },
    {
      slug: "sidearm",
      pattern: /\bSidearm\b|Запасной Ствол/i,
      label: "Sidearm (+10)",
      matches: () => (pistol(primaryWeapon) && isMeleeWeapon(offhandWeapon))
        || (pistol(offhandWeapon) && isMeleeWeapon(primaryWeapon))
    },
    {
      slug: "sideblade",
      pattern: /\bSideblade\b|Запасной Клинок/i,
      label: "Sideblade (+10)",
      matches: () => isKnifeWeapon(primaryWeapon) || isKnifeWeapon(offhandWeapon)
    },
    {
      slug: "brawler",
      pattern: /\bBrawler\b|Боксёр/i,
      label: "Brawler (+10)",
      matches: () => isFistOrUnarmedWeapon(primaryWeapon) && isFistOrUnarmedWeapon(offhandWeapon)
    },
    {
      slug: "fan-of-knives",
      pattern: /\bFan of Knives\b|Веер Ножей/i,
      label: "Fan of Knives (+10)",
      matches: () => isThrownWeapon(primaryWeapon) && isThrownWeapon(offhandWeapon)
    }
  ];

  for (const check of pairChecks) {
    if (check.matches() && hasItemBySlugOrPattern(actor, { slug: check.slug, pattern: check.pattern, types: ["talent", "ability"] })) {
      reduction += 10;
      matchedTalents.push(check.label);
    }
  }

  dualPenalty = Math.min(0, dualPenalty + reduction);
  const offhandExtraPenalty = (!hasTWW && !hasAmbidextrous && !hasMultipleArms) ? -20 : 0;
  if (offhandExtraPenalty < 0) {
    notes.push("Неосновная рука без Two-Weapon Wielder и Ambidextrous получает дополнительный штраф −20.");
  }

  const mainHandPenalty = dualPenalty;
  const offHandPenalty = dualPenalty + offhandExtraPenalty;

  return {
    mainHandPenalty,
    offHandPenalty,
    dualBasePenalty: dualPenalty,
    offhandExtraPenalty,
    hasTwoWeaponWielder: hasTWW,
    hasTwoWeaponMaster: false,
    hasAmbidextrous,
    hasMultipleArms,
    extraArms,
    maxHands,
    extraOffhandAttacks,
    canCombineAction: hasTWW || hasMultipleArms,
    matchedTalents,
    notes
  };
}

function parseReloadToHalfActions(rawReload) {
  const s = String(rawReload ?? "").trim();
  if (!s || /^[-–—]+$/.test(s)) return null;
  const low = s.toLowerCase().replace(/\s+/g, " ");

  if (/^(?:free|0|свобод[а-яё.]*)/i.test(low)) return 0;
  if (/^(?:¼|1\/4|0[.,]25)(?:\b|\s|$)/i.test(low)) return 0.5;
  if (/^(?:½|1\/2|0[.,]5|half(?:\s+action)?|пд\.?|полуд[а-яё.]*)(?:\b|\s|$)/i.test(low)) return 1;
  if (/^(?:full(?:\s+action)?|д\.?|пол(?:н[а-яё.]*)?\.?)(?:\s+(?:action|actions|действ[а-яё.]*))?$/i.test(low)) return 2;

  const halfMatch = low.match(
    /^(\d+(?:[.,]\d+)?)\s*(?:half(?:\s+actions?)?|пд\.?|полуд[а-яё.]*)$/i
  );
  if (halfMatch) {
    const num = parseFloat(halfMatch[1].replace(",", "."));
    if (Number.isFinite(num) && num >= 0) {
      return Math.round(num);
    }
  }

  const fullMatch = low.match(
    /^(\d+(?:[.,]\d+)?)\s*(?:full(?:\s+actions?)?|пол(?:н[а-яё.]*)?\.?(?:\s+действ[а-яё.]*)?|д\.?|actions?|ход[а-яё.]*)?$/i
  );
  if (fullMatch) {
    const num = parseFloat(fullMatch[1].replace(",", "."));
    if (Number.isFinite(num) && num >= 0) {
      return Math.round(num * 2);
    }
  }
  return null;
}

function formatReloadLabel(halfActions) {
  if (halfActions === null) return "—";
  if (halfActions <= 0) return "Свободное (Free)";
  if (halfActions < 1) return "¼ действия";
  if (halfActions === 1) return "Полудействие (Half)";
  if (halfActions === 2) return "Полное действие (Full)";
  const fulls = Math.floor(halfActions / 2);
  const fullWord = pluralRu(fulls, "Полное", "Полных", "Полных");
  if (halfActions % 2 === 0) return `${fulls} ${fullWord} (${fulls} Full)`;
  return `${fulls} ${fullWord} + Полудействие`;
}

/** Рассчитать реальную стоимость перезарядки оружия с учётом таланта Rapid Reload. */
export function reloadActionCost(weapon, actor) {
  const raw = String(weapon?.system?.reload ?? "").trim();
  const baseHalfActions = parseReloadToHalfActions(raw);
  const hasRapidReload = hasItemBySlugOrPattern(actor, {
    slug: "rapid-reload",
    pattern: /\bRapid Reload\b|Быстрая Перезарядка/i,
    types: ["talent", "ability"]
  });

  const rigAmmo = countRigReloadMagazines(actor, weapon);
  if (baseHalfActions === null) {
    return {
      raw,
      baseHalfActions: 0,
      effectiveHalfActions: 0,
      baseLabel: "—",
      effectiveLabel: "—",
      hasRapidReload,
      reduced: false,
      backpackPenalty: false,
      rigAmmo
    };
  }

  const loader = ordinatorLoader(actor);
  let effectiveHalfActions = Math.max(0, baseHalfActions - (loader ? 2 : 0));
  if (hasRapidReload && effectiveHalfActions > 0) {
    effectiveHalfActions = Math.floor(effectiveHalfActions / 2);
  }
  const backpackPenalty = Boolean(rigAmmo.onlyInBackpack);
  if (backpackPenalty) {
    effectiveHalfActions += 2;
  }

  return {
    raw,
    baseHalfActions,
    effectiveHalfActions,
    baseLabel: formatReloadLabel(baseHalfActions),
    effectiveLabel: formatReloadLabel(effectiveHalfActions),
    loader,
    hasRapidReload,
    reduced: effectiveHalfActions < baseHalfActions,
    backpackPenalty,
    rigAmmo
  };
}

/** Проверить, может ли персонаж выхватить оружие Свободным действием через Quick Draw (с учётом реальной разгрузки). */
export function canQuickDraw(actor, weapon) {
  const hasTalent = hasItemBySlugOrPattern(actor, {
    slug: "quick-draw",
    pattern: /\bQuick Draw\b|Быстрое Выхватывание/i,
    types: ["talent", "ability"]
  });
  const rigState = weapon ? resolveWeaponRigState(actor, weapon) : null;
  if (rigState?.inBackpack) {
    return {
      allowed: false,
      hasTalent,
      actionCost: "full",
      noMoveOnDraw: false,
      rigState,
      reason: rigState.drawHint
    };
  }
  if (!hasTalent) {
    return {
      allowed: false,
      hasTalent: false,
      actionCost: "half",
      noMoveOnDraw: Boolean(rigState?.noMoveOnDraw),
      rigState,
      reason: rigState?.noMoveOnDraw
        ? `${rigState.drawHint} (нет Quick Draw)`
        : "Нет таланта Quick Draw / Быстрое Выхватывание."
    };
  }
  if (!weapon) {
    return { allowed: false, hasTalent: true, actionCost: "half", noMoveOnDraw: false, rigState: null, reason: "Оружие не указано." };
  }

  const rigComfort = lightningFingers(actor, weapon) ? "normal" : rigState?.stowed
    ? rigState.comfort
    : String(weapon.system?.rigComfort || actor?.system?.rigComfort || "normal");
  if (rigComfort === "veryAwkward") {
    return {
      allowed: false,
      hasTalent: true,
      actionCost: "half",
      noMoveOnDraw: true,
      rigState,
      reason: rigState?.drawHint || "Очень неудобная разгрузка блокирует Quick Draw и перемещение в Ход снятия/укладки."
    };
  }
  if (rigComfort === "awkward") {
    return {
      allowed: false,
      hasTalent: true,
      actionCost: "half",
      noMoveOnDraw: false,
      rigState,
      reason: rigState?.drawHint || "Неудобная разгрузка блокирует Quick Draw."
    };
  }

  const cls = String(weapon.system?.weaponClass || "melee").toLowerCase();
  if (cls === "pistol" || cls === "basic" || cls === "thrown") {
    return {
      allowed: true,
      hasTalent: true,
      actionCost: "free",
      noMoveOnDraw: false,
      rigState,
      reason: rigState?.stowed ? `Quick Draw: Свободное действие (${rigState.slotNote || rigState.rigName}).` : "Quick Draw: Свободное действие."
    };
  }
  if (cls === "melee" && (isOneHandedWeapon(weapon) || potenceActive(weapon, actor))) {
    return {
      allowed: true,
      hasTalent: true,
      actionCost: "free",
      noMoveOnDraw: false,
      rigState,
      reason: rigState?.stowed
        ? `Quick Draw: одноручное рукопашное — Свободное действие (${rigState.slotNote || rigState.rigName}).`
        : "Quick Draw: одноручное рукопашное — Свободное действие."
    };
  }

  return {
    allowed: false,
    hasTalent: true,
    actionCost: "half",
    noMoveOnDraw: false,
    rigState,
    reason: `Quick Draw не действует на класс «${cls}» / двуручное оружие.`
  };
}

/** Собрать экипированное оружие и валидные пары для боя с двух рук. */
export function collectTwoWeaponPairs(actor) {
  const equipped = actorItems(actor).filter(i => i.type === "weapon" && i.system?.equipped);
  const outgun = hasChaosRule(actor, "outgun");
  const oneHanded = equipped.filter(w => isOneHandedWeapon(w) || potenceActive(w, actor)
    || (outgun && w.system?.weaponClass === "basic"));

  const savedMain = getFlag(actor, NS, "hudMainHand");
  const savedOff = getFlag(actor, NS, "hudOffHand");

  const defaultMain = oneHanded.find(w => w.id === savedMain) || oneHanded[0] || null;
  const defaultOff = oneHanded.find(w => w.id === savedOff && w.id !== defaultMain?.id)
    || oneHanded.find(w => w.id !== defaultMain?.id)
    || null;

  const pairs = [];
  for (const primary of oneHanded) {
    for (const offhand of oneHanded) {
      if (primary.id && offhand.id && primary.id === offhand.id) continue;
      if (primary === offhand) continue;
      pairs.push({
        primary,
        offhand,
        penalty: calcTwoWeaponPenalty(actor, primary, offhand)
      });
    }
  }

  const { extraArms } = resolveCombatTraits(actor);
  const maxHands = extraArms > 0 ? (1 + extraArms) : 2;
  const freeHandSwitch = extraArms > 0 && (extraArms % 2 === 1);

  return {
    equipped,
    oneHanded,
    pairs,
    extraArms,
    maxHands,
    freeHandSwitch,
    defaultMainId: defaultMain?.id || "",
    defaultOffId: defaultOff?.id || ""
  };
}

/** Проверить, готово ли стрелковое оружие к выстрелу (патроны в магазине и подзарядка Recharge). */
export function validateRangedAttackReady(weapon) {
  if (!weapon) return { ok: true, reason: "" };
  const sys = weapon.system || {};
  const isMelee = isMeleeWeapon(weapon);
  const isThrown = isThrownWeapon(weapon);
  if (isMelee || isThrown) return { ok: true, reason: "" };

  const magMax = Number(sys.effectiveClip ?? sys.magazineMax) || 0;
  const magCur = Number(sys.magazineCur) || 0;
  if (magMax > 0 && magCur <= 0) {
    return { ok: false, reason: `${weapon.name}: магазин пуст — сначала перезарядите!` };
  }
  if (sys.needsRecharge) {
    return { ok: false, reason: `${weapon.name}: оружие на подзарядке в этот Ход.` };
  }
  return { ok: true, reason: "" };
}

/** Собрать суммарный attackMod (+ singleShotMod для одиночных выстрелов) модификаций оружия. */
function computeLocalWeaponModAttack(actor, weapon, rofMode = "melee") {
  if (!actor || !weapon?.id) return 0;
  let sum = 0;
  for (const item of actorItems(actor)) {
    if (item.type === "weaponMod" && item.system?.installedOn === weapon.id) {
      sum += Number(item.system?.effects?.attackMod) || 0;
      if (rofMode === "single") {
        sum += Number(item.system?.effects?.singleShotMod) || 0;
      }
    }
  }
  return sum;
}

function findLoadedAmmo(actor, weapon) {
  const ammoId = weapon?.system?.loadedAmmoId;
  if (!ammoId) return null;
  if (typeof actor?.items?.get === "function") return actor.items.get(ammoId) || null;
  return actorItems(actor).find(i => i.id === ammoId) || null;
}

/** Чистый расчёт эффективного порога одной руки в парной атаке (вкл. singleShotMod для одиночных выстрелов). */
export function computeTwoWeaponAttackThreshold(actor, weapon, handPenalty = 0, extraMod = 0, opts = {}) {
  const isMelee = isMeleeWeapon(weapon);
  const isThrown = isThrownWeapon(weapon);
  const charKey = isMelee ? "ws" : "bs";
  const rofMode = opts.rofMode || (isMelee ? "melee" : (isThrown ? "throw" : "single"));

  const statTotal = Number(actor?.system?.characteristics?.[charKey]?.total ?? actor?.system?.characteristics?.[charKey]?.value ?? 0) || 0;
  const atkBonus = Number(weapon?.system?.attackBonus) || 0;
  const qMod = isMelee ? (QUALITY_MELEE_MOD[String(weapon?.system?.quality || "common").toLowerCase()] ?? 0) : 0;
  const singleShotExtra = rofMode === "single" ? (Number(opts.singleShotMod) || 0) : 0;
  const modAttackMod = opts.modAttackMod !== undefined
    ? ((Number(opts.modAttackMod) || 0) + singleShotExtra)
    : (computeLocalWeaponModAttack(actor, weapon, rofMode) + singleShotExtra);
  const wpAttackMod = Number(opts.wpAttackMod) || 0;
  const loadedAmmo = findLoadedAmmo(actor, weapon);
  const ammoMod = isMelee ? 0 : (Number(loadedAmmo?.system?.attackMod) || 0);
  const stanceBonus = (isMelee && actor?.system?.meleeStance === "aggressive") ? 10 : 0;
  const rofBonus = rofMode === "throw" ? 0
    : rofMode === "semi" ? 0
    : rofMode === "full" ? -10
    : 10;

  const fat = evaluateFatiguePenalty(actor, charKey);
  const cond = actor?.system?.conditions || {};
  const pronePen = (isMelee && cond.prone) ? -20 : 0;
  const pinnedPen = (!isMelee && cond.pinned) ? -20 : 0;
  const blinded = Boolean(cond.blinded);
  const autoFailBlinded = !isMelee && blinded;
  const blindedPen = blinded ? (isMelee ? -30 : -99) : 0;
  const talentMod = Number(opts.talentMod) || 0;
  const commandBonus = Number(opts.commandBonus) || 0;
  const aimBonus = Number(opts.aimBonus) || 0;
  const rangeMod = Number(opts.rangeMod) || 0;
  const targetMod = Number(opts.targetMod) || 0;
  const defensiveBlocked = Boolean(MELEE_STANCES[actor?.system?.meleeStance || "standard"]?.noAttack);

  const threshold = autoFailBlinded
    ? 0
    : statTotal + atkBonus + qMod + modAttackMod + wpAttackMod + ammoMod
      + stanceBonus + rofBonus + fat.penalty + pronePen + pinnedPen + blindedPen
      + talentMod + commandBonus + aimBonus + rangeMod + targetMod
      + (Number(handPenalty) || 0) + (Number(extraMod) || 0);

  return {
    charKey,
    rofMode,
    statTotal,
    atkBonus,
    qMod,
    modAttackMod,
    wpAttackMod,
    ammoMod,
    stanceBonus,
    rofBonus,
    fatiguePenalty: fat.penalty,
    pronePen,
    pinnedPen,
    blindedPen,
    talentMod,
    commandBonus,
    aimBonus,
    rangeMod,
    defensiveBlocked,
    autoFailBlinded,
    threshold
  };
}
