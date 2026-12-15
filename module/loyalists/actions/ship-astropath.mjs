// module/loyalists/actions/ship-astropath.mjs
// Автоматизация кнопок элитного архетипа «Корабельный Астропат».
import { esc } from "../../helpers/html.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { SYS } from "../shared.mjs";
import {
  DialogV2, actorSkillThreshold, addFatigue, bprOf, charBonus, hasTalent,
  postEngineCard, rollD100, setChargeSlot
} from "./shared.mjs";

export async function actShipGellarSong(actor, engine, spend, opts = {}) {
  const bpr = bprOf(actor);
  const senseRange = bpr * 15;
  const hasScent = hasTalent(actor, /Daemon\s+Scent|Чуткость\s+к\s+Скверне/i);
  const hasWhisper = hasTalent(actor, /Gellar\s+Whisper|Шёпот\s+Геллера/i);

  let mode = opts.mode || "";
  let mod = Number(opts.mod) || 0;
  let onShipScent = Boolean(opts.onShipScent);
  if (!mode && DialogV2()) {
    const buttons = [
      { action: "sense", label: "Тревога / Прокол Завесы", icon: "fa-solid fa-radar", default: true, callback: (_e, _b, d) => ({ mode: "sense", mod: Number(d.element.querySelector('[name="mod"]')?.value) || 0, scent: Boolean(d.element.querySelector('[name="scent"]')?.checked) }) },
      { action: "whisper", label: "Шёпот Геллера (+2 Уст.)", icon: "fa-solid fa-shield-halved", callback: () => ({ mode: "whisper" }) },
      { action: "cancel", label: "Отмена" }
    ];
    const res = await DialogV2().wait({
      window: { title: "Песнь Поля Геллера", icon: "fa-solid fa-satellite-dish" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p><b>Прокол Завесы:</b> тест Psyniscience <b>+10</b> (дальность <b>${senseRange} м</b>). За 1 Раунд до пробоя — тревога (нет Врасплох), <b>+1 Инициатива</b>, вдвое меньше Безумия от Варпа.</p>
        <div class="loy-row"><label>Доп. модификатор:</label><input type="number" name="mod" value="0" style="width:70px"/></div>
        ${hasScent ? `<label class="loy-chk"><input type="checkbox" name="scent" checked/> Чуткость к Скверне (на корабле / в Локусе: +20 вместо +10)</label>` : ""}
        <p style="opacity:.82"><i>Шёпот Геллера${hasWhisper ? " (талант изучен)" : ""}: +2 Усталости → сдвинуть событие Варпа на ±1 строку или укрепить барьер в ${bpr * 5} м.</i></p>
      </div>`,
      buttons
    });
    if (!res || res === "cancel" || !res.mode) return { cancelled: true };
    mode = res.mode; mod = res.mod || 0; onShipScent = Boolean(res.scent);
  }
  if (mode === "whisper") {
    const fat = await addFatigue(actor, 2);
    await postEngineCard(actor, engine, "Шёпот Поля Геллера", [
      `Усталость: <b>${fat.before} → ${fat.after} / ${fat.max}</b>${fat.collapsed ? ` <span class="roll-failure">(Потеря сознания!)</span>` : ""}.`,
      `Астропат стабилизирует Поле Геллера: сдвиг события Варпа на <b>±1 строку</b> либо укрепление барьера в радиусе <b>${bpr * 5} м</b>.`
    ], { footer: esc(engine.trait) });
    return { mode: "whisper", fatigue: fat };
  }
  const bonus = (hasScent && onShipScent) ? 20 : 10;
  const thr = actorSkillThreshold(actor, "psyniscience", "per") + bonus + mod + evaluateFatiguePenalty(actor, "per").penalty;
  const r = await rollD100();
  const ev = evalTest(r.total, thr, testOpts(actor, "per"));
  await postEngineCard(actor, engine, "Песнь Поля Геллера", [
    `Тест Psyniscience (+${bonus}${mod ? `${mod > 0 ? `+${mod}` : mod}` : ""}, порог ${thr}): <b>${r.total}</b> — ${ev.success ? `<span class="roll-success">Успех (+${ev.deg})</span>` : `<span class="roll-failure">Провал (−${ev.deg})</span>`}.`,
    ev.success
      ? `Прокол Завесы / пробой Поля Геллера замечен в радиусе <b>${senseRange} м</b>: <b>тревога за 1 Раунд</b> (нет Врасплох), <b>+1 Инициатива</b>, Безумие от Варпа вдвое меньше.`
      : `Песнь Поля не выявила скрытых проколов в радиусе ${senseRange} м.`
  ], { rolls: [r], footer: esc(engine.trait) });
  return { mode: "sense", ev, bonus };
}

export async function actShipNavigatorAttune(actor, engine, spend, opts = {}) {
  const maxL = Math.max(1, charBonus(actor, "per"));
  const raw = actor.getFlag?.(SYS, "shipLocus");
  const curL = raw === undefined || raw === null ? maxL : Math.max(0, Math.min(maxL, Number(raw) || 0));

  let mode = opts.mode || "";
  let spendN = Number(opts.spendN) || Math.min(2, Math.max(1, curL));
  if (!mode && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Сонастройка с Навигатором", icon: "fa-solid fa-compass" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p><b>Транс Навигатора:</b> пассивно +10 к Navigation (Warp) и <b>1/переход переброс</b> ценой <b>+1 Усталости</b> Астропата.</p>
        <p><b>Корабельный Psychic Locus:</b> доступно <b>${curL} / ${maxL}</b> Успехов (P.b). Каждый потраченный Успех снижает бросок Феноменов на <b>−5</b>.</p>
        <div class="loy-row"><label>Потратить Успехов Локуса:</label><input type="number" name="n" value="${Math.min(2, Math.max(1, curL))}" min="1" max="${Math.max(1, curL)}" style="width:70px"/></div>
      </div>`,
      buttons: [
        { action: "locus", label: `Разрядить Локус (${curL}/${maxL})`, icon: "fa-solid fa-sparkles", default: curL > 0, callback: (_e, _b, d) => ({ mode: "locus", n: Math.max(1, Number(d.element.querySelector('[name="n"]')?.value) || 1) }) },
        { action: "trance", label: "Транс Навигатора (+1 Уст.)", icon: "fa-solid fa-route", default: curL === 0, callback: () => ({ mode: "trance" }) },
        { action: "refill", label: "Восстановить Локус", icon: "fa-solid fa-rotate", callback: () => ({ mode: "refill" }) },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel" || !res.mode) return { cancelled: true };
    mode = res.mode;
    if (res.n) spendN = res.n;
  }
  if (mode === "refill") {
    await actor.setFlag(SYS, "shipLocus", maxL);
    await postEngineCard(actor, engine, "Корабельный Psychic Locus", [
      `Запас Psychic Locus восстановлен до <b>${maxL} / ${maxL}</b> (P.b).`
    ], { footer: esc(engine.trait) });
    return { mode: "refill", shipLocus: maxL };
  }
  if (mode === "trance") {
    const fat = await addFatigue(actor, 1);
    await postEngineCard(actor, engine, "Сонастройка — Транс Навигатора", [
      `Усталость Астропата: <b>${fat.before} → ${fat.after} / ${fat.max}</b>.`,
      `Навигатор получает <b>переброс Navigation (Warp)</b> на этот переход (плюс пассивный бонус <b>+10</b>).`
    ], { footer: `${esc(engine.trait)} · 1/переход.` });
    return { mode: "trance", fatigue: fat };
  }
  if (curL <= 0) {
    globalThis.ui?.notifications?.warn?.("Запас Корабельного Psychic Locus исчерпан (0). Восстановите запас.");
    return { blocked: "emptyLocus" };
  }
  const used = Math.max(1, Math.min(curL, spendN));
  const nextL = curL - used;
  const phenMod = -(used * 5);
  await actor.setFlag(SYS, "shipLocus", nextL);
  await setChargeSlot(actor, "psy", { psyPhen: phenMod }, `Psychic Locus (${phenMod} Фен.)`, engine.id);
  await postEngineCard(actor, engine, "Корабельный Psychic Locus", [
    `Потрачено Успехов Локуса: <b>${used}</b> (осталось <b>${nextL} / ${maxL}</b>).`,
    `Заряд на следующую манифестацию: <b>${phenMod} к броску Феноменов</b>.`
  ], { footer: esc(engine.trait) });
  return { mode: "locus", used, shipLocus: nextL, phenMod };
}

export async function actShipVoidBearing(actor, engine, spend, opts = {}) {
  const rangeKm = bprOf(actor) * 5;
  let mod = Number(opts.mod) || 0;
  let landmark = String(opts.landmark || "").trim();
  if (!opts.confirm && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Пеленг Глубокой Пустоты", icon: "fa-solid fa-location-crosshairs" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p><b>Высадочный Пеленг</b> (1 мин / Полное действие, дальность <b>${rangeKm} км</b>): тест <b>Psyniscience+0</b> берёт курс на ориентир и даёт отряду <b>+10 Navigation (Surface/Stellar)</b>.</p>
        <div class="loy-row"><label>Ориентир (необяз.):</label><input type="text" name="lm" placeholder="посадочный маяк / корабль"/></div>
        <div class="loy-row"><label>Модификатор:</label><input type="number" name="mod" value="0" style="width:70px"/></div>
      </div>`,
      buttons: [
        { action: "roll", label: "Взять пеленг", icon: "fa-solid fa-compass", default: true, callback: (_e, _b, d) => ({ ok: true, mod: Number(d.element.querySelector('[name="mod"]')?.value) || 0, lm: String(d.element.querySelector('[name="lm"]')?.value || "").trim() }) },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel" || !res.ok) return { cancelled: true };
    mod = res.mod; landmark = res.lm;
  }
  const thr = actorSkillThreshold(actor, "psyniscience", "per") + mod + evaluateFatiguePenalty(actor, "per").penalty;
  const r = await rollD100();
  const ev = evalTest(r.total, thr, testOpts(actor, "per"));
  await postEngineCard(actor, engine, spend.name, [
    `Тест Psyniscience (${thr}): <b>${r.total}</b> — ${ev.success ? `<span class="roll-success">Успех (+${ev.deg})</span>` : `<span class="roll-failure">Провал (−${ev.deg})</span>`}.`,
    ev.success
      ? `Пеленг${landmark ? ` на «<b>${esc(landmark)}</b>»` : ""} взят (дальность до <b>${rangeKm} км</b>): отряд получает <b>+10 к Navigation (Surface/Stellar)</b>.`
      : `Ориентир не захвачен в пределах ${rangeKm} км.`,
    `Пассивно (Astral Telepathy): игнорирует до <b>−20</b> помех и штрафы Искажения за изоляцию.`
  ], { rolls: [r], footer: esc(engine.trait) });
  return { ev, rangeKm };
}
