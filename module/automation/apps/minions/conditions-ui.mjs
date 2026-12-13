// module/automation/apps/minions/conditions-ui.mjs
// Словари локализации состояний, счётчиков и извлечение активных бейджей для Менеджера Миньонов.

import { isActorDead } from "./rules.mjs";

export const CONDITION_LABELS = Object.freeze({
  bleeding: "Кровотечение",
  haemorrhaging: "Обескровливание",
  burning: "Горение",
  onFire: "В огне",
  stunned: "Оглушён",
  prone: "Лежит",
  knockedDown: "Сбит с ног",
  pinned: "Подавлен",
  unconscious: "Без сознания",
  helpless: "Беспомощен",
  stupor: "Ступор",
  poisoned: "Отравлен",
  blinded: "Ослеплён",
  deafened: "Оглушён (слух)",
  frenzied: "Ярость",
  grappled: "В захвате",
  addicted: "Зависимость",
  fatigued: "Усталость",
  exhausted: "Истощение",
  fear: "Страх",
  shock: "Шок",
  radiation: "Радиация",
  dead: "Мёртв"
});

export const CONDITION_COUNTERS = Object.freeze({
  stunned: { key: "stunnedRounds", suffix: " р." },
  blinded: { key: "blindedRounds", suffix: " р." },
  haemorrhaging: { key: "haemorrhagingLevel", prefix: "ур. " },
  bleeding: { key: "bleedingLevel", prefix: "ур. " },
  burning: { key: "burningLevel", prefix: "ур. " },
  fatigued: { key: "fatiguedLevel", prefix: "ур. " },
  radiation: { key: "radiationLevel", prefix: "ур. " }
});

/** Извлечь список активных состояний миньона для отображения в карточке. */
export function extractActiveConditions(actor) {
  const conds = actor?.system?.conditions || {};
  const out = [];
  if (isActorDead(actor)) {
    out.push({ key: "dead", label: CONDITION_LABELS.dead });
  }
  for (const [k, v] of Object.entries(conds)) {
    if (k === "dead" || v !== true) continue;
    let label = CONDITION_LABELS[k];
    if (!label) continue;
    const ctr = CONDITION_COUNTERS[k];
    if (ctr) {
      const cnt = Number(conds[ctr.key]) || 0;
      if (cnt > 0) {
        label = `${label} (${ctr.prefix || ""}${cnt}${ctr.suffix || ""})`;
      }
    }
    out.push({ key: k, label });
  }
  return out;
}
