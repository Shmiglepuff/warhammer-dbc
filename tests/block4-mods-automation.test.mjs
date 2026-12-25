import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { getModEffects } from "../module/combat/weapon-mods.mjs";
import { collectItemSkillBonuses } from "../module/combat/armor-mods.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { applyDamageToActor } from "../module/combat/damage/apply-character.mjs";
import { rollActiveShield } from "../module/combat/damage/shield-roll.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { resolveAttackHit } from "../module/combat/attack/hit-roll.mjs";
import { applyAverageDamageFormula, rollAttackDamages } from "../module/combat/attack/damage-roll.mjs";
import { collectActorPsyMatrices, recordPsyMemoryCast, hasGalateaForceAccess } from "../module/combat/psy-matrices.mjs";
import { computePsyManifestPlan } from "../module/sheets/character/psy-rules.mjs";
import { buildAttackDialogModel } from "../module/sheets/character/attack-calc.mjs";
import { WEAPON_MODS_LIBRARY } from "../module/constants/weapon-mods-library.mjs";
import { ARMOR_MODS_LIBRARY } from "../module/constants/armor-mods-library.mjs";

const cloneWeaponMod = (name, installedOn, id = "wm1", extraSys = {}) => {
  const def = WEAPON_MODS_LIBRARY.find(m => m.name === name);
  assert.ok(def, `Weapon mod "${name}" must exist in WEAPON_MODS_LIBRARY`);
  return {
    id,
    type: "weaponMod",
    name: def.name,
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async setFlag(ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = v; },
    system: { ...structuredClone(def.system), installedOn, ...extraSys }
  };
};

const cloneArmorMod = (name, installedOn, id = "am1", extraSys = {}) => {
  const def = ARMOR_MODS_LIBRARY.find(m => m.name === name);
  assert.ok(def, `Armor mod "${name}" must exist in ARMOR_MODS_LIBRARY`);
  return {
    id,
    type: "armorMod",
    name: def.name,
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async setFlag(ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = v; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) { cur[parts[i]] ??= {}; cur = cur[parts[i]]; }
        cur[parts[parts.length - 1]] = v;
      }
    },
    system: { ...structuredClone(def.system), installedOn, ...extraSys }
  };
};

function makeActor(items = [], extraSys = {}, extraProps = {}) {
  const actor = {
    id: extraProps.id || "act1",
    uuid: extraProps.uuid || `Actor.${extraProps.id || "act1"}`,
    type: extraProps.type || "character",
    name: extraProps.name || "Test Actor",
    isOwner: true,
    items,
    effects: [],
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async setFlag(ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = v; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
    },
    system: {
      race: "human",
      archetype: "",
      patronGod: "",
      isPsyker: false,
      aeldariPaths: [],
      characteristics: {
        ws:  { base: 40, advances: 0, mod: 0 },
        bs:  { base: 40, advances: 0, mod: 0 },
        s:   { base: 40, advances: 0, mod: 0 },
        t:   { base: 40, advances: 0, mod: 0 },
        ag:  { base: 40, advances: 0, mod: 0 },
        int: { base: 40, advances: 0, mod: 0 },
        per: { base: 40, advances: 0, mod: 0 },
        wp:  { base: 50, advances: 0, mod: 0 },
        fel: { base: 40, advances: 0, mod: 0 },
        inf: { base: 30, advances: 0, mod: 0 }
      },
      psyker: { rating: 4, currentRating: 4, class: "bound" },
      corruption: { value: 0 },
      fate: { value: 0, max: 20 },
      wounds: { value: 20, max: 20, critical: 0 },
      encumbrance: { current: 0, max: 100 },
      movement: { halfMove: 0, move: 0, charge: 0, run: 0 },
      conditions: {},
      meleeStance: "standard",
      aiming: "none",
      size: 0,
      ...extraSys
    }
  };
  actor.items.get = id => actor.items.find(i => i.id === id);
  return actor;
}

function makeArmor(id = "arm1", ap = 6, extraSys = {}, name = "Carapace Armor") {
  return {
    id,
    type: "armor",
    name,
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    system: {
      equipped: true,
      armorType: "carapace",
      quality: "common",
      head: ap,
      body: ap,
      leftArm: ap,
      rightArm: ap,
      leftLeg: ap,
      rightLeg: ap,
      weight: 10,
      armorProps: [],
      ...extraSys
    }
  };
}

