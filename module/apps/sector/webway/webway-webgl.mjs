// module/apps/sector/webway/webway-webgl.mjs
// 60 FPS 3D WebGL2-рендерер «Золотисто-белой Паутины Древних» (архитектура аналогична map-webgl.mjs сектора):
//  1) Объёмный золотисто-слоновый эфир Призрачной Кости + 3D-перспективная астролябия + до 24 GPU-зон (FBM/вихри/трещины/туманности/чёрный камень).
//  2) 3D-дуги коридоров Безье (узкие / средние / гигантские титановые магистрали, нарушенные с Simplex-тремором, скрытые высокие Нексус-арки).
//  3) Литые освещённые 3D-монументы всех 11 типов узлов + вертикальные золотые оси к плоскости y=0 + Френель-сияние.
//  4) 3D-облако парящей золотой пыльцы Призрачной Кости для объёмного параллакса.

import { CORRIDOR_WIDTHS } from "./webway-catalog.mjs";
import { buildWebwayMonumentMeshes, webwaySphereRadius, nodeWorldY, nodeWorldScale, zoneWorldY } from "./webway-meshes-gl.mjs";
import { GlbMeshRenderer } from "../glb-mesh-gl.mjs";

const _wwRoute = p => globalThis.foundry?.utils?.getRoute?.(p) ?? `/${String(p || "").replace(/^\/+/, "")}`;

/** Карта типов узлов и фракционных монументов Паутины → 3D PBR GLB-модели Meshy 7.1 + Blender 5.3 (hero + LOD). */
export const WEBWAY_GLB_FILES = Object.freeze({
  nexus:         "webway-nexus.glb",
  webwayGate:    "webway-gate.glb",
  warpRift:      "webway-warp-rift.glb",
  dolmenGate:    "webway-dolmen.glb",
  city:          "webway-city.glb",
  hub:           "webway-hub.glb",
  terminal:      "webway-terminal.glb",
  pocket:        "webway-pocket.glb",
  special:       "webway-special.glb",
  deadEnd:       "webway-dead-end.glb",
  junction:      "webway-junction.glb",
  drukhariSpire: "webway-drukhari-spire.glb",
  daemonBastion: "webway-daemon-bastion.glb",
  necronPylon:   "webway-necron-pylon.glb",
  ilmaeaCage:    "webway-ilmaea-cage.glb",
  chasmIsland:   "webway-chasm-island.glb",
  tunnelRib:     "webway-tunnel-rib.glb",
  sealWard:      "webway-seal-ward.glb",
  astrolabeRing: "webway-astrolabe-ring.glb"
});

const WEBWAY_GLB_SCALE_MULT = Object.freeze({
  nexus:         1.56,
  city:          1.52,
  special:       1.54,
  hub:           1.46,
  pocket:        1.58,
  webwayGate:    1.68,
  dolmenGate:    1.68,
  warpRift:      1.64,
  terminal:      1.62,
  deadEnd:       1.54,
  junction:      1.42,
  drukhariSpire: 1.66,
  daemonBastion: 1.62,
  necronPylon:   1.64
});

/**
 * Выбор 3D GLB-ключа монумента с учётом фракции владельца и строгого анти-спойлера тумана войны.
 * Замаскированный тупик (`_maskedDeadEnd`) никогда не раскрывает реальный монумент или владельца.
 */
export function resolveNodeGlbKey(node) {
  if (!node || node._maskedDeadEnd) return "";
  const isDomain = node.kind === "city" || node.kind === "hub" || node.kind === "special";
  if (isDomain) {
    if (node.owner === "drukhari") return "drukhariSpire";
    if (node.owner === "daemons") return "daemonBastion";
    if (node.owner === "necrons") return "necronPylon";
  }
  return WEBWAY_GLB_FILES[node.kind] ? node.kind : "";
}

export function webwayGlbUrl(kind, { lod = false } = {}) {
  const file = WEBWAY_GLB_FILES[kind];
  if (!file) return "";
  return _wwRoute(`systems/warhammer-dbc/assets/sector/models/webway/${lod ? "lod/" : ""}${file}`);
}

/** 3D-архитектура горизонта Паутины (Meshy 7 PBR, далёкое кольцо шпилей и виадуков в золотом тумане). */
export const WEBWAY_HORIZON_GLB_FILES = Object.freeze({
  citadel: "webway-horizon-citadel.glb",
  viaduct: "webway-horizon-viaduct.glb",
  vault:   "webway-horizon-vault.glb"
});

export function webwayHorizonGlbUrl(kind, { lod = true } = {}) {
  const file = WEBWAY_HORIZON_GLB_FILES[kind];
  if (!file) return "";
  return _wwRoute(`systems/warhammer-dbc/assets/sector/models/webway/${lod ? "lod/" : ""}${file}`);
}

export function webwaySkyPanoramaUrl() {
  return _wwRoute("systems/warhammer-dbc/assets/sector/webway/ww-sky-panorama.webp");
}

/** Сборка 4×4 column-major матрицы модели (перенос + поворот вокруг Y + масштаб). */
function composeModelMat4(tx, ty, tz, rotY, scale, out) {
  const c = Math.cos(rotY) * scale;
  const s = Math.sin(rotY) * scale;
  out[0] = c;   out[4] = 0;     out[8]  = s;   out[12] = tx;
  out[1] = 0;   out[5] = scale; out[9]  = 0;   out[13] = ty;
  out[2] = -s;  out[6] = 0;     out[10] = c;   out[14] = tz;
  out[3] = 0;   out[7] = 0;     out[11] = 0;   out[15] = 1;
  return out;
}

/** Сборка 4×4 матрицы с произвольными углами наклона (rotY → tiltX → tiltZ, строго det = +scale^3). */
function composeTiltedMat4(tx, ty, tz, rotY, tiltX, tiltZ, scale, out) {
  const cy = Math.cos(rotY), sy = Math.sin(rotY);
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
  const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
  // R = Ry * Rx * Rz (column-major)
  const r00 = cy * cz + sy * sx * sz;
  const r10 = cx * sz;
  const r20 = -sy * cz + cy * sx * sz;

  const r01 = -cy * sz + sy * sx * cz;
  const r11 = cx * cz;
  const r21 = sy * sz + cy * sx * cz;

  const r02 = sy * cx;
  const r12 = -sx;
  const r22 = cy * cx;

  out[0] = r00 * scale; out[4] = r01 * scale; out[8]  = r02 * scale; out[12] = tx;
  out[1] = r10 * scale; out[5] = r11 * scale; out[9]  = r12 * scale; out[13] = ty;
  out[2] = r20 * scale; out[6] = r21 * scale; out[10] = r22 * scale; out[14] = tz;
  out[3] = 0;           out[7] = 0;           out[11] = 0;           out[15] = 1;
  return out;
}

/** Сборка 4×4 матрицы из правого ортонормированного базиса (N, B, T) для 3D-рёбер и печатей вдоль трубы Безье. */
function composeBasisMat4(px, py, pz, nx, ny, nz, bx, by, bz, tx, ty, tz, scale, out) {
  out[0] = nx * scale; out[4] = bx * scale; out[8]  = tx * scale; out[12] = px;
  out[1] = ny * scale; out[5] = by * scale; out[9]  = ty * scale; out[13] = py;
  out[2] = nz * scale; out[6] = bz * scale; out[10] = tz * scale; out[14] = pz;
  out[3] = 0;          out[7] = 0;          out[11] = 0;          out[15] = 1;
  return out;
}

const MAX_WW_ZONES = 24;

const ZONE_KIND_ID = {
  stable: 1,
  breached: 2,
  warpTear: 3,
  webwayNebula: 4,
  labyrinthField: 5,
  necronNull: 6
};

/** Коды фракционных аур доменов Паутины (для шейдеров 3D-кругов и феноменов). */
export const WEBWAY_FACTION_AURA_ID = Object.freeze({
  none:       0,
  drukhari:   1,
  daemons:    2,
  necrons:    3,
  harlequins: 4,
  aeldari:    5,
  imperium:   6,
  ruined:     7,
  abandoned:  8
});

/**
 * Определить фракционную 3D-ауру узла с соблюдением анти-спойлера тумана войны.
 * Замаскированный тупик (`_maskedDeadEnd`) никогда не раскрывает владельца.
 */
export function nodeFactionAuraId(node) {
  if (!node || node._maskedDeadEnd) return 0;
  if (node.owner && WEBWAY_FACTION_AURA_ID[node.owner] != null) {
    return WEBWAY_FACTION_AURA_ID[node.owner];
  }
  if (node.kind === "dolmenGate") return WEBWAY_FACTION_AURA_ID.necrons;
  if (node.kind === "warpRift") return WEBWAY_FACTION_AURA_ID.daemons;
  return 0;
}

const FACTION_ATMO_RGB = Object.freeze({
  1: new Float32Array([0.58, 0.24, 0.86]), // drukhari — тёмно-ядовитая аметист-аура
  2: new Float32Array([0.96, 0.18, 0.36]), // daemons — багровый Имматериум
  3: new Float32Array([0.18, 0.92, 0.56]), // necrons — изумруд Чёрного Камня
  4: new Float32Array([0.66, 0.92, 0.98]), // harlequins — призматическая вуаль Цегораха
  5: new Float32Array([0.34, 0.88, 0.94]), // aeldari — сияние Камней Душ
  6: new Float32Array([0.92, 0.72, 0.36]), // imperium — латунный ауспекс
  7: new Float32Array([0.74, 0.42, 0.30]), // ruined — тлеющая бронза
  8: new Float32Array([0.84, 0.76, 0.58])  // abandoned — античная кость
});

const ZONE_CAM_ATMO_RGB = Object.freeze({
  stable:         [1.00, 0.94, 0.72, 0.14],
  breached:       [0.86, 0.24, 0.42, 0.24],
  warpTear:       [0.58, 0.18, 0.76, 0.34],
  webwayNebula:   [0.44, 0.88, 0.92, 0.24],
  labyrinthField: [0.96, 0.76, 0.30, 0.20],
  necronNull:     [0.14, 0.68, 0.46, 0.30]
});

// ── Шейдер 1: Золотисто-белый эфир Паутины + плоскость астролябии + 24 GPU-зоны ──
const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const WEBWAY_BG_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec3 uCamEye;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uAspect;
uniform float uTanHalfY;
uniform vec2 uHalfSize;
uniform float uTime;
uniform vec4 uCamAtmo; // rgb = локальный оттенок Завесы под камерой, a = сила
uniform sampler2D uSkyTex;
uniform int uHasSkyTex;
uniform float uShowStrata;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.54;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.06 + vec2(17.1, 31.7);
    a *= 0.49;
  }
  return v;
}

float ridgeFbm(vec2 p) {
  float v = 0.0, a = 0.58;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    v += a * n * n;
    p = rot * p * 2.14 + vec2(9.3, 21.7);
    a *= 0.48;
  }
  return v;
}

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

// ── Живой закручивающийся вихрь Паутины Древних (золото, охра, сепия, рёбра Призрачной Кости) ──
vec3 evalWebwayVortex(vec2 p, float t, float detailGain) {
  // Органическое смещение координат (мягкое дыхание тоннелей)
  vec2 warp = vec2(
    fbm(p * 1.45 + vec2(t * 0.032, -t * 0.024)),
    fbm(p * 1.45 + vec2(-t * 0.028 + 5.2, t * 0.021 + 3.7))
  ) - 0.5;
  vec2 q = p + warp * 0.28;

  // Сдвинутый центр вихря (как на классических иллюстрациях Паутины)
  vec2 vc = q - vec2(0.06, -0.08);
  float r = length(vc);
  float a = atan(vc.y, vc.x);

  // Логарифмическая спираль тоннеля с непрерывным плавным вращением
  float logR = log(r + 0.09);
  float spiralPhase = a + logR * 3.15 - t * 0.18;
  float arm1 = 0.5 + 0.5 * cos(spiralPhase);
  float arm2 = 0.5 + 0.5 * cos(spiralPhase * 2.0 - 1.35 + warp.x * 1.6);

  // Характерная ребристая структура психокостяных сводов вдоль рукавов вихря
  float ribFreq = sin(logR * 28.0 + a * 4.0 - t * 0.72 + warp.y * 2.4);
  float ribs = pow(clamp(0.5 + 0.5 * ribFreq, 0.0, 1.0), 2.1) * smoothstep(0.14, 0.78, arm1) * exp(-r * 0.82);

  // Вторичный облачный рельеф в спиральных координатах
  vec2 spUv = vec2(cos(spiralPhase) * r, sin(spiralPhase) * r) * 2.4;
  float cloud = fbm(spUv + vec2(t * 0.045, -t * 0.03));
  float veins = ridgeFbm(spUv * 1.65 - vec2(t * 0.035, t * 0.025));

  // Глубокое бархатное жерло вихря (тёплая античная сепия-умбра, не чёрный)
  float throat = exp(-r * r * 3.4);
  float midRing = exp(-pow((r - 0.58) * 1.55, 2.0));
  float outerLobe = exp(-pow((r - 0.96 - 0.14 * sin(a * 2.0 - 0.4 - t * 0.12)) * 2.4, 2.0));

  // Каноническая палитра арта Паутины (сепия-умбра в глубине, жжёная охра/терракота, золото и шартрез-слоновая кость)
  vec3 cSepiaDeep  = vec3(0.17, 0.12, 0.07);
  vec3 cUmber      = vec3(0.36, 0.23, 0.11);
  vec3 cSienna     = vec3(0.62, 0.34, 0.14);
  vec3 cOchre      = vec3(0.74, 0.50, 0.18);
  vec3 cAmberGold  = vec3(0.87, 0.74, 0.30);
  vec3 cChartreuse = vec3(0.84, 0.86, 0.40);
  vec3 cIvoryMist  = vec3(0.96, 0.92, 0.79);

  float warmSide = smoothstep(-0.2, 0.9, -p.x * 0.65 - p.y * 0.55);
  vec3 col = mix(cUmber, mix(cOchre, cSienna, warmSide * 0.65), clamp(cloud * 0.95 + arm2 * 0.35, 0.0, 1.0));
  // Закручивающиеся светящиеся рукава и тёплое янтарно-золотое сияние
  col = mix(col, cAmberGold, clamp(arm1 * 0.58 * midRing + veins * 0.30, 0.0, 1.0));
  // Яркая золотисто-шартрезная дуга справа-сверху и перламутровый раструб слева-снизу (как на референсе)
  float rightCrescent = outerLobe * (0.45 + 0.55 * smoothstep(-0.25, 0.85, cos(a - 0.55)));
  col = mix(col, cChartreuse, clamp(rightCrescent * 0.68, 0.0, 0.76));
  // Мягкий слоново-золотой свет у нижнего и внешнего края
  col = mix(col, cIvoryMist, clamp(pow(outerLobe, 1.55) * 0.50 + smoothstep(0.45, 1.12, p.y + 0.30) * 0.28, 0.0, 0.66));
  // Погружение центра в таинственную бархатную сепию с прорезающими рёбрами Призрачной Кости
  col = mix(col, cSepiaDeep, clamp(throat * (0.86 - arm1 * 0.22), 0.0, 0.88));
  // Органические светящиеся рёбра тоннеля
  col += mix(cAmberGold, cIvoryMist, 0.58) * ribs * (0.34 * detailGain);
  // Живые перетекающие золотые световые нити вдоль спирали
  float filament = exp(-abs(fract(spiralPhase / 6.28318 + 0.5) - 0.5) * 26.0) * smoothstep(0.12, 0.48, r) * exp(-r * 0.72);
  col += cIvoryMist * filament * (0.38 * detailGain);

  // Тонкие гравированные астролябические дуги (как чертёжные окружности в тумане)
  float arcCoord = length(p - vec2(0.45, -0.35)) * 7.5;
  float arcLine = exp(-abs(fract(arcCoord) - 0.5) * 75.0) * 0.16 * detailGain;
  float hScan = exp(-abs(p.y + 0.06) * 95.0) * 0.12 * detailGain;
  col += cIvoryMist * (arcLine + hScan);

  return col;
}

