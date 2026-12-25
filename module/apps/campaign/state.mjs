// module/apps/campaign/state.mjs
// Чистая нормализация состояния «Штаба Кампании», расчёт геометрии радиальной Свиты,
// сводки Скрытности и тактико-стратегических метрик Фронта (100% тестируемо в Node).

import {
  CAMPAIGN_MODES, CAMPAIGN_STATUSES, OPERATION_STATUSES, UNIT_ECHELONS, UNIT_STATUSES,
  CASE_STATUSES, CASE_PRIORITIES, NOTE_TAGS, MEMBER_STATUSES,
  getCampaignModeDef, defaultCampaignState, stealthBandFor, loyaltyBandFor
} from "../../constants/campaign-modes.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round1 = (v) => Math.round(v * 10) / 10;
const rid = () => globalThis.foundry?.utils?.randomID?.() || ("c" + Math.random().toString(36).slice(2, 10));

export const RADIAL_VIEWBOX = 600;
export const RADIAL_CX = 300;
export const RADIAL_CY = 300;
export const RADIAL_MAX_RADIUS = 246;

/**
 * Ограничивает пользовательскую позицию профиля на радиальной Астролябии
 * кругом радиуса RADIAL_MAX_RADIUS вокруг центра (300, 300), чтобы медальон и шильдик
 * не уходили за кованую раму при любом масштабе окна.
 */
export function clampRadialPos(x, y, maxRadius = RADIAL_MAX_RADIUS) {
  const rx = Number(x);
  const ry = Number(y);
  if (!Number.isFinite(rx) || !Number.isFinite(ry)) return { x: RADIAL_CX, y: RADIAL_CY };
  const dx = rx - RADIAL_CX;
  const dy = ry - RADIAL_CY;
  const dist = Math.hypot(dx, dy);
  if (dist > maxRadius && dist > 0) {
    const scale = maxRadius / dist;
    return {
      x: round1(RADIAL_CX + dx * scale),
      y: round1(RADIAL_CY + dy * scale)
    };
  }
  return { x: round1(rx), y: round1(ry) };
}

/** Привязка к ближайшей орбите (центр / внутреннее / внешнее кольцо) при перетаскивании с Shift. */
export function snapRadialPosToOrbit(x, y, { rInner = 142, rOuter = 218 } = {}) {
  const clamped = clampRadialPos(x, y);
  const dx = clamped.x - RADIAL_CX;
  const dy = clamped.y - RADIAL_CY;
  const dist = Math.hypot(dx, dy);
  if (dist < 42) return { x: RADIAL_CX, y: RADIAL_CY };
  const candidates = [Number(rInner) || 142, Number(rOuter) || 218];
  let bestR = candidates[0];
  let bestDiff = Math.abs(dist - bestR);
  for (const r of candidates) {
    const d = Math.abs(dist - r);
    if (d < bestDiff) { bestDiff = d; bestR = r; }
  }
  const angle = Math.atan2(dy, dx);
  return clampRadialPos(RADIAL_CX + Math.cos(angle) * bestR, RADIAL_CY + Math.sin(angle) * bestR);
}

function parseCustomRadialPos(m) {
  if (!m || m.posX === null || m.posX === undefined || m.posX === ""
    || m.posY === null || m.posY === undefined || m.posY === "") return null;
  const x = Number(m.posX);
  const y = Number(m.posY);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return clampRadialPos(x, y);
}
const str = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const text = (v, max = 3000) => String(v ?? "").slice(0, max);
const strList = (arr, maxItems = 12, maxLen = 240) => Array.isArray(arr)
  ? arr.map(x => str(x, maxLen)).filter(Boolean).slice(0, maxItems)
  : [];

export function getActiveCampaignMode(protState) {
  const key = protState?.campaign?.mode;
  return CAMPAIGN_MODES[key] ? key : "rogueTrader";
}

export function getActiveCampaignModeMeta(protState) {
  return getCampaignModeDef(getActiveCampaignMode(protState));
}

