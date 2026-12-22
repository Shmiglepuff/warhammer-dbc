import { xenosAttack } from "../../elite/xenos-passives.mjs";
import { chaosAttack } from "../../elite/chaos-passives.mjs";
import { loyalAttack } from "../../elite/loyal-passives.mjs";
import { elitePassives } from "../../constants/elite-mechanics.mjs";
import { bloodLevel } from "../../helpers/elite-blood.mjs";

// Работаем с копией профиля после модов, боеприпасов и других свойств.
// Не изменяем документ оружия. Порядок талантов на листе не влияет на итог.
export function applyEliteProperties(actor, item, { isMelee, unarmedAttack, entries, fx, opts = {}, rofMode }) {
  const active = elitePassives(actor.items);
  const sys = item.system;
  const get = key => entries.find(p => p.key === key);
  const grant = key => { if (!get(key)) entries.push({ key }); };
  if (isMelee && active.has("flayer")) {
    const extreme = get("extreme");
    const felling = get("felling");
    if (extreme) extreme.rating = Math.min(8, Math.max(2, (Number(extreme.rating) || 10) - 1));
    else entries.push({ key: "extreme", rating: 8 });
    if (felling) felling.rating = (Number(felling.rating) || 0) + 2;
    else entries.push({ key: "felling", rating: 2 });
    fx.notes.push("Свежеватель · Extreme и Felling");
  }
  if (active.has("yaelindra")) {
    const improved = [];
    for (const key of ["felling", "toxic", "hallucinogenic"]) {
      const prop = get(key);
      if (!prop || !Number.isFinite(Number(prop.rating))) continue;
      prop.rating = Number(prop.rating) + 1;
      improved.push(key);
    }
    if (improved.length) fx.notes.push("Ученик Яэлиндры · +1 " + improved.join(", "));
  }
  if (isMelee && active.has("lava")) {
    grant("flame");
    fx.notes.push("Лавовая Оболочка · Flame");
  }
  if (active.has("bloodyHands")) {
    if (isMelee) {
      const amount = Math.floor(bloodLevel(actor.system) / 3);
      fx.dmg += amount;
      fx.pen += amount;
      if (amount) fx.notes.push("Кровавые Руки · +" + amount + " к урону и пробитию");
    }
    if (unarmedAttack || sys.unarmed || sys.weaponClass === "unarmed" || sys.weaponType === "unarmed") {
      for (const key of ["eldarRazorSharp", "reinforced", "powerField", "sanctified"]) grant(key);
      fx.notes.push("Кровавые Руки · безоружная атака");
    }
  }
  if (!isMelee && active.has("creidann") && /creidann|крейданн|галлюциногенный гранатом[её]т/i.test(item.name)) {
    grant("independent");
    fx.notes.push("Ручной Фокус · Independent");
  }
  const attack = { isMelee, entries, fx, opts, unarmedAttack, rofMode };
  xenosAttack(actor, item, attack);
  loyalAttack(actor, item, attack);
  chaosAttack(actor, item, attack);
  if (!isMelee && active.has("arsenal")) {
    fx.notes.push("Живой Арсенал · без клина и перегрева");
    return true;
  }
  return false;
}
