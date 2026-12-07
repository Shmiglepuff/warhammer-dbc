// module/automation/combat/two-weapon.mjs
// Бой двумя оружиями (Two-Weapon Fighting), Быстрая перезарядка (Rapid Reload),
// Быстрое выхватывание (Quick Draw) и диалог парной атаки на Foundry DialogV2.

import {
  NS,
  esc,
  formatSigned,
  getFlag,
  actorItems,
  findItemsBySlugOrPattern,
  hasItemBySlugOrPattern,
  evaluateDice,
  pluralRu,
  postChatCard
} from "../core/utils.mjs";
import { parseGrips, MELEE_STANCES } from "../../constants/combat.mjs";
import { talentAttackContext } from "../../constants/talent-mechanics.mjs";
import { getCommandModifiers } from "../../combat/command.mjs";
import { _executeAttackRoll } from "../../combat/attack.mjs";
import { getModEffects, mergeWeaponPropEntries } from "../../combat/weapon-mods.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "../../combat/weapon-properties.mjs";
import { evaluateFatiguePenalty } from "./reaction-tracker.mjs";
import { evalD100Test } from "./turn-automation.mjs";

const QUALITY_MELEE_MOD = Object.freeze({
  poor: -10,
  common: 0,
  good: 5,
  best: 10
});

// ── Классификаторы оружия для парных талантов и Quick Draw ───────────────────

export function isMeleeWeapon(weapon) {
  if (!weapon) return true; // Безоружный / кулак
  const cls = String(weapon.system?.weaponClass || "melee").toLowerCase();
  return cls === "melee";
}

export function isRangedWeapon(weapon) {
  if (!weapon) return false;
  const cls = String(weapon.system?.weaponClass || "").toLowerCase();
  return cls !== "" && cls !== "melee";
}

export function isPistolWeapon(weapon) {
  if (!weapon) return false;
  const cls = String(weapon.system?.weaponClass || "").toLowerCase();
  return cls === "pistol" || /пистолет|\bpistol\b/i.test(String(weapon.name || ""));
}

export function isThrownWeapon(weapon) {
  if (!weapon) return false;
  const cls = String(weapon.system?.weaponClass || "").toLowerCase();
  return cls === "thrown" || /метател|\bthrown\b/i.test(String(weapon.name || ""));
}

export function isKnifeWeapon(weapon) {
  if (!weapon) return false;
  const sys = weapon.system || {};
  return /(^|;)\s*Нож/i.test(String(sys.special || ""))
    || String(sys.profileLabel || "").toLowerCase() === "нож"
    || String(sys.weaponSubtype || "").toLowerCase() === "knife"
    || /Нож|Кинжал|Стилет|\bKnife\b|\bDagger\b|\bStiletto\b/i.test(String(weapon.name || ""));
}

export function isSwordWeapon(weapon) {
  if (!weapon || !isMeleeWeapon(weapon) || isKnifeWeapon(weapon)) return false;
  const sys = weapon.system || {};
  return /(^|;)\s*Меч/i.test(String(sys.special || ""))
    || String(sys.profileLabel || "").toLowerCase() === "меч"
    || String(sys.weaponSubtype || "").toLowerCase() === "sword"
    || /Меч|Клинок|Сабл|Шпаг|Рапир|Гладиус|Катан|Клеймор|\bSword\b|\bSabre\b|\bSaber\b|\bRapier\b|\bGladius\b|\bKatana\b|\bFalchion\b|\bCutlass\b|\bChainsword\b|\bPowersword\b/i.test(String(weapon.name || ""));
}

export function isFistOrUnarmedWeapon(weapon) {
  if (!weapon) return true;
  const sys = weapon.system || {};
  return Boolean(sys.unarmed)
    || String(sys.profileLabel || "").toLowerCase() === "кулак"
    || String(sys.weaponSubtype || "").toLowerCase() === "fist"
    || /Кулак|Кастет|Цестус|Безоруж|\bFist\b|\bUnarmed\b|\bKnuckle\b|\bCestus\b/i.test(String(weapon.name || ""));
}

