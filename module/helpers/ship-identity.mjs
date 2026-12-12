// module/helpers/ship-identity.mjs
// Общая логика подбора арта, размера и отношения токена корабля по классу корпуса.
// Вынесено из boot/tokens.mjs, чтобы apps/ship-forge.mjs и boot/tokens.mjs разделяли её без циклов.
// Тяжёлый каталог моделей кораблей (ship-tokens.mjs -> ship-models.mjs ~136 КБ) грузится лениво.

/** Системная (не кастомная) текстура корабля, которую безопасно заменять авто-подбором. */
export function isSystemShipArt(src) {
  if (!src) return true;
  const s = String(src);
  return /mystery-man\.svg$/i.test(s)
    || s.startsWith("systems/warhammer-dbc/assets/ship-icons/")
    || s.startsWith("systems/warhammer-dbc/assets/ships/")
    || s === "systems/warhammer-dbc/assets/actor-icons/ship.svg";
}

export function buildShipTokenDiff(tok, id, fit, normTint, targetTint, { forceArt = false } = {}) {
  const u = {};
  let dirty = false;
  const curSrc = tok?.texture?.src;
  const canReplaceArt = forceArt || isSystemShipArt(curSrc);
  if (canReplaceArt && curSrc !== id.icon) { u["texture.src"] = id.icon; dirty = true; }
  if (canReplaceArt && normTint(tok?.texture?.tint) !== targetTint) { u["texture.tint"] = id.tint; dirty = true; }
  if (tok?.texture?.fit !== fit) { u["texture.fit"] = fit; dirty = true; }
  if (tok?.width !== id.width) { u.width = id.width; dirty = true; }
  if (tok?.height !== id.height) { u.height = id.height; dirty = true; }
  if (tok?.disposition !== id.disposition) { u.disposition = id.disposition; dirty = true; }
  return dirty ? u : null;
}

export async function applyShipIdentity(actor, { forceArt = false } = {}) {
  if (!actor || actor.type !== "ship") return;
  if (game.users.activeGM !== game.user) return;   // применяет ровно один ГМ
  const { computeShipIdentity } = await import("../constants/ship-tokens.mjs");
  const id = computeShipIdentity(actor);
  if (!id) return;
  const fit = id.fit || "cover";
  const normTint = (v) => (v == null || v === "" ? null : String(v).toLowerCase());
  const targetTint = normTint(id.tint);
  try {
    // Непривязанный токен корабля: обновляем ТОЛЬКО этот конкретный токен, не трогая
    // базовый прототип и соседние непривязанные токены на сценах!
    if (actor.isToken) {
      const tok = actor.token;
      if (tok) {
        const diff = buildShipTokenDiff(tok, id, fit, normTint, targetTint, { forceArt });
        if (diff) await tok.update(diff);
      }
      if ((forceArt || isSystemShipArt(actor.img)) && actor.img !== id.icon) {
        await actor.update({ img: id.icon });
      }
      return;
    }

    const pt = actor.prototypeToken;
    const actorUpd = {};
    if ((forceArt || isSystemShipArt(actor.img)) && actor.img !== id.icon) actorUpd.img = id.icon;
    const ptCanArt = forceArt || isSystemShipArt(pt?.texture?.src);
    if (ptCanArt && pt?.texture?.src !== id.icon) actorUpd["prototypeToken.texture.src"] = id.icon;
    if (ptCanArt && normTint(pt?.texture?.tint) !== targetTint) actorUpd["prototypeToken.texture.tint"] = id.tint;
    if (pt?.texture?.fit !== fit) actorUpd["prototypeToken.texture.fit"] = fit;
    if (pt?.width !== id.width) actorUpd["prototypeToken.width"] = id.width;
    if (pt?.height !== id.height) actorUpd["prototypeToken.height"] = id.height;
    if (pt?.disposition !== id.disposition) actorUpd["prototypeToken.disposition"] = id.disposition;
    if (Object.keys(actorUpd).length) await actor.update(actorUpd);

    for (const scene of game.scenes) {
      // Только ПРИВЯЗАННЫЕ токены базового корабля (непривязанные живут независимо).
      const toks = scene.tokens.filter(t => t.actorId === actor.id && t.actorLink);
      if (!toks.length) continue;
      const updates = [];
      for (const t of toks) {
        const diff = buildShipTokenDiff(t, id, fit, normTint, targetTint, { forceArt });
        if (diff) updates.push({ _id: t.id, ...diff });
      }
      if (updates.length) await scene.updateEmbeddedDocuments("Token", updates);
    }
  } catch (e) { console.warn("Warhammer DBC | applyShipIdentity:", e); }
}