export function normalizeCampaignState(raw = null) {
  const modeKey = CAMPAIGN_MODES[raw?.mode] ? raw.mode : "rogueTrader";
  const def = getCampaignModeDef(modeKey);
  const base = defaultCampaignState(modeKey);
  if (!raw || typeof raw !== "object") return base;

  const rp = (raw.profile && typeof raw.profile === "object") ? raw.profile : {};
  const profile = {
    name: str(rp.name, 140),
    subtitle: str(rp.subtitle, 160),
    motto: str(rp.motto, 200),
    crest: str(rp.crest, 1024),
    subChoice: str(rp.subChoice ?? base.profile.subChoice, 120),
    currentSystemId: str(rp.currentSystemId, 48),
    currentPlanet: str(rp.currentPlanet, 120),
    currentObjective: text(rp.currentObjective, 1000).trim(),
    powerRating: clamp(Math.round(Number(rp.powerRating ?? base.profile.powerRating) || 0), 0, 200),
    spoils: Math.max(0, Math.round(Number(rp.spoils ?? 0) || 0))
  };

  const rr = (raw.retinue && typeof raw.retinue === "object") ? raw.retinue : {};
  const rs = (rr.superior && typeof rr.superior === "object") ? rr.superior : {};
  const superior = {
    name: str(rs.name, 120),
    title: str(rs.title ?? base.retinue.superior.title, 120),
    role: str(rs.role ?? base.retinue.superior.role, 100),
    zone: str(rs.zone ?? base.retinue.superior.zone, 200),
    img: str(rs.img, 1024),
    actorId: str(rs.actorId, 48),
    note: text(rs.note, 1600)
  };
  const members = Array.isArray(rr.members)
    ? rr.members.filter(m => m && typeof m === "object").slice(0, 40).map(m => {
        const ring = (m.ring === "center" || m.ring === "inner" || m.ring === "outer") ? m.ring : "inner";
        const maxStr = Math.max(1, Math.round(Number(m.maxStrength ?? 10) || 10));
        const customPos = parseCustomRadialPos(m);
        return {
          id: str(m.id, 48) || rid(),
          name: str(m.name, 120) || "Участник Свиты",
          title: str(m.title, 120),
          role: str(m.role, 100),
          zone: str(m.zone, 220),
          ring,
          parentId: str(m.parentId, 48),
          actorId: str(m.actorId, 48),
          img: str(m.img, 1024),
          status: MEMBER_STATUSES[m.status] ? m.status : "active",
          strength: clamp(Math.round(Number(m.strength ?? maxStr) || 0), 0, maxStr),
          maxStrength: maxStr,
          loyalty: clamp(Math.round(Number(m.loyalty ?? 75) || 0), 0, 100),
          planetStealth: clamp(Math.round(Number(m.planetStealth ?? 80) || 0), 0, 100),
          sectorStealth: clamp(Math.round(Number(m.sectorStealth ?? 90) || 0), 0, 100),
          coverIdentity: str(m.coverIdentity, 160),
          posX: customPos ? customPos.x : null,
          posY: customPos ? customPos.y : null,
          note: text(m.note, 1800),
          gmNote: text(m.gmNote, 1400)
        };
      })
    : [];
  const retinue = {
    showSuperior: rr.showSuperior !== undefined ? Boolean(rr.showSuperior) : base.retinue.showSuperior,
    viewMode: rr.viewMode === "hierarchy" ? "hierarchy" : "radial",
    superior,
    members
  };

  const rw = (raw.warfront && typeof raw.warfront === "object") ? raw.warfront : {};
  const logistics = {};
  const axes = def.logisticsAxes || CAMPAIGN_MODES.guard.logisticsAxes;
  const rawLog = (rw.logistics && typeof rw.logistics === "object") ? rw.logistics : {};
  // Сохраняем все существующие оси (чтобы переключение режима не стирало чужие ключи) + гарантируем текущие.
  for (const [k, v] of Object.entries(rawLog)) {
    if (!v || typeof v !== "object") continue;
    logistics[str(k, 40)] = {
      value: clamp(Math.round(Number(v.value ?? 75) || 0), 0, 100),
      trend: clamp(Math.round(Number(v.trend ?? 0) || 0), -50, 50),
      note: str(v.note, 300)
    };
  }
  for (const ax of axes) {
    if (!logistics[ax.key]) logistics[ax.key] = { value: 75, trend: 0, note: "" };
  }

  const campaigns = Array.isArray(rw.campaigns)
    ? rw.campaigns.filter(c => c && typeof c === "object").slice(0, 40).map(c => ({
        id: str(c.id, 48) || rid(),
        name: str(c.name, 140) || "Боевая кампания",
        systemId: str(c.systemId, 48),
        planetName: str(c.planetName, 120),
        status: CAMPAIGN_STATUSES[c.status] ? c.status : "stalemate",
        progress: clamp(Math.round(Number(c.progress ?? 0) || 0), -100, 100),
        summary: text(c.summary, 2000),
        victoryReasons: strList(c.victoryReasons, 10, 260),
        defeatReasons: strList(c.defeatReasons, 10, 260),
        gmNote: text(c.gmNote, 1400)
      }))
    : [];

  const units = Array.isArray(rw.units)
    ? rw.units.filter(u => u && typeof u === "object").slice(0, 60).map(u => {
        const maxStr = Math.max(1, Math.round(Number(u.maxStrength ?? 100) || 100));
        return {
          id: str(u.id, 48) || rid(),
          name: str(u.name, 140) || "Подразделение",
          echelon: UNIT_ECHELONS[u.echelon] ? u.echelon : "regiment",
          parentId: str(u.parentId, 48),
          commander: str(u.commander, 120),
          systemId: str(u.systemId, 48),
          strength: clamp(Math.round(Number(u.strength ?? maxStr) || 0), 0, maxStr),
          maxStrength: maxStr,
          readiness: clamp(Math.round(Number(u.readiness ?? 85) || 0), 0, 100),
          morale: clamp(Math.round(Number(u.morale ?? u.readiness ?? 85) || 0), 0, 100),
          status: UNIT_STATUSES[u.status] ? u.status : "ready",
          note: text(u.note, 1400)
        };
      })
    : [];

  const operations = Array.isArray(rw.operations)
    ? rw.operations.filter(o => o && typeof o === "object").slice(0, 60).map(o => ({
        id: str(o.id, 48) || rid(),
        name: str(o.name, 140) || "Операция",
        campaignId: str(o.campaignId, 48),
        systemId: str(o.systemId, 48),
        unitId: str(o.unitId, 48),
        status: OPERATION_STATUSES[o.status] ? o.status : "active",
        objective: text(o.objective, 1200),
        outcomeReason: text(o.outcomeReason, 1000),
        note: text(o.note, 1400),
        gmNote: text(o.gmNote, 1200)
      }))
    : [];

  const enemies = Array.isArray(rw.enemies)
    ? rw.enemies.filter(e => e && typeof e === "object").slice(0, 60).map(e => ({
        id: str(e.id, 48) || rid(),
        name: str(e.name, 140) || "Противник",
        faction: str(e.faction, 120),
        threat: clamp(Math.round(Number(e.threat ?? 3) || 3), 1, 6),
        systemId: str(e.systemId, 48),
        strength: str(e.strength, 160),
        img: str(e.img, 1024),
        tactics: text(e.tactics, 1600),
        weaknesses: text(e.weaknesses, 1600),
        desc: text(e.desc, 4000),
        gmNote: text(e.gmNote, 1600)
      }))
    : [];

  const ri = (raw.inquisition && typeof raw.inquisition === "object") ? raw.inquisition : {};
  const stealthLog = Array.isArray(ri.stealthLog)
    ? ri.stealthLog.filter(l => l && typeof l === "object").slice(0, 30).map(l => ({
        id: str(l.id, 48) || rid(),
        at: Number(l.at) || 0,
        scope: str(l.scope, 80) || "Планета",
        delta: clamp(Math.round(Number(l.delta) || 0), -100, 100),
        reason: str(l.reason, 260)
      }))
    : [];

  const EVIDENCE_KIND_SET = new Set(["clue", "suspect", "location", "doc"]);
  const EVIDENCE_STATUS_SET = new Set(["lead", "verified", "compromised"]);
  const normalizeEvidence = (rawList) => Array.isArray(rawList)
    ? rawList.filter(e => e && typeof e === "object").map(e => {
        const eid = str(e.id, 48) || rid();
        const linked = Array.isArray(e.linkedIds)
          ? [...new Set(e.linkedIds.map(x => str(x, 48)).filter(x => x && x !== eid))]
          : [];
        return {
          id: eid,
          title: str(e.title, 160) || "Улика",
          kind: EVIDENCE_KIND_SET.has(e.kind) ? e.kind : "clue",
          linkUuid: str(e.linkUuid, 160),
          linkLabel: str(e.linkLabel, 140),
          status: EVIDENCE_STATUS_SET.has(e.status) ? e.status : "lead",
          linkedIds: linked,
          note: text(e.note, 1600)
        };
      })
    : [];

  const cases = Array.isArray(ri.cases)
    ? ri.cases.filter(c => c && typeof c === "object").map(c => ({
        id: str(c.id, 48) || rid(),
        title: str(c.title, 160) || "Дело",
        isMain: Boolean(c.isMain),
        status: CASE_STATUSES[c.status] ? c.status : "active",
        priority: CASE_PRIORITIES[c.priority] ? c.priority : "normal",
        systemId: str(c.systemId, 48),
        planetName: str(c.planetName, 120),
        leadAgentId: str(c.leadAgentId, 48),
        summary: text(c.summary, 2400),
        clues: text(c.clues, 2000),
        evidence: normalizeEvidence(c.evidence),
        gmNote: text(c.gmNote, 1600)
      }))
    : [];

  const notes = Array.isArray(ri.notes)
    ? ri.notes.filter(n => n && typeof n === "object").map(n => ({
        id: str(n.id, 48) || rid(),
        title: str(n.title, 160) || "Заметка",
        tag: NOTE_TAGS[n.tag] ? n.tag : "clue",
        caseId: str(n.caseId, 48),
        systemId: str(n.systemId, 48),
        author: str(n.author, 80),
        body: text(n.body, 3000),
        gmOnly: Boolean(n.gmOnly),
        at: Number(n.at) || 0
      }))
    : [];

  const modeVault = {};
  if (raw.modeVault && typeof raw.modeVault === "object") {
    for (const [k, snap] of Object.entries(raw.modeVault)) {
      if (!CAMPAIGN_MODES[k] || !snap || typeof snap !== "object") continue;
      // Рекурсивно нормализуем без вложенного modeVault
      const cleaned = normalizeCampaignState({ ...snap, mode: k, modeVault: null });
      modeVault[k] = {
        profile: cleaned.profile,
        retinue: cleaned.retinue,
        warfront: cleaned.warfront,
        inquisition: cleaned.inquisition
      };
    }
  }

  return {
    mode: modeKey,
    profile,
    retinue,
    warfront: { campaigns, logistics, units, operations, enemies },
    inquisition: {
      groupPlanetStealth: clamp(Math.round(Number(ri.groupPlanetStealth ?? 80) || 0), 0, 100),
      groupSectorStealth: clamp(Math.round(Number(ri.groupSectorStealth ?? 90) || 0), 0, 100),
      stealthLog,
      cases,
      notes
    },
    modeVault
  };
}

