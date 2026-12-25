// tests/block1-void-grid-vfx.test.mjs
// Комплексные тесты Блока 1C (Тактическая сетка пустотного боя) и Блока 1D (PIXI Combat VFX + Overwatch).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  VOID_GRID_SETTING_KEY,
  VOID_ARC_META,
  extractShipTacticalProfile,
  computeTurnTrajectories,
  computeVoidGridLayout,
  registerVoidTacticalGridSettings,
  isVoidTacticalGridEnabled,
  refreshVoidTacticalGrid,
  toggleVoidTacticalGrid,
  teardownVoidTacticalGrid,
  initVoidTacticalGrid
} from "../module/apps/void-tactical-grid.mjs";

import {
  COMBAT_VFX_SETTING_KEY,
  OVERWATCH_OVERLAY_SETTING_KEY,
  WEAPON_VFX_PRESETS,
  classifyWeaponVfx,
  computeOverwatchConeGeometry,
  playWeaponTracer,
  playShieldRipple,
  playWarpPulse,
  refreshOverwatchCones,
  clearOverwatchCones,
  handleCombatVfxEvent,
  handleVoidCombatFxEvent,
  registerCombatVfxSettings,
  initCombatVfx,
  teardownCombatVfx,
  getActiveCombatVfxCount
} from "../module/apps/combat-vfx.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeShipWeapon(id, name, { arc = "prow", wType = "macrobattery", range = 8, strength = 4, magazine = 0, damaged = false, status = "intact", shipProps = [] } = {}) {
  return {
    id, name, type: "component",
    system: {
      kind: "weapon", damaged, status, shipProps,
      weapon: { arc, wType, range, strength, magazine, damage: "1d10+2", crit: 5 }
    }
  };
}

function makeShipActor({ id = "ship-1", name = "Неустрашимый", shipType = "cruiser", speed = 0, turnArc = "", items = [], derived = null, voidShields = 2 } = {}) {
  const list = items.slice();
  list.get = (k) => list.find(i => i.id === k) || null;
  return {
    id, uuid: `Actor.${id}`, name, type: "ship",
    items: list,
    system: {
      shipType,
      voidShieldsDown: false,
      hull: turnArc ? { turnArc } : {},
      chars: { speed, manoeuvrability: 10, voidShields },
      ...(derived ? { derived } : {})
    }
  };
}

function createMockPixiEnv() {
  const createdContainers = [];
  const tickerFns = new Set();

  class MockContainer {
    constructor() {
      this.children = [];
      this.parent = null;
      this.destroyed = false;
      this.eventMode = "auto";
      this.interactiveChildren = true;
      this.position = { x: 0, y: 0, set: (x, y) => { this.position.x = x; this.position.y = y; } };
      createdContainers.push(this);
    }
    addChild(...nodes) {
      for (const n of nodes) {
        n.parent = this;
        this.children.push(n);
      }
      return nodes[0];
    }
    removeChild(node) {
      const idx = this.children.indexOf(node);
      if (idx >= 0) { this.children.splice(idx, 1); node.parent = null; }
      return node;
    }
    destroy({ children = false } = {}) {
      if (children) {
        for (const c of [...this.children]) c.destroy?.({ children: true });
      }
      this.children.length = 0;
      this.destroyed = true;
    }
  }

  class MockGraphics extends MockContainer {
    clear() { return this; }
    lineStyle() { return this; }
    beginFill() { return this; }
    endFill() { return this; }
    moveTo() { return this; }
    lineTo() { return this; }
    arc() { return this; }
    drawCircle() { return this; }
    drawRoundedRect() { return this; }
    beginHole() { return this; }
    endHole() { return this; }
    closePath() { return this; }
  }

  class MockText extends MockContainer {
    constructor(text, style) {
      super();
      this.text = String(text || "");
      this.style = style;
      this.width = this.text.length * 8;
      this.height = 16;
      this.anchor = { x: 0, y: 0, set: (x, y = x) => { this.anchor.x = x; this.anchor.y = y; } };
    }
  }

  const ticker = {
    add(fn) { tickerFns.add(fn); },
    remove(fn) { tickerFns.delete(fn); },
    tickAll() { for (const fn of [...tickerFns]) fn(); }
  };

  const controls = new MockContainer();
  const PIXI = {
    Container: MockContainer,
    Graphics: MockGraphics,
    Text: MockText,
    Ticker: { shared: ticker }
  };
  return { PIXI, controls, ticker, tickerFns, createdContainers };
}

