// module/apps/sector/map-webgl.mjs
// Процедурный WebGL2-рендерер гололита сектора: объёмная туманность, динамические зоны (варп-разломы/пустота/туманности),
// 3-слойное звёздное поле с сохранением энергии, анти-алиасинговая сетка (fwidth), HDR Bloom + ACES + дизеринг.

import { atlasSize } from "./atlas-geometry.mjs";
import { hashStr } from "./geometry.mjs";
import { resolveVisualPalette, hexToRgb01 } from "./holo-visual.mjs";
import { WarpRoutesGL } from "./warp-routes-gl.mjs";
import { SectorBodiesGL } from "./sector-bodies-gl.mjs";
import { ZONE_SDF_SIZE, buildZoneSdfLayer, buildCircleSdfLayer } from "./zone-sdf.mjs";

const MAX_ZONES = 16;
const MAX_LIGHTS = 24;

const ZONE_KIND_ID = {
  warpstorm: 1,
  chaos: 1,
  void: 2,
  nebula: 3,
  xenos: 4,
  hazard: 5,
  territory: 6
};

const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const GALAXY_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec3 uCamEye;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uAspect;
uniform float uTanHalfY;
uniform float uDiskScale;
uniform float uTime;
uniform float uSeed;
uniform float uNebulaGain;
uniform float uSpiralGain;
uniform float uEraRift;
uniform float uZonesOn;
uniform vec3 uBeaconPos; // xy = world pos, z = gain
uniform vec3 uBgColor;
uniform vec3 uCoreColor;
uniform vec3 uArmColor;
uniform vec3 uRiftColor;

uniform int uZoneCount;
uniform vec4 uZonePosRad[${MAX_ZONES}];
uniform vec4 uZoneMeta[${MAX_ZONES}];
uniform vec3 uZoneCol[${MAX_ZONES}];
uniform highp sampler2DArray uZoneMask;

uniform int uLightCount;
uniform vec4 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightCol[${MAX_LIGHTS}];

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.06 + vec2(17.1, 31.7);
    a *= 0.49;
  }
  return v;
}

float ridgedFbm(vec2 p) {
  float v = 0.0;
  float a = 0.56;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    v += a * n * n;
    p = rot * p * 2.14 + vec2(11.3, 23.9);
    a *= 0.48;
  }
  return v;
}

