// module/combat/psy-matrices.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Автоматизация психосиловых и психокостяных матриц (M_PSY + Аэльдари),
//  а также анти-пси модов брони (Гексаграмматические Печати, Духовная Защита,
//  Эгида, Рунические Каналы).
// ═══════════════════════════════════════════════════════════════════════════

import { actorItemsArray } from "../helpers/utils.mjs";
import { getArmorModEffects } from "./armor-mods.mjs";

function _isEquippedWeapon(w) {
  return w?.type === "weapon" && w.system?.equipped !== false;
}

function _isGreyKnight(actor) {
  const sys = actor?.system || {};
  const txt = [
    sys.chapter, sys.archetype, sys.eliteArchetype,
    sys.geneSeed?.chapter, sys.geneSeed?.cultureChapter
  ].filter(Boolean).join(" ");
  if (/Сер[ыа][йх]\s+Рыцар|Grey\s+Knight/i.test(txt)) return true;
  return actorItemsArray(actor).some(i =>
    (i?.type === "armor" && i.system?.equipped && /Эгида|Aegis/i.test(String(i.name || "")))
    || ((i?.type === "trait" || i?.type === "talent") && /Сер[ыа][йх]\s+Рыцар|Grey\s+Knight/i.test(String(i.name || "")))
  );
}

/**
 * Прочитать историю последовательных кастов той же психосилы для «Матрицы Памяти Пути».
 * Возвращает { powerId, streak } (0..3).
 */
export function readPsyMemoryState(actor) {
  let raw = null;
  try {
    raw = typeof actor?.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", "psyMemory")
      : actor?.flags?.["warhammer-dbc"]?.psyMemory;
  } catch {
    raw = actor?.flags?.["warhammer-dbc"]?.psyMemory;
  }
  if (!raw || typeof raw !== "object") return { powerId: "", streak: 0 };
  return {
    powerId: String(raw.powerId || ""),
    streak: Math.max(0, Math.min(3, Math.floor(Number(raw.streak) || 0)))
  };
}

/**
 * Обновить серию последовательных кастов для «Матрицы Памяти Пути» после манифестации.
 */
export async function recordPsyMemoryCast(actor, powerId) {
  if (!actor || !powerId) return { powerId: "", streak: 0 };
  const prev = readPsyMemoryState(actor);
  const id = String(powerId);
  const next = prev.powerId === id
    ? { powerId: id, streak: Math.min(3, prev.streak + 1) }
    : { powerId: id, streak: 1 };
  if (typeof actor.setFlag === "function") {
    await actor.setFlag("warhammer-dbc", "psyMemory", next);
  } else if (typeof actor.update === "function") {
    await actor.update({ "flags.warhammer-dbc.psyMemory": next });
  } else {
    actor.flags ??= {};
    actor.flags["warhammer-dbc"] ??= {};
    actor.flags["warhammer-dbc"].psyMemory = next;
  }
  return next;
}

/**
 * Собрать все активные психоматрицы с экипированного оружия актора и анти-пси / рунные
 * эффекты активных модификаций надетой брони.
 */
