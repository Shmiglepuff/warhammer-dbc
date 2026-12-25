// module/helpers/noosphere-hacking.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Чистая (Node-тестируемая) логика Ноосферы, Инфограждения предметов,
//  Электу-Индукторов, Скрапкода, Техзорцизма и Взлома по канону DoomBC Core.
//  Слой L1: импортирует только constants/* и локальные хелперы L1.
// ═════════════════════════════════════════════════════════════════════════════

import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import {
  CYBER_ITEM_TYPE_SET,
  NOOSPHERE_ENVS,
  ELECTRONIC_SECURITY_MAP,
  SCRAPCODE_STATES,
  ELECTOO_SOURCE_MAP,
  ELECTOO_QUALITY_MOD,
  NOOSPHERE_UPLINK_MOD,
  POTENTIA_COIL_CHARGES,
  LEX_INVIOLATE_MOD,
  COG_OCCULTARIS_DOS,
  HACK_METHODS
} from "../constants/noosphere-hacking.mjs";
import { evalTest, testOpts } from "./test.mjs";
import { evaluateFatiguePenalty } from "./fatigue.mjs";
import { evaluateTechIron, normalizeIronQuality } from "./tech-iron.mjs";
import { effectiveImplantQuality, resolveActorFrameState } from "../constants/implant-mechanics.mjs";
import { actorItemsArray } from "./utils.mjs";

const RE_MECHANICUM_IMPLANT_NAME = /mechanicum\s+implant|имплант[а-яё]*\s+механикум|noospheric\s+uplink|ноосферн[а-яё]*\s+(?:подключен|аплинк)|potentia\s+coil|потенциа\s+коил|катушк[а-яё]*\s+потенц|electoo-?inductor|электу-?индуктор|cranial\s+circuit|черепн[а-яё]*\s+цеп|cyber-?mantle|кибер-?мант|electro-?graft|электро-?(?:графт|имплант)|respirator\s+unit|респираторн[а-яё]*\s+блок/i;
const RE_NOOSPHERIC_UPLINK = /noospheric\s+uplink|ноосферн[а-яё]*\s+(?:подключен|аплинк)/i;
const RE_SKITARII_WAR_PLATE = /skitarii\s+war\s+plate|боевые\s+латы\s+скитар|латы\s+скитар/i;
const RE_NOOSPHERIC_EMITTERS = /noospheric\s+emitter|ноосферн[а-яё]*\s+эмиттер/i;
const RE_ELECTOO_INDUCTORS = /electoo-?inductor|электу-?индуктор/i;
const RE_POTENTIA_COIL = /potentia\s+coil|потенциа\s+коил|катушк[а-яё]*\s+потенц/i;
const RE_MANIPULUS_BANKS = /manipulus\s+motive|мотивн[а-яё]*\s+банк/i;
const RE_UNCTOR_COGNIS = /unctor\s+cognis|унктор\s+когнис/i;
const RE_OMNISSIAH_AXE = /omnissiah\s+axe|топор\s+омниссии|ось\s+омниссии/i;
const RE_LEX_INVIOLATE = /lex\s+inviolate|лекс\s+неприкоснов/i;
const RE_SCRAPCODE_FRACTURE = /scrapcode\s+fracture|излом\s+скрапкод/i;
const RE_HASTA_NUMERICA = /hasta\s+numerica|гаста\s+нумерик/i;
const RE_PREHENSILE_DATASPIKE = /prehensile\s+dataspike|цепк[а-яё]*\s+даташип/i;
const RE_COG_OCCULTARIS = /cog\s+occultaris|шестерн[а-яё]*\s+оккультар/i;
const RE_NOOSPHERIC_FIREWALL = /noospheric\s+firewall|ноосферн[а-яё]*\s+файрвол/i;
const RE_COMM_LEACH = /comm\s+leach|комм-?пиявк/i;
const RE_INTERFACE_CONNECT = /\bmiu\b|мысле-?импульс|миу|interface\s+port|интерфейсн[а-яё]*\s+порт|black\s+carapace|ч[её]рн[а-яё]*\s+панцир|electro-?graft|электро-?(?:графт|имплант)|neuroconnector\s+crown|корона\s+нейро/i;

const RE_TALENT_ELECTROVIGOUR = /electrovigour|электрорвен/i;
const RE_TALENT_OMNIMNESIS = /omnimnesis|омнимнезис/i;
const RE_TALENT_GLIMPSE = /glimpse\s+of\s+omniscience|проблеск\s+всеведен/i;
const RE_TALENT_DECOMPILE = /\bdecompile\b|декомпиляц/i;
const RE_TALENT_OVERCLOCK = /\boverclock\b|разгон/i;
const RE_TALENT_CLOUD_COG = /cloud\s+cognition|облачн[а-яё]*\s+когниц/i;
const RE_TALENT_MOTIVE_EUCHARIST = /motive\s+eucharist|мотивн[а-яё]*\s+причаст/i;
const RE_TALENT_VIRTUAL_MEMORY = /virtual\s+memory|виртуальн[а-яё]*\s+памят/i;
const RE_TALENT_DIGITAL_HATRED = /digital\s+hatred|цифров[а-яё]*\s+ненавист/i;
const RE_POWER_INFO_VIGIL = /info\s+vigil|инфо\s+бдени/i;
const RE_POWER_INFO_LEECH = /info\s+leech|инфо\s+пиявк/i;
const RE_POWER_TECHSORCISM_WARD = /techsorcism\s+ward|оберег\s+техзорцизм/i;
const RE_POWER_VOX_WARDING = /vox\s+warding|вокс\s+огражден/i;

const OMNISSIAH_COMBI_BONUS = Object.freeze({ poor: 5, common: 10, good: 15, best: 20, artisan: 20 });
const COMM_LEACH_Q_MOD = Object.freeze({ poor: -10, common: 0, good: 5, best: 10, artisan: 10 });
const NOOSPHERIC_FIREWALL_MOD = Object.freeze({ poor: 0, common: 10, good: 10, best: 20, artisan: 20 });

function isInstalledImplant(item) {
  if (!item || (item.type !== "implant" && item.type !== "cybernetic")) return false;
  if (typeof item.getFlag === "function") return Boolean(item.getFlag("warhammer-dbc", "installed"));
  return Boolean(item.flags?.["warhammer-dbc"]?.installed);
}

function hasTraitOrItem(actor, re, types = null) {
  for (const it of actorItemsArray(actor)) {
    if (types && !types.includes(it.type)) continue;
    if (re.test(String(it.name || ""))) return true;
  }
  return false;
}

/** Проверяет наличие таланта Digital Hatred / Цифровая Ненависть. */
export function actorHasDigitalHatred(actor) {
  return hasTraitOrItem(actor, RE_TALENT_DIGITAL_HATRED, ["talent", "ability", "trait"]);
}

