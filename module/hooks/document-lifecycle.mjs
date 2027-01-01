import { applyDefilementCost } from "../constants/ship-corruption.mjs";
// module/hooks/document-lifecycle.mjs
// Централизованные хуки жизненного цикла документов (вынесены из top-level модулей листов):
// - пресет сигилов/токенов и псайкерства для daemon и demonPrince (preCreateActor / updateActor)
// - синхронизация рейтинга щита «Нимб Варп-Пламени» с текущим Фавором Демон-Принца
// - очистка урона у торпедных аппаратов корабля (preCreateItem)

import { DAEMON_SIGILS, daemonSigilMeta } from "../constants/demon-core.mjs";
import { actorChangesAffectItemSkin } from "../constants/item-skins.mjs";
import { batchUpdateActors } from "../helpers/batch-update.mjs";

const DAEMON_INFAMY_RANKS = new Set(["herald", "greater", "prince", "lord"]);

/** Типы актёров, которые не могут выбираться персонажем игрока в UserConfig (User.character). */
export const NON_PLAYER_CHARACTER_TYPES = Object.freeze(new Set(["starSystem", "ship", "vehicle", "horde"]));

/** Можно ли назначить актёра персонажем игрока (character, daemon, demonPrince и т.п.). */
export function isSelectablePlayerCharacterActor(actor) {
  if (!actor) return false;
  const type = String(actor.type || "").trim();
  return Boolean(type) && !NON_PLAYER_CHARACTER_TYPES.has(type);
}

function _lookupActor(actors, id) {
  if (!id || !actors) return null;
  if (typeof actors.get === "function") return actors.get(id) || null;
  if (Array.isArray(actors)) return actors.find(a => (a?.id ?? a?._id) === id) || null;
  return null;
}

/**
 * Убирает неподходящие типы актёров (звёздные системы, корабли, технику, орды)
 * из выбора персонажа в окне настроек пользователя (UserConfig) и очищает пустые optgroup.
 */
export function filterUserConfigCharacterOptions(html, actors = globalThis.game?.actors) {
  const root = (typeof globalThis.HTMLElement === "function" && html instanceof globalThis.HTMLElement)
    ? html
    : (html?.[0] ?? html);
  if (!root || typeof root.querySelectorAll !== "function") return 0;

  let removed = 0;
  for (const sel of Array.from(root.querySelectorAll('select[name="character"]'))) {
    const prevVal = String(sel.value || "").trim();
    for (const opt of Array.from(sel.querySelectorAll("option"))) {
      const val = String(opt.value || "").trim();
      if (!val) continue;
      const actor = _lookupActor(actors, val);
      if (actor && !isSelectablePlayerCharacterActor(actor)) {
        opt.remove();
        removed++;
      }
    }
    for (const grp of Array.from(sel.querySelectorAll("optgroup"))) {
      if (!grp.querySelector("option")) grp.remove();
    }
    if (prevVal) {
      const prevActor = _lookupActor(actors, prevVal);
      if (prevActor && !isSelectablePlayerCharacterActor(prevActor)) {
        sel.value = "";
      }
    }
  }

  for (const radio of Array.from(root.querySelectorAll('input[name="character"]'))) {
    const val = String(radio.value || "").trim();
    if (!val) continue;
    const actor = _lookupActor(actors, val);
    if (actor && !isSelectablePlayerCharacterActor(actor)) {
      const row = radio.closest?.("li, .actor, .character, label") || radio;
      row.remove();
      removed++;
    }
  }

  return removed;
}

/**
 * Защита preUpdateUser: запрещает сохранять звёздную систему, корабль, технику или орду
 * в качестве User.character. Возвращает false, если в изменении был только character.
 */
