import { bloodPenalty } from "../../helpers/elite-blood.mjs";
// module/sheets/character/healing.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { rollIcon } from "../../constants/roll-icons.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { Dialog, _computeWoundHealing, _computeWoundDamage, _woundLevel } from "./shared.mjs";
import { physiology } from "../../helpers/physiology.mjs";
import { sceneVeilTotal } from "../../helpers/veil-state.mjs";
import { esc } from "../../helpers/html.mjs";

export class HealingMixin {
  // ── Лечение / Первая Помощь ───────────────────────────────────────────────
  /** Диалог лечения: себя или выбранной цели (тест Медики/Стойкости). */
  _showHealingDialog() {
    const medic   = this.actor;
    const tgt     = [...(game.user.targets ?? [])][0]?.actor || null;
    const hasTgt  = !!tgt && (tgt.uuid && medic.uuid ? tgt.uuid !== medic.uuid : tgt !== medic);
    const refHtml = `
      <details class="heal-reference" style="margin-top:6px;font-size:0.82em;">
        <summary style="cursor:pointer;font-weight:bold;">📖 Справка по лечению</summary>
        <div style="padding:4px 2px;line-height:1.35;">
          <b>Уровни ранения</b> (потеря Ран): Лёгкое — до T.b×2; Тяжёлое — больше T.b×2; Критическое — Отрицательные Раны (крит. урон).<br/>
          <b>Первая Помощь</b> (5 Ходов; 1 раз после урона, провал = использование): Лёгкое Medicae+10 (I.b Ран), Тяжёлое Medicae+0 (2), Критическое Medicae−10 (1).<br/>
          <b>Пассивное</b> (раз в сутки): Лёгкое 1; Тяжёлое — тест T+0 на 1; Критическое — нет.<br/>
          <b>Отдых</b> (сутки, без тяжёлой работы/боёв): Лёгкое ½T.b; Тяжёлое 1; Критическое — тест T+0 на 1.<br/>
          <b>Постельный режим</b> (сутки, лёжа): Лёгкое T.b; Тяжёлое ½T.b (окр.▲); Критическое 1.<br/>
          <b>Мед. уход</b>: Medicae+0 (лёгкий/тяжёлый) сокращает период до 8 часов; Medicae−10 (критический) — лечится как тяжёлый, но раз в сутки.<br/>
          <b>Физиология Астартес</b>: всегда считается отдыхающим; реальный отдых = постельный режим; полный постельный режим не ускоряет сверх этого.<br/>
          <b>Прижигание</b>: раскалённым предметом — 1d5 Усталости и 1d10 урона в Т, цель фиксируют или тест W−20; иногда останавливает заражение через рану.<br/>
          <b>Бесполезные конечности/Ампутация</b>: лечение перелома — 5 мин + Medicae+0 (конечность бесполезна 2d10−T.b сут.). Без помощи 2×T.b ч — перманентно; ампутация Medicae−10 (провал → Кровотечение, обрубок Medicae−10 или Гангрена).<br/>
          <b>Пришивание конечностей</b>: Medicae−30 (нужно качественное снаряжение); успех — восстановление 1d10+3−T.b сут.<br/>
          <b>Бионика/Кибернетика</b>: установка Medicae−30; провал — 1d10 непогл. R; успех — 1d10+3−T.b сут. адаптации.<br/>
          <b>Кома</b>: вывод раз в 10−T.b дней тестом Medicae−40 (нужен уход и питание).<br/>
          <b>Лечение болезней</b>: по умолчанию постельный режим; просто отдых −20, без отдыха −40; тест обычно раз в сутки.
        </div>
      </details>`;

    const content = `
      <div class="wh-wizard-form" style="padding:6px;">
        <div class="atk-dlg-header"><span class="atk-weapon-name">${rollIcon("heart","#ff8a8a")}Лечение</span></div>
        <div class="atk-dlg-row"><label>Пациент:</label>
          <select id="heal-patient">
            <option value="self">${esc(medic.name)} (себя)</option>
            ${hasTgt ? `<option value="target" selected>${esc(tgt.name)} (цель)</option>` : ``}
          </select>
        </div>
        <div class="atk-dlg-row"><label>Режим:</label>
          <select id="heal-mode">
            <option value="firstAid">Первая Помощь (тест Медики / W для демона)</option>
            <option value="rest">Отдых (сутки)</option>
            <option value="bedRest">Постельный режим (сутки)</option>
            <option value="passive">Пассивное (сутки)</option>
            <option value="sacrifice">Ритуальное Жертвоприношение (демон: For.Lore Daemons+20)</option>
          </select>
        </div>
        <div class="atk-dlg-row"><label data-tooltip="Medicae: критический лечится как тяжёлый; период до 8 часов"><input type="checkbox" id="heal-care"/> Мед. уход</label></div>
        <div class="atk-dlg-row"><label>Мод. теста:</label><input type="number" id="heal-mod" value="0" style="width:60px;"/></div>
        <div class="atk-dlg-row"><label data-tooltip="Напр. Мастер-Хирургеон +2">Доп. Раны:</label><input type="number" id="heal-bonus" value="0" style="width:60px;"/></div>
        <div id="heal-note" class="atk-range-info" style="font-size:0.84em;"></div>
        ${refHtml}
      </div>`;

    const updateNote = (html) => {
      const patient = html.find("#heal-patient").val() === "target" ? tgt : medic;
      if (!patient) return;
      const lvl   = _woundLevel(patient.system);
      const isDaemon = patient.type === "daemon" || patient.type === "demonPrince" || !!patient.system?.isDaemon;
      const mode = html.find("#heal-mode")[0];
      const sacrifice = mode?.querySelector('option[value="sacrifice"]');
      if (sacrifice) {
        sacrifice.disabled = sacrifice.hidden = !isDaemon;
        if (!isDaemon && mode.value === "sacrifice") mode.value = "firstAid";
      }
      const vCur  = sceneVeilTotal(canvas?.scene);
      const parts = [
        `<b>Пациент:</b> ${esc(patient.name)}${isDaemon ? " <i>(Демон)</i>" : ""}`,
        `<b>Уровень ранения:</b> ${lvl.label} (потеряно ${lvl.lost}${lvl.crit ? `, крит ${lvl.crit}` : ""}, T.b ${lvl.tb})`
      ];
      if (isDaemon) {
        parts.push(`<i>Демоническое лечение (Книга Хаоса): Завеса сцены = <b>${vCur >= 0 ? "+" : ""}${vCur}</b> (+2 = Отдых, +4 = Постельный режим). Первая Помощь — тест W медика (лечит W.b Ран). Жертвоприношение — For.Lore(Daemons)+20 (1d5+СУ Ран).</i>`);
      } else if (physiology(patient).healAsMarine) {
        parts.push(`<i>Лечится как Космодесантник: всегда считается отдыхающим.</i>`);
      }
      if (patient.system.wounds?.firstAidUsed) parts.push(`<span style="color:#ff7a6b;">⚠ Первая Помощь уже оказана (нужен новый урон).</span>`);
      html.find("#heal-note").html(parts.join("<br/>"));
    };

    new Dialog({
      title: "Лечение",
      content,
      buttons: {
        go: { icon: '<i class="fas fa-heart"></i>', label: "Выполнить", callback: async html => {
          const patient = html.find("#heal-patient").val() === "target" ? tgt : medic;
          if (!patient) { ui.notifications.warn("Нет выбранной цели — наведите таргет (T) на токен пациента."); return; }
          await this._applyHealing(patient, {
            mode:  html.find("#heal-mode").val(),
            care:  html.find("#heal-care").is(":checked"),
            mod:   parseInt(html.find("#heal-mod").val())   || 0,
            bonus: parseInt(html.find("#heal-bonus").val()) || 0
          });
        }},
        cancel: { label: "Отмена" }
      },
      default: "go",
      render: html => {
        updateNote(html);
        html.find("#heal-patient, #heal-mode").on("change", () => updateNote(html));
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-attack-dialog"], width: 440 }).render(true);
  }

  /** Расчёт и применение лечения к пациенту + сообщение в чат. */
  async _applyHealing(patient, { mode, care, mod, bonus }) {
    const medic = this.actor;
    const lvl   = _woundLevel(patient.system);
    const tb    = lvl.tb;
    // «Лечится как Космодесантник»: Второе Сердце у Астартес (стр. 485) и расы,
    // которым книга даёт это правило (Скват, Нага, Репликант, Йигори, Сслит, Арлекин).
    const isDaemon   = patient.type === "daemon" || patient.type === "demonPrince" || !!patient.system?.isDaemon;
    const isAstartes = !isDaemon && physiology(patient).healAsMarine;
    const rolls = [];
    const lines = [];
    let heal = 0;
    const lblOf = { light: "Лёгкое", heavy: "Тяжёлое", critical: "Критическое" };
    const half  = (n, up) => up ? Math.ceil(n / 2) : Math.floor(n / 2);
    const medSkill = () => medic.system.skills?.medicae?.total
      ?? ((medic.system.characteristics?.int?.total ?? 20) - 20);
    const markFirstAidUsed = async () => {
      if (!patient.isOwner) {
        ui.notifications?.warn(`Нет прав отметить «Первая Помощь оказана» на листе «${patient.name}» — ГМ или владелец должен отметить вручную.`);
        lines.push(`${rollIcon("warn","#ffb84d")}Нет прав на лист цели — ГМ/владелец должен отметить <b>Первая Помощь израсходована</b> вручную.`);
        return;
      }
      try {
        await patient.update({ "system.wounds.firstAidUsed": true });
      } catch (e) {
        console.warn("warhammer-dbc | firstAidUsed update:", e);
        ui.notifications?.warn(`Не удалось обновить статус Первой Помощи для «${patient.name}».`);
      }
    };

    if (mode === "sacrifice") {
      if (!isDaemon) {
        ui.notifications?.warn("Ритуальное Жертвоприношение доступно только для лечения демонов.");
        return;
      }
      // Ритуальное Жертвоприношение (Книга Хаоса): тест For.Lore(Daemons)+20 → 1d5 + СУ Ран.
      const flList = Array.isArray(medic.system.groupSkills?.forbiddenLore) ? medic.system.groupSkills.forbiddenLore : [];
      const flItem = flList.find(g => /daemon|демон/i.test(g.specialty || ""));
      const flTotal = flItem?.total ?? ((medic.system.characteristics?.int?.total ?? 20) - 20);
      const eff = flTotal + 20 + mod;
      const roll = await new Roll("1d100").evaluate(); rolls.push(roll);
      const _t = evalTest(roll.total, eff, testOpts(medic, "int"));
      lines.push(`${rollIcon("skull","#c98bff")}<b>Ритуальное Жертвоприношение</b>: For.Lore(Daemons) ${flTotal} + 20${mod ? ` ${mod >= 0 ? "+" : ""}${mod}` : ""} → порог <b>${eff}</b>, бросок <b>${roll.total}</b> — ${_t.success ? `<span class="roll-success">Успех (${_t.deg})</span>` : `<span class="roll-failure">Провал (${_t.deg})</span>`}`);
      if (_t.success) {
        const hRoll = await new Roll("1d5").evaluate(); rolls.push(hRoll);
        heal = Math.max(0, hRoll.total + _t.deg + bonus);
        lines.push(`Лечение жертвой: 1d5 (<b>${hRoll.total}</b>) + СУ (<b>${_t.deg}</b>)${bonus ? ` + ${bonus}` : ""} = <b>${heal}</b> Ран.`);
      }
    } else if (mode === "firstAid" && isDaemon) {
      if (patient.system.wounds?.firstAidUsed) {
        ui.notifications.warn(`${patient.name}: Первая Помощь уже оказывалась после этого урона.`);
        return;
      }
      const wpTot = medic.system.characteristics?.wp?.total ?? 0;
      const wpB   = medic.system.characteristics?.wp?.bonus ?? 0;
      const fatPen = this._getFatiguePenalty?.("wp") ?? 0;
      const testMod = ({ light: 10, heavy: 0, critical: -10 }[lvl.key]) + mod + fatPen;
      const eff = wpTot + testMod;
      const roll = await new Roll("1d100").evaluate(); rolls.push(roll);
      const _t = evalTest(roll.total, eff, testOpts(medic, "wp"));
      lines.push(`${rollIcon("warp","#c98bff")}<b>Первая Помощь демону</b> (${lvl.label}): Сила Воли ${wpTot}${testMod >= 0 ? "+" : ""}${testMod} → порог <b>${eff}</b>, бросок <b>${roll.total}</b> — ${_t.success ? `<span class="roll-success">Успех (${_t.deg})</span>` : `<span class="roll-failure">Провал (${_t.deg})</span>`}`);
      heal = _t.success ? Math.max(0, wpB + bonus) : 0;
      if (!_t.success) lines.push(`Восстановление: 0 — Первая Помощь израсходована.`);
      await markFirstAidUsed();
    } else if (mode === "firstAid") {
      if (patient.system.wounds?.firstAidUsed) {
        ui.notifications.warn(`${patient.name}: Первая Помощь уже оказывалась после этого урона.`);
        return;
      }
      const medFat  = this._getFatiguePenalty?.("int") ?? 0;
      const testMod = ({ light: 10, heavy: 0, critical: -10 }[lvl.key]) + mod + medFat;
      const skill   = medSkill();
      const eff     = skill + testMod;
      const roll    = await new Roll("1d100").evaluate(); rolls.push(roll);
      const rv      = roll.total;
      // Общий тест (стр. 25): 1–5 / 96+ — крит., Предел ≤0 — провал.
      const _t      = evalTest(rv, eff, testOpts(medic, "int"));
      const success = _t.success;
      const deg     = _t.deg;
      const baseHeal = { light: medic.system.characteristics?.int?.bonus ?? 0, heavy: 2, critical: 1 }[lvl.key];
      lines.push(`${rollIcon("heart","#ff8a8a")}<b>Первая Помощь</b> (${lvl.label}): Медика ${skill}${testMod >= 0 ? "+" : ""}${testMod}${medFat ? " (уст.)" : ""} → порог <b>${eff}</b>, бросок <b>${rv}</b> — ${success ? `<span class="roll-success">Успех (${deg})</span>` : `<span class="roll-failure">Провал (${deg})</span>`}`);
      heal = success ? Math.max(0, baseHeal + bonus) : 0;
      if (!success) lines.push(`Восстановление: 0 — Первая Помощь израсходована.`);
      await markFirstAidUsed();
    } else {
      // Физиология Астартес: пассивное → отдых; отдых → постельный режим.
      // Демон (Книга Хаоса): режим определяется Истончением Завесы (+2 = Отдых, +4 = Постельный режим).
      let effMode = mode;
      if (isDaemon) {
        const vCur = sceneVeilTotal(canvas?.scene);
        if (vCur >= 4) effMode = "bedRest";
        else if (vCur >= 2) effMode = "rest";
        else effMode = "passive";
        lines.push(`<i>Демоническое восстановление (Завеса ${vCur >= 0 ? "+" : ""}${vCur}): режим определяется как «${({passive:"Пассивное",rest:"Отдых",bedRest:"Постельный режим"})[effMode]}»${vCur < 2 ? " (слабая Завеса — почти без регенерации; используйте жертвоприношение или Варп-разлом)" : ""}.</i>`);
      } else if (isAstartes) {
        if (mode === "passive")   effMode = "rest";
        else if (mode === "rest") effMode = "bedRest";
        if (effMode !== mode) lines.push(`<i>Как Космодесантник: режим «${({passive:"Пассивное",rest:"Отдых"})[mode]}» считается как «${({rest:"Отдых",bedRest:"Постельный режим"})[effMode]}».</i>`);
      }
      // Мед. уход.
      let key = lvl.key;
      if (care) {
        const medFat  = this._getFatiguePenalty?.("int") ?? 0;
        const careMod = (lvl.key === "critical" ? -10 : 0) + mod + medFat;
        const eff  = medSkill() + careMod;
        const roll = await new Roll("1d100").evaluate(); rolls.push(roll);
        const ok   = evalTest(roll.total, eff, testOpts(medic, "int")).success;
        if (lvl.key === "critical") {
          lines.push(`${rollIcon("heart","#ff8a8a")}<b>Мед. уход</b> (крит): Медика−10${mod ? `${mod >= 0 ? "+" : ""}${mod}` : ""}${medFat ? " −10 (уст.)" : ""} → порог <b>${eff}</b>, бросок <b>${roll.total}</b> — ${ok ? `<span class="roll-success">Успех — лечится как тяжёлый</span>` : `<span class="roll-failure">Провал</span>`}`);
          if (ok) key = "heavy";
        } else {
          lines.push(`${rollIcon("heart","#ff8a8a")}<b>Мед. уход</b>: Медика+0${mod ? `${mod >= 0 ? "+" : ""}${mod}` : ""}${medFat ? " −10 (уст.)" : ""} → порог <b>${eff}</b>, бросок <b>${roll.total}</b> — ${ok ? `<span class="roll-success">Успех — период до 8 часов</span>` : `<span class="roll-failure">Провал</span>`}`);
        }
      }
      const modeLabel = { rest: "Отдых", bedRest: "Постельный режим", passive: "Пассивное лечение" }[effMode];
      let amount = 0, needT = false;
      if (effMode === "rest") {
        amount = { light: Math.max(1, half(tb)), heavy: 1, critical: 0 }[key];
        if (key === "critical") needT = true;
      } else if (effMode === "bedRest") {
        amount = { light: tb, heavy: half(tb, true), critical: 1 }[key];
      } else { // passive
        amount = { light: 1, heavy: 0, critical: 0 }[key];
        if (key === "heavy") needT = true;
      }
      if (needT) {
        // Обескровливание пациента: −5 к тестам T за уровень (стр. 43).
        const tv   = (patient.system.characteristics?.t?.total ?? 0) + mod + bloodPenalty(patient.system);
        const roll = await new Roll("1d100").evaluate(); rolls.push(roll);
        const ok   = evalTest(roll.total, tv, testOpts(patient, "t")).success;
        lines.push(`${rollIcon("heart","#8fd0ff")}<b>${modeLabel}</b> (${lblOf[key]}): тест T+0${mod ? `${mod >= 0 ? "+" : ""}${mod}` : ""} → порог <b>${tv}</b>, бросок <b>${roll.total}</b> — ${ok ? `<span class="roll-success">Успех</span>` : `<span class="roll-failure">Провал</span>`}`);
        heal = ok ? Math.max(0, 1 + bonus) : 0;
      } else {
        heal = amount > 0 ? Math.max(0, amount + bonus) : 0;
        lines.push(`${rollIcon("heart","#8fd0ff")}<b>${modeLabel}</b> (${lblOf[key]}): восстановление <b>${amount}</b>${bonus && amount > 0 ? ` + ${bonus} (доп.)` : ""} Ран${amount === 0 ? " — нет лечения" : ""}.`);
      }
    }

    // Применяем (не больше, чем не хватает Ран).
    const missing = Math.max(0, (patient.system.wounds?.max ?? 0) - (patient.system.wounds?.value ?? 0))
                  + (patient.system.wounds?.critical ?? 0);
    const applied = Math.min(heal, missing);
    if (applied > 0) {
      if (!patient.isOwner) {
        lines.push(`${rollIcon("warn","#ffb84d")}Нет прав на изменение листа цели — восстановите <b>${applied}</b> Ран вручную (нужен ГМ).`);
      } else {
        try {
          await patient.update(_computeWoundHealing(patient.system, applied));
          lines.push(`${rollIcon("heart","#ff8a8a")}Восстановлено Ран: <b>${applied}</b>${applied < heal ? ` (ограничено нехваткой)` : ""}.`);
        } catch (e) {
          console.warn("warhammer-dbc | wound healing update:", e);
          lines.push(`${rollIcon("warn","#ffb84d")}Не удалось обновить Раны цели — восстановите <b>${applied}</b> Ран вручную.`);
        }
      }
    }

    const rollMode = chatMode();
    const msg = applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: medic }),
      content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("heart","#ff8a8a")}Лечение — ${esc(patient.name)}</div><div class="roll-threshold">${lines.join("<br/>")}</div></div>`,
      rolls,
      sound: rolls.length ? CONFIG.sounds.dice : undefined
    }, rollMode);
    await ChatMessage.create(msg);
  }

  // ── Очки Боли (Друкхари) ──────────────────────────────────────────────────
  /** Краткое сообщение о Боли в чат. */
  async _painChatMsg(text) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("bolt","#c98bff")}Очки Боли — ${esc(this.actor.name)}</div><div class="roll-threshold">${text}</div></div>`
    }, chatMode()));
  }

  /** Впитать (+1) или потратить (−1) Очко Боли. */
  async _painChange(delta, kind) {
    const cur = this.actor.system.fate?.value ?? 0;
    const max = this.actor.system.fate?.max   ?? 0;
    if (delta > 0 && cur >= max) { ui.notifications.info(`Очки Боли уже на максимуме (${max}).`); return; }
    if (delta < 0 && cur <= 0)   { ui.notifications.info("Нет Очков Боли для траты."); return; }
    const next = Math.max(0, Math.min(max, cur + delta));
    await this.actor.update({ "system.fate.value": next });
    await this._painChatMsg(kind === "absorb"
      ? `＋ Впитана <b>1</b> Боль (Реакция). Текущая Боль: <b>${next}</b> / ${max}.`
      : `− Потрачена <b>1</b> Боль. Осталось: <b>${next}</b> / ${max}.`);
  }

  /** Выжигание Души / Варп-урон: Боль выжигается первой (3 урона за 1 Боль). */
  _painSoulBurn() {
    const content = `
      <div class="wh-wizard-form" style="padding:6px;">
        <div class="atk-dlg-header"><span class="atk-weapon-name">🔥 Выжигание Души / Варп-урон</span></div>
        <div class="atk-dlg-row"><label>Входящий урон:</label><input type="number" id="pain-sb-dmg" value="0" min="0" style="width:70px;"/></div>
        <div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Боль выжигается первой: 1 Боль поглощает 3 урона. Остаток уходит в Раны.</div>
      </div>`;
    new Dialog({
      title: "Поглощение Болью",
      content,
      buttons: {
        go: { icon: '<i class="fas fa-fire"></i>', label: "Поглотить", callback: async html => {
          const dmg = Math.max(0, parseInt(html.find("#pain-sb-dmg").val()) || 0);
          if (!dmg) return;
          const cur = this.actor.system.fate?.value ?? 0;
          const painUsed = Math.min(cur, Math.ceil(dmg / 3));
          const absorbed = Math.min(dmg, painUsed * 3);
          const remaining = dmg - absorbed;
          const updates = { "system.fate.value": cur - painUsed };
          if (remaining > 0) Object.assign(updates, _computeWoundDamage(this.actor.system, remaining));
          await this.actor.update(updates);
          const lines = [
            `Входящий урон: <b>${dmg}</b>`,
            `${rollIcon("fire","#ff8a3a")}Выжжено Боли: <b>${painUsed}</b> → поглощено <b>${absorbed}</b> урона`,
            remaining > 0 ? `${rollIcon("blood","#ff6b6b")}В Раны: <b>${remaining}</b>` : `Урон полностью поглощён Болью`,
            `Осталось Боли: <b>${cur - painUsed}</b> / ${this.actor.system.fate?.max ?? 0}`
          ];
          await this._painChatMsg(lines.join("<br/>"));
        }},
        cancel: { label: "Отмена" }
      },
      default: "go"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-attack-dialog"], width: 380 }).render(true);
  }
  // ── Активация пост-эффекта ────────────────────────────────────────────────
}
