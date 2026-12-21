// tests/v0836-aeldari-books-sync.test.mjs
// Регрессионные тесты полной сверки системы с 3 официальными книгами Аэльдари
// («Книга Аэльдари», «Книга Аэльдари: Ответвления», «Книга Аэльдари: Техника») + правки сетки .stx-chars.

import test from "node:test";
import assert from "node:assert/strict";

import { PSYCHIC_POWERS_LIBRARY } from "../module/constants/psychic-powers-library.mjs";
import { PSY_DISCIPLINES } from "../module/constants/disciplines.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { getTraitRuMap } from "../module/constants/talent-trait-index.mjs";
import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { PATH_BOOK, WARRIOR_LOST_CHANCE, WARRIOR_REOPEN_LOST_CHANCE } from "../module/constants/aeldari-path-book.mjs";
import { PATH_SKILL_INDEX } from "../module/constants/aeldari-path-rules-lite.mjs";
import { lostChanceThreshold, pathRequirementIssue } from "../module/constants/aeldari-path-engine.mjs";
import { RACES } from "../module/constants/races.mjs";
import { computeAeldariOriginBundle } from "../module/constants/aeldari-chargen.mjs";
import { WRACK_TRAIT_UPGRADES } from "../module/apps/chargen/constants.mjs";
import { applyRacialAffinity } from "../module/constants/advancement.mjs";
import { GROUP_SKILL_CATALOG } from "../module/constants/skills.mjs";
import { ELDAR_SHIELDS } from "../module/constants/shields.mjs";
import { AELDARI_ARMOR } from "../module/constants/aeldari-armor.mjs";
import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { WEAPON_MODS_LIBRARY } from "../module/constants/weapon-mods-library.mjs";
import { ARMOR_MODS_LIBRARY } from "../module/constants/armor-mods-library.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { summonWraithbone, CRAFT_MATERIALS } from "../module/constants/craft.mjs";
import { resolveImplantEffects } from "../module/constants/implant-mechanics.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { failQuality, vatPlan } from "../module/constants/bio-lab.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { eliteRaceMatch, countEscalatingElites, calcEliteXpCost, hasAllWychBaseTalents } from "../module/helpers/elites.mjs";
import { parseGearLayoutFromSources, resolveGearEntriesWithSources, extractGearRequests } from "../module/sheets/character/creation/gear-grant/plan.mjs";
import { eliteTalents, indexEliteTalents } from "../module/sheets/character/elite-view.mjs";
import { BESTIARY_LIBRARY } from "../module/constants/bestiary-library.mjs";
import { bestiaryArtKey } from "../module/constants/bestiary-portraits.mjs";

test("v0.8.36 Псайкана, таланты и 27 расовых трейтов Аэльдари синхронизированы с книгами", () => {
  // Реворк дисциплины Провидца (36 сил, новые ветки Мастерство Боя и Рок Битвы)
  assert.deepEqual(PSY_DISCIPLINES.farseer.subtypes, [
    "Провидение", "Сверхъестественная Сила", "Власть Над Временем", "Сила Азуриана", "Мастерство Боя", "Рок Битвы"
  ]);
  const farseerPowers = PSYCHIC_POWERS_LIBRARY.filter(p => p.system?.discipline === "farseer");
  assert.equal(farseerPowers.length, 36);
  assert.ok(farseerPowers.some(p => /Mercy of Asuryan/i.test(p.name)));
  assert.ok(farseerPowers.some(p => /Eternal Doom/i.test(p.name)));

  // 27 расовых трейтов Аэльдари и ветвей в TRAIT_LIBRARY и индексе
  const traitRu = getTraitRuMap();
  for (const en of ["eldarten", "druchiiten", "sslyth physiology", "the reborn", "acrobatic mastery", "exodite", "oteshii"]) {
    assert.ok(traitRu.has(en), `Missing racial trait in index: ${en}`);
    assert.ok(TRAIT_LIBRARY.some(t => t.name.toLowerCase().startsWith(`${en} /`)), `Missing in TRAIT_LIBRARY: ${en}`);
  }

  // Поправленные таланты
  const sorrowing = TALENT_LIBRARY.find(t => /The Mind and Soul of the Sorrowing/i.test(t.name));
  assert.equal(sorrowing?.system?.requirement, "Not Today");
  const oath = TALENT_LIBRARY.find(t => /The Fateful Oath/i.test(t.name));
  assert.ok(oath && !/не удвоить/i.test(oath.system.benefit));
});

