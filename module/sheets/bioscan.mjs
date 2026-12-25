// module/sheets/bioscan.mjs
// ════════════════════════════════════════════════════════════════════════
//  БИО-СКАН (вкладка «ТЕЛО» и окно «ХИРУРГЕОН»).
//  • 3D-рентген голограмма анатомии внутри кованой готической камеры.
//  • Высокоточные биолюминесцентные узлы и голографическая телеметрия
//    имплантов в нативных координатах 3D-скана (без наложения старых
//    2D-контуров поверх тела).
//  • Архитектурные выносные линии с коваными медальонами (1, 2, 3…) по
//    левому и правому краям стекла с авто-разведением без наложений.
//  • На вкладке «ТЕЛО» — нижняя 3×2 консоль кованых плашек брони (d100,
//    Поглощение, AP); в «ХИРУРГЕОНЕ» — чистая смотровая камера.
// ════════════════════════════════════════════════════════════════════════

import { buildBodyState, implantCatColor } from "../constants/body-map.mjs";
import { HIT_LOCATIONS } from "../constants/combat.mjs";
import { esc } from "../helpers/html.mjs";
import { renderMechadendritesSvg } from "./bioscan-mechadendrites.mjs";
import {
  resolveAugProfile,
  buildCyberLimbDefs,
  renderProstheticLimb,
  renderCyberneticOrgans
} from "./bioscan-cybernetics.mjs";

const assetUrl = (p) => globalThis.foundry?.utils?.getRoute?.(p) ?? p;
const BODY_ROOT = "systems/warhammer-dbc/assets/body/";
const SHEET_ROOT = "systems/warhammer-dbc/assets/rogue-trader/sheet/";
const SCAN_ROOT = "systems/warhammer-dbc/assets/cogitator/scans/";
const VB_FULL = { x: 0, y: 0, w: 1000, h: 1476 };
const VB_CHAMBER = { x: 40, y: 14, w: 920, h: 1044 };
const n = (v) => Math.round(v);

const CAT_LABEL = {
  mechanicus: "Механикус", mechEnergy: "Механикус", mechFocus: "Механикус", mechOther: "Механикус",
  mechadendrite: "Механикус", bionic: "Бионика", cybernetic: "Кибернетика", psybernetic: "Псибернетика",
  archeotech: "Археотех", skitarii: "Скитарии", bioimplant: "Биоимплант", necrodermal: "Гробничная"
};

// Точные анатомические координаты в пространстве смотровой камеры (1000×1044),
// откалиброванные по 3D-рентген голограммам (image x=220 y=148 w=560 h=752).
const HOLO_ANCHORS = {
  male: {
    dir: "scan/",
    brain: [500, 194], eyeL: [484, 222], eyeR: [516, 222], mouth: [500, 250],
    shoulderL: [418, 314], shoulderR: [582, 314],
    elbowL: [374, 414], elbowR: [626, 414],
    wristL: [322, 492], wristR: [678, 492],
    handL: [292, 534], handR: [708, 534],
    lungL: [472, 362], lungR: [528, 362], heart: [524, 368],
    spineTop: 288, spineBot: 504,
    torso: [500, 444], skinL: [446, 404], skinR: [554, 404],
    hipL: [462, 536], hipR: [538, 536],
    thighL: [456, 616], thighR: [544, 616],
    kneeL: [450, 682], kneeR: [550, 682],
    ankleL: [442, 818], ankleR: [558, 818],
    footL: [431, 871], footR: [569, 871]
  },
  female: {
    dir: "female/scan/",
    brain: [500, 194], eyeL: [485, 221], eyeR: [515, 221], mouth: [500, 248],
    shoulderL: [432, 314], shoulderR: [568, 314],
    elbowL: [392, 412], elbowR: [608, 412],
    wristL: [344, 488], wristR: [656, 488],
    handL: [318, 530], handR: [682, 530],
    lungL: [476, 360], lungR: [524, 360], heart: [520, 366],
    spineTop: 286, spineBot: 498,
    torso: [500, 440], skinL: [454, 400], skinR: [546, 400],
    hipL: [464, 534], hipR: [536, 534],
    thighL: [458, 614], thighR: [542, 614],
    kneeL: [454, 680], kneeR: [546, 680],
    ankleL: [446, 816], ankleR: [554, 816],
    footL: [437, 869], footR: [563, 869]
  }
};

