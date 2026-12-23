// module/apps/sector/webway/webgl/webgl-passes.mjs
// Вспомогательные проходы рендерера Уровня 1: локальная атмосфера камеры,
// 3D PBR-пропсы (печати, клетки Илмеа, астролябии, пилоны), мембранные сферы камер и GPU Bloom.

import { webwaySphereRadius, nodeWorldY, nodeWorldScale, zoneWorldY } from "../webway-meshes-gl.mjs";
import {
  webwayGlbUrl, nodeFactionAuraId, FACTION_ATMO_RGB, ZONE_CAM_ATMO_RGB,
  composeModelMat4, composeTiltedMat4, composeBasisMat4
} from "./webgl-assets.mjs";

export function computeCamAtmo(out, cam, W, zones) {
  out[0] = 0.95; out[1] = 0.86; out[2] = 0.62; out[3] = 0.0;
  if (!zones?.length) return;
  const cw = W.width || 2400, ch = W.height || 1500;
  const cx = cam.tx, cz = cam.tz;
  let bestW = 0;
  let rAcc = 0, gAcc = 0, bAcc = 0, aAcc = 0;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    const zx = z.x - cw * 0.5, zz = z.y - ch * 0.5;
    const rx = Math.max(120, z.rx || 200), ry = Math.max(120, z.ry || 160);
    const dx = (cx - zx) / rx, dz = (cz - zz) / ry;
    const d = Math.hypot(dx, dz);
    if (d > 1.85) continue;
    const w = Math.max(0, 1 - d / 1.85);
    const w2 = w * w;
    const rgb = ZONE_CAM_ATMO_RGB[z.kind] || ZONE_CAM_ATMO_RGB.breached;
    rAcc += rgb[0] * w2;
    gAcc += rgb[1] * w2;
    bAcc += rgb[2] * w2;
    aAcc += rgb[3] * w2;
    bestW += w2;
  }
  if (bestW > 0.02) {
    const zoomGain = Math.max(0.25, Math.min(1.0, 1.35 - cam.dist / 2600));
    out[0] = rAcc / bestW;
    out[1] = gAcc / bestW;
    out[2] = bAcc / bestW;
    out[3] = Math.min(0.36, (aAcc / bestW) * zoomGain * Math.min(1.0, bestW));
  }
}

// Общая политика LOD для обеих сцен. Между порогами удерживаем текущий
// уровень, чтобы при покачивании камеры модель не переключалась на каждом кадре.
export function detailedModel(projectedSize, detailed) {
  return projectedSize >= (detailed ? 76 : 96);
}

/** Пока загружается нужный уровень, рисуем уже готовый. Если файл
 * недоступен, подгружаем его парный вариант даже для далёких объектов. */
export function drawWebwayAsset(glb, cam, mat, opts, lodUrl, heroUrl, wantHero, selected = false) {
  if (wantHero && heroUrl && glb.isReady(heroUrl)) return glb.draw(heroUrl, cam.viewProj, mat, opts);
  if (lodUrl && glb.isReady(lodUrl)) {
    if (wantHero && heroUrl && !glb.isFailed(heroUrl)) glb.ensureLoaded(heroUrl, { priority: selected });
    return glb.draw(lodUrl, cam.viewProj, mat, opts);
  }
  if (lodUrl && !glb.isFailed(lodUrl)) {
    glb.ensureLoaded(lodUrl, { priority: true });
  } else if (heroUrl && !glb.isFailed(heroUrl)) {
    glb.ensureLoaded(heroUrl, { priority: selected });
  }
  return Boolean(heroUrl && glb.isReady(heroUrl) && glb.draw(heroUrl, cam.viewProj, mat, opts));
}

