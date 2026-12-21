// module/sheets/star-system/context-chart.mjs
// Вычисление геометрического макета звёздной карты в стиле Warhammer 40,000: Rogue Trader:
// наклонные эллиптические орбиты, радиальные конусы теней от звезды за каждой планетой,
// золотая пыль астероидных поясов, безаварийная расстановка подписей и маркер флагмана.

import { resolveCelestialBodyIcon, HUD_ICON_DIR } from "../../helpers/hud-icons.mjs";
import { starAnimSprite, planetSprite, STAR_FILTER } from "../../apps/sector/system-look.mjs";
import { resolveStarAppearance } from "../../constants/star-appearance.mjs";
import {
  SYSTEM_ZONE_KINDS, resolveZoneColors, systemZoneAnchor, systemZoneSvgPath
} from "../../constants/system-zones.mjs";

export const CHART_W = 1000;
export const CHART_H = 540;
export const CHART_CX = 500;
export const CHART_CY = 274;
export const CHART_RY_RATIO = 0.64;

const BELT_TYPES = new Set(["asteroidBelt", "asteroidField", "asteroidCluster", "dustCloud"]);

// Эталонные углы раскладки по квадрантам (в градусах, 0 = право, 90 = низ, 180 = лево, 270 = верх),
// вдохновлённые композицией «Колыбели Хепри» из Rogue Trader.
const SHOWCASE_ANGLES = [174, 316, 198, 28, 232, 138, 348, 276, 86, 112, 254, 52];