export function guardUserCharacterUpdate(
  changes,
  actors = globalThis.game?.actors,
  notify = (msg) => globalThis.ui?.notifications?.warn?.(msg)
) {
  const charId = changes?.character;
  if (!charId) return;
  const actor = _lookupActor(actors, charId);
  if (!actor || isSelectablePlayerCharacterActor(actor)) return;
  notify?.(`Актёр «${actor.name || charId}» не может быть выбран персонажем игрока.`);
  const keys = Object.keys(changes).filter(k => k !== "_id");
  if (keys.length === 1 && keys[0] === "character") return false;
  delete changes.character;
}
let _daemonMechCache = null;
async function _loadDaemonMechanics() {
  if (_daemonMechCache) return _daemonMechCache;
  const m = await import("../constants/demon-mechanics.mjs");
  _daemonMechCache = {
    DEMON_LOCI: m.DEMON_LOCI,
    DAEMON_GIFTS_MAP: Object.fromEntries([...m.HERALD_GIFTS, ...m.GREATER_GIFTS].map(g => [g.key, g]))
  };
  return _daemonMechCache;
}

let _registered = false;
let _fatigueSyncInstalled = false;

/**
 * Идемпотентная двусторонняя синхронизация `system.fatigue.value` ↔ `system.conditions.fatigued` / `fatiguedLevel`.
 * Вынесена из слоя sheets в слой hooks (preUpdateActor).
 */
export function installFatigueSyncHook() {
  if (_fatigueSyncInstalled || typeof globalThis.Hooks?.on !== "function") return;
  _fatigueSyncInstalled = true;
  globalThis.Hooks.on("preUpdateActor", (actor, change) => {
    if (actor?.type === "ship") return applyDefilementCost(actor.system, change);
    if (!["character", "daemon", "demonPrince"].includes(actor?.type)) return;
    const fu = globalThis.foundry?.utils;
    if (!fu) return;
    const hasFat  = fu.hasProperty(change, "system.fatigue.value");
    const hasCond = fu.hasProperty(change, "system.conditions.fatigued");
    const hasLvl  = fu.hasProperty(change, "system.conditions.fatiguedLevel");
    if (!hasFat && !hasCond && !hasLvl) return;

    const curFat  = Math.max(0, Number(actor.system?.fatigue?.value) || 0);
    const curCond = Boolean(actor.system?.conditions?.fatigued);
    const curLvl  = Math.max(0, Number(actor.system?.conditions?.fatiguedLevel) || 0);

    const nextFat  = hasFat  ? Math.max(0, Number(fu.getProperty(change, "system.fatigue.value")) || 0) : curFat;
    const nextCond = hasCond ? Boolean(fu.getProperty(change, "system.conditions.fatigued")) : curCond;
    const nextLvl  = hasLvl  ? Math.max(0, Number(fu.getProperty(change, "system.conditions.fatiguedLevel")) || 0) : curLvl;

    const fatChanged  = hasFat  && nextFat  !== curFat;
    const condChanged = hasCond && nextCond !== curCond;
    const lvlChanged  = hasLvl  && nextLvl  !== curLvl;

    if (fatChanged || (hasFat && !condChanged && !lvlChanged)) {
      fu.setProperty(change, "system.conditions.fatigued", nextFat > 0);
      fu.setProperty(change, "system.conditions.fatiguedLevel", nextFat);
    } else if (condChanged) {
      const synced = nextCond ? Math.max(1, lvlChanged ? nextLvl : (curLvl || curFat || 1)) : 0;
      fu.setProperty(change, "system.fatigue.value", synced);
      fu.setProperty(change, "system.conditions.fatiguedLevel", synced);
    } else if (lvlChanged) {
      fu.setProperty(change, "system.fatigue.value", nextLvl);
      fu.setProperty(change, "system.conditions.fatigued", nextLvl > 0);
    }
  });
}

