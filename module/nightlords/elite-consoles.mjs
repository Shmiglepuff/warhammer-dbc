// module/nightlords/elite-consoles.mjs
// ════════════════════════════════════════════════════════════════════════
//  Liber Noctis, гл. VI — пульты элиток на вкладке «Ночь» (2026-11-23):
//  Атраментар (Подопечный, Обидчики), Крылатый Ужас (высоты, Пике, Визг,
//  счёт убитых), Свежеватель (сбор, Нож Апотекария, Стимуляторы, Атлас),
//  Колдун Нострамо (Метки Кошмара, заряды Теней, гашение света), Контекар
//  (Летопись Пепла, Знатный Вызов, Чужая Слабость), Отряд Ужаса
//  (Испытательный Срок, счётная книга, Кровавая Ладонь).
//  Состояние — флаг nlCon {cid, sid, …}: боевое — по id боя, сценовое — по сцене.
// ════════════════════════════════════════════════════════════════════════
import { SYS, hasTalent, nightOp, esc, eliteRes, resValue, setRes, sceneState, LIGHT } from "./core.mjs";
import { nightCard } from "./boot.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { actorEliteList } from "../helpers/elites.mjs";

const cid = () => game.combat?.id || "-";
const sid = () => (canvas?.scene ?? game.scenes?.viewed)?.id || "-";
const roundKey = () => `${cid()}:${game.combat?.round ?? 0}`;
const say = (actor, title, body, rolls = []) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: nightCard(title, body), rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined });
const target = () => [...(game.user.targets || [])][0] || null;
const bonus = (a, k) => Number(a?.system?.characteristics?.[k]?.bonus) || 0;
const skill = (a, k) => Number(a?.system?.skills?.[k]?.total ?? (Number(a?.system?.characteristics?.int?.total) || 0) - 20);
const btn = (act, icon, label, tip = "", dis = false, extra = "") =>
  `<button type="button" class="nlc-btn" data-nlc="${act}" ${extra} ${dis ? "disabled" : ""} data-tooltip="${esc(tip)}"><i class="wh-gi gi-${icon}"></i><span>${label}</span></button>`;
const chip = (txt, act, data = "", tip = "") => `<span class="nlc-chip"><b>${esc(txt)}</b>${act ? `<a data-nlc="${act}" ${data} data-tooltip="${esc(tip)}"><i class="fa-solid fa-xmark"></i></a>` : ""}</span>`;

/** Состояние пульта: боевая часть сбрасывается со сменой боя, сценовая — со сменой сцены. */
function load(actor) {
  const s = actor?.getFlag?.(SYS, "nlCon") || {};
  const out = { ...s };
  if (s.cid !== cid()) { Object.assign(out, { cid: cid(), ward: null, avengers: [], intercept: "", kills: 0, screech: false, alt: "ground", challenge: null, weak: "" }); }
  if (s.sid !== sid()) { Object.assign(out, { sid: sid(), atlas: [], marks: [], ashes: [], hand: 0 }); }
  for (const k of ["avengers", "atlas", "marks", "ashes", "ledger"]) out[k] = Array.isArray(out[k]) ? out[k] : [];
  return out;
}
const save = (actor, st) => actor.setFlag(SYS, "nlCon", { ...st, cid: cid(), sid: sid() });
const engine = (actor, eliteName) => eliteRes(actor, eliteName);
async function spendRes(actor, n, what, eliteName) {
  const r = engine(actor, eliteName);
  if (!r) return false;
  const v = resValue(actor, r);
  if (v < n) { ui.notifications.warn(`${r.label}: нужно ${n}, есть ${v}.`); return false; }
  await setRes(actor, r, v - n); return true;
}
const gainRes = (actor, n, eliteName) => { const r = engine(actor, eliteName); return setRes(actor, r, resValue(actor, r) + n); };

