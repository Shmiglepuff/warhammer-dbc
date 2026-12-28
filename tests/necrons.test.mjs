// tests/necrons.test.mjs
// Полный пакет unit-тестов порта «Liber Aeternum» + авто-миграции Некрокузнеца Драйзена.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { BOOKS } from "../module/constants/books.mjs";
import { RACES, NON_IMPERIAL_RACES } from "../module/constants/races.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { NECRO_IMPLANTS } from "../module/constants/necro-implants.mjs";
import { SHIELD_COMPENDIUM } from "../module/constants/shields.mjs";
import { VEHICLE_LIBRARY } from "../module/constants/vehicle-library.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import { aggregateAuto } from "../module/combat/weapon-properties.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { applyDamageToVehicle } from "../module/combat/vehicle/damage.mjs";
import { resolveRegenerationTick, resolveVehicleNecrodermisTick } from "../module/automation/combat/turn/regeneration.mjs";
import { prepareResources } from "../module/data/derived/character/resources.mjs";
import { forgeCatalog } from "../module/constants/bestiary-forge.mjs";

import {
  NECRON_BOOK, NECRON_SRC, NECRON_DYNASTIES, NECRON_COMMAND_PROTOCOLS,
  NECRON_ETERNITY_ACTIONS, NECRON_SHELL_GRADES, NECRON_DEGRADATION_QUIRKS,
  NECRON_FLOWING_MODES, isNecronActor, isNecrosmith, isNecronCryptek,
  necronTabMeta, computeCryptekCR, computeMaxNodalCharges, computeMaxProcesses,
  computeMaxCalculationPulses, actorSuperArmour, computeMaxEternityPoints
} from "../module/constants/necrons/core.mjs";
import {
  ALL_CRYPTEK_POWERS, CRYPTEK_ANTITHETICS, NECROSMITH_RITES,
  CRYPTEK_DISCIPLINES, CRYPTEK_CHAIRS, WAR_OF_CODES_ACTIONS,
  CRYPTEK_WORKSHOP_RANKS, SZERAS_COUNTERMEASURES,
  isMatrixOverloadRoll, lookupMatrixOverload
} from "../module/constants/necrons/arcana.mjs";
import { NECRON_WEAPONS, NECRON_GRENADES, NECRON_SHIELDS, NECRON_ARTIFACTS } from "../module/constants/necrons/arsenal.mjs";
import { NECRON_ELITES, NECRO_STAGES } from "../module/constants/necrons/elites.mjs";
import { NECRON_VOIDSHIPS } from "../module/constants/necrons/ships.mjs";
import { computeNecronOriginBundle, NECRON_BENIGN_QUIRKS, NECRON_ECHOES_OF_FLESH } from "../module/constants/necrons/chargen.mjs";
import { buildCryptekTabContext } from "../module/necrons/cryptek-tab.mjs";
import { renderNecronTabHTML } from "../module/necrons/tab-render.mjs";
import {
  migrateDraizenActor, isEligibleForDraizenMigration,
  DRAIZEN_CANONICAL_ID, DRAIZEN_SKIP_ID, DRAIZEN_MIGRATION_FLAG
} from "../module/necrons/draizen-migration.mjs";

function makeMockActor(init = {}) {
  let idSeq = 1;
  const items = (init.items || []).map(it => ({ ...it, id: it.id || `it_${idSeq++}`, flags: it.flags || {}, system: it.system || {} }));
  const flags = structuredClone(init.flags || {});
  const system = structuredClone(init.system || {});
  const actor = {
    id: init.id || "mock_actor",
    name: init.name || "Mock",
    type: init.type || "character",
    system,
    flags,
    items,
    getFlag(ns, key) {
      return flags?.[ns]?.[key];
    },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
      return actor;
    },
    async createEmbeddedDocuments(_type, docs) {
      const created = [];
      for (const d of docs) {
        const doc = { ...structuredClone(d), id: `it_${idSeq++}` };
        items.push(doc);
        created.push(doc);
      }
      return created;
    },
    async deleteEmbeddedDocuments(_type, ids) {
      const set = new Set(ids);
      for (let i = items.length - 1; i >= 0; i--) {
        if (set.has(items[i].id)) items.splice(i, 1);
      }
    }
  };
  return actor;
}

