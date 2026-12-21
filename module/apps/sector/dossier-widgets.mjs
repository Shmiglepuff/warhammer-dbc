// module/apps/sector/dossier-widgets.mjs
// Виджеты обновлённого «Мирового досье»: 3D-планета в шапке, штамп допуска, сетка 2×2/4-кол.,
// интерактивная орбитальная схема связей, лента Хронологии кампании и редактор Эпох.

import { esc } from "../../helpers/html.mjs";
import { ROUTE_KINDS, D, isGmView } from "./state-storage.mjs";
import {
  DEFAULT_ERAS_M41_M42, ERA_STATUS_META,
  detectActiveThemePreset, sectorEras, resolveActiveEra, resolveEraNodeState
} from "./holo-visual.mjs";
import { travelEstimate } from "./systems-ctx.mjs";
import { resolvePlanet3DSpec } from "./planet-3d.mjs";
import { ixNote, ixSec } from "../sector-ix.mjs";

const CLEARANCE_BY_THEME = {
  imperial:   { agency: "ADEPTUS ADMINISTRATUM", level: "VERMILLION", cls: "is-imp" },
  nightlords: { agency: "VIII ЛЕГИОН · ВОКС-АРХИВ", level: "NOSTRAMO", cls: "is-nl" },
  khorne:     { agency: "ХРОНИКА МЕДНОГО ТРОНА", level: "KHORNE", cls: "is-kh" },
  nurgle:     { agency: "РЕЕСТР ЧУМНОГО САДА", level: "NURGLE", cls: "is-nu" },
  tzeentch:   { agency: "ЛАБИРИНТ СУДЕБ", level: "TZEENTCH", cls: "is-tz" },
  slaanesh:   { agency: "ХРОНИКА ИЗБЫТКА", level: "SLAANESH", cls: "is-sl" },
  undivided:  { agency: "ОКО УЖАСА · КАРТОГРАФИЯ", level: "UNDEVIDED", cls: "is-ch" }
};

export function renderClearanceBar() {
  const th = detectActiveThemePreset();
  const c = CLEARANCE_BY_THEME[th] || CLEARANCE_BY_THEME.imperial;
  return `<div class="dx-clear ${c.cls}"><span>${esc(c.agency)}</span><i>//</i><em>ДОПУСК: ${esc(c.level)}</em></div>`;
}

/** Баннер с живой вращающейся 3D WebGL2-планетой или звездой вверху досье. */
export function renderPlanetHero3D(src, { era = null, lost = false, asStar = false, previewSize = false, refCode = "", caption = "", glbUrl = "", glbLodUrl = "", previewUrl = "" } = {}) {
  const spec = resolvePlanet3DSpec(src, { lost, asStar, previewSize });
  const finalGlbUrl = glbUrl || src?.glbUrl || "";
  const finalGlbLodUrl = glbLodUrl || src?.glbLodUrl || "";
  const finalPreviewUrl = previewUrl || src?.previewUrl || "";
  if (finalGlbUrl) spec.glbUrl = finalGlbUrl;
  if (finalGlbLodUrl) spec.glbLodUrl = finalGlbLodUrl;
  if (finalPreviewUrl) spec.previewUrl = finalPreviewUrl;
  const specJson = JSON.stringify(spec);
  const eraBadge = era ? `<span class="dx-hero-era ${era.nihilus ? "is-nihilus" : ""}">${esc(era.code || era.label)}</span>` : "";
  const refBadge = refCode ? `<span class="dx-hero-ref">${esc(refCode)}</span>` : "";
  const hasGlb = Boolean(finalGlbUrl || finalGlbLodUrl);
  const posterHtml = finalPreviewUrl
    ? `<img class="dx-hero-poster" src="${esc(finalPreviewUrl)}" alt="" draggable="false" decoding="async"/>`
    : "";
  const hostCls = `dx-hero3d${finalPreviewUrl ? " has-poster" : ""}${hasGlb ? " is-3d-loading" : " is-3d-ready"}`;
  return `<div class="${hostCls}" data-tooltip="Потяните мышью, чтобы покрутить 3D-модель планеты">
    <canvas class="dx-hero-canvas" data-planet3d="${esc(specJson)}"></canvas>
    ${posterHtml}
    <div class="dx-hero-top">${eraBadge}${refBadge}</div>
    ${caption ? `<div class="dx-hero-cap">${esc(caption)}</div>` : ""}
    <div class="dx-hero-drag"><i class="fa-solid fa-arrows-rotate"></i> 3D</div>
  </div>`;
}