test("v0.8.36 Пути Азуриана: запретные навыки Воина, шансы потери, татуировки и пререквизит Слёз", () => {
  assert.ok(PATH_SKILL_INDEX.banshee.forbidden.some(f => f.group === "operate"));
  assert.ok(PATH_SKILL_INDEX.banshee.forbidden.some(f => f.skill === "psyniscience"));
  assert.ok(PATH_SKILL_INDEX.eagle.forbidden.some(f => f.skill === "athletics"));
  assert.equal(WARRIOR_LOST_CHANCE.novice, 99);
  assert.equal(WARRIOR_REOPEN_LOST_CHANCE.master, 81);
  assert.equal(lostChanceThreshold("next", { key: "banshee", grade: "next", reopened: false }), 96);
  assert.equal(lostChanceThreshold("next", { key: "banshee", grade: "next", reopened: true }), 91);
  assert.ok(pathRequirementIssue({ paths: [] }, "tears"), "Путь Слёз требует завершённого пути Видящего");
  assert.equal(pathRequirementIssue({ paths: [{ key: "warlock", grade: "next", active: false }] }, "tears"), "");
  assert.match(PATH_BOOK.farseer.extra, /\+3 бPR/);
});

test("v0.8.36 Чарген, Сслиты, Кабалы, Истиннорождённый и 7-е улучшение Развалины", () => {
  assert.equal(RACES.sslyth.woundsMod, 10);
  assert.equal(RACES.sslyth.bonusPoints, 7);
  assert.match(String(RACES.sslyth.skills || ""), /Sslyth Language/i);
  assert.ok(GROUP_SKILL_CATALOG.linguistics.some(sec => sec.items.some(i => i.en === "Sslyth Language")));
  assert.equal(WRACK_TRAIT_UPGRADES.length, 7);
  assert.ok(WRACK_TRAIT_UPGRADES.some(u => u.id === "size1" && u.woundsBonus === 7));

  // Истиннорождённый Друкхари: Смелость больше не сдвигается вниз (сохраняет базовую дружественность "ally" Аэльдари/Друкхари)
  const trueborn = { system: { race: "drukhari", subrace: "truebornDrukhari" }, items: [] };
  assert.equal(applyRacialAffinity("neutral", trueborn, "talent", ["Смелость"]), "ally");
  assert.equal(applyRacialAffinity("neutral", trueborn, "talent", ["Пилот"]), "enemy");

  // Кабал Последней Ненависти: -3 ко всем, -2 к Ранам
  const lastHatred = computeAeldariOriginBundle({ raceKey: "drukhari", drukhariFaction: "kab_posledney_nenavisti" });
  assert.equal(lastHatred.woundsMod, -2);
  assert.equal(lastHatred.resolvedMods.ws, -3);

  // Обновлённые Культы Ведьм («Книга Аэльдари: Ответвления»)
  const nasil = computeAeldariOriginBundle({ raceKey: "drukhari", drukhariFaction: "wych_nasiliya" });
  assert.equal(nasil.resolvedMods.ws, 1);
  assert.equal(nasil.resolvedMods.ag, 1);
  const otv = computeAeldariOriginBundle({ raceKey: "drukhari", drukhariFaction: "wych_otvergnutogo_klinka" });
  assert.equal(otv.resolvedMods.ag, 3);
  const zao = computeAeldariOriginBundle({ raceKey: "drukhari", drukhariFaction: "wych_zaostrennogo_oka" });
  assert.ok(zao.grantTalents.includes("Enemy (Адептус Механикус)"));

  // Обновлённые Ковены Гемункулов («Книга Аэльдари: Ответвления»)
  const zkr = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "wrack", drukhariFaction: "cov_zakruchennoy_spirali" });
  assert.equal(zkr.resolvedMods.ag, -5);
  assert.equal(zkr.resolvedMods.per, -5);
  assert.equal(zkr.resolvedMods.int || 0, 0);
  const sgl = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "wrack", drukhariFaction: "cov_sglaz" });
  assert.equal(sgl.factionObj.label, "Ковен Сглаза");
  assert.equal(sgl.resolvedMods.int, 6);
  assert.equal(sgl.resolvedMods.ws, -5);
  assert.equal(sgl.resolvedMods.t || 0, 0);
  const prp = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "wrack", drukhariFaction: "cov_prorokov_ploti" });
  assert.equal(prp.resolvedMods.int, 3);
  assert.equal(prp.resolvedMods.fel, 3);
  assert.doesNotMatch(prp.factionObj.special, /утраивает свой лимит миньонов/i);
  const izm = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "wrack", drukhariFaction: "cov_izmenennyh" });
  assert.equal(izm.resolvedMods.int, 5);
  assert.equal(izm.resolvedMods.fel, -6);
  assert.equal(izm.choiceSpecs[0]?.delta, 3);
  assert.doesNotMatch(izm.factionObj.special, /свойством Toxic/i);
  const dvn = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "wrack", drukhariFaction: "cov_dvenadcati" });
  assert.match(dvn.factionObj.special, /повышает свое качество на \+1, но не выше Best\.Q/);
  assert.match(dvn.factionObj.special, /Используя Arts\.Q оружие/);
  const det = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "wrack", drukhariFaction: "cov_detey_kosti" });
  assert.match(det.factionObj.special, /Преимущество на все тесты создания Гротесков и бонус \+30/);
  const tel = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "wrack", drukhariFaction: "cov_telesnogo_nozha" });
  assert.ok(tel.grantSkills.includes("Forbidden Lore (Psykers)+20"));
  assert.ok(tel.grantSkills.includes("Forbidden Lore (Daemons)+20"));
  assert.match(tel.factionObj.special, /ранга Герольд, пока его Inf ниже 75/);
  const tkr = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "wrack", drukhariFaction: "cov_temnogo_kredo" });
  assert.match(tkr.factionObj.special, /потратить 5 Очков Боли/);
  assert.match(tkr.factionObj.special, /X Dmg в Голову/);
  assert.match(tkr.factionObj.special, /дает 6 Очков Боли/);
});

