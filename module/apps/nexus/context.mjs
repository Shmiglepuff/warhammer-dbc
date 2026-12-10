// module/apps/nexus/context.mjs
// Построение контекста шаблона и HTML-подсказки токенов для окна «Нексус Сцен».

import { veilTotal, veilLevelInfo } from "../../constants/veil.mjs";
import {
  sceneGroups, sceneNexus, normalizeVeil, normalizeNightTerror,
  isNexusSubgroupControlsOn, isNexusNightTerrorOn
} from "../../constants/scene-nexus.mjs";
import { esc } from "../../helpers/html.mjs";

const NIGHT_LIGHT_SHORT = { bright: "Яркий", normal: "Свет", dim: "Полутьма", dark: "Тьма" };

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

export function buildNexusContext({
  collapsed = {},
  compact = false,
  query = "",
  activeGroup = "all",
  visFilter = "all",
  editMode = false
} = {}) {
  const isGM    = game.user.isGM;
  const curId   = canvas?.scene?.id || game.scenes?.current?.id || "";
  const activeId = game.scenes?.active?.id || "";
  const controlled = canvas?.tokens?.controlled || [];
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
      thumb: sc.thumb || sc.background?.src || "",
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
    allGroups.push({
      id: g.id, name: g.name, color: g.color || "#4dffa6",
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
    count: g.count,
    openCount: g.openCount,
    hasCurrent: g.hasCurrent,
    hasActive: g.hasActive,
    selected: g.id === selectedGroupId,
    subgroups: g.subgroups.map(s => ({ id: s.id, key: s.key, name: s.name, count: s.totalCount }))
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