function makeWeapon(id = "wpn1", extraSys = {}, name = "Test Blade") {
  return {
    id,
    type: "weapon",
    name,
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) { cur[parts[i]] ??= {}; cur = cur[parts[i]]; }
        cur[parts[parts.length - 1]] = v;
      }
    },
    system: {
      equipped: true,
      weaponClass: "melee",
      weaponType: "blade",
      damage: "1d10+5",
      damageType: "rending",
      penetration: 4,
      range: 0,
      rof: { single: 1, semi: 0, full: 0 },
      magazineMax: 0,
      magazineCur: 0,
      quality: "common",
      weaponProps: [],
      ...extraSys
    }
  };
}

function stubFoundryEnv({ fixedRoll = 20, actors = [] } = {}) {
  const prevRoll = globalThis.Roll;
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const prevConfig = globalThis.CONFIG;
  const prevUi = globalThis.ui;
  const messages = [];

  globalThis.Roll = class FakeRoll {
    constructor(formula) { this.formula = String(formula); this.terms = []; }
    async evaluate() {
      const f = this.formula.trim();
      if (/^\d+$/.test(f)) {
        this.total = Number(f);
      } else if (/^[\d\s+\-*()]+$/.test(f)) {
        // Pure arithmetic expression (e.g. "5 + 5 + 4" from Перераспределитель Кинетики)
        this.total = Function(`"use strict"; return (${f});`)();
      } else {
        this.total = fixedRoll;
      }
      return this;
    }
    async render() { return `<div>${this.total}</div>`; }
  };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ alias: actor?.name || "System" }),
    async create(data) { messages.push(data); return data; }
  };
  const actorMap = new Map(actors.map(a => [a.id, a]));
  globalThis.game = {
    settings: { get: () => false },
    user: { targets: new Set() },
    actors: {
      get: id => actorMap.get(id) || null,
      find: fn => actors.find(fn) || null,
      [Symbol.iterator]: () => actors[Symbol.iterator]()
    },
    scenes: { active: null },
    combat: null
  };
  globalThis.CONFIG = { sounds: { dice: "" } };
  globalThis.ui = { notifications: { warn() {}, error() {}, info() {} } };

  return {
    messages,
    restore() {
      globalThis.Roll = prevRoll;
      globalThis.ChatMessage = prevChat;
      globalThis.game = prevGame;
      globalThis.CONFIG = prevConfig;
      globalThis.ui = prevUi;
    }
  };
}

test("Block 4: Drukhari pain weapon mods grant Pain on pierced hit, respect living targets, and track Болевой Проводник once per target", async () => {
  const wpn = makeWeapon("w1", { weaponClass: "melee", damage: "1d10+4" }, "Спиральный Клинок");
  const mChannels = cloneWeaponMod("Болевые Каналы", "w1", "wm1");
  const mThief = cloneWeaponMod("Похититель Боли", "w1", "wm2");
  const mConductor = cloneWeaponMod("Болевой Проводник", "w1", "wm3");
  const mEngine = cloneWeaponMod("Болевой Двигатель", "w1", "wm4");

  const drukhari = makeActor([wpn, mChannels, mThief, mConductor, mEngine], {
    race: "drukhari",
    fate: { value: 2, max: 20 }
  }, { id: "druk1", name: "Заэлис" });
  // Keep the derived W.b high enough to test all three gains before hitting the cap.
  drukhari.system.characteristics.wp.base = 90;
  prepareCharacterData(drukhari);
  assert.ok(drukhari.system.fate.max >= 9);

  const prof = buildAttackProfile(drukhari, wpn, "melee", {});
  assert.equal(prof.painOnHit, 1);
  assert.equal(prof.painOnLiving, 1);
  assert.equal(prof.painBonus, 1);
  assert.equal(prof.wp.reliabilityScore, -1); // Болевые Каналы −1 надёжности
  assert.equal(prof.modFx.condMods.some(c => c.painCost === 5), true);

  const livingTarget = makeActor([], { wounds: { value: 20, max: 20, critical: 0 } }, { id: "tgt1", name: "Гвардеец" });
  prepareCharacterData(livingTarget);

  const machineTarget = makeActor(
    [{ id: "tr1", type: "trait", name: "Machine (4)", system: {} }],
    { wounds: { value: 20, max: 20, critical: 0 } },
    { id: "tgt2", name: "Сервитор" }
  );
  prepareCharacterData(machineTarget);

  const env = stubFoundryEnv({ fixedRoll: 20, actors: [drukhari, livingTarget, machineTarget] });
  try {
    // 1st hit on living target: +1 (Каналы) +1 (Похититель) +1 (Проводник) = +3 Pain (2 → 5)
    await applyDamageToActor(livingTarget, {
      rawDamage: 12,
      penetration: 4,
      hitLocation: "Торс",
      attackerName: drukhari.name,
      attackerActor: drukhari,
      painOnHit: prof.painOnHit,
      painOnLiving: prof.painOnLiving,
      painBonus: prof.painBonus
    });
    assert.equal(drukhari.system.fate.value, 5);

    // 2nd hit on SAME living target: Болевой Проводник already fired → +2 Pain (5 → 7)
    await applyDamageToActor(livingTarget, {
      rawDamage: 12,
      penetration: 4,
      hitLocation: "Торс",
      attackerName: drukhari.name,
      attackerActor: drukhari,
      painOnHit: prof.painOnHit,
      painOnLiving: prof.painOnLiving,
      painBonus: prof.painBonus
    });
    assert.equal(drukhari.system.fate.value, 7);

    // Hit on Machine target: Похититель Боли does NOT fire, Каналы (+1) + Проводник (+1 first time on tgt2) = +2 (7 → 9)
    await applyDamageToActor(machineTarget, {
      rawDamage: 14,
      penetration: 4,
      hitLocation: "Торс",
      attackerName: drukhari.name,
      attackerActor: drukhari,
      painOnHit: prof.painOnHit,
      painOnLiving: prof.painOnLiving,
      painBonus: prof.painBonus
    });
    assert.equal(drukhari.system.fate.value, 9);
  } finally {
    env.restore();
  }
});