test("v0.8.36 Арсенал, щиты, крафт, биолаборатория, импланты, элитки и бестиарий", () => {
  // Щиты и броня
  assert.ok(ELDAR_SHIELDS.some(s => s.key === "blinding_shield" && s.ratingMax === 50 && s.apBonus === 5));
  assert.match(ELDAR_SHIELDS.find(s => s.key === "serpent_shield").description, /10 м/);
  assert.equal(AELDARI_ARMOR.find(a => a.name === "Броня Огненного Дракона").system.maxAgility, 70);
  assert.ok(AELDARI_WEAPONS.some(w => /Варп Копьё/i.test(w.name)));
  assert.ok(WEAPON_MODS_LIBRARY.some(m => m.name === "Поцелуй Мимика"));
  assert.ok(ARMOR_MODS_LIBRARY.some(m => /Встроенный Камень Душ Иннари/i.test(m.name)));
  assert.ok(GEAR_LIBRARY.some(g => /Haemonculus Laboratory/i.test(g.name)));

  // Крафт психокости без множителя (1+basePR)
  assert.equal(summonWraithbone({ deg: 4, basePR: 6, hours: 4 }).grams, 400);
  assert.equal(summonWraithbone({ deg: 4, hours: 4, material: "psychoplastic" }).grams, 1200);
  assert.ok(CRAFT_MATERIALS.some(m => m.name === "Кристалл Анафемы"));

  // Импланты и Биолаборатория
  const aur = IMPLANT_LIBRARY.find(i => /Auramite Enhancement/i.test(i.name));
  assert.equal(resolveImplantEffects(aur).woundsBonus, 10);
  const spdM = IMPLANT_LIBRARY.find(i => /Speeding Muscles/i.test(i.name));
  assert.equal(resolveImplantEffects({ ...spdM, system: { ...spdM.system, quality: "poor" } }).initMod, 4);
  assert.equal(failQuality("best"), "good");
  assert.equal(failQuality("best", { haemonculi: true }), "common");
  assert.equal(vatPlan({ vatKey: "common", target: "common", rarity: 1, advanced: true, large: false }).needTemplate, true);

  // Элитные архетипы
  const bladeHost = ELITE_ARCHETYPES.find(e => e.name === "Клинковое Воинство");
  const idx = indexEliteTalents(TALENT_LIBRARY.map(t => ({ ...t, folder: { name: t.folder || "" } })));
  assert.equal(eliteTalents(bladeHost, idx).length, 5);
  const mandrake = { system: { race: "drukhari", subrace: "mandrake", drukhariDistrict: "dist_elindrah" } };
  assert.equal(eliteRaceMatch(ELITE_ARCHETYPES.find(e => e.name === "Архонт"), mandrake), false);
  assert.equal(eliteRaceMatch(ELITE_ARCHETYPES.find(e => e.name === "Сибарит"), mandrake), true);
  assert.equal(eliteRaceMatch(ELITE_ARCHETYPES.find(e => e.name === "Ночной Демон"), mandrake), true);
  assert.equal(countEscalatingElites({ system: { eliteArchetypes: [{ name: "Феларх" }] } }), 0);
  assert.equal(calcEliteXpCost(ELITE_ARCHETYPES.find(e => e.name === "Бичеватель"), { system: { race: "drukhari", drukhariFaction: "kab_krovavogo_krika" } }), 1000);

  // Бестиарий и призванные духи
  const eph = BESTIARY_LIBRARY.find(b => b.name === "Эфемерный Дух");
  assert.ok(eph && eph.system.size === -2);
  assert.equal(bestiaryArtKey({ faction: "Друкхари", name: "Эфемерный Дух" }), "beast_drukhari");
  const treeman = BESTIARY_LIBRARY.find(b => /Древолюд/i.test(b.name));
  assert.equal(treeman.system.isPsyker, true);
  assert.equal(treeman.system.psyker.rating, 7);
  assert.equal(treeman.system.wounds.max, 60);
});

