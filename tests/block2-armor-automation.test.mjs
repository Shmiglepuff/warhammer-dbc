import test from "node:test";
import assert from "node:assert/strict";

import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { collectItemSkillBonuses } from "../module/combat/armor-mods.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { applyDamageToActor } from "../module/combat/damage/apply-character.mjs";
import { builtInArmorShieldFor, equippedArmorShieldEntries, fieldSuitFor } from "../module/constants/drukhari-armor-fields.mjs";
import { matchesAspectPath, missingAspectArmors } from "../module/constants/aspect-path.mjs";
import { AELDARI_ARMOR } from "../module/constants/aeldari-armor.mjs";
import { IMPERIAL_ARMOR } from "../module/constants/imperial-arsenal.mjs";
import { MECHANICUM_ARMOR } from "../module/constants/mechanicum-arsenal.mjs";
import { ARMOR_MODS_LIBRARY } from "../module/constants/armor-mods-library.mjs";

const ALL_ARMORS = [...AELDARI_ARMOR, ...IMPERIAL_ARMOR, ...MECHANICUM_ARMOR];
const cloneArmor = (name, extraSys = {}, id = "a1") => {
  const def = ALL_ARMORS.find(a => a.name === name);
  assert.ok(def, `Armor "${name}" must exist in library`);
  return { id, type: "armor", name: def.name, system: { ...structuredClone(def.system), equipped: true, ...extraSys } };
};

function makeActor(items = [], extraSys = {}) {
  const actor = {
    id: "act1",
    type: "character",
    name: "Test Warrior",
    items,
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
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
      aeldariPaths: [],
      characteristics: {
        ws:  { base: 40, advances: 0, mod: 0 },
        bs:  { base: 40, advances: 0, mod: 0 },
        s:   { base: 40, advances: 0, mod: 0 },
        t:   { base: 40, advances: 0, mod: 0 },
        ag:  { base: 60, advances: 0, mod: 0 },
        int: { base: 40, advances: 0, mod: 0 },
        per: { base: 40, advances: 0, mod: 0 },
        wp:  { base: 40, advances: 0, mod: 0 },
        fel: { base: 40, advances: 0, mod: 0 },
        inf: { base: 30, advances: 0, mod: 0 }
      },
      psyker: { rating: 6, currentRating: 6 },
      corruption: { value: 5 },
      wounds: { value: 20, max: 20, critical: 0 },
      encumbrance: { current: 0, max: 0 },
      movement: { halfMove: 0, move: 0, charge: 0, run: 0 },
      conditions: {},
      size: 0,
      ...extraSys
    }
  };
  actor.items.get = id => actor.items.find(i => i.id === id);
  return actor;
}

test("Block 2: built-in armor shields for Terminators, Starmist, Fortune, Dreadknight, and Armour of Faith", () => {
  const actor = makeActor([], { psyker: { rating: 6, currentRating: 6 }, corruption: { value: 10 } });

  const cata = builtInArmorShieldFor(cloneArmor("Мк II Катафракт"), actor);
  assert.equal(cata?.ratingMax, 50);
  assert.equal(cata?.shieldType, "dome");

  const indo = builtInArmorShieldFor(cloneArmor("Мк III Индомитус"), actor);
  assert.equal(indo?.ratingMax, 35);
  assert.equal(indo?.shieldType, "deflector");

  const tart = builtInArmorShieldFor(cloneArmor("Мк IV Тартарос"), actor);
  assert.equal(tart?.ratingMax, 35);

  const aegisTerm = builtInArmorShieldFor(cloneArmor("Терминатор Эгида"), actor);
  assert.equal(aegisTerm?.ratingMax, 35);

  const star50 = builtInArmorShieldFor(cloneArmor("Звёздное Одеяние"), actor);
  assert.equal(star50?.ratingMax, 50);
  const star90 = builtInArmorShieldFor(cloneArmor("Звёздное Одеяние", { fieldMode: "starmist90" }), actor);
  assert.equal(star90?.ratingMax, 90);

  const fortSelf = builtInArmorShieldFor(cloneArmor("Броня Фортуны"), actor);
  assert.equal(fortSelf?.ratingMax, 40); // 10 + 6*5 = 40
  assert.equal(fortSelf?.shieldNature, "warp");
  const fortShared = builtInArmorShieldFor(cloneArmor("Броня Фортуны", { fieldMode: "fortuneShared" }), actor);
  assert.equal(fortShared?.ratingMax, 25);

  const dk = builtInArmorShieldFor(cloneArmor("Nemesis Dreadknight / Немезис Дреднайт"), actor);
  assert.equal(dk?.ratingMax, 75);
  assert.equal(dk?.zones, "head");

  const faithOk = builtInArmorShieldFor(cloneArmor("Armour of Faith / Доспех Веры (Астартес)"), actor);
  assert.equal(faithOk?.ratingMax, 35);
  assert.equal(faithOk?.overloadThreshold, 5);
  const corruptActor = makeActor([], { corruption: { value: 25 } });
  assert.equal(builtInArmorShieldFor(cloneArmor("Armour of Faith / Доспех Веры (Астартес)"), corruptActor), null);

  const entries = equippedArmorShieldEntries([cloneArmor("Мк II Катафракт")], actor);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].innateKind, "cataphractiiDome");
});

