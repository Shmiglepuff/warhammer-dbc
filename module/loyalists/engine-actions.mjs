// module/loyalists/engine-actions.mjs
// Тонкий фасад автоматизации 15 кнопок двигателей (4 Астропата + Благословлённый).
// Подгружается лениво (dynamic import) из engine.mjs при нажатии кнопки, не нагружая старт системы.
import { actTranscendentVessel, actTranscendentGlimpse, actTranscendentGaze } from "./actions/transcendent.mjs";
import { actChoirConductor, actChoirRelay, actChoirBuffer } from "./actions/choir.mjs";
import { actBattleVoxNet, actBattleTacticalSync, actBattlePsyStatic } from "./actions/battle-astropath.mjs";
import { actShipGellarSong, actShipNavigatorAttune, actShipVoidBearing } from "./actions/ship-astropath.mjs";
import { actBlessedHalo, actBlessedBeatification, actBlessedGrace } from "./actions/blessed.mjs";

export { actorSkillThreshold } from "./actions/shared.mjs";
export { engineActionBadge, resetEngineCombatTrackers } from "./engine-badges.mjs";

const ACTION_HANDLERS = {
  transcendent_vessel:    actTranscendentVessel,
  transcendent_glimpse:   actTranscendentGlimpse,
  transcendent_gaze:      actTranscendentGaze,
  choir_conductor:        actChoirConductor,
  choir_relay:            actChoirRelay,
  choir_buffer:           actChoirBuffer,
  battle_vox_net:         actBattleVoxNet,
  battle_tactical_sync:   actBattleTacticalSync,
  battle_psy_static:      actBattlePsyStatic,
  ship_gellar_song:       actShipGellarSong,
  ship_navigator_attune:  actShipNavigatorAttune,
  ship_void_bearing:      actShipVoidBearing,
  blessed_halo:           actBlessedHalo,
  blessed_beatification:  actBlessedBeatification,
  blessed_grace:          actBlessedGrace
};

/** Выполнить автоматизированную кнопку двигателя (если у spend есть зарегистрированный action). */
export async function executeCustomEngineSpend(actor, engine, spend, opts = {}, helpers = {}) {
  const fn = spend?.action ? ACTION_HANDLERS[spend.action] : null;
  if (!fn) return null;
  return await fn(actor, engine, spend, opts, helpers);
}