describe("Liber Aeternum — ядро, предикаты и вкладки", () => {
  it("книга, раса, 15 династий, 6 протоколов, 5 оболочек и 11 действий ОВ", () => {
    assert.equal(NECRON_BOOK, "necrons");
    assert.equal(NECRON_SRC, "Liber Aeternum");
    assert.equal(BOOKS.necrons, "Liber Aeternum");
    assert.ok(RACES.necron, "RACES.necron зарегистрирована");
    assert.equal(RACES.necron.label, "Некрон");
    assert.equal(RACES.necron.bonusPoints, 107);
    assert.ok(NON_IMPERIAL_RACES.includes("necron"));
    assert.equal(NECRON_DYNASTIES.length, 15);
    assert.equal(NECRON_COMMAND_PROTOCOLS.length, 6);
    assert.equal(NECRON_ETERNITY_ACTIONS.length, 11);
    assert.equal(NECRON_SHELL_GRADES.length, 5);
    assert.equal(NECRON_DEGRADATION_QUIRKS.length, 20);
    assert.equal(NECRON_FLOWING_MODES.length, 4); // none + 3 боевые конфигурации Текучести ЖМ
  });

  it("вкладка КРИПТЕК только для Некронов-Криптеков; не-Некрон Некрокузнец сохраняет ТЕХ + получает НЕКРОКУЗНЯ", () => {
    const cryptek = makeMockActor({
      name: "Орикан",
      system: { race: "necron", archetype: "Ученик Криптека", characteristics: { int: { bonus: 6 } } },
      flags: { "warhammer-dbc": { necron: { isNecron: true, cr: 3 } } }
    });
    const draizen = makeMockActor({
      id: DRAIZEN_CANONICAL_ID,
      name: "Драйзен",
      system: { race: "astartes", archetype: "Технодесантник", isTechpriest: true, eliteArchetypes: [{ name: "Некрокузнец", xp: 3500, order: 0 }] }
    });
    const human = makeMockActor({ name: "Гвардеец", system: { race: "human" } });

    assert.equal(isNecronActor(cryptek), true);
    assert.equal(isNecronCryptek(cryptek), true);
    assert.equal(necronTabMeta(cryptek)?.label, "ГРОБНИЦА");

    assert.equal(isNecronActor(draizen), false);
    assert.equal(isNecrosmith(draizen), true);
    assert.equal(isNecronCryptek(draizen), false, "Некрокузнец Астартес не заменяет ТЕХ на КРИПТЕК");
    assert.equal(necronTabMeta(draizen)?.label, "НЕКРОКУЗНЯ");
    assert.ok(renderNecronTabHTML(draizen).includes("Панцирный Контур"));

    assert.equal(necronTabMeta(human), null);
  });
});

describe("Liber Aeternum — Криптекология (Гл. IV & VII)", () => {
  it("186 техночар в 7 дисциплинах + 12 Антитетики + 9 общих ритуалов + 8 кафедр + 3-колоночная Перегрузка", () => {
    assert.equal(CRYPTEK_DISCIPLINES.filter(d => !d.forbidden).length, 7);
    assert.equal(CRYPTEK_DISCIPLINES.length, 8);
    assert.equal(ALL_CRYPTEK_POWERS.length, 186);
    assert.equal(CRYPTEK_ANTITHETICS.length, 12);
    assert.equal(NECROSMITH_RITES.length, 9);
    assert.equal(CRYPTEK_CHAIRS.length, 9); // none + 8 кафедр
    assert.equal(WAR_OF_CODES_ACTIONS.length, 6);
    assert.equal(CRYPTEK_WORKSHOP_RANKS.length, 4);
    assert.equal(SZERAS_COUNTERMEASURES.length, 9);

    assert.ok(isMatrixOverloadRoll(99, { forcing: false, cr: 1 }));
    assert.ok(isMatrixOverloadRoll(44, { forcing: true, cr: 2 }));
    assert.ok(lookupMatrixOverload(10, "paradox"));
  });

  it("формулы CR 1–6, Нодальных Зарядов, Процессов, Импульсов и контекст вкладки КРИПТЕК", () => {
    const cryptek = makeMockActor({
      name: "Тразен-Криптек",
      system: {
        race: "necron",
        archetype: "Ученик Криптека",
        characteristics: { int: { total: 60, bonus: 6 } },
        skills: { techUse: { total: 70 } }
      },
      flags: { "warhammer-dbc": { cryptek: { cr: 3, focus: "master", chair: "chronomancer", nodalSpent: 2, pulsesSpent: 1 } } },
      items: [{
        type: "techPower",
        name: "Хроно-Щит",
        system: { discipline: "chronomancy", cryptekCR: 1, cost: 2, process: 2, sustained: true, description: "Щит времени" }
      }]
    });
    assert.equal(computeCryptekCR(cryptek), 3);
    assert.equal(computeMaxNodalCharges(cryptek, 3), 15); // 6*2 + 3
    assert.equal(computeMaxProcesses(3), 3);
    assert.equal(computeMaxCalculationPulses(cryptek, 3), 2);

    const ctx = buildCryptekTabContext(cryptek);
    assert.equal(ctx.nodalMax, 15);
    assert.equal(ctx.procUsed, 1);
    assert.equal(ctx.reserved, 2);
    assert.equal(ctx.nodalAvail, 11); // 15 - 2 reserved - 2 spent
    assert.equal(ctx.pulsesAvail, 1);
    assert.equal(ctx.castThreshold, 70 + 9 + 10); // TU 70 + 3*3 CR + 10 master focus
  });
});

