// ════════════════════════════════════════════════════════════════════════
//  Нексус Сцен — когитаторное окно (Warhammer DBC).
//  • Галерея сцен, сгруппированных по именованным ГРУППАМ (constants/scene-nexus).
//  • Игрок выбирает токен(ы) на текущей сцене и «прыгает» на сцену-переход —
//    токен телепортируется (создаётся на цели, удаляется с источника). Пере-
//    мещение выполняет активный ГМ через сокет; игрок затем видит целевую сцену.
//  • Каждая группа несёт ОБЩУЮ Завесу (кнопка открывает окно «Завеса» на группе).
//  Стиль — стандартный когитаторный (wh-holo), как у листов/Обзора систем.
// ════════════════════════════════════════════════════════════════════════

import { veilTotal, veilLevelInfo } from "../constants/veil.mjs";
import {
  NEXUS_SCOPE, SCENE_FLAG, sceneGroups, getGroup, sceneNexus, normalizeVeil,
  createGroup, renameGroup, setGroupColor, deleteGroup, moveGroup,
  addSceneToGroup, removeSceneFromGroup,
  createSubgroup, renameSubgroup, deleteSubgroup, assignSceneToSub, unassignScene
} from "../constants/scene-nexus.mjs";
import { openVeilMystic } from "./veil.mjs";
import { openEnvironment } from "./environment.mjs";
import { esc } from "../helpers/html.mjs";
import { sendGmRequest } from "../helpers/socket-auth.mjs";
import { NEXUS_CARD_TEMPLATE, ensureTemplates } from "../helpers/template-loader.mjs";
import { WhAppBase } from "../sheets/v2/legacy-app.mjs";
const { DialogV2 } = foundry.applications.api;

// ── Телепорт токенов (исполняется активным ГМ; для ГМ — локально) ──────────

// Уведомить инициатора: себе — тост; игроку — через флаг его User (document-sync,
// надёжнее сырого сокета). Игрок ловит флаг в хуке updateUser (warhammer-dbc.mjs).
function _nexusNotify(requester, kind, text) {
  if (!requester || requester.id === game.user.id) {
    ui.notifications?.[kind === "error" ? "error" : kind === "info" ? "info" : "warn"](text);
    return;
  }
  try {
    game.users.get(requester.id)
      ?.setFlag(NEXUS_SCOPE, "nexusGoto", { msg: { kind, text }, ts: Date.now() })
      ?.catch(err => console.warn("warhammer-dbc | nexusNotify:", err));
  } catch (err) {
    console.warn("warhammer-dbc | nexusNotify:", err);
  }
}

const MAX_TELEPORT_TOKENS = 50;
const _inFlightTeleport = new Set();

