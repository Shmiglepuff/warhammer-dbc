import { PLANET_SURFACE_GLSL } from "./planet-surface.mjs";
// module/apps/sector/webgl/planet-3d-shaders.mjs
// GLSL ES 3.00 шейдеры процедурного 3D-рендерера планет, газовых гигантов, звёзд и сингулярностей для досье.

export const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

// Единый мощный 3D-рейтрейсер планеты / газового гиганта / звезды / чёрной дыры
export const PLANET_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uSeed;
uniform float uSpin;
uniform float uTilt;
uniform int uKind;     // 0..9 планеты, 10:star, 11:singularity, 17:warpRift
uniform int uVariant;  // подтип звезды/сингулярности (11: 0=ЧД, 1=БД, 2=КД; 10: 1..6; 17: уровень разлома 1..3)
uniform int uHasRing;  // 0 | 1
uniform int uShattered;// 0 | 1 (расколотый / Экстерминатус мир)
uniform int uIsPlanetoid; // 0 | 1 (карликовый угловатый кратерированный планетоид)
uniform float uWriteDepth; // 1.0 -> записывает gl_FragDepth сферы для 3D-осколков shattered-shards.glb
uniform float uCenterDepth;// глубина центра сферы в NDC [0..1]
uniform vec3 uColA;    // основной цвет поверхности / моря / ядра
uniform vec3 uColB;    // цвет континентов / полос / коры
uniform vec3 uAtmoCol; // цвет атмосферы / короны / огней
uniform float uSizeScale; // визуальный масштаб сферы/сингулярности в 3D-превью (0.60..1.26)
uniform highp sampler3D uNoise3D;

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return texture(uNoise3D, (i + u + 0.5) * (1.0 / 32.0)).r;
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p = p * 2.07 + vec3(13.1, 7.7, 19.3);
    a *= 0.49;
  }
  return v;
}

