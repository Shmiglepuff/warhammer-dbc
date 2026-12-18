// module/apps/sector/system-editor.mjs
// Интерактивный редактор звёздной системы (правая панель инструментов + добавление тел по ЛКМ с автонастройкой орбит).

import {
  BODY_TYPES, ZONES, STAR_CLASSES, STAR_CONFIGS, BODY_SIZES, CLIMATE,
  WORLD_CLASSES, WORLD_ENVIRONMENTS, ALLEGIANCE, XENOS_SPECIES,
  buildManualCelestialBody
} from "../../constants/star-system.mjs";
import {
  STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_COLOR_PRESETS,
  normalizeStarHex, normalizeStarSize, resolveStarAppearance, rollRandomStar
} from "../../constants/star-appearance.mjs";
import {
  renderStarClassOptionsHTML, renderStarColorPresetOptionsHTML
} from "../../sheets/star-system/star-generator-dialog.mjs";
import {
  SYSTEM_ZONE_KINDS, SYSTEM_ZONE_SHAPES, SYSTEM_ZONE_INTENSITIES,
  makeSystemZoneId, normalizeSystemZone, normalizeSystemZones, resolveZoneColors
} from "../../constants/system-zones.mjs";
import { genUnique, toRoman } from "../../constants/name-gen.mjs";
import { worldNames } from "../../constants/star-view.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { resolveCelestialBodyIcon } from "../../helpers/hud-icons.mjs";
import { D, CB } from "./state-storage.mjs";
import { CX, CY, ZONE_ORDER, isStar, modelsForBodyType } from "./system-look.mjs";
import { STRUCTURE_SECTOR_MODEL_IDS, SPHERICAL_BODY_TYPES, readExplicitSectorModelFlag } from "./sector-models.mjs";

/** Палитра инструментов редактора внутри звёздной системы. */
export const SYS_TOOLS = [
  { key: "select",       keycap: "V", icon: "fa-arrow-pointer", short: "Выбор",       label: "Выделять, осматривать и быстро править объекты (V)" },
  { key: "erase",        keycap: "X", icon: "fa-eraser",        short: "Ластик",      label: "Удалить объект системы по клику ЛКМ (X)" },
  { key: "planet",       keycap: "P", icon: "fa-earth-europe",  short: "Планета",     label: "Поставить планету на орбиту; клик по планете — сделать спутником (P)" },
  { key: "gasGiant",     keycap: "G", icon: "fa-globe",         short: "Газ. гигант", label: "Поставить газовый гигант на орбиту (G)" },
  { key: "star",         keycap: "S", icon: "fa-sun",           short: "Звезда",      label: "Добавить светило (двойная или тройная система) (S)" },
  { key: "moon",         keycap: "M", icon: "fa-moon",          short: "Спутник",     label: "Добавить спутник/луну (кликните прямо по планете или гиганту) (M)" },
  { key: "asteroidBelt", keycap: "B", icon: "fa-ring",          short: "Пояс",        label: "Добавить астероидный пояс на орбиту (B)" },
  { key: "station",      keycap: "T", icon: "fa-satellite",     short: "Станция",     label: "Добавить станцию (клик по планете — станция на её орбите) (T)" },
  { key: "derelict",     keycap: "D", icon: "fa-meteor",        short: "Скиталец",    label: "Добавить космического скитальца / остов корабля (D)" },
  { key: "warpGate",     keycap: "W", icon: "fa-dharmachakra",  short: "Варп-врата",  label: "Добавить варп-врата / астральный маяк (W)" },
  { key: "anomaly",      keycap: "A", icon: "fa-atom",          short: "Аномалия",    label: "Добавить варп- или гравитационную аномалию (A)" },
  { key: "dustCloud",    keycap: "F", icon: "fa-smog",          short: "Поле/Облако", label: "Добавить пылевое облако, астероидное или радиационное поле (F)" },
  { key: "sysZone",      keycap: "Z", icon: "fa-cloud-bolt",    short: "Зона/Туман.", label: "Добавить крупную радиационную зону, туманность, пылевое облако или варп-марево (Z)" }
];

export const SYS_TOOL_BY_KEY = Object.fromEntries(SYS_TOOLS.map(t => [t.key, t]));

/** Горячие клавиши редактора системы (латиница и кириллица). */
export const SYS_TOOL_HOTKEYS = {
  v: "select",       м: "select",
  x: "erase",        ч: "erase",
  p: "planet",       з: "planet",
  g: "gasGiant",     п: "gasGiant",
  s: "star",         ы: "star",
  m: "moon",         ь: "moon",
  b: "asteroidBelt", и: "asteroidBelt",
  t: "station",      е: "station",
  d: "derelict",     в: "derelict",
  w: "warpGate",     ц: "warpGate",
  a: "anomaly",      ф: "anomaly",
  f: "dustCloud",    а: "dustCloud",
  z: "sysZone",      я: "sysZone"
};

/** Может ли тело принимать спутники / орбитальные объекты при клике по нему. */
export function canHostSatellite(body) {
  const bt = body?.system?.bodyType;
  return bt === "planet" || bt === "gasGiant";
}

/** Текст нижней строки подсказки для активного инструмента системы. */
export function sysToolHint(tool = D.sysTool) {
  const key = SYS_TOOL_BY_KEY[tool] ? tool : "select";
  if (key === "select") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-pen-ruler"></i><b>Редактор системы · Выбор (V):</b> клик по телу — быстрая правка справа · выберите инструмент справа, чтобы ставить объекты по ЛКМ</span>`;
  }
  if (key === "erase") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-eraser"></i><b>Ластик (X):</b> кликните ЛКМ по любому телу в системе, чтобы удалить его · Esc — к выбору</span>`;
  }
  if (key === "star") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-sun"></i><b>Добавить звезду (S):</b> ЛКМ у центра — тесная двойная · ЛКМ вдали — дальняя звезда-компаньон · Esc — выбор</span>`;
  }
  if (key === "moon") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-moon"></i><b>Добавить спутник (M):</b> кликните ЛКМ прямо по планете или газовому гиганту, чтобы привязать спутник к её орбите</span>`;
  }
  if (key === "asteroidBelt") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-ring"></i><b>Астероидный пояс (B):</b> кликните ЛКМ на нужную дистанцию от звезды — зона и орбита настроятся сами</span>`;
  }
  if (key === "sysZone") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-cloud-bolt"></i><b>Крупная зона / Туманность (Z):</b> кликните ЛКМ в нужную область системы, чтобы создать радиационный пояс, туманность, пылевое облако или варп-марево</span>`;
  }
  const meta = SYS_TOOL_BY_KEY[key];
  return `<span class="sx-hint-tx"><i class="fa-solid ${meta.icon}"></i><b>${esc(meta.short)} (${meta.keycap}):</b> ЛКМ в пустоту — поставить на орбиту · ЛКМ по планете — сделать спутником/орбитальным объектом · Esc — выбор</span>`;
}

/**
 * Автоматически вычисляет зону, звезду-хозяина, орбитальный слот (0..1000), угол и координаты
 * для клика в 3D/2D пространстве системы (worldX, worldZ относительно CX/CY).
 */