// data: { fromSceneId, toSceneId, tokenIds:[] }; requester — User-инициатор.
export async function execSceneTeleport(data, requester) {
  const lockedKeys = [];
  try {
    if (!requester || !data || typeof data !== "object") return;
    const from = game.scenes.get(data.fromSceneId);
    const to   = game.scenes.get(data.toSceneId);
    if (!from || !to) { console.warn("Нексус: сцена не найдена", data); return; }
    if (from.id === to.id) return;
    const nx = sceneNexus(to);
    if (!requester.isGM) {
      const canAccessFrom = Boolean(
        from.active
        || requester.viewedScene === from.id
        || from.testUserPermission?.(requester, "OBSERVER")
      );
      if (!canAccessFrom) {
        console.warn("Warhammer DBC | Нексус: отказ — нет доступа к исходной сцене", { from: from.id, by: requester.name });
        _nexusNotify(requester, "warn", "Нексус: нет доступа к исходной сцене.");
        return;
      }
      if (!nx.open) {
        console.warn("Warhammer DBC | Нексус: отказ — целевая сцена закрыта", { to: to.id, by: requester.name });
        _nexusNotify(requester, "warn", `Нексус: переход на «${to.name}» закрыт.`);
        return;
      }
    }

    const rawIds = Array.isArray(data.tokenIds) ? data.tokenIds : [];
    const uniqueIds = [...new Set(rawIds.filter(id => typeof id === "string" && id.length > 0))].slice(0, MAX_TELEPORT_TOKENS);
    if (rawIds.length > MAX_TELEPORT_TOKENS) {
      console.warn(`Warhammer DBC | Нексус: число токенов ограничено до ${MAX_TELEPORT_TOKENS}`, { total: rawIds.length, by: requester.name });
    }

    const grid = to.grid?.size || 100;
    const cx = Number(to.width)  || (grid * 20);
    const cy = Number(to.height) || (grid * 20);
    const minX = Number.isFinite(to.dimensions?.sceneX) ? to.dimensions.sceneX : 0;
    const minY = Number.isFinite(to.dimensions?.sceneY) ? to.dimensions.sceneY : 0;
    const rectW = Number(to.dimensions?.sceneWidth) || cx;
    const rectH = Number(to.dimensions?.sceneHeight) || cy;
    const maxBoundX = Number(to.dimensions?.width) || (minX + rectW);
    const maxBoundY = Number(to.dimensions?.height) || (minY + rectH);
    const base = (nx.entry && Number.isFinite(nx.entry.x) && Number.isFinite(nx.entry.y))
      ? { x: nx.entry.x, y: nx.entry.y }
      : { x: Math.round(minX + rectW / 2), y: Math.round(minY + rectH / 2) };

    console.log("Warhammer DBC | Нексус: приём телепорта", { from: from.name, to: to.name, tokenIds: uniqueIds, by: requester.name });

    const news = [], dels = [];
    let i = 0, missing = 0, denied = 0, busy = 0;
    for (const tid of uniqueIds) {
      const lockKey = `${from.id}:${tid}`;
      if (_inFlightTeleport.has(lockKey)) { busy++; continue; }
      const tok = from.tokens.get(tid);
      if (!tok) { missing++; console.warn("Нексус: токен не найден на сцене-источнике", tid); continue; }
      if (!requester.isGM) {
        const ownsTok = Boolean(
          tok.actor?.testUserPermission?.(requester, "OWNER")
          || tok.testUserPermission?.(requester, "OWNER")
        );
        if (tok.hidden || !ownsTok) {
          denied++;
          console.warn("Warhammer DBC | Нексус: отклонён телепорт чужого или скрытого токена", {
            tid, name: tok.name, hidden: !!tok.hidden, by: requester.name
          });
          continue;
        }
      }
      _inFlightTeleport.add(lockKey);
      lockedKeys.push(lockKey);
      const obj = tok.toObject();
      delete obj._id;
      const tokW = Math.max(1, Number(obj.width) || 1) * grid;
      const tokH = Math.max(1, Number(obj.height) || 1) * grid;
      const maxX = Math.max(0, maxBoundX - tokW);
      const maxY = Math.max(0, maxBoundY - tokH);
      obj.x = Math.max(0, Math.min(maxX, Math.round(base.x + (i % 4) * grid)));
      obj.y = Math.max(0, Math.min(maxY, Math.round(base.y + Math.floor(i / 4) * grid)));
      news.push(obj); dels.push(tid); i++;
    }
    if (!news.length) {
      if (busy && !denied && !missing) return;
      const text = denied ? "Нексус: нельзя перемещать чужие или скрытые токены."
                 : missing ? "Нексус: токен не найден на исходной сцене."
                           : "Нексус: не передано ни одного токена.";
      _nexusNotify(requester, "warn", text);
      return;
    }

    const created = await to.createEmbeddedDocuments("Token", news);
    try {
      await from.deleteEmbeddedDocuments("Token", dels);
    } catch (delErr) {
      // Откатываем созданные копии на целевой сцене, чтобы не допустить дублирования токенов.
      const createdIds = (created || []).map(t => t.id).filter(Boolean);
      if (createdIds.length) {
        try { await to.deleteEmbeddedDocuments("Token", createdIds); } catch (rbErr) { console.warn("Нексус: ошибка отката", rbErr); }
      }
      throw delErr;
    }

    // Дать ПУТЕШЕСТВЕННИКУ (и только ему) право видеть целевую сцену для view().
    // Персональное право (ownership.<userId>) фиксируем в grantedUsers, чтобы при закрытии сцены отозвать.
    if (!requester.isGM && !to.testUserPermission(requester, "OBSERVER")) {
      try {
        const prevGranted = Array.isArray(nx.grantedUsers) ? nx.grantedUsers : [];
        const nextGranted = prevGranted.includes(requester.id) ? prevGranted : [...prevGranted, requester.id];
        await to.update({
          [`ownership.${requester.id}`]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
          [`flags.${NEXUS_SCOPE}.${SCENE_FLAG}.grantedUsers`]: nextGranted
        });
      } catch (e) { console.warn("Нексус: не удалось выдать право просмотра", e); }
    }

    ui.notifications?.info(`Нексус: ${created.length} токен(ов) → «${to.name}» (${requester.name}).`);

    // Показать целевую сцену путешественнику: сам — view(); игрок — через флаг
    // его User (его хук updateUser вызовет view() на его клиенте).
    if (requester.id === game.user.id) { try { await to.view(); } catch (e) {} }
    else { try { await game.users.get(requester.id)?.setFlag(NEXUS_SCOPE, "nexusGoto", { toSceneId: to.id, ts: Date.now() }); } catch (e) {} }
  } catch (e) {
    console.error("Warhammer DBC | Нексус телепорт:", e);
    _nexusNotify(requester, "error", `Нексус: ошибка перемещения — ${e?.message || e}`);
  } finally {
    for (const k of lockedKeys) _inFlightTeleport.delete(k);
  }
}

