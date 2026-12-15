// module/apps/sector/sector-bodies-gl.mjs
// 60 FPS WebGL2-рендерер крупных 3D небесных тел прямо на карте сектора:
// • Главные планеты систем (ульи с ночными огнями, кузницы с магмой, агримиры, ледяные, лавовые,
//   расколотые миры, газовые гиганты с наклонными 3D-кольцами и тенью планеты)
// • Крупные кипящие 3D-светила (жёлтые/голубые/красные гиганты с мягкой короной)
// • Релятивистские 3D чёрные дыры с наклонным аккреционным диском и фотонным кольцом
// Рисуется на камерно-ориентированных 3D-квадах прямо в HDR FBO (до Bloom) — 0 лишних пикселей и стабильные 60 FPS!

import { atlasSize } from "./atlas-geometry.mjs";
import { hashStr } from "./geometry.mjs";
import { resolveActiveEra, resolveEraNodeState } from "./holo-visual.mjs";
import { resolvePlanet3DSpec } from "./planet-3d.mjs";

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
uniform int uKind;        // 0..9 планеты, 10 звезда, 11 чёрная дыра
uniform int uHasRing;
uniform int uShattered;
uniform float uSeed;
uniform float uAlpha;
uniform float uHighlight;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uAtmoCol;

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
  vec3 lightDir = normalize(vec3(0.66, 0.46, 0.59));
  vec3 seedVec = vec3(fract(uSeed * 0.013) * 19.0, fract(uSeed * 0.029) * 23.0, fract(uSeed * 0.047) * 17.0);
  float dist2d = length(vLocal);

  // ── 11. Чёрная дыра (релятивистский наклонный диск + фотонное кольцо) ──
  if (uKind == 11) {
    vec3 ringN = normalize(vec3(0.16, 0.91, 0.38));
    float denom = dot(rd, ringN);
    vec3 col = vec3(0.0);
    float alpha = 0.0;

    float bhMask = 1.0 - smoothstep(0.62, 0.70, dist2d);
    float pd = (dist2d - 0.70) * 13.0;
    float photon = exp(-(pd * pd)) * 2.0;
    float halo = exp(-max(0.0, dist2d - 0.66) * 2.8) * 0.55;
    col += mix(uColA, vec3(1.0, 0.94, 0.80), 0.5) * (photon + halo);
    alpha = max(alpha, clamp(bhMask + (photon + halo) * 0.72, 0.0, 1.0));

    vec4 rFront = vec4(0.0);
    vec4 rBack = vec4(0.0);
    if (abs(denom) > 0.002) {
      float tR = -dot(ro, ringN) / denom;
      if (tR > 0.0) {
        vec3 rp = ro + rd * tR;
        float rr = length(rp);
        if (rr > 0.72 && rr < 2.25) {
          float ang = atan(rp.z, rp.x) + uTime * 0.65 + (2.3 / (rr + 0.2));
          float band = fbm3(vec3(cos(ang) * rr * 2.2, sin(ang) * rr * 2.2, rr * 4.0));
          float env = smoothstep(0.72, 0.92, rr) * (1.0 - smoothstep(1.52, 2.25, rr));
          float doppler = 0.74 + 0.42 * clamp(rp.x / max(rr, 0.1), -1.0, 1.0);
          vec3 dCol = mix(uColB, vec3(1.0, 0.92, 0.72), clamp(band * 1.15, 0.0, 1.0)) * doppler * 1.65;
          float dA = clamp(env * (0.48 + band * 0.52), 0.0, 0.94);
          if (rp.z > 0.0) rFront = vec4(dCol, dA);
          else rBack = vec4(dCol, dA);
        }
      }
    }
    vec3 finalCol = mix(rBack.rgb, col, clamp(bhMask + photon * 0.5, 0.0, 1.0));
    finalCol = mix(finalCol, vec3(0.005, 0.006, 0.011), bhMask * (1.0 - rFront.a));
    finalCol += mix(uColA, vec3(1.0, 0.95, 0.82), 0.55) * photon * 0.65;
    finalCol = mix(finalCol, rFront.rgb, rFront.a);
    float outA = max(max(alpha, rBack.a), rFront.a) * uAlpha;
    if (outA < 0.008) discard;
    outColor = vec4(finalCol, outA);
    return;
  }

  // Пересечение луча со сферой радиуса 1.0 (аналитическое сглаживание по h — 0 тёмного ободка!)
  float b = dot(ro, rd);
  float c = dot(ro, ro) - 1.0;
  float h = b * b - c;
  float tSphere = (h >= 0.0) ? (-b - sqrt(h)) : 1e5;
  float sphereEdge = smoothstep(0.0, 0.065, h);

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
    float corona = exp(-max(0.0, dist2d - limbR) * 3.2) * 0.46 + exp(-max(0.0, dist2d - limbR) * 7.4) * 0.40;
    float rays = 0.84 + 0.16 * fbm3(vec3(vLocal * 2.6, uTime * 0.22));
    // Аккуратные дифракционные лучики звезды без слепящего засвета
    float ax = exp(-abs(vLocal.y) * 12.0) * exp(-abs(vLocal.x) * 1.65);
    float ay = exp(-abs(vLocal.x) * 12.0) * exp(-abs(vLocal.y) * 1.65);
    float flare = (ax + ay) * (0.20 + uHighlight * 0.26);
    haloCol = mix(uAtmoCol, vec3(1.0, 0.96, 0.88), 0.28) * (corona * rays + flare);
    haloA = clamp((corona * 0.68 + flare * 0.68), 0.0, 0.86);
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
      // 3D кипящая звезда (конвективные гранулы + протуберанцы + потемнение к краю; pow защищён от NaN на D3D11!)
      float gran = fbm3(P * 5.4 + seedVec + vec3(uTime * 0.22, -uTime * 0.15, 0.0));
      float flareN = ridged3(P * 3.6 - vec3(uTime * 0.18));
      float limb = pow(max(1e-4, ndv), 0.45);
      vec3 sc = mix(uColB, uColA, clamp(gran * 0.84 + flareN * 0.40, 0.0, 1.0));
      sc = mix(sc, vec3(1.0, 0.97, 0.92), smoothstep(0.66, 0.96, gran + flareN * 0.30) * 0.58);
      sphereCol = sc * (0.64 + 0.76 * limb) + uAtmoCol * fres * 0.56;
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

