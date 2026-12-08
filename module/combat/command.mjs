// module/combat/command.mjs
// Тонкий фасад движка Командования (реэкспорт из module/combat/command/* и module/constants/command.mjs).

export {
  COMMAND_SETTING,
  registerCommandRefresher,
  unregisterCommandRefresher,
  notifyCommandRefresh,
  loadCommandSquads,
  createSquadTemplate,
  canManageSquad,
  saveCommandSquads,
  mutateSquad,
  upsertSquad,
  deleteSquad,
  patchMember,
  getCommandModifiers,
  squadsLedBy,
  squadsForMember,
  registerCommandSystem,
  resetSquadCombat
} from "./command/store.mjs";

export { performCommandRoll } from "./command/rolls.mjs";

export {
  rollCommandPresence,
  rollShortCommand,
  rollDetailedCommand,
  applyDetailedCommand,
  rollBriefing,
  spendBriefingCharge
} from "./command/actions.mjs";

export {
  rollObedienceOrder,
  rollHeroicEnd,
  rollBrokenSquadTest,
  rollHideCowardice,
  rollHordePsychRecovery,
  rollRallyReaction,
  rollFanOut,
  triggerFieldExecution
} from "./command/morale-talents.mjs";

export { onCommandTurnStart } from "./command/turn-hook.mjs";

export {
  COMMAND_PRESENCES, SHORT_COMMANDS, DETAILED_COMMANDS, RISK_LEVELS,
  SPECIAL_TACTICS_TALENTS, GENERAL_COMMAND_TYPES,
  subordinateCap, detectLeadershipTalents, effectiveCohesionMod,
  resolveRiskCap, clampCohesion, clampStartCohesion,
  adjutantRerollLimit, voiceOfGodLimit, volleyPinningMod
} from "../constants/command.mjs";
