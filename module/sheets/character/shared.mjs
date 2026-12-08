// module/sheets/character/shared.mjs — общие хелперы листа персонажа (рефакторинг 2026-10-26)
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { resolveCultureFx } from "../../constants/legions.mjs";
import { POSSESSION_GIFTS } from "../../constants/possession.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF, SKILL_SPECIALTY_RU, ruSpecialty } from "../../constants/skills.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import { parsePsyProps } from "../../combat/psy-formula.mjs";
import { resolveCharFormula } from "../../helpers/utils.mjs";
import { CONDITIONS_DEF } from "../sheet-helpers.mjs";
import { TALENT_LIBRARY } from "../../constants/talents-library.mjs";
import { TRAIT_LIBRARY } from "../../constants/traits-library.mjs";
import { gearTextRu } from "../../constants/gear-localization.mjs";
import { esc } from "../../helpers/html.mjs";
export { gearNameRu } from "../../constants/gear-localization.mjs";

export { WhDialog as Dialog } from "../../helpers/dialog.mjs";

// 9 основных характеристик, в которые Мастер создания кидает 2d10 (корник вахи).
// Влияние (inf) сюда не входит — оно от arch.infRoll.
// Расы со своей палитрой листа (cog-xenos.css).
export const XENO_THEMES = new Set(["azuriane","drukhari","ynnari","harlequin","exodite","halfEldar","sslyth","squat","ogryn","ratling","beastman","harpy","naga","splice","replicant","yigori"]);
export const CREATION_ROLL_CHARS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];

// Псевдонимы коротких имён талантов из данных рас/архетипов → имена в библиотеке
// (по англ. части, в нижнем регистре). Покрывает расхождения «Minion» →
// «Minion of Chaos», дефисы, мн.ч. и опечатки.
export const TALENT_ALIAS = {
  "minion":               "minion of chaos",
  "erudite infernal":     "erudite-infernal",
  "clues from the crowd": "clues from the crowds",
  "sure stitch":          "sure strike"
};

// Отображение исходных книжных строк в мастере. Машинные имена не меняем:
// они по-прежнему используются для поиска и выдачи предметов.
const _ruNameMap = library => new Map(library.map(entry => {
  const parts = String(entry?.name || "").split("/").map(x => x.trim());
  return parts.length > 1 ? [parts[0].toLowerCase().replace(/\s+/g, " ").trim(), parts.at(-1)] : null;
}).filter(Boolean));
const _RU_TALENTS = _ruNameMap(TALENT_LIBRARY);
const _RU_TRAITS = _ruNameMap(TRAIT_LIBRARY);

export function displayName(raw) {
  const parts = String(raw || "").split("/").map(x => x.trim()).filter(Boolean);
  return parts.length > 1 ? parts.at(-1) : (parts[0] || "");
}

export function ruTalentEntry(raw) {
  const clean = String(raw || "").replace(/[.;]+$/g, "").trim();
  if (!clean) return "";
  if (clean.includes("/") && /[а-яё]/i.test(clean.split("/").at(-1))) return displayName(clean);
  const match = clean.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  const base = (match?.[1] || clean).trim();
  const spec = match?.[2] ? ` (${_ruInsideSpecs(match[2])})` : "";
  const key = _norm(base);
  const ru = _RU_TALENTS.get(key) || _RU_TALENTS.get(TALENT_ALIAS[key]);
  return ru ? `${ru}${spec}` : (match?.[2] ? `${base}${spec}` : clean);
}

let _talentLookupCache = null;
function _getTalentLookup() {
  if (_talentLookupCache) return _talentLookupCache;
  const byKey = new Map();
  for (const entry of TALENT_LIBRARY) {
    const parts = String(entry?.name || "").split("/").map(x => x.trim()).filter(Boolean);
    for (const part of parts) {
      const k = _norm(part);
      if (k && !byKey.has(k)) byKey.set(k, entry);
      const base = _norm(part.replace(/\s*\([^)]*\)\s*$/, ""));
      if (base && !byKey.has(base)) byKey.set(base, entry);
    }
  }
  _talentLookupCache = byKey;
  return byKey;
}

