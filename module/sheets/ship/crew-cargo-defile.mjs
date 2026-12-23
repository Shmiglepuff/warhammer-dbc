// module/sheets/ship/crew-cargo-defile.mjs — трюм и грузы, бортовой склад, запасы, осквернение/искажения, восстановление экипажа и бунт.
import {
  getCargoType, CARGO_TYPES, CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY,
  moralePerInfluence, SHORE_LEAVE, CREW_RECRUIT, MUTINY_APPROACHES, MUTINY_WIN_DOS,
  crewRatingSkill, shipMoraleMaximum
} from "../../constants/ship.mjs";
import {
  CARGO_FACTIONS, CARGO_TRAITS, CARGO_CONTRACT_SOURCES,
  SHIP_CARGO_PRESETS, rollRandomCargoLots
} from "../../constants/ship-cargo-catalog.mjs";
import { CARGO_ICONS, resolveCargoIcon } from "../../constants/ship-cargo-icons.mjs";
import { SHIP_DEFILEMENT_THRESHOLDS, DAEMON_DISTORTION, resolveShipDistortions, distortionJournalText, submutationPatron } from "../../constants/ship-corruption.mjs";
const openLibraryBrowser = (...args) => import("../../apps/library-browser.mjs").then(m => m.openLibraryBrowser(...args));
const openTradeExchange  = (...args) => import("../../apps/trade-exchange.mjs").then(m => m.openTradeExchange(...args));
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { ICO, STASH_TYPE_LABELS } from "./constants.mjs";
import { resolveOfficerStat } from "./officers-drop.mjs";

