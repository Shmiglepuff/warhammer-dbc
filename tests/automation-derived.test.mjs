// tests/automation-derived.test.mjs
// Полный набор unit- и регрессионных тестов (Node node:test) для module/automation/core/derived-effects.mjs.

import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_AE_MODES,
  HIT_LOCATIONS,
  buildActorAbilityIndex,
  applyActiveEffectsToDerived,
  applyFrenzyDerived,
  applyMovementAndAblativeDerived,
  applyDerivedEnhancements,
  toggleFrenzy,
  registerDerivedEnhancements
} from "../module/automation/core/derived-effects.mjs";
import {
  NS,
  MODULE_ID,
  SYSTEM_ID,
  LEGACY_MODULE_ID,
  getFlag,
  getAutoFlag
} from "../module/automation/core/utils.mjs";
import * as derivedCharacterMod from "../module/data/derived/character.mjs";

const M = DEFAULT_AE_MODES;

/** Создать минимальную коллекцию в стиле Foundry (contents + iterable). */
function makeCollection(arr) {
  return {
    contents: arr,
    [Symbol.iterator]() { return arr[Symbol.iterator](); }
  };
}

/** Создать тестового актора DoomBC с полным набором характеристик и поглощения. */
function makeActor(overrides = {}) {
  const baseChars = {
    ws:  { total: 40, bonus: 4 },
    bs:  { total: 35, bonus: 3 },
    s:   { total: 40, bonus: 4 },
    t:   { total: 40, bonus: 4 },
    ag:  { total: 40, bonus: 4 },
    int: { total: 35, bonus: 3 },
    per: { total: 35, bonus: 3 },
    wp:  { total: 40, bonus: 4 },
    fel: { total: 30, bonus: 3 },
    inf: { total: 50, bonus: 5 }
  };

  if (overrides.chars) {
    for (const [k, v] of Object.entries(overrides.chars)) {
      baseChars[k] = { ...baseChars[k], ...v };
    }
  }

  const tb = baseChars.t.bonus;
  const armorOnly = {
    head: 4, body: 6, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4,
    ...(overrides.armorOnly || {})
  };
  const absorption = {
    head: armorOnly.head + tb,
    body: armorOnly.body + tb,
    leftArm: armorOnly.leftArm + tb,
    rightArm: armorOnly.rightArm + tb,
    leftLeg: armorOnly.leftLeg + tb,
    rightLeg: armorOnly.rightLeg + tb,
    toughnessBonus: tb,
    armorOnly
  };

  const system = {
    characteristics: baseChars,
    armorMaxAg: overrides.armorMaxAg ?? null,
    absorption,
    movement: { halfMove: 4, move: 8, charge: 12, run: 24, ...(overrides.movement || {}) },
    initiative: overrides.initiative ?? 4,
    wounds: { value: 15, max: 15, critical: 0, ...(overrides.wounds || {}) },
    conditions: { frenzied: false, prone: false, ...(overrides.conditions || {}) },
    physio: overrides.physio ?? null,
    haemActive: overrides.haemActive ?? null,
    ...(overrides.system || {})
  };

  return {
    id: overrides.id ?? "actor-1",
    name: overrides.name ?? "Тестовый Космодесантник",
    type: "character",
    items: overrides.items ?? [],
    effects: overrides.effects ?? [],
    flags: overrides.flags ?? {},
    system
  };
}

afterEach(() => {
  delete globalThis.CONST;
  delete globalThis.game;
  delete globalThis.ChatMessage;
});

// ─────────────────────────────────────────────────────────────────────────────
// 1. Пространство имён и legacy dual-read fallback
// ─────────────────────────────────────────────────────────────────────────────

