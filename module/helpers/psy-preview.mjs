// module/helpers/psy-preview.mjs
// Чистые функции превью порога психотеста и бейджей автоматизации психосилы
// (листовой модуль без зависимостей от sheets/apps/combat).

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { DAMAGE_TYPES } from "../constants/items.mjs";

const DMG_SHORT = Object.freeze({
  energy: "E", impact: "I", rending: "R", blast: "X", chemical: "Ch"
});

const PSY_CONDITIONS_MAP = Object.freeze({
  bleeding:       "Кровотечение",
  haemorrhaging:  "Обескровливание",
  stunned:        "Оглушён",
  fatigued:       "Усталость",
  poisoned:       "Отравление",
  prone:          "Повален",
  unconscious:    "Без сознания",
  blinded:        "Ослеплён",
  deafened:       "Оглох",
  burning:        "Горение",
  radiation:      "Радиация",
  hallucinogenic: "Галлюцинации",
  pinned:         "Подавлен",
  crippling:      "Калечение",
  addicted:       "Зависимость",
  frenzied:       "Ярость",
  helpless:       "Беспомощен",
  stupor:         "Ступор",
  nullField:      "Нуль-поле"
});

const PSY_TEST_MOD_SCOPES = Object.freeze({
  all:          "Все тесты",
  attack:       "Атаки (WS/BS)",
  evade:        "Избегание (Укл./Пар.)",
  fear:         "Страх / Мораль",
  stealth:      "Скрытность",
  awareness:    "Бдительность",
  command:      "Командование",
  intimidate:   "Запугивание",
  psyniscience: "Психонаука",
  psy:          "Психотесты",
  ws:           "WS (Рукопашный)",
  bs:           "BS (Стрелковый)",
  s:            "S (Сила)",
  t:            "T (Стойкость)",
  ag:           "Ag (Ловкость)",
  int:          "Int (Интеллект)",
  per:          "Per (Восприятие)",
  wp:           "WP (Воля)",
  fel:          "Fel (Товарищество)"
});

const PSY_REROLL_RULES = Object.freeze({
  "":          "— нет —",
  fail:        "Переброс провалов",
  pass:        "Переброс успехов (враг)",
  all1:        "Замена кубов на 1",
  all10:       "Замена кубов на 10",
  damage:      "Переброс урона",
  phenomena:   "Переброс Феномена"
});

function charAbbr(key) {
  if (!key) return "";
  if (key === "psyniscience") return "Псин";
  if (key === "logic") return "Лог";
  if (key === "cor") return "Cor";
  return CHARACTERISTICS[key]?.abbr ?? String(key).toUpperCase();
}

function signedNum(n) {
  const v = Number(n) || 0;
  return v >= 0 ? `+${v}` : `−${Math.abs(v)}`;
}

function signedValOrFormula(num, formula) {
  const f = String(formula || "").trim();
  if (f) return /^[+−-]/.test(f) ? f : `+${f}`;
  const v = Number(num) || 0;
  return v ? signedNum(v) : "";
}

/**
 * Вычисляет характеристику/навык и превью порога психотеста (при эPR = тPR),
 * полностью совпадая с `PsyMixin._resolvePsyCastAttr` в `psy.mjs`.
 */
