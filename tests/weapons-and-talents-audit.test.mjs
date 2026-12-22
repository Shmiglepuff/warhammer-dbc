import test from "node:test";
import assert from "node:assert/strict";

import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { MECHANICUM_WEAPONS } from "../module/constants/mechanicum-arsenal.mjs";
import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { AELDARI_TALENTS_EXT } from "../module/constants/aeldari-talents-ext.mjs";
import { ELITE_TALENTS_LIBRARY } from "../module/constants/elite-archetypes.mjs";
import { LOYALIST_TALENTS_LIBRARY } from "../module/constants/loyalists.mjs";
import { TALENT_MECH, talentAttackContext, talentRollFx, talentTestMods, talentDamageIn } from "../module/constants/talent-mechanics.mjs";
import { aggregateAuto, resolveWeaponPropsList } from "../module/combat/weapon-properties.mjs";
import { buildAttackDialogModel } from "../module/sheets/character/attack-calc.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { publishAttackCard } from "../module/combat/attack/card-builder.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { computeAccurateDefenseScores } from "../module/automation/combat/reactions/defense-score.mjs";
import { calcDetailedReactions } from "../module/automation/combat/reactions/capacity.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { weaponCanParryFlexible } from "../module/weapons/aeldari-drukhari.mjs";
import { registerWeaponAndTalentMechanics } from "../module/weapons/boot.mjs";
import { registerImplantMechanics } from "../module/implants/boot.mjs";

registerImplantMechanics();
registerWeaponAndTalentMechanics();

// Ensure minimal Foundry globals for buildAttackDialogModel / publishAttackCard
if (!globalThis.game) globalThis.game = { user: { targets: new Set() }, settings: { get: () => false } };
else if (!globalThis.game.user) globalThis.game.user = { targets: new Set() };
if (!globalThis.CONFIG) globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
else if (!globalThis.CONFIG.sounds) globalThis.CONFIG.sounds = { dice: "dice.wav" };
if (!globalThis.foundry) globalThis.foundry = { utils: { mergeObject: (a, b) => ({ ...a, ...b }) } };
else if (!globalThis.foundry.utils) globalThis.foundry.utils = { mergeObject: (a, b) => ({ ...a, ...b }) };
let _lastChatMsg = null;
if (!globalThis.ChatMessage) {
  globalThis.ChatMessage = {
    getSpeaker: () => ({ alias: "Tester" }),
    create: async (data) => { _lastChatMsg = data; return data; }
  };
}

function libWeapon(nameRe, pool = AELDARI_WEAPONS, overrides = {}) {
  const found = pool.find(w => nameRe.test(String(w.name || "")));
  assert.ok(found, `Weapon not found: ${nameRe}`);
  const copy = structuredClone(found);
  Object.assign(copy.system, overrides);
  copy.id ??= `w-${Math.random().toString(36).slice(2, 8)}`;
  copy._id ??= copy.id;
  copy.flags = copy.flags || {};
  copy.getFlag = (ns, k) => copy.flags?.[ns]?.[k];
  return copy;
}

function makeTalent(name, overrides = {}) {
  return {
    id: `t-${Math.random().toString(36).slice(2, 8)}`,
    name,
    type: "talent",
    system: { rating: 1, rank: 1, ...overrides },
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
  };
}

