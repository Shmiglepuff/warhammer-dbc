// tests/wave5-elites-gaps.test.mjs
// Полный набор тестов Волны 5B:
//  • Чистая L1-архитектура elites-wave5-passives.mjs, отсутствие кириллических \b/\w, лимит <= 900 строк
//  • 0 коллизий ключей ELITE_TALENTS_WAVE5 со всеми существующими реестрами талантов
//  • 100% соответствие схеме ALLOWED_TALENT_MECH_KEYS (validate-system.mjs)
//  • 29/29 покрытие AELDARI_TALENTS_EXT (TALENT_MECH + ELITE_TALENTS_WAVE5)
//  • Функциональные проверки всех 17 элитных архетипов Волны 5B + хелперов chaos-gaps.mjs и xenos-gaps.mjs

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ELITES_WAVE5_SPECS,
  ELITE_TALENTS_WAVE5,
  matchWave5Elites,
  resolveWave5EliteDerived,
  wave5EliteTestMods,
  wave5EliteAttackMods,
  wave5EliteDamageIn
} from "../module/constants/elites-wave5-passives.mjs";
import { TALENT_MECH } from "../module/constants/talent-mechanics.mjs";
import { TALENT_MECH_AELDARI } from "../module/constants/talent-mech-aeldari.mjs";
import { TALENT_MECH_CORE_EXT } from "../module/constants/talent-mech-core-ext.mjs";
import { TALENT_MECH_WAVE3 } from "../module/constants/talent-mech-wave3.mjs";
import { AELDARI_TALENTS_EXT } from "../module/constants/aeldari-talents-ext.mjs";
import { EXTRA_TALENT_MECH } from "../module/automation/rules/talents/extra-mech.mjs";
import { ALLOWED_TALENT_MECH_KEYS } from "../tools/validate-system.mjs";
import {
  machineSpiritCount,
  bloodShieldGain,
  paragonCoilBonus,
  boneRuneCapacity,
  wave5ChaosGapSummary
} from "../module/elite/chaos-gaps.mjs";
import { runChaosAction, chaosTools } from "../module/elite/chaos.mjs";
import { chaosRules as R } from "../module/elite/chaos-rules.mjs";
import {
  darkSurgeryStep,
  freezeTheBloodEffects,
  devouringOfLifeEval,
  markOfRevengeCap,
  elixicantToxicReduction,
  archonCommandProfile,
  wave5XenosGapSummary
} from "../module/elite/xenos-gaps.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function makeActor({
  name = "Hero",
  chars = {},
  items = [],
  flags = {},
  corruption = 0,
  psyRating = 0,
  patron = "",
  elites = []
} = {}) {
  const baseChars = {
    ws: { total: 50, base: 50, bonus: 5, supernatural: 0 },
    bs: { total: 50, base: 50, bonus: 5, supernatural: 0 },
    s:  { total: 40, base: 40, bonus: 4, supernatural: 0 },
    t:  { total: 40, base: 40, bonus: 4, supernatural: 0 },
    ag: { total: 50, base: 50, bonus: 5, supernatural: 0 },
    int:{ total: 50, base: 50, bonus: 5, supernatural: 0 },
    per:{ total: 50, base: 50, bonus: 5, supernatural: 0 },
    wp: { total: 50, base: 50, bonus: 5, supernatural: 0 },
    fel:{ total: 40, base: 40, bonus: 4, supernatural: 0 },
    inf:{ total: 60, base: 60, bonus: 6, supernatural: 0 }
  };
  const characteristics = {};
  for (const [k, v] of Object.entries(baseChars)) {
    const ov = chars[k] || {};
    const merged = { ...v, ...ov };
    if (ov.total != null && ov.bonus == null) {
      merged.bonus = Math.floor(ov.total / 10) + (merged.supernatural || 0);
    }
    characteristics[k] = merged;
  }
  return {
    id: `act-${name}`,
    name,
    type: "character",
    isOwner: true,
    items,
    flags: { "warhammer-dbc": { ...flags } },
    system: {
      characteristics,
      corruption: { value: corruption, unnatural: 0 },
      psyker: { rating: psyRating, baseRating: psyRating, currentRating: psyRating },
      patronGod: patron,
      eliteArchetypes: elites,
      conditions: {},
      wounds: { value: 18, max: 20, critical: 0 },
      fate: { value: 3, max: 4 },
      energy: { value: 10, maxTotal: 10 },
      cognition: { value: 6 }
    },
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async update(patch) {
      for (const [p, val] of Object.entries(patch || {})) {
        const parts = p.split(".");
        let node = this;
        for (let i = 0; i < parts.length - 1; i++) {
          node[parts[i]] ??= {};
          node = node[parts[i]];
        }
        node[parts[parts.length - 1]] = structuredClone(val);
      }
    }
  };
}

