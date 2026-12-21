// module/apps/sector/system3d/shaders.mjs
// GLSL ES 3.00 шейдеры 3D-оррерия звёздной системы (биллбордные 3D-тела + компиляция программ и ре-экспорт шейдеров окружения).

import { FULLSCREEN_VS, SKY_FS, BELT_VS, BELT_FS, ZONE_VS, ZONE_FS, BINARY_STREAM_VS, BINARY_STREAM_FS } from "./shaders-env.mjs";
import { RIFT_RIBBON_VS, RIFT_RIBBON_FS } from "./rift-ribbon.mjs";

export { FULLSCREEN_VS, SKY_FS, BELT_VS, BELT_FS, ZONE_VS, ZONE_FS, BINARY_STREAM_VS, BINARY_STREAM_FS, RIFT_RIBBON_VS, RIFT_RIBBON_FS };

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
uniform int uKind;        // 0..9 планеты, 10 звезда, 11 чёрная дыра, 12 станция, 13 варп-врата, 14 скиталец, 15 аномалия, 16 поле/облако, 17 варп-разлом, 18 дымка поля битвы
uniform int uVariant;     // 0..4 подмодель 3D-архитектуры / уровень разлома (1..3)
uniform int uHasRing;
uniform int uShattered;
uniform int uIsPulsar;
uniform int uIsPlanetoid;
uniform float uWriteDepth;
uniform float uSeed;
uniform float uHighlight;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uAtmoCol;
uniform vec3 uLightDir;   // Направление на звезду в пространстве камеры-квада!
uniform vec3 uStarCol;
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

// Аппаратный предвычисленный 3D-Вороной F1 (канал B текстуры uNoise3D — 0 циклов, мгновенный FXC!)
float voronoiCrater3(vec3 p) {
  return texture(uNoise3D, p * (1.0 / 8.0)).b;
}

float planetoidRadius(vec3 dir, vec3 sv) {
  // Трёхосная угловатая форма карликового планетоида (компактный SDF без циклов для мгновенной компиляции D3D11/ANGLE)
  vec3 tri = dir * vec3(1.0, 1.16, 0.92);
  float baseLump = 0.88 / max(0.75, length(tri));
  float rocks = (noise3(dir * 2.1 + sv) - 0.5) * 0.24
    + (noise3(dir * 4.6 + sv * 1.35) - 0.5) * 0.11;
  return clamp(baseLump + rocks, 0.64, 1.06);
}

