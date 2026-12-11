// module/sheets/bioscan-cybernetics.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Настоящая 3D-голографическая замена конечностей и тонкая ауспекс-телеметрия
//  органов для 3D Био-Скана (Warhammer DBC).
//  • Механические конечности (Бионика / Кибернетика / Механикус / Археотех /
//    Скитарии / Псибернетика / Гробничная):
//      1) мягкая SVG-маска растворяет живую конечность базового 3D-скана ровно
//         по анатомическому шву плеча/бедра;
//      2) на её место накладывается настоящий 3D-рентген бионической руки или
//         ноги (калиброванный под мужской, женский и Астартес силуэты),
//         перекрашенный через SVG feColorMatrix в точный цвет категории;
//      3) на границе плоть/металл рисуется тонкая светящаяся линия стыка.
//  • Биоимпланты конечностей (Плоть-крафт): сохраняют живую 3D-анатомию и
//    подсвечивают её биолюминесцентными сосудистыми волокнами.
//  • Внутренние органы, голова, скелет и кожа — тонкая голографическая
//    CAD/wireframe-телеметрия без глухих чёрных заплаток и толстых коробок.
// ═══════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/html.mjs";

const AUG_ROOT = "systems/warhammer-dbc/assets/cogitator/scans/augmetics/";
const IMG_X = 220, IMG_Y = 148, IMG_W = 560, IMG_H = 752;
const SRC_W = 382, SRC_H = 512;

const f = (v) => v.toFixed(1);
const ix = (x) => IMG_X + x * (IMG_W / SRC_W);
const iy = (y) => IMG_Y + y * (IMG_H / SRC_H);
const polyPts = (pts) => pts.map(([x, y]) => `${f(ix(x))},${f(iy(y))}`).join(" ");

/** Определяет калибровочный профиль 3D-протезов (male / female / astartes) по базовому скану. */
export function resolveAugProfile(scanSrc = "", bodyType = "male") {
  const s = String(scanSrc || "").toLowerCase();
  if (/astartes|custodes/.test(s)) return "astartes";
  if (/female|aeldari|drukhari|ynnari|exodite|harlequin/.test(s) || String(bodyType).toLowerCase() === "female") {
    return "female";
  }
  return "male";
}

/** Является ли категория конечности механическим протезом (в отличие от органики и биоимпланта). */
export function isMechanicalLimb(cat) {
  return Boolean(cat && cat !== "flesh" && cat !== "bioimplant");
}

/**
 * Генерирует 4×5 матрицу feColorMatrix (sRGB) для точной перекраски зелёной
 * 3D-голограммы бионической конечности в цвет категории импланта (#rrggbb)
 * с сохранением белых объёмных бликов.
 */
export function hexToTintMatrix(hex = "#67c9ff") {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex).trim());
  const r = m ? parseInt(m[1], 16) / 255 : 0.40;
  const g = m ? parseInt(m[2], 16) / 255 : 0.79;
  const b = m ? parseInt(m[3], 16) / 255 : 1.00;
  const k = 1.18;
  const hi = 0.24;
  return `${hi} ${(r * k).toFixed(3)} 0 0 0  `
    + `${hi} ${(g * k).toFixed(3)} 0 0 0  `
    + `${hi} ${(b * k).toFixed(3)} 0 0 0  `
    + `0 0 0 1 0`;
}

// Анатомические полигоны мягкого выреза заменённых конечностей в координатах 382×512
// (с полным запасом наружу до края холста, чтобы ни один кончик пальца или стопы не выглядывал).
const CUT_POLYS = {
  male: {
    armL: [[140, 144], [108, 122], [0, 236],   [0, 310],   [92, 294]],
    armR: [[242, 144], [274, 122], [382, 236], [382, 310], [290, 294]],
    legL: [[189, 266], [116, 282], [104, 512], [189, 512]],
    legR: [[193, 266], [266, 282], [278, 512], [193, 512]]
  },
  female: {
    armL: [[148, 146], [118, 124], [0, 234],   [0, 306],   [102, 290]],
    armR: [[234, 146], [264, 124], [382, 234], [382, 306], [280, 290]],
    legL: [[189, 266], [120, 282], [110, 512], [189, 512]],
    legR: [[193, 266], [262, 282], [272, 512], [193, 512]]
  },
  astartes: {
    armL: [[130, 142], [92, 116],  [0, 224],   [0, 312],   [84, 296]],
    armR: [[252, 142], [290, 116], [382, 224], [382, 312], [298, 296]],
    legL: [[188, 262], [96, 282],  [86, 512],  [188, 512]],
    legR: [[194, 262], [286, 282], [296, 512], [194, 512]]
  }
};