/** Сетка 2×2 ключевых показателей (в широком режиме досье автоматически становится 4-колоночной). */
export function renderMetaGrid(cells = []) {
  const valid = cells.filter(Boolean);
  if (!valid.length) return "";
  return `<div class="dx-meta">${valid.map(c => `<div class="dx-meta-cell ${esc(c.cls || "")}">
    <small>${esc(c.label)}</small>
    <b${c.color ? ` style="color:${esc(c.color)}"` : ""}>${esc(c.value || "—")}</b>
  </div>`).join("")}</div>`;
}

/** Текст лора с журнальной буквицей (drop-cap) в стиле Cartographia Imperialis. */
export function renderLoreProse(text, emptyHint = "") {
  const clean = String(text || "").trim();
  if (!clean) return emptyHint ? ixNote(emptyHint) : "";
  const paras = clean.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  return `<div class="dx-prose">${paras.map((p, i) => `<p class="${i === 0 ? "is-dropcap" : ""}">${esc(p).replace(/\n/g, "<br/>")}</p>`).join("")}</div>`;
}

/** Интерактивная орбитальная диаграмма связей и варп-маршрутов вокруг выбранного узла. */
export function renderConstellationTab(nodeId, ctx) {
  const { A, nodes = {} } = ctx;
  const center = nodes[nodeId];
  if (!center) return ixNote("Нет данных о связях.");
  const isGM = isGmView();
  const links = (A.routes || [])
    .filter(r => (r.a === nodeId || r.b === nodeId) && (isGM || !r.gmOnly))
    .map(r => {
      const otherId = r.a === nodeId ? r.b : r.a;
      const other = nodes[otherId];
      if (!other) return null;
      const kd = ROUTE_KINDS[r.kind] || ROUTE_KINDS.stable;
      const est = travelEstimate(r, nodes, A);
      return { r, other, kd, est };
    })
    .filter(Boolean);

  if (!links.length) return ixNote("Известных варп-маршрутов из этой точки пока нет.");

  const W = 320, H = 224, cx = W / 2, cy = H / 2, R = 76;
  const lines = [];
  const dots = [];
  links.forEach((lk, idx) => {
    const ang = -Math.PI / 2 + (idx * Math.PI * 2) / links.length;
    const x = cx + Math.cos(ang) * R;
    const y = cy + Math.sin(ang) * R;
    const mx = (cx + x) * 0.5 + (-(y - cy)) * 0.14;
    const my = (cy + y) * 0.5 + (x - cx) * 0.14;
    const dash = lk.r.kind === "stable" ? "" : lk.r.kind === "unstable" ? "5 4" : "3 3";
    lines.push(`<path class="dx-con-arc" d="M${cx} ${cy} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}" stroke="${esc(lk.kd.color)}" ${dash ? `stroke-dasharray="${dash}"` : ""}/>`);
    const anchor = Math.cos(ang) > 0.35 ? "start" : Math.cos(ang) < -0.35 ? "end" : "middle";
    const lx = x + Math.cos(ang) * 14;
    const ly = y + Math.sin(ang) * 14 + (Math.abs(Math.cos(ang)) > 0.35 ? 3 : (Math.sin(ang) > 0 ? 7 : -2));
    dots.push(`<g class="dx-con-node" data-pick="${esc(lk.other.kind || "system")}" data-id="${esc(lk.other.id)}">
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="transparent"/>
      <circle class="n-ring" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" stroke="${esc(lk.kd.color)}"/>
      <circle class="n-core" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${esc(lk.kd.color)}"/>
      <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}">${esc(lk.other.name)}</text>
    </g>`);
  });

  const svg = `<div class="dx-con-wrap"><svg class="dx-con-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <circle class="dx-con-orb" cx="${cx}" cy="${cy}" r="${R}"/>
    <circle class="dx-con-orb inner" cx="${cx}" cy="${cy}" r="${(R * 0.52).toFixed(1)}"/>
    ${lines.join("")}
    <g class="dx-con-center">
      <circle class="c-halo" cx="${cx}" cy="${cy}" r="16"/>
      <circle class="c-ring" cx="${cx}" cy="${cy}" r="9"/>
      <circle class="c-core" cx="${cx}" cy="${cy}" r="3.6"/>
      <text x="${cx}" y="${cy + 23}" text-anchor="middle">${esc(center.name.toUpperCase())}</text>
    </g>
    ${dots.join("")}
  </svg></div>`;

  const rows = links.map(lk => `<a class="dx-con-row" data-pick="${esc(lk.other.kind || "system")}" data-id="${esc(lk.other.id)}">
    <span class="sw" style="background:${esc(lk.kd.color)}"></span>
    <span class="nm"><b>${esc(lk.other.name)}</b><small>${esc(lk.kd.label)}${lk.r.note ? ` · ${esc(lk.r.note)}` : ""}</small></span>
    <em class="eta">${lk.est ? `${esc(lk.est.formula)} сут.${lk.est.mult > 1 ? ` ×${lk.est.mult}` : ""}` : "—"}</em>
  </a>`).join("");

  return `${svg}<div class="dx-con-list">${rows}</div>`;
}

