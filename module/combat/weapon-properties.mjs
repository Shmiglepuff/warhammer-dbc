// module/combat/weapon-properties.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  ДВИЖОК АВТОМАТИЗАЦИИ ОСОБЫХ СВОЙСТВ ОРУЖИЯ
//  Читает system.weaponProps[] оружия, сопоставляет с реестром WEAPON_PROPERTIES
//  и предоставляет помощники для диалога атаки, броска, урона и защиты.
// ─────────────────────────────────────────────────────────────────────────────

import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { esc } from "../helpers/html.mjs";

/** Дополнительные попадания по Орде (стр. 54), общие для всех карточек атак. */
export function extraHordeHits(wProps, wp, sys) {
  const blastEntry = wProps.find(p => p.key === "blast");
  const blastRaw = blastEntry?.ratingText ?? blastEntry?.rating ?? 0;
  const blastHordeHits = Number.isFinite(Number(blastRaw))
    ? Math.max(0, Number(blastRaw))
    : (/rng\s*\/\s*5\s*\+\s*1/i.test(String(blastRaw)) ? Math.floor((Number(sys.range) || 0) / 5) + 1 : 0);
  return blastHordeHits
    + (wProps.some(p => p.key === "flame") ? 1 : 0)
    + (wp.powerField ? 1 : 0)
    + (wp.spray ? Math.floor((Number(sys.range) || 0) / 5) : 0);
}

/** Разрешает массив записей {key,rating,rating2} в список с .def из реестра. */
export function resolveWeaponPropsList(list) {
  return (list ?? [])
    .map(p => ({ ...p, def: WEAPON_PROPERTIES[p.key] }))
    .filter(p => p.def);
}

/** Разрешает system.weaponProps[] оружия (без учёта модификаций). */
export function resolveWeaponProps(item) {
  return resolveWeaponPropsList(item?.system?.weaponProps);
}

export function findProp(props, key) {
  return props.find(p => p.key === key) || null;
}

export function hasProp(props, key) {
  return props.some(p => p.key === key);
}

/**
 * Сворачивает все директивы auto.* свойств в один плоский объект,
 * который потребляют диалог атаки и бросок.
 */