describe("Liber Aeternum — Реестры, Арсенал, Аугментики, Бестиарий и CharGen", () => {
  it("24 Элитных Архетипа (без дублей Некрокузнеца), 40 Талантов, 68 Аугментик, 7 Щитов, 12 Машин, 9 Кораблей, 45 Бестиария", () => {
    assert.equal(NECRON_ELITES.length, 24);
    assert.equal(NECRO_STAGES.length, 6);
    const necrosmithMatches = ELITE_ARCHETYPES.filter(e => e.name === "Некрокузнец");
    assert.equal(necrosmithMatches.length, 1, "В ELITE_ARCHETYPES ровно 1 актуальный Некрокузнец (без дубля из Liber Noctis)");

    assert.equal(NECRO_IMPLANTS.length, 68);
    assert.ok(NECRO_IMPLANTS.every(i => i.type === "implant" && i.system?.category === "necrodermal" && i.system?.book === "necrons"));
    assert.equal(NECRON_WEAPONS.length, 73);
    assert.equal(NECRON_GRENADES.length, 10);
    assert.equal(NECRON_SHIELDS.length, 7);
    assert.ok(NECRON_SHIELDS.every(s => SHIELD_COMPENDIUM.some(c => c.name === s.name)));
    assert.ok(NECRON_ARTIFACTS.length >= 40);
    assert.equal(NECRON_VOIDSHIPS.length, 9);
    assert.ok(VEHICLE_LIBRARY.filter(v => v.system?.faction === "necrons").length >= 12);
    assert.ok(TALENT_LIBRARY.filter(t => t.folder === "Таланты Некронов").length === 40);

    const necBestiary = forgeCatalog().filter(e => e.faction === "Некроны");
    assert.equal(necBestiary.length, 45, "В Кузнице Бестиария все 45 профилей Liber Aeternum");
    assert.ok(Object.values(ARCHETYPES).filter(a => a.race === "necron").length === 9);
  });

  it("CharGen 4-слойный бандл: Майнарх даёт скидку −250 XP на Уничтожителя и не дублирует статы архетипа", () => {
    const b = computeNecronOriginBundle({
      dynasty: "maynarkh",
      subraceId: "destroyer_cultist",
      destroyerChassis: "skorpekh",
      archetypeId: "lychguard",
      echoId: "echo_1",
      quirkId: "quirk_1"
    });
    assert.equal(b.subraceXpCost, 750, "1000 XP − 250 XP скидка Майнарха = 750 XP");
    assert.equal(b.curses.destroyer >= 10, true);
    assert.notEqual(b.statMods.ws, b.charMods.ws, "origin charMods не включает arch.stats (нет двойного счёта)");
    assert.equal(NECRON_BENIGN_QUIRKS.length, 20);
    assert.ok(NECRON_BENIGN_QUIRKS.every(q => q && typeof q.id === "string" && q.id && q.name && q.desc), "Все 20 причуд имеют id, name и desc");
    assert.equal(b.quirk?.id, "quirk_1");
    assert.ok(b.originTraits.some(t => t.includes("Фантомный Вдох")), "Причуда попадает в originTraits");
    assert.ok(NECRON_ECHOES_OF_FLESH.every(e => e.id && e.name && (e.note || e.desc)), "Все Отголоски имеют описание");
    assert.ok(b.originTraits.some(t => t.includes("Войны в Небесах")), "Отголосок попадает в originTraits");
  });
});

