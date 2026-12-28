// module/sheets/character/grant-lists.mjs
// Массовая выдача стартовых Черт, Талантов, диалоги выбора и базовые импланты Механикум/Скитариев.

import { esc } from "../../helpers/html.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { cleanNorm } from "../../helpers/utils.mjs";
import { getTalentEnMap } from "../../constants/talent-trait-index.mjs";
import { Dialog, TALENT_ALIAS, ruSpec, ruTalentEntry } from "./shared.mjs";
import { describeTalentEntry } from "./talent-describe.mjs";

const STACKABLE_TALENTS = new Set(["psy rating", "sound constitution"]);

const EDITORIAL_PAREN_RE = /^(?:корбук|глава|стр\.?|книга|если\s|при\s+(?:совпадении|дубле|выборе|избирательном)|в\s+пределах|компенсируется|покрывает|засчитывается|суммарно\s+на|под\s+выбранн|без\s+требования|выдаётся|взамен|пилотирование|\+1\s*к\s*б?pr|дополнительно\s+weapon|и\s+weapon\s+training)/i;

const NON_TALENT_SKILL_RE = /^(?:Linguistics|Common Lore|Forbidden Lore|Scholastic Lore|Com\.?\s*Lore|For\.?\s*Lore|Schol\.?\s*Lore|Operate|Navigation|Trade)\b.*\+\d+/i;

const PURE_XP_RE = /^\s*\+?\d[\d\s]*(?:xp|хр|опыта)(?=\s|$|[.,;)])/i;

