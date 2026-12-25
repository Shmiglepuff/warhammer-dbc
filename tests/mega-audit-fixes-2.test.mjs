// tests/mega-audit-fixes-2.test.mjs
// Comprehensive regression suite for Mega-Audit Fix Engineer 2:
// Core Combat, Damage, Attack, Defense, Psy & Maneuvers.

import test from "node:test";
import assert from "node:assert/strict";

import { psySustainedTestModProvider, psySustainedAttackCtxProvider } from "../module/combat/psy/providers.mjs";
import { buildPsyActiveEffectData } from "../module/combat/psy/active-effect.mjs";
import { rollPsyOpposed } from "../module/combat/psy-opposed.mjs";
import { getModEffects } from "../module/combat/weapon-mods.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { resolveAttackHit } from "../module/combat/attack/hit-roll.mjs";
import { rollAttackDamages } from "../module/combat/attack/damage-roll.mjs";
import { publishAttackCard } from "../module/combat/attack/card-builder.mjs";
import { dmgFromDataset } from "../module/hooks/dataset.mjs";
import { jamThreshold } from "../module/combat/weapon-properties.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { rollActiveShield } from "../module/combat/damage/shield-roll.mjs";
import { applyDamageToActor } from "../module/combat/damage/apply-character.mjs";
import { _performDodge, _performParry } from "../module/combat/defense.mjs";
import { autoResolveAttackMessage } from "../module/combat/auto-combat/resolution.mjs";
import { spendAP } from "../module/combat/auto-combat/budget.mjs";
import {
  applyCripplingStatus,
  getCripplingState,
  getCripplingRating,
  clearCripplingStatus
} from "../module/combat/weapon-fx-wave4.mjs";
import {
  resolveManeuverOpposed,
  consumeFeintBlock,
  activateOverwatch,
  isOverwatchActive
} from "../module/combat/maneuver-opposed.mjs";
import { endOfTurn } from "../module/combat/turn-effects.mjs";
import {
  getFaithMiracleSpec,
  buildMiracleActiveEffectData,
  buildPrayerActiveEffectData
} from "../module/constants/faith-mechanics.mjs";

const NS = "warhammer-dbc";

function setNested(obj, pathStr, val) {
  const parts = pathStr.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (last.startsWith("-=")) delete cur[last.slice(2)];
  else cur[last] = val;
}

function makeActor({
  id = "act-1",
  name = "Боец",
  type = "character",
  race = "human",
  subrace = "",
  archetype = "",
  eliteArchetype = "",
  chars = {},
  skills = {},
  wounds = { value: 20, max: 20, critical: 0 },
  conditions = {},
  absorption = {},
  psyker = { rating: 0, currentRating: 0 },
  items = [],
  effects = [],
  flags = {},
  extraSystem = {}
} = {}) {
  const defaultChars = {
    ws: 40, bs: 40, s: 40, t: 40, ag: 40, int: 40, per: 40, wp: 40, fel: 40, inf: 30
  };
  const charObj = {};
  for (const [k, defVal] of Object.entries(defaultChars)) {
    const raw = chars[k];
    if (raw && typeof raw === "object") {
      const total = raw.total ?? raw.base ?? defVal;
      charObj[k] = { base: total, total, bonus: raw.bonus ?? Math.floor(total / 10), supernatural: raw.supernatural ?? 0, ...raw };
    } else {
      const total = raw ?? defVal;
      charObj[k] = { base: total, total, bonus: Math.floor(total / 10), supernatural: 0 };
    }
  }
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name,
    type,
    isOwner: true,
    items,
    effects,
    statuses: new Set(),
    flags: { [NS]: { ...flags } },
    system: {
      race,
      subrace,
      archetype,
      eliteArchetype,
      characteristics: charObj,
      skills,
      wounds: { ...wounds },
      fatigue: { value: 0, max: 8 },
      corruption: { value: 0, unnatural: 0 },
      corruptionBonus: 0,
      size: 0,
      sizeTotal: 0,
      meleeStance: "standard",
      psyker: { ...psyker },
      conditions: {
        prone: false, stunned: false, stunnedRounds: 0, blinded: false, blindedRounds: 0,
        bleeding: false, haemorrhaging: false, haemorrhagingLevel: 0, burning: false,
        pinned: false, unconscious: false, helpless: false, stupor: false,
        grappled: false, crippling: false, cripplingRating: 0, piercing: false,
        ...conditions
      },
      absorption: {
        toughnessBonus: charObj.t.bonus,
        armorOnly: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
        natural: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
        head: charObj.t.bonus, body: charObj.t.bonus,
        leftArm: charObj.t.bonus, rightArm: charObj.t.bonus,
        leftLeg: charObj.t.bonus, rightLeg: charObj.t.bonus,
        ...absorption
      },
      ...extraSystem
    },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, value) { this.flags[ns] ??= {}; this.flags[ns][key] = value; },
    async unsetFlag(ns, key) { if (this.flags?.[ns]) delete this.flags[ns][key]; },
    async update(patch = {}) {
      for (const [k, v] of Object.entries(patch)) setNested(this, k, v);
      return this;
    },
    async deleteEmbeddedDocuments(docType, ids = []) {
      if (docType === "ActiveEffect") {
        const drop = new Set(ids);
        this.effects = this.effects.filter(e => !drop.has(e.id));
      }
      return ids;
    },
    getActiveTokens() { return []; }
  };
  if (Array.isArray(items) && typeof items.get !== "function") {
    items.get = (itemId) => items.find(i => i?.id === itemId || i?._id === itemId) || null;
  }
  return actor;
}

function makeWeapon({
  id = "w-1",
  name = "Болтер Годвин",
  weaponClass = "basic",
  weaponType = "bolt",
  damage = "1d10+5",
  damageType = "explosive",
  penetration = 4,
  range = 100,
  rof_single = 1,
  rof_semi = 3,
  rof_full = 6,
  magazineMax = 24,
  magazineCur = 24,
  weaponProps = [],
  equipped = true,
  balance = 0,
  loadedAmmoId = "",
  extra = {}
} = {}) {
  return {
    id,
    name,
    type: "weapon",
    system: {
      weaponClass, weaponType, damage, damageType, penetration, range,
      rof_single, rof_semi, rof_full, magazineMax, magazineCur,
      weaponProps, equipped, balance, loadedAmmoId, ...extra
    },
    async update(patch = {}) {
      for (const [k, v] of Object.entries(patch)) setNested(this, k, v);
      return this;
    }
  };
}

