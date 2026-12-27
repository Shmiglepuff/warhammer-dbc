// module/sheets/character/retinue-command.mjs
// Вкладка «Свита и Командование» на листе персонажа:
//  • переключение подвкладок (Свита и Миньоны ↔ Командование);
//  • встроенный живой Командный Пульт, привязанный к персонажу-командиру;
//  • 1-клик синхронизация миньонов Свиты в Командный отряд без дублирования.

import { getLinkedMinions, resolveMinionActor } from "../../automation/apps/minions/links.mjs";
import {
  loadCommandSquads, saveCommandSquads, createSquadTemplate, canManageSquad,
  registerCommandRefresher, unregisterCommandRefresher
} from "../../combat/command.mjs";
import { buildCommandContext } from "../../apps/command/context.mjs";
import { wireCommandListeners } from "../../apps/command/wire.mjs";
import { COMMAND_SUBTEMPLATES, ensureTemplates } from "../../helpers/template-loader.mjs";
import { ensureStyles } from "../../helpers/lazy-css.mjs";

const COMMAND_CONSOLE_TPL = "systems/warhammer-dbc/templates/apps/command-console.hbs";
const VALID_MEMBER_TYPES = new Set(["character", "daemon", "demonPrince", "horde"]);

/** Перенести всех привязанных миньонов Свиты в Командный отряд этого персонажа. */
export async function syncRetinueToCommandSquad(actor) {
  if (!actor) return { ok: false, reason: "no-actor" };
  const links = getLinkedMinions(actor);
  if (!links.length) {
    globalThis.ui?.notifications?.warn?.("В Свите пока нет привязанных миньонов для переноса в Командование.");
    return { ok: false, reason: "empty" };
  }

  const squads = loadCommandSquads();
  let sq = squads.find(s => s.commanderId === actor.id || (actor.uuid && s.commanderUuid === actor.uuid));
  let created = false;
  if (!sq) {
    sq = createSquadTemplate({
      name: `Свита ${actor.name}`,
      commanderId: actor.id
    });
    sq.commanderUuid = actor.uuid || `Actor.${actor.id}`;
    if (!canManageSquad(sq)) {
      globalThis.ui?.notifications?.warn?.("Недостаточно прав для создания Командного отряда этого персонажа.");
      return { ok: false, reason: "perm" };
    }
    squads.push(sq);
    created = true;
  } else if (!canManageSquad(sq)) {
    globalThis.ui?.notifications?.warn?.("Недостаточно прав для изменения этого Командного отряда.");
    return { ok: false, reason: "perm" };
  }

  const existingUuids = new Set((sq.members || []).map(m => m.actorUuid || `Actor.${m.actorId}`));
  const nextMembers = [...(sq.members || [])];
  let added = 0;

  for (const link of links) {
    const doc = await resolveMinionActor(link.uuid);
    if (!doc || !VALID_MEMBER_TYPES.has(doc.type)) continue;
    const mUuid = doc.uuid || `Actor.${doc.id}`;
    if (mUuid === (sq.commanderUuid || `Actor.${sq.commanderId}`) || doc.id === sq.commanderId) continue;
    if (existingUuids.has(mUuid)) continue;
    existingUuids.add(mUuid);
    nextMembers.push({
      actorId: doc.id,
      actorUuid: mUuid,
      refusesAuthority: false,
      moraleBroken: false,
      singing: false
    });
    added++;
  }

  sq.members = nextMembers;
  const saved = await saveCommandSquads(squads);
  if (!saved) return { ok: false, reason: "save-failed" };

  if (created) {
    globalThis.ui?.notifications?.info?.(`Создан отряд «${sq.name}» и добавлено бойцов из Свиты: ${added}.`);
  } else if (added > 0) {
    globalThis.ui?.notifications?.info?.(`Свита синхронизирована с отрядом «${sq.name}»: добавлено ${added} (всего ${nextMembers.length}).`);
  } else {
    globalThis.ui?.notifications?.info?.(`Все подходящие миньоны Свиты уже состоят в отряде «${sq.name}».`);
  }
  return { ok: true, squadId: sq.id, added, total: nextMembers.length };
}

