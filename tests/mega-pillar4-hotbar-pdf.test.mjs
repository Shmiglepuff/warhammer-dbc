import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  HOTBAR_QUICK_TOOLS,
  buildQuickToolMacroData,
  buildItemHotbarMacroData,
  buildSquadAbilityMacroData,
  buildGroupSavePresetMacroData,
  createWarhammerQuickMacro,
  runHotbarItemMacroV2,
  handleHotbarDropV2,
  initHotbarMacrosV2,
  _resetHotbarMacrosV2Guard
} from "../module/apps/hotbar-macros-v2.mjs";
import {
  buildShipPdfDossierModel,
  buildVehiclePdfDossierModel,
  renderShipBookPdfPages,
  renderVehicleBookPdfPages,
  exportShipOrVehiclePdf,
  buildShipPrintHtmlBody,
  buildVehiclePrintHtmlBody
} from "../module/apps/ship-vehicle-pdf-export.mjs";
import {
  PDF_EXPORTABLE_ACTOR_TYPES,
  pdfTypeTitleOf,
  renderShipPdfContent,
  renderVehiclePdfContent,
  buildNonCharPrintHtml
} from "../module/apps/actor-pdf-sheets.mjs";
import { encodeJpegPagesToPdf } from "../module/apps/pdf-writer.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function withMockGlobals(overrides, fn) {
  const keys = Object.keys(overrides);
  const prev = {};
  for (const k of keys) {
    prev[k] = Object.prototype.hasOwnProperty.call(globalThis, k) ? globalThis[k] : Symbol.for("undef");
    globalThis[k] = overrides[k];
  }
  try {
    return await fn();
  } finally {
    for (const k of keys) {
      if (prev[k] === Symbol.for("undef")) delete globalThis[k];
      else globalThis[k] = prev[k];
    }
  }
}

function makeMockCanvasEnv() {
  const texts = [];
  const drawnImages = [];
  const fakeJpegB64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]).toString("base64");
  const makeCtx = () => ({
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "left", textBaseline: "alphabetic",
    save() {}, restore() {}, fillRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, clip() {},
    measureText(s) { return { width: String(s || "").length * 7 }; },
    fillText(s) { texts.push(String(s || "")); },
    drawImage(img) { drawnImages.push(img); }
  });
  const doc = {
    createElement(tag) {
      if (tag === "canvas") {
        const ctx = makeCtx();
        return { width: 0, height: 0, getContext: () => ctx, toDataURL: () => `data:image/jpeg;base64,${fakeJpegB64}` };
      }
      return { style: {}, click() {}, remove() {}, dispatchEvent() {} };
    },
    body: { appendChild() {} }
  };
  return { document: doc, texts, drawnImages };
}

// ═════════════════════════════════════════════════════════════════════════════
//  1. HOTBAR MACROS 2.0
// ═════════════════════════════════════════════════════════════════════════════

