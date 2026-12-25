// module/sheets/helpers/abilities.mjs
// Таланты, способности, черты, Вера (Книга Трона), стремления, геносемя/физиология и легион/культура.

import { CHARACTERISTICS, APTITUDES } from "../../constants/characteristics.mjs";
import { organRows }                  from "../../helpers/physiology.mjs";
import { esc }                        from "../../helpers/html.mjs";
import { buildLegionOptions, getLegion,
         buildChapterOptions, getChapter,
         buildCultureLegionOptions, resolveCulture } from "../../constants/legions.mjs";
import { ASPIRATIONS, aspirationTablesFor, aspirationById, aspirationDesc } from "../../constants/aspirations.mjs";
import { HOMEWORLDS, homeworldByKey, parseFriendlyLoreSpecs } from "../../constants/homeworlds.mjs";
import { ruSpecialty }                from "../../constants/skills.mjs";
import { isDivinationsEnabled, isHomeworldsEnabled } from "../../helpers/houserules.mjs";
import { gearNameRu }                 from "../../constants/gear-localization.mjs";
import { IMPERIAL_FAITH_TRADITIONS }  from "../../constants/imperial-faith.mjs";
import {
  canSpendShieldOfSpirit,
  canSpendAbhorCorruption,
  canSpendPriceOfFlesh
} from "../../constants/faith-mechanics.mjs";
import { TALENT_MECH }                from "../../constants/talent-mechanics.mjs";
import { splitName }                  from "../../constants/power-colors.mjs";
import { miracleMetaByName }          from "../../helpers/toad-rules.mjs";
import { isAeldariBranch }            from "../../constants/aeldari-branches.mjs";
import { isImperialLoyalist }         from "../../constants/races.mjs";

