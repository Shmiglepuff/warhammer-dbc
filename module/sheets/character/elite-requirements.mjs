// module/sheets/character/elite-requirements.mjs
// Чистый разбор и проверка требований Элитных Архетипов и Талантов (без UI).

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { _hasChaosPatron } from "../../data/derived/character/predicates.mjs";
import { SKILL_SPECIALTY_RU, specialtyMatches } from "../../constants/skills.mjs";
import { packIndex } from "../../helpers/pack-cache.mjs";
import { PATH_REQ_RE, actorEliteEntries, eliteRaceMatch, exoditeIgnoresPathReq } from "../../helpers/elites.mjs";

export const CH = {
  WS: "ws", BS: "bs", S: "s", T: "t", A: "ag", "А": "ag", I: "int", "І": "int",
  P: "per", "Р": "per", W: "wp", F: "fel", Inf: "inf"
};

export const enOf = (n) => String(n).split("/")[0].replace(/\s*\(.*\)\s*$/, "").trim().toLowerCase();

/** «Unnatural WS или BS (+2)» → ["Unnatural WS (+2)", "Unnatural BS (+2)"]; общие префикс и скобки. */
export function orOptions(tok) {
  const alts = String(tok).trim().split(/\s+или\s+/i).map(x => x.trim());
  const suf = (alts.at(-1).match(/\s*(\([^)]*\))\s*$/) || ["", ""])[1];
  const shared = suf && alts.slice(0, -1).every(x => !x.includes("("))
    && !alts.at(-1).slice(0, alts.at(-1).lastIndexOf(suf)).trim().includes(" ");
  if (shared) alts[alts.length - 1] = alts.at(-1).slice(0, alts.at(-1).lastIndexOf(suf)).trim();
  const pre = alts[0].includes(" ") ? alts[0].slice(0, alts[0].lastIndexOf(" ") + 1) : "";
  return alts.map((x, i) => `${i > 0 && !x.includes(" ") && pre ? pre : ""}${x}${shared ? " " + suf : ""}`.trim());
}

const SKILL_KEYS = {
  "acrobatics": "acrobatics", "athletics": "athletics", "awareness": "awareness", "charm": "charm", "command": "command",
  "commerce": "commerce", "deceive": "deceive", "dodge": "dodge", "inquiry": "inquiry", "interrogate": "interrogate",
  "intimidate": "intimidate", "logic": "logic", "medicae": "medicae", "parry": "parry", "psyniscience": "psyniscience",
  "scrutiny": "scrutiny", "security": "security", "sleight of hand": "sleightOfHand", "stealth": "stealth", "survival": "survival",
  "tech-use": "techUse", "tech use": "techUse"
};
const GROUP_KEYS = {
  "common lore": "commonLore", "com. lore": "commonLore", "com.lore": "commonLore", "com lore": "commonLore",
  "forbidden lore": "forbiddenLore", "for. lore": "forbiddenLore", "for.lore": "forbiddenLore", "for lore": "forbiddenLore",
  "scholastic lore": "scholasticLore", "schol. lore": "scholasticLore", "schol.lore": "scholasticLore", "schol lore": "scholasticLore",
  "trade": "trade", "operate": "operate", "navigation": "navigation", "linguistics": "linguistics"
};
const SPEC_RU = {
  xenos: "ксенос", daemons: "демон", daemonology: "демон", heresy: "ерес",
  "horus heresy and long war": "ересь хоруса", "horus heresy": "ересь хоруса", "long war": "долгая война",
  "warp, daemons and psykers": "варп, демоны и псайкеры",
  warp: "варп", necrontyr: "некрон",
  astartes: "астартес", inquisition: "инквизиц", imperium: "империум", "imperial creed": "кредо", "adeptus mechanicus": "механикус",
  "adeptus astartes": "астартес", "adeptus arbites": "арбитр", arbites: "арбитр", judgement: "суд",
  psykers: "псайкер", "the warp": "варп", chaos: "хаос", war: "войн", tactics: "тактик",
  "tactica imperialis": "тактик", armourer: "оружейн", weaponsmith: "оружейн", engineer: "инженер", technomat: "техномат",
  chymist: "химик", chymistry: "хим", voidship: "пустотн", aeronautica: "аэронав", surface: "наземн",
  stellar: "звёздн", "low gothic": "низкий готик", "high gothic": "высокий готик", thoughtmark: "мыслезнак",
  "chaos marks": "хаос", archeotech: "археотех", occult: "оккульт", legend: "легенд", genetics: "генетик",
  xenobiology: "ксенобиолог", "imperial guard": "гвард", ecclesiarchy: "экклезиарх", administratum: "администрат",
  underworld: "преступн", cryptology: "криптолог", astromancy: "астромант", tech: "тех", imperialis: "империал",
  merchant: "торгов", intrigue: "интриг", nobility: "знат", bureaucracy: "бюрократ", heraldry: "геральд",
  mechanicum: "механикус", "necron dynasties": "династии некрон", "triarch code": "кодекс триарх",
  "c'tan": "к'тан", "cryptek arts": "искусства криптек", "tactica necrontyr": "тактика некронтир",
  "noctilith engineering": "инженерия ноктилит", necrodermis: "некродермис", "sslyth language": "язык сслит"
};
const RANK_BONUS = { knows: 0, trained: 10, veteran: 20, expert: 30, master: 40 };
const rankOk = (rank, need) => Boolean(rank && rank !== "untrained" && (RANK_BONUS[rank] ?? -1) >= need);
const GOD_PREFIX_RE = /^(?:Кхорн|Слаанеш|Нургл|Тзинч|Неделимый|Доблесть|Стойкость|Чистота|Совершенство|Прозрение|Вера|Нет|None|—|-)$/i;
const VIRTUE_ALIASES = {
  "доблесть": "valour", "стойкость": "fortitude", "чистота": "perfection", "совершенство": "perfection",
  "прозрение": "insight", "вера": "faith", "кхорн": "khorne", "нургл": "nurgle", "слаанеш": "slaanesh", "тзинч": "tzeentch"
};

