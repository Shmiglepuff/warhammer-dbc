// module/apps/command-console.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  КОМАНДНЫЙ ПУЛЬТ (DoomBC Corebook, стр. 51–52, 89–90) — ленивое окно AppV2.
//  Строгая геометрия прокрутки AGENTS.md (inset:0 + flex-column + min-height:0)
//  + поддержка всех 3 тем системы (Империум / Скверна / Нострамо).
// ═════════════════════════════════════════════════════════════════════════════

import {
  COMMAND_ROLES, RISK_LEVELS, COMMAND_PRESENCES, SHORT_COMMANDS,
  DETAILED_COMMANDS, SPECIAL_TACTICS_TALENTS, GENERAL_COMMAND_TYPES,
  LEADERSHIP_TALENTS, commandBaseThreshold, subordinateCap, maxCommandersFor,
  effectiveCohesionMod, clampCohesion, clampStartCohesion, resolveRiskCap,
  shortCommandBonus, validateDetailedPicks, adjutantRerollLimit, voiceOfGodLimit,
  detectLeadershipTalents, charTotal
} from "../constants/command.mjs";
import {
  loadCommandSquads, saveCommandSquads, mutateSquad, createSquadTemplate,
  canManageSquad, registerCommandRefresher,
  rollCommandPresence, rollShortCommand, rollDetailedCommand, applyDetailedCommand,
  rollBriefing, spendBriefingCharge, rollObedienceOrder, rollHeroicEnd,
  rollBrokenSquadTest, rollHideCowardice, rollHordePsychRecovery,
  rollRallyReaction, rollFanOut, triggerFieldExecution, resetSquadCombat
} from "../combat/command.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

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

export class CommandConsole extends HandlebarsApplicationMixin(ApplicationV2) {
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
    const squads = loadCommandSquads();
    if (!this._squadId || !squads.some(s => s.id === this._squadId)) {
      this._squadId = squads[0]?.id || "";
    }
    const sq = squads.find(s => s.id === this._squadId) || null;
    const canManage = sq ? canManageSquad(sq) : game.user.isGM;

    // Список доступных актёров (персонажи, демоны, орды), скрывая от игроков невидимых NPC ГМа
    const allActors = (game.actors?.contents || [])
      .filter(a => ["character", "daemon", "demonPrince", "horde"].includes(a.type))
      .filter(a => game.user.isGM || a.visible)
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
    const leaderActors = allActors.filter(a => a.type !== "horde");

