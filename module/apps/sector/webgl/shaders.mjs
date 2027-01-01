// module/apps/sector/webgl/shaders.mjs
// GLSL ES 3.00 шейдеры 3D-гололита сектора (галактика/зоны, сетка, звёзды, Bloom/ACES) и компилятор программ.

export const MAX_ZONES = 32;
export const MAX_LIGHTS = 40;

export const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const DEFAULT_ZONE_DENSITY_HEADER = `
          bool isIntrinsicBh = (mt.z < 0.0);
          if (uZonesOn <= 0.5 && !isIntrinsicBh) continue;
          float zDens = isIntrinsicBh ? 1.0 : clamp(mt.z, 0.15, 2.20);`;

const DEFAULT_TERRITORY_BRANCH = `
          if (kind == 6) {
            float tIn = (1.0 - smoothstep(-0.07, 0.03, sdf)) * grazing;
            float tRim = smoothstep(-0.20, -0.02, sdf) * (1.0 - smoothstep(0.0, 0.05, sdf)) * grazing;
            float tStr = clamp(zDens, 0.15, 2.0);
            zEmit += uZoneCol[z] * (tIn * 0.038 + tRim * 0.13) * tStr;
            continue;
          }`;

export function buildGalaxyFS({
  zoneDensityHeader = DEFAULT_ZONE_DENSITY_HEADER,
  territoryBranch = DEFAULT_TERRITORY_BRANCH
} = {}) {
  return `#version 300 es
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
uniform float uMoveLod;
uniform vec3 uBeaconPos; // xy = world pos, z = gain
uniform vec3 uBgColor;
uniform vec3 uCoreColor;
uniform vec3 uArmColor;
uniform vec3 uRiftColor;

uniform int uZoneCount;
uniform vec4 uZonePosRad[${MAX_ZONES}];
uniform vec4 uZoneMeta[${MAX_ZONES}];
uniform vec3 uZoneCol[${MAX_ZONES}];
uniform float uZoneLayer[${MAX_ZONES}];
uniform highp sampler2DArray uZoneMask;
uniform sampler2D uNoise2D;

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
  return texture(uNoise2D, (i + u + 0.5) * (1.0 / 256.0)).r;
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

float fbm2(vec2 p) {
  float v = 0.58 * vnoise(p);
  p = mat2(0.80, -0.60, 0.60, 0.80) * p * 2.06 + vec2(17.1, 31.7);
  return v + 0.30 * vnoise(p);
}

float ridgedFbm2(vec2 p) {
  float n1 = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
  p = mat2(0.80, -0.60, 0.60, 0.80) * p * 2.14 + vec2(11.3, 23.9);
  float n2 = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
  return 0.60 * n1 * n1 + 0.32 * n2 * n2;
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

  float skyGrad = clamp(0.5 + rd.y * 0.45, 0.0, 1.0);
  vec3 bgBase = mix(uBgColor * 0.62, uBgColor * 1.12, skyGrad);

  float seedAng = fract(uSeed * 0.00137) * 6.28318;
  vec2 seedOff = vec2(fract(uSeed * 0.0193) * 37.0, fract(uSeed * 0.0317) * 41.0);
  float tAnim = uTime * 0.014;

  // Parallax deep-sky Milky Way band so horizons stay cosmic instead of flat black
  float cSky = cos(seedAng + 0.42), sSky = sin(seedAng + 0.42);
  vec2 skyDir = vec2(rd.x * cSky - rd.z * sSky, rd.x * sSky + rd.z * cSky);
  float bandLat = abs(rd.y * 0.86 + skyDir.y * 0.34);
  float mwEnv = exp(-bandLat * bandLat * 4.4);
  if (mwEnv > 0.015 && uNebulaGain > 0.005) {
    float mwCloud = fbm2(skyDir * 3.4 + seedOff * 0.35 + vec2(rd.y * 2.1, -rd.y * 1.4));
    float mwLane = smoothstep(0.30, 0.74, fbm2(skyDir * 6.2 - seedOff * 0.22));
    bgBase += mix(uArmColor * 0.24, uCoreColor * 0.14, mwCloud) * mwEnv * (0.46 + mwCloud * 0.74) * (1.0 - mwLane * 0.45) * clamp(uNebulaGain, 0.0, 1.0);
  }

  if (rd.y < -0.012) {
    float invDy = 1.0 / rd.y;
    float grazing = smoothstep(0.015, 0.16, -rd.y);

    float tPlane = -ro.y * invDy;
    if (tPlane > 8.0 && tPlane < uDiskScale * 9.0) {
      vec2 hitXZ = (ro + rd * tPlane).xz;

      vec2 p = hitXZ / uDiskScale;
      vec2 g = p - vec2(0.06, -0.05);
      float r = length(g);
      if (uNebulaGain > 0.005 && r < 1.38) {
        float radialEnv = exp(-r * r * 2.45) * (1.0 - smoothstep(0.28, 1.34, r));
        float ang = atan(g.y, g.x) + seedAng;
        float twist = log(r + 0.20) * (2.75 * max(0.18, uSpiralGain));
        float armWave1 = 0.5 + 0.5 * cos(2.0 * (ang + twist));
        float armWave2 = 0.5 + 0.5 * cos(3.0 * (ang + twist * 0.84) + 1.5);
        float armMask = mix(
          0.46,
          pow(max(1e-4, armWave1), 2.15) * 0.90 + pow(max(1e-4, armWave2), 2.55) * 0.40,
          clamp(uSpiralGain, 0.0, 1.0)
        );
        vec2 nUv = g * 3.45 + seedOff + vec2(tAnim, -tAnim * 0.65);
        vec2 dWarpUv = vec2(fbm(nUv * 1.25), fbm(nUv * 1.25 + vec2(5.2, 1.3)));
        float nCloud = fbm(nUv + dWarpUv * 1.10);
        float nFine = ridgedFbm(nUv * 2.95 - dWarpUv * 0.85);
        float dustLane = smoothstep(0.32, 0.74, nCloud * 0.56 + dWarpUv.x * 0.44);

        float coreGlow = exp(-r * r * 11.5) * (0.44 + 0.56 * nCloud);
        float wisp = smoothstep(0.34, 0.86, nCloud * 0.46 + nFine * 0.56);
        float nebulaDens = radialEnv * armMask * wisp * mix(1.0, 0.10, dustLane * 0.86);

        vec3 galCol = mix(uArmColor * 0.88, uCoreColor * 1.12, clamp(coreGlow * 1.48 + nFine * 0.30, 0.0, 1.0));
        vec3 emit = galCol * (nebulaDens * 0.42 + coreGlow * 0.28) * uNebulaGain * 1.04 * grazing;
        float ext = (nebulaDens * 0.26 + dustLane * 0.58 * radialEnv) * 0.90 * grazing;
        accum += trans * emit;
        trans *= exp(-ext);
      }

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

      float voidCut = 1.0;
      if (uZoneCount > 0) {
        vec3 zEmit = vec3(0.0);
        float zExt = 0.0;
        for (int z = 0; z < ${MAX_ZONES}; z++) {
          if (z >= uZoneCount) break;
          vec4 mt = uZoneMeta[z];${zoneDensityHeader}
          vec4 pr = uZonePosRad[z];
          vec2 rad = max(pr.zw, vec2(20.0));
          float maxR = length(rad);
          vec2 dp = hitXZ - pr.xy;
          if (abs(dp.x) > maxR || abs(dp.y) > maxR) continue;
          float ca = cos(mt.y), sa = sin(mt.y);
          vec2 lp = vec2(dp.x * ca + dp.y * sa, -dp.x * sa + dp.y * ca);
          vec2 q = lp / rad;
          if (abs(q.x) > 1.0 || abs(q.y) > 1.0) continue;

          float sdf = (0.5 - texture(uZoneMask, vec3(q * 0.5 + 0.5, uZoneLayer[z])).r) * 2.0;
          if (sdf > 0.65) continue;

          int kind = int(mt.x + 0.5);${territoryBranch}
          if (kind == 2) {
            float vCut = isIntrinsicBh ? 0.68 : clamp(0.68 * zDens, 0.10, 0.72);
            voidCut *= 1.0 - (1.0 - smoothstep(-0.42, 0.45, sdf)) * vCut;
          }

          float isoRad = clamp(min(rad.x, rad.y) * 1.45, 52.0, max(220.0, uDiskScale * 0.16));
          vec2 wq = lp / isoRad;
          vec2 zUv = wq * 2.15 + vec2(mt.w * 7.3, mt.w * 11.7);
          vec2 zDom = (kind == 1 || kind == 3)
            ? vec2(fbm2(zUv), fbm2(zUv + vec2(4.7, 2.3)))
            : vec2(0.0);
          float zWarp = (kind == 1 || kind == 3)
            ? fbm2(zUv + zDom * 0.95 + vec2(tAnim * 1.5, -tAnim * 1.1))
            : fbm2(zUv + vec2(tAnim * 0.5, -tAnim * 0.4));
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
            float arc = ridgedFbm2(swUv * 3.05 - vec2(uTime * 0.09, -uTime * 0.07));
            float crack = pow(max(1e-4, clamp(fil, 0.0, 1.0)), 2.8) + pow(max(1e-4, clamp(arc, 0.0, 1.0)), 4.4) * 0.65;
            float veinLo = mix(0.48, 0.14, clamp(zDens * 0.52, 0.0, 1.0));
            float vein = smoothstep(veinLo, 0.82, fil);
            float darkSmoke = smoothstep(0.22, 0.72, zWarp);
            vec3 riftHi = mix(uZoneCol[z] * 1.62, uRiftColor * 1.45, 0.34);
            vec3 stormCol = mix(uZoneCol[z] * 0.58, riftHi, vein);
            stormCol = mix(stormCol, vec3(1.0, 0.86, 0.96), clamp(crack * 0.72, 0.0, 1.0));
            float stormPulse = 0.88 + 0.12 * sin(uTime * 0.45 + mt.w * 6.283);
            zEmit += stormCol * (vein * 0.08 + crack * 0.30) * stormPulse * mask * riftScale * zDens;
            zExt += mask * (0.34 + darkSmoke * 0.72 * riftScale) * pow(zDens, 0.88);
          } else if (kind == 2) {
            float dVoid = sdf + (zWarp - 0.5) * 0.62;
            float absMask = (1.0 - smoothstep(-0.46, 0.42, dVoid)) * grazing;
            float edgeFeather = smoothstep(0.0, 0.44, absMask);
            float vStr = isIntrinsicBh ? 1.0 : clamp(zDens, 0.20, 1.85);
            zExt += edgeFeather * absMask * (2.2 * vStr);
            float rim = (1.0 - smoothstep(0.04, 0.44, dVoid)) * smoothstep(-0.32, 0.18, dVoid) * grazing;
            vec3 rimCol = vec3(0.24, 0.14, 0.44);
            zEmit += rimCol * rim * (0.14 + 0.12 * zWarp) * vStr;
          } else if (kind == 3) {
            float ridge1 = ridgedFbm(zUv * 2.25 + zDom * 1.05 + vec2(tAnim * 0.65));
            float dustZ = smoothstep(0.32, 0.76, fbm(zUv * 3.8 + zDom * 1.10));
            float nLo = mix(0.50, 0.20, clamp(zDens * 0.50, 0.0, 1.0));
            float wisps = smoothstep(nLo, 0.88, ridge1 * 0.74 + zWarp * 0.26) * mix(1.0, 0.22, dustZ);
            vec3 nebCol = mix(uZoneCol[z] * 0.62, uZoneCol[z] * 1.48 + vec3(0.14, 0.24, 0.34), wisps);
            zEmit += nebCol * mask * (0.03 + wisps * 0.16) * zDens;
            zExt += mask * (0.18 + dustZ * 0.34) * pow(zDens, 0.85);
          } else if (kind == 4) {
            float wispX = smoothstep(0.38, 0.88, fbm(zUv * 2.1 - vec2(tAnim)));
            zEmit += uZoneCol[z] * mask * (0.01 + wispX * 0.075) * zDens;
          } else if (kind == 5) {
            float hzRim = smoothstep(-0.14, -0.01, sdf) * (1.0 - smoothstep(0.0, 0.09, sdf)) * grazing;
            zEmit += uZoneCol[z] * (mask * 0.018 + hzRim * 0.06) * zDens;
          }
        }
        accum = accum * exp(-zExt * 1.15) + zEmit;
        trans *= exp(-zExt * 1.35);
      }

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

    float auroraFade = 1.0 - smoothstep(0.68, 0.90, -rd.y);
    if (uZonesOn > 0.5 && uZoneCount > 0 && auroraFade > 0.01) {
      float auroraH = uDiskScale * 0.085;
      float tTop = max(8.0, (auroraH - ro.y) * invDy);
      float tBot = (-uDiskScale * 0.008 - ro.y) * invDy;
      if (tBot > tTop && tTop < uDiskScale * 9.0) {
        vec2 pTop = (ro + rd * tTop).xz;
        vec2 pBot = (ro + rd * tBot).xz;
        float yTop = ro.y + rd.y * tTop;
        float yBot = ro.y + rd.y * tBot;
        float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float subJit = ign;
        vec3 auroraEmit = vec3(0.0);

        for (int z = 0; z < ${MAX_ZONES}; z++) {
          if (z >= uZoneCount) break;
          vec4 mt = uZoneMeta[z];
          int kind = int(mt.x + 0.5);
          if (kind != 1 && kind != 3 && kind != 4) continue;
          vec4 pr = uZonePosRad[z];
          vec2 rad = max(pr.zw, vec2(20.0));
          float maxR = length(rad);
          vec2 dTop = pTop - pr.xy;
          vec2 dBot = pBot - pr.xy;
          if (min(dTop.x, dBot.x) > maxR || max(dTop.x, dBot.x) < -maxR || min(dTop.y, dBot.y) > maxR || max(dTop.y, dBot.y) < -maxR) continue;
          float ca = cos(mt.y), sa = sin(mt.y);
          vec2 qTop = vec2(dTop.x * ca + dTop.y * sa, -dTop.x * sa + dTop.y * ca) / rad;
          vec2 qBot = vec2(dBot.x * ca + dBot.y * sa, -dBot.x * sa + dBot.y * ca) / rad;
          vec2 qSeg = qBot - qTop;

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
          float isoRad = clamp(zMinor * 1.45, 52.0, max(220.0, uDiskScale * 0.16));
          float aspectZ = max(rad.x, rad.y) / max(1.0, zMinor);
          float swirlMix = 1.0 - smoothstep(1.35, 2.35, aspectZ);
          float zDensA = clamp(abs(mt.z), 0.15, 2.20);
          float sizeH = clamp(zMinor / (uDiskScale * 0.115), 0.36, 1.0);
          float hScale = ((kind == 4) ? 0.72 : 1.0) * sizeH * clamp(0.68 + zDensA * 0.30, 0.70, 1.32);
          float ds = spanU * (1.45 / 5.0) * (uMoveLod > 0.5 ? 1.6667 : 1.0) * zDensA * grazing * auroraFade;
          float ribLo = mix(0.42, 0.18, clamp(zDensA * 0.50, 0.0, 1.0));
          float riftScale = (kind == 1) ? clamp(uEraRift, 0.16, 1.65) : 1.0;
          vec2 zSeed = vec2(mt.w * 7.3, mt.w * 11.7);

          for (int s = 0; s < 5; s++) {
            if (uMoveLod > 0.5 && (s == 1 || s == 3)) continue;
            float u = mix(u0, u1, (float(s) + subJit) / 5.0);
            float yFrac = clamp(mix(yTop, yBot, u) / auroraH, 0.0, 1.0);
            vec2 q = mix(qTop, qBot, u);
            float sdfA = (0.5 - texture(uZoneMask, vec3(q * 0.5 + 0.5, uZoneLayer[z])).r) * 2.0;
            if (sdfA > 0.45) continue;

            vec2 wq = (q * rad) / isoRad;
            float baseN = vnoise(wq * 2.35 + zSeed + vec2(tAnim * 0.55, 0.0));
            float hVar = (0.50 + 0.50 * baseN) * hScale;
            float hNorm = yFrac / max(0.22, hVar);
            if (hNorm >= 1.0) continue;

            float vProf = smoothstep(0.0, 0.12, hNorm) * (1.0 - smoothstep(0.18, 1.0, hNorm));
            float radMask = 1.0 - smoothstep(-0.30, 0.22, sdfA + (baseN - 0.5) * 0.32);
            if (radMask <= 0.002) continue;

            float w = vProf * radMask * ds;
            if (kind == 1) {
              float wLen = length(wq);
              float swA = atan(wq.y, wq.x) + (0.62 / (wLen + 0.65)) + uTime * 0.035;
              vec2 vA = vec2(cos(swA), sin(swA)) * (wLen * 1.75);
              vec2 fA = wq * vec2(1.85, 2.05) + vec2(uTime * 0.035, 0.0);
              vec2 pA = mix(fA, vA, swirlMix) + zSeed + vec2(uTime * 0.018, -yFrac * 0.02);
              float swN = fbm2(pA * 1.35);
              float veinA = smoothstep(ribLo, 0.88, ridgedFbm2(pA * 1.55 + vec2(swN * 0.55)));
              float coreRib = pow(max(1e-4, veinA), 2.4);
              vec3 riftHiA = mix(uZoneCol[z] * 1.52, uRiftColor * 1.42, 0.34);
              vec3 aCol = mix(uZoneCol[z] * 0.68, riftHiA, veinA);
              aCol = mix(aCol, vec3(1.0, 0.86, 0.96), coreRib * 0.38 * (1.0 - hNorm * 0.7));
              auroraEmit += aCol * (veinA * 0.22 + coreRib * 0.38) * w * riftScale;
            } else if (kind == 3) {
              vec2 pN = wq * vec2(2.35, 2.15) + zSeed + vec2(tAnim * 0.85, -tAnim * 0.55);
              float rib = smoothstep(ribLo, 0.86, fbm2(pN * 1.25) * 0.65 + ridgedFbm2(pN * 1.65) * 0.45);
              float coreRib = pow(max(1e-4, rib), 2.0);
              vec3 aCol = mix(uZoneCol[z] * 0.66, uZoneCol[z] * 1.44 + vec3(0.14, 0.26, 0.38), rib);
              aCol = mix(aCol, vec3(0.78, 0.95, 1.0), coreRib * 0.30 * (1.0 - hNorm * 0.65));
              auroraEmit += aCol * (rib * 0.24 + coreRib * 0.34) * w;
            } else {
              vec2 pX = wq * vec2(2.35, 2.15) + zSeed + vec2(-tAnim * 0.70, tAnim * 0.48);
              float rib = smoothstep(ribLo, 0.86, fbm2(pX * 1.25) * 0.65 + ridgedFbm2(pX * 1.65) * 0.45);
              float coreRib = pow(max(1e-4, rib), 2.0);
              vec3 aCol = mix(uZoneCol[z] * 0.72, uZoneCol[z] * 1.42 + vec3(0.10, 0.24, 0.12), rib);
              auroraEmit += aCol * (0.02 + rib * 0.22 + coreRib * 0.20) * w;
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
}

export const GRID_FS = `#version 300 es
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
uniform float uTime;

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfY) + uCamUp * (ndc.y * uTanHalfY));
  if (rd.y >= -0.002) discard;
  float t = -uCamEye.y / rd.y;
  if (t <= 0.0 || t > uCamDist * 8.5) discard;

  vec2 p = (uCamEye + rd * t).xz;
  vec2 halfA = uAtlasSize * 0.5;
  vec2 normP = p / max(halfA, vec2(200.0));
  float radFade = 1.0 - smoothstep(0.68, 1.85, length(normP));
  if (radFade <= 0.002) discard;

  float r = length(p);
  float rUnit = max(uAtlasSize.x, uAtlasSize.y) * 0.56;
  float r0 = rUnit * 0.18;
  float r1 = rUnit * 0.36;
  float r2 = rUnit * 0.54;
  float r3 = rUnit * 0.74;
  float rOuter = rUnit * 0.90;
  float rBezel = rOuter + max(28.0, rUnit * 0.025);
  float fwR = max(fwidth(r), 0.6);

  float ring0 = 1.0 - clamp(abs(r - r0) / (fwR * 1.2), 0.0, 1.0);
  float ring1 = 1.0 - clamp(abs(r - r1) / (fwR * 1.25), 0.0, 1.0);
  float ring2 = 1.0 - clamp(abs(r - r2) / (fwR * 1.3), 0.0, 1.0);
  float ring3 = 1.0 - clamp(abs(r - r3) / (fwR * 1.3), 0.0, 1.0);
  float ringOuter = 1.0 - clamp(abs(r - rOuter) / (fwR * 1.45), 0.0, 1.0);
  float ringBezel = 1.0 - clamp(abs(r - rBezel) / (fwR * 1.35), 0.0, 1.0);
  float plateCut = 1.0 - smoothstep(rBezel + 4.0, rBezel + 42.0, r);

  float ang = atan(p.y, p.x);
  // Тонкие 2.5° градусные деления на внешнем кольце [rOuter..rBezel]
  float fineStep = 0.04363323;
  float fineCell = abs(fract(ang / fineStep + 0.5) - 0.5);
  float fwFine = max(fwidth(ang / fineStep), 0.015);
  float fineLine = 1.0 - clamp(fineCell / (fwFine * 1.15), 0.0, 1.0);
  float bandMask = smoothstep(rOuter - 2.0, rOuter + 2.0, r) * (1.0 - smoothstep(rBezel - 2.0, rBezel + 2.0, r));
  float fineTicks = fineLine * bandMask;

  // 24 радиальных спицы астролябии (каждые 15°) + 45° отметки на ободе
  float spokeStep = 0.26179939;
  float spokeCell = abs(fract(ang / spokeStep + 0.5) - 0.5);
  float fwSpoke = max(fwidth(ang / spokeStep), 0.01);
  float spokeLine = 1.0 - clamp(spokeCell / (fwSpoke * 1.2), 0.0, 1.0);
  float spokeRadial = smoothstep(r0 * 0.55, r0, r) * (1.0 - smoothstep(rBezel - 2.0, rBezel + 4.0, r));
  float majStep = 0.78539816;
  float isMajTick = 1.0 - smoothstep(0.05, 0.14, abs(fract(ang / majStep + 0.5) - 0.5));
  float majRimBand = smoothstep(rOuter - 8.0, rOuter, r) * (1.0 - smoothstep(rBezel + 6.0, rBezel + 14.0, r));
  float spokes = spokeLine * spokeRadial;

  // Выраженные кардинальные оси (0/90/180/270)
  float fwX = max(fwidth(p.x), 0.6);
  float fwZ = max(fwidth(p.y), 0.6);
  float axisLenFade = 1.0 - smoothstep(rBezel * 0.96, rBezel + 26.0, r);
  float axisX = (1.0 - clamp(abs(p.y) / (fwZ * 1.35), 0.0, 1.0)) * axisLenFade;
  float axisZ = (1.0 - clamp(abs(p.x) / (fwX * 1.35), 0.0, 1.0)) * axisLenFade;

  float gridStep = max(400.0, max(uAtlasSize.x, uAtlasSize.y) * 0.2);
  vec2 gMajor = p / gridStep;
  vec2 fwMaj = max(fwidth(gMajor), vec2(0.0005));
  vec2 dMaj = abs(fract(gMajor - 0.5) - 0.5) / fwMaj;
  float lnMaj = 1.0 - min(min(dMaj.x, dMaj.y), 1.0);

  float sweepAng = fract((ang - uTime * 0.18) / 6.2831853);
  float sweepWedge = smoothstep(0.84, 0.985, sweepAng) * (1.0 - smoothstep(0.985, 1.0, sweepAng)) * (1.0 - smoothstep(rOuter * 0.92, rBezel + 12.0, r));

  float rings = ring0 * 0.065 + ring1 * 0.075 + ring2 * 0.085 + ring3 * 0.095 + ringOuter * 0.30 + ringBezel * 0.26;
  float bezelGlow = bandMask * 0.038 * plateCut;
  float alpha = (rings + bezelGlow + fineTicks * 0.22 + spokes * 0.055 + majRimBand * spokeLine * isMajTick * 0.24 + (axisX + axisZ) * 0.085 + lnMaj * 0.018 + sweepWedge * 0.065) * radFade;
  float grazing = smoothstep(0.02, 0.28, -rd.y);
  alpha *= grazing;
  if (alpha < 0.002) discard;

  vec3 astroCol = mix(uGridColor, vec3(0.56, 0.78, 0.92), 0.44);
  outColor = vec4(astroCol * alpha * 1.12, clamp(alpha, 0.0, 0.80));
}
`;

export const STAR_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aAttr; // x: size (neg = dust wisp), y: temp [0..1], z: seed [0..1]
layout(location = 2) in float aZoneAtten;

uniform mat4 uViewProj;
uniform float uDpr;
uniform float uTime;
uniform vec3 uStarTint;

out vec3 vColor;
out float vAlpha;
out float vKind;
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

  float zoneAtten = aZoneAtten;

  float rawSz = aAttr.x;
  float seed = aAttr.z;
  if (rawSz < 0.0) {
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

  float energy = (clamped < minPt) ? pow(max(1e-4, clamped / minPt), 1.35) : 1.0;
  // A tiny Gaussian can fall between pixel centres when the camera moves.
  // Spread it over a few samples while preserving total additive light.
  float point = max(clamped, minPt);
  gl_PointSize = max(point, mix(4.32, 2.95, brightTail));
  float gain = point / gl_PointSize;

  float twinkle = 0.86 + 0.14 * sin(uTime * (1.2 + seed * 2.8) + seed * 62.83);
  vColor = mix(starPalette(aAttr.y), uStarTint, 0.24) * (1.34 + brightTail * 1.72);
  vAlpha = clamp((0.52 + seed * 0.70 + brightTail * 0.74) * energy * twinkle * zoneAtten, 0.0, 1.90) * gain * gain;
  vHalo = brightTail;
}
`;

