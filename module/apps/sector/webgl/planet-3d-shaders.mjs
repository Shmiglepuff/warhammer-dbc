// module/apps/sector/webgl/planet-3d-shaders.mjs
// GLSL ES 3.00 шейдеры процедурного 3D-рендерера планет, газовых гигантов, звёзд и сингулярностей для досье.

export const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

// Единый мощный 3D-рейтрейсер планеты / газового гиганта / звезды / чёрной дыры
export const PLANET_FS = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uSeed;
uniform float uSpin;
uniform float uTilt;
uniform int uKind;     // 0:terra/agri, 1:hive/throne, 2:forge/mars, 3:ice, 4:lava/death, 5:desert, 6:gas, 7:ocean, 8:shrine/fortress, 9:barren/dead, 10:star, 11:singularity
uniform int uVariant;  // подтип звезды/сингулярности (11: 0=ЧД, 1=БД, 2=КД; 10: 1=зелёная, 2=варп, 3=тёмная, 4=магнетар, 5=призма, 6=Вольф-Райе)
uniform int uHasRing;  // 0 | 1
uniform int uShattered;// 0 | 1 (расколотый / Экстерминатус мир)
uniform vec3 uColA;    // основной цвет поверхности / моря / ядра
uniform vec3 uColB;    // цвет континентов / полос / коры
uniform vec3 uAtmoCol; // цвет атмосферы / короны / огней
uniform float uSizeScale; // визуальный масштаб сферы/сингулярности в 3D-превью (0.60..1.26)

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0,0,0));
  float n100 = hash31(i + vec3(1,0,0));
  float n010 = hash31(i + vec3(0,1,0));
  float n110 = hash31(i + vec3(1,1,0));
  float n001 = hash31(i + vec3(0,0,1));
  float n101 = hash31(i + vec3(1,0,1));
  float n011 = hash31(i + vec3(0,1,1));
  float n111 = hash31(i + vec3(1,1,1));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p = p * 2.07 + vec3(13.1, 7.7, 19.3);
    a *= 0.49;
  }
  return v;
}

