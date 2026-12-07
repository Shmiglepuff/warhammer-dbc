// module/automation/apps/hotbar-macros.mjs
// Полная поддержка Hotbar Drag-and-Drop (`hotbarDrop`), безопасная генерация макросов
// (только JSON.stringify, без сырой интерполяции строк) и runtime-исполнители для Foundry v13/v14.

import {
  MODULE_ID,
  esc,
  clamp,
  formatSigned,
  getSetting,
  actorItems,
  evaluateDice,
  postChatCard
} from "../core/utils.mjs";
import { _toggleShield } from "../../combat/shield.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { openEliteEngineHub } from "./elite-engine-hub.mjs";
import { openMinionManager } from "./minion-manager.mjs";

let _autoCombatPromise = null;
async function loadAutoCombat() {
  if (!_autoCombatPromise) {
    // Ленивый импорт: combat/auto-combat.mjs -> damage.mjs обращается к globalThis.foundry на верхнем уровне,
    // что упало бы при импорте hotbar-macros.mjs в изолированных Node-тестах без Foundry.
    _autoCombatPromise = import("../../combat/auto-combat.mjs").catch(() => null);
  }
  return _autoCombatPromise;
}

const SKILL_FALLBACK_DEF = {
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

const RANK_BONUS = {
  untrained: -20,
  knows: 0,
  trained: 10,
  veteran: 20,
  expert: 30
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

const DEFAULT_ITEM_ICONS = {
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
    const baseKey = skillKey.split(":")[0];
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
        'const quick = Boolean(typeof event !== "undefined" && event?.shiftKey);'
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
        'const openSheet = Boolean(typeof event !== "undefined" && event?.shiftKey);'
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

// ── Runtime-исполнители макросов ────────────────────────────────────────────

/**
 * Разрешить актора для макроса по полному UUID (включая несвязанные синтетические токены
 * `Scene.<s>.Token.<t>.Actor.<aid>`) либо по обычному actorId (обратная совместимость).
 */
export async function resolveActorForMacro(actorRef) {
  const cleanRef = String(actorRef || "").trim();
  const g = globalThis.game;
  if (cleanRef) {
    if (cleanRef.includes(".")) {
      if (typeof globalThis.fromUuidSync === "function") {
        try {
          const syncDoc = globalThis.fromUuidSync(cleanRef);
          if (syncDoc) return syncDoc.actor ?? syncDoc;
        } catch {
          // Фоллбэк к async fromUuid
        }
      }
      if (typeof globalThis.fromUuid === "function") {
        try {
          const asyncDoc = await globalThis.fromUuid(cleanRef);
          if (asyncDoc) return asyncDoc.actor ?? asyncDoc;
        } catch {
          // Игнорируем ошибку разрешения UUID
        }
      }
      const placeables = globalThis.canvas?.tokens?.placeables || [];
      for (const tok of placeables) {
        if (tok?.actor?.uuid === cleanRef || tok?.document?.uuid === cleanRef || tok?.document?.actor?.uuid === cleanRef) {
          return tok.actor ?? tok.document?.actor ?? null;
        }
      }
      // Для несвязанного токена НЕ подменяем актором-прототипом мира!
      if (cleanRef.includes(".Token.")) return null;
      if (cleanRef.startsWith("Actor.") && g?.actors) {
        const byId = g.actors.get?.(cleanRef.slice(6));
        if (byId) return byId;
      }
    } else if (g?.actors) {
      const found = g.actors.get?.(cleanRef);
      if (found) return found;
    }
  }
  const controlled = globalThis.canvas?.tokens?.controlled?.[0]?.actor;
  if (controlled) return controlled;
  return g?.user?.character || null;
}

function findItemOnActor(actor, itemId) {
  if (!actor || !itemId) return null;
  if (typeof actor.items?.get === "function") {
    const direct = actor.items.get(itemId);
    if (direct) return direct;
  }
  return actorItems(actor).find(i => (i?.id || i?._id) === itemId) || null;
}

/**
 * Проверить право запускать макросы от имени актора (владелец или ГМ).
 * Для Node-моков без `isOwner` и без `game.user.isGM` разрешает выполнение.
 */
function canRunMacroForActor(actor) {
  if (!actor) return false;
  const user = globalThis.game?.user;
  if (user?.isGM) return true;
  if (actor.isOwner === true) return true;
  if (actor.isOwner === false) return false;
  if (typeof user?.isGM === "boolean") {
    return user.character === actor || (user.character?.id != null && user.character.id === actor.id);
  }
  return true;
}

function denyMacroPermission(actor) {
  globalThis.ui?.notifications?.warn?.(`Нет прав на выполнение макроса для «${actor?.name || "актора"}».`);
  return { ok: false, reason: "no-permission" };
}

/**
 * Выполнить макрос оружия (обычная атака с диалогом, или быстрая атака при `quick: true` / Shift).
 */
export async function executeWeaponMacro(actorRef, itemId, { quick = false } = {}) {
  const actor = await resolveActorForMacro(actorRef);
  if (!actor) {
    globalThis.ui?.notifications?.warn?.("Не найден актор для макроса оружия.");
    return { ok: false, reason: "no-actor" };
  }
  if (!canRunMacroForActor(actor)) return denyMacroPermission(actor);
  const item = findItemOnActor(actor, itemId);
  if (!item) {
    globalThis.ui?.notifications?.warn?.(`Оружие не найдено у «${actor.name}».`);
    return { ok: false, reason: "no-item" };
  }

  if (quick) {
    const autoCombat = await loadAutoCombat();
    if (typeof autoCombat?.executeQuickAttack === "function") {
      await autoCombat.executeQuickAttack(actor, item);
      return { ok: true, mode: "quick", actor, item };
    }
  }

  if (typeof actor.sheet?._showAttackDialog === "function") {
    await actor.sheet._showAttackDialog(item);
    return { ok: true, mode: "dialog", actor, item };
  }

  // Фоллбэк: если лист ещё не инициализирован или метод отсутствует
  const autoCombat = await loadAutoCombat();
  if (typeof autoCombat?.executeQuickAttack === "function") {
    await autoCombat.executeQuickAttack(actor, item);
    return { ok: true, mode: "quick-fallback", actor, item };
  }

  await postChatCard({
    actor,
    title: item.name,
    subtitle: "Оружие",
    lines: [
      item.system?.damage ? `Урон: <strong>${esc(item.system.damage)}</strong> · Проб.: <strong>${esc(item.system.penetration ?? 0)}</strong>` : ""
    ]
  });
  return { ok: true, mode: "card", actor, item };
}

/**
 * Выполнить макрос навыка (`skillKey`, включая групповые вроде `"commonLore:imperium"`).
 */
export async function executeSkillMacro(actorRef, skillKey) {
  const actor = await resolveActorForMacro(actorRef);
  if (!actor) {
    globalThis.ui?.notifications?.warn?.("Не найден актор для броска навыка.");
    return { ok: false, reason: "no-actor" };
  }
  if (!canRunMacroForActor(actor)) return denyMacroPermission(actor);
  const rawKey = String(skillKey || "").trim();
  if (!rawKey) return { ok: false, reason: "no-skill" };

  const [baseKey, specialty = ""] = rawKey.split(":");
  const skillDef = SKILLS_DEF?.[baseKey]
    || GROUP_SKILLS_DEF?.[baseKey]
    || SKILL_FALLBACK_DEF[baseKey]
    || { label: rawKey, char: "int" };

  const sysSkills = actor.system?.skills || {};
  const sysGroupSkills = actor.system?.groupSkills || {};
  let rank = "untrained";
  let charKey = skillDef.char || "int";
  let label = skillDef.label || rawKey;
  let derivedTotal = null;
  let miscMod = 0;

  if (specialty) {
    label = `${skillDef.label}: ${specialty}`;
    const groupList = Array.isArray(sysGroupSkills[baseKey]) ? sysGroupSkills[baseKey] : [];
    const hit = groupList.find(s => String(s?.name || s?.specialty || "").toLowerCase() === specialty.toLowerCase());
    if (hit) {
      rank = hit.rank || "knows";
      if (hit.char) charKey = hit.char;
      if (hit.total != null && hit.total !== "" && Number.isFinite(Number(hit.total))) {
        derivedTotal = Number(hit.total);
      }
      miscMod = Number(hit.miscBonus ?? hit.misc) || 0;
    }
  } else if (sysSkills[baseKey]) {
    const entry = sysSkills[baseKey];
    rank = entry.rank || "untrained";
    if (entry.char) charKey = entry.char;
    if (entry.total != null && entry.total !== "" && Number.isFinite(Number(entry.total))) {
      derivedTotal = Number(entry.total);
    }
    miscMod = Number(entry.miscBonus ?? entry.misc) || 0;
  }

  const charTotal = Number(actor.system?.characteristics?.[charKey]?.total ?? actor.system?.characteristics?.[charKey]?.base ?? 0) || 0;
  const rankBonus = RANK_BONUS[rank] ?? -20;
  const total = derivedTotal !== null ? derivedTotal : (charTotal + rankBonus + miscMod);

  if (typeof actor.sheet?._rollSkill === "function") {
    await actor.sheet._rollSkill(label, total, charKey);
    return { ok: true, mode: "sheet", actor, label, total, charKey };
  }

  const { total: rolled, roll } = await evaluateDice("1d100");
  const success = total > 0 && (rolled <= 5 || (rolled <= total && rolled < 96));
  const deg = success
    ? Math.max(1, Math.floor((total - rolled) / 10) + 1)
    : Math.max(1, Math.floor((rolled - total) / 10) + 1);

  await postChatCard({
    actor,
    title: `Навык: ${label}`,
    subtitle: `Порог ${esc(total)} (${esc(charKey.toUpperCase())} ${esc(charTotal)} ${rankBonus >= 0 ? `+${rankBonus}` : `−${Math.abs(rankBonus)}`})`,
    lines: [
      `Бросок: <strong>${esc(rolled)}</strong> → <strong>${success ? `Успех (${esc(deg)})` : `Провал (${esc(deg)})`}</strong>`
    ],
    rolls: [roll]
  });
  return { ok: true, mode: "fallback-roll", actor, label, total, rolled, success, deg };
}

/**
 * Выполнить макрос психосилы или техночуда.
 */
export async function executePowerMacro(actorRef, itemId) {
  const actor = await resolveActorForMacro(actorRef);
  if (!actor) {
    globalThis.ui?.notifications?.warn?.("Не найден актор для активации силы.");
    return { ok: false, reason: "no-actor" };
  }
  if (!canRunMacroForActor(actor)) return denyMacroPermission(actor);
  const item = findItemOnActor(actor, itemId);
  if (!item) {
    globalThis.ui?.notifications?.warn?.(`Сила не найдена у «${actor.name}».`);
    return { ok: false, reason: "no-item" };
  }

  if (item.type === "psychicPower" && typeof actor.sheet?._showManifestDialog === "function") {
    await actor.sheet._showManifestDialog(item);
    return { ok: true, mode: "psychic-dialog", actor, item };
  }
  if (item.type === "techPower" && typeof actor.sheet?._activateTechMiracle === "function") {
    await actor.sheet._activateTechMiracle(item);
    return { ok: true, mode: "tech-dialog", actor, item };
  }

  await postChatCard({
    actor,
    title: item.name,
    subtitle: item.type === "techPower" ? "Техночудо" : "Психосила",
    lines: [esc(item.system?.description || item.system?.effect || "Активация силы.")]
  });
  return { ok: true, mode: "card", actor, item };
}

/**
 * Выполнить макрос препарата (drug).
 */
export async function executeDrugMacro(actorRef, itemId) {
  const actor = await resolveActorForMacro(actorRef);
  if (!actor) {
    globalThis.ui?.notifications?.warn?.("Не найден актор для применения препарата.");
    return { ok: false, reason: "no-actor" };
  }
  if (!canRunMacroForActor(actor)) return denyMacroPermission(actor);
  const item = findItemOnActor(actor, itemId);
  if (!item) {
    globalThis.ui?.notifications?.warn?.(`Препарат не найден у «${actor.name}».`);
    return { ok: false, reason: "no-item" };
  }
  if (typeof actor.sheet?._applyDrug === "function") {
    await actor.sheet._applyDrug(item);
    return { ok: true, mode: "apply-drug", actor, item };
  }
  await postChatCard({
    actor,
    title: item.name,
    subtitle: "Препарат",
    lines: [esc(item.system?.description || item.system?.effect || "Применение препарата.")]
  });
  return { ok: true, mode: "card", actor, item };
}

/**
 * Выполнить макрос прочего предмета (gear / armor / forcefield / talent / trait / implant).
 */
export async function executeItemMacro(actorRef, itemId, { openSheet = false } = {}) {
  const actor = await resolveActorForMacro(actorRef);
  if (!actor) {
    globalThis.ui?.notifications?.warn?.("Не найден актор для макроса предмета.");
    return { ok: false, reason: "no-actor" };
  }
  if (!canRunMacroForActor(actor)) return denyMacroPermission(actor);
  const item = findItemOnActor(actor, itemId);
  if (!item) {
    globalThis.ui?.notifications?.warn?.(`Предмет не найден у «${actor.name}».`);
    return { ok: false, reason: "no-item" };
  }
  if (openSheet) {
    item.sheet?.render?.(true);
    return { ok: true, mode: "sheet", actor, item };
  }
  if (item.type === "forcefield" && typeof _toggleShield === "function") {
    await _toggleShield(actor, item);
    return { ok: true, mode: "toggle-shield", actor, item };
  }
  const text = item.system?.description || item.system?.benefit || item.system?.effect || "";
  await postChatCard({
    actor,
    title: item.name,
    subtitle: esc(item.type || "Предмет"),
    lines: text ? [esc(text)] : []
  });
  return { ok: true, mode: "card", actor, item };
}

/**
 * Выполнить кастомное действие `wda-action` (frenzy / two-weapon / elite-hub / minion-manager / fear-aura).
 */
export async function executeCustomAction(actionKey, actorRef = "") {
  const actor = await resolveActorForMacro(actorRef);
  if (actor && !canRunMacroForActor(actor)) return denyMacroPermission(actor);
  const modApi = globalThis.game?.warhammerDBC?.automation ?? globalThis.wda ?? {};

  switch (actionKey) {
    case "elite-hub":
      return { ok: true, app: openEliteEngineHub(actor) };
    case "minion-manager":
      return { ok: true, app: openMinionManager(actor) };
    case "frenzy":
      if (typeof modApi.toggleFrenzy === "function") {
        return modApi.toggleFrenzy(actor);
      }
      if (!actor) {
        globalThis.ui?.notifications?.warn?.("Выберите актора для активации Ярости.");
        return { ok: false, reason: "no-actor" };
      }
      if (typeof actor.update === "function") {
        const next = !actor.system?.conditions?.frenzied;
        await actor.update({ "system.conditions.frenzied": next });
        await postChatCard({
          actor,
          title: `Ярость (Frenzy): ${next ? "Активирована" : "Снята"}`,
          lines: [next ? "Персонаж входит в боевое неистовство (+10 WS, S, W; −20 BS, I, F; иммунитет к Усталости, Оглушению, Страху и Подавлению)." : "Боевая ярость угасает."],
          cls: "wda-theme-khorne"
        });
        return { ok: true, active: next };
      }
      return { ok: false, reason: "no-update" };
    case "two-weapon": {
      const openTwoWeapon = modApi.openTwoWeaponDialog ?? modApi.openTwoWeaponAttack;
      if (typeof openTwoWeapon === "function") {
        return openTwoWeapon(actor);
      }
      if (!actor) {
        globalThis.ui?.notifications?.warn?.("Выберите актора для атаки двумя руками.");
        return { ok: false, reason: "no-actor" };
      }
      await postChatCard({
        actor,
        title: "Бой двумя руками (Two-Weapon Fighting)",
        lines: ["Выберите основное и второстепенное оружие для парной атаки."]
      });
      return { ok: true };
    }
    case "fear-aura": {
      const triggerFear = modApi.requestFearTestCard ?? modApi.triggerFearAura;
      if (typeof triggerFear === "function") {
        return triggerFear(actor);
      }
      if (!actor) {
        globalThis.ui?.notifications?.warn?.("Выберите актора для активации Ауры Страха.");
        return { ok: false, reason: "no-actor" };
      }
      {
        const rating = clamp(Number(actor.system?.fearRating) || 1, 1, 4);
        const normalMod = -(rating - 1) * 10;
        const importantMod = -(rating - 2) * 10;
        await postChatCard({
          actor,
          title: `Аура Страха — Fear (${rating})`,
          lines: [
            `Противники в пределах видимости проходят тест Воли (W): обычные NPC <strong>${esc(formatSigned(normalMod))}</strong>, важные NPC и персонажи игроков <strong>${esc(formatSigned(importantMod))}</strong>.`
          ],
          cls: "wda-theme-chaos"
        });
        return { ok: true, rating, normalMod, importantMod };
      }
    }
    default:
      globalThis.ui?.notifications?.warn?.(`Неизвестное действие макроса: ${actionKey}`);
      return { ok: false, reason: "unknown-action" };
  }
}

/**
 * Безопасно добавить кнопки Хаба Элиток и Менеджера Миньонов в Scene Controls.
 *  • Foundry v12/legacy Array (`Array.isArray(controls)` или `Array.isArray(tokenCtrl.tools)`): использует `onClick`.
 *  • Foundry v13+/v14 Record-объект (`controls.tokens.tools[name]`): использует ТОЛЬКО `onChange` (без устаревшего `onClick`) и `order = max + 1`.
 */
export function addSceneControlTools(controls) {
  if (!controls) return controls;

  const legacyHubTool = {
    name: "wda-elite-hub",
    title: "Хаб Элитных Двигателей (Core Chaos / Загонщик)",
    icon: "fa-solid fa-crown",
    button: true,
    onClick: () => openEliteEngineHub()
  };

  const legacyMinionTool = {
    name: "wda-minion-manager",
    title: "Менеджер Миньонов и Кибермастифов",
    icon: "fa-solid fa-paw",
    button: true,
    onClick: () => openMinionManager()
  };

  if (Array.isArray(controls)) {
    const tokenCtrl = controls.find(c => c?.name === "token" || c?.name === "tokens");
    if (tokenCtrl && Array.isArray(tokenCtrl.tools)) {
      if (!tokenCtrl.tools.some(t => t?.name === legacyHubTool.name)) tokenCtrl.tools.push(legacyHubTool);
      if (!tokenCtrl.tools.some(t => t?.name === legacyMinionTool.name)) tokenCtrl.tools.push(legacyMinionTool);
    }
    return controls;
  }

  if (typeof controls === "object") {
    const tokenCtrl = controls.tokens || controls.token;
    if (tokenCtrl && tokenCtrl.tools && typeof tokenCtrl.tools === "object") {
      if (Array.isArray(tokenCtrl.tools)) {
        if (!tokenCtrl.tools.some(t => t?.name === legacyHubTool.name)) tokenCtrl.tools.push(legacyHubTool);
        if (!tokenCtrl.tools.some(t => t?.name === legacyMinionTool.name)) tokenCtrl.tools.push(legacyMinionTool);
      } else {
        let nextOrder = Math.max(
          0,
          ...Object.values(tokenCtrl.tools).map(t => Number(t?.order) || 0)
        ) + 1;
        if (!tokenCtrl.tools["wda-elite-hub"]) {
          tokenCtrl.tools["wda-elite-hub"] = {
            name: "wda-elite-hub",
            title: "Хаб Элитных Двигателей (Core Chaos / Загонщик)",
            icon: "fa-solid fa-crown",
            button: true,
            order: nextOrder++,
            onChange: () => openEliteEngineHub()
          };
        }
        if (!tokenCtrl.tools["wda-minion-manager"]) {
          tokenCtrl.tools["wda-minion-manager"] = {
            name: "wda-minion-manager",
            title: "Менеджер Миньонов и Кибермастифов",
            icon: "fa-solid fa-paw",
            button: true,
            order: nextOrder++,
            onChange: () => openMinionManager()
          };
        }
      }
    }
  }
  return controls;
}

/**
 * Асинхронное создание или поиск существующего макроса и назначение на слот хотбара.
 */
async function createAndAssignHotbarMacro(dropData, slot) {
  let enriched = { ...dropData };
  if (dropData.type === "Item" && dropData.uuid && !dropData.item && typeof globalThis.fromUuid === "function") {
    try {
      const doc = await globalThis.fromUuid(dropData.uuid);
      if (doc) {
        enriched = {
          ...enriched,
          item: doc,
          actorUuid: enriched.actorUuid || doc.parent?.uuid || "",
          actorId: enriched.actorId || doc.parent?.id || "",
          itemId: enriched.itemId || doc.id || ""
        };
      }
    } catch (err) {
      console.warn(`${MODULE_ID} | Ошибка чтения Item UUID для макроса:`, err);
    }
  }

  const spec = buildHotbarMacroSpec(enriched);
  if (!spec) return null;

  const existing = globalThis.game?.macros?.find?.(m =>
    m.name === spec.name && m.command === spec.command && (m.isOwner || globalThis.game?.user?.isGM)
  );
  const macro = existing || await globalThis.Macro?.create?.({
    name: spec.name,
    type: spec.type,
    img: spec.img,
    command: spec.command,
    flags: spec.flags
  });
  if (macro && typeof globalThis.game?.user?.assignHotbarMacro === "function") {
    await globalThis.game.user.assignHotbarMacro(macro, slot);
  }
  return macro;
}

let _sceneControlsRegistered = false;
let _hotbarRegistered = false;

/**
 * Зарегистрировать кнопки Scene Controls (идемпотентно; основной вызов встроен в `module/boot/ui.mjs`).
 */
export function registerSceneControlButtons() {
  if (_sceneControlsRegistered || !globalThis.Hooks?.on) return false;
  _sceneControlsRegistered = true;

  globalThis.Hooks.on("getSceneControlButtons", (controls) => {
    if (!getSetting("enableHotbarMacros", true)) return;
    addSceneControlTools(controls);
  });

  if (globalThis.ui?.controls?.rendered) {
    try {
      globalThis.ui.controls.render({ reset: true });
    } catch {
      try { globalThis.ui.controls.render(true); } catch { /* ignore */ }
    }
  }
  return true;
}

/**
 * Зарегистрировать `hotbarDrop` (синхронный возврат `false` при перехвате).
 */
export function registerHotbarMacros() {
  if (!globalThis.Hooks?.on) return false;
  if (_hotbarRegistered) return false;
  _hotbarRegistered = true;

  globalThis.Hooks.on("hotbarDrop", (_bar, data, slot) => {
    if (!getSetting("enableHotbarMacros", true)) return;
    if (!isHandledHotbarDrop(data)) return;
    void createAndAssignHotbarMacro(data, slot).catch(err => {
      console.error(`${MODULE_ID} | Ошибка создания хотбар-макроса:`, err);
    });
    return false;
  });

  return true;
}
