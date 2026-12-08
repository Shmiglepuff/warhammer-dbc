// module/combat/psy/active-effect.mjs
// Построение данных ActiveEffect (`wda.*`, duration, flags.psyEffect) для баффов/дебаффов психосил.

import { NS } from "../../helpers/html.mjs";
import { evaluatePsyEffects } from "./evaluate.mjs";

const AE_ADD = 2;
const AE_UPGRADE = 4;

/** Проверяет, содержит ли оценённый эффект психосилы параметры баффа/дебаффа для ActiveEffect. */
export function hasPsyBuffEffect(evaluated) {
  if (!evaluated) return false;
  return Boolean(
    evaluated.charBonuses?.length ||
    evaluated.charValueBonuses?.length ||
    evaluated.armourAll ||
    evaluated.initMod ||
    evaluated.speedMod ||
    evaluated.flyerRating > 0 ||
    evaluated.woundsBonus ||
    evaluated.fearRating > 0 ||
    evaluated.sizeMod ||
    evaluated.extraReactions > 0 ||
    evaluated.forceFieldRating > 0 ||
    evaluated.testMods?.length ||
    evaluated.rerollRule ||
    evaluated.grantedTraits ||
    evaluated.phenomenaMod ||
    evaluated.weaponBuff?.enabled
  );
}

/**
 * Строит данные Foundry ActiveEffect (`changes` с ключами `wda.*`, `duration`,
 * `flags["warhammer-dbc"].psyEffect`) для наложения баффа/дебаффа психосилы на любого актора.
 */
export function buildPsyActiveEffectData(item, evaluated, {
  durationRounds = null,
  casterActorUuid = "",
  sourceLabel = ""
} = {}) {
  const ev = evaluated || evaluatePsyEffects(item);
  const powerName = String(sourceLabel || item?.name || "Эффект психосилы");
  const powerId = String(item?.id || item?._id || "");
  const img = String(item?.img || "icons/svg/daze.svg");

  const changes = [];
  for (const cb of (ev.charBonuses || [])) {
    if (!cb?.stat || !cb.value) continue;
    changes.push({ key: `wda.char.${cb.stat}.unnatural`, mode: AE_ADD, value: String(cb.value) });
  }
  for (const cb of (ev.charValueBonuses || [])) {
    if (!cb?.stat || !cb.value) continue;
    changes.push({ key: `wda.char.${cb.stat}.mod`, mode: AE_ADD, value: String(cb.value) });
  }
  if (ev.armourAll) {
    changes.push({ key: "wda.armour.all", mode: AE_ADD, value: String(ev.armourAll) });
  }
  if (ev.initMod) {
    changes.push({ key: "wda.init", mode: AE_ADD, value: String(ev.initMod) });
  }
  if (ev.speedMod) {
    changes.push({ key: "wda.speed", mode: AE_ADD, value: String(ev.speedMod) });
  }
  if (ev.flyerRating > 0) {
    changes.push({ key: "wda.flyer", mode: AE_UPGRADE, value: String(ev.flyerRating) });
  }
  if (ev.woundsBonus) {
    changes.push({ key: "wda.woundsMax", mode: AE_ADD, value: String(ev.woundsBonus) });
  }
  if (ev.fearRating > 0) {
    changes.push({ key: "wda.fear", mode: AE_UPGRADE, value: String(ev.fearRating) });
  }
  if (ev.sizeMod) {
    changes.push({ key: "wda.size", mode: AE_ADD, value: String(ev.sizeMod) });
  }
  if (ev.extraReactions > 0) {
    changes.push({ key: "wda.reactions", mode: AE_ADD, value: String(ev.extraReactions) });
  }
  if (ev.forceFieldRating > 0) {
    changes.push({ key: "wda.forceField", mode: AE_UPGRADE, value: String(ev.forceFieldRating) });
  }

  const rounds = Number.isFinite(Number(durationRounds)) && Number(durationRounds) > 0
    ? Math.floor(Number(durationRounds))
    : null;
  const combat = globalThis.game?.combat;
  const duration = rounds
    ? {
        rounds,
        ...(combat?.started
          ? { combat: combat.id, startRound: combat.round ?? 0, startTurn: combat.turn ?? 0 }
          : {})
      }
    : {};

  return {
    name: powerName,
    img,
    origin: String(casterActorUuid || item?.uuid || ""),
    disabled: false,
    duration,
    changes,
    flags: {
      [NS]: {
        psyEffect: {
          powerName,
          powerId,
          casterActorUuid: String(casterActorUuid || ""),
          targetScope: ev.targetScope || "self",
          testMods: (ev.testMods || []).map(tm => ({ ...tm })),
          rerollRule: ev.rerollRule || "",
          phenomenaMod: Number(ev.phenomenaMod) || 0,
          forceFieldRating: Number(ev.forceFieldRating) || 0,
          fearRating: Number(ev.fearRating) || 0,
          fearAura: Boolean(ev.fearAura),
          extraReactions: Number(ev.extraReactions) || 0,
          grantedTraits: ev.grantedTraits || "",
          specialTags: [...(ev.specialTags || [])],
          weaponBuff: ev.weaponBuff?.enabled
            ? { ...ev.weaponBuff, addProps: (ev.weaponBuff.addProps || []).map(p => ({ ...p })) }
            : null,
          pr: ev.ctx?.pr ?? 0,
          deg: ev.ctx?.deg ?? 0
        }
      }
    }
  };
}
