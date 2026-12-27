// module/apps/nexus/teleport.mjs
// Телепортация токенов между сценами Нексуса (исполняется активным ГМ; локально или через GM-релей).

import { NEXUS_SCOPE, SCENE_FLAG, sceneNexus } from "../../constants/scene-nexus.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";

// Уведомить инициатора: себе — тост; игроку — через флаг его User (document-sync,
// надёжнее сырого сокета). Игрок ловит флаг в хуке updateUser.
function _nexusNotify(requester, kind, text) {
  if (!requester || requester.id === game.user.id) {
    ui.notifications?.[kind === "error" ? "error" : kind === "info" ? "info" : "warn"](text);
    return;
  }
  try {
    game.users.get(requester.id)
      ?.setFlag(NEXUS_SCOPE, "nexusGoto", { msg: { kind, text }, ts: Date.now() })
      ?.catch(err => console.warn("warhammer-dbc | nexusNotify:", err));
  } catch (err) {
    console.warn("warhammer-dbc | nexusNotify:", err);
  }
}

const MAX_TELEPORT_TOKENS = 50;
const _inFlightTeleport = new Set();

// data: { fromSceneId, toSceneId, tokenIds:[] }; requester — User-инициатор.
export async function execSceneTeleport(data, requester) {
  const lockedKeys = [];
  try {
    if (!requester || !data || typeof data !== "object") return;
    const from = game.scenes.get(data.fromSceneId);
    const to   = game.scenes.get(data.toSceneId);
    if (!from || !to) { console.warn("Нексус: сцена не найдена", data); return; }
    if (from.id === to.id) return;
    const nx = sceneNexus(to);
    if (!requester.isGM) {
      const canAccessFrom = Boolean(
        from.active
        || requester.viewedScene === from.id
        || from.testUserPermission?.(requester, "OBSERVER")
      );
      if (!canAccessFrom) {
        console.warn("Warhammer DBC | Нексус: отказ — нет доступа к исходной сцене", { from: from.id, by: requester.name });
        _nexusNotify(requester, "warn", "Нексус: нет доступа к исходной сцене.");
        return;
      }
      if (!nx.open) {
        console.warn("Warhammer DBC | Нексус: отказ — целевая сцена закрыта", { to: to.id, by: requester.name });
        _nexusNotify(requester, "warn", `Нексус: переход на «${to.name}» закрыт.`);
        return;
      }
    }

    const rawIds = Array.isArray(data.tokenIds) ? data.tokenIds : [];
    const uniqueIds = [...new Set(rawIds.filter(id => typeof id === "string" && id.length > 0))].slice(0, MAX_TELEPORT_TOKENS);
    if (rawIds.length > MAX_TELEPORT_TOKENS) {
      console.warn(`Warhammer DBC | Нексус: число токенов ограничено до ${MAX_TELEPORT_TOKENS}`, { total: rawIds.length, by: requester.name });
    }

    const grid = to.grid?.size || 100;
    const cx = Number(to.width)  || (grid * 20);
    const cy = Number(to.height) || (grid * 20);
    const minX = Number.isFinite(to.dimensions?.sceneX) ? to.dimensions.sceneX : 0;
    const minY = Number.isFinite(to.dimensions?.sceneY) ? to.dimensions.sceneY : 0;
    const rectW = Number(to.dimensions?.sceneWidth) || cx;
    const rectH = Number(to.dimensions?.sceneHeight) || cy;
    const maxBoundX = Number(to.dimensions?.width) || (minX + rectW);
    const maxBoundY = Number(to.dimensions?.height) || (minY + rectH);
    const base = (nx.entry && Number.isFinite(nx.entry.x) && Number.isFinite(nx.entry.y))
      ? { x: nx.entry.x, y: nx.entry.y }
      : { x: Math.round(minX + rectW / 2), y: Math.round(minY + rectH / 2) };

    console.log("Warhammer DBC | Нексус: приём телепорта", { from: from.name, to: to.name, tokenIds: uniqueIds, by: requester.name });

    const news = [], dels = [], originals = [];
    const occupied = Array.from(to.tokens?.values?.() ?? [], t => ({
      x: t.x, y: t.y, w: (Number(t.width) || 1) * grid, h: (Number(t.height) || 1) * grid
    }));
    // Search outwards from the entry point, including cells towards the interior at an edge.
    const place = (w, h) => {
      if (w > maxBoundX || h > maxBoundY) return null;
      const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
      const cx = clamp(base.x, maxBoundX - w), cy = clamp(base.y, maxBoundY - h);
      const limit = Math.ceil(Math.max(maxBoundX, maxBoundY) / grid);
      for (let r = 0; r <= limit; r++) {
        for (let dy = -r; dy <= r; dy++) {
          const step = Math.abs(dy) === r ? 1 : r * 2;
          for (let dx = -r; dx <= r; dx += step) {
            const x = clamp(cx + dx * grid, maxBoundX - w);
            const y = clamp(cy + dy * grid, maxBoundY - h);
            if (occupied.some(t => x < t.x + t.w && x + w > t.x && y < t.y + t.h && y + h > t.y)) continue;
            occupied.push({ x, y, w, h });
            return { x, y };
          }
        }
      }
      return null;
    };
    let missing = 0, denied = 0, busy = 0;
    for (const tid of uniqueIds) {
      const lockKey = `${from.id}:${tid}`;
      if (_inFlightTeleport.has(lockKey)) { busy++; continue; }
      const tok = from.tokens.get(tid);
      if (!tok) { missing++; console.warn("Нексус: токен не найден на сцене-источнике", tid); continue; }
      if (!requester.isGM) {
        const ownsTok = Boolean(
          tok.actor?.testUserPermission?.(requester, "OWNER")
          || tok.testUserPermission?.(requester, "OWNER")
        );
        if (tok.hidden || !ownsTok) {
          denied++;
          console.warn("Warhammer DBC | Нексус: отклонён телепорт чужого или скрытого токена", {
            tid, name: tok.name, hidden: !!tok.hidden, by: requester.name
          });
          continue;
        }
      }
      _inFlightTeleport.add(lockKey);
      lockedKeys.push(lockKey);
      const obj = tok.toObject();
      delete obj._id;
      const tokW = Math.max(1, Number(obj.width) || 1) * grid;
      const tokH = Math.max(1, Number(obj.height) || 1) * grid;
      const position = place(tokW, tokH);
      if (!position) {
        _nexusNotify(requester, "warn", "Нексус: недостаточно свободного места для всей группы.");
        return false;
      }
      originals.push(tok.toObject());
      news.push({ ...obj, ...position }); dels.push(tid);
    }
    if (!news.length) {
      if (busy && !denied && !missing) return;
      const text = denied ? "Нексус: нельзя перемещать чужие или скрытые токены."
                 : missing ? "Нексус: токен не найден на исходной сцене."
                           : "Нексус: не передано ни одного токена.";
      _nexusNotify(requester, "warn", text);
      return;
    }

    const created = await to.createEmbeddedDocuments("Token", news);
    const undoCopies = async () => {
      const ids = (created || []).map(t => t.id).filter(Boolean);
      if (!ids.length) return;
      await to.deleteEmbeddedDocuments("Token", ids);
      if (ids.some(id => to.tokens?.has?.(id))) {
        _nexusNotify(requester, "error", "Нексус: на целевой сцене остались копии. Проверьте жетоны вручную.");
      }
    };
    if (created?.length !== news.length) {
      await undoCopies();
      _nexusNotify(requester, "warn", "Нексус: создана только часть жетонов. Перенос отменён.");
      return false;
    }
    try {
      await from.deleteEmbeddedDocuments("Token", dels);
      if (dels.some(id => from.tokens.has(id))) throw new Error("Не все исходные жетоны удалены.");
    } catch (err) {
      // Restore missing originals with their original IDs before removing any copies.
      const lost = originals.filter(doc => !from.tokens.has(doc._id));
      if (lost.length) await from.createEmbeddedDocuments("Token", lost, { keepId: true });
      if (dels.every(id => from.tokens.has(id))) await undoCopies();
      else _nexusNotify(requester, "error", "Нексус: часть исходных жетонов не восстановлена. Копии сохранены.");
      _nexusNotify(requester, "warn", "Нексус: переход прерван. " + err.message);
      return false;
    }

    // Дать ПУТЕШЕСТВЕННИКУ (и только ему) право видеть целевую сцену для view().
    // Персональное право (ownership.<userId>) фиксируем в grantedUsers, чтобы при закрытии сцены отозвать.
    if (!requester.isGM && !to.testUserPermission(requester, "OBSERVER")) {
      try {
        const prevGranted = Array.isArray(nx.grantedUsers) ? nx.grantedUsers : [];
        const nextGranted = prevGranted.includes(requester.id) ? prevGranted : [...prevGranted, requester.id];
        await to.update({
          [`ownership.${requester.id}`]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
          [`flags.${NEXUS_SCOPE}.${SCENE_FLAG}.grantedUsers`]: nextGranted
        });
      } catch (e) { console.warn("Нексус: не удалось выдать право просмотра", e); }
    }

    ui.notifications?.info(`Нексус: ${created.length} токен(ов) → «${to.name}» (${requester.name}).`);

    // Показать целевую сцену путешественнику: сам — view(); игрок — через флаг
    // его User (его хук updateUser вызовет view() на его клиенте).
    if (requester.id === game.user.id) {
      try {
        await to.view();
      } catch (e) {
        console.error("Warhammer DBC | Нексус view():", e);
        ui.notifications?.error(`Нексус: токены перенесены на «${to.name}», но не удалось открыть сцену.`);
      }
    } else {
      try {
        const userDoc = game.users.get(requester.id);
        if (!userDoc) throw new Error(`User ${requester.id} not found`);
        await userDoc.setFlag(NEXUS_SCOPE, "nexusGoto", { toSceneId: to.id, ts: Date.now() });
      } catch (e) {
        console.error("Warhammer DBC | Нексус nexusGoto setFlag:", e);
        ui.notifications?.error(`Нексус: токены перенесены на «${to.name}», но не удалось переключить сцену игроку ${requester.name}.`);
      }
    }
    return true;
  } catch (e) {
    console.error("Warhammer DBC | Нексус телепорт:", e);
    _nexusNotify(requester, "error", `Нексус: ошибка перемещения — ${e?.message || e}`);
  } finally {
    for (const k of lockedKeys) _inFlightTeleport.delete(k);
  }
}

