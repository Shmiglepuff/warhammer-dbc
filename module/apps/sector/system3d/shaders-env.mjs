// module/apps/sector/system3d/shaders-env.mjs
// GLSL ES 3.00 шейдеры окружения 3D-оррерия звёздной системы: фон, звёзды/пояса астероидов, пространственные зоны.

export const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

// Лёгкий сверхбыстрый 2D/3D фон системы (компилируется за ~8 мс, <0.3 мс/кадр!)
export const SKY_FS = `#version 300 es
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
uniform float uStarScale;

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

  // Гравитационное линзирование вокруг Чёрной/Красной Дыры и исходящий ореол Белой Дыры
  vec3 toS = uStarPos - ro;
  float projS = max(0.0, dot(toS, rd));
  vec3 perpVec = (ro + rd * projS) - uStarPos;
  float perpS = length(perpVec);
  vec3 skyRd = rd;
  float sSc = clamp(uStarScale > 0.05 ? uStarScale : 1.0, 0.45, 2.25);
  float einsteinRing = 0.0;
  vec3 ringTint = mix(uStarCol, vec3(1.0, 0.94, 0.86), 0.45);
  if (uStarIsBH > 0.5 && projS > 1.0) {
    if (uStarIsBH > 1.5 && uStarIsBH < 2.5) {
      // Белая дыра (uStarIsBH == 2.0): яркий исходящий световой импульс и расходящиеся кольца
      float wR = (48.0 + fract(uTime * 0.22) * 140.0) * sSc;
      float w1 = (perpS - wR) / (11.0 * sSc);
      float w2 = (perpS - (48.0 + fract(uTime * 0.22 + 0.5) * 140.0) * sSc) / (13.0 * sSc);
      einsteinRing = exp(-(w1 * w1)) * 0.32 + exp(-(w2 * w2)) * 0.22 + exp(-perpS / (54.0 * sSc)) * 0.28;
      ringTint = mix(uStarCol, vec3(0.95, 0.99, 1.0), 0.38);
    } else {
      // Чёрная дыра (1.0) или Красная дыра Гадекса (3.0)
      float isRedHole = step(2.5, uStarIsBH);
      float rE = mix(62.0, 70.0, isRedHole) * sSc;
      float defl = (rE * rE) / (perpS * perpS + 620.0 * sSc * sSc);
      vec3 bendDir = perpVec / max(perpS, 0.001);
      skyRd = normalize(rd - bendDir * clamp(defl * mix(0.46, 0.54, isRedHole), 0.0, 0.65));
      float e1 = (perpS - 46.0 * sSc) / (8.5 * sSc);
      float e2 = (perpS - 66.0 * sSc) / (14.0 * sSc);
      einsteinRing = exp(-(e1 * e1)) * mix(0.44, 0.56, isRedHole) + exp(-(e2 * e2)) * mix(0.16, 0.24, isRedHole);
      if (isRedHole > 0.5) ringTint = mix(uStarCol, vec3(1.0, 0.72, 0.62), 0.16);
    }
  }

  // Плавная 3D-туманность без полярных лучей внизу экрана + мягкий зодиакальный свет
  vec2 skyUv = skyRd.xz * 2.25 + vec2(skyRd.y * 0.85, -skyRd.y * 0.72) + vec2(uSeed * 0.17, uSeed * 0.29);
  float n1 = fbm2(skyUv * 1.15 + vec2(uTime * 0.006, 0.0));
  float n2 = fbm2(skyUv * 2.45 - vec2(0.0, uTime * 0.005));
  float eqBand = exp(-abs(skyRd.y + 0.14) * 2.6);
  float wisp = smoothstep(0.26, 0.86, n1 * 0.62 + n2 * 0.38);

  vec3 nebCol = mix(uMoodA, uMoodB, smoothstep(0.28, 0.78, n2));
  vec3 col = uBgColor * 0.88 + nebCol * wisp * (0.045 + 0.065 * eqBand);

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
      col += zCol * zodiac * 0.045;
    }
  }

  // Чёткая компактная корона центральной звезды + фотонное кольцо Эйнштейна / импульс Белой и Красной Дыры
  float glowFar = exp(-perpS / (120.0 * sSc)) * (uStarIsBH > 1.5 && uStarIsBH < 2.5 ? 0.12 : (uStarIsBH > 0.5 ? 0.05 : 0.06));
  float glowMid = exp(-perpS / (38.0 * sSc)) * (uStarIsBH > 1.5 && uStarIsBH < 2.5 ? 0.24 : (uStarIsBH > 0.5 ? 0.12 : 0.14));
  col += uStarCol * (glowFar + glowMid) + ringTint * einsteinRing;

  // Деликатная виньетка по краям экрана
  float vig = 1.0 - smoothstep(0.45, 1.12, length((vUv - 0.5) * vec2(1.18, 1.06))) * 0.36;
  outColor = vec4(aces(col * vig), 1.0);
}
`;