void main() {
#ifndef BODY_PASS_FX
  gl_FragDepth = gl_FragCoord.z;
#endif
  vec3 ro = vec3(vLocal, 3.6);
  vec3 rd = normalize(vec3(vLocal * 0.08, -1.0));
  vec3 L = normalize(uLightDir);
  vec3 seedVec = vec3(fract(uSeed * 0.013) * 19.0, fract(uSeed * 0.029) * 23.0, fract(uSeed * 0.047) * 17.0);
  float dist2d = length(vLocal);

#ifndef BODY_PASS_SPHERE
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

  // ── 17. Внутрисистемный Варп-разлом (Цикатрикс: многоветвистый пространственный разрыв с бездной Имматериума) ──
  if (uKind == 17) {
    float tier = clamp(float(uVariant), 1.0, 3.0);
    float tSc = 0.76 + tier * 0.14;
    float tiltA = 0.48 + fract(uSeed * 0.13) * 0.72;
    float cs = cos(tiltA), sn = sin(tiltA);
    vec2 rp = vec2(vLocal.x * cs - vLocal.y * sn, vLocal.x * sn + vLocal.y * cs) / tSc;

    // Главная рваная пространственная прореха с живой деформацией
    float jagMain = (ridged3(vec3(rp.x * 3.2, rp.y * 1.8, uTime * 0.36 + uSeed)) - 0.5) * 0.32
      + (noise3(vec3(rp.x * 7.5, rp.y * 3.5, -uTime * 0.44 + uSeed)) - 0.5) * 0.10;
    float lenEnv = 1.0 - smoothstep(0.76, 1.38, abs(rp.x));
    float dMain = abs(rp.y + jagMain * (0.38 + 0.62 * smoothstep(0.0, 0.85, abs(rp.x))));
    float wMain = (0.095 + 0.165 * pow(max(0.0, 1.0 - clamp(abs(rp.x) / 1.24, 0.0, 1.0)), 1.35))
      * (0.88 + 0.12 * sin(uTime * 1.9 + rp.x * 3.6));

    // Две боковые ветвящиеся трещины реальности (Цикатрикс-силуэт вместо плоского овала!)
    vec2 b1p = vec2(rp.x - 0.18, rp.y - 0.06);
    float b1Line = abs(b1p.y - b1p.x * 0.62 + (noise3(vec3(b1p * 5.2, uTime * 0.4 + uSeed)) - 0.5) * 0.14);
    float b1Env = smoothstep(-0.04, 0.12, b1p.x) * (1.0 - smoothstep(0.42, 0.82, b1p.x));
    float b1W = 0.052 * (1.0 - clamp(b1p.x / 0.82, 0.0, 1.0));

    vec2 b2p = vec2(-rp.x - 0.14, -rp.y - 0.04);
    float b2Line = abs(b2p.y - b2p.x * 0.54 + (noise3(vec3(b2p * 5.6 + 7.1, uTime * 0.38 + uSeed)) - 0.5) * 0.13);
    float b2Env = smoothstep(-0.04, 0.12, b2p.x) * (1.0 - smoothstep(0.36, 0.72, b2p.x));
    float b2W = 0.046 * (1.0 - clamp(b2p.x / 0.72, 0.0, 1.0));

    // Единое поле бездны и обожжённых краёв разрыва
    float abyssMain = (1.0 - smoothstep(wMain * 0.42, wMain * 0.96, dMain)) * lenEnv;
    float abyssB1 = (1.0 - smoothstep(b1W * 0.35, b1W * 0.95, b1Line)) * b1Env * smoothstep(1.2, 2.0, tier + 0.6);
    float abyssB2 = (1.0 - smoothstep(b2W * 0.35, b2W * 0.95, b2Line)) * b2Env * smoothstep(1.5, 2.5, tier + 0.5);
    float abyss = clamp(max(abyssMain, max(abyssB1, abyssB2)), 0.0, 1.0);

    float rimMain = exp(-pow(max(0.0, dMain - wMain * 0.78) / 0.055, 2.0)) * lenEnv;
    float rimWide = exp(-pow(max(0.0, dMain - wMain * 0.65) / 0.22, 2.0)) * lenEnv;
    float rimB = (exp(-pow(max(0.0, b1Line - b1W * 0.7) / 0.048, 2.0)) * b1Env
      + exp(-pow(max(0.0, b2Line - b2W * 0.7) / 0.046, 2.0)) * b2Env) * 0.85;
    float hotRim = clamp(rimMain + rimB, 0.0, 1.6);

    // Внутренний параллакс-Имматериум: глубокая обсидианово-фиолетовая бездна с редкими вихревыми жилами и далёкими звёздами варпа
    float swAng = atan(rp.y, rp.x) + (1.6 / (length(rp) + 0.35)) - uTime * 0.32;
    float warpNeb = fbm3(vec3(cos(swAng) * 2.4 + rp.x * 2.2, sin(swAng) * 2.4 + rp.y * 3.1, uTime * 0.26 + uSeed));
    float warpFil = pow(max(1e-4, ridged3(vec3(rp * 5.2 + vec2(uTime * 0.22, -uTime * 0.16), uSeed * 0.7))), 4.2);
    float wStar = pow(max(1e-4, noise3(vec3(rp * 28.0 + vec2(uTime * 0.08, 0.0), uSeed))), 15.0) * 4.5;
    float edgeGlowIn = smoothstep(wMain * 0.32, wMain * 0.94, dMain);
    vec3 abyssCol = vec3(0.012, 0.002, 0.032)
      + uColA * (warpNeb * 0.26 + edgeGlowIn * 0.34)
      + uColB * (warpFil * 0.95 + edgeGlowIn * 0.28)
      + mix(uAtmoCol, vec3(1.0, 0.88, 0.98), 0.55) * wStar;

    // Острые ветвящиеся разряды варп-молний по кромке
    float bolts = pow(max(1e-4, ridged3(vec3(rp * 6.8, uTime * 0.95 + uSeed))), 5.4)
      * (exp(-dMain * 3.4) * lenEnv + exp(-b1Line * 4.6) * b1Env * 0.65);

    // Внешний дымчатый шлейф искажения, плавно затухающий задолго до края квада (0 квадратных границ!)
    float quadFade = 1.0 - smoothstep(1.32, 2.08, dist2d);
    float smokeN = fbm3(vec3(rp * 2.4 - vec2(uTime * 0.12, 0.0), uTime * 0.18 + uSeed));
    float smoke = exp(-dist2d * 1.55) * (0.30 + 0.70 * smokeN) * quadFade;

    vec3 smokeCol = mix(uColA * 0.46, uColB * 0.74, smokeN);
    vec3 rimSeared = mix(uColB * 1.48, vec3(1.0, 0.86, 0.96), clamp(hotRim * 0.72, 0.0, 1.0));
    vec3 col = smokeCol * smoke * 0.88
      + mix(uColA, uColB, 0.62) * rimWide * 0.86
      + rimSeared * hotRim * 1.72
      + vec3(1.0, 0.90, 0.98) * bolts * 2.5;
    col = mix(col, abyssCol, abyss * 0.97);
    col += uAtmoCol * (uHighlight * (smoke * 0.55 + rimWide * 0.35));

    float alpha = clamp(max(abyss * 0.99, max(hotRim * 0.94, max(rimWide * 0.66, max(smoke * 0.64, bolts * 0.92)))), 0.0, 1.0) * (1.0 - smoothstep(1.88, 2.18, dist2d));
    if (alpha < 0.008) discard;
    outColor = vec4(aces(col), alpha);
    return;
  }

  // ── 18. Локальная мягкая дымка пустоты за массовым Кладбищем флотов (без пиксельных пятен) ──
  if (uKind == 18) {
    float r = dist2d;
    float fade = (1.0 - smoothstep(0.32, 1.48, r));
    if (fade < 0.004) discard;
    float n1 = fbm3(vec3(vLocal * 1.85, uTime * 0.025 + uSeed));
    float n2 = fbm3(vec3(vLocal * 3.4 - vec2(uTime * 0.02, 0.0), uSeed * 0.6));
    float mist = smoothstep(0.28, 0.84, n1 * 0.65 + n2 * 0.35) * fade * fade;
    vec3 col = mix(vec3(0.06, 0.09, 0.14), vec3(0.16, 0.14, 0.12), n2) * (0.48 + n1 * 0.52)
      + uAtmoCol * (uHighlight * fade * 0.24);
    float alpha = clamp(mist * 0.28 + uHighlight * fade * 0.12, 0.0, 0.36);
    if (alpha < 0.008) discard;
    outColor = vec4(aces(col), alpha);
    return;
  }
#endif

#ifdef BODY_PASS_FX
  discard;
#else
  float b = dot(ro, rd);
  float c = dot(ro, ro) - 1.0;
  float h = b * b - c;
  float tSphere = (h >= 0.0) ? (-b - sqrt(h)) : 1e5;
  // Острое аналитическое сглаживание края сферы (~1.5px без мыльного ореола)
  float sphereEdge = smoothstep(0.0, 0.014, h);
  bool plHit = false;
  vec3 plHitP = vec3(0.0);
  vec3 plN = vec3(0.0, 0.0, 1.0);
  float axTilt = 0.16 + fract(uSeed * 0.23) * 0.24;
  float bodySpin = uTime * (uKind == 10 ? 0.045 : 0.055) + uSeed;

  // Скульптурный неровный силуэт карликового планетоида (2-шаговая аналитическая деформация без тяжёлых циклов FXC!)
  if (uIsPlanetoid == 1 && uKind != 10) {
    float cB = dot(ro, ro) - 1.12 * 1.12;
    float hB = b * b - cB;
    h = -1.0;
    sphereEdge = 0.0;
    if (hB >= 0.0) {
      float tApprox = max(0.0, -b - sqrt(hB));
      vec3 p0 = ro + rd * tApprox;
      float r1 = planetoidRadius(rotY(rotX(normalize(p0), axTilt), bodySpin), seedVec);
      float h1 = b * b - (dot(ro, ro) - r1 * r1);
      if (h1 >= -0.08) {
        vec3 p1 = ro + rd * (-b - sqrt(max(0.0, h1)));
        float r2 = planetoidRadius(rotY(rotX(normalize(p1), axTilt), bodySpin), seedVec);
        h = b * b - (dot(ro, ro) - r2 * r2);
        if (h >= 0.0) {
          tSphere = -b - sqrt(h);
          plHitP = ro + rd * tSphere;
          float eps = 0.035;
          float rx = planetoidRadius(rotY(rotX(normalize(plHitP + vec3(eps, 0.0, 0.0)), axTilt), bodySpin), seedVec) - r2;
          float ry = planetoidRadius(rotY(rotX(normalize(plHitP + vec3(0.0, eps, 0.0)), axTilt), bodySpin), seedVec) - r2;
          plN = normalize(normalize(plHitP) - vec3(rx, ry, 0.0) * 6.5);
          plHit = true;
          sphereEdge = smoothstep(0.0, 0.022, h);
        }
      }
    }
  }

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
    if (uShattered == 1) {
      // Расколотый мир: тонкая дымчато-багровая кромка раскалённого пепла (реальные 3D-осколки рисуются из shattered-shards.glb!)
      vec3 shCol = mix(vec3(0.96, 0.26, 0.06), uAtmoCol, 0.14);
      float emberGlow = exp(-max(0.0, dist2d - limbR) * 8.2);
      haloCol = shCol * emberGlow * (0.38 + uHighlight * 0.26);
      haloA = clamp(emberGlow * 0.42, 0.0, 0.56);
    } else if (uIsPlanetoid == 1) {
      // Карликовый планетоид: почти без атмосферы, лишь тончайший селективный ореол при наведении
      float rimDust = exp(-max(0.0, dist2d - 0.72) * 9.5) * (0.06 + uHighlight * 0.34);
      haloCol = uAtmoCol * rimDust;
      haloA = clamp(rimDust * 0.65, 0.0, 0.50);
    } else {
      haloCol = uAtmoCol * atmGlow * 1.08;
      haloA = clamp(atmGlow * 0.72, 0.0, 0.76);
    }
  }

  vec3 sphereCol = vec3(0.0);
  if (h >= 0.0 && sphereEdge > 0.002) {
    vec3 hitP = (uIsPlanetoid == 1 && uKind != 10) ? plHitP : (ro + rd * tSphere);
    vec3 N = (uIsPlanetoid == 1 && uKind != 10) ? plN : normalize(hitP);
    vec3 V = -rd;
    vec3 P = rotY(rotX(normalize(hitP), axTilt), bodySpin);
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

      if (uIsPlanetoid == 1) {
        // Реголит карликового планетоида: сухой кратерированный камень/железная руда/иней, без плотной атмосферы
        float cr = voronoiCrater3(P * 3.05 + seedVec * 0.55);
        float crFloor = 1.0 - smoothstep(0.04, 0.28, cr);
        float crRim = exp(-pow((cr - 0.34) * 11.0, 2.0));
        float regolith = f0 * 0.58 + f1 * 0.42;
        surf = mix(uColA * 0.68, uColB * 1.05, smoothstep(0.22, 0.80, regolith));
        surf = mix(surf, uColA * 0.42, crFloor * 0.55);
        surf = mix(surf, mix(uColB * 1.28, vec3(0.76, 0.74, 0.70), 0.35), crRim * 0.60);
        bDiff = clamp(bDiff * (1.0 - crFloor * 0.42) + crRim * 0.24, 0.0, 1.35);
        specMask = 0.04;
        cloudAmt = 0.0;
      }

      if (uShattered == 1) {
        // Скульптурный тектонический раскол: тёмная обожжённая базальтовая кора + глубокие узкие каньоны с магмой только на дне
        float faultBig = ridged3(P * 3.4 + seedVec * 0.7);
        float faultFine = ridged3(P * 8.6 + seedVec * 1.3);
        float warpCoord = P.x * 0.76 + P.y * 0.65 + (f0 - 0.5) * 0.30 + (f1 - 0.5) * 0.10;
        float canyonDist = abs(warpCoord);
        float diagRim = 1.0 - smoothstep(0.05, 0.15, canyonDist);
        float diagCore = 1.0 - smoothstep(0.012, 0.068, canyonDist);
        float chasmShelf = max(smoothstep(0.62, 0.82, faultBig), diagRim * 0.94);
        float deepCrack = max(smoothstep(0.80, 0.93, faultBig), diagCore);
        float fineCrack = pow(max(1e-4, clamp(faultFine, 0.0, 1.0)), 6.2) * (0.45 + 0.55 * chasmShelf);
        // Затемняем обугленные базальтовые стены каньона для мощного 3D-контраста
        surf = mix(surf * 0.54, vec3(0.06, 0.045, 0.045), chasmShelf * 0.76);
        cloudAmt = 0.0;
        specMask = 0.05;
        vec3 deepMagma = mix(vec3(0.86, 0.15, 0.02), vec3(1.0, 0.58, 0.14), smoothstep(0.35, 0.92, deepCrack));
        vec3 hotCore = vec3(1.0, 0.86, 0.46) * pow(max(0.0, deepCrack), 3.0) * 0.95;
        emis += deepMagma * (deepCrack * 1.75 + fineCrack * 0.95) + hotCore;
        // Острый тектонический скол у лимба, откуда оторваны 3D-осколки shattered-shards.glb
        float rimBreak = max(smoothstep(0.82, 0.94, faultBig), smoothstep(0.45, 0.88, diagCore))
          * smoothstep(0.30, 0.74, 1.0 - ndv);
        sphereEdge *= (1.0 - rimBreak * 0.94);
      }

      vec3 starTint = mix(vec3(1.0), uStarCol, 0.34);
      float ambFill = (uIsPlanetoid == 1) ? 0.15 : 0.065;
      float diffGain = (uIsPlanetoid == 1) ? 1.32 : 1.15;
      vec3 lit = surf * (ambFill + bDiff * diffGain) * starTint + vec3(1.0, 0.96, 0.90) * spec * specMask * diff + emis;
      if (cloudAmt > 0.01) {
        vec3 Pc = rotY(P, uTime * 0.018);
        float cl = smoothstep(0.48, 0.80, fbm3(Pc * 4.5 + seedVec * 1.9));
        float clSh = smoothstep(0.50, 0.82, fbm3((Pc + vec3(0.025, 0.012, 0.0)) * 4.5 + seedVec * 1.9));
        lit *= (1.0 - clSh * cloudAmt * 0.30 * diff);
        lit = mix(lit, vec3(0.95, 0.97, 1.0) * (0.07 + diff * 1.05) * starTint, cl * cloudAmt);
      }
      float atmoMul = (uIsPlanetoid == 1) ? 0.16 : ((uShattered == 1) ? 0.42 : 1.0);
      vec3 rimCol = (uShattered == 1) ? vec3(0.92, 0.28, 0.08) : uAtmoCol;
      lit += rimCol * fres * (0.26 + diff * 0.84 + uHighlight * 0.30) * atmoMul;
      sphereCol = lit;
    }
  }

  vec3 col = haloCol;
  float a = haloA;
  if (ringBack.a > 0.005) { col = mix(col, ringBack.rgb, ringBack.a); a = max(a, ringBack.a); }
  if (sphereEdge > 0.005) { col = mix(col, sphereCol, sphereEdge); a = max(a, sphereEdge); }
  if (ringFront.a > 0.005) { col = mix(col, ringFront.rgb, ringFront.a); a = max(a, ringFront.a); }
  if (a < 0.008) discard;
  if (uWriteDepth > 0.5) {
    gl_FragDepth = (sphereEdge > 0.35) ? gl_FragCoord.z : 0.99999;
  }
  outColor = vec4(aces(col), clamp(a, 0.0, 1.0));
