// module/apps/sector/system-3d.mjs
// Быстрый 60 FPS 3D WebGL2-оррерий звёздной системы (биллбордные 3D-квады — ноль фризов компиляции и 60 FPS в 4K):
// • Уникальная атмосфера каждой системы (по классу звезды, субсектору и особенностям: сапфировая, янтарная, багровая, варп-фиолетовая)
// • 12 детализированных 3D-архетипов тел (кипящие звёзды, пульсары с джетами, чёрные дыры с диском, миры-ульи с ночными огнями,
//   кузницы с магмой, агримиры с облаками, океанские/ледяные/лавовые/пустынные миры, 4 палитры газовых гигантов с 3D-кольцами и тенью)
// • Реальное 3D-освещение каждой планеты и луны от центральной звезды системы + объёмные пояса астероидов и зона обитаемости

import { BODY_TYPES, STAR_CLASSES, ZONES } from "../../constants/star-system.mjs";
import { ownerInfo } from "../../constants/star-view.mjs";
import { esc } from "../../helpers/html.mjs";
import { fleetList } from "../sector-fleet.mjs";
import { D, CB, editing } from "./state-storage.mjs";
import { CX, CY, masked, bodySize, hashStr, rng, BODY_3D_MODELS } from "./system-look.mjs";
import { layoutSystem } from "./system-layout.mjs";
import { resolvePlanet3DSpec, PLANET_VARIANT_BANKS } from "./planet-3d.mjs";
import { HololithCamera, MAX_PITCH } from "./map-cam3d.mjs";
import { resolveVisualPalette, hexToRgba } from "./holo-visual.mjs";
import { drawShipGlyph, resolveShipFactionKind } from "./map-overlay2d.mjs";
import {
  SYS_TOOL_BY_KEY, canHostSatellite, computeOrbitPlacement, handleSystemCanvasClick
} from "./system-editor.mjs";

const DEG = Math.PI / 180;
const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';
const FONT_UI = '"WH Oswald", "IBM Plex Sans", system-ui, sans-serif';

const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

// Лёгкий сверхбыстрый 2D/3D фон системы (компилируется за ~8 мс, <0.3 мс/кадр!)
const SKY_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec3 uCamEye;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uAspect;
uniform float uTanHalfY;
uniform float uTime;
uniform float uSeed;
uniform vec3 uBgColor;
uniform vec3 uMoodA;
uniform vec3 uMoodB;
uniform vec3 uStarPos;
uniform vec3 uStarCol;
uniform float uStarIsBH;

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
  float v = 0.0, a = 0.52;
  mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * noise2(p);
    p = r * p * 2.08 + vec2(13.7, 29.1);
    a *= 0.48;
  }
  return v;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfY) + uCamUp * (ndc.y * uTanHalfY));
  vec3 ro = uCamEye;

  // Гравитационное линзирование вокруг Чёрной Дыры (искривление туманности + кольцо Эйнштейна при вращении камеры!)
  vec3 toS = uStarPos - ro;
  float projS = max(0.0, dot(toS, rd));
  vec3 perpVec = (ro + rd * projS) - uStarPos;
  float perpS = length(perpVec);
  vec3 skyRd = rd;
  float einsteinRing = 0.0;
  if (uStarIsBH > 0.5 && projS > 1.0) {
    float rE = 62.0;
    float defl = (rE * rE) / (perpS * perpS + 620.0);
    vec3 bendDir = perpVec / max(perpS, 0.001);
    skyRd = normalize(rd - bendDir * clamp(defl * 0.46, 0.0, 0.62));
    float e1 = (perpS - 46.0) / 8.5;
    float e2 = (perpS - 66.0) / 14.0;
    einsteinRing = exp(-(e1 * e1)) * 0.44 + exp(-(e2 * e2)) * 0.16;
  }

  // Плавная 3D-туманность без полярных лучей внизу экрана + мягкий зодиакальный свет
  vec2 skyUv = skyRd.xz * 2.25 + vec2(skyRd.y * 0.85, -skyRd.y * 0.72) + vec2(uSeed * 0.17, uSeed * 0.29);
  float n1 = fbm2(skyUv * 1.15 + vec2(uTime * 0.006, 0.0));
  float n2 = fbm2(skyUv * 2.45 - vec2(0.0, uTime * 0.005));
  float eqBand = exp(-abs(skyRd.y + 0.14) * 2.6);
  float wisp = smoothstep(0.26, 0.86, n1 * 0.62 + n2 * 0.38);

  vec3 nebCol = mix(uMoodA, uMoodB, smoothstep(0.28, 0.78, n2));
  vec3 col = uBgColor * 0.90 + nebCol * wisp * (0.08 + 0.11 * eqBand);

  // Деликатный зодиакальный пылевой диск без молочного засвета
  if (rd.y < -0.02) {
    float tPl = -ro.y / rd.y;
    if (tPl > 0.0 && tPl < 5200.0) {
      vec2 hitXZ = (ro + rd * tPl).xz;
      float rDist = length(hitXZ - uStarPos.xz);
      float ang = atan(hitXZ.y - uStarPos.z, hitXZ.x - uStarPos.x);
      float swirl = fbm2(vec2(rDist * 0.0046, ang * 1.8) + vec2(uSeed * 0.13, -uTime * 0.015));
      float zodiac = exp(-rDist * 0.0028) * (0.40 + 0.60 * swirl);
      vec3 zCol = mix(uMoodB, uStarCol, 0.45);
      col += zCol * zodiac * (uStarIsBH > 0.5 ? 0.08 : 0.09);
    }
  }

  // Аккуратная компактная корона центральной звезды + фотонное кольцо Эйнштейна у чёрной дыры
  float glowFar = exp(-perpS / 155.0) * (uStarIsBH > 0.5 ? 0.11 : 0.14);
  float glowMid = exp(-perpS / 48.0) * (uStarIsBH > 0.5 ? 0.22 : 0.30);
  col += uStarCol * (glowFar + glowMid) + mix(uStarCol, vec3(1.0, 0.94, 0.82), 0.55) * einsteinRing;

  // Деликатная виньетка по краям экрана
  float vig = 1.0 - smoothstep(0.45, 1.12, length((vUv - 0.5) * vec2(1.18, 1.06))) * 0.36;
  outColor = vec4(aces(col * vig), 1.0);
}
`;

// 3D-частицы: разноцветные фоновые звёзды (с линзированием у чёрной дыры!) + 3D-пояса астероидов
const BELT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPosSize; // xyz = base pos (for belts: x=r, y=angle0, z=height), w = size (>0 star, <0 asteroid)
layout(location = 1) in vec3 aMeta;    // x = speed, y = cx, z = cz (for stars: x = colorTint 0..1, y = twinklePhase)

uniform mat4 uViewProj;
uniform float uTime;
uniform float uDpr;
uniform vec3 uCamEye;
uniform vec3 uStarPos;
uniform float uStarIsBH;

out float vKind;
out float vTint;
out float vTwinkle;

void main() {
  vec3 pos;
  if (aPosSize.w < 0.0) {
    vKind = 1.0;
    float r = aPosSize.x;
    float ang = aPosSize.y + uTime * aMeta.x;
    pos = vec3(aMeta.y + cos(ang) * r, aPosSize.z, aMeta.z + sin(ang) * r);
    vTint = fract(aPosSize.y * 7.13 + aPosSize.z * 0.37);
    vTwinkle = 1.0;
  } else {
    vKind = 0.0;
    pos = aPosSize.xyz;
    // Гравитационное смещение фоновых звёзд позади Чёрной Дыры
    if (uStarIsBH > 0.5) {
      vec3 toStar = pos - uCamEye;
      float starDist = length(toStar);
      vec3 rd = toStar / max(starDist, 0.001);
      vec3 toBH = uStarPos - uCamEye;
      float bhProj = dot(toBH, rd);
      if (bhProj > 20.0 && bhProj < starDist) {
        vec3 perp = (uCamEye + rd * bhProj) - uStarPos;
        float d = length(perp);
        if (d > 1.0 && d < 260.0) {
          float push = (5400.0 / (d * d + 900.0)) * (starDist / max(bhProj, 40.0));
          pos += (perp / d) * clamp(push, 0.0, 260.0);
        }
      }
    }
    vTint = aMeta.x;
    vTwinkle = 0.78 + 0.22 * sin(uTime * (1.2 + aMeta.x * 2.2) + aMeta.y * 6.283);
  }
  vec4 clip = uViewProj * vec4(pos, 1.0);
  gl_Position = clip;
  float sz = abs(aPosSize.w);
  float pt = (vKind > 0.5) ? clamp((sz * 1350.0 / max(clip.w, 60.0)) * uDpr, 1.3 * uDpr, 5.2 * uDpr) : (sz * uDpr);
  gl_PointSize = pt;
}
`;

const BELT_FS = `#version 300 es
precision highp float;
in float vKind;
in float vTint;
in float vTwinkle;
out vec4 outColor;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  if (vKind > 0.5) {
    // 3D освещённый астероид (каменный/рудный/ледяной оттенок)
    float body = 1.0 - smoothstep(0.35, 1.0, r2);
    float shade = clamp(0.55 + c.x * 0.35 - c.y * 0.35, 0.2, 1.15);
    vec3 rockCol = mix(vec3(0.56, 0.48, 0.42), vec3(0.78, 0.82, 0.90), step(0.72, vTint));
    rockCol = mix(rockCol, vec3(0.76, 0.54, 0.36), step(0.35, vTint) * (1.0 - step(0.72, vTint)));
    outColor = vec4(rockCol * shade, body * 0.78);
  } else {
    float g = exp(-r2 * 5.2) * vTwinkle;
    vec3 sCol = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.90, 0.72), vTint);
    outColor = vec4(sCol * g, g * 0.82);
  }
}
`;

// Биллбордный 3D-квад для каждого тела системы (реальный свет от звезды + кольца с тенью + джеты пульсара + облака)
const BODY_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;

uniform mat4 uViewProj;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCenter;
uniform float uWorldRadius;
uniform float uQuadScale;

out vec2 vLocal;

