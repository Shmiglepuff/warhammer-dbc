/** Стоимость покупки в XP. Отрицательные и нецелые цены не дают опыт. */
export function xpCost(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

export function readXpCost(input, previous) {
  const cost = xpCost(input.value);
  if (cost === Number(input.value) && !input.validity?.badInput) return cost;
  input.value = String(xpCost(previous));
  ui.notifications.warn("Укажите целую стоимость в XP не меньше нуля.");
  return null;
}
