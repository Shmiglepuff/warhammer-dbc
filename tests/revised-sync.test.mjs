// tests/revised-sync.test.mjs
// Регрессионные тесты синхронизации v0.2.0:
// • Загонщик (PDF) и проверка требований покупаемых талантов (talentReqRows)
// • Книга Трона Revised (гл. I–VIII): таланты, формулы, гл. V Псикана, Сигиллиты,
//   Дредрыцарь Немезида, Анти-варп арсенал и Серые Рыцари.

import test from "node:test";
import assert from "node:assert/strict";

import { talentReqRows } from "../module/sheets/character/elite-become.mjs";
import { talentPsyFx, ownedTalents, TALENT_MECH } from "../module/constants/talent-mechanics.mjs";
import { engineOf, engineMax, sigilliteStartRunes, sigilliteTurnGain } from "../module/loyalists/engine.mjs";
import { PSY_PATHS, ASTRO_DISTANCES, ASTRO_INTERFERENCE } from "../module/constants/psyker.mjs";
import { TOAD_PSY_RAW } from "../module/constants/toad-psy-library.mjs";
import { TOAD_ELITES, TOAD_TRUE_FAITH } from "../module/constants/toad-extra.mjs";
import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { AELDARI_ARMOR } from "../module/constants/aeldari-armor.mjs";
import { AMMO_LIBRARY } from "../module/constants/ammo-library.mjs";
import { SHIELD_COMPENDIUM } from "../module/constants/shields.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { VEHICLE_EQUIPMENT } from "../module/constants/vehicle-equipment.mjs";
import { VEHICLE_WEAPONS } from "../module/constants/vehicle-weapons-library.mjs";
import { VEHICLE_TRAITS } from "../module/constants/vehicle-traits.mjs";
import { ZAGONSHCHIK_ELITE } from "../module/automation/rules/elite-gear.mjs";

function mockActor({
  per = 45,
  intVal = 40,
  wp = 40,
  cor = 0,
  pr = 3,
  isPsyker = true,
  virtue = "valour",
  eliteArchetype = "",
  groupSkills = {},
  items = []
} = {}) {
  return {
    items,
    system: {
      eliteArchetype,
      virtue,
      isPsyker,
      psyker: { rating: pr, currentRating: pr },
      corruption: { value: cor },
      characteristics: {
        ws: { total: 40, bonus: 4 },
        bs: { total: 40, bonus: 4 },
        s:  { total: 40, bonus: 4 },
        t:  { total: 40, bonus: 4 },
        ag: { total: 40, bonus: 4 },
        int: { total: intVal, bonus: Math.floor(intVal / 10) },
        per: { total: per, bonus: Math.floor(per / 10) },
        wp:  { total: wp, bonus: Math.floor(wp / 10) },
        fel: { total: 35, bonus: 3 },
        inf: { total: 35, bonus: 3 }
      },
      skills: {},
      groupSkills
    }
  };
}

test("1. talentReqRows: проверка характеристик, Cor ≤ N, бPR, групповых навыков и элитки", () => {
  const actorOk = mockActor({
    per: 50,
    cor: 8,
    pr: 4,
    eliteArchetype: "Загонщик",
    groupSkills: { trade: [{ specialty: "Техномат", rank: "knows" }] }
  });
  const doc = {
    system: {
      specialization: "Элитный архетип: Загонщик",
      requirement: "P 45, Trade (Armourer или Technomat)+0, Cor ≤ 10, бPR 3"
    }
  };
  const rowsOk = talentReqRows(doc, actorOk);
  assert.equal(rowsOk.length, 5);
  assert.equal(rowsOk[0].isElite, true);
  assert.equal(rowsOk[0].ok, true);
  assert.ok(rowsOk.every(r => r.ok === true), `Expected all reqs satisfied: ${JSON.stringify(rowsOk)}`);

  const actorFail = mockActor({
    per: 35,
    cor: 25,
    pr: 1,
    eliteArchetype: "Рейнджер",
    groupSkills: { trade: [] }
  });
  const rowsFail = talentReqRows(doc, actorFail);
  assert.ok(rowsFail.every(r => r.ok === false), `Expected all reqs failed: ${JSON.stringify(rowsFail)}`);
});

test("2. Загонщик (PDF): обновлённые трейты, таланты, требования и снаряжение", () => {
  assert.equal(ZAGONSHCHIK_ELITE.name, "Загонщик");
  assert.ok(ZAGONSHCHIK_ELITE.traits.length >= 3, "Загонщик должен иметь >= 3 трейтов из PDF");
  assert.ok(ZAGONSHCHIK_ELITE.talents.length >= 4, "Загонщик должен иметь >= 4 талантов из PDF");
  assert.ok(ZAGONSHCHIK_ELITE.gear.length >= 2, "Загонщик должен иметь стартовое снаряжение из PDF");
});

