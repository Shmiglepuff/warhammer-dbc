// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — инспектор правой панели (досье и режим правки).
// ════════════════════════════════════════════════════════════════════════

import {
  BODY_TYPES, SYSTEM_FEATURES, INHABITANTS, RESOURCE_TYPES, RESOURCE_ICONS,
  STAR_CLASSES, STAR_CONFIGS, SINGULARITY_STARS, EXOTIC_STARS
} from "../../constants/star-system.mjs";
import {
  BINARY_INTERACTION_MODES, WRECK_FACTION_ORDER, resolveWreckGlbUrl, normalizeGraveyardConfig
} from "../../constants/star-system-extended.mjs";
import {
  STAR_SIZE_MIN, STAR_SIZE_MAX, resolveStarAppearance
} from "../../constants/star-appearance.mjs";
import {
  renderStarClassOptionsHTML, renderStarColorPresetOptionsHTML
} from "../../sheets/star-system/star-generator-dialog.mjs";
import {
  SYSTEM_ZONE_KINDS, visibleSystemZones, resolveZoneColors
} from "../../constants/system-zones.mjs";
import { ownerInfo } from "../../constants/star-view.mjs";
import { SHIP_RELATIONS } from "../../constants/ship-tokens.mjs";
import { bodyDossierHTML, bodiesListHTML, systemZoneDossierHTML, keyWorlds, bodyIcon, canComplete } from "../sector-system.mjs";
import { fleetList, shipNavigator, navSkill } from "../sector-fleet.mjs";
import { ixFrame, ixSec, ixKpis, ixRow, ixNote, ixBadge } from "../sector-ix.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  STAR_COLOR, FACTION, PALETTE, ZONE_PALETTE, ZONE_KINDS, ROUTE_KINDS,
  CANVAS_PRESETS, MIN_W, MAX_W, MIN_H, MAX_H,
  D, editing, plural, atlasSize, distScale, rawEnvelope, activeAtlasId, findAtlasIdForShip, isProtectorateEnabled, getActiveCampaignTabMeta
} from "./state-storage.mjs";
import { inPoly, dist, bbox } from "./geometry.mjs";
import { travelEstimate, regionList, activeCommandShip } from "./systems-ctx.mjs";
import { worldJournals } from "./journal-import.mjs";
import { starAnimUrl, NEBULA_VARIANTS, XENOS_VARIANTS, TERRITORY_VARIANTS } from "./map-backdrop.mjs";
import { VISUAL_PRESETS, ERA_STATUS_META, resolveVisualPalette, resolveActiveEra, resolveEraNodeState } from "./holo-visual.mjs";
import {
  renderClearanceBar, renderPlanetHero3D, renderMetaGrid, renderLoreProse,
  renderConstellationTab, renderChronicleTab, renderErasEditorSection, renderNodeEraStatusPicker
} from "./dossier-widgets.mjs";
import { renderSystemEditorPanel, renderSystemZoneEditorHTML } from "./system-editor.mjs";
import { STAR_FILTER } from "./system-look.mjs";
import {
  STRUCTURE_SECTOR_MODEL_IDS, readExplicitSectorModelFlag,
  resolveSectorModelId, resolveBodySectorModelId, sectorModelUrl, sectorModelPreviewUrl
} from "./sector-models.mjs";
import { resolveDiverseBodySpec, resolveGlbModelUrl } from "./system3d/specs.mjs";

const SECTOR_CREST_ART = globalThis.foundry?.utils?.getRoute?.("systems/warhammer-dbc/assets/rogue-trader/sector/map-crest-sector.webp")
  ?? "/systems/warhammer-dbc/assets/rogue-trader/sector/map-crest-sector.webp";

function chipList(arr) { return arr.length ? `<div class="sx-chips">${arr.join("")}</div>` : ""; }

function resChips(res, limit = 13) {
  const list = Object.entries(res || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, limit);
  if (!list.length) return ixNote("Сведений о ресурсах нет.");
  return `<div class="sx-res">${list.map(([k, v]) => `<span data-tooltip="${RESOURCE_TYPES[k].label}"><img src="${RESOURCE_ICONS[k]}" alt=""/><small>${RESOURCE_TYPES[k].label}</small><b>${v}</b></span>`).join("")}</div>`;
}

const colorInput = (f, val) =>
  `<span class="sx-colors">${PALETTE.map(c => `<a class="${c === val ? "on" : ""}" data-color="${c}" data-f="${f}" style="background:${c}"></a>`).join("")}</span>`;

/** Компактный блок настройки положения, изгиба и поворота подписи прямо в инспекторе. */
function labelPoseEditorHTML({ curveField = "labelCurve", angleField = "labelAngle", curve = 0, angle = 0, hasCustom = false, defaultCurve = 0, locked = false }) {
  const cVal = Number.isFinite(Number(curve)) ? Math.round(Number(curve)) : defaultCurve;
  const aVal = Number.isFinite(Number(angle)) ? Math.round(Number(angle)) : 0;
  const dis = locked ? "disabled" : "";
  const hint = locked
    ? "Подпись заморожена — её нельзя случайно сдвинуть, изогнуть или повернуть на карте."
    : "Подпись двигается только когда объект выбран. На карте: тяните само название (или ✥) — сдвинуть, зелёный ромб ◆ — изогнуть дугой, золотой кружок — повернуть.";
  return `<div class="sx-fld sx-lbl-pose">
    <label class="sx-check sx-lbl-lock" data-tooltip="Запретить перетаскивание, изгиб и поворот подписи на карте"><input type="checkbox" data-f="labelLocked" ${locked ? "checked" : ""}/><span><i class="fa-solid ${locked ? "fa-lock" : "fa-lock-open"}"></i>Заморозить подпись на карте</span></label>
    <div class="sx-ed-wrow"><span>Изгиб подписи</span><b data-lbl-readout="${curveField}">${cVal > 0 ? `+${cVal}` : cVal}</b></div>
    <input type="range" data-f="${curveField}" min="-90" max="90" step="1" value="${cVal}" ${dis}/>
    <div class="sx-ed-wrow"><span>Поворот подписи</span><b data-lbl-readout="${angleField}">${aVal}°</b></div>
    <input type="range" data-f="${angleField}" min="-180" max="180" step="1" value="${aVal}" ${dis}/>
    <div class="sx-btns">
      <button type="button" data-act="reset-label-pose" ${hasCustom && !locked ? "" : "disabled"} data-tooltip="Вернуть стандартное положение, изгиб и поворот подписи"><i class="fa-solid fa-rotate-left"></i>Сбросить подпись</button>
    </div>
    ${ixNote(hint)}
  </div>`;
}

/** Иконка звезды для строк и шапок (реальный вращающийся спектральный RGBA WebP или пустотный маркер). */
export const starIco = (cls, big = false, starOpts = null) => {
  const sc = cls || "yellowDwarf";
  if (sc === "starless") {
    const rift = !!starOpts?.hasWarpRift;
    const col = rift ? "#e84a94" : "#6a88b4";
    return `<span class="ix-star ix-star-void ${rift ? "is-rift" : ""} ${big ? "big" : ""}" style="--c:${col}"><i class="fa-solid ${rift ? "fa-hurricane" : "fa-circle-half-stroke"}"></i></span>`;
  }
  const col = starOpts?.starColor || STAR_COLOR[sc] || "#e9c46a";
  const rawFlt = (starOpts && "starFilter" in starOpts) ? starOpts.starFilter : STAR_FILTER[sc];
  const flt = rawFlt && rawFlt !== "none" ? ` style="filter:${rawFlt}"` : "";
  return `<span class="ix-star ix-star-gif k-${esc(sc)} ${big ? "big" : ""}" style="--c:${esc(col)}"><img src="${starAnimUrl(sc)}"${flt} alt="" draggable="false"/></span>`;
};

const sysRow = (s, meta) => ixRow({
  icon: starIco(s.starClass, false, s),
  name: `${s.key || s.capital ? "✦ " : ""}${s.name}`,
  meta,
  data: { pick: "system", id: s.id },
  on: D.sel?.kind === "system" && D.sel.id === s.id,
  cls: s.lost ? "lost" : "",
  q: s.name.toLowerCase()
});

/** Ключ досье → активная вкладка. */
const tabOf = key => D.itab?.[key];

/** Путь «Сектор › …» для шапок. */
function crumbSector(ctx) { return { label: ctx.sectorName, data: { act: "ix-home" } }; }

export function renderInspector(ctx) {
  const { A, byId } = ctx;
  const s = D.sel;
  if (s?.kind === "ship") { const f = fleetList(A).find(x => x.id === s.id); if (f) return inspShip(f, ctx); }
  if (D.layer === "system" && byId[D.sysId]) {
    const actor = game.actors.get(D.sysId), b = D.body && actor?.items.get(D.body);
    const sysEdHtml = editing() ? renderSystemEditorPanel(actor, b || null) : "";
    if (b) {
      const maskedBody = !game.user.isGM && !b.system?.scouted && !!b.system?.signal;
      const bt = b.system?.bodyType || "planet";
      const hasSphereHero = !maskedBody && ["planet", "planetoid", "moon", "gasGiant", "star", "warpRift"].includes(bt);
      const bodyModelId = (!maskedBody && !hasSphereHero) ? resolveBodySectorModelId(b) : null;
      let heroGlbUrl = bodyModelId ? sectorModelUrl(bodyModelId) : "";
      let heroGlbLodUrl = bodyModelId ? sectorModelUrl(bodyModelId, { lod: true }) : "";
      const heroPreviewUrl = bodyModelId ? sectorModelPreviewUrl(bodyModelId) : "";
      if (!maskedBody && !heroGlbUrl && !hasSphereHero) {
        if (bt === "shipGraveyard") {
          const gCfg = normalizeGraveyardConfig(b.system?.graveyard, 1001);
          const topFac = WRECK_FACTION_ORDER.slice().sort((a, c) => (gCfg.pcts[c] || 0) - (gCfg.pcts[a] || 0))[0] || "imperial";
          heroGlbUrl = resolveWreckGlbUrl(topFac);
        } else if (["station", "derelict", "warpGate", "anomaly", "asteroidCluster"].includes(bt)) {
          const divSpec = resolveDiverseBodySpec(b, 0, 1);
          heroGlbUrl = resolveGlbModelUrl(divSpec.kind, divSpec.variantIdx) || "";
        }
      }
      const heroInnerHtml = (hasSphereHero || heroGlbUrl)
        ? renderPlanetHero3D({
          id: b.id, name: b.name, bodyType: bt, starClass: b.system.starClass,
          starColorPreset: b.system.starColorPreset, starCustomColor: b.system.starCustomColor, starSize: b.system.starSize,
          worldClass: b.system.worldClass, worldEnv: b.system.worldEnv, climate: b.system.climate,
          bodySize: b.system.bodySize, riftTier: b.system.riftTier,
          shattered: Boolean(b.system.shattered || b.system.worldClass === "shattered"),
          atmosphereType: b.system.atmosphereType, habitability: b.system.habitability,
          description: b.system.description, orbitalFeatures: b.system.orbitalFeatures
        }, { asStar: bt === "star", previewSize: bt === "star", glbUrl: heroGlbUrl, glbLodUrl: heroGlbLodUrl, previewUrl: heroPreviewUrl })
        : "";
      const heroHtml = heroInnerHtml ? `<div class="dx-body-hero">${heroInnerHtml}</div>` : "";
      return sysEdHtml + heroHtml + bodyDossierHTML(b, {
        isGM: game.user.isGM, actor, ships: fleetList(A),
        sectorName: ctx.sectorName, tab: tabOf("body"), region: byId[D.sysId].region
      });
    }
    if (D.sysZoneId && actor) {
      const z = visibleSystemZones(actor, game.user.isGM).find(item => item.id === D.sysZoneId);
      if (z) {
        return sysEdHtml + systemZoneDossierHTML(z, {
          isGM: game.user.isGM, actor, sectorName: ctx.sectorName,
          inlineEditorHtml: editing() ? renderSystemZoneEditorHTML(z) : ""
        });
      }
    }
    return sysEdHtml + inspSystem(byId[D.sysId], ctx);
  }
  if (s?.kind === "system" && byId[s.id]) return inspSystem(byId[s.id], ctx);
  const list = { subsector: A.subsectors, sector: A.sectors, zone: A.zones, route: A.routes, label: A.labels, world: A.worlds }[s?.kind];
  const obj = list?.find(x => x.id === s.id);
  if (obj && (game.user.isGM || !obj.gmOnly)) {
    if (s.kind === "subsector" || s.kind === "sector") return inspRegion(obj, s.kind, ctx);
    if (s.kind === "zone") return inspZone(obj, ctx);
    if (s.kind === "route") return inspRoute(obj, ctx);
    if (s.kind === "label") return inspLabel(obj, ctx);
    if (s.kind === "world") return inspWorld(obj, ctx);
  }
  return inspOverview(ctx);
}

