// module/combat/psy-formula.mjs
// Тонкий фасад реэкспорта чистого L0-движка формул из module/constants/psy-formula.mjs.

export {
  safeMathEval,
  psyExpr,
  psyValue,
  parsePsyProps,
  resolvePsyProps
} from "../constants/psy-formula.mjs";