// ═══════════════════════ Атраментар ═══════════════════════
function atramentar(actor, st) {
  const w = st.ward, used = st.intercept === roundKey();
  const wardTok = w ? fromUuidSync(w.uuid) : null, wa = wardTok?.actor;
  const hp = wa ? `${Number(wa.system?.wounds?.value) || 0}/${Number(wa.system?.wounds?.max) || 0} Ран` : "";
  return `<div class="nlc-row"><i class="wh-gi gi-checked-shield nlc-ic"></i><div class="nlc-main"><small>Подопечный</small><b>${w ? esc(w.name) : "не назван"}</b>${hp ? `<em>${hp}</em>` : ""}</div>
      ${w ? btn("at-guard", "shield", used ? "Удар принят" : "Принять удар", "Раз в Раунд без Реакции: атака по Подопечному в 2 м уходит в Атраментара. +1 Очко Клятвы.", used) : ""}
      ${btn("at-ward", "crosshair", w ? "Сменить" : "Назвать", "Выделите целью (T) союзника и нажмите")}</div>
    <div class="nlc-sub"><small>Обидчики</small> <span class="nlc-chips">${st.avengers.map((o, i) => chip(o.name, "at-kill", `data-i="${i}"`, "Убит Атраментаром: +1 Очко Клятвы, Ужас +1")).join("") || "<em>никто не ранил Подопечного</em>"}</span>
      ${btn("at-mark", "skull-crossed-bones", "+ Обидчик", "Выделите целью врага, ранившего Подопечного")}</div>
    <div class="nlc-acts">
      ${btn("at-terror", "horned-helm", st.armorTerror ? "Ужас в Латах ✓" : "Ужас в Латах (+2)", "Раз за сцену: появление терминатора в тьме даёт +2 Ужаса", !!st.armorTerror)}
      ${hasTalent(actor, "Shadow Step") ? btn("at-spend", "invisible", "Шаг Тени · 1", "Свободным действием к Подопечному на 2×SPD без атак по нему", false, 'data-n="1" data-what="Шаг Тени"') : ""}
      ${hasTalent(actor, "Vengeance of the Shadow") ? btn("at-spend", "sword-brandish", "Возмездие · 1", "Сразу Стандартная Атака ближнего боя по атаковавшему Подопечного", false, 'data-n="1" data-what="Возмездие Тени"') : ""}
      ${hasTalent(actor, "First Company Veteran") ? btn("at-spend", "perspective-dice-six-faces-random", "Переброс урона · 1", "Ещё один переброс урона в этом бою", false, 'data-n="1" data-what="Ветеран Первой Роты"') : ""}
      ${hasTalent(actor, "Last Watch") ? btn("at-last", "death-skull", "Последняя Стража", "Все Очки Клятвы: принять смертельное попадание по Подопечному, +1 AP за каждое") : ""}
    </div>`;
}
async function atAction(actor, st, act, d) {
  if (act === "at-ward") {
    const t = target(); if (!t?.actor) return ui.notifications.warn("Выделите целью (T) союзника.");
    st.ward = { uuid: t.document.uuid, name: t.name }; await save(actor, st);
    return say(actor, "Чёрная Стража", `${esc(actor.name)} встаёт за спиной <b>${esc(t.name)}</b>. Пока Подопечный жив и рядом, Атраментар не может быть Подавлен или Сбит с ног.`);
  }
  if (act === "at-guard") {
    if (st.intercept === roundKey()) return;
    st.intercept = roundKey(); await save(actor, st); await gainRes(actor, 1, "Атраментар");
    return say(actor, "Удар принят", `${esc(actor.name)} принимает атаку по <b>${esc(st.ward?.name || "Подопечному")}</b> на себя (без Реакции). <b>+1 Очко Клятвы.</b>`);
  }
  if (act === "at-mark") {
    const t = target(); if (!t?.actor) return ui.notifications.warn("Выделите целью врага.");
    if (st.avengers.length >= bonus(actor, "t")) return ui.notifications.warn("Обидчиков не больше T.b.");
    if (!st.avengers.some(o => o.uuid === t.document.uuid)) st.avengers.push({ uuid: t.document.uuid, name: t.name });
    await save(actor, st);
    return say(actor, "Обидчик", `<b>${esc(t.name)}</b> ранил Подопечного. Атаки ${esc(actor.name)} по нему +10; выйти из ближнего боя с ним — только с тестом Страха (1).`);
  }
  if (act === "at-kill") {
    const o = st.avengers.splice(Number(d.i), 1)[0]; if (!o) return;
    await save(actor, st); await gainRes(actor, 1, "Атраментар"); await nightOp({ terror: 1, reason: `Атраментар казнил обидчика: ${o.name}` });
    return say(actor, "Месть Чёрной Стражи", `<b>${esc(o.name)}</b> мёртв. <b>+1 Очко Клятвы</b>, Ужас сцены <b>+1</b>.`);
  }
  if (act === "at-terror") {
    if (st.armorTerror) return;
    st.armorTerror = true; await save(actor, st);
    await nightOp({ terror: 2, reason: `Ужас в Латах (${actor.name})` });
    return say(actor, "Ужас в Латах", `${esc(actor.name)} ступает из тени в терминаторских латах: Ужас сцены <b>+2</b>.`);
  }
  if (act === "at-spend") { if (await spendRes(actor, Number(d.n), d.what, "Атраментар")) say(actor, d.what, `${esc(actor.name)} тратит ${d.n} Очко Клятвы.`); return; }
  if (act === "at-last") {
    const r = engine(actor, "Атраментар"), v = resValue(actor, r); if (v < 1) return ui.notifications.warn("Нужно хотя бы 1 Очко Клятвы.");
    await setRes(actor, r, 0);
    return say(actor, "Последняя Стража", `${esc(actor.name)} принимает смертельное попадание по Подопечному на себя: <b>+${v} AP</b> против него.`);
  }
}

