// module/helpers/ship-damage.mjs
// ════════════════════════════════════════════════════════════════════════
//  Чистая модель состояний отсеков корабля, сводки угроз, маппинга критов
//  1–12 на канонические отсеки и журнала повреждений (flags.warhammer-dbc.damageLog).
//  Вынесена в слой helpers, чтобы одинаково использоваться из combat/ и sheets/.
// ════════════════════════════════════════════════════════════════════════
import { isShipNodeDown } from "../constants/ship.mjs";

export const DAMAGE_LOG_MAX = 12;

const PROTECTED_CRIT_KINDS = new Set(["bridge", "drive", "warp", "hull"]);

/**
 * Канонические метаданные состояний отсеков/узлов корабля (`system.status`).
 */
export const COMPARTMENT_HAZARDS = Object.freeze({
  intact: Object.freeze({
    status: "intact",
    label: "Исправен",
    badge: "",
    icon: "fa-circle-check",
    gi: "check-mark",
    cssClass: "",
    severity: 0,
    hint: "Отсек функционирует в штатном режиме.",
    testHint: "",
    fixLabel: "",
    fixAction: "",
    fixActions: Object.freeze([])
  }),
  damaged: Object.freeze({
    status: "damaged",
    label: "Повреждён",
    badge: "Повреждён",
    icon: "fa-screwdriver-wrench",
    gi: "spanner",
    cssClass: "is-damaged",
    severity: 2,
    hint: "Узел выведен из строя: аварийные искры и разрывы магистралей. Требуется ремонт (Техумение / Tech-Use +0).",
    testHint: "Техумение (Tech-Use) +0",
    fixLabel: "Ремонтная партия",
    fixAction: "repair",
    fixActions: Object.freeze(["repair"])
  }),
  fire: Object.freeze({
    status: "fire",
    label: "Пожар в отсеке!",
    badge: "Пожар!",
    icon: "fa-fire-flame-curved",
    gi: "fire",
    cssClass: "is-fire",
    severity: 4,
    hint: "Пожар на палубах (угроза экипажу CP −1d5 / CM −1d10 и распространения огня)! Тушение: Command +0, Tech-Use −10 или экстренная продувка.",
    testHint: "Command +0 / Техумение −10 / Продувка",
    fixLabel: "Потушить пожар",
    fixAction: "extinguish",
    fixActions: Object.freeze(["extinguish", "vent"])
  }),
  depressurized: Object.freeze({
    status: "depressurized",
    label: "Разгерметизация!",
    badge: "Вакуум",
    icon: "fa-wind",
    gi: "tornado",
    cssClass: "is-depressurized",
    severity: 3,
    hint: "Пробой обшивки и вакуум в отсеке: экипаж действует только в пустотных костюмах. Герметизация: Техумение (Tech-Use) +0.",
    testHint: "Техумение (Tech-Use) +0",
    fixLabel: "Герметизировать отсек",
    fixAction: "seal",
    fixActions: Object.freeze(["seal"])
  }),
  unpowered: Object.freeze({
    status: "unpowered",
    label: "Обесточен",
    badge: "Обесточен",
    icon: "fa-power-off",
    gi: "power-button",
    cssClass: "is-unpowered",
    severity: 1,
    hint: "Энергомагистрали отрезаны: нет освещения и гравитации, узел отключён. Переброска питания: Техумение (Tech-Use) +10.",
    testHint: "Техумение (Tech-Use) +10",
    fixLabel: "Подать питание",
    fixAction: "repower",
    fixActions: Object.freeze(["repower"])
  }),
  destroyed: Object.freeze({
    status: "destroyed",
    label: "Уничтожен",
    badge: "Уничтожен",
    icon: "fa-skull-crossbones",
    gi: "skull-crossed-bones",
    cssClass: "is-destroyed",
    severity: 5,
    hint: "Отсек выгорел и разрушен до силового набора — требуется сухой док на верфи (в пустоте возможен лишь аварийный кустарный обход).",
    testHint: "Только сухой док верфи",
    fixLabel: "Требуется док",
    fixAction: "",
    fixActions: Object.freeze([])
  })
});

