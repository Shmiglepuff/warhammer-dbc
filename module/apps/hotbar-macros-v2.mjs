// module/apps/hotbar-macros-v2.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  DRAG-AND-DROP HOTBAR MACROS 2.0 (Warhammer DBC · Foundry v14 · L4 apps/).
//  • Каталог из 13 быстрых инструментов Реликвария (`HOTBAR_QUICK_TOOLS`);
//  • Чистые Node-тестируемые билдеры макросов для инструментов, предметов
//    (оружие, психосилы, техночудеса, способности, препараты, корабельные орудия)
//    и способностей Отрядного режима (Squad Mode);
//  • Идемпотентный `hotbarDrop`-хук, дополняющий `automation/apps/hotbar/hooks.mjs`
//    без дублирования макросов.
// ═════════════════════════════════════════════════════════════════════════════

import { getSquadAbility } from "../constants/squad-mode.mjs";
import { esc } from "../helpers/html.mjs";
import { HUD_ICON_DIR, resolveSheetItemIcon } from "../helpers/hud-icons.mjs";
import { GROUP_SAVE_PRESETS } from "./group-saves.mjs";
import { activateSquadAbility } from "./squad-cohesion.mjs";

const NS = "warhammer-dbc";
const UNSAFE_URL_RE = /^(?:javascript|vbscript|data:text\/html)/i;
const STOCK_SVG_RE = /^icons\/svg\//i;
const V2_DROP_ITEM_TYPES = Object.freeze(new Set(["psychicPower", "techPower", "drug", "component"]));

const _hudIcon = (rel) => `${HUD_ICON_DIR}/${rel}`;
const _tool = (key, name, apiMethod, img, description, { passActor = false, defaultArgs = null, gmOnly = false } = {}) =>
  Object.freeze({ key, name, apiMethod, img: _hudIcon(img), description, passActor, defaultArgs, gmOnly });

const SMART_BLAST_SPEC = Object.freeze({
  kind: "blast", shapeType: "circle", radiusMeters: 4, blastRating: 4,
  label: "Взрыв (4 м)", color: "#ff6b2b", allowDodge: true
});
const SMART_SPRAY_SPEC = Object.freeze({
  kind: "spray", shapeType: "cone", lengthMeters: 30, radiusMeters: 30, angleDeg: 30,
  label: "Конус 30° (30 м)", color: "#ff9d3b", allowDodge: true
});

/** Канонический каталог из 13 быстрых инструментов Реликвария для хотбара. */
export const HOTBAR_QUICK_TOOLS = Object.freeze({
  squad_cohesion:   _tool("squad_cohesion",   "Отряд и Когезия",                "openSquadCohesion",      "talent/tal-command.webp",    "Открыть панель Отрядного режима, Когезии и приказов."),
  group_saves:      _tool("group_saves",      "Групповые спасброски",           "openGroupSaveDialog",    "talent/tal-defense.webp",    "Групповой спасбросок ГМа для выбранных токенов.", { gmOnly: true }),
  gm_swarm:         _tool("gm_swarm",         "Залп отряда ГМа",                "openGmSwarmDialog",      "talent/tal-ranged.webp",     "Массовый залп, пакетный урон и вариация токенов ГМа.", { gmOnly: true }),
  party_auspex:     _tool("party_auspex",     "Ауспекс Партии и тайные броски", "openPartyAuspex",        "gear/gear-auspex.webp",      "Сводка партии и тайные броски ГМа в один клик.", { gmOnly: true }),
  warp_voyage:      _tool("warp_voyage",      "Варп-переход",                   "openWarpVoyage",         "ship/ship-warp-drive.webp",  "Симулятор Варп-перехода, навигации и событий Имматериума."),
  loot_stash:       _tool("loot_stash",       "Сундук трофеев",                 "openLootAcquisition",    "gear/gear-trade.webp",       "Сундук трофеев партии и кузница тестов Приобретения."),
  npc_forge:        _tool("npc_forge",        "Кузница NPC",                    "openNpcForge",           "gear/gear-rosette.webp",     "15-секундный генератор готовых противников.", { gmOnly: true }),
  combat_telemetry: _tool("combat_telemetry", "Разбор сражения",                "openCombatTelemetry",    "gear/gear-dataslate.webp",   "Аналитика сражения, урон по участникам и экспорт."),
  body_paperdoll:   _tool("body_paperdoll",   "Схема тела выбранного токена",   "openBodyPaperdoll",      "mod-armor.webp",             "Интерактивная схема зон брони, травм и имплантов.", { passActor: true }),
  xp_advisor:       _tool("xp_advisor",       "Советник XP",                    "openXpAdvisor",          "talent/tal-lore.webp",       "Подбор доступных улучшений характеристик и талантов.", { passActor: true }),
  smart_blast:      _tool("smart_blast",      "Умный шаблон Взрыв 4 м",         "placeSmartTemplate",     "nat-grenade.webp",           "Тактический шаблон Взрыва 4 м с автоподбором целей.", { defaultArgs: SMART_BLAST_SPEC }),
  smart_spray:      _tool("smart_spray",      "Умный шаблон Конус 30 м",        "placeSmartTemplate",     "vehicle/veh-wpn-flamer.webp","Конусный шаблон распыления/огнемёта 30° × 30 м.", { defaultArgs: SMART_SPRAY_SPEC }),
  void_grid_toggle: _tool("void_grid_toggle", "Вкл/Выкл сетку корабля",         "toggleVoidTacticalGrid", "ship/ship-augur.webp",       "Переключить тактическую сетку дуг и манёвров корабля.")
});