function link(gl, vsSrc, fsSrc, uniformNames) {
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

/** Возвращает 3D-визуал главного светила системы (звезда или чёрная дыра) для отдалённого обзора сектора. */
export function resolveSectorStarSpec(s, { lost = false } = {}) {
  const actorStar = s.actor?.items && typeof s.actor.items.find === "function"
    ? s.actor.items.find(i => i?.type === "celestialBody" && i.system?.bodyType === "star")
    : null;
  const starCls = actorStar?.system?.starClass || s.starClass || "yellowDwarf";
  if (starCls === "blackHole") {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: "blackHole" }, { asStar: true, lost: false });
  }
  const spec = resolvePlanet3DSpec({
    id: actorStar?.id || s.id,
    name: actorStar?.name || s.name,
    bodyType: "star",
    starClass: lost ? "redDwarf" : starCls
  }, { asStar: true, lost: false });
  if (lost) {
    return { ...spec, colA: [0.82, 0.30, 0.18], colB: [0.42, 0.08, 0.06], atmo: [0.76, 0.24, 0.16] };
  }
  return spec;
}

/** Определяет выразительный 3D-визуал небесного тела системы на карте сектора (главная планета при приближении, газовый гигант с кольцами, звезда или чёрная дыра). */
export function resolveSectorBodySpec(s, { lost = false } = {}) {
  const starCls = s.starClass || "yellowDwarf";
  if (starCls === "blackHole") {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: "blackHole" }, { asStar: true, lost: false });
  }
  if (lost) {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, role: s.role || "fortress", starClass: starCls }, { lost: true });
  }
  // Маяки Навигаторов и гигантские звёзды — яркие кипящие 3D-светила с мощной короной
  if (s.role === "beacon" || ["blueGiant", "redGiant", "pulsar"].includes(starCls)) {
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls }, { asStar: true });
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
    return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls }, { asStar: true });
  }
  // Остальные системы чередуем между выразительными 3D-планетами (включая миры с кольцами, ледяные, вулканические, океанские) и 3D-звёздами
  const h = hashStr(s.id || s.name || "sys") % 6;
  if (h === 0) return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "gasGiant", description: "кольца" });
  if (h === 1) return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls }, { asStar: true });
  if (h === 2) return resolvePlanet3DSpec({ id: s.id, name: s.name, worldClass: "ocean", description: "океан" });
  if (h === 3) return resolvePlanet3DSpec({ id: s.id, name: s.name, worldClass: "ice", description: "лед" });
  if (h === 4) return resolvePlanet3DSpec({ id: s.id, name: s.name, worldClass: "lava", description: "вулкан" });
  return resolvePlanet3DSpec({ id: s.id, name: s.name, bodyType: "star", starClass: starCls }, { asStar: true });
}