// Изящная дуга хирургического стыка (плоть ↔ 3D-металл) в координатах 382×512
const SEAM_ARCS = {
  male: {
    armL: [[113, 128], [128, 136], [139, 147]],
    armR: [[269, 128], [254, 136], [243, 147]],
    legL: [[138, 279], [164, 274], [187, 268]],
    legR: [[195, 268], [218, 274], [244, 279]]
  },
  female: {
    armL: [[124, 130], [137, 138], [147, 149]],
    armR: [[258, 130], [245, 138], [235, 149]],
    legL: [[142, 279], [165, 274], [187, 268]],
    legR: [[195, 268], [217, 274], [240, 279]]
  },
  astartes: {
    armL: [[100, 123], [117, 132], [129, 145]],
    armR: [[282, 123], [265, 132], [253, 145]],
    legL: [[120, 278], [154, 272], [186, 264]],
    legR: [[196, 264], [228, 272], [262, 278]]
  }
};

/**
 * Генерирует SVG <defs> для мягкого выреза заменённых конечностей из базового
 * органического 3D-скана и фильтров перекраски 3D-протезов под цвет категории.
 */
export function buildCyberLimbDefs({ id, regions: R, profile, implantCatColor }) {
  const mechKeys = ["armL", "armR", "legL", "legR"].filter(k => isMechanicalLimb(R[k]));
  if (!mechKeys.length) return { defs: "", hasCutMask: false, tintMap: new Map() };

  const polys = CUT_POLYS[profile] || CUT_POLYS.male;
  const cuts = mechKeys.map(k => `<polygon points="${polyPts(polys[k])}" fill="#000"/>`).join("");

  let defs = `<filter id="${id("cut-blur")}" x="-10%" y="-10%" width="120%" height="120%">`
    + `<feGaussianBlur stdDeviation="5.2"/>`
    + `</filter>`
    + `<mask id="${id("body-cut")}" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1044">`
    + `<rect x="0" y="0" width="1000" height="1044" fill="#fff"/>`
    + `<g filter="url(#${id("cut-blur")})">${cuts}</g>`
    + `</mask>`;

  const tintMap = new Map();
  const uniqCols = [...new Set(mechKeys.map(k => implantCatColor(R[k])))];
  uniqCols.forEach((col, i) => {
    const fid = id(`cyb-tint-${i}`);
    tintMap.set(col, fid);
    defs += `<filter id="${fid}" color-interpolation-filters="sRGB">`
      + `<feColorMatrix type="matrix" values="${hexToTintMatrix(col)}"/>`
      + `</filter>`;
  });

  return { defs, hasCutMask: true, tintMap };
}

/**
 * Рендерит замену одной конечности:
 *  • Механическая категория → настоящий 3D-рентген бионической руки/ноги с тинтом категории + тонкий шов стыка.
 *  • Биоимплант → сохраняет живую 3D-конечность и добавляет биолюминесцентные сосудистые нити и узлы.
 */
