// module/apps/sector/webway/diorama/diorama-shaders.mjs
// GLSL-шейдеры Уровня 2 (WebGL2 #version 300 es), компилятор программ и примитивы эффектов.

export const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uCamFwd, uCamRight, uCamUp;
uniform float uAspect, uTanHalfY, uTime, uDysjunction, uMood;
out vec4 outColor;
void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = normalize(uCamFwd + uCamRight * (ndc.x * uAspect * uTanHalfY) + uCamUp * (ndc.y * uTanHalfY));
  float h = dir.y;
  // Настроение неба: 0=Комморраг (багровые сумерки), 1=Варп-прорыв, 2=Некрон (изумруд), 3=Аэльдари (золотисто-бирюзовое святилище)
  vec3 horiz = vec3(0.15, 0.038, 0.082);
  vec3 topC  = vec3(0.025, 0.015, 0.058);
  vec3 botC  = vec3(0.018, 0.008, 0.036);
  if (uMood > 2.5) {
    horiz = vec3(0.07, 0.12, 0.14); topC = vec3(0.02, 0.035, 0.065); botC = vec3(0.05, 0.035, 0.02);
  } else if (uMood > 1.5) {
    horiz = vec3(0.03, 0.13, 0.09); topC = vec3(0.015, 0.035, 0.032); botC = vec3(0.01, 0.022, 0.02);
  } else if (uMood > 0.5) {
    horiz = vec3(0.18, 0.03, 0.16); topC = vec3(0.04, 0.01, 0.07); botC = vec3(0.03, 0.005, 0.05);
  }
  vec3 col = h > 0.0 ? mix(horiz, topC, pow(max(h, 0.0001), 0.55)) : mix(horiz, botC, pow(max(-h, 0.0001), 0.6));
  float wave = sin(dir.x * 5.0 + dir.z * 4.0 + uTime * 0.08) * cos(dir.y * 7.0 - uTime * 0.05);
  col += (uMood > 1.5 ? vec3(0.02, 0.08, 0.07) : vec3(0.09, 0.016, 0.082)) * smoothstep(0.35, 1.0, wave) * (1.0 - abs(h) * 0.7);
  if (uDysjunction > 0.01) {
    float storm = sin(dir.x * 9.0 + uTime * 0.9) * sin(dir.z * 9.0 - uTime * 0.7);
    col = mix(col, col + vec3(0.34, 0.04, 0.36) * (0.5 + 0.5 * storm), uDysjunction);
  }
  float vig = smoothstep(0.58, 1.52, length(ndc));
  col *= (1.0 - vig * 0.38);
  outColor = vec4(col, 1.0);
}`;

export const ARCH_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in float aEm;
layout(location = 4) in float aMat;
uniform mat4 uViewProj;
uniform mat4 uModel;
out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNorm;
out vec3 vCol;
out float vEm;
out float vMat;
void main() {
  vLocalPos = aPos;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vCol = aCol;
  vEm = aEm;
  vMat = aMat;
  gl_Position = uViewProj * wp;
}`;