/**
 * Возвращает подробное описание таланта по книжной строке (для мастера создания и пикеров).
 */
export function describeTalentEntry(raw, extraDocs = []) {
  const clean = String(raw || "").replace(/[.;]+$/g, "").trim();
  if (!clean) return null;
  const match = clean.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  const base = (match?.[1] || clean).trim();
  const keys = [_norm(clean), _norm(base), TALENT_ALIAS[_norm(base)], TALENT_ALIAS[_norm(clean)]].filter(Boolean);
  let doc = null;
  if (Array.isArray(extraDocs) && extraDocs.length) {
    for (const d of extraDocs) {
      const parts = String(d?.name || "").split("/").map(x => _norm(x));
      if (parts.some(p => keys.includes(p) || keys.includes(_norm(p.replace(/\s*\([^)]*\)\s*$/, ""))))) {
        doc = d;
        break;
      }
    }
  }
  if (!doc) {
    const cache = _getTalentLookup();
    for (const k of keys) {
      if (cache.has(k)) { doc = cache.get(k); break; }
    }
  }
  const sys = doc?.system || {};
  const benefit = String(sys.benefit || sys.description || sys.notes || "").trim();
  return {
    raw: clean,
    ruName: ruTalentEntry(clean),
    fullName: String(doc?.name || "").trim(),
    tier: Number(sys.tier) || 0,
    requirement: String(sys.requirement || "").trim(),
    aptitudes: Array.isArray(sys.aptitudes) ? sys.aptitudes : [],
    benefit
  };
}

export function ruTalentString(raw) {
  const entries = []; let depth = 0, current = "";
  for (const char of String(raw || "")) {
    if (char === "(") depth++;
    else if (char === ")") depth = Math.max(0, depth - 1);
    if (char === "," && depth === 0) { entries.push(current); current = ""; }
    else current += char;
  }
  if (current.trim()) entries.push(current);
  return entries.map(entry => entry.split(/\s+или\s+/).map(part => {
    if (!part.includes("/") || /[а-яё]/i.test(part)) return ruTalentEntry(part);
    return part.split(/\s*\/\s*/).map(ruTalentEntry).join(" или ");
  }).join(" или ")).join(", ");
}

export function ruTraitEntry(raw) {
  const clean = String(raw || "").trim();
  if (clean.includes("/") && /[а-яё]/i.test(clean.split("/").at(-1))) return displayName(clean);
  return _RU_TRAITS.get(_norm(clean.replace(/[.;]+$/g, ""))) || clean;
}

export function ruGearString(raw) {
  return gearTextRu(raw).split("/").map(x => x.trim()).filter(Boolean).join(" / ");
}

// Разделители вариантов выбора в данных: « или » и «/».
export const TALENT_CHOICE_SEP = /\s+или\s+|\s*\/\s*/i;
// Плейсхолдер невыбранной специализации группового навыка («любые N», стр. 5-21).
export const WILD_SPEC = "— выбери —";
// Специализации, в названии которых ЕСТЬ запятая — их нельзя резать по запятой
// (стр. 58: «Warp, Daemons and Psykers» — одно комбинированное знание, которое
// «может использоваться вместо любого из троих и подвигается как одно»).
export const COMBINED_SPECS = new Set([
  "warp, daemons and psykers",
  "варп, демоны и псайкеры"
]);

