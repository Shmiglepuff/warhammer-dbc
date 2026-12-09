// tests/deep-audit-v066.test.mjs
// Регрессионные тесты v0.6.6:
//  1) Полный ремонт трюма корабля, бортового склада, производных статов, узлов, боя, ангара и HUD;
//  2) Панель механических баффов и диспетчер ActiveEffects персонажа (Character / Daemon / DemonPrince).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { cargoRarity, isShipNodeDown, crewRatingSkill } from "../module/constants/ship.mjs";
import { parseShipProps, SHIP_EQUIPMENT } from "../module/constants/ship-components.mjs";
import { prepareShipData } from "../module/data/derived/ship.mjs";
import { buildShipContext } from "../module/sheets/ship/context.mjs";
import { buildBlueprint } from "../module/sheets/ship-blueprint.mjs";
import { KIND_LABELS } from "../module/sheets/ship/constants.mjs";
import { shipHudData } from "../module/apps/ship-hud.mjs";
import { buildItemHeader, QUALITY_ITEM_TYPES } from "../module/sheets/item/header-chrome.mjs";
import {
  describeAeChange,
  describeActiveEffect,
  applyActiveBuffsContext
} from "../module/sheets/helpers/active-buffs.mjs";
import { HOT_TEMPLATES, DEFERRED_TEMPLATES, ACTOR_TAB_SUBTEMPLATES } from "../module/helpers/template-loader.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function makeItemsCollection(arr) {
  const list = arr.map((x, idx) => ({ id: x.id || `it_${idx}`, ...x }));
  list.get = (id) => list.find(i => i.id === id) || null;
  list.contents = list;
  return list;
}

// ── 1. Ship Cargo Hold & Rarities ───────────────────────────────────────────

test("v0.6.6 cargoRarity: ручная R, переменная R (SHIP_EQUIPMENT) и авторасчёт с модификаторами", () => {
  // Ручная редкость всегда приоритетна.
  const rManual = cargoRarity({ cargoType: "minerals", quality: "best", xenos: true, rarity: 5, rarityManual: true });
  assert.equal(rManual.value, 5);
  assert.equal(rManual.known, true);
  assert.equal(rManual.manual, true);

  // Авторасчёт для типа с диапазоном: minerals rMin=-2, rMax=0 → mid=-1; good (+1) + xenos (+1) + astartes (+1) = 2.
  const rAuto = cargoRarity({ cargoType: "minerals", quality: "good", xenos: true, astartes: true, rarity: 99, rarityManual: false });
  assert.equal(rAuto.value, 2);
  assert.equal(rAuto.known, true);
  assert.equal(rAuto.manual, false);

  // Переменная редкость (equipment / weaponry): не зануляет явную редкость из каталога.
  const rVar = cargoRarity({ cargoType: "equipment", quality: "common", rarity: 4, rarityManual: false });
  assert.equal(rVar.value, 4);
  assert.equal(rVar.known, true);

  // Все 16 записей SHIP_EQUIPMENT имеют rarityManual: true и не сбрасываются в 0.
  assert.ok(SHIP_EQUIPMENT.length >= 16);
  for (const eq of SHIP_EQUIPMENT) {
    assert.equal(eq.system.rarityManual, true, `${eq.name} должен иметь rarityManual: true`);
    const rr = cargoRarity(eq.system);
    assert.equal(rr.value, eq.system.rarity, `${eq.name} должен сохранять R=${eq.system.rarity}`);
  }
});

// ── 2. Ship Node States, Crew Rating & Derived Math ─────────────────────────

test("v0.6.6 isShipNodeDown и crewRatingSkill: единая логика статусов и выучки экипажа", () => {
  assert.equal(isShipNodeDown({ damaged: false, status: "intact" }), false);
  // Разгерметизация по правилам не отключает узел (работает в пустотных костюмах).
  assert.equal(isShipNodeDown({ damaged: false, status: "depressurized" }), false);
  assert.equal(isShipNodeDown({ damaged: true, status: "intact" }), true);
  assert.equal(isShipNodeDown({ damaged: false, status: "damaged" }), true);
  assert.equal(isShipNodeDown({ damaged: false, status: "unpowered" }), true);
  assert.equal(isShipNodeDown({ damaged: false, status: "fire" }), true);
  assert.equal(isShipNodeDown({ damaged: false, status: "destroyed" }), true);

  assert.equal(crewRatingSkill("Неумелый"), 20);
  assert.equal(crewRatingSkill("Умелый"), 30);
  assert.equal(crewRatingSkill("Искусный"), 40);
  assert.equal(crewRatingSkill("Ветераны"), 50);
  assert.equal(crewRatingSkill("Отборный"), 60);
  assert.equal(crewRatingSkill(""), 30);
  assert.equal(crewRatingSkill(45), 45);
});

