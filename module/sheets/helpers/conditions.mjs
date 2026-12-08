// module/sheets/helpers/conditions.mjs
// Определения состояний персонажа (единый источник — constants/conditions.mjs) и сборка списка активных состояний.

import { CONDITIONS_DEF } from "../../constants/conditions.mjs";

export { CONDITIONS_DEF };

/** Собрать массив активных состояний персонажа для отображения в шапке и вкладке Тело. */
export function buildActiveConditions(system) {
  const conds  = system.conditions || {};
  const result = [];

  for (const [key, def] of Object.entries(CONDITIONS_DEF)) {
    if (!conds[key]) continue;
    result.push({
      key,
      label:    def.label,
      icon:     def.icon,
      svg:      def.svg,
      color:    def.color,
      css:      def.css,
      hasLevel: def.hasLevel,
      level:    def.hasLevel && def.levelField ? (conds[def.levelField] ?? 0) : null
    });
  }

  return result;
}