export function computeOrbitPlacement(lay, worldX, worldZ, hitBody = null, tool = "planet") {
  const groups = lay?.groups?.length ? lay.groups : [{ gi: 0, c: [CX, CY], stars: [], orbits: [] }];
  let bestGr = groups[0], bestDist = Infinity;
  for (const gr of groups) {
    const gcx = (gr.c?.[0] ?? CX) - CX;
    const gcz = (gr.c?.[1] ?? CY) - CY;
    const d = Math.hypot(worldX - gcx, worldZ - gcz);
    if (d < bestDist) { bestDist = d; bestGr = gr; }
  }
  const gcx = (bestGr.c?.[0] ?? CX) - CX;
  const gcz = (bestGr.c?.[1] ?? CY) - CY;
  const rClick = Math.hypot(worldX - gcx, worldZ - gcz);
  const orbitAngle = Math.round(((Math.atan2(worldX - gcx, -(worldZ - gcz)) * 180 / Math.PI) + 360) % 360) % 360;

  const zoneR = lay?.zoneR || {
    innerCauldron: [96, 250],
    primaryBiosphere: [250, 432],
    outerReaches: [432, 640]
  };
  let zone = "primaryBiosphere";
  if (rClick <= zoneR.innerCauldron[1]) zone = "innerCauldron";
  else if (rClick <= zoneR.primaryBiosphere[1]) zone = "primaryBiosphere";
  else zone = "outerReaches";

  const zBounds = bestGr.gi === 0 ? (zoneR[zone] || [100, 400]) : [28, Math.max(120, rClick + 36)];
  const zSpan = Math.max(1, zBounds[1] - zBounds[0]);
  const orbitOrder = Math.round(Math.max(0, Math.min(1000, ((rClick - zBounds[0]) / zSpan) * 1000)));
  const orbitPos = [Math.round(worldX + CX), Math.round(worldZ + CY)];

  const canAttachSat = hitBody && canHostSatellite(hitBody) && tool !== "star" && tool !== "asteroidBelt";
  if (canAttachSat) {
    const bodyType = (tool === "planet" || tool === "gasGiant" || tool === "moon") ? "moon" : tool;
    return {
      tool,
      bodyType,
      zone: hitBody.system?.zone && ZONES[hitBody.system.zone] ? hitBody.system.zone : zone,
      parentId: hitBody.id,
      starGroup: bestGr.gi,
      orbitOrder: 500,
      orbitAngle,
      orbitPos,
      rClick,
      gcx,
      gcz,
      asSatellite: true,
      hostBody: hitBody
    };
  }

  if (tool === "star") {
    const innerEdge = (zoneR.innerCauldron?.[0] || 96) * 1.45;
    const closeBinary = rClick <= innerEdge && bestGr.stars.length < 2;
    return {
      tool,
      bodyType: "star",
      zone: "innerCauldron",
      parentId: "",
      starGroup: closeBinary ? bestGr.gi : groups.length,
      orbitOrder: 0,
      orbitAngle,
      orbitPos,
      rClick,
      gcx,
      gcz,
      asSatellite: false,
      hostBody: null
    };
  }

  if (tool === "moon") {
    // Если инструмент «Спутник» кликнул в пустое место — автоматически предлагаем ближайшую планету/гигант как хозяина
    let nearestHost = null, bestHostD = Infinity;
    for (const gr of groups) {
      const cx0 = (gr.c?.[0] ?? CX) - CX, cz0 = (gr.c?.[1] ?? CY) - CY;
      for (const o of (gr.orbits || [])) {
        if (!canHostSatellite(o.b)) continue;
        const dr = Math.abs(rClick - o.r) + Math.hypot(cx0 - gcx, cz0 - gcz);
        if (dr < bestHostD) { bestHostD = dr; nearestHost = o.b; }
      }
    }
    return {
      tool,
      bodyType: "moon",
      zone: nearestHost?.system?.zone && ZONES[nearestHost.system.zone] ? nearestHost.system.zone : zone,
      parentId: nearestHost?.id || bestGr.stars?.[0]?.id || "",
      starGroup: bestGr.gi,
      orbitOrder,
      orbitAngle,
      orbitPos,
      rClick,
      gcx,
      gcz,
      asSatellite: Boolean(nearestHost),
      hostBody: nearestHost
    };
  }

  return {
    tool,
    bodyType: BODY_TYPES[tool] ? tool : "planet",
    zone,
    parentId: bestGr.stars?.[0]?.id || "",
    starGroup: bestGr.gi,
    orbitOrder,
    orbitAngle,
    orbitPos,
    rClick,
    gcx,
    gcz,
    asSatellite: false,
    hostBody: null
  };
}

function parentOptionsHTML(actor, currentId = "", excludeId = "") {
  const bodies = actor?.items?.filter(i => i.type === "celestialBody" && i.id !== excludeId) || [];
  const stars = bodies.filter(isStar);
  const hosts = bodies.filter(canHostSatellite);
  const parts = [`<option value="">— Авто (главная звезда) —</option>`];
  if (stars.length) {
    parts.push(`<optgroup label="Звёзды системы">`);
    for (const st of stars) {
      parts.push(`<option value="${esc(st.id)}" ${st.id === currentId ? "selected" : ""}>☀ ${esc(st.name)} (${esc(STAR_CLASSES[st.system.starClass] || "Звезда")})</option>`);
    }
    parts.push(`</optgroup>`);
  }
  if (hosts.length) {
    parts.push(`<optgroup label="Планеты и гиганты (как спутник)">`);
    for (const pl of hosts) {
      parts.push(`<option value="${esc(pl.id)}" ${pl.id === currentId ? "selected" : ""}>🪐 ${esc(pl.name)} · ${esc(ZONES[pl.system.zone] || "Орбита")}</option>`);
    }
    parts.push(`</optgroup>`);
  }
  return parts.join("");
}

