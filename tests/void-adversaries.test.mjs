import test from "node:test";
import assert from "node:assert/strict";
import { buildVoidAdversary, buildVoidAdversaries, buildVoidSquadron, selectVoidSquadron, rollOrkUpgrades } from "../module/seed/libraries/void-adversaries.mjs";
import { createVoidSquadron } from "../module/seed/void-squadron.mjs";
import { VOID_SHIP_PROFILES } from "../module/constants/void-adversaries-data.mjs";
import { VOID_BEASTS } from "../module/seed/libraries/void-beasts.mjs";
import { prepareShipData } from "../module/data/derived/ship.mjs";
import { crewRatingSkill } from "../module/constants/ship.mjs";
import { SMALL_CRAFT } from "../module/constants/small-craft.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { resolveCharFormula } from "../module/helpers/utils.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";

const NS = "warhammer-dbc";
const guns = actor => actor.items.filter(i=>i.system.kind==="weapon");

test("С. 215, 219 · схема Foundry сохраняет эффекты движения главы XVI", () => {
  const { talent, trait } = SYSTEM_DEFAULTS.Item;
  assert.equal(talent.effects.chargeAtRunSpeed, false);
  assert.equal(trait.effects.stationary, false);
  for (const npc of buildVoidAdversaries().filter(a => a.type === "character")) {
    for (const item of npc.items.filter(i => i.type === "talent" || i.type === "trait")) {
      for (const key of Object.keys(item.system.effects ?? {})) {
        assert.ok(key in SYSTEM_DEFAULTS.Item[item.type].effects, item.name + " / " + key);
      }
    }
  }
});

test("Глава XVI · поля профилей и переменная сила залпа доступны через модели Foundry", () => {
  const { Actor, Item } = SYSTEM_DEFAULTS;
  assert.equal(Actor.character.isDaemon, false);
  assert.equal(Item.component.weapon.strengthFormula, "");
  assert.equal(Item.component.weapon.strengthRollTwice, false);
  let count = 0;
  for (const profile of buildVoidAdversaries()) {
    for (const entry of [profile, ...profile.items]) {
      const defaults = entry === profile ? Actor[entry.type] : Item[entry.type];
      for (const key of ["book", "source"]) {
        if (entry.system[key]) assert.ok(key in defaults, entry.type + " / " + key);
      }
    }
    for (const gun of guns(profile)) {
      if (!gun.system.weapon.strengthFormula) continue;
      assert.match(gun.system.weapon.strengthFormula, /^1d5(?:[+]\d+)?$/);
      assert.equal(typeof gun.system.weapon.strengthRollTwice, "boolean");
      count++;
    }
  }
  assert.equal(count, 32);
});

test("С. 215, 219 · движение и урон с учётом S.b ровно один раз", () => {
  const [geist,tentacle,kraken] = ["ebon-geist","defensive-tentaculum","newborn-kraken"].map(id=>buildVoidAdversary(id));
  for (const npc of [geist,tentacle,kraken]) {
    prepareCharacterData(npc);
    const weapons = npc.items.filter(i=>i.type==="weapon");
    assert.ok(weapons.length>0);
    for (const {system} of weapons) {
      assert.match(system.damage,/\+S\.b$/);
      const damage = resolveCharFormula(system.damage,npc.system.characteristics);
      assert.ok(damage.endsWith(npc===geist ? "+3" : "+8"),damage);
    }
  }
  const m = geist.system.movement;
  assert.deepEqual([m.halfMove,m.move,m.charge,m.run],[8,16,48,48]);
  assert.equal(tentacle.system.movement.spd,0);
  assert.equal(kraken.system.groupSkills.operate[0].total,55);
});

