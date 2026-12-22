// module/apps/protectorate/dialogs-lore.mjs
// Диалоги рукописных Контрактов/Хартий, Дипломатии Протектората и авторских Событий/Кризисов.

import { worldKey, worldMeta } from "./state.mjs";
import { RESOURCE_TYPES, RESOURCE_ICONS } from "../../constants/star-system.mjs";
import {
  CONTRACT_STYLES, CONTRACT_STATUSES,
  clampStanding, diplomacyBandFor, formatStandingSigned
} from "../../constants/protectorate.mjs";
import { FACTION_TYPES, FACTION_CREST_PRESETS, DEFAULT_FACTION_IMG } from "../../constants/relations.mjs";
import { esc } from "../sector-ix.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { NS, RES_KEYS, clamp, rid } from "./state.mjs";
import { getProtectorateState, saveProtectorateState, invalidateProtectorateCache } from "./store.mjs";
import { costChipsHtml } from "./dialogs.mjs";

const domRoot = (h) => (h instanceof HTMLElement ? h : (h?.[0] ?? h));

/** Публикует красиво оформленную грамоту / вестник Протектората в чат Foundry. */
export async function postLoreCardToChat({ icon = "fa-scroll", heading = "Протекторат", title = "", subtitle = "", badge = "", badgeColor = "#e2c26e", bodyHtml = "", footerHtml = "" } = {}) {
  const dyn = game.settings.get(NS, "playerDynasty") || "Династия Вольного Торговца";
  await ChatMessage.create({
    speaker: { alias: `${heading} · ${dyn}` },
    content: `<div class="wh-chat-card sx-jump-card px-chat-lore">
      <div class="wh-cc-head"><i class="fa-solid ${esc(icon)}"></i> ${esc(title)}${badge ? ` <span style="margin-left:auto;color:${esc(badgeColor)};font-size:10px;text-transform:uppercase">${esc(badge)}</span>` : ""}</div>
      <div class="sx-jleg">
        ${subtitle ? `<div style="opacity:.78;font-style:italic;margin-bottom:4px">${esc(subtitle)}</div>` : ""}
        ${bodyHtml}
        ${footerHtml ? `<div style="margin-top:6px;padding-top:5px;border-top:1px solid rgba(255,255,255,.12);font-size:11px;opacity:.88">${footerHtml}</div>` : ""}
      </div>
    </div>`
  });
}

function _parseResShort(str) {
  const out = {};
  if (!str) return out;
  const alias = {};
  for (const [k, def] of Object.entries(RESOURCE_TYPES)) {
    alias[k.toLowerCase()] = k;
    alias[def.label.toLowerCase()] = k;
  }
  for (const part of String(str).split(/[,;]+/)) {
    const m = part.trim().match(/^([a-zа-яё\s]+?)\s*[:=]?\s*(-?\d+)$/i);
    if (!m) continue;
    const rawKey = m[1].trim().toLowerCase();
    const key = alias[rawKey] || Object.keys(alias).find(a => a.startsWith(rawKey) && rawKey.length >= 3);
    const resolved = alias[key] || key;
    const val = Math.round(Number(m[2]) || 0);
    if (resolved && RESOURCE_TYPES[resolved] && val !== 0) out[resolved] = val;
  }
  return out;
}