/** Проверка одного требования: true / false / null (решает ГМ). */
export function checkToken(tok, actor, opts = {}) {
  const s = actor?.system || {};
  let clean = String(tok || "").trim();
  if (!clean || GOD_PREFIX_RE.test(clean)) return { ok: null, have: "", skip: true };
  // Снимаем хвостовые библиографические пояснения «(корбук, стр. 59–60)», «(недоступен лоялистам...)», «(лоялисты Пути Трона...)».
  clean = clean
    .replace(/\s*\((?:корбук|глава|стр\.?|недоступен|лоялисты|для\s+)[^)]*\)\s*$/i, "")
    .replace(/^(?:характеристики|характеристика|влияние)\s+/i, "")
    .trim();

  if (/^Женщина$/i.test(clean)) {
    const gender = String(s.bio?.gender || "").trim();
    const female = /^(?:ж|жен|женщина|женский(?: пол)?|female|woman|f|♀)\.?$/i.test(gender);
    const male = /^(?:м|муж|мужчина|мужской(?: пол)?|male|man|m|♂)\.?$/i.test(gender);
    return { ok: female ? true : male ? false : null, have: gender || "не указан" };
  }

  const allCharsMin = clean.match(/^Все\s+характеристики\s*\(кроме\s+Cor\s+и\s+Inf\)\s*от\s*(\d+)$/i);
  if (allCharsMin) {
    const need = Number(allCharsMin[1]);
    const keys = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"];
    const minVal = Math.min(...keys.map(k => Number(s.characteristics?.[k]?.total) || 0));
    return { ok: minVal >= need, have: `мин. ${minVal}` };
  }

  const corMax = clean.match(/^(?:Порча\s*\(Cor\)|Cor)\s*(?:≤|<=|не\s+выше)\s*(\d+)$/i);
  if (corMax) {
    const v = Number(s.corruption?.value) || 0;
    return { ok: v <= Number(corMax[1]), have: `Cor ${v}` };
  }

  const prM = clean.match(/^(?:б|э)?PR\s*(\d+)\+?$/i);
  if (prM) {
    const v = Number(s.psyker?.rating) || 0;
    return { ok: v >= Number(prM[1]), have: `PR ${v}` };
  }

  if (/^(?:Psyker|Псайкер)$/i.test(clean)) {
    const isPsy = Boolean(s.isPsyker) || (Number(s.psyker?.rating) || 0) > 0;
    return { ok: isPsy, have: isPsy ? `PR ${Number(s.psyker?.rating) || 0}` : "нет" };
  }

  if (/без\s+покровительства|без\s+метки\s+хаоса/i.test(clean)) {
    const patron = String(s.patronGod || "").trim();
    const hasChaosPatron = Boolean(patron) && !/^(?:none|нет|undivided|неделимый)$/i.test(patron);
    const hasMark = (actor.items || []).some(i => /Метка\s+(?:Кхорна|Нургла|Тзинча|Слаанеш|Хаоса)|Mark of /i.test(i.name || ""));
    const ok = !hasChaosPatron && !hasMark;
    return { ok, have: ok ? "чист" : (patron || "Метка Хаоса") };
  }

  const patronM = clean.match(/^Покровительство\s+(Кхорна|Нургла|Тзинча|Слаанеш|Неделимого)$/i);
  if (patronM) {
    const PATRON_REQ = {
      "кхорна": { key: "khorne", label: "Кхорн" },
      "нургла": { key: "nurgle", label: "Нургл" },
      "тзинча": { key: "tzeentch", label: "Тзинч" },
      "слаанеш": { key: "slaanesh", label: "Слаанеш" },
      "неделимого": { key: "undivided", label: "Неделимый" }
    };
    const GOD_RU = { khorne: "Кхорн", nurgle: "Нургл", tzeentch: "Тзинч", slaanesh: "Слаанеш", undivided: "Неделимый" };
    const target = PATRON_REQ[patronM[1].toLowerCase()];
    if (target) {
      const ok = target.key === "undivided"
        ? (s.alignment === "heretic" && (!s.patronGod || s.patronGod === "undivided"))
        : _hasChaosPatron(actor, target.key);
      const curGod = String(s.patronGod || "").trim().toLowerCase();
      return { ok, have: ok ? target.label : (s.alignment === "heretic" && GOD_RU[curGod] ? GOD_RU[curGod] : "нет") };
    }
  }

  const noTraitM = clean.match(/^Нет\s+Трейта\s+(.+)$/i);
  if (noTraitM) {
    const forbidden = noTraitM[1].trim().toLowerCase();
    const hasForbidden = (actor.items || []).some(i => {
      if (i.type !== "trait" && i.type !== "talent" && i.type !== "implant") return false;
      const n = String(i.name || "").toLowerCase();
      return n.includes(forbidden) || enOf(n) === forbidden;
    });
    return { ok: !hasForbidden, have: hasForbidden ? `есть ${noTraitM[1].trim()}` : "нет" };
  }

  const virtM = clean.match(/^Добродетель\s*:\s*(.+)$/i);
  if (virtM) {
    const curV = String(s.virtue || s.loyalVirtue || "").toLowerCase().trim();
    const wanted = virtM[1].split(/[,/]|\s+или\s+/i).map(x => VIRTUE_ALIASES[x.trim().toLowerCase()] || x.trim().toLowerCase()).filter(Boolean);
    if (wanted.length) return { ok: wanted.includes(curV), have: curV || "не выбрана" };
  }

  const m = clean.match(/^(WS|BS|S|T|A|А|I|І|P|Р|W|F|Inf|Cor)\s?(\d+)\+?$/);
  if (m) {
    const v = m[1] === "Cor" ? (Number(s.corruption?.value) || 0) : (Number(s.characteristics?.[CH[m[1]]]?.total) || 0);
    return { ok: v >= Number(m[2]), have: String(v) };
  }

  const spentM = clean.match(/^(?:потрачено\s+(\d[\d\s]*)\s*(?:xp|опыта)|(\d[\d\s]*)\s*(?:xp|опыта)\s+потрачено)$/i);
  if (spentM) {
    const need = Number((spentM[1] || spentM[2]).replace(/\s/g, ""));
    const spent = Number(s.experience?.spent) || 0;
    return { ok: spent >= need, have: `потрачено ${spent}` };
  }

  const x = clean.match(/^(\d[\d\s]*)\s*xp(?:\s*(?:\([^)]*\)|для\s+[^.;]+|\..*))?$/i);
  if (x) {
    const cost = opts.effectiveXpCost != null ? Number(opts.effectiveXpCost) : Number(x[1].replace(/\s/g, ""));
    const existingCount = actorEliteEntries(actor).length;
    const free = existingCount > 0 && !opts.replace
      ? (Number(s.experience?.current) || 0)
      : ((Number(s.experience?.current) || 0) + (Number(s.experience?.spentElite) || 0));
    return { ok: free >= cost, have: `свободно ${free}` };
  }
  if (/^(\d+)\s*Ран/.test(clean)) {
    const need = Number(clean.match(/\d+/)[0]);
    const v = Number(s.wounds?.max) || 0;
    return { ok: v >= need, have: String(v) };
  }

  const eaM = clean.match(/^Элитный\s+архетип(?:\s*:\s*|\s+)(.+)$/i);
  if (eaM) {
    const needName = eaM[1].trim().toLowerCase();
    const ownedElites = opts.actorElites ?? actorEliteEntries(actor).map(e => e.name.toLowerCase());
    const hasIt = needName === "ведьма" ? ownedElites.includes(needName)
      : ownedElites.some(e => e === needName || e.includes(needName) || needName.includes(e));
    return { ok: hasIt, have: hasIt ? "есть" : "нет" };
  }

  const sk = clean.match(/^([A-Za-z][A-Za-z.\- ]*?)\s*(?:\(([^)]+)\))?\s*(?:\+(\d+))?$/);
  if (sk) {
    const base = sk[1].trim().toLowerCase(), spec = (sk[2] || "").trim().toLowerCase(), need = Number(sk[3] || 0);
    if (SKILL_KEYS[base] && !spec) {
      const r = s.skills?.[SKILL_KEYS[base]]?.rank;
      return { ok: rankOk(r, need), have: r && r !== "untrained" ? `+${RANK_BONUS[r] ?? 0}` : "нет" };
    }
    if (GROUP_KEYS[base] && spec) {
      const list = s.groupSkills?.[GROUP_KEYS[base]] || [];
      const specAlts = (SPEC_RU[spec] || SKILL_SPECIALTY_RU[spec])
        ? [spec]
        : spec.split(/\s+или\s+|\s*\/\s*|\s*,\s*/i).map(p => p.trim()).filter(Boolean);
      let bestHit = null;
      let anyKnownSpec = false;
      for (const sp of specAlts) {
        const root = SPEC_RU[sp];
        if (root || SKILL_SPECIALTY_RU[sp]) anyKnownSpec = true;
        for (const e of list) {
          const es = String(e.specialty || "").toLowerCase();
          const matched = specialtyMatches(e.specialty, sp)
            || (root && es.includes(root))
            || es.includes(sp);
          if (!matched) continue;
          if (!bestHit || (RANK_BONUS[e.rank] ?? -1) > (RANK_BONUS[bestHit.rank] ?? -1)) bestHit = e;
        }
      }
      if (bestHit && bestHit.rank && bestHit.rank !== "untrained") {
        return { ok: rankOk(bestHit.rank, need), have: `+${RANK_BONUS[bestHit.rank] ?? 0}` };
      }
      if (anyKnownSpec || !/люб/i.test(spec)) return { ok: false, have: "нет" };
      return { ok: null, have: "" };
    }

    const fullLower = clean.toLowerCase();
    const baseLower = base;
    const ownedTalents = opts.ownedTalents instanceof Set
      ? opts.ownedTalents
      : new Set((actor.items || []).filter(i => i.type === "talent" || i.type === "trait")
          .flatMap(i => {
            const p = String(i.name || "").split("/")[0].trim().toLowerCase();
            return [p, p.replace(/\s*\([^)]*\)\s*$/, "").trim()];
          }).filter(Boolean));
    if (ownedTalents.has(fullLower) || (opts.talentNames?.has(baseLower) && ownedTalents.has(baseLower))) {
      return { ok: true, have: "есть" };
    }
    if (opts.talentNames?.has(fullLower) || opts.talentNames?.has(baseLower)) {
      return { ok: false, have: "нет" };
    }
  }
  return { ok: null, have: "" };
}