test("Глава XVI · все 71 профиля и паспорт каждого корабля после расчёта листа", () => {
  const sources = buildVoidAdversaries();
  assert.equal(sources.length, 71);
  assert.equal(new Set(sources.map(a=>a.flags[NS].voidId)).size, 71);
  assert.equal(sources.filter(a=>a.system.origin==="Станции").length, 24);
  assert.deepEqual(sources.filter(a=>a.type==="character").map(a=>a.system.wounds.max), [18,20,20]);
  for (const p of [...VOID_SHIP_PROFILES, ...VOID_BEASTS]) {
    const actor = sources.find(a=>a.flags[NS].voidId===p.id);
    assert.equal(actor.flags[NS].voidPage, p.page);
    assert.equal(actor.type, "ship");
    assert.equal(actor.system.derived, undefined);
    prepareShipData(actor);
    prepareShipData(actor);
    const s = actor.system, d = s.derived, c = d.chars;
    const profile = {
      spd:c.speed, mn:c.manoeuvrability, dt:c.detection, arm:c.armour, vs:c.voidShields,
      hi:d.hullIntegrityMax, tr:c.turretRating, hdw:d.headway, turn:d.turnArc, wc:d.weaponCapacity,
      spc:[d.space.used,d.space.max], power:[d.power.used,d.power.generated],
      lc:d.lc.max, pc:d.pc.max, cp:d.cpMax, cm:s.crew.moraleMax+d.moraleMaxBonus, cr:crewRatingSkill(s.crew.rating)
    };
    assert.deepEqual(profile, p.stats, p.id);
    assert.ok(!d.wc.over && !d.overBudget, p.id);
    for(const [wType,itemType] of [["bay","smallCraft"],["torpedo","torpedo"]]) {
      if(guns(actor).some(g=>g.system.weapon.wType===wType)) assert.ok(actor.items.some(i=>i.type===itemType), p.id);
    }
  }
});

test("Рамилиес · четыре независимых массива щитов, 21 орудие, штатный бюджет", () => {
  const station = buildVoidAdversary("ramilies-star-fort");
  prepareShipData(station);
  const d = station.system.derived;
  assert.deepEqual([d.hullIntegrityMax, d.chars.voidShields, d.power.used, d.space.used], [400,16,192,157]);
  assert.equal(guns(station).length, 21);
  const shields = station.items.filter(i=>i.system.kind==="voidShield");
  assert.equal(shields.length,4);
  station.items = station.items.filter(i => i!==shields[0]);
  prepareShipData(station);
  assert.equal(station.system.derived.chars.voidShields, 12);
});

test("Эскадры · границы 1d10, независимые копии, права МИ", async () => {
  assert.deepEqual(Array.from({length:10},(_,i)=>buildVoidSquadron(i+1).length), [3,3,3,3,3,3,4,3,3,2]);
  for(const n of [0,11,1.5,"7"]) assert.throws(()=>selectVoidSquadron(n), RangeError);
  const ships = buildVoidSquadron(8);
  assert.ok(ships.every(s=>s.flags[NS].voidId==="chaos-infidel" && !s._folderPath));
  ships[0].items[0].system.hull.hullIntegrity = 1;
  prepareShipData(ships[1]);
  assert.equal(ships[1].system.derived.hullIntegrityMax, 36);
  const before = globalThis.game;
  try {
    globalThis.game = {user:{isGM:false}};
    await assert.rejects(createVoidSquadron(3), /ведущему/u);
  } finally { globalThis.game = before; }
});

test("Оснащение, орочьи улучшения и кланы · допустимые комбинации и ограничения", () => {
  const id = "attack-ship";
  assert.throws(()=>buildVoidAdversary(id, {weapons:[0,2,2]}), RangeError);
  assert.throws(()=>buildVoidAdversary(id, {weapons:[0,1,-1]}), RangeError);
  assert.ok(guns(buildVoidAdversary(id,{weapons:[0,1,3]})).length >= 3);
  assert.throws(()=>rollOrkUpgrades({clan:"snakebites"}), RangeError);
  for(let roll=1; roll<=10; roll++) {
    const result = rollOrkUpgrades({baseRoll:roll,capitalRoll:roll,isCapital:true,rok:true,clan:"snakebites"});
    assert.equal(result.length,3);
    assert.ok(result.every(v=>v.name));
  }
});

test("Эскадрильи · 17 профилей с. 118–119 и 4 некронских, редкость замены, альтернативная роль", () => {
  assert.equal(SMALL_CRAFT.length,21);
  const get = part => SMALL_CRAFT.find(c=>c.name.includes(part)).system;
  assert.ok(SMALL_CRAFT.every(c=>c.system.rarity===(c.name.includes("Пургио")?3:2)));
  assert.equal(get("Клешня Страха").squadronSize,15);
  assert.match(get("Орёл").props,/Holo-Shrouded/);
  assert.equal(get("Манта").crAlt,10);
  assert.equal(get("свежеватель").crAlt,4);
});
