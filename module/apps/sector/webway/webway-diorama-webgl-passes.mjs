// module/apps/sector/webway/webway-diorama-webgl-passes.mjs
// Каталог GLB-монументов и проходы кадра WebGL2-рендерера диорамы (небо, архитектура, эффекты, частицы, молнии, bloom).

import { bindSolarField, solarTint } from "./diorama/commorragh-ilmaea.mjs";
import { workshopMatrix } from "./workshop/viewport.mjs";
import { bindDistrictGrade } from "./diorama/workshop-grade.mjs";
import { drawCityEffects, leanRuin } from "./diorama/commorragh-conflict.mjs";
import { runBloomComposite, drawWebwayAsset, detailedModel } from "./webgl/webgl-passes.mjs";
import { mulMat4, composeNodeMat4, composeSpinMat4 } from "./diorama/diorama-camera.mjs";

const _dioRoute = p => globalThis.foundry?.utils?.getRoute?.(p) ?? `/${String(p || "").replace(/^\/+/, "")}`;

/** 11 чётких 2K PBR-монументов Комморрага + 6 существующих Meshy 7.1 GLB Паутины (100% локаций без примитивных кубов!). */
export const COMMORRAGH_GLB_FILES = Object.freeze({
  blackHeart:     "commorragh-black-heart.glb",
  crucibael:      "commorragh-crucibael.glb",
  khainesGate:    "commorragh-khaines-gate.glb",
  covenSpire:     "commorragh-coven-spire.glb",
  starport:       "commorragh-starport.glb",
  shrine:         "commorragh-shrine.glb",
  secMaegra:      "commorragh-sec-maegra.glb",
  sprawls:        "commorragh-sprawls.glb",
  slavePromenade: "commorragh-slave-promenade.glb",
  bonePits:       "commorragh-bone-pits.glb",
  skyTrack:       "commorragh-sky-track.glb"
});

export const ARCHETYPE_GLB_MAP = Object.freeze({
  black_heart_citadel:  { file: "commorragh-black-heart.glb",     scale: 12.6, yOff: -1.6 },
  kabal_spire:          { file: "webway-drukhari-spire.glb",      scale: 8.8,  yOff: -1.0 },
  inverted_spire:       { file: "webway-drukhari-spire.glb",      scale: 8.6,  yOff: -0.9 },
  archon_bastion:       { file: "commorragh-shrine.glb",          scale: 7.8,  yOff: -0.4 },
  foundations_monument: { file: "commorragh-shrine.glb",          scale: 7.6,  yOff: -0.4 },
  grand_crucibael:      { file: "commorragh-crucibael.glb",       scale: 8.8,  yOff: -0.4 },
  spire_pit_arena:      { file: "commorragh-crucibael.glb",       scale: 6.8,  yOff: -0.4 },
  skyboard_coliseum:    { file: "commorragh-sky-track.glb",       scale: 8.8,  yOff: -0.4 },
  coven_glass_spire:    { file: "commorragh-coven-spire.glb",     scale: 9.0,  yOff: -0.5 },
  anatomical_opera:     { file: "commorragh-coven-spire.glb",     scale: 8.2,  yOff: -0.5 },
  flesh_tower:          { file: "webway-daemon-bastion.glb",      scale: 7.6,  yOff: -0.8 },
  bone_pits:            { file: "commorragh-bone-pits.glb",       scale: 8.6,  yOff: -0.9 },
  webway_gate:          { file: "webway-gate.glb",                scale: 8.4,  yOff: -0.5 },
  khaines_gate:         { file: "commorragh-khaines-gate.glb",    scale: 10.6, yOff: -0.3 },
  obsidian_starport:    { file: "commorragh-starport.glb",        scale: 9.2,  yOff: -1.4 },
  vertinex_hangar:      { file: "commorragh-starport.glb",        scale: 8.2,  yOff: -1.1 },
  iconoclast_mound:     { file: "commorragh-sprawls.glb",         scale: 8.4,  yOff: -0.9 },
  incubus_shrine:       { file: "commorragh-shrine.glb",          scale: 7.6,  yOff: -0.4 },
  scourge_aerie:        { file: "webway-drukhari-spire.glb",      scale: 7.4,  yOff: -0.8 },
  null_city_enclave:    { file: "commorragh-sec-maegra.glb",      scale: 9.4,  yOff: -1.1 },
  sprawls_ruin:         { file: "commorragh-sprawls.glb",         scale: 8.2,  yOff: -0.9 },
  slave_promenade:      { file: "commorragh-slave-promenade.glb", scale: 8.6,  yOff: -0.8 },
  subrealm_island:      { file: "webway-chasm-island.glb",        scale: 8.2,  yOff: -1.0 },
  dysjunction_chasm:    { file: "webway-daemon-bastion.glb",      scale: 7.4,  yOff: -0.7 }
});

