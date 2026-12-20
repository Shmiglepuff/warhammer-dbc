// module/constants/aeldari-path-engine.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Движок Путей Аэльдари (по «Книге Аэльдари», стр. 37-64):
//   • текущий Путь: его Дружественные навыки на ступень дружественнее в цене
//     продвижения, Запретные — при взятии дают 1+X Порчи (Путь Проклятия: все
//     навыки дружественнее, но каждый — как Запретный);
//   • разбор текста градации на «факты»: выдаваемые навыки/таланты/трейты,
//     Unnatural, активные/командирские/пассивные эффекты — для визуала и выдачи;
//   • выдача навыков и талантов достигнутых градаций; бросок «Заблудиться».
// ════════════════════════════════════════════════════════════════════════════

import { AZURIANE_PATHS, PATH_GRADES, PATH_GRADE_ORDER } from "./aeldari-paths.mjs";
import {
  PATH_BOOK, LOST_CHANCE, REOPEN_LOST_CHANCE,
  WARRIOR_LOST_CHANCE, WARRIOR_REOPEN_LOST_CHANCE,
  FORBIDDEN_COR_X, PATH_BASE_APTITUDES, PATH_APTITUDES
} from "./aeldari-path-book.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, ruSpecialty, specialtyMatches, specialtySame } from "./skills.mjs";
import { esc } from "../helpers/html.mjs";

/** Относится ли Путь к Пути Воина или Малым Воинским Аспектам. */
export const isWarriorPath = key => ["Путь Воина", "Малые Аспекты"].includes(AZURIANE_PATHS[key]?.group);

/** Склонности Пути по опциональному «Правилу Склонностей» («Книга Аэльдари», гл. II). */
export function pathAptitudesFor(key) {
  const path = AZURIANE_PATHS[key];
  const rule = path?.group === "Путь Видящих"
    ? PATH_APTITUDES.seer
    : (PATH_APTITUDES[key] || PATH_APTITUDES.other);
  return { base: PATH_BASE_APTITUDES, fixed: rule.fixed, pick: rule.pick || 0, exclude: rule.exclude || [] };
}

const norm = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[–—−]/g, "-").replace(/\s+/g, " ").trim();
const ANY_SPEC = new Set(["все", "all", "любые", "любое", "любой"]);

/**
 * Дополнительные стартовые Шаги Путей Азуриана в зависимости от стартового XP
 * («Книга Аэльдари», гл. II «Пути Азуриана», таблица b1[281-282]):
 *   3000→1, 6000→2 (9000→2), 12000→3 (15000→3), 20000→4, 25000→5, 30000→6.
 */
export function bonusPathStepsForXp(xp) {
  const n = Number(xp) || 0;
  if (n >= 30000) return 6;
  if (n >= 25000) return 5;
  if (n >= 20000) return 4;
  if (n >= 12000) return 3;
  if (n >= 6000)  return 2;
  if (n >= 3000)  return 1;
  return 0;
}

/** Итоговое число стартовых Шагов Путей: базовые 4 + бонусные за стартовый XP. */
export function startingPathStepsForXp(xp) {
  return 4 + bonusPathStepsForXp(xp);
}

// Английские имена → ключи системы (для разбора текста градаций).
const EN_FLAT = {
  "acrobatics": "acrobatics", "athletics": "athletics", "awareness": "awareness", "charm": "charm", "command": "command",
  "commerce": "commerce", "deceive": "deceive", "dodge": "dodge", "inquiry": "inquiry",
  "interrogate": "interrogate", "interrogation": "interrogate",
  "intimidate": "intimidate", "intimidation": "intimidate",
  "logic": "logic", "medicae": "medicae", "parry": "parry", "psyniscience": "psyniscience",
  "scrutiny": "scrutiny", "security": "security", "sleight of hand": "sleightOfHand", "stealth": "stealth",
  "survival": "survival", "tech-use": "techUse", "tech use": "techUse"
};
const EN_GROUP = {
  "common lore": "commonLore", "forbidden lore": "forbiddenLore", "scholastic lore": "scholasticLore",
  "linguistics": "linguistics", "navigation": "navigation", "navigate": "navigation", "operate": "operate", "trade": "trade"
};

/** Строки Путей персонажа. Текущий — помеченный active; иначе (старые данные) последний. */
export function pathRows(system) {
  const p = system?.paths;
  return Array.isArray(p) ? p : (p ? Object.values(p) : []);
}
export function activeRows(system) {
  const rows = pathRows(system).filter(r => r?.key && AZURIANE_PATHS[r.key]);
  if (rows.some(r => r.active === true)) return rows.filter(r => r.active === true);
  if (rows.some(r => r.active === false)) return [];
  return rows.length ? [rows[rows.length - 1]] : [];
}