// ── Локализация навыков/специализаций для мастера (англ. данные → русский) ──
export const _EN_SKILL = {
  "acrobatics":"acrobatics","athletics":"athletics","awareness":"awareness","charm":"charm",
  "command":"command","commerce":"commerce","deceive":"deceive","dodge":"dodge","inquiry":"inquiry",
  "interrogate":"interrogate","intimidate":"intimidate","logic":"logic","medicae":"medicae",
  "parry":"parry","psyniscience":"psyniscience","scrutiny":"scrutiny","security":"security",
  "sleight of hand":"sleightOfHand","stealth":"stealth","survival":"survival","tech-use":"techUse","tech use":"techUse"
};
export const _EN_GROUP = {
  "common lore":"commonLore","com. lore":"commonLore","com lore":"commonLore","общие знания":"commonLore",
  "forbidden lore":"forbiddenLore","for. lore":"forbiddenLore","for lore":"forbiddenLore","запретные знания":"forbiddenLore",
  "scholastic lore":"scholasticLore","schol. lore":"scholasticLore","schol lore":"scholasticLore","ученые знания":"scholasticLore","учёные знания":"scholasticLore",
  "linguistics":"linguistics","лингвистика":"linguistics",
  "navigation":"navigation","navigate":"navigation","навигация":"navigation",
  "operate":"operate","управление":"operate",
  "trade":"trade","ремесло":"trade"
};
export const _SPEC_RU = {
  // Чувства
  "sight":"Зрение","hearing":"Слух","smell":"Обоняние","taste":"Вкус","touch":"Осязание","all":"Все",
  // Типы оружия
  "bolt":"Болтерное","flame":"Зажигательное","grav":"Гравитонное","las":"Лазерное","launcher":"Пусковое",
  "melta":"Мельта","plasma":"Плазма","power":"Силовое","shock":"Шоковое","chain":"Цепное","bow":"Лук",
  "solid projectile":"Твердотельное","primary":"Основное","primitive":"Примитивное","exotic":"Экзотическое",
  "flechette":"Флешетты","needle":"Игольное","needler":"Игольное","galvanic":"Гальваническое","rad":"Радиационное",
  "shuriken":"Сюрикеновое","splinter":"Осколочное","darklight":"Тёмносветовое","monofilament":"Моносетевое",
  "fusion":"Фузионное","prisma":"Призменное","wraithbone":"Психокостяное","vibro":"Вибро",
  // Сопротивления и мехадендриты
  "cold":"Холод","blindness":"Слепота","deafness":"Глухота","disease":"Болезни","fear":"Страх",
  "heat":"Жар","poison":"Яды","poisons":"Яды","psychic powers":"Психосилы","stun":"Оглушение","radiation":"Радиация",
  "weapon":"Оружейный","utility":"Служебный","optical":"Оптический","ballistic":"Баллистический","medicae":"Медицинский","manipulator":"Манипулятор",
  // Все знания, языки и ремёсла — из единого словаря constants/skills.mjs
  ...SKILL_SPECIALTY_RU
};
export const _norm = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
export function ruSpec(x) {
  const s = String(x || "").trim();
  const k = _norm(s);
  return _SPEC_RU[k] || ruSpecialty(s);
}
// Перевод содержимого скобок группового навыка: сохраняет комбинированные названия,
// переводит части через «,», «или», «/» и «и».
function _ruInsideSpecs(inside) {
  const s = String(inside || "").trim();
  if (!s) return "";
  if (COMBINED_SPECS.has(_norm(s))) return ruSpec(s);
  if (/люб/i.test(s) && !/,/.test(s)) return s;
  return s.split(/\s*,\s*/).map(chunk => {
    if (/люб/i.test(chunk)) return chunk.trim();
    if (/\s+или\s+/i.test(chunk)) return chunk.split(/\s+или\s+/i).map(p => ruSpec(p)).join(" или ");
    if (/\s*\/\s*/.test(chunk)) return chunk.split(/\s*\/\s*/).map(p => ruSpec(p)).join(" / ");
    return ruSpec(chunk);
  }).join(", ");
}
// Один элемент строки навыков → русский («Scholastic Lore (Chymistry или Numerology)» → «Ученые знания (Химия или Нумерология)»).
export function ruSkillEntry(str) {
  let s = String(str).trim();
  const rk = (s.match(/\+(\d+)/) || [])[1]; const suf = rk ? ` +${rk}` : "";
  s = s.replace(/\+\d+/, "").replace(/[.;]+$/, "").trim();
  const gm = s.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  if (gm) {
    const base = _norm(gm[1]); const inside = gm[2].trim();
    const gk = _EN_GROUP[base]; const sk = _EN_SKILL[base];
    const lbl = gk ? GROUP_SKILLS_DEF[gk]?.label : (sk ? SKILLS_DEF[sk]?.label : gm[1].trim());
    return `${lbl} (${_ruInsideSpecs(inside)})${suf}`;
  }
  const group = _EN_GROUP[_norm(s)];
  if (group) return `${GROUP_SKILLS_DEF[group]?.label || s}${suf}`;
  const sk = _EN_SKILL[_norm(s)];
  return (sk ? SKILLS_DEF[sk]?.label : s) + suf;
}
// Разбиение по « или » только на верхнем уровне (вне скобок), чтобы
// «Scholastic Lore (Chymistry или Numerology)» не рвалось пополам.
function _splitTopLevelOr(str) {
  const out = []; let d = 0, cur = "", i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (ch === "(") d++;
    else if (ch === ")") d = Math.max(0, d - 1);
    const m = d === 0 ? str.slice(i).match(/^\s+или\s+/i) : null;
    if (m) { out.push(cur); cur = ""; i += m[0].length; continue; }
    cur += ch; i++;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
// Полная строка навыков (через запятую, с учётом «или»/скобок) → русский.
export function ruSkillString(str) {
  if (!str) return "";
  // Разбиваем по запятым верхнего уровня (скобки не трогаем).
  const out = []; let d = 0, cur = "";
  for (const ch of String(str)) { if (ch === "(") d++; else if (ch === ")") d = Math.max(0, d - 1); if (ch === "," && d === 0) { out.push(cur); cur = ""; } else cur += ch; }
  if (cur.trim()) out.push(cur);
  return out.map(e => _splitTopLevelOr(e).map(p => ruSkillEntry(p)).join(" или ")).join(", ");
}

/**
 * Машинная культура легиона персонажа. Культура может быть от ДРУГОГО легиона,
 * чем геносемя (в системе это отдельные поля), поэтому берём именно её.
 */
/** Группа таланта (папка библиотеки корбука) — для правил культуры «группа:Имя». */
let _talGroup = null;
export function talentGroupOf(name) {
  if (!_talGroup) _talGroup = new Map(TALENT_LIBRARY.map(t => [String(t.name).toLowerCase(), t.folder || ""]));
  return _talGroup.get(String(name || "").toLowerCase()) || "";
}

export function cultFxOf(actor) {
  const gs = actor?.system?.geneSeed;
  if (!gs) return null;
  return resolveCultureFx(gs.cultureLegion || gs.legion, gs.cultureChapter || gs.chapter);
}

/**
 * Позиция окна-пикера: Foundry считает top по запрошенной высоте, а окно
 * потом дорастает содержимым и уезжает вниз за край экрана. Считаем сами:
 * ужимаем размер под окно браузера и центрируем.
 */
/**
 * Доводит окно-пикер по месту ПОСЛЕ отрисовки. Foundry считает top по
 * запрошенной высоте, а окно потом дорастает содержимым и уезжает вниз —
 * поэтому меряем фактический размер элемента и центрируем сами.
 * Заодно гасим Enter в строке поиска: диалог принимал его за нажатие
 * кнопки по умолчанию и закрывался.
 */
export function centerPicker(html) {
  const el = html.closest?.(".app, .application")?.[0] ?? html[0]?.closest?.(".app, .application");
  if (!el) return;
  requestAnimationFrame(() => {
    const h = Math.min(el.offsetHeight || 0, window.innerHeight - 40);
    const w = Math.min(el.offsetWidth  || 0, window.innerWidth  - 40);
    if (!h || !w) return;
    el.style.height = `${h}px`;
    el.style.top    = `${Math.max(10, Math.round((window.innerHeight - h) / 2))}px`;
    el.style.left   = `${Math.max(10, Math.round((window.innerWidth  - w) / 2))}px`;
  });
  html.find(".pick-search").on("keydown", ev => {
    if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); }
  });
}