float ridged3(vec3 p) {
  float v = 0.0;
  float a = 0.56;
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
    v += a * n * n;
    p = p * 2.15 + vec3(5.3, 17.1, 11.7);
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

float voronoiCrater3(vec3 p) {
  return texture(uNoise3D, p * (1.0 / 8.0)).b;
}

float planetoidRadius(vec3 dir, vec3 sv) {
  vec3 tri = dir * vec3(1.0, 1.16, 0.92);
  float baseLump = 0.88 / max(0.75, length(tri));
  float rocks = (noise3(dir * 2.1 + sv) - 0.5) * 0.24
    + (noise3(dir * 4.6 + sv * 1.35) - 0.5) * 0.11;
  return clamp(baseLump + rocks, 0.64, 1.06);
}

${PLANET_SURFACE_GLSL}

void main() {
  gl_FragDepth = 0.99999;
  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  // Слегка приподнимаем сферу в баннере досье, если экран широкий (эффект Cartographia40K)
  vec2 uv = (vUv * 2.0 - 1.0) * aspect;
  float wideHero = smoothstep(1.35, 1.95, aspect.x);
  uv.y -= wideHero * 0.16;
  uv /= clamp(uSizeScale > 0.05 ? uSizeScale : 1.0, 0.52, 1.38);

  // A longer lens keeps the near edge of a ring inside narrow dossier cards.
  bool ringed = uHasRing == 1 && uShattered == 0;
  float ringFit = max(1.0, max(1.49 / aspect.x, 1.62 * abs(surfaceAxis(uTilt - 0.18).z)));
  vec3 ro = vec3(0.0, 0.0, ringed ? 5.85 : 3.05);
  float lens = ringed ? 0.304 * ringFit : uKind < 10 && uShattered == 0 ? 0.452 : 0.58;
  vec3 rd = normalize(vec3(uv * lens, -1.0));

  // Деликатный глубокий космос за сферой: редкие чёткие звёзды без «снега»
  vec2 stCell = floor(gl_FragCoord.xy / 18.0);
  vec2 stLocal = fract(gl_FragCoord.xy / 18.0);
  float stSeed = hash31(vec3(stCell, uSeed));
  vec2 stPos = vec2(hash31(vec3(stCell, uSeed + 13.0)), hash31(vec3(stCell, uSeed + 29.0))) * 0.7 + 0.15;
  float stDist = length(stLocal - stPos) * 18.0;
  float stOn = step(0.84, stSeed);
  float stGlow = stOn * exp(-stDist * stDist * 0.95) * (0.35 + 0.65 * fract(stSeed * 37.3));
  vec3 stTint = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.90, 0.72), fract(stSeed * 19.7));
  vec3 bg = vec3(0.012, 0.017, 0.028) + uAtmoCol * (0.065 * exp(-dot(uv, uv) * 1.05)) + stTint * stGlow;

  float R = 1.0;
  float b = dot(ro, rd);
  float c = dot(ro, ro) - R * R;
  float h = b * b - c;

  vec3 lightDir = normalize(vec3(-0.84, 0.49, 0.27));
  vec3 seedVec = vec3(fract(uSeed * 0.013) * 19.0, fract(uSeed * 0.029) * 23.0, fract(uSeed * 0.047) * 17.0);

  // Внутрисистемный Варп-разлом (Цикатрикс: многоветвистый пространственный разрыв Имматериума в 3D-досье)
  if (uKind == 17) {
    float tier = clamp(float(uVariant), 1.0, 3.0);
    float tSc = 0.72 + tier * 0.12;
    float tiltA = 0.42 + uSpin * 0.45 + fract(uSeed * 0.13) * 0.45;
    float cs = cos(tiltA), sn = sin(tiltA);
    vec2 rp = vec2(uv.x * cs - uv.y * sn, uv.x * sn + uv.y * cs) / tSc;
    float dist2d = length(uv);

    float jagMain = (ridged3(vec3(rp.x * 3.0, rp.y * 1.8, uTime * 0.36 + uSeed)) - 0.5) * 0.32
      + (noise3(vec3(rp.x * 7.2, rp.y * 3.4, -uTime * 0.42 + uSeed)) - 0.5) * 0.10;
    float lenEnv = 1.0 - smoothstep(0.76, 1.42, abs(rp.x));
    float dMain = abs(rp.y + jagMain * (0.38 + 0.62 * smoothstep(0.0, 0.85, abs(rp.x))));
    float wMain = (0.095 + 0.17 * pow(max(0.0, 1.0 - clamp(abs(rp.x) / 1.26, 0.0, 1.0)), 1.35))
      * (0.88 + 0.12 * sin(uTime * 1.8 + rp.x * 3.5));

    vec2 b1p = vec2(rp.x - 0.16, rp.y - 0.06);
    float b1Line = abs(b1p.y - b1p.x * 0.58 + (noise3(vec3(b1p * 5.0, uTime * 0.4 + uSeed)) - 0.5) * 0.13);
    float b1Env = smoothstep(-0.04, 0.12, b1p.x) * (1.0 - smoothstep(0.42, 0.84, b1p.x));
    float b1W = 0.052 * (1.0 - clamp(b1p.x / 0.84, 0.0, 1.0));

    vec2 b2p = vec2(-rp.x - 0.14, -rp.y - 0.04);
    float b2Line = abs(b2p.y - b2p.x * 0.52 + (noise3(vec3(b2p * 5.4 + 7.1, uTime * 0.38 + uSeed)) - 0.5) * 0.12);
    float b2Env = smoothstep(-0.04, 0.12, b2p.x) * (1.0 - smoothstep(0.36, 0.74, b2p.x));
    float b2W = 0.046 * (1.0 - clamp(b2p.x / 0.74, 0.0, 1.0));

    float abyssMain = (1.0 - smoothstep(wMain * 0.42, wMain * 0.96, dMain)) * lenEnv;
    float abyssB1 = (1.0 - smoothstep(b1W * 0.35, b1W * 0.95, b1Line)) * b1Env * smoothstep(1.2, 2.0, tier + 0.6);
    float abyssB2 = (1.0 - smoothstep(b2W * 0.35, b2W * 0.95, b2Line)) * b2Env * smoothstep(1.5, 2.5, tier + 0.5);
    float abyss = clamp(max(abyssMain, max(abyssB1, abyssB2)), 0.0, 1.0);

    float rimMain = exp(-pow(max(0.0, dMain - wMain * 0.78) / 0.052, 2.0)) * lenEnv;
    float rimWide = exp(-pow(max(0.0, dMain - wMain * 0.65) / 0.24, 2.0)) * lenEnv;
    float rimB = (exp(-pow(max(0.0, b1Line - b1W * 0.7) / 0.048, 2.0)) * b1Env
      + exp(-pow(max(0.0, b2Line - b2W * 0.7) / 0.046, 2.0)) * b2Env) * 0.85;
    float hotRim = clamp(rimMain + rimB, 0.0, 1.6);

    float swAng = atan(rp.y, rp.x) + (1.6 / (length(rp) + 0.35)) - uTime * 0.34;
    float warpNeb = fbm3(vec3(cos(swAng) * 2.4 + rp.x * 2.2, sin(swAng) * 2.4 + rp.y * 3.1, uTime * 0.26 + uSeed));
    float warpFil = pow(max(1e-4, ridged3(vec3(rp * 4.8 + vec2(uTime * 0.22, -uTime * 0.16), uSeed * 0.7))), 3.0);
    float wStar = pow(max(1e-4, noise3(vec3(rp * 26.0 + vec2(uTime * 0.08, 0.0), uSeed))), 14.0) * 3.8;
    vec3 abyssCol = vec3(0.018, 0.004, 0.042)
      + uColA * (warpNeb * 0.44)
      + uColB * (warpFil * 1.18)
      + mix(uAtmoCol, vec3(1.0, 0.88, 0.96), 0.5) * wStar;

    float bolts = pow(max(1e-4, ridged3(vec3(rp * 6.4, uTime * 0.95 + uSeed))), 5.0)
      * (exp(-dMain * 3.0) * lenEnv + exp(-b1Line * 4.4) * b1Env * 0.65);

    float smokeN = fbm3(vec3(rp * 2.2 - vec2(uTime * 0.12, 0.0), uTime * 0.18 + uSeed));
    float smoke = exp(-dist2d * 1.45) * (0.35 + 0.65 * smokeN);
    vec3 rimSeared = mix(uColB * 1.45, vec3(1.0, 0.84, 0.95), clamp(hotRim * 0.65, 0.0, 1.0));
    vec3 col = bg + mix(uColA * 0.56, uColB * 0.82, smokeN) * smoke * 0.88
      + mix(uColA, uColB, 0.65) * rimWide * 0.92
      + rimSeared * hotRim * 1.60
      + vec3(1.0, 0.88, 0.98) * bolts * 2.2;
    col = mix(col, abyssCol, abyss * 0.96);
    outColor = vec4(aces(col), 1.0);
    return;
  }

  // Сингулярности: 0 = Чёрная дыра, 1 = Белая дыра, 2 = Красная дыра (Гадекс)
  if (uKind == 11) {
    vec3 ringN = normalize(vec3(0.14, 0.92, 0.36));
    float denom = dot(rd, ringN);
    vec3 col = bg;
    float dCenter = length(cross(ro, rd));
    if (uVariant == 1) {
      // Белая дыра: ослепительное антигравитационное ядро, расходящиеся ударные кольца и лучи выброса
      float core = 1.0 - smoothstep(0.42, 0.56, dCenter);
      float burst = exp(-dCenter * 2.2) * 1.45;
      float wave1 = exp(-pow(abs((dCenter - (0.62 + fract(uTime * 0.28) * 1.15)) * 12.0), 2.0)) * 0.72;
      float wave2 = exp(-pow(abs((dCenter - (0.62 + fract(uTime * 0.28 + 0.5) * 1.15)) * 12.0), 2.0)) * 0.58;
      float rayAng = atan(uv.y, uv.x);
      float rays = pow(max(0.0, 0.5 + 0.5 * sin(rayAng * 8.0 + uTime * 0.5)), 4.0) * exp(-dCenter * 1.35) * 0.85;
      float jet = exp(-abs(uv.x) * 14.0) * smoothstep(0.25, 0.85, abs(uv.y)) * exp(-abs(uv.y) * 0.95) * 0.95;
      col += mix(uAtmoCol, vec3(1.0, 0.98, 0.94), 0.36) * (burst + wave1 + wave2 + rays + jet);
      if (abs(denom) > 0.002) {
        float tRing = -dot(ro, ringN) / denom;
        if (tRing > 0.0) {
          vec3 rp = ro + rd * tRing;
          float rr = length(rp);
          if (rr > 0.54 && rr < 1.95) {
            float ang = atan(rp.z, rp.x) - uTime * 0.95 - (1.8 / (rr + 0.20));
            float band = fbm3(vec3(cos(ang) * rr * 2.4, sin(ang) * rr * 2.4, rr * 4.0 - uTime * 0.8));
            float env = smoothstep(0.54, 0.72, rr) * (1.0 - smoothstep(1.22, 1.95, rr));
            vec3 dCol = mix(uColB, uColA, smoothstep(0.25, 0.82, band));
            col += dCol * env * (0.75 + band * 1.1);
          }
        }
      }
      col = mix(col, vec3(1.0, 0.99, 0.96) * 1.65, core);
      outColor = vec4(aces(col), 1.0);
      return;
    }
    if (uVariant == 2) {
      // Красная дыра (Аномалия Гадекса): багровый разлом реальности, рваная спираль и летящие наружу искры
      float tearWob = (ridged3(vec3(uv * 4.5, uTime * 0.35 + uSeed)) - 0.5) * 0.09;
      float dTear = dCenter + tearWob;
      float p1 = (dTear - 0.52) * 14.0;
      float p2 = (dTear - 0.68) * 4.0;
      float riftRim = exp(-(p1 * p1)) * 2.5 + exp(-(p2 * p2)) * 0.85;
      vec3 riftHot = mix(uColA, vec3(1.0, 0.94, 0.86), 0.36);
      col += mix(uColA, riftHot, 0.38) * riftRim;
      if (abs(denom) > 0.002) {
        float tRing = -dot(ro, ringN) / denom;
        if (tRing > 0.0) {
          vec3 rp = ro + rd * tRing;
          float rr = length(rp);
          if (rr > 0.52 && rr < 2.05) {
            float ang = atan(rp.z, rp.x) - uTime * 0.85 + (2.6 / (rr + 0.14));
            float band = ridged3(vec3(cos(ang) * rr * 2.6, sin(ang) * rr * 2.6, rr * 4.5 - uTime * 0.55));
            float env = smoothstep(0.52, 0.72, rr) * (1.0 - smoothstep(1.25, 2.05, rr));
            vec3 diskCol = mix(uColB, uColA, smoothstep(0.22, 0.82, band))
              + riftHot * smoothstep(0.76, 0.96, band) * 0.9;
            float behind = step(0.0, rp.z);
            float holeMask = smoothstep(0.45, 0.53, dTear);
            col += diskCol * env * (0.72 + band * 1.45) * mix(holeMask, 1.0, behind);
          }
        }
      }
      // Выброшенные из разлома светящиеся искры-обломки
      float spAng = atan(uv.y, uv.x);
      vec2 cell = vec2(spAng * 9.0, dCenter * 8.0 - uTime * 1.4);
      float spN = hash31(vec3(floor(cell), uSeed));
      vec2 speck = (fract(cell) - 0.5) * vec2(12.0, 5.0);
      float sparks = smoothstep(0.90, 0.99, spN) * smoothstep(0.50, 0.72, dCenter) * (1.0 - smoothstep(1.25, 1.85, dCenter));
      col += mix(uAtmoCol, vec3(1.0, 0.92, 0.82), 0.35) * sparks * exp(-dot(speck,speck)) * 3.8;
      float hole = 1.0 - smoothstep(0.44, 0.50, dTear);
      float veins = pow(max(1e-4, ridged3(vec3(uv * 7.0, uTime * 0.4 + uSeed))), 4.0) * hole;
      col = mix(col, uColB * 0.06 + uColA * veins * 0.95, hole);
      outColor = vec4(aces(col), 1.0);
      return;
    }
    // Чёрная дыра (стандартная релятивистская сингулярность)
    float p1 = (dCenter - 0.52) * 16.0;
    float p2 = (dCenter - 0.62) * 4.5;
    float photonRing = exp(-(p1 * p1)) * 2.1;
    float outerLens = exp(-(p2 * p2)) * 0.65;
    col += mix(uColA, vec3(1.0, 0.93, 0.78), 0.55) * (photonRing + outerLens);
    if (abs(denom) > 0.002) {
      float tRing = -dot(ro, ringN) / denom;
      if (tRing > 0.0) {
        vec3 rp = ro + rd * tRing;
        float rr = length(rp);
        if (rr > 0.56 && rr < 1.85) {
          float ang = atan(rp.z, rp.x) + uTime * 0.65 + (2.4 / (rr + 0.15));
          float band = fbm3(vec3(cos(ang) * rr * 2.5, sin(ang) * rr * 2.5, rr * 4.2));
          float env = smoothstep(0.56, 0.74, rr) * (1.0 - smoothstep(1.18, 1.85, rr));
          float doppler = 0.72 + 0.42 * clamp(rp.x / max(rr, 0.1), -1.0, 1.0);
          vec3 diskCol = mix(uColB, mix(uColA, vec3(1.0, 0.96, 0.90), 0.45), smoothstep(0.32, 0.85, band)) * doppler;
          float behind = step(0.0, rp.z);
          float holeMask = smoothstep(0.46, 0.52, dCenter);
          float visDisk = mix(holeMask, 1.0, behind);
          col += diskCol * env * (0.65 + band * 1.25) * visDisk;
        }
      }
    }
    float hole = 1.0 - smoothstep(0.46, 0.50, dCenter);
    col = mix(col, vec3(0.004, 0.005, 0.009), hole);
    outColor = vec4(aces(col), 1.0);
    return;
  }

  // Пересечение с кольцами (для газовых гигантов и окольцованных миров)
  vec3 axis = surfaceAxis(uTilt - 0.18);
  float tSphere = (uKind == 10 || h >= 0.0) ? (-b - sqrt(max(h, 0.0))) : 1e9;
  float starMask = uKind == 10 ? starCoverage(h) : 0.0;
  float pixel = uKind == 10 ? starPixel(uv) * lens * sqrt(ro.z * ro.z - 1.0) : 0.0;
  bool plHit = false;
  vec3 plHitP = vec3(0.0);
  vec3 plN = vec3(0.0, 0.0, 1.0);
  float bodySpin = uSpin + planetSpin();
  if (uIsPlanetoid == 1 && uKind != 10) {
    float cB = dot(ro, ro) - 1.12 * 1.12;
    float hB = b * b - cB;
    h = -1.0;
    if (hB >= 0.0) {
      float tApprox = max(0.0, -b - sqrt(hB));
      vec3 p0 = ro + rd * tApprox;
      float r1 = planetoidRadius(planetCoords(normalize(p0), axis, bodySpin), seedVec);
      float h1 = b * b - (dot(ro, ro) - r1 * r1);
      if (h1 >= -0.08) {
        vec3 p1 = ro + rd * (-b - sqrt(max(0.0, h1)));
        float r2 = planetoidRadius(planetCoords(normalize(p1), axis, bodySpin), seedVec);
        h = b * b - (dot(ro, ro) - r2 * r2);
        if (h >= 0.0) {
          tSphere = -b - sqrt(h);
          plHitP = ro + rd * tSphere;
          float eps = 0.035;
          float rx = planetoidRadius(planetCoords(normalize(plHitP + vec3(eps, 0.0, 0.0)), axis, bodySpin), seedVec) - r2;
          float ry = planetoidRadius(planetCoords(normalize(plHitP + vec3(0.0, eps, 0.0)), axis, bodySpin), seedVec) - r2;
          plN = normalize(normalize(plHitP) - vec3(rx, ry, 0.0) * 6.5);
          plHit = true;
        }
      }
    }
  }
  vec4 ringBack, ringFront;
  planetRings(ro, rd, axis, lightDir, tSphere, ringFront, ringBack);

  vec3 col = mix(bg, ringBack.rgb, ringBack.a);

  // Мягкое внешнее свечение атмосферы / солнечной короны вокруг лимба
  float dRim = length(cross(ro, rd));
  if (uKind == 10) {
    float corona = exp(-max(0.0, dRim - 0.96) * 4.2) * 1.15;
    float rays = 0.75 + 0.25 * fbm3(vec3(uv * 3.5, uTime * 0.25));
    vec3 corCol = uAtmoCol;
    if (uVariant == 3) {
      // Тёмная звезда: резкое серебристо-фиолетовое кольцо полного затмения
      float eclRing = exp(-pow(abs((dRim - 1.01) * 18.0), 2.0)) * 2.1;
      float stream = pow(max(0.0, 0.5 + 0.5 * sin(atan(uv.y, uv.x) * 6.0 + uTime * 0.22)), 2.0) * exp(-max(0.0, dRim - 0.98) * 3.0);
      col += mix(uAtmoCol, vec3(0.92, 0.95, 1.0), 0.45) * (eclRing + stream * 0.65);
    } else if (uVariant == 4) {
      // Магнетар: биполярные магнитные дуги и полярные джеты
      float arcR = abs(length(vec2(abs(uv.x) - 0.72, uv.y * 0.75)) - 0.85);
      float magArc = exp(-arcR * 18.0) * smoothstep(0.90, 1.04, dRim) * 0.95;
      float jet = exp(-abs(uv.x) * 16.0) * smoothstep(0.88, 1.25, abs(uv.y)) * exp(-abs(uv.y) * 0.7) * 1.1;
      col += corCol * (corona * rays + magArc) + mix(uAtmoCol, vec3(0.84, 0.94, 1.0), 0.40) * jet;
    } else if (uVariant == 5) {
      // Призматическая звезда: переливчатая радужная корона
      float ph = atan(uv.y, uv.x) * 2.0 + dRim * 3.5 - uTime * 0.9;
      corCol = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
      col += corCol * corona * (0.9 + 0.35 * rays);
    } else if (uVariant == 6) {
      // Звезда Вольфа-Райе: внешняя оболочка ионизированного звёздного ветра
      float shell = exp(-pow(abs((dRim - 1.38) * 9.0), 2.0)) * (0.65 + 0.35 * fbm3(vec3(uv * 4.5, uTime * 0.35)));
      col += corCol * corona * rays + mix(uAtmoCol, vec3(0.96, 0.36, 0.82), 0.38) * shell * 1.25;
    } else {
      col += corCol * corona * rays;
    }
  } else if (uIsPlanetoid == 1) {
    float halo = exp(-max(0.0, dRim - 0.96) * 14.0) * 0.08;
    col += uAtmoCol * halo;
  } else {
    float halo = exp(-max(0.0, dRim - 0.98) * 9.5) * (uShattered == 1 ? 0.30 : 0.42 * artAir());
    col += (uShattered == 1 ? vec3(0.95, 0.28, 0.08) : uAtmoCol) * halo;
  }

  float sphereMaskOut = 0.0;
  if (uKind == 10 ? starMask > 0.002 : h >= 0.0) {
    vec3 hitP = (uIsPlanetoid == 1 && uKind != 10) ? plHitP : (ro + rd * tSphere);
    vec3 N = (uIsPlanetoid == 1 && uKind != 10) ? plN : normalize(hitP);
    vec3 V = -rd;
    vec3 P = planetCoords(normalize(hitP), axis, bodySpin);
    sphereMaskOut = uKind == 10 ? starMask : 1.0;
    float shatterVoid;
    vec3 lit = shadePlanet(P, N, V, lightDir, axis, seedVec, vec3(1.0), 0.0, pixel, shatterVoid);
    sphereMaskOut *= 1.0 - shatterVoid * 0.92;
    col = uKind == 10 ? mix(col, lit, starMask) : mix(lit, bg, shatterVoid * 0.92);
  }

  // Передняя половина колец поверх сферы
  col = mix(col, ringFront.rgb, ringFront.a);
  if (uWriteDepth > 0.5 && sphereMaskOut > 0.35) {
    gl_FragDepth = uCenterDepth;
  }
  outColor = vec4(aces(col), 1.0);
}
`;