export function dioramaGlbUrl(file, { lod = false } = {}) {
  if (!file) return "";
  return _dioRoute(`systems/warhammer-dbc/assets/sector/models/webway/${lod ? "lod/" : ""}${file}`);
}

export function initAmbientParticles() {
  let s = 266791;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const pal = [[0.56, 0.26, 0.10], [0.24, 0.29, 0.32], [0.69, 0.36, 0.13], [0.29, 0.21, 0.16]];
  const dustData = [];
  for (let i = 0; i < 520; i++) {
    const c = pal[Math.floor(rnd() * pal.length)];
    dustData.push({ x: (rnd() - 0.5) * 140, y: (rnd() - 0.5) * 105, z: (rnd() - 0.5) * 140, col: c, sz: 2.0 + rnd() * 2.4 });
  }
  const trafficData = [];
  for (let i = 0; i < 110; i++) {
    const c = pal[Math.floor(rnd() * pal.length)];
    trafficData.push({
      radius: 14 + rnd() * 44, yBase: -22 + rnd() * 48, yAmp: 1.5 + rnd() * 5,
      speed: 0.14 + rnd() * 0.28, phase: rnd() * Math.PI * 2, dir: rnd() > 0.5 ? 1 : -1, col: c
    });
  }
  return { dustData, trafficData };
}

export function regenerateBolts(boltCoords) {
  let idx = 0;
  for (let b = 0; b < 5; b++) {
    const sx = (Math.random() - 0.5) * 26, sz = -34 + (Math.random() - 0.5) * 18;
    const ex = (Math.random() - 0.5) * 48, ez = (Math.random() - 0.5) * 48;
    for (let j = 0; j < 14; j++) {
      const t = j / 13, jAmp = (j === 0 || j === 13) ? 0 : 4.2;
      boltCoords[idx++] = sx + (ex - sx) * t + (Math.random() - 0.5) * jAmp;
      boltCoords[idx++] = -38 + 70 * t;
      boltCoords[idx++] = sz + (ez - sz) * t + (Math.random() - 0.5) * jAmp;
    }
  }
}