    let sqView = null;
    if (sq) {
      const cmdActor = sq.commanderId ? game.actors?.get(sq.commanderId) : null;
      const ldrActor = sq.leaderId ? game.actors?.get(sq.leaderId) : null;
      const role = sq.role || "commander";
      const tal = cmdActor ? detectLeadershipTalents(cmdActor) : { flags: {}, list: [] };
      const ldrTal = ldrActor ? detectLeadershipTalents(ldrActor) : { flags: {}, list: [] };
      const hasTal = (k) => !!(tal.flags[k] || ldrTal.flags[k]);

      const baseInfo = cmdActor
        ? commandBaseThreshold(cmdActor, { role, useLivingLegend: this._rollOpts.useLivingLegend })
        : { charAbbr: "F", charVal: 0, rankMod: 0, base: 0, skillKey: "command", viaLivingLegend: false };
      const cohMod = effectiveCohesionMod(sq.cohesion, role);
      const riskInfo = resolveRiskCap(cmdActor, { role, risk: sq.risk, rancor: this._rollOpts.rancor, useEloquence: this._rollOpts.useEloquence });
      const protPen = sq.protegePenalty ? -30 : 0;
      const previewThr = baseInfo.base + cohMod + riskInfo.testBonus + protPen + (Number(this._rollOpts.extraMod) || 0);

      const cap = cmdActor ? subordinateCap(cmdActor, { role, warChant: !!sq.warChantActive }) : 0;
      const members = (sq.members || []).map(m => {
        const a = game.actors?.get(m.actorId);
        const isHorde = a?.type === "horde";
        const isAdj = a ? detectLeadershipTalents(a).flags.adjutant : false;
        return {
          ...m,
          name: a?.name || "(удалённый актёр)",
          img: a?.img || "",
          isHorde,
          isPlayer: !!a?.hasPlayerOwner,
          isAdjutant: isAdj,
          isProtege: sq.protegeActorId === m.actorId,
          wVal: a ? charTotal(a, "wp") : 0,
          psychDamage: isHorde ? (Number(a?.system?.psychDamage) || 0) : 0,
          maxCmds: a && !isHorde ? Math.max(1, maxCommandersFor(a)) : 1
        };
      });

      const adjActors = members.filter(m => m.isAdjutant).map(m => game.actors?.get(m.actorId)).filter(Boolean);
      const adjLimit = adjutantRerollLimit(adjActors);
      const vogLimit = cmdActor ? voiceOfGodLimit(cmdActor) : 0;
      const singersCount = members.filter(m => m.singing).length;
      const hordes = members.filter(m => m.isHorde);

      // Значения по умолчанию для выпадающих списков подчинённых
      const firstSubId = members.find(m => !m.isHorde)?.actorId || members[0]?.actorId || "";
      if (!this._shortForm.targetActorId || !members.some(m => m.actorId === this._shortForm.targetActorId)) this._shortForm.targetActorId = firstSubId;
      if (!this._specialForm.obedienceTargetId || !members.some(m => m.actorId === this._specialForm.obedienceTargetId)) this._specialForm.obedienceTargetId = firstSubId;
      if (!this._specialForm.brokenTargetId || !members.some(m => m.actorId === this._specialForm.brokenTargetId)) this._specialForm.brokenTargetId = firstSubId;
      if (!this._specialForm.execVictimId || !members.some(m => m.actorId === this._specialForm.execVictimId)) this._specialForm.execVictimId = firstSubId;
      if (!this._specialForm.briefTargetId || !members.some(m => m.actorId === this._specialForm.briefTargetId)) this._specialForm.briefTargetId = firstSubId;
      if (hordes.length) {
        if (!this._specialForm.hordeActorId || !hordes.some(h => h.actorId === this._specialForm.hordeActorId)) {
          this._specialForm.hordeActorId = hordes[0].actorId;
        }
      } else {
        this._specialForm.hordeActorId = "";
      }

      // Сводка активной команды
      let activeSummary = "";
      if (sq.activeCommand) {
        const ac = sq.activeCommand;
        if (ac.kind === "short") {
          const def = SHORT_COMMANDS[ac.subKind];
          const val = shortCommandBonus(ac.subKind, ac.dos);
          activeSummary = `${def?.label || ac.subKind}: +${val} (${ac.dos} Усп.)${ac.targetName ? ` → ${ac.targetName}` : ""}${ac.generalCustom ? ` · ${ac.generalCustom}` : ""}${ac.fromBriefing ? " · Брифинг" : ""}`;
        } else if (ac.kind === "detailed" && ac.picks) {
          const parts = [];
          if (ac.picks.courage) parts.push("Храбрость");
          if (ac.picks.rally) parts.push("Сплочение");
          if (ac.picks.volley) parts.push("Залповый Огонь");
          if (Number(ac.picks.cover) >= 3) parts.push(`Прикрытие (+${Number(ac.picks.cover) * 3} Изб.)`);
          if (ac.picks.onslaught) parts.push("Синхронный Натиск");
          if (ac.picks.tactics) parts.push(`Тактика: ${ac.picks.tactics}`);
          activeSummary = `Детальная Команда (${ac.dos} Усп.): ${parts.join(" · ")}`;
        }
      }

      const pendingCheck = sq.pendingDetailed
        ? validateDetailedPicks(this._detailedDraft, sq.pendingDetailed.dos)
        : null;

      const memberIds = new Set(members.map(m => m.actorId));
      const addableActors = allActors.filter(a => !memberIds.has(a.id) && a.id !== sq.commanderId);
      if (!this._addActorId || !addableActors.some(a => a.id === this._addActorId)) {
        this._addActorId = addableActors[0]?.id || "";
      }

      const talentCatalog = LEADERSHIP_TALENTS.map(t => ({
        ...t,
        owned: hasTal(t.key) || (t.key === "adjutant" && adjActors.length > 0),
        ownerNote: tal.flags[t.key] ? "Командир" : ldrTal.flags[t.key] ? "Лидер" : (t.key === "adjutant" && adjActors.length > 0) ? "Адъютант" : ""
      }));

      sqView = {
        ...sq,
        roleLabel: COMMAND_ROLES[role]?.label || role,
        roleHint: COMMAND_ROLES[role]?.hint || "",
        isCommander: role === "commander",
        isCoordinator: role === "coordinator",
        isTamer: role === "tamer",
        commanderName: cmdActor?.name || "Не назначен",
        commanderW: cmdActor ? charTotal(cmdActor, "wp") : 0,
        leaderName: ldrActor?.name || "",
        leaderW: ldrActor ? charTotal(ldrActor, "wp") : 0,
        baseInfo, cohMod, riskInfo, previewThr,
        cohesionSign: sq.cohesion > 0 ? `+${sq.cohesion}` : String(sq.cohesion),
        cohModSign: cohMod > 0 ? `+${cohMod}` : String(cohMod),
        baseCohSign: sq.baseCohesion > 0 ? `+${sq.baseCohesion}` : String(sq.baseCohesion),
        cohesionNeg: sq.cohesion < 0,
        cap, memberCount: members.length, overCap: cap > 0 && members.length > cap,
        members, hordes, addableActors,
        activeSummary,
        pendingCheck,
        adjLimit, adjLeft: Math.max(0, adjLimit - (Number(sq.adjutantUsed) || 0)),
        vogLimit, vogLeft: Math.max(0, vogLimit - (Number(sq.voiceOfGodUsed) || 0)),
        singersCount, warChantIntimBonus: singersCount * 3,
        tal: {
          rally: hasTal("rally"),
          rancor: hasTal("rancor"),
          eloquence: hasTal("eloquence"),
          warChant: hasTal("warChant"),
          protege: hasTal("protege"),
          voiceOfGod: hasTal("voiceOfGod"),
          fieldExecution: hasTal("fieldExecution"),
          fanOut: hasTal("fanOut"),
          backToBack: hasTal("backToBack"),
          frontline: hasTal("frontlineCommander"),
          livingLegend: hasTal("livingLegend"),
          bravado: hasTal("bravado"),
          camaraderie: hasTal("camaraderie"),
          bringItDown: hasTal("bringItDown"),
          intoTheJaws: hasTal("intoTheJaws"),
          ironDiscipline: hasTal("ironDiscipline"),
          radiantPresence: hasTal("radiantPresence"),
          battleSigns: hasTal("battleSigns"),
          dutyAboveAll: hasTal("dutyAboveAll")
        },
        ownedTalentsCount: talentCatalog.filter(t => t.owned).length,
        talentCatalog,
        riskButtons: RISK_LEVELS.map(r => ({
          ...r,
          maxLabel: r.maxDos === null ? "∞" : `≤${r.maxDos}`,
          selected: r.level === sq.risk,
          effective: riskInfo.effectiveRisk === r.level
        })),
        presenceList: Object.values(COMMAND_PRESENCES).map(p => ({
          ...p,
          active: sq.warChantActive || (sq.presenceActive && sq.presenceMode === p.key)
        }))
      };
    }