describe("Liber Aeternum — Боевая автоматика и Очки Вечности", () => {
  it("все 11 оружейных свойств зарегистрированы и агрегируются", () => {
    const keys = [
      "gauss", "hyperphase", "enmitic", "synaptic", "transdimensional",
      "noctilith", "entropic", "antiArmour", "quantumLock", "solarFlare", "voidSever"
    ];
    for (const k of keys) assert.ok(WEAPON_PROPERTIES[k], `Свойство ${k} зарегистрировано`);
    const agg = aggregateAuto([
      { key: "gauss", rating: 2 },
      { key: "antiArmour", rating: 3 },
      { key: "voidSever" }
    ]);
    assert.equal(agg.gaussRating, 2);
    assert.equal(agg.antiArmourRating, 3);
    assert.equal(agg.voidSever, true);
    assert.equal(agg.ignoreShield, false);
  });

  it("Гаусс (X) пробивает полное поглощение; Сверхброня половинит урон и гасит Экстремальный", () => {
    const target = makeMockActor({
      name: "Владыка",
      system: {
        race: "necron",
        characteristics: { t: { total: 50, bonus: 9 } },
        absorption: { head: 18, body: 18, rightArm: 18, leftArm: 18, rightLeg: 18, leftLeg: 18, toughnessBonus: 9 }
      },
      flags: { "warhammer-dbc": { necron: { shellId: "throne" } } } // Super-Armour 6
    });
    assert.equal(actorSuperArmour(target), 6);

    const gaussHit = calculateDamageAbsorption(target, {
      rawDamage: 12, penetration: 2, damageType: "energy", hitLocation: "Торс", gaussRating: 2
    });
    assert.equal(gaussHit.netDamage, 0, "Без условия Гаусс не пробивает");
    assert.equal(calculateDamageAbsorption(target, {rawDamage:12,penetration:2,damageType:"energy",
      hitLocation:"Торс",gaussRating:2,maxDie:10}).netDamage,2);

    const superHit = calculateDamageAbsorption(target, {
      rawDamage: 30, penetration: 4, damageType: "impact", hitLocation: "Торс", extreme: true
    });
    assert.ok(superHit.armorNotes.some(n => /Сверхброня/i.test(n)), "Сверхброня сработала при Pen 4 <= 6");
    assert.equal(superHit.rawDamage, 15, "Сверхброня располовинила 30 → 15");
  });

  it("Квантовое Экранирование техники (1d10 < U → 0; 9–10 всегда пробивают) и Живой Металл техники", async () => {
    globalThis.game = { settings: { get: () => "publicroll" }, user: { id: "gm", isGM: true } };
    globalThis.ChatMessage = { create: async () => ({}) };
    globalThis.CONFIG = { sounds: { dice: "" } };
    const ghostArk = makeMockActor({
      name: "Призрачный Ковчег",
      type: "vehicle",
      system: {
        faction: "necrons", size: 3,
        armour: { front: 12, side: 12, rear: 10 },
        structure: { value: 20, max: 30, critical: 0 },
        derived: { structureMax: 30, traitFlags: { quantumShielding: true, necrodermis: true } }
      }
    });
    const blocked = await applyDamageToVehicle(ghostArk, {
      rawDamage: 20, penetration: 4, side: "front", quantumShieldRoll: 5
    });
    assert.equal(blocked.net, 0, "1d10=5 < 12 урона → Квантовое Экранирование гасит удар в 0");
    assert.equal(ghostArk.system.structure.value, 20);

    const pierced = await applyDamageToVehicle(ghostArk, {
      rawDamage: 20, penetration: 4, side: "front", quantumShieldRoll: 9
    });
    assert.ok(pierced.net > 0, "9–10 всегда пробивают Квантовое Экранирование");

    const vTick = await resolveVehicleNecrodermisTick(ghostArk, { dryRun: false });
    assert.equal(vTick.triggered, true);
    assert.equal(vTick.healed, 1, "Обычная техника Некронов восстанавливает 1 Структуры/ход");
  });

  it("Живой Металл персонажа (антиреген-блок) и Очки Вечности (Inf.b + бонус Династии, не сжигаются)", async () => {
    const nec = makeMockActor({
      name: "Бессмертный",
      system: {
        race: "necron",
        wounds: { value: 10, max: 20, critical: 0 },
        fate: { value: 4, max: 4, base: 4, burned: 2 },
        characteristics: { t: { total: 40, bonus: 8 }, inf: { total: 45, bonus: 4 } }
      },
      flags: { "warhammer-dbc": { necron: { shellId: "awakened", antiRegenLocked: true } } }
    });
    assert.equal(computeMaxEternityPoints(nec), 4);
    prepareResources({
      actor: nec, system: nec.system, items: nec.items, chars: nec.system.characteristics,
      buckets: { trait: [], talent: [], techPower: [], installedImplants: [], equippedArmor: [] },
      traitWoundsBonus: 0, hrAstartes: { wounds: 0 }, itemReactionsMod: 0, pathPassives: {}, frameState: null
    });
    assert.equal(nec.system.fate.max, 4, "Inf 45 → Inf.b = 4 Очка Вечности (не сжигаются)");

    const lockedTick = await resolveRegenerationTick(nec, { dryRun: false });
    assert.equal(lockedTick.suppressed, true, "Антиреген блокирует Живой Металл на 1 ход");
    assert.equal(nec.getFlag("warhammer-dbc", "necron").antiRegenLocked, false, "Метка антирегена снята после пропуска хода");

    const healTick = await resolveRegenerationTick(nec, { dryRun: false, rollFn: () => 4 });
    assert.equal(healTick.healed, 4);
    assert.equal(nec.system.wounds.value, 14);
  });
});

