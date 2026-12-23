// module/apps/sector/map-cam3d.mjs
// Перспективная 3D-камера гололита сектора: орбита/наклон, инерция, плавный перелёт, проекция и рейкаст на плоскость y=0.

import { atlasSize, fitViewRect, maxZoomW } from "./atlas-geometry.mjs";

const DEG = Math.PI / 180;
export const MIN_PITCH = 16 * DEG;
export const MAX_PITCH = 89.4 * DEG;
export const FOV_Y = 42 * DEG;

export const COMPASS_CARDINALS = Object.freeze(["С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"]);

/** Предвычисленные 16 градусных рисок шкалы розы ветров (единый SVG path). */
export const COMPASS_TICKS_PATH = (() => {
  const segs = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * 22.5) * DEG;
    const r0 = (i % 4 === 0) ? 42.5 : (i % 2 === 0 ? 43.8 : 44.8);
    const r1 = 47.2;
    const sa = Math.sin(a), ca = -Math.cos(a);
    segs.push(`M${(sa * r0).toFixed(1)},${(ca * r0).toFixed(1)}L${(sa * r1).toFixed(1)},${(ca * r1).toFixed(1)}`);
  }
  return segs.join("");
})();

/**
 * Вычисляет состояние динамической розы ветров по углам 3D-камеры гололита.
 * Ось −Z атласа = истинный Север (С); при повороте камеры на `yaw` стрелка Севера
 * поворачивается на `+yaw` по часовой стрелке, а азимут взгляда равен `−yaw` (0..359°).
 */
export function computeCompassState(yawRad = 0, pitchRad = Math.PI * 0.5, labelRadius = 52.5) {
  const yaw = Number.isFinite(yawRad) ? yawRad : 0;
  const pitch = Number.isFinite(pitchRad) ? pitchRad : Math.PI * 0.5;
  const roseDeg = yaw / DEG;
  const headingDeg = Math.round((((-roseDeg) % 360) + 360) % 360) % 360;
  const cardinal = COMPASS_CARDINALS[Math.round(headingDeg / 45) % 8] || "С";
  const headingText = `${String(headingDeg).padStart(3, "0")}° ${cardinal}`;
  const tiltDeg = Math.round(clamp(pitch / DEG, 0, 90));
  const isNorth = headingDeg <= 1 || headingDeg >= 359;
  const R = Number.isFinite(labelRadius) ? labelRadius : 52.5;
  const pt = (offsetRad) => {
    const a = yaw + offsetRad;
    return {
      x: (Math.round(Math.sin(a) * R * 100) / 100) || 0,
      y: (Math.round(-Math.cos(a) * R * 100) / 100) || 0
    };
  };
  return {
    roseDeg: (Math.round(roseDeg * 100) / 100) || 0,
    headingDeg,
    cardinal,
    headingText,
    tiltDeg,
    isNorth,
    labels: {
      N: pt(0),
      E: pt(Math.PI * 0.5),
      S: pt(Math.PI),
      W: pt(-Math.PI * 0.5)
    }
  };
}