// ── Глубинные перевёрнутые арки и тени древних сводов в бездне под полом Паутины ──
float evalAbyssInvertedSpires(vec2 p, float t) {
  // Свободные от регулярной сетки переплетающиеся тени глубинных мега-туннелей (реальный 3D-параллакс при вращении)
  vec2 q = p * 0.00145;
  vec2 warp = vec2(
    fbm(q * 1.4 + vec2(t * 0.015, -t * 0.012)),
    fbm(q * 1.4 + vec2(-t * 0.013 + 4.1, t * 0.016 + 2.3))
  ) - 0.5;
  vec2 w = q + warp * 0.48;
  float r = length(w);
  float a = atan(w.y, w.x);
  // Далёкие спиральные своды и перевёрнутые ребристые арки в глубине под сеткой
  float arch1 = exp(-abs(sin(a * 3.0 + log(r + 0.18) * 3.6 - t * 0.05)) * 6.5);
  float rib = 0.5 + 0.5 * sin(r * 26.0 - a * 2.0 + t * 0.25);
  float vault = arch1 * (0.45 + 0.55 * rib) * smoothstep(0.12, 0.55, r);
  return clamp(vault * 0.72, 0.0, 1.0);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfY) + uCamUp * (ndc.y * uTanHalfY));
  vec3 ro = uCamEye;

  // ── 1. Святилище Искусственного Мира Аэльдари: глубокий сумеречно-изумрудный свод + тёплое золотое сияние пьедестала снизу ──
  float angSky = atan(rd.z, rd.x);
  float elev = atan(rd.y, max(0.001, length(rd.xz)));

  // Глубокая благородная сумеречно-лазурная палитра святилища (на ней золото, бирюза и фиолет Паутины сияют как драгоценности!)
  vec2 spP = vec2(sin(angSky) * 0.85 + cos(angSky) * 0.28, clamp(elev * 1.45, -1.35, 1.35));
  vec3 abyssVortex = evalWebwayVortex(spP, uTime, 0.55);
  float downDepth = smoothstep(0.10, -0.88, elev);
  vec2 warpSwirlUv = vec2(rd.x, rd.z) * (2.4 / max(0.35, abs(rd.y) + 0.35));
  float deepMist = fbm(warpSwirlUv * 1.15 + vec2(uTime * 0.022, -uTime * 0.016));
  float deepVeins = ridgeFbm(warpSwirlUv * 1.80 - vec2(uTime * 0.018, uTime * 0.024));

  vec3 sanctumDark  = vec3(0.016, 0.028, 0.052);
  vec3 sanctumMid   = vec3(0.042, 0.072, 0.105);
  vec3 sanctumWarm  = vec3(0.14, 0.11, 0.07);
  vec3 col = mix(sanctumMid, sanctumDark, clamp(abs(elev) * 1.15, 0.0, 0.94));
  // Деликатные потоки эфира в глубине купола святилища
  col += abyssVortex * vec3(0.10, 0.10, 0.08) * (0.50 - downDepth * 0.22);
  col += vec3(0.03, 0.10, 0.13) * deepMist * 0.48;
  col += vec3(0.20, 0.14, 0.06) * pow(deepVeins, 2.4) * (0.24 + downDepth * 0.20);

  // Тёплое золотистое сияние проекционного алтаря снизу (под голографической сферой Паутины) + чистый звёздный сумрак святилища
  float sphereR = max(uHalfSize.x, uHalfSize.y) * 1.12;
  if (rd.y < -0.02) {
    float plinthY = -sphereR * 1.18;
    float tPlinth = (plinthY - ro.y) / rd.y;
    float maxR = sphereR * 7.5;
    if (tPlinth > 20.0 && tPlinth < maxR) {
      vec2 plinthXZ = (ro + rd * tPlinth).xz;
      float pr = length(plinthXZ) / max(400.0, sphereR);
      float plinthGlow = exp(-pr * pr * 2.2) * smoothstep(0.02, 0.20, -rd.y);
      float plinthRing = exp(-abs(pr - 0.62) * 24.0) * smoothstep(0.02, 0.20, -rd.y);
      col += vec3(0.46, 0.33, 0.12) * plinthGlow * 0.62;
      col += vec3(0.75, 0.58, 0.24) * plinthRing * 0.30;
    }
  }

  // Тончайший астральный звёздный купол вокруг голографической сферы (без посторонних башен и руин)
  vec2 starUv = vec2(angSky * 6.5, elev * 10.5);
  vec2 sCell = floor(starUv * 7.0);
  float sHash = hash21(sCell);
  if (sHash > 0.962) {
    vec2 sf = fract(starUv * 7.0) - 0.5;
    float sp = exp(-dot(sf, sf) * 62.0) * (0.55 + 0.45 * sin(uTime * 1.1 + sHash * 90.0));
    col += mix(vec3(0.55, 0.86, 0.98), vec3(1.00, 0.90, 0.65), fract(sHash * 17.3)) * sp * 0.38;
  }

  // ── 2. Три прозрачные координатные плоскости эшелонирования внутри сферы: Верх (+0.52R), Экватор (0), Глубь (-0.52R) ──
  if (uShowStrata > 0.5 && abs(rd.y) > 0.015) {
    float maxRange = sphereR * 8.5;
    float grazing = smoothstep(0.03, 0.20, abs(rd.y));

    // Центральный эшелон y = 0: экваториальная золотая астролябия сферы
    float t0 = -ro.y / rd.y;
    if (t0 > 8.0 && t0 < maxRange) {
      vec2 xz = (ro + rd * t0).xz;
      float distNorm = length(xz) / max(400.0, sphereR);
      float distFade = (1.0 - smoothstep(0.92, 1.04, distNorm)) * grazing;
      if (distFade > 0.005) {
        float r = length(xz);
        float ringCoord = r / (sphereR * 0.25);
        float ringDist = abs(fract(ringCoord + 0.5) - 0.5);
        float ringW = max(0.005, fwidth(ringCoord) * 1.25);
        float ringLine = (1.0 - smoothstep(0.0, ringW, ringDist)) * 0.24;
        float spokeA = atan(xz.y, xz.x) / (3.14159265 / 6.0);
        float spokeDist = abs(fract(spokeA + 0.5) - 0.5);
        float spokeW = max(0.005, fwidth(spokeA) * 1.25);
        float spokeLine = (1.0 - smoothstep(0.0, spokeW, spokeDist)) * 0.14 * smoothstep(0.12, 0.26, distNorm);
        float outerCircle = exp(-abs(distNorm - 0.98) * 42.0) * 0.36;
        float lineMask = clamp(ringLine + spokeLine + outerCircle, 0.0, 0.46) * distFade;
        col += vec3(0.96, 0.80, 0.40) * lineMask * 0.52;
      }
    }

    // Верхний эшелон y = +0.52*R: северное полушарие (лазурные концентрические орбиты внутри сечения сферы R*0.85)
    float yUp = sphereR * 0.52;
    float tUp = (yUp - ro.y) / rd.y;
    if (tUp > 8.0 && tUp < maxRange) {
      vec2 xz = (ro + rd * tUp).xz;
      float distNorm = length(xz) / max(320.0, sphereR * 0.85);
      float distFade = (1.0 - smoothstep(0.90, 1.03, distNorm)) * grazing;
      if (distFade > 0.005) {
        float r = length(xz);
        float ringCoord = r / (sphereR * 0.28);
        float ringDist = abs(fract(ringCoord + 0.5) - 0.5);
        float ringW = max(0.006, fwidth(ringCoord) * 1.3);
        float ringLine = (1.0 - smoothstep(0.0, ringW, ringDist)) * 0.18;
        float outerC = exp(-abs(distNorm - 0.96) * 38.0) * 0.28;
        col += vec3(0.36, 0.86, 0.94) * clamp(ringLine + outerC, 0.0, 0.34) * distFade * 0.48;
      }
    }

    // Нижний эшелон y = -0.52*R: южное полушарие и глубины (аметистовые контуры внутри сечения сферы R*0.85)
    float yDn = -sphereR * 0.52;
    float tDn = (yDn - ro.y) / rd.y;
    if (tDn > 8.0 && tDn < maxRange) {
      vec2 xz = (ro + rd * tDn).xz;
      float distNorm = length(xz) / max(320.0, sphereR * 0.85);
      float distFade = (1.0 - smoothstep(0.90, 1.03, distNorm)) * grazing;
      if (distFade > 0.005) {
        float r = length(xz);
        float ringCoord = r / (sphereR * 0.28);
        float ringDist = abs(fract(ringCoord + 0.5) - 0.5);
        float ringW = max(0.006, fwidth(ringCoord) * 1.3);
        float ringLine = (1.0 - smoothstep(0.0, ringW, ringDist)) * 0.16;
        float outerC = exp(-abs(distNorm - 0.96) * 38.0) * 0.26;
        col += vec3(0.64, 0.30, 0.88) * clamp(ringLine + outerC, 0.0, 0.32) * distFade * 0.46;
      }
    }
  }

  // Благородная виньетка святилища + локальная реакция на зону Завесы
  float vig = smoothstep(0.55, 1.48, length(ndc));
  col = mix(col, col * vec3(0.56, 0.62, 0.66), vig * 0.55);
  if (uCamAtmo.a > 0.005) {
    float atmoMix = clamp(uCamAtmo.a * (0.20 + vig * 0.75), 0.0, 0.44);
    col = mix(col, col * mix(vec3(0.70), uCamAtmo.rgb, 0.72) + uCamAtmo.rgb * 0.08, atmoMix);
  }
  outColor = vec4(col, 1.0);
}
`;

// ── Шейдер 2: ИСТИННЫЕ 3D-ЦИЛИНДРИЧЕСКИЕ РЕБРИСТЫЕ ТУННЕЛИ ПРИЗРАЧНОЙ КОСТИ (артерии, капилляры, фоновые мега-артерии) ──
const CORRIDOR_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;       // x = u (0..1 вдоль трубы), y = theta (0..1 по окружности)
layout(location = 3) in vec4 aMeta;     // x = worldLen, y = mode (0=stable,1=breached,2=sealed,3=nexus,4=path,5=intel,6=bgGhost), z = phase, w = widthRank
layout(location = 4) in float aBoost;

uniform mat4 uViewProj;
uniform float uTime;
uniform float uDistScale;

out vec3 vWorldPos;
out vec3 vNorm;
out vec2 vUv;
out vec4 vMeta;
out float vBoost;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float snoise1(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(hash12(vec2(i, 1.7)), hash12(vec2(i + 1.0, 1.7)), u) * 2.0 - 1.0;
}

void main() {
  vUv = aUv;
  vMeta = aMeta;
  vBoost = aBoost;

  vec3 pos = aPos;
  vec3 norm = normalize(aNorm);
  float mode = aMeta.y;
  float phase = aMeta.z;

  float wRank = aMeta.w;
  // Мягкое адаптивное утолщение артерий при сильном отдалении, чтобы на общем плане сферы нити сияли сочно и читаемо
  if (uDistScale > 0.01) {
    float tierMul = mode > 6.5 ? 0.20 : (mode > 2.5 && mode < 3.5 ? 0.18 : (wRank > 2.5 ? 0.72 : (wRank > 1.5 ? 0.44 : 0.30)));
    pos += norm * (uDistScale * tierMul);
  }
  // Едва заметное органичное дыхание нарушенных туннелей (БЕЗ сплющивания и скручивания геометрии!)
  if (abs(mode - 1.0) < 0.25) {
    float env = sin(aUv.x * 3.14159265);
    float breathe = sin(aUv.x * 12.0 - uTime * 1.6 + phase * 15.0) * 0.42;
    pos += norm * (breathe * env);
  } else if (aBoost > 0.01) {
    pos += norm * (aBoost * 1.4);
  }

  vWorldPos = pos;
  vNorm = norm;
  gl_Position = uViewProj * vec4(pos, 1.0);
}
`;

const CORRIDOR_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNorm;
in vec2 vUv;
in vec4 vMeta;
in float vBoost;
uniform vec3 uCamEye;
uniform float uTime;
out vec4 outColor;

float tHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float tNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
    mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float tFbm(vec2 p) {
  float v = 0.0, a = 0.55;
  mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * tNoise(p);
    p = r * p * 2.08 + vec2(11.3, 27.1);
    a *= 0.48;
  }
  return v;
}

void main() {
  float u = vUv.x;
  float th = vUv.y;
  float worldLen = max(90.0, vMeta.x);
  float mode = vMeta.y;
  float phase = vMeta.z;
  float wRank = vMeta.w;

  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  vec3 L1 = normalize(vec3(0.48, 0.84, 0.36));
  vec3 L2 = normalize(vec3(-0.62, 0.28, -0.54));
  float NdotV = max(0.0, dot(N, V));
  float NdotL1 = max(0.0, dot(N, L1));
  float NdotL2 = max(0.0, dot(N, L2));
  vec3 H = normalize(L1 + V);
  float spec = pow(max(0.0, dot(N, H)), 26.0);
  float fres = pow(1.0 - NdotV, 2.3);
  float hemi = 0.5 + 0.5 * N.y;

  // Два мягких встречных потока энергии душ вдоль галереи Паутины
  float pPos1 = fract(uTime * 0.13 + phase);
  float dP1 = min(abs(u - pPos1), 1.0 - abs(u - pPos1));
  float pulse1 = exp(-dP1 * dP1 * 260.0);
  float pPos2 = fract(-uTime * 0.085 + phase * 1.73 + 0.41);
  float dP2 = min(abs(u - pPos2), 1.0 - abs(u - pPos2));
  float pulse2 = exp(-dP2 * dP2 * 340.0) * 0.48;
  float pulse = pulse1 + pulse2;

  // Полая голографическая энергетическая труба (как на карте святилища Искусственного Мира):
  //   mode 0: wRank=3 -> Золото/Янтарь (главные артерии), wRank=2 -> Бирюза/Лазурь (ветви), wRank=1 -> Светлая лазурь (капилляры)
  //   mode 1: Фиолетово-багровый прорыв Варпа | mode 2: Запечатанный | mode 3: Нить Нексуса | mode 4: Активный маршрут | mode 5: Разведка | mode 6: Фоновые артерии | mode 7: Спиральные нейро-усики
  float endFade = smoothstep(0.0, 0.025, u) * (1.0 - smoothstep(0.975, 1.0, u));
  float innerCore = pow(NdotV, 3.0);
  float ribFreq = (wRank > 2.5) ? 46.0 : (wRank > 1.5 ? 54.0 : 66.0);
  float rib = pow(0.5 + 0.5 * cos(u * (worldLen / ribFreq) * 6.2831853), 10.0);
  float spiralVein = pow(0.5 + 0.5 * cos(th * 6.2831853 * 3.0 + u * worldLen * 0.032 - uTime * 1.15 + phase * 8.0), 6.0);
  float stream = 0.62 + 0.38 * sin(u * worldLen * 0.042 - uTime * 1.85 + phase * 12.0);

  vec3 col = vec3(0.96, 0.78, 0.34);
  float alpha = 0.86;

  if (abs(mode - 6.0) < 0.25) {
    // ── Режим 6: Далёкие фоновые мега-артерии бесконечной Паутины ──
    float bgEnd = smoothstep(0.0, 0.22, u) * (1.0 - smoothstep(0.78, 1.0, u));
    float bgRib = pow(0.5 + 0.5 * cos(u * (worldLen / 95.0) * 6.2831853), 10.0);
    vec3 shell = mix(vec3(0.18, 0.42, 0.48), vec3(0.88, 0.72, 0.34), fract(phase * 3.7) > 0.45 ? 0.85 : 0.25);
    col = mix(shell * 0.72, shell * 1.35, fres * 0.75 + bgRib * 0.55);
    float camDistFade = smoothstep(260.0, 720.0, length(uCamEye - vWorldPos));
    alpha = clamp((0.04 + fres * 0.14 + bgRib * 0.08) * bgEnd * camDistFade, 0.0, 0.19);
  } else if (abs(mode - 7.0) < 0.25) {
    // ── Режим 7: Тончайшие спиральные биологические нейро-усики, оплетающие магистральные артерии ──
    float tEnd = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.92, 1.0, u));
    vec3 tendrilCol = (wRank > 2.5)
      ? vec3(1.00, 0.82, 0.36)
      : (wRank < 0.5 ? vec3(0.88, 0.28, 0.96) : vec3(0.28, 0.90, 0.98));
    col = mix(tendrilCol, vec3(1.0, 0.99, 0.94), innerCore * 0.6 + pulse * 0.45);
    alpha = clamp((0.28 + fres * 0.42 + innerCore * 0.38) * tEnd, 0.0, 0.76);
  } else if (abs(mode - 3.0) < 0.25) {
    // ── Режим 3: Скрытая Нексус-нить (только ГМ) — тончайший жемчужно-золотой психический луч ──
    float shimmer = 0.76 + 0.24 * sin(u * 16.0 - uTime * 1.4 + phase * 10.0);
    float bead = exp(-pow((fract(u * 5.0 - uTime * 0.14 + phase) - 0.5) * 14.0, 2.0));
    vec3 threadCol = mix(vec3(0.96, 0.80, 0.36), vec3(0.64, 0.96, 1.00), 0.38 + bead * 0.50);
    col = mix(threadCol, vec3(1.0, 0.99, 0.92), clamp(innerCore * 0.65 + bead * 0.70 + pulse * 0.4, 0.0, 1.0));
    alpha = clamp((0.30 + innerCore * 0.28 + fres * 0.22 + bead * 0.30) * shimmer * endFade, 0.0, 0.74);
  } else if (abs(mode - 0.0) < 0.25) {
    if (wRank >= 2.5) {
      // ── ГЛАВНЫЕ АРТЕРИИ (Гигантские): сияющие полые золотисто-янтарные голографические магистрали ──
      vec3 amberWall = mix(vec3(0.72, 0.44, 0.08), vec3(1.00, 0.84, 0.36), 0.38 + NdotL1 * 0.62);
      vec3 coreGold  = mix(vec3(1.00, 0.78, 0.26), vec3(1.00, 0.97, 0.82), innerCore * stream);
      col = mix(coreGold, amberWall, clamp(fres * 0.72 + rib * 0.55, 0.0, 1.0));
      col += vec3(1.00, 0.92, 0.64) * (rib * 0.48 + spiralVein * 0.36 + spec * 0.34);
      col += vec3(1.00, 0.86, 0.44) * fres * 0.52;
      col += vec3(0.52, 0.42, 0.16) * pulse * (0.6 + innerCore * 0.7);
      alpha = clamp((0.46 + fres * 0.52 + innerCore * 0.44 + rib * 0.30) * endFade, 0.0, 0.95);
    } else if (wRank >= 1.5) {
      // ── ВТОРИЧНЫЕ ВЕТВИ (Средние): светящиеся бирюзово-лазурные ветви Искусственных Миров с золотой филигранью ──
      vec3 tealWall  = mix(vec3(0.05, 0.44, 0.58), vec3(0.28, 0.92, 0.98), 0.35 + NdotL1 * 0.65);
      vec3 coreAzure = mix(vec3(0.14, 0.78, 0.90), vec3(0.86, 1.00, 1.00), innerCore * stream);
      col = mix(coreAzure, tealWall, clamp(fres * 0.74, 0.0, 1.0));
      col = mix(col, vec3(0.98, 0.82, 0.42), rib * 0.62);
      col += vec3(0.54, 0.96, 1.00) * (spiralVein * 0.38 + fres * 0.50 + spec * 0.32);
      col += vec3(0.32, 0.54, 0.60) * pulse * (0.6 + innerCore * 0.65);
      alpha = clamp((0.42 + fres * 0.52 + innerCore * 0.42 + rib * 0.28) * endFade, 0.0, 0.93);
    } else {
      // ── КАПИЛЛЯРЫ (Узкие): изящные сияющие светло-лазурные нейронные нити ──
      vec3 aquaCol = mix(vec3(0.16, 0.72, 0.88), vec3(0.78, 0.98, 1.00), clamp(innerCore * 0.72 + fres * 0.52 + pulse * 0.45, 0.0, 1.0));
      col = aquaCol + vec3(0.45, 0.94, 1.00) * (spiralVein * 0.25 + spec * 0.25);
      alpha = clamp((0.44 + fres * 0.46 + innerCore * 0.38) * endFade, 0.0, 0.88);
    }
  } else if (abs(mode - 1.0) < 0.25) {
    // ── ПОВРЕЖДЁННЫЕ УЧАСТКИ (Варп-прорывы): тёмно-фиолетовое ядро с багрово-аметистовыми молниями разрыва ──
    vec2 crackUv = vec2(u * worldLen * 0.022 + phase * 9.0, th * 3.0);
    float warpN = tFbm(crackUv + vec2(-uTime * 0.18, uTime * 0.12));
    float ridge = 1.0 - abs(tNoise(crackUv * 2.2 + vec2(warpN * 1.6, -uTime * 0.24)) * 2.0 - 1.0);
    float crack = pow(ridge, 4.8) * 1.2 + smoothstep(0.56, 0.88, warpN) * 0.68;
    vec3 abyssCore = mix(vec3(0.08, 0.02, 0.14), vec3(0.36, 0.10, 0.52), 0.30 + NdotL1 * 0.55);
    vec3 warpFire  = mix(vec3(0.68, 0.14, 0.96), vec3(1.00, 0.22, 0.56), clamp(warpN * 1.25, 0.0, 1.0));
    col = mix(abyssCore, warpFire * (1.08 + 0.35 * pulse), clamp(crack, 0.0, 0.96));
    col += vec3(1.00, 0.72, 0.96) * pow(clamp(crack, 0.0, 1.0), 2.8) * 0.62;
    col += vec3(0.78, 0.24, 1.00) * fres * 0.62;
    alpha = clamp((0.76 + fres * 0.24 + crack * 0.20) * endFade, 0.0, 0.98);
  } else if (abs(mode - 2.0) < 0.25) {
    // ── ЗАПЕЧАТАННЫЕ: потемневшая психокость с огненными руническими поясами Провидцев ──
    float sealFreq = max(4.0, worldLen / 74.0);
    float cell = fract(u * sealFreq);
    float wardBand = 1.0 - smoothstep(0.025, 0.085, abs(cell - 0.5));
    float barPulse = 0.75 + 0.25 * sin(uTime * 1.8 + floor(u * sealFreq) * 1.7 + phase * 9.0);
    vec3 ashBone = mix(vec3(0.22, 0.18, 0.14), vec3(0.52, 0.42, 0.28), 0.3 + NdotL1 * 0.7);
    vec3 wardFire = mix(vec3(1.00, 0.44, 0.12), vec3(1.00, 0.86, 0.44), 0.35 + fres * 0.55);
    col = mix(ashBone, wardFire * 1.15, clamp(wardBand * barPulse * 0.96, 0.0, 1.0));
    alpha = clamp((0.56 + fres * 0.34 + wardBand * 0.42) * endFade, 0.0, 0.96);
  } else if (abs(mode - 4.0) < 0.25) {
    // ── АКТИВНЫЙ МАРШРУТ: благородный сияющий жемчужно-золотой поток (БЕЗ полосатой гусеницы!) ──
    float flowWave = pow(0.5 + 0.5 * sin(u * max(8.0, worldLen / 38.0) - uTime * 3.2), 4.0);
    vec3 goldWhite = mix(vec3(1.00, 0.84, 0.38), vec3(1.00, 0.99, 0.92), clamp(innerCore * 0.75 + flowWave * 0.45 + pulse * 0.55, 0.0, 1.0));
    col = goldWhite + vec3(0.45, 0.94, 1.00) * fres * 0.48;
    alpha = clamp((0.62 + fres * 0.38 + innerCore * 0.34) * endFade, 0.0, 0.98);
  } else {
    // ── РАЗВЕДДАННЫЕ ТЕРМИНАЛА: сияющая хрустально-бирюзовая голограмма ──
    col = mix(vec3(0.20, 0.80, 0.92), vec3(0.92, 1.00, 1.00), innerCore * 0.65 + fres * 0.45 + pulse * 0.40);
    alpha = clamp((0.50 + fres * 0.42 + innerCore * 0.30) * endFade, 0.0, 0.92);
  }

  col += vec3(0.32, 0.26, 0.12) * vBoost;
  if (alpha < 0.01) discard;
  outColor = vec4(col, alpha);
}
`;

// ── Шейдер 2b: 3D Полупрозрачные мембранные сферы Узловых Камер и Карманных Измерений (Nodal Sub-Realms) ──
const CHAMBER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
uniform mat4 uViewProj;
uniform vec3 uTranslate;
uniform float uScale;
uniform float uTime;
out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNorm;
void main() {
  float rot = uTime * 0.08;
  float c = cos(rot), s = sin(rot);
  vec3 lp = vec3(aPos.x * c + aPos.z * s, aPos.y, -aPos.x * s + aPos.z * c);
  vec3 ln = normalize(vec3(aNorm.x * c + aNorm.z * s, aNorm.y, -aNorm.x * s + aNorm.z * c));
  vLocalPos = aPos;
  vWorldPos = lp * uScale + uTranslate;
  vNorm = ln;
  gl_Position = uViewProj * vec4(vWorldPos, 1.0);
}
`;

