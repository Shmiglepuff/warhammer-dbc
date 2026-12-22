// The planet constructor is an optional presentation override. Uniform vectors
// are packed once per resolved recipe, even while orbit and camera matrices move.
const fields = ["relief", "ocean", "climate", "clouds", "cities", "sky", "rings", "anomaly",
  "palette", "land", "sea", "air", "light"];
const packed = new WeakMap();

export function setPlanetArtUniforms(gl, u, spec) {
  if (u.uHasArt == null) return;
  const recipe = spec?.isMasked ? null : spec?.art;
  gl.uniform1i(u.uHasArt, recipe ? 1 : 0);
  if (!recipe || u["uArt[0]"] == null) return;
  let data = packed.get(recipe);
  if (!data) {
    data = new Float32Array(fields.length * 3);
    fields.forEach((name, i) => data.set(recipe[name], i * 3));
    packed.set(recipe, data);
  }
  gl.uniform3fv(u["uArt[0]"], data);
}

export const PLANET_ART_HEADER = `
uniform int uHasArt;
uniform vec3 uArt[${fields.length}];
${fields.map((name, i) => "#define ART_" + name.toUpperCase() + " uArt[" + i + "]").join("\n")}

vec3 surfaceAxis(float tilt) {
  if (uHasArt == 0 || ART_RINGS.x == 0.0) return planetAxis(tilt);
  float angle = mix(0.10, 0.92, ART_RINGS.z) - tilt;
  return normalize(vec3(0.32 * (fract(uSeed * 0.013) - 0.5), cos(angle), sin(angle)));
}

float artAir() {
  if (uHasArt == 0) return uSurface.y;
  int mode = int(ART_SKY.x);
  float density = mode == 2 ? 0.39 : mode == 3 ? 1.65 : mode == 6 ? 1.92 : 1.0;
  return mode == 0 ? 0.0 : ART_SKY.y * density * 1.32;
}

float artRingOpacity(float r) {
  int mode = int(ART_RINGS.x);
  float start = mode == 4 ? 1.08 : 1.29;
  float disk = smoothstep(start, start + 0.10, r) * (1.0 - smoothstep(2.0, 2.12, r));
  float gap = smoothstep(0.013, 0.052, abs(r - 1.72));
  if (mode == 3) gap = smoothstep(0.11, 0.16, abs(r - 1.64));
  if (mode == 1) disk *= 0.55 + 0.22 * sin(r * 28.0);
  if (mode == 6) disk *= 0.49 + 0.49 * cos(r * 53.0);
  return min(1.0, ART_RINGS.y * disk * gap * 1.21);
}
`;

