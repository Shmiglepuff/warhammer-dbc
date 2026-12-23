import { PLANET_ART_HEADER, PLANET_ART_GLSL } from "./planet-art-shaders.mjs";
// One local coordinate frame and one material for the system, sector and dossier.
import { PLANET_CLASS as C } from "./planet-presets.mjs";

export const PLANET_STAR_GLSL = `
float saturatePlanet(float x) { return clamp(x, 0.0, 1.0); }
float sqPlanet(float x) { return x * x; }

vec3 planetAxis(float tilt) {
  float angle = 0.27 + fract(uSeed * 0.17) * 0.24 - tilt;
  return normalize(vec3((fract(uSeed * 0.31) - 0.5) * 0.52, cos(angle), sin(angle)));
}

vec3 planetCoords(vec3 n, vec3 axis, float spin) {
  vec3 east = normalize(cross(axis, vec3(0, 0, 1)));
  vec3 p = vec3(dot(n, east), dot(n, axis), dot(n, cross(east, axis)));
  return rotY(p, spin);
}

float planetSpin() {
  return uTime * (uKind == 10 ? 0.045 : 0.055) + fract(uSeed * 0.137) * 6.2831853;
}

// Input noise is one hardware-filtered lookup in the existing 32³ tile.
// Rotating octaves keeps the cubic lattice invisible, even at the poles.
float planetFbm(vec3 p, float detail) {
  const mat3 twist = mat3(0.0,0.8,0.6, -0.8,0.36,-0.48, -0.6,-0.48,0.64);
  float weight = 0.51;
  float sum = 0.5;
  for (int i = 0; i < 5; i++) {
    if (i >= 3 && detail < 0.02) break;
    sum += (noise3(p) - 0.5) * weight * (i < 3 ? 1.0 : detail);
    p = twist * p * 2.087 + 7.13;
    weight *= 0.50;
  }
  return sum;
}

// h is the ray/sphere discriminant. Compute the pixel width before the hit
// branch, while the neighbouring fragments still have valid derivatives.
float starCoverage(float h) {
  float halfWidth = max(0.00001, 0.72 * length(vec2(dFdx(h), dFdy(h))));
  return smoothstep(-halfWidth, halfWidth, h);
}

float starPixel(vec2 local) {
  return max(length(dFdx(local)), length(dFdy(local)));
}

// Footprint of the unit sphere for the sector and system camera rays
// ro = (vLocal, 3.6), rd = normalize(vec3(0.08 * vLocal, -1.0)).
float starDiscPixel(vec2 local) {
  const float lens = 0.08;
  const float scale = 1.0 + 3.6 * lens;
  return starPixel(local) * sqrt(scale * scale - lens * lens);
}

// Band-limit each octave separately, including the first one for tiny stars.
// The unresolved part of the signal tends to its mean.
float starFbm(vec3 p, float footprint) {
  const mat3 twist = mat3(0.0,0.8,0.6, -0.8,0.36,-0.48, -0.6,-0.48,0.64);
  float weight = 0.51;
  float sum = 0.5;
  for (int i = 0; i < 5; i++) {
    if (footprint >= 1.0) break;
    float visibility = 1.0 - smoothstep(0.24, 1.0, footprint);
    sum += (noise3(p) - 0.5) * weight * visibility;
    p = twist * p * 2.087 + 7.13;
    footprint *= 2.087;
    weight *= 0.5;
  }
  return sum;
}

vec3 planetStar(vec3 p, vec3 seed, float view, float pixel) {
  // Foreshortening near the limb increases the patch covered by a pixel.
  float footprint = pixel * inversesqrt(max(max(view * view, pixel), 0.000001));
  vec3 flow = p * 4.7 + seed + uTime * vec3(0.078, -0.051, 0.0);
  float macro = starFbm(flow, footprint * 4.7);
  float plasma = starFbm(p * 14.5 + seed + macro * 2.8 - uTime * 0.10, footprint * 17.0);
  float flux = abs(plasma - 0.48 + 0.22 * (macro - 0.5));
  float width = inversesqrt(1.0 + sqPlanet(footprint * 74.0));
  float filament = mix(exp(-24.0 * width * flux) * width, 0.24, smoothstep(0.018, 0.052, footprint));
  float cells = starFbm(p * 64.0 + seed + plasma * 2.3 + uTime * 0.16, footprint * 72.0);
  float grains = mix(smoothstep(0.56, 0.80, cells), 0.048, smoothstep(0.005, 0.013, footprint));
  // Keep the larger convection granules when the small cells become subpixel.
  float granules = starFbm(p * 34.0 + seed + plasma * 1.46 - uTime * 0.08, footprint * 38.0);
  grains += 0.46 * (granules - 0.5);
  float heat = smoothstep(0.30, 0.72, 0.34 * macro + 0.45 * plasma + 0.21 * cells + 0.12 * (granules - 0.5));
  float rim = pow(1.0 - view, 2.5);
  if (uVariant == 3) {
    return vec3(0.028, 0.031, 0.057) + uColB * macro * 0.15 + uColA * filament * heat * 1.46
      + mix(uAtmoCol, vec3(0.94, 0.96, 1.0), 0.45) * rim * 1.9;
  }
  vec3 hot = uColA;
  if (uVariant == 5) {
    float ph = p.x * 2.4 + p.y * 3.1 + macro * 2.8 - uTime * 0.7;
    hot = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
  }
  vec3 color = mix(uColB * 0.35, hot * 1.21, heat);
  color += mix(hot, vec3(1.0, 0.99, 0.9), 0.68) * (0.65 * filament + grains * 0.75);
  return max(color, vec3(0.0)) * (0.51 + pow(view, 0.65)) + uAtmoCol * rim * 0.85;
}

`;

