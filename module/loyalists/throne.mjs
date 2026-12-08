// module/loyalists/throne.mjs
// ════════════════════════════════════════════════════════════════════════
//  «Книга Трона», гл. II «Слуги Империума»:
//   • Мировоззрение лоялиста: Пуританин / Радикал (system.loyalMindset);
//   • Происхождение (d10, system.loyalOrigin): модификаторы и Особенность;
//   • «Собственность Бога» — Сыны Проклятых Легионов (III, XII, XIV, XV):
//     Притязание 0–10 (system.godClaim), +1 за полученную Порчу,
//     Испытание в начале сессии → таблица «Тирания Бога».
//  Данные — из книги (tools/build_loyalists_data.py → constants/loyalists.mjs).
// ════════════════════════════════════════════════════════════════════════
import {
  LOYALIST_ORIGINS, GOD_TYRANNY, LOYAL_MINDSETS,
  SORORITAS_ORDERS, GUARD_REGIMENTS, MINOR_ORDOS
} from "../constants/loyalists.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { SYS, GOD_RU } from "./shared.mjs";

export { LOYALIST_ORIGINS, GOD_TYRANNY, LOYAL_MINDSETS };
export const MINDSETS = { puritan: { label: "Пуританин", text: LOYAL_MINDSETS["Пуританин"] }, radical: { label: "Радикал", text: LOYAL_MINDSETS["Радикал"] } };
/** Легион → Бог-хозяин Геносемени. */
export const GOD_PROPERTY = { III: "slaanesh", XII: "khorne", XIV: "nurgle", XV: "tzeentch" };
const GOD_CHAR = { khorne: "WS", nurgle: "T", slaanesh: "A", tzeentch: "W" };

export const originByKey = (key) => LOYALIST_ORIGINS.find(o => o.name === key) || null;
export const originByRoll = (n) => LOYALIST_ORIGINS.find(o => o.roll === n) || null;

/** Персонаж — «Собственность Бога»: лоялист-Астартес Геносемени III, XII, XIV или XV. */
export function godOwner(actor) {
  const s = actor?.system;
  if (actor?.type !== "character" || s?.alignment !== "loyalist" || s?.race !== "astartes") return null;
  return GOD_PROPERTY[s.geneSeed?.legion] || null;
}
export const claimOf = (actor) => Math.max(0, Math.min(10, Number(actor?.system?.godClaim) || 0));

const card = (title, body) => `<div class="wh-roll-result loy-card"><div class="roll-header">${gi("linked-rings")} ${title}</div>${body}<div class="roll-threshold" style="font-size:.8em;opacity:.75">Книга Трона, гл. II · Собственность Бога</div></div>`;

const _claimQueues = new WeakMap();

/** Притязание ±n (0–10) с карточкой в чат (сериализовано на актора во избежание гонки RMW). */
export function shiftClaim(actor, n, reason = "") {
  if (!actor || !n) return Promise.resolve();
  const prev = _claimQueues.get(actor) || Promise.resolve();
  const nextJob = prev.catch(() => {}).then(async () => {
    const cur = claimOf(actor), next = Math.max(0, Math.min(10, cur + n));
    if (next === cur) return;
    await actor.update({ "system.godClaim": next });
    if (reason) ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id),
      content: card(`Притязание ${GOD_RU[godOwner(actor)] || "Бога"}: ${cur} → ${next}`, `<div class="roll-outcome">${esc(reason)}</div>`) });
  });
  _claimQueues.set(actor, nextJob);
  return nextJob;
}

/** Испытание (Книга Трона Revised, гл. II, VII): 1d10 ≤ Притязания (+2 при Знаке «Голос» Cor 60+, без двойного броска). */
export async function rollTrial(actor) {
  const god = godOwner(actor); if (!god) return;
  const claim = claimOf(actor);
  const cor = Number(actor.system.corruption?.value) || 0;
  const ins = Number(actor.system.insanity?.value) || 0;
  const voiceBonus = cor >= 60 ? 2 : 0;
  const thr = Math.min(10, claim + voiceBonus);
  const r = await new Roll("1d10").evaluate();
  let body = `<div class="roll-threshold">Притязание <b>${claim}</b>${voiceBonus ? ` +2 (Знак «Голос», Cor 60+) → порог <b>${thr}</b>` : ""} · бросок <b>${r.total}</b></div>`;
  const rolls = [r];
  if (r.total > thr) body += `<div class="roll-outcome"><span class="roll-success">${GOD_RU[god]} молчит в этой сессии.</span></div>`;
  else {
    const t = await new Roll("1d10").evaluate(); rolls.push(t);
    const row = GOD_TYRANNY.find(x => t.total >= x.from && t.total <= x.to);
    body += `<div class="roll-outcome"><span class="roll-failure">${GOD_RU[god]} напоминает о себе.</span></div>
      <div class="roll-threshold">«Тирания Бога» — бросок <b>${t.total}</b>: <b>${esc(row?.name)}.</b> ${esc(row?.text)}</div>
      ${row?.name === "Искушение" ? `<div class="roll-threshold">Характеристика Бога: <b>${GOD_CHAR[god]}</b>.</div>` : ""}
      ${ins >= 60 ? `<div class="roll-threshold"><i>Безумие 60+: −10 к тесту W против Тирании Бога.</i></div>` : ""}`;
  }
  return ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }), rolls, content: card(`Испытание: ${esc(actor.name)}`, body) }, chatMode()));
}

