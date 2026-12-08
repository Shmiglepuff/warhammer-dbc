// module/automation/apps/hotbar/spec-builder.mjs
// Чистый билдер спецификаций хотбар-макросов (только JSON.stringify, без сырой интерполяции строк)
// и синхронный предикат перехвата `hotbarDrop`. 100% тестируемо в Node.js.

import { MODULE_ID, actorItems } from "../../core/utils.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../../constants/skills.mjs";

export const SKILL_FALLBACK_DEF = {
  acrobatics:     { label: "Акробатика",       char: "ag"  },
  athletics:      { label: "Атлетика",         char: "s"   },
  awareness:      { label: "Бдительность",     char: "per" },
  charm:          { label: "Обаяние",          char: "fel" },
  command:        { label: "Командование",     char: "fel" },
  commerce:       { label: "Коммерция",        char: "int" },
  deceive:        { label: "Обман",            char: "fel" },
  dodge:          { label: "Уклонение",        char: "ag"  },
  inquiry:        { label: "Дознание",         char: "fel" },
  interrogate:    { label: "Допрос",           char: "wp"  },
  intimidate:     { label: "Запугивание",      char: "wp"  },
  logic:          { label: "Логика",           char: "int" },
  medicae:        { label: "Медика",           char: "int" },
  parry:          { label: "Парирование",      char: "ws"  },
  psyniscience:   { label: "Психонаука",       char: "per" },
  scrutiny:       { label: "Проницательность", char: "per" },
  security:       { label: "Безопасность",     char: "int" },
  sleightOfHand:  { label: "Ловкость рук",     char: "ag"  },
  stealth:        { label: "Скрытность",       char: "ag"  },
  survival:       { label: "Выживание",        char: "per" },
  techUse:        { label: "Техпользование",   char: "int" },
  commonLore:     { label: "Общие знания",     char: "int" },
  forbiddenLore:  { label: "Запретные знания", char: "int" },
  scholasticLore: { label: "Учёные знания",    char: "int" },
  linguistics:    { label: "Лингвистика",      char: "int" },
  navigation:     { label: "Навигация",        char: "int" },
  operate:        { label: "Управление",       char: "ag"  },
  trade:          { label: "Ремесло",          char: "int" }
};

export const CUSTOM_ACTION_SPECS = {
  "frenzy": {
    name: "Ярость (Frenzy)",
    img: "icons/svg/blood.svg"
  },
  "two-weapon": {
    name: "Бой двумя руками (Two-Weapon)",
    img: "icons/svg/sword.svg"
  },
  "elite-hub": {
    name: "Хаб Элитных Двигателей",
    img: "icons/svg/upgrade.svg"
  },
  "minion-manager": {
    name: "Менеджер Миньонов и Кибермастифов",
    img: "icons/svg/pawprint.svg"
  },
  "fear-aura": {
    name: "Аура Страха (Fear)",
    img: "icons/svg/terror.svg"
  }
};

export const DEFAULT_ITEM_ICONS = {
  weapon: "icons/svg/sword.svg",
  psychicPower: "icons/svg/lightning.svg",
  techPower: "icons/svg/sun.svg",
  drug: "icons/svg/regen.svg",
  armor: "icons/svg/shield.svg",
  forcefield: "icons/svg/aura.svg",
  talent: "icons/svg/aura.svg",
  trait: "icons/svg/upgrade.svg",
  gear: "icons/svg/item-bag.svg"
};

// Foundry v13/v14-совместимое определение Shift (без опоры на устаревший глобальный `event`).
const SHIFT_CHECK_EXPR = '(typeof game !== "undefined" ? game?.keyboard?.isModifierActive?.("Shift") : undefined) ?? globalThis.game?.keyboard?.isModifierActive?.("Shift") ?? (typeof event !== "undefined" && Boolean(event?.shiftKey))';

/**
 * Безопасная сериализация значения в JS-литерал (защита от кавычек, бэктиков, переносов строк и U+2028/U+2029).
 */
