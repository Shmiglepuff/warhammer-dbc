// module/loyalists/corruption.mjs
// ════════════════════════════════════════════════════════════════════════
//  «Книга Трона», гл. VII «Порча среди Чистых»:
//   • Знаки Скверны лоялиста по Cor (10 / 21 / 40 / 60 / 80 / 100);
//   • пороги Безумия 20/40/60/80 — карточка с тестом W (−10 за каждый следующий);
//   • +10 к тестам Страха и Шока за каждые полные 20 Безумия (до +40);
//   • Падение (лоялист → Хаосит) и Искупление (Хаосит → лоялист) — мастер
//     перехода по правилам «Зеркала Добродетели».
//  Cor 21+ (Чудеса закрыты) и Cor 40+ (−1 к максимуму Очков Судьбы) считает actor.mjs.
// ════════════════════════════════════════════════════════════════════════
import { LOYAL_VIRTUES, loyalVirtueByKey } from "../constants/imperial-faith.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";

const SYS = "warhammer-dbc";
export const LOYAL_SIGNS = [
  { cor: 10, name: "Тёмные сны", text: "Кошмары, чужой шёпот в тишине. Псайкер чувствует Скверну тестом Psyniscience−20 в пределах PR×5 м." },
  { cor: 21, name: "Молчание Трона", text: "Чудеса Веры недоступны. Знамение не действует, пока Порча не опустится до 20 или ниже." },
  { cor: 40, name: "Тень на душе", text: "Максимум Очков Судьбы −1. Демоны получают +10 к атакам Одержимостью. Пси-трекеры и обереги реагируют как на одержимого (Psyniscience+0)." },
  { cor: 60, name: "Голос", text: "Раз в сессию Бог-отражение Добродетели предлагает силу: строка «Искушение» таблицы «Тирания Бога» (глава II)." },
  { cor: 80, name: "Трещина", text: "Прегрешения дают 1 Порчу от Провала даже при Очках Судьбы. Раз в сессию — тест W−10, при провале — Прегрешение по выбору ГМа." },
  { cor: 100, name: "Падение", text: "Персонаж Падает к Богу-отражению своей Добродетели." }
];
const INSANITY_STEPS = [20, 40, 60, 80];
// Зеркало Добродетели: Добродетель ↔ Бог (Вера ↔ Неделимый).
const MIRROR = { valour: "khorne", insight: "tzeentch", fortitude: "nurgle", perfection: "slaanesh", faith: "undivided" };
const GOD_RU = { khorne: "Кхорн", tzeentch: "Тзинч", nurgle: "Нургл", slaanesh: "Слаанеш", undivided: "Хаос Неделимый" };
const unmirror = (god) => Object.entries(MIRROR).find(([, g]) => g === god)?.[0] || "faith";

export const isLoyalist = (a) => a?.type === "character" && a.system?.alignment === "loyalist";
export const corOf = (a) => Number(a?.system?.corruption?.value) || 0;
export const insanityOf = (a) => Number(a?.system?.insanity?.value) || 0;
/** Активные Знаки Скверны (по возрастанию). */
export const activeSigns = (a) => LOYAL_SIGNS.filter(s => corOf(a) >= s.cor);
/** +10 к тестам Страха и Шока за каждые полные 20 Безумия (до +40) — только лоялистам по Книге Трона. */
export const insanityFearBonus = (a) => isLoyalist(a) ? Math.min(40, Math.floor(insanityOf(a) / 20) * 10) : 0;

const card = (title, body) => `<div class="wh-roll-result loy-card"><div class="roll-header">${gi("death-skull")} ${title}</div>${body}<div class="roll-threshold" style="font-size:.8em;opacity:.75">Книга Трона, гл. VII</div></div>`;

