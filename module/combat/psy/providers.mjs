// module/combat/psy/providers.mjs
// Провайдеры автоматизации тестов и атак для поддерживаемых психосил и psy ActiveEffect.

import { NS } from "../../helpers/html.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { CHAR_KEYS, REROLL_LABELS, psySgn, actorItemsList, actorEffectsList, evaluatePsyEffects } from "./evaluate.mjs";
import { evaluateTechEffects } from "../tech-effects.mjs";

function _collectActivePsySources(actor) {
  if (!actor) return [];
  const sources = [];
  const seenNames = new Set();
  const basePR = Number(actor.system?.psyker?.rating) || 0;
  const curPR = Number(actor.system?.psyker?.currentRating) || 0;

  for (const item of actorItemsList(actor)) {
    if (item?.type === "psychicPower" && item.system?.isSustained) {
      const scope = item.system?.effects?.targetScope || "self";
      if (scope === "enemies") continue;
      const pr = Number(item.system?.manifestedEPR) || curPR || basePR;
      const deg = Number(item.system?.manifestedDoS) || 1;
      const ev = evaluatePsyEffects(item, { pr, basePR, currentPR: curPR, deg, actor });
      const name = String(item.name || "Психосила");
      seenNames.add(name);
      sources.push({ id: `item:${item.id || name}`, name, ev });
    } else if (item?.type === "techPower" && (item.system?.sustained || item.system?.miracleType === "passive")) {
      const scope = item.system?.effects?.targetScope || "self";
      if (scope === "enemies") continue;
      const ev = evaluateTechEffects(item, {
        actor,
        x: Number(item.system?.activatedX) || Number(item.system?.rating) || 1,
        deg: Number(item.system?.activatedDoS) || 1,
        ironIbDelta: Number(item.system?.activatedIbDelta) || 0
      });
      const name = String(item.name || "Техночудо");
      seenNames.add(name);
      sources.push({ id: `tech:${item.id || name}`, name, ev });
    }
  }

  for (const ef of actorEffectsList(actor)) {
    if (!ef || ef.disabled === true || ef.isSuppressed === true) continue;
    const pe = ef.flags?.[NS]?.psyEffect;
    if (!pe || typeof pe !== "object") continue;
    const name = String(pe.powerName || ef.name || "Эффект психосилы");
    if (seenNames.has(name)) continue;
    seenNames.add(name);
    sources.push({
      id: `ae:${ef.id || name}`,
      name,
      ev: {
        sourceKind: String(pe.sourceKind || "psy"),
        targetScope: pe.targetScope || "self",
        testMods: Array.isArray(pe.testMods) ? pe.testMods : [],
        rerollRule: String(pe.rerollRule || ""),
        phenomenaMod: Number(pe.phenomenaMod) || 0,
        specialTags: Array.isArray(pe.specialTags) ? pe.specialTags : [],
        weaponBuff: pe.weaponBuff || { enabled: false },
        grantedTraits: String(pe.grantedTraits || "")
      }
    });
  }

  return sources;
}

function _scopeMatchesTest(scope, { skillKey = "", charKey = "" } = {}) {
  const sc = String(scope || "").trim();
  if (!sc) return { match: false, auto: false };
  const normSkill = String(skillKey || "").trim();
  const normChar = String(charKey || "").trim().toLowerCase();
  const skillDefChar = normSkill
    ? String(SKILLS_DEF[normSkill]?.char || GROUP_SKILLS_DEF[normSkill]?.char || "").toLowerCase()
    : "";
  const effChar = normChar || skillDefChar;

  if (sc === "all") return { match: true, auto: true };
  if (sc === "evade") return { match: normSkill === "dodge" || normSkill === "parry", auto: true };
  if (sc === "attack") return { match: !normSkill && (effChar === "ws" || effChar === "bs"), auto: true };
  if (sc === "fear") return { match: !normSkill && effChar === "wp", auto: false };
  if (CHAR_KEYS.has(sc)) return { match: effChar === sc, auto: true };
  if (normSkill && normSkill.toLowerCase() === sc.toLowerCase()) return { match: true, auto: true };
  return { match: false, auto: false };
}