/** Идентификатор навыка для выбора «на усмотрение»: "skill:charm" | "group:trade:Musician" | "group:trade:*". */
export const skillIdStr = id => id.skill ? `skill:${id.skill}` : `group:${id.group}:${id.spec || "*"}`;
export function skillIdParse(s) {
  const [kind, a, ...rest] = String(s || "").split(":");
  if (kind === "skill") return { skill: a };
  if (kind === "group") { const spec = rest.join(":"); return { group: a, spec: spec && spec !== "*" ? spec : "" }; }
  return null;
}
export function skillIdLabel(id) {
  if (!id) return "";
  if (id.skill) return SKILLS_DEF[id.skill]?.label || id.skill;
  const g = GROUP_SKILLS_DEF[id.group]?.label || id.group;
  return id.spec ? `${g} (${ruSpecialty(id.spec)})` : `${g} (любое)`;
}
// Тип навыка по таблице корбука («Навык / Х-ка / Бог / Скл2 / Тип»): Бой, Социальное.
const SKILL_TYPES = {
  acrobatics: ["combat"], athletics: ["combat"], command: ["combat", "social"], dodge: ["combat"], medicae: ["combat"],
  parry: ["combat"], psyniscience: ["combat"], stealth: ["combat"], operate: ["combat"],
  charm: ["social"], commerce: ["social"], deceive: ["social"], inquiry: ["social"], interrogate: ["social"],
  intimidate: ["social"], scrutiny: ["social"], linguistics: ["social"]
};
const isType = (id, type) => (SKILL_TYPES[id?.skill || id?.group] || []).includes(type);

/** Подходит ли навык id под токен книги. */
function tokenMatches(tok, id) {
  if (!tok || !id) return false;
  if (tok.skill) return id.skill === tok.skill;
  if (tok.group) {
    if (id.group !== tok.group) return false;
    if (!tok.specs?.length || tok.specs.some(s => ANY_SPEC.has(norm(s)))) return true;
    return !id.spec || tok.specs.some(s => specialtyMatches(id.spec, s));
  }
  if (tok.type === "social") {
    if (!isType(id, "social")) return false;
    return !(tok.except || []).some(e => tokenMatches(e, id));
  }
  return false;
}
function pickMatches(picks, id) {
  return (picks || []).map(skillIdParse).filter(Boolean).some(p =>
    p.skill ? p.skill === id.skill : (p.group === id.group && (!p.spec || !id.spec || specialtyMatches(id.spec, p.spec))));
}

/**
 * Статус навыка для текущих Путей: { friendly, forbidden, sources:[метки] }.
 * id: { skill } | { group, spec }.
 */
export function pathSkillStatus(system, id) {
  const out = { friendly: false, forbidden: false, sources: [], corNote: "" };
  for (const row of activeRows(system)) {
    const book = PATH_BOOK[row.key]; const label = AZURIANE_PATHS[row.key]?.label || row.key;
    if (!book) continue;
    if (row.key === "damnation" || (book.allFriendly && book.allForbidden)) {
      out.friendly = true;
      out.forbidden = true;
      out.sources.push(label);
      out.corNote = "Путь Проклятия: все навыки на +1 ступень дружественнее, но при взятии дают Cor как Запретные (1+X).";
      continue;
    }
    const f = Boolean(book.allFriendly) || book.friendly.some(t => tokenMatches(t, id)) || pickMatches(row.picks?.f, id);
    const x = Boolean(book.allForbidden) || book.forbidden.some(t => tokenMatches(t, id)) || pickMatches(row.picks?.x, id);
    if (f) out.friendly = true;
    if (x) out.forbidden = true;
    if (f || x) out.sources.push(label);
  }
  return out;
}
/** Категория цены на ступень дружественнее. */
export const friendlier = cat => cat === "enemy" ? "neutral" : "ally";
/** Порча за взятие ступени Запретного навыка: 1 + X. */
export const forbiddenCor = rank => 1 + (FORBIDDEN_COR_X[rank] || 0);