// ── Пороги: запоминаем старые значения до правки, сравниваем после ─────────
Hooks.on("preUpdateActor", (actor, change, options) => {
  if (!isLoyalist(actor)) return;
  if (!foundry.utils.hasProperty(change, "system.corruption") && !foundry.utils.hasProperty(change, "system.insanity")) return;
  options.whLoyalOld = { cor: corOf(actor), ins: insanityOf(actor) };
});
Hooks.on("updateActor", async (actor, change, options, userId) => {
  if (userId !== game.user.id || !options.whLoyalOld || !isLoyalist(actor)) return;
  const { cor, ins } = options.whLoyalOld;
  const newCor = corOf(actor), newIns = insanityOf(actor);
  const signs = LOYAL_SIGNS.filter(s => cor < s.cor && newCor >= s.cor);
  if (signs.length) ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id).concat(game.user.id),
    content: card(`Знак Скверны: ${esc(actor.name)}`, signs.map(s => `<div class="roll-outcome"><b>Cor ${s.cor}+ — ${esc(s.name)}.</b> ${s.text}</div>`).join("")
      + (signs.some(s => s.cor === 100) ? `<div class="roll-threshold">Откройте вкладку «Записи» → «Падение».</div>` : ""))
  });
  // Персистим уже пройденные пороги Безумия, чтобы повторное пересечение после лечения не запускало тест заново.
  const crossed = Array.isArray(actor.getFlag(SYS, "insanityCrossed")) ? [...actor.getFlag(SYS, "insanityCrossed")] : [];
  const steps = INSANITY_STEPS.filter(t => ins < t && newIns >= t && !crossed.includes(t));
  if (steps.length) {
    await actor.setFlag(SYS, "insanityCrossed", [...new Set([...crossed, ...steps])]);
    for (const t of steps) {
      const mod = -10 * INSANITY_STEPS.indexOf(t);
      ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: card(`Порог Безумия ${t}: ${esc(actor.name)}`, `<div class="roll-outcome">Тест <b>W${mod ? mod : "+0"}</b>. Провал — Ментальное Расстройство (корбук, стр. 473).</div>
          <button type="button" class="loy-ins-test" data-actor="${actor.uuid}" data-mod="${mod}">${gi("d10")} Тест W${mod ? mod : "+0"}</button>
          <div class="roll-threshold">Теперь +${insanityFearBonus(actor)} к тестам Страха и Шока; −${Math.floor(newIns / 20) * 5} к Charm и Inquiry с гражданскими${t >= 60 ? "; −10 против Одержимости и Тирании Бога" : ""}.</div>`)
      }, chatMode()));
    }
  }
  if (ins < 100 && newIns >= 100) {
    ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: card(`Слом (Безумие 100): ${esc(actor.name)}`,
        `<div class="roll-outcome"><b>Разум окончательно сломлен.</b> Выбор судьбы (Книга Трона, гл. VII): <b>Последний бой</b> (Мученичество), <b>Монастырь Тишины</b> или <b>Арко-плеть</b>.</div>`)
    }, chatMode()));
  }
});

// Кнопка теста W в карточке порога Безумия.
Hooks.on("renderChatMessageHTML", (msg, html) => {
  html.querySelector?.(".loy-ins-test")?.addEventListener("click", async (ev) => {
    const b = ev.currentTarget, actor = await fromUuid(b.dataset.actor);
    if (!actor?.isOwner) return ui.notifications.warn("Бросает владелец персонажа.");
    const { evalTest } = await import("../helpers/test.mjs");
    const thr = (Number(actor.system.characteristics?.wp?.total) || 0) + Number(b.dataset.mod || 0);
    const r = await new Roll("1d100").evaluate(), t = evalTest(r.total, thr);
    ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [r],
      content: card("Порог Безумия — тест W", `<div class="roll-threshold">Порог <b>${thr}</b>, бросок <b>${r.total}</b></div>
        <div class="roll-outcome">${t.success ? `<span class="roll-success">Выдержал (${t.deg} ст.).</span>` : `<span class="roll-failure">Провал (${t.deg} ст.): Ментальное Расстройство — бросок на вкладке Показателей («Расстройство»).</span>`}</div>`) }, chatMode()));
    b.disabled = true;
  });
});