/**
 * Безопасное переключение режима кампании: сохраняет текущий режим в `modeVault[curMode]`
 * и восстанавливает данные `nextMode` из `modeVault[nextMode]` (или создаёт чистый слот),
 * чтобы переключение режимов и загрузка шаблонов никогда не затирали данные других фракций.
 */
export function switchCampaignMode(rawCampaign, nextModeKey) {
  const cur = normalizeCampaignState(rawCampaign);
  const nextKey = CAMPAIGN_MODES[nextModeKey] ? nextModeKey : "rogueTrader";
  if (cur.mode === nextKey) return cur;

  const vault = { ...(cur.modeVault || {}) };
  vault[cur.mode] = {
    profile: structuredClone(cur.profile),
    retinue: structuredClone(cur.retinue),
    warfront: structuredClone(cur.warfront),
    inquisition: structuredClone(cur.inquisition)
  };

  const saved = vault[nextKey];
  const base = saved
    ? normalizeCampaignState({ ...saved, mode: nextKey, modeVault: null })
    : defaultCampaignState(nextKey);

  return {
    mode: nextKey,
    profile: base.profile,
    retinue: base.retinue,
    warfront: base.warfront,
    inquisition: base.inquisition,
    modeVault: vault
  };
}

/**
 * Вычисляет координаты узлов и SVG-лучей для интерактивного радиального меню Свиты (600×600 viewBox).
 * Автоматически балансирует внутреннее (<= 7 узлов) и внешнее кольца без наложений.
 */
