// module/sheets/character/sanity.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { isLobotomizedKataphron, servitorWillBonus } from "../../mechanicum/servitor-passives.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { isImperialLoyalist } from "../../constants/races.mjs";
import { DISORDER_LIBRARY, FEAR_RATINGS, SHOCK_TABLE, TRAUMA_TABLE, lookupTable, rollDisorderEntry } from "../../constants/fear-tables.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { getCommandModifiers } from "../../combat/command.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { Dialog, centerPicker, pickerPos } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";
import { hasHomeworld, CIVILIZED_COR_NOTE, applyCivilizedCorReduction } from "../../constants/homeworlds.mjs";
import { hasCrowSpirits } from "../../elite/xenos-passives.mjs";
import { applyScholaWillpowerHalving, SCHOLA_WP_NOTE } from "./rolls.mjs";

export { CIVILIZED_COR_NOTE, applyCivilizedCorReduction };
export const GARDEN_SHOCK_TRAUMA_NOTE = "Безмятежность Зелени (Мир-сад): действие/длительность результата Шока или Ментальной травмы уменьшается вдвое.";
export const HELLFORGE_FEAR_NOTE = "🔥 Дым сожжённых душ (Адская кузня): можно перебросить проваленную проверку Страха от демонического существа.";
export const CEMETERY_FEAR_NOTE = "🕯️ Абсолютная вера в прошлое (Мир-кладбище): 1/столкновение можно потратить Очко Бесчестия/Судьбы → тест Страха пройден с 1 Успехом (+1 Порча).";

/** Чистокровный Астартес («Груз Веков» / Weight of Ages): +20 к броску на Ментальную Травму, +1 Тяжести при получении Расстройства. */
export function hasWeightOfAges(actor) {
  if (!actor) return false;
  if (actor.system?.subrace === "pureSeeded") return true;
  const items = Array.isArray(actor.items) ? actor.items : [...(actor.items || [])];
  return items.some(i => i?.type === "trait" && /Weight of Ages|Груз Веков/i.test(String(i.name || "")));
}

/** Мир-сад («Безмятежность Зелени») и Мир Удовольствий («Нега разума»): +10 на Подавление Травм и Расстройств. */
export function homeworldSuppressionBonus(actor) {
  return (hasHomeworld(actor, "garden") || hasHomeworld(actor, "pleasure")) ? 10 : 0;
}

/** Мир-сад («Безмятежность Зелени»): уменьшение вдвое действия/длительности Шока или Ментальной травмы. */
export function homeworldShockTraumaNote(actor) {
  return hasHomeworld(actor, "garden") ? GARDEN_SHOCK_TRAUMA_NOTE : "";
}

/** Адская кузня и Мир-кладбище: памятки при провале проверки Страха. */
export function homeworldFearFailureNotes(actor) {
  const notes = [];
  if (hasHomeworld(actor, "hellforge")) notes.push(HELLFORGE_FEAR_NOTE);
  if (hasHomeworld(actor, "cemetery")) notes.push(CEMETERY_FEAR_NOTE);
  return notes;
}

/** Цивилизованный мир («Благословенное Невежество»): памятка снижения моральной/интеллектуальной Порчи на 1 (мин. 1). */
export function homeworldMentalCorNote(actor) {
  return hasHomeworld(actor, "civilized") ? CIVILIZED_COR_NOTE : "";
}

