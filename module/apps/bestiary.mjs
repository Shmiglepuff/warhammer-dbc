// Кузница Бестиария — каталог и генератор противников для ГМ.
// Ничего не добавляет в мир до явной команды; созданные актёры остаются обычными
// документами character со всеми штатными листами, предметами и механиками DBC.
//
// Раскладка каталога: слева — поиск, источник, угроза и дерево «фракция → происхождение»
// со счётчиками; в середине — компактный список; справа — карточка противника
// (оружие и броня с профилем из компендиумов, черты и таланты чипами с подсказкой)
// и панель создания: угроза I–VI кнопками, количество, имя, разброс.
import { forgeCatalog, FORGE_THREATS, forgeOrigins, forgeRoles } from "../constants/bestiary-forge.mjs";
import { generateBestiary, generateSquad, SQUAD_PRESETS, scaleBestiaryRecord, createBestiaryActor, createBestiaryHorde, estimateRecordSoak, resolveKitPreview, syncExistingBestiaryArt, defaultSceneCenter } from "./bestiary-engine.mjs";
import { shipForgeView, sfDefaults, sfRollPlan, sfCreate, loadShipLib } from "./ship-forge.mjs";
import { esc } from "../helpers/html.mjs";
import { WhDialog as Dialog } from "../helpers/dialog.mjs";
const NS = "warhammer-dbc";
const LIST_STEP = 150;
const roman = value => ["0", "I", "II", "III", "IV", "V", "VI"][Number(value)] || "I";
const number = value => Number(value) || 0;
const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11) ? one : ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) ? few : many;
const CHARS = [
  ["ws", "WS", "Мастерство"], ["bs", "BS", "Меткость"], ["s", "S", "Сила"], ["t", "T", "Стойкость"], ["ag", "A", "Ловкость"],
  ["int", "I", "Интеллект"], ["per", "P", "Восприятие"], ["wp", "W", "Воля"], ["fel", "F", "Общительность"], ["inf", "Inf", "Влияние"]
];
const THREAT_SHORT = { 1: "Мелкая", 2: "Рядовая", 3: "Обученная", 4: "Элитная", 5: "Мастерская", 6: "Легендарная" };

let CATALOG;
let dialog = null;
let root = null;
let state = null;
let kitToken = 0;
let busyToken = 0;
let searchTimer = null;

function initialState(options = {}) {
  return {
    tab: options.tab || "catalog", query: "", faction: "", origin: "", role: "", threat: 0, source: "forge",
    limit: LIST_STEP, openFactions: new Set(), selectedId: "marine:loyal:line", variants: {},
    detailThreat: 0, detailName: "", count: 1, variance: true, busy: false, kit: null,
    generated: [], sf: sfDefaults(),
    gen: { faction: "", origin: "", role: "", threat: 0, count: 4, name: "", seed: "", variance: true, placeToken: false, preset: "squad" }
  };
}
function catalog() { return CATALOG ||= forgeCatalog(); }
/** Каталог для просмотра: варианты одного шаблона (роль × подфракция) сведены в одну запись. */
let BROWSE;
function browse() {
  if (BROWSE) return BROWSE;
  const out = [], byTemplate = new Map();
  for (const entry of catalog()) {
    if (!entry.templateId) { out.push(entry); continue; }
    let t = byTemplate.get(entry.templateId);
    if (!t) {
      t = { id: entry.templateId, template: true, name: entry.templateName, faction: entry.faction, subfaction: entry.family,
        role: entry.role, threat: entry.threat, forge: true, img: entry.img, tokenImg: entry.tokenImg, thumbImg: entry.thumbImg, variants: [] };
      byTemplate.set(entry.templateId, t);
      out.push(t);
    }
    t.variants.push(entry);
  }
  for (const t of byTemplate.values())
    t.search = `${t.name} ${t.faction} ${t.subfaction} ${t.role} ${t.variants.map(v => `${v.variantLabel} ${v.variantGroup}`).join(" ")}`.toLowerCase();
  return BROWSE = out;
}
function byId(id) { return browse().find(entry => entry.id === id) || catalog().find(entry => entry.id === id) || browse().find(entry => entry.forge) || browse()[0]; }
/** Выбранный вариант шаблона (или сама запись, если это не шаблон). */
function variantOf(entry) {
  if (!entry?.template) return entry;
  return entry.variants.find(v => v.id === state.variants[entry.id]) || entry.variants[0];
}
function options(values, current, empty = "") {
  return `${empty ? `<option value="">${esc(empty)}</option>` : ""}${values.map(value => {
    const v = typeof value === "object" ? value.value : value;
    const label = typeof value === "object" ? value.label : value;
    return `<option value="${esc(v)}" ${String(v) === String(current) ? "selected" : ""}>${esc(label)}</option>`;
  }).join("")}`;
}
function threatOptions(current, any = false) {
  return options(FORGE_THREATS.map(t => ({ value: t.value, label: t.label })), current, any ? "Любая угроза" : "");
}
function sourceMatch(entry) { return state.source === "all" || (state.source === "classic" ? entry.classic : entry.forge); }
function queryMatch(entry, query) {
  return !query || entry.search?.includes(query) || `${entry.name} ${entry.faction} ${entry.subfaction} ${entry.role}`.toLowerCase().includes(query);
}
/** Всё, что проходит источник, угрозу, роль и поиск — основа для счётчиков дерева. */
function baseFiltered() {
  const query = state.query.trim().toLowerCase();
  return browse().filter(entry => sourceMatch(entry)
    && (!state.threat || entry.threat === state.threat)
    && (!state.role || entry.role === state.role)
    && queryMatch(entry, query));
}
function filteredCatalog() {
  return baseFiltered().filter(entry => (!state.faction || entry.faction === state.faction) && (!state.origin || entry.subfaction === state.origin));
}
function selectedEntry() { return byId(state.selectedId); }
function selectedBase() { return variantOf(selectedEntry()); }
function selectedRecord() {
  const record = selectedBase();
  return scaleBestiaryRecord(record, { threat: state.detailThreat || record.threat, name: state.detailName, variance: false });
}
/** «Тактический десантник · Тёмные Ангелы» внутри группы «Тёмные Ангелы» → «Тактический десантник». */
function shortName(entry) {
  const sub = entry.subfaction;
  return sub && entry.name.endsWith(` · ${sub}`) ? entry.name.slice(0, -(sub.length + 3)) : entry.name;
}