// ── Падение ──────────────────────────────────────────────────────────────
export async function openFall(actor) {
  if (!isLoyalist(actor)) return;
  const virtue = loyalVirtueByKey(actor.system.virtue);
  // Сыны Проклятых Легионов (III, XII, XIV, XV) всегда падают к Богу-хозяину Геносемени (гл. II / VII).
  const owner = await import("./throne.mjs").then(m => m.godOwner(actor)).catch(err => { console.warn("warhammer-dbc | openFall godOwner:", err); return null; });
  const def = owner || MIRROR[actor.system.virtue] || "undivided";
  const cor = corOf(actor), forced = cor >= 100;
  const gods = Object.entries(GOD_RU).map(([k, n]) => `<option value="${k}" ${k === def ? "selected" : ""}>${n}${k === owner ? " — Бог-хозяин Геносемени" : k === def ? " — отражение Добродетели" : ""}</option>`).join("");
  const faithItems = actor.items.filter(i => (i.type === "trait" && /True Faith|Истинная Вера/i.test(i.name)) || (i.type === "talent" && i.system?.specialization === "Чудо Веры"));
  const { DialogV2 } = foundry.applications.api;
  const res = await DialogV2.prompt({
    window: { title: `Падение — ${actor.name}` },
    classes: ["warhammer-dbc"],
    content: `<div class="loy-dlg">
      <p>Ересь начинается с сомнения. ${forced ? "<b>Порча достигла 100 — Падение принудительное.</b>" : "Добровольное Падение: договор, жертва или имя Бога."}</p>
      <label>Бог <select name="god">${gods}</select></label>
      <p class="loy-hint">Доброд. <b>${esc(virtue?.label || "—")}</b> → Покровительство. Цены продвижений не меняются (для иного Бога — пересчёт по корбуку вручную).</p>
      <ul class="loy-list">
        <li>Влияние → Бесчестие с тем же значением; Очки Судьбы → Очки Бесчестия.</li>
        <li>Порча: ${forced ? "сбрасывается до 10" : `остаётся ${Math.max(10, cor)} (не ниже 10)`}.</li>
        <li>Знамение → Метка Бога (если было Знамение).</li>
        <li>Угасают Истинная Вера и Чудеса: ${faithItems.length ? faithItems.map(i => esc(i.name)).join(", ") : "их нет"}.</li>
        <li>Санкционированный псайкер — Связанный до первого Прорыва после Падения.</li>
      </ul>
      <label><input type="checkbox" name="secret"/> Тайный Отступник — скрывает Падение (тест Deceive+0 каждую сессию в имперском обществе)</label></div>`,
    ok: { label: "Пасть", icon: "fa-solid fa-skull", callback: (ev, btn) => ({ god: btn.form.elements.god.value, secret: btn.form.elements.secret.checked }) },
    rejectClose: false
  });
  if (!res) return;
  await actor.update({
    "system.alignment": "heretic", "system.patronGod": res.god, "system.virtue": "",
    "system.corruption.value": forced ? 10 : Math.max(10, cor),
    [`flags.${SYS}.fall`]: { from: actor.system.virtue, god: res.god, secret: res.secret, at: Date.now() }
  });
  if (faithItems.length) await actor.deleteEmbeddedDocuments("Item", faithItems.map(i => i.id));
  const fallMsg = {
    speaker: ChatMessage.getSpeaker({ actor }), whisper: res.secret ? ChatMessage.getWhisperRecipients("GM").map(u => u.id) : [],
    content: card(`${esc(actor.name)} Пал${res.secret ? " (тайно)" : ""}`, `<div class="roll-outcome">Покровитель — <b>${GOD_RU[res.god]}</b>. ${res.secret ? "Тайный Отступник: снаружи всё ещё слуга Трона." : "Excommunicate Traitoris."}</div>
      <div class="roll-threshold">Знамение → Метка Бога-отражения. Мутацию можно перебросить не от Провала.</div>`)
  };
  ChatMessage.create(res.secret ? fallMsg : applyChatMode(fallMsg, chatMode()));
}

// ── Искупление ───────────────────────────────────────────────────────────
export async function openRedemption(actor) {
  if (actor?.type !== "character" || actor.system.alignment === "loyalist") return;
  const cor = corOf(actor), god = actor.system.patronGod || "undivided", virtue = loyalVirtueByKey(unmirror(god));
  const mutations = actor.items.filter(i => i.type === "mutation" || (i.type === "trait" && /мутаци/i.test(i.system?.source || ""))).length;
  if (cor > 60) return ui.notifications.warn(`Искупление невозможно: Порча ${cor} (нужно не выше 60).`);
  const { DialogV2 } = foundry.applications.api;
  const inf = Number(actor.system.characteristics?.inf?.base) || 0;
  const ok = await DialogV2.confirm({
    window: { title: `Отпущение — ${actor.name}` },
    classes: ["warhammer-dbc"],
    content: `<div class="loy-dlg"><p>Три шага: <b>Отречение</b> (1d5 Порчи от Провала), <b>Испытание</b> (не меньше трёх сессий, тест W−20 перед судьёй) и <b>Отпущение</b>. Нажмите «Да», когда судья признал вину искупленной.</p>
      <ul class="loy-list">
        <li>Покровительство ${GOD_RU[god] || god} → Добродетель <b>${esc(virtue?.label || "Вера")}</b> (цены не меняются).</li>
        <li>Бесчестие ${inf} → Влияние <b>${Math.floor(inf / 2)}</b>.</li>
        <li>Очки Бесчестия → Очки Судьбы. Порча ${cor} остаётся, отныне смывается Очищением.</li>
        <li>Мутаций на листе: ${mutations}. Лоялисту можно одну — остальные удалить (Medicae−20 или Экзорцизм −30, каждая даёт 1d5 Безумия).</li>
        <li>Метку Бога снимает только Экзорцизм −30; Дары Богов исчезают.</li>
      </ul></div>`,
    rejectClose: false
  });
  if (!ok) return;
  await actor.update({
    "system.alignment": "loyalist", "system.virtue": virtue?.key || "faith",
    "system.characteristics.inf.base": Math.floor(inf / 2),
    [`flags.${SYS}.redeemed`]: { god, at: Date.now() }
  });
  ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }),
    content: card(`Отпущение: ${esc(actor.name)}`, `<div class="roll-outcome">Возвращён Трону. Добродетель — <b>${esc(virtue?.label || "Вера")}</b>. Инквизиция помнит.</div>`) }, chatMode()));
}