function safeJsLiteral(value) {
  return JSON.stringify(value ?? "")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Очистить отображаемое имя макроса от переносов строк и управляющих символов.
 */
function sanitizeMacroName(rawName, fallback = "Макрос WDA") {
  const cleaned = String(rawName ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned || fallback;
}

/**
 * Извлечь полный actorUuid, actorId и itemId из Foundry UUID
 * (`Actor.<aid>.Item.<iid>` или `Scene.<s>.Token.<t>.Actor.<aid>.Item.<iid>`).
 */
export function parseItemUuid(uuid) {
  const s = String(uuid || "").trim();
  if (!s) return { actorUuid: "", actorId: "", itemId: "", isToken: false };
  const m = s.match(/^(.*Actor\.([^.]+))\.Item\.([^.]+)$/);
  if (m) {
    return {
      actorUuid: m[1],
      actorId: m[2],
      itemId: m[3],
      isToken: m[1].includes(".Token.")
    };
  }
  const mItem = s.match(/(?:^|\.)Item\.([^.]+)$/);
  if (mItem) return { actorUuid: "", actorId: "", itemId: mItem[1], isToken: false };
  return { actorUuid: "", actorId: "", itemId: "", isToken: false };
}

function buildWrappedApiCall(methodName, argsJsList, extraPrelude = "") {
  const methodLit = safeJsLiteral(methodName);
  const prelude = extraPrelude ? `${extraPrelude}\n  ` : "";
  return `return (async () => {
  const api = game.warhammerDBC?.automation ?? globalThis.wda;
  if (!api || typeof api[${methodLit}] !== "function") {
    ui.notifications?.warn("Автоматизация Warhammer DBC не готова.");
    return null;
  }
  ${prelude}return api[${methodLit}](${argsJsList.join(", ")});
})();`;
}

/**
 * Проверить синхронно, должен ли наш `hotbarDrop` перехватить этот drop.
 * (Критично для Foundry v13/v14: `hotbarDrop` обязан синхронно вернуть `false` при перехвате.)
 */
export function isHandledHotbarDrop(dropData) {
  if (!dropData || typeof dropData !== "object") return false;
  const type = String(dropData.type || "");
  if (type === "wda-action") {
    const actionKey = String(dropData.action || dropData.actionKey || "").trim();
    return Boolean(CUSTOM_ACTION_SPECS[actionKey]);
  }
  if (type === "wda-skill" || (type === "Skill" && dropData.skillKey)) {
    return Boolean(String(dropData.skillKey || "").trim());
  }
  if (type === "Item") {
    if (dropData.item && typeof dropData.item === "object") return true;
    if (dropData.itemId && dropData.actorId) return true;
    const parsed = parseItemUuid(dropData.uuid);
    // Перехватываем встроенные в актора предметы (Actor.*.Item.*), не трогая чужие мировые/компендиум-ссылки без актора.
    return Boolean(parsed.actorId && parsed.itemId);
  }
  return false;
}

/**
 * Чистый билдер спецификации макроса хотбара (100% тестируемый в Node без Foundry).
 *
 * Поддерживает:
 *  - `Item` (weapon → атака / Shift=быстрая атака; psychicPower/techPower → манифестация; drug → применение; прочее → карточка)
 *  - `wda-action` (`frenzy`, `two-weapon`, `elite-hub`, `minion-manager`, `fear-aura`)
 *  - `wda-skill` / `Skill` (`{ type: "wda-skill", actorId, skillKey, label }`)
 *
 * @returns {{ name: string, type: "script", img: string, command: string, flags: object } | null}
 */
export function buildHotbarMacroSpec(dropData, actor = null) {
  if (!dropData || typeof dropData !== "object") return null;
  const type = String(dropData.type || "");

  // 1) Кастомные действия автоматизации (wda-action)
  if (type === "wda-action") {
    const actionKey = String(dropData.action || dropData.actionKey || "").trim();
    const spec = CUSTOM_ACTION_SPECS[actionKey];
    if (!spec) return null;
    const actorUuid = String(dropData.actorUuid || actor?.uuid || "").trim();
    const actorId = String(dropData.actorId || actor?.id || "").trim();
    const actorRef = actorUuid || actorId;
    const name = sanitizeMacroName(dropData.label || dropData.name || spec.name, spec.name);
    const img = String(dropData.img || spec.img);
    const command = buildWrappedApiCall("executeCustomAction", [
      safeJsLiteral(actionKey),
      safeJsLiteral(actorRef)
    ]);
    return {
      name,
      type: "script",
      img,
      command,
      flags: {
        [MODULE_ID]: {
          macroKind: "wda-action",
          action: actionKey,
          actorUuid,
          actorId
        }
      }
    };
  }

  // 2) Броски навыков (wda-skill / Skill)
  if (type === "wda-skill" || (type === "Skill" && dropData.skillKey)) {
    const skillKey = String(dropData.skillKey || "").trim();
    if (!skillKey) return null;
    const actorUuid = String(dropData.actorUuid || actor?.uuid || "").trim();
    const actorId = String(dropData.actorId || actor?.id || "").trim();
    const actorRef = actorUuid || actorId;
    const colonIdx = skillKey.indexOf(":");
    const baseKey = colonIdx >= 0 ? skillKey.slice(0, colonIdx) : skillKey;
    const fallbackLabel = SKILLS_DEF?.[baseKey]?.label
      || GROUP_SKILLS_DEF?.[baseKey]?.label
      || SKILL_FALLBACK_DEF[baseKey]?.label
      || skillKey;
    const name = sanitizeMacroName(dropData.label || fallbackLabel, fallbackLabel);
    const img = String(dropData.img || "icons/svg/dice-target.svg");
    const command = buildWrappedApiCall("executeSkillMacro", [
      safeJsLiteral(actorRef),
      safeJsLiteral(skillKey)
    ]);
    return {
      name,
      type: "script",
      img,
      command,
      flags: {
        [MODULE_ID]: {
          macroKind: "wda-skill",
          actorUuid,
          actorId,
          skillKey
        }
      }
    };
  }

  // 3) Предметы актора (Item)
  if (type === "Item") {
    const parsed = parseItemUuid(dropData.uuid);
    let item = dropData.item || null;
    const itemId = String(dropData.itemId || item?.id || item?._id || parsed.itemId || "").trim();
    const actorUuid = String(dropData.actorUuid || item?.parent?.uuid || parsed.actorUuid || actor?.uuid || "").trim();
    const actorId = String(dropData.actorId || item?.parent?.id || parsed.actorId || actor?.id || "").trim();
    const actorRef = actorUuid || actorId;

    if (!item && actor && itemId) {
      item = actorItems(actor).find(i => (i?.id || i?._id) === itemId) || null;
    }
    if (!item && !itemId) return null;

    const itemType = String(item?.type || dropData.itemType || "gear").trim();
    const itemName = sanitizeMacroName(item?.name || dropData.name || "Предмет", "Предмет");
    const img = String(item?.img || dropData.img || DEFAULT_ITEM_ICONS[itemType] || "icons/svg/item-bag.svg");

    let command;
    let macroKind;

    if (itemType === "weapon") {
      macroKind = "weapon";
      command = buildWrappedApiCall(
        "executeWeaponMacro",
        [safeJsLiteral(actorRef), safeJsLiteral(itemId), "{ quick }"],
        `const quick = Boolean(${SHIFT_CHECK_EXPR});`
      );
    } else if (itemType === "psychicPower" || itemType === "techPower") {
      macroKind = "power";
      command = buildWrappedApiCall("executePowerMacro", [
        safeJsLiteral(actorRef),
        safeJsLiteral(itemId)
      ]);
    } else if (itemType === "drug") {
      macroKind = "drug";
      command = buildWrappedApiCall("executeDrugMacro", [
        safeJsLiteral(actorRef),
        safeJsLiteral(itemId)
      ]);
    } else {
      macroKind = "item";
      command = buildWrappedApiCall(
        "executeItemMacro",
        [safeJsLiteral(actorRef), safeJsLiteral(itemId), "{ openSheet }"],
        `const openSheet = Boolean(${SHIFT_CHECK_EXPR});`
      );
    }

    return {
      name: itemName,
      type: "script",
      img,
      command,
      flags: {
        [MODULE_ID]: {
          macroKind,
          actorUuid,
          actorId,
          itemId,
          itemType
        }
      }
    };
  }

  return null;
}