export function pickerPos(width, height) {
  const w = Math.min(width, window.innerWidth - 40);
  const h = Math.min(height, window.innerHeight - 80);
  return {
    width: w, height: h,
    left: Math.max(10, Math.round((window.innerWidth - w) / 2)),
    top:  Math.max(10, Math.round((window.innerHeight - h) / 2))
  };
}

// ── Вспомогательная функция ───────────────────────────────────────────────────
export function _conditionLevelField(condition) {
  const def = CONDITIONS_DEF[condition];
  return def?.levelField || null;
}

/**
 * Лечение ран. В этой системе wounds.value — текущее здоровье (убывает при уроне),
 * wounds.critical — критический урон сверх нуля (растёт). Поэтому лечение сначала
 * убирает критический урон, затем восстанавливает текущие раны до максимума.
 * Возвращает объект апдейтов для actor.update().
 */
export function _computeWoundHealing(system, amount) {
  let value      = system.wounds?.value    ?? 0;
  let critical   = system.wounds?.critical ?? 0;
  const max      = system.wounds?.max      ?? 0;
  let heal       = Math.max(0, amount);

  if (critical > 0) {
    const h = Math.min(critical, heal);
    critical -= h;
    heal     -= h;
  }
  if (heal > 0) {
    value = max > 0 ? Math.min(max, value + heal) : value + heal;
  }
  return {
    "system.wounds.value":    value,
    "system.wounds.critical": critical
  };
}

