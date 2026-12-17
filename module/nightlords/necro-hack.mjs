// module/nightlords/necro-hack.mjs
// ════════════════════════════════════════════════════════════════════════
//  Некрокузнец (Расхититель Гробниц) — новая редакция (Liber Noctis, гл. VI).
//   • База: Взломанный Протокол (Tech-Use(I)−10 vs W/I +10×Размер, паралич →
//     Порабощённый через W.b ч), Питание от конструкта (Tech-Use(I)−20).
//   • Стадия 1: Живой Металл (разборка Tech-Use+0 / −20 → +1 Ед. ЖМ; R2:10/R3:20/R4:30).
//   • Стадия 2: Маскировка сигнала (1⚙, Tech-Use−10 + For.Lore−10, Процесс 1),
//     Форсаж конструкта (1 Очко Бесчестия → +30 ко всем Х-кам, затем 3d10 Структуры).
//   • Стадия 3: Импульс Реконструкции (1⚙, Tech-Use(I)+0 → I.b + Успехи Ран/Структуры).
//   • Стадия 4: Фазовый Шаг (1⚙), Фазовый Рефлекс (1⚙), Фазовая Блокировка (2⚙).
//   • Стадия 5: Узурпация Командования (2⚙, Tech-Use(I)−30 vs W+20).
//   Предел Порабощённых: I.b; со Стадии 2 — I.b + P.b; со Стадии 5 ещё +I.b.
// ════════════════════════════════════════════════════════════════════════
import { evalTest, signedDeg, testOpts } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "./core.mjs";

const SYS = "warhammer-dbc";
const DialogV2 = () => foundry.applications.api.DialogV2;

export function hackState(actor) {
  const f = actor?.getFlag(SYS, "nlHack") || {};
  return {
    hacking: Array.isArray(f.hacking) ? f.hacking : [],
    slaves: Array.isArray(f.slaves) ? f.slaves : [],
    livingMetal: Math.max(0, Number(f.livingMetal) || 0),
    masked: !!f.masked,
    overclocked: (f.overclocked && typeof f.overclocked === "object") ? f.overclocked : {}
  };
}
const save = (actor, st) => actor.update({
  [`flags.${SYS}.nlHack`]: {
    hacking: st.hacking, slaves: st.slaves,
    livingMetal: Math.max(0, Number(st.livingMetal) || 0), masked: !!st.masked,
    overclocked: (st.overclocked && typeof st.overclocked === "object") ? st.overclocked : {}
  }
});

const ch = (a, k, f = "total") => Number(a?.system?.characteristics?.[k]?.[f]) || 0;
const techUse = (a) => Number(a?.system?.skills?.techUse?.total) || 0;
const necronLore = (a) => {
  const arr = a?.system?.groupSkills?.forbiddenLore || [];
  const hit = arr.find(s => /некрон|necron/i.test(String(s?.specialty || "")));
  if (hit && Number(hit.total) > 0) return Number(hit.total);
  // Реестр Оссуария: все Forbidden Lore (Xenos) считаются минимум на +10 (т.е. I + 10)
  return ch(a, "int") + 10;
};
const stage = (a) => Number(a?.getFlag(SYS, "nl")?.necroStage) || 0;
const guard = (t) => ch(t, "int") > ch(t, "wp") ? { k: "int", label: "I", v: ch(t, "int") } : { k: "wp", label: "W", v: ch(t, "wp") };
const sizeBonus = (t) => Math.max(0, Number(t?.system?.sizeTotal ?? t?.system?.size) || 0) * 10;
const target = () => [...(game.user?.targets ?? [])].map(t => t.actor).find(Boolean) || null;

/** Предел Порабощённых по Стадиям (Revised): ½ I.b▲ → (ст. 2) I.b → (ст. 5) I.b + ½ P.b▲. */
export function slaveLimit(actor) {
  const ib = ch(actor, "int", "bonus"), pb = ch(actor, "per", "bonus"), st = stage(actor);
  if (st >= 5) return ib + Math.ceil(pb / 2);
  if (st >= 2) return ib;
  return Math.max(1, Math.ceil(ib / 2));
}

