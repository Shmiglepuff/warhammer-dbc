// module/automation/combat/chat-actions/inject.mjs
// Хуки createChatMessage (корреляция undoRef) и renderChatMessageHTML (инъекция боевых кнопок).

import {
  NS,
  MODULE_ID,
  getFlag,
  getAutoFlag,
  isActiveGM,
  unescapeHtmlEntities
} from "../../core/utils.mjs";
import {
  getDamageSnapshots,
  undoDamageFromSnapshot,
  claimRecentSnapshotByName
} from "../ablative-undo.mjs";
import { isKnifeWeapon } from "../two-weapon.mjs";
import {
  parseThresholdFromCardText,
  isFailedRollCard,
  detectCardKind
} from "./card-parser.mjs";
import { detectRerollCandidates, executeTalentReroll } from "./rerolls.mjs";
import { rollDenyTheWitch } from "./psy-defense.mjs";
import { resolveFearTest } from "./fear.mjs";
import { hasCounterAttack, isCounterAttackAvailable, performCounterAttack } from "./counter-attack.mjs";

const FLAG_UNDO_REF = "undoRef";

/** Разрешить актора по точному UUID (поддерживает несвязанные токены сцены). */
function resolveActorByUuid(uuid) {
  if (!uuid) return null;
  if (typeof globalThis.fromUuidSync === "function") {
    try {
      const doc = globalThis.fromUuidSync(uuid);
      return doc?.actor ?? doc?.object?.actor ?? (doc?.system ? doc : null);
    } catch {
      return null;
    }
  }
  const id = String(uuid).replace(/^Actor\./, "");
  return globalThis.game?.actors?.get?.(id) || null;
}

/** Найти актора по speaker (с приоритетом token для несвязанных токенов), либо по имени в combat/canvas. */
function findActorFromMessage(message, explicitName = "") {
  const sp = message?.speaker || {};
  if (sp.token) {
    const tok = globalThis.canvas?.tokens?.get?.(sp.token);
    if (tok?.actor) return tok.actor;
  }
  if (explicitName) {
    const cb = globalThis.game?.combat?.combatants?.find?.(c => c.actor?.name === explicitName || c.name === explicitName);
    if (cb?.actor) return cb.actor;
    const byTok = globalThis.canvas?.tokens?.placeables?.find?.(t => t.actor?.name === explicitName || t.name === explicitName)?.actor;
    if (byTok) return byTok;
  }
  if (sp.actor) {
    const a = globalThis.game?.actors?.get?.(sp.actor);
    if (a) return a;
  }
  if (explicitName) {
    return globalThis.game?.actors?.find?.(a => a.name === explicitName) || null;
  }
  return null;
}

/** Выбрать целевые токены (сначала отмеченные targets, затем выделенные controlled). */
function getActionTargetTokens() {
  const targets = [...(globalThis.game?.user?.targets ?? [])];
  if (targets.length > 0) return targets;
  return [...(globalThis.canvas?.tokens?.controlled ?? [])];
}

/** Привязать обработчик кнопки теста Страха (идемпотентно). */
function bindFearButtons(root) {
  for (const btn of root.querySelectorAll(".wda-fear-roll-btn")) {
    if (btn.dataset.wdaBound === "1") continue;
    btn.dataset.wdaBound = "1";
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const tokens = getActionTargetTokens();
      if (tokens.length === 0) {
        globalThis.ui?.notifications?.warn?.("⚠️ Отметьте или выделите токен цели для теста Страха!");
        return;
      }
      const fearRating = parseInt(btn.dataset.fearRating || "1", 10) || 1;
      const sourceName = btn.dataset.sourceName || "Источник Страха";
      const isGM = Boolean(globalThis.game?.user?.isGM);
      for (const tok of tokens) {
        const actor = tok?.actor ?? tok?.document?.actor;
        if (!actor) continue;
        if (!isGM && !actor.isOwner) {
          globalThis.ui?.notifications?.warn?.(`Нет прав бросать Страх за «${actor.name}».`);
          continue;
        }
        await resolveFearTest(actor, { fearRating, sourceName });
      }
    });
  }
}

/**
 * Зарегистрировать хуки `createChatMessage` (фоллбэк-корреляция undoRef для ручных карточек)
 * и `renderChatMessageHTML` (идемпотентная инъекция боевых кнопок).
 */