// ═══════════════════════ Крылатый Ужас ═══════════════════════
const ALT = { ground: ["Земля", "mountains"], flight: ["Полёт", "bat-wing"], high: ["Высота", "falling"] };
function wingedTerror(actor, st) {
  const seg = Object.entries(ALT).map(([k, [l, g]]) => `<button type="button" class="nlc-seg ${st.alt === k ? "on" : ""}" data-nlc="wt-alt" data-alt="${k}"><i class="wh-gi gi-${g}"></i>${l}</button>`).join("");
  const tip = { ground: "Обычный бой.", flight: "Без Flyer его бьют в ближнем бою только Реакцией.", high: "10+ м: ближний бой невозможен, стрельба по нему −10. Пике — Натиск с Высоты." }[st.alt];
  return `<div class="nlc-segs">${seg}</div><p class="nlt-hint">${tip}</p>
    <div class="nlc-acts">
      ${btn("wt-dive", "falling", "Пике", "Натиск с Высоты: +10 к атаке, не видевшая его цель Застигнута Врасплох" + (hasTalent(actor, "Talon Dive") ? "; Пике Когтей: +1d10 урона" : ""), st.alt !== "high")}
      ${btn("wt-screech", "screaming", st.screech ? "Визг издан" : "Визг", "Раз за бой: цели в 10 м — тест Шока −10", st.screech)}
      ${btn("wt-kill", "death-skull", `Убил: ${st.kills || 0}`, "Счёт убитых своими руками — для «Ненасытности»")}
      ${btn("wt-hunger", "fangs-circle", "Конец боя", "Ненасытность: если он никого не убил, тест W−10")}
    </div>`;
}
async function wtAction(actor, st, act, d) {
  if (act === "wt-alt") { st.alt = d.alt; await save(actor, st); return; }
  if (act === "wt-dive") {
    const talon = hasTalent(actor, "Talon Dive");
    st.alt = "ground"; st.diveReady = roundKey(); await save(actor, st);
    return say(actor, "Пике", `${esc(actor.name)} падает с неба: <b>+10</b> к следующей атаке в этом Раунде${talon ? " и <b>+1d10</b> урона (Пике Когтей — включите в диалоге атаки)" : ""}, цель, не видевшая его, Застигнута Врасплох.`);
  }
  if (act === "wt-screech") { st.screech = true; await save(actor, st); return say(actor, "Визг Крылатого", "Все цели в 10 м проходят тест <b>Шока −10</b>."); }
  if (act === "wt-kill") { st.kills = (st.kills || 0) + 1; await save(actor, st); return; }
  if (act === "wt-hunger") {
    if ((st.kills || 0) > 0) return say(actor, "Ненасытность", `Ночь была сытой: ${st.kills} убит(о) своими руками.`);
    const thr = (Number(actor.system.characteristics?.wp?.total) || 0) - 10, r = await new Roll("1d100").evaluate();
    const t = evalTest(r.total, thr, testOpts(actor, "wp"));
    return say(actor, "Ненасытность", `Бой окончен, а он никого не убил. Тест W−10 (${thr}): <b>${r.total}</b> — ${t.success ? "сдержался" : "<b>бросается на ближайшее живое существо</b>: пленника, слугу или раненого брата"}.`, [r]);
  }
}

