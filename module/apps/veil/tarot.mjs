// module/apps/veil/tarot.mjs
// Вкладка «Таро Императора»: расклад, справочник, ритуал гадания (нативный DOM) и ImagePopout.

import {
  TAROT_DECK, SUITS, SUIT_HINTS, TAROT_SPREADS, TAROT_GUIDE,
  TAROT_RITUAL_MODS, resolveTarotRitual,
  cardByN, cardTitle, cardSuitLine, cardImgSrc
} from "../../constants/tarot.mjs";
import { analyzeTarotSpread } from "../../helpers/tarot-oracle.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { _tarotSlots } from "./state.mjs";

export function tarotUsedN(tarot, except = -1) {
  return new Set(tarot.slots.map((x, i) => (i === except ? null : x.cardN)).filter(Boolean));
}

export function tarotRollSlot(tarot, i) {
  const used = tarotUsedN(tarot, i);
  const avail = TAROT_DECK.filter(c => !used.has(c.n));
  if (!avail.length) return;
  const card = avail[Math.floor(Math.random() * avail.length)];
  tarot.slots[i] = { cardN: card.n, reversed: Math.floor(Math.random() * 10) >= 5 };
}

export function tarotRandomAll(tarot) {
  for (let i = 0; i < tarot.slots.length; i++) tarotRollSlot(tarot, i);
}

export function tarotHint(tarot) {
  return analyzeTarotSpread(tarot)?.plainText || "";
}

export function buildTarotData(tarot) {
  const sp = TAROT_SPREADS[tarot.spread];
  const tokens = (() => {
    const toks = canvas?.tokens?.placeables || [];
    let names = [...new Set(toks.map(t => t.name).filter(Boolean))];
    if (!names.length) names = game.actors.filter(a => a.type === "character").map(a => a.name);
    return names.sort((x, y) => x.localeCompare(y, "ru"));
  })();
  const suitGroups = Object.keys(SUITS).map(k => ({
    key: k, label: SUITS[k],
    cards: TAROT_DECK.filter(c => c.suit === k).map(c => ({ n: c.n, label: `${c.n}. ${cardTitle(c)}` }))
  }));
  const slots = sp.positions.map((pos, i) => {
    const sl = tarot.slots[i];
    const card = sl.cardN ? cardByN(sl.cardN) : null;
    return {
      i, name: pos.name, signal: !!pos.signal, cardN: sl.cardN || "", reversed: !!sl.reversed,
      card: card ? {
        title: cardTitle(card), suitLine: cardSuitLine(card), img: cardImgSrc(card),
        meaning: sl.reversed ? card.rev : card.up
      } : null
    };
  });
  const guideSuits = Object.keys(SUITS).map(k => ({
    key: k, label: SUITS[k], hint: SUIT_HINTS[k],
    cards: TAROT_DECK.filter(c => c.suit === k).map(c => ({ n: c.n, title: cardTitle(c), img: cardImgSrc(c), up: c.up, rev: c.rev, ch: c.ch }))
  }));
  const reading = analyzeTarotSpread(tarot);
  return {
    isReading: tarot.subtab === "reading", isGuide: tarot.subtab === "guide",
    spreadKey: tarot.spread, spreadNote: sp.note,
    spreads: Object.entries(TAROT_SPREADS).map(([k, v]) => ({ key: k, label: v.label, selected: k === tarot.spread })),
    question: tarot.question, teomant: tarot.teomant, quirit: tarot.quirit,
    tokens, suitGroups, slots,
    reading,
    readHint: reading?.plainText || "",
    guide: TAROT_GUIDE, guideSuits
  };
}

/** Безопасная HTML-сборка блока «Глас Таро» для карточки чата (без ГМ-заметок). */
function renderChatOracleHtml(reading) {
  if (!reading) return "";
  const tone = esc(reading.verdict.tone || "ambivalent");
  const chips = [
    `<span class="tr-co-chip tone">${esc(reading.verdict.shortLabel)}</span>`,
    `<span class="tr-co-chip">${esc(reading.scale.label)}</span>`,
    `<span class="tr-co-chip">${esc(reading.vault.label)} (${reading.vault.upCount}↑ / ${reading.vault.revCount}↓)</span>`,
    ...reading.domains.map(d => `<span class="tr-co-chip dom">${esc(d.label)}</span>`)
  ].join("");

  const ritualHtml = reading.ritualNote
    ? `<div class="tr-co-ritual ${esc(reading.ritualNote.kind)}">${esc(reading.ritualNote.text)}</div>`
    : "";

  const threadsHtml = reading.threads.length
    ? `<div class="tr-co-threads">${reading.threads.map(t => `<div class="tr-co-thread"><span class="tr-co-tlbl">${esc(t.label)}:</span> ${esc(t.text)}</div>`).join("")}</div>`
    : "";

  const trajHtml = reading.trajectory
    ? `<div class="tr-co-traj"><b>Вектор — ${esc(reading.trajectory.label)}:</b> ${esc(reading.trajectory.text)}</div>`
    : "";

  const constHtml = reading.constellations.length
    ? `<div class="tr-co-consts">${reading.constellations.map(c => `<div class="tr-co-const"><b>✦ ${esc(c.title)}:</b> ${esc(c.text)}</div>`).join("")}</div>`
    : "";

  const iconHtml = reading.verdict.icon
    ? `<span class="tr-co-ico"><img src="${esc(reading.verdict.icon)}" alt=""/></span>`
    : "";

  return `<div class="tr-hint tr-chat-oracle tr-tone-${tone}">
    <div class="tr-co-head">${iconHtml}<span>${esc(reading.verdict.label)}</span></div>
    <div class="tr-co-chips">${chips}</div>
    ${ritualHtml}
    <div class="tr-co-sum">${esc(reading.summaryText)}</div>
    <div class="tr-co-suit">${esc(reading.suitSynthesis)}</div>
    ${threadsHtml}
    ${trajHtml}
    ${constHtml}
  </div>`;
}

