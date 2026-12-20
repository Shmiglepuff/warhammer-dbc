// module/apps/sector/webway/webgl/webgl-assets.mjs
// Реестр 3D PBR GLB-моделей, URL-резолверы, фракционные ауры, цветовые палитры,
// 4×4 матричные хелперы и компилятор WebGL2-программ Уровня 1.

const _wwRoute = p => globalThis.foundry?.utils?.getRoute?.(p) ?? `/${String(p || "").replace(/^\/+/, "")}`;

/** Карта типов узлов и фракционных монументов Паутины → 3D PBR GLB-модели Meshy 7.1 + Blender 5.3 (hero + LOD). */
export const WEBWAY_GLB_FILES = Object.freeze({
  nexus:         "webway-nexus.glb",
  webwayGate:    "webway-gate.glb",
  warpRift:      "webway-warp-rift.glb",
  dolmenGate:    "webway-dolmen.glb",
  city:          "webway-city.glb",
  hub:           "webway-hub.glb",
  terminal:      "webway-terminal.glb",
  pocket:        "webway-pocket.glb",
  special:       "webway-special.glb",
  deadEnd:       "webway-dead-end.glb",
  junction:      "webway-junction.glb",
  drukhariSpire: "webway-drukhari-spire.glb",
  daemonBastion: "webway-daemon-bastion.glb",
  necronPylon:   "webway-necron-pylon.glb",
  ilmaeaCage:    "webway-ilmaea-cage.glb",
  chasmIsland:   "webway-chasm-island.glb",
  tunnelRib:     "webway-tunnel-rib.glb",
  sealWard:      "webway-seal-ward.glb",
  astrolabeRing: "webway-astrolabe-ring.glb"
});

export const WEBWAY_GLB_SCALE_MULT = Object.freeze({
  nexus:         1.56,
  city:          1.52,
  special:       1.54,
  hub:           1.46,
  pocket:        1.58,
  webwayGate:    1.68,
  dolmenGate:    1.68,
  warpRift:      1.64,
  terminal:      1.62,
  deadEnd:       1.54,
  junction:      1.42,
  drukhariSpire: 1.66,
  daemonBastion: 1.62,
  necronPylon:   1.64
});

/**
 * Выбор 3D GLB-ключа монумента с учётом фракции владельца и строгого анти-спойлера тумана войны.
 * Замаскированный тупик (`_maskedDeadEnd`) никогда не раскрывает реальный монумент или владельца.
 */
export function resolveNodeGlbKey(node) {
  if (!node || node._maskedDeadEnd) return "";
  const isDomain = node.kind === "city" || node.kind === "hub" || node.kind === "special";
  if (isDomain) {
    if (node.owner === "drukhari") return "drukhariSpire";
    if (node.owner === "daemons") return "daemonBastion";
    if (node.owner === "necrons") return "necronPylon";
  }
  return WEBWAY_GLB_FILES[node.kind] ? node.kind : "";
}

export function webwayGlbUrl(kind, { lod = false } = {}) {
  const file = WEBWAY_GLB_FILES[kind];
  if (!file) return "";
  return _wwRoute(`systems/warhammer-dbc/assets/sector/models/webway/${lod ? "lod/" : ""}${file}`);
}

/** 3D-архитектура горизонта Паутины (Meshy 7 PBR, далёкое кольцо шпилей и виадуков в золотом тумане). */
export const WEBWAY_HORIZON_GLB_FILES = Object.freeze({
  citadel: "webway-horizon-citadel.glb",
  viaduct: "webway-horizon-viaduct.glb",
  vault:   "webway-horizon-vault.glb"
});

export function webwayHorizonGlbUrl(kind, { lod = true } = {}) {
  const file = WEBWAY_HORIZON_GLB_FILES[kind];
  if (!file) return "";
  return _wwRoute(`systems/warhammer-dbc/assets/sector/models/webway/${lod ? "lod/" : ""}${file}`);
}

export function webwaySkyPanoramaUrl() {
  return _wwRoute("systems/warhammer-dbc/assets/sector/webway/ww-sky-panorama.webp");
}

/** Сборка 4×4 column-major матрицы модели (перенос + поворот вокруг Y + масштаб). */
export function composeModelMat4(tx, ty, tz, rotY, scale, out) {
  const c = Math.cos(rotY) * scale;
  const s = Math.sin(rotY) * scale;
  out[0] = c;   out[4] = 0;     out[8]  = s;   out[12] = tx;
  out[1] = 0;   out[5] = scale; out[9]  = 0;   out[13] = ty;
  out[2] = -s;  out[6] = 0;     out[10] = c;   out[14] = tz;
  out[3] = 0;   out[7] = 0;     out[11] = 0;   out[15] = 1;
  return out;
}