/** Списание Когниции, если у персонажа заведён запас; при нехватке предупреждает, но не ломает бросок. */
async function spendCog(actor, n) {
  if (!n) return true;
  const cog = actor?.system?.cognition;
  if (!cog || !Number(cog.max)) return true;
  const cur = Number(cog.value) || 0;
  if (cur < n) { ui.notifications.warn(`Недостаточно Когниции (${cur}/${n}⚙).`); return false; }
  await actor.update({ "system.cognition.value": Math.max(0, cur - n) });
  return true;
}

const roll = async (actor, charKey, baseThr) => {
  const fatPen = actor ? evaluateFatiguePenalty(actor, charKey).penalty : 0;
  const thr = baseThr + fatPen;
  const opts = actor ? testOpts(actor, charKey) : {};
  const r = await new Roll("1d100").evaluate();
  return { r, thr, fatPen, t: evalTest(r.total, thr, opts), s: signedDeg(r.total, thr, opts) };
};
const line = (who, x) => `<div class="roll-threshold">${who}: порог <b>${x.thr}</b>${x.fatPen ? ` (Усталость ${x.fatPen})` : ""}, бросок <b>${x.r.total}</b> — ${x.t.success ? `успех ${x.t.deg} ст.` : `провал ${x.t.deg} ст.`}${x.t.critFail ? " (крит. провал)" : ""}</div>`;
const card = (title, body) => `<div class="wh-roll-result nl-card"><div class="roll-header">${gi("cog")} ${title}</div>${body}</div>`;
const post = (actor, title, body, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }),
  rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined,
  content: card(title, body)
}));