test("Block 2: stealthed (+10), heavy (-10), Mk II/III (-20), Mk VI (no penalty), Synskin, and Ghost Mesh no double-stack", () => {
  // Stealthed (+10 Stealth)
  const aStealth = makeActor([cloneArmor("Броня Стража")]);
  assert.equal(collectItemSkillBonuses(aStealth, { skill: "stealth" }).flatBonus, 10);

  // Heavy (-10 Stealth)
  const aHeavy = makeActor([cloneArmor("Панцирь Силовиков")]);
  assert.equal(collectItemSkillBonuses(aHeavy, { skill: "stealth" }).flatBonus, -10);

  // Mk II (-20 Stealth, overrides heavy without doubling)
  const aMk2 = makeActor([cloneArmor("Мк II Крестовый Поход", { properties: ["heavy"] })]);
  assert.equal(collectItemSkillBonuses(aMk2, { skill: "stealth" }).flatBonus, -20);

  // Mk VI ignores heavy stealth penalty
  const aMk6 = makeActor([cloneArmor("Мк VI Корвус", { properties: ["heavy"] })]);
  assert.equal(collectItemSkillBonuses(aMk6, { skill: "stealth" }).flatBonus, 0);

  // Synskin (+10 Stealth, +10 Acrobatics)
  const aSyn = makeActor([cloneArmor("Синскин")]);
  assert.equal(collectItemSkillBonuses(aSyn, { skill: "stealth" }).flatBonus, 10);
  assert.equal(collectItemSkillBonuses(aSyn, { skill: "acrobatics" }).flatBonus, 10);

  // Призрачная Сеть gives +10 flat Stealth (via stealthed) + +10 conditional (walking), NOT +20 flat!
  const gmDef = ARMOR_MODS_LIBRARY.find(m => m.name === "Призрачная Сеть");
  const plainArmor = cloneArmor("Флак Жилет", {}, "flak1");
  const gmMod = { id: "m1", type: "armorMod", name: gmDef.name, system: { ...structuredClone(gmDef.system), installedOn: "flak1" } };
  const aGm = makeActor([plainArmor, gmMod]);
  const gmRes = collectItemSkillBonuses(aGm, { skill: "stealth" });
  assert.equal(gmRes.flatBonus, 10, "Ghost Mesh must give +10 flat Stealth via stealthed, not double +20");
  assert.ok(gmRes.condMods.some(c => c.value === 10));
});

test("Block 2: Aspect armor enforces -20 penalty without matching Path and clears with matching Path", () => {
  const bansheeArmor = cloneArmor("Броня Воющей Баньши");
  const unaligned = makeActor([bansheeArmor], { archetype: "Гвардеец" });
  assert.equal(missingAspectArmors(unaligned).length, 1);
  assert.equal(collectItemSkillBonuses(unaligned, { skill: "awareness" }).flatBonus, -20);

  const aligned = makeActor([bansheeArmor], { aeldariPaths: [{ key: "banshee", label: "Воющие Баньши" }] });
  assert.equal(matchesAspectPath(aligned, "Воющие Баньши"), true);
  assert.equal(missingAspectArmors(aligned).length, 0);
  assert.equal(collectItemSkillBonuses(aligned, { skill: "awareness" }).flatBonus, 0);
});

