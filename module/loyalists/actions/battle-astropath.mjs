// module/loyalists/actions/battle-astropath.mjs
// Автоматизация кнопок элитного архетипа «Боевой Астропат».
import { inOwnerTurn } from "../../helpers/document-turn.mjs";
import { esc } from "../../helpers/html.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { SYS } from "../shared.mjs";
import {
  DialogV2, actorSkillThreshold, addFatigue, bprOf, canEditActor, charBonus,
  charTotal, firstTargetActor, hasTalent, postEngineCard, rollD100, setChargeSlot
} from "./shared.mjs";

export async function actBattleVoxNet(actor, engine, spend, opts = {}) {
  const active = Boolean(actor.getFlag?.(SYS, "voxNetActive"));
  const maxAllies = Math.max(1, charBonus(actor, "wp"));
  const range = bprOf(actor) * 500;
  const hasAugury = hasTalent(actor, /Battle\s+Augury|Боевое\s+Предзнаменование/i);

  let mode = opts.mode || "";
  if (!mode && DialogV2()) {
    const buttons = [
      { action: "toggle", label: active ? "Отключить Контур" : "Включить Контур", icon: "fa-solid fa-tower-broadcast", default: true },
      { action: "feedback", label: "Отдача Контура (W+0)", icon: "fa-solid fa-brain" }
    ];
    if (hasAugury) buttons.push({ action: "augury", label: "Боевое Предзнаменование", icon: "fa-solid fa-bolt" });
    buttons.push({ action: "cancel", label: "Отмена" });
    const res = await DialogV2().wait({
      window: { title: "Психический Вокс-Контур", icon: "fa-solid fa-circle-nodes" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p>Статус сети: <b>${active ? "АКТИВЕН" : "Отключён"}</b>. Связывает до <b>${maxAllies}</b> союзников (W.b) в радиусе <b>${range} м</b> (бесшумно, не глушится Haywire).</p>
        <p>При гибели или Крите в голову участника сети — тест <b>W+0</b> (провал: +1 Усталость).</p>
      </div>`,
      buttons
    });
    if (!res || res === "cancel") return { cancelled: true };
    mode = res;
  }
  if (mode === "toggle") {
    const next = !active;
    await actor.setFlag(SYS, "voxNetActive", next);
    await postEngineCard(actor, engine, spend.name, [
      next
        ? `Психический Вокс-Контур <b>развёрнут</b>: до <b>${maxAllies}</b> союзников в радиусе <b>${range} м</b> (без психотеста, защита от перехвата и Haywire).`
        : `Психический Вокс-Контур <b>свёрнут</b>.`
    ], { footer: esc(engine.trait) });
    return { active: next };
  }
  if (mode === "augury") {
    const thr = actorSkillThreshold(actor, "psyniscience", "per") + evaluateFatiguePenalty(actor, "per").penalty;
    const r = await rollD100();
    const ev = evalTest(r.total, thr, testOpts(actor, "per"));
    await postEngineCard(actor, engine, "Боевое Предзнаменование", [
      `Тест Psyniscience (${thr}): <b>${r.total}</b> — ${ev.success ? `<span class="roll-success">Успех (+${ev.deg})</span>` : `<span class="roll-failure">Провал (−${ev.deg})</span>`}.`,
      ev.success ? `Контур получает тактическое предвидение: <b>+${ev.deg}</b> к Инициативе отряда в сети.` : `Предвидение не сработало.`
    ], { rolls: [r], footer: esc(engine.trait) });
    return { mode: "augury", ev };
  }
  const thr = charTotal(actor, "wp") + evaluateFatiguePenalty(actor, "wp").penalty;
  const r = await rollD100();
  const ev = evalTest(r.total, thr, testOpts(actor, "wp"));
  const lines = [`Тест W+0 от психической отдачи (${thr}): <b>${r.total}</b> — ${ev.success ? `<span class="roll-success">Устоял (+${ev.deg})</span>` : `<span class="roll-failure">Провал (−${ev.deg})</span>`}.`];
  if (!ev.success) {
    const fat = await addFatigue(actor, 1);
    lines.push(`Усталость: <b>${fat.before} → ${fat.after} / ${fat.max}</b>.`);
  }
  await postEngineCard(actor, engine, "Отдача Вокс-Контура", lines, { rolls: [r], footer: esc(engine.trait) });
  return { mode: "feedback", ev };
}

export async function actBattleTacticalSync(actor, engine, spend, opts = {}) {
  if (!actor.getFlag?.(SYS, "voxNetActive")) {
    ui.notifications?.warn("Сначала разверните Психический Вокс-Контур.");
    return { applied: false, reason: "inactive" };
  }
  const hasLattice = hasTalent(actor, /Mind-Shield\s+Lattice|Оплетение\s+Щитом/i);
  const mentalBonus = hasLattice ? 20 : 15;
  const tgt = opts.targetActor ? { actor: opts.targetActor } : firstTargetActor();
  const recipient = tgt?.actor || actor;
  const canEditRecipient = canEditActor(recipient);

  let mode = opts.mode || "";
  if (!mode && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Тактическая Синхронизация", icon: "fa-solid fa-crosshairs" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p>1/Раунд, Полудействие в активном Вокс-Контуре. Получатель заряда: <b>${esc(recipient.name)}</b>${!tgt ? " <i>(выделите токен союзника T, чтобы передать ему напрямую)</i>" : (!canEditRecipient ? " <i>(нет прав на запись листа — карточка выйдет в чат без авто-заряда на себя)</i>" : "")}.</p>
        <p>• <b>Наведение Огня:</b> +10 BS по видимой цели и −10 штрафа укрытия/дыма.<br/>
        • <b>Ментальный Подпор:</b> +${mentalBonus} против Страха, Подавления или ментальной психосилы${hasLattice ? " <b>+ переброс</b> (Mind-Shield Lattice)" : ""}.</p>
      </div>`,
      buttons: [
        { action: "fire", label: "Наведение Огня (+10 BS)", icon: "fa-solid fa-crosshairs", default: true },
        { action: "mental", label: `Ментальный Подпор (+${mentalBonus})`, icon: "fa-solid fa-shield" },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel") return { cancelled: true };
    mode = res;
  }
  if (!["fire", "mental"].includes(mode)) return { cancelled: true };
  return inOwnerTurn(actor, "voxSync", async () => {
    if (!actor.getFlag?.(SYS, "voxNetActive")) return { applied: false, reason: "inactive" };
    const combat = globalThis.game?.combat;
    const round = combat?.started ? `${combat.id}:${combat.round}` : null;
    if (round && actor.getFlag(SYS, "voxSyncRound") === round) {
      ui.notifications?.warn("Тактическая Синхронизация уже применена в этом раунде.");
      return { applied: false, reason: "round-limit" };
    }
    const result = await grantSync(actor, engine, recipient, canEditRecipient, mode, mentalBonus, hasLattice);
    if (round) await actor.setFlag(SYS, "voxSyncRound", round);
    return result;
  });
}

async function grantSync(actor, engine, recipient, canEditRecipient, mode, mentalBonus, hasLattice) {
  if (!canEditRecipient) {
    globalThis.ui?.notifications?.warn?.(`Нет прав на запись заряда на лист «${recipient.name}» — примените бонус вручную (или через ГМа).`);
  }
  const manualSuffix = canEditRecipient ? "" : " <i>(нет прав редактирования цели — учтите вручную)</i>";
  if (mode === "fire") {
    if (canEditRecipient) {
      await setChargeSlot(recipient, "atk", { atkHit: 10, atkChar: "bs" }, "Наведение Огня (+10 BS)", engine.id);
    }
    await postEngineCard(actor, engine, "Тактическая Синхронизация — Наведение Огня", [
      `Боец <b>${esc(recipient.name)}</b> получает заряд на следующую стрельбу: <b>+10 BS</b> и <b>−10</b> штрафа за укрытие/дым.${manualSuffix}`
    ], { footer: `${esc(engine.trait)} · 1/Раунд.` });
    return { mode: "fire", recipient: recipient.name, applied: canEditRecipient };
  }
  if (canEditRecipient) {
    await setChargeSlot(
      recipient, "mentalDef",
      { mentalDef: mentalBonus, mentalDefReroll: hasLattice },
      `Ментальный Подпор (+${mentalBonus})`, engine.id
    );
  }
  await postEngineCard(actor, engine, "Тактическая Синхронизация — Ментальный Подпор", [
    `Боец <b>${esc(recipient.name)}</b> получает <b>+${mentalBonus}</b> к следующему тесту против Страха, Подавления или ментальной психосилы${hasLattice ? " и право на <b>переброс</b> (Mind-Shield Lattice)" : ""}.${manualSuffix}`
  ], { footer: `${esc(engine.trait)} · 1/Раунд.` });
  return { mode: "mental", bonus: mentalBonus, recipient: recipient.name, applied: canEditRecipient };
}

export async function actBattlePsyStatic(actor, engine, spend, opts = {}) {
  const range = bprOf(actor) * 15;
  const tgt = opts.targetActor ? { actor: opts.targetActor } : firstTargetActor();
  const targetKey = String(tgt?.actor?.id || tgt?.actor?.name || opts.targetKey || "manual");
  const adaptMap = actor.getFlag?.(SYS, "staticAdapt") || {};
  const priorUses = Number(adaptMap[targetKey]) || 0;
  const baseAdaptBonus = priorUses * 10;

  let mod = Number(opts.mod) || 0;
  let targetWp = tgt ? charTotal(tgt.actor, "wp") : (Number(opts.targetWp) || 35);
  let pushAdapt = Boolean(opts.pushAdapt);
  if (!opts.confirm && DialogV2()) {
    const res = await DialogV2().wait({
      window: { title: "Психические Помехи", icon: "fa-solid fa-bolt" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: `<div class="loy-dlg">
        <p>1/Раунд, Полудействие, дальность <b>${range} м</b>. Встречный <b>Psyniscience+0</b> vs <b>W+0</b>.</p>
        <p>Цель: <b>${tgt ? esc(tgt.actor.name) : "не выбрана"}</b>${baseAdaptBonus > 0 ? ` · Адаптация цели в этом бою: <b>+${baseAdaptBonus} W</b>` : ""}</p>
        <div class="loy-row"><label>Модификатор Psyniscience:</label><input type="number" name="mod" value="0" style="width:70px"/></div>
        <div class="loy-row"><label>Базовая W цели:</label><input type="number" name="twp" value="${targetWp}" style="width:70px"/></div>
        ${baseAdaptBonus > 0 ? `<label class="loy-chk"><input type="checkbox" name="push"/> Пробить адаптацию (+1 Усталость — игнорировать +${baseAdaptBonus} W)</label>` : ""}
      </div>`,
      buttons: [
        { action: "jam", label: "Подавить связь", icon: "fa-solid fa-tower-cell", default: true, callback: (_e, _b, d) => ({ ok: true, mod: Number(d.element.querySelector('[name="mod"]')?.value) || 0, twp: Number(d.element.querySelector('[name="twp"]')?.value) || 35, push: Boolean(d.element.querySelector('[name="push"]')?.checked) }) },
        { action: "cancel", label: "Отмена" }
      ]
    });
    if (!res || res === "cancel" || !res.ok) return { cancelled: true };
    mod = res.mod; targetWp = res.twp; pushAdapt = res.push;
  }
  const lines = [];
  if (pushAdapt && baseAdaptBonus > 0) {
    const fat = await addFatigue(actor, 1);
    lines.push(`Прорыв адаптации: Усталость <b>${fat.before} → ${fat.after}/${fat.max}</b>.`);
  }
  const effAdapt = pushAdapt ? 0 : baseAdaptBonus;
  const psyThr = actorSkillThreshold(actor, "psyniscience", "per") + mod + evaluateFatiguePenalty(actor, "per").penalty;
  const tgtThr = targetWp + effAdapt;
  const rPsy = await rollD100();
  const rTgt = await rollD100();
  const ePsy = evalTest(rPsy.total, psyThr, testOpts(actor, "per"));
  const eTgt = evalTest(rTgt.total, tgtThr, tgt ? testOpts(tgt.actor, "wp") : {});
  const netDoS = (ePsy.success ? ePsy.deg : -ePsy.deg) - (eTgt.success ? eTgt.deg : -eTgt.deg);
  const won = ePsy.success && netDoS >= 0;
  const penalty = won ? -Math.min(20, 10 + Math.floor(Math.max(0, netDoS - 1) / 2) * 5) : 0;

  await actor.setFlag(SYS, "staticAdapt", { ...adaptMap, [targetKey]: priorUses + 1 });
  lines.push(
    `Астропат (Psyniscience ${psyThr}): <b>${rPsy.total}</b> — ${ePsy.success ? `<span class="roll-success">Успех (+${ePsy.deg})</span>` : `<span class="roll-failure">Провал (−${ePsy.deg})</span>`}.`,
    `Цель${tgt ? ` (${esc(tgt.actor.name)})` : ""} (W ${tgtThr}${effAdapt ? `, вкл. +${effAdapt} адапт.` : ""}): <b>${rTgt.total}</b> — ${eTgt.success ? `Успех (+${eTgt.deg})` : `Провал (−${eTgt.deg})`}.`
  );
  if (won) {
    lines.push(`<span class="roll-success"><b>Помехи пробили защиту (чистых Усп.: ${Math.max(1, netDoS)})!</b></span> Цель лишена команд, вокса и телепатии на Ход и получает <b>${penalty}</b> на Command и психотесты.`);
  } else {
    lines.push(`<span class="roll-failure">Цель сопротивлялась психическим помехам.</span>`);
  }
  await postEngineCard(actor, engine, spend.name, lines, { rolls: [rPsy, rTgt], footer: `Дальность: ${range} м · След. попытка по цели: +${(priorUses + 1) * 10} W.` });
  return { won, penalty, netDoS, nextAdapt: (priorUses + 1) * 10 };
}
