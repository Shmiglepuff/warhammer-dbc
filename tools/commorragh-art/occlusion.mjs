import { visibility } from "../../module/apps/sector/webway/workshop/kits/visibility.mjs";
// Bake sky visibility in the existing COLOR_0 stream. No shadow texture, ray tracing,
// directional assumption in world space or extra draw is needed in the Foundry client.
// We sample a Fibonacci lattice of parallel projection directions. Each sample rasterizes
// the metal structure only. Narrow luminous slits cannot cast a dark rectangle.
export function bakeOcclusion(batch, lod) {
  const { pos: p, normal, color, idx } = batch,
    count = p.length / 3;
  const dim = lod ? 104 : 224,
    samples = lod ? 9 : 19;
  const shadow = visibility(p,normal,idx,dim,samples);
  for (let j = 0; j < count; j++) {
    const f = 1.09 - 0.76 * shadow[j];
    for (let c = 0; c < 3; c++) color[4 * j + c] = Math.min(255, Math.round(color[4 * j + c] * f));
  }
}