test("Block 2: Laughing God Mantle dynamic AP (A.b - 4), Rune/Aegis apVsWarpWeapon, Dathedi holo-field + Sealed/Void combo", () => {
  // Mantle of the Laughing God: Ag 80 (A.b = 8) => AP = 8 - 4 = 4, Protective = A.b = 8
  const mantle = cloneArmor("Мантия Смеющегося Бога");
  const aMantle = makeActor([mantle], { characteristics: { ...makeActor().system.characteristics, ag: { base: 80, advances: 0, mod: 0 } } });
  prepareCharacterData(aMantle);
  assert.equal(aMantle.system.absorption.armorOnly.body, 4);
  assert.equal(aMantle.system.absorption.armorOnly.head, 4);
  assert.equal(aMantle.system.absorption.envProtective, 8);

  // Aegis & Rune Armour grant apVsWarpWeapon automatically
  const aAegis = makeActor([cloneArmor("Броня Эгида")]);
  prepareCharacterData(aAegis);
  assert.equal(aAegis.system.absorption.apVsWarpWeapon, true);
  const warpCalc = calculateDamageAbsorption(aAegis, { rawDamage: 20, penetration: 2, warpSoak: true, hitLocation: "Торс" });
  // W.b 4 + (AP 11 - Pen 2 = 9) = 13 soak => net 7
  assert.equal(warpCalc.effArmorAP, 9);
  assert.equal(warpCalc.netDamage, 7);

  // Dathedi + Agaith -> holoField active + Sealed & Void added
  const aHarl = makeActor([cloneArmor("Голокостюм (Dathedi)", {}, "h1"), cloneArmor("Ложное Лицо (Agaith)", {}, "h2")]);
  prepareCharacterData(aHarl);
  assert.ok(aHarl.system.holoField && aHarl.system.holoField.dodgeBonus === 20);
  assert.ok(aHarl.system.absorption.armorProps.includes("sealed"));
  assert.ok(aHarl.system.absorption.armorProps.includes("void"));
});

test("Block 2: Mk X Primaris modes (Tacticus/Gravis/Phobos), Paragon +4 SPD & displacement, Centurion noRun/noDodge, Dragon Scale Nimble", () => {
  assert.ok(fieldSuitFor(cloneArmor("Мк X Примарис")));

  // Tacticus: +1 AP all zones + Gorget (6)
  const aTac = makeActor([cloneArmor("Мк X Примарис", { fieldMode: "tacticus" })]);
  prepareCharacterData(aTac);
  assert.equal(aTac.system.absorption.armorOnly.body, 11);
  assert.equal(aTac.system.absorption.gorgetRating, 6);

  // Gravis: +3 AP all zones, Gorget (5), -15 Ag, suppresses Nimble even with Carapace
  const aGrav = makeActor([cloneArmor("Мк X Примарис", { fieldMode: "gravis" })]);
  prepareCharacterData(aGrav);
  assert.equal(aGrav.system.absorption.armorOnly.body, 13);
  assert.equal(aGrav.system.absorption.gorgetRating, 5);
  assert.equal(aGrav.system.armorCharBonus.ag, -15);

  // Phobos: stealthed (+10 Stealth)
  const aPho = makeActor([cloneArmor("Мк X Примарис", { fieldMode: "phobos" })]);
  prepareCharacterData(aPho);
  assert.ok(aPho.system.absorption.armorProps.includes("stealthed"));
  assert.equal(collectItemSkillBonuses(aPho, { skill: "stealth" }).flatBonus, 10);

  // Paragon: +4 SPD & headRedirectToBody
  const aPar = makeActor([cloneArmor("Боевой Доспех Парагон")]);
  prepareCharacterData(aPar);
  assert.equal(aPar.system.absorption.headRedirectToBody, true);
  // Size 1 + Ag.b 5 (maxAg 50) = base SPD 6 + Paragon 4 = 10
  assert.equal(aPar.system.movement.halfMove, 10);

  // Centurion: noRun + noDodge
  const aCent = makeActor([cloneArmor("Боевой Доспех Центурион")]);
  prepareCharacterData(aCent);
  assert.equal(aCent.system.armorNoRun, true);
  assert.equal(aCent.system.absorption.noDodge, true);

  // Dragon Scale grants Nimble (10)
  const aDrag = makeActor([cloneArmor("Драконья Чешуя")]);
  prepareCharacterData(aDrag);
  assert.equal(aDrag.system.nimble.value, 10);
});

