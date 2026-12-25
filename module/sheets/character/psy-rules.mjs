// module/sheets/character/psy-rules.mjs
// Чистые правила и единый расчёт порога/эPR манифестации психосил (общий для предпросмотра и броска).

import { CHARACTERISTICS, SKILL_RANKS } from "../../constants/characteristics.mjs";
import { PSY_DISCIPLINES, SIGILLITE_RUNES_GROUP_KEY, SIGILLITE_RUNES_GROUP_LABEL } from "../../constants/disciplines.mjs";
import { psychicPowerCostXP } from "../../constants/advancement.mjs";
import { ASTRO_DISTANCES, ASTRO_INTERFERENCE, PSY_MODES, PSY_NATURES, PSY_PATHS } from "../../constants/psyker.mjs";
import { AELDARI_RACES, ANCIENT_MASTERY_RACES, isImperialLoyalist } from "../../constants/races.mjs";
import { talentPsyFx } from "../../constants/talent-mechanics.mjs";
import { combatTraitPsyDefenseMods } from "../../constants/combat-traits-mechanics.mjs";
import { resolveArchetypeAndAffiliationPassives } from "../../constants/archetype-passives.mjs";
import { collectActorPsyMatrices } from "../../combat/psy-matrices.mjs";
import { hasElite } from "../../helpers/elites.mjs";
import { toadSplitOn } from "../../helpers/toad-rules.mjs";

export { SIGILLITE_RUNES_GROUP_KEY, SIGILLITE_RUNES_GROUP_LABEL };

/** Варианты биома для дисциплины «Мировой Певец» (Ответвления #3572–3573). */
export const WORLD_SINGER_BIOMES = Object.freeze([
  { key: "none",   mod: 0,  losesIndirect: true,  label: "Нет / без природы (+0, теряет «Непрямое»)" },
  { key: "flora",  mod: 5,  losesIndirect: false, label: "Флора / фауна (+5)" },
  { key: "dense",  mod: 10, losesIndirect: false, label: "Густой лес / джунгли / живая пустыня (+10)" },
  { key: "maiden", mod: 15, losesIndirect: false, label: "Мир-Ведьма / Девы / Экзодитов / Мир-Корабль (+15)" }
]);

const RUNE_FORBIDDEN_DISCIPLINES = new Set([
  "slaanesh", "nurgle", "tzeentch",
  "toadSlaanesh", "toadNurgle", "toadTzeentch",
  "revenant", "toadRevenant", "phantasmagoria"
]);

export function psyActorItems(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return Array.isArray(raw.contents) ? raw.contents : [...raw];
}

const SIGILLITE_ELITE_RE = /Последователь\s+Ордена\s+Сигиллитов|Орден\s+Сигиллитов|Сигиллит/i;

/** Есть ли у персонажа элитный архетип «Последователь Ордена Сигиллитов». */
export function isSigilliteFollower(actor) {
  return hasElite(actor, SIGILLITE_ELITE_RE);
}

/** Есть ли у персонажа талант «Заготовленная Руна» (Prepared Rune). */
export function hasPreparedRuneTalent(actor) {
  return psyActorItems(actor).some(i =>
    i?.type === "talent" && /Prepared\s+Rune|Заготовленн[а-яё]*\s+Рун/i.test(String(i.name || ""))
  );
}

/** Расчёт стоимости манифестации Руны Сигиллитов с учётом таланта «Заготовленная Руна» (−I.b, мин. 1). */
export function computeSigilliteRuneCastCost(actor, powerSys = {}, { preparedRune = false } = {}) {
  const reqPR = Math.max(1, Number(powerSys?.prRequired) || 1);
  const baseCost = Math.max(2, reqPR * 2);
  const hasPrepared = hasPreparedRuneTalent(actor);
  const ib = Math.max(
    0,
    Number(actor?.system?.characteristics?.int?.bonus)
      || Math.floor((Number(actor?.system?.characteristics?.int?.total) || 0) / 10)
  );
  const appliedPrepared = Boolean(preparedRune && hasPrepared);
  const finalCost = appliedPrepared ? Math.max(1, baseCost - ib) : baseCost;
  const discount = Math.max(0, baseCost - finalCost);
  return { reqPR, baseCost, finalCost, discount, ib, hasPrepared, appliedPrepared };
}

/**
 * Совмещаемые Пути Силы для Пути «Руны Сигиллитов» («Жабья Книга Псайкеров»):
 * псайкер сам выбирает любые комбинации из 4 путей одновременно:
 *  - Best.Q Психофокус на все дисциплины (тест W+0: Успех +15, Крит +20, Крит. провал 0)
 *  - Инкантация (+1 эPR, +20 к Феноменам, Полудействие → Полное действие)
 *  - Медитация (+3 эPR, требует концентрации, рвётся при Оглушении)
 *  - Нечестивые Символы (−10 к психотесту, переброс Феномена / расширение области, Тауматургия)
 */
export function resolveSigilliteSubPaths(opts = {}) {
  if (opts?.path !== "sigilliteRunes") {
    return {
      active: false,
      psychofocus: false,
      incantation: false,
      meditation: false,
      unholy: false,
      ePR: 0,
      testMod: 0,
      phenMod: 0,
      focusTest: false,
      bestFocus: false,
      labels: [],
      notes: []
    };
  }
  const psychofocus = Boolean(opts.sigPsychofocus);
  const incantation = Boolean(opts.sigIncantation);
  const meditation  = Boolean(opts.sigMeditation);
  const unholy      = Boolean(opts.sigUnholy);
  let ePR = 0;
  let testMod = 0;
  let phenMod = 0;
  const labels = [];
  const notes = [];
  if (psychofocus) {
    labels.push("Best.Q Психофокус");
    notes.push("Best.Q Психофокус (все дисциплины): тест W+0 (1/ход) → Успех +15, Крит +20, Крит. провал без штрафа.");
  }
  if (incantation) {
    ePR += 1;
    phenMod += 20;
    labels.push("Инкантация");
    notes.push("Инкантация: +1 эPR, +20 к Феноменам (Полудействие → Полное действие).");
  }
  if (meditation) {
    ePR += 3;
    labels.push("Медитация");
    notes.push("Медитация: +3 эPR (требует концентрации; развеивается при Оглушении).");
  }
  if (unholy) {
    testMod -= 10;
    labels.push("Нечестивые Символы");
    notes.push("Нечестивые Символы (Тауматургия): −10 к психотесту; переброс Феномена (оставив второй результат) либо расширение области; позволяет манифестировать психосилы Тауматургии.");
  }
  return {
    active: labels.length > 0,
    psychofocus,
    incantation,
    meditation,
    unholy,
    ePR,
    testMod,
    phenMod,
    focusTest: psychofocus,
    bestFocus: psychofocus,
    labels,
    notes
  };
}