export const PLANET_SURFACE_GLSL = `
${PLANET_STAR_GLSL}
uniform vec4 uSurface;
uniform sampler2D uCityMap;
${PLANET_ART_HEADER}
${PLANET_ART_GLSL}

float ringOpacity(float r) {
  if (uHasArt == 1) return artRingOpacity(r);
  float disk = smoothstep(1.24, 1.34, r) * (1.0 - smoothstep(1.94, 2.12, r));
  float gap = smoothstep(0.012, 0.044, abs(r - 1.68));
  float cut = smoothstep(0.003, 0.018, abs(r - 1.91));
  return disk * (0.055 + 0.90 * gap * cut);
}

void planetRings(vec3 ro, vec3 rd, vec3 axis, vec3 light, float tSphere, out vec4 front, out vec4 back) {
  front = vec4(0.0);
  back = vec4(0.0);
  float denom = dot(rd, axis);
  if (uHasRing != 1 || abs(denom) < 0.002) return;
  float t = -dot(ro, axis) / denom;
  if (t <= 0.0) return;
  vec3 p = ro + rd * t;
  float r = length(p);
  float disk = ringOpacity(r);
  if (disk <= 0.0) return;
  float band = 0.50 + 0.24 * sin(r * 36.0 + uSeed);
  band += (noise3(vec3(r * 41.0, uSeed * 0.017, 1.0)) - 0.5) * 0.52;
  band += 0.12 * sin(r * 375.0) / (1.0 + 54.0 * fwidth(r));
  float shadow = smoothstep(0.92, 1.04, r * r - sqPlanet(min(dot(p, light), 0.0)));
  vec3 dust = mix(uColB, vec3(1.0, 0.88, 0.71), 0.56);
  if (uHasArt == 1) {
    int mode = int(ART_RINGS.x);
    dust = mix(ART_LAND,ART_AIR,0.36);
    if (mode == 2) dust = mix(ART_AIR,vec3(0.94,0.97,1.0),0.66);
    if (mode == 5) {
      disk *= smoothstep(0.28,0.69,noise3(p*31.0)) * (0.74 + noise3(p*78.0));
      dust = mix(ART_PALETTE,ART_LAND,band);
    }
    if (mode == 6) { dust = 2.4 * ART_LIGHT; shadow = 1.0; }
  }
  vec3 color = dust * (0.55 + band * 0.88) * (0.20 + shadow * 0.85);
  vec4 ring = vec4(color, disk * saturatePlanet(0.51 + band * 0.53));
  if (t < tSphere) front = ring;
  else back = ring;
}

vec3 giantBands(vec3 p, float a, float b, float c, float detail) {
  vec2 h = (p.xy - vec2(-0.21, -0.11)) * vec2(0.69, 1.42);
  float r = length(h);
  float lat = p.y + 0.10 * (a - 0.5) + 0.047 * (b - 0.5) + 0.024 * (c - 0.5);
  lat += 0.068 * sin(r * 21.0) * exp(-r * 4.0);
  float belts = 0.48 + 0.20 * sin(18.0*lat) + 0.12 * sin(57.0*lat) + 0.11 * sin(116.0*lat);
  belts += 0.058 * detail * sin(321.0*lat) + 0.22 * (c - 0.5);
  vec3 gas = mix(uColA * 0.34, uColB, smoothstep(0.12, 0.70, belts));
  gas = mix(gas, vec3(1.0, 0.87, 0.64), smoothstep(0.63, 0.95, belts));
  float eye = r + 0.036 * (b - 0.5);
  vec3 eyeColor = mix(vec3(0.80, 0.32, 0.14), vec3(0.95, 0.88, 0.69), 0.5 + 0.45 * sin(154.0 * eye));
  return mix(gas, eyeColor, (1.0 - smoothstep(0.076, 0.124, eye)) * step(0.0, p.z));
}

// Apply development on top of the selected geology. A fortress on ice
// keeps its glaciers, a forge on an ocean world retains the archipelagos.
void planetSettlements(int role, vec3 P, vec3 seed, float night, float terrain, float water,
  inout vec3 rock, inout vec3 glow, inout float clouds) {
  if (role == 0) return;
  if (role == ${C.feral}) {
    rock *= mix(vec3(0.61, 1.12, 0.62), vec3(1.0), water);
    return;
  }

  float island = 1.0 - 0.87 * water;
  float urban = 0.52;
  vec3 lamps = vec3(1.00, 0.48, 0.10);
  vec2 atlas = vec2(atan(P.x, P.z + 1e-6) / 6.2831853 + 0.5 + seed.y, asin(clamp(P.y,-1.0,1.0)) / 3.14159265 + 0.5);
#ifdef PLANET_ATLAS_BAKE
  vec4 grid = textureLod(uCityMap, atlas, 0.45);
#else
  vec4 grid = texture(uCityMap, atlas, -0.5);
#endif
  float districts = smoothstep(0.06, 0.53, grid.b);
  float roads = grid.a;
  float field = noise3(floor(P * 46.0 + seed) * 0.4);
  if (role == ${C.hive}) {
    urban = 1.55;
    island = 1.0 - water * 0.45;
    rock = mix(rock, vec3(0.29, 0.30, 0.32) * (0.55 + field), 0.63 * districts);
  } else if (role == ${C.forge}) {
    urban = 1.22;
    lamps = vec3(1.0, 0.21, 0.027);
  } else if (role == ${C.agri}) {
    vec3 fields = mix(vec3(0.13,0.28,0.07), vec3(0.85,0.61,0.19), field);
    rock = mix(rock, fields, 0.82 * island);
    urban = 0.28;
  } else if (role == ${C.civilised}) {
    lamps = vec3(1.0, 0.72, 0.4);
    urban = 0.91;
  } else if (role == ${C.industrial}) {
    lamps = vec3(0.24, 0.69, 1.0);
    urban = 1.04;
    rock *= 0.66 + 0.54 * field;
    clouds *= 1.36;
  } else if (role == ${C.mining} || role == ${C.quarry}) {
    float cut = smoothstep(0.02, 0.45, grid.b);
    float terraces = fract(16.0 * grid.b + 0.76 * terrain);
    vec3 ore = role == ${C.mining} ? vec3(0.60,0.21,0.07) : vec3(0.70,0.68,0.57);
    rock = mix(rock, ore * (0.44 + terraces), cut * 0.9);
    urban = role == ${C.mining} ? 0.68 : 0.35;
  } else if (role == ${C.fortress} || role == ${C.knight}) {
    float rampart = exp(-85.0 * abs(grid.b - 0.23));
    rock *= 1.0 - 0.36 * districts;
    lamps = role == ${C.knight} ? vec3(1.0,0.63,0.12) : vec3(0.34,0.72,1.0);
    glow += lamps * rampart * 0.51;
    urban = role == ${C.knight} ? 0.47 : 0.88;
  } else if (role == ${C.shrine} || role == ${C.cardinal}) {
    float cathedral = smoothstep(0.35, 0.53, grid.b);
    rock = mix(rock, vec3(0.86,0.76,0.53), 0.49 * island);
    lamps = vec3(1.0,0.76,0.30);
    urban = role == ${C.cardinal} ? 1.26 : 0.75;
    glow += lamps * (cathedral + 0.58 * roads) * urban;
  } else if (role == ${C.cemetery}) {
    rock *= vec3(0.55,0.63,0.72) * (0.64 + 0.61 * field);
    lamps = vec3(0.38,0.91,0.79);
    urban = 0.34;
  } else if (role == ${C.pleasure}) {
    rock = mix(rock, mix(vec3(0.06,0.69,0.54), vec3(0.98,0.82,0.51), island), 0.32);
    lamps = vec3(0.93,0.38,0.91);
    urban = 0.81;
  } else if (role == ${C.feudal} || role == ${C.frontier}) {
    urban = role == ${C.feudal} ? 0.24 : 0.47;
    rock *= role == ${C.feudal} ? vec3(1.1,0.91,0.74) : vec3(0.78,1.06,0.97);
    grid *= districts;
  } else if (role == ${C.research} || role == ${C.penal}) {
    lamps = role == ${C.research} ? vec3(0.10,0.88,1.0) : vec3(1.0,0.10,0.038);
    glow += lamps * 1.34 * smoothstep(0.46, 0.51, grid.b);
    grid *= 0.65 * districts;
  } else if (role == ${C.warZone}) {
    float strike = smoothstep(0.46,0.54,grid.b) * (0.85 + 0.15 * sin(uTime * 2.0 + grid.r * 3.0));
    glow += vec3(1.0,0.20,0.03) * strike * 2.1;
    rock *= 1.0 - 0.7 * districts;
    lamps = vec3(1.0,0.21,0.09);
  } else if (role == ${C.quarantine}) {
    lamps = vec3(0.72,1.0,0.09);
    rock *= vec3(0.81,1.18,0.57);
    urban = 0.24;
  }
  glow += (lamps * (grid.r * 1.6 + grid.b * 0.44) + mix(lamps, vec3(1.0), 0.63) * grid.g)
    * urban * island * (0.24 + 1.26 * night);
}

vec3 shadePlanet(vec3 P, vec3 N, vec3 V, vec3 L, vec3 axis, vec3 seed,
  vec3 star, float highlight, float starPixelSize, out float rimBreak) {
  rimBreak = 0.0;
  float sun = dot(N, L);
  float view = saturatePlanet(dot(N, V));
  if (uKind == 10) return planetStar(P, seed, view, starPixelSize);
  float edge = 1.0 - view;
  float night = 1.0 - smoothstep(-0.4, 0.42, sun);
  float detail = 1.0 - smoothstep(0.013, 0.056, max(length(dFdx(P)), length(dFdy(P))));
  if (uHasArt == 1) return shadePlanetArt(P,N,L,V,axis,star,detail,highlight,rimBreak);

  int role = int(uSurface.x);
  float air = uSurface.y;
  bool jungle = uSurface.z == 1.0;
  bool toxic = (int(uSurface.w) & 1) != 0 && uKind != 6;
  bool impact = (int(uSurface.w) & 2) != 0 || uIsPlanetoid == 1;
  float a = planetFbm(P * 3.1 + seed, detail);
  float b = planetFbm(P * 8.6 + seed + 1.7 * a, detail);
  float c = planetFbm(P * 21.3 + seed + 1.46 * b, detail);
  float rough = saturatePlanet(0.5 + (a - 0.51) * 2.5 + (b - 0.5) * 1.3 + (c - 0.5) * 0.8);
  float depth = b * 0.56 + c * 0.44;
  float water = 0.0;
  float glint = 0.0;
  float clouds = 0.0;
  vec3 glow = vec3(0.0);
  vec3 sky = uAtmoCol;
  vec3 rock = mix(uColA * 0.46, uColB * 1.4, rough);

  if (uKind == 6) {
    rock = giantBands(P, a, b, c, detail);
    depth = 0.0;
  } else if (uKind == 0 || uKind == 7) {
    float height = a * 0.79 + b * 0.15 + c * 0.06;
    float shore = uKind == 7 ? 0.596 : jungle ? 0.444 : 0.501;
    float level = height - shore;
    water = 1.0 - smoothstep(-0.008, 0.004, level);
    vec3 ocean = mix(uColA * vec3(0.11, 0.22, 0.35), uColA * 1.24, smoothstep(-0.25, -0.02, level));
    ocean = mix(ocean, vec3(0.09,0.68,0.61), smoothstep(-0.043, 0.0, level));
    vec3 foliage = jungle ? vec3(0.07,0.42,0.13) : mix(vec3(0.29,0.42,0.16), uColB, 0.62);
    vec3 land = mix(foliage * 0.49, foliage * 1.46, smoothstep(0.33,0.69,b));
    land = mix(land, vec3(0.57,0.46,0.28), smoothstep(0.059,0.19,level) * (jungle ? 0.23 : 0.92));
    land = mix(land, vec3(0.91,0.74,0.43), 0.75 * (1.0 - smoothstep(0.0,0.010,level)));
    rock = mix(land, ocean, water);
    float cap = smoothstep(0.80, 0.90, abs(P.y) + 0.16 * (b - 0.5));
    rock = mix(rock, vec3(0.82,0.93,0.97), cap);
    depth *= 1.0 - water;
    glint = water * (1.0 - cap) * 1.08;
    vec3 q = rotY(P, uTime * 0.013);
    vec2 d = q.xy - vec2(-0.34,0.14);
    float twist = 3.2 * exp(-dot(d,d)*11.0);
    q.xy = mat2(cos(twist),sin(twist),-sin(twist),cos(twist)) * d + vec2(-0.34,0.14);
    float swirl = planetFbm(q * 5.2 + seed + 1.7 * planetFbm(q * 2.9 + seed, detail) + 0.32 * c, detail);
    clouds = smoothstep(0.48,0.735,swirl);
  } else if (uKind == 1 || uKind == 8) {
    rock = mix(vec3(0.045,0.109,0.16), uColB * 1.13, rough);
    float h = planetFbm(P * vec3(7,17,6) + seed + a * 1.95 + b * 0.35, detail);
    clouds = smoothstep(0.46,0.79,h) * 0.78;
    glint = (1.0 - smoothstep(0.31,0.44,a)) * 0.62;
  } else if (uKind == 2 || uKind == 4) {
    rock = mix(uColA * 0.31, uColB * 1.12, rough);
    clouds = smoothstep(0.50,0.83,b) * 0.35;
  } else if (uKind == 3) {
    float crack = abs(a - 0.482 + (b - 0.5) * 0.17 + (c - 0.5) * 0.132);
    rock = mix(uColA * vec3(0.12,0.42,0.53), uColB * 1.12, smoothstep(0.012,0.14,crack));
    rock *= 0.61 + 0.62*b;
    glow = vec3(0.07,0.53,0.9) * exp(-185.0 * crack);
    float arc = exp(-40.0 * abs(abs(P.y) - 0.747 - 0.18 * (b - 0.5)));
    glow += vec3(0.03,1.0,0.64) * night * arc * (0.10 + 0.51 * c) * air;
    glint = 0.40;
  } else if (uKind == 5) {
    vec3 q = rotY(P, P.y * 0.78 + 0.37 * b);
    float dune = planetFbm(q * 2.8 + seed + vec3(0.0, a * 1.13, 0.14 * b), detail);
    dune += 0.026 * sin(132.0 * a + 7.0 * b) * detail;
    rock = mix(uColA * vec3(0.49,0.24,0.22), uColB, smoothstep(0.27,0.64,dune));
    rock = mix(rock, vec3(0.95,0.8,0.54), smoothstep(0.546,0.66,dune + 0.11*c));
    rock *= 0.78 + 0.38*c;
    clouds = smoothstep(0.60,0.87,b) * 0.45;
  }

  if (uKind == 9 || impact) {
    // The F1 channel of uNoise3D supplies two scales of impact basins.
    float r = voronoiCrater3(P * 3.05 + seed * 0.55);
    float small = voronoiCrater3(P * 9.2 - seed);
    float bowl = smoothstep(0.135,0.27,r) - 1.0;
    float rim = exp(-sqPlanet((r-0.285)*24.0));
    float pits = exp(-sqPlanet((small-0.245)*28.0)) - 1.0 + smoothstep(0.1,0.22,small);
    float erosion = (1.0 - water) * (impact ? 1.0 : 0.60);
    rock *= 1.0 + (bowl * 0.41 + rim * 0.52 + pits * detail * 0.28) * erosion;
    depth += (bowl * 0.38 + rim * 0.23 + pits * detail * 0.08) * erosion;
  }
  if (uKind == 4 || uKind == 2 || role == ${C.forge}) {
    float seam = abs(planetFbm(P * 4.8 + seed + 0.24 * b, detail) - 0.505 + 0.013 * (c - 0.5));
    float riv = exp(-92.0 * seam) * (0.21 + smoothstep(0.35,0.68,c) * 0.83);
    vec3 lava = uSurface.z == 2.0 && uVariant == 3 ? vec3(0.46,0.94,0.04) : vec3(1.0,0.15,0.016);
    glow += lava * (riv*1.9 + exp(-23.0*seam)*0.4) + vec3(1.0,0.8,0.043) * riv*riv*riv;
  }
  if (toxic) {
    sky = mix(sky, vec3(0.69,0.87,0.17), 0.83);
    clouds = max(clouds, smoothstep(0.38,0.82,b) * 0.58);
  }

  if (uShattered == 1) {
    float canyon = abs(P.x * 0.76 + P.y * 0.65 + (a - 0.5) * 0.30 + (b - 0.5) * 0.14);
    float rift = 1.0 - smoothstep(0.012,0.068,canyon);
    float crack = exp(-56.0 * abs(a - 0.51 + 0.22 * (b-0.5) + 0.06 * (c-0.5)));
    float fault = max(rift, crack);
    rock = mix(rock * 0.58, vec3(0.06,0.045,0.045), 1.0 - smoothstep(0.05,0.15,canyon));
    clouds = 0.0;
    glint = 0.05;
    glow += vec3(1.0,0.18,0.02) * fault * 1.65 + vec3(1.0,0.77,0.34) * fault*fault*fault;
    rimBreak = smoothstep(0.45,0.88,fault) * smoothstep(0.30,0.74,edge);
    sky = vec3(0.92,0.28,0.08);
    air = 0.45;
  } else if (uKind != 6) {
    planetSettlements(role, P, seed, night, rough, water, rock, glow, clouds);
  }

  float shadow = 1.0;
  if (uHasRing == 1 && abs(dot(L,axis)) > 0.01) {
    float t = -dot(N,axis) / dot(L,axis);
    if (t > 0.0) shadow -= ringOpacity(length(N + t * L)) * 0.56;
  }
  float day = pow(saturatePlanet((sun + 0.055)*0.95),0.65) * shadow;
  float fill = 0.135 + 0.069 * view;
  vec3 lamp = mix(vec3(0.62,0.75,1.0), vec3(1.10,1.0,0.94), smoothstep(-0.44,0.32,sun));
  lamp *= mix(vec3(1.0), star, 0.30);
  vec2 slope = vec2(dFdx(depth),dFdy(depth));
  vec2 lightXY = mix(vec2(-0.63,0.39), L.xy, smoothstep(-0.7,0.1,sun));
  float relief = clamp(1.0 - dot(slope,lightXY) * (0.6 + 3.6 * detail),0.58,1.42);
  float grain = (noise3(P * 255.0 + seed) - 0.5) * detail;
#ifdef PLANET_ATLAS_BAKE
  if (uSurface.w == 1.0) rock = mix(rock, vec3(0.52,0.65,0.09) * (0.36 + rough), 0.72);
  return rock * relief * (1.0 + 0.26 * grain) + glow * 0.88;
#else
  vec3 color = rock * (fill + 0.93 * day) * lamp * relief * (1.0 + 0.23 * grain);
  vec3 halfRay = L + V;
  float reflection = pow(saturatePlanet(dot(halfRay, N) * inversesqrt(max(1e-6,dot(halfRay,halfRay)))),87.0);
  color += vec3(0.97,0.92,0.83) * glint * reflection * day;
  vec3 mist = toxic ? vec3(0.80,0.91,0.53) : vec3(1.0,0.982,0.96);
  color = mix(color, mist * (0.12 + 0.93 * day) * (0.78 + 0.48 * c), saturatePlanet(air * clouds));
  color += glow * (1.0 - 0.35 * clouds);
  float rim = edge * edge * edge;
  color += sky * (air * ((0.14 + 0.94 * day) * rim + 0.061 * night + 0.21 * edge * edge * day)
    + (0.14 + air * 0.54 + 0.31 * day) * exp(-28.0 * view) + highlight * 0.25 * rim);
  return color;
#endif
}
`;