export class SanityMixin {
  /** Тест Страха → при провале таблица Шока (1d100 + 10×Провалы−1 − Infamy). */
  async _rollFear({source, onResult} = {}) {
    const wp = this.actor.system.characteristics.wp?.total ?? 0;
    // Infamy персонажа подставляется сам; NPC — «обычный» по умолчанию.
    const myInf   = this.actor.system.characteristics.inf?.total ?? 0;
    const myFear  = Number(this.actor.system.fearRating) || 0;
    const defType = this.actor.hasPlayerOwner ? "important" : "normal";
    // Liber Noctis: Ужас сцены, Охота и Приговоры Повелителей Ночи.
    const { nightFearMods } = await import("../../nightlords/boot.mjs");
    const nightMods = nightFearMods(this.actor);
    // Книга Трона, гл. VII: Безумие закаляет — +10 за каждые полные 20 (до +40).
    const { insanityFearBonus } = await import("../../loyalists/corruption.mjs");
    const insBonus = insanityFearBonus(this.actor);
    if (insBonus) nightMods.push({ label: `Безумие закаляет (Книга Трона)`, mod: insBonus, auto: true });
    // Книга Трона, гл. I: Мученичество союзника — +10 против Страха до конца боя.
    const { martyrBonus } = await import("../../loyalists/fate.mjs");
    if (martyrBonus(this.actor)) nightMods.push({ label: "Пример Мученика (Книга Трона)", mod: 10, auto: true });
    // Книга Трона, гл. II: Пуританин +10 против Страха, вызванного демонами.
    if (isImperialLoyalist(this.actor) && this.actor.system.loyalMindset === "puritan")
      nightMods.push({ label: "Страх от демона — Пуританин (Книга Трона)", mod: 10, auto: false });
    // Книга Трона: активные Молитвы, Чётки, Мир-Храм.
    const { loyalFearMods } = await import("../../loyalists/boot.mjs");
    nightMods.push(...loyalFearMods(this.actor));
    // Силовая броня Астартес (хоумрул): Кровь тех, кто был здесь раньше / Избранный Хаоса / Непобедимый / Порча Варпа / Дух героя.
    const { powerArmourFearMods, isPowerArmourFearless } = await import("../../combat/power-armour.mjs");
    const paFearless = isPowerArmourFearless(this.actor);
    nightMods.push(...powerArmourFearMods(this.actor));
    // Командование (стр. 51–52, 89–90): Присутствие #3 (W Командира/Лидера), Укрепление Морали, Блистательное Присутствие, В Самое Пекло, Железная Дисциплина / Храбрость.
    const cmdMorale = getCommandModifiers(this.actor, { kind: "morale" });
    const servoBonus = servitorWillBonus(this.actor);
    if (servoBonus) nightMods.push({ label: "Профильный Боец под командованием техножреца", mod: servoBonus, auto: true });
    if (cmdMorale.presence.willpower && cmdMorale.presence.commanderW > wp) {
      const deltaW = cmdMorale.presence.commanderW - wp;
      nightMods.push({ label: `Командное Присутствие #3: W ${cmdMorale.presence.commanderName} (${cmdMorale.presence.commanderW})`, mod: deltaW, auto: true });
    }
    if (cmdMorale.moraleBonus > 0) {
      nightMods.push({ label: `Командование: ${cmdMorale.moraleSources.join(", ") || "бонус Морали"}`, mod: cmdMorale.moraleBonus, auto: true });
    }
    const cmdHintHtml = (cmdMorale.moraleAutoPass || cmdMorale.moraleReroll)
      ? `<div class="atk-dlg-row" style="font-size:0.84em;color:var(--wh-ok, #5ee39a);">${cmdMorale.moraleAutoPass ? "⚔ В Самое Пекло: авто-успех теста Морали рядом с командиром." : ""}${cmdMorale.moraleReroll ? " ↻ Доступен переброс проваленного теста Морали (Железная Дисциплина / Храбрость / Песнь)." : ""}</div>`
      : "";
    const crowHintHtml = hasCrowSpirits(this.actor)
      ? `<div class="atk-dlg-row" style="font-size:0.84em;color:var(--wh-accent, #7fd8ff);">Враньи Духи («Не Оставляя Свидетелей»): игнорирует Daemonic Presence; Fear (2) против демонов рангом ниже Герольда.</div>`
      : "";
    const modGroupTitle = nightMods.every(m => /Книга Трона/.test(m.label))
      ? "Книга Трона"
      : nightMods.every(m => /^Силовая броня:/.test(m.label))
        ? "Силовая броня"
        : "Ночь / Трон / Броня";
    const nightHtml = nightMods.length ? `<div class="atk-dlg-row" style="flex-direction:column;align-items:stretch;gap:2px;"><b style="font-size:.85em;color:var(--wh-fail, #ff6b6b)">${modGroupTitle}</b>${nightMods.map(m =>
      `<label style="font-size:.85em;display:flex;gap:6px;align-items:center"><input type="checkbox" class="fear-nl" data-mod="${m.mod}" ${m.auto ? "checked" : ""}/>${esc(m.label)} <b>${m.mod > 0 ? "+" : ""}${m.mod}</b></label>`).join("")}</div>` : "";
    const ratingOpts = Object.entries(FEAR_RATINGS).map(([k, r]) =>
      `<option value="${k}">${r.label} — важный W${r.important >= 0 ? "+" : ""}${r.important}, Infamy ${r.infamy}+</option>`).join("");
    new Dialog({
      title: source ? "Страх (1) · " + esc(source) : "😱 Тест Страха",
      content: `
        <div class="wh-attack-form" style="padding:6px;">
          <div class="atk-dlg-row"><label>Рейтинг Страха:</label><select id="fear-rating" ${source ? "disabled" : ""}>${ratingOpts}</select></div>
          <div class="atk-dlg-row"><label>Тип персонажа:</label>
            <select id="fear-type"><option value="important" ${defType === "important" ? "selected" : ""}>Важный (игрок)</option><option value="normal" ${defType === "normal" ? "selected" : ""}>Обычный</option></select></div>
          <div class="atk-dlg-row"><label>Infamy:</label><input id="fear-infamy" type="number" value="${myInf}"/></div>
          ${myFear ? `<div class="atk-dlg-row" style="font-size:0.85em;">Собственный рейтинг Страха: <b>${myFear}</b> — источник с равным или меньшим рейтингом не пугает.</div>` : ""}
          <div class="atk-dlg-row"><label>Доп. модификатор:</label><input id="fear-mod" type="number" value="0"/></div>
          ${cmdHintHtml}
          ${crowHintHtml}
          ${nightHtml}
        </div>`,
      buttons: {
        roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Бросок!", callback: async html => {
          const r        = FEAR_RATINGS[html.find("#fear-rating").val()] || FEAR_RATINGS[1];
          const type     = html.find("#fear-type").val();
          const infamy   = parseInt(html.find("#fear-infamy").val()) || 0;
          let mod        = parseInt(html.find("#fear-mod").val()) || 0;
          html.find(".fear-nl:checked").each((_, cb) => { mod += parseInt(cb.dataset.mod) || 0; });
          const ratingMod = type === "important" ? r.important : r.normal;
          // Тест Страха — тест W: Усталость −10 (стр. 43); Схола Прогениум («Закалка») ополовинивает штрафы W.
          const rawFatigue = this._getFatiguePenalty("wp");
          const scholaBase = applyScholaWillpowerHalving(this.actor, "wp", ratingMod, rawFatigue);
          const scholaExtra = applyScholaWillpowerHalving(this.actor, "wp", mod, 0);
          const effRatingMod = scholaBase.modifier;
          const effExtraMod = scholaExtra.modifier;
          const fatigue = scholaBase.fatiguePenalty;
          const scholaApplied = scholaBase.applied || scholaExtra.applied;
          const totalMod = effRatingMod + effExtraMod + fatigue;
          const eff      = wp + totalMod;
          // Авто-успех (стр. 53): только ВАЖНЫЕ персонажи по Infamy; любой —
          // если собственный рейтинг Страха ≥ рейтинга источника.
          const ratingN  = Number(html.find("#fear-rating").val()) || 1;
          // From Beyond (стр. 108), Stuff of Nightmares, Дары Цегораха, Перерождённые, талант Fearless / активное Бешенство (Frenzy) / Дух героя (транс Fearless) — авто-успех против Страха.
          const fearImmune = isLobotomizedKataphron(this.actor) || this.actor.items.some(i =>
            (i.type === "trait" && /^(From Beyond|Stuff of Nightmares|Дары Цегораха|The Reborn)/i.test(i.name))
            || (i.type === "talent" && /^(Fearless|Бесстрашн)/i.test(i.name))
          ) || !!this.actor.system.conditions?.frenzied || paFearless;
          const autoPass = fearImmune || cmdMorale.moraleAutoPass || (type === "important" && infamy >= r.infamy) || myFear >= ratingN;
          const roll     = await new Roll("1d100").evaluate();
          const rv       = roll.total;
          const ft       = evalTest(rv, eff, testOpts(this.actor, "wp"));
          const success  = autoPass || ft.success;
          const dof      = success ? 0 : ft.deg;
          const allRolls = [roll];
          let shockHtml  = "";
          if (!success) {
            const sRoll = await new Roll("1d100").evaluate(); allRolls.push(sRoll);
            // Infamy вычитается из броска Шока только у Важных персонажей (стр. 53).
            const total = sRoll.total + 10 * (dof - 1) - (type === "important" ? infamy : 0);
            if (total <= 0) {
              shockHtml = `<div class="roll-outcome"><span class="roll-success">${rollIcon("shield","#4dffa6")}Шок предотвращён (Infamy)</span></div>`;
            } else {
              const row = lookupTable(SHOCK_TABLE, total);
              shockHtml = `<div class="roll-damage-section">
                <div class="roll-damage-label">Шок (${sRoll.total}${dof > 1 ? ` +${10 * (dof - 1)}` : ""}${(type === "important" && infamy) ? ` −${infamy}` : ""} = ${total}):</div>
                <div class="roll-threshold">${esc(row?.text ?? "—")}</div></div>`;
              const gardenNote = homeworldShockTraumaNote(this.actor);
              if (gardenNote) shockHtml += `<div class="roll-wprop-note">${esc(gardenNote)}</div>`;
            }
          }
          // 5+ степеней провала Страха → Ментальная Травма (в конце сцены)
          if (!success && dof >= 5) {
            shockHtml += `<div class="roll-threshold" style="margin-top:4px;color:#ff7a7a;font-weight:bold;">5+ степеней провала — в конце сцены пройдите тест Ментальной Травмы (кнопка «Травма»).</div>`;
          }
          if (!success) {
            for (const fn of homeworldFearFailureNotes(this.actor)) {
              shockHtml += `<div class="roll-wprop-note">${esc(fn)}</div>`;
            }
          }
          if (scholaApplied) shockHtml = `<div class="roll-threshold" style="font-size:0.85em;">${esc(SCHOLA_WP_NOTE)}</div>` + shockHtml;
          if (autoPass) shockHtml = `<div class="roll-threshold" style="font-size:0.85em;">Автоматический успех (${paFearless ? "Дух героя: Fearless" : fearImmune ? "Черта: иммунитет к Страху" : cmdMorale.moraleAutoPass ? "Командование (В Самое Пекло)" : myFear >= ratingN ? "собственный Страх" : "Infamy"}).</div>` + shockHtml;
          if (typeof onResult === "function") await onResult(success);
          await this._postFearMsg(source || "Тест Страха", `${r.label}`, wp, totalMod, rv, eff, success, dof, shockHtml, allRolls);
        }},
        cancel: { label: "Отмена" }
      },
      default: "roll"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-attack-dialog"], width: 380 }).render(true);
  }