/** Непоглощаемый урон в Раны: уменьшает текущие, переполнение → критический урон. */
export function _computeWoundDamage(system, amount) {
  let value    = system.wounds?.value    ?? 0;
  let critical = system.wounds?.critical ?? 0;
  const dmg    = Math.max(0, amount);
  if (value >= dmg) {
    value -= dmg;
  } else {
    critical += (dmg - value);
    value = 0;
  }
  const out = {
    "system.wounds.value":    value,
    "system.wounds.critical": critical
  };
  // Новый урон → снова можно оказать Первую Помощь.
  if (dmg > 0) out["system.wounds.firstAidUsed"] = false;
  return out;
}

/**
 * Уровень ранения по текущим Ранам:
 *  - critical>0 (Отрицательные Раны) → «critical»
 *  - потеряно > T.b×2 → «heavy»
 *  - иначе → «light» (в т.ч. без ранений)
 * Возвращает { key, label, lost, tb }.
 */
export function _woundLevel(system) {
  const value = system.wounds?.value    ?? 0;
  const max   = system.wounds?.max      ?? 0;
  const crit  = system.wounds?.critical ?? 0;
  const tb    = system.characteristics?.t?.bonus ?? 0;
  const lost  = Math.max(0, max - value);
  let key = "light";
  if (crit > 0)            key = "critical";
  else if (lost > tb * 2)  key = "heavy";
  const label = { light: "Лёгкое", heavy: "Тяжёлое", critical: "Критическое" }[key];
  return { key, label, lost, tb, crit };
}

/** Подставляет бонусы характеристик в формулу и берёт первую (формульную) часть. */
// Делегирует единому каноническому резолверу (utils). corB — бонус Порчи (Cor.b).
export function _resolveCharFormula(formula, chars, corB = 0) {
  return resolveCharFormula(formula, chars, corB);
}

// Парсит текст особых свойств профиля психосилы («Tearing, Felling (4), Blast (PR), Toxic (PR, 2d10+PR)»)
// в записи {key,rating,rating2,ratingF?,rating2F?} через единый движок psy-formula.mjs.
export function _parsePsyPropsText(text) {
  if (!text) return [];
  return parsePsyProps(text).map(e => ({ rating2: 0, ...e }));
}

/**
 * Формирует патч обновления психосилы при ручном переключении поддержания на листе,
 * сохраняя актуальные manifestedEPR/manifestedBPR/manifestedDoS при включении.
 */
export function buildPsySustainUpdate(actor, item, sustained) {
  const on = Boolean(sustained);
  if (!on) {
    return {
      "system.isSustained": false,
      "system.cycleFree": false
    };
  }
  const basePR = Number(actor?.system?.psyker?.rating) || 0;
  const curPR = Number(actor?.system?.psyker?.currentRating) || 0;
  const ePR = curPR || basePR;
  return {
    "system.isSustained": true,
    "system.cycleFree": false,
    "system.manifestedEPR": Number(item?.system?.manifestedEPR) || ePR,
    "system.manifestedBPR": Number(item?.system?.manifestedBPR) || basePR,
    "system.manifestedDoS": Number(item?.system?.manifestedDoS) || 1
  };
}