export function resolvePsyCastPreview(actorSys, powerSys) {
  const s = powerSys || {};
  const aSys = actorSys || {};
  let key = s.testChar || "wp";
  if (s.discipline === "divination" && (key === "per" || !s.testChar)) key = "psyniscience";

  const skillTotal = (skKey, baseChar) => {
    const sk = aSys.skills?.[skKey];
    if (sk && sk.total !== undefined && sk.total !== null && Number.isFinite(Number(sk.total))) {
      return Number(sk.total);
    }
    const rankBon = SKILL_RANKS[sk?.rank ?? "untrained"]?.bonus ?? -20;
    const baseVal = Number(aSys.characteristics?.[baseChar]?.total) || 0;
    return baseVal + rankBon + (Number(sk?.misc) || 0);
  };

  let baseVal = 0;
  let abbr = "";
  let fullLabel = "";
  if (key === "psyniscience") {
    baseVal = skillTotal("psyniscience", "per");
    abbr = "Псин";
    fullLabel = "Псинаука";
  } else if (key === "logic") {
    baseVal = skillTotal("logic", "int");
    abbr = "Лог";
    fullLabel = "Логика";
  } else if (key === "cor") {
    baseVal = Number(aSys.corruption?.value) || 0;
    abbr = "Cor";
    fullLabel = "Порча";
  } else {
    baseVal = Number(aSys.characteristics?.[key]?.total) || 0;
    abbr = CHARACTERISTICS[key]?.abbr ?? String(key).toUpperCase();
    fullLabel = CHARACTERISTICS[key]?.label ?? abbr;
  }

  const tpr = Number(aSys.psyker?.currentRating) || 0;
  const mod = Number(s.testMod) || 0;
  const threshold = baseVal + 5 * tpr + mod;
  return { key, baseVal, abbr, fullLabel, tpr, mod, threshold };
}

/**
 * Чистая функция (без глобалов Foundry): возвращает компактные бейджи
 * всех активных автоматизируемых механик психосилы для Листа предмета и Актёра.
 * @param {object} sys system-данные предмета psychicPower
 * @returns {Array<{kind:string, text:string, tip:string}>}
 */
