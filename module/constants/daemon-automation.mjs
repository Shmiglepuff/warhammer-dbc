// module/constants/daemon-automation.mjs
// Чистая логика автоматизации механик Демонов (DoomBC Core, стр. 108–110, 393–394; Книга Хаоса):
// Атака Одержимостью (расширенный встречный тест W vs W до 5 СУ), Демоническое Владычество,
// Варп-Нестабильность (1d5 + Провалы и авто-изгнание при < 0 Ран), Поглощение трупов (Вселение),
// Фаза (Incorporeal) и определение демонических черт (Fear / Daemonic Presence / Unnatural W).

const UNNAT_WP_RE = /Unnatural\s+(?:Willpower|WP|W)\b|Сверхъест\.?\s*Сила\s+Воли/i;
const FEAR_RE = /^(?:Fear|Страх)(?![\p{L}\p{N}_])/iu;
const PRESENCE_RE = /Daemonic\s+Presence|Демоническое\s+Присутствие/i;
const POSSESS_RE = /^(?:Possession|Одержимость)(?![\p{L}\p{N}_])/iu;
const PHASE_RE = /^(?:Phase|Фаза)(?![\p{L}\p{N}_])/iu;
const INCORP_RE = /^(?:Incorporeal|Бесплотный|Нематериальный)(?![\p{L}\p{N}_])/iu;

/** Канонические модификаторы призыва и Демонического Владычества (DoomBC Core, стр. 393). */
export const DOMINION_MODIFIERS = Object.freeze([
  Object.freeze({ key: "trueName",    mod:  30, label: "Знает Истинное Имя демона" }),
  Object.freeze({ key: "godMark",     mod:  30, label: "Имеет Метку Бога демона" }),
  Object.freeze({ key: "sharesGoals", mod:  20, label: "Знает и разделяет цели демона" }),
  Object.freeze({ key: "godPatron",   mod:  20, label: "Имеет Покровительство Бога демона" }),
  Object.freeze({ key: "sympathy",    mod:  10, label: "Правило симпатичности / резонанс" }),
  Object.freeze({ key: "sacrifice",   mod:  10, label: "Запитано угодной демону жертвой" }),
  Object.freeze({ key: "artifact",    mod:  10, label: "Имеет артефакт, связанный с демоном" }),
  Object.freeze({ key: "littleInfo",  mod: -10, label: "Очень мало знает о демоне" }),
  Object.freeze({ key: "enemyGod",    mod: -20, label: "Покровительство / метка враждебного Бога" }),
  Object.freeze({ key: "noInfo",      mod: -30, label: "Ничего не знает о демоне" }),
  Object.freeze({ key: "enemySummon", mod: -30, label: "Недавно призывал / подчинял демона враждебного Бога" }),
  Object.freeze({ key: "falseInfo",   mod: -40, label: "Полностью ложные знания о демоне" }),
  Object.freeze({ key: "priorFail",   mod: -40, label: "Уже проваливал призыв / владычество над этим демоном" })
]);

const HIGH_RANKS_FOR_DOMINION = new Set(["herald", "greater", "prince", "lord"]);

function itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  if (Array.isArray(actor.items.contents)) return actor.items.contents;
  return [...actor.items];
}