/** Варианты для слотов «N навыков на выбор» (с фильтром по типу). */
export function pickChoices(type) {
  const out = [];
  for (const [k, d] of Object.entries(SKILLS_DEF)) {
    if (type && !isType({ skill: k }, type)) continue;
    out.push({ value: `skill:${k}`, label: d.label });
  }
  for (const [g, d] of Object.entries(GROUP_SKILLS_DEF)) {
    if (type && !isType({ group: g }, type)) continue;
    out.push({ value: `group:${g}:*`, label: `${d.label} (любое)` });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, "ru"));
}

/** Человекочитаемые чипы токенов для визуала. */
export function tokenChips(tokens) {
  return (tokens || []).map(t => {
    if (t.skill) return { label: SKILLS_DEF[t.skill]?.label || t.skill, en: t.skill };
    if (t.group) {
      const g = GROUP_SKILLS_DEF[t.group]?.label || t.group;
      return { label: t.specs?.length ? `${g} (${t.specs.join(", ")})` : `${g} (любые)` };
    }
    if (t.type === "social") return { label: "Все социальные", note: t.except?.length ? `кроме ${t.except.map(e => tokenChips([e])[0].label).join(", ")}` : "", wide: true };
    if (t.pick) return { label: `${t.pick} на выбор`, note: t.type === "social" ? "социальные" : t.type === "combat" ? "боевые" : "любые", pick: t.pick, ptype: t.type || "" };
    return { label: t.text || "?" };
  });
}

// ── Разбор текста градации ──────────────────────────────────────────────────
/** Снимает несбалансированные закрывающие скобки в конце фрагмента. */
function trimUnbalancedClose(str) {
  let s = String(str ?? "").trim();
  while (s.endsWith(")")) {
    let bal = 0;
    for (const ch of s) { if (ch === "(") bal++; else if (ch === ")") bal--; }
    if (bal < 0) s = s.slice(0, -1).trim();
    else break;
  }
  return s;
}
/** Разделяет строку по запятым, « и » и «, а также » на нулевом уровне скобок. */
function splitTop(s) {
  const str = String(s ?? "");
  const out = [];
  let d = 0, cur = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "(") { d++; cur += ch; continue; }
    if (ch === ")") {
      if (d > 0) { d--; cur += ch; }
      continue;
    }
    if (d === 0) {
      if (ch === ",") {
        if (cur.trim()) out.push(cur);
        cur = "";
        continue;
      }
      const rest = str.slice(i);
      const conj = rest.match(/^\s+(?:а\s+также|и)\s+/i);
      if (conj) {
        if (cur.trim()) out.push(cur);
        cur = "";
        i += conj[0].length - 1;
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out
    .map(x => trimUnbalancedClose(x.replace(/^а\s+также\s+/i, "").trim().replace(/[.;:]+$/, "")))
    .filter(Boolean);
}
/** Навык из английского «Trade (Jeweler)» → { skill } | { group, spec }. */
export function skillFromEnglish(str) {
  const cleaned = trimUnbalancedClose(String(str ?? "").trim()).replace(/\s*\+\s*\d+$/, "").trim();
  const s = norm(cleaned);
  if (EN_FLAT[s]) return { skill: EN_FLAT[s] };
  const m = s.match(/^([a-z .\-]+?)\s*\((.+)\)$/);
  if (m && EN_GROUP[m[1].trim()]) {
    const specRaw = cleaned.slice(cleaned.indexOf("(") + 1, cleaned.lastIndexOf(")")).trim();
    return { group: EN_GROUP[m[1].trim()], spec: specRaw };
  }
  if (EN_GROUP[s]) return { group: EN_GROUP[s], spec: "" };
  return null;
}
/** Разворачивает «Forbidden Lore (Warp, Daemon, Psykers)» в 3 отдельных навыка (учитывая вложенные скобки вроде «Xenos (All)»). */
function expandEnglishSkills(str) {
  const base = skillFromEnglish(str);
  if (!base) return [];
  if (base.skill || !base.spec || /люб/i.test(base.spec)) return [base];
  const specs = splitTop(base.spec);
  if (specs.length <= 1) return [base];
  return specs.map(sp => ({ group: base.group, spec: sp }));
}
// Конец предложения — только «. » перед заглавной буквой: «W.b», «мин. 1», «т.е.» не рвут фразу.
const SENT_SPLIT = /(?<=[.!?…])\s+(?=[А-ЯЁA-Z«])(?<!(?:^|[\s(])(?:мин|макс|см|стр|др|пр|доп|ед|напр)\.\s+)/;
// Имя таланта/трейта: заглавные слова со связками (Run and Gun, From Beyond) и опциональное (уточнение/число).
const EN_NAME_SRC = /([A-Z][A-Za-z'’\-]*(?:\s+(?:and|of|the|in|on|to|[A-Z][A-Za-z'’\-]*))*(?:\s*\([^)]*\))?)/.source;
const EN_SKILL_HEAD_SRC = "(?:Common Lore|Forbidden Lore|Scholastic Lore|Linguistics|Navigation|Navigate|Operate|Trade|Acrobatics|Athletics|Awareness|Charm|Command|Commerce|Deceive|Dodge|Inquiry|Interrogate|Interrogation|Intimidate|Intimidation|Logic|Medicae|Parry|Psyniscience|Scrutiny|Security|Sleight of Hand|Stealth|Survival|Tech-Use|Tech Use)";
const clipEnName = n => trimUnbalancedClose(String(n ?? "")
  .replace(/[–—−]/g, "-")
  .replace(/\s*\(\s*([+-]?\d+)\s*,[^)]*[А-Яа-яЁё][^)]*\)/g, " ($1)")
  .replace(/\s*\([^)]*[А-Яа-яЁё][^)]*\)/g, "")
  .trim());