/** Общая синхронизация аватара, прототипа и активных токенов при смене бога-покровителя. */
async function _syncSigilAndTokens(actor, sigilPaths, meta, extraUpd, logTag) {
  try {
    const upd = { ...extraUpd };
    // Кастомный арт/токен не трогаем — синкаем только если стоит один из сигилов.
    if (sigilPaths.has(actor.img) && actor.img !== meta.sigil) upd.img = meta.sigil;
    const protoSrc = actor.prototypeToken?.texture?.src;
    const protoTint = actor.prototypeToken?.texture?.tint;
    if (sigilPaths.has(protoSrc)) {
      if (protoSrc !== meta.sigil) upd["prototypeToken.texture.src"] = meta.sigil;
      if (String(protoTint ?? "").toLowerCase() !== String(meta.color ?? "").toLowerCase()) {
        upd["prototypeToken.texture.tint"] = meta.color;
      }
    } else if (protoTint) {
      upd["prototypeToken.texture.tint"] = null; // свой арт — без заливки
    }
    if (Object.keys(upd).length) await actor.update(upd);

    // Батчим обновления токенов по сценам с проверкой no-op.
    const byScene = new Map();
    const queueTok = (doc) => {
      const scene = doc?.parent;
      if (!doc || !scene) return;
      let map = byScene.get(scene);
      if (!map) { map = new Map(); byScene.set(scene, map); }
      if (map.has(doc.id)) return;
      const src = doc.texture?.src;
      const tint = doc.texture?.tint;
      const u = { _id: doc.id };
      let dirty = false;
      if (sigilPaths.has(src)) {
        if (src !== meta.sigil) { u["texture.src"] = meta.sigil; dirty = true; }
        if (String(tint ?? "").toLowerCase() !== String(meta.color ?? "").toLowerCase()) {
          u["texture.tint"] = meta.color;
          dirty = true;
        }
      } else if (tint) {
        u["texture.tint"] = null; // свой арт — снять заливку
        dirty = true;
      }
      if (dirty) map.set(doc.id, u);
    };

    if (actor.isToken && actor.token) {
      queueTok(actor.token);
    } else {
      for (const scene of game.scenes ?? []) {
        for (const t of scene.tokens) if (t.actorId === actor.id && t.actorLink) queueTok(t);
      }
      for (const t of actor.getActiveTokens?.(true) ?? []) queueTok(t.document);
    }
    for (const [scene, map] of byScene) {
      const updates = [...map.values()];
      if (updates.length) await scene.updateEmbeddedDocuments("Token", updates);
    }
  } catch (err) {
    console.warn(`warhammer-dbc | ${logTag} allegiance sync:`, err);
  }
}

