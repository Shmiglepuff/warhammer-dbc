// module/apps/sector/system-editor.mjs
// Интерактивный редактор звёздной системы (правая панель инструментов + добавление тел по ЛКМ с автонастройкой орбит).

import {
  BODY_TYPES, ZONES, STAR_CLASSES, STAR_CONFIGS, BODY_SIZES, CLIMATE,
  WORLD_CLASSES, WORLD_ENVIRONMENTS, ALLEGIANCE, XENOS_SPECIES,
  buildManualCelestialBody
} from "../../constants/star-system.mjs";
import { genUnique, toRoman } from "../../constants/name-gen.mjs";
import { worldNames } from "../../constants/star-view.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { resolveCelestialBodyIcon } from "../../helpers/hud-icons.mjs";
import { D, CB } from "./state-storage.mjs";
import { CX, CY, ZONE_ORDER, isStar, modelsForBodyType } from "./system-look.mjs";
import { SECTOR_MODEL_IDS, readExplicitSectorModelFlag } from "./sector-models.mjs";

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
  { key: "dustCloud",    keycap: "F", icon: "fa-smog",          short: "Поле/Облако", label: "Добавить пылевое облако, астероидное или радиационное поле (F)" }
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
  f: "dustCloud",    а: "dustCloud"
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
        ${starMode ? `
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Класс звезды</span>
              <select data-body-f="starClass">${Object.entries(STAR_CLASSES).map(([k, v]) => `<option value="${esc(k)}" ${k === s.starClass ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
            </label>
            <label class="sx-fld"><span>Группа (0 — центр)</span>
              <input type="number" data-body-f="starGroup" min="0" max="2" step="1" value="${Number(s.starGroup) || 0}"/>
            </label>
          </div>` : `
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
          <label class="sx-fld"><span>3D-модель сектора (Meshy)</span>
            <select data-body-f="sectorModel">
              <option value="" ${curSectorModel === "" ? "selected" : ""}>— Авто / стандартная —</option>
              <option value="none" ${curSectorModel === "none" ? "selected" : ""}>Без подмены (процедурная)</option>
              ${Object.entries(SECTOR_MODEL_IDS).map(([mk, mv]) => `<option value="${esc(mk)}" ${curSectorModel === mk ? "selected" : ""}>${esc(mv.label)}</option>`).join("")}
            </select>
          </label>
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
  const starClassOpts = Object.entries(STAR_CLASSES)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === "yellowDwarf" ? "selected" : ""}>${esc(v)}</option>`).join("");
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
            <span>Спектральный класс звезды</span>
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
export async function handleSystemCanvasClick(actor, lay, { hitBody = null, worldX = 0, worldZ = 0 } = {}) {
  if (!actor || !game.user?.isGM) return false;
  const tool = SYS_TOOL_BY_KEY[D.sysTool] ? D.sysTool : "select";
  if (tool === "select") return false;
  if (tool === "erase") {
    if (hitBody) await deleteSystemBody(actor, hitBody.id);
    return true;
  }
  const placement = computeOrbitPlacement(lay, worldX, worldZ, hitBody, tool);
  await openSystemPlaceBodyDialog(actor, placement);
  return true;
}