export const ARCH_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNorm;
in vec3 vCol;
in float vEm;
in float vMat;
uniform vec3 uCamEye;
uniform float uTime;
uniform float uDysjunction;
uniform float uHighlight;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  vec3 L1 = normalize(vec3(-0.42, 0.85, 0.34)); // тёплый свет Ильмеа
  vec3 L2 = normalize(vec3( 0.58, -0.22, -0.78)); // нефритовый контровой свет Паутины
  float NdotL1 = max(0.0, dot(N, L1));
  float NdotL2 = max(0.0, dot(N, L2));
  float NdotV  = max(0.0, dot(N, V));
  float fres   = pow(1.0 - NdotV, 2.6);
  float hemi   = 0.5 + 0.5 * N.y;

  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(0.0, dot(N, H1)), 30.0);
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(0.0, dot(N, H2)), 20.0);

  vec3 baseCol = vCol;
  vec3 emissive = vec3(0.0);
  float alpha = 1.0;

  if (vMat < 0.5) {
    // 0: Обсидиановый шпиль со светящимися готическими окнами-бойницами цвета фракции!
    float bands = 0.5 + 0.5 * sin(vLocalPos.y * 2.2);
    baseCol = mix(vec3(0.075, 0.068, 0.13), vec3(0.14, 0.12, 0.22), bands);
    float ang = atan(vLocalPos.z, vLocalPos.x) * 3.8;
    vec2 cell = floor(vec2(ang * 2.5, vLocalPos.y * 1.15));
    vec2 f = fract(vec2(ang * 2.5, vLocalPos.y * 1.15));
    float lit = step(0.56, hash21(cell));
    float slit = smoothstep(0.30, 0.42, f.x) * (1.0 - smoothstep(0.58, 0.70, f.x))
               * smoothstep(0.16, 0.26, f.y) * (1.0 - smoothstep(0.76, 0.88, f.y));
    float sideMask = 1.0 - smoothstep(0.55, 0.85, abs(N.y));
    float seam = exp(-abs(fract(ang * 0.5) - 0.5) * 36.0) * 0.28;
    emissive = vCol * (lit * slit * 1.45 + seam) * sideMask;
    baseCol += vec3(0.28, 0.18, 0.34) * fres * 0.65;
  } else if (vMat < 1.5) {
    // 1: Полированный обсидиан / оружейный металл / тёмная бронза / цепи
    baseCol = vCol * (0.85 + 0.35 * fres);
    emissive = vCol * vEm;
  } else if (vMat < 2.5) {
    // 2: Кость / скала / живая плоть
    spec1 *= 0.28; spec2 *= 0.22;
    emissive = vCol * vEm;
  } else if (vMat < 3.5) {
    // 3: Руины / трущобы с тёплыми огнями кузниц и пожаров
    vec2 rCell = floor(vWorldPos.xz * 0.85 + vec2(vWorldPos.y * 0.7));
    float h = hash21(rCell);
    vec2 rf = fract(vWorldPos.xz * 0.85 + vec2(vWorldPos.y * 0.7)) - 0.5;
    float ember = step(0.74, h) * exp(-dot(rf, rf) * 26.0);
    emissive = mix(vec3(1.0, 0.55, 0.18), vec3(0.50, 0.96, 0.35), step(0.90, h)) * ember * 1.35;
  } else if (vMat < 4.5) {
    // 4: Хрустальное стекло арен и амниочанов
    baseCol = vec3(0.32, 0.88, 0.96);
    emissive = vec3(0.16, 0.65, 0.78) * (0.45 + fres * 1.25);
    alpha = 0.58;
  } else {
    // 5: Чистое сияние (энерго-полосы, кристаллы, тонкие виадуки и маршруты)
    emissive = vCol * max(0.22, vEm);
    baseCol = vCol * 0.42;
  }

  vec3 amb = mix(vec3(0.16, 0.08, 0.24), vec3(0.55, 0.44, 0.76), hemi) * 0.65;
  vec3 diff = vec3(1.0, 0.76, 0.56) * NdotL1 * 1.15 + vec3(0.15, 0.96, 0.78) * NdotL2 * 0.62;
  vec3 specCol = vec3(1.0, 0.78, 0.58) * spec1 * 0.65 + vec3(0.24, 0.96, 0.82) * spec2 * 0.42;
  vec3 col = baseCol * (amb + diff) + specCol + emissive;
  // Сумеречный обсидиановый блеск по краю силуэта
  col += mix(vec3(0.42, 0.18, 0.58), vec3(0.16, 0.88, 0.74), hemi) * fres * 0.28;
  if (uDysjunction > 0.02) {
    float flash = 0.5 + 0.5 * sin(uTime * 8.5 + vWorldPos.y * 0.18);
    col += vec3(0.65, 0.12, 0.82) * uDysjunction * (0.14 + 0.22 * flash) * (0.4 + fres);
  }
  if (uHighlight > 0.01) {
    col += vec3(0.22, 0.96, 0.82) * uHighlight * (0.28 + fres * 0.65);
  } else if (uHighlight < -0.01) {
    float dim = clamp(1.0 + uHighlight, 0.20, 1.0);
    col *= dim;
    alpha *= mix(0.28, 0.88, dim);
  }
  // Сумеречный экспоненциальный туман Комморрага (FogExp2 density=0.0028)
  float dist = length(uCamEye - vWorldPos);
  float fogF = 1.0 - exp(-pow(dist * 0.0028, 2.0));
  vec3 fogCol = mix(vec3(0.048, 0.024, 0.095), vec3(0.14, 0.028, 0.18), uDysjunction * 0.55);
  col = mix(col, fogCol, clamp(fogF, 0.0, 0.92));
  outColor = vec4(col, alpha);
}`;

export const FX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;
uniform mat4 uViewProj;
uniform mat4 uModel;
out vec3 vLocalPos;
out vec3 vWorldPos;
out vec3 vNorm;
out vec2 vUv;
void main() {
  vLocalPos = aPos;
  vUv = aUv;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  gl_Position = uViewProj * wp;
}`;