function makeFakeRollClass(sequence) {
  let idx = 0;
  return class FakeRoll {
    constructor(formula) {
      this.formula = String(formula);
      this.total = 0;
      this.terms = [];
    }
    async evaluate() {
      const m = this.formula.match(/^\s*([+-]?\d+)\s*$/);
      if (m) {
        this.total = Number(m[1]);
        this.terms = [{ faces: 10, results: [{ active: true, result: Math.min(10, Math.max(1, this.total)) }] }];
        return this;
      }
      const next = Array.isArray(sequence) ? sequence[Math.min(idx++, sequence.length - 1)] : sequence;
      const dieVal = Number(next) || 1;
      const expanded = this.formula.replace(/(\d+)d(\d+)(?:[a-z]+\d*)*/gi, (_, nStr) => String((parseInt(nStr, 10) || 1) * dieVal));
      if (/^[\s\d+-]+$/.test(expanded)) {
        const terms = expanded.replace(/\s+/g, "").match(/[+-]?\d+/g) || [];
        this.total = terms.reduce((sum, t) => sum + Number(t), 0);
      } else {
        this.total = dieVal;
      }
      this.terms = [{ faces: 10, results: [{ active: true, result: Math.min(10, Math.max(1, dieVal)) }] }];
      return this;
    }
    async render() { return `<div class="dice-roll">${this.total}</div>`; }
  };
}

// ── 1. Psy Providers: Holy Fusillade weaponFilter/rof & conditional auto: false ─

test("Psy providers: Holy Fusillade respects weaponFilter/rof and emits auto: false in testMods & conditional prayers", () => {
  const hfSpec = getFaithMiracleSpec("Holy Fusillade");
  const hfAe = { id: "ae-hf", disabled: false, ...buildMiracleActiveEffectData({ id: "m-hf", name: "Holy Fusillade" }, hfSpec) };
  const condAe = {
    id: "ae-cond",
    disabled: false,
    name: "Наставление Воина",
    flags: {
      [NS]: {
        psyEffect: {
          sourceKind: "faith",
          powerName: "Наставление Воина",
          testMods: [{ scope: "bs", label: "Если не двигался", mod: 10, conditional: true }]
        }
      }
    }
  };
  const actor = makeActor({ effects: [hfAe, condAe] });

  // 1a. Generic BS test must NOT auto-apply Holy Fusillade (+35) or conditional prayer!
  const tMods = psySustainedTestModProvider(actor, { charKey: "bs" });
  assert.equal(tMods.length, 4);
  for (const row of tMods) {
    assert.equal(row.auto, false, `Expected auto=false for filtered/rof/conditional mod: ${row.label}`);
  }

  // 1b. Attack context: Bolter gets only bolter semi/full with rof arrays; conditional prayer gets auto=false
  const bolter = makeWeapon({ name: "Болтер", weaponType: "bolt" });
  const melta = makeWeapon({ name: "Мельтаган", weaponType: "melta" });
  const lasgun = makeWeapon({ name: "Лазган", weaponType: "laser" });

  const boltRes = { hit: [], rerolls: [] };
  psySustainedAttackCtxProvider(actor, bolter, { isMelee: false }, boltRes);
  const boltHf = boltRes.hit.filter(h => h.label.includes("Священная Стрельба"));
  assert.equal(boltHf.length, 2, "Bolter receives only 2 bolter entries (semi & full)");
  assert.deepEqual(boltHf[0].rof, ["semi"]);
  assert.deepEqual(boltHf[1].rof, ["full"]);
  const boltCond = boltRes.hit.find(h => h.label.includes("Наставление Воина"));
  assert.equal(boltCond?.auto, false, "Conditional prayer emits auto=false in attack ctx");

  const meltaRes = { hit: [], rerolls: [] };
  psySustainedAttackCtxProvider(actor, melta, { isMelee: false }, meltaRes);
  const meltaHf = meltaRes.hit.filter(h => h.label.includes("Священная Стрельба"));
  assert.equal(meltaHf.length, 1, "Melta receives only 1 melta entry (single)");
  assert.deepEqual(meltaHf[0].rof, ["single"]);

  const lasRes = { hit: [], rerolls: [] };
  psySustainedAttackCtxProvider(actor, lasgun, { isMelee: false }, lasRes);
  assert.equal(lasRes.hit.filter(h => h.label.includes("Священная Стрельба")).length, 0, "Lasgun skipped by weaponFilter");
});

// ── 2. Psy ActiveEffect & Shield Roll: shieldType, overloadThreshold, sourceId, shieldOverloadBonus ─

test("Psy active-effect propagates shieldType/overloadThreshold/sourceId and shield-roll honors them + shieldOverloadBonus", async () => {
  const prevRoll = globalThis.Roll;
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const prevConfig = globalThis.CONFIG;
  const msgs = [];
  globalThis.ChatMessage = { create: async (d) => { msgs.push(d); return d; } };
  globalThis.game = { settings: { get: () => "publicroll" }, combat: null };
  globalThis.CONFIG = { sounds: { dice: "" } };

  try {
    const psyItem = {
      id: "psy-sh-1",
      name: "Щит Бури",
      type: "psychicPower",
      system: {
        effects: {
          forceFieldFormula: "40",
          shieldType: "deflector",
          overloadThreshold: 10
        }
      },
      flags: {},
      async update(patch = {}) { for (const [k, v] of Object.entries(patch)) setNested(this, k, v); }
    };
    const aeData = buildPsyActiveEffectData(psyItem, null, { casterActorUuid: "Actor.a1" });
    const pe = aeData.flags[NS].psyEffect;
    assert.equal(pe.shieldType, "deflector");
    assert.equal(pe.overloadThreshold, 10);
    assert.equal(pe.sourceId, "psy-sh-1");
    assert.deepEqual(pe.psyForceField, {
      rating: 40,
      label: "Щит Бури",
      nature: "warp",
      shieldType: "deflector",
      overloadThreshold: 10,
      sourceId: "psy-sh-1"
    });

    // Deflector psyForceField is NOT ignored by ignoreDome: true, and overloads at 10 + 15 = 25 on roll 20!
    globalThis.Roll = makeFakeRollClass([20]);
    const defender = makeActor({
      items: [psyItem],
      extraSystem: { psyForceField: { ...pe.psyForceField } }
    });
    const res = await rollActiveShield(defender, { ignoreDome: true, shieldOverloadBonus: 15 });
    assert.equal(res.blocked, true, "Deflector psyForceField works even with ignoreDome: true");
    assert.equal(res.overloaded, true, "Roll 20 <= overloadThreshold 10 + shieldOverloadBonus 15 = 25 overloads shield");
    assert.equal(psyItem.flags[NS]?.shieldOverloaded, true, "sourceId psyItem flagged as shieldOverloaded");
  } finally {
    globalThis.Roll = prevRoll;
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
    globalThis.CONFIG = prevConfig;
  }
});

