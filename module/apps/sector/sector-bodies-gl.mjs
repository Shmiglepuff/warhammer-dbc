// module/apps/sector/sector-bodies-gl.mjs
// Звёзды систем и сингулярности на карте сектора. Квады ориентированы
// на камеру и рисуются в буфер сцены до общего прохода свечения.

import { PLANET_STAR_GLSL } from "./webgl/planet-surface.mjs";
import { atlasSize } from "./atlas-geometry.mjs";
import { resolveActiveEra, resolveEraNodeState } from "./holo-visual.mjs";
import { GlbMeshRenderer } from "./glb-mesh-gl.mjs";
import { createNoise3DTexture } from "./webgl/noise-textures-gl.mjs";
import {
  SECTOR_ORRERY_HIDE_DIST,
  SECTOR_ORRERY_FULL_DIST,
  sectorOrreryFade,
  sectorOrbiterOrbitState,
  collectSectorSystemOrbiters,
  resolveSectorStarSpec,
  resolveSectorBodySpec,
  systemWorldY,
  sectorBodyScreenRadius
} from "./webgl/sector-body-specs.mjs";

export {
  SECTOR_ORRERY_HIDE_DIST,
  SECTOR_ORRERY_FULL_DIST,
  sectorOrreryFade,
  sectorOrbiterOrbitState,
  collectSectorSystemOrbiters,
  resolveSectorStarSpec,
  resolveSectorBodySpec,
  systemWorldY,
  sectorBodyScreenRadius
};