/**
 * Возвращает токены для переноса: сначала явно выделенные на канве, а для игрока (не-ГМ)
 * при пустом выделении — его собственный токен персонажа на текущей сцене (если он один).
 */
export function resolveTeleportTokens() {
  const controlled = canvas?.tokens?.controlled || [];
  if (controlled.length) return { tokens: controlled, auto: false };
  if (game.user.isGM) return { tokens: [], auto: false };
  const placeables = canvas?.tokens?.placeables || [];
  const mine = placeables.filter(t => !t.document?.hidden && (
    t.actor?.testUserPermission?.(game.user, "OWNER")
    || t.document?.testUserPermission?.(game.user, "OWNER")
  ));
  if (mine.length === 1) return { tokens: mine, auto: true };
  const charId = game.user.character?.id;
  if (charId) {
    const byChar = mine.filter(t => t.actor?.id === charId);
    if (byChar.length === 1) return { tokens: byChar, auto: true };
  }
  return { tokens: [], auto: false };
}

export async function requestSceneTeleport(sceneId) {
  const { tokens: controlled } = resolveTeleportTokens();
  const from = canvas?.scene;
  const to   = game.scenes.get(sceneId);
  if (!to || !from) return;
  if (to.id === from.id) { ui.notifications?.info("Токен уже на этой сцене."); return; }
  if (!controlled.length) { ui.notifications?.warn("Сначала выберите токен на текущей сцене."); return; }
  if (!game.user.isGM && !sceneNexus(to).open) { ui.notifications?.warn("Этот переход закрыт Мастером."); return; }

  const reqData = {
    fromSceneId: from.id,
    toSceneId: to.id,
    tokenIds: controlled.map(t => t.id)
  };

  if (game.user.isGM) {
    await execSceneTeleport(reqData, game.user);
    return;
  }
  if (!game.users.activeGM) { ui.notifications?.error("Нет активного Мастера — перемещение невозможно."); return; }
  try {
    const sent = await sendGmRequest("nexusTeleport", reqData);
    if (!sent) {
      ui.notifications?.error("Нет активного Мастера — перемещение невозможно.");
      return;
    }
    ui.notifications?.info(`Перемещение на «${to.name}»…`);
  } catch (err) {
    console.error("Warhammer DBC | Нексус запрос телепорта:", err);
    ui.notifications?.error(`Нексус: не удалось отправить запрос — ${err?.message || err}`);
  }
}