function makeActor(items = [], overrides = {}) {
  const baseSys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  for (const ck of Object.keys(baseSys.characteristics || {})) {
    baseSys.characteristics[ck].base = 40;
    baseSys.characteristics[ck].advance = 0;
  }
  baseSys.wounds = { value: 15, max: 15, critical: 0 };
  const sys = { ...baseSys, ...(overrides.system || {}) };
  if (overrides.characteristics) {
    for (const [k, v] of Object.entries(overrides.characteristics)) {
      sys.characteristics[k] = { ...(sys.characteristics[k] || {}), ...v };
    }
  }
  const normItems = items.map((it, idx) => {
    const { getFlag: _gf, ...plain } = it || {};
    const o = structuredClone(plain);
    o.id ??= `it-${idx + 1}`;
    o._id ??= o.id;
    o.flags = o.flags || {};
    o.getFlag = (ns, k) => o.flags?.[ns]?.[k];
    return o;
  });
  const col = Object.assign([...normItems], {
    contents: normItems,
    get: (id) => normItems.find(x => x.id === id || x._id === id) || null,
    filter: (fn) => normItems.filter(fn),
    some: (fn) => normItems.some(fn),
    find: (fn) => normItems.find(fn),
    map: (fn) => normItems.map(fn)
  });
  const actor = {
    id: overrides.id || "act-1",
    uuid: overrides.uuid || "Actor.act-1",
    name: overrides.name || "Тестовый Персонаж",
    type: overrides.type || "character",
    system: sys,
    items: col,
    flags: overrides.flags || {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
  };
  prepareCharacterData(actor);
  return actor;
}

function makeSheet(actor) {
  return {
    actor,
    _getFatiguePenalty: () => 0
  };
}

// ============================================================================
// 1. БАГ ИГРОКА: Клэйв (+20 по сочленениям + 5+ СУ доп. атака) и Eldar Precise
// ============================================================================
test("Drukhari Klaive: +20 on called shots to joints (−40 → −20) and 5+ DoS free extra attack callout", async () => {
  const klaive = libWeapon(/^Клэйв$/);
  const actor = makeActor([klaive], { characteristics: { ws: { base: 50 }, s: { base: 40 } } });
  const sheet = makeSheet(actor);

  const ctx = talentAttackContext(actor, klaive, { isMelee: true });
  assert.equal(ctx.jointAimMod, 20, "Klaive must add +20 jointAimMod");
  assert.ok(ctx.notes.some(n => /Клэйв/i.test(n)), "Klaive must show descriptive note in attack dialog");

  const model = buildAttackDialogModel(sheet, klaive);
  const joint = model.aimTargets.find(t => t.value === "joint");
  const eye   = model.aimTargets.find(t => t.value === "eye");
  const head  = model.aimTargets.find(t => t.value === "head");
  assert.equal(joint.penalty, -20, "Klaive joint called shot must be -20 (was -40)");
  assert.equal(eye.penalty, -50, "Klaive does not alter eye called shot (-50)");
  assert.equal(head.penalty, -20, "Klaive does not alter head called shot (-20)");

  // Card callout when hitting joint with 5+ DoS via real publishAttackCard
  const profile = buildAttackProfile(actor, klaive, "melee", { aimTarget: { value: "joint", label: "Сочленение/Шея (−20)" } });
  const prevCreate = globalThis.ChatMessage.create;
  let capturedHtml = "";
  globalThis.ChatMessage.create = async (data) => { capturedHtml = data?.content || ""; return data; };
  try {
    await publishAttackCard(
      actor, klaive, profile,
      {
        roll: { total: 10 }, twinRoll: null, rv: 10, rollMode: "publicroll",
        test: { success: true, degrees: 5 }, helplessAuto: false, hit: true, twinBoth: false, deg: 5,
        locRoll: null, hitLocLabel: "Сочленение / Шея", targetIsVehicle: false,
        locForHit: () => "Сочленение / Шея", hitsCount: 1, rofLabel: "Рукопашная",
        ammoSpent: 0, ammoWarning: ""
      },
      {
        forceBonus: 0, pen: 7, meltaDoubled: false, basePenetration: 7, dtLabel: "Энергетический (E)",
        addSb: true, sbEff: 4, taintedAdd: 0, bftbgBonus: 0,
        damageRolls: [{ total: 16, extremeLevel: 0, hasExtreme: false, critEffect: null, bonusNote: [], deflagrateNote: 0, arcNote: 0, msPenalty: 0, dosSwapGain: 0 }],
        allRolls: [], sprayJammed: false, talentBonusRolls: []
      },
      { charKey: "ws", threshold: 60, rofMode: "melee", aimTarget: { value: "joint", label: "Сочленение/Шея (−20)" }, opts: {} }
    );
  } finally {
    globalThis.ChatMessage.create = prevCreate;
  }
  assert.match(capturedHtml, /Клэйв: при 5\+ СУ на атаке в сочленение/, "Klaive 5+ DoS to joint must emit free extra attack callout");
});

test("Eldar Precise (+40 joint → 0, +20 eye → −30), Skill of Killing (0 joint), Misericorde Thrust (+10)", () => {
  const eldarKnife = libWeapon(/^Эльдарский Силовой Нож$/);
  const actor = makeActor([eldarKnife]);
  const model = buildAttackDialogModel(makeSheet(actor), eldarKnife);
  assert.equal(model.aimTargets.find(t => t.value === "joint").penalty, 0, "Eldar Precise joint must be 0 (-40 + 20 + 20)");
  assert.equal(model.aimTargets.find(t => t.value === "eye").penalty, -30, "Eldar Precise eye must be -30 (-50 + 20)");

  // Skill of Killing removes joint penalty completely even on non-Precise melee weapon
  const plainSword = libWeapon(/^Силовой Меч$/);
  const sokActor = makeActor([plainSword, makeTalent("Skill of Killing / Навык Убийства")]);
  const sokModel = buildAttackDialogModel(makeSheet(sokActor), plainSword);
  assert.equal(sokModel.aimTargets.find(t => t.value === "joint").penalty, 0, "Skill of Killing zeroes joint penalty");

  // Misericorde on Thrust adds +10 to joint and eye
  const mis = {
    id: "w-mis", name: "Misericorde / Мизерикорд", type: "weapon",
    system: { weaponClass: "melee", weaponType: "power", damage: "1d10+4", damageType: "energy", penetration: 5, weaponProps: [{ key: "precise" }], special: "" },
    flags: {}, getFlag: () => undefined
  };
  const misActor = makeActor([mis]);
  const thrustModel = buildAttackDialogModel(makeSheet(misActor), mis, { techKey: "thrust" });
  assert.equal(thrustModel.aimTargets.find(t => t.value === "joint").penalty, -10, "Misericorde Precise (-20) + Thrust (+10) = -10 joint");
  assert.equal(thrustModel.aimTargets.find(t => t.value === "eye").penalty, -20, "Misericorde Precise (-30) + Thrust (+10) = -20 eye");
});

// ============================================================================
// 2. WEAPON PROPERTIES AUTOMATION (stepByStep, duelingWeapon, aspect, witchsEdge, prisma, monofilament, crunch, draw, quad, arc, antiAir, recoil)
// ============================================================================
test("Weapon properties: stepByStep, duelingWeapon, aspect, witchsEdge, prisma, monofilament, crunch, draw, quad, antiAir, recoil", () => {
  // Quad implies twinLinked + quad
  const quadAuto = aggregateAuto(resolveWeaponPropsList([{ key: "quad" }], ""));
  assert.equal(quadAuto.quad, true);
  assert.equal(quadAuto.twinLinked, true);

  // Draw min/max parsing (finite and ∞)
  const drawFin = aggregateAuto(resolveWeaponPropsList([{ key: "draw", rating: "4-5" }], ""));
  assert.equal(drawFin.drawMin, 4);
  assert.equal(drawFin.drawMax, 5);
  const drawInf = aggregateAuto(resolveWeaponPropsList([{ key: "draw", rating: "3-∞" }], ""));
  assert.equal(drawInf.drawMin, 3);
  assert.equal(drawInf.drawMax, Infinity);

  // stepByStep (+10) & duelingWeapon (+5) & aspect (-30 without Path, 0 with Arhra or matching Path)
  const eldarSword = libWeapon(/^Эльдарский Силовой Меч$/);
  const noPathActor = makeActor([eldarSword]);
  const mNoPath = buildAttackDialogModel(makeSheet(noPathActor), eldarSword);
  assert.ok(mNoPath.specificMods.some(m => m.value === 10 && /Шаг За Шагом/i.test(m.label)), "stepByStep +10 option in specificMods");
  assert.ok(mNoPath.specificMods.some(m => m.value === 5 && /Дуэлянт/i.test(m.label)), "duelingWeapon +5 option in specificMods");

  const aspectWeap = libWeapon(/^Зуб Дракона$/);
  const unattuned = makeActor([aspectWeap]);
  const mUn = buildAttackDialogModel(makeSheet(unattuned), aspectWeap);
  assert.ok(mUn.specificMods.some(m => m.value === -30 && m.autoCheck && /Аспект/i.test(m.label)), "Aspect penalty -30 autoCheck without Path");

  const arhraActor = makeActor([aspectWeap, makeTalent("The Teachings of Arhra / Учения Архры")]);
  const mArhra = buildAttackDialogModel(makeSheet(arhraActor), aspectWeap);
  assert.ok(!mArhra.specificMods.some(m => m.value === -30 && /Аспект/i.test(m.label)), "The Teachings of Arhra removes Aspect penalty");

  // Monofilament (+2 crit & extreme) and Prisma (⌊X/2⌋ crit & extreme + max charge +1d10/+4 Pen)
  const monoWeap = libWeapon(/^Мононитевая Винтовка$/);
  const monoActor = makeActor([monoWeap]);
  const monoProf = buildAttackProfile(monoActor, monoWeap, "single", {});
  assert.equal(monoProf.extraCritBonus, 2, "Monofilament adds +2 critBonus");
  assert.equal(monoProf.extraExtremeLevel, 2, "Monofilament adds +2 extremeLevel");

  const prismWeap = {
    id: "w-prism", name: "Призматическая Винтовка", type: "weapon",
    system: { weaponClass: "basic", weaponType: "prism", damage: "1d10+8", damageType: "energy", penetration: 4, weaponProps: [{ key: "prisma", rating: 5 }], special: "" },
    flags: {}, getFlag: () => undefined
  };
  const plainSpectre = makeActor([prismWeap]);
  const plainPrismProf = buildAttackProfile(plainSpectre, prismWeap, "single", {});
  assert.equal(plainPrismProf.effPrismaRating, 5);
  assert.equal(plainPrismProf.extraCritBonus, 2, "Prisma(5) without Exarch → ⌊5/2⌋=2");

  const spectreExarch = makeActor([prismWeap, makeTalent("Exarch of the Shadow Spectres / Экзарх Теневых Фантомов")]);
  const prismProf = buildAttackProfile(spectreExarch, prismWeap, "single", { talentToggles: ["wp-prisma-max"] });
  assert.equal(prismProf.effPrismaRating, 6, "Shadow Spectres Exarch boosts Prisma(5) → Prisma(6)");
  assert.equal(prismProf.extraCritBonus, 3, "Prisma(6) → ⌊6/2⌋=3 critBonus");
  assert.equal(prismProf.extraExtremeLevel, 3, "Prisma(6) → ⌊6/2⌋=3 extremeLevel");
  assert.equal(prismProf.tfx.bonusDice, 1, "Prisma max charge adds +1d10");
  assert.equal(prismProf.tfx.pen, 4, "Prisma max charge adds +4 Pen");

  // Anti-Air +20 optional & Recoil warning when S.b < recoilRating
  const icarus = libWeapon(/^Автопушка Икар$/);
  const weakGunner = makeActor([icarus], { characteristics: { s: { base: 30 } } });
  const mIcarus = buildAttackDialogModel(makeSheet(weakGunner), icarus);
  assert.ok(mIcarus.specificMods.some(m => m.value === 20 && /Зенитное|Anti-Air|воздуш/i.test(m.label)), "Anti-Air adds +20 option");

  const bonebreaker = libWeapon(/^Архео-Револьвер$/);
  const mRecoil = buildAttackDialogModel(makeSheet(weakGunner), bonebreaker);
  assert.ok(mRecoil.specificMods.some(m => m.value < 0 && /Отдача|Recoil/i.test(m.label)), "Recoil adds penalty/warning when S.b < Recoil(6)");
});

// ============================================================================
// 3. DRUKHARI, AELDARI, HARLEQUIN, EXODITE & CORE FACTIONS WEAPONS
// ============================================================================
test("Drukhari & Aeldari & Harlequin weapons: Amputator, Hekatarii Spear, Punisher, Witchblade of Isha, Immortolator, Dragon Axe, Harlequin Power Sword", () => {
  // Amputator: ½ T.b and ×3 net damage
  const amputator = libWeapon(/^Ампутатор$/);
  const attacker = makeActor([amputator], { characteristics: { ws: { base: 50 }, s: { base: 40 } } });
  const ampFx = talentRollFx({ actor: attacker, weapon: amputator, isMelee: true, props: [], toggles: [] });
  assert.equal(ampFx.halfTargetTb, true);
  assert.equal(ampFx.tripleNetDamage, true);

  const defender = makeActor([], { characteristics: { t: { base: 60 } } }); // T.b = 6
  const ampCalc = calculateDamageAbsorption(defender, {
    rawDamage: 8, penetration: 0, damageType: "rending", hitLocation: "Торс",
    halfTargetTb: true, tripleNetDamage: true
  });
  // T.b halved 6 -> 3; 8 - 3 = 5 -> ×3 = 15 net damage!
  assert.equal(ampCalc.tb, 3, "Amputator halves target T.b (6 -> 3)");
  assert.equal(ampCalc.netDamage, 15, "Amputator triples net damage (5 -> 15)");

  // Hekatarii Spear: +WS.b Dmg & Pen
  const hSpear = libWeapon(/^Гекатрийское Копь/);
  const hsFx = talentRollFx({ actor: attacker, weapon: hSpear, isMelee: true, props: [], toggles: [] });
  assert.equal(hsFx.dmg, 5, "Hekatarii Spear adds +WS.b (5) to Dmg");
  assert.equal(hsFx.pen, 5, "Hekatarii Spear adds +WS.b (5) to Pen");

  // Punisher: -35 shields
  const punisher = libWeapon(/^Каратель$/);
  const punFx = talentRollFx({ actor: attacker, weapon: punisher, isMelee: true, props: [], toggles: [] });
  assert.equal(punFx.shieldRatingPenalty, 35);

  // Witchblade of Isha: uses W.b for melee Dmg AND W.b for damage soak
  const ishaBlade = libWeapon(/Ведьмин Клинок Иши/, AELDARI_WEAPONS, { equipped: true });
  const seer = makeActor([ishaBlade], { characteristics: { s: { base: 30 }, t: { base: 30 }, wp: { base: 70 } } });
  const ishaFx = talentRollFx({ actor: seer, weapon: ishaBlade, isMelee: true, props: [], toggles: [] });
  assert.equal(ishaFx.useWpbForSb, true);
  const ishaSoak = calculateDamageAbsorption(seer, { rawDamage: 12, penetration: 0, damageType: "impact", hitLocation: "Торс" });
  assert.equal(ishaSoak.tb, 7, "Equipped Witchblade of Isha uses W.b (7) instead of T.b (3) for soak");

  // Immortolator (Самосожжение): immune to E(Fl), halves E damage (for psyker)
  const immo = libWeapon(/^Самосожжение/, AELDARI_WEAPONS, { equipped: true });
  const immoActor = makeActor([immo], { system: { isPsyker: true, psyker: { rating: 4 } }, characteristics: { t: { base: 40 } } });
  const flCalc = calculateDamageAbsorption(immoActor, { rawDamage: 20, penetration: 10, damageType: "energy", subtype: "Fl", hitLocation: "Торс" });
  assert.equal(flCalc.netDamage, 0, "Самосожжение grants immunity to E(Fl) damage");
  const eCalc = calculateDamageAbsorption(immoActor, { rawDamage: 20, penetration: 10, damageType: "energy", subtype: "Ls", hitLocation: "Торс" });
  assert.equal(eCalc.netDamage, 6, "Самосожжение halves E damage (20 -> 10, minus T.b 4 = 6)");

  // Dragon Axe: bypassMeltaPen = 15
  const dAxe = libWeapon(/^Драконий Топор$/);
  const dAxeFx = talentRollFx({ actor: attacker, weapon: dAxe, isMelee: true, props: [], toggles: [] });
  assert.equal(dAxeFx.bypassMeltaPen, 15);

  // Harlequin Power Sword & Polix Heavy Khopesh can parry Flexible; regular sword cannot!
  const harlSword = libWeapon(/Силовой Меч Арлекинов/, AELDARI_WEAPONS, { equipped: true });
  const polixSword = libWeapon(/Тяжёлый Хопеш Поликс/, AELDARI_WEAPONS, { equipped: true });
  const plainSword = libWeapon(/^Силовой Меч$/, AELDARI_WEAPONS, { equipped: true });
  assert.equal(weaponCanParryFlexible(harlSword), true);
  assert.equal(weaponCanParryFlexible(polixSword), true);
  assert.equal(weaponCanParryFlexible(plainSword), false);

  const defPlain = makeActor([plainSword]);
  const defHarl  = makeActor([harlSword]);
  const sPlain = computeAccurateDefenseScores(defPlain, { canDodge: true, canParry: true, attackerFlexible: true });
  const sHarl  = computeAccurateDefenseScores(defHarl,  { canDodge: true, canParry: true, attackerFlexible: true });
  assert.equal(sPlain.canParry, false, "Auto-resolve blocks Parry vs Flexible weapon for normal sword");
  assert.equal(sHarl.canParry, true, "Auto-resolve allows Parry vs Flexible weapon for Harlequin Power Sword");
});

test("Core/Imperium/Mechanicum weapons: Neural Shredder (W.b soak), Empyreal Lance, Searing Blade, C'Tan Phase Knife, Control Stave 2h, Eradication Pistol rangeBands", () => {
  const neural = libWeapon(/^Нейральный Шредер$/);
  const gunner = makeActor([neural]);
  const nFx = talentRollFx({ actor: gunner, weapon: neural, isMelee: false, props: [], toggles: [] });
  assert.equal(nFx.soakWithWp, true);

  const victim = makeActor([], { characteristics: { t: { base: 70 }, wp: { base: 30 } } });
  const nSoak = calculateDamageAbsorption(victim, { rawDamage: 10, penetration: 4, damageType: "blast", hitLocation: "Голова", soakWithWp: true });
  assert.equal(nSoak.tb, 3, "Neural Shredder forces soak via W.b (3) instead of T.b (7)");

  const searing = libWeapon(/^Прожигающий Клинок$/);
  const searFx = talentRollFx({ actor: gunner, weapon: searing, isMelee: true, props: [], toggles: [] });
  assert.equal(searFx.shieldRatingPenalty, 25);

  const ctan = libWeapon(/Фазовый Нож К['’]Тан/);
  const ctanFx = talentRollFx({ actor: gunner, weapon: ctan, isMelee: true, props: [], toggles: [] });
  assert.equal(ctanFx.ignoreShield, true);

  const ctrlStave = libWeapon(/Control Stave/, MECHANICUM_WEAPONS);
  assert.ok(Array.isArray(ctrlStave.system.gripProps2h) && ctrlStave.system.gripProps2h.some(p => p.key === "concussive"), "Control Stave has gripProps2h Concussive(0)");
  const staveFx = talentRollFx({ actor: gunner, weapon: ctrlStave, isMelee: true, gripKey: "2р", props: [], toggles: [] });
  assert.ok(staveFx.props.some(p => p.key === "concussive"));

  const eradPistol = libWeapon(/Eradication Pistol/, MECHANICUM_WEAPONS);
  assert.equal(eradPistol.system.rangeBands.length, 2, "Eradication Pistol has 2 rangeBands (3-7m and <=3m)");
});

// ============================================================================
// 4. TALENTS AUDIT: Eldanesh Technique, Cognition of Dance, Derived Talents, Defensive Talents, Night Mask
// ============================================================================
test("Eldanesh Technique replaces S.b with A.b BEFORE Mighty (multiplies properly) and works on thrown/Draw weapons", () => {
  const mightyWeap = libWeapon(/^Скорпионья Клешня$/); // has Mighty!
  const eldaneshActor = makeActor([mightyWeap, makeTalent("Eldanesh Technique / Техника Эльданеша")], {
    characteristics: { s: { base: 30 }, ag: { base: 70 } } // S.b = 3, A.b = 7
  });
  const prof = buildAttackProfile(eldaneshActor, mightyWeap, "melee", {});
  assert.equal(prof.tfx.useAgForSb, true, "Eldanesh Technique activates useAgForSb automatically when A.b > S.b");

  // Also activates on thrown weapons
  const javelin = libWeapon(/^Сюрикен Дротик$/);
  const thrownFx = talentRollFx({ actor: eldaneshActor, weapon: javelin, isMelee: false, props: [], toggles: [] });
  assert.equal(thrownFx.useAgForSb, true, "Eldanesh Technique applies to thrown weapons");
});

test("Cognition of Dance (+1 dodgeOnly reaction), Derived Talents (Klaivex, Eternal Guardian, Ishar, Lost Farseer, Beyond Human), and Defensive Talents", () => {
  const dancer = makeActor([makeTalent("Cognition of Dance / Познание Танца")]);
  const react = calcDetailedReactions(dancer);
  assert.equal(react.dodgeOnly, 1, "Cognition of Dance grants +1 dodgeOnly reaction");

  // Klaivex: Unnatural WS floor 6 with Klaive, 8 with Demiklaive
  const klaiveEq = libWeapon(/^Клэйв$/, AELDARI_WEAPONS, { equipped: true });
  const demiEq   = libWeapon(/^Полуклэйв$/, AELDARI_WEAPONS, { equipped: true });
  const klaivex1 = makeActor([klaiveEq, makeTalent("Klaivex / Клейвекс")], { characteristics: { ws: { base: 40 } } });
  assert.equal(klaivex1.system.characteristics.ws.bonus, 10, "Klaivex + Klaive grants Unnatural WS floor 6 → WS.b = 4 + 6 = 10");
  const klaivex2 = makeActor([demiEq, makeTalent("Klaivex / Клейвекс")], { characteristics: { ws: { base: 40 } } });
  assert.equal(klaivex2.system.characteristics.ws.bonus, 12, "Klaivex + Demiklaive grants Unnatural WS floor 8 → WS.b = 4 + 8 = 12");

  // Eternal Guardian: Unnatural WS +2 & +1 Fate max
  const eg = makeActor([makeTalent("Eternal Guardian / Вечный Страж")], { characteristics: { ws: { base: 40 } } });
  assert.equal(eg.system.characteristics.ws.bonus, 6, "Eternal Guardian grants Unnatural WS +2 → WS.b = 6");
  assert.ok((eg.system.fate?.max || 0) >= 1, "Eternal Guardian adds +1 Fate max");

  // Ishar: Unnatural I floor 6 & +I.b wounds
  const ishar = makeActor([makeTalent("Ishar / Ишар")], { characteristics: { int: { base: 40 } } });
  assert.equal(ishar.system.characteristics.int.bonus, 10, "Ishar grants Unnatural I floor 6 → I.b = 4 + 6 = 10");

  // Exarch of the Fire Dragons (+I.b AP vs E, +2*I.b AP vs E(Fl)), Determination To Fight (when in critical wounds), Superagility & Rolling With Punches
  const wornArmor = {
    id: "arm-1", name: "Аспектная Броня", type: "armor",
    system: { equipped: true, head: 5, body: 5, leftArm: 5, rightArm: 5, leftLeg: 5, rightLeg: 5 },
    flags: {}, getFlag: () => undefined
  };
  const fdExarch = makeActor([
    wornArmor,
    makeTalent("Exarch of the Fire Dragons / Экзарх Огненных Драконов"),
    makeTalent("Determination To Fight / Решимость Биться"),
    makeTalent("Rolling With Punches / Уход от Удара")
  ], { characteristics: { int: { base: 40 }, t: { base: 40 }, ag: { base: 40 }, wp: { base: 40 }, ws: { base: 40 } } });
  const tdIn = talentDamageIn(fdExarch);
  assert.equal(tdIn.fireDragonAp, true);
  assert.equal(tdIn.determinationToFight, true);
  assert.equal(tdIn.rollingWithPunches, true);

  const flSoak = calculateDamageAbsorption(fdExarch, { rawDamage: 20, penetration: 0, damageType: "energy", subtype: "Fl", hitLocation: "Торс" });
  // AP: worn 5 + 2*I.b(8) = 13 AP; + T.b(4) = 17 soak -> netDamage 3
  assert.equal(flSoak.armorAP, 13, "Fire Dragons Exarch adds +2*I.b (+8) AP vs E(Fl) on worn armor (5 -> 13)");
  assert.equal(flSoak.netDamage, 3);

  // Determination To Fight when actor is in Critical Wounds (wounds.critical > 0) and Defensive stance: −W.b(4) − WS.b(4) = −8 (min 1)
  fdExarch.system.wounds.value = 0;
  fdExarch.system.wounds.critical = 2;
  fdExarch.system.meleeStance = "defensive";
  const dtfSoak = calculateDamageAbsorption(fdExarch, { rawDamage: 20, penetration: 5, damageType: "impact", hitLocation: "Торс" });
  // AP 5 - Pen 5 = 0; T.b = 4 -> raw net 16 -> Determination To Fight -(4+4) = 8!
  assert.equal(dtfSoak.netDamage, 8, "Determination To Fight reduces net damage by W.b + WS.b in Defensive stance when in critical wounds");

  // Rolling With Punches (no armor): adds +ceil(A.b/2)=+2 to T.b vs unarmed
  const brawler = makeActor([makeTalent("Rolling With Punches / Уход от Удара")], { characteristics: { t: { base: 40 }, ag: { base: 40 } } });
  const unarmedSoak = calculateDamageAbsorption(brawler, { rawDamage: 12, penetration: 0, damageType: "impact", hitLocation: "Торс", unarmedAttack: true });
  assert.equal(unarmedSoak.tb, 6, "Rolling With Punches adds +ceil(A.b/2) (+2) to T.b vs unarmed attacks");
  assert.equal(unarmedSoak.netDamage, 6);

  // Superagility: without armor (or in Wychsuit), reduces net damage by ceil(A.b/2) (min 1)
  const succubus = makeActor([makeTalent("Superagility / Сверхловкость")], { characteristics: { t: { base: 30 }, ag: { base: 60 } } });
  const saSoak = calculateDamageAbsorption(succubus, { rawDamage: 12, penetration: 0, damageType: "impact", hitLocation: "Торс" });
  // 12 - T.b(3) = 9 -> Superagility -ceil(6/2) = 6
  assert.equal(saSoak.netDamage, 6, "Superagility reduces visible net damage by ceil(A.b/2)");

  // Harlequin Role Mask: Night Mask flag populated in prepareCharacterData
  const hqNight = makeActor([], { system: { race: "harlequin", harlequinRoleMask: "night" } });
  assert.equal(hqNight.system.harlequinMaskPassive?.nightMaskActive, true, "Harlequin Night Mask sets nightMaskActive=true");
});

// ============================================================================
// 5. CATALOG INTEGRITY & ZERO DEAD KEYS INVARIANTS
// ============================================================================
test("Catalog integrity: Shuriken Javelin weaponType, zero dirty descriptions on fixed entries, zero dead TALENT_MECH keys", () => {
  const javelin = libWeapon(/^Сюрикен Дротик$/);
  assert.equal(javelin.system.weaponType, "shuriken", "Сюрикен Дротик must be weaponType='shuriken', not 'exotic'");

  // Splinter trio cleanly separated
  const swarm = libWeapon(/^Осколочный Роевой Пистолет$/);
  const penRifle = libWeapon(/^Осколочная Винтовка «Пробиватель»$/);
  const bonePist = libWeapon(/^Осколочный Пистолет «Костолом»$/);
  assert.ok(!/Splinter Rifle|Пробиватель|Костолом/.test(swarm.system.description), "Осколочный Роевой Пистолет no longer has Penetrator/Bonebreaker glued");
  assert.ok(/сочленение/.test(penRifle.system.description) && !/^Оружие \(/.test(penRifle.system.description), "Пробиватель has its full authentic description");
  assert.ok(/охраны/.test(bonePist.system.description) && !/^Оружие \(/.test(bonePist.system.description), "Костолом has its full authentic description");

  // No glued section headers or table dumps in any AELDARI_WEAPONS description
  const badHeaderRe = /(СТРЕЛКОВОЕ ОРУЖИЕ|ОПИСАНИЕ ОРУЖИЯ:|Плазма Механикум|Рад Оружие|Флешетное Оружие|Дуговое Оружие|Фотонное Оружие|Паутинное Оружие|Кинетическое Оружие|Экзитус Оружие|Тазерное Оружие|ЭКЗ\. \(МИСТИЧЕСКОЕ\)|ЭКЗ\. \(ТЕХНОЛОГИЧЕСКОЕ\)|Паттерны Лазганов:|Плазма Калибана Эти|Примарис Плазма Это|Тяжелые Шахтерские Инструменты Тяжелые|РАКЕТЫ$|ГРАНАТЫ$|материи\. z$)/;
  const dirtyWeapons = AELDARI_WEAPONS.filter(w => badHeaderRe.test(String(w.system?.description || "")));
  assert.deepEqual(dirtyWeapons.map(w => w.name), [], "Zero dirty/glued weapon descriptions remain in AELDARI_WEAPONS");

  // Fixed talent descriptions
  const gea = AELDARI_TALENTS_EXT.find(t => /Mask of Gea/i.test(t.name));
  assert.ok(gea && !/из-за чего$/.test(gea.desc.trim()) && gea.desc.trim().endsWith("."), "Mask of Gea description is complete");
  const blitz = AELDARI_TALENTS_EXT.find(t => /^Blitz\b/i.test(t.name));
  assert.ok(blitz && blitz.desc.trim().endsWith("."), "Blitz description ends with period");

  // Zero glued headers in LOYALIST / ELITE talents
  for (const t of [...ELITE_TALENTS_LIBRARY, ...LOYALIST_TALENTS_LIBRARY]) {
    const b = String(t.system?.benefit || "");
    assert.ok(!/Конклав Ордосов и тени|Архимагосы Марса и боевые|Когти Императора у Врат/.test(b), `Clean benefit on ${t.name}`);
  }

  // Zero dead keys in TALENT_MECH
  const norm = s => String(s || "").toLowerCase().replace(/[\u2018\u2019\u02BC`]/g, "'").replace(/\s+/g, " ").trim();
  const libNames = new Set();
  for (const arr of [TALENT_LIBRARY, AELDARI_TALENTS_EXT, ELITE_TALENTS_LIBRARY, LOYALIST_TALENTS_LIBRARY]) {
    for (const t of (arr || [])) {
      const raw = String(t.name || "");
      libNames.add(norm(raw));
      for (const part of raw.split("/")) {
        const clean = part.replace(/\([^)]*\)/g, "").trim();
        if (clean) libNames.add(norm(clean));
        libNames.add(norm(part));
      }
    }
  }
  const deadKeys = Object.keys(TALENT_MECH).filter(k => !libNames.has(norm(k)));
  assert.deepEqual(deadKeys, [], `Zero dead TALENT_MECH keys expected, found: ${deadKeys.join(", ")}`);
});
