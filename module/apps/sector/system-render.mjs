// module/apps/sector/system-render.mjs
// HTML-рендер слоя звёздной системы, досье небесного тела и дерева тел по зонам.

import {
  BODY_TYPES, ZONES, STAR_CLASSES, STAR_CONFIGS, STAR_PROFILES, BODY_SIZES, GRAVITY, ATMOSPHERE_PRESENCE,
  ATMOSPHERE_TYPE, CLIMATE, HABITABILITY, WORLD_CLASSES, WORLD_ENVIRONMENTS, IMP_CATEGORIES, RESOURCE_TYPES
} from "../../constants/star-system.mjs";
import {
  BINARY_INTERACTION_PROFILES, WARP_RIFT_TIERS, resolveRiftPalette,
  normalizeRiftPath, sampleRiftSpline,
  WRECK_FACTIONS, WRECK_FACTION_ORDER,
  GRAVEYARD_SHAPES, normalizeGraveyardConfig
} from "../../constants/star-system-extended.mjs";
import { resolveStarAppearance } from "../../constants/star-appearance.mjs";
import {
  SYSTEM_ZONE_KINDS, SYSTEM_ZONE_SHAPES, SYSTEM_ZONE_INTENSITIES,
  resolveZoneColors, systemZoneAnchor, systemZoneSvgPath
} from "../../constants/system-zones.mjs";
import { ixFrame, ixSec, ixRow, ixNote, ixBadge } from "../sector-ix.mjs";
import {
  impVisible, visibleImps, impTooltip, effRes, titheLabel, isLifeWorld, ownerInfo, resourceChips
} from "../../constants/star-view.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  ART, C, CX, CY, ZONE_BANDS, ZONE_ORDER, STAR_TINT, STAR_SIZE, STAR_FILTER,
  CLOUD_SPRITE, rng, hashStr, isStar, masked, bodyLook,
  bodySize, orbitDur, phaseDelay, objectSprite, planetSprite, hoverAttrs, bodyIcon
} from "./system-look.mjs";
import { layoutSystem } from "./system-layout.mjs";

const COG_CODE = {
  hive: "HIV", forge: "FRG", agri: "AGR", fortress: "FRT", shrine: "SHR", cardinal: "CRD",
  civilised: "CIV", industrial: "IND", death: "DTH", daemon: "DMN", quarantine: "QRN",
  penal: "PNL", research: "RSC", knight: "KNT", frontier: "FNT", pleasure: "PLS",
  mining: "MNG", quarry: "QRY", warZone: "WAR", feral: "FRL", feudal: "FDL", dead: "DED", shattered: "SHT"
};
const COG_ENV = {
  temperate: "TEM", ocean: "OCN", jungle: "JNG", desert: "DSR", ice: "CRY", death: "IGN", dead: "BAR"
};
const COG_GLYPHS = ["Φ", "Ω", "Δ", "Ψ", "Λ", "Θ", "Σ", "Ξ"];

function bodyCatalogMeta(b, isGM) {
  const s = b.system || {};
  const h = hashStr(b.id || b.name || "sys");
  const scouted = isGM || !!s.scouted;
  const cls = scouted
    ? (s.bodyType === "gasGiant" ? "GAS" : s.bodyType === "planetoid" ? "PLD" : (s.shattered || s.worldClass === "shattered") ? "SHT" : COG_CODE[s.worldClass] || COG_ENV[s.worldEnv] || "TER")
    : "UNK";
  const prefix = ["XL", "MK", "OR", "RT", "AX", "VX"][h % 6];
  const num = String(10 + ((h >>> 4) % 89));
  const suf = "ABCDEFGHKMNPRSTVX"[(h >>> 11) % 17];
  const glyph = COG_GLYPHS[(h >>> 7) % COG_GLYPHS.length];
  const subCode = `${(h >>> 15) % 9}·${(h >>> 19) % 9}`;
  return {
    top: `// ${cls} //`,
    id: `${prefix}-${cls}-${num}${suf}`,
    glyph,
    subCode
  };
}

const RT_BRACKET_SVG = `<svg class="sv-brk" viewBox="0 0 11 32" aria-hidden="true"><path d="M1 2 C6.5 2 6.5 13 10 16 C6.5 19 6.5 30 1 30"/></svg>`;

function orbitArrowsSvg(cx, cy, r, cls = "") {
  const s = 3.6, w = 2.6;
  const d = `M${(cx + s).toFixed(1)} ${(cy - r).toFixed(1)}L${(cx - w).toFixed(1)} ${(cy - r - w).toFixed(1)}L${(cx - w).toFixed(1)} ${(cy - r + w).toFixed(1)}Z`
    + `M${(cx + r).toFixed(1)} ${(cy + s).toFixed(1)}L${(cx + r - w).toFixed(1)} ${(cy - w).toFixed(1)}L${(cx + r + w).toFixed(1)} ${(cy - w).toFixed(1)}Z`
    + `M${(cx - s).toFixed(1)} ${(cy + r).toFixed(1)}L${(cx + w).toFixed(1)} ${(cy + r - w).toFixed(1)}L${(cx + w).toFixed(1)} ${(cy + r + w).toFixed(1)}Z`
    + `M${(cx - r).toFixed(1)} ${(cy - s).toFixed(1)}L${(cx - r - w).toFixed(1)} ${(cy + w).toFixed(1)}L${(cx - r + w).toFixed(1)} ${(cy + w).toFixed(1)}Z`;
  return `<path class="sv-ring-arr ${cls}" d="${d}"/>`;
}

function sunHTML(st, extraCls = "") {
  const sc = st?.system.starClass || "yellowDwarf";
  const app = resolveStarAppearance(st || { system: { bodyType: "star", starClass: sc } });
  const col = app.hasCustomColor ? app.hex : (STAR_TINT[sc] || "#e9c46a");
  const d = app.hasExplicitSize ? app.diameter2D : (STAR_SIZE[sc] || 84);
  const fltVal = app.customCssFilter || (STAR_FILTER[sc] && STAR_FILTER[sc] !== "none" ? STAR_FILTER[sc] : "");
  const art = planetSprite(st || { system: { bodyType: "star", starClass: sc } }, true);
  const szTag = app.hasExplicitSize ? ` · Размер ${app.sizeTier}/10 (${app.sizeLabel})` : "";
  return `<div class="sv-sun art-sun k-${sc} ${extraCls}" data-body="${st?.id || ""}" data-hn="${esc(st?.name || "Звезда")}" data-ht="${esc((STAR_CLASSES[sc] || "Звезда") + szTag)}" style="--c:${col};--d0:${d}px">
    <i class="halo"></i><i class="corona"></i><i class="disk"><img class="sun-img" src="${art}" style="${fltVal ? `filter:${fltVal}` : ""}" alt="" draggable="false"/></i></div>`;
}

function planetHTML(b, size, opts, up = true) {
  const s = b.system, isGM = opts.isGM;
  const rotCls = up ? "art-up" : "art-mup";
  if (masked(b, isGM)) {
    return `<span class="sv-glyph art g-signal ${rotCls}" style="--sz0:${size}px"><img src="${objectSprite(b, isGM)}" alt="" draggable="false"/></span>`;
  }
  const t = s.bodyType;
  if (!["planet", "planetoid", "moon", "gasGiant"].includes(t)) {
    const ownK = (isGM || s.scouted) ? (ownerInfo(s)?.key || "none") : "none";
    const art = objectSprite(b, isGM);
    return `<span class="sv-glyph art g-${t} own-${ownK} ${rotCls}" style="--sz0:${size}px"><img src="${art}" alt="" draggable="false"/></span>`;
  }
  const lk = bodyLook(s, b.id, b.flags?.["warhammer-dbc"]?.planetArt);
  const art = planetSprite(b, isGM);
  const exoCls = t === "gasGiant" && s.exotic ? "is-exotic" : "";
  const shCls = (s.shattered || s.worldClass === "shattered") ? "is-shattered" : "";
  const ringedCls = lk.ring ? "is-ringed" : "";
  return `<span class="sv-glyph art pl-art k-${lk.kind} ${t === "gasGiant" ? "is-gas" : ""} ${t === "planetoid" ? "is-planetoid" : ""} ${shCls} ${ringedCls} ${exoCls} ${isGM && !s.scouted ? "unsc" : ""} ${rotCls}" style="--sz0:${size}px;--atm:${lk.atm || "transparent"}">
    <img src="${art}" alt="" draggable="false"/>
  </span>`;
}

