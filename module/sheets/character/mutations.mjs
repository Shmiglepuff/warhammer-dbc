// module/sheets/character/mutations.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { rollNavigatorMutation, useNavigatorMutationTable } from "./navigator-mutations.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { Dialog, centerPicker, pickerPos } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";
import { applyChatMode, chatMode } from "../../helpers/utils.mjs";

// Таблицы мутаций/даров (~300 КБ) грузятся лениво — только на бросок или пикер.
const lazyMutations = () => import("../../constants/mutations.mjs");

export class MutationMixin {
  /**
   * Бросок 1d100 по таблице Общих Мутаций (стр. 440). Если мутация НЕ вызвана
   * Порчей от Провала, результат можно сдвинуть на ±Inf.b — спрашиваем сдвиг.
   * Неделимые бросают дважды и выбирают результат.
   */
  async _rollMutation() {
    const navigatorTable = await useNavigatorMutationTable(this.actor);
    if (navigatorTable == null) return;
    if (navigatorTable) return rollNavigatorMutation(this);
    const { mutationByRoll } = await lazyMutations();
    const infB = this.actor.system.characteristics?.inf?.bonus ?? 0;
    const undivided = (this.actor.system.patronGod || "") === "undivided";
    const roll1 = await new Roll("1d100").evaluate();
    const roll2 = undivided ? await new Roll("1d100").evaluate() : null;
    const pick = (v) => `<b>${v}</b> → ${mutationByRoll(v)}`;

    const content = `
      <div class="wh-attack-form" style="padding:6px;">
        <p style="font-size:.86em;">Бросок по таблице Общих Мутаций (стр. 440).</p>
        <div class="atk-dlg-row"><label>Бросок:</label><span>${pick(roll1.total)}</span></div>
        ${roll2 ? `<div class="atk-dlg-row"><label>Второй (Неделимый):</label><span>${pick(roll2.total)}</span></div>
        <div class="atk-dlg-row"><label>Использовать:</label>
          <select id="mut-which"><option value="1">Первый (${roll1.total})</option><option value="2">Второй (${roll2.total})</option></select></div>` : ""}
        <div class="atk-dlg-row">
          <label>Сдвиг (±Inf.b ${infB}):</label>
          <input type="number" id="mut-shift" value="0" min="-${infB}" max="${infB}"
                 data-tooltip="Только если мутация НЕ от Порчи за Провал"/>
        </div>
        <div class="atk-dlg-row"><label>Итог:</label><b id="mut-result">${mutationByRoll(roll1.total)}</b></div>
      </div>`;

    new Dialog({
      title: "🧬 Мутация",
      content,
      buttons: {
        ok: { label: "Получить мутацию", callback: async (html) => {
          const base = (roll2 && html.find("#mut-which").val() === "2") ? roll2.total : roll1.total;
          const shift = Math.max(-infB, Math.min(infB, parseInt(html.find("#mut-shift").val()) || 0));
          const val  = base + shift;
          const name = mutationByRoll(val);
          // Берём готовое описание из компендиума, если оно уже заведено.
          let data = { name, type: "mutation", system: { roll: String(val), source: "Общие мутации (стр. 440)" } };
          try {
            const pack = game.packs.get("warhammer-dbc.mutations");
            const doc  = pack ? (await packDocs(pack.collection)).find(d => d.name === name) : null;
            if (doc) { data = doc.toObject(); delete data._id; delete data.folder; delete data.sort; }
          } catch(e) { /* компендиума нет — создадим заготовку */ }
          const [item] = await this.actor.createEmbeddedDocuments("Item", [data]);
          ChatMessage.create(applyChatMode({
            speaker: ChatMessage.getSpeaker({ actor: this.actor }),
            content: `<div class="wh-roll-result"><div class="roll-header">Мутация</div>
              <div class="roll-statline"><span class="roll-stat"><label>Бросок</label><b>${base}</b></span>
              ${shift ? `<span class="roll-stat"><label>Сдвиг</label><b>${shift > 0 ? "+" : ""}${shift}</b></span>` : ""}
              <span class="roll-stat"><label>Итог</label><b>${val}</b></span></div>
              <div class="roll-outcome"><b>${esc(name)}</b></div></div>`,
            rolls: [roll1, ...(roll2 ? [roll2] : [])]
          }, chatMode()));
          item?.sheet?.render(true);
        }},
        cancel: { label: "Отмена" }
      },
      default: "ok",
      render: html => {
        const upd = () => {
          const base = (roll2 && html.find("#mut-which").val() === "2") ? roll2.total : roll1.total;
          const shift = Math.max(-infB, Math.min(infB, parseInt(html.find("#mut-shift").val()) || 0));
          html.find("#mut-result").text(mutationByRoll(base + shift));
        };
        html.find("#mut-shift, #mut-which").on("input change", upd);
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 420 }).render(true);
  }

  /**
   * Пикер мутаций (стр. 440-452) и Даров Богов (стр. 453-460): список прямо из
   * таблиц книги, поэтому работает и до того, как соберётся компендиум.
   * kind: "common" — общие мутации, "gift" — Дары по Богам.
   */
  async _openMutationPicker(kind = "common") {
    const { mutationCatalog, mutationItemData } = await lazyMutations();
    const cat = mutationCatalog();
    const row = (x) => `
      <div class="pick-row" data-name="${esc(x.name.toLowerCase())}">
        <div class="pick-head">
          <button type="button" class="pick-exp" data-tooltip="Показать описание">▸</button>
          <span class="pick-name" data-tooltip="Раскрыть">${esc(x.name)}</span>
          <span class="pick-req">d100 ${esc(x.range)}</span>
          <button type="button" class="pick-add" data-name="${esc(x.name)}" data-god="${esc(x.god)}"
                  data-tooltip="Добавить на лист">＋</button>
        </div>
        <div class="pick-desc" style="display:none;">${esc(x.text) || "<em>Описание ещё не перенесено из книги</em>"}</div>
      </div>`;
    const groups = kind === "gift"
      ? cat.gifts.map(g => ({ label: `Дары — ${g.label}`, items: g.items }))
      : [{ label: "Общие мутации (стр. 440)", items: cat.common }];

    const body = groups.map(g => `
      <div class="pick-group">
        <div class="pick-group-head">${esc(g.label)} <span class="pick-count">${g.items.length}</span></div>
        <div class="pick-group-body">${g.items.map(row).join("")}</div>
      </div>`).join("");

    new Dialog({
      title: kind === "gift" ? "Добавить Дар Бога" : "Добавить мутацию",
      content: `<div class="wh-item-picker">
        <div class="pick-top"><input type="text" class="pick-search" placeholder="Поиск…"/></div>
        <div class="pick-list">${body}</div>
      </div>`,
      buttons: { close: { label: "Закрыть" } },
      default: "close",
      render: html => {
        centerPicker(html);
        html.find(".pick-add").on("click", async ev => {
          ev.preventDefault(); ev.stopPropagation();
          const row = ev.currentTarget.closest(".pick-row");
          const { name, god } = ev.currentTarget.dataset;
          const data = foundry.utils.deepClone(mutationItemData(name, god));
          delete data.folder; delete data.folderParent;
          await this.actor.createEmbeddedDocuments("Item", [data]);
          ui.notifications.info(`Добавлено: ${name}`);
          row?.classList.add("just-added");
        });
        const toggle = (r) => {
          const d = r.querySelector(".pick-desc"), e = r.querySelector(".pick-exp");
          const open = d.style.display !== "none";
          d.style.display = open ? "none" : "block";
          e.textContent = open ? "▸" : "▾";
        };
        html.find(".pick-exp").on("click", ev => { ev.preventDefault(); toggle(ev.currentTarget.closest(".pick-row")); });
        html.find(".pick-name").on("click", ev => toggle(ev.currentTarget.closest(".pick-row")));
        html.find(".pick-search").on("input", ev => {
          const q = ev.currentTarget.value.toLowerCase().trim();
          // ВАЖНО: тело в фигурных скобках. classList.toggle возвращает булево, а
          // jQuery .each() прерывает обход, если колбэк вернул false — из-за этого
          // фильтр обрывался на первой же СОВПАВШЕЙ строке и остаток списка не
          // фильтровался вовсе.
          html.find(".pick-row").each((_, r) => {
            r.classList.toggle("pick-hidden", !!q && !(r.dataset.name || "").includes(q));
          });
          html.find(".pick-group").each((_, g) => {
            g.style.display = g.querySelectorAll(".pick-row:not(.pick-hidden)").length ? "" : "none";
          });
        });
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-item-picker-dialog"], ...pickerPos(560, 640) }).render(true);
  }

  /** Бросок 1d100 по таблице Даров своего Бога (стр. 453-460). */
  async _rollGodGift() {
    const { GOD_GIFTS, giftByRoll, mutationItemData } = await lazyMutations();
    const rawCur = this.actor.system.patronGod || "";
    const cur = GOD_GIFTS[rawCur] ? rawCur : Object.keys(GOD_GIFTS)[0];
    const opts = Object.entries(GOD_GIFTS)
      .map(([k, g]) => `<option value="${k}" ${k === cur ? "selected" : ""}>${g.label}</option>`).join("");
    const roll = await new Roll("1d100").evaluate();
    const godOf = (k) => giftByRoll(k, roll.total)?.name || "—";

    new Dialog({
      title: "🎁 Дар Бога",
      content: `
        <div class="wh-attack-form" style="padding:6px;">
          <div class="atk-dlg-row"><label>Бог-покровитель:</label>
            <select id="gift-god" class="pm-input">${opts}</select></div>
          <div class="atk-dlg-row"><label>Бросок d100:</label><b>${roll.total}</b></div>
          <div class="atk-dlg-row"><label>Дар:</label><b id="gift-name">${esc(godOf(cur))}</b></div>
        </div>`,
      buttons: {
        ok: { label: "Получить Дар", callback: async (html) => {
          const god = String(html.find("#gift-god").val() || "");
          const gift = giftByRoll(god, roll.total);
          if (!gift) return;
          const data = foundry.utils.deepClone(mutationItemData(gift.name, god));
          delete data.folder; delete data.folderParent;
          const [item] = await this.actor.createEmbeddedDocuments("Item", [data]);
          ChatMessage.create(applyChatMode({
            speaker: ChatMessage.getSpeaker({ actor: this.actor }),
            content: `<div class="wh-roll-result"><div class="roll-header">Дар ${esc(GOD_GIFTS[god].label)}</div>
              <div class="roll-statline"><span class="roll-stat"><label>Бросок</label><b>${roll.total}</b></span></div>
              <div class="roll-outcome"><b>${esc(gift.name)}</b></div></div>`,
            rolls: [roll]
          }, chatMode()));
          item?.sheet?.render(true);
        }},
        cancel: { label: "Отмена" }
      },
      default: "ok",
      render: html => {
        html.find("#gift-god").on("change", ev =>
          html.find("#gift-name").text(godOf(String(ev.currentTarget.value))));
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 420 }).render(true);
  }
}