// ── 3. Psy Opposed: targetUuid fallback, caster label, W5/W6 psyResistBonus, faithDispel prompt ─

test("Psy opposed: falls back to targetUuid, formats Nav/Faith/Tech labels, adds W5/W6 psyResistBonus, handles faithDispel prompt", async () => {
  const prevGame = globalThis.game;
  const prevCanvas = globalThis.canvas;
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevFromUuid = globalThis.fromUuid;
  const prevFoundry = globalThis.foundry;
  const prevConfig = globalThis.CONFIG;
  const prevUi = globalThis.ui;

  const msgs = [];
  const crusader = makeActor({
    id: "crus-1",
    name: "Крестоносец",
    eliteArchetype: "Крестоносец",
    chars: { wp: 40 },
    items: [{ id: "t-oath", type: "talent", name: "Oathsworn / Присягнувший", system: {} }]
  });
  globalThis.game = { user: { targets: new Set(), isGM: true }, settings: { get: () => "publicroll" } };
  globalThis.canvas = { tokens: { controlled: [] } };
  globalThis.ChatMessage = { create: async (d) => { msgs.push(d); return d; }, getSpeaker: ({ actor }) => ({ alias: actor?.name }) };
  globalThis.fromUuid = async (u) => (u === crusader.uuid ? crusader : null);
  globalThis.CONFIG = { sounds: { dice: "" } };
  globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };

  try {
    // 3a. Navigator fallback label + targetUuid fallback
    globalThis.Roll = makeFakeRollClass([95]);
    await rollPsyOpposed({ targetUuid: crusader.uuid, isPsy: "0", isNav: "1", power: "Взгляд в Бездну", char: "wp", deg: "3", threshold: "50" });
    assert.ok(msgs.at(-1).content.includes("Навигатор побеждает"), "isNav=1 uses Навигатор label");

    // 3b. Faith fallback label + explicit deg + Crusader/Oathsworn psyResistBonus (+10 + +20 = +30 → threshold 70!)
    globalThis.Roll = makeFakeRollClass([65]);
    await rollPsyOpposed({ targetUuid: crusader.uuid, isPsy: "0", isFaith: "1", faithDispel: "1", power: "Щит Веры", char: "wp", deg: "1", threshold: "40" });
    assert.ok(msgs.at(-1).content.includes("Порог: <b>70</b>"), "Crusader + Oathsworn psyResistBonus (+30) added to threshold");

    // 3c. faithDispel prompt when deg is "prompt"
    let prompted = false;
    globalThis.foundry = {
      applications: {
        api: {
          DialogV2: {
            prompt: async () => { prompted = true; return { deg: 5, thr: 60 }; }
          }
        }
      }
    };
    globalThis.Roll = makeFakeRollClass([65]);
    await rollPsyOpposed({ targetUuid: crusader.uuid, isPsy: "0", isFaith: "1", faithDispel: "1", power: "Щит Веры", char: "wp", deg: "prompt" });
    assert.equal(prompted, true, "DialogV2.prompt invoked for faithDispel with deg='prompt'");
    assert.ok(msgs.at(-1).content.includes("Святой / Чудо Веры побеждает"), "isFaith=1 uses Святой / Чудо Веры label when enemy 5 DoS wins");
  } finally {
    globalThis.game = prevGame;
    globalThis.canvas = prevCanvas;
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.fromUuid = prevFromUuid;
    globalThis.foundry = prevFoundry;
    globalThis.CONFIG = prevConfig;
    globalThis.ui = prevUi;
  }
});

// ── 4. Weapon Mods & Attack Pipeline: Faith weaponFilter/singleShot/noJam, Path/Arch/W5/Ammo flags ─

test("Weapon mods & attack profile: Faith weaponFilter, alias normalization, singleShotDmgBonus & noJam", async () => {
  const prevRoll = globalThis.Roll;
  globalThis.Roll = makeFakeRollClass([5]);
  try {
    const delAe = { id: "ae-del", disabled: false, ...buildMiracleActiveEffectData({ id: "m-d", name: "The Emperor's Deliverance" }, getFaithMiracleSpec("The Emperor's Deliverance")) };
    const wrAe = { id: "ae-wr", disabled: false, ...buildMiracleActiveEffectData({ id: "m-w", name: "The Emperor's Wrath" }, getFaithMiracleSpec("The Emperor's Wrath")) };
    const aliasAe = {
      id: "ae-alias",
      disabled: false,
      name: "Alias Buff",
      flags: { [NS]: { psyEffect: { sourceKind: "psy", powerName: "Alias Buff", weaponBuff: { enabled: true, scope: "ranged", dmg: 1, pen: 2, reliability: 1 } } } }
    };
    const actor = makeActor({ effects: [delAe, wrAe, aliasAe] });
    const bolter = makeWeapon({ name: "Болтер", weaponType: "bolt", damage: "1d10+5", weaponProps: [{ key: "unreliable" }] });
    const lasgun = makeWeapon({ name: "Лазган", weaponType: "laser", damage: "1d10+3", weaponProps: [{ key: "unreliable" }] });

    const boltFx = getModEffects(actor, bolter);
    assert.equal(boltFx.damageMod, 3, "Bolter gets Deliverance damageMod (2) + Alias dmg (1)");
    assert.equal(boltFx.penMod, 2, "Alias pen normalized to penMod");
    assert.equal(boltFx.reliabilityMod, 1, "Alias reliability normalized to reliabilityMod");
    assert.equal(boltFx.singleShotDmgBonus, 3, "Bolter gets Deliverance singleShotDmgBonus");
    assert.equal(boltFx.noJam, true, "Bolter gets Wrath noJam");

    const lasFx = getModEffects(actor, lasgun);
    assert.equal(lasFx.damageMod, 1, "Lasgun excluded from Deliverance weaponFilter (only Alias +1)");
    assert.equal(lasFx.singleShotDmgBonus, 0, "Lasgun does NOT get Deliverance singleShotDmgBonus");
    assert.equal(lasFx.noJam, false, "Lasgun does NOT get Wrath noJam");

    // Profile suppresses jam on bolter via noJam
    const boltProf = buildAttackProfile(actor, bolter, "single", {});
    assert.equal(boltProf.noJam, true);
    assert.equal(jamThreshold(boltProf.wp), null, "Wrath noJam suppresses jamThreshold completely");

    // singleShotDmgBonus applied on single shot, NOT on semi
    const hitMock = { roll: { total: 10 }, hit: true, deg: 2, hitsCount: 1, targetIsVehicle: false, locForHit: () => "Торс" };
    const dmgSingle = await rollAttackDamages(actor, bolter, boltProf, hitMock, { threshold: 50, rofMode: "single" });
    const dmgSemi = await rollAttackDamages(actor, bolter, boltProf, hitMock, { threshold: 50, rofMode: "semi" });
    assert.equal(dmgSingle.damageRolls[0].total - dmgSemi.damageRolls[0].total, 3, "singleShotDmgBonus (+3) applies only on single shot");
  } finally {
    globalThis.Roll = prevRoll;
  }
});

