// module/helpers/socket-auth.mjs
// Тонкий фасад: серверно-аутентифицированный GM-релей и чистые валидаторы.
// Реализация разложена по модулям в module/helpers/socket-auth/*.mjs.

export {
  registerGmRequestHandler,
  installGmRelay,
  sendGmRequest
} from "./socket-auth/relay.mjs";

export {
  isPlainObject,
  sanitizePlainObject,
  sanitizePsyFormulaOrNum
} from "./socket-auth/sanitize.mjs";

export {
  HIT_ALLOWED_KEYS,
  validateDamageRelay
} from "./socket-auth/validate-damage.mjs";

export {
  validateAttackResolution
} from "./socket-auth/validate-resolution.mjs";

export {
  validateNightOp
} from "./socket-auth/validate-night.mjs";

export {
  hasOwnerPerm,
  actorIsVisibleOnSceneOrCombat,
  resolveAuthorizedScene
} from "./socket-auth/permissions.mjs";

export {
  PSY_ALLOWED_KINDS,
  validatePsyApply
} from "./socket-auth/validate-psy.mjs";

export {
  validateSoulBurn
} from "./socket-auth/validate-soul-burn.mjs";

export {
  validateWeaponPropEffect
} from "./socket-auth/validate-wprop.mjs";

export {
  validateCyberItemPatch
} from "./socket-auth/validate-cyber.mjs";

export {
  validateDoorUnlock,
  validateChallengeStatus,
  validateHackRequest
} from "./socket-auth/validate-hack.mjs";
