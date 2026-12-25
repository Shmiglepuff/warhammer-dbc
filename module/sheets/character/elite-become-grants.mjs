// module/sheets/character/elite-become-grants.mjs
// Вспомогательные правила выдачи, отката и разметки диалога Становления Элитным Архетипом.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { inferMechanicalTraitEffects } from "../../constants/trait-effects.mjs";
import { archetypeArtKey, artFrame } from "../../constants/archetype-art.mjs";
import { eliteEmblemPath, eliteEmblemUrl } from "../../constants/elite-icons.mjs";
import { ruSpecialty, specialtyMatches } from "../../constants/skills.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { esc } from "../../helpers/html.mjs";
import { ruGearString, ruTalentString, ruTraitEntry } from "./shared.mjs";
import { CH, enOf, orOptions, canAcquireSuccubus } from "./elite-requirements.mjs";

export const NS = "warhammer-dbc";

export function allowEliteEntry(actor, name, mode) {
  if (!/^Суккуб$/i.test(name) || globalThis.game?.user?.isGM || canAcquireSuccubus(actor, mode)) return true;
  globalThis.ui?.notifications?.warn?.("Суккуб требует женщину-друкхари с архетипом Ведьма. Проверьте биографию и выберите добавление или обратитесь к ГМ.");
  return false;
}

const CHAOS_GOD_RU_TO_KEY = Object.freeze({
  "кхорн": "khorne",
  "нургл": "nurgle",
  "тзинч": "tzeentch",
  "слаанеш": "slaanesh",
  "неделимый": "undivided"
});
const PACT_ELITE_RE = /^(?:Вампир|Мейстер|Ревенант|Когитор)$/i;

/** Определить требуемого Покровителя Хаоса для Пактового / хаоситского элитного архетипа. */
export function resolveEntryPatronGod(entry) {
  if (!entry) return null;
  const req = String(entry.req || "");
  const m = req.match(/Покровительство\s+(Кхорна|Нургла|Тзинча|Слаанеш|Неделимого)/i);
  if (m) {
    const g = m[1].toLowerCase();
    if (g.startsWith("кхорн")) return { key: "khorne", label: "Кхорн" };
    if (g.startsWith("нургл")) return { key: "nurgle", label: "Нургл" };
    if (g.startsWith("тзинч")) return { key: "tzeentch", label: "Тзинч" };
    if (g.startsWith("слаанеш")) return { key: "slaanesh", label: "Слаанеш" };
    if (g.startsWith("неделим")) return { key: "undivided", label: "Неделимый" };
  }
  const godRaw = String(entry.god || "").trim().toLowerCase();
  if (PACT_ELITE_RE.test(String(entry.name || "").trim()) && CHAOS_GOD_RU_TO_KEY[godRaw]) {
    return { key: CHAOS_GOD_RU_TO_KEY[godRaw], label: String(entry.god).trim() };
  }
  return null;
}

const TRAIT_EDITORIAL_PAREN_RE = /^(?:корбук|глава|стр\.?|все\s+трейты|боевые\s+трейты|сросшийся\s+ранец|если\s+персонаж|при\s+сохранении|unnatural\s+)/i;

export const FREE_TALENT_ACTUALLY_TRAIT_RE = /^(?:Fanatic|Unnatural\s+Senses|Warp\s+Sight)(?:\s*\([^)]*\))?$/i;

/** Снимает хвостовые редакционные скобки с трейта («Unnatural W (+1) (корбук, стр. 110; ...)» → «Unnatural W (+1)»). */
export function stripEditorialTraitParens(raw) {
  let s = String(raw || "").trim();
  let note = "";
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
    if (!TRAIT_EDITORIAL_PAREN_RE.test(inside)) break;
    note = note ? `${inside}; ${note}` : inside;
    s = s.slice(0, open).trim();
  }
  return { text: s.replace(/[.;]+$/g, "").trim(), note };
}

