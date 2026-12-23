import { specialtySame } from "../constants/skills.mjs";

// «Арсенал Механикум», «Монозадачный сервитор» (абз. 1303).
// Сохранённые в черновике поля не дают эффекта после смены программы.
export function servitorTask(actor) {
  const state = actor?.flags?.["warhammer-dbc"]?.servitor;
  if (state?.base !== "labor" || !state.ids?.includes("labor-monotask")) return "";
  const key = state.choices?.monoTrade0;
  return String((key === "__other__" ? state.choices.monoTrade0Custom : key) || "").trim();
}

export function taskSkillModifier(task, skill, specialty) {
  if (!task) return 0;
  return skill === "trade" && specialtySame(specialty, task) ? 20 : -30;
}