export class SceneNexus extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "wh-scene-nexus",
      classes: ["warhammer-dbc", "wh-scene-nexus", "wh-sx-win"],
      title: "Нексус Сцен",
      template: "systems/warhammer-dbc/templates/apps/scene-nexus.hbs",
      width: 880, height: 720, resizable: true,
      scrollY: [".wh-nx-body"]
    });
  }

  constructor(...args) {
    super(...args);
    this._collapsed = this._loadCollapsed();   // свёрнутые группы/подгруппы — постоянно (localStorage)
    try { this._compact = localStorage.getItem("wh-nexus-compact") === "1"; } catch (e) { this._compact = false; }
    this._query = "";
  }
  _loadCollapsed() { try { return JSON.parse(localStorage.getItem("wh-nexus-collapsed") || "{}") || {}; } catch (e) { return {}; } }
  _saveCollapsed() { try { localStorage.setItem("wh-nexus-collapsed", JSON.stringify(this._collapsed)); } catch (e) {} }
  _toggleCollapse(id) { this._collapsed[id] = !this._collapsed[id]; this._saveCollapsed(); this.render(false); }

  async getData() {
    await ensureTemplates([NEXUS_CARD_TEMPLATE]);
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
      if (!isGM && !nx.open) return null;                          // игрок видит только открытые переходы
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
          collapsed: !!this._collapsed[`${g.id}:${sub.id}`]
        };
      }).filter(s => isGM || s.hasCards);                          // пустые подгруппы игрок не видит

      // «Прочие» сцены группы (не в подгруппах)
      const looseCards = (g.sceneIds || []).filter(id => !subSceneIds.has(id)).map(id => card(id, g.id, "")).filter(Boolean);
      count += looseCards.length;

      if (!isGM && count === 0) continue;                          // пустую для игрока группу скрываем

      // Список свободных сцен группы (для «+ в подгруппу»)
      const looseAddable = isGM ? (g.sceneIds || []).filter(id => !subSceneIds.has(id))
        .map(id => game.scenes.get(id)).filter(Boolean)
        .map(s => ({ id: s.id, name: s.name })).sort((a, b) => a.name.localeCompare(b.name, "ru")) : [];

      const total = veilTotal(normalizeVeil(g.veil));
      const info  = veilLevelInfo(total);
      groups.push({
        id: g.id, name: g.name, color: g.color || "#4dffa6",
        collapsed: !!this._collapsed[g.id],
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
      compact: this._compact, query: this._query,
      curName: canvas?.scene?.name || "— нет активной сцены —"
    };
  }

  // ── Запрос телепорта выбранных токенов на сцену sceneId ──────────────────
  async requestTeleport(sceneId) {
    const controlled = canvas?.tokens?.controlled || [];
    const from = canvas?.scene;
    const to   = game.scenes.get(sceneId);
    if (!to || !from) return;
    if (to.id === from.id) { ui.notifications?.info("Токен уже на этой сцене."); return; }
    if (!controlled.length) { ui.notifications?.warn("Сначала выберите токен на текущей сцене."); return; }
    if (!game.user.isGM && !sceneNexus(to).open) { ui.notifications?.warn("Этот переход закрыт Мастером."); return; }

    const reqData = {
      fromSceneId: from.id,
      toSceneId: to.id,
      tokenIds: controlled.map(t => t.id)
    };

    // Создание токенов в Foundry доступно ТОЛЬКО ГМу (даже OWNER на сцене не даёт
    // игроку это право — сервер отклоняет). Поэтому: ГМ делает локально, игрок —
    // через активного ГМа через флаг своего User-документа.
    if (game.user.isGM) {
      await execSceneTeleport(reqData, game.user);
      return;
    }
    if (!game.users.activeGM) { ui.notifications?.error("Нет активного Мастера — перемещение невозможно."); return; }
    // Надёжный канал: единый GM-релей через аутентифицированный User-флаг.
    try {
      const sent = await sendGmRequest("nexusTeleport", reqData);
      if (!sent) {
        ui.notifications?.error("Нет активного Мастера — перемещение невозможно.");
        return;
      }
      ui.notifications?.info(`Перемещение на «${to.name}»…`);
    } catch (err) {
      console.error("Warhammer DBC | Нексус запрос телепорта:", err);
      ui.notifications?.error(`Нексус: не удалось отправить запрос — ${err?.message || err}`);
    }
  }

  // ── Подсказка ГМу: токены на сцене (иконка + имя), когитаторная сетка ──────
  _tokenTipContent(sc) {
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

  // ── Посмотреть сцену без перемещения токена (локальный view своей канвы) ──
  peekScene(sceneId) {
    const sc = game.scenes.get(sceneId); if (!sc) return;
    if (canvas?.scene?.id === sc.id) { ui.notifications?.info("Вы уже смотрите эту сцену."); return; }
    if (!game.user.isGM && !sc.testUserPermission(game.user, "OBSERVER")) {
      ui.notifications?.warn("Эту сцену смотреть нельзя — Мастер не открыл к ней доступ.");
      return;
    }
    try { sc.view(); } catch (e) { ui.notifications?.error("Не удалось открыть сцену для просмотра."); }
  }

  // ── Переключить «переход открыт» ─────────────────────────────────────────
  // Открытый переход выдаёт сцене default=OBSERVER — этого хватает игроку, чтобы
  // после переноса ГМом сработал view(). navigation=false — чтобы сцена НЕ
  // всплывала в верхней панели навигации (утечки нет: боковой панели сцен у
  // игроков нет). Создание токена делает ГМ. Закрытие → NONE.
  async _toggleOpen(sceneId) {
    const sc = game.scenes.get(sceneId); if (!sc) return;
    const nx = sceneNexus(sc);
    const open = !nx.open;
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const upd = { [`flags.${NEXUS_SCOPE}.${SCENE_FLAG}.open`]: open };
    if (open) {
      upd["ownership.default"] = L.OBSERVER;
      upd["navigation"] = false;
    } else {
      upd["ownership.default"] = L.NONE;
      const granted = Array.isArray(nx.grantedUsers) ? nx.grantedUsers : [];
      for (const uid of granted) {
        if (typeof uid === "string" && uid) upd[`ownership.${uid}`] = L.NONE;
      }
      if (granted.length) upd[`flags.${NEXUS_SCOPE}.${SCENE_FLAG}.grantedUsers`] = [];
    }
    await sc.update(upd);
    this.render();
  }

  // Разовая синхронизация прав уже-открытых переходов (после обновления кода):
  // проставляет OBSERVER + navigation:false там, где переход открыт, но прав нет.
  async _syncTransitionPerms() {
    if (!game.user.isGM || this._syncedPerms) return;
    this._syncedPerms = true;
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const ups = [];
    for (const g of sceneGroups()) for (const id of (g.sceneIds || [])) {
      const sc = game.scenes.get(id);
      if (sc && sceneNexus(sc).open && (sc.ownership?.default ?? 0) < L.OBSERVER) {
        ups.push(sc.update({ "ownership.default": L.OBSERVER, navigation: false }));
      }
    }
    if (ups.length) { await Promise.all(ups); this.render(); }
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html[0] ?? html;
    const isGM = game.user.isGM;

    // Клик по карточке — телепорт выбранных токенов.
    el.querySelectorAll("[data-jump]").forEach(c => c.addEventListener("click", ev => {
      if (ev.target.closest("[data-card-tool]")) return;          // клики по инструментам ГМа не прыгают
      this.requestTeleport(c.dataset.jump);
    }));

    // Смотреть сцену без перемещения токена (только своя канва) — доступно всем.
    el.querySelectorAll("[data-peek]").forEach(b => b.addEventListener("click", ev => {
      ev.stopPropagation();
      this.peekScene(b.dataset.peek);
    }));

    // Поиск сцены по названию — прячем несовпавшие карточки без перерисовки.
    const applyQuery = () => {
      const q = this._query.trim().toLowerCase();
      el.querySelectorAll(".wh-nx-card").forEach(c => { c.style.display = !q || (c.dataset.q || "").includes(q) ? "" : "none"; });
    };
    el.querySelector("[data-nxq]")?.addEventListener("input", e => { this._query = e.target.value; applyQuery(); });
    applyQuery();
    // Вид карточек и свернуть/развернуть всё.
    el.querySelector("[data-act=size]")?.addEventListener("click", () => {
      this._compact = !this._compact;
      try { localStorage.setItem("wh-nexus-compact", this._compact ? "1" : "0"); } catch (e) {}
      this.render(false);
    });
    const allKeys = () => sceneGroups().flatMap(g => [g.id, ...(g.subgroups || []).map(sb => `${g.id}:${sb.id}`)]);
    el.querySelector("[data-act=collapseAll]")?.addEventListener("click", () => { for (const k of allKeys()) this._collapsed[k] = true; this._saveCollapsed(); this.render(false); });
    el.querySelector("[data-act=expandAll]")?.addEventListener("click", () => { this._collapsed = {}; this._saveCollapsed(); this.render(false); });

    // Свернуть/развернуть группу или подгруппу (состояние сохраняется в localStorage).
    el.querySelectorAll("[data-gcollapse]").forEach(b => b.addEventListener("click", ev => {
      ev.stopPropagation();
      this._toggleCollapse(b.dataset.gcollapse);
    }));

    if (!isGM) return; // ── дальше — управление ГМа ──

    this._syncTransitionPerms();   // разово выдать права уже-открытым переходам

    // Подсказка со списком токенов сцены при наведении на карточку (только ГМ).
    el.querySelectorAll(".wh-nx-card").forEach(card => {
      const sc = game.scenes.get(card.dataset.jump);
      if (!sc) return;
      card.addEventListener("mouseenter", () => {
        try {
          const c = this._tokenTipContent(sc);
          game.tooltip.activate(card, { content: c, cssClass: "wh-nx-tip-tt" });
        } catch (e) {}
      });
      card.addEventListener("mouseleave", () => { try { game.tooltip.deactivate(); } catch (e) {} });
    });

    // Создать группу
    el.querySelector("[data-act=addGroup]")?.addEventListener("click", async () => {
      await createGroup("Новая группа"); this.render();
    });

    // Заголовок группы: переименовать / цвет / порядок / удалить / Завеса
    el.querySelectorAll("[data-grename]").forEach(b => b.addEventListener("click", () => {
      const id = b.dataset.grename; const g = getGroup(id); if (!g) return;
      this._promptText("Название группы", g.name, async v => { await renameGroup(id, v); this.render(); });
    }));
    el.querySelectorAll("[data-gcolor]").forEach(inp => inp.addEventListener("change", async e => {
      await setGroupColor(inp.dataset.gcolor, e.target.value); this.render();
    }));
    el.querySelectorAll("[data-gup]").forEach(b => b.addEventListener("click", async () => { await moveGroup(b.dataset.gup, -1); this.render(); }));
    el.querySelectorAll("[data-gdown]").forEach(b => b.addEventListener("click", async () => { await moveGroup(b.dataset.gdown, 1); this.render(); }));
    el.querySelectorAll("[data-gdel]").forEach(b => b.addEventListener("click", async () => {
      const g = getGroup(b.dataset.gdel); if (!g) return;
      const ok = await DialogV2.confirm({ classes: ["warhammer-dbc", "wh-sx-dlg"], window: { title: "Удалить группу" }, content: `<p>Удалить группу «${esc(g.name)}»? Сцены и их Завеса-флаги останутся, удалится только группа (и её общая Завеса).</p>`, rejectClose: false });
      if (ok) { await deleteGroup(b.dataset.gdel); this.render(); }
    }));
    el.querySelectorAll("[data-gveil]").forEach(b => b.addEventListener("click", async () => {
      const g = getGroup(b.dataset.gveil); if (!g) return;
      const first = (g.sceneIds || []).map(id => game.scenes.get(id)).find(Boolean);
      if (!first) { ui.notifications?.warn("В группе нет сцен — добавьте сцену, чтобы задать Завесу."); return; }
      try { await first.view(); } catch (e) {}
      openVeilMystic();
    }));
    el.querySelectorAll("[data-genv]").forEach(b => b.addEventListener("click", async () => {
      const g = getGroup(b.dataset.genv); if (!g) return;
      const first = (g.sceneIds || []).map(id => game.scenes.get(id)).find(Boolean);
      if (!first) { ui.notifications?.warn("В группе нет сцен — добавьте сцену, чтобы задать Окружение."); return; }
      try { await first.view(); } catch (e) {}
      openEnvironment();
    }));

    // Добавить сцену в группу
    el.querySelectorAll("[data-gaddscene]").forEach(sel => sel.addEventListener("change", async e => {
      if (!e.target.value) return;
      await addSceneToGroup(sel.dataset.gaddscene, e.target.value); this.render();
    }));

    // ── Подгруппы ──
    el.querySelectorAll("[data-subcreate]").forEach(b => b.addEventListener("click", () => {
      const gid = b.dataset.subcreate;
      this._promptText("Название подгруппы", "Новая подгруппа", async v => { await createSubgroup(gid, v); this.render(); });
    }));
    el.querySelectorAll("[data-subrename]").forEach(b => b.addEventListener("click", () => {
      const gid = b.dataset.subrename, sid = b.dataset.sub;
      const sub = getGroup(gid)?.subgroups?.find(s => s.id === sid);
      this._promptText("Название подгруппы", sub?.name || "", async v => { await renameSubgroup(gid, sid, v); this.render(); });
    }));
    el.querySelectorAll("[data-subdel]").forEach(b => b.addEventListener("click", async () => {
      const ok = await DialogV2.confirm({ classes: ["warhammer-dbc", "wh-sx-dlg"], window: { title: "Удалить подгруппу" }, content: "<p>Удалить подгруппу? Её сцены вернутся в общий список группы (сами сцены не удаляются).</p>", rejectClose: false });
      if (ok) { await deleteSubgroup(b.dataset.subdel, b.dataset.sub); this.render(); }
    }));
    el.querySelectorAll("[data-subaddscene]").forEach(sel => sel.addEventListener("change", async e => {
      if (!e.target.value) return;
      await assignSceneToSub(sel.dataset.subaddscene, sel.dataset.sub, e.target.value); this.render();
    }));
    el.querySelectorAll("[data-unassign]").forEach(b => b.addEventListener("click", async e => {
      e.stopPropagation();
      await unassignScene(b.dataset.group, b.dataset.unassign); this.render();
    }));

    // Инструменты карточки (ГМ): открыть переход / вид / активировать / вход / убрать
    el.querySelectorAll("[data-toggleopen]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); this._toggleOpen(b.dataset.toggleopen); }));
    el.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); game.scenes.get(b.dataset.view)?.view(); }));
    el.querySelectorAll("[data-activate]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); game.scenes.get(b.dataset.activate)?.activate(); }));
    el.querySelectorAll("[data-remove]").forEach(b => b.addEventListener("click", async e => {
      e.stopPropagation();
      await removeSceneFromGroup(b.dataset.group, b.dataset.remove); this.render();
    }));
    // Точка входа = позиция единственного выбранного токена (если карта = текущая сцена)
    el.querySelectorAll("[data-setentry]").forEach(b => b.addEventListener("click", async e => {
      e.stopPropagation();
      const sc = game.scenes.get(b.dataset.setentry); if (!sc) return;
      if (canvas?.scene?.id !== sc.id) { ui.notifications?.warn("Откройте эту сцену и выберите токен, чтобы задать точку входа."); return; }
      const tok = (canvas?.tokens?.controlled || [])[0];
      if (!tok) { ui.notifications?.warn("Выберите один токен — его позиция станет точкой входа."); return; }
      await sc.update({ [`flags.${NEXUS_SCOPE}.${SCENE_FLAG}.entry`]: { x: tok.document.x, y: tok.document.y } });
      ui.notifications?.info(`Точка входа для «${sc.name}» задана.`);
      this.render();
    }));
  }

  async _promptText(title, value, cb) {
    const val = await DialogV2.prompt({
      window: { title },
      classes: ["warhammer-dbc", "wh-sx-dlg"],
      position: { width: 380 },
      content: `<div class="ss-gen"><label class="ss-gen-field"><span>${esc(title)}</span><input type="text" id="nx-txt" name="txt" value="${esc(value || "")}" autofocus/></label></div>`,
      ok: { icon: "fas fa-check", label: "OK", callback: (_ev, btn) => (btn.form?.querySelector("#nx-txt")?.value || "").trim() },
      rejectClose: false
    });
    if (val !== null && val !== undefined) await cb(val);
  }

  async close(options) { _instance = null; return super.close(options); }
}

let _instance = null;
export function openSceneNexus() {
  if (!_instance) _instance = new SceneNexus();
  _instance.render(true);
  return _instance;
}
let _snRaf = 0;
export function refreshSceneNexus() {
  if (!_instance?.rendered || _snRaf) return;
  _snRaf = requestAnimationFrame(() => {
    _snRaf = 0;
    if (_instance?.rendered) _instance.render(false);
  });
}
