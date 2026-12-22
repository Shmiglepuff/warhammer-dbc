import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import {
  sanitizePlainObject,
  sanitizePsyFormulaOrNum,
  HIT_ALLOWED_KEYS,
  validateDamageRelay,
  validatePsyApply
} from "../module/helpers/socket-auth.mjs";
import { ITEM_PART_TEMPLATES, HOT_TEMPLATES, DEFERRED_TEMPLATES } from "../module/helpers/template-loader.mjs";
import { unnaturalRating } from "../module/helpers/test.mjs";
import { resolveActor } from "../module/helpers/actor-resolve.mjs";
import {
  actorApplicableEffects,
  resolveFrenzyState,
  findCombatantForActor
} from "../module/automation/core/actor-access.mjs";
import { applyDerivedEnhancements } from "../module/automation/core/derived-effects.mjs";
import { isUndyingExpired } from "../module/automation/combat/turn-automation.mjs";
import { parseGearTokens } from "../module/automation/rules/elite-gear.mjs";
import { buildCanonicalCatalog, planActorSync } from "../module/seed/world-sync.mjs";
import { LOYAL_ENGINES } from "../module/loyalists/engines.mjs";
import { buildItemChatHtml } from "../module/sheets/character/qol-helpers.mjs";
import { TAB_MANIFEST } from "../module/sheets/actor/lazy-tabs.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeActor(items = [], overrides = {}) {
  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  for (const ck of Object.keys(sys.characteristics)) {
    sys.characteristics[ck].base = 40;
    sys.characteristics[ck].advance = 0;
    sys.characteristics[ck].improvement = 0;
    sys.characteristics[ck].supernatural = 0;
  }
  if (overrides.system) Object.assign(sys, overrides.system);
  const itemObjs = items.map((it, idx) => ({
    id: it.id || `it${idx}`,
    _id: it.id || `it${idx}`,
    type: it.type || "gear",
    name: it.name || `Item ${idx}`,
    img: it.img || "icons/svg/item-bag.svg",
    system: structuredClone(it.system || {}),
    flags: structuredClone(it.flags || {}),
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
  }));
  const col = Object.assign([...itemObjs], {
    contents: itemObjs,
    get(id) { return itemObjs.find(x => x.id === id) || null; },
    filter(fn) { return itemObjs.filter(fn); },
    find(fn) { return itemObjs.find(fn); },
    some(fn) { return itemObjs.some(fn); }
  });
  return {
    id: overrides.id || "act1",
    uuid: overrides.uuid || "Actor.act1",
    name: overrides.name || "Test Subject",
    type: overrides.type || "character",
    isOwner: true,
    isToken: Boolean(overrides.isToken),
    system: sys,
    _source: overrides._source || { system: structuredClone(sys) },
    items: col,
    effects: overrides.effects || [],
    allApplicableEffects: overrides.allApplicableEffects,
    flags: overrides.flags || {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
  };
}

