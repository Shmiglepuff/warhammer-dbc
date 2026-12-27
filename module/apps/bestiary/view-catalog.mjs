// module/apps/bestiary/view-catalog.mjs
// HTML-рендер шапки, дерева фильтров, списка и карточки каталога «Кузницы Бестиария».

import { estimateRecordSoak } from "../bestiary-engine.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  LIST_STEP, CHARS, THREAT_SHORT, roman, number, plural,
  catalog, browse, options, seg, sourceMatch, baseFiltered, filteredCatalog,
  selectedEntry, selectedBase, selectedRecord, variantOf, shortName
} from "./state.mjs";

const AP_ZONES = [["head", "Г"], ["body", "Т"], ["rightArm", "ПР"], ["leftArm", "ЛР"], ["rightLeg", "ПН"], ["leftLeg", "ЛН"]];
const DAEMON_GOD_RU = { khorne: "Кхорн", nurgle: "Нургл", tzeentch: "Тзинч", slaanesh: "Слаанеш", undivided: "Неделимый" };
const DAEMON_RANK_RU = { minor: "Мелкий демон", lesserNoPatron: "Низший демон", lesser: "Низший демон", beast: "Демонический зверь", exalted: "Возвышенный", greaterBeast: "Высший зверь", herald: "Герольд", greater: "Высший Демон", prince: "Демон-Принц" };

export function headerHtml(state) {
  const forge = catalog().filter(entry => entry.forge).length;
  return `<header class="bf-header">
    <div class="bf-brand"><span class="bf-brand-sigil"><img src="systems/warhammer-dbc/assets/rogue-trader/ui/rt-bestiary-crest.webp" alt="" decoding="async"/></span>
      <div><div class="bf-kicker">IMPERIAL THREAT ANALYSIS ENGINE</div><h2>Кузница Бестиария</h2></div>
    </div>
    <nav class="bf-tabs" aria-label="Режим работы">
      <button type="button" data-action="bf-tab" data-tab="catalog" class="${state.tab === "catalog" ? "active" : ""}"><i class="fa-solid fa-book-skull"></i> Каталог</button>
      <button type="button" data-action="bf-tab" data-tab="generator" class="${state.tab === "generator" ? "active" : ""}"><i class="fa-solid fa-dice-d20"></i> Генератор отряда</button>
      <button type="button" data-action="bf-tab" data-tab="ships" class="${state.tab === "ships" ? "active" : ""}"><i class="wh-gi gi-anchor"></i> Верфь</button>
    </nav>
    <div class="bf-total">
      <b>${browse().length.toLocaleString("ru")}</b>
      <span>профилей · ${forge.toLocaleString("ru")} вариантов</span>
      ${game.user?.isGM ? `<button type="button" class="bf-sync-btn" data-action="create-servitor" data-tooltip="Создать сервитора / киберконструкта (конструктор сервиторов)"><i class="fa-solid fa-microchip"></i> Сервитор</button>` : ""}
      ${game.user?.isGM ? `<button type="button" class="bf-sync-btn" data-action="import-statblock" data-tooltip="Создать NPC/Демона/Орду из текста статблока книги DoomBC"><i class="fa-solid fa-file-import"></i> Импорт текста</button>` : ""}
      ${game.user?.isGM ? `<button type="button" class="bf-sync-btn" data-action="sync-art" data-tooltip="Назначить новые портреты и круглые токены существующим NPC в компендиуме и мире"><i class="fa-solid fa-wand-magic-sparkles"></i> Обновить токены</button>` : ""}
    </div>
  </header>`;
}