export function renderProstheticLimb({ key, cat, profile, color, assetUrl, tintFilterId, anchors: A, bloomFilterId }) {
  if (!cat || cat === "flesh") return "";
  const isArm = key === "armL" || key === "armR";
  const side = key.endsWith("L") ? "left" : "right";
  const locusKey = `${isArm ? "arm" : "leg"}:${side}`;

  if (cat === "bioimplant") {
    const pts = isArm
      ? (side === "left" ? [A.shoulderL, A.elbowL, A.wristL, A.handL] : [A.shoulderR, A.elbowR, A.wristR, A.handR])
      : (side === "left" ? [A.hipL, A.kneeL, A.ankleL, A.footL] : [A.hipR, A.kneeR, A.ankleR, A.footR]);
    const spine = `M${pts[0][0]} ${pts[0][1]} L${pts[1][0]} ${pts[1][1]} L${pts[2][0]} ${pts[2][1]}`;
    const [p0, p1, p2] = pts;
    const dx1 = p1[0] - p0[0], dy1 = p1[1] - p0[1], l1 = Math.hypot(dx1, dy1) || 1;
    const nx1 = -dy1 / l1, ny1 = dx1 / l1;
    const dx2 = p2[0] - p1[0], dy2 = p2[1] - p1[1], l2 = Math.hypot(dx2, dy2) || 1;
    const nx2 = -dy2 / l2, ny2 = dx2 / l2;
    const spread = isArm ? 10 : 14;
    const m1a = [p0[0] + dx1 * 0.5 + nx1 * spread, p0[1] + dy1 * 0.5 + ny1 * spread];
    const m1b = [p0[0] + dx1 * 0.5 - nx1 * spread, p0[1] + dy1 * 0.5 - ny1 * spread];
    const m2a = [p1[0] + dx2 * 0.5 + nx2 * (spread * 0.72), p1[1] + dy2 * 0.5 + ny2 * (spread * 0.72)];
    const m2b = [p1[0] + dx2 * 0.5 - nx2 * (spread * 0.72), p1[1] + dy2 * 0.5 - ny2 * (spread * 0.72)];
    const veins = `M${p0[0]} ${p0[1]} Q${f(m1a[0])} ${f(m1a[1])} ${p1[0]} ${p1[1]} Q${f(m2a[0])} ${f(m2a[1])} ${p2[0]} ${p2[1]} `
      + `M${p0[0]} ${p0[1]} Q${f(m1b[0])} ${f(m1b[1])} ${p1[0]} ${p1[1]} Q${f(m2b[0])} ${f(m2b[1])} ${p2[0]} ${p2[1]}`;

    return `<g class="bs-aug-limb is-bio" data-aug-locus="${locusKey}" data-limb-mode="bio" style="--c:${color}">`
      + `<path class="bs-limb-aura" d="${spine}" filter="url(#${bloomFilterId})"/>`
      + `<path class="bs-bio-vein" d="${veins}"/>`
      + `<circle class="bs-limb-ring" cx="${p0[0]}" cy="${p0[1]}" r="7.5"/>`
      + `<circle class="bs-limb-ring" cx="${p1[0]}" cy="${p1[1]}" r="7"/>`
      + `<circle class="bs-limb-core" cx="${p1[0]}" cy="${p1[1]}" r="2.6"/>`
      + `<circle class="bs-limb-ring" cx="${p2[0]}" cy="${p2[1]}" r="5.5"/>`
      + `</g>`;
  }

  const kind = isArm ? "arm" : "leg";
  const sideTag = side === "left" ? "l" : "r";
  const href = esc(assetUrl(`${AUG_ROOT}aug-${profile}-${kind}-${sideTag}.webp`));
  const seam = (SEAM_ARCS[profile] || SEAM_ARCS.male)[key];
  const seamD = seam
    ? `M${f(ix(seam[0][0]))} ${f(iy(seam[0][1]))} Q${f(ix(seam[1][0]))} ${f(iy(seam[1][1]))} ${f(ix(seam[2][0]))} ${f(iy(seam[2][1]))}`
    : "";

  return `<g class="bs-aug-limb is-mech is-3d" data-aug-locus="${locusKey}" data-limb-mode="mech" data-aug-profile="${profile}" style="--c:${color}">`
    + `<image class="bs-aug-limb-3d" href="${href}" x="${IMG_X}" y="${IMG_Y}" width="${IMG_W}" height="${IMG_H}" preserveAspectRatio="xMidYMid meet" filter="url(#${tintFilterId})"/>`
    + (seamD ? `<path class="bs-cyb-seam" d="${seamD}"/>` : "")
    + `</g>`;
}

/**
 * Рендерит тонкую 3D-голографическую телеметрию внутренних органов, головы,
 * скелета и подкожной брони (без глухих чёрных заплаток — рёбра и череп
 * настоящего 3D-скана органично просвечивают сквозь каждый узел!).
 */