/** Правая студийная панель редактора звёздной системы (вверху .sx-insp в режиме правки). */
export function renderSystemEditorPanel(actor, selectedBody = null) {
  if (!actor || !game.user?.isGM) return "";
  const activeTool = SYS_TOOL_BY_KEY[D.sysTool] ? D.sysTool : "select";
  const tiles = SYS_TOOLS.map(t => `
    <a class="sx-sys-tile ${activeTool === t.key ? "active" : ""} ${t.key === "erase" ? "is-danger" : ""}"
       data-systool="${esc(t.key)}"
       data-tooltip="${esc(t.label)}">
      <i class="fa-solid ${t.icon}"></i>
      <span>${esc(t.short)}</span>
      <kbd>${esc(t.keycap)}</kbd>
    </a>`).join("");

  const modeTip = activeTool === "select"
    ? "Выберите инструмент выше и кликните ЛКМ по орбите. Клик ЛКМ по существующей планете сразу добавит ей спутник."
    : activeTool === "erase"
      ? "Режим удаления: кликните ЛКМ по любому телу, поясу или станции на схеме системы."
      : activeTool === "moon"
        ? "Кликните ЛКМ по планете или газовому гиганту — откроется окно спутника с авто-привязкой к этой планете."
        : activeTool === "star"
          ? "Кликните ЛКМ ближе к центру (тесная двойная) или дальше от орбит (далёкий компаньон)."
          : activeTool === "sysZone"
            ? "Кликните ЛКМ в пустоту — откроется настройка радиационной зоны, туманности, пылевого облака или варп-марева."
            : "Кликните ЛКМ на нужную орбиту — зона и слот настроятся сами. Клик прямо по планете привяжет объект как её спутник.";

  let selHtml = "";
  if (selectedBody) {
    const s = selectedBody.system || {};
    const starMode = isStar(selectedBody);
    const planetish = s.bodyType === "planet" || s.bodyType === "moon";
    const canMoon = canHostSatellite(selectedBody);
    const modelList = modelsForBodyType(s.bodyType);
    const curVar = s.modelVariant !== undefined && s.modelVariant !== null ? String(s.modelVariant) : "";
    const curSectorModel = readExplicitSectorModelFlag(selectedBody, { unwrapActor: false });
    selHtml = `
      <div class="sx-sys-ed-sel" data-edit-body="${esc(selectedBody.id)}">
        <div class="sx-sys-ed-sel-hd">
          <span><i class="fa-solid fa-sliders"></i>${esc(BODY_TYPES[s.bodyType]?.label || "Объект")}</span>
          <div class="sx-sys-ed-sel-acts">
            ${canMoon ? `<a data-act="sys-add-moon" data-host="${esc(selectedBody.id)}" data-tooltip="Добавить спутник к «${esc(selectedBody.name)}»"><i class="fa-solid fa-moon"></i>+ Спутник</a>` : ""}
            <a data-act="body-sheet" data-tooltip="Открыть полный лист небесного тела"><i class="fa-solid fa-book-open"></i></a>
            <a class="is-bad" data-act="sys-body-del" data-id="${esc(selectedBody.id)}" data-tooltip="Удалить этот объект из системы"><i class="fa-solid fa-trash"></i></a>
          </div>
        </div>
        <label class="sx-fld"><span>Название</span><input type="text" data-body-f="name" value="${esc(selectedBody.name)}"/></label>
        ${starMode ? (() => {
          const stApp = resolveStarAppearance({
            starClass: s.starClass || "yellowDwarf",
            starColorPreset: s.starColorPreset,
            starCustomColor: s.starCustomColor,
            starSize: s.starSize
          });
          const swHtml = Object.values(STAR_COLOR_PRESETS).map(p => {
            const on = !s.starCustomColor && s.starColorPreset === p.key;
            return `<a class="sx-star-sw${on ? " on" : ""}" data-act="sys-star-preset-pick" data-preset="${esc(p.key)}" style="--sw:${esc(p.hex)}" data-tooltip="${esc(p.label)} (${esc(p.hex.toUpperCase())})"></a>`;
          }).join("");
          return `
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Класс звезды / дыры</span>
              <select data-body-f="starClass">${renderStarClassOptionsHTML(s.starClass || "yellowDwarf")}</select>
            </label>
            <label class="sx-fld"><span>Группа (0 — центр)</span>
              <input type="number" data-body-f="starGroup" min="0" max="2" step="1" value="${Number(s.starGroup) || 0}"/>
            </label>
          </div>
          <label class="sx-fld">
            <span>Размер светила / дыры: <b data-star-size-readout>${stApp.sizeTier}/10 · ${esc(stApp.sizeLabel)}${stApp.hasExplicitSize ? "" : " (авто)"}</b></span>
            <div class="sx-star-rng-row">
              <input type="range" data-body-f="starSize" min="${STAR_SIZE_MIN}" max="${STAR_SIZE_MAX}" step="1" value="${stApp.sizeTier}"/>
              <a class="${stApp.hasExplicitSize ? "" : "on"}" data-act="sys-star-size-auto" data-tooltip="Вернуть автоматический размер по классу">Авто</a>
            </div>
          </label>
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Цветовой шаблон</span>
              <select data-body-f="starColorPreset">${renderStarColorPresetOptionsHTML(s.starColorPreset || "")}</select>
            </label>
            <label class="sx-fld"><span>Свой цвет</span>
              <div class="sx-zcol-row">
                <input type="color" data-body-f="starCustomColor" value="${esc(stApp.hex)}"/>
                ${s.starCustomColor ? `<a data-act="sys-star-color-clear" data-tooltip="Сбросить свой цвет"><i class="fa-solid fa-rotate-left"></i></a>` : ""}
              </div>
            </label>
          </div>
          <div class="sx-star-sw-row">${swHtml}</div>
          <div class="sx-btns" style="margin-top:6px">
            <button type="button" data-act="sys-star-gen" data-body="${esc(selectedBody.id)}" data-tooltip="Открыть 3D-генератор звёзд и сингулярностей с живым предпросмотром"><i class="fa-solid fa-sun"></i>3D Генератор звезды</button>
          </div>`;
        })() : `
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Зона орбиты</span>
              <select data-body-f="zone">${ZONE_ORDER.map(z => `<option value="${esc(z)}" ${z === (s.zone || "primaryBiosphere") ? "selected" : ""}>${esc(ZONES[z])}</option>`).join("")}</select>
            </label>
            <label class="sx-fld"><span>Орбита вокруг</span>
              <select data-body-f="parentId">${parentOptionsHTML(actor, s.parentId || "", selectedBody.id)}</select>
            </label>
          </div>
          ${planetish ? `
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Класс мира</span>
              <select data-body-f="worldClass"><option value="">— Нет —</option>${Object.entries(WORLD_CLASSES).map(([k, v]) => `<option value="${esc(k)}" ${k === s.worldClass ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
            </label>
            <label class="sx-fld"><span>Климат</span>
              <select data-body-f="climate"><option value="">— Авто —</option>${Object.entries(CLIMATE).map(([k, v]) => `<option value="${esc(k)}" ${k === s.climate ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
            </label>
          </div>` : ""}
          <label class="sx-fld"><span>Принадлежность</span>
            <select data-body-f="allegiance"><option value="">— Не заселён —</option>${Object.entries(ALLEGIANCE).map(([k, v]) => `<option value="${esc(k)}" ${k === s.allegiance ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
          </label>
          ${modelList ? `
          <label class="sx-fld"><span>3D-модель объекта</span>
            <select data-body-f="modelVariant">
              <option value="" ${curVar === "" ? "selected" : ""}>— Авто (уникальная) —</option>
              ${modelList.map(m => `<option value="${m.id}" ${curVar === String(m.id) ? "selected" : ""}>${esc(m.label)}</option>`).join("")}
            </select>
          </label>` : ""}
          ${!SPHERICAL_BODY_TYPES.has(s.bodyType) ? `
          <label class="sx-fld"><span>3D-модель сооружения</span>
            <select data-body-f="sectorModel">
              <option value="" ${curSectorModel === "" ? "selected" : ""}>— Авто / стандартная —</option>
              <option value="none" ${curSectorModel === "none" ? "selected" : ""}>Без подмены (процедурная)</option>
              ${Object.entries(STRUCTURE_SECTOR_MODEL_IDS).map(([mk, mv]) => `<option value="${esc(mk)}" ${curSectorModel === mk ? "selected" : ""}>${esc(mv.label)}</option>`).join("")}
            </select>
          </label>` : ""}
          <div class="sx-edit-checks">
            <label class="sx-check"><input type="checkbox" data-body-f="scouted" ${s.scouted ? "checked" : ""}/><span>Разведано игрокам</span></label>
            <label class="sx-check"><input type="checkbox" data-body-f="signal" ${s.signal ? "checked" : ""}/><span>Скрыть сигналом</span></label>
          </div>`}
      </div>`;
  }

  return `<section class="sx-sys-ed">
    <div class="sx-sys-ed-hd">
      <div class="sx-sys-ed-title">
        <i class="fa-solid fa-compass-drafting"></i>
        <span>Редактор системы</span>
      </div>
      <a class="sx-sys-ed-gen" data-act="sys-open-generator" data-tooltip="Открыть Астрокартографический конструктор (перегенерация или настройка всей системы)">
        <i class="fa-solid fa-wand-magic-sparkles"></i>Конструктор
      </a>
    </div>
    <div class="sx-sys-ed-grid">${tiles}</div>
    <div class="sx-sys-ed-tip"><i class="fa-solid fa-circle-info"></i><span>${esc(modeTip)}</span></div>
    ${selHtml}
  </section>`;
}

function suggestBodyName(actor, bodyType, hostBody = null) {
  const avoid = worldNames();
  for (const it of (actor?.items || [])) if (it.name) avoid.add(it.name);
  if (bodyType === "moon" && hostBody) {
    const existingMoons = (actor?.items || []).filter(i => i.type === "celestialBody" && i.system?.parentId === hostBody.id).length;
    const suffix = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][existingMoons] || toRoman(existingMoons + 1);
    const candidate = `${hostBody.name}-${suffix}`;
    if (!avoid.has(candidate)) return candidate;
    return genUnique(avoid, { kind: "planet", number: true });
  }
  const kind = bodyType === "star" ? "base"
    : bodyType === "anomaly" ? "anomaly"
    : (bodyType === "planet" || bodyType === "gasGiant" || bodyType === "moon") ? "planet"
    : (bodyType === "station" || bodyType === "derelict") ? "station"
    : ["asteroidBelt", "asteroidField", "asteroidCluster", "dustCloud", "radiationField", "gravityRiptide", "warpGate"].includes(bodyType) ? "asteroid" : "system";
  return genUnique(avoid, { kind, number: bodyType === "moon" });
}

async function syncStarConfigAfterStarChange(actor) {
  const stars = actor.items.filter(i => i.type === "celestialBody" && isStar(i));
  const groups = new Set(stars.map(s => Number(s.system?.starGroup) || 0));
  let cfg = STAR_CONFIGS.single;
  if (stars.length === 2) cfg = groups.size > 1 ? STAR_CONFIGS.wideBinary : STAR_CONFIGS.closeBinary;
  else if (stars.length >= 3) cfg = groups.size >= 3 ? STAR_CONFIGS.wideTrinary : STAR_CONFIGS.trinary;
  if (actor.system?.starConfig !== cfg) await actor.update({ "system.starConfig": cfg });
}

/** Диалог добавления небесного тела по ЛКМ в редакторе системы с автонастройкой орбиты и физики. */
export async function openSystemPlaceBodyDialog(actor, placement) {
  if (!actor || !game.user?.isGM) return null;
  const pl = placement || {};
  const initType = BODY_TYPES[pl.bodyType] ? pl.bodyType : "planet";
  const initZone = ZONES[pl.zone] ? pl.zone : "primaryBiosphere";
  const initParent = pl.parentId || "";
  const initHost = pl.hostBody || (initParent ? actor.items.get(initParent) : null);
  const initName = suggestBodyName(actor, initType, pl.asSatellite ? initHost : null);
  const initScouted = !["anomaly", "derelict"].includes(initType);
  const initRings = initType === "gasGiant";

  const ctxLine = pl.asSatellite && initHost
    ? `Спутник / орбита тела «${initHost.name}» · ${ZONES[initZone]}`
    : initType === "star"
      ? (pl.starGroup > 0 ? `Далёкая звезда-компаньон (группа #${pl.starGroup + 1})` : "Центральное светило (тесная пара)")
      : `Орбита: ${ZONES[initZone]} · авто-слот (${pl.orbitAngle ?? 0}°)`;

  const bodyTypeOpts = Object.entries(BODY_TYPES)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === initType ? "selected" : ""}>${v.icon} ${esc(v.label)}</option>`).join("");
  const zoneOpts = ZONE_ORDER
    .map(z => `<option value="${esc(z)}" ${z === initZone ? "selected" : ""}>${esc(ZONES[z])}</option>`).join("");
  const starClassOpts = renderStarClassOptionsHTML("yellowDwarf");
  const starPresetOpts = renderStarColorPresetOptionsHTML("");
  const wcOpts = `<option value="">— Авто / без класса —</option>` + Object.entries(WORLD_CLASSES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const envOpts = `<option value="">— Авто по климату —</option>` + Object.entries(WORLD_ENVIRONMENTS)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const climOpts = `<option value="">— Авто по зоне —</option>` + Object.entries(CLIMATE)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const sizeOpts = `<option value="">— Авто —</option>` + Object.entries(BODY_SIZES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const allegOpts = `<option value="">— Не заселён / нейтрально —</option>` + Object.entries(ALLEGIANCE)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const xenosOpts = Object.entries(XENOS_SPECIES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");

  const content = `
    <div class="ss-gen ss-place">
      <div class="ss-gen-banner">
        <div class="ss-gen-orb ${initType === "star" ? "" : "is-body"}"><i class="fa-solid ${SYS_TOOL_BY_KEY[pl.tool]?.icon || "fa-earth-europe"}"></i></div>
        <div class="ss-gen-head">
          <div class="ss-gen-title">НОВЫЙ ОБЪЕКТ В СИСТЕМЕ «${esc(actor.name)}»</div>
          <div class="ss-gen-sub" id="sp-ctx-line">${esc(ctxLine)}</div>
        </div>
      </div>

      <div class="ss-gen-sec">
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-tag"></i> ОСНОВНОЕ И ОРБИТА</span><small>автонастройка по точке клика</small></div>
        <div class="ss-place-name-row">
          <label class="ss-gen-fld">
            <span>Название объекта</span>
            <input type="text" id="sp-name" value="${esc(initName)}" placeholder="Название небесного тела…"/>
          </label>
          <button type="button" class="ss-place-reroll" id="sp-reroll" data-tooltip="Подобрать другое лорное имя"><i class="fa-solid fa-dice"></i></button>
        </div>
        <div class="ss-gen-grid3 ss-place-g2">
          <label class="ss-gen-fld">
            <span>Тип объекта</span>
            <select id="sp-type">${bodyTypeOpts}</select>
          </label>
          <label class="ss-gen-fld" data-sp-nonstar>
            <span>Орбитальная зона</span>
            <select id="sp-zone">${zoneOpts}</select>
          </label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sp-nonstar>
          <label class="ss-gen-fld">
            <span>Обращается вокруг</span>
            <select id="sp-parent">${parentOptionsHTML(actor, initParent)}</select>
          </label>
          <label class="ss-gen-fld" data-sp-planetish>
            <span>Размер тела</span>
            <select id="sp-size">${sizeOpts}</select>
          </label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sp-star>
          <label class="ss-gen-fld">
            <span>Класс звезды / дыры</span>
            <select id="sp-star-class">${starClassOpts}</select>
          </label>
          <label class="ss-gen-fld">
            <span>Положение светила</span>
            <select id="sp-star-group">
              <option value="0" ${(pl.starGroup || 0) === 0 ? "selected" : ""}>В центре (тесная двойная)</option>
              <option value="1" ${pl.starGroup === 1 ? "selected" : ""}>Далёкий компаньон (группа 2)</option>
              <option value="2" ${(pl.starGroup || 0) >= 2 ? "selected" : ""}>Тройная — дальний край (группа 3)</option>
            </select>
          </label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sp-star>
          <label class="ss-gen-fld">
            <span>Размер (1–10): <b id="sp-star-size-val">Авто (5/10)</b></span>
            <input type="range" id="sp-star-size" min="${STAR_SIZE_MIN}" max="${STAR_SIZE_MAX}" step="1" value="5"/>
          </label>
          <label class="ss-gen-check" style="align-self:end;padding-bottom:4px">
            <input type="checkbox" id="sp-star-size-auto" checked/>
            <span>Авто-размер по классу</span>
          </label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sp-star>
          <label class="ss-gen-fld">
            <span>Цветовой шаблон</span>
            <select id="sp-star-preset">${starPresetOpts}</select>
          </label>
          <label class="ss-gen-fld">
            <span>Свой цвет</span>
            <div class="sx-zcol-row">
              <input type="checkbox" id="sp-star-usecol" data-tooltip="Задать произвольный цвет"/>
              <input type="color" id="sp-star-col" value="#ffd65a" disabled/>
              <button type="button" class="ss-place-reroll" id="sp-star-roll-star" data-tooltip="Случайная звезда (цвет + размер)"><i class="fa-solid fa-sun"></i></button>
              <button type="button" class="ss-place-reroll" id="sp-star-roll-hole" data-tooltip="Случайная Чёрная / Белая / Красная дыра"><i class="fa-solid fa-circle-dot"></i></button>
            </div>
          </label>
        </div>
      </div>

      <div class="ss-gen-sec" data-sp-nonstar>
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-earth-europe"></i> СВОЙСТВА, ПРИНАДЛЕЖНОСТЬ И ФИЗИКА</span></div>
        <label class="ss-gen-check ss-place-auto">
          <input type="checkbox" id="sp-autogen" checked/>
          <span>Автоматически настроить физику, гравитацию, атмосферу, экосистему и ресурсы под орбиту</span>
        </label>
        <div class="ss-gen-grid3" data-sp-rocky>
          <label class="ss-gen-fld"><span>Класс мира</span><select id="sp-wc">${wcOpts}</select></label>
          <label class="ss-gen-fld"><span>Среда / биом</span><select id="sp-env">${envOpts}</select></label>
          <label class="ss-gen-fld"><span>Климат</span><select id="sp-climate">${climOpts}</select></label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2">
          <label class="ss-gen-fld"><span>Принадлежность / фракция</span><select id="sp-alleg">${allegOpts}</select></label>
          <label class="ss-gen-fld" id="sp-xenos-wrap"><span>Вид ксеносов</span><select id="sp-xenos">${xenosOpts}</select></label>
        </div>
        <label class="ss-gen-fld" id="sp-model-wrap" style="display:none">
          <span>3D-модель объекта</span>
          <select id="sp-model"><option value="">— Авто (уникальная) —</option></select>
        </label>
        <div class="ss-place-flags">
          <label class="ss-gen-check" data-sp-planetish><input type="checkbox" id="sp-rings" ${initRings ? "checked" : ""}/><span>Планетарные кольца</span></label>
          <label class="ss-gen-check" data-sp-planetish><input type="checkbox" id="sp-exotic"/><span>Экзотический мир</span></label>
          <label class="ss-gen-check"><input type="checkbox" id="sp-scouted" ${initScouted ? "checked" : ""}/><span>Разведано (видно игрокам)</span></label>
          <label class="ss-gen-check"><input type="checkbox" id="sp-signal"/><span>Скрыть как «Сигнал»</span></label>
        </div>
        <label class="ss-gen-fld ss-place-desc">
          <span>Краткое описание / особенность (необязательно)</span>
          <input type="text" id="sp-desc" placeholder="Оставьте пустым для авто-описания…"/>
        </label>
      </div>
    </div>`;

  return new Promise(resolve => {
    let settled = false;
    const finish = val => { if (!settled) { settled = true; resolve(val); } };

    const collectAndCreate = async (html, openSheet = false) => {
      const root = html?.[0] || html;
      const bodyType = root.querySelector("#sp-type")?.value || initType;
      const zone = root.querySelector("#sp-zone")?.value || initZone;
      const rawParent = root.querySelector("#sp-parent")?.value || "";
      const stars = actor.items.filter(i => i.type === "celestialBody" && isStar(i));
      const parentId = bodyType === "star" ? "" : (rawParent || stars[0]?.id || "");
      const avoid = worldNames();
      for (const it of actor.items) if (it.name) avoid.add(it.name);

      const doc = buildManualCelestialBody({
        bodyType,
        zone,
        parentId,
        name: root.querySelector("#sp-name")?.value || "",
        useNames: true,
        avoid,
        starClass: root.querySelector("#sp-star-class")?.value || "yellowDwarf",
        starColorPreset: root.querySelector("#sp-star-usecol")?.checked ? "" : (root.querySelector("#sp-star-preset")?.value || ""),
        starCustomColor: root.querySelector("#sp-star-usecol")?.checked ? normalizeStarHex(root.querySelector("#sp-star-col")?.value || "") : "",
        starSize: root.querySelector("#sp-star-size-auto")?.checked ? 0 : normalizeStarSize(root.querySelector("#sp-star-size")?.value),
        starGroup: Number(root.querySelector("#sp-star-group")?.value) || 0,
        worldClass: root.querySelector("#sp-wc")?.value || "",
        worldEnv: root.querySelector("#sp-env")?.value || "",
        climate: root.querySelector("#sp-climate")?.value || "",
        bodySize: root.querySelector("#sp-size")?.value || "",
        rings: !!root.querySelector("#sp-rings")?.checked,
        exotic: !!root.querySelector("#sp-exotic")?.checked,
        allegiance: root.querySelector("#sp-alleg")?.value || "",
        xenosSpecies: root.querySelector("#sp-xenos")?.value || "",
        scouted: !!root.querySelector("#sp-scouted")?.checked,
        signal: !!root.querySelector("#sp-signal")?.checked,
        autoGenerate: !!root.querySelector("#sp-autogen")?.checked,
        description: root.querySelector("#sp-desc")?.value || "",
        modelVariant: root.querySelector("#sp-model")?.value ?? "",
        features: actor.system?.systemFeatures || [],
        orbitOrder: pl.orbitOrder,
        orbitAngle: pl.orbitAngle,
        orbitPos: pl.orbitPos
      });
      doc.img = resolveCelestialBodyIcon(doc);
      const createdArr = await actor.createEmbeddedDocuments("Item", [doc], { keepId: true });
      const created = createdArr?.[0] || null;
      if (bodyType === "star") await syncStarConfigAfterStarChange(actor);
      if (created) {
        D.body = created.id;
        D.sel = { kind: "system", id: actor.id };
        ui.notifications?.info(`Добавлено в «${actor.name}»: ${created.name} (${BODY_TYPES[bodyType]?.label || bodyType}).`);
        CB.refresh();
        if (openSheet) created.sheet?.render(true);
      }
      finish(created);
    };

    new WhDialog({
      title: `Добавить объект — ${actor.name}`,
      content,
      buttons: {
        create: {
          icon: '<i class="fa-solid fa-plus"></i>',
          label: "Создать объект",
          callback: html => collectAndCreate(html, false)
        },
        createOpen: {
          icon: '<i class="fa-solid fa-book-open"></i>',
          label: "Создать и открыть лист",
          callback: html => collectAndCreate(html, true)
        },
        cancel: { label: "Отмена", callback: () => finish(null) }
      },
      default: "create",
      close: () => finish(null),
      render: html => {
        const root = html?.[0] || html;
        const typeSel = root.querySelector("#sp-type");
        const allegSel = root.querySelector("#sp-alleg");
        const parentSel = root.querySelector("#sp-parent");
        const zoneSel = root.querySelector("#sp-zone");
        const nameInput = root.querySelector("#sp-name");
        const xenosWrap = root.querySelector("#sp-xenos-wrap");
        const modelWrap = root.querySelector("#sp-model-wrap");
        const modelSel = root.querySelector("#sp-model");
        const ctxEl = root.querySelector("#sp-ctx-line");

        const syncVisibility = () => {
          const bt = typeSel?.value || "planet";
          const isSt = bt === "star";
          const isPl = bt === "planet" || bt === "gasGiant" || bt === "moon";
          const isRocky = bt === "planet" || bt === "moon";
          root.querySelectorAll("[data-sp-star]").forEach(n => { n.style.display = isSt ? "" : "none"; });
          root.querySelectorAll("[data-sp-nonstar]").forEach(n => { n.style.display = isSt ? "none" : ""; });
          root.querySelectorAll("[data-sp-planetish]").forEach(n => { n.style.display = isPl ? "" : "none"; });
          root.querySelectorAll("[data-sp-rocky]").forEach(n => { n.style.display = isRocky ? "" : "none"; });
          if (xenosWrap) xenosWrap.style.display = (!isSt && allegSel?.value === "xenos") ? "" : "none";
          if (modelWrap && modelSel) {
            const list = modelsForBodyType(bt);
            if (list) {
              const prevType = modelSel.dataset.forType || "";
              if (prevType !== bt) {
                modelSel.dataset.forType = bt;
                const opts = [Object.assign(document.createElement("option"), { value: "", textContent: "— Авто (уникальная) —" })];
                for (const m of list) {
                  opts.push(Object.assign(document.createElement("option"), { value: String(m.id), textContent: m.label }));
                }
                modelSel.replaceChildren(...opts);
              }
              modelWrap.style.display = "";
            } else {
              modelWrap.style.display = "none";
              modelSel.value = "";
            }
          }
          if (ctxEl) {
            const pDoc = parentSel?.value ? actor.items.get(parentSel.value) : null;
            const zLbl = ZONES[zoneSel?.value] || ZONES[initZone];
            if (isSt) {
              const sg = Number(root.querySelector("#sp-star-group")?.value) || 0;
              ctxEl.textContent = sg > 0 ? `Далёкая звезда-компаньон (группа #${sg + 1})` : "Центральное светило (тесная пара)";
            } else if (pDoc && canHostSatellite(pDoc)) {
              ctxEl.textContent = `Спутник / орбита тела «${pDoc.name}» · ${zLbl}`;
            } else {
              ctxEl.textContent = `Орбита: ${zLbl} · авто-слот (${pl.orbitAngle ?? 0}°)`;
            }
          }
        };

        typeSel?.addEventListener("change", syncVisibility);
        allegSel?.addEventListener("change", syncVisibility);
        parentSel?.addEventListener("change", () => {
          const pDoc = parentSel.value ? actor.items.get(parentSel.value) : null;
          if (pDoc && canHostSatellite(pDoc) && pDoc.system?.zone && zoneSel) {
            zoneSel.value = pDoc.system.zone;
          }
          syncVisibility();
        });
        zoneSel?.addEventListener("change", syncVisibility);
        root.querySelector("#sp-star-group")?.addEventListener("change", syncVisibility);
        const spStarCls = root.querySelector("#sp-star-class");
        const spStarSize = root.querySelector("#sp-star-size");
        const spStarAuto = root.querySelector("#sp-star-size-auto");
        const spStarSizeVal = root.querySelector("#sp-star-size-val");
        const spStarPreset = root.querySelector("#sp-star-preset");
        const spStarUseCol = root.querySelector("#sp-star-usecol");
        const spStarCol = root.querySelector("#sp-star-col");
        const syncStarControls = () => {
          const cls = spStarCls?.value || "yellowDwarf";
          const isAuto = !!spStarAuto?.checked;
          const sz = isAuto ? 0 : normalizeStarSize(spStarSize?.value);
          const useCol = !!spStarUseCol?.checked;
          const preset = useCol ? "" : (spStarPreset?.value || "");
          const custom = useCol ? normalizeStarHex(spStarCol?.value || "") : "";
          const app = resolveStarAppearance({ starClass: cls, starColorPreset: preset, starCustomColor: custom, starSize: sz });
          if (spStarSize && isAuto) spStarSize.value = String(app.sizeTier);
          if (spStarSizeVal) {
            spStarSizeVal.textContent = isAuto
              ? `Авто (${app.sizeTier}/10 · ${app.sizeLabel})`
              : `${app.sizeTier}/10 · ${app.sizeLabel}`;
          }
          if (spStarCol) {
            spStarCol.disabled = !useCol;
            if (!useCol) spStarCol.value = app.hex;
          }
        };
        spStarCls?.addEventListener("change", syncStarControls);
        spStarAuto?.addEventListener("change", syncStarControls);
        spStarSize?.addEventListener("input", () => {
          if (spStarAuto) spStarAuto.checked = false;
          syncStarControls();
        });
        spStarPreset?.addEventListener("change", () => {
          if (spStarUseCol && spStarPreset.value) spStarUseCol.checked = false;
          syncStarControls();
        });
        spStarUseCol?.addEventListener("change", syncStarControls);
        spStarCol?.addEventListener("input", () => {
          if (spStarUseCol) spStarUseCol.checked = true;
          syncStarControls();
        });
        const applyRoll = category => {
          const r = rollRandomStar({ category, randomizeColor: true, randomizeSize: true });
          if (spStarCls) spStarCls.value = r.starClass;
          if (spStarPreset) spStarPreset.value = r.starColorPreset || "";
          if (spStarUseCol) spStarUseCol.checked = !!r.starCustomColor;
          if (spStarCol && r.starCustomColor) spStarCol.value = r.starCustomColor;
          if (spStarAuto) spStarAuto.checked = false;
          if (spStarSize) spStarSize.value = String(r.starSize);
          syncStarControls();
        };
        root.querySelector("#sp-star-roll-star")?.addEventListener("click", () => applyRoll("classic"));
        root.querySelector("#sp-star-roll-hole")?.addEventListener("click", () => applyRoll("hole"));
        syncStarControls();
        root.querySelector("#sp-reroll")?.addEventListener("click", () => {
          const bt = typeSel?.value || "planet";
          const pDoc = parentSel?.value ? actor.items.get(parentSel.value) : null;
          if (nameInput) nameInput.value = suggestBodyName(actor, bt, canHostSatellite(pDoc) ? pDoc : null);
        });

        syncVisibility();
      }
    }, { width: 520, classes: ["warhammer-dbc", "ssx-builder-dlg", "ssx-place-dlg"] }).render(true);
  });
}