function parseTraitNumber(item, fallback = 0) {
  const r = Number(item?.system?.rating);
  if (Number.isFinite(r) && r !== 0) return Math.trunc(r);
  const m = String(item?.name || "").match(/\(\s*([+-]?\d+)/);
  if (m) return Math.trunc(Number(m[1]));
  return fallback;
}

/** Есть ли у актора Трейт Unnatural Willpower (нужно для исключения форсированной ничьей в Одержимости, стр. 109). */
export function hasUnnaturalWillpower(actor) {
  if (!actor) return false;
  if ((Number(actor.system?.characteristics?.wp?.supernatural) || 0) > 0) return true;
  for (const it of itemsArray(actor)) {
    if (it?.type !== "trait") continue;
    if (UNNAT_WP_RE.test(String(it.name || ""))) return true;
    if (it.system?.effects?.charBonusStat === "wp" && (Number(it.system?.effects?.charBonusValue) || 0) > 0) return true;
  }
  return false;
}

/** Сводка боевых и ритуальных способностей демона на основе его формы, даров и встроенных черт. */
export function actorDaemonFeatures(actor) {
  const s = actor?.system || {};
  const form = s.form || "trueForm";
  const gifts = Array.isArray(s.gifts) ? s.gifts : [];
  const traits = itemsArray(actor).filter(i => i?.type === "trait");

  let fearRating = 0;
  let presencePenalty = 0;
  let presenceRange = 0;
  let traitPossess = false;
  let traitPhase = false;
  let traitIncorp = false;

  for (const t of traits) {
    const nm = String(t.name || "").trim();
    if (FEAR_RE.test(nm)) {
      fearRating = Math.max(fearRating, Math.max(1, parseTraitNumber(t, 1)));
    }
    if (PRESENCE_RE.test(nm)) {
      const m = nm.match(/\(\s*-?(\d+)\s*(?:\/\s*(\d+))?\s*\)/);
      if (m) {
        presencePenalty = Math.max(presencePenalty, Number(m[1]) || 10);
        presenceRange = Math.max(presenceRange, Number(m[2]) || Number(m[1]) || 10);
      } else {
        const val = Math.abs(parseTraitNumber(t, 10)) || 10;
        presencePenalty = Math.max(presencePenalty, val);
        presenceRange = Math.max(presenceRange, val);
      }
    }
    if (POSSESS_RE.test(nm)) traitPossess = true;
    if (PHASE_RE.test(nm)) traitPhase = true;
    if (INCORP_RE.test(nm)) traitIncorp = true;
  }

  const hasBodySnatcher = gifts.includes("hg_8") && form === "trueForm";
  const phasedFlag = Boolean(
    typeof actor?.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", "phasedIncorporeal")
      : actor?.flags?.["warhammer-dbc"]?.phasedIncorporeal
  );
  const wpVal = Number(s.characteristics?.wp?.total ?? s.characteristics?.wp?.base) || 0;
  const wpBonus = Number(s.characteristics?.wp?.bonus) || Math.floor(wpVal / 10);

  return {
    fearRating,
    presencePenalty,
    presenceRange,
    hasPossession: traitPossess || hasBodySnatcher,
    hasPhase: traitPhase || hasBodySnatcher,
    traitIncorporeal: traitIncorp,
    isPhased: phasedFlag,
    isIncorporeal: traitIncorp || phasedFlag,
    isVessel: form === "vessel",
    isHost: form === "host",
    isTrueForm: form === "trueForm",
    possessionRangeM: Math.max(1, wpBonus)
  };
}

function defaultEvalTest(roll, thr) {
  const r = Number(roll) || 0;
  const t = Number(thr) || 0;
  if (r <= t) {
    return { success: true, deg: Math.floor(t / 10) - Math.floor(r / 10) + 1 };
  }
  return { success: false, deg: Math.floor(r / 10) - Math.floor(t / 10) + 1 };
}

/**
 * Разрешить один раунд расширенной Атаки Одержимостью (W+0 vs W+0 до 5 суммарных Успехов, DoomBC Core стр. 109).
 * Каноническое исключение: если Unnatural W есть у демона, но нет у жертвы — форсированная ничья при проигрыше демона НЕ применяется.
 */
export function resolvePossessionRound({
  daemonRoll,
  daemonThr,
  daemonUnnatW = false,
  targetRoll,
  targetThr,
  targetUnnatW = false,
  daemonWins = 0,
  targetWins = 0,
  evalFn = defaultEvalTest
} = {}) {
  const dRes = evalFn(daemonRoll, daemonThr);
  const tRes = evalFn(targetRoll, targetThr);

  let roundWinner = "draw";
  let delta = 0;

  if (dRes.success && !tRes.success) {
    roundWinner = "daemon";
    delta = Math.max(1, Number(dRes.deg) || 1);
  } else if (!dRes.success && tRes.success) {
    roundWinner = "target";
    delta = Math.max(1, Number(tRes.deg) || 1);
  } else if (dRes.success && tRes.success) {
    const dDeg = Math.max(1, Number(dRes.deg) || 1);
    const tDeg = Math.max(1, Number(tRes.deg) || 1);
    if (dDeg > tDeg) {
      roundWinner = "daemon";
      delta = dDeg - tDeg;
    } else if (tDeg > dDeg) {
      roundWinner = "target";
      delta = tDeg - dDeg;
    }
  }

  // Каноническое правило (стр. 109): Unnatural W атакующего НЕ превращает его проигрыш в ничью!
  const unnatTieIgnored = Boolean(roundWinner === "target" && daemonUnnatW && !targetUnnatW);

  const nextDaemonWins = Math.max(0, Number(daemonWins) || 0) + (roundWinner === "daemon" ? delta : 0);
  const nextTargetWins = Math.max(0, Number(targetWins) || 0) + (roundWinner === "target" ? delta : 0);

  let status = "ongoing";
  if (nextDaemonWins >= 5) status = "possessed";
  else if (nextTargetWins >= 5) status = "repelled";

  return {
    daemonResult: dRes,
    targetResult: tRes,
    roundWinner,
    delta,
    unnatTieIgnored,
    daemonWins: nextDaemonWins,
    targetWins: nextTargetWins,
    status
  };
}

/** Расчёт стабильности/выброса из живого Хоста (DoomBC Core, стр. 393). */
export function computeHostEjectionInfo({ daemonWp = 0, daemonWpB = 0, daemonInfB = 0, hostWp = 0 } = {}) {
  const dWp = Number(daemonWp) || 0;
  const hWp = Number(hostWp) || 0;
  const wb = Number(daemonWpB) || Math.floor(dWp / 10);
  const ib = Number(daemonInfB) || 0;
  if (dWp >= hWp) {
    return { stable: true, ejectFormula: "", ejectMin: 0, incorporealMin: 0 };
  }
  const addend = 2 * wb - ib;
  const sign = addend >= 0 ? `+${addend}` : String(addend);
  return {
    stable: false,
    ejectFormula: `1d10${sign}`,
    ejectAddend: addend,
    ejectMin: 1,
    incorporealMin: Math.max(1, 10 - wb)
  };
}

/**
 * Расчёт урона Варп-Нестабильности (DoomBC Core, стр. 110 & 394):
 * - При отрицательной Завесе Истинная Форма мгновенно изгоняется.
 * - При провале W+0: 1d5 + Провалы (×rating для усиленного рейтинга > 1) непоглощаемого E Dmg.
 * - Если Раны опускаются ниже 0 — мгновенное изгнание в Варп (вместо отрицательных Ран).
 */
export function computeWarpInstabilityResult({
  success = false,
  deg = 0,
  rating = 1,
  d5Roll = 0,
  curWounds = 0,
  veil = 0,
  form = "trueForm"
} = {}) {
  const instantVeilBanish = Number(veil) < 0 && form === "trueForm";
  const cur = Number(curWounds) || 0;
  const mult = Math.max(1, Math.trunc(Number(rating) || 1));
  const fails = Math.max(0, Math.trunc(Number(deg) || 0));

  if (instantVeilBanish) {
    return {
      damage: 0,
      rawNextWounds: 0,
      nextWounds: 0,
      banished: true,
      banishReason: "veil"
    };
  }
  if (success) {
    return {
      damage: 0,
      rawNextWounds: cur,
      nextWounds: Math.max(0, cur),
      banished: false,
      banishReason: ""
    };
  }
  const d5 = Math.max(1, Math.trunc(Number(d5Roll) || 1));
  const damage = d5 + fails * mult;
  const rawNextWounds = cur - damage;
  const banished = rawNextWounds < 0;
  return {
    damage,
    rawNextWounds,
    nextWounds: Math.max(0, rawNextWounds),
    banished,
    banishReason: banished ? "wounds" : ""
  };
}

/**
 * Разрешить тест Демонического Владычества (W+0 vs W+0, DoomBC Core стр. 394).
 * Проверяет автопровал для Герольдов и выше при `daemonInf > masterInf` и бонус уже подчинённого демона.
 */
export function resolveDominionAttempt({
  daemonRank = "lesser",
  daemonInf = 0,
  daemonWp = 0,
  daemonWpB = 0,
  daemonInfB = 0,
  daemonMod = 0,
  masterInf = 0,
  masterWp = 0,
  masterWpB = 0,
  masterMod = 0,
  daemonRoll = 50,
  masterRoll = 50,
  alreadyBound = false,
  alreadyBoundDos = 0,
  evalFn = defaultEvalTest
} = {}) {
  const dInf = Number(daemonInf) || 0;
  const mInf = Number(masterInf) || 0;
  const dWb = Number(daemonWpB) || Math.floor((Number(daemonWp) || 0) / 10);
  const dIb = Number(daemonInfB) || Math.floor(dInf / 10);
  const mWb = Number(masterWpB) || Math.floor((Number(masterWp) || 0) / 10);
  const immunityDays = Math.max(1, dWb + dIb);

  if (HIGH_RANKS_FOR_DOMINION.has(daemonRank) && dInf > mInf) {
    return {
      autoFailed: true,
      winner: "daemon",
      margin: 0,
      controlDays: 0,
      immunityDays,
      daemonThr: Number(daemonWp) || 0,
      masterThr: Number(masterWp) || 0,
      boundBonus: 0,
      reason: `Ранг демона (${daemonRank}) — Герольд или выше, а его Inf (${dInf}) выше Inf ритуалиста (${mInf}): попытка Владычества автоматически проваливается.`
    };
  }

  const boundBonus = alreadyBound ? Math.max(1, Number(alreadyBoundDos) || 1) * 10 : 0;
  const dThr = (Number(daemonWp) || 0) + (Number(daemonMod) || 0) + boundBonus;
  const mThr = (Number(masterWp) || 0) + (Number(masterMod) || 0);
  const dRes = evalFn(daemonRoll, dThr);
  const mRes = evalFn(masterRoll, mThr);

  let winner = "draw";
  let margin = 0;
  if (mRes.success && !dRes.success) {
    winner = "master";
    margin = Math.max(1, Number(mRes.deg) || 1);
  } else if (!mRes.success && dRes.success) {
    winner = "daemon";
    margin = Math.max(1, Number(dRes.deg) || 1);
  } else if (mRes.success && dRes.success) {
    const md = Math.max(1, Number(mRes.deg) || 1);
    const dd = Math.max(1, Number(dRes.deg) || 1);
    if (md > dd) {
      winner = "master";
      margin = md - dd;
    } else if (dd > md) {
      winner = "daemon";
      margin = dd - md;
    }
  }

  return {
    autoFailed: false,
    winner,
    margin,
    controlDays: winner === "master" ? Math.max(1, mWb) : 0,
    immunityDays: winner === "daemon" ? immunityDays : 0,
    daemonThr: dThr,
    masterThr: mThr,
    boundBonus,
    daemonResult: dRes,
    masterResult: mRes,
    reason: ""
  };
}

/** Расчёт лечения при поглощении трупа во Вселении (DoomBC Core, стр. 393). */
export function computeVesselFeastHeal({ curWounds = 0, maxWounds = 1, corpseMaxWounds = 0 } = {}) {
  const cur = Math.max(0, Math.trunc(Number(curWounds) || 0));
  const max = Math.max(1, Math.trunc(Number(maxWounds) || 1));
  const corpse = Math.max(0, Math.trunc(Number(corpseMaxWounds) || 0));
  const missing = Math.max(0, max - cur);
  const healed = Math.min(missing, corpse);
  return { healed, nextWounds: cur + healed, full: (cur + healed) >= max };
}
