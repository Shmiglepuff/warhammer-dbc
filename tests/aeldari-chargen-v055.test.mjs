import test from "node:test";
import assert from "node:assert/strict";

import { AELDARI_WORLDS, AELDARI_CORSAIR_BANDS } from "../module/constants/aeldari-origins.mjs";
import { DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS } from "../module/constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES, HARLEQUIN_ROLE_MASKS } from "../module/constants/harlequin-masques.mjs";
import {
  AELDARI_BRANCHES, EXODITE_MAIDEN_WORLDS,
  isAeldariBranch, effectiveAeldariBranch, getAllowedAeldariPsyDisciplines,
  parseCharModifierSpec, computeAeldariOriginBundle, checkDrukhariOriginRestrictions
} from "../module/constants/aeldari-chargen.mjs";
import { RACES, SUBRACE_DATA } from "../module/constants/races.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { inheritedSubracesOf, archetypesFor } from "../module/apps/chargen/constants.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { GearGrantCreationMixin } from "../module/sheets/character/creation/gear-grant.mjs";
import { creationGearDocAllowed, creationGearRequest } from "../module/sheets/character/creation/gear-rules.mjs";

test("v0.5.5 Aeldari Catalog: все 219 каноничных происхождений синхронизированы и парсятся без ошибок", () => {
  assert.equal(AELDARI_BRANCHES.length, 5);
  assert.equal(AELDARI_WORLDS.length, 73);
  assert.equal(AELDARI_CORSAIR_BANDS.length, 25);
  assert.equal(DRUKHARI_DISTRICTS.length, 18);
  assert.equal(DRUKHARI_KABALS.length, 57);
  assert.equal(DRUKHARI_WYCH_CULTS.length, 21);
  assert.equal(DRUKHARI_COVENS.length, 14);
  assert.equal(HARLEQUIN_MASQUES.length, 11);
  assert.equal(HARLEQUIN_ROLE_MASKS.length, 3);
  assert.equal(EXODITE_MAIDEN_WORLDS.length, 4);

  // Каноничные исправления из свежих книг
  assert.equal(HARLEQUIN_MASQUES.find(m => m.id === "reaperMirth")?.chars, "+5 BS, –3 F");
  assert.equal(HARLEQUIN_MASQUES.find(m => m.id === "silentShroud")?.chars, "+5 A, +3 P, –5 F");
  assert.equal(HARLEQUIN_MASQUES.find(m => m.id === "frozenStars")?.chars, "+3 WS, +3 BS, –5 F");
  assert.equal(DRUKHARI_DISTRICTS.find(d => d.id === "dist_vysokiy_kommorag")?.truebornOnly, true);
  assert.equal(DRUKHARI_KABALS.find(k => k.id === "kab_chernogo_serdca")?.districtReq, "dist_vysokiy_kommorag");
  assert.ok(DRUKHARI_KABALS.some(k => k.id === "kab_slomannogo_pozvonochnika"));
  assert.ok(DRUKHARI_WYCH_CULTS.some(c => c.id === "wych_nasiliya"));
  assert.ok(DRUKHARI_COVENS.some(c => c.id === "cov_mrachnogo_duha"));
  assert.ok(DRUKHARI_COVENS.some(c => c.id === "cov_shkola_abstrucika"));

  // Парсинг всех 219 происхождений и всех 30 архетипов Аэльдари без единой ошибки
  const allOrigins = [
    ...AELDARI_WORLDS, ...AELDARI_CORSAIR_BANDS,
    ...DRUKHARI_DISTRICTS, ...DRUKHARI_KABALS, ...DRUKHARI_WYCH_CULTS, ...DRUKHARI_COVENS,
    ...HARLEQUIN_MASQUES
  ];
  for (const o of allOrigins) {
    const p = parseCharModifierSpec(o.chars || "", o.id);
    assert.ok(p && typeof p.fixed === "object" && Array.isArray(p.choices), `Ошибка парсинга ${o.id}`);
  }
  for (const [k, a] of Object.entries(ARCHETYPES)) {
    if (!AELDARI_BRANCHES.includes(a.race)) continue;
    if (a.charChoice) {
      const p = parseCharModifierSpec(a.charChoice, `arch_${k}`);
      assert.ok(p.choices.length > 0, `Архетип ${k} с charChoice="${a.charChoice}" обязан давать choices`);
    }
  }
});

