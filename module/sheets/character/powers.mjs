import { navigatorBlockingPower, navigatorFatigue, navigatorTest, navigatorProximity, tracksInStars, evaluateNavigatorPowerEffect, buildNavigatorActionButtonsHtml } from "../../helpers/navigator.mjs";
import { WhDialog as NavigatorDialog } from "../../helpers/dialog.mjs";
// module/sheets/character/powers.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { techIcon } from "../../constants/tech-icons.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { _resolveCharFormula } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  stopSustainedMiracle,
  stopActivePrayer,
  resetAbhorCorruption,
  spendTrueFaithAction,
  isEbonChaliceActor,
  computePrayerEffectBonus,
  activateFaithPrayer
} from "./powers-faith.mjs";
import { activateFaithMiracle } from "./powers-faith-miracles.mjs";

export {
  stopSustainedMiracle,
  stopActivePrayer,
  resetAbhorCorruption,
  spendTrueFaithAction,
  isEbonChaliceActor,
  computePrayerEffectBonus
};

export class PowerMixin {
  /** Применение Силы навигатора: простой тест характеристики (без Феноменов/Прорывов). */
  async _activateNavigatorPower(item) {
    const sys     = item.system;
    const blocker = navigatorBlockingPower(this.actor.items, item.id);
    if (blocker) {
      ui.notifications.warn("Сначала завершите поддержание силы «" + blocker.name + "».");
      return;
    }
    let age = 0;
    if (tracksInStars(item)) {
      const choice = await NavigatorDialog.prompt({
        title: "Следы среди звёзд",
        content: '<label>Давность следа в пределах P.b.<select id="track-age"><option value="0">Недели (+0)</option><option value="-10">Месяцы (−10)</option><option value="-30">Годы (−30)</option></select></label>',
        label: "Проверить",
        callback: html => html.find("#track-age").val()
      });
      if (choice == null) return;
      age = Number(choice);
    }
    const { charKey, abbr, mod, value:charVal, threshold } = navigatorTest(this.actor.system, item, age, this.actor.items);
    const fatigue = this._getFatiguePenalty(charKey);
    const eff = threshold + fatigue;

    const proximity = navigatorProximity(this.actor);
    let auto = false;
    if (proximity != null) {
      const choice = await NavigatorDialog.prompt({
        title: "Близость к варпу",
        content: '<label>Проверка силы<select id="nav-proximity"><option value="roll">Обычный бросок</option><option value="spend">Потратить 1 Очко Бесчестия · Успехов ' + proximity + '</option></select></label>',
        label: "Применить", callback: html => html.find("#nav-proximity").val()
      });
      if (choice == null) return;
      auto = choice === "spend";
      if (auto) {
        if (!(this.actor.system.fate?.value > 0)) return ui.notifications.warn("Нет Очков Бесчестия.");
        await this._ipChange(-1);
      }
    }
    const roll = auto ? null : await new Roll("1d100").evaluate();
    const rv = roll?.total;
    // Общий тест (стр. 25): 1–5 / 96+ — крит., Предел ≤0 — провал; Unnatural — +½X Успехов.
    const _t      = auto ? {success:true, deg:proximity} : evalTest(rv, eff, testOpts(this.actor, charKey));
    const success = _t.success;
    const deg     = _t.deg;
    const rollMode = chatMode();
    const allRolls = roll ? [roll] : [];
    const navGrade = sys.grade || "novice";
    const navEv = success ? evaluateNavigatorPowerEffect(item, { grade: navGrade, dos: Math.max(1, deg), actor: this.actor }) : null;
    const fatigueGain = navigatorFatigue(item, success, deg, { grade: navGrade, actor: this.actor });
    const navDmgFormula = (navEv?.damage && !/^[+-]/.test(navEv.damage)) ? navEv.damage : (sys.damage || "");
    const navProps = Array.isArray(navEv?.weaponProps) ? navEv.weaponProps : [];

    // Урон (если задан и сила сработала)
    let dmgSection = "";
    if (success && navDmgFormula) {
      const chars = this.actor.system.characteristics;
      const f = _resolveCharFormula(String(navDmgFormula), chars, this.actor.system.corruptionBonus ?? 0);
      try {
        const dmgRoll = await new Roll(f).evaluate();
        allRolls.push(dmgRoll);
        const dmgType = navEv?.damageType || sys.damageType || "energy";
        const dt  = DAMAGE_TYPES[dmgType] || dmgType;
        const pen = navEv?.penetration ?? sys.penetration ?? 0;
        const warpAttr = navProps.includes("warpWeapon") ? ' data-warp-soak="1"' : "";
        const taintAttr = navProps.includes("tainted") ? ' data-tainted="1"' : "";
        const propsAttr = navProps.length ? ` data-weapon-props="${esc(navProps.join(","))}"` : "";
        dmgSection = `<div class="roll-damage-section"><div class="roll-damage-label">Урон (${esc(dt)}, Проб. ${pen}): <b>${dmgRoll.total}</b></div><button class="wh-apply-dmg-btn" type="button" data-damage="${dmgRoll.total}" data-penetration="${pen}" data-damage-type="${esc(dmgType)}" data-hit-location="Торс" data-weapon-name="${esc(item.name)}" data-attacker="${esc(this.actor.name)}"${warpAttr}${taintAttr}${propsAttr}>Применить урон: ${dmgRoll.total} → Торс</button></div>`;
      } catch (e) { ui.notifications.warn(`Не удалось бросить урон: ${navDmgFormula}`); console.error(e); }
    }

    const navTargetUuids = [...(globalThis.game?.user?.targets ?? [])]
      .map(t => t?.document?.uuid || t?.actor?.uuid || "")
      .filter(Boolean);
    const navActionsHtml = success
      ? buildNavigatorActionButtonsHtml(item, {
          actor: this.actor, grade: navGrade, evalRes: navEv,
          casterUuid: this.actor.uuid || "", casterDeg: deg, casterThreshold: eff, dos: deg,
          targetUuids: navTargetUuids
        })
      : "";
    const dice = (await Promise.all(allRolls.map(r => r.render()))).join("");

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark","#8b78ff")}Сила навигатора: ${esc(item.name)}</div>
          ${sys.powerKind ? `<div class="roll-threshold" style="font-size:0.85em;">${esc(sys.powerKind)}</div>` : ""}
          <div class="roll-threshold">
            ${esc(abbr)}: <b>${charVal}</b>${mod ? ` ${mod >= 0 ? "+" : ""}${mod}` : ""}${fatigue ? ` 😓 ${fatigue}` : ""} → Порог: <b>${eff}</b>${sys.opposed ? " <span style='font-size:0.85em;'>(встречный — цель бросает свою хар-ку)</span>" : ""}
          </div>
          ${sys.range ? `<div class="roll-threshold" style="font-size:0.85em;">Дальность: <b>${esc(sys.range)}</b></div>` : ""}
          <div class="roll-dice">${auto ? "Близость к варпу · −1 Очко Бесчестия" : `Бросок: <b>${rv}</b>`}</div>
          <div class="roll-outcome">
            ${success
              ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
              : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`}
          </div>
          ${dmgSection}
          ${navActionsHtml}
          ${fatigueGain ? `<div class="roll-threshold">Усталость навигатора +${fatigueGain}</div>` : ""}
          ${sys.effect ? `<div class="roll-threshold">${esc(sys.effect)}</div>` : ""}
          <div class="roll-threshold" style="font-size:0.78em;color:var(--cog-phos-dim, #9fc2b0);">Навигатор не бросает по таблицам Феноменов и Прорывов Варпа.</div>
          <details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${dice}</details>
        </div>`,
      rolls: allRolls,
      sound: CONFIG.sounds.dice
    }, rollMode));
    if (fatigueGain) await this._addFatigue(fatigueGain);
  }

  // ── Генерация Когниции/Энергии от имплантов Кибернетики Механикум ──────────
  async _techGenResource(item, { res, amount, fromCognition }) {
    if (!item) return;
    const QL   = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };
    const q    = item.system.quality || "common";
    const sys  = this.actor.system;
    const cog  = sys.cognition || { value: 0, max: 0 };
    const en   = sys.energy    || { value: 0, max: 0, maxTotal: 0 };
    const enMax = en.maxTotal ?? en.max ?? 0;
    const src  = item.name.split("/")[0].trim();
    const upd  = {};
    let msg = "";

    if (fromCognition > 0) {
      // Конверсия ⚙→⚡ (Двигатель Холодного Синтеза). Цена по Качеству.
      const ratio  = (q === "poor" || q === "good") ? 4 : 3; // ⚙ за 1⚡
      const gained = Math.floor((cog.value || 0) / ratio);
      const room   = Math.max(0, enMax - (en.value || 0));
      const gain   = Math.min(gained, room);
      if (gain <= 0) {
        ui.notifications.warn(room <= 0 ? "Катушка Потенции уже заполнена." : `Недостаточно Когниции (нужно ${ratio}⚙ на 1⚡).`);
        return;
      }
      const spend = gain * ratio;
      upd["system.cognition.value"] = Math.max(0, (cog.value || 0) - spend);
      upd["system.energy.value"]    = Math.min(enMax, (en.value || 0) + gain);
      msg = `${src}: −${spend} ⚙ → +${gain} ⚡ (${ratio}⚙/1⚡, ${QL[q]})`;
    } else if (res === "energy") {
      const room = Math.max(0, enMax - (en.value || 0));
      const gain = Math.min(amount, room);
      if (gain <= 0) { ui.notifications.warn("Катушка Потенции уже заполнена."); return; }
      upd["system.energy.value"] = (en.value || 0) + gain;
      msg = `${src}: +${gain} ⚡`;
    } else {
      const gain = Math.min(amount, Math.max(0, (cog.max || 0) - (cog.value || 0)));
      if (gain <= 0) { ui.notifications.warn("Когниция уже на максимуме."); return; }
      upd["system.cognition.value"] = (cog.value || 0) + gain;
      msg = `${src}: +${gain} ⚙`;
    }
    await this.actor.update(upd);
    const pretty = esc(msg).replace(/⚙/g, techIcon("cognition")).replace(/⚡/g, techIcon("energy"));
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${techIcon("energy")} Энергосистема Механикум</div><div class="roll-threshold">${pretty}</div></div>`
    }, chatMode()));
  }

  /** Прекратить поддерживаемое Чудо Веры (делегирует в stopSustainedMiracle). */
  async _stopSustainedMiracle(opts = {}) {
    return stopSustainedMiracle(this.actor, opts);
  }

  /** Выполнить активную трату Истинной Веры (Щит Духа / Отвращение Скверны / Цена Плоти). */
  async _spendTrueFaithAction(kind, opts = {}) {
    return spendTrueFaithAction(this.actor, kind, opts);
  }

  /** Чудо Веры (Книга Трона Revised, гл. VI): 3 Круга, приоритет Очков Веры, 1/13ч III Круг, Изменение (W.b), 1 бесплатное/сцену. */
  async _activateFaithMiracle(item) {
    return activateFaithMiracle(this, item);
  }

  /** Молитва Воодушевления (Книга Трона Revised, гл. VI, стр. 189–191): Common Lore (Imperial Creed) (F или W)+0, потолок +20, 1/сцену. */
  async _activateFaithPrayer(item) {
    return activateFaithPrayer(this, item);
  }

  // ── Применение препарата ──────────────────────────────────────────────────
}