test("Attack profile forwards Archetype, Path, Wave 5 & Wave 6D ammo/condMods flags", () => {
  // 1) Grey Knight + Shining Spear + Pathfinder + Prince of Khaine + Wave 6D ammo + condMods
  const ammoItem = {
    id: "am-1",
    type: "ammo",
    name: "Асфикс-Болты",
    system: {
      ignoreDaemonic: true,
      ignoreCover: true,
      ignoreNaturalArmour: true,
      silenced: true,
      onHitEffect: { kind: "soul_burn", ignoresDaemonic: true, ignoresStuffOfNightmares: true, mentalAndWarpPenalty: -30 }
    }
  };
  const lanceWeapon = makeWeapon({
    id: "w-lance",
    name: "Звёздное Копьё",
    weaponClass: "melee",
    weaponType: "psychic",
    weaponProps: [{ key: "force" }]
  });
  const rangedBolter = makeWeapon({
    id: "w-bolt",
    name: "Игольная Винтовка",
    weaponClass: "basic",
    weaponType: "needler",
    loadedAmmoId: "am-1"
  });
  const hero = makeActor({
    archetype: "Брат-Рыцарь",
    eliteArchetype: "Следопыт",
    psyker: { rating: 3, currentRating: 3 },
    items: [
      ammoItem, lanceWeapon, rangedBolter,
      { id: "t-acu", type: "talent", name: "Acupuncture / Иглоукалывание", system: {} },
      { id: "t-dmw", type: "talent", name: "DESTROY! MURDER! WAR!", system: {} }
    ],
    extraSystem: {
      paths: [
        { key: "shiningspear", grade: "next", active: true },
        { key: "firedragon", grade: "master", active: false },
        { key: "darkreaper", grade: "lost", active: false }
      ]
    }
  });

  const meleeProf = buildAttackProfile(hero, lanceWeapon, "melee", { targetIsDaemon: true });
  assert.equal(meleeProf.ignoreStuffOfNightmares, true, "Grey Knight forwards ignoreStuffOfNightmares");
  assert.equal(meleeProf.reduceDaemonic, 3, "Grey Knight forwards reduceDaemonic = basePR");
  assert.ok(meleeProf.wProps.some(p => p.key === "devastating" && Number(p.rating) >= 1), "Shining Spears addProps devastating(1) merged");
  assert.equal(meleeProf.shieldOverloadBonus, 8, "Prince of Khaine DESTROY! MURDER! WAR! forwards shieldOverloadBonus (S.b 4 + WS.b 4)");

  const rangedProf = buildAttackProfile(hero, rangedBolter, "single", {
    aimTarget: { value: "eye", label: "Глаз" },
    condMods: [{ label: "Phase", ignoreShield: true, ignoreIncorporeal: true, ignoreDaemonic: true, ignoreCover: true }]
  });
  assert.equal(rangedProf.ignoreDaemonic, true, "Ammo/condMods ignoreDaemonic forwarded");
  assert.equal(rangedProf.ignoreCover, true, "Ammo/Path/condMods ignoreCover forwarded");
  assert.equal(rangedProf.ignoreNaturalArmour, true, "Ammo/Pathfinder ignoreNaturalArmour forwarded");
  assert.equal(rangedProf.ignoreTargetTb, true, "Pathfinder Acupuncture (eye aimTarget) forwards ignoreTargetTb");
  assert.equal(rangedProf.halveBsPenalties, true, "Dark Reaper forwards halveBsPenalties");
  assert.equal(rangedProf.silenced, true, "Ammo silenced forwarded");
  assert.equal(rangedProf.onHitEffect?.kind, "soul_burn", "Ammo onHitEffect forwarded");
  assert.equal(rangedProf.wp.ignoreShield, true, "condMods ignoreShield applied");
  assert.equal(rangedProf.tfx.ignoreIncorporeal, true, "condMods ignoreIncorporeal applied");
});

