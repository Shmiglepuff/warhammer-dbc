// module/apps/downtime/engine.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чистый движок Межсессионки и Варп-перелёта (Warhammer DBC).
//  100% тестируется в Node без DOM/Foundry. Экранирует весь HTML через esc().
// ════════════════════════════════════════════════════════════════════════════

import { esc } from "../../helpers/html.mjs";
import { applyFastLearnerXp } from "../../constants/fast-learner.mjs";

export const DOWNTIME_ACTIVITIES = Object.freeze({
  craft: Object.freeze({
    key: "craft",
    label: "Мастерская и крафт",
    short: "Крафт",
    icon: "fa-solid fa-hammer",
    desc: "Смены сборки, модификации или исследования чертежей в Мастерской.",
    daysPerShift: 1,
    actorScope: "character"
  }),
  biolab: Object.freeze({
    key: "biolab",
    label: "Биолаборатория",
    short: "Биолаб",
    icon: "fa-solid fa-flask-vial",
    desc: "Выращивание биоимплантов, стимов и химер в ферментных чанах.",
    daysPerShift: 3,
    actorScope: "character"
  }),
  medicae: Object.freeze({
    key: "medicae",
    label: "Медике и лазарет",
    short: "Медике",
    icon: "fa-solid fa-kit-medical",
    desc: "Восстановление ран, снятие усталости и реабилитация критических травм.",
    daysPerShift: 1,
    actorScope: "character"
  }),
  training: Object.freeze({
    key: "training",
    label: "Тренировка и учёба",
    short: "Учёба",
    icon: "fa-solid fa-book-open",
    desc: "Строевая, стрелковая и академическая практика с учётом Fast Learner.",
    daysPerShift: 2,
    actorScope: "character"
  }),
  repair: Object.freeze({
    key: "repair",
    label: "Ремонт и техобслуживание",
    short: "Ремонт",
    icon: "fa-solid fa-wrench",
    desc: "Восстановление корпуса корабля (HI), экипажа (CP), морали, техники и брони.",
    daysPerShift: 1,
    actorScope: "any"
  }),
  campaign: Object.freeze({
    key: "campaign",
    label: "Дело и разведка",
    short: "Разведка",
    icon: "fa-solid fa-magnifying-glass",
    desc: "Продвижение дел Инквизиции, залегание на дно и сбор агентурных улик.",
    daysPerShift: 2,
    actorScope: "character"
  }),
  retinue: Object.freeze({
    key: "retinue",
    label: "Поручение свите",
    short: "Свита",
    icon: "fa-solid fa-users-gear",
    desc: "Автономное задание для союзников и ячеек свиты с опорой на лояльность и силу.",
    daysPerShift: 3,
    actorScope: "any"
  })
});

export const DOWNTIME_ACTIVITY_LIST = Object.freeze(Object.values(DOWNTIME_ACTIVITIES));

export const WARP_SEVERITY_META = Object.freeze({
  calm:   Object.freeze({ key: "calm",   label: "Штиль",   rank: 0, icon: "fa-solid fa-compass" }),
  omen:   Object.freeze({ key: "omen",   label: "Знамение", rank: 1, icon: "fa-solid fa-eye" }),
  hazard: Object.freeze({ key: "hazard", label: "Угроза",  rank: 2, icon: "fa-solid fa-bolt" }),
  breach: Object.freeze({ key: "breach", label: "Прорыв",  rank: 3, icon: "fa-solid fa-skull" })
});

