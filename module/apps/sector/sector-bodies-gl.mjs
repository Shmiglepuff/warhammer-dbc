// module/apps/sector/sector-bodies-gl.mjs
// 60 FPS WebGL2-рендерер крупных 3D небесных тел прямо на карте сектора:
// • Главные планеты систем (ульи с ночными огнями, кузницы с магмой, агримиры, ледяные, лавовые,
//   расколотые миры, газовые гиганты с наклонными 3D-кольцами и тенью планеты)
// • Крупные кипящие 3D-светила (жёлтые/голубые/красные гиганты с мягкой короной)
// • Релятивистские 3D чёрные дыры с наклонным аккреционным диском и фотонным кольцом
// Рисуется на камерно-ориентированных 3D-квадах прямо в HDR FBO (до Bloom) — 0 лишних пикселей и стабильные 60 FPS!

import { STAR_COLOR } from "./state-storage.mjs";
import { atlasSize } from "./atlas-geometry.mjs";
import { hashStr } from "./geometry.mjs";
import { resolveActiveEra, resolveEraNodeState, hexToRgb01 } from "./holo-visual.mjs";
import { resolvePlanet3DSpec } from "./planet-3d.mjs";
import { GlbMeshRenderer } from "./glb-mesh-gl.mjs";
import { resolveBodySectorModelId } from "./sector-models.mjs";
import { masked } from "./system-look.mjs";
import { resolveStarAppearance } from "../../constants/star-appearance.mjs";

