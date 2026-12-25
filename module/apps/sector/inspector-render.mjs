// module/apps/sector/inspector-render.mjs
// Вспомогательные рендереры инспектора Картографа Сектора:
// звёздная система, варп-маршрут, обзорный мир, 3D-герой тела и общие виджеты строк.

import { planetSource } from "./webgl/planet-presets.mjs";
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
import { bodiesListHTML, keyWorlds, bodyIcon, canComplete } from "../sector-system.mjs";
import { fleetList } from "../sector-fleet.mjs";
import { ixFrame, ixSec, ixRow, ixNote, ixBadge } from "../sector-ix.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  STAR_COLOR, FACTION, ROUTE_KINDS,
  D, editing, rawEnvelope, activeAtlasId, findAtlasIdForShip, isGmView
} from "./state-storage.mjs";
import { travelEstimate, regionList, activeCommandShip } from "./systems-ctx.mjs";
import { starAnimUrl } from "./map-backdrop.mjs";
import { ERA_STATUS_META, resolveActiveEra, resolveEraNodeState } from "./holo-visual.mjs";
import {
  renderClearanceBar, renderPlanetHero3D, renderMetaGrid, renderLoreProse,
  renderConstellationTab, renderChronicleTab, renderNodeEraStatusPicker
} from "./dossier-widgets.mjs";
import { STAR_FILTER } from "./system-look.mjs";
import {
  STRUCTURE_SECTOR_MODEL_IDS, readExplicitSectorModelFlag,
  resolveSectorModelId, resolveBodySectorModelId, sectorModelUrl, sectorModelPreviewUrl
} from "./sector-models.mjs";
import { resolveDiverseBodySpec, resolveGlbModelUrl } from "./system3d/specs.mjs";

function chipList(arr) { return arr.length ? `<div class="sx-chips">${arr.join("")}</div>` : ""; }

export function resChips(res, limit = 13) {
  const list = Object.entries(res || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, limit);
  if (!list.length) return ixNote("Сведений о ресурсах нет.");
  return `<div class="sx-res">${list.map(([k, v]) => `<span data-tooltip="${RESOURCE_TYPES[k].label}"><img src="${RESOURCE_ICONS[k]}" alt=""/><small>${RESOURCE_TYPES[k].label}</small><b>${v}</b></span>`).join("")}</div>`;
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

export const sysRow = (s, meta) => ixRow({
  icon: starIco(s.starClass, false, s),
  name: `${s.key || s.capital ? "✦ " : ""}${s.name}`,
  meta,
  data: { pick: "system", id: s.id },
  on: D.sel?.kind === "system" && D.sel.id === s.id,
  cls: s.lost ? "lost" : "",
  q: s.name.toLowerCase()
});

/** Ключ досье → активная вкладка. */
export const tabOf = key => D.itab?.[key];

/** Путь «Сектор › …» для шапок. */
export function crumbSector(ctx) { return { label: ctx.sectorName, data: { act: "ix-home" } }; }

/** 3D-превью выбранного небесного тела в шапке инспектора. */
export function renderBodyHeroHTML(b) {
  const maskedBody = !isGmView() && !b.system?.scouted && !!b.system?.signal;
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
    ? renderPlanetHero3D(planetSource(b), { asStar: bt === "star", previewSize: bt === "star", glbUrl: heroGlbUrl, glbLodUrl: heroGlbLodUrl, previewUrl: heroPreviewUrl })
    : "";
  return heroInnerHtml ? `<div class="dx-body-hero">${heroInnerHtml}</div>` : "";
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

// ── Звёздная система ─────────────────────────────────────────────────────
export function inspSystem(s, ctx) {
  const { A } = ctx;
  const isGM = isGmView(), ed = editing();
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
    ? planetSource(heroBody)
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

// ── Варп-маршрут ─────────────────────────────────────────────────────────
export function inspRoute(r, ctx) {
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

// ── Обзорный канонический мир (без актора starSystem) ───────────────────
export function inspWorld(w, ctx) {
  const { A } = ctx;
  const isGM = isGmView(), ed = editing();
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