describe("Авто-миграция Драйзена на Liber Aeternum (стр. 96–102)", () => {
  it("Драйзен (Астартес) переводится на Панцирный Контур (Стадия 1), дубли удалены, XP/Раны/ОС сохранены, повтор идемпотентен", async () => {
    const draizen = makeMockActor({
      id: DRAIZEN_CANONICAL_ID,
      name: "Драйзен",
      system: {
        race: "astartes",
        archetype: "Технодесантник",
        alignment: "renegade",
        wounds: { value: 27, max: 27 },
        fate: { value: 3, max: 3 },
        insanity: { value: 3 },
        experience: { total: 14500, spent: 14000 },
        characteristics: { int: { total: 86, bonus: 8 }, inf: { total: 34, bonus: 3 } },
        eliteArchetypes: []
      },
      items: [
        { type: "trait", name: "Broken Protocol / Взломанный Протокол" },
        { type: "trait", name: "Взломанный Протокол" },
        { type: "trait", name: "Sealed Core / Запечатанное Ядро" },
        { type: "trait", name: "Симбиоз с Некродермисом и Запечатанное Ядро" },
        { type: "trait", name: "Necrodermis Symbiosis / Симбиоз с Некродермисом" },
        { type: "trait", name: "Пустая Оболочка (изъян)" },
        { type: "trait", name: "ФРЕЙМ: РАСХИТИТЕЛЯ ГРОБНИЦ" },
        { type: "trait", name: "Regeneration / Регенерация (1)", system: { hasRating: true, rating: 1 } },
        { type: "talent", name: "Strange Technique" },
        { type: "weapon", name: "Болтер Ночи (кастомный)" }
      ]
    });

    assert.equal(isEligibleForDraizenMigration(draizen), true);
    const res1 = await migrateDraizenActor(draizen);
    assert.equal(res1.migrated, true);
    assert.equal(res1.carrier, "astartes");
    assert.equal(res1.stage, 1);
    assert.equal(res1.removedCount, 7, "Все 7 устаревших/задублированных трейтов удалены");

    const names = draizen.items.map(i => i.name);
    assert.ok(names.includes("Панцирный Контур Расхитителя Гробниц"), "Астартес получил Панцирный Контур");
    assert.ok(!names.some(n => /ФРЕЙМ:\s*РАСХИТИТЕЛЯ|Фрейм Расхитителя Гробниц/i.test(n)), "Фрейм Астартес запрещён и удалён");
    assert.ok(names.includes("Machine / Машина (1)"), "Выдана Machine (1) Стадии 1");
    assert.ok(names.includes("Когти Некродермиса"), "Выданы встроенные Когти Некродермиса Стадии 1");
    assert.ok(names.includes("Болтер Ночи (кастомный)"), "Кастомное снаряжение сохранено");
    assert.ok(names.includes("Strange Technique"), "Таланты сохранены");
    assert.equal(draizen.system.wounds.value, 27);
    assert.equal(draizen.system.fate.value, 3);
    assert.equal(draizen.system.experience.total, 14500);
    assert.ok(draizen.system.eliteArchetypes.some(e => e.name === "Некрокузнец"));
    assert.equal(draizen.getFlag("warhammer-dbc", DRAIZEN_MIGRATION_FLAG), true);

    // Идемпотентность
    const res2 = await migrateDraizenActor(draizen);
    assert.equal(res2.migrated, false);
    assert.equal(res2.reason, "already");
  });

  it("Драйзен 2.0 (без черт Некрокузнеца) полностью пропускается", async () => {
    const draizen2 = makeMockActor({
      id: DRAIZEN_SKIP_ID,
      name: "Драйзен 2.0",
      system: { race: "astartes", archetype: "Технодесантник", eliteArchetypes: [] },
      items: [{ type: "weapon", name: "Болтер" }]
    });
    assert.equal(isEligibleForDraizenMigration(draizen2), false);
    const res = await migrateDraizenActor(draizen2);
    assert.equal(res.migrated, false);
    assert.equal(draizen2.items.length, 1);
  });
});