float curtainNoise(vec2 p) {
  float n1 = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  float n2 = 1.0 - abs(vnoise(rot * p * 2.15 + vec2(13.7, 27.1)) * 2.0 - 1.0);
  return (n1 * n1 * n1) * 0.58 + (n2 * n2 * n2) * 0.42;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfY) + uCamUp * (ndc.y * uTanHalfY));
  vec3 ro = uCamEye;

  vec3 accum = vec3(0.0);
  float trans = 1.0;

  // Глубокий чистый космос без мутной молочной дымки
  float skyGrad = clamp(0.5 + rd.y * 0.45, 0.0, 1.0);
  vec3 bgBase = mix(uBgColor * 0.62, uBgColor * 1.06, skyGrad);

  // Быстрый 1-слойный спиральный диск на y=0 + 3D вертикальные сияния-завесы вверх (+y) для зон
  float seedAng = fract(uSeed * 0.00137) * 6.28318;
  vec2 seedOff = vec2(fract(uSeed * 0.0193) * 37.0, fract(uSeed * 0.0317) * 41.0);
  float tAnim = uTime * 0.014;

  if (rd.y < -0.012) {
    float invDy = 1.0 / rd.y;
    float grazing = smoothstep(0.015, 0.16, -rd.y);

    // Точное пересечение с галактической плоскостью y = 0 (спиральный диск, маяк, провал тьмы, зоны и ореолы звёзд)
    float tPlane = -ro.y * invDy;
    if (tPlane > 8.0 && tPlane < uDiskScale * 9.0) {
      vec2 hitXZ = (ro + rd * tPlane).xz;

      // Единый чёткий спиральный диск галактики (2.5x быстрее 2-слойного, без мыла)
      vec2 p = hitXZ / uDiskScale;
      vec2 g = p - vec2(0.06, -0.05);
      float r = length(g);
      if (r < 1.08) {
        float radialEnv = exp(-r * r * 4.2) * (1.0 - smoothstep(0.18, 1.04, r));
        float ang = atan(g.y, g.x) + seedAng;
        float twist = log(r + 0.20) * (2.75 * max(0.18, uSpiralGain));
        float armWave1 = 0.5 + 0.5 * cos(2.0 * (ang + twist));
        float armWave2 = 0.5 + 0.5 * cos(3.0 * (ang + twist * 0.84) + 1.5);
        float armMask = mix(
          0.44,
          pow(max(1e-4, armWave1), 2.35) * 0.88 + pow(max(1e-4, armWave2), 2.8) * 0.36,
          clamp(uSpiralGain, 0.0, 1.0)
        );
        vec2 nUv = g * 3.55 + seedOff + vec2(tAnim, -tAnim * 0.65);
        vec2 dWarpUv = vec2(fbm(nUv * 1.25), fbm(nUv * 1.25 + vec2(5.2, 1.3)));
        float nCloud = fbm(nUv + dWarpUv * 1.05);
        float nFine = ridgedFbm(nUv * 2.95 - dWarpUv * 0.82);
        float dustLane = smoothstep(0.28, 0.72, nCloud * 0.58 + dWarpUv.x * 0.42);

        float coreGlow = exp(-r * r * 14.0) * (0.42 + 0.58 * nCloud);
        float wisp = smoothstep(0.38, 0.88, nCloud * 0.44 + nFine * 0.58);
        float nebulaDens = radialEnv * armMask * wisp * mix(1.0, 0.08, dustLane * 0.88);

        vec3 galCol = mix(uArmColor * 0.68, uCoreColor * 0.96, clamp(coreGlow * 1.55 + nFine * 0.28, 0.0, 1.0));
        vec3 emit = galCol * (nebulaDens * 0.14 + coreGlow * 0.14) * uNebulaGain * 0.86 * grazing;
        float ext = (nebulaDens * 0.26 + dustLane * 0.46 * radialEnv) * 0.86 * grazing;
        accum += trans * emit;
        trans *= exp(-ext);
      }

      // Сфокусированный луч Маяка Навигаторов / Астрономикона (тонкий луч без мутного пятна)
      if (uBeaconPos.z > 0.01) {
        vec2 bd = (hitXZ - uBeaconPos.xy) / (uDiskScale * 0.32);
        float br2 = dot(bd, bd);
        if (br2 < 3.6) {
          float bR = sqrt(br2);
          float bAng = atan(bd.y, bd.x);
          float bN = 0.78 + 0.22 * vnoise(bd * 6.5 + seedOff);
          float bFlicker = mix(0.84 + 0.16 * sin(uTime * 4.3 + sin(uTime * 1.9) * 2.0), 1.0, smoothstep(0.55, 0.95, uBeaconPos.z));
          float sCone = sin(bAng - uTime * 0.42);
          float sweepCone = exp(-(sCone * sCone) * 64.0) * smoothstep(0.06, 0.24, bR) * exp(-bR * 2.35);
          float bCore = exp(-br2 * 4.2) * bN;
          vec3 bCol = mix(uCoreColor, vec3(0.76, 0.92, 1.0), 0.35);
          accum += trans * bCol * (bCore * 0.14 + sweepCone * 0.16) * uBeaconPos.z * bFlicker * grazing;
        }
      }

      // Базовый слой космических зон на y = 0 (точный контур полигона через 2D SDF + OBB, без растяжения шума!)
      float voidCut = 1.0;
      if (uZoneCount > 0) {
        vec3 zEmit = vec3(0.0);
        float zExt = 0.0;
        for (int z = 0; z < ${MAX_ZONES}; z++) {
          if (z >= uZoneCount) break;
          vec4 mt = uZoneMeta[z];
          bool isIntrinsicBh = (mt.z < 0.0);
          if (uZonesOn <= 0.5 && !isIntrinsicBh) continue;
          float zDens = isIntrinsicBh ? 1.0 : clamp(mt.z, 0.15, 2.20);
          vec4 pr = uZonePosRad[z];
          vec2 dp = hitXZ - pr.xy;
          float ca = cos(mt.y), sa = sin(mt.y);
          vec2 lp = vec2(dp.x * ca + dp.y * sa, -dp.x * sa + dp.y * ca);
          vec2 rad = max(pr.zw, vec2(20.0));
          vec2 q = lp / rad;
          if (abs(q.x) > 1.0 || abs(q.y) > 1.0) continue;

          float sdf = (0.5 - texture(uZoneMask, vec3(q * 0.5 + 0.5, float(z))).r) * 2.0;
          if (sdf > 0.65) continue;

          int kind = int(mt.x + 0.5);
          if (kind == 6) {
            // Территория (протекторат, дом, организация): чистая политическая граница по точному SDF полигона
            float tIn = (1.0 - smoothstep(-0.07, 0.03, sdf)) * grazing;
            float tRim = smoothstep(-0.20, -0.02, sdf) * (1.0 - smoothstep(0.0, 0.05, sdf)) * grazing;
            float tStr = clamp(zDens, 0.15, 2.0);
            zEmit += uZoneCol[z] * (tIn * 0.038 + tRim * 0.13) * tStr;
            continue;
          }
          if (kind == 2) {
            float vCut = isIntrinsicBh ? 0.96 : clamp(0.96 * zDens, 0.15, 0.99);
            voidCut *= 1.0 - (1.0 - smoothstep(-0.28, 0.26, sdf)) * vCut;
          }

          // Изотропные мировые координаты для шума — узкие длинные шрамы не растягиваются!
          float isoRad = clamp(min(rad.x, rad.y) * 1.45, 52.0, 220.0);
          vec2 wq = lp / isoRad;
          vec2 zUv = wq * 2.15 + vec2(mt.w * 7.3, mt.w * 11.7);
          vec2 zDom = (kind == 1 || kind == 3)
            ? vec2(fbm(zUv), fbm(zUv + vec2(4.7, 2.3)))
            : vec2(0.0);
          float zWarp = (kind == 1 || kind == 3)
            ? fbm(zUv + zDom * 0.95 + vec2(tAnim * 1.5, -tAnim * 1.1))
            : fbm(zUv + vec2(tAnim * 0.5, -tAnim * 0.4));
          float dWarp = sdf + (zWarp - 0.5) * 0.34;
          float mask = (1.0 - smoothstep(-0.34, 0.22, dWarp)) * grazing;
          if (mask <= 0.002) continue;

          if (kind == 1) {
            float riftScale = clamp(uEraRift, 0.12, 1.65);
            float aspectZ = max(rad.x, rad.y) / max(1.0, min(rad.x, rad.y));
            float swirlMix = 1.0 - smoothstep(1.35, 2.35, aspectZ);
            float wLen = length(wq);
            float swirlAng = atan(wq.y, wq.x) + (1.25 / (wLen + 0.48)) + uTime * 0.065;
            vec2 vortexUv = vec2(cos(swirlAng), sin(swirlAng)) * (wLen * 1.85);
            vec2 flowUv = wq * vec2(1.65, 2.05) + vec2(uTime * 0.055, -uTime * 0.024);
            vec2 swUv = mix(flowUv, vortexUv, swirlMix) + zDom * 1.15 + vec2(mt.w * 5.1, uTime * 0.036);
            float fil = ridgedFbm(swUv * 1.42);
            float arc = ridgedFbm(swUv * 3.05 - vec2(uTime * 0.09, -uTime * 0.07));
            float crack = pow(max(1e-4, clamp(fil, 0.0, 1.0)), 2.8) + pow(max(1e-4, clamp(arc, 0.0, 1.0)), 4.4) * 0.65;
            float veinLo = mix(0.48, 0.14, clamp(zDens * 0.52, 0.0, 1.0));
            float vein = smoothstep(veinLo, 0.82, fil);
            float darkSmoke = smoothstep(0.22, 0.72, zWarp);
            vec3 riftHi = mix(uZoneCol[z] * 1.62, uRiftColor * 1.45, 0.34);
            vec3 stormCol = mix(uZoneCol[z] * 0.58, riftHi, vein);
            stormCol = mix(stormCol, vec3(1.0, 0.86, 0.96), clamp(crack * 0.72, 0.0, 1.0));
            // Электрические вспышки ветвящихся варп-молний вдоль всей длины шторма
            float tSlot = floor(uTime * 0.85 + mt.w * 11.0);
            float tFrac = fract(uTime * 0.85 + mt.w * 11.0);
            float slotOn = step(0.38, hash21(vec2(tSlot, mt.w * 43.0 + 7.0)));
            float flashEnv = slotOn * exp(-tFrac * 7.2) * smoothstep(0.0, 0.055, tFrac);
            vec2 boltOrgLp = (vec2(hash21(vec2(tSlot, mt.w * 19.0)), hash21(vec2(tSlot + 3.1, mt.w * 29.0))) - 0.5) * rad * 1.15;
            float boltDist = length((lp - boltOrgLp) / isoRad);
            float boltMask = (1.0 - smoothstep(0.05, 0.78, boltDist)) * flashEnv;
            float boltCore = pow(max(1e-4, clamp(arc, 0.0, 1.0)), 6.2) * 3.4 + pow(max(1e-4, clamp(fil, 0.0, 1.0)), 3.8) * 1.05;
            vec3 boltCol = mix(uRiftColor * 1.65, vec3(1.0, 0.92, 1.0), 0.72) * boltCore * boltMask;
            zEmit += (stormCol * (vein * 0.06 + crack * 0.34) + boltCol * clamp(zDens, 0.35, 1.65)) * mask * riftScale * zDens;
            zExt += mask * (0.34 + darkSmoke * 0.72 * riftScale) * pow(zDens, 0.88);
          } else if (kind == 2) {
            // Мёртвая пустота / гравитационный провал Чёрной Дыры: глубокая обсидиановая тьма (поглощает свет и звёзды)
            float absMask = (1.0 - smoothstep(-0.28, 0.22, dWarp)) * grazing;
            float edgeFeather = smoothstep(0.0, 0.34, absMask);
            float vStr = isIntrinsicBh ? 1.0 : clamp(zDens, 0.20, 1.85);
            zExt += edgeFeather * absMask * (9.2 * vStr);
            float rim = (1.0 - smoothstep(0.06, 0.36, dWarp)) * smoothstep(-0.24, 0.12, dWarp) * grazing;
            vec3 rimCol = mix(uArmColor * 0.09, uCoreColor * 0.07, 0.55);
            zEmit += rimCol * rim * 0.14 * vStr;
          } else if (kind == 3) {
            float ridge1 = ridgedFbm(zUv * 2.25 + zDom * 0.95 + vec2(tAnim * 0.65));
            float dustZ = smoothstep(0.34, 0.76, fbm(zUv * 3.8 + zDom * 1.05));
            float nLo = mix(0.54, 0.22, clamp(zDens * 0.50, 0.0, 1.0));
            float wisps = smoothstep(nLo, 0.88, ridge1 * 0.76 + zWarp * 0.24) * mix(1.0, 0.24, dustZ);
            vec3 nebCol = mix(uZoneCol[z] * 0.65, uZoneCol[z] * 1.38 + vec3(0.12, 0.20, 0.28), wisps);
            zEmit += nebCol * mask * (0.02 + wisps * 0.12) * zDens;
            zExt += mask * (0.16 + dustZ * 0.28) * pow(zDens, 0.85);
          } else if (kind == 4) {
            float wispX = smoothstep(0.34, 0.86, fbm(zUv * 2.0 - vec2(tAnim)));
            zEmit += uZoneCol[z] * mask * (0.03 + wispX * 0.09) * zDens;
          } else if (kind == 5) {
            zEmit += uZoneCol[z] * mask * 0.12 * zDens;
          }
        }
        accum = accum * exp(-zExt * 1.15) + zEmit;
        trans *= exp(-zExt * 1.35);
      }

      // Локальная деликатная подсветка пыли вокруг звёздных систем
      if (uLightCount > 0) {
        vec3 starPools = vec3(0.0);
        for (int i = 0; i < ${MAX_LIGHTS}; i++) {
          if (i >= uLightCount) break;
          vec4 lp = uLightPos[i];
          vec2 d = hitXZ - lp.xy;
          float r2 = dot(d, d) / max(1200.0, lp.z * lp.z);
          if (r2 < 4.5) {
            starPools += uLightCol[i] * exp(-r2 * 2.6) * lp.w;
          }
        }
        accum += starPools * (0.032 + 0.024 * uNebulaGain) * voidCut * grazing;
      }
    }

    // Объёмные 3D-сияния (чёткие воздушные завесы вверх по +y) точно по контуру полигона зоны (OBB + SDF)
    // Оптимизация 60 FPS: точное slab-отсечение по OBB-боксу [-1, 1]^2 (0 затрат за пределами зон!)
    if (uZonesOn > 0.5 && uZoneCount > 0) {
      float auroraH = uDiskScale * 0.138;
      float tTop = max(8.0, (auroraH - ro.y) * invDy);
      float tBot = (-uDiskScale * 0.010 - ro.y) * invDy;
      if (tBot > tTop && tTop < uDiskScale * 9.0) {
        vec2 pTop = (ro + rd * tTop).xz;
        vec2 pBot = (ro + rd * tBot).xz;
        float yTop = ro.y + rd.y * tTop;
        float yBot = ro.y + rd.y * tBot;
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float subJit = 0.5 + (ign - 0.5) * 0.22;
        vec3 auroraEmit = vec3(0.0);

        for (int z = 0; z < ${MAX_ZONES}; z++) {
          if (z >= uZoneCount) break;
          vec4 mt = uZoneMeta[z];
          int kind = int(mt.x + 0.5);
          if (kind != 1 && kind != 3 && kind != 4) continue;
          vec4 pr = uZonePosRad[z];
          float ca = cos(mt.y), sa = sin(mt.y);
          vec2 rad = max(pr.zw, vec2(20.0));
          vec2 dTop = pTop - pr.xy;
          vec2 dBot = pBot - pr.xy;
          vec2 qTop = vec2(dTop.x * ca + dTop.y * sa, -dTop.x * sa + dTop.y * ca) / rad;
          vec2 qBot = vec2(dBot.x * ca + dBot.y * sa, -dBot.x * sa + dBot.y * ca) / rad;
          vec2 qSeg = qBot - qTop;

          // Точное отсечение луча по OBB-боксу [-1, 1]^2 (работает даже для узких шрамов 12:1!)
          float u0 = 0.0;
          float u1 = 1.0;
          if (abs(qSeg.x) > 1e-5) {
            float tx1 = (-1.0 - qTop.x) / qSeg.x;
            float tx2 = ( 1.0 - qTop.x) / qSeg.x;
            u0 = max(u0, min(tx1, tx2));
            u1 = min(u1, max(tx1, tx2));
          } else if (abs(qTop.x) > 1.0) continue;
          if (abs(qSeg.y) > 1e-5) {
            float ty1 = (-1.0 - qTop.y) / qSeg.y;
            float ty2 = ( 1.0 - qTop.y) / qSeg.y;
            u0 = max(u0, min(ty1, ty2));
            u1 = min(u1, max(ty1, ty2));
          } else if (abs(qTop.y) > 1.0) continue;
          float spanU = u1 - u0;
          if (spanU <= 0.004) continue;

          float zMinor = min(rad.x, rad.y);
          float isoRad = clamp(zMinor * 1.45, 52.0, 220.0);
          float aspectZ = max(rad.x, rad.y) / max(1.0, zMinor);
          float swirlMix = 1.0 - smoothstep(1.35, 2.35, aspectZ);
          float zDensA = clamp(abs(mt.z), 0.15, 2.20);
          float sizeH = clamp(zMinor / (uDiskScale * 0.115), 0.36, 1.0);
          float hScale = ((kind == 4) ? 0.76 : 1.0) * sizeH * clamp(0.68 + zDensA * 0.32, 0.70, 1.38);
          float ds = spanU * (2.35 / 8.0) * zDensA * grazing;
          float ribLo = mix(0.42, 0.16, clamp(zDensA * 0.50, 0.0, 1.0));
          float riftScale = (kind == 1) ? clamp(uEraRift, 0.16, 1.65) : 1.0;
          vec2 zSeed = vec2(mt.w * 7.3, mt.w * 11.7);

          for (int s = 0; s < 8; s++) {
            float u = mix(u0, u1, (float(s) + subJit) / 8.0);
            float yFrac = clamp(mix(yTop, yBot, u) / auroraH, 0.0, 1.0);
            vec2 q = mix(qTop, qBot, u);
            float sdfA = (0.5 - texture(uZoneMask, vec3(q * 0.5 + 0.5, float(z))).r) * 2.0;
            if (sdfA > 0.45) continue;

            vec2 wq = (q * rad) / isoRad;
            float hVar = (0.50 + 0.50 * vnoise(wq * 2.3 + zSeed + vec2(tAnim * 0.55, 0.0))) * hScale;
            float hNorm = yFrac / max(0.22, hVar);
            if (hNorm >= 1.0) continue;

            float vProf = smoothstep(0.0, 0.12, hNorm) * (1.0 - smoothstep(0.18, 1.0, hNorm));
            float edgeN = vnoise(wq * 2.45 + zSeed * 1.3);
            float radMask = 1.0 - smoothstep(-0.30, 0.22, sdfA + (edgeN - 0.5) * 0.32);
            if (radMask <= 0.002) continue;

            float w = vProf * radMask * ds;
            if (kind == 1) {
              float wLen = length(wq);
              float swA = atan(wq.y, wq.x) + (0.78 / (wLen + 0.58)) + uTime * 0.042;
              vec2 vA = vec2(cos(swA), sin(swA)) * (wLen * 2.15);
              vec2 fA = wq * vec2(2.05, 2.35) + vec2(uTime * 0.042, 0.0);
              vec2 pA = mix(fA, vA, swirlMix) + zSeed + vec2(uTime * 0.022 + yFrac * 0.06, -yFrac * 0.05);
              float rib = smoothstep(ribLo, 0.88, curtainNoise(pA * 1.42));
              float coreRib = pow(max(1e-4, rib), 2.2);
              vec3 riftHiA = mix(uZoneCol[z] * 1.66, uRiftColor * 1.48, 0.32);
              vec3 aCol = mix(uZoneCol[z] * 0.74, riftHiA, rib);
              aCol = mix(aCol, vec3(1.0, 0.84, 0.95), coreRib * 0.42 * (1.0 - hNorm * 0.7));
              auroraEmit += aCol * (rib * 0.34 + coreRib * 0.56) * w * riftScale;
            } else if (kind == 3) {
              vec2 pN = wq * vec2(2.85, 2.55) + zSeed + vec2(tAnim * 1.05 + yFrac * 0.05, -tAnim * 0.70);
              float rib = smoothstep(ribLo, 0.86, curtainNoise(pN));
              float coreRib = pow(max(1e-4, rib), 2.0);
              vec3 aCol = mix(uZoneCol[z] * 0.74, uZoneCol[z] * 1.56 + vec3(0.14, 0.28, 0.40), rib);
              aCol = mix(aCol, vec3(0.78, 0.95, 1.0), coreRib * 0.36 * (1.0 - hNorm * 0.65));
              auroraEmit += aCol * (rib * 0.38 + coreRib * 0.52) * w;
            } else {
              vec2 pX = wq * vec2(2.75, 2.45) + zSeed + vec2(-tAnim * 0.85, tAnim * 0.55 + yFrac * 0.04);
              float rib = smoothstep(ribLo, 0.86, curtainNoise(pX));
              float coreRib = pow(max(1e-4, rib), 2.0);
              vec3 aCol = mix(uZoneCol[z] * 0.78, uZoneCol[z] * 1.54 + vec3(0.10, 0.26, 0.12), rib);
              auroraEmit += aCol * (0.06 + rib * 0.44 + coreRib * 0.36) * w;
            }
          }
        }
        accum += auroraEmit;
      }
    }
  }

  vec3 col = bgBase * trans + accum;
  outColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;