/** Вкладка «Хронология» (вертикальная золотая ось событий сектора или конкретного мира + правка ГМа). */
export function renderChronicleTab(scopeId, ctx, isGM = false) {
  const { A } = ctx;
  const activeEra = resolveActiveEra(A, D.eraId || "");
  const all = Array.isArray(A?.chronicle) ? A.chronicle : [];
  const items = all.filter(ev => {
    if (!ev || typeof ev !== "object") return false;
    if (!isGM && ev.gmOnly) return false;
    if (!scopeId) return !ev.targetId || ev.global;
    return ev.targetId === scopeId || ev.divider;
  });

  const timelineHtml = items.length
    ? `<div class="dx-tl">${items.map(ev => {
      if (ev.divider) {
        return `<div class="dx-tl-div"><span>++ ${esc(ev.title || ev.date || "ЭПОХА")} ++</span>${isGM ? `<a class="dx-tl-del" data-act="chron-del" data-id="${esc(ev.id)}" data-tooltip="Удалить разделитель"><i class="fa-solid fa-xmark"></i></a>` : ""}</div>`;
      }
      const isCurEra = activeEra && ev.era && ev.era === activeEra.id;
      return `<div class="dx-tl-item ${isCurEra ? "is-cur" : ""} ${ev.gmOnly ? "is-gm" : ""}">
        <span class="dx-tl-dot"></span>
        <div class="dx-tl-card">
          <div class="dx-tl-top">
            <span class="dx-tl-date">${esc(ev.date || "—")}</span>
            ${ev.gmOnly ? `<span class="dx-tl-gm">ГМ</span>` : ""}
            ${isGM ? `<a class="dx-tl-del" data-act="chron-del" data-id="${esc(ev.id)}" data-tooltip="Удалить событие"><i class="fa-solid fa-trash"></i></a>` : ""}
          </div>
          <b>${esc(ev.title || "")}</b>
          ${ev.text ? `<p>${esc(ev.text)}</p>` : ""}
        </div>
      </div>`;
    }).join("")}</div>`
    : ixNote(isGM ? "Хронология пока пуста — добавьте первую веху кампании ниже." : "Архивные записи по этой эпохе отсутствуют.");

  const addForm = isGM ? `<div class="dx-tl-add">
    <div class="dx-tl-add-h"><i class="fa-solid fa-feather-pointed"></i>Добавить веху хронологии</div>
    <div class="dx-tl-row2">
      <input type="text" data-chron-f="date" placeholder="999.M41 / 014.M42"/>
      <input type="text" data-chron-f="title" placeholder="Заголовок события…"/>
    </div>
    <textarea data-chron-f="text" rows="2" placeholder="Описание события (увидят игроки, если не скрыто)…"></textarea>
    <div class="dx-tl-opts">
      <label class="sx-check"><input type="checkbox" data-chron-f="divider"/><span>Разделитель эпохи</span></label>
      <label class="sx-check"><input type="checkbox" data-chron-f="gmOnly"/><span>Только ГМ</span></label>
    </div>
    <button type="button" class="go" data-act="chron-add" data-scope="${esc(scopeId || "")}"><i class="fa-solid fa-plus"></i>Записать в хронику</button>
  </div>` : "";

  return `${timelineHtml}${addForm}`;
}