const CHAMBER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNorm;
uniform vec3 uCamEye;
uniform vec4 uColor;   // rgb = оттенок мембраны, a = общая плотность
uniform float uTime;
uniform float uStyle;  // 0=Wraithbone dome, 1=Pocket crystal, 2=Drukhari/Daemon dark shell, 3=Necron lattice, 4=Grand Holographic Containment Sphere
out vec4 outColor;
void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  float NdotV = abs(dot(N, V));
  float fres = pow(1.0 - NdotV, uStyle > 3.5 ? 2.6 : 3.1);

  float phi = atan(vLocalPos.z, vLocalPos.x);
  if (uStyle > 3.5) {
    // ── Вложенная голографическая хрустальная сфера святилища Аэльдари (как на концепт-арте!) ──
    float merid = pow(0.5 + 0.5 * cos(phi * 12.0), 42.0);
    float lat = exp(-abs(vLocalPos.y) * 56.0)
      + exp(-abs(abs(vLocalPos.y) - 0.50) * 62.0) * 0.65
      + exp(-abs(abs(vLocalPos.y) - 0.82) * 70.0) * 0.45;
    float grid = clamp(merid * 0.65 + lat * 0.85, 0.0, 1.0);
    // Тёплый золотой свет пьедестала снизу сферы + кристальный бирюзово-лазурный обод сверху!
    vec3 rimCol = mix(vec3(0.44, 0.94, 1.00), vec3(1.00, 0.86, 0.44), smoothstep(0.35, -0.78, vLocalPos.y));
    vec3 col = mix(rimCol, vec3(1.0, 0.99, 0.92), grid * 0.55 + fres * 0.42);
    float alpha = clamp((fres * 0.62 + grid * 0.26 * (0.30 + 0.70 * fres)) * uColor.a, 0.0, 0.68);
    if (alpha < 0.012) discard;
    outColor = vec4(col, alpha);
    return;
  }

  // Изящные резные эльдарские меридианы и широты по поверхности 3D-сферы узловой камеры
  float merid = pow(0.5 + 0.5 * cos(phi * (uStyle > 2.5 ? 8.0 : 6.0)), 24.0);
  float lat = exp(-abs(vLocalPos.y) * 34.0) + exp(-abs(abs(vLocalPos.y) - 0.54) * 40.0) * 0.50;
  float ribs = clamp(merid * 0.72 + lat * 0.62, 0.0, 1.0) * (0.18 + 0.82 * fres);

  float pulse = 0.88 + 0.12 * sin(uTime * 1.4 + vLocalPos.y * 5.0);
  vec3 col = mix(uColor.rgb * 0.88, vec3(1.0, 0.97, 0.86), ribs * 0.52);
  if (abs(uStyle - 1.0) < 0.3) {
    // Карманное измерение — лёгкий призматический отблеск
    col += 0.24 * cos(phi * 2.0 + uTime * 0.7 + vec3(0.0, 2.09, 4.18)) * fres;
  } else if (abs(uStyle - 2.0) < 0.3) {
    // Тёмная суб-реальность Друкхари / Демонов — дымчатая аметистовая кромка без замутнения центра
    col = mix(vec3(0.14, 0.04, 0.22), uColor.rgb, fres * 0.92 + ribs * 0.55);
  }
  float alpha = clamp((fres * 0.54 + ribs * 0.42) * uColor.a * pulse, 0.0, 0.70);
  if (alpha < 0.015) discard;
  outColor = vec4(col, alpha);
}
`;

// ── Шейдер 2c: ИСТИННЫЕ ОБЪЁМНЫЕ 3D-ЗОНЫ ПАУТИНЫ В ПРОСТРАНСТВЕ (пересекающиеся 3D-слои облаков/разломов/кристаллов) ──
const VOLZONE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;   // -1..+1
layout(location = 3) in vec4 aMeta; // x = kind (1..6), y = isSel, z = phase, w = sliceId (0=horiz, 1/2=tilted 3D)
uniform mat4 uViewProj;
out vec3 vWorldPos;
out vec3 vNorm;
out vec2 vUv;
out vec4 vMeta;
void main() {
  vWorldPos = aPos;
  vNorm = normalize(aNorm);
  vUv = aUv;
  vMeta = aMeta;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const VOLZONE_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNorm;
in vec2 vUv;
in vec4 vMeta;
uniform vec3 uCamEye;
uniform float uTime;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.54;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.05 + vec2(13.7, 29.3);
    a *= 0.49;
  }
  return v;
}
float ridgeFbm(vec2 p) {
  float v = 0.0, a = 0.56;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    v += a * n * n;
    p = rot * p * 2.12 + vec2(7.3, 19.1);
    a *= 0.48;
  }
  return v;
}

void main() {
  vec2 el = vUv;
  float r = length(el);
  if (r > 1.05) discard;
  int kind = int(vMeta.x + 0.5);
  float isSel = vMeta.y;
  float ph = vMeta.z;
  float sliceId = vMeta.w;

  // Плавное угловое затухание при взгляде с ребра — пересекающиеся 3D-слои выглядят как единый объём!
  vec3 V = normalize(uCamEye - vWorldPos);
  float viewAlign = smoothstep(0.05, 0.42, abs(dot(normalize(vNorm), V)));
  if (viewAlign < 0.01) discard;

  vec2 nUv = el * 2.2 + vec2(ph * 7.3, sliceId * 4.1);
  vec2 wOff = vec2(
    fbm(nUv + vec2(uTime * 0.05, -uTime * 0.04)),
    fbm(nUv + vec2(5.1 - uTime * 0.04, 3.7 + uTime * 0.05))
  ) - 0.5;
  float rW = length(el + wOff * 0.46);
  float selRing = (sliceId < 0.5 && isSel > 0.5)
    ? smoothstep(0.88, 0.94, r) * (1.0 - smoothstep(0.95, 1.02, r))
    : 0.0;

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (kind == 1) {
    // Стабильный эфир — объёмное жемчужно-солнечное сияние с мягкими кольцами
    float glow = exp(-rW * rW * 2.6);
    float ring = pow(0.5 + 0.5 * sin(rW * 16.0 - uTime * 0.9), 5.0) * smoothstep(0.95, 0.15, rW);
    col = mix(vec3(1.0, 0.90, 0.54), vec3(1.0, 0.98, 0.88), glow);
    alpha = (glow * 0.24 + ring * 0.16 + selRing * 0.72) * viewAlign;
  } else if (kind == 2) {
    // Нарушенная зона — объёмная багрово-янтарная дымка трещин Завесы
    float env = 1.0 - smoothstep(0.20, 0.98, rW);
    float cracks = pow(ridgeFbm(nUv * 1.9 + wOff * 0.8 + vec2(uTime * 0.04, -uTime * 0.03)), 2.4);
    float pulse = 0.78 + 0.22 * sin(uTime * 1.7 + rW * 5.0);
    col = mix(vec3(0.52, 0.08, 0.20), vec3(1.00, 0.34, 0.50), cracks * pulse);
    alpha = (env * (0.14 + cracks * 0.48 * pulse) + selRing * 0.75) * viewAlign;
  } else if (kind == 3) {
    // Варп-разлом — объёмный 3D-водоворот Имматериума: тёмное бархатное ядро + молнии Варпа в пространстве!
    float env = 1.0 - smoothstep(0.18, 0.96, rW);
    float ang = atan(el.y, el.x) + (1.0 - min(1.0, rW)) * 3.6 - uTime * 0.52;
    float swirl = ridgeFbm(vec2(cos(ang), sin(ang)) * rW * 2.8 + wOff * 1.1 + vec2(uTime * 0.10));
    float bolt = pow(ridgeFbm(nUv * 2.8 + wOff - vec2(uTime * 0.09, -uTime * 0.07)), 3.8);
    col = mix(vec3(0.14, 0.02, 0.24), vec3(0.76, 0.12, 0.46), pow(swirl, 1.3));
    col += vec3(0.98, 0.48, 0.92) * bolt * 1.15;
    alpha = (env * (0.28 + swirl * 0.38 + bolt * 0.45) + selRing * 0.78) * viewAlign;
  } else if (kind == 4) {
    // Туманность Паутины — объёмные 3D перистые опалово-бирюзовые облака, окутывающие туннели!
    float c1 = fbm(nUv * 1.35 + wOff * 1.4 + vec2(uTime * 0.04, uTime * 0.025));
    float c2 = fbm(nUv * 2.60 - wOff * 0.8 + vec2(-uTime * 0.03, uTime * 0.04));
    float cloud = (1.0 - smoothstep(0.16, 1.00, rW)) * smoothstep(0.26, 0.78, c1);
    col = mix(vec3(0.20, 0.62, 0.70), vec3(0.82, 0.98, 0.96), clamp(c2 * 1.15, 0.0, 1.0));
    alpha = (cloud * 0.44 + selRing * 0.72) * viewAlign;
  } else if (kind == 5) {
    // Поле Лабиринта — пересекающиеся в 3D вращающиеся эльдарские золотые кольца-астролябии!
    float ang = atan(el.y, el.x) + uTime * (sliceId > 1.5 ? -0.26 : (sliceId > 0.5 ? 0.22 : 0.15)) + ph;
    float r1 = exp(-abs(r - 0.82) * 34.0);
    float r2 = exp(-abs(r - 0.56) * 30.0) * smoothstep(-0.1, 0.6, cos(ang * 6.0));
    float r3 = exp(-abs(r - (0.68 + 0.08 * cos(ang * 4.0))) * 32.0);
    float haze = exp(-rW * rW * 2.8) * 0.16;
    col = mix(vec3(0.92, 0.74, 0.28), vec3(1.00, 0.96, 0.76), clamp(r1 + r3, 0.0, 1.0));
    alpha = (clamp(r1 * 0.55 + r2 * 0.45 + r3 * 0.50 + haze, 0.0, 0.78) + selRing * 0.72) * viewAlign;
  } else if (kind == 7) {
    // ── Грандиозные наклонные золотые голографические рунные кольца-астролябии вокруг сферы Паутины! ──
    float ang = atan(el.y, el.x) + uTime * (sliceId > 0.5 ? -0.045 : 0.055) + ph * 6.2831853;
    float outerRail = exp(-abs(r - 0.96) * 110.0);
    float innerRail = exp(-abs(r - 0.87) * 110.0);
    float midTrack  = exp(-abs(r - 0.915) * 150.0) * 0.28;
    float inBand = smoothstep(0.865, 0.878, r) * (1.0 - smoothstep(0.952, 0.965, r));
    // 48 процедурных светящихся эльдарских рун вдоль золотой голографической ленты
    float cellF = fract(ang / 6.2831853 * 48.0);
    float cellId = floor(ang / 6.2831853 * 48.0);
    float rh = hash21(vec2(cellId, sliceId + 3.1));
    float radN = clamp((r - 0.875) / 0.08, 0.0, 1.0);
    float glyphV = exp(-abs(cellF - 0.5) * 18.0) * smoothstep(0.14, 0.28, radN) * (1.0 - smoothstep(0.72, 0.86, radN));
    float glyphD = exp(-abs((cellF - 0.5) - (radN - 0.5) * (rh > 0.5 ? 0.85 : -0.85)) * 18.0) * step(0.25, rh);
    float glyphH = exp(-abs(radN - (0.35 + 0.30 * fract(rh * 7.3))) * 16.0) * smoothstep(0.22, 0.34, cellF) * (1.0 - smoothstep(0.66, 0.78, cellF));
    float rune = clamp((glyphV + glyphD * 0.75 + glyphH * 0.70) * inBand, 0.0, 1.0);
    float tick = exp(-abs(fract(ang / 6.2831853 * 12.0) - 0.5) * 55.0) * smoothstep(0.82, 0.87, r) * (1.0 - smoothstep(0.96, 1.01, r));
    vec3 ringTint = abs(sliceId - 1.0) < 0.3
      ? vec3(0.22, 0.91, 1.00)
      : (sliceId > 1.5 ? vec3(1.00, 0.62, 0.18) : vec3(1.00, 0.76, 0.24));
    vec3 goldCol = mix(ringTint, vec3(1.00, 0.98, 0.92), clamp(outerRail * 0.7 + innerRail * 0.6 + rune * 0.85, 0.0, 1.0));
    col = goldCol;
    alpha = clamp((outerRail * 0.72 + innerRail * 0.62 + midTrack + inBand * 0.11 + rune * 0.62 + tick * 0.52) * (0.30 + 0.70 * viewAlign), 0.0, 0.82);
  } else {
    // Поле Безмолвия Некронов — объёмная 3D чёрнокаменная восьмиугольная решётка с изумрудными прожилками Гаусса!
    vec2 aEl = abs(el);
    float octR = max(max(aEl.x, aEl.y), (aEl.x + aEl.y) * 0.7071068);
    float mask = 1.0 - smoothstep(0.68, 0.98, octR);
    vec2 g = abs(fract(el * 4.5 + 0.5) - 0.5);
    float seam = 1.0 - smoothstep(0.0, 0.055, min(g.x, g.y));
    float octEdge = exp(-abs(octR - 0.86) * 36.0) + exp(-abs(octR - 0.58) * 34.0) * 0.65;
    float pulse = 0.65 + 0.35 * sin(octR * 12.0 - uTime * 1.4);
    col = mix(vec3(0.04, 0.10, 0.08), vec3(0.16, 0.94, 0.56), clamp(seam * 0.65 + octEdge, 0.0, 1.0) * pulse);
    alpha = (mask * (0.20 + seam * 0.28 * pulse) + octEdge * 0.58 * pulse + selRing * 0.76) * viewAlign;
  }

  if (alpha < 0.012) discard;
  outColor = vec4(col, clamp(alpha, 0.0, 0.86));
}
`;

// ── Шейдер 3: Литые 3D-монументы Призрачной Кости с Френелем и золотым светом ──
const MONUMENT_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in float aEmissive;

uniform mat4 uViewProj;
uniform vec3 uTranslate;
uniform float uScale;
uniform float uRotY;

out vec3 vWorldPos;
out vec3 vNorm;
out vec3 vCol;
out float vEm;

void main() {
  float c = cos(uRotY), s = sin(uRotY);
  vec3 lp = vec3(aPos.x * c + aPos.z * s, aPos.y, -aPos.x * s + aPos.z * c) * uScale;
  vec3 ln = normalize(vec3(aNorm.x * c + aNorm.z * s, aNorm.y, -aNorm.x * s + aNorm.z * c));
  vWorldPos = lp + uTranslate;
  vNorm = ln;
  vCol = aCol;
  vEm = aEmissive;
  gl_Position = uViewProj * vec4(vWorldPos, 1.0);
}
`;

const MONUMENT_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNorm;
in vec3 vCol;
in float vEm;

uniform vec3 uCamEye;
uniform float uAlpha;
uniform float uHighlight;
uniform float uBreached;

out vec4 outColor;

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  vec3 L1 = normalize(vec3(0.55, 0.82, 0.42));
  vec3 L2 = normalize(vec3(-0.65, 0.35, -0.52));

  float diff1 = max(dot(N, L1), 0.0);
  float diff2 = max(dot(N, L2), 0.0) * 0.35;
  float hemi = 0.5 + 0.5 * N.y;
  vec3 ambient = mix(vec3(0.56, 0.47, 0.34), vec3(0.98, 0.94, 0.84), hemi) * 0.56;

  vec3 H = normalize(L1 + V);
  float spec = pow(max(dot(N, H), 0.0), 26.0) * 0.42;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.8);

  vec3 lit = vCol * (ambient + vec3(1.06, 0.96, 0.78) * diff1 * 0.78 + vec3(0.88, 0.94, 1.0) * diff2);
  lit += vec3(1.0, 0.94, 0.74) * spec;
  lit += vec3(1.0, 0.88, 0.52) * fres * (0.28 + uHighlight * 0.45);
  lit = mix(lit, vCol * 1.18 + vec3(0.12, 0.10, 0.04), clamp(vEm, 0.0, 1.0));
  if (uBreached > 0.5) {
    lit = mix(lit, vec3(0.86, 0.16, 0.36), fres * 0.38);
  }
  if (uHighlight > 0.01) {
    lit += vec3(0.18, 0.14, 0.04) * uHighlight;
  }
  outColor = vec4(lit, uAlpha);
}
`;

// ── Шейдер 4: Вертикальные золотые оси узлов (plumb lines) и парящие золотые пылинки ──
const LINE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aCol;
uniform mat4 uViewProj;
out vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const LINE_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 outColor;
void main() {
  outColor = vCol;
}
`;

const DUST_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aSeed; // x = size, y = phase, z = kind (0=gold, 1=aqua spirit, 2=abyssal amber)
uniform mat4 uViewProj;
uniform float uTime;
uniform float uDistScale;
uniform float uDpr;
out float vAlpha;
out float vKind;
void main() {
  vec3 p = aPos;
  float ph = aSeed.y * 6.2831853;
  float drift = (aSeed.z > 1.5) ? 0.38 : 0.62;
  p.y += sin(uTime * drift + ph) * 16.0;
  p.x += cos(uTime * 0.28 + aSeed.y * 11.3) * 20.0;
  p.z += sin(uTime * 0.24 + aSeed.y * 15.7) * 16.0;
  vec4 clip = uViewProj * vec4(p, 1.0);
  gl_Position = clip;
  float persp = clamp(960.0 / max(120.0, clip.w), 0.55, 3.0);
  gl_PointSize = aSeed.x * persp * uDpr;
  vKind = aSeed.z;
  vAlpha = (aSeed.z > 1.5 ? 0.24 : 0.34) + 0.34 * (0.5 + 0.5 * sin(uTime * 0.95 + aSeed.y * 19.0));
}
`;

const DUST_FS = `#version 300 es
precision highp float;
in float vAlpha;
in float vKind;
out vec4 outColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float g = pow(1.0 - d, 2.0);
  float star = exp(-abs(c.x) * 18.0) * exp(-abs(c.y) * 5.0) + exp(-abs(c.y) * 18.0) * exp(-abs(c.x) * 5.0);
  vec3 col = (vKind > 1.5)
    ? vec3(0.94, 0.66, 0.26)
    : ((vKind > 0.5) ? vec3(0.56, 0.96, 1.00) : vec3(1.00, 0.95, 0.76));
  float a = clamp((g + star * 0.28) * vAlpha, 0.0, 0.95);
  outColor = vec4(col, a);
}
`;

