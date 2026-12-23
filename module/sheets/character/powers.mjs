import { navigatorBlockingPower, navigatorFatigue, navigatorTest, navigatorProximity, tracksInStars } from "../../helpers/navigator.mjs";
import { WhDialog as NavigatorDialog } from "../../helpers/dialog.mjs";
// module/sheets/character/powers.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { techIcon } from "../../constants/tech-icons.mjs";
import { evalTest, rollTest, testNotes, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { _resolveCharFormula } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";
import { miracleMetaByName } from "../../helpers/toad-rules.mjs";
import { anathemaPrayer } from "../../elite/loyal-rules.mjs";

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
    const fatigueGain = navigatorFatigue(item,success,deg);

    // Урон (если задан и сила сработала)
    let dmgSection = "";
    if (success && sys.damage) {
      const chars = this.actor.system.characteristics;
      const f = _resolveCharFormula(String(sys.damage), chars, this.actor.system.corruptionBonus ?? 0);
      try {
        const dmgRoll = await new Roll(f).evaluate();
        allRolls.push(dmgRoll);
        const dt  = DAMAGE_TYPES[sys.damageType] || sys.damageType;
        const pen = sys.penetration || 0;
        dmgSection = `
          <div class="roll-damage-section">
            <div class="roll-damage-label">Урон (${esc(dt)}, Проб. ${pen}): <b>${dmgRoll.total}</b></div>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${dmgRoll.total}" data-penetration="${pen}"
              data-damage-type="${esc(sys.damageType)}" data-hit-location="Торс"
              data-weapon-name="${esc(item.name)}" data-attacker="${esc(this.actor.name)}">
              Применить урон: ${dmgRoll.total} → Торс
            </button>
          </div>`;
      } catch (e) { ui.notifications.warn(`Не удалось бросить урон: ${sys.damage}`); console.error(e); }
    }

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

  /** Чудо Веры (Книга Трона Revised, гл. VI): 3 Круга, приоритет Очков Веры, 1/13ч III Круг, Изменение (W.b), 1 бесплатное/сцену. */
  async _activateFaithMiracle(item) {
    const sys = this.actor.system;
    if (item?.system?.specialization !== "Чудо Веры") return;
    if (!sys.hasTrueFaith) {
      ui.notifications.warn("Для Чуда Веры нужен трейт True Faith / Истинная Вера.");
      return;
    }
    if (sys.possessed) {
      ui.notifications.warn("Одержимый персонаж не способен творить Чудеса Веры.");
      return;
    }
    if (this.actor.getFlag?.("warhammer-dbc", "faithLocked")) {
      ui.notifications.warn("Доступ к Чудесам Веры заблокирован Тяжким Прегрешением до искупления.");
      return;
    }
    if ((sys.corruption?.value || 0) > 20) {
      ui.notifications.warn("Молчание Трона: Чудеса Веры и Очки Веры недоступны при Порче выше 20.");
      return;
    }
    if (sys.conditions?.nullField) {
      ui.notifications.warn("Персонаж находится в нуль-поле или ауре Парии и не может творить Чудеса (поддерживаемые Чудеса, кроме Щита Веры, гаснут).");
      return;
    }
    const meta = miracleMetaByName(item.name);
    const circle = meta?.circle || Number(item.system?.tier) || 1;
    const infTotal = Number(sys.characteristics?.inf?.total ?? sys.characteristics?.inf?.base) || 0;
    const xpSpent = Number(sys.experience?.spent) || 0;
    if (circle === 2 && infTotal < 30 && xpSpent < 3000) {
      ui.notifications.warn(`Чудо II Круга требует Inf 30+ или 3 000+ потраченного xp (сейчас Inf ${infTotal}, потрачено ${xpSpent} xp).`);
      return;
    }
    if (circle === 3 && infTotal < 50 && xpSpent < 6000) {
      ui.notifications.warn(`Чудо III Круга требует Inf 50+ или 6 000+ потраченного xp (сейчас Inf ${infTotal}, потрачено ${xpSpent} xp).`);
      return;
    }
    const cd13 = this.actor.getFlag?.("warhammer-dbc", "miracle13h") || {};
    if (meta?.cooldown13h && cd13[item.id]) {
      const okCd = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Ограничение III Круга (1 раз в 13 часов)", icon: "fa-solid fa-hourglass-half" },
        classes: ["warhammer-dbc"], rejectClose: false,
        content: `<p>Чудо III Круга <b>${esc(item.name)}</b> уже применялось в этом 13-часовом окне. Прошло ли 13 игровых часов (сбросить ограничение и призвать)?</p>`
      });
      if (!okCd) return;
    }
    // Книга Трона, гл. VII: счёт Чудес к Почитанию (1/сцену), Чудотворец Живого Святого (3/сессию, макс. 1 бесплатное/сцену).
    const saint = await import("../../loyalists/saint.mjs").then(m => m.miracleHook(this.actor, item)).catch(() => ({ free: false, notes: [], count: true, sceneId: "no-scene" }));
    const faithVal = Math.max(0, Number(sys.faithPoints?.value) || 0);
    const fateVal = Math.max(0, Number(sys.fate?.value) || 0);
    if (!saint.free && faithVal < 1 && fateVal < 1) {
      ui.notifications.warn("Недостаточно Очков Веры и Очков Судьбы: требуется 1 Очко Веры (приоритетно) или 1 Очко Судьбы.");
      return;
    }
    const mupd = {};
    if (saint.count) {
      mupd["system.saintMiracles"] = (Number(sys.saintMiracles) || 0) + 1;
      mupd["flags.warhammer-dbc.saintMiracleScene"] = saint.sceneId || canvas?.scene?.id || "no-scene";
    }
    let spentText = "Без траты ресурса (Чудотворец — 1 бесплатное/сцену).";
    if (!saint.free) {
      if (faithVal >= 1) {
        mupd["system.faithPoints.value"] = faithVal - 1;
        spentText = `Потрачено <b>1 Очко Веры</b> (осталось ${faithVal - 1}/${sys.faithPoints?.max ?? 3}).`;
      } else {
        mupd["system.fate.value"] = fateVal - 1;
        spentText = `Очки Веры исчерпаны — потрачено <b>1 Очко Судьбы</b> (осталось ${fateVal - 1}/${sys.fate?.max ?? 0}).`;
      }
    }
    if (meta?.cooldown13h) {
      mupd[`flags.warhammer-dbc.miracle13h.${item.id}`] = Date.now();
    }
    let replacedNote = "";
    if (meta?.sustained) {
      const prevSust = this.actor.getFlag?.("warhammer-dbc", "sustainedMiracle");
      if (prevSust && prevSust.id !== item.id) {
        replacedNote = `Предыдущее поддерживаемое Чудо «${esc(prevSust.name)}» прекращено (макс. 1 поддерживаемое).`;
      }
      mupd["flags.warhammer-dbc.sustainedMiracle"] = { id: item.id, name: item.name };
    }
    await this.actor.update(mupd);

    const wb = Math.max(1, Number(sys.characteristics?.wp?.bonus) || 0);
    const hasDivMin = this.actor.items.some(i => i.type === "talent" && /^Divine Ministration|Божественное Служение/i.test(i.name));
    const baseTargets = wb * (hasDivMin ? 2 : 1);
    const targetInfo = /Изменение\s*\(W\.b\)/i.test(meta?.meta || item.system.benefit || "")
      ? (meta?.alliesOnly
        ? `Охват Изменение (W.b): до <b>${baseTargets}</b> союзников (только союзники${hasDivMin ? ", удвоено Divine Ministration" : ""}; +${wb} за доп. Очко Веры/Судьбы).`
        : `Охват Изменение (W.b): сам верующий + до <b>${Math.max(0, baseTargets - 1)}</b> союзников (итого ${baseTargets}${hasDivMin ? ", удвоено Divine Ministration" : ""}; +${wb} за доп. Очко Веры/Судьбы).`)
      : "";
    const circleRom = circle === 1 ? "I" : circle === 2 ? "II" : "III";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("spark", "#e5c76b")}Чудо Веры (${circleRom} Круг): ${esc(item.name)}</div>
        <div class="roll-threshold">${spentText} Это не психосила: PR, манифестация и Феномены не используются.</div>
        ${targetInfo ? `<div class="roll-threshold">${targetInfo}</div>` : ""}
        ${replacedNote ? `<div class="roll-threshold" style="opacity:.85">${replacedNote}</div>` : ""}
        ${(saint.notes || []).filter(n => !/^Чудотворец/.test(n)).map(n => `<div class="roll-threshold" style="color:#e5c76b">${n}</div>`).join("")}
        <div class="roll-threshold">${esc(item.system.benefit || item.system.description || "")}</div>
      </div>`
    }, chatMode()));
  }

  /** Молитва Воодушевления (Книга Трона Revised, гл. VI, стр. 189–191): Common Lore (Imperial Creed) (F или W)+0, потолок +20, 1/сцену. */
  async _activateFaithPrayer(item) {
    if (item?.system?.specialization !== "Молитва Воодушевления") return;
    const sys = this.actor.system;
    const lore = (sys.groupSkills?.commonLore || []).find(e =>
      /imperial creed|имперск(?:ий|ого)\s+(?:культ|вер)/i.test(String(e.specialty || "")));
    if (!lore) {
      ui.notifications.warn("Для чтения Молитвы нужен Common Lore (Imperial Creed).");
      return;
    }
    const sceneId = canvas?.scene?.id || "no-scene";
    const usedMap = this.actor.getFlag?.("warhammer-dbc", "prayerUsedScene") || {};
    if (usedMap[item.id] === sceneId) {
      const okRep = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Молитва уже звучала в этой сцене", icon: "fa-solid fa-church" },
        classes: ["warhammer-dbc"], rejectClose: false,
        content: `<p>Молитву <b>${esc(item.name)}</b> можно успешно применить не чаще 1 раза за сцену (либо она заблокирована после 3+ Провалов). Всё равно прочитать?</p>`
      });
      if (!okRep) return;
    }
    const tradition = sys.imperialFaith?.traditionKey || "";
    const missionary = tradition === "missionary";
    let charKey = "fel";
    if (!missionary) {
      const felV = Number(sys.characteristics?.fel?.total) || 0;
      const wpV = Number(sys.characteristics?.wp?.total) || 0;
      const pickChar = await foundry.applications.api.DialogV2.wait({
        window: { title: `Молитва: ${item.name}`, icon: "fa-solid fa-church" },
        classes: ["warhammer-dbc"], rejectClose: false,
        content: `<p>Выберите характеристику для теста <b>Common Lore (Imperial Creed) (F или W)+0</b> (Книга Трона Revised, стр. 190):</p>`,
        buttons: [
          { action: "fel", label: `Обаяние (F: ${felV})`, default: felV >= wpV },
          { action: "wp",  label: `Сила Воли (W: ${wpV})`, default: wpV > felV }
        ]
      });
      if (!pickChar) return;
      charKey = pickChar;
    }
    const rankBonus = { untrained: -20, knows: 0, trained: 10, veteran: 20, expert: 30, master: 40 }[lore.rank] ?? -20;
    const skillLabel = missionary
      ? "Charm (F · Миссионерский Путь)"
      : `Common Lore (Imperial Creed) (${charKey === "wp" ? "W" : "F"})+0`;
    const base = missionary
      ? (sys.skills?.charm?.total ?? ((sys.characteristics?.fel?.total ?? 0) - 20))
      : ((sys.characteristics?.[charKey]?.total ?? 0) + rankBonus);
    const fatigue = this._getFatiguePenalty(charKey);
    const hasSacredText = this.actor.items.some(i => /Священный Текст|Священное Писание|Sacred Text/i.test(i.name));
    // Миссионерский Путь (стр. 189): бонусы Священного Текста и церковных фокусов с Charm НЕ суммируются!
    const sacredMod = (!missionary && hasSacredText) ? 10 : 0;
    const isEbonChalice = /Эбенового Кубка/i.test(String(sys.loyalAffil || ""));
    const ebonMod = isEbonChalice ? 5 : 0;
    const martyrWounded = tradition === "martyrdom" && (Number(sys.wounds?.value) || 0) < Math.ceil((Number(sys.wounds?.max) || 1) / 2);
    const anathema = anathemaPrayer(this.actor, item, missionary);
    const bonusSum = sacredMod + ebonMod + (anathema?.focus || 0);
    const extMod = Math.min(20, bonusSum);
    const threshold = base + fatigue + extMod;
    const test = await rollTest(threshold, testOpts(this.actor, charKey));
    const fb = sys.characteristics?.fel?.bonus || 0;
    const baseAllies = Math.min(fb * 2, fb + Math.floor(test.deg / 2));
    const extraAllies = tradition === "orthodoxy" ? 2 : 0;
    const allies = test.success ? baseAllies + extraAllies : 0;
    const hasVox = this.actor.items.some(i => /Вокс|Vox|Лаудатор|Loud\s*Hailer/i.test(i.name));
    const voiceRange = hasVox ? "до 100 м (вокс / лаудатор)" : `${fb * 3} м (голос)`;
    const saint = tradition === "saints" && sys.imperialFaith?.patronSaint
      && this.actor.getFlag("warhammer-dbc", "faithSaintScene") !== sceneId;
    // Длительность: 1 + Успехи (макс. 5; Почитание Святых — до 6, стр. 190).
    const rounds = test.success ? Math.min(5, 1 + test.deg) + (saint ? 1 : 0) : 0;
    if (test.success) {
      const fUpd = { "flags.warhammer-dbc.activePrayer": { id: item.id, rounds, allies }, [`flags.warhammer-dbc.prayerUsedScene.${item.id}`]: sceneId };
      if (saint) fUpd["flags.warhammer-dbc.faithSaintScene"] = sceneId;
      await this.actor.update(fUpd);
    } else if (test.deg >= 3) {
      await this.actor.update({ [`flags.warhammer-dbc.prayerUsedScene.${item.id}`]: sceneId });
    }
    const actionNote = anathema ? '<div class="roll-threshold">Торжественная Анафема · <b>полудействие</b></div>'
      : tradition === "crusade" && /Гимн Крестового Похода/i.test(item.name)
      ? `<div class="roll-threshold">Путь Крестового Похода: чтение занимает <b>полудействие</b>.</div>` : "";
    const martyrNote = (test.success && martyrWounded)
      ? `<div class="roll-threshold">Культ Мученичества (тяжело ранен): дополнительно <b>+5</b> союзникам к Морали и Страху от Молитвы (в пределах потолка +20).</div>` : "";
    const dice = await test.roll.render();
    const modsDesc = [
      sacredMod ? `Священный Текст +${sacredMod}` : "",
      ebonMod ? `Эбеновый Кубок +${ebonMod}` : "",
      anathema?.focus ? "Символический фокус +" + anathema.focus : "",
      bonusSum > 20 ? "потолок +20" : "",
      fatigue ? `Усталость ${fatigue}` : ""
    ].filter(Boolean).join(" · ");
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      flags: { "warhammer-dbc": { charKey, testMeta: { threshold, charKey } } },
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("chart", "#e5c76b")}Молитва: ${esc(item.name)}</div>
        ${item.system.notes ? `<div class="roll-threshold"><i>${esc(item.system.notes)}</i></div>` : ""}
        <div class="roll-threshold">${skillLabel}${modsDesc ? ` · ${modsDesc}` : ""} → Предел <b>${threshold}</b>; бросок <b>${test.roll.total}</b></div>
        <div class="roll-outcome">${test.success
          ? `<span class="roll-success">Успех — ${test.deg} ${_degWord(test.deg)}</span>`
          : `<span class="roll-failure">Провал — ${test.deg} ${_degWord(test.deg)}</span>`}</div>
        ${testNotes(test)}${actionNote}${martyrNote}
        ${test.success
          ? `<div class="roll-threshold">Цели (${voiceRange}): читающий и до <b>${allies}</b> союзников (F.b ${fb} + ⌊Усп./2⌋, кап F.b×2 = ${fb * 2}${extraAllies ? " + 2 Ортодоксия" : ""}). Длительность: <b>${rounds}</b> раунд(ов)${saint ? `, вкл. +1 от покровителя «${esc(sys.imperialFaith.patronSaint)}»` : ""}.</div><div class="roll-threshold">${esc(item.system.benefit || "")}</div>`
          : `<div class="roll-threshold">Эффекта нет.${test.deg >= 3 ? " При 3+ Провалах эту Молитву нельзя повторить до конца сцены." : ""}</div>`}
        <details class="roll-dice-details"><summary>Показать кубы</summary>${dice}</details>
      </div>`,
      rolls: test.rolls,
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  // ── Применение препарата ──────────────────────────────────────────────────
}
