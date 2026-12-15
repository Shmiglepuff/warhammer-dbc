// module/apps/cogitator/manager.mjs
// Менеджер когитаторов: поиск, фильтры, кнопки на текущей сцене, стартовые пресеты,
// папки с drag-and-drop, трансляция и быстрое открытие/правка консолей.

import { esc } from "../../helpers/html.mjs";
import { COG_PRESETS } from "../cogitator-gen.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import {
  NS, FLAG, secLabel, userQualifiesBinary, canEditCogitator, getCogOwnerIds, buildOwnerOwnershipPatch,
  getCog, listCogitators, countCogActions,
  ensureCogRoot, cogRoot, cogSubfolders, createCogitator,
  _consoles, getCogManager, setCogManager
} from "./model.mjs";
import { safeCssColor } from "./render-text.mjs";
import { CogCast } from "./cast.mjs";
import { openCogitator, resetCogitatorHacks } from "./console.mjs";
import { quickGenerate } from "./generator.mjs";
import {
  listSceneCogPins, startPinPlacement, updateSceneCogPin,
  removeSceneCogPin, panToSceneCogPin, clampPinSize, promptPinSize
} from "./scene-pins.mjs";

const MGR_FOLDER_ORDER_PREFIX = "wh-cog-mgr-folder-order:";

function mgrOrderStorageKey() {
  const wid = globalThis.game?.world?.id || "default";
  return `${MGR_FOLDER_ORDER_PREFIX}${wid}`;
}

function readLocalFolderOrder() {
  try {
    const raw = globalThis.localStorage?.getItem?.(mgrOrderStorageKey());
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter(x => typeof x === "string" && x) : [];
  } catch { return []; }
}

function writeLocalFolderOrder(ids) {
  try {
    globalThis.localStorage?.setItem?.(mgrOrderStorageKey(), JSON.stringify(ids));
  } catch { /* ignore storage quota */ }
}

/**
 * Упорядочивает подпапки менеджера когитаторов:
 * 1) по пользовательскому порядку (localOrder — для игроков) или `Folder.sort` (для ГМа и базового вида),
 * 2) при равенстве — по алфавиту (`ru`).
 */
export function sortManagerSubfolders(folders = [], localOrder = []) {
  const list = Array.isArray(folders) ? folders.slice() : [];
  const rank = new Map();
  if (Array.isArray(localOrder)) {
    localOrder.forEach((id, i) => { if (id && !rank.has(id)) rank.set(id, i); });
  }
  return list.sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : Number.POSITIVE_INFINITY;
    const rb = rank.has(b.id) ? rank.get(b.id) : Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra - rb;
    const sa = Number.isFinite(Number(a.sort)) ? Number(a.sort) : 0;
    const sb = Number.isFinite(Number(b.sort)) ? Number(b.sort) : 0;
    if (sa !== sb) return sa - sb;
    return String(a.name || "").localeCompare(String(b.name || ""), "ru");
  });
}

/** Возвращает новый массив ID после сдвига `folderId` на `dir` (-1/+1) или относительно `targetId` ("before"/"after"). */
export function computeReorderedIds(ids = [], folderId, { dir = 0, targetId = "", pos = "before" } = {}) {
  const arr = Array.isArray(ids) ? ids.filter(Boolean) : [];
  const cur = arr.indexOf(folderId);
  if (cur < 0) return null;
  if (dir) {
    const next = cur + (dir < 0 ? -1 : 1);
    if (next < 0 || next >= arr.length) return null;
    const out = arr.slice();
    const tmp = out[cur];
    out[cur] = out[next];
    out[next] = tmp;
    return out;
  }
  if (!targetId || targetId === folderId || !arr.includes(targetId)) return null;
  const out = arr.slice();
  const [moved] = out.splice(cur, 1);
  const tgtIdx = out.indexOf(targetId);
  const insertAt = pos === "after" ? tgtIdx + 1 : tgtIdx;
  out.splice(Math.max(0, insertAt), 0, moved);
  return out;
}

