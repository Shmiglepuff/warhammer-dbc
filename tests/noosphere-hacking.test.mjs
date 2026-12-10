// tests/noosphere-hacking.test.mjs
// Комплексные тесты Ноосферы, Инфограждения, Скрапкода, Взлома, Электу-Индукторов,
// исправлений Техножреца и субрасы Астартес «Чистокровный» (Pure-seeded).

import test from "node:test";
import assert from "node:assert/strict";

import {
  evaluateInfoWarding,
  canItemBeInfoWarded,
  computeItemEffectiveWard,
  evaluateNoosphericScan,
  computeNoosphereUpkeep,
  computeElectooProfile,
  evaluateElectooRecharge,
  evaluateElectronicHack,
  evaluateOpposedCyberHack,
  buildItemCyberBadges,
  getItemCyberBlockWarning
} from "../module/helpers/noosphere-hacking.mjs";
import { computeTechUpkeepSummary } from "../module/helpers/tech-preview.mjs";
import { validateCyberItemPatch } from "../module/helpers/socket-auth.mjs";
import { prepareCharacterData } from "../module/data/derived/character/index.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { RACES, SUBRACES, SUBRACE_DATA } from "../module/constants/races.mjs";
import { PURE_SEEDED_RACE_TRAITS } from "../module/constants/traits-library.mjs";
import { resolveGeneMuts } from "../module/constants/gene-seed.mjs";
import { physiology } from "../module/helpers/physiology.mjs";
import { calcEliteXpCost } from "../module/helpers/elites.mjs";
import { hasWeightOfAges } from "../module/sheets/character/sanity.mjs";
import { planSubraceTransition, subraceNeedsApply } from "../module/sheets/character/subrace-apply.mjs";

function makeTechActor({
  name = "Магос Кассиан",
  int = 50,
  unInt = 0,
  per = 40,
  wp = 45,
  techRank = "knows",   // +0
  secRank = "knows",
  isTechpriest = true,
  alignment = "loyalist",
  corruption = 0,
  noosphere = {},
  energy = { value: 1, max: 0 },
  cognition = { value: 3, max: 4, regen: 2 },
  items = []
} = {}) {
  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  sys.isTechpriest = isTechpriest;
  sys.alignment = alignment;
  sys.characteristics.int = { base: int, advance: 0, improvement: "none", supernatural: unInt, total: int, bonus: Math.floor(int / 10) + unInt };
  sys.characteristics.per = { base: per, advance: 0, improvement: "none", supernatural: 0, total: per, bonus: Math.floor(per / 10) };
  sys.characteristics.wp  = { base: wp, advance: 0, improvement: "none", supernatural: 0, total: wp, bonus: Math.floor(wp / 10) };
  sys.skills.techUse = { rank: techRank, grantedRank: "untrained", miscBonus: 0 };
  sys.skills.security = { rank: secRank, grantedRank: "untrained", miscBonus: 0 };
  sys.corruption = { value: corruption, limit: 100 };
  sys.corruptionBonus = Math.floor(corruption / 10);
  sys.energy = { ...sys.energy, ...energy };
  sys.cognition = { ...sys.cognition, ...cognition };
  sys.noosphere = { ...sys.noosphere, ...noosphere };
  return {
    id: "act1",
    type: "character",
    name,
    system: sys,
    _source: { system: { wounds: { max: 14 }, fate: { max: 2 }, energy: { max: energy.max } } },
    items,
    flags: {}
  };
}

function installedImplant(name, quality = "common", extra = {}) {
  return {
    id: `imp_${name}`,
    type: "implant",
    name,
    system: { quality, cyber: structuredClone(SYSTEM_DEFAULTS.Item.weapon.cyber), ...extra },
    flags: { "warhammer-dbc": { installed: true } }
  };
}