test("Hit roll applies Wave 3 extraHits (Lasgun Volley) & Double Tap; card-builder scales Sure Shot / Grenade Cooking, Cage Firing, dataset & Overwatch clear", async () => {
  const prevRoll = globalThis.Roll;
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const prevFoundry = globalThis.foundry;
  const prevConfig = globalThis.CONFIG;
  const msgs = [];

  globalThis.ChatMessage = { create: async (d) => { msgs.push(d); return d; }, getSpeaker: ({ actor }) => ({ alias: actor?.name }) };
  globalThis.game = { user: { targets: new Set() }, settings: { get: () => "publicroll" }, combat: { round: 2 } };
  globalThis.foundry = { utils: { mergeObject: (a, b) => ({ ...a, ...b }) } };
  globalThis.CONFIG = { sounds: { dice: "" } };

  try {
    const lasgun = makeWeapon({ id: "las-1", name: "Лазган", weaponType: "laser", rof_semi: 4, rof_full: 6 });
    const shooter = makeActor({
      name: "Ветеран",
      psyker: { rating: 2, currentRating: 2 },
      extraSystem: { isPsyker: true },
      items: [
        lasgun,
        { id: "t-lv", type: "talent", name: "Lasgun Volley / Лазерный Залп", system: {} },
        { id: "t-dt", type: "talent", name: "Double Tap / Двойной Выстрел", system: {} },
        { id: "t-cf", type: "talent", name: "Cage Firing / Огневая Клеть", system: {} },
        { id: "t-ss", type: "talent", name: "Sure Shot / Верный Выстрел", system: {} },
        { id: "t-gc", type: "talent", name: "Grenade Cooking / Выдержка Гранаты", system: {} }
      ]
    });

    // 1. Lasgun Volley extraHits (+1 hit on semi burst: roll 40 vs threshold 50 -> 2 DoS (+1 deg = 3 -> 2 hits) + 1 extraHit = 3 hits)
    globalThis.Roll = makeFakeRollClass([40]);
    const lvProf = buildAttackProfile(shooter, lasgun, "semi", { talentToggles: ["Lasgun Volley"] });
    const lvHit = await resolveAttackHit(shooter, lasgun, lvProf, { charKey: "bs", threshold: 50, rofMode: "semi", opts: { skipAmmo: true } });
    assert.equal(lvHit.hitsCount, 3, "Lasgun Volley adds +1 extraHit on semi burst within RoF 4");

    // 2. Double Tap caps burst to 2 hits: 1st Torso, 2nd Head
    globalThis.Roll = makeFakeRollClass([10]);
    const dtProf = buildAttackProfile(shooter, lasgun, "full", { talentToggles: ["Double Tap"] });
    const dtHit = await resolveAttackHit(shooter, lasgun, dtProf, { charKey: "bs", threshold: 60, rofMode: "full", opts: { skipAmmo: true } });
    assert.equal(dtHit.hitsCount, 2, "Double Tap caps burst to 2 hits");
    assert.equal(dtHit.locForHit(0), "Торс");
    assert.equal(dtHit.locForHit(1), "Голова");

    // 3. Card builder: Sure Shot (-10 * 4 DoS = -40), Cage Firing (cost * 2), data-* emission, silenced/onHitEffect, Overwatch clear
    await activateOverwatch(shooter, { weaponId: "las-1", round: 2, silent: true });
    assert.equal(isOverwatchActive(shooter), true);

    const cardProf = {
      ...buildAttackProfile(shooter, lasgun, "single", { talentToggles: ["Sure Shot", "Cage Firing"] }),
      ignoreCover: true,
      ignoreDaemonic: true,
      ignoreNaturalArmour: true,
      ignoreStuffOfNightmares: true,
      reduceDaemonic: 3,
      ignoreTargetTb: true,
      ignoreMeltaImmunity: true,
      shieldOverloadBonus: 12,
      silenced: true,
      onHitEffect: { kind: "bleeding", rollFormula: "1d10" }
    };
    const cardHit = {
      roll: await new globalThis.Roll("15").evaluate(),
      rv: 15, rollMode: "publicroll",
      test: { success: true, deg: 4, critSuccess: false, critFail: false },
      hit: true, deg: 4, locRoll: 51, hitLocLabel: "Торс", targetIsVehicle: false,
      locForHit: () => "Торс", hitsCount: 1, rofLabel: "Одиночный", ammoSpent: 1, ammoWarning: ""
    };
    const cardDmg = {
      forceBonus: 0, pen: 4, dtLabel: "Энергетический", addSb: false, sbEff: 0, taintedAdd: 0, bftbgBonus: 0,
      damageRolls: [{ total: 12, hasExtreme: false, extremeLevel: 0 }],
      allRolls: [cardHit.roll], sprayJammed: false, talentBonusRolls: []
    };
    await publishAttackCard(shooter, lasgun, cardProf, cardHit, cardDmg, {
      charKey: "bs", threshold: 50, rofMode: "single",
      opts: { talentToggles: ["Sure Shot", "Cage Firing"] },
      attackTargets: []
    });

    assert.equal(isOverwatchActive(shooter), false, "Ranged attack auto-clears Overwatch");
    const html = msgs.at(-1).content;
    assert.ok(html.includes('data-extra-mod="-40"'), "Sure Shot scales to -10 * 4 DoS = -40");
    assert.ok(html.includes('data-cost="2"'), "Cage Firing multiplies evade cost to 2");
    assert.ok(html.includes("Бесшумный боеприпас"), "Silenced ammo note rendered");
    assert.ok(html.includes("Кровотечение при попадании"), "onHitEffect note rendered");

    // Verify all data-* attributes emitted and parsed cleanly by dmgFromDataset
    const attrs = {};
    const btnMatch = html.match(/<button class="wh-apply-dmg-btn"[\s\S]*?>/);
    assert.ok(btnMatch, "apply damage button emitted");
    for (const m of btnMatch[0].matchAll(/data-([a-z0-9-]+)="([^"]*)"/g)) {
      const camel = m[1].replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      attrs[camel] = m[2];
    }
    const parsed = dmgFromDataset(attrs);
    assert.equal(parsed.ignoreCover, true);
    assert.equal(parsed.ignoreDaemonic, true);
    assert.equal(parsed.ignoreNaturalArmour, true);
    assert.equal(parsed.ignoreStuffOfNightmares, true);
    assert.equal(parsed.reduceDaemonic, 3);
    assert.equal(parsed.ignoreTargetTb, true);
    assert.equal(parsed.ignoreMeltaImmunity, true);
    assert.equal(parsed.shieldOverloadBonus, 12);
    assert.equal(parsed.isPsy, true);

    // 4. Grenade Cooking scales to -5 * 5 DoS = -25
    const grenade = makeWeapon({ id: "gr-1", name: "Фраг-граната", weaponClass: "thrown", weaponType: "grenade" });
    const gcProf = buildAttackProfile(shooter, grenade, "throw", { talentToggles: ["Grenade Cooking"] });
    await publishAttackCard(shooter, grenade, gcProf, { ...cardHit, deg: 5 }, cardDmg, {
      charKey: "bs", threshold: 50, rofMode: "throw",
      opts: { talentToggles: ["Grenade Cooking"] },
      attackTargets: []
    });
    assert.ok(msgs.at(-1).content.includes('data-extra-mod="-25"'), "Grenade Cooking scales to -5 * 5 DoS = -25");
  } finally {
    globalThis.Roll = prevRoll;
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
    globalThis.foundry = prevFoundry;
    globalThis.CONFIG = prevConfig;
  }
});

// ── 5. Damage Absorption & Apply Character: W5 damageIn, attack ignore flags, Eye of the Gods, Emperor's Grace ─

