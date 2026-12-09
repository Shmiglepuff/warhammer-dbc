// module/nightlords/void-hunt.mjs
// ════════════════════════════════════════════════════════════════════════
//  «Охота в пустоте» (Liber Noctis, гл. VIII) на листе корабля:
//   • Ужас пустоты 0–5 (флаг корабля nlVoid.terror): +1 за СР незамеченным
//     в 5 ПЕ от жертвы на Тихом ходу;
//   • «Вопль в эфире» (Вокс-Хор Мучеников): тест Intimidate/Interrogate +0,
//     Успехи (+ Ужас пустоты к первому тесту) = −CM всем врагам в 10 ПЕ, ≤5 за СР;
//   • Клетки Распятых: в первом СР каждый видящий их враг теряет 1d5 CM;
//   • Отсеки Похитителей: после удачного Абордажа / Ударил-Отступил +1d5 CP;
//   • Абордаж под началом Повелителя Ночи: +5 к Command за пункт Ужаса
//     пустоты, за каждый Успех победы жертва теряет ещё 1 CM (ship-sheet.mjs).
//  Панель видна, если на корабле стоит хоть один Узел Легиона (или Ужас > 0).
// ════════════════════════════════════════════════════════════════════════
import { evalTest } from "../helpers/test.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { gi } from "../helpers/gi.mjs";
import { isShipNodeDown } from "../constants/ship.mjs";
import { esc } from "./core.mjs";

const SYS = "warhammer-dbc";
const NODES = ["Корпус «Безлунная Ночь»", "Вокс-Хор Мучеников", "Клешни «Хватка Гарпии»", "Клетки Распятых",
  "Отсеки Похитителей", "Ловчие Ауспексы", "Келья Провидца", "Мёртвые Огни"];
const MAX = 5;

const hasNode = (ship, n) => ship.items.some(i => i.type === "component" && i.name === n && !isShipNodeDown(i.system));
export const voidState = (ship) => ({ terror: 0, wail: false, ...(ship?.getFlag(SYS, "nlVoid") || {}) });
const setVoid = (ship, patch) => ship.setFlag(SYS, "nlVoid", { ...voidState(ship), ...patch });

/** Корабль Легиона: стоит любой Узел VIII или уже копится Ужас пустоты. */
export function isNightShip(ship) {
  return ship?.type === "ship" && (ship.items.some(i => i.type === "component" && NODES.includes(i.name)) || voidState(ship).terror > 0);
}
/** Текущий Ужас пустоты (для Абордажа). */
export const voidTerror = (ship) => Math.max(0, Math.min(MAX, Number(voidState(ship).terror) || 0));

const card = (title, body) => `<div class="wh-roll-result nl-card"><div class="roll-header">${gi("moon")} ${title}</div>${body}</div>`;
const sameShip = (a, b) => (a?.uuid && b?.uuid) ? a.uuid === b.uuid : a?.id === b?.id;
const targetShips = (self) => [...(game.user?.targets ?? [])].map(t => t.actor).filter(a => a?.type === "ship" && !sameShip(a, self));
export const stepVoidTerror = (ship, delta) => {
  const cur = voidTerror(ship);
  return setVoid(ship, { terror: Math.max(0, Math.min(MAX, cur + delta)) });
};
export const resetVoidTerror = (ship) => setVoid(ship, { terror: 0, wail: false });
export const hasVoidNode = (ship, name) => hasNode(ship, name);

async function loseCM(ships, n) {
  const done = [], manual = [];
  for (const s of ships) {
    if (!s.isOwner) { manual.push(s.name); continue; }
    const cm = Number(s.system.crew?.morale) || 0;
    await s.update({ "system.crew.morale": Math.max(0, cm - n) });
    done.push(`${esc(s.name)}: ${cm} → ${Math.max(0, cm - n)}`);
  }
  return { done, manual };
}
const applied = ({ done, manual }) =>
  (done.length ? `<div class="roll-threshold">Применено: ${done.join("; ")}.</div>` : "") +
  (manual.length ? `<div class="roll-threshold">Нет прав — ГМ, примените вручную: ${manual.map(esc).join(", ")}.</div>` : "") +
  (!done.length && !manual.length ? `<div class="roll-threshold">Цели не отмечены — снимите CM вручную.</div>` : "");