// ═════════════════════════════════════════════════════════════════════════════
//  1. Архитектурные ограничения: лимит строк, слои, отсутствие кириллических \b/\w
// ═════════════════════════════════════════════════════════════════════════════

test("1. Architectural rules: <= 700 lines, clean L4 imports, zero Cyrillic \\b/\\w regexes", () => {
  const files = [
    "module/apps/void-tactical-grid.mjs",
    "module/apps/combat-vfx.mjs"
  ];
  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    const src = fs.readFileSync(abs, "utf8");
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines <= 700, `${rel} must be <= 700 lines, got ${lines}`);
    assert.equal(/\.\.\/(?:boot|seed)\//.test(src), false, `${rel} must not import from boot/ or seed/`);
    // Запрет кириллических \b или \w в регексах
    const regexLiterals = src.match(/\/(?:\\.|[^/\\\r\n])+\/[gimsuy]*/g) || [];
    for (const rx of regexLiterals) {
      if (/[А-Яа-яЁё]/.test(rx)) {
        assert.equal(/\\[bBwW]/.test(rx), false, `${rel} contains Cyrillic \\b/\\w regex: ${rx}`);
      }
    }
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  2. extractShipTacticalProfile — эскорты, фрегаты, крейсеры, линкоры, нова, торпеды
// ═════════════════════════════════════════════════════════════════════════════

test("2. extractShipTacticalProfile: escort/raider defaults when speed and turnArc are missing", () => {
  const raider = makeShipActor({ name: "Иконокласт", shipType: "raider" });
  const prof = extractShipTacticalProfile(raider);
  assert.equal(prof.shipType, "raider");
  assert.equal(prof.isEscort, true);
  assert.equal(prof.speedVU, 10);
  assert.equal(prof.halfMoveVU, 5);
  assert.equal(prof.turnDegree, 90);
  assert.equal(prof.maxWeaponRangeVU, 0);
  assert.deepEqual(prof.arcs, []);
  assert.equal(prof.ordnanceCount, 0);
  assert.equal(prof.squadronsCount, 0);
});

test("3. extractShipTacticalProfile: frigate narrow prow [-45, 45] & dorsal [-135, 135]", () => {
  const frigate = makeShipActor({
    name: "Меч", shipType: "frigate",
    items: [
      makeShipWeapon("w1", "Носовая макробатарея", { arc: "prow", wType: "macrobattery", range: 6 }),
      makeShipWeapon("w2", "Надпалубный лэнс", { arc: "dorsal", wType: "lance", range: 10 }),
      makeShipWeapon("w3", "Разбитая пушка", { arc: "port", wType: "macrobattery", range: 12, damaged: true })
    ]
  });
  const prof = extractShipTacticalProfile(frigate);
  assert.equal(prof.isEscort, true);
  assert.equal(prof.speedVU, 8);
  assert.equal(prof.turnDegree, 90);
  assert.equal(prof.maxWeaponRangeVU, 10);
  assert.equal(prof.arcs.length, 2);

  const prow = prof.arcs.find(a => a.key === "prow");
  assert.ok(prow);
  assert.equal(prow.shortLabel, "Н");
  assert.equal(prow.color, VOID_ARC_META.prow.color);
  assert.equal(prow.deg0, -45);
  assert.equal(prow.deg1, 45);
  assert.equal(prow.maxRangeVU, 6);

  const dorsal = prof.arcs.find(a => a.key === "dorsal");
  assert.ok(dorsal);
  assert.equal(dorsal.shortLabel, "НП");
  assert.equal(dorsal.deg0, -135);
  assert.equal(dorsal.deg1, 135);
  assert.equal(dorsal.maxRangeVU, 10);
});

test("4. extractShipTacticalProfile: cruiser wide prow [-135, 135], port/star/keel & effectiveDistance bonus", () => {
  const cruiser = makeShipActor({
    name: "Лунный", shipType: "cruiser", speed: 5, turnArc: "45°",
    items: [
      makeShipWeapon("w1", "Носовой лэнс", { arc: "prow", wType: "lance", range: 10, shipProps: [{ key: "effectiveDistance", rating: 2 }] }),
      makeShipWeapon("w2", "ЛБ батарея", { arc: "port", wType: "macrobattery", range: 8 }),
      makeShipWeapon("w3", "ПБ батарея", { arc: "star", wType: "macrobattery", range: 8 }),
      makeShipWeapon("w4", "Килевая турель", { arc: "keel", wType: "macrobattery", range: 5 })
    ]
  });
  const prof = extractShipTacticalProfile(cruiser);
  assert.equal(prof.isEscort, false);
  assert.equal(prof.speedVU, 5);
  assert.equal(prof.halfMoveVU, 3);
  assert.equal(prof.turnDegree, 45);
  assert.equal(prof.maxWeaponRangeVU, 12);

  const byKey = Object.fromEntries(prof.arcs.map(a => [a.key, a]));
  assert.deepEqual([byKey.prow.deg0, byKey.prow.deg1], [-135, 135]);
  assert.deepEqual([byKey.port.deg0, byKey.port.deg1], [-135, -45]);
  assert.deepEqual([byKey.star.deg0, byKey.star.deg1], [45, 135]);
  assert.deepEqual([byKey.keel.deg0, byKey.keel.deg1], [-180, 180]);
});

test("5. extractShipTacticalProfile: cruiser Nova Cannon & Torpedo Tubes keep narrow prow [-45, 45]", () => {
  const novaShip = makeShipActor({
    name: "Доминатор", shipType: "cruiser",
    items: [makeShipWeapon("nova1", "Нова-пушка", { arc: "prow", wType: "nova", range: 36, strength: 1 })]
  });
  const novaProf = extractShipTacticalProfile(novaShip);
  assert.equal(novaProf.hasNovaCannon, true);
  assert.deepEqual([novaProf.arcs[0].deg0, novaProf.arcs[0].deg1], [-45, 45]);
  assert.equal(novaProf.maxWeaponRangeVU, 36);

  const torpCruiser = makeShipActor({
    name: "Лунный ТА", shipType: "cruiser",
    items: [
      makeShipWeapon("t1", "Носовые ТА", { arc: "prow", wType: "torpedo", range: 0, strength: 6, magazine: 12 }),
      { id: "ammo1", type: "torpedo", name: "Плазменные торпеды", system: { quantity: 18 } }
    ]
  });
  const torpProf = extractShipTacticalProfile(torpCruiser);
  assert.deepEqual([torpProf.arcs[0].deg0, torpProf.arcs[0].deg1], [-45, 45]);
  assert.equal(torpProf.ordnanceCount, 18);
  assert.equal(torpProf.hasTorpedoes, true);
});

test("6. extractShipTacticalProfile: battleship wide prow torpedoes, launch bays & smallCraft squadrons", () => {
  const bb = makeShipActor({
    name: "Возмездие", shipType: "battleship", speed: 4, turnArc: "45°",
    items: [
      makeShipWeapon("t1", "Линкорные ТА", { arc: "prow", wType: "torpedo", strength: 9, magazine: 24 }),
      makeShipWeapon("b1", "Ангар ПБ", { arc: "star", wType: "bay", strength: 4 }),
      { id: "sc1", type: "smallCraft", name: "Фурии", system: { qty: 3, state: "ready" } },
      { id: "sc2", type: "smallCraft", name: "Стархоки", system: { qty: 2, state: "destroyed" } }
    ]
  });
  const prof = extractShipTacticalProfile(bb);
  assert.equal(prof.isEscort, false);
  assert.equal(prof.turnDegree, 45);
  assert.equal(prof.arcs.length, 1); // bay не попадает в дуги прямого огня
  assert.deepEqual([prof.arcs[0].deg0, prof.arcs[0].deg1], [-135, 135]);
  assert.equal(prof.ordnanceCount, 24);
  assert.equal(prof.squadronsCount, 3);
  assert.equal(prof.launchBayCount, 1);

  // Режим «на парах» (onFumes) снижает скорость до 1 ПЕ
  const fumes = extractShipTacticalProfile(makeShipActor({ shipType: "cruiser", derived: { onFumes: true, chars: { speed: 5 } } }));
  assert.equal(fumes.speedVU, 1);
  assert.equal(fumes.halfMoveVU, 1);
});

// ═════════════════════════════════════════════════════════════════════════════
//  3. computeTurnTrajectories & computeVoidGridLayout
// ═════════════════════════════════════════════════════════════════════════════

test("7. computeTurnTrajectories: straight half/full vectors, 1-VU ticks and ±45° / ±90° turn branches", () => {
  const cruiserTr = computeTurnTrajectories(
    { speedVU: 6, halfMoveVU: 3, turnDegree: 45, isEscort: false },
    { originX: 500, originY: 500, rotationDeg: 0, hullRadiusPx: 45, vuPx: 100 }
  );
  assert.equal(cruiserTr.halfMoveVU, 3);
  assert.equal(cruiserTr.remainingVU, 3);
  assert.ok(Math.abs(cruiserTr.pivot.x - 500) < 1e-6);
  assert.ok(Math.abs(cruiserTr.pivot.y - 200) < 1e-6);
  assert.ok(Math.abs(cruiserTr.straight.fullEnd.x - 500) < 1e-6);
  assert.ok(Math.abs(cruiserTr.straight.fullEnd.y - (-100)) < 1e-6);
  assert.equal(cruiserTr.straight.ticks.length, 6);
  assert.equal(cruiserTr.straight.ticks[2].isHalf, true);
  assert.equal(cruiserTr.straight.ticks[5].isFull, true);

  // Ветви разворота на ±45° длиной 300px из точки (500, 200)
  const expectedDiag = 300 * Math.SQRT1_2;
  assert.equal(cruiserTr.portTurn.angleDeg, -45);
  assert.ok(Math.abs(cruiserTr.portTurn.end.x - (500 - expectedDiag)) < 1e-5);
  assert.ok(Math.abs(cruiserTr.portTurn.end.y - (200 - expectedDiag)) < 1e-5);
  assert.equal(cruiserTr.starboardTurn.angleDeg, 45);
  assert.ok(Math.abs(cruiserTr.starboardTurn.end.x - (500 + expectedDiag)) < 1e-5);
  assert.ok(Math.abs(cruiserTr.starboardTurn.end.y - (200 - expectedDiag)) < 1e-5);

  // Эскорт, смотрящий на восток (rotationDeg = 90°), поворот 90°
  const escortTr = computeTurnTrajectories(
    { speedVU: 8, halfMoveVU: 4, turnDegree: 90, isEscort: true },
    { originX: 100, originY: 300, rotationDeg: 90, hullRadiusPx: 40, vuPx: 50 }
  );
  assert.ok(Math.abs(escortTr.pivot.x - 300) < 1e-6);
  assert.ok(Math.abs(escortTr.pivot.y - 300) < 1e-6);
  assert.ok(Math.abs(escortTr.portTurn.end.x - 300) < 1e-6);
  assert.ok(Math.abs(escortTr.portTurn.end.y - 100) < 1e-6);
  assert.ok(Math.abs(escortTr.starboardTurn.end.x - 300) < 1e-6);
  assert.ok(Math.abs(escortTr.starboardTurn.end.y - 500) < 1e-6);
});

test("8. computeVoidGridLayout: VU scaling, range rings, narrowSubArcs, toggles & ordnance markers", () => {
  const cruiser = makeShipActor({
    name: "Крейсер", shipType: "cruiser", speed: 6, turnArc: "45°",
    items: [
      makeShipWeapon("w1", "Носовые лэнсы", { arc: "prow", wType: "lance", range: 12 }),
      makeShipWeapon("w2", "Нова-пушка", { arc: "prow", wType: "nova", range: 10 }),
      { id: "t1", type: "torpedo", name: "Торпеды", system: { quantity: 8 } }
    ]
  });
  const shipTok = { id: "tok-ship", center: { x: 400, y: 400 }, w: 200, h: 100, document: { rotation: 0 }, actor: cruiser };
  const torpTok = { id: "tok-torp", name: "Залп торпед", center: { x: 650, y: 300 }, w: 60, h: 60, visible: true, document: { flags: { "warhammer-dbc": { voidOrdnance: { kind: "torpedo", label: "Торп. залп ×6" } } } } };
  const hiddenTok = { id: "tok-hid", name: "Торпеды скрытые", center: { x: 100, y: 100 }, w: 60, h: 60, visible: false };

  const layout = computeVoidGridLayout(shipTok, cruiser, {
    gridSize: 100, gridDistance: 2, gridUnits: "ПЕ",
    sceneTokens: [shipTok, torpTok, hiddenTok]
  });
  assert.equal(layout.isVU, true);
  assert.equal(layout.vuPx, 50);
  assert.equal(layout.unitLabel, "ПЕ");
  assert.equal(layout.hullRadiusPx, 90);
  assert.deepEqual(layout.rangeRings.map(r => r.vu), [5, 10, 12]);
  assert.equal(layout.arcs.length, 1);
  assert.equal(layout.arcs[0].narrowSubArcs.length, 1);
  assert.equal(layout.arcs[0].labelText, "Н ×2 · 12 ПЕ");
  assert.equal(layout.ordnance.badges.length, 1);
  assert.equal(layout.ordnance.badges[0].text, "ТОРП ×8");
  assert.equal(layout.ordnance.sceneMarkers.length, 1);
  assert.equal(layout.ordnance.sceneMarkers[0].label, "Торп. залп ×6");

  const stripped = computeVoidGridLayout(shipTok, cruiser, {
    gridSize: 100, gridDistance: 1, gridUnits: "м",
    showArcs: false, showRangeRings: false, showTurnArc: false, showOrdnance: false
  });
  assert.equal(stripped.isVU, false);
  assert.equal(stripped.arcs.length, 0);
  assert.equal(stripped.rangeRings.length, 0);
  assert.equal(stripped.trajectories, null);
  assert.equal(stripped.ordnance.badges.length, 0);
});

// ═════════════════════════════════════════════════════════════════════════════
//  4. classifyWeaponVfx — все 11 стилей вооружения и психосил
// ═════════════════════════════════════════════════════════════════════════════

test("9. classifyWeaponVfx: covers all 11 weapon & psychic styles with complete VFX specs", () => {
  const cases = [
    ["bolt",     { name: "Болтер Годвина", system: { weaponType: "bolt", weaponClass: "basic" } }, {}],
    ["las",      { name: "Лазган М36", system: { weaponType: "laser", damageType: "energy", damageSubtype: "ls" } }, {}],
    ["plasma",   { name: "Плазменная винтовка", system: { weaponType: "plasma", damageType: "energy" } }, {}],
    ["melta",    { name: "Мельтаган Марса", system: { weaponType: "melta", damageType: "energy" } }, {}],
    ["flame",    { name: "Тяжёлый огнемёт", system: { weaponType: "flame", special: "Flame, Spray" } }, {}],
    ["shuriken", { name: "Сюрикеновая катапульта", system: { weaponType: "shuriken", damageType: "rending" } }, {}],
    ["splinter", { name: "Осколочная винтовка", system: { weaponType: "splinter", damageType: "rending" } }, {}],
    ["lance",    { name: "Лэнс-батарея «Титан»", system: { kind: "weapon", weapon: { wType: "lance" } } }, {}],
    ["macro",    { name: "Макробатарея Марса", system: { kind: "weapon", weapon: { wType: "macrobattery" } } }, {}],
    ["psychic",  { name: "Кара Варпа", type: "psychicPower", system: {} }, { isPsychic: true }],
    ["melee",    { name: "Цепной меч Астартес", system: { weaponClass: "melee", weaponType: "chain" } }, {}]
  ];

  const seen = new Set();
  for (const [expectedStyle, weapon, opts] of cases) {
    const spec = classifyWeaponVfx(weapon, opts);
    seen.add(spec.style);
    assert.equal(spec.style, expectedStyle, `Expected ${expectedStyle} for ${weapon.name}`);
    assert.match(spec.primaryColor, /^#[0-9a-f]{6}$/i);
    assert.match(spec.coreColor, /^#[0-9a-f]{6}$/i);
    assert.match(spec.glowColor, /^#[0-9a-f]{6}$/i);
    assert.ok(spec.width > 0);
    assert.ok(spec.durationMs > 0);
    assert.ok(spec.count >= 1);
    assert.equal(typeof spec.isBeam, "boolean");
    assert.equal(typeof spec.isCone, "boolean");
  }
  assert.equal(seen.size, 11);
  assert.equal(Object.keys(WEAPON_VFX_PRESETS).length, 11);

  // Дополнительные пути классификации без объекта weapon (через opts)
  assert.equal(classifyWeaponVfx(null, { damageType: "energy" }).style, "las");
  assert.equal(classifyWeaponVfx(null, { subtype: "fl" }).style, "flame");
  assert.equal(classifyWeaponVfx(null, { subtype: "fl" }).isCone, true);
  assert.equal(classifyWeaponVfx(null, { props: ["melta"] }).style, "melta");
  assert.equal(classifyWeaponVfx(null, { props: ["melta"] }).isBeam, true);
  assert.equal(classifyWeaponVfx(null, { name: "Bright Lance" }).style, "lance");
  assert.equal(classifyWeaponVfx(null, { name: "Нова-пушка" }).style, "macro");
  assert.equal(classifyWeaponVfx(null, { isMelee: true, name: "Нож" }).style, "melee");
  assert.equal(classifyWeaponVfx(null, { isPsychic: true, name: "Молния" }).style, "psychic");
});

// ═════════════════════════════════════════════════════════════════════════════
//  5. computeOverwatchConeGeometry
// ═════════════════════════════════════════════════════════════════════════════

test("10. computeOverwatchConeGeometry: defaults, weapon lookup, clamping and targetPoint facing", () => {
  const actor = {
    id: "char-1",
    items: [
      { id: "w-bolter", name: "Болтер Годвина", system: { range: 16 } },
      { id: "w-long", name: "Снайперский длиннолаз", system: { range: 150 } }
    ]
  };
  const tok = { center: { x: 200, y: 300 }, w: 100, h: 100, document: { rotation: 0 }, actor };

  // Дефолтный конус 45°, без оружия, поворот 0° → юг (+Y = π/2)
  const base = computeOverwatchConeGeometry(tok, { active: true }, { gridSize: 100, gridDistance: 2, gridUnits: "м" });
  assert.deepEqual(base.origin, { x: 200, y: 300 });
  assert.equal(base.angleDeg, 45);
  assert.ok(Math.abs(base.directionRad - Math.PI / 2) < 1e-6);
  assert.equal(base.radiusPx, 600);
  assert.equal(base.label, "ПЕРЕХВАТ");

  // Оружие по weaponId и кастомный угол 60°, поворот 90° → запад (π)
  const armed = computeOverwatchConeGeometry(
    { ...tok, document: { rotation: 90 } },
    { active: true, weaponId: "w-bolter", coneAngle: 60, mode: "semi" },
    { gridSize: 100, gridDistance: 2 }
  );
  assert.equal(armed.angleDeg, 60);
  assert.ok(Math.abs(armed.directionRad - Math.PI) < 1e-6);
  assert.equal(armed.radiusPx, 800);
  assert.equal(armed.label, "ПЕРЕХВАТ · Болтер Годвина");

  // Очень дальнобойное оружие ограничивается до 10×gridSize для читаемости канваса
  const clamped = computeOverwatchConeGeometry(
    tok,
    { active: true, weaponId: "w-long" },
    { gridSize: 100, gridDistance: 2 }
  );
  assert.equal(clamped.weaponRangeMeters, 150);
  assert.equal(clamped.radiusPx, 1000);

  // Явная точка targetPoint задаёт точный угол направления
  const targeted = computeOverwatchConeGeometry(
    tok,
    { active: true, weaponName: "Плазмаган", targetPoint: { x: 400, y: 300 } },
    { gridSize: 100, gridDistance: 2 }
  );
  assert.ok(Math.abs(targeted.directionRad - 0) < 1e-6);
  assert.equal(targeted.label, "ПЕРЕХВАТ · Плазмаган");
});

// ═════════════════════════════════════════════════════════════════════════════
//  6. Безопасность в headless Node (без PIXI/canvas) + PIXI-жизненный цикл и zero leaks
// ═════════════════════════════════════════════════════════════════════════════

test("11. Headless Node safety: all lifecycle, VFX and teardown APIs no-op cleanly without browser/PIXI", async () => {
  assert.equal(registerVoidTacticalGridSettings(), false);
  assert.equal(registerCombatVfxSettings(), false);
  assert.equal(refreshVoidTacticalGrid(), null);
  assert.equal(refreshOverwatchCones(), 0);
  assert.equal(playWeaponTracer({ x: 0, y: 0 }, { x: 100, y: 100 }), null);
  assert.equal(playShieldRipple({ x: 50, y: 50 }), null);
  assert.equal(playWarpPulse({ x: 50, y: 50 }, { phenomena: true }), null);
  assert.equal(handleCombatVfxEvent({ kind: "attack" }), null);
  assert.equal(handleVoidCombatFxEvent({ kind: "criticalHit" }), null);

  const toggledOff = await toggleVoidTacticalGrid();
  assert.equal(toggledOff, false);
  assert.equal(isVoidTacticalGridEnabled(), false);
  const toggledOn = await toggleVoidTacticalGrid();
  assert.equal(toggledOn, true);

  assert.doesNotThrow(() => teardownVoidTacticalGrid());
  assert.doesNotThrow(() => clearOverwatchCones());
  assert.doesNotThrow(() => teardownCombatVfx());
  assert.equal(getActiveCombatVfxCount(), 0);
});

test("12. Mock-PIXI lifecycle: settings, non-interactive overlays, ticker cleanup, reduced motion & idempotent hooks", () => {
  const prev = {
    PIXI: globalThis.PIXI,
    canvas: globalThis.canvas,
    game: globalThis.game,
    Hooks: globalThis.Hooks,
    matchMedia: globalThis.matchMedia
  };

  try {
    const { PIXI, controls, ticker, tickerFns, createdContainers } = createMockPixiEnv();
    const settingsStore = new Map();
    const hookMap = new Map();

    globalThis.PIXI = PIXI;
    globalThis.game = {
      settings: {
        settings: settingsStore,
        register(ns, key, cfg) { settingsStore.set(`${ns}.${key}`, { ...cfg, value: cfg.default }); },
        get(ns, key) { return settingsStore.get(`${ns}.${key}`)?.value; },
        async set(ns, key, val) {
          const entry = settingsStore.get(`${ns}.${key}`);
          if (entry) entry.value = val;
        }
      }
    };
    globalThis.Hooks = {
      on(name, fn) {
        const list = hookMap.get(name) || [];
        list.push(fn);
        hookMap.set(name, list);
      }
    };

    // Регистрация настроек и идемпотентность
    assert.equal(registerVoidTacticalGridSettings(), true);
    assert.equal(registerVoidTacticalGridSettings(), false);
    assert.equal(settingsStore.get(`warhammer-dbc.${VOID_GRID_SETTING_KEY}`)?.scope, "client");
    assert.equal(settingsStore.get(`warhammer-dbc.${VOID_GRID_SETTING_KEY}`)?.default, true);

    assert.equal(registerCombatVfxSettings(), true);
    assert.equal(registerCombatVfxSettings(), false);
    assert.equal(settingsStore.get(`warhammer-dbc.${COMBAT_VFX_SETTING_KEY}`)?.scope, "client");
    assert.equal(settingsStore.get(`warhammer-dbc.${OVERWATCH_OVERLAY_SETTING_KEY}`)?.scope, "client");

    // Идемпотентность хуков
    assert.equal(initVoidTacticalGrid(), true);
    assert.equal(initVoidTacticalGrid(), false);
    assert.equal(initCombatVfx(), true);
    assert.equal(initCombatVfx(), false);
    assert.equal(hookMap.get("canvasTearDown").length, 2);

    const ship = makeShipActor({
      id: "s-1", name: "Неумолимый", shipType: "cruiser", speed: 6, turnArc: "45°",
      items: [makeShipWeapon("w1", "Лэнс", { arc: "prow", wType: "lance", range: 10 })]
    });
    const shipTok = { id: "t-ship", center: { x: 300, y: 300 }, w: 200, h: 100, visible: true, document: { id: "t-ship", uuid: "Scene.1.Token.t-ship", rotation: 0 }, actor: ship };
    const owActor = {
      id: "c-ow", uuid: "Actor.c-ow", name: "Стрелок", type: "character",
      flags: { "warhammer-dbc": { overwatch: { active: true, weaponName: "Болтер", coneAngle: 45 } } },
      items: []
    };
    const owTok = { id: "t-ow", center: { x: 700, y: 300 }, w: 100, h: 100, visible: true, document: { id: "t-ow", uuid: "Scene.1.Token.t-ow", rotation: 0 }, actor: owActor };

    globalThis.canvas = {
      ready: true,
      controls,
      app: { ticker },
      dimensions: { size: 100, distance: 1 },
      scene: { grid: { units: "ПЕ" } },
      tokens: { controlled: [shipTok], placeables: [shipTok, owTok] }
    };

    // Тактическая сетка рендерится без перехвата кликов и корректно уничтожает старый контейнер при перерисовке
    const lay1 = refreshVoidTacticalGrid();
    assert.ok(lay1);
    const gridNode1 = controls.children.find(c => c.name === "warhammer-dbc-void-tactical-grid");
    assert.ok(gridNode1);
    assert.equal(gridNode1.eventMode, "none");
    assert.equal(gridNode1.interactiveChildren, false);

    refreshVoidTacticalGrid();
    assert.equal(gridNode1.destroyed, true, "Previous grid container must be destroyed on redraw");
    teardownVoidTacticalGrid();
    assert.equal(controls.children.filter(c => c.name === "warhammer-dbc-void-tactical-grid").length, 0);

    // Конус Overwatch рендерится и очищается без утечек
    assert.equal(refreshOverwatchCones(), 1);
    const owNode = controls.children.find(c => c.name === "warhammer-dbc-overwatch-cones");
    assert.ok(owNode);
    assert.equal(owNode.eventMode, "none");
    assert.equal(owNode.interactiveChildren, false);

    // Боевые VFX через события combatVfx и voidCombatFx + все ветви рендера (beam/cone/melee/salvo/shield/warp)
    handleCombatVfxEvent({ kind: "attack", attackerTokenUuid: "Scene.1.Token.t-ship", targetTokenUuid: "Scene.1.Token.t-ow", weaponName: "Лазган" });
    handleCombatVfxEvent({ kind: "attack", attackerId: "s-1", targetId: "c-ow", weaponName: "Огнемёт" });
    handleCombatVfxEvent({ kind: "attack", attackerId: "s-1", targetId: "c-ow", isMelee: true, weaponName: "Цепной меч" });
    handleCombatVfxEvent({ kind: "attack", attackerId: "s-1", targetId: "c-ow", weaponName: "Болтер" });
    handleCombatVfxEvent({ kind: "shield", actorId: "c-ow", shieldKind: "power", blocked: false });
    handleCombatVfxEvent({ kind: "phenomena", actorId: "c-ow" });
    handleCombatVfxEvent({ kind: "psychic", casterId: "c-ow", targetId: "s-1" });
    handleVoidCombatFxEvent({ kind: "criticalHit", attackerId: "s-1", targetId: "s-1", critRoll: 5 });
    handleVoidCombatFxEvent({ kind: "damageControl", targetId: "s-1" });
    handleVoidCombatFxEvent({ kind: "lance", attackerId: "s-1", targetId: "c-ow" });

    assert.ok(getActiveCombatVfxCount() >= 10);
    assert.equal(tickerFns.size, getActiveCombatVfxCount());
    ticker.tickAll();

    // canvasTearDown обязан отменить все тикеры и уничтожить все VFX-контейнеры и конусы Overwatch
    teardownCombatVfx();
    assert.equal(getActiveCombatVfxCount(), 0);
    assert.equal(tickerFns.size, 0, "All PIXI ticker callbacks must be removed on teardown");
    assert.equal(owNode.destroyed, true);
    assert.equal(controls.children.length, 0);
    assert.ok(createdContainers.filter(c => c.name === "warhammer-dbc-combat-vfx").every(c => c.destroyed));

    // Проверяем авто-очистку тикера при естественном завершении анимации (u >= 1)
    const origPerfNow = globalThis.performance.now.bind(globalThis.performance);
    let fakeTime = 1000;
    globalThis.performance.now = () => fakeTime;
    try {
      const h = playWeaponTracer({ x: 0, y: 0 }, { x: 200, y: 0 }, classifyWeaponVfx(null, { name: "Болтер" }));
      assert.ok(h);
      assert.equal(getActiveCombatVfxCount(), 1);
      assert.equal(tickerFns.size, 1);
      fakeTime = 2000;
      ticker.tickAll();
      assert.equal(getActiveCombatVfxCount(), 0, "Completed VFX must auto-remove from active Set");
      assert.equal(tickerFns.size, 0, "Completed VFX must auto-remove from PIXI ticker");
      assert.equal(h.container.destroyed, true, "Completed VFX must destroy its PIXI container");
    } finally {
      globalThis.performance.now = origPerfNow;
    }

    // prefers-reduced-motion отключает таймерные VFX
    globalThis.matchMedia = () => ({ matches: true });
    assert.equal(playWeaponTracer({ x: 0, y: 0 }, { x: 200, y: 0 }, classifyWeaponVfx(null, { name: "Болтер" })), null);
    assert.equal(getActiveCombatVfxCount(), 0);
  } finally {
    teardownVoidTacticalGrid();
    teardownCombatVfx();
    globalThis.PIXI = prev.PIXI;
    globalThis.canvas = prev.canvas;
    globalThis.game = prev.game;
    globalThis.Hooks = prev.Hooks;
    globalThis.matchMedia = prev.matchMedia;
  }
});
