// module/sheets/star-system-sheet.mjs
// Фасад листа звёздной системы: оркестрирует контекст (star-system/context-orbit.mjs),
// слушатели и диалоги колоний/генерации (star-system/{colony,generator}-dialog.mjs).

import { WhActorSheetBase } from "./v2/legacy-sheet.mjs";
import { openContextMenu, closeContextMenu } from "./v2/dom-compat.mjs";
import { focusSystemOnMap } from "../apps/sector/boot.mjs";
import { esc } from "../helpers/html.mjs";
import { WhDialog as Dialog } from "../helpers/dialog.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";

let _ssRt = null;
let _ssRtPromise = null;
async function _ensureStarSystemRuntime() {
  if (_ssRt) return _ssRt;
  if (!_ssRtPromise) {
    _ssRtPromise = import("./star-system/runtime.mjs")
      .then(m => (_ssRt = m))
      .catch(err => { _ssRtPromise = null; throw err; });
  }
  return _ssRtPromise;
}

export class WarhammerStarSystemSheet extends WhActorSheetBase {

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "star-system", "wh-holo", "wh-shx", "wh-ssx"],
      template: "systems/warhammer-dbc/templates/actor/star-system-sheet.hbs",
      width: 1040, height: 860,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "overview" }]
    });
  }

  async _prepareContext(options) {
    await Promise.all([ensureStyles(["shx", "sector"]), _ensureStarSystemRuntime()]);
    return super._prepareContext(options);
  }

  async getData() {
    const rt = await _ensureStarSystemRuntime();
    return rt.buildStarSystemContext(this, super.getData());
  }

  activateListeners(html) {
    super.activateListeners(html);

    // ── Только-чтение (доступно и наблюдателям, не только владельцу) ──
    html.find(".ss-star-toggle").prop("disabled", false);
    html.on("click", ".ss-star-toggle", ev => {
      ev.preventDefault(); ev.stopPropagation();
      ev.currentTarget.closest(".ss-star-group")?.classList.toggle("ss-collapsed");
    });
    html.on("click", "[data-orb]", ev => {
      ev.preventDefault();
      const row = this.element?.querySelector?.(`.ss-body-row[data-item-id="${ev.currentTarget.dataset.orb}"]`);
      if (!row) return;
      row.closest(".ss-star-group")?.classList.remove("ss-collapsed");
      row.classList.add("ss-open");
      row.scrollIntoView({ block: "center", behavior: "smooth" });
      row.classList.remove("ssx-flash"); void row.offsetWidth; row.classList.add("ssx-flash");
    });
    html.on("contextmenu", "[data-orb]", ev => {
      ev.preventDefault();
      const b = this.actor.items.get(ev.currentTarget.dataset.orb);
      if (b && !game.user.isGM && b.system?.signal && !b.system?.scouted) {
        return ui.notifications?.info?.("Неопознанный сигнал — сначала проведите разведку.");
      }
      b?.sheet.render(true);
    });
    html.on("click", "[data-act=ss-map]", ev => { ev.preventDefault(); focusSystemOnMap(this.actor.id); });
    html.on("click", "[data-act=ss-complete]", async ev => {
      ev.preventDefault();
      if (!game.user.isGM) return;
      const rt = await _ensureStarSystemRuntime();
      rt.completeSystem(this.actor);
    });
    html.on("click", ".ss-body-row", ev => {
      if (ev.target.closest(".body-reveal")) return;
      ev.currentTarget.classList.toggle("ss-open");
    });
    if (!this.isEditable) {
      html.on("contextmenu", ".ss-body-row, .ss-star-line", ev => {
        ev.preventDefault();
        const b = this.actor.items.get(ev.currentTarget.dataset.itemId);
        if (b && !game.user.isGM && b.system?.signal && !b.system?.scouted) {
          return ui.notifications?.info?.("Неопознанный сигнал — сначала проведите разведку.");
        }
        b?.sheet.render(true);
      });
      return;
    }

    // ── Редактирование (только владелец / ГМ) ──
    html.find(".system-feature-cb").change(ev => {
      ev.stopPropagation();
      const key = ev.currentTarget.dataset.key;
      const set = new Set(this.actor.system.systemFeatures || []);
      ev.currentTarget.checked ? set.add(key) : set.delete(key);
      this.actor.update({ "system.systemFeatures": [...set] });
    });

    html.find(".body-create").click(() => this._createBodyDialog());
    html.on("click", "[data-act=ss-disc]", ev => {
      ev.preventDefault();
      if (!game.user.isGM) return;
      const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
      const open = (this.actor.ownership?.default ?? 0) >= L.OBSERVER;
      this.actor.update({ "ownership.default": open ? L.NONE : L.OBSERVER, "system.discovered": !open });
    });
    html.on("click", "[data-act=ss-prot]", ev => {
      ev.preventDefault();
      if (!game.user.isGM) return;
      this.actor.update({ "system.inProtectorate": !this.actor.system.inProtectorate });
    });
    html.on("click", ".body-reveal", ev => {
      ev.preventDefault(); ev.stopPropagation();
      if (!game.user.isGM) return;
      const id = ev.currentTarget.closest("[data-item-id]")?.dataset.itemId;
      const item = this.actor.items.get(id);
      if (item) item.update({ "system.revealed": !item.system.revealed });
    });

    html.on("contextmenu", ".ss-body-row, .ss-star-line", ev => {
      ev.preventDefault(); ev.stopPropagation();
      this._closeCtxMenu();
      const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
      if (!item) return;
      const isGM = game.user.isGM;
      const canExtr = isGM || game.actors.some(a => a.type === "character" && a.isOwner && a.system?.isRogueTrader);
      const bt = item.system.bodyType;
      const extrBody = ["planet", "gasGiant", "moon", "station", "asteroidBelt", "asteroidField", "asteroidCluster"].includes(bt);
      const scoutLbl  = item.system.scouted  ? "Скрыть разведку"   : "Разведать планету";
      const revealLbl = item.system.revealed ? "Скрыть тайны от игроков" : "Раскрыть тайны игрокам";
      const ctx = openContextMenu({
        html: `<div class="wh-context-menu">
          <div class="wh-ctx-item wh-ctx-edit">📖 Открыть лист</div>
          ${(isGM && bt === "star") ? `<div class="wh-ctx-item wh-ctx-stargen">☀ Генератор / настройка звезды…</div>` : ""}
          ${isGM ? `<div class="wh-ctx-item wh-ctx-scout">${item.system.scouted ? "🙈" : "🔭"} ${scoutLbl}</div>` : ""}
          ${isGM ? `<div class="wh-ctx-item wh-ctx-reveal">${item.system.revealed ? "🔒" : "👁"} ${revealLbl}</div>` : ""}
          ${(canExtr && extrBody) ? `<div class="wh-ctx-sep"></div><div class="wh-ctx-item wh-ctx-extractium">⛏ Мобильные Экстракциумы…</div>` : ""}
          ${isGM ? `<div class="wh-ctx-sep"></div>` : ""}
          ${isGM ? `<div class="wh-ctx-item wh-ctx-colony">🏗 Развитие колонии</div>` : ""}
          ${isGM ? `<div class="wh-ctx-item wh-ctx-colonize">👥 Заселить…</div>` : ""}
          ${isGM ? `<div class="wh-ctx-item wh-ctx-destroy">💥 Уничтожить цивилизацию</div>` : ""}
          ${isGM ? `<div class="wh-ctx-item wh-ctx-delete">🗑 Удалить</div>` : ""}
        </div>`,
        x: ev.clientX,
        y: ev.clientY,
        delay: 50
      });
      if (!ctx) return;
      const onCtx = (sel, fn) => ctx.menu.querySelector(sel)?.addEventListener("click", e2 => {
        e2.stopPropagation();
        this._closeCtxMenu();
        fn(e2);
      });
      onCtx(".wh-ctx-edit", () => item.sheet.render(true));
      onCtx(".wh-ctx-stargen", () => this._starGeneratorDialog(item));
      onCtx(".wh-ctx-scout", () => item.update({ "system.scouted": !item.system.scouted }));
      onCtx(".wh-ctx-reveal", () => item.update({ "system.revealed": !item.system.revealed }));
      onCtx(".wh-ctx-extractium", () => this._extractiumDialog(item));
      onCtx(".wh-ctx-colony", () => this._colonyDevDialog(item));
      onCtx(".wh-ctx-colonize", () => this._colonizeDialog(item));
      onCtx(".wh-ctx-destroy", () => this._destroyCivilization(item));
      onCtx(".wh-ctx-delete", () => item.delete());
    });

    html.find(".system-generate").click(() => this._generateDialog());
    html.find(".star-generator-open").click(() => this._starGeneratorDialog());
    html.find(".system-anomaly").click(() => this._addAnomaly());
    html.on("click", ".system-zone-add", async ev => {
      ev.preventDefault();
      if (!game.user.isGM) return;
      const rt = await _ensureStarSystemRuntime();
      await rt.openSystemZoneDialog(this.actor);
    });
    html.on("click", "[data-sz-edit]", async ev => {
      ev.preventDefault(); ev.stopPropagation();
      if (!game.user.isGM) return;
      const rt = await _ensureStarSystemRuntime();
      await rt.openSystemZoneDialog(this.actor, { zoneId: ev.currentTarget.dataset.szEdit });
    });
    html.on("click", "[data-sz-hide]", async ev => {
      ev.preventDefault(); ev.stopPropagation();
      if (!game.user.isGM) return;
      const zid = ev.currentTarget.dataset.szHide;
      const curZ = (this.actor.system?.systemZones || []).find(z => z?.id === zid);
      if (!curZ) return;
      const rt = await _ensureStarSystemRuntime();
      await rt.updateSystemZoneField(this.actor, zid, "hidden", !curZ.hidden);
    });
    html.on("click", "[data-sz-del]", async ev => {
      ev.preventDefault(); ev.stopPropagation();
      if (!game.user.isGM) return;
      const rt = await _ensureStarSystemRuntime();
      await rt.deleteSystemZone(this.actor, ev.currentTarget.dataset.szDel);
    });
    html.find(".system-encounter").click(() => this._addEncounter());
    html.find(".system-journal").click(() => this._journalPin());
    html.find(".system-clear").click(() => this._clearBodies());
  }

  _closeCtxMenu() { closeContextMenu(); }

  _closeColonyDialogs() {
    if (!this._colonyDialogs) return;
    for (const dlg of this._colonyDialogs.values()) {
      try { dlg.close(); } catch (_e) { /* уже закрыто */ }
    }
    this._colonyDialogs.clear();
  }

  async close(options) {
    this._closeCtxMenu();
    this._closeColonyDialogs();
    return super.close(options);
  }

  _onClose(options) {
    this._closeCtxMenu();
    this._closeColonyDialogs();
    super._onClose?.(options);
  }

  async _addAnomaly() {
    const rt = await _ensureStarSystemRuntime();
    const primaryStar = this.actor.items.find(i => i.type === "celestialBody" && i.system.bodyType === "star");
    const body = rt.generateAnomaly({ avoid: rt.worldNames(), parentId: primaryStar?.id || "", zone: "outerReaches" });
    const [it] = await this.actor.createEmbeddedDocuments("Item", [body], { keepId: true });
    ui.notifications.info("Аномалия добавлена (детали — в листе тела, раздел ГМа).");
    it?.sheet.render(true);
  }

  async _addEncounter() {
    const rt = await _ensureStarSystemRuntime();
    const primaryStar = this.actor.items.find(i => i.type === "celestialBody" && i.system.bodyType === "star");
    const body = rt.generateEncounter({ avoid: rt.worldNames(), parentId: primaryStar?.id || "", zone: "outerReaches" });
    const [it] = await this.actor.createEmbeddedDocuments("Item", [body], { keepId: true });
    ui.notifications.info("Встреча добавлена (подвох — в заметках ГМа).");
    it?.sheet.render(true);
  }

  async _colonizeDialog(item)    { return (await _ensureStarSystemRuntime()).openColonizeDialog(item); }
  async _extractiumDialog(item)  { return (await _ensureStarSystemRuntime()).openExtractiumDialog(item); }
  async _destroyCivilization(it) { return (await _ensureStarSystemRuntime()).destroyCivilization(it); }
  _colonyDevKey(s)               { return _ssRt?.colonyDevKey?.(s) ?? ""; }
  async _colonyDevDialog(item)   { return (await _ensureStarSystemRuntime()).openColonyDevDialog(this, item); }
  async _createBodyDialog()      { return (await _ensureStarSystemRuntime()).openCreateBodyDialog(this.actor); }
  async _generateDialog()        { return (await _ensureStarSystemRuntime()).openGenerateSystemDialog(this.actor); }
  async _starGeneratorDialog(starItem = null) {
    const rt = await _ensureStarSystemRuntime();
    return rt.openStarGeneratorDialog({ actor: this.actor, starItem, editPrimary: !starItem });
  }

  async _clearBodies() {
    const ids = this.actor.items.filter(i => i.type === "celestialBody").map(i => i.id);
    if (!ids.length) return;
    const ok = await Dialog.confirm({ title: "Очистить систему", content: `<p>Удалить все небесные тела (${ids.length})?</p>` });
    if (ok) await this.actor.deleteEmbeddedDocuments("Item", ids);
  }

  async _journalPin() {
    const sys = this.actor.system;
    if (sys.journalUuid) {
      const existing = await fromUuid(sys.journalUuid).catch(() => null);
      if (existing) {
        if (existing.getFlag("warhammer-dbc", "systemActorUuid") !== this.actor.uuid) {
          await existing.setFlag("warhammer-dbc", "systemActorUuid", this.actor.uuid);
        }
        existing.sheet.render({ force: true });
        return;
      }
    }
    const link = `@UUID[${esc(this.actor.uuid)}]{${esc(this.actor.name)}}`;
    const sectorLine = sys.sector ? `<p><b>Сектор:</b> ${esc(sys.sector)}</p>` : "";
    let folder = game.folders.find(f => f.type === "JournalEntry" && f.name === "Системы");
    if (!folder) folder = await Folder.create({ name: "Системы", type: "JournalEntry", sorting: "a" });
    const entry = await JournalEntry.create({
      name: this.actor.name,
      folder: folder?.id ?? null,
      flags: { "warhammer-dbc": { systemActorUuid: this.actor.uuid } },
      pages: [{ name: "Система", type: "text", text: { content:
        `<h2>${esc(this.actor.name)}</h2>${sectorLine}<p>Лист системы: ${link}</p>
         <p><i>Перетащите эту запись на карту сектора (слой «Заметки»), чтобы получить кликабельный пин.</i></p>` } }]
    });
    await this.actor.update({ "system.journalUuid": entry.uuid });
    entry.sheet.render({ force: true });
    ui.notifications.info("Журнал-пин создан. Перетащите его на карту сектора (слой «Заметки»).");
  }
}