// ── Шейдер 5: 3D Рунические круги Аэльдари, Фракционные ауры доменов и Рунные Печати ──
const AURA_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;   // -1..+1
layout(location = 2) in vec4 aMeta; // x = style (1=nexus,2=gate,3=special,4=terminal,5=faction,6=sealedWard,7=warpRift), y = ownerId, z = phase, w = emphasis
uniform mat4 uViewProj;
out vec2 vUv;
out vec4 vMeta;
void main() {
  vUv = aUv;
  vMeta = aMeta;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const AURA_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vMeta;
uniform float uTime;
out vec4 outColor;

vec2 rot2(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}

void main() {
  vec2 p = vUv;
  float r = length(p);
  if (r > 1.0) discard;
  float style = vMeta.x;
  float owner = vMeta.y;
  float ph = vMeta.z;
  float emp = vMeta.w;
  float ang = atan(p.y, p.x);

  vec3 col = vec3(0.96, 0.84, 0.44);
  float alpha = 0.0;

  if (abs(style - 1.0) < 0.3) {
    // Великая Астролябия Нексус-Собора: двойное вращение, 12 лепестков Призрачной Кости и 4 камня душ
    float outer1 = exp(-abs(r - 0.92) * 52.0);
    float outer2 = exp(-abs(r - 0.84) * 56.0) * 0.72;
    float midR = exp(-abs(r - 0.62) * 48.0) * 0.80;
    float ticks = exp(-abs(r - 0.88) * 34.0) * smoothstep(0.45, 0.92, cos((ang + uTime * 0.14 + ph) * 24.0));
    float petals = exp(-abs(r - (0.72 + 0.09 * cos((ang - uTime * 0.22) * 12.0))) * 44.0) * 0.85;
    float innerStar = exp(-abs(r - (0.42 + 0.08 * cos((ang + uTime * 0.30) * 4.0))) * 42.0) * 0.75;
    // 4 кардинальных бирюзовых камня душ на кольце
    float gemAng = abs(fract((ang + uTime * 0.14 + ph) / 1.5707963 + 0.5) - 0.5);
    float gems = exp(-pow((r - 0.88) * 18.0, 2.0) - pow(gemAng * 12.0, 2.0));
    float softDisc = exp(-r * r * 3.4) * 0.22;

    col = mix(vec3(0.95, 0.78, 0.34), vec3(1.0, 0.97, 0.84), outer1 + petals * 0.6);
    col = mix(col, vec3(0.36, 0.94, 0.98), clamp(gems * 1.2 + innerStar * 0.45, 0.0, 1.0));
    alpha = clamp((outer1 + outer2 + midR + ticks * 0.55 + petals + innerStar + gems + softDisc) * (0.64 + emp * 0.26), 0.0, 0.94);
  } else if (abs(style - 2.0) < 0.3 || abs(style - 3.0) < 0.3 || abs(style - 4.0) < 0.3) {
    // Рунические круги Врат (2), Особых территорий (3) и Терминалов (4)
    float isSpec = step(2.5, style) * step(style, 3.5);
    float isTerm = step(3.5, style);
    float rOut = exp(-abs(r - 0.88) * 48.0);
    float rIn  = exp(-abs(r - 0.60) * 44.0) * 0.72;
    float nPet = isTerm > 0.5 ? 6.0 : (isSpec > 0.5 ? 8.0 : 6.0);
    float wave = exp(-abs(r - (0.74 + 0.07 * cos((ang + uTime * 0.26 + ph) * nPet))) * 40.0) * 0.78;
    float dots = exp(-pow((r - 0.88) * 19.0, 2.0)) * smoothstep(0.62, 0.96, cos((ang - uTime * 0.20) * nPet));
    float glow = exp(-r * r * 4.0) * 0.20;

    vec3 baseC = isTerm > 0.5
      ? vec3(0.28, 0.90, 0.96)
      : (isSpec > 0.5 ? vec3(1.00, 0.86, 0.42) : vec3(0.94, 0.80, 0.40));
    vec3 accentC = isTerm > 0.5
      ? vec3(0.92, 1.00, 1.00)
      : (isSpec > 0.5 ? vec3(0.98, 0.96, 0.86) : vec3(0.42, 0.92, 0.96));
    col = mix(baseC, accentC, clamp(dots + wave * 0.45, 0.0, 1.0));
    alpha = clamp((rOut + rIn + wave + dots + glow) * (0.58 + emp * 0.28), 0.0, 0.90);
  } else if (abs(style - 5.0) < 0.3) {
    // ФРАКЦИОННЫЕ АУРЫ ДОМЕНОВ ПАУТИНЫ (1=Друкхари, 2=Демоны, 3=Некроны, 4=Арлекины, 5=Аэльдари, 6=Империум, 7/8=руины)
    if (abs(owner - 1.0) < 0.3) {
      // Друкхари — острое шипастое кольцо Комморры + тёмно-ядовитый туман Под-Паутины
      float aR = ang + uTime * 0.24 + ph;
      float spikes = 0.72 + 0.20 * pow(clamp(0.5 + 0.5 * cos(aR * 10.0), 0.0, 1.0), 2.4);
      float bladeRing = exp(-abs(r - spikes) * 38.0);
      float innerDark = (1.0 - smoothstep(0.12, 0.86, r)) * 0.48;
      float venArc = exp(-abs(r - 0.54) * 44.0) * (0.5 + 0.5 * sin(aR * 5.0));
      col = mix(vec3(0.14, 0.04, 0.24), vec3(0.68, 0.22, 0.94), bladeRing);
      col = mix(col, vec3(0.26, 0.96, 0.62), venArc * 0.78);
      alpha = clamp((bladeRing * 0.92 + innerDark + venArc * 0.65) * (0.72 + emp * 0.22), 0.0, 0.92);
    } else if (abs(owner - 2.0) < 0.3) {
      // Демоны — багрово-аметистовый рваный водоворот Имматериума
      float swirl = ang + (1.0 - r) * 4.5 - uTime * 0.85 + ph;
      float star8 = 0.68 + 0.18 * abs(sin(swirl * 4.0));
      float ring = exp(-abs(r - star8) * 32.0);
      float vortex = (0.5 + 0.5 * sin(swirl * 3.0)) * (1.0 - smoothstep(0.15, 0.92, r)) * 0.52;
      col = mix(vec3(0.46, 0.06, 0.22), vec3(0.98, 0.22, 0.44), clamp(ring + vortex * 0.7, 0.0, 1.0));
      col = mix(col, vec3(0.76, 0.26, 0.96), 0.35 * (0.5 + 0.5 * cos(swirl * 2.0)));
      alpha = clamp((ring * 0.90 + vortex) * (0.72 + emp * 0.22), 0.0, 0.92);
    } else if (abs(owner - 3.0) < 0.3) {
      // Некроны — строгая восьмиугольная чёрнокаменная схема Гаусса
      vec2 q = rot2(p, uTime * 0.12 + ph);
      float oct = max(max(abs(q.x), abs(q.y)), (abs(q.x) + abs(q.y)) * 0.7071068);
      float octLine = exp(-abs(oct - 0.74) * 52.0);
      float octIn = exp(-abs(oct - 0.52) * 52.0) * 0.75;
      float seg = smoothstep(0.25, 0.65, cos((ang - uTime * 0.32) * 8.0));
      float darkBase = (1.0 - smoothstep(0.32, 0.82, oct)) * 0.42;
      col = mix(vec3(0.05, 0.14, 0.10), vec3(0.18, 0.98, 0.58), clamp(octLine + octIn * seg, 0.0, 1.0));
      alpha = clamp((octLine * 0.92 + octIn * seg * 0.75 + darkBase) * (0.72 + emp * 0.22), 0.0, 0.92);
    } else if (abs(owner - 4.0) < 0.3) {
      // Арлекины — переливающаяся призматическая ромбовидная вуаль Цегораха
      float hue = ang * 1.5 + uTime * 0.95 + r * 3.5 + ph;
      vec3 prism = 0.60 + 0.40 * cos(hue + vec3(0.0, 2.094, 4.188));
      vec2 q = rot2(p, uTime * 0.25 + ph);
      float diam = abs(q.x) + abs(q.y);
      float dLine = exp(-abs(diam - 0.82) * 44.0);
      float ring = exp(-abs(r - 0.86) * 44.0) * 0.85;
      float mist = exp(-r * r * 3.0) * 0.30;
      col = mix(prism, vec3(1.0, 0.98, 0.92), clamp(dLine * 0.55, 0.0, 1.0));
      alpha = clamp((dLine + ring + mist) * (0.68 + emp * 0.24), 0.0, 0.92);
    } else if (abs(owner - 5.0) < 0.3) {
      // Аэльдари / Корсары — чистый жемчужно-бирюзовый ореол Камней Душ
      float rOut = exp(-abs(r - 0.86) * 48.0);
      float petals = exp(-abs(r - (0.68 + 0.08 * cos((ang + uTime * 0.22 + ph) * 8.0))) * 42.0);
      float glow = exp(-r * r * 3.5) * 0.28;
      col = mix(vec3(0.28, 0.88, 0.94), vec3(0.98, 0.92, 0.68), clamp(rOut * 0.7, 0.0, 1.0));
      alpha = clamp((rOut + petals * 0.85 + glow) * (0.64 + emp * 0.24), 0.0, 0.90);
    } else if (abs(owner - 6.0) < 0.3) {
      // Империум — латунный ауспекс-круг с делениями
      float rOut = exp(-abs(r - 0.84) * 46.0);
      float cog = exp(-abs(r - 0.74) * 34.0) * smoothstep(0.35, 0.85, cos((ang + uTime * 0.16) * 16.0));
      col = vec3(0.94, 0.74, 0.34);
      alpha = clamp((rOut + cog * 0.65) * 0.54, 0.0, 0.82);
    } else {
      // Заброшенный / Разрушенный — приглушённое античное кольцо кости
      float rOut = exp(-abs(r - 0.82) * 42.0) * (0.55 + 0.45 * smoothstep(0.1, 0.6, sin(ang * 5.0 + ph)));
      col = abs(owner - 7.0) < 0.3 ? vec3(0.76, 0.40, 0.28) : vec3(0.76, 0.68, 0.52);
      alpha = clamp(rOut * 0.42, 0.0, 0.65);
    }
  } else if (abs(style - 6.0) < 0.3) {
    // Огненная Рунная Печать Провидцев (на Запечатанных коридорах и узлах)
    vec2 q = rot2(p, uTime * 0.22 + ph);
    float ring = exp(-abs(r - 0.86) * 44.0);
    float ring2 = exp(-abs(r - 0.68) * 48.0) * 0.75;
    // Канонический эльдарский треугольник-руна + вертикальная стрела
    float aTri = atan(q.y, q.x);
    float triR = 0.56 / max(0.35, cos(mod(aTri + 3.14159265 / 3.0, 2.0943951) - 1.0471975));
    float tri = exp(-abs(r - triR * 0.62) * 36.0) * step(r, 0.74);
    float spear = exp(-abs(q.x) * 32.0) * step(abs(q.y), 0.72);
    float pulse = 0.74 + 0.26 * sin(uTime * 2.4 + ph * 8.0);
    col = mix(vec3(0.98, 0.42, 0.18), vec3(1.0, 0.88, 0.48), clamp(tri + spear, 0.0, 1.0));
    alpha = clamp((ring + ring2 + tri * 0.92 + spear * 0.85) * pulse * 0.92, 0.0, 0.96);
  } else {
    // Варп-разлом — бурный вихрь Имматериума под порталом
    float sw = ang + (1.0 - r) * 5.0 - uTime * 1.0 + ph;
    float w = pow(clamp(0.5 + 0.5 * sin(sw * 3.0), 0.0, 1.0), 2.0) * (1.0 - smoothstep(0.15, 0.96, r));
    float rim = exp(-abs(r - (0.78 + 0.08 * sin(sw * 5.0))) * 28.0);
    col = mix(vec3(0.36, 0.06, 0.52), vec3(0.98, 0.20, 0.46), clamp(rim + w * 0.6, 0.0, 1.0));
    alpha = clamp((w * 0.65 + rim * 0.88) * (0.72 + emp * 0.22), 0.0, 0.94);
  }

  if (alpha < 0.01) discard;
  outColor = vec4(col, alpha);
}
`;

// ── Шейдер 6: 3D Фракционные феномены над монументами (Пленённые Тёмные Солнца Ilmaea Друкхари, Око Варпа, Пилоны Некронов, Вуаль Цегораха) ──
const PHENOM_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aCenter;
layout(location = 1) in vec2 aCorner; // -1..+1
layout(location = 2) in vec4 aMeta;   // x = type (1=Ilmaea dark sun, 2=Daemon flare, 3=Necron crown, 4=Harlequin veil, 5=Aeldari spirit gem), y = size, z = phase, w = bobAmp
uniform mat4 uViewProj;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTime;
out vec2 vUv;
out vec4 vMeta;
void main() {
  vUv = aCorner;
  vMeta = aMeta;
  vec3 c = aCenter;
  c.y += sin(uTime * 1.15 + aMeta.z * 6.2831853) * aMeta.w;
  vec3 wp = c + uCamRight * (aCorner.x * aMeta.y) + uCamUp * (aCorner.y * aMeta.y);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

const PHENOM_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vMeta;
uniform float uTime;
out vec4 outColor;

void main() {
  vec2 p = vUv;
  float r = length(p);
  if (r > 1.0) discard;
  float kind = vMeta.x;
  float ph = vMeta.z;
  float ang = atan(p.y, p.x);

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (abs(kind - 1.0) < 0.3) {
    // ПЛЕНЁННОЕ ТЁМНОЕ СОЛНЦЕ ДРУКХАРИ (ILMAEA) — угольно-обсидиановое затмение + фиолетово-янтарная корона и вспышки
    float coreMask = 1.0 - smoothstep(0.30, 0.36, r);
    float corona = exp(-abs(r - 0.37) * 26.0);
    float flareWave = 0.55 + 0.45 * sin(ang * 5.0 - uTime * 1.6 + ph * 8.0) * cos(ang * 3.0 + uTime * 1.1);
    float prominence = exp(-max(0.0, r - 0.35) * 4.4) * (0.45 + 0.55 * flareWave);
    float poisonHalo = exp(-pow((r - 0.62) * 3.8, 2.0)) * 0.38;

    vec3 coronaCol = mix(vec3(0.76, 0.22, 0.98), vec3(1.00, 0.62, 0.22), clamp(flareWave * 0.65, 0.0, 1.0));
    col = coronaCol * (corona * 1.45 + prominence * 0.85) + vec3(0.24, 0.92, 0.58) * poisonHalo;
    col = mix(col, vec3(0.04, 0.01, 0.07), coreMask);
    alpha = clamp(coreMask * 0.96 + corona * 0.95 + prominence * 0.72 + poisonHalo, 0.0, 0.98);
  } else if (abs(kind - 2.0) < 0.3) {
    // Око / Водоворот Демонов — багрово-фиолетовый пылающий зрачок Имматериума
    float sw = ang + (1.0 - r) * 3.8 - uTime * 1.4 + ph;
    float rays = pow(clamp(0.5 + 0.5 * sin(sw * 6.0), 0.0, 1.0), 2.2) * exp(-r * 2.2);
    float pupil = exp(-pow(p.x * 6.5, 2.0) - pow(p.y * 2.2, 2.0));
    float halo = exp(-r * r * 4.2);
    col = mix(vec3(0.68, 0.10, 0.34), vec3(1.0, 0.34, 0.56), halo) + vec3(0.84, 0.26, 0.98) * rays * 0.75;
    col = mix(col, vec3(0.06, 0.01, 0.04), pupil * 0.92);
    alpha = clamp(halo * 0.82 + rays * 0.65, 0.0, 0.94);
  } else if (abs(kind - 3.0) < 0.3) {
    // Изумрудный Чёрнокаменный Маяк Некронов — строгие сегментированные дуги Гаусса
    float ring1 = exp(-abs(r - 0.62) * 34.0) * smoothstep(0.1, 0.55, cos((ang + uTime * 0.6 + ph) * 3.0));
    float diam = exp(-abs(abs(p.x) + abs(p.y) - 0.34) * 36.0);
    float core = exp(-r * r * 14.0);
    col = mix(vec3(0.10, 0.88, 0.52), vec3(0.82, 1.0, 0.92), core * 0.85);
    alpha = clamp(ring1 * 0.88 + diam * 0.82 + core * 0.90, 0.0, 0.95);
  } else if (abs(kind - 4.0) < 0.3) {
    // Призматическая Вуаль Арлекинов (Цегорах) — радужная ромбовидная искра
    float hue = ang * 2.0 + uTime * 1.3 + ph * 6.0;
    vec3 prism = 0.58 + 0.42 * cos(hue + vec3(0.0, 2.094, 4.188));
    float star = exp(-abs(p.x) * 10.0 - abs(p.y) * 2.4) + exp(-abs(p.y) * 10.0 - abs(p.x) * 2.4);
    float halo = exp(-r * r * 4.5) * 0.65;
    col = mix(prism, vec3(1.0, 0.98, 0.94), clamp(star * 0.55, 0.0, 1.0));
    alpha = clamp(halo + star * 0.78, 0.0, 0.92);
  } else {
    // Сияющий Камень Душ Аэльдари (каплевидный бирюзово-золотой маяк)
    vec2 q = vec2(p.x * (1.28 + max(0.0, p.y) * 0.65), p.y);
    float d = length(q);
    float gem = 1.0 - smoothstep(0.28, 0.40, d);
    float halo = exp(-d * d * 4.6) * 0.68;
    col = mix(vec3(0.22, 0.88, 0.96), vec3(1.0, 0.96, 0.82), gem * 0.65);
    alpha = clamp(gem * 0.90 + halo, 0.0, 0.94);
  }

  if (alpha < 0.01) discard;
  outColor = vec4(col, alpha);
}
`;

// ── Шейдер 7: GPU-анимированные 3D-искры душ вдоль коридоров и осыпающиеся осколки тупиков ──
const CORSPARK_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aA;
layout(location = 1) in vec3 aC;
layout(location = 2) in vec3 aB;
layout(location = 3) in vec4 aMeta; // x = speed, y = phase, z = size, w = colorMode (0..4=corridor, 6=deadEnd shard)
uniform mat4 uViewProj;
uniform float uTime;
uniform float uDistScale;
uniform float uDpr;
out float vMode;
out float vAlpha;
out float vPhase;
void main() {
  float mode = aMeta.w;
  float t = fract(uTime * aMeta.x + aMeta.y);
  vec3 pos;
  float fade;
  if (mode > 6.5) {
    // Спиральный 3D-водоворот частиц Прорыва Варпа (aA = центр разлома, aC = (radius, swirlDir, tilt, 0), aB = (phaseOff, heightSpread, colorMix, 0))
    float rBase = aC.x * (0.20 + 0.85 * (1.0 - t));
    float ang = t * 14.0 * aC.y + aB.x + uTime * 2.2 * aC.y;
    float ca = cos(ang), sa = sin(ang);
    float tilt = aC.z;
    vec3 off = vec3(ca * rBase, sin(ang * 0.5 + aB.x) * aB.y * (1.0 - t * 0.5), sa * rBase);
    float ct = cos(tilt), st = sin(tilt);
    pos = aA + vec3(off.x, off.y * ct - off.z * st, off.y * st + off.z * ct);
    fade = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.75, 1.0, t));
  } else if (mode > 5.5) {
    // Осыпающийся в бездну осколок тупика (aA = центр обрыва, aC = вектор дрейфа, aB = боковой разброс)
    float ease = t * (0.4 + 0.6 * t);
    pos = aA + aC * ease + aB * sin(uTime * 1.4 + aMeta.y * 19.0) * 6.0;
    pos.y -= ease * ease * 18.0;
    fade = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.62, 1.0, t));
  } else {
    // Плавная 3D-кривая потока психической энергии вдоль органического коридора
    float u = 1.0 - t;
    pos = u * u * aA + 2.0 * u * t * aC + t * t * aB;
    float swirl = sin(t * 14.0 + uTime * 2.2 + aMeta.y * 23.0) * 2.4;
    pos.y += swirl * 0.7;
    pos.x += cos(t * 12.0 - uTime * 1.9 + aMeta.y * 17.0) * 2.2;
    fade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));
  }
  vec4 clip = uViewProj * vec4(pos, 1.0);
  gl_Position = clip;
  float persp = clamp(1020.0 / max(120.0, clip.w), 0.65, 3.2);
  gl_PointSize = aMeta.z * persp * uDpr;
  vMode = mode;
  vAlpha = fade;
  vPhase = aMeta.y + uTime * 0.8;
}
`;

const CORSPARK_FS = `#version 300 es
precision highp float;
in float vMode;
in float vAlpha;
in float vPhase;
out vec4 outColor;
void main() {
  vec2 c = (gl_PointCoord - 0.5) * 2.0;
  float d = length(c);
  if (d > 1.0) discard;

  vec3 col;
  float shape;
  if (vMode > 6.5) {
    // Частицы вихря Варп-прорыва: тёмно-фиолетовый, багровый и угольно-чёрный Имматериум (#090014 / #a832ff / #ff1e56)
    float g = pow(1.0 - d, 1.9);
    float core = exp(-d * d * 7.5);
    shape = clamp(g + core * 0.45, 0.0, 1.0);
    float pick = fract(vPhase * 5.13);
    if (pick < 0.24) col = mix(vec3(0.06, 0.01, 0.12), vec3(0.46, 0.10, 0.68), g);
    else if (pick < 0.68) col = mix(vec3(0.68, 0.16, 1.00), vec3(1.00, 0.74, 1.00), core);
    else col = mix(vec3(1.00, 0.14, 0.42), vec3(1.00, 0.68, 0.88), core);
  } else if (vMode > 5.5) {
    // Острый вращающийся осколок психокости / багрового обрыва
    float cs = cos(vPhase * 2.2), sn = sin(vPhase * 2.2);
    vec2 rc = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs);
    float diam = abs(rc.x) * 1.45 + abs(rc.y) * 0.92;
    if (diam > 0.92) discard;
    shape = 1.0 - smoothstep(0.28, 0.92, diam);
    col = mix(vec3(0.96, 0.88, 0.70), vec3(0.92, 0.24, 0.42), fract(vPhase * 3.17) > 0.5 ? 0.65 : 0.15);
  } else {
    float g = pow(1.0 - d, 2.2);
    float core = exp(-d * d * 8.0);
    shape = clamp(g + core * 0.55, 0.0, 1.0);
    if (vMode < 0.5) col = mix(vec3(1.0, 0.84, 0.34), vec3(1.0, 0.99, 0.90), core);
    else if (vMode < 1.5) col = mix(vec3(0.78, 0.18, 1.00), vec3(1.00, 0.26, 0.58), core);
    else if (vMode < 2.5) col = mix(vec3(0.98, 0.48, 0.18), vec3(1.0, 0.86, 0.48), core);
    else if (vMode < 3.5) col = mix(vec3(0.96, 0.84, 0.46), vec3(0.68, 0.98, 1.0), core);
    else if (vMode < 4.5) col = mix(vec3(1.00, 0.90, 0.56), vec3(1.00, 1.00, 0.96), core);
    else col = mix(vec3(0.22, 0.92, 1.00), vec3(0.92, 1.00, 1.00), core);
  }

  float a = shape * vAlpha * (vMode > 5.5 ? 0.88 : 0.92);
  if (a < 0.02) discard;
  outColor = vec4(col, a);
}
`;

// ── Шейдеры 8–10: Двухпроходный GPU Holographic Bloom (аналог UnrealBloomPass без внешних зависимостей) ──
const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
out vec4 outColor;
void main() {
  vec3 c = texture(uSceneTex, vUv).rgb;
  float br = max(c.r, max(c.g, c.b));
  float knee = 0.20;
  float thresh = 0.42;
  float soft = clamp(br - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-4);
  float contrib = max(soft, br - thresh) / max(br, 1e-4);
  outColor = vec4(c * max(0.0, contrib), 1.0);
}
`;