// ═══════════════════════ Свежеватель ═══════════════════════
function flayer(actor, st) {
  return `<div class="nlc-acts">
      ${btn("fl-harvest", "test-tubes", "Сбор Геносемени", "10 минут, тест Medicae−10: прогеноиды Астартес — 2 Склянки, органы чемпиона Inf 30+ — 1")}
      ${btn("fl-heal", "syringe", "Нож Апотекария · 1", "Цель — союзник: 1d5 Ран и игнор одного Крит. Эффекта до конца сцены")}
      ${hasTalent(actor, "Combat Stimms") ? btn("fl-stimm", "fizzing-flask", "Стимуляторы · 1", "Цель: на 1d5 Раундов +10 WS и S, Усталость не действует; после — 1 уровень Усталости") : ""}
      ${btn("fl-atlas", "open-book", "Вскрытие", "Цель — убитый или Беспомощный враг: Medicae+0, вид — в Атлас")}
      ${hasTalent(actor, "Skin Cloak") ? btn("fl-cloak", "wing-cloak", st.cloakTerror ? "Плащ из Кожи ✓" : "Плащ · +1 Ужас", "Раз за сцену при Крите в ближнем бою: +1 Ужас", !!st.cloakTerror) : ""}
    </div>
    <div class="nlc-sub"><small>Атлас Плоти</small> <span class="nlc-chips">${st.atlas.map((k, i) => chip(k, "fl-unatlas", `data-i="${i}"`, "Убрать")).join("") || "<em>пусто — вскрытий не было</em>"}</span></div>
    ${st.atlas.length ? `<p class="nlt-hint">Против видов из Атласа: <b>+2 Pen</b>, Крит. Эффекты <b>+${hasTrait(actor, "Анатомия Боли") ? 2 : 1}</b>; братьям, видевшим вскрытие, — +1 Pen.</p>` : ""}`;
}
const hasTrait = (a, n) => a.items.some(i => i.type === "trait" && i.name.startsWith(n));
async function medTest(actor, mod) {
  const thr = skill(actor, "medicae") + mod, r = await new Roll("1d100").evaluate();
  return { r, thr, ...evalTest(r.total, thr, testOpts(actor, "int")) };
}
async function flAction(actor, st, act, d) {
  if (act === "fl-harvest") {
    const t = await medTest(actor, -10);
    if (!t.success) return say(actor, "Сбор Геносемени", `Medicae−10 (${t.thr}): <b>${t.r.total}</b> — провал, ткани испорчены.`, [t.r]);
    const tgt = target()?.actor; const astartes = /astartes|космодесант/i.test(String(tgt?.system?.race || "")) || !!tgt?.system?.geneSeed?.legion;
    const n = astartes ? 2 : 1; await gainRes(actor, n, "Свежеватель");
    return say(actor, "Сбор Геносемени", `Medicae−10 (${t.thr}): <b>${t.r.total}</b> — ${tgt ? `${esc(tgt.name)}: ` : ""}<b>+${n} Склянк${n > 1 ? "и" : "а"}</b>.`, [t.r]);
  }
  if (act === "fl-heal" || act === "fl-stimm") {
    const t = target(); if (!t?.actor) return ui.notifications.warn("Выделите целью (T) союзника.");
    if (!(await spendRes(actor, 1, act, "Свежеватель"))) return;
    if (act === "fl-heal") {
      const r = await new Roll("1d5").evaluate(); const a = t.actor, cur = Number(a.system.wounds?.value) || 0, max = Number(a.system.wounds?.max) || 0;
      if (a.isOwner) await a.update({ "system.wounds.value": Math.min(max, cur + r.total) });
      return say(actor, "Нож Апотекария", `${esc(t.name)}: <b>+${r.total}</b> Ран${a.isOwner ? "" : " (ГМ внесёт)"}; до конца сцены игнорирует один Критический Эффект по выбору.`, [r]);
    }
    const r = await new Roll("1d5").evaluate();
    return say(actor, "Боевые Стимуляторы", `${esc(t.name)}: на <b>${r.total}</b> Раунд(ов) +10 WS и S, Усталость не действует; после — 1 уровень Усталости.`, [r]);
  }
  if (act === "fl-atlas") {
    const t = target(); if (!t?.actor) return ui.notifications.warn("Выделите целью убитого или Беспомощного врага.");
    if (st.atlas.length >= bonus(actor, "int")) return ui.notifications.warn("Атлас полон (I.b видов).");
    const m = await medTest(actor, 0);
    if (!m.success) return say(actor, "Вскрытие", `Medicae+0 (${m.thr}): <b>${m.r.total}</b> — тело не открыло тайн.`, [m.r]);
    const kind = t.actor.name.replace(/\s*\(.*\)\s*$/, "").replace(/\s+\d+$/, "");
    if (!st.atlas.includes(kind)) st.atlas.push(kind);
    await save(actor, st);
    const big = (Number(t.actor.system.characteristics?.inf?.total) || 0) >= 30 || !!t.actor.system?.geneSeed?.legion;
    if (big) await gainRes(actor, 1, "Свежеватель");
    return say(actor, "Атлас Плоти", `<b>${esc(kind)}</b> вскрыт: до конца сцены +2 Pen и Крит. Эффекты выше против этого вида.${big ? " <b>+1 Склянка.</b>" : ""}`, [m.r]);
  }
  if (act === "fl-unatlas") { st.atlas.splice(Number(d.i), 1); return save(actor, st); }
  if (act === "fl-cloak") {
    if (st.cloakTerror) return;
    st.cloakTerror = true; await save(actor, st);
    await nightOp({ terror: 1, reason: `Плащ из Кожи (${actor.name})` });
    return say(actor, "Плащ из Кожи", `Критический удар Свежевателя срывает трофей: Ужас сцены <b>+1</b>.`);
  }
}

