// tests/mega-pillar2b-psy-chaos-elem.test.mjs
// Комплексные юнит-тесты Pillar 2B (Wave 9 — Chaos, Elemental, Inquisition & Xenos):
//  1. Строгий L1 и гигиена: ноль внешних импортов, ноль \b и \w в файле переопределений.
//  2. >= 130 кураторских переопределений (цель >= 135; факт 203/203), покрытие ВСЕХ 14 дисциплин.
//  3. Ноль коллизий с PSY_CURATED_OVERRIDES, 100% точное совпадение ключей с PSYCHIC_POWERS_LIBRARY.
//  4. Строгая проверка схемы (допустимые поля, PSY_CONDITIONS_MAP, SPECIAL_TAG_KEYS, WEAPON_PROPERTIES).
//  5. Оценка каждой силы через evaluatePsyEffects и buildPsyActiveEffectData при PR = 1, 4, 6
//     без исключений, без NaN/undefined, с непустыми оценёнными эффектами или профилями атак.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PSY_CURATED_WAVE9_CHAOS_ELEM } from "../module/constants/psy-curated-wave9-chaos-elem.mjs";
import { PSY_CURATED_OVERRIDES } from "../module/constants/psy-curated-overrides.mjs";
import { PSYCHIC_POWERS_LIBRARY } from "../module/constants/psychic-powers-library.mjs";
import { parsePsyProps, psyExpr, resolvePsyProps } from "../module/constants/psy-formula.mjs";
import {
  SPECIAL_TAG_KEYS,
  PSY_CONDITIONS_MAP,
  PSY_DAMAGE_TYPE_OPTIONS,
  PSY_DAMAGE_SUBTYPES,
  PSY_TARGET_MODES,
  PSY_TARGET_SCOPES,
  PSY_REROLL_RULES,
  PSY_WEAPON_BUFF_SCOPES
} from "../module/constants/psy-constructor.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import {
  evaluatePsyEffects,
  hasPsyBuffEffect,
  buildPsyActiveEffectData,
  buildPsySummaryChips
} from "../module/combat/psy-effects.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const TARGET_DISCIPLINES = Object.freeze({
  toadTzeentch: 20,
  toadSorcery: 18,
  toadNurgle: 11,
  nurgle: 10,
  toadSlaanesh: 8,
  highSorcery: 7,
  toadInquisition: 10,
  cryomancy: 8,
  technomancy: 8,
  geomancy: 8,
  void: 5,
  toadBeastmen: 10,
  toadBroodMind: 6,
  toadBeasthead: 6
});

/** Применяет кураторское переопределение по точному контракту compilePsychicPowerMechanics (шаги 12–13). */
function applyWave9Override(libPower, ov) {
  const sys = structuredClone(libPower.system);
  const ef = sys.effects || {};

  for (const k of ["duration", "targetMode", "maxTargets", "charDamageStat", "charDamageFormula"]) {
    if (ov[k] !== undefined) sys[k] = ov[k];
  }
  if (Array.isArray(ov.profiles)) sys.profiles = ov.profiles.map(p => ({ ...p }));
  if (Array.isArray(ov.variants)) sys.variants = ov.variants.map(v => ({ ...v }));
  if (ov.effects) {
    for (const [k, v] of Object.entries(ov.effects)) {
      if (k === "weaponBuff" && v && typeof v === "object") {
        ef.weaponBuff = {
          ...ef.weaponBuff,
          ...v,
          addProps: Array.isArray(v.addProps) ? v.addProps.map(x => ({ ...x })) : ef.weaponBuff.addProps
        };
      } else if (k === "specialTags" && Array.isArray(v)) {
        const cur = Array.isArray(ef.specialTags) ? [...ef.specialTags] : [];
        for (const t of v) {
          if (t && !cur.includes(t)) cur.push(t);
        }
        ef.specialTags = cur;
      } else if (Array.isArray(v)) {
        ef[k] = v.map(x => (x && typeof x === "object" ? { ...x } : x));
      } else {
        ef[k] = v;
      }
    }
  }
  if (Array.isArray(sys.profiles)) {
    sys.profiles = sys.profiles.map(pr => ({
      ...pr,
      weaponProps: Array.isArray(pr.weaponProps) && pr.weaponProps.length
        ? pr.weaponProps.map(p => ({ ...p }))
        : (pr.propsText ? parsePsyProps(pr.propsText) : [])
    }));
  }
  sys.effects = ef;
  return { name: libPower.name, type: "psychicPower", system: sys };
}