function _fmtResShort(obj) {
  return Object.entries(obj || {})
    .filter(([, v]) => Number(v))
    .map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k}: ${v}`)
    .join(", ");
}

/**
 * 1. Редактор рукописного Контракта / Хартии Протектората (обратно совместим с простыми контрактами).
 */
export function openHandcraftedContractDialog(contract = null, { factions = [], onSave = null } = {}) {
  const c = contract || {
    id: "", name: "", style: "imperial", status: "active", sealDate: "", counterparty: "",
    factionId: "", deadline: "", preamble: "", clauses: "", obligations: [],
    breachPenalty: "", gain: "", cost: {}, income: {}, pfDelta: 0, orderDelta: 0, gmNote: ""
  };
  const cost = c.cost || {}, incomeR = c.income || {};
  const styleOpts = Object.values(CONTRACT_STYLES).map(s =>
    `<option value="${s.key}" ${(c.style || "imperial") === s.key ? "selected" : ""}>${esc(s.label)}</option>`).join("");
  const statusOpts = Object.values(CONTRACT_STATUSES).map(s =>
    `<option value="${s.key}" ${(c.status || "active") === s.key ? "selected" : ""}>${esc(s.label)}</option>`).join("");
  const facOpts = `<option value="">— Без привязки к фракции —</option>` +
    (factions || []).map(f => `<option value="${esc(f.id)}" ${c.factionId === f.id ? "selected" : ""}>${esc(f.name)}</option>`).join("");

  const oblText = (Array.isArray(c.obligations) ? c.obligations : [])
    .map(o => `${o.done ? "[x] " : ""}${o.text || ""}`)
    .join("\n");
  const hasResFlow = Object.values(cost).some(v => Number(v) > 0) || Object.values(incomeR).some(v => Number(v) > 0);

  const grid = (cls, vals) => Object.entries(RESOURCE_TYPES).map(([k, def]) =>
    `<label class="ss-contract-res" data-tooltip="${esc(def.label)}">
      <img src="${RESOURCE_ICONS[k]}" alt=""/><span>${esc(def.label)}</span>
      <input type="number" class="${cls}" data-res="${k}" value="${Number(vals[k]) || 0}" min="0"/>
    </label>`).join("");

  const content = `<div class="ss-gen px-lore-dlg">
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Название хартии / контракта</span>
        <input type="text" name="name" value="${esc(c.name || "")}" placeholder="Напр.: Вексель Крови Сумеречного Крюка"/>
      </label>
      <label class="ss-gen-field"><span>Дата скрепления</span>
        <input type="text" name="sealDate" value="${esc(c.sealDate || "")}" placeholder="Напр.: 814.M42"/>
      </label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Оформление грамоты</span><select name="style">${styleOpts}</select></label>
      <label class="ss-gen-field"><span>Статус договора</span><select name="status">${statusOpts}</select></label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Сторона / Контрагент</span>
        <input type="text" name="counterparty" value="${esc(c.counterparty || "")}" placeholder="Дом, картель, архимагос или гильдия…"/>
      </label>
      <label class="ss-gen-field"><span>Фракция (из Паутины Связей)</span><select name="factionId">${facOpts}</select></label>
    </div>
    <label class="ss-gen-field"><span>Преамбула (торжественное вступление)</span>
      <input type="text" name="preamble" value="${esc(c.preamble || "")}" placeholder="Во имя Трона и Патента стороны скрепляют сию грамоту…"/>
    </label>
    <label class="ss-gen-field"><span>Рукописный текст договора и статьи</span>
      <textarea name="clauses" rows="4" placeholder="I. Династия обязуется…&#10;II. Контрагент гарантирует…">${esc(c.clauses || "")}</textarea>
    </label>
    <label class="ss-gen-field"><span>Обязательства (по одному пункту в строке; префикс [x] = выполнено)</span>
      <textarea name="obligations" rows="3" placeholder="Доставить 30 ед. пластали до цикла #5&#10;Не препятствовать судам картеля в системе…">${esc(oblText)}</textarea>
    </label>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Кара за нарушение / Санкции</span>
        <input type="text" name="breachPenalty" value="${esc(c.breachPenalty || "")}" placeholder="Кровная вражда, конфискация, отзыв привилегий…"/>
      </label>
      <label class="ss-gen-field"><span>Срок действия</span>
        <input type="text" name="deadline" value="${esc(c.deadline || "")}" placeholder="Бессрочно / До цикла #6"/>
      </label>
    </div>
    <label class="ss-gen-field"><span>Нематериальные выгоды / Услуги</span>
      <input type="text" name="gain" value="${esc(c.gain || "")}" placeholder="Право прохода, тайная разведка, покровительство, наёмный эскорт…"/>
    </label>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Эффект ФП (пока действует)</span><input type="number" name="pfDelta" min="-10" max="10" value="${Number(c.pfDelta) || 0}"/></label>
      <label class="ss-gen-field"><span>Дрейф Порядка / цикл</span><input type="number" name="orderDelta" min="-10" max="10" value="${Number(c.orderDelta) || 0}"/></label>
    </div>
    <details class="px-fold" ${hasResFlow ? "open" : ""}>
      <summary><i class="fa-solid fa-boxes-stacked"></i> Ресурсные потоки за цикл (необязательно)</summary>
      <div class="ss-gen-field"><span>Отдаёшь — ресурсы (в расход)</span><div class="ss-contract-grid">${grid("contract-cost", cost)}</div></div>
      <div class="ss-gen-field"><span>Получаешь — ресурсы (в доход)</span><div class="ss-contract-grid">${grid("contract-income", incomeR)}</div></div>
    </details>
    <label class="ss-gen-field is-gm-fld"><span><i class="fa-solid fa-eye-slash"></i> Секретная оговорка ГМа (не видна игрокам)</span>
      <textarea name="gmNote" rows="2" placeholder="Скрытые ловушки, истинная цель договора…">${esc(c.gmNote || "")}</textarea>
    </label>
  </div>`;

  new WhDialog({
    title: contract ? `Хартия — ${c.name || ""}` : "Новый рукописный контракт / хартия",
    content,
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-file-signature"></i>',
        label: contract ? "Сохранить хартию" : "Скрепить печатью",
        callback: async (h) => {
          const root = domRoot(h);
          const q = (n) => root?.querySelector?.(`[name="${n}"]`);
          const name = (q("name")?.value || "").trim() || "Хартия Протектората";
          const readGrid = (cls) => {
            const o = {};
            root?.querySelectorAll?.(`.${cls}`)?.forEach(i => { const v = Number(i.value) || 0; if (v > 0) o[i.dataset.res] = v; });
            return o;
          };
          const rawObl = String(q("obligations")?.value || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
          const obligations = rawObl.slice(0, 20).map((line, idx) => {
            const done = /^\[[xх✓]\]\s*/i.test(line);
            const text = line.replace(/^\[[xх✓\s]\]\s*/i, "").trim();
            return { id: c.obligations?.[idx]?.id || rid(), text, done };
          }).filter(o => o.text);

          const nextObj = {
            id: c.id || rid(),
            name,
            style: CONTRACT_STYLES[q("style")?.value] ? q("style").value : "imperial",
            status: CONTRACT_STATUSES[q("status")?.value] ? q("status").value : "active",
            sealDate: (q("sealDate")?.value || "").trim(),
            counterparty: (q("counterparty")?.value || "").trim(),
            factionId: q("factionId")?.value || "",
            deadline: (q("deadline")?.value || "").trim(),
            preamble: (q("preamble")?.value || "").trim(),
            clauses: (q("clauses")?.value || "").trim(),
            obligations,
            breachPenalty: (q("breachPenalty")?.value || "").trim(),
            gain: (q("gain")?.value || "").trim(),
            pfDelta: clamp(Math.round(Number(q("pfDelta")?.value) || 0), -10, 10),
            orderDelta: clamp(Math.round(Number(q("orderDelta")?.value) || 0), -10, 10),
            cost: readGrid("contract-cost"),
            income: readGrid("contract-income"),
            gmNote: (q("gmNote")?.value || "").trim(),
            handwritten: true
          };

          const list = foundry.utils.deepClone(game.settings.get(NS, "protectorateContracts") || []);
          const idx = c.id ? list.findIndex(x => x.id === c.id) : -1;
          if (idx >= 0) list[idx] = { ...list[idx], ...nextObj };
          else list.push(nextObj);
          await game.settings.set(NS, "protectorateContracts", list);
          invalidateProtectorateCache();
          if (typeof onSave === "function") onSave(nextObj);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok",
    render: (h) => {
      const root = domRoot(h);
      const facSel = root?.querySelector?.("[name=factionId]");
      const cpIn = root?.querySelector?.("[name=counterparty]");
      facSel?.addEventListener("change", () => {
        if (!cpIn || cpIn.value.trim()) return;
        const f = (factions || []).find(x => x.id === facSel.value);
        if (f) cpIn.value = f.name;
      });
    }
  }, { width: 640, classes: ["warhammer-dbc", "wh-sx-dlg", "wh-px-lore-dlg"] }).render(true);
}

/**
 * 2. Иллюминированный просмотрщик рукописной Хартии / Контракта с чек-листом обязательств и отправкой в чат.
 */
export function openContractReaderDialog(contract, { isGM = false, onEdit = null, onUpdated = null } = {}) {
  if (!contract) return;
  const renderHtml = (c) => {
    const sty = CONTRACT_STYLES[c.style] || CONTRACT_STYLES.imperial;
    const st = CONTRACT_STATUSES[c.status || "active"] || CONTRACT_STATUSES.active;
    const obls = Array.isArray(c.obligations) ? c.obligations : [];
    const doneCnt = obls.filter(o => o.done).length;
    const resChips = `${costChipsHtml(c.cost, "cost")}${costChipsHtml(c.income, "gain")}`;

    return `<div class="px-charter style-${esc(sty.key)}" style="--ch-c:${sty.color}">
      <div class="px-ch-head">
        <div class="px-ch-seal"><i class="fa-solid ${sty.icon}"></i></div>
        <div class="px-ch-title">
          <small>${esc(sty.seal)}${c.sealDate ? ` · ${esc(c.sealDate)}` : ""}</small>
          <h3>${esc(c.name || "Хартия")}</h3>
          <div class="px-ch-meta">
            <span class="px-ch-st" style="--stc:${st.color}"><i class="fa-solid ${st.icon}"></i> ${esc(st.label)}</span>
            ${c.counterparty ? `<span><i class="fa-solid fa-handshake"></i> ${esc(c.counterparty)}</span>` : ""}
            ${c.deadline ? `<span><i class="fa-solid fa-hourglass-half"></i> ${esc(c.deadline)}</span>` : ""}
          </div>
        </div>
      </div>

      ${c.preamble ? `<blockquote class="px-ch-preamble">«${esc(c.preamble)}»</blockquote>` : ""}
      ${c.clauses ? `<div class="px-ch-clauses">${esc(c.clauses)}</div>` : ""}

      ${obls.length ? `<div class="px-ch-sec">
        <div class="px-ch-sec-h">Обязательства сторон <em>${doneCnt}/${obls.length}</em></div>
        <div class="px-ch-obls">${obls.map((o, i) => `
          <label class="px-ch-obl ${o.done ? "is-done" : ""}">
            <input type="checkbox" data-obl-idx="${i}" ${o.done ? "checked" : ""} ${isGM ? "" : "disabled"}/>
            <span>${esc(o.text)}</span>
          </label>`).join("")}</div>
      </div>` : ""}

      ${c.gain ? `<div class="px-ch-sec"><div class="px-ch-sec-h">Выгоды и привилегии</div><div class="px-ch-text">${esc(c.gain)}</div></div>` : ""}
      ${(resChips || c.pfDelta || c.orderDelta) ? `<div class="px-ch-sec">
        <div class="px-ch-sec-h">Механическое влияние за цикл</div>
        <div class="px-cchips">
          ${resChips}
          ${c.pfDelta ? `<span class="${c.pfDelta > 0 ? "gain" : "cost"}">ФП ${c.pfDelta > 0 ? "+" : ""}${c.pfDelta}</span>` : ""}
          ${c.orderDelta ? `<span class="${c.orderDelta > 0 ? "gain" : "cost"}">Порядок ${c.orderDelta > 0 ? "+" : ""}${c.orderDelta}/ц.</span>` : ""}
        </div>
      </div>` : ""}
      ${c.breachPenalty ? `<div class="px-ch-breach"><i class="fa-solid fa-skull"></i> <b>Кара за нарушение:</b> ${esc(c.breachPenalty)}</div>` : ""}
      ${isGM && c.gmNote ? `<div class="px-ch-gmnote"><i class="fa-solid fa-eye-slash"></i> <b>Тайная оговорка ГМа:</b> ${esc(c.gmNote)}</div>` : ""}
    </div>`;
  };

  let cur = foundry.utils.deepClone(contract);
  new WhDialog({
    title: `Грамота — ${cur.name || "Контракт"}`,
    content: renderHtml(cur),
    buttons: {
      chat: {
        icon: '<i class="fa-solid fa-bullhorn"></i>',
        label: "В чат",
        callback: async () => {
          const sty = CONTRACT_STYLES[cur.style] || CONTRACT_STYLES.imperial;
          const st = CONTRACT_STATUSES[cur.status || "active"] || CONTRACT_STATUSES.active;
          const obls = (cur.obligations || []).map(o => `<li>${o.done ? "☑" : "☐"} ${esc(o.text)}</li>`).join("");
          await postLoreCardToChat({
            icon: sty.icon,
            heading: sty.label,
            title: cur.name || "Хартия Протектората",
            subtitle: [cur.counterparty, cur.sealDate, cur.deadline].filter(Boolean).join(" · "),
            badge: st.label,
            badgeColor: st.color,
            bodyHtml: `${cur.preamble ? `<div><em>«${esc(cur.preamble)}»</em></div>` : ""}
              ${cur.clauses ? `<div style="white-space:pre-wrap;margin-top:4px">${esc(cur.clauses)}</div>` : ""}
              ${obls ? `<ul style="margin:5px 0 0 16px">${obls}</ul>` : ""}`,
            footerHtml: [cur.gain ? `Выгоды: ${esc(cur.gain)}` : "", cur.breachPenalty ? `Кара за нарушение: ${esc(cur.breachPenalty)}` : ""].filter(Boolean).join(" · ")
          });
        }
      },
      ...(isGM && typeof onEdit === "function" ? {
        edit: {
          icon: '<i class="fa-solid fa-pen"></i>',
          label: "Править",
          callback: () => onEdit(cur)
        }
      } : {}),
      close: { label: "Закрыть" }
    },
    default: "close",
    render: (h) => {
      if (!isGM) return;
      const root = domRoot(h);
      root?.querySelectorAll?.("input[data-obl-idx]")?.forEach(chk => {
        chk.addEventListener("change", async () => {
          const idx = Number(chk.dataset.oblIdx);
          if (!cur.obligations?.[idx]) return;
          cur.obligations[idx].done = !!chk.checked;
          chk.closest(".px-ch-obl")?.classList.toggle("is-done", !!chk.checked);
          const list = foundry.utils.deepClone(game.settings.get(NS, "protectorateContracts") || []);
          const cIdx = list.findIndex(x => x.id === cur.id);
          if (cIdx >= 0) {
            list[cIdx].obligations = cur.obligations;
            await game.settings.set(NS, "protectorateContracts", list);
            invalidateProtectorateCache();
            if (typeof onUpdated === "function") onUpdated();
          }
        });
      });
    }
  }, { width: 580, classes: ["warhammer-dbc", "wh-sx-dlg", "wh-px-charter-dlg"] }).render(true);
}

/**
 * 3. Диалог Дипломатии Протектората: отношения фракции ко всему Протекторату (−100…+100), привязка к старому договору.
 */
export function openDiplomacyDialog(entry = null, { contracts = [], factions = [], onSave = null } = {}) {
  const isEdit = Boolean(entry?.id);
  const d = entry || {
    id: "", factionId: "", name: "", img: DEFAULT_FACTION_IMG, kind: "dynasty",
    standing: 0, scopeLabel: "Протекторат в целом", linkedContractId: "",
    originClause: "", obligationsSummary: "", pfMod: 0, orderDrift: 0, raidRisk: 0, scrutiny: 0,
    note: "", gmNote: ""
  };
  const band = diplomacyBandFor(d.standing);
  const facOpts = `<option value="">— Самостоятельная сторона —</option>` +
    (factions || []).map(f => `<option value="${esc(f.id)}" ${d.factionId === f.id ? "selected" : ""}>${esc(f.name)} (${formatStandingSigned(f.partyStanding)})</option>`).join("");
  const typeOpts = FACTION_TYPES.map(t => `<option value="${t.key}" ${d.kind === t.key ? "selected" : ""}>${esc(t.label)}</option>`).join("");
  const contractOpts = `<option value="">— Без привязки к договору —</option>` +
    (contracts || []).map(c => `<option value="${esc(c.id)}" ${d.linkedContractId === c.id ? "selected" : ""}>${esc(c.name || "Контракт")}${c.sealDate ? ` (${esc(c.sealDate)})` : ""}</option>`).join("");
  const presetsHtml = FACTION_CREST_PRESETS.map(p =>
    `<button type="button" class="cg-raw reld-crest-pre ${d.img === p.img ? "is-on" : ""}" data-img="${esc(p.img)}" data-tooltip="${esc(p.label)}"><img src="${esc(p.img)}" alt=""/></button>`).join("");

  const content = `<div class="ss-gen px-lore-dlg">
    ${factions.length ? `<label class="ss-gen-field"><span>Импорт / Связь с Фракцией из Паутины Связей</span><select name="factionId">${facOpts}</select></label>` : `<input type="hidden" name="factionId" value=""/>`}
    <div class="reld-fac-top">
      <div class="reld-fac-imgbox">
        <img class="reld-fac-preview" src="${esc(d.img || DEFAULT_FACTION_IMG)}" alt=""/>
        <button type="button" class="cg-raw reld-fac-pick"><i class="fa-solid fa-image"></i> Герб</button>
        <input type="hidden" name="img" value="${esc(d.img || DEFAULT_FACTION_IMG)}"/>
      </div>
      <div class="reld-fac-fields">
        <label class="ss-gen-field"><span>Название стороны / дома / державы</span><input type="text" name="name" value="${esc(d.name || "")}" placeholder="Напр.: Династия Корда, Конклав Магосов…"/></label>
        <div class="px-dlg-row">
          <label class="ss-gen-field"><span>Тип силы</span><select name="kind">${typeOpts}</select></label>
          <label class="ss-gen-field"><span>Адресат отношений</span><input type="text" name="scopeLabel" value="${esc(d.scopeLabel || "Протекторат в целом")}" placeholder="Протекторат в целом"/></label>
        </div>
      </div>
    </div>
    <div class="reld-crest-grid">${presetsHtml}</div>

    <div class="ss-gen-field">
      <div class="reld-trust-head">
        <span>Отношение ко всему Протекторату (−100…+100)</span>
        <em class="reld-aff-cur" style="color:${band.color}">${esc(band.label)} (${formatStandingSigned(d.standing)})</em>
      </div>
      <div class="reld-aff-box">
        <input type="range" class="reld-aff-range" name="standing" min="-100" max="100" value="${clampStanding(d.standing)}"/>
        <div class="reld-aff-steps">
          <button type="button" class="cg-raw reld-aff-step" data-d="-25">−25</button>
          <button type="button" class="cg-raw reld-aff-step" data-d="-10">−10</button>
          <button type="button" class="cg-raw reld-aff-step" data-set="0">0</button>
          <button type="button" class="cg-raw reld-aff-step" data-d="10">+10</button>
          <button type="button" class="cg-raw reld-aff-step" data-d="25">+25</button>
        </div>
      </div>
    </div>

    <label class="ss-gen-field"><span>Подвязанный договор / старая хартия</span><select name="linkedContractId">${contractOpts}</select></label>
    <label class="ss-gen-field"><span>Причина вражды / союза (историческая подоплёка)</span>
      <input type="text" name="originClause" value="${esc(d.originClause || "")}" placeholder="Напр.: Старый пакт 798.M41 — вражда объявлена всему Протекторату"/>
    </label>
    <label class="ss-gen-field"><span>Действующие обязательства и претензии</span>
      <textarea name="obligationsSummary" rows="2" placeholder="Что сторона требует или предоставляет Протекторату…">${esc(d.obligationsSummary || "")}</textarea>
    </label>

    <details class="px-fold">
      <summary><i class="fa-solid fa-sliders"></i> Доп. модификаторы ГМа (сверх автоматических эффектов шкалы)</summary>
      <div class="px-dlg-row4">
        <label class="ss-gen-field"><span>±ФП</span><input type="number" name="pfMod" min="-10" max="10" value="${Number(d.pfMod) || 0}"/></label>
        <label class="ss-gen-field"><span>Порядок/ц.</span><input type="number" name="orderDrift" min="-10" max="10" value="${Number(d.orderDrift) || 0}"/></label>
        <label class="ss-gen-field"><span>+Налёты</span><input type="number" name="raidRisk" min="0" max="5" value="${Number(d.raidRisk) || 0}"/></label>
        <label class="ss-gen-field"><span>+Ордосы</span><input type="number" name="scrutiny" min="0" max="5" value="${Number(d.scrutiny) || 0}"/></label>
      </div>
    </details>

    <label class="ss-gen-field"><span>Публичная справка</span><textarea name="note" rows="2" placeholder="Известная репутация и дипломатическая позиция…">${esc(d.note || "")}</textarea></label>
    <label class="ss-gen-field is-gm-fld"><span><i class="fa-solid fa-eye-slash"></i> Заметка ГМа</span><textarea name="gmNote" rows="2" placeholder="Тайные ходы и ультиматумы…">${esc(d.gmNote || "")}</textarea></label>
  </div>`;

  new WhDialog({
    title: isEdit ? `Дипломатия — ${d.name}` : "Новая сторона дипломатии Протектората",
    content,
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: isEdit ? "Сохранить" : "Добавить сторону",
        callback: async (h) => {
          const root = domRoot(h);
          const q = (n) => root?.querySelector?.(`[name="${n}"]`);
          const name = (q("name")?.value || "").trim();
          if (!name) { ui.notifications?.warn("Введите название стороны или фракции."); return; }
          const next = {
            id: d.id || rid(),
            factionId: q("factionId")?.value || "",
            name,
            img: q("img")?.value || DEFAULT_FACTION_IMG,
            kind: q("kind")?.value || "dynasty",
            standing: clampStanding(q("standing")?.value ?? 0),
            scopeLabel: (q("scopeLabel")?.value || "").trim() || "Протекторат в целом",
            linkedContractId: q("linkedContractId")?.value || "",
            originClause: (q("originClause")?.value || "").trim(),
            obligationsSummary: (q("obligationsSummary")?.value || "").trim(),
            pfMod: clamp(Math.round(Number(q("pfMod")?.value) || 0), -10, 10),
            orderDrift: clamp(Math.round(Number(q("orderDrift")?.value) || 0), -10, 10),
            raidRisk: clamp(Math.round(Number(q("raidRisk")?.value) || 0), 0, 5),
            scrutiny: clamp(Math.round(Number(q("scrutiny")?.value) || 0), 0, 5),
            note: (q("note")?.value || "").trim(),
            gmNote: (q("gmNote")?.value || "").trim()
          };
          const st = getProtectorateState();
          const idx = st.diplomacy.findIndex(x => x.id === next.id);
          if (idx >= 0) st.diplomacy[idx] = next;
          else st.diplomacy.unshift(next);
          await saveProtectorateState(st);
          if (typeof onSave === "function") onSave(next);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok",
    render: (h) => {
      const root = domRoot(h);
      const imgIn = root?.querySelector?.("[name=img]");
      const prev = root?.querySelector?.(".reld-fac-preview");
      const setImg = (src) => {
        if (!src) return;
        if (imgIn) imgIn.value = src;
        if (prev) prev.src = src;
        root?.querySelectorAll?.(".reld-crest-pre")?.forEach(b => b.classList.toggle("is-on", b.dataset.img === src));
      };
      root?.querySelector?.(".reld-fac-pick")?.addEventListener("click", () => {
        const FP = foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
        new FP({ type: "image", current: imgIn?.value || "", callback: (p) => setImg(p) }).browse();
      });
      root?.querySelectorAll?.(".reld-crest-pre")?.forEach(b => b.addEventListener("click", () => setImg(b.dataset.img || "")));

      const range = root?.querySelector?.("[name=standing]");
      const lbl = root?.querySelector?.(".reld-aff-cur");
      const upd = (val) => {
        const v = clampStanding(val);
        const b = diplomacyBandFor(v);
        if (range) range.value = String(v);
        if (lbl) { lbl.textContent = `${b.label} (${formatStandingSigned(v)})`; lbl.style.color = b.color; }
      };
      range?.addEventListener("input", () => upd(range.value));
      root?.querySelectorAll?.(".reld-aff-step")?.forEach(b => b.addEventListener("click", () => {
        if ("set" in b.dataset) upd(Number(b.dataset.set) || 0);
        else upd((Number(range?.value) || 0) + (Number(b.dataset.d) || 0));
      }));

      // Автозаполнение при выборе Фракции из Паутины Связей
      root?.querySelector?.("select[name=factionId]")?.addEventListener("change", (ev) => {
        const f = (factions || []).find(x => x.id === ev.currentTarget.value);
        if (!f) return;
        const nm = root.querySelector("[name=name]");
        if (nm && !isEdit) nm.value = f.name;
        const kd = root.querySelector("[name=kind]");
        if (kd && f.type) kd.value = f.type;
        if (f.img) setImg(f.img);
        if (!isEdit) upd(f.partyStanding ?? 0);
        const nt = root.querySelector("[name=note]");
        if (nt && !nt.value.trim() && f.summary) nt.value = f.summary;
      });
    }
  }, { width: 620, classes: ["warhammer-dbc", "wh-sx-dlg", "wh-px-lore-dlg"] }).render(true);
}

/**
 * 4. Редактор рукописного (или существующего) Кризиса Протектората.
 */
export function openCrisisEditorDialog(crisis = null, { snap = null, contracts = [], onSave = null } = {}) {
  const isEdit = Boolean(crisis?.id);
  const stNow = getProtectorateState();
  const systems = snap?.systems || [];
  const cr = crisis || {
    id: "", custom: true, title: "", subtitle: "", desc: "",
    sysId: systems[0]?.id || "", sysName: systems[0]?.name || "",
    bodyId: "", bodyName: "", factionName: "", linkedContractId: "",
    severity: "medium",
    effect: { outputMul: 0.85, orderDrift: -4, pfMod: 0, blockaded: false },
    options: [
      { key: "opt1", label: "Решительные меры", cost: { plasteel: 15 }, requiresShip: false, reward: { orderDelta: 6 }, note: "Кризис улажен силой ресурсов." },
      { key: "opt2", label: "Дипломатический компромисс", cost: {}, requiresShip: false, reward: { orderDelta: -2 }, note: "Достигнут хрупкий компромисс." }
    ],
    startedCycle: stNow.cycle, gmNote: ""
  };

  const sysOpts = `<option value="">— Весь Протекторат —</option>` +
    systems.map(s => `<option value="${esc(s.id)}" ${cr.sysId === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("");
  const allBodies = systems.flatMap(s => s.bodies.map(b => ({ ...b, sysId: s.id, sysName: s.name })));
  const bodyOpts = `<option value="">— Вся система —</option>` +
    allBodies.map(b => `<option value="${esc(b.id)}" data-sys="${esc(b.sysId)}" ${cr.bodyId === b.id && (!cr.sysId || cr.sysId === b.sysId) ? "selected" : ""}>${esc(b.name)} (${esc(b.sysName)})</option>`).join("");
  const contractOpts = `<option value="">— Без договора —</option>` +
    (contracts || []).map(c => `<option value="${esc(c.id)}" ${cr.linkedContractId === c.id ? "selected" : ""}>${esc(c.name || "Контракт")}</option>`).join("");

  const opts3 = [0, 1, 2].map(i => cr.options?.[i] || { key: `opt${i + 1}`, label: "", cost: {}, requiresShip: false, reward: {}, note: "" });
  const effOut = cr.effect?.outputMul != null ? Number(cr.effect.outputMul) : 1;

  const optRowsHtml = opts3.map((o, i) => `
    <div class="px-cropt-ed" data-opt-i="${i}">
      <div class="px-dlg-row">
        <label class="ss-gen-field"><span>Вариант #${i + 1} (пусто = скрыт)</span><input type="text" name="o_lbl_${i}" value="${esc(o.label || "")}" placeholder="Напр.: Выбить блокаду флотом / Договориться…"/></label>
        <label class="ss-gen-field"><span>Цена ресурсов (напр.: Пласталь: 15, Оружие: 10)</span><input type="text" name="o_cost_${i}" value="${esc(_fmtResShort(o.cost))}" placeholder="пусто = бесплатно"/></label>
      </div>
      <div class="px-dlg-row3">
        <label class="ss-gen-field"><span>±Порядок</span><input type="number" name="o_ord_${i}" min="-30" max="30" value="${Number(o.reward?.orderDelta) || 0}"/></label>
        <label class="ss-gen-field"><span>±ФП (пост.)</span><input type="number" name="o_pf_${i}" min="-5" max="5" value="${Number(o.reward?.pfEarned) || 0}"/></label>
        <label class="sx-check" style="align-self:end;margin-bottom:4px"><input type="checkbox" name="o_ship_${i}" ${o.requiresShip ? "checked" : ""}/> Нужен корабль</label>
      </div>
      <label class="ss-gen-field"><span>Итог для Летописи</span><input type="text" name="o_note_${i}" value="${esc(o.note || "")}" placeholder="Что произойдёт при выборе этого пути…"/></label>
    </div>`).join("");

  const content = `<div class="ss-gen px-lore-dlg">
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Заголовок кризиса</span><input type="text" name="title" value="${esc(cr.title || "")}" placeholder="Напр.: Ультиматум Дома Корда / Бунт в доках"/></label>
      <label class="ss-gen-field"><span>Подзаголовок / Дата</span><input type="text" name="subtitle" value="${esc(cr.subtitle || "")}" placeholder="815.M42 · Особое донесение"/></label>
    </div>
    <div class="px-dlg-row3">
      <label class="ss-gen-field"><span>Система</span><select name="sysId">${sysOpts}</select></label>
      <label class="ss-gen-field"><span>Мир / Станция</span><select name="bodyId">${bodyOpts}</select></label>
      <label class="ss-gen-field"><span>Тяжесть</span>
        <select name="severity">
          <option value="low" ${cr.severity === "low" ? "selected" : ""}>Низкая</option>
          <option value="medium" ${(cr.severity || "medium") === "medium" ? "selected" : ""}>Средняя</option>
          <option value="high" ${cr.severity === "high" ? "selected" : ""}>Высокая</option>
          <option value="critical" ${cr.severity === "critical" ? "selected" : ""}>Критическая</option>
        </select>
      </label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Замешанная фракция / сторона</span><input type="text" name="factionName" value="${esc(cr.factionName || "")}" placeholder="Гильдия, культ, соперник…"/></label>
      <label class="ss-gen-field"><span>Связанный договор</span><select name="linkedContractId">${contractOpts}</select></label>
    </div>
    <label class="ss-gen-field"><span>Художественное описание кризиса (видно игрокам)</span>
      <textarea name="desc" rows="4" placeholder="Опишите ситуацию, угрозы, слухи и требования…">${esc(cr.desc || "")}</textarea>
    </label>
    <div class="px-dlg-row4">
      <label class="ss-gen-field"><span>Выпуск мира</span>
        <select name="outputMul">
          <option value="1" ${effOut === 1 ? "selected" : ""}>100%</option>
          <option value="0.85" ${effOut === 0.85 ? "selected" : ""}>85% (−15%)</option>
          <option value="0.75" ${effOut === 0.75 ? "selected" : ""}>75% (−25%)</option>
          <option value="0.6" ${effOut === 0.6 ? "selected" : ""}>60% (−40%)</option>
          <option value="0.4" ${effOut === 0.4 ? "selected" : ""}>40% (−60%)</option>
        </select>
      </label>
      <label class="ss-gen-field"><span>Порядок/цикл</span><input type="number" name="orderDrift" min="-20" max="10" value="${Number(cr.effect?.orderDrift) || 0}"/></label>
      <label class="ss-gen-field"><span>±ФП пока активен</span><input type="number" name="pfMod" min="-10" max="5" value="${Number(cr.effect?.pfMod) || 0}"/></label>
      <label class="sx-check" style="align-self:end;margin-bottom:4px"><input type="checkbox" name="blockaded" ${cr.effect?.blockaded ? "checked" : ""}/> Блокада</label>
    </div>
    <details class="px-fold" open>
      <summary><i class="fa-solid fa-code-branch"></i> Варианты разрешения кризиса (до 3 путей)</summary>
      ${optRowsHtml}
    </details>
    <label class="ss-gen-field is-gm-fld"><span><i class="fa-solid fa-eye-slash"></i> Заметка ГМа (скрыта)</span>
      <textarea name="gmNote" rows="2" placeholder="Скрытые зацепки, виновники, триггеры…">${esc(cr.gmNote || "")}</textarea>
    </label>
  </div>`;

  new WhDialog({
    title: isEdit ? `Кризис — ${cr.title}` : "Новый рукописный кризис Протектората",
    content,
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-triangle-exclamation"></i>',
        label: isEdit ? "Сохранить кризис" : "Объявить кризис",
        callback: async (h) => {
          const root = domRoot(h);
          const q = (n) => root?.querySelector?.(`[name="${n}"]`);
          const title = (q("title")?.value || "").trim();
          if (!title) { ui.notifications?.warn("Укажите заголовок кризиса."); return; }
          const bodyId = q("bodyId")?.value || "";
          const parentId = q("bodyId")?.selectedOptions?.[0]?.dataset.sys;
          const sysId = parentId || q("sysId")?.value || "";
          const sysObj = systems.find(s => s.id === sysId);
          const bodyObj = allBodies.find(b => b.id === bodyId && b.sysId === sysId);
          const effect = {};
          const om = Number(q("outputMul")?.value);
          if (Number.isFinite(om) && om !== 1) effect.outputMul = om;
          const od = Math.round(Number(q("orderDrift")?.value) || 0);
          if (od) effect.orderDrift = od;
          const pm = Math.round(Number(q("pfMod")?.value) || 0);
          if (pm) effect.pfMod = pm;
          if (q("blockaded")?.checked) effect.blockaded = true;

          const options = [];
          for (let i = 0; i < 3; i++) {
            const label = (q(`o_lbl_${i}`)?.value || "").trim();
            if (!label) continue;
            const cost = _parseResShort(q(`o_cost_${i}`)?.value || "");
            const reward = {};
            const ord = Math.round(Number(q(`o_ord_${i}`)?.value) || 0);
            const pf = Math.round(Number(q(`o_pf_${i}`)?.value) || 0);
            if (ord) reward.orderDelta = ord;
            if (pf) reward.pfEarned = pf;
            options.push({
              key: opts3[i]?.key || `opt_${i + 1}`,
              label,
              cost,
              requiresShip: !!q(`o_ship_${i}`)?.checked,
              reward,
              note: (q(`o_note_${i}`)?.value || "").trim()
            });
          }

          const st = getProtectorateState();
          const next = {
            ...cr,
            id: cr.id || rid(),
            custom: true,
            title,
            subtitle: (q("subtitle")?.value || "").trim(),
            desc: (q("desc")?.value || "").trim(),
            sysId,
            sysName: sysObj?.name || (sysId ? cr.sysName : "Весь Протекторат"),
            bodyId,
            bodyName: bodyObj?.name || "",
            factionName: (q("factionName")?.value || "").trim(),
            linkedContractId: q("linkedContractId")?.value || "",
            severity: q("severity")?.value || "medium",
            effect,
            options,
            startedCycle: cr.startedCycle || st.cycle,
            gmNote: (q("gmNote")?.value || "").trim()
          };
          const idx = st.crises.findIndex(x => x.id === next.id);
          if (idx >= 0) st.crises[idx] = next;
          else st.crises.unshift(next);
          await saveProtectorateState(st);
          if (typeof onSave === "function") onSave(next);
        }
      },
      ...(isEdit ? {
        del: {
          icon: '<i class="fa-solid fa-trash"></i>',
          label: "Снять",
          callback: async () => {
            const st = getProtectorateState();
            st.crises = st.crises.filter(x => x.id !== cr.id);
            await saveProtectorateState(st);
            if (typeof onSave === "function") onSave(null);
          }
        }
      } : {}),
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 660, classes: ["warhammer-dbc", "wh-sx-dlg", "wh-px-lore-dlg"] }).render(true);
}

