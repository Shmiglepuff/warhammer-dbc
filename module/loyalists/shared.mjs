// module/loyalists/shared.mjs
// Чистые общие константы и шаблонные помощники Книги Трона (без зависимости от module/apps/*).
import { esc } from "../helpers/html.mjs";

export const SYS = "warhammer-dbc";

/** Добродетель → Бог-отражение («Зеркало Добродетели», Книга Трона гл. I/VII). */
export const VIRTUE_MIRROR = Object.freeze({
  valour: "khorne",
  insight: "tzeentch",
  fortitude: "nurgle",
  perfection: "slaanesh",
  faith: "undivided"
});

/** Названия Богов Хаоса на русском. */
export const GOD_RU = Object.freeze({
  khorne: "Кхорн",
  tzeentch: "Тзинч",
  nurgle: "Нургл",
  slaanesh: "Слаанеш",
  undivided: "Хаос Неделимый"
});

/** Обратное отображение «Зеркала Добродетели»: Бог Хаоса → Добродетель. */
export function virtueFromGod(god) {
  return Object.entries(VIRTUE_MIRROR).find(([, g]) => g === god)?.[0] || "faith";
}

/** Сравнение двух ссылок на актора с приоритетом UUID (корректно различает несвязанные токены одного прототипа). */
export function sameActorRef(a, b) {
  if (!a || !b) return false;
  if (a.uuid && b.uuid) return a.uuid === b.uuid;
  return Boolean(a.id && b.id && a.id === b.id);
}

/** Оформленная карточка Книги Трона / Очков Судьбы (зеркало ipCard без инверсии слоя на apps/infamy-points.mjs). */
export function ipCard(meta, title, lines) {
  const sigil = meta?.sigil ? esc(String(meta.sigil)) : "";
  const gc = esc(String(meta?.gc || "#ffd77a"));
  const gc2 = esc(String(meta?.gc2 || "#8a6a1e"));
  const sig = sigil
    ? `<span class="wh-dp-card-sigil" style="-webkit-mask:url('${sigil}') center/contain no-repeat;mask:url('${sigil}') center/contain no-repeat"></span>`
    : "";
  return `<div class="wh-dp-card" style="--gc:${gc};--gc2:${gc2};">
      <div class="wh-dp-card-h">${sig}${title}</div>
      ${(lines || []).map(l => `<div class="wh-dp-card-r">${l}</div>`).join("")}
    </div>`;
}