// Карта «полное имя таланта → тип (папка компендиума)» + порядок типов — для
// группировки талантов на листе (стр. 62-105). Берётся из индекса компендиума
// «Таланты» (он грузится ядром при старте), поэтому учитывает и папки, которые
// ГМ переставил сам. Пересобирается, когда меняется число записей/папок.
let _talentType = null;
function talentTypeMap() {
  const pack = game.packs?.get("warhammer-dbc.talents");
  const key = `${pack?.index?.size ?? 0}/${pack?.folders?.size ?? 0}`;
  if (_talentType?.key === key) return _talentType;
  const byName = new Map(), order = new Map();
  const folders = [...(pack?.folders ?? [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.name.localeCompare(b.name, "ru"));
  folders.forEach((f, i) => order.set(f.name, i));
  for (const e of pack?.index ?? []) {
    const f = e.folder ? pack.folders.get(e.folder) : null;
    if (f) byName.set(e.name, f.name);
  }
  return (_talentType = { key, byName, order });
}

const SIMPLE_HTML_TAGS = new Set(["p", "b", "i", "em", "strong", "br", "ul", "li"]);
const DROP_HTML_BLOCKS_RE = /<(script|style|iframe|object|embed|svg|math|template|noscript)\b[\s\S]*?(?:<\/\1\s*>|$)/gi;

/**
 * Строгий allowlist-санитайзер простого HTML для описаний способностей/черт.
 * Пропускает ТОЛЬКО «голые» теги p/b/i/em/strong/br/ul/li без каких-либо атрибутов,
 * вырезая опасные блоки целиком и любые обработчики событий / javascript:-ссылки.
 */
export function sanitizeSimpleHtml(raw) {
  let s = String(raw ?? "");
  if (!s) return "";
  if (typeof globalThis.foundry?.utils?.cleanHTML === "function") {
    try { s = String(globalThis.foundry.utils.cleanHTML(s) ?? ""); } catch { /* fallback ниже */ }
  }
  let prev;
  do {
    prev = s;
    s = s.replace(/<!--[\s\S]*?-->/g, "");
    s = s.replace(DROP_HTML_BLOCKS_RE, "");
  } while (s !== prev);

  let out = "";
  let i = 0;
  const n = s.length;
  const escText = (chunk) => chunk.replace(/</g, "&lt;").replace(/>/g, "&gt;");

  while (i < n) {
    const lt = s.indexOf("<", i);
    if (lt === -1) {
      out += escText(s.slice(i));
      break;
    }
    if (lt > i) out += escText(s.slice(i, lt));

    let j = lt + 1;
    let quote = "";
    while (j < n) {
      const ch = s[j];
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      j++;
    }
    if (j >= n) {
      out += "&lt;" + escText(s.slice(lt + 1));
      break;
    }

    const inner = s.slice(lt + 1, j).trim();
    const m = inner.match(/^(\/?)([a-z][a-z0-9]*)(?:[\s/]|$)/i);
    if (m) {
      const closing = m[1] === "/";
      const tag = m[2].toLowerCase();
      if (SIMPLE_HTML_TAGS.has(tag)) {
        if (tag === "br") out += closing ? "" : "<br>";
        else out += closing ? `</${tag}>` : `<${tag}>`;
      }
    }
    i = j + 1;
  }
  return out;
}

// Описание абзацами; уже размеченный HTML (черты Книги Трона и т.п.) очищается allowlist-санитайзером.
export function paras(t) {
  const txt = String(t || "").trim();
  if (!txt) return "";
  if (/<(p|b|i|em|strong|br|ul|li)\b/i.test(txt)) return sanitizeSimpleHtml(txt);
  return txt.split(/\n{2,}|\n(?=[•\-—*])/).map(x => `<p>${esc(x).replace(/\n/g, "<br>")}</p>`).join("");
}

const ROMAN = ["", "I", "II", "III", "IV", "V"];
// Где реестр механик (talent-mechanics.mjs) учитывает талант сам.
const MECH_WHERE = {
  test: "тесты навыков", hit: "окно атаки", roll: "бросок атаки", toggle: "окно атаки (галочка)",
  aim: "прицельные атаки", reroll: "памятка о перебросе", psy: "психосилы", fatigue: "Усталость",
  dmgIn: "входящий урон", onAdd: "при получении", combatReroll: "переброс в бою"
};
const mechTags = (name) => {
  const m = TALENT_MECH[String(name).split(" / ")[0].trim()];
  return m ? [...new Set(Object.keys(m).map(k => MECH_WHERE[k]).filter(Boolean))] : [];
};

/** Заполнить таланты и способности для вкладки «Способности». */
export function applyAbilitiesTalentsContext(context, allItems) {
  const tTypeMap = talentTypeMap();
  context.abilityTalents = allItems.filter(i => i.type === "talent"
    && !["Чудо Веры", "Молитва Воодушевления"].includes(i.system.specialization)).map(i => {
    const e  = i.system.effects || {};
    const fx = [];
    if (e.charBonusStat && (e.charBonusValue || 0) !== 0)
      fx.push(`💪 ${e.charBonusValue > 0 ? "+" : ""}${e.charBonusValue} к ${(CHARACTERISTICS[e.charBonusStat]?.abbr ?? e.charBonusStat)}`);
    if (e.initMod)    fx.push(`⚡ ${e.initMod > 0 ? "+" : ""}${e.initMod} Иниц.`);
    if (e.fearRating) fx.push(`😱 Страх ${e.fearRating}`);
    const nm = splitName(i.name);
    const aptList = (i.system.aptitudes || []).map(k => APTITUDES[k] ?? k);
    const typeGroup = tTypeMap.byName.get(i.name) || "Прочие";
    const tierNum = i.system.tier || 1;
    const searchStr = [
      i.name, nm.ru, nm.en, typeGroup, aptList.join(" "), (i.system.aptitudes || []).join(" "),
      i.system.requirement || "", i.system.specialization || "", i.system.god || "",
      `ур.${tierNum} ур${tierNum}`
    ].join(" ").toLocaleLowerCase("ru").replace(/ё/g, "е");
    return {
      id:             i.id,
      name:           i.name,
      nameRu:         nm.ru, nameEn: nm.en,
      tier:           tierNum,
      tierRoman:      ROMAN[tierNum] || String(tierNum),
      aptList,
      search:         searchStr,
      god:            i.system.god || "",
      specialization: i.system.specialization || "",
      requirement:    /^(нет|none|—|-)?$/i.test(String(i.system.requirement || "").trim()) ? "" : i.system.requirement,
      aptitudes:      ((i.system.aptitudes || []).filter(Boolean).length ? i.system.aptitudes : ["general"]).map(k => APTITUDES[k] ?? k).join(", "),
      effectSummary:  fx.join(" · "),
      benefit:        i.system.benefit || i.system.description || "",
      benefitHtml:    paras(i.system.benefit || i.system.description || ""),
      auto:           mechTags(i.name).join(", "),
      typeGroup
    };
  });

  // Группировка талантов по типам корбука (стр. 62-105) для читаемого списка.
  const gm = new Map();
  for (const t of context.abilityTalents) {
    if (!gm.has(t.typeGroup)) gm.set(t.typeGroup, []);
    gm.get(t.typeGroup).push(t);
  }
  context.abilityTalentGroups = [...gm.entries()]
    .sort((a, b) => (tTypeMap.order.get(a[0]) ?? 999) - (tTypeMap.order.get(b[0]) ?? 999))
    .map(([label, items]) => ({ label, items: items.sort((x, y) => (x.tier - y.tier) || x.name.localeCompare(y.name, "ru")) }));

  // Группировка по уровню (по умолчанию: 12 групп по одному таланту читаются хуже, чем 3 уровня).
  const byName = (x, y) => x.nameRu.localeCompare(y.nameRu, "ru");
  context.abilityTalentTiers = [1, 2, 3].map(n => ({
    key: n, label: `${ROMAN[n]} уровень`,
    items: context.abilityTalents.filter(t => n === 3 ? t.tier >= 3 : t.tier === n).sort(byName)
  })).filter(g => g.items.length);

  // «Рядом в группе» — соседи по типу корбука (O(N) через карту групп вместо O(N²)).
  for (const [, grpItems] of gm) {
    for (const t of grpItems) {
      t.related = grpItems.filter(o => o !== t).map(o => ({ id: o.id, name: o.nameRu, tier: o.tierRoman }));
    }
  }

  context.abilityAbilities = allItems.filter(i => i.type === "ability").map(i => ({
    id:      i.id,
    name:    i.name,
    benefit: i.system.benefit || ""
  }));
}

/** Заполнить флаги Веры (всегда — для панели вкладок) и карточки Чудес/Молитв (только при needFaith). */
export function applyFaithContext(context, actor, system, allItems, needFaith) {
  context.hasTrueFaith    = !!system.hasTrueFaith;
  context.inNullField     = !!system.conditions?.nullField;
  context.faithCorBlocked = (system.corruption?.value || 0) > 20;
  const faithPtsVal       = Math.max(0, Number(system.faithPoints?.value) || 0);
  const fateVal           = Math.max(0, Number(system.fate?.value) || 0);
  context.faithNoPoints   = faithPtsVal < 1 && fateVal < 1;
  context.faithNoFate     = fateVal < 1;
  context.faithPtsValue   = faithPtsVal;
  context.faithPtsMax     = Number(system.faithPoints?.max) || (system.hasTrueFaith ? 3 : 0);
  context.faithFateBonus  = 0;
  const faithLore = (system.groupSkills?.commonLore || []).some(skill =>
    /imperial creed|имперск(?:ий|ого)\s+(?:культ|вер)/i.test(String(skill.specialty || "")));
  context.faithHasLore = faithLore;
  const hasFaithItems = allItems.some(i => i.type === "talent"
    && (i.system.specialization === "Чудо Веры" || i.system.specialization === "Молитва Воодушевления"));
  context.showFaith = isImperialLoyalist(actor) && (context.hasTrueFaith || faithLore
    || !!system.imperialFaith?.tradition || hasFaithItems);

  if (!needFaith) return;

  const tradKey = system.imperialFaith?.traditionKey || "";
  context.faithTraditions = IMPERIAL_FAITH_TRADITIONS.map(t => ({ key: t.key, name: t.name, selected: t.key === tradKey }));
  context.faithIsSaints   = tradKey === "saints";
  const activePrayer = actor.getFlag?.("warhammer-dbc", "activePrayer") || null;
  const roundsWord = n => (n % 10 === 1 && n % 100 !== 11) ? "Раунд" : ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) ? "Раунда" : "Раундов";
  const activeItem = activePrayer && actor.items.get(activePrayer.id);
  context.faithActive = activeItem && activePrayer.rounds > 0
    ? { name: gearNameRu(activeItem.name), rounds: activePrayer.rounds, roundsWord: roundsWord(activePrayer.rounds), allies: activePrayer.allies || 0 }
    : null;

  const sustMiracle = actor.getFlag?.("warhammer-dbc", "sustainedMiracle") ?? actor.flags?.["warhammer-dbc"]?.sustainedMiracle ?? null;
  const sustItem = sustMiracle?.id ? actor.items?.get?.(sustMiracle.id) : null;
  context.faithSustained = sustMiracle && (sustItem || sustMiracle.name)
    ? { id: sustMiracle.id || "", name: gearNameRu(sustItem?.name || sustMiracle.name || ""), key: sustMiracle.key || "" }
    : null;

  if (context.hasTrueFaith) {
    const sSpirit = canSpendShieldOfSpirit(actor);
    const sAbhor  = canSpendAbhorCorruption(actor);
    const sFlesh  = canSpendPriceOfFlesh(actor);
    const corNow  = Number(system.corruption?.value) || 0;
    context.trueFaithSpends = {
      isGM: Boolean(globalThis.game?.user?.isGM),
      shieldOfSpirit: {
        ok: sSpirit.ok,
        disabled: !sSpirit.ok,
        tooltip: sSpirit.ok
          ? "Щит Духа (1 Очко Веры): автоуспех против Страха, Порчи или Безумия"
          : sSpirit.reason
      },
      abhorCorruption: {
        ok: sAbhor.ok,
        disabled: !sAbhor.ok,
        used: sAbhor.used,
        tooltip: sAbhor.ok
          ? "Отвращение Скверны (Реакция · 1/сессию за 2 Веры или 1 Вера + 1 Судьба): игнорировать психосилу или демоническую способность до конца Раунда"
          : sAbhor.reason
      },
      priceOfFlesh: {
        ok: sFlesh.ok,
        disabled: !sFlesh.ok,
        used: sFlesh.used,
        urgent: sFlesh.ok && corNow >= 100,
        tooltip: sFlesh.ok
          ? "Цена Плоти (1/жизнь при Cor 100): пожертвовать частью тела/органом ради снижения Порчи 100 → 90 (предотвращает Падение)"
          : sFlesh.reason
      }
    };
  } else {
    context.trueFaithSpends = null;
  }

  const infTotal = Number(system.characteristics?.inf?.total ?? system.characteristics?.inf?.base) || 0;
  const xpSpent  = Number(system.experience?.spent) || 0;
  const FAITH_META = /(?:I{1,3}\s*Круг\s*·\s*[^·]+·\s*)?Действие:\s*(.+?)\s*·?\s*Поддержание:\s*(.+?)\s*·?\s*Дальность:\s*(.+?)\s*·?\s*Тип:\s*([^\n]+?)\.?\s*(?:\n|$)/;
  const faithCard = i => {
    const name = gearNameRu(i.name), miracle = i.system.specialization === "Чудо Веры";
    const mMeta = miracle ? miracleMetaByName(i.name) : null;
    const circle = miracle ? (mMeta?.circle || Number(i.system?.tier) || 1) : 0;
    const circleLabel = circle === 1 ? "I Круг" : circle === 2 ? "II Круг" : circle === 3 ? "III Круг" : "";
    let lockReason = "";
    if (miracle && !context.hasTrueFaith) lockReason = "Нужна Истинная Вера";
    else if (miracle && system.possessed) lockReason = "Одержимость блокирует Чудо";
    else if (miracle && actor.getFlag?.("warhammer-dbc", "faithLocked")) lockReason = "Тяжкое Прегрешение против Веры";
    else if (miracle && context.faithCorBlocked) lockReason = "Порча выше 20 (Молчание Трона)";
    else if (miracle && context.inNullField) lockReason = "Нуль-поле / аура Парии блокирует Чудо";
    else if (miracle && circle === 2 && infTotal < 30 && xpSpent < 3000) lockReason = "II Круг: нужно Inf 30+ или 3 000+ потраченного xp";
    else if (miracle && circle === 3 && infTotal < 50 && xpSpent < 6000) lockReason = "III Круг: нужно Inf 50+ или 6 000+ потраченного xp";
    else if (miracle && context.faithNoPoints) lockReason = "Нет Очков Веры и Очков Судьбы";
    if (!miracle && !faithLore) lockReason = "Нужны Общие Знания (Имперский Культ)";
    let text = String(i.system.benefit || i.system.description || "Описание не заполнено.");
    let chips = [], source = "";
    if (miracle) {
      const meta = text.match(FAITH_META);
      if (meta) {
        chips = [circleLabel, meta[1], meta[3], meta[4]].map(s => s.replace(/[.·]+$/, "").trim()).filter(s => s && s !== "–" && s !== "—");
        if (meta[2] && !/^нет/i.test(meta[2].trim())) chips.splice(2, 0, `↻ ${meta[2].replace(/[.·]+$/, "").trim()}`);
        text = text.replace(meta[0], "");
      } else if (circleLabel) {
        chips = [circleLabel];
      }
      const src = text.match(/◆\s*Источник:[^\n]*/);
      if (src) { source = src[0].replace(/^◆\s*/, ""); text = text.replace(src[0], ""); }
      text = text.replace(/Чудо Веры[^:\n]*:[^\n]*/g, "");
    } else {
      text = text.replace(/\n*Полное действие · Common Lore \(Imperial Creed\)[^.]*· раз за сцену\.?/, "");
    }
    text = text.replace(/\n{3,}/g, "\n\n").trim();
    const short = text.split(/(?<=[.!])\s/)[0];
    return {
      id: i.id, name, circle, circleLabel, search: `${i.name} ${name}`.toLocaleLowerCase("ru"),
      text, short: short.length > 110 ? `${short.slice(0, 107)}…` : short,
      chips, source, notes: i.system.notes || "", locked: !!lockReason, lockReason,
      active: !!activeItem && activeItem.id === i.id && context.faithActive,
      sustainedActive: Boolean(miracle && context.faithSustained && (context.faithSustained.id === i.id || context.faithSustained.name === name))
    };
  };
  const byName = (a, b) => a.name.localeCompare(b.name, "ru");
  const byCircleName = (a, b) => (a.circle - b.circle) || a.name.localeCompare(b.name, "ru");
  context.faithMiracles = allItems.filter(i => i.type === "talent" && i.system.specialization === "Чудо Веры").map(faithCard).sort(byCircleName);
  context.faithPrayers  = allItems.filter(i => i.type === "talent" && i.system.specialization === "Молитва Воодушевления").map(faithCard).sort(byName);
}

/** Заполнить стремления и флаг Предсказания (вкладка «Записи»). Кустодии не выбирают Стремлений (гл. II, стр. 17); у Аэльдари пустой блок скрывается. */
export function applyAspirationsContext(context, system) {
  const isDaemon = context.actor?.type === "daemon";
  context.showDivination = !isDaemon && (isDivinationsEnabled() || Boolean(String(system.bio?.divination || "").trim()));
  context.showHomeworld = !isDaemon && (isHomeworldsEnabled() || Boolean(String(system.bio?.homeworld || system.bio?.homeworldId || "").trim()));
  context.homeworldOptions = HOMEWORLDS.map(h => ({
    key: h.key,
    name: h.name,
    modsText: h.modsText,
    selected: system.bio?.homeworldId === h.key
  }));
  context.selectedHomeworld = homeworldByKey(system.bio?.homeworldId || system.bio?.homeworld);
  const friendlyLoresRaw = Array.isArray(system.bio?.homeworldFriendlyLores) ? system.bio.homeworldFriendlyLores : [];
  context.homeworldFriendlyLoresDisplay = parseFriendlyLoreSpecs(friendlyLoresRaw)
    .map(({ group, spec }) => {
      const gLabel = group === "scholasticLore" ? "Учёные знания" : group === "forbiddenLore" ? "Запретные знания" : "";
      const sRu = ruSpecialty(spec);
      return gLabel ? `${gLabel} (${sRu})` : sRu;
    })
    .join(", ");
  context.homeworldPsyniscienceLock = Boolean(system.bio?.homeworldPsyniscienceLock);
  const isAel = isAeldariBranch(system.race);
  const rawAspirations = Array.isArray(system.aspirations) ? system.aspirations.filter(Boolean) : [];
  context.hideAspirations = isDaemon || system.race === "custodes" || (isAel && rawAspirations.length === 0);
  // Аэльдари не относятся к Империуму (даже при alignment === "loyalist") — никогда не показываем «Мотивация Империума».
  const aspAlign = isAel ? "neutral" : system.alignment;
  context.aspirationsHeaderHint = aspAlign === "loyalist"
    ? "// до 3 из Гордости / Мотивации Империума / Слабости"
    : "// до 3 из Гордости / Мотивации / Позора";
  if (context.hideAspirations) {
    context.aspirationGroups = [];
    context.aspirations = [];
    return;
  }
  const aspTables = aspirationTablesFor(aspAlign);
  context.aspirationGroups = aspTables.map(t => ({
    label:   t.label,
    entries: ASPIRATIONS[t.key].map(e => ({ id: `${t.key}:${e.n}`, name: e.name, mods: e.mods }))
  }));
  context.aspirations = rawAspirations.map((a, idx) => {
    if (a && a.custom) return { idx, custom: true, id: "", name: a.name || "Своё", mods: a.mods || "", desc: a.desc || "" };
    const e = aspirationById(a?.id || a);
    return { idx, custom: false, id: a?.id || a || "", name: e?.name || "—", mods: e?.mods || "", desc: aspirationDesc(e, aspAlign) };
  });
}

/** Заполнить черты (трейты) и статистику способностей (вкладки Способности / Гемункул). */
export function applyTraitsContext(context, allItems) {
  context.traits = allItems.filter(i => i.type === "trait").map(i => {
    const s  = i.system;
    const e  = s.effects || {};
    const fx = [];
    if (e.charBonusStat && (e.charBonusValue || 0) !== 0)
      fx.push(`💪 ${e.charBonusValue > 0 ? "+" : ""}${e.charBonusValue} к ${(CHARACTERISTICS[e.charBonusStat]?.abbr ?? e.charBonusStat)}`);
    if (e.armourAll)  fx.push(`🛡️ +${e.armourAll} AP`);
    if (e.fearRating) fx.push(`😱 Страх ${e.fearRating}`);
    if (e.sizeMod)    fx.push(`📏 Размер ${e.sizeMod > 0 ? "+" : ""}${e.sizeMod}`);

    let ratingStr = "";
    if (s.hasRating)  ratingStr += `(${s.rating}`;
    if (s.hasRating2) ratingStr += `${s.hasRating ? "/" : "("}${s.rating2}`;
    if (ratingStr)    ratingStr += ")";

    if (Array.isArray(e.charBonuses)) for (const cb of e.charBonuses) if (cb?.stat && cb.value)
      fx.push(`💪 ${cb.value > 0 ? "+" : ""}${cb.value} к бонусу ${(CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat)}`);
    if (Array.isArray(e.charValueBonuses)) for (const cb of e.charValueBonuses) if (cb?.stat && cb.value)
      fx.push(`${cb.value > 0 ? "+" : ""}${cb.value} ${(CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat)}`);
    if (e.initMod)    fx.push(`⚡ ${e.initMod > 0 ? "+" : ""}${e.initMod} Иниц.`);

    const nm  = splitName(i.name);
    const src = String(s.source || "");
    const fl  = i.flags?.["warhammer-dbc"] || {};
    const group = (fl.eliteGrant || fl.nlNecro || /Элитный архетип/i.test(src)) ? "Элитный архетип"
      : /^(Происхождение|Родной мир|Путь во тьму|Наследие Легиона|Полк|Обет|Малый Ордос|Роль Труппы)/i.test(nm.ru) || fl.loyalAffil
        || /^(Мир-Корабль|Корсарская Банда|Район Комморага|Фракция Друкхари|Маска |Мириада Масок|Девичий Мир|Кабал |Культ |Ковен |Происхождение Аэльдари)/i.test(src) ? "Происхождение и наследие"
      : /Unnatural|Сверхъест|Size|Размер|Nimble|Amphib|Gene-?Seed|Геносем|Dark Sight|Тёмное Зрение|Machine|Машина|From Beyond|Daemonic|Демонич/i.test(i.name) ? "Природа тела"
      : "Прочие черты";
    return {
      id:            i.id,
      name:          i.name,
      nameRu:        nm.ru, nameEn: nm.en,
      search:        `${i.name} ${group} ${src} ${s.benefit || ""}`.toLocaleLowerCase("ru").replace(/ё/g, "е").slice(0, 600),
      ratingDisplay: ratingStr,
      effectSummary: fx.join(" · "),
      benefit:       s.benefit || "",
      benefitHtml:   paras(s.benefit || s.description || ""),
      source:        src, group
    };
  });

  const ORDER = ["Природа тела", "Элитный архетип", "Происхождение и наследие", "Прочие черты"];
  const gm = new Map(ORDER.map(k => [k, []]));
  for (const t of context.traits) gm.get(t.group).push(t);
  context.abilityTraitGroups = [...gm.entries()].filter(([, v]) => v.length)
    .map(([label, items]) => ({ label, items: items.sort((a, b) => a.nameRu.localeCompare(b.nameRu, "ru")) }));

  const T = context.abilityTalents || [];
  context.abilityStats = {
    t1: T.filter(t => t.tier === 1).length, t2: T.filter(t => t.tier === 2).length, t3: T.filter(t => t.tier >= 3).length,
    auto: T.filter(t => t.auto).length + context.traits.filter(t => t.effectSummary).length,
    talents: T.length, traits: context.traits.length
  };
}

/** Заполнить данные геносемени, физиологии Астартес и выбора Легиона/Ордена/Культуры. */
export function applyGeneSeedContext(context, actor, system, allItems, need) {
  context.isAstartes     = system.race === "astartes";
  context.geneSeedOrgans = (context.isAstartes && need("abilities")) ? organRows(actor) : [];

  // Сводка авто-эффектов физиологии (считает актор: system.physio / system.nimble).
  const ph = system.physio || {}, d = ph.delta || {}, out = [];
  const sg = (n) => (n > 0 ? "+" : "−") + Math.abs(n);
  const AB = { ws: "WS", bs: "BS", s: "S", t: "T", ag: "A", int: "I", per: "P", wp: "W", fel: "F" };
  for (const [k, v] of Object.entries(ph.val || {})) if (v) out.push(`${AB[k] || k} ${sg(v)}`);
  if (ph.init)     out.push(`Инициатива ${sg(ph.init)}`);
  if (d.s)         out.push(`Unnatural S ${sg(d.s)}`);
  if (d.t)         out.push(`Unnatural T ${sg(d.t)}`);
  if (d.size)      out.push(`Размер ${sg(d.size)}`);
  if (d.wounds)    out.push(`Раны ${sg(d.wounds)}`);
  if (ph.carapace) out.push("торс без брони AP 4");
  if (ph.bleedD20) out.push("Кровотечение d20");
  const nb = system.nimble;
  if (nb?.base) out.push(`Nimble ${nb.value}${nb.note ? ` (${nb.note})` : ""}`);
  context.geneSeedAuto      = out.join(" · ");
  context.geneSeedLostCount = (ph.lost || []).length;
  context.geneSeedOrigin    = system.geneSeed?.origin || "";

  if (need("notes") || need("abilities")) {
    context.legionOptions   = buildLegionOptions(system.geneSeed?.legion || "");
    context.selectedLegion  = getLegion(system.geneSeed?.legion || "");
    context.chapterOptions  = buildChapterOptions(system.geneSeed?.legion || "", system.geneSeed?.chapter || "");
    context.selectedChapter = getChapter(system.geneSeed?.legion || "", system.geneSeed?.chapter || "");
    // Культура — независимый выбор (можно перенять у другого легиона, стр. 489-506)
    context.cultureLegionOptions  = buildCultureLegionOptions(system.geneSeed?.cultureLegion || "");
    context.cultureChapterOptions = buildChapterOptions(system.geneSeed?.cultureLegion || "", system.geneSeed?.cultureChapter || "");
    context.hasCultureOverride    = !!system.geneSeed?.cultureLegion;
    context.resolvedCulture       = system.geneSeed?.cultureLegion
      ? resolveCulture(system.geneSeed.cultureLegion, system.geneSeed?.cultureChapter) : null;
  }

  // Применены ли уже расовые Черты (для подсказки кнопки)
  if (need("abilities")) {
    context.hasGeneSeedTrait = allItems.some(i => i.type === "trait" && /Gene-Seed|Геносемя/i.test(i.name));
  }
}