// ── Шапка ───────────────────────────────────────────────────────────────────
function header() {
  const forge = catalog().filter(entry => entry.forge).length;
  return `<header class="bf-header">
    <div class="bf-brand"><span class="bf-brand-sigil"><i class="fa-solid fa-skull"></i></span>
      <div><div class="bf-kicker">IMPERIAL THREAT ANALYSIS ENGINE</div><h2>Кузница Бестиария</h2></div>
    </div>
    <nav class="bf-tabs" aria-label="Режим работы">
      <button type="button" data-action="tab" data-tab="catalog" class="${state.tab === "catalog" ? "active" : ""}"><i class="fa-solid fa-book-skull"></i> Каталог</button>
      <button type="button" data-action="tab" data-tab="generator" class="${state.tab === "generator" ? "active" : ""}"><i class="fa-solid fa-dice-d20"></i> Генератор отряда</button>
      <button type="button" data-action="tab" data-tab="ships" class="${state.tab === "ships" ? "active" : ""}"><i class="wh-gi gi-anchor"></i> Верфь</button>
    </nav>
    <div class="bf-total">
      <b>${browse().length.toLocaleString("ru")}</b>
      <span>профилей · ${forge.toLocaleString("ru")} вариантов</span>
      ${game.user?.isGM ? `<button type="button" class="bf-sync-btn" data-action="sync-art" data-tooltip="Назначить новые портреты и круглые токены существующим NPC в компендиуме и мире"><i class="fa-solid fa-wand-magic-sparkles"></i> Обновить токены</button>` : ""}
    </div>
  </header>`;
}