function assertNoNaNDeep(obj, label) {
  if (typeof obj === "number") {
    assert.ok(Number.isFinite(obj), `${label}: non-finite number ${obj}`);
    return;
  }
  if (typeof obj === "string") {
    assert.equal(/NaN|undefined/.test(obj), false, `${label}: bad string "${obj}"`);
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => assertNoNaNDeep(v, `${label}[${i}]`));
    return;
  }
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      if (v !== null && v !== undefined) assertNoNaNDeep(v, `${label}.${k}`);
    }
  }
}

function makeEvalCtx(pr) {
  return {
    pr,
    basePR: pr,
    currentPR: pr,
    deg: 3,
    dof: 2,
    size: 1,
    x: 2,
    bonuses: { ws: 4, bs: 4, s: 4, t: 4, ag: 5, int: 4, per: 4, wp: 5, fel: 4, inf: 4, cor: 3, ins: 1 }
  };
}

function hasMeaningfulEvaluatedOutput(merged, ev) {
  const hasAttackProfile = Array.isArray(merged.system.profiles) && merged.system.profiles.length > 0;
  const hasBaseDamage = Boolean(String(merged.system.damage || "").trim());
  const hasCharDamage = Boolean(ev.charDamageStat && ev.charDamageFormula);
  const hasBuff = hasPsyBuffEffect(ev);
  const hasActionEffect = Boolean(
    ev.ablativeWounds ||
    ev.healFormula ||
    ev.clearFatigue ||
    ev.clearConditions?.length ||
    ev.inflictConditions?.length ||
    ev.fearRating > 0 ||
    ev.fearAura ||
    ev.veilDelta ||
    ev.phenomenaMod ||
    ev.corGain ||
    ev.corTarget ||
    ev.insanityTarget ||
    ev.fatigueSelf ||
    ev.fatigueTarget ||
    ev.rerollRule
  );
  const hasTags = Array.isArray(ev.specialTags) && ev.specialTags.length > 0;
  return hasAttackProfile || hasBaseDamage || hasCharDamage || hasBuff || hasActionEffect || hasTags;
}

test("1. Strict L1 boundaries & zero forbidden regexes in psy-curated-wave9-chaos-elem.mjs", () => {
  const rel = "module/constants/psy-curated-wave9-chaos-elem.mjs";
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  const imports = [...src.matchAll(/(?:import|export)\s+[\s\S]*?\s+from\s+["']([^"']+)["']/g)].map(m => m[1]);
  assert.deepEqual(imports, [], `Expected pure leaf L1 module with zero imports, found: ${imports.join(", ")}`);
  assert.equal(src.includes("\\b"), false, `Forbidden \\b escape found in ${rel}`);
  assert.equal(src.includes("\\w"), false, `Forbidden \\w escape found in ${rel}`);
  assert.ok(Object.isFrozen(PSY_CURATED_WAVE9_CHAOS_ELEM), "PSY_CURATED_WAVE9_CHAOS_ELEM must be frozen");
});