// ═══════════════════════ Колдун Нострамо ═══════════════════════
function sorcerer(actor, st) {
  const pr = Number(actor.system.psyker?.rating) || 1, ch = actor.getFlag(SYS, "nlShadowCharge") || {};
  const light = sceneState().light;
  return `<div class="nlc-acts">
      ${btn("so-charge", "third-eye", ch.manifest ? "Заряд: +5 ✓" : "Заряд +5 · 1", "Следующая психосила колдуна: +5 к манифестации", !!ch.manifest, 'data-k="manifest"')}
      ${btn("so-charge", "vortex", ch.phen ? "Заряд: −10 ✓" : "Феномены −10 · 1", "Следующая психосила колдуна: −10 к броску Феноменов", !!ch.phen, 'data-k="phen"')}
      ${btn("so-dark", "night-sky", "Погасить свет · 2", `Свет гаснет в радиусе PR×5 м (сейчас: ${LIGHT[light]?.label || light})`, light === "dark")}
      ${hasTalent(actor, "Eye of the Storm") ? btn("so-storm", "lightning-storm", "Око Бури", "Молния в точку в PR×10 м: 1d10+PR E, Shocking") : ""}
      ${hasTalent(actor, "Waking Nightmare") ? btn("so-wake", "screaming", "Кошмар Наяву", "Потратить Тени: враги в PR×2 м — тест Страха с этим рейтингом (≤ 4)") : ""}
      ${hasTalent(actor, "Lord of Midnight") ? btn("so-midnight", "moon", "Владыка Полуночи", "Раз за сессию: Тьма в PR×50 м, +3 Ужаса и полный запас Теней") : ""}
    </div>
    <div class="nlc-sub"><small>Метки Кошмара (${st.marks.length}/${pr})</small> <span class="nlc-chips">${st.marks.map((m, i) => chip(m.name, "so-unmark", `data-i="${i}"`, "Снять Метку")).join("") || "<em>нет</em>"}</span>
      ${btn("so-mark", "evil-eyes", "+ Метка", "Цель провалила Страх перед колдуном или поражена его силой")}
      ${st.marks.length ? btn("so-whisper", "screaming", "Шёпот смерти · 1", "Помеченный (цель) — тест Страха (1)") : ""}</div>`;
}
async function soAction(actor, st, act, d) {
  const pr = Number(actor.system.psyker?.rating) || 1;
  if (act === "so-charge") {
    if (!(await spendRes(actor, 1, "Заряд Теней", "Колдун Нострамо"))) return;
    const ch = { ...(actor.getFlag(SYS, "nlShadowCharge") || {}), [d.k]: true }; await actor.setFlag(SYS, "nlShadowCharge", ch);
    return say(actor, "Тень наготове", d.k === "manifest" ? "Следующая психосила: <b>+5 к манифестации</b>." : "Следующая психосила: <b>−10 к броску Феноменов</b>.");
  }
  if (act === "so-dark") {
    if (!(await spendRes(actor, 2, "Погасить свет", "Колдун Нострамо"))) return;
    await nightOp({ light: "dark", reason: "Колдун гасит свет", logAlways: true });
    return say(actor, "Ночь по слову колдуна", `Все источники света в радиусе <b>${pr * 5} м</b> гаснут. Сцена погружается во Тьму.`);
  }
  if (act === "so-storm") { const r = await new Roll(`1d10 + ${pr}`).evaluate(); return say(actor, "Око Бури", `Молния бьёт с тёмного неба: <b>${r.total}</b> E, Shocking.`, [r]); }
  if (act === "so-wake") {
    const r = engine(actor, "Колдун Нострамо"), v = Math.min(4, resValue(actor, r)); if (v < 1) return ui.notifications.warn("Нужна хотя бы 1 Тень.");
    await setRes(actor, r, resValue(actor, r) - v);
    return say(actor, "Кошмар Наяву", `Каждый враг в ${pr * 2} м проходит <b>тест Страха (${v})</b>.`);
  }
  if (act === "so-mark") {
    const t = target(); if (!t?.actor) return ui.notifications.warn("Выделите целью врага.");
    if (st.marks.length >= pr) return ui.notifications.warn(`Меток не больше PR (${pr}).`);
    if (!st.marks.some(m => m.uuid === t.document.uuid)) st.marks.push({ uuid: t.document.uuid, name: t.name });
    await save(actor, st);
    return say(actor, "Метка Кошмара", `<b>${esc(t.name)}</b> помечен: во тьме колдун чувствует его, психосилы по нему +5.`);
  }
  if (act === "so-unmark") { st.marks.splice(Number(d.i), 1); return save(actor, st); }
  if (act === "so-whisper") {
    const t = target(); const m = t && st.marks.find(x => x.uuid === t.document.uuid);
    if (!m) return ui.notifications.warn("Выделите целью Помеченного.");
    if (!(await spendRes(actor, 1, "Шёпот смерти", "Колдун Нострамо"))) return;
    return say(actor, "Шёпот смерти", `<b>${esc(m.name)}</b> слышит, как умрёт: <b>тест Страха (1)</b>.`);
  }
  if (act === "so-midnight") {
    await nightOp({ light: "dark", terror: 3, reason: `Владыка Полуночи (${actor.name})`, logAlways: true });
    await setRes(actor, engine(actor, "Колдун Нострамо"), pr);
    return say(actor, "Владыка Полуночи", `Тьма накрывает <b>${pr * 50} м</b>: Ужас сцены <b>+3</b>, Тени восполнены до максимума (<b>${pr}</b>).`);
  }
}