export const ShipCrewCargoDefileMixin = {
  // Бросок Искажения осквернения (1d100 + табличный модификатор порога).
  async _rollDefileDistortion(html) {
    const lvl = html.find(".ship-distort-threshold").val();
    const thr = [...SHIP_DEFILEMENT_THRESHOLDS, DAEMON_DISTORTION].find(t => String(t.level) === String(lvl))
                || SHIP_DEFILEMENT_THRESHOLDS[2];
    const system = this.actor.system;
    const allRolls = [];
    const roll = async formula => {
      const result = await new Roll(formula).evaluate();
      allRolls.push(result);
      return result.total;
    };
    const chooseSubmutation = async ({dist, patron}) => {
      const prompt = "Вместо 1d10 МИ может выбрать вариант бога корабля или отряда";
      const choice = await Dialog.prompt({
        title: dist.name + " · субмутация",
        content: '<p>' + prompt + (patron ? " (" + esc(patron) + ")" : "") + ", с. " + dist.page
          + '.</p><select id="distortion-submut">'
          + '<option value="0">Случайная · 1d10</option>'
          + dist.submut.table.filter(s => submutationPatron(dist, s)).map(s => '<option value="' + s.min + '">' + submutationPatron(dist, s) + " · " + esc(s.name) + '</option>').join("")
          + '</select>',
        label: "Применить", callback: root => root.find("#distortion-submut").val()
      });
      return choice == null ? null : Number(choice);
    };
    const entries = await resolveShipDistortions({
      threshold: thr, dp: Number(system.defilement) || thr.dp, history: system.distortions || [], roll, chooseSubmutation
    });
    if (!entries.length) return;
    const blocks = entries.map(e => {
      const table = e.table ? '<table><tbody>' + e.table.headers.map((h, i) =>
        '<tr><th>' + esc(h) + '</th><td>' + esc(String(e.table.values[i])) + '</td></tr>').join("") + '</tbody></table>' : "";
      return '<div class="roll-dice">' + esc(e.threshold) + ' · ' + (e.roll === "авто" ? "авто" : "1d100 = " + e.roll + " → " + e.total)
        + '</div><div class="roll-outcome"><b>' + esc(e.name) + ' (' + e.range + ')</b> · с. ' + e.voidPage + '</div>'
        + (e.submut ? '<div class="roll-threshold">' + (e.subRoll ? "1d10 = " + e.subRoll : "Выбор МИ") + ' · <b>' + esc(e.submut) + '</b></div>' : "")
        + '<div class="roll-distort-desc">' + esc(e.desc) + '</div>' + table;
    });
    const data = entries.map(e => ({...e, id:foundry.utils.randomID(), ts:Date.now(), desc:distortionJournalText(e)}));
    await this.actor.update({"system.distortions":[...(this.actor.system.distortions || []), ...data]});
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({actor:this.actor}),
      content: '<div class="wh-roll-result"><div class="roll-header">Осквернение корабля — Искажение</div>'
        + '<div class="roll-threshold">' + thr.dp + ' DP · мод. ' + (thr.mod >= 0 ? "+" : "") + thr.mod + '</div>'
        + blocks.join("<hr>") + '</div>',
      rolls: allRolls, sound: CONFIG.sounds.dice
    }, chatMode()));
  },

  _rollMutiny() {
    const cr = crewRatingSkill(this.actor.system.crew?.rating) + (Number(this.actor.system.derived?.combat?.crBonus) || 0);
    const cap = resolveOfficerStat(this.actor, /капитан|старпом|комиссар/i, "fel", { fallback: cr, preferRe: /капитан/i });
    const penCmd = Number(this.actor.system.derived?.penalties?.command) || 0;
    const defCmd = Math.max(0, cap.value + penCmd);
    new Dialog({
      title: "Тест бунта (Command)",
      content: `<div style="padding:6px;"><div class="atk-dlg-row"><label>Command капитана${cap.name ? ` (${esc(cap.name)})` : ""}:</label><input id="mut-cmd" type="number" value="${defCmd}"/></div>
        <div class="atk-range-info" style="font-size:0.84em;">Тест Command +0 при падении CM до 70/40/10${penCmd ? ` (учтён штраф морали/численности ${penCmd})` : ""}. Провал → часть экипажа бунтует.</div></div>`,
      buttons: {
        roll: {
          label: "Бросок!",
          callback: async html => {
            const cmd = parseInt(html.find("#mut-cmd").val()) || 0;
            const r = await (new Roll("1d100")).evaluate();
            const ok = evalTest(r.total, cmd).success;
            const rollMode = chatMode();
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor: this.actor }),
              content: `<div class="wh-roll-result"><div class="roll-header">Тест бунта — Command</div>
                <div class="roll-threshold">Command: <b>${cmd}</b></div>
                <div class="roll-dice">${ICO.dice} 1d100: <b>${r.total}</b></div>
                <div class="roll-outcome">${ok ? `<span class="roll-success">Бунт предотвращён</span>` : `<span class="roll-failure">Бунт! Часть экипажа восстаёт — подавление встречным Command/Charm/Intimidation.</span>`}</div></div>`,
              rolls: [r], sound: CONFIG.sounds.dice
            }, rollMode));
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "roll"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], resizable: true }).render(true);
  },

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
  },

  /** Пределы CP и CM: восстановление не поднимает показатели выше нормы. */
  _crewCaps() {
    const d = this.actor.system.derived || {};
    return {
      cmMax: shipMoraleMaximum(this.actor.system),
      cpMax: 100 + (Number(d.crewMaxBonus) || 0)
    };
  },

  /** Изменить CP/CM с обрезкой по пределам (0…max). */
  async _adjustCrew({ cp = 0, cm = 0 }) {
    const { cmMax, cpMax } = this._crewCaps();
    const c = this.actor.system.crew || {};
    const upd = {};
    if (cp) upd["system.crew.population"] = Math.max(0, Math.min(cpMax, (Number(c.population) || 0) + cp));
    if (cm) upd["system.crew.morale"]     = Math.max(0, Math.min(cmMax, (Number(c.morale) || 0) + cm));
    if (Object.keys(upd).length) await this.actor.update(upd);
  },

  /**
   * Восстановление экипажа (раздел «Восстановление»). kind: morale | population.
   * Каждый способ считает результат и сам правит показатель, не превышая предел.
   */
  _showCrewRecovery(kind) {
    const die  = moralePerInfluence(this.actor.system.shipType);
    const caps = this._crewCaps();
    const heavy = die === "1d5" ? " (крупный корабль — команда многочисленнее)" : "";

    const moraleForm = `
      <div class="cr-way">
        <div class="cr-way-h">Дары и траты Inf</div>
        <div class="cr-way-b">
          Потрачено Inf: <input id="cr-inf" type="number" value="1" min="1"/>
          — по <b>${die}</b> CM за единицу${heavy}.
          <button type="button" class="cr-go" data-way="inf">Раздать</button>
        </div>
      </div>
      <div class="cr-way">
        <div class="cr-way-h">Сплотить команду — раз за игровую встречу</div>
        <div class="cr-way-b">
          <select id="cr-rally-skill">
            <option value="Charm">Charm −10</option>
            <option value="Intimidation">Intimidation −10</option>
          </select>
          навык: <input id="cr-rally" type="number" value="40"/>
          — <b>+2 CM за степень успеха</b>.
          <button type="button" class="cr-go" data-way="rally">Бросок</button>
        </div>
      </div>
      <div class="cr-way">
        <div class="cr-way-h">Сойти на берег — CM до предела (${caps.cmMax})</div>
        <div class="cr-way-b">
          <select id="cr-shore">
            ${SHORE_LEAVE.map(x => `<option value="${x.key}">${x.label} — ${x.weeks} нед.</option>`).join("")}
          </select>
          <button type="button" class="cr-go" data-way="shore">Встать на якорь</button>
        </div>
      </div>`;

    const popForm = `
      <div class="cr-way">
        <div class="cr-way-h">Вербовка на населённой планете</div>
        <div class="cr-way-b">
          <select id="cr-place">
            ${CREW_RECRUIT.map(x => `<option value="${x.key}" data-avail="${x.avail}">${x.label} — доступность ${x.avail >= 0 ? "+" : ""}${x.avail}</option>`).join("")}
          </select>
          Inf: <input id="cr-recruit" type="number" value="40"/>
          <button type="button" class="cr-go" data-way="recruit">Тест реквизиции</button>
          <div class="cr-note">Успех — экипаж набран полностью (до ${caps.cpMax}). Провал — искать команду в другом месте.</div>
        </div>
      </div>
      <div class="cr-way">
        <div class="cr-way-h">Каторжники из местных тюрем</div>
        <div class="cr-way-b">
          Платить не нужно, но CM немедленно падает на <b>1d10+10</b> и не восстановится,
          пока корабль стоит у этой планеты.
          <button type="button" class="cr-go" data-way="convicts">Принять каторжников</button>
        </div>
      </div>
      <div class="cr-way">
        <div class="cr-way-h">Отряды вербовщиков</div>
        <div class="cr-way-b cr-note">
          Трущобы, подулей, лагеря рабов. Нужен тест Common Lore (Sump) или Forbidden Lore
          (Underworld), чтобы выйти на нужных людей, и Commerce — чтобы сговориться. Плата
          вербовщикам на финансах торговца не сказывается. Ведёт МИ вручную.
        </div>
      </div>`;

    const dlg = new Dialog({
      title: kind === "morale" ? "Восстановление морали (CM)" : "Восстановление численности (CP)",
      content: `<div class="wh-crew-recovery">${kind === "morale" ? moraleForm : popForm}</div>`,
      buttons: { close: { label: "Закрыть" } },
      default: "close",
      render: html => html.find(".cr-go").click(ev => this._runRecovery(ev.currentTarget.dataset.way, html))
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], width: 560, resizable: true });
    dlg.render(true);
  },

  async _runRecovery(way, html) {
    const caps = this._crewCaps();
    const say = (title, body, rolls = []) => ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${title}</div>${body}</div>`,
      rolls, sound: rolls.length ? CONFIG.sounds.dice : null
    }, chatMode()));

    if (way === "inf") {
      const n = Math.max(1, parseInt(html.find("#cr-inf").val()) || 1);
      const die = moralePerInfluence(this.actor.system.shipType);
      const formula = /^\d+/.test(die) ? die.replace(/^\d+/, String(n)) : `${n}${die}`;
      const r = await new Roll(formula).evaluate();
      await this._adjustCrew({ cm: r.total });
      await say("Дары экипажу",
        `<div class="roll-dice">Потрачено Inf: <b>${n}</b> · ${esc(formula)} = <b>+${r.total}</b> CM</div>
         <div class="roll-threshold">Предел CM: ${caps.cmMax}.</div>`, [r]);

    } else if (way === "rally") {
      const sk = html.find("#cr-rally-skill").val();
      const tv = (parseInt(html.find("#cr-rally").val()) || 0) - 10;
      const r  = await new Roll("1d100").evaluate();
      const dos = this._dos(r.total, tv);
      const gain = dos * 2;
      if (gain) await this._adjustCrew({ cm: gain });
      await say(`Сплотить команду — ${esc(sk)} −10`,
        `<div class="roll-dice">Порог <b>${tv}</b> · бросок <b>${r.total}</b></div>
         <div class="roll-outcome">${dos
            ? `<span class="roll-success">Успех, СУ ${dos} → <b>+${gain}</b> CM</span>`
            : `<span class="roll-failure">Провал</span>`}</div>
         <div class="roll-threshold">Применить можно лишь раз за игровую встречу.</div>`, [r]);

    } else if (way === "shore") {
      const x = SHORE_LEAVE.find(o => o.key === html.find("#cr-shore").val());
      if (!x) return;
      const cur = Number(this.actor.system.crew?.morale) || 0;
      await this._adjustCrew({ cm: caps.cmMax - cur });
      await say("Увольнение на берег",
        `<div class="roll-threshold">${x.label} — <b>${x.weeks} нед.</b> ${x.note}</div>
         <div class="roll-outcome"><span class="roll-success">CM восстановлена до предела: <b>${caps.cmMax}</b>.</span></div>`);

    } else if (way === "recruit") {
      const opt = html.find("#cr-place option:selected");
      const av  = parseInt(opt.attr("data-avail")) || 0;
      const inf = parseInt(html.find("#cr-recruit").val()) || 0;
      const tv  = inf + av;
      const r   = await new Roll("1d100").evaluate();
      const ok  = evalTest(r.total, tv).success;
      if (ok) {
        const cur = Number(this.actor.system.crew?.population) || 0;
        await this._adjustCrew({ cp: caps.cpMax - cur });
      }
      await say("Вербовка экипажа",
        `<div class="roll-threshold">${esc(opt.text())} · Inf ${inf} → порог <b>${tv}</b></div>
         <div class="roll-dice">Бросок: <b>${r.total}</b></div>
         <div class="roll-outcome">${ok
            ? `<span class="roll-success">Экипаж набран полностью — CP ${caps.cpMax}.</span>`
            : `<span class="roll-failure">Провал — искать команду придётся в другом месте.</span>`}</div>`, [r]);

    } else if (way === "convicts") {
      const r = await new Roll("1d10+10").evaluate();
      const cur = Number(this.actor.system.crew?.population) || 0;
      await this._adjustCrew({ cp: caps.cpMax - cur, cm: -r.total });
      await say("Каторжники на борту",
        `<div class="roll-outcome"><span class="roll-success">CP восстановлена до <b>${caps.cpMax}</b> бесплатно.</span></div>
         <div class="roll-dice">Мораль падает на <b>${r.total}</b> (1d10+10)</div>
         <div class="roll-threshold">Не восстановится, пока корабль стоит у этой планеты.</div>`, [r]);
    }
  },

  /**
   * Подавление бунта: встречный тест Command / Charm / Intimidation.
   * Победа персонажей стоит показателей, победа бунтовщиков на 4+ СУ означает,
   * что бунт удался и власть над кораблём потеряна.
   */
  _showMutinyQuell() {
    const ways = MUTINY_APPROACHES.map(a => `
      <label class="mq-way">
        <input type="radio" name="mq-way" value="${a.key}" ${a.key === "command" ? "checked" : ""}/>
        <span class="mq-way-h">${a.label}</span>
        <span class="mq-way-cost">цена успеха: ${a.cost}</span>
        <span class="mq-way-note">${a.note}</span>
      </label>`).join("");

    const cr = crewRatingSkill(this.actor.system.crew?.rating) + (Number(this.actor.system.derived?.combat?.crBonus) || 0);
    const cap = resolveOfficerStat(this.actor, /капитан|старпом|комиссар/i, "fel", { fallback: cr, preferRe: /капитан/i });
    new Dialog({
      title: "Подавление бунта",
      content: `<div class="wh-mutiny-quell">
        <div class="mq-row">Навык персонажа: <input id="mq-skill" type="number" value="${cap.value}"/>
          · Навык бунтовщиков: <input id="mq-rebels" type="number" value="${cr}"/></div>
        ${ways}
        <div class="mq-note">Побеждают бунтовщики — можно пробовать снова. Но если они выиграют
          встречный тест на <b>${MUTINY_WIN_DOS}+ степеней успеха</b>, бунт удался: власть над
          кораблём потеряна.</div>
      </div>`,
      buttons: {
        roll:   { label: "Встречный тест", callback: html => this._rollMutinyQuell(html) },
        cancel: { label: "Отмена" }
      },
      default: "roll"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog"], width: 540, resizable: true }).render(true);
  },

  async _rollMutinyQuell(html) {
    const key = html.find("input[name=mq-way]:checked").val() || "command";
    const a   = MUTINY_APPROACHES.find(x => x.key === key);
    if (!a) return;
    const tv  = parseInt(html.find("#mq-skill").val()) || 0;
    const rv  = parseInt(html.find("#mq-rebels").val()) || 0;

    const rp = await new Roll("1d100").evaluate();
    const rr = await new Roll("1d100").evaluate();
    const rolls = [rp, rr];
    const dp = this._dos(rp.total, tv), dr = this._dos(rr.total, rv);
    const win = dp > dr;
    const crushed = !win && (dr - dp) >= MUTINY_WIN_DOS;

    let outcome, applied;
    if (win) {
      let cm = 0, cp = 0;
      if (a.cmLoss) { const rCm = await new Roll(a.cmLoss).evaluate(); rolls.push(rCm); cm = rCm.total; }
      if (a.cpLoss) { const rCp = await new Roll(a.cpLoss).evaluate(); rolls.push(rCp); cp = rCp.total; }
      await this._adjustCrew({ cm: -cm, cp: -cp });
      outcome = `<span class="roll-success">Бунт подавлен.</span>`;
      applied = `Потери: ${cp ? `CP −<b>${cp}</b>, ` : ""}CM −<b>${cm}</b>.`;
    } else if (crushed) {
      outcome = `<span class="roll-failure">БУНТ УДАЛСЯ — перевес ${dr - dp} СУ.</span>`;
      applied = `Власть над кораблём потеряна. Персонажам стоит бежать, пока бывшие подчинённые их не убили.`;
    } else {
      outcome = `<span class="roll-failure">Бунтовщики взяли верх в этом столкновении.</span>`;
      applied = `Можно предпринять ещё один встречный тест.`;
    }

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">Подавление бунта — ${a.skill}</div>
        <div class="roll-threshold">${a.label}</div>
        <div class="roll-dice">Персонаж: ${rp.total} против ${tv} — СУ <b>${dp}</b></div>
        <div class="roll-dice">Бунтовщики: ${rr.total} против ${rv} — СУ <b>${dr}</b></div>
        <div class="roll-outcome">${outcome}</div>
        <div class="roll-threshold">${applied}</div></div>`,
      rolls, sound: CONFIG.sounds.dice
    }, chatMode()));
  }
};