/** Можно ли держать оружие в одной руке (для парного боя и Quick Draw). */
export function isOneHandedWeapon(weapon) {
  if (!weapon) return true;
  const sys = weapon.system || {};
  const cls = String(sys.weaponClass || "melee").toLowerCase();
  if (["heavy", "stationary", "launcher"].includes(cls)) return false;
  if (cls === "pistol" || cls === "thrown") return true;
  if (cls === "basic") return false;
  if (sys.twoHanded === true) return false;
  const grips = String(sys.grips ?? sys.grip ?? "").trim();
  if (grips) {
    const tokens = parseGrips(grips);
    const has1h = tokens.some(t => ["1р", "П+Л", "П", "Л", "Кл"].includes(t))
      || /(?:^|[\s(,[\]/])(?:1р|1h|П\+Л|П|Л|Кл)(?=$|[\s),[\]/])/i.test(grips);
    const has2h = tokens.includes("2р")
      || /(?:^|[\s(,[\]/])(?:2р|2h)(?=$|[\s),[\]/])/i.test(grips);
    if (has2h && !has1h) return false;
  }
  return true;
}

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

// ── 1. Расчёт штрафов боя двумя оружиями ─────────────────────────────────────

/**
 * Рассчитать штрафы за атаку двумя оружиями по правилам DoomBC Core.
 */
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

  const matchedTalents = [];
  const notes = [];

  if (hasTWM) {
    matchedTalents.push("Two-Weapon Master (0)");
    notes.push("Two-Weapon Master полностью снимает штрафы за бой двумя оружиями.");
    return {
      mainHandPenalty: 0,
      offHandPenalty: 0,
      dualBasePenalty: 0,
      offhandExtraPenalty: 0,
      hasTwoWeaponWielder: hasTWW,
      hasTwoWeaponMaster: true,
      hasAmbidextrous,
      canCombineAction: true,
      matchedTalents,
      notes
    };
  }

  let dualPenalty = -20;
  let reduction = 0;

  if (hasTWW) {
    matchedTalents.push("Two-Weapon Wielder");
  } else {
    notes.push("Без Two-Weapon Wielder нельзя объединять атаки в одно действие.");
  }

  if (hasAmbidextrous) {
    reduction += 10;
    matchedTalents.push("Ambidextrous (+10)");
  }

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
      matches: () => isPistolWeapon(primaryWeapon) && isPistolWeapon(offhandWeapon)
    },
    {
      slug: "sidearm",
      pattern: /\bSidearm\b|Запасной Ствол/i,
      label: "Sidearm (+10)",
      matches: () => (isPistolWeapon(primaryWeapon) && isMeleeWeapon(offhandWeapon))
        || (isPistolWeapon(offhandWeapon) && isMeleeWeapon(primaryWeapon))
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
  const offhandExtraPenalty = (!hasTWW && !hasAmbidextrous) ? -20 : 0;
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
    canCombineAction: hasTWW,
    matchedTalents,
    notes
  };
}

// ── 2. Перезарядка (Rapid Reload) и Быстрое выхватывание (Quick Draw) ────────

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

/**
 * Рассчитать реальную стоимость перезарядки оружия с учётом таланта Rapid Reload.
 * Rapid Reload делит время вдвое: Half → Free, Full → Half, 2 Full → 1 Full.
 */
export function reloadActionCost(weapon, actor) {
  const raw = String(weapon?.system?.reload ?? "").trim();
  const baseHalfActions = parseReloadToHalfActions(raw);
  const hasRapidReload = hasItemBySlugOrPattern(actor, {
    slug: "rapid-reload",
    pattern: /\bRapid Reload\b|Быстрая Перезарядка/i,
    types: ["talent", "ability"]
  });

  if (baseHalfActions === null) {
    return {
      raw,
      baseHalfActions: 0,
      effectiveHalfActions: 0,
      baseLabel: "—",
      effectiveLabel: "—",
      hasRapidReload,
      reduced: false
    };
  }

  let effectiveHalfActions = baseHalfActions;
  if (hasRapidReload && baseHalfActions > 0) {
    effectiveHalfActions = baseHalfActions <= 1 ? 0 : Math.floor(baseHalfActions / 2);
  }

  return {
    raw,
    baseHalfActions,
    effectiveHalfActions,
    baseLabel: formatReloadLabel(baseHalfActions),
    effectiveLabel: formatReloadLabel(effectiveHalfActions),
    hasRapidReload,
    reduced: effectiveHalfActions < baseHalfActions
  };
}

