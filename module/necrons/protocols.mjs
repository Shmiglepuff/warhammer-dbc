// module/necrons/protocols.mjs
// ════════════════════════════════════════════════════════════════════════
//  Гробничные механики Некронов — строго по «Liber Aeternum» (Гл. I–II, V–VI):
//   • Выбор 15 Династий и Путей (6 Великих + 5 Особых + 4 Вне Династий);
//   • 5 Градаций Текучей Оболочки (Machine 6→10, Сверхброня, Квантовый Щит) и
//     3 режима Текучести Живого Металла;
//   • Авто-Живой Металл (1d5 / 1d5+2 / 1d10, кап +4, антиреген-блок);
//   • Протоколы Реанимации (T +10 ПК / 4+ НИП, повтор −10) и Аварийное Фазирование;
//   • 6 Командных Протоколов (Директива I + II, любимый протокол династии = II авто, 5 р.);
//   • Очки Вечности (Inf 0+/40+/65+) и Спасение от Смерти (−Inf + Деградация);
//   • 4 Проклятия: Дисфорак (I +0), Вирус Свежевателя (0–100), Помрачение Уничтожителя (0–100),
//     Деградация Энграмм + бросок Причуды (1d20).
// ════════════════════════════════════════════════════════════════════════
import { evalTest, testOpts } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import {
  NECRON_DYNASTIES, NECRON_COMMAND_PROTOCOLS, NECRON_SHELL_GRADES,
  NECRON_FLOWING_MODES, NECRON_ETERNITY_ACTIONS, NECRON_DEGRADATION_QUIRKS,
  NECRON_FLAYER_STAGES, NECRON_DESTROYER_STAGES, NECRON_DYSPHORAKH_RULES,
  getDynasty, getShellGrade, computeMaxEternityPoints
} from "../constants/necrons/core.mjs";
import { necronCard } from "./console.mjs";

const SYS = "warhammer-dbc";
const DialogV2 = () => foundry.applications.api.DialogV2;

const ch = (a, k, f = "total") => Number(a?.system?.characteristics?.[k]?.[f]) || 0;
const skillTotal = (a, k) => Number(a?.system?.skills?.[k]?.total) || 0;
const post = (actor, title, body, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }),
  rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined,
  content: necronCard(title, body)
}));

/** Полное состояние флагов Некрона (Liber Aeternum). */
export function necronFlags(actor) {
  const f = actor?.getFlag?.(SYS, "necron") || {};
  return {
    isNecron: Boolean(f.isNecron || actor?.system?.race === "necron"),
    dynasty: String(f.dynasty || ""),
    shellId: String(f.shellId || "awakened"),
    flowingMode: String(f.flowingMode || "none"),
    antiRegenLocked: Boolean(f.antiRegenLocked),
    reanimFails: Math.max(0, Number(f.reanimFails) || 0),
    activeProtocol: f.activeProtocol || null,
    flayer: Math.max(0, Math.min(100, Number(f.flayer) || 0)),
    destroyer: Math.max(0, Math.min(100, Number(f.destroyer) || 0)),
    degradation: Math.max(0, Number(f.degradation) || 0),
    quirks: Array.isArray(f.quirks) ? f.quirks : [],
    triarchOversight: Math.max(0, Math.min(3, Number(f.triarchOversight) || 0)),
    livingMetal: Math.max(0, Number(f.livingMetal) || 0)
  };
}

export const setNecronFlags = (actor, patch) => {
  const upd = {};
  for (const [k, v] of Object.entries(patch)) upd[`flags.${SYS}.necron.${k}`] = v;
  return actor.update(upd);
};

export async function setDynasty(actor, dynastyId) {
  await setNecronFlags(actor, { dynasty: String(dynastyId || "") });
  const d = getDynasty(dynastyId);
  if (d) ui.notifications.info(`${actor.name}: Династия «${d.name}» активна.`);
}

export async function setShellGrade(actor, shellId) {
  const sh = getShellGrade(shellId);
  await setNecronFlags(actor, { shellId: sh.id });
  ui.notifications.info(`${actor.name}: Оболочка «${sh.name}» (Machine ${sh.machine}${sh.superArmour ? `, Сверхброня ${sh.superArmour}` : ""}, ${sh.slots} слотов).`);
}

