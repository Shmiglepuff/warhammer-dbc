// module/boot/tokens.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { isGenericImg, itemIconFor } from "../constants/item-icons.mjs";
import { computeShipIdentity } from "../constants/ship-tokens.mjs";

// ── Токен корабля: по умолчанию вписывание текстуры = «Покрытие» (cover) ──────
// Тематическая иконка для нового предмета (если стоит дефолтная Foundry).
Hooks.on("preCreateItem", (doc, data) => {
  try {
    if (!isGenericImg(doc.img)) return;
    const icon = itemIconFor(data?.type ?? doc.type, doc.system ?? {});
    if (icon) doc.updateSource({ img: icon });
  } catch (e) { /* не мешаем созданию предмета */ }
});

Hooks.on("preCreateActor", (doc, data) => {
  // По умолчанию у всех акторов: отображаемое имя «При наведении всеми»,
  // а имя токена = имени актора.
  const dm = CONST.TOKEN_DISPLAY_MODES.HOVER;
  const ptUpd = {};
  if ((doc.prototypeToken?.displayName ?? null) !== dm) ptUpd.displayName = dm;
  if (!doc.prototypeToken?.name && doc.name) ptUpd.name = doc.name;
  if (Object.keys(ptUpd).length) doc.updateSource({ prototypeToken: ptUpd });

  // Иконки по умолчанию для типов системы (вместо дефолтной mystery-man Foundry).
  const ICONS = {
    starSystem: "systems/warhammer-dbc/assets/map-icons/system.svg",
    character:  "systems/warhammer-dbc/assets/actor-icons/character.svg",
    ship:       "systems/warhammer-dbc/assets/actor-icons/ship.svg",
    horde:      "systems/warhammer-dbc/assets/actor-icons/horde.svg",
    vehicle:    "systems/warhammer-dbc/assets/actor-icons/vehicle.svg"
  };
  const icon = ICONS[data?.type];
  const isDefault = !doc.img || /mystery-man\.svg$/.test(doc.img);
  if (icon && isDefault) {
    const upd = { img: icon };
    // Текстуру токена тоже ставим, если она дефолтная.
    const tImg = doc.prototypeToken?.texture?.src;
    if (!tImg || /mystery-man\.svg$/.test(tImg)) {
      upd.prototypeToken = { texture: { src: icon } };
    }
    doc.updateSource(upd);
  }

  // Новые звёздные системы НЕ входят в протекторат (если не указано явно при импорте/пресете).
  if (data?.type === "starSystem") {
    const upd = {};
    if (data?.system?.inProtectorate === undefined) upd["system.inProtectorate"] = false;
    if (data?.system?.discovered === undefined) upd["system.discovered"] = false;
    const defSec = game.settings.get("warhammer-dbc", "defaultSector");
    if (defSec && !doc.system.sector) upd["system.sector"] = defSec;
    if (Object.keys(upd).length) doc.updateSource(upd);
  }

  if (data?.type !== "ship") return;
  doc.updateSource({
    prototypeToken: {
      texture: { fit: "cover" },
      sight:   { enabled: false },
      actorLink: false     // корабли — непривязанные токены по умолчанию
    }
  });
});

// ── Иконка/размер/цвет токена корабля по классу корпуса и отношению ──────────
// Применяется при установке корпуса (component kind=hull) и смене отношения/типа.
// Вид токенов кораблей (рендер модели / тактический значок) — настройка мира;
// при смене и один раз после обновления — переприменить ко всем кораблям.
Hooks.once("init", () => {
  game.settings.register("warhammer-dbc", "shipTokenArt", {
    name: "Вид токенов кораблей", hint: "Модель корабля сверху (по корпусу, можно сменить на листе) или прежний тактический значок с цветом отношения.",
    scope: "world", config: true, type: String, default: "model",
    choices: { model: "Модель корабля (вид сверху)", symbol: "Тактический значок" },
    onChange: async () => {
      if (game.users.activeGM !== game.user) return;
      for (const a of game.actors.filter(x => x.type === "ship")) {
        await applyShipIdentity(a);
      }
    }
  });
  game.settings.register("warhammer-dbc", "shipArtVersion", { scope: "world", config: false, type: Number, default: 0 });
});
Hooks.once("ready", async () => {
  // v1 — модели Rogue Trader, v2 — + модели Battlefleet Gothic: Armada II (assets/ships/bfg).
  // v3 — квадратная подставка по классу + картинка «покрытием» (корабль вращается внутри).
  const SHIP_ART_VERSION = 3;
  if (game.users.activeGM !== game.user || (game.settings.get("warhammer-dbc", "shipArtVersion") || 0) >= SHIP_ART_VERSION) return;
  for (const a of game.actors.filter(x => x.type === "ship")) await applyShipIdentity(a);
  await game.settings.set("warhammer-dbc", "shipArtVersion", SHIP_ART_VERSION);
});

/** Системная (не кастомная) текстура корабля, которую безопасно заменять авто-подбором. */
function _isSystemShipArt(src) {
  if (!src) return true;
  const s = String(src);
  return /mystery-man\.svg$/i.test(s)
    || s.startsWith("systems/warhammer-dbc/assets/ship-icons/")
    || s.startsWith("systems/warhammer-dbc/assets/ships/")
    || s === "systems/warhammer-dbc/assets/actor-icons/ship.svg";
}

