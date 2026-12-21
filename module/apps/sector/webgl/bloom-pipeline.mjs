// module/apps/sector/webgl/bloom-pipeline.mjs
// HDR FBO / Bloom ping-pong pipeline с проверкой FRAMEBUFFER_COMPLETE и откатом на RGBA8.

function makeValidatedFbo(gl, w, h, useFloat, withDepth = false) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const intFmt = useFloat ? gl.RGBA16F : gl.RGBA8;
  const type = useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  gl.texImage2D(gl.TEXTURE_2D, 0, intFmt, w, h, 0, gl.RGBA, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  let depthRb = null;
  if (withDepth) {
    depthRb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  }

  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
    if (depthRb) gl.deleteRenderbuffer(depthRb);
    return null;
  }
  return { fbo, tex, depthRb, w, h };
}

function makeValidatedMsaaFbo(gl, w, h, useFloat, requestedSamples = 4) {
  if (requestedSamples < 2 || typeof gl.renderbufferStorageMultisample !== "function" || typeof gl.blitFramebuffer !== "function") {
    return null;
  }
  const maxSamples = Number(gl.getParameter(gl.MAX_SAMPLES)) || 0;
  const samples = Math.min(requestedSamples, maxSamples);
  if (samples < 2) return null;

  const fbo = gl.createFramebuffer();
  const colorRb = gl.createRenderbuffer();
  const depthRb = gl.createRenderbuffer();
  const intFmt = useFloat ? gl.RGBA16F : gl.RGBA8;

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.bindRenderbuffer(gl.RENDERBUFFER, colorRb);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, intFmt, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colorRb);

  gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
  }
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);

  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo);
    gl.deleteRenderbuffer(colorRb);
    gl.deleteRenderbuffer(depthRb);
    return null;
  }
  return { fbo, colorRb, depthRb, w, h, samples };
}

export function destroyFbo(gl, obj) {
  if (!obj || !gl) return;
  if (obj.fbo) gl.deleteFramebuffer(obj.fbo);
  if (obj.tex) gl.deleteTexture(obj.tex);
  if (obj.colorRb) gl.deleteRenderbuffer(obj.colorRb);
  if (obj.depthRb) gl.deleteRenderbuffer(obj.depthRb);
}

export function destroyBloomFbos(host) {
  const gl = host.gl;
  destroyFbo(gl, host.fboBg);
  destroyFbo(gl, host.fboSceneMsaa);
  destroyFbo(gl, host.fboScene);
  destroyFbo(gl, host.fboBloomA);
  destroyFbo(gl, host.fboBloomB);
  host.fboBg = null;
  host.fboSceneMsaa = null;
  host.fboScene = null;
  host.fboBloomA = null;
  host.fboBloomB = null;
}

/** Пересоздаёт HDR FBO сцены (с адаптивным MSAA ≤ 2×) и Bloom с проверкой FRAMEBUFFER_COMPLETE (и откатом RGBA16F -> RGBA8). */
export function allocateBloomFbos(host, pw, ph) {
  const gl = host.gl;
  if (!gl) return false;
  destroyBloomFbos(host);
  const bw = Math.max(32, pw >> 2);
  const bh = Math.max(32, ph >> 2);
  const reqSamples = ((host.dprCap ?? 1) <= 1.0 || pw * ph > 1920 * 1080) ? 0 : 2;

  const tryAlloc = useFloat => {
    const msaa = reqSamples >= 2 ? makeValidatedMsaaFbo(gl, pw, ph, useFloat, reqSamples) : null;
    const scene = makeValidatedFbo(gl, pw, ph, useFloat, !msaa);
    if (!scene) {
      if (msaa) destroyFbo(gl, msaa);
      return null;
    }
    const bloomA = makeValidatedFbo(gl, bw, bh, useFloat);
    if (!bloomA) {
      destroyFbo(gl, scene);
      if (msaa) destroyFbo(gl, msaa);
      return null;
    }
    const bloomB = makeValidatedFbo(gl, bw, bh, useFloat);
    if (!bloomB) {
      destroyFbo(gl, scene);
      destroyFbo(gl, bloomA);
      if (msaa) destroyFbo(gl, msaa);
      return null;
    }
    return { msaa, scene, bloomA, bloomB };
  };

  let set = tryAlloc(host.useFloat);
  if (!set && host.useFloat) {
    host.useFloat = false;
    set = tryAlloc(false);
  }
  if (!set) return false;
  host.fboBg = null;
  host.fboSceneMsaa = set.msaa;
  host.fboScene = set.scene;
  host.fboBloomA = set.bloomA;
  host.fboBloomB = set.bloomB;
  return true;
}

