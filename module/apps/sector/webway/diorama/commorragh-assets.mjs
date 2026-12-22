// The portal deck is y=0 in every sculpt, so bridges still meet an inverted model.
// Scale is the renderer's approximate projected diameter used for LOD selection.
const sizes = {
  black_heart_citadel: 13, kabal_spire: 9, inverted_spire: 9, archon_bastion: 9,
  foundations_monument: 9, grand_crucibael: 13, spire_pit_arena: 10, skyboard_coliseum: 11,
  coven_glass_spire: 9, anatomical_opera: 10, flesh_tower: 9, bone_pits: 11,
  webway_gate: 10, khaines_gate: 13, obsidian_starport: 13, vertinex_hangar: 11,
  iconoclast_mound: 10, incubus_shrine: 9, scourge_aerie: 8, null_city_enclave: 12,
  sprawls_ruin: 10, slave_promenade: 11, aelindrach_rift: 12, subrealm_island: 14,
  dysjunction_chasm: 12,
  river: 14, marches: 14, pandaimon: 14, carmine: 13, old_city: 9
};

export const COMMORRAGH_ASSETS = Object.freeze(Object.fromEntries(
  Object.entries(sizes).map(([key, scale]) => [key, Object.freeze({
    file: `commorragh/${key}.glb`,
    lodFile: `commorragh/lod/${key}.glb`,
    scale, yOff: 0
  })])
));

// Contextual silhouettes are selected only for the matching default archetype.
// Public views can keep the silhouette without serializing an origin or its notes.
const variants = [
  [6, "subrealm_island", "pandaimon"],
  [7, "obsidian_starport", "carmine"],
  [10, "subrealm_island", "river"],
  [11, "subrealm_island", "marches"],
  [16, "archon_bastion", "old_city"]
];

export function commorraghVariant(node) {
  if (!node || node.glbFile) return "";
  const choice = variants.find(([origin, kind, key]) => node.archetype === kind &&
    (node.origin === origin || ((node.origin == null || node.origin === -1) && node.modelVariant === key)));
  return choice?.[2] ?? "";
}

/** Preserve explicit custom selections. Illmaea keep their dedicated solar shader. */
export function commorraghAsset(node) {
  if (!node || node.glbFile || !Object.hasOwn(COMMORRAGH_ASSETS, node.archetype)) return null;
  return COMMORRAGH_ASSETS[commorraghVariant(node) || node.archetype];
}

// Local Y bounds and radius from the full-resolution meshes. Camera and picking share the same scale.
const extents = {
  aelindrach_rift:[-0.38,1.10,0.43],
  anatomical_opera:[-0.46,1.00,0.44],
  archon_bastion:[-0.38,1.42,0.52],
  black_heart_citadel:[-0.51,1.82,0.56],
  bone_pits:[-0.42,0.61,0.49],
  carmine:[-0.28,1.00,0.63],
  coven_glass_spire:[-0.51,1.74,0.53],
  dysjunction_chasm:[-0.38,0.73,0.39],
  flesh_tower:[-0.51,1.56,0.49],
  foundations_monument:[-0.38,1.35,0.47],
  grand_crucibael:[-0.35,0.64,0.51],
  iconoclast_mound:[-0.38,0.65,0.49],
  incubus_shrine:[-0.38,1.44,0.45],
  inverted_spire:[-0.23,1.74,0.41],
  kabal_spire:[-0.51,1.89,0.41],
  khaines_gate:[-0.35,1.31,0.52],
  marches:[-0.36,0.60,0.46],
  null_city_enclave:[-0.32,0.75,0.53],
  obsidian_starport:[-0.29,1.15,0.70],
  old_city:[-0.55,1.21,0.54],
  pandaimon:[-0.46,0.67,0.52],
  river:[-0.21,0.38,0.45],
  scourge_aerie:[-0.72,2.00,0.63],
  skyboard_coliseum:[-0.31,1.06,0.50],
  slave_promenade:[-0.35,0.59,0.45],
  spire_pit_arena:[-0.46,1.24,0.50],
  sprawls_ruin:[-0.38,0.65,0.49],
  subrealm_island:[-0.47,0.54,0.50],
  vertinex_hangar:[-0.34,0.69,0.82],
  webway_gate:[-0.46,1.32,0.52]
};
export function cityBounds(n) {
  const shape=commorraghAsset(n);
  if (!shape) return null;
  const [lo,hi,r]=extents[commorraghVariant(n)||n.archetype];
  const s=shape.scale*(n.scale||1);
  const a=lo*s*(n.inverted?-1:1), b=hi*s*(n.inverted?-1:1);
  return {top:n.y+Math.max(a,b),low:n.y+Math.min(a,b),radius:s*r,center:n.y+(a+b)*.5};
}
