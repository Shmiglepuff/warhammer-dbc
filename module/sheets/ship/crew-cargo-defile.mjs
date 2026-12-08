// module/sheets/ship/crew-cargo-defile.mjs — трюм и грузы, запасы, осквернение/искажения, восстановление экипажа и бунт.
import {
  getCargoType, CARGO_TYPES, CARGO_DAMAGE, CARGO_HOLD_BONUS,
  moralePerInfluence, SHORE_LEAVE, CREW_RECRUIT, MUTINY_APPROACHES, MUTINY_WIN_DOS
} from "../../constants/ship.mjs";
import { SHIP_DEFILEMENT_THRESHOLDS, findDistortion, findSubmutation } from "../../constants/ship-corruption.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { ICO } from "./constants.mjs";

export const ShipCrewCargoDefileMixin = {
  // Бросок Искажения осквернения (1d100 + модификатор порога с реверсом знака).
  async _rollDefileDistortion(html) {
    const lvl = html.find(".ship-distort-threshold").val();
    const thr = SHIP_DEFILEMENT_THRESHOLDS.find(t => String(t.level) === String(lvl))
                || SHIP_DEFILEMENT_THRESHOLDS[2];
    const applied = -thr.mod;                       // реверс знака модификатора порога
    const roll  = await (new Roll("1d100")).evaluate();
    const raw   = roll.total;
    const total = Math.max(1, Math.min(100, raw + applied));
    const dist  = findDistortion(total);
    const sgn   = (n) => `${n >= 0 ? "+" : ""}${n}`;
    const allRolls = [roll];

    const range = dist ? (dist.min === dist.max ? `${dist.min === 100 ? "00" : dist.min}` : `${dist.min}–${dist.max}`) : "";
    const distName = dist ? dist.name : "—";
    let descBlock = "";
    let submutText = "";
    if (dist) {
      descBlock = dist.desc
        ? `<div class="roll-distort-desc">${esc(dist.desc)}</div>`
        : `<div class="roll-distort-desc"><i>(описание не занесено — см. справочник)</i></div>`;
      if (dist.submut) {
        const sub = await (new Roll("1d10")).evaluate();
        allRolls.push(sub);
        const sm = findSubmutation(dist.submut, sub.total);
        submutText = sm ? `${sm.name}` : "";
        descBlock += `<div class="roll-threshold" style="margin-top:5px;">${esc(dist.submut.label)}: <b>${sub.total}</b>${sm ? ` — <b>${esc(sm.name)}</b>` : ""}</div>`;
        if (sm) descBlock += `<div class="roll-distort-desc">${esc(sm.desc)}</div>`;
      }
    }

    // Чат — в стиле броска листа персонажа (wh-roll-result).
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">Осквернение корабля — Искажение</div>
          <div class="roll-threshold">Порог: <b>${esc(thr.name)}</b> (${thr.dp} DP, мод ${sgn(thr.mod)} → реверс ${sgn(applied)})</div>
          <div class="roll-dice">1d100: <b>${raw}</b>${applied ? ` ${sgn(applied)} → <b>${total}</b>` : ""}</div>
          <div class="roll-outcome"><span class="roll-success">Искажение${range ? ` (${range})` : ""}: ${esc(distName)}</span></div>
          ${descBlock}
        </div>`,
      rolls: allRolls,
      sound: CONFIG.sounds.dice
    }, rollMode));

    // Записываем искажение в журнал осквернения на листе корабля.
    const entry = {
      id: foundry.utils.randomID(), name: distName, range,
      threshold: thr.name, roll: raw, total,
      submut: submutText,
      desc: dist?.desc || "",
      ts: Date.now()
    };
    const arr = foundry.utils.deepClone(this.actor.system.distortions || []);
    arr.push(entry);
    await this.actor.update({ "system.distortions": arr });
  },

  _rollMutiny() {
    new Dialog({
      title: "Тест бунта (Command)",
      content: `<div style="padding:6px;"><div class="atk-dlg-row"><label>Command капитана:</label><input id="mut-cmd" type="number" value="40"/></div>
        <div class="atk-range-info" style="font-size:0.84em;">Тест Command +0 при падении CM до 70/40/10. Провал → часть экипажа бунтует.</div></div>`,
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
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"] }).render(true);
  },

  /**
   * Выбор типа груза. Партия называется по типу и сразу получает базовую
   * редкость из таблицы — вручную ничего вписывать не нужно.
   */
  _showCargoPicker() {
    const groups = {};
    for (const c of CARGO_TYPES) (groups[c.group] ??= []).push(c);
    const cards = Object.entries(groups).map(([g, list]) => `
      <div class="cp-group"><div class="cp-group-name">${esc(g)}</div>
        <div class="cp-list">${list.map(c => `
          <button type="button" class="cp-item" data-key="${esc(c.key)}" data-tooltip="${esc(c.examples)}">
            <span class="cp-item-name">${esc(c.label)}</span>
            <span class="cp-item-ex">${esc(c.examples)}</span>
            <span class="cp-item-r">R ${esc(String(c.rarity))}</span>
          </button>`).join("")}</div>
      </div>`).join("");

    const dlg = new Dialog({
      title: "Взять груз на борт",
      content: `<div class="wh-cargo-picker">
        <div class="cp-hint">Выберите тип груза. Партия получит имя типа и его базовую редкость —
        переименовать и уточнить («Вооружение (Стаб-дробовики)») можно на её листе.</div>
        ${cards}
      </div>`,
      buttons: { close: { label: "Закрыть" } },
      default: "close",
      render: html => {
        html.find(".cp-item").click(async ev => {
          const key = ev.currentTarget.dataset.key;
          const t   = getCargoType(key);
          if (!t) return;
          const [it] = await this.actor.createEmbeddedDocuments("Item", [{
            name: t.label, type: "cargo",
            system: {
              cargoType: key, lc: 1, quantity: 1, quality: "common",
              // Базовая редкость — середина диапазона типа; «Различное» даёт 0.
              rarity: (t.rMin != null) ? Math.round((t.rMin + t.rMax) / 2) : 0,
              baseRarity: t.rarity, description: t.examples
            }
          }]);
          dlg.close();
          it?.sheet.render(true);
        });
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 640, height: 560 });
    dlg.render(true);
  },

  /**
   * Броски событий по грузам (раздел «Грузы»): порча, воровство, повреждение
   * от попаданий и гибель пассажиров. Каждый бросок печатает в чат, сколько LC
   * или PC потеряно — списывает их ГМ вручную, чтобы выбрать конкретную партию.
   */
  async _rollCargoEvent(kind) {
    const sys = this.actor.system;
    const d   = sys.derived || {};
    const hasHold = this.actor.items.some(i => i.type === "component" && i.system.kind === "hold");
    let title, flavor, roll, lost = 0;

    if (kind === "spoil") {
      // Испорченное: тест Trade (Voidfarer) (I). Каждый провал — −1 качество у 1 LC.
      title  = "Груз: сохранность в пути";
      roll   = await new Roll("1d100").evaluate();
      flavor = `Тест <b>Trade (Voidfarer) (I)</b> — насколько грамотно крепили и хранили груз.
        Введите порог навыка: каждая степень провала снижает Качество 1 LC, критический провал —
        уничтожает партию. Груз в специализированных узлах не портится${hasHold ? " (на борту такие есть)" : ""}.`;
    } else if (kind === "theft") {
      title  = "Груз: воровство экипажа";
      roll   = await new Roll("1d100").evaluate();
      flavor = `Тест <b>CM, Inf или Command (F)</b>${hasHold ? ` с бонусом <b>+${CARGO_HOLD_BONUS}</b> за грузовые узлы` : ""}.
        Каждая степень провала — часть груза украдена. Полностью «уничтожить» партию воровство
        обычно не может, но последствия будут: недовольство заказчика, штраф к обмену или потеря Inf.`;
    } else if (kind === "damage") {
      // Повреждение узла или падение INT: 1d100, 51-100 губит груз.
      const th = CARGO_DAMAGE.nodeHit.threshold;
      roll  = await new Roll("1d100").evaluate();
      lost  = roll.total >= th ? 1 : 0;
      title = "Груз: повреждение от боя";
      flavor = `Порог <b>${th}+</b> (повреждение узла без External или падение INT).
        ${lost ? "<b>Часть груза уничтожена</b> — 1 LC случайной партии за каждую степень провала."
               : "Груз уцелел."}
        Груз в специализированных узлах гибнет только при критическом повреждении самого узла.`;
    } else if (kind === "crit") {
      const th = CARGO_DAMAGE.critEffect.threshold;
      roll  = await new Roll("1d100").evaluate();
      lost  = roll.total >= th ? 1 : 0;
      title = "Груз: критический эффект";
      flavor = `Порог <b>${th}+</b>. Критические эффекты 3, 4 и 7 этот тест не вызывают.
        ${lost ? "<b>Часть груза уничтожена</b> — 1 LC за каждую степень провала." : "Груз уцелел."}`;
    } else if (kind === "passengers") {
      const th = CARGO_DAMAGE.passengers.threshold;
      roll  = await new Roll("1d100").evaluate();
      lost  = roll.total >= th ? 1 : 0;
      title = "Пассажиры: потери при падении CP";
      flavor = `Порог <b>${th}+</b> при каждом падении CP.
        ${lost ? "<b>Пассажиры гибнут</b> — по 1 PC за каждую степень провала."
               : "Пассажиры уцелели."} На борту: ${d.pc?.aboard ?? 0} PC.`;
    } else return;

    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      flavor: `<b>${title}</b><br>${flavor}`
    }, { rollMode: chatMode() });
  },

  /** Пределы CP и CM: восстановление не поднимает показатели выше нормы. */
  _crewCaps() {
    const d = this.actor.system.derived || {};
    return {
      cmMax: (Number(this.actor.system.crew?.moraleMax) || 100) + (Number(d.moraleMaxBonus) || 0),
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
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 560 });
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
      const cur = Number(this.actor.system.crew?.population) || 0;
      const r = await new Roll("1d10+10").evaluate();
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

    new Dialog({
      title: "Подавление бунта",
      content: `<div class="wh-mutiny-quell">
        <div class="mq-row">Навык персонажа: <input id="mq-skill" type="number" value="40"/>
          · Навык бунтовщиков: <input id="mq-rebels" type="number" value="30"/></div>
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
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 540 }).render(true);
  },

  async _rollMutinyQuell(html) {
    const key = html.find("input[name=mq-way]:checked").val() || "command";
    const a   = MUTINY_APPROACHES.find(x => x.key === key);
    if (!a) return;
    const tv  = parseInt(html.find("#mq-skill").val()) || 0;
    const rv  = parseInt(html.find("#mq-rebels").val()) || 0;

    const rp = await new Roll("1d100").evaluate();
    const rr = await new Roll("1d100").evaluate();
    const dp = this._dos(rp.total, tv), dr = this._dos(rr.total, rv);
    const win = dp > dr;
    const crushed = !win && (dr - dp) >= MUTINY_WIN_DOS;

    let outcome, applied;
    if (win) {
      const cm = a.cmLoss ? (await new Roll(a.cmLoss).evaluate()).total : 0;
      const cp = a.cpLoss ? (await new Roll(a.cpLoss).evaluate()).total : 0;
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
      rolls: [rp, rr], sound: CONFIG.sounds.dice
    }, chatMode()));
  }
};