/** Регистрирует системные хуки preCreateActor / updateActor / preCreateItem / preUpdateActor (идемпотентно). */
export function registerDocumentLifecycleHooks() {
  installFatigueSyncHook();
  if (_registered) return;
  if (typeof globalThis.Hooks?.on !== "function") return;
  _registered = true;

  Hooks.on("preCreateActor", (actor, data) => {
    const type = data?.type || actor?.type;
    const defaultImg = globalThis.CONST?.DEFAULT_TOKEN || "icons/svg/mystery-man.svg";

    if (type === "daemon") {
      const alg = data?.system?.allegiance || "undivided";
      const m = daemonSigilMeta(alg);
      // Демоны по умолчанию — Демонические псайкеры (кроме Кхорна: он ненавидит колдовство).
      const isKhorne = alg === "khorne";
      const patch = {};
      if (!data?.img || data.img === defaultImg) patch.img = m.sigil;
      const protoPatch = {};
      const protoSrc = data?.prototypeToken?.texture?.src;
      if (!protoSrc || protoSrc === defaultImg) protoPatch.texture = { src: m.sigil, tint: m.color };
      if (data?.prototypeToken?.actorLink === undefined) protoPatch.actorLink = true;
      if (Object.keys(protoPatch).length) patch.prototypeToken = protoPatch;
      const sysPatch = {};
      if (data?.system?.isPsyker === undefined) sysPatch.isPsyker = !isKhorne;
      else if (isKhorne && data.system.isPsyker) sysPatch.isPsyker = false;
      if (!data?.system?.psyker?.class) sysPatch.psyker = { class: "daemonic" };
      const initRank = data?.system?.rank || "lesser";
      if (DAEMON_INFAMY_RANKS.has(initRank) && data?.system?.infamyPoints === undefined) {
        const infBase = Number(data?.system?.characteristics?.inf?.base) || 30;
        sysPatch.infamyPoints = Math.max(1, Math.floor(infBase / 10));
      }
      if (Object.keys(sysPatch).length) patch.system = sysPatch;
      if (Object.keys(patch).length) actor.updateSource(patch);
      return;
    }

    if (type === "demonPrince") {
      const m = daemonSigilMeta(data?.system?.allegiance || "undivided");
      const patch = {};
      if (!data?.img || data.img === defaultImg) patch.img = m.sigil;
      const protoPatch = {};
      const protoSrc = data?.prototypeToken?.texture?.src;
      if (!protoSrc || protoSrc === defaultImg) protoPatch.texture = { src: m.sigil, tint: m.color };
      if (data?.prototypeToken?.actorLink === undefined) protoPatch.actorLink = true;
      if (Object.keys(protoPatch).length) patch.prototypeToken = protoPatch;
      if (Object.keys(patch).length) actor.updateSource(patch);
    }
  });

  Hooks.on("updateActor", async (actor, changes, _options, userId) => {
    // Живое обновление открытых листов предметов этого актора при смене его мировоззрения/бога/расы/фракции.
    if (actorChangesAffectItemSkin(changes)) {
      const openApps = new Set([
        ...Object.values(ui.windows ?? {}),
        ...(foundry.applications?.instances?.values?.() ?? [])
      ]);
      for (const app of openApps) {
        const it = app?.item;
        if (it?.documentName === "Item" && it.parent?.id === actor.id && app.rendered) {
          app.render(false);
        }
      }
    }

    if (actor.type === "daemon") {
      const algChanged  = changes?.system?.allegiance !== undefined;
      const rankChanged = changes?.system?.rank !== undefined;
      if (!algChanged && !rankChanged) return;
      const activeGM = game.users.activeGM;
      if (activeGM ? activeGM !== game.user : userId !== game.user.id) return;
      const extraUpd = {};
      const alg = actor.system.allegiance || "undivided";

      if (algChanged) {
        // Кхорн ненавидит колдовство — демон Кхорна не может быть псайкером.
        if (alg === "khorne" && actor.system.isPsyker) extraUpd["system.isPsyker"] = false;
        // При уходе от Кхорна сбрасываем счётчик стаков «Кровь Богу Крови».
        const curBftbg = Number(actor.getFlag?.("warhammer-dbc", "bftbgStacks") ?? actor.flags?.["warhammer-dbc"]?.bftbgStacks ?? 0);
        if (alg !== "khorne" && curBftbg > 0) extraUpd["flags.warhammer-dbc.bftbgStacks"] = 0;
        // Сбрасываем невалидный Локус, если у нового Бога нет такого ключа.
        const { DEMON_LOCI, DAEMON_GIFTS_MAP } = await _loadDaemonMechanics();
        const curLocus = actor.system.activeLocus || "";
        const validLoci = new Set((DEMON_LOCI[alg] || []).map(l => l.key));
        if (curLocus && !validLoci.has(curLocus)) extraUpd["system.activeLocus"] = "";
        // Очищаем Дары, принадлежащие другому Богу (общие god === "all" и дары текущего Бога сохраняются).
        const curGifts = Array.isArray(actor.system.gifts) ? actor.system.gifts : [];
        if (curGifts.length) {
          const validGifts = curGifts.filter(k => {
            const g = DAEMON_GIFTS_MAP[k];
            return g && (g.god === "all" || g.god === alg);
          });
          if (validGifts.length !== curGifts.length) extraUpd["system.gifts"] = validGifts;
        }
      }

      if (rankChanged) {
        const nextRank = actor.system.rank || "lesser";
        if (
          DAEMON_INFAMY_RANKS.has(nextRank)
          && (Number(actor.system.infamyPoints) || 0) <= 0
          && changes?.system?.infamyPoints === undefined
        ) {
          const infObj = actor.system.characteristics?.inf || {};
          const infBonus = Math.max(1, Number(infObj.bonus) || Math.floor((Number(infObj.total ?? infObj.base) || 20) / 10));
          extraUpd["system.infamyPoints"] = infBonus;
        }
      }

      if (algChanged) {
        await _syncSigilAndTokens(actor, DAEMON_SIGILS, daemonSigilMeta(alg), extraUpd, "daemon");
      } else if (Object.keys(extraUpd).length) {
        await actor.update(extraUpd);
      }
      return;
    }

    if (actor.type === "demonPrince") {
      const activeGM = game.users.activeGM;
      if (activeGM ? activeGM !== game.user : userId !== game.user.id) return;
      // Синхронизация рейтинга щита «Нимб Варп-Пламени» с текущим Фавором (10×текущий Фавор).
      if (foundry.utils.hasProperty(changes, "system.dp.favor")) {
        try {
          const haloGiftIds = new Set((actor.system.dp?.gifts || []).filter(g => g.key === "warpflameHalo").map(g => g.id));
          const curFavor = Math.max(0, Number(actor.system.dp?.favor) || 0);
          const rmax = 10 * Math.max(1, curFavor);
          const shieldUpd = actor.items
            .filter(i => i.type === "forcefield" && (i.getFlag?.("warhammer-dbc", "dpGiftKey") === "warpflameHalo" || haloGiftIds.has(i.getFlag?.("warhammer-dbc", "dpGift"))))
            .map(i => {
              const isActive = (i.system?.status || "active") === "active";
              const patch = { _id: i.id };
              let dirty = false;
              if (Number(i.system?.ratingMax) !== rmax) {
                patch["system.ratingMax"] = rmax;
                dirty = true;
              }
              // Не сбрасываем currentRating у перегруженного/отключённого щита — только у активного.
              if (isActive && Number(i.system?.currentRating) !== rmax) {
                patch["system.currentRating"] = rmax;
                dirty = true;
              }
              return dirty ? patch : null;
            })
            .filter(Boolean);
          if (shieldUpd.length) await actor.updateEmbeddedDocuments("Item", shieldUpd, { whSkipManualTrack: true });
        } catch (err) {
          console.warn("warhammer-dbc | demonPrince warpflameHalo sync:", err);
        }
      }
      if (changes?.system?.allegiance === undefined) return;
      await _syncSigilAndTokens(actor, DAEMON_SIGILS, daemonSigilMeta(actor.system.allegiance), {}, "demonPrince");
    }
  });

  // У торпедных аппаратов урона нет (он задаётся боеголовкой) — чистим поле при создании.
  Hooks.on("preCreateItem", (item, data) => {
    if ((data?.type || item?.type) !== "component") return;
    if (data?.system?.weapon?.wType === "torpedo" && (data?.system?.weapon?.damage || "") !== "") {
      item.updateSource({ "system.weapon.damage": "" });
    }
  });

  // Скрываем звёздные системы (и не-персонажные типы) из выбора персонажа в UserConfig и блокируем их назначение.
  Hooks.on("renderUserConfig", (_app, html) => {
    filterUserConfigCharacterOptions(html, globalThis.game?.actors);
  });
  Hooks.on("preUpdateUser", (_user, changes) => {
    return guardUserCharacterUpdate(changes, globalThis.game?.actors);
  });

  // Сброс боевых счётчиков модов (Робы Мучения, Болевой Проводник) по завершении боя.
  Hooks.on("deleteCombat", async (combat) => {
    if (!game.user?.isGM || game.users?.activeGM?.id !== game.user.id) return;
    const seen = new Set();
    const actors = [];
    const add = (a) => { if (a && !seen.has(a)) { seen.add(a); actors.push(a); } };
    for (const c of combat?.combatants ?? []) add(c.actor);
    for (const a of game.actors ?? []) add(a);
    const batch = [];
    for (const a of actors) {
      const hasTorment = (Number(a.getFlag?.("warhammer-dbc", "tormentStacks")) || 0) > 0;
      const hasCond = Array.isArray(a.getFlag?.("warhammer-dbc", "painConductorTargets"))
        && a.getFlag("warhammer-dbc", "painConductorTargets").length > 0;
      if (!hasTorment && !hasCond) continue;
      const patch = {};
      if (hasTorment) patch["flags.warhammer-dbc.tormentStacks"] = 0;
      if (hasCond) patch["flags.warhammer-dbc.painConductorTargets"] = [];
      batch.push({ actor: a, patch });
    }
    if (batch.length) {
      try { await batchUpdateActors(batch); } catch { /* ignore */ }
    }
  });
}