export function postTarotReading(tarot) {
  const sp = TAROT_SPREADS[tarot.spread];
  if (!tarot.slots.some(x => x.cardN)) { ui.notifications?.warn("Таро: ни одна карта не выбрана."); return; }
  const rows = sp.positions.map((pos, i) => {
    const sl = tarot.slots[i];
    const sig = pos.signal ? ` <span class="tc-sig">знаковая</span>` : "";
    if (!sl.cardN) return `<div class="wh-tarot-card empty"><div class="tc-pos">${esc(pos.name)}${sig}</div><div class="tc-empty">— не вытянута —</div></div>`;
    const c = cardByN(sl.cardN), rev = sl.reversed, img = cardImgSrc(c);
    const imgHtml = img ? `<div class="tc-frame"><img class="tc-art" src="${esc(img)}" data-title="${esc(cardTitle(c))}" alt="" data-tooltip="Открыть карту"/></div>` : "";
    return `<div class="wh-tarot-card${rev ? " reversed" : ""}"><div class="tc-pos">${esc(pos.name)}${sig}</div>${imgHtml}<div class="tc-text"><div class="tc-name">${c.n}. ${esc(cardTitle(c))} <span class="tc-suit">(${esc(cardSuitLine(c))})</span></div><div class="tc-orient">${rev ? "⭮ Перевёрнутая" : "⭯ Прямая"}</div><div class="tc-mean">${esc(rev ? c.rev : c.up)}</div><div class="tc-change">${esc(c.ch)}</div></div></div>`;
  }).join("");
  const meta = [];
  if (tarot.teomant) meta.push(`<span class="tr-meta-i"><b>Теомант:</b> ${esc(tarot.teomant)}</span>`);
  if (tarot.quirit)  meta.push(`<span class="tr-meta-i"><b>Квирит:</b> ${esc(tarot.quirit)}</span>`);
  const metaHtml = meta.length ? `<div class="tr-meta">${meta.join("")}</div>` : "";
  const qHtml = tarot.question ? `<div class="tr-question">«${esc(tarot.question)}»</div>` : "";
  const reading = analyzeTarotSpread(tarot);
  const hintHtml = renderChatOracleHtml(reading);
  ChatMessage.create({
    speaker: { alias: tarot.teomant ? `Теомант — ${tarot.teomant}` : "Таро Императора" },
    content: `<div class="wh-tarot-reading"><div class="tr-head">✦ ТАРО ИМПЕРАТОРА · ${esc(sp.label)} ✦</div>${qHtml}${metaHtml}<div class="tr-cards">${rows}</div>${hintHtml}</div>`
  });
}