test("v0.6.0 Domain 1: Armor stacking order, extraReactions idempotency, socket-auth security & template-loader", () => {
  // 1. P0 Armor stacking order invariance: stacks:true before stacks:false MUST equal reverse order
  const underLayer = { id: "a1", type: "armor", name: "Underlayer", system: { ...structuredClone(SYSTEM_DEFAULTS.Item.armor), equipped: true, stacks: true, body: 2 } };
  const mainPlate = { id: "a2", type: "armor", name: "Main Plate", system: { ...structuredClone(SYSTEM_DEFAULTS.Item.armor), equipped: true, stacks: false, body: 8 } };
  const orderA = makeActor([underLayer, mainPlate]);
  const orderB = makeActor([mainPlate, underLayer]);
  prepareCharacterData(orderA);
  prepareCharacterData(orderB);
  assert.equal(orderA.system.absorption.armorOnly.body, 10, "stacks:true before main armor must add to 10");
  assert.equal(orderB.system.absorption.armorOnly.body, 10, "main armor before stacks:true must add to 10");

  // 2. P0 extraReactions must not create phantom +2 reactions when negative modifier removed
  const negItem = {
    id: "tr1", type: "trait", name: "Slow",
    system: { effects: { reactionsMod: -2 } }
  };
  const reactActor = makeActor([negItem]);
  prepareCharacterData(reactActor);
  assert.equal(reactActor.system.extraReactions, 0);
  reactActor.items.length = 0;
  reactActor.items.contents.length = 0;
  prepareCharacterData(reactActor);
  assert.equal(reactActor.system.extraReactions, 0, "Removing -2 reactionsMod must not invent phantom +2 extraReactions");

  // 3. P1 unnaturalRating respects armorStripUnnaturalAg
  const stripped = makeActor([], { system: { armorStripUnnaturalAg: true } });
  stripped.system.characteristics.ag.supernatural = 4;
  assert.equal(unnaturalRating(stripped, "ag"), 0, "armorStripUnnaturalAg suppresses Unnatural Ag");

  // 4. P0 socket-auth: sanitizePlainObject strips nested __proto__/constructor, HIT_ALLOWED_KEYS has all 6 combat keys
  const poisoned = JSON.parse('{"ok":1,"nested":{"__proto__":{"polluted":true},"a":2}}');
  const clean = sanitizePlainObject(poisoned);
  assert.equal(Object.prototype.hasOwnProperty.call(clean.nested || {}, "__proto__"), false);
  assert.equal(({}).polluted, undefined);
  for (const k of ["shieldRatingPenalty", "distortionRating", "deflagrate", "basePenetration", "meltaDoubled", "calledShot"]) {
    assert.ok(HIT_ALLOWED_KEYS.has(k), `HIT_ALLOWED_KEYS must include ${k}`);
  }

  // 5. P0 socket-auth: sanitizePsyFormulaOrNum rejects bound bypasses like 10d100 or 50+50+50+50
  assert.equal(sanitizePsyFormulaOrNum("10d100", 0, 50).ok, false);
  assert.equal(sanitizePsyFormulaOrNum("50+50+50+50", 0, 50).ok, false);
  assert.deepEqual(sanitizePsyFormulaOrNum("1d10+4", 0, 50), { ok: true, value: "1d10+4" });
  assert.deepEqual(sanitizePsyFormulaOrNum("min(1d10+4,10)", 0, 50), { ok: true, value: "min(1d10+4,10)" });

  // 6. P0 socket-auth: plain chat message "hi" is NOT a valid attack card for cross-player damage
  const resBadDmg = validateDamageRelay(
    { targetActorUuid: "Actor.pc2", attackMessageId: "m1", hits: [{ rawDamage: 20 }] },
    {
      requester: { id: "u1", isGM: false },
      targetActor: { id: "pc2", ownership: { u2: 3 }, testUserPermission: () => false },
      message: { id: "m1", author: { id: "u1" }, content: "hi", flags: {} },
      scene: { tokens: [] }
    }
  );
  assert.equal(resBadDmg.ok, false, "Plain chat message must not authorize cross-player damage relay");

  // 7. P0 socket-auth: validatePsyApply rejects cross-player PC debuff without caster ownership or psy card
  const resBadPsy = validatePsyApply(
    { kind: "charDamage", targetActorUuids: ["Actor.pc2"], effectData: { charDamageStat: "s", charDamageFormula: "10" } },
    {
      requester: { id: "u1", isGM: false },
      targets: [{ uuid: "Actor.pc2", actor: { id: "pc2", ownership: { u2: 3 }, testUserPermission: () => false } }],
      scene: { tokens: [] }
    }
  );
  assert.equal(resBadPsy.ok, false, "Non-GM player cannot psy-damage another player PC without valid psy card");

  // 8. P0 template-loader maps cybernetic -> implant.hbs & mentalDisorder -> talent.hbs; HOT_TEMPLATES stays lean
  assert.ok(ITEM_PART_TEMPLATES.cybernetic.endsWith("/implant.hbs"));
  assert.ok(ITEM_PART_TEMPLATES.mentalDisorder.endsWith("/talent.hbs"));
  assert.equal(ITEM_PART_TEMPLATES.malignancy, undefined);
  assert.ok(HOT_TEMPLATES.length <= 15, `HOT_TEMPLATES must stay lean (got ${HOT_TEMPLATES.length})`);
  assert.ok(DEFERRED_TEMPLATES.some(p => p.endsWith("/actor/ship/tab-bridge.hbs")));
  assert.ok(DEFERRED_TEMPLATES.some(p => p.endsWith("/actor/vehicle/tab-overview.hbs")));

  // 9. Unified resolveActor never falls back to prototype on missing .Token. UUID
  assert.equal(resolveActor({ uuid: "Scene.s1.Token.missing.Actor.p1", id: "p1" }), null);
});