export function registerChatActions() {
  if (typeof globalThis.Hooks?.on !== "function") return;

  // Фоллбэк-корреляция карточек урона с pre-update снимком (пропускает уже обработанные в damage.mjs)
  globalThis.Hooks.on("createChatMessage", async (message) => {
    if (!isActiveGM()) return;
    if (message?.flags?.[NS]?.damageHandled === true
      || message?.flags?.["warhammer-dbc"]?.damageHandled === true
      || message?.flags?.["warhammer-dbc"]?.undoRef) {
      return;
    }
    const content = String(message?.content || "");
    if (!content || /wh-apply-dmg-btn/i.test(content)) return;
    const headerMatch = content.match(/<div\s+class="roll-header"[^>]*>[\s\S]*?Урон\s*(?:→|->|&rarr;)\s*([^<]+)/i)
      || content.match(/Урон\s*(?:→|->|&rarr;)\s*([^<\n]+)/i);
    const targetName = unescapeHtmlEntities(headerMatch?.[1] || "").trim();
    if (!targetName) return;

    const claimed = claimRecentSnapshotByName(targetName, 15000);
    if (claimed && typeof message.setFlag === "function") {
      await message.setFlag(MODULE_ID, FLAG_UNDO_REF, {
        actorUuid: claimed.actorUuid,
        snapshotId: claimed.snapshotId
      });
    }
  });

  globalThis.Hooks.on("renderChatMessageHTML", (message, html) => {
    const root = html instanceof globalThis.HTMLElement ? html : html?.[0];
    if (!root || typeof root.querySelector !== "function") return;

    // Привязка 1-клик кнопки Fear Request на наших собственных карточках
    bindFearButtons(root);

    const card = root.querySelector(".wh-roll-result");
    if (!card) return;

    // Идемпотентность: никогда не дублируем инъекцию при повторном рендере сообщения
    if (card.querySelector(".wda-injected")) return;
    // Пропускаем собственные служебные карточки автоматизации
    if (card.classList.contains("wda-card")) return;

    const isGM = Boolean(globalThis.game?.user?.isGM);
    const headerText = String(card.querySelector(".roll-header")?.textContent || "").trim();
    const contentText = String(card.textContent || "");
    const buttons = [];

    // ── A. Кнопка «↩ Откатить урон» по msg.flags?.["warhammer-dbc"]?.undoRef ──
    const isAttackCard = Boolean(card.querySelector(".wh-apply-dmg-btn"));
    const undoRef = !isAttackCard
      ? (message?.flags?.["warhammer-dbc"]?.undoRef ?? getAutoFlag(message, FLAG_UNDO_REF))
      : null;
    if (undoRef?.actorUuid && undoRef?.snapshotId) {
      const targetActor = resolveActorByUuid(undoRef.actorUuid);
      const exactSnap = targetActor
        ? getDamageSnapshots(targetActor).find(s => s.id === undoRef.snapshotId) || null
        : null;
      if (targetActor && exactSnap && (isGM || targetActor.isOwner)) {
        const undoBtn = document.createElement("button");
        undoBtn.type = "button";
        undoBtn.className = "wda-btn wda-undo-dmg-btn";
        undoBtn.textContent = "↩ Откатить урон";
        undoBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          undoBtn.disabled = true;
          const res = await undoDamageFromSnapshot(targetActor, exactSnap.id);
          if (!res?.ok) {
            undoBtn.textContent = res?.reason === "already-used" ? "Снимок уже использован" : "Нет прав / ошибка отката";
            return;
          }
          undoBtn.textContent = "✓ Урон откачен";
        });
        buttons.push(undoBtn);
      }
    }

    // ── B. Кнопка «⚔ Контратака (−10)» на успешном Парировании ──────────────
    const isParryCard = /Парирование/i.test(headerText);
    const parrySuccess = isParryCard && Boolean(card.querySelector(".roll-outcome .roll-success"));
    if (parrySuccess) {
      const parryName = unescapeHtmlEntities(headerText.replace(/^.*Парирование\s*[—–-]\s*/i, "")).trim();
      const parryActor = findActorFromMessage(message, parryName);
      const msgId = message?.id || null;
      if (parryActor && hasCounterAttack(parryActor) && (isGM || parryActor.isOwner)
        && isCounterAttackAvailable(parryActor, { messageId: msgId })) {
        const cntrBtn = document.createElement("button");
        cntrBtn.type = "button";
        cntrBtn.className = "wda-btn wda-counter-attack-btn";
        cntrBtn.textContent = "⚔ Контратака (−10)";
        cntrBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          cntrBtn.disabled = true;
          const res = await performCounterAttack(parryActor, { messageId: msgId });
          if (res?.blocked) {
            cntrBtn.textContent = "Лимит 1/Раунд исчерпан";
            return;
          }
          cntrBtn.textContent = "✓ Контратака выполнена";
        });
        buttons.push(cntrBtn);
      }
    }

    // ── C. Кнопка «🛡 Отринуть Ведьму» на психосилах ──
    const psyOppBtn = card.querySelector(".wh-psy-oppose-btn");
    const psyIntBtn = card.querySelector(".wh-psy-interfere-btn");
    if (psyOppBtn || psyIntBtn) {
      const powerName = psyOppBtn?.dataset?.power || psyIntBtn?.dataset?.powerName || headerText || "Психосила";
      const casterDeg = parseInt(psyOppBtn?.dataset?.deg || psyIntBtn?.dataset?.casterDeg || "0", 10) || 0;
      const parsedCasterThr = parseThresholdFromCardText(contentText);
      const rawThr = (psyOppBtn?.dataset?.threshold !== undefined && psyOppBtn.dataset.threshold !== "")
        ? psyOppBtn.dataset.threshold
        : psyIntBtn?.dataset?.threshold;
      const casterThr = (rawThr !== undefined && rawThr !== "")
        ? (parseInt(rawThr, 10) || 0)
        : (parsedCasterThr ?? 0);
      const casterName = findActorFromMessage(message)?.name || "Псайкер";

      const denyBtn = document.createElement("button");
      denyBtn.type = "button";
      denyBtn.className = "wda-btn wda-deny-witch-btn";
      denyBtn.textContent = "🛡 Отринуть Ведьму";
      denyBtn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const tokens = getActionTargetTokens();
        if (!tokens.length) {
          globalThis.ui?.notifications?.warn?.("⚠️ Выберите или отметьте токен защитника для «Отринуть Ведьму»!");
          return;
        }
        for (const tok of tokens) {
          const defActor = tok?.actor ?? tok?.document?.actor;
          if (!defActor) continue;
          if (!isGM && !defActor.isOwner) continue;
          await rollDenyTheWitch(defActor, { casterDeg, casterThr, powerName, casterName });
        }
      });
      buttons.push(denyBtn);
    }

    // ── D. Кнопки «✨ Переброс: <Талант>» (СТРОГО на провалах; Knife Fighter — урон на попадании ножом) ──
    const cardKind = detectCardKind(message, contentText);
    const actingActor = findActorFromMessage(message);
    if (cardKind && cardKind !== "damage" && actingActor && (isGM || actingActor.isOwner)) {
      const atkFlag = getFlag(message, NS, "attack");
      const weapon = atkFlag?.itemId ? actingActor.items?.get?.(atkFlag.itemId) : null;
      const failedRoll = isFailedRollCard(card, cardKind, contentText);
      const hitSuccess = Boolean(card.querySelector(".roll-outcome .roll-success"));
      const msgId = message?.id || null;
      const candidates = detectRerollCandidates(actingActor, cardKind, { weapon, messageId: msgId });
      const parsedThr = atkFlag?.threshold ?? parseThresholdFromCardText(contentText);

      for (const cand of candidates) {
        if (cand.rerollType === "damage") {
          if (!hitSuccess || !weapon || !isKnifeWeapon(weapon)) continue;
        } else {
          if (!failedRoll) continue;
        }

        const rrBtn = document.createElement("button");
        rrBtn.type = "button";
        rrBtn.className = "wda-btn wda-reroll-btn";
        rrBtn.textContent = cand.rerollType === "damage"
          ? `✨ Переброс урона: ${cand.label}`
          : `✨ Переброс: ${cand.label}`;
        rrBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          rrBtn.disabled = true;
          const charKey = atkFlag?.charKey || (
            cardKind === "dodge" ? "ag"
              : (cardKind === "bleeding" ? "t"
                : (["fear", "pinning", "morale", "psy"].includes(cardKind) ? "wp" : "ws"))
          );
          const res = await executeTalentReroll(actingActor, cand, {
            cardKind,
            weapon,
            messageId: msgId,
            charKey,
            rofMode: atkFlag?.rofMode,
            alreadyIncremented: cardKind === "bleeding",
            threshold: parsedThr ?? (Number(actingActor.system?.characteristics?.[charKey]?.total) || 0),
            contextLabel: headerText
          });
          if (res?.blocked) {
            rrBtn.textContent = `Лимит исчерпан (${cand.label})`;
            return;
          }
          rrBtn.textContent = `✓ Переброс (${cand.label})`;
        });
        buttons.push(rrBtn);
      }
    }

    if (buttons.length > 0) {
      const bar = document.createElement("div");
      bar.className = "wda-injected wda-chat-actions";
      for (const b of buttons) bar.append(b);
      card.append(bar);
    }
  });
}