export const STAR_FS = `#version 300 es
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
  float i = (core + spike) * vAlpha * 1.28;
  outColor = vec4(vColor * i, i);
}
`;

export const COPY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;

void main() {
  outColor = texture(uTex, vUv);
}
`;

export const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform vec2 uSceneUvScale;
uniform float uThreshold;
uniform float uKnee;

void main() {
  vec3 c = texture(uScene, vUv * uSceneUvScale).rgb;
  float br = max(max(c.r, c.g), c.b);
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = (soft * soft) / max(4.0 * uKnee, 1e-4);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  outColor = vec4(c * max(contrib, 0.0), 1.0);
}
`;

export const BLUR_FS = `#version 300 es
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

export const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uBloomGain;
uniform vec2 uTexelSize;
uniform vec2 uSceneUvScale;
uniform float uTacMode;
uniform float uTime;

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
  vec2 maxUv = max(vec2(0.0), uSceneUvScale - uTexelSize * 0.5);
  vec2 suv = clamp(vUv * uSceneUvScale, vec2(0.0), maxUv);
  vec3 c = texture(uScene, suv).rgb;
  vec3 n = texture(uScene, min(suv + vec2(0.0, uTexelSize.y), maxUv)).rgb;
  vec3 s = texture(uScene, max(suv - vec2(0.0, uTexelSize.y), vec2(0.0))).rgb;
  vec3 e = texture(uScene, min(suv + vec2(uTexelSize.x, 0.0), maxUv)).rgb;
  vec3 w = texture(uScene, max(suv - vec2(uTexelSize.x, 0.0), vec2(0.0))).rgb;
  vec3 mn = min(c, min(min(n, s), min(e, w)));
  vec3 mx = max(c, max(max(n, s), max(e, w)));
  float sharpW = clamp(min(mn.g, 1.0 - min(mx.g, 1.0)) / max(mx.g, 0.04), 0.0, 1.0) * 0.34;
  vec3 sharpScene = max(vec3(0.0), c + (c * 4.0 - (n + s + e + w)) * sharpW * 0.42);
  vec3 hdr = sharpScene + texture(uBloom, vUv).rgb * uBloomGain;
  vec3 mapped = acesFilm(hdr * 1.06);
  float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  mapped = mix(vec3(luma), mapped, 1.10);
  if (uTacMode > 0.01) {
    vec3 tacTint = mapped * vec3(0.92, 0.98, 1.06) + vec3(0.06, 0.18, 0.22) * smoothstep(0.12, 0.85, luma);
    vec3 tacRim = vec3(0.95, 0.74, 0.34) * smoothstep(0.45, 0.96, luma) * 0.22;
    float scan = 0.93 + 0.07 * sin(gl_FragCoord.y * 2.3 + uTime * 2.2);
    float sweep = 1.0 + 0.09 * exp(-abs(fract(vUv.y - uTime * 0.08) - 0.5) * 32.0);
    vec3 tacCol = mix(mapped, (tacTint + tacRim) * scan * sweep, 0.56);
    mapped = mix(mapped, tacCol, clamp(uTacMode, 0.0, 1.0));
  }
  vec2 dv = (vUv - 0.5) * vec2(1.18, 1.08);
  float vig = 1.0 - smoothstep(0.48, 0.98, length(dv)) * 0.34;
  mapped *= vig;
  float d = (ditherHash(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(clamp(mapped + d, 0.0, 1.0), 1.0);
}
`;

