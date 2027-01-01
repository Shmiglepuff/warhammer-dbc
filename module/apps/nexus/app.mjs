// module/apps/nexus/app.mjs
// Класс SceneNexus (когитаторное окно «Нексус Сцен») и синглтон-открытие / обновление.

import {
  NEXUS_SCOPE, SCENE_FLAG, sceneGroups, getGroup, getSubgroup, sceneNexus, isShipMapGroup,
  createGroup, renameGroup, setGroupColor, deleteGroup, moveGroup,
  addSceneToGroup, removeSceneFromGroup,
  createSubgroup, renameSubgroup, deleteSubgroup, assignSceneToSub, unassignScene,
  normalizeNightTerror, writeGroupNight, writeSubgroupNight, clearSubgroupNight
} from "../../constants/scene-nexus.mjs";
import { openVeilMystic } from "../veil/boot.mjs";
import { openEnvironment } from "../environment.mjs";
import { applyNightToScenes } from "../../nightlords/core.mjs";
import { esc } from "../../helpers/html.mjs";
import { NEXUS_CARD_TEMPLATE, NEXUS_SHIP_MAP_TEMPLATE, NEXUS_SHIP_MAP_INSPECTOR_TEMPLATE, ensureTemplates } from "../../helpers/template-loader.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import { requestSceneTeleport } from "./teleport.mjs";
import { buildNexusContext, buildTokenTipContent } from "./context.mjs";
import { bindShipMapListeners } from "./ship-map.mjs";

const _dialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2;

function _defaultWindowSize() {
  const vw = Number(globalThis.window?.innerWidth) || 1600;
  const vh = Number(globalThis.window?.innerHeight) || 1000;
  return {
    width: Math.min(1580, Math.max(620, vw - 36)),
    height: Math.min(960, Math.max(460, vh - 36))
  };
}

let _instance = null;
let _snRaf = 0;