test("Absorption: honors Lava Shell (immuneFire, halfEnergy without double-reduction, warpArmour) and attack ignore flags", () => {
  // 5a. Lava Shell defender
  const khaine = makeActor({
    eliteArchetype: "Принц Кхейна",
    chars: { t: 40, wp: 50 },
    items: [{ id: "t-lava", type: "talent", name: "Lava Shell / Лавовая Оболочка", system: {} }],
    absorption: {
      toughnessBonus: 4,
      armorOnly: { body: 0 },
      natural: { body: 0 }
    }
  });
  const fireRes = calculateDamageAbsorption(khaine, { rawDamage: 20, damageType: "energy", subtype: "Fl", hitLocation: "Торс" });
  assert.equal(fireRes.netDamage, 0, "Lava Shell immuneFire cancels E(Fl) damage");

  const energyRes = calculateDamageAbsorption(khaine, { rawDamage: 20, damageType: "energy", subtype: "Ls", hitLocation: "Торс" });
  // 20 halved ONCE -> 10, minus 4 T.b = 6 net (NOT 0 from double-halving!)
  assert.equal(energyRes.netDamage, 6, "Lava Shell halfEnergy halves 20 -> 10 without double-halving");

  const warpRes = calculateDamageAbsorption(khaine, { rawDamage: 15, damageType: "rending", warpSoak: true, penetration: 0, hitLocation: "Торс" });
  // W.b 5 + warpArmour 3 = 8 soak -> 15 - 8 = 7
  assert.equal(warpRes.totalAbsorption, 8, "Lava Shell warpArmour adds 3 AP against Warp Weapon");
  assert.equal(warpRes.netDamage, 7);

  const warpEnergyRes = calculateDamageAbsorption(khaine, { rawDamage: 20, damageType: "energy", warpSoak: true, penetration: 0, hitLocation: "Торс" });
  // Energy 20 halved -> 10, minus W.b 5 + warpArmour 3 = 8 soak -> 2 net
  assert.equal(warpEnergyRes.totalAbsorption, 8);
  assert.equal(warpEnergyRes.netDamage, 2);

  // 5b. Attack bypass flags on daemon with Natural Armour, Daemonic T.b, Cover & Ceramite
  const daemon = makeActor({
    type: "daemon",
    chars: { t: 80 },
    extraSystem: { daemonicTb: 4 },
    absorption: {
      toughnessBonus: 8,
      armorOnly: { body: 7 },
      natural: { body: 5 },
      immuneMelta: true
    }
  });
  const bypassRes = calculateDamageAbsorption(daemon, {
    rawDamage: 20,
    penetration: 0,
    cover: 6,
    ignoreCover: true,
    ignoreDaemonic: true,
    ignoreNaturalArmour: true,
    ignoreStuffOfNightmares: true,
    hitLocation: "Торс"
  });
  // armorOnly 7 - natural 5 = 2 AP; cover 6 ignored -> 0; T.b 8 - daemonic 4 = 4; total soak = 6 -> net 14
  assert.equal(bypassRes.armorAP, 2, "ignoreNaturalArmour strips 5 natural AP and ignoreCover strips 6 cover AP");
  assert.equal(bypassRes.tb, 4, "ignoreDaemonic strips 4 Daemonic T.b");
  assert.equal(bypassRes.netDamage, 14);
  assert.equal(bypassRes.ignoreStuffOfNightmares, true);

  const reduceRes = calculateDamageAbsorption(daemon, { rawDamage: 20, penetration: 0, reduceDaemonic: 2, hitLocation: "Торс" });
  assert.equal(reduceRes.tb, 6, "reduceDaemonic(2) reduces 8 T.b to 6 T.b");

  const noTbRes = calculateDamageAbsorption(daemon, { rawDamage: 20, penetration: 7, ignoreTargetTb: true, hitLocation: "Торс" });
  assert.equal(noTbRes.tb, 0, "ignoreTargetTb zeroes T.b soak");
  assert.equal(noTbRes.netDamage, 20);
});

test("Apply character: Eye of the Gods caps AFTER effCritBonus; Emperor's Grace intercepts BEFORE Belisarian Furnace & applyCriticalEffects", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevGame = globalThis.game;
  const msgs = [];
  globalThis.ChatMessage = { create: async (d) => { msgs.push(d); return d; }, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.Roll = makeFakeRollClass([5]);
  globalThis.game = { combat: { round: 4 }, settings: { get: () => true } };

  try {
    // 5c. Eye of the Gods caps total round wound loss at 10 EVEN WITH effCritBonus (+4) when dropping below 0!
    const eogActor = makeActor({
      name: "Чемпион",
      wounds: { value: 5, max: 20, critical: 0 },
      items: [{ id: "t-eog", type: "talent", name: "Eye of the Gods / Взор Богов", system: {} }]
    });
    const eogRes = await applyDamageToActor(eogActor, {
      rawDamage: 12, // 12 - 4 T.b = 8 base net -> overflows 5 wounds -> +4 critBonus = 12 -> MUST be capped to 10!
      penetration: 0,
      critBonus: 4,
      damageType: "impact",
      hitLocation: "Торс",
      rearAttack: false
    });
    assert.equal(eogRes.netDamage, 10, "Eye of the Gods caps AFTER effCritBonus (+4) so total lost is 10, not 14");
    assert.equal(eogActor.system.wounds.critical, 5, "Critical overflow is 10 - 5 = 5 (not 7)");
    assert.equal(eogActor.flags[NS].eyeOfTheGodsRound.lost, 10);

    // 5d. Emperor's Grace intercepts fatal hit BEFORE Belisarian Furnace & applyCriticalEffects
    const graceSpec = getFaithMiracleSpec("The Emperor's Grace");
    const graceAe = {
      id: "ae-grace",
      disabled: false,
      ...buildMiracleActiveEffectData({ id: "m-g", name: "The Emperor's Grace" }, graceSpec),
      getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
      async setFlag(ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = v; }
    };
    const primaris = makeActor({
      name: "Примарис",
      race: "astartes",
      subrace: "primaris",
      wounds: { value: 2, max: 20, critical: 8 },
      effects: [graceAe]
    });
    await applyDamageToActor(primaris, {
      rawDamage: 25,
      penetration: 0,
      damageType: "rending",
      hitLocation: "Голова",
      rearAttack: false
    });
    assert.equal(primaris.system.wounds.value, 2, "Wounds untouched on Emperor's Grace fatal save");
    assert.equal(primaris.system.wounds.critical, 8, "Critical untouched on Emperor's Grace fatal save");
    assert.equal(primaris.flags[NS].belisarianFurnaceUsed, undefined, "Belisarian Furnace NOT burned when Grace turns fatal hit into miss");
    assert.equal(primaris.system.conditions.bleeding, false, "applyCriticalEffects NOT applied (no bleeding)");
    assert.equal(primaris.system.conditions.stunned, false, "applyCriticalEffects NOT applied (no stun)");
    assert.equal(graceAe.getFlag(NS, "faithMiracle").graceFatalSaveUsed, true);
    assert.ok(msgs.at(-1).content.includes("Раны сохранены: <b>2</b>"), "woundsLine accurately renders preserved wounds");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.game = prevGame;
  }
});

// ── 6. Defense (Ultanesh Ag, Feint same-card block), Resolution, Crippling AP damage + dual sync, Maneuvers & Ally Prayer cleanup ─