/** Найти установленный имплант/кибернетику актора по regex (с лучшим качеством, учитывая +1Q Максимуса). */
export function findInstalledImplant(actor, re, opts = null) {
  const src = opts?.installedImplants ?? actorItemsArray(actor);
  if (!src.length) return null;
  const rank = { poor: 0, common: 1, good: 2, best: 3, artisan: 3 };
  let qBoost = opts?.frameState ? opts.frameState.qualityBoost : null;
  let best = null;
  for (const it of src) {
    if (!opts?.installedImplants && !isInstalledImplant(it)) continue;
    if (!re.test(String(it.name || ""))) continue;
    if (qBoost === null) qBoost = resolveActorFrameState(actor).qualityBoost;
    const q = normalizeIronQuality(effectiveImplantQuality(it, qBoost));
    if (!best || (rank[q] ?? 1) > (rank[best.quality] ?? 1)) {
      best = { item: it, quality: q };
    }
  }
  return best;
}

/** Нормализовать состояние Ноосферы персонажа (actor.system.noosphere). */
export function normalizeNoosphereState(raw) {
  const s = (raw && typeof raw === "object") ? raw : {};
  const env = NOOSPHERE_ENVS[s.env] ? s.env : "standard";
  return {
    connected: s.connected !== false,
    env,
    peersCount: Math.max(1, Math.min(10, Math.trunc(Number(s.peersCount) || 1))),
    voxNetwork: String(s.voxNetwork || ""),
    voxWard: Math.max(0, Math.trunc(Number(s.voxWard) || 0)),
    scannedRound: Boolean(s.scannedRound),
    infoWhisperX: Math.max(0, Math.trunc(Number(s.infoWhisperX) || 0)),
    techsorcismWardBonus: Math.max(0, Math.trunc(Number(s.techsorcismWardBonus) || 0))
  };
}

/** Нормализовать блок киберзащиты предмета (item.system.cyber). */
export function normalizeItemCyber(raw) {
  const c = (raw && typeof raw === "object") ? raw : {};
  const sc = (c.scrapcode && typeof c.scrapcode === "object") ? c.scrapcode : {};
  const hk = (c.hacked && typeof c.hacked === "object") ? c.hacked : {};
  const secKey = ELECTRONIC_SECURITY_MAP[c.electronicSecurity] ? c.electronicSecurity : "none";
  const scState = SCRAPCODE_STATES[sc.state] ? sc.state : "none";
  return {
    infoWard: Math.max(0, Math.trunc(Number(c.infoWard) || 0)),
    wardedBy: String(c.wardedBy || ""),
    noosphereLinked: Boolean(c.noosphereLinked),
    electronicSecurity: secKey,
    scrapcode: {
      state: scState,
      dos: Math.max(0, Math.trunc(Number(sc.dos) || 0)),
      corBonus: Math.max(0, Math.trunc(Number(sc.corBonus) || 0)),
      ownerName: String(sc.ownerName || ""),
      residualEcho: Boolean(sc.residualEcho)
    },
    hacked: {
      active: Boolean(hk.active),
      mode: String(hk.mode || ""),
      by: String(hk.by || ""),
      dos: Math.max(0, Math.trunc(Number(hk.dos) || 0)),
      roundsLeft: Math.max(0, Math.trunc(Number(hk.roundsLeft) || 0))
    }
  };
}

/** Является ли предмет технологическим объектом, поддерживающим киберзащиту. */
export function isCyberEligibleItem(item) {
  if (!item || !CYBER_ITEM_TYPE_SET.has(item.type)) return false;
  if (item.type === "forcefield" && item.system?.shieldNature === "warp") return false;
  return true;
}

/** Имеет ли актор Импланты Механикум (черта, флаг isTechpriest или установленные базовые импланты). */
export function actorHasMechanicumImplants(actor, opts = null) {
  if (!actor) return false;
  if (actor.system?.isTechpriest) return true;
  if (opts?.traits) {
    for (const it of opts.traits) {
      if (/mechanicum\s+implant|имплант[а-яё]*\s+механикум/i.test(String(it?.name || ""))) return true;
    }
    if (opts.talents) {
      for (const it of opts.talents) {
        if (/mechanicum\s+implant|имплант[а-яё]*\s+механикум/i.test(String(it?.name || ""))) return true;
      }
    }
    if (opts.abilities) {
      for (const it of opts.abilities) {
        if (/mechanicum\s+implant|имплант[а-яё]*\s+механикум/i.test(String(it?.name || ""))) return true;
      }
    }
  } else if (hasTraitOrItem(actor, /mechanicum\s+implant|имплант[а-яё]*\s+механикум/i, ["trait", "ability", "talent"])) {
    return true;
  }
  return Boolean(findInstalledImplant(actor, RE_NOOSPHERIC_UPLINK, opts));
}

/**
 * Можно ли наложить Инфограждение на предмет (DoomBC Core, стр. 368).
 * Запрещено для Имплантов Механикум и подключённой к ним бионики/кибернетики.
 */
export function canItemBeInfoWarded(item, ownerActor = null) {
  if (!item) return { allowed: false, reason: "Предмет не выбран." };
  if (!isCyberEligibleItem(item)) {
    return { allowed: false, reason: "Инфограждение накладывается только на технологические предметы (не чародейские поля и не навыки)." };
  }
  if (RE_MECHANICUM_IMPLANT_NAME.test(String(item.name || ""))) {
    return { allowed: false, reason: "Импланты Механикум нельзя защитить Инфограждением (стр. 368)." };
  }
  if ((item.type === "implant" || item.type === "cybernetic") && isInstalledImplant(item)) {
    const owner = ownerActor || item.parent || null;
    if (owner && actorHasMechanicumImplants(owner)) {
      return {
        allowed: false,
        reason: "Бионику и кибернетику, подключённую к Имплантам Механикум, нельзя защитить Инфограждением (стр. 368)."
      };
    }
  }
  return { allowed: true, reason: "" };
}

/** Эффективное значение навыка с учётом grantedRank, miscBonus и подмены характеристики (напр. Tech-Use (P)). */
export function resolveSkillEffectiveTotal(actor, skillKey, charOverride = null) {
  const sys = actor?.system || {};
  const sk = sys.skills?.[skillKey];
  const defChar = SKILLS_DEF[skillKey]?.char || "int";
  const charKey = charOverride || defChar;
  const charTotal = Number(sys.characteristics?.[charKey]?.total) || 0;
  const r1 = SKILL_RANKS[sk?.rank ?? "untrained"]?.bonus ?? -20;
  const r2 = SKILL_RANKS[sk?.grantedRank ?? "untrained"]?.bonus ?? -20;
  const rankBonus = Math.max(r1, r2);
  const misc = Number(sk?.miscBonus ?? sk?.misc) || 0;
  const computed = charTotal + rankBonus + misc;
  if (!charOverride && sk?.total !== undefined && sk?.total !== null && Number.isFinite(Number(sk.total))) {
    // Если derived уже посчитал total (включая все бонусы предметов/AE), уважаем его (но не ниже computed если grantedRank выше).
    return Math.max(Number(sk.total), computed);
  }
  return computed;
}