/** Вставить панель в вкладку «Бой» листа корабля. */
export function injectVoidHunt(sheet, root) {
  const ship = sheet.actor;
  if (!isNightShip(ship)) return;
  const tab = root.querySelector('.tab[data-tab="combat"]');
  if (!tab || tab.querySelector(".nlv")) return;
  const st = voidState(ship), t = voidTerror(ship), edit = sheet.isEditable;
  const has = { vox: hasNode(ship, "Вокс-Хор Мучеников"), cages: hasNode(ship, "Клетки Распятых"), takers: hasNode(ship, "Отсеки Похитителей"), seer: hasNode(ship, "Келья Провидца") };
  const pips = Array.from({ length: MAX }, (_, i) => `<i class="${i < t ? "on" : ""}"></i>`).join("");
  const sec = document.createElement("section");
  sec.className = "shx-panel nlv";
  sec.innerHTML = `
    <header class="shx-ph">${gi("moon")}<span>Охота в пустоте</span><em>Liber Noctis · гл. VIII</em></header>
    <div class="nlv-row">
      <div class="nlv-terror" data-tooltip="Ужас пустоты: +1 за каждый СР незамеченным на Тихом ходу в 5 ПЕ от жертвы (не больше 5).">
        <small>Ужас пустоты</small><span class="nlv-pips">${pips}</span><b>${t}</b>
      </div>
      ${edit ? `<div class="nlv-btns">
        <button type="button" class="shx-hbtn" data-nlv="dec" data-tooltip="−1"><i class="fa-solid fa-minus"></i></button>
        <button type="button" class="shx-hbtn" data-nlv="inc" data-tooltip="СР незамеченным в 5 ПЕ от жертвы">${gi("blindfold")} Погасить огни</button>
        <button type="button" class="shx-hbtn" data-nlv="reset" data-tooltip="Охота окончена: Ужас пустоты → 0">${gi("cycle")}</button>
      </div>` : ""}
    </div>
    <ol class="nlv-steps">
      <li class="${t ? "done" : ""}"><b>Погасить огни.</b> Тихий ход (Книга Пустоты, стр. 133), +1 Ужаса за СР незамеченным.</li>
      <li class="${st.wail ? "done" : ""}"><b>Заглушить жертву.</b> Вокс-Хор, Клетки, вопли на частотах бьют по CM. Ужас пустоты — к Успехам первого «Вопля в эфире».</li>
      <li><b>Взять корабль.</b> Абордаж: Повелитель Ночи во главе получает +5 к Command за пункт Ужаса, жертва теряет ещё 1 CM за Успех.</li>
    </ol>
    ${edit && (has.vox || has.cages || has.takers || has.seer) ? `<div class="nlv-acts">
      ${has.vox ? `<button type="button" class="shx-act" data-nlv="wail">${gi("radio-tower")}<b>Вопль в эфире</b><small>Intimidate / Interrogate</small></button>` : ""}
      ${has.cages ? `<button type="button" class="shx-act" data-nlv="cages">${gi("falling")}<b>Клетки Распятых</b><small>1-й СР · −1d5 CM целям</small></button>` : ""}
      ${has.takers ? `<button type="button" class="shx-act" data-nlv="takers">${gi("crossed-chains")}<b>Похитители</b><small>после Абордажа · +1d5 CP</small></button>` : ""}
      ${has.seer ? `<button type="button" class="shx-act" data-nlv="seer">${gi("all-seeing-eye")}<b>Келья Провидца</b><small>начало СР · W+0</small></button>` : ""}
    </div>` : ""}
    ${has.vox ? `<p class="nlv-note">Свой экипаж тоже слышит хор: Low Spirit (2).</p>` : ""}`;
  const deck = tab.querySelector(".shx-deck");
  if (deck) deck.after(sec); else tab.prepend(sec);
  if (!edit) return;
  sec.querySelector('[data-nlv="inc"]')?.addEventListener("click", () => stepVoidTerror(ship, 1));
  sec.querySelector('[data-nlv="dec"]')?.addEventListener("click", () => stepVoidTerror(ship, -1));
  sec.querySelector('[data-nlv="reset"]')?.addEventListener("click", () => resetVoidTerror(ship));
  sec.querySelector('[data-nlv="wail"]')?.addEventListener("click", () => wailDialog(ship));
  sec.querySelector('[data-nlv="cages"]')?.addEventListener("click", () => cages(ship));
  sec.querySelector('[data-nlv="takers"]')?.addEventListener("click", () => takers(ship));
  sec.querySelector('[data-nlv="seer"]')?.addEventListener("click", () => seerCell(ship));
}

