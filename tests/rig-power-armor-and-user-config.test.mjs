import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  isPowerArmorForRig,
  isDrukhariArmorForRig,
  normalizePaBeltConfig,
  resolveRigProfile,
  expandSlots,
  itemSizeStr,
  itemFitsSlot,
  computeRigEncumbranceAndMove
} from "../module/constants/rig.mjs";
import {
  NON_PLAYER_CHARACTER_TYPES,
  isSelectablePlayerCharacterActor,
  filterUserConfigCharacterOptions,
  guardUserCharacterUpdate
} from "../module/hooks/document-lifecycle.mjs";

const ROOT = process.cwd();

function mkPowerArmor(overrides = {}) {
  return {
    id: overrides.id || "pa01",
    name: overrides.name || "Мк VII Аквила",
    type: "armor",
    system: {
      armorType: "power",
      equipped: true,
      quality: "common",
      weight: 180,
      ...(overrides.system || {})
    }
  };
}

function mkActor({ items = [], stowage = {}, paBeltConfig = {} } = {}) {
  const byId = new Map(items.map(i => [i.id, i]));
  const itemsCollection = Object.assign([...items], {
    get: (id) => byId.get(id)
  });
  const flags = { "warhammer-dbc": { stowage: { ...stowage }, paBeltConfig: structuredClone(paBeltConfig) } };
  const updates = [];
  return {
    id: "act01",
    uuid: "Actor.act01",
    name: "Красная Ворожба",
    type: "character",
    isOwner: true,
    items: itemsCollection,
    flags,
    updates,
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async update(patch) {
      updates.push(patch);
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          const p = parts[i];
          if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
          cur = cur[p];
        }
        const leaf = parts[parts.length - 1];
        if (leaf.startsWith("-=")) delete cur[leaf.slice(2)];
        else cur[leaf] = v;
      }
      return this;
    }
  };
}

test("isPowerArmorForRig detects standard Power/Terminator/Exosuit armor and excludes Power Harness, Aspect, and Carapace", () => {
  assert.equal(isPowerArmorForRig(mkPowerArmor()), true);
  assert.equal(isPowerArmorForRig(mkPowerArmor({ name: "Терминаторская броня", system: { armorType: "terminator" } })), true);
  assert.equal(isPowerArmorForRig(mkPowerArmor({ name: "Экзо-костюм", system: { armorType: "exosuit" } })), true);
  assert.equal(isPowerArmorForRig(mkPowerArmor({ name: "Кабалитская Броня", system: { armorType: "drukhari" } })), true);
  assert.equal(isDrukhariArmorForRig(mkPowerArmor({ name: "Кабалитская Броня", system: { armorType: "drukhari" } })), true);
  assert.equal(isDrukhariArmorForRig(mkPowerArmor()), false);
  assert.equal(isPowerArmorForRig(mkPowerArmor({ name: "Силовая Сбруя", system: { armorType: "power" } })), false);
  assert.equal(isPowerArmorForRig(mkPowerArmor({ name: "Power Harness", system: { armorType: "power" } })), false);
  assert.equal(isPowerArmorForRig(mkPowerArmor({ name: "Броня Тёмного Жнеца", system: { armorType: "aspect" } })), false);
  assert.equal(isPowerArmorForRig(mkPowerArmor({ name: "Панцирь", system: { armorType: "carapace" } })), false);
  assert.equal(isPowerArmorForRig({ id: "g1", name: "Backpack", type: "gear", system: { isRig: true } }), false);
});

