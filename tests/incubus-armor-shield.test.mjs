// Встроенный Щит-Дефлектор 1–20/– Лат Инкуба и Клинкового Доспеха Инкуба
// (Книга Аэльдари: Ответвления): отображение в листе/HUD/экспорте и автобросок.
import test from "node:test";
import assert from "node:assert/strict";

import { AELDARI_ARMOR } from "../module/constants/aeldari-armor.mjs";
import {
  builtInArmorShieldFor, equippedArmorShieldEntries, equippedArmorShieldLabels
} from "../module/constants/drukhari-armor-fields.mjs";
import { buildShieldData } from "../module/sheets/helpers/combat-gear.mjs";
import { rollActiveShield } from "../module/combat/damage/shield-roll.mjs";
import { _rollInnateShield } from "../module/combat/shield.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";

const tpl = (nm) => {
  const t = AELDARI_ARMOR.find(a => a.name === nm);
  assert.ok(t, `Missing armor ${nm}`);
  return t;
};
const wear = (nm, id = "arm1", extra = {}) => {
  const t = tpl(nm);
  return { id, name: t.name, type: "armor", system: { ...t.system, equipped: true, ...extra } };
};
const itemsOf = (list) => {
  const arr = [...list];
  arr.get = (id) => arr.find(i => i.id === id) || null;
  arr.contents = arr;
  return arr;
};
const makeActor = (items, extraSys = {}) => ({
  id: "inc1", name: "Инкуб", type: "character",
  system: { ...extraSys }, flags: {},
  getFlag: () => undefined,
  items: itemsOf(items)
});

function withRollStub(total, fn) {
  const prev = { Roll: globalThis.Roll, ChatMessage: globalThis.ChatMessage, CONFIG: globalThis.CONFIG, game: globalThis.game };
  const messages = [];
  globalThis.Roll = class { constructor(f) { this.formula = f; this.total = total; } async evaluate() { return this; } };
  globalThis.ChatMessage = { getSpeaker: () => ({ alias: "Инкуб" }), create: async (d) => { messages.push(d); return d; } };
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  globalThis.game = { ...(prev.game || {}), settings: { get: () => "publicroll" }, user: { id: "gm", isGM: true } };
  return Promise.resolve().then(() => fn(messages)).finally(() => Object.assign(globalThis, prev));
}

test("builtInArmorShieldFor: Латы Инкуба и Клинковый Доспех Инкуба — Щит-Дефлектор 1–20/–; Боевой Костюм и Кабалитская — нет", () => {
  for (const nm of ["Латы Инкуба", "Клинковый Доспех Инкуба", "Incubus Warsuit", "Incubus Blade Armour"]) {
    const bsh = builtInArmorShieldFor({ type: "armor", name: nm });
    assert.ok(bsh, `${nm} must have a built-in shield`);
    assert.equal(bsh.key, "incubusDeflector");
    assert.equal(bsh.shieldType, "deflector");
    assert.equal(bsh.shieldNature, "technological");
    assert.equal(bsh.ratingMin, 1);
    assert.equal(bsh.ratingMax, 20);
    assert.equal(bsh.overloadThreshold, 0);
  }
  for (const nm of ["Боевой Костюм Инкуба", "Incubus Battlesuit", "Кабалитская Броня", "Призрачная Броня"]) {
    assert.equal(builtInArmorShieldFor({ type: "armor", name: nm }), null, `${nm} must not have a built-in shield`);
  }
  assert.equal(builtInArmorShieldFor({ type: "forcefield", name: "Латы Инкуба" }), null);
});

test("equippedArmorShieldEntries: только надетая броня; режим «Защитное поле» генератора тоже виден", () => {
  const plate = wear("Латы Инкуба", "p1");
  const off = { ...wear("Клинковый Доспех Инкуба", "p2"), system: { ...tpl("Клинковый Доспех Инкуба").system, equipped: false } };
  const ghost = wear("Призрачная Броня", "g1", { fieldMode: "protective", quality: "common" });
  const entries = equippedArmorShieldEntries([plate, off, ghost]);
  assert.deepEqual(entries.map(e => [e.item.id, e.innateKind, e.ratingMax, e.overloadThreshold]), [
    ["p1", "incubusDeflector", 20, 0],
    ["g1", "armorField", 35, 1]
  ]);
  const labels = equippedArmorShieldLabels([plate, ghost]);
  assert.match(labels[0], /^Латы Инкуба — Щит-Дефлектор \(20\/−\)$/);
  assert.match(labels[1], /Защитное поле \(35\/П:1\)/);
  assert.deepEqual(equippedArmorShieldLabels([off]), []);
});

