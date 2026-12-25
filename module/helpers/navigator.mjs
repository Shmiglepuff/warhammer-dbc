// Книга Пустоты, с. 155–158. Общий расчёт для вкладки НАВ, фактического броска,
// структурированной оценки эффектов 25 Сил Навигатора и генерации кнопок чата.
// Строго L2 helpers/: импортирует только constants/* и ./*.

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { NAVIGATOR_POWER_LIBRARY, NAVIGATOR_POWER_GRADES } from "../constants/navigator-powers.mjs";
import { CONDITIONS_DEF } from "../constants/conditions.mjs";
import { NS, esc } from "./html.mjs";

const AE_ADD = 2;
const AE_UPGRADE = 4;

const _normName = (s) => String(s || "").trim().toLowerCase().replaceAll("ё", "е");
const _sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

const NAV_SCOPE_LABELS = Object.freeze({
  all: "Все тесты",
  attack: "Атаки",
  evade: "Избегание",
  stealth: "Скрытность",
  awareness: "Внимательность",
  fear: "Страх / Мораль",
  scrutiny: "Проницательность",
  psyniscience: "Псинаука",
  survival: "Выживание",
  navigation: "Навигация",
  logic: "Логика",
  operate: "Управление",
  wp: "W",
  per: "P",
  t: "T"
});

export function navigatorTest(system, item, extra = 0, items = []) {
  const power = item.system || {};
  const skill = power.testChar === "psyniscience" ? system.skills?.psyniscience : null;
  const charKey = power.testChar === "psyniscience" ? "per" : power.testChar || "wp";
  const characteristic = Number(system.characteristics?.[charKey]?.total) || 0;
  const value = power.testChar === "psyniscience"
    ? (skill?.total ?? characteristic + (SKILL_RANKS[skill?.rank]?.bonus ?? -20) + (Number(skill?.miscBonus) || 0))
    : characteristic;
  // Бесплатная «Взгляд в бездну» имеет базовый модификатор 0. Старый синк
  // компендиума мог записать это значение поверх личного +10 от Дома.
  const grant = item.flags?.["warhammer-dbc"]?.creationNavigatorGrant;
  const mod = (Number(power.testMod) || Number(grant?.testMod) || 0) + extra + specializedGazeBonus(items, item);
  const abbr = power.testChar === "psyniscience" ? "Psyniscience (P)" : CHARACTERISTICS[charKey]?.abbr || charKey;
  return { charKey, value, mod, abbr, threshold: Number(value) + mod };
}

export function specializedGazeBonus(items, item) {
  const names = [item.name, ...String(item.name || "").split("/")].map(_normName).filter(Boolean);
  return Array.from(items).some(talent => {
    if (talent.type !== "talent" || !/A Gaze that Pierces the Soul|Взгляд, что пронзает душу/iu.test(talent.name)) return false;
    const target = _normName(talent.system?.specialization || talent.name.match(/\(([^()]+)\)/u)?.[1]);
    return !!target && names.includes(target);
  }) ? 10 : 0;
}

export function navigatorProximity(actor) {
  const s = actor.system;
  if (!(s.fate?.value > 0) || s.alignment === "loyalist") return null;
  if (!actor.items.some(i => i.type === "talent" && /Proximity to the Warp|Близость к варпу/iu.test(i.name))) return null;
  return Number(s.characteristics?.int?.bonus) || 0;
}

export function navigatorBlockingPower(items, id) {
  return Array.from(items).find(i => i.type === "navigatorPower" && i.id !== id
    && i.system.isSustained && i.system.sustainable && !i.system.freeSustain);
}

// Поддерживаемая Свободным действием сила не снимает остальные. Обычная
// блокирует следующие применения до снятия поддержания.
export function navigatorSustainUpdates(items, id, on) {
  const powers = Array.from(items).filter(i => i.type === "navigatorPower");
  const target = powers.find(i => i.id === id);
  if (!target || (on && (!target.system.sustainable || navigatorBlockingPower(powers, id)))) return [];
  return !!target.system.isSustained === !!on ? [] : [{ _id: id, "system.isSustained": !!on }];
}

