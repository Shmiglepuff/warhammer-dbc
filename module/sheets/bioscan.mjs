// module/sheets/bioscan.mjs
// ════════════════════════════════════════════════════════════════════════
//  БИО-СКАН (вкладка «ТЕЛО», лист персонажа).
//  Фигура — обработанные PNG (assets/body/scan, генератор make_scan.py):
//  у каждой части тела залитая маска (*-fill) и утолщённый контур (*-line).
//  Части красятся через SVG-маски: плоть — бледный фосфор, аугметика —
//  цвет категории импланта. Поверх — плашки мест попадания (d100,
//  Поглощение, AP) и пронумерованные метки имплантов по местам установки;
//  тот же номер — у группы в подвкладке «Аугметика».
//  Вид как в зеркале: правая сторона тела — справа (как PNG-детали).
//  Механику не трогает — только визуализирует.
// ════════════════════════════════════════════════════════════════════════

import { buildBodyState, implantCatColor } from "../constants/body-map.mjs";
import { HIT_LOCATIONS } from "../constants/combat.mjs";
import { esc } from "../helpers/html.mjs";

const assetUrl = (p) => globalThis.foundry?.utils?.getRoute?.(p) ?? p;
const BODY_ROOT = "systems/warhammer-dbc/assets/body/";
const VB = { x: 0, y: 30, w: 1000, h: 1450 };
const n = (v) => Math.round(v);

const CAT_LABEL = {
  mechanicus: "Механикус", mechEnergy: "Механикус", mechFocus: "Механикус", mechOther: "Механикус",
  mechadendrite: "Механикус", bionic: "Бионика", cybernetic: "Кибернетика", psybernetic: "Псибернетика",
  archeotech: "Археотех", skitarii: "Скитарии", bioimplant: "Биоимплант", necrodermal: "Гробничная"
};

// Опорные точки (assets/body/*/scan/scan.json; холст 1000×1600).
const ANCHORS = {
  male: {
    dir: "scan/", head: [499, 202], body: [499, 519], armL: [155, 675], armR: [843, 675], legL: [332, 1253], legR: [666, 1253], thighL: [369, 1008], thighR: [629, 1008],
    heart: [565, 404], lungs: [445, 470], brain: [499, 145], eyeL: [472, 204], eyeR: [526, 204], mouth: [499, 262],
    shoulderL: [430, 330], shoulderR: [568, 330]
  },
  female: {
    dir: "female/scan/", head: [499, 196], body: [499, 525], armL: [255, 696], armR: [743, 696], legL: [446, 1279], legR: [552, 1279], thighL: [435, 1014], thighR: [563, 1014],
    heart: [550, 388], lungs: [455, 445], brain: [499, 145], eyeL: [473, 200], eyeR: [525, 200], mouth: [499, 256],
    shoulderL: [440, 326], shoulderR: [558, 326]
  }
};

// Часть PNG → регион окраски (buildBodyState) и место попадания.
const PARTS = [
  { file: "left-leg",  region: "legL",  loc: "leftLeg"  },
  { file: "right-leg", region: "legR",  loc: "rightLeg" },
  { file: "left-arm",  region: "armL",  loc: "leftArm"  },
  { file: "right-arm", region: "armR",  loc: "rightArm" },
  { file: "body",      region: "torso", loc: "body"     },
  { file: "head",      region: "head",  loc: "head"     }
];

// Плашки мест попадания (в свободных углах холста) и точка выноски на теле.
const PW = 290, PH = 136;
function plates(A) {
  return [
    { key: "head",     label: "Голова",  hit: "Голова",  x: 10,  y: 60,   at: [A.head[0] - 60, A.head[1] - 10] },
    { key: "body",     label: "Торс",    hit: "Торс",    x: 700, y: 60,   at: [A.body[0] + 120, A.body[1] - 150] },
    { key: "leftArm",  label: "Л. рука", hit: "Л. Рука", x: 10,  y: 240,  at: [A.armL[0] + 80, A.armL[1] - 120] },
    { key: "rightArm", label: "П. рука", hit: "П. Рука", x: 700, y: 240,  at: [A.armR[0] - 80, A.armR[1] - 120] },
    { key: "leftLeg",  label: "Л. нога", hit: "Л. Нога", x: 10,  y: 1260, at: [A.legL[0] - 14, A.legL[1] + 30] },
    { key: "rightLeg", label: "П. нога", hit: "П. Нога", x: 700, y: 1260, at: [A.legR[0] + 14, A.legR[1] + 30] }
  ];
}
const range2 = (v) => String(v === 100 ? "00" : v).padStart(2, "0");