/** Сборка 4×4 матрицы с произвольными углами наклона (rotY → tiltX → tiltZ, строго det = +scale^3). */
export function composeTiltedMat4(tx, ty, tz, rotY, tiltX, tiltZ, scale, out) {
  const cy = Math.cos(rotY), sy = Math.sin(rotY);
  const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
  const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
  // R = Ry * Rx * Rz (column-major)
  const r00 = cy * cz + sy * sx * sz;
  const r10 = cx * sz;
  const r20 = -sy * cz + cy * sx * sz;

  const r01 = -cy * sz + sy * sx * cz;
  const r11 = cx * cz;
  const r21 = sy * sz + cy * sx * cz;

  const r02 = sy * cx;
  const r12 = -sx;
  const r22 = cy * cx;

  out[0] = r00 * scale; out[4] = r01 * scale; out[8]  = r02 * scale; out[12] = tx;
  out[1] = r10 * scale; out[5] = r11 * scale; out[9]  = r12 * scale; out[13] = ty;
  out[2] = r20 * scale; out[6] = r21 * scale; out[10] = r22 * scale; out[14] = tz;
  out[3] = 0;           out[7] = 0;           out[11] = 0;           out[15] = 1;
  return out;
}

/** Сборка 4×4 матрицы из правого ортонормированного базиса (N, B, T) для 3D-рёбер и печатей вдоль трубы Безье. */
export function composeBasisMat4(px, py, pz, nx, ny, nz, bx, by, bz, tx, ty, tz, scale, out) {
  out[0] = nx * scale; out[4] = bx * scale; out[8]  = tx * scale; out[12] = px;
  out[1] = ny * scale; out[5] = by * scale; out[9]  = ty * scale; out[13] = py;
  out[2] = nz * scale; out[6] = bz * scale; out[10] = tz * scale; out[14] = pz;
  out[3] = 0;          out[7] = 0;          out[11] = 0;          out[15] = 1;
  return out;
}

export const ZONE_KIND_ID = Object.freeze({
  stable: 1,
  breached: 2,
  warpTear: 3,
  webwayNebula: 4,
  labyrinthField: 5,
  necronNull: 6
});

/** Коды фракционных аур доменов Паутины (для шейдеров 3D-кругов и феноменов). */
export const WEBWAY_FACTION_AURA_ID = Object.freeze({
  none:       0,
  drukhari:   1,
  daemons:    2,
  necrons:    3,
  harlequins: 4,
  aeldari:    5,
  imperium:   6,
  ruined:     7,
  abandoned:  8
});

/**
 * Определить фракционную 3D-ауру узла с соблюдением анти-спойлера тумана войны.
 * Замаскированный тупик (`_maskedDeadEnd`) никогда не раскрывает владельца.
 */
export function nodeFactionAuraId(node) {
  if (!node || node._maskedDeadEnd) return 0;
  if (node.owner && WEBWAY_FACTION_AURA_ID[node.owner] != null) {
    return WEBWAY_FACTION_AURA_ID[node.owner];
  }
  if (node.kind === "dolmenGate") return WEBWAY_FACTION_AURA_ID.necrons;
  if (node.kind === "warpRift") return WEBWAY_FACTION_AURA_ID.daemons;
  return 0;
}

export const FACTION_ATMO_RGB = Object.freeze({
  1: new Float32Array([0.58, 0.24, 0.86]), // drukhari — тёмно-ядовитая аметист-аура
  2: new Float32Array([0.96, 0.18, 0.36]), // daemons — багровый Имматериум
  3: new Float32Array([0.18, 0.92, 0.56]), // necrons — изумруд Чёрного Камня
  4: new Float32Array([0.66, 0.92, 0.98]), // harlequins — призматическая вуаль Цегораха
  5: new Float32Array([0.34, 0.88, 0.94]), // aeldari — сияние Камней Душ
  6: new Float32Array([0.92, 0.72, 0.36]), // imperium — латунный ауспекс
  7: new Float32Array([0.74, 0.42, 0.30]), // ruined — тлеющая бронза
  8: new Float32Array([0.84, 0.76, 0.58])  // abandoned — античная кость
});

export const ZONE_CAM_ATMO_RGB = Object.freeze({
  stable:         [1.00, 0.94, 0.72, 0.14],
  breached:       [0.86, 0.24, 0.42, 0.24],
  warpTear:       [0.58, 0.18, 0.76, 0.34],
  webwayNebula:   [0.44, 0.88, 0.92, 0.24],
  labyrinthField: [0.96, 0.76, 0.30, 0.20],
  necronNull:     [0.14, 0.68, 0.46, 0.30]
});

export function compileProgram(gl, vsSrc, fsSrc) {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) || "WebGL2 shader error";
      gl.deleteShader(sh);
      throw new Error(log);
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || "WebGL2 program link error";
    gl.deleteProgram(prog);
    throw new Error(log);
  }
  return prog;
}