/** Консоль Некрокузнеца на вкладке НОЧЬ. */
export function hackSection(actor) {
  const st = hackState(actor), max = slaveLimit(actor), stg = stage(actor);
  const ib = ch(actor, "int", "bonus"), pb = ch(actor, "per", "bonus"), it = ch(actor, "int");

  const hackingChips = st.hacking.map((h, i) => `<span class="nlh-slave" data-tooltip="Парализован Взломанным Протоколом (${h.hours || "?"} ч до порабощения)">
    ${gi("padlock")}${esc(h.name)}${h.hours ? ` <small>${h.hours}ч</small>` : ""}
    <a data-nl="hack-done" data-i="${i}" data-tooltip="Завершить взлом: сделать Порабощённым"><i class="fa-solid fa-check"></i></a>
    <a data-nl="hack-drop" data-i="${i}" data-tooltip="Прервать связь"><i class="fa-solid fa-xmark"></i></a></span>`).join("");

  const slaveChips = st.slaves.map((s, i) => `<span class="nlh-slave ${s.tapped ? "is-tapped" : ""}">
    ${gi(s.tapped ? "lightning-helix" : "crossed-chains")}${esc(s.name)}${s.tapped ? " <small>⚡питание</small>" : ""}
    <a data-nl="slave-tap" data-i="${i}" data-tooltip="${s.tapped ? "Отключить от энергоустройства" : "Подключить к питанию (5 Ходов, Tech-Use(I)−20)"}"><i class="fa-solid fa-bolt"></i></a>
    <a data-nl="slave-del" data-i="${i}" data-tooltip="Освободить / уничтожен"><i class="fa-solid fa-xmark"></i></a></span>`).join("");

  const lmBar = stg >= 1 ? `<div class="nlh-row">
    <span class="nlh-name">${gi("metal-bar")}Живой Металл <b>${st.livingMetal}</b> <small>(R2: 10 · R3: 20 · R4: 30)</small></span>
    <a data-nl="lm-delta" data-d="-1" data-tooltip="Потратить 1 Ед. Живого Металла"><i class="fa-solid fa-minus"></i></a>
    <a data-nl="lm-delta" data-d="1" data-tooltip="Добавить 1 Ед. Живого Металла"><i class="fa-solid fa-plus"></i></a>
    <button type="button" data-nl="lm-salvage" data-tooltip="Ковка Некродермиса: 10 мин разборки, Tech-Use+0 (мастерская) или −20 (поле) → +1 Ед. ЖМ">${gi("spanner")}Разборка</button></div>` : "";

  const btns = [
    `<button type="button" data-nl="necro-protocol" data-tooltip="Взломанный Протокол (Полное): встречный Tech-Use(I)−10 vs W/I цели (+10 за Размер > 0) в ${ib} м">${gi("circuitry")}Взломанный Протокол</button>`
  ];
  if (stg >= 2) {
    btns.push(`<button type="button" data-nl="necro-mask" class="${st.masked ? "on" : ""}" data-tooltip="Ноосферное Единение · Маскировка сигнала: 10 мин, 1⚙, Процесс (1), до ${ib} Порабощённых в ${ib * 10} м">${gi("hooded-figure")}${st.masked ? "Снять маскировку" : "Маскировка (1⚙)"}</button>`);
    btns.push(`<button type="button" data-nl="necro-overclock" ${st.slaves.length ? "" : "disabled"} data-tooltip="Расширенная Матрица (1/бой на конструкт, своб., 1 Очко Бесчестия): +20 WS, BS, S, A; затем 2d10 Структуры и Оглушён 1d5 Раундов">${gi("lightning-storm")}Форсаж (+20)</button>`);
  }
  if (stg >= 3) {
    btns.push(`<button type="button" data-nl="necro-recon" data-tooltip="Импульс Реконструкции (Полное, 1⚙): Tech-Use(I)+0 → цель восстанавливает I.b (${ib}) Ран/Структуры (1/сцену на цель)">${gi("heart-plus")}Реконструкция (1⚙)</button>`);
  }
  if (stg >= 4) {
    const halfIb = Math.ceil(ib / 2);
    btns.push(`<button type="button" data-nl="necro-pstep" data-tooltip="Фазовый Шаг (1/Раунд, Полудействие, 1⚙): Tech-Use(I)+0 → перенос на ${ib} м без Свободных Атак">${gi("portal")}Фазовый Шаг (1⚙)</button>`);
    btns.push(`<button type="button" data-nl="necro-preflex" data-tooltip="Фазовый Рефлекс (1/Раунд, Реакция, 2⚙): Tech-Use(I)−20 → уход от одиночного попадания (не против Warp Weapon/площадных) и смещение на ${halfIb} м">${gi("shield-reflect")}Фазовый Рефлекс (2⚙)</button>`);
    btns.push(`<button type="button" data-nl="necro-plock" data-tooltip="Фазовая Блокировка (Полное, 2⚙): встречный Tech-Use(I)−20 vs W+0 в ${ib * 10} м → запрет фазирования на ${halfIb} Раундов">${gi("padlock")}Фаз. Блокировка (2⚙)</button>`);
  }
  if (stg >= 5) {
    btns.push(`<button type="button" data-nl="necro-sovereign" data-tooltip="Узурпация Командования (Полное, 2⚙): Tech-Use(I)−30 vs W+20 владельца сигнатуры → 1 ложный приказ до ${ib} конструктам в ${ib * 10} м">${gi("crown")}Узурпация (2⚙)</button>`);
  }

  return `<div class="nlh">
    <h5>${gi("circuitry")}Консоль Расхитителя Гробниц <em>Порабощённых ${st.slaves.length}/${max}${st.masked ? " · Маскировка (Процесс 1)" : ""}</em></h5>
    ${lmBar}
    ${hackingChips ? `<div class="nlh-slaves" data-tooltip="Парализованы Взломанным Протоколом (до W.b часов)">${hackingChips}</div>` : ""}
    ${slaveChips ? `<div class="nlh-slaves" data-tooltip="Порабощённые конструкты">${slaveChips}</div>` : (!hackingChips ? `<p class="nlt-hint">Отметьте рядовой конструкт некронов целью (в I.b = ${ib} м) и нажмите «Взломанный Протокол». Лимит Порабощённых: ${max}.</p>` : "")}
    <div class="nlt-btns">${btns.join("")}</div></div>`;
}