export function aggregateAuto(props) {
  const a = {
    attackMod: 0, noAim: false, noCalledShot: false, calledShotMod: 0,
    accurate: false, tearing: false, provenRating: 0, extremeThreshold: 10,
    razorSharp: false, meltaShort: false, mightySB: false, containedSB: false,
    fellingRating: 0, primitive: false, flexible: false, defensive: false,
    powerField: false, reinforced: false, reliabilityScore: 0, recharge: false,
    extraHits: null, storm: false, twinLinked: false, quad: false, multiStrike: false,
    multiStrikeRating: 0, ammoMult: 1, scatter: false, resonant: false,
    maximal: false, ignoreShield: false, lance: false, taintedCorB: false,
    spray: false, forcePR: false, deflagrate: false, deflagrateRating: 0,
    warpSoak: false, sanctified: false, ignoreHandShield: false, stormRating: 0,
    // Свойства, автоматизированные позже (стр. 166-170): раньше были только
    // текстовыми напоминаниями и на расчёты не влияли.
    ordnance: false, otherAttacksMod: 0, doubleDamageRoll: false,
    devastatingRating: 0, wreckerRating: 0, hefty: false, heftyType: "",
    recoilRating: 0, drawMin: 0, drawMax: 0, carbine: false, antiAir: false, gyroStabilized: false,
    independent: false, wrist: false, crunch: false, cheapShot: false,
    smokeRating: 0, lingerRating: 0, lingerDrift: 0, revolver: false,
    combi: false, cognis: false, arcing: false, arcRating: 0, arcDamage: 0,
    shrinkTemplate: 0, difficultTerrain: 0,
    // Wave 4A: Corrosive (X), Crippling (X), Piercing
    corrosive: false, corrosiveRating: 0, corrosiveFormula: "",
    crippling: false, cripplingRating: 0,
    piercing: false, piercingRating: 0,
    // Демонические свойства (Книга Хаоса)
    dreamingRating: 0, baneRating: 0, challengeRating: 0, changeRating: 0,
    // Эльдарские свойства (Азуриане / Друкхари)
    eldarAccurate: false, eldarPrecise: false, eldarRazorSharp: false,
    duelingWeapon: false, impulse: false, monofilamentRating: 0,
    prismaRating: 0, stepByStep: false, throughShot: false,
    vibroRating: 0, distortionRating: 0, aspect: false, witchsEdge: false,
    // 11 Свойств Некронов (Liber Aeternum) + Вечность
    gaussRating: 0, hyperphase: false, enmiticRating: 0, synaptic: false,
    transdimensional: false, noctilithRating: 0, entropicRating: 0,
    antiArmourRating: 0, quantumLock: false, solarFlare: false,
    voidSever: false, eternity: false
  };

  for (const p of props) {
    const au = (p.def || WEAPON_PROPERTIES[p.key])?.auto;
    if (!au) continue;
    const r = Number.isFinite(Number(p.rating)) ? Number(p.rating) : 0;
    const r2 = Number.isFinite(Number(p.rating2)) ? Number(p.rating2) : 0;

    if (au.attackMod)     a.attackMod += au.attackMod;
    if (au.noAim)         a.noAim = true;
    if (au.noCalledShot)  a.noCalledShot = true;
    if (au.calledShotMod) a.calledShotMod += au.calledShotMod;
    if (au.accurate)      a.accurate = true;
    if (au.tearing)       a.tearing = true;
    if (au.proven)        a.provenRating = Math.max(a.provenRating, r);
    if (au.extreme)       a.extremeThreshold = Math.min(a.extremeThreshold, r || 10);
    if (au.razorSharp)    a.razorSharp = true;
    if (au.meltaShort)    a.meltaShort = true;
    if (au.mightySB)      a.mightySB = true;
    if (au.containedSB)   a.containedSB = true;
    if (au.felling)       a.fellingRating += r;
    if (au.primitive)     a.primitive = true;
    if (au.flexible)      a.flexible = true;
    if (au.defensive)     a.defensive = true;
    if (au.powerField)    a.powerField = true;
    if (au.reinforced)    a.reinforced = true;
    if (typeof au.reliability === "number") a.reliabilityScore += au.reliability;
    if (au.recharge)      a.recharge = true;
    if (au.extraHits) {
      a.extraHits = au.extraHits;
      if (au.extraHits === "multiStrike") { a.multiStrike = true; a.multiStrikeRating = Math.max(a.multiStrikeRating, r); }
      if (au.extraHits === "twinLinked")  a.twinLinked = true;
      if (au.extraHits === "quad")        { a.quad = true; a.twinLinked = true; }
      // Шторм (X): ×X попаданий и ×X расход ТОЛЬКО на очередях (учитывается в hit-roll.mjs, не на одиночных).
      if (au.extraHits === "storm") { a.storm = true; a.stormRating = Math.max(a.stormRating, r || 2); }
    }
    if (p.key === "quad") { a.quad = true; a.twinLinked = true; }
    if (au.ammoMult === null)            a.ammoMult *= Math.max(1, r || 1);
    else if (typeof au.ammoMult === "number") a.ammoMult *= au.ammoMult;
    if (au.scatter)       a.scatter = true;
    if (au.maximal)       a.maximal = true;
    if (au.ignoreShield)  a.ignoreShield = true;
    if (au.ignoreHandShield) a.ignoreHandShield = true;
    if (au.lance)         a.lance = true;
    if (au.taintedCorB)   a.taintedCorB = true;
    if (au.spray)         a.spray = true;
    if (au.forcePR)       a.forcePR = true;
    if (au.deflagrate) { a.deflagrate = true; a.deflagrateRating = Math.max(a.deflagrateRating, r); }
    if (au.warpSoak)      a.warpSoak = true;
    if (au.sanctified)    a.sanctified = true;
    if (au.resonant)      a.resonant = true;
    // ── Свойства с числовыми/флаговыми эффектами (стр. 166-170) ──
    if (au.ordnance)         a.ordnance = true;
    if (au.otherAttacksMod)  a.otherAttacksMod += au.otherAttacksMod;
    if (au.doubleDamageRoll) a.doubleDamageRoll = true;
    if (au.devastating !== undefined) a.devastatingRating = Math.max(a.devastatingRating, r);
    if (au.wrecker !== undefined)     a.wreckerRating    = Math.max(a.wreckerRating, r);
    if (au.recoil !== undefined)      a.recoilRating     = Math.max(a.recoilRating, r);
    if (au.draw !== undefined || p.key === "draw") {
      const rawR1 = String(p.rating ?? "").trim();
      const dashM = rawR1.match(/^(\d+)\s*[-–—]\s*(\d+|∞|inf\w*)$/i);
      const dMin = dashM ? Number(dashM[1]) : r;
      const rawR2 = dashM ? dashM[2] : String(p.rating2Text ?? p.rating2 ?? "").trim();
      if (Number.isFinite(dMin) && dMin > 0) a.drawMin = Math.max(a.drawMin, dMin);
      if (rawR2 === "∞" || /^inf/i.test(rawR2)) a.drawMax = Infinity;
      else if (a.drawMax !== Infinity) {
        const dMax = Number(rawR2) || r2 || dMin;
        if (Number.isFinite(dMax) && dMax > 0) a.drawMax = Math.max(a.drawMax, dMax);
      }
    }
    if (au.smoke !== undefined)       a.smokeRating      = Math.max(a.smokeRating, r);
    if (au.linger !== undefined) {
      a.lingerRating = Math.max(a.lingerRating, r);
      a.lingerDrift  = Math.max(a.lingerDrift, r2);
    }
    if (au.arc !== undefined) {
      a.arcRating = Math.max(a.arcRating, r);
      const arcTxt = (typeof p.rating2Text === "string" && p.rating2Text.trim())
        ? p.rating2Text.trim()
        : (typeof p.rating2 === "string" && p.rating2.trim() ? p.rating2.trim() : "");
      if (arcTxt) a.arcDamage = arcTxt;
      else if (typeof a.arcDamage !== "string") a.arcDamage = Math.max(Number(a.arcDamage) || 0, r2);
    }
    if (au.hefty) { a.hefty = true; if (typeof au.hefty === "string") a.heftyType = au.hefty; }
    if (au.carbine)        a.carbine = true;
    if (au.antiAir)        a.antiAir = true;
    if (au.gyroStabilized) a.gyroStabilized = true;
    if (au.independent)    a.independent = true;
    if (au.wrist)          a.wrist = true;
    if (au.crunch)         a.crunch = true;
    if (au.cheapShot)      a.cheapShot = true;
    if (au.revolver)       a.revolver = true;
    if (au.combi)          a.combi = true;
    if (au.cognis)         a.cognis = true;
    if (au.arcing)         a.arcing = true;
    if (au.shrinkTemplate) a.shrinkTemplate = Math.max(a.shrinkTemplate, au.shrinkTemplate);
    if (au.difficultTerrain) a.difficultTerrain = Math.min(a.difficultTerrain, au.difficultTerrain);
    // ── Wave 4A: Corrosive (X), Crippling (X), Piercing ──
    if (p.key === "corrosive" || au.corrosive || au.targetEffect?.kind === "corrosive") {
      a.corrosive = true;
      const rawCorr = String(p.ratingText ?? p.rating ?? "").trim();
      if (r > 0) a.corrosiveRating = Math.max(a.corrosiveRating, r);
      else if (/^\d+\s*d\s*\d+(?:\s*[+-]\s*\d+)?$/i.test(rawCorr)) a.corrosiveFormula = rawCorr;
    }
    if (p.key === "crippling" || au.crippling || au.targetEffect?.kind === "crippling") {
      a.crippling = true;
      if (r > 0) a.cripplingRating = Math.max(a.cripplingRating, r);
    }
    if (p.key === "piercing" || au.piercing || au.targetEffect?.kind === "piercing") {
      a.piercing = true;
      a.piercingRating = Math.max(a.piercingRating, r > 0 ? r : 1);
    }
    // ── Демонические свойства (Книга Хаоса) ──
    if (au.dreaming)  a.dreamingRating  = Math.max(a.dreamingRating, r);
    if (au.bane)      a.baneRating      = Math.max(a.baneRating, r);
    if (au.challenge) a.challengeRating = Math.max(a.challengeRating, r);
    if (au.change)    a.changeRating    = Math.max(a.changeRating, r);
    // ── Эльдарские свойства (Азуриане / Друкхари) ──
    if (au.eldarAccurate)   a.eldarAccurate = true;
    if (au.eldarPrecise)    a.eldarPrecise = true;
    if (au.eldarRazorSharp) a.eldarRazorSharp = true;
    if (au.duelingWeapon)   a.duelingWeapon = true;
    if (au.impulse)         a.impulse = true;
    if (au.monofilament)    a.monofilamentRating = Math.max(a.monofilamentRating, r);
    if (au.prisma)          a.prismaRating = Math.max(a.prismaRating, r);
    if (au.stepByStep)      a.stepByStep = true;
    if (au.throughShot)     a.throughShot = true;
    if (au.vibro)           a.vibroRating = Math.max(a.vibroRating, r);
    if (au.distortion)      { a.distortionRating = Math.max(a.distortionRating, r); a.ignoreShield = true; }
    if (au.aspect)          a.aspect = true;
    if (au.witchsEdge)      a.witchsEdge = true;
    // ── Свойства Некронов (Liber Aeternum) ──
    if (au.gauss)            a.gaussRating = Math.max(a.gaussRating, r);
    if (au.hyperphase)       a.hyperphase = true;
    if (au.enmitic)          a.enmiticRating = Math.max(a.enmiticRating, r);
    if (au.synaptic)        { a.synaptic = true; a.synapticRating = Math.max(a.synapticRating || 1, r); }
    if (au.transdimensional) a.transdimensional = true;
    if (au.noctilith)        a.noctilithRating = Math.max(a.noctilithRating, r);
    if (au.entropic)         a.entropicRating = Math.max(a.entropicRating, r);
    if (au.antiArmour)       a.antiArmourRating = Math.max(a.antiArmourRating, r);
    if (au.quantumLock)      { a.quantumLock = true; a.quantumLockRating = Math.max(a.quantumLockRating || 1, r); }
    if (au.solarFlare)       { a.solarFlare = true; a.solarFlareRating = Math.max(a.solarFlareRating || 1, r); }
    if (au.voidSever)        a.voidSever = true;
    if (au.eternity)         { a.eternity = true; a.ignoreShield = true; }
  }
  // Hefty/Ogrynized снимают Primitive независимо от порядка перечисления свойств.
  if (a.hefty) a.primitive = false;
  return a;
}

