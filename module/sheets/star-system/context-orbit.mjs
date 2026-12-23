// module/sheets/star-system/context-orbit.mjs
// Подготовка view-model звёздной системы: группы звёзд, зоны орбит, досье тел, сводка ресурсов и шапка ssx.

import {
  impVisible, visibleImps, impTooltip, effRes, titheLabel, isLifeWorld,
  ownerInfo, bodySummary, resourceChips
} from "../../constants/star-view.mjs";
import { canComplete } from "../../apps/sector-system.mjs";
import { buildStarChart, resolveBodyArtImg } from "./context-chart.mjs";
import { starAnimSprite, STAR_FILTER } from "../../apps/sector/system-look.mjs";
import {
  BODY_TYPES, ZONES, STAR_CLASSES, SYSTEM_FEATURES,
  XENOS_SPECIES, RESOURCE_TYPES, RESOURCE_ICONS, INHABITANTS, IMP_CATEGORIES
} from "../../constants/star-system.mjs";
import { resolveStarAppearance } from "../../constants/star-appearance.mjs";
import {
  SYSTEM_ZONE_KINDS, SYSTEM_ZONE_SHAPES, SYSTEM_ZONE_INTENSITIES,
  visibleSystemZones, resolveZoneColors
} from "../../constants/system-zones.mjs";

// Цвет звезды по классу — для шапки и схемы орбит (как на карте сектора).
export const STAR_COLOR = Object.freeze({
  yellowDwarf: "#ffd65a", orangeDwarf: "#ffa04d", redDwarf: "#ff6a4d", whiteStar: "#f2f6ff", blueWhiteStar: "#b9dfff", yellowWhiteStar: "#fff1bd",
  blueGiant: "#7ab8ff", redGiant: "#ff5040", supergiant: "#ffe9a8", whiteDwarf: "#dfe8ff",
  neutronStar: "#82d4ee", pulsar: "#74dcf2", blackHole: "#e69a42",
  whiteHole: "#eef8ff", redHole: "#ff3348", greenStar: "#38f08c", violetStar: "#c062ff",
  darkStar: "#8c96c6", magnetar: "#5ca6ff", prismaticStar: "#7cf2e2", wolfRayet: "#3ce8e4",
  flareStar: "#e07828", protostar: "#ff7ad0", variable: "#ffcf7a"
});

const ZONE_ORDER = ["innerCauldron", "primaryBiosphere", "outerReaches"];

