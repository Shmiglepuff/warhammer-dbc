import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { hudData } from "../module/apps/hud/view-data.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeItemsCollection(list) {
  const arr = [...list];
  const map = new Map(arr.map(i => [i.id, i]));
  arr.get = (id) => map.get(id) || null;
  return arr;
}

function makeWeapon(id, name, { equipped = true, weaponClass = "basic", damage = "1d10+5 E", penetration = 4, clip = 12, magazineCur = 12 } = {}) {
  return {
    id,
    name,
    type: "weapon",
    img: "",
    system: { equipped, weaponClass, damage, penetration, clip, magazineCur },
    getFlag() { return undefined; }
  };
}

function makeActor(weapons = [], flags = {}) {
  return {
    id: "a1",
    name: "Маркор",
    img: "assets/test.webp",
    isOwner: true,
    system: {
      wounds: { value: 18, max: 20, critical: 0 },
      fatigue: { value: 0, max: 4 },
      characteristics: { ws: { total: 50, bonus: 5 }, bs: { total: 55, bonus: 5 }, t: { total: 45, bonus: 4 } },
      skills: { dodge: { total: 50 }, parry: { total: 50 } },
      conditions: {}
    },
    items: makeItemsCollection(weapons),
    getFlag(scope, key) {
      return scope === "warhammer-dbc" ? flags[key] : undefined;
    }
  };
}

test("HUD weapon picker activates whenever actor has >1 weapons and caps inline rackSlots to 1 so icons never clip", () => {
  const d0 = hudData(makeActor([]));
  assert.equal(d0.weaponCount, 0);
  assert.equal(d0.hasWeaponPicker, false);
  assert.equal(d0.rackSlots.length, 0);

  const d1 = hudData(makeActor([makeWeapon("w1", "Болт-пистолет", { weaponClass: "pistol" })]));
  assert.equal(d1.weaponCount, 1);
  assert.equal(d1.hasWeaponPicker, false);
  assert.equal(d1.rackSlots.length, 1);
  assert.equal(d1.rackSlots[0].id, "w1");

  // 1 equipped + 1 stowed in gear => weaponCount === 2, "+" picker appears and includes stowed weapon
  const dMixed = hudData(makeActor([
    makeWeapon("w1", "Болт-пистолет", { equipped: true, weaponClass: "pistol" }),
    makeWeapon("w2", "Силовой топор", { equipped: false, weaponClass: "melee", damage: "1d10+8 E", penetration: 7 })
  ]));
  assert.equal(dMixed.weaponCount, 2);
  assert.equal(dMixed.hasWeaponPicker, true);
  assert.equal(dMixed.rackSlots.length, 1);
  assert.equal(dMixed.rackSlots[0].id, "w1");
  assert.equal(dMixed.allWeapons.length, 2);
  assert.equal(dMixed.allWeapons[0].id, "w1");
  assert.equal(dMixed.allWeapons[0].hand, "main");
  assert.equal(dMixed.allWeapons[1].id, "w2");
  assert.equal(dMixed.allWeapons[1].stowed, true);
  assert.ok(dMixed.allWeapons[1].meta.includes("1d10+8 E"));

  // 4 equipped weapons => rackSlots strictly capped at 1 (+ button is 2nd item, 49px total)
  const d4 = hudData(makeActor([
    makeWeapon("w1", "Болт-пистолет", { weaponClass: "pistol" }),
    makeWeapon("w2", "Пиломеч", { weaponClass: "melee" }),
    makeWeapon("w3", "Болтер", { weaponClass: "basic" }),
    makeWeapon("w4", "Мельтаган", { weaponClass: "basic" })
  ], { hudMainHand: "w3", hudOffHand: "w2" }));
  assert.equal(d4.weaponCount, 4);
  assert.equal(d4.hasWeaponPicker, true);
  assert.equal(d4.rackSlots.length, 1);
  assert.equal(d4.rackSlots[0].id, "w3");
  assert.deepEqual(d4.allWeapons.slice(0, 2).map(w => w.id), ["w3", "w2"]);

  // 2 stowed weapons (none equipped yet) => "+" picker appears without dead slots
  const dStowed = hudData(makeActor([
    makeWeapon("w1", "Нож", { equipped: false, weaponClass: "melee" }),
    makeWeapon("w2", "Лазпистолет", { equipped: false, weaponClass: "pistol" })
  ]));
  assert.equal(dStowed.hasWeaponPicker, true);
  assert.equal(dStowed.rackSlots.length, 0);
  assert.equal(dStowed.allWeapons.length, 2);
});

