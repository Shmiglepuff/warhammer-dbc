// module/automation/apps/elite-hub/cold-trade-ui.mjs
// Интерактивная секция «Закрытый Каталог Холодной Торговли (70 лотов)» и лента ступеней Сети (0–5)
// для вкладки «Холодный Торговец» в Хабе Элитных Двигателей.

import { esc, postChatCard } from "../../core/utils.mjs";
import { canEditActor } from "../../core/actor-access.mjs";
import {
  COLD_TRADE_PROFILES,
  COLD_TRADE_CATEGORIES,
  COLD_TRADE_NETWORK_TIERS,
  COLD_TRADE_CATALOG,
  COLD_TRADE_LOT_BY_ID,
  hasActorTalentMatching,
  evaluateColdTradeLot,
  buildColdTradeItemData,
  rollColdTradeLead
} from "../../../constants/elites/cold-trade-catalog.mjs";
import { resolveEngineDef } from "./definitions.mjs";
import { spendEngineAction } from "./actions.mjs";

const RE_SECRET_CONTRACT = /Secret Contract|Тайный Контракт/i;
const RE_MENAGERIE_BROKER = /Menagerie Broker|Хозяин Закрытого Зверинца/i;

const ITEM_TYPE_LABEL = Object.freeze({
  implant: "Имплант",
  drug: "Химия",
  weapon: "Оружие",
  gear: "Лот / Снаряжение"
});

export function getColdTradeActorFlags(actor) {
  return {
    hasSecretContract: hasActorTalentMatching(actor, RE_SECRET_CONTRACT),
    hasMenagerieBroker: hasActorTalentMatching(actor, RE_MENAGERIE_BROKER),
    hasColdTrade: true
  };
}

/**
 * Построить HTML ленты ступеней Сети (0–5) и Закрытого Каталога Контрабанды для Холодного Торговца.
 */