/** Скульптурные 3D-формы Blender & Meshy: печати Провидцев, клетки Илмеа, астролябии и пилоны Некронов. */
export function renderSculptedProps(renderer, cam, W, cw, ch, view, timeSec, drawOpts) {
  if (!renderer.glb || renderer.glb.disposed) return;
  const proj = renderer._projScratch;
  const drawProp = (key, mat, atmo, hi = 0.0) => {
    const size = Math.hypot(mat[0], mat[1], mat[2]) * proj.scale;
    drawOpts.fogCol = null;
    drawOpts.atmoCol = atmo;
    drawOpts.highlight = hi * 0.42;
    return drawWebwayAsset(renderer.glb, cam, mat, drawOpts,
      webwayGlbUrl(key, { lod: true }), webwayGlbUrl(key), size >= 68);
  };

  // 1. 3D Рунные Печати Провидцев, физически запирающие Запечатанные коридоры
  for (let i = 0; i < renderer._corridorSeals.length; i++) {
    const s = renderer._corridorSeals[i];
    cam.projectWorld(s.px, s.py, s.pz, proj);
    if (!proj.visible) continue;
    composeBasisMat4(s.px, s.py, s.pz, s.nx, s.ny, s.nz, s.bx, s.by, s.bz, s.tx, s.ty, s.tz, s.scale, renderer._modelMat);
    drawProp("sealWard", renderer._modelMat, renderer._wwAtmoCol, 0.34);
  }

  // 2. 3D Пленённые Тёмные Солнца Илмеа, портальные кольца у Врат и кольца Нексусов
  for (let i = 0; i < view.nodes.length; i++) {
    const n = view.nodes[i];
    if (n._maskedDeadEnd) continue;
    const wx = n.x - cw * 0.5;
    const wz = n.y - ch * 0.5;
    const wy = nodeWorldY(n, W) + Math.sin(timeSec * 1.15 + i * 1.37) * 2.2;
    const sc = nodeWorldScale(n);
    const ownerId = nodeFactionAuraId(n);

    if (n.kind === "webwayGate") {
      cam.projectWorld(wx, wy, wz, proj);
      if (proj.visible) {
        composeTiltedMat4(wx, wy - sc * 0.20, wz, (i * 0.85) + timeSec * 0.06, Math.PI * 0.5, 0.0, sc * 0.93, renderer._modelMat);
        drawProp("tunnelRib", renderer._modelMat, FACTION_ATMO_RGB[5], 0.22);
      }
    }

    if (ownerId === 1) {
      const sx = wx + sc * 1.15, sy = wy + sc * 2.55, sz = wz - sc * 0.55;
      cam.projectWorld(sx, sy, sz, proj);
      if (proj.visible) {
        const sunSc = n.kind === "city" || n.kind === "pocket" ? 28 : 22;
        composeTiltedMat4(sx, sy, sz, timeSec * 0.42 + i, 0.36 + Math.sin(timeSec * 0.6 + i) * 0.18, 0.24, sunSc, renderer._modelMat);
        drawProp("ilmaeaCage", renderer._modelMat, FACTION_ATMO_RGB[1], 0.32);
      }
    }

    if (n.kind === "nexus") {
      cam.projectWorld(wx, wy + sc * 0.8, wz, proj);
      if (proj.visible) {
        composeTiltedMat4(wx, wy + sc * 0.82, wz, timeSec * 0.24 + i, 0.34, 0.18, sc * 2.42, renderer._modelMat);
        drawProp("astrolabeRing", renderer._modelMat, renderer._wwAtmoCol, 0.28);
        composeTiltedMat4(wx, wy + sc * 0.82, wz, -timeSec * 0.19 + i + 1.1, -0.44, 0.36, sc * 2.02, renderer._modelMat);
        drawProp("astrolabeRing", renderer._modelMat, FACTION_ATMO_RGB[5], 0.24);
      }
    }

    if (n.stability === "sealed") {
      cam.projectWorld(wx, wy + sc * 0.4, wz, proj);
      if (proj.visible) {
        composeTiltedMat4(wx, wy + sc * 0.45, wz, timeSec * 0.35 + i, Math.PI * 0.5, 0.0, sc * 1.38, renderer._modelMat);
        drawProp("sealWard", renderer._modelMat, renderer._wwAtmoCol, 0.36);
      }
    }
  }

  // 3. 3D-формы зон: Чёрнокаменные Пилоны Некронов и гигантские 3D-астролябии в Полях Лабиринта
  const zones = view.zones || [];
  for (let zi = 0; zi < zones.length; zi++) {
    const z = zones[zi];
    const wx = z.x - cw * 0.5;
    const wz = z.y - ch * 0.5;
    const wy = zoneWorldY(z, view.nodes, W);
    const rAvg = Math.max(90, ((z.rx || 200) + (z.ry || 160)) * 0.5);

    if (z.kind === "necronNull") {
      const ringR = rAvg * 0.68;
      for (let pi = 0; pi < 3; pi++) {
        const ang = (pi / 3) * Math.PI * 2 + (z.rot || 0) + zi * 0.7;
        const px = wx + Math.cos(ang) * ringR;
        const pz = wz + Math.sin(ang) * ringR;
        const py = wy - 18 + Math.sin(timeSec * 0.9 + pi * 2.1 + zi) * 4.5;
        cam.projectWorld(px, py + 24, pz, proj);
        if (!proj.visible) continue;
        composeModelMat4(px, py, pz, -ang + timeSec * 0.08, 28, renderer._modelMat);
        drawProp("necronPylon", renderer._modelMat, FACTION_ATMO_RGB[3], 0.25);
      }
    } else if (z.kind === "labyrinthField") {
      cam.projectWorld(wx, wy, wz, proj);
      if (proj.visible) {
        const ringSc = Math.min(220, Math.max(95, rAvg * 0.74));
        composeTiltedMat4(wx, wy + 6, wz, timeSec * 0.14 + zi, 0.42, -0.26, ringSc, renderer._modelMat);
        drawProp("astrolabeRing", renderer._modelMat, renderer._wwAtmoCol, 0.22);
      }
    }
  }
}

