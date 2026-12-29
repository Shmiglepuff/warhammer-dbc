// module/sheets/ship-sheet.mjs — фасад листа корабля; функциональные блоки в module/sheets/ship/*.mjs.
// Тяжёлые подсистемы корабля (~430 КБ, 15 файлов) подгружаются лениво из ./ship/runtime.mjs при первом открытии листа.
import { WhActorSheetBase, claimDropEvent } from "./v2/legacy-sheet.mjs";
import { closeContextMenu } from "./v2/dom-compat.mjs";
import { ensureShipTemplates } from "../helpers/template-loader.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import { resolveHullShipType } from "../constants/ship-hull-types.mjs";
import { isShipComponentInstalled } from "../constants/ship.mjs";

const SHIP_NATIVE_TYPES = new Set(["component", "cargo", "torpedo", "smallCraft"]);
let _shipRt = null;
let _shipRtPromise = null;
async function _ensureShipRuntime(SheetClass) {
  if (_shipRt) {
    _shipRt.attachShipMixins(SheetClass);
    return _shipRt;
  }
  if (!_shipRtPromise) {
    _shipRtPromise = import("./ship/runtime.mjs")
      .then(m => {
        _shipRt = m;
        m.attachShipMixins(SheetClass);
        return m;
      })
      .catch(err => {
        _shipRtPromise = null;
        throw err;
      });
  }
  return _shipRtPromise;
}

export class WarhammerShipSheet extends WhActorSheetBase {

  static SAFE_VIEW_SELECTOR = [
    ".shx-arc",
    "[data-yd-node]",
    "[data-yd-slot]",
    "[data-yd-goto]",
    "[data-yd-act='edit']",
    ".ship-open-base-actor",
    ".ship-goto-cargo-comps",
    ".ship-goto-shipyard",
    ".yd-open-cargo",
    ".cargo-group-head",
    "[data-apo-subtab]",
    ".apo-filter",
    ".apo-open-actor"
  ].join(", ");

  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "sheet", "actor", "ship", "wh-holo", "wh-shx"],
      template: "systems/warhammer-dbc/templates/actor/ship-sheet.hbs",
      width: Math.min(1220, Math.max(540, (globalThis.innerWidth || 1360) - 220)),
      height: Math.min(900, Math.max(420, (globalThis.innerHeight || 960) - 48)),
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "overview" }]
    });
  }

  async _prepareContext(options) {
    await Promise.all([ensureStyles(["shx", "ship"]), ensureShipTemplates(), _ensureShipRuntime(WarhammerShipSheet)]);
    return super._prepareContext(options);
  }

  async getData() {
    const rt = await _ensureShipRuntime(WarhammerShipSheet);
    return rt.buildShipContext(this, super.getData());
  }

  // ── Посадка офицеров (перетаскивание токена/актора) ──
  _canDragDrop(_selector) { return true; }

  async _onDrop(event) {
    await _ensureShipRuntime(WarhammerShipSheet);
    const TextEditorCls = globalThis.foundry?.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
    let data = TextEditorCls?.getDragEventData?.(event) ?? null;
    if (!data) {
      try { data = JSON.parse(event?.dataTransfer?.getData("text/plain") || ""); } catch (e) {}
    }
    if (data && (data.type === "Token" || data.type === "Actor")) {
      if (!claimDropEvent(event)) return false;
      if (await this._onDropApothecarionActor(event, data)) return true;
      return this._onDropActor(event, data);
    }
    return super._onDrop(event);
  }

  async _onDropItem(event, data) {
    if (!this.actor.isOwner) {
      ui.notifications.warn("Добавлять узлы и грузы на корабль может только его владелец или ГМ.");
      return false;
    }
    const hadHull = this.actor.items.some(i => isShipComponentInstalled(i) && i.system.kind === "hull");
    const created = await super._onDropItem(event, data);
    const first = Array.isArray(created) ? created[0] : created;
    if (first) {
      if (first.type === "component" && first.system?.kind === "hull" && !hadHull) {
        const hullPatch = {};
        const resolvedType = resolveHullShipType(first, this.actor.system?.shipType || "");
        if (resolvedType && resolvedType !== this.actor.system?.shipType) {
          hullPatch["system.shipType"] = resolvedType;
        }
        const hiMax = Number(first.system?.hull?.hullIntegrity) || 0;
        if (hiMax > 0 && (Number(this.actor.system?.hullIntegrity?.value) || 0) <= 0) {
          hullPatch["system.hullIntegrity.value"] = hiMax;
        }
        if (Object.keys(hullPatch).length) await this.actor.update(hullPatch);
      } else if (first.type === "component") {
        // Новые корабельные узлы поступают в трюм (на склад) и устанавливаются на вкладке «Узлы» (Верфь).
        const patch = { "system.stored": true };
        if (first.system?.kind === "weapon") patch["system.weapon.arc"] = "";
        await first.update(patch);
        ui.notifications?.info(`Узел «${first.name}» помещён в «Узлы в трюме» — установите его на вкладке «Узлы».`);
      } else if (!SHIP_NATIVE_TYPES.has(first.type)) {
        ui.notifications?.info(`«${first.name}» помещён на бортовой склад (вкладка «Трюм»).`);
      } else if (first.type === "smallCraft" && !this.actor.items.some(i => isShipComponentInstalled(i) && i.system.kind === "weapon" && i.system.weapon?.wType === "bay")) {
        ui.notifications?.info(`«${first.name}» помещено на бортовой склад (вкладка «Трюм») — установите ангарный отсек для запуска.`);
      }
    }
    return created;
  }

  close(options) {
    closeContextMenu();
    return super.close(options);
  }

  _onClose(options) {
    closeContextMenu();
    super._onClose?.(options);
  }

  activateListeners(html) {
    super.activateListeners(html);
    if (_shipRt) {
      _shipRt.bindShipListeners(this, html);
    } else {
      _ensureShipRuntime(WarhammerShipSheet)
        .then(rt => rt.bindShipListeners(this, html))
        .catch(err => console.error("warhammer-dbc | ship listeners:", err));
    }
  }
}

// Прокси для вызовов из Ship HUD / Колеса действий / Треккера боя до первого открытия листа корабля.
for (const method of [
  "_aimAndFire", "_showSalvoDialog", "_showRamDialog", "_showBoardingDialog", "_showTurretDialog",
  "_rollShipCrit", "_rollMutiny", "_showMutinyQuell", "_showCrewRecovery", "_showBridgeActionDialog",
  "_showOrbitalBombardDialog", "_showFighterDialog", "_showCraftAttack", "_onDropActor", "_onDropApothecarionActor"
]) {
  const stub = async function (...args) {
    await _ensureShipRuntime(WarhammerShipSheet);
    if (this[method] === stub) throw new Error(`warhammer-dbc | ship runtime did not define ${method}`);
    return this[method](...args);
  };
  WarhammerShipSheet.prototype[method] = stub;
}