/** Провайдер модификаторов тестов характеристик и навыков (`TEST_MOD_PROVIDERS`). */
export function psySustainedTestModProvider(actor, { skillKey = "", charKey = "" } = {}) {
  if (!actor) return [];
  const out = [];
  const sources = _collectActivePsySources(actor);

  for (const src of sources) {
    for (let i = 0; i < (src.ev.testMods || []).length; i++) {
      const tm = src.ev.testMods[i];
      const chk = _scopeMatchesTest(tm.scope, { skillKey, charKey });
      if (!chk.match) continue;
      const mod = Number(tm.mod) || 0;
      const adv = Boolean(tm.adv);
      const dis = Boolean(tm.dis);
      if (!mod && !adv && !dis) continue;
      out.push({
        key: `psy#${src.id}#${i}`,
        talent: src.name,
        label: tm.label ? `${src.name}: ${tm.label}` : src.name,
        mod,
        adv,
        dis,
        deg: 0,
        degX2: false,
        auto: chk.auto,
        note: dis
          ? (src.ev.sourceKind === "tech" ? "Помеха от техночуда" : "Помеха от психосилы")
          : (adv ? (src.ev.sourceKind === "tech" ? "Преимущество от техночуда" : "Преимущество от психосилы") : "")
      });
    }
    if (src.ev.rerollRule) {
      out.push({
        key: `psy#${src.id}#reroll`,
        talent: src.name,
        label: `${src.name}: ${REROLL_LABELS[src.ev.rerollRule] || src.ev.rerollRule}`,
        mod: 0,
        adv: false,
        dis: false,
        deg: 0,
        degX2: false,
        auto: false,
        note: REROLL_LABELS[src.ev.rerollRule] || src.ev.rerollRule
      });
    }
  }

  return out;
}
psySustainedTestModProvider.__psyProviderId = "psy:test-mods";

/** Провайдер контекста атаки (`ATTACK_CTX_PROVIDERS`) — сохраняет `adv`/`dis` даже при `mod === 0`. */
export function psySustainedAttackCtxProvider(actor, _weapon, ctx = {}, res) {
  if (!actor || !res) return;
  const isMelee = Boolean(ctx?.isMelee);
  const atkChar = isMelee ? "ws" : "bs";
  const sources = _collectActivePsySources(actor);
  const tagSet = res.psySpecialTags instanceof Set ? res.psySpecialTags : new Set();

  for (const src of sources) {
    for (let i = 0; i < (src.ev.testMods || []).length; i++) {
      const tm = src.ev.testMods[i];
      const sc = String(tm.scope || "").toLowerCase();
      if (sc !== "attack" && sc !== "all" && sc !== atkChar) continue;
      const mod = Number(tm.mod) || 0;
      const adv = Boolean(tm.adv);
      const dis = Boolean(tm.dis);
      if (!mod && !adv && !dis) continue;
      const key = `psy#${src.id}#atk#${i}`;
      if (res.hit.some(h => h.key === key)) continue;
      res.hit.push({
        key,
        label: tm.label ? `${src.name}: ${tm.label}` : src.name,
        mod,
        adv,
        dis,
        auto: true,
        rof: null
      });
      if (adv) {
        const note = `${src.name}: Преимущество`;
        if (!res.rerolls.includes(note)) res.rerolls.push(note);
      }
      if (dis) {
        const note = `${src.name}: Помеха`;
        if (!res.rerolls.includes(note)) res.rerolls.push(note);
      }
    }
    if (src.ev.rerollRule) {
      const note = `${src.name}: ${REROLL_LABELS[src.ev.rerollRule] || src.ev.rerollRule}`;
      if (!res.rerolls.includes(note)) res.rerolls.push(note);
    }
    for (const tag of (src.ev.specialTags || [])) {
      if (["ignoreArmor", "unsoakable", "autoHit", "antiDaemon"].includes(tag)) {
        tagSet.add(tag);
      }
    }
  }

  if (tagSet.size > 0) {
    res.psySpecialTags = tagSet;
    if (tagSet.has("autoHit") && !res.rerolls.some(r => r.includes("Автопопадание"))) {
      res.rerolls.push("Психосила: Автопопадание");
    }
    if (tagSet.has("ignoreArmor") && !res.rerolls.some(r => r.includes("Игнор брони"))) {
      res.rerolls.push("Психосила: Игнор брони");
    }
    if (tagSet.has("unsoakable") && !res.rerolls.some(r => r.includes("Непоглощаемый"))) {
      res.rerolls.push("Психосила: Непоглощаемый урон");
    }
    if (tagSet.has("antiDaemon") && !res.rerolls.some(r => r.includes("Против демонов"))) {
      res.rerolls.push("Психосила: Эффективно против демонов");
    }
  }
}
psySustainedAttackCtxProvider.__psyProviderId = "psy:attack-ctx";

