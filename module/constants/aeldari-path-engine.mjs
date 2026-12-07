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
import { PATH_BOOK, LOST_CHANCE, FORBIDDEN_COR_X } from "./aeldari-path-book.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, ruSpecialty, specialtyMatches } from "./skills.mjs";
import { esc } from "../helpers/html.mjs";

const norm = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const ANY_SPEC = new Set(["все", "all", "любые", "любое", "любой"]);

// Английские имена → ключи системы (для разбора текста градаций).
const EN_FLAT = {
  "acrobatics": "acrobatics", "athletics": "athletics", "awareness": "awareness", "charm": "charm", "command": "command",
  "commerce": "commerce", "deceive": "deceive", "dodge": "dodge", "inquiry": "inquiry", "interrogate": "interrogate",
  "intimidate": "intimidate", "logic": "logic", "medicae": "medicae", "parry": "parry", "psyniscience": "psyniscience",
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
  const out = { friendly: false, forbidden: false, sources: [] };
  for (const row of activeRows(system)) {
    const book = PATH_BOOK[row.key]; const label = AZURIANE_PATHS[row.key]?.label || row.key;
    if (!book) continue;
    if (row.key === "damnation") { out.friendly = out.forbidden = true; out.sources.push(label); continue; }
    const f = book.friendly.some(t => tokenMatches(t, id)) || pickMatches(row.picks?.f, id);
    const x = book.forbidden.some(t => tokenMatches(t, id)) || pickMatches(row.picks?.x, id);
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
function splitTop(s) {
  const out = []; let d = 0, cur = "";
  for (const ch of String(s)) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { out.push(cur); cur = ""; } else cur += ch; }
  if (cur.trim()) out.push(cur);
  return out.flatMap(x => x.split(/\s+и\s+(?![^()]*\))/)).map(x => x.trim().replace(/\.$/, "")).filter(Boolean);
}
/** Навык из английского «Trade (Jeweler)» → { skill } | { group, spec }. */
export function skillFromEnglish(str) {
  const s = norm(str);
  if (EN_FLAT[s]) return { skill: EN_FLAT[s] };
  const raw = String(str ?? "");
  const m = s.match(/^([a-z .\-]+?)\s*\((.+)\)$/);
  if (m && EN_GROUP[m[1].trim()]) return { group: EN_GROUP[m[1].trim()], spec: raw.slice(raw.indexOf("(") + 1, raw.lastIndexOf(")")).trim() };
  if (EN_GROUP[s]) return { group: EN_GROUP[s], spec: "" };
  return null;
}
// Конец предложения — только «. » перед заглавной буквой: «W.b», «мин. 1», «т.е.» не рвут фразу.
const SENT_SPLIT = /(?<=[.!?…])\s+(?=[А-ЯЁA-Z«])(?<!(?:^|[\s(])(?:мин|макс|см|стр|др|пр|доп|ед|напр)\.\s+)/;
/**
 * Факты градации: что выдаётся и какие эффекты. desc → {
 *   skills:[{label,id}], talents:[name], traits:[name], unnatural:[{abbr,val}],
 *   items:[{html, kind}] }  kind: grant | active | leader | passive.
 */
export function gradeFacts(desc) {
  const text = String(desc || "");
  const skills = [], talents = [], traits = [], unnatural = [];
  for (const m of text.matchAll(/получа\S*\s+навык(?:и)?\s+(.+?)(?=\.|,\s*а также|\s+и\s+(?:талант|фокус|трейт)|;|$)/gi)) {
    for (const part of splitTop(m[1])) {
      // «Parry или повышает его на ступень» — хвост после «или/если/когда» не часть имени
      const id = skillFromEnglish(part.replace(/\s+(?:или|если|когда)\s.*$/i, "").replace(/\s*\+\d+$/, "").replace(/^(любые?|любое)\s+/i, ""));
      if (id) skills.push({ label: skillIdLabel(id), id, src: part });
    }
  }
  // Имя таланта/трейта: Заглавные слова со связками (Run and Gun, From Beyond) и (уточнение).
  const NAME = /([A-Z][A-Za-z'-]*(?:\s+(?:and|of|the|in|on|to|[A-Z][A-Za-z'-]*))*(?:\s*\([^)]*\))?)/.source;
  const clip = n => n.replace(/\s*\([^)]*[А-Яа-яЁё][^)]*\)/, "").trim();   // русское пояснение в скобках — не часть имени
  // «таланты A, B (Melee) и C» — весь перечень до конца предложения.
  const listOf = (word, out) => {
    for (const m of text.matchAll(new RegExp(word + "(?:ы)?\\s+(.+?)(?=\\.(?:\\s|$)|;|$)", "g")))
      for (const part of splitTop(m[1])) {
        const mm = part.match(new RegExp("^" + NAME));
        if (!mm) break;               // перечень кончился («…, а также», «талант души из камня, если…»)
        out.push(clip(mm[1]));
      }
  };
  listOf("талант", talents);
  listOf("трейт", traits);
  const CHAR_ABBR = /^(WS|BS|S|T|A|Ag|I|Int|P|Per|W|WP|F|Fel|Inf)$/;
  for (const m of text.matchAll(/Unnatural\s+([A-Za-z.]+)\s*\(\+?(\d+)\)/g)) if (CHAR_ABBR.test(m[1])) unnatural.push({ abbr: m[1], val: Number(m[2]) });
  const items = text.split(SENT_SPLIT).map(s => s.trim()).filter(s => s.length > 2).map(s => {
    const kind = /во главе отряд|подчин[её]нн/i.test(s) ? "leader"
      : /раз в (бой|раунд|сцену|ход|битву|день|сессию)|за (полудействие|полное действие|свободное действие|реакцию)|может пройти тест/i.test(s) ? "active"
      : /получает (навык|талант|трейт|фокус|Unnatural|бонус|свойство)/i.test(s) ? "grant" : "passive";
    const html = esc(s)
      .replace(/([+−\-–]\s?\d+(?:\s?×\s?[A-Za-zА-Яа-я.]+)?|×\s?\d+|\d+d\d+(?:\s?[+−-]\s?\d+)?|\b\d+\s?(?:метр[А-Яа-яЁё]*|час[А-Яа-яЁё]*|ход[А-Яа-яЁё]*|раунд[А-Яа-яЁё]*))/g, `<b class="n">$1</b>`)
      .replace(/(?<![A-Za-zА-Яа-яЁё.])([A-Z][a-z](?:[A-Za-z'’\-]|&#39;)*(?:\s(?:of|and|the)?\s?[A-Z](?:[A-Za-z'’\-]|&#39;)+)*(?:\s?\([^)]*\))?)/g, `<em>$1</em>`);
    return { html, kind };
  });
  return { skills, talents, traits, unnatural, items };
}

/**
 * Проверка требований Пути (Варлок — Путь Воина на «Следующий»; Командование —
 * Путь Воина хотя бы «Новичок»). → строка-предупреждение или "".
 */
export function pathRequirementIssue(system, key) {
  const need = { warlock: "next", command: "novice" }[key];
  if (!need) return "";
  const ok = pathRows(system).some(r => ["Путь Воина", "Малые Аспекты"].includes(AZURIANE_PATHS[r.key]?.group)
    && PATH_GRADE_ORDER.indexOf(r.grade) >= PATH_GRADE_ORDER.indexOf(need));
  return ok ? "" : (PATH_BOOK[key]?.req || "Требование Пути не выполнено.");
}

/** Выдать навыки (+0, бесплатно) и таланты всех достигнутых градаций Пути. */
export async function grantPathGifts(actor, row, packDocs) {
  const path = AZURIANE_PATHS[row?.key]; if (!path) return { skills: 0, talents: 0, missing: [] };
  const upto = PATH_GRADE_ORDER.indexOf(row.grade);
  const facts = PATH_GRADE_ORDER.slice(0, upto + 1).map(g => path.grades?.[g]).filter(Boolean).map(g => gradeFacts(g.desc));
  const sys = actor.system, upd = {}, missing = [];
  let nSkills = 0, nTal = 0;
  const RANKS = ["untrained", "knows", "trained", "veteran", "expert"];
  const groups = {};
  for (const f of facts) for (const s of f.skills) {
    if (s.id.skill) {
      const cur = sys.skills?.[s.id.skill]; if (!cur) continue;
      if (RANKS.indexOf(cur.rank || "untrained") < 1) { upd[`system.skills.${s.id.skill}.rank`] = "knows"; nSkills++; }
      if (RANKS.indexOf(cur.grantedRank || "untrained") < 1) upd[`system.skills.${s.id.skill}.grantedRank`] = "knows";
    } else if (s.id.group && s.id.spec && !/люб/i.test(s.id.spec)) {
      const list = groups[s.id.group] ??= foundry.utils.deepClone(sys.groupSkills?.[s.id.group] ?? []);
      for (const rawSpec of s.id.spec.split(/,\s*/)) {
        const spec = ruSpecialty(rawSpec);
        const e = list.find(x => specialtyMatches(x.specialty, spec));
        if (e) { if (RANKS.indexOf(e.rank || "untrained") < 1) { e.rank = "knows"; e.grantedRank = "knows"; nSkills++; } }
        else { list.push({ specialty: spec, rank: "knows", grantedRank: "knows", char: GROUP_SKILLS_DEF[s.id.group]?.char, cost: 0 }); nSkills++; }
      }
    }
  }
  for (const [g, list] of Object.entries(groups)) upd[`system.groupSkills.${g}`] = list;
  if (Object.keys(upd).length) await actor.update(upd);
  const wantTal = [...new Set(facts.flatMap(f => f.talents))];
  if (wantTal.length) {
    const lib = await packDocs("warhammer-dbc.talents");
    const owned = new Set(actor.items.filter(i => i.type === "talent").map(i => norm(i.name.split(" / ")[0])));
    const toCreate = [];
    for (const t of wantTal) {
      const base = norm(t.replace(/\s*\([^)]*\)/, ""));
      if (owned.has(norm(t)) || owned.has(base)) continue;
      const doc = lib.find(d => norm(d.name.split(" / ")[0]) === norm(t)) || lib.find(d => norm(d.name.split(" / ")[0]) === base);
      if (!doc) { missing.push(t); continue; }
      const data = doc.toObject(); delete data._id;
      foundry.utils.setProperty(data, "system.granted", true);
      foundry.utils.setProperty(data, "system.source", `Путь: ${path.label}`);
      toCreate.push(data);
    }
    if (toCreate.length) { await actor.createEmbeddedDocuments("Item", toCreate); nTal = toCreate.length; }
  }
  return { skills: nSkills, talents: nTal, missing };
}

/** Бросок «Заблудиться» при переходе на градацию target (novice/next/master). */
export async function rollLostChance(actor, row, target) {
  const thr = LOST_CHANCE[target]; if (!thr) return null;
  const roll = await new Roll("1d100").evaluate();
  const lost = roll.total >= thr;
  const label = AZURIANE_PATHS[row.key]?.label || row.key;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper: game.users.filter(u => u.isGM).map(u => u.id),
    rolls: [roll],
    content: `<div class="wh-path-card ${lost ? "lost" : ""}"><b>${label} — ${PATH_GRADES[target]}</b>
      <div>Шанс Заблудиться: d100 = <b>${roll.total}</b> (нужно ${thr}${thr < 100 ? "+" : ""})</div>
      <div>${lost ? "Персонаж <b>Заблудился</b>: Путь не завершить, открыт подъём до «Заблудившегося» через особую миссию. Можно сжечь Очко Судьбы, чтобы этого избежать (максимум — Мастер)." : "Путь продолжается."}</div></div>`
  });
  return { roll: roll.total, lost };
}
