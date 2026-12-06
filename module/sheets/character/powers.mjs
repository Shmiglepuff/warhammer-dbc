// module/sheets/character/powers.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { ironModForQuality, leastQuality } from "../../constants/implant-mechanics.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { SKILLS_DEF } from "../../constants/skills.mjs";
import { techMeta } from "../../constants/tech-header.mjs";
import { techIcon } from "../../constants/tech-icons.mjs";
import { evalTest, rollTest, testNotes, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { _resolveCharFormula } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";

export class PowerMixin {
  /** Применение Силы навигатора: простой тест характеристики (без Феноменов/Прорывов). */
  async _activateNavigatorPower(item) {
    const sys     = item.system;
    const charKey = sys.testChar || "wp";
    const meta    = CHARACTERISTICS[charKey];
    const charVal = this.actor.system.characteristics[charKey]?.total ?? 0;
    const fatigue = this._getFatiguePenalty(charKey);
    const eff     = charVal + (sys.testMod || 0) + fatigue;

    const roll    = await new Roll("1d100").evaluate();
    const rv      = roll.total;
    // Общий тест (стр. 25): 1–5 / 96+ — крит., Предел ≤0 — провал; Unnatural — +½X Успехов.
    const _t      = evalTest(rv, eff, testOpts(this.actor, charKey));
    const success = _t.success;
    const deg     = _t.deg;
    const rollMode = chatMode();
    const allRolls = [roll];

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
            <div class="roll-damage-label">Урон (${dt}, Проб. ${pen}): <b>${dmgRoll.total}</b></div>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${dmgRoll.total}" data-penetration="${pen}"
              data-damage-type="${sys.damageType}" data-hit-location="Торс"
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
          ${sys.powerKind ? `<div class="roll-threshold" style="font-size:0.85em;">${sys.powerKind}</div>` : ""}
          <div class="roll-threshold">
            ${meta?.abbr ?? charKey}: <b>${charVal}</b>${sys.testMod ? ` ${sys.testMod >= 0 ? "+" : ""}${sys.testMod}` : ""}${fatigue ? ` 😓 ${fatigue}` : ""} → Порог: <b>${eff}</b>${sys.opposed ? " <span style='font-size:0.85em;'>(встречный — цель бросает свою хар-ку)</span>" : ""}
          </div>
          ${sys.range ? `<div class="roll-threshold" style="font-size:0.85em;">Дальность: <b>${sys.range}</b></div>` : ""}
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">
            ${success
              ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
              : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`}
          </div>
          ${dmgSection}
          ${sys.effect ? `<div class="roll-threshold">${sys.effect}</div>` : ""}
          <div class="roll-threshold" style="font-size:0.78em;color:var(--cog-phos-dim, #9fc2b0);">Навигатор не бросает по таблицам Феноменов и Прорывов Варпа.</div>
          <details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${dice}</details>
        </div>`,
      rolls: allRolls,
      sound: CONFIG.sounds.dice
    }, rollMode));
  }

  /** Активация Техночуда: Когниция + Энергия + тест Tech-Use (Ментальное) + урон. */
  async _activateTechMiracle(item) {
    const sys      = item.system;
    const cogCost  = sys.cognitionCost || 0;
    let   enCost   = sys.energyCost || 0;
    const cog      = this.actor.system.cognition || { value: 0, max: 0 };
    const en       = this.actor.system.energy || { value: 0, max: 0 };

    if (cogCost > (cog.value || 0)) {
      ui.notifications.warn(`Недостаточно Когниции: нужно ${cogCost}, есть ${cog.value || 0}.`);
      return;
    }

    // Поля Железа/доп. Типов могут быть пустыми у чудес из библиотеки — тогда
    // значения берутся из шапки текста («[Железо: … · Тип: …]»), см. techMeta.
    const meta = techMeta(sys);

    // ── Славословие: требует предварительной компиляции (X×5 минут) ──────────
    const isSlavo = meta.isSlavo;
    if (isSlavo && !sys.compiled) {
      const x = meta.slavoX || 1;
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: `
          <div class="wh-roll-result">
            <div class="roll-header">${rollIcon("chart","#8fd0ff")}Компиляция Славословия: ${esc(item.name)}</div>
            <div class="roll-threshold">Требуется компиляция <b>${x}×5 = ${x * 5}</b> минут. Держится как Процесс с Ценой ½X = <b>${Math.ceil(x / 2)}</b> Когниции.</div>
            <div class="roll-outcome"><span class="roll-success">Отметьте «Скомпилировано» на листе техночуда, затем активируйте.</span></div>
          </div>`
      }, chatMode()));
      return;
    }

    // ── Железо (Технофокусы): наименее качественный из установленных ─────────
    // Poor −10 / Good +5 / Best +10 к тесту и к I.b в формулах. Если требуемый
    // имплант не установлен — Техночудо нельзя использовать.
    const QLABEL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q" };
    let ironMod = 0, ironLine = "", ironIbDelta = 0;
    const ironReqRaw = meta.iron;
    if (ironReqRaw) {
      const reqs    = ironReqRaw.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
      // Железо — любой установленный имплант с таким названием (и Технофокусы).
      const focus   = [
        ...this.actor.items.filter(i => i.type === "implant" && i.getFlag("warhammer-dbc", "installed"))
          .map(i => ({ name: i.name, quality: i.system.quality || "common" })),
        ...(this.actor.system.techFocus || [])
      ];
      const matched = [], missing = [];
      for (const req of reqs) {
        const rl  = req.toLowerCase();
        const hit = focus.find(f => {
          const fl = f.name.toLowerCase();
          return fl.includes(rl) || fl.split("/").some(p => p.trim() && rl.includes(p.trim()));
        });
        if (hit) matched.push(hit); else missing.push(req);
      }
      if (missing.length) {
        ui.notifications.warn(`Нет нужного Железа (Технофокуса): ${missing.join(", ")}. Техночудо нельзя использовать без него.`);
        return;
      }
      const worstQ = leastQuality(matched.map(m => m.quality)) || "common";
      ironMod      = ironModForQuality(worstQ);
      // Качество Железа влияет на Int в формулах (стр. 368: Good +5 может сдвинуть I.b на +1 при Int x5–x9)
      const intTot = this.actor.system.characteristics?.int?.total ?? 0;
      ironIbDelta  = Math.floor((intTot + ironMod) / 10) - Math.floor(intTot / 10);
      ironLine     = `Железо (${matched.map(m => `${m.name.split("/")[0].trim()} ${QLABEL[m.quality]}`).join(", ")}) → тест ${ironMod >= 0 ? "+" : ""}${ironMod}${ironIbDelta ? `, I.b ${ironIbDelta > 0 ? "+" : ""}${ironIbDelta}` : ""}`;
    }

    const skKey      = sys.testSkill || "techUse";
    const skillDef   = SKILLS_DEF[skKey];
    const skillLabel = skillDef?.label ?? "Tech-Use";
    const sk         = this.actor.system.skills?.[skKey];
    const base       = sk?.total ?? -20;
    const fatigue    = this._getFatiguePenalty(skillDef?.char ?? "int");
    const testMod    = sys.testMod || 0;
    const eff        = base + fatigue + testMod + ironMod;
    const allRolls   = [];

    // ── Компенсатор (X): тест Т−(10×X) снижает цену в ⚡ на 1 за Успех ─────────
    // Мод. Качества Железа НЕ применяется. Бонус имплантов (Печь/Инферния/Solar) + Обескровливание.
    let compLine = "";
    let compX = sys.miracleType === "compensator" ? (sys.rating || 0) : 0;
    const compExtra = meta.extraTypes.find(e => e.type === "compensator");
    if (compExtra) compX = Math.max(compX, compExtra.x || 0);
    if (compX > 0 && enCost > 0) {
      const compBonus = this.actor.system.techCompBonus || 0;
      const tTot   = this.actor.system.characteristics?.t?.total ?? 0;
      const haemPen = -5 * (Number(this.actor.system.conditions?.haemorrhagingLevel) || 0);
      const compTh = tTot - 10 * compX + compBonus + haemPen;
      const cRoll  = await new Roll("1d100").evaluate();
      allRolls.push(cRoll);
      const { success: cSucc, deg: cDeg } = evalTest(cRoll.total, compTh, testOpts(this.actor, "t"));
      const reduce = cSucc ? Math.min(enCost, cDeg) : 0;
      const enBefore = enCost;
      enCost = Math.max(0, enCost - reduce);
      compLine = `Компенсатор (X${compX}): T−${10 * compX}${compBonus ? ` +${compBonus}` : ""}${haemPen ? ` ${haemPen} (об.)` : ""} → Порог ${compTh}, бросок ${cRoll.total} → `
        + (cSucc ? `−${reduce} ⚡ (${enBefore}→${enCost})` : `Провал, цена ${enCost} ⚡`);
    }

    // Проверка Энергии — после снижения Компенсатором, до основного теста.
    // Стр. 367: нехватку Энергии можно оплатить Усталостью (1 Усталость за 1 ⚡).
    let fatigueForEn = 0;
    const curEn = en.value || 0;
    if (enCost > curEn) {
      const shortfall = enCost - curEn;
      const payFat = await foundry.applications.api.DialogV2.confirm({
        window: { title: `Недостаточно Энергии — ${item.name}` },
        classes: ["warhammer-dbc", "wh-holo"],
        rejectClose: false,
        content: `<p>Требуется <b>${enCost} ⚡</b>, в Катушке Потенции только <b>${curEn} ⚡</b> (не хватает ${shortfall}).</p>
          <p>Покрыть нехватку <b>+${shortfall} Усталостью</b> (1 Усталость = 1 ⚡ при срабатывании)?</p>`,
        yes: { label: `Оплатить +${shortfall} Усталостью` },
        no:  { label: "Отмена" }
      });
      if (!payFat) return;
      fatigueForEn = shortfall;
    }

    // ── Основной тест активации ──────────────────────────────────────────────
    const roll    = await new Roll("1d100").evaluate();
    allRolls.push(roll);
    const rv      = roll.total;
    // Общий тест (стр. 25): 1–5 / 96+ — крит., Предел ≤0 — провал; Unnatural характеристики навыка.
    const _t      = evalTest(rv, eff, testOpts(this.actor, skillDef?.char ?? "int"));
    const success = _t.success;
    const deg     = _t.deg;

    // Трата ресурсов: Когниция ⚙ — всегда (до теста), Энергия ⚡ — при Успехе
    // (для Таинств Криптеков из Liber Noctis ⚡ тратится всегда до теста, а провал даёт +1 Безумие).
    const isCryptekRite = /Таинства Криптеков/i.test(String(sys.subtype || ""));
    const enSpent = (enCost > 0 && (success || isCryptekRite));
    const resUpd = {};
    if (cogCost > 0) resUpd["system.cognition.value"] = Math.max(0, (cog.value || 0) - cogCost);
    if (enSpent) resUpd["system.energy.value"] = Math.max(0, curEn - (enCost - fatigueForEn));
    let cryptekFailNote = "";
    if (isCryptekRite && !success) {
      const curIns = Number(this.actor.system.insanity?.value) || 0;
      resUpd["system.insanity.value"] = curIns + 1;
      cryptekFailNote = `<div class="roll-threshold" style="color:#ff8a80">Таинство Криптеков (Украденные обряды): энергия потрачена, провал даёт <b>+1 Безумие</b> (${curIns} → ${curIns + 1}).</div>`;
    }
    if (Object.keys(resUpd).length) await this.actor.update(resUpd);
    let fatPayNote = "";
    if (enSpent && fatigueForEn > 0) {
      const { addFatigue } = await import("../../combat/fatigue.mjs");
      const fRes = await addFatigue(this.actor, fatigueForEn);
      fatPayNote = `<div class="roll-threshold" style="color:#ffb84d;">Оплата энергии Усталостью: <b>+${fatigueForEn} Усталости</b> (${fRes.val}/${fRes.thr}${fRes.ko ? " — потеря сознания!" : ""}).</div>`;
    }

    // Славословие: при успехе компиляция расходуется (одноразово)
    if (isSlavo && success) await item.update({ "system.compiled": false });

    // Урон (если задан и активация удалась)
    let dmgSection = "";
    if (success && sys.damage) {
      // Качество Железа модифицирует I.b в формулах эффектов/дальности.
      let chars = this.actor.system.characteristics;
      if (ironIbDelta && chars?.int) {
        chars = foundry.utils.deepClone(chars);
        chars.int.bonus = (chars.int.bonus || 0) + ironIbDelta;
      }
      const f = _resolveCharFormula(String(sys.damage).replace(/\bX\b/gi, sys.rating || 0), chars, this.actor.system.corruptionBonus ?? 0);
      try {
        const dmgRoll = await new Roll(f).evaluate();
        allRolls.push(dmgRoll);
        const dt  = DAMAGE_TYPES[sys.damageType] || sys.damageType;
        const pen = sys.penetration || 0;
        dmgSection = `
          <div class="roll-damage-section">
            <div class="roll-damage-label">Урон (${dt}, Проб. ${pen}): <b>${dmgRoll.total}</b></div>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${dmgRoll.total}" data-penetration="${pen}"
              data-damage-type="${sys.damageType}" data-hit-location="Торс"
              data-weapon-name="${esc(item.name)}" data-attacker="${esc(this.actor.name)}">
              Применить урон: ${dmgRoll.total} → Торс
            </button>
          </div>`;
      } catch(e) { ui.notifications.warn(`Не удалось бросить урон: ${sys.damage}`); console.error(e); }
    }

    const cogIco = techIcon("cognition");
    const enIco  = techIcon("energy");
    const costLine = [
      cogCost ? `${cogIco} Когниция −<b>${cogCost}</b>` : "",
      enSpent ? `${enIco} Энергия −<b>${enCost - fatigueForEn}</b>${fatigueForEn ? ` (+${fatigueForEn} Уст.)` : ""}` : (enCost ? `${enIco} Энергия не потрачена (сбой)` : ""),
      (sys.sustained && sys.sustainCost) ? `Поддержание ${sys.sustainCost} ${cogIco}/Ход` : ""
    ].filter(Boolean).join(" | ");

    const rollMode = chatMode();
    const techDice = (await Promise.all(allRolls.map(r => r.render()))).join("");
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("gear","#8fd0ff")}Техночудо: ${esc(item.name)}</div>
          <div class="roll-threshold">
            ${skillLabel}: <b>${base}</b>${testMod !== 0 ? ` ${testMod >= 0 ? "+" : ""}${testMod}` : ""}${fatigue !== 0 ? ` 😓 ${fatigue}` : ""} → Порог: <b>${eff}</b>
          </div>
          ${ironLine ? `<div class="roll-threshold" style="font-size:0.85em;">${ironLine}</div>` : ""}
          ${compLine ? `<div class="roll-threshold" style="font-size:0.85em;">${compLine}</div>` : ""}
          ${costLine ? `<div class="roll-threshold">${costLine}</div>` : ""}
          ${fatPayNote}
          ${sys.range ? `<div class="roll-threshold" style="font-size:0.85em;">Дальность: <b>${sys.range}</b></div>` : ""}
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">
            ${success
              ? `<span class="roll-success">Активировано — ${deg} ${_degWord(deg)}</span>`
              : `<span class="roll-failure">Сбой — ${deg} ${_degWord(deg)}</span>`}
          </div>
          ${dmgSection}
          ${cryptekFailNote}
          ${meta.body ? `<div class="roll-threshold">${meta.body}</div>` : ""}
          <details class="roll-dice-details"><summary>${rollIcon("chart","#8fd0ff")}Показать кубы</summary>${techDice}</details>
        </div>`,
      rolls: allRolls,
      sound: CONFIG.sounds.dice
    }, rollMode));
  }

  // ── Генерация Когниции/Энергии от имплантов Кибернетики Механикум ──────────
  async _techGenResource(item, { res, amount, fromCognition }) {
    if (!item) return;
    const QL   = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q" };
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
    const pretty = msg.replace(/⚙/g, techIcon("cognition")).replace(/⚡/g, techIcon("energy"));
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${techIcon("energy")} Энергосистема Механикум</div><div class="roll-threshold">${pretty}</div></div>`
    }, chatMode()));
  }

  /** Чудо Веры: не манифестация; тратит Судьбу и не вызывает Феноменов. */
  async _activateFaithMiracle(item) {
    const sys = this.actor.system;
    if (item?.system?.specialization !== "Чудо Веры") return;
    if (!sys.hasTrueFaith) {
      ui.notifications.warn("Для Чуда Веры нужен трейт True Faith / Истинная Вера.");
      return;
    }
    if ((sys.corruption?.value || 0) > 20) {
      ui.notifications.warn("Чудеса Веры недоступны при Порче выше 20.");
      return;
    }
    if (sys.conditions?.nullField) {
      ui.notifications.warn("Персонаж находится в нуль-поле и не может творить Чудеса.");
      return;
    }
    // Книга Трона, гл. VII: счёт Чудес к Почитанию, Чудотворец Живого Святого.
    const saint = await import("../../loyalists/saint.mjs").then(m => m.miracleHook(this.actor, item)).catch(() => ({ free: false, notes: [] }));
    if (!saint.free && (sys.fate?.value || 0) < 1) {
      ui.notifications.warn("Недостаточно Очков Судьбы: требуется 1.");
      return;
    }
    const mupd = { "system.saintMiracles": (Number(sys.saintMiracles) || 0) + 1 };
    if (!saint.free) mupd["system.fate.value"] = sys.fate.value - 1;
    await this.actor.update(mupd);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("spark", "#e5c76b")}Чудо Веры: ${esc(item.name)}</div>
        <div class="roll-threshold"><b>${saint.free ? "Без траты Очка Судьбы (Чудотворец)." : "1 Очко Судьбы потрачено."}</b> Это не психосила: PR, манифестация и Феномены не используются.</div>
        ${(saint.notes || []).filter(n => !/^Чудотворец/.test(n)).map(n => `<div class="roll-threshold" style="color:#e5c76b">${n}</div>`).join("")}
        <div class="roll-threshold">${item.system.benefit || item.system.description || ""}</div>
      </div>`
    }, chatMode()));
  }

  /** Молитва Воодушевления: Common Lore (Imperial Creed)+0, без ресурсов. */
  async _activateFaithPrayer(item) {
    if (item?.system?.specialization !== "Молитва Воодушевления") return;
    const sys = this.actor.system;
    const lore = (sys.groupSkills?.commonLore || []).find(e =>
      /imperial creed|имперск(?:ий|ого)\s+(?:культ|вер)/i.test(String(e.specialty || "")));
    if (!lore) {
      ui.notifications.warn("Для чтения Молитвы нужен Common Lore (Imperial Creed).");
      return;
    }
    const tradition = sys.imperialFaith?.traditionKey || "";
    const missionary = tradition === "missionary";
    const charKey = missionary ? "fel" : "int";
    const skillLabel = missionary ? "Charm (Миссионерский Путь)" : "Common Lore (Imperial Creed)+0";
    const base = missionary ? (sys.skills?.charm?.total ?? -20) : (lore.total ?? -20);
    const fatigue = this._getFatiguePenalty(charKey);
    const hasSacredText = this.actor.items.some(i => /Священный Текст|Священное Писание|Sacred Text/i.test(i.name));
    const sacredMod = hasSacredText ? 10 : 0;
    const threshold = base + fatigue + sacredMod;
    const test = await rollTest(threshold, testOpts(this.actor, charKey));
    const fb = sys.characteristics?.fel?.bonus || 0;
    const extraAllies = tradition === "orthodoxy" ? 2 : 0;
    const allies = test.success ? fb + Math.floor(test.deg / 2) + extraAllies : 0;
    const sceneId = canvas?.scene?.id || "no-scene";
    const saint = tradition === "saints" && sys.imperialFaith?.patronSaint
      && this.actor.getFlag("warhammer-dbc", "faithSaintScene") !== sceneId;
    // Покровитель добавляет +1 раунд сверх базового лимита 5 (гл. VI).
    const rounds = test.success ? Math.min(5, 1 + test.deg) + (saint ? 1 : 0) : 0;
    if (test.success && saint) await this.actor.setFlag("warhammer-dbc", "faithSaintScene", sceneId);
    // Одна поддерживаемая Молитва: новая сразу заменяет прежнюю (глава VI).
    if (test.success) await this.actor.setFlag("warhammer-dbc", "activePrayer", { id: item.id, rounds, allies });
    const actionNote = tradition === "crusade" && /Гимн Крестового Похода/i.test(item.name)
      ? `<div class="roll-threshold">Путь Крестового Похода: чтение занимает <b>полудействие</b>.</div>` : "";
    const dice = await test.roll.render();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("chart", "#e5c76b")}Молитва: ${esc(item.name)}</div>
        ${item.system.notes ? `<div class="roll-threshold"><i>${item.system.notes}</i></div>` : ""}
        <div class="roll-threshold">${skillLabel}${sacredMod ? ` · Священный Текст +${sacredMod}` : ""}${fatigue ? ` · Усталость ${fatigue}` : ""} → Предел <b>${threshold}</b>; бросок <b>${test.roll.total}</b></div>
        <div class="roll-outcome">${test.success
          ? `<span class="roll-success">Успех — ${test.deg} ${_degWord(test.deg)}</span>`
          : `<span class="roll-failure">Провал — ${test.deg} ${_degWord(test.deg)}</span>`}</div>
        ${testNotes(test)}${actionNote}
        ${test.success
          ? `<div class="roll-threshold">Цели: читающий и до <b>${allies}</b> союзников (F.b ${fb} + 1 за каждые 2 Успеха${extraAllies ? " + 2 от Ортодоксии" : ""}). Длительность: <b>${rounds}</b> раунд(ов)${saint ? `, включая +1 от покровителя «${sys.imperialFaith.patronSaint}»` : ""}.</div><div class="roll-threshold">${item.system.benefit || ""}</div>`
          : `<div class="roll-threshold">Эффекта нет.${test.deg >= 3 ? " При 3+ Провалах эту Молитву нельзя повторить в этой сцене." : ""}</div>`}
        <details class="roll-dice-details"><summary>Показать кубы</summary>${dice}</details>
      </div>`,
      rolls: test.rolls,
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  // ── Применение препарата ──────────────────────────────────────────────────
}
