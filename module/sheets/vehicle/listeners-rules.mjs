// module/sheets/vehicle/listeners-rules.mjs
// Слушатели уникальных правил, черт, опций, вариантов, 1-клик установки оснащения и GM-редакторов.

const openLibraryBrowser = (...args) => import("../../apps/library-browser.mjs").then(m => m.openLibraryBrowser(...args));
import { packDocs } from "../../helpers/pack-cache.mjs";
import { isHouseruleDocAllowed } from "../../helpers/houserules.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import {
  RULE_TAG_LABELS, formatTraitRating, formatTraitEffectChips, formatGearEffectChips, normGearKey
} from "./context.mjs";

const TRAIT_IMG = "systems/warhammer-dbc/assets/actor-icons/vehicle.svg";

const TRAIT_GROUP_LABELS = {
  "aeldari-tech": "Книга Техники Аэльдари",
  throne: "Книга Трона",
  machines: "Базовые черты (DoomBC Machines)"
};

async function postVehicleCard(actor, { icon = "fa-scroll", subtitle = "", title = "", chips = [], body = "" }) {
  const chipHtml = chips.length
    ? `<div class="veh-chat-chips" style="display:flex;flex-wrap:wrap;gap:4px;margin:4px 0;">${chips.map(c => `<span style="padding:1px 6px;border:1px solid var(--cs-line, rgba(196,156,78,0.34));font-size:0.82em;">${esc(c)}</span>`).join("")}</div>`
    : "";
  const bodyHtml = body
    ? `<div class="roll-threshold" style="white-space:pre-wrap;line-height:1.45;">${esc(body)}</div>`
    : "";
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header"><i class="fa-solid ${esc(icon)}"></i> ${esc(title)}${subtitle ? ` <span style="opacity:.7;font-size:.85em;">· ${esc(subtitle)}</span>` : ""}</div>
      ${chipHtml}
      ${bodyHtml}
    </div>`
  }, chatMode()));
}

function openRuleEditorDialog(actor, { kind = "special", idx = null } = {}) {
  const isEdit = idx !== null && idx >= 0;
  const field = kind === "faction" ? "factionRules" : "specialRules";
  const existing = isEdit ? (actor.system[field]?.[idx] || null) : null;
  const curName = existing?.name || "";
  const curTag = existing?.tag || (kind === "faction" ? "faction" : "passive");
  const curText = existing?.text || "";

  const tagOpts = Object.entries(RULE_TAG_LABELS)
    .map(([k, lbl]) => `<option value="${esc(k)}" ${k === curTag ? "selected" : ""}>${esc(lbl)}</option>`)
    .join("");

  const content = `
    <div class="wh-vehicle-dialog wh-veh-editor-dlg" style="display:flex;flex-direction:column;gap:8px;padding:6px;">
      ${!isEdit ? `<div class="atk-dlg-row"><label>Раздел:</label>
        <select id="vr-kind">
          <option value="special" ${kind === "special" ? "selected" : ""}>Особое правило машины</option>
          <option value="faction" ${kind === "faction" ? "selected" : ""}>Правило фракции</option>
        </select>
      </div>` : ""}
      <div class="atk-dlg-row"><label>Название:</label><input id="vr-name" type="text" value="${esc(curName)}" placeholder="Напр. Техника Небес"/></div>
      <div class="atk-dlg-row"><label>Тег:</label><select id="vr-tag">${tagOpts}</select></div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <label style="font-size:0.85em;opacity:.85;">Текст правила:</label>
        <textarea id="vr-text" rows="6" style="width:100%;resize:vertical;">${esc(curText)}</textarea>
      </div>
    </div>`;

  new Dialog({
    title: isEdit ? "Редактировать правило техники" : "Новое правило техники",
    content,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: async html => {
          const targetKind = isEdit ? kind : (html.find("#vr-kind").val() || "special");
          const targetField = targetKind === "faction" ? "factionRules" : "specialRules";
          const name = String(html.find("#vr-name").val() || "").trim();
          const tag = String(html.find("#vr-tag").val() || "passive").trim();
          const text = String(html.find("#vr-text").val() || "").trim();
          if (!name) return ui.notifications.warn("Укажите название правила.");
          const list = foundry.utils.deepClone(actor.system[targetField] || []);
          const entry = { ...(existing || {}), id: existing?.id || foundry.utils.randomID(), name, tag, text };
          if (isEdit && idx < list.length) list[idx] = entry;
          else list.push(entry);
          await actor.update({ [`system.${targetField}`]: list });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-attack-dialog"], width: 520 }).render(true);
}

function openOptionOrVariantDialog(actor, mode = "option") {
  const isOpt = mode === "option";
  const content = `
    <div class="wh-vehicle-dialog wh-veh-editor-dlg" style="display:flex;flex-direction:column;gap:8px;padding:6px;">
      <div class="atk-dlg-row"><label>Название:</label><input id="vov-name" type="text" placeholder="${isOpt ? "Напр. Джетбайк Раптор" : "Напр. Паттерн Оса"}"/></div>
      <div class="atk-dlg-row"><label>Редкость (R):</label><input id="vov-rar" type="number" value="0" min="-5" max="5"/></div>
      ${isOpt ? `<div class="atk-dlg-row"><label>Связанное оснащение:</label><input id="vov-gear" type="text" placeholder="Необязательно"/></div>` : ""}
      <div style="display:flex;flex-direction:column;gap:4px;">
        <label style="font-size:0.85em;opacity:.85;">Описание:</label>
        <textarea id="vov-text" rows="5" style="width:100%;resize:vertical;"></textarea>
      </div>
    </div>`;

  new Dialog({
    title: isOpt ? "Новая опция техники" : "Новый вариант (паттерн) техники",
    content,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Добавить",
        callback: async html => {
          const name = String(html.find("#vov-name").val() || "").trim();
          const rarity = parseInt(html.find("#vov-rar").val()) || 0;
          const text = String(html.find("#vov-text").val() || "").trim();
          if (!name) return ui.notifications.warn("Укажите название.");
          const field = isOpt ? "options" : "variants";
          const list = foundry.utils.deepClone(actor.system[field] || []);
          const rec = { id: foundry.utils.randomID(), name, rarity, text, active: false };
          if (isOpt) {
            const gearName = String(html.find("#vov-gear").val() || "").trim();
            if (gearName) rec.gearName = gearName;
          }
          list.push(rec);
          await actor.update({ [`system.${field}`]: list });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-attack-dialog"], width: 500 }).render(true);
}

async function installAvailableGear(actor, gearName) {
  const targetKey = normGearKey(gearName);
  if (!targetKey) return;
  const already = actor.items.find(i => {
    if (i.type !== "vehicleGear") return false;
    const parts = String(i.name || "").split("/").map(normGearKey).filter(Boolean);
    return normGearKey(i.name) === targetKey || parts.includes(targetKey);
  });
  if (already) {
    return ui.notifications.info(`«${already.name}» уже установлено на «${actor.name}».`);
  }

  const pack = game.packs.get("warhammer-dbc.vehicle-equipment");
  if (!pack) return ui.notifications.warn("Компендиум «Снаряжение техники» не найден.");
  const docs = (await packDocs(pack.collection)).filter(d => d.type === "vehicleGear" && isHouseruleDocAllowed(d));

  const match = docs.find(d => {
    const parts = String(d.name || "").split("/").map(normGearKey).filter(Boolean);
    return normGearKey(d.name) === targetKey || parts.includes(targetKey);
  }) || docs.find(d => {
    const parts = String(d.name || "").split("/").map(normGearKey).filter(Boolean);
    return parts.some(p => p.length >= 4 && (p.includes(targetKey) || targetKey.includes(p)));
  });

  if (!match) {
    return ui.notifications.warn(`Оснащение «${gearName}» не найдено в доступной библиотеке (проверьте настройки хоумрулов).`);
  }
  const data = match.toObject();
  delete data._id;
  delete data.folder;
  delete data.sort;
  await actor.createEmbeddedDocuments("Item", [data]);
  ui.notifications.info(`Установлено: ${match.name}.`);
}

/** Привязка слушателей правил, черт, опций, вариантов, лора и чат-карточек. */
export function bindVehicleRulesListeners(sheet, html, { isEditable = false } = {}) {
  const actor = sheet.actor;
  const idOf = ev => ev.currentTarget.closest("[data-item-id]")?.dataset.itemId;

  // ── Отправка правил, черт, оснащения, опций и вариантов в чат (доступно всем зрителям) ──
  html.find(".veh-rule-chat").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const el = ev.currentTarget;
    const kind = el.dataset.kind === "faction" ? "factionRules" : "specialRules";
    const idx = parseInt(el.dataset.idx);
    const rule = actor.system[kind]?.[idx];
    if (!rule) return;
    await postVehicleCard(actor, {
      icon: kind === "factionRules" ? "fa-flag" : "fa-bolt",
      subtitle: `${actor.name} · ${RULE_TAG_LABELS[rule.tag] || (kind === "factionRules" ? "Фракция" : "Особое")}`,
      title: rule.name,
      body: rule.text
    });
  });

  html.find(".veh-trait-chat").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = actor.items.get(idOf(ev));
    if (!item) return;
    const rating = formatTraitRating(item.system);
    const chips = formatTraitEffectChips(item).map(c => c.text);
    const body = [item.system.benefit, item.system.description].filter(Boolean).join("\n\n");
    await postVehicleCard(actor, {
      icon: "fa-dna",
      subtitle: actor.name,
      title: rating ? `${item.name} (${rating})` : item.name,
      chips,
      body
    });
  });

  html.find(".veh-gear-chat").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = actor.items.get(idOf(ev));
    if (!item) return;
    const chips = formatGearEffectChips(item).map(c => c.text);
    await postVehicleCard(actor, {
      icon: "fa-toolbox",
      subtitle: `${actor.name}${item.system.active === false ? " · выкл." : ""}`,
      title: item.name,
      chips,
      body: item.system.description || ""
    });
  });

  html.find(".veh-option-chat").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const idx = parseInt(ev.currentTarget.dataset.idx);
    const opt = actor.system.options?.[idx];
    if (!opt) return;
    await postVehicleCard(actor, {
      icon: "fa-sliders",
      subtitle: `${actor.name} · Опция`,
      title: opt.name,
      body: opt.text || ""
    });
  });

  html.find(".veh-variant-chat").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const idx = parseInt(ev.currentTarget.dataset.idx);
    const v = actor.system.variants?.[idx];
    if (!v) return;
    await postVehicleCard(actor, {
      icon: "fa-code-branch",
      subtitle: `${actor.name} · Вариант`,
      title: v.name,
      body: v.text || ""
    });
  });

  // ── Переключение редактора лора (на вкладке Записи) ──
  html.find(".veh-lore-edit-toggle").on("click", ev => {
    ev.preventDefault();
    const box = html.find(".veh-lore-editor");
    box.toggleClass("is-open");
  });

  if (!isEditable) return;

  // ── Библиотека черт техники + создание/открытие/удаление ──
  html.find(".veh-library-trait").on("click", async ev => {
    ev.preventDefault();
    await openLibraryBrowser(actor, {
      title: "Библиотека — Черты техники",
      packs: ["warhammer-dbc.vehicle-traits"],
      filter: doc => doc.type === "vehicleTrait",
      groupBy: doc => TRAIT_GROUP_LABELS[doc.system?.book] || "Черты техники",
      custom: { label: "Создать свою", data: { name: "Новая черта", type: "vehicleTrait", img: TRAIT_IMG } }
    });
  });

  html.find(".veh-create-trait").on("click", async () => {
    const [it] = await actor.createEmbeddedDocuments("Item", [
      { name: "Новая черта", type: "vehicleTrait", img: TRAIT_IMG }
    ]);
    it?.sheet.render(true);
  });

  html.find(".veh-trait-open").on("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    actor.items.get(idOf(ev))?.sheet.render(true);
  });

  html.find(".veh-trait-del").on("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    actor.items.get(idOf(ev))?.delete();
  });

  // ── Тумблеры опций и вариантов ──
  html.find(".veh-option-toggle").on("change", async ev => {
    ev.stopPropagation();
    const idx = parseInt(ev.currentTarget.dataset.idx);
    const list = foundry.utils.deepClone(actor.system.options || []);
    if (!list[idx]) return;
    list[idx].active = Boolean(ev.currentTarget.checked);
    await actor.update({ "system.options": list });
  });

  html.find(".veh-variant-toggle").on("change", async ev => {
    ev.stopPropagation();
    const idx = parseInt(ev.currentTarget.dataset.idx);
    const list = foundry.utils.deepClone(actor.system.variants || []);
    if (!list[idx]) return;
    list[idx].active = Boolean(ev.currentTarget.checked);
    await actor.update({ "system.variants": list });
  });

  // ── 1-клик установка доступного оснащения ──
  html.find(".veh-avail-gear-install").on("click", async ev => {
    ev.preventDefault();
    const name = ev.currentTarget.dataset.gear;
    if (name) await installAvailableGear(actor, name);
  });

  // ── GM-редакторы правил, опций и вариантов ──
  html.find(".veh-rule-add").on("click", ev => {
    ev.preventDefault();
    openRuleEditorDialog(actor, { kind: ev.currentTarget.dataset.kind || "special" });
  });
  html.find(".veh-rule-edit").on("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const kind = ev.currentTarget.dataset.kind === "faction" ? "faction" : "special";
    const idx = parseInt(ev.currentTarget.dataset.idx);
    if (Number.isFinite(idx)) openRuleEditorDialog(actor, { kind, idx });
  });
  html.find(".veh-rule-del").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const field = ev.currentTarget.dataset.kind === "faction" ? "factionRules" : "specialRules";
    const idx = parseInt(ev.currentTarget.dataset.idx);
    const list = foundry.utils.deepClone(actor.system[field] || []);
    if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
    list.splice(idx, 1);
    await actor.update({ [`system.${field}`]: list });
  });

  html.find(".veh-option-add").on("click", ev => {
    ev.preventDefault();
    openOptionOrVariantDialog(actor, "option");
  });
  html.find(".veh-option-del").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const idx = parseInt(ev.currentTarget.dataset.idx);
    const list = foundry.utils.deepClone(actor.system.options || []);
    if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
    list.splice(idx, 1);
    await actor.update({ "system.options": list });
  });

  html.find(".veh-variant-add").on("click", ev => {
    ev.preventDefault();
    openOptionOrVariantDialog(actor, "variant");
  });
  html.find(".veh-variant-del").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const idx = parseInt(ev.currentTarget.dataset.idx);
    const list = foundry.utils.deepClone(actor.system.variants || []);
    if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
    list.splice(idx, 1);
    await actor.update({ "system.variants": list });
  });
}
