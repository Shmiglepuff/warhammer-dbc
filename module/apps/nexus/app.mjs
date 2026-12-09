// module/apps/nexus/app.mjs
// Класс SceneNexus (когитаторное окно «Нексус Сцен») и синглтон-открытие / обновление.

import {
  NEXUS_SCOPE, SCENE_FLAG, sceneGroups, getGroup, sceneNexus,
  createGroup, renameGroup, setGroupColor, deleteGroup, moveGroup,
  addSceneToGroup, removeSceneFromGroup,
  createSubgroup, renameSubgroup, deleteSubgroup, assignSceneToSub, unassignScene
} from "../../constants/scene-nexus.mjs";
import { openVeilMystic } from "../veil.mjs";
import { openEnvironment } from "../environment.mjs";
import { esc } from "../../helpers/html.mjs";
import { NEXUS_CARD_TEMPLATE, ensureTemplates } from "../../helpers/template-loader.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import { requestSceneTeleport } from "./teleport.mjs";
import { buildNexusContext, buildTokenTipContent } from "./context.mjs";

const _dialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2;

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
    this._collapsed = this._loadCollapsed();
    try { this._compact = localStorage.getItem("wh-nexus-compact") === "1"; } catch { this._compact = false; }
    this._query = "";
  }

  _loadCollapsed() { try { return JSON.parse(localStorage.getItem("wh-nexus-collapsed") || "{}") || {}; } catch { return {}; } }
  _saveCollapsed() { try { localStorage.setItem("wh-nexus-collapsed", JSON.stringify(this._collapsed)); } catch { /* приватный режим */ } }
  _toggleCollapse(id) { this._collapsed[id] = !this._collapsed[id]; this._saveCollapsed(); this.render(false); }

  async getData() {
    await ensureTemplates([NEXUS_CARD_TEMPLATE]);
    return buildNexusContext({
      collapsed: this._collapsed,
      compact: this._compact,
      query: this._query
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

    // Клик по карточке — телепорт выбранных токенов.
    el.querySelectorAll("[data-jump]").forEach(c => c.addEventListener("click", ev => {
      if (ev.target.closest("[data-card-tool]")) return;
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
      try { localStorage.setItem("wh-nexus-compact", this._compact ? "1" : "0"); } catch { /* приватный режим */ }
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

    // Подсказка со списком токенов сцены при наведении на карточку (только ГМ).
    el.querySelectorAll(".wh-nx-card").forEach(card => {
      const sc = game.scenes.get(card.dataset.jump);
      if (!sc) return;
      card.addEventListener("mouseenter", () => {
        try {
          const c = this._tokenTipContent(sc);
          game.tooltip.activate(card, { content: c, cssClass: "wh-nx-tip-tt" });
        } catch (e) {
          console.error("Warhammer DBC | Нексус tooltip activate:", e);
          ui.notifications?.error("Нексус: не удалось показать подсказку токенов.");
        }
      });
      card.addEventListener("mouseleave", () => {
        try {
          game.tooltip.deactivate();
        } catch (e) {
          console.error("Warhammer DBC | Нексус tooltip deactivate:", e);
          ui.notifications?.error("Нексус: не удалось скрыть подсказку токенов.");
        }
      });
    });

    // Создать группу
    el.querySelector("[data-act=addGroup]")?.addEventListener("click", async () => {
      await createGroup("Новая группа"); this.render();
    });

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
      const first = (g.sceneIds || []).map(id => game.scenes.get(id)).find(Boolean);
      if (!first) { ui.notifications?.warn("В группе нет сцен — добавьте сцену, чтобы задать Завесу."); return; }
      try {
        await first.view();
      } catch (e) {
        console.error("Warhammer DBC | Нексус [data-gveil] first.view():", e);
        ui.notifications?.error(`Нексус: не удалось открыть сцену «${first.name}» для настройки Завесы.`);
        return;
      }
      openVeilMystic();
    }));
    el.querySelectorAll("[data-genv]").forEach(b => b.addEventListener("click", async () => {
      const g = getGroup(b.dataset.genv); if (!g) return;
      const first = (g.sceneIds || []).map(id => game.scenes.get(id)).find(Boolean);
      if (!first) { ui.notifications?.warn("В группе нет сцен — добавьте сцену, чтобы задать Окружение."); return; }
      try {
        await first.view();
      } catch (e) {
        console.error("Warhammer DBC | Нексус [data-genv] first.view():", e);
        ui.notifications?.error(`Нексус: не удалось открыть сцену «${first.name}» для настройки Окружения.`);
        return;
      }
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
    if (_snRaf) {
      cancelAnimationFrame(_snRaf);
      _snRaf = 0;
    }
    if (_instance === this) _instance = null;
    return super.close(options);
  }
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