test("v0.5.5 Aeldari Origin Bundle: все 5 ветвей (включая кросс-фракционные корсарские банды и ограничения Друкхари)", () => {
  // 1. Азуриане: Альтансар (+1 Судьба, +2d10 Cor, +5 WS или BS) + Братство Солнечной Вспышки
  const az = computeAeldariOriginBundle({
    raceKey: "azuriane",
    aelWorld: "altansar",
    aelBand: "solarFlare",
    solarFlareBrother: "faendris",
    aelOriginPicks: { world_c0: ["ws"] }
  });
  assert.equal(az.fateMod, 1);
  assert.ok(az.corExprs.includes("2d10"));
  assert.equal(az.resolvedMods.ws, 8); // +5 Altansar + 3 Faendris
  assert.equal(az.resolvedMods.s, 3);
  assert.equal(az.resolvedMods.ag, -3);

  // Компромисс ГМа: корсарская банда без модификаторов статов, только особенность
  const azNoBandStats = computeAeldariOriginBundle({
    raceKey: "azuriane",
    aelWorld: "ultwe",
    aelBand: "crowSpirits",
    aelBandNoStats: true
  });
  assert.equal(azNoBandStats.resolvedMods.wp, 10, "Ультве +10 W без +6 W от Враньих Духов");
  assert.equal(azNoBandStats.originTraits.length, 2, "Особенность банды сохраняется");

  // 2. Друкхари + Высокий Коммораг + Кабал Чёрного Сердца + Корсарская банда (кросс-ветвь!)
  const dr = computeAeldariOriginBundle({
    raceKey: "drukhari",
    drukhariDistrict: "dist_vysokiy_kommorag",
    drukhariFaction: "kab_chernogo_serdca",
    aelBand: "goldenSquadron",
    aelOriginPicks: { district_c0: ["ws", "bs", "ag"] }
  });
  assert.equal(dr.infBonus, 6);
  assert.equal(dr.resolvedMods.ws, 4); // +3 district + 1 kabal (актуальная книга Ответвлений)
  assert.equal(dr.resolvedMods.fel, 6); // +1 kabal + 5 goldenSquadron
  assert.ok(dr.bandObj, "Корсарская банда обязана работать и для Друкхари");

  const drWarns = checkDrukhariOriginRestrictions({
    districtId: "dist_nizhniy_kommorag",
    factionId: "kab_chernogo_serdca",
    subKey: "truebornDrukhari",
    archKey: "drKabalite"
  });
  assert.ok(drWarns.length >= 2, "Должны сработать предупреждения Нижнего Комморага и Кабала Чёрного Сердца");

  // 3. Арлекины: Маска + Роль в Труппе + Корсарская банда
  const hq = computeAeldariOriginBundle({
    raceKey: "harlequin",
    harlequinPast: "azuriane",
    harlequinMasque: "frozenStars",
    harlequinRoleMask: "light",
    aelBand: "crowSpirits"
  });
  assert.equal(hq.resolvedMods.ws, 3);
  assert.equal(hq.resolvedMods.fel, -5);
  assert.equal(hq.fateMod, -2);
  assert.ok(hq.roleMaskObj?.id === "light");
  assert.ok(hq.bandObj?.id === "crowSpirits");

  // 4. Экзодиты: Девичий Мир (Охотник +5 S, -5 T) + Корсарская банда (skyRaiders +3 S, -3 T → +8 S, -8 T)
  const ex = computeAeldariOriginBundle({
    raceKey: "exodite",
    exoditeWorld: "hunter",
    aelBand: "skyRaiders"
  });
  assert.equal(ex.resolvedMods.s, 8);
  assert.equal(ex.resolvedMods.t, -8);
  assert.ok(ex.bandObj?.id === "skyRaiders");

  // 5. Иннари наследуют ветвь происхождения из Прошлого
  assert.equal(effectiveAeldariBranch("ynnari", "drukhari"), "drukhari");
  const yn = computeAeldariOriginBundle({
    raceKey: "ynnari",
    ynnariPast: "drukhari",
    drukhariDistrict: "dist_pandaymon"
  });
  assert.equal(yn.gpBonus, 0);
  assert.equal(yn.scopedGpPools[0]?.gp, 3);
  assert.equal(yn.scopedGpPools[0]?.filter, "drukhariCombat");
  assert.equal(yn.resolvedMods.bs, 3);
});