/** Просмотровые слушатели трюма (доступны и наблюдателям): сворачивание групп, открытие предметов, drag-out. */
export function bindCargoPublicListeners(sheet, html) {
  const itemOf = (ev) => sheet.actor.items.get(ev.currentTarget.closest("[data-item-id]")?.dataset.itemId);

  html.find(".cargo-group-head").click(ev => {
    const key = ev.currentTarget.dataset.groupKey;
    if (!key) return;
    sheet._cargoCollapse ??= {};
    sheet._cargoCollapse[key] = !sheet._cargoCollapse[key];
    sheet.render(false);
  });

  html.find(".ship-stash-open").click(ev => itemOf(ev)?.sheet.render(true));

  // Перетаскивание грузов и предметов бортового склада с листа корабля на другой лист.
  html.find(".cargo-row[data-item-id], .stash-row[data-item-id], .torpedo-row[data-item-id], .ship-craft-row[data-item-id]").each((_, el) => {
    const item = sheet.actor.items.get(el.dataset.itemId);
    if (!item) return;
    el.setAttribute("draggable", "true");
    el.addEventListener("dragstart", ev => {
      ev.stopPropagation();
      const payload = typeof item.toDragData === "function"
        ? item.toDragData()
        : { type: "Item", uuid: item.uuid };
      ev.dataTransfer?.setData("text/plain", JSON.stringify(payload));
      if (ev.dataTransfer) ev.dataTransfer.effectAllowed = "copy";
    });
  });
}