export function summarizePsyPowerBadges(sys) {
  const s = sys || {};
  const ef = s.effects || {};
  const out = [];
  const push = (kind, text, tip = text) => {
    if (text) out.push({ kind, text, tip });
  };

  // 1. Основной боевой урон + Pen
  if (s.damage) {
    const dt = DMG_SHORT[s.damageType] || "E";
    const sub = s.damageSubtype ? `(${s.damageSubtype})` : "";
    const pen = String(s.penFormula || "").trim() || (Number(s.penetration) > 0 ? String(s.penetration) : "");
    const penPart = pen ? ` · Pen ${pen}` : "";
    push("dmg", `⚔ ${s.damage} ${dt}${sub}${penPart}`, `Урон ${s.damage} ${DAMAGE_TYPES[s.damageType] || ""}${sub}${pen ? `, пробитие ${pen}` : ""}`);
  }

  // 2. Урон в характеристику
  if (s.charDamageStat && s.charDamageFormula) {
    const ca = charAbbr(s.charDamageStat);
    push("dmg", `💀 −${s.charDamageFormula} ${ca}`, `Урон в характеристику ${ca}: ${s.charDamageFormula}`);
  }

  // 3. Встречный тест цели
  if (s.opposed?.char) {
    const oc = charAbbr(s.opposed.char);
    const om = Number(s.opposed.mod) || 0;
    const omStr = om ? signedNum(om) : "+0";
    const safe = s.opposed.safe ? " vss" : "";
    push("ctrl", `⚖ vs ${oc}${omStr}${safe}`, `Встречный тест цели: ${oc}${omStr}${s.opposed.safe ? " (безопасный vss)" : ""}`);
  }

  // 4. Усиление оружия / Психоклинок
  const wb = ef.weaponBuff;
  if (wb?.enabled) {
    const parts = [];
    const dmgB = signedValOrFormula(wb.damageMod, wb.damageFormula);
    if (dmgB) parts.push(`${dmgB} Ур`);
    const penB = signedValOrFormula(wb.penMod, wb.penFormula);
    if (penB) parts.push(`${penB} Пб`);
    if (Number(wb.rangeMod)) parts.push(`${signedNum(wb.rangeMod)}м`);
    const props = (wb.addProps || []).map(p => WEAPON_PROPERTIES[p.key]?.en || WEAPON_PROPERTIES[p.key]?.label || p.key);
    if (props.length) parts.push(props.slice(0, 2).join(", ") + (props.length > 2 ? ` +${props.length - 2}` : ""));
    const body = parts.length ? parts.join(" · ") : "активно";
    push("buff", `🗡 Оружие ${body}`, `Усиление оружия: ${body}`);
  }

  // 5. Защита: Броня / Силовое поле / Аблативные раны
  const arm = String(ef.armourFormula || "").trim() || (Number(ef.armourAll) > 0 ? String(ef.armourAll) : "");
  if (arm) {
    const armStr = /^[+−-]/.test(arm) ? arm : `+${arm}`;
    push("def", `🛡 ${armStr} ОБ`, `Естественная броня на все зоны: ${armStr} AP`);
  }
  if (ef.forceFieldFormula) {
    push("def", `✨ Поле 1-(${ef.forceFieldFormula})`, `Силовое поле с рейтингом 1–(${ef.forceFieldFormula})`);
  }
  if (ef.ablativeFormula) {
    push("def", `🛡 Аблат. ${ef.ablativeFormula}`, `Аблативные раны: ${ef.ablativeFormula}`);
  }

  // 6. Исцеление / Очищение
  if (ef.healFormula) {
    push("heal", `💚 Лечение ${ef.healFormula}`, `Восстановление Ран: ${ef.healFormula}`);
  }
  if (ef.clearFatigue) {
    const cf = ef.clearFatigue === "all" ? "всю" : ef.clearFatigue;
    push("heal", `🌿 −Уст. ${cf}`, `Снимает Усталость: ${cf}`);
  }
  if (Array.isArray(ef.clearConditions) && ef.clearConditions.length) {
    const names = ef.clearConditions.map(k => PSY_CONDITIONS_MAP[k] || k);
    const short = names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
    push("heal", `🩹 Снять: ${short}`, `Снимает состояния: ${names.join(", ")}`);
  }

  // 7. Характеристики (Unnatural и +/-)
  const unList = [];
  if (ef.charBonusStat && Number(ef.charBonusValue)) {
    unList.push(`${charAbbr(ef.charBonusStat)} ${signedNum(ef.charBonusValue)}`);
  }
  for (const cb of (ef.charBonuses || [])) {
    const v = signedValOrFormula(cb.value, cb.formula);
    if (cb.stat && v) unList.push(`${charAbbr(cb.stat)} ${v}`);
  }
  if (unList.length) {
    push("buff", `💪 Unnat. ${unList.join(", ")}`, `Сверхъестественные характеристики: ${unList.join(", ")}`);
  }

  const valList = [];
  for (const cv of (ef.charValueBonuses || [])) {
    const v = signedValOrFormula(cv.value, cv.formula);
    if (cv.stat && v) valList.push(`${v} ${charAbbr(cv.stat)}`);
  }
  if (valList.length) {
    push("buff", `▲ ${valList.join(", ")}`, `Модификаторы характеристик: ${valList.join(", ")}`);
  }

  // 8. Скорость / Полёт / Инициатива / Раны / Реакции / Размер
  if (ef.flyerFormula) {
    push("buff", `🪽 Полёт (${ef.flyerFormula})`, `Полёт со скоростью ${ef.flyerFormula}`);
  }
  const spd = signedValOrFormula(ef.speedMod, ef.speedFormula);
  if (spd) push("buff", `🏃 SPD ${spd}`, `Модификатор скорости (SPD): ${spd}`);
  const ini = signedValOrFormula(ef.initMod, ef.initFormula);
  if (ini) push("buff", `⚡ Иниц. ${ini}`, `Модификатор инициативы: ${ini}`);
  const wnd = signedValOrFormula(ef.woundsBonus, ef.woundsFormula);
  if (wnd) push("buff", `❤ Раны ${wnd}`, `Бонус к максимуму Ран: ${wnd}`);
  if (Number(ef.extraReactions)) {
    push("buff", `↺ ${signedNum(ef.extraReactions)} Реакц.`, `Дополнительные реакции за раунд: ${signedNum(ef.extraReactions)}`);
  }
  if (Number(ef.sizeMod)) {
    push("buff", `📏 Размер ${signedNum(ef.sizeMod)}`, `Модификатор Размера: ${signedNum(ef.sizeMod)}`);
  }

  // 9. Состояния и Страх
  for (const ic of (ef.inflictConditions || [])) {
    if (!ic?.key) continue;
    const lbl = PSY_CONDITIONS_MAP[ic.key] || ic.key;
    const meta = [];
    if (ic.resistChar) {
      const rm = Number(ic.resistMod) || 0;
      meta.push(`${charAbbr(ic.resistChar)}${rm >= 0 ? `+${rm}` : `−${Math.abs(rm)}`}`);
    }
    if (ic.rounds) meta.push(`${ic.rounds}р`);
    else if (ic.level) meta.push(`ур.${ic.level}`);
    const suf = meta.length ? ` (${meta.join(", ")})` : "";
    push("ctrl", `⚡ ${lbl}${suf}`, `Накладывает «${lbl}»${suf}${ic.note ? ` — ${ic.note}` : ""}`);
  }

  const fear = String(ef.fearFormula || "").trim() || (Number(ef.fearRating) > 0 ? String(ef.fearRating) : "");
  if (fear) {
    push("ctrl", `👁 Страх ${fear}${ef.fearAura ? " (аура)" : ""}`, `Рейтинг Страха: ${fear}${ef.fearAura ? " (проверка окружению)" : ""}`);
  }

  // 10. Модификаторы тестов и Перебросы
  for (const tm of (ef.testMods || [])) {
    if (!tm?.scope) continue;
    const scopeLbl = tm.label || PSY_TEST_MOD_SCOPES[tm.scope] || tm.scope;
    const modStr = signedValOrFormula(tm.mod, tm.formula);
    const advStr = tm.adv ? "Преим." : (tm.dis ? "Помеха" : "");
    const tail = [modStr, advStr].filter(Boolean).join(" ");
    if (tail) push("mod", `🎯 ${scopeLbl} ${tail}`, `Модификатор тестов (${PSY_TEST_MOD_SCOPES[tm.scope] || tm.scope}): ${tail}`);
  }
  if (ef.rerollRule && PSY_REROLL_RULES[ef.rerollRule]) {
    push("mod", `🎲 ${PSY_REROLL_RULES[ef.rerollRule]}`, `Правило переброса: ${PSY_REROLL_RULES[ef.rerollRule]}`);
  }

  // 11. Варп / Вуаль / Феномены / Порча / Безумие / Усталость / Цикл
  if (Number(ef.veilDelta)) {
    const vd = Number(ef.veilDelta);
    push("warp", `🌀 Вуаль ${vd > 0 ? `+${vd}` : `−${Math.abs(vd)}`}`, `Сдвиг Вуали: ${vd > 0 ? `+${vd}` : `−${Math.abs(vd)}`}`);
  }
  if (Number(ef.phenomenaMod)) {
    push("warp", `🌀 Феном. ${signedNum(ef.phenomenaMod)}`, `Модификатор бросков Феноменов: ${signedNum(ef.phenomenaMod)}`);
  }
  if (ef.corTarget) push("warp", `☣ +${ef.corTarget} Cor`, `Порча цели: +${ef.corTarget}`);
  if (ef.corGain) push("warp", `☣ +${ef.corGain} Cor (себе)`, `Порча псайкеру: +${ef.corGain}`);
  if (ef.insanityTarget) push("warp", `🧠 +${ef.insanityTarget} Ins`, `Безумие цели: +${ef.insanityTarget}`);
  if (ef.fatigueTarget) push("ctrl", `😓 +${ef.fatigueTarget} Уст.`, `Усталость цели: +${ef.fatigueTarget}`);
  if (ef.fatigueSelf) push("warp", `😓 +${ef.fatigueSelf} Уст. (себе)`, `Усталость псайкеру: +${ef.fatigueSelf}`);
  if (Number(s.cycle) > 0) {
    push("warp", `♻ Цикл (${s.cycle})`, `Цикл (${s.cycle}): бесплатное поддержание при эPR ≥ ${s.cycle}`);
  }

  return out;
}