const tr = (name) => ({ id: name, type: "trait", name, system: {} });
const tl = (name) => ({ id: name, type: "talent", name, system: {} });

// ── 1. Архитектурные ограничения, L1, лимит строк и запрет \b/\w на кириллице ─
test("Wave 5B architecture: strict L1 imports, <=900 lines for elite gaps, zero Cyrillic \\b or \\w", () => {
  const w5Path = path.join(ROOT, "module/constants/elites-wave5-passives.mjs");
  const chaosPath = path.join(ROOT, "module/elite/chaos-gaps.mjs");
  const xenosPath = path.join(ROOT, "module/elite/xenos-gaps.mjs");

  const w5Src = fs.readFileSync(w5Path, "utf8");
  const chaosSrc = fs.readFileSync(chaosPath, "utf8");
  const xenosSrc = fs.readFileSync(xenosPath, "utf8");

  // Strict L1: elites-wave5-passives.mjs imports ONLY from ./ within module/constants/
  const impRe = /(?:import\s+[\s\S]*?\s+from\s+|import\s*\()\s*["']([^"']+)["']/g;
  const w5Imports = [...w5Src.matchAll(impRe)].map(m => m[1]);
  assert.ok(w5Imports.length >= 1);
  for (const spec of w5Imports) {
    assert.ok(spec.startsWith("./") && !spec.startsWith("../"), `L1 violation in elites-wave5-passives.mjs: ${spec}`);
  }

  // chaos-gaps & xenos-gaps cannot import top-level module/sheets/ or module/apps/ and must stay <= 900 lines
  for (const [label, filePath, src] of [
    ["chaos-gaps.mjs", chaosPath, chaosSrc],
    ["xenos-gaps.mjs", xenosPath, xenosSrc]
  ]) {
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines <= 900, `${label} exceeds 900 lines: ${lines}`);
    const imps = [...src.matchAll(impRe)].map(m => m[1]);
    for (const spec of imps) {
      if (!spec.startsWith(".")) continue;
      const targetRel = path.relative(ROOT, path.resolve(path.dirname(filePath), spec)).replace(/\\/g, "/");
      const toLayer = targetRel.startsWith("module/") ? targetRel.split("/")[1] : "root";
      assert.ok(toLayer !== "sheets" && toLayer !== "apps", `${label} must not import module/${toLayer}/: ${spec}`);
    }
  }

  // Zero Cyrillic \b or \w in regex literals across all three files (ignoring line comments)
  for (const [label, src] of [
    ["elites-wave5-passives.mjs", w5Src],
    ["chaos-gaps.mjs", chaosSrc],
    ["xenos-gaps.mjs", xenosSrc]
  ]) {
    const codeOnly = src.replace(/^\s*\/\/.*$/gm, "");
    assert.equal(/\/[^/\n]*[а-яёА-ЯЁ][^/\n]*\\[bwBW]/.test(codeOnly), false, `${label} contains Cyrillic regex with \\b/\\w`);
    assert.equal(/\/[^/\n]*\\[bwBW][^/\n]*[а-яёА-ЯЁ]/.test(codeOnly), false, `${label} contains \\b/\\w regex with Cyrillic`);
  }
});

