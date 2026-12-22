// module/apps/sector/webway/webgl/webgl-shaders-fx.mjs
// GLSL-шейдеры монументов, линий, пыли, рунических аур, фракционных феноменов,
// искр душ и двухпроходного GPU Holographic Bloom Уровня 1.

// ── Шейдер 3: Литые 3D-монументы Призрачной Кости с Френелем и золотым светом ──
export const MONUMENT_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;
layout(location = 3) in float aEmissive;

uniform mat4 uViewProj;
uniform vec3 uTranslate;
uniform float uScale;
uniform float uRotY;

out vec3 vWorldPos;
out vec3 vNorm;
out vec3 vCol;
out float vEm;

void main() {
  float c = cos(uRotY), s = sin(uRotY);
  vec3 lp = vec3(aPos.x * c + aPos.z * s, aPos.y, -aPos.x * s + aPos.z * c) * uScale;
  vec3 ln = normalize(vec3(aNorm.x * c + aNorm.z * s, aNorm.y, -aNorm.x * s + aNorm.z * c));
  vWorldPos = lp + uTranslate;
  vNorm = ln;
  vCol = aCol;
  vEm = aEmissive;
  gl_Position = uViewProj * vec4(vWorldPos, 1.0);
}
`;

export const MONUMENT_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNorm;
in vec3 vCol;
in float vEm;

uniform vec3 uCamEye;
uniform float uAlpha;
uniform float uHighlight;
uniform float uBreached;

out vec4 outColor;

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamEye - vWorldPos);
  vec3 L1 = normalize(vec3(0.55, 0.82, 0.42));
  vec3 L2 = normalize(vec3(-0.65, 0.35, -0.52));

  float diff1 = max(dot(N, L1), 0.0);
  float diff2 = max(dot(N, L2), 0.0) * 0.35;
  float hemi = 0.5 + 0.5 * N.y;
  vec3 ambient = mix(vec3(0.56, 0.47, 0.34), vec3(0.98, 0.94, 0.84), hemi) * 0.56;

  vec3 H = normalize(L1 + V);
  float spec = pow(max(dot(N, H), 0.0), 26.0) * 0.42;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.8);

  vec3 lit = vCol * (ambient + vec3(1.06, 0.96, 0.78) * diff1 * 0.78 + vec3(0.88, 0.94, 1.0) * diff2);
  lit += vec3(1.0, 0.94, 0.74) * spec;
  lit += vec3(1.0, 0.88, 0.52) * fres * (0.28 + uHighlight * 0.45);
  lit = mix(lit, vCol * 1.18 + vec3(0.12, 0.10, 0.04), clamp(vEm, 0.0, 1.0));
  if (uBreached > 0.5) {
    lit = mix(lit, vec3(0.86, 0.16, 0.36), fres * 0.38);
  }
  if (uHighlight > 0.01) {
    lit += vec3(0.18, 0.14, 0.04) * uHighlight;
  }
  outColor = vec4(lit, uAlpha);
}
`;

// ── Шейдер 4: Вертикальные золотые оси узлов (plumb lines) и парящие золотые пылинки ──
export const LINE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aCol;
uniform mat4 uViewProj;
out vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const LINE_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 outColor;
void main() {
  outColor = vCol;
}
`;

export const DUST_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aSeed; // x = size, y = phase, z = kind (0=gold, 1=aqua spirit, 2=abyssal amber)
uniform mat4 uViewProj;
uniform float uTime;
uniform float uDistScale;
uniform float uDpr;
out float vAlpha;
out float vKind;
void main() {
  vec3 p = aPos;
  float ph = aSeed.y * 6.2831853;
  float drift = (aSeed.z > 1.5) ? 0.38 : 0.62;
  p.y += sin(uTime * drift + ph) * 16.0;
  p.x += cos(uTime * 0.28 + aSeed.y * 11.3) * 20.0;
  p.z += sin(uTime * 0.24 + aSeed.y * 15.7) * 16.0;
  vec4 clip = uViewProj * vec4(p, 1.0);
  gl_Position = clip;
  float persp = clamp(960.0 / max(120.0, clip.w), 0.55, 3.0);
  gl_PointSize = aSeed.x * persp * uDpr;
  vKind = aSeed.z;
  vAlpha = (aSeed.z > 1.5 ? 0.24 : 0.34) + 0.34 * (0.5 + 0.5 * sin(uTime * 0.95 + aSeed.y * 19.0));
}
`;