const BODY_VS = `#version 300 es
precision highp float;

// Единичный квад [-1..1] в локальных координатах
layout(location = 0) in vec2 aCorner;

uniform mat4 uViewProj;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCenter;
uniform float uWorldRadius;
uniform float uQuadScale; // 2.45 для колец/короны, 1.55 для обычной планеты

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
uniform int uKind;        // 0..9 планеты, 10 звезда, 11 сингулярность
uniform int uVariant;     // подтип звезды/сингулярности (11: 0=ЧД, 1=БД, 2=КД; 10: 1=зелёная, 2=варп, 3=тёмная, 4=магнетар, 5=призма, 6=Вольф-Райе)
uniform int uStarStyle;   // 0 обычная звезда, 1 яркий гигант/ключевая, 2 пульсар/нейтронная с джетами
uniform int uHasRing;
uniform int uShattered;
uniform float uSeed;
uniform float uAlpha;
uniform float uHighlight;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uAtmoCol;
uniform vec3 uLightDir;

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

void main() {
  // Орто-перспективный луч в локальном пространстве сферы (радиус сферы = 1.0)
  vec3 ro = vec3(vLocal, 3.6);
  vec3 rd = normalize(vec3(vLocal * 0.08, -1.0));
  vec3 lightDir = normalize(length(uLightDir) > 0.01 ? uLightDir : vec3(0.66, 0.46, 0.59));
  vec3 seedVec = vec3(fract(uSeed * 0.013) * 19.0, fract(uSeed * 0.029) * 23.0, fract(uSeed * 0.047) * 17.0);
  float dist2d = length(vLocal);

  // ── 11. Сингулярности: 0 = Чёрная дыра, 1 = Белая дыра, 2 = Красная дыра (Гадекс) ──
  if (uKind == 11) {
    vec3 ringN = normalize(vec3(0.16, 0.91, 0.38));
    float denom = dot(rd, ringN);

    if (uVariant == 1) {
      // Белая дыра: ослепительное ядро, расходящиеся волны и исходящий диск
      float core = 1.0 - smoothstep(0.42, 0.56, dist2d);
      float burst = exp(-dist2d * 1.95) * 1.35;
      float w1 = exp(-pow((dist2d - (0.62 + fract(uTime * 0.30) * 1.35)) * 10.0, 2.0)) * 0.72;
      float w2 = exp(-pow((dist2d - (0.62 + fract(uTime * 0.30 + 0.5) * 1.35)) * 10.0, 2.0)) * 0.55;
      float rayAng = atan(vLocal.y, vLocal.x);
      float rays = pow(max(0.0, 0.5 + 0.5 * sin(rayAng * 8.0 + uTime * 0.6)), 4.0) * exp(-dist2d * 1.2) * 0.85;
      float ax = exp(-abs(vLocal.y) * 20.0) * exp(-abs(vLocal.x) * 1.15);
      float ay = exp(-abs(vLocal.x) * 20.0) * exp(-abs(vLocal.y) * 1.15);
      vec3 glow = mix(uAtmoCol, vec3(1.0, 0.98, 0.94), 0.36) * (burst + w1 + w2 + rays + (ax + ay) * 0.65);
      vec3 dCol = vec3(0.0);
      float dA = 0.0;
      if (abs(denom) > 0.002) {
        float tR = -dot(ro, ringN) / denom;
        if (tR > 0.0) {
          vec3 rp = ro + rd * tR;
          float rr = length(rp);
          if (rr > 0.54 && rr < 2.25) {
            float ang = atan(rp.z, rp.x) - uTime * 0.95 - (1.8 / (rr + 0.2));
            float band = fbm3(vec3(cos(ang) * rr * 2.4, sin(ang) * rr * 2.4, rr * 4.2 - uTime * 0.7));
            float env = smoothstep(0.54, 0.72, rr) * (1.0 - smoothstep(1.45, 2.25, rr));
            dCol = mix(uColB, uColA, smoothstep(0.25, 0.84, band)) * (1.2 + band * 0.7);
            dA = clamp(env * (0.35 + band * 0.45), 0.0, 0.88);
          }
        }
      }
      vec3 col = glow + dCol * dA;
      col = mix(col, vec3(1.0, 0.99, 0.95) * 1.7, core);
      float outA = clamp(max(core, max(dA, (burst + w1 + w2 + rays + ax + ay) * 0.72)), 0.0, 1.0) * uAlpha;
      if (outA < 0.008) discard;
      outColor = vec4(col, outA);
      return;
    }

    if (uVariant == 2) {
      // Красная дыра (Гадекс): багровый рваный разлом и алая спираль с искрами
      float wob = (ridged3(vec3(vLocal * 4.2, uTime * 0.38 + uSeed)) - 0.5) * 0.11;
      float dTear = dist2d + wob;
      float bhMask = 1.0 - smoothstep(0.42, 0.50, dTear);
      float pd = (dTear - 0.50) * 14.0;
      float riftRim = exp(-(pd * pd)) * 2.6 + exp(-max(0.0, dTear - 0.48) * 2.5) * 0.65;
      vec3 dCol = vec3(0.0);
      float dA = 0.0;
      float frontW = 0.0;
      if (abs(denom) > 0.002) {
        float tR = -dot(ro, ringN) / denom;
        if (tR > 0.0) {
          vec3 rp = ro + rd * tR;
          float rr = length(rp);
          if (rr > 0.52 && rr < 2.40) {
            float ang = atan(rp.z, rp.x) - uTime * 0.88 + (2.8 / (rr + 0.16));
            float band = ridged3(vec3(cos(ang) * rr * 2.5, sin(ang) * rr * 2.5, rr * 4.6 - uTime * 0.55));
            float env = smoothstep(0.52, 0.70, rr) * (1.0 - smoothstep(1.52, 2.40, rr));
            vec3 riftHot = mix(uColA, vec3(1.0, 0.94, 0.86), 0.36);
            dCol = mix(uColB, uColA, smoothstep(0.22, 0.82, band)) * (1.4 + band * 0.8)
              + riftHot * smoothstep(0.76, 0.96, band) * 0.85;
            dA = clamp(env * (0.44 + band * 0.48), 0.0, 0.96);
            frontW = smoothstep(-0.14, 0.14, rp.z);
          }
        }
      }
      float visDiskA = dA * (1.0 - bhMask * (1.0 - frontW));
      float veins = pow(max(1e-4, ridged3(vec3(vLocal * 6.5, uTime * 0.45 + uSeed))), 4.0) * bhMask;
      vec3 coreCol = uColB * 0.06 + uColA * veins * 1.1;
      vec3 premul = coreCol * bhMask * (1.0 - visDiskA) + dCol * visDiskA;
      premul += mix(uColA, mix(uAtmoCol, vec3(1.0, 0.92, 0.84), 0.35), 0.40) * riftRim * (1.0 - 0.3 * visDiskA);
      float outA = clamp(max(visDiskA + bhMask * (1.0 - visDiskA), riftRim * 0.62), 0.0, 1.0);
      vec3 finalCol = premul / max(outA, 0.02);
      outA *= uAlpha;
      if (outA < 0.008) discard;
      outColor = vec4(finalCol, outA);
      return;
    }

    float bhMask = 1.0 - smoothstep(0.42, 0.48, dist2d);
    float pd = (dist2d - 0.485) * 18.0;
    float photon = exp(-(pd * pd)) * 2.45;
    float halo = exp(-max(0.0, dist2d - 0.47) * 3.0) * 0.54;
    // Выразительные гравитационные дуги Эйнштейна (верх + низ горизонта событий)
    float lensR = abs(dist2d - 0.64);
    float lensVert = smoothstep(0.10, 0.66, abs(vLocal.y) / max(0.01, dist2d));
    float lensFil = 0.68 + 0.32 * fbm3(vec3(vLocal * 4.0, uTime * 0.32 + uSeed));
    float lensArc = exp(-lensR * lensR * 52.0) * lensVert * lensFil * 1.38;
    vec3 rimTint = mix(uColA, vec3(0.92, 0.88, 1.0), 0.56);

    vec3 dCol = vec3(0.0);
    float dA = 0.0;
    float frontW = 0.0;
    if (abs(denom) > 0.002) {
      float tR = -dot(ro, ringN) / denom;
      if (tR > 0.0) {
        vec3 rp = ro + rd * tR;
        float rr = length(rp);
        if (rr > 0.52 && rr < 2.35) {
          float ang = atan(rp.z, rp.x) + uTime * 0.78 + (2.6 / (rr + 0.18));
          float band = fbm3(vec3(cos(ang) * rr * 2.4, sin(ang) * rr * 2.4, rr * 4.4));
          float streaks = smoothstep(0.28, 0.86, sin(rr * 22.0 - uTime * 1.8 + band * 5.0) * 0.5 + 0.5);
          float env = smoothstep(0.52, 0.70, rr) * (1.0 - smoothstep(1.50, 2.35, rr));
          float innerHot = exp(-max(0.0, rr - 0.52) * 3.6);
          float doppler = 0.70 + 0.52 * clamp(rp.x / max(rr, 0.1), -1.0, 1.0);
          vec3 diskBase = mix(uColB, uColA, clamp(band * 0.75 + streaks * 0.45, 0.0, 1.0));
          dCol = mix(diskBase, vec3(0.96, 0.92, 1.0), innerHot * 0.72) * doppler * (1.30 + streaks * 0.62);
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
    outA *= uAlpha;
    if (outA < 0.008) discard;
    outColor = vec4(finalCol, outA);
    return;
  }

  // Пересечение луча со сферой радиуса 1.0 (аналитическое сглаживание по h — 0 тёмного ободка!)
  float b = dot(ro, rd);
  float c = dot(ro, ro) - 1.0;
  float h = b * b - c;
  float tSphere = (h >= 0.0) ? (-b - sqrt(h)) : 1e5;
  float sphereEdge = smoothstep(0.0, 0.014, h);

  // Кольца планет (задняя и передняя половины + тень сферы на кольце)
  vec4 ringBack = vec4(0.0);
  vec4 ringFront = vec4(0.0);
  if (uHasRing == 1) {
    float tiltA = 0.30 + fract(uSeed * 0.17) * 0.24;
    vec3 ringN = normalize(vec3(0.24 * (fract(uSeed * 0.31) - 0.5), cos(tiltA), sin(tiltA)));
    float denom = dot(rd, ringN);
    if (abs(denom) > 0.002) {
      float tR = -dot(ro, ringN) / denom;
      if (tR > 0.0) {
        vec3 rp = ro + rd * tR;
        float rr = length(rp);
        if (rr > 1.24 && rr < 2.15) {
          float bands = sin(rr * 34.0 + uSeed) * 0.5 + 0.5;
          float fine = fbm3(vec3(rr * 9.0, atan(rp.z, rp.x) * 0.6, uSeed * 0.1));
          float env = smoothstep(1.24, 1.38, rr) * (1.0 - smoothstep(1.88, 2.15, rr));
          float cassini = 1.0 - (1.0 - smoothstep(0.015, 0.065, abs(rr - 1.68))) * 0.72;
          float bSh = dot(rp, lightDir);
          float cSh = dot(rp, rp) - 1.0;
          float inSh = (bSh < 0.0 && (bSh * bSh - cSh) > 0.0) ? 0.18 : 1.0;
          vec3 rCol = mix(uColB * 0.78, uAtmoCol * 1.18, bands * 0.55 + fine * 0.45) * (0.42 + 0.78 * inSh);
          float rA = clamp(env * cassini * (0.42 + bands * 0.34 + fine * 0.22), 0.0, 0.88);
          if (tR < tSphere) ringFront = vec4(rCol, rA);
          else ringBack = vec4(rCol, rA);
        }
      }
    }
  }

  // Внешнее свечение короны (звезда) или атмосферного ореола (планета) — точный стык с касательной сферы (0.776)
  vec3 haloCol = vec3(0.0);
  float haloA = 0.0;
  float limbR = 0.77;
  if (uKind == 10) {
    float corona = exp(-max(0.0, dist2d - limbR) * 4.2) * 0.42 + exp(-max(0.0, dist2d - limbR) * 9.5) * 0.44;
    float rays = 0.86 + 0.14 * fbm3(vec3(vLocal * 2.6, uTime * 0.22));
    // Острые анаморфные дифракционные лучики спектрального светила
    float ax = exp(-abs(vLocal.y) * 24.0) * exp(-abs(vLocal.x) * 1.45);
    float ay = exp(-abs(vLocal.x) * 24.0) * exp(-abs(vLocal.y) * 1.45);
    float spikeGain = (uStarStyle == 1) ? 0.54 : 0.34;
    float flare = (ax + ay) * (spikeGain + uHighlight * 0.32);
    if (uStarStyle == 1) {
      float dx1 = exp(-abs(vLocal.x - vLocal.y) * 22.0) * exp(-dist2d * 1.65);
      float dx2 = exp(-abs(vLocal.x + vLocal.y) * 22.0) * exp(-dist2d * 1.65);
      flare += (dx1 + dx2) * 0.24;
    } else if (uStarStyle == 2) {
      float jetAng = uSeed * 0.37 + uTime * 0.55;
      float jc = cos(jetAng), js = sin(jetAng);
      vec2 jp = vec2(vLocal.x * jc - vLocal.y * js, vLocal.x * js + vLocal.y * jc);
      float beam = exp(-abs(jp.x) * 15.0) * smoothstep(0.32, 0.92, abs(jp.y)) * exp(-abs(jp.y) * 0.85);
      float pulseRing = exp(-abs(dist2d - (1.05 + fract(uTime * 0.45 + uSeed * 0.1) * 1.15)) * 14.0) * 0.34;
      flare += beam * (0.86 + 0.30 * sin(uTime * 5.2 + uSeed)) + pulseRing;
    }
    vec3 corTint = mix(uAtmoCol, vec3(1.0, 0.98, 0.94), 0.18);
    if (uVariant == 3) {
      float eclRing = exp(-pow((dist2d - limbR - 0.04) * 18.0, 2.0)) * 1.45;
      corona = eclRing + corona * 0.45;
      flare *= 0.45;
    } else if (uVariant == 5) {
      float ph = atan(vLocal.y, vLocal.x) * 2.0 + dist2d * 3.0 - uTime * 0.9;
      corTint = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
    } else if (uVariant == 6) {
      float shell = exp(-pow((dist2d - 1.32) * 8.0, 2.0)) * 0.58;
      corona += shell;
    }
    haloCol = corTint * (corona * rays + flare);
    haloA = clamp((corona * 0.64 + flare * 0.82), 0.0, 0.92);
  } else {
    float atmGlow = exp(-max(0.0, dist2d - limbR) * 7.2) * (0.34 + uHighlight * 0.24);
    haloCol = uAtmoCol * atmGlow * 1.06;
    haloA = clamp(atmGlow * 0.70, 0.0, 0.74);
  }

  vec3 sphereCol = vec3(0.0);
  if (h >= 0.0 && sphereEdge > 0.002) {
    vec3 hitP = ro + rd * tSphere;
    vec3 N = normalize(hitP);
    vec3 V = -rd;
    vec3 P = rotY(rotX(N, 0.22), uTime * (uKind == 10 ? 0.10 : 0.16) + uSeed);
    float ndl = dot(N, lightDir);
    float diff = smoothstep(-0.16, 0.92, ndl);
    float night = 1.0 - smoothstep(-0.24, 0.16, ndl);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(max(1e-4, 1.0 - ndv), 2.8);

    if (uKind == 10) {
      // 3D спектральная звезда + экзотические подтипы (uVariant)
      float gran = fbm3(P * 5.4 + seedVec + vec3(uTime * 0.22, -uTime * 0.15, 0.0));
      float flareN = ridged3(P * 3.6 - vec3(uTime * 0.18));
      float limb = pow(max(1e-4, ndv), 0.56);
      float coreHot = pow(max(1e-4, ndv), 2.4);
      if (uVariant == 3) {
        float cracks = pow(max(1e-4, ridged3(P * 5.2 + seedVec)), 4.0);
        sphereCol = vec3(0.025, 0.028, 0.048) + uColA * cracks * 1.65 + uAtmoCol * pow(max(1e-4, 1.0 - ndv), 2.4) * 1.55;
      } else if (uVariant == 5) {
        float ph = (P.x * 2.4 + P.y * 3.0 + gran * 2.6) - uTime * 0.7;
        vec3 spCol = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
        vec3 sc = mix(spCol, vec3(1.0, 0.99, 0.96), clamp(coreHot * 0.48, 0.0, 0.80));
        sphereCol = sc * (0.64 + 0.90 * limb) + spCol * fres * 0.92;
      } else {
        vec3 sc = mix(uColB, uColA, clamp(gran * 0.78 + flareN * 0.36, 0.0, 1.0));
        vec3 hotTint = mix(uColA, vec3(1.0, 0.99, 0.96), 0.72);
        sc = mix(sc, hotTint, clamp(coreHot * 0.56 + smoothstep(0.72, 0.98, gran + flareN * 0.26) * 0.28, 0.0, 0.85));
        sphereCol = sc * (0.58 + 0.96 * limb) + uAtmoCol * fres * 0.68;
      }
    } else if (uKind == 6) {
      // Газовый гигант: пропускаем 3 лишних FBM до ветвления (экономия ~64–120 hash31 на пиксель)
      float turb = fbm3(P * 4.2 + seedVec + vec3(uTime * 0.05, 0.0, 0.0));
      float lat = 0.5 + 0.5 * sin((P.y * 8.2 + turb * 2.2) * 1.6);
      vec3 surf = mix(uColA, uColB, smoothstep(0.18, 0.86, lat));
      vec3 H = normalize(lightDir + V);
      float spec = pow(max(1e-4, clamp(dot(N, H), 0.0, 1.0)), 24.0);
      vec3 lit = surf * (0.08 + diff * 1.14) + vec3(1.0, 0.96, 0.90) * spec * 0.08 * diff;
      lit += uAtmoCol * fres * (0.28 + diff * 0.82 + uHighlight * 0.25);
      sphereCol = lit;
    } else {
      float f0 = fbm3(P * 3.2 + seedVec);
      float f1 = fbm3(P * 8.4 + seedVec * 1.3);
      float ridge = ridged3(P * 4.5 + seedVec * 0.8);
      vec3 H = normalize(lightDir + V);
      float spec = pow(max(1e-4, clamp(dot(N, H), 0.0, 1.0)), 24.0);
      vec3 surf = uColA;
      vec3 emis = vec3(0.0);
      float specMask = 0.08;
      float cloudAmt = 0.0;

      if (uKind == 1) {
        // Мир-улей / Столица: пепельные континенты + концентрированные шпили-агломерации на ночной стороне
        surf = mix(uColA * 0.62, uColB * 1.02, smoothstep(0.32, 0.72, f0 * 0.70 + f1 * 0.30));
        float metro = smoothstep(0.52, 0.78, f0);
        float spires = smoothstep(0.60, 0.86, f1) * metro;
        float web = pow(max(1e-4, clamp(ridged3(P * 10.6 + seedVec), 0.0, 1.0)), 4.6) * metro;
        vec3 cityCol = mix(vec3(1.0, 0.76, 0.36), uAtmoCol * 1.18, 0.48);
        emis = cityCol * (spires * 1.35 + web * 1.05) * (night * 1.15 + 0.16);
        cloudAmt = 0.22;
      } else if (uKind == 2) {
        // Мир-кузница: ржавые каньоны + пылающие жерла кузниц
        surf = mix(uColA * 0.78, uColB * 1.14, smoothstep(0.28, 0.76, f0 * 0.7 + ridge * 0.3));
        float vents = pow(max(1e-4, clamp(ridged3(P * 9.5 + seedVec), 0.0, 1.0)), 4.4);
        emis = vec3(1.0, 0.44, 0.14) * vents * (night * 1.25 + 0.36);
        cloudAmt = 0.12;
      } else if (uKind == 3) {
        // Ледяной мир
        surf = mix(uColA * 0.82, uColB * 1.20, smoothstep(0.30, 0.74, f0));
        specMask = 0.38;
        cloudAmt = 0.22;
      } else if (uKind == 4) {
        // Вулканический / Мир смерти
        surf = mix(uColA * 0.50, uColB * 0.80, smoothstep(0.30, 0.72, f0));
        float lava = pow(max(1e-4, clamp(ridged3(P * 6.5 + seedVec + vec3(uTime * 0.02)), 0.0, 1.0)), 3.2);
        emis = vec3(1.0, 0.36, 0.10) * lava * 1.85;
      } else if (uKind == 5) {
        // Пустынный
        float dune = fbm3(vec3(P.x * 5.0, P.y * 9.0, P.z * 5.0) + seedVec);
        surf = mix(uColA * 0.84, uColB * 1.16, smoothstep(0.28, 0.78, dune * 0.65 + f0 * 0.35));
      } else if (uKind == 6) {
        // Газовый гигант: широтные вихри
        float turb = fbm3(P * 4.2 + seedVec + vec3(uTime * 0.05, 0.0, 0.0));
        float lat = 0.5 + 0.5 * sin((P.y * 8.2 + turb * 2.2) * 1.6);
        surf = mix(uColA, uColB, smoothstep(0.18, 0.86, lat));
      } else if (uKind == 7 || uKind == 0) {
        // Живой океанический / Агримир: океаны, зелёные континенты, полярные шапки и облака
        float sea = (uKind == 7) ? 0.60 : 0.46;
        float land = smoothstep(sea - 0.04, sea + 0.05, f0 * 0.75 + f1 * 0.25);
        float polar = smoothstep(0.74, 0.90, abs(P.y) + (f0 - 0.5) * 0.14);
        surf = mix(uColA * 0.95, uColB * 1.18, land);
        surf = mix(surf, vec3(0.90, 0.94, 0.98), polar * 0.82);
        specMask = mix(0.45, 0.06, land);
        cloudAmt = 0.36;
      } else if (uKind == 8) {
        // Крепость / Святыня
        surf = mix(uColA * 0.80, uColB * 1.12, smoothstep(0.28, 0.74, f0 * 0.65 + ridge * 0.35));
        emis = uAtmoCol * pow(max(1e-4, clamp(f1, 0.0, 1.0)), 4.4) * (night * 0.85 + 0.20);
        cloudAmt = 0.18;
      } else {
        // Каменный / Базальтовый мир
        surf = mix(uColA * 0.75, uColB * 1.10, smoothstep(0.25, 0.80, f0 * 0.6 + ridge * 0.4));
      }

      if (uShattered == 1) {
        float crack = pow(max(1e-4, clamp(ridged3(P * 5.0 + seedVec * 0.7), 0.0, 1.0)), 4.4);
        surf *= 0.66;
        emis += vec3(1.0, 0.28, 0.16) * crack * 2.5;
      }

      vec3 lit = surf * (0.08 + diff * 1.14) + vec3(1.0, 0.96, 0.90) * spec * specMask * diff + emis;
      if (cloudAmt > 0.01) {
        vec3 Pc = rotY(P, uTime * 0.04);
        float cl = smoothstep(0.48, 0.80, fbm3(Pc * 4.4 + seedVec * 1.9));
        lit = mix(lit, vec3(0.95, 0.97, 1.0) * (0.08 + diff * 1.04), cl * cloudAmt);
      }
      lit += uAtmoCol * fres * (0.28 + diff * 0.82 + uHighlight * 0.25);
      sphereCol = lit;
    }
  }

  // Композитинг слоёв: ореол -> задняя половина кольца -> 3D-сфера -> передняя половина кольца
  vec3 col = haloCol;
  float a = haloA;
  if (ringBack.a > 0.005) {
    col = mix(col, ringBack.rgb, ringBack.a);
    a = max(a, ringBack.a);
  }
  if (sphereEdge > 0.005) {
    col = mix(col, sphereCol, sphereEdge);
    a = max(a, sphereEdge);
  }
  if (ringFront.a > 0.005) {
    col = mix(col, ringFront.rgb, ringFront.a);
    a = max(a, ringFront.a);
  }

  float finalA = clamp(a * uAlpha, 0.0, 1.0);
  if (finalA < 0.008) discard;
  outColor = vec4(col, finalA);
}
`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || "sector body shader compile error";
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