// ── Сектор (ничего не выбрано) ───────────────────────────────────────────
function inspOverview(ctx) {
  const { A, systems, sectorName } = ctx;
  const isGM = game.user.isGM, ed = editing();
  const sec = A.sectors.find(x => isGM || !x.gmOnly);
  const placed = systems.filter(s => s.pos);
  const fleet = fleetList(A);
  const facCount = {};
  for (const s of placed) for (const f of s.inhabitants) if (FACTION[f] && (isGM || f !== "heretics")) facCount[f] = (facCount[f] || 0) + 1;
  const facs = Object.entries(facCount).sort((a, b) => b[1] - a[1]);
  const facTot = facs.reduce((n, [, c]) => n + c, 0) || 1;
  const presence = facs.length
    ? `<div class="ix-bar">${facs.map(([f, n]) => `<i style="--c:${FACTION[f].color};flex:${n}" data-tooltip="${FACTION[f].label}: ${n}"></i>`).join("")}</div>
       <div class="ix-legend">${facs.map(([f, n]) => `<span style="--c:${FACTION[f].color}"><i></i>${FACTION[f].label}<b>${Math.round(n / facTot * 100)}%</b></span>`).join("")}</div>`
    : "";
  const subCards = A.subsectors.filter(s => isGM || !s.gmOnly).map(s => {
    const inside = placed.filter(x => x.region === s.name);
    const hab = inside.reduce((n, x) => n + (x.habitable || 0), 0);
    const key = inside.filter(x => x.key || x.capital).map(x => x.name)[0];
    return `<a class="ix-card" data-pick="subsector" data-id="${s.id}" style="--c:${s.color || "#9c8a5a"}"><b>${esc(s.name)}</b><small>${inside.length} ${plural(inside.length, "система", "системы", "систем")} · ${hab} обит.</small>${key ? `<em>✠ ${esc(key)}</em>` : ""}</a>`;
  }).join("");
  const zoneRowsHtml = list => list.map(z => {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    const ownerBit = z.kind === "territory" && z.owner ? ` · ${z.owner}` : "";
    return ixRow({
      icon: `<i class="fa-solid ${kd.icon}" style="color:${z.color || kd.color}"></i>`,
      name: z.name || kd.label,
      meta: `${kd.label}${ownerBit}${z.gmOnly ? " · ГМ" : ""}`,
      data: { pick: "zone", id: z.id }
    });
  }).join("");
  const visZones = (A.zones || []).filter(z => isGM || !z.gmOnly)
    .slice().sort((a, b) => (a.name || "").localeCompare(b.name || "", "ru"));
  const visTerritories = visZones.filter(z => z.kind === "territory");
  const visHazZones = visZones.filter(z => z.kind !== "territory");
  const empty = !A.sectors.length && !A.subsectors.length && !placed.length;
  const protOn = isProtectorateEnabled();
  const tabMain = `
    ${sec?.desc ? `<div class="sx-desc">${esc(sec.desc)}</div>` : ""}
    ${empty ? ixNote(isGM ? `Карта пуста. Включите <b>«Редактор карты»</b>: нарисуйте сектор и субсекторы, поставьте системы — или импортируйте сектор из журнала.` : "Картографы ещё не нанесли этот сектор на карту.", "call") : ""}
    ${ixKpis([
      { v: placed.length, l: plural(placed.length, "система", "системы", "систем") },
      { v: placed.reduce((n, s) => n + (s.habitable || 0), 0), l: "обитаемых" },
      protOn ? { v: placed.filter(s => s.prot).length, l: "протекторат", tip: "Систем в протекторате" } : null,
      { v: fleet.length, l: "кораблей" }
    ].filter(Boolean))}
    ${ixSec("Присутствие", presence)}
    ${ixSec("Субсекторы", subCards ? `<div class="ix-cards">${subCards}</div>` : ixNote("Субсекторы не нанесены."))}
    ${visTerritories.length ? ixSec("Территории и владения", zoneRowsHtml(visTerritories), String(visTerritories.length)) : ""}
    ${visHazZones.length ? ixSec("Космические зоны и угрозы", zoneRowsHtml(visHazZones), String(visHazZones.length)) : ""}
    ${isGM && !ed ? ixSec("Перенос между мирами", `${ixNote("Выгрузите карту сектора, Паутину и звёздные системы в JSON-файл — или загрузите готовый файл из другого мира Foundry.")}
      <div class="sx-btns">
        <button type="button" data-act="atlas-export"><i class="fa-solid fa-file-export"></i>Экспорт JSON…</button>
        <button type="button" data-act="atlas-import" class="go"><i class="fa-solid fa-file-import"></i>Импорт JSON…</button>
      </div>`) : ""}`;
  // Системы — группами по субсекторам, с поиском
  const groups = {};
  const q = (D.ixq || "").trim().toLowerCase();
  for (const s of placed) if (!q || s.name.toLowerCase().includes(q)) (groups[s.region || "— вне субсекторов —"] ??= []).push(s);
  const tabSys = `<label class="ix-filter"><i class="fa-solid fa-magnifying-glass"></i><input type="text" data-ix-filter placeholder="Найти систему…" value="${esc(D.ixq || "")}"/></label>
    ${Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0], "ru")).map(([g, list]) => {
      const col = A.subsectors.find(x => x.name === g)?.color || "#6a6458";
      return `<details class="ix-grp" open style="--c:${col}"><summary><i class="sw"></i>${esc(g)}<em>${list.length}</em></summary>
        ${list.map(s => sysRow(s, s.lost ? "☠ потерян" : s.habitable ? `${s.habitable} обит.` : "")).join("")}</details>`;
    }).join("") || ixNote("Нет систем на карте.")}`;
  const tabFleet = fleet.length
    ? fleet.map(f => ixRow({
      icon: `<i class="fa-solid fa-shuttle-space" style="color:${f.color}"></i>`,
      name: f.name,
      meta: f.inWarp ? "в варпе" : esc(ctx.byId[f.sys]?.name || "—"),
      data: { "pick-ship": f.id }
    })).join("")
    : ixNote(isGM ? "Кораблей на карте нет. Откройте систему → вкладка «Пути» → «Поставить сюда»." : "Ваших кораблей на карте нет.");
  const unplaced = isGM ? systems.filter(s => !s.pos) : [];
  const otherUnplaced = isGM ? (ctx.otherSectorUnplaced || []) : [];
  const nEmpty = isGM ? systems.filter(s => canComplete(s.actor)).length : 0;
  const js = ed ? worldJournals() : [];
  const { w: mapW, h: mapH } = atlasSize(A);
  const atlases = ctx.atlases || [];
  const activeMeta = ctx.activeMeta || { primary: true, gmOnly: false };
  const vis = resolveVisualPalette(A.visual, sec?.name || sectorName);
  const visSection = ixSec("Внешний вид гололита (3D)", `
      <label class="sx-fld"><span>Палитра космоса</span>
        <select data-vis-f="preset">
          ${Object.entries(VISUAL_PRESETS).map(([pk, pd]) => `<option value="${pk}" ${pk === vis.preset ? "selected" : ""}>${esc(pd.label)}</option>`).join("")}
        </select>
      </label>
      <div class="sx-vis-colors">
        <label class="sx-vis-col"><span>Ядро</span><input type="color" data-vis-f="coreColor" value="${esc(vis.coreHex)}"/>${A.visual?.coreColor ? `<a data-act="vis-color-clear" data-key="coreColor" data-tooltip="Сбросить к пресету"><i class="fa-solid fa-rotate-left"></i></a>` : ""}</label>
        <label class="sx-vis-col"><span>Рукава</span><input type="color" data-vis-f="armColor" value="${esc(vis.armHex)}"/>${A.visual?.armColor ? `<a data-act="vis-color-clear" data-key="armColor" data-tooltip="Сбросить к пресету"><i class="fa-solid fa-rotate-left"></i></a>` : ""}</label>
        <label class="sx-vis-col"><span>Разлом</span><input type="color" data-vis-f="riftColor" value="${esc(vis.riftHex)}"/>${A.visual?.riftColor ? `<a data-act="vis-color-clear" data-key="riftColor" data-tooltip="Сбросить к пресету"><i class="fa-solid fa-rotate-left"></i></a>` : ""}</label>
      </div>
      <div class="sx-vis-sliders">
        <label class="sx-vis-rng"><span>Плотность звёзд</span><input type="range" data-vis-f="starDensity" min="0.3" max="1.8" step="0.05" value="${vis.starDensity.toFixed(2)}"/><em>${Math.round(vis.starDensity * 100)}%</em></label>
        <label class="sx-vis-rng"><span>Яркость туманности</span><input type="range" data-vis-f="nebulaGain" min="0" max="1.8" step="0.05" value="${vis.nebulaGain.toFixed(2)}"/><em>${Math.round(vis.nebulaGain * 100)}%</em></label>
        <label class="sx-vis-rng"><span>Спиральность</span><input type="range" data-vis-f="spiralGain" min="0" max="1.5" step="0.05" value="${vis.spiralGain.toFixed(2)}"/><em>${Math.round(vis.spiralGain * 100)}%</em></label>
        <label class="sx-vis-rng"><span>Свечение Bloom</span><input type="range" data-vis-f="bloom" min="0" max="1.5" step="0.05" value="${vis.bloom.toFixed(2)}"/><em>${Math.round(vis.bloom * 100)}%</em></label>
        <label class="sx-vis-rng"><span>Наклон камеры (3D)</span><input type="range" data-vis-f="tilt" min="25" max="89" step="1" value="${Math.round(vis.tilt)}"/><em>${Math.round(vis.tilt)}°</em></label>
        <label class="sx-vis-rng"><span>Поворот угла</span><input type="range" data-vis-f="yaw" min="-60" max="60" step="1" value="${Math.round(vis.yaw)}"/><em>${Math.round(vis.yaw)}°</em></label>
      </div>
      <label class="sx-check"><input type="checkbox" data-vis-f="grid" ${vis.grid ? "checked" : ""}/><span>Навигационная сетка</span></label>
      <div class="sx-btns">
        <button type="button" data-act="vis-reseed" data-tooltip="Сгенерировать новый уникальный рисунок звёзд и туманности для сектора"><i class="fa-solid fa-dice"></i>Новый космос</button>
        <button type="button" data-act="vis-reset" data-tooltip="Сбросить внешний вид сектора к стандарту"><i class="fa-solid fa-rotate-left"></i>Сбросить вид</button>
      </div>`, `#${vis.seed}`);
  const erasSection = renderErasEditorSection(A);
  const tabEdit = ed ? `
    ${ixSec("Сектор", `<label class="sx-fld"><span>Название сектора</span><input type="text" data-sector-f="name" value="${esc(sec?.name || sectorName)}"/></label>
      <label class="sx-fld"><span>Подзаголовок картуша</span><input type="text" data-sector-f="subtitle" value="${esc(sec?.subtitle || "")}" placeholder="Империум Нигилус · Сегментум Обскурус"/></label>
      <label class="sx-fld"><span>Описание (видят игроки)</span><textarea data-sector-f="desc" rows="3">${esc(sec?.desc || "")}</textarea></label>
      <label class="sx-check"><input type="checkbox" data-sector-f="gmOnly" ${activeMeta.gmOnly ? "checked" : ""}/><span>Скрыть сектор от игроков</span></label>
      <div class="sx-btns">
        <button type="button" data-act="atlas-new"><i class="fa-solid fa-plus"></i>Новый сектор</button>
        ${!activeMeta.primary ? `<button type="button" data-act="atlas-primary" data-tooltip="Сделать этот сектор основным в мире"><i class="fa-solid fa-star"></i>Сделать основным</button>` : ""}
        ${atlases.length > 1 ? `<button type="button" data-act="atlas-delete" class="bad" data-tooltip="Удалить карту сектора (акторы систем останутся в мире)"><i class="fa-solid fa-trash"></i>Удалить сектор</button>` : ""}
      </div>`)}
    ${visSection}
    ${erasSection}
    ${ixSec("Размер карты", `
      <div class="sx-size-presets">
        ${CANVAS_PRESETS.map(p => `<button type="button" class="${p.w === mapW && p.h === mapH ? "on" : ""}" data-act="atlas-resize-preset" data-w="${p.w}" data-h="${p.h}" data-tooltip="${esc(p.label)}: ${p.w} × ${p.h} (${esc(p.hint)})"><b>${esc(p.label)}</b><small>${p.w}×${p.h} · ${esc(p.hint)}</small></button>`).join("")}
      </div>
      <div class="sx-size-row">
        <label class="sx-fld"><span>Ширина</span><input type="number" data-f="mapW" min="${MIN_W}" max="${MAX_W}" step="100" value="${mapW}"/></label>
        <label class="sx-fld"><span>Высота</span><input type="number" data-f="mapH" min="${MIN_H}" max="${MAX_H}" step="100" value="${mapH}"/></label>
      </div>
      <label class="sx-fld"><span>При изменении размера</span>
        <select data-f="resizeMode">
          <option value="center" selected>Центрировать содержимое (поля вокруг)</option>
          <option value="scale">Пропорционально растянуть / сжать всё</option>
          <option value="topleft">Оставить в левом верхнем углу</option>
        </select>
      </label>
      <div class="sx-btns sx-size-actions">
        <button type="button" data-act="atlas-resize"><i class="fa-solid fa-up-right-and-down-left-from-center"></i>Применить размер</button>
      </div>`, `${mapW} × ${mapH}`)}
    ${ixSec("Расстановка", `${ixNote("Раздвинуть слишком тесные системы внутри их субсекторов (маршруты и подписи сохраняются).")}
      <div class="sx-btns"><button type="button" data-act="relax"><i class="fa-solid fa-up-right-and-down-left-from-center"></i>Разредить звёзды</button>
      <button type="button" data-act="auto-place"><i class="fa-solid fa-wand-magic-sparkles"></i>Расставить «не на карте»</button></div>`)}
    ${!protOn ? ixSec("Протекторат отключён", `
      ${ixNote("Консоль Протектората скрыта на карте сектора. Включите её снова, если вашей кампании потребуются колонии, контракты и Фактор Прибыли.")}
      <div class="sx-btns"><button type="button" data-act="prot-enable" class="go"><i class="fa-solid fa-crown"></i>Основать / вернуть Протекторат</button></div>`) : ""}
    ${ixSec("Перенос между мирами", `${ixNote("Экспорт сохраняет сектор(ы), субсекторы, зоны, маршруты, эпохи, хронику, Паутину (с 3D-диорамами) и актёры звёздных систем со всеми планетами. При импорте все ID перепривяжутся к новому миру.")}
      <div class="sx-btns">
        <button type="button" data-act="atlas-export"><i class="fa-solid fa-file-export"></i>Экспорт JSON…</button>
        <button type="button" data-act="atlas-import" class="go"><i class="fa-solid fa-file-import"></i>Импорт JSON…</button>
      </div>`)}
    ${ixSec("Готовые атласы и очистка", `${ixNote("«Галактика Империума» создаётся отдельным атласом и не затрагивает ваш текущий сектор. «Очистить карту» стирает контуры и расстановку активного сектора (акторы систем сохраняются).")}
      <div class="sx-btns">
        <button type="button" data-act="preset-imperium" class="go" data-tooltip="Открыть обзорный 3D-атлас «Галактика Империума» (5 Сегментумов, 44 канонических мира, M41/M42, Око Ужаса и Цикатрикс) отдельным слотом"><i class="fa-solid fa-globe"></i>Галактика Империума (M41/M42)</button>
        <button type="button" data-act="preset-silence-reach" data-tooltip="Развернуть готовый проработанный сектор «Предел Безмолвия» (М42, Восточный край Империума Нигилус, 4 субсектора, 19 систем)"><i class="fa-solid fa-moon"></i>Сектор «Предел Безмолвия»</button>
        <button type="button" data-act="clear-map" class="bad"><i class="fa-solid fa-broom"></i>Очистить карту…</button>
      </div>`)}
    ${ixSec("Не на карте", `${unplaced.length ? unplaced.map(s => `<a class="ix-row ${D.placing === s.id ? "on" : ""}" data-place="${s.id}" data-tooltip="Нажмите и кликните по карте">${starIco(s.starClass, false, s)}<span class="nm">${esc(s.name)}</span><em>${esc(s.region || "—")}</em></a>`).join("") : ixNote("Все системы сектора на карте.")}
      ${otherUnplaced.length ? `<details class="ix-grp sx-other-unplaced"><summary>Другие секторы (не на карте)<em>${otherUnplaced.length}</em></summary>
        ${otherUnplaced.map(s => `<a class="ix-row ${D.placing === s.id ? "on" : ""}" data-place="${s.id}" data-tooltip="Нажмите и кликните по карте (${esc(s.sector)})">${starIco(s.starClass, false, s)}<span class="nm">${esc(s.name)}</span><em>${esc(s.sector || s.region || "—")}</em></a>`).join("")}</details>` : ""}`, String(unplaced.length))}
    ${nEmpty ? ixSec("Пустые системы", `${ixNote("Звезда и главный мир без окружения: генератор листа достроит планеты, луны, пояса, станции и сигналы; главный мир получит физику, десятину, ресурсы, оборону и улучшения.")}
      <div class="sx-btns"><button type="button" data-act="complete-all"><i class="fa-solid fa-wand-magic-sparkles"></i>Достроить все (${nEmpty})</button></div>`, String(nEmpty)) : ""}
    ${js.length ? ixSec("Импорт из журнала", `${ixNote("Миры журнала («N. Имя · Тип: · Население: · Пояснение:») станут системами; страницы — субсекторами; пояснения — в заметки Мастера.")}
      <label class="sx-fld"><span>Журнал</span><select data-imp-journal>${js.map(j => `<option value="${j.id}">${esc(j.name)}</option>`).join("")}</select></label>
      <div class="sx-btns"><button type="button" data-act="import-journal"><i class="fa-solid fa-file-import"></i>Импортировать</button></div>`) : ""}` : null;
  return ixFrame({
    key: "sector", kind: "sector", icon: `<span class="ix-seal ix-seal-art"><img src="${esc(SECTOR_CREST_ART)}" alt=""/></span>`, title: sec?.name || sectorName,
    sub: sec?.subtitle || "Имперская картографическая проекция",
    badges: [unplaced.length ? ixBadge(`Не на карте: ${unplaced.length}`, "dim", "fa-map-pin") : ""],
    acts: [{ act: "map-fit", icon: "fa-expand", label: "Вся карта" }, protOn ? (() => { const cm = getActiveCampaignTabMeta(); return { act: "tab-prot", icon: cm.icon, label: cm.tabLabel }; })() : null].filter(Boolean),
    tabs: [
      ed ? { key: "edit", label: "Правка", icon: "fa-pen-ruler", html: tabEdit } : null,
      { key: "main", label: "Обзор", icon: "fa-scroll", html: tabMain },
      { key: "sys", label: "Системы", icon: "fa-sun", count: placed.length + (A.worlds || []).filter(w => isGM || !w.gmOnly).length, html: tabSys },
      { key: "chron", label: "Хроника", icon: "fa-hourglass-half", count: (A.chronicle || []).filter(c => !c.divider && (isGM || !c.gmOnly)).length || null, html: renderChronicleTab("", ctx, isGM) },
      { key: "fleet", label: "Флот", icon: "fa-shuttle-space", count: fleet.length, html: tabFleet }
    ], tab: tabOf("sector")
  });
}