    const featChars = ["wp", "ws", "bs", "s", "t", "ag", "int", "per", "fel"].map(k => ({
      key: k, label: `${CHARACTERISTICS[k]?.abbr || k.toUpperCase()} — ${CHARACTERISTICS[k]?.label || k}`,
      selected: this._specialForm.featChar === k
    }));

    return {
      isGM: game.user.isGM,
      canManage,
      tab: this._tab,
      isOrders: this._tab === "orders",
      isSquad: this._tab === "squad",
      isRules: this._tab === "rules",
      squads: squads.map(s => ({ id: s.id, name: s.name, selected: s.id === this._squadId })),
      hasSquad: !!sqView,
      sq: sqView,
      roles: Object.values(COMMAND_ROLES).map(r => ({ ...r, selected: r.key === (sq?.role || "commander") })),
      leaderActors: leaderActors.map(a => ({ id: a.id, name: a.name, isCmd: a.id === sq?.commanderId, isLdr: a.id === sq?.leaderId })),
      rollOpts: this._rollOpts,
      shortForm: this._shortForm,
      detailedDraft: this._detailedDraft,
      specialForm: this._specialForm,
      addActorId: this._addActorId,
      generalTypes: GENERAL_COMMAND_TYPES.map(g => ({ ...g, selected: g.key === this._shortForm.generalCategory })),
      specialTactics: SPECIAL_TACTICS_TALENTS.map(t => ({ ...t, selected: t.key === this._detailedDraft.tactics })),
      shortList: Object.values(SHORT_COMMANDS),
      detailedList: Object.values(DETAILED_COMMANDS),
      featChars
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    decorateCogFrame(this.element);
    const el = this.element;
    if (!el) return;

    // Вкладки
    el.querySelectorAll("[data-cc-tab]").forEach(btn => {
      btn.addEventListener("click", () => { this._tab = btn.dataset.ccTab; this.render(); });
    });

    // Выбор отряда
    el.querySelector("[data-cc-squad]")?.addEventListener("change", (ev) => {
      this._squadId = ev.currentTarget.value;
      this.render();
    });

    // Создать новый отряд
    el.querySelector("[data-cc-new-squad]")?.addEventListener("click", () => this._runGuarded("new-squad", async () => {
      const controlled = canvas?.tokens?.controlled?.[0]?.actor;
      const usableControlled = controlled && controlled.type !== "horde" && (game.user.isGM || controlled.isOwner) ? controlled : null;
      const defaultCmd = usableControlled ? usableControlled.id : (game.user.character?.id || "");
      const squads = loadCommandSquads();
      const sq = createSquadTemplate({
        name: usableControlled ? `Отряд ${usableControlled.name}` : `Отряд ${squads.length + 1}`,
        commanderId: defaultCmd
      });
      if (!canManageSquad(sq)) {
        ui.notifications?.warn("Для создания отряда нужен подконтрольный вам персонаж-командир.");
        return "__skipRender";
      }
      squads.push(sq);
      if (await saveCommandSquads(squads)) {
        this._squadId = sq.id;
        this._tab = "squad";
      } else {
        return "__skipRender";
      }
    }));

    // Удалить отряд
    el.querySelector("[data-cc-del-squad]")?.addEventListener("click", () => this._runGuarded("del-squad", async () => {
      if (!this._squadId) return "__skipRender";
      const squads = loadCommandSquads();
      const idx = squads.findIndex(s => s.id === this._squadId);
      if (idx < 0 || !canManageSquad(squads[idx])) return "__skipRender";
      const deletedId = squads[idx].id;
      squads.splice(idx, 1);
      const ok = await saveCommandSquads(squads, { deleteId: deletedId });
      if (!ok) return "__skipRender";
      this._squadId = squads[0]?.id || "";
    }));

    // Сброс боя (снять активные команды, присутствие и счётчики за бой)
    el.querySelector("[data-cc-reset-combat]")?.addEventListener("click", () => this._runGuarded("reset-combat", async () => {
      if (!this._squadId) return "__skipRender";
      await resetSquadCombat(this._squadId);
      this._detailedDraft = { courage: false, rally: false, volley: false, cover: 0, onslaught: false, tactics: "" };
    }));

    // Слаженность ±5 / ±10
    el.querySelectorAll("[data-cc-coh]").forEach(btn => {
      btn.addEventListener("click", () => this._runGuarded("coh", async () => {
        const delta = Number(btn.dataset.ccCoh) || 0;
        await mutateSquad(this._squadId, s => ({ ...s, cohesion: clampCohesion(s.cohesion + delta) }));
      }));
    });

    // Риск 1–5
    el.querySelectorAll("[data-cc-risk]").forEach(btn => {
      btn.addEventListener("click", () => this._runGuarded("risk", async () => {
        const level = Number(btn.dataset.ccRisk) || 3;
        await mutateSquad(this._squadId, s => ({ ...s, risk: level }));
      }));
    });

    // Параметры броска (модификатор, режим, таланты)
    el.querySelectorAll("[data-cc-ropt]").forEach(inp => {
      inp.addEventListener("change", () => {
        const k = inp.dataset.ccRopt;
        this._rollOpts[k] = inp.type === "checkbox" ? inp.checked : (inp.type === "number" ? (Number(inp.value) || 0) : inp.value);
        this.render();
      });
    });

    // Активация / переключение Командного Присутствия
    el.querySelector("[data-cc-roll-presence]")?.addEventListener("click", () => this._runGuarded("roll-presence", async () => {
      const sq = loadCommandSquads().find(s => s.id === this._squadId);
      if (!sq) return "__skipRender";
      await rollCommandPresence(this._squadId, sq.presenceMode || "extreme", this._rollOpts);
    }));
    el.querySelectorAll("[data-cc-presence-mode]").forEach(btn => {
      btn.addEventListener("click", () => this._runGuarded("presence-mode", async () => {
        const mode = btn.dataset.ccPresenceMode;
        await mutateSquad(this._squadId, s => ({ ...s, presenceMode: mode }));
      }));
    });
    el.querySelector("[data-cc-toggle-warchant]")?.addEventListener("click", () => this._runGuarded("toggle-warchant", async () => {
      await mutateSquad(this._squadId, s => ({ ...s, warChantActive: !s.warChantActive, presenceActive: !s.warChantActive ? true : s.presenceActive }));
    }));
    el.querySelector("[data-cc-clear-cmd]")?.addEventListener("click", () => this._runGuarded("clear-cmd", async () => {
      await mutateSquad(this._squadId, s => ({ ...s, activeCommand: null, pendingDetailed: null }));
    }));

    // Форма Короткой Команды
    el.querySelectorAll("[data-cc-short-field]").forEach(inp => {
      inp.addEventListener("change", () => {
        const k = inp.dataset.ccShortField;
        this._shortForm[k] = inp.type === "checkbox" ? inp.checked : inp.value;
      });
    });
    el.querySelectorAll("[data-cc-roll-short]").forEach(btn => {
      btn.addEventListener("click", () => this._runGuarded("roll-short", async () => {
        const subKind = btn.dataset.ccRollShort;
        await rollShortCommand(this._squadId, {
          subKind,
          ...this._shortForm,
          ...this._rollOpts
        });
      }));
    });

    // Детальная Команда: бросок и распределитель Успехов
    el.querySelector("[data-cc-roll-detailed]")?.addEventListener("click", () => this._runGuarded("roll-detailed", async () => {
      this._detailedDraft = { courage: false, rally: false, volley: false, cover: 0, onslaught: false, tactics: "" };
      await rollDetailedCommand(this._squadId, this._rollOpts);
    }));
    el.querySelectorAll("[data-cc-det]").forEach(inp => {
      inp.addEventListener("change", () => {
        const k = inp.dataset.ccDet;
        if (k === "cover") {
          const v = Number(inp.value) || 0;
          this._detailedDraft.cover = v >= 3 ? v : 0;
        } else if (k === "tactics") {
          this._detailedDraft.tactics = inp.value;
        } else {
          this._detailedDraft[k] = inp.checked;
        }
        this.render();
      });
    });
    el.querySelector("[data-cc-apply-detailed]")?.addEventListener("click", () => this._runGuarded("apply-detailed", async () => {
      const ok = await applyDetailedCommand(this._squadId, this._detailedDraft);
      if (!ok) return "__skipRender";
      this._detailedDraft = { courage: false, rally: false, volley: false, cover: 0, onslaught: false, tactics: "" };
    }));
    el.querySelector("[data-cc-cancel-detailed]")?.addEventListener("click", () => this._runGuarded("cancel-detailed", async () => {
      await mutateSquad(this._squadId, s => ({ ...s, pendingDetailed: null }));
    }));

    // Переброс Адъютанта
    el.querySelector("[data-cc-spend-adj]")?.addEventListener("click", () => this._runGuarded("spend-adj", async () => {
      const sq = loadCommandSquads().find(s => s.id === this._squadId);
      if (!sq) return "__skipRender";
      const adjActors = (sq.members || [])
        .map(m => game.actors?.get(m.actorId))
        .filter(a => a && detectLeadershipTalents(a).flags.adjutant);
      const adjLeft = Math.max(0, adjutantRerollLimit(adjActors) - (Number(sq.adjutantUsed) || 0));
      if (adjLeft <= 0) {
        ui.notifications?.warn("Перебросы Адъютанта в этом бою исчерпаны.");
        return "__skipRender";
      }
      const updated = await mutateSquad(this._squadId, s => ({ ...s, adjutantUsed: (Number(s.adjutantUsed) || 0) + 1 }));
      if (!updated) return "__skipRender";
      ui.notifications?.info("Использован переброс Адъютанта — повторите нужный бросок Командования.");
    }));

    // Поля особых действий
    el.querySelectorAll("[data-cc-spec]").forEach(inp => {
      inp.addEventListener("change", () => {
        const k = inp.dataset.ccSpec;
        this._specialForm[k] = inp.type === "number" ? (Number(inp.value) || 0) : inp.value;
      });
    });
    el.querySelector("[data-cc-obedience]")?.addEventListener("click", () => this._runGuarded("obedience", async () => {
      await rollObedienceOrder(this._squadId, this._specialForm.obedienceTargetId);
    }));
    el.querySelector("[data-cc-feat]")?.addEventListener("click", () => this._runGuarded("feat", async () => {
      await rollShortCommand(this._squadId, {
        subKind: this._specialForm.featSubKind || "inspire",
        featMode: true,
        charOverride: this._specialForm.featChar || "wp",
        ...this._shortForm,
        ...this._rollOpts
      });
    }));
    el.querySelector("[data-cc-briefing]")?.addEventListener("click", () => this._runGuarded("briefing", async () => {
      await rollBriefing(this._squadId);
    }));
    el.querySelector("[data-cc-spend-brief]")?.addEventListener("click", () => this._runGuarded("spend-brief", async () => {
      const subKind = this._specialForm.briefSubKind || "inspire";
      await spendBriefingCharge(this._squadId, {
        subKind,
        generalCategory: this._shortForm.generalCategory,
        generalCustom: this._shortForm.generalCustom,
        targetActorId: subKind === "personal" ? this._specialForm.briefTargetId : ""
      });
    }));
    el.querySelector("[data-cc-heroic-end]")?.addEventListener("click", () => this._runGuarded("heroic-end", async () => {
      await rollHeroicEnd(this._squadId, this._specialForm.enemyIntimidate);
    }));
    el.querySelector("[data-cc-broken]")?.addEventListener("click", () => this._runGuarded("broken", async () => {
      await rollBrokenSquadTest(this._squadId, this._specialForm.brokenTargetId, this._specialForm.cmdIntimidateDos);
    }));
    el.querySelector("[data-cc-hide-coward]")?.addEventListener("click", () => this._runGuarded("hide-coward", async () => {
      await rollHideCowardice(this._squadId, this._specialForm.hideSkill, this._specialForm.hideMod);
    }));
    el.querySelector("[data-cc-toggle-lost]")?.addEventListener("click", () => this._runGuarded("toggle-lost", async () => {
      await mutateSquad(this._squadId, s => ({
        ...s,
        commandLost: !s.commandLost,
        presenceActive: !s.commandLost ? false : s.presenceActive,
        activeCommand: !s.commandLost ? null : s.activeCommand
      }));
    }));
    el.querySelector("[data-cc-horde-heal]")?.addEventListener("click", () => this._runGuarded("horde-heal", async () => {
      if (!this._specialForm.hordeActorId) return "__skipRender";
      await rollHordePsychRecovery(this._squadId, this._specialForm.hordeActorId);
    }));
    el.querySelector("[data-cc-rally-react]")?.addEventListener("click", () => this._runGuarded("rally-react", async () => {
      await rollRallyReaction(this._squadId);
    }));
    el.querySelector("[data-cc-fan-out]")?.addEventListener("click", () => this._runGuarded("fan-out", async () => {
      await rollFanOut(this._squadId);
    }));
    el.querySelector("[data-cc-field-exec]")?.addEventListener("click", () => this._runGuarded("field-exec", async () => {
      await triggerFieldExecution(this._squadId, this._specialForm.execVictimId);
    }));

    // Вкладка «Отряд и Состав»: правка метаданных отряда
    el.querySelectorAll("[data-cc-meta]").forEach(inp => {
      inp.addEventListener("change", () => this._runGuarded("meta", async () => {
        const k = inp.dataset.ccMeta;
        await mutateSquad(this._squadId, s => {
          const next = { ...s };
          if (k === "baseCohesion") {
            const cmdA = next.commanderId ? game.actors?.get(next.commanderId) : null;
            const hasCam = cmdA ? detectLeadershipTalents(cmdA).flags.camaraderie : false;
            next.baseCohesion = clampStartCohesion(inp.value, hasCam);
          } else {
            next[k] = inp.value;
            if (k === "commanderId") {
              const cmdA = next.commanderId ? game.actors?.get(next.commanderId) : null;
              if (cmdA && detectLeadershipTalents(cmdA).flags.camaraderie) {
                next.baseCohesion = Math.max(20, next.baseCohesion);
                next.cohesion = Math.max(next.cohesion, next.baseCohesion);
              }
            }
          }
          return next;
        });
      }));
    });

    // Добавление подчинённого из списка
    el.querySelector("[data-cc-add-select]")?.addEventListener("change", (ev) => {
      this._addActorId = ev.currentTarget.value;
    });
    el.querySelector("[data-cc-add-member]")?.addEventListener("click", () => this._runGuarded("add-member", async () => {
      const aid = el.querySelector("[data-cc-add-select]")?.value || this._addActorId;
      if (!aid) return "__skipRender";
      await mutateSquad(this._squadId, s => {
        if ((s.members || []).some(m => m.actorId === aid)) return s;
        return {
          ...s,
          members: [...(s.members || []), { actorId: aid, refusesAuthority: false, moraleBroken: false, singing: false }]
        };
      });
    }));

    // Добавление всех выделенных токенов на сцене!
    el.querySelector("[data-cc-add-selected]")?.addEventListener("click", () => this._runGuarded("add-selected", async () => {
      const tokens = canvas?.tokens?.controlled || [];
      if (!tokens.length) { ui.notifications?.warn("Выделите токены подчинённых на сцене."); return "__skipRender"; }
      let added = 0;
      let dupUnlinked = 0;
      await mutateSquad(this._squadId, s => {
        const existing = new Set((s.members || []).map(m => m.actorId));
        const nextMembers = [...(s.members || [])];
        for (const tk of tokens) {
          const a = tk.actor;
          if (!a || !(game.user.isGM || a.visible)) continue;
          if (!["character", "daemon", "demonPrince", "horde"].includes(a.type)) continue;
          if (a.id === s.commanderId) continue;
          if (existing.has(a.id)) {
            if (tk.document && !tk.document.actorLink) dupUnlinked++;
            continue;
          }
          existing.add(a.id);
          nextMembers.push({ actorId: a.id, refusesAuthority: false, moraleBroken: false, singing: false });
          added++;
        }
        return { ...s, members: nextMembers };
      });
      if (added) ui.notifications?.info(`Добавлено в отряд: ${added}.`);
      if (dupUnlinked) {
        ui.notifications?.warn(`Пропущено ${dupUnlinked} непривязанных токенов с общим базовым актёром (в отряд добавляется базовый актёр один раз).`);
      }
    }));

    // Флаги и удаление подчинённых
    el.querySelectorAll("[data-cc-mflag]").forEach(cb => {
      cb.addEventListener("change", () => this._runGuarded("mflag", async () => {
        const aid = cb.dataset.actorId;
        const flag = cb.dataset.ccMflag;
        await mutateSquad(this._squadId, s => ({
          ...s,
          members: (s.members || []).map(m => m.actorId === aid ? { ...m, [flag]: cb.checked } : m)
        }));
      }));
    });
    el.querySelectorAll("[data-cc-set-protege]").forEach(btn => {
      btn.addEventListener("click", () => this._runGuarded("set-protege", async () => {
        const aid = btn.dataset.ccSetProtege;
        await mutateSquad(this._squadId, s => ({ ...s, protegeActorId: s.protegeActorId === aid ? "" : aid }));
      }));
    });
    el.querySelectorAll("[data-cc-rem-member]").forEach(btn => {
      btn.addEventListener("click", () => this._runGuarded("rem-member", async () => {
        const aid = btn.dataset.ccRemMember;
        await mutateSquad(this._squadId, s => ({
          ...s,
          members: (s.members || []).filter(m => m.actorId !== aid),
          protegeActorId: s.protegeActorId === aid ? "" : s.protegeActorId
        }));
        if (this._specialForm.hordeActorId === aid) this._specialForm.hordeActorId = "";
      }));
    });
  }
}