// ═══════════════════════ Контекар ═══════════════════════
function contekar(actor, st) {
  const n = st.ashes.length, weak = st.weak === roundKey() || st.weak === `${cid()}:${(game.combat?.round ?? 0) - 1}`;
  const tier = n >= 5 ? "Вычеркнута из истории: Ужас не ниже 6" : n >= 3 ? "Гнев знати: +10 к атакам, без Подавления" : `до гнева знати — ${3 - n}`;
  return `<div class="nlc-row"><i class="wh-gi gi-fire nlc-ic"></i><div class="nlc-main"><small>Летопись Пепла · ${n}</small><b>${tier}</b></div>
      ${btn("co-ash", "bright-explosion", "Разрушено!", "Значимый объект уничтожен: Ужас +2, Опустошение +1, выделенная Орда −1d5 Магнитуды")}</div>
    <div class="nlc-sub"><span class="nlc-chips">${st.ashes.map(x => chip(x, "")).join("") || "<em>в этой сцене ещё ничего не сожжено</em>"}</span></div>
    <div class="nlc-acts">
      ${btn("co-weak", "broken-shield", weak ? "Слабость: +20 ✓" : "Чужая Слабость", "Союзный командир провалил Command/Страх/Подавление: +20 к атакам до конца следующего Хода", weak)}
      ${hasTalent(actor, "Noble Challenge") ? btn("co-duel", "crossed-swords", st.challenge ? `Вызов: ${esc(st.challenge)}` : "Знатный Вызов", "Свободным действием вызвать вражеского командира (цель)") : ""}
      ${hasTalent(actor, "Pyre of the Unworthy") ? btn("co-spend", "fire", "Костёр · 1", "Поджечь разрушенный объект: зона 5 м горит до конца сцены", false, 'data-n="1" data-what="Костёр Недостойных"') : ""}
      ${hasTalent(actor, "Blood of the Nostramo Kings") ? btn("co-spend", "crown", "Кровь Королей · 2", "До конца боя союзники используют его Inf в тестах Страха и Подавления", false, 'data-n="2" data-what="Кровь Королей Нострамо"') : ""}
    </div>`;
}
async function coAction(actor, st, act, d) {
  if (act === "co-ash") {
    const name = await foundry.applications.api.DialogV2.prompt({ window: { title: "Летопись Пепла" }, classes: ["warhammer-dbc"], rejectClose: false,
      content: `<label>Что разрушено? <input type="text" name="what" placeholder="знамя, святыня, генератор…" autofocus/></label>`,
      ok: { label: "В летопись", callback: (e, b) => b.form.elements.what.value.trim() || "объект" } });
    if (!name) return;
    const terrorGain = hasTalent(actor, "Noble Wrath") ? 3 : 2;
    st.ashes.push(name); await save(actor, st); await gainRes(actor, 1, "Контекар");
    await nightOp({ terror: terrorGain, reason: `Выжженная Земля: ${name}` });
    const t = target(), rolls = []; let horde = "";
    if (t?.actor?.type === "horde") {
      const r = await new Roll("1d5").evaluate(); rolls.push(r);
      const mag = Number(t.actor.system.magnitude?.value ?? t.actor.system.magnitude) || 0;
      if (t.actor.isOwner) await t.actor.update({ [t.actor.system.magnitude?.value != null ? "system.magnitude.value" : "system.magnitude"]: Math.max(0, mag - r.total) });
      horde = ` Орда <b>${esc(t.name)}</b> теряет <b>${r.total}</b> Магнитуды.`;
    }
    const n = st.ashes.length;
    const extra = n === 3 ? " <b>Гнев знати пробуждён:</b> +10 к атакам, без тестов Подавления до конца сцены." : n === 5 ? " <b>Сцена вычеркнута из истории:</b> Ужас не падает ниже 6, пока Контекар здесь." : "";
    if (n === 5) await nightOp({ terror: { set: Math.max(6, sceneState().terror) }, reason: "Летопись Пепла: 5 записей" });
    return say(actor, "Выжженная Земля", `${esc(actor.name)} уничтожает: <b>${esc(name)}</b>. Ужас <b>+${terrorGain}</b>, Опустошение <b>+1</b>.${horde}${extra}`, rolls);
  }
  if (act === "co-weak") { st.weak = roundKey(); await save(actor, st); return say(actor, "Чужая Слабость", "Союзный командир дрогнул: <b>+20 к атакам</b> до конца следующего Хода — и право вызвать его на поединок после боя."); }
  if (act === "co-duel") {
    const t = target(); if (!t) return ui.notifications.warn("Выделите целью вражеского командира.");
    st.challenge = t.name; await save(actor, st);
    return say(actor, "Знатный Вызов", `${esc(actor.name)} вызывает <b>${esc(t.name)}</b> на поединок. Отказ лишает его Миньонов и Орды Командного Присутствия до конца сцены.`);
  }
  if (act === "co-spend") { if (await spendRes(actor, Number(d.n), d.what, "Контекар")) say(actor, d.what, `${esc(actor.name)} тратит ${d.n} Опустошения.`); return; }
}