export function computeRadialLayout(retinue) {
  const members = Array.isArray(retinue?.members) ? retinue.members : [];
  const cx = 300;
  const cy = 300;
  const rOuter = 218;

  let center = members.find(m => m.ring === "center") || null;
  const others = members.filter(m => m !== center);
  if (!center && others.length) {
    center = others.shift();
  }

  let inner = others.filter(m => m.ring === "inner" || m.ring === "center");
  let outer = others.filter(m => m.ring === "outer");

  // Если во внутреннем кольце > 7 узлов, переносим лишние на внешнее ради читаемости
  if (inner.length > 7) {
    outer = [...inner.slice(7), ...outer];
    inner = inner.slice(0, 7);
  }

  // Если внешнего кольца нет — раздвигаем внутреннее по всему пространству астролябии, чтобы плашки не касались центра
  const rInner = outer.length > 0 ? 142 : 174;

  const nodes = [];
  const edges = [];
  const posById = new Map();

  const makeNode = (m, ringName, autoX, autoY) => {
    const custom = parseCustomRadialPos(m);
    const x = custom ? custom.x : autoX;
    const y = custom ? custom.y : autoY;
    return {
      member: m,
      ring: ringName,
      x, y,
      autoX, autoY,
      hasCustomPos: Boolean(custom),
      xPct: Math.round((x / RADIAL_VIEWBOX) * 1000) / 10,
      yPct: Math.round((y / RADIAL_VIEWBOX) * 1000) / 10
    };
  };

  if (center) {
    const cNode = makeNode(center, "center", cx, cy);
    nodes.push(cNode);
    posById.set(center.id, cNode);
  }

  const innerAnglesRad = [];
  const placeRing = (list, radius, ringName, startDeg) => {
    const n = list.length;
    if (!n) return;
    const step = (Math.PI * 2) / n;
    const baseRad = (startDeg * Math.PI) / 180;
    list.forEach((m, idx) => {
      const a = baseRad + idx * step;
      if (ringName === "inner") innerAnglesRad.push(a);
      const autoX = round1(cx + Math.cos(a) * radius);
      const autoY = round1(cy + Math.sin(a) * radius);
      const node = makeNode(m, ringName, autoX, autoY);
      nodes.push(node);
      posById.set(m.id, node);
    });
  };

  placeRing(inner, rInner, "inner", -90);
  // Подбираем стартовый угол внешнего кольца с максимальным угловым зазором до лучей внутреннего
  // (для чётного числа внутренних узлов совпадает с классическим −90 + 180/N, а для нечётного,
  // например 5+2, исключает прямое совпадение луча на противоположной стороне орбиты).
  let outerStartDeg = inner.length ? (-90 + 180 / inner.length) : -90;
  if (inner.length > 0 && outer.length > 0) {
    const outerStep = (Math.PI * 2) / outer.length;
    const minGapFor = (deg) => {
      const base = (deg * Math.PI) / 180;
      let minGap = Infinity;
      for (let i = 0; i < outer.length; i++) {
        const oa = base + i * outerStep;
        for (const ia of innerAnglesRad) {
          let d = Math.abs((oa - ia) % (Math.PI * 2));
          if (d > Math.PI) d = Math.PI * 2 - d;
          if (d < minGap) minGap = d;
        }
      }
      return minGap;
    };
    let bestDeg = outerStartDeg;
    let bestGap = minGapFor(outerStartDeg);
    const span = 360 / outer.length;
    for (let s = 0; s < 72; s++) {
      const cand = -90 + (s / 72) * span;
      const gap = minGapFor(cand);
      if (gap > bestGap + 1e-4) { bestGap = gap; bestDeg = cand; }
    }
    outerStartDeg = bestDeg;
  }
  placeRing(outer, rOuter, "outer", outerStartDeg);

  for (const node of nodes) {
    if (node.ring === "center") continue;
    const parentPos = (node.member.parentId && posById.get(node.member.parentId))
      || (center ? posById.get(center.id) : null);
    if (parentPos && parentPos !== node) {
      edges.push({
        fromId: parentPos.member.id,
        toId: node.member.id,
        x1: parentPos.x, y1: parentPos.y,
        x2: node.x, y2: node.y,
        kind: node.ring === "outer" && parentPos.ring === "inner" ? "branch" : "spoke"
      });
    }
  }

  return {
    cx, cy, rInner, rOuter,
    hasInner: inner.length > 0,
    hasOuter: outer.length > 0,
    hasCustomPositions: nodes.some(n => n.hasCustomPos),
    center,
    nodes,
    edges
  };
}

