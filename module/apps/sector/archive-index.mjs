// module/apps/sector/archive-index.mjs
// Левая сворачиваемая шторка «Архивный индекс» в стиле Cartographia Imperialis:
// живой поиск (хоткей /), поиск систем, территорий, зон и локальных объектов (станции, миры, скитальцы, врата, аномалии),
// чипы-фильтры по субсекторам/категориям и перелёт камеры по клику.

import { BODY_TYPES, WORLD_CLASSES, ZONES } from "../../constants/star-system.mjs";
import { esc } from "../../helpers/html.mjs";
import { ZONE_KINDS, D, editing, isGmView } from "./state-storage.mjs";
import { resolveActiveEra, resolveEraNodeState } from "./holo-visual.mjs";

const ROLE_LABELS = {
  capital:  "Тронный / Столичный мир",
  forge:    "Мир-кузница",
  hive:     "Мир-улей",
  fortress: "Мир-крепость",
  shrine:   "Святыня / Кардинальский",
  agri:     "Агримир",
  beacon:   "Маяк Навигаторов",
  shipyard: "Верфь / Вольный порт",
  pirate:   "Пиратская гавань",
  xenos:    "Владения ксеносов",
  chaos:    "Очаг Скверны",
  lost:     "Потерянный / Разрушен",
  blackHole:"Чёрная дыра",
  whiteHole:"Белая дыра",
  redHole:  "Красная дыра (Гадекс)",
  ruins:    "Руины / Аномалия"
};

export const LOCAL_OBJECT_CATS = Object.freeze([
  { key: "",         label: "Все" },
  { key: "station",  label: "Станции" },
  { key: "planet",   label: "Планеты" },
  { key: "derelict", label: "Скитальцы" },
  { key: "warpGate", label: "Врата" },
  { key: "anomaly",  label: "Аномалии" }
]);

export function localCategoryForBodyType(bodyType) {
  const bt = String(bodyType || "other");
  if (bt === "station") return "station";
  if (bt === "planet" || bt === "moon" || bt === "gasGiant") return "planet";
  if (bt === "derelict") return "derelict";
  if (bt === "warpGate") return "warpGate";
  return "anomaly";
}

function localGlyphForBodyType(bodyType) {
  const bt = String(bodyType || "other");
  if (bt === "station") return "station";
  if (bt === "planet") return "planet";
  if (bt === "moon") return "moon";
  if (bt === "gasGiant") return "gasGiant";
  if (bt === "derelict") return "derelict";
  if (bt === "warpGate") return "warpGate";
  if (bt === "asteroidBelt" || bt === "asteroidField" || bt === "asteroidCluster") return "asteroid";
  return "anomaly";
}

/**
 * Собирает видимые игроку/ГМу локальные объекты (станции, планеты, луны, скитальцы, врата, аномалии)
 * из размещённых звёздных систем сектора. Строго уважает флаг scouted для не-ГМ игроков.
 */
export function collectLocalObjectEntries(systems = [], { isGM = false, onlySysId = "", includeUnplaced = false } = {}) {
  const out = [];
  for (const s of (systems || [])) {
    if (!s) continue;
    if (onlySysId && s.id !== onlySysId) continue;
    if (!onlySysId && !includeUnplaced && !s.pos) continue;
    const actor = s.actor || globalThis.game?.actors?.get?.(s.id);
    const items = actor?.items;
    if (!items) continue;
    const bodies = Array.isArray(items)
      ? items.filter(i => i?.type === "celestialBody")
      : (typeof items.filter === "function" ? items.filter(i => i?.type === "celestialBody") : []);
    for (const b of bodies) {
      const bs = b.system || {};
      const bt = bs.bodyType || "other";
      if (bt === "star") continue;
      if (!isGM && !bs.scouted) continue;
      const cat = localCategoryForBodyType(bt);
      const btLabel = BODY_TYPES[bt]?.label || "Объект";
      const wcLabel = bs.worldClass ? (WORLD_CLASSES[bs.worldClass] || bs.worldClass) : "";
      const stLabel = bt === "station" ? String(bs.stationType || "").trim() : "";
      const zoneLabel = bs.zone ? (ZONES[bs.zone] || "") : "";
      const kindLabel = stLabel
        ? `${btLabel} · ${stLabel}`
        : wcLabel
          ? `${btLabel} · ${wcLabel}`
          : btLabel;
      const name = String(b.name || btLabel).trim() || btLabel;
      const subName = s.region || "Без субсектора";
      const extraDesc = `${bs.presence || ""} ${bs.government || ""} ${bs.description || ""}`.slice(0, 200);
      out.push({
        pick: "body",
        id: b.id,
        sysId: s.id,
        sysName: s.name || "Система",
        sub: subName,
        name,
        bodyType: bt,
        cat,
        role: localGlyphForBodyType(bt),
        roleLabel: onlySysId
          ? [kindLabel, zoneLabel].filter(Boolean).join(" · ")
          : `${kindLabel} · ${s.name || "Система"}`,
        zoneLabel,
        key: bt === "station" || bt === "warpGate",
        prot: !!s.prot,
        lost: false,
        besieged: false,
        gmOnly: !bs.scouted,
        q: `${name} ${btLabel} ${wcLabel} ${stLabel} ${s.name || ""} ${subName} ${zoneLabel} ${extraDesc}`.toLowerCase()
      });
    }
  }
  return out;
}

