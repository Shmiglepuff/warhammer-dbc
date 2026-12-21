// module/apps/sector/system3d/rift-ribbon.mjs
// Объёмная 3D-геометрия и шейдеры близкого внутрисистемного Варп-разлома (нарисованная кистью прореха реальности).
// В отличие от далёкой туманности сектора — это 3D-разрыв ткани пространства с вертикальными завесами,
// глубоким параллакс-окном в Имматериум, выжженной зубчатой кромкой и поперечными разрядами варп-молний!

import { sampleRiftSpline } from "../../../constants/star-system-extended.mjs";

function _rng(seed) {
  let s = (Number(seed) >>> 0) || 17;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Добавляет в вершинный массив одну 3D-ленту вдоль кривой (треугольная полоса, развёрнутая в TRIANGLES).
 * Формат вершины: [px, py, pz, u, v, layerId, tx, ty, tz] (stride = 9 floats = 36 bytes).
 */
function pushRibbonStrip(out, spine, { halfWidth, tiltRad = 0, yWaveAmp = 4.5, yOff = 0, layerId = 0, seedPhase = 0 }) {
  const n = spine.length;
  if (n < 2) return;
  const cT = Math.cos(tiltRad);
  const sT = Math.sin(tiltRad);
  // 3-точечное сглаживание нормалей + подавление залома на резких поворотах кривой
  const smN = [];
  for (let i = 0; i < n; i++) {
    const p0 = spine[Math.max(0, i - 1)];
    const p1 = spine[i];
    const p2 = spine[Math.min(n - 1, i + 1)];
    let nx = p0.nx * 0.25 + p1.nx * 0.5 + p2.nx * 0.25;
    let nz = p0.nz * 0.25 + p1.nz * 0.5 + p2.nz * 0.25;
    const nl = Math.hypot(nx, nz) || 1;
    nx /= nl; nz /= nl;
    const dotTurn = Math.max(-1, Math.min(1, p0.tx * p2.tx + p0.tz * p2.tz));
    const curvDamp = 1.0 / (1.0 + Math.max(0, 1.0 - dotTurn) * 3.8);
    smN.push({ nx, nz, curvDamp });
  }
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const sp = spine[i];
    const sn = smN[i];
    const u = sp.u;
    // Плавное сужение к острым концам прорехи + органическая модуляция ширины
    const taper = Math.pow(Math.sin(Math.max(0.001, Math.min(0.999, u)) * Math.PI), 0.42);
    const waveW = 0.86 + 0.14 * Math.sin(u * 19.0 + seedPhase * 2.7);
    const hw = Math.max(4.0, halfWidth * (0.28 + 0.72 * taper) * waveW * (0.55 + 0.45 * sn.curvDamp));
    const yc = yOff + Math.sin(u * Math.PI * 3.0 + seedPhase) * yWaveAmp * taper;
    // Поперечный вектор с учётом 3D-наклона вокруг касательной (tiltRad = 0 → эклиптика; ±58° → вертикальные завесы!)
    const bx = sn.nx * cT;
    const by = sT;
    const bz = sn.nz * cT;
    left.push([sp.x - bx * hw, yc - by * hw, sp.z - bz * hw, u, -1.0, layerId, sp.tx, 0.0, sp.tz]);
    right.push([sp.x + bx * hw, yc + by * hw, sp.z + bz * hw, u, 1.0, layerId, sp.tx, 0.0, sp.tz]);
  }
  for (let i = 0; i < n - 1; i++) {
    const l0 = left[i], r0 = right[i], l1 = left[i + 1], r1 = right[i + 1];
    out.push(...l0, ...r0, ...l1, ...l1, ...r0, ...r1);
  }
}

/**
 * Генерирует единый 3D-меш для нарисованного внутрисистемного Варп-разлома:
 *  • Слой 0 (layerId = 0): основная пространственная прореха в плоскости системы
 *  • Слои 1–2 (layerId = 1): две перекрещивающиеся 3D-завесы реальности (±58° по вертикали — живой объём с любого угла!)
 *  • Слой 3 (layerId = 2): 2–4 острых боковых трещины-ответвления, рвущих пространство в стороны
 */