/** Проход 1: сумеречный купол неба и фоновая панорама. */
export function renderSkyPass(r, gl, cam, { cssW, cssH, pw, ph, timeSec, dysj, moodId, map, target }) {
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  const sky = r.progs.sky;
  gl.useProgram(sky.prog);
  gl.uniform3fv(sky.u.uCamFwd, cam.forward);
  gl.uniform3fv(sky.u.uCamRight, cam.right);
  gl.uniform3fv(sky.u.uCamUp, cam.up);
  gl.uniform1f(sky.u.uAspect, cssW / Math.max(1, cssH));
  gl.uniform1f(sky.u.uTanHalfY, cam.tanHalfY);
  gl.uniform1f(sky.u.uTime, timeSec);
  gl.uniform1f(sky.u.uDysjunction, dysj);
  gl.uniform1f(sky.u.uMood, moodId);
  gl.uniform1f(sky.u.uCity, r._city ? r._lighting.count ? 1 : 2 : 0);
  const skyKind = map ? cam.plan ? 1 : Math.max(0, ["city", "void", "mist", "blood"].indexOf(map.sky)) : 0;
  const aerial = map?.expansive && map.base==="void";
  // A fog bank belongs in front of the skyline. Keep the empty void and
  // orthographic plan flat, and leave the ground-based presets untouched.
  const skyMode = aerial && skyKind>=2 ? 0 : skyKind;
  gl.uniform1f(sky.u.uWorkshopSky, skyMode);
  gl.uniform4f(sky.u.uAbyss, aerial?Math.max(1,skyKind):0, r._weather?.air?.[3]??0,
    (aerial || !map) && (map || r.data)?.hasTraffic ? 1:0,
    aerial ? Math.min(1,Math.max(0,-cam.ty/Math.max(1,map.width*.16))) : 0);
  gl.uniform1f(sky.u.uSunAngle, r._weather?.angle || 0);
  gl.uniform4fv(sky.u.uDaylight, r._weather?.sun || [1, .51, .22, -1]);
  if (r._city && !skyMode && !r._lighting.count) {
    r._solarNoise = bindSolarField(gl, sky.u.uSunNoise, r._solarNoise);
  } else gl.uniform1i(sky.u.uSunNoise, 9);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, r._panorama || r._skyStub);
  gl.uniform1i(sky.u.uPanorama, 0);
  gl.bindVertexArray(r.emptyVao);
  const cached = map && !skyMode && r._stage.backdrop(r, cam, timeSec, dysj, target, pw, ph);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return { skyMode, cached };
}

