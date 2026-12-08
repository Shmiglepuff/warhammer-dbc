// module/apps/cogitator/manager.mjs
// Менеджер когитаторов: список, папки, доступ игрокам, drag-and-drop и открытие консолей.

import { esc } from "../../helpers/html.mjs";
import { COG_PRESETS } from "../cogitator-gen.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import {
  secLabel, userQualifiesBinary, getCog, listCogitators,
  ensureCogRoot, cogRoot, cogSubfolders, createCogitator,
  _consoles, getCogManager, setCogManager
} from "./model.mjs";
import { safeCssColor } from "./render-text.mjs";
import { CogCast } from "./cast.mjs";
import { openCogitator } from "./console.mjs";
import { quickGenerate } from "./generator.mjs";

export class CogitatorManager extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "wh-cogitator-manager",
      classes: ["warhammer-dbc", "wh-holo", "wh-cog-manager"],
      title: "Когитаторы",
      template: "systems/warhammer-dbc/templates/apps/cogitator-manager.hbs",
      width: 760, height: 620, resizable: true
    });
  }

  getData() {
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const isGM = game.user.isGM;
    const root = cogRoot();
    const rootId = root?.id || "";
    const subs = cogSubfolders(root).sort((a, b) => a.name.localeCompare(b.name, "ru"));
    const subIdSet = new Set(subs.map(f => f.id));

    // Показываем все доступные когитаторы по флагу, не требуя наличия папки cogRoot
    // (иначе игроки не видят когитаторы до того, как ГМ создаст корневую папку).
    const rows = listCogitators().map(j => {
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
          .split("\n").slice(0, 9).join("\n");
      }
      const rawFid = j.folder?.id || "";
      const groupFolderId = subIdSet.has(rawFid) ? rawFid : rootId;
      return {
        id: j.id,
        title: d?.title || j.name,
        pages: d?.pages?.length || 0,
        preview,
        fg: safeCssColor(d?.theme?.fg, "#33ff66"),
        bg: safeCssColor(d?.theme?.bg, "#020a04"),
        icon: COG_PRESETS[d?.preset]?.icon || "fa-terminal",
        sec: secLabel(d?.security).toLowerCase(),
        casting: CogCast.isCasting(j.id),
        playerAccess: (j.ownership?.default ?? 0) >= L.OBSERVER,
        folderId: groupFolderId
      };
    });

    const mkGroup = (id, name, deletable) => ({ id, name, deletable, rows: rows.filter(r => r.folderId === (id || "")) });
    const groups = [
      mkGroup(rootId, "КОГИТАТОРЫ", false),
      ...subs.map(f => mkGroup(f.id, f.name, true))
    ].filter(g => isGM || g.rows.length);

    return { isGM, groups, hasRoot: !!root, casting: CogCast.isCasting() };
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html instanceof HTMLElement ? html : (html?.[0] ?? html);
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
          CogCast.start(app);
          await app.render(false);
        }
        this.render(false);
      } catch (err) {
        console.error("warhammer-dbc | cogitator cast failed:", err);
        ui.notifications?.error("Не удалось запустить трансляцию когитатора — подробности в консоли.");
      }
    }));
    el.querySelector("[data-act=createfolder]")?.addEventListener("click", async () => {
      const name = await this._promptFolderName();
      if (name) {
        const root = await ensureCogRoot();
        await Folder.create({ name, type: "JournalEntry", folder: root?.id || null });
        this.render(false);
      }
    });

    el.querySelectorAll(".wh-cog-drag[data-cogid]").forEach(h => {
      h.addEventListener("dragstart", e => {
        e.dataTransfer.setData("text/plain", h.dataset.cogid);
        e.dataTransfer.effectAllowed = "move";
        h.closest(".cgm-card")?.classList.add("dragging");
      });
      h.addEventListener("dragend", () => h.closest(".cgm-card")?.classList.remove("dragging"));
    });
    el.querySelectorAll("[data-dropfolder]").forEach(zone => {
      zone.addEventListener("dragover", e => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; zone.classList.add("drop-hover"); });
      zone.addEventListener("dragleave", e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove("drop-hover"); });
      zone.addEventListener("drop", async e => {
        e.preventDefault(); zone.classList.remove("drop-hover");
        const j = game.journal.get(e.dataTransfer.getData("text/plain")); if (!j) return;
        const fid = zone.dataset.dropfolder || null;
        if ((j.folder?.id || "") !== (fid || "")) { await j.update({ folder: fid || null }); this.render(false); }
      });
    });
    el.querySelectorAll("[data-delfolder]").forEach(b => b.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const f = game.folders.get(b.dataset.delfolder); if (!f) return;
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc"],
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
    el.querySelectorAll("[data-access]").forEach(b => b.addEventListener("click", async () => {
      const j = game.journal.get(b.dataset.access); if (!j) return;
      const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
      const cur = j.ownership?.default ?? 0;
      await j.update({ "ownership.default": cur >= L.OBSERVER ? L.NONE : L.OBSERVER });
      this.render(false);
    }));
    el.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
      const j = game.journal.get(b.dataset.del); if (!j) return;
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc"],
        window: { title: "Удалить когитатор?" },
        content: `<p>Удалить «${esc(j.name)}» безвозвратно?</p>`,
        rejectClose: false
      });
      if (ok) { await j.delete(); this.render(false); }
    }));
  }

  _promptFolderName() {
    return foundry.applications.api.DialogV2.prompt({
      classes: ["warhammer-dbc"],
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
      classes: ["warhammer-dbc"],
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
  await ensureCogRoot();
  mgr.render(true);
  return mgr;
}