// ═══════════════════════ Отряд Ужаса ═══════════════════════
const TIERS = [[0, 2, "Обречённый", "−10 к Charm и Command с братьями; вождь вправе казнить в конце сессии"], [3, 6, "Палач", "без изменений"],
  [7, 9, "Нужный", "+10 к Intimidate и Interrogate, ведёт Отряд Ужаса без теста"], [10, 10, "Прощённый", "раз за сессию снимает 1d5 Порчи; может просить вернуть имя"]];
const LEDGER = { sent: [1, "исполненный Приговор"], terror: [1, "действие Ужаса на 3+ Успеха"], head: [1, "голова врага Inf 40+"], fail: [-2, "проваленный приказ вождя"], flee: [-2, "бегство с поля боя"] };
function terrorSquad(actor, st) {
  const v = resValue(actor, engine(actor, "Отряд Ужаса")), t = TIERS.find(x => v >= x[0] && v <= x[1]) || TIERS[1];
  const led = Array.isArray(actor.getFlag(SYS, "nlLedger")) ? actor.getFlag(SYS, "nlLedger") : [];
  return `<div class="nlc-row"><i class="wh-gi gi-scales nlc-ic"></i><div class="nlc-main"><small>Испытательный Срок</small><b class="nlc-tier t-${t[2]}">${t[2]}</b><em>${t[3]}</em></div></div>
    <div class="nlc-acts">${Object.entries(LEDGER).map(([k, [n, l]]) => btn("ts-led", n > 0 ? "upgrade" : "broken-heart", `${n > 0 ? "+" : ""}${n} ${l.split(" ")[0]}`, l, false, `data-k="${k}"`)).join("")}
      ${btn("ts-hand", "hand", "Кровавая Ладонь", "Знак Ночи без теста: видевшие враги −10 к Страху до конца сцены")}
      ${v >= 10 ? btn("ts-forgive", "dove", "Очищение", "Прощённый: раз за сессию снять 1d5 Порчи") : ""}
      ${btn("ts-end", "hourglass", "Конец сессии", "Проверка Полезности: 0 — вождь вправе казнить")}</div>
    ${led.length ? `<ul class="nlc-ledger">${led.slice(0, 5).map(e => `<li class="${e.n > 0 ? "up" : "down"}"><b>${e.n > 0 ? "+" : ""}${e.n}</b> ${esc(e.l)}</li>`).join("")}</ul>` : ""}`;
}
async function tsAction(actor, st, act, d) {
  if (act === "ts-led") {
    const [n, l] = LEDGER[d.k]; await gainRes(actor, n, "Отряд Ужаса");
    const led = [{ n, l, t: Date.now() }, ...(actor.getFlag(SYS, "nlLedger") || [])].slice(0, 20); await actor.setFlag(SYS, "nlLedger", led);
    return say(actor, "Счётная книга вождя", `${esc(actor.name)}: <b>${n > 0 ? "+" : ""}${n} Полезность</b> — ${l}.`);
  }
  if (act === "ts-hand") {
    st.hand = (st.hand || 0) + 1; await save(actor, st);
    await nightOp({ terror: 1, reason: `Кровавая Ладонь (${actor.name})` });
    return say(actor, "Кровавая Ладонь", "На стене — отпечаток в крови (Знак Ночи без теста: Ужас сцены <b>+1</b>). Враги, увидевшие его, до конца сцены получают <b>−10 к тестам Страха</b> перед Повелителями Ночи.");
  }
  if (act === "ts-forgive") { const r = await new Roll("1d5").evaluate(); const c = Number(actor.system.corruption?.value) || 0; await actor.update({ "system.corruption.value": Math.max(0, c - r.total) }); return say(actor, "Прощённый", `Вождь принимает его службу: <b>−${r.total} Порчи</b>.`, [r]); }
  if (act === "ts-end") {
    const v = resValue(actor, engine(actor, "Отряд Ужаса"));
    return say(actor, "Конец сессии", v <= 0 ? `Полезность <b>0</b>. Вождь вправе <b>казнить</b> ${esc(actor.name)}.` : `Полезность <b>${v}</b>. ${esc(actor.name)} доживёт до следующей ночи.`);
  }
}