test("v0.5.5 Races, Archetypes, Subraces & Psy Disciplines для всех 5 ветвей Аэльдари", () => {
  for (const k of ["aelRiossaibha", "aelEsdainn", "aelIdainn", "aelTainn", "aelVeavarath", "exWorldsinger"]) {
    assert.equal(ARCHETYPES[k].isPsyker, true, `Архетип ${k} обязан иметь isPsyker: true`);
  }
  assert.equal(ARCHETYPES.hqMime.wounds, "11+1d5");
  assert.equal(ARCHETYPES.hqMime.infRoll, "3d5+10");
  assert.equal(ARCHETYPES.hqMime.trait, null, "hqMime не должен дублировать Myriad Masks");
  assert.equal(ARCHETYPES.hqMime.gear.includes("Geirgilath"), false);
  assert.ok(ARCHETYPES.aelEsdainn.talents.includes("Secrets of the Seer"));
  assert.ok(ARCHETYPES.drAlchemist.talents.includes("Taster"));

  for (const k of ["exBeastmaster", "exArtisan", "exDragonWarrior", "exHunter", "exDragonPrince", "exWorldsinger", "exExile"]) {
    assert.ok(ARCHETYPES[k].infRoll && ARCHETYPES[k].infRoll.length > 0, `${k} обязан иметь infRoll`);
    assert.ok(ARCHETYPES[k].gear && ARCHETYPES[k].gear.length > 0, `${k} обязан иметь gear`);
  }

  // Наследуемые субрасы Прошлого и гейтинг drCourtier для Иннари
  assert.deepEqual(inheritedSubracesOf("ynnari", "drukhari", ""), ["truebornDrukhari", "mandrake", "wrack"]);
  assert.deepEqual(inheritedSubracesOf("harlequin", "", "azuriane"), ["eldanar"]);
  assert.equal(archetypesFor("ynnari", "").some(([k]) => k === "drCourtier"), false, "Обычный Иннари не может взять Придворного");
  assert.equal(archetypesFor("ynnari", "truebornDrukhari").some(([k]) => k === "drCourtier"), true, "Истиннорождённый Иннари может взять Придворного");
  assert.equal(SUBRACE_DATA.truebornDrukhari.bonusRollsAdd, 2);
  assert.equal(SUBRACE_DATA.eldanar.fateMod, 1);

  // Фильтрация эльдарских пси-дисциплин по ветвям
  const azDiscs = getAllowedAeldariPsyDisciplines("azuriane");
  assert.ok(azDiscs.includes("warlock") && !azDiscs.includes("revenant") && !azDiscs.includes("worldSinger"));
  const ynDrDiscs = getAllowedAeldariPsyDisciplines("ynnari", "drukhari");
  assert.deepEqual(ynDrDiscs, ["revenant"]);
  const ynAzDiscs = getAllowedAeldariPsyDisciplines("ynnari", "azuriane");
  assert.ok(ynAzDiscs.includes("revenant") && ynAzDiscs.includes("warlock"));
  assert.deepEqual(getAllowedAeldariPsyDisciplines("harlequin"), ["phantasmagoria"]);
  assert.equal(isAeldariBranch("azuriane"), true);
  assert.equal(isAeldariBranch("human"), false);
});