/**
 * Преобразует формулу урона с учётом Рвущего и Проверенного.
 * Tearing  → объединяет положительные кубы той же гранности, +extra куб(а), оставить наибольшие N (khN).
 * Proven X → каждый куб урона в формуле не ниже X (minX).
 * Mighty/Contained обрабатываются вызывающей стороной (изменение S.b).
 */
export function applyDamageDiceMods(formula, auto) {
  let f = String(formula || "");
  const distReroll = (Number(auto?.distortionRating) || 0) > 0;
  if (!auto?.tearing && !(auto?.provenRating > 0) && !distReroll) return f;
  const firstMatch = f.match(/(\d+)d(\d+)(?![a-z])/i);
  if (!firstMatch) return f;

  const primaryFaces = parseInt(firstMatch[2], 10);
  const proven = Number(auto.provenRating) || 0;
  const tearing = Boolean(auto.tearing);
  const extra = tearing ? Math.max(1, Number(auto.tearingExtra) || 1) : 0;   // Flesh Render: +2
  const distMod = distReroll ? "r1" : "";

  let mergedN = parseInt(firstMatch[1], 10);
  let seenFirst = false;
  f = f.replace(/([+-]\s*)?(\d+)d(\d+)(?![a-z])/gi, (_match, sign, nStr, facesStr) => {
    const n = parseInt(nStr, 10);
    const faces = parseInt(facesStr, 10);
    if (!seenFirst) {
      seenFirst = true;
      return `${sign || ""}__PRIMARY_DIE__`;
    }
    const trimmedSign = String(sign || "").trim();
    if (faces === primaryFaces && trimmedSign === "+") {
      mergedN += n;
      return "";
    }
    const provMod = proven > 0 ? `min${Math.min(proven, faces)}` : "";
    return `${sign || ""}${n}d${faces}${distMod}${provMod}`;
  });

  const dice = mergedN + extra;
  let primaryTerm = `${dice}d${primaryFaces}`;
  if (distReroll) primaryTerm += "r1";
  if (proven > 0) primaryTerm += `min${Math.min(proven, primaryFaces)}`;
  if (tearing)    primaryTerm += `kh${mergedN}`;

  return f.replace("__PRIMARY_DIE__", primaryTerm).replace(/\s{2,}/g, " ").trim();
}

