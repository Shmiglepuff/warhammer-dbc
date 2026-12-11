// module/constants/loyalist-affiliations.mjs
// ════════════════════════════════════════════════════════════════════════
//  «Книга Трона», гл. VIII — чистые данные принадлежностей лоялистов:
//  Обет Ордена Сороритас, полк Астра Милитарум, малый Ордос.
//  Вынесено в слой constants, чтобы seed/ не зависел от loyalists/.
// ════════════════════════════════════════════════════════════════════════
import { SORORITAS_ORDERS, GUARD_REGIMENTS, MINOR_ORDOS } from "./loyalist-throne-data.mjs";

/** Виды принадлежности: какие архетипы их выбирают и откуда список. */
export const AFFILIATIONS = {
  // Книга Трона Revised (стр. 207): Госпитальер и Диалогус не получают Обетов Боевых Орденов!
  order: { label: "Обет Ордена", prefix: "", list: SORORITAS_ORDERS, arch: /сестра битвы|целестин|канонисс|репенти|серафим|имагифер|доминион|ретрибьютор/i },
  regiment: { label: "Полк", prefix: "", list: GUARD_REGIMENTS, arch: /гвардеец|штурмовик|сцион|комиссар|ветеран гвардии/i },
  ordo: { label: "Малый Ордос", prefix: "", list: MINOR_ORDOS, arch: /аколит|инквизитор|дознавател/i }
};

/** Вид принадлежности для архетипа (или null). */
export function affilKindFor(archName = "") {
  return Object.entries(AFFILIATIONS).find(([, a]) => a.arch.test(archName))?.[0] || null;
}

export function affilEntry(kind, name) {
  return AFFILIATIONS[kind]?.list.find(x => x.name === name) || null;
}

export const affilTitle = (kind, e) => `${AFFILIATIONS[kind].label}: ${AFFILIATIONS[kind].prefix ? `${AFFILIATIONS[kind].prefix} ` : ""}${e.name}`;

/** Текст черты принадлежности. */
export function affilBenefit(kind, e) {
  const parts = [`<b>${e.feature}.</b> ${e.text}`];
  if (e.friendly) parts.push(`Дружественны: ${e.friendly}.`);
  if (e.modsText) parts.push(`Характеристики: ${e.modsText} (при создании).`);
  if (e.gear) parts.push(`Снаряжение: ${e.gear}.`);
  return parts.join(" ");
}