// ── Левая колонка: фильтры и дерево ───────────────────────────────────────────
function seg(name, value, label, current) {
  return `<button type="button" data-action="${esc(name)}" data-value="${esc(value)}" class="${String(value) === String(current) ? "on" : ""}">${esc(label)}</button>`;
}
function treeHtml() {
  const base = baseFiltered();
  const byFaction = new Map();
  for (const entry of base) {
    const f = byFaction.get(entry.faction) || { count: 0, origins: new Map() };
    f.count++;
    if (entry.subfaction) f.origins.set(entry.subfaction, (f.origins.get(entry.subfaction) || 0) + 1);
    byFaction.set(entry.faction, f);
  }
  const factions = [...byFaction.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru"));
  const searching = !!state.query.trim();
  return `<div class="bf-tree">
    <button type="button" class="bf-node all ${!state.faction ? "on" : ""}" data-action="faction" data-value=""><span>Все фракции</span><em>${base.length.toLocaleString("ru")}</em></button>
    ${factions.map(([name, f]) => {
      // Раскрытие — только по переключателю (выбор фракции его включает, стрелка и повторный клик — выключают).
      const open = searching || state.openFactions.has(name);
      const origins = [...f.origins.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru"));
      return `<div class="bf-branch ${open ? "open" : ""}">
        <button type="button" class="bf-node ${state.faction === name && !state.origin ? "on" : ""}" data-action="faction" data-value="${esc(name)}">
          ${origins.length > 1 ? `<i class="bf-fold fa-solid fa-chevron-right" data-action="fold" data-value="${esc(name)}"></i>` : `<i class="bf-fold empty"></i>`}
          <span>${esc(name)}</span><em>${f.count}</em></button>
        ${open && origins.length > 1 ? `<div class="bf-leaves">${origins.map(([o, n]) =>
          `<button type="button" class="bf-node leaf ${state.faction === name && state.origin === o ? "on" : ""}" data-action="origin" data-faction="${esc(name)}" data-value="${esc(o)}"><span>${esc(o)}</span><em>${n}</em></button>`).join("")}</div>` : ""}
      </div>`;
    }).join("")}
  </div>`;
}
function sidebarHtml() {
  const roles = [...new Set(browse().filter(e => sourceMatch(e) && (!state.faction || e.faction === state.faction)).map(e => e.role).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
  return `<div class="bf-filters">
      <label class="bf-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-filter="query" value="${esc(state.query)}" placeholder="Имя, орден, роль…" autocomplete="off"></label>
      <div class="bf-seg" role="group" aria-label="Источник">${seg("source", "forge", "Кузница", state.source)}${seg("source", "classic", "Классика", state.source)}${seg("source", "all", "Все", state.source)}</div>
      <div class="bf-seg threat" role="group" aria-label="Угроза">${seg("threat", 0, "Все", state.threat)}${[1, 2, 3, 4, 5, 6].map(t => seg("threat", t, roman(t), state.threat).replace("<button", `<button data-tooltip="${t}: ${THREAT_SHORT[t]} угроза"`)).join("")}</div>
      <select class="bf-role-filter" data-filter="role" aria-label="Фильтр по роли">${options(roles, state.role, "Все боевые роли")}</select>
    </div>
    ${treeHtml()}
    ${(state.query || state.faction || state.role || state.threat || state.source !== "forge") ? `<button type="button" class="bf-clear" data-action="clear"><i class="fa-solid fa-eraser"></i> Сбросить фильтры</button>` : ""}`;
}

// ── Средняя колонка: список ───────────────────────────────────────────────────
function rowHtml(entry, grouped) {
  const tok = entry.thumbImg || entry.tokenImg || entry.img || "";
  return `<button type="button" class="bf-row ${entry.id === state.selectedId ? "selected" : ""}" data-action="select" data-id="${esc(entry.id)}">
    ${tok ? `<img class="bf-row-tok" src="${esc(tok)}" width="28" height="28" alt="" loading="lazy" decoding="async">` : ""}
    <span class="bf-threat t${entry.threat}" data-tooltip="Угроза ${roman(entry.threat)} · ${THREAT_SHORT[entry.threat] || ""}">${roman(entry.threat)}</span>
    <span class="bf-row-main"><b>${esc(entry.template ? entry.name : grouped ? shortName(entry) : entry.name)}</b><small>${esc(entry.template
      ? `${entry.role} · ${entry.variants.length} ${plural(entry.variants.length, "подфракция", "подфракции", "подфракций")}`
      : grouped ? entry.role : `${entry.subfaction || entry.faction} · ${entry.role}`)}</small></span>
    ${entry.classic ? `<span class="bf-classic">кл.</span>` : ""}
  </button>`;
}
function listHtml() {
  const filtered = filteredCatalog();
  const shown = filtered.slice(0, state.limit);
  // Группировка по происхождению, когда фракция выбрана, а происхождение — нет.
  let body;
  if (state.faction && !state.origin) {
    const groups = new Map();
    for (const entry of shown) {
      const key = entry.subfaction || "Без происхождения";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    }
    body = [...groups.entries()].map(([g, list]) => `<div class="bf-group"><div class="bf-group-head">${esc(g)} <em>${list.length}</em></div>${list.map(e => rowHtml(e, true)).join("")}</div>`).join("");
  } else body = shown.map(e => rowHtml(e, !!state.origin)).join("");
  const more = filtered.length - shown.length;
  return `<div class="bf-list-meta"><span>${state.origin ? esc(state.origin) : state.faction ? esc(state.faction) : "Все фракции"}</span><b>${filtered.length.toLocaleString("ru")}</b></div>
    <div class="bf-list">${body || `<div class="bf-empty"><i class="fa-solid fa-magnifying-glass"></i><b>Ничего не найдено</b><span>Смягчите фильтры или измените запрос.</span></div>`}
      ${more > 0 ? `<button type="button" class="bf-more" data-action="more">Показать ещё ${Math.min(LIST_STEP, more)} из ${more.toLocaleString("ru")}</button>` : ""}
    </div>`;
}

// ── Правая колонка: карточка ──────────────────────────────────────────────────
function resources(record) {
  const s = record.system || {};
  const values = [];
  if (s.isPsyker) values.push(["PR", s.psyker?.currentRating || s.psyker?.rating || 0]);
  if (s.isTechpriest) values.push(["Когниция / Энергия", `${s.cognition?.max || 0} / ${s.energy?.max || 0}`]);
  if (s.navigatorHouse) values.push(["Дом", s.navigatorHouse]);
  if (s.geneSeed?.legion) values.push(["Геносемя", `${s.geneSeed.legion}${s.geneSeed.chapter ? ` · ${s.geneSeed.chapter}` : ""}`]);
  return values;
}
function notesHtml(record) {
  const notes = String(record.system?.notes || "");
  if (!notes) return "";
  return record.forge ? esc(notes).replace(/\n+/g, "<br>") : notes;
}
const AP_ZONES = [["head", "Г"], ["body", "Т"], ["rightArm", "ПР"], ["leftArm", "ЛР"], ["rightLeg", "ПН"], ["leftLeg", "ЛН"]];
function weaponTable(rows) {
  if (!rows.length) return "";
  return `<table class="bf-weapons"><thead><tr><th>Оружие</th><th>Дальн.</th><th>RoF</th><th>Урон</th><th>Pen</th><th>Особое</th></tr></thead><tbody>${rows.map(r => {
    const s = r.sys;
    const rof = s.weaponClass === "melee" || !s.range ? "—" : `${s.rof_single ? "S" : "–"}/${s.rof_semi || "–"}/${s.rof_full || "–"}`;
    const special = String(s.special || "").replace(/^Моды:[^.]*\.?\s*/, "");
    return `<tr class="${r.missing ? "missing" : ""}"><td><b>${esc(r.name)}</b>${r.equipped === false ? `<small> · в запасе</small>` : ""}</td>
      <td>${s.weaponClass === "melee" ? "ближн." : s.range ? `${s.range} м` : "—"}</td><td>${rof}</td>
      <td>${esc(s.damage || "—")}</td><td>${s.penetration ?? "—"}</td><td class="bf-wsp" data-tooltip="${esc(special)}">${esc(special) || "—"}</td></tr>`;
  }).join("")}</tbody></table>`;
}
function armourRows(rows) {
  return rows.map(r => {
    const s = r.sys;
    const zones = AP_ZONES.map(([k]) => number(s[k]));
    const same = zones.every(v => v === zones[0]);
    const ap = same ? `AP ${zones[0]}` : AP_ZONES.map(([k, l], i) => `${l} ${zones[i]}`).join(" · ");
    return `<div class="bf-armour"><b>${esc(r.name)}</b><span>${r.missing ? "не найдено в компендиуме" : ap}</span></div>`;
  }).join("");
}
function chips(rows, cls) {
  return rows.map(r => `<span class="bf-chip ${cls} ${r.missing ? "missing" : ""}" data-tooltip="${esc(String(r.text || "").slice(0, 600))}">${esc(r.name)}</span>`).join("");
}
const DAEMON_GOD_RU = { khorne: "Кхорн", nurgle: "Нургл", tzeentch: "Тзинч", slaanesh: "Слаанеш", undivided: "Неделимый" };
const DAEMON_RANK_RU = { minor: "Мелкий демон", lesserNoPatron: "Низший демон", lesser: "Низший демон", beast: "Демонический зверь", exalted: "Возвышенный", greaterBeast: "Высший зверь", herald: "Герольд", greater: "Высший Демон", prince: "Демон-Принц" };
function shieldRows(rows) {
  return rows.map(r => {
    const s = r.sys || {};
    const rat = s.isSpecialRating ? "Особое" : `${s.ratingMin || 1}–${s.ratingMax || 0}`;
    const nat = s.shieldNature === "warp" ? "Варп" : "Техно";
    return `<div class="bf-armour bf-shield"><b>${esc(r.name)}</b><span>${r.missing ? "не найдено в компендиуме" : `Щит ${rat} · ${nat}`}</span></div>`;
  }).join("");
}
function kitHtml() {
  const kit = state.kit;
  if (!kit) return `<div class="bf-kit-loading"><i class="fa-solid fa-gear fa-spin"></i> Сверяю комплект с компендиумами…</div>`;
  const of = (...types) => kit.filter(r => types.includes(r.type));
  const weapons = of("weapon"), armour = of("armor"), shields = of("forcefield");
  const powers = of("psychicPower", "techPower", "navigatorPower");
  const traits = of("trait"), talents = of("talent");
  const diseases = of("disease");
  const other = kit.filter(r => !["weapon", "armor", "forcefield", "psychicPower", "techPower", "navigatorPower", "trait", "talent", "disease"].includes(r.type));
  const missing = kit.filter(r => r.missing).length;
  return `${weapons.length ? `<section class="bf-section"><h4>Вооружение</h4>${weaponTable(weapons)}</section>` : ""}
    ${(armour.length || shields.length) ? `<section class="bf-section"><h4>Броня и Щиты</h4>${armourRows(armour)}${shieldRows(shields)}</section>` : ""}
    ${powers.length ? `<section class="bf-section"><h4>Психосилы и Силы</h4><div class="bf-chips">${chips(powers, "psy")}</div></section>` : ""}
    ${traits.length ? `<section class="bf-section"><h4>Черты <small>наведите — правило</small></h4><div class="bf-chips">${chips(traits, "trait")}</div></section>` : ""}
    ${talents.length ? `<section class="bf-section"><h4>Таланты и особые способности</h4><div class="bf-chips">${chips(talents, "talent")}</div></section>` : ""}
    ${diseases.length ? `<section class="bf-section"><h4>Болезни и Зараза</h4><div class="bf-chips">${chips(diseases, "disease")}</div></section>` : ""}
    ${other.length ? `<section class="bf-section"><h4>Снаряжение и прочее</h4><div class="bf-chips">${chips(other, "other")}</div></section>` : ""}
    ${missing ? `<div class="bf-warn"><i class="fa-solid fa-triangle-exclamation"></i> Не найдено в компендиумах: ${missing}. Такие предметы не попадут на лист.</div>` : ""}`;
}
function detailHtml() {
  const record = selectedRecord();
  const s = record.system || {};
  const chars = CHARS.map(([key, short, label]) => {
    const value = number(s.characteristics?.[key]?.base ?? s.characteristics?.[key]?.total);
    return `<div class="bf-char" data-tooltip="${esc(label)} · бонус ${Math.floor(value / 10)}"><span>${short}</span><b>${value}</b></div>`;
  }).join("");
  const soak = estimateRecordSoak(record, state.kit);
  const vitals = [["Раны", number(s.wounds?.max)], ["Погл.", `${soak.total} (${soak.tb}+${soak.ap})`], ["Размер", number(s.size)]];
  if (number(s.fate?.max)) vitals.push(["Судьба", number(s.fate.max)]);
  if (number(s.corruption?.value)) vitals.push(["Порча", number(s.corruption.value)]);
  if (record.type === "daemon" && s.instabilityRating) vitals.push(["Нестаб.", s.instabilityRating]);
  vitals.push(...resources(record));
  const typeTag = record.type === "daemon"
    ? `<span class="bf-type-tag daemon">Демон · ${esc(DAEMON_GOD_RU[s.allegiance] || "Варп")}${DAEMON_RANK_RU[s.rank] ? ` · ${esc(DAEMON_RANK_RU[s.rank])}` : ""}</span>`
    : record.type === "demonPrince"
      ? `<span class="bf-type-tag prince">Демон-Принц · ${esc(DAEMON_GOD_RU[s.allegiance] || "Неделимый")}</span>`
      : "";
  const notes = notesHtml(record);
  const portrait = record.img || "";
  const tokenImg = record.tokenImg || record.prototypeToken?.texture?.src || portrait;
  return `<div class="bf-detail-scroll">
    <div class="bf-detail-hero">
      ${portrait ? `<div class="bf-detail-art">
        <img class="bf-detail-portrait" src="${esc(portrait)}" alt="${esc(record.name)}">
        ${tokenImg && tokenImg !== portrait ? `<img class="bf-detail-tok" src="${esc(tokenImg)}" alt="Токен" data-tooltip="Вид круглого токена на карте">` : ""}
      </div>` : ""}
      <div class="bf-detail-head">
        <div class="bf-detail-kicker">${esc(record.faction)}${record.subfaction ? ` <span>/</span> ${esc(record.subfaction)}` : ""}</div>
        <h3>${esc(record.name)}</h3>
        <div class="bf-detail-tags"><span class="bf-threat-large t${record.threat}">Угроза ${roman(record.threat)} · ${THREAT_SHORT[record.threat] || ""}</span>${typeTag}<span>${esc(record.role)}</span>${record.classic && !record.forge ? `<span>Классический бестиарий</span>` : ""}</div>
      </div>
    </div>
    ${variantPicker()}
    <div class="bf-vitals">${vitals.map(([l, v]) => `<div><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join("")}</div>
    <div class="bf-chars">${chars}</div>
    <div class="bf-kit">${kitHtml()}</div>
    ${notes ? `<section class="bf-section"><h4>Тактика</h4><div class="bf-notes">${notes}</div></section>` : ""}
  </div>
  ${createBar()}`;
}
function variantPicker() {
  const entry = selectedEntry();
  if (!entry?.template) return "";
  const cur = variantOf(entry);
  const groups = new Map();
  for (const v of entry.variants) {
    const g = v.variantGroup || "";
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(v);
  }
  const opts = [...groups.entries()].map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(v =>
    `<option value="${esc(v.id)}" ${v.id === cur.id ? "selected" : ""}>${esc(v.variantLabel)}</option>`).join("")}</optgroup>`).join("");
  return `<label class="bf-variant"><span><i class="fa-solid fa-flag"></i> Подфракция</span><select data-variant>${opts}</select>
    <small>Определяет культуру, геносемя и модификаторы. Всего: ${entry.variants.length}.</small></label>`;
}
function createBar() {
  const base = selectedBase();
  const cur = state.detailThreat || base.threat;
  return `<footer class="bf-create-panel">
    <div class="bf-cp-row">
      <div class="bf-cp-field"><span>Угроза</span><div class="bf-seg threat">${[1, 2, 3, 4, 5, 6].map(t =>
        `<button type="button" data-action="detail-threat" data-value="${t}" class="${t === cur ? "on" : ""} ${t === base.threat ? "native" : ""}" data-tooltip="${THREAT_SHORT[t]} угроза${t === base.threat ? " · исходная профиля" : ""}">${roman(t)}</button>`).join("")}</div></div>
      <div class="bf-cp-field count"><span>Кол-во</span><div class="bf-stepper"><button type="button" data-action="count" data-delta="-1">−</button><input type="number" min="1" max="20" data-count value="${state.count}"><button type="button" data-action="count" data-delta="1">+</button></div></div>
      <label class="bf-cp-field name"><span>Имя актёра</span><input type="text" data-detail-name value="${esc(state.detailName || base.name)}" placeholder="Имя противника"></label>
    </div>
    <div class="bf-cp-row">
      <label class="bf-check" data-tooltip="Каждая копия получает разброс характеристик ±2"><input type="checkbox" data-variance ${state.variance ? "checked" : ""}> разброс у копий</label>
      <div class="bf-create-actions">
        ${base.threat <= 4 && base.type !== "demonPrince" && number(base.system?.size) <= 1 ? `<button type="button" data-action="create-horde" data-tooltip="Создать единого актёра Орды (Магнитуда 30) на базе этого профиля"><i class="fa-solid fa-people-group"></i> Ордой</button>` : ""}
        <button type="button" class="bf-primary" data-action="create"><i class="fa-solid fa-user-plus"></i> Создать${state.count > 1 ? ` ×${state.count}` : ""}</button>
        <button type="button" data-action="create-place" data-tooltip="Создать и поставить токены в центр текущей сцены"><i class="fa-solid fa-location-dot"></i> На сцену${state.count > 1 ? ` ×${state.count}` : ""}</button>
      </div>
    </div>
  </footer>`;
}
function catalogView() {
  return `<div class="bf-catalog">
    <aside class="bf-side">${sidebarHtml()}</aside>
    <section class="bf-browser">${listHtml()}</section>
    <section class="bf-detail">${detailHtml()}</section>
  </div>`;
}

// ── Генератор ─────────────────────────────────────────────────────────────────
function previewHtml() {
  if (!state.generated.length) return `<div class="bf-preview-empty"><i class="fa-solid fa-dice"></i><b>Здесь появится отряд</b><span>Настройте параметры слева и нажмите «Бросить состав».</span></div>`;
  return `<div class="bf-preview-summary"><b>${state.generated.length} ${plural(state.generated.length, "противник", "противника", "противников")}</b><span>Тот же seed повторит тот же состав.</span></div>
    <div class="bf-preview-grid">${state.generated.map((record, index) => `<article class="bf-preview-card">
      <div class="bf-preview-top"><span>${String(index + 1).padStart(2, "0")}</span><b class="t${record.threat}">Угроза ${roman(record.threat)}</b></div>
      <h4>${esc(record.name)}</h4><p>${esc(record.subfaction)} · ${esc(record.role)}</p>
      <div><span>Раны <b>${number(record.system?.wounds?.max)}</b></span><span>WS <b>${number(record.system?.characteristics?.ws?.base)}</b></span><span>BS <b>${number(record.system?.characteristics?.bs?.base)}</b></span><span>T <b>${number(record.system?.characteristics?.t?.base)}</b></span></div>
      <div class="bf-preview-acts"><button type="button" class="bf-preview-open" data-action="open-generated" data-index="${index}"><i class="fa-solid fa-eye"></i> В каталоге</button>
        <button type="button" class="bf-preview-mini" data-action="gen-reroll" data-index="${index}" data-tooltip="Перебросить этого бойца"><i class="fa-solid fa-dice"></i></button>
        <button type="button" class="bf-preview-mini" data-action="gen-del" data-index="${index}" data-tooltip="Убрать из состава"><i class="fa-solid fa-xmark"></i></button></div>
    </article>`).join("")}</div>`;
}
function generatorView() {
  const g = state.gen;
  const forgeFactions = [...new Set(catalog().filter(e => e.forge).map(e => e.faction))].sort((a, b) => a.localeCompare(b, "ru"));
  return `<div class="bf-generator">
    <section class="bf-gen-console">
      <div class="bf-console-head"><span>Состав отряда</span><i class="fa-solid fa-microchip"></i></div>
      <label><span>Фракция</span><select data-gen="faction">${options(forgeFactions, g.faction, "Любая фракция")}</select></label>
      <label><span>Происхождение</span><select data-gen="origin" ${!g.faction ? "disabled" : ""}>${options(g.faction ? forgeOrigins(g.faction) : [], g.origin, g.faction ? "Любое" : "Сначала фракция")}</select></label>
      <label><span>Боевая роль</span><select data-gen="role" ${!g.faction ? "disabled" : ""}>${options(g.faction ? forgeRoles(g.faction) : [], g.role, g.faction ? "Любая" : "Сначала фракция")}</select></label>
      <div class="bf-cp-field"><span>Состав</span><div class="bf-presets">${Object.entries(SQUAD_PRESETS).map(([k, p]) => `<button type="button" class="bf-preset ${g.preset === k ? "on" : ""}" data-action="gen-preset" data-value="${k}" data-tooltip="${esc(p.hint)}">${esc(p.label)}</button>`).join("")}</div>
        ${g.role && g.preset !== "random" ? `<small class="bf-preset-note">Задана роль — состав случайный по фильтрам.</small>` : ""}</div>
      <div class="bf-cp-field"><span>${g.preset === "random" ? "Угроза" : "Угроза не выше"}</span><div class="bf-seg threat">${seg("gen-threat", 0, "Любая", g.threat)}${[1, 2, 3, 4, 5, 6].map(t => seg("gen-threat", t, roman(t), g.threat)).join("")}</div></div>
      <div class="bf-gen-two">
        <div class="bf-cp-field"><span>Количество</span><div class="bf-stepper"><button type="button" data-action="gen-count" data-delta="-1">−</button><input type="number" data-gen="count" min="1" max="20" value="${g.count}"><button type="button" data-action="gen-count" data-delta="1">+</button></div></div>
        <label><span>Seed</span><div class="bf-seed"><input type="text" data-gen="seed" value="${esc(g.seed)}" placeholder="случайный"><button type="button" data-action="seed" data-tooltip="Новый seed"><i class="fa-solid fa-rotate"></i></button></div></label>
      </div>
      <label><span>Имя <small>для одиночного</small></span><input type="text" data-gen="name" value="${esc(g.name)}" placeholder="Например: Ветеран Кхарн"></label>
      <div class="bf-gen-checks"><label><input type="checkbox" data-gen="variance" ${g.variance ? "checked" : ""}><span>Разброс характеристик</span></label>
        <label><input type="checkbox" data-gen="placeToken" ${g.placeToken ? "checked" : ""}><span>Поставить токены на сцену</span></label></div>
      <div class="bf-gen-actions"><button type="button" data-action="preview"><i class="fa-solid fa-dice-d20"></i> Бросить состав</button>
        <button type="button" class="bf-primary" data-action="generate" ${state.generated.length ? "" : "disabled"} data-tooltip="${state.generated.length ? "Создать актёров по показанному составу" : "Сначала бросьте состав"}"><i class="fa-solid fa-hammer"></i> Создать отряд</button></div>
      <button type="button" class="bf-reset" data-action="reset"><i class="fa-solid fa-eraser"></i> Сбросить</button>
    </section>
    <section class="bf-gen-info">
      <div class="bf-preview">${previewHtml()}</div>
      <details class="bf-threat-guide"><summary>Шкала угрозы</summary><div>${FORGE_THREATS.map(t => `<article><b class="t${t.value}">${roman(t.value)}</b><span><strong>${esc(t.label.split("·")[1])}</strong><small>${esc(t.hint)}</small></span></article>`).join("")}</div>
        <p>Масштаб меняет характеристики (±3 за ступень), Раны (±4) и ранги навыков. Снаряжение и расовые механики сохраняются.</p></details>
    </section>
  </div>`;
}

// ── Отрисовка ─────────────────────────────────────────────────────────────────
function draw() {
  if (!root) return;
  const scroll = root.querySelector(".bf-list")?.scrollTop || 0;
  const tree = root.querySelector(".bf-tree")?.scrollTop || 0;
  root.innerHTML = `<section class="wh-bestiary ${state.busy ? "busy" : ""}">${header()}${state.tab === "ships" ? shipForgeView(state.sf) : state.tab === "generator" ? generatorView() : catalogView()}
    <footer class="bf-status"><span><i class="fa-solid fa-shield-halved"></i> Только ГМ · существующие актёры и компендии не изменяются</span><span>${state.tab === "ships" ? "Корабли складываются в папку «Кузница: Верфь»" : "Актёры складываются в папку «Кузница Бестиария → фракция → происхождение»"}</span></footer></section>`;
  const list = root.querySelector(".bf-list"); if (list) list.scrollTop = scroll;
  const tr = root.querySelector(".bf-tree"); if (tr) tr.scrollTop = tree;
}
function drawPart(selector, html) {
  const el = root?.querySelector(selector);
  if (el) el.innerHTML = html;
}
function drawBrowse() {
  const tree = root?.querySelector(".bf-tree")?.scrollTop || 0;
  drawPart(".bf-side", sidebarHtml());
  drawPart(".bf-browser", listHtml());
  const tr = root?.querySelector(".bf-tree"); if (tr) tr.scrollTop = tree;
  const input = root?.querySelector('[data-filter="query"]');
  if (input && document.activeElement !== input && state.query) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
}
function drawList() {
  const list = root?.querySelector(".bf-list")?.scrollTop || 0;
  drawPart(".bf-browser", listHtml());
  const el = root?.querySelector(".bf-list"); if (el) el.scrollTop = list;
}
function drawDetail() { drawPart(".bf-detail", detailHtml()); }
async function loadKit() {
  const token = ++kitToken;
  // Не дёргаем двойную перерисовку карточки, если паки уже в кэше (резолв занимает <1 мс).
  const spin = setTimeout(() => {
    if (token !== kitToken) return;
    state.kit = null;
    drawDetail();
  }, 45);
  try {
    const kit = await resolveKitPreview(selectedBase());
    clearTimeout(spin);
    if (token !== kitToken) return;
    state.kit = kit;
  } catch (error) {
    clearTimeout(spin);
    console.error("Warhammer DBC | Кузница: комплект", error);
    state.kit = [];
  }
  const scroll = root?.querySelector(".bf-detail-scroll")?.scrollTop || 0;
  drawDetail();
  const el = root?.querySelector(".bf-detail-scroll"); if (el) el.scrollTop = scroll;
}

async function ensureFolder(record) {
  let parent = null;
  for (const name of ["Кузница Бестиария", record.faction, record.subfaction].filter(Boolean)) {
    let folder = game.folders.find(f => f.type === "Actor" && f.name === name && (f.folder?.id || null) === (parent?.id || null));
    if (!folder) folder = await Folder.create({ name, type: "Actor", folder: parent?.id || null });
    parent = folder;
  }
  return parent?.id || null;
}
async function materialize(records, { placeToken = false } = {}) {
  const st = state;
  if (!records.length || !st || st.busy) return;
  const token = ++busyToken;
  st.busy = true;
  root?.querySelectorAll("button").forEach(button => { button.disabled = true; });
  const missing = [];
  try {
    const created = [];
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      const folder = await ensureFolder(record);
      const size = canvas?.grid?.size || 100;
      const center = defaultSceneCenter();
      const position = { x: center.x + (i % 5) * size, y: center.y + Math.floor(i / 5) * size };
      const result = await createBestiaryActor(record, { folder, placeToken, position });
      created.push(result.actor);
      missing.push(...result.missing.map(item => ({ ...item, actor: record.name })));
    }
    ui.notifications.info(`Кузница: создано ${created.length} ${plural(created.length, "противник", "противника", "противников")}.`);
    if (missing.length) {
      console.warn("Warhammer DBC | Неразрешённые предметы Кузницы:", missing);
      ui.notifications.warn(`Не найдено предметов: ${missing.length}. Подробности — в консоли; проверьте компендии мира.`);
    }
    if (created.length === 1 && !placeToken) created[0].sheet?.render(true);
  } catch (error) {
    console.error("Warhammer DBC | Кузница Бестиария:", error);
    ui.notifications.error(`Кузница: ${error.message || "не удалось создать противника"}`);
  } finally {
    st.busy = false;
    if (state === st && token === busyToken && root) draw();
  }
}
/** Копии выбранного профиля: у каждой свой seed разброса, имя общее (Foundry пронумерует токены сам). */
function selectedCopies() {
  const base = selectedBase();
  const threat = state.detailThreat || base.threat;
  const name = state.detailName || "";
  const n = Math.max(1, Math.min(20, state.count || 1));
  if (n === 1) return [selectedRecord()];
  const seed = foundry.utils.randomID(8);
  return Array.from({ length: n }, (_, i) => scaleBestiaryRecord(base, { threat, name, variance: state.variance, seed: `${seed}:${i}` }));
}
function generate() {
  const g = state.gen, seed = g.seed || foundry.utils.randomID(12);
  // Роль задана вручную — честный случайный выбор по фильтрам; иначе — состав по пресету.
  if (g.role || g.preset === "random") return generateBestiary(catalog(), { ...g, seed });
  return generateSquad(catalog(), { ...g, seed });
}
function select(id) {
  const record = byId(id);
  state.selectedId = record.id;
  const query = state.query.trim().toLowerCase();
  if (record.template && query && !state.variants[record.id]) {
    const hit = record.variants.find(v => `${v.variantLabel} ${v.variantGroup}`.toLowerCase().includes(query));
    if (hit) state.variants[record.id] = hit.id;
  }
  const base = variantOf(record);
  state.detailThreat = base.threat; state.detailName = base.name;
  root?.querySelectorAll(".bf-row.selected").forEach(el => el.classList.remove("selected"));
  root?.querySelector(`.bf-row[data-id="${CSS.escape(record.id)}"]`)?.classList.add("selected");
  loadKit();
}