/** Профиль подключения к Ноосфере (Ноосферное Подключение vs Фид Лат Скитарии, стр. 20 и 368). */
export function computeNoosphereUplinkProfile(actor, opts = null) {
  const uplink = findInstalledImplant(actor, RE_NOOSPHERIC_UPLINK, opts);
  const hasMechTrait = uplink ? true : actorHasMechanicumImplants(actor, opts);
  const armorSrc = opts?.equippedArmor ?? actorItemsArray(actor);
  const hasFeed = Boolean(
    findInstalledImplant(actor, RE_SKITARII_WAR_PLATE, opts)
    || armorSrc.some(i => i.type === "armor" && i.system?.equipped && RE_SKITARII_WAR_PLATE.test(String(i.name || "")))
  );
  const hasUplink = Boolean(uplink || hasMechTrait);
  const quality = uplink ? uplink.quality : "common";
  const testMod = hasUplink ? (NOOSPHERE_UPLINK_MOD[quality] ?? 0) : 0;
  return {
    hasUplink,
    hasFeed,
    hasNoosphereAccess: hasUplink || hasFeed,
    canControl: hasUplink, // Стр. 368: только Ноосферное Подключение, НЕ Фид Лат Скитарии!
    quality,
    testMod
  };
}

/** Расчёт стоимости поддержания/генерации Ноосферы за ход (стр. 368 и 272). */
export function computeNoosphereUpkeep(actor, opts = null) {
  const noos = normalizeNoosphereState(actor?.system?.noosphere);
  const envDef = NOOSPHERE_ENVS[noos.env] || NOOSPHERE_ENVS.standard;
  if (!noos.connected) {
    return {
      connected: false,
      env: noos.env,
      envLabel: envDef.label,
      peersCount: noos.peersCount,
      base: 0,
      emittersDiscount: 0,
      total: 0,
      label: "Отключён от Ноосферы"
    };
  }
  // Быстрый путь: стандартная среда имеет базовую стоимость 0 (не требует resolveActorFrameState и поиска имплантов).
  if (noos.env === "standard") {
    return {
      connected: true,
      env: noos.env,
      envLabel: envDef.label,
      peersCount: noos.peersCount,
      base: 0,
      emittersDiscount: 0,
      xenariteFreeXeno: false,
      total: 0,
      label: envDef.short
    };
  }
  const frameState = opts?.frameState || resolveActorFrameState(actor);
  const wastesBase = (noos.env === "wastes" || noos.env === "both")
    ? (noos.peersCount >= 3 ? 0 : (noos.peersCount === 2 ? 1 : 2))
    : 0;
  const xenoEnv = noos.env === "xenoosphere" || noos.env === "both";
  // Фрейм Ксенарита (стр. 274): не тратит ⚙ на расшифровку Ксеноосферы.
  const xenoBase = (xenoEnv && !frameState.freeXenoosphere) ? 1 : 0;
  const base = wastesBase + xenoBase;
  const emitters = base > 0 ? findInstalledImplant(actor, RE_NOOSPHERIC_EMITTERS, opts) : null;
  const emittersDiscount = (emitters && base > 0) ? 1 : 0;
  const total = Math.max(0, base - emittersDiscount);
  const xenariteFreeXeno = Boolean(xenoEnv && frameState.freeXenoosphere);
  const label = total > 0
    ? `${envDef.short}${emittersDiscount ? " (Эмиттеры −1)" : ""}`
    : (xenariteFreeXeno ? `${envDef.short} (Ксенарит 0⚙)` : envDef.short);
  return {
    connected: true,
    env: noos.env,
    envLabel: envDef.label,
    peersCount: noos.peersCount,
    base,
    emittersDiscount,
    xenariteFreeXeno,
    total,
    label
  };
}

/** Базовый заряд Катушки Потенции по Качеству (или 1⚡ от Актуаторных Банков Лат Скитарии). */
export function computePotentiaCoilBaseCharges(actor, opts = null) {
  const coil = findInstalledImplant(actor, RE_POTENTIA_COIL, opts);
  if (coil) return POTENTIA_COIL_CHARGES[coil.quality] ?? 3;
  // Боевые Латы Скитарии (Актуаторные Банки): работают как Потенциа Коил на 1⚡.
  if (findInstalledImplant(actor, RE_SKITARII_WAR_PLATE, opts)) return 1;
  return 0;
}

/** Профиль Электу-Индукторов для зарядки Катушки Потенции (стр. 20, 271, 367). */
export function computeElectooProfile(actor) {
  const ind = findInstalledImplant(actor, RE_ELECTOO_INDUCTORS);
  const hasMech = actorHasMechanicumImplants(actor);
  const quality = ind ? ind.quality : "common";
  const qualityMod = (ind || hasMech) ? (ELECTOO_QUALITY_MOD[quality] ?? 0) : 0;

  const banks = findInstalledImplant(actor, RE_MANIPULUS_BANKS);
  let banksMod = 0;
  let actionLabel = "Полное действие";
  if (banks) {
    if (banks.quality === "poor") { banksMod = 0; actionLabel = "Полудействие"; }
    else if (banks.quality === "common") { banksMod = 20; actionLabel = "Полудействие"; }
    else if (banks.quality === "good") { banksMod = 30; actionLabel = "Полудействие"; }
    else { banksMod = 30; actionLabel = "Свободное действие (4 манипулятора)"; }
  }
  const unctor = findInstalledImplant(actor, RE_UNCTOR_COGNIS);
  const unctorBatteryFree = Boolean(unctor && (unctor.quality === "best" || unctor.quality === "artisan"));

  return {
    available: Boolean(ind || hasMech),
    quality,
    qualityMod,
    banksMod,
    totalMod: qualityMod + banksMod,
    actionLabel,
    unctorBatteryFree
  };
}