test("Defense: Ultanesh Parry passes Ag to _evadeSituational and prints Ag; Feint blocks BOTH Dodge & Parry on same messageId", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;
  const prevConfig = globalThis.CONFIG;
  const msgs = [];
  globalThis.ChatMessage = { create: async (d) => { msgs.push(d); return d; }, getSpeaker: ({ actor }) => ({ alias: actor?.name }) };
  globalThis.Roll = makeFakeRollClass([25]);
  globalThis.game = { combat: { round: 2 }, settings: { get: () => "publicroll" }, user: { isGM: true } };
  globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
  globalThis.CONFIG = { sounds: { dice: "" } };

  try {
    // 6a. Ultanesh Parry uses Ag and prints Ag: <b>60</b>
    const eldar = makeActor({
      name: "Азурианин",
      chars: { ws: 35, ag: 60 },
      skills: { parry: { rank: "knows" }, acrobatics: { rank: "trained" } },
      items: [
        makeWeapon({ id: "sw1", name: "Силовой Меч", weaponClass: "melee", balance: 0 }),
        { id: "t-ult", type: "talent", name: "Ultanesh Technique / Техника Ультанеша", system: {} }
      ]
    });
    const pRes = await _performParry(eldar, 0, 1, 1);
    assert.equal(pRes.ok, true);
    assert.ok(msgs.at(-1).content.includes("Ag: <b>60</b>"), "Ultanesh Parry prints Ag total instead of WS");
    assert.ok(!msgs.at(-1).content.includes("WS: <b>35</b>"), "Ultanesh Parry does not print WS");

    // 6b. Feint blocks BOTH Dodge and Parry on same attack card (messageId), then clears on next distinct attack card!
    const attacker = makeActor({ id: "atk-f", name: "Дуэлянт" });
    const defender = makeActor({
      id: "def-f",
      name: "Цель",
      items: [makeWeapon({ id: "sw2", name: "Меч", weaponClass: "melee", balance: 0 })]
    });
    await defender.setFlag(NS, "feintedAgainst", {
      attackerUuid: attacker.uuid, attackerActorUuid: attacker.uuid, attackerId: attacker.id,
      attackerName: attacker.name, round: 2, expiresRound: 3
    });

    const d1 = await _performDodge(defender, 0, 1, 1, false, { attacker: attacker.uuid, messageId: "atk-card-1" });
    assert.equal(d1.blockedByFeint, true, "Dodge blocked on atk-card-1");
    const p1 = await _performParry(defender, 0, 1, 1, { attacker: attacker.uuid, messageId: "atk-card-1" });
    assert.equal(p1.blockedByFeint, true, "Parry ALSO stays blocked on same atk-card-1!");

    const d2 = await _performDodge(defender, 0, 1, 1, false, { attacker: attacker.uuid, messageId: "atk-card-2" });
    assert.equal(d2.ok, true, "Next distinct attack card (atk-card-2) clears consumed Feint and allows Dodge");
    assert.equal(defender.getFlag(NS, "feintedAgainst"), undefined, "Feint flag cleared on next attack");

    // Direct consumeFeintBlock without messageId still consumes immediately
    await defender.setFlag(NS, "feintedAgainst", {
      attackerUuid: attacker.uuid, attackerId: attacker.id, round: 2, expiresRound: 3
    });
    const direct = await consumeFeintBlock(defender, attacker);
    assert.equal(direct.blocked, true);
    assert.equal(defender.getFlag(NS, "feintedAgainst"), undefined);
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
    globalThis.CONFIG = prevConfig;
  }
});

test("Crippling dual sync (conditions + flags) and budget.spendAP applies real unsoakable damage at 2 AP", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;
  globalThis.ChatMessage = { create: async (d) => d, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };

  const actor = makeActor({ id: "crip-1", name: "Раненый", wounds: { value: 15, max: 15, critical: 0 } });
  const combatant = {
    id: "cb-1",
    actorId: actor.id,
    actor,
    isOwner: true,
    flags: { [NS]: {} },
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async setFlag(ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = v; },
    async update(patch = {}) { for (const [k, v] of Object.entries(patch)) setNested(this, k, v); }
  };
  globalThis.game = {
    user: { isGM: true },
    combat: { started: true, id: "c-1", round: 1, turn: 0, combatants: [combatant] },
    settings: { get: () => true }
  };

  try {
    await applyCripplingStatus(actor, { cripplingRating: 4, netDamage: 5, damageType: "rending", hitLocation: "П. Нога" });
    assert.equal(actor.system.conditions.crippling, true);
    assert.equal(actor.system.conditions.cripplingRating, 4, "conditions.cripplingRating synced");
    assert.equal(actor.flags[NS].cripplingRating, 4, "flags.cripplingRating synced");
    assert.deepEqual(getCripplingState(actor), { active: true, rating: 4, damageType: "rending", location: "П. Нога" });

    // Spending 2 AP applies 4 unsoakable damage via applyDamageToActor!
    await spendAP(actor, 2);
    assert.equal(actor.system.wounds.value, 11, "spendAP(2) applied 4 unsoakable Crippling damage (15 -> 11)");

    await clearCripplingStatus(actor);
    assert.equal(actor.system.conditions.crippling, false);
    assert.equal(actor.system.conditions.cripplingRating, 0, "conditions.cripplingRating cleared");
    assert.equal(actor.flags[NS].cripplingRating, 0, "flags.cripplingRating cleared");
    assert.equal(getCripplingRating(actor), 0);
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
  }
});

test("Maneuver opposed: tie-breaker compares attackerThreshold >= threshold and Disarm honors ds.weaponId", async () => {
  const attacker = makeActor({ id: "m-atk", name: "Атакующий", chars: { ws: 40 } });
  const offHand = makeWeapon({ id: "w-off", name: "Силовой Кинжал", weaponClass: "melee", equipped: true });
  const mainHand = makeWeapon({ id: "w-main", name: "Цепной Меч", weaponClass: "melee", equipped: true });
  const defender = makeActor({
    id: "m-def",
    name: "Защитник",
    chars: { ws: 60 },
    items: [mainHand, offHand]
  });

  // Tie (2 DoS vs 2 DoS): defender threshold 60 (roll 50 = 2 DoS) vs attackerThreshold 45 -> defender wins!
  const defWinTie = await resolveManeuverOpposed(
    { maneuver: "feint", attackerUuid: attacker.uuid, attackerDeg: "2", attackerThreshold: "45" },
    { attackerActor: attacker, defenderActor: defender, forcedRoll: 50, silent: true }
  );
  assert.equal(defWinTie.attackerWins, false, "Higher defender threshold (60 > 45) wins DoS tie");

  // Tie (2 DoS vs 2 DoS): attackerThreshold 65 >= defender threshold 60 -> attacker wins!
  const atkWinTie = await resolveManeuverOpposed(
    { maneuver: "feint", attackerUuid: attacker.uuid, attackerDeg: "2", attackerThreshold: "65" },
    { attackerActor: attacker, defenderActor: defender, forcedRoll: 50, silent: true }
  );
  assert.equal(atkWinTie.attackerWins, true, "Higher attackerThreshold (65 >= 60) wins DoS tie");

  // Disarm honors explicit ds.weaponId (disarms off-hand dagger instead of main sword)
  const disarmRes = await resolveManeuverOpposed(
    { maneuver: "disarm", attackerUuid: attacker.uuid, attackerDeg: "4", weaponId: "w-off" },
    { attackerActor: attacker, defenderActor: defender, forcedRoll: 90, silent: true }
  );
  assert.equal(disarmRes.attackerWins, true);
  assert.equal(disarmRes.effects.weaponId, "w-off");
  assert.equal(offHand.system.equipped, false, "Specified weaponId unequipped");
  assert.equal(mainHand.system.equipped, true, "Primary weapon untouched when off-hand weaponId specified");
});