// Метка характеристики с учётом мировоззрения: у Хаосита «Влияние» → «Бесчестие».
export function _charLabel(key, alignment) {
  if (key === "inf" && alignment === "heretic") return "Бесчестие";
  return CHARACTERISTICS[key]?.label ?? key;
}

// Группировка каталога Даров Одержимого по группам (для вкладки «Одержимость»).
// activeSet — имена Даров, реально надетых на актора (подсветка «активен»).
export function _groupGifts(activeSet = new Set()) {
  const order = ["Защита","Движение","Трансформация","Оружие","Усилители","Стрельба","Единение"];
  const map = new Map(order.map(g => [g, []]));
  for (const g of POSSESSION_GIFTS) {
    (map.get(g.group) || map.set(g.group, []).get(g.group)).push({
      name: g.name, cost: g.cost ? `${g.cost} xp` : "Базовый", sym: g.sym, text: g.text,
      active: activeSet.has(g.name)
    });
  }
  return order.map(g => ({ group: g, gifts: map.get(g) || [] }));
}

/**
 * Применяет «доп.» (мульти-) эффекты блока к цели: снятие Обескровливания,
 * лечение по формуле, доп. Усталость, непоглощаемый урон в Раны.
 * Возвращает { updates, lines, rolls } для слияния в актор-апдейт и чат.
 */
export async function _applyEffectExtras(target, fx) {
  const updates = {};
  const lines   = [];
  const rolls   = [];
  if (!fx) return { updates, lines, rolls };
  const chars = target.system.characteristics;

  // Снять уровни Обескровливания
  if (fx.removesHaemorrhagingLevels > 0) {
    const cur = target.system.conditions?.haemorrhagingLevel || 0;
    const nv  = Math.max(0, cur - fx.removesHaemorrhagingLevels);
    updates["system.conditions.haemorrhagingLevel"] = nv;
    updates["system.conditions.haemorrhaging"]      = nv > 0;
    lines.push(`${rollIcon("blood","#ff6b6b")}Снято ур. Обескровливания: <b>${fx.removesHaemorrhagingLevels}</b>`);
  }

  // Лечение Ран по формуле (бросок)
  if (fx.healFormula) {
    try {
      const r = await new Roll(_resolveCharFormula(fx.healFormula, chars)).evaluate();
      rolls.push(r);
      Object.assign(updates, _computeWoundHealing(target.system, r.total));
      lines.push(`${rollIcon("heart","#ff8a8a")}Лечение: <b>${esc(fx.healFormula)}</b> = <b>${r.total}</b>`);
    } catch(e) { console.error("healFormula:", e); }
  }

  // Доп. Усталость
  if (fx.grantsFatigue > 0) {
    const fatVal = target.system.fatigue?.value ?? 0;
    updates["system.fatigue.value"] = fatVal + fx.grantsFatigue;
    lines.push(`${rollIcon("warn","#ffb84d")}Усталость +<b>${fx.grantsFatigue}</b>`);
  }

  // Непоглощаемый урон в Раны (бросок)
  if (fx.woundDamage) {
    try {
      const r = await new Roll(_resolveCharFormula(fx.woundDamage, chars)).evaluate();
      rolls.push(r);
      Object.assign(updates, _computeWoundDamage(target.system, r.total));
      lines.push(`${rollIcon("burst","#ff6b6b")}Непоглощаемый урон в Раны: <b>${esc(fx.woundDamage)}</b> = <b style="color:#ff7a7a;">${r.total}</b>`);
    } catch(e) { console.error("woundDamage:", e); }
  }

  return { updates, lines, rolls };

}

/** Подмешивает методы классов-миксинов в прототип листа (дескрипторы как есть). */
export function applyMixins(target, mixins) {
  for (const M of mixins) {
    for (const key of Object.getOwnPropertyNames(M.prototype)) {
      if (key === "constructor") continue;
      Object.defineProperty(target.prototype, key, Object.getOwnPropertyDescriptor(M.prototype, key));
    }
  }
}