export function renderColdTradeCatalogSection(actor, state, {
  category = "all",
  query = "",
  editable = true
} = {}) {
  const network = Number(state?.counters?.network) || 0;
  const scLeft = Number(state?.counters?.secretContract) || 0;
  const flags = getColdTradeActorFlags(actor);

  const evaluated = COLD_TRADE_CATALOG.map(lot => evaluateColdTradeLot(lot, { network, ...flags }));
  const availCount = evaluated.filter(e => e.available).length;
  const r4Count = evaluated.filter(e => e.isR4).length;

  const qNorm = String(query || "").trim().toLowerCase();
  const matchesFilter = (ev) => {
    if (category === "avail" && !ev.available) return false;
    if (category === "r4" && !ev.isR4) return false;
    if (category !== "all" && category !== "avail" && category !== "r4" && ev.lot.cat !== category) return false;
    if (!qNorm) return true;
    const hay = `${ev.lot.name} ${ev.lot.en || ""} ${ev.lot.use} ${ev.lot.mechanics} ${ev.lot.nuance}`.toLowerCase();
    return hay.includes(qNorm);
  };
  const visible = evaluated.filter(matchesFilter);

  const tierStripHtml = COLD_TRADE_NETWORK_TIERS.map(t => {
    const isCur = t.level === network;
    const isOn = t.level <= network;
    return `
      <div class="wda-net-step ${isCur ? "is-current" : (isOn ? "is-unlocked" : "is-locked")}" title="${esc(t.perk)}">
        <div class="wda-net-step-h"><b>Сеть ${esc(t.level)}</b><span>${esc(t.title)}</span></div>
        <small>${esc(t.perk)}</small>
      </div>`;
  }).join("");

  const catCounts = Object.fromEntries(COLD_TRADE_CATEGORIES.map(c => [c.key, 0]));
  for (const l of COLD_TRADE_CATALOG) catCounts[l.cat] = (catCounts[l.cat] || 0) + 1;

  const filterBtns = [
    { key: "all",   label: `Все (${COLD_TRADE_CATALOG.length})` },
    { key: "avail", label: `Доступно (${availCount})` },
    ...COLD_TRADE_CATEGORIES.map(c => ({ key: c.key, label: `${c.roman}. ${c.short} (${catCounts[c.key] || 0})` })),
    { key: "r4",    label: `R 4 · Контракт (${r4Count})` }
  ].map(f => `
    <button type="button" class="wda-ct-fbtn ${category === f.key ? "is-active" : ""}" data-wda-ct-cat="${esc(f.key)}">
      ${esc(f.label)}
    </button>`).join("");

  const cardsHtml = visible.length
    ? visible.map(ev => {
      const lot = ev.lot;
      const profLabels = (lot.profiles || []).map(p => COLD_TRADE_PROFILES[p]?.short || p).join(" / ");
      const rarityHtml = ev.reduced
        ? `<span class="wda-ct-pill is-reduced" title="Снижено на −1 ступень (Запретный Каталог / Зверинец)"><s>${esc(ev.rarityLabel)}</s> → ${esc(ev.effRarityLabel)}</span>`
        : `<span class="wda-ct-pill ${ev.isR4 ? "is-r4" : ""}">${esc(ev.rarityLabel)}</span>`;
      const netPill = `<span class="wda-ct-pill ${ev.networkLocked ? "is-lock" : "is-net"}">Сеть ${esc(lot.minNetwork)}+</span>`;
      const loanPill = ev.canTempLoan ? `<span class="wda-ct-pill is-loan" title="Сеть 5 (Монополия): можно взять на 1 сцену через Особый Заказ">На сцену (Сеть 5)</span>` : "";
      const typePill = `<span class="wda-ct-pill is-type">${esc(ITEM_TYPE_LABEL[lot.itemType] || "Лот")}</span>`;

      const canSignContract = editable && ev.isR4 && ev.available && scLeft > 0;
      const contractBtn = ev.isR4
        ? `<button type="button" class="wda-ct-act is-r4" data-wda-ct-contract="${esc(lot.id)}" ${!canSignContract ? "disabled" : ""} title="${esc(ev.lockReason || (scLeft <= 0 ? "Лимит Тайного Контракта на арку исчерпан" : "Заключить Тайный Контракт (−1 Канал, 1/арка) и оформить лот"))}">
             <i class="fa-solid fa-file-signature" aria-hidden="true"></i> Контракт R4 (−1 Канал)
           </button>`
        : "";

      const sb = lot.statblock;
      const statblockHtml = sb ? `
        <div class="wda-ct-statblock">
          <div class="wda-ct-sb-grid">
            <span><b>WS</b> ${esc(sb.ws)}</span><span><b>BS</b> ${esc(sb.bs)}</span><span><b>S</b> ${esc(sb.s)}</span><span><b>T</b> ${esc(sb.t)}</span><span><b>A</b> ${esc(sb.ag)}</span>
            <span><b>I</b> ${esc(sb.int)}</span><span><b>P</b> ${esc(sb.per)}</span><span><b>W</b> ${esc(sb.wp)}</span><span><b>F</b> ${esc(sb.fel)}</span><span><b>Inf</b> ${esc(sb.inf)}</span>
          </div>
          <div class="wda-ct-sb-meta">Раны: <b>${esc(sb.wounds)}</b> · Размер: <b>${esc(sb.size)}</b> · SPD: <b>${esc(sb.spd)}</b> · ${esc(sb.attack)}</div>
        </div>` : "";

      return `
        <article class="wda-ct-card ${ev.available ? "is-open" : "is-locked"} ${ev.isR4 ? "is-r4-card" : ""}" data-wda-ct-lot="${esc(lot.id)}">
          <div class="wda-ct-head">
            <img class="wda-ct-ico" src="${esc(lot.img)}" alt="" loading="lazy"/>
            <div class="wda-ct-titles">
              <strong>${esc(lot.name)}</strong>
              <small>${esc(lot.en)} · ${esc(profLabels)}</small>
            </div>
            <div class="wda-ct-badges">${rarityHtml}${netPill}${loanPill}${typePill}</div>
          </div>
          <div class="wda-ct-body">
            <div><em>Применение:</em> ${esc(lot.use)}</div>
            <div><em>Механика:</em> ${esc(lot.mechanics)}</div>
            ${statblockHtml}
            <div class="wda-ct-nuance"><em>Нюанс:</em> ${esc(lot.nuance)}</div>
            ${ev.lockReason ? `<div class="wda-ct-lock"><i class="fa-solid fa-lock" aria-hidden="true"></i> ${esc(ev.lockReason)}</div>` : ""}
          </div>
          <div class="wda-ct-acts">
            <button type="button" class="wda-ct-act" data-wda-ct-chat="${esc(lot.id)}" title="Отправить карточку лота в чат">
              <i class="fa-solid fa-comment-dots" aria-hidden="true"></i> В чат
            </button>
            <button type="button" class="wda-ct-act is-grant" data-wda-ct-grant="${esc(lot.id)}" ${!editable ? "disabled" : ""} title="Добавить предмет в инвентарь персонажа (${esc(ITEM_TYPE_LABEL[lot.itemType] || "Снаряжение")})">
              <i class="fa-solid fa-plus" aria-hidden="true"></i> В инвентарь
            </button>
            ${contractBtn}
          </div>
        </article>`;
    }).join("")
    : `<div class="wda-muted">По выбранному фильтру лотов не найдено.</div>`;

  const scBadge = flags.hasSecretContract
    ? `<span class="wda-badge is-ok"><i class="fa-solid fa-key" aria-hidden="true"></i> Тайный Контракт T3: открыт (${esc(scLeft)}/1)</span>`
    : `<span class="wda-badge is-lock"><i class="fa-solid fa-lock" aria-hidden="true"></i> Лоты R 4 закрыты — нужен талант T3 «Тайный Контракт»</span>`;

  return `
    <section class="wda-panel wda-net-panel">
      <div class="wda-panel-head">
        <span class="wda-panel-title"><i class="fa-solid fa-network-wired" aria-hidden="true"></i> Ступени Сети Поставщиков (0–5)</span>
        <span class="wda-badge">Текущая: Сеть ${esc(network)} · ${esc(COLD_TRADE_NETWORK_TIERS[network]?.title || "")}</span>
      </div>
      <div class="wda-net-strip">${tierStripHtml}</div>
    </section>

    <section class="wda-panel wda-ct-catalog">
      <div class="wda-panel-head">
        <span class="wda-panel-title"><i class="fa-solid fa-gem" aria-hidden="true"></i> Закрытый Каталог Контрабанды (${esc(COLD_TRADE_CATALOG.length)})</span>
        <div class="wda-ct-head-r">
          ${scBadge}
          <button type="button" class="wda-btn wda-btn-sm" data-wda-ct-lead title="Случайная наводка на лот по текущей Сети (удобно при 3+ Успехах Поиска Связей)">
            <i class="fa-solid fa-dice" aria-hidden="true"></i> Наводка
          </button>
        </div>
      </div>
      <div class="wda-ct-toolbar">
        <div class="wda-ct-filters">${filterBtns}</div>
        <input type="search" class="wda-input wda-ct-search" data-wda-ct-search value="${esc(query)}" placeholder="Поиск по каталогу (фауна, бионика, токсин, R4)..." aria-label="Поиск по каталогу контрабанды"/>
      </div>
      <div class="wda-ct-grid">${cardsHtml}</div>
    </section>`;
}

