// module/sheets/ship/constants.mjs — справочники, иконки и хелперы листа корабля.
import { SHIP_PROPERTIES } from "../../constants/ship-properties.mjs";
import { isShipNodeDown } from "../../constants/ship.mjs";

export const NODE_STATUS_LABELS = {
  intact: "невредим",
  unpowered: "обесточен",
  damaged: "повреждён",
  fire: "пожар",
  depressurized: "разгерметиз.",
  destroyed: "уничтожен"
};

export const STASH_TYPE_LABELS = {
  weapon: "Оружие",
  weaponMod: "Мод оружия",
  ammo: "Боеприпасы",
  armor: "Броня",
  armorMod: "Мод брони",
  forcefield: "Силовое поле",
  drug: "Препарат",
  gear: "Снаряжение",
  tool: "Инструмент",
  implant: "Имплант",
  cybernetic: "Кибернетика",
  vehicleGear: "Оборуд. техники",
  smallCraft: "Малое судно"
};

export const CRAFT_STATE = {
  stored: "На борту",
  prepared: "Подготовлена",
  launched: "В вылете",
  returning: "Возврат (топливо!)",
  rearming: "Перевооружение"
};

export const CRAFT_STRENGTH = {
  full: "Полная",
  half: "Полусильная",
  destroyed: "Уничтожена"
};

// Какие типы МЛА чем атакуют (для кнопки «Запуск»).
export const CRAFT_LAUNCH = {
  fighter: "fighter",
  bomber: "bomber",
  torpedoBomber: "bomber",
  assaultBoat: "assault",
  multipurpose: "fighter",
  support: "support",
  aeronautica: "support"
};

// Запас топлива/кислорода (СХ автономных действий до обязательного возврата).
export const CRAFT_FUEL = {
  fighter: 4,
  assaultBoat: 4,
  multipurpose: 4,
  bomber: 6,
  torpedoBomber: 6,
  support: 99,
  aeronautica: 99
};

export const KIND_LABELS = {
  hull: "Корпус",
  drive: "Плазм. двигатель",
  warp: "Варп-двигатель",
  occulum: "Оккулум навигатора",
  astropath: "Астропатический узел",
  gellar: "Поле Геллера",
  voidShield: "Пуст. щиты",
  bridge: "Мостик",
  lifeSustainer: "Жизнеобесп.",
  quarters: "Жилые отсеки",
  augur: "Ауспики",
  weapon: "Орудие",
  hold: "Трюм/Отсек",
  history: "Странность корабля",
  supplemental: "Улучшение",
  other: "Прочее"
};

export const WTYPE_ICONS = {
  macrobattery: "fa-burst",
  lance: "fa-bolt-lightning",
  nova: "fa-sun",
  torpedo: "fa-rocket",
  bay: "fa-plane",
  other: "fa-crosshairs"
};

export const KIND_ICONS = {
  hull: "fa-shuttle-space",
  drive: "fa-fire-flame-simple",
  warp: "fa-hurricane",
  occulum: "fa-eye",
  astropath: "fa-tower-broadcast",
  gellar: "fa-circle-radiation",
  voidShield: "fa-shield-halved",
  bridge: "fa-tower-observation",
  lifeSustainer: "fa-lungs",
  quarters: "fa-bed",
  augur: "fa-satellite-dish",
  weapon: "fa-burst",
  hold: "fa-boxes-stacked",
  history: "fa-book",
  supplemental: "fa-screwdriver-wrench",
  other: "fa-gear"
};

export const ARC_ABBR = { prow: "Н", dorsal: "НП", port: "ЛБ", star: "ПБ", keel: "К" };

export const WTYPE_LABELS = {
  macrobattery: "Макробатарея",
  lance: "Лэнс",
  nova: "Нова-орудие",
  torpedo: "Торпеды",
  bay: "Ангар",
  other: "Прочее"
};

// Мелкие SVG-иконки для чат-карточек (наследуют currentColor текущей темы).
const _s = (b) => `<svg width="14" height="14" viewBox="0 0 16 16" style="vertical-align:-2px;margin-right:2px" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${b}</svg>`;
export const ICO = {
  dice:   _s(`<path d="M8 1.5 L14.5 8 L8 14.5 L1.5 8 Z"/><circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none"/>`),
  hit:    _s(`<circle cx="8" cy="8" r="5.5"/><path d="M8 0.5 V4 M8 12 V15.5 M0.5 8 H4 M12 8 H15.5"/>`),
  crit:   _s(`<path d="M8 1 L9.6 6.2 L15 8 L9.6 9.8 L8 15 L6.4 9.8 L1 8 L6.4 6.2 Z" fill="currentColor" stroke="none"/>`),
  shield: _s(`<path d="M8 1.5 L14 4 V8.5 Q14 12.5 8 14.5 Q2 12.5 2 8.5 V4 Z"/>`),
  dmg:    _s(`<path d="M8 1.5 L14 8 L11 8 L11 14.5 L5 14.5 L5 8 L2 8 Z" fill="currentColor" stroke="none"/>`),
  torp:   _s(`<path d="M1.5 8 H10 M10 5 Q15 5.5 15 8 Q15 10.5 10 11 Z M10 5 L10 11" /><path d="M2 6 L2 10 M4.5 6 L4.5 10"/>`)
};

/** "Свойство (X/Y)" из активных свойств узла — для отображения. */
export function propLabel(p) {
  const d = SHIP_PROPERTIES[p.key];
  if (!d) return "";
  let s = d.label;
  if (d.rating && (p.rating || p.rating === 0)) {
    const r1 = p.additive && Number(p.rating) > 0 ? `+${p.rating}` : p.rating;
    s += ` (${r1}${d.rating2 && (p.rating2 || p.rating2 === 0) ? `/${p.rating2}` : ""})`;
  }
  return s;
}

/** Узел выведен из строя (повреждён, обесточен, пожар или уничтожен; разгерметизация не отключает). */
export function isNodeDown(s) {
  return isShipNodeDown(s);
}