test("v0.5.5 Derived Fate / Pain Points / Dead Might и разблокировка арсенала Аэльдари", () => {
  const mkActor = (race, extraSys = {}, items = []) => ({
    type: "character",
    items,
    system: {
      race,
      alignment: "loyalist",
      subrace: "",
      archetype: "",
      world: "",
      band: "",
      ynnariPast: "",
      characteristics: {
        ws: { base: 30 }, bs: { base: 30 }, s: { base: 25 }, t: { base: 25 },
        ag: { base: 30 }, int: { base: 35 }, per: { base: 30 }, wp: { base: 40 },
        fel: { base: 30 }, inf: { base: 65 }
      },
      wounds: { value: 10, max: 10, critical: 0 },
      fate: { value: 0, max: 0, base: 0 },
      deadMight: { value: 0, max: 0 },
      corruption: { value: 50, threshold: 0 },
      insanity: { value: 0, threshold: 0 },
      skills: {},
      groupSkills: {},
      ...extraSys
    }
  });

  // Азурианин: база 1 Судьбы (НЕ зависит от Inf 65 и НЕ режется при Cor 50!) + Альтансар (+1) + Эльданар (+1) = 3
  const azA = mkActor("azuriane", { world: "altansar", subrace: "eldanar" });
  prepareCharacterData(azA);
  assert.equal(azA.system.fate.max, 3);

  // Экзодит с Inf = 0 всё равно имеет 1 Судьбы (а не 0!)
  const exA = mkActor("exodite", { characteristics: { ws: { base: 30 }, bs: { base: 30 }, s: { base: 25 }, t: { base: 30 }, ag: { base: 30 }, int: { base: 30 }, per: { base: 35 }, wp: { base: 30 }, fel: { base: 25 }, inf: { base: 0 } } });
  prepareCharacterData(exA);
  assert.equal(exA.system.fate.max, 1);

  // Друкхари: Очки Боли = W.b (4) + 2 за Touched by the Fate = 6
  const drA = mkActor("drukhari", {}, [{ type: "trait", name: "Touched by the Fate / Меченый Судьбой", system: { rating: 1, effects: {} } }]);
  prepareCharacterData(drA);
  assert.equal(drA.system.painActive, true);
  assert.equal(drA.system.fate.max, 6);

  // Иннари с прошлым Друкхари: Мёртвое Могущество = W.b * 3 (12) И Судьба = 1 (не Pain Points!)
  const ynA = mkActor("ynnari", { ynnariPast: "drukhari" });
  prepareCharacterData(ynA);
  assert.equal(ynA.system.painActive, false);
  assert.equal(ynA.system.deadMight.max, 12);
  assert.equal(ynA.system.fate.max, 1);

  // Разбор выбора «Spirit Stone или +1 элемент арсенала Аэльдари или Друкхари до R2 (Best.Q)»
  const gearHost = new GearGrantCreationMixin();
  gearHost._splitTopLevel = (str, sep = ";") => String(str || "").split(sep).map(s => s.trim()).filter(Boolean);
  const plan = gearHost._buildCreationGearPlan({
    race: { gear: "Spirit Stone или +1 элемент арсенала Аэльдари или Друкхари до R2 (Best.Q)" },
    arch: null, sub: null, past: null,
    picks: ["+1 элемент арсенала Аэльдари или Друкхари до R2 (Best.Q)"]
  });
  assert.equal(plan.choiceDefs.length, 1);
  assert.equal(plan.choiceDefs[0].length, 2, "«Аэльдари или Друкхари» не должно разрывать опцию на 3 обрывка");
  assert.equal(plan.requests[0].kind, "any");
  assert.equal(plan.requests[0].allowDrukhari, true);

  // Иннари с прошлым Друкхари имеет доступ и к оружию Аэльдари, и к оружию Друкхари
  const ynCtx = { raceKey: "ynnari", ynnariPast: "drukhari", arch: ARCHETYPES.drKabalite };
  assert.equal(creationGearDocAllowed(
    { type: "weapon", name: "Сюрикен Катапульта", system: { availability: 1, weaponType: "shuriken", weaponClass: "basic", book: "aeldari" } },
    { kind: "ranged", rarity: 2 }, ynCtx, ["Азуриане", "Стрелковое"]
  ), true);
  assert.equal(creationGearDocAllowed(
    { type: "weapon", name: "Осколочная Винтовка", system: { availability: 1, weaponType: "splinter", weaponClass: "basic", drukhari: true, book: "aeldari-branches" } },
    { kind: "ranged", rarity: 2 }, ynCtx, ["Друкхари", "Осколочное"]
  ), true);
});