/** Провайдер эффектов броска атаки (`ROLL_FX_PROVIDERS`). */
export function psySustainedRollFxProvider(ctx) {
  if (!ctx?.actor) return null;
  const sources = _collectActivePsySources(ctx.actor);
  const out = [];

  for (const src of sources) {
    const notes = [];
    if (src.ev.rerollRule) {
      notes.push(REROLL_LABELS[src.ev.rerollRule] || src.ev.rerollRule);
    }
    if (src.ev.phenomenaMod) {
      notes.push(`Феномены ${psySgn(src.ev.phenomenaMod)}`);
    }
    if (src.ev.weaponBuff?.enabled && (src.ev.weaponBuff.damageType || src.ev.weaponBuff.damageSubtype)) {
      const dt = src.ev.weaponBuff.damageType || "";
      const sub = src.ev.weaponBuff.damageSubtype ? `(${src.ev.weaponBuff.damageSubtype})` : "";
      notes.push(`тип урона ${dt}${sub}`);
    }
    for (const tag of (src.ev.specialTags || [])) {
      if (tag === "ignoreArmor") notes.push("игнор брони");
      else if (tag === "unsoakable") notes.push("непоглощаемый урон");
      else if (tag === "autoHit") notes.push("автопопадание");
      else if (tag === "antiDaemon") notes.push("против демонов");
    }
    if (notes.length) {
      out.push({ label: `${src.name}: ${notes.join(", ")}` });
    }
  }

  return out.length ? out : null;
}
psySustainedRollFxProvider.__psyProviderId = "psy:roll-fx";

function _pushProviderOnce(list, fn) {
  if (!Array.isArray(list)) return false;
  const pid = fn.__psyProviderId;
  if (list.some(existing => existing === fn || (pid && existing?.__psyProviderId === pid))) {
    return false;
  }
  list.push(fn);
  return true;
}

/** Идемпотентная регистрация провайдеров психосил в реестре `talent-mechanics.mjs`. */
export function registerPsyProviders(talentMod) {
  const registered = [];
  if (!talentMod || typeof talentMod !== "object") return registered;
  if (_pushProviderOnce(talentMod.TEST_MOD_PROVIDERS, psySustainedTestModProvider)) {
    registered.push("TEST_MOD_PROVIDERS");
  }
  if (_pushProviderOnce(talentMod.ATTACK_CTX_PROVIDERS, psySustainedAttackCtxProvider)) {
    registered.push("ATTACK_CTX_PROVIDERS");
  }
  if (_pushProviderOnce(talentMod.ROLL_FX_PROVIDERS, psySustainedRollFxProvider)) {
    registered.push("ROLL_FX_PROVIDERS");
  }
  return registered;
}
