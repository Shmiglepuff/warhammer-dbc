// module/apps/sector/webway/webgl/webgl-shaders-env.mjs
// GLSL-шейдеры среды Уровня 1 (WebGL2 #version 300 es): купол святилища, 3D-туннели,
// мембранные сферы камер/эшелонов и объёмные 3D-зоны Паутины.

// ── Шейдер 1: Золотисто-белый эфир Паутины + плоскость астролябии ──
export const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const WEBWAY_BG_FS = `#version 300 es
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
  vec2 warp = vec2(
    fbm(p * 1.45 + vec2(t * 0.032, -t * 0.024)),
    fbm(p * 1.45 + vec2(-t * 0.028 + 5.2, t * 0.021 + 3.7))
  ) - 0.5;
  vec2 q = p + warp * 0.28;

  vec2 vc = q - vec2(0.06, -0.08);
  float r = length(vc);
  float a = atan(vc.y, vc.x);

  float logR = log(r + 0.09);
  float spiralPhase = a + logR * 3.15 - t * 0.18;
  float arm1 = 0.5 + 0.5 * cos(spiralPhase);
  float arm2 = 0.5 + 0.5 * cos(spiralPhase * 2.0 - 1.35 + warp.x * 1.6);

  float ribFreq = sin(logR * 28.0 + a * 4.0 - t * 0.72 + warp.y * 2.4);
  float ribs = pow(clamp(0.5 + 0.5 * ribFreq, 0.0, 1.0), 2.1) * smoothstep(0.14, 0.78, arm1) * exp(-r * 0.82);

  vec2 spUv = vec2(cos(spiralPhase) * r, sin(spiralPhase) * r) * 2.4;
  float cloud = fbm(spUv + vec2(t * 0.045, -t * 0.03));
  float veins = ridgeFbm(spUv * 1.65 - vec2(t * 0.035, t * 0.025));

  float throat = exp(-r * r * 3.4);
  float midRing = exp(-pow((r - 0.58) * 1.55, 2.0));
  float outerLobe = exp(-pow((r - 0.96 - 0.14 * sin(a * 2.0 - 0.4 - t * 0.12)) * 2.4, 2.0));

  vec3 cSepiaDeep  = vec3(0.17, 0.12, 0.07);
  vec3 cUmber      = vec3(0.36, 0.23, 0.11);
  vec3 cSienna     = vec3(0.62, 0.34, 0.14);
  vec3 cOchre      = vec3(0.74, 0.50, 0.18);
  vec3 cAmberGold  = vec3(0.87, 0.74, 0.30);
  vec3 cChartreuse = vec3(0.84, 0.86, 0.40);
  vec3 cIvoryMist  = vec3(0.96, 0.92, 0.79);

  float warmSide = smoothstep(-0.2, 0.9, -p.x * 0.65 - p.y * 0.55);
  vec3 col = mix(cUmber, mix(cOchre, cSienna, warmSide * 0.65), clamp(cloud * 0.95 + arm2 * 0.35, 0.0, 1.0));
  col = mix(col, cAmberGold, clamp(arm1 * 0.58 * midRing + veins * 0.30, 0.0, 1.0));
  float rightCrescent = outerLobe * (0.45 + 0.55 * smoothstep(-0.25, 0.85, cos(a - 0.55)));
  col = mix(col, cChartreuse, clamp(rightCrescent * 0.68, 0.0, 0.76));
  col = mix(col, cIvoryMist, clamp(pow(outerLobe, 1.55) * 0.50 + smoothstep(0.45, 1.12, p.y + 0.30) * 0.28, 0.0, 0.66));
  col = mix(col, cSepiaDeep, clamp(throat * (0.86 - arm1 * 0.22), 0.0, 0.88));
  col += mix(cAmberGold, cIvoryMist, 0.58) * ribs * (0.34 * detailGain);
  float filament = exp(-abs(fract(spiralPhase / 6.28318 + 0.5) - 0.5) * 26.0) * smoothstep(0.12, 0.48, r) * exp(-r * 0.72);
  col += cIvoryMist * filament * (0.38 * detailGain);

  float arcCoord = length(p - vec2(0.45, -0.35)) * 7.5;
  float arcLine = exp(-abs(fract(arcCoord) - 0.5) * 75.0) * 0.16 * detailGain;
  float hScan = exp(-abs(p.y + 0.06) * 95.0) * 0.12 * detailGain;
  col += cIvoryMist * (arcLine + hScan);

  return col;
}

// ── Глубинные перевёрнутые арки и тени древних сводов в бездне под полом Паутины ──
float evalAbyssInvertedSpires(vec2 p, float t) {
  vec2 q = p * 0.00145;
  vec2 warp = vec2(
    fbm(q * 1.4 + vec2(t * 0.015, -t * 0.012)),
    fbm(q * 1.4 + vec2(-t * 0.013 + 4.1, t * 0.016 + 2.3))
  ) - 0.5;
  vec2 w = q + warp * 0.48;
  float r = length(w);
  float a = atan(w.y, w.x);
  float arch1 = exp(-abs(sin(a * 3.0 + log(r + 0.18) * 3.6 - t * 0.05)) * 6.5);
  float rib = 0.5 + 0.5 * sin(r * 26.0 - a * 2.0 + t * 0.25);
  float vault = arch1 * (0.45 + 0.55 * rib) * smoothstep(0.12, 0.55, r);
  return clamp(vault * 0.72, 0.0, 1.0);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfY) + uCamUp * (ndc.y * uTanHalfY));
  vec3 ro = uCamEye;

  float angSky = atan(rd.z, rd.x);
  float elev = atan(rd.y, max(0.001, length(rd.xz)));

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
  col += abyssVortex * vec3(0.10, 0.10, 0.08) * (0.50 - downDepth * 0.22);
  col += vec3(0.03, 0.10, 0.13) * deepMist * 0.48;
  col += vec3(0.20, 0.14, 0.06) * pow(deepVeins, 2.4) * (0.24 + downDepth * 0.20);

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

  vec2 starUv = vec2(angSky * 6.5, elev * 10.5);
  vec2 sCell = floor(starUv * 7.0);
  float sHash = hash21(sCell);
  if (sHash > 0.962) {
    vec2 sf = fract(starUv * 7.0) - 0.5;
    float sp = exp(-dot(sf, sf) * 62.0) * (0.55 + 0.45 * sin(uTime * 1.1 + sHash * 90.0));
    col += mix(vec3(0.55, 0.86, 0.98), vec3(1.00, 0.90, 0.65), fract(sHash * 17.3)) * sp * 0.38;
  }

  if (uShowStrata > 0.5 && abs(rd.y) > 0.015) {
    float maxRange = sphereR * 8.5;
    float grazing = smoothstep(0.03, 0.20, abs(rd.y));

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

  float vig = smoothstep(0.55, 1.48, length(ndc));
  col = mix(col, col * vec3(0.56, 0.62, 0.66), vig * 0.55);
  if (uCamAtmo.a > 0.005) {
    float atmoMix = clamp(uCamAtmo.a * (0.20 + vig * 0.75), 0.0, 0.44);
    col = mix(col, col * mix(vec3(0.70), uCamAtmo.rgb, 0.72) + uCamAtmo.rgb * 0.08, atmoMix);
  }
  outColor = vec4(col, 1.0);
}
`;