test("v0.6.6 prepareShipData: Travel Supplies (+X / корпус), повреждённые трюмы, штрафы экипажа, без корпуса", () => {
  // 1) Корабль без корпуса не считается полуразрушенным, а при грузе > 0 шкала LC = 100%.
  const bare = {
    type: "ship",
    system: { spMax: 30, hullIntegrity: { value: 0 }, crew: { population: 100, morale: 100 }, passengersAboard: 2 },
    items: makeItemsCollection([{ type: "cargo", name: "Груз", system: { lc: 3, quantity: 2 } }])
  };
  prepareShipData(bare);
  assert.equal(bare.system.derived.crippled, false);
  assert.equal(bare.system.derived.lc.pct, 100);
  assert.equal(bare.system.derived.pc.pct, 100);

  // 2) Travel Supplies (+X) на доп. узлах ПРИБАВЛЯЮТСЯ к базе 6 (а не уменьшают максимум до 1/2/3!).
  const { shipProps: fishProps } = parseShipProps("High Spirit (1), Travel Supplies (+1)");
  const { shipProps: hydroProps } = parseShipProps("High Spirit (1), Travel Supplies (+3)");
  const { shipProps: armagProps } = parseShipProps("Travel Supplies (3)");
  assert.equal(fishProps.find(p => p.key === "travelSupplies")?.additive, true);

  const ship1 = {
    type: "ship",
    system: { spMax: 60, hullIntegrity: { value: 40 }, crew: { population: 100, morale: 100 } },
    items: makeItemsCollection([
      { type: "component", name: "Крейсер", system: { kind: "hull", sp: 30, hull: { spaceMax: 50, powerGen: 50, hullIntegrity: 60 }, chars: { speed: 6, manoeuvrability: 10, detection: 10, armour: 18, turretRating: 2 } } },
      { type: "component", name: "Рыбная ферма", system: { kind: "supplemental", power: 2, space: 2, sp: 1, shipProps: fishProps } },
      { type: "component", name: "Гидропоника", system: { kind: "supplemental", power: 5, space: 4, sp: 3, shipProps: hydroProps } },
      // Старый формат (без additive флага) для существующих миров тоже должен прибавлять.
      { type: "component", name: "Загоны скота (legacy)", system: { kind: "supplemental", power: 1, space: 2, sp: 1, shipProps: [{ key: "travelSupplies", rating: 2 }] } },
      // Повреждённый трюм НЕ даёт +LC/+PC, а разгерметизированный — даёт.
      { type: "component", name: "Сломанный трюм", system: { kind: "hold", status: "damaged", lcBonus: 20, pcBonus: 5 } },
      { type: "component", name: "Разгерм. отсек", system: { kind: "hold", status: "depressurized", lcBonus: 10, pcBonus: 2 } }
    ])
  };
  prepareShipData(ship1);
  assert.equal(ship1.system.derived.supplies.max, 6 + 1 + 3 + 2); // 12 мес.
  assert.equal(ship1.system.derived.lc.bonus, 10);
  assert.equal(ship1.system.derived.pc.bonus, 2);

  // Корпус Армагеддон (Travel Supplies 3) + Рыбная ферма (+1) = 4 мес.
  const shipArmag = {
    type: "ship",
    system: { spMax: 80, hullIntegrity: { value: 50 }, crew: { population: 35, morale: 38 } },
    items: makeItemsCollection([
      { type: "component", name: "Армагеддон", system: { kind: "hull", sp: 60, shipProps: armagProps, hull: { spaceMax: 73, powerGen: 70, hullIntegrity: 70 }, chars: { speed: 5, manoeuvrability: 10, detection: 10, armour: 20, turretRating: 2 } } },
      { type: "component", name: "Рыбная ферма", system: { kind: "supplemental", power: 2, space: 2, sp: 1, shipProps: fishProps } }
    ])
  };
  prepareShipData(shipArmag);
  assert.equal(shipArmag.system.derived.supplies.max, 4);
  // Штрафы экипажа: CM=38 (≤40 → BS −10, Command −15, MN −10), CP=35 (≤40 → Command −5, ≤50 → MN −10).
  assert.equal(shipArmag.system.derived.penalties.bs, -10);
  assert.equal(shipArmag.system.derived.penalties.command, -20);
  assert.equal(shipArmag.system.derived.chars.manoeuvrability, 10 - 10 - 10);
});

