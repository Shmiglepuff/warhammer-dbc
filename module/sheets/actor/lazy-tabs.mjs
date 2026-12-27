// module/sheets/actor/lazy-tabs.mjs
// Единый манифест зависимостей вкладок листа персонажа.
// Управляет одновременно:
//   • buildGetData (sheet-helpers.mjs) и сборщиками контекста (actor/context-*.mjs);
//   • _bindTabListeners и _hydrateLazyTab (actor-sheet.mjs).
// Исключает рассинхрон между ленивым контекстом и слушателями при достройке вкладки.

export const TAB_MANIFEST = Object.freeze({
  cogitator: Object.freeze({
    context: [],
    listeners: ["cogitator"],
    draggableItems: false
  }),
  stats: Object.freeze({
    context: ["statsSkills", "activeBuffs"],
    listeners: ["conditionsUI", "activeBuffsUI", "general", "advance", "activeBuffs"],
    draggableItems: false
  }),
  combat: Object.freeze({
    // «Бой» использует techMiracles (подвкладка Техночудес), psyker (isEldar) и body.ecg (полоса ран).
    context: ["combatWeapons", "shields", "psyPowers", "psyker", "tech", "bodyEcg", "combatControls"],
    listeners: ["conditionsUI", "general", "advance", "powers", "items", "conditions", "combat"],
    draggableItems: true
  }),
  retinue: Object.freeze({
    // «Свита» объединяет Миньонов и встроенный Командный Пульт.
    context: ["minions"],
    listeners: ["conditionsUI", "minionsUI", "minions", "retinueUI"],
    draggableItems: false
  }),
  effects: Object.freeze({
    context: ["drugs", "bodyEffects", "bodyEcg", "bodyTypes", "bodyVitals", "activeBuffs"],
    listeners: ["conditionsUI", "activeBuffsUI", "surgeon", "general", "advance", "items", "conditions", "activeBuffs"],
    draggableItems: true
  }),
  abilities: Object.freeze({
    context: ["abilitiesTalents", "traits", "paths", "loyalEngine"],
    listeners: ["conditionsUI", "elitePick", "loyalEngine", "general", "advance", "paths", "powers", "items"],
    draggableItems: true
  }),
  gear: Object.freeze({
    // «Снаряжение» содержит кнопки .bc-surgeon-btn для открытия Хирургеона.
    context: ["gear", "shields", "drugs"],
    listeners: ["gearCollapse", "conditionsUI", "surgeon", "general", "advance", "powers", "items"],
    draggableItems: true
  }),
  psy: Object.freeze({
    context: ["psyPowers", "psyker"],
    listeners: ["conditionsUI", "general", "powers", "items"],
    draggableItems: true
  }),
  tech: Object.freeze({
    context: ["tech"],
    listeners: ["conditionsUI", "general", "powers", "items"],
    draggableItems: true
  }),
  cryptek: Object.freeze({
    context: ["cryptek"],
    listeners: ["conditionsUI", "cryptekUI", "items"],
    draggableItems: true
  }),
  nav: Object.freeze({
    context: ["navPowers"],
    listeners: ["navEye", "conditionsUI", "general", "powers", "items"],
    draggableItems: true
  }),
  advance: Object.freeze({
    // «Развитие» показывает psyker.isEldar и таблицу психосил (.item-row: ПКМ-меню и drag).
    context: ["advance", "psyPowers", "psyker"],
    listeners: ["conditionsUI", "general", "advance", "powers", "items"],
    draggableItems: true
  }),
  notes: Object.freeze({
    context: ["aspirations", "paths", "aeldariOrigins", "bodyTypes", "loyalVirtue"],
    listeners: ["conditionsUI", "elitePick", "general", "advance"],
    draggableItems: false
  }),
  relations: Object.freeze({
    context: ["relations"],
    listeners: ["conditionsUI", "relationsUI", "relations"],
    draggableItems: false
  }),
  faith: Object.freeze({
    context: ["faith", "loyalVirtue"],
    listeners: ["conditionsUI", "general", "powers", "items"],
    draggableItems: true
  }),
  haemonculus: Object.freeze({
    context: ["traits", "haemonculus"],
    listeners: ["haemReadOnly", "conditionsUI", "haemEdit"],
    draggableItems: false
  }),
  possession: Object.freeze({
    context: ["possession"],
    listeners: ["conditionsUI", "general", "conditions"],
    draggableItems: false
  }),
  night: Object.freeze({
    context: [],
    listeners: [],
    draggableItems: false
  }),
  necron: Object.freeze({
    context: [],
    listeners: [],
    draggableItems: false
  })
});

/** Интерактивные элементы просмотра, остающиеся активными для наблюдателей. */
export const SAFE_VIEW_SELECTOR = [
  ".panel-title",
  "[data-fold]",
  "[data-disc-f]",
  ".abx-q", ".abx-kind", ".abx-tier", ".abx-autof", ".abx-grp", ".abx-group-h", ".abx-open", ".abx-chat",
  ".advtal-open-btn",
  ".gx-chip", ".gx-search-q", ".gx-eq-toggle",
  ".stx-skill-q", ".stx-trained-toggle",
  ".gear-mods-toggle",
  ".ability-detail-toggle",
  ".gene-toggle-btn", "[data-elite-view]",
  ".paths-toggle-btn",
  ".psy-chat-btn",
  ".tech-chat-btn",
  ".cbx-subtab", ".bcx-subtab", ".rtx-subtab", "[data-rtx-popout-cmd]",
  ".stx-buffs-manage-btn", ".ae-filter-btn", ".ae-edit-btn", ".mech-open-item-btn",
  ".haem-step-head",
  ".mnx-guide-toggle", ".mnx-open-sheet", ".mnx-focus-token", ".mnx-open-window", ".abx-open-minions",
  ".rel-flt", ".rel-card-open", ".rel-open-graph",
  "[data-ce-tab]", "[data-ce-view-all]", "[data-ce-open-hub]",
  "[data-crp-disc]", "[data-crp='open-codex']", "[data-crp='power-chat']"
].join(", ");

/**
 * Вычисляет карту активных/прогретых вкладок для текущего прохода getData.
 * Для не-персонажей (Демон, Демон-Принц, Орда) возвращает `tabNeed = null` (строить всё).
 */
export function resolveTabNeed(sheet, options = {}) {
  const activeTab = sheet._legacyTabs?.primary || "stats";
  const isChar = sheet.actor.type === "character";
  const whTabOn = options?.onlyTab
    ? { [options.onlyTab]: true }
    : Object.fromEntries(["stats", activeTab, ...(sheet._whWarm || [])].map(t => [t, true]));
  return { whTabOn, tabNeed: isChar ? whTabOn : null, isChar };
}

/** Нужен ли контекстный блок `block` для текущего набора вкладок `tabNeed`? */
export function needContextBlock(tabNeed, block) {
  if (!tabNeed) return true;
  for (const [tab, on] of Object.entries(tabNeed)) {
    if (on && TAB_MANIFEST[tab]?.context?.includes(block)) return true;
  }
  return false;
}

/** Нужен ли набор слушателей `binder` для вкладки `onlyTab` (`null` = полный рендер)? */
export function needListener(onlyTab, binder) {
  if (!onlyTab) return true;
  return !!TAB_MANIFEST[onlyTab]?.listeners?.includes(binder);
}

/** Есть ли на вкладке `onlyTab` перетаскиваемые строки `.item-row[data-item-id]`? */
export function tabNeedsDraggableItems(onlyTab) {
  if (!onlyTab) return true;
  return !!TAB_MANIFEST[onlyTab]?.draggableItems;
}