function createEmbeddedCommandState(sheet) {
  if (sheet._retinueCmdState) return sheet._retinueCmdState;
  const actor = sheet.actor;
  const state = {
    _ownerActor: actor,
    _tab: "orders",
    _squadId: "",
    _rollOpts: { extraMod: 0, mode: "normal", rancor: false, useEloquence: true, useLivingLegend: true },
    _shortForm: { generalCategory: "attack", generalCustom: "", targetActorId: "", protegeFree: false, useVoiceOfGod: false },
    _detailedDraft: { courage: false, rally: false, volley: false, cover: 0, onslaught: false, tactics: "" },
    _specialForm: {
      obedienceTargetId: "", featChar: "wp", featSubKind: "inspire",
      enemyIntimidate: 40, brokenTargetId: "", cmdIntimidateDos: 0,
      hideSkill: "deceive", hideMod: 0, hordeActorId: "", execVictimId: "",
      briefSubKind: "inspire", briefTargetId: ""
    },
    _addActorId: "",
    _busy: false,
    _hostEl: null,
    rendered: true,
    selectByActor(actorId) {
      const squads = loadCommandSquads();
      const hit = squads.find(s =>
        s.commanderId === actorId
        || s.leaderId === actorId
        || (s.members || []).some(m => m.actorId === actorId)
      );
      if (hit) this._squadId = hit.id;
    },
    async _runGuarded(label, fn) {
      if (this._busy) return;
      this._busy = true;
      try {
        const res = await fn();
        if (res !== "__skipRender") await this.render();
      } catch (err) {
        console.error(`warhammer-dbc | RetinueCommand (${label}):`, err);
        globalThis.ui?.notifications?.error?.(`Командование: ${err?.message || "ошибка выполнения"}`);
      } finally {
        this._busy = false;
      }
    },
    async render() {
      const host = this._hostEl;
      if (!host || !host.isConnected) return;
      await Promise.all([
        ensureStyles(["battle-hq", "battle-hq-rt"]),
        ensureTemplates([COMMAND_CONSOLE_TPL, ...COMMAND_SUBTEMPLATES])
      ]);
      if (!host.isConnected) return;
      const ctx = buildCommandContext(this);
      const htmlStr = await foundry.applications.handlebars.renderTemplate(COMMAND_CONSOLE_TPL, ctx);
      if (!host.isConnected) return;
      host.innerHTML = htmlStr;
      wireCommandListeners(this, host);
    }
  };
  state.selectByActor(actor.id);
  sheet._retinueCmdState = state;
  return state;
}

/** Привязать подвкладки «Свита и Командование», синхронизацию и встроенный Командный Пульт. */
export function bindRetinueUI(sheet, html) {
  const rootEl = html?.[0] ?? html;
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;

  const host = rootEl.querySelector("[data-rtx-cmd-host]");
  const subtabs = [...rootEl.querySelectorAll(".rtx-subtab[data-rsub]")];
  const panes = [...rootEl.querySelectorAll(".rtx-pane[data-rsub]")];
  const cmdState = host ? createEmbeddedCommandState(sheet) : null;
  if (cmdState && host) {
    cmdState._hostEl = host;
    if (sheet._retinueCmdRefresher) unregisterCommandRefresher(sheet._retinueCmdRefresher);
    const refresher = () => {
      if (!cmdState._hostEl?.isConnected) {
        unregisterCommandRefresher(refresher);
        return;
      }
      if (sheet._retinueSub === "command") void cmdState.render();
    };
    sheet._retinueCmdRefresher = refresher;
    registerCommandRefresher(refresher);
  }

  const setSub = (sub) => {
    const valid = sub === "command" ? "command" : "minions";
    sheet._retinueSub = valid;
    subtabs.forEach(b => b.classList.toggle("active", b.dataset.rsub === valid));
    panes.forEach(p => p.classList.toggle("active", p.dataset.rsub === valid));
    if (valid === "command" && cmdState) {
      void cmdState.render();
    }
  };

  if (subtabs.length) {
    setSub(sheet._retinueSub || "minions");
    for (const b of subtabs) {
      if (b.dataset.whBound) continue;
      b.dataset.whBound = "1";
      b.addEventListener("click", ev => {
        ev.preventDefault();
        setSub(ev.currentTarget.dataset.rsub);
      });
    }
  }

  rootEl.querySelectorAll("[data-rtx-popout-cmd]").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      import("../../apps/command-console.mjs").then(m => m.openCommandConsole(sheet.actor.id));
    });
  });

  rootEl.querySelectorAll("[data-rtx-sync-cmd]").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const res = await syncRetinueToCommandSquad(sheet.actor);
      if (res?.ok && cmdState) {
        cmdState._squadId = res.squadId;
        cmdState._tab = "orders";
        setSub("command");
      }
    });
  });
}