/** Стартовые значения при создании: 1d10 Порчи (Печать Генокода) и 1d5 Притязания. */
export async function initGodProperty(actor) {
  if (!godOwner(actor)) return;
  const cor = await new Roll("1d10").evaluate(), claim = await new Roll("1d5").evaluate();
  // Печать Генокода — стартовое значение, а не «полученная Порча»: Притязание от неё не растёт.
  await actor.update({ "system.corruption.value": Math.max(Number(actor.system.corruption?.value) || 0, cor.total), "system.godClaim": claim.total }, { whNoClaim: true });
  ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [cor, claim],
    content: card(`Собственность ${GOD_RU[godOwner(actor)]}: ${esc(actor.name)}`, `<div class="roll-outcome">Печать Генокода: <b>${cor.total}</b> Порчи. Притязание: <b>${claim.total}</b>.</div>`) }, chatMode()));
}

// ── Притязание +1 за полученную Порчу и Испытание в начале сессии ─────────
let _registered = false;

export function registerThroneInitHooks() {
  if (_registered || typeof Hooks === "undefined") return;
  _registered = true;

  Hooks.on("preUpdateActor", (actor, change, options) => {
    if (!options.whNoClaim && godOwner(actor) && foundry.utils.hasProperty(change, "system.corruption.value")) options.whClaimCor = Number(actor.system.corruption?.value) || 0;
  });
  Hooks.on("updateActor", (actor, change, options, userId) => {
    if (userId !== game.user.id || options.whClaimCor == null || !godOwner(actor)) return;
    if ((Number(actor.system.corruption?.value) || 0) > options.whClaimCor) shiftClaim(actor, 1, "Получена Порча — Бог крепче держит своё.");
  });

  Hooks.once("init", () => {
    game.settings.register(SYS, "throneTrialDay", { scope: "world", config: false, type: String, default: "" });
    game.settings.register(SYS, "loyalVirtueXpMode", {
      name: "Книга Трона: цена продвижений по Добродетелям",
      hint: "Опциональное правило Книги Трона (гл. I, стр. 6, Приложение стр. 213): считать цену продвижений лоялистов по Добродетели (Доблесть↔Чистота и Стойкость↔Прозрение враждебны) вместо Склонностей.",
      scope: "world", config: true, type: Boolean, default: false
    });
  });
  Hooks.once("ready", () => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const owners = game.actors.filter(a => a.hasPlayerOwner && godOwner(a));
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (!owners.length || game.settings.get(SYS, "throneTrialDay") === today) return;
    setTimeout(async () => {
      const { DialogV2 } = foundry.applications.api;
      const ok = await DialogV2.confirm({ window: { title: "Начало сессии — Испытание" },
        classes: ["warhammer-dbc"],
        content: `<p>Собственность Бога (Книга Трона, гл. II): бросить Испытание для ${owners.map(a => `<b>${esc(a.name)}</b> (Притязание ${claimOf(a)})`).join(", ")}?</p>`,
        rejectClose: false });
      if (ok) {
        await game.settings.set(SYS, "throneTrialDay", today);
        for (const a of owners) await rollTrial(a);
      }
    }, 3000);
  });
}
registerThroneInitHooks();

// ── Гл. VIII: Обет Ордена Сороритас, полк Астра Милитарум, малый Ордос ─────
/** Виды принадлежности: какие архетипы их выбирают и откуда список. */
export const AFFILIATIONS = {
  // Книга Трона Revised (стр. 207): Госпитальер и Диалогус не получают Обетов Боевых Орденов!
  order: { label: "Обет Ордена", prefix: "", list: SORORITAS_ORDERS, arch: /сестра битвы|целестин|канонисс|репенти|серафим|имагифер|доминион|ретрибьютор/i },
  regiment: { label: "Полк", prefix: "", list: GUARD_REGIMENTS, arch: /гвардеец|штурмовик|сцион|комиссар|ветеран гвардии/i },
  ordo: { label: "Малый Ордос", prefix: "", list: MINOR_ORDOS, arch: /аколит|инквизитор|дознавател/i }
};
/** Вид принадлежности для архетипа (или null). */
export function affilKindFor(archName = "") {
  return Object.entries(AFFILIATIONS).find(([, a]) => a.arch.test(archName))?.[0] || null;
}
export function affilEntry(kind, name) { return AFFILIATIONS[kind]?.list.find(x => x.name === name) || null; }
export const affilTitle = (kind, e) => `${AFFILIATIONS[kind].label}: ${AFFILIATIONS[kind].prefix ? `${AFFILIATIONS[kind].prefix} ` : ""}${e.name}`;
/** Текст черты принадлежности. */
export function affilBenefit(kind, e) {
  const parts = [`<b>${e.feature}.</b> ${e.text}`];
  if (e.friendly) parts.push(`Дружественны: ${e.friendly}.`);
  if (e.modsText) parts.push(`Характеристики: ${e.modsText} (при создании).`);
  if (e.gear) parts.push(`Снаряжение: ${e.gear}.`);
  return parts.join(" ");
}
/** Выбрать принадлежность на листе: поле + черта (старая черта заменяется). */
export async function setAffiliation(actor, kind, name) {
  const old = actor.items.filter(i => i.getFlag(SYS, "loyalAffil"));
  if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(i => i.id));
  const e = affilEntry(kind, name);
  await actor.update({ "system.loyalAffil": e ? `${kind}:${e.name}` : "" });
  if (!e) return;
  await actor.createEmbeddedDocuments("Item", [{ name: affilTitle(kind, e), type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/laurel-crown.svg",
    system: { benefit: affilBenefit(kind, e), source: "Книга Трона, гл. VIII", hasRating: false, rating: 0, effects: {} },
    flags: { [SYS]: { loyalAffil: true } } }]);
}
