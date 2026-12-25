// module/sheets/character/powers-faith-miracles.mjs — активация Чудес Веры (Книга Трона Revised, гл. VI).
import { rollIcon } from "../../constants/roll-icons.mjs";
import { applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { miracleMetaByName } from "../../helpers/toad-rules.mjs";
import {
  FAITH_NS,
  getFaithMiracleSpec,
  buildMiracleActiveEffectData,
  computeBlindingRadianceCorruptionDamage
} from "../../constants/faith-mechanics.mjs";
import {
  _resolveFaithTargets,
  _replaceActorFaithEffect,
  _removeFaithEffectsByPredicate
} from "./powers-faith.mjs";

/** Чудо Веры (Книга Трона Revised, гл. VI): 3 Круга, приоритет Очков Веры, 1/13ч III Круг, Изменение (W.b), 1 бесплатное/сцену. */
export async function activateFaithMiracle(sheet, item) {
  const sys = sheet.actor.system;
  if (item?.system?.specialization !== "Чудо Веры") return;
  if (!sys.hasTrueFaith) {
    ui.notifications.warn("Для Чуда Веры нужен трейт True Faith / Истинная Вера.");
    return;
  }
  if (sys.possessed) {
    ui.notifications.warn("Одержимый персонаж не способен творить Чудеса Веры.");
    return;
  }
  if (sheet.actor.getFlag?.("warhammer-dbc", "faithLocked")) {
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
  const spec = getFaithMiracleSpec(item.name);
  const circle = meta?.circle || spec?.circle || Number(item.system?.tier) || 1;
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
  const cd13 = sheet.actor.getFlag?.("warhammer-dbc", "miracle13h") || {};
  if ((meta?.cooldown13h || spec?.cooldown13h) && cd13[item.id]) {
    const okCd = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Ограничение III Круга (1 раз в 13 часов)", icon: "fa-solid fa-hourglass-half" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<p>Чудо III Круга <b>${esc(item.name)}</b> уже применялось в этом 13-часовом окне. Прошло ли 13 игровых часов (сбросить ограничение и призвать)?</p>`
    });
    if (!okCd) return;
  }
  // Книга Трона, гл. VII: счёт Чудес к Почитанию (1/сцену), Чудотворец Живого Святого (3/сессию, макс. 1 бесплатное/сцену).
  const saint = await import("../../loyalists/saint.mjs").then(m => m.miracleHook(sheet.actor, item, { commit: false })).catch(() => ({ free: false, notes: [], count: true, sceneId: "no-scene", flagUpdates: {} }));
  const faithVal = Math.max(0, Number(sys.faithPoints?.value) || 0);
  const fateVal = Math.max(0, Number(sys.fate?.value) || 0);
  if (!saint.free && faithVal < 1 && fateVal < 1) {
    ui.notifications.warn("Недостаточно Очков Веры и Очков Судьбы: требуется 1 Очко Веры (приоритетно) или 1 Очко Судьбы.");
    return;
  }
  const mupd = { ...(saint.flagUpdates || {}) };
  if (saint.count) {
    mupd["system.saintMiracles"] = (Number(sys.saintMiracles) || 0) + 1;
    mupd["flags.warhammer-dbc.saintMiracleScene"] = saint.sceneId || canvas?.scene?.id || "no-scene";
  }
  let spentText = saint.freeSource === "actOfFaith"
    ? "Без траты ресурса (Акт Веры — 1 бесплатное/сцену)."
    : "Без траты ресурса (Чудотворец — 1 бесплатное/сцену).";
  if (!saint.free) {
    if (faithVal >= 1) {
      mupd["system.faithPoints.value"] = faithVal - 1;
      spentText = `Потрачено <b>1 Очко Веры</b> (осталось ${faithVal - 1}/${sys.faithPoints?.max ?? 3}).`;
    } else {
      mupd["system.fate.value"] = fateVal - 1;
      spentText = `Очки Веры исчерпаны — потрачено <b>1 Очко Судьбы</b> (осталось ${fateVal - 1}/${sys.fate?.max ?? 0}).`;
    }
  }
  if (meta?.cooldown13h || spec?.cooldown13h) {
    mupd[`flags.warhammer-dbc.miracle13h.${item.id}`] = Date.now();
  }
  const isSustained = Boolean(meta?.sustained || spec?.sustained);
  let replacedNote = "";
  if (isSustained) {
    const prevSust = sheet.actor.getFlag?.("warhammer-dbc", "sustainedMiracle");
    if (prevSust && prevSust.id !== item.id) {
      replacedNote = `Предыдущее поддерживаемое Чудо «${esc(prevSust.name)}» прекращено (макс. 1 поддерживаемое).`;
    }
    await _removeFaithEffectsByPredicate(sheet.actor, ef => {
      const fm = ef.flags?.[FAITH_NS]?.faithMiracle;
      return Boolean(fm?.sustained && (!fm.casterId || fm.casterId === sheet.actor.id));
    });
    mupd["flags.warhammer-dbc.sustainedMiracle"] = { id: item.id, name: item.name, key: spec?.key || "" };
  }
  await sheet.actor.update(mupd);

  const wb = Math.max(1, Number(sys.characteristics?.wp?.bonus) || 0);
  const hasDivMin = sheet.actor.items.some(i => i.type === "talent" && /^Divine Ministration|Божественное Служение/i.test(i.name));
  const baseTargets = wb * (hasDivMin ? 2 : 1);
  const alliesOnly = Boolean(meta?.alliesOnly || spec?.alliesOnly);
  const targetInfo = /Изменение\s*\(W\.b\)/i.test(meta?.meta || item.system.benefit || "") || spec?.targetType === "changeWb"
    ? (alliesOnly
      ? `Охват Изменение (W.b): до <b>${baseTargets}</b> союзников (только союзники${hasDivMin ? ", удвоено Divine Ministration" : ""}; +${wb} за доп. Очко Веры/Судьбы).`
      : `Охват Изменение (W.b): сам верующий + до <b>${Math.max(0, baseTargets - 1)}</b> союзников (итого ${baseTargets}${hasDivMin ? ", удвоено Divine Ministration" : ""}; +${wb} за доп. Очко Веры/Судьбы).`)
    : "";

  const allRolls = [];
  const actionBlocks = [];

  if (spec?.type === "attack" && spec.key === "purgeTheUnclean") {
    const atk = spec.attack;
    const dmgRoll = await new Roll(atk.damageFormula).evaluate();
    allRolls.push(dmgRoll);
    actionBlocks.push(`
      <div class="roll-damage-section">
        <div class="roll-damage-label">Очищающее пламя (${esc(atk.range)}, E(Fl), Проб. ${atk.penetration} · Flame (1d10), Sanctified, Spray): <b>${dmgRoll.total}</b></div>
        <div class="roll-threshold" style="font-size:0.84em;">Психическое Дыхание: без Феноменов и без заклинивания при броске «9».</div>
        <button class="wh-apply-dmg-btn" type="button"
          data-damage="${dmgRoll.total}" data-penetration="${atk.penetration}"
          data-damage-type="${esc(atk.damageType)}" data-subtype="${esc(atk.subtype)}"
          data-hit-location="Торс" data-weapon-name="${esc(item.name)}"
          data-attacker="${esc(sheet.actor.name)}" data-sanctified="1"
          data-ignore-hand-shield="1" data-template="1"
          data-weapon-props="${esc(atk.weaponProps)}">
          Применить урон: ${dmgRoll.total} E(Fl) · Pen ${atk.penetration} (Sanctified)
        </button>
        <button class="wh-wprop-apply-btn" type="button"
          data-wp-key="flame" data-wp-label="${esc(atk.flameTest.label)}"
          data-wp-condition="burning" data-wp-test-char="ag" data-wp-test-mod="0"
          data-wp-rating="${esc(atk.flameTest.rating)}" data-wp-damage="${esc(atk.flameTest.damage)}">
          Огонь (1d10) — тест Ag+0 или Горение
        </button>
      </div>`);
  } else if (spec?.type === "attack" && spec.key === "blindingRadiance") {
    const atk = spec.attack;
    const bt = atk.blindingTest;
    const corBtns = [];
    for (const tok of [...(globalThis.game?.user?.targets ?? [])]) {
      const tActor = tok?.actor ?? tok?.document?.actor ?? null;
      if (!tActor) continue;
      const corRes = computeBlindingRadianceCorruptionDamage(tActor);
      if (!corRes.affected) continue;
      corBtns.push(`
        <button class="wh-apply-dmg-btn" type="button"
          data-damage="${corRes.damage}" data-penetration="0"
          data-damage-type="energy" data-hit-location="Торс"
          data-weapon-name="${esc(item.name)} (Cor &gt; 20)"
          data-attacker="${esc(sheet.actor.name)}" data-sanctified="1"
          data-unsoakable="1" data-ignore-armor="1" data-ignore-shield="1" data-blast="5">
          ${esc(tActor.name)} (Cor ${corRes.corruption}): ${corRes.damage} непогл. E урона (Sanctified)
        </button>`);
    }
    actionBlocks.push(`
      <div class="roll-wprop-effects">
        <div class="roll-section-head">Взрыв (5), Ослепляющее (1), Sanctified <span class="roll-head-hint">— выберите токен цели</span></div>
        <button class="wh-wprop-apply-btn" type="button"
          data-wp-key="blinding" data-wp-label="${esc(bt.label)}"
          data-wp-condition="blinded" data-wp-test-char="per" data-wp-test-mod="-10"
          data-wp-level-per-dop="1" data-wp-odd-dop="1" data-wp-rounds="1" data-wp-rating="1"
          data-wp-ignore-blinding-immune="1">
          Ослепляющее (1) — тест Per−10 (обычные фотовизоры не спасают)
        </button>
        ${corBtns.length
          ? `<div class="roll-damage-section">${corBtns.join("")}</div>`
          : `<div class="roll-threshold" style="font-size:0.84em;">Цели в области Blast (5) с <b>Cor &gt; 20</b> дополнительно получают <b>Cor.b</b> непоглощаемого <b>E</b> урона (Sanctified).</div>`}
      </div>`);
  } else if (spec?.type === "aura" && Array.isArray(spec.auraTests)) {
    const auraBtns = spec.auraTests.map(at => `
      <button class="wh-wprop-apply-btn" type="button"
        data-wp-key="${esc(at.key)}" data-wp-label="${esc(at.label)}"
        data-wp-test-char="${esc(at.char)}" data-wp-test-mod="${at.mod}"
        data-wp-level-per-dop="1" data-wp-rounds="1">
        ${esc(at.shortLabel)}
      </button>`).join("");
    actionBlocks.push(`
      <div class="roll-wprop-effects">
        <div class="roll-section-head">Аура W.b×5 м — подавление Командования на Провалы раундов</div>
        ${auraBtns}
      </div>`);
  } else if (spec?.type === "buff") {
    let durationRounds = null;
    if (spec.durationFormula) {
      const durRoll = await new Roll(spec.durationFormula).evaluate();
      allRolls.push(durRoll);
      durationRounds = Math.max(1, Number(durRoll.total) || 2);
    }
    let healRoll = null;
    if (spec.instantHeal?.healFormula) {
      healRoll = await new Roll(spec.instantHeal.healFormula).evaluate();
      allRolls.push(healRoll);
    }

    const { owned, unowned } = _resolveFaithTargets(sheet.actor, {
      maxTargets: baseTargets,
      alliesOnly,
      includeSelf: !alliesOnly
    });

    const aeData = buildMiracleActiveEffectData(item, spec, {
      casterId: sheet.actor.id,
      casterName: sheet.actor.name,
      casterUuid: sheet.actor.uuid || "",
      durationRounds,
      combat: globalThis.game?.combat ?? null
    });

    const appliedNames = [];
    const instantNotes = [];
    for (const target of owned) {
      if (spec.instantCleanse) {
        const cUpd = {};
        for (const ck of (spec.instantCleanse.clearConditions || [])) {
          cUpd[`system.conditions.${ck}`] = false;
        }
        for (const [rk, rv] of Object.entries(spec.instantCleanse.resetFields || {})) {
          cUpd[`system.conditions.${rk}`] = rv;
        }
        if (Object.keys(cUpd).length && typeof target.update === "function") {
          await target.update(cUpd);
          instantNotes.push(`${esc(target.name)}: сняты Оглушение и Ступор`);
        }
      }
      if (spec.instantHeal && healRoll) {
        const curW = Number(target.system?.wounds?.value) || 0;
        const maxW = Number(target.system?.wounds?.max) || 0;
        const healAmt = Math.max(0, Number(healRoll.total) || 0);
        const nextW = maxW > 0 ? Math.min(maxW, curW + healAmt) : (curW + healAmt);
        const hUpd = {
          "system.wounds.critical": 0, "system.wounds.value": nextW,
          "flags.warhammer-dbc.piercingImpaled": [], "flags.warhammer-dbc.cripplingRating": 0,
          "flags.warhammer-dbc.cripplingDamageType": "", "flags.warhammer-dbc.cripplingLocation": ""
        };
        for (const ck of (spec.instantHeal.clearConditions || [])) {
          hUpd[`system.conditions.${ck}`] = false;
        }
        for (const [rk, rv] of Object.entries(spec.instantHeal.resetFields || {})) {
          hUpd[`system.conditions.${rk}`] = rv;
        }
        if (typeof target.update === "function") {
          await target.update(hUpd);
          instantNotes.push(`${esc(target.name)}: Крит → 0, +${healAmt} Ран (${curW} → ${nextW}${maxW ? `/${maxW}` : ""}), сняты Кровотечение/Crippling/Piercing/Оглушение/Ступор`);
        }
      }
      await _replaceActorFaithEffect(target, aeData, ef => ef.flags?.[FAITH_NS]?.faithMiracle?.key === spec.key);
      appliedNames.push(target.name || "Цель");
    }

    if (durationRounds) {
      actionBlocks.push(`<div class="roll-threshold">Длительность (${esc(spec.durationFormula)}): <b>${durationRounds}</b> раунд(ов). По окончании: <b>+${spec.fatigueOnEnd || 3} Усталости</b> (не снимается Чудесами до конца сцены).</div>`);
    }
    if (instantNotes.length) {
      actionBlocks.push(`<div class="roll-threshold">${instantNotes.join("<br>")}</div>`);
    }
    if (appliedNames.length) {
      actionBlocks.push(`<div class="roll-threshold">✨ Эффект наложен: <b>${esc(appliedNames.join(", "))}</b>.</div>`);
    } else if (alliesOnly && !unowned.length) {
      actionBlocks.push(`<div class="roll-threshold" style="color:var(--wh-warn, #f2b84b);">Отметьте союзные токены (T) перед призывом — это Чудо действует только на союзников (не на самого верующего).</div>`);
    }
    if (unowned.length) {
      actionBlocks.push(`<div class="roll-threshold" style="opacity:.9;">ГМ / владелец токена: примените эффект «<b>${esc(item.name)}</b>» к целям: <b>${esc(unowned.map(u => u.name || "Союзник").join(", "))}</b>.</div>`);
    }
    if (spec.dispelTest) {
      actionBlocks.push(`
        <div class="roll-wprop-effects">
          <div class="roll-section-head">Щит Веры — Развеивание не-атакующей психосилы (1× на силу, без Реакции)</div>
          <button class="wh-psy-oppose-btn" type="button"
            data-char="${esc(spec.dispelTest.char)}" data-mod="${spec.dispelTest.mod}"
            data-power="${esc(spec.dispelTest.label)}" data-is-psy="1" data-faith-dispel="1"
            data-deg="prompt" data-threshold="0" data-safe="1">
            Пройти встречный тест W+${spec.dispelTest.mod} (выберите цель или верующего)
          </button>
        </div>`);
    }
  }

  const diceHtml = allRolls.length
    ? `<details class="roll-dice-details"><summary>${rollIcon("chart", "#e5c76b")}Показать кубы</summary>${(await Promise.all(allRolls.map(r => r.render()))).join("")}</details>`
    : "";
  const circleRom = circle === 1 ? "I" : circle === 2 ? "II" : "III";
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: sheet.actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("spark", "#e5c76b")}Чудо Веры (${circleRom} Круг): ${esc(item.name)}</div>
      <div class="roll-threshold">${spentText} Это не психосила: PR, манифестация и Феномены не используются.</div>
      ${targetInfo ? `<div class="roll-threshold">${targetInfo}</div>` : ""}
      ${replacedNote ? `<div class="roll-threshold" style="opacity:.85">${replacedNote}</div>` : ""}
      ${actionBlocks.join("")}
      ${(saint.notes || []).filter(n => !/^Чудотворец/.test(n)).map(n => `<div class="roll-threshold" style="color:#e5c76b">${n}</div>`).join("")}
      <div class="roll-threshold">${esc(item.system.benefit || item.system.description || spec?.note || "")}</div>
      ${diceHtml}
    </div>`,
    ...(allRolls.length ? { rolls: allRolls, sound: CONFIG.sounds.dice } : {})
  }, chatMode()));
}