/** Расчёт стоимости и условий покупки психосилы как Руны Сигиллита vs обычной психосилы. */
export function sigilliteRunePurchaseInfo(actor, powerDoc) {
  const sys = powerDoc?.system || powerDoc || {};
  const disc = String(sys.discipline || "");
  const sub = String(sys.subtype || "");
  const isDivine = Boolean(sys.divine)
    || RUNE_FORBIDDEN_DISCIPLINES.has(disc)
    || PSY_DISCIPLINES?.[disc]?.group === "Божественные";
  const isLibrarium = disc === "librarium"
    || (disc === "toadAstartes" && /Либрариум|Librarium/i.test(sub));
  const isRestricted = isDivine || isLibrarium;
  const hasPrometheusFire = psyActorItems(actor).some(i =>
    i?.type === "talent" && /Prometheus\s+Fire|Прометеев\s+Огонь/i.test(String(i.name || ""))
  );
  const runeCost = isRestricted ? 100 : 50;
  const regularCost = psychicPowerCostXP(actor, powerDoc);
  const requiredPR = Math.max(0, Number(sys.prRequired) || 0);
  const actorPR = Math.max(0, Number(actor?.system?.psyker?.rating) || 0);
  const prOk = actorPR >= requiredPR;
  return {
    isDivine,
    isLibrarium,
    isRestricted,
    hasPrometheusFire,
    runeCost,
    regularCost,
    requiredPR,
    actorPR,
    prOk
  };
}

function _hasGroupSkillSpec(actor, groupKey, specRe, minBonus = 0) {
  const sys = actor?.system || {};
  const gArr = sys.groupSkills?.[groupKey];
  const leg = sys.skills?.[groupKey];
  const specs = Array.isArray(gArr)
    ? gArr
    : (Array.isArray(leg?.specs) ? leg.specs : (Array.isArray(leg?.specializations) ? leg.specializations : []));
  for (const sp of specs) {
    const label = String(sp?.specialty || sp?.name || sp?.spec || "");
    if (!specRe.test(label)) continue;
    const r = String(sp?.rank || "").toLowerCase();
    if (r === "untrained") continue;
    const bonus = (r in SKILL_RANKS)
      ? SKILL_RANKS[r].bonus
      : Number(sp?.adv ?? sp?.bonus ?? -20);
    if (sp?.mastery || bonus >= minBonus) return true;
  }
  return false;
}

function _isSpaceWolfCaster(actor) {
  const sys = actor?.system || {};
  const gs = sys.geneSeed || {};
  const text = [
    gs.chapter, gs.legion, gs.cultureChapter, gs.cultureLegion,
    sys.chapter, sys.legion, sys.archetype, sys.archetypeKey,
    sys.eliteArchetype, ...(Array.isArray(sys.eliteArchetypes) ? sys.eliteArchetypes.map(e => typeof e === "string" ? e : e?.name) : [])
  ].filter(Boolean).join(" ");
  if (/Космическ[а-яё]*\s+Волк|Space\s+Wol(?:f|ves)|Фенрис|Fenris|Рунн[а-яё]*\s+Жрец|Rune\s+Priest/i.test(text)) return true;
  return psyActorItems(actor).some(i =>
    (i?.type === "trait" || i?.type === "talent")
    && /Космическ[а-яё]*\s+Волк|Space\s+Wol(?:f|ves)|Родн[а-яё]*\s+Землюшк|Native\s+Soil|Рунн[а-яё]*\s+Жрец|Rune\s+Priest/i.test(String(i.name || ""))
  );
}

/**
 * Проверить, открыт ли конкретный Путь Силы (`PSY_PATHS`) для данного персонажа
 * по его талантам, элитному архетипу, чертам, навыкам или снаряжению/имплантам.
 */
