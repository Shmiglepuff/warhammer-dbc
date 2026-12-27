// module/apps/command/wire.mjs
// Навешивание DOM-обработчиков окна «Командный Пульт».

import {
  clampCohesion, clampStartCohesion, adjutantRerollLimit, detectLeadershipTalents
} from "../../constants/command.mjs";
import {
  loadCommandSquads, saveCommandSquads, mutateSquad, createSquadTemplate, canManageSquad,
  rollCommandPresence, rollShortCommand, rollDetailedCommand, applyDetailedCommand,
  rollBriefing, spendBriefingCharge, rollObedienceOrder, rollHeroicEnd,
  rollBrokenSquadTest, rollHideCowardice, rollHordePsychRecovery,
  rollRallyReaction, rollFanOut, triggerFieldExecution, resetSquadCombat
} from "../../combat/command.mjs";

export function wireCommandListeners(app, el) {
  // Вкладки
  el.querySelectorAll("[data-cc-tab]").forEach(btn => {
    btn.addEventListener("click", () => { app._tab = btn.dataset.ccTab; app.render(); });
  });

  // Выбор отряда
  el.querySelector("[data-cc-squad]")?.addEventListener("change", (ev) => {
    app._squadId = ev.currentTarget.value;
    app.render();
  });

  // Создать новый отряд
  el.querySelector("[data-cc-new-squad]")?.addEventListener("click", () => app._runGuarded("new-squad", async () => {
    const ownerActor = app._ownerActor && app._ownerActor.type !== "horde" && (game.user.isGM || app._ownerActor.isOwner) ? app._ownerActor : null;
    const controlled = canvas?.tokens?.controlled?.[0]?.actor;
    const usableControlled = ownerActor || (controlled && controlled.type !== "horde" && (game.user.isGM || controlled.isOwner) ? controlled : null);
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
      app._squadId = sq.id;
      app._tab = "squad";
    } else {
      return "__skipRender";
    }
  }));

  // Удалить отряд
  el.querySelector("[data-cc-del-squad]")?.addEventListener("click", () => app._runGuarded("del-squad", async () => {
    if (!app._squadId) return "__skipRender";
    const squads = loadCommandSquads();
    const idx = squads.findIndex(s => s.id === app._squadId);
    if (idx < 0 || !canManageSquad(squads[idx])) return "__skipRender";
    const deletedId = squads[idx].id;
    squads.splice(idx, 1);
    const ok = await saveCommandSquads(squads, { deleteId: deletedId });
    if (!ok) return "__skipRender";
    app._squadId = squads[0]?.id || "";
  }));

  // Сброс боя
  el.querySelector("[data-cc-reset-combat]")?.addEventListener("click", () => app._runGuarded("reset-combat", async () => {
    if (!app._squadId) return "__skipRender";
    await resetSquadCombat(app._squadId);
    app._detailedDraft = { courage: false, rally: false, volley: false, cover: 0, onslaught: false, tactics: "" };
  }));

  // Слаженность ±5 / ±10
  el.querySelectorAll("[data-cc-coh]").forEach(btn => {
    btn.addEventListener("click", () => app._runGuarded("coh", async () => {
      const delta = Number(btn.dataset.ccCoh) || 0;
      await mutateSquad(app._squadId, s => ({ ...s, cohesion: clampCohesion(s.cohesion + delta) }));
    }));
  });

  // Риск 1–5
  el.querySelectorAll("[data-cc-risk]").forEach(btn => {
    btn.addEventListener("click", () => app._runGuarded("risk", async () => {
      const level = Number(btn.dataset.ccRisk) || 3;
      await mutateSquad(app._squadId, s => ({ ...s, risk: level }));
    }));
  });

  // Параметры броска
  el.querySelectorAll("[data-cc-ropt]").forEach(inp => {
    inp.addEventListener("change", () => {
      const k = inp.dataset.ccRopt;
      app._rollOpts[k] = inp.type === "checkbox" ? inp.checked : (inp.type === "number" ? (Number(inp.value) || 0) : inp.value);
      app.render();
    });
  });

  // Командное Присутствие
  el.querySelector("[data-cc-roll-presence]")?.addEventListener("click", () => app._runGuarded("roll-presence", async () => {
    const sq = loadCommandSquads().find(s => s.id === app._squadId);
    if (!sq) return "__skipRender";
    await rollCommandPresence(app._squadId, sq.presenceMode || "extreme", app._rollOpts);
  }));
  el.querySelectorAll("[data-cc-presence-mode]").forEach(btn => {
    btn.addEventListener("click", () => app._runGuarded("presence-mode", async () => {
      const mode = btn.dataset.ccPresenceMode;
      await mutateSquad(app._squadId, s => ({ ...s, presenceMode: mode }));
    }));
  });
  el.querySelector("[data-cc-toggle-warchant]")?.addEventListener("click", () => app._runGuarded("toggle-warchant", async () => {
    await mutateSquad(app._squadId, s => ({ ...s, warChantActive: !s.warChantActive, presenceActive: !s.warChantActive ? true : s.presenceActive }));
  }));
  el.querySelector("[data-cc-clear-cmd]")?.addEventListener("click", () => app._runGuarded("clear-cmd", async () => {
    await mutateSquad(app._squadId, s => ({ ...s, activeCommand: null, pendingDetailed: null }));
  }));

  // Короткие Команды
  el.querySelectorAll("[data-cc-short-field]").forEach(inp => {
    inp.addEventListener("change", () => {
      const k = inp.dataset.ccShortField;
      app._shortForm[k] = inp.type === "checkbox" ? inp.checked : inp.value;
    });
  });
  el.querySelectorAll("[data-cc-roll-short]").forEach(btn => {
    btn.addEventListener("click", () => app._runGuarded("roll-short", async () => {
      const subKind = btn.dataset.ccRollShort;
      await rollShortCommand(app._squadId, { subKind, ...app._shortForm, ...app._rollOpts });
    }));
  });

  // Детальная Команда
  el.querySelector("[data-cc-roll-detailed]")?.addEventListener("click", () => app._runGuarded("roll-detailed", async () => {
    app._detailedDraft = { courage: false, rally: false, volley: false, cover: 0, onslaught: false, tactics: "" };
    await rollDetailedCommand(app._squadId, app._rollOpts);
  }));
  el.querySelectorAll("[data-cc-det]").forEach(inp => {
    inp.addEventListener("change", () => {
      const k = inp.dataset.ccDet;
      if (k === "cover") {
        const v = Number(inp.value) || 0;
        app._detailedDraft.cover = v >= 3 ? v : 0;
      } else if (k === "tactics") {
        app._detailedDraft.tactics = inp.value;
      } else {
        app._detailedDraft[k] = inp.checked;
      }
      app.render();
    });
  });
  el.querySelector("[data-cc-apply-detailed]")?.addEventListener("click", () => app._runGuarded("apply-detailed", async () => {
    const ok = await applyDetailedCommand(app._squadId, app._detailedDraft);
    if (!ok) return "__skipRender";
    app._detailedDraft = { courage: false, rally: false, volley: false, cover: 0, onslaught: false, tactics: "" };
  }));
  el.querySelector("[data-cc-cancel-detailed]")?.addEventListener("click", () => app._runGuarded("cancel-detailed", async () => {
    await mutateSquad(app._squadId, s => ({ ...s, pendingDetailed: null }));
  }));

  // Переброс Адъютанта
  el.querySelector("[data-cc-spend-adj]")?.addEventListener("click", () => app._runGuarded("spend-adj", async () => {
    const sq = loadCommandSquads().find(s => s.id === app._squadId);
    if (!sq) return "__skipRender";
    const adjActors = (sq.members || [])
      .map(m => game.actors?.get(m.actorId))
      .filter(a => a && detectLeadershipTalents(a).flags.adjutant);
    const adjLeft = Math.max(0, adjutantRerollLimit(adjActors) - (Number(sq.adjutantUsed) || 0));
    if (adjLeft <= 0) {
      ui.notifications?.warn("Перебросы Адъютанта в этом бою исчерпаны.");
      return "__skipRender";
    }
    const updated = await mutateSquad(app._squadId, s => ({ ...s, adjutantUsed: (Number(s.adjutantUsed) || 0) + 1 }));
    if (!updated) return "__skipRender";
    ui.notifications?.info("Использован переброс Адъютанта — повторите нужный бросок Командования.");
  }));

  // Особые действия
  el.querySelectorAll("[data-cc-spec]").forEach(inp => {
    inp.addEventListener("change", () => {
      const k = inp.dataset.ccSpec;
      app._specialForm[k] = inp.type === "number" ? (Number(inp.value) || 0) : inp.value;
    });
  });
  el.querySelector("[data-cc-obedience]")?.addEventListener("click", () => app._runGuarded("obedience", async () => {
    await rollObedienceOrder(app._squadId, app._specialForm.obedienceTargetId);
  }));
  el.querySelector("[data-cc-feat]")?.addEventListener("click", () => app._runGuarded("feat", async () => {
    await rollShortCommand(app._squadId, {
      subKind: app._specialForm.featSubKind || "inspire",
      featMode: true,
      charOverride: app._specialForm.featChar || "wp",
      ...app._shortForm,
      ...app._rollOpts
    });
  }));
  el.querySelector("[data-cc-briefing]")?.addEventListener("click", () => app._runGuarded("briefing", async () => {
    await rollBriefing(app._squadId);
  }));
  el.querySelector("[data-cc-spend-brief]")?.addEventListener("click", () => app._runGuarded("spend-brief", async () => {
    const subKind = app._specialForm.briefSubKind || "inspire";
    await spendBriefingCharge(app._squadId, {
      subKind,
      generalCategory: app._shortForm.generalCategory,
      generalCustom: app._shortForm.generalCustom,
      targetActorId: subKind === "personal" ? app._specialForm.briefTargetId : ""
    });
  }));
  el.querySelector("[data-cc-heroic-end]")?.addEventListener("click", () => app._runGuarded("heroic-end", async () => {
    await rollHeroicEnd(app._squadId, app._specialForm.enemyIntimidate);
  }));
  el.querySelector("[data-cc-broken]")?.addEventListener("click", () => app._runGuarded("broken", async () => {
    await rollBrokenSquadTest(app._squadId, app._specialForm.brokenTargetId, app._specialForm.cmdIntimidateDos);
  }));
  el.querySelector("[data-cc-hide-coward]")?.addEventListener("click", () => app._runGuarded("hide-coward", async () => {
    await rollHideCowardice(app._squadId, app._specialForm.hideSkill, app._specialForm.hideMod);
  }));
  el.querySelector("[data-cc-toggle-lost]")?.addEventListener("click", () => app._runGuarded("toggle-lost", async () => {
    await mutateSquad(app._squadId, s => ({
      ...s,
      commandLost: !s.commandLost,
      presenceActive: !s.commandLost ? false : s.presenceActive,
      activeCommand: !s.commandLost ? null : s.activeCommand
    }));
  }));
  el.querySelector("[data-cc-horde-heal]")?.addEventListener("click", () => app._runGuarded("horde-heal", async () => {
    if (!app._specialForm.hordeActorId) return "__skipRender";
    await rollHordePsychRecovery(app._squadId, app._specialForm.hordeActorId);
  }));
  el.querySelector("[data-cc-rally-react]")?.addEventListener("click", () => app._runGuarded("rally-react", async () => {
    await rollRallyReaction(app._squadId);
  }));
  el.querySelector("[data-cc-fan-out]")?.addEventListener("click", () => app._runGuarded("fan-out", async () => {
    await rollFanOut(app._squadId);
  }));
  el.querySelector("[data-cc-field-exec]")?.addEventListener("click", () => app._runGuarded("field-exec", async () => {
    await triggerFieldExecution(app._squadId, app._specialForm.execVictimId);
  }));

  // Метаданные отряда
  el.querySelectorAll("[data-cc-meta]").forEach(inp => {
    inp.addEventListener("change", () => app._runGuarded("meta", async () => {
      const k = inp.dataset.ccMeta;
      await mutateSquad(app._squadId, s => {
        const next = { ...s };
        if (k === "baseCohesion") {
          const cmdA = next.commanderId ? game.actors?.get(next.commanderId) : null;
          const hasCam = cmdA ? detectLeadershipTalents(cmdA).flags.camaraderie : false;
          next.baseCohesion = clampStartCohesion(inp.value, hasCam);
        } else {
          next[k] = inp.value;
          if (k === "commanderId") {
            const cmdA = next.commanderId ? game.actors?.get(next.commanderId) : null;
            next.commanderUuid = cmdA?.uuid || "";
            if (cmdA && detectLeadershipTalents(cmdA).flags.camaraderie) {
              next.baseCohesion = Math.max(20, next.baseCohesion);
              next.cohesion = Math.max(next.cohesion, next.baseCohesion);
            }
          } else if (k === "leaderId") {
            const ldrA = next.leaderId ? game.actors?.get(next.leaderId) : null;
            next.leaderUuid = ldrA?.uuid || "";
          }
        }
        return next;
      });
    }));
  });

  // Добавление и управление подчинёнными
  el.querySelector("[data-cc-add-select]")?.addEventListener("change", (ev) => {
    app._addActorId = ev.currentTarget.value;
  });
  el.querySelector("[data-cc-add-member]")?.addEventListener("click", () => app._runGuarded("add-member", async () => {
    const aid = el.querySelector("[data-cc-add-select]")?.value || app._addActorId;
    if (!aid) return "__skipRender";
    await mutateSquad(app._squadId, s => {
      if ((s.members || []).some(m => m.actorId === aid)) return s;
      return {
        ...s,
        members: [...(s.members || []), { actorId: aid, refusesAuthority: false, moraleBroken: false, singing: false }]
      };
    });
  }));
  el.querySelector("[data-cc-add-selected]")?.addEventListener("click", () => app._runGuarded("add-selected", async () => {
    const tokens = canvas?.tokens?.controlled || [];
    if (!tokens.length) { ui.notifications?.warn("Выделите токены подчинённых на сцене."); return "__skipRender"; }
    let added = 0;
    let duplicate = 0;
    await mutateSquad(app._squadId, s => {
      const existing = new Set((s.members || []).map(m => m.actorUuid || "Actor." + m.actorId));
      const nextMembers = [...(s.members || [])];
      for (const tk of tokens) {
        const a = tk.actor;
        if (!a || !(game.user.isGM || a.visible)) continue;
        if (!["character", "daemon", "demonPrince", "horde"].includes(a.type)) continue;
        if (s.commanderUuid ? a.uuid === s.commanderUuid : a.id === s.commanderId) continue;
        if (existing.has(a.uuid)) { duplicate++; continue; }
        existing.add(a.uuid);
        nextMembers.push({ actorId: a.id, actorUuid: a.uuid, refusesAuthority: false, moraleBroken: false, singing: false });
        added++;
      }
      return { ...s, members: nextMembers };
    });
    if (added) ui.notifications?.info(`Добавлено в отряд: ${added}.`);
    if (duplicate) ui.notifications?.info(`Уже в отряде: ${duplicate}.`);
  }));
  el.querySelectorAll("[data-cc-mflag]").forEach(cb => {
    cb.addEventListener("change", () => app._runGuarded("mflag", async () => {
      const aid = cb.dataset.actorId;
      const flag = cb.dataset.ccMflag;
      await mutateSquad(app._squadId, s => ({
        ...s,
        members: (s.members || []).map(m => (cb.dataset.memberUuid ? m.actorUuid === cb.dataset.memberUuid : m.actorId === aid) ? { ...m, [flag]: cb.checked } : m)
      }));
    }));
  });
  el.querySelectorAll("[data-cc-set-protege]").forEach(btn => {
    btn.addEventListener("click", () => app._runGuarded("set-protege", async () => {
      const aid = btn.dataset.ccSetProtege;
      await mutateSquad(app._squadId, s => {
        const uuid = btn.dataset.memberUuid || game.actors?.get(aid)?.uuid || "";
        const nextId = (s.protegeActorUuid ? s.protegeActorUuid === uuid : s.protegeActorId === aid) ? "" : aid;
        const nextUuid = nextId ? uuid : "";
        return { ...s, protegeActorId: nextId, protegeActorUuid: nextUuid };
      });
    }));
  });
  el.querySelectorAll("[data-cc-rem-member]").forEach(btn => {
    btn.addEventListener("click", () => app._runGuarded("rem-member", async () => {
      const aid = btn.dataset.ccRemMember;
      const uuid = btn.dataset.memberUuid;
      await mutateSquad(app._squadId, s => {
        const removeProtege = uuid && s.protegeActorUuid ? uuid === s.protegeActorUuid : s.protegeActorId === aid;
        return {
          ...s,
          members: (s.members || []).filter(m => uuid ? m.actorUuid !== uuid : m.actorId !== aid),
          protegeActorId: removeProtege ? "" : s.protegeActorId,
          protegeActorUuid: removeProtege ? "" : (s.protegeActorUuid || "")
        };
      });
      if (app._specialForm.hordeActorId === aid) app._specialForm.hordeActorId = "";
    }));
  });
}