test("Turn effects: expiring activePrayer cleans up faithPrayer AEs on caster AND allies (via allyUuids and game.actors)", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const prevCanvas = globalThis.canvas;
  const prevFromUuid = globalThis.fromUuid;

  const priest = makeActor({ id: "priest-1", name: "Проповедник" });
  const ally1 = makeActor({ id: "ally-1", name: "Сестра 1" });
  const ally2 = makeActor({ id: "ally-2", name: "Сестра 2" });
  const otherPriestAlly = makeActor({ id: "ally-3", name: "Другой отряд" });

  const prayerItem = { id: "pr-1", name: "Император Защищает" };
  const mkAe = (id, casterId, casterUuid, extraFlags = {}) => ({
    id,
    disabled: false,
    ...buildPrayerActiveEffectData(prayerItem, { rounds: 1, casterId, casterUuid }),
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
  });

  priest.effects.push(mkAe("ef-p", priest.id, priest.uuid));
  ally1.effects.push(mkAe("ef-a1", "", "")); // tracked via allyUuids
  const a2Ef = mkAe("ef-a2", priest.id, priest.uuid);
  a2Ef.flags[NS].prayerCasterUuid = priest.uuid;
  ally2.effects.push(a2Ef);
  otherPriestAlly.effects.push(mkAe("ef-other", "priest-other", "Actor.priest-other"));

  await priest.setFlag(NS, "activePrayer", { id: "pr-1", name: "Император Защищает", rounds: 1, allyUuids: [ally1.uuid] });

  globalThis.ChatMessage = { create: async (d) => d, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.game = {
    actors: [priest, ally1, ally2, otherPriestAlly],
    combat: null,
    settings: { get: () => "publicroll" }
  };
  globalThis.canvas = { tokens: { placeables: [] } };
  globalThis.fromUuid = async (u) => ([priest, ally1, ally2, otherPriestAlly].find(a => a.uuid === u) || null);

  try {
    await endOfTurn(priest);
    assert.equal(priest.getFlag(NS, "activePrayer"), undefined, "activePrayer flag cleared");
    assert.equal(priest.effects.length, 0, "Caster faithPrayer AE deleted");
    assert.equal(ally1.effects.length, 0, "Ally tracked in allyUuids had faithPrayer AE deleted");
    assert.equal(ally2.effects.length, 0, "Ally in game.actors with prayerCasterUuid had faithPrayer AE deleted");
    assert.equal(otherPriestAlly.effects.length, 1, "Unrelated priest's prayer AE preserved");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
    globalThis.canvas = prevCanvas;
    globalThis.fromUuid = prevFromUuid;
  }
});

test("Auto-combat resolution passes attacker & messageId into _performParry/_performDodge so Feint blocks defense", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevUi = globalThis.ui;
  const prevDom = globalThis.DOMParser;
  const prevConfig = globalThis.CONFIG;
  const warns = [];

  const attacker = makeActor({ id: "ar-atk", name: "Фехтовальщик" });
  const defender = makeActor({
    id: "ar-def",
    name: "Жертва",
    wounds: { value: 20, max: 20, critical: 0 },
    skills: { dodge: { rank: "expert" } }
  });
  await defender.setFlag(NS, "feintedAgainst", {
    attackerUuid: attacker.uuid, attackerActorUuid: attacker.uuid, attackerId: attacker.id,
    attackerName: attacker.name, round: 2, expiresRound: 3
  });

  const tok = {
    id: "tok-def",
    uuid: "Scene.s1.Token.tok-def",
    actor: defender,
    document: { uuid: "Scene.s1.Token.tok-def", actor: defender }
  };

  // Minimal DOMParser mock for autoResolveAttackMessage
  const dmgBtn = { dataset: { damage: "10", penetration: "0", damageType: "impact", hitLocation: "Торс" } };
  const dodgeBtn = { dataset: { extraMod: "0", cost: "1" } };
  globalThis.DOMParser = class {
    parseFromString() {
      return {
        querySelectorAll: (sel) => (sel.includes("wh-apply-dmg-btn") ? [dmgBtn] : []),
        querySelector: (sel) => {
          if (sel.includes("wh-dodge-btn")) return dodgeBtn;
          if (sel.includes("wh-apply-dmg-btn")) return dmgBtn;
          return null;
        }
      };
    }
  };
  globalThis.ChatMessage = { create: async (d) => d, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.Roll = makeFakeRollClass([5]);
  globalThis.ui = { notifications: { warn: (m) => warns.push(m), info: () => {} } };
  globalThis.CONFIG = { sounds: { dice: "" } };
  globalThis.game = {
    user: { isGM: true, targets: new Set([tok]) },
    settings: { get: () => true },
    combat: { started: false, round: 2, combatants: [] },
    messages: { get: () => null }
  };

  const msgFlags = {
    [NS]: {
      attack: { actorId: attacker.id, actorUuid: attacker.uuid, tokenUuid: "" },
      targets: []
    }
  };
  const message = {
    id: "msg-auto-feint",
    isAuthor: true,
    content: "<div/>",
    flags: msgFlags,
    getFlag: (ns, k) => msgFlags[ns]?.[k],
    setFlag: async (ns, k, v) => { msgFlags[ns][k] = v; }
  };

  try {
    await autoResolveAttackMessage(message, dmgFromDataset);
    assert.ok(warns.some(w => /Финт/.test(w)), "autoResolveAttackMessage passed attacker/messageId and Feint blocked Dodge");
    assert.equal(defender.getFlag(NS, "feintedAgainst")?.consumedOnMessageId, "msg-auto-feint", "Feint bound to attack messageId");
    assert.equal(defender.system.wounds.value, 14, "Damage (10 - 4 T.b = 6) went through after Feint blocked Dodge");
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.ui = prevUi;
    globalThis.DOMParser = prevDom;
    globalThis.CONFIG = prevConfig;
  }
});