test("v0.6.0 Domain 2 & 3: ActiveEffects allApplicableEffects, Frenzy off, Undying expiry, Unlinked combatant, Elite parser & Loyalist engines", () => {
  // 1. P0 actorApplicableEffects uses allApplicableEffects() (Foundry v13/v14 Item-transferred AEs)
  const transferredAe = {
    id: "ae1", disabled: false, isSuppressed: false,
    changes: [{ key: "wda.char.ws", mode: 2, value: "10" }]
  };
  const aeActor = makeActor([], {
    effects: [],
    allApplicableEffects() { return [transferredAe]; }
  });
  assert.equal(actorApplicableEffects(aeActor).length, 1);
  prepareCharacterData(aeActor);
  applyDerivedEnhancements(aeActor);
  assert.equal(aeActor.system.characteristics.ws.total, 50, "Item-transferred AE must apply via allApplicableEffects()");

  // 2. P0 Legacy frenzied flag does NOT lock Frenzy ON when _source.system.conditions.frenzied === false
  const frenzOff = makeActor([], {
    flags: { "warhammer-dbc": { frenzied: true } }
  });
  frenzOff._source.system.conditions.frenzied = false;
  frenzOff.system.conditions.frenzied = false;
  assert.equal(resolveFrenzyState(frenzOff), false, "Explicit conditions.frenzied=false overrides legacy flag");

  // 3. P0 Expired Undying object { remaining: 0, expired: true } is recognized as expired
  const deadUndying = makeActor([], {
    flags: { "warhammer-dbc": { undyingRounds: { remaining: 0, expired: true } } }
  });
  assert.equal(isUndyingExpired(deadUndying), true);

  // 4. P0 Synthetic unlinked token does NOT match sibling token's Combatant sharing prototype actorId
  const unlinkedTok = makeActor([], { id: "proto1", uuid: "Scene.s1.Token.tokB.Actor.proto1", isToken: true });
  unlinkedTok.token = { id: "tokB", uuid: "Scene.s1.Token.tokB" };
  const mockCombat = {
    combatants: [{ id: "cb1", actorId: "proto1", tokenId: "tokA", token: { id: "tokA", uuid: "Scene.s1.Token.tokA" } }]
  };
  assert.equal(findCombatantForActor(unlinkedTok, mockCombat), null, "Unlinked token must never match sibling token's combatant");

  // 5. P1 parseGearTokens does not split "40mm Grenade" into qty=40 and preserves alias with quality
  const parsed = parseGearTokens("40mm Grenade, Болтер (Good.Q) (Именной)");
  assert.equal(parsed[0].qty, 1);
  assert.match(parsed[0].name, /40mm/i);
  assert.equal(parsed[1].quality, "good");
  assert.equal(parsed[1].alias, "Именной");

  // 6. P0 Loyalist engines decomposed with cleaned text & declarative fx objects
  const enginesArr = Object.values(LOYAL_ENGINES);
  assert.equal(enginesArr.length, 52);
  let fxCount = 0;
  for (const eng of enginesArr) {
    for (const sp of (eng.spends || [])) {
      assert.ok(!/•/.test(sp.desc || ""), `No stray PDF bullets in ${eng.name}/${sp.label}`);
      if (sp.fx && Object.keys(sp.fx).length > 0) fxCount++;
    }
  }
  assert.ok(fxCount >= 30, `Expected >= 30 declarative spend fx objects, got ${fxCount}`);
});