/**
 * Проверить, может ли персонаж выхватить оружие Свободным действием через Quick Draw.
 */
export function canQuickDraw(actor, weapon) {
  const hasTalent = hasItemBySlugOrPattern(actor, {
    slug: "quick-draw",
    pattern: /\bQuick Draw\b|Быстрое Выхватывание/i,
    types: ["talent", "ability"]
  });
  if (!hasTalent) {
    return { allowed: false, hasTalent: false, actionCost: "half", reason: "Нет таланта Quick Draw / Быстрое Выхватывание." };
  }
  if (!weapon) {
    return { allowed: false, hasTalent: true, actionCost: "half", reason: "Оружие не указано." };
  }

  const rigComfort = String(weapon.system?.rigComfort || actor?.system?.rigComfort || "normal");
  if (rigComfort === "awkward" || rigComfort === "veryAwkward") {
    return { allowed: false, hasTalent: true, actionCost: "half", reason: "Неудобная разгрузка блокирует Quick Draw." };
  }

  const cls = String(weapon.system?.weaponClass || "melee").toLowerCase();
  if (cls === "pistol" || cls === "basic" || cls === "thrown") {
    return { allowed: true, hasTalent: true, actionCost: "free", reason: "Quick Draw: Свободное действие." };
  }
  if (cls === "melee" && isOneHandedWeapon(weapon)) {
    return { allowed: true, hasTalent: true, actionCost: "free", reason: "Quick Draw: одноручное рукопашное — Свободное действие." };
  }

  return {
    allowed: false,
    hasTalent: true,
    actionCost: "half",
    reason: `Quick Draw не действует на класс «${cls}» / двуручное оружие.`
  };
}

// ── 3. Подбор пар экипированного оружия ──────────────────────────────────────

/** Собрать экипированное оружие и валидные пары для боя с двух рук. */
export function collectTwoWeaponPairs(actor) {
  const equipped = actorItems(actor).filter(i => i.type === "weapon" && i.system?.equipped);
  const oneHanded = equipped.filter(isOneHandedWeapon);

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

  return {
    equipped,
    oneHanded,
    pairs,
    defaultMainId: defaultMain?.id || "",
    defaultOffId: defaultOff?.id || ""
  };
}

// ── 4. Чистый расчёт порога и проверка готовности стрелкового оружия ─────────

/** Проверить, готово ли стрелковое оружие к выстрелу (патроны в магазине и подзарядка Recharge). */
export function validateRangedAttackReady(weapon) {
  if (!weapon) return { ok: true, reason: "" };
  const sys = weapon.system || {};
  const isMelee = isMeleeWeapon(weapon);
  const isThrown = isThrownWeapon(weapon);
  if (isMelee || isThrown) return { ok: true, reason: "" };

  const magMax = Number(sys.magazineMax) || 0;
  const magCur = Number(sys.magazineCur) || 0;
  if (magMax > 0 && magCur <= 0) {
    return { ok: false, reason: `${weapon.name}: магазин пуст — сначала перезарядите!` };
  }
  if (sys.needsRecharge) {
    return { ok: false, reason: `${weapon.name}: оружие на подзарядке в этот Ход.` };
  }
  return { ok: true, reason: "" };
}

/** Собрать суммарный attackMod установленных модификаций оружия (fallback для среды без Foundry). */
function computeLocalWeaponModAttack(actor, weapon) {
  if (!actor || !weapon?.id) return 0;
  let sum = 0;
  for (const item of actorItems(actor)) {
    if (item.type === "weaponMod" && item.system?.installedOn === weapon.id) {
      sum += Number(item.system?.effects?.attackMod) || 0;
    }
  }
  return sum;
}

