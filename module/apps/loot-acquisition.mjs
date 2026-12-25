// module/apps/loot-acquisition.mjs
// Сундук Трофеев и Кузница Приобретения (Warhammer DBC · Pillar 3A · L4 AppV2).

import { ITEM_TYPES, GEAR_ITEM_TYPES } from "../constants/items.mjs";
import { NS, esc } from "../helpers/html.mjs";
import { clamp, formatSigned, applyChatMode, chatMode } from "../helpers/utils.mjs";
import { evalTest } from "../helpers/test.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import { registerGmRequestHandler, sendGmRequest, isPlainObject, hasOwnerPerm } from "../helpers/socket-auth.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";

export const LOOT_STASH_SETTING = "partyLootStash";
export const LOOT_GM_ACTION = "lootStashAction";

const DEFAULT_LOOT_IMG = "icons/svg/chest.svg";
const UNSAFE_URL_RE = /^(?:javascript|vbscript|data):/i;
const VALID_LOOT_TYPES = Object.freeze([...GEAR_ITEM_TYPES, "cybernetic", "cargo"]);

export const ACQUISITION_AVAILABILITY = Object.freeze({
  ubiquitous:    Object.freeze({ key: "ubiquitous",    label: "Повсеместно (+70)",       short: "Повсеместно",     mod:  70, code: -5 }),
  abundant:      Object.freeze({ key: "abundant",      label: "Распространено (+50)",    short: "Распространено",  mod:  50, code: -4 }),
  plentiful:     Object.freeze({ key: "plentiful",     label: "Изобильно (+30)",         short: "Изобильно",       mod:  30, code: -3 }),
  common:        Object.freeze({ key: "common",        label: "Обычно (+20)",            short: "Обычно",          mod:  20, code: -2 }),
  average:       Object.freeze({ key: "average",       label: "Средне (+10)",            short: "Средне",          mod:  10, code: -1 }),
  scarce:        Object.freeze({ key: "scarce",        label: "Дефицит (±0)",            short: "Дефицит",         mod:   0, code:  0 }),
  rare:          Object.freeze({ key: "rare",          label: "Редко (−10)",             short: "Редко",           mod: -10, code:  1 }),
  veryRare:      Object.freeze({ key: "veryRare",      label: "Очень редко (−20)",       short: "Очень редко",     mod: -20, code:  2 }),
  extremelyRare: Object.freeze({ key: "extremelyRare", label: "Чрезвычайно редко (−30)", short: "Чрезв. редко",    mod: -30, code:  3 }),
  nearUnique:    Object.freeze({ key: "nearUnique",    label: "Почти уникально (−40)",   short: "Почти уникально", mod: -40, code:  4 }),
  unique:        Object.freeze({ key: "unique",        label: "Уникально (−60)",         short: "Уникально",       mod: -60, code:  5 })
});
export const ACQUISITION_AVAILABILITY_LIST = Object.freeze(Object.values(ACQUISITION_AVAILABILITY));

export const ACQUISITION_CRAFTSMANSHIP = Object.freeze({
  poor:   Object.freeze({ key: "poor",   label: "Низкое · Poor.Q (+10)",  short: "Низкое",  mod:  10 }),
  common: Object.freeze({ key: "common", label: "Обычное · Comm.Q (±0)",  short: "Обычное", mod:   0 }),
  good:   Object.freeze({ key: "good",   label: "Хорошее · Good.Q (−10)", short: "Хорошее", mod: -10 }),
  best:   Object.freeze({ key: "best",   label: "Высшее · Best.Q (−30)",  short: "Высшее",  mod: -30 })
});
export const ACQUISITION_CRAFTSMANSHIP_LIST = Object.freeze(Object.values(ACQUISITION_CRAFTSMANSHIP));

export const ACQUISITION_SCALE = Object.freeze({
  single:      Object.freeze({ key: "single",      label: "Единичный · 1 шт. (+30)",      short: "1 шт.",       mod:  30, qty: 1 }),
  trivial:     Object.freeze({ key: "trivial",     label: "Малая партия · 2–3 шт. (+20)", short: "2–3 шт.",     mod:  20, qty: 3 }),
  minor:       Object.freeze({ key: "minor",       label: "Отделение · 4–5 шт. (+10)",    short: "Отделение",   mod:  10, qty: 5 }),
  standard:    Object.freeze({ key: "standard",    label: "Взвод · 6–10 шт. (±0)",        short: "Взвод",       mod:   0, qty: 10 }),
  major:       Object.freeze({ key: "major",       label: "Рота · 11–30 шт. (−10)",       short: "Рота",        mod: -10, qty: 20 }),
  substantial: Object.freeze({ key: "substantial", label: "Батальон · 31–100 шт. (−20)",  short: "Батальон",    mod: -20, qty: 50 }),
  vast:        Object.freeze({ key: "vast",        label: "Полк / Флот · 100+ (−30)",     short: "Полк / Флот", mod: -30, qty: 100 })
});
export const ACQUISITION_SCALE_LIST = Object.freeze(Object.values(ACQUISITION_SCALE));

