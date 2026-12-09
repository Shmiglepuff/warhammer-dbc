// module/apps/nexus/context.mjs
// Построение контекста шаблона и HTML-подсказки токенов для окна «Нексус Сцен».

import { veilTotal, veilLevelInfo } from "../../constants/veil.mjs";
import { sceneGroups, sceneNexus, normalizeVeil } from "../../constants/scene-nexus.mjs";
import { esc } from "../../helpers/html.mjs";

export function buildNexusContext({ collapsed = {}, compact = false, query = "" } = {}) {
  const isGM    = game.user.isGM;
  const curId   = canvas?.scene?.id || game.scenes?.current?.id || "";
  const activeId = game.scenes?.active?.id || "";
  const controlled = canvas?.tokens?.controlled || [];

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
    return {
      id: sc.id, name: nx.label || sc.name, lower: String(nx.label || sc.name).toLowerCase(), groupId, subId: subId || "",
      thumb: sc.thumb || sc.background?.src || "",
      isCurrent: sc.id === curId, isActive: sc.id === activeId,
      open: nx.open, hasEntry: !!nx.entry,
      players: here, hasPlayers: here.length > 0
    };
  };

  const list = sceneGroups().slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const groups = [];
  for (const g of list) {
    const inIds = new Set(g.sceneIds || []);
    const subs = Array.isArray(g.subgroups) ? g.subgroups : [];
    const subSceneIds = new Set(subs.flatMap(s => s.sceneIds || []));
    let count = 0;

    // Подгруппы
    const subgroups = subs.map(sub => {
      const cards = (sub.sceneIds || []).map(id => card(id, g.id, sub.id)).filter(Boolean);
      count += cards.length;
      return {
        id: sub.id, name: sub.name, key: `${g.id}:${sub.id}`,
        cards, hasCards: cards.length > 0, count: cards.length,
        collapsed: !!collapsed[`${g.id}:${sub.id}`]
      };
    }).filter(s => isGM || s.hasCards);

    // «Прочие» сцены группы (не в подгруппах)
    const looseCards = (g.sceneIds || []).filter(id => !subSceneIds.has(id)).map(id => card(id, g.id, "")).filter(Boolean);
    count += looseCards.length;

    if (!isGM && count === 0) continue;

    // Список свободных сцен группы (для «+ в подгруппу»)
    const looseAddable = isGM ? (g.sceneIds || []).filter(id => !subSceneIds.has(id))
      .map(id => game.scenes.get(id)).filter(Boolean)
      .map(s => ({ id: s.id, name: s.name })).sort((a, b) => a.name.localeCompare(b.name, "ru")) : [];

    const total = veilTotal(normalizeVeil(g.veil));
    const info  = veilLevelInfo(total);
    groups.push({
      id: g.id, name: g.name, color: g.color || "#4dffa6",
      collapsed: !!collapsed[g.id],
      subgroups, hasSubgroups: subgroups.length > 0,
      looseCards, hasLoose: looseCards.length > 0, count,
      veilTotal: total, veilSigned: (total > 0 ? "+" : "") + total,
      veilTier: info.tier, veilLabel: info.label,
      addable: isGM ? addableByFolder(inIds) : [],
      looseAddable, hasLooseAddable: looseAddable.length > 0
    });
  }

  return {
    isGM,
    groups, hasGroups: groups.length > 0,
    selCount: controlled.length, hasSel: controlled.length > 0,
    selText: controlled.map(t => t.name).join(", "),
    selTokens: controlled.slice(0, 6).map(t => ({ name: t.name, img: t.document?.texture?.src || t.actor?.img || "icons/svg/mystery-man.svg" })),
    compact, query,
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