/** Лаконичная мини-иконка SVG (16×16) в едином стиле с 2D-глифами карты. */
export function miniRoleSvg(role, isLost = false) {
  const k = isLost ? "lost" : (role || "star");
  const p = {
    capital:  `<circle cx="8" cy="8" r="2.2" fill="currentColor"/><path d="M8 1.5V4M8 12v2.5M1.5 8H4M12 8h2.5M3.4 3.4l1.8 1.8M10.8 10.8l1.8 1.8M12.6 3.4l-1.8 1.8M5.2 10.8l-1.8 1.8" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>`,
    forge:    `<circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 2l1 1.7 1.9-.5.3 2 1.8.8-.8 1.8.8 1.8-1.8.8-.3 2-1.9-.5L8 14l-1-1.7-1.9.5-.3-2-1.8-.8.8-1.8-.8-1.8 1.8-.8.3-2 1.9.5z" fill="none" stroke="currentColor" stroke-width="1.05"/>`,
    hive:     `<path d="M3 13l1.5-5.5L6.2 10 8 2.5 9.8 10l1.7-2.5L13 13z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>`,
    fortress: `<path d="M3.5 3.5h9v5L8 13.5 3.5 8.5zM8 5.2v5.4M5.8 7.5h4.4" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/>`,
    shrine:   `<path d="M8 2v12M3.5 6.2h9" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/><circle cx="8" cy="6.2" r="2" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
    shipyard: `<circle cx="8" cy="4.2" r="1.4" fill="none" stroke="currentColor" stroke-width="1.15"/><path d="M8 5.6v7.4M4.8 7.5h6.4M4 10.2a4.3 4.3 0 0 0 8 0" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>`,
    beacon:   `<path d="M8 1.6L9.4 6.6L14.4 8L9.4 9.4L8 14.4L6.6 9.4L1.6 8L6.6 6.6Z" fill="none" stroke="currentColor" stroke-width="1.15"/>`,
    agri:     `<path d="M8 13C4.2 10 3.8 5.8 5.4 3.5 7 5.5 8 7.5 8 13zm0 0c3.8-3 4.2-7.2 2.6-9.5C9 5.5 8 7.5 8 13z" fill="none" stroke="currentColor" stroke-width="1.15"/>`,
    pirate:   `<path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/><path d="M8 3.2l2.4 4.8L8 12.8 5.6 8z" fill="none" stroke="currentColor" stroke-width="1.05"/>`,
    xenos:    `<path d="M8 8V3M8 8l4.3 2.5M8 8L3.7 10.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><circle cx="8" cy="3" r="1.2" fill="currentColor"/><circle cx="12.3" cy="10.5" r="1.2" fill="currentColor"/><circle cx="3.7" cy="10.5" r="1.2" fill="currentColor"/>`,
    chaos:    `<path d="M8 2v12M2 8h12M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/><circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
    lost:     `<circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M4.8 4.8l6.4 6.4M11.2 4.8l-6.4 6.4" stroke="currentColor" stroke-width="1.25"/>`,
    blackHole:`<ellipse cx="8" cy="8" rx="6.2" ry="2.2" transform="rotate(-18 8 8)" fill="none" stroke="currentColor" stroke-width="1.15"/><circle cx="8" cy="8" r="2.6" fill="currentColor"/>`,
    zone:     `<path d="M2.5 9.5C4 5 7 3.5 9 5.5s3.5 1 4.5-2M2.5 12c2.5-3 5-2 7-1s3.5-.5 4-2.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>`,
    territory:`<path d="M4 2.4v11.2M4 3.2h8.6l-1.9 2.9 1.9 2.9H4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"/>`,
    station:  `<rect x="5.4" y="5.4" width="5.2" height="5.2" transform="rotate(45 8 8)" fill="none" stroke="currentColor" stroke-width="1.15"/><path d="M8 1.6v2.2M8 12.2v2.2M1.6 8h2.2M12.2 8h2.2" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/>`,
    planet:   `<circle cx="8" cy="8" r="4.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M4 7.2c2.2 1.2 5.8 1.2 8 0" fill="none" stroke="currentColor" stroke-width="1"/>`,
    moon:     `<path d="M10.4 3.6a4.7 4.7 0 1 0 2 8.2 3.8 3.8 0 0 1-2-8.2z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>`,
    gasGiant: `<circle cx="8" cy="8" r="3.4" fill="none" stroke="currentColor" stroke-width="1.15"/><ellipse cx="8" cy="8" rx="6.4" ry="2.2" transform="rotate(-22 8 8)" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
    derelict: `<path d="M3 10.5L6.5 4.2l3.8 1.4L13 9.2l-3.4 2.6-2.4-1.6zM6.8 6.4l2.4 3.6" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/>`,
    warpGate: `<circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="1.15" stroke-dasharray="3 2"/><circle cx="8" cy="8" r="2.1" fill="none" stroke="currentColor" stroke-width="1.15"/>`,
    asteroid: `<polygon points="4.5,4 7.2,3 8.2,5.5 6.4,7.4 3.8,6.4" fill="none" stroke="currentColor" stroke-width="1.1"/><polygon points="9.2,7.2 12.2,6.4 13,9.6 10.4,11.6 8.2,9.8" fill="none" stroke="currentColor" stroke-width="1.1"/><circle cx="5.2" cy="11.2" r="1.3" fill="none" stroke="currentColor" stroke-width="1.1"/>`,
    anomaly:  `<path d="M8 3.2c2.8 0 4.6 2 4.6 4.4 0 2.5-2 4.2-4.2 4.2-2 0-3.2-1.4-3.2-3 0-1.4 1-2.4 2.3-2.4 1 0 1.7.7 1.7 1.6" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>`,
    star:     `<path d="M8 3.2L12.8 8L8 12.8L3.2 8Z" fill="none" stroke="currentColor" stroke-width="1.15"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/>`
  };
  return `<svg class="ar-glyph g-${esc(k)}" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${p[k] || p.star}</svg>`;
}

function renderLocalRow(e, { isOn = false, showSysPin = false } = {}) {
  return `<div class="sx-ar-item-wrap">
    <a class="sx-ar-item is-local ${isOn ? "on" : ""}" data-pick="body" data-sys="${esc(e.sysId)}" data-id="${esc(e.id)}" data-q="${esc(e.q)}">
      <span class="ar-ico">${miniRoleSvg(e.role, false)}</span>
      <span class="ar-tx"><b>${esc(e.name)}</b><small>${esc(e.roleLabel)}${e.gmOnly ? " · ГМ" : ""}</small></span>
    </a>
    ${showSysPin ? `<a class="sx-ar-pin" data-act="focus-body-sys" data-id="${esc(e.sysId)}" data-tooltip="Показать систему «${esc(e.sysName)}» на карте сектора"><i class="fa-solid fa-crosshairs"></i></a>` : ""}
  </div>`;
}

/** Локальный поисковик внутри открытой звёздной системы (D.layer === "system"). */
function renderSystemLocalArchive(ctx, isGM) {
  const sys = (ctx.systems || []).find(s => s.id === D.sysId);
  if (!sys) return "";
  const locals = collectLocalObjectEntries([sys], { isGM, onlySysId: sys.id, includeUnplaced: true });
  const totalCount = locals.length;
  const open = D.archiveOpen !== false;
  if (!open) {
    return `<a class="sx-ar-rail" data-act="archive-toggle" data-tooltip="Развернуть список и поиск локальных объектов системы"><i class="fa-solid fa-chevron-right"></i><span>ОБЪЕКТЫ</span><em>${totalCount}</em></a>`;
  }
  const catFilter = D.archiveObjCat || "";
  const q = String(D.archiveQ || "").trim().toLowerCase();
  const filtered = locals.filter(e => {
    if (catFilter && e.cat !== catFilter) return false;
    if (q && !e.q.includes(q)) return false;
    return true;
  });

  const groups = new Map();
  for (const e of filtered) {
    const gName = e.zoneLabel || "Орбиты системы";
    if (!groups.has(gName)) groups.set(gName, []);
    groups.get(gName).push(e);
  }
  const zoneOrder = [ZONES.innerCauldron, ZONES.primaryBiosphere, ZONES.outerReaches, "Орбиты системы"];
  const sortedGroups = [...groups.entries()].sort((a, b) => {
    const ia = zoneOrder.indexOf(a[0]), ib = zoneOrder.indexOf(b[0]);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a[0].localeCompare(b[0], "ru");
  });

  const listHtml = sortedGroups.map(([gName, list]) => {
    const sorted = list.slice().sort((a, b) => (b.key - a.key) || a.name.localeCompare(b.name, "ru"));
    const rows = sorted.map(e => renderLocalRow(e, { isOn: D.body === e.id, showSysPin: false })).join("");
    return `<div class="sx-ar-grp"><div class="sx-ar-gh"><span>${esc(gName.toUpperCase())}</span><em>${list.length}</em></div>${rows}</div>`;
  }).join("");

  const catChips = `<div class="sx-ar-chips">
    ${LOCAL_OBJECT_CATS.map(c => {
      const cnt = c.key ? locals.filter(x => x.cat === c.key).length : locals.length;
      if (c.key && !cnt) return "";
      return `<a class="sx-ar-chip ${catFilter === c.key ? "on" : ""}" data-act="archive-obj-cat" data-cat="${esc(c.key)}">${esc(c.label)}${c.key ? ` (${cnt})` : ""}</a>`;
    }).join("")}
  </div>`;

  return `<div class="sx-ar-box">
    <div class="sx-ar-head">
      <span class="sx-ar-title"><i>II</i><b>ОБЪЕКТЫ СИСТЕМЫ</b><em>${filtered.length}${filtered.length !== totalCount ? ` / ${totalCount}` : ""}</em></span>
      <a class="sx-ar-min" data-act="archive-toggle" data-tooltip="Свернуть список объектов"><i class="fa-solid fa-chevron-left"></i></a>
    </div>
    <div class="sx-ar-controls">
      <label class="sx-ar-search">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input type="text" data-act="archive-search" placeholder="Поиск станций, планет, объектов…" value="${esc(D.archiveQ || "")}"/>
        <kbd>/</kbd>
      </label>
      ${catChips}
    </div>
    <div class="sx-ar-list">
      ${listHtml}
      <div class="sx-ar-empty" style="${listHtml ? "display:none" : ""}">По фильтру объектов не найдено.</div>
    </div>
    <div class="sx-ar-foot">✦ СИСТЕМА: ${esc((sys.name || "").toUpperCase())}</div>
  </div>`;
}

/** Собирает и рендерит левую сворачиваемую шторку «Архивный индекс». */
export function renderArchiveIndex(ctx) {
  if (!ctx?.A || editing() || D.tab !== "map") return "";
  const isGM = isGmView();
  if (D.layer === "system") return renderSystemLocalArchive(ctx, isGM);
  if (D.layer !== "sector") return "";

  const { A, systems = [] } = ctx;
  const activeEra = resolveActiveEra(A, D.eraId);
  const visSubs = (A.subsectors || []).filter(s => isGM || !s.gmOnly);
  const visZones = (A.zones || []).filter(z => isGM || !z.gmOnly);

  // Объединяем размещённые звёздные системы, миры галактического атласа (A.worlds) и зоны
  const entries = [];
  for (const s of systems) {
    if (!s.pos) continue;
    const eraSt = resolveEraNodeState(activeEra, s);
    const role = eraSt.lost ? "lost" : (s.starClass === "blackHole" ? "blackHole" : (s.role || (s.capital || s.key ? "capital" : "")));
    entries.push({
      pick: "system",
      id: s.id,
      name: s.name,
      sub: s.region || "Без субсектора",
      role,
      roleLabel: ROLE_LABELS[role] || (s.habitable ? `Обит. миров: ${s.habitable}` : "Звёздная система"),
      key: !!(s.key || s.capital),
      prot: !!s.prot,
      lost: eraSt.lost,
      besieged: eraSt.besieged,
      gmOnly: !s.discovered,
      q: `${s.name} ${s.region || ""} ${ROLE_LABELS[role] || ""}`.toLowerCase()
    });
  }
  for (const w of (A.worlds || [])) {
    if (!isGM && w.gmOnly) continue;
    const eraSt = resolveEraNodeState(activeEra, w);
    const role = eraSt.lost ? "lost" : (w.role || (w.capital ? "capital" : ""));
    entries.push({
      pick: "world",
      id: w.id,
      name: w.name || "Мир",
      sub: w.sub || "Без региона",
      role,
      roleLabel: w.type || ROLE_LABELS[role] || "Мир",
      key: !!(w.key || w.capital),
      prot: false,
      lost: eraSt.lost,
      besieged: eraSt.besieged,
      gmOnly: !!w.gmOnly,
      q: `${w.name || ""} ${w.sub || ""} ${w.type || ""} ${ROLE_LABELS[role] || ""}`.toLowerCase()
    });
  }
  for (const z of visZones) {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    const isTerr = z.kind === "territory";
    const nm = z.name || kd.label;
    entries.push({
      pick: "zone",
      id: z.id,
      name: nm,
      sub: isTerr ? "Территории и владения" : "Космические зоны и феномены",
      role: isTerr ? "territory" : "zone",
      roleLabel: (isTerr && z.owner) ? z.owner : kd.label,
      key: false,
      prot: false,
      lost: false,
      besieged: false,
      gmOnly: !!z.gmOnly,
      q: `${nm} ${z.owner || ""} ${kd.label} зона${isTerr ? " территория протекторат организация владения" : ""}`.toLowerCase()
    });
  }

  const localEntries = collectLocalObjectEntries(systems, { isGM });
  const mode = D.archiveMode === "objects" ? "objects" : "all";
  const subFilter = D.archiveSub || "";
  const roleFilter = D.archiveRole || "";
  const objCatFilter = D.archiveObjCat || "";
  const q = String(D.archiveQ || "").trim().toLowerCase();

  const totalCount = mode === "objects" ? localEntries.length : entries.length;
  const open = D.archiveOpen !== false;
  if (!open) {
    return `<a class="sx-ar-rail" data-act="archive-toggle" data-tooltip="Развернуть «Архивный индекс» (поиск систем, станций и локальных объектов)"><i class="fa-solid fa-chevron-right"></i><span>ИНДЕКС</span><em>${entries.length}</em></a>`;
  }

  const subChips = visSubs.length
    ? `<div class="sx-ar-chips">
        <a class="sx-ar-chip ${!subFilter ? "on" : ""}" data-act="archive-sub" data-sub="">ВСЕ</a>
        ${visSubs.map(sb => `<a class="sx-ar-chip ${subFilter === sb.name ? "on" : ""}" data-act="archive-sub" data-sub="${esc(sb.name)}" style="--sc:${esc(sb.color || "#c9a85c")}">${esc(sb.name)}</a>`).join("")}
      </div>`
    : "";

  const modeBar = `<div class="sx-ar-modes" role="tablist" aria-label="Режим индекса">
    <a class="sx-ar-mode ${mode === "all" ? "on" : ""}" data-act="archive-mode" data-mode="all" role="tab">Системы <em>${entries.length}</em></a>
    <a class="sx-ar-mode ${mode === "objects" ? "on" : ""}" data-act="archive-mode" data-mode="objects" role="tab" data-tooltip="Поиск станций, планет, скитальцев, врат и аномалий внутри систем">Объекты <em>${localEntries.length}</em></a>
  </div>`;

  let listHtml = "";
  let visibleCount = 0;

  if (mode === "objects") {
    const filteredLocals = localEntries.filter(e => {
      if (subFilter && e.sub !== subFilter) return false;
      if (objCatFilter && e.cat !== objCatFilter) return false;
      if (q && !e.q.includes(q)) return false;
      return true;
    });
    visibleCount = filteredLocals.length;

    // Группировка по звёздным системам
    const bySys = new Map();
    for (const e of filteredLocals) {
      const k = `${e.sysName}${e.sub && e.sub !== "Без субсектора" ? ` · ${e.sub}` : ""}`;
      if (!bySys.has(k)) bySys.set(k, []);
      bySys.get(k).push(e);
    }
    const sortedSysGroups = [...bySys.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru"));
    listHtml = sortedSysGroups.map(([gName, list]) => {
      const sorted = list.slice().sort((a, b) => (b.key - a.key) || a.name.localeCompare(b.name, "ru"));
      const rows = sorted.map(e => renderLocalRow(e, { showSysPin: true })).join("");
      return `<div class="sx-ar-grp"><div class="sx-ar-gh"><span>${esc(gName.toUpperCase())}</span><em>${list.length}</em></div>${rows}</div>`;
    }).join("");

    const catChips = `<div class="sx-ar-chips">
      ${LOCAL_OBJECT_CATS.map(c => {
        const cnt = c.key
          ? localEntries.filter(x => (!subFilter || x.sub === subFilter) && x.cat === c.key).length
          : localEntries.filter(x => !subFilter || x.sub === subFilter).length;
        if (c.key && !cnt) return "";
        return `<a class="sx-ar-chip ${objCatFilter === c.key ? "on" : ""}" data-act="archive-obj-cat" data-cat="${esc(c.key)}">${esc(c.label)}${c.key ? ` (${cnt})` : ""}</a>`;
      }).join("")}
    </div>`;

    return `<div class="sx-ar-box">
      <div class="sx-ar-head">
        <span class="sx-ar-title"><i>I</i><b>АРХИВНЫЙ ИНДЕКС</b><em>${visibleCount}${visibleCount !== totalCount ? ` / ${totalCount}` : ""} об.</em></span>
        <a class="sx-ar-min" data-act="archive-toggle" data-tooltip="Свернуть Архивный индекс"><i class="fa-solid fa-chevron-left"></i></a>
      </div>
      <div class="sx-ar-controls">
        <label class="sx-ar-search">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="text" data-act="archive-search" placeholder="Поиск станций, планет, скитальцев…" value="${esc(D.archiveQ || "")}"/>
          <kbd>/</kbd>
        </label>
        ${modeBar}
        ${catChips}
        ${subChips}
      </div>
      <div class="sx-ar-list">
        ${listHtml}
        <div class="sx-ar-empty" style="${listHtml ? "display:none" : ""}">По фильтру локальных объектов не найдено.</div>
      </div>
      <div class="sx-ar-foot">✦ КЛИК — ВОЙТИ В СИСТЕМУ И СФОКУСИРОВАТЬ</div>
    </div>`;
  }

  // Режим «Системы и зоны» + мгновенный сквозной поиск локальных объектов при вводе текста!
  const filtered = entries.filter(e => {
    if (subFilter && e.sub !== subFilter) return false;
    if (roleFilter) {
      if (roleFilter === "key" && !e.key) return false;
      else if (roleFilter === "prot" && !e.prot) return false;
      else if (roleFilter === "zone" && e.pick !== "zone") return false;
      else if (!["key", "prot", "zone"].includes(roleFilter) && e.role !== roleFilter) return false;
    }
    if (q && !e.q.includes(q)) return false;
    return true;
  });

  const subOrder = [...visSubs.map(s => s.name), "Без субсектора", "Без региона", "Территории и владения", "Космические зоны и феномены"];
  const groups = new Map();
  for (const e of filtered) {
    if (!groups.has(e.sub)) groups.set(e.sub, []);
    groups.get(e.sub).push(e);
  }
  const sortedGroups = [...groups.entries()].sort((a, b) => {
    const ia = subOrder.indexOf(a[0]), ib = subOrder.indexOf(b[0]);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return a[0].localeCompare(b[0], "ru");
  });

  const sel = D.sel || {};
  const mainGroupsHtml = sortedGroups.map(([gName, list]) => {
    const sorted = list.slice().sort((a, b) => (b.key - a.key) || a.name.localeCompare(b.name, "ru"));
    const rows = sorted.map(e => {
      const isOn = sel.kind === e.pick && sel.id === e.id;
      const stCls = e.lost ? "is-lost" : e.besieged ? "is-besieged" : e.key ? "is-key" : "";
      return `<a class="sx-ar-item ${isOn ? "on" : ""} ${stCls}" data-pick="${esc(e.pick)}" data-id="${esc(e.id)}" data-q="${esc(e.q)}">
        <span class="ar-ico">${miniRoleSvg(e.role, e.lost)}</span>
        <span class="ar-tx"><b>${esc(e.name)}</b><small>${esc(e.roleLabel)}${e.gmOnly ? " · ГМ" : ""}</small></span>
        ${e.besieged ? `<span class="ar-tag warn" data-tooltip="В осаде">⚔</span>` : ""}
      </a>`;
    }).join("");
    return `<div class="sx-ar-grp"><div class="sx-ar-gh"><span>${esc(gName.toUpperCase())}</span><em>${list.length}</em></div>${rows}</div>`;
  }).join("");

  // Скрытая по умолчанию группа локальных объектов (появляется мгновенно при вводе поиска!)
  const scopedLocals = localEntries.filter(e => !subFilter || e.sub === subFilter);
  let matchedLocalsCount = 0;
  const searchLocalGroupHtml = (!roleFilter && scopedLocals.length)
    ? (() => {
        const sortedLoc = scopedLocals.slice().sort((a, b) => (b.key - a.key) || a.name.localeCompare(b.name, "ru"));
        const rows = sortedLoc.map(e => {
          const on = !!q && e.q.includes(q);
          if (on) matchedLocalsCount++;
          return `<div class="sx-ar-item-wrap" style="${q && !on ? "display:none" : ""}">
            <a class="sx-ar-item is-local" data-pick="body" data-sys="${esc(e.sysId)}" data-id="${esc(e.id)}" data-q="${esc(e.q)}">
              <span class="ar-ico">${miniRoleSvg(e.role, false)}</span>
              <span class="ar-tx"><b>${esc(e.name)}</b><small>${esc(e.roleLabel)}${e.gmOnly ? " · ГМ" : ""}</small></span>
            </a>
            <a class="sx-ar-pin" data-act="focus-body-sys" data-id="${esc(e.sysId)}" data-tooltip="Показать систему «${esc(e.sysName)}» на карте сектора"><i class="fa-solid fa-crosshairs"></i></a>
          </div>`;
        }).join("");
        const showGrp = !!q && matchedLocalsCount > 0;
        return `<div class="sx-ar-grp is-search-only" style="${showGrp ? "" : "display:none"}">
          <div class="sx-ar-gh"><span>ЛОКАЛЬНЫЕ ОБЪЕКТЫ (СТАНЦИИ, МИРЫ)</span><em>${showGrp ? matchedLocalsCount : sortedLoc.length}</em></div>
          ${rows}
        </div>`;
      })()
    : "";

  visibleCount = filtered.length + matchedLocalsCount;
  listHtml = mainGroupsHtml + searchLocalGroupHtml;

  const roleOpts = [
    ["", "Все типы"],
    ["key", "✦ Ключевые / Столицы"],
    ["hive", "Миры-ульи"],
    ["forge", "Миры-кузницы"],
    ["fortress", "Миры-крепости"],
    ["shrine", "Святыни / Соборы"],
    ["agri", "Агримиры"],
    ["beacon", "Маяки Навигаторов"],
    ["shipyard", "Верфи и порты"],
    ["pirate", "Пиратские гавани"],
    ["xenos", "Ксеносы"],
    ["lost", "Потерянные / Разрушенные"],
    ["prot", "Протекторат"],
    ["territory", "Территории и владения"],
    ["zone", "Космические зоны"]
  ];

  return `<div class="sx-ar-box">
    <div class="sx-ar-head">
      <span class="sx-ar-title"><i>I</i><b>АРХИВНЫЙ ИНДЕКС</b><em>${visibleCount}${visibleCount !== totalCount ? ` / ${totalCount}` : ""} зап.</em></span>
      <a class="sx-ar-min" data-act="archive-toggle" data-tooltip="Свернуть Архивный индекс"><i class="fa-solid fa-chevron-left"></i></a>
    </div>
    <div class="sx-ar-controls">
      <label class="sx-ar-search">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input type="text" data-act="archive-search" placeholder="Поиск систем, станций, объектов…" value="${esc(D.archiveQ || "")}"/>
        <kbd>/</kbd>
      </label>
      ${modeBar}
      ${subChips}
      <label class="sx-ar-role">
        <span>КЛАССИФИКАЦИЯ</span>
        <select data-act="archive-role">
          ${roleOpts.map(([rk, rl]) => `<option value="${rk}" ${rk === roleFilter ? "selected" : ""}>${esc(rl)}</option>`).join("")}
        </select>
      </label>
    </div>
    <div class="sx-ar-list">
      ${listHtml}
      <div class="sx-ar-empty" style="${visibleCount ? "display:none" : ""}">По фильтру записей не найдено.</div>
    </div>
    <div class="sx-ar-foot">✦ КООРДИНАТЫ НАВИГАЦИИ // ПРИБЛИЗИТЕЛЬНЫЕ</div>
  </div>`;
}