/** Полупрозрачные 3D-мембранные сферы вокруг Узловых Камер и 3 вложенные сферы эшелонирования Паутины. */
export function renderChamberMembranes(renderer, cam, W, cw, ch, view, timeSec, showStrata = true) {
  if (!renderer._sphereVao || !renderer._sphereCount) return;
  const gl = renderer.gl;
  const chm = renderer.progs.chm;
  const proj = renderer._projScratch;
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(false);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);

  gl.useProgram(chm.prog);
  gl.uniformMatrix4fv(chm.u.uViewProj, false, cam.viewProj);
  gl.uniform3fv(chm.u.uCamEye, cam.eye);
  gl.uniform1f(chm.u.uTime, timeSec);
  gl.bindVertexArray(renderer._sphereVao);

  for (let i = 0; i < view.nodes.length; i++) {
    const n = view.nodes[i];
    if (n._maskedDeadEnd) continue;
    const showChamber = n.kind === "pocket" || n.kind === "nexus" || n.kind === "city" || n.kind === "special";
    if (!showChamber) continue;
    const wx = n.x - cw * 0.5;
    const wz = n.y - ch * 0.5;
    const wy = nodeWorldY(n, W) + Math.sin(timeSec * 1.15 + i * 1.37) * 2.2;
    const sc = nodeWorldScale(n);
    cam.projectWorld(wx, wy + sc * 0.6, wz, proj);
    if (!proj.visible) continue;

    const rad = n.kind === "nexus" ? sc * 2.55 : (n.kind === "pocket" ? sc * 2.45 : sc * 2.25);
    const ownerId = nodeFactionAuraId(n);
    let r = 0.96, g = 0.84, b = 0.48, a = 0.66, style = 0.0;
    if (n.kind === "pocket") { r = 0.78; g = 0.54; b = 1.00; a = 0.88; style = 1.0; }
    else if (ownerId === 1) { r = 0.66; g = 0.24; b = 0.96; a = 0.80; style = 2.0; }
    else if (ownerId === 2 || n.stability === "breached") { r = 0.96; g = 0.22; b = 0.44; a = 0.78; style = 2.0; }
    else if (ownerId === 3) { r = 0.18; g = 0.94; b = 0.56; a = 0.76; style = 3.0; }
    else if (ownerId === 4) { r = 0.72; g = 0.94; b = 1.00; a = 0.78; style = 1.0; }
    else if (n.kind === "nexus") { r = 1.00; g = 0.90; b = 0.56; a = 0.68; style = 0.0; }

    gl.uniform3f(chm.u.uTranslate, wx, wy + sc * 0.75, wz);
    gl.uniform1f(chm.u.uScale, rad);
    gl.uniform4f(chm.u.uColor, r, g, b, a);
    gl.uniform1f(chm.u.uStyle, style);
    gl.drawElements(gl.TRIANGLES, renderer._sphereCount, gl.UNSIGNED_SHORT, 0);
  }

  if (showStrata) {
    gl.disable(gl.CULL_FACE);
    const sphR = webwaySphereRadius(W);
    gl.uniform3f(chm.u.uTranslate, 0.0, 0.0, 0.0);
    gl.uniform1f(chm.u.uStyle, 4.0);
    gl.uniform1f(chm.u.uScale, sphR * 0.36);
    gl.uniform4f(chm.u.uColor, 0.76, 0.62, 1.00, 0.063);
    gl.drawElements(gl.TRIANGLES, renderer._sphereCount, gl.UNSIGNED_SHORT, 0);
    gl.uniform1f(chm.u.uScale, sphR * 0.68);
    gl.uniform4f(chm.u.uColor, 0.34, 0.78, 0.98, 0.094);
    gl.drawElements(gl.TRIANGLES, renderer._sphereCount, gl.UNSIGNED_SHORT, 0);
    gl.uniform1f(chm.u.uScale, sphR * 1.00);
    gl.uniform4f(chm.u.uColor, 0.59, 0.79, 1.00, 0.145);
    gl.drawElements(gl.TRIANGLES, renderer._sphereCount, gl.UNSIGNED_SHORT, 0);
  } else {
    gl.disable(gl.CULL_FACE);
  }
}