test("Обновлённые архетипы Друкхари (Вольный Стрелок, Убийца, Придворный, Кабалит + Ведьма/Гемункул/Бичеватель)", () => {
  // 1. Вольный Стрелок: 6 модификаций для оружия (до R2) вместо 2 Hekatrii Blade + парсинг плана снаряжения
  assert.match(ARCHETYPES.drFreebooter.gear, /6 модификаций для оружия \(до R2\)/i);
  assert.doesNotMatch(ARCHETYPES.drFreebooter.gear, /Hekatrii Blade/i);
  const splitTop = (s) => {
    const out = []; let d = 0, cur = "";
    for (const ch of String(s || "")) {
      if (ch === "(") d++; else if (ch === ")") d = Math.max(0, d - 1);
      if (d === 0 && ch === ",") { if (cur.trim()) out.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  const { layout, choiceDefs } = parseGearLayoutFromSources([{ src: "arch", text: ARCHETYPES.drFreebooter.gear }], splitTop);
  const { resolved } = resolveGearEntriesWithSources(layout, choiceDefs, [], true);
  const reqs = extractGearRequests(resolved);
  assert.ok(reqs.some(r => r.kind === "weaponMod" && r.qty === 6 && r.rarity === 2), "drFreebooter 6 weapon mods ≤ R2 should parse as weaponMod request");

  // 2. Убийца: +1d10 Dmg врасплох + Tearing при попадании в Шею или Глаза
  assert.match(ARCHETYPES.drAssassin.trait.benefit, /\+1d10 Dmg/);
  assert.match(ARCHETYPES.drAssassin.trait.benefit, /Шею или Глаза.*Tearing/i);

  // 3. Придворный: не более 1 раза за сессию против одной цели, 6 Очков Боли против Архонтов/Суккубов
  assert.match(ARCHETYPES.drCourtier.trait.benefit, /не более 1 раза за сессию/i);
  assert.match(ARCHETYPES.drCourtier.trait.benefit, /6 Очков Боли/i);
  assert.doesNotMatch(ARCHETYPES.drCourtier.trait.benefit, /×2 против Архонта/i);

  // 4. Кабалит: смена типа оружия в конце каждой сессии
  assert.match(ARCHETYPES.drKabalite.trait.benefit, /В конце каждой сессии.*выбрать другой тип оружия/i);

  // 5. Элитки: Гемункул и Бичеватель — race "Друкхари" (покрывает Развалину, исключает Мандрагору)
  const haem = ELITE_ARCHETYPES.find(e => e.name === "Гемункул");
  const scourge = ELITE_ARCHETYPES.find(e => e.name === "Бичеватель");
  assert.equal(haem.race, "Друкхари");
  assert.equal(scourge.race, "Друкхари");
  const wrack = { system: { race: "drukhari", subrace: "wrack" } };
  const mandrake = { system: { race: "drukhari", subrace: "mandrake" } };
  assert.equal(eliteRaceMatch(haem, wrack), true);
  assert.equal(eliteRaceMatch(scourge, wrack), true);
  assert.equal(eliteRaceMatch(haem, mandrake), false);
  assert.equal(eliteRaceMatch(scourge, mandrake), false);

  // 6. Ведьма: Гладиатор стоит 500 XP и не удваивает цену других элиток; все 5 базовых талантов Ведьмы снимают удвоение
  const gladEntry = { name: "Гладиатор", req: "2000 xp" };
  const succEntry = ELITE_ARCHETYPES.find(e => e.name === "Суккуб");
  const wychBasic = { system: { race: "drukhari", eliteArchetypes: [{ name: "Ведьма", xp: 2000 }] }, items: [] };
  assert.equal(calcEliteXpCost(gladEntry, wychBasic), 500);
  assert.equal(countEscalatingElites({ system: { race: "drukhari", eliteArchetypes: [{ name: "Ведьма" }, { name: "Гладиатор" }] }, items: [] }), 1);
  assert.equal(calcEliteXpCost(succEntry, wychBasic), 6000);

  const wychFull = {
    system: { race: "drukhari", eliteArchetypes: [{ name: "Ведьма", xp: 2000 }] },
    items: [
      { type: "talent", name: "Shaving Dance / Бритвенный Танец" },
      { type: "talent", name: "Agonizing Dance / Агонизирующий Танец" },
      { type: "talent", name: "Power Dance / Силовой Танец" },
      { type: "talent", name: "Yraqnae / Иракнае" },
      { type: "talent", name: "Hydrae / Гидрае" }
    ]
  };
  assert.equal(hasAllWychBaseTalents(wychFull), true);
  assert.equal(countEscalatingElites(wychFull), 0);
  assert.equal(calcEliteXpCost(succEntry, wychFull), 3000);
});
