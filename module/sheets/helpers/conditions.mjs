// module/sheets/helpers/conditions.mjs
// Определения состояний персонажа (единый источник — constants/conditions.mjs) и сборка списка активных состояний.

import { CONDITIONS_DEF } from "../../constants/conditions.mjs";

export { CONDITIONS_DEF };

export const CONDITION_HINTS = Object.freeze({
  bleeding:       "Конец Хода: d10 (−1 за Обескровливание); 1–5 → +1 Обескровливание, 0 и ниже → смерть. Остановить: Medicae−10 (жгут +40).",
  haemorrhaging:  "За уровень: −1 к тестам смерти от Кровотечения, −5 к тестам T. Больше 5 (у Астартес 10) — раз в минуту тест W или обморок.",
  stunned:        "Нет Действий и Реакций; все атаки по цели +20. Число — раунды.",
  fatigued:       "−10 ко всем тестам, кроме T и Inf. На пороге T.b + W.b — потеря сознания.",
  poisoned:       "Предел Крит. Провала снижен на 10 для всех тестов, кроме T, Inf и Cor.",
  prone:          "WS и Уклонение −20, Stealth +20, SPD ×½, нет Бега и Натиска. Стрельба по цели −20, рукопашная +20.",
  unconscious:    "Беспомощен: рукопашные атаки и выстрелы в упор — авто-попадание и урон ×2; стрельба +30.",
  blinded:        "Авто-провал BS, −30 к WS и тестам зрения; все атаки по нему для него Незримые.",
  deafened:       "Авто-провал тестов слуха, −30 к устным социальным тестам и Командованию.",
  burning:        "Конец Хода: 1d10 E(Fl) без брони и Усталость. Начало Хода: тест W или паника. Потушить себя: A−20.",
  radiation:      "Лучевая болезнь: 1 урона в T каждые 8 часов; лечение — 20 Успехов Medicae−30 (раз в сутки).",
  hallucinogenic: "Галлюцинации: 1d10 по таблице Hallucinogenic на число раундов.",
  pinned:         "Подавлен: в укрытии — одно ОД и BS −20; вне укрытия — все действия на поиск укрытия. Конец Хода — тест W.",
  crippling:      "Калечение (X): урон X каждый Ход, когда тратит оба ОД на физические действия. Снимается медпомощью.",
  addicted:       "Зависимость: периодические тесты срыва (см. препарат)."
});

/** Собрать массив активных состояний персонажа для отображения в шапке и вкладке Тело. */
export function buildActiveConditions(system) {
  const conds  = system.conditions || {};
  const result = [];

  for (const [key, def] of Object.entries(CONDITIONS_DEF)) {
    if (!conds[key]) continue;
    result.push({
      key,
      label:    def.label,
      icon:     def.icon,
      svg:      def.svg,
      color:    def.color,
      css:      def.css,
      hint:     CONDITION_HINTS[key] || def.label,
      hasLevel: def.hasLevel,
      level:    def.hasLevel && def.levelField ? (conds[def.levelField] ?? 0) : null
    });
  }

  return result;
}