test("3. talentPsyFx и ownedTalents: нормализация типографского апострофа и Sanctioned Discipline", () => {
  const actor = mockActor({
    items: [
      { type: "talent", name: "Sanctioned Discipline / Санкционированная Дисциплина" },
      { type: "talent", name: "Emperor’s Radiance / Сияние Императора" },
      { type: "talent", name: "Omnissiah’s Vengeance / Месть Омниссии" }
    ]
  });
  const owned = ownedTalents(actor);
  assert.ok(owned.has("Emperor's Radiance") && owned.get("Emperor's Radiance").mech, "Curly apostrophe should normalize and match TALENT_MECH");
  assert.ok(owned.has("Omnissiah's Vengeance") && owned.get("Omnissiah's Vengeance").mech, "Curly apostrophe should normalize and match TALENT_MECH");

  const normalFx = talentPsyFx(actor, { system: {} }, { mode: "normal" });
  const pushFx = talentPsyFx(actor, { system: {} }, { mode: "push" });
  assert.equal(normalFx.phenMod, -10, "Sanctioned Discipline gives -10 Phenomena in Normal mode");
  assert.equal(pushFx.phenMod, 0, "Sanctioned Discipline must NOT apply in Push mode");
  assert.ok(TALENT_MECH["Veteran of Two Eras"], "Ch. IV talent Veteran of Two Eras present");
  assert.ok(TALENT_MECH["Angels of Death"], "Ch. IV talent Angels of Death present");
  assert.ok(TALENT_MECH["Rite of Calibration"], "Ch. IV talent Rite of Calibration present");
});

test("4. Сигиллит (гл. V): TOAD_ELITES, двигатель, лимит с Rune Library (кап 25), старт и прирост за ход", () => {
  const sig = TOAD_ELITES.find(e => e.name === "Сигиллит");
  assert.ok(sig, "TOAD_ELITES must include Сигиллит");
  assert.equal(sig.traits.length, 3);
  assert.equal(sig.talents.length, 6);
  assert.ok(TOAD_TRUE_FAITH?.name && TOAD_TRUE_FAITH?.desc, "TOAD_TRUE_FAITH export preserved");

  const baseActor = mockActor({ intVal: 50, pr: 5, eliteArchetype: "Сигиллит" });
  const eng = engineOf(baseActor);
  assert.ok(eng, "engineOf recognizes Сигиллит");
  assert.equal(engineMax(baseActor, eng), 15, "10 + I.b(5) = 15");
  assert.equal(sigilliteStartRunes(baseActor), 5, "Start runes without Rune Calculator = I.b(5)");
  assert.equal(sigilliteTurnGain(baseActor), 3, "ceil(5/2) = 3");

  const boostedActor = mockActor({
    intVal: 90,
    pr: 5,
    eliteArchetype: "Сигиллит",
    groupSkills: { forbiddenLore: [{ specialty: "Археотех", rank: "veteran" }] },
    items: [
      { type: "talent", name: "Rune Library / Библиотека Рун" },
      { type: "talent", name: "Rune Library / Библиотека Рун" },
      { type: "talent", name: "Rune Calculator / Вычислитель Рун" }
    ]
  });
  assert.equal(engineMax(boostedActor, eng), 25, "10 + 9 + 8 capped at 25");
  assert.equal(sigilliteStartRunes(boostedActor), 14, "9 + ceil(9/2) = 14");
  assert.equal(sigilliteTurnGain(boostedActor), 5, "ceil(5/2)=3 + FL(Archeotech)+30 (+2) = 5");

  const expertActor = mockActor({
    intVal: 40,
    pr: 4,
    eliteArchetype: "Сигиллит",
    groupSkills: { forbiddenLore: [{ specialty: "Archeotech", rank: "expert" }] }
  });
  assert.equal(sigilliteTurnGain(expertActor), 3, "ceil(4/2)=2 + FL(Archeotech)+20 (+1) = 3");
});

