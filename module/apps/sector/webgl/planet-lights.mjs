// A static equirectangular city atlas, shared by every planet. The seed rotates
// the atlas in the shader. R = districts, G = hot lights, B = haze, A = roads.
// Use bytes directly (no canvas, premultiplication or waiting for asset files).
const WIDTH = 1536;
const HEIGHT = WIDTH / 2;
const TAU = Math.PI * 2;
let cachedLights;
export const PLANET_LIGHT_UNIT = 6;
export const NEUTRAL_SURFACE = Object.freeze([0, 0.8, 0, 0]);

function cityPixels() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  let seed = 428;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  // Wrap the dateline before drawing. The polar caps stay uninhabited.
  const at = (x, y) => 4 * (Math.floor(y) * WIDTH + (Math.floor(x) + WIDTH) % WIDTH);
  function light(x, y, road = false) {
    const index = at(x, y);
    const intensity = 65 + rand() * 150;
    pixels[index] += intensity;
    if (rand() > 0.65) pixels[index + 1] += intensity * 0.75;
    if (road) pixels[index + 3] += intensity;
  }

  const cities = Array.from({ length: 68 }, () => ({
    x: rand() * WIDTH, y: (0.17 + rand() * 0.66) * HEIGHT, size: 9 + 25 * rand()
  }));
  const arc = dx => dx - WIDTH * Math.round(dx / WIDTH);
  const links = new Set();
  for (const [i, city] of cities.entries()) {
    const { x, y, size } = city;
    const spread = size * 2.3;
    for (let dy = -spread; dy < spread; dy++) {
      for (let dx = -spread; dx < spread; dx++) {
        const gain = Math.max(0, 1 - (dx * dx + dy * dy) / (spread * spread));
        pixels[at(x + dx, y + dy) + 2] += 128 * gain ** 4;
      }
    }
    const skew = rand() - 0.5;
    for (let n = 0; n < size * 35; n++) {
      const r = rand() ** 1.65 * size * 1.65;
      const theta = rand() * TAU;
      const u = x + Math.sin(theta) * r + r * skew;
      const v = y + Math.cos(theta) * r * 0.64;
      light(u, v);
      if (rand() < 0.24) light(u + 1, v);
    }

    // Curved highways linking each hive to its three nearest neighbours.
    const nearest = cities.map((c, j) => {
      const dx = arc(c.x - x), dy = c.y - y;
      return { j, dx, dy, distance: Math.hypot(dx, dy) };
    }).sort((a, b) => a.distance - b.distance);
    for (const { j, dx, dy, distance } of nearest.slice(1, 4)) {
      if (distance > 195 || links.has(j * cities.length + i)) continue;
      links.add(i * cities.length + j);
      for (let k = 0; k < distance; k++) {
        const t = k / distance;
        const bend = Math.sin(t * Math.PI) * (0.09 + 0.036 * Math.sin(t * 7));
        if (rand() > 0.12) light(x + dx * t - dy * bend + rand(), y + dy * t + dx * bend + rand(), true);
      }
    }
  }
  return new Uint8Array(pixels.buffer);
}

export function createPlanetLightMap(gl) {
  if (!gl?.createTexture || !gl.texImage2D || !gl.generateMipmap) return null;
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  cachedLights ??= cityPixels();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, WIDTH, HEIGHT, 0, gl.RGBA, gl.UNSIGNED_BYTE, cachedLights);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return texture;
}

export function bindPlanetLightMap(gl, texture) {
  if (!texture) return;
  gl.activeTexture(gl.TEXTURE0 + PLANET_LIGHT_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.activeTexture(gl.TEXTURE0);
}