test("Power Armor built-in rigging provides exact 12 DoomBC magnetic locks + 8-pocket configurable front belt", () => {
  const armor = mkPowerArmor({ id: "paMk7" });
  const actor = mkActor({ items: [armor] });

  const prof = resolveRigProfile(armor, actor);
  assert.equal(prof.kind, "powerArmor");
  assert.equal(prof.isPowerArmorRig, true);
  assert.equal(prof.backSlot, false);
  assert.equal(prof.container, false);

  const slots = expandSlots(armor, actor);
  const magSlots = slots.filter(s => s.isMag);
  const beltSlots = slots.filter(s => !s.isMag);

  // All IDs must be unique
  assert.equal(new Set(slots.map(s => s.id)).size, slots.length);

  // Exact 12 magnetic locks
  assert.equal(magSlots.length, 12);
  const countBy = (fn) => magSlots.filter(fn).length;
  assert.equal(countBy(s => s.size === "4x1" && s.comfort === "normal"), 2, "2 × 4x1 thighs (normal)");
  assert.equal(countBy(s => s.size === "3x1" && s.comfort === "normal"), 2, "2 × 3x1 cuirass sides (normal)");
  assert.equal(countBy(s => s.size === "1x1" && s.comfort === "normal" && s.accept === "forearmShield"), 2, "2 × 1x1 forearms (shield-capable)");
  assert.equal(countBy(s => s.size === "4x1" && s.comfort === "awkward"), 1, "1 × 4x1 back belt (awkward)");
  assert.equal(countBy(s => s.size === "2x1" && s.comfort === "awkward"), 2, "2 × 2x1 front shins (awkward)");
  assert.equal(countBy(s => s.size === "2x1" && s.comfort === "veryAwkward"), 2, "2 × 2x1 back shins (veryAwkward)");
  assert.equal(countBy(s => s.size === "5x3" && s.comfort === "veryAwkward"), 1, "1 × 5x3 back of pack (veryAwkward)");

  // Default front belt: 8 × 1x1 non-magnetic pockets
  assert.equal(beltSlots.length, 8);
  assert.ok(beltSlots.every(s => s.size === "1x1" && s.comfort === "normal" && !s.isMag));

  // Replace left pair with 2x1 holster -> 6 pockets + 1 holster
  const actorLeftHolster = mkActor({ items: [armor], paBeltConfig: { paMk7: { left: "holster", right: "pockets" } } });
  const leftBelt = expandSlots(armor, actorLeftHolster).filter(s => !s.isMag);
  assert.equal(leftBelt.length, 7);
  assert.equal(leftBelt.filter(s => s.size === "2x1").length, 1);
  assert.equal(leftBelt.filter(s => s.size === "1x1").length, 6);

  // Replace both pairs with 2x1 holsters -> 4 center pockets + 2 holsters
  const actorBothHolsters = mkActor({ items: [armor], paBeltConfig: { paMk7: { left: "holster", right: "holster" } } });
  const bothBelt = expandSlots(armor, actorBothHolsters).filter(s => !s.isMag);
  assert.equal(bothBelt.length, 6);
  assert.equal(bothBelt.filter(s => s.size === "2x1").length, 2);
  assert.equal(bothBelt.filter(s => s.size === "1x1").length, 4);
  assert.deepEqual(normalizePaBeltConfig({ left: "holster", right: "invalid" }), { left: "holster", right: "pockets" });
});

test("Forearm mag-lock accepts 1x1 items AND 3x3 shields; packback 5x3 holds packs/heavy gear; Ammo Pack has own 5x2 mag-lock", () => {
  const armor = mkPowerArmor({ id: "paMk7" });
  const slots = expandSlots(armor, mkActor({ items: [armor] }));
  const forearm = slots.find(s => s.accept === "forearmShield");
  const packback = slots.find(s => s.size === "5x3");
  assert.ok(forearm && packback);

  const grenade = { id: "gr1", name: "Осколочная Граната", type: "weapon", system: { weaponClass: "thrown", weaponType: "grenade" } };
  const stormShield = { id: "sh1", name: "Штормовой Щит", type: "weapon", system: { weaponClass: "melee", shieldAP: 8 } };
  const bolter = { id: "bl1", name: "Болтер", type: "weapon", system: { weaponClass: "basic" } };
  const backpack = { id: "bp1", name: "Backpack / Рюкзак", type: "gear", system: { isRig: true, quality: "good", weight: 1 } };
  const jumpPack = { id: "jp1", name: "Jump Pack / Прыжковый Ранец", type: "gear", system: { isRig: true, weight: 25 } };
  const ammoPack = { id: "ap1", name: "Ранец с боеприпасами", type: "gear", system: { isRig: true, weight: 15 } };
  const medikit = { id: "mk1", name: "Аптечка / Medikit", type: "tool", system: { toolCategory: "kits" } };
  const heavyBolter = { id: "hb1", name: "Тяжёлый Болтер", type: "weapon", system: { weaponClass: "heavy" } };

  assert.equal(itemSizeStr(backpack), "4x3");
  assert.equal(itemSizeStr(jumpPack), "4x3");
  assert.equal(itemSizeStr(ammoPack), "5x3");
  assert.equal(itemSizeStr(medikit), "3x1");

  // Forearm 1x1 lock: fits 1x1 grenade & 3x3 shield, rejects 4x1 Bolter
  assert.equal(itemFitsSlot(grenade, forearm), true);
  assert.equal(itemFitsSlot(stormShield, forearm), true);
  assert.equal(itemFitsSlot(bolter, forearm), false);

  // Back-of-pack 5x3 lock: fits Backpack, Jump Pack, Ammo Pack, Heavy Bolter
  assert.equal(itemFitsSlot(backpack, packback), true);
  assert.equal(itemFitsSlot(jumpPack, packback), true);
  assert.equal(itemFitsSlot(ammoPack, packback), true);
  assert.equal(itemFitsSlot(heavyBolter, packback), true);

  // Ammo Pack has its own 5x2 mag-lock for heavy weapons
  const apSlots = expandSlots(ammoPack);
  assert.equal(apSlots.length, 1);
  assert.equal(apSlots[0].isMag, true);
  assert.equal(apSlots[0].size, "5x2");
  assert.equal(itemFitsSlot(heavyBolter, apSlots[0]), true);

  // Good.Q Backpack clipped onto Power Armor's 5x3 back-of-pack lock keeps its -20 kg carry discount
  const crate = { id: "cr1", name: "Боекомплект", type: "gear", system: { weight: 12, quantity: 1 } };
  const actor = mkActor({
    items: [armor, backpack, crate],
    stowage: { bp1: "pa:paMk7:m:packback:0", cr1: "bp:bp1" }
  });
  const fx = computeRigEncumbranceAndMove(actor, [...actor.items]);
  assert.equal(fx.weightDiscount, 12);
});