function enrichTraitItemEffects(itemData) {
  const inferred = inferMechanicalTraitEffects(itemData?.name);
  if (!inferred) return itemData;
  const fx = itemData.system?.effects || {};
  const hasAny = Boolean(
    (fx.charBonusStat && fx.charBonusValue)
    || (Array.isArray(fx.charBonuses) && fx.charBonuses.length)
    || fx.fearRating || fx.armourAll || fx.machine || fx.flyer
  );
  if (hasAny) return itemData;
  itemData.system = {
    ...(itemData.system || {}),
    hasRating: itemData.system?.hasRating || inferred.hasRating,
    rating: Number(itemData.system?.rating) || inferred.rating,
    effects: { ...fx, ...inferred.effects }
  };
  return itemData;
}

export function safeMergeFlag(baseFlags, flag) {
  if (globalThis.foundry?.utils?.mergeObject && globalThis.foundry?.utils?.deepClone) {
    return foundry.utils.mergeObject(foundry.utils.deepClone(baseFlags || {}), flag, { inplace: false });
  }
  const copy = JSON.parse(JSON.stringify(baseFlags || {}));
  copy[NS] = { ...(copy[NS] || {}), ...(flag?.[NS] || {}) };
  return copy;
}

// Папки старых компендиумов могут содержать лишние таланты, устаревшие
// варианты и неполные наборы. Состав и текст берём из текущей редакции.
export function eliteTraitGrants(entry, docs = []) {
  const packed = new Map(docs.filter(d => d.type === "trait" && d.folder?.name === entry.name
    && d.folder?.folder?.name === "Элитные архетипы").map(d => [d.name, d]));
  return (entry.traits || []).map(([name, benefit]) => {
    const data = packed.get(name)?.toObject() || {};
    const system = data.system || {};
    return enrichTraitItemEffects({
      type: "trait", name, img: data.img || eliteEmblemPath(entry),
      system: {
        ...system, benefit: benefit || system.benefit || "",
        source: "Элитный архетип: " + entry.name,
        effects: system.effects || {}
      },
      flags: safeMergeFlag(data.flags, { [NS]: { eliteGrant: entry.name } })
    });
  });
}

const RANK_ORDER = ["untrained", "knows", "trained", "veteran", "expert"];
const RANK_IDX = { untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4 };
const rankFromBonus = (b) => (b >= 30 ? "expert" : b >= 20 ? "veteran" : b >= 10 ? "trained" : "knows");