/** Опубликовать карточку лота контрабанды в чат. */
export async function postColdTradeLotToChat(actor, lotId, state) {
  const lot = COLD_TRADE_LOT_BY_ID[lotId];
  if (!lot || !actor) return { ok: false, reason: "unknown-lot" };
  const network = Number(state?.counters?.network) || 0;
  const ev = evaluateColdTradeLot(lot, { network, ...getColdTradeActorFlags(actor) });
  const profLabels = (lot.profiles || []).map(p => COLD_TRADE_PROFILES[p]?.label || p).join(" / ");
  const rarityText = ev.reduced ? `${ev.rarityLabel} → ${ev.effRarityLabel} (Запретный Каталог)` : ev.rarityLabel;
  const lines = [
    `<strong>Профиль:</strong> ${esc(profLabels)} · <strong>Редкость:</strong> ${esc(rarityText)} · <strong>Сеть:</strong> ${esc(lot.minNetwork)}+`,
    `<strong>Применение:</strong> ${esc(lot.use)}`,
    `<strong>Механика:</strong> ${esc(lot.mechanics)}`,
    `<strong>Нюанс:</strong> ${esc(lot.nuance)}`
  ];
  if (lot.statblock) {
    const sb = lot.statblock;
    lines.push(
      `<strong>Характеристики:</strong> WS ${esc(sb.ws)} · BS ${esc(sb.bs)} · S ${esc(sb.s)} · T ${esc(sb.t)} · A ${esc(sb.ag)} · I ${esc(sb.int)} · P ${esc(sb.per)} · W ${esc(sb.wp)} · F ${esc(sb.fel)} · Inf ${esc(sb.inf)} | Раны ${esc(sb.wounds)}, Размер ${esc(sb.size)}, SPD ${esc(sb.spd)}`,
      `<strong>Атака / Черты:</strong> ${esc(sb.attack)} · ${esc(sb.traits)}`
    );
  }
  if (ev.lockReason) lines.push(`<strong>Ограничение:</strong> ${esc(ev.lockReason)}`);
  await postChatCard({
    actor,
    title: `Каталог Холодной Торговли: ${lot.name}`,
    subtitle: esc(lot.en || "Закрытый Реестр"),
    lines,
    footer: esc(`Сеть ${network}/5 · ${ITEM_TYPE_LABEL[lot.itemType] || "Контрабанда"}`),
    cls: "wda-theme-chaos"
  });
  return { ok: true, lot, evaluation: ev };
}

