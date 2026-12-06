// module/nightlords/elites.mjs
// Элитные Архетипы Liber Noctis вынесены отдельно от тяжёлого module/nightlords/library.mjs
// и nightlords-data.mjs, чтобы elite-archetypes.mjs не тянул 140+ КБ лора и флота по Radmin VPN.
import { NL_ELITES_RAW } from "../constants/nightlords-elites.mjs";

export const NL_ELITES = NL_ELITES_RAW.map(e => ({
  name: e.name, god: e.god, race: e.race, group: e.group, req: e.req, become: e.become, lore: e.lore,
  note: e.note, charBonus: e.charBonus, freeTalents: e.freeTalents, freeTraits: e.freeTraits, gear: e.gear,
  traits: e.traits, talents: e.talents, source: e.source
}));