test("Block 2: Open helmet, Rods, Protective vs environment, Fire Dragon x2 vs E(Fl), Kataphron Overheat, and Gorget head redirect", async () => {
  // Open helmet ignored on faceShot
  const aOpen = makeActor([cloneArmor("Флак Шлем")]);
  prepareCharacterData(aOpen);
  assert.equal(aOpen.system.absorption.openHelmet, true);
  const faceCalc = calculateDamageAbsorption(aOpen, { rawDamage: 10, hitLocation: "Голова", faceShot: true });
  assert.equal(faceCalc.armorAP, 0);

  // Rods gives 0 AP against ranged attacks and joint hits, keeps AP against melee
  const aRods = makeActor([cloneArmor("Стальные Колодки")]);
  prepareCharacterData(aRods);
  const meleeHit = calculateDamageAbsorption(aRods, { rawDamage: 10, hitLocation: "П. Рука", isMelee: true });
  const rangedHit = calculateDamageAbsorption(aRods, { rawDamage: 10, hitLocation: "П. Рука", isMelee: false });
  assert.ok(meleeHit.armorAP > 0);
  assert.equal(rangedHit.armorAP, 0);

  // Protective (4) applies to environmental damage even when ignoreArmor is true
  const aGuard = makeActor([cloneArmor("Броня Стража")]);
  prepareCharacterData(aGuard);
  assert.equal(aGuard.system.absorption.envProtective, 4);
  const envCalc = calculateDamageAbsorption(aGuard, { rawDamage: 12, ignoreArmor: true, environmental: true, hitLocation: "Торс" });
  // T.b 4 + Protective 4 = 8 => net 4
  assert.equal(envCalc.totalAbsorption, 8);
  assert.equal(envCalc.netDamage, 4);

  // Fire Dragon Armour x2 AP against E(Fl)
  const aFd = makeActor([cloneArmor("Броня Огненного Дракона")]);
  prepareCharacterData(aFd);
  const flCalc = calculateDamageAbsorption(aFd, { rawDamage: 25, damageType: "energy", subtype: "Fl", hitLocation: "Торс" });
  // Body AP 8 * 2 = 16
  assert.equal(flCalc.armorAP, 16);

  // Kataphron Demiplate reduces first Overheat to 1 unsoakable E in Torso
  const aKat = makeActor([cloneArmor("Kataphron Demiplate / Полулаты Катафрон")]);
  prepareCharacterData(aKat);
  const ovCalc = calculateDamageAbsorption(aKat, { rawDamage: 18, damageType: "energy", subtype: "Fl", overheat: true, hitLocation: "П. Рука" });
  assert.equal(ovCalc.netDamage, 1);
  assert.equal(ovCalc.armorKey, "body");

  // Gorget (6) redirects random head hit to Torso when 1d10 >= 6
  const origChat = globalThis.ChatMessage;
  const origGame = globalThis.game;
  const posted = [];
  globalThis.game = { settings: { get: () => "publicroll" }, user: { id: "u1" }, users: [] };
  globalThis.ChatMessage = { applyRollMode: d => d, create: async p => { posted.push(p); } };
  try {
    const aGorg = makeActor([cloneArmor("Мк VIII Странник")]); // Head 8, Body 11, Gorget (6)
    prepareCharacterData(aGorg);
    assert.equal(aGorg.system.absorption.gorgetRating, 6);
    // Raw 16, T.b 4: Head AP 8 -> 12 soak (4 dmg), Body AP 11 -> 15 soak (1 dmg). With gorgetRoll=8 >= 6, redirected to Torso -> 1 dmg!
    const res = await applyDamageToActor(aGorg, { rawDamage: 16, hitLocation: "Голова", gorgetRoll: 8 });
    assert.equal(res.netDamage, 1);
    assert.match(posted[0].content, /Горжет \(6\)/);
    assert.match(posted[0].content, /Торс/);
  } finally {
    globalThis.ChatMessage = origChat;
    globalThis.game = origGame;
  }
});

test("Kataphron heat sink is spent once, together with actual wounds, even on concurrent hits", async t => {
  const { game, ChatMessage } = globalThis;
  const posted = [];
  globalThis.game = { settings: { get: () => "publicroll" }, user: { id: "u1" }, users: [], combat: { id: "c1" } };
  globalThis.ChatMessage = { applyRollMode: d => d, create: async p => { posted.push(p); } };
  t.after(() => { globalThis.game = game; globalThis.ChatMessage = ChatMessage; });
  const a = makeActor([cloneArmor("Kataphron Demiplate / Полулаты Катафрон")]);
  prepareCharacterData(a);
  const input = { rawDamage: 10, damageType: "energy", overheat: true, hitLocation: "П. Рука", ignoreShield: true };
  const full = calculateDamageAbsorption(a, { ...input, overheat: false }).netDamage;
  assert.ok(full > 1);
  const preview = () => calculateDamageAbsorption(a, input).netDamage;
  const apply = () => applyDamageToActor(a, input);
  const start = a.system.wounds.value;
  assert.equal(preview(), 1);
  t.mock.method(a, "update", async () => null, { times: 1 });
  assert.equal((await apply()).cancelled, true);
  assert.equal(posted.length, 0);
  assert.equal(preview(), 1);
  const hits = await Promise.all([apply(), apply()]);
  assert.deepEqual(hits.map(r => r.netDamage), [1, full]);
  assert.equal(a.system.wounds.value, start - 1 - full);
  assert.match(posted[0].content, /Торс/);
  assert.equal(preview(), full);
  globalThis.game.combat.id = "c2";
  assert.equal(preview(), 1);
  assert.equal(calculateDamageAbsorption(a, { ...input, kataphronOverheatUsed: true }).netDamage, full);
});