// ── Очищение (Книга Трона, гл. VII + Собственность Бога гл. II) ──────────
export async function openPurification(actor) {
  if (!isLoyalist(actor)) return;
  const cor = corOf(actor);
  const owner = await import("./throne.mjs").then(m => m.godOwner(actor)).catch(err => { console.warn("warhammer-dbc | openPurification godOwner:", err); return null; });
  const { DialogV2 } = foundry.applications.api;
  const mode = await DialogV2.wait({
    window: { title: `Очищение — ${actor.name}`, icon: "fa-solid fa-sun" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="loy-dlg">
      <p>Текущая Порча: <b>${cor}</b>${owner ? ` · Притязание Бога: <b>${Number(actor.system.godClaim) || 0}</b>` : ""}.</p>
      <p class="loy-hint">Выберите обряд (Книга Трона, гл. VI–VII):</p>
      <ul class="loy-list">
        <li><b>Покаяние / Исповедь</b> (тест W+0): −1d5 Порчи${owner ? " или −1 Притязание (1/месяц)" : ""}.</li>
        <li><b>Экзорцизм</b> (ритуал, гл. VI): −1d5 Порчи${owner ? " и −1d5 Притязания" : ""}.</li>
        <li><b>Святыня / Паломничество</b>: −1d10 Порчи (однажды на святыне).</li>
      </ul></div>`,
    buttons: [
      { action: "penance", label: "Покаяние (W+0)", icon: "fa-solid fa-dove", default: true },
      { action: "exorcism", label: "Экзорцизм (−1d5)", icon: "fa-solid fa-sun" },
      { action: "shrine", label: "Святыня (−1d10)", icon: "fa-solid fa-church" },
      { action: "cancel", label: "Отмена" }
    ]
  });
  if (!mode || mode === "cancel") return;
  const { evalTest, testOpts } = await import("../helpers/test.mjs");
  const rolls = [], lines = [];
  if (mode === "penance") {
    const thr = Number(actor.system.characteristics?.wp?.total) || 0;
    const r = await new Roll("1d100").evaluate(); rolls.push(r);
    const t = evalTest(r.total, thr, testOpts(actor, "wp"));
    if (t.success) {
      const clean = await new Roll("1d5").evaluate(); rolls.push(clean);
      const next = Math.max(0, cor - clean.total);
      await actor.update({ "system.corruption.value": next }, { whNoClaim: true });
      lines.push(`Тест W+0 (${thr}): бросок <b>${r.total}</b> — <span class="roll-success">Успех</span>. Порча: <b>−${clean.total}</b> (${cor} → ${next}).`);
      if (owner) {
        const th = await import("./throne.mjs");
        await th.shiftClaim(actor, -1, "Исповедь у Капеллана");
        lines.push("Исповедь ослабляет хватку Бога-хозяина: <b>−1 Притязание</b>.");
      }
    } else {
      lines.push(`Тест W+0 (${thr}): бросок <b>${r.total}</b> — <span class="roll-failure">Провал</span>. Душа не нашла покоя.`);
    }
  } else if (mode === "exorcism") {
    const clean = await new Roll("1d5").evaluate(); rolls.push(clean);
    const next = Math.max(0, cor - clean.total);
    await actor.update({ "system.corruption.value": next }, { whNoClaim: true });
    lines.push(`Экзорцизм завершён: Порча <b>−${clean.total}</b> (${cor} → ${next}).`);
    if (owner) {
      const cl = await new Roll("1d5").evaluate(); rolls.push(cl);
      const th = await import("./throne.mjs");
      await th.shiftClaim(actor, -cl.total, "Ритуал Экзорцизма");
      lines.push(`Притязание Бога-хозяина: <b>−${cl.total}</b>.`);
    }
  } else if (mode === "shrine") {
    const clean = await new Roll("1d10").evaluate(); rolls.push(clean);
    const next = Math.max(0, cor - clean.total);
    await actor.update({ "system.corruption.value": next }, { whNoClaim: true });
    lines.push(`Паломничество к Святыне: Порча <b>−${clean.total}</b> (${cor} → ${next}).`);
  }
  ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }), rolls, sound: CONFIG.sounds.dice,
    content: card(`Очищение: ${esc(actor.name)}`, lines.map(l => `<div class="roll-outcome">${l}</div>`).join("")) }, chatMode()));
}

export { LOYAL_VIRTUES };
