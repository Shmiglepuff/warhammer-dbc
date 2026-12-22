import { nightSupport } from "../elite/night-support.mjs";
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
import { SYS, hasTalent, fearless, nightOp, esc, eliteRes, resValue, setRes, sceneState, LIGHT } from "./core.mjs";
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
  if (s.cid !== cid()) { Object.assign(out, { cid: cid(), ward: null, avengers: [], intercept: "", kills: 0, screech: false, alt: "ground", challenge: null, weak: "", wakeUsed: false }); }
  if (s.sid !== sid()) { Object.assign(out, { sid: sid(), atlas: [], marks: [], ashes: [], hand: 0, weakUsed: false, nobleWrath: false, stormUsed: false, armorTerror: false, cloakTerror: false }); }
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
  let wardTok = null;
  if (w?.uuid && typeof fromUuidSync === "function") {
    try { wardTok = fromUuidSync(w.uuid); } catch { wardTok = null; }
  }
  const wa = wardTok?.actor;
  const hp = wa ? `${Number(wa.system?.wounds?.value) || 0}/${Number(wa.system?.wounds?.max) || 0} Ран` : "";
  return `<div class="nlc-row"><i class="wh-gi gi-checked-shield nlc-ic"></i><div class="nlc-main"><small>Подопечный</small><b>${w ? esc(w.name) : "не назван"}</b>${hp ? `<em>${hp}</em>` : ""}</div>
      ${w ? btn("at-guard", "shield", used ? "Удар принят" : "Принять удар", "Раз в Раунд без Реакции: атака по Подопечному в 2 м уходит в Атраментара. +1 Очко Клятвы.", used) : ""}
      ${btn("at-ward", "crosshair", w ? "Сменить" : "Назвать", "Выделите целью (T) союзника и нажмите")}</div>
    <div class="nlc-sub"><small>Обидчики</small> <span class="nlc-chips">${st.avengers.map((o, i) => chip(o.name, "at-kill", `data-i="${i}"`, "Убит Атраментаром: +1 Очко Клятвы, Ужас +1")).join("") || "<em>никто не ранил Подопечного</em>"}</span>
      ${btn("at-mark", "skull-crossed-bones", "+ Обидчик", "Выделите целью врага, ранившего Подопечного")}</div>
    <div class="nlc-acts">
      ${btn("at-terror", "horned-helm", st.armorTerror ? "Чёрная Стража ✓" : "Появление (+2 Ужас)", "Раз за сцену: эффектное появление Атраментара в сцене даёт +2 Ужаса", !!st.armorTerror)}
      ${hasTalent(actor, "Oathbound Stride") ? btn("at-spend", "invisible", "Шаг Клятвы · 1", "Раз в Раунд Свободным Действием к Подопечному на 1×SPD без Свободных Атак", false, 'data-n="1" data-what="Шаг Клятвы"') : ""}
      ${hasTalent(actor, "Vengeance of the Shadow") ? btn("at-spend", "sword-brandish", "Возмездие · 1", "Раз в Раунд: 1 Стандартная рукопашная атака по атаковавшему Подопечного", false, 'data-n="1" data-what="Возмездие Тени"') : ""}
      ${hasTalent(actor, "First Company Veteran") ? btn("at-spend", "perspective-dice-six-faces-random", "Переброс урона · 1", "Ещё один переброс урона в этом бою (макс. 1 на атаку)", false, 'data-n="1" data-what="Ветеран Первой Роты"') : ""}
      ${hasTalent(actor, "Last Watch") ? btn("at-last", "death-skull", "Последняя Стража", "Реакцией на 1×SPD, все Очки Клятвы: принять смертельное попадание по Подопечному, +1 AP за Очко (макс. +T.b)") : ""}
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
    const apGain = Math.min(v, bonus(actor, "t") || v);
    await setRes(actor, r, 0);
    return say(actor, "Последняя Стража", `${esc(actor.name)} Реакцией (до 1×SPD) принимает смертельное попадание по Подопечному на себя: <b>+${apGain} AP</b> (макс. +T.b). Если переживает удар — Unnatural T (+1) и Fear (2) до конца боя.`);
  }
}

// ═══════════════════════ Крылатый Ужас ═══════════════════════
const ALT = { ground: ["Земля", "mountains"], flight: ["Низкий Полёт", "bat-wing"], high: ["Высота", "falling"] };
function wingedTerror(actor, st) {
  const seg = Object.entries(ALT).map(([k, [l, g]]) => `<button type="button" class="nlc-seg ${st.alt === k ? "on" : ""}" data-nlc="wt-alt" data-alt="${k}"><i class="wh-gi gi-${g}"></i>${l}</button>`).join("");
  const tip = { ground: "Обычный бой.", flight: "2–9 м: атака в пролёте и выход из контакта провоцируют 1 Свободную Атаку (без Вольта/Выхода из Боя/Рывка); вне контакта недосягаем для пеших без древкового или Заготовленного Действия.", high: "10+ м: ближний бой без Flyer невозможен, стрельба по нему −10. Пике — Натиск с Высоты." }[st.alt];
  return `<div class="nlc-segs">${seg}</div><p class="nlt-hint">${tip}</p>
    <div class="nlc-acts">
      ${btn("wt-dive", "falling", "Пике", "Натиск с Высоты: +10 к попаданию, не видевшая его с начала прошлого Раунда цель не может Избегать" + (hasTalent(actor, "Talon Dive") ? "; Пике Когтей: +1d10 урона первого попадания" : ""), st.alt !== "high")}
      ${btn("wt-screech", "screaming", st.screech ? "Визг издан" : "Визг", "Раз за бой в Натиске с полёта: враги без Fearless в 10 м — тест Страха (1) с −10 (провал хотя бы одного → +1 Ужас)", st.screech)}
      ${btn("wt-kill", "death-skull", `Убил: ${st.kills || 0}`, "Счёт убитых своими руками — для «Ненасытности»")}
      ${btn("wt-hunger", "fangs-circle", "Конец боя", "Ненасытность: если никого не убил, тест W−10 (провал → Frenzy 1d5 Раундов)")}
    </div>`;
}
async function wtAction(actor, st, act, d) {
  if (act === "wt-alt") { st.alt = d.alt; await save(actor, st); return; }
  if (act === "wt-dive") {
    const talon = hasTalent(actor, "Talon Dive");
    st.alt = "ground"; st.diveReady = roundKey(); await save(actor, st);
    return say(actor, "Пике", `${esc(actor.name)} падает с Высоты: <b>+10</b> к попаданию${talon ? " и <b>+1d10</b> урона к первому попаданию (Пике Когтей)" : ""}; цель, не видевшая его с начала прошлого Раунда, <b>не может Избегать</b>.`);
  }
  if (act === "wt-screech") {
    const allies = new Set(Array.from(game.user.targets || [], t => t.actor).filter(a => a && nightSupport(a, "pack")?.from === actor.uuid));
    const radius = 10 + (hasTalent(actor, "Pack of Wings") ? allies.size * 5 : 0);
    st.screech = true;
    await save(actor, st);
    return say(actor, "Визг Крылатого", "Все враги без Fearless в " + radius + " м проходят тест <b>Страха (1) со штрафом −10</b>. Провал хотя бы одного даёт <b>+1 Ужас сцены</b>.");
  }
  if (act === "wt-kill") { st.kills = (st.kills || 0) + 1; await save(actor, st); return; }
  if (act === "wt-hunger") {
    if ((st.kills || 0) > 0) return say(actor, "Ненасытность", `Ночь была сытой: ${st.kills} убит(о) своими руками.`);
    const thr = (Number(actor.system.characteristics?.wp?.total) || 0) - 10, r = await new Roll("1d100").evaluate();
    const t = evalTest(r.total, thr, testOpts(actor, "wp"));
    return say(actor, "Ненасытность", `Бой окончен, а он никого не убил. Тест W−10 (${thr}): <b>${r.total}</b> — ${t.success ? "сдержался" : "<b>впадает в Frenzy на 1d5 Раундов и бросается на ближайшее живое существо</b>: пленника, слугу или раненого брата"}.`, [r]);
  }
}

// ═══════════════════════ Свежеватель ═══════════════════════
function flayer(actor, st) {
  return `<div class="nlc-acts">
      ${btn("fl-harvest", "test-tubes", "Сбор Геносемени", "2 Полных действия в бою (Medicae−10) или 1 мин вне боя (Medicae+0): прогеноиды Астартес — 2 Склянки, органы чемпиона/чудовища Inf 30+ — 1")}
      ${btn("fl-heal", "syringe", "Нож Апотекария · 1", "Цель — союзник (1/Раунд на цель): 1d5 Ран и снятие штрафов одного Крит. Эффекта до конца сцены")}
      ${hasTalent(actor, "Combat Stimms") ? btn("fl-stimm", "fizzing-flask", "Стимуляторы · 1", "Цель: на 1d5 Раундов +10 WS и S, Усталость не действует; после — 1 уровень Усталости (дозы не складываются)") : ""}
      ${btn("fl-atlas", "open-book", "Вскрытие", "Цель — свежеубитый или Беспомощный враг: Medicae+0, вид — в Атлас (не более 1 Склянки с тела)")}
      ${hasTalent(actor, "Flayed Mantle") ? btn("fl-cloak", "wing-cloak", st.cloakTerror ? "Живая Мантия ✓" : "Живая Мантия · +1 Ужас", "Раз за сцену при Крит. Эффекте в ближнем бою: срывает лоскут кожи → +1 Ужас", !!st.cloakTerror) : ""}
    </div>
    <div class="nlc-sub"><small>Атлас Плоти</small> <span class="nlc-chips">${st.atlas.map((k, i) => chip(k, "fl-unatlas", `data-i="${i}"`, "Убрать")).join("") || "<em>пусто — вскрытий не было</em>"}</span></div>
    ${st.atlas.length ? `<p class="nlt-hint">Против видов из Атласа (рукопашные): <b>+2 Pen</b>, Крит. Эффекты <b>+1</b> (с Избирательной атакой макс. +2); братьям в КП — +1 Pen${hasTalent(actor, "Vivisector") ? " и +5 к попаданию" : ""}.</p>` : ""}`;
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
      const r = await new Roll("1d5").evaluate();
      const amount = Math.max(0, Number(r.total) || 0);
      const a = t.actor, cur = Number(a.system.wounds?.value) || 0, max = Number(a.system.wounds?.max) || 0;
      const crit = Math.max(0, Number(a.system.wounds?.critical) || 0);
      const critHeal = Math.min(crit, amount);
      const rem = amount - critHeal;
      const nextCrit = crit - critHeal;
      const nextW = Math.min(max, cur + rem);
      if (a.isOwner) {
        const upd = {};
        if (nextCrit !== crit) upd["system.wounds.critical"] = nextCrit;
        if (nextW !== cur) upd["system.wounds.value"] = nextW;
        if (Object.keys(upd).length) await a.update(upd);
      }
      const details = [];
      if (critHeal > 0) details.push(`Крит ${crit} → ${nextCrit}`);
      if (nextW !== cur || critHeal === 0) details.push(`Раны ${cur} → ${nextW}`);
      const statusNote = a.isOwner ? ` (${details.join(", ")})` : " (ГМ внесёт)";
      return say(actor, "Нож Апотекария", `${esc(t.name)}: <b>+${amount}</b> лечения${statusNote}; до конца сцены игнорирует один Критический Эффект по выбору.`, [r]);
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
    await nightOp({ terror: 1, reason: `Живая Мантия (${actor.name})` });
    return say(actor, "Живая Мантия", `Критический удар Свежевателя срывает трофей: Ужас сцены <b>+1</b>.`);
  }
}

// ═══════════════════════ Колдун Нострамо ═══════════════════════
function sorcerer(actor, st) {
  const pr = Number(actor.system.psyker?.rating) || 1, ch = actor.getFlag(SYS, "nlShadowCharge") || {};
  const light = sceneState().light;
  return `<div class="nlc-acts">
      ${btn("so-charge", "third-eye", ch.manifest ? "Заряд: +5 ✓" : "Заряд +5 · 1", "Следующая психосила колдуна: +5 к психотесту", !!ch.manifest, 'data-k="manifest"')}
      ${btn("so-charge", "vortex", ch.phen ? "Заряд: −10 ✓" : "Феномены −10 · 1", "Следующая психосила колдуна: −10 к броску Феноменов", !!ch.phen, 'data-k="phen"')}
      ${btn("so-dark", "night-sky", "Погасить свет · 2", `Раз в Раунд Своб.: гасит немагический свет в бPR×5 м до конца Раунда (сейчас: ${LIGHT[light]?.label || light})`, light === "dark")}
      ${hasTalent(actor, "Nostraman Tempest") ? btn("so-storm", "lightning-storm", st.stormUsed ? "Гроза Нострамо · 3" : "Гроза Нострамо", "Раз за сцену (повтор — 3 Тени), Полудействие, W+0: в бPR×10 м (3 м) 1d10+бPR E, Pen 2, Shocking (можно Уклониться); Яркий свет на Раунд (без сгорания своих Теней), затем Тьма") : ""}
      ${hasTalent(actor, "Waking Nightmare") ? btn("so-wake", "screaming", st.wakeUsed ? "Кошмар Наяву (1 ОБ)" : "Кошмар Наяву", "Раз за бой (повтор — 1 ОБ), Полное: 2/3/4 Тени → враги в бPR×2 м тест Fear (1/2/3)") : ""}
      ${hasTalent(actor, "Lord of Midnight") ? (() => { const mDone = st.midnightUsed === new Date().toDateString() || st.midnightUsed === true; return btn("so-midnight", "moon", mDone ? "Владыка Полуночи ✓" : "Владыка Полуночи", "Раз за сессию, Полное, 1 ОБ и тест W−10: Тьма в бPR×50 м, +3 Ужаса и Тени до макс. бPR", mDone); })() : ""}
    </div>
    <div class="nlc-sub"><small>Метки Кошмара (${st.marks.length}/${pr})</small> <span class="nlc-chips">${st.marks.map((m, i) => chip(m.name, "so-unmark", `data-i="${i}"`, "Снять Метку")).join("") || "<em>нет</em>"}</span>
      ${btn("so-mark", "evil-eyes", "+ Метка", "Враг провалил Страх перед колдуном или поражён его атакующей/ментальной силой")}
      ${st.marks.length ? btn("so-whisper", "screaming", "Шёпот смерти · 1", "Раз в Раунд в бPR×10 м: Помеченный без Fearless — тест Страха (1) (1/сцену на цель)") : ""}</div>`;
}
async function soAction(actor, st, act, d) {
  const pr = Number(actor.system.psyker?.rating) || 1;
  if (act === "so-charge") {
    if (!(await spendRes(actor, 1, "Заряд Теней", "Колдун Нострамо"))) return;
    const ch = { ...(actor.getFlag(SYS, "nlShadowCharge") || {}), [d.k]: true }; await actor.setFlag(SYS, "nlShadowCharge", ch);
    return say(actor, "Тень наготове", d.k === "manifest" ? "Следующая психосила: <b>+5 к психотесту</b>." : "Следующая психосила: <b>−10 к броску Феноменов</b>.");
  }
  if (act === "so-dark") {
    if (!(await spendRes(actor, 2, "Погасить свет", "Колдун Нострамо"))) return;
    await nightOp({ light: "dark", reason: "Колдун гасит свет", logAlways: true });
    return say(actor, "Ночь по слову колдуна", `Немагический свет в радиусе <b>${pr * 5} м</b> гаснет до конца Раунда. Сцена погружается во Тьму.`);
  }
  if (act === "so-storm") {
    if (st.stormUsed && !(await spendRes(actor, 3, "Гроза Нострамо (повтор)", "Колдун Нострамо"))) return;
    const thr = Number(actor.system?.characteristics?.wp?.total) || 0;
    const rt = await new Roll("1d100").evaluate();
    const res = evalTest(rt.total, thr, testOpts(actor, "wp"));
    st.stormUsed = true; await save(actor, st);
    if (!res.success) return say(actor, "Гроза Нострамо", `Психотест W+0 (${thr}): <b>${rt.total}</b> — провал, молния не сошла.`, [rt]);
    const r = await new Roll(`1d10 + ${pr}`).evaluate();
    await nightOp({ light: "bright", keepSorcererId: actor.uuid || actor.id, reason: `Вспышка Грозы Нострамо (${actor.name})`, logAlways: true });
    return say(actor, "Гроза Нострамо", `Психотест W+0 (${thr}): <b>${rt.total}</b> (успех). Тёмная молния в точку до ${pr * 10} м (радиус 3 м): <b>${r.total} E</b>, <b>Pen 2</b>, Shocking (можно Уклониться). Сцена на Раунд Ярко освещена (Тени колдуна не сгорают), затем гаснет до Тьмы.`, [rt, r]);
  }
  if (act === "so-wake") {
    const r = engine(actor, "Колдун Нострамо"), have = resValue(actor, r);
    if (have < 2) return ui.notifications.warn("Кошмар Наяву требует 2, 3 или 4 Тени.");
    const isRepeat = !!st.wakeUsed;
    const fate = Number(actor.system?.fate?.value) || 0;
    if (isRepeat && fate < 1) return ui.notifications.warn("Повтор Кошмара Наяву в этом бою требует 1 Очко Бесчестия/Судьбы.");
    let spent = 2;
    if (have > 2) {
      const maxSpend = Math.min(4, have);
      const btns = [];
      for (let n = 2; n <= maxSpend; n++) {
        btns.push({ action: `s${n}`, label: `${n} Тени → Fear (${n - 1})`, default: n === maxSpend, callback: () => n });
      }
      spent = await foundry.applications.api.DialogV2.wait({
        window: { title: "Кошмар Наяву" }, classes: ["warhammer-dbc"], rejectClose: false,
        content: `<p>Выберите, сколько Теней потратить (доступно <b>${have}</b>${isRepeat ? "; повтор в этом бою также стоит <b>1 ОБ/ОС</b>" : ""}):</p>`,
        buttons: btns
      });
      if (!spent) return;
    }
    if (isRepeat) await actor.update({ "system.fate.value": fate - 1 });
    const fearLvl = spent - 1; // 2→Fear(1), 3→Fear(2), 4→Fear(3)
    st.wakeUsed = true; await save(actor, st);
    await setRes(actor, r, have - spent);
    return say(actor, "Кошмар Наяву", `Потрачено <b>${spent} Теней</b>${isRepeat ? " и <b>1 ОБ/ОС</b>" : ""}: каждый враг в ${pr * 2} м проходит <b>тест Fear (${fearLvl})</b> (варп-эффект; блокируется аурой Парии).`);
  }
  if (act === "so-mark") {
    const t = target(); if (!t?.actor) return ui.notifications.warn("Выделите целью врага.");
    if (st.marks.length >= pr) return ui.notifications.warn(`Меток не больше бPR (${pr}).`);
    if (!st.marks.some(m => m.uuid === t.document.uuid)) st.marks.push({ uuid: t.document.uuid, name: t.name });
    await save(actor, st);
    return say(actor, "Метка Кошмара", `<b>${esc(t.name)}</b> помечен: во тьме и полутьме его Stealth против колдуна не работает, психосилы по нему +5.`);
  }
  if (act === "so-unmark") { st.marks.splice(Number(d.i), 1); return save(actor, st); }
  if (act === "so-whisper") {
    const t = target(); const m = t && st.marks.find(x => x.uuid === t.document.uuid);
    if (!m) return ui.notifications.warn("Выделите целью Помеченного.");
    if (!(await spendRes(actor, 1, "Шёпот смерти", "Колдун Нострамо"))) return;
    return say(actor, "Шёпот смерти", `<b>${esc(m.name)}</b> (в ${pr * 10} м, без Fearless) слышит, как умрёт: <b>тест Страха (1)</b> (варп-эффект, 1 раз за сцену на цель).`);
  }
  if (act === "so-midnight") {
    const today = new Date().toDateString();
    if (st.midnightUsed === today || st.midnightUsed === true) return ui.notifications.warn("Владыка Полуночи — раз за сессию.");
    const fate = Number(actor.system?.fate?.value) || 0;
    if (fate < 1) return ui.notifications.warn("Владыка Полуночи требует 1 Очко Бесчестия/Судьбы.");
    await actor.update({ "system.fate.value": fate - 1 });
    st.midnightUsed = today; await save(actor, st);
    const thr = (Number(actor.system?.characteristics?.wp?.total) || 0) - 10;
    const rt = await new Roll("1d100").evaluate();
    const res = evalTest(rt.total, thr, testOpts(actor, "wp"));
    if (!res.success) return say(actor, "Владыка Полуночи", `Потрачено 1 ОБ/ОС. Тест W−10 (${thr}): <b>${rt.total}</b> — провал, ночь не спустилась.`, [rt]);
    await nightOp({ light: "dark", terror: 3, reason: `Владыка Полуночи (${actor.name})`, logAlways: true });
    await setRes(actor, engine(actor, "Колдун Нострамо"), pr);
    return say(actor, "Владыка Полуночи", `Потрачено 1 ОБ/ОС. Тест W−10 (${thr}): <b>${rt.total}</b> (успех). Тьма накрывает <b>${pr * 50} м</b> до конца сцены: Ужас сцены <b>+3</b>, Тени восполнены до максимума (<b>${pr}</b>).`, [rt]);
  }
}

// ═══════════════════════ Контекар ═══════════════════════
function contekar(actor, st) {
  const n = st.ashes.length;
  const realN = st.ashes.filter(x => typeof x === "string" || x?.real !== false).length;
  const weak = st.weak === roundKey() || st.weak === `${cid()}:${(game.combat?.round ?? 0) - 1}`;
  const tier = (n >= 5 && realN >= 2) ? "Вычеркнута из истории: Ужас не ниже 6"
    : n >= 5 ? `5 записей (нужно ≥2 истинных объектов, сейчас ${realN})`
    : n >= 3 ? "Гнев знати: +10 к атакам, +20 к Подавлению"
    : `до гнева знати — ${3 - n}`;
  const labelOf = x => typeof x === "string" ? x : `${x.name}${x.real === false ? " (укр.)" : ""}`;
  const ashDone = Boolean(game.combat && st.ashRound === roundKey());
  return `<div class="nlc-row"><i class="wh-gi gi-fire nlc-ic"></i><div class="nlc-main"><small>Летопись Пепла · ${n} (ист. ${realN})</small><b>${tier}</b></div>
      ${btn("co-ash", "bright-explosion", ashDone ? "Разрушено ✓" : "Разрушено!", "Не чаще 1/Раунд: значимый объект (+2 Ужас, +1 Опустошение, Орда −1d5) или укрытие через «Стереть в Пыль» (+1 Ужас, +1 Опустошение)", ashDone)}</div>
    <div class="nlc-sub"><span class="nlc-chips">${st.ashes.map(x => chip(labelOf(x), "")).join("") || "<em>в этой сцене ещё ничего не сожжено</em>"}</span></div>
    <div class="nlc-acts">
      ${btn("co-weak", "broken-shield", weak ? "Слабость: +15 ✓" : st.weakUsed ? "Слабость исп." : "Чужая Слабость", "Раз за сцену: союзный командир провалил Command/Страх/Подавление → +15 к атакам до конца следующего Хода", weak || !!st.weakUsed)}
      ${hasTalent(actor, "Noble Wrath") ? btn("co-wrath", "crown", st.nobleWrath ? "Гнев Знати ✓" : "Гнев Знати", "Раз за бой Полудействием (повтор — 3 Опустошения): разрушения дают +3 Ужаса, при Ужасе 9+ Fearless рядовые тест W+10") : ""}
      ${hasTalent(actor, "Noble Challenge") ? btn("co-duel", "crossed-swords", st.challenge ? `Вызов: ${esc(st.challenge)}` : "Знатный Вызов", "Раз за бой Свободным Действием вызвать вражеского командира (Inf 30+)") : ""}
      ${hasTalent(actor, "Pyre of the Unworthy") ? btn("co-spend", "fire", "Костёр · 1", "Поджечь разрушенный объект или руины в 5 м: зона 5 м (Flame), враги без Fearless −10 Подавлению", false, 'data-n="1" data-what="Костёр Недостойных"') : ""}
    </div>`;
}
async function coAction(actor, st, act, d) {
  if (act === "co-ash") {
    if (game.combat && st.ashRound === roundKey()) {
      return ui.notifications.warn("Летопись Пепла: не чаще 1 раза за Раунд.");
    }
    const hasRaze = hasTalent(actor, "Raze and Ruin");
    const res = await foundry.applications.api.DialogV2.prompt({ window: { title: "Летопись Пепла" }, classes: ["warhammer-dbc"], rejectClose: false,
      content: `<label>Что разрушено? <input type="text" name="what" placeholder="знамя, святыня, генератор…" autofocus/></label>
        ${hasRaze ? `<label style="display:block;margin-top:6px"><input type="checkbox" name="cover"/> Обычное укрытие врагов («Стереть в Пыль»: +1 Ужас, без урона Орде, не засчитывается как истинный объект)</label>` : ""}`,
      ok: { label: "В летопись", callback: (e, b) => ({ name: b.form.elements.what.value.trim() || "объект", cover: !!b.form.elements.cover?.checked }) } });
    if (!res?.name) return;
    const isCover = !!res.cover;
    const terrorGain = isCover ? 1 : (st.nobleWrath ? 3 : 2);
    const terrorBefore = Number(sceneState().terror) || 0;
    st.ashes.push({ name: res.name, real: !isCover });
    if (game.combat) st.ashRound = roundKey();
    await save(actor, st); await gainRes(actor, 1, "Контекар");
    await nightOp({ terror: terrorGain, reason: `${isCover ? "Стереть в Пыль" : "Выжженная Земля"}: ${res.name}` });
    const t = target(), rolls = []; let horde = "";
    if (!isCover && t?.actor?.type === "horde") {
      if (fearless(t.actor)) {
        horde = ` Орда <b>${esc(t.name)}</b> (Fearless/Mindless) иммунна к потере Магнитуды.`;
      } else {
        const r = await new Roll("1d5").evaluate(); rolls.push(r);
        const mag = Number(t.actor.system.magnitude?.value ?? t.actor.system.magnitude) || 0;
        if (t.actor.isOwner) await t.actor.update({ [t.actor.system.magnitude?.value != null ? "system.magnitude.value" : "system.magnitude"]: Math.max(0, mag - r.total) });
        horde = ` Орда <b>${esc(t.name)}</b> теряет <b>${r.total}</b> Магнитуды${t.actor.isOwner ? "" : " (ГМ внесёт)"}.`;
      }
    }
    const n = st.ashes.length;
    const realN = st.ashes.filter(x => typeof x === "string" || x?.real !== false).length;
    const extra = n === 3 ? " <b>Гнев знати пробуждён:</b> +10 к атакам и +20 к тестам Подавления до конца сцены."
      : (n >= 5 && realN >= 2) ? " <b>Сцена вычеркнута из истории:</b> Ужас не падает ниже 6, пока Контекар на поле."
      : "";
    if (n >= 5 && realN >= 2 && (terrorBefore + terrorGain) < 6) {
      await nightOp({ terror: { set: 6 }, reason: "Летопись Пепла: 5 записей (≥2 истинных)" });
    }
    return say(actor, isCover ? "Стереть в Пыль" : "Выжженная Земля", `${esc(actor.name)} уничтожает: <b>${esc(res.name)}</b>. Ужас <b>+${terrorGain}</b>, Опустошение <b>+1</b>.${horde}${extra}`, rolls);
  }
  if (act === "co-wrath") {
    if (st.nobleWrath && !(await spendRes(actor, 3, "Гнев Знати (повтор)", "Контекар"))) return;
    st.nobleWrath = true; await save(actor, st);
    return say(actor, "Гнев Знати", `${esc(actor.name)} объявляет место недостойным существовать: до конца сцены разрушение значимых объектов даёт <b>+3 Ужаса</b> вместо +2, а при Ужасе 9+ даже Fearless рядовые обязаны пройти <b>W+10</b>.`);
  }
  if (act === "co-weak") {
    if (st.weakUsed) return ui.notifications.warn("Чужая Слабость уже использована в этой сцене (1 раз за сцену).");
    st.weak = roundKey(); st.weakUsed = true; await save(actor, st);
    return say(actor, "Чужая Слабость", "Союзный командир дрогнул: <b>+15 к атакам</b> до конца следующего Хода (1 раз за сцену) — и право вызвать его на поединок после боя.");
  }
  if (act === "co-duel") {
    const t = target(); if (!t) return ui.notifications.warn("Выделите целью вражеского командира (Inf 30+).");
    st.challenge = t.name; await save(actor, st);
    return say(actor, "Знатный Вызов", `${esc(actor.name)} вызывает <b>${esc(t.name)}</b> (Inf 30+) на поединок. Отказ лишает его подчинённых бонусов Командного Присутствия на <b>1d5 Раундов</b>. При принятии +10 WS; вмешательство чужих подчинённых накладывает на их отряд −10 к Морали.`);
  }
  if (act === "co-spend") { if (await spendRes(actor, Number(d.n), d.what, "Контекар")) say(actor, d.what, `${esc(actor.name)} тратит ${d.n} Опустошения.`); return; }
}

// ═══════════════════════ Отряд Ужаса ═══════════════════════
const TIERS = [[0, 2, "Обречённый", "−10 к Charm и Command с братьями; при 0 в конце сессии вождь вправе казнить без суда"], [3, 6, "Палач", "без изменений"],
  [7, 9, "Нужный", "+10 к Intimidate и Interrogate, командует Отрядом Ужаса без штрафов"], [10, 10, "Прощённый", "может вернуть имя или 1 раз за кампанию сбросить Полезность до 5 и снять 1d5 Безумия/Порчи"]];
const LEDGER = { sent: [1, "исполненный Приговор"], terror: [1, "действие Ужаса на 3+ Успеха (1/сцену)"], head: [1, "голова врага Inf 40+"], fail: [-2, "проваленный приказ вождя"], flee: [-2, "бегство с поля боя"] };
function terrorSquad(actor, st) {
  const v = resValue(actor, engine(actor, "Отряд Ужаса")), t = TIERS.find(x => v >= x[0] && v <= x[1]) || TIERS[1];
  const led = Array.isArray(actor.getFlag(SYS, "nlLedger")) ? actor.getFlag(SYS, "nlLedger") : [];
  const forgivenUsed = !!actor.getFlag(SYS, "nlForgivenUsed");
  return `<div class="nlc-row"><i class="wh-gi gi-scales nlc-ic"></i><div class="nlc-main"><small>Испытательный Срок</small><b class="nlc-tier t-${t[2]}">${t[2]}</b><em>${t[3]}</em></div></div>
    <div class="nlc-acts">${Object.entries(LEDGER).map(([k, [n, l]]) => btn("ts-led", n > 0 ? "upgrade" : "broken-heart", `${n > 0 ? "+" : ""}${n} ${l.split(" ")[0]}`, l, false, `data-k="${k}"`)).join("")}
      ${btn("ts-hand", "hand", st.hand ? "Кровавая Ладонь ✓" : "Кровавая Ладонь", "Знак Ночи без теста (лимит 1/сцену для прироста Ужаса): видевшие враги без Fearless −10 к Страху до конца сцены")}
      ${v >= 10 && !forgivenUsed ? btn("ts-forgive", "dove", "Очищение (1/камп.)", "Прощённый: 1 раз за кампанию сбросить Полезность до 5 и снять 1d5 Безумия или Порчи") : ""}
      ${btn("ts-end", "hourglass", "Конец сессии", "Проверка Полезности: при 0 вождь вправе казнить без суда")}</div>
    ${led.length ? `<ul class="nlc-ledger">${led.slice(0, 5).map(e => `<li class="${e.n > 0 ? "up" : "down"}"><b>${e.n > 0 ? "+" : ""}${e.n}</b> ${esc(e.l)}</li>`).join("")}</ul>` : ""}`;
}
async function tsAction(actor, st, act, d) {
  if (act === "ts-led") {
    const [n, l] = LEDGER[d.k]; await gainRes(actor, n, "Отряд Ужаса");
    const led = [{ n, l, t: Date.now() }, ...(actor.getFlag(SYS, "nlLedger") || [])].slice(0, 20); await actor.setFlag(SYS, "nlLedger", led);
    return say(actor, "Счётная книга вождя", `${esc(actor.name)}: <b>${n > 0 ? "+" : ""}${n} Полезность</b> — ${l}.`);
  }
  if (act === "ts-hand") {
    const first = !st.hand && !sceneState().used.includes("Знак Ночи");
    st.hand = (st.hand || 0) + 1; await save(actor, st);
    if (first) await nightOp({ terror: 1, used: "Знак Ночи", reason: `Кровавая Ладонь (${actor.name})` });
    return say(actor, "Кровавая Ладонь", `На стене — отпечаток в крови (Знак Ночи без теста${first ? ": Ужас сцены <b>+1</b>" : "; лимит прироста Ужаса от Знака Ночи в этой сцене уже исчерпан"}). Враги без Fearless, увидевшие знак, до конца сцены получают <b>−10 к тестам Страха</b> перед Повелителями Ночи.`);
  }
  if (act === "ts-forgive") {
    if (actor.getFlag(SYS, "nlForgivenUsed")) return ui.notifications.warn("Очищение «Прощённого» доступно только 1 раз за кампанию.");
    const mode = await foundry.applications.api.DialogV2.wait({
      window: { title: "Прощённый — 1 раз за кампанию" }, classes: ["warhammer-dbc"], rejectClose: false,
      content: `<p>Сбросить Полезность до <b>5</b> и снять <b>1d5</b> Безумия или Порчи (1 раз за кампанию)?</p>`,
      buttons: [
        { action: "cor", label: "Снять 1d5 Порчи", default: true },
        { action: "ins", label: "Снять 1d5 Безумия" }
      ]
    });
    if (!mode) return;
    const r = await new Roll("1d5").evaluate();
    const field = mode === "ins" ? "insanity" : "corruption";
    const cur = Number(actor.system?.[field]?.value) || 0;
    await actor.update({ [`system.${field}.value`]: Math.max(0, cur - r.total) }, { whNoClaim: true });
    await setRes(actor, engine(actor, "Отряд Ужаса"), 5);
    await actor.setFlag(SYS, "nlForgivenUsed", true);
    return say(actor, "Прощённый", `Вождь принимает службу ${esc(actor.name)}: Полезность сброшена до <b>5</b>, снято <b>−${r.total} ${mode === "ins" ? "Безумия" : "Порчи"}</b> (1 раз за кампанию).`, [r]);
  }
  if (act === "ts-end") {
    const v = resValue(actor, engine(actor, "Отряд Ужаса"));
    return say(actor, "Конец сессии", v <= 0 ? `Полезность <b>0</b>. Вождь вправе <b>казнить без суда</b> ${esc(actor.name)}.` : `Полезность <b>${v}</b>. ${esc(actor.name)} доживёт до следующей ночи.`);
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
const _consoleBusy = new WeakSet();

export function wireEliteConsole(root, actor, on) {
  const entries = actorConsoles(actor); if (!entries.length) return;
  on("[data-nlc]", async (d, el) => {
    if (_consoleBusy.has(actor)) return;
    const targetElite = el?.closest?.("[data-nlc-elite]")?.dataset?.nlcElite;
    if (!targetElite || !CONSOLES[targetElite]) return;
    const match = entries.find(([name]) => name === targetElite);
    if (!match) return;
    _consoleBusy.add(actor);
    try {
      await match[1][1](actor, load(actor), d.nlc, d);
    } finally {
      _consoleBusy.delete(actor);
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