/** Проход 2: архитектура — кварталы, река Кхайдес, связи, 2K PBR GLB монументы и процедурные узлы. */
export function renderArchitecturePass(r, gl, cam, state, {
  cssW, cssH, timeSec, dysj, map, w, selected, hot, selId, visStrata, detailScale, skyMode, cached
}) {
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const arch = r.progs.arch;
  if (r._city && !skyMode && !cached) r._districts.draw(cam, timeSec, r._lighting.sun, dysj, map, r._weather);
  gl.useProgram(arch.prog);
  r._lighting?.bind(arch.prog, r._city && r._panorama, map, cam);
  gl.uniformMatrix4fv(arch.u.uViewProj, false, cam.viewProj);
  gl.uniform3fv(arch.u.uCamEye, cam.eye);
  gl.uniform1f(arch.u.uTime, timeSec);
  gl.uniform1f(arch.u.uDysjunction, dysj);
  gl.uniform1f(arch.u.uCity, r._city ? 1 : 0);

  gl.uniform1f(arch.u.uHighlight, 0.0);
  if (map) r._stage.surface(r, cam, w);
  gl.uniformMatrix4fv(arch.u.uModel, false, r._identMat);
  if (r.data.hasRiver && r._riverGpu && (!visStrata || visStrata.has("low"))) {
    gl.bindVertexArray(r._riverGpu.vao);
    gl.drawElements(gl.TRIANGLES, r._riverGpu.count, gl.UNSIGNED_INT, 0);
  }

  for (const le of r._linkEntries) {
    if (visStrata && (!visStrata.has(le.fromStratum) || !visStrata.has(le.toStratum))) continue;
    if (!le.gpu || le.link.hidden || le.link.gmOnly) continue;
    const isRel = Boolean(selId && (le.link.fromId === selId || le.link.toId === selId));
    const linkHi = le.link.closed ? -0.87 : state.path?.edges?.includes(le.link.id) ? 1 :
      selId ? (isRel ? 0.45 : -0.64) : -0.22;
    gl.depthMask(isRel || (r._works && !le.link.closed));
    gl.uniform1f(arch.u.uHighlight, linkHi);
    gl.bindVertexArray(le.gpu.vao);
    gl.drawElements(gl.TRIANGLES, le.gpu.count, gl.UNSIGNED_INT, 0);
  }
  gl.depthMask(true);
  gl.uniform1f(arch.u.uHighlight, 0.0);

  if (!map && r._city && r.data.hasTraffic) r._flights?.draw(gl, arch.u.uModel);

  // 2a. 2K PBR GLB монументы
  const glbDrawnSet = r._glbDrawnSet;
  glbDrawnSet.clear();
  const prTmp = r._projScratch;
  if (r.glb && !r.glb.disposed) {
    if (r._city) {
      r._glbStarCol[0] = 0.85; r._glbStarCol[1] = 0.94; r._glbStarCol[2] = 1.06;
    } else if (r.data.skyMood === "aeldari") {
      r._glbStarCol[0] = 1.24; r._glbStarCol[1] = 1.10; r._glbStarCol[2] = 0.84;
    } else if (r.data.skyMood === "necron") {
      r._glbStarCol[0] = 0.78; r._glbStarCol[1] = 1.22; r._glbStarCol[2] = 0.90;
    } else {
      r._glbStarCol[0] = 1.25; r._glbStarCol[1] = 0.82; r._glbStarCol[2] = 0.58;
    }
    const opts = r._glbDrawOpts;
    opts.camEye = cam.eye;
    opts.time = timeSec;
    r.glb.beginBatch(cam.viewProj, cam.eye, timeSec);
    r._lighting?.bind(r.glb.prog, r._city && r._panorama, map, cam);
    for (let ni = 0; ni < r._nodeEntries.length; ni++) {
      const ne = r._nodeEntries[ni];
      if (!ne.glbSpec) continue;
      if (visStrata && !visStrata.has(ne.node.stratum)) continue;
      ne.waiting = r._city;
      const n = ne.node;
      const distToCam = Math.hypot(cam.eye[0] - n.x, cam.eye[1] - n.y, cam.eye[2] - n.z);
      if (distToCam > 24) {
        cam.projectWorld(n.x, n.y + (n.inverted ? -3 : 4), n.z, prTmp);
        if (prTmp.depth <= -18 || prTmp.x < -260 || prTmp.x > cssW + 260 || prTmp.y < -260 || prTmp.y > cssH + 260) continue;
      }
      const sc = (n.scale || 1) * ne.glbSpec.scale;
      const diameter = distToCam <= 24 ? Infinity : sc * prTmp.scale * (map ? Math.max(n.scaleX || 1, n.scaleY || 1, n.scaleZ || 1) : 1);
      const wantHero = n.id === selId || (detailScale > 0 && detailedModel(diameter * detailScale, ne.detailed));
      ne.detailed = wantHero;
      const lodUrl = ne.glbSpec.lodFile ? dioramaGlbUrl(ne.glbSpec.lodFile)
        : dioramaGlbUrl(ne.glbSpec.file, { lod: true });
      const heroUrl = dioramaGlbUrl(ne.glbSpec.file, { lod: false });
      const inv = Boolean(n.inverted);
      const rotY = (n.rotationY || 0) + (ne.glbSpec.spin ? timeSec * ne.glbSpec.spin : 0);
      const yPos = n.y + (inv ? -ne.glbSpec.yOff : ne.glbSpec.yOff) * (n.scale || 1);
      if (map) workshopMatrix(n, r._matScratch, ne.glbSpec);
      else composeNodeMat4(n.x, yPos, n.z, rotY, sc, inv, r._matScratch);
      if (r._city && n.damage) leanRuin(r._matScratch, n);
      const fogDepth = Math.max(0, distToCam - (r._city ? .56 : .7) * cam.dist);
      const density = r._city ? Math.min(.009, .95 / Math.max(1, cam.dist)) : .0065;
      const depthFog = Math.min(0.55, 1 - Math.exp(-Math.pow(fogDepth * density, 2)));
      const fogAmt = r._city && !cam.plan
        ? n.id === selId ? depthFog * .28 : Math.min(.60, depthFog + Math.max(0, distToCam - cam.dist - 9) * .004)
        : depthFog;
      r._glbFogCol[0] = (r._city ? .115 : .078) + dysj * 0.08;
      r._glbFogCol[1] = r._city ? .142 : .09;
      r._glbFogCol[2] = r._city ? .174 : .104;
      r._glbFogCol[3] = map ? cam.plan ? 0 : (map.fog ?? .35) * fogAmt : fogAmt;
      if (map) r._lighting.coat(r.glb.prog, n, selected.has(n.id) ? 1 : hot === n.id ? .45 : 0);
      opts.atmoCol = r._city ? r._glbSteel : ne.facRgb;
      opts.fogCol = r._glbFogCol;
      opts.highlight = n.id === selId ? 0.18 : state.path?.ids?.includes(n.id) ? 0.08 : (dysj * 0.1);

      const ok = drawWebwayAsset(r.glb, cam, r._matScratch, opts,
        lodUrl, heroUrl, wantHero, n.id === selId);
      if (ok) glbDrawnSet.add(n.id);
      // Запоминаем загруженный меш для следующего теневого прохода.
      // Уровень детализации и трансформации совпадают с видимой моделью.
      if (r._city && ok) {
        if (map && (!ne.shadowMat || r._matScratch.some((v, i) => ne.shadowMat[i] !== v))) r._refreshShadows = true;
        ne.shadowMat ??= new Float32Array(16);
        ne.shadowMat.set(r._matScratch);
        const url = (wantHero && r.glb.isReady(heroUrl)) || !r.glb.isReady(lodUrl) ? heroUrl : lodUrl;
        if (map && ne.shadowUrl !== url) r._refreshShadows = true;
        ne.shadowUrl = url;
      }
      // Во время загрузки не подменяем здание неоновым маркером Паутины.
      // Резервный силуэт нужен лишь после отказа обеих версий модели.
      if (ok || (r._city && r.glb.isFailed(lodUrl) && r.glb.isFailed(heroUrl))) ne.waiting = false;
    }
    r.glb.endBatch();
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(arch.prog);
    gl.uniformMatrix4fv(arch.u.uViewProj, false, cam.viewProj);
    gl.uniform3fv(arch.u.uCamEye, cam.eye);
    gl.uniform1f(arch.u.uTime, timeSec);
    gl.uniform1f(arch.u.uDysjunction, dysj);
  }

  // 2b. Все видимые процедурные узлы (только для архетипов без GLB)
  if (r._kitBatch) {
    gl.uniform1f(arch.u.uHighlight, 0);
    r._kitBatch.draw(arch.u.uKitPass, "buildings");
    r._kitBatch.occlusion.measure(r, cam, r._kitBatch, selected, hot);
    if (r.data.hasTraffic) r._flights?.draw(gl, arch.u.uModel);
    r._kitBatch.draw(arch.u.uKitPass, "objects");
  }
  for (let ni = 0; ni < r._nodeEntries.length; ni++) {
    const ne = r._nodeEntries[ni];
    if (map && ne.node.kitId) continue;
    if (visStrata && !visStrata.has(ne.node.stratum)) continue;
    const glbRendered = glbDrawnSet.has(ne.node.id);
    if (ne.waiting) continue;
    if (glbRendered && ne.node.archetype !== "ilmaea_sun") continue;
    if (map) r._lighting.coat(arch.prog, ne.node, selected.has(ne.node.id) ? 1 : hot === ne.node.id ? .45 : 0);
    // The corona already illuminates the cage. A full gold tint clips its metalwork.
    const hi = !map && ne.node.id === selId ? (ne.node.archetype === "ilmaea_sun" ? .19 : 1) : 0;
    gl.uniform1f(arch.u.uHighlight, hi);
    if (ne.staticGpu && !glbRendered) {
      gl.uniformMatrix4fv(arch.u.uModel, false, ne.modelMat);
      gl.bindVertexArray(ne.staticGpu.vao);
      gl.drawElements(gl.TRIANGLES, ne.staticGpu.count, gl.UNSIGNED_INT, 0);
    }
    if (!glbRendered && ne.node.archetype !== "aelindrach_rift") {
      for (let si = 0; si < ne.spinGpus.length; si++) {
        const sp = ne.spinGpus[si];
        const bob = sp.bobAmp ? Math.sin(timeSec * 1.8 + ni * 1.3 + si * 1.7) * sp.bobAmp : 0;
        composeSpinMat4(ne.modelMat, sp.pivot, timeSec * sp.speed + si * 0.9, bob, r._spinScratch);
        gl.uniformMatrix4fv(arch.u.uModel, false, r._spinScratch);
        gl.bindVertexArray(sp.gpu.vao);
        gl.drawElements(gl.TRIANGLES, sp.gpu.count, gl.UNSIGNED_INT, 0);
      }
    }
  }

  if (map) r._stage.ghost(r, cam, w, timeSec, dioramaGlbUrl);
}