#endif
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

function finalizeSystem3DBatch(gl, specs) {
  // Параллельная пакетная компиляция и линковка всех 6 шейдеров системы (ANGLE / KHR_parallel_shader_compile)
  const pending = specs.map(([key, vsSrc, fsSrc, uniforms]) => {
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vsSrc);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fsSrc);
    gl.compileShader(fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    return { key, vs, fs, prog, uniforms };
  });
  const out = {};
  try {
    for (const it of pending) {
      if (!gl.getProgramParameter(it.prog, gl.LINK_STATUS)) {
        const log = (!gl.getShaderParameter(it.vs, gl.COMPILE_STATUS) && gl.getShaderInfoLog(it.vs))
          || (!gl.getShaderParameter(it.fs, gl.COMPILE_STATUS) && gl.getShaderInfoLog(it.fs))
          || gl.getProgramInfoLog(it.prog) || `system3d link error (${it.key})`;
        throw new Error(log);
      }
      gl.deleteShader(it.vs);
      gl.deleteShader(it.fs);
      it.vs = null;
      it.fs = null;
      const u = {};
      for (const k of it.uniforms) u[k] = gl.getUniformLocation(it.prog, k);
      out[it.key] = { prog: it.prog, u };
    }
    return out;
  } catch (err) {
    for (const it of pending) {
      if (it.vs) gl.deleteShader(it.vs);
      if (it.fs) gl.deleteShader(it.fs);
      if (it.prog) gl.deleteProgram(it.prog);
    }
    throw err;
  }
}