// ── 3. Ship Context, Onboard Stash, Blueprint & Ship HUD ────────────────────

test("v0.6.6 buildShipContext, buildBlueprint и shipHudData: бортовой склад, ангары, clampQuality и статусы", () => {
  const actor = {
    id: "ship1",
    name: "Вольный Рейдер",
    img: "icons/svg/anchor.svg",
    type: "ship",
    isOwner: true,
    getFlag: () => true,
    system: {
      shipType: "frigate",
      spMax: 50,
      hullIntegrity: { value: 30 },
      crew: { population: 90, morale: 85, moraleMax: 100, rating: "Ветераны" },
      supplies: { value: "" },
      defilement: 0,
      officers: [{ id: "o1", title: "Капитан", uuid: "" }],
      distortions: []
    },
    items: makeItemsCollection([
      { id: "h1", type: "component", name: "Меч", system: { kind: "hull", sp: 30, hull: { spaceMax: 40, powerGen: 45, hullIntegrity: 35, weaponCapacity: "Н1, НП1" }, chars: { speed: 7, manoeuvrability: 20, detection: 15, armour: 18, turretRating: 1 } } },
      // Best.Q узел с power=0, space=1: clampQuality не должен опускать power в -1 или space в 0!
      { id: "c1", type: "component", name: "Огненный узел", system: { kind: "augur", power: 0, space: 1, sp: 2, quality: "best", qualityPicks: ["power", "space"], status: "fire", damaged: false, shipProps: [{ key: "crowded", rating: 2 }] } },
      // Личный предмет, брошенный в трюм корабля → должен появиться в onboardStash!
      { id: "w1", type: "weapon", name: "Болтер Астартес", img: "icons/svg/sword.svg", system: { quantity: 2, weight: 7, quality: "good", description: "<p>Тяжёлый болтер</p>" } },
      // Малое судно без ангара → тоже видно в onboardStash с флагом noHangar!
      { id: "sc1", type: "smallCraft", name: "Шаттл Аквила", img: "icons/svg/shuttle.svg", system: { qty: 1, craftKind: "support" } },
      // Груз в спецотсеке с ручной редкостью.
      { id: "cg1", type: "cargo", name: "Боеголовка: Мельта", img: "icons/svg/chest.svg", system: { cargoType: "ammo", lc: 1, quantity: 3, quality: "common", rarity: 3, rarityManual: true, inHold: true, shipSupply: false } }
    ])
  };
  prepareShipData(actor);

  const sheet = { actor, isEditable: true, _bpSel: { t: "node", id: "c1" } };
  const ctx = buildShipContext(sheet, {});
  assert.equal(ctx.onboardStash.count, 2);
  assert.equal(ctx.onboardStash.weight, 14);
  assert.ok(ctx.onboardStash.items.some(i => i.id === "w1" && i.typeLabel === "Оружие" && i.quantity === 2));
  assert.ok(ctx.onboardStash.items.some(i => i.id === "sc1" && i.noHangar === true));
  assert.equal(ctx.cargoGroups.length, 1);
  assert.equal(ctx.cargoGroups[0].items[0].rarityDisplay, "3");
  assert.equal(ctx.cargoGroups[0].items[0].inHold, true);
  assert.equal(ctx.bridge.downNodes[0]?.state, "пожар");

  const bp = buildBlueprint(actor, KIND_LABELS, { t: "node", id: "c1" }, ctx.shx.arcs);
  assert.equal(bp.insp.power, 0);
  assert.equal(bp.insp.space, 1);
  assert.equal(bp.insp.damaged, true);

  const hud = shipHudData(actor);
  assert.equal(hud.nodesDown, 1);
  assert.equal(hud.supplies.value, 6);
});

// ── 4. Ship Item Sheets & Header Chrome ─────────────────────────────────────