test("Block 4: condMods extensions, average damage, non-stacking materials, Galatea, Witch Matrix, Storm Field, and Singer's Reach", async () => {
  // 1) Перераспределитель Кинетики: 1d10 + 5 → 5 + 5 = 10
  assert.equal(applyAverageDamageFormula("1d10 + 5"), "5 + 5");
  assert.equal(applyAverageDamageFormula("2d10 + 1d5 + 3"), "10 + 2 + 3");

  const wKin = makeWeapon("wk", { weaponClass: "basic", damage: "1d10+5", penetration: 4, rof: { single: 1, semi: 0, full: 0 } }, "Сюрикен-катапульта");
  const mKin = cloneWeaponMod("Перераспределитель Кинетики", "wk", "mk1");
  const mSpray = cloneWeaponMod("Модуль Распыления", "wk", "mk2");
  const mVec = cloneWeaponMod("Векторная Отдача", "wk", "mk3");
  const mSinger = cloneWeaponMod("Досягаемость Певца", "wk", "mk4");
  const ael = makeActor([wKin, mKin, mSpray, mVec, mSinger], { race: "craftworld" });
  prepareCharacterData(ael);

  const sprayCond = mSpray.system.effects.condMods[0];
  const vecCond = mVec.system.effects.condMods[0];
  const profKin = buildAttackProfile(ael, wKin, "single", { condMods: [sprayCond, vecCond] });
  assert.equal(profKin.avgDamage, true);
  assert.equal(profKin.condPenMult, 0.5);
  assert.equal(profKin.condEvadeCost, 2);

  const env = stubFoundryEnv({ fixedRoll: 15, actors: [ael] });
  try {
    const hitRes = await resolveAttackHit(ael, wKin, profKin, { charKey: "bs", threshold: 60, rofMode: "single", opts: { forcedRoll: 15, skipAmmo: true } });
    const dmgRes = await rollAttackDamages(ael, wKin, profKin, hitRes, { threshold: 60, rofMode: "single", opts: {} });
    assert.equal(dmgRes.pen, 2); // 4 * 0.5 = 2 (Модуль Распыления)
    assert.equal(dmgRes.damageRolls[0].total, 10); // 1d10 avg (5) + 5 = 10
  } finally {
    env.restore();
  }

  // Досягаемость Певца: −20 Stealth
  const skillB = collectItemSkillBonuses(ael, { skill: "stealth" });
  assert.equal(skillB.flatBonus, -20);

  // 2) Открытый Механизм + Двухниточная (extraSwiftHit) & Штормовое Поле (100% powerFieldChance)
  const wMelee = makeWeapon("wm", { weaponClass: "melee", damage: "1d10+3", weaponProps: [{ key: "powerField" }] }, "Силовой меч");
  const mOpen = cloneWeaponMod("Открытый Механизм", "wm", "mo1");
  const mStorm = cloneWeaponMod("Штормовое Поле", "wm", "mo2");
  const fighter = makeActor([wMelee, mOpen, mStorm], { characteristics: { ...makeActor().system.characteristics, ws: { base: 60, advances: 0, mod: 0 } } });
  prepareCharacterData(fighter);
  const profSw = buildAttackProfile(fighter, wMelee, "melee", { isSwift: true });
  assert.equal(profSw.extraSwiftHit, 1);
  assert.equal(profSw.powerFieldChance, 100);

  const env2 = stubFoundryEnv({ fixedRoll: 20, actors: [fighter] });
  try {
    // WS 60, forcedRoll 20 → deg = 5 → Swift = ceil(5/2) = 3 + 1 (Открытый Механизм) = 4 hits!
    const hSw = await resolveAttackHit(fighter, wMelee, profSw, { charKey: "ws", threshold: 60, rofMode: "melee", opts: { forcedRoll: 20, isSwift: true } });
    assert.equal(hSw.hitsCount, 4);
  } finally {
    env2.restore();
  }

  // 3) Materials non-stacking (modGroup === "materials")
  const wMat = makeWeapon("wmat", { weaponClass: "melee" }, "Топор");
  const mat1 = { id: "mt1", type: "weaponMod", name: "Материал A", system: { installedOn: "wmat", modGroup: "materials", effects: { damageMod: 2, penMod: 1 } } };
  const mat2 = { id: "mt2", type: "weaponMod", name: "Материал B", system: { installedOn: "wmat", modGroup: "materials", effects: { damageMod: 3, penMod: 2 } } };
  const actMat = makeActor([wMat, mat1, mat2]);
  const fxMat = getModEffects(actMat, wMat);
  assert.equal(fxMat.damageMod, 3); // Math.max(2, 3), NOT 5
  assert.equal(fxMat.penMod, 2);    // Math.max(1, 2), NOT 3

  // 4) Ведьмина Матрица (penSet: 7, noForcePen: true) & Матрица Галатея (Sorcerer Force access)
  const wForce = makeWeapon("wf", { weaponClass: "melee", penetration: 2, weaponProps: [{ key: "force" }] }, "Психосиловой меч");
  const mWitch = cloneWeaponMod("Ведьмина Матрица", "wf", "mw1");
  const mGalatea = cloneWeaponMod("Матрица Галатея", "wf", "mg1");
  const sorcerer = makeActor([wForce, mWitch, mGalatea], {
    isPsyker: false,
    archetype: "Чародей Тысячи Сынов",
    psyker: { rating: 5, currentRating: 5 }
  });
  prepareCharacterData(sorcerer);
  assert.equal(hasGalateaForceAccess(sorcerer, wForce), true);
  const profForce = buildAttackProfile(sorcerer, wForce, "melee", {});
  assert.equal(profForce.isPsyker, true);
  assert.equal(profForce.effPen0, 7);
  assert.equal(profForce.noForcePen, true);
});