/** Сводка киберзащиты, техномистических талантов и ноосферных имплантов актора. */
export function computeActorCyberDefense(actor) {
  const items = actorItemsArray(actor);
  const uplink = computeNoosphereUplinkProfile(actor);
  const noos = normalizeNoosphereState(actor?.system?.noosphere);
  const lex = findInstalledImplant(actor, RE_LEX_INVIOLATE);
  const cogOcc = findInstalledImplant(actor, RE_COG_OCCULTARIS);
  const firewall = findInstalledImplant(actor, RE_NOOSPHERIC_FIREWALL);
  const omniAxe = items.find(i => ["weapon", "gear", "tool"].includes(i.type) && RE_OMNISSIAH_AXE.test(String(i.name || ""))) || null;
  const commLeach = items.find(i => ["gear", "tool"].includes(i.type) && RE_COMM_LEACH.test(String(i.name || ""))) || null;

  const hasSustPower = (re) => items.some(i => i.type === "techPower" && (i.system?.sustained || i.system?.miracleType === "passive") && re.test(String(i.name || "")));
  const hasTalent = (re) => items.some(i => (i.type === "talent" || i.type === "ability" || i.type === "trait") && re.test(String(i.name || "")));

  const ib = Math.max(0, Number(actor?.system?.characteristics?.int?.bonus) || 0);
  const sustainedTechsorcismWard = hasSustPower(RE_POWER_TECHSORCISM_WARD) ? Math.ceil(ib / 2) : 0;
  const techsorcismWardBonus = Math.max(noos.techsorcismWardBonus, sustainedTechsorcismWard);

  return {
    isTechpriest: Boolean(actor?.system?.isTechpriest),
    hasMechanicumImplants: actorHasMechanicumImplants(actor),
    uplink,
    connected: noos.connected,
    techUseTotal: resolveSkillEffectiveTotal(actor, "techUse"),
    techUsePerTotal: resolveSkillEffectiveTotal(actor, "techUse", "per"),
    securityTotal: resolveSkillEffectiveTotal(actor, "security"),
    hasInterfaceConnection: Boolean(
      uplink.hasNoosphereAccess
      || findInstalledImplant(actor, RE_INTERFACE_CONNECT)
      || items.some(i => i.type === "trait" && RE_INTERFACE_CONNECT.test(String(i.name || "")))
    ),
    lexInviolateMod: lex ? (LEX_INVIOLATE_MOD[lex.quality] ?? -20) : 0,
    hasScrapcodeFracture: Boolean(findInstalledImplant(actor, RE_SCRAPCODE_FRACTURE)),
    hasHastaNumerica: Boolean(findInstalledImplant(actor, RE_HASTA_NUMERICA)),
    hasPrehensileDataspike: Boolean(findInstalledImplant(actor, RE_PREHENSILE_DATASPIKE)),
    cogOccultarisDos: cogOcc ? (COG_OCCULTARIS_DOS[cogOcc.quality] ?? 3) : 0,
    noosphericFirewallMod: firewall ? (NOOSPHERIC_FIREWALL_MOD[firewall.quality] ?? 10) : 0,
    omnissiahAxe: omniAxe ? { name: omniAxe.name, quality: normalizeIronQuality(omniAxe.system?.quality), bonus: OMNISSIAH_COMBI_BONUS[normalizeIronQuality(omniAxe.system?.quality)] ?? 10 } : null,
    commLeach: commLeach ? { name: commLeach.name, quality: normalizeIronQuality(commLeach.system?.quality), mod: COMM_LEACH_Q_MOD[normalizeIronQuality(commLeach.system?.quality)] ?? 0 } : null,
    hasInfoVigil: hasSustPower(RE_POWER_INFO_VIGIL),
    hasInfoLeech: hasSustPower(RE_POWER_INFO_LEECH),
    hasVoxWarding: hasSustPower(RE_POWER_VOX_WARDING),
    hasElectrovigour: hasTalent(RE_TALENT_ELECTROVIGOUR),
    hasOmnimnesis: hasTalent(RE_TALENT_OMNIMNESIS),
    hasGlimpseOfOmniscience: hasTalent(RE_TALENT_GLIMPSE),
    hasDecompile: hasTalent(RE_TALENT_DECOMPILE),
    hasOverclock: hasTalent(RE_TALENT_OVERCLOCK),
    hasCloudCognition: hasTalent(RE_TALENT_CLOUD_COG),
    hasMotiveEucharist: hasTalent(RE_TALENT_MOTIVE_EUCHARIST),
    hasDigitalHatred: hasTalent(RE_TALENT_DIGITAL_HATRED),
    virtualMemoryStacks: Math.min(3, items
      .filter(i => i.type === "talent" && RE_TALENT_VIRTUAL_MEMORY.test(String(i.name || "")))
      .reduce((s, i) => s + Math.max(1, Number(i.system?.rating) || 1), 0)),
    techsorcismWardBonus
  };
}

/** Эффективное Инфограждение предмета с учётом Исповеди Скрапкода и Оберега Техзорцизма (стр. 368, 388). */
export function computeItemEffectiveWard(item, ownerActor = null, { attackKind = "nootheurgy", isHeretekOrAlly = false } = {}) {
  const cyber = normalizeItemCyber(item?.system?.cyber);
  const base = cyber.infoWard;
  const notes = [];
  if (base > 0) notes.push(`Инфограждение ${base}`);

  let confessionBonus = 0;
  if (cyber.scrapcode.state === "confession" && !isHeretekOrAlly && cyber.scrapcode.corBonus > 0) {
    confessionBonus = Math.ceil(cyber.scrapcode.corBonus / 2);
    notes.push(`Исповедь Скрапкода +${confessionBonus}`);
  }

  let techsorcismBonus = 0;
  if (["scrapcode", "xenos", "ai"].includes(attackKind) && ownerActor) {
    const def = computeActorCyberDefense(ownerActor);
    if (def.techsorcismWardBonus > 0) {
      techsorcismBonus = def.techsorcismWardBonus;
      notes.push(`Оберег Техзорцизма +${techsorcismBonus}`);
    }
  }

  return {
    total: base + confessionBonus + techsorcismBonus,
    base,
    confessionBonus,
    techsorcismBonus,
    notes
  };
}

/**
 * Расчёт Инфограждения предмета (DoomBC Core, стр. 368):
 * ½ смены, Tech-Use(I)+0 БЕЗ бонусов механических инструментов (кроме Комби-Инструмента Топора Омниссии),
 * Успехи БЕЗ Unnatural I, делятся пополам с округлением вверх: ceil(DoS / 2).
 */
export function evaluateInfoWarding({ actor, item, ownerActor = null, rollValue, extraMod = 0, useOmnissiahAxe = true }) {
  const check = canItemBeInfoWarded(item, ownerActor);
  if (!check.allowed) {
    return { allowed: false, blockedReason: check.reason, success: false, wardRating: 0 };
  }
  const def = computeActorCyberDefense(actor);
  const baseTech = def.techUseTotal;
  const uplinkMod = def.uplink.testMod;
  const omnissiahAxeBonus = (useOmnissiahAxe && def.omnissiahAxe) ? def.omnissiahAxe.bonus : 0;
  const fatiguePen = evaluateFatiguePenalty(actor, "int").penalty;
  const threshold = baseTech + uplinkMod + omnissiahAxeBonus + fatiguePen + (Number(extraMod) || 0);
  // КРИТИЧЕСКОЕ ПРАВИЛО стр. 368: Успехи на Инфограждение НЕ учитывают бонус от Трейта Unnatural I!
  // Фрейм Ремесленника (стр. 273): НЕ уменьшает вдвое Успехи на тесты Инфограждения.
  const fs = resolveActorFrameState(actor);
  const res = evalTest(Number(rollValue) || 100, threshold, { unnatural: 0 });
  const rawDos = res.success ? res.deg : 0;
  const wardRating = res.success ? (fs.noHalfInfoWarding ? rawDos : Math.ceil(rawDos / 2)) : 0;

  return {
    allowed: true,
    blockedReason: "",
    success: res.success,
    critSuccess: res.critSuccess,
    critFail: res.critFail,
    rollValue: Number(rollValue) || 0,
    baseTech,
    uplinkMod,
    omnissiahAxeBonus,
    fatiguePen,
    extraMod: Number(extraMod) || 0,
    threshold,
    rawDos,
    dof: res.success ? 0 : res.deg,
    noHalfInfoWarding: fs.noHalfInfoWarding,
    wardRating
  };
}