describe("Инварианты шаблонов и ассетов", () => {
  it("tab-cryptek.hbs < 300 строк и все пути к .webp в necrons/*.mjs существуют", () => {
    const root = process.cwd();
    const tpl = fs.readFileSync(path.join(root, "templates/actor/parts/tab-cryptek.hbs"), "utf8");
    const lines = tpl.split(/\r?\n/).length;
    assert.ok(lines < 300, `tab-cryptek.hbs имеет ${lines} строк (< 300)`);

    const dir = path.join(root, "module/constants/necrons");
    const missing = [];
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith(".mjs")) continue;
      const src = fs.readFileSync(path.join(dir, f), "utf8");
      for (const m of src.matchAll(/systems\/warhammer-dbc\/(assets\/[^"'`\s)]+)/g)) {
        const full = path.join(root, m[1]);
        if (!fs.existsSync(full)) missing.push(`${f}: ${m[1]}`);
      }
    }
    assert.deepEqual(missing, [], "Не должно быть битых путей к ассетам");
  });

  it("локализация Liber Aeternum: специализации, двуязычные таланты (RU/EN), параметрические черты и склонности", async () => {
    const { ruSkillString, ruTalentString, ruTraitEntry } = await import("../module/sheets/character/shared.mjs");
    const { buildStartingTalentPlan } = await import("../module/sheets/character/grant-lists.mjs");
    const { renderTalentChipsHtml } = await import("../module/apps/chargen/tooltips.mjs");
    const { getTalentRuMap } = await import("../module/constants/talent-trait-index.mjs");
    const { aptitudeKey } = await import("../module/constants/characteristics.mjs");
    const { NECRON_ARCHETYPES } = await import("../module/constants/necrons/chargen.mjs");

    // 1. Все 8 специализаций Liber Aeternum + Sslyth + составные фразы
    assert.equal(ruSkillString("Trade (Necrodermis) +10"), "Ремесло (Некродермис) +10");
    assert.equal(ruSkillString("Common Lore (Necron Dynasties) +0"), "Общие знания (Династии Некронов) +0");
    assert.equal(ruSkillString("Common Lore (Triarch Code) +10"), "Общие знания (Кодекс Триархии) +10");
    assert.equal(ruSkillString("Forbidden Lore (C'tan) +0"), "Запретные знания (К'Тан) +0");
    assert.equal(ruSkillString("Scholastic Lore (Cryptek Arts) +10"), "Ученые знания (Искусства Криптеков) +10");
    assert.equal(ruSkillString("Scholastic Lore (Tactica Necrontyr) +10"), "Ученые знания (Тактика Некронтир) +10");
    assert.equal(ruSkillString("Scholastic Lore (Noctilith Engineering) +10"), "Ученые знания (Инженерия Ноктилита) +10");
    assert.equal(ruSkillString("Linguistics (Sslyth Language)"), "Лингвистика (Язык Сслитов)");
    assert.equal(ruSkillString("Forbidden Lore (Xenos: 1 раса на выбор) +10"), "Запретные знания (Ксеносы: 1 раса на выбор) +10");
    assert.equal(ruSkillString("Linguistics (High Gothic + 2 чужих языка) +0"), "Лингвистика (Высокий Готик + 2 чужих языка) +0");
    assert.equal(ruSkillString("1 Scholastic Lore на выбор"), "1 Ученые знания на выбор");

    // 2. Двуязычные таланты Некронов «Русское / English» не инвертируются и не рвутся по «/»
    const ruMap = getTalentRuMap();
    assert.equal(ruMap.get("nodal reservoir"), "Резервуар Узлов");
    assert.equal(ruMap.get("quantum forger"), "Квантовый Кузнец");
    assert.equal(ruMap.get("hunger dampener"), "Подавитель Голода");
    assert.equal(ruMap.get("ritual of restraint"), "Ритуал Самоконтроля");
    assert.equal(ruTalentString("Подавитель Голода / Hunger Dampener"), "Подавитель Голода");
    assert.equal(
      ruTalentString("Архитектор Глифов / Glyph Architect или Квантовый Кузнец / Quantum Forger"),
      "Архитектор Глифов или Квантовый Кузнец"
    );
    const chipsHtml = renderTalentChipsHtml("Подавитель Голода / Hunger Dampener");
    assert.ok(chipsHtml.includes("Подавитель Голода") && !chipsHtml.includes("Hunger Dampener"), chipsHtml);

    // 3. buildStartingTalentPlan корректно разбирает все 8 не-конструкторных архетипов Некронов
    for (const a of NECRON_ARCHETYPES.filter(x => x.id !== "nomarch")) {
      const plan = await buildStartingTalentPlan([a.talents]);
      assert.equal(plan.special.length, 0, `Архетип ${a.id} не должен сбрасывать таланты в special: ${plan.special}`);
    }

    // 4. Параметризованные и двуязычные черты
    assert.equal(ruTraitEntry("Machine (6)"), "Машина (6)");
    assert.equal(ruTraitEntry("Hoverer (8)"), "Парящий (8)");
    assert.equal(ruTraitEntry("Unnatural Strength (+1)"), "Сверхъестественная Сила (+1)");
    assert.equal(ruTraitEntry("Fear (1) против органики"), "Страх (1) против органики");
    assert.equal(ruTraitEntry("Unnatural S или T или A или P (2) / Сверхъест. (выбор) (2)"), "Сверхъест. (выбор) (2)");

    // 5. Склонности всех 15 Династий распознаются в aptitudeKey
    assert.equal(aptitudeKey("Ballistic Skill"), "bs");
    assert.equal(aptitudeKey("Weapon Skill"), "ws");
    for (const d of NECRON_DYNASTIES) {
      for (const ap of (d.aptitudes || [])) {
        assert.ok(aptitudeKey(ap) || /^any$/i.test(ap), `Склонность ${ap} династии ${d.id} должна распознаваться`);
      }
    }
  });

  it("вкладки ГРОБНИЦА и КРИПТЕК стоят рядом, иконки gi() валидны, Некронам скрыты броня/химия и чужое оружие", async () => {
    const { gpKindsForRace } = await import("../module/apps/chargen/constants.mjs");
    const { creationGearDocAllowed } = await import("../module/sheets/character/creation/gear-rules.mjs");

    const sheetHbs = fs.readFileSync(path.join(process.cwd(), "templates/actor/character-sheet.hbs"), "utf8");
    const idxTomb = sheetHbs.indexOf('data-tab="necron"');
    const idxCryptek = sheetHbs.indexOf('data-tab="cryptek"');
    const idxAbil = sheetHbs.indexOf('data-tab="abilities"');
    assert.ok(idxTomb > 0 && idxCryptek > idxTomb && idxCryptek < idxAbil, "КРИПТЕК обязан стоять сразу после ГРОБНИЦЫ до СПОСОБНОСТЕЙ");

    const tabRenderSrc = fs.readFileSync(path.join(process.cwd(), "module/necrons/tab-render.mjs"), "utf8");
    assert.equal(tabRenderSrc.includes('gi("ankh")'), false, "невалидный gi('ankh') удалён");
    assert.equal(tabRenderSrc.includes('gi("spark")'), false, "невалидный gi('spark') удалён");
    assert.equal(tabRenderSrc.includes('gi("eye-shield")'), false, "невалидный gi('eye-shield') удалён");

    const necKinds = gpKindsForRace("necron", "necCryptekApprentice").map(([k]) => k);
    assert.equal(necKinds.includes("armor"), false, "Некрону не нужна вкладка Броня");
    assert.equal(necKinds.includes("armor-mods"), false, "Некрону не нужны Мод. брони");
    assert.equal(necKinds.includes("armour-systems"), false, "Некрону не нужны Системы брони");
    assert.equal(necKinds.includes("chemistry"), false, "Некрону не нужна Химия");
    assert.ok(necKinds.includes("weapons") && necKinds.includes("shields") && necKinds.includes("implants"));

    const necCtx = { raceKey: "necron", archKey: "necCryptekApprentice" };
    const shotgun = { type: "weapon", name: "Vanaheim Shotgun / Дробовик Ванахейм", system: { availability: 0, book: "mechanicum" } };
    const needles = { type: "weapon", name: "Mortis Needles / Иглы Смерти", system: { availability: 0, book: "death-cult" } };
    const carapace = { type: "armor", name: "Панцирная броня", system: { availability: 1, book: "core" } };
    const gauss = { type: "weapon", name: "Гаусс-жнец", system: { availability: 1, book: "necrons" } };
    assert.equal(creationGearDocAllowed(shotgun, { kind: "gear", rarity: 4 }, necCtx, ["Механикум и Сервиторы"]), false);
    assert.equal(creationGearDocAllowed(needles, { kind: "gear", rarity: 4 }, necCtx, ["Ассасин и Культ Смерти"]), false);
    assert.equal(creationGearDocAllowed(carapace, { kind: "armor", rarity: 4 }, necCtx, ["Корбук DoomBC"]), false);
    assert.equal(creationGearDocAllowed(gauss, { kind: "gear", rarity: 4 }, necCtx, ["Liber Aeternum"]), true);

    // Все архетипы Некронов имеют объектную черту { name, benefit, description } (нет пустой звёздочки в CharGen)
    const { NECRON_ARCHETYPES_MAP } = await import("../module/constants/necrons/chargen.mjs");
    assert.ok(NECRON_ARCHETYPES_MAP.necExile, "Придворный Эмиссар (court_envoy) мапится на necExile");
    for (const [k, a] of Object.entries(NECRON_ARCHETYPES_MAP)) {
      assert.equal(typeof a.trait, "object", `Архетип ${k} должен иметь объектный trait`);
      assert.ok(a.trait?.name && a.trait?.description && a.trait?.benefit, `Архетип ${k} должен иметь непустые name/benefit/description`);
    }

    // Сортировка Архива Криптекологии работает по всем 6 режимам
    const { sortCryptekArchivePowers } = await import("../module/necrons/cryptek-tab.mjs");
    const sample = [
      { id: "a", discipline: "plasmancy", name: "Яркий Луч", cr: 3, xp: 400, cost: 2, process: 0 },
      { id: "b", discipline: "general",   name: "Альфа-Скан", cr: 1, xp: 100, cost: 1, process: 1 },
      { id: "c", discipline: "general",   name: "Бета-Импульс", cr: 2, xp: 250, cost: 0, process: 0 }
    ];
    assert.deepEqual(sortCryptekArchivePowers(sample, "disc-cr").map(x => x.id), ["b", "c", "a"]);
    assert.deepEqual(sortCryptekArchivePowers(sample, "cr-asc").map(x => x.id), ["b", "c", "a"]);
    assert.deepEqual(sortCryptekArchivePowers(sample, "cr-desc").map(x => x.id), ["a", "c", "b"]);
    assert.deepEqual(sortCryptekArchivePowers(sample, "xp-asc").map(x => x.id), ["b", "c", "a"]);
    assert.deepEqual(sortCryptekArchivePowers(sample, "cost-asc").map(x => x.id), ["c", "b", "a"]);
    assert.deepEqual(sortCryptekArchivePowers(sample, "name-asc").map(x => x.id), ["b", "c", "a"]);
  });
});
