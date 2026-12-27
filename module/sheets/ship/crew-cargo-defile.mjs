// module/sheets/ship/crew-cargo-defile.mjs — трюм и грузы, бортовой склад, запасы, осквернение/искажения, восстановление экипажа и бунт.
import {
  moralePerInfluence, SHORE_LEAVE, CREW_RECRUIT, MUTINY_APPROACHES, MUTINY_WIN_DOS,
  crewRatingSkill, shipMoraleMaximum
} from "../../constants/ship.mjs";
import { CARGO_ICONS } from "../../constants/ship-cargo-icons.mjs";
import { SHIP_DEFILEMENT_THRESHOLDS, DAEMON_DISTORTION, resolveShipDistortions, distortionJournalText, submutationPatron } from "../../constants/ship-corruption.mjs";
const openLibraryBrowser = (...args) => import("../../apps/library-browser.mjs").then(m => m.openLibraryBrowser(...args));
const openTradeExchange  = (...args) => import("../../apps/trade-exchange.mjs").then(m => m.openTradeExchange(...args));
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { ICO, STASH_TYPE_LABELS } from "./constants.mjs";
import { resolveOfficerStat } from "./officers-drop.mjs";
import { ShipCargoStashMixin } from "./crew-cargo-defile-cargo.mjs";

export const ShipCrewCargoDefileMixin = {
  ...ShipCargoStashMixin,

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
  html.find(".cargo-row[data-item-id], .stored-comp-row[data-item-id], .stash-row[data-item-id], .torpedo-row[data-item-id], .ship-craft-row[data-item-id]").each((_, el) => {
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