export async function grantEliteSkills(actor, entry, marker, renewed = []) {
  const skillGrants = [];
  const rawList = [entry?.freeSkills, entry?.freeTalents].filter(Boolean).join("; ");
  if (!rawList) return [];
  const granted = [];
  const upd = {};
  const grpCache = {};
  const getGrp = (gk) => (grpCache[gk] ??= JSON.parse(JSON.stringify(actor.system?.groupSkills?.[gk] || [])));
  const setGroupSkill = (gk, specRaw, { minRank = "knows", stepUp = false, maxRank = "expert" } = {}) => {
    const arr = getGrp(gk);
    const ru = ruSpecialty(specRaw);
    let ent = arr.find(e => specialtyMatches(e.specialty, ru));
    // Если после выдачи была куплена более высокая ступень, её нельзя
    // считать новой базой для той же самой бесплатной прибавки.
    const previous = renewed.find(g => g.group === gk && g.spec === ru);
    if (previous && ent && RANK_IDX[ent.rank] > RANK_IDX[previous.rank]) {
      if ((RANK_IDX[ent.grantedRank] || 0) < RANK_IDX[previous.rank]) {
        ent.grantedRank = previous.rank;
        skillGrants.push(previous);
      }
      return;
    }
    const maxI = RANK_IDX[maxRank] ?? 4;
    if (!ent) {
      const r = RANK_ORDER[Math.min(maxI, RANK_IDX[minRank] ?? 1)];
      skillGrants.push({ group: gk, spec: ru, before: null, rank: r });
      arr.push({ specialty: ru, rank: r, grantedRank: r, cost: 0 });
      granted.push(`${ru} (${r === "knows" ? "+0" : `+${(RANK_IDX[r] - 1) * 10}`})`);
      return;
    }
    const curI = Math.max(RANK_IDX[ent.rank] || 0, RANK_IDX[ent.grantedRank] || 0);
    const targetI = stepUp ? Math.min(maxI, Math.max(RANK_IDX[minRank] ?? 1, curI + 1)) : Math.max(curI, RANK_IDX[minRank] ?? 1);
    if (targetI > curI) {
      const nextR = RANK_ORDER[targetI];
      skillGrants.push({ group: gk, spec: ru, before: foundry.utils.deepClone(ent), rank: nextR });
      ent.rank = nextR;
      if ((RANK_IDX[ent.grantedRank] || 0) < targetI) ent.grantedRank = nextR;
      ent.cost = Number(ent.cost) || 0;
      granted.push(`${ru} (+${(targetI - 1) * 10})`);
    }
  };

  if (entry?.freeSkills) {
    const fs = String(entry.freeSkills);
    const flMap = { "common lore": "commonLore", "forbidden lore": "forbiddenLore", "scholastic lore": "scholasticLore", "operate": "operate", "linguistics": "linguistics" };
    // 1. «повышает Forbidden Lore (Daemons) до +30» / «на одну ступень»
    for (const m of fs.matchAll(/(Common Lore|Forbidden Lore|Scholastic Lore|Operate|Linguistics)\s*\(([^)]+)\)(?:\s*\+(\d+)|\s+до\s*\+(\d+)|\s+на\s+одну\s+ступень)?/gi)) {
      const gk = flMap[m[1].toLowerCase()];
      if (!gk) continue;
      const spec = m[2].split("/")[0].trim();
      const plus = m[3] != null ? Number(m[3]) : (m[4] != null ? Number(m[4]) : null);
      const tailSnippet = fs.slice(m.index, m.index + m[0].length + 80);
      const stepUp = /на\s+одну\s+ступень|повышается\s+на\s*\+10/i.test(tailSnippet);
      setGroupSkill(gk, spec, {
        minRank: plus != null ? rankFromBonus(plus) : "knows",
        stepUp
      });
    }
    // 2. Простой навык «Logic+0» (Магос Доминус)
    if (/\bLogic\s*\+0\b/i.test(fs)) {
      const cur = actor.system?.skills?.logic?.rank || "untrained";
      if ((RANK_IDX[cur] || 0) < 1) {
        skillGrants.push({ key: "logic", before: foundry.utils.deepClone(actor.system.skills.logic), rank: "knows" });
        upd["system.skills.logic.rank"] = "knows";
        upd["system.skills.logic.grantedRank"] = "knows";
        upd["system.skills.logic.cost"] = 0;
        granted.push("Логика (+0)");
      }
    }
  }
  // 3. Особый случай Сестры Тишины: Linguistics (Thoughtmark / Мыслезнак)+10 в freeTalents
  if (/Linguistics\s*\(\s*Thoughtmark/i.test(String(entry?.freeTalents || ""))) {
    setGroupSkill("linguistics", "Thoughtmark", { minRank: "trained" });
  }

  for (const [gk, arr] of Object.entries(grpCache)) upd[`system.groupSkills.${gk}`] = arr;
  if (Object.keys(upd).length) await actor.update(upd);
  if (marker && skillGrants.length) await marker.update({ [`flags.${NS}.eliteMarker.skills`]: skillGrants });
  return granted;
}