const _FRUSTUM_SAMPLES = [
  [-1, -1], [0, -1], [1, -1],
  [-1,  0],          [1,  0],
  [-1,  1], [0,  1], [1,  1]
];
const _frustumOut = { minX: -1e6, maxX: 1e6, minZ: -1e6, maxZ: 1e6 };

function computeGroundFrustumBounds(cam, aspect, auroraH) {
  const eye = cam.eye, fwd = cam.forward, right = cam.right, up = cam.up;
  const tanY = cam.tanHalfY || 0.38386;
  const tanX = tanY * aspect;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const farT = Math.max(1200, (cam.dist || 1200) * 3.8);
  for (let i = 0; i < _FRUSTUM_SAMPLES.length; i++) {
    const nx = _FRUSTUM_SAMPLES[i][0], ny = _FRUSTUM_SAMPLES[i][1];
    const tx = nx * tanX, ty = ny * tanY;
    const dx = fwd[0] + right[0] * tx + up[0] * ty;
    const dy = fwd[1] + right[1] * tx + up[1] * ty;
    const dz = fwd[2] + right[2] * tx + up[2] * ty;
    for (let pi = 0; pi < 2; pi++) {
      const planeY = pi === 0 ? 0 : auroraH;
      let t;
      if (dy < -0.025) {
        t = (planeY - eye[1]) / dy;
        if (t <= 0 || t > farT) t = farT;
      } else {
        t = farT;
      }
      const wx = eye[0] + dx * t;
      const wz = eye[2] + dz * t;
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wz < minZ) minZ = wz;
      if (wz > maxZ) maxZ = wz;
    }
  }
  const pad = 96;
  _frustumOut.minX = minX - pad;
  _frustumOut.maxX = maxX + pad;
  _frustumOut.minZ = minZ - pad;
  _frustumOut.maxZ = maxZ + pad;
  return _frustumOut;
}

/** CPU-отсечение невидимых зон и источников света по фрустуму камеры (в 5–15× меньше итераций GALAXY_FS вблизи!). */
export function cullSceneUniformsForCamera(host, cam, aspect, diskScale) {
  const b = computeGroundFrustumBounds(cam, aspect, diskScale * 0.085);
  const srcZC = host._zoneCount || 0;
  let visZ = 0;
  const zPR = host._zonePosRad, zMt = host._zoneMeta, zCl = host._zoneCol;
  const vPR = host._visZonePosRad, vMt = host._visZoneMeta, vCl = host._visZoneCol, vLy = host._visZoneLayer;
  if (vPR && vMt && vCl && vLy) {
    for (let i = 0; i < srcZC; i++) {
      const b4 = i * 4;
      const cx = zPR[b4], cz = zPR[b4 + 1], rx = zPR[b4 + 2], ry = zPR[b4 + 3];
      const maxR = Math.hypot(rx, ry) + 24;
      if (cx + maxR < b.minX || cx - maxR > b.maxX || cz + maxR < b.minZ || cz - maxR > b.maxZ) continue;
      const d4 = visZ * 4, d3 = visZ * 3, s3 = i * 3;
      vPR[d4]     = cx;         vPR[d4 + 1] = cz;         vPR[d4 + 2] = rx;         vPR[d4 + 3] = ry;
      vMt[d4]     = zMt[b4];    vMt[d4 + 1] = zMt[b4 + 1]; vMt[d4 + 2] = zMt[b4 + 2]; vMt[d4 + 3] = zMt[b4 + 3];
      vCl[d3]     = zCl[s3];    vCl[d3 + 1] = zCl[s3 + 1]; vCl[d3 + 2] = zCl[s3 + 2];
      vLy[visZ]   = i;
      visZ++;
    }
  } else {
    visZ = srcZC;
  }

  const srcLC = host._lightCount || 0;
  let visL = 0;
  const lPs = host._lightPos, lCl = host._lightCol;
  const vlP = host._visLightPos, vlC = host._visLightCol;
  if (vlP && vlC) {
    for (let i = 0; i < srcLC; i++) {
      const b4 = i * 4;
      const lx = lPs[b4], lz = lPs[b4 + 1], lr = lPs[b4 + 2];
      const infR = Math.max(40, lr) * 2.25;
      if (lx + infR < b.minX || lx - infR > b.maxX || lz + infR < b.minZ || lz - infR > b.maxZ) continue;
      const d4 = visL * 4, d3 = visL * 3, s3 = i * 3;
      vlP[d4]     = lx;         vlP[d4 + 1] = lz;         vlP[d4 + 2] = lr;         vlP[d4 + 3] = lPs[b4 + 3];
      vlC[d3]     = lCl[s3];    vlC[d3 + 1] = lCl[s3 + 1]; vlC[d3 + 2] = lCl[s3 + 2];
      visL++;
    }
  } else {
    visL = srcLC;
  }
  return { visZ, visL };
}

