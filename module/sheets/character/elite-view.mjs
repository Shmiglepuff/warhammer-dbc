// Представление реестра элитных архетипов. Только HTML и подбор данных:
// проверка требований и само Становление остаются в elite.mjs / elite-become.mjs.
import { packIndex } from "../../helpers/pack-cache.mjs";
import { chargenIcon, hasChargenIcon } from "../../constants/chargen-iconography.mjs";
import { eliteEmblemUrl } from "../../constants/elite-icons.mjs";
import { APTITUDES, CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { charAptitudeSet, specialTalentCostXP, talentCostXP, virtueCatForItem } from "../../constants/advancement.mjs";
import { parseEliteBaseXp } from "../../helpers/elites.mjs";
import { eliteCharParts, talentReqRows } from "./elite-become.mjs";
import { archetypeArtKey, artFrame } from "../../constants/archetype-art.mjs";
import { ruGearString, ruTalentString, ruTraitEntry } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";
export { esc };


const norm = value => String(value ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const nameKey = value => norm(String(value ?? "").split("/")[0]);

export function eliteCost(entry) {
  return parseEliteBaseXp(entry);
}

const GROUP_ICONS = {
  "Ордена Астартес": "astartes", "Ветераны Астартес": "cruxTerminatus",
  "Экклезиархия": "preacher", "Святые и Покаянные": "saintBlood",
  "Инквизиция": "inquisition", "Свита Инквизитора": "inquisition",
  "Вольные Торговцы": "rogueTrader", "Свита Вольного Торговца": "void",
  "Холодная Торговля / Теневой Свет": "rogueTrader",
  "Санкционированные Мистики": "sanctioned", "Механикус": "cog",
  "Официо Ассасинорум": "dagger", "Адептус Арбитрес": "arbites",
  "Гвардия и Комиссариат": "commissar", "Кустодии": "custodes",
  "Обеты": "sword", "Повелители Ночи": "nightLords",
  "Аэльдари": "eldar", "Иннари": "ynnari",
  "Арлекины": "mask", "Экзодиты": "dragon", "Жабья Книга": "librarian"
};
const GOD_ICONS = {
  "Кхорн": "hornsKhorne", "Нургл": "hornsNurgle",
  "Слаанеш": "hornsSlaanesh", "Тзинч": "hornsTzeentch", "Неделимый": "starChaos"
};
const NAME_ICONS = [
  [/Паладин Серых/i, "greyKnight"], [/Благословлённый/i, "saintBlood"],
  [/Караул[а]? Смерти/i, "deathwatch"], [/Виндикар/i, "vindicare"],
  [/Каллидус/i, "callidus"], [/Эверсор/i, "eversor"], [/Кулексус/i, "culexus"],
  [/Следопыт/i, "scope"], [/Атраментар|Контекар/i, "nlContekar"],
  [/Повелитель Когтя/i, "nightLords"], [/Крылатый Ужас/i, "nlRaptor"],
  [/Свежеватель/i, "nlFlayer"], [/Колдун Нострамо/i, "nlProphet"],
  [/Отряд Ужаса/i, "nlHunter"], [/Некрокузнец/i, "nlNecrosmith"],
  [/Инкуб/i, "incubus"], [/Терминатор/i, "cruxTerminatus"], [/Броненосец/i, "heavy"],
  [/Тёмный Апостол/i, "darkApostle"],
  [/Варп-Кузнец|Облитератор/i, "obliterator"], [/Мастер Казней/i, "axe"],
  [/Лорд-Дискордант/i, "haywire"], [/Ветеран Долгой Войны/i, "starChaos"],
  [/Проводник Кибермастифов/i, "cyberMastiff"], [/Загонщик/i, "cyberMastiff"],
  [/Чемпион|Крестоносец|Присягнувшие|Длань Архонта/i, "sword"],
  [/Капитан|Архонт|Монарх|Лесной Владыка/i, "crown"],
  [/Исповедник|Миссионер|Иерофант/i, "preacher"],
  [/Диалогус/i, "adept"], [/Имагифер/i, "banner"], [/Репентия|Целестинка/i, "sister"],
  [/Канонисса|Мистресса/i, "chaplain"], [/Инквизитор|Дознаватель/i, "inquisition"],
  [/Вольный Торговец|Холодн[а-яё]*\s+Торгов[а-яё]*|Хладн[а-яё]*\s+Торг[а-яё]*|Cold\s+Trader/i, "rogueTrader"], [/Барон Корсаров/i, "corsair"],
  [/Сенешаль|Феларх/i, "diplomat"],
  [/Мастер Оружия|Экзарх|Воин Троп|Танцор Войны|Воин Курноуса/i, "sword"],
  [/Пустотный Магистр/i, "void"], [/Примарис-Псайкер|Дикий Псайкер|Когнитэ/i, "sanctioned"],
  [/Мастер Хора/i, "librarian"], [/Астропат/i, "astropath"], [/Сестра Тишины/i, "null"],
  [/Магос|Архимагос|Электрожрец|Секутор|Лексмеханик|Когитор/i, "cog"],
  [/Кузнец Ваула|Мастер-Ремесленник/i, "artisan"], [/Ванус|Вененум/i, "eye"],
  [/Верипекс|Кастигатор|Проктор|Судья|Детектив|Маршал/i, "arbites"],
  [/Комиссар|Офицер/i, "commissar"], [/Буллгрин/i, "fist"],
  [/Щит-Капитан|Аллари/i, "custodes"],
  [/Высший Варлок/i, "warlock"], [/Высший Духовидец/i, "spirit"], [/Высший Провидец|Провидец Кости/i, "seer"],
  [/Путь Лидера/i, "eldarCrown"], [/Избранный Иши/i, "halo"], [/Принц Кхейна/i, "dragon"],
  [/Охотник Курноуса/i, "bow"], [/Странник Хоека/i, "dream"], [/Агент Кабала/i, "dagger"],
  [/Авангард|Клинковое Воинство/i, "ynnari"],
  [/Маргорах/i, "harlequinDeathJester"], [/Эсдаинн|Аребенниан/i, "harlequinShadowseer"],
  [/Арлекин|Дистаур|Атхистаур|Атхаир/i, "mask"],
  [/Сигиллитов/i, "librarian"], [/Шаман/i, "horns"],
  [/Ведьма|Суккуб|Медуза|Ламия/i, "druCrown"], [/Укротитель/i, "beast"],
  [/Гемункул|Избиратель Плоти|Скульптор Плоти|Мейстер/i, "alchemy"],
  [/Иерарх|Сибарит/i, "goblet"], [/Ночной Демон|Житель Бездны|Тенеткач/i, "shadow"],
  [/Скорбные Пасти/i, "wrack"], [/Бичеватель/i, "claws"], [/Моритат/i, "pistols"],
  [/Герольд/i, "banner"], [/Коготь Варпа/i, "claws"], [/Чернокнижник|Колдун Рубрики/i, "sorcery"],
  [/Король Червей|Чумной/i, "hornsNurgle"], [/Берсерк|Кузнец Крови|Виткис|Ревенант/i, "hornsKhorne"],
  [/Шумовой|Воин Ноты|Вампир/i, "hornsSlaanesh"], [/Ворон/i, "hornsTzeentch"],
  [/Тех-Ассасин/i, "cyber"], [/Малагра/i, "mutation"], [/Гладиатор/i, "arena"]
];

export function eliteIconKey(entry) {
  for (const [pattern, key] of NAME_ICONS) if (pattern.test(entry?.name || "")) return key;
  if (GOD_ICONS[entry?.god]) return GOD_ICONS[entry.god];
  if (GROUP_ICONS[entry?.group]) return GROUP_ICONS[entry.group];
  if (/Друкхари|Мандрагора|Развалина|Сслит/i.test(entry?.race || "")) return "drukhari";
  if (/Эльдар|Аэльдари|Экзодит/i.test(entry?.race || "")) return "eldar";
  if (/Космодесантник|Астартес/i.test(entry?.race || "")) return "astartes";
  return "aquila";
}

export function eliteSigil(entry, large = false) {
  const url = eliteEmblemUrl(entry);
  if (url) {
    return `<span class="ep-sigil has-img${large ? " large" : ""}" aria-hidden="true"><img class="ep-icon-img" src="${esc(url)}" alt="" loading="lazy" decoding="async"/></span>`;
  }
  const key = eliteIconKey(entry);
  return `<span class="ep-sigil${large ? " large" : ""}" aria-hidden="true">${chargenIcon(hasChargenIcon(key) ? key : "aquila", entry?.name || "Элитный архетип")}</span>`;
}

export function eliteSearchText(e) {
  return norm([e?.name, e?.race, e?.group, e?.god, e?.req, e?.freeTalents].filter(Boolean).join(" "));
}

export function eliteCard(record, current) {
  const { entry: e, index, state, reqRows = [] } = record;
  const isCur = current instanceof Set ? current.has(e.name)
    : Array.isArray(current) ? current.includes(e.name)
    : e.name === current;
  const checked = reqRows.filter(r => r.ok != null), okN = checked.filter(r => r.ok).length, bad = checked.length - okN;
  const status = isCur ? "Выбран" : state === "ready" ? "Доступен" : state === "blocked" ? `Не хватает: ${bad}` : "Другая раса";
  return `<button type="button" class="ep-item ${state}${isCur ? " on" : ""}" data-index="${index}" data-state="${state}" aria-pressed="false">
    ${eliteSigil(e)}
    <span class="ep-item-copy"><span class="ep-name">${esc(e.name)}</span><span class="ep-meta">${esc(e.group || e.race)}</span></span>
    <span class="ep-item-side"><b>${eliteCost(e) ? `${eliteCost(e)} xp` : "ГМ"}</b><small class="ep-state">${status}</small></span>
    ${checked.length ? `<span class="ep-prog" data-tooltip="Проверяемые требования: ${okN} из ${checked.length}"><i style="width:${Math.round(okN / checked.length * 100)}%"></i></span>` : ""}
  </button>`;
}

// Таланты элитных архетипов лежат либо в самой записи, либо в компендиуме
// (у Аэльдари — преимущественно в тематических папках библиотеки).
const TALENT_FOLDER_ALIAS = {
  "Атхистаур (Мимик)": ["Арлекины — Мимик"],
  "Атхаир (Мастер Труппы)": ["Арлекины — Мастер Труппы"],
  "Маргорах (Шут Смерти)": ["Арлекины — Шут Смерти"],
  "Эсдаинн (Теневидец)": ["Арлекины — Теневидец", "Арлекины — Теневой Провидец"],
  "Аребенниан (Солитер)": ["Арлекины — Солитер"],
  "Авангард Связанных Душами": ["Иннари — Авангард Связанных Душами"],
  "Клинковое Воинство": ["Иннари"],
  "Воин Троп": ["Экзодиты — Воин Троп"],
  "Танцор Войны": ["Экзодиты — Танцор Войны"],
  "Лесной Владыка": ["Экзодиты — Лесной Владыка"],
  "Воин Курноуса": ["Экзодиты — Воин Курноуса"]
};

function folderNameOf(doc, folderMap) {
  if (!doc?.folder) return "";
  if (typeof doc.folder === "object") return doc.folder.name || "";
  return folderMap?.get?.(doc.folder)?.name || (folderMap ? "" : doc.folder);
}

/** Предварительная индексация талантов компендиума (O(1) выборка при клике на архетип). */
export function indexEliteTalents(docs = [], folderMap = null) {
  const byFolder = new Map();
  const bySpec = new Map();
  const byName = new Map();
  const iter = docs && typeof docs.values === "function" && !Array.isArray(docs) ? docs.values() : (docs || []);
  for (const doc of iter) {
    const row = {
      doc,
      name: doc.name,
      tier: doc.system?.tier,
      req: doc.system?.requirement,
      god: doc.system?.god || "",
      aptitudes: Array.isArray(doc.system?.aptitudes) ? doc.system.aptitudes : [],
      text: doc.system?.benefit || doc.system?.description || ""
    };
    const key = nameKey(doc.name);
    if (!byName.has(key)) byName.set(key, doc);
    const spec = norm(doc.system?.specialization);
    if (spec.startsWith("элитный архетип:")) {
      let arr = bySpec.get(spec);
      if (!arr) { arr = []; bySpec.set(spec, arr); }
      arr.push(row);
    }
    const fname = folderNameOf(doc, folderMap);
    if (fname) {
      let arr = byFolder.get(fname);
      if (!arr) { arr = []; byFolder.set(fname, arr); }
      arr.push(row);
    }
  }
  return { _indexed: true, byFolder, bySpec, byName };
}

const ELITE_TALENT_INDEX_FIELDS = ["folder", "system.specialization", "system.tier", "system.requirement", "system.benefit", "system.description", "system.aptitudes", "system.god", "system.virtue", "system.alwaysHostile"];
const _talentLookupCache = new WeakMap();

export async function loadEliteTalentIndex() {
  const pack = globalThis.game?.packs?.get?.("warhammer-dbc.talents");
  if (!pack) return null;
  const entries = await packIndex(pack.collection || "warhammer-dbc.talents", ELITE_TALENT_INDEX_FIELDS);
  let index = _talentLookupCache.get(entries);
  if (!index) {
    index = indexEliteTalents(entries, pack.folders);
    _talentLookupCache.set(entries, index);
  }
  return index;
}

export function eliteTalentRows(entry, index) {
  if (!index) return [];
  const folders = [entry.name, ...(TALENT_FOLDER_ALIAS[entry.name] || [])];
  return [
    ...(index.bySpec.get(norm(`Элитный архетип: ${entry.name}`)) || []),
    ...folders.flatMap(f => index.byFolder.get(f) || [])
  ];
}

export function eliteTalents(entry, docsOrIndex = [], ownedNames = new Set()) {
  const rows = [];
  for (const raw of entry?.talents || []) {
    rows.push({
      name: raw[0], tier: raw[1], req: raw[2], text: raw[3],
      god: raw[4] || "", aptitudes: Array.isArray(raw[5]) ? raw[5] : []
    });
  }
  const index = docsOrIndex?._indexed ? docsOrIndex : indexEliteTalents(docsOrIndex);
  rows.push(...eliteTalentRows(entry, index));
  const unique = new Map();
  for (const row of rows) {
    const key = nameKey(row.name);
    if (!key || unique.has(key)) continue;
    unique.set(key, { ...row, owned: ownedNames.has(key) });
  }
  return [...unique.values()].sort((a, b) => (Number(a.tier) || 99) - (Number(b.tier) || 99) || String(a.name).localeCompare(String(b.name), "ru"));
}

const displayName = value => {
  const parts = String(value || "").split("/").map(x => x.trim()).filter(Boolean);
  return parts.length > 1 ? parts.at(-1) : parts[0];
};
const TRAIT_CH = { WS: "ws", BS: "bs", S: "s", T: "t", A: "ag", I: "int", P: "per", W: "wp", F: "fel", Inf: "inf" };
const TRAIT_ALIAS = { "Touched by the Fate": "Touched by the Fates" };
const localizeTrait = token => {
  const match = String(token).trim().match(/^(.*?)\s*(\([^)]*\))?$/);
  const base = (match?.[1] || token).trim(), suffix = match?.[2] ? ` ${match[2]}` : "";
  const un = base.match(/^Unnatural\s+(\S+)$/i);
  if (un && TRAIT_CH[un[1]]) return `Сверхъестественная характеристика (${CHARACTERISTICS[TRAIT_CH[un[1]]]?.label || un[1]})${suffix}`;
  return `${ruTraitEntry(TRAIT_ALIAS[base] || base)}${suffix}`;
};
const localizeTraits = raw => {
  const out = []; let depth = 0, current = "";
  for (const ch of String(raw || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(current); current = ""; } else current += ch;
  }
  if (current.trim()) out.push(current);
  return out.map(part => part.split(/\s+или\s+/i).map(localizeTrait).join(" или ")).join(", ");
};
const richText = value => esc(value).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
const reqState = row => row.ok === true ? "ok" : row.ok === false ? "bad" : "gm";
const reqLabel = row => row.ok === true ? "Есть" : row.ok === false ? "Нет" : "ГМ";

function mechanicCard(raw, kind, index, owned = false, ctx = {}) {
  const [name, text] = kind === "trait" ? raw : [raw.name, raw.text];
  const req = kind === "talent" ? raw.req : "";
  const tier = kind === "talent" ? raw.tier : null;
  const god = kind === "talent" ? (raw.god || "") : "";
  const apts = kind === "talent" && Array.isArray(raw.aptitudes) ? raw.aptitudes.filter(Boolean) : [];
  const aptLabels = apts.map(a => APTITUDES[a] || a);
  let metaHtml = "";
  let reqBlock = "";
  if (kind === "talent") {
    const chips = [];
    if (god) chips.push(`<span class="ep-tal-tag is-god">${esc(god)}</span>`);
    if (aptLabels.length) chips.push(`<span class="ep-tal-tag is-apt">${esc(aptLabels.join(", "))}</span>`);
    else chips.push(`<span class="ep-tal-tag is-apt">Нейтральный (Общая)</span>`);
    if (ctx.actor && tier) {
      const charApts = ctx.charApts || charAptitudeSet(ctx.actor.system?.aptitudes);
      const xp = specialTalentCostXP(ctx.actor, name, raw) ?? talentCostXP(tier, apts, charApts, virtueCatForItem(ctx.actor, god), ctx.actor, god, { name, alwaysHostile: !!raw?.alwaysHostile });
      chips.push(`<span class="ep-tal-tag is-xp">${xp} XP</span>`);
    }
    if (chips.length) metaHtml = `<span class="ep-tal-meta">${chips.join("")}</span>`;
    if (req) {
      const rows = ctx.actor ? talentReqRows({ requirement: req }, ctx.actor, ctx.reqOpts) : [];
      if (rows.length) {
        reqBlock = `<div class="ep-talent-req"><b>Требования</b><div class="ep-req-inline">${rows.map(r => {
          const st = reqState(r);
          const mark = r.ok === true ? "✓" : r.ok === false ? "✗" : "◆";
          return `<span class="ep-req-pill ${st}">${mark} ${esc(r.text)}${r.have ? ` <em>(${esc(r.have)})</em>` : ""}</span>`;
        }).join("")}</div></div>`;
      } else {
        reqBlock = `<div class="ep-talent-req"><b>Требования</b>${richText(req)}</div>`;
      }
    }
  }
  return `<details class="ep-mechanic ${kind}"${kind === "trait" && index === 0 ? " open" : ""}>
    <summary><span class="ep-mechanic-mark">${kind === "trait" ? "◆" : `T${esc(tier || "—")}`}</span><span class="ep-mechanic-title">${esc(displayName(name))}</span>${metaHtml}${owned ? '<em class="ep-owned">Изучено</em>' : ""}<span class="ep-disclosure">+</span></summary>
    <div class="ep-mechanic-body">${reqBlock}<div class="ep-rule-text">${richText(text || "Описание находится в библиотеке.")}</div></div>
  </details>`;
}

function section(title, count, body, cls = "") {
  return `<section class="ep-section ${cls}"><header class="ep-section-head"><h3>${esc(title)}</h3>${count != null ? `<span>${esc(count)}</span>` : ""}</header>${body}</section>`;
}

export function eliteDossier(record, talents = [], actor = null, reqOpts = {}) {
  const { entry: e, reqRows = [], state } = record;
  const current = !!record.current;
  const bonuses = eliteCharParts(e.charBonus);
  const failed = reqRows.filter(r => r.ok === false).length;
  const unknown = reqRows.filter(r => r.ok == null).length;
  const stateLabel = current ? "Текущий архетип" : state === "rest" ? "Не подходит расе" : failed ? `Не выполнено: ${failed}` : "Доступен к Становлению";
  const stateCls = current ? "current" : state === "rest" || failed ? "bad" : "ok";
  const cost = eliteCost(e);
  const statusNote = state === "rest" ? "Раса персонажа не соответствует записи. Изменение возможно только по решению ГМ."
    : failed ? "Часть автоматически проверяемых условий не выполнена. ГМ может разрешить Становление."
    : unknown ? "Проверяемые условия выполнены; нарративные условия подтверждает ГМ."
    : "Все автоматически проверяемые условия выполнены.";

  const requirements = reqRows.length ? `<div class="ep-req-list">${reqRows.map(row => `<div class="ep-req-row ${reqState(row)}">
      <span class="ep-req-status">${reqLabel(row)}</span><span class="ep-req-text">${richText(row.text)}</span>${row.have ? `<span class="ep-req-have">${esc(row.have)}</span>` : ""}
    </div>`).join("")}</div><div class="ep-req-legend">Есть / нет — автопроверка · ГМ — нарративное или особое условие</div>` : '<p class="ep-empty">Особых требований не указано.</p>';

  const gifts = [];
  if (e.charBonus) gifts.push(`<div class="ep-gift ep-gift-wide"><b>Характеристики и ресурсы</b><div class="ep-bonus-chips">${bonuses.length ? bonuses.map(p => `<span>${esc(p.label)}</span>`).join("") : `<span>${richText(e.charBonus)}</span>`}</div></div>`);
  if (e.freeSkills) gifts.push(`<div class="ep-gift ep-gift-wide"><b>Стартовые навыки</b><p>${richText(e.freeSkills)}</p></div>`);
  if (e.freeTalents) gifts.push(`<div class="ep-gift"><b>Стартовые таланты</b><p>${richText(ruTalentString(e.freeTalents))}</p></div>`);
  if (e.freeTraits) gifts.push(`<div class="ep-gift"><b>Стартовые трейты</b><p>${richText(localizeTraits(e.freeTraits))}</p></div>`);
  if (e.freePowers) gifts.push(`<div class="ep-gift ep-gift-wide"><b>Стартовые силы</b><p>${richText(e.freePowers)}</p></div>`);
  if (e.costOfPath) gifts.push(`<div class="ep-gift ep-gift-wide"><b>Цена пути / Ограничения</b><p>${richText(e.costOfPath)}</p></div>`);
  if (e.gear) gifts.push(`<div class="ep-gift ep-gift-wide"><b>Снаряжение и имущество</b><p>${richText(ruGearString(e.gear))}</p><small>Выдаётся только при старте с архетипом; в кампании выдаётся фракцией при Становлении.</small></div>`);

  const traits = e.traits || [];
  const tiers = [...new Set(talents.map(t => Number(t.tier) || 0))].sort((a, b) => a - b);
  const cardCtx = actor ? { actor, charApts: charAptitudeSet(actor.system?.aptitudes), reqOpts } : {};
  const development = talents.length ? `<div class="ep-development">${tiers.map(tier => {
    const rows = talents.filter(t => (Number(t.tier) || 0) === tier);
    return `<div class="ep-tier"><div class="ep-tier-head"><span>${tier ? `Уровень ${tier}` : "Дополнительные таланты"}</span><b>${rows.length}</b></div>${rows.map((t, i) => mechanicCard(t, "talent", i, t.owned, cardCtx)).join("")}</div>`;
  }).join("")}</div>` : '<p class="ep-empty">Отдельный список дополнительных талантов для этого архетипа не задан.</p>';

  const story = [
    e.lore ? `<div class="ep-story-block"><b>Лор архетипа</b><p>${richText(e.lore)}</p></div>` : "",
    e.become ? `<div class="ep-story-block"><b>Как начать этот путь</b><p>${richText(e.become)}</p></div>` : "",
    e.note ? `<div class="ep-story-block"><b>Особые условия</b><p>${richText(e.note)}</p></div>` : ""
  ].filter(Boolean).join("");

  const art = archetypeArtKey({ name: e.name, group: e.group, race: e.race });
  const emblemArt = !art ? eliteEmblemUrl(e) : "";
  const headStyle = art
    ? artFrame(art, { w: 850, h: 170 })
    : emblemArt
      ? `--art:url('${emblemArt}');--art-size:auto 135%;--art-pos:88% 50%`
      : "";
  const missing = reqRows.filter(r => r.ok === false);
  return `<div class="ep-dossier-head ${art ? "has-art" : emblemArt ? "has-art is-emblem-art" : ""}" ${headStyle ? `style="${headStyle}"` : ""}>${headStyle ? `<div class="ep-art-shade"></div>` : ""}
      <div class="ep-watermark">${eliteSigil(e, true)}</div>
      <div class="ep-title-sigil">${eliteSigil(e, true)}</div>
      <div class="ep-title-copy"><div class="ep-kicker">DOSSIER // ARCHETYPUS ELITE</div><h2>${esc(e.name)}</h2><div class="ep-title-meta"><span>${esc(e.group || "Элитный архетип")}</span><span>${esc(e.race || "Любая раса")}</span>${e.god ? `<span>${esc(e.god)}</span>` : ""}</div></div>
      <div class="ep-price"><small>Базовая цена</small><b>${cost || "—"}</b><span>${cost ? "XP" : "по решению ГМ"}</span></div>
    </div>
    <div class="ep-dossier-scroll">
      <div class="ep-status ${stateCls}"><span class="ep-status-seal"><i>${stateCls === "ok" || stateCls === "current" ? "◆" : "!"}</i></span><div><b>${esc(stateLabel)}</b><p>${esc(statusNote)}</p>
        ${missing.length ? `<div class="ep-missing">${missing.map(r => `<span><b>${esc(r.text)}</b>${r.have ? `<em>сейчас: ${esc(r.have)}</em>` : ""}</span>`).join("")}</div>` : ""}</div></div>
      ${section("Требования и соответствие", reqRows.length || null, requirements, "ep-requirements")}
      ${gifts.length ? section("Дары при Становлении", null, `<div class="ep-gifts">${gifts.join("")}</div>`) : ""}
      ${traits.length ? section("Особые механики", traits.length, `<div class="ep-mechanics">${traits.map((t, i) => mechanicCard(t, "trait", i)).join("")}</div>`) : ""}
      ${section("Развитие архетипа", talents.length || null, development, "ep-development-section")}
      ${story ? section("Путь и предназначение", null, `<div class="ep-story">${story}</div>`) : ""}
    </div>
    <div class="ep-actions"><div class="ep-action-note"><b>${current ? "Повторное Становление" : "Следующий шаг"}</b><span>${current ? "Позволяет пересмотреть выборы и преимущества." : "Откроются выборы, подтверждение цены и выдача преимуществ."}</span></div><button type="button" class="ep-become" data-index="${record.index}"><span>Начать Становление</span><b>◆</b></button></div>`;
}