export const WARP_TRANSIT_EVENTS = Object.freeze([
  // ── calm ───────────────────────────────────────────────────────────────────
  Object.freeze({
    id: "calm_astronomican",
    title: "Ясный луч Астрономикона",
    severity: "calm",
    summary: "Свет Терры пробивает эмпиреи без искажений — экипаж воодушевлён.",
    effects: Object.freeze({ hullDelta: 0, moraleDelta: 3, crewDelta: 0, corruptionDelta: 0, delayDays: -1, suppliesDelta: 0 }),
    narrative: "Навигатор держит прямую борозду; вахты проходят спокойно, без единого сбоя поля Геллера."
  }),
  Object.freeze({
    id: "calm_tailwind",
    title: "Попутное эфирное течение",
    severity: "calm",
    summary: "Судно подхватывает ровный поток Имматериума и сокращает переход.",
    effects: Object.freeze({ hullDelta: 0, moraleDelta: 2, crewDelta: 0, corruptionDelta: 0, delayDays: -2, suppliesDelta: 0 }),
    narrative: "Машинные духи варп-двигателя поют в унисон; расчётное время выхода сокращается."
  }),
  Object.freeze({
    id: "calm_stillness",
    title: "Безмолвная вахта",
    severity: "calm",
    summary: "Пустота за иллюминаторами неподвижна; экипаж восстанавливает силы.",
    effects: Object.freeze({ hullDelta: 0, moraleDelta: 1, crewDelta: 0, corruptionDelta: 0, delayDays: 0, suppliesDelta: 0 }),
    narrative: "Лишь мерный гул генераторов Геллера напоминает, что за обшивкой кипит Варп."
  }),
  Object.freeze({
    id: "calm_litanies",
    title: "Хор литаний и порядок на палубах",
    severity: "calm",
    summary: "Молебны капелланов и техножрецов укрепляют дух команды.",
    effects: Object.freeze({ hullDelta: 0, moraleDelta: 4, crewDelta: 0, corruptionDelta: 0, delayDays: 0, suppliesDelta: 0 }),
    narrative: "Аромат освящённого ладана и прометиума рассеивает гнетущую тишину нижних трюмов."
  }),

  // ── omen ───────────────────────────────────────────────────────────────────
  Object.freeze({
    id: "omen_nightmares",
    title: "Кошмары на жилых палубах",
    severity: "omen",
    summary: "Сотни матросов видят один и тот же сон о горящем небе и голосах.",
    effects: Object.freeze({ hullDelta: 0, moraleDelta: -3, crewDelta: 0, corruptionDelta: 0, delayDays: 0, suppliesDelta: 0 }),
    narrative: "Офицеры усиливают патрули в кубриках; медикарии раздают успокоительные стимы."
  }),
  Object.freeze({
    id: "omen_vox_ghosts",
    title: "Эхо вокс-призраков",
    severity: "omen",
    summary: "Внутренняя связь транслирует обрывки криков погибших кораблей.",
    effects: Object.freeze({ hullDelta: 0, moraleDelta: -2, crewDelta: 0, corruptionDelta: 1, delayDays: 0, suppliesDelta: 0 }),
    narrative: "Технопровидцы окуривают вокс-станции и перезапускают контуры бинарного кода."
  }),
  Object.freeze({
    id: "omen_chrono_drift",
    title: "Рассинхрон хронометров",
    severity: "omen",
    summary: "Корабельные часы отстают и забегают вперёд на целые сутки.",
    effects: Object.freeze({ hullDelta: 0, moraleDelta: -2, crewDelta: 0, corruptionDelta: 0, delayDays: 2, suppliesDelta: 0 }),
    narrative: "Вахтенный журнал расходится с показаниями астропата — переход затягивается."
  }),
  Object.freeze({
    id: "omen_weeping_bulkheads",
    title: "Плачущие переборки",
    severity: "omen",
    summary: "На холодной стали выступает ржавый иней и солёный конденсат.",
    effects: Object.freeze({ hullDelta: 0, moraleDelta: -4, crewDelta: -1, corruptionDelta: 1, delayDays: 0, suppliesDelta: 0 }),
    narrative: "Несколько матросов сходят с ума на ночной вахте и попадают в карцер."
  }),

  // ── hazard ─────────────────────────────────────────────────────────────────
  Object.freeze({
    id: "hazard_squall",
    title: "Эфирный шквал",
    severity: "hazard",
    summary: "Удар варп-волны сотрясает шпангоуты и перегружает рулевые сопла.",
    effects: Object.freeze({ hullDelta: -3, moraleDelta: -5, crewDelta: -2, corruptionDelta: 0, delayDays: 3, suppliesDelta: 0 }),
    narrative: "Аварийные партии наглухо задраивают отсеки; скрежет переборок слышен даже на мостике."
  }),
  Object.freeze({
    id: "hazard_geller_flicker",
    title: "Мерцание контура Геллера",
    severity: "hazard",
    summary: "Краткий провал защиты впускает хищные тени на кормовые палубы.",
    effects: Object.freeze({ hullDelta: -2, moraleDelta: -7, crewDelta: -4, corruptionDelta: 2, delayDays: 1, suppliesDelta: 0 }),
    narrative: "Абордажные отряды зачищают нижний трюм огнемётами, пока техножрецы стабилизируют генератор."
  }),
  Object.freeze({
    id: "hazard_lower_deck_riot",
    title: "Бунт голодной палубы",
    severity: "hazard",
    summary: "Охваченные паникой рабочие захватывают продовольственный склад.",
    effects: Object.freeze({ hullDelta: 0, moraleDelta: -6, crewDelta: -3, corruptionDelta: 0, delayDays: 1, suppliesDelta: -1 }),
    narrative: "Мастер по оружию подавляет мятеж, но часть пайков испорчена в перестрелке."
  }),
  Object.freeze({
    id: "hazard_plasma_surge",
    title: "Перегрузка плазменных катушек",
    severity: "hazard",
    summary: "Варп-резонанс бьёт по реактору; инженерный отсек в дыму.",
    effects: Object.freeze({ hullDelta: -4, moraleDelta: -4, crewDelta: -3, corruptionDelta: 0, delayDays: 2, suppliesDelta: 0 }),
    narrative: "Аварийный сброс тепла спасает ядро, но обжигает несколько смен технослужителей."
  }),

  // ── breach ─────────────────────────────────────────────────────────────────
  Object.freeze({
    id: "breach_daemonic_incursion",
    title: "Прорыв поля Геллера — вторжение!",
    severity: "breach",
    summary: "Сквозь разлом реальности на палубы прорываются порождения Имматериума.",
    effects: Object.freeze({ hullDelta: -6, moraleDelta: -12, crewDelta: -8, corruptionDelta: 4, delayDays: 4, suppliesDelta: -1 }),
    narrative: "Сирены заходятся в вое; офицеры и свита обязаны удержать переборки до перезапуска Геллера!"
  }),
  Object.freeze({
    id: "breach_warp_reef",
    title: "Удар о варп-риф",
    severity: "breach",
    summary: "Скрытая аномалия вспарывает внешнюю броню и швыряет судно с курса.",
    effects: Object.freeze({ hullDelta: -8, moraleDelta: -9, crewDelta: -6, corruptionDelta: 2, delayDays: 5, suppliesDelta: 0 }),
    narrative: "Целые секции разгерметизированы; навигатор истекает кровью, удерживая корабль от гибели."
  }),
  Object.freeze({
    id: "breach_temporal_eddy",
    title: "Темпоральный водоворот",
    severity: "breach",
    summary: "Время на борту расщепляется: неделя превращается в мучительный месяц.",
    effects: Object.freeze({ hullDelta: -2, moraleDelta: -10, crewDelta: -5, corruptionDelta: 3, delayDays: 12, suppliesDelta: -1 }),
    narrative: "Припасы гниют на глазах, а из пустых коридоров навстречу вахте выходят собственные двойники."
  }),
  Object.freeze({
    id: "breach_taint_wave",
    title: "Волна скверны Варпа",
    severity: "breach",
    summary: "Нечестивое сияние пропитывает металл, разумы и вокс-ретрансляторы.",
    effects: Object.freeze({ hullDelta: -3, moraleDelta: -11, crewDelta: -4, corruptionDelta: 5, delayDays: 3, suppliesDelta: 0 }),
    narrative: "На обшивке проступают невозможные руны — потребуется долгое очищение после выхода."
  })
]);