export function navigatorFatigue(item, success, degrees, { grade = null, actor = null } = {}) {
  if (!item) return 0;
  if (/^(?:The Lidless Stare|Немигающий взор)(?:\s*\/|$)/iu.test(item.name || "")) {
    return !success && degrees >= 2 ? 2 : 1;
  }
  const effGrade = grade ?? item?.system?.grade ?? "novice";
  const ev = evaluateNavigatorPowerEffect(item, { grade: effGrade, dos: Math.max(1, Number(degrees) || 1), actor });
  return Math.max(0, Number(ev?.effects?.fatigueSelf) || 0);
}

export function tracksInStars(item) {
  return /^(?:Tracks in the Stars|Следы среди зв[её]зд)(?:\s*\/|$)/iu.test(item.name || "");
}

// С. 153. Сами силы Навигатора Феноменов не вызывают. Этот иммунитет
// нужен при стороннем источнике и при исключительной выдаче дара Psyker.
export function navigatorPhenomenaImmune(actor, perilTriggered) {
  if (perilTriggered) return false;
  return actor.system?.subrace === "navigator" || Array.from(actor.items || []).some(i =>
    i.type === "trait" && /Navigator['’]s Gene?\b|Ген Навигатора/iu.test(i.name)
  );
}

// ── Структурированная оценка и чат-кнопки всех 25 Сил Навигатора ─────────────

/** Нормализует ступень мастерства силы Навигатора к `"novice" | "adept" | "master"`. */
export function normalizeNavigatorGrade(grade = "novice") {
  if (typeof grade === "number") {
    if (grade >= 3) return "master";
    if (grade === 2) return "adept";
    return "novice";
  }
  const g = _normName(grade);
  if (g === "master" || g === "мастер" || g === "3") return "master";
  if (g === "adept" || g === "адепт" || g === "2") return "adept";
  return "novice";
}

/** Найти каноническую запись силы Навигатора по имени (полному, EN или RU). */
export function findNavigatorPowerSpec(powerOrItem) {
  if (!powerOrItem) return null;
  const rawName = typeof powerOrItem === "string" ? powerOrItem : String(powerOrItem.name || "");
  const parts = [rawName, ...rawName.split("/")].map(_normName).filter(Boolean);
  if (!parts.length) return null;
  return NAVIGATOR_POWER_LIBRARY.find(entry => {
    const eParts = [entry.name, ...entry.name.split("/")].map(_normName).filter(Boolean);
    return parts.some(p => eParts.includes(p));
  }) || null;
}

/** Извлечь структурированный объект встречного теста `{ char, skill, mod, label, safe }` (или `null`). */
export function resolveNavigatorOpposedSpec(powerOrItem) {
  const sys = powerOrItem?.system || powerOrItem || {};
  if (sys.opposedSpec && typeof sys.opposedSpec === "object" && sys.opposedSpec.char) {
    return { ...sys.opposedSpec };
  }
  if (sys.opposed && typeof sys.opposed === "object" && sys.opposed.char) {
    return { ...sys.opposed };
  }
  const canonical = findNavigatorPowerSpec(powerOrItem);
  const cOpp = canonical?.system?.opposedSpec || canonical?.system?.opposed;
  if (cOpp && typeof cOpp === "object" && cOpp.char) {
    return { ...cOpp };
  }
  if (sys.opposed === true) {
    return { char: "wp", skill: "", mod: 0, label: "W+0", safe: false };
  }
  return null;
}

function _resolveSimpleMath(expr, vars) {
  if (typeof expr === "number" && Number.isFinite(expr)) return Math.round(expr);
  const raw = String(expr ?? "").trim();
  if (!raw) return 0;
  const replaced = raw
    .replace(/W\.b\.?/gi, String(vars.wpBonus))
    .replace(/P\.b\.?/gi, String(vars.perBonus))
    .replace(/A\.b\.?/gi, String(vars.agBonus))
    .replace(/DoS/gi, String(vars.dos))
    .replace(/\s+/g, "");
  if (!/^[+-]?\d+(?:[+*,-]\d+)*$/.test(replaced.replace(/-/g, "+-"))) {
    // Fallback: безопасное разбиение на слагаемые (поддерживает + / - / *)
    const tokens = replaced.match(/[+-]?[^+-]+/g);
    if (!tokens) return 0;
    let sum = 0;
    for (const tok of tokens) {
      const sign = tok.startsWith("-") ? -1 : 1;
      const body = tok.replace(/^[+-]/, "");
      if (!/^\d+(?:\*\d+)*$/.test(body)) return 0;
      const prod = body.split("*").reduce((acc, v) => acc * Number(v), 1);
      sum += sign * prod;
    }
    return sum;
  }
  const tokens = replaced.match(/[+-]?[^+-]+/g) || [];
  let sum = 0;
  for (const tok of tokens) {
    const sign = tok.startsWith("-") ? -1 : 1;
    const body = tok.replace(/^[+-]/, "");
    if (!/^\d+(?:\*\d+)*$/.test(body)) return 0;
    sum += sign * body.split("*").reduce((acc, v) => acc * Number(v), 1);
  }
  return sum;
}

function _resolveDamageFormula(formula, vars) {
  const raw = String(formula ?? "").trim();
  if (!raw) return "";
  const replaced = raw
    .replace(/W\.b\.?/gi, String(vars.wpBonus))
    .replace(/P\.b\.?/gi, String(vars.perBonus))
    .replace(/A\.b\.?/gi, String(vars.agBonus))
    .replace(/DoS/gi, String(vars.dos))
    .replace(/\s+/g, "");

  // Суммируем плоские слагаемые рядом с кубами (напр. 1d10+4+2 → 1d10+6) или чисто плоский бонус (+2*4 → +8)
  const diceMatch = replaced.match(/^(\d*d\d+)(.*)$/i);
  if (diceMatch) {
    const dicePart = diceMatch[1];
    const rest = diceMatch[2];
    if (!rest) return dicePart;
    const flat = _resolveSimpleMath(rest, vars);
    if (flat === 0) return dicePart;
    return `${dicePart}${flat > 0 ? "+" : ""}${flat}`;
  }
  const leadingPlus = raw.startsWith("+");
  const flatVal = _resolveSimpleMath(replaced, vars);
  if (flatVal === 0 && !/^\d+$/.test(replaced)) return replaced;
  return leadingPlus ? _sgn(flatVal) : String(flatVal);
}

function _resolveDuration(durationRaw, vars) {
  const d = String(durationRaw || "").trim();
  if (!d || d === "instant") return { durationRounds: null, durationLabel: "Мгновенно" };
  if (d === "sustain") return { durationRounds: null, durationLabel: "Поддержание" };
  if (d === "scene") return { durationRounds: null, durationLabel: "До конца сцены" };
  if (d === "1h") return { durationRounds: null, durationLabel: "1 час" };
  if (/^W\.b\s*min$/i.test(d)) {
    const mins = Math.max(1, vars.wpBonus);
    return { durationRounds: mins * 10, durationLabel: `${mins} мин.` };
  }
  if (/days$/i.test(d)) {
    const label = d.replace(/DoS/gi, String(vars.dos)).replace(/days$/i, "дн.").trim();
    return { durationRounds: null, durationLabel: label };
  }
  const rounds = Math.max(1, _resolveSimpleMath(d, vars));
  return { durationRounds: rounds, durationLabel: `${rounds} р.` };
}

function _charBonusOf(actor, key, fallback) {
  const ch = actor?.system?.characteristics?.[key];
  if (ch) {
    if (ch.bonus != null && Number.isFinite(Number(ch.bonus))) return Number(ch.bonus);
    if (ch.total != null && Number.isFinite(Number(ch.total))) return Math.floor(Number(ch.total) / 10);
  }
  return Number(fallback) || 0;
}

/**
 * Оценить структурированный эффект любой из 25 Сил Навигатора с учётом ступени
 * (`novice` / `adept` / `master`), степеней успеха (`dos`), бонусов характеристик и актора.
 */
export function evaluateNavigatorPowerEffect(powerOrItem, {
  grade = "novice",
  dos = 1,
  wpBonus = 4,
  perBonus = 4,
  agBonus = null,
  actor = null
} = {}) {
  const canonical = findNavigatorPowerSpec(powerOrItem);
  const itemSys = powerOrItem?.system || {};
  const baseSys = canonical?.system || itemSys;
  const powerName = String(
    (typeof powerOrItem === "string" ? powerOrItem : powerOrItem?.name) || canonical?.name || "Сила навигатора"
  );
  const normGrade = normalizeNavigatorGrade(grade);
  const gradeMeta = NAVIGATOR_POWER_GRADES[normGrade] || NAVIGATOR_POWER_GRADES.novice;

  const effWpB = actor ? _charBonusOf(actor, "wp", wpBonus) : (Number(wpBonus) || 0);
  const effPerB = actor ? _charBonusOf(actor, "per", perBonus) : (Number(perBonus) || 0);
  const effAgB = agBonus != null
    ? (Number(agBonus) || 0)
    : (actor ? _charBonusOf(actor, "ag", 4) : 4);
  const effDos = Math.max(1, Math.floor(Number(dos) || 1));
  const vars = { wpBonus: effWpB, perBonus: effPerB, agBonus: effAgB, dos: effDos };

  const rawEffects = itemSys.effects?.grades ? itemSys.effects : (baseSys.effects || itemSys.effects || {});
  const gradeBlock = rawEffects?.grades?.[normGrade] || rawEffects || {};

  const opposed = resolveNavigatorOpposedSpec(powerOrItem);
  const targetScope = String(gradeBlock.targetScope || rawEffects.targetScope || "self");
  const { durationRounds, durationLabel } = _resolveDuration(gradeBlock.duration || rawEffects.duration, vars);

  const testMods = (Array.isArray(gradeBlock.testMods) ? gradeBlock.testMods : []).map(tm => ({
    scope: String(tm.scope || "all"),
    mod: Number(tm.mod) || 0,
    adv: Boolean(tm.adv),
    dis: Boolean(tm.dis),
    label: String(tm.label || powerName)
  }));
  const charValueBonuses = (Array.isArray(gradeBlock.charValueBonuses) ? gradeBlock.charValueBonuses : [])
    .filter(cb => cb?.stat && Number(cb.value))
    .map(cb => ({ stat: String(cb.stat).toLowerCase(), value: Number(cb.value) }));
  const charBonuses = (Array.isArray(gradeBlock.charBonuses) ? gradeBlock.charBonuses : [])
    .filter(cb => cb?.stat && Number(cb.value))
    .map(cb => ({ stat: String(cb.stat).toLowerCase(), value: Number(cb.value) }));

  const armourAll = Number(gradeBlock.armourAll) || 0;
  const initMod = _resolveSimpleMath(gradeBlock.initMod || 0, vars);
  const speedMod = _resolveSimpleMath(gradeBlock.speedMod || 0, vars);
  const extraReactions = Math.max(0, Math.floor(Number(gradeBlock.extraReactions) || 0));
  const fearRating = Math.max(0, Math.floor(Number(gradeBlock.fearRating) || 0));
  const phenomenaMod = Number(gradeBlock.phenomenaMod) || 0;
  const fatigueSelf = Math.max(0, Math.floor(Number(gradeBlock.fatigueSelf) || 0));
  const clearFatigue = Math.max(0, Math.floor(Number(gradeBlock.clearFatigue) || 0));
  const warpShock = gradeBlock.warpShock ? { ...gradeBlock.warpShock } : null;
  const specialTags = [...new Set(Array.isArray(gradeBlock.specialTags) ? gradeBlock.specialTags : [])];
  const weaponProps = [...new Set(Array.isArray(gradeBlock.weaponProps) ? gradeBlock.weaponProps : [])];

  const damageRaw = gradeBlock.damage || itemSys.damage || "";
  const damage = _resolveDamageFormula(damageRaw, vars);
  const damageType = String(gradeBlock.damageType || itemSys.damageType || (damage ? "energy" : ""));
  const penetration = Math.max(0, Math.floor(Number(gradeBlock.penetration ?? itemSys.penetration) || 0));

  const conditions = (Array.isArray(gradeBlock.conditions) ? gradeBlock.conditions : [])
    .filter(c => c?.key)
    .map(c => ({
      key: String(c.key),
      rounds: c.rounds ? _resolveDamageFormula(String(c.rounds), vars) : "",
      resistChar: String(c.resistChar || ""),
      resistMod: Number(c.resistMod) || 0,
      note: String(c.note || "")
    }));

  // Сборка Foundry ActiveEffect changes (`wda.*`)
  const changes = [];
  for (const cb of charBonuses) {
    changes.push({ key: `wda.char.${cb.stat}.unnatural`, mode: AE_ADD, value: String(cb.value) });
  }
  for (const cb of charValueBonuses) {
    changes.push({ key: `wda.char.${cb.stat}.mod`, mode: AE_ADD, value: String(cb.value) });
  }
  if (armourAll) changes.push({ key: "wda.armour.all", mode: AE_ADD, value: String(armourAll) });
  if (initMod) changes.push({ key: "wda.init", mode: AE_ADD, value: String(initMod) });
  if (speedMod) changes.push({ key: "wda.speed", mode: AE_ADD, value: String(speedMod) });
  if (extraReactions > 0) changes.push({ key: "wda.reactions", mode: AE_ADD, value: String(extraReactions) });
  if (fearRating > 0) changes.push({ key: "wda.fear", mode: AE_UPGRADE, value: String(fearRating) });

  const hasAeEffect = Boolean(
    changes.length || testMods.length || phenomenaMod || specialTags.length
  );
  const activeEffectData = hasAeEffect
    ? {
        name: `${powerName.split("/")[0].trim()} (${gradeMeta.label})`,
        img: String(powerOrItem?.img || "icons/svg/eye.svg"),
        disabled: false,
        duration: durationRounds ? { rounds: durationRounds } : {},
        changes,
        flags: {
          [NS]: {
            navigatorPower: {
              powerName,
              grade: normGrade,
              gradeLabel: gradeMeta.label,
              targetScope,
              dos: effDos,
              durationLabel
            },
            psyEffect: {
              sourceKind: "navigator",
              powerName: `${powerName.split("/")[0].trim()} (${gradeMeta.label})`,
              targetScope,
              testMods: testMods.map(tm => ({ ...tm, formula: "" })),
              rerollRule: "",
              phenomenaMod,
              fearRating,
              extraReactions,
              specialTags
            }
          }
        }
      }
    : null;

  // Компактные сводные бейджи и заметки
  const summaryChips = [];
  const notes = [];
  if (opposed) {
    summaryChips.push({ tone: "warn", text: `Встречный: ${opposed.label}` });
  }
  if (damage) {
    summaryChips.push({ tone: "danger", text: `Урон: ${damage}${penetration ? ` (Pen ${penetration})` : ""}` });
  }
  for (const cb of charValueBonuses) {
    const abbr = CHARACTERISTICS[cb.stat]?.abbr || cb.stat.toUpperCase();
    summaryChips.push({ tone: cb.value > 0 ? "buff" : "debuff", text: `${abbr} ${_sgn(cb.value)}` });
  }
  for (const cb of charBonuses) {
    const abbr = CHARACTERISTICS[cb.stat]?.abbr || cb.stat.toUpperCase();
    summaryChips.push({ tone: "buff", text: `Unnatural ${abbr} ${_sgn(cb.value)}` });
  }
  if (armourAll) summaryChips.push({ tone: armourAll > 0 ? "buff" : "debuff", text: `Броня ${_sgn(armourAll)} AP` });
  if (initMod) summaryChips.push({ tone: initMod > 0 ? "buff" : "debuff", text: `Инициатива ${_sgn(initMod)}` });
  if (speedMod) summaryChips.push({ tone: speedMod > 0 ? "buff" : "debuff", text: `Скорость ${_sgn(speedMod)}` });
  if (extraReactions) summaryChips.push({ tone: "buff", text: `+${extraReactions} Реакция` });
  if (fearRating) summaryChips.push({ tone: "danger", text: `Страх (${fearRating})` });
  for (const tm of testMods) {
    const sc = NAV_SCOPE_LABELS[tm.scope] || tm.scope;
    const bits = [];
    if (tm.mod) bits.push(_sgn(tm.mod));
    if (tm.adv) bits.push("Преимущ.");
    if (tm.dis) bits.push("Помеха");
    if (bits.length) {
      summaryChips.push({ tone: (tm.mod >= 0 && !tm.dis) ? "buff" : "debuff", text: `${sc}: ${bits.join(" / ")}` });
    }
  }
  for (const cnd of conditions) {
    const cLabel = CONDITIONS_DEF[cnd.key]?.label || cnd.key;
    summaryChips.push({ tone: "debuff", text: cnd.rounds ? `${cLabel} (${cnd.rounds} р.)` : cLabel });
  }
  if (clearFatigue) summaryChips.push({ tone: "heal", text: `Снятие Усталости: −${clearFatigue}` });
  if (fatigueSelf) {
    summaryChips.push({ tone: "warn", text: `Усталость Навигатора +${fatigueSelf}` });
    notes.push(`Навигатор получает +${fatigueSelf} Усталости.`);
  }
  if (warpShock) {
    if (warpShock.corruptionFormula) notes.push(`Варп-отдача: ${warpShock.corruptionFormula} Порчи (${warpShock.trigger || "риск"}).`);
    if (warpShock.blockSafePsyMode) notes.push(`Цель не может применять психосилы в Безопасном режиме (+${warpShock.extraPhenomenaMod || 0} к Феноменам).`);
    if (warpShock.avertedBonus) notes.push(`Отвернувшиеся/не знающие о Навигаторе получают +${warpShock.avertedBonus} ко встречному тесту.`);
  }
  if (durationLabel && durationLabel !== "Мгновенно") {
    summaryChips.push({ tone: "info", text: `Длит.: ${durationLabel}` });
  }

  return {
    powerName,
    grade: normGrade,
    gradeLabel: gradeMeta.label,
    opposed,
    effects: {
      targetScope,
      duration: String(gradeBlock.duration || rawEffects.duration || "instant"),
      testMods,
      charValueBonuses,
      charBonuses,
      armourAll,
      initMod,
      speedMod,
      extraReactions,
      conditions,
      damage,
      damageType,
      penetration,
      weaponProps,
      fearRating,
      warpShock,
      fatigueSelf,
      clearFatigue,
      phenomenaMod,
      specialTags
    },
    changes,
    activeEffectData,
    conditions,
    damage,
    damageType,
    penetration,
    weaponProps,
    fearRating,
    warpShock,
    summaryChips,
    targetScope,
    durationRounds,
    durationLabel,
    notes
  };
}

/**
 * Построить HTML-кнопку встречного теста / сопротивления для Силы Навигатора.
 * Совместима с существующим `rollPsyOpposed` (класс `.wh-psy-oppose-btn` + `data-is-psy="0"`)
 * и помечена классом `.wh-nav-oppose-btn`.
 */
export function buildNavigatorOpposedButtonHtml(powerOrItem, {
  casterUuid = "",
  casterDeg = 1,
  casterThreshold = 0,
  grade = "novice",
  targetUuid = ""
} = {}) {
  const opp = resolveNavigatorOpposedSpec(powerOrItem);
  if (!opp || !opp.char) return "";
  const canonical = findNavigatorPowerSpec(powerOrItem);
  const powerName = String(
    (typeof powerOrItem === "string" ? powerOrItem : powerOrItem?.name) || canonical?.name || "Сила навигатора"
  );
  const normGrade = normalizeNavigatorGrade(grade);
  const mod = Number(opp.mod) || 0;
  const deg = Math.max(1, Math.floor(Number(casterDeg) || 1));
  const thr = Number(casterThreshold) || 0;
  const charAbbr = CHARACTERISTICS[opp.char]?.abbr || String(opp.char).toUpperCase();
  const label = opp.label || `${charAbbr}${_sgn(mod)}`;

  return `<div class="roll-damage-section nav-opposed">
    <div class="roll-section-head">Встречный тест${opp.safe ? " (безопасный)" : ""}: цель — <b>${esc(label)}</b></div>
    <button class="wh-psy-oppose-btn wh-nav-oppose-btn" type="button"
      data-is-psy="0" data-is-nav="1"
      data-caster="${esc(casterUuid)}"
      data-power="${esc(powerName)}"
      data-grade="${esc(normGrade)}"
      data-deg="${deg}"
      data-threshold="${thr}"
      data-char="${esc(opp.char)}"
      data-skill="${esc(opp.skill || "")}"
      data-mod="${mod}"
      data-safe="${opp.safe ? 1 : 0}"${targetUuid ? ` data-target-uuid="${esc(targetUuid)}"` : ""}>
      👁️ Сопротивление цели: ${esc(label)}
    </button>
  </div>`;
}

/**
 * Построить 1-клик кнопку `.wh-nav-apply-btn` с XSS-экранированным JSON-пейлоадом
 * для наложения ActiveEffect / состояний / снятия усталости Силы Навигатора.
 */
export function buildNavigatorApplyEffectButtonHtml(powerOrItem, evalRes = null, {
  casterUuid = "",
  targetUuids = [],
  grade = "novice",
  dos = 1,
  wpBonus = 4,
  perBonus = 4,
  actor = null
} = {}) {
  const ev = evalRes || evaluateNavigatorPowerEffect(powerOrItem, { grade, dos, wpBonus, perBonus, actor });
  const hasApplicable = Boolean(
    ev.activeEffectData ||
    ev.conditions?.length ||
    ev.effects?.clearFatigue > 0 ||
    ev.fearRating > 0
  );
  if (!hasApplicable) return "";

  const cleanTargets = Array.isArray(targetUuids)
    ? [...new Set(targetUuids.filter(u => typeof u === "string" && u))]
    : [];
  const payload = {
    powerName: ev.powerName,
    grade: ev.grade,
    gradeLabel: ev.gradeLabel,
    casterUuid: String(casterUuid || ""),
    targetScope: ev.targetScope,
    durationRounds: ev.durationRounds,
    durationLabel: ev.durationLabel,
    activeEffectData: ev.activeEffectData,
    conditions: ev.conditions,
    clearFatigue: ev.effects?.clearFatigue || 0,
    fearRating: ev.fearRating || 0,
    warpShock: ev.warpShock
  };
  const isHostile = ev.targetScope === "enemies";
  const durTag = ev.durationLabel && ev.durationLabel !== "Мгновенно" ? ` (${ev.durationLabel})` : "";
  const label = isHostile
    ? `👁️ Наложить эффект Навигатора${durTag}`
    : `✨ Применить эффект Навигатора${durTag}`;

  return `<button type="button" class="wh-nav-apply-btn ${isHostile ? "wh-psy-btn-debuff" : "wh-psy-btn-buff"}"
    data-nav-scope="${esc(ev.targetScope)}"
    data-nav-grade="${esc(ev.grade)}"
    data-nav-targets="${esc(JSON.stringify(cleanTargets))}"
    data-nav-payload="${esc(JSON.stringify(payload))}">
    ${esc(label)}
  </button>`;
}

/**
 * Сводный билдер чипов, кнопки сопротивления и кнопки применения эффекта
 * для карточки активации Силы Навигатора (`sheets/character/powers.mjs`).
 */
export function buildNavigatorActionButtonsHtml(powerOrItem, {
  grade = "novice",
  dos = 1,
  wpBonus = 4,
  perBonus = 4,
  agBonus = null,
  actor = null,
  casterUuid = "",
  casterDeg = null,
  casterThreshold = 0,
  targetUuid = "",
  targetUuids = [],
  evalRes = null
} = {}) {
  const effDeg = casterDeg != null ? casterDeg : dos;
  const ev = evalRes || evaluateNavigatorPowerEffect(powerOrItem, {
    grade, dos: effDeg, wpBonus, perBonus, agBonus, actor
  });
  const chipsHtml = ev.summaryChips.length
    ? `<div class="wh-psy-chips wh-nav-chips">${ev.summaryChips.map(ch =>
        `<span class="wh-psy-chip wh-psy-chip-${esc(ch.tone)}">${esc(ch.text)}</span>`
      ).join("")}</div>`
    : "";
  const oppHtml = buildNavigatorOpposedButtonHtml(powerOrItem, {
    casterUuid,
    casterDeg: effDeg,
    casterThreshold,
    grade: ev.grade,
    targetUuid
  });
  const applyHtml = buildNavigatorApplyEffectButtonHtml(powerOrItem, ev, {
    casterUuid,
    targetUuids,
    grade: ev.grade
  });
  const notesHtml = ev.notes.length
    ? `<div class="roll-threshold" style="font-size:0.8em;opacity:0.9;">${ev.notes.map(esc).join(" · ")}</div>`
    : "";

  if (!chipsHtml && !oppHtml && !applyHtml && !notesHtml) return "";
  return `<div class="wh-nav-actions">${chipsHtml}${oppHtml}${applyHtml ? `<div class="wh-psy-actions roll-defense-btns">${applyHtml}</div>` : ""}${notesHtml}</div>`;
}