/** Ритуал гадания Имперского Таро (For.Lore Warp−20, Жабья Книга Псайкеров). */
export function openTarotRitualDialog(tarot, onDone = null) {
  const modRows = TAROT_RITUAL_MODS.map(m => `
    <label style="display:flex;gap:6px;align-items:center;margin:3px 0;font-size:0.86em;">
      <input type="checkbox" name="tmod" value="${m.key}" data-mod="${m.mod}"/>
      <span>${esc(m.label)} (${m.mod >= 0 ? "+" : ""}${m.mod})</span>
    </label>`).join("");
  new WhDialog({
    title: "🔮 Ритуал Гадания Таро Императора",
    content: `<div style="padding:4px;">
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
        <label>For.Lore (Warp) теоманта:</label>
        <input type="number" name="skill" value="40" style="width:65px;"/>
        <label>Доп. мод:</label>
        <input type="number" name="extra" value="0" style="width:60px;"/>
      </div>
      <div style="max-height:240px;overflow-y:auto;border:1px solid rgba(255,255,255,.12);padding:6px;border-radius:4px;">
        ${modRows}
      </div>
      <div style="font-size:0.78em;opacity:.8;margin-top:6px;">Базовая сложность −20. Колода Лорелеи даёт Преимущество, но +1 Провал при неудаче.</div>
    </div>`,
    buttons: {
      roll: {
        icon: '<i class="fas fa-dice-d10"></i>', label: "Провести ритуал",
        callback: async html => {
          const root = html instanceof HTMLElement ? html : (html?.[0] ?? html);
          const rawSkill = parseInt(root?.querySelector?.("[name=skill]")?.value, 10);
          const skillVal = Number.isFinite(rawSkill) ? rawSkill : 40;
          const rawExtra = parseInt(root?.querySelector?.("[name=extra]")?.value, 10);
          const extraMod = Number.isFinite(rawExtra) ? rawExtra : 0;
          const picked = [...(root?.querySelectorAll?.("input[name=tmod]:checked") || [])].map(el => el.value);
          const isLorelei = picked.includes("lorelei");
          const r1 = await new Roll("1d100").evaluate();
          const rolls = [r1];
          let rollVal = r1.total;
          let r2 = null;
          if (isLorelei) {
            r2 = await new Roll("1d100").evaluate();
            rolls.push(r2);
            rollVal = Math.min(r1.total, r2.total);
          }
          const res = resolveTarotRitual({ skillTotal: skillVal, modKeys: picked, extraMod, rollVal });
          tarot.lastRitual = {
            success: res.success,
            deg: res.deg,
            corruptedCards: res.corruptedCards,
            lorelei: isLorelei
          };
          onDone?.();
          await ChatMessage.create(applyChatMode({
            speaker: { alias: "Таро Императора" },
            content: `<div class="wh-roll-result">
              <div class="roll-header">🔮 Ритуал Гадания Таро — ${esc(tarot.teomant || "Теомант")}</div>
              <div class="roll-threshold">For.Lore (Warp) ${skillVal} − 20${res.modSum ? ` ${res.modSum >= 0 ? "+" : ""}${res.modSum}` : ""} → Порог: <b>${res.threshold}</b> · Бросок: <b>${rollVal}</b>${isLorelei ? ` (Преимущество Лорелеи: ${r1.total} / ${r2.total})` : ""}</div>
              <div class="roll-outcome">${res.success
                ? `<span class="roll-success">Успех (${res.deg} СУ)</span> · Перебросов карт: <b>${res.rerolls}</b>`
                : `<span class="roll-failure">Провал (${res.deg} СП)</span> · Искажённых карт: <b>${res.corruptedCards}</b>`}</div>
              ${res.errorPrice ? `<div class="roll-allout-note">⚠️ ${esc(res.errorPrice.note || res.errorPrice)}</div>` : ""}
            </div>`,
            rolls, sound: CONFIG.sounds.dice
          }, chatMode()));
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["dialog", "warhammer-dbc", "wh-attack-dialog"], width: 460 }).render(true);
}

export function wireTarotListeners(app, el, rr) {
  const S = app.tarot;
  el.querySelectorAll("[data-ttab]").forEach(b => b.addEventListener("click", () => { S.subtab = b.dataset.ttab; rr(); }));
  el.querySelector("[name=tspread]")?.addEventListener("change", e => { S.spread = e.target.value; S.variation = 0; S.slots = _tarotSlots(S.spread); rr(); });
  el.querySelector("[name=tquestion]")?.addEventListener("change", e => { S.question = e.target.value; });
  el.querySelector("[name=tteomant]")?.addEventListener("change", e => { S.teomant = e.target.value; });
  el.querySelector("[name=tquirit]")?.addEventListener("change", e => { S.quirit = e.target.value; });
  el.querySelectorAll("[data-tpick]").forEach(sel => sel.addEventListener("change", e => { if (!e.target.value) return; S[sel.dataset.tpick] = e.target.value; rr(); }));
  el.querySelectorAll("[data-tcardsel]").forEach(sel => sel.addEventListener("change", e => { const i = Number(sel.dataset.tcardsel); S.slots[i].cardN = e.target.value ? Number(e.target.value) : null; S.variation = 0; rr(); }));
  el.querySelectorAll("[data-torient]").forEach(sel => sel.addEventListener("change", e => { const i = Number(sel.dataset.torient); S.slots[i].reversed = e.target.value === "rev"; S.variation = 0; rr(); }));
  el.querySelectorAll("[data-trollslot]").forEach(b => b.addEventListener("click", () => { app._tarotRollSlot(Number(b.dataset.trollslot)); S.variation = 0; rr(); }));
  el.querySelector("[data-act=tritual]")?.addEventListener("click", () => app._tarotRitual(rr));
  el.querySelector("[data-act=trandomall]")?.addEventListener("click", () => { app._tarotRandomAll(); S.variation = 0; rr(); });
  el.querySelector("[data-act=tvariation]")?.addEventListener("click", () => { S.variation = (Number(S.variation) || 0) + 1; rr(); });
  el.querySelector("[data-act=tclear]")?.addEventListener("click", () => { S.slots = _tarotSlots(S.spread); S.variation = 0; S.lastRitual = null; rr(); });
  el.querySelector("[data-act=tpost]")?.addEventListener("click", () => app._tarotPost());
}

/** Полноразмерный просмотр карты Таро по клику (окно/чат). */
export function openCardImage(src, title = "Карта") {
  if (!src) return;
  try {
    const V2 = foundry.applications?.apps?.ImagePopout || globalThis.ImagePopout;
    if (V2) new V2({ src, window: { title }, showTitle: true }).render({ force: true });
  } catch (e) { console.warn("Warhammer DBC | ImagePopout:", e); }
}