function wire() {
  root.addEventListener("input", event => {
    const target = event.target;
    if (target.dataset.filter === "query") {
      state.query = target.value; state.limit = LIST_STEP;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(drawBrowse, 180);
      return;
    }
    if (target.hasAttribute("data-detail-name")) { state.detailName = target.value; return; }
    if (target.hasAttribute("data-count")) { state.count = Math.max(1, Math.min(20, number(target.value) || 1)); return; }
    if (target.dataset.sf && target.type === "text") {
      const k = target.dataset.sf;
      if (k === "name" && state.sf.plan) state.sf.plan.name = target.value; else if (k === "seed") state.sf.seed = target.value.trim();
      return;
    }
    if (target.dataset.gen && target.type !== "checkbox" && target.tagName !== "SELECT") {
      state.gen[target.dataset.gen] = target.type === "number" ? number(target.value) : target.value;
    }
  });
  root.addEventListener("change", event => {
    const target = event.target;
    if (target.dataset.filter === "role") { state.role = target.value; state.limit = LIST_STEP; drawBrowse(); return; }
    if (target.hasAttribute("data-count")) { drawPart(".bf-detail", detailHtml()); return; }
    if (target.hasAttribute("data-variance")) { state.variance = target.checked; return; }
    if (target.hasAttribute("data-variant")) {
      state.variants[state.selectedId] = target.value;
      state.detailName = variantOf(selectedEntry()).name;
      loadKit();
      return;
    }
    if (target.dataset.sf && target.type !== "text") {
      const k = target.dataset.sf, sf = state.sf;
      if (k === "placeToken") { sf.placeToken = target.checked; return; }
      if (k === "model") { if (sf.plan) sf.plan.model = target.value; draw(); return; }
      sf[k] = target.value;
      if (k === "faction" || k === "cat") sf.hull = "";
      draw();
      return;
    }
    if (target.dataset.gen) {
      const key = target.dataset.gen;
      state.gen[key] = target.type === "checkbox" ? target.checked : target.type === "number" ? Math.max(1, Math.min(20, number(target.value) || 1)) : target.value;
      if (!["placeToken", "name"].includes(key)) state.generated = [];
      if (key === "faction") { state.gen.origin = ""; state.gen.role = ""; }
      draw();
    }
  });
  root.addEventListener("click", async event => {
    const el = event.target.closest("[data-action]");
    if (!el || el.disabled) return;
    const action = el.dataset.action;
    const value = el.dataset.value;
    if (action === "fold") {
      event.stopPropagation();
      state.openFactions.has(value) ? state.openFactions.delete(value) : state.openFactions.add(value);
      drawBrowse();
      return;
    }
    if (action === "tab") {
      state.tab = el.dataset.tab; draw(); if (state.tab === "catalog") loadKit();
      if (state.tab === "ships") { try { await loadShipLib(); } catch (e) { ui.notifications.error(`Верфь: ${e.message}`); } draw(); }
    }
    // ── Верфь ──
    else if (action === "sf-roll" || action === "sf-reroll") {
      const sf = state.sf;
      if (sf.busy) return;
      sf.busy = true; draw();
      try {
        if (action === "sf-roll") sf.plan = null;
        sf.plan = await sfRollPlan(sf, action === "sf-roll" ? "all" : value);
      } catch (err) {
        console.error("Warhammer DBC | Верфь:", err);
        ui.notifications.error(`Верфь: ${err.message || "ошибка генерации корабля"}`);
      } finally {
        sf.busy = false; draw();
      }
    }
    else if (action === "sf-cond") { state.sf.cond = value; draw(); }
    else if (action === "sf-fill") {
      const sf = state.sf;
      if (sf.busy) return;
      sf.fill = value;
      if (sf.plan) {
        sf.busy = true; draw();
        try { sf.plan = await sfRollPlan(sf, "cargo"); }
        catch (err) { console.error("Warhammer DBC | Верфь груз:", err); ui.notifications.error(`Верфь: ${err.message || "ошибка генерации груза"}`); }
        finally { sf.busy = false; }
      }
      draw();
    }
    else if (action === "sf-rel") { state.sf.relation = value; draw(); }
    else if (action === "sf-seed") { state.sf.seed = foundry.utils.randomID(8); draw(); }
    else if (action === "sf-create") {
      const sf = state.sf;
      if (sf.busy) return;
      sf.busy = true; el.disabled = true;
      try { await sfCreate(sf); }
      catch (err) {
        console.error("Warhammer DBC | Верфь создание:", err);
        ui.notifications.error(`Верфь: ${err.message || "не удалось спустить корабль на воду"}`);
      } finally {
        sf.busy = false; el.disabled = false; draw();
      }
    }
    else if (action === "source") { state.source = value; state.faction = ""; state.origin = ""; state.limit = LIST_STEP; drawBrowse(); }
    else if (action === "threat") { state.threat = number(value); state.limit = LIST_STEP; drawBrowse(); }
    else if (action === "faction") {
      if (value && state.faction === value && !state.origin) state.openFactions.has(value) ? state.openFactions.delete(value) : state.openFactions.add(value);
      else if (value) state.openFactions.add(value);
      state.faction = value; state.origin = ""; state.limit = LIST_STEP; drawBrowse();
    }
    else if (action === "origin") { state.faction = el.dataset.faction; state.origin = value; state.limit = LIST_STEP; drawBrowse(); }
    else if (action === "clear") { Object.assign(state, { query: "", faction: "", origin: "", role: "", threat: 0, source: "forge", limit: LIST_STEP }); drawBrowse(); }
    else if (action === "more") { state.limit += LIST_STEP; drawList(); }
    else if (action === "select") select(el.dataset.id);
    else if (action === "detail-threat") { state.detailThreat = number(value); const s = root.querySelector(".bf-detail-scroll")?.scrollTop || 0; drawDetail(); const d = root.querySelector(".bf-detail-scroll"); if (d) d.scrollTop = s; }
    else if (action === "count") { state.count = Math.max(1, Math.min(20, state.count + number(el.dataset.delta))); drawPart(".bf-detail", detailHtml()); }
    else if (action === "sync-art") {
      el.disabled = true;
      try {
        const res = await syncExistingBestiaryArt();
        ui.notifications.info(`Бестиарий: обновлены арты/токены — компендиум: ${res.packUpdated}, мир: ${res.worldUpdated}.`);
      } catch (err) {
        console.error("Warhammer DBC | Обновление артов Бестиария:", err);
        ui.notifications.error(err.message);
      } finally { el.disabled = false; }
    }
    else if (action === "create") await materialize(selectedCopies());
    else if (action === "create-place") await materialize(selectedCopies(), { placeToken: true });
    else if (action === "create-horde") {
      const st = state;
      if (!st || st.busy) return;
      const token = ++busyToken;
      st.busy = true;
      root?.querySelectorAll("button").forEach(b => { b.disabled = true; });
      try {
        const rec = selectedRecord();
        const folder = await ensureFolder(rec);
        const { actor, missing } = await createBestiaryHorde(rec, { magnitude: Math.max(15, st.count > 1 ? st.count * 10 : 30), folder });
        ui.notifications.info(`Кузница: создана Орда «${actor.name}».`);
        if (missing.length) ui.notifications.warn(`Не найдено предметов: ${missing.length}.`);
        actor.sheet?.render(true);
      } catch (err) {
        console.error("Warhammer DBC | Кузница Орды:", err);
        ui.notifications.error(`Кузница: ${err.message || "не удалось создать орду"}`);
      } finally {
        st.busy = false;
        if (state === st && token === busyToken && root) draw();
      }
    }
    else if (action === "gen-threat") { state.gen.threat = number(value); state.generated = []; draw(); }
    else if (action === "gen-count") { state.gen.count = Math.max(1, Math.min(20, state.gen.count + number(el.dataset.delta))); state.generated = []; draw(); }
    else if (action === "preview") { state.generated = generate(); draw(); }
    else if (action === "gen-preset") { state.gen.preset = value; state.generated = []; draw(); }
    else if (action === "gen-del") { state.generated.splice(number(el.dataset.index), 1); draw(); }
    else if (action === "gen-reroll") {
      const i = number(el.dataset.index), old = state.generated[i];
      if (old) {
        const forgeOnly = catalog().filter(e => e.forge);
        const sameRole = forgeOnly.filter(e => e.faction === old.faction && e.subfaction === old.subfaction && e.role === old.role);
        const sameSub  = forgeOnly.filter(e => e.faction === old.faction && e.subfaction === old.subfaction);
        const sameFac  = forgeOnly.filter(e => e.faction === old.faction);
        const withoutOld = (arr) => arr.filter(e => e.id !== old.id);
        const pool = withoutOld(sameRole).length ? withoutOld(sameRole)
          : withoutOld(sameSub).length ? withoutOld(sameSub)
          : withoutOld(sameFac).length ? withoutOld(sameFac)
          : sameFac.length ? sameFac
          : withoutOld(forgeOnly).length ? withoutOld(forgeOnly) : forgeOnly;
        const alt = generateBestiary(pool, { threat: old.threat, count: 1, seed: foundry.utils.randomID(8), variance: state.gen.variance });
        if (alt[0]) state.generated[i] = alt[0];
        draw();
      }
    }
    else if (action === "generate") await materialize(state.generated, { placeToken: state.gen.placeToken });
    else if (action === "open-generated") {
      const rec = state.generated[number(el.dataset.index)];
      if (rec) {
        state.tab = "catalog"; state.faction = rec.faction; state.origin = rec.family || rec.subfaction || ""; state.openFactions.add(rec.faction);
        state.selectedId = rec.templateId || rec.id;
        if (rec.templateId) state.variants[rec.templateId] = rec.id;
        state.detailThreat = rec.threat; state.detailName = rec.name; draw(); loadKit();
      }
    }
    else if (action === "seed") { state.gen.seed = foundry.utils.randomID(8); state.generated = []; draw(); }
    else if (action === "reset") { state.gen = initialState().gen; state.generated = []; draw(); }
  });
  root.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.hasAttribute?.("data-detail-name")) { event.preventDefault(); materialize(selectedCopies()); }
  });
}