/** Секция настройки эпох/фаз кампании для ГМа в инспекторе сектора. */
export function renderErasEditorSection(A) {
  const eras = sectorEras(A);
  if (!eras.length) {
    return ixSec("Эпохи и фазы кампании", `
      ${ixNote("Включите переключатель эпох (как «M41 До Трещины ↔ M42 Эпоха Разлома») — игроки и ГМ смогут переключать состояние сектора, силу варп-разломов и статусы миров.")}
      <div class="sx-btns">
        <button type="button" data-act="eras-enable-m41m42" class="go"><i class="fa-solid fa-hourglass-half"></i>Включить M41 / M42</button>
      </div>`, "выкл.");
  }
  const rows = eras.map((e, idx) => `<div class="dx-era-ed" data-era-idx="${idx}">
    <div class="dx-era-ed-top">
      <input type="text" data-era-f="code" data-era-id="${esc(e.id)}" value="${esc(e.code || "")}" placeholder="M42" class="code"/>
      <input type="text" data-era-f="label" data-era-id="${esc(e.id)}" value="${esc(e.label || "")}" placeholder="Название эпохи"/>
      ${eras.length > 1 ? `<a data-act="era-del" data-era-id="${esc(e.id)}" data-tooltip="Удалить фазу"><i class="fa-solid fa-trash"></i></a>` : ""}
    </div>
    <label class="sx-vis-rng"><span>Сила варп-разломов</span><input type="range" data-era-f="riftIntensity" data-era-id="${esc(e.id)}" min="0.1" max="1.6" step="0.05" value="${Number(e.riftIntensity ?? 1).toFixed(2)}"/><em>${Math.round(Number(e.riftIntensity ?? 1) * 100)}%</em></label>
  </div>`).join("");
  return ixSec("Эпохи и фазы кампании", `
    ${rows}
    <div class="sx-btns">
      <button type="button" data-act="era-add"><i class="fa-solid fa-plus"></i>Добавить фазу</button>
      <button type="button" data-act="eras-disable" class="bad"><i class="fa-solid fa-eye-slash"></i>Отключить эпохи</button>
    </div>`, `${eras.length} фаз`);
}

/** Секция статуса выбранной системы/мира в активной эпохе (для ГМа в режиме Правки). */
export function renderNodeEraStatusPicker(node, A) {
  const eras = sectorEras(A);
  if (!eras.length || !node) return "";
  const activeEra = resolveActiveEra(A, D.eraId || "");
  if (!activeEra) return "";
  const st = resolveEraNodeState(activeEra, node);
  return `<label class="sx-fld"><span>Статус в эпохе «${esc(activeEra.code || activeEra.label)}»</span>
    <select data-act="node-era-status" data-era-id="${esc(activeEra.id)}" data-node-id="${esc(node.id)}">
      ${Object.entries(ERA_STATUS_META).map(([sk, sd]) => `<option value="${sk}" ${sk === st.status ? "selected" : ""}>${esc(sd.label)}</option>`).join("")}
    </select>
  </label>`;
}

export { DEFAULT_ERAS_M41_M42 };