test("2. Coverage >= 130 (all 14 zero-curated disciplines >= 5 and meeting quotas), zero collisions, 100% verbatim keys", () => {
  const keys = Object.keys(PSY_CURATED_WAVE9_CHAOS_ELEM);
  assert.ok(keys.length >= 130, `Expected >= 130 curated overrides, got ${keys.length}`);
  assert.ok(keys.length >= 135, `Expected >= 135 target curated overrides, got ${keys.length}`);

  const byName = new Map(PSYCHIC_POWERS_LIBRARY.map(p => [p.name, p]));
  const allMerged = PSY_CURATED_OVERRIDES;
  const countsByDisc = Object.fromEntries(Object.keys(TARGET_DISCIPLINES).map(d => [d, 0]));

  for (const name of keys) {
    assert.ok(allMerged[name] === PSY_CURATED_WAVE9_CHAOS_ELEM[name] || !(name in allMerged), `Key collision with another override in PSY_CURATED_OVERRIDES: ${name}`);
    const libPower = byName.get(name);
    assert.ok(libPower, `Missing canonical power in PSYCHIC_POWERS_LIBRARY: ${name}`);
    const disc = libPower.system.discipline;
    assert.ok(
      Object.prototype.hasOwnProperty.call(TARGET_DISCIPLINES, disc),
      `Unexpected discipline "${disc}" for key "${name}"`
    );
    countsByDisc[disc] += 1;
  }

  for (const [disc, minQuota] of Object.entries(TARGET_DISCIPLINES)) {
    assert.ok(countsByDisc[disc] >= 5, `Discipline ${disc} must have >= 5 entries, got ${countsByDisc[disc]}`);
    assert.ok(
      countsByDisc[disc] >= minQuota,
      `Discipline ${disc} below quota: expected >= ${minQuota}, got ${countsByDisc[disc]}`
    );
  }
});