test("HOTBAR_QUICK_TOOLS exposes all 13 canonical Reliquary tools with real icons and valid JS", () => {
  const expectedKeys = [
    "squad_cohesion", "group_saves", "gm_swarm", "party_auspex", "warp_voyage",
    "loot_stash", "npc_forge", "combat_telemetry", "body_paperdoll", "xp_advisor",
    "smart_blast", "smart_spray", "void_grid_toggle"
  ];
  assert.deepEqual(Object.keys(HOTBAR_QUICK_TOOLS).sort(), [...expectedKeys].sort());
  assert.equal(Object.keys(HOTBAR_QUICK_TOOLS).length, 13);

  for (const key of expectedKeys) {
    const def = HOTBAR_QUICK_TOOLS[key];
    assert.ok(def.name.length > 0, `Tool ${key} must have a Russian name`);
    assert.ok(def.img.startsWith("systems/warhammer-dbc/assets/rogue-trader/hud-icons/"), `Tool ${key} must use hud-icons`);
    const relIcon = def.img.replace(/^systems\/warhammer-dbc\//, "");
    assert.equal(fs.existsSync(path.join(ROOT, relIcon)), true, `Missing icon asset on disk: ${relIcon}`);

    const macro = buildQuickToolMacroData(key);
    assert.ok(macro);
    assert.equal(macro.type, "script");
    assert.equal(macro.name, def.name);
    assert.equal(macro.img, def.img);
    assert.equal(macro.flags["warhammer-dbc"].quickTool, key);
    assert.equal(macro.flags["warhammer-dbc"].v2Macro, true);
    assert.ok(macro.command.includes("game.warhammerDBC"));
    assert.ok(macro.command.includes(def.apiMethod));
    assert.doesNotThrow(() => new Function(macro.command), `Generated JS for ${key} must compile`);
  }

  assert.equal(buildQuickToolMacroData("nonexistent_tool"), null);

  // Injection & customName / args safety
  const evil = buildQuickToolMacroData("smart_blast", {
    customName: 'Взрыв "evil"); alert(1);//\n<script>',
    args: { radiusMeters: 6, label: 'Тест "6м"\u2028' }
  });
  assert.doesNotThrow(() => new Function(evil.command));
  assert.ok(!evil.name.includes("\n"));
  assert.ok(evil.command.includes('"radiusMeters":6'));
  assert.ok(!evil.command.includes("\u2028"));

  // Actor-passing tools read controlled token / user character
  const pd = buildQuickToolMacroData("body_paperdoll");
  assert.ok(pd.command.includes("canvas?.tokens?.controlled?.[0]?.actor"));
});

test("buildItemHotbarMacroData supports weapon, psychicPower, techPower, ability, drug, and ship component", () => {
  const cases = [
    { id: "w1", uuid: "Actor.a1.Item.w1", name: "Болтер Годвина", type: "weapon", img: "icons/svg/sword.svg", system: { weaponClass: "basic", weaponType: "bolt" } },
    { id: "p1", uuid: "Actor.a1.Item.p1", name: "Молния Варпа", type: "psychicPower", img: "icons/svg/lightning.svg", system: { discipline: "telekinesis" } },
    { id: "t1", uuid: "Actor.a1.Item.t1", name: "Гимн Машине", type: "techPower", img: "icons/svg/sun.svg", system: { discipline: "cybertheurgy" } },
    { id: "ab1", uuid: "Actor.a1.Item.ab1", name: "Железная Воля", type: "ability", img: "", system: {} },
    { id: "d1", uuid: "Actor.a1.Item.d1", name: "Стимм-инъектор", type: "drug", img: "icons/svg/regen.svg", system: { drugCategory: "stimm" } },
    { id: "c1", uuid: "Actor.s1.Item.c1", name: "Макробатарея «Марс»", type: "component", img: "icons/svg/item-bag.svg", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "port" } } }
  ];

  for (const item of cases) {
    const macro = buildItemHotbarMacroData(item);
    assert.ok(macro, `Must build macro for ${item.type}`);
    assert.equal(macro.type, "script");
    assert.ok(macro.img.includes("assets/rogue-trader/hud-icons/"), `Stock SVG for ${item.type} must upgrade to crisp HUD icon, got ${macro.img}`);
    assert.equal(macro.flags["warhammer-dbc"].v2Macro, true);
    assert.equal(macro.flags["warhammer-dbc"].itemType, item.type);
    assert.equal(macro.flags["warhammer-dbc"].itemId, item.id);
    assert.equal(macro.flags["warhammer-dbc"].itemUuid, item.uuid);
    assert.doesNotThrow(() => new Function(macro.command));
    if (item.type === "component") {
      assert.ok(macro.name.startsWith("Залп: "), "Ship weapon component macro should highlight salvo prefix");
    }
  }

  // Preserves safe custom art and rejects javascript: URLs
  const customArt = buildItemHotbarMacroData({ id: "w2", name: "Клинок", type: "weapon", img: "worlds/my/blade.webp" });
  assert.equal(customArt.img, "worlds/my/blade.webp");
  const badArt = buildItemHotbarMacroData({ id: "w3", name: 'Нож "x"', type: "weapon", img: "javascript:alert(1)" });
  assert.ok(!badArt.img.startsWith("javascript:"));
  assert.doesNotThrow(() => new Function(badArt.command));
  assert.equal(buildItemHotbarMacroData(null), null);
});