const BODY_VS = `#version 300 es
precision highp float;

// Единичный квад [-1..1] в локальных координатах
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
uniform int uKind;        // 10 звезда, 11 сингулярность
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
uniform highp sampler3D uNoise3D;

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

${PLANET_STAR_GLSL}

// The sector shows the whole disc in as few as ten pixels. Fade each
// frequency before its wavelength falls below two pixels on the projected
// sphere, including foreshortening at the limb.
vec3 sectorPhotosphere(vec3 p, float mu, float span, vec3 seed) {
  float mu2 = mu * mu;
  float granules = 0.0;
  float streams = 0.0;
  if (span > 6.0) {
    vec3 drift = vec3(0.06, -0.035, 0.025) * uTime;
    float flow = noise3(p * 3.0 + seed + drift) - 0.5;
    granules = flow * smoothstep(6.0, 16.0, span);
    if (span > 14.0) {
      float band = noise3(p * 7.0 + seed.yzx - drift + flow * 0.83) - 0.5;
      float fine = smoothstep(14.0, 29.0, span);
      granules += 0.64 * band * fine;
      streams = exp(-12.0 * abs(band + flow * 0.18)) * fine;
      if (span > 30.0) {
        float cells = noise3(p * 15.0 + seed.zxy + band + drift) - 0.5;
        granules += 0.45 * cells * smoothstep(30.0, 55.0, span);
      }
    }
  }

  if (uVariant == 3) {
    // Dark stars and starless systems have a cold, eclipsed centre.
    return vec3(0.008, 0.012, 0.025) + uColB * 0.08 + uColA * streams * 0.4
      + uAtmoCol * pow(1.0 - mu, 2.2) * 1.4;
  }
  vec3 hot = uColA;
  if (uVariant == 5) {
    float ph = p.x * 2.4 + p.y * 3.1 + granules - uTime * 0.7;
    hot = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
  }
  // Palette colours are display values. Output linear light here and let
  // the sector's HDR bloom + ACES pass handle the highlights exactly once.
  vec3 tint = mix(uColB, hot, 0.18 + 0.82 * mu);
  vec3 surface = tint * tint * (0.50 + 1.48 * mu2);
  surface *= exp2(1.55 * granules);
  // Let the chromosphere meet the corona without a black outline,
  // especially on deep green and violet stars.
  surface += uAtmoCol * uAtmoCol * 0.26 * (1.0 - smoothstep(0.0, 0.26, mu2));
  surface += hot * (0.49 * streams + uHighlight * 0.20);
  return surface + vec3(1.0, 0.99, 0.96) * mu2 * mu2 * (0.31 + 0.10 * granules);
}

// Widen subpixel spikes while keeping their integrated intensity stable.
float starSpike(vec2 p, float pixel) {
  float width = max(0.035, pixel * 0.56);
  return (0.035 / width) * exp(-abs(p.y) / width - abs(p.x) * 1.35);
}

void main() {
  // Орто-перспективный луч в локальном пространстве сферы (радиус сферы = 1.0)
  vec3 ro = vec3(vLocal, 3.6);
  vec3 rd = normalize(vec3(vLocal * 0.08, -1.0));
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
      float w1 = exp(-pow(abs((dist2d - (0.62 + fract(uTime * 0.30) * 1.35)) * 10.0), 2.0)) * 0.72;
      float w2 = exp(-pow(abs((dist2d - (0.62 + fract(uTime * 0.30 + 0.5) * 1.35)) * 10.0), 2.0)) * 0.55;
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

  // Keep the system's ray, noise frame and filtering aligned as we zoom.
  // Compute all derivatives before the per-fragment hit and halo branches.
  float b = dot(ro, rd);
  float h = b * b - (dot(ro, ro) - 1.0);
  float sphereEdge = starCoverage(h);
  float discPixel = starDiscPixel(vLocal);
  float pixel = starPixel(vLocal);
  float radiusPx = 1.0 / max(discPixel, 0.00001);
  const float limb = 1.0 / sqrt(1.288 * 1.288 - 0.08 * 0.08);
  float edge = dist2d - limb;
  vec3 disc = vec3(0.0);
  if (sphereEdge > 0.002) {
    float tSphere = -b - sqrt(max(h, 0.0));
    vec3 n = normalize(ro + rd * tSphere);
    float mu = saturatePlanet(dot(n, -rd));
    vec3 p = planetCoords(n, planetAxis(0.0), planetSpin());
    float span = radiusPx * mu;
    disc = sectorPhotosphere(p, mu, span, seedVec);
    // Retain broad convection and spectral colour on the sector map. Fade
    // in the system's detailed filaments only when the pixels resolve them.
    if (span > 20.0) {
      vec3 detail = planetStar(p, seedVec, mu, discPixel);
      float blend = smoothstep(20.0, 60.0, span) * (uVariant == 3 ? 0.12 : 0.30);
      disc = mix(disc, detail, blend);
    }
    if (sphereEdge >= 1.0) {
      outColor = vec4(disc, uAlpha);
      return;
    }
  }

  float outside = max(0.0, edge);
  float tail = 1.0 - smoothstep(2.12, 2.54, dist2d);
  if (tail <= 0.0) discard;

  float corona = 0.41 * exp(-outside * 6.5) + 0.145 * exp(-outside * 1.95);
  if (radiusPx > 8.0) {
    float stream = noise3(vec3(vLocal * 3.0, uTime * 0.12) + seedVec) - 0.5;
    corona *= 1.0 + stream * 0.55 * smoothstep(8.0, 24.0, radiusPx);
  }
  float spikeGain = (uStarStyle == 1 ? 0.90 : 0.46) + uHighlight * 0.52;
  float flare = (starSpike(vLocal, pixel) + starSpike(vLocal.yx, pixel)) * spikeGain;
  if (uStarStyle == 1) {
    vec2 diag = vec2(vLocal.x + vLocal.y, vLocal.y - vLocal.x) * 0.707107;
    flare += (starSpike(diag, pixel) + starSpike(diag.yx, pixel)) * 0.31;
  } else if (uStarStyle == 2) {
    float angle = uSeed * 0.37 + uTime * 0.55;
    vec2 axis = vec2(cos(angle), -sin(angle));
    float beam = exp(-abs(dot(vLocal, axis)) / max(0.067, pixel * 0.58) - dist2d * 0.85);
    float phase = fract(uTime * 0.45 + uSeed * 0.1);
    float pulse = exp(-abs(dist2d - 1.05 - phase * 1.15) / max(0.071, pixel * 0.58));
    flare += beam * (0.86 + 0.30 * sin(uTime * 5.2 + uSeed)) + pulse * sin(phase * 3.14159) * 0.34;
  }
  vec3 corTint = uAtmoCol * uAtmoCol;
  if (uVariant == 3) {
    float ring = (edge - 0.045) / max(0.060, pixel * 0.66);
    corona = 1.25 * exp(-ring * ring) + corona * 0.35;
    flare *= 0.45;
  } else if (uVariant == 5) {
    float ph = atan(vLocal.y, abs(vLocal.x) < 1e-6 ? 1e-6 : vLocal.x) * 2.0 + dist2d * 3.0 - uTime * 0.9;
    corTint = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
  } else if (uVariant == 6) {
    float shell = (dist2d - 1.32) / max(0.125, pixel * 0.7);
    corona += exp(-shell * shell) * 0.58;
  }

  float halo = (corona + flare) * tail;
  float haloAlpha = min(halo, 0.85);
  float alpha = sphereEdge + (1.0 - sphereEdge) * haloAlpha;
  if (alpha * uAlpha < 0.004) discard;
  vec3 radiance = (corTint * corona + mix(corTint, vec3(1.0), 0.3) * flare) * tail;
  radiance = mix(radiance, disc, sphereEdge);
  // This pass uses SRC_ALPHA, ONE_MINUS_SRC_ALPHA.
  outColor = vec4(radiance / alpha, alpha * uAlpha);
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

export const BODY_PROGRAM = ["body", BODY_VS, BODY_FS, [
  "uViewProj", "uCamRight", "uCamUp", "uCenter", "uWorldRadius", "uQuadScale",
  "uTime", "uKind", "uVariant", "uStarStyle", "uHasRing", "uShattered", "uSeed", "uAlpha", "uHighlight",
  "uColA", "uColB", "uAtmoCol", "uLightDir", "uNoise3D"
]];

export class SectorBodiesGL {
  constructor(gl, opts = {}) {
    this.gl = gl;
    this.prog = opts.program ?? link(gl, ...BODY_PROGRAM.slice(1));
    this.noise3DTex = createNoise3DTexture(gl);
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
    this._itemsMetaCache = new WeakMap();
    this._drawList = [];
    this.glb = new GlbMeshRenderer(gl);
    this.glb.maxTexSize = 1024;
    if (typeof opts?.onAssetReady === "function") this.glb.onAssetReady = opts.onAssetReady;
    this._modelMat = new Float32Array(16);
  }

  _getSpec(s, lost, mode = "planet") {
    const itemsList = s.actor?.items?.contents;
    let starCnt = "";
    let riftCnt = "";
    if (Array.isArray(itemsList)) {
      let meta = this._itemsMetaCache.get(itemsList);
      if (!meta || meta.len !== itemsList.length) {
        let sc = 0, rc = 0;
        for (let i = 0; i < itemsList.length; i++) {
          const it = itemsList[i];
          if (it?.type === "celestialBody") {
            const bt = it.system?.bodyType;
            if (bt === "star") sc++;
            else if (bt === "warpRift") rc++;
          }
        }
        meta = { len: itemsList.length, sc, rc };
        this._itemsMetaCache.set(itemsList, meta);
      }
      starCnt = meta.sc;
      riftCnt = meta.rc;
    }
    const cfg = s.actor?.system?.starConfig || s.starConfig || "";
    const key = `${mode}:${s.id}:${s.role || ""}:${cfg}:${starCnt}:${riftCnt}:${s.starClass || ""}:${s.starColorPreset || ""}:${s.starCustomColor || ""}:${s.starSize || 0}:${lost ? 1 : 0}:${itemsList?.length ?? ""}`;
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
    const drawList = this._drawList;
    drawList.length = 0;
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
      drawList.push({ s, wx, wy, wz, depth: pr.depth, scale: pr.scale, worldR, isLost, hi, alpha });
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
      if (this.noise3DTex && p.u.uNoise3D !== undefined && p.u.uNoise3D !== null) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_3D, this.noise3DTex);
        gl.uniform1i(p.u.uNoise3D, 2);
      }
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
      const maxScreenWorldR = (isBH ? 92 : 76) / Math.max(1e-4, d.scale);
      const starBaseR = Math.min(maxScreenWorldR, Math.max(minStarR, Math.min(maxStarR, d.worldR * (isBH ? 1.32 : isKey ? 0.68 : 0.58))) * 1.20);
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
    if (this.noise3DTex) gl.deleteTexture(this.noise3DTex);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    this.prog = null;
    this.noise3DTex = null;
    this.vao = null;
    this.vbo = null;
    this.gl = null;
  }
}