void main() {
  vLocal = aCorner * uQuadScale;
  vec3 worldPos = uCenter
    + uCamRight * (aCorner.x * uWorldRadius * uQuadScale)
    + uCamUp    * (aCorner.y * uWorldRadius * uQuadScale);
  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

const BODY_FS = `#version 300 es
precision highp float;

in vec2 vLocal;
out vec4 outColor;

uniform float uTime;
uniform int uKind;        // 0..9 планеты, 10 звезда, 11 чёрная дыра, 12 станция, 13 варп-врата, 14 скиталец, 15 аномалия, 16 поле/облако
uniform int uVariant;     // 0..4 подмодель 3D-архитектуры для станций, врат, скитальцев, аномалий и полей
uniform int uHasRing;
uniform int uShattered;
uniform int uIsPulsar;
uniform float uSeed;
uniform float uHighlight;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uAtmoCol;
uniform vec3 uLightDir;   // Направление на звезду в пространстве камеры-квада!
uniform vec3 uStarCol;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1,0,0)), u.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), u.x), u.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), u.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), u.x), u.y),
    u.z
  );
}

float fbm3(vec3 p) {
  float v = 0.0, a = 0.55;
  for (int i = 0; i < 3; i++) {
    v += a * noise3(p);
    p = p * 2.06 + vec3(11.3, 7.1, 17.7);
    a *= 0.48;
  }
  return v;
}

float ridged3(vec3 p) {
  float v = 0.0, a = 0.58;
  for (int i = 0; i < 2; i++) {
    float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
    v += a * n * n;
    p = p * 2.12 + vec3(5.3, 13.7, 9.1);
    a *= 0.48;
  }
  return v;
}

vec3 rotY(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}

vec3 rotX(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}

vec3 rotZ(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdOct(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}

float sdBoxFrame(vec3 p, vec3 b, float e) {
  p = abs(p) - b;
  vec3 q = abs(p + e) - e;
  return min(min(
    length(max(vec3(p.x, q.y, q.z), 0.0)) + min(max(p.x, max(q.y, q.z)), 0.0),
    length(max(vec3(q.x, p.y, q.z), 0.0)) + min(max(q.x, max(p.y, q.z)), 0.0)),
    length(max(vec3(q.x, q.y, p.z), 0.0)) + min(max(q.x, max(q.y, p.z)), 0.0));
}

// 5 архитектурных 3D-моделей станций (uVariant 0..4)
float mapStation(vec3 p, float t, int v) {
  vec3 q = rotY(rotX(p, 0.44), t * 0.34 + uSeed);
  if (v == 1) {
    // 1. Звёздная крепость «Рамилиес»: крестообразный бастион + 4 угловые башни + готический соборный шпиль
    float wingX = sdBox(q, vec3(0.84, 0.09, 0.23));
    float wingZ = sdBox(q, vec3(0.23, 0.09, 0.84));
    vec3 qt = vec3(abs(q.x) - 0.54, q.y - 0.05, abs(q.z) - 0.54);
    float turrets = sdBox(qt, vec3(0.13, 0.22, 0.13));
    float spire = sdOct(vec3(q.x * 1.75, (q.y - 0.24) * 0.68, q.z * 1.75), 0.72) * 0.52;
    float keel = sdOct(vec3(q.x * 1.85, (q.y + 0.32) * 0.85, q.z * 1.85), 0.58) * 0.52;
    float deck = sdBox(q, vec3(0.38, 0.16, 0.38));
    return min(min(min(wingX, wingZ), turrets), min(min(spire, keel), deck));
  }
  if (v == 2) {
    // 2. Орбитальная кузница / Верфь Механикус: шестерня-док с зубьями + раскалённое ядро-печь + портальные краны
    float ang = atan(q.z, q.x);
    float teeth = smoothstep(0.15, 0.65, sin(ang * 10.0)) * 0.075;
    float cog = sdTorus(q, vec2(0.72 + teeth, 0.095));
    float core = length(q) - 0.30;
    float clampUp = sdBox(vec3(abs(q.x) - 0.42, q.y - 0.24, q.z), vec3(0.32, 0.055, 0.09));
    float clampDn = sdBox(vec3(abs(q.x) - 0.42, q.y + 0.24, q.z), vec3(0.32, 0.055, 0.09));
    float stack = sdBox(vec3(q.x, q.y, abs(q.z) - 0.38), vec3(0.08, 0.34, 0.08));
    return min(min(cog, core), min(min(clampUp, clampDn), stack));
  }
  if (v == 3) {
    // 3. Чёрная цитадель Хаоса: гранёный обсидиановый монолит + 4 косых клинка + наклонное рунное кольцо
    float citadel = sdOct(vec3(q.x * 1.15, q.y * 0.62, q.z * 1.15), 0.72) * 0.62;
    vec3 qd = rotY(q, 0.785398);
    vec3 qb = vec3(abs(qd.x) - 0.48, qd.y - 0.08, abs(qd.z) - 0.48);
    float blades = sdOct(rotZ(qb, 0.45) * vec3(1.5, 0.55, 1.5), 0.42) * 0.52;
    float haloRing = sdTorus(rotX(q, 0.64), vec2(0.82, 0.044));
    return min(min(citadel, blades), haloRing);
  }
  if (v == 4) {
    // 4. Ксено-шпиль / Релейный маяк: изящный кристальный обелиск + два перекрёстных вращающихся обода
    float obelisk = sdOct(vec3(q.x * 2.55, q.y * 0.72, q.z * 2.55), 0.84) * 0.38;
    float arcA = sdTorus(rotX(rotY(q, t * 0.55), 0.76), vec2(0.76, 0.036));
    float arcB = sdTorus(rotZ(rotY(q, -t * 0.42), 0.70), vec2(0.58, 0.028));
    float gem = length(vec3(abs(q.x) - 0.76, q.y, q.z)) - 0.085;
    return min(min(obelisk, min(arcA, arcB)), gem);
  }
  // 0. Имперский кольцевой порт: вращающийся променад + 4 стыковочных рукава + центральный соборный шпиль
  float ring = sdTorus(q, vec2(0.78, 0.085));
  float spokeX = sdBox(q, vec3(0.76, 0.042, 0.055));
  float spokeZ = sdBox(q, vec3(0.055, 0.042, 0.76));
  float spireTop = sdOct(vec3(q.x * 1.9, (q.y - 0.14) * 0.82, q.z * 1.9), 0.72) * 0.52;
  float coreHub = length(q) - 0.25;
  float keel = sdBox(q - vec3(0.0, -0.36, 0.0), vec3(0.11, 0.32, 0.11));
  return min(min(min(ring, min(spokeX, spokeZ)), spireTop), min(coreHub, keel));
}

// 4 модели 3D-варп-врат (uVariant 0..3)
float mapWarpGate(vec3 p, float t, int v) {
  vec3 q = rotY(rotX(p, 0.32), sin(t * 0.24 + uSeed) * 0.30 + uSeed * 0.5);
  vec3 qr = vec3(q.x, q.z, q.y);
  if (v == 1) {
    // 1. Дольмен-монолит Некронов: угловатая обсидиановая арка-пирамида с парящим навершием
    float pillarL = sdBox(rotZ(q - vec3(-0.68, -0.04, 0.0), -0.16), vec3(0.14, 0.76, 0.16));
    float pillarR = sdBox(rotZ(q - vec3( 0.68, -0.04, 0.0),  0.16), vec3(0.14, 0.76, 0.16));
    float lintel  = sdBox(q - vec3(0.0,  0.74, 0.0), vec3(0.76, 0.14, 0.18));
    float base    = sdBox(q - vec3(0.0, -0.78, 0.0), vec3(0.86, 0.12, 0.20));
    float crystal = sdOct(rotY(q - vec3(0.0, 0.96, 0.0), t * 0.9), 0.18);
    return min(min(min(pillarL, pillarR), min(lintel, base)), crystal);
  }
  if (v == 2) {
    // 2. Гиро-врата Археотеха: два массивных вращающихся кардановых кольца + 4 катушки индукции
    float outerG = sdTorus(rotX(qr, t * 0.52), vec2(0.80, 0.075));
    float innerG = sdTorus(rotZ(rotY(qr, t * 0.68), 0.78), vec2(0.58, 0.052));
    float coils  = sdBox(vec3(abs(q.x) - 0.84, abs(q.y) - 0.26, q.z), vec3(0.10, 0.10, 0.12));
    return min(min(outerG, innerG), coils);
  }
  if (v == 3) {
    // 3. Расколотое Око Разлома: разорванное на 4 дрейфующих сегмента кольцо + острые обломки-шипы
    float baseR = sdTorus(qr, vec2(0.78, 0.09));
    float cutX  = sdBox(q, vec3(1.2, 0.22, 0.4));
    float cutY  = sdBox(q, vec3(0.22, 1.2, 0.4));
    float broken = max(baseR, -min(cutX, cutY));
    vec3 qs = vec3(abs(q.x) - 0.78, abs(q.y) - 0.62, q.z);
    float spikes = sdOct(rotZ(qs, 0.55) * vec3(1.2, 0.65, 1.2), 0.28) * 0.6;
    return min(broken, spikes);
  }
  // 0. Врата Паутины Аэльдари: двойное грациозное кольцо + 4 рунных пилона
  float outerR = sdTorus(qr, vec2(0.78, 0.082));
  float innerR = sdTorus(rotY(qr, t * 0.45), vec2(0.58, 0.042));
  float pTop = sdBox(q - vec3(0.0,  0.84, 0.0), vec3(0.09, 0.18, 0.09));
  float pBot = sdBox(q - vec3(0.0, -0.84, 0.0), vec3(0.09, 0.18, 0.09));
  float pL   = sdBox(q - vec3(-0.84, 0.0, 0.0), vec3(0.18, 0.09, 0.09));
  float pR   = sdBox(q - vec3( 0.84, 0.0, 0.0), vec3(0.18, 0.09, 0.09));
  return min(min(outerR, innerR), min(min(pTop, pBot), min(pL, pR)));
}

// 4 модели 3D-космических скитальцев и обломков (uVariant 0..3)
float mapDerelict(vec3 p, float t, int v) {
  vec3 q = rotZ(rotY(rotX(p, 0.36 + t * 0.08), t * 0.17 + uSeed), 0.22);
  float n = (noise3(q * 6.4 + vec3(uSeed)) - 0.5) * 0.055;
  if (v == 1) {
    // 1. Космический Скиталец (амальгама): 3 сросшихся под углом корпуса + вплавленные астероиды
    float h1 = sdBox(rotZ(q, 0.25), vec3(0.76, 0.20, 0.26)) - 0.04;
    float h2 = sdBox(rotY(q - vec3(-0.18, 0.24, 0.18), 0.85), vec3(0.54, 0.17, 0.22)) - 0.03;
    float h3 = sdBox(rotX(q - vec3( 0.28, -0.22, -0.14), 0.72), vec3(0.46, 0.15, 0.24)) - 0.03;
    float rock1 = length(q - vec3(-0.42, -0.18, 0.24)) - 0.32;
    float rock2 = length(q - vec3( 0.36,  0.26, -0.24)) - 0.26;
    return min(min(min(h1, h2), h3), min(rock1, rock2)) + n * 1.25;
  }
  if (v == 2) {
    // 2. Ребристый остов ксено-корабля: изогнутый хребет-полумесяц и 5 органических рёбер
    float spine = max(sdTorus(q * vec3(1.0, 1.35, 1.0), vec2(0.68, 0.09)), -(q.x + 0.18));
    float ribs = sdBox(vec3(q.x - 0.18, mod(q.y + 0.35, 0.24) - 0.12, q.z), vec3(0.46, 0.036, 0.36));
    ribs = max(ribs, abs(q.y) - 0.42);
    float skull = sdOct((q - vec3(0.66, 0.0, 0.0)) * vec3(0.85, 1.4, 1.3), 0.36) * 0.65;
    return min(min(spine, ribs), skull) + n * 0.75;
  }
  if (v == 3) {
    // 3. Руины орбитального форта: расколотое полукольцо + сломанный шпиль + дрейфующий бастион
    float halfRing = max(sdTorus(q, vec2(0.76, 0.095)), -(q.x + 0.10));
    float stub = sdBox(q - vec3(-0.08, 0.12, 0.0), vec3(0.20, 0.34, 0.20)) - 0.03;
    float brokenTur = sdBox(rotZ(q - vec3(-0.56, -0.28, 0.22), 0.65), vec3(0.18, 0.14, 0.16)) - 0.02;
    float debris = sdBox(rotY(q - vec3(0.32, 0.36, -0.28), 0.9), vec3(0.14, 0.06, 0.12));
    return min(min(halfRing, stub), min(brokenTur, debris)) + n;
  }
  // 0. Разломленный имперский крейсер (две половины корпуса + соборный мостик + обломки)
  float bow   = sdBox(rotZ(q - vec3( 0.42,  0.04, 0.0), -0.14), vec3(0.44, 0.16, 0.22)) - 0.03;
  float stern = sdBox(rotZ(q - vec3(-0.46, -0.06, 0.04), 0.18), vec3(0.38, 0.18, 0.24)) - 0.03;
  float bridge = sdBox(q - vec3(-0.34, 0.22, 0.04), vec3(0.20, 0.17, 0.14)) - 0.02;
  float prow = sdOct((q - vec3(0.82, 0.0, 0.0)) * vec3(0.95, 1.5, 1.4), 0.34) * 0.62;
  float shard = sdBox(rotY(q - vec3(0.02, 0.34, -0.26), 0.8), vec3(0.14, 0.07, 0.10)) - 0.02;
  return min(min(min(bow, stern), bridge), min(prow, shard)) + n;
}

// 3D SDF Хроно-тессеракта (аномалия uVariant == 1)
float mapTesseract(vec3 p, float t) {
  vec3 q1 = rotY(rotX(p, t * 0.42 + 0.4), t * 0.55 + uSeed);
  vec3 q2 = rotZ(rotY(p, -t * 0.72), t * 0.48 + uSeed);
  float outerCube = sdBoxFrame(q1, vec3(0.56), 0.046);
  float innerOct  = sdOct(q2, 0.38);
  float ring = sdTorus(rotX(rotY(p, t * 0.28), 1.15), vec2(0.84, 0.026));
  return min(min(outerCube, innerOct), ring);
}

// 3D SDF скопления из 5 вращающихся каменных астероидов (поле uVariant == 0)
float mapAsteroids(vec3 p, float t) {
  vec3 q = rotY(rotX(p, 0.32), t * 0.24 + uSeed);
  float d0 = length(q - vec3(-0.08,  0.04,  0.02)) - 0.34;
  float d1 = length(q - vec3( 0.56,  0.24, -0.18)) - 0.24;
  float d2 = length(q - vec3(-0.58, -0.22,  0.20)) - 0.26;
  float d3 = length(q - vec3( 0.22, -0.48,  0.34)) - 0.20;
  float d4 = length(q - vec3(-0.34,  0.46, -0.32)) - 0.19;
  float d = min(min(d0, min(d1, d2)), min(d3, d4));
  float crag = (fbm3(q * 4.6 + vec3(uSeed * 0.3)) - 0.5) * 0.16;
  return d + crag;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 ro = vec3(vLocal, 3.6);
  vec3 rd = normalize(vec3(vLocal * 0.08, -1.0));
  vec3 L = normalize(uLightDir);
  vec3 seedVec = vec3(fract(uSeed * 0.013) * 19.0, fract(uSeed * 0.029) * 23.0, fract(uSeed * 0.047) * 17.0);
  float dist2d = length(vLocal);

  // ── 11. Чёрная дыра (релятивистский аккреционный диск + фотонное кольцо) ──
  if (uKind == 11) {
    vec3 ringN = normalize(vec3(0.16, 0.90, 0.40));
    float denom = dot(rd, ringN);
    float bhMask = 1.0 - smoothstep(0.62, 0.70, dist2d);
    float pd = (dist2d - 0.70) * 13.5;
    float photon = exp(-(pd * pd)) * 2.1;
    float halo = exp(-max(0.0, dist2d - 0.66) * 2.4) * 0.62;
    vec3 col = mix(uColA, vec3(1.0, 0.95, 0.82), 0.52) * (photon + halo);
    float alpha = clamp(bhMask + (photon + halo) * 0.74, 0.0, 1.0);

    vec4 rFront = vec4(0.0), rBack = vec4(0.0);
    if (abs(denom) > 0.002) {
      float tR = -dot(ro, ringN) / denom;
      if (tR > 0.0) {
        vec3 rp = ro + rd * tR;
        float rr = length(rp);
        if (rr > 0.72 && rr < 2.45) {
          float ang = atan(rp.z, rp.x) + uTime * 0.75 + (2.4 / (rr + 0.2));
          float band = fbm3(vec3(cos(ang) * rr * 2.3, sin(ang) * rr * 2.3, rr * 4.2));
          float env = smoothstep(0.72, 0.92, rr) * (1.0 - smoothstep(1.60, 2.45, rr));
          float doppler = 0.72 + 0.46 * clamp(rp.x / max(rr, 0.1), -1.0, 1.0);
          vec3 dCol = mix(uColB, vec3(1.0, 0.94, 0.76), clamp(band * 1.18, 0.0, 1.0)) * doppler * 1.7;
          float dA = clamp(env * (0.48 + band * 0.52), 0.0, 0.95);
          if (rp.z > 0.0) rFront = vec4(dCol, dA);
          else rBack = vec4(dCol, dA);
        }
      }
    }
    vec3 finalCol = mix(rBack.rgb, col, clamp(bhMask + photon * 0.5, 0.0, 1.0));
    finalCol = mix(finalCol, vec3(0.004, 0.005, 0.010), bhMask * (1.0 - rFront.a));
    finalCol += mix(uColA, vec3(1.0, 0.96, 0.84), 0.55) * photon * 0.65;
    finalCol = mix(finalCol, rFront.rgb, rFront.a);
    float outA = max(max(alpha, rBack.a), rFront.a);
    if (outA < 0.008) discard;
    outColor = vec4(aces(finalCol), outA);
    return;
  }

  // ── 12. 5 моделей 3D Станций (Порт, Рамилиес, Кузница Механикус, Цитадель Хаоса, Ксено-шпиль) ──
  if (uKind == 12) {
    float halo = exp(-max(0.0, dist2d - 0.55) * 4.4) * (0.30 + uHighlight * 0.32);
    vec3 col = uAtmoCol * halo;
    float alpha = clamp(halo * 0.68, 0.0, 0.74);
    if (dist2d < 1.36) {
      float t = 2.15;
      float hit = 0.0;
      vec3 p = vec3(0.0);
      for (int i = 0; i < 24; i++) {
        p = ro + rd * t;
        float d = mapStation(p, uTime, uVariant);
        if (d < 0.008) { hit = 1.0; break; }
        t += d * 0.90;
        if (t > 5.0) break;
      }
      if (hit > 0.5) {
        float e = 0.015;
        vec3 N = normalize(vec3(
          mapStation(p + vec3(e,0,0), uTime, uVariant) - mapStation(p - vec3(e,0,0), uTime, uVariant),
          mapStation(p + vec3(0,e,0), uTime, uVariant) - mapStation(p - vec3(0,e,0), uTime, uVariant),
          mapStation(p + vec3(0,0,e), uTime, uVariant) - mapStation(p - vec3(0,0,e), uTime, uVariant)
        ));
        float diff = clamp(dot(N, L), 0.0, 1.0);
        vec3 H = normalize(L - rd);
        float spec = pow(max(1e-4, clamp(dot(N, H), 0.0, 1.0)), 24.0);
        float fres = pow(max(1e-4, 1.0 - clamp(dot(N, -rd), 0.0, 1.0)), 2.5);
        vec3 q = rotY(rotX(p, 0.44), uTime * 0.34 + uSeed);
        float win = smoothstep(0.62, 0.85, noise3(q * 18.0)) * smoothstep(0.04, 0.14, abs(q.y));
        float beacon = smoothstep(0.68, 0.82, length(q.xz)) * (0.55 + 0.45 * sin(uTime * 4.5 + atan(q.z, q.x) * 4.0));
        vec3 hull = mix(uColA, uColB, smoothstep(-0.4, 0.5, q.y));
        vec3 accentGlow = vec3(1.0, 0.82, 0.44) * win * 1.25;
        if (uVariant == 2) {
          // Раскалённая печь-реактор Механикус в центре кузницы
          float furnace = 1.0 - smoothstep(0.22, 0.38, length(q));
          accentGlow += vec3(1.0, 0.46, 0.10) * (furnace * 2.4 + beacon * 0.7);
        } else if (uVariant == 3) {
          // Зловещее багрово-варповое свечение разломов на чёрной цитадели Хаоса
          float riftEye = exp(-length(q) * 4.5) * (0.75 + 0.35 * sin(uTime * 5.2));
          accentGlow = uAtmoCol * (riftEye * 2.6 + smoothstep(0.58, 0.86, ridged3(q * 9.0)) * 1.15);
        } else if (uVariant == 4) {
          // Переливающийся психокость-кристалл ксено-шпиля
          accentGlow = mix(uAtmoCol, vec3(0.75, 1.0, 0.96), 0.45) * (fres * 1.45 + exp(-length(q) * 3.8) * 1.5);
        } else if (uVariant == 1) {
          // Огни ангаров и пустотных щитов крепости Рамилиес
          accentGlow += uAtmoCol * (smoothstep(0.55, 0.78, max(abs(q.x), abs(q.z))) * 0.75);
        }
        col = hull * (0.20 + diff * 1.16) * mix(vec3(1.0), uStarCol, 0.25)
          + vec3(0.95, 0.97, 1.0) * spec * (uVariant == 4 ? 0.90 : 0.55)
          + uAtmoCol * (fres * 0.58 + beacon * 0.75)
          + accentGlow;
        alpha = 1.0;
      }
    }
    if (alpha < 0.008) discard;
    outColor = vec4(aces(col), alpha);
    return;
  }

  // ── 13. 4 модели 3D Варп-врат (Паутина, Дольмен Некронов, Гиро-Археотех, Око Разлома) ──
  if (uKind == 13) {
    float halo = exp(-max(0.0, dist2d - 0.50) * 3.4) * (0.44 + uHighlight * 0.30);
    vec3 col = uAtmoCol * halo;
    float alpha = clamp(halo * 0.74, 0.0, 0.84);
    float pr = length(vLocal);
    float portalLim = (uVariant == 1) ? 0.64 : (uVariant == 2) ? 0.52 : 0.76;
    if (pr < portalLim) {
      float ang = atan(vLocal.y, vLocal.x) - uTime * (uVariant == 3 ? 2.1 : 1.45) + (1.8 / (pr + 0.22));
      float vort = (uVariant == 1)
        ? ridged3(vec3(vLocal * 5.2, uTime * 0.45 + uSeed))
        : fbm3(vec3(cos(ang) * pr * 3.8, sin(ang) * pr * 3.8, uTime * 0.35 + uSeed));
      float vEnv = (1.0 - smoothstep(portalLim * 0.72, portalLim, pr)) * (0.55 + 0.45 * vort);
      vec3 vCol = mix(uColA, uAtmoCol * 1.55, vort) + vec3(0.88, 0.96, 1.0) * exp(-pr * 4.4) * (uVariant == 2 ? 2.1 : 1.3);
      col = mix(col, vCol, clamp(vEnv * 1.22, 0.0, 0.96));
      alpha = max(alpha, clamp(vEnv * 1.15, 0.0, 0.96));
    }
    if (dist2d < 1.36) {
      float t = 2.15;
      float hit = 0.0;
      vec3 p = vec3(0.0);
      for (int i = 0; i < 24; i++) {
        p = ro + rd * t;
        float d = mapWarpGate(p, uTime, uVariant);
        if (d < 0.008) { hit = 1.0; break; }
        t += d * 0.90;
        if (t > 5.0) break;
      }
      if (hit > 0.5) {
        float e = 0.015;
        vec3 N = normalize(vec3(
          mapWarpGate(p + vec3(e,0,0), uTime, uVariant) - mapWarpGate(p - vec3(e,0,0), uTime, uVariant),
          mapWarpGate(p + vec3(0,e,0), uTime, uVariant) - mapWarpGate(p - vec3(0,e,0), uTime, uVariant),
          mapWarpGate(p + vec3(0,0,e), uTime, uVariant) - mapWarpGate(p - vec3(0,0,e), uTime, uVariant)
        ));
        float diff = clamp(dot(N, L), 0.0, 1.0);
        float spec = pow(max(1e-4, clamp(dot(N, normalize(L - rd)), 0.0, 1.0)), 26.0);
        float rune = smoothstep(0.62, 0.86, (uVariant == 1) ? ridged3(p * 11.0) : noise3(p * 14.0 + vec3(uSeed)));
        vec3 metal = mix(vec3(0.14, 0.14, 0.18), uColB, 0.62);
        col = metal * (0.22 + diff * 1.15) + vec3(1.0, 0.94, 0.84) * spec * 0.68 + uAtmoCol * (rune * 1.55 + 0.20);
        alpha = 1.0;
      }
    }
    if (alpha < 0.008) discard;
    outColor = vec4(aces(col), alpha);
    return;
  }

  // ── 14. 4 модели 3D Космических скитальцев и обломков (Крейсер, Амальгама, Ксено-остов, Руины форта) ──
  if (uKind == 14) {
    float halo = exp(-max(0.0, dist2d - 0.58) * 5.0) * (0.22 + uHighlight * 0.28);
    vec3 col = uAtmoCol * halo;
    float alpha = clamp(halo * 0.58, 0.0, 0.65);
    if (dist2d < 1.36) {
      float t = 2.15;
      float hit = 0.0;
      vec3 p = vec3(0.0);
      for (int i = 0; i < 24; i++) {
        p = ro + rd * t;
        float d = mapDerelict(p, uTime, uVariant);
        if (d < 0.009) { hit = 1.0; break; }
        t += d * 0.88;
        if (t > 5.0) break;
      }
      if (hit > 0.5) {
        float e = 0.016;
        vec3 N = normalize(vec3(
          mapDerelict(p + vec3(e,0,0), uTime, uVariant) - mapDerelict(p - vec3(e,0,0), uTime, uVariant),
          mapDerelict(p + vec3(0,e,0), uTime, uVariant) - mapDerelict(p - vec3(0,e,0), uTime, uVariant),
          mapDerelict(p + vec3(0,0,e), uTime, uVariant) - mapDerelict(p - vec3(0,0,e), uTime, uVariant)
        ));
        float diff = clamp(dot(N, L), 0.0, 1.0);
        float spec = pow(max(1e-4, clamp(dot(N, normalize(L - rd)), 0.0, 1.0)), 16.0);
        float scar = noise3(p * 11.0 + seedVec);
        vec3 rust = mix(uColA * 0.72, uColB * 1.12, scar);
        float sosPulse = smoothstep(0.25, 0.95, sin(uTime * 4.6 + uSeed));
        float sosSpot = exp(-length(p - vec3(0.14, 0.12, 0.22)) * 8.5) * sosPulse;
        vec3 beaconCol = (uVariant == 2) ? vec3(0.45, 0.95, 0.92) : (uVariant == 3) ? vec3(0.55, 0.84, 1.0) : vec3(1.0, 0.54, 0.18);
        float deckGlow = (uVariant == 1) ? smoothstep(0.74, 0.92, noise3(p * 17.0)) * 0.95 : 0.0;
        col = rust * (0.16 + diff * 1.14) * mix(vec3(1.0), uStarCol, 0.28)
          + vec3(0.86, 0.90, 0.96) * spec * 0.34
          + beaconCol * (sosSpot * 2.3 + deckGlow)
          + uAtmoCol * pow(max(1e-4, 1.0 - clamp(dot(N, -rd), 0.0, 1.0)), 3.0) * (0.30 + uHighlight * 0.45);
        alpha = 1.0;
      }
    }
    if (alpha < 0.008) discard;
    outColor = vec4(aces(col), alpha);
    return;
  }

  // ── 15. 4 модели 3D Аномалий (Вихрь Имматериума, Хроно-тессеракт, Пси-шторм, Зев Пустоты) ──
  if (uKind == 15) {
    float r = dist2d;
    if (uVariant == 1) {
      // 1. Хроно-тессеракт: настоящий 3D SDF вращающийся гиперкуб с парящим кристаллом и временными кольцами
      float wave = exp(-pow((r - 0.82) * 8.0, 2.0)) * (0.45 + 0.25 * sin(uTime * 3.0 - r * 12.0));
      float glow = exp(-r * 2.2) * (0.55 + uHighlight * 0.30);
      vec3 col = mix(uColA, uAtmoCol, 0.65) * (glow + wave);
      float alpha = clamp(glow * 0.72 + wave * 0.78, 0.0, 0.85);
      if (r < 1.32) {
        float t = 2.15;
        float hit = 0.0;
        vec3 p = vec3(0.0);
        for (int i = 0; i < 24; i++) {
          p = ro + rd * t;
          float d = mapTesseract(p, uTime);
          if (d < 0.008) { hit = 1.0; break; }
          t += d * 0.90;
          if (t > 5.0) break;
        }
        if (hit > 0.5) {
          float e = 0.015;
          vec3 N = normalize(vec3(
            mapTesseract(p + vec3(e,0,0), uTime) - mapTesseract(p - vec3(e,0,0), uTime),
            mapTesseract(p + vec3(0,e,0), uTime) - mapTesseract(p - vec3(0,e,0), uTime),
            mapTesseract(p + vec3(0,0,e), uTime) - mapTesseract(p - vec3(0,0,e), uTime)
          ));
          float fres = pow(max(1e-4, 1.0 - clamp(dot(N, -rd), 0.0, 1.0)), 1.9);
          float diff = clamp(dot(N, L), 0.0, 1.0);
          col = mix(uColB, uAtmoCol * 1.45, fres) * (0.55 + diff * 0.85) + vec3(0.88, 0.98, 1.0) * fres * 1.25;
          alpha = 1.0;
        }
      }
      if (alpha < 0.008) discard;
      outColor = vec4(aces(col), alpha);
      return;
    }
    float ang = atan(vLocal.y, vLocal.x);
    if (uVariant == 2) {
      // 2. Психический шторм: двойная электрическая спираль + яркие ветвящиеся молнии
      float sw = ang * 2.0 + (3.2 / (r + 0.25)) - uTime * 1.65;
      float bolt = pow(max(1e-4, clamp(ridged3(vec3(cos(sw) * r * 2.8, sin(sw) * r * 2.8, uTime * 0.65 + uSeed)), 0.0, 1.0)), 2.6);
      float env = 1.0 - smoothstep(0.35, 1.38, r);
      float eye = exp(-r * r * 12.0) * (1.2 + 0.4 * sin(uTime * 8.0));
      vec3 col = mix(uColA, uColB, bolt) * (bolt * 2.2 * env + env * 0.35) + uAtmoCol * (eye * 1.8 + bolt * env * 1.2);
      float alpha = clamp(env * (0.28 + bolt * 1.35) + eye * 0.95, 0.0, 0.96);
      if (alpha < 0.008) discard;
      outColor = vec4(aces(col), alpha);
      return;
    }
    if (uVariant == 3) {
      // 3. Зев Пустоты: тёмная гравитационная воронка + багрово-фиолетовые щупальца
      float sw = ang - (2.2 / (r + 0.30)) + uTime * 0.72;
      float tendril = ridged3(vec3(cos(sw) * r * 3.0, sin(sw) * r * 3.0, uTime * 0.22 + uSeed));
      float env = 1.0 - smoothstep(0.45, 1.38, r);
      float hole = 1.0 - smoothstep(0.24, 0.44, r);
      float lens = exp(-pow((r - 0.46) * 10.5, 2.0)) * 1.75;
      vec3 col = mix(uColA, uColB, tendril) * (tendril * tendril * 1.5 * env) + uAtmoCol * lens;
      col = mix(col, vec3(0.01, 0.006, 0.025), hole * 0.96);
      float alpha = clamp(hole * 0.95 + lens * 0.85 + tendril * env * 0.82, 0.0, 0.96);
      if (alpha < 0.008) discard;
      outColor = vec4(aces(col), alpha);
      return;
    }
    // 0. Вихрь Имматериума: тёмное ядро + закрученные 3D плазменные ленты
    float swirl1 = ang + (2.6 / (r + 0.28)) - uTime * 0.95;
    float swirl2 = ang - (1.9 / (r + 0.34)) + uTime * 1.25;
    float fA = ridged3(vec3(cos(swirl1) * r * 2.4, sin(swirl1) * r * 2.4, uTime * 0.30 + uSeed));
    float fB = fbm3(vec3(cos(swirl2) * r * 3.1, sin(swirl2) * r * 3.1, -uTime * 0.24 + uSeed));
    float env = (1.0 - smoothstep(0.45, 1.38, r));
    float filaments = pow(max(1e-4, clamp(fA, 0.0, 1.0)), 2.2) * env;
    float coreDark = 1.0 - smoothstep(0.14, 0.34, r);
    float coreRim = exp(-pow((r - 0.32) * 9.0, 2.0)) * (0.85 + 0.35 * sin(uTime * 4.0 + ang * 3.0));
    vec3 col = mix(uColA, uColB, fB) * (filaments * 1.65 + env * fB * 0.55)
      + uAtmoCol * (coreRim * 1.55 + filaments * 0.85);
    col = mix(col, vec3(0.03, 0.01, 0.06), coreDark * 0.86);
    float alpha = clamp(env * (0.35 + filaments * 1.1 + fB * 0.55) + coreRim * 0.85 + coreDark * 0.78, 0.0, 0.96);
    if (alpha < 0.008) discard;
    outColor = vec4(aces(col), alpha);
    return;
  }

  // ── 16. 4 модели 3D Космических полей (3D-Астероиды, Пылевая туманность, Радиация Черенкова, Грав-водоворот) ──
  if (uKind == 16) {
    float r = dist2d;
    float env = 1.0 - smoothstep(0.32, 1.42, r);
    if (uVariant == 0) {
      // 0. Настоящее скопление из 5 освещённых звездой 3D-астероидов в лёгкой пылевой дымке
      float dust = fbm3(vec3(vLocal * 2.2, uTime * 0.08 + uSeed)) * env * 0.42;
      vec3 col = uColA * dust * 0.85;
      float alpha = clamp(dust * 0.75 + env * uHighlight * 0.18, 0.0, 0.55);
      if (r < 1.32) {
        float t = 2.15;
        float hit = 0.0;
        vec3 p = vec3(0.0);
        for (int i = 0; i < 22; i++) {
          p = ro + rd * t;
          float d = mapAsteroids(p, uTime);
          if (d < 0.010) { hit = 1.0; break; }
          t += d * 0.88;
          if (t > 5.0) break;
        }
        if (hit > 0.5) {
          float e = 0.018;
          vec3 N = normalize(vec3(
            mapAsteroids(p + vec3(e,0,0), uTime) - mapAsteroids(p - vec3(e,0,0), uTime),
            mapAsteroids(p + vec3(0,e,0), uTime) - mapAsteroids(p - vec3(0,e,0), uTime),
            mapAsteroids(p + vec3(0,0,e), uTime) - mapAsteroids(p - vec3(0,0,e), uTime)
          ));
          float diff = clamp(dot(N, L), 0.0, 1.0);
          float vein = smoothstep(0.68, 0.90, noise3(p * 12.0 + seedVec));
          vec3 rock = mix(uColA * 0.72, uColB * 1.15, noise3(p * 7.0 + seedVec));
          col = rock * (0.14 + diff * 1.18) * mix(vec3(1.0), uStarCol, 0.30) + uAtmoCol * (vein * 0.55);
          alpha = 1.0;
        }
      }
      if (alpha < 0.008) discard;
      outColor = vec4(aces(col), alpha);
      return;
    }
    if (uVariant == 3) {
      // 3. Гравитационный водоворот: концентрические искажённые кольца + спиральные потоки обломков
      float ang = atan(vLocal.y, vLocal.x);
      float rings = pow(max(1e-4, 0.5 + 0.5 * sin(r * 22.0 - uTime * 2.4)), 3.2) * env;
      float sw = ang + (3.0 / (r + 0.32)) - uTime * 0.85;
      float stream = ridged3(vec3(cos(sw) * r * 2.6, sin(sw) * r * 2.6, uSeed * 0.2)) * env;
      vec3 col = mix(uColA, uColB, stream) * (stream * 1.35 + rings * 0.75) + uAtmoCol * (rings * 1.15 + exp(-r * 4.5));
      float alpha = clamp(stream * 0.92 + rings * 0.65 + env * 0.20, 0.0, 0.94);
      if (alpha < 0.008) discard;
      outColor = vec4(aces(col), alpha);
      return;
    }
    // 1. Пылевая туманность / 2. Радиационный шторм Черенкова
    vec3 p3 = rotY(vec3(vLocal * 1.65, 0.35), uTime * (uVariant == 2 ? 0.24 : 0.12) + uSeed);
    float cl1 = fbm3(p3 * 1.9 + seedVec);
    float cl2 = ridged3(p3 * (uVariant == 2 ? 4.4 : 3.2) - vec3(uTime * (uVariant == 2 ? 0.34 : 0.14)));
    float wisp = smoothstep(0.24, 0.84, cl1 * 0.62 + cl2 * 0.38) * env;
    float sparks = smoothstep(0.75, 0.90, noise3(rotY(vec3(vLocal * 5.6, 0.2), uTime * 0.26 + uSeed) + seedVec)) * env;
    float lightBias = 0.58 + 0.42 * clamp(dot(normalize(vec3(vLocal, 0.6)), L), -1.0, 1.0);
    vec3 col = mix(uColA, uColB, cl1) * (0.65 + cl2 * (uVariant == 2 ? 1.45 : 0.92)) * lightBias
      + uAtmoCol * (sparks * 1.65 + cl2 * env * (uVariant == 2 ? 0.85 : 0.42));
    float alpha = clamp(wisp * 0.88 + sparks * 0.94 + env * uHighlight * 0.22, 0.0, 0.94);
    if (alpha < 0.008) discard;
    outColor = vec4(aces(col), alpha);
    return;
  }

  float b = dot(ro, rd);
  float c = dot(ro, ro) - 1.0;
  float h = b * b - c;
  float tSphere = (h >= 0.0) ? (-b - sqrt(h)) : 1e5;
  // Точное аналитическое сглаживание по дискриминанту h (0 чёрного ободка вокруг звёзд и планет!)
  float sphereEdge = smoothstep(0.0, 0.065, h);

  // 3D наклонные кольца с щелью Кассини и реальной тенью планеты (от звезды!)
  vec4 ringBack = vec4(0.0), ringFront = vec4(0.0);
  if (uHasRing == 1) {
    float tiltA = 0.28 + fract(uSeed * 0.17) * 0.28;
    float yawR = (fract(uSeed * 0.31) - 0.5) * 0.52;
    vec3 ringN = normalize(vec3(yawR, cos(tiltA), sin(tiltA)));
    float denom = dot(rd, ringN);
    if (abs(denom) > 0.002) {
      float tR = -dot(ro, ringN) / denom;
      if (tR > 0.0) {
        vec3 rp = ro + rd * tR;
        float rr = length(rp);
        if (rr > 1.24 && rr < 2.28) {
          float bands = sin(rr * 36.0 + uSeed) * 0.5 + 0.5;
          float fine = fbm3(vec3(rr * 9.5, atan(rp.z, rp.x) * 0.7, uSeed * 0.1));
          float env = smoothstep(1.24, 1.38, rr) * (1.0 - smoothstep(1.94, 2.28, rr));
          float cassini = 1.0 - (1.0 - smoothstep(0.014, 0.062, abs(rr - 1.72))) * 0.78;
          // Реальная тень планеты, отброшенная на кольца от направления света звезды!
          float bSh = dot(rp, L);
          float cSh = dot(rp, rp) - 1.0;
          float inSh = (bSh < 0.0 && (bSh * bSh - cSh) > 0.0) ? 0.14 : 1.0;
          vec3 rCol = mix(uColB * 0.76, uAtmoCol * 1.18, bands * 0.55 + fine * 0.45) * (0.38 + 0.82 * inSh);
          float rA = clamp(env * cassini * (0.40 + bands * 0.34 + fine * 0.24), 0.0, 0.90);
          if (tR < tSphere) ringFront = vec4(rCol, rA);
          else ringBack = vec4(rCol, rA);
        }
      }
    }
  }

  // Внешнее свечение: корона звезды + джеты пульсара ИЛИ атмосферный ореол планеты (точный стык 0.77)
  vec3 haloCol = vec3(0.0);
  float haloA = 0.0;
  float limbR = 0.77;
  if (uKind == 10) {
    float corona = exp(-max(0.0, dist2d - limbR) * 2.6) * 0.62 + exp(-max(0.0, dist2d - limbR) * 6.5) * 0.58;
    float rays = 0.84 + 0.16 * fbm3(vec3(vLocal * 2.8, uTime * 0.24));
    float ax = exp(-abs(vLocal.y) * 11.0) * exp(-abs(vLocal.x) * 1.45);
    float ay = exp(-abs(vLocal.x) * 11.0) * exp(-abs(vLocal.y) * 1.45);
    float flare = (ax + ay) * 0.32;
    float jet = 0.0;
    if (uIsPulsar == 1) {
      float ja = uTime * 0.45 + uSeed;
      vec2 jDir = vec2(cos(ja), sin(ja));
      float along = abs(dot(vLocal, jDir));
      float perp = abs(dot(vLocal, vec2(-jDir.y, jDir.x)));
      float coneW = 0.06 + along * 0.10;
      jet = exp(-(perp * perp) / (coneW * coneW)) * smoothstep(0.55, 1.05, along) * (1.0 - smoothstep(1.8, 2.55, along)) * 1.25;
    }
    haloCol = mix(uAtmoCol, vec3(1.0, 0.96, 0.88), 0.32) * (corona * rays + flare) + vec3(0.62, 0.88, 1.0) * jet;
    haloA = clamp(corona * 0.72 + flare * 0.70 + jet * 0.85, 0.0, 0.92);
  } else {
    float atmGlow = exp(-max(0.0, dist2d - limbR) * 7.2) * (0.34 + uHighlight * 0.26);
    haloCol = uAtmoCol * atmGlow * 1.08;
    haloA = clamp(atmGlow * 0.72, 0.0, 0.76);
  }

  vec3 sphereCol = vec3(0.0);
  if (h >= 0.0 && sphereEdge > 0.002) {
    vec3 hitP = ro + rd * tSphere;
    vec3 N = normalize(hitP);
    vec3 V = -rd;
    float axTilt = 0.16 + fract(uSeed * 0.23) * 0.24;
    vec3 P = rotY(rotX(N, axTilt), uTime * (uKind == 10 ? 0.11 : 0.18) + uSeed);
    float ndl = dot(N, L);
    float diff = smoothstep(-0.15, 0.94, ndl);
    float night = 1.0 - smoothstep(-0.24, 0.16, ndl);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(max(1e-4, 1.0 - ndv), 2.8);

    if (uKind == 10) {
      float gran = fbm3(P * 5.6 + seedVec + vec3(uTime * 0.24, -uTime * 0.16, 0.0));
      float flareN = ridged3(P * 3.6 - vec3(uTime * 0.20));
      float limb = pow(max(1e-4, ndv), 0.42);
      vec3 sc = mix(uColB, uColA, clamp(gran * 0.80 + flareN * 0.45, 0.0, 1.0));
      sc = mix(sc, vec3(1.0, 0.98, 0.92), smoothstep(0.58, 0.92, gran + flareN * 0.36));
      sphereCol = sc * (0.86 + 1.06 * limb) + uAtmoCol * fres * 0.92;
    } else {
      float e = 0.032;
      float f0 = fbm3(P * 3.2 + seedVec);
      float f1 = fbm3(P * 8.2 + seedVec * 1.3);
      float ridge = ridged3(P * 4.5 + seedVec * 0.8);
      // Быстрый однооктавный градиент рельефа (3× быстрее двух лишних fbm3!)
      float nC = noise3(P * 6.4 + seedVec);
      float fx = noise3((P + vec3(e, 0, 0)) * 6.4 + seedVec) - nC;
      float fy = noise3((P + vec3(0, e, 0)) * 6.4 + seedVec) - nC;
      vec3 Nb = normalize(N - vec3(fx, fy, 0.0) * 1.15);
      float bDiff = smoothstep(-0.14, 0.95, dot(Nb, L));
      vec3 H = normalize(L + V);
      float spec = pow(max(1e-4, clamp(dot(Nb, H), 0.0, 1.0)), 26.0);
      vec3 surf = uColA;
      vec3 emis = vec3(0.0);
      float specMask = 0.08;
      float cloudAmt = 0.0;

      if (uKind == 1) {
        // Улей / Столица: пепельные плиты + концентрированные шпили-агломерации (без сплошной сетки)
        surf = mix(uColA * 0.60, uColB * 1.02, smoothstep(0.32, 0.72, f0 * 0.70 + f1 * 0.30));
        float metro = smoothstep(0.52, 0.78, f0);
        float spires = smoothstep(0.60, 0.86, f1) * metro;
        float web = pow(max(1e-4, clamp(ridged3(P * 10.8 + seedVec), 0.0, 1.0)), 4.6) * metro;
        vec3 cityCol = mix(vec3(1.0, 0.76, 0.36), uAtmoCol * 1.18, 0.48);
        emis = cityCol * (spires * 1.40 + web * 1.10) * (night * 1.2 + 0.14);
        cloudAmt = 0.22;
      } else if (uKind == 2) {
        // Мир-кузница: ржавые каньоны + пылающие жерла кузниц
        surf = mix(uColA * 0.78, uColB * 1.15, smoothstep(0.28, 0.76, f0 * 0.7 + ridge * 0.3));
        float vents = pow(max(1e-4, clamp(ridged3(P * 9.8 + seedVec), 0.0, 1.0)), 4.2);
        emis = vec3(1.0, 0.44, 0.14) * vents * (night * 1.3 + 0.34);
        cloudAmt = 0.14;
      } else if (uKind == 3) {
        // Ледяной мир
        surf = mix(uColA * 0.82, uColB * 1.20, smoothstep(0.30, 0.74, f0));
        surf = mix(surf, uAtmoCol * 0.75, smoothstep(0.52, 0.86, ridge) * 0.36);
        specMask = 0.40;
        cloudAmt = 0.24;
      } else if (uKind == 4) {
        // Вулканический / Лавовый мир смерти
        surf = mix(uColA * 0.48, uColB * 0.78, smoothstep(0.30, 0.72, f0));
        float lava = pow(max(1e-4, clamp(ridged3(P * 6.8 + seedVec + vec3(uTime * 0.02)), 0.0, 1.0)), 3.1);
        emis = vec3(1.0, 0.36, 0.10) * lava * 1.9;
      } else if (uKind == 5) {
        // Пустынный мир
        float dune = fbm3(vec3(P.x * 5.0, P.y * 9.5, P.z * 5.0) + seedVec);
        surf = mix(uColA * 0.84, uColB * 1.16, smoothstep(0.28, 0.78, dune * 0.65 + f0 * 0.35));
        cloudAmt = 0.08;
      } else if (uKind == 6) {
        // Газовый гигант: вихревые широтные полосы + великий штормовой глаз
        float turb = fbm3(P * 4.4 + seedVec + vec3(uTime * 0.05, 0.0, 0.0));
        float lat = 0.5 + 0.5 * sin((P.y * 8.4 + turb * 2.3) * 1.6);
        vec3 eyePos = normalize(vec3(0.45, -0.20, 0.86));
        float storm = exp(-dot(P - eyePos, P - eyePos) * 26.0);
        surf = mix(uColA, uColB, smoothstep(0.18, 0.86, lat));
        surf = mix(surf, uAtmoCol * 1.28, storm * 0.58);
        bDiff = diff;
      } else if (uKind == 7 || uKind == 0) {
        // Живой океанический / Агримир: океаны, зелёные материки, полярные шапки и облака
        float sea = (uKind == 7) ? 0.60 : 0.46;
        float land = smoothstep(sea - 0.04, sea + 0.05, f0 * 0.75 + f1 * 0.25);
        float polar = smoothstep(0.74, 0.90, abs(P.y) + (f0 - 0.5) * 0.14);
        surf = mix(uColA * 0.95, uColB * 1.18, land);
        surf = mix(surf, vec3(0.92, 0.95, 0.99), polar * 0.84);
        specMask = mix(0.48, 0.06, land);
        cloudAmt = 0.38;
      } else if (uKind == 8) {
        // Крепость / Святыня
        surf = mix(uColA * 0.80, uColB * 1.12, smoothstep(0.28, 0.74, f0 * 0.65 + ridge * 0.35));
        emis = uAtmoCol * pow(max(1e-4, clamp(f1, 0.0, 1.0)), 4.4) * (night * 0.90 + 0.20);
        cloudAmt = 0.20;
      } else {
        // Каменная луна / Кратеры
        float crat = ridged3(P * 7.8 + seedVec);
        surf = mix(uColA * 0.74, uColB * 1.08, smoothstep(0.25, 0.80, f0 * 0.6 + crat * 0.4));
      }

      if (uShattered == 1) {
        float crack = pow(max(1e-4, clamp(ridged3(P * 5.0 + seedVec * 0.7), 0.0, 1.0)), 4.4);
        surf *= 0.66;
        emis += vec3(1.0, 0.28, 0.16) * crack * 2.5;
      }

      vec3 starTint = mix(vec3(1.0), uStarCol, 0.34);
      vec3 lit = surf * (0.065 + bDiff * 1.15) * starTint + vec3(1.0, 0.96, 0.90) * spec * specMask * diff + emis;
      if (cloudAmt > 0.01) {
        vec3 Pc = rotY(P, uTime * 0.045);
        float cl = smoothstep(0.48, 0.80, fbm3(Pc * 4.5 + seedVec * 1.9));
        lit = mix(lit, vec3(0.95, 0.97, 1.0) * (0.07 + diff * 1.05) * starTint, cl * cloudAmt);
      }
      lit += uAtmoCol * fres * (0.26 + diff * 0.84 + uHighlight * 0.30);
      sphereCol = lit;
    }
  }

  vec3 col = haloCol;
  float a = haloA;
  if (ringBack.a > 0.005) { col = mix(col, ringBack.rgb, ringBack.a); a = max(a, ringBack.a); }
  if (sphereEdge > 0.005) { col = mix(col, sphereCol, sphereEdge); a = max(a, sphereEdge); }
  if (ringFront.a > 0.005) { col = mix(col, ringFront.rgb, ringFront.a); a = max(a, ringFront.a); }
  if (a < 0.008) discard;
  outColor = vec4(aces(col), clamp(a, 0.0, 1.0));
}
`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || "system3d shader error";
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

function linkProg(gl, vsSrc, fsSrc, uniforms) {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || "system3d link error";
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  const u = {};
  for (const k of uniforms) u[k] = gl.getUniformLocation(prog, k);
  return { prog, u };
}

/** Палитра космического настроения системы (уникальная для каждого типа звезды и характера системы). */
function resolveSystemMood(lay, vis) {
  const mainStar = lay?.groups?.[0]?.stars?.[0];
  const cls = mainStar?.system?.starClass || "yellowDwarf";
  const feats = lay?.actor?.system?.systemFeatures || [];
  if (cls === "blackHole" || feats.includes("warpTurbulence") || feats.includes("illOmened")) {
    return { moodA: [0.16, 0.07, 0.24], moodB: [0.56, 0.16, 0.34], isBH: cls === "blackHole" ? 1 : 0 };
  }
  if (cls === "blueGiant" || cls === "whiteStar" || cls === "pulsar") {
    return { moodA: [0.06, 0.18, 0.38], moodB: [0.24, 0.56, 0.86], isBH: 0 };
  }
  if (cls === "redGiant" || cls === "redDwarf" || cls === "protostar") {
    return { moodA: [0.22, 0.07, 0.06], moodB: [0.64, 0.24, 0.12], isBH: 0 };
  }
  return { moodA: vis.armRgb, moodB: vis.coreRgb, isBH: 0 };
}

/** Подбирает подмодель `0..count-1` с учётом явного выбора ГМа, ключевых слов, фракции и анти-дубликации. */
function pickModelVariant(kind, count, explicitRaw, preferredIdx, hash, usedFingerprints) {
  if (explicitRaw !== undefined && explicitRaw !== null && explicitRaw !== "") {
    const num = Number(explicitRaw);
    if (Number.isInteger(num) && num >= 0 && num < count) {
      usedFingerprints?.add(`${kind}:${num}`);
      return num;
    }
  }
  const start = (Number.isInteger(preferredIdx) && preferredIdx >= 0 && preferredIdx < count)
    ? preferredIdx
    : (hash % count);
  let chosen = start;
  if (usedFingerprints) {
    for (let step = 0; step < count; step++) {
      const tryIdx = (start + step) % count;
      if (!usedFingerprints.has(`${kind}:${tryIdx}`)) {
        chosen = tryIdx;
        break;
      }
    }
    usedFingerprints.add(`${kind}:${chosen}`);
  }
  return chosen;
}

/** Обогащает 3D-спецификацию любого небесного тела/объекта и гарантирует разнообразие всех 21 3D-моделей и планет. */
export function resolveDiverseBodySpec(b, orbIndex = 0, totalOrbs = 4, usedFingerprints = null, prevKind = -1) {
  const s = b?.system || {};
  const bt = s.bodyType || "planet";
  const h = hashStr(`${b?.id || ""}:${b?.name || ""}:${orbIndex}`);
  const seed = (h % 9973) + 17;
  const txt = `${b?.name || ""} ${s.description || ""} ${s.allegiance || ""}`.toLowerCase();
  const explicitVar = s.modelVariant;

  // 3D-модели не-планетарных объектов системы (21 уникальная модель: 5 станций, 4 врат, 4 скитальца, 4 аномалии, 4 поля)
  if (bt === "station") {
    const alleg = String(s.allegiance || "").toLowerCase();
    let pref = -1;
    if (alleg === "chaos" || /хаос|ерет|чёрн|черн|цитадел|око|chaos|blackstone/.test(txt)) pref = 3;
    else if (alleg === "mechanicus" || /механикус|кузн|верф|док|магос|forge|dock|mechanicus/.test(txt)) pref = 2;
    else if (alleg === "xenos" || /ксенос|эльдар|аэльдар|кристалл|шпиль|маяк|xenos|eldar|spire/.test(txt)) pref = 4;
    else if (/крепост|рамилиес|бастион|форт|цитадел|fort|bastion|ramilies/.test(txt)) pref = 1;
    else if (/порт|кольц|станц|орбитал|port|ring/.test(txt)) pref = 0;
    const variantIdx = pickModelVariant(12, BODY_3D_MODELS.station.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.24, 0.30, 0.38], colB: [0.68, 0.60, 0.46], atmo: [0.52, 0.86, 1.0] },  // 0: Имперский порт
      { colA: [0.26, 0.28, 0.34], colB: [0.78, 0.68, 0.44], atmo: [0.58, 0.90, 1.0] },  // 1: Крепость Рамилиес
      { colA: [0.42, 0.18, 0.14], colB: [0.76, 0.44, 0.24], atmo: [1.0, 0.56, 0.22] },  // 2: Кузница Механикус
      { colA: [0.20, 0.12, 0.22], colB: [0.52, 0.20, 0.26], atmo: [1.0, 0.28, 0.44] },  // 3: Цитадель Хаоса
      { colA: [0.18, 0.38, 0.34], colB: [0.54, 0.86, 0.74], atmo: [0.42, 0.98, 0.84] }  // 4: Ксено-шпиль
    ];
    return { kind: 12, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.station[variantIdx].key };
  }
  if (bt === "warpGate") {
    let pref = -1;
    if (/некрон|дольмен|монолит|зелён|зелен|necron|dolmen|monolith/.test(txt)) pref = 1;
    else if (/архео|гиро|древн|маяк|импер|archeo|gyro/.test(txt)) pref = 2;
    else if (/хаос|разлом|око|раскол|скверн|chaos|rift/.test(txt)) pref = 3;
    else if (/паутин|эльдар|аэльдар|webway|eldar/.test(txt)) pref = 0;
    const variantIdx = pickModelVariant(13, BODY_3D_MODELS.warpGate.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.28, 0.18, 0.58], colB: [0.82, 0.76, 0.62], atmo: [0.68, 0.58, 1.0] },  // 0: Паутина
      { colA: [0.06, 0.28, 0.16], colB: [0.22, 0.32, 0.26], atmo: [0.32, 1.0, 0.52] },  // 1: Дольмен Некронов
      { colA: [0.14, 0.32, 0.62], colB: [0.78, 0.62, 0.34], atmo: [0.48, 0.86, 1.0] },  // 2: Гиро-Археотех
      { colA: [0.46, 0.08, 0.34], colB: [0.44, 0.24, 0.30], atmo: [1.0, 0.30, 0.62] }   // 3: Око Разлома
    ];
    return { kind: 13, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.warpGate[variantIdx].key };
  }
  if (bt === "derelict") {
    let pref = -1;
    if (/скиталец|халк|амальгам|hulk|amalgam/.test(txt)) pref = 1;
    else if (/ксенос|эльдар|био|тиранид|остов|xenos|eldar|husk/.test(txt)) pref = 2;
    else if (/форт|станц|руин|крепост|fort|station|ruin/.test(txt)) pref = 3;
    else if (/крейсер|корабл|линкор|фрегат|cruiser|ship/.test(txt)) pref = 0;
    const variantIdx = pickModelVariant(14, BODY_3D_MODELS.derelict.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.28, 0.24, 0.22], colB: [0.62, 0.52, 0.42], atmo: [0.96, 0.58, 0.26] }, // 0: Крейсер
      { colA: [0.24, 0.26, 0.22], colB: [0.54, 0.50, 0.40], atmo: [0.74, 0.86, 0.38] }, // 1: Скиталец
      { colA: [0.22, 0.30, 0.34], colB: [0.54, 0.68, 0.66], atmo: [0.48, 0.92, 0.88] }, // 2: Ксено-остов
      { colA: [0.26, 0.28, 0.32], colB: [0.58, 0.56, 0.54], atmo: [0.58, 0.82, 1.0] }   // 3: Руины форта
    ];
    return { kind: 14, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.derelict[variantIdx].key };
  }
  if (bt === "anomaly") {
    let pref = -1;
    if (/хроно|врем|тессеракт|куб|парадокс|chrono|time|tesseract|cube/.test(txt)) pref = 1;
    else if (/пси|шторм|молн|эфир|psy|storm|bolt/.test(txt)) pref = 2;
    else if (/пустот|зев|тьм|чёрн|черн|грав|void|maw|dark/.test(txt)) pref = 3;
    else if (/варп|вихр|иммат|warp|vortex/.test(txt)) pref = 0;
    const variantIdx = pickModelVariant(15, BODY_3D_MODELS.anomaly.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.52, 0.12, 0.34], colB: [0.96, 0.28, 0.54], atmo: [1.0, 0.46, 0.78] },  // 0: Вихрь Имматериума
      { colA: [0.16, 0.42, 0.66], colB: [0.88, 0.76, 0.38], atmo: [0.54, 0.94, 1.0] },  // 1: Хроно-тессеракт
      { colA: [0.18, 0.24, 0.62], colB: [0.46, 0.82, 1.0],  atmo: [0.76, 0.92, 1.0] },  // 2: Пси-шторм
      { colA: [0.22, 0.08, 0.38], colB: [0.68, 0.16, 0.42], atmo: [0.84, 0.44, 0.96] }  // 3: Зев Пустоты
    ];
    return { kind: 15, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.anomaly[variantIdx].key };
  }
  if (["dustCloud", "asteroidField", "asteroidCluster", "radiationField", "gravityRiptide", "other"].includes(bt)) {
    let pref = bt === "asteroidCluster" || bt === "asteroidField" ? 0
      : bt === "dustCloud" ? 1
      : bt === "radiationField" ? 2
      : bt === "gravityRiptide" ? 3
      : -1;
    const variantIdx = pickModelVariant(16, BODY_3D_MODELS.field.length, explicitVar, pref, h, usedFingerprints);
    const pals = [
      { colA: [0.34, 0.30, 0.26], colB: [0.68, 0.60, 0.50], atmo: [0.88, 0.78, 0.62] }, // 0: 3D-астероиды
      { colA: [0.46, 0.28, 0.18], colB: [0.86, 0.62, 0.38], atmo: [1.0, 0.78, 0.50] },  // 1: Пылевая туманность
      { colA: [0.14, 0.44, 0.20], colB: [0.48, 0.94, 0.38], atmo: [0.66, 1.0, 0.56] },  // 2: Радиация Черенкова
      { colA: [0.14, 0.28, 0.56], colB: [0.42, 0.78, 1.0],  atmo: [0.64, 0.92, 1.0] }   // 3: Грав-водоворот
    ];
    return { kind: 16, variantIdx, ...pals[variantIdx], ring: 0, shattered: 0, seed, key: BODY_3D_MODELS.field[variantIdx].key };
  }

  let base = resolvePlanet3DSpec({
    id: b.id, name: b.name, bodyType: s.bodyType, starClass: s.starClass,
    worldClass: s.worldClass, worldEnv: s.worldEnv, climate: s.climate,
    description: s.description, orbitalFeatures: s.orbitalFeatures
  }, { asStar: bt === "star" });

  // Если планета не имеет жёсткого класса мира (и не звезда/гигант), разводим по зоне и не повторяем соседа!
  if (bt === "planet" && !s.worldClass) {
    const zKey = s.zone || (orbIndex === 0 ? "innerCauldron" : orbIndex >= totalOrbs - 1 ? "outerReaches" : "primaryBiosphere");
    const zoneKinds = zKey === "innerCauldron" ? [4, 5, 9, 2]
      : zKey === "outerReaches" ? [3, 9, 7, 8]
      : [0, 7, 5, 8, 3];
    let pickedKind = zoneKinds[(h + orbIndex) % zoneKinds.length];
    if (pickedKind === prevKind) {
      pickedKind = zoneKinds[(zoneKinds.indexOf(pickedKind) + 1) % zoneKinds.length];
    }
    const bank = PLANET_VARIANT_BANKS[pickedKind];
    if (bank) {
      const vIdx = (h + orbIndex) % bank.length;
      const ringAuto = (zKey === "outerReaches" && pickedKind === 3 && (h % 3 === 0)) ? 1 : base.ring;
      base = { ...base, ...bank[vIdx], kind: pickedKind, variantIdx: vIdx, ring: ringAuto, hasRing: ringAuto };
    }
  }

  // Гарантируем, что два тела в одной системе не получают одинаковую (kind, variantIdx) пару!
  if (usedFingerprints && base.kind <= 9) {
    const bank = PLANET_VARIANT_BANKS[base.kind];
    if (bank && bank.length > 1) {
      let chosenIdx = Number.isInteger(base.variantIdx) ? base.variantIdx : (h % bank.length);
      for (let step = 0; step < bank.length; step++) {
        const tryIdx = (chosenIdx + step) % bank.length;
        const fp = `${base.kind}:${tryIdx}`;
        if (!usedFingerprints.has(fp)) {
          chosenIdx = tryIdx;
          break;
        }
      }
      const v = bank[chosenIdx];
      const ringVal = (bt === "gasGiant")
        ? (v.ring != null ? v.ring : ((orbIndex + chosenIdx) % 2 === 0 ? 1 : 0))
        : (base.ring || (/кольц|ring/i.test(`${s.description || ""} ${s.orbitalFeatures || ""}`) ? 1 : 0));
      base = { ...base, ...v, variantIdx: chosenIdx, ring: ringVal, hasRing: ringVal };
    }
    usedFingerprints.add(`${base.kind}:${base.variantIdx ?? 0}`);
  }
  return base;
}

