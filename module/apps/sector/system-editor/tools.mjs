// module/apps/sector/system-editor/tools.mjs
// Палитра инструментов редактора системы, горячие клавиши, подсказки и расчёт орбитальной привязки.

import { BODY_TYPES, ZONES, STAR_CLASSES } from "../../../constants/star-system.mjs";
import { esc } from "../../../helpers/html.mjs";
import { D } from "../state-storage.mjs";
import { CX, CY, isStar } from "../system-look.mjs";

/** Палитра инструментов редактора внутри звёздной системы. */
export const SYS_TOOLS = [
  { key: "select",        keycap: "V", icon: "fa-arrow-pointer",    short: "Выбор",       label: "Выделять, осматривать и быстро править объекты (V)" },
  { key: "erase",         keycap: "X", icon: "fa-eraser",           short: "Ластик",      label: "Удалить объект системы по клику ЛКМ (можно удалить и последнюю звезду) (X)" },
  { key: "planet",        keycap: "P", icon: "fa-earth-europe",     short: "Планета",     label: "Поставить планету на орбиту; клик по планете — сделать спутником (P)" },
  { key: "planetoid",     keycap: "O", icon: "fa-circle-dot",       short: "Планетоид",   label: "Поставить мелкий планетоид / карликовую планету на орбиту (O)" },
  { key: "gasGiant",      keycap: "G", icon: "fa-globe",            short: "Газ. гигант", label: "Поставить газовый гигант на орбиту (G)" },
  { key: "star",          keycap: "S", icon: "fa-sun",              short: "Звезда",      label: "Добавить светило (двойная, сливающаяся пара или далёкий компаньон) (S)" },
  { key: "moon",          keycap: "M", icon: "fa-moon",             short: "Спутник",     label: "Добавить спутник/луну (кликните прямо по планете или гиганту) (M)" },
  { key: "asteroidBelt",  keycap: "B", icon: "fa-ring",             short: "Пояс",        label: "Добавить астероидный пояс на орбиту (B)" },
  { key: "station",       keycap: "T", icon: "fa-satellite",        short: "Станция",     label: "Добавить станцию (клик по планете — станция на её орбите) (T)" },
  { key: "derelict",      keycap: "D", icon: "fa-meteor",           short: "Скиталец",    label: "Добавить одиночного скитальца / остов корабля (D)" },
  { key: "shipGraveyard", keycap: "K", icon: "fa-skull-crossbones", short: "Поле битвы",  label: "Создать массовое Кладбище кораблей с фракционным составом 3D-остовов (K)" },
  { key: "warpGate",      keycap: "W", icon: "fa-dharmachakra",     short: "Варп-врата",  label: "Добавить варп-врата / астральный маяк (W)" },
  { key: "warpRift",      keycap: "R", icon: "fa-hurricane",        short: "Варп-разлом", label: "Нарисовать внутрисистемный 3D Варп-разлом (зажмите ЛКМ и ведите, [ / ] — ширина) или кликните для локальной бреши (R)" },
  { key: "anomaly",       keycap: "A", icon: "fa-atom",             short: "Аномалия",    label: "Добавить варп- или гравитационную аномалию (A)" },
  { key: "dustCloud",     keycap: "F", icon: "fa-smog",             short: "Поле/Облако", label: "Добавить пылевое облако, астероидное или радиационное поле (F)" },
  { key: "sysZone",       keycap: "Z", icon: "fa-cloud-bolt",       short: "Зона/Туман.", label: "Добавить крупную радиационную зону, туманность, пылевое облако или варп-марево (Z)" }
];

export const SYS_TOOL_BY_KEY = Object.fromEntries(SYS_TOOLS.map(t => [t.key, t]));

/** Горячие клавиши редактора системы (латиница и кириллица). */
export const SYS_TOOL_HOTKEYS = {
  v: "select",        м: "select",
  x: "erase",         ч: "erase",
  p: "planet",        з: "planet",
  o: "planetoid",     щ: "planetoid",
  g: "gasGiant",      п: "gasGiant",
  s: "star",          ы: "star",
  m: "moon",          ь: "moon",
  b: "asteroidBelt",  и: "asteroidBelt",
  t: "station",       е: "station",
  d: "derelict",      в: "derelict",
  k: "shipGraveyard", л: "shipGraveyard",
  w: "warpGate",      ц: "warpGate",
  r: "warpRift",      к: "warpRift",
  a: "anomaly",       ф: "anomaly",
  f: "dustCloud",     а: "dustCloud",
  z: "sysZone",       я: "sysZone"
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
  if (key === "warpRift") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-hurricane"></i><b>Кисть Варп-разлома (R):</b> зажмите ЛКМ и проведите линию прорехи на карте (ширина <b>${D.riftBrushWidth || 56}</b> · клавиши <b>[ / ]</b>) · обычный клик ЛКМ — локальный разлом</span>`;
  }
  if (key === "shipGraveyard") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-skull-crossbones"></i><b>Поле битвы / Кладбище флота (K):</b> кликните ЛКМ в нужную область — можно задать 3–60 3D-остовов и процентный состав по фракциям</span>`;
  }
  if (key === "planetoid") {
    return `<span class="sx-hint-tx"><i class="fa-solid fa-circle-dot"></i><b>Планетоид (O):</b> ЛКМ в пустоту — мелкая карликовая планета на орбите · ЛКМ по планете — крупный спутник</span>`;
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

  const canAttachSat = hitBody && canHostSatellite(hitBody)
    && !["star", "asteroidBelt", "warpRift", "shipGraveyard"].includes(tool);
  if (canAttachSat) {
    const bodyType = (tool === "planet" || tool === "planetoid" || tool === "gasGiant" || tool === "moon") ? "moon" : tool;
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
    const closeBinary = bestGr.stars.length === 0 || (rClick <= innerEdge && bestGr.stars.length < 2);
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

export function parentOptionsHTML(actor, currentId = "", excludeId = "") {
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