function treeHtml(state) {
  const base = baseFiltered(state);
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

export function sidebarHtml(state) {
  const roles = [...new Set(browse().filter(e => sourceMatch(state, e) && (!state.faction || e.faction === state.faction)).map(e => e.role).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
  return `<div class="bf-filters">
      <label class="bf-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-filter="query" value="${esc(state.query)}" placeholder="Имя, орден, роль…" autocomplete="off"></label>
      <div class="bf-seg" role="group" aria-label="Источник">${seg("source", "forge", "Кузница", state.source)}${seg("source", "classic", "Классика", state.source)}${seg("source", "all", "Все", state.source)}</div>
      <div class="bf-seg threat" role="group" aria-label="Угроза">${seg("threat", 0, "Все", state.threat)}${[1, 2, 3, 4, 5, 6].map(t => seg("threat", t, roman(t), state.threat).replace("<button", `<button data-tooltip="${t}: ${THREAT_SHORT[t]} угроза"`)).join("")}</div>
      <select class="bf-role-filter" data-filter="role" aria-label="Фильтр по роли">${options(roles, state.role, "Все боевые роли")}</select>
    </div>
    ${treeHtml(state)}
    ${(state.query || state.faction || state.role || state.threat || state.source !== "forge") ? `<button type="button" class="bf-clear" data-action="clear"><i class="fa-solid fa-eraser"></i> Сбросить фильтры</button>` : ""}`;
}

function rowHtml(state, entry, grouped) {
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

export function listHtml(state) {
  const filtered = filteredCatalog(state);
  const shown = filtered.slice(0, state.limit);
  let body;
  if (state.faction && !state.origin) {
    const groups = new Map();
    for (const entry of shown) {
      const key = entry.subfaction || "Без происхождения";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    }
    body = [...groups.entries()].map(([g, list]) => `<div class="bf-group"><div class="bf-group-head">${esc(g)} <em>${list.length}</em></div>${list.map(e => rowHtml(state, e, true)).join("")}</div>`).join("");
  } else body = shown.map(e => rowHtml(state, e, !!state.origin)).join("");
  const more = filtered.length - shown.length;
  return `<div class="bf-list-meta"><span>${state.origin ? esc(state.origin) : state.faction ? esc(state.faction) : "Все фракции"}</span><b>${filtered.length.toLocaleString("ru")}</b></div>
    <div class="bf-list">${body || `<div class="bf-empty"><i class="fa-solid fa-magnifying-glass"></i><b>Ничего не найдено</b><span>Смягчите фильтры или измените запрос.</span></div>`}
      ${more > 0 ? `<button type="button" class="bf-more" data-action="more">Показать ещё ${Math.min(LIST_STEP, more)} из ${more.toLocaleString("ru")}</button>` : ""}
    </div>`;
}

function resources(record) {
  const s = record.system || {};
  const values = [];
  if (s.isPsyker) values.push(["PR", s.psyker?.currentRating || s.psyker?.rating || 0]);
  if (s.isTechpriest) values.push(["Когниция / Энергия", `${s.cognition?.max || 0} / ${s.energy?.max || 0}`]);
  if (s.navigatorHouse) values.push(["Дом", s.navigatorHouse]);
  if (s.geneSeed?.legion) values.push(["Геносемя", `${s.geneSeed.legion}${s.geneSeed.chapter ? ` · ${s.geneSeed.chapter}` : ""}`]);
  return values;
}

/** Всегда экранирует заметки (и forge, и classic), сохраняя переносы строк. */
export function notesHtml(record) {
  const notes = String(record?.system?.notes ?? record?.notes ?? "");
  if (!notes) return "";
  return esc(notes).replace(/\r?\n+/g, "<br>");
}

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

function shieldRows(rows) {
  return rows.map(r => {
    const s = r.sys || {};
    const rat = s.isSpecialRating ? "Особое" : `${s.ratingMin || 1}–${s.ratingMax || 0}`;
    const nat = s.shieldNature === "warp" ? "Варп" : "Техно";
    return `<div class="bf-armour bf-shield"><b>${esc(r.name)}</b><span>${r.missing ? "не найдено в компендиуме" : `Щит ${rat} · ${nat}`}</span></div>`;
  }).join("");
}

function kitHtml(state) {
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

export function subfactionHintText(entry) {
  const faction = String(entry?.faction || "").trim();
  const hasGeneSeed = /^(Космодесант|Космодесант Хаоса|Нурглиты)$/i.test(faction)
    || (entry?.variants || []).some(v => Boolean(v?.system?.geneSeed?.legion)
      || (v?.items || []).some(i => /gene-?seed|геносем/i.test(i?.name || "")));
  if (hasGeneSeed) return "Определяет культуру, геносемя и модификаторы.";
  if (faction === "Друкхари") return "Определяет кабал, культ или ковен, доктрину и модификаторы.";
  if (faction === "Аэльдари") return "Определяет мир-корабль, традиции и модификаторы.";
  if (faction === "Корсары Аэльдари") return "Определяет корсарскую банду, доктрину и модификаторы.";
  if (faction === "Тираниды") return "Определяет флот-улей, адаптации и модификаторы.";
  if (faction === "Культ Генокрадов") return "Определяет культ, доктрину и модификаторы.";
  return "Определяет подфракцию, доктрину и модификаторы.";
}

function variantPicker(state) {
  const entry = selectedEntry(state);
  if (!entry?.template) return "";
  const cur = variantOf(state, entry);
  const groups = new Map();
  for (const v of entry.variants) {
    const g = v.variantGroup || "";
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(v);
  }
  const opts = [...groups.entries()].map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(v =>
    `<option value="${esc(v.id)}" ${v.id === cur.id ? "selected" : ""}>${esc(v.variantLabel)}</option>`).join("")}</optgroup>`).join("");
  return `<label class="bf-variant"><span><i class="fa-solid fa-flag"></i> Подфракция</span><select data-variant>${opts}</select>
    <small>${esc(subfactionHintText(entry))} Всего: ${entry.variants.length}.</small></label>`;
}

function createBar(state) {
  const base = selectedBase(state);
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

export function detailHtml(state) {
  const record = selectedRecord(state);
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
    ${variantPicker(state)}
    <div class="bf-vitals">${vitals.map(([l, v]) => `<div><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join("")}</div>
    <div class="bf-chars">${chars}</div>
    <div class="bf-kit">${kitHtml(state)}</div>
    ${notes ? `<section class="bf-section"><h4>Тактика</h4><div class="bf-notes">${notes}</div></section>` : ""}
  </div>
  ${createBar(state)}`;
}

export function catalogView(state) {
  return `<div class="bf-catalog">
    <aside class="bf-side">${sidebarHtml(state)}</aside>
    <section class="bf-browser">${listHtml(state)}</section>
    <section class="bf-detail">${detailHtml(state)}</section>
  </div>`;
}