/** Сводка Скрытности для Инквизиции / Арлекинов / Ковена: группа + агенты + слабое звено. */
export function computeStealthSummary(inquisition, members = []) {
  const gp = clamp(Math.round(Number(inquisition?.groupPlanetStealth ?? 80) || 0), 0, 100);
  const gs = clamp(Math.round(Number(inquisition?.groupSectorStealth ?? 90) || 0), 0, 100);
  const activeAgents = (Array.isArray(members) ? members : []).filter(m => m.status !== "kia");
  const avgAgentPlanet = activeAgents.length
    ? Math.round(activeAgents.reduce((s, m) => s + clamp(Number(m.planetStealth ?? 80), 0, 100), 0) / activeAgents.length)
    : gp;
  const avgAgentSector = activeAgents.length
    ? Math.round(activeAgents.reduce((s, m) => s + clamp(Number(m.sectorStealth ?? 90), 0, 100), 0) / activeAgents.length)
    : gs;

  let weakestAgent = null;
  let weakestVal = 101;
  for (const m of activeAgents) {
    const lo = Math.min(clamp(Number(m.planetStealth ?? 80), 0, 100), clamp(Number(m.sectorStealth ?? 90), 0, 100));
    if (lo < weakestVal) {
      weakestVal = lo;
      weakestAgent = m;
    }
  }

  return {
    groupPlanet: gp,
    groupSector: gs,
    planetBand: stealthBandFor(gp),
    sectorBand: stealthBandFor(gs),
    avgAgentPlanet,
    avgAgentSector,
    weakestAgent: weakestAgent && weakestVal < 55 ? { member: weakestAgent, value: weakestVal, band: stealthBandFor(weakestVal) } : null,
    compromisedCount: activeAgents.filter(m => Math.min(m.planetStealth, m.sectorStealth) < 30).length
  };
}