test("5. Книга Трона Revised гл. V: Пути Псиканы, Астропатия и ключевые психосилы", () => {
  assert.equal(PSY_PATHS.litany.phenMod, 10);
  assert.equal(PSY_PATHS.litany.litanyLimit, true);
  assert.equal(PSY_PATHS.escalation.phenMod, 15);
  assert.equal(PSY_PATHS.escalation.perilsMod, 0);
  assert.equal(PSY_PATHS.nativeSoil.phenOnly66_99, true);
  assert.equal(PSY_PATHS.sigilliteRunes.phenOnly88_99, true);
  assert.equal(PSY_PATHS.sigilliteRunes.perilsMod, -15);
  assert.equal(ASTRO_DISTANCES.length, 5);
  assert.equal(ASTRO_INTERFERENCE.length, 3);

  const byName = (re) => TOAD_PSY_RAW.find(p => re.test(p[0]));
  const storm = byName(/Storm of the Emperor/i);
  assert.ok(storm, "Storm of the Emperor's Wrath found");
  assert.equal(storm[4].st, "storm");
  assert.equal(storm[4].dmg, "2d10+2×PR");
  assert.match(storm[4].props || "", /Extreme \(9\)/i);

  const holo = byName(/Paladin Holocaust/i);
  assert.ok(holo, "Paladin Holocaust found");
  assert.equal(holo[4].dmgT, "energy");
  assert.match(holo[4].props || "", /Sanctified/i);

  const rift = byName(/Warp Rift/i);
  assert.ok(rift, "Warp Rift found");
  assert.equal(rift[4].pr, 7);
  assert.equal(rift[4].dmg, "3d10+PR");

  const psysteel = byName(/Psysteel Armour/i);
  assert.ok(psysteel, "Psysteel Armour found");
  assert.equal(psysteel[4].tc, "logic");
});

test("6. Книга Трона Revised гл. V: Дредрыцарь Немезида, оружие, профильные библиотеки и Warded", () => {
  const dk = AELDARI_ARMOR.find(a => /Nemesis Dreadknight/i.test(a.name));
  assert.ok(dk, "Nemesis Dreadknight found in AELDARI_ARMOR");
  assert.equal(dk.system.book, "throne");
  assert.deepEqual([dk.system.head, dk.system.body, dk.system.leftArm, dk.system.leftLeg], [0, 24, 22, 22]);
  assert.equal(dk.system.ablative.max, 50);
  assert.equal(dk.system.strengthBonus, 40);
  assert.equal(dk.system.unS, 8);
  assert.equal(dk.system.sizeMin, 3);
  assert.equal(dk.system.maxAgility, 40);
  assert.equal(dk.system.weight, 12000);

  const findW = (re) => AELDARI_WEAPONS.find(w => re.test(w.name));
  const hPsy = findW(/Heavy Psycannon/i);
  assert.ok(hPsy && hPsy.system.range === 120 && hPsy.system.magazineMax === 120 && hPsy.system.description.length > 20);
  const gPsyl = findW(/Gatling Psylencer/i);
  assert.ok(gPsyl && gPsyl.system.range === 75 && gPsyl.system.magazineMax === 240 && gPsyl.system.description.length > 20);
  const subl = findW(/Sublimator/i);
  assert.ok(subl && subl.system.book === "throne" && subl.system.weaponType === "melta" && subl.system.range === 30 && subl.system.magazineMax === 6);
  const hInc = findW(/Heavy Incinerator/i);
  assert.ok(hInc && hInc.system.weaponType === "flame" && hInc.system.range === 40 && hInc.system.magazineMax === 20);
  assert.ok(findW(/Empyreal Lance/i), "Empyreal Lance weapon profile present");
  assert.ok(findW(/Psi-Tracker/i), "Psi-Tracker weapon profile present");

  assert.ok(AMMO_LIBRARY.some(x => /Purgatus/i.test(x.name)), "Purgatus in AMMO_LIBRARY");
  assert.ok(AMMO_LIBRARY.some(x => /Nullbolt/i.test(x.name)), "Nullbolt in AMMO_LIBRARY");
  assert.ok(SHIELD_COMPENDIUM.some(x => /Icon of the Just/i.test(x.name)), "Icon of the Just in SHIELD_COMPENDIUM");
  assert.ok(IMPLANT_LIBRARY.some(x => /Psi-Booster/i.test(x.name)), "Psi-Booster in IMPLANT_LIBRARY");
  assert.ok(VEHICLE_EQUIPMENT.some(x => /Aegis Pattern/i.test(x.name)), "Aegis Pattern in VEHICLE_EQUIPMENT");
  assert.ok(VEHICLE_WEAPONS.some(x => /Mindstrike Missiles/i.test(x.name)), "Mindstrike Missiles in VEHICLE_WEAPONS");
  const warded = VEHICLE_TRAITS.find(t => /Warded/i.test(t.name));
  assert.ok(warded, "Warded vehicle trait found");
  assert.match(warded.system.description, /20.*20/s, "Warded vehicle trait updated to Revised (-20/+20)");
});