export function link(gl, vsSrc, fsSrc, uniformNames) {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || "sector body program link error";
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  const u = {};
  for (const k of uniformNames) u[k] = gl.getUniformLocation(prog, k);
  return { prog, u };
}

const _projTmp = { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
const DEFAULT_LIGHT_VIEW = new Float32Array([0.66, 0.46, 0.59]);

const ORBITER_TYPES = new Set(["planet", "gasGiant", "station", "derelict", "warpGate"]);
const MAIN_WORLD_CLASSES = new Set(["hive", "forge", "shrine", "cardinal", "fortress", "agri", "ocean", "plague", "penal", "tomb"]);
const ZONE_ORDER_RANK = { innerCauldron: 0, primaryBiosphere: 1, outerReaches: 2 };

export const SECTOR_ORRERY_HIDE_DIST = 680;
export const SECTOR_ORRERY_FULL_DIST = 420;

export function sectorOrreryFade(dist) {
  if (!Number.isFinite(dist) || dist >= SECTOR_ORRERY_HIDE_DIST) return 0;
  if (dist <= SECTOR_ORRERY_FULL_DIST) return 1;
  const t = (SECTOR_ORRERY_HIDE_DIST - dist) / (SECTOR_ORRERY_HIDE_DIST - SECTOR_ORRERY_FULL_DIST);
  return t * t * (3 - 2 * t);
}

function _systemOrbitBasis(seedHash) {
  const tx = (((seedHash % 17) - 8) / 8) * 0.24;
  const tz = ((((seedHash >> 5) % 17) - 8) / 8) * 0.20;
  const cx = Math.cos(tx), sx = Math.sin(tx);
  const cz = Math.cos(tz), sz = Math.sin(tz);
  // Базис плоскости орбиты (rotX(tx) * rotZ(tz) * (1,0,0) и (0,0,1))
  const ux = cz, uy = cx * sz, uz = sx * sz;
  const vx = 0, vy = -sx, vz = cx;
  return [ux, uy, uz, vx, vy, vz];
}

export function sectorOrbiterOrbitState(sysHash, orbIdx, rOrb, timeSec) {
  const dirSign = (sysHash & 1) ? 1 : -1;
  const omega = dirSign * (0.58 / Math.pow(Math.max(12.0, rOrb) / 25.0, 0.90));
  const phase = ((orbIdx * 2.39996 + (sysHash % 360) * 0.01745) % (Math.PI * 2));
  return { dirSign, omega, ang: phase + timeSec * omega };
}

/**
 * Собирает звезды, пояс астероидов и до 5 видимых прямых орбитальных тел (планеты, гиганты, станции, скитальцы)
 * для отображения миниатюрной 3D звёздной системы на карте сектора. Строго скрывает неразведанные сигналы от игроков.
 */
export function collectSectorSystemOrbiters(s, { isGM = false } = {}) {
  const rawItems = s?.actor?.items?.contents
    || (Array.isArray(s?.actor?.items) ? s.actor.items : null)
    || (Array.isArray(s?.actorData?.items) ? s.actorData.items : []);

  const starItems = rawItems.filter(i => i?.type === "celestialBody" && i.system?.bodyType === "star");
  const makeStarRec = (id, name, cls, extra = {}) => {
    const app = resolveStarAppearance({
      starClass: cls,
      starColorPreset: extra.starColorPreset || "",
      starCustomColor: extra.starCustomColor || "",
      starSize: extra.starSize || 0
    });
    return {
      id,
      name,
      starClass: cls,
      starColorPreset: app.starColorPreset,
      starCustomColor: app.starCustomColor,
      starSize: app.starSize,
      starSectorScale: app.sectorScale,
      colHex: app.hasCustomColor ? app.hex : (STAR_COLOR[cls] || STAR_COLOR.yellowDwarf),
      spec: resolvePlanet3DSpec({
        id, name, bodyType: "star", starClass: cls,
        starColorPreset: app.starColorPreset, starCustomColor: app.starCustomColor, starSize: app.starSize
      }, { asStar: true }),
      lostSpec: resolvePlanet3DSpec({ id, name, bodyType: "star", starClass: "redDwarf" }, { asStar: true })
    };
  };
  const stars = starItems.map((st, idx) => makeStarRec(
    st.id || st._id || `${s?.id || "sys"}-star-${idx}`,
    st.name || s?.name || "Звезда",
    st.system?.starClass || s?.starClass || "yellowDwarf",
    {
      starColorPreset: st.system?.starColorPreset || "",
      starCustomColor: st.system?.starCustomColor || "",
      starSize: st.system?.starSize || 0
    }
  ));
  if (!stars.length) {
    const fallbackClasses = Array.isArray(s?.starClasses) && s.starClasses.length
      ? s.starClasses
      : [s?.starClass || "yellowDwarf"];
    const nStars = Math.max(1, Math.min(2, Number(s?.nStars) || fallbackClasses.length));
    for (let i = 0; i < nStars; i++) {
      const cls = fallbackClasses[i] || fallbackClasses[0] || "yellowDwarf";
      const meta = Array.isArray(s?.starsMeta) ? s.starsMeta[i] : null;
      stars.push(makeStarRec(`${s?.id || "sys"}-star-${i}`, s?.name || "Звезда", cls, {
        starColorPreset: meta?.starColorPreset ?? (i === 0 ? s?.starColorPreset : ""),
        starCustomColor: meta?.starCustomColor ?? (i === 0 ? s?.starCustomColor : ""),
        starSize: meta?.starSize ?? (i === 0 ? s?.starSize : 0)
      }));
    }
  }

  const starIds = new Set(starItems.map(st => st.id || st._id).filter(Boolean));
  const hasBelt = rawItems.some(i => i?.type === "celestialBody" && i.system?.bodyType === "asteroidBelt");

  const childrenByParent = new Map();
  const directRaw = [];
  for (let idx = 0; idx < rawItems.length; idx++) {
    const b = rawItems[idx];
    if (!b || b.type !== "celestialBody") continue;
    const bt = b.system?.bodyType;
    if (bt === "star" || bt === "asteroidBelt") continue;
    if (masked(b, isGM)) continue;
    const pid = b.system?.parentId || "";
    if (!pid || starIds.has(pid)) {
      if (ORBITER_TYPES.has(bt)) directRaw.push({ b, idx });
    } else if (bt === "moon" || bt === "station" || bt === "planet") {
      if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
      childrenByParent.get(pid).push(b);
    }
  }

  directRaw.sort((a, b) => {
    const za = ZONE_ORDER_RANK[a.b.system?.zone] ?? 1;
    const zb = ZONE_ORDER_RANK[b.b.system?.zone] ?? 1;
    if (za !== zb) return za - zb;
    const oa = Number.isFinite(Number(a.b.system?.orbitOrder)) ? Number(a.b.system.orbitOrder) : 999;
    const ob = Number.isFinite(Number(b.b.system?.orbitOrder)) ? Number(b.b.system.orbitOrder) : 999;
    if (oa !== ob) return oa - ob;
    return a.idx - b.idx;
  });

  let picked = directRaw.map(x => x.b);
  const mainBody = picked.find(b => b.system?.worldClass && MAIN_WORLD_CLASSES.has(b.system.worldClass))
    || picked.find(b => b.system?.bodyType === "planet")
    || picked[0]
    || null;
  if (picked.length > 5) {
    const top5 = picked.slice(0, 5);
    if (mainBody && !top5.includes(mainBody)) top5[4] = mainBody;
    picked = top5;
  }

  const usedModels = new Set();
  const orbiters = picked.map((b, k) => {
    const bid = b.id || b._id || `${s?.id || "sys"}-b${k}`;
    const bt = b.system?.bodyType || "planet";
    const isMain = b === mainBody;
    let modelId = resolveBodySectorModelId(b);
    if (modelId && usedModels.has(modelId) && !isMain) {
      const altPool = bt === "station"
        ? ["dock-void", "bastion-defense", "fortress-naval", "buoy-border", "outpost-asteroid", "citadel-navigator"]
        : bt === "derelict"
          ? ["cruiser-wreck", "dock-void", "buoy-border"]
          : bt === "gasGiant"
            ? ["gasgiant-ringed", "world-ice", "world-plague"]
            : ["world-desert", "world-ice", "world-ocean", "world-penal", "world-agri", "world-tomb", "world-fortress"];
      const alt = altPool.find(cand => !usedModels.has(cand));
      if (alt) modelId = alt;
    }
    if (modelId) usedModels.add(modelId);
    const planetSpec = resolvePlanet3DSpec({
      id: bid,
      name: b.name || s?.name,
      bodyType: bt,
      worldClass: b.system?.worldClass,
      worldEnv: b.system?.worldEnv,
      climate: b.system?.climate,
      description: b.system?.description,
      orbitalFeatures: b.system?.orbitalFeatures,
      role: isMain ? s?.role : ""
    });
    const childList = childrenByParent.get(bid) || [];
    const c0 = childList[0];
    const moonChild = c0 ? {
      id: c0.id || c0._id || `${bid}-m0`,
      name: c0.name || "Спутник",
      bodyType: c0.system?.bodyType || "moon",
      modelId: resolveBodySectorModelId(c0),
      planetSpec: resolvePlanet3DSpec({
        id: c0.id || c0._id || `${bid}-m0`,
        name: c0.name || "Спутник",
        bodyType: c0.system?.bodyType || "moon",
        worldClass: c0.system?.worldClass,
        climate: c0.system?.climate
      })
    } : null;
    return {
      id: bid,
      name: b.name || "",
      body: b,
      bodyType: bt,
      worldClass: b.system?.worldClass || "",
      modelId,
      isMain,
      planetSpec,
      moonChild
    };
  });

  // Процедурные планеты и станции для пустых или только что созданных систем на карте
  if (!orbiters.length) {
    const h = hashStr(s?.id || s?.name || "sys");
    const roleMap = {
      hive: "hive", forge: "forge", shrine: "shrine", agri: "agri",
      fortress: "fortress", capital: "hive", pirate: "penal", chaos: "plague"
    };
    const rolePlanetModel = {
      hive: "world-hive", forge: "world-forge", shrine: "world-shrine", agri: "world-agri",
      fortress: "world-fortress", capital: "world-hive", pirate: "world-penal", chaos: "world-plague",
      beacon: "world-ocean", shipyard: "world-forge"
    };
    const roleStationModel = {
      hive: "dock-void", forge: "dock-void", shrine: "citadel-navigator", agri: "dock-void",
      fortress: "fortress-naval", capital: "fortress-naval", pirate: "outpost-asteroid",
      chaos: "outpost-asteroid", beacon: "citadel-navigator", shipyard: "dock-void"
    };
    const planetPool = ["world-desert", "world-ice", "world-ocean", "world-penal", "world-tomb", "world-agri"];
    const stationPool = ["dock-void", "bastion-defense", "fortress-naval", "buoy-border", "outpost-asteroid"];
    const m0 = rolePlanetModel[s?.role] || planetPool[h % planetPool.length];
    const m1 = (h & 1) ? "gasgiant-ringed" : planetPool.find(c => c !== m0) || "world-ice";
    const m2 = roleStationModel[s?.role] && roleStationModel[s?.role] !== m0 && roleStationModel[s?.role] !== m1
      ? roleStationModel[s?.role]
      : stationPool[(h >> 3) % stationPool.length];
    const synDefs = [
      { bt: "planet", wc: roleMap[s?.role] || "", isMain: true, label: `${s?.name || "Мир"} I`, modelId: m0, desc: "" },
      { bt: (h & 1) ? "gasGiant" : "planet", wc: "", isMain: false, label: `${s?.name || "Мир"} II`, modelId: m1, desc: (h & 1) ? "кольца" : "" },
      { bt: "station", wc: "", isMain: false, label: `Аванпост «${s?.name || "Рубеж"}»`, modelId: m2, desc: "орбитальная станция" }
    ];
    for (let k = 0; k < synDefs.length; k++) {
      const sd = synDefs[k];
      const pid = `${s?.id || "sys"}-syn-${k}`;
      orbiters.push({
        id: pid,
        name: sd.label,
        body: null,
        bodyType: sd.bt,
        worldClass: sd.wc,
        modelId: sd.modelId,
        isMain: sd.isMain,
        planetSpec: resolvePlanet3DSpec({
          id: pid,
          name: sd.label,
          bodyType: sd.bt,
          worldClass: sd.wc,
          role: sd.isMain ? (s?.role || "") : "",
          description: sd.desc
        }),
        moonChild: null
      });
    }
  }

  return { stars, orbiters, hasBelt };
}

/** Возвращает 3D-визуал главного светила системы (звезда или чёрная дыра) для отдалённого обзора сектора. */
export function resolveSectorStarSpec(s, { lost = false } = {}) {
  const actorStar = s.actor?.items && typeof s.actor.items.find === "function"
    ? s.actor.items.find(i => i?.type === "celestialBody" && i.system?.bodyType === "star")
    : null;
  const starCls = actorStar?.system?.starClass || s.starClass || "yellowDwarf";
  const starColorPreset = actorStar?.system?.starColorPreset ?? s.starColorPreset ?? "";
  const starCustomColor = actorStar?.system?.starCustomColor ?? s.starCustomColor ?? "";
  const starSize = actorStar?.system?.starSize ?? s.starSize ?? 0;
  if (starCls === "blackHole" || starCls === "whiteHole" || starCls === "redHole") {
    return resolvePlanet3DSpec({
      id: actorStar?.id || s.id, name: actorStar?.name || s.name, bodyType: "star",
      starClass: starCls, starColorPreset, starCustomColor, starSize
    }, { asStar: true, lost: false });
  }
  const spec = resolvePlanet3DSpec({
    id: actorStar?.id || s.id,
    name: actorStar?.name || s.name,
    bodyType: "star",
    starClass: lost ? "redDwarf" : starCls,
    starColorPreset: lost ? "" : starColorPreset,
    starCustomColor: lost ? "" : starCustomColor,
    starSize
  }, { asStar: true, lost: false });
  if (lost) {
    return { ...spec, colA: [0.82, 0.30, 0.18], colB: [0.42, 0.08, 0.06], atmo: [0.76, 0.24, 0.16] };
  }
  return spec;
}

/** Определяет выразительный 3D-визуал небесного тела системы на карте сектора (главная планета при приближении, газовый гигант с кольцами, звезда или чёрная дыра). */
export function resolveSectorBodySpec(s, { lost = false } = {}) {
  const actorStar = s.actor?.items && typeof s.actor.items.find === "function"
    ? s.actor.items.find(i => i?.type === "celestialBody" && i.system?.bodyType === "star")
    : null;
  const starCls = actorStar?.system?.starClass || s.starClass || "yellowDwarf";
  const starCustom = {
    starColorPreset: actorStar?.system?.starColorPreset ?? s.starColorPreset ?? "",
    starCustomColor: actorStar?.system?.starCustomColor ?? s.starCustomColor ?? "",
    starSize: actorStar?.system?.starSize ?? s.starSize ?? 0
  };
  if (starCls === "blackHole" || starCls === "whiteHole" || starCls === "redHole") {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true, lost: false });
  }
  if (lost) {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, role: s.role || "fortress", starClass: starCls }, { lost: true });
  }
  // Маяки Навигаторов, гигантские и экзотические звёзды — яркие кипящие 3D-светила с мощной короной
  if (s.role === "beacon" || ["blueGiant", "redGiant", "pulsar", "magnetar", "greenStar", "violetStar", "darkStar", "prismaticStar", "wolfRayet"].includes(starCls)) {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true });
  }
  // Если в системе есть разведанные ключевые планеты — берём главную планету (или газовый гигант)
  const actorItems = s.actor?.items;
  if (actorItems && typeof actorItems.filter === "function") {
    const bodies = actorItems.filter(i => i?.type === "celestialBody" && (i.system?.bodyType === "planet" || i.system?.bodyType === "gasGiant"));
    const mainPlanet = bodies.find(b => b.system?.worldClass && ["hive", "forge", "shrine", "cardinal", "fortress", "agri", "death", "ocean", "feudal", "feral"].includes(b.system.worldClass))
      || bodies.find(b => b.system?.bodyType === "planet")
      || bodies.find(b => b.system?.bodyType === "gasGiant")
      || bodies[0];
    if (mainPlanet && (s.role || s.capital || s.key || bodies.length >= 2)) {
      const spec = resolvePlanet3DSpec({
        id: mainPlanet.id || s.id,
        name: mainPlanet.name || s.name,
        bodyType: mainPlanet.system.bodyType,
        worldClass: mainPlanet.system.worldClass,
        climate: mainPlanet.system.climate,
        description: mainPlanet.system.description,
        role: s.role,
        starClass: starCls
      });
      if (mainPlanet.system.bodyType === "gasGiant") return { ...spec, ring: 1 };
      return spec;
    }
  }
  // Системы с ярко выраженной ролью планеты показываем как крупную 3D-планету
  if (["capital", "hive", "forge", "fortress", "shrine", "agri", "pirate", "xenos", "chaos"].includes(s.role)) {
    const spec = resolvePlanet3DSpec({ id: s.id, name: s.name, role: s.role, type: s.type || "", starClass: starCls });
    if (s.role === "chaos" || s.role === "xenos") return { ...spec, ring: 1 };
    return spec;
  }
  if (starCls === "whiteStar") {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true });
  }
  // Остальные системы чередуем между выразительными 3D-планетами (включая миры с кольцами, ледяные, вулканические, океанские) и 3D-звёздами
  const h = hashStr(s.id || s.name || "sys") % 6;
  if (h === 0) return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "gasGiant", description: "кольца" });
  if (h === 1) return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true });
  if (h === 2) return resolvePlanet3DSpec({ id: s.id, name: s.name, worldClass: "ocean", description: "океан" });
  if (h === 3) return resolvePlanet3DSpec({ id: s.id, name: s.name, worldClass: "ice", description: "лед" });
  if (h === 4) return resolvePlanet3DSpec({ id: s.id, name: s.name, worldClass: "lava", description: "вулкан" });
  return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls, ...starCustom }, { asStar: true });
}