const _svRoute = p => globalThis.foundry?.utils?.getRoute?.(p) ?? `/${String(p || "").replace(/^\/+/, "")}`;
const SV_SHIP_IMP = _svRoute("systems/warhammer-dbc/assets/rogue-trader/sector/map-ship-imperial.webp");
const SV_SHIP_RAID = _svRoute("systems/warhammer-dbc/assets/rogue-trader/sector/map-ship-raider.webp");
const SV_RAIDER_RE = /ноч|полумрак|хаос|рейдер|корсар|пират|пожират|кров|чум|варп|ерет|night|chaos|raider|corsair/i;

function shipsHTML(ships, bodyId) {
  const here = ships.filter(s => (s.body || "") === (bodyId || ""));
  const cls = typeof document !== "undefined" ? document.documentElement?.classList : null;
  const darkTheme = !!(cls && (cls.contains("wh-theme-night") || cls.contains("wh-theme-chaos")));
  return here.map((s, i) => {
    const img = (SV_RAIDER_RE.test(s.name || "") || darkTheme) ? SV_SHIP_RAID : SV_SHIP_IMP;
    return `<span class="sv-ship ${s.sel ? "sel" : ""}" data-ship="${s.id}" data-hn="${esc(s.name)}" data-ht="Корабль на орбите" style="--c:${s.color};--i:${i}"><i class="ping"></i><img class="sv-ship-art" src="${img}" alt="" draggable="false"/><b class="nm">${esc(s.name)}</b></span>`;
  }).join("");
}

/**
 * Разметка слоя системы. opts: { isGM, sel (bodyId), ships:[{id,name,color,body,sel}] }
 * Возвращает `{ html, sig, ext }`.
 */
