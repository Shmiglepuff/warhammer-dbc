// module/apps/nexus/context.mjs
// Построение контекста шаблона и HTML-подсказки токенов для окна «Нексус Сцен».

import { veilTotal, veilLevelInfo } from "../../constants/veil.mjs";
import {
  sceneGroups, sceneNexus, normalizeVeil, normalizeNightTerror,
  isNexusSubgroupControlsOn, isNexusNightTerrorOn, isShipMapGroup
} from "../../constants/scene-nexus.mjs";
import {
  SHIP_MAP_SPEEDS, SHIP_MAP_SPEED_ORDER,
  SHIP_MAP_ALERTS, SHIP_MAP_ALERT_ORDER,
  normalizeShipMap, normalizeSpeedKey, resolveShipMapImage, isStationHull,
  inferDeckTier, deckColorForTier, computeShipTransit, resolvePartySpeedProfile,
  formatTransitMinutes, formatTierDelta
} from "../../constants/ship-map.mjs";
import { resolveTeleportTokens } from "./teleport.mjs";
import { esc } from "../../helpers/html.mjs";

const NIGHT_LIGHT_SHORT = { bright: "Яркий", normal: "Свет", dim: "Полутьма", dark: "Тьма" };
const VIDEO_SRC_RE = /\.(?:webm|mp4|m4v|ogv)(?:[?#].*)?$/i;

/**
 * Возвращает чёткое превью сцены: предпочитает исходный 2K/HD-фон (`background.src`)
 * вместо крошечной размытой миниатюры Foundry (`sc.thumb` 300×100), оставляя `sc.thumb`
 * только для видео-фонов (.webm/.mp4) или сцен без изображения.
 */
function sceneCardThumb(sc) {
  if (!sc) return "";
  const lvlBg = sc.levels?.get?.(sc.initialLevel)?.background?.src || sc.levels?.contents?.[0]?.background?.src;
  const bg = String(lvlBg || sc.background?.src || "").trim();
  if (bg && !VIDEO_SRC_RE.test(bg)) return bg;
  return sc.thumb || bg || "";
}

function buildNightSummary(raw) {
  const n = normalizeNightTerror(raw);
  return {
    nightTerror: n.terror,
    nightLight: n.light,
    nightLightLabel: NIGHT_LIGHT_SHORT[n.light] || "Свет",
    nightIsDark: n.light === "dark",
    nightShowFear: Boolean(n.showFear),
    nightHot: n.terror >= 3 || n.light === "dark"
  };
}

function buildShipTelemetry(actorId) {
  if (!actorId) return null;
  const act = game.actors?.get?.(actorId);
  if (!act || act.type !== "ship") return null;
  const sys = act.system || {};
  const d = sys.derived || {};
  const hullCur = sys.hullIntegrity?.value ?? sys.hull?.value ?? "—";
  const hullMax = (Number(d.hullIntegrityMax) > 0 ? d.hullIntegrityMax : null)
    ?? (Number(sys.hullIntegrity?.max) > 0 ? sys.hullIntegrity.max : null)
    ?? sys.hull?.max ?? "—";
  const shBase = Number.isFinite(Number(d.voidShieldsBase)) ? Number(d.voidShieldsBase) : null;
  const shCur = Number.isFinite(Number(d.chars?.voidShields)) ? Number(d.chars.voidShields)
    : (shBase ?? sys.voidShields?.value ?? sys.shields?.value ?? "—");
  const shMax = shBase ?? sys.voidShields?.max ?? sys.shields?.max ?? shCur;
  const crew = sys.crew?.population ?? sys.crew?.value ?? sys.population?.value ?? "—";
  const morale = sys.crew?.morale ?? sys.morale?.value ?? "—";
  return {
    id: act.id,
    name: act.name,
    hull: `${hullCur}/${hullMax}`,
    shields: `${shCur}/${shMax}`,
    crew: typeof crew === "number" ? `${crew}%` : String(crew),
    morale: typeof morale === "number" ? `${morale}%` : String(morale)
  };
}

function buildShipMapContext(g, st = {}, { isGM, editMode = false, curId, activeId, presence, matchesFilter }) {
  const sm = normalizeShipMap(g.shipMap);
  const isStation = isStationHull(sm);
  const subs = Array.isArray(g.subgroups) ? g.subgroups : [];
  const activeDeck = String(st.deckSubId || "");
  const activeSpeed = normalizeSpeedKey(st.speed || sm.defaultSpeed);
  const alertMode = sm.alertMode;
  const showGrid = st.showGrid !== undefined ? Boolean(st.showGrid) : sm.showGrid;
  const showLabels = st.showLabels !== undefined ? Boolean(st.showLabels) : sm.showLabels;
  const panelTab = st.panelTab === "all" ? "all" : "sector";
  const drawerOpen = Boolean(st.drawerOpen);
  const canEditMap = Boolean(isGM && (editMode || st.localEdit));
  const inspQuery = String(st.inspQuery || "");

  const { tokens: activeTokens, auto: autoToken } = resolveTeleportTokens();
  const canTeleport = activeTokens.length > 0;
  const party = resolvePartySpeedProfile(activeTokens, activeSpeed);
  const showPaceBadge = Boolean(party.mixedParty || activeTokens.length > 0);
  const partyTooltip = party.mixedParty
    ? `Смешанный отряд: пеший темп ограничивается самым медленным участником (${party.slowestName}, ${party.kmh} км/ч). На маглеве / лифте вся группа едет с равной скоростью.`
    : (activeTokens.length > 0
      ? `Рассчитано автоматически по ${autoToken ? "вашему персонажу" : "выбранным токенам"} (${party.detail}).`
      : "Темп отряда подстраивается под вашего персонажа или самого медленного из выбранных токенов.");

  const subMetaMap = new Map();
  const decks = subs.map((sb, idx) => {
    const tier = Number.isFinite(Number(sb.deckTier)) ? Number(sb.deckTier) : inferDeckTier(sb.name, idx);
    const color = sb.deckColor || deckColorForTier(tier);
    const meta = { id: sb.id, name: sb.name, tier, color, count: 0, active: activeDeck === sb.id };
    subMetaMap.set(sb.id, meta);
    return meta;
  });

  const sceneToSub = new Map();
  for (const sb of subs) {
    for (const sid of (sb.sceneIds || [])) sceneToSub.set(sid, sb.id);
  }

  const originSceneId = (st.originSceneId && sm.nodes.some(n => n.sceneIds.includes(st.originSceneId)))
    ? st.originSceneId
    : (curId && sm.nodes.some(n => n.sceneIds.includes(curId)) ? curId : (sm.nodes[0]?.sceneIds?.[0] || ""));
  const originScene = originSceneId ? game.scenes.get(originSceneId) : null;
  const hasCustomOrigin = Boolean(st.originSceneId && st.originSceneId !== curId);

  const buildCardObj = (sid, nodeId, subId, nodeName = "") => {
    const sc = game.scenes.get(sid);
    if (!sc) return null;
    const nx = sceneNexus(sc);
    if (!isGM && !nx.open) return null;
    if (!matchesFilter({ open: nx.open })) return null;
    const here = presence[sc.id] || [];
    const label = nx.label || sc.name;
    const isOriginRoom = sc.id === originSceneId;
    const tr = isOriginRoom ? null : computeShipTransit(sm, subs, originSceneId, sc.id, { speed: activeSpeed, alert: alertMode, party });
    const whoNames = activeTokens.slice(0, 3).map(t => t.name).join(", ");
    const timeSuffix = tr ? ` (${tr.timeText})` : "";
    const teleportBtnLabel = canTeleport ? `Перейти сюда${timeSuffix}` : "Открыть сцену";
    const teleportShortLabel = canTeleport ? "Перейти" : (isGM ? "Открыть" : "Осмотр");
    const teleportTooltip = canTeleport
      ? `Переместить ${whoNames}${activeTokens.length > 3 ? ` и ещё ${activeTokens.length - 3}` : ""} в «${label}»${timeSuffix}`
      : "";
    const dkMeta = subMetaMap.get(subId || "");
    return {
      id: sc.id,
      name: label,
      lower: `${String(label).toLowerCase()} ${String(dkMeta?.name || "").toLowerCase()} ${String(nodeName || "").toLowerCase()}`.trim(),
      groupId: g.id,
      subId: subId || "",
      deckName: dkMeta?.name || "",
      deckColor: dkMeta?.color || deckColorForTier(1),
      shipNodeId: nodeId,
      shipTransit: tr ? (tr.sameSector ? `рядом · ${tr.timeText}` : `${tr.distText} · ${tr.timeText}`) : "",
      shipTimeShort: tr ? tr.timeText : "",
      thumb: sceneCardThumb(sc),
      isCurrent: sc.id === curId,
      isActive: sc.id === activeId,
      isOrigin: sc.id === originSceneId && hasCustomOrigin,
      canTeleport,
      teleportBtnLabel,
      teleportShortLabel,
      teleportTooltip,
      open: nx.open,
      hasEntry: !!nx.entry,
      players: here,
      hasPlayers: here.length > 0
    };
  };

  const placedIds = new Set();
  const builtNodes = [];
  for (const rawNode of sm.nodes) {
    const rooms = [];
    for (const sid of rawNode.sceneIds) {
      placedIds.add(sid);
      const rm = buildCardObj(sid, rawNode.id, rawNode.deckSubId || sceneToSub.get(sid) || "", rawNode.name || "");
      if (rm) rooms.push(rm);
    }
    if (!rooms.length) continue;

    const effSubId = rawNode.deckSubId || sceneToSub.get(rooms[0].id) || "";
    const meta = subMetaMap.get(effSubId);
    const tier = meta ? meta.tier : (rawNode.y < 39 ? 0 : rawNode.y < 57 ? 1 : 2);
    const color = meta ? meta.color : deckColorForTier(tier);
    if (meta) meta.count += rooms.length;

    const isCurrent = rooms.some(r => r.isCurrent);
    const isOrigin = hasCustomOrigin && rooms.some(r => r.id === originSceneId);
    const allClosed = isGM && rooms.every(r => !r.open);
    const isHub = rooms.length > 1;
    const displayName = rawNode.name || rooms[0].name;
    const players = rooms.flatMap(r => r.players);

    builtNodes.push({
      id: rawNode.id,
      name: displayName,
      tagLabel: isHub ? `${displayName} · ${rooms.length}` : rooms[0].name,
      deckSubId: effSubId,
      deckName: meta?.name || "",
      tier,
      color: isCurrent ? "var(--nx-acc, #5ee39a)" : color,
      x: rawNode.x,
      y: rawNode.y,
      labelAbove: rawNode.y > 23 && Boolean(rawNode.labelAbove),
      count: rooms.length,
      isHub,
      isCurrent,
      isOrigin,
      allClosed,
      dimmed: Boolean(activeDeck && effSubId !== activeDeck),
      firstSceneId: rooms[0].id,
      players: players.slice(0, 4),
      rooms
    });
  }

  let selectedNode = builtNodes.find(n => n.id === st.selectedNodeId) || null;
  if (selectedNode && drawerOpen && panelTab === "sector") {
    selectedNode.isSelected = true;
    selectedNode = {
      ...selectedNode,
      deckOptions: decks.map(d => ({ id: d.id, name: d.name, selected: d.id === selectedNode.deckSubId }))
    };
  }

  const allPlacedCards = [];
  for (const nd of builtNodes) {
    if (activeDeck && nd.deckSubId !== activeDeck) continue;
    for (const rm of nd.rooms) allPlacedCards.push(rm);
  }

  // Сводка маршрута для шапки всплывающей панели отсека (не показываем для самой точки отправления)
  let drawerRoute = null;
  if (drawerOpen && panelTab === "sector" && selectedNode && originSceneId) {
    const sampleId = selectedNode.rooms.find(r => r.id !== originSceneId)?.id || "";
    const tr = sampleId ? computeShipTransit(sm, subs, originSceneId, sampleId, { speed: activeSpeed, alert: alertMode, party }) : null;
    if (tr) {
      const trAlt = tr.sameSector ? null : (
        activeSpeed === "transit"
          ? computeShipTransit(sm, subs, originSceneId, sampleId, { speed: "walk", alert: alertMode, tokens: activeTokens })
          : computeShipTransit(sm, subs, originSceneId, sampleId, { speed: "transit", alert: alertMode })
      );
      drawerRoute = {
        distLine: tr.sameSector ? (isStation ? "соседний зал" : "соседний отсек") : `${tr.distText} · ${formatTierDelta(tr.tierDelta)}`,
        primaryLabel: tr.speedLabel,
        primaryTime: tr.timeText,
        altLabel: trAlt ? (activeSpeed === "transit" ? "Пешком" : (isStation ? "Груз. лифт" : "Маглев")) : "",
        altTime: trAlt ? (trAlt.transitDisabled ? "откл." : formatTransitMinutes(trAlt.minutes)) : ""
      };
    }
  }

  // Авто-сторона всплывающего окна: если кликнули правую половину (корму/мостик), открываем СЛЕВА чтобы не закрыть маяк!
  const drawerSide = (panelTab === "sector" && selectedNode && selectedNode.x > 56) ? "left" : "right";
  const drawerCards = panelTab === "all" ? allPlacedCards : (selectedNode?.rooms || []);
  const drawerViewPref = st.drawerView === "compact" || st.drawerView === "cards" ? st.drawerView : "auto";
  const drawerCompact = drawerViewPref === "compact"
    ? true
    : (drawerViewPref === "cards" ? false : (panelTab === "all" || drawerCards.length >= 3));
  const drawerWide = panelTab === "all" && drawerCompact && drawerCards.length >= 4;

  const unplaced = isGM ? (g.sceneIds || []).filter(sid => !placedIds.has(sid)).map(sid => {
    const sc = game.scenes.get(sid);
    if (!sc) return null;
    const subId = sceneToSub.get(sid) || "";
    const meta = subMetaMap.get(subId);
    return {
      id: sc.id,
      name: sceneNexus(sc).label || sc.name,
      subId,
      subName: meta?.name || "",
      color: meta?.color || deckColorForTier(1)
    };
  }).filter(Boolean) : [];

  const guidePresets = {
    1: [24],
    2: [22, 56],
    3: [21, 41, 59],
    4: [18, 43, 57, 73],
    5: [12, 30, 48, 66, 83]
  };
  const shownDecks = decks.slice(0, 5);
  const guideTops = guidePresets[shownDecks.length] || guidePresets[4];
  const deckGuides = shownDecks.map((dk, i) => ({
    name: dk.name,
    color: dk.color,
    top: guideTops[i] ?? (14 + i * 20)
  }));

  const len = sm.lengthKm;
  return {
    isStation,
    hullImg: resolveShipMapImage(sm),
    lengthKm: len.toFixed(1),
    heightKm: sm.heightKm,
    corridorFactor: sm.corridorFactor,
    rulerQ1: (len * 0.25).toFixed(1),
    rulerMid: (len * 0.5).toFixed(1),
    rulerQ3: (len * 0.75).toFixed(1),
    rulerStartLabel: isStation ? "0.0 км (Запад)" : "0.0 км (Нос)",
    rulerMidLabel: isStation ? `${(len * 0.5).toFixed(1)} км (Центр)` : `${(len * 0.5).toFixed(1)} км (Мидель)`,
    rulerEndLabel: isStation ? `${len.toFixed(1)} км (Восток)` : `${len.toFixed(1)} км (Корма)`,
    allBtnLabel: isStation ? "Все локации" : "Все отсеки",
    hintText: isStation ? "Нажмите на маяк, чтобы открыть сектор" : "Нажмите на маяк, чтобы открыть отсек",
    activeSpeed,
    party,
    showPaceBadge,
    partyTooltip,
    alertMode,
    isAlertActive: alertMode !== "normal",
    alertLabel: SHIP_MAP_ALERTS[alertMode]?.label || "Штатный режим",
    announceTravel: sm.announceTravel,
    showGrid,
    showLabels,
    canEditMap,
    activeDeckName: activeDeck ? (subMetaMap.get(activeDeck)?.name || "") : "",
    decks,
    deckGuides,
    nodes: builtNodes,
    selectedNode,
    drawerOpen: drawerOpen && (panelTab === "all" || Boolean(selectedNode)),
    drawerSide,
    drawerCards,
    drawerCompact,
    drawerWide,
    drawerRoute,
    isDrawerAll: drawerOpen && panelTab === "all",
    activeDeckId: activeDeck,
    visibleCardsCount: allPlacedCards.length,
    unplaced,
    placedSceneCount: builtNodes.reduce((sum, n) => sum + n.count, 0),
    originName: originScene ? (sceneNexus(originScene).label || originScene.name) : "—",
    hasCustomOrigin,
    isTabSector: panelTab === "sector",
    isTabAll: panelTab === "all",
    inspQuery,
    shipTelemetry: buildShipTelemetry(sm.shipActorId),
    speeds: SHIP_MAP_SPEED_ORDER.map(k => {
      const sp = SHIP_MAP_SPEEDS[k];
      if (isStation && k === "transit") {
        return { ...sp, label: "Грузовой лифт / шахта", short: "Лифт", icon: "fa-elevator", active: k === activeSpeed };
      }
      return { ...sp, active: k === activeSpeed };
    }),
    alerts: SHIP_MAP_ALERT_ORDER.map(k => ({ ...SHIP_MAP_ALERTS[k], active: k === alertMode }))
  };
}

export function buildNexusContext({
  collapsed = {},
  compact = false,
  query = "",
  activeGroup = "all",
  visFilter = "all",
  editMode = false,
  shipStates = {}
} = {}) {
  const isGM    = game.user.isGM;
  const curId   = canvas?.scene?.id || game.scenes?.current?.id || "";
  const activeId = game.scenes?.active?.id || "";
  const { tokens: controlled } = resolveTeleportTokens();
  const effectiveFilter = isGM ? (visFilter || "all") : "all";
  const effectiveEdit = isGM ? Boolean(editMode) : false;

  // Присутствие игроков: активный (не-ГМ) пользователь → сцена, которую он смотрит.
  const presence = {};
  for (const u of game.users) {
    if (!u.active || u.isGM) continue;
    const sid = u.viewedScene;
    if (!sid) continue;
    (presence[sid] ||= []).push({
      name: u.name, color: String(u.color || "#cccccc"),
      initials: (u.name || "?").trim().slice(0, 2).toUpperCase()
    });
  }

  // Полный путь по папкам сцены («Папка / Подпапка») — для деления списка добавления.
  const folderPath = (sc) => {
    let f = sc.folder, guard = 0; const parts = [];
    while (f && guard++ < 12) { parts.unshift(f.name); f = f.folder; }
    return parts.join(" / ");
  };
  // Сцены, ещё не входящие в группу, сгруппированные по папкам (как в боковой панели).
  const addableByFolder = (inIds) => {
    const buckets = new Map();
    for (const s of game.scenes) {
      if (inIds.has(s.id)) continue;
      const label = folderPath(s) || "— Без папки —";
      if (!buckets.has(label)) buckets.set(label, []);
      buckets.get(label).push({ id: s.id, name: s.name });
    }
    return [...buckets.entries()]
      .sort((a, b) => (a[0].startsWith("—") ? 1 : b[0].startsWith("—") ? -1 : a[0].localeCompare(b[0], "ru")))
      .map(([label, scenes]) => ({ label, scenes: scenes.sort((x, y) => x.name.localeCompare(y.name, "ru")) }));
  };

  // Карточка сцены → объект для партиала nexus-card. null — если игрок не видит.
  const card = (id, groupId, subId) => {
    const sc = game.scenes.get(id); if (!sc) return null;
    const nx = sceneNexus(sc);
    if (!isGM && !nx.open) return null;
    const here = presence[sc.id] || [];
    const label = nx.label || sc.name;
    return {
      id: sc.id, name: label, lower: String(label).toLowerCase(), groupId, subId: subId || "",
      thumb: sceneCardThumb(sc),
      isCurrent: sc.id === curId, isActive: sc.id === activeId,
      open: nx.open, hasEntry: !!nx.entry,
      players: here, hasPlayers: here.length > 0
    };
  };

  const list = sceneGroups().slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const allGroups = [];
  let totalScenes = 0;
  let totalOpen = 0;
  let totalClosed = 0;

  for (const g of list) {
    const inIds = new Set(g.sceneIds || []);
    const subs = Array.isArray(g.subgroups) ? g.subgroups : [];
    const subSceneIds = new Set(subs.flatMap(s => s.sceneIds || []));
    let count = 0;
    let openCount = 0;
    let closedCount = 0;
    let hasCurrent = false;
    let hasActive = false;

    const trackCard = (c) => {
      count++;
      totalScenes++;
      if (c.open) { openCount++; totalOpen++; } else { closedCount++; totalClosed++; }
      if (c.isCurrent) hasCurrent = true;
      if (c.isActive) hasActive = true;
    };

    const matchesFilter = (c) => {
      if (effectiveFilter === "open") return c.open;
      if (effectiveFilter === "closed") return !c.open;
      return true;
    };

    // Подгруппы (включая Завесу, Среду и Тьму/Террор подгруппы)
    const subgroupControlsOn = isNexusSubgroupControlsOn();
    const nightTerrorOn = isNexusNightTerrorOn();
    const gNight = buildNightSummary(g.night);
    const subgroups = subs.map(sub => {
      const allCards = (sub.sceneIds || []).map(id => card(id, g.id, sub.id)).filter(Boolean);
      allCards.forEach(trackCard);
      const cards = allCards.filter(matchesFilter);
      const subVeilTotal = veilTotal(normalizeVeil(sub.veil || g.veil));
      const subVeilInfo = veilLevelInfo(subVeilTotal);
      const subNight = buildNightSummary(sub.night || g.night);
      return {
        id: sub.id, name: sub.name, key: `${g.id}:${sub.id}`,
        cards, hasCards: cards.length > 0, count: cards.length, totalCount: allCards.length,
        collapsed: !!collapsed[`${g.id}:${sub.id}`],
        veilTotal: subVeilTotal,
        veilSigned: (subVeilTotal > 0 ? "+" : "") + subVeilTotal,
        veilTier: subVeilInfo.tier,
        veilLabel: subVeilInfo.label,
        hasVeilOverride: Boolean(sub.veil),
        hasEnvOverride: Boolean(sub.env),
        hasNightOverride: Boolean(sub.night),
        ...subNight
      };
    }).filter(s => (isGM && effectiveEdit) || s.hasCards || (isGM && effectiveFilter === "all"));

    // «Прочие» сцены группы (не в подгруппах)
    const allLoose = (g.sceneIds || []).filter(id => !subSceneIds.has(id)).map(id => card(id, g.id, "")).filter(Boolean);
    allLoose.forEach(trackCard);
    const looseCards = allLoose.filter(matchesFilter);
    const visibleCount = subgroups.reduce((sum, s) => sum + s.count, 0) + looseCards.length;

    if (!isGM && count === 0) continue;

    // Список свободных сцен группы (для «+ в подгруппу»)
    const looseAddable = isGM ? (g.sceneIds || []).filter(id => !subSceneIds.has(id))
      .map(id => game.scenes.get(id)).filter(Boolean)
      .map(s => ({ id: s.id, name: s.name })).sort((a, b) => a.name.localeCompare(b.name, "ru")) : [];

    const total = veilTotal(normalizeVeil(g.veil));
    const info  = veilLevelInfo(total);
    const isShipMap = isShipMapGroup(g);
    const st = shipStates[g.id] || {};
    const showShipMap = isShipMap && !st.viewCards;
    const shipMapCtx = showShipMap
      ? buildShipMapContext(g, st, { isGM, editMode: effectiveEdit, curId, activeId, presence, matchesFilter })
      : null;

    allGroups.push({
      id: g.id, name: g.name, color: g.color || "#4dffa6",
      isShipMap, showShipMap,
      shipMapCtx,
      activeDeckSubId: showShipMap ? (st.deckSubId || "") : "",
      collapsed: !!collapsed[g.id],
      subgroups, hasSubgroups: subgroups.length > 0,
      looseCards, hasLoose: looseCards.length > 0,
      count, visibleCount, openCount, closedCount,
      hasCurrent, hasActive,
      veilTotal: total, veilSigned: (total > 0 ? "+" : "") + total,
      veilTier: info.tier, veilLabel: info.label,
      ...gNight,
      subgroupControlsOn,
      nightTerrorOn,
      addable: isGM ? addableByFolder(inIds) : [],
      looseAddable, hasLooseAddable: looseAddable.length > 0
    });
  }

  // Выбранная группа в боковой навигации (если удалена — сбрасываем на "all")
  const selectedGroupId = (activeGroup && activeGroup !== "all" && allGroups.some(g => g.id === activeGroup))
    ? activeGroup
    : "all";

  const navGroups = allGroups.map(g => ({
    id: g.id,
    name: g.name,
    color: g.color,
    isShipMap: g.isShipMap,
    count: g.count,
    openCount: g.openCount,
    hasCurrent: g.hasCurrent,
    hasActive: g.hasActive,
    selected: g.id === selectedGroupId,
    subgroups: g.subgroups.map(s => ({
      id: s.id, key: s.key, name: s.name, count: s.totalCount,
      activeDeck: g.showShipMap && g.activeDeckSubId === s.id
    }))
  }));

  const groups = selectedGroupId === "all"
    ? allGroups
    : allGroups.filter(g => g.id === selectedGroupId).map(g => ({ ...g, collapsed: false }));

  return {
    isGM,
    groups, hasGroups: allGroups.length > 0, hasVisibleGroups: groups.length > 0,
    navGroups,
    selectedGroupId,
    isAllGroups: selectedGroupId === "all",
    totalScenes, totalOpen, totalClosed,
    visFilter: effectiveFilter,
    isFilterAll: effectiveFilter === "all",
    isFilterOpen: effectiveFilter === "open",
    isFilterClosed: effectiveFilter === "closed",
    editMode: effectiveEdit,
    selCount: controlled.length, hasSel: controlled.length > 0,
    selText: controlled.map(t => t.name).join(", "),
    selTokens: controlled.slice(0, 6).map(t => ({ name: t.name, img: t.document?.texture?.src || t.actor?.img || "icons/svg/mystery-man.svg" })),
    compact, query,
    subgroupControlsOn: isNexusSubgroupControlsOn(),
    nightTerrorOn: isNexusNightTerrorOn(),
    curName: canvas?.scene?.name || "— нет активной сцены —"
  };
}

export function buildTokenTipContent(sc) {
  const toks = sc.tokens?.contents || [];
  const wrap = document.createElement("div");
  wrap.className = "wh-nx-tip";
  if (!toks.length) { wrap.innerHTML = `<div class="wh-nx-tip-empty">На сцене нет токенов</div>`; return wrap; }
  const CAP = 24;
  const rows = toks.slice(0, CAP).map(t => {
    const img = t.texture?.src || t.actor?.img || "";
    const nm  = esc(t.name || t.actor?.name || "—");
    const ic  = img ? `<img src="${esc(img)}" loading="lazy"/>` : `<span class="wh-nx-tip-noimg">◈</span>`;
    return `<div class="wh-nx-tip-tok${t.hidden ? " hidden" : ""}">${ic}<span class="wh-nx-tip-nm">${nm}</span></div>`;
  }).join("");
  const more = toks.length > CAP ? `<div class="wh-nx-tip-more">…и ещё ${toks.length - CAP}</div>` : "";
  wrap.innerHTML = `<div class="wh-nx-tip-head">Токены · ${toks.length}</div><div class="wh-nx-tip-grid">${rows}${more}</div>`;
  return wrap;
}