function splitTopLevelSimple(str) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(str || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

function splitTopLevelOr(str) {
  const s = String(str || "");
  const out = [];
  let depth = 0, last = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const m = s.slice(i).match(/^\s+или\s+/i);
      if (m) {
        const part = s.slice(last, i).trim();
        if (part) out.push(part);
        i += m[0].length - 1;
        last = i + 1;
      }
    }
  }
  const tail = s.slice(last).trim();
  if (tail) out.push(tail);
  return out.length ? out : [s.trim()].filter(Boolean);
}

/** Сюжетное становление подтверждает ГМ. При повторной выдаче оставляем прежнюю запись. */
export function canAcquireSuccubus(actor, mode) {
  const owned = actorEliteEntries(actor);
  if (owned.some(e => /^Суккуб$/i.test(e.name))) return true;
  return mode === "add" && eliteRaceMatch({ name: "Суккуб", race: "Друкхари" }, actor)
    && checkToken("Элитный архетип: Ведьма", actor).ok === true
    && checkToken("Женщина", actor).ok === true;
}

export function eliteReqRows(entry, actor, split = splitTopLevelSimple, opts = {}) {
  const rows = [];
  const exoBypassPath = exoditeIgnoresPathReq(actor, entry);
  const raw = String(entry?.req || "").replace(/\|/g, ",").replace(/;/g, ",")
    .replace(/(?<!\b(?:For|Com|Schol))\.\s+(?=(?:WS|BS|S|T|A|I|P|W|F|Inf|Cor|PR|бPR)\s?\d|(?!Lore\b)[A-Z][a-z])/g, ", ");
  for (let tok of split(raw)) {
    tok = tok.trim().replace(/[.]+$/, "");
    if (!tok) continue;
    if (exoBypassPath && PATH_REQ_RE.test(tok)) {
      rows.push({ text: tok, ok: true, have: "Экзодит (игнор Пути)" });
      continue;
    }
    const alts = splitTopLevelOr(tok);
    const res = alts.map(t => checkToken(t, actor, opts));
    if (res.every(r => r.skip)) continue;
    const active = res.filter(r => !r.skip);
    const okAny = active.some(r => r.ok === true), allFalse = active.every(r => r.ok === false);
    const ok = okAny ? true : allFalse ? false : null;
    const have = active.find(r => r.ok === true)?.have || active.map(r => r.have).filter(Boolean).join(" / ");
    rows.push({ text: tok, ok, have });
  }
  return rows;
}