test("Block 4: Безопасная Гарда (+2 arm AP in melee), Брутальное Экранирование (1-25 deflector), and Решетка Щита (1-35 defensive dome)", async () => {
  const sword = makeWeapon("sw1", { weaponClass: "melee" }, "Сабля");
  const guardMod = cloneWeaponMod("Безопасная Гарда", "sw1", "sg1");
  const arm = makeArmor("arm1", 5);
  const actor = makeActor([sword, guardMod, arm]);
  prepareCharacterData(actor);

  assert.equal(actor.system.absorption.safeGuardArmAp, 2);
  const meleeArm = calculateDamageAbsorption(actor, { rawDamage: 15, penetration: 0, hitLocation: "П. Рука", isMelee: true });
  assert.equal(meleeArm.armorAP, 7); // 5 + 2
  const rangedArm = calculateDamageAbsorption(actor, { rawDamage: 15, penetration: 0, hitLocation: "П. Рука", isMelee: false });
  assert.equal(rangedArm.armorAP, 5); // no Safe Guard vs ranged
  const meleeBody = calculateDamageAbsorption(actor, { rawDamage: 15, penetration: 0, hitLocation: "Торс", isMelee: true });
  assert.equal(meleeBody.armorAP, 5); // arms only

  // Брутальное Экранирование (1–25 deflector)
  const shield = makeWeapon("sh1", { weaponClass: "melee", shieldAP: 4, shieldZones: "Т+Р1+Р2" }, "Башенный щит");
  const brutal = cloneWeaponMod("Брутальное Экранирование", "sh1", "br1");
  const shActor = makeActor([shield, brutal]);
  prepareCharacterData(shActor);

  const env = stubFoundryEnv({ fixedRoll: 20, actors: [shActor] });
  try {
    const resBlock = await rollActiveShield(shActor, { armorKey: "body" });
    assert.equal(resBlock?.blocked, true); // roll 20 <= 25
    const resIgnored = await rollActiveShield(shActor, { armorKey: "body", ignoreHandShield: true });
    assert.equal(resIgnored, null); // bypassed when hand shield is ignored
  } finally {
    env.restore();
  }

  // Решетка Щита (1–35 dome in defensive stance only)
  const spear = makeWeapon("sp1", { weaponClass: "melee" }, "Эльдарское копьё");
  const lattice = cloneWeaponMod("Решетка Щита", "sp1", "lt1");
  const latActor = makeActor([spear, lattice], { meleeStance: "standard" });
  prepareCharacterData(latActor);

  const env2 = stubFoundryEnv({ fixedRoll: 30, actors: [latActor] });
  try {
    const stdRes = await rollActiveShield(latActor, { armorKey: "body" });
    assert.equal(stdRes, null); // NOT active in standard stance
    latActor.system.meleeStance = "defensive";
    const defRes = await rollActiveShield(latActor, { armorKey: "body" });
    assert.equal(defRes?.blocked, true); // roll 30 <= 35
    const noDomeRes = await rollActiveShield(latActor, { armorKey: "body", ignoreDome: true });
    assert.equal(noDomeRes, null); // dome ignored
  } finally {
    env2.restore();
  }
});

