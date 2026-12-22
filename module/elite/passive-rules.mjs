// Правила, применяемые непосредственно в штатных действиях листа.
const byName = (item, type, names) => item?.type === type && !item.system?.disabled
  && String(item.name).split(/\s*\/\s*/).some(part => names.includes(part.trim().toLowerCase()));
const fire = ["отвергни пламя", "forsake the flame"];
const nectar = ["нектар богов", "nectar of the gods"];

export const refusesEnergy = (actor, profile) =>
  /^(?:energy|e|энергетический)(?:\s|\(|$)/i.test(String(profile?.ammoDmgType || profile?.effDmgType || ""))
    && Array.from(actor?.items || []).some(i => byName(i, "trait", fire));

export const hasNectar = (actor, item) => item?.type === "drug" && item.system?.drugCategory === "narcotic"
  && Array.from(actor?.items || []).some(i => byName(i, "talent", nectar));

// Меняем состояние получателя, включая введение с другого листа.
// Состав и базовые свойства предмета остаются прежними.
export async function switchDependence(actor, drug) {
  const updates = [];
  for (const i of actor.items) {
    if (i.type !== "drug") continue;
    const active = i.id === drug.id;
    const key = "flags.warhammer-dbc.nectarEnabled";
    const patch = {_id:i.id, "system.addiction.isAddicted":active};
    if (active && !i.system.addiction?.hasAddiction) {
      patch[key] = true;
      patch["system.addiction.hasAddiction"] = true;
    } else if (!active && i.flags?.["warhammer-dbc"]?.nectarEnabled) {
      patch[key] = false;
      patch["system.addiction.hasAddiction"] = false;
    }
    if (active !== !!i.system.addiction?.isAddicted || key in patch) updates.push(patch);
  }
  if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
  if (!actor.system.conditions?.addicted) await actor.update({"system.conditions.addicted":true});
}

const notes = new Map([
  ["Мирмидон", "В атаке включите стрельбу в своём ближнем бою. Попадание +0. Для тяжёлого оружия и длинных винтовок цель получает +30 к Избеганию."],
  ["Чёрная Стража", "Пульт Атраментара · назначение Подопечного, перехват и список обидчиков. Урон перенесите вручную."],
  ["Ветеран Первой Роты", "Пульт Атраментара · оплатите дополнительный переброс за 1 Очко Клятвы. Лучший результат выберите сами."],
  ["Клещи", "Пульт Повелителя Когтя · приказ стоит 1. При первой попытке действовать без атаки проведите встречную проверку WS против WS."],
  ["Падальщик (изъян)", "При проверках Обаяния и Командования с братьями отметьте штраф −10."],
  ["Кровь выше Крови (изъян)", "В социальных проверках с рядовыми легионерами и Приёмными Сынами отметьте штраф −10."],
  ["Костёр Недостойных", "Пульт Контекара · 1 Опустошение. Зону пожара радиусом 5 м разместите на сцене вручную."],
  ["Отсроченная Казнь и Кровавая Ладонь", "В проверках Страха +20. Полезность ведётся в пульте Отряда Ужаса."],
  ["Охотник за Головами", "Пульт трофеев · предел голов увеличен на 2. Для головы врага с Бесчестием 30 и выше отметьте его ранг."],
  ["Обряд Восхождения", "При покупке Инквизитора Дознавателем базовая стоимость 2500 опыта. Дознаватель исключён из множителя."],
  ["Импровизированная Руна", "Воспользуйтесь созданием руны. Система учитывает 1 урон в руку и по 1 в Силу, Ловкость и Волю. Восстановление по 1 за 8 часов."],
  ["Прометеев Огонь", "В окне применения психосилы открыты божественная дисциплина и Либрариум. Стоимость руны выше на 50 опыта."],
  ["Извне", "Система автоматически учитывает иммунитет к Страху в его проверках."]
]);

export function passiveTools(actor, item, {edit}) {
  const actions = [];
  const summary = [];
  const info = (tag,text) => summary.push({tag,text});
  if (byName(item,"trait",fire)) info("Авто","Атака оружием с итоговым энергетическим уроном отменяется до броска и расхода ресурсов.");
  if (byName(item,"talent",nectar)) info("Авто","В категории «Наркотики» зависимость переходит на последний принятый препарат. Пост-эффекты снимаются.");
  if (byName(item,"talent",["слушающий","listener","the listener"])) {
    if (edit) actions.push({key:"passive:sense",label:"Психонаука",hint:"Использовать Пси-Чутьё как псайкер."});
  }
  for (const name of String(item?.name || "").split(" / ")) {
    if (notes.has(name) && !item.system?.disabled) info("На листе",notes.get(name));
  }
  return {summary,actions};
}

export async function usePassiveTool(sheet, item, key) {
  if (key !== "passive:sense") return;
  const sys = sheet.actor.system;
  const threshold = sys.skills?.psyniscience?.total ?? sys.characteristics?.per?.total;
  return sheet._rollSkill("Психонаука", Number(threshold) || 0, "per");
}

// Корбук, с. 35. Дальнобойное оружие в собственном ближнем бою.
// Дистанция в упор сама по себе не означает, что стрелок связан противником.
export function myrmidonShot(actor, item) {
  const { weaponClass, itemSize } = item?.system || {};
  if (!["basic","heavy"].includes(weaponClass)) return null;
  if (!Array.from(actor?.items || []).some(i => byName(i,"talent",["мирмидон","myrmidon"]))) return null;
  return { dodge: weaponClass === "heavy" || /^5[xх×]1$/i.test(itemSize || "") ? 30 : 0 };
}