export function runScenePasses(host, cam, vis, {
  cw, ch, diskScale, aspect, effDpr, timeSec, eraRift, beaconMult, zonesOn, gridOn, isGalactic = false, moving = false
}) {
  const gl = host.gl;
  const mainTargetFbo = host.fboSceneMsaa ? host.fboSceneMsaa.fbo : host.fboScene.fbo;
  const scale = Math.max(0.55, Math.min(1.0, Number(host.renderScale) || 1.0));
  const rw = Math.max(64, Math.min(host.width, Math.round(host.width * scale)));
  const rh = Math.max(64, Math.min(host.height, Math.round(host.height * scale)));
  host._renderW = rw;
  host._renderH = rh;

  // 1a. Космос и зоны сектора (напрямую в HDR FBO сцены без лишнего промежуточного копирования)
  gl.bindFramebuffer(gl.FRAMEBUFFER, mainTargetFbo);
  gl.viewport(0, 0, rw, rh);
  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.depthMask(true);
  gl.clearColor(vis.bgRgb[0], vis.bgRgb[1], vis.bgRgb[2], 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const { visZ, visL } = cullSceneUniformsForCamera(host, cam, aspect, diskScale);
  const pg = host.progs.galaxy;
  gl.useProgram(pg.prog);
  gl.bindVertexArray(host.emptyVao);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, host.zoneMaskTex);
  gl.uniform1i(pg.u.uZoneMask, 0);
  if (host.noise2DTex && pg.u.uNoise2D !== undefined && pg.u.uNoise2D !== null) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, host.noise2DTex);
    gl.uniform1i(pg.u.uNoise2D, 1);
  }
  gl.uniform3fv(pg.u.uCamEye, cam.eye);
  gl.uniform3fv(pg.u.uCamFwd, cam.forward);
  gl.uniform3fv(pg.u.uCamRight, cam.right);
  gl.uniform3fv(pg.u.uCamUp, cam.up);
  gl.uniform1f(pg.u.uAspect, aspect);
  gl.uniform1f(pg.u.uTanHalfY, cam.tanHalfY);
  gl.uniform1f(pg.u.uDiskScale, diskScale);
  gl.uniform1f(pg.u.uTime, timeSec);
  gl.uniform1f(pg.u.uSeed, vis.seed);
  gl.uniform1f(pg.u.uNebulaGain, isGalactic ? vis.nebulaGain : 0.0);
  gl.uniform1f(pg.u.uSpiralGain, vis.spiralGain);
  gl.uniform1f(pg.u.uEraRift, eraRift);
  gl.uniform1f(pg.u.uZonesOn, zonesOn ? 1.0 : 0.0);
  if (pg.u.uMoveLod !== undefined && pg.u.uMoveLod !== null) gl.uniform1f(pg.u.uMoveLod, moving ? 1.0 : 0.0);
  gl.uniform3f(pg.u.uBeaconPos, host._beaconPos[0], host._beaconPos[1], host._beaconPos[2] * beaconMult);
  gl.uniform3fv(pg.u.uBgColor, vis.bgRgb);
  gl.uniform3fv(pg.u.uCoreColor, vis.coreRgb);
  gl.uniform3fv(pg.u.uArmColor, vis.armRgb);
  gl.uniform3fv(pg.u.uRiftColor, vis.riftRgb);
  gl.uniform1i(pg.u.uZoneCount, visZ);
  if (visZ > 0) {
    gl.uniform4fv(pg.u.uZonePosRad, host._visZonePosRad || host._zonePosRad);
    gl.uniform4fv(pg.u.uZoneMeta, host._visZoneMeta || host._zoneMeta);
    gl.uniform3fv(pg.u.uZoneCol, host._visZoneCol || host._zoneCol);
    if (pg.u.uZoneLayer !== undefined && pg.u.uZoneLayer !== null && host._visZoneLayer) {
      gl.uniform1fv(pg.u.uZoneLayer, host._visZoneLayer);
    }
  }
  gl.uniform1i(pg.u.uLightCount, visL);
  if (visL > 0) {
    gl.uniform4fv(pg.u.uLightPos, host._visLightPos || host._lightPos);
    gl.uniform3fv(pg.u.uLightCol, host._visLightCol || host._lightCol);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // 1b. Перспективная сетка + астролябия
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  if (gridOn) {
    const pgr = host.progs.grid;
    gl.useProgram(pgr.prog);
    gl.bindVertexArray(host.emptyVao);
    gl.uniform3fv(pgr.u.uCamEye, cam.eye);
    gl.uniform3fv(pgr.u.uCamFwd, cam.forward);
    gl.uniform3fv(pgr.u.uCamRight, cam.right);
    gl.uniform3fv(pgr.u.uCamUp, cam.up);
    gl.uniform1f(pgr.u.uAspect, aspect);
    gl.uniform1f(pgr.u.uTanHalfY, cam.tanHalfY);
    gl.uniform2f(pgr.u.uAtlasSize, cw, ch);
    gl.uniform3fv(pgr.u.uGridColor, vis.gridRgb);
    gl.uniform1f(pgr.u.uCamDist, cam.dist);
    gl.uniform1f(pgr.u.uTime, timeSec);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // 1c. Звёздное поле + пыль
  const ps = host.progs.star;
  gl.useProgram(ps.prog);
  gl.bindVertexArray(host.starVao);
  gl.uniformMatrix4fv(ps.u.uViewProj, false, cam.viewProj);
  gl.uniform1f(ps.u.uDpr, effDpr * (rw / Math.max(1, host.width)));
  gl.uniform1f(ps.u.uTime, timeSec);
  gl.uniform3fv(ps.u.uStarTint, vis.starTintRgb);
  const drawCount = Math.max(2000, Math.round(host.starCount * host.starBudgetScale));
  gl.drawArrays(gl.POINTS, 0, Math.min(host.starCount, drawCount));
}

export function runBloomAndComposite(host, cam, vis, { tacMode = 0.0, timeSec = 0.0 } = {}) {
  const gl = host.gl;
  const rw = host._renderW || host.width;
  const rh = host._renderH || host.height;
  const uvSX = rw / Math.max(1, host.width);
  const uvSY = rh / Math.max(1, host.height);
  if (host.fboSceneMsaa) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, host.fboSceneMsaa.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, host.fboScene.fbo);
    gl.blitFramebuffer(0, 0, rw, rh, 0, 0, rw, rh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  gl.disable(gl.BLEND);
  gl.bindVertexArray(host.emptyVao);
  const bloomEnabled = vis.bloom > 0.02;
  if (bloomEnabled) {
    const pb = host.progs.bright;
    gl.bindFramebuffer(gl.FRAMEBUFFER, host.fboBloomA.fbo);
    gl.viewport(0, 0, host.fboBloomA.w, host.fboBloomA.h);
    gl.useProgram(pb.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, host.fboScene.tex);
    gl.uniform1i(pb.u.uScene, 0);
    if (pb.u.uSceneUvScale !== undefined && pb.u.uSceneUvScale !== null) gl.uniform2f(pb.u.uSceneUvScale, uvSX, uvSY);
    gl.uniform1f(pb.u.uThreshold, 1.12);
    gl.uniform1f(pb.u.uKnee, 0.16);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const pbl = host.progs.blur;
    gl.useProgram(pbl.prog);
    gl.uniform1i(pbl.u.uTex, 0);
    for (const spread of [0.85, 2.0]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, host.fboBloomB.fbo);
      gl.bindTexture(gl.TEXTURE_2D, host.fboBloomA.tex);
      gl.uniform2f(pbl.u.uDir, spread / host.fboBloomA.w, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, host.fboBloomA.fbo);
      gl.bindTexture(gl.TEXTURE_2D, host.fboBloomB.tex);
      gl.uniform2f(pbl.u.uDir, 0, spread / host.fboBloomA.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, host.width, host.height);
  const pc = host.progs.composite;
  gl.useProgram(pc.prog);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, host.fboScene.tex);
  gl.uniform1i(pc.u.uScene, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, host.fboBloomA.tex);
  gl.uniform1i(pc.u.uBloom, 1);
  const zoomScale = Math.max(0.36, Math.min(0.88, cam.dist / 1450));
  gl.uniform1f(pc.u.uBloomGain, bloomEnabled ? vis.bloom * 0.18 * zoomScale : 0.0);
  if (pc.u.uTexelSize !== undefined && pc.u.uTexelSize !== null) {
    gl.uniform2f(pc.u.uTexelSize, 1.0 / Math.max(1, host.width), 1.0 / Math.max(1, host.height));
  }
  if (pc.u.uSceneUvScale !== undefined && pc.u.uSceneUvScale !== null) {
    gl.uniform2f(pc.u.uSceneUvScale, uvSX, uvSY);
  }
  if (pc.u.uTacMode !== undefined && pc.u.uTacMode !== null) gl.uniform1f(pc.u.uTacMode, tacMode);
  if (pc.u.uTime !== undefined && pc.u.uTime !== null) gl.uniform1f(pc.u.uTime, timeSec);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
}
