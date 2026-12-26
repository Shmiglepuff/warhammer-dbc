// module/apps/sector/webway/diorama/diorama-camera.mjs
// Матричная математика (column-major) и орбитальная 3D-камера Уровня 2 (DioramaCamera).

const DEG = Math.PI / 180;

// ── Математика 4×4 матриц (column-major) ────────────────────────────────────
export function mulMat4(a, b, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function perspectiveMat4(fovY, aspect, near, far, out = new Float32Array(16)) {
  const f = 1 / Math.tan(fovY * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(0.1, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function lookAtMat4(eye, tgt, out = new Float32Array(16)) {
  let fx = tgt[0] - eye[0], fy = tgt[1] - eye[1], fz = tgt[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz);
  if (rl > 1e-6) { rx /= rl; rz /= rl; } else { rx = 1; ry = 0; rz = 0; }
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  out[0] = rx;  out[4] = ry;  out[8]  = rz;  out[12] = -(rx * eye[0] + ry * eye[1] + rz * eye[2]);
  out[1] = ux;  out[5] = uy;  out[9]  = uz;  out[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
  out[2] = -fx; out[6] = -fy; out[10] = -fz; out[14] = (fx * eye[0] + fy * eye[1] + fz * eye[2]);
  out[3] = 0;   out[7] = 0;   out[11] = 0;   out[15] = 1;
  return { right: [rx, ry, rz], up: [ux, uy, uz], forward: [fx, fy, fz] };
}

export function composeNodeMat4(tx, ty, tz, rotY, scale, inverted, out = new Float32Array(16)) {
  const cy = Math.cos(rotY) * scale, sy = Math.sin(rotY) * scale;
  const inv = inverted ? -1 : 1;
  // R_y * R_x(inv?PI:0) * S
  out[0] = cy;        out[4] = 0;           out[8]  = sy * inv;  out[12] = tx;
  out[1] = 0;         out[5] = scale * inv; out[9]  = 0;         out[13] = ty;
  out[2] = -sy;       out[6] = 0;           out[10] = cy * inv;  out[14] = tz;
  out[3] = 0;         out[7] = 0;           out[11] = 0;         out[15] = 1;
  return out;
}

export function composeSpinMat4(parentMat, pivot, spinY, bobY, out = new Float32Array(16)) {
  const c = Math.cos(spinY), s = Math.sin(spinY);
  const local = new Float32Array([
    c, 0, -s, 0,
    0, 1,  0, 0,
    s, 0,  c, 0,
    pivot[0], pivot[1] + bobY, pivot[2], 1
  ]);
  return mulMat4(parentMat, local, out);
}

/** 3D-камера орбитального облёта Уровня 2 с плавным перелётом easeInOutCubic. */
export class DioramaCamera {
  constructor() {
    this.vw = 1200;
    this.vh = 720;
    this.tx = 0; this.ty = 5; this.tz = 2;
    this.yaw = 0.68;
    this.pitch = 0.36;
    this.dist = 96;
    this.targetDist = 96;
    this.minDist = 10;
    this.maxDist = 340;
    this.plan = false;
    this.autoRotate = true;
    this.fovY = 46 * DEG;
    this.tanHalfY = Math.tan(this.fovY * 0.5);
    this.eye = [42, 30, 50];
    this.right = [1, 0, 0];
    this.up = [0, 1, 0];
    this.forward = [0, 0, -1];
    this.proj = new Float32Array(16);
    this.view = new Float32Array(16);
    this.viewProj = new Float32Array(16);
    this.zoomAnchor = null;
    this.fly = null;
    this.updateMatrices();
  }

  resize(vw, vh) {
    this.vw = Math.max(160, Math.round(vw || 1200));
    this.vh = Math.max(120, Math.round(vh || 720));
    this.updateMatrices();
  }

  reset(isCommorragh = true) {
    this.flyTo({
      tx: 0, ty: isCommorragh ? 5 : 3, tz: isCommorragh ? 2 : 0,
      yaw: 0.68, pitch: isCommorragh ? 0.36 : 0.40, dist: isCommorragh ? 96 : 68
    }, 0.8);
    this.autoRotate = true;
  }

  jumpTo({ tx = 0, ty = 4, tz = 2, yaw = 0.68, pitch = 0.42, dist = 78 } = {}) {
    this.zoomAnchor = null;
    this.fly = null;
    this.tx = tx; this.ty = ty; this.tz = tz;
    this.yaw = yaw; this.pitch = Math.max(-1.32, Math.min(1.42, pitch));
    this.dist = this.targetDist = Math.max(this.minDist, Math.min(this.maxDist, dist));
    this.updateMatrices();
  }

  pose() {
    return { tx: this.tx, ty: this.ty, tz: this.tz, yaw: this.yaw, pitch: this.pitch, dist: this.dist };
  }

  flyTo(target, durSec = 0.8, { arc = false } = {}) {
    const from = this.pose();
    let toYaw = Number.isFinite(target.yaw) ? target.yaw : from.yaw;
    let dYaw = toYaw - from.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    toYaw = from.yaw + dYaw;
    const to = {
      tx: Number.isFinite(target.tx) ? target.tx : from.tx,
      ty: Number.isFinite(target.ty) ? target.ty : from.ty,
      tz: Number.isFinite(target.tz) ? target.tz : from.tz,
      yaw: toYaw,
      pitch: Number.isFinite(target.pitch) ? Math.max(-1.32, Math.min(1.42, target.pitch)) : from.pitch,
      dist: Number.isFinite(target.dist) ? Math.max(this.minDist, Math.min(this.maxDist, target.dist)) : from.dist
    };
    this.targetDist = to.dist;
    // На длинном перелёте слегка отдаляемся на полпути, чтобы не пролетать сквозь крыши.
    const span = Math.hypot(to.tx - from.tx, to.ty - from.ty, to.tz - from.tz);
    const lift = arc && !this.plan ? Math.min(span * .38, (to.dist + from.dist) * .17) : 0;
    this.zoomAnchor=null;
    this.fly = { from, to, t: 0, dur: Math.max(0.05, durSec), lift };
    this.autoRotate = false;
  }

  orbitByPixels(dx, dy) {
    if (this.plan) return this.panByPixels(dx, dy);
    this.zoomAnchor = null;
    this.fly = null;
    this.autoRotate = false;
    this.yaw -= dx * 0.0062;
    this.pitch = Math.max(-1.32, Math.min(1.42, this.pitch + dy * 0.0056));
    this.updateMatrices();
  }

  panByPixels(dx, dy) {
    this.zoomAnchor = null;
    this.fly = null;
    this.autoRotate = false;
    const scale = (2 * this.dist * this.tanHalfY) / Math.max(120, this.vh);
    const limit=this.workshop?1000:85, height=this.workshop?1000:55;
    this.tx = Math.max(-limit, Math.min(limit, this.tx - this.right[0] * dx * scale + this.up[0] * dy * scale));
    this.ty = Math.max(-height, Math.min(height, this.ty - this.right[1] * dx * scale + this.up[1] * dy * scale));
    this.tz = Math.max(-limit, Math.min(limit, this.tz - this.right[2] * dx * scale + this.up[2] * dy * scale));
    this.updateMatrices();
  }

  impulseZoom(deltaY, deltaMode = 0, anchor = null) {
    this.zoomAnchor = null;
    this.fly = null;
    let dy = Number(deltaY) || 0;
    if (deltaMode === 1) dy *= 28;
    else if (deltaMode === 2) dy *= 160;
    if(anchor)this.autoRotate=false;
    this.zoomAnchor = dy < 0 && anchor ? {x:anchor.x,y:anchor.y,z:anchor.z} : null;
    const factor = Math.pow(1.00175, Math.max(-140, Math.min(140, dy)));
    this.targetDist = Math.max(this.minDist, Math.min(this.maxDist, this.targetDist * factor));
  }

  zoomToDistance(distance) {
    if(this.zoomAnchor && distance<this.dist){
      const amount=1-distance/this.dist;
      this.tx+=(this.zoomAnchor.x-this.tx)*amount;
      this.ty+=(this.zoomAnchor.y-this.ty)*amount;
      this.tz+=(this.zoomAnchor.z-this.tz)*amount;
    }
    this.dist=distance;
    if(distance===this.targetDist)this.zoomAnchor=null;
  }

  step(dtSec, frameTimeMs) {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    if (this.fly) {
      // Only a scripted camera move consumes elapsed frame time. Walking,
      // orbiting and inertia still use a bounded step after a long frame.
      let elapsed=dt;
      if(Number.isFinite(frameTimeMs)){
        if(this.fly.frameTimeMs!=null)elapsed=Math.max(0,(frameTimeMs-this.fly.frameTimeMs)*.001);
        this.fly.frameTimeMs=frameTimeMs;
      }
      this.fly.t = Math.min(1, this.fly.t + elapsed / this.fly.dur);
      const t = this.fly.t;
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const { from, to } = this.fly;
      this.tx = from.tx + (to.tx - from.tx) * e;
      this.ty = from.ty + (to.ty - from.ty) * e;
      this.tz = from.tz + (to.tz - from.tz) * e;
      this.yaw = from.yaw + (to.yaw - from.yaw) * e;
      this.pitch = from.pitch + (to.pitch - from.pitch) * e;
      this.dist = Math.min(this.maxDist, from.dist + (to.dist - from.dist) * e + this.fly.lift * 4 * e * (1 - e));
      this.targetDist = this.dist;
      if (this.fly.t >= 1) this.fly = null;
    } else {
      if (this.autoRotate && !this.plan) this.yaw += dt * 0.085;
      const dd = this.targetDist - this.dist;
      this.zoomToDistance(Math.abs(dd)>0.02?this.dist+dd*(1-Math.exp(-14*dt)):this.targetDist);
    }
    this.updateMatrices();
  }

  /** План использует координаты X/Z. При возврате в объём сохраняется ракурс. */
  setPlan(on) {
    if (this.plan === Boolean(on)) return;
    this.plan = Boolean(on);
    this.updateMatrices();
  }

  setWorkshop(on) {
    if (!!this.workshop===!!on) return;
    this.zoomAnchor=null;
    this.workshop=!!on;
    this.minDist=on?1.15:10;
    this.maxDist=on?2600:340;
    this.dist=Math.max(this.minDist,Math.min(this.maxDist,this.dist));
    this.targetDist=Math.max(this.minDist,Math.min(this.maxDist,this.targetDist));
    if(on) this.autoRotate=false;
    this.updateMatrices();
  }

  /** Даже пустая площадка вписывается целиком. Ориентация камеры сохраняется. */
  fitWorkshop(map,{animated=false,padding=1.09,duration=.5}={}) {
    this.setWorkshop(true);
    const w=map.width*.5,d=map.depth*.5;
    const h=this.plan?0:Math.min(18,Math.max(w,d)*.36);
    const points=[];
    const levels=!this.plan&&map.base!=="void"?map.terrain?.heights:null;
    const low=levels?Math.min(...levels):0,high=levels?Math.max(...levels)+h:h;
    for (const x of [-w,w]) for (const z of [-d,d]) for (const y of [low,high]) points.push([x,y,z]);
    this._fitPoints(points,[0,(high+low)*.5,0],{animated,padding,duration},false);
  }

  /** Охват выделенного владения. Высоту застройки учитываем лишь в объёме. */
  fitNodes(nodes, { animated = false, padding = 1.18, duration = 0.6 } = {}) {
    if (!nodes?.length) return;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    const points = [];
    for (const n of nodes) {
      const sc = n.scale || 1;
      const radius = Math.max(4, n.glbScale || 8) * sc;
      const height = n.inverted ? -1 : 1;
      for (const x of [n.x-radius,n.x+radius]) for (const z of [n.z-radius,n.z+radius]) {
        for (const y of [n.y - radius * height * .64, n.y + radius * height * 1.55]) {
          const point = [x, y, z];
          points.push(point);
          for(let i=0;i<3;i++) {
            min[i] = Math.min(min[i],point[i]);
            max[i] = Math.max(max[i],point[i]);
          }
        }
      }
    }
    this._fitPoints(points,min.map((v, i) => (v + max[i]) * .5),{animated,padding,duration},nodes.length>1);
  }

  _fitPoints(points,center,{animated,padding,duration},recenter) {
    const aspect = Math.max(.1, this.vw / this.vh);
    let dist = this.workshop?this.minDist:20;
    for (const p of points) {
      const x = p[0]-center[0], y = p[1]-center[1], z = p[2]-center[2];
      const project = axis => axis[0]*x + axis[1]*y + axis[2]*z;
      const required = Math.max(Math.abs(project(this.right))/aspect, Math.abs(project(this.up)));
      dist = Math.max(dist, required * padding / this.tanHalfY - (this.plan ? 0 : project(this.forward)));
    }
    const target = { tx: center[0], ty: center[1], tz: center[2], yaw: this.yaw, pitch: this.pitch, dist };
    // Compensate for perspective: the foreground otherwise fills the lower edge.
    if (!this.plan && recenter) {
      let top=Infinity,bottom=-Infinity;
      for(const point of points) {
        const axisDot = v=>v[0]*(point[0]-target.tx)+v[1]*(point[1]-target.ty)+v[2]*(point[2]-target.tz);
        const h=axisDot(this.up)/Math.max(1,dist+axisDot(this.forward));
        top=Math.min(top,h); bottom=Math.max(bottom,h);
      }
      const dy=Math.max(-.05,Math.min(.05,(top+bottom)*.5))*dist;
      target.tx+=this.up[0]*dy;
      target.ty+=this.up[1]*dy;
      target.tz+=this.up[2]*dy;
    }
    if (animated) this.flyTo(target, duration, { arc: true });
    else this.jumpTo(target);
    this.autoRotate = false;
  }

  updateMatrices() {
    if (this.plan) {
      const halfHeight = this.tanHalfY * this.dist;
      this.proj.fill(0);
      this.proj[0] = this.vh / (this.vw * halfHeight);
      this.proj[5] = 1 / halfHeight;
      const altitude=this.workshop?2048:320;
      this.proj[10] = -1 / altitude;
      this.proj[14] = -1;
      this.proj[15] = 1;
      this.eye[0] = this.tx; this.eye[1] = altitude; this.eye[2] = this.tz;
      const la = lookAtMat4(this.eye, [this.tx, 0, this.tz], this.view);
      this.right = la.right; this.up = la.up; this.forward = la.forward;
      mulMat4(this.proj, this.view, this.viewProj);
      return;
    }
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.eye[0] = this.tx + this.dist * cp * sy;
    this.eye[1] = this.ty + this.dist * sp;
    this.eye[2] = this.tz + this.dist * cp * cy;
    if(this.workshop) perspectiveMat4(this.fovY,this.vw/this.vh,Math.max(.025,this.dist*.003),Math.max(800,this.dist+1200),this.proj);
    else perspectiveMat4(this.fovY, this.vw / this.vh, 0.5, 650, this.proj);
    const la = lookAtMat4(this.eye, [this.tx, this.ty, this.tz], this.view);
    this.right = la.right; this.up = la.up; this.forward = la.forward;
    mulMat4(this.proj, this.view, this.viewProj);
  }

  projectWorld(wx, wy, wz, out = null) {
    const m = this.viewProj;
    const cx = m[0] * wx + m[4] * wy + m[8]  * wz + m[12];
    const cy = m[1] * wx + m[5] * wy + m[9]  * wz + m[13];
    const cz = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
    const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
    const res = out || { x: 0, y: 0, depth: 0, visible: false, scale: 0 };
    if (cw <= 0.1) { res.visible = false; res.depth = cw; return res; }
    const invW = 1 / cw;
    const ndcX = cx * invW, ndcY = cy * invW, ndcZ = cz * invW;
    res.x = (ndcX * 0.5 + 0.5) * this.vw;
    res.y = (0.5 - ndcY * 0.5) * this.vh;
    res.depth = this.plan ? this.eye[1] - wy : cw;
    res.scale = this.vh / (2 * this.tanHalfY * (this.plan ? this.dist : cw));
    res.visible = ndcZ >= -1.0 && ndcZ <= 1.0 && res.x > -120 && res.x < this.vw + 120 && res.y > -80 && res.y < this.vh + 80;
    return res;
  }

  /** Единичный луч камеры через экранную точку (sx, sy). */
  rayDir(sx, sy) {
    if (this.plan) return [0, -1, 0];
    const ndcX = (sx / Math.max(1, this.vw)) * 2 - 1;
    const ndcY = 1 - (sy / Math.max(1, this.vh)) * 2;
    const aspect = Math.max(0.1, this.vw / Math.max(1, this.vh));
    const tx = ndcX * this.tanHalfY * aspect;
    const ty = ndcY * this.tanHalfY;
    const dx = this.forward[0] + this.right[0] * tx + this.up[0] * ty;
    const dy = this.forward[1] + this.right[1] * tx + this.up[1] * ty;
    const dz = this.forward[2] + this.right[2] * tx + this.up[2] * ty;
    const len = Math.hypot(dx, dy, dz) || 1;
    return [dx / len, dy / len, dz / len];
  }

  /** Безопасное пересечение луча камеры с плоскостью экрана через (px, py, pz) — никогда не взрывается у горизонта. */
  intersectCameraPlane(sx, sy, px, py, pz) {
    if (this.plan) {
      const unit = 2 * this.tanHalfY * this.dist / this.vh;
      return [this.tx + (sx - this.vw * 0.5) * unit, py, this.tz + (sy - this.vh * 0.5) * unit];
    }
    const [dx, dy, dz] = this.rayDir(sx, sy);
    const fx = this.forward[0], fy = this.forward[1], fz = this.forward[2];
    const denom = dx * fx + dy * fy + dz * fz;
    const num = (px - this.eye[0]) * fx + (py - this.eye[1]) * fy + (pz - this.eye[2]) * fz;
    const t = Math.max(6, denom > 1e-4 ? num / denom : this.dist);
    return [this.eye[0] + dx * t, this.eye[1] + dy * t, this.eye[2] + dz * t];
  }

  /** Безопасная точка на горизонтальном ярусе targetY для постановки нового 3D-объекта строго под курсором. */
  screenToStratumPoint(sx, sy, targetY = 0) {
    const clampXZ = v => Math.max(-92, Math.min(92, Math.round(v * 10) / 10));
    if (this.plan) {
      const [x, , z] = this.intersectCameraPlane(sx, sy, 0, targetY, 0);
      return { x: clampXZ(x), y: targetY, z: clampXZ(z) };
    }
    const [dx, dy, dz] = this.rayDir(sx, sy);
    if (Math.abs(dy) >= 0.14) {
      const t = (targetY - this.eye[1]) / dy;
      if (t > 4 && t < this.dist * 2.8) {
        const wx = this.eye[0] + dx * t;
        const wz = this.eye[2] + dz * t;
        if (Math.hypot(wx, wz) <= 92) {
          return { x: clampXZ(wx), y: targetY, z: clampXZ(wz) };
        }
      }
    }
    const [cx, , cz] = this.intersectCameraPlane(sx, sy, this.tx, targetY, this.tz);
    return { x: clampXZ(cx), y: targetY, z: clampXZ(cz) };
  }
}
