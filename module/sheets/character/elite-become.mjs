// module/sheets/character/elite-become.mjs
// Становление Элитным Архетипом (корбук стр. 23, 114-164): проверка требований,
// выбор «X или Y», выдача преимуществ одним действием и откат при смене архетипа.
// Всё выданное помечается флагом warhammer-dbc.eliteGrant = <имя архетипа>;
// трейт-метка «Элитный архетип: …» несёт бонусы к характеристикам (charValueBonuses)
// и помнит, сколько Ран и Порчи было добавлено, чтобы снять их при смене.
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { archetypeArtKey, artFrame } from "../../constants/archetype-art.mjs";
import { eliteEmblemPath, eliteEmblemUrl } from "../../constants/elite-icons.mjs";
import { packDocs, packIndex } from "../../helpers/pack-cache.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  PATH_REQ_RE, actorEliteEntries, calcEliteXpCost, chosenEliteSlotLimit,
  countEscalatingElites, eliteMultiplier, exoditeIgnoresPathReq,
  formatEliteSummary, isPitFighterActor
} from "../../helpers/elites.mjs";
import { grantResolvedEliteGear } from "../../automation/rules/elite-gear.mjs";
import { ruGearString, ruTalentString, ruTraitEntry } from "./shared.mjs";

const NS = "warhammer-dbc";
// Обозначения книги (в т.ч. кириллические «А», «І», «Р») → ключи характеристик.
const CH = { WS: "ws", BS: "bs", S: "s", T: "t", A: "ag", "А": "ag", I: "int", "І": "int",
             P: "per", "Р": "per", W: "wp", F: "fel", Inf: "inf" };
const enOf = (n) => String(n).split("/")[0].replace(/\s*\(.*\)\s*$/, "").trim().toLowerCase();

/** «Unnatural WS или BS (+2)» → ["Unnatural WS (+2)", "Unnatural BS (+2)"]; общие префикс и скобки. */
export function orOptions(tok) {
  const alts = String(tok).trim().split(/\s+или\s+/).map(x => x.trim());
  // Скобки последнего варианта общие, только если у остальных своих нет («WS или BS (+2)»).
  const suf = (alts.at(-1).match(/\s*(\([^)]*\))\s*$/) || ["", ""])[1];
  const shared = suf && alts.slice(0, -1).every(x => !x.includes("("))
    && !alts.at(-1).slice(0, alts.at(-1).lastIndexOf(suf)).trim().includes(" ");
  if (shared) alts[alts.length - 1] = alts.at(-1).slice(0, alts.at(-1).lastIndexOf(suf)).trim();
  // Префикс первого варианта («Unnatural ») — для вариантов из одного слова.
  const pre = alts[0].includes(" ") ? alts[0].slice(0, alts[0].lastIndexOf(" ") + 1) : "";
  return alts.map((x, i) => `${i > 0 && !x.includes(" ") && pre ? pre : ""}${x}${shared ? " " + suf : ""}`.trim());
}

/** Требования архетипа → строки с отметкой выполнено/нет/не проверяется. */
// Навыки и таланты в требованиях элиток (корбук пишет их по-английски).
const SKILL_KEYS = {
  "acrobatics": "acrobatics", "athletics": "athletics", "awareness": "awareness", "charm": "charm", "command": "command",
  "commerce": "commerce", "deceive": "deceive", "dodge": "dodge", "inquiry": "inquiry", "interrogate": "interrogate",
  "intimidate": "intimidate", "logic": "logic", "medicae": "medicae", "parry": "parry", "psyniscience": "psyniscience",
  "scrutiny": "scrutiny", "security": "security", "sleight of hand": "sleightOfHand", "stealth": "stealth", "survival": "survival",
  "tech-use": "techUse", "tech use": "techUse"
};
const GROUP_KEYS = { "common lore": "commonLore", "forbidden lore": "forbiddenLore", "scholastic lore": "scholasticLore",
  "trade": "trade", "operate": "operate", "navigation": "navigation", "linguistics": "linguistics" };
// Частые специализации: английское имя → корень русского названия на листе.
const SPEC_RU = { xenos: "ксенос", daemons: "демон", daemonology: "демон", heresy: "ерес", warp: "варп", necrontyr: "некрон",
  astartes: "астартес", inquisition: "инквизиц", imperium: "империум", "imperial creed": "кредо", "adeptus mechanicus": "механикус",
  "adeptus astartes": "астартес", "adeptus arbites": "арбитр", arbites: "арбитр", judgement: "суд",
  psykers: "псайкер", "the warp": "варп", chaos: "хаос", war: "войн", tactics: "тактик",
  "tactica imperialis": "тактик", armourer: "оружейн", weaponsmith: "оружейн", technomat: "техномат",
  chymist: "химик", chymistry: "хим", voidship: "пустотн", aeronautica: "аэронав", surface: "наземн",
  stellar: "звёздн", "low gothic": "низкий готик", "high gothic": "высокий готик", thoughtmark: "мыслезнак",
  "chaos marks": "хаос", archeotech: "археотех", occult: "оккульт", legend: "легенд", genetics: "генетик",
  xenobiology: "ксенобиолог", "imperial guard": "гвард", ecclesiarchy: "экклезиарх", administratum: "администрат",
  underworld: "преступн", cryptology: "криптолог", astromancy: "астромант", tech: "тех", imperialis: "империал" };