test("RigManager automatically displays Power Armor rigging, prevents false backConflict, and toggles belt holsters cleanly", async () => {
  // Minimal Foundry globals for instantiating RigManager in Node
  const prevGame = globalThis.game;
  const prevFoundry = globalThis.foundry;
  const prevApp = globalThis.Application;
  try {
    const armor = mkPowerArmor({ id: "pa1", name: "Силовая Броня Хаоса" });
    const backpack = { id: "bp1", name: "Backpack / Рюкзак", type: "gear", system: { isRig: true, quality: "good", weight: 1, rig: { backSlot: true } } };
    const grenadeL = { id: "gL", name: "Крак-граната", type: "weapon", system: { weaponClass: "thrown", weaponType: "grenade", weight: 0.5 } };
    const grenadeC = { id: "gC", name: "Фраг-граната", type: "weapon", system: { weaponClass: "thrown", weaponType: "grenade", weight: 0.5 } };
    const shield = { id: "sh1", name: "Силовой Щит", type: "weapon", system: { weaponClass: "melee", shieldAP: 6, weight: 5 } };
    const actor = mkActor({
      items: [armor, backpack, grenadeL, grenadeC, shield],
      stowage: { gL: "pa:pa1:s:fl:0", gC: "pa:pa1:s:fc:0", sh1: "pa:pa1:m:forearm:0" }
    });

    globalThis.game = {
      user: { isGM: true },
      actors: { get: (id) => (id === actor.id ? actor : null) }
    };
    const StubBase = class {
      constructor(opts) { this.options = opts || {}; }
      static get defaultOptions() { return {}; }
    };
    globalThis.foundry = {
      utils: {
        mergeObject: (a, b) => ({ ...(a || {}), ...(b || {}) })
      },
      applications: {
        api: {
          ApplicationV2: StubBase,
          HandlebarsApplicationMixin: (Base) => Base
        },
        sheets: {
          ActorSheetV2: StubBase,
          ItemSheetV2: StubBase
        }
      }
    };
    globalThis.Application = class {
      constructor(opts) { this.options = opts || {}; }
      static get defaultOptions() { return {}; }
    };

    const { RigManager } = await import("../module/apps/rig-manager.mjs");
    const app = new RigManager(actor);
    const data = app.getData();

    assert.equal(data.hasRigs, true);
    assert.equal(data.backConflict, false, "Power Armor + 1 Backpack must NOT trigger backConflict");
    assert.equal(data.rigs[0].isPowerArmorRig, true);
    assert.equal(data.rigs[0].magTotal, 12);
    assert.equal(data.rigs[0].beltTotal, 8);
    assert.equal(data.rigs[0].magCount, 1, "Shield stowed on forearm mag-lock");
    assert.equal(data.rigs[0].beltCount, 2, "2 grenades stowed on front belt");

    // Switching left belt pair to holster clears ONLY pa:pa1:s:fl:0, keeping pa:pa1:s:fc:0 and pa:pa1:m:forearm:0!
    await app._setPaBeltSide("pa1", "left", "holster");
    assert.equal(actor.flags["warhammer-dbc"].paBeltConfig.pa1.left, "holster");
    assert.equal(actor.flags["warhammer-dbc"].stowage.gL, undefined, "Left pocket item cleared when converted to holster");
    assert.equal(actor.flags["warhammer-dbc"].stowage.gC, "pa:pa1:s:fc:0", "Center pocket item preserved");
    assert.equal(actor.flags["warhammer-dbc"].stowage.sh1, "pa:pa1:m:forearm:0", "Forearm shield preserved");

    const dataAfter = app.getData();
    assert.equal(dataAfter.rigs[0].beltTotal, 7);

    // Unequipped Power Armor hides built-in rig and exposes helpful banner
    armor.system.equipped = false;
    const dataUnequipped = app.getData();
    assert.equal(dataUnequipped.hasUnequippedPowerArmor, true);
    assert.equal(dataUnequipped.rigs.some(r => r.isPowerArmorRig), false);

    // Drukhari armor built-in rig: 12 mag-locks + 8 belt pockets, comfort shifted +1 (max normal)
    const druArmor = mkPowerArmor({ id: "dru1", name: "Латы Инкуба", system: { armorType: "drukhari", equipped: true, weight: 8 } });
    const druActor = mkActor({ items: [druArmor] });
    const druProf = resolveRigProfile(druArmor, druActor);
    assert.equal(druProf.isPowerArmorRig, true);
    assert.equal(druProf.isDrukhariRig, true);
    const druSlots = expandSlots(druArmor, druActor);
    const druMags = druSlots.filter(s => s.isMag);
    const druBelt = druSlots.filter(s => !s.isMag);
    assert.equal(druMags.length, 12);
    assert.equal(druBelt.length, 8);
    assert.equal(druMags.filter(s => s.comfort === "normal" && s.canQuickDraw).length, 9, "9 of 12 mag-locks become normal (incl. backbelt & shinfront)");
    assert.equal(druMags.filter(s => s.comfort === "awkward" && !s.canQuickDraw && !s.noMoveOnDraw).length, 3, "3 of 12 mag-locks shift from veryAwkward to awkward");
    assert.equal(druMags.filter(s => s.comfort === "veryAwkward").length, 0, "Drukhari armor has zero veryAwkward slots");
    assert.equal(druMags.find(s => s.paZone === "backbelt")?.comfort, "normal");
    assert.equal(druMags.find(s => s.paZone === "shinfront")?.comfort, "normal");
    assert.equal(druMags.find(s => s.paZone === "shinback")?.comfort, "awkward");
    assert.equal(druMags.find(s => s.paZone === "packback")?.comfort, "awkward");

    globalThis.game.actors.get = (id) => (id === druActor.id ? druActor : null);
    const druApp = new RigManager(druActor);
    const druData = druApp.getData();
    assert.equal(druData.rigs[0].isDrukhariRig, true);
    assert.equal(druData.rigs[0].paZoneMap.backbelt.tone, "mag");
    assert.equal(druData.rigs[0].paZoneMap.shinfront.tone, "mag");
    assert.equal(druData.rigs[0].paZoneMap.shinback.tone, "awk");
    assert.equal(druData.rigs[0].paZoneMap.packback.tone, "awk");
  } finally {
    globalThis.game = prevGame;
    globalThis.foundry = prevFoundry;
    globalThis.Application = prevApp;
  }
});

