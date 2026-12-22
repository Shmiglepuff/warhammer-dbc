import { bakePlanetArt } from "./planet-art-raster.mjs";
// The dossier stays interactive on a computer with hardware acceleration off.
// No data is read from the actor here. Only the public render preset is used.
import { PLANET_CLASS as C, planetTextureKind } from "./planet-presets.mjs";

const TAU = Math.PI * 2;
const STARS = {
  starBlue: "blue", starRed: "red", starOrange: "orange", starViolet: "violet",
  starWhite: "white", starGold: "yellow", darkStar: "violet", wolfRayet: "blue", magnetar: "blue"
};

export function fallbackLayers(spec) {
  if (spec.isMasked || spec.glbUrl || spec.glbLodUrl || spec.kind > 10) return [];
  if (spec.kind === 10) return ["star-" + (STARS[spec.key] || "white")];
  const [role = 0, air = 0] = spec.surface || [];
  const kind = planetTextureKind(spec);
  const clouds = air > 0 && ["terra", "jungle", "ocean", "hive", "ice", "toxic", "death"].includes(kind);
  const lit = !spec.shattered && role && ![C.feral, C.shattered].includes(role);
  const v = (spec.seed || 0) % 3;
  return [
    kind + "-" + v,
    clouds ? "clouds-" + v : "",
    lit ? "lights-" + (role === C.hive ? "dense-" : "sparse-") + (v % 2) : ""
  ];
}

// Decode once per active dossier. Release the arrays when its canvas closes.
async function readLayer(name) {
  if (!name) return null;
  try {
    const path = "systems/warhammer-dbc/assets/sector/planets/" + name + ".webp";
    const image = new Image();
    image.src = globalThis.foundry?.utils?.getRoute?.(path) ?? "/" + path;
    await image.decode();
    const sheet = Object.assign(document.createElement("canvas"), { width: 1024, height: 512 });
    const ctx = sheet.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 1024, 512);
    return ctx.getImageData(0, 0, 1024, 512).data;
  } catch {
    return null;
  }
}

function rings(ctx, r, front, art) {
  const [mode, amount, tilt] = art?.rings || [1,1,0.32];
  ctx.save();
  ctx.rotate(-0.15);
  ctx.scale(1, 0.12 + tilt*0.68);
  ctx.globalAlpha = amount;
  if (mode === 5) ctx.setLineDash([2,4,1,2]);
  for (let k = 0; k < 18; k++) {
    if (k === 10 || (mode === 3 && k > 6 && k < 13)) continue;
    ctx.strokeStyle = `rgba(224,201,164,${0.51 + 0.27 * Math.sin(k * 1.65)})`;
    if (mode === 2) ctx.strokeStyle = "#b9edffac";
    if (mode === 6) ctx.strokeStyle = "rgb(" + art.light.map(v => v*255).join(",") + ")";
    ctx.lineWidth = Math.max(1, r * (mode === 4 ? 0.060 : mode === 6 ? 0.021 : 0.043));
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.27 + 0.042 * k), front ? 0 : Math.PI, front ? Math.PI : TAU);
    ctx.stroke();
  }
  ctx.restore();
}

export class DossierRaster {
  constructor(spec, refresh, artWidth = 256) {
    this.spec = spec;
    this.disc = document.createElement("canvas");
    this.context = this.disc.getContext("2d");
    this.width = spec.art ? artWidth : 1024;
    if (spec.art) {
      this.layers = bakePlanetArt(spec.art, this.width);
      return;
    }
    Promise.all(fallbackLayers(spec).map(readLayer)).then(layers => {
      this.layers = layers;
      if (layers[0]) refresh(this);
    });
  }