/**
 * Расчёт Ноосферного Сканирования (DoomBC Core, стр. 368, 382, 272):
 * 1/Раунд, тест Tech-Use(P)+0 + качество Ноосферного Подключения (+ Преимущество от Инфо Бдения).
 */
export function evaluateNoosphericScan({
  actor,
  rollValue,
  rollValue2 = null,
  extraMod = 0,
  targetWhisperX = 0,
  targetCogOccultaris = 0,
  dataquake = false
}) {
  const def = computeActorCyberDefense(actor);
  const baseSkill = def.techUsePerTotal;
  const uplinkMod = def.uplink.testMod;
  const quakeMod = dataquake ? -20 : 0;
  const fatiguePen = evaluateFatiguePenalty(actor, "per").penalty;
  const threshold = baseSkill + uplinkMod + quakeMod + fatiguePen + (Number(extraMod) || 0);
  const hasAdvantage = def.hasInfoVigil;
  const r1 = Number(rollValue) || 100;
  const r2 = (hasAdvantage && rollValue2 !== null && rollValue2 !== undefined) ? Number(rollValue2) : null;
  const rollUsed = (r2 !== null) ? Math.min(r1, r2) : r1;
  const res = evalTest(rollUsed, threshold, testOpts(actor, "per"));
  const dos = res.success ? res.deg : 0;
  const baseReq = Math.max(1, Number(targetCogOccultaris) || 1);
  const requiredDos = baseReq + Math.max(0, Number(targetWhisperX) || 0);
  const detected = res.success && dos >= requiredDos;

  return {
    connected: def.connected,
    hasAccess: def.uplink.hasNoosphereAccess,
    baseSkill,
    uplinkMod,
    quakeMod,
    extraMod: Number(extraMod) || 0,
    threshold,
    hasAdvantage,
    autoIdentify: def.hasInfoVigil,
    canGlimpseReroll: def.hasGlimpseOfOmniscience,
    canDecompile: def.hasDecompile,
    rolls: r2 !== null ? [r1, r2] : [r1],
    rollUsed,
    success: res.success,
    dos,
    dof: res.success ? 0 : res.deg,
    requiredDos,
    detected
  };
}

/**
 * Комбинированный электронный взлом (DoomBC Core, стр. 25, 61):
 * Tech-Use(I) + Security(I) → один тест по наименьшему из двух Пределов!
 */
export function evaluateElectronicHack({ actor, securityKey = "medium", extraMod = 0, rollValue = 50, manualWard = 0 }) {
  const secTier = ELECTRONIC_SECURITY_MAP[securityKey] || ELECTRONIC_SECURITY_MAP.medium;
  const mod = secTier.mod + (Number(extraMod) || 0);
  const def = computeActorCyberDefense(actor);
  const uplinkMod = def.connected ? def.uplink.testMod : 0;
  const fatiguePen = evaluateFatiguePenalty(actor, "int").penalty;
  const thrTech = def.techUseTotal + mod + uplinkMod + fatiguePen;
  const thrSec = def.securityTotal + mod + fatiguePen;
  const threshold = Math.min(thrTech, thrSec);
  const limitingSkill = thrTech <= thrSec ? "techUse" : "security";
  const res = evalTest(Number(rollValue) || 100, threshold, testOpts(actor, "int"));
  const ward = Math.max(0, Math.trunc(Number(manualWard) || 0));
  const dos = res.success ? res.deg : 0;
  const dof = res.success ? 0 : res.deg;
  const success = res.success && (ward <= 0 || dos > ward);

  return {
    securityKey: secTier.key,
    securityLabel: secTier.label,
    securityMod: secTier.mod,
    uplinkMod,
    thrTech,
    thrSec,
    threshold,
    limitingSkill,
    rollValue: Number(rollValue) || 0,
    res,
    ward,
    dos,
    dof,
    success,
    alarmTriggered: !res.success && dof >= 3
  };
}

/**
 * Расчёт зарядки Катушки Потенции Электу-Индукторами (DoomBC Core, стр. 20, 367).
 */
export function evaluateElectooRecharge({ actor, sourceKey, rollValue, extraMod = 0 }) {
  const source = ELECTOO_SOURCE_MAP[sourceKey] || ELECTOO_SOURCES_FALLBACK();
  const profile = computeElectooProfile(actor);
  if (!profile.available) {
    return { available: false, blockedReason: "Для зарядки нужны Электу-Индукторы (Импланты Механикум)." };
  }
  const baseSkill = resolveSkillEffectiveTotal(actor, "techUse");
  const fatiguePen = evaluateFatiguePenalty(actor, "int").penalty;
  const threshold = baseSkill + profile.totalMod + fatiguePen + (Number(extraMod) || 0);
  const res = evalTest(Number(rollValue) || 100, threshold, testOpts(actor, "int"));
  const curEn = Math.max(0, Number(actor?.system?.energy?.value) || 0);
  const maxEn = Math.max(0, Number(actor?.system?.energy?.maxTotal ?? actor?.system?.energy?.max) || 0);
  const rawGain = res.success ? Math.min(source.limit, res.deg) : 0;
  const room = maxEn > 0 ? Math.max(0, maxEn - curEn) : rawGain;
  const actualGain = Math.min(rawGain, room);

  return {
    available: true,
    source,
    profile,
    baseSkill,
    threshold,
    rollValue: Number(rollValue) || 0,
    success: res.success,
    dos: res.success ? res.deg : 0,
    dof: res.success ? 0 : res.deg,
    rawGain,
    actualGain,
    nextEnergy: curEn + actualGain,
    maxEnergy: maxEn
  };
}

function ELECTOO_SOURCES_FALLBACK() {
  return { key: "lasBattery", label: "Батарея ручного лаз-оружия", drain: "20 зарядов за 1 ⚡", limit: 2, kind: "battery" };
}

/**
 * Универсальный расчёт встречного кибер-взлома / Ноотеургии / Скрапкода / Техзорцизма / Ремонта Скрапкода.
 */