test("v0.6.0 Domain 4 & 5: Lazy-tab manifest, Item chat card, Daemon Weapon world-sync protection, CharGen draft & templates", () => {
  // 1. P0 Unified TAB_MANIFEST covers combat tech/ecg, gear surgeon, advance psyker/items
  assert.ok(TAB_MANIFEST.combat.context.includes("tech"), "combat lazy tab hydrates techMiracles");
  assert.ok(TAB_MANIFEST.combat.context.includes("bodyEcg"), "combat lazy tab hydrates body.ecg");
  assert.ok(TAB_MANIFEST.gear.listeners.includes("surgeon"), "gear lazy tab binds surgeon button");
  assert.ok(TAB_MANIFEST.advance.context.includes("psyker"), "advance lazy tab hydrates psyker.isEldar");
  assert.ok(TAB_MANIFEST.advance.listeners.includes("items"), "advance lazy tab binds item context menu");

  // 2. P0 buildItemChatHtml renders real weapon RoF, real armor AP, and proper Russian labels
  const wepHtml = buildItemChatHtml({
    name: "Болтер", type: "weapon",
    system: { range: "100м", rof_single: true, rof_semi: 3, rof_full: 0, damage: "1d10+5", damageType: "blast", penetration: 4 }
  });
  assert.match(wepHtml, /S\/3\/–/, "Weapon chat card renders RoF");
  const armHtml = buildItemChatHtml({
    name: "Панцирь", type: "armor",
    system: { head: 5, body: 6, leftArm: 5, rightArm: 5, leftLeg: 5, rightLeg: 5 }
  });
  assert.match(armHtml, /Г5\/К6\/Р5\/Н5/, "Armor chat card renders AP");
  const psyTechHtml = buildItemChatHtml({ name: "Чудо", type: "techPower", system: {} });
  assert.ok(!psyTechHtml.includes("techPower"), "techPower displays Russian type label");

  // 3. P0 world-sync protects bound Daemon Weapons from stock stat overwrite
  const stockSword = {
    name: "Силовой Меч", type: "weapon",
    system: { damage: "1d10+5", penetration: 5, weaponProps: [{ key: "powerField" }], daemonWeapon: { bound: false } }
  };
  const boundSword = {
    id: "dw1", name: "Силовой Меч", type: "weapon",
    system: { damage: "1d10+11", penetration: 11, weaponProps: [{ key: "powerField" }, { key: "reinforced" }], daemonWeapon: { bound: true } }
  };
  const dwActor = makeActor([boundSword]);
  const plan = planActorSync(dwActor, buildCanonicalCatalog({ weapons: [stockSword] }));
  const dwUpd = plan.itemUpdates.find(u => u._id === "dw1");
  assert.equal(dwUpd?.["system.damage"], undefined, "world-sync must NOT overwrite bound Daemon Weapon damage");
  assert.equal(dwUpd?.["system.penetration"], undefined, "world-sync must NOT overwrite bound Daemon Weapon penetration");
  assert.equal(dwUpd?.["system.weaponProps"], undefined, "world-sync must NOT overwrite bound Daemon Weapon props");

  // 4. P0 Templates: tab-possession SVG ring has actor.id, shield.hbs has quality, infamy-strip fixed, CharGen draft accepts {vals}
  const possHbs = fs.readFileSync(path.join(root, "templates/actor/parts/tab-possession.hbs"), "utf8");
  assert.equal(/href="#tt-r\d+"/.test(possHbs), false, "All #tt-r* uses in tab-possession.hbs must include -{{actor.id}}");
  const shieldHbs = fs.readFileSync(path.join(root, "templates/item/parts/shield.hbs"), "utf8");
  assert.match(shieldHbs, /name="system\.quality"/, "shield.hbs must allow editing Forcefield quality");
  const draftSrc = fs.readFileSync(path.join(root, "module/apps/chargen/state-draft.mjs"), "utf8");
  assert.match(draftSrc, /Array\.isArray\(row\?\.vals\)/, "CharGen draft loader must accept { vals, sum } roll rows");
});