/** Заполняет контекст листа звёздной системы для Handlebars. */
export function buildStarSystemContext(sheet, context) {
  const actor = sheet.actor;
  const sys = actor.system;
  context.system  = sys;
  context.derived = sys.derived || {};
  const isGM = game.user.isGM;
  context.isGM = isGM;

  const currentRegion = String(sys.region || "").trim();
  const rawAtlas = game.settings?.get?.("warhammer-dbc", "sectorAtlas") || null;
  let atlasSubNames = [];
  if (rawAtlas && typeof rawAtlas === "object") {
    const candidates = [rawAtlas, ...Object.values(rawAtlas._extra || rawAtlas.atlases || {})].filter(a => a && typeof a === "object");
    const sectorLow = String(sys.sector || "").trim().toLowerCase();
    const matched = candidates.find(a => a.pos && Object.prototype.hasOwnProperty.call(a.pos, actor.id))
      || (sectorLow ? candidates.find(a => {
        const nm = String(a.sectors?.[0]?.name || a._primaryMeta?.name || a.name || "").trim().toLowerCase();
        return nm && nm === sectorLow;
      }) : null)
      || (candidates.length === 1 ? candidates[0] : null);
    if (Array.isArray(matched?.subsectors)) {
      atlasSubNames = matched.subsectors.map(s => String(s?.name || "").trim()).filter(Boolean);
    }
  }
  const baseRegions = atlasSubNames.length
    ? atlasSubNames
    : (game.settings.get("warhammer-dbc", "regions") || []).map(x => String(x || "").trim()).filter(Boolean);
  const regions = [...new Set(baseRegions)].sort((a, b) => a.localeCompare(b, "ru"));
  if (currentRegion && !regions.includes(currentRegion)) regions.unshift(currentRegion);
  context.regions = regions;

  const bodies = actor.items.filter(i => i.type === "celestialBody");
  const byId = new Map(bodies.map(b => [b.id, b]));
  const isStar = (b) => b.system.bodyType === "star";
  const childrenOf = (pid) => bodies
    .filter(b => !isStar(b) && (b.system.parentId || "") === pid)
    .sort((a, b) => a.name.localeCompare(b.name));

  const mk = (b, depth, parentName) => {
    const s = b.system || {};
    const scouted = isGM || !!s.scouted;
    const mask = !scouted && !!s.signal;
    const owner = scouted ? ownerInfo(s) : null;
    const hasSecret = !!(s.gmNotes || (s.defense && (s.defense.weapons || s.defense.garrison || s.defense.strength)));
    const showLore = isGM || !!s.revealed;
    const dossier = {
      blocked: !scouted,
      desc: scouted ? (s.description || "") : "",
      lore: (scouted && showLore) ? (s.gmNotes || "") : "",
      descDim: isGM && !s.scouted,
      loreDim: isGM && !s.revealed
    };
    const hasDossier = scouted ? !!(s.description || (showLore && s.gmNotes)) : false;
    const allImps = mask ? [] : (s.improvements || []);
    const eff = effRes(s, isGM ? allImps : visibleImps(s, false));
    const impChips = (isGM ? allImps : visibleImps(s, false)).map(im => {
      const cat = IMP_CATEGORIES[im.cat];
      return {
        name: im.name,
        catSvg: cat ? cat.svg : "",
        catLabel: cat ? cat.label : "",
        cat: im.cat || "",
        tip: impTooltip(im, cat),
        dim: isGM && !impVisible(im, false, s.scouted, s.revealed),
        flag: isGM && im.secret ? "🔒" : isGM && im.hidden ? "🕵" : ""
      };
    });
    const plState = isGM ? (!s.scouted ? "hidden" : (s.revealed ? "revealed" : "scouted")) : "";
    return {
      id: b.id, name: mask ? "Неопознанный сигнал" : b.name, depth, pad: depth * 18, isChild: depth > 0,
      bodyType: mask ? "signal" : (s.bodyType || "other"), ownerKey: owner?.key || "",
      moons: childrenOf(b.id).length,
      parentName: parentName || "",
      icon: mask ? "📡" : (BODY_TYPES[s.bodyType]?.icon || "•"),
      artImg: resolveBodyArtImg(b, mask),
      typeLabel: mask ? "неопознанный сигнал" : (BODY_TYPES[s.bodyType]?.label || s.bodyType),
      owner, presence: scouted ? (s.presence || "") : "",
      lifeWorld: scouted && isLifeWorld(s),
      tithe: scouted ? titheLabel(s) : "",
      impChips, plState,
      summary: scouted ? bodySummary(b, eff) : "",
      resChips: scouted ? resourceChips(eff) : [],
      scouted: !!s.scouted, unscouted: !scouted,
      hasDossier, dossier,
      hasSecret, revealed: !!s.revealed,
      showLock: isGM && hasSecret,
      showScout: isGM
    };
  };

  const renderedIds = new Set();
  const flatten = (b, depth, parentName, out, visited = new Set()) => {
    if (!b || visited.has(b.id)) return;
    visited.add(b.id);
    renderedIds.add(b.id);
    out.push(mk(b, depth, parentName));
    const nextParentName = (!isGM && b.system?.signal && !b.system?.scouted) ? "Неопознанный сигнал" : b.name;
    for (const c of childrenOf(b.id)) flatten(c, depth + 1, nextParentName, out, visited);
  };

  const buildZones = (orbiting) => {
    const zones = [];
    for (const z of [...ZONE_ORDER, ""]) {
      const zb = orbiting.filter(b => (b.system.zone || "") === z);
      if (!zb.length) continue;
      const rows = [];
      const visited = new Set();
      zb.forEach(b => flatten(b, 0, "", rows, visited));
      zones.push({ key: z, label: z ? ZONES[z] : "Прочие орбиты", rows });
    }
    return zones;
  };

  // Крупные внутренние пространственные зоны (радиационные пояса, туманности, пылевые облака, варп-марево)
  const visSysZones = visibleSystemZones(actor, isGM);
  context.systemZones = visSysZones.map(z => {
    const kCfg = SYSTEM_ZONE_KINDS[z.kind] || SYSTEM_ZONE_KINDS.nebula;
    const cols = resolveZoneColors(z);
    return {
      ...z,
      icon: kCfg.icon,
      kindLabel: kCfg.label,
      shortLabel: kCfg.short,
      shapeLabel: SYSTEM_ZONE_SHAPES[z.shape] || z.shape,
      tierLabel: SYSTEM_ZONE_INTENSITIES[z.intensity] || `Ур. ${z.intensity}`,
      colorHex: cols.primaryHex,
      rimHex: cols.rimHex
    };
  });

  // Группировка по звёздам (кратные звёзды → группы; планеты под своей звездой).
  const stars = bodies.filter(isStar);
  const groupsMap = new Map();
  for (const st of stars) {
    const gi = Number(st.system.starGroup) || 0;
    if (!groupsMap.has(gi)) groupsMap.set(gi, []);
    groupsMap.get(gi).push(st);
  }
  context.starGroups = [];
  for (const [gi, gstars] of [...groupsMap.entries()].sort((a, b) => a[0] - b[0])) {
    const starIds = new Set(gstars.map(s => s.id));
    const orbiting = bodies.filter(b => !isStar(b) && starIds.has(b.system.parentId || ""));
    const mappedStars = gstars.map(s => {
      const sc = s.system.starClass || "yellowDwarf";
      const app = resolveStarAppearance(s);
      return {
        id: s.id, name: s.name,
        classLabel: STAR_CLASSES[sc] || sc || "звезда",
        starClass: sc,
        starColorPreset: app.starColorPreset,
        starCustomColor: app.starCustomColor,
        starSize: app.starSize,
        sizeTier: app.sizeTier,
        sizeLabel: app.sizeLabel,
        hasExplicitSize: app.hasExplicitSize,
        hasCustomColor: app.hasCustomColor,
        customCssFilter: app.customCssFilter || "",
        chartSize: app.chartSize,
        color: app.hasCustomColor ? app.hex : (STAR_COLOR[sc] || "#ffd65a"),
        artImg: resolveBodyArtImg(s, false)
      };
    });
    const builtZones = buildZones(orbiting);
    context.starGroups.push({
      idx: gi,
      stars: mappedStars,
      note: gstars[0]?.system.orbitalFeatures || "",
      zones: builtZones,
      chart: buildStarChart(mappedStars, builtZones, `${actor.id || "sys"}-g${gi}`, gi === 0 ? visSysZones : [])
    });
  }
  if (!context.starGroups.length && visSysZones.length) {
    context.starGroups.push({
      idx: 0,
      stars: [],
      note: "",
      zones: [],
      chart: buildStarChart([], [], `${actor.id || "sys"}-g0`, visSysZones)
    });
  }

  // Орфаны: тела без звезды-родителя (ручные, потерянная орбита или циклические ссылки).
  const orphans = bodies.filter(b => !isStar(b) && (!b.system.parentId || !byId.has(b.system.parentId)));
  context.orphanZones = orphans.length ? buildZones(orphans) : [];
  const cyclicOrphans = bodies.filter(b => !isStar(b) && !renderedIds.has(b.id));
  if (cyclicOrphans.length) context.orphanZones.push(...buildZones(cyclicOrphans));

  const active = sys.systemFeatures || [];
  context.featureOptions = Object.entries(SYSTEM_FEATURES).map(([key, label]) => ({ key, label, active: active.includes(key) }));

  const inh = isGM ? (sys.inhabitants || []) : (sys.inhabitants || []).filter(k => k !== "heretics");
  context.inhabitantLabels = inh.map(k => INHABITANTS[k]).filter(Boolean).join(", ");
  context.xenosLabel = sys.xenosSpecies ? (XENOS_SPECIES[sys.xenosSpecies] || sys.xenosSpecies) : "";

  let counts;
  let visHabCount = 0;
  if (isGM) {
    counts = context.derived.counts || {};
    visHabCount = context.derived.habitable ?? 0;
  } else {
    counts = {};
    for (const b of bodies) {
      const bs = b.system || {};
      const maskedSig = !bs.scouted && !!bs.signal;
      const bt = maskedSig ? "signal" : (bs.bodyType || "other");
      counts[bt] = (counts[bt] || 0) + 1;
      if (bs.scouted && isLifeWorld(bs)) visHabCount++;
    }
  }
  context.typeCounts = Object.entries(counts).map(([k, v]) => ({
    icon: k === "signal" ? "📡" : (BODY_TYPES[k]?.icon || "•"),
    label: k === "signal" ? "Неопознанный сигнал" : (BODY_TYPES[k]?.label || k),
    count: v
  }));

  const resBodies = bodies.filter(b => isGM || b.system.scouted);
  const sum = {};
  for (const b of resBodies) {
    const r = effRes(b.system, visibleImps(b.system, isGM));
    for (const k of Object.keys(RESOURCE_TYPES)) sum[k] = (sum[k] || 0) + (Number(r[k]) || 0);
  }
  context.resourceSummary = Object.entries(RESOURCE_TYPES)
    .filter(([k]) => Number(sum[k]) > 0)
    .map(([k, v]) => ({ label: v.label, value: sum[k], icon: RESOURCE_ICONS[k] || "" }));

  context.hasJournal = !!sys.journalUuid;

  const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const firstStar = stars[0];
  const der = context.derived;
  const rawActorImg = String(actor.img || "").trim();
  const isDefaultActorImg = !rawActorImg || /mystery-man\.svg|actor-icons\/|icons\/svg\/|\/star\/star-(?:warp|sun)\.webp$/i.test(rawActorImg);
  const firstSc = firstStar?.system.starClass || "yellowDwarf";
  const firstApp = resolveStarAppearance(firstStar || { system: { bodyType: "star", starClass: firstSc } });
  const reliqImg = isDefaultActorImg
    ? starAnimSprite(firstSc)
    : rawActorImg;
  const reliqFilter = isDefaultActorImg
    ? (firstApp.customCssFilter || (STAR_FILTER[firstSc] && STAR_FILTER[firstSc] !== "none" ? STAR_FILTER[firstSc] : ""))
    : "";
  context.ssx = {
    color: firstApp.hasCustomColor ? firstApp.hex : (STAR_COLOR[firstSc] || "#ffd65a"),
    reliqImg,
    reliqFilter,
    starLabel: STAR_CLASSES[firstStar?.system.starClass] || "",
    starSizeTag: firstStar ? `Размер ${firstApp.sizeTier}/10` : "",
    binary: stars.length > 1,
    discovered: (actor.ownership?.default ?? 0) >= L.OBSERVER,
    prot: !!sys.inProtectorate,
    total: der.total ?? bodies.length, stars: der.stars ?? stars.length, habitable: visHabCount,
    scouted: bodies.filter(b => b.system.scouted && !isStar(b)).length,
    bodiesNoStar: bodies.filter(b => !isStar(b)).length,
    inhabitants: inh.map(k => ({ key: k, label: INHABITANTS[k] })).filter(x => x.label),
    features: (sys.systemFeatures || []).map(k => SYSTEM_FEATURES[k]).filter(Boolean),
    canComplete: isGM && canComplete(actor)
  };
  return context;
}