/** Базовый трейт: Взломанный Протокол — встречный Tech-Use(I)−10 vs W/I +10×Размер. */
export async function runBrokenProtocol(actor) {
  const tgt = target();
  if (!tgt) return ui.notifications.warn("Отметьте конструкт некронов целью (T).");
  const st = hackState(actor), uuid = tgt.uuid, name = tgt.name;
  if (st.slaves.some(s => s.uuid === uuid)) return ui.notifications.info(`${name} уже Порабощён.`);
  const g = guard(tgt), sz = sizeBonus(tgt), hours = Math.max(1, ch(tgt, "wp", "bonus"));
  const thrA = techUse(actor) - 10, thrB = g.v + sz;
  const a = await roll(actor, "int", thrA), b = await roll(tgt, g.k, thrB);
  const win = a.t.success && (!b.t.success || a.s > b.s);
  if (win && !st.hacking.some(h => h.uuid === uuid)) {
    st.hacking.push({ uuid, name, hours });
    await save(actor, st);
  }
  const out = win
    ? `<span class="roll-success">${esc(name)} парализован и обездвижен, пока Кузнец держит связь и не сходит с места. Через <b>${hours} ч</b> (W.b цели) непрерывного взлома конструкт станет Порабощённым (нажмите ✔ на вкладке НОЧЬ).</span>`
    : `<span class="roll-failure">Командная матрица ${esc(name)} устояла.</span>`;
  await post(actor, `Взломанный Протокол: ${esc(name)}`, `${line(esc(actor.name), a)}${line(`${esc(name)} (${g.label}${sz ? `+${sz}` : ""})`, b)}<div class="roll-outcome">${out}</div>`, [a.r, b.r]);
}

export async function finishBrokenProtocol(actor, i) {
  const st = hackState(actor), h = st.hacking[Number(i)];
  if (!h) return;
  st.hacking.splice(Number(i), 1);
  if (!st.slaves.some(s => s.uuid === h.uuid)) st.slaves.push({ uuid: h.uuid, name: h.name, tapped: false });
  let dropped = "";
  while (st.slaves.length > slaveLimit(actor)) dropped = st.slaves.shift()?.name || "";
  await save(actor, st);
  await post(actor, `Конструкт Порабощён: ${esc(h.name)}`, `<div class="roll-outcome"><span class="roll-success">${esc(h.name)} подчинён воле ${esc(actor.name)} и автоматически проваливает встречные тесты W против него.${dropped ? ` Предел превышен — потерян контроль над <b>${esc(dropped)}</b>.` : ""}</span></div>`);
}

export async function dropHacking(actor, i) {
  const st = hackState(actor); st.hacking.splice(Number(i), 1); await save(actor, st);
}

/** Подключение Порабощённого конструкта к энергоустройству (5 Ходов, Tech-Use(I)−20). */
export async function toggleSlavePowerTap(actor, i) {
  const st = hackState(actor), s = st.slaves[Number(i)];
  if (!s) return;
  if (s.tapped) {
    s.tapped = false;
    await save(actor, st);
    return post(actor, `Питание отключено: ${esc(s.name)}`, `<div class="roll-outcome">${esc(s.name)} отсоединён от энергоустройства.</div>`);
  }
  const thr = techUse(actor) - 20, a = await roll(actor, "int", thr);
  if (a.t.success) { s.tapped = true; await save(actor, st); }
  await post(actor, `Питание от конструкта: ${esc(s.name)}`, `${line(`${esc(actor.name)} (Tech-Use−20, 5 Ходов)`, a)}<div class="roll-outcome">${a.t.success
    ? `<span class="roll-success">${esc(s.name)} подключён к энергоустройству (−10 Ран и обездвижен на время подключения). Устройство не требует перезарядки и иммунно к Haywire; Критический Провал (96–00) → гаусс-разряд <b>1d10 E</b> всем в 1 м.</span>`
    : `<span class="roll-failure">Подключение не удалось.</span>`}</div>`, [a.r]);
}

export async function releaseSlave(actor, i) {
  const st = hackState(actor); st.slaves.splice(Number(i), 1); await save(actor, st);
}