export class CogitatorManager extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "wh-cogitator-manager",
      classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-cog-manager"],
      title: "Когитаторы",
      template: "systems/warhammer-dbc/templates/apps/cogitator-manager.hbs",
      width: 860, height: 660, resizable: true
    });
  }

  constructor(options = {}) {
    super(options);
    this._filter = "all"; // all | scene | players
    this._query = "";
  }

  getData() {
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const isGM = game.user.isGM;
    const root = cogRoot();
    const rootId = root?.id || "";
    const localOrder = isGM ? [] : readLocalFolderOrder();
    const subs = sortManagerSubfolders(cogSubfolders(root), localOrder);
    const subIdSet = new Set(subs.map(f => f.id));

    const activeScene = canvas?.scene || null;
    const rawPins = activeScene ? listSceneCogPins(activeScene) : [];
    const pinCountByJournal = new Map();
    const scenePins = [];
    for (const p of rawPins) {
      const j = game.journal.get(p.journalId);
      const d = j ? getCog(j) : null;
      if (!j || !d) continue;
      if (!isGM && (p.hidden || !j.testUserPermission(game.user, "OBSERVER"))) continue;
      pinCountByJournal.set(p.journalId, (pinCountByJournal.get(p.journalId) || 0) + 1);
      scenePins.push({
        id: p.id,
        journalId: p.journalId,
        label: p.label || d.title || j.name,
        size: clampPinSize(p.size),
        hidden: !!p.hidden,
        locked: !!p.locked && !(Array.isArray(d.hackedPages) && d.hackedPages.length),
        fg: safeCssColor(d?.theme?.fg, "#33ff66"),
        icon: COG_PRESETS[d?.preset]?.icon || "fa-terminal"
      });
    }

    const q = this._query.trim().toLowerCase();
    const allRows = listCogitators().map(j => {
      const d = getCog(j);
      const start = d?.pages?.find(p => p.id === d.startPage) || d?.pages?.[0];
      const qualifies = isGM || userQualifiesBinary(d);
      let preview;
      if (!isGM && start?.locked) {
        preview = "[ДОСТУП ЗАКРЫТ]";
      } else {
        let rawPrev = String(start?.body || "")
          .replace(/【B】[\s\S]*?【\/B】/g, "[ЗАБЛОКИРОВАНО]");
        if (!qualifies) rawPrev = rawPrev.replace(/【TP】[\s\S]*?【\/TP】/g, "[БИНАРНЫЙ КАНТ]");
        if (!isGM) rawPrev = rawPrev.replace(/【S】[\s\S]*?【\/S】/g, "[СКРАПКОД]");
        preview = rawPrev
          .replace(/【L:[^】]*】|【\/L】|【TP】|【\/TP】|【S】|【\/S】/g, "")
          .split("\n").slice(0, 8).join("\n");
      }
      const rawFid = j.folder?.id || "";
      const groupFolderId = subIdSet.has(rawFid) ? rawFid : rootId;
      const pinCount = pinCountByJournal.get(j.id) || 0;
      const actionsCount = countCogActions(d);
      const hacked = Array.isArray(d?.hackedPages) && d.hackedPages.length > 0;
      const ownerIds = getCogOwnerIds(d);
      const ownerNames = ownerIds.map(uid => game.users.get(uid)?.name || "").filter(Boolean);
      const ownerName = ownerNames.length <= 2
        ? ownerNames.join(", ")
        : `${ownerNames.slice(0, 2).join(", ")} +${ownerNames.length - 2}`;
      const ownerFullNames = ownerNames.join(", ");
      const canEdit = canEditCogitator(j);
      return {
        id: j.id,
        title: d?.title || j.name,
        pages: d?.pages?.length || 0,
        actionsCount,
        hacked,
        ownerUserId: ownerIds[0] || "",
        ownerIds,
        hasOwners: ownerIds.length > 0,
        ownerName,
        ownerFullNames,
        canEdit,
        onScene: pinCount > 0,
        pinCount,
        preview,
        fg: safeCssColor(d?.theme?.fg, "#33ff66"),
        bg: safeCssColor(d?.theme?.bg, "#020a04"),
        icon: COG_PRESETS[d?.preset]?.icon || "fa-terminal",
        sec: secLabel(d?.security).toLowerCase(),
        casting: CogCast.isCasting(j.id),
        playerAccess: (j.ownership?.default ?? 0) >= L.OBSERVER || ownerIds.length > 0,
        folderId: groupFolderId
      };
    });

    const rows = allRows.filter(r => {
      if (this._filter === "scene" && !r.onScene) return false;
      if (this._filter === "players" && !r.playerAccess) return false;
      if (q && !r.title.toLowerCase().includes(q) && !r.preview.toLowerCase().includes(q)) return false;
      return true;
    });

    const mkGroup = (id, name, deletable) => ({ id, name, deletable, rows: rows.filter(r => r.folderId === (id || "")) });
    const rawGroups = [
      mkGroup(rootId, "КОГИТАТОРЫ", false),
      ...subs.map(f => mkGroup(f.id, f.name, true))
    ].filter(g => (isGM && !q && this._filter === "all") || g.rows.length);
    const movableSubGroups = rawGroups.filter(g => g.deletable);
    const groups = rawGroups.map(g => {
      const mIdx = g.deletable ? movableSubGroups.indexOf(g) : -1;
      const canMove = mIdx >= 0 && movableSubGroups.length > 1;
      return {
        ...g,
        canMove,
        isFirstMovable: mIdx === 0,
        isLastMovable: mIdx === movableSubGroups.length - 1
      };
    });

    const starterPresets = Object.entries(COG_PRESETS).map(([key, p]) => ({
      key,
      label: p.label,
      desc: p.desc,
      icon: p.icon,
      fg: safeCssColor(p.theme?.fg, "#33ff66")
    }));

    return {
      isGM,
      groups,
      totalCount: allRows.length,
      sceneCount: allRows.filter(r => r.onScene).length,
      playersCount: allRows.filter(r => r.playerAccess).length,
      filter: this._filter,
      query: this._query,
      hasScene: Boolean(activeScene),
      sceneName: activeScene?.name || "",
      scenePins,
      starterPresets,
      showStarter: isGM && allRows.length === 0,
      hasRoot: !!root,
      casting: CogCast.isCasting()
    };
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html instanceof HTMLElement ? html : (html?.[0] ?? html);

    const searchInp = el.querySelector("[data-cog-search]");
    if (searchInp) {
      searchInp.addEventListener("input", () => {
        this._query = searchInp.value;
        const caret = searchInp.selectionStart;
        this.render(false);
        setTimeout(() => {
          const next = this.element?.querySelector?.("[data-cog-search]");
          if (next) { next.focus(); next.setSelectionRange?.(caret, caret); }
        }, 0);
      });
    }
    el.querySelectorAll("[data-cog-filter]").forEach(b => b.addEventListener("click", () => {
      this._filter = b.dataset.cogFilter || "all";
      this.render(false);
    }));
    el.querySelectorAll("[data-starter-preset]").forEach(b => b.addEventListener("click", () => {
      quickGenerate(b.dataset.starterPreset);
    }));

    el.querySelector("[data-act=create]")?.addEventListener("click", async () => {
      const root = await ensureCogRoot();
      const folderId = await this._promptCreate(root);
      if (folderId === undefined) return;
      const j = await createCogitator(folderId);
      this.render(false);
      openCogitator(j.id, true)._lastRenderPromise?.catch(() => {
        ui.notifications?.error("Не удалось открыть когитатор — подробности в консоли.");
      });
    });
    el.querySelector("[data-act=quick]")?.addEventListener("click", () => quickGenerate());
    el.querySelector("[data-act=caststop]")?.addEventListener("click", () => {
      CogCast.stop();
      this.render(false);
      _consoles.forEach(c => c.rendered && c.render(false));
    });
    el.querySelectorAll("[data-cast]").forEach(b => b.addEventListener("click", async () => {
      const jid = b.dataset.cast;
      try {
        if (CogCast.isCasting(jid)) CogCast.stop();
        else {
          const app = openCogitator(jid, false);
          await app._lastRenderPromise;
          await CogCast.start(app);
          await app.render(false);
        }
        this.render(false);
      } catch (err) {
        console.error("warhammer-dbc | cogitator cast failed:", err);
        ui.notifications?.error("Не удалось запустить трансляцию когитатора — подробности в консоли.");
      }
    }));
    el.querySelectorAll("[data-pin]").forEach(b => b.addEventListener("click", () => {
      startPinPlacement(b.dataset.pin);
    }));
    el.querySelectorAll("[data-pin-pan]").forEach(b => b.addEventListener("click", () => {
      panToSceneCogPin(b.dataset.pinPan);
    }));
    el.querySelectorAll("[data-pin-size]").forEach(b => b.addEventListener("click", async () => {
      const pid = b.dataset.pinSize;
      const cur = listSceneCogPins(canvas?.scene).find(p => p.id === pid);
      if (cur) await promptPinSize(cur);
    }));
    el.querySelectorAll("[data-pin-vis]").forEach(b => b.addEventListener("click", async () => {
      const pid = b.dataset.pinVis;
      const cur = listSceneCogPins(canvas?.scene).find(p => p.id === pid);
      if (cur) await updateSceneCogPin(pid, { hidden: !cur.hidden });
    }));
    el.querySelectorAll("[data-pin-del]").forEach(b => b.addEventListener("click", async () => {
      await removeSceneCogPin(b.dataset.pinDel);
    }));

    el.querySelectorAll("[data-act=createfolder]").forEach(b => b.addEventListener("click", async () => {
      const name = await this._promptFolderName();
      if (name) {
        const root = await ensureCogRoot();
        const existing = sortManagerSubfolders(cogSubfolders(root));
        const maxSort = existing.reduce((m, f) => Math.max(m, Number(f.sort) || 0), 0);
        await Folder.create({ name, type: "JournalEntry", folder: root?.id || null, sort: maxSort + 10000 });
        this.render(false);
      }
    }));

    const applyMgrFolderOrder = async (folderId, opts) => {
      const root = cogRoot();
      const isGM = game.user.isGM;
      const allSubs = sortManagerSubfolders(cogSubfolders(root), isGM ? [] : readLocalFolderOrder());
      const visibleIds = [...el.querySelectorAll(".wh-cog-folder[data-mgrfolder]")].map(n => n.dataset.mgrfolder).filter(Boolean);
      const nextVis = computeReorderedIds(visibleIds, folderId, opts);
      if (!nextVis) return;
      // Встраиваем обновлённый порядок видимых подпапок в общий список, сохраняя скрытые на своих местах
      const visSet = new Set(visibleIds);
      let cursor = 0;
      const fullIds = allSubs.map(f => (visSet.has(f.id) ? nextVis[cursor++] : f.id));
      if (isGM) {
        await Folder.updateDocuments(fullIds.map((id, idx) => ({ _id: id, sort: (idx + 1) * 10000 })));
      } else {
        writeLocalFolderOrder(fullIds);
      }
      this.render(false);
    };

    el.querySelectorAll("[data-mgrfolder-up]").forEach(b => b.addEventListener("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      await applyMgrFolderOrder(b.dataset.mgrfolderUp, { dir: -1 });
    }));
    el.querySelectorAll("[data-mgrfolder-down]").forEach(b => b.addEventListener("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      await applyMgrFolderOrder(b.dataset.mgrfolderDown, { dir: +1 });
    }));

    let mgrDrag = null;
    const clearMgrDrop = () => {
      el.querySelectorAll(".wh-cog-folder.drop-hover, .wh-cog-folder.drop-before, .wh-cog-folder.drop-after").forEach(n => {
        n.classList.remove("drop-hover", "drop-before", "drop-after");
      });
    };
    el.querySelectorAll(".wh-cog-drag[data-cogid]").forEach(h => {
      h.addEventListener("dragstart", e => {
        mgrDrag = { kind: "card", id: h.dataset.cogid };
        e.dataTransfer.setData("text/plain", `card:${h.dataset.cogid}`);
        e.dataTransfer.effectAllowed = "move";
        h.closest(".cgm-card")?.classList.add("dragging");
      });
      h.addEventListener("dragend", () => {
        mgrDrag = null;
        h.closest(".cgm-card")?.classList.remove("dragging");
        clearMgrDrop();
      });
    });
    el.querySelectorAll(".wh-cog-folder-drag[data-drag-mgrfolder]").forEach(h => {
      h.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); });
      h.addEventListener("dragstart", e => {
        mgrDrag = { kind: "folder", id: h.dataset.dragMgrfolder };
        e.dataTransfer.setData("text/plain", `mgr-folder:${mgrDrag.id}`);
        e.dataTransfer.effectAllowed = "move";
        h.closest(".wh-cog-folder")?.classList.add("is-dragging");
      });
      h.addEventListener("dragend", () => {
        mgrDrag = null;
        h.closest(".wh-cog-folder")?.classList.remove("is-dragging");
        clearMgrDrop();
      });
    });
    el.querySelectorAll("[data-dropfolder]").forEach(zone => {
      const targetMgrFid = zone.dataset.mgrfolder || "";
      zone.addEventListener("dragover", e => {
        if (!mgrDrag) return;
        if (mgrDrag.kind === "folder") {
          if (!targetMgrFid || targetMgrFid === mgrDrag.id) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const rect = zone.getBoundingClientRect();
          const before = (e.clientY - rect.top) < rect.height * 0.5;
          zone.classList.toggle("drop-before", before);
          zone.classList.toggle("drop-after", !before);
          zone.classList.remove("drop-hover");
          return;
        }
        if (mgrDrag.kind === "card" && game.user.isGM) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          zone.classList.add("drop-hover");
        }
      });
      zone.addEventListener("dragleave", e => {
        if (!zone.contains(e.relatedTarget)) zone.classList.remove("drop-hover", "drop-before", "drop-after");
      });
      zone.addEventListener("drop", async e => {
        e.preventDefault();
        zone.classList.remove("drop-hover", "drop-before", "drop-after");
        const raw = e.dataTransfer?.getData("text/plain") || "";
        const drag = mgrDrag || (raw.startsWith("mgr-folder:")
          ? { kind: "folder", id: raw.slice("mgr-folder:".length) }
          : { kind: "card", id: raw.startsWith("card:") ? raw.slice("card:".length) : raw });
        mgrDrag = null;
        if (drag.kind === "folder") {
          if (!targetMgrFid || targetMgrFid === drag.id) return;
          const rect = zone.getBoundingClientRect();
          const pos = (e.clientY - rect.top) < rect.height * 0.5 ? "before" : "after";
          await applyMgrFolderOrder(drag.id, { targetId: targetMgrFid, pos });
          return;
        }
        if (!game.user.isGM) return;
        const j = game.journal.get(drag.id); if (!j) return;
        const fid = zone.dataset.dropfolder || null;
        if ((j.folder?.id || "") !== (fid || "")) { await j.update({ folder: fid || null }); this.render(false); }
      });
    });
    el.querySelectorAll("[data-delfolder]").forEach(b => b.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const f = game.folders.get(b.dataset.delfolder); if (!f) return;
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc", "wh-holo"],
        window: { title: "Удалить папку?" },
        content: `<p>Удалить папку «${esc(f.name)}»? Когитаторы переместятся в корень.</p>`,
        rejectClose: false
      });
      if (ok) { await f.delete(); this.render(false); }
    }));
    el.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => {
      openCogitator(b.dataset.open, false)._lastRenderPromise?.catch(() => {
        ui.notifications?.error("Не удалось открыть когитатор — подробности в консоли.");
      });
    }));
    el.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => {
      openCogitator(b.dataset.edit, true)._lastRenderPromise?.catch(() => {
        ui.notifications?.error("Не удалось открыть когитатор для правки — подробности в консоли.");
      });
    }));
    el.querySelectorAll("[data-reset-hack]").forEach(b => b.addEventListener("click", async () => {
      if (!game.user.isGM) return;
      const j = game.journal.get(b.dataset.resetHack);
      if (!j) return;
      const ok = await resetCogitatorHacks(j);
      if (ok) {
        const title = getCog(j)?.title || j.name;
        ui.notifications?.info(`Когитатор «${title}»: взлом сброшен, защита восстановлена.`);
        this.render(false);
      }
    }));
    el.querySelectorAll("[data-access]").forEach(b => b.addEventListener("click", async () => {
      const j = game.journal.get(b.dataset.access); if (!j) return;
      const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
      const cur = j.ownership?.default ?? 0;
      await j.update({ "ownership.default": cur >= L.OBSERVER ? L.NONE : L.OBSERVER });
      this.render(false);
    }));
    el.querySelectorAll("[data-owner]").forEach(b => b.addEventListener("click", async () => {
      if (!game.user.isGM) return;
      const j = game.journal.get(b.dataset.owner);
      const cog = j ? getCog(j) : null;
      if (!j || !cog) return;
      const prevIds = getCogOwnerIds(cog);
      const prevSet = new Set(prevIds);
      const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
      const isPrivate = (j.ownership?.default ?? 0) < L.OBSERVER;
      const players = game.users.filter(u => !u.isGM);
      const chips = players.length
        ? players.map(u => `<label class="cgq-owner-chip"><input type="checkbox" name="uids" value="${esc(u.id)}" ${prevSet.has(u.id) ? "checked" : ""}/><span>${esc(u.name)}</span></label>`).join("")
        : `<p class="cog-dlg-hint">В мире пока нет игроков (кроме ГМа).</p>`;
      const res = await foundry.applications.api.DialogV2.prompt({
        classes: ["warhammer-dbc", "wh-holo"],
        window: { title: `Владельцы когитатора — ${cog.title || j.name}` },
        content: `<div class="cog-dlg">
          <div class="cgq-owners">
            <span class="cgq-owners-lbl">Игроки-владельцы (могут сами редактировать когитатор и вести журнал):</span>
            <div class="cgq-owners-grid">${chips}</div>
          </div>
          <label style="flex-direction:row;align-items:center;gap:6px;margin-top:8px;">
            <input type="checkbox" name="priv" ${isPrivate ? "checked" : ""}/>
            <span>Сделать приватным (видят только выбранные владельцы и ГМ)</span>
          </label>
        </div>`,
        ok: {
          label: "Сохранить",
          callback: (_e, btn) => ({
            uids: [...(btn.form?.querySelectorAll('input[name="uids"]:checked') || [])].map(cb => cb.value).filter(Boolean),
            priv: Boolean(btn.form?.elements?.priv?.checked)
          })
        },
        rejectClose: false
      });
      if (!res) return;
      const nextIds = [...new Set(res.uids)];
      const patch = {
        [`flags.${NS}.${FLAG}.ownerUserIds`]: nextIds,
        [`flags.${NS}.${FLAG}.ownerUserId`]: nextIds[0] || "",
        ...buildOwnerOwnershipPatch(prevIds, nextIds, { makePrivate: res.priv })
      };
      await j.update(patch);
      const names = nextIds.map(id => game.users.get(id)?.name || id);
      ui.notifications?.info(names.length ? `Владельцы когитатора: ${names.join(", ")}.` : "Все личные владельцы сняты.");
      this.render(false);
    }));
    el.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
      const j = game.journal.get(b.dataset.del); if (!j) return;
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc", "wh-holo"],
        window: { title: "Удалить когитатор?" },
        content: `<p>Удалить «${esc(j.name)}» безвозвратно?</p>`,
        rejectClose: false
      });
      if (ok) { await j.delete(); this.render(false); }
    }));
  }

  _promptFolderName() {
    return foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc", "wh-holo"],
      window: { title: "Новая папка" },
      content: `<div class="cog-dlg"><label>Название папки<input name="fn" autofocus/></label></div>`,
      ok: { label: "Создать", callback: (_ev, btn) => (btn.form?.querySelector("[name=fn]")?.value || "").trim() },
      rejectClose: false
    });
  }

  async _promptCreate(root) {
    const subs = cogSubfolders(root).sort((a, b) => a.name.localeCompare(b.name, "ru"));
    const opts = [
      `<option value="${esc(root?.id || "")}">КОГИТАТОРЫ (корень)</option>`,
      ...subs.map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`)
    ].join("");
    const res = await foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc", "wh-holo"],
      window: { title: "Новый когитатор" },
      content: `<div class="cog-dlg"><label>Папка<select name="folder">${opts}</select></label></div>`,
      ok: { label: "Создать", callback: (_ev, btn) => btn.form?.querySelector("[name=folder]")?.value ?? "" },
      rejectClose: false
    });
    return res === null ? undefined : res;
  }
}

export async function openCogitatorManager() {
  let mgr = getCogManager();
  if (!mgr) {
    mgr = new CogitatorManager();
    setCogManager(mgr);
  }
  await Promise.all([ensureStyle("cogitator"), ensureCogRoot()]);
  mgr.render(true);
  return mgr;
}