/** Порог заклинивания по числовой Надёжности. null → клина нет. */
export function jamThreshold(auto) {
  const s = auto.reliabilityScore || 0;
  if (s >=  2) return null;   // Очень надёжное — никогда
  if (s ===  1) return 100;   // Надёжное — только 100
  if (s ===  0) return 96;    // обычное (Надёжность 0) — Критический Провал 96+ (стр. 35)
  if (s === -1) return 91;    // Ненадёжное — 91+
  return 81;                  // Очень ненадёжное и хуже — 81+
}

// ─── Отображение в чате ───────────────────────────────────────────────────────

/** Подставляет рейтинги X/Y в текст напоминания (с экранированием). */
function fillRating(text, p) {
  let t = String(text || "");
  if (p.def.rating)  t = t.replace(/\bX\b/g, esc(p.ratingText || (p.rating ?? 0)));
  if (p.def.rating2) t = t.replace(/\bY\b/g, esc(p.rating2Text || (p.rating2 ?? 0)));
  return t;
}

/** Блок «Свойства оружия» для сообщения о броске. */
export function buildPropertyChatBlock(props) {
  if (!props.length) return "";
  const lines = props.map(p => {
    const txt = fillRating(p.def.reminder || p.def.label, p);
    return `<div class="roll-wprop">${txt}</div>`;
  }).join("");
  // Свёрнуто по умолчанию: напоминалки по свойствам занимают половину карточки,
  // а нужны не каждый бросок. В заголовке — перечень свойств одной строкой.
  const names = props.map(p => fillRating(p.def.label, p)).join(", ");
  return `
    <details class="roll-collapsible roll-note-collapsible">
      <summary class="roll-section-head"><span class="roll-sum-title">Свойства оружия</span><span class="roll-sum-hint">${names}</span></summary>
      ${lines}
    </details>`;
}

