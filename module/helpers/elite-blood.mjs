// Книга Аэльдари, гл. IV, Принц Кхейна. Минимальный уровень — часть
// черты. Отдельно в базу его не записываем.
export function bloodLevel(system, value = system.conditions?.haemorrhagingLevel) {
  const max = 12 + Math.max(0, Number(system.characteristics?.t?.bonus) || 0);
  return Math.max(1, Math.min(max, Number(value) || 0));
}

export function bloodPenalty(system) {
  return system.bloodyHands ? 0 : -5 * (Number(system.conditions?.haemorrhagingLevel) || 0);
}

export function bloodGain(system, current, amount) {
  if (!system.bloodyHands) return current + amount;
  return bloodLevel(system, bloodLevel(system, current) + 2 * amount);
}

export function bloodTurn(system, roll) {
  const current = bloodLevel(system);
  const after = roll >= 1 && roll <= 8 ? bloodGain(system, current, 1) : current;
  return bloodLevel(system, after - 1);
}