const RANK_BONUS = { knows: 0, trained: 10, veteran: 20, expert: 30, master: 40 };
const rankOk = (rank, need) => rank && rank !== "untrained" && (RANK_BONUS[rank] ?? -1) >= need;
const GOD_PREFIX_RE = /^(?:Кхорн|Слаанеш|Нургл|Тзинч|Неделимый|Доблесть|Стойкость|Чистота|Совершенство|Прозрение|Вера|Нет|None|—|-)$/i;
const VIRTUE_ALIASES = {
  "доблесть": "valour", "стойкость": "fortitude", "чистота": "perfection", "совершенство": "perfection",
  "прозрение": "insight", "вера": "faith", "кхорн": "khorne", "нургл": "nurgle", "слаанеш": "slaanesh", "тзинч": "tzeentch"
};

/** Проверка одного требования: true / false / null (решает ГМ). */
export function checkToken(tok, actor, opts = {}) {
  const s = actor?.system || {};
  const clean = String(tok || "").trim();
  if (!clean || GOD_PREFIX_RE.test(clean)) return { ok: null, have: "", skip: true };

  // Cor ≤ N / Cor <= N
  const corMax = clean.match(/^Cor\s*(?:≤|<=|не\s+выше)\s*(\d+)$/i);
  if (corMax) {
    const v = Number(s.corruption?.value) || 0;
    return { ok: v <= Number(corMax[1]), have: `Cor ${v}` };
  }

  // PR N / бPR N / PR N+
  const prM = clean.match(/^(?:б|э)?PR\s*(\d+)\+?$/i);
  if (prM) {
    const v = Number(s.psyker?.rating) || 0;
    return { ok: v >= Number(prM[1]), have: `PR ${v}` };
  }

  // Psyker / Псайкер
  if (/^(?:Psyker|Псайкер)$/i.test(clean)) {
    const isPsy = Boolean(s.isPsyker) || (Number(s.psyker?.rating) || 0) > 0;
    return { ok: isPsy, have: isPsy ? `PR ${Number(s.psyker?.rating) || 0}` : "нет" };
  }

  // Без Покровительства Бога Хаоса / без Метки Хаоса
  if (/без\s+покровительства|без\s+метки\s+хаоса/i.test(clean)) {
    const patron = String(s.patronGod || "").trim();
    const hasChaosPatron = Boolean(patron) && !/^(?:none|нет|undivided|неделимый)$/i.test(patron);
    const hasMark = (actor.items || []).some(i => /Метка\s+(?:Кхорна|Нургла|Тзинча|Слаанеш|Хаоса)|Mark of /i.test(i.name || ""));
    const ok = !hasChaosPatron && !hasMark;
    return { ok, have: ok ? "чист" : (patron || "Метка Хаоса") };
  }

  // Добродетель: X, Y или Z
  const virtM = clean.match(/^Добродетель\s*:\s*(.+)$/i);
  if (virtM) {
    const curV = String(s.virtue || s.loyalVirtue || "").toLowerCase().trim();
    const wanted = virtM[1].split(/[,/]|\s+или\s+/i).map(x => VIRTUE_ALIASES[x.trim().toLowerCase()] || x.trim().toLowerCase()).filter(Boolean);
    if (wanted.length) return { ok: wanted.includes(curV), have: curV || "не выбрана" };
  }

  // Характеристики и Cor >= N (WS 40, BS 45, P 45, I 35, Inf 40, Cor 50+)
  const m = clean.match(/^(WS|BS|S|T|A|А|I|І|P|Р|W|F|Inf|Cor)\s?(\d+)\+?$/);
  if (m) {
    const v = m[1] === "Cor" ? (Number(s.corruption?.value) || 0) : (Number(s.characteristics?.[CH[m[1]]]?.total) || 0);
    return { ok: v >= Number(m[2]), have: String(v) };
  }

  // Потрачено N опыта / N xp потрачено
  const spentM = clean.match(/^(?:потрачено\s+(\d[\d\s]*)\s*(?:xp|опыта)|(\d[\d\s]*)\s*(?:xp|опыта)\s+потрачено)$/i);
  if (spentM) {
    const need = Number((spentM[1] || spentM[2]).replace(/\s/g, ""));
    const spent = Number(s.experience?.spent) || 0;
    return { ok: spent >= need, have: `потрачено ${spent}` };
  }

  const x = clean.match(/^(\d[\d\s]*)\s*xp$/i);
  if (x) {
    const cost = opts.effectiveXpCost != null ? Number(opts.effectiveXpCost) : Number(x[1].replace(/\s/g, ""));
    const existingCount = actorEliteEntries(actor).length;
    const free = existingCount > 0 && !opts.replace
      ? (Number(s.experience?.current) || 0)
      : ((Number(s.experience?.current) || 0) + (Number(s.experience?.spentElite) || 0));
    return { ok: free >= cost, have: `свободно ${free}` };
  }
  if (/^(\d+)\s*Ран/.test(clean)) {
    const need = Number(clean.match(/\d+/)[0]); const v = Number(s.wounds?.max) || 0;
    return { ok: v >= need, have: String(v) };
  }

  // Элитный архетип (напр. «Элитный архетип: Загонщик» или имя элитки)
  const eaM = clean.match(/^Элитный\s+архетип\s*:\s*(.+)$/i);
  if (eaM) {
    const needName = eaM[1].trim().toLowerCase();
    const ownedElites = opts.actorElites ?? actorEliteEntries(actor).map(e => e.name.toLowerCase());
    const hasIt = ownedElites.some(e => e === needName || e.includes(needName) || needName.includes(e));
    return { ok: hasIt, have: hasIt ? "есть" : "нет" };
  }

  // Навык: «Tech-Use+20», «Tech-Use +20», «Trade (Armourer или Technomat)+0», «Forbidden Lore (Xenos)+10»
  const sk = clean.match(/^([A-Za-z][A-Za-z\- ]*?)\s*(?:\(([^)]+)\))?\s*(?:\+(\d+))?$/);
  if (sk) {
    const base = sk[1].trim().toLowerCase(), spec = (sk[2] || "").trim().toLowerCase(), need = Number(sk[3] || 0);
    if (SKILL_KEYS[base] && !spec) {
      const r = s.skills?.[SKILL_KEYS[base]]?.rank;
      return { ok: rankOk(r, need), have: r && r !== "untrained" ? `+${RANK_BONUS[r] ?? 0}` : "нет" };
    }
    if (GROUP_KEYS[base] && spec) {
      const list = s.groupSkills?.[GROUP_KEYS[base]] || [];
      const specAlts = spec.split(/\s+или\s+|\s*\/\s*|\s*,\s*/i).map(p => p.trim()).filter(Boolean);
      let bestHit = null;
      let anyKnownSpec = false;
      for (const sp of specAlts) {
        const root = SPEC_RU[sp];
        if (root) anyKnownSpec = true;
        const hit = list.find(e => {
          const es = String(e.specialty || "").toLowerCase();
          return (root && es.includes(root)) || es.includes(sp);
        });
        if (hit && (!bestHit || (RANK_BONUS[hit.rank] ?? -1) > (RANK_BONUS[bestHit.rank] ?? -1))) bestHit = hit;
      }
      if (bestHit) return { ok: rankOk(bestHit.rank, need), have: `+${RANK_BONUS[bestHit.rank] ?? 0}` };
      if (anyKnownSpec || !/люб/i.test(spec)) return { ok: false, have: "нет" };
      return { ok: null, have: "" };
    }
    // Талант или Трейт по английскому имени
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
  const out = []; let depth = 0, cur = "";
  for (const ch of String(str || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

export function eliteReqRows(entry, actor, split = splitTopLevelSimple, opts = {}) {
  const rows = [];
  const exoBypassPath = exoditeIgnoresPathReq(actor, entry);
  // «…(корбук, стр. 274). I 45» — точка перед характеристикой или английским словом тоже разделитель.
  const raw = String(entry?.req || "").replace(/\|/g, ",").replace(/;/g, ",")
    .replace(/\.\s+(?=(?:WS|BS|S|T|A|I|P|W|F|Inf|Cor|PR|бPR)\s?\d|[A-Z][a-z])/g, ", ");
  for (let tok of split(raw)) {
    tok = tok.trim().replace(/[.]+$/, "");
    if (!tok) continue;
    if (exoBypassPath && PATH_REQ_RE.test(tok)) {
      rows.push({ text: tok, ok: true, have: "Экзодит (игнор Пути)" });
      continue;
    }
    // «A или B» вне скобок — выполнено, если подходит любой вариант.
    const alts = tok.includes("(") ? [tok] : tok.split(/\s+или\s+/i).map(t => t.trim()).filter(Boolean);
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
    // «+1d5 Insanity. Навык …» — пояснение после точки к характеристике не относится.
    const sign = m[1] === "+" ? 1 : -1, amount = m[2], what = m[3].split(/\.\s/)[0].trim();
    if (/^Cor$/i.test(what)) parts.push({ kind: "cor", sign, amount, label: raw.trim() });
    else if (/^(Ins|Insanity|Безумие|Безумия)$/i.test(what)) parts.push({ kind: "ins", sign, amount, label: raw.trim() });
    else if (/^Ран/i.test(what)) parts.push({ kind: "wounds", sign, amount: Number(amount), label: raw.trim() });
    else if (/характеристик/i.test(what)) parts.push({ kind: "char", sign, amount: Number(amount), stats: Object.keys(CHARACTERISTICS).filter(k => k !== "inf"), label: raw.trim() });
    else {
      const stats = what.split(/\s+или\s+|\s*\/\s*/).map(t => CH[t.trim()]).filter(Boolean);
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

export class EliteBecomeMixin {
  /** Окно Становления: требования, выборы, флажки — затем выдача. */
  async _becomeElite(entry) {
    const split = (s) => this._splitTopLevel(s);
    const req = eliteReqRows(entry, this.actor, split, { talentNames: await eliteTalentNames() });
    const charParts = eliteCharParts(entry.charBonus);
    const traitTokens = split(entry.freeTraits || "");
    const existing = actorEliteEntries(this.actor);
    const alreadyOwned = existing.some(e => e.name === entry.name);
    const prev = this.actor.items.filter(i => i.getFlag(NS, "eliteGrant"));
    const prevNames = [...new Set(prev.map(i => i.getFlag(NS, "eliteGrant")).filter(Boolean))];
    const addIdx = countEscalatingElites(this.actor);
    const addCost = calcEliteXpCost(entry, this.actor, { slotIndex: addIdx });
    const replaceCost = calcEliteXpCost(entry, this.actor, { slotIndex: 0 });
    const isPitGladiator = isPitFighterActor(this.actor) && /^Гладиатор$/i.test(String(entry.name || "").trim());
    const chosenLimit = chosenEliteSlotLimit(this.actor);
    const exoPathDiscount = exoditeIgnoresPathReq(this.actor, entry);
    const localizeTraitTok = (tok) => {
      const m = String(tok).trim().match(/^(.*?)\s*(\([^)]*\))?$/);
      const base = (m?.[1] || tok).trim(), suf = m?.[2] ? ` ${m[2]}` : "";
      const un = base.match(/^Unnatural\s+(\S+)$/i);
      if (un && CH[un[1]]) return `Сверхъестественная характеристика (${CHARACTERISTICS[CH[un[1]]]?.label || un[1]})${suf}`;
      const alias = base === "Touched by the Fate" ? "Touched by the Fates" : base;
      return `${ruTraitEntry(alias)}${suf}`;
    };
    const localizeTraitsList = (raw) => split(raw || "").map(
      part => part.split(/\s+или\s+/i).map(localizeTraitTok).join(" или ")
    ).join(", ");

    const checkedReqs = req.filter(r => r.ok != null);
    const okCount = checkedReqs.filter(r => r.ok === true).length;
    const badCount = checkedReqs.filter(r => r.ok === false).length;
    const reqSummaryState = badCount ? "warn" : "ok";
    const reqSummaryText = badCount
      ? `Выполнено ${okCount} из ${checkedReqs.length} проверяемых условий — ГМ может разрешить Становление`
      : checkedReqs.length
        ? `Все ${checkedReqs.length} проверяемых условий выполнены`
        : "Автоматически проверяемых условий нет — решение за ГМ";

    const fixedCharChips = charParts
      .filter(p => p.kind !== "char" || p.stats.length === 1)
      .map(p => `<span class="eb-stat-chip">${esc(p.label)}</span>`).join("");
    const choiceCharRows = charParts.map((p, i) => (p.kind === "char" && p.stats.length > 1)
      ? `<label class="eb-choice-row"><span>Бонус <b>${p.sign > 0 ? "+" : "−"}${p.amount}</b> к характеристике:</span>
           <select name="char-${i}">${p.stats.map(k => `<option value="${k}">${esc(CHARACTERISTICS[k]?.label || k)}</option>`).join("")}</select></label>`
      : "").join("");
    const traitChoiceRows = traitTokens.map((t, i) => /\sили\s/i.test(t)
      ? `<label class="eb-choice-row"><span>Выбор стартового трейта:</span>
           <select name="trait-${i}">${orOptions(t).map(o => `<option value="${esc(o)}">${esc(localizeTraitTok(o))}</option>`).join("")}</select></label>`
      : "").join("");

    const emblemUrl = eliteEmblemUrl(entry);
    const art = archetypeArtKey({ name: entry.name, group: entry.group, race: entry.race });
    const heroStyle = art
      ? artFrame(art, { w: 620, h: 122 })
      : emblemUrl
        ? `--art:url('${emblemUrl}');--art-size:auto 160%;--art-pos:92% 50%`
        : "";
    const ASSASSIN_NAMES = new Set(["Виндикар", "Каллидус", "Эверсор", "Кулексус", "Ванус", "Вененум"]);
    const isTargetAssassin = entry.group === "Официо Ассасинорум" || ASSASSIN_NAMES.has(entry.name);
    const hasExistingAssassin = existing.some(e => ASSASSIN_NAMES.has(e.name));
    const assassinConflict = !alreadyOwned && existing.length > 0 && (isTargetAssassin || hasExistingAssassin);
    const isRiteAscension = /^Инквизитор$/i.test(entry.name) && existing.some(e => /^Дознаватель$/i.test(e.name));
    const useAddByDefault = existing.length > 0 && !alreadyOwned && !assassinConflict;
    const initialCost = useAddByDefault ? addCost : replaceCost;
    const addMult = (isRiteAscension || isPitGladiator) ? 1 : eliteMultiplier(addIdx);
    const initialMult = useAddByDefault ? addMult : 1;

    const reqHtml = req.length ? `
      <div class="eb-req-summary ${reqSummaryState}">
        <span class="eb-req-dot" aria-hidden="true">${badCount ? "!" : "✓"}</span>
        <span>${esc(reqSummaryText)}</span>
      </div>
      <div class="eb-req-grid">
        ${req.map(r => {
          const st = r.ok === true ? "ok" : r.ok === false ? "bad" : "gm";
          const badge = r.ok === true ? "✓" : r.ok === false ? "✗" : "ГМ";
          return `<div class="eb-req-chip ${st}">
            <span class="eb-req-badge">${badge}</span>
            <span class="eb-req-txt">${esc(r.text)}</span>
            ${r.have ? `<span class="eb-req-have">${esc(r.have)}</span>` : ""}
          </div>`;
        }).join("")}
      </div>` : `<div class="eb-empty">Особых требований не указано.</div>`;

    const archTraitsHtml = (entry.traits || []).length
      ? `<div class="eb-gift wide">
          <div class="eb-gift-lbl">Особые трейты архетипа <span>${entry.traits.length}</span></div>
          <div class="eb-trait-chips">${entry.traits.map(t => {
            const title = String(t[0] || "").split(" / ").pop();
            const tip = String(t[1] || "").slice(0, 420);
            return `<span class="eb-trait-chip" ${tip ? `data-tooltip="${esc(tip)}"` : ""}><i>◆</i>${esc(title)}</span>`;
          }).join("")}</div>
        </div>`
      : "";

    const content = `
      <div class="wh-elite-become">
        <header class="eb-hero${heroStyle ? " has-art" : ""}${!art && emblemUrl ? " is-emblem-art" : ""}" ${heroStyle ? `style="${heroStyle}"` : ""}>
          <div class="eb-hero-shade"></div>
          <div class="eb-sigil"><img src="${esc(emblemUrl)}" alt=""/></div>
          <div class="eb-hero-copy">
            <div class="eb-kicker">ПРОТОКОЛ СТАНОВЛЕНИЯ // ЭЛИТНЫЙ АРХЕТИП</div>
            <h2 class="eb-title">${esc(entry.name)}</h2>
            <div class="eb-meta">
              ${entry.race ? `<span>${esc(entry.race)}</span>` : ""}
              ${entry.group ? `<span>${esc(entry.group)}</span>` : ""}
              ${entry.god ? `<span class="is-god">${esc(entry.god)}</span>` : ""}
            </div>
          </div>
          <div class="eb-price" data-eb-price-box>
            <small data-eb-price-lbl>${initialMult > 1 ? `Цена ×${initialMult}` : "Цена Становления"}</small>
            <b data-eb-price-val>${initialCost || "ГМ"}</b>
            <span>${initialCost ? "XP" : "по решению"}</span>
          </div>
        </header>

        <div class="eb-body">
          ${(entry.lore || entry.become) ? `<div class="eb-story-row">
            ${entry.lore ? `<details class="eb-more"><summary><span>Лор архетипа</span><i>+</i></summary><p>${esc(entry.lore)}</p></details>` : ""}
            ${entry.become ? `<details class="eb-more"><summary><span>Как начать этот путь</span><i>+</i></summary><p>${esc(entry.become)}</p></details>` : ""}
          </div>` : ""}

          <section class="eb-section">
            <div class="eb-sec-head"><span>Требования и соответствие</span><em>${req.length}</em></div>
            ${reqHtml}
          </section>

          <section class="eb-section">
            <div class="eb-sec-head"><span>Дары и преимущества Становления</span></div>
            <div class="eb-gifts">
              <div class="eb-gift wide">
                <div class="eb-gift-lbl">Характеристики и ресурсы</div>
                ${fixedCharChips ? `<div class="eb-stat-chips">${fixedCharChips}</div>` : (!choiceCharRows ? `<div class="eb-muted">Без прямых бонусов к характеристикам</div>` : "")}
                ${choiceCharRows ? `<div class="eb-choices">${choiceCharRows}</div>` : ""}
              </div>
              ${traitChoiceRows ? `<div class="eb-gift wide"><div class="eb-gift-lbl">Выборы трейтов</div><div class="eb-choices">${traitChoiceRows}</div></div>` : ""}
              ${entry.freeSkills ? `<div class="eb-gift wide"><div class="eb-gift-lbl">Стартовые навыки (добавить вручную)</div><p>${esc(entry.freeSkills)}</p></div>` : ""}
              ${entry.freeTraits ? `<div class="eb-gift"><div class="eb-gift-lbl">Стартовые трейты</div><p>${esc(localizeTraitsList(entry.freeTraits))}</p></div>` : ""}
              ${entry.freeTalents ? `<div class="eb-gift"><div class="eb-gift-lbl">Стартовые таланты</div><p>${esc(ruTalentString(entry.freeTalents))}</p></div>` : ""}
              ${entry.freePowers ? `<div class="eb-gift wide"><div class="eb-gift-lbl">Стартовые силы (добавить вручную)</div><p>${esc(entry.freePowers)}</p></div>` : ""}
              ${archTraitsHtml}
              ${entry.costOfPath ? `<div class="eb-gift wide"><div class="eb-gift-lbl">Цена пути / Ограничения</div><p>${esc(entry.costOfPath)}</p></div>` : ""}
              ${entry.gear ? `<div class="eb-gift wide"><div class="eb-gift-lbl">Стартовое снаряжение (при старте с архетипом)</div><p>${esc(ruGearString(entry.gear))}</p></div>` : ""}
            </div>
          </section>

          <section class="eb-section">
            <div class="eb-sec-head"><span>Параметры оформления Становления</span></div>
            <div class="eb-options">
              ${assassinConflict ? `<div class="eb-warn-banner"><i>!</i><span><b>Официо Ассасинорум (Книга Трона Revised, стр. 83):</b> Храмы Ассасинов несовместимы с другими Элитными Архетипами. Выберите «Заменить текущие архетипы» вместо добавления.</span></div>` : ""}
              ${isRiteAscension ? `<div class="eb-req-summary ok"><span class="eb-req-dot">✓</span><span><b>Обряд Возведения (Дознаватель → Инквизитор):</b> фиксированная цена 2500 XP без удвоения 2^(k−1).</span></div>` : ""}
              ${isPitGladiator ? `<div class="eb-req-summary ok"><span class="eb-req-dot">✓</span><span><b>Боец Ямы (Гладиатор):</b> скидка −1000 XP, цена ×1 без удвоения и не повышает цену других элитных архетипов.</span></div>` : ""}
              ${exoPathDiscount ? `<div class="eb-req-summary ok"><span class="eb-req-dot">✓</span><span><b>Экзодит (Книга Аэльдари):</b> требования Путей игнорируются, применена скидка на цену архетипа.</span></div>` : ""}
              ${existing.length && !alreadyOwned ? `
                <div class="eb-mode-grid">
                  <label class="eb-opt-card"${assassinConflict ? ' style="opacity:.45"' : ""}><input type="radio" name="mode" value="add" data-cost="${addCost}" data-mult="${addMult}" ${assassinConflict ? "disabled" : "checked"}/>
                    <span><b>Добавить как ${existing.length + 1}-й элитный архетип</b><small>${isRiteAscension ? "Обряд Возведения: 2500 XP без удвоения" : isPitGladiator ? `Боец Ямы: ${addCost} XP (×1 без удвоения)` : `Цена ×${addMult}: ${addCost} XP`} · прежние дары сохраняются</small></span>
                  </label>
                  <label class="eb-opt-card"><input type="radio" name="mode" value="replace" data-cost="${replaceCost}" data-mult="1" ${assassinConflict ? "checked" : ""}/>
                    <span><b>Заменить текущие архетипы</b><small>Базовая цена ${replaceCost} XP · прежние дары будут сняты</small></span>
                  </label>
                </div>
              ` : `<input type="hidden" name="mode" value="${alreadyOwned ? "replaceOne" : "replace"}"/>`}
              ${chosenLimit > 0 ? `
                <label class="eb-opt-card"><input type="checkbox" name="freezeSlot"/>
                  <span><b>Избранный элитный архетип (×1 без удвоения)</b><small>${esc(chosenLimit === 2 ? "Изгнанник Экзодитов: до 2 избранных элитных архетипов сохраняют базовую цену" : "Аэльдарии: 1 избранный элитный архетип сохраняет базовую цену")}</small></span>
                </label>
                <label class="eb-opt-card"><input type="checkbox" name="burnFate"/>
                  <span><b>Сжечь 1 Очко Судьбы (−1500 XP, мин. 500 XP)</b><small>Снижает цену избранного архетипа · Судьба сейчас: ${Number(this.actor.system.fate?.value) || 0}/${Number(this.actor.system.fate?.max) || 0}</small></span>
                </label>
              ` : ""}
              <label class="eb-opt-card"><input type="checkbox" name="grant" checked/>
                <span><b>Выдать преимущества</b><small>Характеристики, Раны, Порча, особые трейты и стартовые таланты</small></span>
              </label>
              ${entry.gear ? `<label class="eb-opt-card"><input type="checkbox" name="grantGear" checked/>
                <span><b>Автовыдача стартового снаряжения</b><small>Автоматически найти и выдать указанные предметы из библиотек</small></span>
              </label>` : ""}
              <label class="eb-opt-card"><input type="checkbox" name="xp" checked/>
                <span><b>Списать цену в опыт</b><small>Записать стоимость Становления в потраченный опыт персонажа</small></span>
              </label>
              ${prev.length ? `<div class="eb-warn-banner"><i>!</i><span>При замене ранее выданное (${prev.length} шт. от «${esc(prevNames.join(", ") || "прежнего архетипа")}») будет снято, а бонусы Ран и Порчи откатены.</span></div>` : ""}
            </div>
          </section>
        </div>
      </div>`;
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: `Становление: ${entry.name}`, resizable: true },
      classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-elite-become-dlg"],
      position: { width: 640 },
      content,
      render: (_ev, dialog) => {
        const root = dialog?.element;
        if (!root) return;
        const valEl = root.querySelector("[data-eb-price-val]");
        const lblEl = root.querySelector("[data-eb-price-lbl]");
        const updatePricePreview = () => {
          const modeInp = root.querySelector('input[name="mode"]:checked') || root.querySelector('input[name="mode"]');
          const modeVal = modeInp?.value || "replace";
          const freezeSlot = Boolean(root.querySelector('input[name="freezeSlot"]')?.checked);
          const burnFate = Boolean(root.querySelector('input[name="burnFate"]')?.checked);
          const slotIdx = modeVal === "add" ? addIdx : 0;
          const cost = calcEliteXpCost(entry, this.actor, { slotIndex: slotIdx, freezeSlot, burnFate });
          const mult = (modeVal !== "add" || isRiteAscension || isPitGladiator || freezeSlot) ? 1 : eliteMultiplier(addIdx);
          if (valEl) valEl.textContent = cost ? String(cost) : "ГМ";
          if (lblEl) lblEl.textContent = burnFate ? "Цена (сожж. Судьба)" : (mult > 1 ? `Цена ×${mult}` : "Цена Становления");
        };
        root.querySelectorAll('input[name="mode"], input[name="freezeSlot"], input[name="burnFate"]').forEach(inp => {
          inp.addEventListener("change", updatePricePreview);
        });
      },
      buttons: [
        { action: "ok", label: "Стать элитой", icon: "fa-solid fa-crown", default: true,
          callback: (_e, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object },
        { action: "name", label: "Только записать", icon: "fa-solid fa-feather-pointed",
          callback: (_e, btn) => ({ ...new foundry.applications.ux.FormDataExtended(btn.form).object, _nameOnly: true }) },
        { action: "cancel", label: "Отмена" }
      ],
      rejectClose: false
    });
    if (!res || res === "cancel") return;
    if (res._nameOnly) return this._setEliteName(entry.name, entry, !!res.xp, res.mode || "replace", { freezeSlot: !!res.freezeSlot, burnFate: !!res.burnFate });
    await this._applyElite(entry, res, charParts, traitTokens);
  }

  /** Записать архетип без выдачи (имя + цена в опыт, поддержка мульти-элит ×2^n). */
  async _setEliteName(name, entry, chargeXp = true, mode = "replace", { freezeSlot = false, burnFate = false } = {}) {
    const existing = actorEliteEntries(this.actor);
    const costOpts = { freezeSlot: Boolean(freezeSlot), burnFate: Boolean(burnFate) };
    let nextList;
    if (mode === "add") {
      const slotIdx = countEscalatingElites(this.actor);
      const xp = chargeXp ? calcEliteXpCost(entry, this.actor, { slotIndex: slotIdx, ...costOpts }) : 0;
      nextList = [...existing, { name, xp, order: existing.length }];
    } else if (mode === "replaceOne") {
      const idx = Math.max(0, existing.findIndex(e => e.name === name));
      const slotIdx = countEscalatingElites(this.actor, { excludeName: name });
      const xp = chargeXp ? calcEliteXpCost(entry, this.actor, { slotIndex: slotIdx, ...costOpts }) : (existing[idx]?.xp || 0);
      nextList = existing.map((e, i) => i === idx ? { ...e, name, xp } : e);
    } else {
      const xp = chargeXp ? calcEliteXpCost(entry, this.actor, { slotIndex: 0, ...costOpts }) : 0;
      nextList = name ? [{ name, xp, order: 0 }] : [];
    }
    const totalXp = nextList.reduce((s, e) => s + (Number(e.xp) || 0), 0);
    const upd = {
      "system.eliteArchetypes": nextList,
      "system.eliteArchetype": formatEliteSummary(nextList),
      "system.experience.spentElite": totalXp
    };
    if (burnFate && this.actor.system?.fate) {
      const nextBurned = (Number(this.actor.system.fate.burned) || 0) + 1;
      const nextMax = Math.max(0, (Number(this.actor.system.fate.max) || 0) - 1);
      upd["system.fate.burned"] = nextBurned;
      upd["system.fate.value"] = Math.max(0, Math.min(Number(this.actor.system.fate.value) || 0, nextMax));
    }
    await this.actor.update(upd);
  }

  /** Снять всё (или только указанный архетип), что выдал прежний архетип, и откатить Раны/Порчу. */
  async _revokeElite(onlyName = null) {
    const allGranted = this.actor.items.filter(i => i.getFlag(NS, "eliteGrant"));
    const items = onlyName ? allGranted.filter(i => i.getFlag(NS, "eliteGrant") === onlyName) : allGranted;
    if (!items.length) return;
    const markers = items.filter(i => i.getFlag(NS, "eliteMarker"));
    const mk = markers.reduce((acc, m) => {
      const d = m.getFlag(NS, "eliteMarker") || {};
      acc.wounds += Number(d.wounds) || 0;
      acc.cor    += Number(d.cor)    || 0;
      acc.ins    += Number(d.ins)    || 0;
      return acc;
    }, { wounds: 0, cor: 0, ins: 0 });
    const s = this.actor.system;
    const upd = {};
    if (mk.wounds) {
      const baseMax = Number(this.actor._source?.system?.wounds?.max ?? s.wounds?.max) || 0;
      const nextBase = Math.max(0, baseMax - mk.wounds);
      const derivedMax = nextBase + (Number(s.woundsBonusTotal) || 0);
      upd["system.wounds.max"] = nextBase;
      upd["system.wounds.value"] = Math.max(0, Math.min(s.wounds?.value || 0, derivedMax));
    }
    if (mk.cor) upd["system.corruption.value"] = Math.max(0, (s.corruption?.value || 0) - mk.cor);
    if (mk.ins) upd["system.insanity.value"] = Math.max(0, (s.insanity?.value || 0) - mk.ins);
    await this.actor.deleteEmbeddedDocuments("Item", items.map(i => i.id));
    if (Object.keys(upd).length) await this.actor.update(upd);
  }

  async _applyElite(entry, form, charParts, traitTokens) {
    const mode = form.mode || "replace";
    if (mode !== "add") {
      await this._revokeElite(mode === "replaceOne" ? entry.name : null);
    }
    const flag = { [NS]: { eliteGrant: entry.name } };
    const log = [];
    if (form.grant) {
      // ── Характеристики, Раны, Порча ──
      const valueBonuses = []; let wounds = 0, cor = 0, ins = 0;
      for (const [i, p] of charParts.entries()) {
        if (p.kind === "char") {
          const stat = p.stats.length === 1 ? p.stats[0] : (form[`char-${i}`] || p.stats[0]);
          valueBonuses.push({ stat, value: p.sign * p.amount });
          log.push(`${CHARACTERISTICS[stat]?.abbr || stat} ${p.sign > 0 ? "+" : "−"}${p.amount}`);
        } else if (p.kind === "wounds") { wounds += p.sign * p.amount; log.push(`Раны ${p.sign > 0 ? "+" : "−"}${p.amount}`); }
        else if (p.kind === "cor") {
          const r = /d/.test(p.amount) ? (await new Roll(p.amount).evaluate()).total : Number(p.amount);
          cor += p.sign * r; log.push(`Порча ${p.sign > 0 ? "+" : "−"}${r}${/d/.test(p.amount) ? ` (${p.amount})` : ""}`);
        } else if (p.kind === "ins") {
          const r = /d/.test(p.amount) ? (await new Roll(p.amount).evaluate()).total : Number(p.amount);
          ins += p.sign * r; log.push(`Безумие ${p.sign > 0 ? "+" : "−"}${r}${/d/.test(p.amount) ? ` (${p.amount})` : ""}`);
        }
      }
      const s = this.actor.system;
      const upd = {};
      if (wounds) {
        const baseMax = Number(this.actor._source?.system?.wounds?.max ?? s.wounds?.max) || 0;
        upd["system.wounds.max"] = Math.max(0, baseMax + wounds);
        upd["system.wounds.value"] = Math.max(0, (s.wounds?.value || 0) + wounds);
      }
      if (cor) upd["system.corruption.value"] = (s.corruption?.value || 0) + cor;
      if (ins) upd["system.insanity.value"] = (s.insanity?.value || 0) + ins;
      if (Object.keys(upd).length) await this.actor.update(upd);
      const marker = {
        name: `Элитный архетип: ${entry.name}`, type: "trait",
        img: eliteEmblemPath(entry),
        system: { benefit: [entry.charBonus && `Характеристики: ${entry.charBonus}`, entry.gear && `Снаряжение: ${entry.gear}`, entry.note].filter(Boolean).join(". "),
                  source: "Элитный архетип", effects: { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0, charValueBonuses: valueBonuses } },
        flags: { [NS]: { eliteGrant: entry.name, eliteMarker: { wounds, cor, ins } } }
      };
      // ── Трейты архетипа (компендиум «Элитные архетипы → <имя>») + стартовые ──
      const traitDocs = await packDocs("warhammer-dbc.traits").catch(() => []);
      const own = traitDocs.filter(d => d.folder?.name === entry.name && d.folder?.folder?.name === "Элитные архетипы");
      const mergeFlag = (baseFlags) => foundry.utils.mergeObject(foundry.utils.deepClone(baseFlags || {}), flag, { inplace: false });
      const create = [marker, ...own.map(d => { const o = d.toObject(); return { ...o, _id: undefined, flags: mergeFlag(o.flags) }; })];
      for (const [i, raw] of traitTokens.entries()) {
        const tok = /\sили\s/.test(raw) ? (form[`trait-${i}`] || orOptions(raw)[0]) : raw;
        create.push(this._eliteTraitData(tok, traitDocs, flag));
      }
      await this.actor.createEmbeddedDocuments("Item", create);
      log.push(`трейты: ${create.length - 1}`);
      // ── Стартовые таланты: выборы «или/любые» спросит общий диалог ──
      if (entry.freeTalents) {
        const before = new Set(this.actor.items.map(i => i.id));
        await this._applyStartingTalents([entry.freeTalents], `Элитный архетип: ${entry.name}`);
        const added = this.actor.items.filter(i => i.type === "talent" && !before.has(i.id));
        if (added.length) await this.actor.updateEmbeddedDocuments("Item", added.map(i => ({ _id: i.id, "system.granted": true, [`flags.${NS}.eliteGrant`]: entry.name })));
        log.push(`таланты: ${added.length}`);
      }
    }
    let gearResult = null;
    if (form.grant && form.grantGear && entry.gear) {
      gearResult = await grantResolvedEliteGear(this.actor, entry.gear, { grantFlag: entry.name, postChat: false });
      if (gearResult.matched?.length) {
        log.push(`снаряжение: ${gearResult.matched.length}`);
      }
    }
    await this._setEliteName(entry.name, entry, !!form.xp, mode, { freezeSlot: !!form.freezeSlot, burnFate: !!form.burnFate });
    const gearLines = [];
    if (entry.gear && form.grant) {
      if (gearResult) {
        if (gearResult.matched.length) {
          gearLines.push(`<div class="roll-threshold" style="font-size:.85em">Выдано автоматически: ${gearResult.matched.map(m => `${esc(m.doc.name)}${m.qty > 1 ? ` ×${m.qty}` : ""}`).join(", ")}</div>`);
        }
        if (gearResult.unmatched.length) {
          gearLines.push(`<div class="roll-threshold" style="font-size:.85em">Снаряжение выдайте вручную: ${gearResult.unmatched.map(u => esc(u.raw)).join(", ")}</div>`);
        }
      } else {
        gearLines.push(`<div class="roll-threshold" style="font-size:.85em">Снаряжение выдайте вручную: ${esc(entry.gear)}</div>`);
      }
    }
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">Становление: ${esc(entry.name)}</div>
        <div class="roll-threshold">${log.length ? esc(log.join(" · ")) : "Архетип записан без выдачи преимуществ."}</div>
        ${form.xp ? `<div class="roll-threshold" style="font-size:.85em">Цена списана в «Потрачено на Элитный Архетип».</div>` : ""}
        ${form.burnFate ? `<div class="roll-threshold" style="font-size:.85em">Сожжено 1 Очко Судьбы (скидка −1500 XP, мин. 500 XP).</div>` : ""}
        ${gearLines.join("")}</div>`
    });
  }

  /** Стартовый трейт по строке книги: Unnatural X (+N), Fear (N), Daemonic (N), Natural Armour (N) — с эффектами. */
  _eliteTraitData(tok, traitDocs, flag) {
    const m = String(tok).trim().match(/^(.*?)\s*(?:\(([^)]*)\))?$/);
    const base = (m?.[1] || tok).trim(), arg = (m?.[2] || "").trim();
    const num = Number((arg.match(/[+-]?\d+/) || [])[0]) || 0;
    const fx = { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0 };
    const un = base.match(/^Unnatural\s+(\S+)$/i);
    if (un && CH[un[1]]) {
      const k = CH[un[1]];
      return { name: `Unnatural ${un[1]} (+${num}) / Сверхъест. ${CHARACTERISTICS[k]?.label || un[1]}`, type: "trait", flags: flag,
               system: { benefit: `+${num} к бонусу ${CHARACTERISTICS[k]?.abbr || un[1]} (Unnatural).`, source: "Элитный архетип", effects: { ...fx, charBonusStat: k, charBonusValue: num } } };
    }
    const hit = traitDocs.find(d => enOf(d.name) === base.toLowerCase());
    const data = hit ? { ...hit.toObject(), _id: undefined } : { name: tok, type: "trait", system: { benefit: "Стартовый трейт элитного архетипа.", source: "Элитный архетип" } };
    data.flags = foundry.utils.mergeObject(foundry.utils.deepClone(data.flags || {}), flag, { inplace: false });
    data.system = { ...(data.system || {}) };
    if (arg) {
      if (num && (hit?.system?.hasRating ?? true)) { data.system.hasRating = true; data.system.rating = num; }
      else data.system.notes = `${data.system.notes || ""} ${arg}`.trim();
      if (!hit) data.name = tok;
    }
    data.system.effects = { ...fx, ...(data.system.effects || {}) };
    if (/^Fear$/i.test(base) && num) data.system.effects.fearRating = num;
    if (/^Daemonic$/i.test(base) && num) Object.assign(data.system.effects, { charBonusStat: "t", charBonusValue: num });
    if (/^Natural Armou?r$/i.test(base) && num) data.system.effects.armourAll = num;
    return data;
  }
}