export const LOOT_QUICK_PRESETS = Object.freeze([
  Object.freeze({ key: "bolt_ammo",  name: "Коробка болт-патронов",  type: "ammo",   quantity: 2, rarity: "scarce",    description: "Запечатанный ящик имперских болтов (.75 калибр)." }),
  Object.freeze({ key: "stimm",      name: "Стимм-инъектор",         type: "drug",   quantity: 2, rarity: "average",   description: "Боевой стимулятор Мед-корпуса (+1d5 раундов игнорирования усталости)." }),
  Object.freeze({ key: "frag_gren",  name: "Осколочные гранаты",     type: "weapon", quantity: 3, rarity: "common",    description: "Связка стандартных имперских осколочных гранат." }),
  Object.freeze({ key: "dataslate",  name: "Шифрованный дата-слайт", type: "gear",   quantity: 1, rarity: "rare",      description: "Защищённый носитель с координатами и торговыми накладными." }),
  Object.freeze({ key: "chainsword", name: "Трофейный цепной меч",   type: "weapon", quantity: 1, rarity: "average",   description: "Боевой цепной клинок со следами недавней схватки." }),
  Object.freeze({ key: "amasec",     name: "Амасек выдержанный",     type: "gear",   quantity: 2, rarity: "plentiful", description: "Благородный спиртной напиток — ценный аргумент на переговорах." })
]);