export async function setFlowingMode(actor, modeId) {
  const m = NECRON_FLOWING_MODES.find(x => x.id === modeId) || NECRON_FLOWING_MODES[0];
  await setNecronFlags(actor, { flowingMode: m.id });
  await post(actor, `Текучесть Живого Металла: ${esc(m.name)}`, `<div>${esc(m.desc)}</div>`);
}

/** Живой Металл (начало хода, Liber Aeternum: 1d5 / 1d5+2 / 1d10 + доп. от Протокола в капе +4; блок антирегена). */
export async function rollLivingMetalHeal(actor) {
  const f = necronFlags(actor);
  if (f.antiRegenLocked) {
    await setNecronFlags(actor, { antiRegenLocked: false });
    return post(actor, `Живой Металл заблокирован — ${esc(actor.name)}`,
      `<div class="roll-outcome"><span class="roll-failure">Антиреген (Melta / Corrosive / Distortion / Крит 5+ / Haywire 5+) заблокировал Живой Металл в этом ходу. Метка блока снята на следующий ход.</span></div>`);
  }
  const sh = getShellGrade(f.shellId);
  const formula = sh.livingMetal || "1d5";
  const protoBonus = f.activeProtocol?.id === "eternal_legion"
    ? (f.activeProtocol.dir === "dir2" ? 2 : 1)
    : 0;
  const r = await new Roll(formula).evaluate();
  const extra = Math.min(4, protoBonus);
  const total = r.total + extra;
  const curW = Number(actor.system?.wounds?.value) || 0;
  const maxW = Number(actor.system?.wounds?.max) || 0;
  const nextW = maxW > 0 ? Math.min(maxW, curW + total) : curW + total;
  if (maxW > 0 && nextW !== curW) await actor.update({ "system.wounds.value": nextW });
  await post(actor, `Живой Металл (${esc(sh.name)}) — ${esc(actor.name)}`,
    `<div class="roll-threshold">Бросок ${esc(formula)} = <b>${r.total}</b>${extra ? ` + ${extra} (Вечный Легион, кап +4)` : ""} = <b>+${total} Ран</b></div>
     <div class="roll-outcome"><span class="roll-success">Раны: ${curW} → ${nextW}/${maxW || "—"}</span></div>`, [r]);
}

/** Протоколы Реанимации (Liber Aeternum: ПК тест T +10, повтор −10 за каждую неудачу; Вечный Легион +10 / игнор первого −10). */
export async function rollReanimation(actor) {
  const f = necronFlags(actor);
  const protoBonus = f.activeProtocol?.id === "eternal_legion" ? 10 : 0;
  const ignoreFirst = f.activeProtocol?.id === "eternal_legion" && f.activeProtocol.dir === "dir2";
  const effectiveFails = Math.max(0, f.reanimFails - (ignoreFirst ? 1 : 0));
  const repeatPen = effectiveFails * -10;
  const thr = ch(actor, "t") + 10 + protoBonus + repeatPen;
  const r = await new Roll("1d100").evaluate();
  const t = evalTest(r.total, thr, testOpts(actor, "t"));

  if (t.success) {
    const healRoll = await new Roll(`1d5+${t.deg}`).evaluate();
    const curW = Number(actor.system?.wounds?.value) || 0;
    const maxW = Number(actor.system?.wounds?.max) || 0;
    const nextW = maxW > 0 ? Math.min(maxW, Math.max(1, curW) + healRoll.total) : healRoll.total;
    await actor.update({
      "system.wounds.value": nextW,
      [`flags.${SYS}.necron.reanimFails`]: 0
    });
    await post(actor, `Протоколы Реанимации — ${esc(actor.name)}`,
      `<div class="roll-threshold">T +10${protoBonus ? " +10 (Протокол)" : ""}${repeatPen ? ` ${repeatPen} (повтор)` : ""}: порог <b>${thr}</b>, бросок <b>${r.total}</b></div>
       <div class="roll-outcome"><span class="roll-success">Реанимация успешна (${t.deg} ст.)! Восстановлено <b>${healRoll.total} Ран</b> (1d5 + СУ) → ${nextW}/${maxW || "—"}.</span></div>`,
      [r, healRoll]);
  } else {
    await setNecronFlags(actor, { reanimFails: f.reanimFails + 1 });
    await post(actor, `Протоколы Реанимации — ${esc(actor.name)}`,
      `<div class="roll-threshold">T +10${protoBonus ? " +10" : ""}${repeatPen ? ` ${repeatPen}` : ""}: порог <b>${thr}</b>, бросок <b>${r.total}</b></div>
       <div class="roll-outcome"><span class="roll-failure">Провал Реанимации (${t.deg} ст.). Попыток в сцене: ${f.reanimFails + 1} (след. штраф −${(f.reanimFails + 1) * 10}). При критическом разрушении — Аварийное Фазирование!</span></div>`,
      [r]);
  }
}