// antialias контекста действует только на штатный буфер. При постобработке
// сглаживаем геометрию в отдельной цели и разрешаем её до выборки sampler2D.
function releaseMsaa(gl, target) {
  if (!target) return;
  gl.deleteFramebuffer(target.fbo);
  gl.deleteRenderbuffer(target.color);
  gl.deleteRenderbuffer(target.depth);
}

function createMsaa(gl, pw, ph) {
  // При высоком DPR или большом холсте приоритет отдаём нативному разрешению.
  if (pw * ph > 1800000 || globalThis.devicePixelRatio >= 1.75) return null;
  const colors = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA8, gl.SAMPLES);
  const depths = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES);
  const samples = colors?.find(n => n > 1 && n <= 4 && depths?.includes(n));
  if (!samples) return null;
  const target = { fbo: gl.createFramebuffer(), color: gl.createRenderbuffer(), depth: gl.createRenderbuffer() };
  if (target.fbo && target.color && target.depth) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    for (const [buffer, format, slot] of [
      [target.color, gl.RGBA8, gl.COLOR_ATTACHMENT0],
      [target.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]
    ]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, pw, ph);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, buffer);
    }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    if (ok) return target;
  }
  releaseMsaa(gl, target);
  return null;
}

export function disposeBloomFbos(renderer, gl) {
  if (!gl) return;
  releaseMsaa(gl, renderer._msaa);
  renderer._msaa = null;
  if (renderer._sceneFbo) gl.deleteFramebuffer(renderer._sceneFbo);
  if (renderer._sceneTex) gl.deleteTexture(renderer._sceneTex);
  if (renderer._sceneDepth) gl.deleteRenderbuffer(renderer._sceneDepth);
  if (renderer._sceneDepthTex) gl.deleteTexture(renderer._sceneDepthTex);
  renderer._sceneDepthTex = null;
  if (renderer._bloomFboA) gl.deleteFramebuffer(renderer._bloomFboA);
  if (renderer._bloomTexA) gl.deleteTexture(renderer._bloomTexA);
  if (renderer._bloomFboB) gl.deleteFramebuffer(renderer._bloomFboB);
  if (renderer._bloomTexB) gl.deleteTexture(renderer._bloomTexB);
  renderer._sceneFbo = renderer._sceneTex = renderer._sceneDepth = null;
  renderer._bloomFboA = renderer._bloomTexA = renderer._bloomFboB = renderer._bloomTexB = null;
  renderer._bloomOk = false;
  renderer._bloomW = renderer._bloomH = 0;
}

