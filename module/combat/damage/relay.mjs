// module/combat/damage/relay.mjs
// Применение урона к токенам, GM-релей чужих целей и подбор кандидатов.

import {
  validateDamageRelay,
  resolveAuthorizedScene,
  sendGmRequest,
  registerGmRequestHandler,
  installGmRelay
} from "../../helpers/socket-auth.mjs";
import { safeUuidSync } from "../../helpers/actor-resolve.mjs";
import { applyDamageToActor } from "./apply-character.mjs";
import { applyVolleyToHorde } from "./apply-horde.mjs";
import { ignoresTelepathy } from "../../elite/xenos-passives.mjs";
import { arenaAttacker } from "../../elite/wych-arena.mjs";

const getDialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2;

/** Применить урон к токену: свой — сразу, чужой — через активного ГМа (User-флаг релей). */
export async function applyDamageToToken(token, damageData, { attackMessageId = "" } = {}) {
  const doc = token?.document ?? token;
  const actor = token?.actor ?? doc?.actor;
  if (!actor) return false;
  if (attackMessageId && ignoresTelepathy(actor, globalThis.game?.messages?.get?.(attackMessageId))) {
    globalThis.ui?.notifications?.info?.(actor.name + " · иммунитет к Телепатии.");
    return true;
  }
  const list = (Array.isArray(damageData) ? damageData : [damageData]).map(d => ({ ...d, targetTokenUuid: doc?.uuid || "" }));
  const needsOwner = list.some(d => d.arenaHit && arenaAttacker(d.arenaHit)?.isOwner === false);
  if (actor.isOwner && !needsOwner) {
    await applyDamageList(actor, list);
    return true;
  }
  if (!game.users.activeGM) {
    ui.notifications.warn("Нужен ГМ в игре, чтобы применить урон к чужому персонажу.");
    return false;
  }
  const sent = await sendGmRequest("whApplyDamage", {
    tokenUuid: doc.uuid,
    damageData: list,
    attackMessageId
  });
  if (sent) {
    ui.notifications.info(`Урон отправлен ГМу → ${doc.name}`);
    return true;
  }
  return false;
}

/** Несколько попаданий: Орде — одним залпом, остальным — по очереди. */
export async function applyDamageList(actor, list) {
  if (actor.type === "horde" && list.length > 1) return applyVolleyToHorde(actor, list);
  let items = list;
  // Мк III с тыльной бронёй: спрашиваем про заднюю арку 1 раз на весь залп, а не N модальных окон.
  if (actor.type !== "horde" && actor.type !== "vehicle" && list.length > 1 && actor.system?.absorption?.rear) {
    const needsRearPrompt = list.some(d =>
      d.rearAttack === undefined && !d.ignoreArmor && !d.unsoakable && !d.warpSoak
      && d.hitLocation !== "Сочленение / Шея" && d.hitLocation !== "Глаз (Голова)"
    );
    if (needsRearPrompt) {
      const DialogV2 = getDialogV2();
      const rear = DialogV2?.confirm ? await DialogV2.confirm({
        window: { title: `Атака по ${actor.name}` },
        classes: ["warhammer-dbc"],
        content: `<p>На цели броня с ослабленным тылом. Залп (${list.length} попад.) пришёл с <b>задней арки 180°</b>?</p>`,
        rejectClose: false
      }) : false;
      items = list.map(d => (d.rearAttack === undefined ? { ...d, rearAttack: Boolean(rear) } : d));
    }
  }
  for (const d of items) await applyDamageToActor(actor, d);
}

let _damageRelayRegistered = false;

/** Идемпотентная регистрация GM-обработчика whApplyDamage. */
export function registerDamageRelay() {
  if (_damageRelayRegistered) return;
  _damageRelayRegistered = true;
  installGmRelay();
  registerGmRequestHandler("whApplyDamage", async (msg, requester) => {
    if (!requester || typeof msg?.tokenUuid !== "string" || !msg.tokenUuid) return;
    let doc = null;
    try { doc = await fromUuid(msg.tokenUuid); } catch { doc = null; }
    const actor = doc?.actor;
    const message = msg.attackMessageId ? game.messages?.get(msg.attackMessageId) : null;
    const scene = resolveAuthorizedScene(doc, requester);
    const check = validateDamageRelay({ ...msg, userId: requester.id }, {
      users: game.users,
      actor,
      token: doc,
      message,
      combat: game.combat,
      scene
    });
    if (!check.ok) {
      console.warn(`Warhammer DBC | whApplyDamage отклонён: ${check.reason}`, msg);
      return;
    }
    if (!ignoresTelepathy(actor, message)) await applyDamageList(actor, check.hits);
  });
}

/** Токены целей атаки: отмеченные сейчас → сохранённые в карточке → выделенные. */
export function damageCandidates(storedUuids = []) {
  const targets = [...(game.user?.targets ?? [])];
  if (targets.length) return targets;
  const stored = (storedUuids || []).map(safeUuidSync).filter(Boolean).map(d => d.object ?? d);
  if (stored.length) return stored;
  return canvas.tokens?.controlled ?? [];
}
