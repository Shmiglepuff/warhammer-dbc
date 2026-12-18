// module/apps/sector/system3d/shaders.mjs
// GLSL ES 3.00 шейдеры 3D-оррерия звёздной системы (фон, звёзды/пояса астероидов, биллбордные 3D-тела) + компиляция.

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

// Биллбордный 3D-квад для каждого тела системы (реальный свет от звезды + кольца с тенью + джеты пульсара + облака)
export const BODY_VS = `#version 300 es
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

export const BODY_FS = `#version 300 es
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

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 ro = vec3(vLocal, 3.6);
  vec3 rd = normalize(vec3(vLocal * 0.08, -1.0));
  vec3 L = normalize(uLightDir);
  vec3 seedVec = vec3(fract(uSeed * 0.013) * 19.0, fract(uSeed * 0.029) * 23.0, fract(uSeed * 0.047) * 17.0);
  float dist2d = length(vLocal);

  // ── 11. Сингулярности: 0 = Чёрная дыра, 1 = Белая дыра, 2 = Красная дыра (Гадекс) ──
  if (uKind == 11) {
    vec3 ringN = normalize(vec3(0.14, 0.92, 0.36));
    float denom = dot(rd, ringN);

    if (uVariant == 1) {
      // Белая дыра: ослепительная антисингулярность с исходящими ударными кольцами, диском выброса и лучами
      float core = 1.0 - smoothstep(0.42, 0.58, dist2d);
      float burst = exp(-dist2d * 1.9) * 1.45;
      float w1 = exp(-pow((dist2d - (0.64 + fract(uTime * 0.30) * 1.55)) * 9.5, 2.0)) * 0.80;
      float w2 = exp(-pow((dist2d - (0.64 + fract(uTime * 0.30 + 0.5) * 1.55)) * 9.5, 2.0)) * 0.62;
      float rayAng = atan(vLocal.y, vLocal.x);
      float rays = pow(max(0.0, 0.5 + 0.5 * sin(rayAng * 8.0 + uTime * 0.55)), 4.0) * exp(-dist2d * 1.15) * 0.92;
      float jet = exp(-abs(vLocal.x) * 15.0) * smoothstep(0.32, 0.92, abs(vLocal.y)) * exp(-abs(vLocal.y) * 0.72) * 1.05;
      vec3 dCol = vec3(0.0);
      float dA = 0.0;
      if (abs(denom) > 0.002) {
        float tR = -dot(ro, ringN) / denom;
        if (tR > 0.0) {
          vec3 rp = ro + rd * tR;
          float rr = length(rp);
          if (rr > 0.54 && rr < 2.45) {
            float ang = atan(rp.z, rp.x) - uTime * 0.42 - (1.8 / (rr + 0.18));
            float band = fbm3(vec3(cos(ang) * rr * 2.4, sin(ang) * rr * 2.4, rr * 4.2 - uTime * 0.34));
            float env = smoothstep(0.54, 0.72, rr) * (1.0 - smoothstep(1.55, 2.45, rr));
            dCol = mix(uColB, uColA, smoothstep(0.24, 0.84, band)) * (1.28 + band * 0.75);
            dA = clamp(env * (0.38 + band * 0.48), 0.0, 0.90);
          }
        }
      }
      vec3 glow = mix(uAtmoCol, vec3(1.0, 0.98, 0.94), 0.36) * (burst + w1 + w2 + rays + jet);
      vec3 col = glow + dCol * dA;
      col = mix(col, vec3(1.0, 0.99, 0.95) * 1.75, core);
      float outA = clamp(max(core, max(dA, (burst + w1 + w2 + rays + jet) * 0.72)), 0.0, 1.0);
      if (outA < 0.008) discard;
      outColor = vec4(aces(col), outA);
      return;
    }

    if (uVariant == 2) {
      // Красная дыра (Аномалия Гадекса): багровый рваный разлом, спираль варп-пламени и искры выброса
      float wob = (ridged3(vec3(vLocal * 4.4, uTime * 0.38 + uSeed)) - 0.5) * 0.12;
      float dTear = dist2d + wob;
      float bhMask = 1.0 - smoothstep(0.42, 0.50, dTear);
      float pd = (dTear - 0.505) * 14.0;
      float riftRim = exp(-(pd * pd)) * 2.7 + exp(-max(0.0, dTear - 0.48) * 2.4) * 0.72;
      float lensBand = abs(dTear - 0.68);
      float lensVert = smoothstep(0.10, 0.64, abs(vLocal.y) / max(0.01, dist2d));
      float lensFil = 0.65 + 0.35 * ridged3(vec3(vLocal * 4.6, uTime * 0.42 + uSeed));
      float lensArc = exp(-lensBand * lensBand * 44.0) * lensVert * lensFil * 1.65;

      vec3 dCol = vec3(0.0);
      float dA = 0.0;
      float frontW = 0.0;
      if (abs(denom) > 0.002) {
        float tR = -dot(ro, ringN) / denom;
        if (tR > 0.0) {
          vec3 rp = ro + rd * tR;
          float rr = length(rp);
          if (rr > 0.52 && rr < 2.55) {
            float ang = atan(rp.z, rp.x) - uTime * 0.42 + (2.8 / (rr + 0.16));
            float band = ridged3(vec3(cos(ang) * rr * 2.5, sin(ang) * rr * 2.5, rr * 4.6 - uTime * 0.28));
            float streaks = smoothstep(0.24, 0.86, sin(rr * 22.0 + uTime * 0.95 + band * 5.0) * 0.5 + 0.5);
            float env = smoothstep(0.52, 0.70, rr) * (1.0 - smoothstep(1.62, 2.55, rr));
            vec3 diskBase = mix(uColB, uColA, clamp(band * 0.78 + streaks * 0.42, 0.0, 1.0));
            vec3 riftHot = mix(uColA, vec3(1.0, 0.94, 0.86), 0.36);
            dCol = (diskBase + riftHot * smoothstep(0.75, 0.96, band) * 0.95) * (1.35 + streaks * 0.75);
            dA = clamp(env * (0.44 + band * 0.42 + streaks * 0.22), 0.0, 0.96);
            frontW = smoothstep(-0.14, 0.14, rp.z);
          }
        }
      }
      float visDiskA = dA * (1.0 - bhMask * (1.0 - frontW));
      float veins = pow(max(1e-4, ridged3(vec3(vLocal * 6.8, uTime * 0.44 + uSeed))), 3.8) * bhMask;
      vec3 coreCol = uColB * 0.06 + uColA * veins * 1.15;
      vec3 premul = coreCol * bhMask * (1.0 - visDiskA) + dCol * visDiskA;
      vec3 glow = mix(uColA, mix(uAtmoCol, vec3(1.0, 0.92, 0.84), 0.35), 0.40) * riftRim + mix(uColB, uColA, lensFil) * lensArc;
      premul += glow * (1.0 - 0.30 * visDiskA);
      float glowA = clamp(riftRim * 0.66 + lensArc * 0.74, 0.0, 1.0);
      float outA = clamp(max(visDiskA + bhMask * (1.0 - visDiskA), glowA), 0.0, 1.0);
      vec3 finalCol = premul / max(outA, 0.02);
      if (outA < 0.008) discard;
      outColor = vec4(aces(finalCol), outA);
      return;
    }

    float bhMask = 1.0 - smoothstep(0.43, 0.49, dist2d);
    float pd = (dist2d - 0.495) * 18.0;
    float photon = exp(-(pd * pd)) * 2.4;
    float halo = exp(-max(0.0, dist2d - 0.48) * 3.0) * 0.56;
    float lensBand = abs(dist2d - 0.64);
    float lensVert = smoothstep(0.10, 0.65, abs(vLocal.y) / max(0.01, dist2d));
    float lensFil = 0.68 + 0.32 * fbm3(vec3(vLocal * 4.2, uTime * 0.32 + uSeed));
    float lensArc = exp(-lensBand * lensBand * 54.0) * lensVert * lensFil * 1.45;
    vec3 rimTint = mix(uColA, vec3(0.92, 0.88, 1.0), 0.58);

    vec3 dCol = vec3(0.0);
    float dA = 0.0;
    float frontW = 0.0;
    if (abs(denom) > 0.002) {
      float tR = -dot(ro, ringN) / denom;
      if (tR > 0.0) {
        vec3 rp = ro + rd * tR;
        float rr = length(rp);
        if (rr > 0.54 && rr < 2.55) {
          float ang = atan(rp.z, rp.x) + uTime * 0.36 + (2.8 / (rr + 0.16));
          float band = fbm3(vec3(cos(ang) * rr * 2.5, sin(ang) * rr * 2.5, rr * 4.6));
          float streaks = smoothstep(0.28, 0.86, sin(rr * 24.0 - uTime * 0.85 + band * 5.0) * 0.5 + 0.5);
          float env = smoothstep(0.54, 0.72, rr) * (1.0 - smoothstep(1.62, 2.55, rr));
          float innerHot = exp(-max(0.0, rr - 0.54) * 3.6);
          float doppler = 0.70 + 0.52 * clamp(rp.x / max(rr, 0.1), -1.0, 1.0);
          vec3 diskBase = mix(uColB, uColA, clamp(band * 0.75 + streaks * 0.45, 0.0, 1.0));
          dCol = mix(diskBase, vec3(0.96, 0.92, 1.0), innerHot * 0.72) * doppler * (1.35 + streaks * 0.65);
          dA = clamp(env * (0.42 + band * 0.36 + streaks * 0.28 + innerHot * 0.22), 0.0, 0.96);
          frontW = smoothstep(-0.14, 0.14, rp.z);
        }
      }
    }
    float visDiskA = dA * (1.0 - bhMask * (1.0 - frontW));
    vec3 premul = vec3(0.004, 0.004, 0.009) * bhMask * (1.0 - visDiskA) + dCol * visDiskA;
    float diskAndCoreA = visDiskA + bhMask * (1.0 - visDiskA);
    vec3 glow = rimTint * (photon * 1.12 + halo * 0.72) + mix(uColB, uColA, lensFil) * lensArc;
    premul += glow * (1.0 - 0.35 * visDiskA);
    float glowA = clamp((photon + halo) * 0.68 + lensArc * 0.72, 0.0, 1.0);
    float outA = clamp(max(diskAndCoreA, glowA), 0.0, 1.0);
    vec3 finalCol = premul / max(outA, 0.02);
    if (outA < 0.008) discard;
    outColor = vec4(aces(finalCol), outA);
    return;
  }

  // ── 12 / 14. Мягкий фоновый ореол маяка за реальными 3D .glb станциями и скитальцами ──
  if (uKind == 12 || uKind == 14) {
    float halo = exp(-dist2d * 2.35) * ((uKind == 12 ? 0.26 : 0.18) + uHighlight * 0.34);
    if (halo < 0.008) discard;
    outColor = vec4(aces(uAtmoCol * halo * 1.15), clamp(halo * 0.72, 0.0, 0.65));
    return;
  }

  // ── 13. Живая вихревая мембрана Варп-врат (рисуется прямо внутри полой 3D .glb арки врат!) ──
  if (uKind == 13) {
    float pr = dist2d;
    float halo = exp(-max(0.0, pr - 0.52) * 3.8) * (0.36 + uHighlight * 0.28);
    vec3 col = uAtmoCol * halo;
    float alpha = clamp(halo * 0.66, 0.0, 0.78);
    float portalLim = (uVariant == 1) ? 0.66 : (uVariant == 2) ? 0.60 : 0.74;
    if (pr < portalLim) {
      float ang = atan(vLocal.y, vLocal.x) - uTime * (uVariant == 3 ? 0.80 : 0.55) + (1.9 / (pr + 0.22));
      float vort = (uVariant == 1)
        ? ridged3(vec3(vLocal * 4.8, uTime * 0.42 + uSeed))
        : fbm3(vec3(cos(ang) * pr * 3.6, sin(ang) * pr * 3.6, uTime * 0.32 + uSeed));
      float vEnv = (1.0 - smoothstep(portalLim * 0.66, portalLim, pr)) * (0.58 + 0.42 * vort);
      vec3 vCol = mix(uColA * 1.15, uAtmoCol * 1.65, vort)
        + vec3(0.90, 0.97, 1.0) * exp(-pr * 4.2) * (uVariant == 2 ? 2.0 : 1.35);
      col = mix(col, vCol, clamp(vEnv * 1.25, 0.0, 0.96));
      alpha = max(alpha, clamp(vEnv * 1.12, 0.0, 0.96));
    }
    if (alpha < 0.008) discard;
    outColor = vec4(aces(col), alpha);
    return;
  }

  // ── 15. 4 модели 3D Аномалий (Вихрь Имматериума, Хроно-тессеракт [.glb + аура], Пси-шторм, Зев Пустоты) ──
  if (uKind == 15) {
    float r = dist2d;
    if (uVariant == 1) {
      // Временное сияние и пульсирующая волна за реальным 3D .glb Хроно-тессерактом
      float wave = exp(-pow((r - 0.84) * 7.5, 2.0)) * (0.42 + 0.24 * sin(uTime * 2.6 - r * 10.0));
      float glow = exp(-r * 2.15) * (0.48 + uHighlight * 0.30);
      vec3 col = mix(uColA, uAtmoCol, 0.65) * (glow + wave);
      float alpha = clamp(glow * 0.64 + wave * 0.72, 0.0, 0.78);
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

  // ── 16. 4 модели 3D Космических полей (3D-Астероиды [.glb + пыль], Пылевая туманность, Радиация Черенкова, Грав-водоворот) ──
  if (uKind == 16) {
    float r = dist2d;
    float env = 1.0 - smoothstep(0.32, 1.42, r);
    if (uVariant == 0) {
      // Лёгкая фоновая пылевая дымка позади реальной 3D .glb группы астероидов
      float dust = fbm3(vec3(vLocal * 2.2, uTime * 0.06 + uSeed)) * env * 0.36;
      float alpha = clamp(dust * 0.65 + env * uHighlight * 0.16, 0.0, 0.44);
      if (alpha < 0.008) discard;
      outColor = vec4(aces(uColA * dust * 0.92), alpha);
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
    // 1. Пылевая туманность / 2. Радиационный шторм Черенкова (резкие волокна и кристаллические отблески)
    vec3 p3 = rotY(vec3(vLocal * 1.65, 0.35), uTime * (uVariant == 2 ? 0.24 : 0.12) + uSeed);
    float cl1 = fbm3(p3 * 3.8 + seedVec);
    float cl2 = ridged3(p3 * (uVariant == 2 ? 8.2 : 7.2) - vec3(uTime * (uVariant == 2 ? 0.34 : 0.14)));
    float wisp = smoothstep(0.30, 0.84, cl1 * 0.56 + cl2 * 0.44) * smoothstep(0.08, 0.55, env);
    float sparks = smoothstep(0.78, 0.92, noise3(rotY(vec3(vLocal * 12.0, 0.2), uTime * 0.22 + uSeed) + seedVec)) * env;
    float lightBias = 0.58 + 0.42 * clamp(dot(normalize(vec3(vLocal, 0.6)), L), -1.0, 1.0);
    vec3 col = mix(uColA * 0.82, uColB * 1.18, cl1) * (0.58 + cl2 * (uVariant == 2 ? 1.55 : 1.05)) * lightBias
      + uAtmoCol * (sparks * 2.1 + cl2 * env * (uVariant == 2 ? 0.92 : 0.48));
    float alpha = clamp(wisp * 0.92 + sparks * 0.98 + env * uHighlight * 0.22, 0.0, 0.96);
    if (alpha < 0.008) discard;
    outColor = vec4(aces(col), alpha);
    return;
  }

  float b = dot(ro, rd);
  float c = dot(ro, ro) - 1.0;
  float h = b * b - c;
  float tSphere = (h >= 0.0) ? (-b - sqrt(h)) : 1e5;
  // Острое аналитическое сглаживание края сферы (~1.5px без мыльного ореола)
  float sphereEdge = smoothstep(0.0, 0.014, h);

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
    float corona = exp(-max(0.0, dist2d - limbR) * 4.4) * 0.56 + exp(-max(0.0, dist2d - limbR) * 11.0) * 0.58;
    float rays = 0.86 + 0.14 * fbm3(vec3(vLocal * 3.4, uTime * 0.24));
    float ax = exp(-abs(vLocal.y) * 28.0) * exp(-abs(vLocal.x) * 1.6);
    float ay = exp(-abs(vLocal.x) * 28.0) * exp(-abs(vLocal.y) * 1.6);
    float flare = (ax + ay) * 0.46;
    float jet = 0.0;
    if (uIsPulsar == 1 || uVariant == 4) {
      float ja = uTime * 0.28 + uSeed;
      vec2 jDir = vec2(cos(ja), sin(ja));
      float along = abs(dot(vLocal, jDir));
      float perp = abs(dot(vLocal, vec2(-jDir.y, jDir.x)));
      float coneW = 0.06 + along * 0.10;
      jet = exp(-(perp * perp) / (coneW * coneW)) * smoothstep(0.55, 1.05, along) * (1.0 - smoothstep(1.8, 2.55, along)) * 1.25;
      if (uVariant == 4) {
        // Магнетар: дуги силовых линий магнитного диполя
        float arcR = abs(length(vec2(abs(perp) - 0.56, along * 0.72)) - 0.74);
        jet += exp(-arcR * 18.0) * smoothstep(0.75, 0.92, dist2d) * 0.85;
      }
    }
    vec3 corTint = mix(uAtmoCol, vec3(1.0, 0.96, 0.88), 0.32);
    if (uVariant == 3) {
      // Тёмная звезда: резкая корона полного солнечного затмения
      float eclRing = exp(-pow((dist2d - limbR - 0.03) * 20.0, 2.0)) * 1.85;
      float stream = pow(max(0.0, 0.5 + 0.5 * sin(atan(vLocal.y, vLocal.x) * 6.0 + uTime * 0.22)), 2.0) * exp(-max(0.0, dist2d - limbR) * 3.0);
      corona = eclRing + stream * 0.55;
      flare *= 0.35;
      corTint = mix(uAtmoCol, vec3(0.94, 0.96, 1.0), 0.45);
    } else if (uVariant == 5) {
      float ph = atan(vLocal.y, vLocal.x) * 2.0 + dist2d * 3.2 - uTime * 0.9;
      corTint = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
    } else if (uVariant == 6) {
      // Вольф-Райе: внешняя оболочка сброшенного звёздного ветра
      float shell = exp(-pow((dist2d - 1.38) * 8.5, 2.0)) * (0.68 + 0.32 * fbm3(vec3(vLocal * 4.2, uTime * 0.32)));
      haloCol += mix(uAtmoCol, vec3(0.96, 0.36, 0.82), 0.38) * shell * 1.15;
      haloA = max(haloA, clamp(shell * 0.75, 0.0, 0.85));
    }
    haloCol += corTint * (corona * rays + flare) + mix(uAtmoCol, vec3(0.84, 0.94, 1.0), 0.40) * jet;
    haloA = max(haloA, clamp(corona * 0.72 + flare * 0.70 + jet * 0.85, 0.0, 0.92));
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
    vec3 P = rotY(rotX(N, axTilt), uTime * (uKind == 10 ? 0.045 : 0.055) + uSeed);
    float ndl = dot(N, L);
    float diff = smoothstep(-0.15, 0.94, ndl);
    float night = 1.0 - smoothstep(-0.24, 0.16, ndl);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(max(1e-4, 1.0 - ndv), 2.8);

    if (uKind == 10) {
      float macroC = fbm3(P * 4.8 + seedVec + vec3(uTime * 0.16, -uTime * 0.11, 0.0));
      float fineC = fbm3(P * 11.5 + seedVec * 1.4 - vec3(0.0, uTime * 0.22, uTime * 0.14));
      float cellR = ridged3(P * 22.0 - vec3(uTime * 0.28));
      float pore = smoothstep(0.18, 0.52, macroC * 0.55 + fineC * 0.45);
      float limb = pow(max(1e-4, ndv), 0.62);
      float chromo = pow(max(1e-4, 1.0 - ndv), 3.6);
      if (uVariant == 3) {
        float cracks = pow(max(1e-4, ridged3(P * 5.6 + seedVec * 0.7)), 4.2);
        vec3 darkCrust = vec3(0.022, 0.024, 0.042) + uColB * macroC * 0.14;
        sphereCol = darkCrust + uColA * cracks * 1.85 + mix(uAtmoCol, vec3(0.94, 0.96, 1.0), 0.45) * pow(max(1e-4, 1.0 - ndv), 2.3) * 1.80;
      } else if (uVariant == 5) {
        float ph = (P.x * 2.4 + P.y * 3.1 + macroC * 2.8) - uTime * 0.7;
        vec3 spCol = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
        vec3 sc = mix(spCol, vec3(1.0, 0.99, 0.97), smoothstep(0.74, 0.98, fineC * 0.50 + cellR * 0.62));
        sphereCol = sc * (0.58 + 0.98 * limb) + spCol * (chromo * 1.15);
      } else {
        vec3 coolPore = uColB * 0.42;
        vec3 hotCell = uColA * 1.15;
        vec3 sc = mix(coolPore, hotCell, clamp(pore * 0.72 + cellR * 0.36, 0.0, 1.0));
        vec3 hotCore = mix(uColA, vec3(1.0, 0.99, 0.96), 0.72);
        sc = mix(sc, hotCore, smoothstep(0.76, 0.98, fineC * 0.50 + cellR * 0.62));
        sphereCol = sc * (0.48 + 1.08 * limb) + uAtmoCol * (chromo * 0.85);
      }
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
        surf = mix(uColA * 0.60, uColB * 1.02, smoothstep(0.32, 0.72, f0 * 0.70 + f1 * 0.30));
        float metro = smoothstep(0.52, 0.78, f0);
        float spires = smoothstep(0.60, 0.86, f1) * metro;
        float web = pow(max(1e-4, clamp(ridged3(P * 10.8 + seedVec), 0.0, 1.0)), 4.6) * metro;
        vec3 cityCol = mix(vec3(1.0, 0.76, 0.36), uAtmoCol * 1.18, 0.48);
        emis = cityCol * (spires * 1.40 + web * 1.10) * (night * 1.2 + 0.14);
        cloudAmt = 0.22;
      } else if (uKind == 2) {
        surf = mix(uColA * 0.78, uColB * 1.15, smoothstep(0.28, 0.76, f0 * 0.7 + ridge * 0.3));
        float vents = pow(max(1e-4, clamp(ridged3(P * 9.8 + seedVec), 0.0, 1.0)), 4.2);
        emis = vec3(1.0, 0.44, 0.14) * vents * (night * 1.3 + 0.34);
        cloudAmt = 0.14;
      } else if (uKind == 3) {
        float iceSheet = smoothstep(0.28, 0.76, f0 * 0.72 + f1 * 0.28);
        float crevasse = pow(max(1e-4, clamp(ridged3(P * 7.4 + seedVec * 1.1), 0.0, 1.0)), 3.2);
        surf = mix(uColA * 0.76, uColB * 1.14, iceSheet);
        surf = mix(surf, uColA * 0.44 + uAtmoCol * 0.24, crevasse * 0.52);
        specMask = 0.42;
        cloudAmt = 0.22;
      } else if (uKind == 4) {
        surf = mix(uColA * 0.48, uColB * 0.78, smoothstep(0.30, 0.72, f0));
        float lava = pow(max(1e-4, clamp(ridged3(P * 6.8 + seedVec + vec3(uTime * 0.02)), 0.0, 1.0)), 3.1);
        emis = vec3(1.0, 0.36, 0.10) * lava * 1.9;
      } else if (uKind == 5) {
        float dune = fbm3(vec3(P.x * 5.0, P.y * 9.5, P.z * 5.0) + seedVec);
        surf = mix(uColA * 0.84, uColB * 1.16, smoothstep(0.28, 0.78, dune * 0.65 + f0 * 0.35));
        cloudAmt = 0.08;
      } else if (uKind == 6) {
        float turb = fbm3(P * 4.4 + seedVec + vec3(uTime * 0.05, 0.0, 0.0));
        float lat = 0.5 + 0.5 * sin((P.y * 8.4 + turb * 2.3) * 1.6);
        vec3 eyePos = normalize(vec3(0.45, -0.20, 0.86));
        float storm = exp(-dot(P - eyePos, P - eyePos) * 26.0);
        surf = mix(uColA, uColB, smoothstep(0.18, 0.86, lat));
        surf = mix(surf, uAtmoCol * 1.28, storm * 0.58);
        bDiff = diff;
      } else if (uKind == 7 || uKind == 0) {
        float sea = (uKind == 7) ? 0.60 : 0.46;
        float land = smoothstep(sea - 0.04, sea + 0.05, f0 * 0.75 + f1 * 0.25);
        float polar = smoothstep(0.74, 0.90, abs(P.y) + (f0 - 0.5) * 0.14);
        surf = mix(uColA * 0.95, uColB * 1.18, land);
        surf = mix(surf, vec3(0.92, 0.95, 0.99), polar * 0.84);
        specMask = mix(0.48, 0.06, land);
        cloudAmt = 0.38;
      } else if (uKind == 8) {
        surf = mix(uColA * 0.80, uColB * 1.12, smoothstep(0.28, 0.74, f0 * 0.65 + ridge * 0.35));
        emis = uAtmoCol * pow(max(1e-4, clamp(f1, 0.0, 1.0)), 4.4) * (night * 0.90 + 0.20);
        cloudAmt = 0.20;
      } else {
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
        vec3 Pc = rotY(P, uTime * 0.018);
        float cl = smoothstep(0.48, 0.80, fbm3(Pc * 4.5 + seedVec * 1.9));
        float clSh = smoothstep(0.50, 0.82, fbm3((Pc + vec3(0.025, 0.012, 0.0)) * 4.5 + seedVec * 1.9));
        lit *= (1.0 - clSh * cloudAmt * 0.30 * diff);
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

export function compileShader(gl, type, src) {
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

export function linkProg(gl, vsSrc, fsSrc, uniforms) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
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

export function createSystem3DPrograms(gl) {
  return {
    skyProg: linkProg(gl, FULLSCREEN_VS, SKY_FS, [
      "uCamEye", "uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY", "uTime", "uSeed",
      "uBgColor", "uMoodA", "uMoodB", "uStarPos", "uStarCol", "uStarIsBH", "uStarScale"
    ]),
    beltProg: linkProg(gl, BELT_VS, BELT_FS, ["uViewProj", "uTime", "uDpr", "uCamEye", "uStarPos", "uStarIsBH", "uStarScale", "uStarCol"]),
    zoneProg: linkProg(gl, ZONE_VS, ZONE_FS, [
      "uViewProj", "uQuadCenter", "uQuadHalf", "uYOff",
      "uTime", "uZoneKind", "uShape", "uShapeA", "uRotRad", "uSeed",
      "uDensity", "uIntensity", "uHighlight", "uOpacity",
      "uColA", "uColB", "uRimCol", "uStarXZ"
    ]),
    bodyProg: linkProg(gl, BODY_VS, BODY_FS, [
      "uViewProj", "uCamRight", "uCamUp", "uCenter", "uWorldRadius", "uQuadScale",
      "uTime", "uKind", "uVariant", "uHasRing", "uShattered", "uIsPulsar", "uSeed", "uHighlight",
      "uColA", "uColB", "uAtmoCol", "uLightDir", "uStarCol"
    ])
  };
}