/**
 * 5. Редактор рукописного События / Записи Летописи (создание нового с опц. эффектом ИЛИ детализация существующей записи).
 */
export function openCustomEventDialog(entry = null, { entryIndex = -1, snap = null, onSave = null } = {}) {
  const isEdit = entryIndex >= 0 && Boolean(entry);
  const stNow = getProtectorateState();
  const h = entry || {
    cycle: stNow.cycle, eventTitle: "", eventKind: "neutral", dateLabel: "",
    crisisTarget: "", factionName: "", note: "", gmNote: "", custom: true
  };

  const content = `<div class="ss-gen px-lore-dlg">
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Заголовок события</span><input type="text" name="eventTitle" value="${esc(h.eventTitle || "")}" placeholder="Напр.: Посольство Вольного Дома / Знамение в варпе"/></label>
      <label class="ss-gen-field"><span>Дата / Подзаголовок</span><input type="text" name="dateLabel" value="${esc(h.dateLabel || "")}" placeholder="815.M42"/></label>
    </div>
    <div class="px-dlg-row3">
      <label class="ss-gen-field"><span>Характер</span>
        <select name="eventKind">
          <option value="boon" ${h.eventKind === "boon" ? "selected" : ""}>Благо / Удача</option>
          <option value="neutral" ${(h.eventKind || "neutral") === "neutral" ? "selected" : ""}>Хроника / Весть</option>
          <option value="choice" ${h.eventKind === "choice" ? "selected" : ""}>Интрига / Дипломатия</option>
          <option value="crisis" ${h.eventKind === "crisis" ? "selected" : ""}>Тревога / Угроза</option>
          <option value="resolved" ${h.eventKind === "resolved" ? "selected" : ""}>Итог / Победа</option>
        </select>
      </label>
      <label class="ss-gen-field"><span>Цикл #</span><input type="number" name="cycle" min="1" value="${Number(h.cycle) || stNow.cycle}"/></label>
      <label class="ss-gen-field"><span>Место / Мир / Сторона</span><input type="text" name="crisisTarget" value="${esc(h.crisisTarget || "")}" placeholder="Система или фракция"/></label>
    </div>
    <label class="ss-gen-field"><span>Художественный текст события (Летопись)</span>
      <textarea name="note" rows="4" placeholder="Расскажите историю события для летописи Протектората…">${esc(h.note || "")}</textarea>
    </label>
    ${!isEdit ? `<details class="px-fold">
      <summary><i class="fa-solid fa-sparkles"></i> Мгновенный эффект события (необязательно)</summary>
      <div class="px-dlg-row3">
        <label class="ss-gen-field"><span>±ФП (накопл.)</span><input type="number" name="pfEarned" min="-10" max="10" value="0"/></label>
        <label class="ss-gen-field"><span>±ФП (на цикл)</span><input type="number" name="pfTempBonus" min="-10" max="10" value="0"/></label>
        <label class="ss-gen-field"><span>±Порядок миров</span><input type="number" name="orderDelta" min="-30" max="30" value="0"/></label>
      </div>
      <label class="ss-gen-field"><span>Ресурсы на склад (напр.: Провизия: 20, Пласталь: -10)</span>
        <input type="text" name="stockDelta" placeholder="Название: число через запятую"/>
      </label>
      <label class="sx-check"><input type="checkbox" name="toChat" checked/> Опубликовать вестник события в чат</label>
    </details>` : ""}
    <label class="ss-gen-field is-gm-fld"><span><i class="fa-solid fa-eye-slash"></i> Заметка ГМа</span>
      <textarea name="gmNote" rows="2" placeholder="Скрытые последствия для следующих циклов…">${esc(h.gmNote || "")}</textarea>
    </label>
  </div>`;

  new WhDialog({
    title: isEdit ? `Править запись Летописи — Цикл #${h.cycle}` : "Новое рукописное событие Протектората",
    content,
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-feather-pointed"></i>',
        label: isEdit ? "Сохранить запись" : "Вписать в Летопись",
        callback: async (html) => {
          const root = domRoot(html);
          const q = (n) => root?.querySelector?.(`[name="${n}"]`);
          const eventTitle = (q("eventTitle")?.value || "").trim();
          if (!eventTitle) { ui.notifications?.warn("Введите заголовок события."); return; }
          const st = getProtectorateState();
          const nextEntry = {
            ...h,
            cycle: Math.max(1, Math.round(Number(q("cycle")?.value) || st.cycle)),
            at: h.at || Date.now(),
            custom: true,
            eventTitle,
            eventKind: q("eventKind")?.value || "neutral",
            dateLabel: (q("dateLabel")?.value || "").trim(),
            crisisTarget: (q("crisisTarget")?.value || "").trim(),
            note: (q("note")?.value || "").trim(),
            gmNote: (q("gmNote")?.value || "").trim()
          };
          if (isEdit && st.history[entryIndex]) {
            st.history[entryIndex] = nextEntry;
          } else {
            const pfE = Math.round(Number(q("pfEarned")?.value) || 0);
            const pfT = Math.round(Number(q("pfTempBonus")?.value) || 0);
            const ordD = Math.round(Number(q("orderDelta")?.value) || 0);
            const stk = _parseResShort(q("stockDelta")?.value || "");
            if (pfE) st.pf.earned += pfE;
            if (pfT) st.pf.tempBonus += pfT;
            for (const [k, v] of Object.entries(stk)) {
              if (k in st.stockpile) st.stockpile[k] = Math.max(0, (Number(st.stockpile[k]) || 0) + v);
            }
            if (ordD && snap?.systems?.length) {
              for (const w of snap.systems.flatMap(s => s.bodies.filter(b => b.isColony))) {
                const curOrd = worldMeta(st, w.sysId, w.id).order ?? w.order;
                st.worlds[worldKey(w.sysId, w.id)] = { ...worldMeta(st, w.sysId, w.id), tier: w.permanentTier, order: clamp(curOrd + ordD, 0, 100) };
              }
            }
            st.history = [nextEntry, ...st.history].slice(0, 24);
            if (q("toChat")?.checked) {
              await postLoreCardToChat({
                icon: "fa-feather-pointed",
                heading: "Вестник Протектората",
                title: nextEntry.eventTitle,
                subtitle: [nextEntry.dateLabel, `Цикл #${nextEntry.cycle}`, nextEntry.crisisTarget].filter(Boolean).join(" · "),
                bodyHtml: nextEntry.note ? `<div style="white-space:pre-wrap">${esc(nextEntry.note)}</div>` : ""
              });
            }
          }
          await saveProtectorateState(st);
          if (typeof onSave === "function") onSave(nextEntry);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 580, classes: ["warhammer-dbc", "wh-sx-dlg", "wh-px-lore-dlg"] }).render(true);
}