  draw(ctx, w, h, spin, tilt) {
    const [base, cloud, lights] = this.layers || [];
    if (!base || !this.context) return false;
    const s = this.spec;
    const ring = s.hasRing || s.ring;
    const art = s.art;
    const width = this.width, rows = width/2;
    const sky = art?.sky[0] || 0;
    const star = s.kind === 10;
    const diameter = Math.round(Math.min(w * (ring ? 0.45 : 0.9), h * 0.78, 420));
    if (this.disc.width !== diameter || !this.image) {
      this.disc.width = this.disc.height = diameter;
      this.image = this.context.createImageData(diameter, diameter);
    }
    const dst = this.image.data;
    const offset = Math.floor(((s.seed || 0) * 0.137 + spin / TAU) * width);
    const cs = Math.cos(tilt), sn = Math.sin(tilt);
    const haze = art ? (sky ? art.sky[1] * (sky===2 ? 0.38 : sky===3 ? 1.25 : sky===6 ? 1.6 : 1) : 0) : (s.surface?.[1] || 0) * 0.65;
    const molten = art ? art.ocean[0] === 3 : s.key === "lava" || s.key === "forge" || s.shattered;
    const radius = diameter / 2;

    // Orthographic ray/sphere intersection. Projection, lighting and city
    // masking are local to the visible disk, even while the user drags it.
    for (let j = 0; j < diameter; j++) {
      const y = 1 - (j + 0.5) / radius;
      for (let i = 0; i < diameter; i++) {
        const x = (i + 0.5) / radius - 1;
        const z2 = 1 - x*x - y*y;
        if (z2 < 0) continue;
        const z = Math.sqrt(z2);
        const lon = Math.atan2(x, z * cs + y * sn) / TAU + 0.5;
        const lat = 0.5 - Math.asin(Math.max(-1, Math.min(1, y * cs - z * sn))) / Math.PI;
        const src = (Math.min(rows-1, lat * rows | 0) * width + ((lon * width + offset) & (width-1))) * 4;
        const target = 4 * (j * diameter + i);
        const sun = Math.max(0, -0.81 * x + 0.49 * y + 0.33 * z);
        const gain = star ? 0.78 + z * 0.36 : 0.21 + sun * 0.96;
        const mist = cloud ? cloud[src + 3] * (art ? 1 : haze) / 255 : 0;
        const rim = (1 - z) ** (art ? 1.6 + art.sky[2]*4 : 3) * (star ? 48 : 72 * haze);
        const clampAurora = sky === 5 ? haze * 135 * Math.max(0, 1 - 20 * Math.abs(Math.abs(y)-0.73-0.032*Math.sin(x*22))) : 0;
        for (let k = 0; k < 3; k++) {
          const color = base[src+k];
          const ground = molten ? color * Math.max(gain, color / 265) : color * gain;
          const aurora = sky === 5 ? clampAurora * [0.07,0.96,0.64][k] : 0;
          const night = lights ? lights[src+k] * Math.max(art ? 0.24 : 0, 0.88 - sun * 1.4) : 0;
          dst[target+k] = (ground + night) * (1 - mist) + 243 * gain * mist + rim * (sky === 4 ? [0.72, 0.96, 0.18][k] : s.atmo[k]) + aurora;
        }
        dst[target+3] = 255;
      }
    }
    this.context.putImageData(this.image, 0, 0);
    ctx.save();
    ctx.translate(w/2, h/2);
    const glow = ctx.createRadialGradient(0, 0, radius * 0.94, 0, 0, radius * 1.27);
    glow.addColorStop(0, `rgba(${s.atmo.map(x => Math.round(x*255)).join(",")},${star ? 0.6 : 0.54 * haze})`);
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.fillRect(-w/2,-h/2,w,h);
    if (ring) rings(ctx, radius, false, art);
    ctx.drawImage(this.disc, -radius, -radius);
    if (ring) rings(ctx, radius, true, art);
    ctx.restore();
    return true;
  }
}

// Classic map sprites are static images. Cache the small transparent portrait,
// never an actor or a WebGL context. Masking is checked before invoking this.
const portraits = new Map();

export function classicPlanetPortrait(spec) {
  if (!spec.art || spec.isMasked || typeof document === "undefined") return null;
  const key = JSON.stringify(spec.art);
  if (portraits.has(key)) return portraits.get(key);
  const size = 160;
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const raster = new DossierRaster(spec, null, 128);
  if (!raster.draw(ctx, size, size, 0, 0.18)) return null;
  const url = canvas.toDataURL("image/webp", 0.93);
  if (portraits.size >= 64) portraits.delete(portraits.keys().next().value);
  portraits.set(key, url);
  return url;
}