float ridged3(vec3 p) {
  float v = 0.0;
  float a = 0.56;
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
    v += a * n * n;
    p = p * 2.15 + vec3(5.3, 17.1, 11.7);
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

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  // Слегка приподнимаем сферу в баннере досье, если экран широкий (эффект Cartographia40K)
  vec2 uv = (vUv * 2.0 - 1.0) * aspect;
  float wideHero = smoothstep(1.35, 1.95, aspect.x);
  uv.y -= wideHero * 0.16;
  uv /= clamp(uSizeScale > 0.05 ? uSizeScale : 1.0, 0.52, 1.38);

  vec3 ro = vec3(0.0, 0.0, 3.05);
  vec3 rd = normalize(vec3(uv * 0.58, -1.0));

  // Деликатный глубокий космос за сферой: редкие чёткие звёзды без «снега»
  vec2 stCell = floor(gl_FragCoord.xy / 18.0);
  vec2 stLocal = fract(gl_FragCoord.xy / 18.0);
  float stSeed = hash31(vec3(stCell, uSeed));
  vec2 stPos = vec2(hash31(vec3(stCell, uSeed + 13.0)), hash31(vec3(stCell, uSeed + 29.0))) * 0.7 + 0.15;
  float stDist = length(stLocal - stPos) * 18.0;
  float stOn = step(0.84, stSeed);
  float stGlow = stOn * exp(-stDist * stDist * 0.95) * (0.35 + 0.65 * fract(stSeed * 37.3));
  vec3 stTint = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.90, 0.72), fract(stSeed * 19.7));
  vec3 bg = vec3(0.012, 0.017, 0.028) + uAtmoCol * (0.065 * exp(-dot(uv, uv) * 1.05)) + stTint * stGlow;

  float R = 1.0;
  float b = dot(ro, rd);
  float c = dot(ro, ro) - R * R;
  float h = b * b - c;

  vec3 lightDir = normalize(vec3(0.68, 0.42, 0.60));
  vec3 seedVec = vec3(fract(uSeed * 0.013) * 19.0, fract(uSeed * 0.029) * 23.0, fract(uSeed * 0.047) * 17.0);

  // Сингулярности: 0 = Чёрная дыра, 1 = Белая дыра, 2 = Красная дыра (Гадекс)
  if (uKind == 11) {
    vec3 ringN = normalize(vec3(0.14, 0.92, 0.36));
    float denom = dot(rd, ringN);
    vec3 col = bg;
    float dCenter = length(cross(ro, rd));
    if (uVariant == 1) {
      // Белая дыра: ослепительное антигравитационное ядро, расходящиеся ударные кольца и лучи выброса
      float core = 1.0 - smoothstep(0.42, 0.56, dCenter);
      float burst = exp(-dCenter * 2.2) * 1.45;
      float wave1 = exp(-pow((dCenter - (0.62 + fract(uTime * 0.28) * 1.15)) * 12.0, 2.0)) * 0.72;
      float wave2 = exp(-pow((dCenter - (0.62 + fract(uTime * 0.28 + 0.5) * 1.15)) * 12.0, 2.0)) * 0.58;
      float rayAng = atan(uv.y, uv.x);
      float rays = pow(max(0.0, 0.5 + 0.5 * sin(rayAng * 8.0 + uTime * 0.5)), 4.0) * exp(-dCenter * 1.35) * 0.85;
      float jet = exp(-abs(uv.x) * 14.0) * smoothstep(0.25, 0.85, abs(uv.y)) * exp(-abs(uv.y) * 0.95) * 0.95;
      col += mix(uAtmoCol, vec3(1.0, 0.98, 0.94), 0.36) * (burst + wave1 + wave2 + rays + jet);
      if (abs(denom) > 0.002) {
        float tRing = -dot(ro, ringN) / denom;
        if (tRing > 0.0) {
          vec3 rp = ro + rd * tRing;
          float rr = length(rp);
          if (rr > 0.54 && rr < 1.95) {
            float ang = atan(rp.z, rp.x) - uTime * 0.95 - (1.8 / (rr + 0.20));
            float band = fbm3(vec3(cos(ang) * rr * 2.4, sin(ang) * rr * 2.4, rr * 4.0 - uTime * 0.8));
            float env = smoothstep(0.54, 0.72, rr) * (1.0 - smoothstep(1.22, 1.95, rr));
            vec3 dCol = mix(uColB, uColA, smoothstep(0.25, 0.82, band));
            col += dCol * env * (0.75 + band * 1.1);
          }
        }
      }
      col = mix(col, vec3(1.0, 0.99, 0.96) * 1.65, core);
      outColor = vec4(aces(col), 1.0);
      return;
    }
    if (uVariant == 2) {
      // Красная дыра (Аномалия Гадекса): багровый разлом реальности, рваная спираль и летящие наружу искры
      float tearWob = (ridged3(vec3(uv * 4.5, uTime * 0.35 + uSeed)) - 0.5) * 0.09;
      float dTear = dCenter + tearWob;
      float p1 = (dTear - 0.52) * 14.0;
      float p2 = (dTear - 0.68) * 4.0;
      float riftRim = exp(-(p1 * p1)) * 2.5 + exp(-(p2 * p2)) * 0.85;
      vec3 riftHot = mix(uColA, vec3(1.0, 0.94, 0.86), 0.36);
      col += mix(uColA, riftHot, 0.38) * riftRim;
      if (abs(denom) > 0.002) {
        float tRing = -dot(ro, ringN) / denom;
        if (tRing > 0.0) {
          vec3 rp = ro + rd * tRing;
          float rr = length(rp);
          if (rr > 0.52 && rr < 2.05) {
            float ang = atan(rp.z, rp.x) - uTime * 0.85 + (2.6 / (rr + 0.14));
            float band = ridged3(vec3(cos(ang) * rr * 2.6, sin(ang) * rr * 2.6, rr * 4.5 - uTime * 0.55));
            float env = smoothstep(0.52, 0.72, rr) * (1.0 - smoothstep(1.25, 2.05, rr));
            vec3 diskCol = mix(uColB, uColA, smoothstep(0.22, 0.82, band))
              + riftHot * smoothstep(0.76, 0.96, band) * 0.9;
            float behind = step(0.0, rp.z);
            float holeMask = smoothstep(0.45, 0.53, dTear);
            col += diskCol * env * (0.72 + band * 1.45) * mix(holeMask, 1.0, behind);
          }
        }
      }
      // Выброшенные из разлома светящиеся искры-обломки
      float spAng = atan(uv.y, uv.x);
      float spN = hash31(vec3(floor(spAng * 9.0), floor(dCenter * 8.0 - uTime * 1.4), uSeed));
      float sparks = smoothstep(0.90, 0.99, spN) * smoothstep(0.50, 0.72, dCenter) * (1.0 - smoothstep(1.25, 1.85, dCenter));
      col += mix(uAtmoCol, vec3(1.0, 0.92, 0.82), 0.35) * sparks * 2.4;
      float hole = 1.0 - smoothstep(0.44, 0.50, dTear);
      float veins = pow(max(1e-4, ridged3(vec3(uv * 7.0, uTime * 0.4 + uSeed))), 4.0) * hole;
      col = mix(col, uColB * 0.06 + uColA * veins * 0.95, hole);
      outColor = vec4(aces(col), 1.0);
      return;
    }
    // Чёрная дыра (стандартная релятивистская сингулярность)
    float p1 = (dCenter - 0.52) * 16.0;
    float p2 = (dCenter - 0.62) * 4.5;
    float photonRing = exp(-(p1 * p1)) * 2.1;
    float outerLens = exp(-(p2 * p2)) * 0.65;
    col += mix(uColA, vec3(1.0, 0.93, 0.78), 0.55) * (photonRing + outerLens);
    if (abs(denom) > 0.002) {
      float tRing = -dot(ro, ringN) / denom;
      if (tRing > 0.0) {
        vec3 rp = ro + rd * tRing;
        float rr = length(rp);
        if (rr > 0.56 && rr < 1.85) {
          float ang = atan(rp.z, rp.x) + uTime * 0.65 + (2.4 / (rr + 0.15));
          float band = fbm3(vec3(cos(ang) * rr * 2.5, sin(ang) * rr * 2.5, rr * 4.2));
          float env = smoothstep(0.56, 0.74, rr) * (1.0 - smoothstep(1.18, 1.85, rr));
          float doppler = 0.72 + 0.42 * clamp(rp.x / max(rr, 0.1), -1.0, 1.0);
          vec3 diskCol = mix(uColB, mix(uColA, vec3(1.0, 0.96, 0.90), 0.45), smoothstep(0.32, 0.85, band)) * doppler;
          float behind = step(0.0, rp.z);
          float holeMask = smoothstep(0.46, 0.52, dCenter);
          float visDisk = mix(holeMask, 1.0, behind);
          col += diskCol * env * (0.65 + band * 1.25) * visDisk;
        }
      }
    }
    float hole = 1.0 - smoothstep(0.46, 0.50, dCenter);
    col = mix(col, vec3(0.004, 0.005, 0.009), hole);
    outColor = vec4(aces(col), 1.0);
    return;
  }

  // Пересечение с кольцами (для газовых гигантов и окольцованных миров)
  vec3 ringN = normalize(vec3(0.18, 0.91, 0.37));
  float tSphere = (h >= 0.0) ? (-b - sqrt(h)) : 1e9;
  vec4 ringBack = vec4(0.0);
  vec4 ringFront = vec4(0.0);
  if (uHasRing == 1) {
    float denom = dot(rd, ringN);
    if (abs(denom) > 0.002) {
      float tR = -dot(ro, ringN) / denom;
      if (tR > 0.0) {
        vec3 rp = ro + rd * tR;
        float rr = length(rp);
        if (rr > 1.24 && rr < 2.08) {
          float bands = sin(rr * 38.0 + uSeed) * 0.5 + 0.5;
          float fine = fbm3(vec3(rr * 11.0, atan(rp.z, rp.x) * 0.8, uSeed * 0.1));
          float env = smoothstep(1.24, 1.36, rr) * (1.0 - smoothstep(1.86, 2.08, rr));
          float cassini = 1.0 - smoothstep(0.01, 0.055, abs(rr - 1.66)) * 0.78;
          // Тень планеты на кольце!
          float bSh = dot(rp, lightDir);
          float cSh = dot(rp, rp) - R * R;
          float inShadow = (bSh < 0.0 && (bSh * bSh - cSh) > 0.0) ? 0.16 : 1.0;
          vec3 rCol = mix(uColB * 0.78, uAtmoCol * 1.15, bands * 0.5 + fine * 0.5) * (0.45 + 0.75 * inShadow);
          float rAlpha = clamp(env * cassini * (0.34 + bands * 0.34 + fine * 0.25), 0.0, 0.84);
          if (tR < tSphere) ringFront = vec4(rCol, rAlpha);
          else ringBack = vec4(rCol, rAlpha);
        }
      }
    }
  }

  vec3 col = mix(bg, ringBack.rgb, ringBack.a);

  // Мягкое внешнее свечение атмосферы / солнечной короны вокруг лимба
  float dRim = length(cross(ro, rd));
  if (uKind == 10) {
    float corona = exp(-max(0.0, dRim - 0.96) * 4.2) * 1.15;
    float rays = 0.75 + 0.25 * fbm3(vec3(uv * 3.5, uTime * 0.25));
    vec3 corCol = uAtmoCol;
    if (uVariant == 3) {
      // Тёмная звезда: резкое серебристо-фиолетовое кольцо полного затмения
      float eclRing = exp(-pow((dRim - 1.01) * 18.0, 2.0)) * 2.1;
      float stream = pow(max(0.0, 0.5 + 0.5 * sin(atan(uv.y, uv.x) * 6.0 + uTime * 0.22)), 2.0) * exp(-max(0.0, dRim - 0.98) * 3.0);
      col += mix(uAtmoCol, vec3(0.92, 0.95, 1.0), 0.45) * (eclRing + stream * 0.65);
    } else if (uVariant == 4) {
      // Магнетар: биполярные магнитные дуги и полярные джеты
      float arcR = abs(length(vec2(abs(uv.x) - 0.72, uv.y * 0.75)) - 0.85);
      float magArc = exp(-arcR * 18.0) * smoothstep(0.90, 1.04, dRim) * 0.95;
      float jet = exp(-abs(uv.x) * 16.0) * smoothstep(0.88, 1.25, abs(uv.y)) * exp(-abs(uv.y) * 0.7) * 1.1;
      col += corCol * (corona * rays + magArc) + mix(uAtmoCol, vec3(0.84, 0.94, 1.0), 0.40) * jet;
    } else if (uVariant == 5) {
      // Призматическая звезда: переливчатая радужная корона
      float ph = atan(uv.y, uv.x) * 2.0 + dRim * 3.5 - uTime * 0.9;
      corCol = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
      col += corCol * corona * (0.9 + 0.35 * rays);
    } else if (uVariant == 6) {
      // Звезда Вольфа-Райе: внешняя оболочка ионизированного звёздного ветра
      float shell = exp(-pow((dRim - 1.38) * 9.0, 2.0)) * (0.65 + 0.35 * fbm3(vec3(uv * 4.5, uTime * 0.35)));
      col += corCol * corona * rays + mix(uAtmoCol, vec3(0.96, 0.36, 0.82), 0.38) * shell * 1.25;
    } else {
      col += corCol * corona * rays;
    }
  } else {
    float halo = exp(-max(0.0, dRim - 0.98) * 9.5) * 0.42;
    col += uAtmoCol * halo;
  }

  if (h >= 0.0) {
    vec3 hitP = ro + rd * tSphere;
    vec3 N = normalize(hitP);
    vec3 V = -rd;
    vec3 P = rotY(rotX(N, uTilt), uSpin + uTime * 0.065);
    float ndl = dot(N, lightDir);
    float diff = smoothstep(-0.14, 0.92, ndl);
    float night = 1.0 - smoothstep(-0.22, 0.16, ndl);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(max(1e-4, 1.0 - ndv), 3.1);

    if (uKind == 10) {
      // 3D кипящая плазма звезды с экзотическими подтипами (uVariant 0..6)
      float gran = fbm3(P * 5.8 + seedVec + vec3(uTime * 0.22, -uTime * 0.15, 0.0));
      float flare = ridged3(P * 3.4 - vec3(uTime * 0.18));
      float limb = pow(max(1e-4, ndv), 0.42);
      if (uVariant == 3) {
        // Тёмная звезда: обсидиановый затменный диск с тлеющими трещинами коры и ярким серебряным ободом
        float cracks = pow(max(1e-4, ridged3(P * 5.6 + seedVec * 0.7)), 4.2);
        vec3 darkCrust = vec3(0.022, 0.024, 0.040) + uColB * gran * 0.14;
        col = darkCrust + uColA * cracks * 1.75 + mix(uAtmoCol, vec3(0.94, 0.96, 1.0), 0.45) * pow(max(1e-4, 1.0 - ndv), 2.3) * 1.85;
      } else if (uVariant == 5) {
        // Призматическая звезда: переливчатый спектр по поверхности и лимбу
        float ph = (P.x * 2.4 + P.y * 3.1 + gran * 2.8) - uTime * 0.7;
        vec3 specCol = 0.55 + 0.45 * cos(ph + vec3(0.0, 2.094, 4.188));
        vec3 sCol = mix(specCol, vec3(1.0, 0.99, 0.97), smoothstep(0.64, 0.94, gran + flare * 0.32));
        col = sCol * (0.78 + 0.90 * limb) + specCol * fres * 1.1;
      } else {
        vec3 sCol = mix(uColB, uColA, clamp(gran * 0.8 + flare * 0.45, 0.0, 1.0));
        vec3 hotCore = mix(uColA, vec3(1.0, 0.99, 0.97), 0.72);
        sCol = mix(sCol, hotCore, smoothstep(0.62, 0.95, gran + flare * 0.35));
        col = sCol * (0.75 + 0.95 * limb) + uAtmoCol * fres * 0.85;
      }
    } else if (uKind == 6) {
      // Газовый гигант: пропускаем 5 тяжёлых FBM для рельефа (не используются у гигантов!)
      float turb = fbm3(P * 4.4 + seedVec + vec3(uTime * 0.06, 0.0, 0.0));
      float lat = sin((P.y * 8.5 + turb * 2.4) * 1.6) * 0.5 + 0.5;
      float storm = exp(-dot(P - normalize(vec3(0.45, -0.22, 0.86)), P - normalize(vec3(0.45, -0.22, 0.86))) * 24.0);
      vec3 surf = mix(uColA, uColB, smoothstep(0.18, 0.86, lat));
      surf = mix(surf, uAtmoCol * 1.25, storm * 0.55);
      vec3 H = normalize(lightDir + V);
      float spec = pow(max(1e-4, clamp(dot(N, H), 0.0, 1.0)), 28.0);
      vec3 lit = surf * (0.07 + diff * 1.12) + vec3(1.0, 0.96, 0.90) * spec * 0.06 * diff;
      lit += uAtmoCol * fres * (0.34 + diff * 0.85);
      col = lit;
    } else {
      // Рельеф и процедурный бамп
      float e = 0.025;
      float f0 = fbm3(P * 3.2 + seedVec);
      float fDetail = fbm3(P * 9.2 + seedVec * 1.4);
      float ridge = ridged3(P * 4.6 + seedVec * 0.8);
      float fx = fbm3((P + vec3(e, 0, 0)) * 3.2 + seedVec) - f0;
      float fy = fbm3((P + vec3(0, e, 0)) * 3.2 + seedVec) - f0;
      vec3 Nb = normalize(N - vec3(fx, fy, 0.0) * 1.45);
      float bDiff = smoothstep(-0.12, 0.95, dot(Nb, lightDir));
      vec3 H = normalize(lightDir + V);
      float spec = pow(max(1e-4, clamp(dot(Nb, H), 0.0, 1.0)), 28.0);

      vec3 surf = uColA;
      float specMask = 0.06;
      vec3 emissive = vec3(0.0);
      float cloudAmt = 0.0;

      if (uKind == 1) {
        // Мир-улей / Тронный мир: пепельные континенты, тёмные моря и концентрированные кластеры шпилей на ночной стороне
        float plate = smoothstep(0.32, 0.72, f0 * 0.70 + fDetail * 0.30);
        float trenches = smoothstep(0.50, 0.86, ridge);
        surf = mix(uColA * 0.58, uColB * 0.96, plate);
        surf = mix(surf, uColB * 1.18, trenches * 0.34);
        float metroMask = smoothstep(0.52, 0.78, f0);
        float spireCore = smoothstep(0.62, 0.88, fDetail) * metroMask;
        float artery = pow(max(1e-4, clamp(ridged3(P * 11.0 + seedVec), 0.0, 1.0)), 4.6) * metroMask;
        vec3 cityCol = mix(vec3(1.0, 0.76, 0.36), uAtmoCol * 1.18, 0.48);
        emissive = cityCol * (spireCore * 1.35 + artery * 1.10) * (night * 1.18 + 0.14);
        cloudAmt = 0.24;
      } else if (uKind == 2) {
        // Мир-кузница (Марс / Феррум-Ноктис): ржавые каньоны, индустриальные плиты, оранжевые жерла кузниц
        float dust = smoothstep(0.28, 0.76, f0 * 0.7 + ridge * 0.3);
        surf = mix(uColA * 0.75, uColB * 1.1, dust);
        float vents = pow(max(1e-4, clamp(ridged3(P * 10.0 + seedVec), 0.0, 1.0)), 5.2);
        emissive = vec3(1.0, 0.44, 0.14) * vents * (night * 1.15 + 0.28);
        cloudAmt = 0.15;
      } else if (uKind == 3) {
        // Ледяной мир (Фенрис / Валхалла / Нокс): ледниковые плато, глубокие сапфировые разломы, снежные шапки и кристальный блик
        float iceSheet = smoothstep(0.28, 0.76, f0 * 0.72 + fDetail * 0.28);
        float crevasse = pow(max(1e-4, clamp(ridged3(P * 7.8 + seedVec * 1.1), 0.0, 1.0)), 3.2);
        float frostCap = smoothstep(0.58, 0.88, abs(P.y) + (f0 - 0.5) * 0.24);
        surf = mix(uColA * 0.76, uColB * 1.12, iceSheet);
        surf = mix(surf, uColA * 0.42 + uAtmoCol * 0.22, crevasse * 0.56);
        surf = mix(surf, vec3(0.90, 0.95, 1.0), frostCap * 0.45);
        specMask = mix(0.42, 0.18, frostCap);
        cloudAmt = 0.24;
      } else if (uKind == 4) {
        // Вулканический / Мир смерти: базальтовая кора + пылающие реки лавы
        float crust = smoothstep(0.32, 0.70, f0);
        surf = mix(uColA * 0.45, uColB * 0.75, crust);
        float lava = pow(max(1e-4, clamp(ridged3(P * 6.8 + seedVec + vec3(uTime * 0.02)), 0.0, 1.0)), 3.6);
        emissive = vec3(1.0, 0.34, 0.08) * lava * 1.65;
        cloudAmt = 0.12;
      } else if (uKind == 5) {
        // Пустынный мир (Талларн): барханы и скальные плато
        float dune = fbm3(vec3(P.x * 5.2, P.y * 9.5, P.z * 5.2) + seedVec);
        surf = mix(uColA * 0.82, uColB * 1.14, smoothstep(0.28, 0.78, dune * 0.65 + f0 * 0.35));
        cloudAmt = 0.10;
      } else if (uKind == 6) {
        // Газовый гигант: динамические широтные полосы и вихри штормов
        float turb = fbm3(P * 4.4 + seedVec + vec3(uTime * 0.06, 0.0, 0.0));
        float lat = sin((P.y * 8.5 + turb * 2.4) * 1.6) * 0.5 + 0.5;
        float storm = exp(-dot(P - normalize(vec3(0.45, -0.22, 0.86)), P - normalize(vec3(0.45, -0.22, 0.86))) * 24.0);
        surf = mix(uColA, uColB, smoothstep(0.18, 0.86, lat));
        surf = mix(surf, uAtmoCol * 1.25, storm * 0.55);
        bDiff = diff;
        cloudAmt = 0.0;
      } else if (uKind == 7 || uKind == 0) {
        // Обитаемый / Агримир / Океанический мир: глубокие океаны, бирюзовые отмели, континенты с горами, полярные шапки и облака
        float seaLevel = (uKind == 7) ? 0.62 : 0.47;
        float elev = f0 * 0.75 + fDetail * 0.25;
        float land = smoothstep(seaLevel - 0.03, seaLevel + 0.05, elev);
        float shallow = smoothstep(seaLevel - 0.10, seaLevel, elev) * (1.0 - land);
        vec3 ocean = mix(uColA * 0.62, uColA * 1.12, fDetail) + vec3(0.04, 0.16, 0.20) * shallow;
        vec3 cont = mix(uColB * 0.76, uColB * 1.18, ridge);
        float peaks = smoothstep(0.68, 0.92, ridge) * land;
        cont = mix(cont, vec3(0.76, 0.74, 0.72), peaks * 0.38);
        float polar = smoothstep(0.74, 0.90, abs(P.y) + (f0 - 0.5) * 0.14);
        surf = mix(ocean, cont, land);
        surf = mix(surf, vec3(0.90, 0.94, 0.98), polar * 0.84);
        specMask = mix(0.46, 0.05, land);
        cloudAmt = 0.40;
      } else if (uKind == 8) {
        // Мир-крепость / Святыня: мраморные бастионы + тонкие золотые огни цитаделей
        float rock = smoothstep(0.28, 0.74, f0 * 0.65 + ridge * 0.35);
        surf = mix(uColA * 0.76, uColB * 1.08, rock);
        float forts = pow(max(1e-4, clamp(fDetail, 0.0, 1.0)), 4.8);
        emissive = uAtmoCol * forts * (night * 0.8 + 0.15);
        cloudAmt = 0.22;
      } else {
        // Мёртвый / Безжизненный камень и кратеры
        float craters = ridged3(P * 7.5 + seedVec);
        surf = mix(uColA * 0.72, uColB * 1.05, smoothstep(0.25, 0.80, f0 * 0.6 + craters * 0.4));
        cloudAmt = 0.0;
      }

      // Расколотый мир (Экстерминатус / Кадия M42): пылающие багровые трещины сквозь кору!
      if (uShattered == 1) {
        float crack = pow(max(1e-4, clamp(ridged3(P * 5.2 + seedVec * 0.7), 0.0, 1.0)), 5.0);
        surf *= 0.68;
        emissive += vec3(1.0, 0.28, 0.16) * crack * 2.4;
      }

      vec3 lit = surf * (0.045 + bDiff * 1.06) + vec3(1.0, 0.96, 0.90) * spec * specMask * diff + emissive;

      // Слой дрейфующих 3D-облаков с мягкой тенью на поверхности
      if (cloudAmt > 0.01) {
        vec3 Pc = rotY(P, uTime * 0.020);
        float cl = smoothstep(0.48, 0.80, fbm3(Pc * 4.5 + seedVec * 1.9));
        float clShadow = smoothstep(0.50, 0.82, fbm3((Pc + vec3(0.026, 0.012, 0.0)) * 4.5 + seedVec * 1.9));
        lit *= (1.0 - clShadow * cloudAmt * 0.34 * diff);
        lit = mix(lit, vec3(0.94, 0.96, 0.98) * (0.06 + diff * 1.02), cl * cloudAmt);
      }

      // Френель-атмосфера по краю диска (усилена на освещённой стороне)
      lit += uAtmoCol * fres * (0.20 + diff * 0.78);
      col = lit;
    }
  }

  // Передняя половина колец поверх сферы
  col = mix(col, ringFront.rgb, ringFront.a);
  outColor = vec4(aces(col), 1.0);
}
`;
