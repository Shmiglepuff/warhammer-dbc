// module/hooks/document-lifecycle.mjs
// Централизованные хуки жизненного цикла документов (вынесены из top-level модулей листов):
// - пресет сигилов/токенов и псайкерства для daemon и demonPrince (preCreateActor / updateActor)
// - синхронизация рейтинга щита «Нимб Варп-Пламени» с текущим Фавором Демон-Принца
// - очистка урона у торпедных аппаратов корабля (preCreateItem)

import { DEMON_ALLEGIANCES, allegianceMeta } from "../constants/demon-mechanics.mjs";
import { DP_GODS, dpGodMeta } from "../constants/demon-prince.mjs";

const DAEMON_SIGILS = new Set(DEMON_ALLEGIANCES.map(a => allegianceMeta(a.key).sigil));
const DP_SIGILS     = new Set(DP_GODS.map(g => dpGodMeta(g.key).sigil));

let _registered = false;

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
      for (const t of actor.getActiveTokens?.() ?? []) queueTok(t.document);
    }
    for (const [scene, map] of byScene) {
      const updates = [...map.values()];
      if (updates.length) await scene.updateEmbeddedDocuments("Token", updates);
    }
  } catch (err) {
    console.warn(`warhammer-dbc | ${logTag} allegiance sync:`, err);
  }
}

/** Регистрирует системные хуки preCreateActor / updateActor / preCreateItem (идемпотентно). */
export function registerDocumentLifecycleHooks() {
  if (_registered) return;
  if (typeof globalThis.Hooks?.on !== "function") return;
  _registered = true;

  Hooks.on("preCreateActor", (actor, data) => {
    const type = data?.type || actor?.type;
    const defaultImg = globalThis.CONST?.DEFAULT_TOKEN || "icons/svg/mystery-man.svg";

    if (type === "daemon") {
      const alg = data?.system?.allegiance || "undivided";
      const m = allegianceMeta(alg);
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
      if (Object.keys(sysPatch).length) patch.system = sysPatch;
      if (Object.keys(patch).length) actor.updateSource(patch);
      return;
    }

    if (type === "demonPrince") {
      const m = dpGodMeta(data?.system?.allegiance || "undivided");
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
    if (actor.type === "daemon") {
      if (changes?.system?.allegiance === undefined) return;
      const activeGM = game.users.activeGM;
      if (activeGM ? activeGM !== game.user : userId !== game.user.id) return;
      const extraUpd = {};
      // Кхорн ненавидит колдовство — демон Кхорна не может быть псайкером.
      if (actor.system.allegiance === "khorne" && actor.system.isPsyker) extraUpd["system.isPsyker"] = false;
      await _syncSigilAndTokens(actor, DAEMON_SIGILS, allegianceMeta(actor.system.allegiance), extraUpd, "daemon");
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
            .filter(i => Number(i.system?.ratingMax) !== rmax || Number(i.system?.currentRating) !== rmax)
            .map(i => ({ _id: i.id, "system.ratingMax": rmax, "system.currentRating": rmax }));
          if (shieldUpd.length) await actor.updateEmbeddedDocuments("Item", shieldUpd);
        } catch (err) {
          console.warn("warhammer-dbc | demonPrince warpflameHalo sync:", err);
        }
      }
      if (changes?.system?.allegiance === undefined) return;
      await _syncSigilAndTokens(actor, DP_SIGILS, dpGodMeta(actor.system.allegiance), {}, "demonPrince");
    }
  });

  // У торпедных аппаратов урона нет (он задаётся боеголовкой) — чистим поле при создании.
  Hooks.on("preCreateItem", (item, data) => {
    if ((data?.type || item?.type) !== "component") return;
    if (data?.system?.weapon?.wType === "torpedo" && (data?.system?.weapon?.damage || "") !== "") {
      item.updateSource({ "system.weapon.damage": "" });
    }
  });
}