// ── Шейдер 2: ИСТИННЫЕ 3D-ЦИЛИНДРИЧЕСКИЕ РЕБРИСТЫЕ ТУННЕЛИ ПРИЗРАЧНОЙ КОСТИ ──
export const CORRIDOR_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;       // x = u (0..1 вдоль трубы), y = theta (0..1 по окружности)
layout(location = 3) in vec4 aMeta;     // x = worldLen, y = mode, z = phase, w = widthRank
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
  if (uDistScale > 0.01) {
    float tierMul = mode > 6.5 ? 0.20 : (mode > 2.5 && mode < 3.5 ? 0.18 : (wRank > 2.5 ? 0.72 : (wRank > 1.5 ? 0.44 : 0.30)));
    pos += norm * (uDistScale * tierMul);
  }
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

export const CORRIDOR_FS = `#version 300 es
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

  float pPos1 = fract(uTime * 0.13 + phase);
  float dP1 = min(abs(u - pPos1), 1.0 - abs(u - pPos1));
  float pulse1 = exp(-dP1 * dP1 * 260.0);
  float pPos2 = fract(-uTime * 0.085 + phase * 1.73 + 0.41);
  float dP2 = min(abs(u - pPos2), 1.0 - abs(u - pPos2));
  float pulse2 = exp(-dP2 * dP2 * 340.0) * 0.48;
  float pulse = pulse1 + pulse2;

  float endFade = smoothstep(0.0, 0.025, u) * (1.0 - smoothstep(0.975, 1.0, u));
  float innerCore = pow(NdotV, 3.0);
  float ribFreq = (wRank > 2.5) ? 46.0 : (wRank > 1.5 ? 54.0 : 66.0);
  float rib = pow(0.5 + 0.5 * cos(u * (worldLen / ribFreq) * 6.2831853), 10.0);
  float spiralVein = pow(0.5 + 0.5 * cos(th * 6.2831853 * 3.0 + u * worldLen * 0.032 - uTime * 1.15 + phase * 8.0), 6.0);
  float stream = 0.62 + 0.38 * sin(u * worldLen * 0.042 - uTime * 1.85 + phase * 12.0);

  vec3 col = vec3(0.96, 0.78, 0.34);
  float alpha = 0.86;

  if (abs(mode - 6.0) < 0.25) {
    float bgEnd = smoothstep(0.0, 0.22, u) * (1.0 - smoothstep(0.78, 1.0, u));
    float bgRib = pow(0.5 + 0.5 * cos(u * (worldLen / 95.0) * 6.2831853), 10.0);
    vec3 shell = mix(vec3(0.18, 0.42, 0.48), vec3(0.88, 0.72, 0.34), fract(phase * 3.7) > 0.45 ? 0.85 : 0.25);
    col = mix(shell * 0.72, shell * 1.35, fres * 0.75 + bgRib * 0.55);
    float camDistFade = smoothstep(260.0, 720.0, length(uCamEye - vWorldPos));
    alpha = clamp((0.04 + fres * 0.14 + bgRib * 0.08) * bgEnd * camDistFade, 0.0, 0.19);
  } else if (abs(mode - 7.0) < 0.25) {
    float tEnd = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.92, 1.0, u));
    vec3 tendrilCol = (wRank > 2.5)
      ? vec3(1.00, 0.82, 0.36)
      : (wRank < 0.5 ? vec3(0.88, 0.28, 0.96) : vec3(0.28, 0.90, 0.98));
    col = mix(tendrilCol, vec3(1.0, 0.99, 0.94), innerCore * 0.6 + pulse * 0.45);
    alpha = clamp((0.28 + fres * 0.42 + innerCore * 0.38) * tEnd, 0.0, 0.76);
  } else if (abs(mode - 3.0) < 0.25) {
    float shimmer = 0.76 + 0.24 * sin(u * 16.0 - uTime * 1.4 + phase * 10.0);
    float bead = exp(-pow((fract(u * 5.0 - uTime * 0.14 + phase) - 0.5) * 14.0, 2.0));
    vec3 threadCol = mix(vec3(0.96, 0.80, 0.36), vec3(0.64, 0.96, 1.00), 0.38 + bead * 0.50);
    col = mix(threadCol, vec3(1.0, 0.99, 0.92), clamp(innerCore * 0.65 + bead * 0.70 + pulse * 0.4, 0.0, 1.0));
    alpha = clamp((0.30 + innerCore * 0.28 + fres * 0.22 + bead * 0.30) * shimmer * endFade, 0.0, 0.74);
  } else if (abs(mode - 0.0) < 0.25) {
    if (wRank >= 2.5) {
      vec3 amberWall = mix(vec3(0.72, 0.44, 0.08), vec3(1.00, 0.84, 0.36), 0.38 + NdotL1 * 0.62);
      vec3 coreGold  = mix(vec3(1.00, 0.78, 0.26), vec3(1.00, 0.97, 0.82), innerCore * stream);
      col = mix(coreGold, amberWall, clamp(fres * 0.72 + rib * 0.55, 0.0, 1.0));
      col += vec3(1.00, 0.92, 0.64) * (rib * 0.48 + spiralVein * 0.36 + spec * 0.34);
      col += vec3(1.00, 0.86, 0.44) * fres * 0.52;
      col += vec3(0.52, 0.42, 0.16) * pulse * (0.6 + innerCore * 0.7);
      alpha = clamp((0.46 + fres * 0.52 + innerCore * 0.44 + rib * 0.30) * endFade, 0.0, 0.95);
    } else if (wRank >= 1.5) {
      vec3 tealWall  = mix(vec3(0.05, 0.44, 0.58), vec3(0.28, 0.92, 0.98), 0.35 + NdotL1 * 0.65);
      vec3 coreAzure = mix(vec3(0.14, 0.78, 0.90), vec3(0.86, 1.00, 1.00), innerCore * stream);
      col = mix(coreAzure, tealWall, clamp(fres * 0.74, 0.0, 1.0));
      col = mix(col, vec3(0.98, 0.82, 0.42), rib * 0.62);
      col += vec3(0.54, 0.96, 1.00) * (spiralVein * 0.38 + fres * 0.50 + spec * 0.32);
      col += vec3(0.32, 0.54, 0.60) * pulse * (0.6 + innerCore * 0.65);
      alpha = clamp((0.42 + fres * 0.52 + innerCore * 0.42 + rib * 0.28) * endFade, 0.0, 0.93);
    } else {
      vec3 aquaCol = mix(vec3(0.16, 0.72, 0.88), vec3(0.78, 0.98, 1.00), clamp(innerCore * 0.72 + fres * 0.52 + pulse * 0.45, 0.0, 1.0));
      col = aquaCol + vec3(0.45, 0.94, 1.00) * (spiralVein * 0.25 + spec * 0.25);
      alpha = clamp((0.44 + fres * 0.46 + innerCore * 0.38) * endFade, 0.0, 0.88);
    }
  } else if (abs(mode - 1.0) < 0.25) {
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
    float sealFreq = max(4.0, worldLen / 74.0);
    float cell = fract(u * sealFreq);
    float wardBand = 1.0 - smoothstep(0.025, 0.085, abs(cell - 0.5));
    float barPulse = 0.75 + 0.25 * sin(uTime * 1.8 + floor(u * sealFreq) * 1.7 + phase * 9.0);
    vec3 ashBone = mix(vec3(0.22, 0.18, 0.14), vec3(0.52, 0.42, 0.28), 0.3 + NdotL1 * 0.7);
    vec3 wardFire = mix(vec3(1.00, 0.44, 0.12), vec3(1.00, 0.86, 0.44), 0.35 + fres * 0.55);
    col = mix(ashBone, wardFire * 1.15, clamp(wardBand * barPulse * 0.96, 0.0, 1.0));
    alpha = clamp((0.56 + fres * 0.34 + wardBand * 0.42) * endFade, 0.0, 0.96);
  } else if (abs(mode - 4.0) < 0.25) {
    float flowWave = pow(0.5 + 0.5 * sin(u * max(8.0, worldLen / 38.0) - uTime * 3.2), 4.0);
    vec3 goldWhite = mix(vec3(1.00, 0.84, 0.38), vec3(1.00, 0.99, 0.92), clamp(innerCore * 0.75 + flowWave * 0.45 + pulse * 0.55, 0.0, 1.0));
    col = goldWhite + vec3(0.45, 0.94, 1.00) * fres * 0.48;
    alpha = clamp((0.62 + fres * 0.38 + innerCore * 0.34) * endFade, 0.0, 0.98);
  } else {
    col = mix(vec3(0.20, 0.80, 0.92), vec3(0.92, 1.00, 1.00), innerCore * 0.65 + fres * 0.45 + pulse * 0.40);
    alpha = clamp((0.50 + fres * 0.42 + innerCore * 0.30) * endFade, 0.0, 0.92);
  }

  col += vec3(0.32, 0.26, 0.12) * vBoost;
  if (alpha < 0.01) discard;
  outColor = vec4(col, alpha);
}
`;

