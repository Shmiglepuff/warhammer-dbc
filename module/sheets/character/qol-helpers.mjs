// module/sheets/character/qol-helpers.mjs
// Чистые Node-безопасные утилиты эргономики листа персонажа:
//  • Карта 6 зон попаданий d100 → каноничные строки damage.mjs
//  • Безопасное ограничение всплывающего меню в границах окна
//  • Форматирование карточки предмета в стиле когитатора для отправки в чат.

import { esc } from "../../helpers/html.mjs";

export const HIT_ZONE_META = Object.freeze({
  head:     { label: "Голова",      range: "01–10", hitLocation: "Голова" },
  rightArm: { label: "Правая рука", range: "11–20", hitLocation: "П. Рука" },
  leftArm:  { label: "Левая рука",  range: "21–30", hitLocation: "Л. Рука" },
  body:     { label: "Корпус",      range: "31–70", hitLocation: "Торс" },
  rightLeg: { label: "Правая нога", range: "71–85", hitLocation: "П. Нога" },
  leftLeg:  { label: "Левая нога",  range: "86–00", hitLocation: "Л. Нога" }
});

export const ITEM_TYPE_RU = Object.freeze({
  weapon: "Оружие", armor: "Броня", forcefield: "Силовое поле", gear: "Снаряжение",
  ammo: "Боеприпасы", drug: "Препарат", tool: "Инструмент", implant: "Имплант",
  cybernetic: "Кибернетика", weaponMod: "Модификация оружия", armorMod: "Система брони",
  rig: "Разгрузка", talent: "Талант", trait: "Черта", psychicPower: "Психосила",
  techPower: "Техночудо", techMiracle: "Техночудо", navigatorPower: "Сила навигатора",
  mutation: "Мутация", mentalDisorder: "Расстройство", disorder: "Расстройство", disease: "Болезнь"
});

/** Безопасно удерживает всплывающее меню в границах окна браузера. */
export function clampMenuPosition(x, y, menuW, menuH, viewW, viewH, pad = 8) {
  const maxX = Math.max(pad, viewW - menuW - pad);
  const maxY = Math.max(pad, viewH - menuH - pad);
  return {
    left: Math.max(pad, Math.min(Number(x) || pad, maxX)),
    top:  Math.max(pad, Math.min(Number(y) || pad, maxY))
  };
}

/** Собирает безопасную карточку предмета в стиле когитатора для отправки в чат. */
export function buildItemChatHtml(item) {
  const sys = item?.system || {};
  const typeLabel = ITEM_TYPE_RU[item?.type] || item?.type || "Предмет";
  const facts = [];
  if (sys.damage) facts.push(`Урон: <b>${esc(sys.damage)}</b>`);
  if (sys.penetration != null && item?.type === "weapon") facts.push(`Пб: <b>${esc(sys.penetration)}</b>`);
  if (sys.range) facts.push(`Дальн.: <b>${esc(sys.range)}</b>`);
  if (sys.rof) {
    facts.push(`СКС: <b>${esc(sys.rof)}</b>`);
  } else if (item?.type === "weapon" && (Number(sys.rof_single) > 0 || Number(sys.rof_semi) > 0 || Number(sys.rof_full) > 0)) {
    const s = Number(sys.rof_single) > 0 ? "S" : "–";
    const m = Number(sys.rof_semi) > 0 ? String(sys.rof_semi) : "–";
    const f = Number(sys.rof_full) > 0 ? String(sys.rof_full) : "–";
    facts.push(`СКС: <b>${esc(`${s}/${m}/${f}`)}</b>`);
  }
  if (item?.type === "armor") {
    if (sys.armor && typeof sys.armor === "object") {
      const a = sys.armor;
      facts.push(`AP: <b>Г${a.head ?? 0}/К${a.body ?? 0}/Р${a.arms ?? 0}/Н${a.legs ?? 0}</b>`);
    } else if ("head" in sys || "body" in sys || "leftArm" in sys || "rightArm" in sys || "leftLeg" in sys || "rightLeg" in sys) {
      const la = sys.leftArm ?? 0, ra = sys.rightArm ?? 0;
      const ll = sys.leftLeg ?? 0, rl = sys.rightLeg ?? 0;
      const armsStr = la === ra ? String(la) : `${la}/${ra}`;
      const legsStr = ll === rl ? String(ll) : `${ll}/${rl}`;
      facts.push(`AP: <b>Г${sys.head ?? 0}/К${sys.body ?? 0}/Р${armsStr}/Н${legsStr}</b>`);
    }
  }
  if (sys.currentRating != null && item?.type === "forcefield") facts.push(`Рейтинг: <b>${esc(sys.currentRating)}</b>`);
  if (sys.weight != null && Number(sys.weight) > 0) facts.push(`Вес: <b>${esc(sys.weight)} кг</b>`);
  const rawDesc = String(sys.benefit || sys.effect || sys.notes || sys.description || "")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const shortDesc = rawDesc.length > 340 ? `${rawDesc.slice(0, 337)}…` : rawDesc;
  const img = item?.img ? `<img src="${esc(item.img)}" alt="" style="width:26px;height:26px;object-fit:cover;border:1px solid var(--rt-rim,#a8843f);flex:none;"/>` : "";
  return `<div class="wh-roll-result wh-item-chat-card">
    <div class="roll-header" style="display:flex;align-items:center;gap:8px;">${img}<div><div>${esc(item?.name || "Предмет")}</div><div style="font-size:0.74em;opacity:.75;font-weight:500;">${esc(typeLabel)}</div></div></div>
    ${facts.length ? `<div class="roll-threshold">${facts.join(" · ")}</div>` : ""}
    ${shortDesc ? `<div class="roll-threshold" style="font-size:0.86em;line-height:1.38;">${esc(shortDesc)}</div>` : ""}
  </div>`;
}