export const PLANET_ART_GLSL = `
float artScale(vec3 layer) { return exp2(layer.z * 3.8 - 1.9); }

float artLine(float d, float width) {
  return 1.0 - smoothstep(width * 0.28, width, abs(d));
}

// Short, broken arcs and radial strokes on a tiled spherical chart.
float artGlyph(vec2 uv, float k) {
  vec2 p = fract(uv * vec2(2,1) * k) - 0.5;
  float radius = length(p);
  float arc = artLine(radius - 0.30, 0.023) * step(-0.19,p.x);
  float spoke = artLine(p.x + 0.31 * p.y, 0.019) * step(radius,0.42);
  return max(arc, spoke) + artLine(radius - 0.105,0.015);
}

vec3 shadePlanetArt(vec3 P, vec3 N, vec3 L, vec3 V, vec3 axis, vec3 star, float detail,
  float highlight, out float rimBreak) {
  vec3 seed = mod(vec3(uSeed),vec3(997,991,937)) / 31.0;
  float sun = dot(N,L);
  float view = saturatePlanet(dot(N,V));
  float edge = 1.0 - view;
  float night = 1.0 - smoothstep(-0.35,0.34,sun);
  vec2 uv = vec2(atan(P.x,P.z+1e-6) / 6.2831853 + 0.5, asin(clamp(P.y,-1.0,1.0)) / 3.14159265 + 0.5);
  float grain = noise3(P * 173.0 + seed) - 0.5;
  float k = ART_RELIEF.x > 0.0 && ART_RELIEF.y > 0.0 ? artScale(ART_RELIEF) : 1.0;
  vec3 rockP = P * k;
  float a = planetFbm(rockP * 3.0 + seed,detail);
  float b = planetFbm(rockP * 8.7 + seed + 1.65*a,detail);
  float c = planetFbm(rockP * 21.3 + seed + 1.32*b,detail);
  float rough = 0.75*a + 0.18*b + 0.07*c;
  float elevation = rough;
  float coverage = 0.0;
  float gloss = 0.0;
  vec3 glow = vec3(0.0);
  vec3 sky = ART_AIR;
  rimBreak = 0.0;
  int mode = int(ART_RELIEF.x);
  float strength = mode == 0 ? 0.0 : ART_RELIEF.y;
  if (mode == 2) elevation = 0.67*b + 0.33*c - 0.065;
  if (mode == 3) elevation = 0.83 - abs(rough - 0.51) * 2.58 + (b-0.5)*0.46;
  if (mode == 4) {
    float r = voronoiCrater3(rockP * 3.1 + seed);
    elevation += 0.28 * exp(-sqPlanet((r-0.30)*23.0)) - 0.41 * (1.0 - smoothstep(0.15,0.28,r));
  }
  if (mode == 5) elevation = 0.27 + 0.53*smoothstep(0.002,0.078,abs(rough-0.5)) + (b-0.5)*0.38;
  if (mode == 6) {
    float lat = k*P.y + 0.084*(a-0.5) + 0.040*(b-0.5) + 0.02*(c-0.5);
    float r = length((P.xy-vec2(-0.21,-0.13))*vec2(0.69,1.42));
    lat += 0.084*sin(r*21.0)*exp(-r*4.3);
    elevation = 0.5 + 0.19*sin(18.0*lat) + 0.14*sin(57.0*lat) + 0.09*sin(116.0*lat) + 0.18*(c-0.5);
  }
  float h = mix(0.5, elevation, strength);
  vec3 ground = mix(ART_PALETTE, ART_LAND, saturatePlanet(0.24 + 0.34*strength + 2.46*(h-0.5)));
  float height = strength * (0.50 * elevation + 0.32*b + 0.18*c);
  ground *= 1.0 + strength * (0.24 * detail * grain + (c - 0.5) * 0.42);

  mode = int(ART_OCEAN.x);
  if (mode > 0 && ART_OCEAN.y > 0.0) {
    float wave = planetFbm(P * 7.5 * artScale(ART_OCEAN) + seed.yzx,detail);
    float depth = mix(0.13,0.87,ART_OCEAN.y) - h + (wave-0.5)*0.25;
    coverage = smoothstep(-0.005,0.009,depth);
    float shallow = 1.0 - smoothstep(0.001,0.085,depth);
    float current = exp(-24.0*abs(wave-0.52));
    vec3 fluid = ART_SEA * (0.28 + 0.93*shallow + 0.31*wave);
    gloss = 0.79;
    if (mode == 1) fluid += ART_AIR * shallow * 0.33;
    if (mode == 2) {
      fluid = mix(mix(ART_SEA,vec3(0.92,0.98,1.0),0.74),ART_SEA*0.30,current);
      gloss = 0.26;
    }
    if (mode == 3) {
      fluid = ART_SEA * 0.25;
      glow += coverage * mix(ART_LIGHT,vec3(1.0,0.12,0.01),0.69) * (0.24 + wave + 1.64*current);
      gloss = 0.05;
    }
    if (mode == 4) {
      fluid = mix(fluid,vec3(0.42,0.77,0.06),0.70);
      glow += coverage * vec3(0.29,0.48,0.018) * (current + 0.58*shallow);
    }
    if (mode == 5) {
      fluid = mix(ART_SEA,vec3(0.65,0.69,0.78),0.80) * (0.52 + wave + edge);
      gloss = 2.45;
    }
    if (mode == 6) {
      fluid = mix(ART_SEA, ART_AIR, wave);
      glow += coverage * mix(ART_SEA,ART_LIGHT,current) * (0.28 + 0.68*current);
    }
    ground = mix(ground,fluid,coverage);
    height = mix(height,mode == 2 ? 0.44*wave : 0.12*wave,coverage);
  }

  mode = int(ART_CLIMATE.x);
  if (mode > 0) {
    float bio = planetFbm(P * 5.2 * artScale(ART_CLIMATE) + seed.zxy + 0.57 * b,detail);
    float amount = ART_CLIMATE.y;
    float region = smoothstep(0.72-0.53*amount,0.90-0.53*amount,bio);
    float mask = region * (1.0 - coverage) * min(1.0,amount * 3.0);
    vec3 biome = ART_LAND;
    if (mode == 1) {
      float pole = abs(P.y) + 0.27 * (bio-0.5);
      mask = smoothstep(1.09-0.69*amount,1.16-0.69*amount,pole);
      biome = mix(ART_AIR,vec3(0.88,0.96,1.0),0.82) * (0.73 + bio*0.56);
    }
    if (mode == 2) biome = mix(vec3(0.64,0.21,0.065),vec3(0.96,0.80,0.52),bio + 0.1*sin(bio*148.0));
    if (mode == 3) biome = mix(vec3(0.018,0.14,0.05),vec3(0.21,0.61,0.09),b);
    if (mode == 4) biome = vec3(0.27,0.26,0.28) * (0.49+c);
    if (mode == 5) {
      biome = mix(vec3(0.23,0.14,0.025),vec3(0.50,0.75,0.07),c);
      glow += mask * vec3(0.28,0.42,0.026) * exp(-38.0*abs(bio-0.59));
    }
    if (mode == 6) {
      biome = mix(ART_AIR,vec3(0.73,0.37,0.91),floor(b*6.0)/6.0);
      glow += mask * ART_LIGHT * artLine(fract(bio*9.0)-0.47,0.07);
    }
    ground = mix(ground,biome,mask);
  }

  mode = int(ART_CITIES.x);
  if (mode > 0) {
    float freq = artScale(ART_CITIES);
    vec2 gridUV = vec2(uv.x*max(1.0,round(freq)) + seed.z + sin(uv.x*6.2831853) * freq*0.056, 0.5 + (uv.y-0.5)*(0.71+0.22*freq));
    // Keep the longitude wrap out of derivative-based mip selection.
    vec2 dx = dFdx(gridUV), dy = dFdy(gridUV);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    vec4 lights = textureGrad(uCityMap,gridUV,dx*0.78,dy*0.78);
    float bead = smoothstep(0.30,0.50,lights.b);
    float gain = lights.r*1.35 + lights.g + lights.b*0.28;
    vec3 lamps = ART_LIGHT;
    if (mode == 1) gain *= smoothstep(0.14,0.34,lights.b);
    if (mode == 2) gain = gain*1.4 + lights.a*0.94;
    if (mode == 3) {
      gain += 1.28*exp(-74.0*abs(b-0.50)) * lights.b;
      lamps = mix(lamps,vec3(1.0,0.17,0.02),0.76);
    }
    if (mode == 4) gain = 1.24*lights.a + artLine(lights.b-0.24,0.042);
    if (mode == 5) gain = 0.47*gain + bead*1.95 + 0.56*lights.a;
    if (mode == 6) gain = artGlyph(uv,max(2.0,round(6.0*freq))) * smoothstep(0.32,0.57,b);
    glow += lamps * gain * ART_CITIES.y * (0.45+night*1.75) * (1.0 - 0.74*coverage);
  }

  mode = int(ART_CLOUDS.x);
  float veil = 0.0;
  vec3 mist = vec3(0.97,0.98,1.0);
  if (mode > 0) {
    vec3 q = rotY(P,uTime*0.016);
    if (mode == 2) q *= vec3(0.68,3.2,0.72);
    if (mode == 3) q = rotY(q,q.y*1.48 + 0.18*c);
    if (mode == 4 || mode == 6) {
      vec2 d = q.xy - vec2(-0.32,0.13);
      float spin = 4.1*exp(-dot(d,d)*9.2);
      q.xy += mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*d - d;
    }
    float vapor = planetFbm(q * 5.2 * artScale(ART_CLOUDS) + seed + a*1.74 + 0.31*c,detail);
    veil = smoothstep(0.62-ART_CLOUDS.y*0.33,0.89-ART_CLOUDS.y*0.33,vapor)*min(1.0,ART_CLOUDS.y*2.7);
    if (mode == 1) veil = ART_CLOUDS.y*(0.13+0.38*vapor);
    if (mode == 5) mist = vec3(0.37,0.29,0.26);
    if (mode == 6) glow += ART_AIR * exp(-94.0*abs(vapor-0.55)) * ART_CLOUDS.y * (0.54+0.43*sin(uTime*3.4));
  }

  mode = int(ART_ANOMALY.x);
  float anomaly = ART_ANOMALY.y;
  if (mode > 0) {
    float freq = artScale(ART_ANOMALY);
    float fault = planetFbm(P * 4.7 * freq + seed.yxz + 0.39*b,detail);
    float fissure = exp(-85.0*abs(fault-0.50));
    vec3 pulse = ART_LIGHT;
    if (mode == 2) {
      vec2 d = P.xy - vec2(0.13,-0.13);
      float r = length(d);
      float spiral = sin(atan(d.y,d.x+1e-6)*4.0 + r*32.0*freq + fault*2.7-uTime*0.7);
      fissure = smoothstep(0.24,0.96,spiral)*exp(-r*1.9);
    }
    if (mode == 3) fissure = artGlyph(uv,max(2.0,round(4.0*freq))) * smoothstep(0.30,0.57,fault);
    if (mode == 4) {
      pulse = mix(vec3(0.32,0.02,0.63),vec3(1.0,0.06,0.42),b);
      fissure = smoothstep(0.41,0.67,fault) * (0.32 + 0.81*c) + fissure;
    }
    if (mode == 5) {
      pulse = mix(ART_AIR,vec3(0.72,0.82,1.0),0.72);
      fissure *= 1.68 * (0.60+0.38*sin(uTime*5.7 + a*14.0));
    }
    if (mode == 6) {
      float rift = artLine(P.x*0.76 + P.y*0.65 + 0.33*(fault-0.5), 0.066);
      fissure = max(fissure,rift);
      pulse = mix(ART_LIGHT,vec3(1.0,0.25,0.012),0.72);
      ground *= 1.0 - 0.54*anomaly;
      rimBreak = smoothstep(0.42,0.89,fissure)*smoothstep(0.32,0.73,edge)*anomaly;
    }
    glow += pulse * anomaly * fissure * 2.32;
  }

  mode = int(ART_SKY.x);
  float air = artAir();
  if (mode == 4) sky = mix(sky,vec3(0.68,0.92,0.12),0.76);
  if (mode == 5) {
    float stream = planetFbm(P * 9.0 * artScale(ART_SKY) + seed + uTime*0.034,detail);
    float arc = exp(-35.0*abs(abs(P.y)-0.73-0.26*(stream-0.5)));
    glow += mix(sky,vec3(0.05,1.0,0.54),0.70)*arc*air*(0.16 + 1.41*night);
  }
  float day = pow(saturatePlanet((sun+0.055)*0.95),0.65);
  if (uHasRing == 1 && abs(dot(L,axis)) > 0.01) {
    float t = -dot(N,axis)/dot(L,axis);
    if (t > 0.0) day *= 1.0 - 0.58*artRingOpacity(length(N+t*L));
  }
  float relief = clamp(1.0 - dot(vec2(dFdx(height),dFdy(height)),L.xy)*(0.57+3.85*detail),0.56,1.44);
  vec3 color = ground * relief * (0.145 + 0.058*view + 0.94*day) * mix(vec3(1.0),star,0.29);
  vec3 bisector = L+V;
  float spec = pow(saturatePlanet(dot(N,bisector)*inversesqrt(max(1e-6,dot(bisector,bisector)))),80.0);
  color += vec3(0.97,0.94,0.86)*gloss*coverage*day*spec;
  color = mix(color,mist*(0.118+0.94*day)*(0.77+0.46*c),veil);
  color += glow * (1.0 - 0.36*veil);
  float halo = pow(edge, mix(1.63,5.6,ART_SKY.z));
  color += sky * (air * ((0.21 + 0.86*day) * halo + 0.064 * night + 0.65*exp(-27.0*view))
    + (mode == 6 ? air*0.78*halo : 0.0) + highlight * 0.22 * edge*edge);
  return color;
}
`;