test("HUD template, wire, and CSS wire the weapon picker drawer and auto-equip stowed weapons", () => {
  const hudTpl = fs.readFileSync(path.join(ROOT_DIR, "templates/apps/hud.hbs"), "utf8");
  const hudCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-hud.css"), "utf8");
  const wireJs = fs.readFileSync(path.join(ROOT_DIR, "module/apps/hud/wire.mjs"), "utf8");

  assert.ok(hudTpl.includes('data-drawer="weapons"'), "HUD rack must render + button targeting weapons drawer");
  assert.ok(hudTpl.includes('data-panel="weapons"'), "HUD template must include weapons picker drawer");
  assert.ok(hudTpl.includes('data-weapon-hand="main"') && hudTpl.includes('data-weapon-hand="off"'), "Weapons drawer must expose explicit main/off hand buttons");
  assert.ok(hudCss.includes('.whx-bar[data-open="weapons"] .whx-drawer[data-panel="weapons"]'), "HUD CSS must open weapons drawer");
  assert.ok(wireJs.includes('"system.equipped": true'), "HUD wire assign() must auto-equip stowed weapons picked from gear");
  assert.ok(wireJs.includes('[data-weapon-hand]'), "HUD wire must bind explicit hand buttons");
});

test("Ship HUD places nameplate outside .whs-orb circular mask and centers both text and hull art", () => {
  const shipTpl = fs.readFileSync(path.join(ROOT_DIR, "templates/apps/ship-hud.hbs"), "utf8");
  const shipCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-ship-hud.css"), "utf8");

  assert.ok(
    /<\/div>\s*(?:{{!--[\s\S]*?--}}\s*)?<span class="whx-port-name whs-orb-name"/i.test(shipTpl),
    "Ship HUD .whs-orb-name must sit outside .whs-orb circular overflow:hidden mask"
  );
  const nameRule = shipCss.match(/\.whs-orb-name\s*\{([^}]*)\}/i)?.[1] || "";
  assert.ok(/left:\s*50%/i.test(nameRule), ".whs-orb-name must center at left: 50%");
  assert.ok(/right:\s*auto/i.test(nameRule) && /bottom:\s*auto/i.test(nameRule), ".whs-orb-name must reset right/bottom so it never stretches with .whx-port-name top");
  assert.ok(/transform:\s*translateX\(-50%\)/i.test(nameRule), ".whs-orb-name must keep translateX(-50%) centering");

  const hullRule = shipCss.match(/\.whs-hull-btn\s*\{([^}]*)\}/i)?.[1] || "";
  assert.ok(/left:\s*50%/i.test(hullRule) && /translate\(-50%,\s*-50%\)/i.test(hullRule), ".whs-hull-btn must center ship art cleanly inside orb");
});

test("Combat Tracker styles wide Create Combat button with crisp 9-slice rt-chat-btn instead of stretched rt-rail-btn", () => {
  const cbtCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-combat-wheel-reliquary.css"), "utf8");
  const baseCbtCss = fs.readFileSync(path.join(ROOT_DIR, "styles/ui/combat-tracker.css"), "utf8");

  assert.ok(
    !/:is\(#combat,\s*#combat-popout,\s*\.combat-sidebar\)\s*\.combat-tracker-header\s*:is\(button,\s*a\.combat-button/i.test(cbtCss),
    "Square rt-rail-btn rule must NOT blanket-match wide buttons inside .combat-tracker-header"
  );
  assert.ok(
    cbtCss.includes("button.icon, a.combat-button, .combat-control.icon"),
    "Square rt-rail-btn rule must be scoped to .icon / a.combat-button"
  );
  assert.ok(
    cbtCss.includes("button.combat-control-lg") && cbtCss.includes("--rt-chat-btn-url"),
    "Wide Create Combat button (.combat-control-lg) must use 9-slice --rt-chat-btn-url"
  );
  assert.ok(
    !/:is\(#combat,\s*#combat-popout,\s*\.combat-sidebar\)\s*:is\(#combat-controls,\s*\.combat-controls\)\s*:is\(button,\s*a\.combat-control\)\s*\{[^}]*font-family/i.test(baseCbtCss),
    "combat-tracker.css must NOT override font-family on .combat-controls .icon buttons (clobbers Font Awesome arrow glyphs)"
  );
});