test("3. Strict schema compliance across all overrides (allowed fields, tags, conditions, weapon props)", () => {
  const allowedTopKeys = new Set([
    "duration", "targetMode", "maxTargets", "charDamageStat", "charDamageFormula",
    "profiles", "variants", "effects"
  ]);
  const allowedEffectKeys = new Set(Object.keys(SYSTEM_DEFAULTS.Item.psychicPower.effects));
  const allowedTargetModes = new Set(PSY_TARGET_MODES.map(m => m.key));
  const allowedTargetScopes = new Set(PSY_TARGET_SCOPES.map(s => s.key));
  const allowedDamageTypes = new Set(Object.keys(PSY_DAMAGE_TYPE_OPTIONS));
  const allowedDamageSubtypes = new Set(PSY_DAMAGE_SUBTYPES.map(s => s.key));
  const allowedRerollRules = new Set(Object.keys(PSY_REROLL_RULES));
  const allowedWeaponBuffScopes = new Set(PSY_WEAPON_BUFF_SCOPES.map(s => s.key));
  const allowedTags = new Set(SPECIAL_TAG_KEYS);
  const allowedConds = new Set(Object.keys(PSY_CONDITIONS_MAP));
  const allowedShieldTypes = new Set(["dome", "deflector", "penetrating"]);
  const allowedShieldNatures = new Set(["warp", "technological"]);
  const allowedStats = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]);

  for (const [name, ov] of Object.entries(PSY_CURATED_WAVE9_CHAOS_ELEM)) {
    for (const k of Object.keys(ov)) {
      assert.ok(allowedTopKeys.has(k), `${name}: unknown top-level override key "${k}"`);
    }
    if (ov.targetMode !== undefined) {
      assert.ok(allowedTargetModes.has(ov.targetMode), `${name}: invalid targetMode "${ov.targetMode}"`);
    }
    if (ov.charDamageStat !== undefined) {
      assert.ok(allowedStats.has(ov.charDamageStat), `${name}: invalid charDamageStat "${ov.charDamageStat}"`);
    }
    if (Array.isArray(ov.profiles)) {
      for (const pr of ov.profiles) {
        assert.ok(pr.label && typeof pr.label === "string", `${name}: profile missing label`);
        assert.ok(allowedDamageTypes.has(pr.damageType), `${name}: invalid profile.damageType "${pr.damageType}"`);
        assert.ok(allowedDamageSubtypes.has(pr.damageSubtype || ""), `${name}: invalid profile.damageSubtype "${pr.damageSubtype}"`);
        if (pr.propsText) {
          const parsed = parsePsyProps(pr.propsText);
          let depth = 0, topTokens = 1;
          for (const ch of pr.propsText) {
            if (ch === "(") depth++;
            else if (ch === ")") depth = Math.max(0, depth - 1);
            else if (ch === "," && depth === 0) topTokens++;
          }
          assert.equal(parsed.length, topTokens, `${name}: propsText "${pr.propsText}" dropped unknown property token`);
          for (const wp of parsed) {
            assert.ok(WEAPON_PROPERTIES[wp.key], `${name}: invalid parsed weaponProp "${wp.key}" from "${pr.propsText}"`);
          }
        }
      }
    }
    if (ov.effects) {
      const ef = ov.effects;
      for (const k of Object.keys(ef)) {
        assert.ok(allowedEffectKeys.has(k), `${name}: unknown effects.${k}`);
      }
      if (ef.targetScope !== undefined) {
        assert.ok(allowedTargetScopes.has(ef.targetScope), `${name}: invalid targetScope "${ef.targetScope}"`);
      }
      if (ef.shieldType !== undefined) {
        assert.ok(allowedShieldTypes.has(ef.shieldType), `${name}: invalid shieldType "${ef.shieldType}"`);
      }
      if (ef.shieldNature !== undefined) {
        assert.ok(allowedShieldNatures.has(ef.shieldNature), `${name}: invalid shieldNature "${ef.shieldNature}"`);
      }
      if (ef.rerollRule !== undefined) {
        assert.ok(allowedRerollRules.has(ef.rerollRule), `${name}: invalid rerollRule "${ef.rerollRule}"`);
      }
      for (const t of (ef.specialTags || [])) {
        assert.ok(allowedTags.has(t), `${name}: invalid specialTag "${t}"`);
      }
      for (const c of (ef.clearConditions || [])) {
        assert.ok(allowedConds.has(c), `${name}: invalid clearCondition "${c}"`);
      }
      for (const c of (ef.inflictConditions || [])) {
        assert.ok(allowedConds.has(c.key), `${name}: invalid inflictCondition "${c.key}"`);
        if (c.resistChar) {
          assert.ok(allowedStats.has(c.resistChar), `${name}: invalid resistChar "${c.resistChar}"`);
        }
      }
      for (const cb of (ef.charBonuses || [])) {
        assert.ok(allowedStats.has(cb.stat), `${name}: invalid charBonuses stat "${cb.stat}"`);
      }
      for (const cb of (ef.charValueBonuses || [])) {
        assert.ok(allowedStats.has(cb.stat), `${name}: invalid charValueBonuses stat "${cb.stat}"`);
      }
      if (ef.weaponBuff) {
        assert.ok(allowedWeaponBuffScopes.has(ef.weaponBuff.scope), `${name}: invalid weaponBuff.scope "${ef.weaponBuff.scope}"`);
        if (ef.weaponBuff.damageType) {
          assert.ok(allowedDamageTypes.has(ef.weaponBuff.damageType), `${name}: invalid weaponBuff.damageType`);
        }
        if (ef.weaponBuff.damageSubtype) {
          assert.ok(allowedDamageSubtypes.has(ef.weaponBuff.damageSubtype), `${name}: invalid weaponBuff.damageSubtype`);
        }
        for (const wp of (ef.weaponBuff.addProps || [])) {
          assert.ok(WEAPON_PROPERTIES[wp.key], `${name}: invalid weaponBuff prop "${wp.key}"`);
        }
      }
    }
  }
});