function splitTopLevelDelim(str, isSep) {
  const out = [];
  let depth = 0, cur = "";
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    const step = depth === 0 ? isSep(s, i) : 0;
    if (step > 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      i += step - 1;
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Срезает хвостовые библиографические/комментарийные скобки «(корбук, стр. 97; ...)» и «(глава IV)», извлекая вложенные «и Weapon Training (...)». */
export function stripEditorialTalentParens(raw) {
  let s = String(raw || "").trim();
  const extras = [];
  // Убираем хвостовой комментарий после «; ...» и «. Если ...» на верхнем уровне скобок.
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      if (ch === ";") { s = s.slice(0, i).trim(); break; }
      if (ch === "." && /^\.\s+(?:Если|При\s+совпадении|В\s+случае)/i.test(s.slice(i))) {
        s = s.slice(0, i).trim();
        break;
      }
    }
  }
  s = s.replace(/[.;]+$/g, "").trim();
  // Убираем ведущий русский союз перед английским талантом: «а также на выбор Exotic Weapon Training...».
  s = s.replace(/^а\s+также\s+(?:на\s+выбор\s+)?(?=[A-Z])/i, "").trim();
  // Убираем хвостовое «на выбор [под стартовое оружие]» до снятия библиографических скобок.
  s = s.replace(/\s+на\s+выбор(?:\s+под\s+стартовое\s+оружие)?$/i, "").trim();
  // Снимаем хвостовые редакционные скобки.
  while (s.endsWith(")")) {
    let d = 0, open = -1;
    for (let i = s.length - 1; i >= 0; i--) {
      if (s[i] === ")") d++;
      else if (s[i] === "(") {
        d--;
        if (d === 0) { open = i; break; }
      }
    }
    if (open <= 0) break;
    const inside = s.slice(open + 1, -1).trim();
    if (!EDITORIAL_PAREN_RE.test(inside)) break;
    // Особый случай: «Weapon Training (Shock) (и Weapon Training (Chain), если ещё не изучен)»
    const extraM = inside.match(/^и\s+([A-Z][A-Za-z\- ']+(?:\s*\([^)]*\))?)/);
    if (extraM) extras.push(extraM[1].trim());
    s = s.slice(0, open).trim();
  }
  s = s.replace(/\s+на\s+выбор(?:\s+под\s+стартовое\s+оружие)?$/i, "").trim();
  return { text: s.replace(/[.;]+$/g, "").trim(), extras };
}

function splitBilingualTalentPair(str) {
  const bySlash = splitTopLevelDelim(str, (s, idx) => (s[idx] === "/" ? 1 : 0));
  if (bySlash.length !== 2) return null;
  const a = bySlash[0].trim(), b = bySlash[1].trim();
  if (!a || !b) return null;
  const aRu = /[а-яё]/i.test(a), bRu = /[а-яё]/i.test(b);
  const aEn = /[a-z]/i.test(a), bEn = /[a-z]/i.test(b);
  if (!aRu && aEn && bRu) return { en: a, ru: b };
  if (aRu && !bRu && bEn) return { en: b, ru: a };
  return null;
}

/** Разделяет альтернативы «или» / «/» ТОЛЬКО на верхнем уровне (не внутри скобок и не двуязычные «EN / RU» или «RU / EN»). */
export function splitTopLevelTalentOr(entry) {
  const s = String(entry || "").trim();
  if (!s) return [];
  // Сначала режем по « или » на верхнем уровне.
  const byOr = splitTopLevelDelim(s, (str, idx) => {
    const m = str.slice(idx).match(/^\s+или\s+/i);
    return m ? m[0].length : 0;
  });
  const out = [];
  for (const part of byOr) {
    // Режем по «/» на верхнем уровне, только если это не двуязычное имя «English / Русский» или «Русский / English».
    if (splitBilingualTalentPair(part)) {
      out.push(part.trim());
      continue;
    }
    const bySlash = splitTopLevelDelim(part, (str, idx) => (str[idx] === "/" ? 1 : 0));
    if (bySlash.length > 1) {
      for (const p of bySlash) out.push(p.trim());
    } else {
      out.push(part.trim());
    }
  }
  return out.filter(Boolean);
}

/** Разбирает одну очищенную запись таланта: базовое имя, специализацию, кратность (×N) и флаг стекуемости. */
export function parseTalentEntry(raw) {
  const { text } = stripEditorialTalentParens(raw);
  if (!text) return null;
  // Двуязычная запись «Bastion of Iron Will / Оплот Железной Воли» или «Резервуар Узлов / Nodal Reservoir» → берём английскую часть.
  let work = text;
  const biPair = splitBilingualTalentPair(work);
  if (biPair) work = biPair.en;
  const m = work.match(/^([^(]+?)\s*(?:\((.*)\))?\s*$/);
  const rawBase = (m ? m[1] : work).replace(/[.;]+$/g, "").trim();
  let spec = (m && m[2]) ? m[2].trim() : "";
  const normBase = cleanNorm(rawBase);
  const ruMappedEn = /[а-яё]/i.test(rawBase)
    ? getTalentEnMap().get(normBase.replace(/ё/g, "е"))
    : "";
  const canonical = TALENT_ALIAS[ruMappedEn || normBase] || ruMappedEn || normBase;
  const stackable = STACKABLE_TALENTS.has(canonical);
  let count = 1;
  if (stackable) {
    const cm = spec.match(/^[×xх+]\s*(\d+)$/i) || spec.match(/^(\d+)$/);
    if (cm) {
      count = Math.max(1, Number(cm[1]) || 1);
      spec = "";
    }
  } else if (spec) {
    // Кратность внутри специализации (напр. «Minion (Высший, Машина, ×2)») → count = 2, spec = «Высший, Машина».
    const multM = spec.match(/(?:,\s*|\s+)[×xх]\s*(\d+)\s*$/i);
    if (multM) {
      count = Math.max(1, Number(multM[1]) || 1);
      spec = spec.slice(0, multM.index).replace(/,\s*$/, "").trim();
    }
  }
  return { raw: text, baseName: rawBase, canonical, spec, count, stackable };
}

function normImplantName(s) {
  return String(s || "")
    .replace(/[’‘`]/g, "'")
    .replace(/[–—−]/g, "-")
    .replace(/ё/gi, "е")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function sameBilingualImplant(a, b) {
  const na = normImplantName(a);
  const nb = normImplantName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const halves = (raw) => String(raw || "").split("/").map(normImplantName).filter(Boolean);
  const ha = halves(a), hb = halves(b);
  return ha.some(p => hb.includes(p));
}

const REPEATABLE_TALENT_RE = /\b(sound constitution|rune library|rune calculator|psy rating|weapon training|exotic weapon training|peer|enemy|resistance|hatred|infused knowledge|flesh render|lesser minion of chaos|minion of chaos|greater minion of chaos|favoured by the warp|warp lock|hardy|talented|skill mastery|characteristic training)\b|крепкое телосложение|библиотека рун|вычислитель рун|пси-?рейтинг|владение оружием|экзотическое оружие|свой среди|враг|сопротивляемость|ненависть|приспешник/i;
const REPEATABLE_TEXT_RE = /можно\s+взять\s+(?:до\s+\d+|несколько|многократно|повторно)|брать\s+(?:до\s+\d+|несколько|повторно)|multiple\s+times|more\s+than\s+once|each\s+time\s+this\s+talent\s+is\s+taken/i;

export function isStackableTalent(name = "", doc = null) {
  if (REPEATABLE_TALENT_RE.test(String(name || ""))) return true;
  const txt = `${doc?.system?.benefit || ""} ${doc?.system?.notes || ""}`;
  return REPEATABLE_TEXT_RE.test(txt);
}

export async function createTraitsFromList(actor, list, source = "") {
  if (!Array.isArray(list) || !list.length) return 0;
  const srcTrim = String(source || "").trim();
  // Защищаем от дублей только при повторном прогоне того же источника (идемпотентность).
  // Черты из других источников или выданные вручную больше не блокируют выдачу из меню.
  const sameSourceCounts = new Map();
  if (srcTrim) {
    for (const i of actor.items) {
      if (i.type !== "trait") continue;
      if (String(i.system?.source || "").trim() !== srcTrim) continue;
      sameSourceCounts.set(i.name, (sameSourceCounts.get(i.name) || 0) + 1);
    }
  }
  const toCreate = [];
  for (const t of list) {
    if (!t?.name) continue;
    const prev = sameSourceCounts.get(t.name) || 0;
    if (srcTrim && prev > 0) {
      sameSourceCounts.set(t.name, prev - 1);
      continue;
    }
    toCreate.push({
      name: t.name,
      type: "trait",
      system: {
        benefit:   t.benefit || "",
        source,
        hasRating: t.hasRating || false,
        rating:    t.rating || 0,
        effects: { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0, ...(t.effects || {}) }
      }
    });
  }
  if (toCreate.length) await actor.createEmbeddedDocuments("Item", toCreate);
  return toCreate.length;
}

export function splitTopLevel(str) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(str)) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map(s => s.trim()).filter(Boolean);
}

export async function createTalentsFromList(actor, list, source = "", { stackOnExisting = false, idempotentStackable = false, dedupGlobal = false } = {}) {
  if (!Array.isArray(list) || !list.length) return 0;
  const canonOfItem = (name) => {
    const pair = splitBilingualTalentPair(name);
    const en = (pair ? pair.en : String(name || "").split("/")[0]).replace(/\s*\([^)]*\)\s*$/, "").trim();
    const n = cleanNorm(en);
    return TALENT_ALIAS[n] || n;
  };
  const specOfItem = (item) => {
    const sp = String(item?.system?.specialization || "").trim();
    if (sp) return sp;
    const en = String(item?.name || "").split("/")[0].trim();
    const m = en.match(/\(([^)]+)\)\s*$/);
    return m ? m[1].trim() : "";
  };
  const normSpecRu = (rawSpec) => {
    const s = String(rawSpec || "").trim();
    if (!s) return "";
    return s.split(/\s*,\s*/).map(part => ruSpec(part)).filter(Boolean).join(", ");
  };
  const canonKeyOf = (canon, spec) => `${canon}|${cleanNorm(normSpecRu(spec))}`;
  const srcTrim = String(source || "").trim();
  const srcNote = srcTrim ? `Стартовый талант: ${srcTrim}` : "";
  // Глобальный учёт уже имеющихся у актёра талантов: предотвращает дублирование неповторяемых талантов
  // между источниками (раса + архетип + родной мир + предсказание + путь + свободный пул) и EN/RU-дубли специализаций.
  const sameSourceCounts = new Map();
  const sameSourceStackCounts = new Map();
  const globalOwnedKeys = new Set();
  for (const i of actor.items) {
    if (i.type !== "talent") continue;
    const c = canonOfItem(i.name);
    const k = canonKeyOf(c, specOfItem(i));
    globalOwnedKeys.add(k);
    if (srcTrim) {
      const itemSrc = String(i.system?.source || "").trim();
      const itemNote = String(i.system?.notes || "").trim();
      if (itemSrc !== srcTrim && itemNote !== srcNote) continue;
      sameSourceCounts.set(k, (sameSourceCounts.get(k) || 0) + 1);
      if (STACKABLE_TALENTS.has(c)) sameSourceStackCounts.set(c, (sameSourceStackCounts.get(c) || 0) + 1);
    }
  }
  let lib = [];
  try {
    const pack = globalThis.game?.packs?.get?.("warhammer-dbc.talents");
    if (pack) lib = await packDocs(pack.collection);
  } catch (e) { /* библиотека недоступна — создадим заглушки */ }
  const byEng = new Map();
  const addToByEng = (arr) => {
    for (const d of arr || []) {
      const parts = String(d.name || "").split("/").map(p => cleanNorm(p.replace(/\s*\([^)]*\)\s*$/, ""))).filter(Boolean);
      for (const k of parts) if (!byEng.has(k)) byEng.set(k, d);
    }
  };
  addToByEng(lib);
  // Дополняем библиотеками из кода (на случай устаревшего/неперезалитого пака талантов — напр. Trench Bomber / Unusual Animals).
  try {
    const [{ LOYALIST_TALENTS_LIBRARY }, { TALENT_LIBRARY }, { ELITE_TALENTS_LIBRARY }] = await Promise.all([
      import("../../constants/loyalists.mjs"),
      import("../../constants/talents-library.mjs"),
      import("../../constants/elite-archetypes.mjs")
    ]);
    addToByEng(LOYALIST_TALENTS_LIBRARY);
    addToByEng(TALENT_LIBRARY);
    addToByEng(ELITE_TALENTS_LIBRARY);
  } catch { /* опциональный фолбэк */ }

  const buildItemData = (p, hit) => {
    const ruSpecStr = normSpecRu(p.spec);
    const fullName = hit ? hit.name : (ruSpecStr ? `${p.baseName} (${ruSpecStr})` : p.baseName);
    if (hit) {
      const sys = typeof hit.toObject === "function" ? hit.toObject().system : JSON.parse(JSON.stringify(hit.system || {}));
      sys.cost = 0;
      sys.granted = true;
      if (ruSpecStr) sys.specialization = ruSpecStr;
      else if (p.stackable) sys.specialization = "";
      if (source) sys.notes = `Стартовый талант: ${source}`;
      return { name: fullName, type: "talent", img: hit.img || "icons/svg/book.svg", system: sys };
    }
    return {
      name: fullName,
      type: "talent",
      system: {
        tier: 1,
        cost: 0,
        granted: true,
        specialization: ruSpecStr,
        notes: srcNote,
        benefit: source ? `Стартовый талант (${source}) — уточните выбор вручную.` : ""
      }
    };
  };

  const toCreate = [];
  const seen = new Set();
  const stackPending = new Map(); // canonical -> { parsed, hit, want }

  for (const raw of list) {
    if (!raw || PURE_XP_RE.test(String(raw))) continue;
    const p = parseTalentEntry(raw);
    if (!p || !p.baseName) continue;
    const hit = byEng.get(p.canonical) || byEng.get(cleanNorm(p.baseName));
    if (p.stackable) {
      const cur = stackPending.get(p.canonical);
      if (cur) cur.want += p.count;
      else stackPending.set(p.canonical, { parsed: p, hit, want: p.count });
      continue;
    }
    const fullName = hit ? hit.name : p.raw;
    const key = canonKeyOf(p.canonical || canonOfItem(fullName), p.spec);
    const repeatable = isStackableTalent(fullName, hit) || isStackableTalent(p.baseName, hit);
    if (p.count > 1) {
      const prevSame = sameSourceCounts.get(key) || 0;
      const addCopies = Math.max(0, p.count - prevSame);
      sameSourceCounts.set(key, Math.max(0, prevSame - p.count));
      for (let cIdx = 0; cIdx < addCopies; cIdx++) toCreate.push(buildItemData(p, hit));
      continue;
    }
    // Неповторяемые таланты и параметрические с точно такой же специализацией (RU↔EN):
    // при dedupGlobal (создание персонажа) не дублируем ни между источниками, ни при повторном прогоне;
    // при обычном вызове (напр. выдача элитного архетипа) дедуплицируем только в рамках того же источника.
    if (!repeatable || p.spec) {
      const prevSame = sameSourceCounts.get(key) || 0;
      if (dedupGlobal && globalOwnedKeys.has(key)) {
        if (srcTrim && prevSame > 0) sameSourceCounts.set(key, prevSame - 1);
        continue;
      }
      if (!dedupGlobal && srcTrim && prevSame > 0) {
        sameSourceCounts.set(key, prevSame - 1);
        continue;
      }
      if (seen.has(key)) continue;
      seen.add(key);
    }
    toCreate.push(buildItemData(p, hit));
  }

  for (const [canon, { parsed, hit, want }] of stackPending.entries()) {
    const haveSame = sameSourceStackCounts.get(canon) || 0;
    const addN = (!stackOnExisting && idempotentStackable) ? Math.max(0, want - haveSame) : want;
    for (let i = 0; i < addN; i++) {
      toCreate.push(buildItemData(parsed, hit));
    }
  }

  if (toCreate.length) await actor.createEmbeddedDocuments("Item", toCreate);
  return toCreate.length;
}

function isValidTalentAtom(raw) {
  const { text } = stripEditorialTalentParens(raw);
  if (!text) return false;
  if (PURE_XP_RE.test(text)) return true;
  let head = text.split("(")[0].trim();
  const pair = splitBilingualTalentPair(head);
  if (pair) head = pair.en;
  if (/^[A-Za-z]/.test(head) && !/[а-яё]/i.test(head)) return true;
  // Известные русскоязычные таланты (напр. Некронов «Квантовый Кузнец», «Ритуал Самоконтроля»)
  const ruKey = cleanNorm(head).replace(/ё/g, "е");
  return Boolean(ruKey && getTalentEnMap().has(ruKey));
}

function parseWildCount(text) {
  const s = String(text || "");
  const dm = s.match(/\d+/);
  if (dm) return Math.max(1, parseInt(dm[0], 10) || 1);
  if (/\b(?:четыр[её]|four)\b/i.test(s)) return 4;
  if (/(?:^|[^\p{L}])(?:три|тр[её]х|three)(?=$|[^\p{L}])/iu.test(s)) return 3;
  if (/(?:^|[^\p{L}])(?:два|две|двух|two)(?=$|[^\p{L}])/iu.test(s)) return 2;
  return 1;
}

function expandNestedSpecOptions(entry) {
  const m = String(entry || "").match(/^([^(]+?)\s*\(([^)]*)\)\s*$/);
  if (!m) return null;
  const base = m[1].replace(/[.;]+$/g, "").trim();
  const inside = m[2].trim();
  const insideClean = inside.replace(/\s+[—–-]\s+.*$/, "").trim();
  if (/^two[\s-]+weapon[\s-]+wielder$/i.test(base) && /люб/i.test(insideClean)) {
    return [`${base} (Melee)`, `${base} (Ranged)`];
  }
  if (/\s+или\s+/i.test(insideClean)) {
    const specOpts = insideClean.split(/\s*,\s*|\s+или\s+/i).map(x => x.trim()).filter(Boolean);
    if (specOpts.length > 1) return specOpts.map(sp => `${base} (${sp})`);
  }
  if (insideClean.includes("/") && !/[а-яё]/i.test(insideClean)) {
    const specOpts = insideClean.split(/\s*\/\s*/).map(x => x.trim()).filter(Boolean);
    if (specOpts.length > 1) return specOpts.map(sp => `${base} (${sp})`);
  }
  return null;
}

export async function buildStartingTalentPlan(rawList) {
  const rawTokens = [];
  const special = [];
  for (const r of (rawList || [])) {
    let full = String(r || "").trim();
    if (!full) continue;
    // Отсекаем хвостовое предложение-оговорку («. Если какой-либо из указанных талантов...»),
    // чтобы его запятые не порождали мусорные токены.
    let depth = 0;
    for (let i = 0; i < full.length; i++) {
      const ch = full[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      else if (depth === 0 && ch === "." && /^\.\s+(?:Если\s+(?:какой-либо|один\s+из)|При\s+совпадении)/i.test(full.slice(i))) {
        const tail = full.slice(i + 1).trim();
        if (tail) special.push(tail);
        full = full.slice(0, i).trim();
        break;
      }
    }
    for (const e of splitTopLevel(full)) rawTokens.push(e);
  }

  const real = [];
  for (const tok of rawTokens) {
    if (PURE_XP_RE.test(tok) || /\d[\d\s]*(?:xp|хр|опыта)\s+на\s+(?:психосил|техночудес)/i.test(tok)) {
      special.push(tok);
      continue;
    }
    if (/бесплатн[а-яё]*\s+техночуд/i.test(tok) || NON_TALENT_SKILL_RE.test(tok)) {
      special.push(tok);
      continue;
    }
    const { text, extras } = stripEditorialTalentParens(tok);
    if (!text) {
      special.push(tok);
      continue;
    }
    // Союз «и» между двумя талантами: «Weapon Training (Bolt) и Weapon Training (Power)».
    const conjParts = splitTopLevelDelim(text, (str, idx) => {
      const m = str.slice(idx).match(/^\s+и\s+(?=[A-ZА-ЯЁ])/);
      return m ? m[0].length : 0;
    });
    const validParts = [];
    let allValid = true;
    for (const cp of conjParts) {
      const alts = splitTopLevelTalentOr(cp);
      if (!alts.length || !alts.every(isValidTalentAtom)) { allValid = false; break; }
      validParts.push(cp);
    }
    if (!allValid) {
      special.push(tok);
      continue;
    }
    for (const p of validParts) real.push(p);
    for (const ex of extras) if (isValidTalentAtom(ex)) real.push(ex);
  }

  let lib = [];
  try {
    const p = globalThis.game?.packs?.get?.("warhammer-dbc.talents");
    if (p) lib = await packDocs(p.collection);
  } catch (e) {}
  const byEng = new Map();
  for (const d of lib) {
    const parts = String(d.name || "").split("/").map(p => cleanNorm(p.replace(/\s*\([^)]*\)\s*$/, ""))).filter(Boolean);
    for (const k of parts) if (!byEng.has(k)) byEng.set(k, d);
  }
  const find = base => byEng.get(cleanNorm(base)) || byEng.get(TALENT_ALIAS[cleanNorm(base)] || "\0");
  const optsOf = base => {
    const s = find(base)?.system?.specialization || "";
    if (!s || /люб|кажд|для каждого|организац/i.test(s)) return null;
    return s.split(",").map(x => ruSpec(x.trim())).filter(Boolean);
  };

  const fixed = [], choices = [];
  for (const e of real) {
    const topAlts = splitTopLevelTalentOr(e);
    if (topAlts.length > 1) {
      const options = [];
      for (const a of topAlts) {
        if (PURE_XP_RE.test(a)) { options.push(a.trim()); continue; }
        const cleaned = stripEditorialTalentParens(a).text || a.trim();
        if (!cleaned) continue;
        const expanded = expandNestedSpecOptions(cleaned);
        if (expanded) options.push(...expanded);
        else options.push(cleaned);
      }
      const wildOptions = {};
      for (const opt of options) {
        const wm = opt.match(/^([^(]+?)\s*\(([^)]*)\)\s*$/);
        if (wm && /люб|\d+\s+(?:групп|организац)[а-яё]*\s+на\s+выбор/i.test(wm[2])) {
          const wBase = wm[1].replace(/[.;]+$/g, "").trim();
          wildOptions[opt] = { base: wBase, count: parseWildCount(wm[2]), opts: optsOf(wBase) };
        }
      }
      const hasWildOpts = Object.keys(wildOptions).length > 0;
      choices.push({
        type: "or",
        raw: e,
        options,
        optionInfo: options.map(o => describeTalentEntry(o, lib)),
        ...(hasWildOpts ? { wildOptions } : {})
      });
      continue;
    }
    // Проверяем скобки: «(любые 2)», «(Las, Primary, любые 2)», «(1 группа на выбор)» или варианты «(Las/SP/Shock)», «(Еретики, Ксеносы или Псайкеры)».
    const m = e.match(/^([^(]+?)\s*\(([^)]*)\)\s*$/);
    if (m) {
      const base = m[1].replace(/[.;]+$/g, "").trim();
      const inside = m[2].trim();
      if (/люб|\d+\s+(?:групп|организац)[а-яё]*\s+на\s+выбор/i.test(inside)) {
        const beforeSemi = inside.split(";")[0];
        const parts = beforeSemi.split(",").map(x => x.trim()).filter(Boolean);
        const wildIdx = parts.findIndex(p => /люб|\d+\s+(?:групп|организац)[а-яё]*\s+на\s+выбор/i.test(p));
        const fixedSpecs = wildIdx > 0
          ? parts.slice(0, wildIdx).filter(p => !EDITORIAL_PAREN_RE.test(p) && !/^(?:корбук|стр\.?|глава)/i.test(p))
          : [];
        if (fixedSpecs.length) {
          fixed.push(`${base} (${fixedSpecs.join(", ")})`);
        }
        const wildPart = wildIdx >= 0 ? parts[wildIdx] : inside;
        const count = parseWildCount(wildPart);
        choices.push({
          type: "wild",
          raw: fixedSpecs.length ? `${base} (${wildPart})` : e,
          base,
          count,
          opts: optsOf(base),
          baseInfo: describeTalentEntry(base, lib)
        });
        continue;
      }
      const expanded = expandNestedSpecOptions(e);
      if (expanded) {
        choices.push({ type: "or", raw: e, options: expanded, optionInfo: expanded.map(o => describeTalentEntry(o, lib)) });
        continue;
      }
    }
    fixed.push(e);
  }
  return { fixed, fixedInfo: fixed.map(f => describeTalentEntry(f, lib)), choices, special };
}

export async function applyStartingTalents(sheet, rawList, source = "", talentPicks = null, opts = {}) {
  const plan = await buildStartingTalentPlan(rawList);
  if (!plan.fixed.length && !plan.choices.length) return 0;
  const chosen = talentPicks ?? await promptTalentChoices(plan.choices, ruTalentEntry);
  // Если среди выборов вместо таланта взята альтернатива «+500 опыта» (напр. Лесной Владыка) — начисляем идемпотентную дельту XP.
  const xpBonus = (chosen || []).reduce((sum, raw) => {
    const m = String(raw || "").match(/^\s*\+?(\d[\d\s]*)(?:xp|хр|опыта)(?=\s|$|[.,;)])/i);
    return sum + (m ? (Number(m[1].replace(/\s+/g, "")) || 0) : 0);
  }, 0);
  if (typeof sheet?.actor?.update === "function") {
    // Каждое становление имеет собственный источник бонуса. Стартовый XP хранится отдельно.
    const marker = opts.eliteMarker;
    const prevBonus = marker
      ? Number(marker.getFlag("warhammer-dbc", "eliteMarker")?.xpBonus) || 0
      : Number(sheet.actor.getFlag?.("warhammer-dbc", "creationTalentXpBonus")) || 0;
    const delta = xpBonus - prevBonus;
    if (delta !== 0) {
      const curTotal = Number(sheet.actor.system?.experience?.total) || 0;
      const patch = { "system.experience.total": Math.max(0, curTotal + delta) };
      if (marker) await marker.update({ "flags.warhammer-dbc.eliteMarker.xpBonus": xpBonus });
      else patch["flags.warhammer-dbc.creationTalentXpBonus"] = xpBonus;
      await sheet.actor.update(patch);
    }
  }
  return await createTalentsFromList(sheet.actor, [...plan.fixed, ...chosen], source, opts);
}

export function promptTalentChoices(choices, nameOf = (s => String(s))) {
  if (!choices || !choices.length) return Promise.resolve([]);
  const rows = choices.map((c, i) => {
    if (c.type === "or") {
      const opts = c.options.map(o => `<option value="${esc(o)}">${esc(nameOf(o))}</option>`).join("");
      return `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">Выбор:</label><select class="wtc-sel" data-ci="${i}" data-cj="0">${opts}</select></div>`;
    }
    let inputs = "";
    for (let j = 0; j < c.count; j++) {
      if (c.opts) {
        const opts = c.opts.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join("");
        inputs += `<select class="wtc-sel wtc-mini" data-ci="${i}" data-cj="${j}">${opts}</select>`;
      } else {
        inputs += `<input type="text" class="wtc-inp" data-ci="${i}" data-cj="${j}" placeholder="специализация"/>`;
      }
    }
    return `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">${esc(nameOf(c.base))} <span class="wtc-x">×${c.count}</span></label><div class="wtc-inputs">${inputs}</div></div>`;
  }).join("");

  return new Promise(resolve => {
    new Dialog({
      title: "Выбор стартовых талантов",
      content: `<div class="wh-talent-choices"><p class="wtc-hint">Уточните таланты-выборы:</p>${rows}</div>`,
      buttons: {
        ok: {
          label: "Применить",
          callback: html => {
            const result = [];
            html.find("[data-ci]").each((_, el) => {
              const c = choices[Number(el.dataset.ci)];
              const v = String(el.value || "").trim();
              if (!v) return;
              result.push(c.type === "wild" ? `${c.base} (${v})` : v);
            });
            resolve(result);
          }
        }
      },
      default: "ok",
      close: () => resolve([])
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-talent-dialog"], width: 480 }).render(true);
  });
}

export async function grantMechanicusImplants(actor, eliteGrant = "") {
  const existing = actor.items.filter(i => i.type === "implant" || i.type === "cybernetic");
  const { MECHANICUS_IMPLANTS } = await import("../../constants/implants.mjs");
  const toAdd = [], toInstall = [];
  for (const data of MECHANICUS_IMPLANTS) {
    const found = existing.find(i => sameBilingualImplant(i.name, data.name));
    if (!found) {
      const d = foundry.utils.deepClone(data);
      d.flags = { ...(d.flags || {}), "warhammer-dbc": { ...(d.flags?.["warhammer-dbc"] || {}), installed: true } };
      if (eliteGrant) d.flags["warhammer-dbc"].eliteGrant = eliteGrant;
      toAdd.push(d);
    } else if (!eliteGrant && !found.getFlag("warhammer-dbc", "installed")) {
      toInstall.push({ _id: found.id, "flags.warhammer-dbc.installed": true });
    }
  }
  if (toAdd.length) await actor.createEmbeddedDocuments("Item", toAdd);
  if (toInstall.length) await actor.updateEmbeddedDocuments("Item", toInstall);
  return toAdd.length;
}

export async function grantSkitariiWarPlate(actor) {
  const { SKITARII_WAR_PLATE } = await import("../../constants/implants.mjs");
  const found = actor.items.find(i => (i.type === "implant" || i.type === "cybernetic") && sameBilingualImplant(i.name, SKITARII_WAR_PLATE.name));
  if (found) {
    if (!found.getFlag("warhammer-dbc", "installed")) {
      await found.update({ "flags.warhammer-dbc.installed": true });
    }
    return 0;
  }
  const d = foundry.utils.deepClone(SKITARII_WAR_PLATE);
  d.flags = { "warhammer-dbc": { creationGear: true, installed: true } };
  await actor.createEmbeddedDocuments("Item", [d]);
  return 1;
}
