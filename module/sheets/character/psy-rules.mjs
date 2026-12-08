// module/sheets/character/psy-rules.mjs
// Чистые правила и единый расчёт порога/эPR манифестации психосил (общий для предпросмотра и броска).

import { CHARACTERISTICS, SKILL_RANKS } from "../../constants/characteristics.mjs";
import { PSY_DISCIPLINES } from "../../constants/disciplines.mjs";
import { ASTRO_DISTANCES, ASTRO_INTERFERENCE, PSY_MODES, PSY_NATURES, PSY_PATHS } from "../../constants/psyker.mjs";
import { AELDARI_RACES, ANCIENT_MASTERY_RACES } from "../../constants/races.mjs";
import { talentPsyFx } from "../../constants/talent-mechanics.mjs";
import { toadSplitOn } from "../../helpers/toad-rules.mjs";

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

/** Проверка допустимости манифестации при тPR ≤ 0 (Книга Аэльдари #2853). */
export function checkPsySustainAllowance(actor) {
  const psy = actor?.system?.psyker || {};
  const isEldar = isAncientMasteryCaster(actor);
  const baseRating = Math.max(0, Number(psy.rating) || 0);
  const sustain = Math.max(0, Number(psy.sustain) || 0);
  const currentRating = psy.currentRating !== undefined && psy.currentRating !== null
    ? Number(psy.currentRating)
    : (isEldar ? (baseRating - sustain) : Math.max(0, baseRating - sustain));
  const negativeSustain = isEldar && currentRating < 0;
  if (!isEldar && currentRating <= 0) {
    return {
      allowed: false,
      isEldar: false,
      baseRating,
      currentRating,
      negativeSustain: false,
      warning: `тPR равен 0 (все ${sustain} PR уходят на поддержание).`
    };
  }
  return {
    allowed: true,
    isEldar,
    baseRating,
    currentRating,
    negativeSustain,
    warning: (isEldar && currentRating <= 0)
      ? `тPR ${currentRating} ≤ 0 (Древнее Мастерство): тPR < 0 — 1 непоглощаемый E/ход до 0 Ран (затем принудительное развеивание).`
      : ""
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
  const PATH = PSY_PATHS[opts.path] || PSY_PATHS[""];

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

  let ePR = mPR;
  let pushBonus = 0;
  let eprSuffix = "";
  let phenMod = 0;

  if (effMode === "safe") {
    ePR = tpfx.restraint ? Math.max(Math.ceil(mPR / 2), mPR - 3) : Math.ceil(mPR / 2);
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

  ePR += (PATH.ePR || 0) + (tpfx.ePR || 0);
  phenMod += (PATH.phenMod || 0) + (tpfx.phenMod || 0);

  const fullEPR = ePR;
  const pushPart = effMode === "push" ? pushBonus + (tpfx.pushPR || 0) : 0;
  const splitOn = toadSplitOn();
  const splitCap = Math.max(0, Math.min(ePR - pushPart, ePR - 1));
  const split = splitOn ? Math.max(0, Math.min(Number(opts.split) || 0, splitCap)) : 0;
  const eprTest = splitOn ? (10 * split + 5 * pushPart) : (5 * ePR);
  const effEPR = ePR - split;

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

  const threshold = cast.val + eprTest + (Number(opts.modifier) || 0) + pathBaseTestMod
    + nativeSoilBonus + astroTestMod + powerMod + variantMod + fatigueMod
    + eldarCorPen + aeldariDisc.totalMod + drukhariPain.manifestBonus + (Number(extraTestMod) || 0);

  return {
    nature, NAT, PATH, MODE, effMode, runeDowngraded,
    cast, fatKey, prMod, mPR, tpfx,
    fullEPR, ePR: effEPR, pushBonus, pushPart, eprSuffix,
    splitOn, split, splitCap, eprTest, phenMod,
    variant, variantMod, pathDynMod, pathBaseTestMod,
    nativeSoilBonus, nativeSoilNote,
    astroDistObj, astroIntObj, astroTestMod, astroDistMod,
    powerMod, fatigueMod, eldarCorPen, drukhariPain, aeldariDisc,
    threshold
  };
}