export function buildRiftRibbonGeometry(pathPts, width = 56, seed = 17) {
  const spine = sampleRiftSpline(pathPts, 84);
  if (spine.length < 2) return { arr: new Float32Array(0), vertexCount: 0, totalArc: 0 };
  const totalArc = spine[spine.length - 1].totalArc || 120;
  const wClamped = Math.max(22, Math.min(160, Number(width) || 56));
  const rnd = _rng(Math.round(seed) * 2654435761 + Math.round(totalArc));
  const seedPhase = rnd() * Math.PI * 2;
  const verts = [];

  // 1. Вертикальные 3D-завесы реальности рисуются ПЕРВЫМИ, чтобы основная прореха и светящаяся кромка красиво сидели поверх
  pushRibbonStrip(verts, spine, {
    halfWidth: wClamped * 0.78,
    tiltRad: 1.02,
    yWaveAmp: 5.5,
    yOff: 1.5,
    layerId: 1.0,
    seedPhase: seedPhase + 0.7
  });
  pushRibbonStrip(verts, spine, {
    halfWidth: wClamped * 0.72,
    tiltRad: -0.96,
    yWaveAmp: 5.0,
    yOff: -1.0,
    layerId: 1.0,
    seedPhase: seedPhase + 2.3
  });

  // 2. Боковые разломы-трещины (2..4 ветви, вырывающиеся из основного шрама)
  const branchCount = totalArc > 360 ? 4 : totalArc > 180 ? 3 : 2;
  for (let bi = 0; bi < branchCount; bi++) {
    const frac = 0.20 + (bi / Math.max(1, branchCount - 1)) * 0.60 + (rnd() - 0.5) * 0.08;
    const idx = Math.max(2, Math.min(spine.length - 3, Math.round(frac * (spine.length - 1))));
    const base = spine[idx];
    const sideSign = bi % 2 === 0 ? 1 : -1;
    const angTurn = sideSign * (0.58 + rnd() * 0.48);
    const cA = Math.cos(angTurn), sA = Math.sin(angTurn);
    const bTx = base.tx * cA - base.tz * sA;
    const bTz = base.tx * sA + base.tz * cA;
    const bLen = Math.min(totalArc * 0.36, wClamped * (1.25 + rnd() * 0.85));
    const bSegs = 8;
    const bSpine = [];
    let cx = base.x, cz = base.z;
    let dtx = bTx, dtz = bTz;
    for (let k = 0; k <= bSegs; k++) {
      const bu = k / bSegs;
      const bnx = -dtz, bnz = dtx;
      bSpine.push({ x: cx, z: cz, tx: dtx, tz: dtz, nx: bnx, nz: bnz, u: bu, arc: bu * bLen, totalArc: bLen });
      const kink = (rnd() - 0.5) * 0.36;
      const ck = Math.cos(kink), sk = Math.sin(kink);
      const ntx = dtx * ck - dtz * sk, ntz = dtx * sk + dtz * ck;
      const nl = Math.hypot(ntx, ntz) || 1;
      dtx = ntx / nl; dtz = ntz / nl;
      cx += dtx * (bLen / bSegs);
      cz += dtz * (bLen / bSegs);
    }
    pushRibbonStrip(verts, bSpine, {
      halfWidth: wClamped * (0.34 + rnd() * 0.14),
      tiltRad: sideSign * (0.28 + rnd() * 0.32),
      yWaveAmp: 3.0,
      yOff: (rnd() - 0.5) * 6.0,
      layerId: 2.0,
      seedPhase: seedPhase + bi * 1.9
    });
  }

  // 3. Главная горизонтальная рана в ткани пространства (максимальная чёткость и параллакс-глубина)
  pushRibbonStrip(verts, spine, {
    halfWidth: wClamped * 1.12,
    tiltRad: 0.06,
    yWaveAmp: 4.5,
    yOff: 0.5,
    layerId: 0.0,
    seedPhase
  });

  return {
    arr: new Float32Array(verts),
    vertexCount: verts.length / 9,
    totalArc
  };
}