// 6 кованых плашек мест попадания — ровная 3×2 тактическая консоль СТРОГО под смотровой камерой!
const PW = 314, PH = 178;
function plates() {
  return [
    { key: "head",     label: "Голова",  hit: "Голова",  x: 16,  y: 1082 },
    { key: "body",     label: "Торс",    hit: "Торс",    x: 343, y: 1082 },
    { key: "leftArm",  label: "Л. рука", hit: "Л. Рука", x: 670, y: 1082 },
    { key: "rightArm", label: "П. рука", hit: "П. Рука", x: 16,  y: 1278 },
    { key: "leftLeg",  label: "Л. нога", hit: "Л. Нога", x: 343, y: 1278 },
    { key: "rightLeg", label: "П. нога", hit: "П. Нога", x: 670, y: 1278 }
  ];
}
const range2 = (v) => String(v === 100 ? "00" : v).padStart(2, "0");

/** Развести медальоны по вертикали внутри левого/правого края смотрового окна без перекрытий. */
function layoutRail(entries, minY = 178, maxY = 898, minGap = 74) {
  if (!entries.length) return [];
  const sorted = [...entries].sort((a, b) => a.prefY - b.prefY);
  const ys = sorted.map(e => Math.max(minY, Math.min(maxY, e.prefY)));
  // Проход сверху вниз
  for (let i = 1; i < ys.length; i++) {
    if (ys[i] - ys[i - 1] < minGap) ys[i] = ys[i - 1] + minGap;
  }
  // Если вышли за нижний край — поджимаем снизу вверх
  if (ys[ys.length - 1] > maxY) {
    ys[ys.length - 1] = maxY;
    for (let i = ys.length - 2; i >= 0; i--) {
      if (ys[i + 1] - ys[i] < minGap) ys[i] = ys[i + 1] - minGap;
    }
    if (ys[0] < minY) {
      const span = Math.max(1, sorted.length - 1);
      const step = (maxY - minY) / span;
      for (let i = 0; i < ys.length; i++) ys[i] = minY + i * step;
    }
  }
  return sorted.map((e, i) => ({ ...e, my: Math.round(ys[i]) }));
}

/** Ломаная архитектурная выносная линия от анатомической точки (px,py) к медальону (mx,my). */
function buildCalloutPath(px, py, mx, my, side) {
  const edgeX = side === "L" ? mx + 32 : mx - 32;
  const dy = my - py;
  // Мягкий излом под ~45° рядом с боковой рейкой, чтобы линия никогда не пересекала тело
  const elbowX = side === "L"
    ? Math.min(px - 22, Math.max(edgeX + 24, px - Math.min(82, Math.abs(dy) + 34)))
    : Math.max(px + 22, Math.min(edgeX - 24, px + Math.min(82, Math.abs(dy) + 34)));
  if (Math.abs(dy) <= 10) {
    return `M${n(px)} ${n(py)} L${n(edgeX)} ${n(my)}`;
  }
  return `M${n(px)} ${n(py)} L${n(elbowX)} ${n(my)} L${n(edgeX)} ${n(my)}`;
}

/**
 * @param {object} o
 * @param {string} o.uid        уникальный суффикс id масок (id актора)
 * @param {Array}  o.implants   [{id, name, category, installed, side}] — только установленные
 * @param {object} o.absorption system.absorption (с armorOnly и toughnessBonus)
 * @param {string} o.bodyType   male|female|other
 * @param {boolean} o.mechMark  Кибер-Мантия (водяной знак Механикус)
 * @param {boolean} o.plates    плашки мест попадания (в Хирургеоне — без них)
 * @param {string}  o.scanSrc   3D-рентген голограмма (из resolveHitScan.bareSrc; по умолчанию human-bare)
 * @returns {{svg: string, groups: Array, count: number}}
 */
