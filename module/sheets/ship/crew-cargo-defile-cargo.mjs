// module/sheets/ship/crew-cargo-defile-cargo.mjs — подбор и генерация грузов, бортовой склад, события трюма.
import {
  getCargoType, CARGO_TYPES, CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY,
  crewRatingSkill
} from "../../constants/ship.mjs";
import {
  CARGO_FACTIONS, CARGO_TRAITS, CARGO_CONTRACT_SOURCES,
  SHIP_CARGO_PRESETS, rollRandomCargoLots
} from "../../constants/ship-cargo-catalog.mjs";
import { resolveCargoIcon } from "../../constants/ship-cargo-icons.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { ICO } from "./constants.mjs";
import { resolveOfficerStat } from "./officers-drop.mjs";

export const ShipCargoStashMixin = {
  /**
   * Взять груз на борт: две вкладки — готовые партии (Rogue Trader / CRPG) с фильтром
   * по фракции-покупателю и пустые партии по 32 типам CARGO_TYPES.
   */
  _showCargoPicker() {
    const presetGroups = {};
    SHIP_CARGO_PRESETS.forEach((p, idx) => {
      const gName = (Array.isArray(p.folder) ? p.folder.at(-1) : p.folder) || "Торговые грузы";
      (presetGroups[gName] ??= []).push({ p, idx });
    });
    const presetBadges = (sys) => CARGO_TRAITS
      .filter(tr => sys?.[tr.key])
      .map(tr => `<span class="cp-badge ${tr.cls}">${esc(tr.badge)}</span>`).join("");

    const factionChips = [
      `<button type="button" class="cp-chip on" data-faction="">Все фракции</button>`,
      ...CARGO_FACTIONS.map(f => `<button type="button" class="cp-chip" data-faction="${esc(f.key)}" data-tooltip="${esc(f.desc)}">${esc(f.short)}</button>`)
    ].join("");

    const presetHtml = Object.entries(presetGroups).map(([g, list]) => `
      <div class="cp-group" data-cp-group="${esc(g)}"><div class="cp-group-name">${esc(g)} <em>${list.length}</em></div>
        <div class="cp-list">${list.map(({ p, idx }) => {
          const s = p.system || {};
          const buyersAttr = (p.buyerKeys || []).join(",");
          const searchStr = `${p.name} ${s.description} ${s.buyers} ${s.origin} ${g}`.toLowerCase();
          return `<button type="button" class="cp-item cp-preset" data-preset="${idx}" data-buyers="${esc(buyersAttr)}" data-search="${esc(searchStr)}" data-tooltip="${esc(s.description)}">
            <span class="cp-item-name">${esc(p.name)}</span>
            <span class="cp-item-ex">${presetBadges(s)}${s.buyers ? `<span class="cp-buyers">сбыт: ${esc(s.buyers)}</span>` : ""} ${esc(s.description)}</span>
            <span class="cp-item-r">LC ${s.lc} · R ${s.rarity >= 0 ? s.rarity : `−${Math.abs(s.rarity)}`}</span>
          </button>`;
        }).join("")}</div>
      </div>`).join("");

    const typeGroups = {};
    for (const c of CARGO_TYPES) (typeGroups[c.group] ??= []).push(c);
    const typesHtml = Object.entries(typeGroups).map(([g, list]) => `
      <div class="cp-group" data-cp-group="${esc(g)}"><div class="cp-group-name">${esc(g)}</div>
        <div class="cp-list">${list.map(c => `
          <button type="button" class="cp-item cp-type" data-key="${esc(c.key)}" data-search="${esc(`${c.label} ${c.examples} ${c.buyers || ""} ${g}`.toLowerCase())}" data-tooltip="${esc(c.examples)}">
            <span class="cp-item-name">${esc(c.label)}</span>
            <span class="cp-item-ex">${c.buyers ? `<span class="cp-buyers">${esc(c.buyers)}</span> ` : ""}${esc(c.examples)}</span>
            <span class="cp-item-r">R ${esc(String(c.rarity))}</span>
          </button>`).join("")}</div>
      </div>`).join("");

    let busy = false;
    let mode = "presets";
    let faction = "";
    const dlg = new Dialog({
      title: "Взять груз на борт",
      content: `<div class="wh-cargo-picker">
        <div class="cp-tabs">
          <button type="button" class="cp-tab on" data-mode="presets"><i class="fa-solid fa-boxes-stacked"></i> Готовые грузы (${SHIP_CARGO_PRESETS.length})</button>
          <button type="button" class="cp-tab" data-mode="types"><i class="fa-solid fa-layer-group"></i> По типу (${CARGO_TYPES.length})</button>
        </div>
        <input type="search" class="cp-search" placeholder="Поиск по названию, товару, фракции или примерам…"/>
        <div class="cp-factions" data-cp-factions>${factionChips}</div>
        <div class="cp-hint">Выберите готовую партию Rogue Trader (с флагами, сбытом и редкостью) или пустую категорию для своего груза.</div>
        <div class="cp-pane" data-pane="presets">${presetHtml}</div>
        <div class="cp-pane" data-pane="types" style="display:none;">${typesHtml}</div>
      </div>`,
      buttons: { close: { label: "Закрыть" } },
      default: "close",
      render: html => {
        const applyFilter = () => {
          const q = String(html.find(".cp-search").val() || "").trim().toLowerCase();
          html.find(`.cp-pane[data-pane="${mode}"] .cp-group`).each((_, grp) => {
            let visible = 0;
            grp.querySelectorAll(".cp-item").forEach(btn => {
              const okSearch = !q || (btn.dataset.search || "").includes(q);
              const okFac = mode !== "presets" || !faction || (btn.dataset.buyers || "").split(",").includes(faction);
              const ok = okSearch && okFac;
              btn.style.display = ok ? "" : "none";
              if (ok) visible++;
            });
            grp.style.display = visible ? "" : "none";
          });
        };
        html.find(".cp-tab").click(ev => {
          mode = ev.currentTarget.dataset.mode || "presets";
          html.find(".cp-tab").each((_, b) => b.classList.toggle("on", b.dataset.mode === mode));
          html.find(".cp-pane").each((_, p) => { p.style.display = p.dataset.pane === mode ? "" : "none"; });
          html.find("[data-cp-factions]").css("display", mode === "presets" ? "" : "none");
          applyFilter();
        });
        html.find(".cp-chip").click(ev => {
          faction = ev.currentTarget.dataset.faction || "";
          html.find(".cp-chip").each((_, b) => b.classList.toggle("on", (b.dataset.faction || "") === faction));
          applyFilter();
        });
        html.find(".cp-search").on("input", applyFilter);

        html.find(".cp-preset").click(async ev => {
          if (busy) return;
          const idx = Number(ev.currentTarget.dataset.preset);
          const preset = SHIP_CARGO_PRESETS[idx];
          if (!preset) return;
          busy = true;
          try {
            const [it] = await this.actor.createEmbeddedDocuments("Item", [{
              name: preset.name,
              type: "cargo",
              img: preset.img,
              system: foundry.utils.deepClone(preset.system)
            }]);
            dlg.close();
            it?.sheet.render(true);
          } finally {
            busy = false;
          }
        });

        html.find(".cp-type").click(async ev => {
          if (busy) return;
          const key = ev.currentTarget.dataset.key;
          const t   = getCargoType(key);
          if (!t) return;
          busy = true;
          try {
            const cargoSys = {
              cargoType: key, lc: 1, quantity: 1, quality: "common",
              // Базовая редкость — середина диапазона типа; «Различное» даёт 0.
              rarity: (t.rMin != null) ? Math.round((t.rMin + t.rMax) / 2) : 0,
              rarityManual: false,
              baseRarity: t.rarity,
              buyers: t.buyers || "",
              xenos: key === "xenoArtefacts",
              archeotech: key === "archeotech",
              contraband: key === "contraband",
              heretical: key === "hereticTrophies",
              perishable: key === "livingCargo" || key === "xenoFauna",
              volatile: key === "explosives" || key === "fuel" || key === "plasma",
              description: t.examples
            };
            const [it] = await this.actor.createEmbeddedDocuments("Item", [{
              name: t.label, type: "cargo",
              img: resolveCargoIcon({ system: cargoSys }),
              system: cargoSys
            }]);
            dlg.close();
            it?.sheet.render(true);
          } finally {
            busy = false;
          }
        });
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], width: 700, height: 620, resizable: true });
    dlg.render(true);
  },

  /**
   * Генератор случайных торговых контрактов и трофеев (референс Rogue Trader + CRPG).
   * Позволяет быстро накинуть 1–5 тематических партий в трюм после абордажа, находки или сделки.
   */
  _showCargoContractDialog() {
    let sourceKey = "rogueTrader";
    let count = 2;
    let lots = rollRandomCargoLots(sourceKey, count);

    const renderLotsHtml = () => lots.map(l => {
      const s = l.preset.system;
      const flags = CARGO_TRAITS.filter(tr => s?.[tr.key]).map(tr => `<span class="cp-badge ${tr.cls}">${esc(tr.badge)}</span>`).join("");
      const rTxt = s.rarity >= 0 ? s.rarity : `−${Math.abs(s.rarity)}`;
      return `<div class="cp-roll-row">
        <div class="cp-roll-main">
          <b>${esc(l.preset.name)}</b>
          <span class="cp-roll-meta">${l.qty} × ${s.lc} LC · ${esc(CARGO_QUALITY[l.quality] || l.quality)} · R ${rTxt}${s.buyers ? ` · сбыт: ${esc(s.buyers)}` : ""}</span>
          ${flags ? `<div class="cp-roll-flags">${flags}</div>` : ""}
          <div class="cp-roll-desc">${esc(s.description)}</div>
        </div>
      </div>`;
    }).join("");

    const srcOpts = CARGO_CONTRACT_SOURCES.map(s => `<option value="${esc(s.key)}"${s.key === sourceKey ? " selected" : ""}>${esc(s.label)}</option>`).join("");
    let busy = false;
    const dlg = new Dialog({
      title: "Случайный груз / трофей (Rogue Trader)",
      content: `<div class="wh-cargo-picker wh-cargo-roll">
        <div class="atk-dlg-row"><label>Источник:</label><select id="cr-src">${srcOpts}</select></div>
        <div class="atk-dlg-row"><label>Партий (1–5):</label><input id="cr-cnt" type="number" min="1" max="5" value="${count}"/></div>
        <div class="cp-roll-list" id="cr-list">${renderLotsHtml()}</div>
      </div>`,
      buttons: {
        reroll: {
          label: "Перебросить",
          callback: () => false
        },
        add: {
          label: "Загрузить в трюм",
          callback: async () => {
            if (busy || !lots.length) return;
            busy = true;
            try {
              const docs = lots.map(l => ({
                name: l.preset.name,
                type: "cargo",
                img: l.preset.img,
                system: {
                  ...foundry.utils.deepClone(l.preset.system),
                  quantity: l.qty,
                  quality: l.quality,
                  origin: l.origin
                }
              }));
              await this.actor.createEmbeddedDocuments("Item", docs);
              const srcLabel = lots[0]?.source?.label || "Трофеи";
              const rows = lots.map(l => `<li><b>${esc(l.preset.name)}</b> — ${l.qty} × ${l.preset.system.lc} LC (${esc(CARGO_QUALITY[l.quality] || l.quality)}, R ${l.preset.system.rarity})</li>`).join("");
              await this._chat(`<div class="roll-header">📦 Погрузка в трюм — ${esc(srcLabel)}</div>
                <ul style="margin:4px 0 0;padding-left:16px;font-size:.88em;">${rows}</ul>`);
              ui.notifications.info(`В трюм добавлено партий: ${docs.length}.`);
            } finally {
              busy = false;
            }
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "add",
      render: html => {
        const refresh = () => {
          sourceKey = String(html.find("#cr-src").val() || "rogueTrader");
          count = Math.max(1, Math.min(5, parseInt(html.find("#cr-cnt").val()) || 2));
          lots = rollRandomCargoLots(sourceKey, count);
          html.find("#cr-list").html(renderLotsHtml());
        };
        html.find("#cr-src, #cr-cnt").on("change", refresh);
        // Перехват кнопки «Перебросить» без закрытия окна
        const rerollBtn = html.closest(".app, .dialog, dialog").find('button[data-button="reroll"], button[data-action="reroll"]');
        rerollBtn.off("click").on("click", ev => {
          ev.preventDefault();
          ev.stopPropagation();
          refresh();
        });
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], width: 580, resizable: true });
    dlg.render(true);
  },

  /** Создание личного предмета прямо в бортовом складе корабля. */
  _showCreateStashDialog() {
    const types = [
      ["gear", "Снаряжение"],
      ["weapon", "Оружие"],
      ["armor", "Броня"],
      ["ammo", "Боеприпасы"],
      ["drug", "Препарат"],
      ["tool", "Инструмент"],
      ["forcefield", "Силовое поле"]
    ];
    const opts = types.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join("");
    new Dialog({
      title: "Добавить предмет на бортовой склад",
      content: `<div style="padding:6px;">
        <div class="atk-dlg-row"><label>Название:</label><input id="st-name" type="text" value="Новый предмет"/></div>
        <div class="atk-dlg-row"><label>Тип:</label><select id="st-type">${opts}</select></div>
        <div class="atk-dlg-row"><label>Количество:</label><input id="st-qty" type="number" value="1" min="1"/></div>
      </div>`,
      buttons: {
        ok: {
          label: "Добавить",
          callback: async html => {
            const name = String(html.find("#st-name").val() || "").trim() || "Новый предмет";
            const type = String(html.find("#st-type").val() || "gear");
            const qty  = Math.max(1, parseInt(html.find("#st-qty").val()) || 1);
            const [it] = await this.actor.createEmbeddedDocuments("Item", [{
              name, type, system: { quantity: qty }
            }]);
            it?.sheet.render(true);
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "ok"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], width: 420, resizable: true }).render(true);
  },

  /** Передача предмета с бортового склада персонажу или другому кораблю. */
  async _transferStashItem(item) {
    if (!item) return;
    const targets = (game.actors?.contents || game.actors || [])
      .filter(a => a && a.id !== this.actor.id && a.isOwner && ["character", "ship", "vehicle", "daemon", "demonPrince"].includes(a.type))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
    if (!targets.length) {
      return ui.notifications.warn("Нет доступных персонажей или кораблей для передачи (вы можете просто перетащить строку на открытый лист).");
    }
    const opts = targets.map(a => `<option value="${a.id}">${esc(a.name)} (${a.type === "ship" ? "корабль" : a.type === "vehicle" ? "техника" : "персонаж"})</option>`).join("");
    const hasQty = typeof item.system?.quantity === "number" && item.system.quantity > 1;
    const qtyVal = Math.max(1, Number(item.system?.quantity) || 1);
    new Dialog({
      title: `Передать: ${item.name}`,
      content: `<div style="padding:6px;">
        <div class="atk-dlg-row"><label>Кому передать:</label><select id="tr-actor">${opts}</select></div>
        ${hasQty ? `<div class="atk-dlg-row"><label>Количество (1–${qtyVal}):</label><input id="tr-qty" type="number" value="${qtyVal}" min="1" max="${qtyVal}"/></div>` : ""}
      </div>`,
      buttons: {
        ok: {
          label: "Передать",
          callback: async html => {
            const dest = game.actors?.get?.(html.find("#tr-actor").val());
            if (!dest || !dest.isOwner) return ui.notifications.warn("Нет прав на целевого актора.");
            const moveQty = hasQty ? Math.max(1, Math.min(qtyVal, parseInt(html.find("#tr-qty").val()) || 1)) : qtyVal;
            const obj = item.toObject();
            delete obj._id;
            delete obj.folder;
            delete obj.sort;
            if (hasQty) obj.system = { ...(obj.system || {}), quantity: moveQty };
            await dest.createEmbeddedDocuments("Item", [obj]);
            if (hasQty && moveQty < qtyVal) {
              await item.update({ "system.quantity": qtyVal - moveQty });
            } else {
              await item.delete();
            }
            ui.notifications.info(`«${item.name}»${hasQty ? ` ×${moveQty}` : ""} передан → ${dest.name}.`);
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "ok"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], width: 420, resizable: true }).render(true);
  },

  /**
   * Броски событий по грузам (раздел «Грузы»): порча, воровство, повреждение
   * от попаданий и гибель пассажиров.
   */
  async _rollCargoEvent(kind) {
    const sys = this.actor.system;
    const d   = sys.derived || {};
    const hasHold = this.actor.items.some(i => i.type === "component" && i.system.kind === "hold" && !i.system.damaged && (!i.system.status || i.system.status === "intact" || i.system.status === "depressurized"));
    const cr = crewRatingSkill(sys.crew?.rating) + (Number(d.combat?.crBonus) || 0);
    const cargoItems = this.actor.items.filter(i => i.type === "cargo");
    const exposedPerish = cargoItems.filter(i => i.system.perishable && !i.system.inHold);
    const exposedVolatile = cargoItems.filter(i => i.system.volatile && !i.system.inHold);

    if (kind === "inspection") {
      const risky = cargoItems.filter(i => i.system.contraband || i.system.heretical || i.system.xenos);
      const exposed = risky.filter(i => !i.system.inHold);
      const hasSecretHold = this.actor.items.some(i => i.type === "component" && i.system.kind === "hold" && /тайный|контрабанд|скрыт/i.test(`${i.name} ${i.system.aspects || ""}`) && !i.system.damaged);
      const off = resolveOfficerStat(this.actor, /капитан|старпом|квартирмейстер/i, "fel", { fallback: cr });
      const baseMod = (hasSecretHold ? 20 : 0) - exposed.length * 10;
      const riskList = risky.length
        ? risky.map(i => `<li><b>${esc(i.name)}</b>${i.system.inHold ? " <i>(в спецотсеке)</i>" : ""}${i.system.heretical ? " · <b>ЕРЕСТЬ</b>" : ""}${i.system.contraband ? " · контрабанда" : ""}${i.system.xenos ? " · ксено" : ""}</li>`).join("")
        : "<li>Нелегальных или запретных партий в описи трюма не отмечено.</li>";
      new Dialog({
        title: "Таможня / Досмотр трюма",
        content: `<div style="padding:6px;">
          <div class="atk-dlg-row"><label>Порог Deceive / Charm / Inf${off.name ? ` (${esc(off.name)})` : ""}:</label><input id="ci-thr" type="number" value="${off.value}"/></div>
          <div class="atk-dlg-row"><label>Модификатор (тайники / открытый груз):</label><input id="ci-mod" type="number" value="${baseMod}"/></div>
          <div class="atk-range-info" style="font-size:0.84em;">Выявлено рискованных партий: <b>${risky.length}</b> (не в спецотсеке: <b>${exposed.length}</b>).${hasSecretHold ? " Тайный отсек на борту: +20." : ""}
            <ul style="margin:4px 0 0;padding-left:16px;">${riskList}</ul></div>
        </div>`,
        buttons: {
          roll: {
            label: "Пройти досмотр",
            callback: async html => {
              const thr = (parseInt(html.find("#ci-thr").val()) || 0) + (parseInt(html.find("#ci-mod").val()) || 0);
              const roll = await new Roll("1d100").evaluate();
              const res = evalTest(roll.total, thr);
              const hasHeresy = risky.some(i => i.system.heretical);
              const outcome = res.success
                ? `<span class="roll-success">Успех (${res.deg} СУ) — досмотр пройден чисто (бумаги в порядке / инспектор удовлетворён).</span>`
                : `<span class="roll-failure">Провал (${res.deg} СП) — досмотр выявил нарушения! ${hasHeresy
                  ? "В трюме есть еретический груз: грозит тревога Инквизиции, арест или бой!"
                  : "Конфискация части контрабанды, штраф −1d5 Влияния либо крупная взятка."}</span>`;
              await this._chat(`<div class="roll-header">⚖ Таможенный досмотр трюма</div>
                <div class="roll-threshold">Порог <b>${thr}</b> · рискованных партий: ${risky.length} (открытых: ${exposed.length})</div>
                <div class="roll-dice">${ICO.dice} 1d100: <b>${roll.total}</b></div>
                <div class="roll-outcome">${outcome}</div>`, [roll]);
            }
          },
          cancel: { label: "Отмена" }
        },
        default: "roll"
      }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], width: 470, resizable: true }).render(true);
      return;
    }

    if (kind === "spoil" || kind === "theft") {
      const isSpoil = kind === "spoil";
      const off = isSpoil
        ? resolveOfficerStat(this.actor, /квартирмейстер|старпом|магос|капитан/i, "int", { fallback: cr })
        : resolveOfficerStat(this.actor, /квартирмейстер|мастер порядка|комиссар|капитан/i, "fel", { fallback: Number(sys.crew?.morale) || cr });
      const defThr = isSpoil ? off.value : Math.max(0, off.value + (hasHold ? CARGO_HOLD_BONUS : 0));
      const perishHint = (isSpoil && exposedPerish.length)
        ? ` Внимание: хрупкого/живого груза вне спецотсеков — ${exposedPerish.length} пар. (провал вдвое тяжелее).`
        : "";
      new Dialog({
        title: isSpoil ? "Груз: сохранность в пути" : "Груз: воровство экипажа",
        content: `<div style="padding:6px;">
          <div class="atk-dlg-row"><label>${isSpoil ? "Порог Trade (Voidfarer)" : "Порог CM / Inf / Command"}${off.name ? ` (${esc(off.name)})` : ""}:</label><input id="ce-thr" type="number" value="${defThr}"/></div>
          <div class="atk-dlg-row"><label>Доп. модификатор:</label><input id="ce-mod" type="number" value="0"/></div>
          <div class="atk-range-info" style="font-size:0.84em;">${isSpoil
            ? `Каждая степень провала снижает Качество 1 LC, критический провал уничтожает партию.${hasHold ? " Спец. грузовые узлы на борту защищают от порчи." : ""}${perishHint}`
            : `Каждая степень провала — часть груза украдена.${hasHold ? ` Бонус +${CARGO_HOLD_BONUS} за грузовые узлы уже учтён.` : ""}`}</div>
        </div>`,
        buttons: {
          roll: {
            label: "Бросок!",
            callback: async html => {
              const thr = (parseInt(html.find("#ce-thr").val()) || 0) + (parseInt(html.find("#ce-mod").val()) || 0);
              const roll = await new Roll("1d100").evaluate();
              const res = evalTest(roll.total, thr);
              const title = isSpoil ? "Груз: сохранность в пути" : "Груз: воровство экипажа";
              const outcome = res.success
                ? `<span class="roll-success">Успех (${res.deg} СУ) — ${isSpoil ? "груз дошёл в целости" : "хищений нет"}.</span>`
                : `<span class="roll-failure">Провал (${res.deg} СП) — ${isSpoil
                  ? `качество ${res.deg} LC снижается на 1 ступень${roll.total >= 96 ? " (крит. провал — партия уничтожена!)" : ""}`
                  : `часть груза разворована (${res.deg} СП — штраф к обмену / недовольство заказчика)`}.</span>`;
              await this._chat(`<div class="roll-header">${esc(title)}</div>
                <div class="roll-threshold">${isSpoil ? "Trade (Voidfarer)" : "CM / Inf / Command"} → Порог <b>${thr}</b>${hasHold ? " (есть спецотсеки)" : ""}</div>
                <div class="roll-dice">${ICO.dice} 1d100: <b>${roll.total}</b></div>
                <div class="roll-outcome">${outcome}</div>`, [roll]);
            }
          },
          cancel: { label: "Отмена" }
        },
        default: "roll"
      }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], width: 440, resizable: true }).render(true);
      return;
    }

    let title, th, note, unitLbl;
    const volWarn = (kind === "damage" || kind === "crit") && exposedVolatile.length
      ? ` ⚠ На борту есть опасный/взрывной груз вне спецотсеков (${exposedVolatile.map(i => i.name).slice(0, 3).join(", ")}): при потере партии возможен пожар или детонация в трюме!`
      : "";
    if (kind === "damage") {
      th = CARGO_DAMAGE.nodeHit.threshold;
      title = "Груз: повреждение от боя";
      unitLbl = "LC";
      note = "Повреждение узла без External или падение INT. Груз в специализированных отсеках гибнет только при критическом повреждении самого отсека." + volWarn;
    } else if (kind === "crit") {
      th = CARGO_DAMAGE.critEffect.threshold;
      title = "Груз: критический эффект";
      unitLbl = "LC";
      note = "Критические эффекты 3, 4 и 7 этот тест не вызывают." + volWarn;
    } else if (kind === "passengers") {
      th = CARGO_DAMAGE.passengers.threshold;
      title = "Пассажиры: потери при падении CP";
      unitLbl = "PC";
      note = `На борту: ${d.pc?.aboard ?? 0} PC.`;
    } else return;

    const roll = await new Roll("1d100").evaluate();
    const dof = roll.total >= th ? (1 + Math.floor((roll.total - th) / 10)) : 0;
    const outcome = dof > 0
      ? `<span class="roll-failure">${kind === "passengers" ? "Пассажиры гибнут" : "Часть груза уничтожена"} — потеряно <b>${dof} ${unitLbl}</b> (${dof} СП от порога ${th}+).</span>`
      : `<span class="roll-success">${kind === "passengers" ? "Пассажиры уцелели." : "Груз уцелел."}</span>`;
    await this._chat(`<div class="roll-header">${esc(title)}</div>
      <div class="roll-threshold">Порог опасности: <b>${th}+</b></div>
      <div class="roll-dice">${ICO.dice} 1d100: <b>${roll.total}</b></div>
      <div class="roll-outcome">${outcome}</div>
      <div class="roll-threshold" style="font-size:0.84em;">${esc(note)}</div>`, [roll]);
  }
};