function hashStr(str) {
  let h = 2166136261;
  for (const ch of String(str || "")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function nodeDiameter(row) {
  const t = row.bodyType;
  if (t === "gasGiant") return 46;
  if (t === "shipGraveyard") return 42;
  if (t === "warpRift") return 38;
  if (t === "planet") return row.lifeWorld ? 40 : 35;
  if (t === "planetoid") return 22;
  if (t === "station" || t === "warpGate") return 34;
  if (t === "anomaly" || t === "signal") return 30;
  if (BELT_TYPES.has(t)) return 26;
  return 30;
}

function buildShadowCone(px, py, pr) {
  const dx = px - CHART_CX;
  const dy = py - CHART_CY;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const r0 = pr * 1.06;
  const dist = 980;
  const rFar = pr * 2.65;

  const ax = px + nx * r0;
  const ay = py + ny * r0;
  const bx = px - nx * r0;
  const by = py - ny * r0;
  const cx = px + ux * dist + nx * rFar;
  const cy = py + uy * dist + ny * rFar;
  const dx2 = px + ux * dist - nx * rFar;
  const dy2 = py + uy * dist - ny * rFar;

  const gx2 = px + ux * 460;
  const gy2 = py + uy * 460;

  return {
    points: `${ax.toFixed(1)},${ay.toFixed(1)} ${cx.toFixed(1)},${cy.toFixed(1)} ${dx2.toFixed(1)},${dy2.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`,
    x1: px.toFixed(1),
    y1: py.toFixed(1),
    x2: gx2.toFixed(1),
    y2: gy2.toFixed(1)
  };
}

function romanTelemetry(idx, rx) {
  const rom = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  const au = (0.35 + ((rx - 100) / 300) * 4.8).toFixed(2);
  return `${rom[idx % rom.length]} // ${au} AU`;
}

/**
 * Формирует данные для интерактивной звёздной карты Rogue Trader внутри листа системы.
 * @param {Array} gstars — звёзды текущей группы
 * @param {Array} zones — зоны с подготовленными строками тел
 * @param {string} seedKey — уникальный идентификатор для детерминированного шума
 */
export function buildStarChart(gstars, zones, seedKey = "sys", systemZones = []) {
  const topRows = [];
  for (const z of zones || []) {
    for (const r of z.rows || []) {
      if (!r.isChild) topRows.push({ row: r, zoneKey: z.key || "" });
    }
  }

  const beltItems = topRows.filter(x => BELT_TYPES.has(x.row.bodyType));
  const bodyItems = topRows.filter(x => !BELT_TYPES.has(x.row.bodyType));

  const primaryStar = gstars?.[0] || null;
  const primaryApp = resolveStarAppearance(primaryStar || { starClass: "yellowDwarf" });
  const primarySzHint = primaryApp.hasExplicitSize ? primaryApp.chartSize : 82;
  const extraStarBuf = Math.max(0, Math.round((primarySzHint - 84) * 0.55));

  // Распределяем эллиптические орбиты от внутренней до внешней (с учётом гигантской звезды/дыры).
  const totalSlots = Math.max(1, bodyItems.length + beltItems.length);
  const minRx = Math.min(200, (bodyItems.length <= 2 ? 150 : 114) + extraStarBuf);
  const maxRx = Math.min(410, Math.max(minRx + 90, 130 + totalSlots * 54 + extraStarBuf));

  // Промежуточный порядок всех орбитальных элементов в соответствии с порядком зон.
  const orderedAll = topRows.map((entry, idx) => {
    const t = totalSlots === 1 ? 0.52 : idx / Math.max(1, totalSlots - 1);
    const rx = Math.round(minRx + t * (maxRx - minRx));
    const ry = Math.round(rx * CHART_RY_RATIO);
    return { ...entry, idx, rx, ry, isBelt: BELT_TYPES.has(entry.row.bodyType) };
  });

  // ── 1. Золотые пояса астероидов (пыль и россыпь камней на эллипсе) ──
  const belts = [];
  const dustDots = [];
  for (const entry of orderedAll.filter(e => e.isBelt)) {
    const { row, rx, ry } = entry;
    const rng = makeRng(hashStr(`${seedKey}:${row.id}`));
    const bandW = Math.min(46, Math.max(24, Math.round(rx * 0.14)));
    belts.push({
      id: row.id,
      rx,
      ry,
      bandW
    });
    const count = Math.min(280, Math.max(150, Math.round(rx * 0.78)));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const spread = (rng() - 0.5) * bandW;
      const drx = rx + spread;
      const dry = ry + spread * CHART_RY_RATIO;
      const dx = CHART_CX + Math.cos(a) * drx;
      const dy = CHART_CY + Math.sin(a) * dry;
      const rad = 0.75 + (rng() ** 2) * 2.05;
      const op = (0.28 + rng() * 0.68).toFixed(2);
      const tone = rng() > 0.25 ? "#ecc874" : "#b8d6a8";
      dustDots.push({ cx: dx.toFixed(1), cy: dy.toFixed(1), r: rad.toFixed(2), op, fill: tone });
    }
  }

  // Если поясов нет, добавляем деликатное декоративное кольцо звёздной пыли для глубины.
  if (!belts.length && orderedAll.length >= 2) {
    const mid = orderedAll[Math.min(orderedAll.length - 1, 1)];
    const rx = Math.min(365, mid.rx + 28);
    const ry = Math.round(rx * CHART_RY_RATIO);
    const rng = makeRng(hashStr(`${seedKey}:ambient-dust`));
    for (let i = 0; i < 95; i++) {
      const a = rng() * Math.PI * 2;
      const spread = (rng() - 0.5) * 38;
      const dx = CHART_CX + Math.cos(a) * (rx + spread);
      const dy = CHART_CY + Math.sin(a) * (ry + spread * CHART_RY_RATIO);
      dustDots.push({
        cx: dx.toFixed(1),
        cy: dy.toFixed(1),
        r: (0.55 + rng() * 1.1).toFixed(2),
        op: (0.14 + rng() * 0.34).toFixed(2),
        fill: "#d7b670"
      });
    }
  }

  // ── 2. Орбитальные кольца и узлы тел с анти-наложением подписей ──
  const orbits = [];
  const nodes = [];
  const shadows = [];
  const placedBoxes = [
    // Центральная звезда + её корона (адаптивный буфер под размер 1–10)
    { x0: CHART_CX - (66 + extraStarBuf), y0: CHART_CY - (58 + Math.round(extraStarBuf * 0.72)), x1: CHART_CX + (66 + extraStarBuf), y1: CHART_CY + (58 + Math.round(extraStarBuf * 0.72)) },
    // Верхний центральный картуш названия системы
    { x0: CHART_CX - 160, y0: 0, x1: CHART_CX + 160, y1: 42 }
  ];

  const overlapsAny = (box) => placedBoxes.some(b =>
    box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0
  );

  orderedAll.forEach((entry, orderIdx) => {
    const { row, rx, ry, isBelt } = entry;
    orbits.push({
      id: row.id,
      rx,
      ry,
      isBelt,
      isLife: Boolean(row.lifeWorld),
      isUnscouted: Boolean(row.unscouted)
    });

    const baseDeg = SHOWCASE_ANGLES[orderIdx % SHOWCASE_ANGLES.length];
    const jitter = ((hashStr(row.id) % 15) - 7);
    let deg = (baseDeg + jitter + 360) % 360;
    const sz = nodeDiameter(row);
    const half = sz / 2;

    // Ищем угол и сторону выноски (справа или слева) без наложения на солнце и другие подписи
    let px = CHART_CX + Math.cos(deg * Math.PI / 180) * rx;
    let py = CHART_CY + Math.sin(deg * Math.PI / 180) * ry;
    let labelLeft = px > 700 || (px < CHART_CX && rx < 200);

    const makeBox = (x, y, leftSide) => ({
      x0: leftSide ? x - 172 : x - half - 10,
      y0: y - half - 14,
      x1: leftSide ? x + half + 10 : x + 175,
      y1: y + half + 24
    });

    const fitsInCanvas = (box) => box.x0 >= 22 && box.x1 <= CHART_W - 22 && box.y0 >= 22 && box.y1 <= CHART_H - 22;

    let placed = false;
    for (let attempt = 0; attempt < 24 && !placed; attempt++) {
      const testDeg = (deg + (attempt === 0 ? 0 : (attempt % 2 ? 1 : -1) * Math.ceil(attempt / 2) * 15) + 360) % 360;
      const rad = testDeg * Math.PI / 180;
      const tx = CHART_CX + Math.cos(rad) * rx;
      const ty = CHART_CY + Math.sin(rad) * ry;
      const prefLeft = tx > 685 || (tx < CHART_CX && Math.abs(ty - CHART_CY) < 75);
      for (const tl of [prefLeft, !prefLeft]) {
        const bx = makeBox(tx, ty, tl);
        if (fitsInCanvas(bx) && !overlapsAny(bx)) {
          deg = testDeg;
          px = tx;
          py = ty;
          labelLeft = tl;
          placed = true;
          break;
        }
      }
    }
    placedBoxes.push(makeBox(px, py, labelLeft));

    // Конус тени от центральной звезды (только для твёрдых/крупных тел, не для поясов)
    const castShadow = !isBelt && !["anomaly", "signal", "radiationField", "gravityRiptide"].includes(row.bodyType);
    if (castShadow) {
      const sh = buildShadowCone(px, py, half * 0.72);
      shadows.push({
        gradId: `ssx-sh-${seedKey.replace(/[^a-z0-9]/gi, "")}-${orderIdx}`,
        ...sh
      });
    }

    // Угол освещения от центральной звезды (для плавного терминатора на диске)
    const lightDeg = Math.round(Math.atan2(CHART_CY - py, CHART_CX - px) * 180 / Math.PI);
    const hasRes = Array.isArray(row.resChips) && row.resChips.length > 0;
    const isPlanetSphere = ["planet", "gasGiant", "moon"].includes(row.bodyType);

    nodes.push({
      id: row.id,
      name: row.name,
      typeLabel: row.typeLabel,
      bodyType: row.bodyType,
      ownerKey: row.ownerKey,
      ownerLabel: row.owner?.label || "",
      lifeWorld: Boolean(row.lifeWorld),
      unscouted: Boolean(row.unscouted),
      plState: row.plState || "",
      moons: Number(row.moons) || 0,
      hasRes,
      resCount: hasRes ? row.resChips.length : 0,
      isBelt,
      isPlanetSphere,
      artImg: row.artImg || `${HUD_ICON_DIR}/star/star-hive.webp`,
      xPct: ((px / CHART_W) * 100).toFixed(2),
      yPct: ((py / CHART_H) * 100).toFixed(2),
      sz,
      labelLeft,
      lightDeg,
      telemetry: romanTelemetry(orderIdx, rx),
      tooltip: `${row.name} · ${row.typeLabel}${row.owner ? ` · ${row.owner.label}` : ""}${row.moons ? ` · спутников: ${row.moons}` : ""}`
    });
  });

  // ── 3. Центральные звёзды (3D-вращающиеся GIF по классу + CSS-фильтры + кастомный цвет и размер 1–10) ──
  const starList = Array.isArray(gstars) ? gstars : [];
  const starNodes = starList.map((st, idx) => {
    const sc = st.starClass || "yellowDwarf";
    const app = resolveStarAppearance(st);
    const img = starAnimSprite(sc);
    const baseSz = app.hasExplicitSize
      ? app.chartSize
      : ((sc === "blackHole" || sc === "whiteHole" || sc === "redHole") ? 96
        : ["pulsar", "neutronStar", "protostar", "magnetar", "wolfRayet", "prismaticStar"].includes(sc) ? 88 : 78);
    const spread = Math.max(22, Math.round(baseSz * 0.30));
    let offsetX = 0, offsetY = 0;
    if (starList.length === 2) {
      offsetX = idx === 0 ? -spread : spread + 2;
      offsetY = idx === 0 ? 6 : -10;
    } else if (starList.length > 2) {
      const ang = (idx * 2 * Math.PI) / starList.length - Math.PI / 2;
      offsetX = Math.round(Math.cos(ang) * (spread + 6));
      offsetY = Math.round(Math.sin(ang) * (spread + 6));
    }
    const filter = (st.customCssFilter || app.customCssFilter)
      || (STAR_FILTER[sc] && STAR_FILTER[sc] !== "none" ? STAR_FILTER[sc] : "");
    const sz = idx === 0
      ? (starList.length > 1 ? Math.round(baseSz * 0.84) : baseSz)
      : (app.hasExplicitSize ? Math.round(baseSz * 0.62) : 48);
    return {
      id: st.id,
      name: st.name,
      classLabel: st.classLabel,
      starClass: sc,
      sizeTier: app.sizeTier,
      sizeLabel: app.sizeLabel,
      color: app.hasCustomColor ? app.hex : (st.color || "#ff9c42"),
      img,
      filter,
      sz,
      xPct: (((CHART_CX + offsetX) / CHART_W) * 100).toFixed(2),
      yPct: (((CHART_CY + offsetY) / CHART_H) * 100).toFixed(2),
      isSecondary: idx > 0
    };
  });

  // ── 3b. Проекция крупных внутренних зон (радиация, туманности, пыль, варп-марево) на эллиптическую карту RT ──
  const zScaleX = 0.72;
  const zScaleY = zScaleX * CHART_RY_RATIO;
  const chartZones = (Array.isArray(systemZones) ? systemZones : []).map((z, zi) => {
    const cols = resolveZoneColors(z);
    const kCfg = SYSTEM_ZONE_KINDS[z.kind] || SYSTEM_ZONE_KINDS.nebula;
    const anc = systemZoneAnchor(z);
    return {
      id: z.id,
      name: z.name,
      kind: z.kind,
      icon: kCfg.icon,
      label: `${kCfg.icon} ${z.name}`,
      path: systemZoneSvgPath(z, CHART_CX, CHART_CY, zScaleX, zScaleY),
      fill: cols.primaryHex,
      stroke: cols.rimHex,
      fillOpacity: (0.14 + (z.density || 0.65) * 0.22 * (z.hidden ? 0.55 : 1)).toFixed(2),
      strokeDash: z.hidden ? "4 5" : "6 4",
      lx: (CHART_CX + anc.x * zScaleX).toFixed(1),
      ly: (CHART_CY + anc.z * zScaleY).toFixed(1),
      idx: zi,
      hidden: !!z.hidden
    };
  });

  // ── 4. Зелёный маркер пустотного корабля на внешней орбите (как в Rogue Trader) ──
  const shipRx = orderedAll.length ? orderedAll[orderedAll.length - 1].rx : 260;
  const shipRy = Math.round(shipRx * CHART_RY_RATIO);
  let shipDeg = 212;
  for (const cand of [212, 152, 244, 336, 48, 294]) {
    const rad = cand * Math.PI / 180;
    const sx = CHART_CX + Math.cos(rad) * shipRx;
    const sy = CHART_CY + Math.sin(rad) * shipRy;
    if (!overlapsAny({ x0: sx - 18, y0: sy - 18, x1: sx + 18, y1: sy + 18 })) {
      shipDeg = cand;
      break;
    }
  }
  const sRad = shipDeg * Math.PI / 180;
  const sx = CHART_CX + Math.cos(sRad) * shipRx;
  const sy = CHART_CY + Math.sin(sRad) * shipRy;
  // Касательная к эллипсу для направления носа корабля
  const tx = -Math.sin(sRad) * shipRx;
  const ty = Math.cos(sRad) * shipRy;
  const shipHeading = Math.round(Math.atan2(ty, tx) * 180 / Math.PI) + 90;

  return {
    w: CHART_W,
    h: CHART_H,
    cx: CHART_CX,
    cy: CHART_CY,
    primaryName: primaryStar?.name || "Звезда",
    primaryClass: primaryStar?.classLabel || "",
    primaryColor: primaryStar?.color || "#ff9c42",
    stars: starNodes,
    zones: chartZones,
    belts,
    dustDots,
    orbits,
    shadows,
    nodes,
    hasBodies: nodes.length > 0,
    ship: {
      xPct: ((sx / CHART_W) * 100).toFixed(2),
      yPct: ((sy / CHART_H) * 100).toFixed(2),
      rot: shipHeading
    }
  };
}

/** Иконка-миниатюра для небесного тела в строках и заголовке (3D-GIF для звёзд и планет). */
export function resolveBodyArtImg(body, masked = false) {
  if (masked) return `${HUD_ICON_DIR}/star/star-warp.webp`;
  const bt = body?.system?.bodyType;
  if (bt === "star" || bt === "planet" || bt === "moon" || bt === "gasGiant") {
    return planetSprite(body, true);
  }
  return resolveCelestialBodyIcon(body);
}