/** Найти заряженный боеприпас актора (работает и с Collection, и с Array). */
function findLoadedAmmo(actor, weapon) {
  const ammoId = weapon?.system?.loadedAmmoId;
  if (!ammoId) return null;
  if (typeof actor?.items?.get === "function") return actor.items.get(ammoId) || null;
  return actorItems(actor).find(i => i.id === ammoId) || null;
}

/**
 * Чистый расчёт эффективного порога одной руки в парной атаке.
 */
export function computeTwoWeaponAttackThreshold(actor, weapon, handPenalty = 0, extraMod = 0, opts = {}) {
  const isMelee = isMeleeWeapon(weapon);
  const isThrown = isThrownWeapon(weapon);
  const charKey = isMelee ? "ws" : "bs";
  const rofMode = isMelee ? "melee" : (isThrown ? "throw" : "single");

  const statTotal = Number(actor?.system?.characteristics?.[charKey]?.total ?? actor?.system?.characteristics?.[charKey]?.value ?? 0) || 0;
  const atkBonus = Number(weapon?.system?.attackBonus) || 0;
  const qMod = isMelee ? (QUALITY_MELEE_MOD[String(weapon?.system?.quality || "common").toLowerCase()] ?? 0) : 0;
  const modAttackMod = opts.modAttackMod !== undefined
    ? (Number(opts.modAttackMod) || 0)
    : computeLocalWeaponModAttack(actor, weapon);
  const wpAttackMod = Number(opts.wpAttackMod) || 0;
  const loadedAmmo = findLoadedAmmo(actor, weapon);
  const ammoMod = isMelee ? 0 : (Number(loadedAmmo?.system?.attackMod) || 0);
  const stanceBonus = (isMelee && actor?.system?.meleeStance === "aggressive") ? 10 : 0;
  const rofBonus = rofMode === "throw" ? 0 : 10;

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
  const defensiveBlocked = Boolean(MELEE_STANCES[actor?.system?.meleeStance || "standard"]?.noAttack);

  const threshold = autoFailBlinded
    ? 0
    : statTotal + atkBonus + qMod + modAttackMod + wpAttackMod + ammoMod
      + stanceBonus + rofBonus + fat.penalty + pronePen + pinnedPen + blindedPen
      + talentMod + commandBonus + aimBonus + rangeMod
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

// ── 5. Диалог парной атаки (Foundry v13/v14 DialogV2, без jQuery) ────────────

/** Выполнить одну из парных атак через _executeAttackRoll системы или фоллбэк-карточку. */
async function runSingleHandAttack(actor, weapon, handPenalty, extraMod, handLabel) {
  if (MELEE_STANCES[actor?.system?.meleeStance || "standard"]?.noAttack) {
    const reason = `${actor.name}: в Защитной стойке нельзя совершать парную атаку.`;
    globalThis.ui?.notifications?.warn?.(reason);
    return { ok: false, blocked: true, reason };
  }
  const ready = validateRangedAttackReady(weapon);
  if (!ready.ok) {
    globalThis.ui?.notifications?.warn?.(ready.reason);
    return { ok: false, blocked: true, reason: ready.reason };
  }

  let modAttackMod;
  let wpAttackMod = 0;
  let talentMod = 0;
  let commandBonus = 0;
  const isMelee = isMeleeWeapon(weapon);
  try {
    const modFx = getModEffects(actor, weapon);
    modAttackMod = Number(modFx?.attackMod) || 0;
    const merged = mergeWeaponPropEntries(weapon, modFx);
    const wp = aggregateAuto(resolveWeaponPropsList(merged));
    wpAttackMod = Number(wp?.attackMod) || 0;
  } catch {
    // Фоллбэк без Foundry global (foundry.utils.deepClone)
  }
  try {
    const tCtx = talentAttackContext(actor, weapon, { isMelee });
    for (const h of (tCtx?.hit || [])) {
      if (h?.auto && Number.isFinite(Number(h.mod))) talentMod += Number(h.mod);
    }
  } catch {
    // Фоллбэк без провайдеров
  }
  try {
    const cmd = getCommandModifiers(actor, { kind: "attack", isMelee });
    commandBonus = Number(cmd?.bonus) || 0;
  } catch {
    // Вне Foundry
  }

  const calc = computeTwoWeaponAttackThreshold(actor, weapon, handPenalty, extraMod, {
    modAttackMod,
    wpAttackMod,
    talentMod,
    commandBonus
  });

  if (typeof _executeAttackRoll === "function" && typeof globalThis.Roll === "function") {
    await _executeAttackRoll(actor, weapon, calc.charKey, calc.threshold, calc.rofMode, null, {
      attackNote: `Бой двумя оружиями (${handLabel}): ${formatSigned(handPenalty)}${extraMod ? `, доп. ${formatSigned(extraMod)}` : ""}`
    });
    return { ok: true, usedSystem: true, threshold: calc.threshold, calc };
  }

  const dice = await evaluateDice("1d100");
  const test = evalD100Test(dice.total, calc.threshold);
  await postChatCard({
    actor,
    title: `⚔ Парная атака (${handLabel}) — ${weapon.name}`,
    subtitle: `${calc.charKey.toUpperCase()} ${esc(calc.statTotal)} · парное ${esc(formatSigned(handPenalty))} → Порог <b>${esc(calc.threshold)}</b>`,
    lines: [
      `Бросок: <b>${esc(dice.total)}</b> — ${test.success
        ? `<span class="roll-success">Попадание (${esc(test.deg)} СУ)</span>`
        : `<span class="roll-failure">Промах (${esc(test.deg)} СП)</span>`}`
    ],
    rolls: [dice.roll],
    cls: "wda-twf-card"
  });
  return { ok: true, usedSystem: false, threshold: calc.threshold, roll: dice.total, test, calc };
}

/**
 * Открыть чистый DialogV2 выбора пары оружия для Two-Weapon Fighting и выполнить оба броска.
 */
export async function openTwoWeaponDialog(actor) {
  if (!actor) return null;
  if (MELEE_STANCES[actor.system?.meleeStance || "standard"]?.noAttack) {
    globalThis.ui?.notifications?.warn?.(
      `${actor.name}: в Защитной стойке нельзя совершать парную атаку двумя руками.`
    );
    return null;
  }
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  if (!DialogV2) {
    globalThis.ui?.notifications?.warn?.("DialogV2 недоступен в текущей среде.");
    return null;
  }

  const collected = collectTwoWeaponPairs(actor);
  const weapons = collected.oneHanded;
  if (weapons.length < 2) {
    globalThis.ui?.notifications?.warn?.(
      `${actor.name}: для боя двумя оружиями нужно минимум 2 экипированных одноручных оружия.`
    );
    return null;
  }

  const makeOptions = (selectedId) => weapons
    .map(w => `<option value="${esc(w.id)}" ${w.id === selectedId ? "selected" : ""}>${esc(w.name)} (${esc(w.system?.weaponClass || "melee")})</option>`)
    .join("");

  const renderSummaryHtml = (mainW, offW) => {
    if (!mainW || !offW || mainW.id === offW.id) {
      return `<div class="wda-twf-warn">Выберите два разных оружия для основной и неосновной руки.</div>`;
    }
    const pen = calcTwoWeaponPenalty(actor, mainW, offW);
    const mainRld = reloadActionCost(mainW, actor);
    const offRld = reloadActionCost(offW, actor);
    const mainReady = validateRangedAttackReady(mainW);
    const offReady = validateRangedAttackReady(offW);
    const talentsLine = pen.matchedTalents.length
      ? pen.matchedTalents.map(t => `<span class="wda-tag">${esc(t)}</span>`).join(" ")
      : `<span class="wda-muted">Нет профильных талантов</span>`;
    const warnNotes = [
      ...pen.notes,
      ...(!mainReady.ok ? [mainReady.reason] : []),
      ...(!offReady.ok ? [offReady.reason] : [])
    ];
    const notesLine = warnNotes.length
      ? `<div class="wda-twf-note">${warnNotes.map(n => esc(n)).join("<br>")}</div>`
      : "";
    return `
      <div class="wda-twf-stats">
        <div>Основная рука: <b>${esc(formatSigned(pen.mainHandPenalty))}</b>${mainRld.raw ? ` · Перезарядка: ${esc(mainRld.effectiveLabel)}` : ""}</div>
        <div>Неосновная рука: <b>${esc(formatSigned(pen.offHandPenalty))}</b>${offRld.raw ? ` · Перезарядка: ${esc(offRld.effectiveLabel)}` : ""}</div>
        <div class="wda-twf-talents">Таланты: ${talentsLine}</div>
        ${notesLine}
      </div>`;
  };

  const initMain = weapons.find(w => w.id === collected.defaultMainId) || weapons[0];
  const initOff = weapons.find(w => w.id === collected.defaultOffId) || weapons[1];

  const content = `
    <div class="wda-twf-form">
      <div class="wda-field">
        <label for="wda-twf-main">Основная рука</label>
        <select id="wda-twf-main" name="mainWeapon">${makeOptions(initMain?.id)}</select>
      </div>
      <div class="wda-field">
        <label for="wda-twf-off">Неосновная рука</label>
        <select id="wda-twf-off" name="offWeapon">${makeOptions(initOff?.id)}</select>
      </div>
      <div class="wda-field">
        <label for="wda-twf-mod">Доп. модификатор (±)</label>
        <input id="wda-twf-mod" name="extraMod" type="number" value="0" step="5"/>
      </div>
      <div id="wda-twf-preview">${renderSummaryHtml(initMain, initOff)}</div>
    </div>`;

  return DialogV2.wait({
    window: { title: `⚔ Бой двумя оружиями — ${actor.name}` },
    classes: ["warhammer-dbc", "dialog", "wda-dialog", "wda-twf-dialog"],
    position: { width: 420 },
    content,
    render: (_ev, dialog) => {
      const root = dialog?.element;
      if (!root) return;
      const selMain = root.querySelector("#wda-twf-main");
      const selOff = root.querySelector("#wda-twf-off");
      const preview = root.querySelector("#wda-twf-preview");
      const updatePreview = () => {
        const m = weapons.find(w => w.id === selMain?.value);
        const o = weapons.find(w => w.id === selOff?.value);
        if (preview) preview.innerHTML = renderSummaryHtml(m, o);
      };
      selMain?.addEventListener("change", updatePreview);
      selOff?.addEventListener("change", updatePreview);
    },
    buttons: [
      {
        action: "attack",
        icon: "fas fa-swords",
        label: "Атаковать двумя руками",
        default: true,
        callback: async (_ev, btn) => {
          const form = btn.form;
          const mainId = form?.querySelector("#wda-twf-main")?.value;
          const offId = form?.querySelector("#wda-twf-off")?.value;
          const extraMod = parseInt(form?.querySelector("#wda-twf-mod")?.value || "0", 10) || 0;
          const mainW = weapons.find(w => w.id === mainId);
          const offW = weapons.find(w => w.id === offId);
          if (!mainW || !offW || mainW.id === offW.id) {
            globalThis.ui?.notifications?.warn?.("Выберите два разных оружия.");
            return null;
          }
          const pen = calcTwoWeaponPenalty(actor, mainW, offW);
          if (!pen.canCombineAction) {
            globalThis.ui?.notifications?.warn?.(
              `${actor.name}: без таланта Two-Weapon Wielder нельзя объединять атаки двумя руками в одно действие.`
            );
            return { ok: false, blocked: true, reason: "no-tww", penalty: pen };
          }
          const r1 = await runSingleHandAttack(actor, mainW, pen.mainHandPenalty, extraMod, "Основная рука");
          const r2 = await runSingleHandAttack(actor, offW, pen.offHandPenalty, extraMod, "Неосновная рука");
          return { penalty: pen, mainResult: r1, offResult: r2 };
        }
      },
      { action: "cancel", label: "Отмена" }
    ],
    rejectClose: false
  });
}