function clamp(v, lo, hi) {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Перемножение 4×4 column-major матриц: out = a * b. */
function mulMat4(a, b, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

/** Перспективная матрица (WebGL NDC [-1..1]). */
function perspectiveMat4(fovY, aspect, near, far, out = new Float32Array(16)) {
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

/** Матрица вида lookAt (right-handed). */
function lookAtMat4(eye, tgt, out = new Float32Array(16)) {
  let fx = tgt[0] - eye[0], fy = tgt[1] - eye[1], fz = tgt[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;
  // right = normalize(cross(f, worldUp(0,1,0))) = (-fz, 0, fx)
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz);
  if (rl > 1e-6) { rx /= rl; rz /= rl; }
  else { rx = 1; ry = 0; rz = 0; }
  // up = cross(right, f)
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  out[0] = rx;  out[4] = ry;  out[8]  = rz;  out[12] = -(rx * eye[0] + ry * eye[1] + rz * eye[2]);
  out[1] = ux;  out[5] = uy;  out[9]  = uz;  out[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
  out[2] = -fx; out[6] = -fy; out[10] = -fz; out[14] = (fx * eye[0] + fy * eye[1] + fz * eye[2]);
  out[3] = 0;   out[7] = 0;   out[11] = 0;   out[15] = 1;
  return { mat: out, right: [rx, ry, rz], up: [ux, uy, uz], forward: [fx, fy, fz] };
}

export class HololithCamera {
  constructor() {
    this.cw = 2000;
    this.ch = 1200;
    this.vw = 1200;
    this.vh = 720;
    // Цель в мировых координатах (центр атласа = (0, 0, 0))
    this.tx = 0;
    this.ty = 0;
    this.tz = 0;
    this.yaw = -18 * DEG;
    this.pitch = 58 * DEG;
    this.minPitch = MIN_PITCH;
    this.maxPitch = MAX_PITCH;
    this.dist = 1550;
    this.targetDist = 1550;
    this.minDist = 380;
    this.maxDist = 2600;
    // Инерция (гладкое доезжание после отпускания мыши/колёсика)
    this.vx = 0;
    this.vz = 0;
    this.zoomVel = 0;
    this.yawVel = 0;
    this.pitchVel = 0;
    this.zoomAnchor = null; // { sx, sy, wx, wz }
    // Плавный перелёт (flyTo)
    this.fly = null;
    this._flyResolve = null;
    // Сохранённый угол перед переходом в режим редактора / плоский вид
    this.savedTilt = null;
    // Матрицы и базис камеры
    this.eye = [0, 1200, 900];
    this.right = [1, 0, 0];
    this.up = [0, 0.5, -0.86];
    this.forward = [0, -0.86, -0.5];
    this.proj = new Float32Array(16);
    this.view = new Float32Array(16);
    this.viewProj = new Float32Array(16);
    this.tanHalfY = Math.tan(FOV_Y * 0.5);
    this.dirty = true;
    this.updateMatrices();
  }

  /** Привязывает габариты атласа и экрана, пересчитывая безопасные лимиты зума. */
  configure(A, vw, vh) {
    const { w, h } = atlasSize(A);
    this.cw = w;
    this.ch = h;
    this.vw = Math.max(160, Number(vw) || 1200);
    this.vh = Math.max(120, Number(vh) || 720);
    const aspect = this.vw / this.vh;
    const fitMax = Math.max(h / (2 * this.tanHalfY), w / (2 * this.tanHalfY * aspect));
    this.minDist = Math.max(200, Math.min(420, Math.round(Math.min(w, h) * 0.17)));
    this.maxDist = Math.max(this.minDist * 3.4, Math.min(maxZoomW(A) * 0.86, Math.round(fitMax * 1.48)));
    this.clampBounds();
    this.updateMatrices();
  }

  /** Конвертация координат атласа `[ax, ay]` ↔ мировых `[wx, wz]`. */
  atlasToWorld(ax, ay) {
    return [ax - this.cw * 0.5, ay - this.ch * 0.5];
  }

  worldToAtlas(wx, wz) {
    return [wx + this.cw * 0.5, wz + this.ch * 0.5];
  }

  /** Ограничивает цель и дистанцию камеры, не давая карте улететь в пустую черноту. */
  clampBounds() {
    this.pitch = clamp(this.pitch, this.minPitch, this.maxPitch);
    this.dist = clamp(this.dist, this.minDist, this.maxDist);
    this.targetDist = clamp(Number.isFinite(this.targetDist) ? this.targetDist : this.dist, this.minDist, this.maxDist);
    const zoomFrac = clamp((this.dist - this.minDist) / Math.max(1, this.maxDist - this.minDist), 0, 1);
    const padRatio = 0.49 - zoomFrac * 0.28;
    const padX = this.cw * padRatio;
    const padZ = this.ch * padRatio;
    const padY = Math.max(this.cw, this.ch) * 0.52;
    this.tx = clamp(this.tx, -padX, padX);
    this.ty = clamp(Number.isFinite(this.ty) ? this.ty : 0, -padY, padY);
    this.tz = clamp(this.tz, -padZ, padZ);
  }

  /** Пересчитывает eye, view, proj и viewProj. */
  updateMatrices() {
    this.clampBounds();
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    this.eye[0] = this.tx + this.dist * cp * sy;
    this.eye[1] = this.ty + this.dist * sp;
    this.eye[2] = this.tz + this.dist * cp * cy;

    const aspect = this.vw / this.vh;
    const near = Math.max(12, this.dist * 0.015);
    const far = Math.max(24000, this.dist * 12);
    perspectiveMat4(FOV_Y, aspect, near, far, this.proj);
    const la = lookAtMat4(this.eye, [this.tx, this.ty, this.tz], this.view);
    this.right = la.right;
    this.up = la.up;
    this.forward = la.forward;
    mulMat4(this.proj, this.view, this.viewProj);
    this.dirty = false;
  }

  /** Проецирует 3D-точку `(wx, wy, wz)` в CSS-пиксели экрана (опционально пишет в scratch-объект `out`). */
  projectWorld(wx, wy, wz, out = null) {
    const m = this.viewProj;
    const cx = m[0] * wx + m[4] * wy + m[8]  * wz + m[12];
    const cy = m[1] * wx + m[5] * wy + m[9]  * wz + m[13];
    const cz = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
    const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
    const res = out || { x: 0, y: 0, depth: 0, ndcZ: 0, visible: false, scale: 0 };
    if (cw <= 1e-4) {
      res.x = -9999; res.y = -9999; res.depth = cw; res.ndcZ = 2; res.visible = false; res.scale = 0;
      return res;
    }
    const invW = 1 / cw;
    const ndcX = cx * invW;
    const ndcY = cy * invW;
    const ndcZ = cz * invW;
    const x = (ndcX * 0.5 + 0.5) * this.vw;
    const y = (0.5 - ndcY * 0.5) * this.vh;
    const scale = this.vh / (2 * this.tanHalfY * cw);
    const visible = ndcZ >= -1.05 && ndcZ <= 1.05 && x > -220 && x < this.vw + 220 && y > -180 && y < this.vh + 180;
    res.x = x; res.y = y; res.depth = cw; res.ndcZ = ndcZ; res.visible = visible; res.scale = scale;
    return res;
  }

  /** Проецирует 2D-точку атласа `[ax, ay]` (на плоскости `y = wy`) в CSS-пиксели. */
  projectAtlas(ax, ay, wy = 0, out = null) {
    return this.projectWorld(ax - this.cw * 0.5, wy, ay - this.ch * 0.5, out);
  }

  /** Точное пересечение экранного луча `(sx, sy)` с горизонтальной плоскостью `y = planeY` → `[wx, wz]`. */
  screenToWorld(sx, sy, planeY = 0) {
    const ndcX = (sx / this.vw) * 2 - 1;
    const ndcY = 1 - (sy / this.vh) * 2;
    const aspect = this.vw / this.vh;
    const tx = ndcX * this.tanHalfY * aspect;
    const ty = ndcY * this.tanHalfY;
    const dx = this.forward[0] + this.right[0] * tx + this.up[0] * ty;
    const dy = this.forward[1] + this.right[1] * tx + this.up[1] * ty;
    const dz = this.forward[2] + this.right[2] * tx + this.up[2] * ty;
    if (Math.abs(dy) < 1e-5) return [this.tx, this.tz];
    const t = (planeY - this.eye[1]) / dy;
    if (t <= 0) {
      // Луч ушёл выше горизонта — проецируем далеко вдоль направления взгляда
      const farT = this.dist * 3.5;
      return [this.eye[0] + dx * farT, this.eye[2] + dz * farT];
    }
    return [this.eye[0] + dx * t, this.eye[2] + dz * t];
  }

  /** Пересечение экранного луча `(sx, sy)` с плоскостью атласа на высоте `planeY` → `[ax, ay]`. */
  screenToAtlas(sx, sy, planeY = 0) {
    const [wx, wz] = this.screenToWorld(sx, sy, planeY);
    return [wx + this.cw * 0.5, wz + this.ch * 0.5];
  }

  /** Эквивалентная ширина видимой области атласа (для синхронизации с `D.view.w` и линейкой масштаба). */
  visibleAtlasWidth() {
    const aspect = this.vw / this.vh;
    return 2 * this.dist * this.tanHalfY * aspect;
  }

  /** Конвертирует ширину 2D `viewBox` в эквивалентную 3D-дистанцию камеры. */
  widthToDist(viewW) {
    const aspect = this.vw / this.vh;
    return clamp(viewW / Math.max(0.25, 2 * this.tanHalfY * aspect), this.minDist, this.maxDist);
  }

  /** Вычисляет целевые `tx, tz, dist` для плотного вписывания сектора (аналог `fitViewRect`). */
  computeFit(A, { pitch = this.pitch, yaw = this.yaw } = {}) {
    const rect = fitViewRect(A);
    const cx = rect.x + rect.w * 0.5;
    const cy = rect.y + rect.h * 0.5;
    const [tx, tz] = this.atlasToWorld(cx, cy);
    const aspect = this.vw / this.vh;
    const needH = rect.h / (2 * this.tanHalfY);
    const needW = rect.w / (2 * this.tanHalfY * aspect);
    // Небольшая поправка на перспективный наклон
    const tiltFactor = 1 + (1 - Math.sin(clamp(pitch, MIN_PITCH, MAX_PITCH))) * 0.34;
    const dist = clamp(Math.max(needH, needW) * tiltFactor * 1.04, this.minDist, this.maxDist);
    return { tx, ty: 0, tz, dist, yaw, pitch };
  }

  /** Останавливает плавный перелёт и корректно резолвит его Promise значением `false`. */
  cancelFly() {
    this.fly = null;
    const r = this._flyResolve;
    this._flyResolve = null;
    if (typeof r === "function") r(false);
  }

  /** Останавливает все импульсы инерции. */
  stopMomentum() {
    this.vx = 0; this.vz = 0;
    this.zoomVel = 0; this.yawVel = 0; this.pitchVel = 0;
    this.targetDist = this.dist;
    this.zoomAnchor = null;
  }

  /** Мгновенно выставить параметры камеры (без анимации). */
  jumpTo({ tx, ty, tz, dist, yaw, pitch }) {
    this.cancelFly();
    this.stopMomentum();
    if (Number.isFinite(tx)) this.tx = tx;
    if (Number.isFinite(ty)) this.ty = ty;
    if (Number.isFinite(tz)) this.tz = tz;
    if (Number.isFinite(dist)) this.dist = dist;
    if (Number.isFinite(yaw)) this.yaw = yaw;
    if (Number.isFinite(pitch)) this.pitch = pitch;
    this.targetDist = clamp(this.dist, this.minDist, this.maxDist);
    this.updateMatrices();
  }

  /** Плавно перелететь камерой с кубическим сглаживанием (возвращает Promise<boolean>). */
  animateTo(target, ms = 360) {
    this.cancelFly();
    this.stopMomentum();
    const from = { tx: this.tx, ty: this.ty, tz: this.tz, dist: this.dist, yaw: this.yaw, pitch: this.pitch };
    const to = {
      tx: Number.isFinite(target.tx) ? target.tx : from.tx,
      ty: Number.isFinite(target.ty) ? target.ty : from.ty,
      tz: Number.isFinite(target.tz) ? target.tz : from.tz,
      dist: Number.isFinite(target.dist) ? clamp(target.dist, this.minDist, this.maxDist) : from.dist,
      yaw: Number.isFinite(target.yaw) ? target.yaw : from.yaw,
      pitch: Number.isFinite(target.pitch) ? clamp(target.pitch, this.minPitch, this.maxPitch) : from.pitch
    };
    this.targetDist = to.dist;
    // Кратчайший угловой путь для yaw
    let dYaw = to.yaw - from.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    to.yaw = from.yaw + dYaw;

    return new Promise(res => {
      this._flyResolve = res;
      this.fly = { from, to, t0: performance.now(), dur: Math.max(1, Number(ms) || 1) };
    });
  }

  /** Смещение камеры при перетаскивании ЛКМ из предыдущей точки `(sx0, sy0)` в `(sx1, sy1)` по плоскости `y=0`. */
  panByScreenDelta(sx0, sy0, sx1, sy1, dtSec = 0.016) {
    this.cancelFly();
    this.zoomAnchor = null;
    // Плавный переход между экранным панорамированием (у горизонта) и проекцией на плоскость карты
    const rayY = sy => {
      const ndcY = 1 - (sy / this.vh) * 2;
      return this.forward[1] + this.up[1] * (ndcY * this.tanHalfY);
    };
    const minRay = Math.max(rayY(sy0), rayY(sy1));
    const tRay = Math.min(1, Math.max(0, (-minRay - 0.10) / 0.24));
    const wRay = tRay * tRay * (3 - 2 * tRay);

    const worldPerPx = (2 * this.dist * this.tanHalfY) / Math.max(120, this.vh);
    const pxDx = sx1 - sx0, pxDy = sy1 - sy0;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const sDx = (-this.right[0] * pxDx + fx * pxDy) * worldPerPx;
    const sDz = (-this.right[2] * pxDx + fz * pxDy) * worldPerPx;

    let dx = sDx, dz = sDz;
    if (wRay > 0.005) {
      const p0 = this.screenToWorld(sx0, sy0);
      const p1 = this.screenToWorld(sx1, sy1);
      const rDx = p0[0] - p1[0];
      const rDz = p0[1] - p1[1];
      const rMax = this.dist * 0.35;
      const rLen = Math.hypot(rDx, rDz);
      const rScale = rLen > rMax ? rMax / rLen : 1;
      dx = sDx + (rDx * rScale - sDx) * wRay;
      dz = sDz + (rDz * rScale - sDz) * wRay;
    }
    const maxStep = this.dist * 0.28;
    const len = Math.hypot(dx, dz);
    const scale = len > maxStep ? maxStep / len : 1;
    const mdx = dx * scale;
    const mdz = dz * scale;
    this.tx += mdx;
    this.tz += mdz;
    const invDt = 1 / Math.max(0.012, Math.min(0.06, dtSec));
    const maxV = this.dist * 2.2;
    const nvx = this.vx * 0.5 + mdx * invDt * 0.5;
    const nvz = this.vz * 0.5 + mdz * invDt * 0.5;
    const vLen = Math.hypot(nvx, nvz);
    const vCap = vLen > maxV ? maxV / vLen : 1;
    this.vx = nvx * vCap;
    this.vz = nvz * vCap;
    this.updateMatrices();
  }

  /** Орбитальный поворот камеры ПКМ или Shift+ЛКМ. */
  orbitByPixels(dx, dy) {
    this.cancelFly();
    this.zoomAnchor = null;
    this.yaw -= dx * 0.0052;
    this.pitch = clamp(this.pitch + dy * 0.0046, this.minPitch, this.maxPitch);
    this.yawVel = clamp(-dx * 0.015, -0.45, 0.45);
    this.pitchVel = clamp(dy * 0.012, -0.35, 0.35);
    this.updateMatrices();
  }

  /** Плавный, предсказуемый зум к курсору `(sx, sy)` с мгновенной сменой направления и без залипания на краях. */
  impulseZoom(deltaY, sx, sy, deltaMode = 0) {
    this.cancelFly();
    let dy = Number(deltaY) || 0;
    if (!dy) return;
    if (deltaMode === 1) dy *= 28;
    else if (deltaMode === 2) dy *= 160;
    const norm = clamp(dy, -120, 120);
    const stepFactor = Math.pow(1.00145, norm);
    const reverse = (norm > 0 && this.targetDist < this.dist) || (norm < 0 && this.targetDist > this.dist);
    const baseDist = (!reverse && Number.isFinite(this.targetDist)) ? this.targetDist : this.dist;
    const nextTarget = clamp(
      clamp(baseDist * stepFactor, this.dist * 0.55, this.dist * 1.75),
      this.minDist,
      this.maxDist
    );
    this.targetDist = nextTarget;
    if (Math.abs(nextTarget - this.dist) < 0.05) {
      this.zoomVel = 0;
      this.zoomAnchor = null;
      return;
    }
    this.zoomVel = (nextTarget - this.dist) / Math.max(1, this.dist);

    if (norm < 0 && Number.isFinite(sx) && Number.isFinite(sy)) {
      // Приближение — якорим точку под курсором, но строго внутри границ карты (не уводим в чёрную пустоту)
      const ndcY = 1 - (sy / this.vh) * 2;
      const rayDy = this.forward[1] + this.up[1] * (ndcY * this.tanHalfY);
      if (rayDy < -0.22) {
        const [wx, wz] = this.screenToWorld(sx, sy);
        const limX = this.cw * 0.46, limZ = this.ch * 0.46;
        if (Math.abs(wx) <= limX && Math.abs(wz) <= limZ) {
          this.zoomAnchor = { sx, sy, wx, wz };
        } else {
          this.zoomAnchor = { sx, sy, wx: clamp(wx, -limX, limX), wz: clamp(wz, -limZ, limZ) };
        }
      } else {
        this.zoomAnchor = null;
      }
    } else {
      // При отдалении НЕ толкаем сектор за край экрана — наоборот, мягко возвращаем к центру
      this.zoomAnchor = null;
    }
  }

  /** Шаг физики/анимации камеры на кадр `dtSec`. Возвращает `true`, если камера двигалась. */
  step(now, dtSec) {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    if (this.fly) {
      const t = clamp((now - this.fly.t0) / this.fly.dur, 0, 1);
      const e = easeInOutCubic(t);
      const { from, to } = this.fly;
      this.tx = from.tx + (to.tx - from.tx) * e;
      this.ty = from.ty + (to.ty - from.ty) * e;
      this.tz = from.tz + (to.tz - from.tz) * e;
      this.dist = from.dist + (to.dist - from.dist) * e;
      this.targetDist = this.dist;
      this.yaw = from.yaw + (to.yaw - from.yaw) * e;
      this.pitch = from.pitch + (to.pitch - from.pitch) * e;
      this.updateMatrices();
      if (t >= 1) {
        const res = this._flyResolve;
        this.fly = null;
        this._flyResolve = null;
        if (typeof res === "function") res(true);
      }
      return true;
    }

    let moved = false;
    // Плавное экспоненциальное дотягивание к targetDist (гарантированно сходится на любой герцовке 60–240 Гц)
    const distDiff = this.targetDist - this.dist;
    if (Math.abs(distDiff) > 0.45) {
      const k = 1 - Math.exp(-22 * dt);
      const prevDist = this.dist;
      const nextDist = clamp(this.dist + distDiff * k, this.minDist, this.maxDist);
      if (Math.abs(nextDist - prevDist) <= 0.01) {
        this.dist = clamp(this.targetDist, this.minDist, this.maxDist);
        this.zoomVel = 0;
        this.zoomAnchor = null;
        moved = true;
      } else {
        const zoomingOut = nextDist > prevDist;
        this.dist = nextDist;
        this.updateMatrices();
        if (!zoomingOut && this.zoomAnchor) {
          const [nwx, nwz] = this.screenToWorld(this.zoomAnchor.sx, this.zoomAnchor.sy);
          const corrX = this.zoomAnchor.wx - nwx;
          const corrZ = this.zoomAnchor.wz - nwz;
          const cLen = Math.hypot(corrX, corrZ);
          const maxCorr = prevDist * 0.25;
          if (cLen > 0.01) {
            const sc = cLen > maxCorr ? maxCorr / cLen : 1;
            this.tx += corrX * sc;
            this.tz += corrZ * sc;
          }
        } else if (zoomingOut) {
          // Мягко подтягиваем камеру к центру сектора/сферы по мере отдаления
          const pull = Math.min(0.24, (nextDist - prevDist) / Math.max(200, this.maxDist - prevDist + 240));
          this.tx *= (1 - pull);
          this.ty *= (1 - pull);
          this.tz *= (1 - pull);
        }
        this.zoomVel = (this.targetDist - this.dist) / Math.max(1, this.dist);
        moved = true;
      }
    } else if (this.dist !== this.targetDist || this.zoomVel !== 0 || this.zoomAnchor) {
      this.dist = clamp(this.targetDist, this.minDist, this.maxDist);
      this.zoomVel = 0;
      this.zoomAnchor = null;
      moved = true;
    }

    // Инерционное скольжение панорамирования
    if (Math.hypot(this.vx, this.vz) > 0.8) {
      this.tx += this.vx * dt;
      this.tz += this.vz * dt;
      const damp = Math.pow(0.0025, dt);
      this.vx *= damp;
      this.vz *= damp;
      moved = true;
    } else {
      this.vx = 0; this.vz = 0;
    }

    // Мягкое затухание орбиты
    if (Math.abs(this.yawVel) > 1e-4 || Math.abs(this.pitchVel) > 1e-4) {
      this.yaw += this.yawVel * dt * 4.2;
      this.pitch = clamp(this.pitch + this.pitchVel * dt * 4.2, this.minPitch, this.maxPitch);
      const damp = Math.pow(0.0008, dt);
      this.yawVel *= damp;
      this.pitchVel *= damp;
      moved = true;
    } else {
      this.yawVel = 0; this.pitchVel = 0;
    }

    if (moved || this.dirty) this.updateMatrices();
    return moved;
  }

  /** Возвращает эквивалентный 2D-прямоугольник `D.view` (для синхронизации с классикой/линейкой). */
  toViewRect2D() {
    const w = clamp(this.visibleAtlasWidth(), 220, Math.max(this.cw, this.ch) * 2.2);
    const h = w * (this.ch / this.cw);
    const [cx, cy] = this.worldToAtlas(this.tx, this.tz);
    return { x: cx - w * 0.5, y: cy - h * 0.5, w, h };
  }
}
