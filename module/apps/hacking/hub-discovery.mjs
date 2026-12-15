// module/apps/hacking/hub-discovery.mjs
// Обнаружение актёра-оператора, запертых дверей сцены, когитаторов мира и пользовательских пресетов.

import {
  HACK_DIFFICULTY_TIERS,
  HACK_GAME_MAP,
  hackLevelToTier
} from "../../constants/hacking-minigames.mjs";
import { NS } from "./hub-fields.mjs";

export function resolveOperatorActor(explicitActor = null) {
  if (explicitActor) return explicitActor;
  const tok = canvas?.tokens?.controlled?.find(t => t.actor?.isOwner)?.actor;
  if (tok) return tok;
  if (game.user?.character) return game.user.character;
  return game.actors?.find(a => a.type === "character" && a.isOwner && a.hasPlayerOwner)
    || game.actors?.find(a => a.type === "character" && a.isOwner)
    || null;
}

export function listLockedDoorsOnScene(scene = canvas?.scene) {
  if (!scene?.walls) return [];
  const lockedState = CONST.WALL_DOOR_STATES?.LOCKED ?? 2;
  const out = [];
  let idx = 0;
  for (const w of scene.walls) {
    if (!w || Number(w.door) <= 0 || Number(w.ds) !== lockedState) continue;
    if (w.getFlag?.(NS, "hackBlocked") === true) continue;
    if (Number(w.door) === 2 && !game.user?.isGM) continue;
    idx++;
    const kind = String(w.getFlag?.(NS, "hackLockKind") || "mechanical");
    const level = Math.max(1, Math.min(10, Math.trunc(Number(w.getFlag?.(NS, "hackLevel")) || 4)));
    const rawGame = String(w.getFlag?.(NS, "hackGame") || (kind === "mechanical" ? "lockpick" : "auto"));
    const infoWard = Math.max(0, Math.trunc(Number(w.getFlag?.(NS, "hackInfoWard")) || 0));
    const playerSelf = w.getFlag?.(NS, "hackPlayerSelf") === true;
    const tier = hackLevelToTier(level);
    const tierMeta = HACK_DIFFICULTY_TIERS[tier - 1] || HACK_DIFFICULTY_TIERS[1];
    const customName = String(w.getFlag?.(NS, "hackName") || "").trim();
    const isMech = kind === "mechanical";
    const gLabel = rawGame === "auto"
      ? (isMech ? "Отмычки / Затвор" : "Авто (электронный)")
      : (HACK_GAME_MAP[rawGame]?.label || rawGame);
    out.push({
      id: w.id,
      wall: w,
      name: customName || `Запертая дверь #${idx}`,
      kind,
      kindLabel: isMech ? "Механический замок" : "Электронный шлюз",
      level,
      infoWard,
      playerSelf,
      tier,
      tierLabel: tierMeta.label,
      tierColor: tierMeta.color,
      gameKey: rawGame,
      gameLabel: gLabel,
      icon: isMech ? "fa-key" : "fa-microchip"
    });
  }
  return out;
}

export function listAccessibleCogitators() {
  const out = [];
  const SEC_NAMES = { open: "Нет", low: "Низкая", mid: "Средняя", high: "Высокая", max: "Максимальная" };
  for (const j of (game.journal || [])) {
    const d = j.flags?.[NS]?.cogitator;
    if (!d) continue;
    out.push({
      id: j.id,
      title: d.title || j.name || "Когитатор",
      security: d.security || "mid",
      secLabel: SEC_NAMES[d.security] || "Средняя",
      infoWard: Math.max(0, Math.trunc(Number(d.infoWard) || 0)),
      hackGame: d.hackGame || "auto",
      playerSelf: d.allowPlayerSelfHack === true,
      startPage: d.startPage || d.pages?.[0]?.id || "",
      hacked: Array.isArray(d.hackedPages) && d.hackedPages.length > 0
    });
  }
  return out.slice(0, 24);
}

export function readCustomPresets() {
  try {
    const raw = game.settings?.get?.(NS, "hackPresets");
    return Array.isArray(raw) ? raw.filter(p => p && p.id && p.name) : [];
  } catch {
    return [];
  }
}

export function formatPresetEntry(p, isCustom) {
  const sts = Array.isArray(p.stages) && p.stages.length ? p.stages : [{ gameKey: p.gameKey || "auto", level: p.level ?? 5 }];
  const stageSummary = sts.length > 1
    ? `${sts.length} этапов: ${sts.map(x => HACK_GAME_MAP[x.gameKey]?.short || "Авто").join(" → ")}`
    : (HACK_GAME_MAP[sts[0].gameKey]?.label || "Автоподбор");
  return {
    ...p,
    custom: isCustom,
    icon: p.icon || HACK_GAME_MAP[sts[0].gameKey]?.icon || "fa-star",
    level: p.level ?? sts[0].level ?? 5,
    stageSummary
  };
}