test("Block 4: Аблативная AP degradation (5 → 4 → ... → 0) with hand-shield priority, plus Открытые Сочленения, Гребень, Шипы, and Порты Авточувств", async () => {
  // 1) Ablative on armor & shield — shield degrades first!
  const arm = makeArmor("arm1", 6);
  const ablArm = cloneArmorMod("Аблативная", "arm1", "abla1");
  const sealMod = cloneArmorMod("Герметизирующая Пена", "arm1", "seal1");
  const shield = makeWeapon("sh1", { weaponClass: "melee", shieldAP: 4, shieldZones: "Т+Р1" }, "Баклер");
  const ablSh = cloneArmorMod("Аблативная", "sh1", "abls1");
  const target = makeActor([arm, ablArm, sealMod, shield, ablSh], {}, { id: "t_abl" });
  prepareCharacterData(target);

  assert.equal(target.system.absorption.sealRetainOnPierce, true);
  assert.equal(target.system.shieldArmor.body, 9); // shield 4 + ablative 5
  assert.equal(target.system.absorption.armorOnly.body, 20); // armor 6 + ablative 5 + shield 9 = 20

  const env = stubFoundryEnv({ fixedRoll: 50, actors: [target] });
  try {
    await applyDamageToActor(target, { rawDamage: 10, penetration: 0, hitLocation: "Торс" });
    assert.equal(ablSh.getFlag("warhammer-dbc", "ablativeDegraded"), 1);
    assert.equal(ablArm.getFlag("warhammer-dbc", "ablativeDegraded") ?? 0, 0);

    // Hit on leg (not covered by shield "Т+Р1") degrades armor's Ablative!
    await applyDamageToActor(target, { rawDamage: 10, penetration: 0, hitLocation: "П. Нога" });
    assert.equal(ablArm.getFlag("warhammer-dbc", "ablativeDegraded"), 1);
    prepareCharacterData(target);
    assert.equal(target.system.absorption.armorOnly.rightLeg, 10); // 6 + (5 - 1) = 10
  } finally {
    env.restore();
  }

  // 2) Открытые Сочленения (+10 joint), Гребень (+5 head), Шипы (+10 blade), Порты Авточувств + Омни-Прицел
  const tgtArm = makeArmor("ta1", 6);
  const mJoint = cloneArmorMod("Открытые Сочленения", "ta1", "mj1");
  const mCrest = cloneArmorMod("Гребень", "ta1", "mc1");
  const mSpikes = cloneArmorMod("Шипы", "ta1", "ms1");
  const tgt = makeActor([tgtArm, mJoint, mCrest, mSpikes], {}, { id: "t_mod" });
  prepareCharacterData(tgt);

  assert.equal(tgt.system.armorQualityMods.jointAimMod, 10);
  assert.equal(tgt.system.armorQualityMods.headAimMod, 5);
  assert.equal(tgt.system.absorption.spikedArmor, true);

  const blade = makeWeapon("bl1", { weaponClass: "melee", weaponType: "blade" }, "Цепной меч");
  const gun = makeWeapon("gn1", { weaponClass: "basic", weaponType: "bolter", range: 100, rof: { single: 1, semi: 2, full: 0 } }, "Болтер");
  const mPorts = cloneWeaponMod("Порты Авточувств", "gn1", "mp1");
  const mOmni = cloneWeaponMod("Омни-Прицел", "gn1", "mo1");
  const attacker = makeActor([blade, gun, mPorts, mOmni], { aiming: "none" }, { id: "atk1" });
  prepareCharacterData(attacker);

  const env3 = stubFoundryEnv({ fixedRoll: 20, actors: [attacker, tgt] });
  globalThis.game.user.targets = new Set([{ actor: tgt }]);
  try {
    const fakeSheet = { actor: attacker, _getFatiguePenalty: () => 0 };
    const meleeModel = buildAttackDialogModel(fakeSheet, blade, {});
    const headOpt = meleeModel.aimTargets.find(t => t.value === "head");
    const jointOpt = meleeModel.aimTargets.find(t => t.value === "joint");
    assert.equal(headOpt?.penalty, -15);  // -20 + 5 (Гребень)
    assert.equal(jointOpt?.penalty, -30); // -40 + 10 (Открытые Сочленения)
    assert.equal(meleeModel.specificMods.some(m => /Шипы цели/.test(m.label) && m.value === 10 && m.autoCheck), true);

    const gunModel = buildAttackDialogModel(fakeSheet, gun, {});
    assert.equal(gunModel.aimingBonus, 5); // Порты Авточувств apply Омни-Прицел aimMod (+5) without aiming!
    assert.equal(gunModel.specificMods.find(m => m.label === "Дальняя дистанция")?.value, 0);
    assert.equal(gunModel.commonMods.find(m => m.label === "Тьма")?.value, 0);
    assert.equal(gunModel.commonMods.find(m => m.label === "Дым / туман")?.value, 0);
    assert.equal(gunModel.commonMods.find(m => m.label === "Цель бежит")?.value, 0);
  } finally {
    env3.restore();
  }
});