const S3D = {
  host: null,
  gl: null,
  ovCtx: null,
  skyProg: null,
  beltProg: null,
  bodyProg: null,
  emptyVao: null,
  quadVao: null,
  quadVbo: null,
  beltVao: null,
  beltVbo: null,
  beltCount: 0,
  beltSig: "",
  glDprCap: 1.15,
  _slowFrames: 0,
  cam: new HololithCamera(),
  actorId: "",
  layout: null,
  ctx: null,
  visCache: null,
  visKey: "",
  moodCache: null,
  shipsCache: [],
  shipsCtxRef: null,
  raf: 0,
  lastNow: 0,
  time: 0,
  hoverId: "",
  hoverWorld: null,
  focusBodyId: "",
  lastSyncedBodyId: "",
  bodyPosMap: new Map(),
  shipTrack: new Map(), // shipId -> { bodyId, fromPos, t0, dur }
  hits: [],
  drag: null,
  _specCache: new Map(),
  _systemSpecs: new Map()
};

/** Детализированные 40k готические орбитальные конструкции (станции, верфи, врата, скитальцы, аномалии). */
function drawOrbitalStructure(ctx, bt, x, y, r, timeSec, col, sel) {
  ctx.save();
  ctx.translate(x, y);
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.4);
  if (bt === "warpGate") {
    // Двойные встречно-вращающиеся врата с астральным ядром
    ctx.strokeStyle = sel ? "#fff4d2" : "#d892ff";
    ctx.lineWidth = 1.45;
    ctx.save();
    ctx.rotate(timeSec * 0.45);
    ctx.setLineDash([5, 3]);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.rotate(-timeSec * 0.75);
    ctx.strokeStyle = "#8ae4ff";
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = `rgba(210, 128, 255, ${(0.35 + pulse * 0.42).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
  } else if (bt === "derelict") {
    // Остов космического скитальца с мигающим аварийным маяком SOS
    ctx.rotate(0.35 + Math.sin(timeSec * 0.25) * 0.08);
    ctx.fillStyle = "rgba(18, 24, 34, 0.92)";
    ctx.strokeStyle = sel ? "#fff4d2" : "#a8b8ca";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.1, -r * 0.25);
    ctx.lineTo(-r * 0.2, -r * 0.62);
    ctx.lineTo(r * 0.45, -r * 0.18);
    ctx.lineTo(r * 1.05, -r * 0.48);
    ctx.lineTo(r * 0.82, r * 0.36);
    ctx.lineTo(r * 0.10, r * 0.58);
    ctx.lineTo(-r * 0.65, r * 0.32);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    const sos = (Math.sin(timeSec * 5.2) > 0.35) ? 1 : 0.18;
    ctx.fillStyle = `rgba(255, 168, 72, ${sos.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(r * 0.22, -r * 0.05, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (bt === "anomaly") {
    // Нестабильный вихрь аномалии с энергетическими дугами
    ctx.strokeStyle = sel ? "#fff4d2" : "#ff6a78";
    ctx.lineWidth = 1.3;
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.rotate(timeSec * (k === 0 ? 0.9 : -1.25) + k * 0.8);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.18 - k * 0.28), r * (0.52 + k * 0.14), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = `rgba(255, 96, 118, ${(0.55 + pulse * 0.4).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
  } else if (bt === "dustCloud" || bt === "asteroidField" || bt === "asteroidCluster" || bt === "radiationField" || bt === "gravityRiptide") {
    // Космические поля, пылевые облака, радиационные и гравитационные аномалии
    const fCol = bt === "radiationField" ? "#84f26e" : bt === "gravityRiptide" ? "#6ec8ff" : bt === "dustCloud" ? "#d6a472" : "#b8a68e";
    const grad = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 1.45);
    grad.addColorStop(0, hexToRgba(fCol, 0.38));
    grad.addColorStop(0.6, hexToRgba(fCol, 0.14));
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.rotate(timeSec * (bt === "gravityRiptide" ? 0.65 : 0.18));
    ctx.strokeStyle = sel ? "#fff4d2" : hexToRgba(fCol, 0.78);
    ctx.lineWidth = 1.15;
    ctx.setLineDash(bt === "gravityRiptide" ? [6, 3] : [3, 4]);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const d = r * (0.35 + (k % 3) * 0.24);
      ctx.fillStyle = hexToRgba(fCol, 0.85);
      ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 1.5 + (k % 2) * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  } else {
    // Имперская орбитальная станция / верфь: вращающееся стыковочное кольцо + готический шпиль + 4 маяка
    ctx.save();
    ctx.rotate(timeSec * 0.28);
    ctx.strokeStyle = hexToRgba(col, 0.72);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2); ctx.stroke();
    // 4 стыковочных пилона и мигающие навигационные огни
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const cx = Math.cos(a) * r * 0.92, cy = Math.sin(a) * r * 0.92;
      ctx.strokeStyle = hexToRgba(col, 0.65);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      const blink = Math.sin(timeSec * 3.8 + k * 1.57) > 0.1;
      ctx.fillStyle = k % 2 === 0 ? (blink ? "#ff5e66" : "rgba(255,94,102,0.28)") : (blink ? "#ffe28c" : "rgba(255,226,140,0.32)");
      ctx.beginPath(); ctx.arc(cx, cy, 1.75, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Центральный готический соборный шпиль станции
    ctx.fillStyle = "rgba(8, 13, 24, 0.94)";
    ctx.strokeStyle = sel ? "#fff4d2" : col;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.78);
    ctx.lineTo(r * 0.34, -r * 0.14);
    ctx.lineTo(r * 0.46, r * 0.38);
    ctx.lineTo(0, r * 0.64);
    ctx.lineTo(-r * 0.46, r * 0.38);
    ctx.lineTo(-r * 0.34, -r * 0.14);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function buildBeltBuffer(layout) {
  const pts = [];
  const rBg = rng(hashStr(layout.actorId || "sys") + 77);
  // 2400 разноцветных мерцающих фоновых звёзд вокруг системы
  for (let i = 0; i < 2400; i++) {
    const th = rBg() * Math.PI * 2;
    const ph = Math.acos(2 * rBg() - 1);
    const rad = 1800 + rBg() * 1400;
    pts.push(
      Math.sin(ph) * Math.cos(th) * rad,
      Math.cos(ph) * rad,
      Math.sin(ph) * Math.sin(th) * rad,
      0.7 + Math.pow(rBg(), 2.1) * 1.6,
      rBg(), rBg(), 0
    );
  }
  // 3D-пояса астероидов (разноцветные обломки + мягкий разброс по высоте)
  for (const bl of (layout.belts || [])) {
    const rr = rng(hashStr(bl.b.id));
    const cx = bl.gr.c[0] - CX, cz = bl.gr.c[1] - CY;
    const count = Math.min(950, Math.max(300, Math.round(bl.r * 1.5)));
    for (let i = 0; i < count; i++) {
      const rOff = bl.r + (rr() + rr() - 1) * 24;
      const a0 = rr() * Math.PI * 2;
      const yH = (rr() + rr() - 1) * 12;
      const spd = (0.045 + rr() * 0.03) * (300 / Math.max(120, bl.r));
      pts.push(rOff, a0, yH, -(0.9 + rr() * 2.0), spd, cx, cz);
    }
  }
  // Тонкий внешний пояс космической пыли/осколков, если в системе нет поясов астероидов
  if (!(layout.belts || []).length) {
    const rr = rng(hashStr(layout.actorId || "dust") + 991);
    const outerR = Math.max(460, (layout.ext || 520) * 0.94);
    for (let i = 0; i < 360; i++) {
      const rOff = outerR + (rr() + rr() - 1) * 42;
      const a0 = rr() * Math.PI * 2;
      const yH = (rr() + rr() - 1) * 16;
      pts.push(rOff, a0, yH, -(0.65 + rr() * 1.05), 0.018 + rr() * 0.015, 0, 0);
    }
  }
  return { arr: new Float32Array(pts), count: pts.length / 7 };
}

function initHost(host) {
  host.innerHTML = `<div class="sv3d-stage"><canvas class="sv3d-gl"></canvas><canvas class="sv3d-ov"></canvas>
    <div class="sv-ctl sv3d-ctl">
      <a data-act="sv-spin" class="${D.spin ? "on" : ""}" data-tooltip="Орбитальное движение"><i class="fa-solid ${D.spin ? "fa-pause" : "fa-play"}"></i></a>
      <a data-act="sv3d-tilt" data-tooltip="Переключить 3D-наклон / вид сверху"><i class="fa-solid fa-layer-group"></i></a>
      <a data-act="sv-fit" data-tooltip="Показать всю систему"><i class="fa-solid fa-expand"></i></a>
      <a data-act="sv-zoom" data-z="1.25" data-tooltip="Приблизить"><i class="fa-solid fa-plus"></i></a>
      <a data-act="sv-zoom" data-z="0.8" data-tooltip="Отдалить"><i class="fa-solid fa-minus"></i></a>
    </div>
    <div class="sv-hover"></div>
  </div>`;
  const glC = host.querySelector(".sv3d-gl");
  const ovC = host.querySelector(".sv3d-ov");
  S3D.host = host;
  S3D.ovCtx = ovC.getContext("2d");

  try {
    const gl = glC.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (gl) {
      S3D.gl = gl;
      S3D.skyProg = linkProg(gl, FULLSCREEN_VS, SKY_FS, [
        "uCamEye", "uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY", "uTime", "uSeed",
        "uBgColor", "uMoodA", "uMoodB", "uStarPos", "uStarCol", "uStarIsBH"
      ]);
      S3D.beltProg = linkProg(gl, BELT_VS, BELT_FS, ["uViewProj", "uTime", "uDpr", "uCamEye", "uStarPos", "uStarIsBH"]);
      S3D.bodyProg = linkProg(gl, BODY_VS, BODY_FS, [
        "uViewProj", "uCamRight", "uCamUp", "uCenter", "uWorldRadius", "uQuadScale",
        "uTime", "uKind", "uVariant", "uHasRing", "uShattered", "uIsPulsar", "uSeed", "uHighlight",
        "uColA", "uColB", "uAtmoCol", "uLightDir", "uStarCol"
      ]);
      S3D.emptyVao = gl.createVertexArray();
      S3D.quadVao = gl.createVertexArray();
      S3D.quadVbo = gl.createBuffer();
      gl.bindVertexArray(S3D.quadVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, S3D.quadVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      S3D.beltVao = gl.createVertexArray();
      S3D.beltVbo = gl.createBuffer();
      gl.bindVertexArray(S3D.beltVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, S3D.beltVbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
      gl.bindVertexArray(null);
    }
  } catch (err) {
    console.warn("warhammer-dbc | System3D WebGL2 init fallback:", err);
    S3D.gl = null;
  }

  // Интерактивность 3D-оррерия (ЛКМ — сдвиг/клик по планете, ПКМ/Shift+ЛКМ — 3D-орбита, колесо — зум; сильное отдаление → возврат к сектору)
  const stage = host.querySelector(".sv3d-stage");
  let outEdgeTicks = 0;
  let lastExitAt = 0;
  stage.addEventListener("wheel", ev => {
    if (ev.target.closest(".sv-ctl")) return;
    ev.preventDefault();
    ev.stopPropagation();
    const r = stage.getBoundingClientRect();
    // Если камера сфокусирована на планете, сильное отдаление сначала мягко возвращает к общему обзору системы
    if (S3D.focusBodyId && ev.deltaY > 0 && S3D.cam.dist > 360) {
      S3D.focusBodyId = "";
      system3DFit();
      outEdgeTicks = 0;
      return;
    }
    const atOuterEdge = !S3D.focusBodyId && ev.deltaY > 0 && S3D.cam.dist >= S3D.cam.maxDist * 0.90;
    S3D.cam.impulseZoom(ev.deltaY, ev.clientX - r.left, ev.clientY - r.top, ev.deltaMode);
    if (atOuterEdge) {
      outEdgeTicks++;
      const nowAt = performance.now();
      if (outEdgeTicks >= 2 && nowAt - lastExitAt > 950) {
        outEdgeTicks = 0;
        lastExitAt = nowAt;
        const backBtn = document.querySelector('#wh-sector [data-act="sys-exit"]');
        backBtn?.click?.();
      }
    } else {
      outEdgeTicks = 0;
    }
  }, { passive: false });

  stage.addEventListener("pointerdown", ev => {
    if (ev.target.closest(".sv-ctl")) return;
    if (ev.button !== 0 && ev.button !== 2) return;
    ev.stopPropagation();
    S3D.cam.stopMomentum();
    S3D.drag = {
      btn: ev.button,
      mode: (ev.button === 2 || ev.shiftKey) ? "orbit" : "pan",
      start: [ev.clientX, ev.clientY],
      last: [ev.clientX, ev.clientY],
      lastAt: performance.now(),
      moved: false
    };
    stage.setPointerCapture(ev.pointerId);
  });

  stage.addEventListener("pointermove", ev => {
    const r = stage.getBoundingClientRect();
    const sx = ev.clientX - r.left, sy = ev.clientY - r.top;
    if (S3D.drag) {
      ev.stopPropagation();
      const dxT = ev.clientX - S3D.drag.start[0], dyT = ev.clientY - S3D.drag.start[1];
      if (!S3D.drag.moved && Math.hypot(dxT, dyT) < 4) return;
      S3D.drag.moved = true;
      const now = performance.now();
      const dt = Math.max(0.008, (now - S3D.drag.lastAt) / 1000);
      if (S3D.drag.mode === "orbit") {
        S3D.cam.orbitByPixels(ev.clientX - S3D.drag.last[0], ev.clientY - S3D.drag.last[1]);
      } else {
        S3D.focusBodyId = "";
        S3D.cam.panByScreenDelta(S3D.drag.last[0] - r.left, S3D.drag.last[1] - r.top, sx, sy, dt);
      }
      S3D.drag.last = [ev.clientX, ev.clientY];
      S3D.drag.lastAt = now;
      return;
    }
    const hit = hitTest(sx, sy);
    S3D.hoverId = hit?.id || "";
    const sysEdActive = editing() && D.sysTool && D.sysTool !== "select";
    const wp = sysEdActive ? S3D.cam.screenToWorld(sx, sy) : null;
    S3D.hoverWorld = wp ? [wp[0], wp[1]] : null;
    if (sysEdActive) {
      stage.style.cursor = D.sysTool === "erase" ? (hit?.kind === "body" ? "not-allowed" : "crosshair") : "crosshair";
    } else {
      stage.style.cursor = hit ? "pointer" : "grab";
    }
    const card = host.querySelector(".sv-hover");
    if (card) {
      if (sysEdActive) {
        const hitBody = hit?.kind === "body" ? S3D.layout?.byId?.get(hit.id) || null : null;
        if (D.sysTool === "erase") {
          if (hitBody) {
            card.className = "sv-hover on";
            card.innerHTML = `<b>Удалить: ${esc(hit.name)}</b><i>ЛКМ — убрать из системы</i>`;
          } else {
            card.classList.remove("on");
          }
        } else if (hitBody && canHostSatellite(hitBody) && D.sysTool !== "star" && D.sysTool !== "asteroidBelt") {
          const satLbl = (D.sysTool === "planet" || D.sysTool === "gasGiant" || D.sysTool === "moon")
            ? "Спутник"
            : (SYS_TOOL_BY_KEY[D.sysTool]?.short || "Объект");
          card.className = "sv-hover on";
          card.innerHTML = `<b>+ ${esc(satLbl)}</b><i>ЛКМ — на орбиту «${esc(hit.name)}»</i>`;
        } else if (wp) {
          const pl = computeOrbitPlacement(S3D.layout, wp[0], wp[1], null, D.sysTool);
          const lbl = SYS_TOOL_BY_KEY[D.sysTool]?.short || "Объект";
          const subTxt = D.sysTool === "star"
            ? (pl.starGroup > 0 ? "Далёкий компаньон" : "Тесная двойная")
            : (ZONES[pl.zone] || "Орбита");
          card.className = "sv-hover on";
          card.innerHTML = `<b>+ ${esc(lbl)}</b><i>ЛКМ · ${esc(subTxt)}</i>`;
        } else {
          card.classList.remove("on");
        }
        if (card.classList.contains("on")) {
          card.style.left = `${Math.min(sx + 16, r.width - (card.offsetWidth || 190) - 8)}px`;
          card.style.top = `${Math.min(sy + 14, r.height - (card.offsetHeight || 48) - 8)}px`;
        }
      } else if (hit) {
        card.className = "sv-hover on";
        card.innerHTML = `<b>${esc(hit.name)}</b><i>${esc(hit.sub)}</i>`;
        card.style.left = `${Math.min(sx + 16, r.width - (card.offsetWidth || 190) - 8)}px`;
        card.style.top = `${Math.min(sy + 14, r.height - (card.offsetHeight || 48) - 8)}px`;
      } else {
        card.classList.remove("on");
      }
    }
  });

  stage.addEventListener("pointerleave", () => {
    S3D.hoverWorld = null;
    S3D.hoverId = "";
    host.querySelector(".sv-hover")?.classList.remove("on");
  });

  stage.addEventListener("pointerup", ev => {
    if (!S3D.drag) return;
    ev.stopPropagation();
    const dr = S3D.drag;
    S3D.drag = null;
    if (dr.moved) return;
    const r = stage.getBoundingClientRect();
    const sx = ev.clientX - r.left, sy = ev.clientY - r.top;
    const hit = hitTest(sx, sy);
    if (dr.btn === 0 && editing() && D.sysTool && D.sysTool !== "select") {
      const hitBody = hit?.kind === "body" ? (S3D.layout?.byId?.get(hit.id) || null) : null;
      const wp = S3D.cam.screenToWorld(sx, sy);
      handleSystemCanvasClick(S3D.layout?.actor, S3D.layout, {
        hitBody,
        worldX: wp?.[0] ?? 0,
        worldZ: wp?.[1] ?? 0
      });
      return;
    }
    if (hit?.kind === "body") {
      D.body = hit.id;
      D.sel = { kind: "system", id: S3D.actorId };
      S3D.lastSyncedBodyId = hit.id;
      if (S3D.focusBodyId && S3D.focusBodyId !== hit.id) S3D.focusBodyId = "";
      CB.refresh();
    } else if (hit?.kind === "ship") {
      D.sel = { kind: "ship", id: hit.id };
      CB.refresh();
    } else if (D.body || S3D.focusBodyId) {
      const wasFocused = !!S3D.focusBodyId;
      D.body = null;
      S3D.focusBodyId = "";
      S3D.lastSyncedBodyId = "";
      if (wasFocused) system3DFit();
      CB.refresh();
    }
  });

  stage.addEventListener("dblclick", ev => {
    ev.stopPropagation();
    const r = stage.getBoundingClientRect();
    const hit = hitTest(ev.clientX - r.left, ev.clientY - r.top);
    if (hit?.kind === "body") {
      D.body = hit.id;
      D.sel = { kind: "system", id: S3D.actorId };
      S3D.lastSyncedBodyId = hit.id;
      system3DFocusBody(hit.id, 520);
      CB.refresh();
    }
  });

  stage.addEventListener("contextmenu", ev => { ev.preventDefault(); ev.stopPropagation(); });
}

function hitTest(sx, sy) {
  let best = null, bd = Infinity;
  for (const h of S3D.hits) {
    const d = Math.hypot(sx - h.x, sy - h.y);
    if (d <= h.r && d < bd) { bd = d; best = h; }
  }
  return best;
}

function rebuildSystemSpecs(lay) {
  S3D._systemSpecs.clear();
  if (!lay) return;
  const used = new Set();
  for (const gr of (lay.groups || [])) {
    gr.stars.forEach((st, si) => {
      S3D._systemSpecs.set(st.id, resolveDiverseBodySpec(st, si, gr.stars.length));
    });
    let prevKind = -1;
    const totalOrbs = Math.max(1, gr.orbits.length);
    gr.orbits.forEach((o, oi) => {
      const sp = resolveDiverseBodySpec(o.b, oi, totalOrbs, used, prevKind);
      prevKind = sp.kind;
      S3D._systemSpecs.set(o.b.id, sp);
      for (let mi = 0; mi < (o.moons || []).length; mi++) {
        const m = o.moons[mi];
        S3D._systemSpecs.set(m.b.id, resolveDiverseBodySpec(m.b, mi, o.moons.length, used, prevKind));
      }
    });
  }
  for (let i = 0; i < (lay.statics || []).length; i++) {
    const st = lay.statics[i];
    S3D._systemSpecs.set(st.b.id, resolveDiverseBodySpec(st.b, i, lay.statics.length, used));
  }
}

function getCachedSpec(b, orbIdx, totalOrbs) {
  const pre = S3D._systemSpecs.get(b.id);
  if (pre) return pre;
  const k = `${b.id}:${b.system.bodyType}:${b.system.modelVariant ?? ""}:${b.system.allegiance || ""}:${b.system.starClass || ""}:${b.system.worldClass || ""}:${b.system.climate || ""}:${b.system.exotic ? 1 : 0}:${orbIdx}`;
  let sp = S3D._specCache.get(k);
  if (!sp) {
    sp = resolveDiverseBodySpec(b, orbIdx, totalOrbs);
    if (S3D._specCache.size > 300) S3D._specCache.clear();
    S3D._specCache.set(k, sp);
  }
  return sp;
}

function renderFrame(now, dt) {
  if (!S3D.host || !S3D.layout || !S3D.ctx) return;
  const tFrame0 = performance.now();
  const stage = S3D.host.querySelector(".sv3d-stage");
  if (!stage) return;
  const r = stage.getBoundingClientRect();
  const vw = Math.max(240, r.width || 1100);
  const vh = Math.max(180, r.height || 660);
  if (Math.abs(vw - S3D.cam.vw) > 1 || Math.abs(vh - S3D.cam.vh) > 1) {
    const ext = Math.max(420, S3D.layout.ext || 640);
    S3D.cam.configure({ width: 1400, height: 1400 }, vw, vh);
    S3D.cam.minDist = 105;
    S3D.cam.maxDist = Math.max(1950, Math.round(ext * 3.1));
    S3D.cam.clampBounds();
  }
  if (D.spin && !document.documentElement?.classList?.contains("wh-anim-off")) {
    S3D.time = (S3D.time + dt) % 3600;
  }

  const glDpr = Math.min(window.devicePixelRatio || 1, S3D.glDprCap);
  const ovDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const pw = Math.round(vw * glDpr), ph = Math.round(vh * glDpr);
  const ow = Math.round(vw * ovDpr), oh = Math.round(vh * ovDpr);
  const glC = stage.querySelector(".sv3d-gl");
  const ovC = stage.querySelector(".sv3d-ov");
  if (glC.width !== pw || glC.height !== ph) { glC.width = pw; glC.height = ph; }
  if (ovC.width !== ow || ovC.height !== oh) { ovC.width = ow; ovC.height = oh; }
  const dpr = glDpr;

  const lay = S3D.layout;
  const isGM = !!game?.user?.isGM;
  const vKey = `${lay.actorId}:${S3D.ctx.sectorName || ""}:${S3D.ctx.A?.visual?.preset || ""}:${S3D.ctx.A?.visual?.seed || 0}`;
  if (!S3D.visCache || S3D.visKey !== vKey) {
    S3D.visKey = vKey;
    S3D.visCache = resolveVisualPalette(S3D.ctx.A?.visual, S3D.ctx.sectorName || "system");
    S3D.moodCache = resolveSystemMood(lay, S3D.visCache);
  }
  const vis = S3D.visCache;
  const mood = S3D.moodCache;

  // Собираем 3D-координаты всех звёзд, планет, газовых гигантов, лун и 3D-объектов (станций, врат, скитальцев, аномалий, полей!)
  const bodies3D = [];
  let mainStarPos = [0, 0, 0];
  let mainStarCol = [1.0, 0.88, 0.62];

  for (const gr of lay.groups) {
    const gcx = gr.c[0] - CX, gcz = gr.c[1] - CY;
    gr.stars.forEach((st, si) => {
      const binAng = S3D.time * 0.25 + si * Math.PI;
      const offR = gr.stars.length > 1 ? 26 : 0;
      const spec = getCachedSpec(st, si, gr.stars.length);
      const rad = Math.max(26, Math.min(50, (bodySize(st.system, false) || 52) * 0.60));
      const pos = [gcx + Math.cos(binAng) * offR, 0, gcz + Math.sin(binAng) * offR];
      if (gr.gi === 0 && si === 0) { mainStarPos = pos; mainStarCol = spec.colA; }
      bodies3D.push({
        id: st.id, name: st.name, sub: STAR_CLASSES[st.system.starClass] || "Звезда",
        pos, r: rad, spec, isStar: true, is3D: true, isPulsar: st.system.starClass === "pulsar", body: st
      });
    });

    const totalOrbs = Math.max(1, gr.orbits.length);
    gr.orbits.forEach((o, oi) => {
      const b = o.b;
      const dur = Math.max(24, Number(o.dur) || 140);
      const baseDeg = Number.isFinite(o.a) ? o.a : Number.isFinite(o.a0) ? o.a0 : ((oi * 137.5 + (hashStr(b.id) % 90)) % 360);
      const ang = ((baseDeg + (S3D.time / dur) * 360) * Math.PI) / 180;
      const incl = (((hashStr(b.id) % 11) - 5) * 0.018);
      o._incl = incl;
      o._oi = oi;
      const wx = gcx + Math.sin(ang) * o.r;
      const wz = gcz - Math.cos(ang) * o.r;
      const wy = Math.sin(ang + oi) * o.r * incl;
      const isSphere = b.system.bodyType === "planet" || b.system.bodyType === "gasGiant";
      const rad = isSphere
        ? Math.max(13, Math.min(31, (bodySize(b.system, false) || 24) * 0.66))
        : 15.5;
      const spec = getCachedSpec(b, oi, totalOrbs);
      const msk = masked(b, isGM);
      bodies3D.push({
        id: b.id, name: msk ? "Неизвестный объект" : b.name,
        sub: msk ? "Не разведано" : (BODY_TYPES[b.system.bodyType]?.label || "Тело"),
        pos: [wx, wy, wz], r: rad, spec, is3D: true, isSphere, isStar: false, main: !!o.main, body: b, o
      });

      // 3D-луны и 3D-станции/врата на орбитах планет
      for (const m of (o.moons || [])) {
        const mDur = Math.max(14, Number(m.dur) || 60);
        const mBase = Number.isFinite(m.a) ? m.a : Number.isFinite(m.a0) ? m.a0 : (hashStr(m.b.id) % 360);
        const mAng = ((mBase + (S3D.time / mDur) * 360) * Math.PI) / 180;
        const mRadOrb = rad + 15 + (m.r || 16) * 0.48;
        const mPos = [wx + Math.sin(mAng) * mRadOrb, wy + Math.sin(mAng * 2) * 3.5, wz - Math.cos(mAng) * mRadOrb];
        const mIsSphere = m.b.system.bodyType === "moon" || m.b.system.bodyType === "planet";
        const mMsk = masked(m.b, isGM);
        bodies3D.push({
          id: m.b.id, name: mMsk ? "Спутник" : m.b.name,
          sub: mMsk ? "Не разведано" : (BODY_TYPES[m.b.system.bodyType]?.label || "Спутник"),
          pos: mPos, r: Math.max(mIsSphere ? 6.0 : 9.0, rad * (mIsSphere ? 0.34 : 0.48)),
          spec: getCachedSpec(m.b, oi, 4),
          is3D: true, isSphere: mIsSphere, isMoon: true, parentPos: [wx, wy, wz], moonOrbR: mRadOrb, body: m.b
        });
      }
    });
  }

  // Статические 3D-объекты системы (аномалии, скитальцы, варп-врата, пылевые облака, астероидные и радиационные поля)
  for (let si = 0; si < (lay.statics || []).length; si++) {
    const st = lay.statics[si];
    const b = st.b;
    const msk = masked(b, isGM);
    const bt = b.system.bodyType;
    const isField = ["dustCloud", "asteroidField", "asteroidCluster", "radiationField", "gravityRiptide"].includes(bt);
    bodies3D.push({
      id: b.id,
      name: msk ? "Неизвестный сигнал" : b.name,
      sub: msk ? "Не разведано" : (BODY_TYPES[bt]?.label || "Объект"),
      pos: [st.x - CX, 0, st.y - CY],
      r: isField ? 24 : 16.5,
      spec: getCachedSpec(b, si, lay.statics.length),
      is3D: true,
      isSphere: false,
      isStar: false,
      isStatic: true,
      body: b
    });
  }

  // Сохраняем свежие 3D-координаты тел; сопровождаем планету только после явного приближения (двойной клик или кнопка «Приблизить»)
  S3D.bodyPosMap.clear();
  for (const it of bodies3D) S3D.bodyPosMap.set(it.id, { pos: it.pos, r: it.r, isStar: it.isStar });
  if (D.body !== S3D.lastSyncedBodyId) {
    S3D.lastSyncedBodyId = D.body || "";
    if (!D.body && S3D.focusBodyId) { S3D.focusBodyId = ""; system3DFit(); }
    else if (D.body && S3D.focusBodyId && S3D.focusBodyId !== D.body) { S3D.focusBodyId = ""; }
  }
  if (S3D.focusBodyId) {
    const fInfo = S3D.bodyPosMap.get(S3D.focusBodyId);
    if (fInfo) {
      if (S3D.cam.fly) {
        // Обновляем цель перелёта на лету, пока планета движется по орбите
        S3D.cam.fly.to.tx = fInfo.pos[0];
        S3D.cam.fly.to.tz = fInfo.pos[2];
      } else {
        const kTrack = 1 - Math.exp(-9 * dt);
        S3D.cam.tx += (fInfo.pos[0] - S3D.cam.tx) * kTrack;
        S3D.cam.tz += (fInfo.pos[2] - S3D.cam.tz) * kTrack;
        S3D.cam.dirty = true;
      }
    }
  }
  S3D.cam.step(now, dt);

  // ── 1. WebGL2 проход: 1a Sky -> 1b Stars & 3D Asteroid Belts -> 1c 3D Billboarded Spheres ──
  const gl = S3D.gl;
  if (gl && S3D.skyProg && S3D.bodyProg) {
    gl.viewport(0, 0, pw, ph);
    gl.disable(gl.BLEND);

    // 1a. Космический фон в настроении системы + зодиакальная пыль + корона звезды
    const ps = S3D.skyProg;
    gl.useProgram(ps.prog);
    gl.bindVertexArray(S3D.emptyVao);
    gl.uniform3fv(ps.u.uCamEye, S3D.cam.eye);
    gl.uniform3fv(ps.u.uCamFwd, S3D.cam.forward);
    gl.uniform3fv(ps.u.uCamRight, S3D.cam.right);
    gl.uniform3fv(ps.u.uCamUp, S3D.cam.up);
    gl.uniform1f(ps.u.uAspect, vw / vh);
    gl.uniform1f(ps.u.uTanHalfY, S3D.cam.tanHalfY);
    gl.uniform1f(ps.u.uTime, S3D.time);
    gl.uniform1f(ps.u.uSeed, (hashStr(lay.actorId || "sys") % 997) + 1);
    gl.uniform3fv(ps.u.uBgColor, vis.bgRgb);
    gl.uniform3fv(ps.u.uMoodA, mood.moodA);
    gl.uniform3fv(ps.u.uMoodB, mood.moodB);
    gl.uniform3fv(ps.u.uStarPos, mainStarPos);
    gl.uniform3fv(ps.u.uStarCol, mainStarCol);
    gl.uniform1f(ps.u.uStarIsBH, mood.isBH);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 1b. 3D звёзды + 3D пояса астероидов
    if (S3D.beltProg && S3D.beltCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      const pb = S3D.beltProg;
      gl.useProgram(pb.prog);
      gl.bindVertexArray(S3D.beltVao);
      gl.uniformMatrix4fv(pb.u.uViewProj, false, S3D.cam.viewProj);
      gl.uniform1f(pb.u.uTime, S3D.time);
      gl.uniform1f(pb.u.uDpr, dpr);
      gl.uniform3fv(pb.u.uCamEye, S3D.cam.eye);
      gl.uniform3fv(pb.u.uStarPos, mainStarPos);
      gl.uniform1f(pb.u.uStarIsBH, mood.isBH);
      gl.drawArrays(gl.POINTS, 0, S3D.beltCount);
    }

    // 1c. Биллбордные 3D-сферы (звёзды, чёрные дыры, планеты, газовые гиганты с кольцами, луны) от дальних к ближним!
    const draw3D = [];
    for (const it of bodies3D) {
      if (!it.spec || (!it.isStar && !it.is3D)) continue;
      const pr = S3D.cam.projectWorld(it.pos[0], it.pos[1], it.pos[2]);
      if (!pr.visible || pr.depth <= 10) continue;
      draw3D.push({ it, depth: pr.depth });
    }
    draw3D.sort((a, b) => b.depth - a.depth);

    const pbd = S3D.bodyProg;
    gl.useProgram(pbd.prog);
    gl.bindVertexArray(S3D.quadVao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(pbd.u.uViewProj, false, S3D.cam.viewProj);
    gl.uniform3fv(pbd.u.uCamRight, S3D.cam.right);
    gl.uniform3fv(pbd.u.uCamUp, S3D.cam.up);
    gl.uniform1f(pbd.u.uTime, S3D.time);
    gl.uniform3fv(pbd.u.uStarCol, mainStarCol);

    const cR = S3D.cam.right, cU = S3D.cam.up, cF = S3D.cam.forward;
    for (const d of draw3D) {
      const it = d.it, sp = it.spec;
      const hi = (D.body === it.id) ? 1.0 : (S3D.hoverId === it.id ? 0.6 : 0.0);
      // Преобразуем мировой вектор к звезде в локальный базис биллборда (right, up, -forward),
      // чтобы освещённая сторона каждой планеты всегда точно смотрела на центральную звезду!
      let lx = mainStarPos[0] - it.pos[0];
      let ly = mainStarPos[1] - it.pos[1];
      let lz = mainStarPos[2] - it.pos[2];
      const ll = Math.hypot(lx, ly, lz);
      let lLocal;
      if (ll > 1e-3 && !it.isStar) {
        lx /= ll; ly /= ll; lz /= ll;
        lLocal = [
          lx * cR[0] + ly * cR[1] + lz * cR[2],
          lx * cU[0] + ly * cU[1] + lz * cU[2],
          -(lx * cF[0] + ly * cF[1] + lz * cF[2])
        ];
      } else {
        lLocal = [0.65, 0.45, 0.60];
      }
      const quadScale = (sp.ring || sp.kind === 10 || sp.kind === 11 || it.isPulsar) ? 2.55 : 1.50;
      gl.uniform3fv(pbd.u.uCenter, it.pos);
      gl.uniform1f(pbd.u.uWorldRadius, it.r * (1 + hi * 0.08));
      gl.uniform1f(pbd.u.uQuadScale, quadScale);
      gl.uniform1i(pbd.u.uKind, sp.kind);
      gl.uniform1i(pbd.u.uVariant, Number(sp.variantIdx) || 0);
      gl.uniform1i(pbd.u.uHasRing, sp.ring ? 1 : 0);
      gl.uniform1i(pbd.u.uShattered, sp.shattered ? 1 : 0);
      gl.uniform1i(pbd.u.uIsPulsar, it.isPulsar ? 1 : 0);
      gl.uniform1f(pbd.u.uSeed, sp.seed);
      gl.uniform1f(pbd.u.uHighlight, hi);
      gl.uniform3fv(pbd.u.uColA, sp.colA);
      gl.uniform3fv(pbd.u.uColB, sp.colB);
      gl.uniform3fv(pbd.u.uAtmoCol, sp.atmo);
      gl.uniform3fv(pbd.u.uLightDir, lLocal);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.bindVertexArray(null);
  }

  // ── 2. Чёткий 2D-оверлей: Зона обитаемости, орбиты, станции, Мандевилль, корабли, подписи ──
  const ctx = S3D.ovCtx;
  if (!ctx) return;
  ctx.setTransform(ovDpr, 0, 0, ovDpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  S3D.hits = [];

  // 2a. Мягкий изумрудный пояс «Зоны обитаемости» и бесшовные 3D-орбиты (отсечение по точному силуэту сферы — 0 дыр!)
  const sphereMask = [];
  for (const it of bodies3D) {
    if (!it.isStar && !it.isSphere) continue;
    const sp = S3D.cam.projectWorld(it.pos[0], it.pos[1], it.pos[2]);
    if (sp.visible && sp.depth > 10) {
      sphereMask.push({ x: sp.x, y: sp.y, r: Math.max(5, it.r * sp.scale * 0.98) });
    }
  }

  // Единая пиксельно-точная маска выреза 3D-сфер: линии орбит подходят вплотную к краю планеты без разрывов и дыр!
  ctx.save();
  if (sphereMask.length) {
    ctx.beginPath();
    ctx.rect(0, 0, vw, vh);
    for (let k = 0; k < sphereMask.length; k++) {
      const m = sphereMask[k];
      ctx.moveTo(m.x + m.r, m.y);
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2, true);
    }
    ctx.clip("evenodd");
  }

  for (const gr of lay.groups) {
    const gcx = gr.c[0] - CX, gcz = gr.c[1] - CY;
    if (gr.bioIn > 0 && gr.bioOut > gr.bioIn + 15) {
      ctx.save();
      ctx.beginPath();
      const segs = 64;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const p = S3D.cam.projectWorld(gcx + Math.cos(a) * gr.bioOut, 0, gcz + Math.sin(a) * gr.bioOut);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      for (let i = segs; i >= 0; i--) {
        const a = (i / segs) * Math.PI * 2;
        const p = S3D.cam.projectWorld(gcx + Math.cos(a) * gr.bioIn, 0, gcz + Math.sin(a) * gr.bioIn);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(86, 206, 152, 0.045)";
      ctx.fill();
      ctx.restore();
    }

    for (let oi = 0; oi < gr.orbits.length; oi++) {
      const o = gr.orbits[oi];
      const incl = o._incl ?? (((hashStr(o.b.id) % 11) - 5) * 0.018);
      const selO = D.body === o.b.id;
      const hovO = S3D.hoverId === o.b.id;
      const focusedHere = S3D.focusBodyId === o.b.id;
      ctx.save();
      ctx.beginPath();
      const segs = 120;
      let penDown = false;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const wx = gcx + Math.sin(a) * o.r;
        const wz = gcz - Math.cos(a) * o.r;
        const wy = Math.sin(a + oi) * o.r * incl;
        const p = S3D.cam.projectWorld(wx, wy, wz);
        if (p.depth <= 10) {
          penDown = false;
          continue;
        }
        if (!penDown) { ctx.moveTo(p.x, p.y); penDown = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = selO
        ? hexToRgba(vis.accentHex, focusedHere ? 0.56 : 0.85)
        : hovO ? "rgba(255,244,214,0.56)" : o.main ? hexToRgba(vis.accentHex, 0.34) : "rgba(182, 206, 232, 0.17)";
      ctx.lineWidth = selO ? (focusedHere ? 1.25 : 1.55) : o.main ? 1.1 : 0.85;
      if (!selO && !o.main) ctx.setLineDash([4, 6]);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2a-bis. Кольца спутников вокруг планет (также внутри пиксельной маски выреза сфер)
  for (const it of bodies3D) {
    if (!it.isMoon || !it.parentPos || !it.moonOrbR) continue;
    ctx.save();
    ctx.beginPath();
    const mSeg = 40;
    let pen = false;
    for (let i = 0; i <= mSeg; i++) {
      const a = (i / mSeg) * Math.PI * 2;
      const mp = S3D.cam.projectWorld(
        it.parentPos[0] + Math.sin(a) * it.moonOrbR,
        it.parentPos[1] + Math.sin(a * 2) * 3.5,
        it.parentPos[2] - Math.cos(a) * it.moonOrbR
      );
      if (mp.depth <= 10) { pen = false; continue; }
      if (!pen) { ctx.moveTo(mp.x, mp.y); pen = true; } else ctx.lineTo(mp.x, mp.y);
    }
    ctx.strokeStyle = D.body === it.id ? hexToRgba(vis.accentHex, 0.72) : "rgba(182, 212, 240, 0.24)";
    ctx.lineWidth = D.body === it.id ? 1.15 : 0.75;
    ctx.setLineDash([2, 4]);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  for (const bl of (lay.belts || [])) {
    const b = bl.b;
    const gcx = bl.gr.c[0] - CX, gcz = bl.gr.c[1] - CY;
    const aRad = (((hashStr(b.id) % 360) + S3D.time * 1.6) * Math.PI) / 180;
    const bp = S3D.cam.projectWorld(gcx + Math.cos(aRad) * bl.r, 0, gcz + Math.sin(aRad) * bl.r);
    if (!bp.visible) continue;
    const selBl = D.body === b.id;
    const hovBl = S3D.hoverId === b.id;
    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 20, 0.88)";
    ctx.strokeStyle = selBl ? vis.accentHex : hovBl ? "#fff4d2" : "rgba(216, 194, 152, 0.62)";
    ctx.lineWidth = selBl ? 1.5 : 1.05;
    ctx.beginPath();
    ctx.moveTo(bp.x, bp.y - 6.5); ctx.lineTo(bp.x + 6.5, bp.y);
    ctx.lineTo(bp.x, bp.y + 6.5); ctx.lineTo(bp.x - 6.5, bp.y);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (selBl || hovBl || editing()) {
      const txt = (masked(b, isGM) ? "Пояс" : b.name).toUpperCase();
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.textAlign = "left";
      ctx.strokeStyle = "rgba(3, 6, 12, 0.94)";
      ctx.lineWidth = 3;
      ctx.strokeText(txt, bp.x + 10, bp.y + 3);
      ctx.fillStyle = selBl ? "#fff6de" : "#e2d4b8";
      ctx.fillText(txt, bp.x + 10, bp.y + 3);
    }
    ctx.restore();
    S3D.hits.push({
      kind: "body",
      id: b.id,
      name: masked(b, isGM) ? "Неизвестный пояс" : b.name,
      sub: BODY_TYPES.asteroidBelt?.label || "Астероидный пояс",
      x: bp.x, y: bp.y, r: 15
    });
  }

  // 2a-ter. Живой предпросмотр орбиты / спутника при наведении в Редакторе системы
  if (editing() && D.sysTool && D.sysTool !== "select" && S3D.hoverWorld && !S3D.drag) {
    const hitBody = S3D.hoverId ? (lay.byId?.get(S3D.hoverId) || null) : null;
    if (D.sysTool === "erase" && hitBody) {
      const bInfo = S3D.bodyPosMap.get(hitBody.id);
      if (bInfo) {
        const hp = S3D.cam.projectWorld(bInfo.pos[0], bInfo.pos[1], bInfo.pos[2]);
        if (hp.visible) {
          const sr = Math.max(16, bInfo.r * hp.scale + 10);
          ctx.save();
          ctx.strokeStyle = "rgba(255, 86, 98, 0.92)";
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.arc(hp.x, hp.y, sr, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
      }
    } else if (hitBody && canHostSatellite(hitBody) && D.sysTool !== "star" && D.sysTool !== "asteroidBelt") {
      const bInfo = S3D.bodyPosMap.get(hitBody.id);
      if (bInfo) {
        const hp = S3D.cam.projectWorld(bInfo.pos[0], bInfo.pos[1], bInfo.pos[2]);
        if (hp.visible) {
          const satR = Math.max(20, bInfo.r * hp.scale + 16);
          ctx.save();
          ctx.strokeStyle = "rgba(104, 240, 178, 0.92)";
          ctx.lineWidth = 1.65;
          ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.arc(hp.x, hp.y, satR, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = "#8cf8c6";
          ctx.beginPath(); ctx.arc(hp.x + satR, hp.y, 3.6, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
    } else if (D.sysTool !== "erase") {
      const pl = computeOrbitPlacement(lay, S3D.hoverWorld[0], S3D.hoverWorld[1], null, D.sysTool);
      const isOrbTool = ["planet", "gasGiant", "asteroidBelt", "station"].includes(D.sysTool);
      if (isOrbTool && pl.rClick > 24) {
        ctx.save();
        ctx.beginPath();
        const segs = 72;
        let started = false;
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const p = S3D.cam.projectWorld(pl.gcx + Math.cos(a) * pl.rClick, 0, pl.gcz + Math.sin(a) * pl.rClick);
          if (p.depth <= 10) { started = false; continue; }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
        }
        ctx.strokeStyle = hexToRgba(vis.accentHex, 0.62);
        ctx.lineWidth = D.sysTool === "asteroidBelt" ? 5 : 1.4;
        ctx.setLineDash(D.sysTool === "asteroidBelt" ? [3, 6] : [6, 5]);
        ctx.stroke();
        ctx.restore();
      }
      const cp = S3D.cam.projectWorld(S3D.hoverWorld[0], 0, S3D.hoverWorld[1]);
      if (cp.visible) {
        ctx.save();
        ctx.strokeStyle = vis.accentHex;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(cp.x, cp.y, 8, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cp.x - 13, cp.y); ctx.lineTo(cp.x - 5, cp.y);
        ctx.moveTo(cp.x + 5, cp.y); ctx.lineTo(cp.x + 13, cp.y);
        ctx.moveTo(cp.x, cp.y - 13); ctx.lineTo(cp.x, cp.y - 5);
        ctx.moveTo(cp.x, cp.y + 5); ctx.lineTo(cp.x, cp.y + 13);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 2b. Светящийся периметр Точки Мандевилля (граница безопасного входа/выхода из варпа)
  const mandR = Math.max(460, (lay.ext || 580) * 1.02);
  ctx.save();
  ctx.beginPath();
  const mSegs = 80;
  let mStarted = false;
  for (let i = 0; i <= mSegs; i++) {
    const a = (i / mSegs) * Math.PI * 2;
    const pm = S3D.cam.projectWorld(Math.cos(a) * mandR, 0, Math.sin(a) * mandR);
    if (pm.depth <= 10) continue;
    if (!mStarted) { ctx.moveTo(pm.x, pm.y); mStarted = true; } else ctx.lineTo(pm.x, pm.y);
  }
  if (mStarted) {
    ctx.closePath();
    ctx.strokeStyle = hexToRgba(vis.accentHex, 0.24);
    ctx.lineWidth = 1.15;
    ctx.setLineDash([8, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // 4 кардинальных пеленга на границе Мандевилля
  ctx.font = `600 8.5px ${FONT_MONO}`;
  const cardBearings = [[0, "090°"], [Math.PI * 0.5, "180°"], [Math.PI, "270°"], [Math.PI * 1.5, "000°"]];
  for (const [ca, degLbl] of cardBearings) {
    const pIn = S3D.cam.projectWorld(Math.cos(ca) * (mandR - 10), 0, Math.sin(ca) * (mandR - 10));
    const pOut = S3D.cam.projectWorld(Math.cos(ca) * (mandR + 10), 0, Math.sin(ca) * (mandR + 10));
    if (pIn.visible && pOut.visible) {
      ctx.strokeStyle = hexToRgba(vis.accentHex, 0.48);
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(pIn.x, pIn.y); ctx.lineTo(pOut.x, pOut.y); ctx.stroke();
      ctx.fillStyle = hexToRgba(vis.frostHex, 0.62);
      ctx.textAlign = "center";
      ctx.fillText(degLbl, pOut.x, pOut.y - 4);
    }
  }
  const mandAng = -0.62;
  const mandWorldPos = [Math.cos(mandAng) * mandR, 0, Math.sin(mandAng) * mandR];
  const pMand = S3D.cam.projectWorld(mandWorldPos[0], 0, mandWorldPos[2]);
  if (pMand.visible) {
    ctx.strokeStyle = hexToRgba(vis.accentHex, 0.72);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(pMand.x, pMand.y - 7.5); ctx.lineTo(pMand.x + 7.5, pMand.y);
    ctx.lineTo(pMand.x, pMand.y + 7.5); ctx.lineTo(pMand.x - 7.5, pMand.y);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = hexToRgba(vis.accentHex, 0.85);
    ctx.beginPath(); ctx.arc(pMand.x, pMand.y, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.textAlign = "left";
    ctx.strokeStyle = "rgba(3, 6, 12, 0.94)";
    ctx.lineWidth = 3.2;
    ctx.strokeText("ТОЧКА МАНДЕВИЛЛЯ · ВАРП-РУБЕЖ", pMand.x + 12, pMand.y + 3);
    ctx.fillStyle = hexToRgba(vis.accentHex, 0.92);
    ctx.fillText("ТОЧКА МАНДЕВИЛЛЯ · ВАРП-РУБЕЖ", pMand.x + 12, pMand.y + 3);
  }
  ctx.restore();

  // 2c. Готические 3D-станции, обломки, врата, аномалии, выделения и чёткие подписи всех тел
  const byBodyScreen = new Map();
  for (const it of bodies3D) {
    const p = S3D.cam.projectWorld(it.pos[0], it.pos[1], it.pos[2]);
    if (!p.visible) continue;
    const sr = Math.max(it.isMoon ? 7 : 12, it.r * p.scale);
    byBodyScreen.set(it.id, { x: p.x, y: p.y, sr, worldPos: it.pos, worldR: it.r });
    const selB = D.body === it.id;
    const hovB = S3D.hoverId === it.id;

    // Фоллбек 2D-иконок только если WebGL2 недоступен — при рабочем WebGL2 все объекты рисуются как 3D-модели!
    if (!S3D.gl && !it.isStar && !it.isSphere) {
      const bt = it.body.system.bodyType;
      const col = bt === "warpGate" ? "#d48cff" : bt === "anomaly" ? "#f06870" : bt === "derelict" ? "#a6b4c4" : "#82d8ff";
      drawOrbitalStructure(ctx, bt, p.x, p.y, Math.max(10.5, Math.min(18, sr * 0.95)), S3D.time, col, selB);
    }

    if (selB || hovB) {
      // Изящные 4 угловые тактические дуги-прицелы вокруг выбранного 3D-тела (не перерезают линию орбиты!)
      const retR = sr + 6.5;
      ctx.save();
      ctx.strokeStyle = selB ? vis.accentHex : "rgba(255,244,214,0.74)";
      ctx.lineWidth = selB ? 1.65 : 1.15;
      for (let q = 0; q < 4; q++) {
        const a0 = q * Math.PI * 0.5 + 0.24;
        ctx.beginPath();
        ctx.arc(p.x, p.y, retR, a0, a0 + Math.PI * 0.5 - 0.48);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Подпись тела с тёмным контуром (всегда читается на любой туманности и короне)
    if (!it.isMoon || selB || hovB || S3D.cam.dist < 560) {
      const own = ownerInfo(it.body.system, isGM);
      ctx.save();
      ctx.font = `${selB || it.main ? "600" : "500"} ${selB ? 11 : 9.8}px ${FONT_MONO}`;
      const txt = it.name.toUpperCase();
      const ty = p.y + sr + 14;
      if (selB || hovB) {
        const tw = ctx.measureText(txt).width + 14;
        ctx.fillStyle = "rgba(6, 9, 16, 0.92)";
        ctx.strokeStyle = hexToRgba(vis.accentHex, selB ? 0.90 : 0.45);
        ctx.lineWidth = 1;
        ctx.fillRect(p.x - tw * 0.5, ty - 9, tw, 17);
        ctx.strokeRect(p.x - tw * 0.5 + 0.5, ty - 8.5, tw - 1, 16);
      } else {
        ctx.strokeStyle = "rgba(3, 6, 12, 0.94)";
        ctx.lineWidth = 3.4;
        ctx.lineJoin = "round";
        ctx.textAlign = "center";
        ctx.strokeText(txt, p.x, ty + 3);
      }
      ctx.fillStyle = selB ? "#fff6de" : it.main ? "#f6e4b4" : "#dce6f4";
      ctx.textAlign = "center";
      ctx.fillText(txt, p.x, ty + 3);
      if (own) {
        ctx.fillStyle = own.color || vis.accentHex;
        ctx.beginPath(); ctx.arc(p.x - ctx.measureText(txt).width * 0.5 - 7, ty, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    S3D.hits.push({ kind: "body", id: it.id, name: it.name, sub: it.sub, x: p.x, y: p.y, r: Math.max(15, sr + 4) });
  }

  // Корабли в системе: заметные фракционные силуэты + пульсирующий радар-маяк + яркий плазменный след!
  if (S3D.shipsCtxRef !== S3D.ctx) {
    S3D.shipsCtxRef = S3D.ctx;
    S3D.shipsCache = fleetList(S3D.ctx.A).filter(f => f.sys === S3D.actorId && !f.inWarp);
  }
  const ships = S3D.shipsCache;
  ships.forEach((f, idx) => {
    const targetInfo = (f.body && byBodyScreen.get(f.body)) || null;
    const targetWorld = targetInfo?.worldPos || [mainStarPos[0] + 68, 0, mainStarPos[2] - 42];
    const orbRadW = Math.max(24, (targetInfo?.worldR || 20) + 20 + idx * 14);
    const orbAng = S3D.time * (0.28 / (1 + idx * 0.2)) + idx * 1.45;
    const destWorld = [
      targetWorld[0] + Math.cos(orbAng) * orbRadW,
      targetWorld[1] + 5,
      targetWorld[2] + Math.sin(orbAng) * orbRadW
    ];
    let tr = S3D.shipTrack.get(f.id);
    const targetKey = f.body || "__sys__";
    if (!tr) {
      tr = { bodyKey: targetKey, fromPos: [...mandWorldPos], t0: now, dur: 2400 };
      S3D.shipTrack.set(f.id, tr);
    } else if (tr.bodyKey !== targetKey) {
      tr = { bodyKey: targetKey, fromPos: tr.lastPos || [...mandWorldPos], t0: now, dur: 1900 };
      S3D.shipTrack.set(f.id, tr);
    }
    const flyU = Math.max(0, Math.min(1, (now - tr.t0) / tr.dur));
    let shipWorld = destWorld;
    let prevWorld = [
      targetWorld[0] + Math.cos(orbAng - 0.45) * orbRadW,
      targetWorld[1] + 5,
      targetWorld[2] + Math.sin(orbAng - 0.45) * orbRadW
    ];
    const sCol = f.color || vis.accentHex;
    if (flyU < 1) {
      const e = 1 - Math.pow(1 - flyU, 3);
      const midX = (tr.fromPos[0] + destWorld[0]) * 0.5 - (destWorld[2] - tr.fromPos[2]) * 0.22;
      const midZ = (tr.fromPos[2] + destWorld[2]) * 0.5 + (destWorld[0] - tr.fromPos[0]) * 0.22;
      const evalArc = t => {
        const mt = 1 - t;
        return [
          mt * mt * tr.fromPos[0] + 2 * mt * t * midX + t * t * destWorld[0],
          mt * mt * tr.fromPos[1] + 2 * mt * t * 18 + t * t * destWorld[1],
          mt * mt * tr.fromPos[2] + 2 * mt * t * midZ + t * t * destWorld[2]
        ];
      };
      shipWorld = evalArc(e);
      prevWorld = evalArc(Math.max(0, e - 0.08));
      ctx.save();
      ctx.beginPath();
      for (let s = 0; s <= 16; s++) {
        const pt = evalArc(s / 16);
        const pp = S3D.cam.projectWorld(pt[0], pt[1], pt[2]);
        if (s === 0) ctx.moveTo(pp.x, pp.y); else ctx.lineTo(pp.x, pp.y);
      }
      ctx.strokeStyle = hexToRgba(sCol, 0.48 * (1 - flyU * 0.4));
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.restore();
    }
    tr.lastPos = shipWorld;

    const pShip = S3D.cam.projectWorld(shipWorld[0], shipWorld[1], shipWorld[2]);
    if (!pShip.visible) return;
    const pPrev = S3D.cam.projectWorld(prevWorld[0], prevWorld[1], prevWorld[2]);
    const sx = pShip.x, sy = pShip.y;
    const heading = Math.hypot(sx - pPrev.x, sy - pPrev.y) > 0.5 ? Math.atan2(sy - pPrev.y, sx - pPrev.x) : -0.48;
    const factionKind = resolveShipFactionKind(f);
    const selS = D.sel?.kind === "ship" && D.sel.id === f.id;
    const pulseWave = (S3D.time * 0.72 + idx * 0.37) % 1;

    ctx.save();
    // Пульсирующая радарная волна (корабль заметен с первого взгляда!)
    ctx.strokeStyle = hexToRgba(sCol, (1 - pulseWave) * 0.75);
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(sx, sy, 14 + pulseWave * 18, 0, Math.PI * 2); ctx.stroke();

    // Плазменный ионный след за кормой
    const gTail = ctx.createLinearGradient(sx, sy, pPrev.x, pPrev.y);
    gTail.addColorStop(0, hexToRgba(sCol, 0.88));
    gTail.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.strokeStyle = gTail;
    ctx.lineWidth = flyU < 1 ? 3.2 : 2.4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(pPrev.x, pPrev.y); ctx.stroke();

    // Контрастный медальон и крупный готический силуэт корабля
    ctx.fillStyle = "rgba(5, 9, 18, 0.94)";
    ctx.strokeStyle = selS ? "#ffffff" : sCol;
    ctx.lineWidth = selS ? 2.4 : 1.9;
    ctx.beginPath(); ctx.arc(sx, sy, 14.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    drawShipGlyph(ctx, sx, sy, 10.2, factionKind, sCol, heading);

    // Чёткая командная плашка имени корабля
    const lbl = f.name.toUpperCase();
    ctx.font = `700 10.5px ${FONT_UI}`;
    const tw = ctx.measureText(lbl).width;
    const bx = sx + 19, by = sy - 9.5, bw = tw + 18, bh = 19;
    ctx.fillStyle = "rgba(6, 10, 18, 0.94)";
    ctx.strokeStyle = selS ? "#ffffff" : hexToRgba(sCol, 0.88);
    ctx.lineWidth = 1.1;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = sCol;
    ctx.fillRect(bx + 1, by + 1, 3.5, bh - 2);
    ctx.fillStyle = "#fff8e8";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(lbl, bx + 9, sy + 0.5);
    ctx.restore();
    S3D.hits.push({ kind: "ship", id: f.id, name: f.name, sub: "Корабль в системе", x: sx, y: sy, r: 20 });
  });

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Адаптивный бюджет WebGL DPR для стабильных 60 FPS даже на встроенной графике
  const fMs = performance.now() - tFrame0;
  if (fMs > 24) {
    S3D._slowFrames++;
    if (S3D._slowFrames > 4 && S3D.glDprCap > 0.85) S3D.glDprCap = Math.max(0.85, S3D.glDprCap - 0.10);
  } else if (fMs < 14) {
    S3D._slowFrames = 0;
    if (S3D.glDprCap < 1.15) S3D.glDprCap = Math.min(1.15, S3D.glDprCap + 0.03);
  }
}

function tick(now) {
  S3D.raf = 0;
  if (!D.open || D.tab !== "map" || D.layer !== "system" || D.engine === "classic" || !S3D.host) return;
  const dt = S3D.lastNow ? Math.min(0.05, Math.max(0.001, (now - S3D.lastNow) / 1000)) : 0.016;
  S3D.lastNow = now;
  renderFrame(now, dt);
  S3D.raf = requestAnimationFrame(tick);
}

export function mountSystem3D(host, actor, ctx) {
  if (!host || !actor) return false;
  if (S3D.host !== host || !host.querySelector(".sv3d-stage")) {
    stopSystem3D();
    initHost(host);
  }
  S3D.ctx = ctx;
  const isNewActor = S3D.actorId !== actor.id;
  S3D.actorId = actor.id;
  const lay = layoutSystem(actor, !!game?.user?.isGM);
  lay.actor = actor;
  lay.actorId = actor.id;
  S3D.layout = lay;
  S3D.shipsCtxRef = null;
  rebuildSystemSpecs(lay);

  const nextBeltSig = `${actor.id}:${(lay.belts || []).map(b => `${b.b.id}:${Math.round(b.r)}`).join(",")}:${Math.round(lay.ext || 0)}`;
  if (S3D.gl && S3D.beltVbo && S3D.beltSig !== nextBeltSig) {
    S3D.beltSig = nextBeltSig;
    const built = buildBeltBuffer(lay);
    S3D.beltCount = built.count;
    S3D.gl.bindBuffer(S3D.gl.ARRAY_BUFFER, S3D.beltVbo);
    S3D.gl.bufferData(S3D.gl.ARRAY_BUFFER, built.arr, S3D.gl.STATIC_DRAW);
    S3D.gl.bindBuffer(S3D.gl.ARRAY_BUFFER, null);
  }

  if (isNewActor) {
    const ext = Math.max(420, lay.ext || 640);
    S3D.focusBodyId = "";
    S3D.lastSyncedBodyId = "";
    S3D.shipTrack.clear();
    S3D.cam.configure({ width: 1400, height: 1400 }, host.clientWidth || 1100, host.clientHeight || 660);
    S3D.cam.minDist = 105;
    S3D.cam.maxDist = Math.max(1950, Math.round(ext * 3.1));
    // Встаём в исходную позицию подлёта (без запуска анимации, пока завеса ещё закрыта — плавный подлёт запускает system3DArrive!)
    S3D.cam.jumpTo({ tx: 0, tz: 0, dist: Math.min(S3D.cam.maxDist, ext * 2.32), pitch: 60 * DEG, yaw: -22 * DEG });
  }
  renderFrame(performance.now(), 0.016);
  if (!S3D.raf && typeof requestAnimationFrame === "function") {
    S3D.lastNow = performance.now();
    S3D.raf = requestAnimationFrame(tick);
  }
  return true;
}

export function system3DArrive(ms = 640) {
  if (!S3D.layout) return;
  const ext = Math.max(420, S3D.layout.ext || 640);
  S3D.cam.animateTo({ tx: 0, tz: 0, dist: ext * 1.88, pitch: 50 * DEG, yaw: -15 * DEG }, ms);
}

export function stopSystem3D() {
  if (S3D.raf) { cancelAnimationFrame(S3D.raf); S3D.raf = 0; }
  S3D.cam.cancelFly();
  S3D.cam.stopMomentum();
  S3D.actorId = "";
  S3D.focusBodyId = "";
  S3D.lastSyncedBodyId = "";
  S3D.shipTrack.clear();
}

/** Плавный подлёт камеры к выбранной планете/станции/звезде в 3D-системе (крупный план с орбитальным сопровождением). */
export function system3DFocusBody(bodyId, ms = 520) {
  const info = S3D.bodyPosMap.get(bodyId);
  if (!info) return;
  S3D.focusBodyId = bodyId;
  const targetDist = Math.max(115, Math.min(340, (info.r || 18) * (info.isStar ? 6.8 : 7.8)));
  S3D.cam.animateTo({
    tx: info.pos[0],
    tz: info.pos[2],
    dist: targetDist,
    pitch: 34 * DEG
  }, ms);
}

export function system3DPullOut(ms = 340) {
  if (!S3D.layout) return;
  S3D.focusBodyId = "";
  const nextDist = Math.min(S3D.cam.maxDist, S3D.cam.dist * 1.28);
  S3D.cam.animateTo({ dist: nextDist, pitch: Math.min(72 * DEG, S3D.cam.pitch + 7 * DEG) }, ms);
}

export function system3DFit() {
  S3D.focusBodyId = "";
  const ext = Math.max(420, S3D.layout?.ext || 640);
  S3D.cam.animateTo({ tx: 0, tz: 0, dist: ext * 1.88, pitch: 50 * DEG, yaw: -15 * DEG }, 340);
}

export function system3DZoom(factor) {
  S3D.cam.animateTo({ dist: S3D.cam.dist / (Number(factor) || 1) }, 180);
}

export function system3DToggleTilt() {
  const flat = S3D.cam.pitch > 82 * DEG;
  S3D.cam.animateTo({ pitch: flat ? 50 * DEG : MAX_PITCH, yaw: flat ? -15 * DEG : 0 }, 300);
}