test("v0.6.6 Item Header Chrome и шаблоны cargo/component/small-craft/tab-cargo", () => {
  globalThis.game = { i18n: { localize: (k) => k } };
  assert.equal(QUALITY_ITEM_TYPES.has("cargo"), true);
  assert.equal(QUALITY_ITEM_TYPES.has("component"), true);

  const cargoHeader = buildItemHeader({
    type: "cargo",
    name: "Плазма",
    system: { cargoType: "plasma", lc: 2, quantity: 3, quality: "good", rarity: 4, rarityManual: true, price: 10 }
  });
  assert.ok(cargoHeader.ixSummary.some(s => s.k === "LC" && s.v === "6"));
  assert.ok(cargoHeader.ixSummary.some(s => s.k === "R" && s.v === "4"));

  const compHeader = buildItemHeader({
    type: "component",
    name: "Щиты",
    system: { kind: "voidShield", power: 5, space: 2, sp: 2, status: "fire" }
  });
  assert.ok(compHeader.ixSummary.some(s => s.k === "Сост." && s.v === "Не работает"));

  const cargoTpl = fs.readFileSync(path.join(ROOT, "templates/item/parts/cargo.hbs"), "utf8");
  for (const field of ["system.price", "system.origin", "system.consignee", "system.rarityManual", "system.shipSupply", "system.inHold", "system.xenos", "system.astartes"]) {
    assert.ok(cargoTpl.includes(field), `cargo.hbs должен содержать поле ${field}`);
  }
  const compTpl = fs.readFileSync(path.join(ROOT, "templates/item/parts/component.hbs"), "utf8");
  assert.ok(compTpl.includes("system.modChar") && compTpl.includes("system.modValue"));

  const craftTpl = fs.readFileSync(path.join(ROOT, "templates/item/parts/small-craft.hbs"), "utf8");
  for (const field of ["system.qty", "system.state", "system.strength", "system.turnsOut", "system.rarity"]) {
    assert.ok(craftTpl.includes(field), `small-craft.hbs должен содержать поле ${field}`);
  }

  const shipCargoTpl = fs.readFileSync(path.join(ROOT, "templates/actor/ship/tab-cargo.hbs"), "utf8");
  for (const cls of ["ship-library-cargo", "ship-create-stash", "stash-row", "stash-transfer", "stash-delete"]) {
    assert.ok(shipCargoTpl.includes(cls), `tab-cargo.hbs должен содержать ${cls}`);
  }
});

// ── 5. Character Mechanical Buffs & ActiveEffects Manager ───────────────────