// ── 2. Ноль коллизий ключей и 100% валидация схемы TALENT_MECH ────────────────
test("ELITE_TALENTS_WAVE5 has 0 collisions with existing TALENT_MECH maps, valid schema, and 29/29 AELDARI_TALENTS_EXT coverage", () => {
  const nlBootKeys = [
    "Patient Stalker", "Night Haunter's Mark", "Judge and Executioner", "Feast of Fear",
    "Surgical Strike", "Raze and Ruin", "Contempt for the Lesser", "Keep Them Breathing",
    "Shroud of Night", "Lord of Terror"
  ];
  const existingOther = new Set([
    ...Object.keys(TALENT_MECH_AELDARI),
    ...Object.keys(TALENT_MECH_CORE_EXT),
    ...Object.keys(TALENT_MECH_WAVE3),
    ...Object.keys(EXTRA_TALENT_MECH),
    ...nlBootKeys
  ]);

  const w5Keys = Object.keys(ELITE_TALENTS_WAVE5);
  assert.ok(w5Keys.length >= 75, `Expected >= 75 entries in ELITE_TALENTS_WAVE5, got ${w5Keys.length}`);

  const collisions = w5Keys.filter(k => existingOther.has(k));
  assert.deepEqual(collisions, [], `Key collisions detected: ${collisions.join(", ")}`);
  for (const k of w5Keys) {
    assert.strictEqual(TALENT_MECH[k], ELITE_TALENTS_WAVE5[k], `ELITE_TALENTS_WAVE5["${k}"] merged intact into TALENT_MECH`);
  }

  // Validate every entry strictly against ALLOWED_TALENT_MECH_KEYS and validate-system.mjs rules
  for (const [name, schema] of Object.entries(ELITE_TALENTS_WAVE5)) {
    assert.ok(schema && typeof schema === "object" && !Array.isArray(schema), `${name}: plain object`);
    const keys = Object.keys(schema);
    assert.ok(keys.length > 0, `${name}: at least one mechanic key`);
    for (const k of keys) {
      assert.ok(ALLOWED_TALENT_MECH_KEYS.has(k), `${name}: disallowed key '${k}'`);
    }
    if ("test" in schema) {
      assert.ok(Array.isArray(schema.test) && schema.test.length > 0, `${name}.test non-empty array`);
      for (const row of schema.test) {
        assert.ok(Array.isArray(row.skill) || Array.isArray(row.char), `${name}.test row needs skill[] or char[]`);
      }
    }
    if ("hit" in schema) {
      assert.ok(Array.isArray(schema.hit) && schema.hit.length > 0, `${name}.hit non-empty array`);
      for (const row of schema.hit) {
        assert.ok(typeof row.mod === "number" || typeof row.mod === "function", `${name}.hit.mod numeric or fn`);
      }
    }
    if ("roll" in schema) assert.equal(typeof schema.roll, "function", `${name}.roll fn`);
    if ("toggle" in schema) {
      assert.equal(typeof schema.toggle.label, "string");
      assert.ok(schema.toggle.label.trim().length > 0);
      assert.equal(typeof schema.toggle.fx, "function");
    }
    if ("aim" in schema) {
      assert.ok(typeof schema.aim.melee === "number" || typeof schema.aim.ranged === "number");
    }
    if ("reroll" in schema) assert.ok(typeof schema.reroll === "string" && schema.reroll.trim().length > 0);
    if ("combatReroll" in schema) assert.equal(typeof schema.combatReroll, "boolean");
    if ("psy" in schema) assert.ok(schema.psy && typeof schema.psy === "object");
    if ("dmgIn" in schema) assert.ok(schema.dmgIn && typeof schema.dmgIn === "object");
  }

  // 29/29 coverage of AELDARI_TALENTS_EXT when ELITE_TALENTS_WAVE5 is merged with TALENT_MECH
  const merged = { ...TALENT_MECH, ...ELITE_TALENTS_WAVE5 };
  const uncoveredExt = AELDARI_TALENTS_EXT
    .map(t => t.name.split(" / ")[0].trim())
    .filter(en => !merged[en]);
  assert.deepEqual(uncoveredExt, [], `Uncovered AELDARI_TALENTS_EXT talents: ${uncoveredExt.join(", ")}`);
  assert.equal(AELDARI_TALENTS_EXT.length, 29);

  // All 17 target elites exist in ELITES_WAVE5_SPECS
  assert.equal(Object.keys(ELITES_WAVE5_SPECS).length, 17);
});

