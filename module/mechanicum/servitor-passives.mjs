// Точечные правила аугметики и управления. Не загружаем справочники
// экипировки и окна когитатора в расчёт урона или тесты.
import { loadCommandSquads, memberMatchesActor, resolveCmdActor } from "../combat/command/schema.mjs";

const NS = "warhammer-dbc";
const state = actor => actor?.flags?.[NS]?.servitor;

export function hasServitorProgram(actor, id) {
  const sv = state(actor);
  return !!sv && (sv.ids?.includes(id) ||
    (sv.ids?.includes("labor-munitorum-guard") && sv.choices?.guardProgram === id));
}

export function isLobotomizedKataphron(actor) {
  const sv = state(actor);
  return sv?.choices?.kataphronLobotomy === "yes" &&
    (sv.ids?.includes("armed-kataphron-breacher") || sv.ids?.includes("armed-kataphron-destroyer"));
}

function techPriest(actor) {
  return actor?.system?.isTechpriest && !actor.system.conditions?.unconscious &&
    !actor.system.conditions?.dead && !actor.statuses?.has?.("dead");
}

// «Профильный Боец», §947. Сначала учитываем явную цепочку командования.
// У несостоящего в отряде сервитора проверяем связь с хозяином через свиту.
export function servitorWillBonus(actor) {
  const base = state(actor)?.base;
  if (base ? !["armed", "breacher", "destroyer"].includes(base) :
      !actor?.items?.some?.(i => i.type === "trait" && i.name === "Профильный Боец")) return 0;
  let assigned = false;
  for (const squad of loadCommandSquads()) {
    const member = squad.members?.find(m => memberMatchesActor(m, actor));
    if (!member) continue;
    assigned = true;
    if (member.refusesAuthority || squad.commandLost || squad.role === "coordinator") continue;
    const commander = resolveCmdActor({ uuid: squad.commanderUuid, id: squad.commanderId });
    if (techPriest(commander)) return 20;
  }
  if (assigned || !actor.uuid) return 0;
  const linked = globalThis.game?.actors?.some?.(a => {
    if (!techPriest(a)) return false;
    const links = a.flags?.[NS]?.minions ?? a.flags?.["warhammer-dbc-automation"]?.minions;
    return Array.isArray(links) && links.some(m => (m?.uuid || m) === actor.uuid);
  });
  return linked ? 20 : 0;
}

export function servitorTestMods(actor, { skillKey, charKey }) {
  const mods = [];
  if (!skillKey && charKey === "ws" && hasServitorProgram(actor, "mastiff-rvr")) {
    mods.push({ key:"mech-rvr-volt", label:"R-VR · сопротивление Вольту", mod:30, auto:false });
  }
  if (hasServitorProgram(actor, "armed-x") || hasServitorProgram(actor, "armed-jotunn")) {
    mods.push({ key:"mech-ogryn-fine", label:"Класс X · тонкие манипуляции", mod:-20, auto:false });
  }
  return mods;
}

export function servitorSoak(actor, damageType, subtype, absorption) {
  if (!absorption) return 1;
  if (damageType === "energy" && subtype === "fl" && hasServitorProgram(actor, "armed-incendio")) return 2;
  if (hasServitorProgram(actor, "cherub-swarm")) return 5;
  return 1;
}

// §1058. Проверяем свойство Ogrynized, а не Hefty (оно не эквивалентно).
export function servitorAttackPenalty(actor, weapon) {
  if (!hasServitorProgram(actor, "armed-x") && !hasServitorProgram(actor, "armed-jotunn")) return 0;
  const sys = weapon?.system;
  if (!sys || sys.weaponType === "grenade" || sys.weaponClass === "grenade") return 0;
  if (/^(?:Fists|Кулаки Сервитора)(?:$| \/ )/i.test(weapon.name || "")) return 0;
  if (sys.weaponProps?.some?.(p => ["ogryned", "ogrynized"].includes(p.key ?? p))) return 0;
  return -10;
}