/** Тактико-стратегическая сводка Фронта (Гвардия / Астартес / Мир-Корабль / Кабал). */
export function computeWarfrontSummary(warfront, modeDef = CAMPAIGN_MODES.guard) {
  const camps = Array.isArray(warfront?.campaigns) ? warfront.campaigns : [];
  const units = Array.isArray(warfront?.units) ? warfront.units : [];
  const ops   = Array.isArray(warfront?.operations) ? warfront.operations : [];
  const enemies = Array.isArray(warfront?.enemies) ? warfront.enemies : [];
  const axes  = modeDef?.logisticsAxes || CAMPAIGN_MODES.guard.logisticsAxes;

  const wins = camps.filter(c => c.status === "victory" || c.status === "advancing").length;
  const losses = camps.filter(c => c.status === "defeat" || c.status === "retreating").length;
  const avgProgress = camps.length
    ? Math.round(camps.reduce((s, c) => s + (Number(c.progress) || 0), 0) / camps.length)
    : 0;

  let totalStr = 0;
  let totalMax = 0;
  for (const u of units) {
    totalStr += Math.max(0, Number(u.strength) || 0);
    totalMax += Math.max(1, Number(u.maxStrength) || 1);
  }
  const strengthPct = totalMax > 0 ? Math.round((totalStr / totalMax) * 100) : 100;

  const logEntries = axes.map(ax => {
    const st = warfront?.logistics?.[ax.key] || { value: 75, trend: 0, note: "" };
    const val = clamp(Math.round(Number(st.value ?? 75) || 0), 0, 100);
    const tone = val >= 75 ? "ok" : val >= 45 ? "warn" : "bad";
    return { ...ax, value: val, trend: Number(st.trend) || 0, note: st.note || "", tone };
  });
  const avgLogistics = logEntries.length
    ? Math.round(logEntries.reduce((s, l) => s + l.value, 0) / logEntries.length)
    : 75;
  const criticalLogistics = logEntries.filter(l => l.value < 40);

  return {
    campaignCount: camps.length,
    wins,
    losses,
    avgProgress,
    unitCount: units.length,
    totalStrength: totalStr,
    totalMaxStrength: totalMax,
    strengthPct,
    activeOps: ops.filter(o => o.status === "active").length,
    enemyCount: enemies.length,
    logEntries,
    avgLogistics,
    criticalLogistics
  };
}

/** Разрешить портрет и имя участника Свиты с учётом живого актёра Foundry (если привязан). */
export function resolveRetinueMemberDisplay(member, actorsCollection = globalThis.game?.actors) {
  const actor = (member?.actorId && actorsCollection?.get) ? actorsCollection.get(member.actorId) : null;
  return {
    actor,
    name: member?.name || actor?.name || "Участник Свиты",
    img: member?.img || actor?.prototypeToken?.texture?.src || actor?.img || "",
    canOpenActor: Boolean(actor && (globalThis.game?.user?.isGM || actor.visible !== false)),
    loyaltyBand: loyaltyBandFor(member?.loyalty ?? 75),
    planetBand: stealthBandFor(member?.planetStealth ?? 80),
    sectorBand: stealthBandFor(member?.sectorStealth ?? 90)
  };
}
