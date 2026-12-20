// module/apps/command-console.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  КОМАНДНЫЙ ПУЛЬТ (DoomBC Corebook, стр. 51–52, 89–90) — ленивое окно AppV2.
//  Декомпозирован в module/apps/command/{context,wire}.mjs.
// ═════════════════════════════════════════════════════════════════════════════

import { loadCommandSquads, registerCommandRefresher } from "../combat/command.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import { COMMAND_SUBTEMPLATES, ensureTemplates } from "../helpers/template-loader.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import { buildCommandContext } from "./command/context.mjs";
import { wireCommandListeners } from "./command/wire.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

let _inst = null;
export function openCommandConsole(focusActorId = "") {
  if (!_inst) _inst = new CommandConsole();
  if (focusActorId) _inst._selectByActor(focusActorId);
  _inst.render({ force: true });
  return _inst;
}

registerCommandRefresher(() => {
  if (_inst?.rendered) _inst.render();
});

export class CommandConsole extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-command-console",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-command-console"],
    window: { title: "Командный Пульт — DoomBC", resizable: true, icon: "fa-solid fa-bullhorn" },
    position: { width: 1020, height: 760 }
  };

  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/command-console.hbs" }
  };

  constructor(opts = {}) {
    super(opts);
    this._tab = "orders";
    this._squadId = "";
    this._rollOpts = { extraMod: 0, mode: "normal", rancor: false, useEloquence: true, useLivingLegend: true };
    this._shortForm = { generalCategory: "attack", generalCustom: "", targetActorId: "", protegeFree: false, useVoiceOfGod: false };
    this._detailedDraft = { courage: false, rally: false, volley: false, cover: 0, onslaught: false, tactics: "" };
    this._specialForm = {
      obedienceTargetId: "", featChar: "wp", featSubKind: "inspire",
      enemyIntimidate: 40, brokenTargetId: "", cmdIntimidateDos: 0,
      hideSkill: "deceive", hideMod: 0, hordeActorId: "", execVictimId: "",
      briefSubKind: "inspire", briefTargetId: ""
    };
    this._addActorId = "";
    this._busy = false;
  }

  async _runGuarded(label, fn) {
    if (this._busy) return;
    this._busy = true;
    try {
      const res = await fn();
      if (res !== "__skipRender" && this.rendered) this.render();
    } catch (err) {
      console.error(`warhammer-dbc | CommandConsole (${label}):`, err);
      ui.notifications?.error(`Командный пульт: ${err?.message || "ошибка выполнения действия"}`);
    } finally {
      this._busy = false;
    }
  }

  _selectByActor(actorId) {
    const squads = loadCommandSquads();
    const hit = squads.find(s => s.commanderId === actorId || s.leaderId === actorId || (s.members || []).some(m => m.actorId === actorId));
    if (hit) this._squadId = hit.id;
  }

  async _prepareContext() {
    await Promise.all([ensureStyles(["battle-hq", "battle-hq-rt"]), ensureTemplates(COMMAND_SUBTEMPLATES)]);
    return buildCommandContext(this);
  }

  _onRender(context, options) {
    super._onRender(context, options);
    decorateCogFrame(this.element);
    const el = this.element;
    if (!el) return;
    wireCommandListeners(this, el);
  }
}