export function isPsyPathAvailable(actor, pathKey, power = null) {
  if (!pathKey) return true; // «— Без Пути —» доступен всегда
  const items = psyActorItems(actor);
  const hasItemType = (types, re) => items.some(i => types.includes(i?.type) && re.test(String(i.name || "")));
  const hasTalent = (re) => hasItemType(["talent"], re);
  const hasTrait = (re) => hasItemType(["trait"], re);

  switch (pathKey) {
    case "incantation":
      return hasTalent(/Blasphemous\s+Incantation|Богохульн[а-яё]*\s+Инкантац/i);
    case "meditation":
      return hasTalent(/(?:^|\/\s*)Meditation(?=$|[\s(/.,;:-])|(?:^|\/\s*)Медитация(?=$|[\s(/.,;:-])/i);
    case "corpus":
      return hasTalent(/Corpus\s+Conversion|Телесн[а-яё]*\s+Конверс/i);
    case "sacrifice":
      return hasTalent(/(?:^|\/\s*)Sacrifice(?=$|[\s(/.,;:-])|(?:^|\/\s*)Жертва(?=$|[\s(/.,;:-])/i)
        || hasTrait(/Ritual\s+Bloodletting|Ритуал\s+Кровопускан/i);
    case "litany":
      return hasTalent(/Sanctioned\s+Discipline|Санкционированн[а-яё]*\s+Дисциплин/i);
    case "sigilliteRunes": {
      const hasSig = isSigilliteFollower(actor) || hasTrait(/Sigillite\s+Magic|Магия\s+Сигиллитов/i);
      if (!hasSig) return false;
      // Путь Силы «Руны Сигиллитов» доступен исключительно для психосил, купленных как Руна.
      if (power !== null && power !== undefined) {
        const ps = power?.system || power;
        return Boolean(ps?.sigilliteRune);
      }
      return true;
    }
    case "psychofocus":
      return hasItemType(["gear", "tool", "weapon", "implant", "cybernetic", "armor"],
        /Psy[- ]?Focus|Psychic\s+Focus|Психофокус|Пси[- ]?фокус|Personal\s+Focus|Личный\s+Фокус/i)
        || hasTrait(/Symbol\s+of\s+Power|Символ\s+Власти/i);
    case "unholy":
      return _hasGroupSkillSpec(actor, "scholasticLore", /Occult|Оккульт/i, 0)
        || hasTrait(/Symbol\s+of\s+Power|Символ\s+Власти/i);
    case "personal":
      return _hasGroupSkillSpec(actor, "scholasticLore", /Occult|Оккульт/i, 10)
        || hasItemType(["gear", "tool", "weapon"], /Personal\s+Focus|Личный\s+Фокус/i);
    case "choir":
      return _hasGroupSkillSpec(actor, "forbiddenLore", /Warp|Варп/i, 0)
        || hasItemType(["talent", "trait"], /(?:^|[\s(/])Хор(?:а|у|ом|е|ист|мейстер)?(?=$|[\s)/.,;:-])|\bChoir\b/i);
    case "holyWard":
      return _hasGroupSkillSpec(actor, "commonLore", /Imperial\s+Creed|Имперск[а-яё]*\s+(?:Культ|Вер)/i, 0);
    case "imperialChoir": {
      if (!isImperialLoyalist(actor)) return false;
      const arch = String(actor?.system?.archetype || "");
      return hasTalent(/Sanctioned\s+Discipline|Санкционированн[а-яё]*\s+Дисциплин/i)
        || hasItemType(["talent", "trait"], /(?:^|[\s(/])Хор(?:а|у|ом|е|ист|мейстер)?(?=$|[\s)/.,;:-])|\bChoir\b|Астропат|Astropath/i)
        || /Астропат|Astropath|Санкционирован|Примарис-?Псайкер/i.test(arch);
    }
    case "familiar": {
      const hasFamItem = hasItemType(["gear", "tool", "implant", "cybernetic"],
        /Psyber[- ]?(?:Familiar|Matrix|Anchor)|Псайбер[- ]?(?:Фамильяр|Матриц|Якор)/i);
      if (hasFamItem) return true;
      const famRe = /Псайбер|Psyber|Фамильяр|Familiar/i;
      const flagMinions = actor?.getFlag?.("warhammer-dbc", "minions")
        ?? actor?.flags?.["warhammer-dbc"]?.minions
        ?? actor?.flags?.["warhammer-dbc-automation"]?.minions;
      const sysMinions = Array.isArray(actor?.system?.minions) ? actor.system.minions : [];
      const linked = [...(Array.isArray(flagMinions) ? flagMinions : []), ...sysMinions];
      return linked.some(m => {
        if (famRe.test(`${m?.name || ""} ${m?.alias || ""} ${m?.role || ""}`)) return true;
        const uuid = String(m?.uuid || "").trim();
        if (!uuid) return false;
        let resolved = null;
        try { resolved = globalThis.fromUuidSync?.(uuid) ?? null; } catch { resolved = null; }
        if (!resolved && globalThis.game?.actors?.get) {
          const id = uuid.startsWith("Actor.") ? uuid.slice(6) : uuid;
          resolved = globalThis.game.actors.get(id) ?? null;
        }
        return famRe.test(String(resolved?.name || resolved?.actor?.name || ""));
      });
    }
    case "escalation":
      return hasItemType(["implant", "cybernetic", "gear"], /Psi[- ]?Booster|Пси[- ]?Усилител/i);
    case "runeFate":
      return hasItemType(["gear", "tool", "weapon", "armor", "talent", "trait"], /Rune[s]?\s+of\s+Fate|Рун[аы]\s+Судьб/i)
        || items.some(i => i?.type === "psychicPower" && i.system?.discipline === "runesFateBattle"
          && /Рун[аы]\s+Судьб|Rune[s]?\s+of\s+Fate/i.test(`${i.system?.subtype || ""} ${i.name || ""}`))
        || hasElite(actor, /Провидец|Farseer/i);
    case "runeBattle":
      return hasItemType(["gear", "tool", "weapon", "armor", "talent", "trait"], /Rune[s]?\s+of\s+Battle|Рун[аы]\s+Битв/i)
        || items.some(i => i?.type === "psychicPower" && i.system?.discipline === "runesFateBattle"
          && /Рун[аы]\s+Битв|Rune[s]?\s+of\s+Battle/i.test(`${i.system?.subtype || ""} ${i.name || ""}`))
        || hasElite(actor, /Варлок|Warlock/i);
    case "nativeSoil":
      return _isSpaceWolfCaster(actor);
    default:
      return false;
  }
}

/** Отфильтрованный список пар `[key, pathObj]` из `PSY_PATHS`, доступных данному персонажу (с учётом конкретной психосилы). */
export function getAvailablePsyPaths(actor, power = null) {
  return Object.entries(PSY_PATHS).filter(([key]) => isPsyPathAvailable(actor, key, power));
}

/**
 * Проверить, владеет ли кастер Природой Дара «Древнее Мастерство» (Книга Аэльдари #2851).
 */
export function isAncientMasteryCaster(actor) {
  const sys = actor?.system || {};
  if (ANCIENT_MASTERY_RACES.includes(sys.race)) return true;
  if (sys.psyker?.class === "ancientMastery") return true;
  return psyActorItems(actor).some(i => i?.type === "trait" && /Ancient Mastery|Древнее Мастерство/i.test(String(i.name || "")));
}

/**
 * Проверка Феномена в Обычном режиме Древнего Мастерства (Книга Аэльдари #2851):
 * дубль 66 при успехе или крит-провал (96–100).
 */
export function eldarNormalPhenomena(rv, success) {
  const roll = Number(rv) || 0;
  const critFail = !success && roll >= 96;
  return (Boolean(success) && roll === 66) || critFail;
}

const _readPsyFlag = (a, k) => (typeof a?.getFlag === "function" ? a.getFlag("warhammer-dbc", k) : a?.flags?.["warhammer-dbc"]?.[k]);

function _talentSpecs(item) {
  const out = [];
  const s = String(item?.system?.specialization || "").trim();
  if (s) out.push(s);
  const m = String(item?.name || "").match(/\(([^)]+)\)/);
  if (m?.[1]?.trim()) out.push(m[1].trim());
  return out;
}

function _powerMatchesSpecList(power, specs = []) {
  const pn = String(power?.name || "").toLowerCase().trim();
  if (!pn || !specs.length) return false;
  const en = pn.split(" / ")[0].trim(), ru = pn.split(" / ").pop().trim();
  return specs.some(raw => {
    const s = String(raw || "").toLowerCase().trim();
    return Boolean(s) && (pn.includes(s) || (en && (s.includes(en) || en.includes(s))) || (ru && (s.includes(ru) || ru.includes(s))));
  });
}

/** Определяет наличие ключевых талантов Псайканы Wave 3 у актора. */
export function detectPsyWave3Talents(actor) {
  const res = {
    unburdened: false, unburdenedSpecs: [], psychicResurgence: false,
    woundInReality: false, psychicPrecision: false, warpWhisper: false,
    signaturePowers: false, signatureSpecs: []
  };
  for (const it of psyActorItems(actor)) {
    if (it?.type !== "talent") continue;
    const nm = String(it.name || "");
    if (/Unburdened|Необремен[ёе]нн/i.test(nm)) { res.unburdened = true; res.unburdenedSpecs.push(..._talentSpecs(it)); }
    if (/Psychic\s+Resurgence|Психическ[а-яё]*\s+Возрожден/i.test(nm)) res.psychicResurgence = true;
    if (/Wound\s+In\s+Reality|Рана\s+в\s+Реальност/i.test(nm)) res.woundInReality = true;
    if (/Psychic\s+Precision|Психическ[а-яё]*\s+Точност/i.test(nm)) res.psychicPrecision = true;
    if (/Warp\s+Whisper|Варпов[а-яё]*\s+Ш[ёе]пот/i.test(nm)) res.warpWhisper = true;
    if (/Signature\s+Powers?|Ключев[а-яё]*\s+Сил/i.test(nm)) { res.signaturePowers = true; res.signatureSpecs.push(..._talentSpecs(it)); }
  }
  const flagSigs = _readPsyFlag(actor, "signaturePowers");
  if (Array.isArray(flagSigs)) for (const s of flagSigs) if (s) res.signatureSpecs.push(String(s));
  return res;
}

/** Расчёт эффективного штрафа поддержания (тPR) с учётом Unburdened, Psychic Resurgence и Wound In Reality. */
export function computeEffectiveSustainPenalty(actor, power = null, opts = {}) {
  const psy = actor?.system?.psyker || {};
  const isEldar = isAncientMasteryCaster(actor);
  const baseRating = Math.max(0, Number(psy.rating) || 0);
  const rawSustain = Math.max(0, Number(psy.sustain) || 0);
  const talents = detectPsyWave3Talents(actor);
  const notes = [];
  let effectiveSustain = rawSustain, waivedPR = 0;

  // 1) Wound In Reality: при ≥3 PR на поддержание — до Cor.b бесплатных поддерживаемых сил сверх порога 3 PR.
  const corB = Math.floor((Number(actor?.system?.corruption?.value) || 0) / 10);
  const sustainedItems = psyActorItems(actor).filter(i => i?.type === "psychicPower" && i.system?.isSustained);
  let woundActive = false, freePowersCount = 0;
  if (talents.woundInReality && corB > 0 && rawSustain >= 3) {
    let woundWaived = 0;
    if (sustainedItems.length > 0) {
      let paid = 0;
      for (const sp of sustainedItems) {
        const cost = Math.max(1, Number(sp.system?.sustainCost ?? sp.system?.sustainPR ?? 1) || 1);
        if (paid < 3) paid += cost;
        else if (freePowersCount < corB) { freePowersCount += 1; woundWaived += cost; }
      }
      if (freePowersCount === 0 && rawSustain > 3) { freePowersCount = Math.min(corB, rawSustain - 3); woundWaived = freePowersCount; }
    } else if (rawSustain > 3) {
      freePowersCount = Math.min(corB, rawSustain - 3);
      woundWaived = freePowersCount;
    }
    if (freePowersCount > 0 && woundWaived > 0) {
      woundActive = true;
      waivedPR = Math.min(rawSustain - 3, woundWaived);
      effectiveSustain = Math.max(3, rawSustain - waivedPR);
      const veilBonus = Math.floor(freePowersCount / 3);
      notes.push(`Рана в Реальности (${freePowersCount}/${corB} беспл. сил, аура ${corB * 2} м): −${waivedPR} штрафа поддержания; Пси-чутьё ${-5 * freePowersCount}, Феномены +${10 * freePowersCount}, Варп-Нестабильность +${10 * freePowersCount}${veilBonus ? `, Завеса +${veilBonus}` : ""}.`);
    }
  }

  // 2) Unburdened: выбранная сила игнорирует штраф поддержания (если сама ещё не поддерживается).
  let unburdenedApplied = false;
  if (talents.unburdened && !power?.system?.isSustained && rawSustain > 0) {
    const matched = opts.unburdenedActive === true
      || (power && (talents.unburdenedSpecs.length > 0 ? _powerMatchesSpecList(power, talents.unburdenedSpecs) : opts.unburdenedActive !== false));
    if (matched) {
      unburdenedApplied = true;
      waivedPR = rawSustain;
      effectiveSustain = 0;
      notes.push(`Необременённый: игнорирует штраф поддержания (−${rawSustain} PR) при манифестации «${power?.name || "выбранной силы"}».`);
    }
  }

  // 3) Psychic Resurgence: 1 ОБ — игнорирует штрафы поддержания до начала след. Хода.
  let resurgenceApplied = false;
  if (talents.psychicResurgence && rawSustain > 0 && (opts.psychicResurgence === true || Boolean(_readPsyFlag(actor, "psychicResurgenceActive")))) {
    resurgenceApplied = true;
    waivedPR = rawSustain;
    effectiveSustain = 0;
    notes.push(`Психическое Возрождение: игнорирует штраф поддержания (−${rawSustain} PR) до начала след. Хода.`);
  }

  const adjusted = unburdenedApplied || resurgenceApplied || woundActive;
  const currentRating = adjusted
    ? (isEldar ? (baseRating - effectiveSustain) : Math.max(0, baseRating - effectiveSustain))
    : (psy.currentRating !== undefined && psy.currentRating !== null ? Number(psy.currentRating) : (isEldar ? (baseRating - rawSustain) : Math.max(0, baseRating - rawSustain)));

  return {
    baseRating, rawSustain, effectiveSustain, waivedPR, currentRating, isEldar,
    unburdenedApplied, resurgenceApplied,
    woundInReality: {
      active: woundActive, freePowersCount, maxFreePowers: corB, auraRadius: corB * 2,
      psyniscienceMod: woundActive ? -5 * freePowersCount : 0,
      phenomenaMod: woundActive ? 10 * freePowersCount : 0,
      warpInstabilityMod: woundActive ? 10 * freePowersCount : 0,
      veilBonus: woundActive ? Math.floor(freePowersCount / 3) : 0
    },
    notes
  };
}

/** Психическая Точность (Psychic Precision): −2 эPR за выбор части тела, −4 эPR за сочленения/глаза (мин. 1 эPR). */
export function computePsychicPrecision(actor, ePR, target = "") {
  const { psychicPrecision } = detectPsyWave3Talents(actor);
  const rawEPR = Math.max(0, Number(ePR) || 0);
  const tNorm = String(target || "").trim().toLowerCase();
  const isJointOrEye = target === 4 || /^(joint|joints|eye|eyes|сочленен|глаз)/.test(tNorm);
  const isLoc = !isJointOrEye && (target === 2 || /^(head|body|arm|leftarm|rightarm|leg|leftleg|rightleg|location|голов|торс|рук|ног|часть)/.test(tNorm));
  const cost = isJointOrEye ? 4 : (isLoc ? 2 : 0);
  const targetLabel = isJointOrEye ? "сочленения/глаза" : (isLoc ? "часть тела" : "");
  if (!psychicPrecision || cost === 0) {
    return { hasTalent: psychicPrecision, active: false, allowed: false, cost: 0, target: targetLabel, adjustedEPR: rawEPR, note: "" };
  }
  const allowed = rawEPR - cost >= 1;
  const adjustedEPR = allowed ? (rawEPR - cost) : rawEPR;
  return {
    hasTalent: true, active: allowed, allowed, cost, target: targetLabel, adjustedEPR,
    note: allowed
      ? `Психическая Точность (${targetLabel}): −${cost} эPR (${rawEPR} → ${adjustedEPR}).`
      : `Психическая Точность (${targetLabel}): недостаточно эPR (нужно минимум ${cost + 1}, сейчас ${rawEPR}).`
  };
}

/** Варповый Шёпот (Warp Whisper): −X эPR → −10×X к Пси-чутью на засекание; в Безопасном режиме — переброс успешного засекания. */
export function computeWarpWhisper(actor, ePR, x = 0, mode = "normal") {
  const { warpWhisper } = detectPsyWave3Talents(actor);
  const rawEPR = Math.max(0, Number(ePR) || 0);
  if (!warpWhisper) {
    return { hasTalent: false, active: false, spentPR: 0, adjustedEPR: rawEPR, detectMod: 0, forceRerollDetect: false, note: "" };
  }
  const spentPR = Math.min(Math.max(0, Math.floor(Number(x) || 0)), Math.max(0, rawEPR - 1));
  const adjustedEPR = rawEPR - spentPR;
  const detectMod = -10 * spentPR;
  const forceRerollDetect = mode === "safe";
  const parts = [];
  if (spentPR > 0) parts.push(`−${spentPR} эPR → ${detectMod} к Пси-чутью на засекание`);
  if (forceRerollDetect) parts.push("Безопасный режим: успешные тесты засекания перебрасываются");
  return {
    hasTalent: true, active: spentPR > 0 || forceRerollDetect, spentPR, adjustedEPR, detectMod, forceRerollDetect,
    note: parts.length ? `Варповый Шёпот: ${parts.join("; ")}.` : ""
  };
}

/** Ключевые Силы (Signature Powers): проверка вхождения силы в лимит I.b (1/Раунд бесплатная трата 1 ОБ). */
export function checkSignaturePower(actor, power) {
  const { signaturePowers, signatureSpecs } = detectPsyWave3Talents(actor);
  const ib = Math.max(1, Number(actor?.system?.characteristics?.int?.bonus) || Math.floor((Number(actor?.system?.characteristics?.int?.total) || 0) / 10) || 1);
  if (!signaturePowers) return { hasTalent: false, isSignature: false, maxSlots: 0, note: "" };
  const isSignature = signatureSpecs.length > 0 && _powerMatchesSpecList(power, signatureSpecs.slice(0, ib));
  return {
    hasTalent: true, isSignature, maxSlots: ib,
    note: isSignature ? `Ключевая Сила (до ${ib} сил, 1/Раунд): трата 1 ОБ на тест этой силы/её Феномена/Прорыва без фактической потери ОБ.` : ""
  };
}

/** Проверка допустимости манифестации при тPR ≤ 0 (Книга Аэльдари #2853 + Unburdened / Wound In Reality / Psychic Resurgence). */
export function checkPsySustainAllowance(actor, power = null, opts = {}) {
  const sustainInfo = computeEffectiveSustainPenalty(actor, power, opts);
  const { isEldar, baseRating, currentRating, effectiveSustain, rawSustain } = sustainInfo;
  const negativeSustain = isEldar && currentRating < 0;
  if (!isEldar && currentRating <= 0) {
    return { allowed: false, isEldar: false, baseRating, currentRating, effectiveSustain, rawSustain, sustainInfo, negativeSustain: false, warning: `тPR равен 0 (все ${effectiveSustain} PR уходят на поддержание).` };
  }
  return {
    allowed: true, isEldar, baseRating, currentRating, effectiveSustain, rawSustain, sustainInfo, negativeSustain,
    warning: (isEldar && currentRating <= 0) ? `тPR ${currentRating} ≤ 0 (Древнее Мастерство): тPR < 0 — 1 непоглощаемый E/ход до 0 Ран (затем принудительное развеивание).` : ""
  };
}

/** Порог навыка Trade (Musician) (F) для дисциплины «Мировой Певец» (Ответвления #3572). */
export function worldSingerMusicianThreshold(actor) {
  const sys = actor?.system || {};
  const felTotal = Number(sys.characteristics?.fel?.total ?? sys.characteristics?.fel?.base) || 0;
  const trades = Array.isArray(sys.groupSkills?.trade) ? sys.groupSkills.trade : [];
  let bestBonus = -20;
  let found = false;
  for (const entry of trades) {
    const label = String(entry?.specialty || entry?.name || entry?.spec || "");
    if (!/Musician|Музыкант/i.test(label)) continue;
    found = true;
    const rankBonus = SKILL_RANKS[entry.rank]?.bonus ?? -20;
    if (rankBonus > bestBonus) bestBonus = rankBonus;
  }
  return { val: felTotal + bestBonus, found, rankBonus: bestBonus, felTotal };
}

/** Проверка наличия Linguistics (LamEldannar / Eldar) +10 (для Варлока / Провидца Духов). */
export function hasEldarLinguistics10(actor) {
  const sys = actor?.system || {};
  const gLing = sys.groupSkills?.linguistics;
  const legacyLing = sys.skills?.linguistics;
  const specs = Array.isArray(gLing) ? gLing
    : (Array.isArray(legacyLing?.specs) ? legacyLing.specs : (Array.isArray(legacyLing?.specializations) ? legacyLing.specializations : []));
  for (const sp of specs) {
    const name = String(sp?.specialty || sp?.name || sp?.spec || "");
    if (!/LamEldannar|Eldar|Aeldari|Эльдар/i.test(name)) continue;
    const r = String(sp?.rank || "").toLowerCase();
    const bonus = SKILL_RANKS[r]?.bonus ?? Number(sp?.adv ?? sp?.bonus ?? -20);
    if (bonus >= 10 || ["trained", "veteran", "expert", "master"].includes(r)) return true;
  }
  return false;
}

/** Модификаторы эльдарских дисциплин: Мировой Певец, Варлок, Провидец Духов. */
export function computeAeldariDisciplineMods(actor, discipline, { biome = "none", noRunes = false, noLang = false } = {}) {
  const isAeldari = AELDARI_RACES.includes(actor?.system?.race);
  const notes = [];
  let nonEldarPen = 0;
  let biomeMod = 0;
  let noRunesPen = 0;
  let noLangPen = 0;
  let losesIndirect = false;

  if (discipline === "worldSinger") {
    const bObj = WORLD_SINGER_BIOMES.find(b => b.key === biome) || WORLD_SINGER_BIOMES[0];
    biomeMod = bObj.mod;
    losesIndirect = bObj.losesIndirect;
    if (biomeMod) notes.push(`Мировой Певец (${bObj.label}): +${biomeMod}`);
    if (losesIndirect) notes.push("Мировой Певец: вне природной местности теряется свойство «Непрямое»");
    if (!isAeldari) {
      nonEldarPen = -30;
      notes.push("Мировой Певец (не-эльдар): −30");
    }
  } else if (discipline === "warlock" || discipline === "spiritSeer") {
    const dName = discipline === "warlock" ? "Варлок" : "Провидец Духов";
    if (!isAeldari) {
      nonEldarPen = -30;
      notes.push(`${dName} (не-эльдар): −30`);
    }
    if (noRunes) {
      noRunesPen = -10;
      notes.push(`${dName} (без Эльдарских Рун): −10`);
    }
    if (noLang) {
      noLangPen = -10;
      notes.push(`${dName} (без Linguistics (LamEldannar)+10): −10`);
    }
  }

  return {
    nonEldarPen,
    biomeMod,
    noRunesPen,
    noLangPen,
    totalMod: nonEldarPen + biomeMod + noRunesPen + noLangPen,
    losesIndirect,
    notes
  };
}

const SEER_PATH_SET = new Set(["warlock", "farseer", "spiritseer", "bonesinger", "civilPsyker", "wayseer"]);
function groupSkillBonus(actor, groupKey, specRx) {
  const sys = actor?.system || {};
  const list = Array.isArray(sys.groupSkills?.[groupKey]) ? sys.groupSkills[groupKey] : [];
  let best = null;
  for (const sp of list) {
    const label = String(sp?.specialty || sp?.name || sp?.spec || "");
    if (!specRx.test(label)) continue;
    const r = String(sp?.rank || "").toLowerCase();
    const b = SKILL_RANKS[r]?.bonus ?? Number(sp?.adv ?? sp?.bonus ?? 0);
    if (best == null || b > best) best = b;
  }
  return best;
}

/**
 * Правило не-Видящего Эльдара (Книга Аэльдари VI. Псайкана):
 * персонаж без Пути Видящего или архетипа Риоссаибха, кастующий силу с бPR ≥ 3,
 * всегда вызывает Феномен с +30 и ограничивает Прорыв Варпа ≤ 60 (если нет 2 из 5 условий).
 */
export function checkEldarNonSeerOverload(actor, requiredBpr = 1) {
  const none = { active: false, phenomenaMod: 0, perilMax: 100, note: "" };
  if (!actor || !isAncientMasteryCaster(actor) || Number(requiredBpr) < 3) return none;
  const sys = actor.system || {};
  if (/риоссаибх|riossaibh/i.test(String(sys.archetype || ""))) return none;
  const paths = Array.isArray(sys.paths) ? sys.paths : Object.values(sys.paths || {});
  if (paths.some(p => SEER_PATH_SET.has(p?.key))) return none;

  const awake = Boolean(sys.flags?.["warhammer-dbc"]?.psyAwakening
    || actor.flags?.["warhammer-dbc"]?.psyAwakening
    || psyActorItems(actor).some(i => /Пси-Пробуждение/i.test(String(i?.name || ""))));

  let checks = 0;
  const flWarp = groupSkillBonus(actor, "forbiddenLore", /warp|варп|daemons|демон/i);
  if (flWarp != null && flWarp >= (awake ? 0 : 20)) checks++;
  const flPsy = groupSkillBonus(actor, "forbiddenLore", /psyker|псайкер/i);
  if (flPsy != null && flPsy >= (awake ? 10 : 30)) checks++;
  const slOcc = groupSkillBonus(actor, "scholasticLore", /occult|оккульт/i);
  if (slOcc != null && slOcc >= (awake ? 0 : 20)) checks++;
  const intTot = Number(sys.characteristics?.int?.total ?? sys.characteristics?.int?.base) || 0;
  const wpTot = Number(sys.characteristics?.wp?.total ?? sys.characteristics?.wp?.base) || 0;
  if (intTot >= (awake ? 40 : 50)) checks++;
  if (wpTot >= (awake ? 50 : 60)) checks++;

  if (checks >= 2) return none;
  return {
    active: true,
    phenomenaMod: 30,
    perilMax: 60,
    note: `Не-Видящий (бPR ${requiredBpr} ≥ 3, условий ${checks}/2): гарант. Феномен (+30), Прорыв ≤ 60.`
  };
}

/** Проверка правил Путей Силы «Руна Судьбы» и «Руна Битвы» (Книга Аэльдари #2872–2875). */
export function validateRunePowerWay(pathKey, powerSystem = {}, basePR = 0) {
  if (pathKey !== "runeFate" && pathKey !== "runeBattle") {
    return { ok: true, reason: "", note: "" };
  }
  const disc = String(powerSystem.discipline || "");
  const isCorCast = powerSystem.testChar === "cor" || Boolean(powerSystem.cor);
  const isDivine = Boolean(powerSystem.divine)
    || RUNE_FORBIDDEN_DISCIPLINES.has(disc)
    || PSY_DISCIPLINES?.[disc]?.group === "Божественные";
  if (isCorCast || isDivine) {
    return {
      ok: false,
      reason: "Руна Судьбы / Руна Битвы не может использоваться с психосилами через Cor и Божественными дисциплинами (в т.ч. Ревенант, Фантасмагория).",
      note: ""
    };
  }
  const bpr = Number(basePR) || 0;
  if (pathKey === "runeFate") {
    if (bpr < 6) {
      return {
        ok: false,
        reason: `Руна Судьбы требует бPR 6+ для привязки к ауре (сейчас бPR ${bpr}).`,
        note: ""
      };
    }
    return {
      ok: true,
      reason: "",
      note: "Руна Судьбы (бPR 6+, привязка к ауре): может снизить цену поддержания до 0 (на 1 манифестацию)."
    };
  }
  return {
    ok: true,
    reason: "",
    note: bpr >= 5
      ? "Руна Битвы (бPR 5+): может быть привязана к ауре (вращается вокруг псайкера); 2 разные силы одной стоимости действия поддерживаются как одна."
      : "Руна Битвы (бPR < 5): должна касаться кожи или быть частью психически проводимой брони (привязка к ауре открывается с бPR 5+)."
  };
}

/** Модификаторы псайкера-Друкхари от Очков Боли (Ответвления #71). */
export function drukhariPsyPainMods(actor) {
  const sys = actor?.system || {};
  if (sys.race !== "drukhari") {
    return { active: false, painPoints: 0, manifestBonus: 0, phenBonus: 0, phenPainCost: 3, perilPainCost: 6 };
  }
  const p = Math.max(0, Math.floor(Number(sys.fate?.value) || 0));
  return {
    active: p > 0,
    painPoints: p,
    manifestBonus: p * 2,
    phenBonus: p * 2,
    phenPainCost: 3,
    perilPainCost: 6
  };
}

/** Через что кастуется психосила: навык (Псинаука/Логика), Порча или характеристика. */
export function resolvePsyCastAttr(actor, sys) {
  let key = sys.testChar || "wp";
  if (sys.discipline === "divination" && (key === "per" || !sys.testChar)) key = "psyniscience";
  if (key === "psyniscience") {
    return { key, val: actor.system.skills?.psyniscience?.total ?? -20, abbr: "Псинаука" };
  }
  if (key === "logic") {
    return { key, val: actor.system.skills?.logic?.total ?? -20, abbr: "Логика" };
  }
  if (key === "cor") {
    return { key, val: actor.system.corruption?.value ?? 0, abbr: "Порча" };
  }
  return {
    key,
    val: actor.system.characteristics[key]?.total ?? 0,
    abbr: CHARACTERISTICS[key]?.abbr ?? key.toUpperCase()
  };
}

/** Книга Трона Revised (стр. 143–144): Родная Землюшка — бонус Linguistics (Fenrisian). */
export function computeNativeSoilBonus(actor, sys, PATH) {
  if (!PATH?.nativeSoil) return { bonus: 0, note: "" };
  const discOk = sys.discipline === "divination" || sys.discipline === "cryomancy" || /Темпестас|Tempestas/i.test(sys.subtype || "");
  if (!discOk) return { bonus: 0, note: "" };
  const gLing = actor.system.groupSkills?.linguistics;
  const legacyLing = actor.system.skills?.linguistics;
  const lSpecs = Array.isArray(gLing) ? gLing
    : (Array.isArray(legacyLing?.specs) ? legacyLing.specs : (Array.isArray(legacyLing?.specializations) ? legacyLing.specializations : []));
  const rankAdv = { knows: 0, trained: 10, veteran: 20, expert: 30, master: 40 };
  let bonus = 0;
  for (const sp of lSpecs) {
    if (!/fenris|фенрис/i.test(sp?.specialty || sp?.name || sp?.spec || "")) continue;
    const rStr = typeof sp?.rank === "string" ? sp.rank.toLowerCase() : "";
    const adv = (rStr in rankAdv) ? rankAdv[rStr] : Number(sp?.adv ?? sp?.bonus ?? -1);
    const rankNum = Number(sp?.rank ?? sp?.level ?? 0) || 0;
    if (sp?.mastery || rStr === "master" || rankNum >= 5 || adv >= 40) bonus = Math.max(bonus, 15);
    else if (rStr === "veteran" || rStr === "expert" || rankNum >= 3 || adv >= 20) bonus = Math.max(bonus, 10);
    else if (rStr === "knows" || rStr === "trained" || rankNum >= 1 || adv >= 0) bonus = Math.max(bonus, 5);
  }
  return {
    bonus,
    note: bonus ? `Родная Землюшка (Linguistics Fenrisian): <b>+${bonus}</b> к психотесту` : ""
  };
}

/**
 * Единый расчёт эPR, режима и порога психотеста — используется и живым предпросмотром
 * (psy-dialog.mjs), и выполнением броска (psy-execute.mjs), чтобы цифры всегда совпадали.
 */
export function computePsyManifestPlan(actor, item, opts = {}, { getFatiguePenalty = () => 0, rolledPushBonus = null, extraTestMod = 0 } = {}) {
  const sys = item.system;
  const psy = actor.system.psyker || {};
  const isEldar = Boolean(opts.eldar);
  const nature = isEldar ? "ancientMastery" : (psy.class || "bound");
  const NAT = PSY_NATURES[nature] || PSY_NATURES.bound;
  const effectivePathKey = (opts.path === "sigilliteRunes" && !sys?.sigilliteRune) ? "" : (opts.path || "");
  const sigSub = resolveSigilliteSubPaths({ ...opts, path: effectivePathKey });
  const PATH_RAW = PSY_PATHS[effectivePathKey] || PSY_PATHS[""];
  const PATH = sigSub.active
    ? {
        ...PATH_RAW,
        label: `${PATH_RAW.label} (${sigSub.labels.join(" + ")})`,
        ePR: (PATH_RAW.ePR || 0) + sigSub.ePR,
        testMod: (PATH_RAW.testMod || 0) + sigSub.testMod,
        phenMod: (PATH_RAW.phenMod || 0) + sigSub.phenMod,
        focusTest: Boolean(PATH_RAW.focusTest || sigSub.focusTest),
        bestFocus: Boolean(PATH_RAW.bestFocus || sigSub.bestFocus),
        unholyPhenReroll: Boolean(PATH_RAW.unholyPhenReroll || sigSub.unholy)
      }
    : PATH_RAW;

  let effMode = opts.mode || "normal";
  let runeDowngraded = false;
  if (PATH.runeMode && effMode === "push") {
    effMode = "normal";
    runeDowngraded = true;
  }
  const MODE = PSY_MODES[effMode] || PSY_MODES.normal;

  const cast = (sys.discipline === "worldSinger" && opts.useMusician)
    ? { key: "fel", val: worldSingerMusicianThreshold(actor).val, abbr: "Trade (Musician) (F)" }
    : resolvePsyCastAttr(actor, sys);

  const prMod = Number(opts.prMod) || 0;
  const mPR = Math.max(0, (Number(opts.mPR) || 0) + prMod);
  const tpfx = talentPsyFx(actor, item, { mode: effMode });
  const psyMatrices = collectActorPsyMatrices(actor, {
    power: item,
    mode: effMode,
    path: effectivePathKey,
    inWebway: Boolean(opts.inWebway),
    eldarCount: Number(opts.eldarCount) || 0,
    useFocus: Boolean(PATH.focusTest),
    disciplineMatch: Boolean(opts.disciplineMatch)
  });
  const effPath = (psyMatrices.bestFocusBoost && PATH.focusTest && !PATH.bestFocus)
    ? { ...PATH, bestFocus: true }
    : PATH;

  let ePR = mPR;
  let pushBonus = 0;
  let eprSuffix = "";
  let phenMod = 0;

  if (effMode === "safe") {
    const isTranscendent = hasElite(actor, /Астропат-Трансцендент/i) && (Number(actor?.system?.corruption?.value) || 0) <= 20;
    const baseSafe = tpfx.restraint ? Math.max(Math.ceil(mPR / 2), mPR - 3) : Math.ceil(mPR / 2);
    ePR = psyMatrices.infiniteCycleSafe
      ? mPR
      : (isTranscendent ? Math.max(1, baseSafe, mPR - 2) : baseSafe);
  } else if (effMode === "normal") {
    ePR = mPR;
    phenMod = NAT.normalPhenMod || 0;
  } else {
    if (NAT.pushBonusType === "roll") {
      if (rolledPushBonus != null) pushBonus = rolledPushBonus;
      else { pushBonus = 0; eprSuffix = `+${NAT.pushFormula || "1d5"}`; }
    } else if (NAT.pushBonusType === "choice") {
      pushBonus = Math.max(1, Math.min(NAT.pushChoiceMax || 4, Number(opts.pushChoice) || 1));
    } else {
      pushBonus = NAT.pushBonus || 0;
    }
    ePR = mPR + pushBonus + (tpfx.pushPR || 0);
    phenMod = NAT.pushPhenType === "flat"
      ? (NAT.pushPhenValue || 0)
      : (NAT.pushPhenValue || 0) * pushBonus;
  }

  ePR += (effPath.ePR || 0) + (tpfx.ePR || 0) + (psyMatrices.eprBonus || 0);
  phenMod += (effPath.phenMod || 0) + (tpfx.phenMod || 0) + (psyMatrices.phenMod || 0);

  const sustainInfo = computeEffectiveSustainPenalty(actor, item, opts);
  if (sustainInfo.woundInReality.active) {
    phenMod += sustainInfo.woundInReality.phenomenaMod;
  }

  if (tpfx.chaosOverwhelm) ePR *= 2;
  const fullEPR = ePR;
  const pushPart = effMode === "push" ? pushBonus + (tpfx.pushPR || 0) : 0;
  const splitOn = toadSplitOn();
  const splitCap = Math.max(0, Math.min(ePR - pushPart, ePR - 1));
  const split = splitOn ? Math.max(0, Math.min(Number(opts.split) || 0, splitCap)) : 0;
  const eprTest = splitOn ? (10 * split + 5 * pushPart) : (5 * ePR);
  let effEPR = ePR - split;

  // Таланты Псайканы Wave 3: Psychic Precision (−2/−4 эPR), Warp Whisper (−X эPR), Signature Powers.
  const precision = computePsychicPrecision(actor, effEPR, opts.precisionTarget || opts.precisionCost || "");
  if (precision.active) effEPR = precision.adjustedEPR;
  const warpWhisper = computeWarpWhisper(actor, effEPR, opts.warpWhisperX || 0, effMode);
  if (warpWhisper.spentPR > 0) effEPR = warpWhisper.adjustedEPR;
  const signaturePower = checkSignaturePower(actor, item);

  const variantIdx = Number.isFinite(opts.variantIdx) ? opts.variantIdx : -1;
  const variant = variantIdx >= 0 ? (sys.variants || [])[variantIdx] : null;
  const variantMod = Number(variant?.testMod) || 0;

  const pathDynMod = PATH.dynamicTestMod ? (actor.system.characteristics?.[PATH.dynamicTestMod]?.bonus ?? 0) : 0;
  const pathBaseTestMod = (PATH.testMod || 0) + pathDynMod;

  const { bonus: nativeSoilBonus, note: nativeSoilNote } = computeNativeSoilBonus(actor, sys, PATH);

  const astroDistObj = ASTRO_DISTANCES.find(d => d.key === opts.astroDist) || null;
  const astroIntObj = ASTRO_INTERFERENCE.find(x => x.key === opts.astroInt) || null;
  const astroTestMod = (astroDistObj?.testMod || 0) + (astroIntObj?.testMod || 0);
  const astroDistMod = (astroDistObj?.distMod || 0) + (astroIntObj?.distMod || 0);

  const powerMod = (Number(sys.testMod) || 0) + (tpfx.testMod || 0);
  const fatKey = cast.key === "psyniscience" ? "per" : (cast.key === "logic" ? "int" : cast.key);
  const fatigueMod = getFatiguePenalty(fatKey);
  const eldarCorPen = isEldar ? -(Math.floor((Number(actor.system.corruption?.value) || 0) / 10) * 10) : 0;

  const drukhariPain = drukhariPsyPainMods(actor);
  const aeldariDisc = computeAeldariDisciplineMods(actor, sys.discipline || "", {
    biome: opts.worldSingerBiome || "none",
    noRunes: Boolean(opts.noEldarRunes),
    noLang: Boolean(opts.noEldarLang)
  });

  // Боевые/фракционные помехи цели (Blunted, Shadow in the Warp, Daemonic Presence) и Эгида Серых Рыцарей.
  const targetActor = opts.targetActor
    || [...(globalThis.game?.user?.targets ?? [])][0]?.actor
    || null;
  const enemyActors = Array.isArray(opts.enemyActors) ? opts.enemyActors : [];
  const ctPsyDef = combatTraitPsyDefenseMods({ targetActor, enemyActors, psykerActor: actor });
  let aegisPenalty = 0;
  if (targetActor && targetActor !== actor) {
    const tArch = resolveArchetypeAndAffiliationPassives(targetActor);
    const rawAegis = Number(tArch?.aegisPsyPenalty) || 0;
    if (rawAegis !== 0) {
      aegisPenalty = -Math.abs(rawAegis);
      ctPsyDef.notes.push(`Эгида Серых Рыцарей: ${aegisPenalty} к психотесту по цели`);
    }
  }
  phenMod += ctPsyDef.phenomenaMod || 0;

  const threshold = cast.val + eprTest + (Number(opts.modifier) || 0) + pathBaseTestMod
    + nativeSoilBonus + astroTestMod + powerMod + variantMod + fatigueMod
    + eldarCorPen + aeldariDisc.totalMod + drukhariPain.manifestBonus
    + (psyMatrices.testMod || 0) + (ctPsyDef.psyTestMod || 0) + aegisPenalty + (Number(extraTestMod) || 0);

  return {
    nature, NAT, PATH: effPath, MODE, effMode, runeDowngraded, sigSub,
    cast, fatKey, prMod, mPR, tpfx, psyMatrices, ctPsyDef, aegisPenalty,
    fullEPR, ePR: effEPR, pushBonus, pushPart, eprSuffix,
    splitOn, split, splitCap, eprTest, phenMod,
    sustainInfo, precision, warpWhisper, signaturePower,
    variant, variantMod, pathDynMod, pathBaseTestMod,
    nativeSoilBonus, nativeSoilNote,
    astroDistObj, astroIntObj, astroTestMod, astroDistMod,
    powerMod, fatigueMod, eldarCorPen, drukhariPain, aeldariDisc,
    threshold
  };
}