test("4. Every override evaluates cleanly via evaluatePsyEffects at PR = 1, 4, 6 with ZERO throws, ZERO NaN, and non-empty effects/profiles", () => {
  const byName = new Map(PSYCHIC_POWERS_LIBRARY.map(p => [p.name, p]));

  for (const [name, ov] of Object.entries(PSY_CURATED_WAVE9_CHAOS_ELEM)) {
    const libPower = byName.get(name);
    const merged = applyWave9Override(libPower, ov);

    for (const pr of [1, 4, 6]) {
      const ctx = makeEvalCtx(pr);
      const ev = evaluatePsyEffects(merged, ctx);
      assertNoNaNDeep(ev, `${name}@PR${pr}`);
      assert.ok(
        hasMeaningfulEvaluatedOutput(merged, ev),
        `${name}@PR${pr}: evaluated effects and attack profiles are completely empty`
      );

      // Verify all attack profiles resolve cleanly at PR = 1, 4, 6
      for (const prof of (merged.system.profiles || [])) {
        if (prof.damage) {
          const dmgRes = psyExpr(prof.damage, ctx);
          assert.ok(dmgRes && !/NaN|undefined/.test(dmgRes), `${name}@PR${pr}: bad profile damage "${prof.damage}" -> ${dmgRes}`);
        }
        if (prof.penFormula) {
          const penRes = psyExpr(prof.penFormula, ctx);
          assert.ok(penRes && !/NaN|undefined/.test(penRes), `${name}@PR${pr}: bad profile penFormula "${prof.penFormula}" -> ${penRes}`);
        }
        const resolvedProps = resolvePsyProps(prof.weaponProps || [], ctx);
        assertNoNaNDeep(resolvedProps, `${name}@PR${pr}.profileProps`);
      }

      // Verify ActiveEffect payload & summary chips build cleanly without NaN
      const ae = buildPsyActiveEffectData(merged, ev, { durationRounds: 3 });
      for (const ch of ae.changes) {
        assert.ok(Number.isFinite(Number(ch.value)), `${name}@PR${pr}: non-finite AE change ${ch.key}=${ch.value}`);
      }
      const chips = buildPsySummaryChips(ev, merged.system);
      assertNoNaNDeep(chips, `${name}@PR${pr}.chips`);
    }
  }
});

