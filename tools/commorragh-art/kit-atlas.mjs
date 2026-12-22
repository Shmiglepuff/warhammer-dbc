// Rebuild from the checked-out kit catalogue with Node and ImageMagick 7.
// Use --panorama for the separate 6 × 5 sheet of full city complexes.
// Camera and lighting are independent of Foundry, world data and GPU drivers.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";
import { CATALOG, kitMesh } from "../../module/apps/sector/webway/workshop/catalog.mjs";
import { DIORAMA_VERT_STRIDE as stride } from "../../module/apps/sector/webway/webway-diorama-meshes.mjs";
import { parseGlb } from "../../module/apps/sector/webgl/glb-parser.mjs";
import { COMMORRAGH_ASSETS, cityBounds } from "../../module/apps/sector/webway/diorama/commorragh-assets.mjs";
const panorama = process.argv.includes("--panorama");
const models = panorama
  ? Object.keys(COMMORRAGH_ASSETS).map((id) => {
      const box = cityBounds({ archetype: id, y: 0 });
      return { id, height: box.top - box.low, width: 2 * box.radius };
    })
  : CATALOG;
const cols = panorama ? 6 : 20,
  rows = Math.ceil(models.length / cols),
  width = 144,
  height = 120;
const aa = 3,
  W = width * aa,
  H = height * aa,
  pixels = W * H;
const output = Buffer.alloc(cols * width * rows * height * 3);
const { sin, cos, pow, max, min, floor, ceil } = Math;
const clamp = (x, high = 1) => max(0, min(high, x));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (v) => v.map((t) => t / Math.hypot(...v));
const light = norm([-0.477, 0.765, 0.643]),
  rake = norm([0.79, 0.16, -0.37]);
const depth = new Float32Array(pixels),
  albedo = new Float32Array(3 * pixels),
  emission = new Float32Array(pixels);