/**
 * @param {object} o
 * @param {string} o.uid        уникальный суффикс id масок (id актора)
 * @param {Array}  o.implants   [{id, name, category, installed, side}] — только установленные
 * @param {object} o.absorption system.absorption (с armorOnly и toughnessBonus)
 * @param {string} o.bodyType   male|female|other
 * @param {boolean} o.mechMark  Кибер-Мантия (водяной знак Механикус)
 * @param {boolean} o.plates    плашки мест попадания (в Хирургеоне — без них)
 * @returns {{svg: string, groups: Array, count: number}}
 */
export function buildBioscan({ uid = "x", implants = [], absorption = {}, bodyType = "male", mechMark = false, plates: showPlates = true } = {}) {
  const A = ANCHORS[bodyType === "female" ? "female" : "male"];
  const imgUrl = (f) => esc(assetUrl(`${BODY_ROOT}${A.dir}${f}.png`));
  const state = buildBodyState(implants);
  const R = state.regions, O = state.overlays;
  const ao = absorption.armorOnly || {};
  const tb = absorption.toughnessBonus ?? 0;
  const safeUid = String(uid || "x").replace(/[^A-Za-z0-9_-]/g, "-");
  const id = (k) => `bs-${safeUid}-${k}`;

  // ── Группы имплантов по месту установки (номер метки = номер группы) ──
  const LOCUS = {
    "cranial":       { label: "Череп",              at: [A.brain[0], 62],         pin: A.brain },
    "eye:left":      { label: "Левый глаз",         at: [A.eyeL[0] - 105, 150],   pin: A.eyeL },
    "eye:right":     { label: "Правый глаз",        at: [A.eyeR[0] + 105, 150],   pin: A.eyeR },
    "respirator":    { label: "Дыхание",            at: [A.mouth[0] - 110, 262],  pin: A.mouth },
    "mechadendrite": { label: "Механодендриты",     at: [A.mouth[0] + 160, 250] },
    "heart":         { label: "Сердце",             at: A.heart },
    "lung":          { label: "Лёгкие",             at: A.lungs },
    "fullbody":      { label: "Всё тело",           at: [A.body[0], A.body[1] - 10] },
    "torso":         { label: "Торс",               at: [A.body[0] - 40, A.body[1] + 110] },
    "other":         { label: "Внутренние системы", at: [A.body[0] + 40, A.body[1] + 110] },
    "skin":          { label: "Кожа",               at: [A.body[0] - 70, A.body[1] + 30] },
    "skeleton":      { label: "Скелет",             at: [A.body[0], A.body[1] + 200] },
    "arm:left":      { label: "Левая рука",         at: A.armL },
    "arm:right":     { label: "Правая рука",        at: A.armR },
    "leg:left":      { label: "Левая нога",         at: A.thighL },
    "leg:right":     { label: "Правая нога",        at: A.thighR }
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
      id: src.id, name: nm.includes(" / ") ? nm.split(" / ").slice(1).join(" / ") : nm, full: nm,
      cat: sl.cat, catLabel: CAT_LABEL[sl.cat] ?? sl.cat, color: implantCatColor(sl.cat)
    });
  });
  const groups = Object.keys(LOCUS).filter(k => byKey.has(k)).map((k, i) => {
    const items = byKey.get(k);
    const cols = new Set(items.map(it => it.color));
    return { n: i + 1, key: k, label: LOCUS[k].label, items, color: cols.size === 1 ? items[0].color : "#ffbf52" };
  });

  // ── SVG ──
  const full = `x="0" y="0" width="1000" height="1600"`;
  const maskDef = (k, files) => `<mask id="${id(k)}" maskUnits="userSpaceOnUse" ${full}>${files.map(f => `<image href="${imgUrl(f)}" ${full}/>`).join("")}</mask>`;
  let defs = `<pattern id="${id("grid")}" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" class="bs-grid-line"/></pattern>`
    + `<pattern id="${id("scan")}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="3" class="bs-scanline"/></pattern>`
    + `<linearGradient id="${id("sweep")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9dffc9" stop-opacity="0"/><stop offset=".85" stop-color="#9dffc9" stop-opacity=".14"/><stop offset="1" stop-color="#dcfff0" stop-opacity=".5"/></linearGradient>`
    + maskDef("sil", PARTS.map(p => `${p.file}-fill`));
  for (const p of PARTS) defs += maskDef(`${p.file}-f`, [`${p.file}-fill`]) + maskDef(`${p.file}-l`, [`${p.file}-line`]);
  for (const o of ["lungs", "heart", "brain"]) defs += maskDef(`${o}-f`, [`${o}-fill`]) + maskDef(`${o}-l`, [`${o}-line`]);

  const cls = ["bs-svg"];
  if (O.armored) cls.push("is-armored");
  let svg = `<svg class="${cls.join(" ")}" viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>`;

  // Фон: сетка, рамка-прицел, ось
  svg += `<rect class="bs-bg" x="${VB.x}" y="${VB.y}" width="${VB.w}" height="${VB.h}" fill="url(#${id("grid")})"/>`;
  svg += `<path class="bs-reticle" d="M330 70V40H370 M630 40H670V70 M670 1440V1470H630 M370 1470H330V1440"/>`;
  svg += `<line class="bs-axis" x1="500" y1="40" x2="500" y2="1470"/>`;
  if (mechMark) svg += `<image class="bs-watermark" href="${esc(assetUrl("systems/warhammer-dbc/assets/mechanicus.png"))}" x="330" y="380" width="340" height="340"/>`;

  // Механодендриты — тонкие сегментные дуги за спиной
  const mechN = Math.min(state.mechadendrites || 0, 4);
  const [sl, sr] = [A.shoulderL, A.shoulderR];
  const MECH = [
    [sr, [sr[0] + 40, sr[1] - 120], [sr[0] + 90, sr[1] - 150], [sr[0] + 130, sr[1] - 110]],
    [sl, [sl[0] - 40, sl[1] - 120], [sl[0] - 90, sl[1] - 150], [sl[0] - 130, sl[1] - 110]],
    [sr, [sr[0] + 60, sr[1] - 60], [sr[0] + 120, sr[1] - 70], [sr[0] + 160, sr[1] - 30]],
    [sl, [sl[0] - 60, sl[1] - 60], [sl[0] - 120, sl[1] - 70], [sl[0] - 160, sl[1] - 30]]
  ];
  if (mechN) {
    svg += `<g class="bs-mech" style="--c:${implantCatColor("mechadendrite")}">`;
    for (let i = 0; i < mechN; i++) {
      const [a, b, c, d] = MECH[i];
      svg += `<path class="bs-mech-arm" d="M${a} C${b} ${c} ${d}"/><circle class="bs-mech-tip" cx="${d[0]}" cy="${d[1]}" r="9"/>`;
    }
    svg += `</g>`;
  }

  // Части тела: заливка + контур (по маскам), цвет — плоть или категория
  const skin = O.skin ? implantCatColor(O.skin) : "";
  svg += `<g class="bs-body${skin ? " has-skin" : ""}"${skin ? ` style="--skin:${skin}"` : ""}>`;
  for (const p of PARTS) {
    const cat = R[p.region], aug = cat && cat !== "flesh";
    svg += `<g class="bs-part${aug ? " is-aug" : ""}" data-loc="${p.loc}"${aug ? ` style="--c:${implantCatColor(cat)}"` : ""}>`
         + `<rect class="bs-fill" ${full} mask="url(#${id(p.file + "-f")})"/>`
         + `<rect class="bs-line" ${full} mask="url(#${id(p.file + "-l")})"/></g>`;
  }
  svg += `<rect class="bs-scanlines" ${full} fill="url(#${id("scan")})" mask="url(#${id("sil")})"/>`;
  svg += `</g>`;

  // Органы (бледные — плоть, цветные — аугметика)
  const organ = (k, cat, extra = "") => {
    const aug = !!cat;
    return `<g class="bs-organ bs-o-${k}${aug ? " is-aug" : ""}${extra}"${aug ? ` style="--c:${implantCatColor(cat)}"` : ""}>`
         + `<rect class="bs-fill" ${full} mask="url(#${id(k + "-f")})"/><rect class="bs-line" ${full} mask="url(#${id(k + "-l")})"/></g>`;
  };
  svg += organ("lungs", O.lungs) + organ("heart", O.heart) + organ("brain", O.cranial);
  if (O.skeleton) svg += `<path class="bs-spine" style="--c:${implantCatColor(O.skeleton)}" d="M500 300V745"/>`;
  for (const [k, pt] of [["eyeL", A.eyeL], ["eyeR", A.eyeR]]) {
    if (!O[k]) continue;
    svg += `<g class="bs-eye" style="--c:${implantCatColor(O[k])}"><circle cx="${pt[0]}" cy="${pt[1]}" r="11"/><circle class="bs-core" cx="${pt[0]}" cy="${pt[1]}" r="4.5"/></g>`;
  }
  if (O.respirator) {
    const [x, y] = A.mouth;
    svg += `<g class="bs-resp" style="--c:${implantCatColor(O.respirator)}"><rect x="${x - 26}" y="${y - 12}" width="52" height="24" rx="6"/><path d="M${x - 13} ${y - 12}v24M${x} ${y - 12}v24M${x + 13} ${y - 12}v24"/></g>`;
  }

  // Плашки мест попадания + выноски
  const hitRange = Object.fromEntries(HIT_LOCATIONS.map(h => [h.label, `${range2(h.min)}–${range2(h.max)}`]));
  for (const p of (showPlates ? plates(A) : [])) {
    const left = p.x < 500;
    const ex = left ? p.x + PW : p.x, ey = p.y + PH / 2;
    const [ax, ay] = p.at;
    const kx = left ? ex + 24 : ex - 24;
    const ap = ao[p.key] ?? 0, abs = absorption[p.key] ?? 0;
    const tip = `<b>${p.label}</b> · d100 ${hitRange[p.hit] ?? ""}<br>Броня ${ap} AP + T.b ${tb} = <b>Поглощение ${abs}</b><br><small>Пробитие снижает только AP брони</small>`;
    svg += `<g class="bs-plate" data-loc="${p.key}" data-tooltip="${esc(tip)}">`
         + `<polyline class="bs-leader" points="${ex},${ey} ${kx},${ey} ${n(ax)},${n(ay)}"/><circle class="bs-leader-dot" cx="${n(ax)}" cy="${n(ay)}" r="7"/>`
         + `<rect class="bs-pl-box" x="${p.x}" y="${p.y}" width="${PW}" height="${PH}" rx="6"/>`
         + `<path class="bs-pl-tick" d="M${p.x} ${p.y + 26}V${p.y}H${p.x + 26} M${p.x + PW - 26} ${p.y + PH}H${p.x + PW}V${p.y + PH - 26}"/>`
         + `<text class="bs-pl-name" x="${p.x + 18}" y="${p.y + 38}">${p.label.toUpperCase()}</text>`
         + `<text class="bs-pl-range" x="${p.x + PW - 16}" y="${p.y + 38}" text-anchor="end">${hitRange[p.hit] ?? ""}</text>`
         + `<text class="bs-pl-abs" x="${p.x + 18}" y="${p.y + 116}">${abs}</text>`
         + `<text class="bs-pl-ap" x="${p.x + PW - 16}" y="${p.y + 114}" text-anchor="end">AP ${ap}</text>`
         + `</g>`;
  }

  // Метки имплантов (номер группы)
  for (const g of groups) {
    const L = LOCUS[g.key];
    const [x, y] = L.at;
    const hex = [0, 60, 120, 180, 240, 300].map(a => { const r = (a + 30) * Math.PI / 180; return `${n(x + Math.cos(r) * 26)},${n(y + Math.sin(r) * 26)}`; }).join(" ");
    const tip = `<b>${esc(g.label)}</b><br>${g.items.map(it => `<span style='color:${it.color}'>■</span> ${esc(it.name)}`).join("<br>")}`;
    svg += `<g class="bs-mark" data-n="${g.n}" data-locus="${g.key}" style="--c:${g.color}" data-tooltip="${esc(tip)}">`
         + (L.pin ? `<line class="bs-pin" x1="${n(x)}" y1="${n(y)}" x2="${L.pin[0]}" y2="${L.pin[1]}"/><circle class="bs-pin-dot" cx="${L.pin[0]}" cy="${L.pin[1]}" r="5"/>` : "")
         + `<polygon points="${hex}"/><text x="${n(x)}" y="${n(y + 10)}" text-anchor="middle">${g.n}</text></g>`;
  }

  // Развёртка сканера
  svg += `<g class="bs-sweep"><rect x="300" y="-170" width="400" height="200" fill="url(#${id("sweep")})"/></g>`;
  svg += `</svg>`;

  return { svg, groups, count: implants.length };
}