const BLOOM_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main() {
  vec3 acc = texture(uTex, vUv).rgb * 0.227027;
  acc += (texture(uTex, vUv + uDir * 1.384615).rgb + texture(uTex, vUv - uDir * 1.384615).rgb) * 0.316216;
  acc += (texture(uTex, vUv + uDir * 3.230769).rgb + texture(uTex, vUv - uDir * 3.230769).rgb) * 0.070270;
  outColor = vec4(acc, 1.0);
}
`;

const BLOOM_COMP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform float uStrength;
out vec4 outColor;
void main() {
  vec3 base = texture(uSceneTex, vUv).rgb;
  vec3 glow = texture(uBloomTex, vUv).rgb * uStrength;
  // Мягкая защита пересветов, чтобы золотые и бирюзовые нити сияли чисто и не засвечивали резные монументы вблизи
  vec3 col = base + glow * (1.0 - base * 0.48);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileProgram(gl, vsSrc, fsSrc) {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) || "WebGL2 shader error";
      gl.deleteShader(sh);
      throw new Error(log);
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || "WebGL2 program link error";
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  return prog;
}

/** Детерминированный хеш пары узлов для органической S-кривизны нейро-лабиринта Паутины. */
function edgeOrganicHash(idA, idB) {
  const s = `${idA || "a"}|${idB || "b"}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/**
 * Органическая биологическая 3D-кривая (нейросеть / корневая артерия Паутины):
 * плавный боковой изгиб + S-волна в пространстве XZ и мягкая 3D-арка по Y.
 * Строго начинается в nA (t=0) и заканчивается в nB (t=1).
 */
export function corridor3DPoint(nA, nB, bend, archH, t, cw, ch) {
  const wRef = { width: cw, height: ch };
  const ax = nA.x - cw * 0.5, az = nA.y - ch * 0.5, ay = nodeWorldY(nA, wRef);
  const bx = nB.x - cw * 0.5, bz = nB.y - ch * 0.5, by = nodeWorldY(nB, wRef);
  const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const xzLen = Math.hypot(dx, dz);
  const len3 = Math.hypot(dx, dy, dz) || 1;

  const h1 = edgeOrganicHash(nA.id, nB.id);
  const h2 = edgeOrganicHash(nB.id, nA.id);
  const sign1 = h1 > 0.5 ? 1 : -1;
  const sign2 = h2 > 0.5 ? 1 : -1;

  // Устойчивый перпендикуляр даже для почти вертикальных 3D-коридоров между полюсами сферы
  let px, pz;
  if (xzLen > 12) {
    px = -dz / xzLen;
    pz = dx / xzLen;
  } else {
    const a = h1 * Math.PI * 2;
    px = Math.cos(a);
    pz = Math.sin(a);
  }

  // Даже при bend=0 каждый коридор получает органичный плавный изгиб и S-волну внутри объёма сферы
  const userBend = Number(bend) || 0;
  const organicBow = Math.abs(userBend) < 14
    ? userBend + sign1 * Math.min(96, Math.max(24, len3 * (0.095 + (h1 % 0.075))))
    : userBend;
  let cx = mx + px * organicBow;
  let cz = mz + pz * organicBow;
  // Мягкое выгибание дуги вдоль 3D-радиуса (к верхнему или внешнему куполу, но строго внутри хрустальной оболочки!)
  const archDir = (ay + by) < -360 ? -0.45 : 1.0;
  let cy = (ay + by) * 0.5 + archH * archDir;

  const maxCurveR = webwaySphereRadius(wRef) * 0.94;
  const cRad = Math.hypot(cx, cy, cz);
  if (cRad > maxCurveR && cRad > 1) {
    const s = maxCurveR / cRad;
    cx *= s; cy *= s; cz *= s;
  }

  const u = 1 - t;
  const sWave = Math.sin(t * Math.PI * 2);
  const sAmp = sign2 * Math.min(58, Math.max(14, len3 * (0.052 + (h2 % 0.042))));
  const vAmp = sign1 * Math.min(34, Math.max(8, len3 * 0.032));

  const x = u * u * ax + 2 * u * t * cx + t * t * bx + px * sWave * sAmp;
  const y = u * u * ay + 2 * u * t * cy + t * t * by + sWave * vAmp;
  const z = u * u * az + 2 * u * t * cz + t * t * bz + pz * sWave * sAmp;
  return [x, y, z];
}

export function corridorArchHeight(edge, distLen) {
  if (edge.isNexusLink) return Math.min(185, Math.max(92, distLen * 0.22));
  if (edge.widthClass === "giant") return Math.min(72, Math.max(28, distLen * 0.095));
  if (edge.widthClass === "medium") return Math.min(54, Math.max(20, distLen * 0.075));
  return Math.min(40, Math.max(14, distLen * 0.06));
}

/**
 * Экструдирует скульптурный 3D-туннель Призрачной Кости вдоль 3D-кривой с каннелюрами,
 * плавным сужением-стыковкой в монументы (без раздутых «ватных палочек») и CCW-ориентацией наружу.
 */
function extrudeTube3D(pts, baseRadius, worldLen, mode, phase, wRank, boost, verts, idx, vBase, { radial = 10, taperEnds = true, fluteAmp = 0.0, ribSwell = 0.0 } = {}) {
  const nPts = pts.length;
  if (nPts < 2) return vBase;
  const ringW = radial + 1;

  // Начальный ортонормированный базис (T, N, B)
  let t0x = pts[1][0] - pts[0][0], t0y = pts[1][1] - pts[0][1], t0z = pts[1][2] - pts[0][2];
  let tl = Math.hypot(t0x, t0y, t0z) || 1;
  t0x /= tl; t0y /= tl; t0z /= tl;
  let upX = 0, upY = 1, upZ = 0;
  if (Math.abs(t0y) > 0.92) { upX = 1; upY = 0; upZ = 0; }
  // N = normalize(up × T)
  let nx = upY * t0z - upZ * t0y;
  let ny = upZ * t0x - upX * t0z;
  let nz = upX * t0y - upY * t0x;
  let nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;

  const ribCount = Math.max(3, Math.round(worldLen / (wRank > 2.5 ? 44 : 52)));

  for (let s = 0; s < nPts; s++) {
    const pPrev = pts[Math.max(0, s - 1)];
    const pNext = pts[Math.min(nPts - 1, s + 1)];
    let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
    tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;

    // Параллельный перенос N: ортогонализируем предыдущий N относительно нового T
    const dotNT = nx * tx + ny * ty + nz * tz;
    nx -= tx * dotNT; ny -= ty * dotNT; nz -= tz * dotNT;
    nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-5) {
      nx = Math.abs(ty) < 0.9 ? -tz : 1;
      ny = 0;
      nz = Math.abs(ty) < 0.9 ? tx : 0;
      nl = Math.hypot(nx, ny, nz) || 1;
    }
    nx /= nl; ny /= nl; nz /= nl;

    // B = T × N (правый ортонормированный базис)
    const bx = ty * nz - tz * ny;
    const by = tz * nx - tx * nz;
    const bz = tx * ny - ty * nx;

    const u = s / (nPts - 1);
    const e0 = Math.min(1, u / 0.08);
    const e1 = Math.min(1, (1 - u) / 0.08);
    const smoothEnd = e0 * e0 * (3 - 2 * e0) * e1 * e1 * (3 - 2 * e1);
    const endScale = taperEnds ? (0.76 + 0.24 * smoothEnd) : 1.0;
    const ribPulse = ribSwell > 0 ? Math.pow(0.5 + 0.5 * Math.cos(u * ribCount * Math.PI * 2), 4) * ribSwell * smoothEnd : 0;
    const ringRad = baseRadius * endScale * (1.0 + ribPulse);
    const p = pts[s];

    for (let r = 0; r < ringW; r++) {
      const th = r / radial;
      const a = th * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const rad = fluteAmp > 0 ? ringRad * (1.0 + fluteAmp * Math.cos(a * 4.0)) : ringRad;
      const onx = nx * ca + bx * sa;
      const ony = ny * ca + by * sa;
      const onz = nz * ca + bz * sa;
      verts.push(
        p[0] + onx * rad, p[1] + ony * rad, p[2] + onz * rad,
        onx, ony, onz,
        u, th,
        worldLen, mode, phase, wRank,
        boost
      );
    }
  }

  for (let s = 0; s < nPts - 1; s++) {
    const r0 = vBase + s * ringW;
    const r1 = r0 + ringW;
    for (let r = 0; r < radial; r++) {
      const v0 = r0 + r, v1 = v0 + 1, v2 = r1 + r, v3 = v2 + 1;
      idx.push(v0, v1, v2, v1, v3, v2);
    }
  }
  return vBase + nPts * ringW;
}

/** Построить гладкую единичную 3D-сферу для мембранных куполов узловых камер и Карманных измерений. */
function buildUnitSphereData(lat = 14, lon = 22) {
  const verts = [];
  const idx = [];
  for (let i = 0; i <= lat; i++) {
    const phi = (i / lat) * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let j = 0; j <= lon; j++) {
      const th = (j / lon) * Math.PI * 2;
      const x = sp * Math.cos(th);
      const y = cp;
      const z = sp * Math.sin(th);
      verts.push(x, y, z, x, y, z);
    }
  }
  const stride = lon + 1;
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return { vertices: new Float32Array(verts), indices: new Uint16Array(idx), count: idx.length };
}

export class WebwayHololithWebGL {
  constructor(canvas, { onRestored = null, onAssetReady = null } = {}) {
    this.canvas = canvas;
    this.onRestored = onRestored;
    this.onAssetReady = onAssetReady;
    this.gl = null;
    this.glb = null;
    this._modelMat = new Float32Array(16);
    this._wwLightDir = new Float32Array([0.52, 0.80, 0.44]);
    this._wwStarCol = new Float32Array([1.0, 0.92, 0.68]);
    this._wwHorizonStarCol = new Float32Array([0.62, 0.50, 0.30]);
    this._wwAtmoCol = new Float32Array([0.92, 0.78, 0.44]);
    this._wwBreachAtmo = new Float32Array([0.92, 0.24, 0.48]);
    this._horizonFogCol = new Float32Array([0.36, 0.27, 0.15, 0.68]);
    this._camAtmo = new Float32Array([0.95, 0.86, 0.62, 0.0]);
    this._projScratch = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
    this._fallbackNodes = [];
    this._drawOpts = {
      camEye: null,
      lightDir: this._wwLightDir,
      starCol: this._wwStarCol,
      atmoCol: this._wwAtmoCol,
      highlight: 0,
      time: 0,
      linearOutput: false,
      fogCol: null
    };
    this.ok = false;
    this.disposed = false;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this._skyTex = null;
    this._skyTexReady = false;

    this._corridorVao = null;
    this._corridorVbo = null;
    this._corridorIbo = null;
    this._corridorIdxCount = 0;
    this._ghostCorridorVao = null;
    this._ghostCorridorVbo = null;
    this._ghostCorridorIbo = null;
    this._ghostCorridorIdxCount = 0;
    this._corridorSig = "";
    this._corridorRibs = [];
    this._corridorSeals = [];

    this._volZoneVao = null;
    this._volZoneVbo = null;
    this._volZoneIbo = null;
    this._volZoneIdxCount = 0;
    this._volZoneSig = "";

    this._sphereVao = null;
    this._sphereVbo = null;
    this._sphereIbo = null;
    this._sphereCount = 0;

    this._sparkVao = null;
    this._sparkVbo = null;
    this._sparkCount = 0;

    this._auraVao = null;
    this._auraVbo = null;
    this._auraIbo = null;
    this._auraIdxCount = 0;
    this._auraSig = "";

    this._phenomVao = null;
    this._phenomVbo = null;
    this._phenomIbo = null;
    this._phenomIdxCount = 0;
    this._phenomSig = "";

    this._lineVao = null;
    this._lineVbo = null;
    this._lineVertCount = 0;
    this._lineSig = "";

    this._dustVao = null;
    this._dustVbo = null;
    this._dustCount = 0;
    this._dustSizeSig = "";

    this._bloomOk = false;
    this._bloomW = 0;
    this._bloomH = 0;
    this._sceneFbo = null;
    this._sceneTex = null;
    this._sceneDepth = null;
    this._bloomFboA = null;
    this._bloomTexA = null;
    this._bloomFboB = null;
    this._bloomTexB = null;

    this._meshGpus = new Map();
    this._onLost = ev => {
      ev.preventDefault();
      if (this.glb) this.glb.disposed = true;
      this.glb = null;
      this.gl = null;
      this.ok = false;
    };
    this._onRestored = () => { if (!this.disposed) { this._init(); this.onRestored?.(); } };
    canvas.addEventListener("webglcontextlost", this._onLost, false);
    canvas.addEventListener("webglcontextrestored", this._onRestored, false);
    this._init();
  }

