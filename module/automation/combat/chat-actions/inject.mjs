// module/automation/combat/chat-actions/inject.mjs
// Идемпотентные хуки createChatMessage (корреляция undoRef) и renderChatMessageHTML (инъекция боевых кнопок).

import {
  NS,
  MODULE_ID,
  esc,
  getFlag,
  getAutoFlag,
  isActiveGM,
  unescapeHtmlEntities
} from "../../core/utils.mjs";
import { resolveActorByUuid, resolveTokenActor } from "../../core/actor-access.mjs";
import { isKnifeWeapon } from "../../core/rules-math.mjs";
import {
  getDamageSnapshots,
  undoDamageFromSnapshot,
  claimRecentSnapshotByName
} from "../ablative-undo.mjs";
import {
  parseThresholdFromCardText,
  isFailedRollCard,
  detectCardKind
} from "./card-parser.mjs";
import { detectRerollCandidates, executeTalentReroll } from "./rerolls.mjs";
import { rollDenyTheWitch } from "./psy-defense.mjs";
import { resolveFearTest } from "./fear.mjs";
import { ignoresTelepathy, xenoOwned } from "../../../elite/xenos-passives.mjs";
import { safeUuidSync } from "../../../helpers/actor-resolve.mjs";
import { hasCounterAttack, isCounterAttackAvailable, performCounterAttack } from "./counter-attack.mjs";

const FLAG_UNDO_REF = "undoRef";
let _registeredHooks = null;

/**
 * Найти актора по speaker (с межсценовым приоритетом `game.scenes.get(sp.scene)?.tokens?.get(sp.token)`
 * до `canvas.tokens` и прототипа), либо по имени в combat/canvas.
 */
function findActorFromMessage(message, explicitName = "") {
  const sp = message?.speaker || {};
  if (sp.token) {
    if (sp.scene) {
      const scTok = globalThis.game?.scenes?.get?.(sp.scene)?.tokens?.get?.(sp.token);
      if (scTok?.actor) return scTok.actor;
    }
    const tok = globalThis.canvas?.tokens?.get?.(sp.token);
    if (tok?.actor) return tok.actor;
    const crossScene = resolveTokenActor({ sceneId: sp.scene || "", tokenId: sp.token });
    if (crossScene) return crossScene;
    // Сообщение привязано к конкретному токену, но он удалён/недоступен —
    // НИКОГДА не откатываемся на базовый прототип `game.actors.get(sp.actor)`.
    return null;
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

/**
 * Выбрать токены для личной защитной реакции («Отринуть Ведьму», «Тест Страха»):
 * ПРИОРИТЕТ — выделенные игроком `canvas.tokens.controlled`;
 * фоллбэк — только подконтрольные цели из `game.user.targets` (`isGM || actor.isOwner`).
 */
function getSelfDefenseTokens() {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const controlled = [...(globalThis.canvas?.tokens?.controlled ?? [])];
  if (controlled.length > 0) return controlled;

  const targets = [...(globalThis.game?.user?.targets ?? [])];
  if (targets.length === 0) return [];
  return targets.filter(tok => {
    const a = tok?.actor ?? tok?.document?.actor;
    return Boolean(a && (isGM || a.isOwner));
  });
}

/** Привязать обработчик кнопки теста Страха (идемпотентно). */
function bindFearButtons(root) {
  for (const btn of root.querySelectorAll(".wda-fear-roll-btn")) {
    if (btn.dataset.wdaBound === "1") continue;
    btn.dataset.wdaBound = "1";
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btn.dataset.wdaBusy === "1") return;
      const tokens = getSelfDefenseTokens();
      if (tokens.length === 0) {
        globalThis.ui?.notifications?.warn?.("⚠️ Выделите подконтрольный вам токен для теста Страха!");
        return;
      }
      const fearRating = parseInt(btn.dataset.fearRating || "1", 10) || 1;
      const sourceName = btn.dataset.sourceName || "Источник Страха";
      const cast = btn.dataset.castId && globalThis.game?.messages?.get?.(btn.dataset.castId);
      const source = safeUuidSync(cast?.flags?.[NS]?.psyCast?.actorUuid);
      const ignoreFromBeyond = !!xenoOwned(source?.actor ?? source, "alien").length;
      const isGM = Boolean(globalThis.game?.user?.isGM);
      btn.dataset.wdaBusy = "1";
      btn.disabled = true;
      try {
        let rolledAny = false;
        for (const tok of tokens) {
          const actor = tok?.actor ?? tok?.document?.actor;
          if (!actor) continue;
          if (!isGM && !actor.isOwner) {
            globalThis.ui?.notifications?.warn?.(`Нет прав бросать Страх за «${actor.name}».`);
            continue;
          }
          rolledAny = true;
          if (ignoresTelepathy(actor, cast)) globalThis.ui?.notifications?.info?.(actor.name + " · иммунитет к Телепатии.");
          else await resolveFearTest(actor, { fearRating, sourceName, ignoreFromBeyond,
            sourceActor: globalThis.game?.actors?.get?.(btn.dataset.sourceId),
            supernatural: cast?.flags?.[NS]?.psyCast || btn.dataset.supernatural === "1" ? true : undefined });
        }
        if (!rolledAny) {
          globalThis.ui?.notifications?.warn?.("⚠️ Выделите свой токен для теста Страха!");
        }
      } finally {
        btn.dataset.wdaBusy = "0";
        btn.disabled = false;
      }
    });
  }
}

