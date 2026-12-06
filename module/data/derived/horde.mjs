// module/data/derived/horde.mjs
import { calcMovement } from "./movement.mjs";

// Метки боевого Размера Орды по Магнитуде (Размер в расчётах атак/Stealth).
export const HORDE_SIZE_LABELS = {
  2: "небольшая толпа / стая",
  3: "толпа / отряд / выводок",
  4: "фаланга / орда",
  5: "массированное наступление",
  6: "огромная волна"
};

/**
 * Производные данные Орды: Характеристики (total/bonus), Размер и боевые
 * показатели по текущей Магнитуде, движение, состояние (Ослаблена/Сломлена).
 */
export function prepareHordeData(actor, system = actor.system) {
  for (const char of Object.values(system.characteristics || {})) {
    char.total = (Number(char.base) || 0) + (Number(char.advance) || 0);
    char.bonus = Math.floor(char.total / 10);
  }
  const mag   = system.magnitude || (system.magnitude = { value: 0, start: 0 });
  const value = Math.max(0, Number(mag.value) || 0);
  const start = Math.max(0, Number(mag.start) || 0);

  const magSize = value >= 120 ? 6 : value >= 90 ? 5 : value >= 60 ? 4
                : value >= 30 ? 3 : value >= 10 ? 2 : 1;
  const magDamageDice = value >= 20 ? 2 : value >= 10 ? 1 : 0;

  const agB = system.characteristics?.ag?.bonus ?? 0;
  system.movement = calcMovement(agB, Number(system.sizeMod) || 0);

  const meleeTargets = Math.max(1, Math.floor(value / 5));
  const enemiesMelee = Math.max(0, Number(system.enemiesInMelee) || 0);
  const rangedShots  = Math.max(0, Math.floor(value / 10) - Math.floor(enemiesMelee / 2));

  const pct = start > 0 ? value / start : 1;
  const immune = !!system.immuneFear;
  let state = "steady";
  if (!immune && pct <= 0.25) state = "broken";
  else if (pct < 0.50) state = "weakened";

  system.derived = {
    magSize,
    magSizeLabel: HORDE_SIZE_LABELS[magSize] || "",
    magDamageDice,
    magDamageStr: magDamageDice ? `+${magDamageDice}d10` : "—",
    meleeTargets,
    rangedShots,
    psychTestBonus: value,
    pct: Math.round(pct * 100),
    state,
    immune,
    lost: Math.max(0, start - value),
    psychDamage: Math.max(0, Number(system.psychDamage) || 0),
    halfThreshold: Math.floor(start * 0.5),
    quarterThreshold: Math.floor(start * 0.25),
    massDamageThreshold: Math.ceil(start * 0.25)
  };
}