// ═══════════════════════ Диспетчер ═══════════════════════
const CONSOLES = {
  "Атраментар": [atramentar, atAction], "Крылатый Ужас": [wingedTerror, wtAction], "Свежеватель": [flayer, flAction],
  "Колдун Нострамо": [sorcerer, soAction], "Контекар": [contekar, coAction], "Отряд Ужаса": [terrorSquad, tsAction]
};
function actorConsoles(actor) {
  return actorEliteList(actor).map(n => CONSOLES[n] ? [n, CONSOLES[n]] : null).filter(Boolean);
}
export const hasEliteConsole = (actor) => actorConsoles(actor).length > 0;
export function eliteConsole(actor, eliteName = null) {
  const entries = eliteName
    ? (CONSOLES[eliteName] ? [[eliteName, CONSOLES[eliteName]]] : [])
    : actorConsoles(actor);
  if (!entries.length) return "";
  try { return entries.map(([name, c]) => `<div class="nlc" data-nlc-elite="${esc(name)}">${c[0](actor, load(actor))}</div>`).join(""); } catch (e) { console.error("Warhammer DBC | пульт элитки:", e); return ""; }
}
export function wireEliteConsole(root, actor, on) {
  const entries = actorConsoles(actor); if (!entries.length) return;
  on("[data-nlc]", (d, el) => {
    const targetElite = el?.closest?.("[data-nlc-elite]")?.dataset?.nlcElite;
    for (const [name, c] of entries) {
      if (targetElite && name !== targetElite) continue;
      c[1](actor, load(actor), d.nlc, d);
    }
  });
}

/** Заряд Теней колдуна — снимается психосилой (вызывается из окна манифестации). */
export async function takeShadowCharge(actor) {
  const ch = actor?.getFlag?.(SYS, "nlShadowCharge");
  if (!ch || (!ch.manifest && !ch.phen)) return { test: 0, phen: 0, note: "" };
  await actor.unsetFlag(SYS, "nlShadowCharge");
  return { test: ch.manifest ? 5 : 0, phen: ch.phen ? -10 : 0, note: `Тень колдуна:${ch.manifest ? " +5 к манифестации" : ""}${ch.phen ? " −10 к Феноменам" : ""}` };
}