/** Слушатели трюма/грузов, запасов, искажений осквернения и экипажа/бунта. */
export function bindCrewCargoDefileListeners(sheet, html) {
  // Взять груз на борт: сперва выбор типа.
  html.find(".ship-create-cargo").click(() => sheet._showCargoPicker());

  // Броски по грузам (порча, воровство, повреждение) и пассажирам.
  html.find(".cargo-roll").click(ev => sheet._rollCargoEvent(ev.currentTarget.dataset.kind));

  // ── Трюм: работа с партиями прямо в списке ──────────────────────────
  const cargoOf = (ev) => sheet.actor.items.get(ev.currentTarget.closest("[data-item-id]")?.dataset.itemId);

  // Сворачивание категории груза (состояние живёт до перерисовки листа).
  html.find(".cargo-group-head").click(ev => {
    const key = ev.currentTarget.dataset.groupKey;
    if (!key) return;
    sheet._cargoCollapse[key] = !sheet._cargoCollapse[key];
    sheet.render(false);
  });

  // Количество: −/+ и прямой ввод. Кнопка «−» не опускается ниже 1.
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
    if (it) await it.update({ "system.quantity": Math.max(0, Number(ev.currentTarget.value) || 0) });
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

  // Запасы путешествия: месяц прошёл / пополнение до максимума.
  html.find(".ship-supplies-step").click(async ev => {
    const d   = Number(ev.currentTarget.dataset.step) || 0;
    const max = sheet.actor.system.derived?.supplies?.max ?? 6;
    const now = Number(sheet.actor.system.supplies?.value) || 0;
    await sheet.actor.update({ "system.supplies.value": Math.max(0, Math.min(max, now + d)) });
  });
  html.find(".ship-supplies-full").click(async () => {
    const max = sheet.actor.system.derived?.supplies?.max ?? 6;
    await sheet.actor.update({ "system.supplies.value": max });
  });

  // Бросок Искажения осквернения и удаление записи из журнала.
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