// ── Шейдер 2b: 3D Полупрозрачные мембранные сферы Узловых Камер и Карманных Измерений ──
export const CHAMBER_VS = `#version 300 es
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

export const CHAMBER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNorm;
uniform vec3 uCamEye;
uniform vec4 uColor;
uniform float uTime;
uniform float uStyle;
out vec4 outColor;
void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  float NdotV = abs(dot(N, V));
  float fres = pow(1.0 - NdotV, uStyle > 3.5 ? 2.6 : 3.1);

  float phi = atan(vLocalPos.z, vLocalPos.x);
  if (uStyle > 3.5) {
    float merid = pow(0.5 + 0.5 * cos(phi * 12.0), 42.0);
    float lat = exp(-abs(vLocalPos.y) * 56.0)
      + exp(-abs(abs(vLocalPos.y) - 0.50) * 62.0) * 0.65
      + exp(-abs(abs(vLocalPos.y) - 0.82) * 70.0) * 0.45;
    float grid = clamp(merid * 0.65 + lat * 0.85, 0.0, 1.0);
    vec3 rimCol = mix(vec3(0.44, 0.94, 1.00), vec3(1.00, 0.86, 0.44), smoothstep(0.35, -0.78, vLocalPos.y));
    vec3 col = mix(rimCol, vec3(1.0, 0.99, 0.92), grid * 0.55 + fres * 0.42);
    float alpha = clamp((fres * 0.62 + grid * 0.26 * (0.30 + 0.70 * fres)) * uColor.a, 0.0, 0.68);
    if (alpha < 0.012) discard;
    outColor = vec4(col, alpha);
    return;
  }

  float merid = pow(0.5 + 0.5 * cos(phi * (uStyle > 2.5 ? 8.0 : 6.0)), 24.0);
  float lat = exp(-abs(vLocalPos.y) * 34.0) + exp(-abs(abs(vLocalPos.y) - 0.54) * 40.0) * 0.50;
  float ribs = clamp(merid * 0.72 + lat * 0.62, 0.0, 1.0) * (0.18 + 0.82 * fres);

  float pulse = 0.88 + 0.12 * sin(uTime * 1.4 + vLocalPos.y * 5.0);
  vec3 col = mix(uColor.rgb * 0.88, vec3(1.0, 0.97, 0.86), ribs * 0.52);
  if (abs(uStyle - 1.0) < 0.3) {
    col += 0.24 * cos(phi * 2.0 + uTime * 0.7 + vec3(0.0, 2.09, 4.18)) * fres;
  } else if (abs(uStyle - 2.0) < 0.3) {
    col = mix(vec3(0.14, 0.04, 0.22), uColor.rgb, fres * 0.92 + ribs * 0.55);
  }
  float alpha = clamp((fres * 0.54 + ribs * 0.42) * uColor.a * pulse, 0.0, 0.70);
  if (alpha < 0.015) discard;
  outColor = vec4(col, alpha);
}
`;