export function openBestiary(options = {}) {
  if (!game.user.isGM) {
    ui.notifications.warn("Кузница Бестиария доступна только ГМ.");
    return null;
  }
  if (dialog?.rendered) {
    if (options.tab && state && options.tab !== state.tab) {
      state.tab = options.tab;
      draw();
      if (state.tab === "catalog") loadKit();
      else if (state.tab === "ships") loadShipLib().then(() => draw()).catch(e => ui.notifications.error(`Верфь: ${e.message}`));
    }
    dialog.bringToFront();
    return dialog;
  }
  state = initialState(options);
  const selected = selectedBase();
  state.detailThreat = selected.threat;
  state.detailName = selected.name;
  dialog = new Dialog({
    title: "Кузница Бестиария",
    content: `<div id="wh-bestiary-root"></div>`,
    buttons: {},
    render: html => {
      const host = html instanceof HTMLElement ? html : html?.[0];
      root = host?.querySelector("#wh-bestiary-root") || null;
      if (!root) return;
      if (!root.dataset.wired) { root.dataset.wired = "1"; wire(); }
      draw();
      if (state.tab === "ships") {
        loadShipLib().then(() => draw()).catch(e => ui.notifications.error(`Верфь: ${e.message}`));
      } else {
        loadKit();
      }
    },
    close: () => {
      ++kitToken;
      ++busyToken;
      clearTimeout(searchTimer);
      searchTimer = null;
      root = null;
      dialog = null;
    }
  }, {
    classes: ["dialog", NS, "wh-holo", "wh-bestiary-dialog"],
    width: Math.min(1400, window.innerWidth - 60),
    height: Math.min(900, window.innerHeight - 60),
    resizable: true
  });
  dialog.render(true);
  return dialog;
}