/**
 * Факты градации: что выдаётся и какие эффекты. desc → {
 *   skills:[{label,id,src,upgrade}], talents:[name], traits:[name], grantTraits:[name],
 *   unnatural:[{abbr,val}], items:[{html, kind}] }  kind: grant | active | leader | passive.
 */
export function gradeFacts(desc) {
  const text = String(desc || "");
  const skills = [], talents = [], traits = [], grantTraits = [], unnatural = [];
  const seenSkills = new Set(), seenTalents = new Set(), seenTraits = new Set(), seenGrantTraits = new Set();

  const pushSkill = (id, src, upgrade = false) => {
    const key = id.skill ? `skill:${id.skill}` : `group:${id.group}:${norm(id.spec || "")}`;
    if (seenSkills.has(key)) return;
    seenSkills.add(key);
    skills.push({ label: skillIdLabel(id), id, src, upgrade });
  };

  // 1. Выдача навыков: «получает навык(и) X...» ИЛИ «получает Common Lore (...)/Operate (...)» без слова «навык».
  const skillReList = [
    /получа\S*\s+навык(?:и)?\s+(.+?)(?=\.(?:\s|$)|,\s*а также|\s+и\s+(?:талант|фокус|трейт)|—|;|$)/gi,
    new RegExp(`получа\\S*\\s+(?=${EN_SKILL_HEAD_SRC}\\b)(.+?)(?=\\.(?:\\s|$)|,\\s*а также|\\s+и\\s+(?:талант|фокус|трейт)|—|:|;|$)`, "gi")
  ];
  for (const re of skillReList) {
    for (const m of text.matchAll(re)) {
      for (const part of splitTop(m[1])) {
        const upgrade = /или\s+повыша\S*\s+(?:его\s+)?на\s+(?:одну\s+)?ступень/i.test(part);
        const stripped = part
          .replace(/\s+(?:или|если|когда)\s.*$/i, "")
          .replace(/\s*\+\s*\d+$/, "")
          .replace(/^(?:любые?|любое|один\s+из)\s+/i, "")
          .trim();
        for (const id of expandEnglishSkills(stripped)) pushSkill(id, part, upgrade);
      }
    }
  }

  // 2. Выдача талантов и трейтов: ТОЛЬКО в клаузах с «получа…» (не «может использовать/применять талант»).
  const parseGrantedList = (re, outArr, seenSet, extraOut = null, extraSeen = null) => {
    for (const m of text.matchAll(re)) {
      const fullMatch = m[0];
      const idx = m.index || 0;
      const sentStart = Math.max(text.lastIndexOf(".", idx) + 1, 0);
      const cond = /в\s+психической\s+форме/i.test(text.slice(sentStart, idx + fullMatch.length));
      for (const part of splitTop(m[1])) {
        const mm = part.match(new RegExp("^" + EN_NAME_SRC));
        if (!mm) break;
        const name = clipEnName(mm[1]);
        if (!name) continue;
        const k = norm(name);
        if (!seenSet.has(k)) { seenSet.add(k); outArr.push(name); }
        if (extraOut && !cond && !extraSeen.has(k)) { extraSeen.add(k); extraOut.push(name); }
      }
    }
  };

  parseGrantedList(
    /получа\S*\s+(?:[^.;]*?\s+и\s+)?талант(?:ы)?\s+(.+?)(?=\.(?:\s|$)|;|$)/gi,
    talents, seenTalents
  );
  parseGrantedList(
    /получа\S*\s+(?:[^.;()]*?\s+и\s+)?(?:трейт(?:а|ы)?|черт(?:а|у|ы)?)\s+(.+?)(?=\.(?:\s|$)|;|$)/gi,
    traits, seenTraits, grantTraits, seenGrantTraits
  );
  // Прямые трейты без слова «трейт/черта» (напр. «получает Natural Weapons (2, ...)» или «получает Fast Learner (–25)»)
  parseGrantedList(
    /получа\S*\s+((?:Natural Weapons|Deadly Natural Weapons|Fast Learner)\s*\([^)]*(?:\([^)]*\)[^)]*)?\))/gi,
    traits, seenTraits, grantTraits, seenGrantTraits
  );
  // Повышение/замена трейта на высших ступенях (напр. Черные Когти: Natural Weapons до 4 / на Deadly Natural Weapons (6))
  for (const m of text.matchAll(/увеличива\S*\s+(?:сво[йю]\s+)?(?:трейт|черту)\s+([A-Z][A-Za-z'’\- ]+?)\s+до\s+(\d+)/gi)) {
    const name = `${clipEnName(m[1])} (${m[2]})`;
    const k = norm(name);
    if (!seenTraits.has(k)) { seenTraits.add(k); traits.push(name); }
    if (!seenGrantTraits.has(k)) { seenGrantTraits.add(k); grantTraits.push(name); }
  }
  parseGrantedList(
    /заменя\S*\s+(?:сво[йю]\s+)?(?:трейт|черту)\s+[^.;]+?\s+на\s+(.+?)(?=\.(?:\s|$)|;|$)/gi,
    traits, seenTraits, grantTraits, seenGrantTraits
  );

  const CHAR_ABBR = /^(WS|BS|S|T|A|Ag|I|Int|P|Per|W|WP|F|Fel|Inf)$/;
  for (const m of text.matchAll(/Unnatural\s+([A-Za-z.]+)\s*\(\+?(\d+)\)/g)) if (CHAR_ABBR.test(m[1])) unnatural.push({ abbr: m[1], val: Number(m[2]) });
  const items = text.split(SENT_SPLIT).map(s => s.trim()).filter(s => s.length > 2).map(s => {
    const kind = /во главе отряд|подчин[её]нн/i.test(s) ? "leader"
      : /раз в (бой|раунд|сцену|ход|битву|день|сессию)|за (полудействие|полное действие|свободное действие|реакцию)|может пройти тест/i.test(s) ? "active"
      : /получает (навык|талант|трейт|черт|фокус|Unnatural|бонус|свойство)/i.test(s) ? "grant" : "passive";
    const html = esc(s)
      .replace(/([+−\-–]\s?\d+(?:\s?×\s?[A-Za-zА-Яа-я.]+)?|×\s?\d+|\d+d\d+(?:\s?[+−-]\s?\d+)?|\b\d+\s?(?:метр[А-Яа-яЁё]*|час[А-Яа-яЁё]*|ход[А-Яа-яЁё]*|раунд[А-Яа-яЁё]*))/g, `<b class="n">$1</b>`)
      .replace(/(?<![A-Za-zА-Яа-яЁё.])([A-Z][a-z](?:[A-Za-z'’\-]|&#39;)*(?:\s(?:of|and|the)?\s?[A-Z](?:[A-Za-z'’\-]|&#39;)+)*(?:\s?\([^)]*\))?)/g, `<em>$1</em>`);
    return { html, kind };
  });
  return { skills, talents, traits, grantTraits, unnatural, items };
}

/**
 * Проверка требований Пути:
 *  - Варлок: Путь Воина / Малый Аспект не ниже «Идущий»;
 *  - Командование: Путь Воина / Малый Аспект не ниже «Новичок»;
 *  - Путь Слёз: завершённый Путь Видящего не ниже «Идущий» (если Гражданский Псайкер — «Мастер»).
 * → строка-предупреждение или "".
 */
export function pathRequirementIssue(system, key) {
  if (key === "tears") {
    const activeSet = new Set(activeRows(system));
    const ok = pathRows(system).some(r => {
      if (!r?.key || r.key === "tears" || activeSet.has(r)) return false;
      if (AZURIANE_PATHS[r.key]?.group !== "Путь Видящих") return false;
      const needGrade = r.key === "civilPsyker" ? "master" : "next";
      return PATH_GRADE_ORDER.indexOf(r.grade) >= PATH_GRADE_ORDER.indexOf(needGrade);
    });
    return ok ? "" : (PATH_BOOK[key]?.req || "Требование Пути не выполнено.");
  }
  const need = { warlock: "next", command: "novice" }[key];
  if (!need) return "";
  const ok = pathRows(system).some(r => isWarriorPath(r.key)
    && PATH_GRADE_ORDER.indexOf(r.grade) >= PATH_GRADE_ORDER.indexOf(need));
  return ok ? "" : (PATH_BOOK[key]?.req || "Требование Пути не выполнено.");
}

/** Выдать навыки (+0 бесплатно, либо +1 ступень для Малых Аспектов), таланты и постоянные трейты достигнутых градаций Пути. */
export async function grantPathGifts(actor, row, packDocs) {
  const path = AZURIANE_PATHS[row?.key]; if (!path) return { skills: 0, talents: 0, traits: 0, missing: [] };
  const upto = PATH_GRADE_ORDER.indexOf(row.grade);
  const reachedGrades = PATH_GRADE_ORDER.slice(0, upto + 1)
    .map(g => ({ gradeKey: g, def: path.grades?.[g] }))
    .filter(x => x.def)
    .map(x => ({ gradeKey: x.gradeKey, facts: gradeFacts(x.def.desc) }));
  const sys = actor.system, upd = {}, missing = [];
  let nSkills = 0, nTal = 0, nTraits = 0;
  const RANKS = ["untrained", "knows", "trained", "veteran", "expert"];
  const groups = {};
  const prevUpgrades = { ...(actor.flags?.["warhammer-dbc"]?.pathSkillUpgrades || {}) };
  let upgradesChanged = false;

  for (const { gradeKey, facts: f } of reachedGrades) for (const s of f.skills) {
    if (s.id.skill) {
      const cur = sys.skills?.[s.id.skill]; if (!cur) continue;
      const effRank = upd[`system.skills.${s.id.skill}.rank`] || cur.rank || "untrained";
      const effGranted = upd[`system.skills.${s.id.skill}.grantedRank`] || cur.grantedRank || "untrained";
      const curIdx = Math.max(0, RANKS.indexOf(effRank));
      const upKey = `${row.key}:${gradeKey}:skill:${s.id.skill}`;
      if (s.upgrade && curIdx >= 1) {
        if (!prevUpgrades[upKey] && curIdx < RANKS.length - 1) {
          const nextRank = RANKS[curIdx + 1];
          upd[`system.skills.${s.id.skill}.rank`] = nextRank;
          if (RANKS.indexOf(effGranted) < curIdx + 1) {
            upd[`system.skills.${s.id.skill}.grantedRank`] = nextRank;
          }
          prevUpgrades[upKey] = true;
          upgradesChanged = true;
          nSkills++;
        }
      } else {
        if (curIdx < 1) {
          upd[`system.skills.${s.id.skill}.rank`] = "knows";
          nSkills++;
          if (s.upgrade) { prevUpgrades[upKey] = true; upgradesChanged = true; }
        }
        if (RANKS.indexOf(effGranted) < 1) upd[`system.skills.${s.id.skill}.grantedRank`] = "knows";
      }
    } else if (s.id.group && s.id.spec && !/люб/i.test(s.id.spec)) {
      const list = groups[s.id.group] ??= (globalThis.foundry?.utils?.deepClone
        ? foundry.utils.deepClone(sys.groupSkills?.[s.id.group] ?? [])
        : JSON.parse(JSON.stringify(sys.groupSkills?.[s.id.group] ?? [])));
      for (const rawSpec of splitTop(s.id.spec)) {
        if (/люб/i.test(rawSpec)) continue;
        const spec = ruSpecialty(rawSpec);
        const e = list.find(x => specialtySame(x.specialty, spec));
        const upKey = `${row.key}:${gradeKey}:group:${s.id.group}:${norm(spec)}`;
        if (e) {
          const curIdx = Math.max(0, RANKS.indexOf(e.rank || "untrained"));
          if (s.upgrade && curIdx >= 1) {
            if (!prevUpgrades[upKey] && curIdx < RANKS.length - 1) {
              const nextRank = RANKS[curIdx + 1];
              e.rank = nextRank;
              if (RANKS.indexOf(e.grantedRank || "untrained") < curIdx + 1) e.grantedRank = nextRank;
              prevUpgrades[upKey] = true;
              upgradesChanged = true;
              nSkills++;
            }
          } else if (curIdx < 1) {
            e.rank = "knows"; e.grantedRank = "knows"; nSkills++;
            if (s.upgrade) { prevUpgrades[upKey] = true; upgradesChanged = true; }
          }
        } else {
          list.push({ specialty: spec, rank: "knows", grantedRank: "knows", char: GROUP_SKILLS_DEF[s.id.group]?.char, cost: 0 });
          nSkills++;
          if (s.upgrade) { prevUpgrades[upKey] = true; upgradesChanged = true; }
        }
      }
    }
  }
  for (const [g, list] of Object.entries(groups)) upd[`system.groupSkills.${g}`] = list;
  if (upgradesChanged) upd["flags.warhammer-dbc.pathSkillUpgrades"] = prevUpgrades;
  if (Object.keys(upd).length) await actor.update(upd);

  const setProp = (obj, propPath, val) => {
    if (globalThis.foundry?.utils?.setProperty) foundry.utils.setProperty(obj, propPath, val);
    else {
      const parts = propPath.split(".");
      let cur = obj;
      for (let i = 0; i < parts.length - 1; i++) cur = (cur[parts[i]] ??= {});
      cur[parts[parts.length - 1]] = val;
    }
  };

  const toCreate = [];
  const pathSource = `Путь: ${path.label}`;
  const wantTal = [...new Set(reachedGrades.flatMap(x => x.facts.talents))];
  if (wantTal.length) {
    const lib = await packDocs("warhammer-dbc.talents");
    // Проверяем только таланты, уже выданные ЭТИМ Путём (и по базовому имени + специализации),
    // чтобы не блокировать Weapon Training (другая спец.), Sound Constitution или таланты из других источников.
    const ownedFromPath = new Set(actor.items
      .filter(i => i.type === "talent" && String(i.system?.source || "").trim() === pathSource)
      .map(i => `${norm(i.name.split(" / ")[0].replace(/\s*\([^)]*\)/, ""))}|${norm(i.system?.specialization || "")}`));
    for (const t of wantTal) {
      const mSpec = String(t || "").match(/^([^(]+?)\s*\(([^)]+)\)\s*$/);
      const base = norm(mSpec ? mSpec[1] : t);
      const spec = mSpec ? mSpec[2].trim() : "";
      if (!base) continue;
      const pathKey = `${base}|${norm(spec)}`;
      if (ownedFromPath.has(pathKey) || (!spec && ownedFromPath.has(`${base}|`))) continue;
      const doc = lib.find(d => norm(d.name.split(" / ")[0]) === norm(t))
        || lib.find(d => norm(d.name.split(" / ")[0].replace(/\s*\([^)]*\)/, "")) === base);
      if (!doc) { missing.push(t); continue; }
      const data = typeof doc.toObject === "function" ? doc.toObject() : JSON.parse(JSON.stringify(doc));
      delete data._id;
      if (spec) setProp(data, "system.specialization", spec);
      setProp(data, "system.granted", true);
      setProp(data, "system.source", pathSource);
      toCreate.push(data);
      ownedFromPath.add(pathKey);
      nTal++;
    }
  }

  const rawWantTraits = [...new Set(reachedGrades.flatMap(x => x.facts.grantTraits || []))];
  const toUpdateTraits = [];
  if (rawWantTraits.length) {
    const lib = (await packDocs("warhammer-dbc.traits")) || [];
    const stripParen = s => norm(String(s || "").split(" / ")[0].replace(/\s*\([^)]*\)/g, ""));
    // Сливаем дубли одного трейта (напр. Natural Weapons (2) + Natural Weapons (4) → (4));
    // при наличии Deadly Natural Weapons убираем базовый Natural Weapons от того же Пути.
    const bestByBase = new Map();
    for (const tr of rawWantTraits) {
      const base = stripParen(tr);
      if (!base) continue;
      const ratingM = tr.match(/\(([+-]?\d+)/);
      const rating = ratingM ? Number(ratingM[1]) : null;
      const prev = bestByBase.get(base);
      if (!prev || (rating != null && (prev.rating == null || rating > prev.rating))) {
        bestByBase.set(base, { tr, base, rating });
      }
    }
    if (bestByBase.has("deadly natural weapons")) bestByBase.delete("natural weapons");
    const ownedMap = new Map(actor.items
      .filter(i => i.type === "trait" && String(i.system?.source || "").trim() === pathSource)
      .map(i => [stripParen(i.name), i]));
    for (const { tr, base, rating } of bestByBase.values()) {
      const existing = ownedMap.get(base);
      if (existing) {
        const curRating = Number(existing.system?.rating ?? 0);
        if (rating != null && rating > curRating && (existing.id || existing._id)) {
          toUpdateTraits.push({ _id: existing.id || existing._id, "system.hasRating": true, "system.rating": rating });
          nTraits++;
        }
        continue;
      }
      const doc = lib.find(d => norm(d.name.split(" / ")[0]) === norm(tr))
        || lib.find(d => stripParen(d.name) === base);
      let data;
      if (doc) {
        data = typeof doc.toObject === "function" ? doc.toObject() : JSON.parse(JSON.stringify(doc));
        delete data._id;
      } else {
        data = {
          name: tr, type: "trait", img: "icons/svg/upgrade.svg",
          system: { benefit: `Получено на Пути: ${path.label}.`, hasRating: rating != null, rating: rating ?? 0, effects: {} }
        };
      }
      setProp(data, "system.granted", true);
      setProp(data, "system.source", pathSource);
      if (rating != null) {
        setProp(data, "system.hasRating", true);
        setProp(data, "system.rating", rating);
      }
      toCreate.push(data);
      ownedMap.set(base, data);
      nTraits++;
    }
  }

  if (toUpdateTraits.length && typeof actor.updateEmbeddedDocuments === "function") {
    await actor.updateEmbeddedDocuments("Item", toUpdateTraits);
  }
  if (toCreate.length) await actor.createEmbeddedDocuments("Item", toCreate);
  return { skills: nSkills, talents: nTal, traits: nTraits, missing };
}

/**
 * Порог d100 «Заблудиться» для градации target (novice/next/master) («Книга Аэльдари», гл. II):
 *  - обычные Пути: 1% (100) / 2% (99) / 5% (96); переоткрытые ×2: 2% (99) / 4% (97) / 10% (91);
 *  - Путь Воина и Малые Аспекты (после 1d3 этапа контроля): 2% (99) / 5% (96) / 10% (91);
 *    переоткрытые ×2: 5% (96) / 10% (91) / 20% (81).
 */
export function lostChanceThreshold(target, row = null) {
  const reopened = Boolean(row?.reopened || (Number(row?.closedCount) || 0) > 0);
  if (isWarriorPath(row?.key)) {
    return (reopened ? WARRIOR_REOPEN_LOST_CHANCE : WARRIOR_LOST_CHANCE)[target] || 0;
  }
  if (reopened) return REOPEN_LOST_CHANCE[target] || 0;
  return LOST_CHANCE[target] || 0;
}

/** Бросок «Заблудиться» при переходе на градацию target (novice/next/master). */
export async function rollLostChance(actor, row, target) {
  const label = AZURIANE_PATHS[row.key]?.label || row.key;
  if (row.key === "damnation") {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      whisper: game.users.filter(u => u.isGM).map(u => u.id),
      content: `<div class="wh-path-card lost"><b>${label} — ${PATH_GRADES[target]}</b>
        <div>Путь Проклятия: независимо от желаний персонажа он всегда доходит до стадии <b>Заблудившегося</b>.</div></div>`
    });
    return { roll: 100, lost: true, threshold: 100, reopened: false, automatic: true };
  }
  const reopened = Boolean(row?.reopened || (Number(row?.closedCount) || 0) > 0);
  const warrior = isWarriorPath(row?.key);
  const thr = lostChanceThreshold(target, row); if (!thr) return null;
  const pct = 101 - thr;
  const roll = await new Roll("1d100").evaluate();
  const lost = roll.total >= thr;
  const mods = [warrior ? "Путь Воина" : "", reopened ? "переоткрытый ×2" : ""].filter(Boolean).join(", ");
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper: game.users.filter(u => u.isGM).map(u => u.id),
    rolls: [roll],
    content: `<div class="wh-path-card ${lost ? "lost" : ""}"><b>${label} — ${PATH_GRADES[target]}</b>
      <div>Шанс Заблудиться (${pct}%${mods ? `, ${mods}` : ""}): d100 = <b>${roll.total}</b> (нужно ${thr}${thr < 100 ? "+" : ""})</div>
      <div>${lost ? "Персонаж <b>Заблудился</b>: Путь не завершить, открыт подъём до «Заблудившегося» через особую миссию. Можно сжечь Очко Судьбы, чтобы этого избежать (максимум — Мастер)." : "Путь продолжается."}</div></div>`
  });
  return { roll: roll.total, lost, threshold: thr, reopened, warrior };
}
