// module/apps/sector/archive-index.mjs
// Левая сворачиваемая шторка «Архивный индекс» в стиле Cartographia Imperialis:
// живой поиск (хоткей /), чипы-фильтры по субсекторам/сегментумам, фильтр по типу/роли и перелёт камеры по клику.

import { esc } from "../../helpers/html.mjs";
import { ZONE_KINDS, D, editing } from "./state-storage.mjs";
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
  ruins:    "Руины / Аномалия"
};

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
    star:     `<path d="M8 3.2L12.8 8L8 12.8L3.2 8Z" fill="none" stroke="currentColor" stroke-width="1.15"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/>`
  };
  return `<svg class="ar-glyph g-${esc(k)}" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${p[k] || p.star}</svg>`;
}

/** Собирает и рендерит левую сворачиваемую шторку «Архивный индекс». */
export function renderArchiveIndex(ctx) {
  if (!ctx?.A || editing() || D.tab !== "map" || D.layer !== "sector") return "";
  const { A, systems = [] } = ctx;
  const isGM = !!game?.user?.isGM;
  const activeEra = resolveActiveEra(A, D.eraId);
  const visSubs = (A.subsectors || []).filter(s => isGM || !s.gmOnly);
  const visZones = (A.zones || []).filter(z => isGM || !z.gmOnly);

  // Объединяем размещённые звёздные системы и миры галактического атласа (A.worlds)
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

  const totalCount = entries.length;
  const open = D.archiveOpen !== false;
  if (!open) {
    return `<a class="sx-ar-rail" data-act="archive-toggle" data-tooltip="Развернуть «Архивный индекс» (поиск и фильтры по системам)"><i class="fa-solid fa-chevron-right"></i><span>ИНДЕКС</span><em>${totalCount}</em></a>`;
  }

  // Фильтрация по субсектору, типу/роли и текстовому запросу
  const subFilter = D.archiveSub || "";
  const roleFilter = D.archiveRole || "";
  const q = String(D.archiveQ || "").trim().toLowerCase();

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

  // Группировка по субсекторам с сохранением порядка из атласа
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
  const listHtml = sortedGroups.map(([gName, list]) => {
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
  }).join("") || `<div class="sx-ar-empty">По фильтру записей не найдено.</div>`;

  const subChips = visSubs.length
    ? `<div class="sx-ar-chips">
        <a class="sx-ar-chip ${!subFilter ? "on" : ""}" data-act="archive-sub" data-sub="">ВСЕ</a>
        ${visSubs.map(sb => `<a class="sx-ar-chip ${subFilter === sb.name ? "on" : ""}" data-act="archive-sub" data-sub="${esc(sb.name)}" style="--sc:${esc(sb.color || "#c9a85c")}">${esc(sb.name)}</a>`).join("")}
      </div>`
    : "";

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
      <span class="sx-ar-title"><i>I</i><b>АРХИВНЫЙ ИНДЕКС</b><em>${filtered.length}${filtered.length !== totalCount ? ` / ${totalCount}` : ""} зап.</em></span>
      <a class="sx-ar-min" data-act="archive-toggle" data-tooltip="Свернуть Архивный индекс"><i class="fa-solid fa-chevron-left"></i></a>
    </div>
    <div class="sx-ar-controls">
      <label class="sx-ar-search">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input type="text" data-act="archive-search" placeholder="Поиск миров, субсекторов…" value="${esc(D.archiveQ || "")}"/>
        <kbd>/</kbd>
      </label>
      ${subChips}
      <label class="sx-ar-role">
        <span>КЛАССИФИКАЦИЯ</span>
        <select data-act="archive-role">
          ${roleOpts.map(([rk, rl]) => `<option value="${rk}" ${rk === roleFilter ? "selected" : ""}>${esc(rl)}</option>`).join("")}
        </select>
      </label>
    </div>
    <div class="sx-ar-list">${listHtml}</div>
    <div class="sx-ar-foot">✦ КООРДИНАТЫ НАВИГАЦИИ // ПРИБЛИЗИТЕЛЬНЫЕ</div>
  </div>`;
}