export function renderCyberneticOrgans({ overlays: O, regions: R, anchors: A, gradRef, implantCatColor, bloomFilterId }) {
  let svg = "";

  // 1) Всё тело (Боевые Латы / Кибер-шасси) — сдержанный энергетический периметр и контур рамы
  if (O.armored) {
    const fc = implantCatColor(R.torso !== "flesh" ? R.torso : "skitarii");
    svg += `<g class="bs-aug-full" data-aug-locus="fullbody" style="--c:${fc}">`
      + `<rect class="bs-full-frame" x="268" y="160" width="464" height="726" rx="18"/>`
      + `</g>`;
  }

  // 2) Подкожная броня / кожа — тонкая гексагональная голо-сетка (механика) или мягкие био-дуги
  if (O.skin) {
    const sc = implantCatColor(O.skin);
    const isBio = O.skin === "bioimplant";
    if (isBio) {
      svg += `<g class="bs-aug-skin is-bio" data-aug-locus="skin" style="--c:${sc}">`
        + `<ellipse class="bs-organ-aura" cx="${A.skinL[0]}" cy="${A.skinL[1]}" rx="34" ry="86" fill="${gradRef(sc)}"/>`
        + `<ellipse class="bs-organ-aura" cx="${A.skinR[0]}" cy="${A.skinR[1]}" rx="34" ry="86" fill="${gradRef(sc)}"/>`
        + `<path class="bs-skin-arc" d="M${A.skinL[0] - 6} 336 Q${A.skinL[0] - 20} 404 ${A.skinL[0] - 4} 472"/>`
        + `<path class="bs-skin-arc" d="M${A.skinR[0] + 6} 336 Q${A.skinR[0] + 20} 404 ${A.skinR[0] + 4} 472"/>`
        + `</g>`;
    } else {
      const hex = (cx, cy, r = 9.5) => {
        const pts = [];
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 3) * i - Math.PI / 6;
          pts.push(`${f(cx + Math.cos(ang) * r)} ${f(cy + Math.sin(ang) * r)}`);
        }
        return `M${pts[0]} L${pts.slice(1).join(" L")} Z `;
      };
      let tiles = "";
      for (const side of [-1, 1]) {
        const bx = side < 0 ? A.skinL[0] : A.skinR[0];
        tiles += hex(bx + side * 2, 358) + hex(bx - side * 7, 374) + hex(bx + side * 4, 390)
          + hex(bx - side * 6, 406) + hex(bx + side * 4, 422) + hex(bx - side * 5, 438) + hex(bx + side * 2, 454);
      }
      svg += `<g class="bs-aug-skin is-mech" data-aug-locus="skin" style="--c:${sc}">`
        + `<ellipse class="bs-organ-aura" cx="${A.skinL[0]}" cy="${A.skinL[1]}" rx="30" ry="78" fill="${gradRef(sc)}"/>`
        + `<ellipse class="bs-organ-aura" cx="${A.skinR[0]}" cy="${A.skinR[1]}" rx="30" ry="78" fill="${gradRef(sc)}"/>`
        + `<path class="bs-cyb-hex" d="${tiles}"/>`
        + `</g>`;
    }
  }

  // 3) Скелет и мышцы — тонкий ажурный каркас позвоночника и ключиц поверх реального 3D-позвоночника
  if (O.skeleton) {
    const kc = implantCatColor(O.skeleton);
    const isBio = O.skeleton === "bioimplant";
    let segs = "";
    for (let y = A.spineTop + 12; y <= A.spineBot - 8; y += 19) {
      segs += isBio
        ? `M493 ${y} H507 `
        : `M492 ${y - 4.5} L500 ${y - 7} L508 ${y - 4.5} L506.5 ${y + 4.5} L500 ${y + 6.5} L493.5 ${y + 4.5} Z `;
    }
    const struts = isBio ? "" : `<path class="bs-cyb-wire" d="M500 ${A.spineTop + 14} L${A.shoulderL[0] + 22} ${A.shoulderL[1] - 4} M500 ${A.spineTop + 14} L${A.shoulderR[0] - 22} ${A.shoulderR[1] - 4}"/>`;
    svg += `<g class="bs-aug-skel ${isBio ? "is-bio" : "is-mech"}" data-aug-locus="skeleton" style="--c:${kc}">`
      + `<line class="bs-limb-aura" x1="500" y1="${A.spineTop}" x2="500" y2="${A.spineBot}" filter="url(#${bloomFilterId})"/>`
      + `<line class="bs-spine-vec" x1="500" y1="${A.spineTop}" x2="500" y2="${A.spineBot}"/>`
      + struts
      + `<path class="${isBio ? "bs-spine-ticks" : "bs-cyb-vertebra"}" d="${segs}"/>`
      + `</g>`;
  }

  // 4) Лёгкие — тонкие полупрозрачные ребристые фильтры внутри 3D-рёбер (или био-бронхи)
  if (O.lungs) {
    const lc = implantCatColor(O.lungs);
    const isBio = O.lungs === "bioimplant";
    const [lx, ly] = A.lungL, [rx, ry] = A.lungR;
    if (isBio) {
      svg += `<g class="bs-aug-lungs is-bio" data-aug-locus="lung" style="--c:${lc}">`
        + `<ellipse class="bs-organ-aura" cx="${lx}" cy="${ly}" rx="34" ry="52" fill="${gradRef(lc)}"/>`
        + `<ellipse class="bs-organ-aura" cx="${rx}" cy="${ry}" rx="34" ry="52" fill="${gradRef(lc)}"/>`
        + `<path class="bs-lung-filigree" d="M500 314 V344 M500 338 L${lx} 356 M500 338 L${rx} 356 M${lx} 356 L${lx - 10} 382 M${rx} 356 L${rx + 10} 382"/>`
        + `<ellipse class="bs-lung-ring" cx="${lx}" cy="${ly}" rx="20" ry="34"/>`
        + `<ellipse class="bs-lung-ring" cx="${rx}" cy="${ry}" rx="20" ry="34"/>`
        + `</g>`;
    } else {
      const chamber = (cx, cy) => `<rect class="bs-cyb-holo-box" x="${cx - 15}" y="${cy - 28}" width="30" height="56" rx="10"/>`
        + `<path class="bs-cyb-wire" d="M${cx - 10} ${cy - 14} H${cx + 10} M${cx - 10} ${cy - 5} H${cx + 10} M${cx - 10} ${cy + 4} H${cx + 10} M${cx - 10} ${cy + 13} H${cx + 10} M${cx} ${cy - 22} V${cy + 22}"/>`;
      svg += `<g class="bs-aug-lungs is-mech" data-aug-locus="lung" style="--c:${lc}">`
        + `<ellipse class="bs-organ-aura" cx="${lx}" cy="${ly}" rx="32" ry="48" fill="${gradRef(lc)}"/>`
        + `<ellipse class="bs-organ-aura" cx="${rx}" cy="${ry}" rx="32" ry="48" fill="${gradRef(lc)}"/>`
        + `<path class="bs-cyb-wire-hi" d="M500 306 V336 M500 332 L${lx} 342 M500 332 L${rx} 342"/>`
        + chamber(lx, ly)
        + chamber(rx, ry)
        + `<circle class="bs-limb-core" cx="500" cy="332" r="2.6"/>`
        + `</g>`;
    }
  }

  // 5) Сердце — ажурная голографическая турбина-реактор внутри грудной клетки (или био-пульс)
  if (O.heart) {
    const hc = implantCatColor(O.heart);
    const isBio = O.heart === "bioimplant";
    const [hx, hy] = A.heart;
    if (isBio) {
      svg += `<g class="bs-aug-heart is-bio" data-aug-locus="heart" style="--c:${hc}">`
        + `<circle class="bs-organ-aura" cx="${hx}" cy="${hy}" r="36" fill="${gradRef(hc)}"/>`
        + `<circle class="bs-heart-pulse" cx="${hx}" cy="${hy}" r="18"/>`
        + `<circle class="bs-heart-ring" cx="${hx}" cy="${hy}" r="10"/>`
        + `<circle class="bs-heart-core" cx="${hx}" cy="${hy}" r="4.2"/>`
        + `</g>`;
    } else {
      const spokes = [0, 60, 120, 180, 240, 300].map(deg => {
        const a = (deg * Math.PI) / 180;
        return `M${f(hx + Math.cos(a) * 5)} ${f(hy + Math.sin(a) * 5)} L${f(hx + Math.cos(a) * 14)} ${f(hy + Math.sin(a) * 14)}`;
      }).join(" ");
      svg += `<g class="bs-aug-heart is-mech" data-aug-locus="heart" style="--c:${hc}">`
        + `<circle class="bs-organ-aura" cx="${hx}" cy="${hy}" r="36" fill="${gradRef(hc)}"/>`
        + `<circle class="bs-heart-pulse" cx="${hx}" cy="${hy}" r="18.5"/>`
        + `<circle class="bs-cyb-holo-box" cx="${hx}" cy="${hy}" r="13.5"/>`
        + `<path class="bs-cyb-wire" d="${spokes} M${hx - 5} ${hy - 14} V${hy - 25} M${hx + 5} ${hy - 14} V${hy - 24} M${hx} ${hy + 14} V${hy + 25}"/>`
        + `<circle class="bs-heart-ring" cx="${hx}" cy="${hy}" r="5.5"/>`
        + `<circle class="bs-heart-core" cx="${hx}" cy="${hy}" r="3.4"/>`
        + `</g>`;
    }
  }

  // 6) Мозг / Кора / МИУ — тонкие нейрошины в своде черепа и миниатюрные височные разъёмы
  if (O.cranial) {
    const cc = implantCatColor(O.cranial);
    const isBio = O.cranial === "bioimplant";
    const [bx, by] = A.brain;
    const circuit = isBio
      ? `<path class="bs-cranial-arc" d="M${bx - 22} ${by + 6} Q${bx} ${by - 18} ${bx + 22} ${by + 6}"/>`
      : `<path class="bs-cyb-wire-hi" d="M${bx - 25} ${by + 7} L${bx - 16} ${by - 8} L${bx} ${by - 14} L${bx + 16} ${by - 8} L${bx + 25} ${by + 7}"/>`
        + `<path class="bs-cyb-wire" d="M${bx - 14} ${by + 1} H${bx + 14} M${bx} ${by - 14} V${by + 1}"/>`
        + `<circle class="bs-limb-ring" cx="${bx - 25}" cy="${by + 7}" r="3.2"/>`
        + `<circle class="bs-limb-ring" cx="${bx + 25}" cy="${by + 7}" r="3.2"/>`;
    svg += `<g class="bs-aug-cranial ${isBio ? "is-bio" : "is-mech"}" data-aug-locus="cranial" style="--c:${cc}">`
      + `<ellipse class="bs-organ-aura" cx="${bx}" cy="${by}" rx="34" ry="22" fill="${gradRef(cc)}"/>`
      + circuit
      + `<circle class="bs-limb-core" cx="${bx}" cy="${by - 6}" r="2.6"/>`
      + `</g>`;
  }

  // 7) Окулярные импланты — тонкая многокольцевая оптика + микро-прицел точно в глазнице
  for (const [k, pt, locusKey, s] of [["eyeL", A.eyeL, "eye:left", -1], ["eyeR", A.eyeR, "eye:right", 1]]) {
    if (!O[k]) continue;
    const ec = implantCatColor(O[k]);
    const isBio = O[k] === "bioimplant";
    const [ex, ey] = pt;
    svg += `<g class="bs-aug-eye ${isBio ? "is-bio" : "is-mech"}" data-aug-locus="${locusKey}" style="--c:${ec}">`
      + `<circle class="bs-organ-aura" cx="${ex}" cy="${ey}" r="18" fill="${gradRef(ec)}"/>`
      + (isBio ? "" : `<circle class="bs-cyb-wire" cx="${ex}" cy="${ey}" r="10.2"/><path class="bs-cyb-wire" d="M${ex + s * 10} ${ey - 2} L${ex + s * 18} ${ey - 3}"/>`)
      + `<circle class="bs-eye-reticle" cx="${ex}" cy="${ey}" r="6.8"/>`
      + `<path class="bs-eye-ticks" d="M${ex - 12} ${ey} h3 M${ex + 9} ${ey} h3 M${ex} ${ey - 12} v3 M${ex} ${ey + 9} v3"/>`
      + `<circle class="bs-eye-core" cx="${ex}" cy="${ey}" r="3.1"/>`
      + `</g>`;
  }

  // 8) Респиратор / Вокс — тонкий полупрозрачный каркас вокс-решётки на нижней челюсти
  if (O.respirator) {
    const rc = implantCatColor(O.respirator);
    const [mx, my] = A.mouth;
    svg += `<g class="bs-aug-resp" data-aug-locus="respirator" style="--c:${rc}">`
      + `<ellipse class="bs-organ-aura" cx="${mx}" cy="${my}" rx="28" ry="16" fill="${gradRef(rc)}"/>`
      + `<path class="bs-cyb-holo-box" d="M${mx - 17} ${my - 4} Q${mx} ${my - 10} ${mx + 17} ${my - 4} L${mx + 13} ${my + 8} Q${mx} ${my + 13} ${mx - 13} ${my + 8} Z"/>`
      + `<circle class="bs-cyb-wire-hi" cx="${mx - 17}" cy="${my + 2}" r="4.2"/>`
      + `<circle class="bs-cyb-wire-hi" cx="${mx + 17}" cy="${my + 2}" r="4.2"/>`
      + `<path class="bs-resp-slits" d="M${mx - 6} ${my - 2} v9 M${mx - 2} ${my - 3} v11 M${mx + 2} ${my - 3} v11 M${mx + 6} ${my - 2} v9"/>`
      + `</g>`;
  }

  return svg;
}