/** Проходы 3–6: шейдерные спецэффекты, кольца, частицы, молнии Дисъюнкции, эффекты города и GPU Bloom. */
export function renderEffectsAndParticlesPass(r, gl, cam, state, {
  pw, ph, timeSec, dysj, map, selId, showTerr, visStrata, quality, dpr, useBloom
}) {
  const glbDrawnSet = r._glbDrawnSet;
  // ── 3. Все 5 кастомных шейдерных спецэффектов + кольца фракций и выделения ──
  const fx = r.progs.fx;
  gl.useProgram(fx.prog);
  gl.uniformMatrix4fv(fx.u.uViewProj, false, cam.viewProj);
  gl.uniform3fv(fx.u.uCamEye, cam.eye);
  gl.uniform1f(fx.u.uTime, timeSec);
  gl.uniform1f(fx.u.uCity, r._city ? 1 : 0);
  gl.uniform4fv(fx.u.uSection, r._weather?.cut || [0, 0, 0, 0]);

  const drawFxUnit = (mesh, mat, kind, rgb, dysjVal) => {
    gl.uniformMatrix4fv(fx.u.uModel, false, mat);
    gl.uniform3fv(fx.u.uTint, rgb);
    gl.uniform1f(fx.u.uKind, kind);
    gl.uniform1f(fx.u.uDysjunction, dysjVal);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  };

  const locM = r._localFxMat;
  const ringM = r._ringMat;
  ringM.fill(0);
  ringM[15] = 1;

  let solarBound = r._city && r._lighting.count > 0;
  if (solarBound) r._solarNoise = bindSolarField(gl, fx.u.uSunNoise, r._solarNoise);
  for (const ne of r._nodeEntries) {
    if (visStrata && !visStrata.has(ne.node.stratum)) continue;
    if (ne.waiting) continue;
    for (const ef of ne.effects) {
      if (ef.kind === "ilmaea_sun" && glbDrawnSet.has(ne.node.id)) continue;
      const scX = ef.radius, scY = ef.radius * (ef.scaleY || 1), scZ = ef.radius;
      const rx = ef.rotX || 0;
      const c = Math.cos(rx), s = Math.sin(rx);
      locM[0] = scX; locM[1] = 0; locM[2] = 0; locM[3] = 0;
      locM[4] = 0; locM[5] = scY * c; locM[6] = scY * s; locM[7] = 0;
      locM[8] = 0; locM[9] = -scZ * s; locM[10] = scZ * c; locM[11] = 0;
      locM[12] = ef.pos[0]; locM[13] = ef.pos[1]; locM[14] = ef.pos[2]; locM[15] = 1;
      mulMat4(ne.modelMat, locM, r._fxScratch);
      if (ef.kind === "ilmaea_sun" || ef.kind === "aelindrach_void") {
        gl.depthMask(true);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        if (ef.kind === "ilmaea_sun") {
          if (!solarBound) {
            r._solarNoise = bindSolarField(gl, fx.u.uSunNoise, r._solarNoise);
            solarBound = true;
          }
          drawFxUnit(r._solarSphere, r._fxScratch, 0, r._lighting?.sunTint(ne.node.id) ?? solarTint(ne.node.id), dysj);
        } else drawFxUnit(r._fxSphere, r._fxScratch, 3, ef.col, dysj);
      } else {
        gl.depthMask(false);
        gl.blendFunc(gl.SRC_ALPHA, ef.kind === "webway_portal" ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
        const kId = ef.kind === "webway_portal" ? 1.0 : (ef.kind === "khaines_seal" ? 2.0 : 4.0);
        drawFxUnit(r._fxQuad, r._fxScratch, kId, ef.col, dysj);
      }
    }

    const n = ne.node;
    const sc = n.scale || 1;
    if (!map && (showTerr || n.id === selId)) {
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      if (showTerr) {
        const tr = ne.meta.footprint * 1.48 * sc;
        ringM[0] = tr; ringM[6] = -tr; ringM[9] = tr;
        ringM[12] = n.x; ringM[13] = n.y + 0.14; ringM[14] = n.z;
        drawFxUnit(r._fxQuad, ringM, 5.0, ne.facRgb, 0.0);
      }
      if (n.id === selId) {
        const pulse = r._city ? 1 : 1 + Math.sin(timeSec * 4.2) * 0.06;
        const sr = ne.meta.footprint * 1.24 * sc * pulse;
        ringM[0] = sr; ringM[6] = -sr; ringM[9] = sr;
        ringM[12] = n.x; ringM[13] = n.y + 0.28; ringM[14] = n.z;
        drawFxUnit(r._fxQuad, ringM, 5.0, r._selRingCol, 1.0);
      }
    }
  }

  if (map && !cam.plan) {
    // Reuse the siege volume shader only for visible, close braziers.
    // World aligned ellipsoids allow the raymarch to intersect the bowl.
    const m = r._fxScratch, tint = locM.subarray(0, 3);
    let drawn = 0;
    for (const { node: n, modelMat } of r._nodeEntries) {
      if (n.unlit || !n.kitId?.startsWith("brazier")) continue;
      const k = n.scale || 1, rad = k * Math.max(n.scaleX || 1, n.scaleZ || 1), h = k * (n.scaleY || 1);
      const x = n.x + .88 * modelMat[4], y = n.y + .88 * modelMat[5], z = n.z + .88 * modelMat[6];
      const p = cam.projectWorld(x, y + h * .12, z, r._projScratch);
      if (!p.visible || p.scale * rad < (quality === 2 ? 6 : quality === 1 ? 10 : 17)) continue;
      if (!drawn) {
        gl.depthMask(false);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        m.fill(0); m[15] = 1;
      }
      m[0] = m[10] = rad * .94; m[5] = h * 1.42;
      m[12] = x; m[13] = y + m[5] * .79; m[14] = z;
      tint[0] = Math.sin(n.x * 7.75 + n.z * 4.18); tint[1] = .9;
      tint[2] = n.kitId === "brazier-4" ? 1 : 0;
      drawFxUnit(r._fxSphere, m, 6, tint, 0);
      if (++drawn === (quality === 2 ? 32 : quality === 1 ? 20 : 8)) break;
    }
    if (drawn) gl.depthMask(true);
  }
  if (r._city && quality) r._lighting.scatter(cam, r.emptyVao, timeSec, r._solarNoise);

  // ── 4. 520 пылинок + 110 летящих рейдеров + бегущие импульсы ──
  const ptBuf = r._ptBuf;
  let ptPtr = 0;
  const ptMax = r._ptCapFloats - 7;
  const rotD = timeSec * 0.012, cd = Math.cos(rotD), sd = Math.sin(rotD);
  const dustCount = map ? 0 : r._dustData.length;
  for (let i = 0; i < dustCount && ptPtr <= ptMax; i++) {
    const d = r._dustData[i];
    ptBuf[ptPtr++] = d.x * cd - d.z * sd;
    ptBuf[ptPtr++] = d.y;
    ptBuf[ptPtr++] = d.x * sd + d.z * cd;
    ptBuf[ptPtr++] = d.col[0]; ptBuf[ptPtr++] = d.col[1]; ptBuf[ptPtr++] = d.col[2];
    ptBuf[ptPtr++] = d.sz * 0.65;
  }
  if (r.data.hasTraffic && !r._city) {
    for (let i = 0; i < r._trafficData.length && ptPtr <= ptMax; i++) {
      const td = r._trafficData[i];
      const a = td.phase + timeSec * td.speed * td.dir;
      ptBuf[ptPtr++] = Math.cos(a) * td.radius;
      ptBuf[ptPtr++] = td.yBase + Math.sin(a * 2) * td.yAmp;
      ptBuf[ptPtr++] = Math.sin(a) * td.radius;
      ptBuf[ptPtr++] = td.col[0]; ptBuf[ptPtr++] = td.col[1]; ptBuf[ptPtr++] = td.col[2];
      ptBuf[ptPtr++] = 4.2;
    }
  }
  for (let li = 0; li < r._linkEntries.length && ptPtr <= ptMax; li++) {
    const le = r._linkEntries[li];
    if (!le.pulseCount) continue;
    if (visStrata && (!visStrata.has(le.fromStratum) || !visStrata.has(le.toStratum))) continue;
    if (selId && le.link.fromId !== selId && le.link.toId !== selId) continue;
    const pSize = selId ? 4.4 : 3.2;
    const ca = le.ctrl.a, cm = le.ctrl.m, cb = le.ctrl.b;
    for (let i = 0; i < le.pulseCount && ptPtr <= ptMax; i++) {
      const t = (timeSec * le.pulseSpeed + i / le.pulseCount) % 1;
      const u = 1 - t;
      const uu = u * u, ut2 = 2 * u * t, tt = t * t;
      ptBuf[ptPtr++] = uu * ca[0] + ut2 * cm[0] + tt * cb[0];
      ptBuf[ptPtr++] = uu * ca[1] + ut2 * cm[1] + tt * cb[1];
      ptBuf[ptPtr++] = uu * ca[2] + ut2 * cm[2] + tt * cb[2];
      ptBuf[ptPtr++] = le.col[0]; ptBuf[ptPtr++] = le.col[1]; ptBuf[ptPtr++] = le.col[2];
      ptBuf[ptPtr++] = pSize;
    }
  }
  if (ptPtr > 0) {
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    const pt = r.progs.pt;
    gl.useProgram(pt.prog);
    gl.uniformMatrix4fv(pt.u.uViewProj, false, cam.viewProj);
    gl.uniform1f(pt.u.uDpr, dpr);
    gl.bindVertexArray(r._ptVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, r._ptVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, ptBuf.subarray(0, ptPtr));
    gl.drawArrays(gl.POINTS, 0, ptPtr / 7);
  }

  // ── 5. 5 молний Великой Дисъюнкции ──
  if (dysj > 0.04) {
    if (timeSec >= r._nextBoltAt) {
      r._regenerateBolts();
      r._nextBoltAt = timeSec + 0.22 + Math.random() * 0.45;
    }
    const flash = Math.pow(Math.max(0, Math.sin(timeSec * 9.5 + Math.sin(timeSec * 3.1))), 4);
    const alpha = dysj * (0.28 + flash * 0.72);
    const bolt = r.progs.bolt;
    gl.useProgram(bolt.prog);
    gl.uniformMatrix4fv(bolt.u.uViewProj, false, cam.viewProj);
    gl.uniform1f(bolt.u.uAlpha, alpha);
    gl.bindVertexArray(r._boltVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, r._boltVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, r._boltCoords);
    for (let b = 0; b < 5; b++) gl.drawArrays(gl.LINE_STRIP, b * 14, 14);
  }

  if (r._city) {
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(true);
    if (!map) drawCityEffects(r, cam, state);
  }

  // ── 6. Двухпроходный GPU Bloom ──
  if (useBloom) {
    gl.useProgram(r.progs.bCm.prog);
    gl.uniform1f(r.progs.bCm.u.uCityGrade, r._city ? 1 : 0);
    const grade = bindDistrictGrade(r, cam, timeSec);
    runBloomComposite(r, gl, pw, ph, grade ? .23 : r._city ? .14 + dysj * .12 : .34 + dysj * .26);
    if (grade) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
    }
  }
}