export const RIFT_RIBBON_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aUvLayer; // x = u (0..1), y = v (-1..+1), z = layerId (0=main, 1=veil, 2=branch)
layout(location = 2) in vec3 aTangent;

uniform mat4 uViewProj;
uniform float uTime;
uniform float uSeed;

out vec3 vWorldPos;
out vec3 vUvLayer;
out vec3 vTangent;

void main() {
  // Живое неспешное «дыхание» и дрожь ткани пространства вдоль разлома
  float u = aUvLayer.x;
  float v = aUvLayer.y;
  float pulse = sin(u * 14.0 - uTime * 1.35 + uSeed * 0.17) * 1.65 * (1.0 - abs(v) * 0.5);
  vec3 pos = aPos + vec3(0.0, pulse, 0.0);
  vWorldPos = pos;
  vUvLayer = aUvLayer;
  vTangent = normalize(aTangent + vec3(1e-5, 0.0, 0.0));
  gl_Position = uViewProj * vec4(pos, 1.0);
}
`;

export const RIFT_RIBBON_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vUvLayer;
in vec3 vTangent;
out vec4 outColor;

uniform vec3 uCamEye;
uniform float uTime;
uniform float uSeed;
uniform float uArcLen;
uniform float uTier;      // 1..3
uniform float uHighlight; // 0..1
uniform vec3 uAbyssCol;
uniform vec3 uEdgeCol;
uniform vec3 uCoreCol;
uniform vec3 uBoltCol;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float v = 0.0, a = 0.54;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = rot * p * 2.06 + vec2(13.7, 29.3);
    a *= 0.48;
  }
  return v;
}

float ridged2(vec2 p) {
  float v = 0.0, a = 0.56;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(noise2(p) * 2.0 - 1.0);
    v += a * n * n;
    p = rot * p * 2.12 + vec2(7.3, 19.1);
    a *= 0.48;
  }
  return v;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  float u = vUvLayer.x;
  float v = vUvLayer.y;
  float layerId = vUvLayer.z;
  float isMain   = 1.0 - step(0.5, layerId);
  float isVeil   = step(0.5, layerId) * (1.0 - step(1.5, layerId));
  float isBranch = step(1.5, layerId);

  // Мягкое заострение на обоих концах (ветви выходят из центра разлома при u=0 и заостряются к u=1)
  float tipMask = isBranch > 0.5
    ? smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.68, 1.0, u))
    : smoothstep(0.0, 0.09, u) * smoothstep(0.0, 0.09, 1.0 - u);
  if (tipMask < 0.004) discard;

  float segUnits = max(2.2, (isBranch > 0.5 ? uArcLen * 0.28 : uArcLen) / 48.0);
  float uScaled = u * segUnits;
  vec2 seedOff = vec2(fract(uSeed * 0.017) * 31.0, fract(uSeed * 0.029) * 47.0);

  // 1. Рваный зубчатый излом ткани пространства (разрыв стекла/материи, а НЕ гладкая кисть!)
  float jagCoarse = (fbm2(vec2(uScaled * 0.85, 1.7 + layerId * 3.1) + seedOff) - 0.5) * 0.34;
  float jagFine   = (ridged2(vec2(uScaled * 2.35 - uTime * 0.18, 4.2 + layerId * 2.7) + seedOff) - 0.5) * 0.22;
  float centerShift = jagCoarse + jagFine * 0.55;
  float dRaw = v - centerShift;
  float dAbs = abs(dRaw);

  // Ширина самого зияющего разрыва (увеличивается с уровнем силы разлома и сужается на концах)
  float tierBoost = 0.86 + clamp(uTier, 1.0, 3.0) * 0.11;
  float pinch = isBranch > 0.5 ? (1.0 - u * 0.82) : pow(sin(clamp(u, 0.002, 0.998) * 3.14159), 0.56);
  float jaggedW = 0.74 + 0.52 * ridged2(vec2(uScaled * 1.9 + sign(dRaw) * 1.3, uTime * 0.12) + seedOff);
  float slitHalf = mix(0.34, 0.15, isVeil) * (isBranch > 0.5 ? 0.52 : 1.0) * pinch * jaggedW * tierBoost;

  // Огибающая границ ленты, чтобы край полигона НИКОГДА не проступал резким швом
  float quadFade = 1.0 - smoothstep(0.68, 0.98, abs(v));

  // 2. Вектор взгляда в локальной системе разлома → НАСТОЯЩИЙ 3D-ПАРАЛЛАКС внутрь Имматериума!
  vec3 V = normalize(uCamEye - vWorldPos);
  vec3 T = normalize(vTangent);
  vec3 B = normalize(cross(vec3(0.0, 1.0, 0.0), T) + vec3(1e-5, 0.0, 0.0));
  vec2 viewParallax = vec2(dot(V, T), dot(V, B));

  // Три вложенных слоя бездны, сдвигающихся с разной глубиной при вращении камеры
  vec2 baseUv = vec2(uScaled * 1.35, dRaw * 3.2) + seedOff;
  vec2 pDeep1 = baseUv + viewParallax * 0.55 + vec2(-uTime * 0.16, uTime * 0.09);
  vec2 pDeep2 = baseUv * 1.75 + viewParallax * 1.15 + vec2(uTime * 0.11, -uTime * 0.14);
  vec2 pStars = baseUv * 4.40 + viewParallax * 1.85;

  float swirl1 = fbm2(pDeep1 + fbm2(pDeep1 * 1.4) * 1.1);
  float tendril = pow(clamp(ridged2(pDeep2 + swirl1 * 1.25), 0.0, 1.0), 2.1);
  float starCell = hash21(floor(pStars * 3.2));
  vec2 starF = fract(pStars * 3.2) - 0.5;
  float warpStar = step(0.955, starCell) * exp(-dot(starF, starF) * 46.0)
    * (0.55 + 0.45 * sin(uTime * 3.2 + starCell * 62.8));

  // Внутренний провал в Имматериум (глубокий обсидиан с крутящимися эфирными жилами и чужими звёздами)
  float insideAbyss = 1.0 - smoothstep(slitHalf * 0.76, slitHalf * 1.08, dAbs);
  float abyssDepth = 1.0 - smoothstep(slitHalf * 0.12, slitHalf * 1.05, dAbs);
  vec3 abyssCol = uAbyssCol * (0.28 + 0.42 * swirl1) * (1.0 - abyssDepth * 0.55)
    + mix(uEdgeCol * 0.34, uCoreCol * 0.52, tendril) * tendril * (0.24 + 0.58 * (1.0 - abyssDepth * 0.68))
    + uBoltCol * warpStar * 2.15;

  // 3. ВЫЖЖЕННАЯ КРОМКА РЕАЛЬНОСТИ (главная примета разлома ВБЛИЗИ — раскалённая кромка на краю прорехи!)
  float rimDist = abs(dAbs - slitHalf);
  float rimRazor = exp(-pow(rimDist / max(0.024, slitHalf * 0.22), 2.0));
  float rimCorona = exp(-rimDist / max(0.075, slitHalf * 0.62));
  float rimCrackle = 0.65 + 0.65 * ridged2(vec2(uScaled * 4.8 - uTime * 0.85, v * 5.0) + seedOff);
  float rimBurn = rimRazor * rimCrackle;

  // 4. Поперечные дуги варп-молний, перескакивающие ЧЕРЕЗ чёрную пропасть от края до края!
  float boltBand = exp(-pow(dAbs / max(0.06, slitHalf * 1.25), 2.0));
  float boltWave = sin(uScaled * 7.5 + fbm2(vec2(uScaled * 2.6, uTime * 0.65)) * 5.2 - uTime * 2.4);
  float boltArc = pow(clamp(ridged2(vec2(uScaled * 3.4 - uTime * 1.25, dRaw * 5.6 + boltWave * 0.55) + seedOff), 0.0, 1.0), 5.2);
  float boltPulse = smoothstep(0.32, 0.96, sin(uScaled * 2.1 - uTime * 2.8 + uSeed) * 0.5 + 0.5);
  float lightning = boltArc * boltBand * (0.55 + 0.85 * boltPulse) * (0.75 + 0.25 * uTier);

  // 5. Внешняя дымка гравитационного искажения и эфирного марева вокруг прорехи
  float outerHalo = smoothstep(slitHalf * 0.70, slitHalf * 1.15, dAbs) * exp(-max(0.0, dAbs - slitHalf) * 3.6);
  float outerWisp = fbm2(vec2(uScaled * 1.65 - uTime * 0.24, dRaw * 2.6) + seedOff);
  float haloAmt = outerHalo * (0.28 + 0.72 * outerWisp) * (isVeil > 0.5 ? 0.72 : 1.0);

  // Сборка цвета и прозрачности с раздельным весом для горизонтальной раны vs вертикальных завес
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (isVeil > 0.5) {
    // Вертикальные 3D-завесы: полупрозрачные рваные языки эфирного пламени, уходящие вверх и вниз от прорехи!
    float vFlame = pow(clamp(ridged2(vec2(uScaled * 2.2 - uTime * 0.40, dRaw * 3.2 - sign(dRaw) * uTime * 0.50) + seedOff), 0.0, 1.0), 2.0);
    float veilMask = exp(-dAbs * 2.95) * (0.28 + 0.80 * vFlame) * tipMask * quadFade;
    col = mix(uEdgeCol * 0.80, uCoreCol * 1.15, clamp(vFlame * 0.72 + rimRazor * 0.38, 0.0, 1.0))
      + uBoltCol * lightning * 1.35;
    alpha = clamp(veilMask * (0.30 + 0.22 * rimCorona + lightning * 0.42), 0.0, 0.54);
  } else {
    // Основная прореха и боковые трещины: глухая чёрно-фиолетовая пропасть + раскалённая кромка + молнии!
    vec3 rimCol = mix(uEdgeCol * 1.25, uCoreCol * 1.45, clamp(rimRazor * 0.85 + 0.15, 0.0, 1.0));
    col = abyssCol * insideAbyss
      + uEdgeCol * haloAmt * 0.92
      + rimCol * (rimCorona * 0.58 + rimBurn * 1.38)
      + uBoltCol * lightning * 2.15;
    // Внутри самой щели альфа близка к 0.96, чтобы реально «прорезать» пустоту и звёздный фон позади!
    alpha = max(
      insideAbyss * (isBranch > 0.5 ? 0.88 : 0.96),
      clamp(haloAmt * 0.52 + rimCorona * 0.62 + rimBurn * 0.92 + lightning * 0.85, 0.0, 0.96)
    ) * tipMask * quadFade;
  }

  // Деликатная тактическая подсветка при наведении / выборе в редакторе
  if (uHighlight > 0.01) {
    col += uCoreCol * (rimCorona * 0.35 + 0.12) * uHighlight;
    alpha = clamp(alpha + rimCorona * 0.14 * uHighlight * tipMask * quadFade, 0.0, 0.98);
  }

  if (alpha < 0.006) discard;
  outColor = vec4(aces(col), alpha);
}
`;