/** Выдать реальный предмет (implant / drug / weapon / gear) из Каталога в инвентарь персонажа. */
export async function grantColdTradeLotToActor(actor, lotId, state) {
  const lot = COLD_TRADE_LOT_BY_ID[lotId];
  if (!lot || !actor) return { ok: false, reason: "unknown-lot" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для добавления лота в инвентарь «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const network = Number(state?.counters?.network) || 0;
  const ev = evaluateColdTradeLot(lot, { network, ...getColdTradeActorFlags(actor) });
  const itemData = buildColdTradeItemData(lot, { effectiveRarity: ev.effRarity });
  if (typeof actor.createEmbeddedDocuments === "function") {
    const created = await actor.createEmbeddedDocuments("Item", [itemData]);
    globalThis.ui?.notifications?.info?.(`Добавлено в снаряжение «${actor.name}»: ${lot.name} (${ev.effRarityLabel}).`);
    return { ok: true, item: created?.[0] || null, itemData, evaluation: ev };
  }
  return { ok: true, item: null, itemData, evaluation: ev };
}

/** Оформить Тайный Контракт R 4 на конкретный лот: списать −1 Канал и 1/арка, опубликовать карточку сделки. */
export async function executeSecretContractForLot(actor, lotId, state) {
  const lot = COLD_TRADE_LOT_BY_ID[lotId];
  if (!lot || !actor) return { ok: false, reason: "unknown-lot" };
  const def = resolveEngineDef("Холодный Торговец");
  const spendIdx = def?.spends?.findIndex(s => s.id === "secret-contract") ?? -1;
  if (spendIdx < 0) return { ok: false, reason: "unknown-spend" };

  const network = Number(state?.counters?.network) || 0;
  if (network < (Number(lot.minNetwork) || 3)) {
    globalThis.ui?.notifications?.warn?.(`Для контракта на «${lot.name}» требуется Сеть Поставщиков не ниже ${lot.minNetwork}.`);
    return { ok: false, reason: "counter-too-low", required: lot.minNetwork, available: network };
  }

  return spendEngineAction(actor, "Холодный Торговец", spendIdx, {
    titleSuffix: lot.name,
    extraLines: [
      { label: "Лот контракта", text: `${lot.name} (${lot.en}) · R ${lot.rarity}` },
      { label: "Механика", text: lot.mechanics },
      { label: "Нюанс", text: lot.nuance }
    ]
  });
}

/** Вытянуть случайную наводку на контрабанду по текущей Сети и отправить карточку в чат. */
export async function rollAndPostColdTradeLead(actor, state, { category = "all", rng = Math.random } = {}) {
  if (!actor) return { ok: false, reason: "invalid-actor" };
  const network = Number(state?.counters?.network) || 0;
  const flags = getColdTradeActorFlags(actor);
  const cat = (category === "avail" || category === "r4") ? "all" : category;
  const lot = rollColdTradeLead({
    network,
    category: cat,
    includeR4: category === "r4",
    hasSecretContract: flags.hasSecretContract,
    rng
  });
  if (!lot) return { ok: false, reason: "empty-pool" };
  return postColdTradeLotToChat(actor, lot.id, state);
}