export function buildBioscan({ uid = "x", implants = [], absorption = {}, bodyType = "male", mechMark = false, plates: showPlates = true, scanSrc = "" } = {}) {
  const isFemale = bodyType === "female";
  const A = HOLO_ANCHORS[isFemale ? "female" : "male"];
  const imgUrl = (f) => esc(assetUrl(`${BODY_ROOT}${A.dir}${f}.png`));
  const state = buildBodyState(implants);
  const R = state.regions, O = state.overlays;
  const ao = absorption.armorOnly || {};
  const tb = absorption.toughnessBonus ?? 0;
  const safeUid = String(uid || "x").replace(/[^A-Za-z0-9_-]/g, "-");
  const id = (k) => `bs-${safeUid}-${k}`;

  // ── Группы имплантов по анатомическим узлам (с разведением на левую/правую боковые рейки) ──
  const LOCUS = {
    "cranial":       { label: "Череп",              pin: A.brain,                              side: "R", prefY: 184 },
    "eye:left":      { label: "Левый глаз",         pin: A.eyeL,                               side: "L", prefY: 222 },
    "eye:right":     { label: "Правый глаз",        pin: A.eyeR,                               side: "R", prefY: 222 },
    "respirator":    { label: "Дыхание и лицо",     pin: A.mouth,                              side: "L", prefY: 288 },
    "mechadendrite": { label: "Механодендриты",     pin: [A.shoulderR[0] + 38, A.shoulderR[1] - 42], side: "R", prefY: 296 },
    "lung":          { label: "Лёгкие",             pin: A.lungL,                              side: "L", prefY: 362 },
    "heart":         { label: "Сердце и реактор",   pin: A.heart,                              side: "R", prefY: 368 },
    "arm:left":      { label: "Левая рука",         pin: A.elbowL,                             side: "L", prefY: 432 },
    "arm:right":     { label: "Правая рука",        pin: A.elbowR,                             side: "R", prefY: 440 },
    "skin":          { label: "Кожа и покровы",     pin: A.skinL,                              side: "L", prefY: 504 },
    "fullbody":      { label: "Всё тело",           pin: [500, 412],                           side: "R", prefY: 512 },
    "torso":         { label: "Торс",               pin: [484, 448],                           side: "L", prefY: 576 },
    "other":         { label: "Внутренние системы", pin: [516, 448],                           side: "R", prefY: 580 },
    "skeleton":      { label: "Скелет и мышцы",     pin: [500, 492],                           side: "R", prefY: 646 },
    "leg:left":      { label: "Левая нога",         pin: A.thighL,                             side: "L", prefY: 646 },
    "leg:right":     { label: "Правая нога",        pin: A.thighR,                             side: "R", prefY: 722 }
  };

  const ruTitle = (raw = "") => {
    const s = String(raw || "").trim();
    const idx = s.indexOf(" / ");
    if (idx < 0) return s;
    const left = s.slice(0, idx).trim();
    const right = s.slice(idx + 3).trim();
    const lCyr = /[а-яё]/i.test(left);
    const rCyr = /[а-яё]/i.test(right);
    if (lCyr && !rCyr) return left;
    if (rCyr && !lCyr) return right;
    return right || left;
  };
  const byKey = new Map();
  state.slots.forEach((sl, i) => {
    const src = implants[i] || {};
    let key = sl.kind;
    if (key === "arm" || key === "leg" || key === "eye") key = `${key}:${sl.side === "left" ? "left" : "right"}`;
    if (!LOCUS[key]) key = "other";
    if (!byKey.has(key)) byKey.set(key, []);
    const nm = String(src.name || sl.name || "");
    byKey.get(key).push({
      id: src.id, name: ruTitle(nm), full: nm,
      cat: sl.cat, catLabel: CAT_LABEL[sl.cat] ?? sl.cat, color: implantCatColor(sl.cat),
      mechPreset: src.mechPreset || ""
    });
  });

  const mechItems = byKey.get("mechadendrite") || [];
  const mechColor = mechItems.length === 1 ? mechItems[0].color : implantCatColor("mechadendrite");
  const mechRendered = renderMechadendritesSvg(mechItems, A, {
    color: mechColor,
    bloomFilterId: id("soft-bloom")
  });
  if (mechRendered.pin) LOCUS.mechadendrite.pin = mechRendered.pin;

  const groups = Object.keys(LOCUS).filter(k => byKey.has(k)).map((k, i) => {
    const items = byKey.get(k);
    const cols = new Set(items.map(it => it.color));
    return { n: i + 1, key: k, label: LOCUS[k].label, items, color: cols.size === 1 ? items[0].color : "#ffd26a" };
  });

  // Разводим левую и правую рейки медальонов без перекрытий
  const leftNodes = layoutRail(
    groups.filter(g => LOCUS[g.key].side === "L").map(g => ({ ...g, ...LOCUS[g.key], mx: 190 }))
  );
  const rightNodes = layoutRail(
    groups.filter(g => LOCUS[g.key].side === "R").map(g => ({ ...g, ...LOCUS[g.key], mx: 810 }))
  );
  const positionedMarks = [...leftNodes, ...rightNodes].sort((a, b) => a.n - b.n);

  // ── SVG ──
  const themeSuffix = (() => {
    try {
      const cl = globalThis.document?.documentElement?.classList;
      if (cl?.contains("wh-theme-harlequin")) return "-harlequin";
      if (cl?.contains("wh-theme-necron")) return cl.contains("wh-necron-light") ? "-necron-light" : "-necron";
      const t = globalThis.game?.settings?.get?.("warhammer-dbc", "uiTheme");
      if (t === "harlequin") return "-harlequin";
      if (t === "necron") {
        const nv = globalThis.game?.settings?.get?.("warhammer-dbc", "uiNecronVariant");
        return nv === "szarekhan" ? "-necron-light" : "-necron";
      }
      return "";
    } catch { return ""; }
  })();
  const bioBgUrl = esc(assetUrl(`${SHEET_ROOT}cs-bioscan-bg.webp`));
  const bioFrameUrl = esc(assetUrl(`${SHEET_ROOT}cs-bioscan-frame${themeSuffix}.webp`));
  const plateImgUrl = esc(assetUrl(`${SHEET_ROOT}cs-codex-kpi${themeSuffix}.webp`));
  const bossImgUrl = esc(assetUrl(`${SHEET_ROOT}cs-bonus-boss${themeSuffix}.webp`));
  const defaultBare = `${SCAN_ROOT}${isFemale ? "scan-human-female-bare.webp" : "scan-human-bare.webp"}`;
  const effectiveScan = scanSrc || defaultBare;
  const xrayUrl = esc(assetUrl(effectiveScan));
  const augProfile = resolveAugProfile(effectiveScan, bodyType);
  const vb = showPlates ? VB_FULL : VB_CHAMBER;

  // Уникальные цвета категорий для мягких радиальных биолюминесцентных градиентов
  const glowColors = [...new Set([
    ...groups.map(g => g.color),
    O.eyeL && implantCatColor(O.eyeL),
    O.eyeR && implantCatColor(O.eyeR),
    O.cranial && implantCatColor(O.cranial),
    O.lungs && implantCatColor(O.lungs),
    O.heart && implantCatColor(O.heart),
    O.respirator && implantCatColor(O.respirator),
    O.skeleton && implantCatColor(O.skeleton),
    O.skin && implantCatColor(O.skin),
    R.armL !== "flesh" && implantCatColor(R.armL),
    R.armR !== "flesh" && implantCatColor(R.armR),
    R.legL !== "flesh" && implantCatColor(R.legL),
    R.legR !== "flesh" && implantCatColor(R.legR)
  ].filter(Boolean))];
  const colorIdx = new Map(glowColors.map((c, idx) => [c, idx]));
  const gradRef = (c) => `url(#${id(`aura-${colorIdx.get(c) ?? 0}`)})`;

  let defs = `<clipPath id="${id("glass")}"><path d="M168 106 H832 L862 136 V936 L832 966 H168 L138 936 V136 Z"/></clipPath>`
    + `<linearGradient id="${id("sweep")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset=".85" stop-color="currentColor" stop-opacity=".12"/><stop offset="1" stop-color="currentColor" stop-opacity=".42"/></linearGradient>`
    + `<radialGradient id="${id("zone-hot")}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffd98a" stop-opacity=".48"/><stop offset=".65" stop-color="#ffd98a" stop-opacity=".16"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>`
    + `<filter id="${id("soft-bloom")}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>`
    // Сохраняем v14-совместимую ссылку на head-fill для статического маршрута (скрытая маска-якорь)
    + `<mask id="${id("ref-mask")}" maskUnits="userSpaceOnUse" x="0" y="0" width="1" height="1"><image href="${imgUrl("head-fill")}" x="0" y="0" width="1" height="1"/></mask>`;

  for (const [col, idx] of colorIdx.entries()) {
    defs += `<radialGradient id="${id(`aura-${idx}`)}" cx="50%" cy="50%" r="50%">`
      + `<stop offset="0" stop-color="${col}" stop-opacity=".72"/>`
      + `<stop offset=".42" stop-color="${col}" stop-opacity=".28"/>`
      + `<stop offset="1" stop-color="${col}" stop-opacity="0"/>`
      + `</radialGradient>`;
  }

  const limbDefs = buildCyberLimbDefs({ id, regions: R, profile: augProfile, implantCatColor });
  defs += limbDefs.defs;

  const cls = ["bs-svg"];
  if (O.armored) cls.push("is-armored");
  let svg = `<svg class="${cls.join(" ")}" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>`;

  // Вся оптическая камера строго обрезана clipPath стекла — ничего никогда не вылезает за раму!
  svg += `<g class="bs-chamber-inner" clip-path="url(#${id("glass")})">`;
  svg += `<image class="bs-chamber-bg" href="${bioBgUrl}" x="128" y="96" width="744" height="880" preserveAspectRatio="xMidYMid slice"/>`;

  // Тонкая инженерная оптическая шкала Медикэ-Ауспекса по краям стекла
  let ticks = "";
  for (let y = 170; y <= 900; y += 36) {
    const major = ((y - 170) % 108) === 0;
    const len = major ? 13 : 6;
    ticks += `M146 ${y} h${len} M854 ${y} h-${len} `;
  }
  svg += `<g class="bs-optics" aria-hidden="true">`
    + `<line class="bs-axis" x1="500" y1="122" x2="500" y2="948"/>`
    + `<circle class="bs-optic-arc" cx="500" cy="412" r="196"/>`
    + `<circle class="bs-optic-arc is-outer" cx="500" cy="412" r="292"/>`
    + `<path class="bs-optic-ticks" d="${ticks}"/>`
    + `</g>`;

  if (mechMark) {
    svg += `<image class="bs-watermark" href="${esc(assetUrl("systems/warhammer-dbc/assets/mechanicus.png"))}" x="360" y="340" width="280" height="280"/>`;
  }

  // 3D-рентген голограмма анатомии — заменённые механические конечности мягко вырезаются маской
  const holoMaskAttr = limbDefs.hasCutMask ? ` mask="url(#${id("body-cut")})"` : "";
  svg += `<image class="bs-xray-holo" href="${xrayUrl}" x="220" y="148" width="560" height="752" preserveAspectRatio="xMidYMid meet"${holoMaskAttr}/>`;

  // ── Интерактивные голографические зоны попаданий (видны ТОЛЬКО при наведении на плашку брони или слот!) ──
  const ZONES = [
    { loc: "head",     cx: 500, cy: 218, rx: 52, ry: 56, bx: 452, by: 166, bw: 96,  bh: 104 },
    { loc: "body",     cx: 500, cy: 404, rx: 86, ry: 124, bx: 422, by: 288, bw: 156, bh: 232 },
    { loc: "leftArm",  cx: 366, cy: 422, rx: 56, ry: 128, bx: 284, by: 304, bw: 148, bh: 238, rot: 26 },
    { loc: "rightArm", cx: 634, cy: 422, rx: 56, ry: 128, bx: 568, by: 304, bw: 148, bh: 238, rot: -26 },
    { loc: "leftLeg",  cx: 452, cy: 696, rx: 46, ry: 178, bx: 404, by: 526, bw: 92,  bh: 356 },
    { loc: "rightLeg", cx: 548, cy: 696, rx: 46, ry: 178, bx: 504, by: 526, bw: 92,  bh: 356 }
  ];
  svg += `<g class="bs-zones">`;
  for (const z of ZONES) {
    const x1 = z.bx, y1 = z.by, x2 = z.bx + z.bw, y2 = z.by + z.bh, c = 16;
    const brackets = `M${x1} ${y1 + c} V${y1} H${x1 + c} M${x2 - c} ${y1} H${x2} V${y1 + c} `
      + `M${x1} ${y2 - c} V${y2} H${x1 + c} M${x2 - c} ${y2} H${x2} V${y2 - c}`;
    const tf = z.rot ? ` transform="rotate(${z.rot} ${z.cx} ${z.cy})"` : "";
    svg += `<g class="bs-part" data-loc="${z.loc}">`
      + `<ellipse class="bs-zone-halo" cx="${z.cx}" cy="${z.cy}" rx="${z.rx}" ry="${z.ry}" fill="url(#${id("zone-hot")})"${tf}/>`
      + `<path class="bs-zone-brk" d="${brackets}"/>`
      + `</g>`;
  }
  svg += `</g>`;

  // ── Биолюминесцентная телеметрия установленных имплантов (нативные 3D-координаты!) ──
  svg += `<g class="bs-holo-augs">`;

  // 1) Механодендриты — до 8 артикулированных пресетов (4 сверху + 4 чуть ниже пояса, силуэт «паука»)
  if (mechRendered.svg) {
    svg += mechRendered.svg;
  }

  // 2) Визуальная замена конечностей — настоящий 3D-рентген бионических рук/ног (с тинтом категории) или био-графты
  const bloomId = id("soft-bloom");
  for (const key of ["armL", "armR", "legL", "legR"]) {
    const cat = R[key];
    if (!cat || cat === "flesh") continue;
    const col = implantCatColor(cat);
    svg += renderProstheticLimb({
      key,
      cat,
      profile: augProfile,
      color: col,
      assetUrl,
      tintFilterId: limbDefs.tintMap.get(col) || "",
      anchors: A,
      bloomFilterId: bloomId
    });
  }

  // 3..10) Визуальная замена органов, головы, скелета, подкожной брони и экзо-шасси
  svg += renderCyberneticOrgans({ overlays: O, regions: R, anchors: A, gradRef, implantCatColor, bloomFilterId: bloomId });

  // 11) Торс / прочее — фокусный ромб ауспекса на солнечном сплетении (если есть группа torso/other)
  for (const gKey of ["torso", "other"]) {
    const grp = groups.find(g => g.key === gKey);
    if (!grp) continue;
    const [tx, ty] = LOCUS[gKey].pin;
    svg += `<g class="bs-aug-core" data-aug-locus="${gKey}" style="--c:${grp.color}">`
      + `<circle class="bs-organ-aura" cx="${tx}" cy="${ty}" r="26" fill="${gradRef(grp.color)}"/>`
      + `<path class="bs-core-diamond" d="M${tx} ${ty - 9} L${tx + 9} ${ty} L${tx} ${ty + 9} L${tx - 9} ${ty} Z"/>`
      + `</g>`;
  }

  svg += `</g>`; // /bs-holo-augs

  // ── Архитектурная боковая рейка выносных линий и кованых медальонов (1, 2, 3…) ──
  svg += `<g class="bs-callouts">`;
  for (const m of positionedMarks) {
    const [px, py] = m.pin;
    const pathD = buildCalloutPath(px, py, m.mx, m.my, m.side);
    const tip = `<b>${esc(m.label)}</b><br>${m.items.map(it => `<span style='color:${it.color}'>■</span> ${esc(it.name)}`).join("<br>")}`;
    svg += `<g class="bs-mark" data-n="${m.n}" data-locus="${m.key}" style="--c:${m.color}" data-tooltip="${esc(tip)}">`
      + `<path class="bs-pin-shadow" d="${pathD}"/>`
      + `<path class="bs-pin" d="${pathD}"/>`
      + `<circle class="bs-pin-ring" cx="${n(px)}" cy="${n(py)}" r="8.5"/>`
      + `<circle class="bs-pin-dot" cx="${n(px)}" cy="${n(py)}" r="3.6"/>`
      + `<image class="bs-mark-img" href="${bossImgUrl}" x="${n(m.mx - 32)}" y="${n(m.my - 32)}" width="64" height="64"/>`
      + `<circle class="bs-mark-ring" cx="${n(m.mx)}" cy="${n(m.my)}" r="25.5"/>`
      + `<text x="${n(m.mx)}" y="${n(m.my + 9)}" text-anchor="middle">${m.n}</text>`
      + `</g>`;
  }
  svg += `</g>`;

  // Мягкая развёртка сканера СТРОГО внутри clipPath оптического стекла
  svg += `<g class="bs-sweep"><rect x="136" y="-80" width="728" height="140" fill="url(#${id("sweep")})"/></g>`;
  svg += `</g>`; // /bs-chamber-inner

  // Кованая готическая рама смотрового окна поверх краёв стекла
  svg += `<image class="bs-chamber-frame" href="${bioFrameUrl}" x="40" y="14" width="920" height="1044" preserveAspectRatio="none"/>`;

  // Нижняя 3×2 консоль кованых плашек брони (только на вкладке «ТЕЛО»)
  const hitRange = Object.fromEntries(HIT_LOCATIONS.map(h => [h.label, `${range2(h.min)}–${range2(h.max)}`]));
  for (const p of (showPlates ? plates() : [])) {
    const ap = ao[p.key] ?? 0, abs = absorption[p.key] ?? 0;
    const tip = `<b>${p.label}</b> · d100 ${hitRange[p.hit] ?? ""}<br>Броня ${ap} AP + T.b ${tb} = <b>Поглощение ${abs}</b><br><small>Пробитие снижает только AP брони</small>`;
    svg += `<g class="bs-plate" data-loc="${p.key}" data-tooltip="${esc(tip)}">`
      + `<image class="bs-pl-img" href="${plateImgUrl}" x="${p.x}" y="${p.y}" width="${PW}" height="${PH}" preserveAspectRatio="none"/>`
      + `<text class="bs-pl-name" x="${p.x + 42}" y="${p.y + 62}">${p.label.toUpperCase()}</text>`
      + `<text class="bs-pl-range" x="${p.x + PW - 40}" y="${p.y + 62}" text-anchor="end">${hitRange[p.hit] ?? ""}</text>`
      + `<text class="bs-pl-abs" x="${p.x + 42}" y="${p.y + 138}">${abs}</text>`
      + `<text class="bs-pl-ap" x="${p.x + PW - 40}" y="${p.y + 136}" text-anchor="end">AP ${ap}</text>`
      + `</g>`;
  }
  svg += `</svg>`;

  return { svg, groups, count: implants.length };
}