// ── Звёздная система ─────────────────────────────────────────────────────
function inspSystem(s, ctx) {
  const { A } = ctx;
  const isGM = game.user.isGM, ed = editing();
  const counts = Object.entries(s.counts || {}).filter(([kk, n]) => n > 0 && kk !== "star")
    .map(([kk, n]) => `<span data-tooltip="${BODY_TYPES[kk]?.label || kk}"><i>${BODY_TYPES[kk]?.icon || "•"}</i>${n}</span>`).join("");
  const inh = (s.inhabitants || []).filter(kk => isGM || kk !== "heretics");
  const sub = A.subsectors.find(x => x.name === s.region);
  const worlds = keyWorlds(s.actor, isGM);
  const here = fleetList(A).filter(f => f.sys === s.id);
  const inLayer = D.layer === "system" && D.sysId === s.id;
  const activeEra = resolveActiveEra(A, D.eraId);
  const eraSt = resolveEraNodeState(activeEra, s);
  const eraMeta = ERA_STATUS_META[eraSt.status] || ERA_STATUS_META.intact;
  const heroBody = worlds[0];
  const heroIsStar = !heroBody && (SINGULARITY_STARS.has(s.starClass) || EXOTIC_STARS.has(s.starClass));
  const heroSrc = heroBody
    ? { id: heroBody.id, name: heroBody.name, bodyType: heroBody.system.bodyType, worldClass: heroBody.system.worldClass, worldEnv: heroBody.system.worldEnv, climate: heroBody.system.climate, shattered: Boolean(heroBody.system.shattered || heroBody.system.worldClass === "shattered"), atmosphereType: heroBody.system.atmosphereType, habitability: heroBody.system.habitability, role: s.role, starClass: s.starClass, starColorPreset: s.starColorPreset, starCustomColor: s.starCustomColor, starSize: s.starSize, description: heroBody.system.description, orbitalFeatures: heroBody.system.orbitalFeatures }
    : { id: s.id, name: s.name, role: s.role, starClass: s.starClass, starColorPreset: s.starColorPreset, starCustomColor: s.starCustomColor, starSize: s.starSize, bodyType: heroIsStar ? "star" : "" };
  const sysModelId = resolveSectorModelId(s, A) || (heroBody ? resolveBodySectorModelId(heroBody) : null);
  const heroHtml = renderPlanetHero3D(heroSrc, {
    era: activeEra,
    lost: eraSt.lost,
    asStar: heroIsStar,
    previewSize: heroIsStar,
    refCode: `REF // ${String(s.id || "SYS").slice(0, 6).toUpperCase()}`,
    caption: heroBody ? `Главный мир: ${heroBody.name}` : "",
    glbUrl: sysModelId ? sectorModelUrl(sysModelId) : "",
    glbLodUrl: sysModelId ? sectorModelUrl(sysModelId, { lod: true }) : "",
    previewUrl: sysModelId ? sectorModelPreviewUrl(sysModelId) : ""
  }) + renderClearanceBar();
  const metaHtml = renderMetaGrid([
    { label: "Субсектор", value: s.region || "Вне субсектора" },
    { label: "Присутствие", value: inh.length ? inh.map(kk => INHABITANTS[kk]).slice(0, 2).join(", ") : "Неизвестно" },
    { label: "Тела / Обитаемые", value: `${s.total || 0} / ${s.habitable || 0}` },
    { label: activeEra ? `Статус · ${activeEra.code || activeEra.label}` : "Статус", value: eraSt.statusText || eraMeta.label, color: eraMeta.color }
  ]);
  const tabMain = `
    ${metaHtml}
    ${renderLoreProse(s.desc)}
    ${counts ? `<div class="sx-counts">${counts}</div>` : ""}
    ${ixSec("Миры", worlds.map(b => {
      const own = ownerInfo(b.system);
      return ixRow({
        icon: bodyIcon(b, isGM),
        name: b.name,
        meta: `${own ? `<i class="own-dot own-${own.key}"></i>` : ""}${esc(b.system.presence || b.system.population?.size || "")}`,
        data: { "sv-body": b.id, sys: s.id },
        on: D.body === b.id
      });
    }).join(""))}
    ${ixSec("Власть и присутствие", inh.length ? chipList(inh.map(kk => `<span class="sx-fac" style="--c:${FACTION[kk]?.color || "#9c8a5a"}">${INHABITANTS[kk]}</span>`)) : "")}
    ${ixSec("Особенности", (s.features || []).length ? chipList((s.features || []).map(kk => `<span class="sx-feat f-${kk}">${SYSTEM_FEATURES[kk]}</span>`)) : "")}
    ${(() => {
      const sZones = visibleSystemZones(s.actor, isGM);
      if (!sZones.length && !isGM) return "";
      const rows = sZones.map(z => {
        const kCfg = SYSTEM_ZONE_KINDS[z.kind] || SYSTEM_ZONE_KINDS.nebula;
        const cols = resolveZoneColors(z);
        return ixRow({
          icon: `<span class="sx-zico-dot" style="--zc:${cols.primaryHex}">${esc(kCfg.icon)}</span>`,
          name: `${esc(z.name)}${z.hidden ? " [СКР]" : ""}`,
          meta: `${esc(kCfg.short)} · Ур.${z.intensity}`,
          data: { syszone: z.id, sys: s.id },
          on: D.sysZoneId === z.id
        });
      }).join("");
      const addBtn = isGM ? `<div class="sx-btns"><button type="button" data-act="sys-zone-add" data-sys="${esc(s.id)}"><i class="fa-solid fa-cloud-bolt"></i>+ Добавить зону / туманность</button></div>` : "";
      return ixSec("Внутренние зоны и поля", (rows || ixNote("Крупных радиационных зон и туманностей нет.")) + addBtn, sZones.length ? String(sZones.length) : "");
    })()}`;
  const tabBodies = bodiesListHTML(s.actor, isGM, D.body, s.id);
  const tabRes = ixSec("Ресурсы", resChips(s.res), isGM ? "" : "разведанные");
  const tabWays = `
    ${ixSec("Орбитальная схема связей", renderConstellationTab(s.id, ctx))}
    ${ixSec("Корабли у системы", here.map(f => ixRow({
      icon: `<i class="fa-solid fa-shuttle-space" style="color:${f.color}"></i>`,
      name: f.name,
      meta: esc((() => {
        if (!f.body) return "точка Мандевилля";
        const b = s.actor.items.get(f.body);
        if (!b) return "";
        return (!isGM && b.system?.signal && !b.system?.scouted) ? "Неопознанный сигнал" : b.name;
      })()),
      data: { "pick-ship": f.id }
    })).join(""))}
    ${isGM && s.pos ? ixSec("Поставить корабль", shipPlaceHTML(A)) : ""}`;
  const tabChron = renderChronicleTab(s.id, ctx, isGM);
  const tabGM = isGM ? `
    ${s.gmNotes ? `<div class="sx-secret-box"><h5><i class="fa-solid fa-user-secret"></i>Заметки Мастера</h5><div>${esc(s.gmNotes)}</div></div>` : ixNote("Заметок Мастера нет — их пишут на листе системы.")}
    <div class="sx-btns">
      <button type="button" data-act="sys-open-generator" data-tooltip="Открыть Астрокартографический конструктор для этой системы"><i class="fa-solid fa-wand-magic-sparkles"></i>Конструктор</button>
      <button type="button" data-act="sys-star-gen" data-tooltip="Открыть 3D-генератор звёзд и сингулярностей (цвет, шаблоны, размер 1–10)"><i class="fa-solid fa-sun"></i>3D Генератор звезды</button>
      <button type="button" data-act="sys-disc"><i class="fa-solid ${s.discovered ? "fa-eye-slash" : "fa-eye"}"></i>${s.discovered ? "Скрыть от игроков" : "Открыть игрокам"}</button>
      <button type="button" data-act="sys-prot"><i class="fa-solid fa-crown"></i>${s.prot ? "Из протектората" : "В протекторат"}</button>
      ${canComplete(s.actor) ? `<button type="button" data-act="sys-complete" data-tooltip="Генератор листа: планеты, луны, пояса, станции, сигналы вокруг звезды; главному миру — физика, десятина, ресурсы, оборона, улучшения"><i class="fa-solid fa-wand-magic-sparkles"></i>Достроить систему</button>` : ""}
      ${s.journal ? `<button type="button" data-act="sys-journal"><i class="fa-solid fa-book"></i>Журнал</button>` : ""}
    </div>` : null;
  const curSysModel = ed ? readExplicitSectorModelFlag(s.actor || s) : "";
  const primaryStarApp = resolveStarAppearance({
    starClass: s.starClass || "yellowDwarf",
    starColorPreset: s.starColorPreset,
    starCustomColor: s.starCustomColor,
    starSize: s.starSize
  });
  const tabEdit = ed ? `
    <label class="sx-fld"><span>Название системы</span><input type="text" data-sys-f="name" value="${esc(s.name)}"/></label>
    <label class="sx-fld"><span>Класс звезды / дыры</span><select data-sys-f="starClass">${renderStarClassOptionsHTML(s.starClass || "yellowDwarf")}</select></label>
    <label class="sx-fld">
      <span>Размер светила / дыры: <b data-star-size-readout>${primaryStarApp.sizeTier}/10 · ${esc(primaryStarApp.sizeLabel)}${primaryStarApp.hasExplicitSize ? "" : " (авто)"}</b></span>
      <div class="sx-star-rng-row">
        <input type="range" data-sys-f="starSize" min="${STAR_SIZE_MIN}" max="${STAR_SIZE_MAX}" step="1" value="${primaryStarApp.sizeTier}"/>
        <a class="${primaryStarApp.hasExplicitSize ? "" : "on"}" data-act="sys-primary-size-auto" data-tooltip="Вернуть авто-размер по классу">Авто</a>
      </div>
    </label>
    <div class="sx-sys-ed-row2">
      <label class="sx-fld"><span>Цветовой шаблон</span><select data-sys-f="starColorPreset">${renderStarColorPresetOptionsHTML(s.starColorPreset || "")}</select></label>
      <label class="sx-fld"><span>Свой цвет</span>
        <div class="sx-zcol-row">
          <input type="color" data-sys-f="starCustomColor" value="${esc(primaryStarApp.hex)}"/>
          ${s.starCustomColor ? `<a data-act="sys-primary-color-clear" data-tooltip="Сбросить свой цвет"><i class="fa-solid fa-rotate-left"></i></a>` : ""}
        </div>
      </label>
    </div>
    ${s.nStars >= 2 ? `<label class="sx-fld"><span>Взаимодействие тесной пары</span><select data-sys-f="binaryInteraction">${Object.entries(BINARY_INTERACTION_MODES).map(([k, v]) => `<option value="${esc(k)}" ${k === (s.binaryInteraction || "none") ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>` : ""}
    <div class="sx-btns" style="margin-bottom:4px">
      <button type="button" data-act="sys-star-gen" data-tooltip="Открыть 3D-генератор звезды / сингулярности"><i class="fa-solid fa-sun"></i>3D Генератор звезды</button>
    </div>
    <label class="sx-fld"><span>Субсектор</span><select data-sys-f="region"><option value="">— вне субсектора —</option>${regionList(A, s.region).map(r => `<option value="${esc(r)}" ${r === String(s.region || "").trim() ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></label>
    <label class="sx-fld"><span>3D-модель сооружения в досье</span><select data-sys-f="sectorModel"><option value="" ${curSysModel === "" ? "selected" : ""}>— Авто (3D-планета / станция) —</option><option value="none" ${curSysModel === "none" ? "selected" : ""}>Без подмены (3D-планета)</option>${Object.entries(STRUCTURE_SECTOR_MODEL_IDS).map(([mk, mv]) => `<option value="${esc(mk)}" ${curSysModel === mk ? "selected" : ""}>${esc(mv.label)}</option>`).join("")}</select></label>
    <div class="sx-edit-checks">
      <label class="sx-check"><input type="checkbox" data-sys-f="discovered" ${s.discovered ? "checked" : ""}/><span>Видна игрокам</span></label>
      <label class="sx-check"><input type="checkbox" data-sys-f="inProtectorate" ${s.prot ? "checked" : ""}/><span>Протекторат</span></label>
      <label class="sx-check"><input type="checkbox" data-flag="key" ${s.key ? "checked" : ""}/><span>Ключевой мир (✦)</span></label>
      <label class="sx-check"><input type="checkbox" data-flag="lost" ${s.lost ? "checked" : ""}/><span>Потерянный мир (☠)</span></label>
    </div>
    ${renderNodeEraStatusPicker(s, A)}
    <div class="sx-btns">
      <button type="button" data-act="sys-open"><i class="fa-solid fa-book-open"></i>Открыть лист</button>
      ${canComplete(s.actor) ? `<button type="button" data-act="sys-complete"><i class="fa-solid fa-wand-magic-sparkles"></i>Достроить тела</button>` : ""}
      <button type="button" data-act="sys-unplace" class="bad"><i class="fa-solid fa-map-pin"></i>Убрать с карты</button>
    </div>` : null;
  const cmdShip = activeCommandShip(ctx);
  const canCourseHere = !!(cmdShip && cmdShip.sys && !cmdShip.inWarp && cmdShip.sys !== s.id && s.pos);
  const wwGate = (A.webway?.nodes || []).find(n =>
    (n.linkedSystemId === s.id || n.pocketSystemId === s.id)
    && (isGM || (A.webway?.enabled !== false && !n.gmOnly && (n.revealed || n.scoutedByTerminal)))
  );
  return ixFrame({
    key: "system", kind: "system", accent: s.starColor || STAR_COLOR[s.starClass] || "#e9c46a",
    hero: heroHtml,
    crumbs: [crumbSector(ctx), s.region ? { label: s.region, data: sub ? { pick: "subsector", id: sub.id } : null } : null],
    icon: starIco(s.starClass, true, s), title: `${s.key || s.capital ? "✠ " : ""}${s.name}`,
    sub: (() => {
      const cfgLbl = STAR_CONFIGS[s.starConfig] || s.starConfig || "";
      if (s.starless) {
        const baseLbl = s.hasWarpRift ? "Варп-разлом в пустоте" : "Бесзвёздная система";
        return (cfgLbl && cfgLbl !== baseLbl && cfgLbl !== "Бесзвёздная (пустота / разлом)") ? `${baseLbl} · ${cfgLbl}` : baseLbl;
      }
      return `${STAR_CLASSES[s.starClass] || ""}${s.starSize ? ` · Размер ${s.starSize}/10` : ""}${cfgLbl ? ` · ${cfgLbl}` : ""}`;
    })(),
    badges: [s.starless ? ixBadge("Бесзвёздная", "dim", "fa-circle-half-stroke") : "",
      eraSt.lost ? ixBadge("Потерянный мир", "bad", "fa-skull") : "",
      eraSt.besieged ? ixBadge("В осаде", "gold", "fa-fire") : "",
      s.capital ? ixBadge("Столица протектората", "gold", "fa-crown") : s.prot ? ixBadge("Протекторат", "gold", "fa-crown") : "",
      wwGate ? ixBadge("Врата Паутины", "gold", "fa-dharmachakra") : "",
      isGM ? ixBadge(s.discovered ? "Видна игрокам" : "Скрыта от игроков", s.discovered ? "ok" : "dim", s.discovered ? "fa-eye" : "fa-eye-slash") : "",
      isGM && s.chaos ? ixBadge("Скверна", "bad", "fa-skull-crossbones") : "",
      s.signals ? ixBadge(`Сигналов: ${s.signals}`, "warn", "fa-satellite-dish") : ""],
    acts: [inLayer ? { act: "sys-exit", icon: D.returnTab === "webway" ? "fa-dharmachakra" : "fa-arrow-left-long", label: D.returnTab === "webway" ? "В Паутину" : "К сектору" } : { act: "sys-enter", icon: "fa-magnifying-glass-plus", label: "3D Орбиты", cls: "pri" },
      wwGate && !(inLayer && D.returnTab === "webway") ? { act: "open-webway-node", icon: "fa-dharmachakra", label: "Войти в Паутину", tip: `Открыть связанный узел Паутины: ${wwGate.name}`, data: { wwnode: wwGate.id } } : null,
      canCourseHere ? { act: "sys-course-here", icon: "fa-route", label: "Курс сюда", cls: "go" } : null,
      s.canOpen ? { act: "sys-open", icon: "fa-book-open", label: "Лист" } : null,
      !inLayer ? { act: "sys-center", icon: "fa-crosshairs", label: "Центр" } : null],
    tabs: [
      ed ? { key: "edit", label: "Правка", icon: "fa-pen-ruler", html: tabEdit } : null,
      { key: "main", label: "Сводка", icon: "fa-scroll", html: tabMain },
      { key: "bodies", label: "Тела", icon: "fa-earth-europe", count: Math.max(0, (s.total || 0) - s.nStars), html: tabBodies },
      { key: "ways", label: "Связи", icon: "fa-diagram-project", count: (A.routes || []).filter(r => (r.a === s.id || r.b === s.id) && (isGM || !r.gmOnly)).length || null, html: tabWays },
      { key: "chron", label: "Хроника", icon: "fa-hourglass-half", html: tabChron },
      { key: "res", label: "Ресурсы", icon: "fa-gem", html: tabRes },
      isGM ? { key: "gm", label: "Мастер", icon: "fa-user-secret", html: tabGM } : null
    ], tab: tabOf("system")
  });
}

/** ГМ: поставить корабль (актор ship) к выбранной системе. */
function shipPlaceHTML(A) {
  const opts = game.actors.filter(a => a.type === "ship").sort((x, y) => x.name.localeCompare(y.name, "ru"));
  if (!opts.length) return ixNote("В мире нет акторов-кораблей.");
  const on = A.ships || {};
  const raw = rawEnvelope(), curId = activeAtlasId();
  const tagOf = id => {
    if (on[id]) return " · на карте";
    const otherId = findAtlasIdForShip(raw, id);
    if (otherId && otherId !== curId && (raw?._extra?.[otherId]?.ships?.[id] || raw?.ships?.[id])) return " · другой сектор";
    return "";
  };
  return `<div class="sx-shipplace"><select data-ship-pick>${opts.map(a => `<option value="${a.id}">${esc(a.name)}${tagOf(a.id)}</option>`).join("")}</select><button type="button" data-act="ship-place"><i class="fa-solid fa-anchor"></i>Сюда</button></div>`;
}

// ── Корабль ──────────────────────────────────────────────────────────────
function inspShip(f, ctx) {
  const isGM = game.user.isGM, a = f.actor, sys = a.system;
  const where = f.inWarp ? "В Имматериуме" : ctx.byId[f.sys]?.name || "—";
  const bodyDoc = f.body && ctx.byId[f.sys] ? ctx.byId[f.sys].actor.items.get(f.body) : null;
  const bodyName = bodyDoc
    ? ((!isGM && bodyDoc.system?.signal && !bodyDoc.system?.scouted) ? "Неопознанный сигнал" : bodyDoc.name)
    : "";
  const navI = shipNavigator(a), nav = navI ? navSkill(navI.actor) : null;
  const supMax = Number(sys.derived?.supplies?.max) || Number(sys.supplies?.max) || 6;
  const sup = sys.derived?.supplies?.value ?? (Number(sys.supplies?.value) || 0);
  const plan = (D.plan?.ship === f.id ? D.plan : null) || (ctx.A.plan?.ship === f.id ? ctx.A.plan : null);
  const shared = !!plan && plan === ctx.A.plan;
  const KIND = { stable: "Стабильный", unstable: "Нестабильный", perilous: "Гибельный", uncharted: "Неизведанный" };
  const sysNode = f.sys ? ctx.byId[f.sys] : null;
  const inProt = !!sysNode?.prot && !f.inWarp && (isGM || f.canMove);
  const hullV = Number(sys.hullIntegrity?.value) || 0, hullM = Number(sys.derived?.hullIntegrityMax) || Number(sys.hullIntegrity?.max) || 0;
  const protDockHtml = inProt ? ixSec("Снабжение Протектората", `
    <div class="sx-btns">
      <button type="button" data-act="ship-resupply-map" data-tooltip="Пополнить запасы из складов Протектората (Провизия)"><i class="fa-solid fa-boxes-packing"></i>Припасы (${sup}/${supMax})</button>
      ${hullM > hullV ? `<button type="button" data-act="ship-repair-map" data-tooltip="Ремонт корпуса из складов Протектората (Пласталь и Техника)"><i class="fa-solid fa-wrench"></i>Ремонт (${hullV}/${hullM})</button>` : ""}
    </div>`) : "";
  const canFreeMove = isGM || f.canMove;
  const placedTargets = (ctx.systems || []).filter(s => s.pos).sort((x, y) => x.name.localeCompare(y.name, "ru"));
  const freeMoveOpts = placedTargets.map(s => `<option value="${s.id}" ${s.id === f.sys && !f.inWarp ? "selected" : ""}>${esc(s.name)}${s.region ? ` · ${esc(s.region)}` : ""}</option>`).join("");
  const freeMoveBox = canFreeMove && placedTargets.length ? ixSec("Переход без проверки", `
    <div class="sx-shipplace sx-ship-free">
      <select data-ship-move-sys>${freeMoveOpts}</select>
      <button type="button" data-act="ship-move-free" class="go" data-tooltip="Мгновенно переместить корабль в выбранную систему без бросков Навигатора и варп-проверок"><i class="fa-solid fa-location-arrow"></i>Перейти</button>
    </div>
    ${ixNote("Можно также просто перетащить иконку корабля на любую звезду на карте сектора.")}`) : "";
  const tabShip = `
    ${ixKpis([{ v: `${sup}/${supMax}`, l: "запасы, мес.", cls: sup <= 1 ? "bad" : "", tip: "Варп-переход съедает 1 мес. на 30 суток" },
              { v: nav ? nav.total : "—", l: "навигация", tip: nav ? nav.label : "Без Навигатора — только слепые прыжки (×4 к сроку)" }])}
    <div class="sx-navline ${navI ? "" : "bad"}">${navI ? `<i class="fa-solid fa-eye"></i>Навигатор: <b>${esc(navI.actor.name)}</b>${navI.post ? ` · ${esc(navI.post)}` : ""}` : `<i class="fa-solid fa-triangle-exclamation"></i>Навигатора на борту нет — посадите его на должность в листе корабля («Экипаж»).`}</div>
    ${ixSec("Положение", ixRow({
      icon: `<i class="fa-solid fa-location-dot"></i>`,
      name: where,
      meta: bodyName ? `орбита ${esc(bodyName)}` : f.sys && !f.inWarp ? "точка Мандевилля" : "",
      data: f.sys ? { pick: "system", id: f.sys } : null
    }))}
    ${freeMoveBox}
    ${protDockHtml}`;
  let tabCourse;
  if (plan) {
    const mn = plan.legs.reduce((n, l) => n + l.est[0], 0), mx = plan.legs.reduce((n, l) => n + l.est[1], 0);
    const bmn = plan.legs.reduce((n, l) => n + (l.baseEst ? l.baseEst[0] : l.est[0]), 0);
    const bmx = plan.legs.reduce((n, l) => n + (l.baseEst ? l.baseEst[1] : l.est[1]), 0);
    const hasMult = bmn !== mn || bmx !== mx;
    const by = plan.by && plan.by !== game.user.id ? game.users.get(plan.by)?.name : "";
    tabCourse = `<div class="sx-course-box">
      <div class="sx-course-to"><small>Цель</small><b>${esc(ctx.nodes[plan.to]?.name || "")}</b></div>
      ${plan.legs.map((l, i) => {
        const km = l.kindMult || (l.kind === "uncharted" ? 3 : l.kind === "stable" ? 1 : 2);
        return `<div class="sx-leg"><span class="n">${i + 1}</span><span class="t">${esc(l.aName)} → ${esc(l.bName)}<small style="color:${ROUTE_KINDS[l.kind]?.color || "#9c8a5a"}">${KIND[l.kind]}${l.routeId ? "" : " · вне маршрутов"}</small></span><b>${esc(l.formula)}${km > 1 ? `<em class="sx-leg-mult" data-tooltip="Ожидаемый множитель стабильности маршрута (1d10)">×${km}</em>` : ""}</b></div>
        ${l.hazards.map(h => `<div class="sx-leg-hz"><i class="fa-solid fa-triangle-exclamation"></i>${esc(h.name)}: ${h.kind === "warpstorm" ? "−20 к навигации, шторм" : "+10 к Галлюцинациям"}</div>`).join("")}`;
      }).join("")}
      <div class="sx-est"><b>${mn}–${mx}</b><small>сут.${hasMult ? ` (база ${bmn}–${bmx} × стабильность)` : ""}; бросок стабильности и Навигатор уточнят срок</small></div>
      ${plan.direct ? ixNote("Прямой прыжок вне известных маршрутов: стабильность хуже, путь не записан.") : ""}
      ${by ? ixNote(`Курс проложил: ${esc(by)}`) : ""}
      <div class="sx-btns">
        <button type="button" data-act="ship-direct"><i class="fa-solid ${plan.direct ? "fa-route" : "fa-bolt"}"></i>${plan.direct ? "По маршрутам" : "Напрямую"}</button>
        <button type="button" data-act="ship-uncourse" class="bad"><i class="fa-solid fa-xmark"></i>Сбросить</button>
      </div>
      ${isGM ? `<div class="sx-btns main">
          <button type="button" data-act="ship-exec" class="go" data-tooltip="Полный варп-переход с проверками Навигатора, стабильности и столкновений"><i class="fa-solid fa-hurricane"></i>Варп-переход</button>
          <button type="button" data-act="ship-exec-free" data-tooltip="Перейти в систему назначения сразу, без бросков и проверок"><i class="fa-solid fa-location-arrow"></i>Без проверки</button>
        </div>${plan.legs.length > 1 ? `<div class="sx-btns"><button type="button" data-act="ship-exec-one" data-tooltip="Пройти только 1-й отрезок до «${esc(plan.legs[0].bName)}» и оставить остаток маршрута"><i class="fa-solid fa-forward-step"></i>Пройти 1 отрезок → ${esc(plan.legs[0].bName)}</button></div>` : ""}`
        : `<div class="sx-btns main">
            ${shared ? "" : `<button type="button" data-act="ship-send"><i class="fa-solid fa-paper-plane"></i>Передать Мастеру</button>`}
            ${f.canMove ? `<button type="button" data-act="ship-exec-free" class="go" data-tooltip="Перейти в систему назначения без проверки (при активном Мастере)"><i class="fa-solid fa-location-arrow"></i>Без проверки</button>` : ""}
          </div>${shared ? ixNote("Курс передан Мастеру — или нажмите «Без проверки» для свободного перехода.", "call") : ""}`}
    </div>`;
  } else {
    tabCourse = (f.canMove && !f.inWarp && f.sys
      ? `${ixNote(D.course === f.id ? "Выберите систему назначения на карте сектора · ПКМ или Esc — отмена." : "ПКМ по любой звезде на карте мгновенно прокладывает курс. Можно также перетащить иконку корабля на звезду (без проверки).", D.course === f.id ? "call" : "")}
         <div class="sx-btns main"><button type="button" data-act="ship-course" class="${D.course === f.id ? "on" : "go"}"><i class="fa-solid fa-route"></i>${D.course === f.id ? "Выбор цели…" : "Проложить курс"}</button></div>`
      : ixNote(f.inWarp ? "Корабль в варпе — выберите систему ниже, чтобы вывести его без проверки." : "Курс прокладывает капитан корабля или Мастер.")) + freeMoveBox;
  }
  return ixFrame({
    key: "ship", kind: "ship", accent: f.color,
    crumbs: [crumbSector(ctx), { label: "Флот", data: { act: "ix-fleet" } }],
    icon: `<img class="ix-img" src="${esc(a.img)}" alt=""/>`, title: a.name,
    sub: `${SHIP_RELATIONS[f.rel]?.label || "Корабль"}${sys.shipClass ? ` · ${sys.shipClass}` : ""}`,
    badges: [f.inWarp ? ixBadge("Затерян в варпе", "bad", "fa-hurricane") : "",
      plan ? ixBadge("Курс проложен", "gold", "fa-route") : "",
      isGM ? ixBadge(f.hidden ? "Скрыт от игроков" : "Виден игрокам", f.hidden ? "dim" : "ok", f.hidden ? "fa-eye-slash" : "fa-eye") : ""],
    acts: [f.sys && !f.inWarp ? { act: "ship-goto", icon: "fa-magnifying-glass-plus", label: "К кораблю" } : null,
      { act: "ship-sheet", icon: "fa-book-open", label: "Лист" },
      isGM ? { act: "ship-hide", icon: f.hidden ? "fa-eye" : "fa-eye-slash", label: f.hidden ? "Показать" : "Скрыть" } : null,
      isGM ? { act: "ship-remove", icon: "fa-trash", label: "Убрать", cls: "bad" } : null],
    tabs: [{ key: "course", label: "Курс", icon: "fa-route", html: tabCourse }, { key: "ship", label: "Корабль", icon: "fa-shuttle-space", html: tabShip }],
    tab: tabOf("ship")
  });
}

// ── Субсектор / сектор ───────────────────────────────────────────────────
function inspRegion(r, kind, ctx) {
  const { systems } = ctx;
  const isGM = game.user.isGM, ed = editing();
  const inside = (kind === "subsector" ? systems.filter(s => s.region === r.name) : systems.filter(s => s.pos && inPoly(s.pos, r.poly))).filter(s => s.pos);
  const res = {};
  for (const s of inside) for (const [k, v] of Object.entries(s.res)) res[k] = (res[k] || 0) + v;
  const hab = inside.reduce((n, s) => n + (s.habitable || 0), 0);
  const keys = inside.filter(s => s.key || s.capital);
  const regZones = (ctx.A?.zones || []).filter(z => {
    if (!isGM && z.gmOnly) return false;
    if (!z.poly?.length || !r.poly?.length) return false;
    const b = bbox(z.poly);
    const center = [(b.x + b.x2) / 2, (b.y + b.y2) / 2];
    return inPoly(center, r.poly)
      || z.poly.some(pt => inPoly(pt, r.poly))
      || r.poly.some(pt => inPoly(pt, z.poly));
  });
  const regTerrs = regZones.filter(z => z.kind === "territory");
  const regHazZones = regZones.filter(z => z.kind !== "territory");
  const fmtRegZoneRows = list => list.map(z => {
    const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
    const ownerBit = z.kind === "territory" && z.owner ? ` · ${z.owner}` : "";
    return ixRow({
      icon: `<i class="fa-solid ${kd.icon}" style="color:${z.color || kd.color}"></i>`,
      name: z.name || kd.label,
      meta: `${kd.label}${ownerBit}${z.gmOnly ? " · ГМ" : ""}`,
      data: { pick: "zone", id: z.id }
    });
  }).join("");
  const tabMain = `
    ${r.desc ? `<div class="sx-desc">${esc(r.desc)}</div>` : ixNote(isGM ? "Описания нет — его можно написать в «Редакторе карты»." : "Картографы не оставили пояснений.")}
    ${ixKpis([{ v: inside.length, l: plural(inside.length, "система", "системы", "систем") }, { v: hab, l: "обитаемых" }, { v: inside.filter(s => s.prot).length, l: "протекторат" }])}
    ${ixSec("Ключевые миры", keys.map(s => sysRow(s, esc(STAR_CLASSES[s.starClass] || ""))).join(""))}
    ${regTerrs.length ? ixSec("Территории и владения", fmtRegZoneRows(regTerrs), String(regTerrs.length)) : ""}
    ${regHazZones.length ? ixSec("Космические зоны и угрозы", fmtRegZoneRows(regHazZones), String(regHazZones.length)) : ""}
    ${ixSec("Ресурсы", Object.keys(res).length ? resChips(res) : "", isGM ? "" : "разведанные")}`;
  const tabSys = inside.map(s => sysRow(s, s.lost ? "☠ потерян" : s.habitable ? `${s.habitable} обит.` : "")).join("") || ixNote("Систем нет.");
  const tabEdit = ed ? `
    <label class="sx-fld"><span>Название</span><input type="text" data-f="name" value="${esc(r.name)}"/></label>
    ${kind === "subsector" ? `<div class="sx-fld"><span>Цвет</span>${colorInput("color", r.color)}</div>` : ""}
    ${kind === "subsector" ? labelPoseEditorHTML({
      curve: r.labelCurve,
      angle: r.labelAngle,
      defaultCurve: ((bbox(r.poly).y + bbox(r.poly).y2) * 0.5 < atlasSize(ctx.A).h * 0.5) ? 14 : -14,
      hasCustom: Boolean(r.labelPos || Number.isFinite(Number(r.labelCurve)) || Number(r.labelAngle)),
      locked: Boolean(r.labelLocked)
    }) : ""}
    <label class="sx-fld"><span>Описание (видят игроки)</span><textarea data-f="desc" rows="4" placeholder="История, власть, угрозы…">${esc(r.desc || "")}</textarea></label>
    <label class="sx-check"><input type="checkbox" data-f="gmOnly" ${r.gmOnly ? "checked" : ""}/><span>Скрыть от игроков</span></label>
    <div class="sx-btns">
      <button type="button" data-act="shape-dup" data-tooltip="Создать копию области рядом"><i class="fa-solid fa-copy"></i>Дублировать</button>
      <button type="button" data-act="shape-simplify" data-tooltip="Убрать лишние близкие точки контура"><i class="fa-solid fa-wand-sparkles"></i>Сгладить</button>
      <button type="button" data-act="del-shape" class="bad"><i class="fa-solid fa-trash"></i>Удалить</button>
    </div>` : null;
  return ixFrame({
    key: "region", kind: "region", accent: r.color || "#c9b98a",
    crumbs: [crumbSector(ctx)],
    icon: `<span class="ix-sw" style="--c:${r.color || "#c9b98a"}"><i class="fa-solid ${kind === "sector" ? "fa-draw-polygon" : "fa-vector-square"}"></i></span>`,
    title: r.name, sub: kind === "sector" ? "Сектор" : "Субсектор",
    badges: [
      isGM && r.gmOnly ? ixBadge("Скрыт от игроков", "dim", "fa-eye-slash") : "",
      isGM && kind === "subsector" && r.labelLocked ? ixBadge("Подпись заморожена", "dim", "fa-lock") : ""
    ],
    acts: [{ act: "shape-center", icon: "fa-crosshairs", label: "Показать" }],
    tabs: [ed ? { key: "edit", label: "Правка", icon: "fa-pen-ruler", html: tabEdit } : null,
      { key: "main", label: "Обзор", icon: "fa-scroll", html: tabMain },
      { key: "sys", label: "Системы", icon: "fa-sun", count: inside.length, html: tabSys }],
    tab: tabOf("region")
  });
}

// ── Зона (шторм, туманность, скверна…) ───────────────────────────────────
function inspZone(z, ctx) {
  const ed = editing(), isGM = game.user.isGM;
  const kd = ZONE_KINDS[z.kind] || ZONE_KINDS.hazard;
  const inside = ctx.systems.filter(s => s.pos && inPoly(s.pos, z.poly));
  const RULE = {
    warpstorm: "Переход через шторм: −20 к навигации, бросок силы шторма, Завеса истончается.",
    chaos: "Владения Хаоса: +10 к броскам Галлюцинаций в пути.",
    nebula: "Туманность глушит авгуры и связь.",
    void: "Мёртвая пустота: ни звёзд, ни маяков.",
    xenos: "Здесь хозяйничают ксеносы.",
    hazard: "Имперский запрет: полёты не рекомендованы.",
    territory: "Подконтрольная территория протектората, династии, ордена или организации."
  };
  const isTerr = z.kind === "territory";
  const tabMain = `
    ${z.desc ? `<div class="sx-desc">${esc(z.desc)}</div>` : ixNote(isGM ? "Описания нет — его можно написать во вкладке «Правка»." : "Картографы не оставили пояснений.")}
    ${ixNote(`<i class="fa-solid ${kd.icon}"></i> ${RULE[z.kind] || ""}`, "rule")}
    ${ixSec(isTerr ? "Системы на территории" : "Системы в зоне", inside.map(s => sysRow(s, "")).join(""))}`;
  const curCol = (z.color || kd.color || "").toLowerCase();
  const zDens = Number.isFinite(Number(z.density)) ? Math.max(0.15, Math.min(2.2, Number(z.density))) : 1.0;
  const densLabel = (z.kind === "warpstorm" || z.kind === "chaos")
    ? "Плотность шторма"
    : (z.kind === "nebula" ? "Плотность туманности" : (isTerr ? "Насыщенность границ и заливки" : "Плотность зоны"));
  const colLabel = isTerr ? "Цвет границ и заливки" : "Оттенок зоны (3D)";
  const zoneSwatches = `<span class="sx-colors">${ZONE_PALETTE.map(c => `<a class="${c.hex === curCol ? "on" : ""}" data-color="${c.hex}" data-f="color" style="background:${c.hex}" data-tooltip="${esc(c.label)}"></a>`).join("")}</span>`;
  const tabEdit = ed ? `
      <label class="sx-fld"><span>Название</span><input type="text" data-f="name" value="${esc(z.name || "")}" placeholder="${isTerr ? "Протекторат, владения, марка…" : kd.label}"/></label>
      <label class="sx-fld"><span>Тип</span><select data-f="kind">${Object.entries(ZONE_KINDS).map(([key, d]) => `<option value="${key}" ${key === z.kind ? "selected" : ""}>${d.label}</option>`).join("")}</select></label>
      ${isTerr ? `<label class="sx-fld"><span>Владелец / организация</span><input type="text" data-f="owner" value="${esc(z.owner || "")}" placeholder="Протекторат, династия, орден, гильдия…"/></label>` : ""}
      <div class="sx-fld"><span>${colLabel}</span>
        <div class="sx-zone-pal">${zoneSwatches}<span class="sx-vis-col"><input type="color" data-f="color" value="${esc(z.color || kd.color)}"/>${z.color ? `<a data-act="zone-color-clear" data-tooltip="Сбросить к цвету типа"><i class="fa-solid fa-rotate-left"></i></a>` : ""}</span></div>
      </div>
      <div class="sx-fld sx-zone-dens">
        <div class="sx-ed-wrow"><span>${densLabel}</span><b>${Math.round(zDens * 100)}%</b></div>
        <input type="range" data-f="density" min="0.15" max="2.2" step="0.05" value="${zDens.toFixed(2)}"/>
        <div class="sx-ed-wpresets">
          <a class="${zDens <= 0.45 ? "on" : ""}" data-act="set-zone-density" data-d="0.35">${isTerr ? "Тонкая" : "Дымка"}</a>
          <a class="${zDens > 0.45 && zDens <= 0.85 ? "on" : ""}" data-act="set-zone-density" data-d="0.70">${isTerr ? "Мягкая" : "Лёгкий"}</a>
          <a class="${zDens > 0.85 && zDens <= 1.35 ? "on" : ""}" data-act="set-zone-density" data-d="1.00">Норма</a>
          <a class="${zDens > 1.35 ? "on" : ""}" data-act="set-zone-density" data-d="1.75">${isTerr ? "Яркая" : "Буря"}</a>
        </div>
      </div>
      ${z.kind === "nebula" ? `<label class="sx-fld"><span>Вид туманности</span><select data-f="variant">${Object.entries(NEBULA_VARIANTS).map(([vk, vd]) => `<option value="${vk}" ${vk === (z.variant || "ion") ? "selected" : ""}>${esc(vd.label)}</option>`).join("")}</select></label>` : ""}
      ${z.kind === "xenos" ? `<label class="sx-fld"><span>Символ фракции ксеносов</span><select data-f="variant">${Object.entries(XENOS_VARIANTS).map(([vk, vd]) => `<option value="${vk}" ${vk === (z.variant || "ordo") ? "selected" : ""}>${esc(vd.label)}</option>`).join("")}</select></label>` : ""}
      ${isTerr ? `<label class="sx-fld"><span>Герб территории</span><select data-f="variant">${Object.entries(TERRITORY_VARIANTS).map(([vk, vd]) => `<option value="${vk}" ${vk === (z.variant || "none") ? "selected" : ""}>${esc(vd.label)}</option>`).join("")}</select></label>` : ""}
      ${labelPoseEditorHTML({
        curve: z.labelCurve,
        angle: z.labelAngle,
        defaultCurve: 0,
        hasCustom: Boolean(z.labelPos || Number.isFinite(Number(z.labelCurve)) || Number(z.labelAngle)),
        locked: Boolean(z.labelLocked)
      })}
      <label class="sx-fld"><span>Описание</span><textarea data-f="desc" rows="3">${esc(z.desc || "")}</textarea></label>
      <label class="sx-check"><input type="checkbox" data-f="gmOnly" ${z.gmOnly ? "checked" : ""}/><span>Скрыть от игроков</span></label>
      ${ixNote("Тяните золотые вершины на карте, «+» на грани — добавить точку, «✥» в центре — перенести целиком, ПКМ по точке — удалить.")}
      <div class="sx-btns">
        <button type="button" data-act="shape-dup" data-tooltip="Создать копию зоны рядом"><i class="fa-solid fa-copy"></i>Дублировать</button>
        <button type="button" data-act="shape-simplify" data-tooltip="Упростить слишком частые точки"><i class="fa-solid fa-wand-sparkles"></i>Сгладить</button>
        <button type="button" data-act="del-shape" class="bad"><i class="fa-solid fa-trash"></i>Удалить</button>
      </div>` : null;
  const subLbl = z.kind === "xenos"
    ? `${kd.label} · ${(XENOS_VARIANTS[z.variant] || XENOS_VARIANTS.ordo).label}`
    : isTerr
      ? [kd.label, z.owner, (z.variant && z.variant !== "none") ? TERRITORY_VARIANTS[z.variant]?.label : ""].filter(Boolean).join(" · ")
      : kd.label;
  return ixFrame({
    key: "zone", kind: "zone", accent: z.color || kd.color, crumbs: [crumbSector(ctx)],
    icon: `<span class="ix-sw" style="--c:${z.color || kd.color}"><i class="fa-solid ${kd.icon}"></i></span>`,
    title: z.name || kd.label, sub: subLbl,
    badges: [
      isGM && z.gmOnly ? ixBadge("Скрыта от игроков", "dim", "fa-eye-slash") : "",
      isGM && z.labelLocked ? ixBadge("Подпись заморожена", "dim", "fa-lock") : ""
    ],
    acts: [{ act: "shape-center", icon: "fa-crosshairs", label: "Показать" }],
    tabs: [
      ed ? { key: "edit", label: "Правка", icon: "fa-pen-ruler", html: tabEdit } : null,
      { key: "main", label: "Обзор", icon: "fa-scroll", html: tabMain }
    ],
    tab: tabOf("zone")
  });
}

// ── Варп-маршрут ─────────────────────────────────────────────────────────
function inspRoute(r, ctx) {
  const { nodes } = ctx;
  const ed = editing();
  const a = nodes[r.a], b = nodes[r.b], kd = ROUTE_KINDS[r.kind] || ROUTE_KINDS.stable;
  const est = travelEstimate(r, nodes, ctx.A);
  const canSurvey = (r.kind || "stable") !== "stable";
  const endsHtml = [a, b].filter(Boolean)
    .map(n => ixRow({ icon: `<i class="fa-solid fa-sun"></i>`, name: n.name, data: { pick: n.kind, id: n.id } }))
    .join("");
  const tabMain = `
    ${est ? `<div class="sx-est"><b>${est.formula}</b><small>суток</small>${est.mult > 1 ? `<em>×${est.mult}</em>` : ""}</div>${ixNote(`${est.ex}${est.note ? ` · ${est.note}` : ""}`)}` : ""}
    ${r.note ? `<div class="sx-desc">${esc(r.note)}</div>` : ""}
    ${canSurvey ? `<div class="sx-btns"><button type="button" data-act="route-survey" data-tooltip="Тест Навигатора корабля на одном из концов маршрута: 2+ СУ повышают стабильность"><i class="fa-solid fa-compass"></i>Разведать и укрепить маршрут</button></div>` : ""}
    ${ixSec("Концы маршрута", endsHtml)}`;
  const tabEdit = ed ? `
      <label class="sx-fld"><span>Тип маршрута</span><select data-f="kind">${Object.entries(ROUTE_KINDS).map(([key, d]) => `<option value="${key}" ${key === (r.kind || "stable") ? "selected" : ""}>${d.label}${d.note ? ` — ${d.note}` : ""}</option>`).join("")}</select></label>
      <label class="sx-fld"><span>Заметка</span><textarea data-f="note" rows="2" placeholder="Точка Мандевилля, опасности…">${esc(r.note || "")}</textarea></label>
      <label class="sx-check"><input type="checkbox" data-f="gmOnly" ${r.gmOnly ? "checked" : ""}/><span>Скрыть от игроков</span></label>
      <div class="sx-btns"><button type="button" data-act="del-shape" class="bad"><i class="fa-solid fa-trash"></i>Удалить маршрут</button></div>` : null;
  return ixFrame({
    key: "route", kind: "route", accent: kd.color, crumbs: [crumbSector(ctx)],
    icon: `<span class="ix-sw" style="--c:${kd.color}"><i class="fa-solid fa-route"></i></span>`,
    title: `${a?.name || "?"} — ${b?.name || "?"}`, sub: `Варп-маршрут · ${kd.label}`,
    tabs: [
      ed ? { key: "edit", label: "Правка", icon: "fa-pen-ruler", html: tabEdit } : null,
      { key: "main", label: "Обзор", icon: "fa-scroll", html: tabMain }
    ],
    tab: tabOf("route")
  });
}

// ── Подпись на карте (регион без контура: «Необследованные системы»…) ────
function inspLabel(l, ctx) {
  const isGM = game.user.isGM, ed = editing();
  const nearR = 260 * distScale(ctx.A);
  const near = ctx.systems.filter(s => s.pos && dist(s.pos, [l.x, l.y]) < nearR)
    .sort((a, b) => dist(a.pos, [l.x, l.y]) - dist(b.pos, [l.x, l.y])).slice(0, 6);
  const tabMain = `
    ${l.desc ? `<div class="sx-desc">${esc(l.desc)}</div>` : ixNote(isGM ? "Пояснения нет — его можно написать во вкладке «Правка»." : "Картографы не оставили пояснений.")}
    ${ixSec("Рядом", near.map(s => sysRow(s, "")).join(""))}`;
  const tabEdit = ed ? `
      <label class="sx-fld"><span>Текст</span><input type="text" data-f="text" value="${esc(l.text)}"/></label>
      <label class="sx-fld"><span>Пояснение (видят игроки)</span><textarea data-f="desc" rows="3" placeholder="Что здесь, почему так названо…">${esc(l.desc || "")}</textarea></label>
      <label class="sx-fld"><span>Размер</span><input type="range" min="12" max="70" step="2" data-f="size" value="${l.size || 22}"/></label>
      ${labelPoseEditorHTML({
        curveField: "curve",
        angleField: "angle",
        curve: l.curve,
        angle: l.angle,
        defaultCurve: 0,
        hasCustom: Boolean(Number(l.curve) || Number(l.angle)),
        locked: Boolean(l.labelLocked)
      })}
      <label class="sx-check"><input type="checkbox" data-f="gmOnly" ${l.gmOnly ? "checked" : ""}/><span>Скрыть от игроков</span></label>
      <div class="sx-btns"><button type="button" data-act="del-shape" class="bad"><i class="fa-solid fa-trash"></i>Удалить</button></div>` : null;
  return ixFrame({
    key: "label", kind: "label", crumbs: [crumbSector(ctx)],
    icon: `<span class="ix-sw"><i class="fa-solid fa-feather-pointed"></i></span>`, title: l.text, sub: "Пометка картографа",
    badges: [
      isGM && l.gmOnly ? ixBadge("Скрыта от игроков", "dim", "fa-eye-slash") : "",
      isGM && l.labelLocked ? ixBadge("Подпись заморожена", "dim", "fa-lock") : ""
    ],
    acts: [{ act: "label-center", icon: "fa-crosshairs", label: "Показать" }],
    tabs: [
      ed ? { key: "edit", label: "Правка", icon: "fa-pen-ruler", html: tabEdit } : null,
      { key: "main", label: "Обзор", icon: "fa-scroll", html: tabMain }
    ],
    tab: tabOf("label")
  });
}

function inspWorld(w, ctx) {
  const { A } = ctx;
  const isGM = !!game?.user?.isGM, ed = editing();
  const activeEra = resolveActiveEra(A, D.eraId);
  const eraSt = resolveEraNodeState(activeEra, w);
  const eraMeta = ERA_STATUS_META[eraSt.status] || ERA_STATUS_META.intact;
  const subObj = (A.subsectors || []).find(x => x.name === w.sub);
  const hero = renderPlanetHero3D(w, {
    era: activeEra,
    lost: eraSt.lost,
    refCode: `REF // ${String(w.id || "WLD").toUpperCase()}`
  }) + renderClearanceBar();
  const metaHtml = renderMetaGrid([
    { label: "Степень десятины", value: w.tithe || "—" },
    { label: "Лояльность", value: w.loyalty || "Империум" },
    { label: "Население", value: w.population || "Неизвестно" },
    { label: activeEra ? `Статус · ${activeEra.code || activeEra.label}` : "Статус", value: eraSt.statusText || eraMeta.label, color: eraMeta.color }
  ]);
  const tabSummary = `
    ${metaHtml}
    ${renderLoreProse(w.desc, "Архивная сводка по этому миру ещё не внесена.")}
    ${ed ? ixSec("Правка ГМа", `
      ${renderNodeEraStatusPicker(w, A)}
      <div class="sx-btns">
        <button type="button" data-act="world-to-system" class="go" data-tooltip="Создать полноценного актёра Звёздной Системы для игры в этой точке"><i class="fa-solid fa-sun"></i>Сделать игровой системой</button>
        <button type="button" data-act="del-shape" class="bad"><i class="fa-solid fa-trash"></i>Удалить</button>
      </div>`) : ""}`;
  const linkCount = (A.routes || []).filter(r => (r.a === w.id || r.b === w.id) && (isGM || !r.gmOnly)).length;
  const wwGate = (A.webway?.nodes || []).find(n =>
    (n.id === w.webwayNodeId || n.linkedWorldId === w.id)
    && (isGM || (A.webway?.enabled !== false && !n.gmOnly && (n.revealed || n.scoutedByTerminal)))
  );
  return ixFrame({
    key: "world", kind: "world", accent: eraSt.lost ? "#e65c64" : "#e8c87a",
    hero,
    crumbs: [crumbSector(ctx), w.sub ? { label: w.sub, data: subObj ? { pick: "subsector", id: subObj.id } : null } : null],
    icon: `<span class="ix-sw"><i class="fa-solid ${wwGate ? "fa-dharmachakra" : (eraSt.lost ? "fa-skull" : "fa-earth-europe")}"></i></span>`,
    title: `${w.capital || w.key ? "✠ " : ""}${w.name}`,
    sub: `${w.type || "Мир Империума"}${w.sub ? ` · ${w.sub}` : ""}`,
    badges: [
      wwGate ? ixBadge("Врата Паутины", "gold", "fa-dharmachakra") : "",
      eraSt.lost ? ixBadge("Разрушен / Потерян", "bad", "fa-skull") : "",
      eraSt.besieged ? ixBadge("В осаде", "gold", "fa-fire") : "",
      eraSt.warpCut ? ixBadge("Отрезан бурей", "dim", "fa-hurricane") : ""
    ],
    acts: [
      wwGate ? { act: "open-webway-node", icon: "fa-dharmachakra", label: "Войти в Паутину", cls: "pri", tip: `Перейти к узлу Паутины: ${wwGate.name}`, data: { wwnode: wwGate.id } } : null,
      { act: "world-center", icon: "fa-crosshairs", label: "Показать" },
      isGM ? { act: "world-to-system", icon: "fa-sun", label: "В игровую систему", tip: "Превратить в актёра Звёздной Системы" } : null
    ].filter(Boolean),
    tabs: [
      { key: "main", label: "Сводка", icon: "fa-scroll", html: tabSummary },
      { key: "ways", label: "Связи", icon: "fa-diagram-project", count: linkCount || null, html: renderConstellationTab(w.id, ctx) },
      { key: "chron", label: "Хроника", icon: "fa-hourglass-half", html: renderChronicleTab(w.id, ctx, isGM) }
    ], tab: tabOf("world")
  });
}