test("buildSquadAbilityMacroData and buildGroupSavePresetMacroData produce safe 1-click scripts", () => {
  const sq = buildSquadAbilityMacroData("bolter_assault", "Штурм Болтерами");
  assert.ok(sq);
  assert.equal(sq.type, "script");
  assert.equal(sq.name, "Штурм Болтерами");
  assert.equal(sq.flags["warhammer-dbc"].squadAbilityId, "bolter_assault");
  assert.ok(sq.command.includes("activateSquadAbility"));
  assert.doesNotThrow(() => new Function(sq.command));
  assert.equal(buildSquadAbilityMacroData(""), null);

  const gs = buildGroupSavePresetMacroData("pinning");
  assert.ok(gs);
  assert.equal(gs.flags["warhammer-dbc"].quickTool, "group_saves");
  assert.equal(gs.flags["warhammer-dbc"].groupSavePreset, "pinning");
  assert.ok(gs.command.includes('"presetKey":"pinning"'));
  assert.doesNotThrow(() => new Function(gs.command));
  assert.equal(buildGroupSavePresetMacroData("unknown_preset"), null);
});

test("createWarhammerQuickMacro, runHotbarItemMacroV2, handleHotbarDropV2, and initHotbarMacrosV2 behave cleanly without duplicates", async () => {
  const createdMacros = [];
  const assigned = [];
  const notices = [];
  const firedShipWeapons = [];
  const chatCards = [];
  const hooks = [];

  await withMockGlobals({
    Macro: {
      async create(data) {
        const m = { id: `m${createdMacros.length + 1}`, isOwner: true, ...data };
        createdMacros.push(m);
        return m;
      }
    },
    ChatMessage: {
      getSpeaker: ({ actor }) => ({ alias: actor?.name || "" }),
      async create(payload) { chatCards.push(payload); return payload; }
    },
    Hooks: { on(ev, fn) { hooks.push({ ev, fn }); } },
    ui: { notifications: { info: (m) => notices.push({ kind: "info", m }), warn: (m) => notices.push({ kind: "warn", m }) } },
    game: {
      macros: createdMacros,
      user: {
        isGM: true,
        hotbar: { 1: "existing1", 2: "existing2" },
        async assignHotbarMacro(macro, slot) { assigned.push({ id: macro.id, slot }); }
      },
      warhammerDBC: {}
    },
    canvas: { tokens: { controlled: [] } },
    fromUuidSync: (uuid) => uuid === "Actor.s1.Item.gun1" ? { id: "gun1", uuid, type: "component", name: "Лэнс", system: { kind: "weapon", weapon: { wType: "lance" } } } : null,
    fromUuid: async (uuid) => uuid === "Actor.s1.Item.gun1" ? { id: "gun1", uuid, type: "component", name: "Лэнс", system: { kind: "weapon", weapon: { wType: "lance" } } } : null
  }, async () => {
    // 1. Idempotent hook registration
    _resetHotbarMacrosV2Guard();
    assert.equal(initHotbarMacrosV2(), true);
    assert.equal(initHotbarMacrosV2(), false);
    assert.equal(hooks.filter(h => h.ev === "hotbarDrop").length, 1);
    assert.equal(typeof globalThis.game.warhammerDBC.createWarhammerQuickMacro, "function");

    // 2. First free slot selection (slots 1,2 occupied -> picks 3) + dedupe on second call
    const m1 = await createWarhammerQuickMacro("party_auspex");
    assert.ok(m1);
    assert.equal(createdMacros.length, 1);
    assert.deepEqual(assigned[0], { id: m1.id, slot: 3 });
    assert.equal(notices.length, 1);

    const m2 = await createWarhammerQuickMacro("party_auspex", { slot: 9 });
    assert.equal(m2.id, m1.id, "Must reuse existing matching macro instead of duplicating");
    assert.equal(createdMacros.length, 1);
    assert.deepEqual(assigned[1], { id: m1.id, slot: 9 });

    // 3. handleHotbarDropV2 returns false when handled, undefined when passing to legacy/core
    assert.equal(handleHotbarDropV2(null, { type: "WarhammerQuickTool", toolKey: "warp_voyage" }, 5), false);
    assert.equal(handleHotbarDropV2(null, { type: "WarhammerSquadAbility", abilityId: "bolter_assault", abilityName: "Штурм" }, 6), false);
    assert.equal(handleHotbarDropV2(null, { type: "WarhammerGroupSavePreset", presetKey: "fear" }, 7), false);
    assert.equal(handleHotbarDropV2(null, { type: "Item", item: { id: "p1", name: "Телекинез", type: "psychicPower" } }, 8), false);
    assert.equal(handleHotbarDropV2(null, { type: "Item", item: { id: "t1", name: "Гимн", type: "techPower" } }, 9), false);
    assert.equal(handleHotbarDropV2(null, { type: "Item", item: { id: "d1", name: "Стимм", type: "drug" } }, 10), false);
    assert.equal(handleHotbarDropV2(null, { type: "Item", uuid: "Actor.s1.Item.gun1" }, 11), false);

    // Non-V2 drops pass through cleanly (undefined) so automation/hotbar/hooks.mjs handles weapons/skills without duplicates
    assert.equal(handleHotbarDropV2(null, { type: "Item", item: { id: "w1", name: "Болтер", type: "weapon" } }, 12), undefined);
    assert.equal(handleHotbarDropV2(null, { type: "wda-action", action: "frenzy" }, 13), undefined);
    assert.equal(handleHotbarDropV2(null, { type: "JournalEntry", uuid: "JournalEntry.j1" }, 14), undefined);
    await new Promise(r => setTimeout(r, 15));

    // 4. runHotbarItemMacroV2 fires ship weapon & escapes XSS in component cards
    const shipGun = { id: "g1", name: "Макробатарея", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery" } } };
    const auxComp = { id: "a1", name: '<img src=x onerror="alert(1)">', type: "component", system: { kind: "augur", description: "<script>evil()</script>" } };
    const shipActor = {
      id: "s1", name: "Клинок",
      items: new Map([["g1", shipGun], ["a1", auxComp]]),
      sheet: { async _aimAndFire(it) { firedShipWeapons.push(it.id); } }
    };
    globalThis.canvas.tokens.controlled = [{ actor: shipActor }];

    const rGun = await runHotbarItemMacroV2({ itemId: "g1", itemType: "component" });
    assert.equal(rGun.ok, true);
    assert.equal(rGun.mode, "ship-weapon");
    assert.deepEqual(firedShipWeapons, ["g1"]);

    const rAux = await runHotbarItemMacroV2({ itemId: "a1", itemType: "component" });
    assert.equal(rAux.ok, true);
    assert.equal(rAux.mode, "component-card");
    assert.ok(!chatCards[0].content.includes("<script>"));
    assert.ok(!chatCards[0].content.includes("<img"));
    assert.ok(chatCards[0].content.includes("&lt;script&gt;"));
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  2. BOOK-STYLE SHIP & VEHICLE PDF DOSSIERS
// ═════════════════════════════════════════════════════════════════════════════

function makeFullShipActor() {
  return {
    id: "ship1", type: "ship", name: "Лунный Крейсер «Обет Пепла»",
    system: {
      shipClass: "Лунный (Lunar)", shipType: "cruiser", origin: "Верфи Кипра Мунди",
      captain: "Капитан-лорд Валлен", shipRelation: "Империум", defilement: 2, passengersAboard: 120, influence: 48,
      hull: { spaceMax: 75, powerGen: 75, sp: 60, turnArc: "45°", weaponCapacity: "Н1, ЛБ2, ПБ2" },
      chars: { speed: 5, manoeuvrability: 10, detection: 15, voidShields: 2, armour: 20, turretRating: 2 },
      hullIntegrity: { value: 58, max: 70 },
      crew: { population: 92, morale: 88, moraleMax: 100, rating: "Ветераны (50)" },
      supplies: { value: 5 },
      officers: [{ name: "Магос Келл", role: "Магос Механикус", notes: "+10 ремонт" }],
      distortions: [{ name: "Шёпот Переборок", effect: "−5 к проверкам страха на нижних палубах" }],
      notes: "<p>Флагман 3-й патрульной эскадры.</p>",
      derived: {
        hullIntegrityMax: 70, voidShieldsBase: 2, turnArc: "45°",
        power: { generated: 75, used: 62, free: 13 },
        space: { max: 75, used: 68, free: 7 },
        sp: { budget: 60, spent: 56 },
        chars: { speed: 6, manoeuvrability: 12, detection: 20, voidShields: 2, armour: 21, turretRating: 2 }
      }
    },
    items: [
      { id: "w1", name: "Носовой Лэнс «Титан»", type: "component", system: { kind: "weapon", power: 13, space: 4, aspects: "Бронебойное", weapon: { wType: "lance", arc: "prow", strength: 2, damage: "1d10+4", crit: 3, range: 6 } } },
      { id: "w2", name: "Макробатарея «Марс» (ЛБ)", type: "component", system: { kind: "weapon", power: 4, space: 5, weapon: { wType: "macrobattery", arc: "port", strength: 3, damage: "1d10+2", crit: 5, range: 6 } } },
      { id: "w3", name: "Макробатарея «Марс» (ПБ)", type: "component", system: { kind: "weapon", power: 4, space: 5, damaged: true, status: "damaged", weapon: { wType: "macrobattery", arc: "star", strength: 3, damage: "1d10+2", crit: 5, range: 6 } } },
      { id: "w4", name: "Надпалубный Лэнс", type: "component", system: { kind: "weapon", power: 9, space: 4, weapon: { wType: "lance", arc: "dorsal", strength: 1, damage: "1d10+3", crit: 3, range: 6 } } },
      { id: "w5", name: "Килевая Батарея", type: "component", system: { kind: "weapon", power: 4, space: 3, weapon: { wType: "macrobattery", arc: "keel", strength: 2, damage: "1d10+1", crit: 5, range: 5 } } },
      { id: "c1", name: "Плазменный привод Сатурнина", type: "component", system: { kind: "drive", essential: true, power: -75, space: 14, status: "intact", description: "Основной реактор." } },
      { id: "c2", name: "Поле Геллера Mk IV", type: "component", system: { kind: "gellar", essential: true, power: 1, space: 0, damaged: true, status: "damaged", description: "Трещина в эмиттере." } },
      { id: "c3", name: "Ауспик R-50", type: "component", system: { kind: "augur", essential: true, power: 5, space: 0, voidPowerLost: true, description: "Обесточен." } },
      { id: "c4", name: "Тенebro-лабиринт", type: "component", system: { kind: "supplemental", power: 1, space: 2, description: "+20 отражение абордажа." } },
      { id: "c5", name: "Боевой Дух Машины", type: "component", system: { kind: "history", description: "+5 BS при первом залпе." } },
      { id: "trp1", name: "Плазменные торпеды", type: "torpedo", system: { warhead: "plasma", navSystem: "standard", quantity: 12 } },
      { id: "sc1", name: "Фурии-перехватчики", type: "smallCraft", system: { craftKind: "fighter", qty: 2, squadronSize: 8, spd: 8, cr: 40 } },
      { id: "cg1", name: "Адамантиевая руда", type: "cargo", system: { quantity: 4, lc: 2, quality: "good", price: 50 } }
    ]
  };
}

function makeFullVehicleActor() {
  return {
    id: "veh1", type: "vehicle", name: "Леман Русс «Покоритель»",
    system: {
      vehicleClass: "Основной боевой танк", vehicleType: "tank", faction: "Астра Милитарум", subfaction: "Кадия",
      commander: "Сержант Восс", dimensions: "7.08 × 4.86 × 4.42 м", altitude: "ground",
      chassis: { type: "tracked", spd: 12, spdDamage: 2, strength: 0, unnaturalS: 0 },
      armour: { front: 40, side: 32, rear: 20 },
      structure: { value: 38, max: 45, critical: 2 },
      voidShields: { count: 0, max: 0 },
      manoeuvrability: -10, operate: 45, size: 7, ammoReloads: 12, crewCapacity: 6,
      stations: [
        { role: "Командир", crewName: "Восс", weapon: "Штурм-болтер" },
        { role: "Мехвод", crewName: "Дрек", weapon: "" }
      ],
      traits: "Тяжёлая броня, Гусеничный ход",
      specialRules: [{ name: "Люмерная сталь", text: "Снижает крит на 1." }],
      damageStates: ["Повреждена гусеница"],
      lore: "<p>Ветеран Кадианских Врат.</p>",
      notes: "Требует калибровки оптики."
    },
    items: [
      { id: "vw1", name: "Боевая пушка «Покоритель»", type: "weapon", system: { arc: "Башня (360°)", range: "750 м", rof: "S/—/—", damage: "3d10+10", penetration: 8, clip: { value: 18, max: 20 }, weaponProps: [{ key: "blast", rating: 5 }, "concussive"] } },
      { id: "vw2", name: "Спонсонный тяжёлый болтер", type: "weapon", system: { mount: "Правый спонсон", range: "150 м", rof_single: 0, rof_semi: 0, rof_full: 6, damage: "1d10+8", penetration: 5, clip: { value: 60, max: 60 }, weaponProps: ["tearing"] } },
      { id: "vg1", name: "Дымовые гранатомёты", type: "vehicleGear", system: { category: "Защита", active: true, description: "Ставит дымовую завесу." } },
      { id: "vt1", name: "Усиленный корпус", type: "vehicleTrait", system: { hasRating: true, rating: 2, benefit: "+2 к броне при таране." } }
    ]
  };
}

test("buildShipPdfDossierModel extracts complete ship dossier and handles missing fields cleanly", () => {
  const m = buildShipPdfDossierModel(makeFullShipActor());
  assert.equal(m.name, "Лунный Крейсер «Обет Пепла»");
  assert.equal(m.hullClass, "Лунный (Lunar)");
  assert.equal(m.hullType, "Крейсер");
  assert.equal(m.stats.speed, 6);
  assert.equal(m.stats.manoeuvrability, 12);
  assert.equal(m.stats.detection, 20);
  assert.equal(m.stats.armour, 21);
  assert.equal(m.stats.turretRating, 2);
  assert.equal(m.stats.voidShields, 2);
  assert.deepEqual(m.stats.hullIntegrity, { cur: 58, max: 70, crippled: false });
  assert.equal(m.stats.crewPopulation.cur, 92);
  assert.equal(m.stats.crewMorale.cur, 88);
  assert.equal(m.stats.turnArc, "45°");
  assert.deepEqual(m.stats.power, { used: 62, max: 75, free: 13 });
  assert.deepEqual(m.stats.space, { used: 68, max: 75, free: 7 });

  // All 5 weapon arcs
  assert.equal(m.weaponBatteries.length, 5);
  assert.equal(m.weaponsByArc.prow.length, 1);
  assert.equal(m.weaponsByArc.port.length, 1);
  assert.equal(m.weaponsByArc.star.length, 1);
  assert.equal(m.weaponsByArc.star[0].status, "damaged");
  assert.equal(m.weaponsByArc.dorsal.length, 1);
  assert.equal(m.weaponsByArc.keel.length, 1);

  // Essential vs supplemental components + statuses (operational / damaged / unpowered)
  assert.equal(m.essentialComponents.length, 3);
  assert.equal(m.essentialComponents.find(c => c.id === "c1").status, "operational");
  assert.equal(m.essentialComponents.find(c => c.id === "c2").status, "damaged");
  assert.equal(m.essentialComponents.find(c => c.id === "c3").status, "unpowered");
  assert.equal(m.supplementalComponents.length, 1);

  assert.equal(m.torpedoes.length, 1);
  assert.equal(m.torpedoes[0].quantity, 12);
  assert.equal(m.smallCraft.length, 1);
  assert.equal(m.cargo.length, 1);
  assert.equal(m.quirks.length, 2); // Machine spirit history component + warp distortion

  // Minimal / missing fields ship never throws
  const emptyShip = buildShipPdfDossierModel({ type: "ship" });
  assert.equal(emptyShip.name, "Пустотный Корабль");
  assert.deepEqual(emptyShip.weaponBatteries, []);
  assert.deepEqual(emptyShip.essentialComponents, []);
  assert.equal(emptyShip.stats.power.max, 0);
});

test("buildVehiclePdfDossierModel extracts complete vehicle dossier and handles missing fields cleanly", () => {
  const m = buildVehiclePdfDossierModel(makeFullVehicleActor());
  assert.equal(m.name, "Леман Русс «Покоритель»");
  assert.equal(m.vehicleType, "Танк");
  assert.equal(m.chassisType, "Гусеничное");
  assert.equal(m.stats.tacticalSpeed, 12);
  assert.equal(m.stats.cruisingSpeed, 72);
  assert.equal(m.stats.manoeuvrability, -10);
  assert.equal(m.stats.size, 7);
  assert.deepEqual(m.stats.structuralIntegrity, { cur: 38, max: 45, crit: 2 });
  assert.equal(m.stats.armour.front, 40);
  assert.equal(m.stats.armour.side, 32);
  assert.equal(m.stats.armour.rear, 20);
  assert.equal(m.crew.capacity, 6);
  assert.equal(m.crew.seats.length, 2);
  assert.equal(m.weapons.length, 2);
  assert.equal(m.weapons[0].arc, "Башня (360°)");
  assert.equal(m.weapons[0].pen, 8);
  assert.equal(m.weapons[0].mag, "18/20");
  assert.equal(m.weapons[1].rof, "—/—/6");
  assert.equal(m.gear.length, 1);
  assert.equal(m.traits.length, 1);
  assert.equal(m.traits[0].rating, 2);
  assert.equal(m.rules.length, 1);

  // Minimal / missing fields vehicle never throws
  const emptyVeh = buildVehiclePdfDossierModel({ type: "vehicle" });
  assert.equal(emptyVeh.name, "Боевая Техника");
  assert.deepEqual(emptyVeh.weapons, []);
  assert.equal(emptyVeh.stats.armour.front, 0);
});

test("Book-style Canvas renderers emit valid DoomBC parchment PDF 1.4 pages and actor-pdf-sheets routes cleanly with zero XSS", async () => {
  assert.equal(PDF_EXPORTABLE_ACTOR_TYPES.has("ship"), true);
  assert.equal(PDF_EXPORTABLE_ACTOR_TYPES.has("vehicle"), true);
  assert.equal(pdfTypeTitleOf("ship"), "Досье Корабля");
  assert.equal(pdfTypeTitleOf("vehicle"), "Техпаспорт Техники");

  const shipModel = buildShipPdfDossierModel(makeFullShipActor());
  const vehModel = buildVehiclePdfDossierModel(makeFullVehicleActor());

  const env = makeMockCanvasEnv();
  const fakeBg = { tag: "doombc-page-bg.webp", naturalWidth: 1240, naturalHeight: 1754 };
  await withMockGlobals({ document: env.document }, async () => {
    const shipPages = renderShipBookPdfPages(shipModel, { pageBg: fakeBg });
    assert.ok(shipPages.length >= 1);
    assert.ok(env.drawnImages.includes(fakeBg), "Ship PDF must paint DoomBC parchment pageBg");
    const shipPdf = encodeJpegPagesToPdf(shipPages);
    assert.equal(new TextDecoder().decode(shipPdf.slice(0, 8)), "%PDF-1.4");

    const vehPages = renderVehicleBookPdfPages(vehModel, { pageBg: fakeBg });
    assert.ok(vehPages.length >= 1);
    assert.ok(env.texts.includes("ФРОНТ (AP)"), "Vehicle PDF must render Armour Facing Diagram");
    assert.ok(env.texts.includes("КОРМА (AP)"), "Vehicle PDF must render Rear Armour badge");
    const vehPdf = encodeJpegPagesToPdf(vehPages);
    assert.equal(new TextDecoder().decode(vehPdf.slice(0, 8)), "%PDF-1.4");

    // Verify actor-pdf-sheets delegates cleanly
    assert.equal(typeof renderShipPdfContent, "function");
    assert.equal(typeof renderVehiclePdfContent, "function");
  });

  // Node non-DOM exportShipOrVehiclePdf fails gracefully without throwing
  const noDomRes = await exportShipOrVehiclePdf(makeFullShipActor());
  assert.equal(noDomRes.ok, false);
  assert.equal(noDomRes.reason, "no-dom");
  assert.ok(noDomRes.filename.endsWith("-doombc.pdf"));

  // XSS escaping in HTML print sheets for ship & vehicle
  const xssShip = {
    type: "ship",
    name: '<script>alert("ship")</script>',
    system: { captain: '<img src=x onerror="pwn()">', shipClass: '<b>X</b>' },
    items: [{ id: "w1", type: "component", name: '"><svg onload=alert(1)>', system: { kind: "weapon", weapon: { arc: "prow", damage: "1d10" } } }]
  };
  const shipHtml = buildNonCharPrintHtml(xssShip, { mode: "doombc", theme: { seal: "DOOMBC" }, css: "" });
  assert.ok(!shipHtml.includes("<script>"));
  assert.ok(!shipHtml.includes("<img src=x"));
  assert.ok(!shipHtml.includes("<svg onload"));
  assert.ok(shipHtml.includes("&lt;script&gt;"));

  const xssVeh = {
    type: "vehicle",
    name: '<script>alert("veh")</script>',
    system: { faction: '<img src=x onerror="pwn()">' },
    items: [{ id: "vw1", type: "weapon", name: '<b>Gun</b>', system: { damage: '<script>1</script>' } }]
  };
  const vehHtml = buildNonCharPrintHtml(xssVeh, { mode: "doombc", theme: { seal: "DOOMBC" }, css: "" });
  assert.ok(!vehHtml.includes("<script>"));
  assert.ok(!vehHtml.includes("<img src=x"));
  assert.ok(vehHtml.includes("&lt;script&gt;"));

  // Direct HTML body helpers match
  assert.ok(buildShipPrintHtmlBody(shipModel, { seal: "S" }).includes("Носовой Лэнс"));
  assert.ok(buildVehiclePrintHtmlBody(vehModel, { seal: "V" }).includes("Боевая пушка"));
});

// ═════════════════════════════════════════════════════════════════════════════
//  3. LINE BUDGETS, ZERO CYRILLIC \b/\w REGEXES, ZERO BLOB/XSS HYGIENE
// ═════════════════════════════════════════════════════════════════════════════

test("Pillar 4 modules obey line budgets, zero Cyrillic \\b/\\w regexes, and zero Blob URLs", () => {
  const targets = [
    ["module/apps/hotbar-macros-v2.mjs", 450],
    ["module/apps/ship-vehicle-pdf-export.mjs", 680],
    ["module/apps/actor-pdf-sheets.mjs", 600]
  ];
  const cyrWordBoundaryRe = /\/[^/\n]*(?:\\b|\\w)[^/\n]*[А-Яа-яЁё][^/\n]*\/|\/[^/\n]*[А-Яа-яЁё][^/\n]*(?:\\b|\\w)[^/\n]*\//;

  for (const [rel, maxLines] of targets) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines <= maxLines, `${rel} exceeded line budget: ${lines} > ${maxLines}`);
    assert.equal(cyrWordBoundaryRe.test(src), false, `${rel} must not contain Cyrillic \\b or \\w regexes`);
    assert.equal(/URL\.createObjectURL|new\s+Blob\s*\(/.test(src), false, `${rel} must not use Blob/createObjectURL`);
  }
});
