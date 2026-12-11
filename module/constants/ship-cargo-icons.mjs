// module/constants/ship-cargo-icons.mjs
// Живописные иконки торговых грузов пустотных кораблей (256×256 .webp)
// и безопасный резолвер для уже существующих партий груза в мире Foundry.

export const CARGO_ICON_ROOT = "systems/warhammer-dbc/assets/rogue-trader/cargo/";

export const CARGO_ICONS = Object.freeze({
  crate:   `${CARGO_ICON_ROOT}cargo-crate.webp`,
  ore:     `${CARGO_ICON_ROOT}cargo-ore.webp`,
  supply:  `${CARGO_ICON_ROOT}cargo-supply.webp`,
  weapon:  `${CARGO_ICON_ROOT}cargo-weapon.webp`,
  tech:    `${CARGO_ICON_ROOT}cargo-tech.webp`,
  relic:   `${CARGO_ICON_ROOT}cargo-relic.webp`,
  xeno:    `${CARGO_ICON_ROOT}cargo-xeno.webp`,
  heretic: `${CARGO_ICON_ROOT}cargo-heretic.webp`,
  living:  `${CARGO_ICON_ROOT}cargo-living.webp`,
  scroll:  `${CARGO_ICON_ROOT}cargo-scroll.webp`
});

// Маппинг устаревших / битых стоковых Foundry icons/svg/* -> живописные .webp грузы
const LEGACY_CARGO_SVG_MAP = Object.freeze({
  "icons/svg/stone-pile.svg": CARGO_ICONS.ore,
  "icons/svg/paw.svg":        CARGO_ICONS.living,
  "icons/svg/scroll.svg":     CARGO_ICONS.scroll,
  "icons/svg/skull.svg":      CARGO_ICONS.heretic,
  "icons/svg/eye.svg":        CARGO_ICONS.xeno,
  "icons/svg/angel.svg":      CARGO_ICONS.relic,
  "icons/svg/sun.svg":        CARGO_ICONS.tech,
  "icons/svg/sword.svg":      CARGO_ICONS.weapon,
  "icons/svg/barrel.svg":     CARGO_ICONS.supply
});

const CARGO_TYPE_ICON_MAP = Object.freeze({
  minerals:        CARGO_ICONS.ore,
  rareMinerals:    CARGO_ICONS.ore,
  materials:       CARGO_ICONS.ore,
  rareMaterials:   CARGO_ICONS.ore,
  fuel:            CARGO_ICONS.supply,
  plasma:          CARGO_ICONS.supply,
  provisions:      CARGO_ICONS.supply,
  medicaments:     CARGO_ICONS.supply,
  chemicals:       CARGO_ICONS.supply,
  parts:           CARGO_ICONS.supply,
  weaponry:        CARGO_ICONS.weapon,
  armor:           CARGO_ICONS.weapon,
  ammo:            CARGO_ICONS.weapon,
  explosives:      CARGO_ICONS.weapon,
  voidTrophies:    CARGO_ICONS.weapon,
  archeotech:      CARGO_ICONS.tech,
  machinery:       CARGO_ICONS.tech,
  techComplex:     CARGO_ICONS.tech,
  cybernetics:     CARGO_ICONS.tech,
  holyGifts:       CARGO_ICONS.relic,
  xenoArtefacts:   CARGO_ICONS.xeno,
  hereticTrophies: CARGO_ICONS.heretic,
  livingCargo:     CARGO_ICONS.living,
  xenoFauna:       CARGO_ICONS.living,
  dataCharts:      CARGO_ICONS.scroll
});

const STOCK_CARGO_IMG_RE = /^(?:icons\/svg\/[^/]+\.svg|systems\/warhammer-dbc\/assets\/item-icons\/cargo\.svg)$/i;

/**
 * Возвращает живописную иконку груза:
 * • кастомный арт ГМ/игрока остаётся нетронутым;
 * • пустой путь, битые icons/svg/{stone-pile,paw,scroll}.svg и плоские стоковые
 *   иконки автоматически подменяются подходящим 256×256 .webp по типу и тегам груза.
 */
export function resolveCargoIcon(item) {
  const raw = String(item?.img || "").trim();
  const sys = item?.system || {};

  // Пользовательская картинка (не стоковая SVG) — сохраняем как есть.
  if (raw && !STOCK_CARGO_IMG_RE.test(raw)) return raw;

  // Семантический подбор по типу груза и флагам (приоритетнее generic chest/item-bag).
  const byType = CARGO_TYPE_ICON_MAP[sys.cargoType];
  if (raw && LEGACY_CARGO_SVG_MAP[raw]) return LEGACY_CARGO_SVG_MAP[raw];
  if (sys.heretical) return CARGO_ICONS.heretic;
  if (sys.xenos) return CARGO_ICONS.xeno;
  if (sys.archeotech) return CARGO_ICONS.tech;
  if (byType) return byType;
  return CARGO_ICONS.crate;
}