test("UserConfig filter removes starSystem/ship/vehicle/horde and preserves character/daemon/demonPrince", () => {
  assert.ok(NON_PLAYER_CHARACTER_TYPES.has("starSystem"));
  assert.equal(isSelectablePlayerCharacterActor({ id: "a1", type: "character" }), true);
  assert.equal(isSelectablePlayerCharacterActor({ id: "a2", type: "daemon" }), true);
  assert.equal(isSelectablePlayerCharacterActor({ id: "a3", type: "demonPrince" }), true);
  assert.equal(isSelectablePlayerCharacterActor({ id: "s1", type: "starSystem" }), false);
  assert.equal(isSelectablePlayerCharacterActor({ id: "s2", type: "ship" }), false);
  assert.equal(isSelectablePlayerCharacterActor({ id: "s3", type: "vehicle" }), false);
  assert.equal(isSelectablePlayerCharacterActor({ id: "s4", type: "horde" }), false);

  const actors = new Map([
    ["char1", { id: "char1", name: "Инквизитор", type: "character" }],
    ["dp1",   { id: "dp1",   name: "Демон-Принц", type: "demonPrince" }],
    ["sys1",  { id: "sys1",  name: "Система Каликсида", type: "starSystem" }],
    ["ship1", { id: "ship1", name: "Крейсер «Меч»", type: "ship" }]
  ]);

  // Lightweight DOM mock matching Foundry v14 UserConfig <select name="character"> with <optgroup>
  const mkOpt = (value) => ({
    value,
    removed: false,
    remove() { this.removed = true; }
  });
  const mkGroup = (label, opts) => ({
    label,
    opts,
    removed: false,
    querySelector(sel) { return sel === "option" ? this.opts.find(o => !o.removed) || null : null; },
    remove() { this.removed = true; }
  });

  const optBlank = mkOpt("");
  const optChar = mkOpt("char1");
  const optDp = mkOpt("dp1");
  const optSys = mkOpt("sys1");
  const optShip = mkOpt("ship1");
  const grpOwner = mkGroup("Владелец", [optChar, optDp, optShip]);
  const grpObserver = mkGroup("Наблюдатель", [optSys]);
  const select = {
    value: "sys1",
    querySelectorAll(sel) {
      if (sel === "option") return [optBlank, optChar, optDp, optShip, optSys].filter(o => !o.removed);
      if (sel === "optgroup") return [grpOwner, grpObserver].filter(g => !g.removed);
      return [];
    }
  };
  const root = {
    querySelectorAll(sel) {
      if (sel === 'select[name="character"]') return [select];
      return [];
    }
  };

  const removedCount = filterUserConfigCharacterOptions(root, actors);
  assert.equal(removedCount, 2, "Removed starSystem + ship");
  assert.equal(optSys.removed, true);
  assert.equal(optShip.removed, true);
  assert.equal(optChar.removed, false);
  assert.equal(optDp.removed, false);
  assert.equal(optBlank.removed, false);
  assert.equal(grpOwner.removed, false, "Owner optgroup still has valid characters");
  assert.equal(grpObserver.removed, true, "Observer optgroup removed once emptied");
  assert.equal(select.value, "", "Stale starSystem selection cleared");

  // preUpdateUser guard tests
  const warnings = [];
  const warn = (m) => warnings.push(m);

  // Rejects pure starSystem assignment
  assert.equal(guardUserCharacterUpdate({ character: "sys1" }, actors, warn), false);
  assert.equal(warnings.length, 1);

  // Strips starSystem when other user fields are also updated
  const mixed = { character: "sys1", color: "#c49c4e" };
  assert.equal(guardUserCharacterUpdate(mixed, actors, warn), undefined);
  assert.equal("character" in mixed, false);
  assert.equal(mixed.color, "#c49c4e");

  // Allows valid character, demonPrince, and clearing character
  assert.equal(guardUserCharacterUpdate({ character: "char1" }, actors, warn), undefined);
  assert.equal(guardUserCharacterUpdate({ character: "dp1" }, actors, warn), undefined);
  assert.equal(guardUserCharacterUpdate({ character: "" }, actors, warn), undefined);
  assert.equal(guardUserCharacterUpdate({ character: null }, actors, warn), undefined);

  // Source wiring check: hooks registered in document-lifecycle.mjs & template supports paBeltSides
  const lifecycleSrc = fs.readFileSync(path.join(ROOT, "module/hooks/document-lifecycle.mjs"), "utf8");
  assert.match(lifecycleSrc, /Hooks\.on\("renderUserConfig"/);
  assert.match(lifecycleSrc, /Hooks\.on\("preUpdateUser"/);
  const rigHbs = fs.readFileSync(path.join(ROOT, "templates/apps/rig-manager.hbs"), "utf8");
  assert.match(rigHbs, /isPowerArmorRig/);
  assert.match(rigHbs, /data-pa-belt-side/);
});