const ACTION_DEFS = Object.freeze({
  extinguish: Object.freeze({
    key: "extinguish",
    allowedStatus: "fire",
    label: "Потушить пожар",
    shortLabel: "Потушить",
    icon: "fa-fire-extinguisher",
    gi: "fire-extinguisher",
    skillHint: "Command +0 (или Tech-Use −10)",
    skillKey: "command",
    charKey: "fel",
    postRe: /капитан|старпом|оружи|безопас|комиссар/i,
    altSkillKey: "techUse",
    altCharKey: "int",
    altMod: -10,
    mod: 0,
    nextStatus: "damaged",
    nextStatusHighDos: "intact",
    highDosThreshold: 2,
    instant: false,
    flavor: "Пожарные партии подавляют пламя пеной и отсечными заслонками (2+ СУ полностью восстанавливают отсек; 1 СУ переводит в «Повреждён»)."
  }),
  vent: Object.freeze({
    key: "vent",
    allowedStatus: "fire",
    label: "Аварийная продувка",
    shortLabel: "Продувка",
    icon: "fa-wind",
    gi: "tornado",
    skillHint: "Сброс атмосферы (без броска)",
    skillKey: "",
    charKey: "",
    postRe: null,
    mod: 0,
    nextStatus: "depressurized",
    nextStatusHighDos: "depressurized",
    highDosThreshold: 99,
    instant: true,
    flavor: "Экстренная разгерметизация мгновенно гасит огонь, оставляя отсек в вакууме (по правилам: CP −1d5, CM −2d10)."
  }),
  seal: Object.freeze({
    key: "seal",
    allowedStatus: "depressurized",
    label: "Герметизировать отсек",
    shortLabel: "Герметизировать",
    icon: "fa-shield-halved",
    gi: "padlock",
    skillHint: "Техумение (Tech-Use) +0",
    skillKey: "techUse",
    charKey: "int",
    postRe: /магос|техн|инженер|механикус|ремонт/i,
    mod: 0,
    nextStatus: "intact",
    nextStatusHighDos: "intact",
    highDosThreshold: 1,
    instant: false,
    flavor: "Технобригады заваривают пробоины бронепластинами и выравнивают давление атмосферы."
  }),
  repower: Object.freeze({
    key: "repower",
    allowedStatus: "unpowered",
    label: "Подать питание",
    shortLabel: "Подать питание",
    icon: "fa-bolt",
    gi: "power-button",
    skillHint: "Техумение (Tech-Use) +10",
    skillKey: "techUse",
    charKey: "int",
    postRe: /магос|техн|инженер|механикус|ремонт/i,
    mod: 10,
    nextStatus: "intact",
    nextStatusHighDos: "intact",
    highDosThreshold: 1,
    instant: false,
    flavor: "Техножрецы перебрасывают резервные шины питания и читают литанию пробуждения духа машины."
  }),
  repair: Object.freeze({
    key: "repair",
    allowedStatus: "damaged",
    label: "Ремонтная партия",
    shortLabel: "Ремонт",
    icon: "fa-screwdriver-wrench",
    gi: "spanner",
    skillHint: "Техумение (Tech-Use) +0",
    skillKey: "techUse",
    charKey: "int",
    postRe: /магос|техн|инженер|механикус|ремонт/i,
    mod: 0,
    nextStatus: "intact",
    nextStatusHighDos: "intact",
    highDosThreshold: 1,
    instant: false,
    flavor: "Ремонтная партия восстанавливает повреждённые контуры и возвращает отсек в строй."
  })
});

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

/** Привести состояние компонента (status + legacy damaged) к одному из 6 канонических ключей. */
export function normalizeCompartmentStatus(sys) {
  const raw = String(sys?.status || "").trim();
  if (raw && Object.prototype.hasOwnProperty.call(COMPARTMENT_HAZARDS, raw) && raw !== "intact") {
    return raw;
  }
  if (sys?.damaged) return "damaged";
  return "intact";
}

/** Нужно ли взводить boolean-флаг `system.damaged` для заданного статуса отсека. */
export function isStatusDamagedFlag(status) {
  return status === "damaged" || status === "unpowered" || status === "destroyed";
}

