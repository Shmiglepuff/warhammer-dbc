// module/automation/apps/hotbar/executors.mjs
// Runtime-исполнители хотбар-макросов (оружие, навыки, психосилы, препараты, предметы и кастомные действия).

import {
  esc,
  clamp,
  formatSigned,
  actorItems,
  evaluateDice,
  postChatCard
} from "../../core/utils.mjs";
import {
  evalD100Test,
  unnaturalForChar,
  critFailThreshold,
  degWord,
  failWord,
  SKILL_RANK_BONUS
} from "../../core/rules-math.mjs";
import { evaluateFatiguePenalty } from "../../combat/reaction-tracker.mjs";
import { _toggleShield } from "../../../combat/shield.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../../constants/skills.mjs";
import { SKILL_FALLBACK_DEF } from "./spec-builder.mjs";

let _autoCombatPromise = null;
async function loadAutoCombat() {
  if (!_autoCombatPromise) {
    // Ленивый импорт: combat/auto-combat.mjs -> damage.mjs обращается к globalThis.foundry на верхнем уровне,
    // что упало бы при импорте hotbar-macros.mjs в изолированных Node-тестах без Foundry.
    _autoCombatPromise = import("../../../combat/auto-combat.mjs").catch(() => null);
  }
  return _autoCombatPromise;
}

/**
 * Разрешить актора для макроса по полному UUID (включая несвязанные синтетические токены
 * `Scene.<s>.Token.<t>.Actor.<aid>`) либо по обычному actorId (обратная совместимость).
 *
 * Если передан явный `actorRef` и документ не найден (например, актор удалён), возвращает `null` —
 * НЕ подменяет его другим выделенным токеном или персонажем игрока!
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
      if (cleanRef.includes(".Token.")) return null;
      if (cleanRef.startsWith("Actor.") && g?.actors) {
        const byId = g.actors.get?.(cleanRef.slice(6));
        if (byId) return byId;
      }
      return null;
    }
    if (g?.actors) {
      const found = g.actors.get?.(cleanRef)
        || (Array.isArray(g.actors) ? g.actors.find(a => a?.id === cleanRef || a?._id === cleanRef) : null);
      if (found) return found;
    }
    return null;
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
 * Выполнить макрос навыка (`skillKey`, включая групповые вроде `"commonLore:Imperium: Segmentum Solar"`).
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

  const colonIdx = rawKey.indexOf(":");
  const baseKey = colonIdx >= 0 ? rawKey.slice(0, colonIdx) : rawKey;
  const specialty = colonIdx >= 0 ? rawKey.slice(colonIdx + 1) : "";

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
  const rankBonus = SKILL_RANK_BONUS[rank] ?? -20;
  const total = derivedTotal !== null ? derivedTotal : (charTotal + rankBonus + miscMod);

  if (typeof actor.sheet?._rollSkill === "function") {
    await actor.sheet._rollSkill(label, total, charKey);
    return { ok: true, mode: "sheet", actor, label, total, charKey };
  }

  // Полный фоллбэк-бросок по правилам DoomBC (усталость, Unnatural, крит. провал при Отравлении)
  const fatEval = evaluateFatiguePenalty(actor, charKey);
  const fatPen = Number(fatEval?.penalty) || 0;
  const effTotal = total + fatPen;
  const unnatural = unnaturalForChar(actor, charKey);
  const critFailAt = critFailThreshold(actor, charKey);
  const { total: rolled, roll } = await evaluateDice("1d100");
  const evalRes = evalD100Test(rolled, effTotal, { unnatural, critFailAt });
  const { success, deg, critSuccess, critFail, autoFail, unnaturalDeg } = evalRes;

  const noteParts = [];
  if (fatPen) noteParts.push(`Усталость ${formatSigned(fatPen)}`);
  if (autoFail) noteParts.push("Предел ≤ 0 — автопровал");
  if (critSuccess) noteParts.push("Критический Успех (1–5)");
  if (critFail) noteParts.push(`Критический Провал (${critFailAt}+)`);
  if (unnaturalDeg) noteParts.push(`Unnatural: +${unnaturalDeg} ${degWord(unnaturalDeg)}`);

  const lines = [
    `Бросок: <strong>${esc(rolled)}</strong> → <strong>${success ? `Успех (${esc(deg)} ${esc(degWord(deg))})` : `Провал (${esc(deg)} ${esc(failWord(deg))})`}</strong>`,
    ...(noteParts.length ? [esc(noteParts.join(" · "))] : [])
  ];

  await postChatCard({
    actor,
    title: `Навык: ${label}`,
    subtitle: `Порог ${esc(effTotal)} (${esc(charKey.toUpperCase())} ${esc(charTotal)} ${rankBonus >= 0 ? `+${rankBonus}` : `−${Math.abs(rankBonus)}`}${fatPen ? ` · Уст. ${esc(formatSigned(fatPen))}` : ""})`,
    lines,
    rolls: [roll]
  });
  return {
    ok: true,
    mode: "fallback-roll",
    actor,
    label,
    total: effTotal,
    baseTotal: total,
    fatiguePenalty: fatPen,
    rolled,
    success,
    deg,
    critSuccess,
    critFail,
    autoFail,
    unnaturalDeg,
    critFailAt
  };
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
  if (!actor && actorRef) {
    globalThis.ui?.notifications?.warn?.("Персонаж этого макроса больше недоступен.");
    return { ok: false, reason: "no-actor" };
  }
  if (actor && !canRunMacroForActor(actor)) return denyMacroPermission(actor);
  const modApi = globalThis.game?.warhammerDBC?.automation ?? globalThis.wda ?? {};

  switch (actionKey) {
    case "elite-hub": {
      const { openEliteEngineHub } = await import("../elite-engine-hub.mjs");
      return { ok: true, app: openEliteEngineHub(actor) };
    }
    case "minion-manager": {
      const { openMinionManager } = await import("../minions/view.mjs");
      return { ok: true, app: openMinionManager(actor) };
    }
    case "frenzy":
      if (!actor) {
        globalThis.ui?.notifications?.warn?.("Выберите токен персонажа.");
        return null;
      }
      if (typeof modApi.toggleFrenzy === "function") {
        return modApi.toggleFrenzy(actor);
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
      if (!actor) {
        globalThis.ui?.notifications?.warn?.("Выберите токен персонажа.");
        return null;
      }
      const openTwoWeapon = modApi.openTwoWeaponDialog ?? modApi.openTwoWeaponAttack;
      if (typeof openTwoWeapon === "function") {
        return openTwoWeapon(actor);
      }
      await postChatCard({
        actor,
        title: "Бой двумя руками (Two-Weapon Fighting)",
        lines: ["Выберите основное и второстепенное оружие для парной атаки."]
      });
      return { ok: true };
    }
    case "fear-aura": {
      if (!actor) {
        globalThis.ui?.notifications?.warn?.("Выберите токен персонажа.");
        return null;
      }
      const triggerFear = modApi.requestFearTestCard ?? modApi.triggerFearAura;
      if (typeof triggerFear === "function") {
        return triggerFear(actor);
      }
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
    default:
      globalThis.ui?.notifications?.warn?.(`Неизвестное действие макроса: ${actionKey}`);
      return { ok: false, reason: "unknown-action" };
  }
}