/** Слушатели трюма/грузов, бортового склада, запасов, искажений осквернения и экипажа/бунта. */
export function bindCrewCargoDefileListeners(sheet, html) {
  // Взять груз на борт: готовые партии Rogue Trader или пустой тип.
  html.find(".ship-create-cargo").click(() => sheet._showCargoPicker());
  // Открыть Биржу и Обмен прямо с этим кораблём.
  html.find(".ship-open-trade").click(() => openTradeExchange({ shipId: sheet.actor.id }));
  // Корабельная Казна (изменение баланса и выдача персонажу).
  html.find(".ship-wallet-edit").click(ev => {
    ev.preventDefault();
    const key = ev.currentTarget?.dataset?.walletKey || "";
    import("../../apps/trade/wallet-ui.mjs").then(m => m.openWalletAdjustDialog(sheet.actor, { preselectKey: key }));
  });
  html.find(".ship-wallet-transfer").click(ev => {
    ev.preventDefault();
    import("../../apps/trade/wallet-ui.mjs").then(m => m.openWalletTransferDialog(sheet.actor));
  });
  // Сгенерировать случайные торговые партии / трофеи.
  html.find(".ship-roll-cargo").click(() => sheet._showCargoContractDialog());

  // Библиотека корабельного снаряжения (грузы: боеголовки, системы наведения, прочее).
  html.find(".ship-library-cargo").click(async () => {
    await openLibraryBrowser(sheet.actor, {
      title: "Библиотека — Снаряжение и грузы корабля",
      packs: ["warhammer-dbc.ship-components"],
      filter: doc => doc.type === "cargo",
      groupBy: doc => doc.folder?.name || "Снаряжение корабля",
      custom: { label: "Создать свой груз", data: { name: "Новый груз", type: "cargo", img: CARGO_ICONS.crate, system: { cargoType: "equipment", lc: 1, quantity: 1, quality: "common" } } },
      empty: "В библиотеке нет записей корабельного снаряжения."
    });
  });

  // Создать личный предмет прямо в бортовом складе.
  html.find(".ship-create-stash").click(() => sheet._showCreateStashDialog());

  // Броски по грузам (порча, воровство, повреждение) и пассажирам.
  html.find(".cargo-roll").click(ev => sheet._rollCargoEvent(ev.currentTarget.dataset.kind));

  // ── Трюм: работа с партиями прямо в списке ──────────────────────────
  const cargoOf = (ev) => sheet.actor.items.get(ev.currentTarget.closest("[data-item-id]")?.dataset.itemId);

  // Количество груза: −/+ и прямой ввод (минимум 1; для удаления — кнопка ×).
  html.find(".cargo-qty-step").click(async ev => {
    ev.stopPropagation();
    const it = cargoOf(ev);
    if (!it) return;
    const d = Number(ev.currentTarget.dataset.step) || 0;
    const q = Math.max(1, (Number(it.system.quantity) || 0) + d);
    await it.update({ "system.quantity": q });
  });
  html.find(".cargo-qty-input").change(async ev => {
    ev.stopPropagation();
    const it = cargoOf(ev);
    if (it) await it.update({ "system.quantity": Math.max(1, Number(ev.currentTarget.value) || 1) });
  });

  // Пометка «для обслуживания корабля» — такой груз не занимает трюм.
  html.find(".cargo-supply-toggle").click(async ev => {
    ev.stopPropagation();
    const it = cargoOf(ev);
    if (it) await it.update({ "system.shipSupply": !it.system.shipSupply });
  });

  // Сбросить партию за борт / выгрузить.
  html.find(".cargo-jettison").click(async ev => {
    ev.stopPropagation();
    const it = cargoOf(ev);
    if (!it) return;
    const ok = await Dialog.confirm({
      title: "Выгрузить партию",
      content: `<p>Убрать «<b>${esc(it.name)}</b>» из трюма?</p>`
    });
    if (ok) await it.delete();
  });

  // ── Бортовой склад (личные предметы / снаряжение на борту) ──────────
  html.find(".stash-qty-step").click(async ev => {
    ev.stopPropagation();
    const it = cargoOf(ev);
    if (!it) return;
    const d = Number(ev.currentTarget.dataset.step) || 0;
    const q = Math.max(1, (Number(it.system.quantity) || 1) + d);
    await it.update({ "system.quantity": q });
  });
  html.find(".stash-qty-input").change(async ev => {
    ev.stopPropagation();
    const it = cargoOf(ev);
    if (it) await it.update({ "system.quantity": Math.max(1, Number(ev.currentTarget.value) || 1) });
  });
  html.find(".stash-transfer").click(ev => {
    ev.stopPropagation();
    const it = cargoOf(ev);
    if (it) sheet._transferStashItem(it);
  });
  html.find(".stash-delete").click(async ev => {
    ev.stopPropagation();
    const it = cargoOf(ev);
    if (!it) return;
    const ok = await Dialog.confirm({
      title: "Убрать предмет со склада",
      content: `<p>Удалить «<b>${esc(it.name)}</b>» (${esc(STASH_TYPE_LABELS[it.type] || it.type)}) с бортового склада?</p>`
    });
    if (ok) await it.delete();
  });

  html.find(".ship-void-console").click(async () => {
    const { openVoidConsole } = await import("./void-console.mjs");
    openVoidConsole(sheet);
  });
  // Запасы путешествия: месяц прошёл / пополнение до максимума.
  html.find(".ship-supplies-step").click(async ev => {
    const d   = Number(ev.currentTarget.dataset.step) || 0;
    if (d < 0) {
      const { applyVoyage } = await import("../../helpers/void-stores.mjs");
      const plan = await applyVoyage(sheet.actor, { months: -d });
      if (plan.hungry) ui.notifications.warn(`Голод: ${plan.hungry} дн. Потери CP и CM учтены.`);
      return;
    }
    const max = sheet.actor.system.derived?.supplies?.max ?? 6;
    const now = sheet.actor.system.derived?.supplies?.value ?? (Number(sheet.actor.system.supplies?.value) || 0);
    await sheet.actor.update({ "system.supplies.value": Math.max(0, Math.min(max, now + d)) });
  });
  html.find(".ship-supplies-full").click(async () => {
    const max = sheet.actor.system.derived?.supplies?.max ?? 6;
    await sheet.actor.update({ "system.supplies.value": max });
  });

  // Запрещаем всплытие change у несвязанного селекта порога искажения (submitOnChange).
  html.find(".ship-distort-threshold").on("change", ev => ev.stopPropagation());

  // Бросок Искажения осквернения и удаление записи из журнала.
  if (Number(sheet.actor.system.defilement) >= DAEMON_DISTORTION.dp && !sheet.actor.system.distortions?.some(e => e.daemon)) {
    const selector = html.find(".ship-distort-threshold")[0];
    if (selector && !selector.querySelector('option[value="daemon"]')) {
      selector.add(new Option("Демонический корабль · 100 DP", "daemon", false, true));
    }
  }
  html.find(".ship-roll-distortion").click(() => sheet._rollDefileDistortion(html));
  html.find(".ship-distort-del").click(async ev => {
    const id  = ev.currentTarget.dataset.id;
    const arr = (sheet.actor.system.distortions || []).filter(d => d.id !== id);
    await sheet.actor.update({ "system.distortions": arr });
  });

  // Экипаж: бунт и восстановление CP/CM.
  html.find(".ship-mutiny-roll").click(() => sheet._rollMutiny());
  html.find(".ship-mutiny-quell").click(() => sheet._showMutinyQuell());
  html.find(".ship-crew-recover").click(ev => sheet._showCrewRecovery(ev.currentTarget.dataset.kind));
}