test("v0.6.2 Foundry v14 TypeDataModel: LooseSchemaField._cleanType and WarhammerSystemModel.cleanData forward _state", async () => {
  const modelsSrc = fs.readFileSync(path.join(root, "module/data/models.mjs"), "utf8");
  assert.match(modelsSrc, /_cleanType\(data,\s*options,\s*_state\s*=\s*\{\}\)/, "LooseSchemaField._cleanType must accept and default _state");
  assert.match(modelsSrc, /super\._cleanType\(data,\s*options,\s*_state\)/, "LooseSchemaField._cleanType must forward _state to super._cleanType (Foundry v14)");
  assert.match(modelsSrc, /static cleanData\(source\s*=\s*\{\},\s*options\s*=\s*\{\},\s*_state\s*=\s*\{\}\)/, "WarhammerSystemModel.cleanData must accept and default _state");
  assert.match(modelsSrc, /super\.cleanData\(source,\s*options,\s*_state\)/, "WarhammerSystemModel.cleanData must forward _state to super.cleanData (Foundry v14)");

  const { _internals, ACTOR_MODELS } = await import("../module/data/models.mjs");
  const seenStates = [];
  const origClean = Object.getPrototypeOf(_internals.LooseSchemaField.prototype)._cleanType;
  Object.getPrototypeOf(_internals.LooseSchemaField.prototype)._cleanType = function(data, options, _state) {
    // Reproduce Foundry v14 foundry.mjs:9750 dereferencing _state.source
    assert.ok(_state && typeof _state === "object", "Foundry v14 requires defined _state object in SchemaField._cleanType");
    seenStates.push(_state.source);
    return origClean.call(this, data, options, _state);
  };
  try {
    const cleaned = ACTOR_MODELS.character.cleanData(
      { wounds: { value: "12", max: 18, customKey: "keep" }, customRoot: 42 },
      { partial: true },
      { source: { wounds: { value: 10, max: 18 } } }
    );
    assert.equal(cleaned.wounds.value, 12);
    assert.equal(cleaned.wounds.customKey, "keep");
    assert.equal(cleaned.customRoot, 42);
    assert.ok(seenStates.length > 0, "Nested LooseSchemaField._cleanType must be exercised");
  } finally {
    Object.getPrototypeOf(_internals.LooseSchemaField.prototype)._cleanType = origClean;
  }
});

test("v0.6.4 Foundry v14 Bio-Scan: buildBioscan preserves slash when getRoute strips trailing slash", async () => {
  const { buildBioscan } = await import("../module/sheets/bioscan.mjs");
  const prevFoundry = globalThis.foundry;
  globalThis.foundry = {
    utils: {
      // Simulate Foundry v14 getRoute stripping trailing slashes
      getRoute: (p) => "/" + String(p).replace(/^\/+/, "").replace(/\/+$/, "")
    }
  };
  try {
    const male = buildBioscan({ uid: "m1", bodyType: "male" });
    const female = buildBioscan({ uid: "f1", bodyType: "female" });
    assert.match(male.svg, /href="\/systems\/warhammer-dbc\/assets\/body\/scan\/head-fill\.png"/);
    assert.doesNotMatch(male.svg, /scanhead-fill\.png/);
    assert.match(female.svg, /href="\/systems\/warhammer-dbc\/assets\/body\/female\/scan\/head-fill\.png"/);
    assert.doesNotMatch(female.svg, /scanhead-fill\.png/);
  } finally {
    globalThis.foundry = prevFoundry;
  }
});