const pixel = new Float32Array(3 * pixels);
// The city generator emits one identity node. Flatten its metal, window and
// emissive batches into the workshop's interleaved buffer for a matching view.
function landmark(id) {
  const file = new URL("../../assets/sector/models/webway/" + COMMORRAGH_ASSETS[id].file, import.meta.url);
  const blob = readFileSync(file);
  const { primitives } = parseGlb(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength));
  const vertices = new Float32Array(primitives.reduce((n, p) => n + p.vertCount * stride, 0));
  const indices = new Uint32Array(primitives.reduce((n, p) => n + p.indices.length, 0));
  let base = 0,
    offset = 0;
  for (const p of primitives) {
    const { baseColor, emissive } = p.material;
    const lit = emissive.some((x) => x > 0);
    for (let i = 0; i < p.vertCount; i++) {
      const j = (base + i) * stride;
      for (let k = 0; k < 3; k++) {
        vertices[j + k] = p.positions[i * 3 + k];
        vertices[j + 3 + k] = p.normals[i * 3 + k];
        vertices[j + 6 + k] = lit ? pow(emissive[k], 0.73) : 1.53 * baseColor[k] * p.colors[i * 3 + k];
      }
      vertices[j + 9] = lit ? 0.71 : 0;
      vertices[j + 10] = lit ? 5 : 1;
    }
    for (const i of p.indices) indices[offset++] = base + i;
    base += p.vertCount;
  }
  return { vertices, indices };
}
function draw(item, num) {
  const { vertices: v, indices } = panorama ? landmark(item.id) : kitMesh(item.id,true),
    count = v.length / stride;
  const elev = item.height < item.width * 0.49 ? 0.672 : 0.394,
    angle = -0.582;
  const U = [cos(angle), 0, -sin(angle)],
    V = [sin(angle) * sin(elev), -cos(elev), cos(angle) * sin(elev)],
    Z = [sin(angle) * cos(elev), sin(elev), cos(angle) * cos(elev)];
  const H1 = norm(Z.map((c, i) => c + light[i])),
    H2 = norm(Z.map((c, i) => c + rake[i]));
  const X = new Float64Array(count),
    Y = new Float64Array(count),
    D = new Float64Array(count);
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (let i = 0; i < count; i++) {
    const p = v.subarray(i * stride, i * stride + 3);
    X[i] = dot(p, U);
    Y[i] = dot(p, V);
    D[i] = dot(p, Z);
    left = min(X[i], left);
    right = max(X[i], right);
    top = min(Y[i], top);
    bottom = max(Y[i], bottom);
  }
  const scale = min((W - 14 * aa) / (right - left), (H - 14 * aa) / (bottom - top));
  for (let i = 0; i < count; i++) {
    X[i] = (X[i] - (left + right) * 0.5) * scale + W * 0.5;
    Y[i] = (Y[i] - (top + bottom) * 0.5) * scale + H * 0.481;
    D[i] *= scale;
  }
  depth.fill(-Infinity);
  for (let j = 0; j < indices.length; j += 3) {
    const a = indices[j],
      b = indices[j + 1],
      c = indices[j + 2];
    const xa = X[a],
      ya = Y[a],
      xb = X[b],
      yb = Y[b],
      xc = X[c],
      yc = Y[c];
    const bx = xb - xa,
      cx = xc - xa,
      by = yb - ya,
      cy = yc - ya,
      det = bx * cy - cx * by;
    if (Math.abs(det) < 0.001) continue;
    const loX = max(0, ceil(min(xa, xb, xc))),
      hiX = min(W - 1, floor(max(xa, xb, xc)));
    const loY = max(0, ceil(min(ya, yb, yc))),
      hiY = min(H - 1, floor(max(ya, yb, yc)));
    const i = a * stride;
    const f = det < 0 ? 1 : -1;
    let N = norm([3, 4, 5].map((k) => f * (v[i + k] + v[b * stride + k] + v[c * stride + k])));
    if (!Number.isFinite(N[0])) N = [0, 1, 0];
    const rough = v[i + 10] === 1,
      lit = v[i + 10] === 5;
    const key = clamp(dot(N, light)),
      side = clamp(dot(N, rake)),
      facing = Math.abs(dot(N, Z));
    const spec = pow(clamp(dot(N, H1)), rough ? 33 : 15) * (rough ? 0.57 : 0.14) + 0.46 * pow(clamp(dot(N, H2)), 16);
    const rim = pow(clamp(1 - facing), 3);
    const color = [0, 1, 2].map((k) => {
      const col = v[i + 6 + k];
      const shading = 0.436 + 0.181 * N[1] + key * [1.23, 1.076, 0.959][k] + side * [0.563, 0.841, 1.087][k];
      return (
        255 *
        (lit
          ? col * (1.12 + v[i + 9] * 0.307)
          : col * shading + spec * [0.881, 0.787, 0.714][k] + (rim + 0.083) * [0.114, 0.137, 0.187][k])
      );
    });
    for (let y = loY; y <= hiY; y++)
      for (let x = loX; x <= hiX; x++) {
        const l = ((x - xa) * cy - (y - ya) * cx) / det,
          r = ((y - ya) * bx - (x - xa) * by) / det;
        if (l < 0 || r < 0 || l + r > 1) continue;
        const site = y * W + x,
          depthHere = D[a] + l * (D[b] - D[a]) + r * (D[c] - D[a]);
        if (depthHere <= depth[site]) continue;
        depth[site] = depthHere;
        emission[site] = lit ? 1 : 0;
        for (let q = 0; q < 3; q++) albedo[3 * site + q] = color[q];
      }
  }
  // Screen-space contact shading with a fine rim. All samples stay within a cell.
  const samples = [
    -1,
    1,
    -W,
    W,
    -4,
    4,
    -4 * W,
    4 * W,
    -5 * W - 5,
    -5 * W + 5,
    5 * W - 5,
    5 * W + 5,
    -11,
    11,
    -11 * W,
    11 * W
  ];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const pos = y * W + x;
      const z = depth[pos],
        q = 1 - ((x / W - 0.5) ** 2 + (y / H - 0.5) ** 2) * 2;
      if (!Number.isFinite(z)) {
        const k = 3 * pos,
          base = 5 + q * 7;
        pixel[k] = base;
        pixel[k + 1] = base + 2;
        pixel[k + 2] = base + 5;
        continue;
      }
      let shadow = 0,
        edge = 0;
      for (let j = 0; j < samples.length; j++) {
        const dz = depth[pos + samples[j]] - z;
        const weight = j < 4 ? 1 : j < 12 ? 0.63 : 0.324;
        if (dz > 1.3) shadow += weight * clamp((dz - 1.3) / 5);
        if (j < 4 && dz < -4.3) edge += 1;
      }
      const grain = 3 * sin(13.13 * x + 4.627 * y) * sin(2.1 * y + 3.1 * x);
      for (let k = 0; k < 3; k++) {
        const i = pos * 3 + k;
        pixel[i] = emission[pos] ? albedo[i] : albedo[i] * max(0.399, 1 - shadow * 0.071) + edge * 12 + grain;
      }
    }
  const ox = (num % cols) * width,
    oy = floor(num / cols) * height;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const dst = ((oy + y) * cols * width + ox + x) * 3;
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let dy = 0; dy < aa; dy++)
          for (let dx = 0; dx < aa; dx++) sum += pixel[((y * aa + dy) * W + x * aa + dx) * 3 + k];
        output[dst + k] = clamp(Math.round(sum / (aa * aa)), 255);
      }
    }
}
models.forEach(draw);
const destination = new URL(
  panorama ? "../../assets/sector/commorragh-panorama-kit.webp" : "../../assets/sector/commorragh-kit.webp",
  import.meta.url
);
const result = spawnSync(
  "magick",
  [
    "-size",
    cols * width + "x" + rows * height,
    "-depth",
    "8",
    "rgb:-",
    "-quality",
    "93",
    "-define",
    "webp:method=5",
    "webp:-"
  ],
  { input: output, maxBuffer: 16 * 1024 * 1024, windowsHide: true }
);
if (result.error || result.status !== 0) throw result.error || new Error(result.stderr.toString());
writeFileSync(destination, result.stdout);
console.log({
  tiles: models.length,
  width,
  height,
  cols,
  rows,
  bytes: result.stdout.length,
  file: fileURLToPath(destination)
});
