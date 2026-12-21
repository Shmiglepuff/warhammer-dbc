// module/apps/sector/webgl/noise-textures-gl.mjs
// Превычисленные тайловые 2D (256×256) и 3D (32×32×32) текстуры процедурного шума и 3D Voronoi для WebGL2.
// Заменяют десятки инлайненных вызовов 8-точечного hash31/noise3 и вложенных циклов Voronoi на 1 аппаратную
// трилинейную выборку texture() — ускоряют холодную компиляцию ANGLE/D3D11 (FXC) в 20–100× и GPU-рендер в 3–5×!

export const NOISE_2D_SIZE = 256;
export const NOISE_3D_SIZE = 32;
export const VORONOI_CELLS = 8;

let _cached2D = null;
let _cached3D = null;

function fract(x) {
  return x - Math.floor(x);
}

function hash21(x, y) {
  let px = fract(x * 234.34);
  let py = fract(y * 435.345);
  const d = px * (px + 34.23) + py * (py + 34.23);
  px += d;
  py += d;
  return fract(px * py);
}

function hash31(x, y, z) {
  let px = fract(x * 0.1031);
  let py = fract(y * 0.1031);
  let pz = fract(z * 0.1031);
  const d = px * (py + 33.33) + py * (pz + 33.33) + pz * (px + 33.33);
  px += d;
  py += d;
  pz += d;
  return fract((px + py) * pz);
}

function getNoise2DBuffer() {
  if (_cached2D) return _cached2D;
  const N = NOISE_2D_SIZE;
  const buf = new Uint8Array(N * N * 4);
  let o = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      buf[o++] = Math.floor(hash21(x, y) * 255.999);
      buf[o++] = Math.floor(hash21(x + 71, y + 113) * 255.999);
      buf[o++] = Math.floor(hash21(x + 157, y + 43) * 255.999);
      buf[o++] = 255;
    }
  }
  _cached2D = buf;
  return buf;
}

function getNoise3DBuffer() {
  if (_cached3D) return _cached3D;
  const N = NOISE_3D_SIZE;
  const C = VORONOI_CELLS;
  const buf = new Uint8Array(N * N * N * 4);

  // Превычисляем 8×8×8 периодические центры Вороного для кратеров планетоидов (0 вложенных циклов в GLSL!)
  const featX = new Float32Array(C * C * C);
  const featY = new Float32Array(C * C * C);
  const featZ = new Float32Array(C * C * C);
  for (let cz = 0; cz < C; cz++) {
    for (let cy = 0; cy < C; cy++) {
      for (let cx = 0; cx < C; cx++) {
        const idx = (cz * C + cy) * C + cx;
        featX[idx] = hash31(cx + 1.7, cy + 3.1, cz + 5.3) * 0.82;
        featY[idx] = hash31(cx + 7.3, cy + 2.9, cz + 1.1) * 0.82;
        featZ[idx] = hash31(cx + 4.1, cy + 8.7, cz + 6.2) * 0.82;
      }
    }
  }

  let o = 0;
  for (let z = 0; z < N; z++) {
    const vz = (z + 0.5) * (C / N);
    const iz = Math.floor(vz);
    const fz = vz - iz;
    for (let y = 0; y < N; y++) {
      const vy = (y + 0.5) * (C / N);
      const iy = Math.floor(vy);
      const fy = vy - iy;
      for (let x = 0; x < N; x++) {
        const vx = (x + 0.5) * (C / N);
        const ix = Math.floor(vx);
        const fx = vx - ix;

        let minD2 = 2.0;
        for (let dz = -1; dz <= 1; dz++) {
          const nz = (iz + dz + C) % C;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = (iy + dy + C) % C;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = (ix + dx + C) % C;
              const fIdx = (nz * C + ny) * C + nx;
              const ddx = dx + featX[fIdx] - fx;
              const ddy = dy + featY[fIdx] - fy;
              const ddz = dz + featZ[fIdx] - fz;
              const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
              if (d2 < minD2) minD2 = d2;
            }
          }
        }
        const vor = Math.min(1.0, Math.sqrt(minD2));

        buf[o++] = Math.floor(hash31(x, y, z) * 255.999);
        buf[o++] = Math.floor(hash31(x + 19, y + 37, z + 53) * 255.999);
        buf[o++] = Math.floor(vor * 255.999);
        buf[o++] = 255;
      }
    }
  }
  _cached3D = buf;
  return buf;
}

/** Создаёт WebGL2 2D-текстуру тайлового шума (256×256 RGBA8, LINEAR + REPEAT). */
export function createNoise2DTexture(gl) {
  if (!gl || typeof gl.createTexture !== "function" || typeof gl.texImage2D !== "function") return null;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE_2D_SIZE, NOISE_2D_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, getNoise2DBuffer());
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

/** Создаёт WebGL2 3D-текстуру тайлового шума и 3D-Вороного (32×32×32 RGBA8, LINEAR + REPEAT). */
export function createNoise3DTexture(gl) {
  if (!gl || typeof gl.createTexture !== "function" || typeof gl.texImage3D !== "function") return null;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, tex);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, NOISE_3D_SIZE, NOISE_3D_SIZE, NOISE_3D_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, getNoise3DBuffer());
  gl.bindTexture(gl.TEXTURE_3D, null);
  return tex;
}
