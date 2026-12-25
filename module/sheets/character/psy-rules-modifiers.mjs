// module/sheets/character/psy-rules-modifiers.mjs
// Модификаторы псайканы: Древнее Мастерство и дисциплины Аэльдари/Друкхари,
// таланты Wave 3 (Unburdened, Wound In Reality, Psychic Resurgence, Precision,
// Warp Whisper, Signature Powers) и расчёт штрафа поддержания.

import { SKILL_RANKS } from "../../constants/characteristics.mjs";
import { PSY_DISCIPLINES } from "../../constants/disciplines.mjs";
import { AELDARI_RACES, ANCIENT_MASTERY_RACES } from "../../constants/races.mjs";

/** Варианты биома для дисциплины «Мировой Певец» (Ответвления #3572–3573). */
export const WORLD_SINGER_BIOMES = Object.freeze([
  { key: "none",   mod: 0,  losesIndirect: true,  label: "Нет / без природы (+0, теряет «Непрямое»)" },
  { key: "flora",  mod: 5,  losesIndirect: false, label: "Флора / фауна (+5)" },
  { key: "dense",  mod: 10, losesIndirect: false, label: "Густой лес / джунгли / живая пустыня (+10)" },
  { key: "maiden", mod: 15, losesIndirect: false, label: "Мир-Ведьма / Девы / Экзодитов / Мир-Корабль (+15)" }
]);

export const RUNE_FORBIDDEN_DISCIPLINES = new Set([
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