// ── 3. Аэльдари: Следопыт, Избранный Иши, Принц Кхейна ────────────────────────
test("Aeldari elites: Следопыт (Guerrilla, Raibh Ueserant, Acupuncture needler vs Chaos guard)", () => {
  const ranger = makeActor({
    chars: { per: { total: 65, bonus: 7 }, bs: { total: 65, bonus: 7 } },
    items: [
      tr("Guerrilla / Партизан"),
      tr("Raibh Ueserant / Ночь Наступает"),
      tl("Acupuncture / Иглоукалывание"),
      tl("Starstrider / Звездный Странник")
    ]
  });

  const der = resolveWave5EliteDerived(ranger);
  assert.equal(der.ignoreTerrain, true);
  assert.ok(der.matchedElites.includes("pathfinder"));
  assert.ok(der.summaryChips.some(c => c.includes("+4 СУ Stealth")));

  const stealthMods = wave5EliteTestMods(ranger, { skillKey: "stealth" });
  assert.ok(stealthMods.some(m => m.adv === true && m.talent === "Партизан"));
  assert.ok(stealthMods.some(m => m.deg === 4 && m.auto === true && m.talent === "Ночь Наступает"));

  const longRifle = { name: "Винтовка Рейнджера", system: { weaponType: "laser", weaponClass: "basic" } };
  const ambushAtk = wave5EliteAttackMods(ranger, { isMelee: false, weapon: longRifle, fromAmbush: true });
  assert.equal(ambushAtk.critBonus, 1);

  const needler = { name: "Игольная Винтовка", system: { weaponType: "needler", weaponClass: "basic" } };
  const neckAtk = wave5EliteAttackMods(ranger, { isMelee: false, weapon: needler, aimTarget: "neck" });
  assert.equal(neckAtk.ignoreNaturalArmour, true);
  assert.equal(neckAtk.ignoreTargetTb, true);

  // Guard: Chaos melee Acupuncture ("Acupuncture / Акупунктура") does NOT trigger Ranger needler roll fx
  const chaosActor = makeActor({ items: [tl("Acupuncture / Акупунктура")] });
  const sword = { name: "Клинок", system: { weaponType: "lowtech", weaponClass: "melee" } };
  assert.equal(ELITE_TALENTS_WAVE5["Acupuncture"].roll({ isMelee: true, weapon: sword, aimTarget: "neck" }), null);
  assert.equal(wave5EliteAttackMods(chaosActor, { isMelee: false, weapon: needler, aimTarget: "neck" }).ignoreTargetTb, false);

  // Starstrider toggle fx
  const starFx = ELITE_TALENTS_WAVE5["Starstrider"].toggle.fx(ranger);
  assert.equal(starFx.targetEvadeMod, -30);
  assert.equal(starFx.shieldRatingPenalty, 7);
});

test("Aeldari elites: Избранный Иши (3/3 traits + Beacon of Hope vow & Demon Fear ward)", () => {
  const isha = makeActor({
    chars: { int: { total: 60, bonus: 8 } },
    flags: { wave5Elite: { stationaryThisTurn: true, beaconVowActive: true } },
    items: [
      tr("The Healing Hand / Длань Исцеляющая"),
      tr("Nature’s Gift / Дар Природы"),
      tr("Nurgle's Favorite / Любимец Нургла"),
      tl("The Beacon of Hope / Маяк Надежды")
    ]
  });

  const der = resolveWave5EliteDerived(isha);
  assert.equal(der.immuneCorruption, true);
  assert.equal(der.extraReactions, 1);
  assert.equal(der.charValueBonus.ws, 8);
  assert.equal(der.charValueBonus.wp, 8);

  const medMods = wave5EliteTestMods(isha, { skillKey: "medicae" });
  assert.ok(medMods.some(m => m.mod === -10 && m.talent === "Длань Исцеляющая"));

  const dmgIn = wave5EliteDamageIn(isha, { fromDisease: true });
  assert.equal(dmgIn.fearReduce, 4);
  assert.ok(dmgIn.notes.some(n => n.includes("Маяк Надежды")));
});

test("Aeldari elites: Принц Кхейна (Thirst for War, Khorne's Favorite, Bloody Aura, Lava Shell, DESTROY! MURDER! WAR!)", () => {
  const prince = makeActor({
    chars: { ws: { total: 65, bonus: 8 }, s: { total: 55, bonus: 7 }, t: { total: 50, bonus: 5 } },
    items: [
      tr("Thirst for War / Жажда Войны"),
      tr("Khorne's Favorite / Любимец Кхорна"),
      tl("The Bloody Aura / Кровавая Аура"),
      tl("Lava Shell / Лавовая Оболочка"),
      tl("DESTROY! MURDER! WAR! / РАЗРУШАЙ! УБИВАЙ! ВОЙНА!")
    ]
  });

  const der = resolveWave5EliteDerived(prince);
  assert.equal(der.armourAll, 3);
  assert.equal(der.naturalWarpArmour, 3);
  assert.equal(der.charValueBonus.s, 5);
  assert.equal(der.charValueBonus.t, 5);

  const parryMods = wave5EliteTestMods(prince, { skillKey: "parry" });
  assert.ok(parryMods.some(m => m.talent === "Жажда Войны"));

  const atk = wave5EliteAttackMods(prince, { isMelee: true, targetIsVehicle: true, rofMode: "allout" });
  assert.equal(atk.ignoreDaemonic, true);
  assert.equal(atk.dmg, 4 + 7); // Bloody Aura ceil(8/2)=4 + DESTROY S.b=7
  assert.equal(atk.pen, 7);
  assert.equal(atk.shieldOverloadBonus, 15); // S.b 7 + WS.b 8

  // Anti-double-count when DESTROY! MURDER! WAR! toggle is already ticked
  const atkWithToggle = wave5EliteAttackMods(prince, {
    isMelee: true, targetIsVehicle: true, toggles: ["DESTROY! MURDER! WAR!"]
  });
  assert.equal(atkWithToggle.dmg, 4);
  assert.equal(atkWithToggle.pen, 0);

  // Lava Shell defense: immune E(Fl), halves other E, 3 Warp Armour
  const fireIn = wave5EliteDamageIn(prince, { damageType: "energy", subtype: "Fl", incomingDamage: 14 });
  assert.equal(fireIn.immuneFire, true);
  assert.equal(fireIn.warpArmour, 3);
  const lasIn = wave5EliteDamageIn(prince, { damageType: "energy", subtype: "Ls", incomingDamage: 14 });
  assert.equal(lasIn.halfEnergy, true);
  assert.equal(lasIn.dmgReduce, 7);
});