/** Разобрать и проверить требования любого таланта (включая привязку к элитному архетипу). */
export function talentReqRows(docOrObj, actor, opts = {}) {
  const sys = docOrObj?.system || docOrObj || {};
  const reqStr = String(sys.requirement ?? sys.req ?? "").trim();
  const spec = String(sys.specialization || "").trim();
  const rows = [];
  if (/^Элитный\s+архетип\s*:/i.test(spec)) {
    const eaRes = checkToken(spec, actor, opts);
    rows.push({ text: spec, ok: eaRes.ok, have: eaRes.have, isElite: true });
  }
  if (reqStr && !/^(?:нет|none|—|-)$/i.test(reqStr)) {
    rows.push(...eliteReqRows({ req: reqStr }, actor, splitTopLevelSimple, opts));
  }
  return rows;
}

/** «+5 BS, –10 A, +5 WS или BS, +7 Ран, +1d5 Cor, +5 к одной характеристике». */
export function eliteCharParts(charBonus) {
  const parts = [];
  const norm = String(charBonus || "").replace(/\s*,?\s*а\s+также\s+/gi, ", ");
  for (const raw of norm.split(",")) {
    const m = raw.trim().match(/^([+−–-])\s?(\d+(?:d\d+)?)\s*(?:к\s+)?(.+)$/);
    if (!m) continue;
    const sign = m[1] === "+" ? 1 : -1, amount = m[2], what = m[3].split(/\.\s/)[0].trim();
    if (/^Cor$/i.test(what)) parts.push({ kind: "cor", sign, amount, label: raw.trim() });
    else if (/^(Ins|Insanity|Безумие|Безумия)$/i.test(what)) parts.push({ kind: "ins", sign, amount, label: raw.trim() });
    else if (/^Ран/i.test(what)) parts.push({ kind: "wounds", sign, amount: Number(amount), label: raw.trim() });
    else if (/характеристик/i.test(what)) parts.push({ kind: "char", sign, amount: Number(amount), stats: Object.keys(CHARACTERISTICS).filter(k => k !== "inf"), label: raw.trim() });
    else {
      const stats = what.split(/\s+или\s+|\s*\/\s*/i)
        .map(t => CH[t.trim().replace(/^[+−–-]\s*\d+\s*/, "")])
        .filter(Boolean);
      if (stats.length) parts.push({ kind: "char", sign, amount: Number(amount), stats, label: raw.trim() });
    }
  }
  return parts;
}

/** Английские имена всех талантов компендиума — из готового индекса за 0 мс (без getDocuments). */
export async function eliteTalentNames() {
  const pack = globalThis.game?.packs?.get?.("warhammer-dbc.talents");
  const idx = pack?.index?.size ? pack.index : await packIndex("warhammer-dbc.talents").catch(() => []);
  const iter = idx && typeof idx.values === "function" && !Array.isArray(idx) ? idx.values() : (idx || []);
  const names = new Set();
  for (const d of iter) {
    const en = String(d?.name || "").split("/")[0].trim().toLowerCase();
    if (en) names.add(en);
  }
  return names;
}