export function collectActorPsyMatrices(actor, {
  power = null,
  mode = "normal",
  path = "",
  inWebway = false,
  eldarCount = 0,
  useFocus = false,
  disciplineMatch = false
} = {}) {
  const out = {
    matrices: [],
    safeOnly: false,
    blockFrenzyCast: false,
    safeExtraEpr: 0,
    infiniteCycleSafe: false,
    bestFocusBoost: false,
    focusExtraEpr: 0,
    disciplineReservoirEpr: 0,
    runeBattleSustainDelta: 0,
    memoryBonus: 0,
    hasPathMemory: false,
    crystalBonusPR: 0,
    crystalPhenMod: 0,
    webwayEpr: 0,
    webwayTestMod: 0,
    orpheusAdv: false,
    tantalusActive: false,
    galateaAllowsSorcerer: false,
    twinsTwoBlades: false,
    silentManifest: false,
    extraRuneSlots: 0,
    runePrBonus: 0,
    armorPsyPenalty: 0,
    eprBonus: 0,
    testMod: 0,
    phenMod: 0,
    notes: [],
    soulBurn: {
      aspera: false,
      nova: false,
      witchMatrix: false,
      echo: false,
      semerkhet: false,
      tracker: false,
      pankration: false
    }
  };
  if (!actor) return out;

  const items = actorItemsArray(actor);
  const equippedWeapons = new Map();
  for (const it of items) {
    if (_isEquippedWeapon(it) && (it.id || it._id)) {
      equippedWeapons.set(it.id ?? it._id, it);
    }
  }

  const disc = String(power?.system?.discipline || "").toLowerCase();
  const powerId = String(power?.id ?? power?._id ?? "");
  const isFocusPath = Boolean(useFocus || path === "psychofocus" || path === "sigilliteRunes");

  // 1) Матрицы, установленные на экипированное оружие
  for (const mod of items) {
    if (mod?.type !== "weaponMod") continue;
    const hostId = mod.system?.installedOn;
    if (!hostId || !equippedWeapons.has(hostId)) continue;
    const host = equippedWeapons.get(hostId);
    const nm = String(mod.name || "");
    const hostIsFocus = /Психофокус|Пси-?фокус|Psy-?Focus|Psychic\s+Focus|Посох|Staff/i.test(String(host?.name || ""))
      || (host?.system?.weaponProps || []).some(p => p?.key === "psyFocus" || p?.key === "psychofocus");

    if (/Матрица\s+Безопасного\s+Пути|Matrix\s+of\s+the\s+Safe\s+Path/i.test(nm)) {
      out.matrices.push(nm);
      out.safeOnly = true;
      out.blockFrenzyCast = true;
      if (mode === "safe") {
        out.safeExtraEpr += 1;
        out.eprBonus += 1;
        out.notes.push("Матрица Безопасного Пути: +1 эPR в Безопасном режиме (другие режимы и каст в Ярости недоступны).");
      } else {
        out.notes.push("Матрица Безопасного Пути: допустим только Безопасный режим.");
      }
    } else if (/Матрица\s+Бесконечного\s+Цикла|Infinite\s+Cycle/i.test(nm)) {
      out.matrices.push(nm);
      out.infiniteCycleSafe = true;
      if (mode === "safe") {
        out.notes.push("Матрица Бесконечного Цикла: Безопасный режим — эPR = тPR и автоуспех (СУ = тPR).");
      }
    } else if (/Матрица\s+Психокостяного\s+Проводника|Wraithbone\s+Conduit\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.bestFocusBoost = true;
      if (hostIsFocus) {
        out.focusExtraEpr += 1;
        out.eprBonus += 1;
        out.notes.push("Матрица Психокостяного Проводника: психофокус +5 (+15/+20) и +1 эPR (оружие уже психофокус).");
      } else if (isFocusPath) {
        out.notes.push("Матрица Психокостяного Проводника: бонус Психофокуса усилен на +5 (+15 успех / +20 крит).");
      }
    } else if (/Матрица\s+Руны\s+Битвы|Rune\s+of\s+Battle\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.runeBattleSustainDelta -= 1;
      if (path === "runeBattle") {
        out.notes.push("Матрица Руны Битвы: цена поддержания психосилы −1 тPR (мин. 0).");
      }
    } else if (/Резервуар\s+Дисциплины|Discipline\s+Reservoir/i.test(nm)) {
      out.matrices.push(nm);
      if (isFocusPath && disciplineMatch) {
        out.disciplineReservoirEpr += 1;
        out.eprBonus += 1;
        out.notes.push("Резервуар Дисциплины: +1 эPR для настроенной дисциплины через Психофокус.");
      }
    } else if (/Матрица\s+Памяти\s+Пути|Path.?s\s+Memory/i.test(nm)) {
      out.matrices.push(nm);
      out.hasPathMemory = true;
      const mem = readPsyMemoryState(actor);
      if (powerId && mem.powerId === powerId && mem.streak > 0) {
        const bonus = Math.min(15, mem.streak * 5);
        out.memoryBonus = Math.max(out.memoryBonus, bonus);
        out.testMod += bonus;
        out.notes.push(`Матрица Памяти Пути (серия ${mem.streak}): +${bonus} к психотесту.`);
      }
    } else if (/Матрица\s+Кристаллического\s+Резонанса|Crystalline\s+Resonance/i.test(nm)) {
      out.matrices.push(nm);
      const count = Math.max(0, Math.floor(Number(eldarCount) || 0));
      const bprAdd = Math.min(10, Math.floor(count / 3));
      if (bprAdd > 0) {
        out.crystalBonusPR += bprAdd;
        out.crystalPhenMod += bprAdd * 5;
        out.eprBonus += bprAdd;
        out.phenMod += bprAdd * 5;
        out.notes.push(`Матрица Кристаллического Резонанса (${count} эльдар): +${bprAdd} PR, +${bprAdd * 5} к Феноменам/Прорывам.`);
      }
    } else if (/Рунно-Связанный\s+Проводник|Rune-?Linked\s+Conduit/i.test(nm)) {
      out.matrices.push(nm);
      out.runePrBonus += 1;
      out.notes.push("Рунно-Связанный Проводник: +1 PR ко всем активным рунам.");
    } else if (/Матрица\s+Пульса\s+Паутины|Webway\s+Pulse/i.test(nm)) {
      out.matrices.push(nm);
      if (inWebway) {
        out.webwayEpr += 2;
        out.webwayTestMod += 10;
        out.eprBonus += 2;
        out.testMod += 10;
        out.notes.push("Матрица Пульса Паутины (в Паутине / ≤100 м от врат): +2 эPR и +10 к психотестам.");
      } else if (disc === "divination" || disc === "toaddivination") {
        out.webwayEpr += 1;
        out.eprBonus += 1;
        out.notes.push("Матрица Пульса Паутины: +1 эPR для психосил Прорицания.");
      }
    } else if (/Матрица\s+Беззвучной\s+Манифестации|Silent\s+Manifestation/i.test(nm)) {
      out.matrices.push(nm);
      if (mode === "safe" || mode === "normal") {
        out.silentManifest = true;
        out.notes.push("Матрица Беззвучной Манифестации: скрытый каст (−20 Awareness на обнаружение).");
      }
    } else if (/Матрица\s+Орфей|Orpheus\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      if (path === "incantation" || path === "sigilliteRunes") {
        out.orpheusAdv = true;
        out.notes.push("Матрица Орфей (Инкантация): Преимущество на психотест, Помеха на встречные тесты цели.");
      }
    } else if (/Матрица\s+Тантал|Tantalus\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.tantalusActive = true;
      if (path === "corpus") {
        out.notes.push("Матрица Тантал (Телесная Конверсия): урон в T 1d5 вместо 1d10 (Астартес/Одержимые — 1d10 и ½▲ СУ).");
      }
    } else if (/Матрица\s+Галатея|Galatea\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.galateaAllowsSorcerer = true;
    } else if (/Матрица\s+Близнецы|Gemini\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.twinsTwoBlades = true;
    } else if (/Матрица\s+Аспера|Aspera\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.soulBurn.aspera = true;
    } else if (/Матрица\s+Нова|Nova\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.soulBurn.nova = true;
    } else if (/Ведьмина\s+Матрица|Witch\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.soulBurn.witchMatrix = true;
    } else if (/Матрица\s+Эхо|Echo\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.soulBurn.echo = true;
    } else if (/Матрица\s+Семерхет|Semerkhet\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.soulBurn.semerkhet = true;
    } else if (/Матрица\s+Преследователь|Pursuer|Tracker\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.soulBurn.tracker = true;
    } else if (/Матрица\s+Панкратион|Pankration\s+Matrix/i.test(nm)) {
      out.matrices.push(nm);
      out.soulBurn.pankration = true;
    }
  }

  // 2) Активные модификации надетой брони: Рунические Каналы (+1 слот рун) и анти-пси штрафы на свои психотесты
  const greyKnight = _isGreyKnight(actor);
  let antiPsyPen = 0;
  const antiPsySources = [];
  for (const arm of items) {
    if (arm?.type !== "armor" || !arm.system?.equipped) continue;
    const fx = getArmorModEffects(actor, arm);
    out.extraRuneSlots += Number(fx.extraRuneSlot) || 0;
    for (const nm of (fx.names || [])) {
      if (/Гексаграмматические\s+Печати|Hexagrammatic\s+Seals/i.test(nm)) {
        antiPsyPen = Math.min(antiPsyPen, -20);
        antiPsySources.push(`${nm} (−20)`);
      } else if (/Духовная\s+Защита|Spirit\s+Ward/i.test(nm)) {
        antiPsyPen = Math.min(antiPsyPen, -20);
        antiPsySources.push(`${nm} (−20)`);
      } else if (/Модификация\s+Эгида|Aegis\s+Modification/i.test(nm) && !greyKnight) {
        antiPsyPen = Math.min(antiPsyPen, -10);
        antiPsySources.push(`${nm} (−10)`);
      }
    }
  }
  if (antiPsyPen < 0) {
    out.armorPsyPenalty = antiPsyPen;
    out.testMod += antiPsyPen;
    out.notes.push(`Анти-варп броня: ${antiPsySources.join(", ")} к собственным психотестам.`);
  }

  return out;
}

/**
 * Проверить, позволяет ли «Матрица Галатея» на данном оружии использовать свойства Force
 * персонажу с чертой/талантом Чернокнижник (Sorcerer) без базового трейта Psyker.
 */
export function hasGalateaForceAccess(actor, weapon) {
  if (!actor || !weapon) return false;
  const items = actorItemsArray(actor);
  const wid = weapon.id ?? weapon._id;
  if (!wid) return false;
  const hasGalatea = items.some(m =>
    m?.type === "weaponMod"
    && m.system?.installedOn === wid
    && (m.system?.effects?.galateaForce || /Матрица\s+Галатея|Galatea\s+Matrix/i.test(String(m.name || "")))
  );
  if (!hasGalatea) return false;
  return items.some(i =>
    (i?.type === "trait" || i?.type === "talent" || i?.type === "ability")
    && /Чернокнижник|Sorcerer|Колдун|Чародей/i.test(String(i.name || ""))
  ) || /Чернокнижник|Sorcerer|Колдун|Чародей/i.test(String(actor.system?.archetype || ""));
}