export function evaluateOpposedCyberHack({
  attacker,
  defenderActor = null,
  targetItem = null,
  methodKey = "numericaCurse",
  xVal = 1,
  extraMod = 0,
  manualWard = null,
  manualDefenderStat = null,
  attackerRoll = 50,
  defenderRoll = null,
  forcedWin = null,
  forcedDos = null,
  isHatedTarget = false,
  digitalHatred = false
}) {
  const method = HACK_METHODS[methodKey];
  if (!method) return { blocked: true, blockedReason: `Неизвестный метод взлома: ${methodKey}` };

  const atkDef = computeActorCyberDefense(attacker);
  const defDef = defenderActor ? computeActorCyberDefense(defenderActor) : null;
  const cyber = targetItem ? normalizeItemCyber(targetItem.system?.cyber) : normalizeItemCyber(null);

  // 1. Проверки применимости (Техножрец, Ноосфера, Бионика, Демоническое оружие, Излом Скрапкода)
  if (method.requiresTechpriest && !atkDef.isTechpriest) {
    return { blocked: true, blockedReason: `${method.short} доступно только Техножрецу (нужны Импланты Механикум).` };
  }
  if (method.requiresNoosphere && !atkDef.connected) {
    return { blocked: true, blockedReason: "Техножрец отключён от Ноосферы — подключитесь свободным действием." };
  }
  const isTargetBionic = targetItem && (targetItem.type === "implant" || targetItem.type === "cybernetic");
  if (method.targetKind === "techItemNoBionics" && isTargetBionic) {
    return { blocked: true, blockedReason: `${method.short} не действует на бионику и кибернетику (стр. 388).` };
  }
  if (method.group === "scrapcode" && targetItem) {
    if (targetItem.system?.daemonWeapon?.bound || targetItem.system?.legacyWeapon) {
      return { blocked: true, blockedReason: "Скрапкод не действует на Демоническое Оружие и Оружие Наследия (стр. 388)." };
    }
  }
  if ((method.key === "numericaDominion" || isTargetBionic) && defDef?.hasScrapcodeFracture && method.group === "numerica") {
    return {
      blocked: true,
      blockedReason: "У цели установлен Излом Скрапкода (Scrapcode Fracture): цель игнорирует вражеские Техночудеса по своей бионике/кибернетике (стр. 270)."
    };
  }

  // 2. Спец-ветка: Ремонт заражения Скрапкодом (не встречный, нужно 4+ Успеха с −Cor.b×5, стр. 388)
  if (method.key === "repairScrapcode") {
    const corB = cyber.scrapcode.corBonus || 0;
    const penalty = -(corB * 5);
    const fatPen = evaluateFatiguePenalty(attacker, "int").penalty;
    const threshold = atkDef.techUseTotal + penalty + fatPen + (Number(extraMod) || 0);
    const res = evalTest(Number(attackerRoll) || 100, threshold, testOpts(attacker, "int"));
    const repaired = forcedWin === true ? true : (forcedWin === false ? false : (res.success && res.deg >= 4));
    const residualEcho = repaired && cyber.scrapcode.state === "confession";
    const itemPatch = repaired ? {
      "system.cyber.scrapcode.state": "none",
      "system.cyber.scrapcode.dos": 0,
      "system.cyber.scrapcode.residualEcho": residualEcho
    } : null;
    return {
      blocked: false,
      method,
      cogCost: 0,
      attackerThreshold: threshold,
      attackerRoll: Number(attackerRoll) || 0,
      attackerSuccess: res.success,
      attackerDos: res.success ? res.deg : 0,
      attackerDof: res.success ? 0 : res.deg,
      attackerWin: repaired,
      margin: res.success ? (res.deg - 4) : -res.deg,
      fatigueGain: res.success ? 0 : 1,
      itemPatch,
      outcomeSummary: repaired
        ? (residualEcho
          ? `Скрапкод отремонтирован (${res.deg} Усп. ≥ 4), но остались эхо Исповеди (−${corB * 2} всем чужим до Техзорцизма).`
          : `Заражение Скрапкодом полностью отремонтировано (${res.deg} Усп. ≥ 4).`)
        : (res.success
          ? `Недостаточно Успехов (${res.deg}/4) — ремонт не завершён.`
          : `Провал ремонта (${res.deg} ст.) — чинящий получает +1 Усталость от сопротивления кода Хаоса.`)
    };
  }

  // 3. Порог атакующего
  const xClean = method.variableX ? Math.max(1, Math.trunc(Number(xVal) || 1)) : 0;
  const baseCogCost = method.variableX ? xClean : (method.cogCost || 0);
  const isHostileTechMethod = Boolean(method.requiresTechpriest && method.key !== "techsorcismPurge");
  const digitalHatredDiscount = (isHostileTechMethod && atkDef.hasDigitalHatred && (isHatedTarget || digitalHatred) && baseCogCost > 0) ? 1 : 0;
  const cogCost = Math.max(0, baseCogCost - digitalHatredDiscount);
  const ironEval = method.iron && method.iron !== "Comm Leach"
    ? evaluateTechIron(attacker, method.iron)
    : { ok: true, ironMod: 0, ironIbDelta: 0, summary: "" };
  const ironMod = ironEval.ok ? ironEval.ironMod : 0;
  const ironWarning = (!ironEval.ok && method.iron && method.iron !== "Comm Leach")
    ? `Нет требуемого железа (${method.iron}) — бонус железа не применён`
    : "";
  const commMod = (method.key === "voxLeach" && atkDef.commLeach) ? atkDef.commLeach.mod : 0;
  const uplinkMod = (method.requiresNoosphere && atkDef.uplink.hasUplink) ? atkDef.uplink.testMod : 0;
  const lexPen = (defDef && defDef.lexInviolateMod < 0 && (method.key === "numericaDominion" || isTargetBionic))
    ? defDef.lexInviolateMod
    : 0;
  const xMod = method.xModPerStep ? (method.xModPerStep * xClean) : 0;
  const atkFatPen = evaluateFatiguePenalty(attacker, "int").penalty;

  const attackerThreshold = atkDef.techUseTotal + method.attackMod + xMod + ironMod + commMod + uplinkMod + lexPen + atkFatPen + (Number(extraMod) || 0);
  const atkRes = evalTest(Number(attackerRoll) || 100, attackerThreshold, testOpts(attacker, "int"));
  let attackerDos = atkRes.success ? atkRes.deg : 0;

  // 4. Сопротивление цели (Инфограждение / Заражение / Встречный Tech-Use или W демона)
  const effWard = targetItem
    ? computeItemEffectiveWard(targetItem, defenderActor, { attackKind: method.attackKind })
    : { total: Math.max(0, Number(manualWard) || 0), base: Math.max(0, Number(manualWard) || 0), confessionBonus: 0, techsorcismBonus: 0, notes: [] };
  if (manualWard !== null && manualWard !== undefined && !targetItem) {
    effWard.total = Math.max(0, Math.trunc(Number(manualWard) || 0));
  }

  let defenderMode = "ward";
  let defenderThreshold = 0;
  let defenderRollDos = 0;
  let defenderAutoDos = effWard.total;
  let defenderRes = null;

  if (method.key === "techsorcismPurge") {
    defenderAutoDos = Math.max(effWard.total, cyber.scrapcode.dos || 0);
    defenderMode = "wardOrInfection";
  } else if (method.key === "techsorcismRebellion") {
    defenderMode = "daemonWp";
    const daemonWp = manualDefenderStat !== null && manualDefenderStat !== undefined
      ? Number(manualDefenderStat)
      : (Number(defenderActor?.system?.characteristics?.wp?.total)
        || (targetItem?.system?.daemonWeapon?.demonWb ? Number(targetItem.system.daemonWeapon.demonWb) * 10 : 40));
    defenderThreshold = daemonWp;
    defenderAutoDos = 0;
    if (defenderRoll !== null && defenderRoll !== undefined) {
      defenderRes = evalTest(Number(defenderRoll) || 100, defenderThreshold, defenderActor ? testOpts(defenderActor, "wp") : {});
      defenderRollDos = defenderRes.success ? defenderRes.deg : 0;
    }
  } else {
    // Ноотеургия / Вокс / Инфо-парирование: защитник может бросать Tech-Use(I)+0, если подключён/техножрец, и выбрать max(свои Успехи, Инфограждение)!
    const canDefRoll = Boolean(
      (method.key === "numericaDominion" || method.key === "numericaSubjugation" || method.key === "infoParry")
      || (defDef && (defDef.hasMechanicumImplants || defDef.hasInterfaceConnection))
      || (manualDefenderStat !== null && manualDefenderStat !== undefined && Number(manualDefenderStat) > 0)
    );
    if (canDefRoll && defenderRoll !== null && defenderRoll !== undefined) {
      defenderMode = defenderAutoDos > 0 ? "opposedOrWard" : "opposed";
      const firewallBonus = defDef?.noosphericFirewallMod || 0;
      const defFatPen = defenderActor ? evaluateFatiguePenalty(defenderActor, "int").penalty : 0;
      defenderThreshold = (manualDefenderStat !== null && manualDefenderStat !== undefined)
        ? Number(manualDefenderStat)
        : ((defDef?.techUseTotal ?? 25) + firewallBonus + defFatPen);
      defenderRes = evalTest(Number(defenderRoll) || 100, defenderThreshold, defenderActor ? testOpts(defenderActor, "int") : {});
      defenderRollDos = defenderRes.success ? defenderRes.deg : 0;
    }
  }

  const defenderFinalDos = Math.max(defenderAutoDos, defenderRollDos);
  let attackerWin = atkRes.success && attackerDos > defenderFinalDos;
  let margin = atkRes.success ? (attackerDos - defenderFinalDos) : -atkRes.deg;
  if (forcedWin === true) {
    const winMargin = Math.max(1, Number(forcedDos) || 1);
    attackerDos = Math.max(attackerDos, defenderFinalDos + winMargin);
    attackerWin = true;
    margin = Math.max(1, attackerDos - defenderFinalDos);
  } else if (forcedWin === false) {
    attackerWin = false;
    margin = -Math.max(1, Number(forcedDos) || atkRes.deg || 1);
  }

  // 5. Итоговый эффект и патч предмета
  const effIb = Math.max(1, (Number(attacker?.system?.characteristics?.int?.bonus) || 0) + (ironEval.ok ? ironEval.ironIbDelta : 0));
  const atkCorB = Math.max(0, Number(attacker?.system?.corruptionBonus ?? Math.floor((Number(attacker?.system?.corruption?.value) || 0) / 10)) || 0);
  const atkName = String(attacker?.name || "Техножрец");
  let itemPatch = null;
  let outcomeSummary = "";

  if (!attackerWin) {
    outcomeSummary = atkRes.success
      ? `Защита устояла: атакующий ${attackerDos} Усп. против ${defenderFinalDos} Усп. защиты.`
      : `Провал теста (${atkRes.deg} ст.) — взлом не удался.`;
  } else {
    switch (method.key) {
      case "numericaCurse": {
        const rounds = Math.max(1, Math.ceil(effIb / 2));
        itemPatch = {
          "system.cyber.hacked": { active: true, mode: "disabled", by: atkName, dos: margin, roundsLeft: rounds }
        };
        outcomeSummary = `Предмет отключён на ${rounds} раунд(а/ов)! Повторное включение (полудействие): Tech-Use(I)+0 с >${margin} Усп.`;
        break;
      }
      case "numericaDelving": {
        const scenes = Math.max(1, Math.ceil(margin / 2));
        outcomeSummary = `Доступ к инфо-банкам получен: считано ${scenes} сцен(а/ы) / массивов памяти (по 1 за нечётный из ${margin} Усп. победы).`;
        break;
      }
      case "numericaDominion": {
        itemPatch = targetItem ? {
          "system.cyber.hacked": { active: true, mode: "hijacked", by: atkName, dos: margin, roundsLeft: 0 }
        } : null;
        outcomeSummary = `Перехвачен контроль над до ${margin} имплантами цели (Процесс 2 ⚙). Цель может повторять встречный тест раз/Ход.`;
        break;
      }
      case "numericaSubjugation": {
        outcomeSummary = `Полный контроль действий цели (Процесс 3 ⚙, победа на ${margin} Усп.). Сознание цели отключено от Ноосферы.`;
        break;
      }
      case "voxLeach":
      case "voxOmniscience": {
        outcomeSummary = `Вокс-канал взломан (+${margin} Усп.) — прослушка активна до смены кодировки канала.`;
        break;
      }
      case "voxGheist": {
        outcomeSummary = `Контроль вокс-канала захвачен (+${margin} Усп.) — можно глушить, подменять и фабриковать сообщения за 1 ⚙.`;
        break;
      }
      case "scrapcodeInjection": {
        itemPatch = {
          "system.cyber.scrapcode": { state: "injected", dos: attackerDos, corBonus: atkCorB, ownerName: atkName, residualEcho: false }
        };
        outcomeSummary = `Предмет заражён Инъекцией Скрапкода (${attackerDos} Усп.) и не реагирует на вводы! Ремонт: Tech-Use −${atkCorB * 5} (4+ Усп.).`;
        break;
      }
      case "scrapcodeInitiation": {
        itemPatch = {
          "system.cyber.scrapcode": { state: "initiated", dos: attackerDos, corBonus: atkCorB, ownerName: atkName, residualEcho: false }
        };
        outcomeSummary = `Инициация Скрапкода (${attackerDos} Усп.): дух машины совращён и принимает вводы только от Хаоситов.`;
        break;
      }
      case "scrapcodeConfession": {
        const wardAdd = Math.ceil(atkCorB / 2);
        itemPatch = {
          "system.cyber.scrapcode": { state: "confession", dos: attackerDos, corBonus: atkCorB, ownerName: atkName, residualEcho: false }
        };
        outcomeSummary = `Исповедь Скрапкода (${attackerDos} Усп.): предмет порабощён (+${wardAdd} Инфограждению, +${atkCorB * 2} Еретеху; макс. ${atkCorB} машин).`;
        break;
      }
      case "techsorcismPurge": {
        itemPatch = {
          "system.cyber.scrapcode": { state: "none", dos: 0, corBonus: 0, ownerName: "", residualEcho: false },
          "system.cyber.hacked": { active: false, mode: "", by: "", dos: 0, roundsLeft: 0 }
        };
        outcomeSummary = `Чистка Техзорцизма успешна (+${margin} Усп.) — Скрапкод, чуждый код и остаточное эхо полностью изгнаны!`;
        break;
      }
      case "techsorcismRebellion": {
        const rounds = Math.max(1, Math.ceil(margin / 2));
        itemPatch = targetItem ? {
          "system.cyber.hacked": { active: true, mode: "suppressed", by: atkName, dos: margin, roundsLeft: rounds }
        } : null;
        outcomeSummary = `Демон изолирован на ${rounds} раунд(а/ов) (1 за нечётный из ${margin} Усп.): демоническая машина Беспомощна / демоническое оружие становится обычным.`;
        break;
      }
      case "infoParry": {
        const stealCog = atkDef.hasInfoLeech ? (margin >= 5 ? 2 : 1) : 0;
        outcomeSummary = `Техночудо противника отменено (+${margin} Усп., тратит ⚙, но не ⚡)!${stealCog ? ` Инфо Пиявка похищает ${stealCog} ⚙ у цели.` : ""}`;
        break;
      }
      default:
        outcomeSummary = `Взлом успешен (+${margin} Усп.).`;
    }
  }

  return {
    blocked: false,
    method,
    cogCost,
    digitalHatredDiscount,
    ironEval,
    ironMod,
    ironWarning,
    commMod,
    uplinkMod,
    lexPen,
    xClean,
    attackerThreshold,
    attackerRoll: Number(attackerRoll) || 0,
    attackerSuccess: atkRes.success,
    attackerDos,
    attackerDof: atkRes.success ? 0 : atkRes.deg,
    defenderMode,
    defenderThreshold,
    defenderRoll: defenderRoll !== null && defenderRoll !== undefined ? Number(defenderRoll) : null,
    defenderRollDos,
    defenderAutoDos,
    defenderFinalDos,
    effectiveWard: effWard,
    attackerWin,
    margin,
    itemPatch,
    outcomeSummary
  };
}