export function createSystem3DPrograms(gl) {
  const bodyUniforms = [
    "uViewProj", "uCamRight", "uCamUp", "uCenter", "uWorldRadius", "uQuadScale",
    "uTime", "uKind", "uVariant", "uHasRing", "uShattered", "uIsPulsar", "uIsPlanetoid", "uWriteDepth",
    "uSeed", "uHighlight",
    "uColA", "uColB", "uAtmoCol", "uLightDir", "uStarCol", "uNoise3D"
  ];
  const bodySphereFs = BODY_FS.replace("#version 300 es", "#version 300 es\n#define BODY_PASS_SPHERE 1");
  const bodyFxFs = BODY_FS.replace("#version 300 es", "#version 300 es\n#define BODY_PASS_FX 1");
  return finalizeSystem3DBatch(gl, [
    ["skyProg", FULLSCREEN_VS, SKY_FS, [
      "uCamEye", "uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY", "uTime", "uSeed",
      "uBgColor", "uMoodA", "uMoodB", "uStarPos", "uStarCol", "uStarIsBH", "uStarScale", "uHasStar", "uNoise2D"
    ]],
    ["beltProg", BELT_VS, BELT_FS, [
      "uViewProj", "uTime", "uDpr", "uCamEye", "uStarPos", "uStarIsBH", "uStarScale", "uStarCol",
      "uBinA", "uBinB", "uBinMode"
    ]],
    ["zoneProg", ZONE_VS, ZONE_FS, [
      "uViewProj", "uQuadCenter", "uQuadHalf", "uYOff",
      "uTime", "uZoneKind", "uShape", "uShapeA", "uRotRad", "uSeed",
      "uDensity", "uIntensity", "uHighlight", "uOpacity",
      "uColA", "uColB", "uRimCol", "uStarXZ", "uNoise2D"
    ]],
    ["binaryStreamProg", BINARY_STREAM_VS, BINARY_STREAM_FS, [
      "uViewProj", "uMidXZ", "uHalfExtent", "uYOff",
      "uStarAXZ", "uStarBXZ", "uRadA", "uRadB", "uColA", "uColB", "uTime", "uMode", "uNoise2D"
    ]],
    ["riftRibbonProg", RIFT_RIBBON_VS, RIFT_RIBBON_FS, [
      "uViewProj", "uTime", "uSeed", "uCamEye", "uArcLen", "uTier", "uHighlight",
      "uAbyssCol", "uEdgeCol", "uCoreCol", "uBoltCol", "uNoise2D"
    ]],
    ["bodyProg", BODY_VS, bodySphereFs, bodyUniforms],
    ["bodyFxProg", BODY_VS, bodyFxFs, bodyUniforms]
  ]);
}