// ─── Эффекты на цель (кнопки в чате) ───────────────────────────────────────────

/**
 * Кнопки «Применить эффект к цели» для свойств с auto.targetEffect.
 * onlyUnsoaked=true означает, что был непоглощённый урон (для Toxic/Rad).
 * Возвращает HTML или "".
 */
export function buildTargetEffectButtons(props, { hit, netDamageKnown = false, hadUnsoaked = false } = {}) {
  if (!hit) return "";
  const btns = [];

  for (const p of props) {
    const te = p.def.auto?.targetEffect;
    if (!te) continue;

    const r       = Number.isFinite(Number(p.rating)) ? Number(p.rating) : 0;
    const testMod = (te.testMod ?? 0) + (te.testPerRating ? te.testPerRating * r : 0);

    // Особые «зональные» эффекты без per-target теста — выводим как заметку
    const INTERACTIVE_KINDS = new Set(["grav", "bane", "challenge", "monofilament", "vibro", "distortion", "haywire", "rad"]);
    if (te.kind && !INTERACTIVE_KINDS.has(te.kind)) {
      btns.push(`<div class="roll-wprop-note">${fillRating(p.def.reminder || p.def.label, p)}</div>`);
      continue;
    }
    if (!te.condition && !INTERACTIVE_KINDS.has(te.kind)) continue;

    // Эффекты «при непоглощённом уроне» показываем кнопку только если урон прошёл
    if (te.onUnsoaked && netDamageKnown && !hadUnsoaked) continue;

    const effRating  = p.ratingText || (p.rating ?? "");
    const effRating2 = p.rating2Text || (p.rating2 ?? "");
    const data = [
      `data-wp-key="${esc(p.key)}"`,
      `data-wp-label="${esc(p.def.label)}"`,
      `data-wp-kind="${esc(te.kind ?? "")}"`,
      `data-wp-rating="${esc(effRating)}"`,
      `data-wp-rating2="${esc(effRating2)}"`,
      `data-wp-condition="${esc(te.condition ?? "")}"`,
      `data-wp-test-char="${esc(te.testChar ?? "")}"`,
      `data-wp-test-mod="${testMod}"`,
      `data-wp-level-per-dop="${te.levelPerDoP ? 1 : 0}"`,
      `data-wp-odd-dop="${te.oddDoP ? 1 : 0}"`,
      `data-wp-rounds="${te.rounds ? 1 : 0}"`,
      `data-wp-fixed-rounds="${te.fixedRounds ?? 0}"`,
      `data-wp-damage="${esc(te.damageFromRating ? (effRating || "") : (te.damage ?? ""))}"`
    ].join(" ");

    const testStr = te.testChar
      ? ` (тест ${te.testChar.toUpperCase()}${testMod >= 0 ? "+" : ""}${testMod})`
      : "";
    btns.push(
      `<button class="wh-wprop-apply-btn" type="button" ${data}>
        ${p.def.label}${testStr}
      </button>`
    );
  }

  if (!btns.length) return "";
  return `
    <div class="roll-wprop-effects">
      <div class="roll-section-head">Эффекты свойств <span class="roll-head-hint">— выберите токен цели</span></div>
      ${btns.join("")}
    </div>`;
}

// Состояние → поле уровня/раундов в system.conditions
export const CONDITION_LEVEL_FIELD = {
  stunned:        "stunnedRounds",
  blinded:        "blindedRounds",
  burning:        "burningLevel",
  radiation:      "radiationLevel",
  bleeding:       "bleedingLevel",
  fatigued:       "fatiguedLevel",
  haemorrhaging:  "haemorrhagingLevel"
  // poisoned, pinned, hallucinogenic, prone — без уровня (булевы)
};
