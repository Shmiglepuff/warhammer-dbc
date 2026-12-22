// Object-space sky visibility shared by the GLB baker and on-demand close meshes.
// Each direction uses one orthographic depth buffer, independent of world-space scale.
export function visibility(p,normal,idx,dim,samples) {
  const count = p.length / 3;
  const depths = new Float32Array(dim * dim);
  const x = new Float32Array(count),
    y = x.slice(),
    z = x.slice(),
    shadows = x.slice(),
    weights = x.slice();
  const hi = [-Infinity, -Infinity, -Infinity],
    lo = hi.map((x) => -x);
  for (let i = 0; i < p.length; i++) {
    const j = i % 3;
    lo[j] = Math.min(lo[j], p[i]);
    hi[j] = Math.max(hi[j], p[i]);
  }
  const center = hi.map((v, i) => (v + lo[i]) / 2);
  const scale = (dim - 4) / Math.hypot(...hi.map((v, i) => v - lo[i]));
  const offset = dim / 2;

  for (let k = 0; k < samples; k++) {
    const a = 2.39996323 * k + 0.53,
      ca = Math.cos(a),
      sa = Math.sin(a);
    const v = ((k + 0.5) * 1.76) / samples - 0.8,
      h = Math.sqrt(1 - v * v);
    const dx = h * ca,
      dz = h * sa;
    depths.fill(-Infinity);
    for (let i = 0, j = 0; i < count; i++, j += 3) {
      const px = p[j] - center[0],
        py = p[j + 1] - center[1],
        pz = p[j + 2] - center[2];
      x[i] = (pz * ca - px * sa) * scale + offset;
      y[i] = (py * h - v * (px * ca + pz * sa)) * scale + offset;
      z[i] = (px * dx + py * v + pz * dz) * scale;
    }
    for (let i = 0; i < idx.length; i += 3) {
      const A = idx[i],
        B = idx[i + 1],
        C = idx[i + 2];
      const u = x[A],
        r = y[A],
        bx = x[B] - u,
        by = y[B] - r,
        cx = x[C] - u,
        cy = y[C] - r;
      const den = bx * cy - cx * by;
      if (Math.abs(den) < 0.002) continue;
      const x0 = Math.ceil(Math.min(u, x[B], x[C])),
        x1 = Math.floor(Math.max(u, x[B], x[C]));
      const y0 = Math.ceil(Math.min(r, y[B], y[C])),
        y1 = Math.floor(Math.max(r, y[B], y[C]));
      const iz = 1 / den,
        zb = z[B] - z[A],
        zc = z[C] - z[A];
      for (let j = y0; j <= y1; j++)
        for (let m = x0; m <= x1; m++) {
          const s = ((m - u) * cy - (j - r) * cx) * iz,
            t = ((j - r) * bx - (m - u) * by) * iz;
          if (s < 0 || t < 0 || s + t > 1) continue;
          const q = j * dim + m;
          depths[q] = Math.max(depths[q], z[A] + zb * s + zc * t);
        }
    }
    for (let j = 0, i = 0; j < count; j++, i += 3) {
      const cosine = normal[i] * dx + normal[i + 1] * v + normal[i + 2] * dz;
      const weight = 0.088 + Math.max(0, cosine);
      weights[j] += weight;
      const d = depths[Math.round(x[j]) + dim * Math.round(y[j])] - z[j];
      if (d > 1.3) shadows[j] += weight * Math.min(1, (d - 1.3) * 0.65);
    }
  }
  for (let i=0; i<count; i++) shadows[i] /= weights[i];
  return shadows;
}

export function shadeMetal(mesh, stride) {
  const { vertices: data, indices } = mesh;
  const count = data.length / stride;
  const points = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  for(let i=0; i<count; i++){
    for(let k=0; k<3; k++){
      points[3*i+k] = data[i*stride+k];
      normals[3*i+k] = data[i*stride+3+k];
    }
  }
  const ao = visibility(points,normals,indices,80,7);
  for(let i=0; i<count; i++){
    const j = i*stride;
    if(data[j+9] > .1) continue;
    const gain = 1.07 - .64 * ao[i];
    for(let k=6; k<=8; k++) data[j+k] *= gain;
  }
  return mesh;
}