export function ensureBloomFbos(renderer, gl, pw, ph) {
  const sampleDepth = !!renderer._weather;
  if (renderer._bloomOk && renderer._bloomW === pw && renderer._bloomH === ph &&
      sampleDepth === !!renderer._sceneDepthTex) return true;
  disposeBloomFbos(renderer, gl);
  const makeTex = (w, h) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const bw = Math.max(64, pw >> 2), bh = Math.max(64, ph >> 2);
  renderer._sceneTex = makeTex(pw, ph);
  renderer._sceneFbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, renderer._sceneFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderer._sceneTex, 0);
  if (sampleDepth) {
    // Match the MSAA depth format exactly. Reuse this attachment for the
    // district's contact shadows and mist in the final colour pass.
    renderer._sceneDepthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, renderer._sceneDepthTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, pw, ph);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, renderer._sceneDepthTex, 0);
  } else {
    renderer._sceneDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, renderer._sceneDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, pw, ph);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, renderer._sceneDepth);
  }
  const okScene = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

  renderer._bloomTexA = makeTex(bw, bh);
  renderer._bloomFboA = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, renderer._bloomFboA);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderer._bloomTexA, 0);
  const okA = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

  renderer._bloomTexB = makeTex(bw, bh);
  renderer._bloomFboB = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, renderer._bloomFboB);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, renderer._bloomTexB, 0);
  const okB = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindRenderbuffer(gl.RENDERBUFFER, null);

  if (okScene && okA && okB) {
    renderer._msaa = createMsaa(gl, pw, ph);
    renderer._bloomOk = true;
    renderer._bloomW = pw;
    renderer._bloomH = ph;
    return true;
  }
  disposeBloomFbos(renderer, gl);
  return false;
}

export function runBloomComposite(renderer, gl, pw, ph, strength = 0.36) {
  if (renderer._msaa) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, renderer._msaa.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, renderer._sceneFbo);
    const mask = gl.COLOR_BUFFER_BIT | (renderer._sceneDepthTex ? gl.DEPTH_BUFFER_BIT : 0);
    gl.blitFramebuffer(0, 0, pw, ph, 0, 0, pw, ph, mask, gl.NEAREST);
  }
  const bw = Math.max(64, pw >> 2), bh = Math.max(64, ph >> 2);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(renderer.emptyVao);

  gl.bindFramebuffer(gl.FRAMEBUFFER, renderer._bloomFboA);
  gl.viewport(0, 0, bw, bh);
  gl.useProgram(renderer.progs.bEx.prog);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, renderer._sceneTex);
  gl.uniform1i(renderer.progs.bEx.u.uSceneTex, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.useProgram(renderer.progs.bBl.prog);
  gl.uniform1i(renderer.progs.bBl.u.uTex, 0);
  for (let pass = 0; pass < 2; pass++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, renderer._bloomFboB);
    gl.bindTexture(gl.TEXTURE_2D, renderer._bloomTexA);
    gl.uniform2f(renderer.progs.bBl.u.uDir, (1.2 + pass * 0.8) / bw, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, renderer._bloomFboA);
    gl.bindTexture(gl.TEXTURE_2D, renderer._bloomTexB);
    gl.uniform2f(renderer.progs.bBl.u.uDir, 0.0, (1.2 + pass * 0.8) / bh);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, pw, ph);
  gl.useProgram(renderer.progs.bCm.prog);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, renderer._sceneTex);
  gl.uniform1i(renderer.progs.bCm.u.uSceneTex, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, renderer._bloomTexA);
  gl.uniform1i(renderer.progs.bCm.u.uBloomTex, 1);
  gl.uniform1f(renderer.progs.bCm.u.uStrength, strength);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // Текстура сцены снова станет целью записи на следующем кадре. Даже у
  // материала без карты активен sampler2D, поэтому убираем обе привязки.
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, null);
}