/** Сформировать компактные бейджи киберзащиты/Скрапкода/взлома для строк предметов на листе персонажа. */
export function buildItemCyberBadges(item, ownerActor = null) {
  if (!item || !isCyberEligibleItem(item)) return [];
  const cyber = normalizeItemCyber(item.system?.cyber);
  const badges = [];
  if (cyber.infoWard > 0) {
    badges.push({
      kind: "ward",
      icon: "fa-shield-halved",
      text: `Инф.${cyber.infoWard}`,
      tip: `Инфограждение: ${cyber.infoWard} авто-Усп. против Ноотеургии и Аниматеургии${cyber.wardedBy ? ` (${cyber.wardedBy})` : ""}`
    });
  }
  if (cyber.noosphereLinked) {
    badges.push({
      kind: "link",
      icon: "fa-wifi",
      text: "Ноосф.",
      tip: "Подключён к Ноосфере / Воксу (доступен для Ноосферного Контроля и Нумерики)"
    });
  }
  if (cyber.scrapcode.state !== "none") {
    const st = SCRAPCODE_STATES[cyber.scrapcode.state] || SCRAPCODE_STATES.injected;
    badges.push({
      kind: "scrap",
      icon: "fa-skull-crossbones",
      text: st.short || "Скрапкод",
      tip: `${st.label} (Усп. ${cyber.scrapcode.dos}${cyber.scrapcode.corBonus ? `, Cor.b ${cyber.scrapcode.corBonus}` : ""}): ${st.desc}`
    });
  } else if (cyber.scrapcode.residualEcho) {
    badges.push({
      kind: "echo",
      icon: "fa-wave-square",
      text: `Эхо −${(cyber.scrapcode.corBonus || 1) * 2}`,
      tip: `Остаточное эхо Исповеди Скрапкода: −${(cyber.scrapcode.corBonus || 1) * 2} всем чужим до очищения Техзорцизмом.`
    });
  }
  if (cyber.hacked.active) {
    const modeLabel = cyber.hacked.mode === "hijacked"
      ? "Перехвачен"
      : (cyber.hacked.mode === "suppressed"
          ? "Изолирован"
          : (cyber.hacked.mode === "unlocked" ? "Взломан" : "Отключён"));
    const rTxt = cyber.hacked.roundsLeft > 0 ? ` (${cyber.hacked.roundsLeft}р)` : "";
    badges.push({
      kind: "hack",
      icon: cyber.hacked.mode === "unlocked" ? "fa-lock-open" : "fa-ban",
      text: `${modeLabel}${rTxt}`,
      tip: `${modeLabel}${cyber.hacked.by ? ` (${cyber.hacked.by})` : ""}${cyber.hacked.dos ? `, порог перезапуска >${cyber.hacked.dos} Усп.` : ""}`
    });
  }
  if (cyber.electronicSecurity !== "none") {
    const sec = ELECTRONIC_SECURITY_MAP[cyber.electronicSecurity];
    badges.push({
      kind: "sec",
      icon: "fa-lock",
      text: `Эл.${sec.mod >= 0 ? `+${sec.mod}` : sec.mod}`,
      tip: `Электронная защита: ${sec.label} (взлом Tech-Use + Security)`
    });
  }
  return badges;
}