/**
 * Чистый подсчёт активных аварий на борту корабля для панели «Аварийная сводка отсеков».
 * @returns {{ total: number, fires: number, breaches: number, damaged: number, unpowered: number, destroyed: number, alerts: Array<object> }}
 */
export function summarizeShipHazards(actor) {
  const out = { total: 0, fires: 0, breaches: 0, damaged: 0, unpowered: 0, destroyed: 0, alerts: [] };
  const comps = _itemsArray(actor).filter(i => i?.type === "component" && i.system?.kind !== "hull");
  for (const it of comps) {
    const status = normalizeCompartmentStatus(it.system);
    if (status === "intact") continue;
    const meta = COMPARTMENT_HAZARDS[status] || COMPARTMENT_HAZARDS.damaged;
    out.total += 1;
    if (status === "fire") out.fires += 1;
    else if (status === "depressurized") out.breaches += 1;
    else if (status === "damaged") out.damaged += 1;
    else if (status === "unpowered") out.unpowered += 1;
    else if (status === "destroyed") out.destroyed += 1;
    out.alerts.push({
      id: it.id,
      name: it.name || "",
      kind: it.system?.kind || "other",
      status,
      label: meta.label,
      badge: meta.badge,
      icon: meta.icon,
      gi: meta.gi,
      cssClass: meta.cssClass,
      severity: meta.severity,
      fixLabel: meta.fixLabel,
      fixAction: meta.fixAction
    });
  }
  out.alerts.sort((a, b) => (b.severity - a.severity) || a.name.localeCompare(b.name, "ru"));
  return out;
}

/**
 * Чистый резолвер действия аварийной службы для статуса отсека.
 * @param {string|null} status — текущий статус (`fire`, `depressurized`, `unpowered`, `damaged`, `destroyed`, `intact`)
 * @param {string} actionKey — `"extinguish" | "seal" | "repower" | "repair" | "vent"`
 * @param {number} [dos=1] — число степеней успеха (для `extinguish` 2+ СУ → `intact`, иначе `damaged`)
 */
export function resolveDamageControlAction(status, actionKey, dos = 1) {
  const def = ACTION_DEFS[String(actionKey || "").trim()];
  if (!def) return null;
  const st = status == null || status === "" ? def.allowedStatus : String(status).trim();
  if (st === "destroyed" || st === "intact" || st !== def.allowedStatus) return null;
  const deg = Math.max(0, Number(dos) || 0);
  const nextStatus = (def.nextStatusHighDos && deg >= def.highDosThreshold)
    ? def.nextStatusHighDos
    : def.nextStatus;
  return {
    key: def.key,
    actionKey: def.key,
    status: st,
    skillHint: def.skillHint,
    skillKey: def.skillKey,
    charKey: def.charKey,
    altSkillKey: def.altSkillKey || "",
    altCharKey: def.altCharKey || "",
    altMod: def.altMod ?? 0,
    postRe: def.postRe,
    mod: def.mod,
    nextStatus,
    nextStatusHighDos: def.nextStatusHighDos,
    highDosThreshold: def.highDosThreshold,
    instant: Boolean(def.instant),
    label: def.label,
    shortLabel: def.shortLabel,
    icon: def.icon,
    gi: def.gi,
    flavor: def.flavor
  };
}

/** Список доступных кнопок аварийной службы для указанного статуса отсека. */
export function getCompartmentFixActions(status) {
  const meta = COMPARTMENT_HAZARDS[status];
  if (!meta?.fixActions?.length) return [];
  const out = [];
  for (const key of meta.fixActions) {
    const resolved = resolveDamageControlAction(status, key, 1);
    if (resolved) out.push(resolved);
  }
  return out;
}