// ── 4. Друкхари: Архонт, Ночной Демон, Избиратель Плоти, Скорбные Пасти, Длань Архонта ─
test("Drukhari elites: Архонт, Ночной Демон, Избиратель Плоти, Скорбные Пасти, Длань Архонта + xenos-gaps helpers", () => {
  // Archon
  const archon = makeActor({
    chars: { inf: { total: 75, bonus: 11, supernatural: 4 } },
    items: [
      tl("Ascension of Weapon / Возвышение Оружия"),
      tl("Fight, Die In My Name! / В Бой! Умрите Во Имя Меня!"),
      tl("Devious Mind / Коварный Ум")
    ]
  });
  const ap = archonCommandProfile(archon);
  assert.equal(ap.maxAscendedWeapons, 4); // ceil(11/3)
  assert.equal(ap.fightDieTestMod, -30);
  assert.equal(ap.fightDieBonus, 11);
  assert.equal(ap.fightDieRounds, 4);
  assert.equal(ap.deviousSenseRange, 11);
  assert.equal(ap.deviousHardBlockRange, 3);
  assert.ok(resolveWave5EliteDerived(archon).summaryChips.length === 3);

  // Night Fiend
  const fiend = makeActor({
    chars: { fel: { total: 45, bonus: 4 } },
    items: [tl("Shimmering Bodies / Мерцающие Тела"), tl("Freeze the Blood / Заморозить Кровь")]
  });
  assert.equal(ELITE_TALENTS_WAVE5["Shimmering Bodies"].test[0].adv, true);
  assert.ok(wave5EliteAttackMods(fiend, { isMelee: true }).notes.some(n => n.includes("Заморозить Кровь")));
  const ftb = freezeTheBloodEffects(3);
  assert.equal(ftb.testMod, -20);
  assert.equal(ftb.rounds, 3);
  assert.equal(ftb.halveApFloor, true);

  // Flesh Picker
  const picker = makeActor({
    chars: { int: { total: 55, bonus: 9, supernatural: 4 } },
    items: [
      tr("Dark Surgery / Тёмная Хирургия"),
      tr("Berten-Zhar / Тело Смерти"),
      tl("Dissection / Рассечение"),
      tl("Devouring of Life / Поглощение Жизни")
    ]
  });
  assert.equal(wave5EliteTestMods(picker, { skillKey: "medicae" }).length, 3);
  const bz = { name: "Бертен-Жар", system: { damageType: "rending", weaponClass: "melee" } };
  const bzAtk = wave5EliteAttackMods(picker, { isMelee: true, weapon: bz, aimTarget: "joint" });
  assert.equal(bzAtk.critBonus, 1);
  assert.equal(bzAtk.hitMod, 0); // no double-count with ELITE_TALENTS_WAVE5["Dissection"].aim.joint (+10)
  assert.equal(ELITE_TALENTS_WAVE5["Dissection"].aim.joint, 10);
  assert.deepEqual(darkSurgeryStep("dmg", 4).addDmg, 4);
  assert.equal(darkSurgeryStep("critBoost", 1, { currentCrit: 5, isHead: true, unnaturalInt: 4 }).nextCrit, 7);
  assert.equal(darkSurgeryStep("critBoost", 1, { currentCrit: 5, isHead: false, unnaturalInt: 4 }).nextCrit, 8);
  assert.deepEqual(devouringOfLifeEval(5, 4, "crit"), { testMod: 20, range: 25, unsoakableDmg: 5, healWounds: 8 });
  assert.deepEqual(devouringOfLifeEval(5, 4, "death"), { testMod: 20, range: 5, unsoakableDmg: 0, healWounds: 4 });

  // Mournful Maws
  const maws = makeActor({
    chars: { inf: { total: 70, bonus: 7 } },
    flags: { wave5Elite: { timeHasComeActive: true } },
    items: [
      tr("Mark of Revenge / Метка Мести"),
      tr("The Time Has Come / Время Пришло"),
      tl("Fear Incarnate / Воплощение Страха"),
      tl("Fear Incarnate / Воплощение Страха"),
      tl("Whisper of Death / Шёпот Смерти")
    ]
  });
  const mawsDer = resolveWave5EliteDerived(maws);
  assert.equal(mawsDer.markOfRevengeLimit, 3); // ceil(7/3)
  assert.equal(mawsDer.fearDelta, 3); // 1 (Time Has Come) + 2 (Fear Incarnate ×2)
  assert.ok(wave5EliteTestMods(maws, { skillKey: "scholasticLore", spec: "Occult" }).some(m => m.mod === 20));
  assert.equal(markOfRevengeCap(maws).whisperPenalty, -21);

  // Hand of the Archon
  const hand = makeActor({
    chars: { int: { total: 55, bonus: 7 }, fel: { total: 50, bonus: 5 } },
    flags: { wave5Elite: { outnumberedEnemies: 8, commanderFelBonus: 6 } },
    items: [
      tr("Equalize The Odds / Уравнивание Шансов"),
      tl("Elixicant / Эликсикант"),
      tl("Kabalite Agent / Агент Кабалит")
    ]
  });
  assert.equal(resolveWave5EliteDerived(hand).toxicReduce, 3); // ceil(7/3)
  assert.ok(wave5EliteTestMods(hand, { skillKey: "awareness" }).some(m => m.mod === 6 && m.auto === true));
  assert.equal(wave5EliteDamageIn(hand, { toxicRating: 4 }).toxicReduce, 3);
  assert.equal(elixicantToxicReduction(hand, 4).effectiveToxic, 1);
  assert.ok(wave5XenosGapSummary(hand, tl("Elixicant / Эликсикант")).includes("Toxic −3"));
});