  /** Тест Ментальной Травмы (W+0) → при провале таблица Травмы. */
  async _rollTrauma() {
    const wp     = this.actor.system.characteristics.wp?.total ?? 0;
    const rawFat = this._getFatiguePenalty("wp");
    const schola = applyScholaWillpowerHalving(this.actor, "wp", 0, rawFat);
    const fat    = schola.fatiguePenalty;
    const supBon = homeworldSuppressionBonus(this.actor);
    const modSum = fat + supBon;
    const eff    = wp + modSum;
    const roll = await new Roll("1d100").evaluate();
    const rv   = roll.total;
    const _t   = evalTest(rv, eff, testOpts(this.actor, "wp"));
    const success = _t.success;
    const dof  = success ? 0 : _t.deg;
    const allRolls = [roll];
    let traumaHtml = "";
    if (schola.applied) traumaHtml += `<div class="roll-threshold" style="font-size:0.85em;">${esc(SCHOLA_WP_NOTE)}</div>`;
    if (supBon > 0) traumaHtml += `<div class="roll-threshold" style="font-size:0.85em;">Родной мир (Подавление Травм и Расстройств): <b>+${supBon}</b></div>`;
    if (!success) {
      const tRoll = await new Roll("1d100").evaluate(); allRolls.push(tRoll);
      const weightMod = hasWeightOfAges(this.actor) ? 20 : 0;
      const total = tRoll.total + 10 * (dof - 1) + weightMod;
      const row   = lookupTable(TRAUMA_TABLE, total);
      traumaHtml += `<div class="roll-damage-section">
        <div class="roll-damage-label">Травма (${tRoll.total}${dof > 1 ? ` +${10 * (dof - 1)}` : ""}${weightMod ? ` +${weightMod} Груз Веков` : ""} = ${total}):</div>
        <div class="roll-threshold">${row?.text ?? "—"}</div></div>`;
      const gardenNote = homeworldShockTraumaNote(this.actor);
      if (gardenNote) traumaHtml += `<div class="roll-wprop-note">${esc(gardenNote)}</div>`;
      const civNote = homeworldMentalCorNote(this.actor);
      if (civNote) traumaHtml += `<div class="roll-wprop-note">${esc(civNote)}</div>`;
    }
    await this._postFearMsg("🧠 Ментальная Травма", "тест W+0", wp, modSum, rv, eff, success, dof, traumaHtml, allRolls);
  }