function _safeJsLiteral(value) {
  return JSON.stringify(value ?? null).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

function _cleanName(raw, fallback = "Макрос Warhammer DBC") {
  const s = String(raw ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
  return (s || fallback).slice(0, 96);
}

function _safeImg(raw, fallback) {
  const s = String(raw ?? "").trim();
  return (!s || UNSAFE_URL_RE.test(s) || STOCK_SVG_RE.test(s)) ? fallback : s;
}

function _resolveCrispItemIcon(item) {
  const raw = String(item?.img ?? "").trim();
  if (raw && !UNSAFE_URL_RE.test(raw) && !STOCK_SVG_RE.test(raw)) return raw;
  try {
    const resolved = resolveSheetItemIcon(item);
    if (resolved && !UNSAFE_URL_RE.test(resolved)) return resolved;
  } catch { /* fallback below */ }
  const fb = {
    weapon: _hudIcon("wpn-rifle.webp"),
    psychicPower: _hudIcon("psy/psy-telekinesis.webp"),
    techPower: _hudIcon("tech/tech-cybertheurgy.webp"),
    ability: _hudIcon("talent/tal-command.webp"),
    drug: _hudIcon("drug/drug-stimm.webp"),
    component: item?.system?.kind === "weapon" ? _hudIcon("ship/ship-macrobattery.webp") : _hudIcon("ship/ship-aux.webp")
  };
  return fb[String(item?.type || "").trim()] || _hudIcon("mod-skills.webp");
}

function _parseActorFromItemUuid(uuid) {
  const s = String(uuid || "").trim();
  const m = s.match(/^(.*Actor\.([^.]+))\.Item\.([^.]+)$/);
  if (m) return { actorUuid: m[1], actorId: m[2], itemId: m[3] };
  const m2 = s.match(/(?:^|\.)Item\.([^.]+)$/);
  return { actorUuid: "", actorId: "", itemId: m2 ? m2[1] : "" };
}

/** Чистый конструктор данных Script-макроса для быстрого инструмента Реликвария. */
export function buildQuickToolMacroData(toolKey, { customName = "", args = null } = {}) {
  const key = String(toolKey || "").trim();
  const def = HOTBAR_QUICK_TOOLS[key];
  if (!def) return null;

  const name = _cleanName(customName || def.name, def.name);
  const methodLit = _safeJsLiteral(def.apiMethod);
  const warnLit = _safeJsLiteral(`Инструмент «${name}» недоступен в текущей версии системы.`);

  let callLine;
  if (def.passActor) {
    const extraLit = args !== null && args !== undefined ? `, ${_safeJsLiteral(args)}` : "";
    callLine = `const actor = canvas?.tokens?.controlled?.[0]?.actor ?? game.user?.character ?? null;\n  return api[${methodLit}](actor${extraLit});`;
  } else if (def.defaultArgs && args && typeof args === "object" && !Array.isArray(args)) {
    callLine = `return api[${methodLit}](${_safeJsLiteral({ ...def.defaultArgs, ...args })});`;
  } else if (args !== null && args !== undefined) {
    callLine = `return api[${methodLit}](${_safeJsLiteral(args)});`;
  } else if (def.defaultArgs !== null) {
    callLine = `return api[${methodLit}](${_safeJsLiteral(def.defaultArgs)});`;
  } else {
    callLine = `return api[${methodLit}]();`;
  }

  const command = `return (async () => {\n  const api = game.warhammerDBC;\n  if (!api || typeof api[${methodLit}] !== "function") {\n    ui.notifications?.warn(${warnLit});\n    return null;\n  }\n  ${callLine}\n})();`;

  return {
    name,
    type: "script",
    img: _safeImg(def.img, _hudIcon("mod-skills.webp")),
    command,
    flags: { [NS]: { quickTool: key, v2Macro: true } }
  };
}

/** Чистый конструктор Script-макроса для предмета (weapon, psychicPower, techPower, ability, drug, component). */
export function buildItemHotbarMacroData(item) {
  if (!item || typeof item !== "object") return null;
  const itemType = String(item.type || "").trim();
  const uuid = String(item.uuid || "").trim();
  const parsed = _parseActorFromItemUuid(uuid);
  const itemId = String(item.id || item._id || parsed.itemId || "").trim();
  if (!uuid && !itemId) return null;

  const actorUuid = String(item.parent?.uuid || item.actor?.uuid || parsed.actorUuid || "").trim();
  const actorId = String(item.parent?.id || item.actor?.id || parsed.actorId || "").trim();
  const isShipWeapon = itemType === "component" && item.system?.kind === "weapon" && item.system?.weapon?.wType !== "bay";
  const name = _cleanName(`${isShipWeapon ? "Залп: " : ""}${item.name || "Предмет"}`, "Предмет");
  const img = _resolveCrispItemIcon(item);

  const payloadLit = _safeJsLiteral({ uuid, itemId, actorUuid, actorId, itemType, itemName: String(item.name || "").trim() });
  const command = `return (async () => {
  const payload = ${payloadLit};
  if (typeof game.warhammerDBC?.runHotbarItemMacroV2 === "function") return game.warhammerDBC.runHotbarItemMacroV2(payload);
  const doc = payload.uuid && typeof fromUuid === "function" ? await fromUuid(payload.uuid) : null;
  const actor = canvas?.tokens?.controlled?.[0]?.actor ?? doc?.parent ?? game.actors?.get?.(payload.actorId) ?? game.user?.character ?? null;
  const item = (actor && payload.itemId ? actor.items?.get?.(payload.itemId) : null) ?? doc;
  if (!item) { ui.notifications?.warn("Предмет макроса не найден."); return null; }
  if (item.type === "component" && item.system?.kind === "weapon" && typeof actor?.sheet?._aimAndFire === "function") return actor.sheet._aimAndFire(item);
  if (item.type === "weapon" && typeof actor?.sheet?._showAttackDialog === "function") return actor.sheet._showAttackDialog(item);
  if (item.type === "psychicPower" && typeof actor?.sheet?._showManifestDialog === "function") return actor.sheet._showManifestDialog(item);
  if (item.type === "techPower" && typeof actor?.sheet?._activateTechMiracle === "function") return actor.sheet._activateTechMiracle(item);
  if (item.type === "drug" && typeof actor?.sheet?._applyDrug === "function") return actor.sheet._applyDrug(item);
  return item.sheet?.render?.(true) ?? null;
})();`;

  return {
    name,
    type: "script",
    img,
    command,
    flags: { [NS]: { v2Macro: true, itemMacro: true, itemType, itemId, itemUuid: uuid, actorUuid, actorId } }
  };
}

/** Чистый конструктор 1-кликового Script-макроса для способности Отрядного режима (Squad Mode). */
export function buildSquadAbilityMacroData(abilityId, abilityName = "") {
  const id = String(abilityId || "").trim();
  if (!id) return null;
  const def = getSquadAbility(id);
  const name = _cleanName(abilityName || def?.name || `Отряд: ${id}`, `Отряд: ${id}`);
  const idLit = _safeJsLiteral(id);
  const img = _safeImg(def?.img, _hudIcon("talent/tal-command.webp"));
  const command = `return (async () => {
  const api = game.warhammerDBC;
  const actor = canvas?.tokens?.controlled?.[0]?.actor ?? game.user?.character ?? null;
  if (typeof api?.activateSquadAbility === "function") return api.activateSquadAbility(${idLit}, { actor });
  if (typeof api?.runSquadAbilityMacroV2 === "function") return api.runSquadAbilityMacroV2(${idLit});
  ui.notifications?.warn("Модуль Отрядного режима и Когезии не готов.");
  return null;
})();`;
  return { name, type: "script", img, command, flags: { [NS]: { v2Macro: true, squadAbilityId: id } } };
}

/** Конструктор Script-макроса для пресета Группового спасброска (`WarhammerGroupSavePreset`). */
export function buildGroupSavePresetMacroData(presetKey, customName = "") {
  const key = String(presetKey || "").trim();
  const preset = GROUP_SAVE_PRESETS[key];
  if (!preset) return null;
  const spec = buildQuickToolMacroData("group_saves", {
    customName: customName || `Спасбросок: ${preset.label}`,
    args: { presetKey: key }
  });
  if (spec) spec.flags[NS].groupSavePreset = key;
  return spec;
}

// ═════════════════════════════════════════════════════════════════════════════
//  RUNTIME-ИСПОЛНИТЕЛИ, СОЗДАНИЕ МАКРОСОВ И ХУК `hotbarDrop`
// ═════════════════════════════════════════════════════════════════════════════

async function _resolveTargetActorAndItem(p = {}) {
  let doc = null;
  if (p.uuid && typeof globalThis.fromUuid === "function") {
    try { doc = await globalThis.fromUuid(p.uuid); } catch { /* ignore */ }
  }
  const findOn = (a) => {
    if (!a) return null;
    if (p.itemId && typeof a.items?.get === "function") {
      const hit = a.items.get(p.itemId);
      if (hit) return hit;
    }
    const list = Array.isArray(a.items) ? a.items : (a.items?.contents || []);
    return (p.itemId && list.find(i => (i?.id || i?._id) === p.itemId))
      || (p.itemName && list.find(i => i?.type === p.itemType && i?.name === p.itemName))
      || null;
  };
  const controlled = globalThis.canvas?.tokens?.controlled?.[0]?.actor || null;
  const canUseControlled = controlled && (!globalThis.game?.user || globalThis.game.user.isGM || controlled.isOwner !== false);
  if (canUseControlled) {
    const owned = findOn(controlled);
    if (owned) return { actor: controlled, item: owned };
  }
  if (doc?.parent) return { actor: doc.parent, item: doc };
  let fallback = null;
  if (p.actorUuid && typeof globalThis.fromUuid === "function") {
    try { fallback = await globalThis.fromUuid(p.actorUuid); } catch { /* ignore */ }
  }
  if (!fallback && p.actorId) fallback = globalThis.game?.actors?.get?.(p.actorId) || null;
  if (!fallback) fallback = (canUseControlled ? controlled : null) || globalThis.game?.user?.character || null;
  const item = findOn(fallback) || doc;
  return { actor: item?.parent || fallback, item };
}

/** Исполнитель макроса предмета 2.0 (оружие, психосила, техночудо, препарат, способность, узел корабля). */
export async function runHotbarItemMacroV2(payload) {
  const { actor, item } = await _resolveTargetActorAndItem(payload);
  if (!item) {
    globalThis.ui?.notifications?.warn?.("Предмет макроса не найден у выбранного токена или владельца.");
    return { ok: false, reason: "no-item" };
  }
  const auto = globalThis.game?.warhammerDBC?.automation;
  const shiftHeld = Boolean(globalThis.game?.keyboard?.isModifierActive?.("Shift"));
  const actorRef = actor?.uuid || actor?.id || "";
  const itemId = item.id || item._id || "";

  if (item.type === "component") {
    if (item.system?.kind === "weapon" && item.system?.weapon?.wType !== "bay" && typeof actor?.sheet?._aimAndFire === "function") {
      await actor.sheet._aimAndFire(item);
      return { ok: true, mode: "ship-weapon", actor, item };
    }
    if (!shiftHeld && typeof globalThis.ChatMessage?.create === "function") {
      await globalThis.ChatMessage.create({
        speaker: actor ? globalThis.ChatMessage.getSpeaker?.({ actor }) : undefined,
        content: `<div class="wh-chat-card"><strong>${esc(item.name)}</strong><div>${esc(String(item.system?.description || item.system?.aspects || "Корабельный компонент."))}</div></div>`
      });
      return { ok: true, mode: "component-card", actor, item };
    }
    item.sheet?.render?.(true);
    return { ok: true, mode: "sheet", actor, item };
  }

  if (item.type === "weapon" && typeof auto?.executeWeaponMacro === "function" && actorRef && itemId) {
    return auto.executeWeaponMacro(actorRef, itemId, { quick: shiftHeld });
  }
  if ((item.type === "psychicPower" || item.type === "techPower") && typeof auto?.executePowerMacro === "function" && actorRef && itemId) {
    return auto.executePowerMacro(actorRef, itemId);
  }
  if (item.type === "drug" && typeof auto?.executeDrugMacro === "function" && actorRef && itemId) {
    return auto.executeDrugMacro(actorRef, itemId);
  }
  if (item.type === "ability" && typeof auto?.executeItemMacro === "function" && actorRef && itemId) {
    return auto.executeItemMacro(actorRef, itemId, { openSheet: shiftHeld });
  }

  const sheetMap = {
    weapon: "_showAttackDialog",
    psychicPower: "_showManifestDialog",
    techPower: "_activateTechMiracle",
    drug: "_applyDrug"
  };
  const fnName = sheetMap[item.type];
  if (fnName && typeof actor?.sheet?.[fnName] === "function") {
    await actor.sheet[fnName](item);
    return { ok: true, mode: `sheet-${item.type}`, actor, item };
  }
  item.sheet?.render?.(true);
  return { ok: true, mode: "sheet-fallback", actor, item };
}

/** Исполнитель 1-кликового макроса способности Отрядного режима. */
export async function runSquadAbilityMacroV2(abilityId) {
  const actor = globalThis.canvas?.tokens?.controlled?.[0]?.actor ?? globalThis.game?.user?.character ?? null;
  return activateSquadAbility(String(abilityId || "").trim(), { actor });
}

function _findFirstFreeHotbarSlot(user = globalThis.game?.user) {
  const hotbar = user?.hotbar && typeof user.hotbar === "object" ? user.hotbar : {};
  for (let s = 1; s <= 50; s++) if (!hotbar[s] && !hotbar[String(s)]) return s;
  return 1;
}

function _findExistingMacro(spec) {
  const macros = globalThis.game?.macros;
  if (!macros) return null;
  const list = Array.isArray(macros) ? macros : (Array.isArray(macros.contents) ? macros.contents : [...(macros.values?.() ?? [])]);
  const isGm = Boolean(globalThis.game?.user?.isGM);
  return list.find(m => m && m.name === spec.name && m.command === spec.command && (m.isOwner !== false || isGm)) || null;
}

async function _createOrReuseAndAssign(spec, { slot = null, assignHotbar = true, notify = true } = {}) {
  if (!spec) return null;
  const existing = _findExistingMacro(spec);
  if (!existing && globalThis.game?.user?.can?.("MACRO_SCRIPT") === false) {
    globalThis.ui?.notifications?.warn?.("Недостаточно прав для создания Script-макросов.");
    return null;
  }
  const macro = existing || await globalThis.Macro?.create?.(spec);
  if (!macro) return null;
  let assignedSlot = null;
  if (assignHotbar && typeof globalThis.game?.user?.assignHotbarMacro === "function") {
    const req = Math.trunc(Number(slot));
    assignedSlot = (Number.isInteger(req) && req >= 1 && req <= 50) ? req : _findFirstFreeHotbarSlot(globalThis.game.user);
    await globalThis.game.user.assignHotbarMacro(macro, assignedSlot);
  }
  if (notify) {
    globalThis.ui?.notifications?.info?.(`Макрос «${spec.name}» добавлен на панель${assignedSlot ? ` (слот ${assignedSlot})` : ""}.`);
  }
  return macro;
}

/** Создать (или найти существующий) макрос быстрого инструмента и назначить на хотбар. */
export async function createWarhammerQuickMacro(toolKey, { slot = null, assignHotbar = true, args = null, customName = "" } = {}) {
  const spec = buildQuickToolMacroData(toolKey, { customName, args });
  if (!spec) {
    globalThis.ui?.notifications?.warn?.(`Неизвестный быстрый инструмент хотбара: ${String(toolKey || "")}`);
    return null;
  }
  return _createOrReuseAndAssign(spec, { slot, assignHotbar, notify: true });
}

async function _handleItemDropV2Async(data, slot) {
  let item = data.item || null;
  if (!item && data.uuid && typeof globalThis.fromUuid === "function") {
    try { item = await globalThis.fromUuid(data.uuid); } catch { /* ignore */ }
  }
  if (!item && (data.itemId || data.uuid)) {
    item = { id: data.itemId || "", uuid: data.uuid || "", name: data.name || "Предмет", type: data.itemType || "", img: data.img || "", system: data.system || {} };
  }
  const spec = buildItemHotbarMacroData(item);
  return spec ? _createOrReuseAndAssign(spec, { slot, assignHotbar: true, notify: true }) : null;
}

/**
 * Обработчик `hotbarDrop` для Hotbar Macros 2.0.
 * Перехватывает `WarhammerQuickTool`, `WarhammerSquadAbility`, `WarhammerGroupSavePreset`
 * и расширенные `Item` (`psychicPower`, `techPower`, `drug`, `component`), синхронно
 * возвращая `false` во избежание дублирования макроса.
 */
export function handleHotbarDropV2(_bar, data, slot) {
  if (!data || typeof data !== "object") return;
  const type = String(data.type || "").trim();

  if (type === "WarhammerQuickTool") {
    const toolKey = String(data.toolKey || data.key || data.tool || "").trim();
    if (!HOTBAR_QUICK_TOOLS[toolKey]) return;
    void createWarhammerQuickMacro(toolKey, {
      slot, assignHotbar: true, args: data.args ?? null, customName: String(data.customName || data.label || data.name || "")
    }).catch(err => console.error(`${NS} | hotbarDrop V2 quickTool:`, err));
    return false;
  }
  if (type === "WarhammerSquadAbility") {
    const spec = buildSquadAbilityMacroData(String(data.abilityId || data.id || "").trim(), String(data.abilityName || data.name || data.label || ""));
    if (!spec) return;
    void _createOrReuseAndAssign(spec, { slot, assignHotbar: true, notify: true }).catch(err => console.error(`${NS} | hotbarDrop V2 squadAbility:`, err));
    return false;
  }
  if (type === "WarhammerGroupSavePreset") {
    const spec = buildGroupSavePresetMacroData(String(data.presetKey || data.preset || data.key || "").trim(), String(data.label || data.name || ""));
    if (!spec) return;
    void _createOrReuseAndAssign(spec, { slot, assignHotbar: true, notify: true }).catch(err => console.error(`${NS} | hotbarDrop V2 groupSavePreset:`, err));
    return false;
  }
  if (type === "Item") {
    let itemType = String(data.item?.type || data.itemType || "").trim();
    if (!itemType && data.uuid && typeof globalThis.fromUuidSync === "function") {
      try { itemType = String(globalThis.fromUuidSync(data.uuid)?.type || "").trim(); } catch { /* ignore */ }
    }
    if (!V2_DROP_ITEM_TYPES.has(itemType)) return;
    void _handleItemDropV2Async(data, slot).catch(err => console.error(`${NS} | hotbarDrop V2 item:`, err));
    return false;
  }
}

let _hotbarV2Registered = false;

/** Идемпотентная регистрация Hotbar Macros 2.0 и привязка helper-API к `game.warhammerDBC`. */
export function initHotbarMacrosV2() {
  const g = globalThis.game;
  if (g) {
    g.warhammerDBC ??= {};
    Object.assign(g.warhammerDBC, { HOTBAR_QUICK_TOOLS, createWarhammerQuickMacro, runHotbarItemMacroV2, runSquadAbilityMacroV2 });
    if (typeof g.warhammerDBC.activateSquadAbility !== "function") g.warhammerDBC.activateSquadAbility = activateSquadAbility;
  }
  if (_hotbarV2Registered || typeof globalThis.Hooks?.on !== "function") return false;
  _hotbarV2Registered = true;
  globalThis.Hooks.on("hotbarDrop", handleHotbarDropV2);
  return true;
}

/** Сброс флага регистрации для изолированных unit-тестов. */
export function _resetHotbarMacrosV2Guard() { _hotbarV2Registered = false; }