/** Аварийное Фазирование и Спасение от Смерти (Liber Aeternum: перенос в Гробницу, −1d10+10 / −1d5+5 Inf + Деградация). */
export async function rollEmergencyPhasing(actor) {
  const mode = await DialogV2().wait({
    window: { title: `Аварийное Фазирование — ${actor.name}` }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p>Перенос матрицы сознания в Гробницу при гибели оболочки (Liber Aeternum, Гл. I).</p>
      <p class="ncr-hint">Обычное Фазирование: 1–99 перенос (100 — обрыв сигнала). Спасение от Смерти (Очко Вечности): гарантированный перенос с потерей Влияния и +1d5 Деградации Энграмм.</p>`,
    buttons: [
      { action: "roll", label: "Аварийное Фазирование (1d100)", default: true },
      { action: "eternity", label: "Спасение от Смерти (1 ОВ)" }
    ]
  });
  if (!mode) return;
  if (mode === "roll") {
    const r = await new Roll("1d100").evaluate();
    const ok = r.total < 100;
    await post(actor, `Аварийное Фазирование — ${esc(actor.name)}`,
      `<div class="roll-dice">1d100: <b>${r.total}</b></div>
       <div class="roll-outcome">${ok
        ? `<span class="roll-success">1–99: тело и сознание фазированы в родной Мир-Гробницу!</span>`
        : `<span class="roll-failure">100 (1%): фазовый срыв — оболочка аннигилирована, требуется резервная матрица или Спасение от Смерти!</span>`}</div>`, [r]);
    return;
  }
  const f = necronFlags(actor);
  const infCur = ch(actor, "inf");
  const degRoll = await new Roll("1d5").evaluate();
  const infLoss = await new Roll(infCur >= 60 ? "1d5+5" : "1d10+10").evaluate();
  const curFate = Number(actor.system?.fate?.value) || 0;
  await actor.update({
    "system.fate.value": Math.max(0, curFate - 1),
    [`flags.${SYS}.necron.degradation`]: f.degradation + degRoll.total
  });
  await post(actor, `Спасение от Смерти (Очко Вечности) — ${esc(actor.name)}`,
    `<div class="roll-outcome"><span class="roll-success">Сознание гарантированно эвакуировано в Резервный Корпус Гробницы!</span></div>
     <div class="roll-threshold">Цена пересборки: <b>−1 ОВ</b>, <b>−${infLoss.total} Влияния</b> (спишите при ремонте статуса), <b>+${degRoll.total} Деградации Энграмм</b> (всего: ${f.degradation + degRoll.total}).</div>`,
    [degRoll, infLoss]);
}

/** Активация одного из 6 Командных Протоколов Liber Aeternum (5 раундов, Любимый протокол = Директива II авто). */
export async function activateCommandProtocol(actor, protocolId) {
  const proto = NECRON_COMMAND_PROTOCOLS.find(p => p.id === protocolId);
  if (!proto) return;
  const f = necronFlags(actor);
  const dyn = getDynasty(f.dynasty);
  const isFav = Boolean(dyn && dyn.favoriteProtocol === proto.id);

  const choice = await DialogV2().wait({
    window: { title: `Командный Протокол: ${proto.name}` }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="ncr-dlg">
      <p><b>${esc(proto.name)}</b> (${esc(proto.en)})${isFav ? ` <span class="ncr-badge-ok">Любимый протокол ${esc(dyn.name)} → Директива II авто!</span>` : ""}</p>
      <div class="ncr-dir-opt"><b>Директива I:</b> ${esc(proto.dir1)}</div>
      <div class="ncr-dir-opt"><b>Директива II (усиленная):</b> ${esc(proto.dir2)}</div>
      <p class="ncr-hint">Дальность: ${esc(proto.range)} · Длительность: 5 Раундов (или вся сцена у Владыки). Тест: Command (F/I)+0 (Директива II: −10 без любимой династии).</p>
    </div>`,
    buttons: isFav
      ? [{ action: "dir2", label: "Активировать Директиву II (авто)", default: true }]
      : [
          { action: "dir1", label: "Директива I (Command +0)", default: true },
          { action: "dir2", label: "Директива II (Command −10)" }
        ]
  });
  if (!choice) return;

  const cmd = Math.max(skillTotal(actor, "command"), skillTotal(actor, "logic"));
  const mod = choice === "dir2" && !isFav ? -10 : 0;
  const thr = cmd + mod + evaluateFatiguePenalty(actor, "int").penalty;
  const r = await new Roll("1d100").evaluate();
  const t = evalTest(r.total, thr, testOpts(actor, "int"));
  if (t.success) {
    await setNecronFlags(actor, {
      activeProtocol: { id: proto.id, name: proto.name, dir: choice, roundsLeft: 5 }
    });
  }
  const text = choice === "dir2" ? proto.dir2 : proto.dir1;
  await post(actor, `Командный Протокол: ${esc(proto.name)}`,
    `<div class="roll-threshold">Command/Logic${mod ? ` ${mod}` : "+0"}: порог <b>${thr}</b>, бросок <b>${r.total}</b></div>
     <div class="roll-outcome">${t.success
      ? `<span class="roll-success">Протокол активен (${choice === "dir2" ? "Директива II" : "Директива I"}, ${t.deg} ст., 5 Раундов)!</span><div>${esc(text)}</div>`
      : `<span class="roll-failure">Провал трансляции Протокола (${t.deg} ст.).</span>`}</div>`, [r]);
}