test("Block 4: Chaos armor mods (patron-gated) and Aeldari armor mods", async () => {
  // 1) Робы Мучения (Slaanesh)
  const armS = makeArmor("as1", 4);
  const mTorment = cloneArmorMod("Робы Мучения", "as1", "mt1");
  const noPatron = makeActor([armS, mTorment], { patronGod: "" });
  prepareCharacterData(noPatron);
  assert.equal(noPatron.system.absorption.chaosTorment, false);

  const slaanesh = makeActor([armS, mTorment], { patronGod: "slaanesh", wounds: { value: 20, max: 20, critical: 0 } });
  prepareCharacterData(slaanesh);
  assert.equal(slaanesh.system.absorption.chaosTorment, true);

  const bodyCalc = calculateDamageAbsorption(slaanesh, { rawDamage: 12, penetration: 4, hitLocation: "Торс" });
  assert.equal(bodyCalc.rawDamage, 13); // +1 incoming damage
  const headCalc = calculateDamageAbsorption(slaanesh, { rawDamage: 12, penetration: 4, hitLocation: "Голова" });
  assert.equal(headCalc.rawDamage, 12); // NOT head

  const env = stubFoundryEnv({ fixedRoll: 50, actors: [slaanesh] });
  try {
    await applyDamageToActor(slaanesh, { rawDamage: 12, penetration: 4, hitLocation: "Торс" });
    assert.equal(slaanesh.getFlag("warhammer-dbc", "tormentStacks"), 1);
    prepareCharacterData(slaanesh);
    assert.equal(slaanesh.system.characteristics.ws.total, 45); // 40 + 5
    assert.equal(slaanesh.system.characteristics.ag.total, 45);
  } finally {
    env.restore();
  }

  // 2) Сбруя Ярости (Khorne + Frenzy): Regen(4) & Crit Effect −20
  const armK = makeArmor("ak1", 4);
  const mFury = cloneArmorMod("Сбруя Ярости", "ak1", "mf1");
  const khorne = makeActor([armK, mFury], {
    patronGod: "khorne",
    conditions: { frenzy: true },
    wounds: { value: 2, max: 20, critical: 0 }
  });
  prepareCharacterData(khorne);
  assert.equal(khorne.system.implantRegen >= 4, true);
  assert.equal(khorne.system.absorption.frenzyCritReduce, 20);

  const env2 = stubFoundryEnv({ fixedRoll: 50, actors: [khorne] });
  try {
    // 10 damage against 4 AP + 4 TB with Pen 4 → 6 net damage → 4 overflow critical, minus 20 = 0 (no lethal crit!)
    await applyDamageToActor(khorne, { rawDamage: 10, penetration: 4, hitLocation: "Торс" });
    assert.ok(env2.messages.some(m => /Сбруя Ярости/.test(m.content)));
  } finally {
    env2.restore();
  }

  // 3) Латы Ржавчины (Nurgle) & Плащ Мерцающих Перьев (Tzeentch)
  const armN = makeArmor("an1", 6);
  const mRust = cloneArmorMod("Латы Ржавчины", "an1", "mr1");
  const nurgle = makeActor([armN, mRust], { patronGod: "nurgle" });
  prepareCharacterData(nurgle);
  assert.equal(nurgle.system.absorption.chaosRust, true);

  const armT = makeArmor("at1", 4);
  const mFeathers = cloneArmorMod("Плащ Мерцающих Перьев", "at1", "mft1");
  const tzeentchNo = makeActor([armT, mFeathers], { patronGod: "" });
  prepareCharacterData(tzeentchNo);
  assert.equal(tzeentchNo.system.absorption.modForceFields.length, 0);
  const tzeentchYes = makeActor([armT, mFeathers], { patronGod: "tzeentch" });
  prepareCharacterData(tzeentchYes);
  assert.equal(tzeentchYes.system.absorption.modForceFields.length, 1);
  assert.equal(tzeentchYes.system.absorption.apVsWarpWeapon, true);

  // 4) Aeldari armor mods: Рунические Каналы, Психопластиковая Подкладка, Фазово-Шаговая Ткань
  const armA = makeArmor("aa1", 5);
  const mRunes = cloneArmorMod("Рунические Каналы", "aa1", "mrn1");
  const mSleep = cloneArmorMod("Психопластиковая Подкладка", "aa1", "msl1");
  const mPhase = cloneArmorMod("Фазово-Шаговая Ткань", "aa1", "mph1", { active: false });
  const aeldari = makeActor([armA, mRunes, mSleep, mPhase], { race: "craftworld" });
  prepareCharacterData(aeldari);
  assert.equal(aeldari.system.extraRuneSlots, 1);
  assert.equal(aeldari.system.sleepInArmor, true);
  assert.equal(aeldari.system.armorPhaseActive, false);

  mPhase.system.active = true;
  prepareCharacterData(aeldari);
  assert.equal(aeldari.system.armorPhaseActive, true);
});

