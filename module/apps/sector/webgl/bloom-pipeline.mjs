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

/** Пересоздаёт HDR FBO сцены (с 4× MSAA) и Bloom с проверкой FRAMEBUFFER_COMPLETE (и откатом RGBA16F -> RGBA8). */
export function allocateBloomFbos(host, pw, ph) {
  const gl = host.gl;
  if (!gl) return false;
  destroyBloomFbos(host);
  const bw = Math.max(32, pw >> 2);
  const bh = Math.max(32, ph >> 2);
  const reqSamples = (host.dprCap ?? 1) <= 0.8 ? 0 : (pw * ph > 2560 * 1440 ? 2 : 4);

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

export function runScenePasses(host, cam, vis, {
  cw, ch, diskScale, aspect, effDpr, timeSec, eraRift, beaconMult, zonesOn, gridOn, isGalactic = false
}) {
  const gl = host.gl;
  const mainTargetFbo = host.fboSceneMsaa ? host.fboSceneMsaa.fbo : host.fboScene.fbo;

  // 1a. Космос и зоны сектора (напрямую в HDR FBO сцены без лишнего промежуточного копирования)
  gl.bindFramebuffer(gl.FRAMEBUFFER, mainTargetFbo);
  gl.viewport(0, 0, host.width, host.height);
  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.depthMask(true);
  gl.clearColor(vis.bgRgb[0], vis.bgRgb[1], vis.bgRgb[2], 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const pg = host.progs.galaxy;
  gl.useProgram(pg.prog);
  gl.bindVertexArray(host.emptyVao);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, host.zoneMaskTex);
  gl.uniform1i(pg.u.uZoneMask, 0);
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
  gl.uniform3f(pg.u.uBeaconPos, host._beaconPos[0], host._beaconPos[1], host._beaconPos[2] * beaconMult);
  gl.uniform3fv(pg.u.uBgColor, vis.bgRgb);
  gl.uniform3fv(pg.u.uCoreColor, vis.coreRgb);
  gl.uniform3fv(pg.u.uArmColor, vis.armRgb);
  gl.uniform3fv(pg.u.uRiftColor, vis.riftRgb);
  gl.uniform1i(pg.u.uZoneCount, host._zoneCount);
  if (host._zoneCount > 0) {
    gl.uniform4fv(pg.u.uZonePosRad, host._zonePosRad);
    gl.uniform4fv(pg.u.uZoneMeta, host._zoneMeta);
    gl.uniform3fv(pg.u.uZoneCol, host._zoneCol);
  }
  gl.uniform1i(pg.u.uLightCount, host._lightCount);
  if (host._lightCount > 0) {
    gl.uniform4fv(pg.u.uLightPos, host._lightPos);
    gl.uniform3fv(pg.u.uLightCol, host._lightCol);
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
  gl.uniform1f(ps.u.uDpr, effDpr);
  gl.uniform1f(ps.u.uTime, timeSec);
  gl.uniform3fv(ps.u.uStarTint, vis.starTintRgb);
  const drawCount = Math.max(2000, Math.round(host.starCount * host.starBudgetScale));
  gl.drawArrays(gl.POINTS, 0, Math.min(host.starCount, drawCount));
}

export function runBloomAndComposite(host, cam, vis, { tacMode = 0.0, timeSec = 0.0 } = {}) {
  const gl = host.gl;
  if (host.fboSceneMsaa) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, host.fboSceneMsaa.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, host.fboScene.fbo);
    gl.blitFramebuffer(0, 0, host.width, host.height, 0, 0, host.width, host.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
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
  if (pc.u.uTacMode !== undefined && pc.u.uTacMode !== null) gl.uniform1f(pc.u.uTacMode, tacMode);
  if (pc.u.uTime !== undefined && pc.u.uTime !== null) gl.uniform1f(pc.u.uTime, timeSec);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
}