test("v0.6.6 Character Mechanical Buffs: описание изменений, сбор AE (вкл/откл/предметы), состояний и пассивок", () => {
  assert.equal(describeAeChange({ key: "system.characteristics.ws.total", mode: 2, value: "10" }), "WS +10");
  assert.equal(describeAeChange({ key: "system.characteristics.ws.mod", mode: 2, value: "10" }), "WS +10");
  assert.equal(describeAeChange({ key: "wda.char.bs", mode: 2, value: "-10" }), "BS −10");
  assert.equal(describeAeChange({ key: "wda.unnatural.s", mode: 2, value: "2" }), "Неест. S +2");
  assert.equal(describeAeChange({ key: "wda.armor.all", mode: 2, value: "2" }), "AP все +2");
  assert.equal(describeAeChange({ key: "system.absorption.body", mode: 2, value: "3" }), "AP Корпус +3");
  assert.equal(describeAeChange({ key: "wda.reactions", mode: 2, value: "1" }), "Реакции +1");

  const mkEff = (o) => ({
    id: o.id,
    uuid: o.uuid || `Actor.pc1.ActiveEffect.${o.id}`,
    name: o.name,
    img: o.img || "icons/svg/aura.svg",
    disabled: !!o.disabled,
    isSuppressed: !!o.isSuppressed,
    transfer: !!o.transfer,
    parent: o.parent,
    statuses: new Set(o.statuses || []),
    changes: o.changes || [],
    duration: o.duration || {},
    description: o.description || "",
    flags: o.flags ? { "warhammer-dbc": o.flags } : {},
    getFlag: (ns, k) => (ns === "warhammer-dbc" ? o.flags?.[k] : undefined)
  });

  const actor = {
    id: "pc1",
    name: "Инквизитор",
    type: "character",
    effects: [],
    items: [],
    allApplicableEffects() { return [...this.effects]; }
  };

  // 1) Активный AE на актёре + 2) отключённый AE + 3) чистый статус (должен отфильтроваться) + 4) psyEffect AE.
  const efActive = mkEff({ id: "ae1", name: "Боевой экстаз", parent: actor, changes: [{ key: "wda.char.ws", mode: 2, value: "15" }], duration: { rounds: 3 } });
  const efDisabled = mkEff({ id: "ae2", name: "Снятый бафф", parent: actor, disabled: true, changes: [{ key: "system.characteristics.s.total", mode: 2, value: "10" }] });
  const efPureStatus = mkEff({ id: "st1", name: "Оглушён", parent: actor, statuses: ["stunned"], changes: [] });
  const efPsy = mkEff({
    id: "psy1",
    name: "Предвидение",
    parent: actor,
    flags: { psyEffect: { testMods: [{ label: "Уклонение", target: "dodge", mod: 20 }], forceFieldRating: 45, phenomenaMod: -10 } }
  });
  actor.effects = [efActive, efDisabled, efPureStatus, efPsy];

  // Вложенный предмет с отключённым transfer-эффектом — ДОЛЖЕН попасть в список, чтобы игрок мог включить обратно!
  const itemWithDisabledAe = {
    id: "it_gear",
    documentName: "Item",
    name: "Розарий",
    type: "gear",
    img: "icons/svg/item-bag.svg",
    system: { equipped: true, bonuses: [{ skill: "dodge", value: 10 }] },
    effects: []
  };
  const efItemDisabled = mkEff({
    id: "iae1",
    uuid: "Actor.pc1.Item.it_gear.ActiveEffect.iae1",
    name: "Благословение Розария",
    parent: itemWithDisabledAe,
    transfer: true,
    disabled: true,
    changes: [{ key: "wda.armor.all", mode: 2, value: "2" }]
  });
  itemWithDisabledAe.effects = [efItemDisabled];

  const allItems = [
    itemWithDisabledAe,
    { id: "it_psy", name: "Пси-Щит", type: "psychicPower", img: "icons/svg/aura.svg", system: { isSustained: true, sustainCost: 1 } },
    { id: "it_tech", name: "Кантик Машины", type: "techPower", img: "icons/svg/gears.svg", system: { isSustained: true, sustainCognition: 2 } },
    { id: "it_drug", name: "Стимм", type: "drug", img: "icons/svg/potion.svg", system: { statMods: { s: 10 }, activeEffect: { isActive: true, isAfterEffect: false, roundsRemaining: 3 } } },
    { id: "it_unq", name: "Ненадетая броня", type: "armor", img: "icons/svg/shield.svg", system: { equipped: false, effects: { charValueBonuses: [{ stat: "s", value: 20 }] } } },
    { id: "it_imp", name: "Бионическое сердце", type: "implant", img: "icons/svg/cyber.svg", system: { effects: { charValueBonuses: [{ stat: "t", value: 10 }] } }, getFlag: (ns, k) => ns === "warhammer-dbc" && k === "installed" }
  ];
  actor.items = allItems;

  const psyDesc = describeActiveEffect(efPsy, actor);
  assert.ok(psyDesc.tags.some(p => p.includes("+20")));
  assert.ok(psyDesc.tags.some(p => p.includes("Щит 45")));

  const ctx = {};
  applyActiveBuffsContext(ctx, actor, {
    frenzyActive: true,
    meleeStance: "aggressive",
    wda: {}
  }, allItems);

  // Pure status отфильтрован; остались efActive, efDisabled, efPsy, efItemDisabled (4 шт.: 2 активных, 2 отключённых).
  assert.equal(ctx.buffsSummary.aeActive, 2);
  assert.equal(ctx.buffsSummary.aeDisabled, 2);
  assert.equal(ctx.activeEffectsList.some(e => e.id === "st1"), false);
  assert.equal(ctx.activeEffectsList.some(e => e.id === "iae1" && e.parentItemId === "it_gear" && e.disabled), true);

  // Механические состояния: psy, tech, drug, frenzy, stance = 5 шт.
  assert.equal(ctx.buffsSummary.statesCount, 5);
  assert.ok(ctx.mechanicalStatesList.some(s => s.kind === "sustainPsy"));
  assert.ok(ctx.mechanicalStatesList.some(s => s.kind === "sustainTech"));
  assert.ok(ctx.mechanicalStatesList.some(s => s.kind === "drug"));
  assert.ok(ctx.mechanicalStatesList.some(s => s.kind === "frenzy"));
  assert.ok(ctx.mechanicalStatesList.some(s => s.kind === "stance"));

  // Пассивки: it_gear (надет с бонусом) + it_imp (установлен с T +10); it_unq (не надет) НЕ попадает!
  assert.equal(ctx.buffsSummary.passiveCount, 2);
  assert.equal(ctx.passiveModItems.some(p => p.id === "it_unq"), false);

  // Проверка регистрации шаблонов и бюджета HOT_TEMPLATES ≤ 15.
  assert.ok(HOT_TEMPLATES.length <= 15, `HOT_TEMPLATES=${HOT_TEMPLATES.length} > 15`);
  assert.ok(HOT_TEMPLATES.some(p => p.endsWith("/stats-buffs-strip.hbs")));
  assert.ok(ACTOR_TAB_SUBTEMPLATES.effects.some(p => p.endsWith("/sub-active-effects.hbs")));
  assert.ok(DEFERRED_TEMPLATES.some(p => p.endsWith("/sub-active-effects.hbs")));
});