/** Единая 3D-высота звёздной системы над плоскостью астролябии `y = 0` (источник истины для WebGL2 и оверлея). */
export function systemWorldY(s, A = null) {
  if (!s || A?.visual?.galacticOverlay) return 4.0;
  const yScale = A ? Math.max(1.0, Math.min(3.2, Math.sqrt(Math.max(atlasSize(A).w, atlasSize(A).h) / 2000))) : 1.0;
  if (s.starClass === "blackHole" || s.starClass === "whiteHole" || s.starClass === "redHole") return 44.0 * yScale;
  const h = (hashStr(s.id || s.name || "sys") % 1000) / 1000;
  if (s.capital || s.key) return (48.0 + h * 14.0) * yScale;
  if (s.lost) return (26.0 + h * 10.0) * yScale;
  return (30.0 + h * 18.0) * yScale;
}

/** Возвращает согласованный экранный радиус 3D-тела системы (для выравнивания 2D-колец, подписей и хит-теста). */
export function sectorBodyScreenRadius(s, cam, { isLost = false, isGalactic = false } = {}) {
  const isKey = !!(s.key || s.capital);
  const isBH = s.starClass === "blackHole" || s.starClass === "whiteHole" || s.starClass === "redHole";
  const basePx = isGalactic
    ? (s.capital ? 17.5 : isKey ? 13.5 : (isLost ? 11.5 : 9.8))
    : (s.capital ? 20.5 : isBH ? 26.0 : isKey ? 17.8 : (isLost ? 14.5 : 13.8));
  const explicitMul = Number(s.starSectorScale) > 0
    ? Number(s.starSectorScale)
    : (Number(s.starSize) > 0 ? resolveStarAppearance(s).sectorScale : 1.0);
  const refDist = Math.max(1320, (cam?.cw || 2000) * 0.52);
  const zoomBoost = Math.max(0.86, Math.min(2.05, refDist / Math.max(220, cam.dist)));
  return basePx * explicitMul * zoomBoost;
}

