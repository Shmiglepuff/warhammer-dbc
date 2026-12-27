// module/boot/tokens.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { isGenericImg, itemIconFor } from "../constants/item-icons.mjs";
import { applyShipIdentity } from "../helpers/ship-identity.mjs";
import { registerShipAutoRepair } from "./ship-repair.mjs";

export { applyShipIdentity };
registerShipAutoRepair();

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
  const aType = data?.type ?? doc.type;
  const icon = ICONS[aType];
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
  if (aType === "starSystem") {
    const upd = {};
    if (data?.system?.inProtectorate === undefined) upd["system.inProtectorate"] = false;
    if (data?.system?.discovered === undefined) upd["system.discovered"] = false;
    const defSec = game.settings.get("warhammer-dbc", "defaultSector");
    if (defSec && !doc.system.sector) upd["system.sector"] = defSec;
    if (Object.keys(upd).length) doc.updateSource(upd);
  }

  if (aType !== "ship") return;
  const shipPt = {};
  if (data?.prototypeToken?.texture?.fit === undefined) shipPt.texture = { fit: "cover" };
  if (data?.prototypeToken?.sight?.enabled === undefined) shipPt.sight = { enabled: false };
  if (data?.prototypeToken?.actorLink === undefined) {
    shipPt.actorLink = data?.system?.shipRelation === "player"; // корабли игроков связаны по умолчанию, вражеские — копии
  }
  if (Object.keys(shipPt).length) doc.updateSource({ prototypeToken: shipPt });
});

async function _applyShipIdentityToAllShips() {
  for (const a of game.actors.filter(x => x.type === "ship")) {
    await applyShipIdentity(a);
  }
  for (const scene of (game.scenes ?? [])) {
    for (const tok of (scene.tokens ?? [])) {
      if (!tok.actorLink && tok.actor?.type === "ship") {
        await applyShipIdentity(tok.actor);
      }
    }
  }
}

// ── Иконка/размер/цвет токена корабля по классу корпуса и отношению ──────────
// Применяется при установке корпуса (component kind=hull) и смене отношения/типа.
// Вид токенов кораблей (рендер модели / тактический значок) — настройка мира;
// при смене и один раз после обновления — переприменить ко всем кораблям и непривязанным токенам.
Hooks.once("init", () => {
  game.settings.register("warhammer-dbc", "shipTokenArt", {
    name: "Вид токенов кораблей", hint: "Модель корабля сверху (по корпусу, можно сменить на листе) или прежний тактический значок с цветом отношения.",
    scope: "world", config: true, type: String, default: "model",
    choices: { model: "Модель корабля (вид сверху)", symbol: "Тактический значок" },
    onChange: async () => {
      if (game.users.activeGM !== game.user) return;
      await _applyShipIdentityToAllShips();
    }
  });
  game.settings.register("warhammer-dbc", "shipArtVersion", { scope: "world", config: false, type: Number, default: 0 });
});
Hooks.once("ready", async () => {
  // v1 — модели Rogue Trader, v2 — + модели Battlefleet Gothic: Armada II (assets/ships/bfg).
  // v3 — квадратная подставка по классу + картинка «покрытием» (корабль вращается внутри).
  const SHIP_ART_VERSION = 3;
  if (game.users.activeGM !== game.user || (game.settings.get("warhammer-dbc", "shipArtVersion") || 0) >= SHIP_ART_VERSION) return;
  await _applyShipIdentityToAllShips();
  await game.settings.set("warhammer-dbc", "shipArtVersion", SHIP_ART_VERSION);
});

const _MYSTERY_MAN_RE = /mystery-man\.svg$/i;
const _TOKENS_PATH_RE = /\/tokens\//;
const _isHullComp = (item) => item?.type === "component" && item.system?.kind === "hull";
Hooks.on("createItem", (item) => { if (item.parent?.type === "ship" && _isHullComp(item) && !item.system?.stored) applyShipIdentity(item.parent); });
Hooks.on("deleteItem", (item) => { if (item.parent?.type === "ship" && _isHullComp(item)) applyShipIdentity(item.parent); });
Hooks.on("updateItem", (item, ch) => { if (item.parent?.type === "ship" && _isHullComp(item) && (ch.name !== undefined || ch.system?.stored !== undefined)) applyShipIdentity(item.parent); });
Hooks.on("updateActor", (doc, ch) => {
  if (doc.type !== "ship") return;
  if (!doc.isToken && ch.system?.shipRelation === "player" && !doc.prototypeToken?.actorLink && game.users?.activeGM === game.user) {
    void doc.update({ "prototypeToken.actorLink": true });
  }
  const modelChanged = ch.system?.shipModel !== undefined;
  if (modelChanged || ch.system?.shipRelation !== undefined || ch.system?.shipType !== undefined) {
    applyShipIdentity(doc, { forceArt: modelChanged });
  }
});

// GM-side кэш последнего известного name/img мировых актёров (работает и при удалённом переименовании игроком,
// когда options._whPrevName не сериализуется по сокету).
const _lastKnownActorMeta = new WeakMap();
const _trackActorMeta = (a) => {
  if (a && !a.isToken) _lastKnownActorMeta.set(a, { name: a.name, img: a.img });
};
Hooks.once("ready", () => { for (const a of (game.actors || [])) _trackActorMeta(a); });
Hooks.on("createActor", (a) => _trackActorMeta(a));

// ── Имя актора → имя токена; арт актора → текстура токена ────────────────────
// В preUpdate дописываем изменения в прототип-токен только если у него не задан
// свой отдельный кастомный арт / имя, и никогда для синтетических токенов.
Hooks.on("preUpdateActor", (doc, changes, options) => {
  if (doc.isToken) return;
  _trackActorMeta(doc);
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
    const isDefaultOrSynced = !curPtSrc || _MYSTERY_MAN_RE.test(curPtSrc) || curPtSrc === doc.img;
    if (isDefaultOrSynced) {
      foundry.utils.setProperty(changes, "prototypeToken.texture.src", changes.img);
    }
  }
});

// Размещённые (привязанные) токены тоже подхватывают новое имя/арт актора,
// не затирая кастомный арт или кастомное имя, заданные вручную на токене.
Hooks.on("updateActor", async (doc, changes, options) => {
  if (doc.isToken) return;
  const cached = _lastKnownActorMeta.get(doc);
  const prevName = options?._whPrevName ?? cached?.name ?? null;
  const prevImg  = options?._whPrevImg ?? cached?.img ?? null;
  _trackActorMeta(doc);
  if (game.users.activeGM !== game.user) return;
  const nameChanged = typeof changes.name === "string" && foundry.utils.hasProperty(changes, "prototypeToken.name");
  const imgChanged  = typeof changes.img === "string" && doc.type !== "ship" && foundry.utils.hasProperty(changes, "prototypeToken.texture.src");
  if (!nameChanged && !imgChanged) return;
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
      if (nameChanged && t.name !== changes.name && (!t.name || (prevName != null && t.name === prevName))) {
        u.name = changes.name; dirty = true;
      }
      if (imgChanged && t.texture?.src !== changes.img) {
        const curSrc = t.texture?.src;
        const isDefault = !curSrc || _MYSTERY_MAN_RE.test(curSrc);
        const matchesPrev = prevImg != null
          ? curSrc === prevImg
          : (!_TOKENS_PATH_RE.test(String(curSrc)) && !variants?.has(curSrc));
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