// ── 5. Хаос: Лорд-Дискордант, Кузнец Крови, Герольд, Чернокнижник, Малагра ────
test("Chaos elites: Лорд-Дискордант, Кузнец Крови, Герольд, Чернокнижник, Малагра", () => {
  // Lord Discordant
  const discordant = makeActor({
    chars: { int: { total: 66, bonus: 6 }, wp: { total: 50, bonus: 5 } },
    items: [
      tr("Machine Spirit Thief / Вор Духов Машины"),
      tr("Corrupted Noosphere / Порченная Ноосфера"),
      tr("Daemonic Uplink / Демоническое Подключение"),
      tl("Hellbound / Адосвязанный"),
      tl("Tortured Spirit / Истерзанный Дух")
    ]
  });
  assert.equal(machineSpiritCount(3, 6), 3);
  assert.equal(machineSpiritCount(1, 9), 3);
  assert.equal(resolveWave5EliteDerived(discordant).summaryChips.length, 4);
  assert.ok(wave5EliteAttackMods(discordant, { isMelee: true, targetIsVehicle: true }).notes[0].includes("Вор Духов Машины"));

  // Bloodsmith
  const bloodsmith = makeActor({
    flags: { wave5Elite: { daemonPlateWp: 5, daemonWeaponWp: 4, secondDaemonWp: 6 } },
    items: [
      tr("Ring of Blood / Кольцо Крови"),
      tl("Daemon Plate / Демонические Латы"),
      tl("Blood Shield / Кровавый Щит"),
      tl("Unforge / Расковать"),
      tl("Bound by Blood / Связанный Кровью")
    ]
  });
  const bsDer = resolveWave5EliteDerived(bloodsmith);
  assert.equal(bsDer.charBonus.s, 5);
  assert.equal(bsDer.charBonus.ag, 5);
  assert.equal(bsDer.charBonus.t, 5);
  assert.equal(bsDer.ablativeMax, 8);
  const dSword = { name: "Демонический Клинок", system: { weaponClass: "melee", weaponProps: [{ key: "daemonWeapon" }] } };
  const bsAtk = wave5EliteAttackMods(bloodsmith, { isMelee: true, weapon: dSword });
  assert.equal(bsAtk.dmg, 6);
  assert.equal(bsAtk.pen, 6);
  assert.deepEqual(bloodShieldGain(5, 4), { gain: 3, next: 8, cap: 8 });

  // Herald
  const herald = makeActor({
    chars: { wp: { total: 55, bonus: 5 } },
    items: [
      tr("Delegate / Делегат"),
      tr("Noblesse Oblige / Благородство Обязывает"),
      tl("Tip Of The Spear / Остриё Копья"),
      tl("Stand Your Ground / Ни Шагу Назад"),
      tl("Greater Herald / Высший Герольд")
    ]
  });
  assert.equal(ELITE_TALENTS_WAVE5["Stand Your Ground"].test[1].mod, 20);
  assert.ok(wave5EliteTestMods(herald, { skillKey: "commerce" }).some(m => m.talent === "Делегат"));

  // Chaos Warlock
  const warlock = makeActor({
    corruption: 45,
    items: [
      tr("Dark Arts / Тёмные Искусства"),
      tl("Cannibal Mage / Маг-Каннибал"),
      tl("Final Echo / Последнее Эхо"),
      tl("Listener / Слушающий"),
      tl("Silent Student / Тихий Ученик")
    ]
  });
  assert.equal(resolveWave5EliteDerived(warlock).psyPrCap, 4);
  assert.equal(ELITE_TALENTS_WAVE5["Silent Student"].test[0].mod, 30);

  // Malagra
  const malagra = makeActor({
    chars: { per: { total: 65, bonus: 8 } },
    flags: { wave5Elite: { paragonCoilActive: true } },
    items: [
      tr("Digital Ghost / Цифровой Призрак"),
      tr("Paragon Coil / Совершенная Катушка"),
      tl("Prescontax / Пресконтакс"),
      tl("Iovex / Йовекс")
    ]
  });
  const mDer = resolveWave5EliteDerived(malagra);
  assert.equal(mDer.charValueBonus.int, 33); // ceil(65/2)
  assert.equal(mDer.charBonus.int, undefined); // no double-counting I.b
  assert.ok(wave5EliteTestMods(malagra, { skillKey: "techUse" }).some(m => m.mod === 10));
  const lum = { name: "Luminen Shock / Люминен Шок", system: { weaponClass: "ranged" } };
  const mAtk = wave5EliteAttackMods(malagra, { isMelee: false, weapon: lum });
  assert.equal(mAtk.bonusDice, 1);
  assert.equal(mAtk.pen, 4); // ceil(8/2)
  // Guard when toggle is already checked
  assert.equal(wave5EliteAttackMods(malagra, { isMelee: false, weapon: lum, toggles: ["Iovex"] }).bonusDice, 0);
  assert.deepEqual(paragonCoilBonus(malagra), { intBonus: 33, intbBonus: 4, iovexPen: 4 });
});