// Возвращаем ровно выданную ступень. Позднейшее платное развитие остаётся.
export function revokeEliteSkills(system, grants, patch) {
  for (const grant of [...grants].reverse()) {
    const { group, spec, key, before, rank } = grant;
    const path = `system.groupSkills.${group}`;
    const list = group ? (patch[path] ??= foundry.utils.deepClone(system.groupSkills?.[group] || [])) : null;
    const i = list?.findIndex(e => specialtyMatches(e.specialty, spec));
    const skill = group ? list[i] : system.skills?.[key];
    if (!skill || skill.grantedRank !== rank) continue;
    const paid = RANK_IDX[skill.rank] > RANK_IDX[rank] || Number(skill.cost) > (Number(before?.cost) || 0);
    if (!paid && !before && group) {
      list.splice(i, 1);
      continue;
    }
    const restored = { grantedRank: before?.grantedRank || "untrained" };
    if (!paid) {
      restored.rank = before?.rank || "untrained";
      restored.cost = before?.cost || 0;
    }
    if (group) Object.assign(skill, restored);
    else for (const [k, v] of Object.entries(restored)) patch[`system.skills.${key}.${k}`] = v;
  }
}

export async function grantElitePowers(actor, entry, flag) {
  const granted = [];
  const mergeFlag = (baseFlags) => safeMergeFlag(baseFlags, flag);
  // 1. Стартовые психосилы (Боевой Астропат: Mind Link, при наличии — Inspire)
  if (entry?.freePowers) {
    const fp = String(entry.freePowers);
    const candidates = [];
    const primaryM = fp.match(/^([A-Z][A-Za-z\- ']+)/);
    if (primaryM) candidates.push(primaryM[1].trim());
    const altM = fp.match(/взамен\s+выдаётся\s+([A-Z][A-Za-z\- ']+)/i);
    if (altM) candidates.push(altM[1].trim());
    const pPack = globalThis.game?.packs?.get?.("warhammer-dbc.psychic-powers");
    if (pPack && candidates.length) {
      const docs = await packDocs(pPack.collection).catch(() => []);
      const existing = new Set(actor.items.filter(i => i.type === "psychicPower").map(i => enOf(i.name)));
      for (const want of candidates) {
        if (existing.has(want.toLowerCase())) continue;
        const hit = docs.find(d => enOf(d.name) === want.toLowerCase());
        if (!hit) continue;
        const itemData = typeof hit.toObject === "function" ? hit.toObject() : JSON.parse(JSON.stringify(hit));
        delete itemData._id; delete itemData.folder; delete itemData.sort;
        itemData.system = { ...(itemData.system || {}), cost: 0 };
        itemData.flags = mergeFlag(itemData.flags);
        await actor.createEmbeddedDocuments("Item", [itemData]);
        granted.push(hit.name);
        break;
      }
    }
  }
  // 2. Стартовые техночудеса, вписанные в freeTalents (Магос Биологис: Sanctus Purge; Лексмеханик: Logis Input)
  const ft = String(entry?.freeTalents || "");
  const techMatches = [...ft.matchAll(/бесплатн[а-яё]*\s+Техночуд[а-яё]*\s+([A-Z][A-Za-z\- ']+)/gi)];
  if (techMatches.length) {
    const tPack = globalThis.game?.packs?.get?.("warhammer-dbc.tech-powers");
    if (tPack) {
      const docs = await packDocs(tPack.collection).catch(() => []);
      const existing = new Set(actor.items.filter(i => i.type === "techPower").map(i => enOf(i.name)));
      const toCreate = [];
      for (const tm of techMatches) {
        const want = tm[1].trim();
        if (existing.has(want.toLowerCase())) continue;
        const hit = docs.find(d => enOf(d.name) === want.toLowerCase());
        if (!hit) continue;
        const itemData = typeof hit.toObject === "function" ? hit.toObject() : JSON.parse(JSON.stringify(hit));
        delete itemData._id; delete itemData.folder; delete itemData.sort;
        itemData.system = { ...(itemData.system || {}), cost: 0 };
        itemData.flags = mergeFlag(itemData.flags);
        toCreate.push(itemData);
        existing.add(want.toLowerCase());
        granted.push(hit.name);
      }
      if (toCreate.length) await actor.createEmbeddedDocuments("Item", toCreate);
    }
  }
  return granted;
}

/** Стартовый трейт по строке книги: Unnatural X (+N), Fear (N), Daemonic (N), Natural Armour (N), Machine (N), Flyer (N) — с эффектами. */
export function buildEliteTraitData(actor, tok, traitDocs, flag) {
  const { text: cleanTok, note: editorialNote } = stripEditorialTraitParens(tok);
  const m = cleanTok.match(/^(.*?)\s*(?:\(([^)]*)\))?$/);
  const base = (m?.[1] || cleanTok).trim(), arg = (m?.[2] || "").trim();
  const num = Number((arg.match(/[+-]?\d+/) || [])[0]) || 0;
  const fx = { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0 };
  const un = base.match(/^Unnatural\s+(\S+)$/i);
  if (un && CH[un[1]]) {
    const k = CH[un[1]];
    // Особая запись «4/+2» (Авангард Связанных Душами, Клинковое Воинство): 4, если ещё нет Unnatural по этой х-ке, иначе +2.
    let val = num;
    const condM = arg.match(/^(\d+)\s*\/\s*\+?(\d+)$/);
    if (condM) {
      const alreadyHas = (actor?.items || []).some(i =>
        i.type === "trait" && (
          (i.system?.effects?.charBonusStat === k && (Number(i.system?.effects?.charBonusValue) || 0) > 0)
          || (Array.isArray(i.system?.effects?.charBonuses) && i.system.effects.charBonuses.some(cb => cb?.stat === k && (Number(cb.value) || 0) > 0))
        )
      );
      val = alreadyHas ? Number(condM[2]) : Number(condM[1]);
    }
    return {
      name: `Unnatural ${un[1]} (+${val}) / Сверхъест. ${CHARACTERISTICS[k]?.label || un[1]}`,
      type: "trait",
      flags: flag,
      system: {
        benefit: `+${val} к бонусу ${CHARACTERISTICS[k]?.abbr || un[1]} (Unnatural).${editorialNote ? ` ${editorialNote}` : ""}`,
        source: "Элитный архетип",
        hasRating: true,
        rating: val,
        effects: { ...fx, charBonusStat: k, charBonusValue: val }
      }
    };
  }
  const baseEn = base.split("/")[0].trim().toLowerCase();
  const hit = traitDocs.find(d => enOf(d.name) === baseEn);
  const data = hit ? hit.toObject() : { name: cleanTok, type: "trait", system: { benefit: "Стартовый трейт элитного архетипа.", source: "Элитный архетип" } };
  delete data._id;
  delete data.folder;
  delete data.sort;
  data.flags = safeMergeFlag(data.flags, flag);
  data.system = { ...(data.system || {}) };
  if (arg) {
    if (num && (hit?.system?.hasRating ?? true)) { data.system.hasRating = true; data.system.rating = num; }
    else data.system.notes = `${data.system.notes || ""} ${arg}`.trim();
    if (!hit) data.name = cleanTok;
  }
  if (editorialNote) {
    data.system.notes = `${data.system.notes || ""}${data.system.notes ? " · " : ""}${editorialNote}`.trim();
  }
  data.system.effects = { ...fx, ...(data.system.effects || {}) };
  if (/^Fear$/i.test(baseEn) && num) data.system.effects.fearRating = num;
  if (/^Daemonic$/i.test(baseEn) && num) Object.assign(data.system.effects, { charBonusStat: "t", charBonusValue: num });
  if (/^Natural Armou?r$/i.test(baseEn) && num) data.system.effects.armourAll = num;
  if (/^Machine$/i.test(baseEn) && num) { data.system.effects.armourAll = num; data.system.effects.machine = num; }
  if (/^Flyer$/i.test(baseEn) && num) data.system.effects.flyer = num;
  return data;
}

/** Сборка HTML содержимого окна «Становление Элитным Архетипом». */
export function buildEliteBecomeDialogHtml({
  actor, entry, split, charParts, traitTokens, req,
  existing, alreadyOwned, prev, prevNames, pathPrice,
  addCost, addMult, replaceCost, wychDiscount, fixedGladiator, isPitGladiator,
  chosenLimit, existingChosen, alreadyChosen, assassinConflict, isRiteAscension,
  initialFreezeDisabled, exoPathDiscount, canBurnFateNow, entryPatron, needsPatronApply,
  initialCost, initialMult, savedXp
}) {
  const localizeTraitTok = (tok) => {
    const { text } = stripEditorialTraitParens(tok);
    const m = text.match(/^(.*?)\s*(\([^)]*\))?$/);
    const base = (m?.[1] || text).trim(), suf = m?.[2] ? ` ${m[2]}` : "";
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
  const traitChoiceRows = traitTokens.map((t, i) => /\s+или\s+/i.test(t)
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

  return `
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
            ${entry.freeSkills ? `<div class="eb-gift wide"><div class="eb-gift-lbl">Стартовые навыки</div><p>${esc(entry.freeSkills)}</p></div>` : ""}
            ${entry.freeTraits ? `<div class="eb-gift"><div class="eb-gift-lbl">Стартовые трейты</div><p>${esc(localizeTraitsList(entry.freeTraits))}</p></div>` : ""}
            ${entry.freeTalents ? `<div class="eb-gift"><div class="eb-gift-lbl">Стартовые таланты</div><p>${esc(ruTalentString(entry.freeTalents))}</p></div>` : ""}
            ${entry.freePowers ? `<div class="eb-gift wide"><div class="eb-gift-lbl">Стартовые силы</div><p>${esc(entry.freePowers)}</p></div>` : ""}
            ${archTraitsHtml}
            ${entry.costOfPath ? `<div class="eb-gift wide"><div class="eb-gift-lbl">Цена пути / Ограничения</div><p>${esc(entry.costOfPath)}</p></div>` : ""}
            ${entry.gear ? `<div class="eb-gift wide"><div class="eb-gift-lbl">Стартовое снаряжение (при старте с архетипом)</div><p>${esc(ruGearString(entry.gear))}</p></div>` : ""}
          </div>
        </section>

        <section class="eb-section">
          <div class="eb-sec-head"><span>Параметры оформления Становления</span></div>
          <div class="eb-options">
            ${assassinConflict ? `<div class="eb-warn-banner"><i>!</i><span><b>Официо Ассасинорум (Книга Трона Revised, стр. 83):</b> Храмы Ассасинов несовместимы с другими Элитными Архетипами. Выберите «Заменить текущие архетипы» вместо добавления.</span></div>` : ""}
            ${isRiteAscension ? `<div class="eb-req-summary ok"><span class="eb-req-dot">✓</span><span><b>Обряд Восхождения</b> · базовая цена 2500 XP. Множитель не учитывает Дознавателя.</span></div>` : ""}
            ${fixedGladiator ? '<div class="eb-req-summary ok"><span>Ведьма получает Гладиатора за 500 XP. Другие скидки не действуют. Гладиатор не повышает цену следующих архетипов.</span></div>' : ""}
            ${wychDiscount ? '<div class="eb-req-summary ok"><span>Все пять талантов Ведьмы изучены. Ближайшая покупка пройдёт без удвоения и израсходует льготу.</span></div>' : ""}
            ${savedXp != null ? '<div class="eb-req-summary ok"><span>При повторной выдаче сохраняется ранее записанная стоимость.</span></div>' : ""}
            ${isPitGladiator ? `<div class="eb-req-summary ok"><span class="eb-req-dot">✓</span><span><b>Боец Ямы (Гладиатор):</b> скидка −1000 XP, цена ×1 без удвоения и не повышает цену других элитных архетипов.</span></div>` : ""}
            ${exoPathDiscount ? `<div class="eb-req-summary ok"><span class="eb-req-dot">✓</span><span><b>Экзодит (Книга Аэльдари):</b> требования Путей игнорируются, применена скидка на цену архетипа.</span></div>` : ""}
            ${existing.length && !alreadyOwned ? `
              <div class="eb-mode-grid">
                <label class="eb-opt-card"${assassinConflict ? ' style="opacity:.45"' : ""}><input type="radio" name="mode" value="add" data-cost="${addCost}" data-mult="${addMult}" ${assassinConflict ? "disabled" : "checked"}/>
                  <span><b>Добавить как ${existing.length + 1}-й элитный архетип</b><small>${isRiteAscension ? `Обряд Восхождения · 2500 × ${addMult} = ${addCost} XP` : isPitGladiator ? `Боец Ямы: ${addCost} XP (×1 без удвоения)` : `Цена ×${addMult}: ${addCost} XP`} · прежние дары сохраняются</small></span>
                </label>
                <label class="eb-opt-card"><input type="radio" name="mode" value="replace" data-cost="${replaceCost}" data-mult="1" ${assassinConflict ? "checked" : ""}/>
                  <span><b>Заменить текущие архетипы</b><small>Базовая цена ${replaceCost} XP · прежние дары будут сняты</small></span>
                </label>
              </div>
            ` : `<input type="hidden" name="mode" value="${alreadyOwned ? "replaceOne" : "replace"}"/>`}
            ${chosenLimit > 0 && !fixedGladiator && savedXp == null ? `
              <label class="eb-opt-card"${initialFreezeDisabled ? ' style="opacity:.45"' : ""} data-eb-freeze-card><input type="checkbox" name="freezeSlot" ${alreadyChosen ? "checked" : ""} ${initialFreezeDisabled ? "disabled" : ""}/>
                <span><b>Избранный элитный архетип (×1 без удвоения)</b><small>${esc(chosenLimit === 2 ? `Изгнанник Экзодитов: до 2 избранных элитных архетипов сохраняют базовую цену (занято ${existingChosen.length}/${chosenLimit})` : `Аэльдарии: 1 избранный элитный архетип сохраняет базовую цену (занято ${existingChosen.length}/${chosenLimit})`)}</small></span>
              </label>
              <label class="eb-opt-card"${canBurnFateNow ? "" : ' style="opacity:.45"'}><input type="checkbox" name="burnFate" ${canBurnFateNow ? "" : "disabled"}/>
                <span><b>Сжечь 1 Очко Судьбы (−1500 XP, мин. 500 XP)</b><small>Снижает цену избранного архетипа · Судьба сейчас: ${Number(actor.system.fate?.value) || 0}/${Number(actor.system.fate?.max) || 0}</small></span>
              </label>
            ` : ""}
            ${entry.name === "Следопыт" ? `<label class="eb-opt-card"><input type="number" name="centuries" min="0" step="1" value="0" style="flex:0 0 64px"/>
              <span><b>Полных столетий на Пути Изгоя</b><small>−500 XP за столетие сверх скидки за этапы Пути</small></span></label>` : ""}
            ${pathPrice ? '<small data-eb-price-details></small>' : ""}
            <label class="eb-opt-card"><input type="checkbox" name="grant" checked/>
              <span><b>Выдать преимущества</b><small>Характеристики, Раны, Порча, особые трейты и стартовые таланты</small></span>
            </label>
            ${needsPatronApply ? `<label class="eb-opt-card"><input type="checkbox" name="applyPatron" checked/>
              <span><b>Принять Покровительство (${esc(entryPatron.label)})</b><small>Перевести мировоззрение в «Хаос / Пакт» и назначить Покровителя (${esc(entryPatron.label)}) — открывает блок Покровителя и панель Пакта на листе</small></span>
            </label>` : ""}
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
}