export async function wailDialog(ship) {
  const st = voidState(ship), t = voidTerror(ship), first = !st.wail;
  // Автоподстановка лучшего Intimidate/Interrogate среди экипажа или персонажа игрока.
  let defThr = 40;
  const crew = game.user?.character;
  if (crew?.type === "character") {
    const i1 = Number(crew.system?.skills?.intimidate?.total) || 0;
    const i2 = Number(crew.system?.skills?.interrogate?.total) || 0;
    if (Math.max(i1, i2) > 0) defThr = Math.max(i1, i2);
  }
  const { DialogV2 } = foundry.applications.api;
  const res = await DialogV2.prompt({
    window: { title: "Вопль в эфире" },
    classes: ["warhammer-dbc"],
    content: `<div class="nlv-dlg">
      <p>Длительное действие: персонаж у Вокс-Хора проходит тест <b>Intimidate</b> или <b>Interrogate</b> +0. За каждый Успех все вражеские корабли в 10 ПЕ теряют 1 CM (не больше 5 за СР). Отметьте вражеские корабли целями.</p>
      <label>Порог навыка <input name="thr" type="number" value="${defThr}" min="1"></label>
      <label><input name="first" type="checkbox" ${first ? "checked" : ""}> Первый тест охоты: +${t} Успехов от Ужаса пустоты</label></div>`,
    ok: { label: "Вопль!", callback: (ev, btn) => ({ thr: Number(btn.form.elements.thr.value) || 0, first: btn.form.elements.first.checked }) },
    rejectClose: false
  });
  if (!res) return;
  const roll = await new Roll("1d100").evaluate();
  const { success, deg } = evalTest(roll.total, res.thr);
  const bonus = success && res.first ? t : 0;
  const succ = success ? deg + bonus : 0;
  const loss = Math.min(5, succ);
  const ap = loss ? await loseCM(targetShips(ship), loss) : null;
  if (res.first) await setVoid(ship, { wail: true });
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: ship }), rolls: [roll],
    content: card("Вопль в эфире", `<div class="roll-threshold">Порог <b>${res.thr}</b> · бросок <b>${roll.total}</b></div>
      <div class="roll-outcome">${success ? `<span class="roll-success">Успех: ${deg} ст.${bonus ? ` + ${bonus} Ужаса пустоты` : ""}</span>` : `<span class="roll-failure">Провал (${deg} ст.) — эфир молчит</span>`}</div>
      ${loss ? `<div class="roll-threshold">Вражеские корабли в 10 ПЕ теряют <b>${loss} CM</b>.</div>${applied(ap)}` : ""}
      <div class="roll-threshold" style="font-size:.85em">Свой экипаж слышит хор: Low Spirit (2).</div>`)
  }));
}

export async function cages(ship) {
  const tg = targetShips(ship);
  const rows = [], rolls = [];
  if (!tg.length) {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    rows.push(`<div class="roll-threshold">Цели не отмечены: каждый вражеский корабль, видящий клетки, теряет 1d5 CM (пример броска: <b>${r.total}</b>).</div>`);
  }
  for (const s of tg) {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    const ap = await loseCM([s], r.total);
    const manualNote = ap.manual.length
      ? `<div class="roll-threshold">Нет прав — ГМ, примените вручную: ${ap.manual.map(esc).join(", ")}.</div>`
      : "";
    rows.push(`<div class="roll-threshold"><b>${esc(s.name)}</b>: −${r.total} CM.</div>${manualNote}`);
  }
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: ship }), rolls,
    content: card("Клетки Распятых", `<div class="roll-outcome">Первый СР боя: пленники на внешнем корпусе кричат в пустоту.</div>${rows.join("")}`)
  }));
}

export async function takers(ship) {
  const r = await new Roll("1d5").evaluate();
  const cp = Number(ship.system.crew?.population) || 0;
  const cpMax = Number(ship.system.derived?.cpMax) || (100 + (Number(ship.system.derived?.crewMaxBonus) || 0));
  const next = Math.min(cpMax, cp + r.total);
  await ship.update({ "system.crew.population": next });
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: ship }), rolls: [r],
    content: card("Отсеки Похитителей", `<div class="roll-outcome"><span class="roll-success">+${r.total} CP за счёт рабов (${cp} → ${next}).</span></div>
      <div class="roll-threshold" style="font-size:.85em">Ведущий абордаж может похитить конкретного члена вражеского экипажа (навигатора, астропата, офицера) встречным тестом Command +0.</div>`)
  }));
}

/** Келья Провидца (гл. VIII): в начале СР тест W+0 — ГМ называет намерение вражеского корабля. */
export async function seerCell(ship) {
  const crew = game.user?.character;
  const defWp = Number(crew?.system?.characteristics?.wp?.total) || 40;
  const { DialogV2 } = foundry.applications.api;
  const thr = await DialogV2.prompt({
    window: { title: "Келья Провидца — пророческое видение" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="nlv-dlg"><p>В начале Стратегического Раунда провидец проходит тест <b>W+0</b>. При успехе ГМ открывает главное действие или манёвр выбранного вражеского корабля в этот СР.</p>
      <label>Порог W <input name="thr" type="number" value="${defWp}" min="1"></label></div>`,
    ok: { label: "Видение", callback: (ev, btn) => Number(btn.form.elements.thr.value) || 0 }
  });
  if (!thr) return;
  const roll = await new Roll("1d100").evaluate();
  const { success, deg } = evalTest(roll.total, thr);
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: ship }), rolls: [roll],
    content: card("Келья Провидца", `<div class="roll-threshold">W+0 (порог <b>${thr}</b>) · бросок <b>${roll.total}</b></div>
      <div class="roll-outcome">${success ? `<span class="roll-success">Прозрение (${deg} ст.): ГМ называет манёвр/намерение вражеского судна в этот СР.</span>` : `<span class="roll-failure">Тьма молчит (${deg} ст.).</span>`}</div>`)
  }));
}
