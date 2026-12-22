// module/apps/command/context.mjs
// Построение контекста шаблона для окна «Командный Пульт».

import {
  COMMAND_ROLES, RISK_LEVELS, COMMAND_PRESENCES, SHORT_COMMANDS,
  DETAILED_COMMANDS, SPECIAL_TACTICS_TALENTS, GENERAL_COMMAND_TYPES,
  LEADERSHIP_TALENTS, commandBaseThreshold, subordinateCap, maxCommandersFor,
  effectiveCohesionMod, resolveRiskCap, shortCommandBonus,
  validateDetailedPicks, adjutantRerollLimit, voiceOfGodLimit,
  detectLeadershipTalents, charTotal
} from "../../constants/command.mjs";
import { resolveCmdActor } from "../../combat/command/store.mjs";
import { loadCommandSquads, canManageSquad } from "../../combat/command.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";

export function buildCommandContext(app) {
  const squads = loadCommandSquads();
  if (!app._squadId || !squads.some(s => s.id === app._squadId)) {
    app._squadId = squads[0]?.id || "";
  }
  const sq = squads.find(s => s.id === app._squadId) || null;
  const canManage = sq ? canManageSquad(sq) : game.user.isGM;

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
      ? commandBaseThreshold(cmdActor, { role, useLivingLegend: app._rollOpts.useLivingLegend })
      : { charAbbr: "F", charVal: 0, rankMod: 0, base: 0, skillKey: "command", viaLivingLegend: false };
    const cohMod = effectiveCohesionMod(sq.cohesion, role);
    const riskInfo = resolveRiskCap(cmdActor, { role, risk: sq.risk, rancor: app._rollOpts.rancor, useEloquence: app._rollOpts.useEloquence });
    const protPen = sq.protegePenalty ? -30 : 0;
    const previewThr = baseInfo.base + cohMod + riskInfo.testBonus + protPen + (Number(app._rollOpts.extraMod) || 0);

    const cap = cmdActor ? subordinateCap(cmdActor, { role, warChant: !!sq.warChantActive }) : 0;
    const members = (sq.members || []).map(m => {
      const a = resolveCmdActor(m);
      const isHorde = a?.type === "horde";
      const isAdj = a ? detectLeadershipTalents(a).flags.adjutant : false;
      return {
        ...m,
        name: a?.name || "(удалённый актёр)",
        img: a?.img || "",
        isHorde,
        isPlayer: !!a?.hasPlayerOwner,
        isAdjutant: isAdj,
        isProtege: sq.protegeActorUuid ? sq.protegeActorUuid === m.actorUuid : sq.protegeActorId === m.actorId,
        wVal: a ? charTotal(a, "wp") : 0,
        psychDamage: isHorde ? (Number(a?.system?.psychDamage) || 0) : 0,
        maxCmds: a && !isHorde ? Math.max(1, maxCommandersFor(a)) : 1
      };
    });

    const adjActors = members.filter(m => m.isAdjutant).map(m => resolveCmdActor(m)).filter(Boolean);
    const adjLimit = adjutantRerollLimit(adjActors);
    const vogLimit = cmdActor ? voiceOfGodLimit(cmdActor) : 0;
    const singersCount = members.filter(m => m.singing).length;
    const hordes = members.filter(m => m.isHorde);

    const firstSubId = members.find(m => !m.isHorde)?.actorId || members[0]?.actorId || "";
    if (!app._shortForm.targetActorId || !members.some(m => m.actorId === app._shortForm.targetActorId)) app._shortForm.targetActorId = firstSubId;
    if (!app._specialForm.obedienceTargetId || !members.some(m => m.actorId === app._specialForm.obedienceTargetId)) app._specialForm.obedienceTargetId = firstSubId;
    if (!app._specialForm.brokenTargetId || !members.some(m => m.actorId === app._specialForm.brokenTargetId)) app._specialForm.brokenTargetId = firstSubId;
    if (!app._specialForm.execVictimId || !members.some(m => m.actorId === app._specialForm.execVictimId)) app._specialForm.execVictimId = firstSubId;
    if (!app._specialForm.briefTargetId || !members.some(m => m.actorId === app._specialForm.briefTargetId)) app._specialForm.briefTargetId = firstSubId;
    if (hordes.length) {
      if (!app._specialForm.hordeActorId || !hordes.some(h => h.actorId === app._specialForm.hordeActorId)) {
        app._specialForm.hordeActorId = hordes[0].actorId;
      }
    } else {
      app._specialForm.hordeActorId = "";
    }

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
      ? validateDetailedPicks(app._detailedDraft, sq.pendingDetailed.dos)
      : null;

    const memberIds = new Set(members.map(m => m.actorId));
    const addableActors = allActors.filter(a => !memberIds.has(a.id) && a.id !== sq.commanderId);
    if (!app._addActorId || !addableActors.some(a => a.id === app._addActorId)) {
      app._addActorId = addableActors[0]?.id || "";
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
    selected: app._specialForm.featChar === k
  }));

  return {
    isGM: game.user.isGM,
    canManage,
    tab: app._tab,
    isOrders: app._tab === "orders",
    isSquad: app._tab === "squad",
    isRules: app._tab === "rules",
    squads: squads.map(s => ({ id: s.id, name: s.name, selected: s.id === app._squadId })),
    hasSquad: !!sqView,
    sq: sqView,
    roles: Object.values(COMMAND_ROLES).map(r => ({ ...r, selected: r.key === (sq?.role || "commander") })),
    leaderActors: leaderActors.map(a => ({ id: a.id, name: a.name, isCmd: a.id === sq?.commanderId, isLdr: a.id === sq?.leaderId })),
    rollOpts: app._rollOpts,
    shortForm: app._shortForm,
    detailedDraft: app._detailedDraft,
    specialForm: app._specialForm,
    addActorId: app._addActorId,
    generalTypes: GENERAL_COMMAND_TYPES.map(g => ({ ...g, selected: g.key === app._shortForm.generalCategory })),
    specialTactics: SPECIAL_TACTICS_TALENTS.map(t => ({ ...t, selected: t.key === app._detailedDraft.tactics })),
    shortList: Object.values(SHORT_COMMANDS),
    detailedList: Object.values(DETAILED_COMMANDS),
    featChars
  };
}