export const FX_FS = `#version 300 es
precision highp float;
in vec3 vLocalPos;
in vec3 vWorldPos;
in vec3 vNorm;
in vec2 vUv;
uniform vec3 uCamEye;
uniform vec3 uTint;
uniform float uTime;
uniform float uDysjunction;
uniform float uKind; // 0=IlmaeaSun, 1=WebwayPortal, 2=KhainesSeal, 3=AelindrachVoid, 4=AcidPool, 5=RingOverlay
out vec4 outColor;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
        mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
        mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise3(p); p = p * 2.05 + vec3(0.4, -0.3, 0.2); a *= 0.5; }
  return v;
}

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(max(1.0 - ndv, 0.0001), 2.35);

  if (uKind < 0.5) {
    // 0: Пленённое Солнце Ильмеа (кипящая плазма FBM + корона Френеля + импульсы Дисъюнкции)
    vec3 p = normalize(vLocalPos + vec3(0.0001)) * 2.4;
    float n1 = fbm3(p + vec3(uTime * 0.18, -uTime * 0.11, uTime * 0.09));
    float n2 = fbm3(p * 2.2 - vec3(uTime * 0.25, uTime * 0.16, 0.0));
    float plasma = clamp(n1 * 0.65 + n2 * 0.55, 0.0, 1.0);
    vec3 col = mix(vec3(0.16, 0.02, 0.05), vec3(0.88, 0.14, 0.18), smoothstep(0.22, 0.52, plasma));
    col = mix(col, mix(vec3(1.0, 0.62, 0.18), uTint, 0.45), smoothstep(0.48, 0.75, plasma));
    col = mix(col, vec3(1.0, 0.94, 0.72), smoothstep(0.75, 0.96, plasma));
    col += fresnel * vec3(1.2, 0.35, 0.22) * 1.15;
    if (uDysjunction > 0.01) {
      float pulse = 0.5 + 0.5 * sin(uTime * 7.5 + n1 * 9.0);
      col = mix(col, vec3(0.95, 0.18, 0.85) * 1.4, uDysjunction * pulse * 0.42);
    }
    outColor = vec4(clamp(col * 1.25, 0.0, 2.2), 1.0);
  } else if (uKind < 1.5) {
    // 1: Портал Паутины (изумрудно-бирюзовый вихрь)
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float a = atan(p.y, p.x + 0.0001);
    float swirl = sin(a * 5.0 - r * 11.0 + uTime * 2.6) * 0.5 + 0.5;
    float rings = sin(r * 16.0 - uTime * 3.8) * 0.5 + 0.5;
    float edge = 1.0 - smoothstep(0.78, 1.0, r);
    float rim = smoothstep(0.6, 0.92, r) * edge;
    vec3 baseCol = mix(uTint, vec3(0.85, 0.15, 0.95), uDysjunction * 0.65);
    vec3 col = baseCol * (0.55 + 0.75 * swirl * rings) + vec3(0.75, 1.0, 0.95) * rim * 1.3;
    outColor = vec4(clamp(col * 1.2, 0.0, 2.0), clamp(edge * (0.52 + 0.48 * swirl), 0.0, 1.0));
  } else if (uKind < 2.5) {
    // 2: Врата Кхейна / Пропасть Дисъюнкции (трещины Варпа)
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float c1 = exp(-abs(p.x + sin(p.y * 5.5 + uTime * 0.8) * 0.14) * 14.0);
    float c2 = exp(-abs(p.y - p.x * 0.65 + cos(p.x * 7.0 - uTime) * 0.1) * 18.0);
    float cracks = clamp(c1 + c2 * 0.85, 0.0, 1.0);
    float pulse = 0.65 + 0.35 * sin(uTime * (2.5 + uDysjunction * 7.0) - r * 6.0);
    float mask = 1.0 - smoothstep(0.82, 1.0, r);
    vec3 warpGlow = mix(vec3(0.85, 0.12, 0.55), vec3(1.0, 0.25, 0.98), uDysjunction);
    vec3 col = mix(vec3(0.05, 0.01, 0.08), warpGlow * (1.2 + uDysjunction * 1.4), cracks * pulse);
    col += vec3(1.0, 0.72, 0.98) * (cracks * cracks * cracks) * (0.9 + uDysjunction * 1.3);
    col += warpGlow * (0.20 + uDysjunction * 0.45) * max(1.0 - r, 0.0);
    outColor = vec4(clamp(col, 0.0, 2.2), clamp(mask * (0.85 + cracks * 0.15), 0.0, 1.0));
  } else if (uKind < 3.5) {
    // 3: Элиндрах (бессветная сфера живых теней)
    float wave = sin(vLocalPos.y * 3.5 + uTime * 2.2) * cos(vLocalPos.x * 3.1 - uTime * 1.7);
    float tendril = smoothstep(0.1, 0.9, fresnel + wave * 0.18);
    vec3 rimPurple = mix(vec3(0.45, 0.08, 0.85), vec3(0.95, 0.15, 0.95), uDysjunction * 0.5);
    vec3 col = mix(vec3(0.01, 0.004, 0.025), rimPurple * 1.5, tendril * fresnel);
    outColor = vec4(clamp(col, 0.0, 2.0), 1.0);
  } else if (uKind < 4.5) {
    // 4: Мутагенная кислота Костяных Ям и Анатомической Оперы
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float ripple = sin(r * 12.0 - uTime * 2.5) * 0.5 + 0.5;
    float bubble = sin(p.x * 14.0 + uTime * 1.8) * cos(p.y * 14.0 - uTime * 1.3) * 0.5 + 0.5;
    vec3 col = uTint * (0.55 + 0.65 * ripple + 0.35 * bubble);
    outColor = vec4(clamp(col * 1.15, 0.0, 2.0), clamp((1.0 - smoothstep(0.85, 1.0, r)) * 0.92, 0.0, 1.0));
  } else {
    // 5: Кольцо зоны фракции / кольцо выделения
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float band = smoothstep(0.72, 0.78, r) * (1.0 - smoothstep(0.95, 1.0, r));
    if (band < 0.02) discard;
    float a = uDysjunction > 0.5 ? 0.88 : 0.42;
    outColor = vec4(uTint * 1.25, band * a);
  }
}`;