  /** Случайное Ментальное Расстройство (d100) — создаёт предмет и сообщает в чат. */
  async _rollDisorder() {
    const roll = await new Roll("1d100").evaluate();
    const row  = rollDisorderEntry(roll.total);
    const weightSev = hasWeightOfAges(this.actor);
    if (row) await this._createDisorderItem(row);
    const rollMode = chatMode();
    const dice = await roll.render();
    const civNote = homeworldMentalCorNote(this.actor);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("dice","#6fe6ff")}Ментальное Расстройство — ${esc(this.actor.name)}</div>
          <div class="roll-dice">Бросок d100: <b>${roll.total}</b></div>
          <div class="roll-outcome"><span class="roll-failure">${rollIcon("warn","#ffb84d")}${esc(row?.name ?? "—")}${weightSev ? " (+1 Тяжести — Груз Веков)" : ""}</span></div>
          ${row?.desc ? `<div class="roll-threshold">${esc(row.desc)}</div>` : ""}
          ${civNote ? `<div class="roll-wprop-note">${esc(civNote)}</div>` : ""}
          <details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${dice}</details>
        </div>`,
      rolls: [roll], sound: CONFIG.sounds.dice
    }, rollMode));
  }

  /** Создаёт предмет-расстройство на акторе из записи библиотеки (повторное добавление не блокируется). */
  async _createDisorderItem(entry) {
    const baseSev = hasWeightOfAges(this.actor) ? 1 : 0;
    const [item] = await this.actor.createEmbeddedDocuments("Item", [{
      name: entry.name, type: "mentalDisorder",
      system: { description: entry.desc || "", testChar: "wp", testMod: entry.testMod || 0, severity: baseSev }
    }]);
    return item;
  }

  /**
   * Пикер ментальных расстройств (стр. 292) — в одном стиле с пикерами
   * талантов, черт и мутаций: поиск, диапазон d100, раскрытие описания
   * стрелкой, добавление по «＋» прямо из строки.
   */
  _addDisorderDialog() {
    const have = new Set(this.actor.items.filter(i => i.type === "mentalDisorder").map(i => i.name));
    const rows = DISORDER_LIBRARY.map((d, i) => {
      const rng  = d.min === d.max ? String(d.min) : `${d.min}\u2013${d.max}`;
      const test = `W${d.testMod >= 0 ? "+" : ""}${d.testMod}`;
      const own  = have.has(d.name) ? '<span class="pick-owned">уже есть</span>' : "";
      return `
        <div class="pick-row${have.has(d.name) ? " pick-row-owned" : ""}" data-name="${esc(d.name.toLowerCase())}">
          <div class="pick-head">
            <button type="button" class="pick-exp" data-tooltip="Показать описание">▸</button>
            <span class="pick-name" data-tooltip="Раскрыть">${esc(d.name)}</span>
            <span class="pick-tier">${test}</span>
            <span class="pick-req">d100 ${rng}</span>${own}
            <button type="button" class="pick-add" data-idx="${i}" data-tooltip="Добавить на лист">＋</button>
          </div>
          <div class="pick-desc" style="display:none;">${esc(d.desc || "—")}</div>
        </div>`;
    }).join("");

    new Dialog({
      title: "🧠 Добавить расстройство",
      content: `<div class="wh-item-picker">
        <div class="pick-top"><input type="text" class="pick-search" placeholder="Поиск расстройства…"/></div>
        <div class="pick-list">
          <div class="pick-group">
            <div class="pick-group-head">Ментальные расстройства <span class="pick-count">${DISORDER_LIBRARY.length}</span></div>
            <div class="pick-group-body">${rows}</div>
          </div>
        </div>
      </div>`,
      buttons: { close: { label: "Закрыть" } },
      default: "close",
      render: html => {
        centerPicker(html);
        html.find(".pick-add").on("click", async ev => {
          ev.preventDefault(); ev.stopPropagation();
          const row = ev.currentTarget.closest(".pick-row");
          const entry = DISORDER_LIBRARY[parseInt(ev.currentTarget.dataset.idx)];
          if (!entry) return;
          const item = await this._createDisorderItem(entry);
          if (item) {
            row?.classList.add("just-added");
            item.sheet?.render(true);
          }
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
        });
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-item-picker-dialog"], ...pickerPos(560, 620) }).render(true);
  }

  /** Тест конкретного расстройства (W + testMod − 5×тяжесть − Усталость; стр. 475). */
  async _rollDisorderTest(item) {
    const sys     = item.system;
    const charKey = sys.testChar || "wp";
    const meta    = CHARACTERISTICS[charKey];
    const charVal = this.actor.system.characteristics[charKey]?.total ?? 0;
    const sev     = Math.max(0, Number(sys.severity) || 0);
    const sevPen  = sev ? -5 * sev : 0;
    const rawFat  = this._getFatiguePenalty(charKey);
    const scholaTest = applyScholaWillpowerHalving(this.actor, charKey, sys.testMod || 0, rawFat);
    const scholaSev  = applyScholaWillpowerHalving(this.actor, charKey, sevPen, 0);
    const effTestMod = scholaTest.modifier;
    const effSevPen  = scholaSev.modifier;
    const fatPen     = scholaTest.fatiguePenalty;
    const scholaApplied = scholaTest.applied || scholaSev.applied;
    const supBon  = homeworldSuppressionBonus(this.actor);
    const eff     = charVal + effTestMod + effSevPen + fatPen + supBon;
    const roll    = await new Roll("1d100").evaluate();
    const rv      = roll.total;
    // Общий тест (стр. 25): 1–5 / 96+ — крит., Предел ≤0 — провал.
    const _t      = evalTest(rv, eff, testOpts(this.actor, charKey));
    const success = _t.success;
    const deg     = _t.deg;
    const rollMode = chatMode();
    const dice    = await roll.render();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark","#c98bff")}${esc(item.name)} — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">${meta?.abbr ?? charKey}: <b>${charVal}</b>${effTestMod ? ` ${effTestMod >= 0 ? "+" : ""}${effTestMod}` : ""}${effSevPen ? ` ${effSevPen} (тяж. ${sev})` : ""}${fatPen ? ` ${fatPen} (уст.)` : ""}${supBon ? ` +${supBon} (Подавление · Родной мир)` : ""} → Порог: <b>${eff}</b>${scholaApplied ? ` · ${esc(SCHOLA_WP_NOTE)}` : ""}</div>
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${success
            ? `<span class="roll-success">Успех — контроль удержан (${deg} ${_degWord(deg)})</span>`
            : `<span class="roll-failure">Провал — расстройство проявляется (${deg} ${_degWord(deg)})</span>`}</div>
          ${sys.description ? `<div class="roll-threshold" style="font-size:0.9em;">${esc(sys.description)}</div>` : ""}
          <details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${dice}</details>
        </div>`,
      rolls: [roll], sound: CONFIG.sounds.dice
    }, rollMode));
  }

  /** Общее сообщение для тестов Страха/Травмы. */
  async _postFearMsg(header, sub, wp, mod, rv, eff, success, dof, extraHtml, allRolls) {
    const rollMode = chatMode();
    const dice = (await Promise.all(allRolls.map(r => r.render()))).join("");
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${header} — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">${sub} | W: <b>${wp}</b>${mod !== 0 ? ` ${mod >= 0 ? "+" : ""}${mod}` : ""} → Порог: <b>${eff}</b></div>
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${success
            ? `<span class="roll-success">Успех — выстоял</span>`
            : `<span class="roll-failure">Провал — ${dof} ${_degWord(dof)}</span>`}</div>
          ${extraHtml}
          <details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${dice}</details>
        </div>`,
      rolls: allRolls, sound: CONFIG.sounds.dice
    }, rollMode));
  }
}