export function systemLayerHTML(actor, opts = {}) {
  const isGM = !!opts.isGM;
  const L = layoutSystem(actor, isGM);
  const sel = opts.sel || "";
  const selZone = opts.selZone || "";
  const ships = opts.ships || [];
  const binMode = String(actor.system?.binaryInteraction || "none");
  const sig = JSON.stringify([actor.id, binMode, L.bodies.map(b => {
    const s = b.system;
    return [b.id, b.name, s.bodyType, s.starClass, s.starColorPreset || "", s.starCustomColor || "", s.starSize || 0, s.starGroup, s.scouted, s.signal, s.allegiance, s.xenosSpecies, s.dynasty, s.worldClass, s.worldEnv, s.climate, s.atmospherePresence, s.atmosphereType, s.habitability, s.exotic, s.shattered ? 1 : 0, s.riftTier || 0, s.riftWidth || 56, s.riftPalette || "cicatrix", s.riftPath?.length ? JSON.stringify(s.riftPath) : "", s.graveyard ? JSON.stringify(s.graveyard) : "", s.bodySize, s.population?.size, s.parentId, s.zone, s.stationType, s.orbitOrder, s.orbitAngle, s.orbitPos, b.flags?.["warhammer-dbc"]?.sectorModel || "", masked(b, isGM) ? null : b.flags?.["warhammer-dbc"]?.planetArt || null];
  }), (L.systemZones || []).map(z => [z.id, z.name, z.kind, z.shape, z.palette, z.customColor, z.x, z.z, z.rx, z.rz, z.rot, z.rIn, z.rOut, z.aStart, z.aEnd, z.density, z.intensity, z.hidden]), ships.map(x => [x.id, x.body, x.name, x.color]), isGM, selZone]);
  const g0 = L.groups[0];
  const st0 = g0.stars[0] || null;
  const hasStar0 = g0.stars.length > 0;
  const hasRift0 = L.statics.some(st => st.b?.system?.bodyType === "warpRift");
  const sc0 = st0?.system.starClass || "yellowDwarf";
  const app0 = st0 ? resolveStarAppearance(st0) : null;
  const col0 = !hasStar0
    ? (hasRift0 ? "#c83c82" : "#3a5682")
    : (app0?.hasCustomColor ? app0.hex : (STAR_TINT[sc0] || "#e9c46a"));
  const starD0 = !hasStar0 ? 44 : (app0?.hasExplicitSize ? app0.diameter2D : (STAR_SIZE[sc0] || 90));

  const r = rng(hashStr(actor.id + "bg"));
  const starPalette = ["#fff8e6", "#d4e6ff", "#f6d8a6", "#bce8dc", "#e8c4c0"];
  let stars = "";
  const E = Math.round(L.ext * 1.45), SPAN = E * 2;
  for (let i = 0; i < 420; i++) {
    const sx = (CX - E + r() * SPAN).toFixed(0), sy = (CY - E + r() * SPAN).toFixed(0);
    const bright = r() > 0.93;
    const sr = (bright ? (1.1 + r() * 1.0) : (0.35 + r() * 0.9)).toFixed(2);
    const op = (bright ? (0.45 + r() * 0.35) : (0.14 + r() * 0.45)).toFixed(2);
    const col = starPalette[Math.floor(r() * starPalette.length)];
    stars += `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${col}" opacity="${op}"/>`;
  }
  const astroR1 = Math.round(L.zoneR.outerReaches[1] + 54);
  const astroR2 = Math.round(L.zoneR.outerReaches[1] + 130);
  let outerAstro = `<circle class="sv-astro-ring" cx="${CX}" cy="${CY}" r="${astroR1}"/><circle class="sv-astro-ring dash" cx="${CX}" cy="${CY}" r="${astroR2}"/>`;
  for (let a = 0; a < 360; a += 30) {
    const rad = a * Math.PI / 180;
    const x1 = (CX + Math.cos(rad) * (astroR1 - 8)).toFixed(1), y1 = (CY + Math.sin(rad) * (astroR1 - 8)).toFixed(1);
    const x2 = (CX + Math.cos(rad) * (astroR2 + 16)).toFixed(1), y2 = (CY + Math.sin(rad) * (astroR2 + 16)).toFixed(1);
    outerAstro += `<line class="sv-astro-ray" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  const bio = L.zoneR.primaryBiosphere;
  const zoneEdges = [L.zoneR.innerCauldron[1], L.zoneR.primaryBiosphere[1], L.zoneR.outerReaches[1]]
    .map(rr => `<circle class="sv-zone-edge" cx="${CX}" cy="${CY}" r="${rr}"/>`).join("");
  const zoneLbl = ZONE_ORDER.map(z => {
    const rl = L.zoneR[z][1] - 12;
    return `<path id="svz-${z}" d="M ${CX - rl} ${CY} A ${rl} ${rl} 0 0 1 ${CX + rl} ${CY}" fill="none"/>
      <text class="sv-zone-lbl"><textPath href="#svz-${z}" startOffset="50%">${ZONE_BANDS[z].label.toUpperCase()}</textPath></text>`;
  }).join("");
  const rings = L.groups.flatMap(gr => gr.orbits.map(o => {
    const rCls = `${o.main ? "main" : ""} ${o.b.id === sel ? "sel" : ""}`;
    const arr = (gr.gi === 0 && o.r >= 110) ? orbitArrowsSvg(gr.c[0], gr.c[1], o.r, rCls) : "";
    return `<circle class="sv-ring ${rCls}" data-ring="${o.b.id}" cx="${gr.c[0]}" cy="${gr.c[1]}" r="${o.r}"/>${arr}`;
  })).join("");
  const beltBands = L.belts.map(o => `<circle class="sv-beltband" cx="${o.gr.c[0]}" cy="${o.gr.c[1]}" r="${o.r}" stroke-width="${o.gr.gi > 0 ? 6 : 24}"/>`
    + `<circle class="sv-belt-hit" data-body="${o.b.id}" ${hoverAttrs(o.b, isGM)} cx="${o.gr.c[0]}" cy="${o.gr.c[1]}" r="${o.r}" stroke-width="${o.gr.gi > 0 ? 14 : 42}"/>`).join("");
  let holoGrid = "";
  const gStep = 140;
  for (let gx = CX - E; gx <= CX + E; gx += gStep) holoGrid += `<line x1="${gx}" y1="${CY - E}" x2="${gx}" y2="${CY + E}"/>`;
  for (let gy = CY - E; gy <= CY + E; gy += gStep) holoGrid += `<line x1="${CX - E}" y1="${gy}" x2="${CX + E}" y2="${gy}"/>`;
  const mv = L.mandeville;
  const mvDx = mv.x - CX, mvDy = mv.y - CY, mvLen = Math.hypot(mvDx, mvDy) || 1;
  const mvStartR = Math.max(starD0 * 0.95 + 32, 118);
  const mvX1 = (CX + (mvDx / mvLen) * mvStartR).toFixed(1);
  const mvY1 = (CY + (mvDy / mvLen) * mvStartR).toFixed(1);
  const sysZoneDefs = [];
  const sysZoneShapes = (L.systemZones || []).map((z, zi) => {
    const cols = resolveZoneColors(z);
    const kCfg = SYSTEM_ZONE_KINDS[z.kind] || SYSTEM_ZONE_KINDS.nebula;
    const gid = `svsz-${zi}-${hashStr(z.id) % 9999}`;
    const anc = systemZoneAnchor(z);
    const ax = (CX + anc.x).toFixed(1), ay = (CY + anc.z).toFixed(1);
    const fillOp = (0.14 + z.density * 0.24 * (z.hidden ? 0.55 : 1)).toFixed(2);
    const pathD = systemZoneSvgPath(z, CX, CY, 1, 1);
    sysZoneDefs.push(`<radialGradient id="${gid}" cx="${ax}" cy="${ay}" r="${Math.max(180, z.shape === "cloud" ? Math.max(z.rx, z.rz) * 1.25 : z.rOut)}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${cols.primaryHex}" stop-opacity="${fillOp}"/>
      <stop offset=".68" stop-color="${cols.secondaryHex}" stop-opacity="${(Number(fillOp) * 0.65).toFixed(2)}"/>
      <stop offset="1" stop-color="${cols.secondaryHex}" stop-opacity="0.06"/>
    </radialGradient>`);
    const isZSel = selZone === z.id;
    return `<g class="sv-syszone k-${esc(z.kind)} ${isZSel ? "sel" : ""} ${z.hidden ? "is-hidden" : ""}" data-syszone="${esc(z.id)}" data-hn="${esc(z.name)}" data-ht="${esc(`${kCfg.label} · Уровень ${z.intensity}`)}">
      <path class="sv-syszone-fill" d="${pathD}" fill="url(#${gid})" fill-rule="evenodd" stroke="${isZSel ? "#fff4d2" : cols.primaryHex}" stroke-opacity="${isZSel ? "0.95" : "0.52"}" stroke-width="${isZSel ? "2.1" : "1.2"}" stroke-dasharray="${z.hidden ? "4 5" : "7 5"}"/>
      <text class="sv-syszone-lbl" x="${ax}" y="${ay}" fill="${cols.rimHex}">${esc(`${kCfg.icon} ${z.name}`)}</text>
    </g>`;
  }).join("");
  const st1 = g0.stars[1] || null;
  const app1 = st1 ? resolveStarAppearance(st1) : null;
  const col1 = st1 ? (app1?.hasCustomColor ? app1.hex : (STAR_TINT[st1.system?.starClass] || "#bfe0ff")) : "#bfe0ff";
  const binBridgeDefs = (g0.stars.length >= 2 && binMode !== "none")
    ? `<linearGradient id="svBinGrad" x1="${CX - 62}" y1="${CY}" x2="${CX + 62}" y2="${CY}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${col0}" stop-opacity=".86"/>
        <stop offset=".52" stop-color="#ffd894" stop-opacity=".72"/>
        <stop offset="1" stop-color="${col1}" stop-opacity=".88"/>
      </linearGradient>`
    : "";
  const binBridgeSvg = (g0.stars.length >= 2 && binMode !== "none")
    ? (binMode === "contactStorm"
      ? `<g class="sv-bin-stream is-storm">
          <path d="M ${CX - 54} ${CY - 6} C ${CX - 18} ${CY - 44}, ${CX + 18} ${CY + 44}, ${CX + 54} ${CY + 6}" fill="none" stroke="url(#svBinGrad)" stroke-width="22" stroke-opacity=".22" stroke-linecap="round"/>
          <path d="M ${CX - 54} ${CY - 6} C ${CX - 18} ${CY - 44}, ${CX + 18} ${CY + 44}, ${CX + 54} ${CY + 6}" fill="none" stroke="url(#svBinGrad)" stroke-width="11" stroke-opacity=".56" stroke-linecap="round"/>
          <path d="M ${CX - 54} ${CY + 6} C ${CX - 18} ${CY + 44}, ${CX + 18} ${CY - 44}, ${CX + 54} ${CY - 6}" fill="none" stroke="url(#svBinGrad)" stroke-width="18" stroke-opacity=".20" stroke-linecap="round"/>
          <path d="M ${CX - 54} ${CY + 6} C ${CX - 18} ${CY + 44}, ${CX + 18} ${CY - 44}, ${CX + 54} ${CY - 6}" fill="none" stroke="url(#svBinGrad)" stroke-width="9" stroke-opacity=".52" stroke-linecap="round"/>
          <circle cx="${CX}" cy="${CY}" r="24" fill="url(#svBinGrad)" opacity=".22"/>
        </g>`
      : `<g class="sv-bin-stream is-roche">
          <path d="M ${CX - 52} ${CY - 4} C ${CX - 14} ${CY - 30}, ${CX + 18} ${CY - 22}, ${CX + 52} ${CY + 4}" fill="none" stroke="url(#svBinGrad)" stroke-width="18" stroke-opacity=".18" stroke-linecap="round"/>
          <path d="M ${CX - 52} ${CY - 4} C ${CX - 14} ${CY - 30}, ${CX + 18} ${CY - 22}, ${CX + 52} ${CY + 4}" fill="none" stroke="url(#svBinGrad)" stroke-width="9" stroke-opacity=".50" stroke-linecap="round"/>
          <path d="M ${CX - 50} ${CY - 2} C ${CX - 12} ${CY - 24}, ${CX + 18} ${CY - 18}, ${CX + 52} ${CY + 2}" fill="none" stroke="#fff3d6" stroke-width="3.0" stroke-opacity=".72" stroke-linecap="round"/>
        </g>`)
    : "";
  const drawnRiftIds = new Set();
  const drawnRiftSvgList = [];
  for (const st of (L.statics || [])) {
    const b = st.b, s = b.system;
    if (s.bodyType !== "warpRift" || masked(b, isGM)) continue;
    const rPath = normalizeRiftPath(s.riftPath);
    if (rPath.length < 2) continue;
    drawnRiftIds.add(b.id);
    const sp = sampleRiftSpline(rPath, 36);
    if (sp.length < 2) continue;
    const pal = resolveRiftPalette(s.riftPalette);
    const rW = Math.max(22, Math.min(160, Number(s.riftWidth) || 56));
    const hSeed = hashStr(b.id);
    // Строим зубчатый контур левого и правого края прорехи
    const leftPts = [], rightPts = [], corePts = [];
    for (let i = 0; i < sp.length; i++) {
      const pt = sp[i];
      const pinch = Math.pow(Math.sin(Math.max(0.01, Math.min(0.99, pt.u)) * Math.PI), 0.55);
      const jagL = 0.65 + 0.55 * Math.abs(Math.sin(i * 1.9 + hSeed * 0.13));
      const jagR = 0.65 + 0.55 * Math.abs(Math.cos(i * 2.3 + hSeed * 0.21));
      const wL = rW * 0.36 * pinch * jagL;
      const wR = rW * 0.36 * pinch * jagR;
      const cx0 = CX + pt.x, cy0 = CY + pt.z;
      leftPts.push(`${(cx0 - pt.nx * wL).toFixed(1)},${(cy0 - pt.nz * wL).toFixed(1)}`);
      rightPts.unshift(`${(cx0 + pt.nx * wR).toFixed(1)},${(cy0 + pt.nz * wR).toFixed(1)}`);
      const zig = Math.sin(i * 2.7 + hSeed) * rW * 0.08 * pinch;
      corePts.push(`${(cx0 + pt.nx * zig).toFixed(1)},${(cy0 + pt.nz * zig).toFixed(1)}`);
    }
    const polyD = `M ${leftPts.join(" L ")} L ${rightPts.join(" L ")} Z`;
    const coreD = `M ${corePts.join(" L ")}`;
    const mid = sp[Math.floor(sp.length / 2)];
    const mx = (CX + mid.x).toFixed(1), my = (CY + mid.z + rW * 0.58 + 24).toFixed(1);
    const isSelR = b.id === sel;
    drawnRiftSvgList.push(`<g class="sv-drawn-rift ${isSelR ? "sel" : ""}" data-body="${b.id}" ${hoverAttrs(b, isGM)} style="cursor:pointer">
      <path d="${coreD}" fill="none" stroke="${pal.hex}" stroke-width="${(rW * 1.15).toFixed(1)}" stroke-opacity="0.11" stroke-linecap="round"/>
      <path d="${coreD}" fill="none" stroke="${pal.hex}" stroke-width="${(rW * 0.72).toFixed(1)}" stroke-opacity="0.22" stroke-linecap="round"/>
      <path d="${polyD}" fill="#0a0316" fill-opacity="0.92" stroke="${pal.hex}" stroke-width="${isSelR ? "3.2" : "2.1"}" stroke-linejoin="round"/>
      <path d="${coreD}" fill="none" stroke="#ffe4f6" stroke-width="1.8" stroke-opacity="0.88" stroke-dasharray="12 5 4 5"/>
      <text class="sv-syszone-lbl" x="${mx}" y="${my}" fill="${isSelR ? "#fff6de" : "#ffd2ee"}" stroke="#050812" stroke-width="3.2" paint-order="stroke">${esc(b.name)}</text>
    </g>`);
  }
  const back = `<svg class="sv-back" viewBox="0 0 ${C} ${C}" width="${C}" height="${C}">
      <defs>
        <radialGradient id="svWarm" cx="${CX}" cy="${CY}" r="${Math.round(L.zoneR.primaryBiosphere[1] * 1.3)}" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="${col0}" stop-opacity="${hasStar0 ? ".28" : (hasRift0 ? ".18" : ".08")}"/><stop offset=".18" stop-color="${col0}" stop-opacity="${hasStar0 ? ".11" : ".04"}"/>
          <stop offset=".45" stop-color="${col0}" stop-opacity=".02"/><stop offset="1" stop-color="${col0}" stop-opacity="0"/></radialGradient>
        ${binBridgeDefs}
        ${sysZoneDefs.join("")}
      </defs>
      <g class="sv-holo-grid">${holoGrid}</g>
      <g class="sv-stars">${stars}</g>
      <circle cx="${CX}" cy="${CY}" r="${Math.round(L.zoneR.primaryBiosphere[1] * 1.45)}" fill="url(#svWarm)"/>
      ${binBridgeSvg}
      <circle class="sv-bio" cx="${CX}" cy="${CY}" r="${(bio[0] + bio[1]) / 2}" stroke-width="${bio[1] - bio[0] - 30}"/>
      <g class="sv-syszones">${sysZoneShapes}</g>
      <g class="sv-drawn-rifts">${drawnRiftSvgList.join("")}</g>
      <g class="sv-astro-far">${outerAstro}</g>
      <g class="sv-zones">${zoneEdges}${zoneLbl}</g>
      <g class="sv-belts">${beltBands}</g>
      <g class="sv-rings">${rings}</g>
      <line class="sv-mv-ln" x1="${mvX1}" y1="${mvY1}" x2="${mv.x}" y2="${mv.y}"/>
    </svg>`;

  const sunsHTML = L.groups.map(gr => {
    const st = gr.stars || [];
    if (!st.length) return "";
    const far = gr.gi > 0 ? "far" : "";
    if (st.length > 1) {
      const stepDeg = 360 / st.length;
      const pair = st.map((s, i) => `<div class="sv-pair-arm" style="--a:${Math.round(i * stepDeg)}deg">${sunHTML(s, `small ${far}`)}</div>`).join("");
      return `<div class="sv-grp sv-proj" data-wx="${gr.c[0]}" data-wy="${gr.c[1]}" style="left:${gr.c[0]}px;top:${gr.c[1]}px"><div class="sv-pair ${far}">${pair}</div></div>`;
    }
    return `<div class="sv-grp sv-proj" data-wx="${gr.c[0]}" data-wy="${gr.c[1]}" style="left:${gr.c[0]}px;top:${gr.c[1]}px">${sunHTML(st[0], far)}</div>`;
  }).join("");

  const topIdSet = new Set([
    ...L.groups.flatMap(g => g.orbits.map(o => o.b.id)),
    ...L.belts.map(o => o.b.id),
    ...L.statics.map(s => s.b.id)
  ]);
  const kids = pid => L.bodies.filter(b => !isStar(b) && !topIdSet.has(b.id) && b.system.parentId === pid);
  const ORBIT_ANGLES = [224, 42, 314, 146, 272, 94, 16, 188, 344, 118, 244, 68];
  const sysAngleShift = (hashStr(actor.id) % 36) - 18;
  const orbitsHTML = L.groups.flatMap(gr => gr.orbits.map((o, oIdx) => {
    const b = o.b, s = b.system, size = Math.round(bodySize(s, o.main) * (gr.gi > 0 ? 0.62 : 1));
    const dur = orbitDur(o.r * (gr.gi > 0 ? 3 : 1)), del = phaseDelay(dur, hashStr(b.id));
    const ang = (ORBIT_ANGLES[oIdx % ORBIT_ANGLES.length] + sysAngleShift + (hashStr(b.id) % 19) - 9 + 360) % 360;
    const a0Deg = Number.isFinite(o.a0) ? o.a0 : ((ang + ((-del / Math.max(1, dur)) * 360) + 360) % 360);
    const a0Rad = (a0Deg * Math.PI) / 180;
    const bx = gr.c[0] + Math.sin(a0Rad) * o.r;
    const by = gr.c[1] - Math.cos(a0Rad) * o.r;
    const moons = kids(b.id).map((m, k) => {
      const ms = bodySize(m.system, false, true), mr = size / 2 + 16 + k * 14, md = 120 + k * 45;
      const mdel = phaseDelay(md, hashStr(m.id));
      const mang = (55 + k * 135 + (hashStr(m.id) % 40)) % 360;
      const customMA = m.system.orbitAngle !== null && m.system.orbitAngle !== undefined && m.system.orbitAngle !== "" && Number.isFinite(Number(m.system.orbitAngle));
      const ma0Deg = customMA ? Number(m.system.orbitAngle) : ((mang + ((-mdel / Math.max(1, md)) * 360) + 360) % 360);
      const ma0Rad = (ma0Deg * Math.PI) / 180;
      const mx = Math.sin(ma0Rad) * mr;
      const my = -Math.cos(ma0Rad) * mr;
      const mShips = shipsHTML(ships, m.id);
      return `<div class="sv-moon-orbit sv-moon-hd" data-mr="${mr.toFixed(1)}" data-ma0="${ma0Deg.toFixed(2)}" data-md="${md}" style="left:${mx.toFixed(1)}px;top:${my.toFixed(1)}px">
        <div class="sv-moon ${m.id === sel ? "sel" : ""}" data-body="${m.id}" ${hoverAttrs(m, isGM)} style="--sz0:${ms}px">${planetHTML(m, ms, opts, false)}${mShips ? `<span class="sv-moon-up"><span class="sv-upright">${mShips}</span></span>` : ""}</div></div>`;
    }).join("");
    const name = masked(b, isGM) ? "Неопознанный сигнал" : b.name;
    const own = (isGM || s.scouted) && !masked(b, isGM) ? ownerInfo(s) : null;
    const major = o.main || ((isGM || s.scouted) && !masked(b, isGM) && !!(s.worldClass || s.population?.size || ["planet", "gasGiant", "station"].includes(s.bodyType)));
    const isPlanetish = ["planet", "gasGiant"].includes(s.bodyType) && !masked(b, isGM);
    const isRingedBody = isPlanetish && bodyLook(s, b.id, b.flags?.["warhammer-dbc"]?.planetArt).ring;
    const umbraHTML = (isPlanetish && gr.gi === 0) ? `<i class="sv-umbra" style="rotate:${a0Deg.toFixed(1)}deg" aria-hidden="true"></i>` : "";
    const meta = (isPlanetish && gr.gi === 0) ? bodyCatalogMeta(b, isGM) : null;
    const cogHTML = meta
      ? `<span class="sv-cog-top" aria-hidden="true"><em>${meta.top}</em><b>${meta.id}</b></span><span class="sv-cog-bot" aria-hidden="true"><i>${meta.glyph}</i><em>${meta.subCode}</em></span>`
      : "";
    return `<div class="sv-orbit sv-orb-hd" data-cx="${gr.c[0]}" data-cy="${gr.c[1]}" data-r="${o.r}" data-a0="${a0Deg.toFixed(2)}" data-dur="${dur}" style="left:${bx.toFixed(1)}px;top:${by.toFixed(1)}px;--ang:${a0Deg.toFixed(1)}deg">
      <div class="sv-carrier">
        <div class="sv-body ${b.id === sel ? "sel" : ""} ${o.main ? "main" : ""} ${isRingedBody ? "has-ring" : ""} ${major && gr.gi === 0 ? "" : "minor"} t-${s.bodyType} own-${own?.key || "none"}" data-body="${b.id}" ${hoverAttrs(b, isGM)} style="--sz0:${size}px">
          ${umbraHTML}<i class="sv-rt-halo" aria-hidden="true"></i>${planetHTML(b, size, opts)}${moons}
          <span class="sv-upright">${cogHTML}<span class="sv-lbl">${RT_BRACKET_SVG}${o.main ? `<i class="sv-main-star" aria-hidden="true"></i>` : ""}${own && own.key !== "abandoned" ? `<i class="own-dot own-${own.key}"></i>` : ""}<span class="sv-lbl-txt">${esc(name)}</span></span>${shipsHTML(ships, b.id)}</span>
        </div>
      </div></div>`;
  })).join("");

  const beltsHTML = L.belts.map(o => {
    const dur = Math.round(orbitDur(o.r) * 3.4);
    const diam = Math.round(o.r * 2.395);
    const beltArt = `${ART}/sprites/belt-rock-${hashStr(o.b.id) % 2}.webp`;
    const b0Deg = hashStr(o.b.id) % 360;
    return `<div class="sv-belt sv-belt-hd sv-proj ${o.b.id === sel ? "sel" : ""}" data-body="${o.b.id}" data-wx="${o.gr.c[0]}" data-wy="${o.gr.c[1]}" data-a0="${b0Deg}" data-dur="${dur}" style="left:${o.gr.c[0]}px;top:${o.gr.c[1]}px;--r:${o.r}px;--diam0:${diam}px"><img class="sv-belt-art" src="${beltArt}" style="rotate:${b0Deg}deg" alt="" draggable="false"/></div>`;
  }).join("");

  const staticsHTML = L.statics.map(st => {
    const b = st.b, s = b.system, mk = masked(b, isGM), h = hashStr(b.id);
    if (drawnRiftIds.has(b.id)) return "";
    const t = mk ? "signal" : s.bodyType;
    const name = mk ? "Неопознанный сигнал" : b.name;
    const far = st.gr.gi > 0 ? "far" : "";
    const art = objectSprite(b, isGM);
    if (CLOUD_SPRITE[t]) {
      return `<div class="sv-cloud sv-proj c-${t} ${far} ${b.id === sel ? "sel" : ""}" data-body="${b.id}" data-wx="${st.x.toFixed(1)}" data-wy="${st.y.toFixed(1)}" ${hoverAttrs(b, isGM)} style="left:${st.x.toFixed(0)}px;top:${st.y.toFixed(0)}px;--rot:${h % 360}deg"><img src="${art}" alt="" draggable="false"/><span class="sv-lbl">${esc(name)}</span>${shipsHTML(ships, b.id)}</div>`;
    }
    const own = !mk && (isGM || s.scouted) ? ownerInfo(s) : null;
    const tilt = t === "derelict" ? ((h % 35) - 17) : 0;
    return `<div class="sv-mark sv-proj m-${t} ${far} own-${own?.key || "none"} ${b.id === sel ? "sel" : ""}" data-body="${b.id}" data-wx="${st.x.toFixed(1)}" data-wy="${st.y.toFixed(1)}" ${hoverAttrs(b, isGM)} style="left:${st.x.toFixed(0)}px;top:${st.y.toFixed(0)}px;--tilt:${tilt}deg"><span class="sv-glyph art g-${t}"><img src="${art}" alt="" draggable="false"/></span><span class="sv-lbl">${esc(name)}</span>${shipsHTML(ships, b.id)}</div>`;
  }).join("");

  const mvSvg = `<svg class="mv-svg" viewBox="-36 -36 72 72" aria-hidden="true">
    <circle class="mv-ping" r="22"/>
    <path class="mv-cross" d="M0 -32 V-11 M0 11 V32 M-32 0 H-11 M11 0 H32"/>
    <path class="mv-arcs" d="M-11 -6 L-6 -11 M6 -11 L11 -6 M11 6 L6 11 M-6 11 L-11 6"/>
    <polygon class="mv-diamond" points="0,-10 10,0 0,10 -10,0"/>
    <circle class="mv-inner" r="4.2"/>
    <circle class="mv-dot" r="1.8"/>
  </svg>`;
  const mvHTML = `<div class="sv-mv sv-proj" data-wx="${mv.x.toFixed(1)}" data-wy="${mv.y.toFixed(1)}" style="left:${mv.x.toFixed(0)}px;top:${mv.y.toFixed(0)}px" data-hn="Точка Мандевилля" data-ht="Навигационная координата безопасного выхода и входа в варп"><span class="sv-glyph g-mandeville sv-mv-point">${mvSvg}</span><span class="sv-lbl">${RT_BRACKET_SVG}<span class="sv-lbl-txt">Точка Мандевилля</span></span>${shipsHTML(ships, "")}</div>`;

  const html = `<div class="sv-cam sv-cam-hd" data-ext="${Math.round(L.ext)}">${back}${beltsHTML}${staticsHTML}${sunsHTML}${orbitsHTML}${mvHTML}</div>`;
  return { html, sig, ext: L.ext };
}

function row(label, val) {
  return val ? `<div class="sv-kv"><span>${label}</span><b>${esc(val)}</b></div>` : "";
}

function moveHTML(b, opts) {
  const mine = (opts.ships || []).filter(sh => sh.canMove && sh.sys === opts.actor.id && !sh.inWarp);
  const toHere = mine.filter(sh => sh.body !== b.id);
  const atHere = mine.filter(sh => sh.body === b.id);
  if (!toHere.length && !atHere.length) return "";
  return ixSec("Флот", `<div class="sx-btns">${toHere.map(sh => `<button type="button" data-act="ship-orbit" data-ship="${sh.id}" data-body="${b.id}"><i class="fa-solid fa-arrows-spin"></i>${esc(sh.name)}: на орбиту</button>`).join("")}${atHere.map(sh => `<button type="button" data-act="ship-orbit" data-ship="${sh.id}" data-body="" data-tooltip="Вернуть корабль к точке прыжка (Мандевилля)"><i class="fa-solid fa-compass"></i>${esc(sh.name)}: к Мандевиллю</button>`).join("")}</div>`);
}

/** Досье небесного тела. */
export function bodyDossierHTML(b, opts = {}) {
  const isGM = !!opts.isGM, actor = opts.actor, s = b.system;
  const mk = masked(b, isGM);
  const scouted = isGM || !!s.scouted;
  const parent = actor.items.get(s.parentId);
  const parentLabel = parent ? (masked(parent, isGM) ? "Неопознанный сигнал" : parent.name) : "";
  const typeLabel = mk ? "Неопознанный сигнал" : (BODY_TYPES[s.bodyType]?.label || s.bodyType);
  const where = [s.zone ? ZONES[s.zone] : "", parent && !isStar(parent) ? `орбита ${parentLabel}` : ""].filter(Boolean).join(" · ");
  const crumbs = [{ label: opts.sectorName || "Сектор", data: { act: "ix-home" } }, { label: actor.name, data: { act: "body-back" } },
    parent && !isStar(parent) ? { label: parentLabel, data: { "sv-body": parent.id } } : null];
  const base = { key: "body", kind: "body", crumbs, icon: bodyIcon(b, isGM), title: esc(mk ? "Неопознанный сигнал" : b.name), sub: `${esc(typeLabel)}${where ? ` · ${esc(where)}` : ""}` };
  const backAct = { act: "body-back", icon: "fa-sun", label: "К системе" };
  const focusAct = { act: "body-focus", icon: "fa-magnifying-glass-plus", label: "Приблизить", tip: "Приблизить камеру к орбите тела (или двойной клик)" };
  const scanShip = (opts.ships || []).find(sh => sh.canMove && sh.sys === actor.id && !sh.inWarp);
  const auspexAct = !s.scouted && scanShip ? { act: "body-auspex", icon: "fa-radar", label: "Ауспекс", cls: "pri", tip: `Просканировать тело ауспексом корабля «${scanShip.name}»` } : null;
  if (mk) return ixFrame({ ...base, acts: [backAct, focusAct, auspexAct], tabs: [{ key: "main", label: "Обзор", icon: "fa-scroll",
    html: `<div class="ix-art-card"><img src="${objectSprite(b, isGM)}" alt=""/></div>${ixNote("Сенсоры держат слабый отклик. Что это — станет ясно только после разведки.", "call")}${moveHTML(b, opts)}` }] });
  if (isStar(b)) {
    const sc = s.starClass || "yellowDwarf";
    const app = resolveStarAppearance(b);
    const tintCol = app.hasCustomColor ? app.hex : (STAR_TINT[sc] || "#e9c46a");
    const prof = STAR_PROFILES[sc] || null;
    const fltVal = app.customCssFilter || (STAR_FILTER[sc] && STAR_FILTER[sc] !== "none" ? STAR_FILTER[sc] : "");
    const flt = fltVal ? ` style="filter:${fltVal}"` : "";
    const starShowcase = `<div class="ix-art-card ix-star-card k-${esc(sc)}" style="--c:${tintCol}"><img src="${planetSprite(b, isGM)}"${flt} alt="${esc(b.name)}"/></div>`;
    const colorDesc = app.starCustomColor
      ? `Свой цвет (${app.hex.toUpperCase()})`
      : app.presetLabel
        ? `${app.presetLabel} (${app.hex.toUpperCase()})`
        : "По классу";
    const metaKvs = ixSec("Параметры светила", `<div class="sv-kvs">
      ${row("Размер", `${app.sizeTier} / 10 · ${app.sizeLabel}${app.hasExplicitSize ? "" : " (авто)"}`)}
      ${row("Спектр / цвет", colorDesc)}
    </div>${isGM ? `<div class="sx-btns" style="margin-top:6px"><button type="button" data-act="sys-star-gen" data-body="${esc(b.id)}"><i class="fa-solid fa-sun"></i>Генератор звезды…</button></div>` : ""}`);
    const profHtml = prof ? `
      ${ixSec("Астрофизический профиль", `<div class="sx-star-prof">
        <div class="sx-star-tag">${esc(prof.tag)}</div>
        <p>${esc(prof.summary)}</p>
        <div class="sx-star-rules"><b>Игровые эффекты:</b> ${esc(prof.rules)}</div>
      </div>`)}` : "";
    const binMode = String(actor.system?.binaryInteraction || "none");
    const g0Stars = actor.items.filter(i => i.type === "celestialBody" && isStar(i) && (Number(i.system?.starGroup) || 0) === 0);
    const binProf = (g0Stars.length >= 2 && (Number(s.starGroup) || 0) === 0) ? BINARY_INTERACTION_PROFILES[binMode] : null;
    const binHtml = binProf ? ixSec("Взаимодействие двойной звезды", `<div class="sx-star-prof">
      <div class="sx-star-tag">${esc(binProf.tag)}</div>
      <p>${esc(binProf.summary)}</p>
      <div class="sx-star-rules"><b>Игровые эффекты:</b> ${esc(binProf.rules)}</div>
    </div>`) : "";
    const subTxt = `${STAR_CLASSES[sc] || "Звезда"} · Размер ${app.sizeTier}/10`;
    return ixFrame({ ...base, sub: esc(subTxt), accent: tintCol, acts: [backAct, focusAct], tabs: [{ key: "main", label: "Обзор", icon: "fa-scroll",
      html: `${starShowcase}${metaKvs}${binHtml}${profHtml}${s.orbitalFeatures ? `<div class="sx-desc">${esc(s.orbitalFeatures)}</div>` : ""}${actor.system.starConfig ? ixNote(`Конфигурация: ${esc(STAR_CONFIGS[actor.system.starConfig] || actor.system.starConfig)}`) : ""}` }] });
  }
  const own = scouted ? ownerInfo(s) : null;
  const imps = isGM ? (s.improvements || []) : visibleImps(s, false);
  const eff = effRes(s, imps);
  const chips = scouted ? resourceChips(eff) : [];
  const tithe = scouted ? titheLabel(s) : "";
  const showLore = isGM || !!s.revealed;
  const def = s.defense || {};
  const hasDef = !!(def.weapons || def.garrison || def.strength || def.notes);
  const planetish = ["planet", "planetoid", "moon", "gasGiant"].includes(s.bodyType);
  const isShattered = Boolean(s.shattered || s.worldClass === "shattered");
  const riftMeta = s.bodyType === "warpRift"
    ? (WARP_RIFT_TIERS[Math.max(1, Math.min(3, Math.round(Number(s.riftTier) || 2)))] || WARP_RIFT_TIERS[2])
    : null;
  const riftPal = s.bodyType === "warpRift" ? resolveRiftPalette(s.riftPalette) : null;
  const riftIsDrawn = s.bodyType === "warpRift" && normalizeRiftPath(s.riftPath).length >= 2;
  const gyCfg = s.bodyType === "shipGraveyard" ? normalizeGraveyardConfig(s.graveyard, 1001) : null;
  const gyHtml = gyCfg ? ixSec("Состав поля битвы", `
    <div class="sv-kvs">
      ${row("Остовов", `${gyCfg.count} ед.`)}
      ${row("Разброс", `R ${gyCfg.spread}`)}
      ${row("Геометрия", GRAVEYARD_SHAPES[gyCfg.shape] || gyCfg.shape)}
      ${row("Скитальцы", gyCfg.includeHulks ? "Есть флагман-скиталец" : "Только корабли")}
    </div>
    <div class="ix-bar" style="margin-top:6px">${WRECK_FACTION_ORDER.filter(k => gyCfg.pcts[k] > 0).map(k => `<i style="--c:${WRECK_FACTIONS[k].color};flex:${gyCfg.pcts[k]}" data-tooltip="${esc(WRECK_FACTIONS[k].label)}: ${gyCfg.pcts[k]}%"></i>`).join("")}</div>
    <div class="ix-legend">${WRECK_FACTION_ORDER.filter(k => gyCfg.pcts[k] > 0).sort((a, b) => gyCfg.pcts[b] - gyCfg.pcts[a]).map(k => `<span style="--c:${WRECK_FACTIONS[k].color}"><i></i>${esc(WRECK_FACTIONS[k].label)}<b>${gyCfg.pcts[k]}%</b></span>`).join("")}</div>`) : "";
  const riftHtml = riftMeta ? ixSec(`Варп-разлом · Ур. ${riftMeta.tier} (${riftMeta.label})`, `<div class="sv-kvs" style="margin-bottom:6px">
    ${row("Форма", riftIsDrawn ? "Протянутая 3D-прореха (кисть)" : "Локальная брешь")}
    ${row("Ширина", `${Math.max(22, Math.min(160, Math.round(Number(s.riftWidth) || 56)))} ед.`)}
    ${row("Спектр", riftPal?.label || "Цикатрикс")}
  </div><div class="sx-star-prof">
    <p>${esc(riftMeta.summary)}</p>
    <div class="sx-star-rules"><b>Игровые эффекты:</b> ${esc(riftMeta.rules)}</div>
  </div>`) : "";
  const shatteredHtml = (planetish && isShattered)
    ? ixNote("Физически расколотый мир: кора разорвана до пылающей мантии, в пустоте дрейфуют континентальные осколки. Невозможна стандартная высадка без скафандров и грав-стабилизации.", "call")
    : "";
  const moons = actor.items.filter(i => i.type === "celestialBody" && i.system.parentId === b.id);
  const lk = planetish ? bodyLook(s, b.id, b.flags?.["warhammer-dbc"]?.planetArt) : null;

  const objArt = !planetish ? objectSprite(b, isGM) : "";
  const isStockBodyArt = !b.img
    || /^icons\/svg\//i.test(b.img)
    || /(?:^|\/)assets\/(?:rogue-trader\/hud-icons|map-icons|actor-icons|sector\/(?:sprites|planets|anim))\//i.test(b.img);
  const customLocImg = (!planetish && !isStockBodyArt)
    ? (globalThis.foundry?.utils?.getRoute?.(b.img) ?? `/${String(b.img).replace(/^\/+/, "")}`)
    : "";
  const bodyJournalUuid = b.getFlag?.("warhammer-dbc", "journalUuid") || "";

  const deposits = (name, list) => Array.isArray(list) && list.length
    ? ixSec(name, '<div class="sv-kvs one">' + list.map(d => row(RESOURCE_TYPES[d.key]?.label || d.key,
      [d.moon ? "Спутник " + d.moon : "", d.detail, d.abundance].filter(v => v || v === 0).join(" · "))).join("") + "</div>") : "";
  const geography = Array.isArray(s.voidTerritories) && s.voidTerritories.length
    ? ixSec("Территории", '<div class="sv-kvs one">' + s.voidTerritories.map(t =>
      row(t.landscape, t.traits?.join?.(" · ") || "Без особенностей")).join("") + "</div>") : "";
  const concealed = isGM ? deposits("Скрытые залежи", s.hiddenDeposits) : "";
  const tabMain = scouted ? `
    ${lk ? `<div class="ix-art-card ix-planet-card ${s.bodyType === "gasGiant" ? "is-gas" : ""} ${s.exotic ? "is-exotic" : ""}" style="--atm:${lk.atm || "var(--sx-acc)"}"><img src="${planetSprite(b, isGM)}" alt="${esc(b.name)}"/></div>`
      : customLocImg ? `<a class="ix-loc-banner" data-act="body-art-popout" data-src="${esc(customLocImg)}" data-title="${esc(b.name)}" data-tooltip="Открыть арт крупно (можно показать игрокам)"><img src="${esc(customLocImg)}" alt="${esc(b.name)}"/><span class="ix-loc-zoom"><i class="fa-solid fa-up-right-and-down-left-from-center"></i></span></a>`
      : objArt ? `<div class="ix-art-card t-${esc(s.bodyType)}"><img src="${objArt}" alt=""/></div>` : ""}
    ${s.presence && s.presence !== WORLD_CLASSES[s.worldClass] && !(s.description || "").startsWith(s.presence) ? ixNote(esc(s.presence)) : ""}
    ${s.description ? `<div class="sx-desc">${esc(s.description)}</div>` : ""}
    ${isGM && planetish ? `<div class="sx-btns"><button type="button" data-act="sys-planet-art" data-body="${esc(b.id)}"><i class="fa-solid fa-layer-group"></i>Конструктор планеты</button></div>` : ""}
    ${shatteredHtml}${riftHtml}${gyHtml}
    ${planetish ? ixSec("Мир", `<div class="sv-kvs">
      ${row("Размер", s.bodyLabel || BODY_SIZES[s.bodySize])}${row("Гравитация", s.gravityLabel || GRAVITY[s.gravity])}
      ${row("Атмосфера", [ATMOSPHERE_PRESENCE[s.atmospherePresence], ATMOSPHERE_TYPE[s.atmosphereType], s.atmosphereKind].filter(Boolean).join(", "))}
      ${row("Материки", s.continents)}${row("Облик", s.appearance)}${row("Ориентиры", s.landmarks)}
      ${row("Эндемик", s.endemic && [s.endemic.archetype, s.endemic.nature].filter(Boolean).join(" · "))}
      ${row("Климат", CLIMATE[s.climate])}${row("Обитаемость", HABITABILITY[s.habitability])}${row("Среда", WORLD_ENVIRONMENTS[s.worldEnv])}</div>`) : ""}
    ${geography}
    ${(s.population?.size || s.population?.species || s.government || s.stationType) ? ixSec("Население и власть", `<div class="sv-kvs">
      ${row("Народ", s.population?.species)}${row("Развитие", s.natives ? s.population?.notes : "")}${row("Численность", s.population?.size)}${row("Власть", s.government)}${row("Станция", s.stationType)}</div>`) : ""}
    ${s.threat && isGM ? ixNote(`Угроза: ${esc(s.threat)}`) : ""}`
    : ixNote("Тело известно лишь по каталогу картографов. Нужна разведка, чтобы узнать ресурсы, население и ценность.", "call");
  const tabRes = scouted ? `
    ${ixSec("Ресурсы", chips.length ? `<div class="sx-res">${chips.map(c => `<span data-tooltip="${esc(c.label)}"><img src="${c.icon}" alt=""/><small>${esc(c.label)}</small><b>${c.value}</b></span>`).join("")}</div>` : ixNote("Ресурсов не обнаружено."), "с улучшениями")}
    ${deposits("Месторождения", s.deposits)}
    ${deposits("Малые луны", s.minorMoonDeposits)}
    ${ixSec("Развитие колонии", imps.length ? `<div class="sx-chips">${imps.map(im => {
      const cat = IMP_CATEGORIES[im.cat];
      const dim = isGM && !impVisible(im, false, s.scouted, s.revealed);
      return `<span class="sv-imp ${dim ? "dim" : ""}" data-tooltip="${esc(impTooltip(im, cat))}">${cat?.svg ? `<img src="${cat.svg}" alt=""/>` : ""}${esc(im.name)}</span>`;
    }).join("")}</div>` : "")}` : null;
  const tabOrbit = `
    ${s.orbitalFeatures ? ixNote(esc(s.orbitalFeatures)) : ""}
    ${ixSec("На орбите", moons.map(m => ixRow({ icon: bodyIcon(m, isGM), name: esc(masked(m, isGM) ? "Неопознанный сигнал" : m.name), meta: esc(masked(m, isGM) ? "" : (BODY_TYPES[m.system.bodyType]?.label || "")), data: { "sv-body": m.id } })).join("") || ixNote("Спутников и станций нет."), moons.length ? String(moons.length) : "")}
    ${moveHTML(b, opts)}`;
  const tabSecret = (scouted && showLore && (hasDef || s.gmNotes || concealed)) ? `
    ${concealed}
    ${hasDef ? ixSec(`Оборона${def.strength ? ` · ${esc(def.strength)}` : ""}`, `<div class="sv-kvs one">${row("Орудия", def.weapons)}${row("Гарнизон", def.garrison)}${row("Патрули", def.patrols !== "—" ? def.patrols : "")}${row("Примечание", def.notes)}</div>`) : ""}
    ${s.gmNotes ? `<div class="sx-secret-box"><h5><i class="fa-solid fa-user-secret"></i>${isGM ? (s.revealed ? "Раскрыто игрокам" : "Видно только Мастеру") : "Раскрытые сведения"}</h5><div>${esc(s.gmNotes)}</div></div>` : ""}` : null;
  return ixFrame({ ...base, accent: own ? `var(--oc-${own.key}, var(--brass-hi))` : undefined,
    badges: [own ? `<span class="ix-badge own own-${own.key}">${esc(own.label)}</span>` : "",
      scouted && isLifeWorld(s) ? ixBadge("Жизнь", "ok", "fa-seedling") : "",
      s.worldClass && scouted ? ixBadge(esc(WORLD_CLASSES[s.worldClass] || s.worldClass), s.worldClass === "shattered" ? "bad" : "gold") : "",
      isShattered && s.worldClass !== "shattered" && scouted ? ixBadge("Расколотый мир", "bad", "fa-meteor") : "",
      riftMeta && scouted ? ixBadge(`Разлом Ур.${riftMeta.tier}`, "bad", "fa-hurricane") : "",
      gyCfg && scouted ? ixBadge(`${gyCfg.count} остовов`, "gold", "fa-skull-crossbones") : "",
      tithe ? ixBadge(esc(tithe), "", "fa-scale-balanced", "Имперская десятина") : "",
      !scouted ? ixBadge("Не разведано", "dim", "fa-binoculars") : "",
      isGM ? ixBadge(s.scouted ? "Разведано" : "Игроки не знают", s.scouted ? "ok" : "dim", s.scouted ? "fa-eye" : "fa-eye-slash") : ""],
    acts: [backAct, focusAct, auspexAct,
      bodyJournalUuid ? { act: "body-journal", icon: "fa-book-atlas", label: "Локации", cls: "pri", tip: "Открыть иллюстрированный журнал локаций станции" } : null,
      { act: "body-sheet", icon: "fa-book-open", label: "Досье" },
      isGM ? { act: "body-scout", icon: s.scouted ? "fa-eye-slash" : "fa-binoculars", label: s.scouted ? "Скрыть" : "Разведать", tip: s.scouted ? "Скрыть разведку от игроков" : "Открыть игрокам данные разведки" } : null,
      isGM ? { act: "body-reveal", icon: s.revealed ? "fa-lock" : "fa-lock-open", label: "Тайны", tip: s.revealed ? "Скрыть тайны от игроков" : "Раскрыть тайны игрокам", cls: s.revealed ? "on" : "" } : null],
    tabs: [{ key: "main", label: "Обзор", icon: "fa-scroll", html: tabMain },
      { key: "res", label: "Ресурсы", icon: "fa-gem", html: tabRes },
      { key: "orbit", label: "Орбита", icon: "fa-moon", count: moons.length || null, html: tabOrbit },
      { key: "secret", label: "Тайное", icon: "fa-user-secret", html: tabSecret }],
    tab: opts.tab });
}

/** Список тел системы по зонам. */
export function bodiesListHTML(actor, isGM, sel, sysId = actor.id) {
  const bodies = actor.items.filter(i => i.type === "celestialBody" && !isStar(i));
  if (!bodies.length) return ixNote("Тела системы не занесены в каталог.");
  const byId = new Map(bodies.map(b => [b.id, b]));
  const isInCycle = b => {
    const seen = new Set([b.id]);
    let pid = b.system.parentId;
    while (pid && byId.has(pid)) {
      if (seen.has(pid)) return true;
      seen.add(pid);
      pid = byId.get(pid).system.parentId;
    }
    return false;
  };
  const zoneKey = b => (b.system.zone && ZONE_ORDER.includes(b.system.zone)) ? b.system.zone : "";
  const roots = bodies.filter(b => !byId.has(b.system.parentId) || isInCycle(b));
  const rootIds = new Set(roots.map(b => b.id));
  const shown = new Set();
  const rowFor = (b, indent = false) => {
    if (shown.has(b.id)) return "";
    shown.add(b.id);
    const mk = masked(b, isGM), s = b.system;
    const own = (isGM || s.scouted) ? ownerInfo(s) : null;
    const childBodies = bodies.filter(m => !rootIds.has(m.id) && m.system.parentId === b.id);
    const rowHtml = ixRow({
      icon: bodyIcon(b, isGM),
      name: `${indent ? "↳ " : ""}${esc(mk ? "Неопознанный сигнал" : b.name)}`,
      on: sel === b.id,
      data: { "sv-body": b.id, sys: sysId },
      meta: `${own ? `<i class="own-dot own-${own.key}"></i>` : ""}${esc(mk ? "" : (s.worldClass && (isGM || s.scouted) ? WORLD_CLASSES[s.worldClass] : BODY_TYPES[s.bodyType]?.label || ""))}${childBodies.length ? ` · ${childBodies.length}☾` : ""}`
    });
    return rowHtml + childBodies.map(k => rowFor(k, true)).join("");
  };
  const out = [];
  for (const z of [...ZONE_ORDER, ""]) {
    const zb = roots.filter(b => zoneKey(b) === z);
    if (!zb.length) continue;
    out.push(`<details class="ix-grp" open><summary>${z ? ZONES[z] : "Прочие орбиты"}<em>${zb.length}</em></summary>`);
    for (const b of zb) out.push(rowFor(b, false));
    out.push(`</details>`);
  }
  const stray = bodies.filter(b => !shown.has(b.id));
  if (stray.length) {
    out.push(`<details class="ix-grp" open><summary>Прочие орбиты<em>${stray.length}</em></summary>`);
    for (const b of stray) out.push(rowFor(b, false));
    out.push(`</details>`);
  }
  return out.join("");
}

/** Досье крупной пространственной зоны внутри звёздной системы. */
export function systemZoneDossierHTML(z, opts = {}) {
  const isGM = !!opts.isGM;
  const actor = opts.actor;
  const kCfg = SYSTEM_ZONE_KINDS[z.kind] || SYSTEM_ZONE_KINDS.nebula;
  const cols = resolveZoneColors(z);
  const shapeLabel = SYSTEM_ZONE_SHAPES[z.shape] || z.shape;
  const tierLabel = SYSTEM_ZONE_INTENSITIES[z.intensity] || `Уровень ${z.intensity}`;
  const crumbs = [
    { label: opts.sectorName || "Сектор", data: { act: "ix-home" } },
    { label: actor?.name || "Система", data: { act: "body-back" } }
  ];
  const acts = [
    { act: "body-back", icon: "fa-sun", label: "К системе" },
    isGM ? { act: "sys-zone-edit", icon: "fa-sliders", label: "Настроить", cls: "pri", data: { id: z.id } } : null,
    isGM ? { act: "sys-zone-hide", icon: z.hidden ? "fa-eye" : "fa-eye-slash", label: z.hidden ? "Показать" : "Скрыть", data: { id: z.id } } : null,
    isGM ? { act: "sys-zone-del", icon: "fa-trash", label: "Удалить", cls: "dan", data: { id: z.id } } : null
  ];
  const geomText = z.shape === "cloud"
    ? `Центр (${z.x}, ${z.z}) · Полуоси ${z.rx}×${z.rz} · Угол ${z.rot}°`
    : z.shape === "belt"
      ? `Орбитальное кольцо R = ${z.rIn}..${z.rOut} (360°)`
      : `Орбитальный сектор R = ${z.rIn}..${z.rOut} · ${z.aStart}°–${z.aEnd}°`;
  const tabMain = `
    <div class="sx-zone-banner" style="--zc:${cols.primaryHex};--zs:${cols.secondaryHex};--zr:${cols.rimHex}">
      <span class="sx-zb-ico">${esc(kCfg.icon)}</span>
      <div class="sx-zb-meta">
        <b>${esc(kCfg.label)}</b>
        <em>${esc(shapeLabel)} · ${esc(tierLabel)}</em>
      </div>
    </div>
    ${z.description ? `<div class="sx-desc">${esc(z.description)}</div>` : ""}
    ${ixSec("Игровые эффекты", `<div class="sx-star-rules">${esc(z.rules)}</div>`)}
    ${ixSec("Параметры области", `<div class="sv-kvs one">
      ${row("Геометрия", geomText)}
      ${row("Плотность", `${Math.round((z.density || 0.65) * 100)}%`)}
      ${row("Опасность", `${tierLabel} (${z.intensity}/3)`)}
    </div>`)}
    ${opts.inlineEditorHtml || ""}
    ${isGM && z.gmNotes ? `<div class="sx-secret-box"><h5><i class="fa-solid fa-user-secret"></i>Заметки Мастера</h5><div>${esc(z.gmNotes)}</div></div>` : ""}`;
  return ixFrame({
    key: "syszone",
    kind: "zone",
    crumbs,
    icon: `<span class="sx-zico-dot" style="--zc:${cols.primaryHex}">${esc(kCfg.icon)}</span>`,
    title: esc(z.name),
    sub: `${esc(kCfg.label)} · ${esc(tierLabel)}`,
    accent: cols.primaryHex,
    badges: [
      ixBadge(esc(shapeLabel), "", "fa-draw-polygon"),
      ixBadge(esc(tierLabel), z.intensity >= 3 ? "bad" : z.intensity === 2 ? "gold" : "ok", "fa-gauge-high"),
      isGM && z.hidden ? ixBadge("Скрыто от игроков", "dim", "fa-eye-slash") : ""
    ],
    acts,
    tabs: [{ key: "main", label: "Обзор", icon: "fa-scroll", html: tabMain }]
  });
}