// ── Шейдер 2c: ИСТИННЫЕ ОБЪЁМНЫЕ 3D-ЗОНЫ ПАУТИНЫ В ПРОСТРАНСТВЕ ──
export const VOLZONE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aMeta;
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

export const VOLZONE_FS = `#version 300 es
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
    float glow = exp(-rW * rW * 2.6);
    float ring = pow(0.5 + 0.5 * sin(rW * 16.0 - uTime * 0.9), 5.0) * smoothstep(0.95, 0.15, rW);
    col = mix(vec3(1.0, 0.90, 0.54), vec3(1.0, 0.98, 0.88), glow);
    alpha = (glow * 0.24 + ring * 0.16 + selRing * 0.72) * viewAlign;
  } else if (kind == 2) {
    float env = 1.0 - smoothstep(0.20, 0.98, rW);
    float cracks = pow(ridgeFbm(nUv * 1.9 + wOff * 0.8 + vec2(uTime * 0.04, -uTime * 0.03)), 2.4);
    float pulse = 0.78 + 0.22 * sin(uTime * 1.7 + rW * 5.0);
    col = mix(vec3(0.52, 0.08, 0.20), vec3(1.00, 0.34, 0.50), cracks * pulse);
    alpha = (env * (0.14 + cracks * 0.48 * pulse) + selRing * 0.75) * viewAlign;
  } else if (kind == 3) {
    float env = 1.0 - smoothstep(0.18, 0.96, rW);
    float ang = atan(el.y, el.x) + (1.0 - min(1.0, rW)) * 3.6 - uTime * 0.52;
    float swirl = ridgeFbm(vec2(cos(ang), sin(ang)) * rW * 2.8 + wOff * 1.1 + vec2(uTime * 0.10));
    float bolt = pow(ridgeFbm(nUv * 2.8 + wOff - vec2(uTime * 0.09, -uTime * 0.07)), 3.8);
    col = mix(vec3(0.14, 0.02, 0.24), vec3(0.76, 0.12, 0.46), pow(swirl, 1.3));
    col += vec3(0.98, 0.48, 0.92) * bolt * 1.15;
    alpha = (env * (0.28 + swirl * 0.38 + bolt * 0.45) + selRing * 0.78) * viewAlign;
  } else if (kind == 4) {
    float c1 = fbm(nUv * 1.35 + wOff * 1.4 + vec2(uTime * 0.04, uTime * 0.025));
    float c2 = fbm(nUv * 2.60 - wOff * 0.8 + vec2(-uTime * 0.03, uTime * 0.04));
    float cloud = (1.0 - smoothstep(0.16, 1.00, rW)) * smoothstep(0.26, 0.78, c1);
    col = mix(vec3(0.20, 0.62, 0.70), vec3(0.82, 0.98, 0.96), clamp(c2 * 1.15, 0.0, 1.0));
    alpha = (cloud * 0.44 + selRing * 0.72) * viewAlign;
  } else if (kind == 5) {
    float ang = atan(el.y, el.x) + uTime * (sliceId > 1.5 ? -0.26 : (sliceId > 0.5 ? 0.22 : 0.15)) + ph;
    float r1 = exp(-abs(r - 0.82) * 34.0);
    float r2 = exp(-abs(r - 0.56) * 30.0) * smoothstep(-0.1, 0.6, cos(ang * 6.0));
    float r3 = exp(-abs(r - (0.68 + 0.08 * cos(ang * 4.0))) * 32.0);
    float haze = exp(-rW * rW * 2.8) * 0.16;
    col = mix(vec3(0.92, 0.74, 0.28), vec3(1.00, 0.96, 0.76), clamp(r1 + r3, 0.0, 1.0));
    alpha = (clamp(r1 * 0.55 + r2 * 0.45 + r3 * 0.50 + haze, 0.0, 0.78) + selRing * 0.72) * viewAlign;
  } else if (kind == 7) {
    float ang = atan(el.y, el.x) + uTime * (sliceId > 0.5 ? -0.045 : 0.055) + ph * 6.2831853;
    float outerRail = exp(-abs(r - 0.96) * 110.0);
    float innerRail = exp(-abs(r - 0.87) * 110.0);
    float midTrack  = exp(-abs(r - 0.915) * 150.0) * 0.28;
    float inBand = smoothstep(0.865, 0.878, r) * (1.0 - smoothstep(0.952, 0.965, r));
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