test("Block 4: Psy-matrices & anti-psy armor modifiers integrate with computePsyManifestPlan and recordPsyMemoryCast", async () => {
  const staff = makeWeapon("st1", { weaponClass: "melee", weaponProps: [{ key: "force" }] }, "Психофокус-Посох");
  const mSafe = cloneWeaponMod("Матрица Безопасного Пути", "st1", "ms1");
  const mConduit = cloneWeaponMod("Матрица Психокостяного Проводника", "st1", "mc1");
  const mMemory = cloneWeaponMod("Матрица Памяти Пути", "st1", "mm1");
  const mCrystal = cloneWeaponMod("Матрица Кристаллического Резонанса", "st1", "mcr1");
  const mWebway = cloneWeaponMod("Матрица Пульса Паутины", "st1", "mw1");
  const mRuneBattle = cloneWeaponMod("Матрица Руны Битвы", "st1", "mrb1");
  const mReservoir = cloneWeaponMod("Резервуар Дисциплины", "st1", "mres1");
  const mOrpheus = cloneWeaponMod("Матрица Орфей", "st1", "mor1");
  const mTantalus = cloneWeaponMod("Матрица Тантал", "st1", "mta1");
  const mRuneLink = cloneWeaponMod("Рунно-Связанный Проводник", "st1", "mrl1");

  const psyker = makeActor([
    staff, mSafe, mConduit, mMemory, mCrystal, mWebway,
    mRuneBattle, mReservoir, mOrpheus, mTantalus, mRuneLink
  ], { isPsyker: true, race: "craftworld", psyker: { rating: 6, currentRating: 6, class: "ancientMastery" } });
  prepareCharacterData(psyker);

  const power = { id: "pwr1", type: "psychicPower", name: "Удар Разума", system: { discipline: "divination", testChar: "wp", testMod: 0 } };

  // Record 2 consecutive casts of pwr1 → +10 Memory bonus
  await recordPsyMemoryCast(psyker, "pwr1");
  await recordPsyMemoryCast(psyker, "pwr1");

  const mat = collectActorPsyMatrices(psyker, {
    power,
    mode: "safe",
    path: "incantation",
    inWebway: true,
    eldarCount: 9,
    useFocus: true,
    disciplineMatch: true
  });
  assert.equal(mat.safeOnly, true);
  assert.equal(mat.blockFrenzyCast, true);
  assert.equal(mat.safeExtraEpr, 1);
  assert.equal(mat.bestFocusBoost, true);
  assert.equal(mat.focusExtraEpr, 1); // staff is a focus!
  assert.equal(mat.disciplineReservoirEpr, 1);
  assert.equal(mat.memoryBonus, 10);
  assert.equal(mat.crystalBonusPR, 3);  // floor(9/3) = 3
  assert.equal(mat.crystalPhenMod, 15); // 3 * 5 = 15
  assert.equal(mat.webwayEpr, 2);
  assert.equal(mat.webwayTestMod, 10);
  assert.equal(mat.orpheusAdv, true);
  assert.equal(mat.tantalusActive, true);
  assert.equal(mat.runePrBonus, 1);
  assert.equal(mat.runeBattleSustainDelta, -1);

  // Different power resets streak to 1
  const nextMem = await recordPsyMemoryCast(psyker, "pwr2");
  assert.equal(nextMem.streak, 1);

  // Infinite Cycle Matrix + Spirit Ward anti-psy armor (−20) inside computePsyManifestPlan
  const sword2 = makeWeapon("st2", { weaponClass: "melee" }, "Поющий Клинок");
  const mCycle = cloneWeaponMod("Матрица Бесконечного Цикла", "st2", "mcy1");
  const armW = makeArmor("aw1", 5);
  const mWard = cloneArmorMod("Духовная Защита", "aw1", "mwd1");
  const seer = makeActor([sword2, mCycle, armW, mWard], {
    isPsyker: true,
    race: "craftworld",
    psyker: { rating: 6, currentRating: 6, class: "ancientMastery" }
  });
  prepareCharacterData(seer);

  const plan = computePsyManifestPlan(seer, power, { mode: "safe", mPR: 6, eldar: true });
  assert.equal(plan.fullEPR, 6); // Infinite Cycle sets safe ePR = full mPR (6 instead of ceil(6/2)=3)!
  assert.equal(plan.psyMatrices.armorPsyPenalty, -20); // Духовная Защита −20
  assert.equal(plan.threshold, 50 + 6 * 5 - 20); // WP 50 + 30 - 20 = 60

  // Aegis Modification: −10 for regular psyker, 0 for Grey Knight
  const armEg = makeArmor("aeg1", 8, { armorType: "power" }, "Силовая броня");
  const mAegis = cloneArmorMod("Aegis Modification / Модификация Эгида", "aeg1", "maeg1");
  const regPsy = makeActor([armEg, mAegis], { isPsyker: true, archetype: "Библиарий" });
  assert.equal(collectActorPsyMatrices(regPsy).armorPsyPenalty, -10);
  const gkPsy = makeActor([armEg, mAegis], { isPsyker: true, archetype: "Серый Рыцарь" });
  assert.equal(collectActorPsyMatrices(gkPsy).armorPsyPenalty, 0);
});

test("v0.9.6 Changelog window loads lazy-settings CSS and keeps @container override after .whcl-root", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const changelogSrc = fs.readFileSync(path.join(root, "module/apps/changelog.mjs"), "utf8");
  assert.match(changelogSrc, /ensureStyle\("settings"\)/, "changelog.mjs must load lazy 'settings' CSS bundle before rendering");
  const settingsCss = fs.readFileSync(path.join(root, "styles/ui/system-settings.css"), "utf8");
  const rootPos = settingsCss.indexOf(".whcl-root {");
  const containerPos = settingsCss.lastIndexOf("@container (max-width: 660px)");
  assert.ok(rootPos > 0 && containerPos > rootPos, "@container (max-width: 660px) for .whcl-root must appear after base .whcl-root");
});