// ── 6. Повелители Ночи, Ассасин Культа Смерти и Шаман Зверолюдей ──────────────
test("Night Lords, Death Cult Assassin & Beastman Shaman elites", () => {
  // Winged Terror
  const wt = makeActor({
    chars: { ag: { total: 60, bonus: 8 } },
    flags: { wave5Elite: { altitude: "high" } },
    items: [
      tr("Небесная Охота"),
      tl("Talon Dive / Пике Когтей"),
      tl("Pack of Wings / Крылатая Стая"),
      tl("Sanguine Sight / Кровавый Взор"),
      tl("Warp Hunger / Жажда Варпа")
    ]
  });
  assert.equal(resolveWave5EliteDerived(wt).flyerMod, 2);
  const dive = wave5EliteAttackMods(wt, { isMelee: true, rofMode: "charge", fromHighAltitude: true });
  assert.equal(dive.hitMod, 10);
  assert.equal(dive.bonusDice, 1);
  assert.equal(dive.ignoreCover, true);
  // Anti-double-count when nl#wt-talon is already ticked
  const diveNL = wave5EliteAttackMods(wt, { isMelee: true, rofMode: "charge", fromHighAltitude: true, toggles: ["nl#wt-talon"] });
  assert.equal(diveNL.bonusDice, 0);
  assert.ok(wave5EliteDamageIn(wt, { isRanged: true }).notes.some(n => n.includes("−10")));

  // Terror Squad
  const ts = makeActor({
    flags: { wave5Elite: { facelessActive: true } },
    items: [
      tl("Faceless / Безликий"),
      tl("Maimer / Калечащий"),
      tl("Butcher's Encore / Повтор Палача")
    ]
  });
  assert.equal(resolveWave5EliteDerived(ts).fearDelta, 1);
  assert.equal(wave5EliteAttackMods(ts, { isMelee: true, targetImpaired: true }).critBonus, 1);
  assert.equal(wave5EliteAttackMods(ts, { isMelee: true, targetImpaired: true, toggles: ["nl#ts-maimer"] }).critBonus, 0);

  // Death Cult Assassin (Master of Evasion + Death Dealer)
  const dcaLight = makeActor({
    chars: { ag: { total: 68, bonus: 8 } },
    items: [
      { id: "arm", type: "armor", name: "Mesh", system: { equipped: true, head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4, maxAgility: 100, properties: [] } },
      tl("Master of Evasion / Мастер Уклонения"),
      tl("Death Dealer / Торговец Смертью")
    ]
  });
  assert.equal(ELITE_TALENTS_WAVE5["Master of Evasion"].test[0].deg(dcaLight), 8);
  assert.ok(wave5EliteAttackMods(dcaLight, { isMelee: true }).notes.some(n => n.includes("Торговец Смертью")));

  const dcaHeavy = makeActor({
    chars: { ag: { total: 68, bonus: 8 } },
    items: [
      { id: "arm", type: "armor", name: "Carapace", system: { equipped: true, head: 6, body: 6, leftArm: 6, rightArm: 6, leftLeg: 6, rightLeg: 6, maxAgility: 100, properties: [] } },
      tl("Master of Evasion / Мастер Уклонения")
    ]
  });
  assert.equal(ELITE_TALENTS_WAVE5["Master of Evasion"].test[0].deg(dcaHeavy), 0);
  assert.ok(resolveWave5EliteDerived(dcaHeavy).summaryChips.some(c => c.includes("отключён")));

  // Beastman Shaman (Bone-Rune Etching)
  const shaman = makeActor({
    corruption: 52,
    psyRating: 6,
    patron: "nurgle",
    chars: { wp: { total: 55, bonus: 5 } },
    items: [tl("Bone-Rune Etching / Костяная Рунопись"), tl("Summon Herd Spirits / Призыв Духов Стада")]
  });
  const shDer = resolveWave5EliteDerived(shaman);
  assert.equal(shDer.boneRuneLimit, 5);
  assert.ok(shDer.summaryChips.some(c => c.includes("Нургл")));
  const occMods = wave5EliteTestMods(shaman, { skillKey: "scholasticLore", spec: "Occult" });
  assert.ok(occMods.some(m => m.mod === -20 && m.talent === "Костяная Рунопись"));
  const tradeMods = wave5EliteTestMods(shaman, { skillKey: "trade", spec: "Scrimshawer" });
  assert.ok(tradeMods.some(m => m.mod === -20 && m.talent === "Костяная Рунопись"));
  assert.deepEqual(boneRuneCapacity(shaman), { maxRunes: 5, basePR: 6, khorneRadius: 15, khorneRounds: 5, tzeentchRange: 16 });
  assert.ok(wave5ChaosGapSummary(shaman, tl("Bone-Rune Etching / Костяная Рунопись")).includes("бPR 6"));
});