const CRIT_COMPARTMENT_RULES = Object.freeze({
  1:  Object.freeze({ nextStatus: "depressurized", primary: ["lifeSustainer", "quarters", "hold"], secondary: ["weapon", "supplemental", "voidShield", "augur", "gellar", "other"], protectCore: true,  preferIntact: true,  poweredOnly: false, label: "Пробоина в отсеке" }),
  2:  Object.freeze({ nextStatus: "damaged",       primary: ["weapon", "hold", "quarters", "lifeSustainer"], secondary: ["supplemental", "voidShield", "gellar", "augur", "other"], protectCore: true,  preferIntact: true,  poweredOnly: false, label: "Внутренние повреждения" }),
  3:  Object.freeze({ nextStatus: "damaged",       primary: ["augur"], secondary: ["bridge"], protectCore: false, preferIntact: false, poweredOnly: false, strictPrimary: true, label: "Сбой датчиков" }),
  4:  Object.freeze({ nextStatus: "damaged",       primary: ["drive"], secondary: ["supplemental", "other"], protectCore: false, preferIntact: false, poweredOnly: false, strictPrimary: true, label: "Поломка маневровых двигателей" }),
  5:  Object.freeze({ nextStatus: "fire",          primary: ["quarters", "hold", "lifeSustainer", "weapon"], secondary: ["supplemental", "voidShield", "gellar", "augur", "other"], protectCore: true,  preferIntact: true,  poweredOnly: false, label: "Пожар на палубах" }),
  6:  Object.freeze({ nextStatus: "damaged",       primary: ["drive"], secondary: ["warp"], protectCore: false, preferIntact: false, poweredOnly: false, strictPrimary: true, label: "Отказ плазменных двигателей" }),
  7:  Object.freeze({ nextStatus: "unpowered",     primary: ["voidShield", "weapon", "augur", "lifeSustainer"], secondary: ["gellar", "quarters", "hold", "supplemental", "other"], protectCore: false, preferIntact: false, poweredOnly: true,  label: "Рассерженные технодухи" }),
  8:  Object.freeze({ nextStatus: "damaged",       primary: ["bridge"], secondary: [], protectCore: false, preferIntact: false, poweredOnly: false, strictPrimary: true, label: "Обезглавление (Мостик)" }),
  9:  Object.freeze({ nextStatus: "depressurized", primary: ["hold", "quarters", "lifeSustainer", "weapon"], secondary: ["voidShield", "supplemental", "gellar", "other"], protectCore: false, preferIntact: false, poweredOnly: false, excludeBridge: true, label: "Пролом в корпусе" }),
  10: Object.freeze({ nextStatus: "damaged",       primary: ["voidShield", "warp", "gellar", "weapon"], secondary: ["hold", "quarters", "lifeSustainer", "supplemental", "other"], protectCore: false, preferIntact: false, poweredOnly: false, excludeBridge: true, label: "Пролом в критических отсеках" }),
  11: Object.freeze({ nextStatus: "destroyed",     primary: ["drive", "warp"], secondary: ["voidShield", "weapon", "bridge", "hold", "quarters", "lifeSustainer", "augur"], protectCore: false, preferIntact: false, poweredOnly: false, strictPrimary: true, label: "Катастрофический урон" }),
  12: Object.freeze({ nextStatus: "destroyed",     primary: ["warp", "drive"], secondary: ["bridge", "voidShield", "weapon"], protectCore: false, preferIntact: false, poweredOnly: false, strictPrimary: true, label: "Детонация реактора / варп-ядра" })
});

function _pickWithRng(list, rng) {
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  const r = Math.min(0.999999, Math.max(0, Number(typeof rng === "function" ? rng() : Math.random()) || 0));
  return list[Math.floor(r * list.length)] || list[0];
}

/** Является ли узел Встроенным (Integral — нельзя стать прямой целью крита). */
export function isIntegralComponent(comp) {
  return (Array.isArray(comp?.system?.shipProps) ? comp.system.shipProps : []).some(p => p?.key === "integral");
}

