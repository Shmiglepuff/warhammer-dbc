// module/loyalists/engine-badges.mjs
// Лёгкий boot-модуль (~2 КБ): живые бейджи кнопок элитных двигателей и сброс боевых трекеров.
// Позволяет держать тяжёлые обработчики engine-actions.mjs на ленивой подгрузке (dynamic import).
import { SYS } from "./shared.mjs";

const _charBonus = (actor, k) => {
  const c = actor?.system?.characteristics?.[k];
  if (c?.bonus !== undefined && c?.bonus !== null && Number.isFinite(Number(c.bonus))) return Math.max(0, Number(c.bonus));
  return Math.max(0, Math.floor((Number(c?.total) || 0) / 10));
};

const _getCombatUse = (actor, key) => Number(actor?.getFlag?.(SYS, "lengUses")?.[key]) || 0;

/** Сброс боевых счётчиков (использования за бой + адаптация Психических Помех) одним обновлением. */
export async function resetEngineCombatTrackers(actor) {
  if (!actor) return;
  const hasUses = Boolean(actor.getFlag?.(SYS, "lengUses"));
  const hasAdapt = Boolean(actor.getFlag?.(SYS, "staticAdapt"));
  if (!hasUses && !hasAdapt) return;
  const DocCls = globalThis.foundry?.abstract?.Document;
  if (DocCls && actor instanceof DocCls && typeof actor.update === "function") {
    const patch = {};
    if (hasUses) patch[`flags.${SYS}.-=lengUses`] = null;
    if (hasAdapt) patch[`flags.${SYS}.-=staticAdapt`] = null;
    await actor.update(patch);
    return;
  }
  if (hasUses && actor.unsetFlag) await actor.unsetFlag(SYS, "lengUses");
  if (hasAdapt && actor.unsetFlag) await actor.unsetFlag(SYS, "staticAdapt");
}

/** Живой бейдж на кнопке двигателя в листе (например «ВКЛ», «Локус 3/4», «1/2»). */
export function engineActionBadge(actor, spend) {
  const a = spend?.action;
  if (!a || !actor) return "";
  if (a === "transcendent_vessel") {
    const u = _getCombatUse(actor, "transcendent_vessel");
    return u > 0 ? `${u}/2` : "";
  }
  if (a === "transcendent_glimpse") {
    return _getCombatUse(actor, "transcendent_glimpse") > 0 ? "1/1" : "";
  }
  if (a === "battle_vox_net") {
    return actor.getFlag?.(SYS, "voxNetActive") ? "ВКЛ" : "";
  }
  if (a === "ship_navigator_attune") {
    const maxL = Math.max(1, _charBonus(actor, "per"));
    const raw = actor.getFlag?.(SYS, "shipLocus");
    const cur = raw === undefined || raw === null ? maxL : Math.max(0, Math.min(maxL, Number(raw) || 0));
    return `Локус ${cur}/${maxL}`;
  }
  if (a === "blessed_halo") {
    return actor.getFlag?.(SYS, "blessedHaloActive") ? "ВКЛ" : "";
  }
  if (a === "blessed_beatification") {
    const st = Number(actor.system?.sainthood) || 0;
    const names = ["", "Почитаемый", "Беатифицированный", "Святой"];
    if (st > 0) return names[st] || "";
    const m = Number(actor.system?.saintMiracles) || 0;
    return m > 0 ? `Чудес: ${m}` : "";
  }
  if (a === "blessed_grace") {
    return "−1 Вера";
  }
  return "";
}