/** 2D-оверлей предпросмотра кисти Варп-разлома под курсором (без зажатой ЛКМ). */
export function drawRiftCursorPreview(ctx, cam, hoverWorld, brushWidth, tmpPt) {
  const bw = Math.max(22, Math.min(160, Number(brushWidth) || 56));
  const cp = cam.projectWorld(hoverWorld[0], 0, hoverWorld[1], tmpPt);
  if (!cp.visible) return;
  const sr = Math.max(10, bw * 0.55 * cp.scale);
  ctx.save();
  ctx.fillStyle = "rgba(214, 38, 126, 0.14)";
  ctx.strokeStyle = "rgba(255, 118, 196, 0.88)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.arc(cp.x, cp.y, sr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "#fff0fa";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cp.x - 8, cp.y - 3); ctx.lineTo(cp.x - 2, cp.y + 2);
  ctx.lineTo(cp.x + 3, cp.y - 2); ctx.lineTo(cp.x + 8, cp.y + 3);
  ctx.stroke();
  ctx.restore();
}

/** 2D-оверлей живого штриха кисти во время рисования внутрисистемного Варп-разлома. */
export function drawRiftDraftOverlay(ctx, cam, draftPts, { brushWidth = 56, isRedraw = false, fontMono, measureText, tmpPt }) {
  if (!Array.isArray(draftPts) || draftPts.length < 2) return;
  const bw = Math.max(22, Math.min(160, Number(brushWidth) || 56));
  const scrPts = [];
  for (let i = 0; i < draftPts.length; i++) {
    const pt = draftPts[i];
    const sp = cam.projectWorld(pt[0], 1, pt[1], tmpPt);
    if (sp.depth > 10) scrPts.push([sp.x, sp.y, Math.max(8, bw * 0.65 * sp.scale)]);
  }
  if (scrPts.length < 2) return;
  const avgW = scrPts.reduce((a, s) => a + s[2], 0) / scrPts.length;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(scrPts[0][0], scrPts[0][1]);
  for (let i = 1; i < scrPts.length; i++) ctx.lineTo(scrPts[i][0], scrPts[i][1]);
  ctx.strokeStyle = "rgba(218, 34, 124, 0.28)";
  ctx.lineWidth = Math.max(12, avgW * 1.45);
  ctx.stroke();
  ctx.strokeStyle = "rgba(18, 4, 34, 0.72)";
  ctx.lineWidth = Math.max(5, avgW * 0.56);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 168, 224, 0.96)";
  ctx.lineWidth = 2.0;
  ctx.setLineDash([8, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  const last = scrPts[scrPts.length - 1];
  const tag = `${isRedraw ? "ПЕРЕРИСОВКА" : "ВАРП-РАЗЛОМ"} · ШИРИНА ${bw}`;
  ctx.font = `600 9.5px ${fontMono}`;
  const tw = measureText(tag);
  const px0 = Math.round(last[0] + 14), py0 = Math.round(last[1] - 18);
  ctx.fillStyle = "rgba(10, 4, 18, 0.92)";
  ctx.strokeStyle = "rgba(242, 88, 168, 0.88)";
  ctx.lineWidth = 1.1;
  ctx.fillRect(px0, py0, Math.round(tw + 14), 17);
  ctx.strokeRect(px0 + 0.5, py0 + 0.5, Math.round(tw + 13), 16);
  ctx.fillStyle = "#ffd6ee";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(tag, px0 + 7, py0 + 9);
  ctx.restore();
}

/** Контур выделения + распределённые хит-точки вдоль всей кривой нарисованного Варп-разлома. */
export function drawDrawnRiftOverlay(ctx, cam, it, { selB, hovB, hasGl, scaleAtMid, hits, hexToRgba, tmpPt }) {
  const spPts = sampleRiftSpline(it.riftPath, 18);
  if (spPts.length < 2) return;
  if (selB || hovB || !hasGl) {
    ctx.save();
    ctx.beginPath();
    let pen = false;
    for (let k = 0; k < spPts.length; k++) {
      const rp = cam.projectWorld(spPts[k].x, 1, spPts[k].z, tmpPt);
      if (rp.depth <= 10) { pen = false; continue; }
      if (!pen) { ctx.moveTo(rp.x, rp.y); pen = true; } else ctx.lineTo(rp.x, rp.y);
    }
    if (!hasGl) {
      ctx.strokeStyle = hexToRgba(it.riftPalette?.hex || "#e8388a", 0.52);
      ctx.lineWidth = Math.max(6, (it.riftWidth || 56) * scaleAtMid * 0.55);
      ctx.lineCap = "round";
      ctx.stroke();
    }
    if (selB || hovB) {
      ctx.strokeStyle = selB ? "#fff4d2" : hexToRgba(it.riftPalette?.hex || "#f258a8", 0.90);
      ctx.lineWidth = selB ? 1.85 : 1.3;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
    }
    ctx.restore();
  }
  const hitR = Math.max(18, Math.min(46, (it.riftWidth || 56) * scaleAtMid * 0.48));
  for (let k = 0; k < spPts.length; k += 2) {
    const hp = cam.projectWorld(spPts[k].x, 0, spPts[k].z, tmpPt);
    if (hp.visible && hp.depth > 10) {
      hits.push({ kind: "body", id: it.id, name: it.name, sub: it.sub, x: hp.x, y: hp.y, r: hitR });
    }
  }
}