/** Определить родительский тип узла для Integral-улучшения (при разрушении родителя отключается). */
export function resolveIntegralParentKind(comp) {
  if (!isIntegralComponent(comp)) return "";
  const aspects = String(comp?.system?.aspects || "");
  const m = aspects.match(/Integral\s*(?:\(\d+\))?\s*[:;]\s*([^.]+)/i);
  const raw = String(m?.[1] || aspects).toLowerCase();
  if (/plasma\s*drive|плазменн|двигат/.test(raw) && !/варп|warp/.test(raw)) return "drive";
  if (/warp\s*drive|варп/.test(raw)) return "warp";
  if (/bridge|мостик/.test(raw)) return "bridge";
  if (/void\s*shield|щит/.test(raw)) return "voidShield";
  if (/augur|авгур/.test(raw)) return "augur";
  if (/gellar|геллер/.test(raw)) return "gellar";
  if (/life|жизнеобесп/.test(raw)) return "lifeSustainer";
  if (/quarters|жил/.test(raw)) return "quarters";
  return "";
}

/**
 * Чистый маппинг критического попадания корабля (`1..12`) на канонический отсек и статус.
 * Узлы со свойством Integral исключаются из прямого выбора целью крита.
 * @returns {{ rollVal: number, component: object|null, preferredKind: string, nextStatus: string, hazardLabel: string, note: string }}
 */
export function pickCritCompartment(shipActor, critRoll, rng = Math.random, { excludeIds = null } = {}) {
  const rollVal = Math.max(1, Math.min(12, Math.floor(Number(critRoll) || 1)));
  const rule = CRIT_COMPARTMENT_RULES[rollVal] || CRIT_COMPARTMENT_RULES[2];
  const nextStatus = rule.nextStatus;
  const hazardMeta = COMPARTMENT_HAZARDS[nextStatus] || COMPARTMENT_HAZARDS.damaged;

  const excluded = excludeIds instanceof Set ? excludeIds : (Array.isArray(excludeIds) ? new Set(excludeIds) : null);
  const comps = _itemsArray(shipActor).filter(i => i?.type === "component" && i.system?.kind !== "hull");
  const alive = comps.filter(i =>
    normalizeCompartmentStatus(i.system) !== "destroyed"
    && !isIntegralComponent(i)
    && (!excluded || !excluded.has(i.id))
  );

  const filterPool = (pool) => {
    if (!pool.length) return [];
    if (rule.poweredOnly) {
      const powered = pool.filter(c => !isShipNodeDown(c.system));
      if (powered.length) return powered;
    }
    if (rule.preferIntact) {
      const intact = pool.filter(c => normalizeCompartmentStatus(c.system) === "intact");
      if (intact.length) return intact;
    }
    return pool;
  };

  let component = null;
  if (rule.strictPrimary) {
    for (const kind of rule.primary) {
      const matches = filterPool(alive.filter(c => c.system?.kind === kind));
      if (matches.length) { component = _pickWithRng(matches, rng); break; }
    }
    if (!component) {
      for (const kind of rule.secondary) {
        const matches = filterPool(alive.filter(c => c.system?.kind === kind));
        if (matches.length) { component = _pickWithRng(matches, rng); break; }
      }
    }
    if (!component && alive.length) {
      component = _pickWithRng(filterPool(alive), rng);
    }
  } else {
    const basePool = rule.protectCore
      ? alive.filter(c => !PROTECTED_CRIT_KINDS.has(String(c.system?.kind || "")))
      : rule.excludeBridge
        ? alive.filter(c => c.system?.kind !== "bridge")
        : alive;
    const primarySet = new Set(rule.primary);
    const primaryPool = filterPool(basePool.filter(c => primarySet.has(c.system?.kind)));
    const secondaryPool = filterPool(basePool);
    const fallbackPool = filterPool(alive);
    component = _pickWithRng(primaryPool.length ? primaryPool : (secondaryPool.length ? secondaryPool : fallbackPool), rng);
  }

  let note = "";
  if (rollVal === 3) {
    note = component?.system?.kind === "augur"
      ? "Авгуры выведены из строя (BS −30)."
      : component
        ? `Сбой датчиков: повреждён узел «${component.name}».`
        : "Узел авгуров не найден — примените штраф BS −30 вручную.";
  } else if (rollVal === 4) {
    note = component
      ? `Поломка маневровых двигателей (${component.name}): 1d10 (1–7: MN −20; 8–10: без поворотов).`
      : "Поломка маневровых двигателей: 1d10 (1–7: MN −20; 8–10: без поворотов).";
  } else if (rollVal === 6) {
    note = component
      ? `Плазменный двигатель «${component.name}» повреждён (SPD падает).`
      : "Плазменный двигатель не найден.";
  } else if (rollVal === 7) {
    note = component
      ? `Узел «${component.name}» обесточен (рассерженные технодухи).`
      : "Нет запитанных узлов для обесточивания.";
  } else if (rollVal === 8) {
    note = component?.system?.kind === "bridge"
      ? "Мостик повреждён (тесты управления −30)."
      : component
        ? `Удар по командному контуру: повреждён узел «${component.name}».`
        : "Мостик не найден.";
  } else if (rollVal === 9 || rollVal === 10) {
    note = component
      ? `Пролом в корпусе: задет отсек «${component.name}» (${hazardMeta.label}), CP и CM падают вдвое.`
      : "Пролом в корпусе: CP и CM падают вдвое, затронуты внутренние отсеки.";
  } else if (rollVal === 11 || rollVal === 12) {
    note = component
      ? `Катастрофический урон: отсек «${component.name}» уничтожен!`
      : "Катастрофический урон: корабль становится космическим скитальцем или взрывается!";
  } else {
    note = component
      ? `Отсек «${component.name}» переведён в статус «${hazardMeta.label}».`
      : "Нет доступных некритических узлов для повреждения.";
  }

  return {
    rollVal,
    component,
    preferredKind: rule.primary[0] || "other",
    nextStatus,
    hazardLabel: hazardMeta.label,
    note
  };
}