const _makeId = () => globalThis.foundry?.utils?.randomID?.(8) || `lt${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const _cleanText = (v, max = 180) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const _safeImg = (raw) => { const s = String(raw || "").trim(); return (!s || UNSAFE_URL_RE.test(s)) ? DEFAULT_LOOT_IMG : s.slice(0, 260); };
const _cloneSafe = (obj) => { if (!obj || typeof obj !== "object") return null; try { return JSON.parse(JSON.stringify(obj)); } catch { return null; } };

/** Чистый расчёт теста Приобретения (Acquisition Test, DoomBC / RT / BC). */
export function computeAcquisitionTest({
  baseScore = 40, availabilityKey = "scarce", craftsmanship = "common", scale = "single", extraMod = 0, rarityDiscount = 0
} = {}) {
  const avail = ACQUISITION_AVAILABILITY[availabilityKey] || ACQUISITION_AVAILABILITY.scarce;
  const craft = ACQUISITION_CRAFTSMANSHIP[craftsmanship] || ACQUISITION_CRAFTSMANSHIP.common;
  const sc = ACQUISITION_SCALE[scale] || ACQUISITION_SCALE.single;
  const base = clamp(Math.round(Number(baseScore) || 0), 0, 150);
  const extra = clamp(Math.round(Number(extraMod) || 0), -100, 100);
  const discount = clamp(Math.round(Number(rarityDiscount) || 0), -50, 60);
  const totalMod = avail.mod + craft.mod + sc.mod + extra + discount;
  const threshold = base + totalMod;

  const breakdown = [
    { key: "base", label: "База (PF/Inf)", value: base, signed: String(base) },
    { key: "availability", label: `Редкость (${avail.short})`, value: avail.mod, signed: formatSigned(avail.mod) },
    { key: "craftsmanship", label: `Качество (${craft.short})`, value: craft.mod, signed: formatSigned(craft.mod) },
    { key: "scale", label: `Масштаб (${sc.short})`, value: sc.mod, signed: formatSigned(sc.mod) }
  ];
  if (discount) breakdown.push({ key: "discount", label: "Скидка / Связи", value: discount, signed: formatSigned(discount) });
  if (extra) breakdown.push({ key: "extra", label: "Доп. модификатор", value: extra, signed: formatSigned(extra) });

  return { baseScore: base, threshold, totalMod, availability: avail, craftsmanship: craft, scale: sc, extraMod: extra, rarityDiscount: discount, breakdown };
}

/** Автоматически считывает базовый показатель Приобретения персонажа (Profit Factor или Infamy). */
export function readActorAcquisitionBase(actor) {
  if (!actor?.system) return { score: 40, source: "default", label: "Базовый показатель (40)" };
  const pf = Math.round(Number(actor.system.profitFactor) || 0);
  const inf = Math.round(Number(actor.system.characteristics?.inf?.total) || 0);
  const preferPf = Boolean(actor.system.isRogueTrader) || (pf > 0 && (actor.system.alignment === "loyalist" || pf >= inf));
  if (preferPf && pf > 0) return { score: pf, source: "profitFactor", label: `Фактор Прибыли (${pf})` };
  if (inf > 0) return { score: inf, source: "infamy", label: `Бесчестье / Влияние (${inf})` };
  if (pf > 0) return { score: pf, source: "profitFactor", label: `Фактор Прибыли (${pf})` };
  return { score: 40, source: "default", label: "Базовый показатель (40)" };
}

export function createDefaultLootStash() {
  return { name: "Сундук Трофеев Отряда", thrones: 0, profitNote: "", items: [] };
}

function _normalizeLootItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = _cleanText(raw.name, 120);
  if (!name) return null;
  return {
    id: _cleanText(raw.id, 48) || _makeId(),
    name,
    type: VALID_LOOT_TYPES.includes(raw.type) ? raw.type : "gear",
    img: _safeImg(raw.img),
    quantity: clamp(Math.floor(Number(raw.quantity) || 1), 1, 9999),
    rarity: ACQUISITION_AVAILABILITY[raw.rarity] ? raw.rarity : "scarce",
    description: _cleanText(raw.description, 320),
    itemData: isPlainObject(raw.itemData) ? _cloneSafe(raw.itemData) : null
  };
}

export function normalizeLootStash(raw) {
  const def = createDefaultLootStash();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return def;
  return {
    name: _cleanText(raw.name, 100) || def.name,
    thrones: Math.max(0, Math.floor(Number(raw.thrones) || 0)),
    profitNote: _cleanText(raw.profitNote, 180),
    items: Array.isArray(raw.items) ? raw.items.map(_normalizeLootItem).filter(Boolean).slice(0, 200) : []
  };
}

/** Чистый иммутабельный редьюсер изъятия предмета из сундука. */
export function claimLootItemFromStash(stash, itemId, qty = 1) {
  const base = normalizeLootStash(stash);
  const id = String(itemId || "").trim(), wantQty = Math.floor(Number(qty) || 0);
  if (!id || wantQty <= 0) return { ok: false, reason: "Некорректный предмет или количество.", stash: base, claimed: null, remainingQty: 0 };
  const idx = base.items.findIndex(it => it.id === id);
  if (idx < 0) return { ok: false, reason: "Предмет уже забран или отсутствует в сундуке.", stash: base, claimed: null, remainingQty: 0 };

  const target = base.items[idx];
  const takeQty = Math.min(target.quantity, wantQty);
  const remainingQty = target.quantity - takeQty;
  const claimed = { ...target, quantity: takeQty, itemData: _cloneSafe(target.itemData) };
  const nextItems = remainingQty > 0
    ? base.items.map((it, i) => (i === idx ? { ...it, quantity: remainingQty } : { ...it }))
    : base.items.filter((_, i) => i !== idx).map(it => ({ ...it }));
  return { ok: true, stash: { ...base, items: nextItems }, claimed, remainingQty };
}

/** Чистый расчёт деления Тронов поровну с остатком. */
export function splitStashCurrency(stash, recipientCount) {
  const base = normalizeLootStash(stash);
  const count = Math.floor(Number(recipientCount) || 0);
  if (count <= 0) return { ok: false, reason: "Нет получателей для деления Тронов.", perRecipient: 0, remainder: base.thrones, distributedTotal: 0, recipientCount: 0, stash: base };
  if (base.thrones < count) return { ok: false, reason: "В сундуке недостаточно Тронов для деления на всех.", perRecipient: 0, remainder: base.thrones, distributedTotal: 0, recipientCount: count, stash: base };
  const perRecipient = Math.floor(base.thrones / count);
  const remainder = base.thrones % count;
  return { ok: true, perRecipient, remainder, distributedTotal: perRecipient * count, recipientCount: count, stash: { ...base, thrones: remainder } };
}

/** Формирует безопасный payload для `actor.createEmbeddedDocuments("Item", [...])`. */
export function buildClaimedItemDocumentData(lootItem, qty = null) {
  const item = _normalizeLootItem(lootItem);
  if (!item) return null;
  const finalQty = clamp(Math.floor(Number(qty ?? item.quantity) || 1), 1, 9999);
  const availCode = String(ACQUISITION_AVAILABILITY[item.rarity]?.code ?? 0);
  if (item.itemData && typeof item.itemData === "object") {
    const base = _cloneSafe(item.itemData);
    delete base._id; delete base.folder;
    base.name = item.name;
    base.type = VALID_LOOT_TYPES.includes(base.type) ? base.type : item.type;
    base.img = _safeImg(base.img || item.img);
    base.system = isPlainObject(base.system) ? base.system : {};
    base.system.quantity = finalQty;
    if (!base.system.description && item.description) base.system.description = item.description;
    return base;
  }
  return { name: item.name, type: item.type, img: item.img, system: { quantity: finalQty, availability: availCode, quality: "common", description: item.description } };
}

/** Чистая XSS-безопасная карточка чата для броска Приобретения. */
export function buildAcquisitionChatHTML({ actorName, itemName, itemType, calc, roll, evalResult }) {
  const ok = Boolean(evalResult?.success);
  const outcomeText = ok
    ? `Приобретение успешно (${Number(evalResult.deg) || 1} СУ${evalResult.critSuccess ? ", Крит-успех" : ""})`
    : `Сделка сорвалась (${Number(evalResult?.deg) || 1} СП${evalResult?.critFail ? ", Крит-провал" : ""})`;
  return `<div class="wh-roll-result wh-acq-card">
    <div class="roll-header wh-cc-head">⚖ Приобретение: ${esc(itemName || "Снаряжение")}</div>
    <div class="roll-threshold">Персонаж: <b>${esc(actorName || "—")}</b> · Тип: <b>${esc(ITEM_TYPES[itemType] || "Снаряжение")}</b></div>
    <div class="roll-threshold">${esc(calc?.availability?.short || "")} · ${esc(calc?.craftsmanship?.short || "")} · ${esc(calc?.scale?.short || "")} → Порог: <b>${Number(calc?.threshold) || 0}</b> (${esc(formatSigned(calc?.totalMod || 0))})</div>
    <div class="roll-dice">Бросок 1d100: <b>${Number(roll) || 0}</b></div>
    <div class="roll-outcome"><span class="${ok ? "roll-success" : "roll-failure"}">${esc(outcomeText)}</span></div>
  </div>`;
}

/** Чистая XSS-безопасная карточка чата о заборе предмета из сундука. */
export function buildLootClaimChatHTML({ actorName, itemName, quantity, rarityLabel }) {
  return `<div class="wh-roll-result wh-loot-claim-card">
    <div class="roll-header">📦 Трофей получен — ${esc(actorName || "Персонаж")}</div>
    <div class="roll-threshold">Из сундука отряда взято: <b>${esc(itemName || "Предмет")}</b> ×${Math.max(1, Math.floor(Number(quantity) || 1))}${rarityLabel ? ` (${esc(rarityLabel)})` : ""}</div>
  </div>`;
}

// ── Хранилище мира, очередь записи и GM-релей ────────────────────────────────

let _appInstance = null;
let _relayWired = false;
let _writeQueue = Promise.resolve();
const _enqueueWrite = (task) => {
  const run = _writeQueue.then(task, task);
  _writeQueue = run.then(() => undefined, () => undefined);
  return run;
};

export function loadPartyLootStash() {
  try { return normalizeLootStash(globalThis.game?.settings?.get?.(NS, LOOT_STASH_SETTING)); }
  catch { return createDefaultLootStash(); }
}

export async function savePartyLootStash(nextStash) {
  if (!globalThis.game?.user?.isGM) return false;
  await globalThis.game.settings.set(NS, LOOT_STASH_SETTING, normalizeLootStash(nextStash));
  return true;
}

async function createLootItem(actor, data) {
  const created = await actor.createEmbeddedDocuments("Item", [data]);
  if (!Array.isArray(created) || created.length !== 1) {
    throw Error(`Предмет «${data.name}» не добавлен на лист «${actor.name}».`);
  }
  return created[0];
}

async function _execClaimAsGM({ itemId, actorId, qty = 1 }, requester) {
  const actor = resolveActor({ id: String(actorId || "").trim() });
  if (!actor || actor.type !== "character") return { ok: false, reason: "Персонаж не найден." };
  if (!requester?.isGM && !hasOwnerPerm(actor, requester)) return { ok: false, reason: "Нет прав владельца на указанного персонажа." };
  return _enqueueWrite(async () => {
    const before = loadPartyLootStash();
    const res = claimLootItemFromStash(before, itemId, qty);
    if (!res.ok || !res.claimed) return res;
    const itemDoc = buildClaimedItemDocumentData(res.claimed, res.claimed.quantity);
    if (!itemDoc) return { ok: false, reason: "Не удалось собрать данные предмета." };
    await savePartyLootStash(res.stash);
    try { await createLootItem(actor, itemDoc); }
    catch (err) { await savePartyLootStash(before); throw err; }
    if (globalThis.ChatMessage?.create) {
      await globalThis.ChatMessage.create(applyChatMode({
        speaker: globalThis.ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name },
        content: buildLootClaimChatHTML({ actorName: actor.name, itemName: res.claimed.name, quantity: res.claimed.quantity, rarityLabel: ACQUISITION_AVAILABILITY[res.claimed.rarity]?.short || "" })
      }, chatMode()));
    }
    return { ok: true, claimed: res.claimed, stash: res.stash };
  });
}

export async function handleGmLootAction(payload, requester) {
  const g = globalThis.game;
  if (!isPlainObject(payload) || !requester || !g?.user || g.user !== g.users?.activeGM) return;
  if (payload.op === "claim") {
    await _execClaimAsGM({ itemId: String(payload.itemId || ""), actorId: String(payload.actorId || ""), qty: Number(payload.qty) || 1 }, requester);
  }
}

export async function requestClaimLootItem({ itemId, actorId, qty = 1 }) {
  const user = globalThis.game?.user;
  if (!user) return { ok: false, reason: "Нет активного пользователя." };
  if (user.isGM && (!globalThis.game?.users?.activeGM || user === globalThis.game.users.activeGM)) {
    return _execClaimAsGM({ itemId, actorId, qty }, user);
  }
  const sent = await sendGmRequest(LOOT_GM_ACTION, { op: "claim", itemId, actorId, qty });
  if (!sent) {
    globalThis.ui?.notifications?.warn?.("Активный Мастер не в сети — предмет нельзя забрать сейчас.");
    return { ok: false, reason: "No active GM" };
  }
  globalThis.ui?.notifications?.info?.("Запрос на получение трофея отправлен Мастеру.");
  return { ok: true, relayed: true };
}

export function registerLootAcquisition() {
  if (typeof globalThis.game?.settings?.register === "function" && !globalThis.game.settings.settings?.has?.("warhammer-dbc.partyLootStash")) {
    globalThis.game.settings.register("warhammer-dbc", "partyLootStash", {
      name: "Сундук Трофеев Отряда",
      hint: "Общий сундук добычи и казны отряда с раздачей предметов игрокам.",
      scope: "world", config: false, type: Object, default: createDefaultLootStash(),
      onChange: () => { if (_appInstance?.rendered) _appInstance.render(); }
    });
  }
  if (!_relayWired) { registerGmRequestHandler(LOOT_GM_ACTION, handleGmLootAction); _relayWired = true; }
  return true;
}

export function openLootAcquisition(tab = "stash") {
  if (!_appInstance) _appInstance = new LootAcquisitionApp();
  if (tab === "stash" || tab === "acquisition") _appInstance._tab = tab;
  _appInstance.render({ force: true });
  return _appInstance;
}

// ── Reliquary ApplicationV2 ──────────────────────────────────────────────────

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2) : class {};

export class LootAcquisitionApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-loot-acquisition",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-loot-acq"],
    window: { title: "Сундук Трофеев и Приобретение", resizable: true, icon: "fa-solid fa-treasure-chest" },
    position: { width: 980, height: 740 }
  };
  static PARTS = { main: { template: "systems/warhammer-dbc/templates/apps/loot-acquisition.hbs" } };

  constructor(options = {}) {
    super(options);
    this._tab = options.tab === "acquisition" ? "acquisition" : "stash";
    this._claimActorId = "";
    this._draft = { name: "", type: "gear", quantity: 1, rarity: "scarce", description: "" };
    this._acq = { actorId: "", itemName: "", itemType: "gear", baseOverride: "", availabilityKey: "scarce", craftsmanship: "common", scale: "single", rarityDiscount: 0, extraMod: 0 };
    this._lastRoll = null;
    this._busy = false;
    this._abort = null;
  }

  _listCharacters({ ownedOnly = false } = {}) {
    const g = globalThis.game, isGM = Boolean(g?.user?.isGM);
    const all = g?.actors?.contents || [...(g?.actors || [])];
    return all
      .filter(a => a?.type === "character" && (isGM || !ownedOnly || a.isOwner || hasOwnerPerm(a, g?.user)))
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru"));
  }

  async _prepareContext() {
    await ensureStyle("loot-acquisition");
    const user = globalThis.game?.user, isGM = Boolean(user?.isGM);
    const stash = loadPartyLootStash();
    const ownedChars = this._listCharacters({ ownedOnly: true });
    const allChars = isGM ? this._listCharacters({ ownedOnly: false }) : ownedChars;

    if (!this._claimActorId || !ownedChars.some(c => c.id === this._claimActorId)) {
      this._claimActorId = (user?.character?.id && ownedChars.some(c => c.id === user.character.id)) ? user.character.id : (ownedChars[0]?.id || "");
    }
    if (!this._acq.actorId || !allChars.some(c => c.id === this._acq.actorId)) this._acq.actorId = this._claimActorId || allChars[0]?.id || "";

    const acqActor = allChars.find(c => c.id === this._acq.actorId) || null;
    const autoBase = readActorAcquisitionBase(acqActor);
    const effectiveBase = (this._acq.baseOverride !== "" && Number.isFinite(Number(this._acq.baseOverride))) ? Number(this._acq.baseOverride) : autoBase.score;
    const acqCalc = computeAcquisitionTest({
      baseScore: effectiveBase, availabilityKey: this._acq.availabilityKey, craftsmanship: this._acq.craftsmanship,
      scale: this._acq.scale, rarityDiscount: this._acq.rarityDiscount, extraMod: this._acq.extraMod
    });

    const itemTypes = VALID_LOOT_TYPES.map(k => ({ key: k, label: ITEM_TYPES[k] || k }));
    return {
      isGM, tab: this._tab, isStash: this._tab === "stash", isAcq: this._tab === "acquisition",
      stash, totalItemsQty: stash.items.reduce((acc, it) => acc + it.quantity, 0),
      items: stash.items.map(it => ({
        ...it, typeLabel: ITEM_TYPES[it.type] || it.type, rarityLabel: ACQUISITION_AVAILABILITY[it.rarity]?.short || it.rarity,
        hasMultiple: it.quantity > 1, canClaim: Boolean(this._claimActorId)
      })),
      ownedChars: ownedChars.map(c => ({ id: c.id, name: c.name, selected: c.id === this._claimActorId })),
      allChars: allChars.map(c => ({ id: c.id, name: c.name, baseLabel: readActorAcquisitionBase(c).label, selected: c.id === this._acq.actorId })),
      draft: this._draft,
      itemTypesDraft: itemTypes.map(t => ({ ...t, selected: t.key === this._draft.type })),
      itemTypesAcq: itemTypes.map(t => ({ ...t, selected: t.key === this._acq.itemType })),
      availDraft: ACQUISITION_AVAILABILITY_LIST.map(a => ({ ...a, selected: a.key === this._draft.rarity })),
      availAcq: ACQUISITION_AVAILABILITY_LIST.map(a => ({ ...a, selected: a.key === this._acq.availabilityKey })),
      crafts: ACQUISITION_CRAFTSMANSHIP_LIST.map(c => ({ ...c, selected: c.key === this._acq.craftsmanship })),
      scales: ACQUISITION_SCALE_LIST.map(s => ({ ...s, selected: s.key === this._acq.scale })),
      presets: LOOT_QUICK_PRESETS, acq: this._acq, autoBase,
      acqCalc: { ...acqCalc, totalModSigned: formatSigned(acqCalc.totalMod) },
      lastRoll: this._lastRoll,
      canGrantLast: Boolean(this._lastRoll && !this._lastRoll.granted && this._lastRoll.actorId && (this._lastRoll.evalResult?.success || isGM))
    };
  }

  async _addLootItem(entry) {
    if (!globalThis.game?.user?.isGM) return;
    await _enqueueWrite(async () => {
      const cur = loadPartyLootStash(), item = _normalizeLootItem(entry);
      if (item) await savePartyLootStash({ ...cur, items: [...cur.items, item] });
    });
  }

  async _splitThronesToParty() {
    if (!globalThis.game?.user?.isGM) return;
    const allChars = this._listCharacters({ ownedOnly: false });
    const users = globalThis.game?.users?.contents || [...(globalThis.game?.users || [])];
    const assigned = new Set(users.filter(u => !u?.isGM && u?.character?.id).map(u => u.character.id));
    const pcs = allChars.filter(a => a.hasPlayerOwner || assigned.has(a.id));
    const recipients = pcs;

    await _enqueueWrite(async () => {
      const before = loadPartyLootStash();
      const res = splitStashCurrency(before, recipients.length);
      if (!res.ok) { globalThis.ui?.notifications?.warn?.(res.reason || "Невозможно поделить Троны."); return; }
      await savePartyLootStash(res.stash);
      let paid = 0;
      try {
        for (const pc of recipients) {
          const balance = (Number(pc.system?.wallet?.thrones) || 0) + res.perRecipient;
          const updated = await pc.update({ "system.wallet.thrones": balance });
          if (!updated || Number(pc.system?.wallet?.thrones) !== balance) {
            throw Error(`Не удалось выдать Троны персонажу «${pc.name}».`);
          }
          paid++;
        }
      } catch (err) {
        const unspent = (recipients.length - paid) * res.perRecipient;
        await savePartyLootStash({ ...res.stash, thrones: res.stash.thrones + unspent });
        throw err;
      }
      if (globalThis.ChatMessage?.create) {
        const names = recipients.map(r => esc(r.name)).join(", ");
        await globalThis.ChatMessage.create(applyChatMode({
          speaker: { alias: "Сундук Трофеев" },
          content: `<div class="wh-roll-result"><div class="roll-header">🪙 Делёж казны отряда</div><div class="roll-threshold">Выдано по <b>${res.perRecipient} Θ</b> каждому (${recipients.length} чел.: ${names}). Остаток в сундуке: <b>${res.remainder} Θ</b>.</div></div>`
        }, chatMode()));
      }
      globalThis.ui?.notifications?.info?.(`Поделено по ${res.perRecipient} Θ на ${recipients.length} персонажей.`);
    });
  }

  async _rollAcquisition() {
    const actor = this._listCharacters({ ownedOnly: !globalThis.game?.user?.isGM }).find(c => c.id === this._acq.actorId) || null;
    const autoBase = readActorAcquisitionBase(actor);
    const effectiveBase = (this._acq.baseOverride !== "" && Number.isFinite(Number(this._acq.baseOverride))) ? Number(this._acq.baseOverride) : autoBase.score;
    const calc = computeAcquisitionTest({
      baseScore: effectiveBase, availabilityKey: this._acq.availabilityKey, craftsmanship: this._acq.craftsmanship,
      scale: this._acq.scale, rarityDiscount: this._acq.rarityDiscount, extraMod: this._acq.extraMod
    });
    const itemName = _cleanText(this._acq.itemName, 120) || (ITEM_TYPES[this._acq.itemType] || "Снаряжение");
    let rollVal = Math.floor(Math.random() * 100) + 1, rollObj = null;
    if (typeof globalThis.Roll === "function") { rollObj = await new globalThis.Roll("1d100").evaluate(); rollVal = rollObj.total; }
    const evalResult = evalTest(rollVal, calc.threshold);
    this._lastRoll = {
      actorId: actor?.id || "", actorName: actor?.name || "Персонаж", itemName, itemType: this._acq.itemType,
      craftsmanship: this._acq.craftsmanship, availabilityKey: this._acq.availabilityKey, qty: calc.scale.qty || 1,
      roll: rollVal, calc, evalResult, granted: false
    };
    if (globalThis.ChatMessage?.create) {
      await globalThis.ChatMessage.create(applyChatMode({
        speaker: actor ? globalThis.ChatMessage.getSpeaker?.({ actor }) : { alias: "Приобретение" },
        content: buildAcquisitionChatHTML({ actorName: actor?.name || "Персонаж", itemName, itemType: this._acq.itemType, calc, roll: rollVal, evalResult }),
        rolls: rollObj ? [rollObj] : []
      }, chatMode()));
    }
    this.render();
  }

  async _grantAcquiredItem() {
    const lr = this._lastRoll;
    if (!lr || lr.granted || !lr.actorId) return;
    if (!lr.evalResult?.success && !globalThis.game?.user?.isGM) {
      globalThis.ui?.notifications?.warn?.("Приобретение провалено — выдать предмет может только Мастер.");
      return;
    }
    const actor = resolveActor({ id: lr.actorId });
    if (!actor || (!globalThis.game?.user?.isGM && !actor.isOwner)) {
      globalThis.ui?.notifications?.warn?.("Нет прав для выдачи предмета на выбранный лист.");
      return;
    }
    await createLootItem(actor, {
      name: lr.itemName, type: VALID_LOOT_TYPES.includes(lr.itemType) ? lr.itemType : "gear", img: DEFAULT_LOOT_IMG,
      system: { quantity: lr.qty || 1, quality: lr.craftsmanship || "common", availability: String(ACQUISITION_AVAILABILITY[lr.availabilityKey]?.code ?? 0), description: `Приобретено (бросок ${lr.roll} против ${lr.calc.threshold}).` }
    });
    lr.granted = true;
    globalThis.ui?.notifications?.info?.(`Предмет «${lr.itemName}» выдан на лист «${actor.name}».`);
    this.render();
  }

  async _handleItemDrop(ev) {
    if (!globalThis.game?.user?.isGM) return;
    let raw = null;
    try { raw = JSON.parse(ev.dataTransfer?.getData("text/plain") || "null"); } catch { return; }
    if (!raw || raw.type !== "Item" || !raw.uuid || typeof globalThis.fromUuid !== "function") return;
    const doc = await globalThis.fromUuid(raw.uuid);
    if (!doc) return;
    const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
    const rawAvail = obj.system?.availability;
    const rarityRow = ACQUISITION_AVAILABILITY[String(rawAvail || "")]
      || ACQUISITION_AVAILABILITY_LIST.find(a => a.code === Number(rawAvail ?? 0))
      || ACQUISITION_AVAILABILITY.scarce;
    await this._addLootItem({
      name: obj.name, type: obj.type, img: obj.img, quantity: Math.max(1, Number(obj.system?.quantity) || 1),
      rarity: rarityRow.key, description: String(obj.system?.description || "").replace(/<[^>]+>/g, " ").slice(0, 260), itemData: obj
    });
    this.render();
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    decorateCogFrame(this.element);
    const root = this.element?.querySelector?.(".laq-root");
    if (!root) return;
    this._abort?.abort();
    this._abort = new AbortController();
    const sig = { signal: this._abort.signal };

    root.addEventListener("dragover", (ev) => { if (globalThis.game?.user?.isGM) ev.preventDefault(); }, sig);
    root.addEventListener("drop", (ev) => { if (!globalThis.game?.user?.isGM) return; ev.preventDefault(); this._handleItemDrop(ev).catch(() => {}); }, sig);

    root.addEventListener("change", (ev) => {
      const el = ev.target;
      if (!el) return;
      if (el.dataset.laqClaimActor !== undefined) { this._claimActorId = el.value; this.render(); return; }
      if (el.dataset.laqDraft) {
        const k = el.dataset.laqDraft;
        this._draft[k] = k === "quantity" ? clamp(Math.floor(Number(el.value) || 1), 1, 999) : String(el.value || "");
      } else if (el.dataset.laqAcq) {
        const k = el.dataset.laqAcq;
        if (k === "actorId") { this._acq.actorId = el.value; this._acq.baseOverride = ""; }
        else if (k === "baseOverride") this._acq.baseOverride = el.value.trim();
        else if (k === "extraMod" || k === "rarityDiscount") this._acq[k] = Number(el.value) || 0;
        else this._acq[k] = String(el.value || "");
        this.render();
      } else if (el.dataset.laqStashField && globalThis.game?.user?.isGM) {
        const k = el.dataset.laqStashField;
        const val = k === "thrones" ? Math.max(0, Math.floor(Number(el.value) || 0)) : String(el.value || "");
        _enqueueWrite(() => savePartyLootStash({ ...loadPartyLootStash(), [k]: val })).then(() => this.render());
      }
    }, sig);

    root.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("button");
      if (!btn || btn.disabled || this._busy) return;
      if (btn.dataset.laqTab) { this._tab = btn.dataset.laqTab; this.render(); return; }
      const act = btn.dataset.laqAct;
      if (!act) return;
      this._busy = true;
      const done = () => { this._busy = false; };
      const onErr = (err) => { console.error("warhammer-dbc | LootAcquisitionApp:", err); globalThis.ui?.notifications?.error?.(`Сундук трофеев: ${err?.message || "ошибка"}`); };
      if (act === "add-draft") {
        const nm = _cleanText(root.querySelector('[data-laq-draft="name"]')?.value ?? this._draft.name, 120);
        if (!nm) return done();
        const desc = _cleanText(root.querySelector('[data-laq-draft="description"]')?.value ?? this._draft.description, 320);
        this._addLootItem({ ...this._draft, name: nm, description: desc }).then(() => {
          this._draft = { name: "", type: this._draft.type, quantity: 1, rarity: this._draft.rarity, description: "" };
          this.render();
        }).catch(onErr).finally(done);
      } else if (act === "add-preset") {
        const p = LOOT_QUICK_PRESETS.find(x => x.key === btn.dataset.presetKey);
        (p ? this._addLootItem(p) : Promise.resolve()).then(() => this.render()).catch(onErr).finally(done);
      } else if (act === "add-thrones") {
        const delta = Math.trunc(Number(btn.dataset.delta) || 0);
        _enqueueWrite(() => savePartyLootStash({ ...loadPartyLootStash(), thrones: Math.max(0, loadPartyLootStash().thrones + delta) })).then(() => this.render()).catch(onErr).finally(done);
      } else if (act === "claim") {
        requestClaimLootItem({ itemId: btn.dataset.itemId, actorId: this._claimActorId, qty: Math.max(1, Math.floor(Number(btn.dataset.qty) || 1)) }).then(result => {
          if (!result.ok && result.reason) globalThis.ui?.notifications?.warn?.(result.reason);
          this.render();
        }).catch(onErr).finally(done);
      } else if (act === "remove-item") {
        _enqueueWrite(() => { const cur = loadPartyLootStash(); return savePartyLootStash({ ...cur, items: cur.items.filter(it => it.id !== btn.dataset.itemId) }); }).then(() => this.render()).catch(onErr).finally(done);
      } else if (act === "split-thrones") this._splitThronesToParty().then(() => this.render()).catch(onErr).finally(done);
      else if (act === "clear-stash") _enqueueWrite(() => savePartyLootStash({ ...loadPartyLootStash(), thrones: 0, items: [] })).then(() => this.render()).catch(onErr).finally(done);
      else if (act === "open-trade") import("./trade-exchange.mjs").then(m => m.openTradeExchange?.()).catch(onErr).finally(done);
      else if (act === "roll-acq") {
        this._acq.itemName = _cleanText(root.querySelector('[data-laq-acq="itemName"]')?.value ?? this._acq.itemName, 120);
        this._rollAcquisition().catch(onErr).finally(done);
      } else if (act === "grant-acq") this._grantAcquiredItem().catch(onErr).finally(done);
      else done();
    }, sig);
  }

  _onClose(options) { this._abort?.abort(); this._abort = null; return super._onClose?.(options); }
}