function _clampInt(v, min, max, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function _rollD100(rng = Math.random) {
  const r = Number(typeof rng === "function" ? rng() : Math.random());
  const clamped = Number.isFinite(r) ? Math.max(0, Math.min(0.999999, r)) : Math.random();
  return Math.floor(clamped * 100) + 1;
}

function _pickFrom(arr, rng = Math.random, avoidId = "") {
  if (!Array.isArray(arr) || !arr.length) return null;
  if (arr.length === 1) return arr[0];
  const r = Number(typeof rng === "function" ? rng() : Math.random());
  const clamped = Number.isFinite(r) ? Math.max(0, Math.min(0.999999, r)) : Math.random();
  let idx = Math.floor(clamped * arr.length);
  if (avoidId && arr[idx]?.id === avoidId) idx = (idx + 1) % arr.length;
  return arr[idx];
}

export function activityDef(kind) {
  return DOWNTIME_ACTIVITIES[kind] || DOWNTIME_ACTIVITIES.craft;
}

export function effectiveAssignmentShifts(assignment, days = 7) {
  const safeDays = _clampInt(days, 1, 365, 7);
  const def = activityDef(assignment?.kind);
  const explicit = _clampInt(assignment?.shifts, 0, 180, 0);
  if (explicit > 0) return explicit;
  return Math.max(1, Math.floor(safeDays / Math.max(1, def.daysPerShift)));
}

/**
 * Сводный расчёт цикла межсессионки / варп-перелёта (смены по актёрам,
 * расход припасов и ожидаемое число бросков варп-событий).
 */
export function computeTransitSummary({
  days = 7,
  warpTransit = false,
  gellerActive = true,
  hasNavigator = true,
  assignments = []
} = {}) {
  const safeDays = _clampInt(days, 1, 365, 7);
  const list = Array.isArray(assignments) ? assignments : [];
  const shiftsByActor = {};
  let totalShifts = 0;

  for (const a of list) {
    if (!a || typeof a !== "object") continue;
    const shifts = effectiveAssignmentShifts(a, safeDays);
    totalShifts += shifts;
    const key = String(a.actorId || a.actorName || "unassigned");
    if (!shiftsByActor[key]) {
      shiftsByActor[key] = {
        actorId: String(a.actorId || ""),
        actorName: String(a.actorName || "Без исполнителя"),
        totalShifts: 0,
        totalDays: 0,
        assignmentCount: 0,
        overloaded: false
      };
    }
    shiftsByActor[key].totalShifts += shifts;
    shiftsByActor[key].assignmentCount += 1;
    shiftsByActor[key].totalDays += shifts * activityDef(a.kind).daysPerShift;
    if (shiftsByActor[key].totalDays > safeDays) {
      shiftsByActor[key].overloaded = true;
    }
  }

  const actorCount = Math.max(1, Object.keys(shiftsByActor).length);
  const suppliesUsed = warpTransit
    ? Math.max(1, Math.ceil(safeDays / 30))
    : Math.floor(safeDays / 30);
  const rationDays = safeDays * actorCount;

  let warpEventRolls = 0;
  let riskScore = 0;
  let warpRiskTier = "none";
  let warpRiskLabel = "Вне Варпа";

  if (warpTransit) {
    const baseRolls = Math.max(1, Math.ceil(safeDays / 7));
    const noGellerExtra = gellerActive ? 0 : Math.max(1, Math.ceil(safeDays / 7));
    const noNavExtra = hasNavigator ? 0 : Math.max(1, Math.floor(safeDays / 14));
    warpEventRolls = Math.min(20, baseRolls + noGellerExtra + noNavExtra);

    riskScore = Math.min(100,
      Math.min(35, Math.ceil(safeDays / 5) * 4)
      + (gellerActive ? 0 : 55)
      + (hasNavigator ? 0 : 25)
    );
    if (!gellerActive || riskScore >= 75) {
      warpRiskTier = "critical";
      warpRiskLabel = gellerActive ? "Критический риск" : "ПОЛЕ ГЕЛЛЕРА ОТКЛЮЧЕНО";
    } else if (riskScore >= 45) {
      warpRiskTier = "high";
      warpRiskLabel = "Высокий риск";
    } else if (riskScore >= 20) {
      warpRiskTier = "moderate";
      warpRiskLabel = "Умеренный риск";
    } else {
      warpRiskTier = "low";
      warpRiskLabel = "Штатный переход";
    }
  }

  return {
    days: safeDays,
    warpTransit: Boolean(warpTransit),
    gellerActive: Boolean(gellerActive),
    hasNavigator: Boolean(hasNavigator),
    totalAssignments: list.length,
    totalShifts,
    shiftsByActor,
    overloadedCount: Object.values(shiftsByActor).filter(x => x.overloaded).length,
    suppliesUsed,
    rationDays,
    warpEventRolls,
    riskScore,
    warpRiskTier,
    warpRiskLabel
  };
}

/**
 * Чистое разрешение одного назначения межсессионки / перелёта.
 * Возвращает структурированный результат с метриками и опциональными дельтами для актёра.
 */
export function resolveDowntimeAssignment(assignment, { days = 7, actorSnapshot = null, rng = Math.random } = {}) {
  const safeDays = _clampInt(days, 1, 365, 7);
  const def = activityDef(assignment?.kind);
  const shifts = effectiveAssignmentShifts(assignment, safeDays);
  const snap = (actorSnapshot && typeof actorSnapshot === "object") ? actorSnapshot : {};
  const roll = _rollD100(rng);

  const baseResult = {
    id: String(assignment?.id || ""),
    actorId: String(assignment?.actorId || ""),
    actorName: String(assignment?.actorName || snap.name || "Исполнитель"),
    kind: def.key,
    activityLabel: def.label,
    targetLabel: String(assignment?.targetLabel || ""),
    projectId: String(assignment?.projectId || ""),
    note: String(assignment?.note || ""),
    shifts,
    roll,
    success: true,
    metrics: {},
    actorDeltas: {},
    summary: ""
  };

  if (def.key === "craft") {
    const skill = _clampInt(snap.craftSkill ?? snap.techUseSkill, 5, 130, 45);
    const success = roll <= skill;
    const dos = success ? Math.max(1, Math.floor((skill - roll) / 10) + 1) : 0;
    const perShift = success ? Math.min(5, Math.max(1, dos)) : 1;
    const estimatedSuccesses = success ? shifts * perShift : Math.max(0, Math.floor(shifts / 2));
    const fatigueGain = Math.min(3, Math.ceil(shifts / 3));
    const targetTxt = baseResult.targetLabel || "проект Мастерской";
    baseResult.success = success;
    baseResult.metrics = {
      shiftsCompleted: shifts,
      estimatedSuccesses,
      skillTarget: skill,
      dos,
      fatigueGain,
      projectId: baseResult.projectId
    };
    baseResult.summary = success
      ? `${shifts} смен · ~+${estimatedSuccesses} успехов по «${targetTxt}» (1d100=${roll}/${skill})`
      : `${shifts} смен с осложнениями · ~+${estimatedSuccesses} успехов по «${targetTxt}» (1d100=${roll}/${skill})`;
    return baseResult;
  }

  if (def.key === "biolab") {
    const skill = _clampInt(snap.medicaeSkill ?? snap.biolabSkill, 5, 130, 45);
    const success = roll <= skill;
    const growthCyclesCompleted = Math.max(1, Math.min(shifts, Math.max(1, Math.floor(safeDays / def.daysPerShift))));
    const stability = roll >= 96 ? "anomaly" : (success ? "stable" : "minorDrift");
    const stabilityLabel = stability === "stable"
      ? "культура стабильна"
      : (stability === "minorDrift" ? "лёгкий дрейф качества" : "аномалия в чане");
    baseResult.success = stability !== "anomaly";
    baseResult.metrics = {
      growthCyclesCompleted,
      stability,
      stabilityLabel,
      skillTarget: skill,
      projectId: baseResult.projectId
    };
    baseResult.summary = `${growthCyclesCompleted} цикл(ов) роста (${stabilityLabel}, 1d100=${roll}/${skill})`;
    return baseResult;
  }

  if (def.key === "medicae") {
    const tb = _clampInt(snap.toughnessBonus, 1, 20, 3);
    const medSkill = _clampInt(snap.medicaeSkill, 5, 130, 40);
    const success = roll <= medSkill;
    const healPerShift = Math.max(1, Math.floor(tb / 2) + (success ? 1 : 0));
    const rawWoundsHealed = shifts * healPerShift;
    const hasWoundsCap = Number.isFinite(Number(snap.woundsMax)) && Number(snap.woundsMax) > 0;
    const missingWounds = hasWoundsCap
      ? Math.max(0, Math.round(Number(snap.woundsMax)) - Math.max(0, Math.round(Number(snap.woundsValue) || 0)))
      : rawWoundsHealed;
    const woundsHealed = hasWoundsCap ? Math.min(missingWounds, rawWoundsHealed) : rawWoundsHealed;
    const curFatigue = Math.max(0, _clampInt(snap.fatigue, 0, 50, shifts));
    const fatigueCleared = Math.min(curFatigue, shifts * 2);
    const curCrit = Math.max(0, _clampInt(snap.critical, 0, 20, 0));
    const critSteps = Math.floor(safeDays / 3) + (success && safeDays >= 2 ? 1 : 0);
    const criticalRecovered = curCrit > 0 ? Math.min(curCrit, critSteps) : critSteps;

    baseResult.success = success;
    baseResult.metrics = {
      woundsHealed,
      potentialWoundsHealed: rawWoundsHealed,
      fatigueCleared,
      criticalRecoverySteps: criticalRecovered,
      skillTarget: medSkill
    };
    baseResult.actorDeltas = {
      woundsDelta: woundsHealed,
      fatigueDelta: -fatigueCleared,
      criticalDelta: curCrit > 0 ? -Math.min(curCrit, critSteps) : 0,
      resetFirstAid: true
    };
    const parts = [`+${woundsHealed} ран`, `−${fatigueCleared} усталости`];
    if (criticalRecovered > 0) parts.push(`крит. восстановление: ${criticalRecovered}`);
    baseResult.summary = `Реабилитация (${shifts} смен): ${parts.join(" · ")}`;
    return baseResult;
  }

  if (def.key === "training") {
    const baseXp = Math.min(500, Math.max(25, shifts * 25));
    const flPct = _clampInt(snap.fastLearnerPct, -90, 200, 0);
    const xpCalc = applyFastLearnerXp(baseXp, flPct);
    const focus = baseResult.targetLabel || "Боевая и служебная практика";
    baseResult.success = true;
    baseResult.metrics = {
      baseXp: xpCalc.base,
      fastLearnerPct: xpCalc.pct,
      bonusXp: xpCalc.bonus,
      totalXp: xpCalc.total,
      practiceFocus: focus
    };
    baseResult.actorDeltas = { xpDelta: xpCalc.total };
    const flNote = xpCalc.pct !== 0
      ? ` (Fast Learner ${xpCalc.pct > 0 ? `+${xpCalc.pct}` : xpCalc.pct}%: ${xpCalc.bonus >= 0 ? `+${xpCalc.bonus}` : xpCalc.bonus})`
      : "";
    baseResult.summary = `Практика «${focus}» (${shifts} смен): +${xpCalc.total} XP${flNote}`;
    return baseResult;
  }

  if (def.key === "repair") {
    const techSkill = _clampInt(snap.techUseSkill, 5, 130, 40);
    const success = roll <= techSkill;
    const mult = success ? 1.5 : 1.0;
    const hullRepaired = Math.max(1, Math.round(shifts * mult));
    const crewRecovered = Math.max(0, Math.round(shifts * (success ? 2 : 1)));
    const moraleRecovered = Math.max(0, Math.round(shifts * (success ? 2 : 1)));
    const structureRepaired = Math.max(1, Math.round(shifts * (success ? 2 : 1)));
    baseResult.success = success;
    baseResult.metrics = {
      hullRepaired,
      crewRecovered,
      moraleRecovered,
      structureRepaired,
      skillTarget: techSkill
    };
    baseResult.actorDeltas = {
      hullDelta: hullRepaired,
      crewDelta: crewRecovered,
      moraleDelta: moraleRecovered,
      structureDelta: structureRepaired
    };
    baseResult.summary = `Ремонт (${shifts} смен, 1d100=${roll}/${techSkill}): +${hullRepaired} HI · +${crewRecovered} CP · +${moraleRecovered} Морали / +${structureRepaired} брони-структуры`;
    return baseResult;
  }

  if (def.key === "campaign") {
    const invSkill = _clampInt(snap.inquirySkill ?? snap.awarenessSkill, 5, 130, 45);
    const success = roll <= invSkill;
    const caseProgressSteps = Math.max(1, Math.round(shifts * (success ? 1 : 0.5)));
    const stealthRecovered = Math.min(25, shifts * (success ? 4 : 2));
    const intelClues = Math.max(success ? 1 : 0, Math.floor((shifts + (success ? 1 : 0)) / 2));
    baseResult.success = success;
    baseResult.metrics = {
      caseProgressSteps,
      stealthRecovered,
      intelClues,
      skillTarget: invSkill
    };
    baseResult.summary = `Дело «${baseResult.targetLabel || "Расследование"}» (${shifts} смен): +${caseProgressSteps} прогр. · +${stealthRecovered}% скрытности · ${intelClues} улик(и)`;
    return baseResult;
  }

  // retinue
  const loyalty = _clampInt(snap.loyalty, 0, 100, 75);
  const strength = _clampInt(snap.strength, 1, 20, 5);
  const target = _clampInt(35 + Math.round((loyalty - 50) * 0.4) + Math.min(20, strength * 2), 15, 95, 55);
  const dos = Math.floor((target - roll) / 10);
  let outcome = "success";
  let outcomeLabel = "Успех поручения";
  let loyaltyDelta = 1;
  let intelGained = Math.max(1, Math.floor(shifts / 2));
  if (roll <= target && dos >= 3) {
    outcome = "triumph";
    outcomeLabel = "Блестящий успех свиты";
    loyaltyDelta = 3;
    intelGained += 1;
  } else if (roll > target && dos <= -3) {
    outcome = "setback";
    outcomeLabel = "Провал поручения";
    loyaltyDelta = -4;
    intelGained = 0;
  } else if (roll > target) {
    outcome = "complication";
    outcomeLabel = "Выполнено с издержками";
    loyaltyDelta = 0;
  }
  baseResult.success = outcome === "triumph" || outcome === "success";
  baseResult.metrics = {
    loyalty,
    strength,
    target,
    outcome,
    outcomeLabel,
    loyaltyDelta,
    intelGained
  };
  baseResult.summary = `${outcomeLabel} (1d100=${roll}/${target}, лояльн. ${loyalty}, сила ${strength}) · лояльность ${loyaltyDelta >= 0 ? `+${loyaltyDelta}` : loyaltyDelta}`;
  return baseResult;
}

/**
 * Броски событий Варп-перелёта (1 проверка на ~7 дней с поправками за Геллер и Навигатора).
 * Возвращает массив выпавших событий.
 */
export function rollWarpTransitEvents({
  days = 7,
  gellerActive = true,
  hasNavigator = true,
  rng = Math.random
} = {}) {
  const summary = computeTransitSummary({ days, warpTransit: true, gellerActive, hasNavigator });
  const count = summary.warpEventRolls;
  const bySeverity = {
    calm:   WARP_TRANSIT_EVENTS.filter(e => e.severity === "calm"),
    omen:   WARP_TRANSIT_EVENTS.filter(e => e.severity === "omen"),
    hazard: WARP_TRANSIT_EVENTS.filter(e => e.severity === "hazard"),
    breach: WARP_TRANSIT_EVENTS.filter(e => e.severity === "breach")
  };

  const rolled = [];
  let prevId = "";
  for (let i = 0; i < count; i++) {
    const roll = _rollD100(rng);
    let severity;
    if (!gellerActive) {
      severity = roll <= 5 ? "omen" : (roll <= 35 ? "hazard" : "breach");
    } else if (!hasNavigator) {
      severity = roll <= 20 ? "calm" : (roll <= 55 ? "omen" : (roll <= 88 ? "hazard" : "breach"));
    } else {
      severity = roll <= 40 ? "calm" : (roll <= 75 ? "omen" : (roll <= 95 ? "hazard" : "breach"));
    }
    const picked = _pickFrom(bySeverity[severity], rng, prevId) || WARP_TRANSIT_EVENTS[0];
    prevId = picked.id;
    const day = Math.min(summary.days, Math.max(1, Math.round((i + 0.5) * (summary.days / count))));
    rolled.push({
      index: i + 1,
      day,
      roll,
      id: picked.id,
      title: picked.title,
      severity: picked.severity,
      severityLabel: WARP_SEVERITY_META[picked.severity]?.label || picked.severity,
      summary: picked.summary,
      narrative: picked.narrative,
      effects: { ...picked.effects }
    });
  }
  return rolled;
}

/** Суммирует механические эффекты массива выпавших событий Варпа. */
export function summarizeWarpEvents(events = []) {
  const totals = {
    hullDelta: 0,
    moraleDelta: 0,
    crewDelta: 0,
    corruptionDelta: 0,
    delayDays: 0,
    suppliesDelta: 0,
    worstSeverity: "calm"
  };
  let maxRank = -1;
  for (const ev of (Array.isArray(events) ? events : [])) {
    const fx = ev?.effects || {};
    totals.hullDelta += Number(fx.hullDelta) || 0;
    totals.moraleDelta += Number(fx.moraleDelta) || 0;
    totals.crewDelta += Number(fx.crewDelta) || 0;
    totals.corruptionDelta += Number(fx.corruptionDelta) || 0;
    totals.delayDays += Number(fx.delayDays) || 0;
    totals.suppliesDelta += Number(fx.suppliesDelta) || 0;
    const r = WARP_SEVERITY_META[ev?.severity]?.rank ?? 0;
    if (r > maxRank) {
      maxRank = r;
      totals.worstSeverity = ev.severity;
    }
  }
  return totals;
}

function _formatWarpFxBadges(effects = {}) {
  const parts = [];
  const add = (val, label) => {
    const n = Number(val) || 0;
    if (!n) return;
    parts.push(`${label} ${n > 0 ? `+${n}` : n}`);
  };
  add(effects.hullDelta, "HI");
  add(effects.moraleDelta, "Мораль");
  add(effects.crewDelta, "Экипаж");
  add(effects.corruptionDelta, "Скверна");
  add(effects.delayDays, "Дни");
  add(effects.suppliesDelta, "Припасы");
  return parts;
}

/**
 * Формирует безопасную HTML-карточку итогов цикла Межсессионки / Варп-перелёта для чата.
 * Все строковые поля строго экранированы через esc().
 */
export function buildDowntimeChatHtml(report = {}) {
  const isWarp = report.mode === "warp";
  const title = String(report.title || (isWarp ? "Варп-перелёт" : "Цикл межсессионки"));
  const days = _clampInt(report.days, 1, 365, 7);
  const shipName = String(report.shipName || "");
  const totalShifts = _clampInt(report.totalShifts, 0, 9999, 0);
  const suppliesUsed = _clampInt(report.suppliesUsed, 0, 999, 0);
  const results = Array.isArray(report.results) ? report.results : [];
  const warpEvents = Array.isArray(report.warpEvents) ? report.warpEvents : [];
  const warpTotals = summarizeWarpEvents(warpEvents);

  const metaBits = [
    `<b>${days}</b> дн.`,
    `Смен: <b>${totalShifts}</b>`
  ];
  if (suppliesUsed > 0) metaBits.push(`Припасы: <b>−${suppliesUsed}</b>`);
  if (shipName) metaBits.push(`Корабль: <b>${esc(shipName)}</b>`);
  if (isWarp) {
    metaBits.push(`Геллер: <b>${report.gellerActive !== false ? "ВКЛ" : "ОТКЛ!"}</b>`);
    metaBits.push(`Навигатор: <b>${report.hasNavigator !== false ? "ДА" : "НЕТ"}</b>`);
  }

  const rowsHtml = results.length
    ? results.map(r => {
      const tone = r.success === false ? "is-warn" : "is-ok";
      const noteHtml = r.note ? `<div class="wh-dh-chat-note">${esc(r.note)}</div>` : "";
      const targetHtml = r.targetLabel ? ` · <em>${esc(r.targetLabel)}</em>` : "";
      return `<li class="wh-dh-chat-row ${tone}">
        <div class="wh-dh-chat-row-head"><b>${esc(r.actorName || "Исполнитель")}</b> — <span>${esc(r.activityLabel || r.kind || "")}</span>${targetHtml}</div>
        <div class="wh-dh-chat-row-sum">${esc(r.summary || "")}</div>
        ${noteHtml}
      </li>`;
    }).join("")
    : `<li class="wh-dh-chat-empty">Назначений в этом цикле не было.</li>`;

  let warpHtml = "";
  if (isWarp && warpEvents.length) {
    const evItems = warpEvents.map(ev => {
      const sev = WARP_SEVERITY_META[ev.severity] ? ev.severity : "omen";
      const sevLbl = WARP_SEVERITY_META[sev].label;
      const fx = _formatWarpFxBadges(ev.effects);
      const fxHtml = fx.length ? `<div class="wh-dh-chat-fx">${fx.map(x => `<span>${esc(x)}</span>`).join("")}</div>` : "";
      return `<li class="wh-dh-chat-ev is-${sev}">
        <div class="wh-dh-chat-ev-head"><em>День ${Number(ev.day) || 1}</em> <b>${esc(ev.title || "Событие Варпа")}</b> <span class="wh-dh-sev">${esc(sevLbl)}</span></div>
        <div class="wh-dh-chat-ev-txt">${esc(ev.summary || "")}</div>
        ${fxHtml}
      </li>`;
    }).join("");
    const totFx = _formatWarpFxBadges(warpTotals);
    const totHtml = totFx.length
      ? `<div class="wh-dh-chat-tot">Итог Варпа: ${totFx.map(x => `<b>${esc(x)}</b>`).join(" · ")}</div>`
      : "";
    warpHtml = `<div class="wh-dh-chat-sec">
      <div class="wh-dh-chat-sec-h">События Варп-перелёта (${warpEvents.length})</div>
      <ul class="wh-dh-chat-list">${evItems}</ul>
      ${totHtml}
    </div>`;
  }

  return `<div class="wh-roll-result wh-dh-chat ${isWarp ? "is-warp" : "is-downtime"}">
    <div class="roll-header">${isWarp ? "✦ Варп-перелёт" : "⏳ Межсессионка"} — ${esc(title)}</div>
    <div class="roll-threshold wh-dh-chat-meta">${metaBits.join(" · ")}</div>
    <div class="wh-dh-chat-sec">
      <div class="wh-dh-chat-sec-h">Итоги назначений (${results.length})</div>
      <ul class="wh-dh-chat-list">${rowsHtml}</ul>
    </div>
    ${warpHtml}
  </div>`;
}