/**
 * Зарегистрировать хуки `createChatMessage` (фоллбэк-корреляция undoRef для ручных карточек)
 * и `renderChatMessageHTML` (идемпотентная инъекция боевых кнопок).
 * Идемпотентна для одного экземпляра `Hooks`.
 */
export function registerChatActions() {
  const hooks = globalThis.Hooks;
  if (typeof hooks?.on !== "function") return;
  if (_registeredHooks === hooks) return;
  _registeredHooks = hooks;

  // Фоллбэк-корреляция карточек урона с pre-update снимком (пропускает уже обработанные в damage.mjs)
  hooks.on("createChatMessage", async (message) => {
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

  hooks.on("renderChatMessageHTML", (message, html) => {
    const root = html instanceof globalThis.HTMLElement ? html : html?.[0];
    if (!root || typeof root.querySelector !== "function") return;

    // Привязка 1-клик кнопки Fear Request на наших собственных карточках
    bindFearButtons(root);

    const card = root.querySelector(".wh-roll-result") || root.querySelector(".wh-dp-card");
    if (!card) return;
    const isRollCard = card.classList.contains("wh-roll-result");

    // Идемпотентность: никогда не дублируем инъекцию при повторном рендере сообщения
    if (card.querySelector(".wda-injected")) return;
    // Пропускаем собственные служебные карточки автоматизации (кроме результатов 1-клик Теста Страха, которым нужны перебросы Unshakeable Faith/Will)
    if (card.classList.contains("wda-card") && !card.classList.contains("wda-fear-result-card")) return;

    const isGM = Boolean(globalThis.game?.user?.isGM);
    const headerText = String(
      card.dataset.whOrigHeader
      || card.querySelector(".roll-header, .wh-vx-hero-t, .wh-vx-hero-title, .wh-dp-card-h")?.textContent
      || ""
    ).trim();
    const contentText = String(card.textContent || "");
    const buttons = [];

    // ── A. Кнопка «↩ Откатить урон / трату» по msg.flags?.["warhammer-dbc"]?.undoRef ──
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
        const isNonDamage = Boolean(exactSnap.meta?.kind && exactSnap.meta.kind !== "damage");
        const undoLabel = String(exactSnap.meta?.undoLabel || (isNonDamage ? "Откатить трату" : "Откатить урон"));
        const undoDoneLabel = String(exactSnap.meta?.undoDoneLabel || (isNonDamage ? "✓ Откачено" : "✓ Урон откачен"));
        const undoBtn = document.createElement("button");
        undoBtn.type = "button";
        undoBtn.className = "wda-btn wda-undo-dmg-btn";
        undoBtn.innerHTML = `<i class="fa-solid fa-rotate-left" aria-hidden="true"></i> ${esc(undoLabel)}`;
        undoBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (undoBtn.disabled) return;
          undoBtn.disabled = true;
          try {
            const res = await undoDamageFromSnapshot(targetActor, exactSnap.id);
            if (!res?.ok) {
              undoBtn.textContent = (res?.alreadyUsed || res?.reason === "already-used")
                ? "Снимок уже использован"
                : "Нет прав / ошибка отката";
              return;
            }
            undoBtn.textContent = undoDoneLabel;
          } catch (err) {
            console.error("[warhammer-dbc] undoDamageFromSnapshot failed:", err);
            undoBtn.disabled = false;
          }
        });
        buttons.push(undoBtn);
      }
    }

    if (!isRollCard) {
      if (buttons.length > 0) {
        const bar = document.createElement("div");
        bar.className = "wda-actions-row wda-injected";
        for (const btn of buttons) bar.appendChild(btn);
        card.appendChild(bar);
      }
      return;
    }

    // ── B. Кнопка «⚔ Контратака (−10)» на успешном Парировании ──────────────
    const isParryCard = /Парирование/i.test(headerText);
    const verdictKind = String(card.dataset.whVerdictKind || "");
    const hasCardSuccess = Boolean(card.querySelector(".roll-outcome .roll-success"))
      || verdictKind === "ok" || verdictKind === "crit"
      || Boolean(card.querySelector(".wh-vx-well.is-ok, .wh-vx-well.is-crit"));
    const parrySuccess = isParryCard && hasCardSuccess;
    if (parrySuccess) {
      const parryName = unescapeHtmlEntities(headerText.replace(/^.*Парирование\s*[—–-]\s*/i, "")).trim();
      const parryActor = findActorFromMessage(message, parryName);
      const msgId = message?.id || null;
      if (parryActor && hasCounterAttack(parryActor) && (isGM || parryActor.isOwner)
        && isCounterAttackAvailable(parryActor, { messageId: msgId })) {
        const cntrBtn = document.createElement("button");
        cntrBtn.type = "button";
        cntrBtn.className = "wda-btn wda-counter-attack-btn";
        cntrBtn.innerHTML = `<i class="fa-solid fa-swords" aria-hidden="true"></i> Контратака (−10)`;
        cntrBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (cntrBtn.disabled) return;
          cntrBtn.disabled = true;
          try {
            const res = await performCounterAttack(parryActor, { messageId: msgId });
            if (res?.blocked) {
              cntrBtn.textContent = "Лимит 1/Раунд исчерпан";
              return;
            }
            cntrBtn.textContent = "✓ Контратака выполнена";
          } catch (err) {
            console.error("[warhammer-dbc] performCounterAttack failed:", err);
            cntrBtn.disabled = false;
          }
        });
        buttons.push(cntrBtn);
      }
    }

    // ── C. Кнопка «🛡 Отринуть Ведьму» на психосилах и Анима-техночудесах (стр. 367) ──
    const psyOppBtn = card.querySelector(".wh-psy-oppose-btn");
    const psyIntBtn = card.querySelector(".wh-psy-interfere-btn");
    const isRealPsy = (psyOppBtn && psyOppBtn.dataset.isPsy !== "0") || Boolean(psyIntBtn);
    if (isRealPsy) {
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
      denyBtn.innerHTML = `<i class="fa-solid fa-shield-halved" aria-hidden="true"></i> Отринуть Ведьму`;
      denyBtn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (denyBtn.dataset.wdaBusy === "1") return;
        const tokens = getSelfDefenseTokens();
        if (!tokens.length) {
          globalThis.ui?.notifications?.warn?.("⚠️ Выделите подконтрольный вам токен защитника для «Отринуть Ведьму»!");
          return;
        }
        denyBtn.dataset.wdaBusy = "1";
        denyBtn.disabled = true;
        try {
          let acted = false;
          for (const tok of tokens) {
            const defActor = tok?.actor ?? tok?.document?.actor;
            if (!defActor) continue;
            if (!isGM && !defActor.isOwner) {
              globalThis.ui?.notifications?.warn?.(`Нет прав использовать «Отринуть Ведьму» за «${defActor.name}».`);
              continue;
            }
            acted = true;
            await rollDenyTheWitch(defActor, { casterDeg, casterThr, powerName, casterName });
          }
          if (!acted) {
            globalThis.ui?.notifications?.warn?.("⚠️ Выделите свой токен защитника для «Отринуть Ведьму»!");
          }
        } finally {
          denyBtn.dataset.wdaBusy = "0";
          denyBtn.disabled = false;
        }
      });
      buttons.push(denyBtn);
    }

    // ── D. Кнопки «✨ Переброс: <Талант>» (СТРОГО на провалах; Knife Fighter — урон на попадании ножом) ──
    const cardKind = detectCardKind(message, message?.content || card.innerHTML || contentText);
    const actingActor = findActorFromMessage(message);
    if (cardKind && cardKind !== "damage" && actingActor && (isGM || actingActor.isOwner)) {
      const atkFlag = getFlag(message, NS, "attack");
      const weapon = atkFlag?.itemId ? actingActor.items?.get?.(atkFlag.itemId) : null;
      const failedRoll = isFailedRollCard(card, cardKind, contentText);
      const hitSuccess = hasCardSuccess;
      const msgId = message?.id || null;
      const candidates = detectRerollCandidates(actingActor, cardKind, { weapon, messageId: msgId });
      const parsedThr = atkFlag?.threshold ?? parseThresholdFromCardText(contentText);

      // Извлекаем исходный dataset кнопки урона (зона попадания и спец. свойства оружия для Knife Fighter)
      const origDmgBtn = card.querySelector(".wh-apply-dmg-btn");
      const origDamageDataset = origDmgBtn?.dataset ? { ...origDmgBtn.dataset } : null;

      for (const cand of candidates) {
        if (cand.rerollType === "damage") {
          if (!hitSuccess || !weapon || !isKnifeWeapon(weapon)) continue;
        } else {
          if (!failedRoll) continue;
        }

        const rrBtn = document.createElement("button");
        rrBtn.type = "button";
        rrBtn.className = "wda-btn wda-reroll-btn";
        const rrIco = document.createElement("i");
        rrIco.className = "fa-solid fa-dice-d20";
        rrIco.setAttribute("aria-hidden", "true");
        rrBtn.append(
          rrIco,
          document.createTextNode(cand.rerollType === "damage"
            ? ` Переброс урона: ${cand.label}`
            : ` Переброс: ${cand.label}`)
        );
        rrBtn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (rrBtn.disabled) return;
          rrBtn.disabled = true;
          try {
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
              aimTarget: atkFlag?.aimTarget ?? null,
              attackOpts: atkFlag?.opts || {},
              alreadyIncremented: cardKind === "bleeding",
              threshold: parsedThr ?? (Number(actingActor.system?.characteristics?.[charKey]?.total) || 0),
              contextLabel: headerText,
              hitLocation: origDamageDataset?.hitLocation || undefined,
              origDamageDataset
            });
            if (res?.blocked) {
              rrBtn.textContent = `Лимит исчерпан (${cand.label})`;
              return;
            }
            rrBtn.textContent = `✓ Переброс (${cand.label})`;
          } catch (err) {
            console.error("[warhammer-dbc] executeTalentReroll failed:", err);
            rrBtn.disabled = false;
          }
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