test("buildShieldData: встроенный дефлектор виден в «Силовых полях» и как активный щит; уступает более сильному полю", () => {
  const plate = wear("Латы Инкуба", "p1");
  const d1 = buildShieldData(makeActor([plate]));
  const row = d1.gearForcefields.find(f => f.id === "p1");
  assert.ok(row, "armor shield must be listed in gearForcefields");
  assert.equal(row.isArmorBuiltIn, true);
  assert.equal(row.isInnate, true);
  assert.equal(row.innateKind, "incubusDeflector");
  assert.equal(row.canToggle, false);
  assert.equal(row.statusKey, "active");
  assert.equal(row.currentRating, 20);
  assert.equal(row.shieldType, "deflector");
  assert.match(row.name, /Щит-Дефлектор/);
  assert.equal(d1.activeShield?.id, "p1");
  assert.equal(d1.activeShield.currentRating, 20);
  assert.equal(d1.activeShield.overloadMax, 20);
  assert.equal(d1.inactiveShields.length, 0);

  const shadow = {
    id: "sf1", name: "Теневое Поле", type: "forcefield",
    system: { status: "active", equipped: true, ratingMin: 1, ratingMax: 85, currentRating: 85, overloadThreshold: 0, shieldType: "dome", shieldNature: "technological", quality: "common" }
  };
  const d2 = buildShieldData(makeActor([plate, shadow]));
  assert.equal(d2.gearForcefields.length, 2);
  assert.equal(d2.activeShield.id, "sf1");

  const unequipped = { ...plate, system: { ...plate.system, equipped: false } };
  const d3 = buildShieldData(makeActor([unequipped]));
  assert.equal(d3.gearForcefields.length, 0);
  assert.equal(d3.activeShield, null);
});

test("prepareCharacterData: надетые Латы Инкуба заполняют system.armorBuiltInShields", () => {
  const actor = {
    type: "character", name: "Инкуб",
    system: {
      race: "drukhari",
      characteristics: {
        ws: { base: 40, advance: 0 }, bs: { base: 40, advance: 0 }, s: { base: 30, advance: 0 }, t: { base: 35, advance: 0 },
        ag: { base: 45, advance: 0 }, int: { base: 35, advance: 0 }, per: { base: 35, advance: 0 }, wp: { base: 36, advance: 0 },
        fel: { base: 30, advance: 0 }, inf: { base: 20, advance: 0 }
      },
      wounds: { value: 12, max: 12, critical: 0 }, fatigue: { value: 0, max: 0 },
      fate: { value: 1, max: 1, base: 1 }, skills: {}, groupSkills: {}
    },
    _source: { system: { wounds: { max: 12 } } },
    items: [wear("Латы Инкуба", "p1")]
  };
  prepareCharacterData(actor);
  const list = actor.system.armorBuiltInShields || [];
  assert.equal(list.length, 1);
  assert.equal(Number(list[0].ratingMax ?? list[0].rating), 20);
});

test("rollActiveShield: дефлектор Лат Инкуба бросается автоматически, работает против ignoreDome и не перегружается", async () => {
  const actor = makeActor([wear("Латы Инкуба", "p1")]);
  await withRollStub(20, async (msgs) => {
    assert.deepEqual(await rollActiveShield(actor, {}), { blocked: true, overloaded: false });
    assert.match(msgs[0].content, /Щит-Дефлектор/);
  });
  await withRollStub(21, async () => {
    assert.deepEqual(await rollActiveShield(actor, {}), { blocked: false, overloaded: false });
  });
  await withRollStub(1, async () => {
    assert.deepEqual(await rollActiveShield(actor, { ignoreDome: true }), { blocked: true, overloaded: false });
    assert.equal(await rollActiveShield(actor, { distortionRating: 1 }), null, "Distortion ignores a non-exempt deflector");
  });
  const noArmor = makeActor([{ ...wear("Латы Инкуба", "p1"), system: { ...tpl("Латы Инкуба").system, equipped: false } }]);
  await withRollStub(1, async () => {
    assert.equal(await rollActiveShield(noArmor, {}), null);
  });
});

test("_rollInnateShield: ручной бросок называет конкретную броню; неактивный режим поля — предупреждение без броска", async () => {
  const blade = wear("Клинковый Доспех Инкуба", "b1");
  const actor = makeActor([blade, wear("Призрачная Броня", "g1")]);
  await withRollStub(15, async (msgs) => {
    const res = await _rollInnateShield(actor, "incubusDeflector", "b1");
    assert.equal(res.absorbed, true);
    assert.equal(res.overloaded, false);
    assert.equal(res.rating, 20);
    assert.match(msgs[0].content, /Клинковый Доспех Инкуба — Щит-Дефлектор/);
  });
  await withRollStub(15, async (msgs) => {
    assert.equal(await _rollInnateShield(actor, "armorField", "g1"), null);
    assert.equal(msgs.length, 0);
  });
});