  _init() {
    try {
      const gl = this.canvas.getContext("webgl2", {
        antialias: true,
        alpha: false,
        depth: true,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "high-performance"
      });
      if (!gl) { this.ok = false; return; }
      this.gl = gl;

      // Шейдерные программы
      const pBg = compileProgram(gl, FULLSCREEN_VS, WEBWAY_BG_FS);
      const pCor = compileProgram(gl, CORRIDOR_VS, CORRIDOR_FS);
      const pChm = compileProgram(gl, CHAMBER_VS, CHAMBER_FS);
      const pVz = compileProgram(gl, VOLZONE_VS, VOLZONE_FS);
      const pMon = compileProgram(gl, MONUMENT_VS, MONUMENT_FS);
      const pLn = compileProgram(gl, LINE_VS, LINE_FS);
      const pDust = compileProgram(gl, DUST_VS, DUST_FS);
      const pAura = compileProgram(gl, AURA_VS, AURA_FS);
      const pPhen = compileProgram(gl, PHENOM_VS, PHENOM_FS);
      const pSpk = compileProgram(gl, CORSPARK_VS, CORSPARK_FS);
      const pBEx = compileProgram(gl, FULLSCREEN_VS, BLOOM_EXTRACT_FS);
      const pBBl = compileProgram(gl, FULLSCREEN_VS, BLOOM_BLUR_FS);
      const pBCm = compileProgram(gl, FULLSCREEN_VS, BLOOM_COMP_FS);

      const uOf = (prog, names) => Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)]));
      this.progs = {
        bg: { prog: pBg, u: uOf(pBg, ["uCamEye", "uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY", "uHalfSize", "uTime", "uCamAtmo", "uSkyTex", "uHasSkyTex", "uShowStrata"]) },
        cor: { prog: pCor, u: uOf(pCor, ["uViewProj", "uCamEye", "uTime", "uDistScale"]) },
        chm: { prog: pChm, u: uOf(pChm, ["uViewProj", "uTranslate", "uScale", "uCamEye", "uColor", "uTime", "uStyle"]) },
        vz: { prog: pVz, u: uOf(pVz, ["uViewProj", "uCamEye", "uTime"]) },
        mon: { prog: pMon, u: uOf(pMon, ["uViewProj", "uTranslate", "uScale", "uRotY", "uCamEye", "uAlpha", "uHighlight", "uBreached"]) },
        ln: { prog: pLn, u: uOf(pLn, ["uViewProj"]) },
        dust: { prog: pDust, u: uOf(pDust, ["uViewProj", "uTime", "uDpr"]) },
        aura: { prog: pAura, u: uOf(pAura, ["uViewProj", "uTime"]) },
        phen: { prog: pPhen, u: uOf(pPhen, ["uViewProj", "uCamRight", "uCamUp", "uTime"]) },
        spk: { prog: pSpk, u: uOf(pSpk, ["uViewProj", "uTime", "uDpr"]) },
        bEx: { prog: pBEx, u: uOf(pBEx, ["uSceneTex"]) },
        bBl: { prog: pBBl, u: uOf(pBBl, ["uTex", "uDir"]) },
        bCm: { prog: pBCm, u: uOf(pBCm, ["uSceneTex", "uBloomTex", "uStrength"]) }
      };

      this.emptyVao = gl.createVertexArray();

      // Загрузка всех 11 3D-монументов в GPU
      const built = buildWebwayMonumentMeshes();
      this._meshGpus.clear();
      for (const [kind, data] of Object.entries(built)) {
        const vao = gl.createVertexArray();
        const vbo = gl.createBuffer();
        const ibo = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
        const stride = 10 * 4;
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
        this._meshGpus.set(kind, { vao, vbo, ibo, count: data.indexCount });
      }

      // 3D-сфера повышенной гладкости для голографических сфер эшелонирования и куполов узловых камер
      const sph = buildUnitSphereData(24, 48);
      this._sphereVao = gl.createVertexArray();
      this._sphereVbo = gl.createBuffer();
      this._sphereIbo = gl.createBuffer();
      this._sphereCount = sph.count;
      gl.bindVertexArray(this._sphereVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._sphereVbo);
      gl.bufferData(gl.ARRAY_BUFFER, sph.vertices, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 6 * 4, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 6 * 4, 12);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._sphereIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sph.indices, gl.STATIC_DRAW);

      // Динамические буферы твёрдых скульптурных 3D-галерей Паутины + полупрозрачных фоновых/Нексус-нитей
      const initCorVao = () => {
        const vao = gl.createVertexArray();
        const vbo = gl.createBuffer();
        const ibo = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        const cStride = 13 * 4;
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, cStride, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, cStride, 12);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, cStride, 24);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, cStride, 32);
        gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, cStride, 48);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        return { vao, vbo, ibo };
      };
      const cSolid = initCorVao();
      this._corridorVao = cSolid.vao; this._corridorVbo = cSolid.vbo; this._corridorIbo = cSolid.ibo;
      const cGhost = initCorVao();
      this._ghostCorridorVao = cGhost.vao; this._ghostCorridorVbo = cGhost.vbo; this._ghostCorridorIbo = cGhost.ibo;

      // Буфер объёмных 3D-зон Паутины (stride 12 floats: pos3, norm3, uv2, meta4)
      this._volZoneVao = gl.createVertexArray();
      this._volZoneVbo = gl.createBuffer();
      this._volZoneIbo = gl.createBuffer();
      gl.bindVertexArray(this._volZoneVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._volZoneVbo);
      const vzStride = 12 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, vzStride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, vzStride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, vzStride, 24);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, vzStride, 32);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._volZoneIbo);

      // Буфер GPU-анимированных искр душ вдоль коридоров и осыпающихся осколков тупиков (stride 13 floats)
      this._sparkVao = gl.createVertexArray();
      this._sparkVbo = gl.createBuffer();
      gl.bindVertexArray(this._sparkVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._sparkVbo);
      const spStride = 13 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, spStride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, spStride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, spStride, 24);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, spStride, 36);

      // Буфер 3D рунических кругов Аэльдари, фракционных аур и рунных печатей (stride 9 floats)
      this._auraVao = gl.createVertexArray();
      this._auraVbo = gl.createBuffer();
      this._auraIbo = gl.createBuffer();
      gl.bindVertexArray(this._auraVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._auraVbo);
      const auStride = 9 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, auStride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, auStride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, auStride, 20);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._auraIbo);

      // Буфер 3D возвышенных фракционных феноменов (Пленённые Солнца Ilmaea Друкхари, Око Варпа и др., stride 9 floats)
      this._phenomVao = gl.createVertexArray();
      this._phenomVbo = gl.createBuffer();
      this._phenomIbo = gl.createBuffer();
      gl.bindVertexArray(this._phenomVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._phenomVbo);
      const phStride = 9 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, phStride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, phStride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, phStride, 20);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._phenomIbo);

      this._lineVao = gl.createVertexArray();
      this._lineVbo = gl.createBuffer();
      gl.bindVertexArray(this._lineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._lineVbo);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 7 * 4, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 7 * 4, 12);

      // Многослойная 3D-пыльца эфира Призрачной Кости по всему объёму сферы
      this._buildDustCloud(gl, 2200, 2200);
      // PBR-рендерер высокодетализированных Meshy .glb монументов Паутины
      this.glb = new GlbMeshRenderer(gl);
      this.glb.maxTexSize = 2048;
      this.glb.onAssetReady = () => this.onAssetReady?.();
      gl.bindVertexArray(null);
      this.ok = true;
    } catch (err) {
      console.warn("warhammer-dbc | Webway WebGL2 init failed, falling back to 2D:", err);
      this.ok = false;
    }
  }

  _loadSkyPanorama(gl) {
    if (typeof fetch !== "function" || typeof createImageBitmap !== "function") return;
    const url = webwaySkyPanoramaUrl();
    if (!url) return;
    fetch(url)
      .then(res => (res.ok ? res.blob() : null))
      .then(blob => (blob && !this.disposed ? createImageBitmap(blob) : null))
      .then(bmp => {
        if (!bmp || this.disposed || !this.gl || this.gl !== gl) {
          try { bmp?.close?.(); } catch {}
          return;
        }
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
        try { bmp.close?.(); } catch {}
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.bindTexture(gl.TEXTURE_2D, null);
        if (this._skyTex) { try { gl.deleteTexture(this._skyTex); } catch {} }
        this._skyTex = tex;
        this._skyTexReady = true;
        this.onAssetReady?.();
      })
      .catch(() => { /* fallback procedural sky dome stays active */ });
  }

  _buildDustCloud(gl, w, h) {
    const sig = `${w}x${h}`;
    if (sig === this._dustSizeSig && this._dustVao) return;
    this._dustSizeSig = sig;
    const N = 820;
    const buf = new Float32Array(N * 6);
    const R = webwaySphereRadius({ width: w, height: h });
    let s = 133791;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < N; i++) {
      const layerRoll = rnd();
      const kind = layerRoll < 0.28 ? 2.0 : (layerRoll < 0.56 ? 1.0 : 0.0);
      // Сферическое 3D-облако пылинок внутри и вокруг голографического шара
      const theta = rnd() * Math.PI * 2;
      const cosP = rnd() * 2 - 1;
      const sinP = Math.sqrt(Math.max(0, 1 - cosP * cosP));
      const rad = R * (0.15 + 1.08 * Math.cbrt(rnd()));
      buf[i * 6 + 0] = sinP * Math.cos(theta) * rad;
      buf[i * 6 + 1] = cosP * rad;
      buf[i * 6 + 2] = sinP * Math.sin(theta) * rad;
      buf[i * 6 + 3] = (kind > 1.5 ? 2.6 : 2.1) + rnd() * 4.2;
      buf[i * 6 + 4] = rnd();
      buf[i * 6 + 5] = kind;
    }
    if (!this._dustVao) this._dustVao = gl.createVertexArray();
    if (!this._dustVbo) this._dustVbo = gl.createBuffer();
    this._dustCount = N;
    gl.bindVertexArray(this._dustVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._dustVbo);
    gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 6 * 4, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 6 * 4, 12);
    gl.bindVertexArray(null);
  }

  _syncCorridors(W, view, state) {
    const gl = this.gl;
    if (!gl) return;
    const cw = W.width || 2400, ch = W.height || 1500;
    const selId = state.sel?.kind === "edge" ? state.sel.id : "";
    const hovId = state.hover?.kind === "edge" ? state.hover.id : "";
    const L = state.layers || {};
    const showArt = L.arterial !== false;
    const showSec = L.secondary !== false;
    const showBrk = L.breached !== false;
    const layerTag = `${showArt ? 1 : 0}${showSec ? 1 : 0}${showBrk ? 1 : 0}`;
    const fastKey = state.geomKey ? `${state.geomKey}|${selId}|${hovId}|${layerTag}` : "";
    if (fastKey && fastKey === this._corridorSig) return;

    const pathSet = state.pathEdgeSet || new Set(state.pathResult?.edgeIds || []);
    const intelSet = state.intelHighlight?.edgeIds || null;
    const sig = fastKey || (
      `${cw}x${ch}|${layerTag}|${selId}|${hovId}|${[...pathSet].join(",")}|${intelSet ? [...intelSet].join(",") : ""}|`
      + view.edges.map(e => `${e.id}:${e.a}:${e.b}:${e.widthClass}:${e.stability}:${e.isNexusLink ? 1 : 0}:${e.bend || 0}`).join(";")
      + "|" + view.nodes.map(n => `${n.id}:${n.x}:${n.y}:${n.z ?? ""}:${n.kind}:${n.owner || ""}`).join(";")
    );
    if (sig === this._corridorSig) return;
    this._corridorSig = sig;

    const byId = new Map(view.nodes.map(n => [n.id, n]));
    const verts = [];
    const idx = [];
    const gVerts = [];
    const gIdx = [];
    const sparks = [];
    const ribs = [];
    const seals = [];
    const SEGS = 30;
    let vBase = 0;
    let gBase = 0;

    // Извлечение правого ортонормированного базиса (N, B, T) на узле s кривой Безье для 3D-рёбер и печатей
    const pushFrameAt = (targetArr, pts, sIdx, scale, extra) => {
      const i0 = Math.max(0, sIdx - 1), i1 = Math.min(pts.length - 1, sIdx + 1);
      let tx = pts[i1][0] - pts[i0][0], ty = pts[i1][1] - pts[i0][1], tz = pts[i1][2] - pts[i0][2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      let upX = 0, upY = 1, upZ = 0;
      if (Math.abs(ty) > 0.92) { upX = 1; upY = 0; upZ = 0; }
      let nx = upY * tz - upZ * ty;
      let ny = upZ * tx - upX * tz;
      let nz = upX * ty - upY * tx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny;
      const by = tz * nx - tx * nz;
      const bz = tx * ny - ty * nx;
      const p = pts[sIdx];
      targetArr.push({ px: p[0], py: p[1], pz: p[2], nx, ny, nz, bx, by, bz, tx, ty, tz, scale, ...extra });
    };

    // 1. Игровые 3D-галереи Призрачной Кости по всему объёму сферы (с фильтрами слоёв Артерии / Ветви / Прорывы)
    for (let ei = 0; ei < view.edges.length; ei++) {
      const e = view.edges[ei];
      const nA = byId.get(e.a), nB = byId.get(e.b);
      if (!nA || !nB) continue;
      const inPath = pathSet.has(e.id);
      const isSel = selId === e.id;
      if (!inPath && !isSel) {
        if (e.stability === "breached" && !showBrk) continue;
        if (!e.isNexusLink && e.stability !== "breached") {
          if (e.widthClass === "giant" && !showArt) continue;
          if (e.widthClass !== "giant" && !showSec) continue;
        }
      }
      const distLen = Math.hypot(nB.x - nA.x, nB.y - nA.y);
      const archH = corridorArchHeight(e, distLen);
      const inIntel = Boolean(intelSet?.has(e.id));
      const isHov = hovId === e.id;

      let mode = 0;
      if (inPath) mode = 4;
      else if (inIntel) mode = 5;
      else if (e.isNexusLink) mode = 3;
      else if (e.stability === "breached") mode = 1;
      else if (e.stability === "sealed") mode = 2;

      const wRank = e.isNexusLink
        ? 0
        : (e.widthClass === "giant" ? 3 : (e.widthClass === "medium" ? 2 : 1));
      const baseRad = e.isNexusLink
        ? 2.1
        : e.widthClass === "giant"
          ? 10.2
          : e.widthClass === "medium"
            ? 5.5
            : 2.7;
      const radius = inPath ? (e.isNexusLink ? 3.8 : Math.max(baseRad, 7.2)) : baseRad;
      const boost = isSel ? 1.0 : (isHov ? 0.55 : (inPath ? 0.45 : 0));
      const phase = ((ei * 0.371) % 1);

      const pts = [];
      for (let s = 0; s <= SEGS; s++) {
        pts.push(corridor3DPoint(nA, nB, e.bend, archH, s / SEGS, cw, ch));
      }
      const worldLen = Math.hypot(distLen, nodeWorldY(nB, W) - nodeWorldY(nA, W));
      if (mode === 1 || mode === 2) {
        // Тёмные прорывы Варпа и запечатанные пути пишутся с плотным контрастом в основной буфер
        vBase = extrudeTube3D(pts, radius, worldLen, mode, phase, wRank, boost, verts, idx, vBase, {
          radial: e.widthClass === "narrow" ? 8 : 10,
          taperEnds: true,
          fluteAmp: 0.0,
          ribSwell: 0.0
        });
      } else {
        // Все сияющие полые голографические артерии (золото / бирюза / лазурь / маршрут / Нексус) — в светящийся полупрозрачный проход!
        gBase = extrudeTube3D(pts, radius, worldLen, mode, phase, wRank, boost, gVerts, gIdx, gBase, {
          radial: e.widthClass === "giant" ? 12 : (e.widthClass === "medium" ? 10 : 8),
          taperEnds: !e.isNexusLink,
          fluteAmp: 0.0,
          ribSwell: e.widthClass === "giant" ? 0.045 : 0.0
        });
      }

      // Спиральные нейронные капиллярные нити, органично оплетающие гигантские и средние артерии!
      if (!e.isNexusLink && e.stability !== "sealed" && (e.widthClass === "giant" || e.widthClass === "medium") && worldLen > 165) {
        const strandCnt = e.widthClass === "giant" ? 2 : 1;
        const tRank = e.stability === "breached" ? 0.0 : (e.widthClass === "giant" ? 3.0 : 2.0);
        const orbitR = radius * 1.48;
        const turns = e.widthClass === "giant" ? 2.1 : 1.5;
        for (let st = 0; st < strandCnt; st++) {
          const tPts = [];
          const stOff = st * Math.PI + ei * 1.1;
          for (let s = 0; s <= SEGS; s++) {
            const p = pts[s];
            const p0 = pts[Math.max(0, s - 1)], p1 = pts[Math.min(SEGS, s + 1)];
            let tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2];
            const tl = Math.hypot(tx, ty, tz) || 1;
            tx /= tl; ty /= tl; tz /= tl;
            let ux = 0, uy = 1, uz = 0;
            if (Math.abs(ty) > 0.92) { ux = 1; uy = 0; uz = 0; }
            let nx = uy * tz - uz * ty, ny = uz * tx - ux * tz, nz = ux * ty - uy * tx;
            const nl = Math.hypot(nx, ny, nz) || 1;
            nx /= nl; ny /= nl; nz /= nl;
            const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
            const u = s / SEGS;
            const env = Math.sin(u * Math.PI);
            const ang = u * Math.PI * 2 * turns + stOff;
            const ca = Math.cos(ang) * orbitR * env, sa = Math.sin(ang) * orbitR * env;
            tPts.push([p[0] + nx * ca + bx * sa, p[1] + ny * ca + by * sa, p[2] + nz * ca + bz * sa]);
          }
          gBase = extrudeTube3D(tPts, e.widthClass === "giant" ? 1.45 : 1.10, worldLen, 7.0, (phase + st * 0.4) % 1, tRank, 0.0, gVerts, gIdx, gBase, {
            radial: 5,
            taperEnds: false
          });
        }
      }

      // 3D-Печати Провидцев на запечатанных коридорах (остальные коридоры остаются плавными органическими трубами!)
      if (!e.isNexusLink && worldLen > 140 && e.stability === "sealed") {
        const sealScale = Math.max(8.2, radius * 1.12);
        pushFrameAt(seals, pts, Math.round(SEGS * 0.50), sealScale, { breached: false });
        if (worldLen > 340) {
          pushFrameAt(seals, pts, Math.round(SEGS * 0.30), sealScale * 0.90, { breached: false });
          pushFrameAt(seals, pts, Math.round(SEGS * 0.70), sealScale * 0.90, { breached: false });
        }
      }

      // GPU-анимированные 3D-искры потока психической энергии, синхронизированные с органической кривой!
      const pStart = pts[0];
      const pMid = pts[Math.round(SEGS * 0.5)];
      const pEnd = pts[SEGS];
      // Контрольная точка Безье проходит строго через pMid: C = 2*pMid - 0.5*(pStart + pEnd)
      const cx = 2 * pMid[0] - 0.5 * (pStart[0] + pEnd[0]);
      const cy = 2 * pMid[1] - 0.5 * (pStart[1] + pEnd[1]);
      const cz = 2 * pMid[2] - 0.5 * (pStart[2] + pEnd[2]);
      const sparkCnt = inPath ? 6 : (e.widthClass === "giant" ? 5 : (e.stability === "sealed" ? 2 : 3));
      const sparkMode = inPath ? 4 : (inIntel ? 5 : (mode === 0 ? (wRank >= 2.5 ? 0 : 5) : mode));
      const baseSpeed = e.stability === "sealed" ? 0.05 : (inPath ? 0.24 : (e.stability === "breached" ? 0.16 : 0.12));
      const baseSz = e.widthClass === "giant" ? 6.6 : (inPath ? 6.8 : 4.6);
      for (let k = 0; k < sparkCnt; k++) {
        const dir = (k % 2 === 0 || inPath) ? 1 : -1;
        const pA = dir > 0 ? pStart : pEnd;
        const pB = dir > 0 ? pEnd : pStart;
        const ph = (phase + k / sparkCnt) % 1;
        sparks.push(
          pA[0], pA[1], pA[2],
          cx, cy, cz,
          pB[0], pB[1], pB[2],
          baseSpeed * (0.82 + ((k * 0.29) % 0.36)), ph, baseSz * (0.85 + ((k * 0.19) % 0.35)), sparkMode
        );
      }
    }

    // Осыпающиеся в бездну осколки психокости на краю видимых Тупиков + спиральные 3D-вихри Прорывов Варпа!
    for (let ni = 0; ni < view.nodes.length; ni++) {
      const n = view.nodes[ni];
      if (n._maskedDeadEnd) continue;
      const wx = n.x - cw * 0.5, wy = nodeWorldY(n, W) + 8, wz = n.y - ch * 0.5;
      if (n.deadEnd) {
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2 + ni * 0.7;
          const rad = 26 + (k % 4) * 16;
          sparks.push(
            wx, wy, wz,
            Math.cos(ang) * rad, 6 + (k % 3) * 10, Math.sin(ang) * rad,
            -Math.sin(ang), 0.4, Math.cos(ang),
            0.16 + (k % 3) * 0.05, (k / 12 + ni * 0.17) % 1, 5.4 + (k % 3) * 1.4, 6.0
          );
        }
      }
      if (showBrk && (n.kind === "warpRift" || (n.stability === "breached" && n.owner === "daemons"))) {
        // 24 спиральных фиолетово-чёрных частиц вихря Варп-прорыва вокруг разлома!
        for (let k = 0; k < 24; k++) {
          const ph = (k / 24 + ni * 0.13) % 1;
          const swirlDir = (k % 2 === 0) ? 1.0 : -1.0;
          const tilt = ((k % 5) - 2) * 0.34;
          sparks.push(
            wx, wy + 10, wz,
            52 + (k % 4) * 18, swirlDir, tilt,
            (k / 24) * Math.PI * 2, 22 + (k % 3) * 10, (k % 3) / 3,
            0.14 + (k % 4) * 0.04, ph, 5.2 + (k % 3) * 2.1, 7.0
          );
        }
      }
    }
    if (showBrk) {
      for (let zi = 0; zi < (view.zones || []).length; zi++) {
        const z = view.zones[zi];
        if (z.kind !== "warpTear") continue;
        const wx = z.x - cw * 0.5, wz = z.y - ch * 0.5, wy = zoneWorldY(z, view.nodes, W);
        const rad = Math.min(180, Math.max(70, ((z.rx || 180) + (z.ry || 150)) * 0.42));
        for (let k = 0; k < 22; k++) {
          sparks.push(
            wx, wy, wz,
            rad, (k % 2 === 0) ? 1.0 : -1.0, ((k % 5) - 2) * 0.28,
            (k / 22) * Math.PI * 2 + zi, 34, (k % 3) / 3,
            0.10 + (k % 3) * 0.035, (k / 22 + zi * 0.19) % 1, 6.0 + (k % 3) * 2.2, 7.0
          );
        }
      }
    }

    this._corridorRibs = ribs;
    this._corridorSeals = seals;

    gl.bindVertexArray(this._corridorVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._corridorVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._corridorIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.DYNAMIC_DRAW);
    this._corridorIdxCount = idx.length;

    gl.bindVertexArray(this._ghostCorridorVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._ghostCorridorVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gVerts), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._ghostCorridorIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(gIdx), gl.DYNAMIC_DRAW);
    this._ghostCorridorIdxCount = gIdx.length;

    gl.bindVertexArray(this._sparkVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._sparkVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sparks), gl.DYNAMIC_DRAW);
    this._sparkCount = Math.floor(sparks.length / 13);
    gl.bindVertexArray(null);
  }

  /** Сборка истинных объёмных 3D-зон (3 пересекающихся 3D-слоя облаков/разломов/кристаллов вокруг реальной высоты ветвей). */
  _syncVolZones(W, view, state = null) {
    const gl = this.gl;
    if (!gl) return;
    const cw = W.width || 2400, ch = W.height || 1500;
    const selZ = state?.sel?.kind === "zone" ? state.sel.id : "";
    const L = state?.layers || {};
    const showBrk = L.breached !== false;
    const showRings = L.rings !== false;
    const zones = view.zones || [];
    const sig = `${cw}x${ch}|${selZ}|${showBrk ? 1 : 0}${showRings ? 1 : 0}|` + zones.map(z => `${z.id}:${z.x}:${z.y}:${z.z ?? ""}:${z.rx}:${z.ry}:${z.rot || 0}:${z.kind}`).join(";");
    if (sig === this._volZoneSig) return;
    this._volZoneSig = sig;

    const verts = [];
    const idx = [];
    let base = 0;

    const pushPlane = (cx, cy, cz, uAxis, vAxis, norm, kindId, isSel, phase, sliceId) => {
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [cu, cv] of corners) {
        verts.push(
          cx + uAxis[0] * cu + vAxis[0] * cv,
          cy + uAxis[1] * cu + vAxis[1] * cv,
          cz + uAxis[2] * cu + vAxis[2] * cv,
          norm[0], norm[1], norm[2],
          cu, cv,
          kindId, isSel, phase, sliceId
        );
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      base += 4;
    };

    for (let zi = 0; zi < zones.length; zi++) {
      const z = zones[zi];
      if (!showBrk && (z.kind === "warpTear" || z.kind === "breached")) continue;
      const wx = z.x - cw * 0.5;
      const wz = z.y - ch * 0.5;
      const rx = Math.max(80, z.rx || 200) * 1.15;
      const ry = Math.max(80, z.ry || 160) * 1.15;
      const rot = z.rot || 0;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const kindId = ZONE_KIND_ID[z.kind] || 2;
      const isSel = z.id === selZ ? 1.0 : 0.0;
      const ph = (zi * 0.431) % 1;

      // Вычисляем 3D-высоту центра зоны по узлам внутри неё (единая формула с 2D-картушами!)
      const wy = zoneWorldY(z, view.nodes, W);

      // Слой 0: горизонтальное сечение на высоте wy
      const u0 = [cr * rx, 0, sr * rx];
      const v0 = [-sr * ry, 0, cr * ry];
      pushPlane(wx, wy, wz, u0, v0, [0, 1, 0], kindId, isSel, ph, 0.0);

      // Слой 1: наклонная 3D-плоскость +36° вокруг оси зоны (создаёт живой 3D-объём при любом наклоне камеры!)
      const tilt = 0.62;
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      const v1 = [-sr * ry * ct, ry * st * 0.72, cr * ry * ct];
      const n1 = [sr * st, ct, -cr * st];
      pushPlane(wx, wy + 8, wz, u0, v1, n1, kindId, isSel, ph + 0.33, 1.0);

      // Слой 2: ортогональная наклонная 3D-плоскость -36° вокруг второй оси зоны
      const u2 = [cr * rx * ct, -rx * st * 0.72, sr * rx * ct];
      const n2 = [cr * st, ct, sr * st];
      pushPlane(wx, wy - 8, wz, u2, v0, n2, kindId, isSel, ph + 0.67, 2.0);
    }

    // Три грандиозные невесомые наклонные рунные орбиты, опоясывающие внешнюю хрустальную сферу Паутины!
    if (showRings) {
      const sphR = webwaySphereRadius(W);
      const addOrbitalRuneBand = (rad, tiltX, tiltZ, phase, sliceId) => {
        const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
        const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
        const uA = [cz * rad, sz * rad, 0];
        const vA = [sx * sz * rad, -sx * cz * rad, cx * rad];
        const nA = [-cx * sz, cx * cz, sx];
        pushPlane(0, 0, 0, uA, vA, nA, 7.0, 0.0, phase, sliceId);
      };
      addOrbitalRuneBand(sphR * 1.10, 0.13, 0.04, 0.12, 0.0);
      addOrbitalRuneBand(sphR * 1.16, -0.36, 0.22, 0.58, 1.0);
      addOrbitalRuneBand(sphR * 1.22, 0.28, -0.32, 0.34, 2.0);
    }

    gl.bindVertexArray(this._volZoneVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._volZoneVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._volZoneIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.DYNAMIC_DRAW);
    this._volZoneIdxCount = idx.length;
    gl.bindVertexArray(null);
  }

  _syncAurasAndPhenomena(W, view, state = null) {
    const gl = this.gl;
    if (!gl) return;
    const cw = W.width || 2400, ch = W.height || 1500;
    const selN = state?.sel?.kind === "node" ? state.sel.id : "";
    const sig = (state?.geomKey ? `${state.geomKey}|${selN}` : "")
      || (`${cw}x${ch}|${selN}|`
        + view.nodes.map(n => `${n.id}:${n.x}:${n.y}:${n.z ?? ""}:${n.kind}:${n.owner || ""}:${n.stability}:${n._maskedDeadEnd ? 1 : 0}`).join(";")
        + "|" + view.edges.filter(e => e.stability === "sealed").map(e => `${e.id}:${e.a}:${e.b}:${e.bend || 0}`).join(";"));
    if (sig === this._auraSig) return;
    this._auraSig = sig;
    this._phenomSig = sig;

    const aVerts = [];
    const aIdx = [];
    let aBase = 0;
    const pushFloorQuad = (wx, wy, wz, rad, style, ownerId, phase, emp) => {
      aVerts.push(
        wx - rad, wy, wz - rad, -1, -1, style, ownerId, phase, emp,
        wx + rad, wy, wz - rad, +1, -1, style, ownerId, phase, emp,
        wx + rad, wy, wz + rad, +1, +1, style, ownerId, phase, emp,
        wx - rad, wy, wz + rad, -1, +1, style, ownerId, phase, emp
      );
      aIdx.push(aBase, aBase + 1, aBase + 2, aBase, aBase + 2, aBase + 3);
      aBase += 4;
    };

    const pVerts = [];
    const pIdx = [];
    let pBase = 0;
    const pushPhenom = (wx, wy, wz, kind, size, phase, bobAmp) => {
      pVerts.push(
        wx, wy, wz, -1, -1, kind, size, phase, bobAmp,
        wx, wy, wz, +1, -1, kind, size, phase, bobAmp,
        wx, wy, wz, +1, +1, kind, size, phase, bobAmp,
        wx, wy, wz, -1, +1, kind, size, phase, bobAmp
      );
      pIdx.push(pBase, pBase + 1, pBase + 2, pBase, pBase + 2, pBase + 3);
      pBase += 4;
    };

    const byId = view._nodeMap || new Map(view.nodes.map(n => [n.id, n]));
    for (let i = 0; i < view.nodes.length; i++) {
      const n = view.nodes[i];
      if (n._maskedDeadEnd) continue;
      const wx = n.x - cw * 0.5;
      const wz = n.y - ch * 0.5;
      const wy = nodeWorldY(n, W);
      const sc = nodeWorldScale(n);
      const emp = n.id === selN ? 1.0 : 0.0;
      const ph = (i * 0.618034) % 1;
      const ownerId = nodeFactionAuraId(n);
      // Рунические круги и фракционные ауры парят прямо ПОД пьедесталом каждого монумента на его истинной 3D-высоте!
      const ringY = wy - sc * 0.22;

      if (n.kind === "nexus") {
        pushFloorQuad(wx, ringY, wz, 112, 1.0, ownerId, ph, emp);
      } else if (n.kind === "webwayGate") {
        pushFloorQuad(wx, ringY, wz, 62, 2.0, ownerId, ph, emp);
      } else if (n.kind === "special") {
        pushFloorQuad(wx, ringY, wz, 82, 3.0, ownerId, ph, emp);
      } else if (n.kind === "terminal") {
        pushFloorQuad(wx, ringY, wz, 54, 4.0, ownerId, ph, emp);
      } else if (n.kind === "warpRift") {
        pushFloorQuad(wx, ringY, wz, 72, 7.0, ownerId, ph, emp);
      }

      if (ownerId > 0 && n.kind !== "warpRift") {
        const fRad = n.kind === "city" || n.kind === "nexus" ? 94 : (n.kind === "special" || n.kind === "pocket" ? 78 : 64);
        pushFloorQuad(wx, ringY - 1.5, wz, fRad, 5.0, ownerId, ph + 0.25, emp);
      }

      if (n.stability === "sealed") {
        pushFloorQuad(wx, wy + 2.0, wz, sc * 1.9, 6.0, 0, ph, emp);
      }

      if (ownerId === 2 && (n.kind === "city" || n.kind === "hub" || n.kind === "pocket" || n.kind === "special" || n.kind === "warpRift")) {
        pushPhenom(wx, wy + sc * 2.05, wz, 2.0, n.kind === "city" ? 40 : 32, ph, 3.0);
      } else if (ownerId === 3 && (n.kind === "city" || n.kind === "hub" || n.kind === "pocket" || n.kind === "special" || n.kind === "dolmenGate")) {
        pushPhenom(wx, wy + sc * 2.1, wz, 3.0, 32, ph, 2.2);
      } else if (ownerId === 4 && (n.kind === "city" || n.kind === "hub" || n.kind === "pocket" || n.kind === "special")) {
        pushPhenom(wx, wy + sc * 2.0, wz, 4.0, 34, ph, 3.8);
      } else if (ownerId === 5 && (n.kind === "city" || n.kind === "hub" || n.kind === "special")) {
        pushPhenom(wx, wy + sc * 2.15, wz, 5.0, 26, ph, 2.6);
      }
    }

    // Огненные Рунные Печати Провидцев прямо в центре каждого Запечатанного 3D-туннеля!
    for (let ei = 0; ei < view.edges.length; ei++) {
      const e = view.edges[ei];
      if (e.stability !== "sealed" || e.isNexusLink) continue;
      const nA = byId.get(e.a), nB = byId.get(e.b);
      if (!nA || !nB) continue;
      const distLen = Math.hypot(nB.x - nA.x, nB.y - nA.y);
      const archH = corridorArchHeight(e, distLen);
      const mid = corridor3DPoint(nA, nB, e.bend, archH, 0.5, cw, ch);
      const wardR = e.widthClass === "giant" ? 36 : (e.widthClass === "medium" ? 28 : 22);
      pushFloorQuad(mid[0], mid[1] + 2.0, mid[2], wardR, 6.0, 0, (ei * 0.29) % 1, 0.4);
    }

    gl.bindVertexArray(this._auraVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._auraVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(aVerts), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._auraIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(aIdx), gl.DYNAMIC_DRAW);
    this._auraIdxCount = aIdx.length;

    gl.bindVertexArray(this._phenomVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._phenomVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pVerts), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._phenomIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(pIdx), gl.DYNAMIC_DRAW);
    this._phenomIdxCount = pIdx.length;
    gl.bindVertexArray(null);
  }

  _computeCamAtmo(cam, W, zones) {
    const out = this._camAtmo;
    out[0] = 0.95; out[1] = 0.86; out[2] = 0.62; out[3] = 0.0;
    if (!zones?.length) return;
    const cw = W.width || 2400, ch = W.height || 1500;
    const cx = cam.tx, cz = cam.tz;
    let bestW = 0;
    let rAcc = 0, gAcc = 0, bAcc = 0, aAcc = 0;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const zx = z.x - cw * 0.5, zz = z.y - ch * 0.5;
      const rx = Math.max(120, z.rx || 200), ry = Math.max(120, z.ry || 160);
      const dx = (cx - zx) / rx, dz = (cz - zz) / ry;
      const d = Math.hypot(dx, dz);
      if (d > 1.85) continue;
      const w = Math.max(0, 1 - d / 1.85);
      const w2 = w * w;
      const rgb = ZONE_CAM_ATMO_RGB[z.kind] || ZONE_CAM_ATMO_RGB.breached;
      rAcc += rgb[0] * w2;
      gAcc += rgb[1] * w2;
      bAcc += rgb[2] * w2;
      aAcc += rgb[3] * w2;
      bestW += w2;
    }
    if (bestW > 0.02) {
      const zoomGain = Math.max(0.25, Math.min(1.0, 1.35 - cam.dist / 2600));
      out[0] = rAcc / bestW;
      out[1] = gAcc / bestW;
      out[2] = bAcc / bestW;
      out[3] = Math.min(0.36, (aAcc / bestW) * zoomGain * Math.min(1.0, bestW));
    }
  }

  /** Скульптурные 3D-формы Blender & Meshy: печати Провидцев, клетки Илмеа, астролябии и пилоны Некронов. */
  _renderSculptedProps(cam, W, cw, ch, view, timeSec, drawOpts) {
    if (!this.glb || this.glb.disposed) return;
    const proj = this._projScratch;
    const useLod = cam.dist > 1450;
    const drawProp = (key, mat, atmo, hi = 0.0) => {
      const pUrl = webwayGlbUrl(key, { lod: useLod });
      const aUrl = webwayGlbUrl(key, { lod: !useLod });
      drawOpts.fogCol = null;
      drawOpts.atmoCol = atmo;
      drawOpts.highlight = hi;
      let ok = pUrl ? this.glb.draw(pUrl, cam.viewProj, mat, drawOpts) : false;
      if (!ok && aUrl && this.glb.cache.get(aUrl)?.state === "ready") {
        ok = this.glb.draw(aUrl, cam.viewProj, mat, drawOpts);
      }
      return ok;
    };

    // 1. 3D Рунные Печати Провидцев, физически запирающие Запечатанные коридоры
    for (let i = 0; i < this._corridorSeals.length; i++) {
      const s = this._corridorSeals[i];
      cam.projectWorld(s.px, s.py, s.pz, proj);
      if (!proj.visible) continue;
      composeBasisMat4(s.px, s.py, s.pz, s.nx, s.ny, s.nz, s.bx, s.by, s.bz, s.tx, s.ty, s.tz, s.scale, this._modelMat);
      drawProp("sealWard", this._modelMat, this._wwAtmoCol, 0.34);
    }

    // 3. 3D Пленённые Тёмные Солнца Илмеа (над владениями Друкхари), 3D портальные кольца у Врат и кольца Нексусов
    for (let i = 0; i < view.nodes.length; i++) {
      const n = view.nodes[i];
      if (n._maskedDeadEnd) continue;
      const wx = n.x - cw * 0.5;
      const wz = n.y - ch * 0.5;
      const wy = nodeWorldY(n, W) + Math.sin(timeSec * 1.15 + i * 1.37) * 2.2;
      const sc = nodeWorldScale(n);
      const ownerId = nodeFactionAuraId(n);

      if (n.kind === "webwayGate") {
        // Резной портальный обруч Призрачной Кости у основания Врат в Материум
        cam.projectWorld(wx, wy, wz, proj);
        if (proj.visible) {
          composeTiltedMat4(wx, wy + sc * 0.15, wz, (i * 0.85) + timeSec * 0.06, Math.PI * 0.5, 0.0, sc * 1.15, this._modelMat);
          drawProp("tunnelRib", this._modelMat, FACTION_ATMO_RGB[5], 0.22);
        }
      }

      if (ownerId === 1) {
        // Вращающаяся 3D-клетка Дайсона с Тёмным Солнцем Илмеа (Meshy 7.1)
        const sx = wx + sc * 1.15, sy = wy + sc * 2.55, sz = wz - sc * 0.55;
        cam.projectWorld(sx, sy, sz, proj);
        if (proj.visible) {
          const sunSc = n.kind === "city" || n.kind === "pocket" ? 28 : 22;
          composeTiltedMat4(sx, sy, sz, timeSec * 0.42 + i, 0.36 + Math.sin(timeSec * 0.6 + i) * 0.18, 0.24, sunSc, this._modelMat);
          drawProp("ilmaeaCage", this._modelMat, FACTION_ATMO_RGB[1], 0.32);
        }
      }

      if (n.kind === "nexus") {
        // Двойные встречно-вращающиеся 3D золотые кольца-астролябии Blender вокруг Нексус-Собора
        cam.projectWorld(wx, wy + sc * 0.8, wz, proj);
        if (proj.visible) {
          composeTiltedMat4(wx, wy + sc * 0.82, wz, timeSec * 0.24 + i, 0.34, 0.18, sc * 2.42, this._modelMat);
          drawProp("astrolabeRing", this._modelMat, this._wwAtmoCol, 0.28);
          composeTiltedMat4(wx, wy + sc * 0.82, wz, -timeSec * 0.19 + i + 1.1, -0.44, 0.36, sc * 2.02, this._modelMat);
          drawProp("astrolabeRing", this._modelMat, FACTION_ATMO_RGB[5], 0.24);
        }
      }

      if (n.stability === "sealed") {
        cam.projectWorld(wx, wy + sc * 0.4, wz, proj);
        if (proj.visible) {
          composeTiltedMat4(wx, wy + sc * 0.45, wz, timeSec * 0.35 + i, Math.PI * 0.5, 0.0, sc * 1.38, this._modelMat);
          drawProp("sealWard", this._modelMat, this._wwAtmoCol, 0.36);
        }
      }
    }

    // 4. 3D-формы зон: Чёрнокаменные Пилоны Некронов в Полях Безмолвия и гигантские 3D-астролябии в Полях Лабиринта!
    const zones = view.zones || [];
    for (let zi = 0; zi < zones.length; zi++) {
      const z = zones[zi];
      const wx = z.x - cw * 0.5;
      const wz = z.y - ch * 0.5;
      const wy = zoneWorldY(z, view.nodes, W);
      const rAvg = Math.max(90, ((z.rx || 200) + (z.ry || 160)) * 0.5);

      if (z.kind === "necronNull") {
        // Триада 3D Чёрнокаменных Пилонов Безмолвия по периметру зоны Некронов
        const ringR = rAvg * 0.68;
        for (let pi = 0; pi < 3; pi++) {
          const ang = (pi / 3) * Math.PI * 2 + (z.rot || 0) + zi * 0.7;
          const px = wx + Math.cos(ang) * ringR;
          const pz = wz + Math.sin(ang) * ringR;
          const py = wy - 18 + Math.sin(timeSec * 0.9 + pi * 2.1 + zi) * 4.5;
          cam.projectWorld(px, py + 24, pz, proj);
          if (!proj.visible) continue;
          composeModelMat4(px, py, pz, -ang + timeSec * 0.08, 28, this._modelMat);
          drawProp("necronPylon", this._modelMat, FACTION_ATMO_RGB[3], 0.25);
        }
      } else if (z.kind === "labyrinthField") {
        // Парящее наклонное 3D золотое кольцо-астролябия, охватывающее Поле Лабиринта
        cam.projectWorld(wx, wy, wz, proj);
        if (proj.visible) {
          const ringSc = Math.min(220, Math.max(95, rAvg * 0.74));
          composeTiltedMat4(wx, wy + 6, wz, timeSec * 0.14 + zi, 0.42, -0.26, ringSc, this._modelMat);
          drawProp("astrolabeRing", this._modelMat, this._wwAtmoCol, 0.22);
        }
      }
    }
  }

  /** Полупрозрачные 3D-мембранные сферы вокруг Узловых Камер и 3 вложенные сферы эшелонирования Паутины. */
  _renderChamberMembranes(cam, W, cw, ch, view, timeSec, showStrata = true) {
    if (!this._sphereVao || !this._sphereCount) return;
    const gl = this.gl;
    const chm = this.progs.chm;
    const proj = this._projScratch;
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(chm.prog);
    gl.uniformMatrix4fv(chm.u.uViewProj, false, cam.viewProj);
    gl.uniform3fv(chm.u.uCamEye, cam.eye);
    gl.uniform1f(chm.u.uTime, timeSec);
    gl.bindVertexArray(this._sphereVao);

    for (let i = 0; i < view.nodes.length; i++) {
      const n = view.nodes[i];
      if (n._maskedDeadEnd) continue;
      const showChamber = n.kind === "pocket" || n.kind === "nexus" || n.kind === "city" || n.kind === "special";
      if (!showChamber) continue;
      const wx = n.x - cw * 0.5;
      const wz = n.y - ch * 0.5;
      const wy = nodeWorldY(n, W) + Math.sin(timeSec * 1.15 + i * 1.37) * 2.2;
      const sc = nodeWorldScale(n);
      cam.projectWorld(wx, wy + sc * 0.6, wz, proj);
      if (!proj.visible) continue;

      const rad = n.kind === "nexus" ? sc * 2.55 : (n.kind === "pocket" ? sc * 2.45 : sc * 2.25);
      const ownerId = nodeFactionAuraId(n);
      let r = 0.96, g = 0.84, b = 0.48, a = 0.66, style = 0.0;
      if (n.kind === "pocket") { r = 0.78; g = 0.54; b = 1.00; a = 0.88; style = 1.0; }
      else if (ownerId === 1) { r = 0.66; g = 0.24; b = 0.96; a = 0.80; style = 2.0; }
      else if (ownerId === 2 || n.stability === "breached") { r = 0.96; g = 0.22; b = 0.44; a = 0.78; style = 2.0; }
      else if (ownerId === 3) { r = 0.18; g = 0.94; b = 0.56; a = 0.76; style = 3.0; }
      else if (ownerId === 4) { r = 0.72; g = 0.94; b = 1.00; a = 0.78; style = 1.0; }
      else if (n.kind === "nexus") { r = 1.00; g = 0.90; b = 0.56; a = 0.68; style = 0.0; }

      gl.uniform3f(chm.u.uTranslate, wx, wy + sc * 0.75, wz);
      gl.uniform1f(chm.u.uScale, rad);
      gl.uniform4f(chm.u.uColor, r, g, b, a);
      gl.uniform1f(chm.u.uStyle, style);
      gl.drawElements(gl.TRIANGLES, this._sphereCount, gl.UNSIGNED_SHORT, 0);
    }

    // 3 вложенные полупрозрачные голографические сферы эшелонирования, охватывающие всю Паутину!
    if (showStrata) {
      gl.disable(gl.CULL_FACE);
      const sphR = webwaySphereRadius(W);
      gl.uniform3f(chm.u.uTranslate, 0.0, 0.0, 0.0);
      gl.uniform1f(chm.u.uStyle, 4.0);
      // Ядро Паутины (внутренняя сфера эшелона 3)
      gl.uniform1f(chm.u.uScale, sphR * 0.36);
      gl.uniform4f(chm.u.uColor, 0.96, 0.80, 0.44, 0.22);
      gl.drawElements(gl.TRIANGLES, this._sphereCount, gl.UNSIGNED_SHORT, 0);
      // Средний слой лабиринта (эшелон 2)
      gl.uniform1f(chm.u.uScale, sphR * 0.68);
      gl.uniform4f(chm.u.uColor, 0.44, 0.90, 0.98, 0.34);
      gl.drawElements(gl.TRIANGLES, this._sphereCount, gl.UNSIGNED_SHORT, 0);
      // Внешняя хрустальная оболочка святилища Аэльдари (эшелон 1)
      gl.uniform1f(chm.u.uScale, sphR * 1.00);
      gl.uniform4f(chm.u.uColor, 0.88, 0.96, 1.00, 0.72);
      gl.drawElements(gl.TRIANGLES, this._sphereCount, gl.UNSIGNED_SHORT, 0);
    } else {
      gl.disable(gl.CULL_FACE);
    }
  }

  _disposeBloomFbos(gl) {
    if (!gl) return;
    if (this._sceneFbo) gl.deleteFramebuffer(this._sceneFbo);
    if (this._sceneTex) gl.deleteTexture(this._sceneTex);
    if (this._sceneDepth) gl.deleteRenderbuffer(this._sceneDepth);
    if (this._bloomFboA) gl.deleteFramebuffer(this._bloomFboA);
    if (this._bloomTexA) gl.deleteTexture(this._bloomTexA);
    if (this._bloomFboB) gl.deleteFramebuffer(this._bloomFboB);
    if (this._bloomTexB) gl.deleteTexture(this._bloomTexB);
    this._sceneFbo = this._sceneTex = this._sceneDepth = null;
    this._bloomFboA = this._bloomTexA = this._bloomFboB = this._bloomTexB = null;
    this._bloomOk = false;
    this._bloomW = this._bloomH = 0;
  }

  _ensureBloomFbos(gl, pw, ph) {
    if (this._bloomOk && this._bloomW === pw && this._bloomH === ph) return true;
    this._disposeBloomFbos(gl);
    const makeTex = (w, h) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const bw = Math.max(64, pw >> 2), bh = Math.max(64, ph >> 2);
    this._sceneTex = makeTex(pw, ph);
    this._sceneDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this._sceneDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, pw, ph);
    this._sceneFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._sceneFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this._sceneTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this._sceneDepth);
    const okScene = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    this._bloomTexA = makeTex(bw, bh);
    this._bloomFboA = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboA);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this._bloomTexA, 0);
    const okA = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    this._bloomTexB = makeTex(bw, bh);
    this._bloomFboB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this._bloomTexB, 0);
    const okB = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);

    if (okScene && okA && okB) {
      this._bloomOk = true;
      this._bloomW = pw;
      this._bloomH = ph;
      return true;
    }
    this._disposeBloomFbos(gl);
    return false;
  }

  _syncPlumbLines(W, view, state = null) {
    const gl = this.gl;
    if (!gl) return;
    const cw = W.width || 2400, ch = W.height || 1500;
    const fastKey = state?.plumbKey || "";
    if (fastKey && fastKey === this._lineSig) return;
    const sig = fastKey || (`${cw}x${ch}|` + view.nodes.map(n => `${n.id}:${n.x}:${n.y}:${n.z ?? ""}:${n.kind}:${n.owner || ""}`).join(";"));
    if (sig === this._lineSig) return;
    this._lineSig = sig;

    const sphR = webwaySphereRadius(W);
    const verts = [];
    for (const n of view.nodes) {
      const wx = n.x - cw * 0.5;
      const wz = n.y - ch * 0.5;
      const wy = nodeWorldY(n, W);
      const isBad = n.stability === "breached" || n.kind === "warpRift";
      const isGate = !n._maskedDeadEnd && (n.kind === "webwayGate" || n.kind === "dolmenGate" || n.kind === "warpRift");
      // Радиальный проекционный луч якоря Врат к внешней хрустальной оболочке сферы Материума!
      if (isGate) {
        const len = Math.hypot(wx, wy, wz) || 1;
        const sx = (wx / len) * sphR;
        const sy = (wy / len) * sphR;
        const sz = (wz / len) * sphR;
        const r = isBad ? 0.92 : (n.kind === "dolmenGate" ? 0.24 : 0.42);
        const g = isBad ? 0.26 : (n.kind === "dolmenGate" ? 0.92 : 0.90);
        const b = isBad ? 0.76 : (n.kind === "dolmenGate" ? 0.58 : 0.98);
        verts.push(wx, wy, wz, r, g, b, 0.42);
        verts.push(sx, sy, sz, r, g, b, 0.08);
      }
    }
    gl.bindVertexArray(this._lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._lineVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    this._lineVertCount = verts.length / 7;
    gl.bindVertexArray(null);
  }

  render(cam, W, view, state = {}) {
    if (!this.ok || !this.gl || this.disposed || this.gl.isContextLost?.()) return false;
    const gl = this.gl;
    let cssW = state.stageW || 0;
    let cssH = state.stageH || 0;
    if (cssW < 20 || cssH < 20) {
      const rect = this.canvas.getBoundingClientRect();
      cssW = Math.max(120, Math.round(rect.width));
      cssH = Math.max(120, Math.round(rect.height));
    }
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.width = cssW;
    this.height = cssH;
    this.dpr = dpr;

    const useBloom = this._ensureBloomFbos(gl, pw, ph);
    gl.bindFramebuffer(gl.FRAMEBUFFER, useBloom ? this._sceneFbo : null);
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0.03, 0.05, 0.07, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const cw = W.width || 2400, ch = W.height || 1500;
    const timeSec = Number(state.timeSec) || 0;
    const showStrata = state.layers?.strata !== false;
    this._buildDustCloud(gl, cw, ch);

    // ── Проход 1: Святилище Искусственного Мира + 3 прозрачные координатные плоскости эшелонов ──
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const bg = this.progs.bg;
    gl.useProgram(bg.prog);
    gl.uniform3fv(bg.u.uCamEye, cam.eye);
    gl.uniform3fv(bg.u.uCamFwd, cam.forward);
    gl.uniform3fv(bg.u.uCamRight, cam.right);
    gl.uniform3fv(bg.u.uCamUp, cam.up);
    gl.uniform1f(bg.u.uAspect, cssW / Math.max(1, cssH));
    gl.uniform1f(bg.u.uTanHalfY, cam.tanHalfY);
    gl.uniform2f(bg.u.uHalfSize, cw * 0.5, ch * 0.5);
    gl.uniform1f(bg.u.uTime, timeSec);
    gl.uniform1f(bg.u.uShowStrata, showStrata ? 1.0 : 0.0);

    const allZones = view.zones || [];
    this._computeCamAtmo(cam, W, allZones);
    gl.uniform4fv(bg.u.uCamAtmo, this._camAtmo);

    if (this._skyTexReady && this._skyTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._skyTex);
      gl.uniform1i(bg.u.uSkyTex, 0);
      gl.uniform1i(bg.u.uHasSkyTex, 1);
    } else {
      gl.uniform1i(bg.u.uHasSkyTex, 0);
    }
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ── Проход 2: Невесомые вертикальные нити высоты к ориентиру y=0 ──
    this._syncPlumbLines(W, view, state);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (this._lineVertCount > 0) {
      gl.useProgram(this.progs.ln.prog);
      gl.uniformMatrix4fv(this.progs.ln.u.uViewProj, false, cam.viewProj);
      gl.bindVertexArray(this._lineVao);
      gl.drawArrays(gl.LINES, 0, this._lineVertCount);
    }

    // ── Проход 3: Истинные объёмные 3D-зоны Паутины в пространстве (разломы, туманности, Чёрный Камень, лабиринты) ──
    this._syncVolZones(W, view, state);
    if (this._volZoneIdxCount > 0) {
      const vz = this.progs.vz;
      gl.useProgram(vz.prog);
      gl.uniformMatrix4fv(vz.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(vz.u.uCamEye, cam.eye);
      gl.uniform1f(vz.u.uTime, timeSec);
      gl.bindVertexArray(this._volZoneVao);
      gl.drawElements(gl.TRIANGLES, this._volZoneIdxCount, gl.UNSIGNED_INT, 0);
    }

    // ── Проход 4: 3D Рунические круги Аэльдари, Фракционные ауры доменов (на высоте монументов!) и Огненные Печати ──
    this._syncAurasAndPhenomena(W, view, state);
    if (this._auraIdxCount > 0) {
      const au = this.progs.aura;
      gl.useProgram(au.prog);
      gl.uniformMatrix4fv(au.u.uViewProj, false, cam.viewProj);
      gl.uniform1f(au.u.uTime, timeSec);
      gl.bindVertexArray(this._auraVao);
      gl.drawElements(gl.TRIANGLES, this._auraIdxCount, gl.UNSIGNED_INT, 0);
    }

    // Синхронизируем 3D-трубы (и кэш 3D-рёбер/печатей на них) до GLB-прохода
    this._syncCorridors(W, view, state);

    // ── Проход 5: Все скульптурные 3D PBR-формы Meshy 7.1 & Blender 5.3 (горизонт, парящие острова, монументы, рёбра, печати, Илмеа, астролябии, пилоны) ──
    gl.depthMask(true);
    const selNodeId = state.sel?.kind === "node" ? state.sel.id : "";
    const hovNodeId = state.hover?.kind === "node" ? state.hover.id : "";
    const pathNodes = state.pathNodeSet || (state.pathResult?.nodeIds?.length ? new Set(state.pathResult.nodeIds) : null);
    const intelNodes = state.intelHighlight?.nodeIds || null;
    const showHidden = Boolean(state.showHidden);
    const distBoost = 1 + Math.max(0, Math.min(0.82, (cam.dist - 1100) / 3800));
    const proj = this._projScratch;
    const drawOpts = this._drawOpts;
    drawOpts.camEye = cam.eye;
    drawOpts.time = timeSec;
    drawOpts.fogCol = null;

    const fallbackNodes = this._fallbackNodes;
    fallbackNodes.length = 0;
    if (this.glb && !this.glb.disposed) {
      this.glb.beginBatch(cam.viewProj, cam.eye, timeSec);
      this._renderSculptedProps(cam, W, cw, ch, view, timeSec, drawOpts);
      for (let i = 0; i < view.nodes.length; i++) {
        const n = view.nodes[i];
        const wx = n.x - cw * 0.5;
        const wz = n.y - ch * 0.5;
        const hoverBob = Math.sin(timeSec * 1.15 + i * 1.37) * 2.2;
        const wy = nodeWorldY(n, W) + hoverBob;
        const nScale = nodeWorldScale(n);

        cam.projectWorld(wx, wy + nScale * 0.55, wz, proj);
        if (!proj.visible) continue;

        const glbKind = resolveNodeGlbKey(n);
        if (!glbKind) { fallbackNodes.push(n, i, wx, wy, wz); continue; }

        const baseScale = nScale * (WEBWAY_GLB_SCALE_MULT[glbKind] || 1.52) * distBoost;
        const scale = baseScale * (n.id === selNodeId ? 1.16 : (n.id === hovNodeId ? 1.08 : 1.0));
        const rotSpeed = (n.kind === "nexus" || n.kind === "terminal" || n.kind === "pocket") ? 0.28 : 0.06;
        const rotY = (i * 0.85) + timeSec * rotSpeed;

        const wantHero = cam.dist <= 1350 || n.id === selNodeId || n.id === hovNodeId;
        const lodUrl = webwayGlbUrl(glbKind, { lod: true });
        const heroUrl = webwayGlbUrl(glbKind, { lod: false });
        const fAura = nodeFactionAuraId(n);
        drawOpts.fogCol = null;
        drawOpts.atmoCol = (fAura > 0 && FACTION_ATMO_RGB[fAura])
          ? FACTION_ATMO_RGB[fAura]
          : (n.stability === "breached" ? this._wwBreachAtmo : this._wwAtmoCol);
        drawOpts.highlight = (n.id === selNodeId || pathNodes?.has(n.id) || intelNodes?.has(n.id)) ? 0.52 : (n.id === hovNodeId ? 0.28 : 0.0);

        composeModelMat4(wx, wy, wz, rotY, scale, this._modelMat);
        // LOD-first прогрессивная подгрузка: лёгкий LOD появляется мгновенно, а Hero (2K) плавно догружается в фоне!
        let drawn = false;
        if (wantHero && heroUrl && this.glb.isReady(heroUrl)) {
          drawn = this.glb.draw(heroUrl, cam.viewProj, this._modelMat, drawOpts);
        } else if (lodUrl && this.glb.isReady(lodUrl)) {
          drawn = this.glb.draw(lodUrl, cam.viewProj, this._modelMat, drawOpts);
          if (wantHero && heroUrl && !this.glb.isFailed(heroUrl)) {
            this.glb.ensureLoaded(heroUrl, { priority: n.id === selNodeId });
          }
        } else {
          if (lodUrl && !this.glb.isFailed(lodUrl)) {
            this.glb.ensureLoaded(lodUrl, { priority: true });
          } else if (heroUrl && !this.glb.isFailed(heroUrl)) {
            this.glb.ensureLoaded(heroUrl, { priority: n.id === selNodeId });
          }
        }
        if (!drawn) fallbackNodes.push(n, i, wx, wy, wz);
      }
      this.glb.endBatch();
    } else {
      for (let i = 0; i < view.nodes.length; i++) {
        const n = view.nodes[i];
        const wx = n.x - cw * 0.5;
        const wz = n.y - ch * 0.5;
        const wy = nodeWorldY(n, W) + Math.sin(timeSec * 1.15 + i * 1.37) * 2.2;
        cam.projectWorld(wx, wy + nodeWorldScale(n) * 0.55, wz, proj);
        if (proj.visible) fallbackNodes.push(n, i, wx, wy, wz);
      }
    }

    if (fallbackNodes.length) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const mon = this.progs.mon;
      gl.useProgram(mon.prog);
      gl.uniformMatrix4fv(mon.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(mon.u.uCamEye, cam.eye);

      for (let k = 0; k < fallbackNodes.length; k += 5) {
        const n = fallbackNodes[k];
        const i = fallbackNodes[k + 1];
        const wx = fallbackNodes[k + 2];
        const wy = fallbackNodes[k + 3];
        const wz = fallbackNodes[k + 4];
        const meshKey = n._maskedDeadEnd ? "junction" : (this._meshGpus.has(n.kind) ? n.kind : "hub");
        const gpu = this._meshGpus.get(meshKey);
        if (!gpu) continue;

        const scale = nodeWorldScale(n) * (n.id === selNodeId ? 1.16 : (n.id === hovNodeId ? 1.08 : 1.0));
        const rotSpeed = (n.kind === "nexus" || n.kind === "terminal" || n.kind === "pocket") ? 0.32 : 0.08;
        const rotY = (i * 0.9) + timeSec * rotSpeed;

        const hiddenToPlayers = n.gmOnly || (!n.revealed && !n.scoutedByTerminal);
        const alpha = (showHidden && hiddenToPlayers) ? 0.62 : 1.0;
        const hi = (n.id === selNodeId || pathNodes?.has(n.id) || intelNodes?.has(n.id)) ? 1.0 : (n.id === hovNodeId ? 0.6 : 0.0);

        gl.uniform3f(mon.u.uTranslate, wx, wy, wz);
        gl.uniform1f(mon.u.uScale, scale);
        gl.uniform1f(mon.u.uRotY, rotY);
        gl.uniform1f(mon.u.uAlpha, alpha);
        gl.uniform1f(mon.u.uHighlight, hi);
        gl.uniform1f(mon.u.uBreached, n.stability === "breached" ? 1.0 : 0.0);
        gl.bindVertexArray(gpu.vao);
        gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0);
      }
      fallbackNodes.length = 0;
    }

    // ── Проход 6a: Контрастные ядра прорывов Варпа и запечатанных туннелей (depthMask=true) ──
    const corDistScale = Math.max(0, Math.min(13.5, (cam.dist - 2100) * 0.0044));
    gl.enable(gl.DEPTH_TEST);
    if (this._corridorIdxCount > 0) {
      gl.depthMask(true);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      const cor = this.progs.cor;
      gl.useProgram(cor.prog);
      gl.uniformMatrix4fv(cor.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(cor.u.uCamEye, cam.eye);
      gl.uniform1f(cor.u.uTime, timeSec);
      gl.uniform1f(cor.u.uDistScale, corDistScale);
      gl.bindVertexArray(this._corridorVao);
      gl.drawElements(gl.TRIANGLES, this._corridorIdxCount, gl.UNSIGNED_INT, 0);
      gl.disable(gl.CULL_FACE);
    }

    // ── Проход 6b: Сияющие полые 3D-артерии (золото / бирюза / лазурь), нейро-усики, Нексус-нити ──
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (this._ghostCorridorIdxCount > 0) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      const cor = this.progs.cor;
      gl.useProgram(cor.prog);
      gl.uniformMatrix4fv(cor.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(cor.u.uCamEye, cam.eye);
      gl.uniform1f(cor.u.uTime, timeSec);
      gl.uniform1f(cor.u.uDistScale, corDistScale);
      gl.bindVertexArray(this._ghostCorridorVao);
      gl.drawElements(gl.TRIANGLES, this._ghostCorridorIdxCount, gl.UNSIGNED_INT, 0);
      gl.disable(gl.CULL_FACE);
    }

    // ── Проход 7: 3D Полупрозрачные мембранные сферы Узловых Камер и 3 вложенные сферы эшелонирования ──
    this._renderChamberMembranes(cam, W, cw, ch, view, timeSec, showStrata);

    // ── Проход 8: 3D Возвышенные фракционные феномены (Пленённые Тёмные Солнца Ilmaea Друкхари, Око Варпа и др.) ──
    if (this._phenomIdxCount > 0) {
      const ph = this.progs.phen;
      gl.useProgram(ph.prog);
      gl.uniformMatrix4fv(ph.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(ph.u.uCamRight, cam.right);
      gl.uniform3fv(ph.u.uCamUp, cam.up);
      gl.uniform1f(ph.u.uTime, timeSec);
      gl.bindVertexArray(this._phenomVao);
      gl.drawElements(gl.TRIANGLES, this._phenomIdxCount, gl.UNSIGNED_INT, 0);
    }

    // ── Проход 9: GPU-анимированные искры душ вдоль коридоров и осыпающиеся осколки тупиков ──
    if (this._sparkCount > 0) {
      const spk = this.progs.spk;
      gl.useProgram(spk.prog);
      gl.uniformMatrix4fv(spk.u.uViewProj, false, cam.viewProj);
      gl.uniform1f(spk.u.uTime, timeSec);
      gl.uniform1f(spk.u.uDpr, dpr);
      gl.bindVertexArray(this._sparkVao);
      gl.drawArrays(gl.POINTS, 0, this._sparkCount);
    }

    // ── Проход 10: Многослойная парящая 3D психо-пыль эфира (золото + искры душ + глубинная бездна) ──
    const dust = this.progs.dust;
    gl.useProgram(dust.prog);
    gl.uniformMatrix4fv(dust.u.uViewProj, false, cam.viewProj);
    gl.uniform1f(dust.u.uTime, timeSec);
    gl.uniform1f(dust.u.uDpr, dpr);
    gl.bindVertexArray(this._dustVao);
    gl.drawArrays(gl.POINTS, 0, this._dustCount);

    // ── Проход 11: Двухпроходный GPU Holographic Bloom (извлечение ярких нитей + 2×9-tap Gaussian Blur + композит) ──
    if (useBloom) {
      const bw = Math.max(64, pw >> 2), bh = Math.max(64, ph >> 2);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.emptyVao);

      // 11a. Извлечение ярких голографических пикселей в 1/4 буфер
      gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboA);
      gl.viewport(0, 0, bw, bh);
      gl.useProgram(this.progs.bEx.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._sceneTex);
      gl.uniform1i(this.progs.bEx.u.uSceneTex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 11b. 2 итерации сепарабельного Гауссова размытия (H → V) для широкого мягкого свечения голограммы
      gl.useProgram(this.progs.bBl.prog);
      gl.uniform1i(this.progs.bBl.u.uTex, 0);
      for (let pass = 0; pass < 2; pass++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboB);
        gl.bindTexture(gl.TEXTURE_2D, this._bloomTexA);
        gl.uniform2f(this.progs.bBl.u.uDir, (1.2 + pass * 0.8) / bw, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this._bloomFboA);
        gl.bindTexture(gl.TEXTURE_2D, this._bloomTexB);
        gl.uniform2f(this.progs.bBl.u.uDir, 0.0, (1.2 + pass * 0.8) / bh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      // 11c. Финальный композит на экранный буфер
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, pw, ph);
      gl.useProgram(this.progs.bCm.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this._sceneTex);
      gl.uniform1i(this.progs.bCm.u.uSceneTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this._bloomTexA);
      gl.uniform1i(this.progs.bCm.u.uBloomTex, 1);
      gl.uniform1f(this.progs.bCm.u.uStrength, 0.62);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.depthMask(true);
    gl.bindVertexArray(null);
    return true;
  }

  dispose() {
    this.disposed = true;
    this.canvas.removeEventListener("webglcontextlost", this._onLost);
    this.canvas.removeEventListener("webglcontextrestored", this._onRestored);
    const gl = this.gl;
    if (!gl) return;
    try {
      if (this.glb) { this.glb.dispose(); this.glb = null; }
      if (this.progs) for (const p of Object.values(this.progs)) gl.deleteProgram(p.prog);
      for (const m of this._meshGpus.values()) {
        gl.deleteVertexArray(m.vao);
        gl.deleteBuffer(m.vbo);
        gl.deleteBuffer(m.ibo);
      }
      this._meshGpus.clear();
      if (this._skyTex) gl.deleteTexture(this._skyTex);
      if (this.emptyVao) gl.deleteVertexArray(this.emptyVao);
      if (this._corridorVao) gl.deleteVertexArray(this._corridorVao);
      if (this._corridorVbo) gl.deleteBuffer(this._corridorVbo);
      if (this._corridorIbo) gl.deleteBuffer(this._corridorIbo);
      if (this._ghostCorridorVao) gl.deleteVertexArray(this._ghostCorridorVao);
      if (this._ghostCorridorVbo) gl.deleteBuffer(this._ghostCorridorVbo);
      if (this._ghostCorridorIbo) gl.deleteBuffer(this._ghostCorridorIbo);
      if (this._volZoneVao) gl.deleteVertexArray(this._volZoneVao);
      if (this._volZoneVbo) gl.deleteBuffer(this._volZoneVbo);
      if (this._volZoneIbo) gl.deleteBuffer(this._volZoneIbo);
      if (this._sphereVao) gl.deleteVertexArray(this._sphereVao);
      if (this._sphereVbo) gl.deleteBuffer(this._sphereVbo);
      if (this._sphereIbo) gl.deleteBuffer(this._sphereIbo);
      if (this._sparkVao) gl.deleteVertexArray(this._sparkVao);
      if (this._sparkVbo) gl.deleteBuffer(this._sparkVbo);
      if (this._auraVao) gl.deleteVertexArray(this._auraVao);
      if (this._auraVbo) gl.deleteBuffer(this._auraVbo);
      if (this._auraIbo) gl.deleteBuffer(this._auraIbo);
      if (this._phenomVao) gl.deleteVertexArray(this._phenomVao);
      if (this._phenomVbo) gl.deleteBuffer(this._phenomVbo);
      if (this._phenomIbo) gl.deleteBuffer(this._phenomIbo);
      if (this._lineVao) gl.deleteVertexArray(this._lineVao);
      if (this._lineVbo) gl.deleteBuffer(this._lineVbo);
      if (this._dustVao) gl.deleteVertexArray(this._dustVao);
      if (this._dustVbo) gl.deleteBuffer(this._dustVbo);
      this._disposeBloomFbos(gl);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch { /* ignore */ }
    this.gl = null;
    this.ok = false;
  }
}