/** Удаление небесного тела из системы с защитой от потери спутников и авто-синхронизацией звёзд. */
export async function deleteSystemBody(actor, bodyId) {
  if (!actor || !bodyId || !game.user?.isGM) return false;
  const body = actor.items.get(bodyId);
  if (!body) return false;
  const kids = actor.items.filter(i => i.type === "celestialBody" && i.system?.parentId === bodyId);
  const stars = actor.items.filter(i => i.type === "celestialBody" && isStar(i));
  const wasStar = isStar(body);
  if (wasStar && stars.length <= 1) {
    ui.notifications?.warn("Нельзя удалить единственную звезду системы — сначала добавьте другое светило или измените класс этой звезды.");
    return false;
  }

  const ok = await WhDialog.confirm({
    title: `Удалить объект — ${body.name}`,
    content: `<p>Удалить <b>«${esc(body.name)}»</b> (${esc(BODY_TYPES[body.system?.bodyType]?.label || "объект")}) из системы «${esc(actor.name)}»?</p>`
      + (kids.length ? `<p class="notes">Орбитальных спутников у этого тела: <b>${kids.length}</b> — они будут автоматически переведены на орбиту главной звезды.</p>` : "")
  });
  if (!ok) return false;

  const fallbackStar = stars.find(s => s.id !== bodyId)?.id || "";
  if (kids.length) {
    await actor.updateEmbeddedDocuments("Item", kids.map(k => ({ _id: k.id, "system.parentId": fallbackStar })));
  }
  await actor.deleteEmbeddedDocuments("Item", [bodyId]);
  if (wasStar) await syncStarConfigAfterStarChange(actor);
  if (D.body === bodyId) D.body = null;
  ui.notifications?.info(`Удалено из системы: ${body.name}.`);
  CB.refresh();
  return true;
}