describe("utils.mjs namespace и dual-read fallback для legacy warhammer-dbc-automation", () => {
  it("использует 'warhammer-dbc' как основной NS и читает legacy 'warhammer-dbc-automation' через getFlag / getAutoFlag", () => {
    assert.equal(NS, "warhammer-dbc");
    assert.equal(MODULE_ID, "warhammer-dbc");
    assert.equal(SYSTEM_ID, "warhammer-dbc");
    assert.equal(LEGACY_MODULE_ID, "warhammer-dbc-automation");

    const legacyOnly = makeActor({
      flags: {
        "warhammer-dbc-automation": {
          frenzied: true,
          nested: { count: 7 }
        }
      }
    });
    assert.equal(getFlag(legacyOnly, "frenzied"), true);
    assert.equal(getAutoFlag(legacyOnly, "frenzied"), true);
    assert.equal(getFlag(legacyOnly, MODULE_ID, "frenzied"), true);
    assert.equal(getFlag(legacyOnly, "nested.count"), 7);

    // Также через Foundry actor.getFlag(scope, key)
    const docActor = {
      getFlag: (scope, key) => {
        if (scope === "warhammer-dbc-automation" && key === "frenzied") return true;
        return undefined;
      }
    };
    assert.equal(getFlag(docActor, "frenzied"), true);
    assert.equal(getAutoFlag(docActor, "frenzied"), true);

    // Основной namespace warhammer-dbc имеет приоритет над legacy
    const bothFlags = makeActor({
      flags: {
        "warhammer-dbc": { frenzied: false },
        "warhammer-dbc-automation": { frenzied: true }
      }
    });
    assert.equal(getFlag(bothFlags, "frenzied"), false);
    assert.equal(getAutoFlag(bothFlags, "frenzied"), false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. buildActorAbilityIndex
// ─────────────────────────────────────────────────────────────────────────────

describe("buildActorAbilityIndex", () => {
  it("индексирует таланты, черты, установленные импланты, надетую броню и оружие (slug + regex-фоллбэк)", () => {
    const armorEquipped = { id: "arm-1", type: "armor", name: "Power Armour", system: { equipped: true, armorType: "power" } };
    const armorUnequipped = { id: "arm-2", type: "armor", name: "Flak Coat", system: { equipped: false } };
    const installedImplant = {
      id: "imp-1",
      type: "implant",
      name: "Autosanguine / Автосангвина",
      flags: { [SYSTEM_ID]: { installed: true } },
      system: { installed: "Торс" }
    };
    const bagImplant = {
      id: "imp-2",
      type: "implant",
      name: "Photo-Visor Implant",
      flags: {},
      system: { installed: "Глаза" }
    };

    const actor = makeActor({
      items: makeCollection([
        { type: "talent", name: "Custom Berserk Name", system: { slug: "wda:frenzy" } },
        { type: "talent", name: "Боевая Ярость" },
        { type: "talent", name: "Sprint / Спринт" },
        { type: "talent", name: "Быстрая Перезарядка" },
        { type: "talent", name: "Quick Draw / Быстрое Выхватывание" },
        { type: "talent", name: "Counter Attack / Контратака" },
        { type: "talent", name: "Two Weapon Wielder (Melee) / Два Оружия" },
        { type: "talent", name: "Two-Weapon Master / Мастер Двух Оружий" },
        { type: "talent", name: "Двурук" },
        { type: "trait", name: "Undying / Неумирающий" },
        { type: "trait", name: "Существо из Кошмаров" },
        { type: "trait", name: "Brutal Charge (4) / Брутальный Натиск (4)" },
        { type: "trait", name: "Flyer / Летун (X)", system: { rating: 12 } },
        { type: "weapon", name: "Chainsword / Цепной Меч", system: { slug: "" } },
        { type: "weapon", name: "Custom Bolt Pistol", system: { slug: "bolt-pistol" } },
        armorEquipped,
        armorUnequipped,
        installedImplant,
        bagImplant
      ])
    });

    const idx = buildActorAbilityIndex(actor);

    assert.equal(actor._wdaIndex, idx);
    assert.equal(idx.hasFrenzy, true);
    assert.equal(idx.hasBattleRage, true);
    assert.equal(idx.hasSprint, true);
    assert.equal(idx.hasRapidReload, true);
    assert.equal(idx.hasQuickDraw, true);
    assert.equal(idx.hasCounterAttack, true);
    assert.equal(idx.hasTwoWeaponWielder, true);
    assert.equal(idx.hasTwoWeaponMaster, true);
    assert.equal(idx.hasAmbidextrous, true);
    assert.equal(idx.hasUndying, true);
    assert.equal(idx.hasStuffOfNightmares, true);
    assert.equal(idx.brutalCharge, 4);
    assert.equal(idx.flyer, 12);
    assert.equal(idx.talents.has("frenzy"), true);
    assert.equal(idx.talents.has("battle-rage"), true);
    assert.equal(idx.traits.has("stuff-of-nightmares"), true);
    assert.equal(idx.implants.has("autosanguine"), true);
    assert.equal(idx.implants.has("photo-visor-implant"), false);
    assert.equal(idx.hasDarkSight, false);
    assert.deepEqual(idx.armor, [armorEquipped]);
    assert.equal(idx.weaponSlugs.has("chainsword"), true);
    assert.equal(idx.weaponSlugs.has("bolt-pistol"), true);
  });

  it("не путает «Боевая Ярость» и «Холодная Ярость» с базовым талантом Frenzy", () => {
    const actor = makeActor({
      items: [
        { type: "talent", name: "Боевая Ярость" },
        { type: "talent", name: "Cold Fury / Холодная Ярость" }
      ]
    });
    const idx = buildActorAbilityIndex(actor);
    assert.equal(idx.hasBattleRage, true);
    assert.equal(idx.hasFrenzy, false);
  });

  it("распознаёт Dark Sight от черты, Астартес-физиологии (Оккулоб), armorMod, implant и gear", () => {
    const a1 = makeActor({ items: [{ type: "trait", name: "Ночное Зрение" }] });
    assert.equal(buildActorAbilityIndex(a1).hasDarkSight, true);

    const a2 = makeActor({ items: [{ type: "trait", name: "Dark Sight / Тёмное Зрение" }] });
    assert.equal(buildActorAbilityIndex(a2).hasDarkSight, true);

    const a3 = makeActor({ physio: { astartes: true, lost: [], off: [] } });
    assert.equal(buildActorAbilityIndex(a3).hasDarkSight, true);

    const a3Lost = makeActor({ physio: { astartes: true, lost: ["occulobe"], off: [] } });
    assert.equal(buildActorAbilityIndex(a3Lost).hasDarkSight, false);

    const a4 = makeActor({
      items: [
        { id: "pa-1", type: "armor", name: "Mk VII", system: { equipped: true, armorType: "power" } },
        { type: "armorMod", name: "Авточувства", system: { installedOn: "pa-1", category: "powerSystem" } }
      ]
    });
    assert.equal(buildActorAbilityIndex(a4).hasDarkSight, true);

    const a4Unequipped = makeActor({
      items: [
        { id: "pa-1", type: "armor", name: "Mk VII", system: { equipped: false, armorType: "power" } },
        { type: "armorMod", name: "Auto-Senses", system: { installedOn: "pa-1" } }
      ]
    });
    assert.equal(buildActorAbilityIndex(a4Unequipped).hasDarkSight, false);

    const a4Off = makeActor({
      items: [
        { id: "pa-1", type: "armor", name: "Mk VII", system: { equipped: true, armorType: "power" } },
        { type: "armorMod", name: "Photo-Visor", system: { installedOn: "pa-1", activatable: true, active: false } }
      ]
    });
    assert.equal(buildActorAbilityIndex(a4Off).hasDarkSight, false);

    const a5 = makeActor({
      items: [
        { type: "implant", name: "Preysense Optics", flags: { [SYSTEM_ID]: { installed: true } } }
      ]
    });
    assert.equal(buildActorAbilityIndex(a5).hasDarkSight, true);

    const a6 = makeActor({
      items: [
        { type: "gear", name: "Photo-Visor / Фото-Визор", system: { worn: "head" } }
      ]
    });
    assert.equal(buildActorAbilityIndex(a6).hasDarkSight, true);

    const a6Off = makeActor({
      items: [
        { type: "gear", name: "Preysense Visor / Охотничий Визор", system: { worn: false } }
      ]
    });
    assert.equal(buildActorAbilityIndex(a6Off).hasDarkSight, false);
  });

  it("вычисляет regeneration как максимум между чертами Regeneration и Гемункулом (haemActive.regen)", () => {
    const a1 = makeActor({
      haemActive: { stage: 2, regen: 3 },
      items: [
        { type: "trait", name: "Regeneration (2) / Регенерация (2)" },
        { type: "trait", name: "Regeneration (5) / Регенерация (5)" }
      ]
    });
    assert.equal(buildActorAbilityIndex(a1).regeneration, 5);

    const a2 = makeActor({
      haemActive: { stage: 4, regen: 6 },
      items: [{ type: "trait", name: "Regeneration", system: { rating: 2 } }]
    });
    assert.equal(buildActorAbilityIndex(a2).regeneration, 6);

    const a3 = makeActor({
      haemActive: null,
      items: [{ type: "trait", name: "Плоть Нургла", system: { slug: "regeneration", rating: 4 } }]
    });
    assert.equal(buildActorAbilityIndex(a3).regeneration, 4);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. applyActiveEffectsToDerived
// ─────────────────────────────────────────────────────────────────────────────

describe("applyActiveEffectsToDerived", () => {
  it("поддерживает все 5 режимов (ADD, MULTIPLY, DOWNGRADE, UPGRADE, OVERRIDE) и пропускает disabled/isSuppressed", () => {
    const actor = makeActor({
      chars: {
        ws:  { total: 40, bonus: 4 },
        bs:  { total: 40, bonus: 4 },
        s:   { total: 40, bonus: 4 },
        per: { total: 40, bonus: 4 },
        wp:  { total: 40, bonus: 4 },
        fel: { total: 40, bonus: 4 }
      },
      effects: makeCollection([
        {
          disabled: false,
          changes: [
            { key: "wda.char.ws", mode: M.ADD, value: "+15" },
            { key: "system.characteristics.bs.total", mode: M.MULTIPLY, value: "1.5" },
            { key: "wda.char.s", mode: M.DOWNGRADE, value: "30" },
            { key: "wda.char.per", mode: M.UPGRADE, value: "65" },
            { key: "wda.char.wp", mode: M.OVERRIDE, value: "72" }
          ]
        },
        {
          disabled: true,
          changes: [{ key: "wda.char.fel", mode: M.ADD, value: "30" }]
        },
        {
          disabled: false,
          isSuppressed: true,
          changes: [{ key: "wda.char.ws", mode: M.ADD, value: "25" }]
        }
      ])
    });

    applyActiveEffectsToDerived(actor, actor.system);

    assert.equal(actor.system.characteristics.ws.total, 55);
    assert.equal(actor.system.characteristics.ws.bonus, 5);
    assert.equal(actor.system.characteristics.bs.total, 60);
    assert.equal(actor.system.characteristics.bs.bonus, 6);
    assert.equal(actor.system.characteristics.s.total, 30);
    assert.equal(actor.system.characteristics.s.bonus, 3);
    assert.equal(actor.system.characteristics.per.total, 65);
    assert.equal(actor.system.characteristics.per.bonus, 6);
    assert.equal(actor.system.characteristics.wp.total, 72);
    assert.equal(actor.system.characteristics.wp.bonus, 7);
    assert.equal(actor.system.characteristics.fel.total, 40);
  });

  it("учитывает кап 100 для всех характеристик кроме inf и соблюдает armorMaxAg для ag", () => {
    const actor = makeActor({
      armorMaxAg: 50,
      chars: {
        ws:  { total: 90, bonus: 11 },
        ag:  { total: 45, bonus: 6 },
        inf: { total: 95, bonus: 9 }
      },
      effects: [
        {
          disabled: false,
          changes: [
            { key: "wda.char.ws", mode: M.ADD, value: 25 },
            { key: "wda.char.ag", mode: M.ADD, value: 20 },
            { key: "wda.char.inf", mode: M.ADD, value: 30 }
          ]
        }
      ]
    });

    applyActiveEffectsToDerived(actor, actor.system);

    assert.equal(actor.system.characteristics.ws.total, 100);
    assert.equal(actor.system.characteristics.ws.bonus, 12);
    assert.equal(actor.system.characteristics.ag.total, 50);
    assert.equal(actor.system.characteristics.ag.bonus, 7);
    assert.equal(actor.system.characteristics.inf.total, 125);
    assert.equal(actor.system.characteristics.inf.bonus, 12);
  });

  it("сохраняет Unnatural T при изменении t.total и обновляет absorption.toughnessBonus и все 6 зон поглощения", () => {
    const actor = makeActor({
      chars: {
        t: { total: 45, bonus: 8 }
      },
      armorOnly: { head: 5, body: 8, leftArm: 5, rightArm: 5, leftLeg: 5, rightLeg: 5 },
      effects: [
        {
          disabled: false,
          changes: [
            { key: "system.characteristics.t.total", mode: M.ADD, value: 15 },
            { key: "wda.unnatural.t", mode: M.ADD, value: 1 }
          ]
        }
      ]
    });

    assert.equal(actor.system.absorption.toughnessBonus, 8);
    assert.equal(actor.system.absorption.body, 16);

    applyActiveEffectsToDerived(actor, actor.system);

    assert.equal(actor.system.characteristics.t.total, 60);
    assert.equal(actor.system.characteristics.t.bonus, 11);
    assert.equal(actor.system.absorption.toughnessBonus, 11);
    assert.equal(actor.system.absorption.head, 16);
    assert.equal(actor.system.absorption.body, 19);
    assert.equal(actor.system.absorption.leftArm, 16);
    assert.equal(actor.system.absorption.rightArm, 16);
    assert.equal(actor.system.absorption.leftLeg, 16);
    assert.equal(actor.system.absorption.rightLeg, 16);
    assert.equal(actor.system.absorption.armorOnly.body, 8);
  });

  it("поддерживает броню по всем зонам и по отдельным зонам, инициативу, скорость и аблативные раны", () => {
    const actor = makeActor({
      chars: { t: { total: 40, bonus: 4 } },
      armorOnly: { head: 4, body: 6, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 },
      initiative: 4,
      movement: { halfMove: 4, move: 8, charge: 12, run: 24 },
      effects: [
        {
          disabled: false,
          changes: [
            { key: "wda.armor.all", mode: M.ADD, value: 2 },
            { key: "system.absorption.head", mode: M.ADD, value: 3 },
            { key: "wda.armor.leftArm", mode: M.OVERRIDE, value: 10 },
            { key: "wda.init", mode: M.ADD, value: 3 },
            { key: "wda.spd", mode: M.ADD, value: 2 },
            { key: "wda.ablative", mode: M.ADD, value: 12 }
          ]
        }
      ]
    });

    applyActiveEffectsToDerived(actor, actor.system);

    assert.equal(actor.system.absorption.armorOnly.body, 8);
    assert.equal(actor.system.absorption.body, 12);
    assert.equal(actor.system.absorption.armorOnly.head, 9);
    assert.equal(actor.system.absorption.head, 13);
    assert.equal(actor.system.absorption.armorOnly.leftArm, 10);
    assert.equal(actor.system.absorption.leftArm, 14);
    assert.equal(actor.system.absorption.armorOnly.rightLeg, 6);
    assert.equal(actor.system.absorption.rightLeg, 10);

    assert.equal(actor.system.initiative, 7);

    assert.equal(actor.system.movement.spd, 6);
    assert.equal(actor.system.movement.halfMove, 6);
    assert.equal(actor.system.movement.move, 12);
    assert.equal(actor.system.movement.charge, 18);
    assert.equal(actor.system.movement.run, 36);

    assert.equal(actor.system.wda.aeAblative, 12);
    assert.equal(actor.system.wounds.ablative, 12);
  });

  it("сохраняет запрет Натиска/Бега при положении Лёжа (prone) и ограничивает штраф скорости до 0.5", () => {
    const actor = makeActor({
      conditions: { prone: true },
      movement: { halfMove: 2, move: 4, charge: 0, run: 0 },
      effects: [
        { disabled: false, changes: [{ key: "system.movement.spd", mode: M.ADD, value: "−5" }] }
      ]
    });

    applyActiveEffectsToDerived(actor, actor.system);
    assert.equal(actor.system.movement.spd, 0.5);
    assert.equal(actor.system.movement.halfMove, 0.5);
    assert.equal(actor.system.movement.move, 1);
    assert.equal(actor.system.movement.charge, 0);
    assert.equal(actor.system.movement.run, 0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. applyFrenzyDerived
// ─────────────────────────────────────────────────────────────────────────────

describe("applyFrenzyDerived", () => {
  it("применяет стандартные модификаторы Ярости (+10 WS/S/T/W, −20 BS/I/F) и обновляет absorption при росте T.b", () => {
    const actor = makeActor({
      chars: {
        ws:  { total: 45, bonus: 4 },
        bs:  { total: 35, bonus: 3 },
        s:   { total: 40, bonus: 6 },
        t:   { total: 45, bonus: 7 },
        int: { total: 35, bonus: 3 },
        wp:  { total: 40, bonus: 4 },
        fel: { total: 30, bonus: 3 }
      },
      conditions: { frenzied: true }
    });

    const active = applyFrenzyDerived(actor, actor.system);

    assert.equal(active, true);
    assert.equal(actor.system.wda.frenzyActive, true);
    assert.equal(actor.system.wda.frenzyCanParry, false);
    assert.ok(actor.system.wda.frenzyNote.length > 0);

    assert.equal(actor.system.characteristics.ws.total, 55);
    assert.equal(actor.system.characteristics.ws.bonus, 5);
    assert.equal(actor.system.characteristics.s.total, 50);
    assert.equal(actor.system.characteristics.s.bonus, 7);
    assert.equal(actor.system.characteristics.t.total, 45);
    assert.equal(actor.system.characteristics.t.bonus, 7);
    assert.equal(actor.system.characteristics.wp.total, 50);
    assert.equal(actor.system.characteristics.wp.bonus, 5);
    assert.equal(actor.system.characteristics.bs.total, 15);
    assert.equal(actor.system.characteristics.bs.bonus, 1);
    assert.equal(actor.system.characteristics.int.total, 15);
    assert.equal(actor.system.characteristics.int.bonus, 1);
    assert.equal(actor.system.characteristics.fel.total, 10);
    assert.equal(actor.system.characteristics.fel.bonus, 1);

    assert.equal(actor.system.absorption.toughnessBonus, 7);
    assert.equal(actor.system.absorption.head, 11);
    assert.equal(actor.system.absorption.body, 13);
  });

  it("с талантом Battle Rage / Боевая Ярость включает frenzyCanParry, сохраняя штраф −20 I и F (DoomBC)", () => {
    const actor = makeActor({
      chars: {
        ws:  { total: 40, bonus: 4 },
        bs:  { total: 35, bonus: 3 },
        s:   { total: 40, bonus: 4 },
        t:   { total: 40, bonus: 4 },
        int: { total: 38, bonus: 3 },
        wp:  { total: 40, bonus: 4 },
        fel: { total: 32, bonus: 3 }
      },
      conditions: { frenzied: true },
      items: [{ type: "talent", name: "Battle Rage / Боевая Ярость" }]
    });

    applyFrenzyDerived(actor, actor.system);

    assert.equal(actor.system.wda.frenzyActive, true);
    assert.equal(actor.system.wda.frenzyCanParry, true);
    assert.equal(actor.system.characteristics.ws.total, 50);
    assert.equal(actor.system.characteristics.bs.total, 15);
    assert.equal(actor.system.characteristics.int.total, 18);
    assert.equal(actor.system.characteristics.fel.total, 12);
  });

  it("ограничивает характеристики Ярости диапазоном 0..100", () => {
    const actor = makeActor({
      chars: {
        ws:  { total: 95, bonus: 11 },
        bs:  { total: 10, bonus: 1 },
        fel: { total: 5,  bonus: 0 }
      },
      conditions: { frenzied: true }
    });

    applyFrenzyDerived(actor, actor.system);

    assert.equal(actor.system.characteristics.ws.total, 100);
    assert.equal(actor.system.characteristics.ws.bonus, 12);
    assert.equal(actor.system.characteristics.bs.total, 0);
    assert.equal(actor.system.characteristics.bs.bonus, 0);
    assert.equal(actor.system.characteristics.fel.total, 0);
    assert.equal(actor.system.characteristics.fel.bonus, 0);
  });

  it("не меняет характеристики, если conditions.frenzied === false", () => {
    const actor = makeActor({ conditions: { frenzied: false } });
    const active = applyFrenzyDerived(actor, actor.system);
    assert.equal(active, false);
    assert.equal(actor.system.wda.frenzyActive, false);
    assert.equal(actor.system.characteristics.ws.total, 40);
  });

  it("resolveFrenzyState читает legacy-флаг warhammer-dbc-automation.frenzied при отсутствии нативного conditions.frenzied", () => {
    const legacyActor = makeActor({
      chars: { ws: { total: 40, bonus: 4 } },
      flags: { "warhammer-dbc-automation": { frenzied: true } }
    });
    delete legacyActor.system.conditions.frenzied;

    const active = applyFrenzyDerived(legacyActor, legacyActor.system);
    assert.equal(active, true);
    assert.equal(legacyActor.system.conditions.frenzied, true);
    assert.equal(legacyActor.system.wda.frenzyActive, true);
    assert.equal(legacyActor.system.characteristics.ws.total, 50);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. applyMovementAndAblativeDerived (Flyer, Sprint, Ablative Layers)
// ─────────────────────────────────────────────────────────────────────────────

describe("applyMovementAndAblativeDerived", () => {
  it("рассчитывает Flyer(X), Sprint и сумму слоёв аблативных ран (флаг + ActiveEffect)", () => {
    const actor = makeActor({
      movement: { halfMove: 5, move: 10, charge: 15, run: 30 },
      items: [
        { type: "trait", name: "Flyer (10) / Летун (10)" },
        { type: "talent", name: "Sprint / Спринт" }
      ],
      effects: [
        { disabled: false, changes: [{ key: "wda.ablative", mode: M.ADD, value: 8 }] }
      ],
      flags: {
        [MODULE_ID]: {
          ablativeLayers: [
            { id: "layer-1", label: "Лорика Таллакс", value: 15, max: 30, source: "armor" },
            { id: "layer-2", label: "Варп-щит", value: 7, max: 10, source: "psy" },
            null,
            { id: "layer-bad", label: "Отрицательный", value: -5, max: 0, source: "bad" }
          ]
        }
      }
    });

    const idx = buildActorAbilityIndex(actor);
    applyActiveEffectsToDerived(actor, actor.system);
    applyMovementAndAblativeDerived(actor, actor.system, idx);

    assert.deepEqual(actor.system.movement.flyer, {
      spd: 10,
      halfMove: 10,
      move: 20,
      charge: 30,
      run: 60
    });
    assert.equal(actor.system.movement.sprintRun, 60);
    assert.equal(actor.system.wda.ablativeLayers.length, 3);
    assert.equal(actor.system.wda.ablativeTotal, 30);
    assert.equal(actor.system.wounds.ablative, 30);
  });

  it("работает с Foundry-методом actor.getFlag (в т.ч. legacy warhammer-dbc-automation) и без Flyer/Sprint", () => {
    const actor = makeActor({ movement: { halfMove: 4, move: 8, charge: 12, run: 24 } });
    actor.getFlag = (scope, key) => {
      if (scope === LEGACY_MODULE_ID && key === "ablativeLayers") {
        return [{ id: "shield", label: "Костяной панцирь", value: 11, max: 11, source: "biomancy" }];
      }
      return undefined;
    };

    applyMovementAndAblativeDerived(actor, actor.system);

    assert.equal(actor.system.movement.flyer, null);
    assert.equal(actor.system.movement.sprintRun, null);
    assert.equal(actor.system.wda.ablativeTotal, 11);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. applyDerivedEnhancements — идемпотентность и устойчивость
// ─────────────────────────────────────────────────────────────────────────────

describe("applyDerivedEnhancements (идемпотентность и устойчивость)", () => {
  it("строго идемпотентен при повторных вызовах и корректно откатывает Ярость при снятии флага/состояния", () => {
    const actor = makeActor({
      chars: {
        ws: { total: 40, bonus: 4 },
        t:  { total: 45, bonus: 6 }
      },
      conditions: { frenzied: true },
      items: [
        { type: "trait", name: "Flyer (8)" },
        { type: "talent", name: "Sprint" }
      ],
      effects: [
        {
          disabled: false,
          changes: [
            { key: "wda.char.ws", mode: M.ADD, value: 5 },
            { key: "wda.char.t", mode: M.ADD, value: 5 },
            { key: "wda.armor.all", mode: M.ADD, value: 2 },
            { key: "wda.ablative", mode: M.ADD, value: 6 }
          ]
        }
      ],
      flags: {
        [MODULE_ID]: {
          ablativeLayers: [{ id: "a", label: "Броня", value: 10, max: 10, source: "armor" }]
        }
      }
    });

    applyDerivedEnhancements(actor, actor.system);
    assert.equal(actor.system.characteristics.ws.total, 55);
    assert.equal(actor.system.characteristics.t.total, 50);
    assert.equal(actor.system.characteristics.t.bonus, 7);
    assert.equal(actor.system.absorption.body, 15);
    assert.equal(actor.system.wda.ablativeTotal, 16);

    const snapshotAfterFirst = structuredClone(actor.system);

    applyDerivedEnhancements(actor, actor.system);
    applyDerivedEnhancements(actor, actor.system);
    assert.deepEqual(actor.system, snapshotAfterFirst);

    actor.system.conditions.frenzied = false;
    applyDerivedEnhancements(actor, actor.system);
    assert.equal(actor.system.characteristics.ws.total, 45);
    assert.equal(actor.system.characteristics.t.total, 50);
    assert.equal(actor.system.characteristics.t.bonus, 7);
    assert.equal(actor.system.absorption.body, 15);
    assert.equal(actor.system.wda.frenzyActive, false);
  });

  it("не падает на null, undefined, пустых и частично заполненных акторах", () => {
    assert.doesNotThrow(() => applyDerivedEnhancements(null));
    assert.doesNotThrow(() => applyDerivedEnhancements(undefined));
    assert.doesNotThrow(() => applyDerivedEnhancements({}));
    assert.doesNotThrow(() => applyDerivedEnhancements({ system: null }));
    assert.doesNotThrow(() => applyDerivedEnhancements({ system: {} }));

    const sparse = {
      name: "Sparse",
      items: [null, { type: "trait", name: "Flyer (X)" }],
      effects: [null, { disabled: false, changes: [null, { key: "wda.char.ws", value: "not-a-number" }] }],
      system: {
        characteristics: { ws: { total: 30 } },
        conditions: { frenzied: true }
      }
    };

    assert.doesNotThrow(() => applyDerivedEnhancements(sparse, sparse.system));
    assert.equal(sparse.system.characteristics.ws.total, 40);
    assert.equal(sparse.system.characteristics.ws.bonus, 4);
    assert.equal(sparse.system.movement.flyer, null);
    assert.equal(sparse.system.wda.ablativeTotal, 0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. toggleFrenzy & registerDerivedEnhancements
// ─────────────────────────────────────────────────────────────────────────────

describe("toggleFrenzy и registerDerivedEnhancements", () => {
  it("переключает Ярость через нативное system.conditions.frenzied, очищает legacy-флаг при выключении, проверяет права и экранирует имя актора", async () => {
    const updateCalls = [];
    const unsetCalls = [];
    const messages = [];

    globalThis.ChatMessage = {
      getSpeaker: ({ actor }) => ({ alias: actor.name }),
      create: async (data) => { messages.push(data); return data; }
    };

    const actor = makeActor({
      name: `<img src=x onerror="alert(1)"> Кхорнит`,
      conditions: { frenzied: false },
      flags: { [LEGACY_MODULE_ID]: { frenzied: false } },
      items: [{ type: "talent", name: "Battle Rage / Боевая Ярость" }]
    });
    actor.isOwner = true;
    actor.getFlag = (scope, key) => actor.flags?.[scope]?.[key];
    actor.unsetFlag = async (scope, key) => {
      unsetCalls.push({ scope, key });
      if (actor.flags?.[scope]) delete actor.flags[scope][key];
      return actor;
    };
    actor.update = async (patch) => {
      updateCalls.push(patch);
      if ("system.conditions.frenzied" in patch) {
        actor.system.conditions.frenzied = patch["system.conditions.frenzied"];
      }
      return actor;
    };

    const s1 = await toggleFrenzy(actor);
    assert.equal(s1, true);
    assert.equal(actor.system.conditions.frenzied, true);
    assert.equal(updateCalls.length, 1);
    assert.deepEqual(updateCalls[0], { "system.conditions.frenzied": true });
    assert.equal(messages.length, 1);
    assert.ok(!messages[0].content.includes("<img src=x"));
    assert.ok(messages[0].content.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
    assert.ok(messages[0].content.includes("Боевая Ярость"));

    // Повторный forceState = true не дублирует actor.update и чат-карточку
    const s2 = await toggleFrenzy(actor, true);
    assert.equal(s2, true);
    assert.equal(updateCalls.length, 1);
    assert.equal(messages.length, 1);

    // Не-владелец без прав активного ГМа не может переключить Ярость
    actor.isOwner = false;
    globalThis.game = { user: { id: "player-2", isGM: false } };
    const sBlocked = await toggleFrenzy(actor, false);
    assert.equal(sBlocked, true);
    assert.equal(actor.system.conditions.frenzied, true);
    assert.equal(updateCalls.length, 1);
    assert.equal(messages.length, 1);

    // Активный ГМ может выключить Ярость даже при isOwner === false; legacy-флаг очищается
    globalThis.game = { user: { id: "gm-1", isGM: true }, users: { activeGM: { id: "gm-1" } } };
    const s3 = await toggleFrenzy(actor, false);
    assert.equal(s3, false);
    assert.equal(actor.system.conditions.frenzied, false);
    assert.equal(updateCalls.length, 2);
    assert.deepEqual(updateCalls[1], { "system.conditions.frenzied": false });
    assert.ok(unsetCalls.some(c => c.scope === LEGACY_MODULE_ID && c.key === "frenzied"));
    assert.equal(messages.length, 2);
  });

  it("регистрирует провайдер через derivedCharacterMod, game.warhammerDBC или нативный registerDerivedActorProvider под id warhammer-dbc", () => {
    const calls = [];
    const mockDerivedMod = {
      registerDerivedActorProvider(id, fn) {
        calls.push({ via: "mod", id, fn });
        return () => calls.push({ unregistered: id });
      }
    };

    // 1. Переданный derivedCharacterMod (приоритетный)
    const unreg1 = registerDerivedEnhancements(mockDerivedMod);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].via, "mod");
    assert.equal(calls[0].id, MODULE_ID);
    assert.equal(calls[0].fn, applyDerivedEnhancements);
    unreg1();
    assert.equal(calls[1].unregistered, MODULE_ID);

    // 2. game.warhammerDBC.registerDerivedActorProvider (когда mod не передан)
    globalThis.game = {
      warhammerDBC: {
        registerDerivedActorProvider(id, fn) {
          calls.push({ via: "game", id, fn });
          return () => calls.push({ unregisteredGame: id });
        }
      }
    };
    const unreg2 = registerDerivedEnhancements(null);
    assert.equal(calls[2].via, "game");
    assert.equal(calls[2].id, MODULE_ID);
    assert.equal(calls[2].fn, applyDerivedEnhancements);
    unreg2();
    assert.equal(calls[3].unregisteredGame, MODULE_ID);

    // 3. Нативный fallback на module/data/derived/character.mjs
    delete globalThis.game;
    const unregNative = registerDerivedEnhancements(null);
    assert.equal(typeof unregNative, "function");
    assert.doesNotThrow(() => unregNative());
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Проверка констант
// ─────────────────────────────────────────────────────────────────────────────

describe("экспортируемые константы", () => {
  it("содержит все 6 локаций попадания и корректные режимы Foundry CONST.ACTIVE_EFFECT_MODES", () => {
    assert.deepEqual([...HIT_LOCATIONS], ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]);
    assert.equal(DEFAULT_AE_MODES.MULTIPLY, 1);
    assert.equal(DEFAULT_AE_MODES.ADD, 2);
    assert.equal(DEFAULT_AE_MODES.DOWNGRADE, 3);
    assert.equal(DEFAULT_AE_MODES.UPGRADE, 4);
    assert.equal(DEFAULT_AE_MODES.OVERRIDE, 5);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. Продвинутые краевые случаи и нативная интеграция с prepareCharacterData
// ─────────────────────────────────────────────────────────────────────────────

describe("продвинутые краевые случаи и интеграция с warhammer-dbc", () => {
  it("учитывает priority, CONST.ACTIVE_EFFECT_MODES, system.characteristics.<k>.bonus и отрицательную броню без съедания T.b", () => {
    globalThis.CONST = {
      ACTIVE_EFFECT_MODES: { CUSTOM: 0, MULTIPLY: 1, ADD: 2, DOWNGRADE: 3, UPGRADE: 4, OVERRIDE: 5 }
    };

    const actor = makeActor({
      armorMaxAg: "",
      chars: {
        ws: { total: 30, bonus: 3 },
        ag: { total: 40, bonus: 4 },
        t:  { total: 40, bonus: 4 }
      },
      armorOnly: { head: 4, body: 8, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2 },
      effects: [
        {
          disabled: false,
          changes: [
            { key: "wda.char.ws", mode: M.OVERRIDE, value: 50, priority: 5 },
            { key: "wda.char.ws", mode: M.ADD, value: 10 },
            { key: "wda.char.ag", mode: M.ADD, value: 15 },
            { key: "system.characteristics.t.bonus", mode: M.ADD, value: 2 },
            { key: "wda.armor.leftArm", mode: M.ADD, value: -10 },
            { key: "wda.armor.all", mode: M.UPGRADE, value: 6 }
          ]
        }
      ]
    });

    applyActiveEffectsToDerived(actor, actor.system);

    assert.equal(actor.system.characteristics.ws.total, 60);
    assert.equal(actor.system.characteristics.ag.total, 55);
    assert.equal(actor.system.characteristics.t.bonus, 6);
    assert.equal(actor.system.absorption.toughnessBonus, 6);
    assert.equal(actor.system.absorption.armorOnly.leftArm, 6);
    assert.equal(actor.system.absorption.leftArm, 12);
    assert.equal(actor.system.absorption.armorOnly.head, 6);
    assert.equal(actor.system.absorption.head, 12);
    assert.equal(actor.system.absorption.armorOnly.body, 8);
    assert.equal(actor.system.absorption.body, 14);
  });

  it("поддерживает armorMaxAg === 0 и обездвиживание (wda.spd OVERRIDE 0)", () => {
    const actor = makeActor({
      armorMaxAg: 0,
      chars: { ag: { total: 40, bonus: 4 } },
      movement: { halfMove: 4, move: 8, charge: 12, run: 24 },
      effects: [
        {
          disabled: false,
          changes: [
            { key: "wda.char.ag", mode: M.ADD, value: 10 },
            { key: "wda.spd", mode: M.OVERRIDE, value: 0 }
          ]
        }
      ]
    });

    applyActiveEffectsToDerived(actor, actor.system);

    assert.equal(actor.system.characteristics.ag.total, 0);
    assert.equal(actor.system.characteristics.ag.bonus, 0);
    assert.equal(actor.system.movement.spd, 0);
    assert.equal(actor.system.movement.halfMove, 0);
    assert.equal(actor.system.movement.move, 0);
    assert.equal(actor.system.movement.charge, 0);
    assert.equal(actor.system.movement.run, 0);
  });

  it("раздельные шаги идемпотентны сами по себе и корректно складываются последовательно", () => {
    const actor = makeActor({
      chars: { ws: { total: 40, bonus: 4 } },
      conditions: { frenzied: true },
      effects: [
        {
          disabled: false,
          changes: [
            { key: "wda.char.ws", mode: M.ADD, value: 5 },
            { key: "wda.ablative", mode: M.ADD, value: 7 }
          ]
        }
      ],
      flags: {
        [MODULE_ID]: {
          ablativeLayers: [{ id: "l1", label: "Щит", value: 10, max: 10, source: "gear" }]
        }
      }
    });

    applyActiveEffectsToDerived(actor, actor.system);
    applyActiveEffectsToDerived(actor, actor.system);
    assert.equal(actor.system.characteristics.ws.total, 45);

    applyFrenzyDerived(actor, actor.system);
    applyFrenzyDerived(actor, actor.system);
    assert.equal(actor.system.characteristics.ws.total, 55);

    delete actor.system.wda.aeAblative;
    applyMovementAndAblativeDerived(actor, actor.system);
    applyMovementAndAblativeDerived(actor, actor.system);
    assert.equal(actor.system.wda.ablativeTotal, 17);
  });

  it("нативно интегрируется с prepareCharacterData системы warhammer-dbc", () => {
    assert.equal(typeof derivedCharacterMod.prepareCharacterData, "function");
    assert.equal(typeof derivedCharacterMod.registerDerivedActorProvider, "function");

    const unregister = registerDerivedEnhancements(derivedCharacterMod);
    try {
      const actor = {
        id: "real-char-1",
        name: "Интеграционный Десантник",
        type: "character",
        items: [
          { id: "arm-1", type: "armor", name: "Силовая Броня", system: { equipped: true, armorType: "power", maxAgility: 50, head: 8, body: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8 } },
          { type: "armorMod", name: "Авточувства", system: { installedOn: "arm-1", category: "powerSystem" } },
          { type: "trait", name: "Flyer (10) / Летун (10)", system: { rating: 10 } },
          { type: "talent", name: "Sprint / Спринт" }
        ],
        effects: [
          {
            disabled: false,
            changes: [
              { key: "wda.char.t", mode: M.ADD, value: 10 },
              { key: "wda.char.ag", mode: M.ADD, value: 20 },
              { key: "wda.armor.all", mode: M.ADD, value: 2 },
              { key: "wda.ablative", mode: M.ADD, value: 5 }
            ]
          }
        ],
        flags: {
          [MODULE_ID]: {
            ablativeLayers: [{ id: "shield", label: "Аблатив", value: 10, max: 10, source: "armor" }]
          }
        },
        system: {
          race: "astartes",
          alignment: "loyalist",
          conditions: { frenzied: true },
          wounds: { value: 20, max: 20, critical: 0 },
          characteristics: {
            ws:  { base: 40, advance: 0, supernatural: 0, improvement: "none", total: 0, bonus: 0 },
            bs:  { base: 40, advance: 0, supernatural: 0, improvement: "none", total: 0, bonus: 0 },
            s:   { base: 40, advance: 0, supernatural: 4, improvement: "none", total: 0, bonus: 0 },
            t:   { base: 40, advance: 0, supernatural: 4, improvement: "none", total: 0, bonus: 0 },
            ag:  { base: 40, advance: 0, supernatural: 0, improvement: "none", total: 0, bonus: 0 },
            int: { base: 35, advance: 0, supernatural: 0, improvement: "none", total: 0, bonus: 0 },
            per: { base: 35, advance: 0, supernatural: 0, improvement: "none", total: 0, bonus: 0 },
            wp:  { base: 40, advance: 0, supernatural: 0, improvement: "none", total: 0, bonus: 0 },
            fel: { base: 30, advance: 0, supernatural: 0, improvement: "none", total: 0, bonus: 0 },
            inf: { base: 30, advance: 0, supernatural: 0, improvement: "none", total: 0, bonus: 0 }
          }
        }
      };

      derivedCharacterMod.prepareCharacterData(actor, actor.system);
      assert.equal(actor.system.characteristics.t.total, 50);
      assert.equal(actor.system.characteristics.t.bonus, 9);
      assert.equal(actor.system.characteristics.ag.total, 50);
      assert.equal(actor.system.absorption.body, 21);
      assert.equal(actor._wdaIndex.hasDarkSight, true);
      assert.equal(actor.system.movement.flyer.run, 60);
      assert.equal(actor.system.wda.ablativeTotal, 15);

      actor.system.characteristics.t.base = 50;
      derivedCharacterMod.prepareCharacterData(actor, actor.system);
      assert.equal(actor.system.characteristics.t.total, 60);
      assert.equal(actor.system.characteristics.t.bonus, 10);
      assert.equal(actor.system.absorption.body, 22);
    } finally {
      unregister();
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 10. Регрессионные тесты QA-аудита (CRITICAL #1 и HIGH #7)
// ─────────────────────────────────────────────────────────────────────────────

describe("регрессионные тесты QA-аудита (Frenzy SchemaField/legacy, spd double-apply, зависимые поля)", () => {
  it("CRITICAL #1: Ярость гидратируется из флага warhammer-dbc / legacy warhammer-dbc-automation, если SchemaField сбросил conditions.frenzied", async () => {
    const actor = makeActor({
      chars: { ws: { total: 40, bonus: 4 }, t: { total: 40, bonus: 4 }, wp: { total: 40, bonus: 4 } },
      conditions: { prone: false },
      flags: { [LEGACY_MODULE_ID]: { frenzied: true } }
    });
    delete actor.system.conditions.frenzied;
    actor.isOwner = true;

    const simulateSchemaReinit = () => {
      actor.system.conditions = { bleeding: false, prone: false, stunned: false };
      actor.system.characteristics.ws = { total: 40, bonus: 4 };
      actor.system.characteristics.t = { total: 40, bonus: 4 };
      actor.system.characteristics.wp = { total: 40, bonus: 4 };
      actor.system.absorption = {
        head: 8, body: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8,
        toughnessBonus: 4,
        armorOnly: { head: 4, body: 6, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 }
      };
    };

    // Схема переинициализирует актора и сносит conditions.frenzied
    simulateSchemaReinit();
    assert.equal("frenzied" in actor.system.conditions, false);

    // Derived-провайдер читает legacy-флаг warhammer-dbc-automation.frenzied, гидратирует system.conditions.frenzied = true
    applyDerivedEnhancements(actor, actor.system);
    assert.equal(actor.system.conditions.frenzied, true);
    assert.equal(actor.system.wda.frenzyActive, true);
    assert.equal(actor.system.characteristics.ws.total, 50);
    assert.equal(actor.system.characteristics.t.total, 40);
    assert.equal(actor.system.absorption.body, 10);

    // Нативное toggleFrenzy(false) снимает Ярость в system.conditions.frenzied И очищает legacy-флаг
    await toggleFrenzy(actor, false);
    assert.equal(actor.system.conditions.frenzied, false);
    assert.equal(getFlag(actor, "frenzied"), undefined);
    simulateSchemaReinit();
    applyDerivedEnhancements(actor, actor.system);
    assert.equal(actor.system.conditions.frenzied, false);
    assert.equal(actor.system.wda.frenzyActive, false);
    assert.equal(actor.system.characteristics.ws.total, 40);
    assert.equal(actor.system.absorption.body, 10);
  });

  it("CRITICAL #1 (legacy _source): читает _source.system.conditions.frenzied, если флаг модуля ещё не задан", async () => {
    const actor = makeActor({
      chars: { ws: { total: 40, bonus: 4 } },
      conditions: { prone: false }
    });
    delete actor.system.conditions.frenzied;
    actor._source = { system: { conditions: { frenzied: true } } };

    applyDerivedEnhancements(actor, actor.system);
    assert.equal(actor.system.conditions.frenzied, true);
    assert.equal(actor.system.wda.frenzyActive, true);
    assert.equal(actor.system.characteristics.ws.total, 50);

    // Имитация actor.update в Foundry: обновляет и system, и _source
    actor.update = async (patch) => {
      if ("system.conditions.frenzied" in patch) {
        actor.system.conditions.frenzied = patch["system.conditions.frenzied"];
        actor._source.system.conditions.frenzied = patch["system.conditions.frenzied"];
      }
      return actor;
    };
    await toggleFrenzy(actor, false);
    applyDerivedEnhancements(actor, actor.system);
    assert.equal(actor.system.conditions.frenzied, false);
    assert.equal(actor.system.wda.frenzyActive, false);
    assert.equal(actor.system.characteristics.ws.total, 40);
  });

  it("HIGH #7 (spd): не применяет system.movement.spd дважды при наличии Foundry actor.overrides", () => {
    const actor = makeActor({
      movement: { spd: 2, halfMove: 4, move: 8, charge: 12, run: 24 },
      effects: [
        {
          disabled: false,
          changes: [{ key: "system.movement.spd", mode: M.ADD, value: 2 }]
        }
      ]
    });
    actor.overrides = { "system.movement.spd": 2 };

    applyDerivedEnhancements(actor, actor.system);

    assert.equal(actor.system.movement.spd, 6);
    assert.equal(actor.system.movement.halfMove, 6);
    assert.equal(actor.system.movement.move, 12);
    assert.equal(actor.system.movement.charge, 18);
    assert.equal(actor.system.movement.run, 36);

    applyDerivedEnhancements(actor, actor.system);
    assert.equal(actor.system.movement.spd, 6);
    assert.equal(actor.system.movement.run, 36);

    const zeroActor = makeActor({
      movement: { spd: 2, halfMove: 0, move: 0, charge: 0, run: 0 },
      effects: [{ disabled: false, changes: [{ key: "system.movement.spd", mode: M.ADD, value: 2 }] }]
    });
    zeroActor.overrides = { "system.movement.spd": 2 };
    applyActiveEffectsToDerived(zeroActor, zeroActor.system);
    assert.equal(zeroActor.system.movement.spd, 2);
    assert.equal(zeroActor.system.movement.halfMove, 2);
  });

  it("HIGH #7 (Frenzy + Armor AE): обновляет skills (parry/logic/groupSkills), fatigue.max (вкл. Mental Fortitude) и подкарты absorption (noSoft/noConductive/noShield/rear)", () => {
    const subBase = () => ({ head: 4, body: 6, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 });
    const actor = makeActor({
      chars: {
        ws:  { total: 40, bonus: 4 },
        s:   { total: 40, bonus: 4 },
        t:   { total: 40, bonus: 4 },
        int: { total: 40, bonus: 4 },
        wp:  { total: 40, bonus: 4 },
        fel: { total: 30, bonus: 3 }
      },
      flags: { [MODULE_ID]: { frenzied: true } },
      items: [{ type: "talent", name: "Mental Fortitude / Ментальная Стойкость" }],
      effects: [
        {
          disabled: false,
          changes: [
            { key: "wda.armor.all", mode: M.ADD, value: 2 },
            { key: "wda.armor.body", mode: M.ADD, value: 3 }
          ]
        }
      ],
      system: {
        skills: {
          parry:      { rank: "trained", total: 55 },
          athletics:  { rank: "knows",   total: 40 },
          intimidate: { rank: "knows",   total: 40 },
          logic:      { rank: "knows",   total: 40 },
          charm:      { rank: "knows",   total: 30 }
        },
        groupSkills: {
          commonLore: [
            { name: "Война", rank: "knows", total: 40 },
            { name: "Ритуалы", char: "wp", rank: "knows", total: 40 }
          ]
        },
        fatigue: { value: 0, max: 12 }
      }
    });
    actor.system.absorption.noSoft = { head: 2, body: 4, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2 };
    actor.system.absorption.noConductive = subBase();
    actor.system.absorption.noShield = { head: 4, body: 6, leftArm: 2, rightArm: 4, leftLeg: 4, rightLeg: 4 };
    actor.system.absorption.rear = { head: 4, body: 3, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 };

    applyDerivedEnhancements(actor, actor.system);

    assert.equal(actor.system.skills.parry.total, 65);
    assert.equal(actor.system.skills.athletics.total, 50);
    assert.equal(actor.system.skills.intimidate.total, 50);
    assert.equal(actor.system.skills.logic.total, 20);
    assert.equal(actor.system.skills.charm.total, 10);
    assert.equal(actor.system.groupSkills.commonLore[0].total, 20);
    assert.equal(actor.system.groupSkills.commonLore[1].total, 50);

    assert.equal(actor.system.fatigue.max, 14);

    assert.equal(actor.system.absorption.noSoft.head, 4);
    assert.equal(actor.system.absorption.noSoft.body, 9);
    assert.equal(actor.system.absorption.noConductive.body, 11);
    assert.equal(actor.system.absorption.noShield.leftArm, 4);
    assert.equal(actor.system.absorption.rear.body, 8);
    assert.equal(actor.system.absorption.body, 15);

    const snap = structuredClone(actor.system);
    applyDerivedEnhancements(actor, actor.system);
    applyDerivedEnhancements(actor, actor.system);
    assert.deepEqual(actor.system, snap);

    actor.flags[MODULE_ID].frenzied = false;
    actor.system.conditions.frenzied = false;
    applyDerivedEnhancements(actor, actor.system);
    assert.equal(actor.system.skills.parry.total, 55);
    assert.equal(actor.system.skills.logic.total, 40);
    assert.equal(actor.system.groupSkills.commonLore[0].total, 40);
    assert.equal(actor.system.fatigue.max, 12);
    assert.equal(actor.system.absorption.noSoft.body, 9);
    assert.equal(actor.system.absorption.body, 15);
  });

  it("HIGH #7 (Ag AE): +10 Ag обновляет dodge/stealth/operate, initiative и movement ДО явных wda.init/wda.spd", () => {
    const actor = makeActor({
      chars: { ag: { total: 40, bonus: 4 } },
      initiative: 4,
      movement: { halfMove: 4, move: 8, charge: 12, run: 24 },
      items: [{ type: "talent", name: "Sprint / Спринт" }],
      effects: [
        {
          disabled: false,
          changes: [
            { key: "wda.char.ag", mode: M.ADD, value: 10 },
            { key: "wda.init", mode: M.ADD, value: 2 },
            { key: "wda.spd", mode: M.ADD, value: 1 }
          ]
        }
      ],
      system: {
        skills: {
          dodge:   { rank: "knows",   total: 40 },
          stealth: { rank: "trained", total: 50 }
        },
        groupSkills: {
          operate: [{ name: "Поверхность", rank: "knows", total: 40 }]
        }
      }
    });

    applyDerivedEnhancements(actor, actor.system);

    assert.equal(actor.system.characteristics.ag.total, 50);
    assert.equal(actor.system.characteristics.ag.bonus, 5);
    assert.equal(actor.system.skills.dodge.total, 50);
    assert.equal(actor.system.skills.stealth.total, 60);
    assert.equal(actor.system.groupSkills.operate[0].total, 50);
    assert.equal(actor.system.initiative, 7);
    assert.equal(actor.system.movement.spd, 6);
    assert.equal(actor.system.movement.halfMove, 6);
    assert.equal(actor.system.movement.move, 12);
    assert.equal(actor.system.movement.charge, 18);
    assert.equal(actor.system.movement.run, 36);
    assert.equal(actor.system.movement.sprintRun, 72);

    const snap = structuredClone(actor.system);
    applyDerivedEnhancements(actor, actor.system);
    assert.deepEqual(actor.system, snap);
  });
});