export function compileShader(gl, type, src) {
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

export function createProgram(gl, vsSrc, fsSrc, uniformNames = []) {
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

function beginShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  return sh;
}

export function startProgramBatch(gl, specs, parallel = false) {
  const ext = parallel && gl.getExtension?.("KHR_parallel_shader_compile");
  // 1. Компилируем все вершинные/фрагментные шейдеры и линкуем программы в одном пакете,
  // чтобы ANGLE / KHR_parallel_shader_compile компилировал их параллельно на фоновых потоках GPU-драйвера.
  const pending = specs.map(([key, vsSrc, fsSrc, uniformNames]) => {
    const vs = beginShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = beginShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    return { key, vs, fs, prog, uniformNames };
  });
  // LINK_STATUS может ждать драйвер сотни миллисекунд. Пока нет готовности,
  // не запрашиваем ни статус линковки, ни расположение uniform-переменных.
  return {
    poll() {
      if (ext && pending.some(p => !gl.getProgramParameter(p.prog, ext.COMPLETION_STATUS_KHR))) return null;
      return finalizeProgramBatch(gl, pending);
    },
    cancel({afterLink=false} = {}) {
      if (!afterLink || !ext || !pending.length) return releaseBatch(gl, pending);
      // ANGLE may still query the link status internally. Deleting the program
      // before that query completes leaves INVALID_VALUE on a reused canvas.
      const retired = pending.splice(0);
      const deadline = Date.now() + 5000;
      const release = () => {
        if (gl.isContextLost?.()) return;
        if (Date.now() < deadline && retired.some(p => !gl.getProgramParameter(p.prog, ext.COMPLETION_STATUS_KHR))) {
          setTimeout(release, 32);
          return;
        }
        releaseBatch(gl, retired);
      };
      release();
    }
  };
}

function releaseBatch(gl, pending) {
  for (const item of pending) {
    if (item.vs) gl.deleteShader(item.vs);
    if (item.fs) gl.deleteShader(item.fs);
    if (item.prog) gl.deleteProgram(item.prog);
  }
  pending.length = 0;
}

function finalizeProgramBatch(gl, pending) {
  // Проверяем статус линковки и собираем uniform-локации одним проходом в конце.
  const out = {};
  try {
    for (const item of pending) {
      const ok = gl.getProgramParameter(item.prog, gl.LINK_STATUS);
      if (!ok) {
        const vsOk = gl.getShaderParameter(item.vs, gl.COMPILE_STATUS);
        const fsOk = gl.getShaderParameter(item.fs, gl.COMPILE_STATUS);
        const log = (!vsOk && gl.getShaderInfoLog(item.vs))
          || (!fsOk && gl.getShaderInfoLog(item.fs))
          || gl.getProgramInfoLog(item.prog)
          || `program link error (${item.key})`;
        throw new Error(log);
      }
      gl.deleteShader(item.vs);
      gl.deleteShader(item.fs);
      item.vs = null;
      item.fs = null;
      const u = {};
      for (const name of item.uniformNames) u[name] = gl.getUniformLocation(item.prog, name);
      out[item.key] = { prog: item.prog, u };
    }
    pending.length = 0;
    return out;
  } catch (err) {
    releaseBatch(gl, pending);
    throw err;
  }
}

export function startHololithPrograms(gl, galaxyOpts = {}, extra = [], parallel = false) {
  const galaxyFs = buildGalaxyFS(galaxyOpts);
  return startProgramBatch(gl, [
    ["galaxy", FULLSCREEN_VS, galaxyFs, [
      "uCamEye", "uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY",
      "uDiskScale", "uTime", "uSeed", "uNebulaGain", "uSpiralGain",
      "uEraRift", "uZonesOn", "uMoveLod", "uBeaconPos",
      "uBgColor", "uCoreColor", "uArmColor", "uRiftColor",
      "uZoneCount", "uZonePosRad", "uZoneMeta", "uZoneCol", "uZoneLayer", "uZoneMask", "uNoise2D",
      "uLightCount", "uLightPos", "uLightCol"
    ]],
    ["grid", FULLSCREEN_VS, GRID_FS, [
      "uCamEye", "uCamFwd", "uCamRight", "uCamUp", "uAspect", "uTanHalfY",
      "uAtlasSize", "uGridColor", "uCamDist", "uTime"
    ]],
    ["star", STAR_VS, STAR_FS, [
      "uViewProj", "uDpr", "uTime", "uStarTint"
    ]],
    ["bright", FULLSCREEN_VS, BRIGHT_FS, ["uScene", "uSceneUvScale", "uThreshold", "uKnee"]],
    ["blur", FULLSCREEN_VS, BLUR_FS, ["uTex", "uDir"]],
    ["composite", FULLSCREEN_VS, COMPOSITE_FS, ["uScene", "uBloom", "uBloomGain", "uTexelSize", "uSceneUvScale", "uTacMode", "uTime"]],
    ...extra
  ], parallel);
}

export function createHololithPrograms(gl, galaxyOpts = {}) {
  return startHololithPrograms(gl, galaxyOpts).poll();
}