/** Трата Очка Вечности (11 действий Гл. I по порогам Inf 0+ / 40+ / 65+). */
export async function openEternitySpendDialog(actor) {
  const inf = ch(actor, "inf");
  const cur = Number(actor.system?.fate?.value) || 0;
  const max = computeMaxEternityPoints(actor);
  const avail = NECRON_ETERNITY_ACTIONS.filter(a => inf >= a.minInf);
  const rows = avail.map(a => `<option value="${a.id}">[${a.cost} ОВ${a.minInf ? `, Inf ${a.minInf}+` : ""}] ${esc(a.name)}</option>`).join("");
  const pick = await DialogV2().prompt({
    window: { title: `Очки Вечности (${cur}/${max})` }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="ncr-dlg">
      <p>Текущий запас: <b>${cur}/${max} ОВ</b> · Влияние: <b>${inf}</b>.</p>
      <div class="ncr-row"><label>Действие Очков Вечности</label><select name="act">${rows}</select></div>
      <div class="ncr-hint">${avail.map(a => `<b>${esc(a.name)}:</b> ${esc(a.desc)}`).join("<br/>")}</div>
    </div>`,
    ok: { label: "Потратить ОВ", callback: (_e, btn) => btn.form?.querySelector('[name="act"]')?.value }
  });
  if (!pick) return;
  const act = avail.find(a => a.id === pick);
  if (!act) return;
  if (cur < act.cost) return ui.notifications.warn(`Недостаточно Очков Вечности (${cur}/${act.cost}).`);
  await actor.update({ "system.fate.value": Math.max(0, cur - act.cost) });
  await post(actor, `Очки Вечности: ${esc(act.name)}`,
    `<div class="roll-outcome"><span class="roll-success">Потрачено ${act.cost} ОВ (осталось ${Math.max(0, cur - act.cost)}/${max}).</span><div>${esc(act.desc)}</div></div>`);
}

/** Проверка Дисфорака (I +0, с выбором игрока при провале, стр. 25). */
export async function rollDysphorakh(actor) {
  const thr = ch(actor, "int") + evaluateFatiguePenalty(actor, "int").penalty;
  const r = await new Roll("1d100").evaluate();
  const t = evalTest(r.total, thr, testOpts(actor, "int"));
  await post(actor, `Приступ Дисфорака — ${esc(actor.name)}`,
    `<div class="roll-threshold">Тест Интеллекта (I +0): порог <b>${thr}</b>, бросок <b>${r.total}</b></div>
     <div class="roll-outcome">${t.success
      ? `<span class="roll-success">Фантомное удушье подавлено (${t.deg} ст.)!</span>`
      : `<span class="roll-failure">Провал (${t.deg} ст.)! Игрок выбирает реакцию:</span><div>${esc(NECRON_DYSPHORAKH_RULES.failChoices || NECRON_DYSPHORAKH_RULES.effect || "−10 на 1d5 р. ИЛИ потеря Полудействия на рефлекторный вдох.")}</div>`}</div>`,
    [r]);
}

/** Сдвиг шкалы Проклятия (Вирус Свежевателя / Помрачение Уничтожителя 0–100) или бросок 1d20 Причуды Деградации. */
export async function adjustCurse(actor, key, delta) {
  const f = necronFlags(actor);
  const cur = Number(f[key]) || 0;
  const cap = key === "degradation" ? 100 : 100;
  const next = Math.max(0, Math.min(cap, cur + (Number(delta) || 0)));
  await setNecronFlags(actor, { [key]: next });
}

export async function rollDegradationQuirk(actor) {
  const f = necronFlags(actor);
  const r = await new Roll("1d20").evaluate();
  const q = NECRON_DEGRADATION_QUIRKS[r.total - 1] || NECRON_DEGRADATION_QUIRKS[0];
  const label = q?.name ? `${q.name}: ${q.desc || q.effect || ""}` : String(q);
  const quirks = [...f.quirks, label];
  await setNecronFlags(actor, { quirks });
  await post(actor, `Причуда Деградации Энграмм (1d20 = ${r.total})`,
    `<div class="roll-outcome"><span class="roll-failure">${esc(label)}</span></div>`, [r]);
}

export function currentCurseStage(list, val) {
  let hit = list[0];
  for (const s of list) if (val >= (s.min ?? 0)) hit = s;
  return hit;
}

export function wireProtocolsAndArcana(on, root, actor) {
  root.querySelector(".ncr-dynasty-select")?.addEventListener("change", (ev) => setDynasty(actor, ev.currentTarget.value));
  root.querySelector(".ncr-shell-select")?.addEventListener("change", (ev) => setShellGrade(actor, ev.currentTarget.value));
  root.querySelector(".ncr-flowing-select")?.addEventListener("change", (ev) => setFlowingMode(actor, ev.currentTarget.value));
  on('[data-ncr="living-metal"]', () => rollLivingMetalHeal(actor));
  on('[data-ncr="anti-regen-toggle"]', () => setNecronFlags(actor, { antiRegenLocked: !necronFlags(actor).antiRegenLocked }));
  on('[data-ncr="reanimate"]', () => rollReanimation(actor));
  on('[data-ncr="phase-evac"]', () => rollEmergencyPhasing(actor));
  on('[data-ncr="proto-cast"]', (d) => activateCommandProtocol(actor, d.id));
  on('[data-ncr="proto-clear"]', () => setNecronFlags(actor, { activeProtocol: null }));
  on('[data-ncr="eternity-spend"]', () => openEternitySpendDialog(actor));
  on('[data-ncr="dysphorakh"]', () => rollDysphorakh(actor));
  on('[data-ncr="curse-delta"]', (d) => adjustCurse(actor, d.k, d.d));
  on('[data-ncr="quirk-roll"]', () => rollDegradationQuirk(actor));
}

export { NECRON_DYNASTIES, NECRON_COMMAND_PROTOCOLS, NECRON_FLAYER_STAGES, NECRON_DESTROYER_STAGES };