function _buildShipTokenDiff(tok, id, fit, normTint, targetTint, { forceArt = false } = {}) {
  const u = {};
  let dirty = false;
  const curSrc = tok?.texture?.src;
  const canReplaceArt = forceArt || _isSystemShipArt(curSrc);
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
        const diff = _buildShipTokenDiff(tok, id, fit, normTint, targetTint, { forceArt });
        if (diff) await tok.update(diff);
      }
      if ((forceArt || _isSystemShipArt(actor.img)) && actor.img !== id.icon) {
        await actor.update({ img: id.icon });
      }
      return;
    }

    const pt = actor.prototypeToken;
    const actorUpd = {};
    if ((forceArt || _isSystemShipArt(actor.img)) && actor.img !== id.icon) actorUpd.img = id.icon;
    const ptCanArt = forceArt || _isSystemShipArt(pt?.texture?.src);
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
        const diff = _buildShipTokenDiff(t, id, fit, normTint, targetTint, { forceArt });
        if (diff) updates.push({ _id: t.id, ...diff });
      }
      if (updates.length) await scene.updateEmbeddedDocuments("Token", updates);
    }
  } catch (e) { console.warn("Warhammer DBC | applyShipIdentity:", e); }
}

const _isHullComp = (item) => item?.type === "component" && item.system?.kind === "hull";
Hooks.on("createItem", (item) => { if (item.parent?.type === "ship" && _isHullComp(item)) applyShipIdentity(item.parent); });
Hooks.on("deleteItem", (item) => { if (item.parent?.type === "ship" && _isHullComp(item)) applyShipIdentity(item.parent); });
Hooks.on("updateItem", (item, ch) => { if (item.parent?.type === "ship" && _isHullComp(item) && ch.name !== undefined) applyShipIdentity(item.parent); });
Hooks.on("updateActor", (doc, ch) => {
  if (doc.type !== "ship") return;
  const modelChanged = ch.system?.shipModel !== undefined;
  if (modelChanged || ch.system?.shipRelation !== undefined || ch.system?.shipType !== undefined) {
    applyShipIdentity(doc, { forceArt: modelChanged });
  }
});

// ── Имя актора → имя токена; арт актора → текстура токена ────────────────────
// В preUpdate дописываем изменения в прототип-токен только если у него не задан
// свой отдельный кастомный арт / имя, и никогда для синтетических токенов.
Hooks.on("preUpdateActor", (doc, changes, options) => {
  if (doc.isToken) return;
  if (options && typeof options === "object") {
    options._whPrevName = doc.name;
    options._whPrevImg  = doc.img;
  }
  if (typeof changes.name === "string" && !foundry.utils.hasProperty(changes, "prototypeToken.name")) {
    const curPtName = doc.prototypeToken?.name;
    if (!curPtName || curPtName === doc.name) {
      foundry.utils.setProperty(changes, "prototypeToken.name", changes.name);
    }
  }
  // Арт → токен для всех, кроме кораблей (у кораблей токен-иконка управляется классом корпуса),
  // и ТОЛЬКО если прототип-токен ещё не имеет отдельного кастомного арта.
  if (typeof changes.img === "string" && doc.type !== "ship" && !foundry.utils.hasProperty(changes, "prototypeToken.texture.src")) {
    const curPtSrc = doc.prototypeToken?.texture?.src;
    const isDefaultOrSynced = !curPtSrc || /mystery-man\.svg$/i.test(curPtSrc) || curPtSrc === doc.img;
    if (isDefaultOrSynced) {
      foundry.utils.setProperty(changes, "prototypeToken.texture.src", changes.img);
    }
  }
});

// Размещённые (привязанные) токены тоже подхватывают новое имя/арт актора,
// не затирая кастомный арт или кастомное имя, заданные вручную на токене.
Hooks.on("updateActor", async (doc, changes, options) => {
  if (game.users.activeGM !== game.user) return;
  if (doc.isToken) return;
  const nameChanged = typeof changes.name === "string" && foundry.utils.hasProperty(changes, "prototypeToken.name");
  const imgChanged  = typeof changes.img === "string" && doc.type !== "ship" && foundry.utils.hasProperty(changes, "prototypeToken.texture.src");
  if (!nameChanged && !imgChanged) return;
  const prevName = options?._whPrevName;
  const prevImg  = options?._whPrevImg;
  const variants = Array.isArray(doc.getFlag?.("warhammer-dbc", "tokenVariants"))
    ? new Set(doc.getFlag("warhammer-dbc", "tokenVariants").map(v => v?.img).filter(Boolean))
    : null;
  for (const scene of game.scenes) {
    const toks = scene.tokens.filter(t => t.actorId === doc.id && t.actorLink);
    if (!toks.length) continue;
    const upd = [];
    for (const t of toks) {
      const u = { _id: t.id };
      let dirty = false;
      if (nameChanged && t.name !== changes.name && (!t.name || prevName == null || t.name === prevName)) {
        u.name = changes.name; dirty = true;
      }
      if (imgChanged && t.texture?.src !== changes.img) {
        const curSrc = t.texture?.src;
        const isDefault = !curSrc || /mystery-man\.svg$/i.test(curSrc);
        const matchesPrev = prevImg != null
          ? curSrc === prevImg
          : (!/\/tokens\//.test(String(curSrc)) && !variants?.has(curSrc));
        if (isDefault || matchesPrev) {
          u["texture.src"] = changes.img; dirty = true;
        }
      }
      if (dirty) upd.push(u);
    }
    if (!upd.length) continue;
    try { await scene.updateEmbeddedDocuments("Token", upd); }
    catch (e) { console.warn("Warhammer DBC | sync token name/art:", e); }
  }
});