export const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aCol;
layout(location = 2) in float aSize;
uniform mat4 uViewProj;
uniform float uDpr;
out vec3 vCol;
void main() {
  vCol = aCol;
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  float persp = clamp(72.0 / max(8.0, clip.w), 0.55, 3.6);
  gl_PointSize = aSize * persp * uDpr;
}`;

export const PARTICLE_FS = `#version 300 es
precision highp float;
in vec3 vCol;
out vec4 outColor;
void main() {
  vec2 c = (gl_PointCoord - 0.5) * 2.0;
  float d = length(c);
  if (d > 1.0) discard;
  float g = pow(1.0 - d, 2.0);
  float core = exp(-d * d * 7.5);
  outColor = vec4(mix(vCol, vec3(1.0), core * 0.45), clamp(g * 0.85 + core * 0.5, 0.0, 1.0));
}`;

export const BOLT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
void main() { gl_Position = uViewProj * vec4(aPos, 1.0); }`;

export const BOLT_FS = `#version 300 es
precision highp float;
uniform float uAlpha;
out vec4 outColor;
void main() { outColor = vec4(0.95, 0.34, 1.0, uAlpha); }`;

export const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
out vec4 outColor;
void main() {
  vec3 c = texture(uSceneTex, vUv).rgb;
  float br = max(c.r, max(c.g, c.b));
  float knee = 0.20, thresh = 0.44;
  float soft = clamp(br - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-4);
  float contrib = max(soft, br - thresh) / max(br, 1e-4);
  outColor = vec4(c * max(0.0, contrib), 1.0);
}`;

export const BLOOM_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main() {
  vec3 acc = texture(uTex, vUv).rgb * 0.227027;
  acc += (texture(uTex, vUv + uDir * 1.384615).rgb + texture(uTex, vUv - uDir * 1.384615).rgb) * 0.316216;
  acc += (texture(uTex, vUv + uDir * 3.230769).rgb + texture(uTex, vUv - uDir * 3.230769).rgb) * 0.070270;
  outColor = vec4(acc, 1.0);
}`;

export const BLOOM_COMP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform float uStrength;
out vec4 outColor;
void main() {
  vec3 base = texture(uSceneTex, vUv).rgb;
  vec3 glow = texture(uBloomTex, vUv).rgb * uStrength;
  vec3 col = base + glow * (1.0 - base * 0.44);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export function compileProg(gl, vsSrc, fsSrc) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) || "Diorama shader error";
      gl.deleteShader(s);
      throw new Error(log);
    }
    return s;
  };
  const vs = mk(gl.VERTEX_SHADER, vsSrc);
  const fs = mk(gl.FRAGMENT_SHADER, fsSrc);
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p) || "Diorama link error";
    gl.deleteProgram(p);
    throw new Error(log);
  }
  return p;
}

export function buildUnitSphereUv(lat = 18, lon = 28) {
  const verts = [], idx = [];
  for (let i = 0; i <= lat; i++) {
    const v = i / lat, phi = v * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let j = 0; j <= lon; j++) {
      const u = j / lon, th = u * Math.PI * 2;
      const nx = sp * Math.cos(th), ny = cp, nz = sp * Math.sin(th);
      verts.push(nx, ny, nz, nx, ny, nz, u, v);
    }
  }
  const stride = lon + 1;
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * stride + j, b = a + stride;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { vertices: new Float32Array(verts), indices: new Uint16Array(idx) };
}

export function buildUnitQuadUv() {
  return {
    vertices: new Float32Array([
      -1, -1, 0,  0, 0, 1,  0, 0,
       1, -1, 0,  0, 0, 1,  1, 0,
       1,  1, 0,  0, 0, 1,  1, 1,
      -1,  1, 0,  0, 0, 1,  0, 1
    ]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3])
  };
}