/** Проверить, заблокировано ли нормальное использование предмета (Скрапкод / Нумерика Проклятье). */
export function getItemCyberBlockWarning(item, actor = null) {
  if (!item || !isCyberEligibleItem(item)) return null;
  const cyber = normalizeItemCyber(item.system?.cyber);
  if (cyber.hacked.active && cyber.hacked.mode === "disabled") {
    return `Предмет «${item.name}» отключён (${cyber.hacked.by || "Нумерика Проклятье"}${cyber.hacked.roundsLeft ? `, осталось ${cyber.hacked.roundsLeft} раунд.` : ""})! Повторное включение: полудействие Tech-Use(I)+0 (> ${cyber.hacked.dos} Усп.).`;
  }
  if (cyber.scrapcode.state === "injected") {
    return `Предмет «${item.name}» заражён Инъекцией Скрапкода и не реагирует на вводы! Требуется ремонт или Чистка Техзорцизма.`;
  }
  if (cyber.scrapcode.state === "initiated" && actor?.system?.alignment !== "heretic") {
    return `Предмет «${item.name}» заражён Инициацией Скрапкода и принимает вводы только от Хаоситов!`;
  }
  if (cyber.scrapcode.state === "confession" && cyber.scrapcode.ownerName && actor?.name !== cyber.scrapcode.ownerName) {
    return `Предмет «${item.name}» порабощён Исповедью Скрапкода (${cyber.scrapcode.ownerName}) и отказывается подчиняться чужакам!`;
  }
  return null;
}