const GRID_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec3 uCamEye;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uAspect;
uniform float uTanHalfY;
uniform vec2 uAtlasSize;
uniform vec3 uGridColor;
uniform float uCamDist;

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfY) + uCamUp * (ndc.y * uTanHalfY));
  if (rd.y >= -0.002) discard;
  float t = -uCamEye.y / rd.y;
  if (t <= 0.0 || t > uCamDist * 8.5) discard;

  vec2 p = (uCamEye + rd * t).xz;
  vec2 halfA = uAtlasSize * 0.5;
  vec2 normP = p / max(halfA, vec2(200.0));
  float radFade = 1.0 - smoothstep(0.55, 1.75, length(normP));
  if (radFade <= 0.002) discard;

  // Screen-space anti-aliased minor/major grid via fwidth (без муара под любым углом наклона)
  vec2 gMinor = p / 100.0;
  vec2 fwMin = max(fwidth(gMinor), vec2(0.0005));
  vec2 dMin = abs(fract(gMinor - 0.5) - 0.5) / fwMin;
  float lnMin = 1.0 - min(min(dMin.x, dMin.y), 1.0);

  vec2 gMajor = p / 400.0;
  vec2 fwMaj = max(fwidth(gMajor), vec2(0.0005));
  vec2 dMaj = abs(fract(gMajor - 0.5) - 0.5) / fwMaj;
  float lnMaj = 1.0 - min(min(dMaj.x, dMaj.y), 1.0);

  // Тонкие астролябические кольца + градусные насечки каждые 15° (fwidth AA, без муара)
  float r = length(p);
  float rUnit = min(uAtlasSize.x, uAtlasSize.y);
  float r1 = rUnit * 0.44;
  float r2 = rUnit * 0.68;
  float fwR = max(fwidth(r), 0.5);
  float ring1 = 1.0 - clamp(abs(r - r1) / (fwR * 1.25), 0.0, 1.0);
  float ring2 = 1.0 - clamp(abs(r - r2) / (fwR * 1.25), 0.0, 1.0);

  // Градусные деления по внешнему кольцу астролябии (24 деления по 15°, крупные каждые 45°)
  float ang = atan(p.y, p.x);
  float degStep = 0.26179939; // 15 deg
  float degCell = abs(fract(ang / degStep + 0.5) - 0.5);
  float fwAng = max(fwidth(ang / degStep), 0.01);
  float tickLine = 1.0 - clamp(degCell / (fwAng * 1.2), 0.0, 1.0);
  float majStep = 0.78539816; // 45 deg
  float isMajTick = 1.0 - smoothstep(0.06, 0.16, abs(fract(ang / majStep + 0.5) - 0.5));
  float tickHalf = mix(11.0, 22.0, isMajTick);
  float tickBand = (1.0 - smoothstep(tickHalf * 0.7, tickHalf, abs(r - r2))) * tickLine;

  // Едва заметные кардинальные оси через центр сектора
  float fwX = max(fwidth(p.x), 0.5);
  float fwZ = max(fwidth(p.y), 0.5);
  float axisX = (1.0 - clamp(abs(p.y) / (fwZ * 1.3), 0.0, 1.0)) * (1.0 - smoothstep(r2 * 0.9, r2 * 1.35, r));
  float axisZ = (1.0 - clamp(abs(p.x) / (fwX * 1.3), 0.0, 1.0)) * (1.0 - smoothstep(r2 * 0.9, r2 * 1.35, r));

  float minVis = (1.0 - smoothstep(720.0, 2600.0, uCamDist)) * 0.055;
  float alpha = (lnMin * minVis + lnMaj * 0.105 + ring1 * 0.105 + ring2 * 0.085 + tickBand * 0.20 + (axisX + axisZ) * 0.075) * radFade;
  // Мягкое затухание на горизонте
  float grazing = smoothstep(0.02, 0.28, -rd.y);
  alpha *= grazing;
  if (alpha < 0.002) discard;

  outColor = vec4(uGridColor * alpha, alpha);
}
`;

const STAR_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aAttr; // x: size (neg = dust wisp), y: temp [0..1], z: seed [0..1]

uniform mat4 uViewProj;
uniform float uDpr;
uniform float uTime;
uniform vec3 uStarTint;
uniform int uZoneCount;
uniform vec4 uZonePosRad[${MAX_ZONES}];
uniform vec4 uZoneMeta[${MAX_ZONES}];
uniform highp sampler2DArray uZoneMask;

out vec3 vColor;
out float vAlpha;
out float vKind; // 0 = sharp star, 1 = soft dust wisp
out float vHalo;

vec3 starPalette(float t) {
  vec3 cBlue  = vec3(0.66, 0.82, 1.00);
  vec3 cWhite = vec3(0.96, 0.97, 1.00);
  vec3 cGold  = vec3(1.00, 0.85, 0.62);
  vec3 cRed   = vec3(0.95, 0.56, 0.44);
  if (t < 0.34) return mix(cBlue, cWhite, t / 0.34);
  if (t < 0.74) return mix(cWhite, cGold, (t - 0.34) / 0.40);
  return mix(cGold, cRed, (t - 0.74) / 0.26);
}

void main() {
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  if (clip.w <= 10.0) {
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    return;
  }

  // Ослабление звёзд строго внутри точного контура Мёртвой пустоты и плотных варп-разломов (OBB + SDF)
  float zoneAtten = 1.0;
  for (int z = 0; z < ${MAX_ZONES}; z++) {
    if (z >= uZoneCount) break;
    int kind = int(uZoneMeta[z].x + 0.5);
    if (kind != 2 && kind != 1) continue;
    vec4 pr = uZonePosRad[z];
    vec2 dp = aPos.xz - pr.xy;
    float ca = cos(uZoneMeta[z].y), sa = sin(uZoneMeta[z].y);
    vec2 lp = vec2(dp.x * ca + dp.y * sa, -dp.x * sa + dp.y * ca);
    vec2 q = lp / max(pr.zw, vec2(20.0));
    if (abs(q.x) < 1.0 && abs(q.y) < 1.0) {
      float sdf = (0.5 - textureLod(uZoneMask, vec3(q * 0.5 + 0.5, float(z)), 0.0).r) * 2.0;
      if (sdf < 0.35) {
        float m = 1.0 - smoothstep(-0.32, 0.28, sdf);
        zoneAtten *= (kind == 2) ? (1.0 - m * 0.94) : (1.0 - m * 0.34);
      }
    }
  }

  float rawSz = aAttr.x;
  float seed = aAttr.z;
  if (rawSz < 0.0) {
    // Тонкая частица галактической пыли (без мутных пятен и овердро при отдалении)
    vKind = 1.0;
    vHalo = 0.0;
    float dustSz = clamp((-rawSz * 460.0 / clip.w) * uDpr, 1.2, 7.5 * uDpr);
    gl_PointSize = dustSz;
    vColor = mix(starPalette(aAttr.y), uStarTint, 0.45);
    vAlpha = 0.011 * (0.45 + 0.55 * seed) * zoneAtten;
    return;
  }

  vKind = 0.0;
  float brightTail = pow(max(1e-4, seed), 13.0);
  float basePt = (rawSz * 1480.0 / clip.w) * uDpr;
  float minPt = 1.15 * uDpr;
  float maxPt = (2.8 + brightTail * 6.8) * uDpr;
  float clamped = clamp(basePt, 0.28, maxPt);

  // Energy-conserving attenuation: мелкие звёзды плавно тускнеют вместо квадратных пикселей
  float energy = (clamped < minPt) ? pow(max(1e-4, clamped / minPt), 1.35) : 1.0;
  gl_PointSize = max(clamped, minPt);

  float twinkle = 0.86 + 0.14 * sin(uTime * (1.2 + seed * 2.8) + seed * 62.83);
  vColor = mix(starPalette(aAttr.y), uStarTint, 0.24) * (1.34 + brightTail * 1.72);
  vAlpha = clamp((0.52 + seed * 0.70 + brightTail * 0.74) * energy * twinkle * zoneAtten, 0.0, 1.90);
  vHalo = brightTail;
}
`;

