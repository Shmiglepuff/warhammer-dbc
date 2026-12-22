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

// Conservative local Y bounds and radius for both detail levels. Camera and picking share the same scale.
const extents = {
  aelindrach_rift:[-0.384,1.101,0.440],
  anatomical_opera:[-0.461,1.000,0.445],
  archon_bastion:[-0.384,1.423,0.524],
  black_heart_citadel:[-0.514,1.824,0.561],
  bone_pits:[-0.419,0.610,0.488],
  carmine:[-0.278,1.000,0.706],
  coven_glass_spire:[-0.512,1.745,0.526],
  dysjunction_chasm:[-0.384,0.735,0.393],
  flesh_tower:[-0.512,1.556,0.494],
  foundations_monument:[-0.384,1.351,0.468],
  grand_crucibael:[-0.354,0.639,0.511],
  iconoclast_mound:[-0.381,0.653,0.546],
  incubus_shrine:[-0.384,1.445,0.453],
  inverted_spire:[-0.231,1.745,0.415],
  kabal_spire:[-0.512,1.889,0.408],
  khaines_gate:[-0.354,1.312,0.523],
  marches:[-0.358,0.598,0.496],
  null_city_enclave:[-0.318,0.750,0.528],
  obsidian_starport:[-0.288,1.154,0.703],
  old_city:[-0.550,1.214,0.541],
  pandaimon:[-0.462,0.669,0.522],
  river:[-0.206,0.380,0.509],
  scourge_aerie:[-0.719,2.000,0.629],
  skyboard_coliseum:[-0.314,1.063,0.543],
  slave_promenade:[-0.347,0.594,0.450],
  spire_pit_arena:[-0.461,1.242,0.500],
  sprawls_ruin:[-0.381,0.653,0.495],
  subrealm_island:[-0.469,0.543,0.500],
  vertinex_hangar:[-0.340,0.691,0.819],
  webway_gate:[-0.461,1.321,0.528]
};
export function cityBounds(n) {
  const shape=commorraghAsset(n);
  if (!shape) return null;
  const [lo,hi,r]=extents[commorraghVariant(n)||n.archetype];
  const s=shape.scale*(n.scale||1);
  const a=lo*s*(n.inverted?-1:1), b=hi*s*(n.inverted?-1:1);
  return {top:n.y+Math.max(a,b),low:n.y+Math.min(a,b),radius:s*r,center:n.y+(a+b)*.5};
}
