// Книга Пустоты, с. 155–158. Общий расчёт для вкладки НАВ и фактического броска.
import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";

export function navigatorTest(system, item, extra = 0, items = []) {
  const power = item.system || {};
  const skill = power.testChar === "psyniscience" ? system.skills?.psyniscience : null;
  const charKey = power.testChar === "psyniscience" ? "per" : power.testChar || "wp";
  const characteristic = Number(system.characteristics?.[charKey]?.total) || 0;
  const value = power.testChar === "psyniscience"
    ? (skill?.total ?? characteristic + (SKILL_RANKS[skill?.rank]?.bonus ?? -20) + (Number(skill?.miscBonus) || 0))
    : characteristic;
  // Бесплатная «Взгляд в бездну» имеет базовый модификатор 0. Старый синк
  // компендиума мог записать это значение поверх личного +10 от Дома.
  const grant = item.flags?.["warhammer-dbc"]?.creationNavigatorGrant;
  const mod = (Number(power.testMod) || Number(grant?.testMod) || 0) + extra + specializedGazeBonus(items, item);
  const abbr = power.testChar === "psyniscience" ? "Psyniscience (P)" : CHARACTERISTICS[charKey]?.abbr || charKey;
  return { charKey, value, mod, abbr, threshold:Number(value) + mod };
}

export function specializedGazeBonus(items, item) {
  const norm = s => String(s || "").trim().toLowerCase().replaceAll("ё", "е");
  const names = [item.name, ...String(item.name || "").split("/")].map(norm).filter(Boolean);
  return Array.from(items).some(talent=>{
    if (talent.type !== "talent" || !/A Gaze that Pierces the Soul|Взгляд, что пронзает душу/iu.test(talent.name)) return false;
    const target = norm(talent.system?.specialization || talent.name.match(/\(([^()]+)\)/u)?.[1]);
    return !!target && names.includes(target);
  }) ? 10 : 0;
}

export function navigatorProximity(actor) {
  const s = actor.system;
  if (!(s.fate?.value > 0) || s.alignment === "loyalist") return null;
  if (!actor.items.some(i=>i.type==="talent" && /Proximity to the Warp|Близость к варпу/iu.test(i.name))) return null;
  return Number(s.characteristics?.int?.bonus) || 0;
}

export function navigatorBlockingPower(items, id) {
  return Array.from(items).find(i => i.type === "navigatorPower" && i.id !== id
    && i.system.isSustained && i.system.sustainable && !i.system.freeSustain);
}

// Поддерживаемая Свободным действием сила не снимает остальные. Обычная
// блокирует следующие применения до снятия поддержания.
export function navigatorSustainUpdates(items, id, on) {
  const powers = Array.from(items).filter(i => i.type === "navigatorPower");
  const target = powers.find(i => i.id === id);
  if (!target || (on && (!target.system.sustainable || navigatorBlockingPower(powers,id)))) return [];
  return !!target.system.isSustained === !!on ? [] : [{_id:id, "system.isSustained":!!on}];
}

export function navigatorFatigue(item, success, degrees) {
  if (!/^(?:The Lidless Stare|Немигающий взор)(?:\s*\/|$)/iu.test(item.name || "")) return 0;
  return !success && degrees >= 2 ? 2 : 1;
}

export function tracksInStars(item) {
  return /^(?:Tracks in the Stars|Следы среди зв[её]зд)(?:\s*\/|$)/iu.test(item.name || "");
}

// С. 153. Сами силы Навигатора Феноменов не вызывают. Этот иммунитет
// нужен при стороннем источнике и при исключительной выдаче дара Psyker.
export function navigatorPhenomenaImmune(actor, perilTriggered) {
  if (perilTriggered) return false;
  return actor.system?.subrace === "navigator" || Array.from(actor.items || []).some(i=>
    i.type === "trait" && /Navigator['’]s Gene?\b|Ген Навигатора/iu.test(i.name)
  );
}