/** Безопасно прочитать журнал повреждений корабля (`flags.warhammer-dbc.damageLog`, newest-first). */
export function readShipDamageLog(actor) {
  let raw = null;
  try {
    raw = typeof actor?.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", "damageLog")
      : actor?.flags?.["warhammer-dbc"]?.damageLog;
  } catch {
    raw = actor?.flags?.["warhammer-dbc"]?.damageLog;
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(e => e && typeof e === "object")
    .slice(-DAMAGE_LOG_MAX)
    .reverse()
    .map(e => {
      const st = Object.prototype.hasOwnProperty.call(COMPARTMENT_HAZARDS, e.status) ? e.status : "damaged";
      const meta = COMPARTMENT_HAZARDS[st];
      const ts = Number(e.ts) || 0;
      return {
        ts,
        compId: String(e.compId || ""),
        compName: String(e.compName || "Отсек"),
        status: st,
        statusLabel: meta.label,
        cssClass: meta.cssClass,
        icon: meta.icon,
        critRoll: e.critRoll == null ? null : Number(e.critRoll),
        note: String(e.note || ""),
        timeLabel: ts ? new Date(ts).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : ""
      };
    });
}

/** Добавить компактную запись в `flags.warhammer-dbc.damageLog` (строго не более 12 записей). */
export async function appendShipDamageLog(actor, entry) {
  if (!actor || !entry) return [];
  let prev = null;
  try {
    prev = typeof actor.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", "damageLog")
      : actor.flags?.["warhammer-dbc"]?.damageLog;
  } catch {
    prev = actor.flags?.["warhammer-dbc"]?.damageLog;
  }
  const base = Array.isArray(prev) ? prev.filter(e => e && typeof e === "object") : [];
  const rec = {
    ts: Number(entry.ts) || Date.now(),
    compId: String(entry.compId || ""),
    compName: String(entry.compName || ""),
    status: String(entry.status || "damaged"),
    critRoll: entry.critRoll == null ? null : Number(entry.critRoll),
    note: String(entry.note || "").slice(0, 200)
  };
  const next = [...base, rec].slice(-DAMAGE_LOG_MAX);
  if (typeof actor.setFlag === "function") {
    await actor.setFlag("warhammer-dbc", "damageLog", next);
  } else if (typeof actor.update === "function") {
    await actor.update({ "flags.warhammer-dbc.damageLog": next });
  } else {
    actor.flags ??= {};
    actor.flags["warhammer-dbc"] ??= {};
    actor.flags["warhammer-dbc"].damageLog = next;
  }
  return next;
}