/** Стадия 1: Единицы Живого Металла — ручной счётчик и разборка обломков. */
export async function deltaLivingMetal(actor, d) {
  const st = hackState(actor);
  st.livingMetal = Math.max(0, st.livingMetal + (Number(d) || 0));
  await save(actor, st);
}

export async function runSalvage(actor) {
  const mode = await DialogV2().wait({
    window: { title: "Ковка Некродермиса — разборка обломков" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p>10 минут на разборку неактивного или уничтоженного некронского устройства/конструкта (1 раз с объекта).</p>`,
    buttons: [
      { action: "shop", label: "Мастерская (Tech-Use+0)", default: true },
      { action: "field", label: "Полевые условия (Tech-Use−20)" }
    ]
  });
  if (!mode) return;
  const mod = mode === "field" ? -20 : 0;
  const thr = techUse(actor) + mod, a = await roll(actor, "int", thr);
  const st = hackState(actor);
  if (a.t.success) { st.livingMetal += 1; await save(actor, st); }
  await post(actor, "Ковка Некродермиса: Разборка", `${line(`${esc(actor.name)} (${mode === "field" ? "поле −20" : "мастерская +0"})`, a)}<div class="roll-outcome">${a.t.success
    ? `<span class="roll-success">Добыта <b>+1 Единица Живого Металла</b> (всего: <b>${st.livingMetal}</b>). Для Кузницы: R2 — 10, R3 — 20, R4 — 30.</span>`
    : `<span class="roll-failure">Извлечь пригодный Живой Металл не удалось.</span>`}</div>`, [a.r]);
}

/** Стадия 2: Маскировка ноосферного сигнала (1⚙, Процесс 1, Tech-Use−10 + For.Lore−10). */
export async function toggleSignalMask(actor) {
  const st = hackState(actor);
  if (st.masked) {
    st.masked = false; await save(actor, st);
    return post(actor, "Маскировка сигнала снята", `<div class="roll-outcome">Процесс (1) прекращён. Сломанный Резонанс снова заметен в Ноосфере.</div>`);
  }
  if (!await spendCog(actor, 1)) return;
  const thrT = techUse(actor) - 10, thrL = necronLore(actor) - 10;
  const rT = await roll(actor, "int", thrT), rL = await roll(actor, "int", thrL);
  const ok = rT.t.success && rL.t.success;
  if (ok) { st.masked = true; await save(actor, st); }
  const lim = ch(actor, "int", "bonus");
  await post(actor, "Ноосферное Единение: Маскировка сигнала", `${line("Tech-Use−10", rT)}${line("For.Lore (Necron)−10", rL)}<div class="roll-outcome">${ok
    ? `<span class="roll-success">Сигнатура Кузнеца и до <b>${lim}</b> Порабощённых в ${lim * 10} м замаскирована (<b>Процесс 1</b>): Помехи Сломанного Резонанса сняты, рядовым сенсорам <b>−20</b> на обнаружение.</span>`
    : `<span class="roll-failure">Провал маскировки! Активная Ноосфера может засечь попытку подмены — повторная попытка невозможна.</span>`}</div>`, [rT.r, rL.r]);
}

/** Стадия 2: Форсаж Порабощённого конструкта (1/бой на конструкт, 1 ОБ → +20 WS, BS, S, A). */
export async function runOverclock(actor) {
  const st = hackState(actor);
  if (!st.slaves.length) return ui.notifications.warn("Нет Порабощённых конструктов.");
  const fate = actor.system?.fate || {};
  const cur = Number(fate.value) || 0;
  if (cur < 1) {
    return ui.notifications.warn("Недостаточно Очков Бесчестия/Судьбы (нужно 1 для Форсажа конструкта).");
  }
  const combatId = game.combat?.id || "-";
  const usedMap = st.overclocked || {};
  const slaveKey = (s, idx) => String(s?.id || s?.uuid || `${s?.name || "slave"}_${idx}`).replace(/\./g, "_");
  const avail = st.slaves
    .map((s, idx) => ({ slave: s, key: slaveKey(s, idx) }))
    .filter(({ slave, key }) => usedMap[key] !== combatId && (!slave?.name || usedMap[slave.name] !== combatId));
  if (!avail.length) {
    return ui.notifications.warn("Все Порабощённые конструкты уже проходили Форсаж в этом бою (1/бой на конструкт).");
  }
  const picked = avail.length === 1 ? avail[0] : await DialogV2().wait({
    window: { title: "Форсаж Порабощённого конструкта" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p>Раз за бой на конструкт, 1 Очко Бесчестия (есть: <b>${cur}</b>): конструкт получает <b>+20 WS, BS, S, A</b> до начала следующего Хода, затем теряет <b>2d10 Структуры</b> и <b>Оглушён на 1d5 Раундов</b>.</p>`,
    buttons: avail.map((entry, i) => ({ action: `s${i}`, label: entry.slave.name, callback: () => entry }))
  });
  if (!picked) return;
  const pickName = picked.slave.name;
  await actor.update({ "system.fate.value": cur - 1 });
  st.overclocked = { ...usedMap, [picked.key]: combatId };
  await save(actor, st);
  await post(actor, `Форсаж конструкта: ${esc(pickName)}`, `<div class="roll-outcome"><span class="roll-success"><b>${esc(pickName)}</b> получает <b>+20 WS, BS, S, A</b> до начала своего следующего Хода (раз за бой на конструкт).</span></div>
    <div class="roll-threshold">После этого конструкт теряет <b>2d10 Структуры</b> и <b>Оглушён на 1d5 Раундов</b>.</div>`);
}

/** Стадия 3: Импульс Реконструкции (Полное, 1⚙, Tech-Use(I)+0 → I.b Ран/Структуры). */
export async function runReconstructionPulse(actor) {
  if (!await spendCog(actor, 1)) return;
  const thr = techUse(actor), a = await roll(actor, "int", thr), ib = ch(actor, "int", "bonus");
  const tgt = target();
  const heal = a.t.success ? ib : 0;
  await post(actor, `Импульс Реконструкции${tgt ? `: ${esc(tgt.name)}` : ""}`, `${line("Tech-Use(I)+0 (1⚙)", a)}<div class="roll-outcome">${a.t.success
    ? `<span class="roll-success">Цель восстанавливает <b>${heal}</b> Ран/Структуры (I.b, не выше максимума). 1/сцену на цель.</span>`
    : `<span class="roll-failure">Импульс рассеялся без эффекта.</span>`}</div>`, [a.r]);
}

/** Стадия 4: Фазовый Шаг (1⚙) / Фазовый Рефлекс (2⚙, ½ I.b▲ м) / Фазовая Блокировка (2⚙, ½ I.b▲ Раундов). */
export async function runPhaseAction(actor, kind) {
  const ib = ch(actor, "int", "bonus"), halfIb = Math.ceil(ib / 2);
  if (kind === "step") {
    if (!await spendCog(actor, 1)) return;
    const thr = techUse(actor), a = await roll(actor, "int", thr);
    return post(actor, "Фазовый Шаг", `${line("Tech-Use(I)+0 (Полудействие, 1⚙)", a)}<div class="roll-outcome">${a.t.success
      ? `<span class="roll-success">Пространственный перенос до <b>${ib} м</b> в видимую свободную точку сквозь обычные стены, без Свободных Атак.</span>`
      : `<span class="roll-failure">Фазовый сдвиг сорвался.</span>`}</div>`, [a.r]);
  }
  if (kind === "reflex") {
    if (!await spendCog(actor, 2)) return;
    const thr = techUse(actor) - 20, a = await roll(actor, "int", thr);
    return post(actor, "Фазовый Рефлекс", `${line("Tech-Use(I)−20 (1/Раунд, Реакция, 2⚙)", a)}<div class="roll-outcome">${a.t.success
      ? `<span class="roll-success">1 одиночное попадание проходит сквозь смещённое тело без урона (не против площадных, пространственных, антифазовых и Warp Weapon); смещение до <b>${halfIb} м</b>.</span>`
      : `<span class="roll-failure">Сместиться не успел — попадание проходит обычно.</span>`}</div>`, [a.r]);
  }
  if (kind === "lock") {
    const tgt = target();
    if (!await spendCog(actor, 2)) return;
    const thrA = techUse(actor) - 20, a = await roll(actor, "int", thrA);
    if (!tgt) {
      return post(actor, "Фазовая Блокировка", `${line("Tech-Use(I)−20 (Полное, 2⚙)", a)}<div class="roll-outcome">${a.t.success
        ? `<span class="roll-success">Встречный тест против W+0 цели (или Tech-Use+0 устройства) в ${ib * 10} м: при победе цель теряет фазирование/телепортацию на <b>${halfIb} Раундов</b>.</span>`
        : `<span class="roll-failure">Блокировка не сработала.</span>`}</div>`, [a.r]);
    }
    const thrB = ch(tgt, "wp"), b = await roll(tgt, "wp", thrB);
    const win = a.t.success && (!b.t.success || a.s > b.s);
    return post(actor, `Фазовая Блокировка: ${esc(tgt.name)}`, `${line(esc(actor.name), a)}${line(`${esc(tgt.name)} (W+0)`, b)}<div class="roll-outcome">${win
      ? `<span class="roll-success">${esc(tgt.name)} не может фазировать и телепортироваться <b>${halfIb} Раундов</b>.</span>`
      : `<span class="roll-failure">Цель сохранила пространственную подвижность.</span>`}</div>`, [a.r, b.r]);
  }
}

/** Стадия 5: Узурпация Командования (Полное, 2⚙, Tech-Use(I)−30 vs W+20 владельца сигнатуры). */
export async function runSovereignOverride(actor) {
  if (!await spendCog(actor, 2)) return;
  const tgt = target(), ib = ch(actor, "int", "bonus");
  const thrA = techUse(actor) - 30, a = await roll(actor, "int", thrA);
  const thrB = (tgt ? ch(tgt, "wp") : 50) + 20, b = await roll(tgt, "wp", thrB);
  const win = a.t.success && (!b.t.success || a.s > b.s);
  await post(actor, "Узурпация Командования", `${line("Tech-Use(I)−30 (2⚙)", a)}${line(`${tgt ? esc(tgt.name) : "Владелец сигнатуры"} (W+20)`, b)}<div class="roll-outcome">${win
    ? `<span class="roll-success">Ложный приказ внедрён! До <b>${ib}</b> рядовых конструктов династии в <b>${ib * 10} м</b> выполняют 1 приказ до конца следующего Раунда.</span>`
    : `<span class="roll-failure">Подмена командной сигнатуры отклонена сетью.</span>`}</div>`, [a.r, b.r]);
}

/** Подключение всех кнопок консоли Некрокузнеца (вызывается из tab.mjs). */
export function wireNecroConsole(on, actor) {
  on('[data-nl="necro-protocol"]', () => runBrokenProtocol(actor));
  on('[data-nl="hack-done"]', d => finishBrokenProtocol(actor, d.i));
  on('[data-nl="hack-drop"]', d => dropHacking(actor, d.i));
  on('[data-nl="slave-tap"]', d => toggleSlavePowerTap(actor, d.i));
  on('[data-nl="slave-del"]', d => releaseSlave(actor, d.i));
  on('[data-nl="lm-delta"]', d => deltaLivingMetal(actor, d.d));
  on('[data-nl="lm-salvage"]', () => runSalvage(actor));
  on('[data-nl="necro-mask"]', () => toggleSignalMask(actor));
  on('[data-nl="necro-overclock"]', () => runOverclock(actor));
  on('[data-nl="necro-recon"]', () => runReconstructionPulse(actor));
  on('[data-nl="necro-pstep"]', () => runPhaseAction(actor, "step"));
  on('[data-nl="necro-preflex"]', () => runPhaseAction(actor, "reflex"));
  on('[data-nl="necro-plock"]', () => runPhaseAction(actor, "lock"));
  on('[data-nl="necro-sovereign"]', () => runSovereignOverride(actor));
}

/** Совместимость со старым вызовом в boot.mjs (счётчика Перехвата больше нет). */
export async function resetHijack() { /* no-op в новой редакции */ }