test("5. Canonical spot-checks across Chaos, Elemental, Inquisition & Xenos disciplines", () => {
  const byName = new Map(PSYCHIC_POWERS_LIBRARY.map(p => [p.name, p]));
  const evalAt = (name, pr) => {
    const merged = applyWave9Override(byName.get(name), PSY_CURATED_WAVE9_CHAOS_ELEM[name]);
    return { merged, ev: evaluatePsyEffects(merged, makeEvalCtx(pr)) };
  };

  // Void: The Void’s Touch gains proper shooting profile & fatigue
  const voidTouch = evalAt("The Void’s Touch / Прикосновение пустоты", 4);
  assert.equal(voidTouch.merged.system.targetMode, "enemy");
  assert.equal(voidTouch.merged.system.profiles.length, 1);
  assert.equal(psyExpr(voidTouch.merged.system.profiles[0].penFormula, makeEvalCtx(4)), "10");
  assert.equal(voidTouch.ev.fatigueTarget, "1");

  // High Sorcery: Shattertime Unnatural WS/BS/Ag +PR and reroll pass
  const shatter = evalAt("Shattertime / Разбитое Время", 4);
  assert.deepEqual(
    shatter.ev.charBonuses.map(b => `${b.stat}:${b.value}`).sort(),
    ["ag:4", "bs:4", "ws:4"]
  );
  assert.equal(shatter.ev.rerollRule, "pass");

  // Nurgle (core): Inviolable Flesh Unnatural T +PR & Ag -10
  const invFlesh = evalAt("Inviolable Flesh / Нерушимая Плоть", 6);
  assert.equal(invFlesh.ev.charBonuses.find(b => b.stat === "t")?.value, 6);
  assert.equal(invFlesh.ev.charValueBonuses.find(b => b.stat === "ag")?.value, -10);

  // Toad Nurgle: Fleshly Abundance ablative 3*PR & Ag -3*PR; Nurgle's Dance -3*(PR+T.b)
  const fleshAb = evalAt("Fleshly Abundance / Мясистое Изобилие", 4);
  assert.equal(fleshAb.ev.ablativeWounds, 12);
  assert.equal(fleshAb.ev.charValueBonuses.find(b => b.stat === "ag")?.value, -12);
  const nDance = evalAt("Nurgle’s Dance / Танец Нургла", 4);
  assert.equal(nDance.ev.testMods.find(m => m.scope === "evade")?.mod, -24);

  // Toad Slaanesh: Touch of Slaanesh Dreaming(PR) weaponBuff & Charm +5*PR; Phantasmagoria clears false Fearless
  const touchSl = evalAt("Touch Of Slaanesh / Прикосновение Слаанеш", 4);
  assert.equal(touchSl.ev.weaponBuff.enabled, true);
  assert.equal(touchSl.ev.weaponBuff.addProps[0].key, "dreaming");
  assert.equal(touchSl.ev.weaponBuff.addProps[0].rating, 4);
  assert.equal(touchSl.ev.testMods.find(m => m.scope === "charm")?.mod, 20);
  const phanta = evalAt("Phantasmagoria / Фантасмагория", 4);
  assert.equal(phanta.ev.grantedTraits, "");

  // Toad Inquisition: Psychic Fortitude ally soak +½W.b(окр.▲), Purgatus capped stupor rounds, Divine Pronouncement no false Fearless
  const psyFort = evalAt("Psychic Fortitude / Психическая Стойкость", 4);
  assert.equal(psyFort.merged.system.targetMode, "ally");
  assert.equal(psyFort.ev.armourAll, 3); // ceil(5/2) = 3
  const purg = evalAt("Purgatus / Очищение", 4);
  assert.equal(purg.ev.inflictConditions[0].roundsNum, 3); // min(4, 1 + floor((3+2)/2)) = 3
  const divPron = evalAt("Divine Pronouncement / Божественное Изречение", 4);
  assert.equal(divPron.ev.fearRating, 3);
  assert.equal(divPron.ev.grantedTraits, "");

  // Cryomancy, Technomancy, Geomancy
  const iceClaws = evalAt("Winter Claws / Когти Зимы", 5);
  assert.equal(iceClaws.ev.weaponBuff.addProps.find(p => p.key === "crippling")?.rating, 3);
  const eureka = evalAt("Eureka / Эврика", 4);
  assert.equal(eureka.ev.testMods.find(m => m.scope === "techUse")?.mod, 20);
  const ley = evalAt("Ley-Leach / Лей-Поглощение", 4);
  assert.equal(ley.ev.healFormula, "4");
  assert.equal(ley.ev.clearFatigue, 2);

  // Toad Beastmen, Toad BroodMind, Toad Beasthead
  const alpha = evalAt("Mantle Of The Alpha / Мантия Альфы", 4);
  assert.equal(alpha.ev.charValueBonuses.length, 10);
  assert.equal(alpha.ev.charValueBonuses[0].value, 8);
  assert.equal(alpha.ev.extraReactions, 1);
  const broodShield = evalAt("Psionic Shield / Псионический Щит", 6);
  assert.equal(broodShield.ev.forceFieldRating, 24);
  const bigSquig = evalAt("Zoggin’ Big Squig! / Огромный, Мать Его, Сквиг!", 4);
  assert.equal(bigSquig.ev.sizeMod, 1);
  assert.equal(bigSquig.ev.woundsBonus, 4);
  assert.equal(bigSquig.ev.armourAll, 2);

  // Toad Sorcery & Toad Tzeentch
  const empShield = evalAt("Empyric Shield / Эмпирический Щит", 4);
  assert.equal(empShield.ev.forceFieldRating, 30); // 10 * Cor.b(3)
  const flayer = evalAt("Flayerstorm / Свежующий Шторм", 1);
  assert.equal(resolvePsyProps(flayer.merged.system.profiles[0].weaponProps, makeEvalCtx(1))[0].rating, 0);
  assert.equal(resolvePsyProps(flayer.merged.system.profiles[0].weaponProps, makeEvalCtx(6))[0].rating, 1);
  const bindFlames = evalAt("Binding Flames / Связующее Пламя", 6);
  assert.equal(bindFlames.merged.system.targetMode, "ally");
  assert.equal(bindFlames.ev.armourAll, 6);
  assert.equal(bindFlames.ev.weaponBuff.damageMod, 6);
  const boonMut = evalAt("Boon of Mutation / Дар Мутации", 1);
  assert.deepEqual(boonMut.ev.charBonuses, [{ stat: "s", value: 1 }]);
});