// ── 7. Интерактивные действия chaos-gaps.mjs (forge, oath, warpDash, cripple) ─
test("chaos-gaps.mjs gapActions handles Wave 5 Chaos keys (forge, oath, warpDash, cripple)", async () => {
  const a = makeActor({
    chars: { ag: { total: 50, bonus: 5 }, wp: { total: 50, bonus: 5 } },
    items: [
      { id: "forge", type: "talent", name: R.forge, system: {} },
      { id: "oath", type: "talent", name: R.oath, system: {} },
      { id: "warpDash", type: "trait", name: R.warpDash, system: {} },
      { id: "cripple", type: "talent", name: R.cripple, system: {} }
    ]
  });

  const priorFoundry = globalThis.foundry;
  try {
    globalThis.foundry = { applications: { api: { DialogV2: { prompt: async () => 15 } } } };

    // Stalkersmith hull progress
    assert.equal(await runChaosAction({ actor: a, isEditable: true }, a.items[0], "chaos:progress"), true);
    assert.equal(chaosTools(a, a.items[0], { edit: true }).summary[0].text.startsWith("15 / 50"), true);

    // Fealty True Name record
    assert.equal(await runChaosAction({ actor: a, isEditable: true }, a.items[1], "chaos:record"), true);
    assert.equal(chaosTools(a, a.items[1], { edit: true }).summary[0].text.startsWith("1 ·"), true);

    // Winged Terror first free Warp-Dash (15 m)
    assert.equal(await runChaosAction({ actor: a, isEditable: true }, a.items[2], "chaos:dash"), true);
    assert.ok(chaosTools(a, a.items[2], { edit: true }).summary[0].text.includes("использовано в сцене: 1"));

    // Terror Squad Maimer summary
    assert.ok(chaosTools(a, a.items[3], { edit: true }).summary[0].text.includes("+1 к Криту"));
  } finally {
    globalThis.foundry = priorFoundry;
  }

  // matchWave5Elites handles null safely
  assert.deepEqual(matchWave5Elites(null), []);
  assert.equal(resolveWave5EliteDerived(null).armourAll, 0);
});