// 3D-частицы: разноцветные фоновые звёзды (с линзированием у чёрной дыры!) + 3D-пояса астероидов
export const BELT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPosSize; // xyz = base pos (for belts: x=r, y=angle0, z=height), w = size (>0 star, <0 asteroid)
layout(location = 1) in vec3 aMeta;    // x = speed, y = cx, z = cz (for stars: x = colorTint 0..1, y = twinklePhase)

uniform mat4 uViewProj;
uniform float uTime;
uniform float uDpr;
uniform vec3 uCamEye;
uniform vec3 uStarPos;
uniform float uStarIsBH;
uniform float uStarScale;

out float vKind;
out float vTint;
out float vTwinkle;

void main() {
  vec3 pos;
  float sz = abs(aPosSize.w);
  float sSc = clamp(uStarScale > 0.05 ? uStarScale : 1.0, 0.45, 2.25);
  if (aPosSize.w < -50.0) {
    // Выброшенные из Красной Дыры (Гадекса) светящиеся искры и обломки, летящие наружу по спирали
    vKind = 2.0;
    sz = abs(aPosSize.w) - 100.0;
    float fracR = fract(aPosSize.x + uTime * aMeta.x);
    float r = 56.0 * sSc + fracR * (460.0 * (0.75 + 0.25 * sSc));
    float ang = aPosSize.y + r * 0.0042;
    pos = vec3(aMeta.y + cos(ang) * r, aPosSize.z * (0.35 + fracR * 1.15), aMeta.z + sin(ang) * r);
    vTint = fract(aPosSize.y * 5.31 + aPosSize.x * 11.7);
    vTwinkle = smoothstep(0.0, 0.12, fracR) * (1.0 - smoothstep(0.68, 1.0, fracR));
  } else if (aPosSize.w < 0.0) {
    vKind = 1.0;
    float r = aPosSize.x;
    float ang = aPosSize.y + uTime * aMeta.x;
    pos = vec3(aMeta.y + cos(ang) * r, aPosSize.z, aMeta.z + sin(ang) * r);
    vTint = fract(aPosSize.y * 7.13 + aPosSize.z * 0.37);
    vTwinkle = 1.0;
  } else {
    vKind = 0.0;
    pos = aPosSize.xyz;
    // Гравитационное смещение фоновых звёзд позади Чёрной/Красной Дыры
    if (uStarIsBH > 0.5 && abs(uStarIsBH - 2.0) > 0.4) {
      vec3 toStar = pos - uCamEye;
      float starDist = length(toStar);
      vec3 rd = toStar / max(starDist, 0.001);
      vec3 toBH = uStarPos - uCamEye;
      float bhProj = dot(toBH, rd);
      if (bhProj > 20.0 && bhProj < starDist) {
        vec3 perp = (uCamEye + rd * bhProj) - uStarPos;
        float d = length(perp);
        if (d > 1.0 && d < 260.0 * sSc) {
          float push = ((5400.0 * sSc * sSc) / (d * d + 900.0 * sSc * sSc)) * (starDist / max(bhProj, 40.0));
          pos += (perp / d) * clamp(push, 0.0, 260.0 * sSc);
        }
      }
    }
    vTint = aMeta.x;
    vTwinkle = 0.78 + 0.22 * sin(uTime * (1.2 + aMeta.x * 2.2) + aMeta.y * 6.283);
  }
  vec4 clip = uViewProj * vec4(pos, 1.0);
  gl_Position = clip;
  float pt = (vKind > 1.5)
    ? clamp((sz * 1650.0 / max(clip.w, 60.0)) * uDpr, 1.8 * uDpr, 6.4 * uDpr)
    : (vKind > 0.5)
      ? clamp((sz * 1350.0 / max(clip.w, 60.0)) * uDpr, 1.3 * uDpr, 5.2 * uDpr)
      : (sz * uDpr);
  gl_PointSize = pt;
}
`;

export const BELT_FS = `#version 300 es
precision highp float;
in float vKind;
in float vTint;
in float vTwinkle;
uniform vec3 uStarCol;
out vec4 outColor;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  if (vKind > 1.5) {
    // Выброшенные из Красной Дыры искры и тлеющие обломки
    float g = exp(-r2 * 4.2) * vTwinkle;
    vec3 ejectCol = mix(uStarCol, mix(uStarCol, vec3(1.0, 0.90, 0.68), 0.52), vTint);
    outColor = vec4(ejectCol * 1.45, clamp(g * 0.92, 0.0, 1.0));
  } else if (vKind > 0.5) {
    // 3D освещённый астероид (каменный/рудный/ледяной оттенок)
    float body = 1.0 - smoothstep(0.35, 1.0, r2);
    float shade = clamp(0.55 + c.x * 0.35 - c.y * 0.35, 0.2, 1.15);
    vec3 rockCol = mix(vec3(0.56, 0.48, 0.42), vec3(0.78, 0.82, 0.90), step(0.72, vTint));
    rockCol = mix(rockCol, vec3(0.76, 0.54, 0.36), step(0.35, vTint) * (1.0 - step(0.72, vTint)));
    outColor = vec4(rockCol * shade, body * 0.78);
  } else {
    float g = exp(-r2 * 8.5) * vTwinkle;
    vec3 sCol = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.90, 0.72), vTint);
    outColor = vec4(sCol * g * 1.35, clamp(g * 0.96, 0.0, 1.0));
  }
}
`;

// ── Крупные пространственные зоны в плоскости эклиптики (радиация, туманности, пыль, варп-марево, ионные бури) ──
export const ZONE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;

uniform mat4 uViewProj;
uniform vec2 uQuadCenter;
uniform vec2 uQuadHalf;
uniform float uYOff;

out vec2 vWorldXZ;

void main() {
  vec2 xz = uQuadCenter + aCorner * uQuadHalf;
  vWorldXZ = xz;
  gl_Position = uViewProj * vec4(xz.x, uYOff, xz.y, 1.0);
}
`;