function techWeapon(name, cyber = {}, extra = {}) {
  return {
    id: `wpn_${name}`,
    type: "weapon",
    name,
    system: { quality: "common", cyber: { ...structuredClone(SYSTEM_DEFAULTS.Item.weapon.cyber), ...cyber }, ...extra },
    flags: {}
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. Инфограждение (DoomBC Core стр. 368)
// ═════════════════════════════════════════════════════════════════════════════

test("Info-Warding: uses ceil(DoS/2), ignores Unnatural I, allows Omnissiah Axe bonus, blocks Mechanicum Implants", () => {
  const axe = { id: "axe1", type: "weapon", name: "Omnissiah Axe / Топор Омниссии", system: { quality: "good" } };
  const uplink = installedImplant("Noospheric Uplink", "good"); // +5
  const tp = makeTechActor({ int: 50, unInt: 4, techRank: "trained", items: [axe, uplink] }); // Tech-Use = 50+10 = 60, +5 Uplink, +15 Good Axe = 80
  const bolter = techWeapon("Болтер");

  // Бросок 30 против 80 → 1 + floor((80-30)/10) = 6 raw DoS (НЕ 10 с Unnatural I!) → ceil(6/2) = 3!
  const res = evaluateInfoWarding({ actor: tp, item: bolter, rollValue: 30, useOmnissiahAxe: true });
  assert.equal(res.allowed, true);
  assert.equal(res.success, true);
  assert.equal(res.threshold, 80);
  assert.equal(res.rawDos, 6, "Unnatural I MUST NOT add extra DoS to Info-Warding");
  assert.equal(res.wardRating, 3, "ceil(6/2) = 3");

  // Без Топора Омниссии порог 65 → бросок 30 → 1 + floor(35/10) = 4 DoS → ceil(4/2) = 2
  const resNoAxe = evaluateInfoWarding({ actor: tp, item: bolter, rollValue: 30, useOmnissiahAxe: false });
  assert.equal(resNoAxe.threshold, 65);
  assert.equal(resNoAxe.rawDos, 4);
  assert.equal(resNoAxe.wardRating, 2);

  // Запрещено для Имплантов Механикум и подключённой к ним бионики
  assert.equal(canItemBeInfoWarded(uplink, tp).allowed, false);
  const bionicArm = installedImplant("Бионическая рука", "common");
  assert.equal(canItemBeInfoWarded(bionicArm, tp).allowed, false, "Bionics linked to Mechanicum Implants cannot be Info-Warded");

  // У обычного (не Механикум) персонажа бионическую руку можно оградить
  const guard = makeTechActor({ isTechpriest: false, items: [bionicArm] });
  assert.equal(canItemBeInfoWarded(bionicArm, guard).allowed, true);

  // Варп-щит не является техно-предметом
  const warpField = { id: "wf1", type: "forcefield", name: "Варп-аура", system: { shieldNature: "warp" } };
  assert.equal(canItemBeInfoWarded(warpField, guard).allowed, false);
});

test("computeItemEffectiveWard combines base ward + Scrapcode Confession + Techsorcism Ward", () => {
  const owner = makeTechActor({
    int: 50,
    items: [{ id: "tw", type: "techPower", name: "Techsorcism Ward / Оберег Техзорцизма", system: { sustained: true } }]
  });
  const item = techWeapon("Плазмаган", {
    infoWard: 2,
    scrapcode: { state: "confession", dos: 4, corBonus: 5, ownerName: "Еретех", residualEcho: false }
  });

  // Против скрапкода от чужака: base 2 + ceil(5/2)=3 + Techsorcism Ward ceil(5/2)=3 → 8
  const effScrap = computeItemEffectiveWard(item, owner, { attackKind: "scrapcode", isHeretekOrAlly: false });
  assert.equal(effScrap.base, 2);
  assert.equal(effScrap.confessionBonus, 3);
  assert.equal(effScrap.techsorcismBonus, 3);
  assert.equal(effScrap.total, 8);

  // Против обычной ноотеургии Оберег Техзорцизма не добавляется
  const effNoo = computeItemEffectiveWard(item, owner, { attackKind: "nootheurgy", isHeretekOrAlly: false });
  assert.equal(effNoo.techsorcismBonus, 0);
  assert.equal(effNoo.total, 5);
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. Ноосферное Сканирование (DoomBC Core стр. 368, 382)
// ═════════════════════════════════════════════════════════════════════════════

test("Noospheric Scan uses Tech-Use(Per), Uplink quality, Info Vigil Advantage, Dataquake, and Cog Occultaris/Whisper", () => {
  const tp = makeTechActor({
    int: 60,
    per: 35,
    techRank: "trained", // +10 → Tech-Use(P) = 45 (не 70!)
    items: [
      installedImplant("Noospheric Uplink", "best"), // +10
      { id: "iv", type: "techPower", name: "Info Vigil / Инфо Бдение", system: { sustained: true } }
    ]
  });

  // Порог: 35 + 10 (rank) + 10 (Best Uplink) = 55; с Преимуществом выбирается меньший из (62, 15) = 15 → 1 + floor(40/10) = 5 DoS
  const scan = evaluateNoosphericScan({
    actor: tp,
    rollValue: 62,
    rollValue2: 15,
    targetCogOccultaris: 3, // Best Cog Occultaris
    targetWhisperX: 1       // Info Whisper +1 → требуется 4 DoS
  });
  assert.equal(scan.baseSkill, 45);
  assert.equal(scan.threshold, 55);
  assert.equal(scan.hasAdvantage, true);
  assert.equal(scan.rollUsed, 15);
  assert.equal(scan.dos, 5);
  assert.equal(scan.requiredDos, 4);
  assert.equal(scan.detected, true);

  // Инфо-землетрясение (−20) снижает порог до 35 → 15 даёт 3 DoS < 4 → не обнаружен
  const quake = evaluateNoosphericScan({
    actor: tp,
    rollValue: 15,
    targetCogOccultaris: 3,
    targetWhisperX: 1,
    dataquake: true
  });
  assert.equal(quake.threshold, 35);
  assert.equal(quake.detected, false);
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. Среды Ноосферы, Виртуальная Память и Катушка Потенции
// ═════════════════════════════════════════════════════════════════════════════

test("Noosphere upkeep handles Wastes (1/2/3+ peers), Xenoosphere, Noospheric Emitters, and Offline", () => {
  const soloWastes = makeTechActor({ noosphere: { connected: true, env: "wastes", peersCount: 1 } });
  assert.equal(computeNoosphereUpkeep(soloWastes).total, 2);

  const pairWastes = makeTechActor({ noosphere: { connected: true, env: "wastes", peersCount: 2 } });
  assert.equal(computeNoosphereUpkeep(pairWastes).total, 1);

  const trioWastes = makeTechActor({ noosphere: { connected: true, env: "wastes", peersCount: 3 } });
  assert.equal(computeNoosphereUpkeep(trioWastes).total, 0);

  const bothWithEmitters = makeTechActor({
    noosphere: { connected: true, env: "both", peersCount: 1 }, // 2 + 1 = 3 − 1 (Emitters) = 2
    items: [installedImplant("Noospheric Emitters", "common")]
  });
  const up = computeNoosphereUpkeep(bothWithEmitters);
  assert.equal(up.base, 3);
  assert.equal(up.emittersDiscount, 1);
  assert.equal(up.total, 2);

  // Digital Revelation не скидывает поддержание среды Ноосферы
  const summary = computeTechUpkeepSummary(bothWithEmitters);
  assert.equal(summary.noosphereCog, 2);
  assert.equal(summary.cogTotal, 2);

  // Отключение от Ноосферы обнуляет поддержание среды
  const offline = makeTechActor({ noosphere: { connected: false, env: "both", peersCount: 1 } });
  assert.equal(computeNoosphereUpkeep(offline).total, 0);
});

test("Virtual Memory only grants bonus Cognition while connected to Noosphere; Potentia Coil auto-derives energy.max", () => {
  const online = makeTechActor({
    int: 40,
    noosphere: { connected: true, env: "standard" },
    energy: { value: 2, max: 0 },
    cognition: { value: 8, max: 4, regen: 2 },
    items: [
      { id: "vm1", type: "talent", name: "Virtual Memory / Виртуальная Память", system: { rating: 2 } },
      installedImplant("Potentia Coil", "good") // Good = 5 base charges (DoomBC стр. 20: Poor 1 / Common 3 / Good 5 / Best 7)
    ]
  });
  prepareCharacterData(online);
  assert.equal(online.system.cognition.max, 8, "4 base (IB) + 4 Virtual Memory (2 stacks × 2) while connected");
  assert.equal(online.system.energy.maxTotal, 5, "Good Potentia Coil derives 5 max energy");

  const offline = makeTechActor({
    int: 40,
    noosphere: { connected: false, env: "standard" },
    cognition: { value: 8, max: 4, regen: 2 },
    items: [{ id: "vm1", type: "talent", name: "Virtual Memory / Виртуальная Память", system: { rating: 2 } }]
  });
  prepareCharacterData(offline);
  assert.equal(offline.system.cognition.max, 4, "Virtual Memory disabled when disconnected");
  assert.equal(offline.system.cognition.value, 4, "Excess Cognition clamped when disconnected");
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. Комбинированный электронный взлом (DoomBC Core стр. 25, 61)
// ═════════════════════════════════════════════════════════════════════════════

test("Electronic Hack uses Combined Test min(Tech-Use + uplink, Security) + security tier modifier", () => {
  const tp = makeTechActor({
    int: 50,
    techRank: "veteran",    // +20 → 70
    secRank: "knows",       // +0  → 50
    items: [installedImplant("Noospheric Uplink", "best")] // +10 к Tech-Use → 80
  });
  // extreme = -20 → Tech-Use 60, Security 30 → предел 30 (лимитирует Security!)
  const res = evaluateElectronicHack({ actor: tp, securityKey: "extreme", rollValue: 18, manualWard: 1 });
  assert.equal(res.thrTech, 60);
  assert.equal(res.thrSec, 30);
  assert.equal(res.threshold, 30);
  assert.equal(res.limitingSkill, "security");
  assert.equal(res.dos, 2); // floor((30-18)/10)+1 = 2 > ward 1
  assert.equal(res.success, true);

  // Провал на 3+ ст. поднимает тревогу
  const fail = evaluateElectronicHack({ actor: tp, securityKey: "extreme", rollValue: 65 });
  assert.equal(fail.success, false);
  assert.equal(fail.alarmTriggered, true);
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. Встречные взломы: Нумерика, Скрапкод, Ремонт, Техзорцизм, Инфо-парирование
// ═════════════════════════════════════════════════════════════════════════════

test("Opposed Cyber Hacks: Numerica Curse, Dominion vs Scrapcode Fracture/Lex Inviolate, Scrapcode, Repair, Purge, Rebellion", () => {
  const attacker = makeTechActor({
    name: "Еретех Малакор",
    int: 55,
    techRank: "veteran", // +20 → 75
    corruption: 42, // Cor.b = 4
    items: [installedImplant("Noospheric Uplink", "common")]
  });
  const defender = makeTechActor({
    name: "Скитарий Альфа",
    int: 40,
    techRank: "trained", // 40
    items: [
      installedImplant("Lex Inviolate", "good"), // -30 атакующему по бионике/Dominion
      installedImplant("Scrapcode Fracture", "common")
    ]
  });
  const plasma = techWeapon("Плазма-калiver", { infoWard: 2 });

  // Нумерика Проклятье по плазмогану (IB 5 → ceil(5/2) = 3 раунда), бросок 20 против 75 → 6 DoS vs 2 ward → победа (+4)
  const curse = evaluateOpposedCyberHack({
    attacker, defenderActor: null, targetItem: plasma,
    methodKey: "numericaCurse", attackerRoll: 20
  });
  assert.equal(curse.blocked, false);
  assert.equal(curse.attackerWin, true);
  assert.equal(curse.itemPatch["system.cyber.hacked"].mode, "disabled");
  assert.equal(curse.itemPatch["system.cyber.hacked"].roundsLeft, 3);

  // Нумерика Господство против носителя Излома Скрапкода заблокирована!
  const domBlocked = evaluateOpposedCyberHack({
    attacker, defenderActor: defender, targetItem: null,
    methodKey: "numericaDominion", attackerRoll: 10
  });
  assert.equal(domBlocked.blocked, true);

  // Защитник с Lex Inviolate (без Scrapcode Fracture) даёт −30 атакующему
  const defLexOnly = makeTechActor({
    name: "Магос Верн",
    int: 40,
    items: [installedImplant("Lex Inviolate", "good")]
  });
  const domLex = evaluateOpposedCyberHack({
    attacker, defenderActor: defLexOnly, targetItem: null,
    methodKey: "numericaDominion", attackerRoll: 10, defenderRoll: 90
  });
  assert.equal(domLex.blocked, false);
  assert.equal(domLex.lexPen, -30);

  // Скрапкод запрещён для демонического оружия
  const daemonSword = techWeapon("Демонический клинок", {}, { daemonWeapon: { bound: true, demonWb: 5 } });
  const scrapBlocked = evaluateOpposedCyberHack({
    attacker, targetItem: daemonSword, methodKey: "scrapcodeInjection", attackerRoll: 10
  });
  assert.equal(scrapBlocked.blocked, true);

  // Исповедь Скрапкода по обычному болтеру → заражение + ремонт оставляет residualEcho!
  const bolter = techWeapon("Болтер");
  const conf = evaluateOpposedCyberHack({
    attacker, targetItem: bolter, methodKey: "scrapcodeConfession", attackerRoll: 15
  });
  assert.equal(conf.attackerWin, true);
  assert.equal(conf.itemPatch["system.cyber.scrapcode"].state, "confession");
  assert.equal(conf.itemPatch["system.cyber.scrapcode"].corBonus, 4);

  // Ремонт Скрапкода: Tech-Use 75 − (4×5=20) = 55; бросок 15 → 5 DoS >= 4 → отремонтировано, но residualEcho = true
  bolter.system.cyber.scrapcode = conf.itemPatch["system.cyber.scrapcode"];
  const repOk = evaluateOpposedCyberHack({
    attacker, targetItem: bolter, methodKey: "repairScrapcode", attackerRoll: 15
  });
  assert.equal(repOk.attackerWin, true);
  assert.equal(repOk.itemPatch["system.cyber.scrapcode.state"], "none");
  assert.equal(repOk.itemPatch["system.cyber.scrapcode.residualEcho"], true);

  // Провал ремонта даёт +1 Усталость
  const repFail = evaluateOpposedCyberHack({
    attacker, targetItem: bolter, methodKey: "repairScrapcode", attackerRoll: 90
  });
  assert.equal(repFail.attackerWin, false);
  assert.equal(repFail.fatigueGain, 1);

  // Чистка Техзорцизма проверяет max(infoWard, scrapcode.dos) и полностью очищает предмет
  const purge = evaluateOpposedCyberHack({
    attacker, targetItem: bolter, methodKey: "techsorcismPurge", attackerRoll: 5
  });
  assert.equal(purge.defenderAutoDos, bolter.system.cyber.scrapcode.dos);
  assert.equal(purge.attackerWin, true);
  assert.equal(purge.itemPatch["system.cyber.scrapcode"].residualEcho, false);

  // Восстание Техзорцизма против Демонического оружия (W=50, Tech-Use(I)-10 = 65) изолирует демона на ceil(margin/2) раундов
  const rebel = evaluateOpposedCyberHack({
    attacker, targetItem: daemonSword, methodKey: "techsorcismRebellion",
    attackerRoll: 10, defenderRoll: 60 // attacker 6 DoS (65 vs 10) vs daemon fail (0 DoS) → margin 6 → ceil(6/2)=3
  });
  assert.equal(rebel.attackerWin, true);
  assert.equal(rebel.itemPatch["system.cyber.hacked"].mode, "suppressed");
  assert.equal(rebel.itemPatch["system.cyber.hacked"].roundsLeft, 3);
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. Электу-Индукторы, Бейджи и GM-релей whCyberItemPatch
// ═════════════════════════════════════════════════════════════════════════════

test("Electoo-Inductors recharge respects source limits, quality mod, and Manipulus Motive Banks", () => {
  const tp = makeTechActor({
    int: 40,
    techRank: "knows", // 40
    energy: { value: 1, max: 5 },
    items: [
      installedImplant("Electoo-Inductors", "good"),      // +10 (DoomBC стр. 20)
      installedImplant("Manipulus Motive Banks", "common") // +20, Полудействие
    ]
  });
  const prof = computeElectooProfile(tp);
  assert.equal(prof.totalMod, 30);
  assert.equal(prof.actionLabel, "Полудействие");

  // Батарея лазгана (limit 2): порог 70, бросок 15 → 6 DoS, но лимит источника = 2 → +2 ⚡ (1 → 3)
  const r = evaluateElectooRecharge({ actor: tp, sourceKey: "lasBattery", rollValue: 15 });
  assert.equal(r.threshold, 70);
  assert.equal(r.rawGain, 2);
  assert.equal(r.actualGain, 2);
  assert.equal(r.nextEnergy, 3);
});

test("Cyber item badges, block warnings, and validateCyberItemPatch security", () => {
  const item = techWeapon("Лазпистолет", {
    infoWard: 3,
    noosphereLinked: true,
    electronicSecurity: "high",
    scrapcode: { state: "injected", dos: 4, corBonus: 3, ownerName: "Еретех", residualEcho: false },
    hacked: { active: true, mode: "disabled", by: "Магос", dos: 2, roundsLeft: 2 }
  });
  const badges = buildItemCyberBadges(item);
  assert.equal(badges.length, 5);
  assert.ok(badges.some(b => b.kind === "ward" && b.text === "Инф.3"));
  assert.ok(badges.some(b => b.kind === "scrap"));
  assert.ok(badges.some(b => b.kind === "hack" && /Отключён/.test(b.text)));

  const warn = getItemCyberBlockWarning(item, { name: "Герой", system: { alignment: "loyalist" } });
  assert.match(warn, /отключён/i);

  // Валидация GM-релея whCyberItemPatch
  const gmUser = { id: "uGM", isGM: true };
  const stranger = { id: "uBad", isGM: false };
  const users = new Map([["uGM", gmUser], ["uBad", stranger]]);
  const targetActor = { id: "aTgt", testUserPermission: () => false };

  const rejected = validateCyberItemPatch(
    { userId: "uBad", patch: { "system.cyber.infoWard": 5 } },
    { users, actor: targetActor, item }
  );
  assert.equal(rejected.ok, false);

  const accepted = validateCyberItemPatch(
    {
      userId: "uGM",
      patch: {
        "system.cyber.infoWard": 999,
        "system.cyber.hacked": { active: true, mode: "disabled", by: "Магос", dos: 50, roundsLeft: 100 },
        "system.damage": "999d10" // запрещённое поле должно быть отброшено!
      }
    },
    { users, actor: targetActor, item }
  );
  assert.equal(accepted.ok, true);
  assert.equal(accepted.patch["system.cyber.infoWard"], 30, "Clamped to max 30");
  assert.equal(accepted.patch["system.cyber.hacked"].roundsLeft, 50, "Clamped to max 50");
  assert.equal("system.damage" in accepted.patch, false, "Non-cyber fields must be stripped");
});

// ═════════════════════════════════════════════════════════════════════════════
// 7. Чистокровные Астартес (Pure-seeded) из Google Doc
// ═════════════════════════════════════════════════════════════════════════════

test("Pure-seeded subrace matches Google Doc spec (1500 XP, +5 S/T/WP/Int/Inf, skills, Ancient Warrior, 3 traits)", () => {
  assert.ok(RACES.astartes.subraces.includes("pureSeeded"));
  assert.equal(SUBRACES.pureSeeded, "Чистокровный");

  const ps = SUBRACE_DATA.pureSeeded;
  assert.equal(ps.label, "Чистокровный");
  assert.equal(ps.cost, 1500);
  assert.equal(ps.isPureSeeded, true);
  assert.deepEqual(ps.charMods, { s: 5, t: 5, wp: 5, int: 5, inf: 5 });
  assert.match(ps.skills, /Scholastic Lore \(Philosophy, Tactica Imperialis\)/);
  assert.match(ps.skills, /Forbidden Lore \(Horus Heresy and Long War\)\+10/);
  assert.match(ps.skills, /Common Lore \(Imperium\)/);
  assert.deepEqual(ps.talents, ["Ancient Warrior"]);
  assert.equal(ps.traits.length, 3);
  assert.deepEqual(PURE_SEEDED_RACE_TRAITS.map(t => t.name), ps.traits.map(t => t.name));
});

test("Pure-seeded Flesh of the Primarch's Flesh strips legion gene-seed defects while preserving positive traits", () => {
  // Имперские Кулаки (VII): обычно без susan и betcher, но +5 ран
  const fistsStd = resolveGeneMuts({ num: "VII" }, null, { pureSeeded: false });
  assert.deepEqual(fistsStd.off, ["susan", "betcher"]);
  const fistsPure = resolveGeneMuts({ num: "VII" }, null, { pureSeeded: true });
  assert.deepEqual(fistsPure.off, []);
  assert.equal(fistsPure.wounds, 5);

  // Гвардия Ворона (XIX): обычно без mucranoid и betcher
  const ravenPure = resolveGeneMuts({ num: "XIX" }, null, { pureSeeded: true });
  assert.deepEqual(ravenPure.off, []);

  // Саламандры (XVIII): +10 S/T и fireSoak 4 сохраняются, а штрафы -10 Ag, -2 Init и noBlindCap снимаются!
  const salaPure = resolveGeneMuts({ num: "XVIII" }, null, { pureSeeded: true });
  assert.deepEqual(salaPure.val, { s: 10, t: 10 });
  assert.equal(salaPure.init, 0);
  assert.equal(salaPure.noBlindCap, false);
  assert.equal(salaPure.fireSoak, 4);

  // Повелители Ночи (VIII): Тёмное Зрение без штрафа на ярком свету и с защитой от ослепления
  const nlPure = resolveGeneMuts({ num: "VIII" }, null, { pureSeeded: true });
  assert.equal(nlPure.noBlindCap, false);
  assert.match(nlPure.traits[0].benefit, /без штрафа на ярком свету/i);

  // physiology() распознаёт Чистокровного и отключает легионные дефекты
  const pureActor = {
    type: "character",
    system: { race: "astartes", subrace: "pureSeeded", geneSeed: { legion: "VII", chapter: "", lost: [] } },
    items: []
  };
  const phys = physiology(pureActor);
  assert.equal(phys.pureSeeded, true);
  assert.equal(phys.off.has("susan"), false);
  assert.equal(phys.off.has("betcher"), false);
  assert.equal(phys.has("susan"), true);
  assert.equal(phys.has("betcher"), true);
});

test("Pure-seeded Weight of Ages gives 50% discount on Veteran of the Long War and flags Mental Trauma/Disorder rules", () => {
  const pureActor = {
    type: "character",
    system: { race: "astartes", subrace: "pureSeeded", eliteArchetypes: [] },
    items: []
  };
  const normalActor = {
    type: "character",
    system: { race: "astartes", subrace: "", eliteArchetypes: [] },
    items: []
  };
  const vetEntry = { name: "Ветеран Долгой Войны", xpCost: 2000 };
  const otherEntry = { name: "Чёрный Тамплиер", xpCost: 2000 };

  assert.equal(calcEliteXpCost(vetEntry, normalActor), 2000);
  assert.equal(calcEliteXpCost(vetEntry, pureActor), 1000, "50% discount for Pure-seeded");
  assert.equal(calcEliteXpCost(otherEntry, pureActor), 2000, "Other elites unaffected");

  assert.equal(hasWeightOfAges(pureActor), true);
  assert.equal(hasWeightOfAges(normalActor), false);
  assert.equal(hasWeightOfAges({
    system: { subrace: "" },
    items: [{ type: "trait", name: "Weight of Ages / Груз Веков" }]
  }), true);
});

test("Subrace sheet transition applies and cleanly switches Primaris and Pure-seeded traits, stats, skills, talents & XP", () => {
  const baseSys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  baseSys.race = "astartes";
  baseSys.subrace = "";
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    baseSys.characteristics[k].base = 40;
  }
  baseSys.experience = { total: 5000, spentOther: 0 };

  const actor = {
    type: "character",
    name: "Каэлен Ворр",
    system: baseSys,
    _source: { system: structuredClone(baseSys) },
    items: [
      { id: "ds1", type: "trait", name: "Dark Sight / Тёмное Зрение", system: { benefit: "Оккулоб: на ярком свету −10. Не защищает от ослепления." } }
    ],
    flags: {}
  };

  // 1. Выбор Примарис прямо на листе: 3 черты + 2000 XP
  const toPrim = planSubraceTransition(actor, "", "primaris");
  assert.equal(toPrim.traitsToCreate.length, 3);
  assert.deepEqual(toPrim.traitsToCreate.map(t => t.name), SUBRACE_DATA.primaris.traits.map(t => t.name));
  assert.equal(toPrim.actorUpdates["system.experience.spentOther"], 2000);
  assert.equal(toPrim.actorUpdates["flags.warhammer-dbc.subraceXpCost"], 2000);

  // Симулируем применённый Примарис и переход в Чистокровного
  const primActor = {
    ...actor,
    system: { ...baseSys, subrace: "primaris", experience: { total: 5000, spentOther: 2000 } },
    _source: { system: { ...structuredClone(baseSys), subrace: "primaris", experience: { total: 5000, spentOther: 2000 } } },
    items: [
      ...actor.items,
      ...toPrim.traitsToCreate.map((t, i) => ({ ...t, id: `pt${i}` }))
    ],
    flags: { "warhammer-dbc": { subraceXpCost: 2000 } }
  };

  // 2. Переход Примарис → Чистокровный: удаляет 3 черты Примарис, выдаёт 3 черты Чистокровного, +5 S/T/WP/Int/Inf, 1500 XP, Ancient Warrior, 4 знания, обновляет Dark Sight
  const toPure = planSubraceTransition(primActor, "primaris", "pureSeeded");
  assert.equal(toPure.removeTraitIds.length, 3);
  assert.equal(toPure.traitsToCreate.length, 3);
  assert.equal(toPure.actorUpdates["system.characteristics.s.base"], 45);
  assert.equal(toPure.actorUpdates["system.characteristics.t.base"], 45);
  assert.equal(toPure.actorUpdates["system.characteristics.wp.base"], 45);
  assert.equal(toPure.actorUpdates["system.characteristics.int.base"], 45);
  assert.equal(toPure.actorUpdates["system.characteristics.inf.base"], 45);
  assert.equal(toPure.actorUpdates["system.experience.spentOther"], 1500);
  assert.deepEqual(toPure.talentsToGrant, ["Ancient Warrior"]);
  assert.match(toPure.skillsText, /Horus Heresy and Long War/);
  assert.equal(toPure.itemUpdates.length, 1);
  assert.match(toPure.itemUpdates[0]["system.benefit"], /без штрафа на ярком свету/i);

  // 3. Снятие Чистокровного (→ "") откатывает черты, ровно −5 с S/T/WP/Int/Inf и −1500 XP
  const pureSys = structuredClone(baseSys);
  pureSys.subrace = "pureSeeded";
  for (const k of ["s", "t", "wp", "int", "inf"]) pureSys.characteristics[k].base = 45;
  pureSys.experience.spentOther = 1500;
  const pureActor = {
    ...actor,
    system: pureSys,
    _source: { system: structuredClone(pureSys) },
    items: [
      ...actor.items,
      ...toPure.traitsToCreate.map((t, i) => ({ ...t, id: `ps${i}` }))
    ],
    flags: { "warhammer-dbc": { subraceXpCost: 1500, subraceCharMods: { s: 5, t: 5, wp: 5, int: 5, inf: 5 } } }
  };
  assert.equal(subraceNeedsApply(pureActor), false);

  const cleared = planSubraceTransition(pureActor, "pureSeeded", "");
  assert.equal(cleared.removeTraitIds.length, 3);
  assert.equal(cleared.actorUpdates["system.characteristics.s.base"], 40);
  assert.equal(cleared.actorUpdates["system.characteristics.inf.base"], 40);
  assert.equal(cleared.actorUpdates["system.experience.spentOther"], 0);

  // 4. Актор с уже выбранной субрасой без выданных черт детектируется subraceNeedsApply() === true
  const unapplied = { ...actor, system: { ...baseSys, subrace: "pureSeeded" } };
  assert.equal(subraceNeedsApply(unapplied), true);
});