/** Общий обработчик клика ЛКМ на холсте 3D/2D системы в режиме редактора. */
export async function handleSystemCanvasClick(actor, lay, { hitBody = null, hitZone = null, worldX = 0, worldZ = 0 } = {}) {
  if (!actor || !game.user?.isGM) return false;
  const tool = SYS_TOOL_BY_KEY[D.sysTool] ? D.sysTool : "select";
  if (tool === "select") return false;
  if (tool === "erase") {
    if (hitBody) await deleteSystemBody(actor, hitBody.id);
    else if (hitZone) await deleteSystemZone(actor, hitZone.id);
    return true;
  }
  if (tool === "sysZone") {
    await openSystemZoneDialog(actor, { worldX, worldZ });
    return true;
  }
  const placement = computeOrbitPlacement(lay, worldX, worldZ, hitBody, tool);
  await openSystemPlaceBodyDialog(actor, placement);
  return true;
}

/** Инлайн-редактор выбранной пространственной зоны в правой панели инспектора. */
export function renderSystemZoneEditorHTML(zone) {
  if (!zone || !game.user?.isGM) return "";
  const kCfg = SYSTEM_ZONE_KINDS[zone.kind] || SYSTEM_ZONE_KINDS.nebula;
  const cols = resolveZoneColors(zone);
  const kindOpts = Object.entries(SYSTEM_ZONE_KINDS)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === zone.kind ? "selected" : ""}>${esc(v.icon)} ${esc(v.label)}</option>`).join("");
  const shapeOpts = Object.entries(SYSTEM_ZONE_SHAPES)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === zone.shape ? "selected" : ""}>${esc(v)}</option>`).join("");
  const palOpts = Object.entries(kCfg.palettes)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === zone.palette ? "selected" : ""}>${esc(v.label)}</option>`).join("");
  const tierOpts = Object.entries(SYSTEM_ZONE_INTENSITIES)
    .map(([k, v]) => `<option value="${k}" ${Number(k) === Number(zone.intensity) ? "selected" : ""}>${k} · ${esc(v)}</option>`).join("");

  const geomFields = zone.shape === "cloud"
    ? `<div class="sx-sys-ed-row2">
        <label class="sx-fld"><span>Центр X</span><input type="number" data-syszone-f="x" step="10" min="-2000" max="2000" value="${zone.x}"/></label>
        <label class="sx-fld"><span>Центр Z</span><input type="number" data-syszone-f="z" step="10" min="-2000" max="2000" value="${zone.z}"/></label>
      </div>
      <div class="sx-sys-ed-row2">
        <label class="sx-fld"><span>Радиус X</span><input type="number" data-syszone-f="rx" step="10" min="40" max="1200" value="${zone.rx}"/></label>
        <label class="sx-fld"><span>Радиус Z</span><input type="number" data-syszone-f="rz" step="10" min="40" max="1200" value="${zone.rz}"/></label>
      </div>
      <label class="sx-fld"><span>Поворот (${zone.rot}°)</span><input type="range" data-syszone-f="rot" min="0" max="359" step="5" value="${zone.rot}"/></label>`
    : `<div class="sx-sys-ed-row2">
        <label class="sx-fld"><span>Внутр. радиус</span><input type="number" data-syszone-f="rIn" step="10" min="55" max="1500" value="${zone.rIn}"/></label>
        <label class="sx-fld"><span>Внешн. радиус</span><input type="number" data-syszone-f="rOut" step="10" min="85" max="1900" value="${zone.rOut}"/></label>
      </div>
      ${zone.shape === "arc" ? `<div class="sx-sys-ed-row2">
        <label class="sx-fld"><span>Угол начала (°)</span><input type="number" data-syszone-f="aStart" step="5" min="0" max="359" value="${zone.aStart}"/></label>
        <label class="sx-fld"><span>Угол конца (°)</span><input type="number" data-syszone-f="aEnd" step="5" min="0" max="359" value="${zone.aEnd}"/></label>
      </div>` : ""}`;

  return `<div class="sx-sys-ed-sel sx-sys-zone-ed" data-edit-syszone="${esc(zone.id)}">
    <div class="sx-sys-ed-sel-hd">
      <span><i class="fa-solid fa-sliders"></i>Параметры зоны</span>
      <div class="sx-sys-ed-sel-acts">
        <a data-act="sys-zone-edit" data-id="${esc(zone.id)}" data-tooltip="Полное окно редактирования"><i class="fa-solid fa-up-right-from-square"></i></a>
        <a class="is-bad" data-act="sys-zone-del" data-id="${esc(zone.id)}" data-tooltip="Удалить зону"><i class="fa-solid fa-trash"></i></a>
      </div>
    </div>
    <label class="sx-fld"><span>Название</span><input type="text" data-syszone-f="name" value="${esc(zone.name)}"/></label>
    <div class="sx-sys-ed-row2">
      <label class="sx-fld"><span>Тип зоны</span><select data-syszone-f="kind">${kindOpts}</select></label>
      <label class="sx-fld"><span>Форма</span><select data-syszone-f="shape">${shapeOpts}</select></label>
    </div>
    <div class="sx-sys-ed-row2">
      <label class="sx-fld"><span>Палитра</span><select data-syszone-f="palette">${palOpts}</select></label>
      <label class="sx-fld"><span>Опасность</span><select data-syszone-f="intensity">${tierOpts}</select></label>
    </div>
    <div class="sx-sys-ed-row2">
      <label class="sx-fld"><span>Свой цвет</span>
        <span class="sx-zcol-row">
          <input type="color" data-syszone-f="customColor" value="${esc(cols.primaryHex)}"/>
          ${zone.customColor ? `<a data-act="sys-zone-color-clear" data-id="${esc(zone.id)}" data-tooltip="Вернуть палитру"><i class="fa-solid fa-rotate-left"></i></a>` : ""}
        </span>
      </label>
      <label class="sx-fld"><span>Плотность (${Math.round((zone.density || 0.65) * 100)}%)</span>
        <input type="range" data-syszone-f="density" min="0.15" max="1" step="0.05" value="${zone.density}"/>
      </label>
    </div>
    ${geomFields}
    <div class="sx-edit-checks">
      <label class="sx-check"><input type="checkbox" data-syszone-f="hidden" ${zone.hidden ? "checked" : ""}/><span>Скрыть от игроков (только ГМ)</span></label>
    </div>
  </div>`;
}

/** Обновляет одно поле пространственной зоны системы и сохраняет на актёре. */
export async function updateSystemZoneField(actor, zoneId, field, value) {
  if (!actor || !zoneId || !game.user?.isGM) return false;
  const cur = normalizeSystemZones(actor.system?.systemZones || []);
  const idx = cur.findIndex(z => z.id === zoneId);
  if (idx < 0) return false;
  const prev = cur[idx];
  const nextRaw = { ...prev, [field]: value };
  if (field === "kind") {
    const kCfg = SYSTEM_ZONE_KINDS[value] || SYSTEM_ZONE_KINDS.nebula;
    nextRaw.palette = kCfg.defaultPalette;
    nextRaw.rules = kCfg.rulesByTier[nextRaw.intensity] || kCfg.rulesByTier[2];
  } else if (field === "intensity") {
    const kCfg = SYSTEM_ZONE_KINDS[nextRaw.kind] || SYSTEM_ZONE_KINDS.nebula;
    const oldDefault = kCfg.rulesByTier[prev.intensity];
    if (!prev.rules || prev.rules === oldDefault) {
      nextRaw.rules = kCfg.rulesByTier[Number(value) || 2] || kCfg.rulesByTier[2];
    }
  }
  cur[idx] = normalizeSystemZone(nextRaw, idx);
  await actor.update({ "system.systemZones": cur });
  CB.refresh();
  return true;
}

/** Удаляет крупную пространственную зону из звёздной системы. */
export async function deleteSystemZone(actor, zoneId) {
  if (!actor || !zoneId || !game.user?.isGM) return false;
  const cur = normalizeSystemZones(actor.system?.systemZones || []);
  const target = cur.find(z => z.id === zoneId);
  if (!target) return false;
  const ok = await WhDialog.confirm({
    title: `Удалить зону — ${target.name}`,
    content: `<p>Удалить пространственную зону <b>«${esc(target.name)}»</b> из системы «${esc(actor.name)}»?</p>`
  });
  if (!ok) return false;
  const next = cur.filter(z => z.id !== zoneId);
  await actor.update({ "system.systemZones": next });
  if (D.sysZoneId === zoneId) D.sysZoneId = null;
  ui.notifications?.info(`Удалена зона системы: ${target.name}.`);
  CB.refresh();
  return true;
}

/** Модальный диалог создания или полного редактирования внутренней зоны звёздной системы. */
export async function openSystemZoneDialog(actor, opts = {}) {
  if (!actor || !game.user?.isGM) return null;
  const curList = normalizeSystemZones(actor.system?.systemZones || []);
  const existing = opts.zoneId ? curList.find(z => z.id === opts.zoneId) : null;
  const rClick = Math.round(Math.hypot(Number(opts.worldX) || 0, Number(opts.worldZ) || 0));
  const angClick = Math.round(((Math.atan2(Number(opts.worldZ) || 0, Number(opts.worldX) || 0) * 180 / Math.PI) + 360) % 360);
  const init = existing || normalizeSystemZone({
    id: makeSystemZoneId(),
    name: "",
    kind: opts.kind || "nebula",
    shape: opts.shape || (rClick > 80 && rClick < 220 ? "belt" : "cloud"),
    x: Math.round(Number(opts.worldX) || 220),
    z: Math.round(Number(opts.worldZ) || -120),
    rx: 175,
    rz: 125,
    rot: 25,
    rIn: Math.max(115, rClick > 90 ? rClick - 65 : 145),
    rOut: Math.max(210, rClick > 90 ? rClick + 75 : 275),
    aStart: (angClick - 55 + 360) % 360,
    aEnd: (angClick + 55) % 360,
    density: 0.68,
    intensity: 2
  }, curList.length);
  const initKindCfg = SYSTEM_ZONE_KINDS[init.kind] || SYSTEM_ZONE_KINDS.nebula;
  const initCols = resolveZoneColors(init);

  const kindOpts = Object.entries(SYSTEM_ZONE_KINDS)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === init.kind ? "selected" : ""}>${esc(v.icon)} ${esc(v.label)}</option>`).join("");
  const shapeOpts = Object.entries(SYSTEM_ZONE_SHAPES)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === init.shape ? "selected" : ""}>${esc(v)}</option>`).join("");
  const palOpts = Object.entries(initKindCfg.palettes)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === init.palette ? "selected" : ""}>${esc(v.label)}</option>`).join("");
  const tierOpts = Object.entries(SYSTEM_ZONE_INTENSITIES)
    .map(([k, v]) => `<option value="${k}" ${Number(k) === Number(init.intensity) ? "selected" : ""}>${k} · ${esc(v)}</option>`).join("");

  const content = `
    <div class="ss-gen ss-place ss-zone-dlg">
      <div class="ss-gen-banner">
        <div class="ss-gen-orb is-body" id="sz-orb" style="--sc:${esc(initCols.primaryHex)}"><i class="fa-solid ${esc(initKindCfg.faIcon)}"></i></div>
        <div class="ss-gen-head">
          <div class="ss-gen-title">${existing ? `РЕДАКТИРОВАНИЕ ЗОНЫ «${esc(existing.name)}»` : `НОВАЯ ВНУТРЕННЯЯ ЗОНА — ${esc(actor.name)}`}</div>
          <div class="ss-gen-sub">Радиационный пояс, туманность, пылевое облако, варп-марево или ионная буря</div>
        </div>
      </div>

      <div class="ss-gen-sec">
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-cloud-bolt"></i> ТИП, ФОРМА И ПАЛИТРА</span></div>
        <label class="ss-gen-fld">
          <span>Название зоны</span>
          <input type="text" id="sz-name" value="${esc(existing ? init.name : "")}" placeholder="${esc(initKindCfg.label)}…"/>
        </label>
        <div class="ss-gen-grid3">
          <label class="ss-gen-fld"><span>Тип явления</span><select id="sz-kind">${kindOpts}</select></label>
          <label class="ss-gen-fld"><span>Форма области</span><select id="sz-shape">${shapeOpts}</select></label>
          <label class="ss-gen-fld"><span>Опасность</span><select id="sz-tier">${tierOpts}</select></label>
        </div>
        <div class="ss-gen-grid3">
          <label class="ss-gen-fld"><span>Цветовая палитра</span><select id="sz-pal">${palOpts}</select></label>
          <label class="ss-gen-fld"><span>Свой цвет (опц.)</span>
            <span class="sx-zcol-row"><input type="checkbox" id="sz-use-col" ${init.customColor ? "checked" : ""}/><input type="color" id="sz-col" value="${esc(initCols.primaryHex)}"/></span>
          </label>
          <label class="ss-gen-fld"><span>Плотность (<b id="sz-dens-v">${Math.round(init.density * 100)}%</b>)</span>
            <input type="range" id="sz-dens" min="0.15" max="1" step="0.05" value="${init.density}"/>
          </label>
        </div>
      </div>

      <div class="ss-gen-sec">
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-compass-drafting"></i> ГЕОМЕТРИЯ В ПЛОСКОСТИ ОРБИТ</span></div>
        <div class="ss-gen-grid3" data-sz-cloud>
          <label class="ss-gen-fld"><span>Центр X</span><input type="number" id="sz-x" step="10" value="${init.x}"/></label>
          <label class="ss-gen-fld"><span>Центр Z</span><input type="number" id="sz-z" step="10" value="${init.z}"/></label>
          <label class="ss-gen-fld"><span>Поворот (°)</span><input type="number" id="sz-rot" step="5" min="0" max="359" value="${init.rot}"/></label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sz-cloud>
          <label class="ss-gen-fld"><span>Полуось X (ширина)</span><input type="number" id="sz-rx" step="10" min="40" max="1200" value="${init.rx}"/></label>
          <label class="ss-gen-fld"><span>Полуось Z (высота)</span><input type="number" id="sz-rz" step="10" min="40" max="1200" value="${init.rz}"/></label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sz-radial>
          <label class="ss-gen-fld"><span>Внутренний радиус</span><input type="number" id="sz-rin" step="10" min="55" max="1500" value="${init.rIn}"/></label>
          <label class="ss-gen-fld"><span>Внешний радиус</span><input type="number" id="sz-rout" step="10" min="85" max="1900" value="${init.rOut}"/></label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sz-arc>
          <label class="ss-gen-fld"><span>Начальный угол (°)</span><input type="number" id="sz-a0" step="5" min="0" max="359" value="${init.aStart}"/></label>
          <label class="ss-gen-fld"><span>Конечный угол (°)</span><input type="number" id="sz-a1" step="5" min="0" max="359" value="${init.aEnd}"/></label>
        </div>
      </div>

      <div class="ss-gen-sec">
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-scroll"></i> ОПИСАНИЕ, ПРАВИЛА И ВИДИМОСТЬ</span></div>
        <label class="ss-gen-fld"><span>Описание (видят игроки)</span><textarea id="sz-desc" rows="2">${esc(init.description)}</textarea></label>
        <label class="ss-gen-fld"><span>Игровые эффекты / штрафы</span><textarea id="sz-rules" rows="2">${esc(init.rules)}</textarea></label>
        <label class="ss-gen-fld"><span>Заметки Мастера</span><textarea id="sz-gm" rows="2">${esc(init.gmNotes)}</textarea></label>
        <label class="ss-gen-check"><input type="checkbox" id="sz-hidden" ${init.hidden ? "checked" : ""}/><span>Скрыть зону от игроков (туман войны ГМа)</span></label>
      </div>
    </div>`;

  return new Promise(resolve => {
    let settled = false;
    const finish = val => { if (!settled) { settled = true; resolve(val); } };
    new WhDialog({
      title: existing ? `Зона системы — ${existing.name}` : `Новая зона системы — ${actor.name}`,
      content,
      buttons: {
        save: {
          icon: '<i class="fa-solid fa-check"></i>',
          label: existing ? "Сохранить" : "Создать зону",
          callback: async html => {
            const root = html?.[0] || html;
            const kind = root.querySelector("#sz-kind")?.value || init.kind;
            const kCfg = SYSTEM_ZONE_KINDS[kind] || SYSTEM_ZONE_KINDS.nebula;
            const intensity = Number(root.querySelector("#sz-tier")?.value) || 2;
            const useCustom = !!root.querySelector("#sz-use-col")?.checked;
            const zoneObj = normalizeSystemZone({
              id: init.id,
              name: String(root.querySelector("#sz-name")?.value || "").trim() || `${kCfg.label} ${curList.length + 1}`,
              kind,
              shape: root.querySelector("#sz-shape")?.value || init.shape,
              palette: root.querySelector("#sz-pal")?.value || kCfg.defaultPalette,
              customColor: useCustom ? (root.querySelector("#sz-col")?.value || "") : "",
              density: Number(root.querySelector("#sz-dens")?.value) || 0.65,
              intensity,
              x: Number(root.querySelector("#sz-x")?.value) || 0,
              z: Number(root.querySelector("#sz-z")?.value) || 0,
              rx: Number(root.querySelector("#sz-rx")?.value) || 175,
              rz: Number(root.querySelector("#sz-rz")?.value) || 125,
              rot: Number(root.querySelector("#sz-rot")?.value) || 0,
              rIn: Number(root.querySelector("#sz-rin")?.value) || 150,
              rOut: Number(root.querySelector("#sz-rout")?.value) || 290,
              aStart: Number(root.querySelector("#sz-a0")?.value) || 0,
              aEnd: Number(root.querySelector("#sz-a1")?.value) || 110,
              description: root.querySelector("#sz-desc")?.value || "",
              rules: root.querySelector("#sz-rules")?.value || "",
              gmNotes: root.querySelector("#sz-gm")?.value || "",
              hidden: !!root.querySelector("#sz-hidden")?.checked,
              seed: init.seed
            }, existing ? curList.findIndex(z => z.id === existing.id) : curList.length);
            const next = existing
              ? curList.map(z => z.id === existing.id ? zoneObj : z)
              : [...curList, zoneObj];
            await actor.update({ "system.systemZones": next });
            D.sysZoneId = zoneObj.id;
            D.body = null;
            ui.notifications?.info(`${existing ? "Обновлена" : "Добавлена"} зона системы «${zoneObj.name}».`);
            CB.refresh();
            finish(zoneObj);
          }
        },
        cancel: { label: "Отмена", callback: () => finish(null) }
      },
      default: "save",
      close: () => finish(null),
      render: html => {
        const root = html?.[0] || html;
        const kindSel = root.querySelector("#sz-kind");
        const shapeSel = root.querySelector("#sz-shape");
        const tierSel = root.querySelector("#sz-tier");
        const palSel = root.querySelector("#sz-pal");
        const colInp = root.querySelector("#sz-col");
        const useCol = root.querySelector("#sz-use-col");
        const densInp = root.querySelector("#sz-dens");
        const densOut = root.querySelector("#sz-dens-v");
        const descTa = root.querySelector("#sz-desc");
        const rulesTa = root.querySelector("#sz-rules");
        const orb = root.querySelector("#sz-orb");

        const syncShape = () => {
          const sh = shapeSel?.value || "cloud";
          root.querySelectorAll("[data-sz-cloud]").forEach(n => { n.style.display = sh === "cloud" ? "" : "none"; });
          root.querySelectorAll("[data-sz-radial]").forEach(n => { n.style.display = sh !== "cloud" ? "" : "none"; });
          root.querySelectorAll("[data-sz-arc]").forEach(n => { n.style.display = sh === "arc" ? "" : "none"; });
        };
        const syncOrb = () => {
          const kCfg = SYSTEM_ZONE_KINDS[kindSel?.value] || SYSTEM_ZONE_KINDS.nebula;
          const p = kCfg.palettes[palSel?.value] || kCfg.palettes[kCfg.defaultPalette];
          const hex = useCol?.checked ? colInp?.value : (p?.primary || "#4ad9e8");
          if (orb) {
            orb.style.setProperty("--sc", hex);
            const ic = orb.querySelector("i");
            if (ic) ic.className = `fa-solid ${kCfg.faIcon}`;
          }
        };
        kindSel?.addEventListener("change", () => {
          const kCfg = SYSTEM_ZONE_KINDS[kindSel.value] || SYSTEM_ZONE_KINDS.nebula;
          if (palSel) {
            const optsEl = Object.entries(kCfg.palettes).map(([k, v]) => Object.assign(document.createElement("option"), { value: k, textContent: v.label, selected: k === kCfg.defaultPalette }));
            palSel.replaceChildren(...optsEl);
          }
          if (!existing && descTa) descTa.value = kCfg.defaultDesc;
          if (rulesTa) rulesTa.value = kCfg.rulesByTier[Number(tierSel?.value) || 2] || kCfg.rulesByTier[2];
          if (colInp && !useCol?.checked) colInp.value = kCfg.palettes[kCfg.defaultPalette]?.primary || "#4ad9e8";
          syncOrb();
        });
        tierSel?.addEventListener("change", () => {
          const kCfg = SYSTEM_ZONE_KINDS[kindSel?.value] || SYSTEM_ZONE_KINDS.nebula;
          if (rulesTa) rulesTa.value = kCfg.rulesByTier[Number(tierSel.value) || 2] || kCfg.rulesByTier[2];
        });
        palSel?.addEventListener("change", () => {
          const kCfg = SYSTEM_ZONE_KINDS[kindSel?.value] || SYSTEM_ZONE_KINDS.nebula;
          const p = kCfg.palettes[palSel.value];
          if (p && colInp && !useCol?.checked) colInp.value = p.primary;
          syncOrb();
        });
        colInp?.addEventListener("input", () => { if (useCol) useCol.checked = true; syncOrb(); });
        useCol?.addEventListener("change", syncOrb);
        shapeSel?.addEventListener("change", syncShape);
        densInp?.addEventListener("input", () => { if (densOut) densOut.textContent = `${Math.round(Number(densInp.value) * 100)}%`; });
        syncShape();
        syncOrb();
      }
    }, { width: 540, classes: ["warhammer-dbc", "ssx-builder-dlg", "ssx-place-dlg"] }).render(true);
  });
}