export const ZONE_FS = `#version 300 es
precision highp float;

in vec2 vWorldXZ;
out vec4 outColor;

uniform float uTime;
uniform int uZoneKind;      // 0:radiationZone, 1:nebula, 2:dustCloud, 3:warpMiasma, 4:ionStorm
uniform int uShape;         // 0:cloud, 1:belt, 2:arc
uniform vec4 uShapeA;       // cloud: (cx, cz, rx, rz); belt/arc: (rIn, rOut, aStartRad, aSpanRad)
uniform float uRotRad;
uniform float uSeed;
uniform float uDensity;
uniform float uIntensity;   // 1..3
uniform float uHighlight;   // 0..1 (выделение/наведение)
uniform float uOpacity;     // 1.0 (0.55 для скрытых зон ГМа)
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uRimCol;
uniform vec2 uStarXZ;

const float TWO_PI = 6.2831853;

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
  mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * noise2(p);
    p = r * p * 2.05 + vec2(17.3, 31.7);
    a *= 0.48;
  }
  return v;
}

float ridged2(vec2 p) {
  float v = 0.0, a = 0.56;
  mat2 r = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 2; i++) {
    float n = 1.0 - abs(noise2(p) * 2.0 - 1.0);
    v += a * n * n;
    p = r * p * 2.12 + vec2(9.1, 21.4);
    a *= 0.48;
  }
  return v;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 p = vWorldXZ;
  vec2 seedOff = vec2(fract(uSeed * 0.017) * 43.0, fract(uSeed * 0.031) * 57.0);

  // Органическая модуляция краёв
  float edgeNoise = fbm2(p * 0.0105 + seedOff + vec2(uTime * 0.018, -uTime * 0.014));
  float mask = 0.0;
  float edgeDist = 1.0;

  if (uShape == 0) {
    vec2 d = p - uShapeA.xy;
    float c = cos(-uRotRad), s = sin(-uRotRad);
    vec2 loc = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
    vec2 nrm = loc / max(vec2(24.0), uShapeA.zw);
    float rEll = length(nrm) + (edgeNoise - 0.5) * 0.34;
    mask = 1.0 - smoothstep(0.62, 1.04, rEll);
    edgeDist = abs(rEll - 0.96);
  } else {
    float r = length(p);
    float rIn = uShapeA.x;
    float rOut = max(rIn + 24.0, uShapeA.y);
    float halfW = (rOut - rIn) * 0.5;
    float wob = (edgeNoise - 0.5) * min(38.0, halfW * 0.42);
    float rW = r + wob;
    float feather = max(14.0, min(42.0, halfW * 0.36));
    float radMask = smoothstep(rIn - feather * 0.35, rIn + feather, rW)
      * (1.0 - smoothstep(rOut - feather, rOut + feather * 0.35, rW));
    float radEdge = min(abs(rW - rIn), abs(rW - rOut)) / max(18.0, halfW);
    if (uShape == 2) {
      float ang = mod(atan(p.y, p.x), TWO_PI);
      float aStart = mod(uShapeA.z, TWO_PI);
      float span = clamp(uShapeA.w, 0.25, TWO_PI - 0.05);
      float rel = mod(ang - aStart, TWO_PI);
      float angWob = (edgeNoise - 0.5) * 0.14;
      float relW = rel + angWob;
      float tip = min(0.26, span * 0.22);
      float angMask = smoothstep(-0.04, tip, relW) * (1.0 - smoothstep(span - tip, span + 0.04, relW));
      mask = radMask * angMask;
      float angEdge = min(abs(relW), abs(relW - span));
      edgeDist = min(radEdge, angEdge * 1.4);
    } else {
      mask = radMask;
      edgeDist = radEdge;
    }
  }

  if (mask < 0.004 && uHighlight < 0.02) discard;

  // Подсветка края, обращённого к центральной звезде
  vec2 toStar = uStarXZ - p;
  float starDist = max(40.0, length(toStar));
  float starLit = clamp(240.0 / (starDist + 120.0), 0.22, 1.0);

  vec2 uv1 = p * 0.0115 + seedOff;
  vec2 uv2 = p * 0.024 - seedOff * 0.6;
  float n1 = fbm2(uv1 + vec2(uTime * 0.032, -uTime * 0.022));
  float n2 = fbm2(uv2 + vec2(n1 * 1.4, -n1 * 1.1) + vec2(-uTime * 0.026, uTime * 0.020));
  float rdg = ridged2(p * 0.020 + seedOff * 0.8 + vec2(n1 * 1.2, uTime * 0.04));

  vec3 col = mix(uColB, uColA, clamp(n1 * 0.65 + n2 * 0.35, 0.0, 1.0));
  float alpha = 0.0;
  float tierBoost = 0.72 + uIntensity * 0.16;

  if (uZoneKind == 0) {
    // 0. Радиационная зона: пульсирующие волны Черенкова + ионизированные искры
    float wave = 0.5 + 0.5 * sin(starDist * 0.085 - uTime * 0.95 + n1 * 4.5);
    float pulse = pow(wave, 2.6);
    float sparks = smoothstep(0.84, 0.97, noise2(p * 0.095 + vec2(uTime * 0.12, -uTime * 0.09) + seedOff));
    col = mix(uColB, uColA, clamp(n2 * 0.7 + pulse * 0.45, 0.0, 1.0)) * (0.75 + pulse * 0.75)
      + uRimCol * (pulse * 0.55 + sparks * 1.85);
    alpha = mask * (0.14 + n1 * 0.22 + pulse * 0.24 + sparks * 0.42);
  } else if (uZoneKind == 1) {
    // 1. Внутренняя туманность: сочные газовые волокна и ионизированные сгустки
    float fil = smoothstep(0.24, 0.84, n1 * 0.52 + n2 * 0.48);
    float wisps = pow(clamp(rdg, 0.0, 1.0), 1.9);
    col = mix(uColB * 0.85, uColA * 1.15, fil) * (0.65 + starLit * 0.55)
      + uRimCol * wisps * (0.42 + starLit * 0.35);
    alpha = mask * (0.16 + fil * 0.32 + wisps * 0.22);
  } else if (uZoneKind == 2) {
    // 2. Пылевое облако: плотная зернистая взвесь с тёплым рассеянием звёздного света
    float grain = noise2(p * 0.14 + seedOff * 1.7);
    float clump = smoothstep(0.20, 0.82, n1 * 0.58 + n2 * 0.42);
    col = mix(uColB * 0.75, uColA * 1.08, clump) * (0.62 + starLit * 0.52)
      + uRimCol * smoothstep(0.70, 0.96, grain * clump) * 0.65;
    alpha = mask * (0.20 + clump * 0.38 + grain * 0.08);
  } else if (uZoneKind == 3) {
    // 3. Варп-марево: тревожные вьющиеся жилы Имматериума и вспышки разломов
    float swirl = ridged2(p * 0.022 + vec2(n2 * 2.2 - uTime * 0.03, -n1 * 2.0 + uTime * 0.025) + seedOff);
    float veins = pow(clamp(swirl, 0.0, 1.0), 2.5);
    float flicker = 0.85 + 0.15 * sin(uTime * 1.4 + n1 * 7.0);
    col = mix(uColB * 0.72, uColA * 1.25, n2) * (0.65 + veins * 1.15) * flicker
      + uRimCol * (veins * 0.95);
    alpha = mask * (0.18 + n1 * 0.24 + veins * 0.36);
  } else {
    // 4. Ионная буря: динамические электрические дуги и штормовые фронты
    float bolt = pow(clamp(ridged2(p * 0.030 + vec2(uTime * 0.08, -uTime * 0.06) + seedOff), 0.0, 1.0), 3.4);
    float crackle = smoothstep(0.68, 0.96, bolt) * (0.65 + 0.35 * sin(uTime * 3.2 + n2 * 14.0));
    col = mix(uColB, uColA, n1) * (0.68 + n2 * 0.45) + uRimCol * (bolt * 0.90 + crackle * 1.9);
    alpha = mask * (0.14 + n1 * 0.22 + bolt * 0.30 + crackle * 0.45);
  }

  // Тонкий тактический контур при выделении или наведении
  if (uHighlight > 0.01) {
    float rimLine = exp(-edgeDist * 28.0) * uHighlight;
    col += uRimCol * rimLine * 1.35;
    alpha = max(alpha, rimLine * 0.55);
  }

  alpha = clamp(alpha * uDensity * tierBoost * uOpacity, 0.0, 0.78);
  if (alpha < 0.004) discard;
  outColor = vec4(aces(col), alpha);
}
`;