export const DUST_FS = `#version 300 es
precision highp float;
in float vAlpha;
in float vKind;
out vec4 outColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float g = pow(1.0 - d, 2.0);
  float star = exp(-abs(c.x) * 18.0) * exp(-abs(c.y) * 5.0) + exp(-abs(c.y) * 18.0) * exp(-abs(c.x) * 5.0);
  vec3 col = (vKind > 1.5)
    ? vec3(0.94, 0.66, 0.26)
    : ((vKind > 0.5) ? vec3(0.56, 0.96, 1.00) : vec3(1.00, 0.95, 0.76));
  float a = clamp((g + star * 0.28) * vAlpha, 0.0, 0.95);
  outColor = vec4(col, a);
}
`;

// ── Шейдер 5: 3D Рунические круги Аэльдари, Фракционные ауры доменов и Рунные Печати ──
export const AURA_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;   // -1..+1
layout(location = 2) in vec4 aMeta; // x = style, y = ownerId, z = phase, w = emphasis
uniform mat4 uViewProj;
out vec2 vUv;
out vec4 vMeta;
void main() {
  vUv = aUv;
  vMeta = aMeta;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const AURA_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vMeta;
uniform float uTime;
out vec4 outColor;

vec2 rot2(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}

void main() {
  vec2 p = vUv;
  float r = length(p);
  if (r > 1.0) discard;
  float style = vMeta.x;
  float owner = vMeta.y;
  float ph = vMeta.z;
  float emp = vMeta.w;
  float ang = atan(p.y, p.x);

  vec3 col = vec3(0.96, 0.84, 0.44);
  float alpha = 0.0;

  if (abs(style - 1.0) < 0.3) {
    float outer1 = exp(-abs(r - 0.92) * 52.0);
    float outer2 = exp(-abs(r - 0.84) * 56.0) * 0.72;
    float midR = exp(-abs(r - 0.62) * 48.0) * 0.80;
    float ticks = exp(-abs(r - 0.88) * 34.0) * smoothstep(0.45, 0.92, cos((ang + uTime * 0.14 + ph) * 24.0));
    float petals = exp(-abs(r - (0.72 + 0.09 * cos((ang - uTime * 0.22) * 12.0))) * 44.0) * 0.85;
    float innerStar = exp(-abs(r - (0.42 + 0.08 * cos((ang + uTime * 0.30) * 4.0))) * 42.0) * 0.75;
    float gemAng = abs(fract((ang + uTime * 0.14 + ph) / 1.5707963 + 0.5) - 0.5);
    float gems = exp(-pow((r - 0.88) * 18.0, 2.0) - pow(gemAng * 12.0, 2.0));
    float softDisc = exp(-r * r * 3.4) * 0.22;

    col = mix(vec3(0.95, 0.78, 0.34), vec3(1.0, 0.97, 0.84), outer1 + petals * 0.6);
    col = mix(col, vec3(0.36, 0.94, 0.98), clamp(gems * 1.2 + innerStar * 0.45, 0.0, 1.0));
    alpha = clamp((outer1 + outer2 + midR + ticks * 0.55 + petals + innerStar + gems + softDisc) * (0.64 + emp * 0.26), 0.0, 0.94);
  } else if (abs(style - 2.0) < 0.3 || abs(style - 3.0) < 0.3 || abs(style - 4.0) < 0.3) {
    float isSpec = step(2.5, style) * step(style, 3.5);
    float isTerm = step(3.5, style);
    float rOut = exp(-abs(r - 0.88) * 48.0);
    float rIn  = exp(-abs(r - 0.60) * 44.0) * 0.72;
    float nPet = isTerm > 0.5 ? 6.0 : (isSpec > 0.5 ? 8.0 : 6.0);
    float wave = exp(-abs(r - (0.74 + 0.07 * cos((ang + uTime * 0.26 + ph) * nPet))) * 40.0) * 0.78;
    float dots = exp(-pow((r - 0.88) * 19.0, 2.0)) * smoothstep(0.62, 0.96, cos((ang - uTime * 0.20) * nPet));
    float glow = exp(-r * r * 4.0) * 0.20;

    vec3 baseC = isTerm > 0.5
      ? vec3(0.28, 0.90, 0.96)
      : (isSpec > 0.5 ? vec3(1.00, 0.86, 0.42) : vec3(0.94, 0.80, 0.40));
    vec3 accentC = isTerm > 0.5
      ? vec3(0.92, 1.00, 1.00)
      : (isSpec > 0.5 ? vec3(0.98, 0.96, 0.86) : vec3(0.42, 0.92, 0.96));
    col = mix(baseC, accentC, clamp(dots + wave * 0.45, 0.0, 1.0));
    alpha = clamp((rOut + rIn + wave + dots + glow) * (0.58 + emp * 0.28), 0.0, 0.90);
  } else if (abs(style - 5.0) < 0.3) {
    if (abs(owner - 1.0) < 0.3) {
      float aR = ang + uTime * 0.24 + ph;
      float spikes = 0.72 + 0.20 * pow(clamp(0.5 + 0.5 * cos(aR * 10.0), 0.0, 1.0), 2.4);
      float bladeRing = exp(-abs(r - spikes) * 38.0);
      float innerDark = (1.0 - smoothstep(0.12, 0.86, r)) * 0.48;
      float venArc = exp(-abs(r - 0.54) * 44.0) * (0.5 + 0.5 * sin(aR * 5.0));
      col = mix(vec3(0.14, 0.04, 0.24), vec3(0.68, 0.22, 0.94), bladeRing);
      col = mix(col, vec3(0.26, 0.96, 0.62), venArc * 0.78);
      alpha = clamp((bladeRing * 0.92 + innerDark + venArc * 0.65) * (0.72 + emp * 0.22), 0.0, 0.92);
    } else if (abs(owner - 2.0) < 0.3) {
      float swirl = ang + (1.0 - r) * 4.5 - uTime * 0.85 + ph;
      float star8 = 0.68 + 0.18 * abs(sin(swirl * 4.0));
      float ring = exp(-abs(r - star8) * 32.0);
      float vortex = (0.5 + 0.5 * sin(swirl * 3.0)) * (1.0 - smoothstep(0.15, 0.92, r)) * 0.52;
      col = mix(vec3(0.46, 0.06, 0.22), vec3(0.98, 0.22, 0.44), clamp(ring + vortex * 0.7, 0.0, 1.0));
      col = mix(col, vec3(0.76, 0.26, 0.96), 0.35 * (0.5 + 0.5 * cos(swirl * 2.0)));
      alpha = clamp((ring * 0.90 + vortex) * (0.72 + emp * 0.22), 0.0, 0.92);
    } else if (abs(owner - 3.0) < 0.3) {
      vec2 q = rot2(p, uTime * 0.12 + ph);
      float oct = max(max(abs(q.x), abs(q.y)), (abs(q.x) + abs(q.y)) * 0.7071068);
      float octLine = exp(-abs(oct - 0.74) * 52.0);
      float octIn = exp(-abs(oct - 0.52) * 52.0) * 0.75;
      float seg = smoothstep(0.25, 0.65, cos((ang - uTime * 0.32) * 8.0));
      float darkBase = (1.0 - smoothstep(0.32, 0.82, oct)) * 0.42;
      col = mix(vec3(0.05, 0.14, 0.10), vec3(0.18, 0.98, 0.58), clamp(octLine + octIn * seg, 0.0, 1.0));
      alpha = clamp((octLine * 0.92 + octIn * seg * 0.75 + darkBase) * (0.72 + emp * 0.22), 0.0, 0.92);
    } else if (abs(owner - 4.0) < 0.3) {
      float hue = ang * 1.5 + uTime * 0.95 + r * 3.5 + ph;
      vec3 prism = 0.60 + 0.40 * cos(hue + vec3(0.0, 2.094, 4.188));
      vec2 q = rot2(p, uTime * 0.25 + ph);
      float diam = abs(q.x) + abs(q.y);
      float dLine = exp(-abs(diam - 0.82) * 44.0);
      float ring = exp(-abs(r - 0.86) * 44.0) * 0.85;
      float mist = exp(-r * r * 3.0) * 0.30;
      col = mix(prism, vec3(1.0, 0.98, 0.92), clamp(dLine * 0.55, 0.0, 1.0));
      alpha = clamp((dLine + ring + mist) * (0.68 + emp * 0.24), 0.0, 0.92);
    } else if (abs(owner - 5.0) < 0.3) {
      float rOut = exp(-abs(r - 0.86) * 48.0);
      float petals = exp(-abs(r - (0.68 + 0.08 * cos((ang + uTime * 0.22 + ph) * 8.0))) * 42.0);
      float glow = exp(-r * r * 3.5) * 0.28;
      col = mix(vec3(0.28, 0.88, 0.94), vec3(0.98, 0.92, 0.68), clamp(rOut * 0.7, 0.0, 1.0));
      alpha = clamp((rOut + petals * 0.85 + glow) * (0.64 + emp * 0.24), 0.0, 0.90);
    } else if (abs(owner - 6.0) < 0.3) {
      float rOut = exp(-abs(r - 0.84) * 46.0);
      float cog = exp(-abs(r - 0.74) * 34.0) * smoothstep(0.35, 0.85, cos((ang + uTime * 0.16) * 16.0));
      col = vec3(0.94, 0.74, 0.34);
      alpha = clamp((rOut + cog * 0.65) * 0.54, 0.0, 0.82);
    } else {
      float rOut = exp(-abs(r - 0.82) * 42.0) * (0.55 + 0.45 * smoothstep(0.1, 0.6, sin(ang * 5.0 + ph)));
      col = abs(owner - 7.0) < 0.3 ? vec3(0.76, 0.40, 0.28) : vec3(0.76, 0.68, 0.52);
      alpha = clamp(rOut * 0.42, 0.0, 0.65);
    }
  } else if (abs(style - 6.0) < 0.3) {
    vec2 q = rot2(p, uTime * 0.22 + ph);
    float ring = exp(-abs(r - 0.86) * 44.0);
    float ring2 = exp(-abs(r - 0.68) * 48.0) * 0.75;
    float aTri = atan(q.y, q.x);
    float triR = 0.56 / max(0.35, cos(mod(aTri + 3.14159265 / 3.0, 2.0943951) - 1.0471975));
    float tri = exp(-abs(r - triR * 0.62) * 36.0) * step(r, 0.74);
    float spear = exp(-abs(q.x) * 32.0) * step(abs(q.y), 0.72);
    float pulse = 0.74 + 0.26 * sin(uTime * 2.4 + ph * 8.0);
    col = mix(vec3(0.98, 0.42, 0.18), vec3(1.0, 0.88, 0.48), clamp(tri + spear, 0.0, 1.0));
    alpha = clamp((ring + ring2 + tri * 0.92 + spear * 0.85) * pulse * 0.92, 0.0, 0.96);
  } else {
    float sw = ang + (1.0 - r) * 5.0 - uTime * 1.0 + ph;
    float w = pow(clamp(0.5 + 0.5 * sin(sw * 3.0), 0.0, 1.0), 2.0) * (1.0 - smoothstep(0.15, 0.96, r));
    float rim = exp(-abs(r - (0.78 + 0.08 * sin(sw * 5.0))) * 28.0);
    col = mix(vec3(0.36, 0.06, 0.52), vec3(0.98, 0.20, 0.46), clamp(rim + w * 0.6, 0.0, 1.0));
    alpha = clamp((w * 0.65 + rim * 0.88) * (0.72 + emp * 0.22), 0.0, 0.94);
  }

  if (alpha < 0.01) discard;
  outColor = vec4(col, alpha * 0.72);
}
`;

// ── Шейдер 6: 3D Фракционные феномены над монументами ──
export const PHENOM_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aCenter;
layout(location = 1) in vec2 aCorner;
layout(location = 2) in vec4 aMeta;
uniform mat4 uViewProj;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTime;
out vec2 vUv;
out vec4 vMeta;
void main() {
  vUv = aCorner;
  vMeta = aMeta;
  vec3 c = aCenter;
  c.y += sin(uTime * 1.15 + aMeta.z * 6.2831853) * aMeta.w;
  vec3 wp = c + uCamRight * (aCorner.x * aMeta.y) + uCamUp * (aCorner.y * aMeta.y);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const PHENOM_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vMeta;
uniform float uTime;
out vec4 outColor;

void main() {
  vec2 p = vUv;
  float r = length(p);
  if (r > 1.0) discard;
  float kind = vMeta.x;
  float ph = vMeta.z;
  float ang = atan(p.y, p.x);

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (abs(kind - 1.0) < 0.3) {
    float coreMask = 1.0 - smoothstep(0.30, 0.36, r);
    float corona = exp(-abs(r - 0.37) * 26.0);
    float flareWave = 0.55 + 0.45 * sin(ang * 5.0 - uTime * 1.6 + ph * 8.0) * cos(ang * 3.0 + uTime * 1.1);
    float prominence = exp(-max(0.0, r - 0.35) * 4.4) * (0.45 + 0.55 * flareWave);
    float poisonHalo = exp(-pow((r - 0.62) * 3.8, 2.0)) * 0.38;

    vec3 coronaCol = mix(vec3(0.76, 0.22, 0.98), vec3(1.00, 0.62, 0.22), clamp(flareWave * 0.65, 0.0, 1.0));
    col = coronaCol * (corona * 1.45 + prominence * 0.85) + vec3(0.24, 0.92, 0.58) * poisonHalo;
    col = mix(col, vec3(0.04, 0.01, 0.07), coreMask);
    alpha = clamp(coreMask * 0.96 + corona * 0.95 + prominence * 0.72 + poisonHalo, 0.0, 0.98);
  } else if (abs(kind - 2.0) < 0.3) {
    float sw = ang + (1.0 - r) * 3.8 - uTime * 1.4 + ph;
    float rays = pow(clamp(0.5 + 0.5 * sin(sw * 6.0), 0.0, 1.0), 2.2) * exp(-r * 2.2);
    float pupil = exp(-pow(p.x * 6.5, 2.0) - pow(p.y * 2.2, 2.0));
    float halo = exp(-r * r * 4.2);
    col = mix(vec3(0.68, 0.10, 0.34), vec3(1.0, 0.34, 0.56), halo) + vec3(0.84, 0.26, 0.98) * rays * 0.75;
    col = mix(col, vec3(0.06, 0.01, 0.04), pupil * 0.92);
    alpha = clamp(halo * 0.82 + rays * 0.65, 0.0, 0.94);
  } else if (abs(kind - 3.0) < 0.3) {
    float ring1 = exp(-abs(r - 0.62) * 34.0) * smoothstep(0.1, 0.55, cos((ang + uTime * 0.6 + ph) * 3.0));
    float diam = exp(-abs(abs(p.x) + abs(p.y) - 0.34) * 36.0);
    float core = exp(-r * r * 14.0);
    col = mix(vec3(0.10, 0.88, 0.52), vec3(0.82, 1.0, 0.92), core * 0.85);
    alpha = clamp(ring1 * 0.88 + diam * 0.82 + core * 0.90, 0.0, 0.95);
  } else if (abs(kind - 4.0) < 0.3) {
    float hue = ang * 2.0 + uTime * 1.3 + ph * 6.0;
    vec3 prism = 0.58 + 0.42 * cos(hue + vec3(0.0, 2.094, 4.188));
    float star = exp(-abs(p.x) * 10.0 - abs(p.y) * 2.4) + exp(-abs(p.y) * 10.0 - abs(p.x) * 2.4);
    float halo = exp(-r * r * 4.5) * 0.65;
    col = mix(prism, vec3(1.0, 0.98, 0.94), clamp(star * 0.55, 0.0, 1.0));
    alpha = clamp(halo + star * 0.78, 0.0, 0.92);
  } else {
    vec2 q = vec2(p.x * (1.28 + max(0.0, p.y) * 0.65), p.y);
    float d = length(q);
    float gem = 1.0 - smoothstep(0.28, 0.40, d);
    float halo = exp(-d * d * 4.6) * 0.68;
    col = mix(vec3(0.22, 0.88, 0.96), vec3(1.0, 0.96, 0.82), gem * 0.65);
    alpha = clamp(gem * 0.90 + halo, 0.0, 0.94);
  }

  if (alpha < 0.01) discard;
  outColor = vec4(col, alpha * 0.72);
}
`;

// ── Шейдер 7: GPU-анимированные 3D-искры душ вдоль коридоров и осыпающиеся осколки тупиков ──
export const CORSPARK_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aA;
layout(location = 1) in vec3 aC;
layout(location = 2) in vec3 aB;
layout(location = 3) in vec4 aMeta;
uniform mat4 uViewProj;
uniform float uTime;
uniform float uDistScale;
uniform float uDpr;
out float vMode;
out float vAlpha;
out float vPhase;
void main() {
  float mode = aMeta.w;
  float t = fract(uTime * aMeta.x + aMeta.y);
  vec3 pos;
  float fade;
  if (mode > 6.5) {
    float rBase = aC.x * (0.20 + 0.85 * (1.0 - t));
    float ang = t * 14.0 * aC.y + aB.x + uTime * 2.2 * aC.y;
    float ca = cos(ang), sa = sin(ang);
    float tilt = aC.z;
    vec3 off = vec3(ca * rBase, sin(ang * 0.5 + aB.x) * aB.y * (1.0 - t * 0.5), sa * rBase);
    float ct = cos(tilt), st = sin(tilt);
    pos = aA + vec3(off.x, off.y * ct - off.z * st, off.y * st + off.z * ct);
    fade = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.75, 1.0, t));
  } else if (mode > 5.5) {
    float ease = t * (0.4 + 0.6 * t);
    pos = aA + aC * ease + aB * sin(uTime * 1.4 + aMeta.y * 19.0) * 6.0;
    pos.y -= ease * ease * 18.0;
    fade = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.62, 1.0, t));
  } else {
    float u = 1.0 - t;
    pos = u * u * aA + 2.0 * u * t * aC + t * t * aB;
    float swirl = sin(t * 14.0 + uTime * 2.2 + aMeta.y * 23.0) * 2.4;
    pos.y += swirl * 0.7;
    pos.x += cos(t * 12.0 - uTime * 1.9 + aMeta.y * 17.0) * 2.2;
    fade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));
  }
  vec4 clip = uViewProj * vec4(pos, 1.0);
  gl_Position = clip;
  float persp = clamp(1020.0 / max(120.0, clip.w), 0.65, 3.2);
  gl_PointSize = aMeta.z * persp * uDpr;
  vMode = mode;
  vAlpha = fade;
  vPhase = aMeta.y + uTime * 0.8;
}
`;

export const CORSPARK_FS = `#version 300 es
precision highp float;
in float vMode;
in float vAlpha;
in float vPhase;
out vec4 outColor;
void main() {
  vec2 c = (gl_PointCoord - 0.5) * 2.0;
  float d = length(c);
  if (d > 1.0) discard;

  vec3 col;
  float shape;
  if (vMode > 6.5) {
    float g = pow(1.0 - d, 1.9);
    float core = exp(-d * d * 7.5);
    shape = clamp(g + core * 0.45, 0.0, 1.0);
    float pick = fract(vPhase * 5.13);
    if (pick < 0.24) col = mix(vec3(0.06, 0.01, 0.12), vec3(0.46, 0.10, 0.68), g);
    else if (pick < 0.68) col = mix(vec3(0.68, 0.16, 1.00), vec3(1.00, 0.74, 1.00), core);
    else col = mix(vec3(1.00, 0.14, 0.42), vec3(1.00, 0.68, 0.88), core);
  } else if (vMode > 5.5) {
    float cs = cos(vPhase * 2.2), sn = sin(vPhase * 2.2);
    vec2 rc = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs);
    float diam = abs(rc.x) * 1.45 + abs(rc.y) * 0.92;
    if (diam > 0.92) discard;
    shape = 1.0 - smoothstep(0.28, 0.92, diam);
    col = mix(vec3(0.96, 0.88, 0.70), vec3(0.92, 0.24, 0.42), fract(vPhase * 3.17) > 0.5 ? 0.65 : 0.15);
  } else {
    float g = pow(1.0 - d, 2.2);
    float core = exp(-d * d * 8.0);
    shape = clamp(g + core * 0.55, 0.0, 1.0);
    if (vMode < 0.5) col = mix(vec3(1.0, 0.84, 0.34), vec3(1.0, 0.99, 0.90), core);
    else if (vMode < 1.5) col = mix(vec3(0.78, 0.18, 1.00), vec3(1.00, 0.26, 0.58), core);
    else if (vMode < 2.5) col = mix(vec3(0.98, 0.48, 0.18), vec3(1.0, 0.86, 0.48), core);
    else if (vMode < 3.5) col = mix(vec3(0.96, 0.84, 0.46), vec3(0.68, 0.98, 1.0), core);
    else if (vMode < 4.5) col = mix(vec3(0.42, 1.0, 0.93), vec3(1.00, 1.00, 0.96), core);
    else col = mix(vec3(0.22, 0.92, 1.00), vec3(0.92, 1.00, 1.00), core);
  }

  float a = shape * vAlpha * (vMode > 5.5 ? 0.88 : 0.92);
  if (a < 0.02) discard;
  outColor = vec4(col, a);
}
`;

// ── Шейдеры 8–10: Двухпроходный GPU Holographic Bloom ──
export const BLOOM_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
out vec4 outColor;
void main() {
  vec3 c = texture(uSceneTex, vUv).rgb;
  float br = max(c.r, max(c.g, c.b));
  float knee = 0.20;
  float thresh = 0.42;
  float soft = clamp(br - thresh + knee, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-4);
  float contrib = max(soft, br - thresh) / max(br, 1e-4);
  outColor = vec4(c * max(0.0, contrib), 1.0);
}
`;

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
}
`;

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
  vec3 col = base + glow * (1.0 - base * 0.48);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