/** Возвращает согласованный экранный радиус 3D-тела системы (для выравнивания 2D-колец, подписей и хит-теста). */
export function sectorBodyScreenRadius(s, cam, { isLost = false, isGalactic = false } = {}) {
  const isKey = !!(s.key || s.capital);
  const isBH = s.starClass === "blackHole";
  const basePx = isGalactic
    ? (s.capital ? 17.5 : isKey ? 13.5 : (isLost ? 11.5 : 9.8))
    : (s.capital ? 24.5 : isBH ? 23.0 : isKey ? 21.0 : (isLost ? 17.5 : 16.5));
  const zoomBoost = Math.max(0.86, Math.min(1.55, 1320 / Math.max(360, cam.dist)));
  return basePx * zoomBoost;
}

export class SectorBodiesGL {
  constructor(gl) {
    this.gl = gl;
    this.prog = link(gl, BODY_VS, BODY_FS, [
      "uViewProj", "uCamRight", "uCamUp", "uCenter", "uWorldRadius", "uQuadScale",
      "uTime", "uKind", "uHasRing", "uShattered", "uSeed", "uAlpha", "uHighlight",
      "uColA", "uColB", "uAtmoCol"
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
  }

  _getSpec(s, lost, mode = "planet") {
    const key = `${mode}:${s.id}:${s.role || ""}:${s.starClass || ""}:${lost ? 1 : 0}:${s.actor?.items?.contents?.length ?? ""}`;
    let spec = this._specCache.get(key);
    if (!spec) {
      spec = mode === "star" ? resolveSectorStarSpec(s, { lost }) : resolveSectorBodySpec(s, { lost });
      if (this._specCache.size > 600) this._specCache.clear();
      this._specCache.set(key, spec);
    }
    return spec;
  }

  /** Рендерит все видимые 3D-звёзды, чёрные дыры и главные планеты сектора в HDR FBO (от дальних к ближним).
   *  При отдалении (обзор сектора) отображаются главные светила систем (звёзды/чёрные дыры),
   *  а при приближении камеры плавно проступают главные планеты систем. */
  render(cam, A, items, timeSec, opts = {}) {
    const gl = this.gl;
    if (!items?.length) return;
    const { w: cw, h: ch } = atlasSize(A);
    const activeEra = opts.activeEra !== undefined ? opts.activeEra : resolveActiveEra(A, "");
    const isGalactic = !!A?.visual?.galacticOverlay;
    const selId = opts.selId || "";
    const hovId = opts.hovId || "";
    const isGM = !!opts.isGM;

    // LOD-переход: при отдалении — главные звёздные тела систем (starMix -> 1), при приближении — главные планеты (starMix -> 0)
    const minD = Math.max(320, cam.minDist || 420);
    const nearDist = minD * 1.65;
    const farDist = minD * 2.55;
    const rawT = Math.max(0, Math.min(1, (cam.dist - nearDist) / Math.max(1, farDist - nearDist)));
    const starMix = rawT * rawT * (3 - 2 * rawT);

    // Сортируем по глубине от камеры (дальние сначала, ближние поверх)
    const drawList = [];
    for (const s of items) {
      if (!Array.isArray(s.pos)) continue;
      const wx = s.pos[0] - cw * 0.5;
      const wy = 4.0;
      const wz = s.pos[1] - ch * 0.5;
      const pr = cam.projectWorld(wx, wy, wz);
      if (!pr.visible || pr.depth <= 10 || pr.scale <= 1e-4) continue;
      const eraSt = resolveEraNodeState(activeEra, s);
      const isLost = eraSt.lost;
      const hi = (s.id === selId) ? 1.0 : (s.id === hovId) ? 0.65 : 0.0;
      const pxR = sectorBodyScreenRadius(s, cam, { isLost, isGalactic }) * (1 + hi * 0.14);
      const worldR = pxR / pr.scale;
      const alpha = (!s.discovered && isGM && s.nodeKind !== "world") ? 0.68 : 1.0;
      drawList.push({ s, wx, wy, wz, depth: pr.depth, worldR, isLost, hi, alpha });
    }
    if (!drawList.length) return;
    drawList.sort((a, b) => b.depth - a.depth);

    const p = this.prog;
    gl.useProgram(p.prog);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    gl.uniformMatrix4fv(p.u.uViewProj, false, cam.viewProj);
    gl.uniform3fv(p.u.uCamRight, cam.right);
    gl.uniform3fv(p.u.uCamUp, cam.up);
    gl.uniform1f(p.u.uTime, timeSec);

    const drawSpec = (d, spec, alpha, radiusScale = 1.0) => {
      const quadScale = (spec.ring || spec.kind === 10 || spec.kind === 11) ? 2.45 : 1.55;
      gl.uniform3f(p.u.uCenter, d.wx, d.wy, d.wz);
      gl.uniform1f(p.u.uWorldRadius, d.worldR * radiusScale);
      gl.uniform1f(p.u.uQuadScale, quadScale);
      gl.uniform1i(p.u.uKind, spec.kind);
      gl.uniform1i(p.u.uHasRing, spec.ring ? 1 : 0);
      gl.uniform1i(p.u.uShattered, spec.shattered ? 1 : 0);
      gl.uniform1f(p.u.uSeed, spec.seed);
      gl.uniform1f(p.u.uAlpha, alpha);
      gl.uniform1f(p.u.uHighlight, d.hi);
      gl.uniform3fv(p.u.uColA, spec.colA);
      gl.uniform3fv(p.u.uColB, spec.colB);
      gl.uniform3fv(p.u.uAtmoCol, spec.atmo);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    for (const d of drawList) {
      if (starMix >= 0.995) {
        const starSpec = this._getSpec(d.s, d.isLost, "star");
        drawSpec(d, starSpec, d.alpha, starSpec.kind === 11 ? 1.0 : 0.86);
      } else if (starMix <= 0.005) {
        const bodySpec = this._getSpec(d.s, d.isLost, "planet");
        drawSpec(d, bodySpec, d.alpha, 1.0);
      } else {
        const bodySpec = this._getSpec(d.s, d.isLost, "planet");
        const starSpec = this._getSpec(d.s, d.isLost, "star");
        if (bodySpec.kind === starSpec.kind && bodySpec.key === starSpec.key) {
          drawSpec(d, starSpec, d.alpha, starSpec.kind === 11 ? 1.0 : (1.0 - starMix * 0.14));
        } else {
          drawSpec(d, bodySpec, d.alpha * (1.0 - starMix), 1.0);
          drawSpec(d, starSpec, d.alpha * starMix, starSpec.kind === 11 ? 1.0 : 0.86);
        }
      }
    }
    gl.bindVertexArray(null);
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (this.prog) gl.deleteProgram(this.prog.prog);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    this.gl = null;
  }
}