export class SceneNexus extends WhAppBase {
  static get defaultOptions() {
    const { width, height } = _defaultWindowSize();
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "wh-scene-nexus",
      classes: ["warhammer-dbc", "wh-scene-nexus", "wh-sx-win"],
      title: "Нексус Сцен",
      template: "systems/warhammer-dbc/templates/apps/scene-nexus.hbs",
      width, height, resizable: true,
      scrollY: [".wh-nx-body", ".wh-nx-nav"]
    });
  }

  constructor(...args) {
    super(...args);
    this._collapsed = this._loadCollapsed();
    try { this._compact = localStorage.getItem("wh-nexus-compact") === "1"; } catch { this._compact = false; }
    try { this._editMode = localStorage.getItem("wh-nexus-edit") === "1"; } catch { this._editMode = false; }
    try { this._activeGroup = localStorage.getItem("wh-nexus-group") || "all"; } catch { this._activeGroup = "all"; }
    this._visFilter = "all";
    this._query = "";
    this._pendingScrollSub = "";
    this._shipStates = {};
  }

  _shipStateFor(groupId) {
    if (!this._shipStates[groupId]) {
      this._shipStates[groupId] = {
        viewCards: false,
        drawerOpen: false,
        localEdit: false,
        deckSubId: "",
        speed: "",
        originSceneId: "",
        selectedNodeId: "",
        panelTab: "sector",
        inspQuery: "",
        zoom: 1,
        panX: 0,
        panY: 0,
        lastRoute: null
      };
    }
    return this._shipStates[groupId];
  }

  _loadCollapsed() { try { return JSON.parse(localStorage.getItem("wh-nexus-collapsed") || "{}") || {}; } catch { return {}; } }
  _saveCollapsed() { try { localStorage.setItem("wh-nexus-collapsed", JSON.stringify(this._collapsed)); } catch { /* приватный режим */ } }
  _toggleCollapse(id) { this._collapsed[id] = !this._collapsed[id]; this._saveCollapsed(); this.render(false); }

  _setActiveGroup(groupId) {
    this._activeGroup = groupId || "all";
    try { localStorage.setItem("wh-nexus-group", this._activeGroup); } catch { /* приватный режим */ }
    this.render(false);
  }

  async getData() {
    await Promise.all([
      ensureStyle("scene-nexus"),
      ensureTemplates([NEXUS_CARD_TEMPLATE, NEXUS_SHIP_MAP_TEMPLATE, NEXUS_SHIP_MAP_INSPECTOR_TEMPLATE])
    ]);
    return buildNexusContext({
      collapsed: this._collapsed,
      compact: this._compact,
      query: this._query,
      activeGroup: this._activeGroup,
      visFilter: this._visFilter,
      editMode: this._editMode,
      shipStates: this._shipStates
    });
  }

  async requestTeleport(sceneId) {
    return requestSceneTeleport(sceneId);
  }

  _tokenTipContent(sc) {
    return buildTokenTipContent(sc);
  }

  peekScene(sceneId) {
    const sc = game.scenes.get(sceneId); if (!sc) return;
    if (canvas?.scene?.id === sc.id) { ui.notifications?.info("Вы уже смотрите эту сцену."); return; }
    if (!game.user.isGM && !sc.testUserPermission(game.user, "OBSERVER")) {
      ui.notifications?.warn("Эту сцену смотреть нельзя — Мастер не открыл к ней доступ.");
      return;
    }
    try {
      Promise.resolve(sc.view()).catch(e => {
        console.error("Warhammer DBC | Нексус peekScene:", e);
        ui.notifications?.error("Не удалось открыть сцену для просмотра.");
      });
    } catch (e) {
      console.error("Warhammer DBC | Нексус peekScene:", e);
      ui.notifications?.error("Не удалось открыть сцену для просмотра.");
    }
  }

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
    const DialogV2 = _dialogV2();

    // Прокрутка к выбранной из навигации подгруппе после рендера
    if (this._pendingScrollSub) {
      const targetKey = this._pendingScrollSub;
      this._pendingScrollSub = "";
      const subEl = [...el.querySelectorAll("[data-sub-section]")].find(n => n.dataset.subSection === targetKey);
      subEl?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    // Боковая навигация по группам и подгруппам
    el.querySelectorAll("[data-nav-group]").forEach(b => b.addEventListener("click", () => {
      this._setActiveGroup(b.dataset.navGroup);
    }));
    el.querySelectorAll("[data-nav-sub]").forEach(b => b.addEventListener("click", () => {
      const gid = b.dataset.navSubGroup;
      const key = b.dataset.navSub;
      const subId = b.dataset.navSubId || "";
      const g = getGroup(gid);
      if (isShipMapGroup(g)) {
        const st = this._shipStateFor(gid);
        if (!st.viewCards && subId) {
          st.deckSubId = (this._activeGroup === gid && st.deckSubId === subId) ? "" : subId;
          this._setActiveGroup(gid);
          return;
        }
      }
      if (this._collapsed[key]) {
        this._collapsed[key] = false;
        this._saveCollapsed();
      }
      this._pendingScrollSub = key;
      this._setActiveGroup(gid);
    }));

    // Интерактивная карта корабля (доступна и игрокам, и ГМ)
    bindShipMapListeners(el, this);

    // Клик по карточке (превью или названию) — телепорт выбранных токенов.
    el.querySelectorAll("[data-jump]").forEach(c => c.addEventListener("click", ev => {
      if (ev.target.closest("[data-card-tool]")) return;
      this.requestTeleport(c.dataset.jump);
    }));

    // Закрывать открытые меню «Ещё» (details.wh-nx-more) при клике вне них
    el.addEventListener("click", ev => {
      const curDetails = ev.target.closest("details.wh-nx-more");
      el.querySelectorAll("details.wh-nx-more[open]").forEach(d => {
        if (d !== curDetails) d.removeAttribute("open");
      });
    });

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
    const qInput = el.querySelector("[data-nxq]");
    qInput?.addEventListener("input", e => { this._query = e.target.value; applyQuery(); });
    el.querySelector("[data-act=clearQuery]")?.addEventListener("click", () => {
      this._query = "";
      if (qInput) qInput.value = "";
      applyQuery();
      qInput?.focus();
    });
    applyQuery();

    // Вид карточек, фильтр видимости, режим настройки, свернуть/развернуть всё.
    el.querySelector("[data-act=size]")?.addEventListener("click", () => {
      this._compact = !this._compact;
      try { localStorage.setItem("wh-nexus-compact", this._compact ? "1" : "0"); } catch { /* приватный режим */ }
      this.render(false);
    });
    el.querySelectorAll("[data-vis-filter]").forEach(b => b.addEventListener("click", () => {
      this._visFilter = b.dataset.visFilter || "all";
      this.render(false);
    }));
    el.querySelector("[data-act=editMode]")?.addEventListener("click", () => {
      this._editMode = !this._editMode;
      try { localStorage.setItem("wh-nexus-edit", this._editMode ? "1" : "0"); } catch { /* приватный режим */ }
      this.render(false);
    });
    const allKeys = () => sceneGroups().flatMap(g => [g.id, ...(g.subgroups || []).map(sb => `${g.id}:${sb.id}`)]);
    el.querySelector("[data-act=collapseAll]")?.addEventListener("click", () => { for (const k of allKeys()) this._collapsed[k] = true; this._saveCollapsed(); this.render(false); });
    el.querySelector("[data-act=expandAll]")?.addEventListener("click", () => { this._collapsed = {}; this._saveCollapsed(); this.render(false); });

    // Свернуть/развернуть группу или подгруппу.
    el.querySelectorAll("[data-gcollapse]").forEach(b => b.addEventListener("click", ev => {
      ev.stopPropagation();
      this._toggleCollapse(b.dataset.gcollapse);
    }));

    if (!isGM) return;

    this._syncTransitionPerms().catch(err => console.error("Warhammer DBC | Нексус syncTransitionPerms:", err));

    // Подсказка со списком токенов сцены при наведении на превью карточки (только ГМ).
    el.querySelectorAll(".wh-nx-card .wh-nx-thumb").forEach(thumb => {
      const card = thumb.closest(".wh-nx-card");
      const sc = game.scenes.get(card?.dataset.jump);
      if (!sc) return;
      thumb.addEventListener("mouseenter", () => {
        try {
          const c = this._tokenTipContent(sc);
          game.tooltip.activate(thumb, { content: c, cssClass: "wh-nx-tip-tt" });
        } catch (e) {
          console.error("Warhammer DBC | Нексус tooltip activate:", e);
          ui.notifications?.error("Нексус: не удалось показать подсказку токенов.");
        }
      });
      thumb.addEventListener("mouseleave", () => {
        try {
          game.tooltip.deactivate();
        } catch (e) {
          console.error("Warhammer DBC | Нексус tooltip deactivate:", e);
          ui.notifications?.error("Нексус: не удалось скрыть подсказку токенов.");
        }
      });
    });

    // Создать группу
    el.querySelectorAll("[data-act=addGroup]").forEach(b => b.addEventListener("click", async () => {
      const gid = await createGroup("Новая группа");
      if (typeof gid === "string" && gid) {
        this._editMode = true;
        try { localStorage.setItem("wh-nexus-edit", "1"); } catch { /* приватный режим */ }
        this._activeGroup = gid;
        try { localStorage.setItem("wh-nexus-group", gid); } catch { /* приватный режим */ }
      }
      this.render();
    }));

    // Заголовок группы: переименовать / цвет / порядок / удалить / Завеса / Окружение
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
      openVeilMystic({ groupId: g.id });
    }));
    el.querySelectorAll("[data-genv]").forEach(b => b.addEventListener("click", async () => {
      const g = getGroup(b.dataset.genv); if (!g) return;
      openEnvironment({ target: "group", groupId: g.id });
    }));
    el.querySelectorAll("[data-subveil]").forEach(b => b.addEventListener("click", async () => {
      const gid = b.dataset.subveil, sid = b.dataset.sub;
      if (!getSubgroup(gid, sid)) return;
      openVeilMystic({ groupId: gid, subId: sid });
    }));
    el.querySelectorAll("[data-subenv]").forEach(b => b.addEventListener("click", async () => {
      const gid = b.dataset.subenv, sid = b.dataset.sub;
      if (!getSubgroup(gid, sid)) return;
      openEnvironment({ target: "subgroup", groupId: gid, subId: sid });
    }));

    // 1-клик Тьма Повелителей Ночи на все сцены группы / подгруппы
    el.querySelectorAll("[data-gnight-dark]").forEach(b => b.addEventListener("click", async () => {
      await this._quickToggleDarkness(b.dataset.gnightDark, "");
    }));
    el.querySelectorAll("[data-subnight-dark]").forEach(b => b.addEventListener("click", async () => {
      await this._quickToggleDarkness(b.dataset.subnightDark, b.dataset.sub);
    }));
    // Панель настройки Тьмы, Ужаса (0–10) и шкалы Страха на группу / подгруппу
    el.querySelectorAll("[data-gnight]").forEach(b => b.addEventListener("click", async () => {
      await this._openNightDialog(b.dataset.gnight, "");
    }));
    el.querySelectorAll("[data-subnight]").forEach(b => b.addEventListener("click", async () => {
      await this._openNightDialog(b.dataset.subnight, b.dataset.sub);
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

    // Инструменты карточки (ГМ)
    el.querySelectorAll("[data-toggleopen]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); this._toggleOpen(b.dataset.toggleopen); }));
    el.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); game.scenes.get(b.dataset.view)?.view(); }));
    el.querySelectorAll("[data-activate]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); game.scenes.get(b.dataset.activate)?.activate(); }));
    el.querySelectorAll("[data-remove]").forEach(b => b.addEventListener("click", async e => {
      e.stopPropagation();
      await removeSceneFromGroup(b.dataset.group, b.dataset.remove); this.render();
    }));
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

  async _quickToggleDarkness(groupId, subId = "") {
    const foundSub = subId ? getSubgroup(groupId, subId) : null;
    const g = foundSub ? foundSub.group : getGroup(groupId);
    if (!g) return;
    const label = foundSub ? `${g.name} / ${foundSub.subgroup.name}` : g.name;
    const sceneIds = foundSub ? (foundSub.subgroup.sceneIds || []) : (g.sceneIds || []);
    const cur = normalizeNightTerror(foundSub ? (foundSub.subgroup.night || g.night) : g.night);
    const nextLight = cur.light === "dark" ? "normal" : "dark";
    const next = {
      ...cur,
      light: nextLight,
      showFear: nextLight === "dark" ? true : cur.showFear
    };
    if (foundSub) await writeSubgroupNight(g.id, foundSub.subgroup.id, next);
    else await writeGroupNight(g.id, next);
    const n = await applyNightToScenes(sceneIds, {
      light: next.light,
      showFear: next.showFear,
      syncDarkness: next.syncDarkness,
      reason: nextLight === "dark" ? `Тьма Повелителей Ночи: ${label}` : `Свет восстановлен: ${label}`
    });
    ui.notifications?.info(
      nextLight === "dark"
        ? `«${label}»: Тьма накрыла ${n} сцен(ы).`
        : `«${label}»: обычный свет восстановлен на ${n} сцен(ах).`
    );
    this.render(false);
  }

  async _openNightDialog(groupId, subId = "") {
    const DialogV2 = _dialogV2();
    const foundSub = subId ? getSubgroup(groupId, subId) : null;
    const g = foundSub ? foundSub.group : getGroup(groupId);
    if (!g || !DialogV2) return;
    const isSub = Boolean(foundSub);
    const label = isSub ? `${g.name} / ${foundSub.subgroup.name}` : g.name;
    const sceneIds = isSub ? (foundSub.subgroup.sceneIds || []) : (g.sceneIds || []);
    const cur = normalizeNightTerror(isSub ? (foundSub.subgroup.night || g.night) : g.night);
    const hasSubOverride = isSub && Boolean(foundSub.subgroup.night);

    const lightOpts = [
      ["bright", "Яркий свет", "fa-sun"],
      ["normal", "Свет", "fa-cloud-sun"],
      ["dim", "Полутьма", "fa-cloud-moon"],
      ["dark", "Тьма (VIII)", "fa-moon"]
    ];
    const shiftOpts = [
      [-1, "2 / 5 / 8 (Повелитель Страха)"],
      [0, "3 / 6 / 9 (стандарт)"],
      [1, "4 / 7 / 10 (стойкие враги)"]
    ];

    const content = `<div class="wh-nx-ndlg">
      <div class="wh-nx-ndlg-sub">Область: <b>${esc(label)}</b> · сцен: <b>${sceneIds.length}</b></div>
      <div class="wh-nx-ndlg-presets">
        <button type="button" data-npreset="hunt"><i class="fa-solid fa-moon"></i> Охота (Тьма, Ужас 3)</button>
        <button type="button" data-npreset="terror"><i class="fa-solid fa-skull"></i> Террор (Тьма, Ужас 6)</button>
        <button type="button" data-npreset="night"><i class="fa-solid fa-droplet"></i> Ночь VIII (Тьма, Ужас 9)</button>
        <button type="button" data-npreset="reset"><i class="fa-solid fa-sun"></i> Сброс (Свет, 0)</button>
      </div>
      <div class="wh-nx-ndlg-row">
        <label>Уровень Ужаса / Страха (0–10)</label>
        <div class="wh-nx-ndlg-range">
          <input type="range" name="terrorRange" min="0" max="10" step="1" value="${cur.terror}"/>
          <input type="number" name="terror" min="0" max="10" step="1" value="${cur.terror}"/>
        </div>
      </div>
      <div class="wh-nx-ndlg-row">
        <label>Освещение сцен</label>
        <div class="wh-nx-ndlg-lights">
          ${lightOpts.map(([k, lbl, ic]) => `<label class="wh-nx-nlight ${cur.light === k ? "on" : ""}"><input type="radio" name="light" value="${k}" ${cur.light === k ? "checked" : ""}/><i class="fa-solid ${ic}"></i><span>${lbl}</span></label>`).join("")}
        </div>
      </div>
      <div class="wh-nx-ndlg-row">
        <label>Пороги эффектов Ужаса</label>
        <select name="shift">${shiftOpts.map(([v, lbl]) => `<option value="${v}" ${cur.shift === v ? "selected" : ""}>${lbl}</option>`).join("")}</select>
      </div>
      <label class="wh-nx-ndlg-chk">
        <input type="checkbox" name="showFear" ${cur.showFear ? "checked" : ""}/>
        <span>Показывать визуальную шкалу Уровня Страха на всех сценах этой ${isSub ? "подгруппы" : "группы"}</span>
      </label>
      <label class="wh-nx-ndlg-chk">
        <input type="checkbox" name="syncDarkness" ${cur.syncDarkness ? "checked" : ""}/>
        <span>Синхронизировать затемнение карты Foundry (darknessLevel) со светом Liber Noctis</span>
      </label>
      <label class="wh-nx-ndlg-chk">
        <input type="checkbox" name="resetUsed"/>
        <span>Сбросить использованные в сценах действия создания Ужаса</span>
      </label>
    </div>`;

    const buttons = [
      {
        action: "apply",
        label: `Применить (${sceneIds.length} сц.)`,
        icon: "fa-solid fa-skull",
        default: true,
        callback: (_ev, btn) => {
          const f = btn.form;
          return {
            action: "apply",
            terror: Number(f.elements.terror?.value) || 0,
            light: f.elements.light?.value || "normal",
            shift: Number(f.elements.shift?.value) || 0,
            showFear: Boolean(f.elements.showFear?.checked),
            syncDarkness: Boolean(f.elements.syncDarkness?.checked),
            resetUsed: Boolean(f.elements.resetUsed?.checked)
          };
        }
      }
    ];
    if (hasSubOverride) {
      buttons.push({
        action: "clearSub",
        label: "Наследовать от группы",
        icon: "fa-solid fa-rotate-left",
        callback: () => ({ action: "clearSub" })
      });
    }
    buttons.push({ action: "cancel", label: "Отмена", icon: "fa-solid fa-xmark", callback: () => null });

    const res = await DialogV2.wait({
      window: { title: `Тьма и Террор — ${label}`, icon: "fa-solid fa-moon" },
      classes: ["warhammer-dbc", "wh-sx-dlg"],
      position: { width: 480 },
      content,
      buttons,
      rejectClose: false,
      render: (_ev, dlg) => {
        const root = dlg?.element ?? dlg;
        if (!root?.querySelector) return;
        const rng = root.querySelector("input[name=terrorRange]");
        const num = root.querySelector("input[name=terror]");
        const radios = [...root.querySelectorAll("input[name=light]")];
        const showCb = root.querySelector("input[name=showFear]");
        const syncLights = () => {
          radios.forEach(r => r.closest(".wh-nx-nlight")?.classList.toggle("on", r.checked));
        };
        rng?.addEventListener("input", () => { if (num) num.value = rng.value; });
        num?.addEventListener("input", () => { if (rng) rng.value = num.value; });
        radios.forEach(r => r.addEventListener("change", syncLights));
        const PRESETS = {
          hunt:   { terror: 3, light: "dark", showFear: true },
          terror: { terror: 6, light: "dark", showFear: true },
          night:  { terror: 9, light: "dark", showFear: true },
          reset:  { terror: 0, light: "normal", showFear: false }
        };
        root.querySelectorAll("[data-npreset]").forEach(btn => btn.addEventListener("click", () => {
          const p = PRESETS[btn.dataset.npreset];
          if (!p) return;
          if (num) num.value = String(p.terror);
          if (rng) rng.value = String(p.terror);
          const radio = radios.find(r => r.value === p.light);
          if (radio) radio.checked = true;
          if (showCb) showCb.checked = p.showFear;
          syncLights();
        }));
      }
    });

    if (!res) return;
    if (res.action === "clearSub" && isSub) {
      await clearSubgroupNight(g.id, foundSub.subgroup.id);
      const inherited = normalizeNightTerror(g.night);
      await applyNightToScenes(sceneIds, { ...inherited, reason: `Наследовано от группы «${g.name}»` });
      ui.notifications?.info(`Подгруппа «${foundSub.subgroup.name}» теперь наследует Тьму и Террор от группы «${g.name}».`);
      this.render(false);
      return;
    }
    if (res.action === "apply") {
      const payload = normalizeNightTerror(res);
      if (isSub) await writeSubgroupNight(g.id, foundSub.subgroup.id, payload);
      else await writeGroupNight(g.id, payload);
      const n = await applyNightToScenes(sceneIds, {
        ...payload,
        resetUsed: res.resetUsed,
        reason: `Нексус (${label}): Ужас ${payload.terror}, свет ${payload.light}`
      });
      ui.notifications?.info(`«${label}»: применено к ${n} сцен(ам) (Ужас ${payload.terror}/10, ${payload.light === "dark" ? "Тьма" : payload.light === "dim" ? "Полутьма" : payload.light === "bright" ? "Яркий свет" : "Свет"}).`);
      this.render(false);
    }
  }

  async _promptText(title, value, cb) {
    const DialogV2 = _dialogV2();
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

  async close(options) {
    if (Array.isArray(this._smCleanups)) {
      for (const fn of this._smCleanups) { try { fn(); } catch { /* ignore */ } }
      this._smCleanups = [];
    }
    if (this._smEscHandler) {
      document.removeEventListener("keydown", this._smEscHandler, true);
      this._smEscHandler = null;
    }
    if (_instance === this && _snRaf) {
      cancelAnimationFrame(_snRaf);
      _snRaf = 0;
    }
    if (_instance === this) _instance = null;
    return super.close(options);
  }
}

export function openSceneNexus() {
  if (!_instance) _instance = new SceneNexus();
  _instance.render(true);
  return _instance;
}
export function refreshSceneNexus() {
  if (!_instance?.rendered || _snRaf) return;
  _snRaf = requestAnimationFrame(() => {
    _snRaf = 0;
    if (_instance?.rendered) _instance.render(false);
  });
}