const STAR_FS = `#version 300 es
precision highp float;

in vec3 vColor;
in float vAlpha;
in float vKind;
in float vHalo;

out vec4 outColor;

void main() {
  if (vAlpha <= 0.003) discard;
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;

  if (vKind > 0.5) {
    float g = exp(-r2 * 3.4);
    outColor = vec4(vColor * (g * vAlpha), g * vAlpha);
    return;
  }

  float core = exp(-r2 * mix(10.5, 4.8, vHalo));
  float spike = 0.0;
  if (vHalo > 0.18) {
    float sx = exp(-abs(c.y) * 16.0) * exp(-abs(c.x) * 3.0);
    float sy = exp(-abs(c.x) * 16.0) * exp(-abs(c.y) * 3.0);
    spike = (sx + sy) * vHalo * 0.48;
  }
  float i = (core + spike) * vAlpha;
  outColor = vec4(vColor * i, i);
}
`;

const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform float uThreshold;
uniform float uKnee;

void main() {
  vec3 c = texture(uScene, vUv).rgb;
  float br = max(max(c.r, c.g), c.b);
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = (soft * soft) / max(4.0 * uKnee, 1e-4);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  outColor = vec4(c * max(contrib, 0.0), 1.0);
}
`;

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uDir;

void main() {
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  outColor = vec4(sum, 1.0);
}
`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uBloomGain;

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float ditherHash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec3 hdr = texture(uScene, vUv).rgb + texture(uBloom, vUv).rgb * uBloomGain;
  vec3 mapped = acesFilm(hdr * 1.08);
  // Лёгкий подъём насыщенности в стиле глубокого космоса
  float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  mapped = mix(vec3(luma), mapped, 1.12);
  // Мягкая кинематографическая виньетка по углам
  vec2 dv = (vUv - 0.5) * vec2(1.18, 1.08);
  float vig = 1.0 - smoothstep(0.46, 0.96, length(dv)) * 0.42;
  mapped *= vig;
  // Дизеринг 1/255 — убирает ступенчатость в тёмном космосе
  float d = (ditherHash(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(clamp(mapped + d, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || "shader compile error";
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc, uniformNames = []) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || "program link error";
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  const u = {};
  for (const name of uniformNames) u[name] = gl.getUniformLocation(prog, name);
  return { prog, u };
}

function makeRng(seed) {
  let s = (Math.abs(Math.round(seed)) >>> 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Собирает детерминированный буфер звёзд и космической пыли для конкретного сектора. */
function buildStarFieldData(cw, ch, seed, starDensity, spiralGain) {
  const rng = makeRng(seed);
  const diskScale = Math.max(cw, ch) * 0.68;
  const nDisk = Math.round(10500 * starDensity);
  const nClusters = Math.round(360 * Math.min(1.4, Math.max(0.5, starDensity)));
  const nBg = Math.round(1800 * Math.min(1.4, Math.max(0.5, starDensity)));
  const nDust = Math.round(360 * Math.min(1.3, Math.max(0.4, starDensity)));
  const total = nDisk + nClusters + nBg + nDust;
  const data = new Float32Array(total * 6);
  const seedAng = ((seed * 0.00137) % 1) * Math.PI * 2;
  let off = 0;

  // 1. Звёзды галактического диска (спиральные рукава + ядро + рассеянный диск)
  for (let i = 0; i < nDisk; i++) {
    let wx, wy, wz;
    const mode = rng();
    if (mode < 0.62 * Math.min(1.1, Math.max(0.2, spiralGain))) {
      const arm = Math.floor(rng() * 2);
      const rNorm = Math.pow(rng(), 0.76) * 1.85;
      const twist = Math.log(rNorm + 0.22) * (2.55 * Math.max(0.15, spiralGain));
      const spread = (rng() + rng() - 1.0) * (0.48 + rNorm * 0.22);
      const ang = arm * Math.PI - twist - seedAng + spread;
      const r = rNorm * diskScale;
      wx = Math.cos(ang) * r + diskScale * 0.08;
      wz = Math.sin(ang) * r - diskScale * 0.06;
      wy = (rng() + rng() - 1.0) * (24 + rNorm * 22);
    } else if (mode < 0.78) {
      // Плотная тёплая центральная область
      const ang = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 1.65) * diskScale * 0.72;
      wx = Math.cos(ang) * r + diskScale * 0.08;
      wz = Math.sin(ang) * r - diskScale * 0.06;
      wy = (rng() + rng() - 1.0) * 32;
    } else {
      // Равномерное поле сектора и окрестностей
      wx = (rng() - 0.5) * cw * 2.9;
      wz = (rng() - 0.5) * ch * 2.9;
      wy = (rng() + rng() - 1.0) * 58;
    }
    const sz = 0.42 + Math.pow(rng(), 2.4) * 1.55;
    const temp = rng();
    const s = rng();
    data[off++] = wx; data[off++] = wy; data[off++] = wz;
    data[off++] = sz; data[off++] = temp; data[off++] = s;
  }

  // 1b. Плотные OB-скопления ярких звёзд вдоль спиральных рукавов (ювелирные звёздные ясли при зуме)
  const clusterCnt = 18;
  const perCluster = Math.max(10, Math.floor(nClusters / clusterCnt));
  let cWritten = 0;
  for (let c = 0; c < clusterCnt && cWritten < nClusters; c++) {
    const arm = c % 2;
    const rNorm = 0.28 + rng() * 1.12;
    const twist = Math.log(rNorm + 0.22) * (2.55 * Math.max(0.15, spiralGain));
    const ang = arm * Math.PI - twist - seedAng + (rng() - 0.5) * 0.35;
    const cx = Math.cos(ang) * rNorm * diskScale + diskScale * 0.08;
    const cz = Math.sin(ang) * rNorm * diskScale - diskScale * 0.06;
    const cy = (rng() - 0.5) * 18;
    const rad = 18 + rng() * 34;
    const cTemp = rng() < 0.65 ? (0.04 + rng() * 0.24) : (0.55 + rng() * 0.35);
    for (let j = 0; j < perCluster && cWritten < nClusters; j++, cWritten++) {
      const a2 = rng() * Math.PI * 2;
      const d2 = Math.pow(rng(), 1.8) * rad;
      data[off++] = cx + Math.cos(a2) * d2;
      data[off++] = cy + (rng() - 0.5) * 12;
      data[off++] = cz + Math.sin(a2) * d2;
      data[off++] = 0.55 + Math.pow(rng(), 2.0) * 1.65;
      data[off++] = Math.max(0, Math.min(1, cTemp + (rng() - 0.5) * 0.14));
      data[off++] = 0.45 + rng() * 0.55;
    }
  }
  while (cWritten < nClusters) {
    data[off++] = 0; data[off++] = 0; data[off++] = 0;
    data[off++] = 0.5; data[off++] = 0.3; data[off++] = 0.2;
    cWritten++;
  }

  // 2. Трёхслойные дальние фоновые звёзды параллакса (выше и ниже плоскости гололита)
  const layers = [-240, -520, 185];
  for (let i = 0; i < nBg; i++) {
    const ly = layers[i % 3];
    const span = ly < -300 ? 4.2 : 3.2;
    data[off++] = (rng() - 0.5) * cw * span;
    data[off++] = ly + (rng() - 0.5) * 90;
    data[off++] = (rng() - 0.5) * ch * span;
    data[off++] = 0.45 + Math.pow(rng(), 2.8) * 1.15;
    data[off++] = rng() * 0.78;
    data[off++] = rng() * 0.85;
  }

  // 3. Мягкие частицы светящейся космической пыли (отрицательный size = флаг пыли)
  for (let i = 0; i < nDust; i++) {
    const arm = Math.floor(rng() * 2);
    const rNorm = Math.pow(rng(), 0.72) * 1.65;
    const twist = Math.log(rNorm + 0.22) * (2.55 * Math.max(0.15, spiralGain));
    const spread = (rng() + rng() - 1.0) * 0.62;
    const ang = arm * Math.PI - twist - seedAng + spread;
    const r = rNorm * diskScale;
    data[off++] = Math.cos(ang) * r + diskScale * 0.08;
    data[off++] = (rng() - 0.5) * 44;
    data[off++] = Math.sin(ang) * r - diskScale * 0.06;
    data[off++] = -(8.0 + rng() * 16.0);
    data[off++] = 0.22 + rng() * 0.58;
    data[off++] = rng();
  }

  return { data, count: total, diskCount: nDisk };
}

export class HololithWebGL {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.ctx2d = null;
    this.fallback2d = false;
    this.disposed = false;
    this.dprCap = 1.25;
    this._slowFrames = 0;
    this.width = 0;
    this.height = 0;
    this.starKey = "";
    this.starCount = 0;
    this.starBudgetScale = 1.0;
    this.progs = null;
    this.emptyVao = null;
    this.starVao = null;
    this.starVbo = null;
    this.fboScene = null;
    this.fboBloomA = null;
    this.fboBloomB = null;
    this.useFloat = false;
    this._zonePosRad = new Float32Array(MAX_ZONES * 4);
    this._zoneMeta = new Float32Array(MAX_ZONES * 4);
    this._zoneCol = new Float32Array(MAX_ZONES * 3);
    this._zoneCount = 0;
    this._zoneSdfBuf = new Uint8Array(ZONE_SDF_SIZE * ZONE_SDF_SIZE * MAX_ZONES);
    this._zoneObbCache = [];
    this._zoneSdfKey = "";
    this._zoneSdfDirty = true;
    this.zoneMaskTex = null;
    this._lightPos = new Float32Array(MAX_LIGHTS * 4);
    this._lightCol = new Float32Array(MAX_LIGHTS * 3);
    this._lightCount = 0;
    this._beaconPos = new Float32Array([0, 0, 0]);
    this._onContextLost = ev => { ev.preventDefault(); this.gl = null; };
    this._onContextRestored = () => { if (!this.disposed) this._initGL(); };
    canvas.addEventListener("webglcontextlost", this._onContextLost, false);
    canvas.addEventListener("webglcontextrestored", this._onContextRestored, false);
    this._initGL();
  }

  _initGL() {
    try {
      const gl = this.canvas.getContext("webgl2", {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "high-performance"
      });
      if (!gl) {
        this._enableFallback2D();
        return;
      }
      this.gl = gl;
      this.fallback2d = false;
      this.useFloat = !!gl.getExtension("EXT_color_buffer_float");

      this.progs = {
        galaxy: createProgram(gl, FULLSCREEN_VS, GALAXY_FS, [
          "uCamEye", "uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY",
          "uDiskScale", "uTime", "uSeed", "uNebulaGain", "uSpiralGain",
          "uEraRift", "uZonesOn", "uBeaconPos",
          "uBgColor", "uCoreColor", "uArmColor", "uRiftColor",
          "uZoneCount", "uZonePosRad", "uZoneMeta", "uZoneCol", "uZoneMask",
          "uLightCount", "uLightPos", "uLightCol"
        ]),
        grid: createProgram(gl, FULLSCREEN_VS, GRID_FS, [
          "uCamEye", "uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY",
          "uAtlasSize", "uGridColor", "uCamDist"
        ]),
        star: createProgram(gl, STAR_VS, STAR_FS, [
          "uViewProj", "uDpr", "uTime", "uStarTint",
          "uZoneCount", "uZonePosRad", "uZoneMeta", "uZoneMask"
        ]),
        bright: createProgram(gl, FULLSCREEN_VS, BRIGHT_FS, ["uScene", "uThreshold", "uKnee"]),
        blur: createProgram(gl, FULLSCREEN_VS, BLUR_FS, ["uTex", "uDir"]),
        composite: createProgram(gl, FULLSCREEN_VS, COMPOSITE_FS, ["uScene", "uBloom", "uBloomGain"])
      };

      this.emptyVao = gl.createVertexArray();
      this.starVao = gl.createVertexArray();
      this.starVbo = gl.createBuffer();
      gl.bindVertexArray(this.starVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.starVbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindVertexArray(null);
      this.starKey = "";
      this.width = 0;
      this.height = 0;
      this.zoneMaskTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.zoneMaskTex);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, ZONE_SDF_SIZE, ZONE_SDF_SIZE, MAX_ZONES, 0, gl.RED, gl.UNSIGNED_BYTE, this._zoneSdfBuf);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      this._zoneSdfDirty = true;
      this.warpRoutes = new WarpRoutesGL(gl);
      this.sectorBodies = new SectorBodiesGL(gl);
    } catch (err) {
      console.warn("warhammer-dbc | Hololith WebGL2 init fallback:", err);
      this._enableFallback2D();
    }
  }

  _enableFallback2D() {
    this.gl = null;
    this.fallback2d = true;
    this.ctx2d = this.canvas.getContext("2d");
  }

  _makeFbo(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const intFmt = this.useFloat ? gl.RGBA16F : gl.RGBA8;
    const type = this.useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    gl.texImage2D(gl.TEXTURE_2D, 0, intFmt, w, h, 0, gl.RGBA, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, w, h };
  }

  _destroyFbo(obj) {
    if (!obj || !this.gl) return;
    this.gl.deleteFramebuffer(obj.fbo);
    this.gl.deleteTexture(obj.tex);
  }

  resize(cssW, cssH, dpr = 1) {
    const effDpr = Math.min(Math.max(1, dpr), this.dprCap);
    const pw = Math.max(64, Math.round(cssW * effDpr));
    const ph = Math.max(64, Math.round(cssH * effDpr));
    if (pw === this.width && ph === this.height) return effDpr;
    this.width = pw;
    this.height = ph;
    this.canvas.width = pw;
    this.canvas.height = ph;
    if (!this.gl) return effDpr;
    this._destroyFbo(this.fboScene);
    this._destroyFbo(this.fboBloomA);
    this._destroyFbo(this.fboBloomB);
    this.fboScene = this._makeFbo(pw, ph);
    const bw = Math.max(32, pw >> 2);
    const bh = Math.max(32, ph >> 2);
    this.fboBloomA = this._makeFbo(bw, bh);
    this.fboBloomB = this._makeFbo(bw, bh);
    return effDpr;
  }

  /** Обновляет упакованные юниформы зон и источников света звёздных систем сектора. */
  syncSceneData(A, systems, starColors, isGM = false) {
    const { w: cw, h: ch } = atlasSize(A);
    const zones = (A?.zones || []).filter(z => (isGM || !z.gmOnly) && Array.isArray(z.poly) && z.poly.length >= 3);
    // Приоритет: пустота и варп-штормы, затем туманности/ксеносы/угрозы
    const pri = z => z.kind === "void" ? 4 : (z.kind === "warpstorm" || z.kind === "chaos") ? 3 : z.kind === "nebula" ? 2 : 1;
    const sortedZones = zones.slice().sort((a, b) => pri(b) - pri(a)).slice(0, MAX_ZONES);
    const placed = (systems || []).filter(s => s.pos && !s.lost);
    const visWorlds = (A?.worlds || []).filter(w => (isGM || !w.gmOnly) && Number.isFinite(w.x) && Number.isFinite(w.y) && !w.lost)
      .map(w => ({ pos: [w.x, w.y], key: !!w.key, capital: !!w.capital, prot: false, starClass: w.starClass || "yellowDwarf", role: w.role || "" }));
    const combined = [...placed, ...visWorlds];
    const blackHoles = combined.filter(bh => bh.starClass === "blackHole").slice(0, Math.max(0, MAX_ZONES - sortedZones.length));

    // Вычисляем подпись геометрии зон, чтобы не перестраивать SDF-текстуры без изменения вершин
    let sdfKey = `${cw}x${ch}`;
    for (let i = 0; i < sortedZones.length; i++) {
      const poly = sortedZones[i].poly;
      sdfKey += `|z${i}:`;
      for (let k = 0; k < poly.length; k++) sdfKey += `${Math.round(poly[k][0])},${Math.round(poly[k][1])};`;
    }
    for (let i = 0; i < blackHoles.length; i++) {
      sdfKey += `|b${i}:${Math.round(blackHoles[i].pos[0])},${Math.round(blackHoles[i].pos[1])}`;
    }

    const rebuildSdf = sdfKey !== this._zoneSdfKey;
    const layerStride = ZONE_SDF_SIZE * ZONE_SDF_SIZE;
    if (rebuildSdf) {
      this._zoneSdfKey = sdfKey;
      this._zoneObbCache = [];
      this._zoneSdfBuf.fill(0);
    }

    this._zoneCount = sortedZones.length;
    this._zoneIds = [];
    for (let i = 0; i < sortedZones.length; i++) {
      const z = sortedZones[i];
      const obb = rebuildSdf
        ? (this._zoneObbCache[i] = buildZoneSdfLayer(z.poly, cw, ch, this._zoneSdfBuf, i * layerStride, ZONE_SDF_SIZE))
        : this._zoneObbCache[i];
      const kindId = ZONE_KIND_ID[z.kind] || 5;
      const h = hashStr(z.id || z.name || String(i));
      const col = hexToRgb01(z.color || (kindId === 1 ? "#8b2f88" : kindId === 3 ? "#3e7aa8" : kindId === 4 ? "#5a9a3c" : kindId === 6 ? "#d4a84f" : "#b86428"));
      const zDens = Number.isFinite(Number(z.density)) ? Math.max(0.15, Math.min(2.2, Number(z.density))) : 1.0;
      this._zoneIds[i]            = z.id || "";
      this._zonePosRad[i * 4]     = obb.cx;
      this._zonePosRad[i * 4 + 1] = obb.cz;
      this._zonePosRad[i * 4 + 2] = obb.rx;
      this._zonePosRad[i * 4 + 3] = obb.ry;
      this._zoneMeta[i * 4]       = kindId;
      this._zoneMeta[i * 4 + 1]   = obb.rot;
      this._zoneMeta[i * 4 + 2]   = zDens;
      this._zoneMeta[i * 4 + 3]   = (h % 997) / 997;
      this._zoneCol[i * 3]        = col[0];
      this._zoneCol[i * 3 + 1]    = col[1];
      this._zoneCol[i * 3 + 2]    = col[2];
    }

    // Автоматический провал тьмы вокруг каждой Чёрной Дыры (например, «Пасть Безмолвия»), даже если зона пустоты скрыта или удалена!
    for (let bIdx = 0; bIdx < blackHoles.length; bIdx++) {
      const bh = blackHoles[bIdx];
      const idx = this._zoneCount++;
      const h = hashStr(bh.id || bh.name || "bh");
      const bhCx = bh.pos[0] - cw * 0.5;
      const bhCz = bh.pos[1] - ch * 0.5;
      const bhRx = Math.max(185, cw * 0.115);
      const bhRy = Math.max(145, ch * 0.125);
      const obb = rebuildSdf
        ? (this._zoneObbCache[idx] = buildCircleSdfLayer(bhCx, bhCz, bhRx, bhRy, -0.14, this._zoneSdfBuf, idx * layerStride, ZONE_SDF_SIZE))
        : this._zoneObbCache[idx];
      this._zoneIds[idx]            = "";
      this._zonePosRad[idx * 4]     = obb.cx;
      this._zonePosRad[idx * 4 + 1] = obb.cz;
      this._zonePosRad[idx * 4 + 2] = obb.rx;
      this._zonePosRad[idx * 4 + 3] = obb.ry;
      this._zoneMeta[idx * 4]       = 2;     // kind 2 = void abyss
      this._zoneMeta[idx * 4 + 1]   = obb.rot;
      this._zoneMeta[idx * 4 + 2]   = -1.0;  // <0 = встроенная тьма чёрной дыры (работает всегда)
      this._zoneMeta[idx * 4 + 3]   = (h % 997) / 997;
      this._zoneCol[idx * 3]        = 0.02;
      this._zoneCol[idx * 3 + 1]    = 0.03;
      this._zoneCol[idx * 3 + 2]    = 0.05;
    }
    if (rebuildSdf) this._zoneSdfDirty = true;

    const luminous = combined.filter(s => s.starClass !== "blackHole");
    const ranked = luminous.slice().sort((a, b) => ((b.capital ? 20 : 0) + (b.key ? 10 : 0) + (b.prot ? 3 : 0)) - ((a.capital ? 20 : 0) + (a.key ? 10 : 0) + (a.prot ? 3 : 0))).slice(0, MAX_LIGHTS);
    this._lightCount = ranked.length;
    const beacon = ranked.find(s => s.role === "beacon") || ranked.find(s => s.capital) || ranked[0] || null;
    if (beacon) {
      this._beaconPos[0] = beacon.pos[0] - cw * 0.5;
      this._beaconPos[1] = beacon.pos[1] - ch * 0.5;
      this._beaconPos[2] = (beacon.role === "beacon" || beacon.capital) ? 1.15 : 0.78;
    } else {
      this._beaconPos[2] = 0;
    }
    for (let i = 0; i < ranked.length; i++) {
      const s = ranked[i];
      const wx = s.pos[0] - cw * 0.5;
      const wz = s.pos[1] - ch * 0.5;
      const isKey = !!(s.key || s.capital);
      const col = hexToRgb01(starColors?.[s.starClass] || "#e9c46a");
      this._lightPos[i * 4]     = wx;
      this._lightPos[i * 4 + 1] = wz;
      this._lightPos[i * 4 + 2] = isKey ? 130 : 88;
      this._lightPos[i * 4 + 3] = isKey ? 0.95 : 0.48;
      this._lightCol[i * 3]     = col[0];
      this._lightCol[i * 3 + 1] = col[1];
      this._lightCol[i * 3 + 2] = col[2];
    }
  }

  /** Живое 60 FPS превью плотности отдельной зоны при перетягивании ползунка (без пересборки SDF). */
  setZoneDensityPreview(zoneId, density) {
    if (!zoneId || !this._zoneIds?.length) return false;
    const d = Math.max(0.15, Math.min(2.2, Number(density) || 1.0));
    let hit = false;
    for (let i = 0; i < this._zoneIds.length; i++) {
      if (this._zoneIds[i] === zoneId) {
        this._zoneMeta[i * 4 + 2] = d;
        hit = true;
      }
    }
    return hit;
  }

  _ensureStars(cw, ch, vis) {
    if (!this.gl) return;
    const key = `${cw}x${ch}:${vis.seed}:${vis.starDensity.toFixed(2)}:${vis.spiralGain.toFixed(2)}`;
    if (key === this.starKey) return;
    this.starKey = key;
    const built = buildStarFieldData(cw, ch, vis.seed, vis.starDensity, vis.spiralGain);
    this.starCount = built.count;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.starVbo);
    gl.bufferData(gl.ARRAY_BUFFER, built.data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /** Рендерит один кадр WebGL2-фона (или 2D-фоллбека, если WebGL2 недоступен). */
  render(cam, A, timeSec, dpr = 1, sectorName = "sector", opts = {}) {
    const vis = resolveVisualPalette(A?.visual, sectorName || A?.sectors?.[0]?.name || "sector");
    const eraRift = Number.isFinite(opts.eraRift) ? opts.eraRift : 1.0;
    const beaconMult = Number.isFinite(opts.beaconGain) ? opts.beaconGain : 1.0;
    const zonesOn = opts.zonesOn !== false;
    const gridOn = vis.grid && opts.gridOn !== false;
    const effDpr = this.resize(cam.vw, cam.vh, dpr);
    if (this.fallback2d || !this.gl || !this.progs) {
      this._renderFallback2D(cam, vis);
      return vis;
    }

    const gl = this.gl;
    const { w: cw, h: ch } = atlasSize(A);
    this._ensureStars(cw, ch, vis);
    const diskScale = Math.max(cw, ch) * 0.68;
    const aspect = cam.vw / cam.vh;

    // Обновляем 2D-array текстуру масок зон (SDF) только при изменении вершин полигонов
    if (this._zoneSdfDirty && this.zoneMaskTex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.zoneMaskTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, ZONE_SDF_SIZE, ZONE_SDF_SIZE, MAX_ZONES, gl.RED, gl.UNSIGNED_BYTE, this._zoneSdfBuf);
      this._zoneSdfDirty = false;
    }

    // 1. Рендер сцены в HDR offscreen FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboScene.fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.BLEND);
    gl.clearColor(vis.bgRgb[0], vis.bgRgb[1], vis.bgRgb[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // 1a. Объёмная туманность и зоны сектора
    const pg = this.progs.galaxy;
    gl.useProgram(pg.prog);
    gl.bindVertexArray(this.emptyVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.zoneMaskTex);
    gl.uniform1i(pg.u.uZoneMask, 0);
    gl.uniform3fv(pg.u.uCamEye, cam.eye);
    gl.uniform3fv(pg.u.uCamFwd, cam.forward);
    gl.uniform3fv(pg.u.uCamRight, cam.right);
    gl.uniform3fv(pg.u.uCamUp, cam.up);
    gl.uniform1f(pg.u.uAspect, aspect);
    gl.uniform1f(pg.u.uTanHalfY, cam.tanHalfY);
    gl.uniform1f(pg.u.uDiskScale, diskScale);
    gl.uniform1f(pg.u.uTime, timeSec);
    gl.uniform1f(pg.u.uSeed, vis.seed);
    gl.uniform1f(pg.u.uNebulaGain, vis.nebulaGain);
    gl.uniform1f(pg.u.uSpiralGain, vis.spiralGain);
    gl.uniform1f(pg.u.uEraRift, eraRift);
    gl.uniform1f(pg.u.uZonesOn, zonesOn ? 1.0 : 0.0);
    gl.uniform3f(pg.u.uBeaconPos, this._beaconPos[0], this._beaconPos[1], this._beaconPos[2] * beaconMult);
    gl.uniform3fv(pg.u.uBgColor, vis.bgRgb);
    gl.uniform3fv(pg.u.uCoreColor, vis.coreRgb);
    gl.uniform3fv(pg.u.uArmColor, vis.armRgb);
    gl.uniform3fv(pg.u.uRiftColor, vis.riftRgb);
    gl.uniform1i(pg.u.uZoneCount, this._zoneCount);
    if (this._zoneCount > 0) {
      gl.uniform4fv(pg.u.uZonePosRad, this._zonePosRad);
      gl.uniform4fv(pg.u.uZoneMeta, this._zoneMeta);
      gl.uniform3fv(pg.u.uZoneCol, this._zoneCol);
    }
    gl.uniform1i(pg.u.uLightCount, this._lightCount);
    if (this._lightCount > 0) {
      gl.uniform4fv(pg.u.uLightPos, this._lightPos);
      gl.uniform3fv(pg.u.uLightCol, this._lightCol);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 1b. Перспективная сетка (fwidth) + астролябия с градусными насечками
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    if (gridOn) {
      const pgr = this.progs.grid;
      gl.useProgram(pgr.prog);
      gl.bindVertexArray(this.emptyVao);
      gl.uniform3fv(pgr.u.uCamEye, cam.eye);
      gl.uniform3fv(pgr.u.uCamFwd, cam.forward);
      gl.uniform3fv(pgr.u.uCamRight, cam.right);
      gl.uniform3fv(pgr.u.uCamUp, cam.up);
      gl.uniform1f(pgr.u.uAspect, aspect);
      gl.uniform1f(pgr.u.uTanHalfY, cam.tanHalfY);
      gl.uniform2f(pgr.u.uAtlasSize, cw, ch);
      gl.uniform3fv(pgr.u.uGridColor, vis.gridRgb);
      gl.uniform1f(pgr.u.uCamDist, cam.dist);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 1c. Звёздное поле + 3 слоя параллакса + космическая пыль
    const ps = this.progs.star;
    gl.useProgram(ps.prog);
    gl.bindVertexArray(this.starVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.zoneMaskTex);
    gl.uniform1i(ps.u.uZoneMask, 0);
    gl.uniformMatrix4fv(ps.u.uViewProj, false, cam.viewProj);
    gl.uniform1f(ps.u.uDpr, effDpr);
    gl.uniform1f(ps.u.uTime, timeSec);
    gl.uniform3fv(ps.u.uStarTint, vis.starTintRgb);
    gl.uniform1i(ps.u.uZoneCount, this._zoneCount);
    if (this._zoneCount > 0) {
      gl.uniform4fv(ps.u.uZonePosRad, this._zonePosRad);
      gl.uniform4fv(ps.u.uZoneMeta, this._zoneMeta);
    }
    const drawCount = Math.max(2000, Math.round(this.starCount * this.starBudgetScale));
    gl.drawArrays(gl.POINTS, 0, Math.min(this.starCount, drawCount));

    // 1d. 3D GPU-анимация варп-переходов (тонкие плавные ленты Безье + HDR-импульсы под Bloom)
    if (this.warpRoutes && opts.routesOn !== false && opts.nodes) {
      this.warpRoutes.sync(A, opts.nodes, {
        isGM: !!opts.isGM,
        focusSysId: opts.focusSysId || "",
        selRouteId: opts.selRouteId || "",
        hovRouteId: opts.hovRouteId || ""
      });
      this.warpRoutes.render(cam, timeSec, opts.routesOpacity ?? 0.88);
    }

    // 1e. Крупные 3D-небесные тела систем (звёзды, чёрные дыры и главные планеты с кольцами) поверх маршрутов
    if (this.sectorBodies && opts.bodies?.length) {
      this.sectorBodies.render(cam, A, opts.bodies, timeSec, {
        activeEra: opts.activeEra,
        selId: opts.selBodyId || "",
        hovId: opts.hovBodyId || "",
        isGM: !!opts.isGM
      });
    }

    // 2. Bloom threshold -> ping-pong Gaussian blur
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVao);
    const bloomEnabled = vis.bloom > 0.02;
    if (bloomEnabled) {
      const pb = this.progs.bright;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboBloomA.fbo);
      gl.viewport(0, 0, this.fboBloomA.w, this.fboBloomA.h);
      gl.useProgram(pb.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboScene.tex);
      gl.uniform1i(pb.u.uScene, 0);
      gl.uniform1f(pb.u.uThreshold, 0.56);
      gl.uniform1f(pb.u.uKnee, 0.28);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const pbl = this.progs.blur;
      gl.useProgram(pbl.prog);
      gl.uniform1i(pbl.u.uTex, 0);
      const spread = 1.35;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboBloomB.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.fboBloomA.tex);
      gl.uniform2f(pbl.u.uDir, spread / this.fboBloomA.w, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboBloomA.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.fboBloomB.tex);
      gl.uniform2f(pbl.u.uDir, 0, spread / this.fboBloomA.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 3. Финальный композитинг (ACES + виньетка + дизеринг)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    const pc = this.progs.composite;
    gl.useProgram(pc.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fboScene.tex);
    gl.uniform1i(pc.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fboBloomA.tex);
    gl.uniform1i(pc.u.uBloom, 1);
    const zoomScale = Math.max(0.36, Math.min(0.88, cam.dist / 1450));
    gl.uniform1f(pc.u.uBloomGain, bloomEnabled ? vis.bloom * 0.24 * zoomScale : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    return vis;
  }

  /** Чистый 2D-фоллбек, если WebGL2 недоступен на устройстве игрока. */
  _renderFallback2D(cam, vis) {
    const ctx = this.ctx2d;
    if (!ctx) return;
    const w = this.width, h = this.height;
    ctx.fillStyle = vis.bgHex;
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w * 0.52, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    g.addColorStop(0, `${vis.coreHex}38`);
    g.addColorStop(0.45, `${vis.armHex}24`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rng = makeRng(vis.seed);
    ctx.fillStyle = vis.starTintHex;
    for (let i = 0; i < 420; i++) {
      const sx = ((rng() * w - cam.tx * 0.12) % w + w) % w;
      const sy = ((rng() * h - cam.tz * 0.12) % h + h) % h;
      const r = 0.5 + rng() * 1.3;
      ctx.globalAlpha = 0.25 + rng() * 0.65;
      ctx.fillRect(sx, sy, r, r);
    }
    ctx.globalAlpha = 1;
  }

  /** Дискретная адаптивная подстройка бюджета частиц и DPR с гистерезисом (исключает пересоздание HDR FBO на каждом кадре). */
  reportFrameMs(ms) {
    const TIERS = [0.75, 1.0, 1.25];
    const now = performance.now();
    if (ms > 26) {
      this._slowFrames = (this._slowFrames || 0) + 1;
      this._fastFrames = 0;
      this.starBudgetScale = Math.max(0.45, this.starBudgetScale - 0.10);
      if (this._slowFrames >= 6) {
        this._slowFrames = 0;
        const curIdx = TIERS.findIndex(t => this.dprCap <= t + 0.01);
        const idx = curIdx < 0 ? TIERS.length - 1 : curIdx;
        if (idx > 0) {
          this.dprCap = TIERS[idx - 1];
          this._lastDprChangeAt = now;
        }
      }
    } else if (ms < 14) {
      this._slowFrames = 0;
      this._fastFrames = (this._fastFrames || 0) + 1;
      if (this.starBudgetScale < 1.0) this.starBudgetScale = Math.min(1.0, this.starBudgetScale + 0.03);
      if (this._fastFrames >= 90 && (!this._lastDprChangeAt || now - this._lastDprChangeAt >= 2500)) {
        this._fastFrames = 0;
        const curIdx = TIERS.findIndex(t => this.dprCap <= t + 0.01);
        const idx = curIdx < 0 ? TIERS.length - 1 : curIdx;
        if (idx < TIERS.length - 1) {
          this.dprCap = TIERS[idx + 1];
          this._lastDprChangeAt = now;
        }
      }
    } else {
      this._slowFrames = 0;
      this._fastFrames = 0;
    }
  }

  dispose() {
    this.disposed = true;
    this.canvas.removeEventListener("webglcontextlost", this._onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this._onContextRestored);
    const gl = this.gl;
    if (!gl) return;
    this._destroyFbo(this.fboScene);
    this._destroyFbo(this.fboBloomA);
    this._destroyFbo(this.fboBloomB);
    if (this.progs) {
      for (const p of Object.values(this.progs)) gl.deleteProgram(p.prog);
    }
    if (this.warpRoutes) { this.warpRoutes.dispose(); this.warpRoutes = null; }
    if (this.sectorBodies) { this.sectorBodies.dispose(); this.sectorBodies = null; }
    if (this.emptyVao) gl.deleteVertexArray(this.emptyVao);
    if (this.starVao) gl.deleteVertexArray(this.starVao);
    if (this.starVbo) gl.deleteBuffer(this.starVbo);
    if (this.zoneMaskTex) { gl.deleteTexture(this.zoneMaskTex); this.zoneMaskTex = null; }
    this.gl = null;
  }
}