export class SectorBodiesGL {
  constructor(gl, opts = {}) {
    this.gl = gl;
    this.prog = link(gl, BODY_VS, BODY_FS, [
      "uViewProj", "uCamRight", "uCamUp", "uCenter", "uWorldRadius", "uQuadScale",
      "uTime", "uKind", "uVariant", "uStarStyle", "uHasRing", "uShattered", "uSeed", "uAlpha", "uHighlight",
      "uColA", "uColB", "uAtmoCol", "uLightDir"
    ]);
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1,  1, -1, -1,  1,
      -1,  1,  1, -1,  1,  1
    ]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this._specCache = new Map();
    this.glb = new GlbMeshRenderer(gl);
    this.glb.maxTexSize = 1024;
    if (typeof opts?.onAssetReady === "function") this.glb.onAssetReady = opts.onAssetReady;
    this._modelMat = new Float32Array(16);
  }

  _getSpec(s, lost, mode = "planet") {
    const key = `${mode}:${s.id}:${s.role || ""}:${s.starClass || ""}:${s.starColorPreset || ""}:${s.starCustomColor || ""}:${s.starSize || 0}:${lost ? 1 : 0}:${s.actor?.items?.contents?.length ?? ""}`;
    let spec = this._specCache.get(key);
    if (!spec) {
      spec = mode === "star" ? resolveSectorStarSpec(s, { lost }) : resolveSectorBodySpec(s, { lost });
      if (this._specCache.size > 600) this._specCache.clear();
      this._specCache.set(key, spec);
    }
    return spec;
  }

  /** Рендерит все звёздные системы сектора: только главную звезду (или чёрную дыру) на карте сектора. */
  render(cam, A, items, timeSec, opts = {}) {
    const gl = this.gl;
    if (!items?.length) return;
    const { w: cw, h: ch } = atlasSize(A);
    const activeEra = opts.activeEra !== undefined ? opts.activeEra : resolveActiveEra(A, "");
    const isGalactic = !!A?.visual?.galacticOverlay;
    const selId = opts.selId || "";
    const hovId = opts.hovId || "";
    const isGM = !!opts.isGM;

    // Сортируем системы по глубине от камеры (дальние сначала, ближние поверх)
    const drawList = [];
    for (const s of items) {
      if (!Array.isArray(s.pos)) continue;
      const eraSt = resolveEraNodeState(activeEra, s);
      const isLost = eraSt.lost;
      const hi = (s.id === selId) ? 1.0 : (s.id === hovId) ? 0.65 : 0.0;
      const wx = s.pos[0] - cw * 0.5;
      const wy = systemWorldY(s, A) + hi * 7.0;
      const wz = s.pos[1] - ch * 0.5;
      const pr = cam.projectWorld(wx, wy, wz, _projTmp);
      if (!pr.visible || pr.depth <= 10 || pr.scale <= 1e-4) continue;
      const margin = Math.min(220, Math.max(85, 95 * pr.scale));
      if (pr.x < -margin || pr.x > cam.vw + margin || pr.y < -margin || pr.y > cam.vh + margin) continue;
      const pxR = sectorBodyScreenRadius(s, cam, { isLost, isGalactic }) * (1 + hi * 0.14);
      const worldR = pxR / pr.scale;
      const alpha = (!s.discovered && isGM && s.nodeKind !== "world") ? 0.68 : 1.0;
      drawList.push({ s, wx, wy, wz, depth: pr.depth, worldR, isLost, hi, alpha });
    }
    if (!drawList.length) return;
    drawList.sort((a, b) => b.depth - a.depth);

    const p = this.prog;
    let bodyProgBound = false;
    const bindBodyProg = () => {
      if (bodyProgBound) return;
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(p.prog);
      gl.bindVertexArray(this.vao);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniformMatrix4fv(p.u.uViewProj, false, cam.viewProj);
      gl.uniform3fv(p.u.uCamRight, cam.right);
      gl.uniform3fv(p.u.uCamUp, cam.up);
      gl.uniform1f(p.u.uTime, timeSec);
      bodyProgBound = true;
    };

    const drawSpecAt = (cx, cy, cz, worldRadius, spec, alpha, hi, lightView = DEFAULT_LIGHT_VIEW, forceQuadScale = null, starStyle = 0) => {
      bindBodyProg();
      const quadScale = forceQuadScale || (spec.kind === 11 ? 2.95 : (spec.ring || spec.kind === 10 || starStyle === 2) ? 2.55 : 1.55);
      gl.uniform3f(p.u.uCenter, cx, cy, cz);
      gl.uniform1f(p.u.uWorldRadius, worldRadius);
      gl.uniform1f(p.u.uQuadScale, quadScale);
      gl.uniform1i(p.u.uKind, spec.kind);
      if (p.u.uVariant !== undefined && p.u.uVariant !== null) gl.uniform1i(p.u.uVariant, spec.variantIdx ?? spec.variant ?? 0);
      if (p.u.uStarStyle !== undefined && p.u.uStarStyle !== null) gl.uniform1i(p.u.uStarStyle, starStyle);
      gl.uniform1i(p.u.uHasRing, spec.ring ? 1 : 0);
      gl.uniform1i(p.u.uShattered, spec.shattered ? 1 : 0);
      gl.uniform1f(p.u.uSeed, spec.seed);
      gl.uniform1f(p.u.uAlpha, alpha);
      gl.uniform1f(p.u.uHighlight, hi);
      gl.uniform3fv(p.u.uColA, spec.colA);
      gl.uniform3fv(p.u.uColB, spec.colB);
      gl.uniform3fv(p.u.uAtmoCol, spec.atmo);
      gl.uniform3fv(p.u.uLightDir, lightView);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    // В галактическом масштабе оставляем компактные одиночные узлы-светила
    if (isGalactic) {
      for (const d of drawList) {
        const starSpec = this._getSpec(d.s, d.isLost, "star");
        const sCls = d.s.starClass || "";
        const stStyle = (sCls === "pulsar" || sCls === "neutronStar" || sCls === "magnetar") ? 2 : (d.s.key || d.s.capital || ["blueGiant", "redGiant", "supergiant", "whiteStar", "prismaticStar", "wolfRayet"].includes(sCls)) ? 1 : 0;
        drawSpecAt(d.wx, d.wy, d.wz, d.worldR * (starSpec.kind === 11 ? 1.0 : 0.86), starSpec, d.alpha, d.hi, DEFAULT_LIGHT_VIEW, null, stStyle);
      }
      gl.bindVertexArray(null);
      return;
    }

    // На карте сектора на любом приближении отображается только главная звезда системы (или чёрная дыра).
    // Планеты, орбиты, спутники и станции открываются только внутри 3D-вида самой звёздной системы.
    const maxStarR = 40.0 * Math.max(1.0, Math.max(cw, ch) / 2000);
    for (const d of drawList) {
      const isKey = !!(d.s.key || d.s.capital);
      const isBH = d.s.starClass === "blackHole" || d.s.starClass === "whiteHole" || d.s.starClass === "redHole";
      const minStarR = (Number(d.s.starSize) > 0 && Number(d.s.starSize) <= 3) ? 7.5 : 11.0;
      const starBaseR = Math.max(minStarR, Math.min(maxStarR, d.worldR * (isBH ? 1.32 : isKey ? 0.68 : 0.58))) * 1.20;
      const sCls = d.s.starClass || "";
      const starStyle = (sCls === "pulsar" || sCls === "neutronStar" || sCls === "magnetar") ? 2 : (isKey || ["blueGiant", "redGiant", "supergiant", "whiteStar", "prismaticStar", "wolfRayet"].includes(sCls)) ? 1 : 0;
      const starSpec = this._getSpec(d.s, d.isLost, "star");
      drawSpecAt(d.wx, d.wy, d.wz, starBaseR, starSpec, d.alpha, d.hi, DEFAULT_LIGHT_VIEW, null, starStyle);
    }
    gl.bindVertexArray(null);
  }

  dispose() {
    if (this.glb) { this.glb.dispose(); this.glb = null; }
    const gl = this.gl;
    if (!gl) return;
    if (this.prog) gl.deleteProgram(this.prog.prog);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    this.prog = null;
    this.vao = null;
    this.vbo = null;
    this.gl = null;
  }
}
