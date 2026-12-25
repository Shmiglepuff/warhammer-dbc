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
import { applyCivilizedCorReduction } from "../constants/homeworlds.mjs";
import { isImperialLoyalist, isNonImperialRace } from "../constants/races.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { SYS, VIRTUE_MIRROR as MIRROR, GOD_RU, virtueFromGod as unmirror } from "./shared.mjs";

export const LOYAL_SIGNS = [
  { cor: 10, name: "Тёмные сны", text: "Кошмары, чужой шёпот в тишине. Псайкер чувствует Скверну тестом Psyniscience−20 в пределах бPR×5 м." },
  { cor: 21, name: "Молчание Трона", text: "Чудеса Веры и Очки Веры заморожены, Знамение не действует до очищения до Cor ≤ 20. Пассивные свойства True Faith (иммунитет к мутациям и Daemonic Presence) сохраняются до Падения." },
  { cor: 40, name: "Тень на душе", text: "Максимум Очков Судьбы −1 (до минимума 1). Демоны получают +10 к атакам Одержимостью. Аура-Скрайр, Психический Трекер и Psyniscience+0 (в бPR×10 м или прямой видимости) видят Скверну." },
  { cor: 60, name: "Голос", text: "Раз в сессию Бог-отражение предлагает силу («Искушение», гл. II). Обычный лоялист: дальнейшая Порча считается Порчей от Провала; Сын Проклятого Легиона: +2 к порогу Испытания (без двойного броска)." },
  { cor: 80, name: "Трещина", text: "Прегрешения дают +1 Порчу от Провала ВМЕСТО потери Очка Судьбы. Раз в сессию — тест W−10, при провале — Прегрешение по выбору ГМа." },
  { cor: 100, name: "Падение", text: "Персонаж Падает к Богу-отражению Добродетели (или к Богу-хозяину Геносемени). С True Faith 1 раз за жизнь доступна «Цена Плоти» (сброс до Cor 90)." }
];
const INSANITY_STEPS = [20, 40, 60, 80];

export const isLoyalist = (a) => isImperialLoyalist(a);
export const corOf = (a) => Number(a?.system?.corruption?.value) || 0;
export const insanityOf = (a) => Number(a?.system?.insanity?.value) || 0;
/** Активные Знаки Скверны (по возрастанию). */
export const activeSigns = (a) => LOYAL_SIGNS.filter(s => corOf(a) >= s.cor);
/** +5 к тестам Страха и выходу из Шока за каждые полные 20 Безумия (до +20) — Книга Трона Revised, стр. 195. */
export const insanityFearBonus = (a) => isLoyalist(a) ? Math.min(20, Math.floor(insanityOf(a) / 20) * 5) : 0;

/**
 * Суммарный внешний бонус к Ритуалу Экзорцизма (Книга Трона Revised, потолок +30):
 *  • Талант Exorcist / Экзорцист: +10
 *  • Орден Эбенового Кубка (Древнейший Орден): +10
 *  • Активная Молитва «Катехизис Изгнания»: +10 (+5 сверх при Эбеновом Кубке, кап Молитвы +20)
 */
export function computeExorcismBonus(actor) {
  if (!actor) return { total: 0, rawTotal: 0, capped: false, exorcistBonus: 0, ebonExorcismBonus: 0, catechismBonus: 0, sources: [] };
  const sys = actor.system || {};
  const rawItems = actor.items;
  const items = Array.isArray(rawItems)
    ? rawItems
    : (Array.isArray(rawItems?.contents) ? rawItems.contents : [...(rawItems?.values?.() ?? rawItems ?? [])]);
  const hasExorcist = items.some(i => i?.type === "talent" && /^(?:Exorcist|Экзорцист)(?![\p{L}\p{N}_])/iu.test(String(i.name || "")));
  const isEbonChalice = /Эбенового Кубка|Ebon Chalice/i.test(String(sys.loyalAffil || ""))
    || items.some(i => i?.type === "trait" && /Древнейший Орден|Эбенового Кубка|Ebon Chalice/i.test(String(i.name || "")));
  const ap = typeof actor.getFlag === "function"
    ? actor.getFlag(SYS, "activePrayer")
    : actor.flags?.[SYS]?.activePrayer;
  let catechismBonus = 0;
  if (ap?.id && Number(ap.rounds) > 0) {
    const prayerItem = (typeof rawItems?.get === "function" ? rawItems.get(ap.id) : null)
      || items.find(i => i && (i.id === ap.id || i._id === ap.id));
    if (prayerItem && /Катехизис Изгнания|Catechism of (?:Banishment|Exorcism)/i.test(String(prayerItem.name || ""))) {
      const ebonPrayerAdd = Math.max(0, Number(ap.ebonBonus) || 0);
      catechismBonus = Math.min(20, 10 + ebonPrayerAdd);
    }
  }
  const exorcistBonus = hasExorcist ? 10 : 0;
  const ebonExorcismBonus = isEbonChalice ? 10 : 0;
  const sources = [];
  if (exorcistBonus) sources.push(`Exorcist +${exorcistBonus}`);
  if (ebonExorcismBonus) sources.push(`Эбеновый Кубок +${ebonExorcismBonus}`);
  if (catechismBonus) sources.push(`Катехизис Изгнания +${catechismBonus}`);
  const rawTotal = exorcistBonus + ebonExorcismBonus + catechismBonus;
  const total = Math.min(30, rawTotal);
  return { total, rawTotal, capped: rawTotal > 30, exorcistBonus, ebonExorcismBonus, catechismBonus, sources };
}

/** Расчёт снятия Порчи с учётом 2:1 для Порчи от Провала (стр. 194) и порога Cor 10 для не-святых. */
export function applyCleansingPoints(actor, rawPoints) {
  const cor = corOf(actor);
  const floor = (Number(actor.system?.sainthood) || 0) >= 1 ? 0 : 10;
  const maxRemovable = Math.max(0, cor - floor);
  if (maxRemovable <= 0 || rawPoints <= 0) {
    return { removed: 0, nextCor: cor, nextFail: Number(actor.system?.failureCorruption) || 0, nextHalf: Number(actor.system?.failureCleanseHalf) || 0, floor };
  }
  const failCor = Math.min(cor, Math.max(0, Number(actor.system?.failureCorruption) || 0));
  const normalCor = Math.max(0, cor - failCor);
  let pts = rawPoints;
  let removedNormal = Math.min(normalCor, maxRemovable, pts);
  pts -= removedNormal;
  let removedFail = 0;
  let half = Number(actor.system?.failureCleanseHalf) || 0;
  const remCap = maxRemovable - removedNormal;
  if (pts > 0 && failCor > 0 && remCap > 0) {
    const totalHalfUnits = pts + half;
    const canFail = Math.min(failCor, remCap, Math.floor(totalHalfUnits / 2));
    removedFail = canFail;
    const spentUnits = canFail * 2;
    half = Math.min(1, Math.max(0, totalHalfUnits - spentUnits));
  }
  const removed = removedNormal + removedFail;
  return { removed, nextCor: cor - removed, nextFail: Math.max(0, failCor - removedFail), nextHalf: half, floor };
}

const card = (title, body) => `<div class="wh-roll-result loy-card"><div class="roll-header">${gi("death-skull")} ${title}</div>${body}<div class="roll-threshold" style="font-size:.8em;opacity:.75">Книга Трона Revised, гл. VII</div></div>`;

// ── Пороги: запоминаем старые значения до правки, сравниваем после ─────────
let _registered = false;

export function registerCorruptionHooks() {
  if (_registered || typeof Hooks === "undefined") return;
  _registered = true;

  Hooks.on("preUpdateActor", (actor, change, options) => {
    if (options?.whMentalCor && !options?.whNoCivilized && foundry.utils.hasProperty(change, "system.corruption.value")) {
      const curCor = corOf(actor);
      const nextCor = Number(foundry.utils.getProperty(change, "system.corruption.value"));
      if (Number.isFinite(nextCor) && nextCor > curCor) {
        const civ = applyCivilizedCorReduction(actor, nextCor - curCor, true);
        if (civ.applied) {
          foundry.utils.setProperty(change, "system.corruption.value", curCor + civ.amount);
          options.whCivilizedCorReduced = civ.reduced;
        }
      }
    }
    if (!isLoyalist(actor)) return;
    if (!foundry.utils.hasProperty(change, "system.corruption") && !foundry.utils.hasProperty(change, "system.insanity")) return;
    options.whLoyalOld = { cor: corOf(actor), ins: insanityOf(actor), salvation: !!options?.whSalvationIns };
  });
  Hooks.on("updateActor", async (actor, change, options, userId) => {
    if (userId !== game.user.id || !options.whLoyalOld || !isLoyalist(actor)) return;
    const { cor, ins, salvation } = options.whLoyalOld;
    const newCor = corOf(actor), newIns = insanityOf(actor);
    const signs = LOYAL_SIGNS.filter(s => cor < s.cor && newCor >= s.cor);
    if (signs.length) {
      const ownerIds = (game.users?.contents ?? game.users ?? [])
        .filter(u => u && !u.isGM && actor.testUserPermission?.(u, "OWNER"))
        .map(u => u.id);
      const recipients = [...new Set([
        ...ChatMessage.getWhisperRecipients("GM").map(u => u.id),
        ...ownerIds,
        game.user.id
      ])];
      ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }), whisper: recipients,
        content: card(`Знак Скверны: ${esc(actor.name)}`, signs.map(s => `<div class="roll-outcome"><b>Cor ${s.cor}+ — ${esc(s.name)}.</b> ${s.text}</div>`).join("")
          + (signs.some(s => s.cor === 100) ? `<div class="roll-threshold">Откройте вкладку «Записи» → «Падение».</div>` : ""))
      });
    }
    // Персистим уже пройденные пороги Безумия, чтобы повторное пересечение после лечения не запускало тест заново.
    const crossed = Array.isArray(actor.getFlag(SYS, "insanityCrossed")) ? [...actor.getFlag(SYS, "insanityCrossed")] : [];
    const steps = INSANITY_STEPS.filter(t => ins < t && newIns >= t && !crossed.includes(t));
    if (steps.length) {
      await actor.setFlag(SYS, "insanityCrossed", [...new Set([...crossed, ...steps])]);
      const socPen = Math.min(20, Math.floor(newIns / 20) * 5);
      for (const t of steps) {
        const mod = -10 * INSANITY_STEPS.indexOf(t);
        ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: card(`Порог Безумия ${t}: ${esc(actor.name)}`, `<div class="roll-outcome">Тест <b>W${mod ? mod : "+0"}</b>. Провал — Ментальное Расстройство (корбук, стр. 473; исцеление порогового расстройства даёт +1d5 W не более 1 раза за карьеру).</div>
            <button type="button" class="loy-ins-test" data-actor="${actor.uuid}" data-mod="${mod}">${gi("d10")} Тест W${mod ? mod : "+0"}</button>
            <div class="roll-threshold">Теперь +${insanityFearBonus(actor)} к тестам Страха и выходу из Шока; −${socPen} ко всем социальным тестам (кроме Intimidate и боевого Command) с имперцами вне своего отряда${t >= 60 ? "; −10 против Одержимости и Тирании Бога" : ""}.</div>`)
        }, chatMode()));
      }
    }
    if (ins < 100 && newIns >= 100) {
      const infTotal = Number(actor.system.characteristics?.inf?.total ?? actor.system.characteristics?.inf?.base) || 0;
      const noMartyr = salvation || infTotal < 10;
      ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: card(`Слом (Безумие 100): ${esc(actor.name)}`,
          `<div class="roll-outcome"><b>Разум окончательно сломлен.</b> Выбор судьбы (Книга Трона Revised, гл. VII): <b>Последний бой</b> (${noMartyr ? "БЕЗ Мученичества — Слом от спасения или Inf < 10" : "Мученичество"}), <b>Монастырь Тишины</b> или <b>Арко-плеть</b>.</div>`)
      }, chatMode()));
    }
  });

  // Кнопка теста W в карточке порога Безумия.
  Hooks.on("renderChatMessageHTML", (msg, html) => {
    html.querySelector?.(".loy-ins-test")?.addEventListener("click", async (ev) => {
      const b = ev.currentTarget;
      if (b.disabled) return;
      b.disabled = true;
      const doc = typeof fromUuid === "function" ? await fromUuid(b.dataset.actor).catch(() => null) : null;
      const actor = doc?.actor ?? doc;
      if (!actor?.isOwner) {
        b.disabled = false;
        return ui.notifications.warn("Бросает владелец персонажа.");
      }
      try {
        const fatPen = evaluateFatiguePenalty(actor, "wp").penalty;
        const thr = (Number(actor.system.characteristics?.wp?.total) || 0) + Number(b.dataset.mod || 0) + fatPen;
        const r = await new Roll("1d100").evaluate();
        const t = evalTest(r.total, thr, testOpts(actor, "wp"));
        ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [r], sound: CONFIG.sounds.dice,
          content: card("Порог Безумия — тест W", `<div class="roll-threshold">Порог <b>${thr}</b>${fatPen ? ` (Усталость ${fatPen})` : ""}, бросок <b>${r.total}</b></div>
            <div class="roll-outcome">${t.success ? `<span class="roll-success">Выдержал (${t.deg} ст.).</span>` : `<span class="roll-failure">Провал (${t.deg} ст.): Ментальное Расстройство — бросок на вкладке Показателей («Расстройство»).</span>`}</div>`) }, chatMode()));
      } catch (err) {
        b.disabled = false;
        console.error("Warhammer DBC | loy-ins-test:", err);
      }
    });
  });
}
registerCorruptionHooks();

// ── Падение (стр. 196–197) ───────────────────────────────────────────────
const FALL_STRIP_RX = /^(True Faith|Истинная Вера|Blessed|Благословл?[её]нный|Pure Soul|Чистая Душа|Sanctified Flesh|Освящ[её]нная Плоть|Saint Blood|Кровь Святого|Touched by the Fates?|Избранный Судьбой|Живой Святой|Ореол Императора|Ореол Святого|Обет Крестоносца)/i;
export async function openFall(actor) {
  if (!isLoyalist(actor)) return;
  const virtue = loyalVirtueByKey(actor.system.virtue);
  // Сыны Проклятых Легионов (III, XII, XIV, XV) всегда падают к Богу-хозяину Геносемени (гл. II / VII).
  const owner = await import("./throne.mjs").then(m => m.godOwner(actor)).catch(err => { console.warn("warhammer-dbc | openFall godOwner:", err); return null; });
  const def = owner || MIRROR[actor.system.virtue] || "undivided";
  const cor = corOf(actor), forced = cor >= 100;
  const gods = Object.entries(GOD_RU).map(([k, n]) => `<option value="${k}" ${k === def ? "selected" : ""}>${n}${k === owner ? " — Бог-хозяин Геносемени" : k === def ? " — отражение Добродетели" : ""}</option>`).join("");
  const sacredItems = actor.items.filter(i =>
    FALL_STRIP_RX.test(i.name)
    || i.getFlag?.(SYS, "saintNature")
    || i.getFlag?.(SYS, "loyalAffil")
    || (i.type === "talent" && i.system?.specialization === "Чудо Веры")
  );
  const omenItem = actor.items.find(i => i.type === "trait" && i.getFlag?.(SYS, "loyalOmen"));
  const { DialogV2 } = foundry.applications.api;
  const res = await DialogV2.prompt({
    window: { title: `Падение — ${actor.name}` },
    classes: ["warhammer-dbc"],
    content: `<div class="loy-dlg">
      <p>Ересь начинается с сомнения. ${forced ? "<b>Порча достигла 100 — Падение принудительное.</b>" : "Добровольное Падение: договор, жертва или имя Бога."}</p>
      <label>Бог <select name="god">${gods}</select></label>
      <p class="loy-hint">Доброд. <b>${esc(virtue?.label || "—")}</b> → Покровительство. Цены продвижений не меняются (для иного Бога — пересчёт по корбуку вручную).</p>
      <ul class="loy-list">
        <li>Влияние → Бесчестие с тем же значением; Очки Судьбы → Очки Бесчестия; Очки Веры и Пуританизм обнуляются.</li>
        <li>Порча: ${forced ? "сбрасывается до 10" : `остаётся ${Math.max(10, cor)} (не ниже 10)`}.</li>
        <li>Знамение${omenItem ? ` («${esc(omenItem.name)}»)` : ""} → Метка Бога-отражения (при несовпадении с Богом-хозяином — сгорает).</li>
        <li>Снимаются святые черты, Чудеса, Обеты и Святость: ${sacredItems.length ? sacredItems.map(i => esc(i.name)).join(", ") : "их нет"}.</li>
        <li>Санкционированный псайкер — Связанный до первого Прорыва после Падения.</li>
      </ul>
      <label><input type="checkbox" name="secret"/> Тайный Отступник — скрывает Падение (эффективная Порча для Scrutiny и пси-обнаружения ≥ 40, +20 с Меткой Бога)</label></div>`,
    ok: { label: "Пасть", icon: "fa-solid fa-skull", callback: (ev, btn) => ({ god: btn.form.elements.god.value, secret: btn.form.elements.secret.checked }) },
    rejectClose: false
  });
  if (!res) return;
  await actor.update({
    "system.alignment": "heretic", "system.patronGod": res.god, "system.virtue": "",
    "system.loyalMindset": "", "system.loyalAffil": "", "system.sainthood": 0, "system.faithPoints.value": 0,
    "system.corruption.value": forced ? 10 : Math.max(10, cor),
    "system.failureCorruption": 0, "system.failureCleanseHalf": 0,
    [`flags.${SYS}.omenFrozen`]: false, [`flags.${SYS}.faithLocked`]: false, [`flags.${SYS}.saintSuppressed`]: false,
    [`flags.${SYS}.fall`]: { from: actor.system.virtue, god: res.god, secret: res.secret, effCorFloor: 40, at: Date.now() }
  }, { whNoPure: true });
  const toDel = sacredItems.map(i => i.id);
  let omenNote = "";
  if (omenItem) {
    const omenKey = omenItem.getFlag(SYS, "loyalOmen");
    if (MIRROR[omenKey] === res.god) {
      await omenItem.update({
        name: `Метка Бога (${GOD_RU[res.god]})`,
        "system.description": `<p><b>Падение (Книга Трона Revised, гл. VII):</b> бывшее ${esc(omenItem.name)} переродилось в Метку ${GOD_RU[res.god]}.</p>${omenItem.system.description || ""}`,
        [`flags.${SYS}.loyalOmen`]: null,
        [`flags.${SYS}.chaosMark`]: res.god
      });
      omenNote = `Знамение переродилось в <b>Метку ${GOD_RU[res.god]}</b>.`;
    } else {
      toDel.push(omenItem.id);
      omenNote = `Знамение «${esc(omenItem.name)}» сгорело из-за несовпадения с Богом ${GOD_RU[res.god]}.`;
    }
  }
  if (toDel.length) await actor.deleteEmbeddedDocuments("Item", [...new Set(toDel)]);
  const fallMsg = {
    speaker: ChatMessage.getSpeaker({ actor }), whisper: res.secret ? ChatMessage.getWhisperRecipients("GM").map(u => u.id) : [],
    content: card(`${esc(actor.name)} Пал${res.secret ? " (тайно)" : ""}`, `<div class="roll-outcome">Покровитель — <b>${GOD_RU[res.god]}</b>. ${res.secret ? "Тайный Отступник: для Scrutiny и пси-обнаружения эффективная Порча ≥ 40 (+20 при наличии Метки)." : "Excommunicate Traitoris."}</div>
      ${omenNote ? `<div class="roll-threshold">${omenNote}</div>` : ""}`)
  };
  ChatMessage.create(res.secret ? fallMsg : applyChatMode(fallMsg, chatMode()));
}

// ── Искупление (стр. 197) ────────────────────────────────────────────────
export async function openRedemption(actor) {
  if (!actor) return;
  if (actor.type === "demonPrince") {
    return ui.notifications.warn("Искупление невозможно для Демон-Принца и Одержимого (Книга Трона Revised, стр. 197).");
  }
  if (actor.type !== "character" || actor.system.alignment === "loyalist" || isNonImperialRace(actor.system.race)) return;
  const cor = corOf(actor), god = actor.system.patronGod || "undivided", virtue = loyalVirtueByKey(unmirror(god));
  if (actor.system.possessed) {
    return ui.notifications.warn("Искупление невозможно для Демон-Принца и Одержимого (Книга Трона Revised, стр. 197).");
  }
  const hasMark = actor.items.some(i => i.getFlag?.(SYS, "chaosMark") || /Метка\s+(Кхорна|Тзинча|Нургла|Слаанеш|Бога|Хаоса)|Mark of /i.test(i.name));
  if (hasMark) return ui.notifications.warn("Искупление невозможно, пока на теле остаётся Метка Бога (снимается Экзорцизмом −30).");
  const hasBoundDaemon = actor.items.some(i => i.type === "weapon" && i.system?.daemonWeapon?.bound);
  if (hasBoundDaemon) return ui.notifications.warn("Искупление невозможно для носителя связанного Демонического Оружия.");
  if (cor > 60) return ui.notifications.warn(`Искупление невозможно: Порча ${cor} (нужно не выше 60).`);
  const mutations = actor.items.filter(i => i.type === "mutation" || (i.type === "trait" && /мутаци/i.test(i.system?.source || ""))).length;
  const { DialogV2 } = foundry.applications.api;
  const inf = Number(actor.system.characteristics?.inf?.base) || 0;
  const newInf = Math.max(10, Math.ceil(inf / 2));
  const ok = await DialogV2.confirm({
    window: { title: `Отпущение — ${actor.name}` },
    classes: ["warhammer-dbc"],
    content: `<div class="loy-dlg"><p>Три шага: <b>Отречение</b> (1d5 Порчи от Провала), <b>Испытание</b> (не меньше 3 сессий, тест <b>W−10</b> перед судьёй; +5 за каждую безупречную сессию сверх 3, макс. +20) и <b>Отпущение</b>. Нажмите «Да», когда судья признал вину искупленной.</p>
      <ul class="loy-list">
        <li>Покровительство ${GOD_RU[god] || god} → Добродетель <b>${esc(virtue?.label || "Вера")}</b> (цены не меняются).</li>
        <li>Бесчестие ${inf} → Влияние <b>${newInf}</b> (½ окр. вверх, минимум 10).</li>
        <li>Очки Бесчестия → Очки Судьбы. Порча ${cor} остаётся, отныне смывается Очищением.</li>
        <li>Мутаций на листе: ${mutations}. Лоялисту можно одну — остальные удалить (Medicae−20 или Экзорцизм −30, каждая даёт 1d5 Безумия).</li>
        <li>Дары Богов, Пакты и божественные психосилы Хаоса исчезают.</li>
      </ul></div>`,
    rejectClose: false
  });
  if (!ok) return;
  const chaosGifts = actor.items.filter(i => /^Дар:\s/i.test(i.name) || (i.type === "psychicPower" && /Кхорн|Тзинч|Нургл|Слаанеш/i.test(i.system?.discipline || "")));
  await actor.update({
    "system.alignment": "loyalist", "system.patronGod": "", "system.virtue": virtue?.key || "faith",
    "system.characteristics.inf.base": newInf,
    [`flags.${SYS}.redeemed`]: { god, at: Date.now() }
  });
  if (chaosGifts.length) await actor.deleteEmbeddedDocuments("Item", chaosGifts.map(i => i.id));
  ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }),
    content: card(`Отпущение: ${esc(actor.name)}`, `<div class="roll-outcome">Возвращён Трону. Добродетель — <b>${esc(virtue?.label || "Вера")}</b>, Влияние <b>${newInf}</b>. Инквизиция помнит.</div>`) }, chatMode()));
}

// ── Очищение (Книга Трона Revised, гл. VI–VII, стр. 191, 194) ────────────
export async function openPurification(actor) {
  if (!isLoyalist(actor)) return;
  const cor = corOf(actor);
  const failCor = Math.min(cor, Math.max(0, Number(actor.system.failureCorruption) || 0));
  const half = Number(actor.system.failureCleanseHalf) || 0;
  const isSaintPath = (Number(actor.system.sainthood) || 0) >= 1;
  const floor = isSaintPath ? 0 : 10;
  const owner = await import("./throne.mjs").then(m => m.godOwner(actor)).catch(err => { console.warn("warhammer-dbc | openPurification godOwner:", err); return null; });
  const hasExorcist = actor.items.some(i => i.type === "talent" && /^Exorcist|Экзорцист/i.test(i.name));
  const exBonusInfo = computeExorcismBonus(actor);
  const exBonusLabel = exBonusInfo.sources.length
    ? ` · бонусы: <b>+${exBonusInfo.total}</b> (${exBonusInfo.sources.join(", ")}${exBonusInfo.capped ? ", потолок +30" : ""})`
    : "";
  const faithLocked = !!actor.getFlag?.(SYS, "faithLocked");
  const omenFrozen = !!actor.getFlag?.(SYS, "omenFrozen");
  const saintSuppressed = !!actor.getFlag?.(SYS, "saintSuppressed");
  const activeLocks = [
    faithLocked ? "блокировка Веры и Чудес" : "",
    omenFrozen ? "заморозка Знамения" : "",
    saintSuppressed ? "подавление Святой Природы" : ""
  ].filter(Boolean);
  const canRedeemTransgression = game.user.isGM && activeLocks.length > 0;
  const virtueOpts = LOYAL_VIRTUES.map(v => `<option value="${v.key}" ${v.key === (actor.system.virtue || "faith") ? "selected" : ""}>${esc(v.label)}</option>`).join("");
  const { DialogV2 } = foundry.applications.api;
  const mode = await DialogV2.wait({
    window: { title: `Очищение — ${actor.name}`, icon: "fa-solid fa-sun" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="loy-dlg">
      <p>Текущая Порча: <b>${cor}</b>${failCor ? ` (в т.ч. от Провала: <b>${failCor}</b>, очищается 2:1${half ? ", остаток ½" : ""})` : ""}${owner ? ` · Притязание: <b>${Number(actor.system.godClaim) || 0}</b>` : ""} · Порог: <b>Cor ${floor}</b>${isSaintPath ? " (путь Святости)" : ""}.</p>
      ${activeLocks.length ? `<p><b>Активные кары Тяжкого Прегрешения:</b> ${activeLocks.join(", ")}.</p>` : ""}
      <ul class="loy-list">
        <li><b>Покаяние</b> (1 мес., тест <b>W+0</b>): снимает <b>1 Порчу за каждый Успех</b> (не ниже Cor ${floor}). Самоистязание: +10 W (цена — 1 неснижаемая Усталость и −10 физ. тестам на неделю).</li>
        ${owner ? "<li><b>Исповедь</b> (1/мес., тест W+0): −1 Притязание Бога-хозяина (отдельно от Покаяния).</li>" : ""}
        <li><b>Очищающий Экзорцизм</b> (1 час, 1/мес., тест <b>Scholastic Lore (Imperial Creed) (W)+0</b> или <b>Common Lore (Imperial Creed) (W)−10</b>; внешний потолок +30${exBonusLabel}): снимает <b>1d5 Порчи ИЛИ 1d5 Притязания</b>${hasExorcist ? " (+1 от Exorcist)" : ""} — не ниже Cor ${floor}.</li>
        <li><b>Святыня / Паломничество</b>: −1d10 Порчи (однажды на святыне, до 0).</li>
        ${canRedeemTransgression ? "<li><b>Искупление Прегрешения (ГМ)</b>: снимает блокировку Веры, заморозку Знамения и подавление Святой Природы, при необходимости возвращая Добродетель.</li>" : ""}
      </ul>
      <label class="checkbox"><input type="checkbox" name="flagellate"/> Самоистязание при Покаянии (+10 W)</label>
      ${owner ? `<label class="checkbox" style="margin-top:4px"><input type="checkbox" name="exClaim"/> Экзорцизм направить на снятие Притязания (вместо Порчи)</label>` : ""}
      ${canRedeemTransgression ? `<label style="display:block;margin-top:6px">Добродетель после Искупления Прегрешения: <select name="restoreVirtue">${virtueOpts}</select></label>` : ""}</div>`,
    buttons: [
      { action: "penance", label: "Покаяние (W+0)", icon: "fa-solid fa-dove", default: true, callback: (e, b) => ({ mode: "penance", flagellate: b.form.elements.flagellate?.checked }) },
      ...(owner ? [{ action: "confess", label: "Исповедь (−1 Притяз.)", icon: "fa-solid fa-book", callback: () => ({ mode: "confess" }) }] : []),
      { action: "exorcism", label: "Экзорцизм", icon: "fa-solid fa-sun", callback: (e, b) => ({ mode: "exorcism", exClaim: b.form.elements.exClaim?.checked }) },
      { action: "shrine", label: "Святыня (−1d10)", icon: "fa-solid fa-church", callback: () => ({ mode: "shrine" }) },
      ...(canRedeemTransgression ? [{ action: "atone", label: "Искупление Прегрешения (ГМ)", icon: "fa-solid fa-sparkles", callback: (e, b) => ({ mode: "atone", restoreVirtue: b.form.elements.restoreVirtue?.value }) }] : []),
      { action: "cancel", label: "Отмена" }
    ]
  });
  if (!mode || mode === "cancel" || !mode.mode) return;
  const fatPen = evaluateFatiguePenalty(actor, "wp").penalty;
  const fatNote = fatPen ? `, Усталость ${fatPen}` : "";
  const rolls = [], lines = [];
  if (mode.mode === "penance") {
    const bonus = mode.flagellate ? 10 : 0;
    const thr = (Number(actor.system.characteristics?.wp?.total) || 0) + bonus + fatPen;
    const r = await new Roll("1d100").evaluate(); rolls.push(r);
    const t = evalTest(r.total, thr, testOpts(actor, "wp"));
    if (t.success) {
      const res = applyCleansingPoints(actor, Math.max(1, t.deg));
      const upd = { "system.corruption.value": res.nextCor, "system.failureCorruption": res.nextFail, "system.failureCleanseHalf": res.nextHalf };
      await actor.update(upd, { whNoClaim: true });
      lines.push(`Покаяние — тест W${bonus ? "+10 (Самоистязание)" : "+0"} (${thr}${fatNote}): бросок <b>${r.total}</b> — <span class="roll-success">Успех (${t.deg} Усп.)</span>. Снято Порчи: <b>−${res.removed}</b> (${cor} → ${res.nextCor}${cor > res.floor && res.nextCor === res.floor ? `, достигнут порог Cor ${res.floor}` : ""}).`);
    } else {
      lines.push(`Покаяние — тест W${bonus ? "+10" : "+0"} (${thr}${fatNote}): бросок <b>${r.total}</b> — <span class="roll-failure">Провал</span>. Душа не нашла покоя.`);
    }
  } else if (mode.mode === "confess" && owner) {
    const thr = (Number(actor.system.characteristics?.wp?.total) || 0) + fatPen;
    const r = await new Roll("1d100").evaluate(); rolls.push(r);
    const t = evalTest(r.total, thr, testOpts(actor, "wp"));
    if (t.success) {
      const th = await import("./throne.mjs");
      await th.shiftClaim(actor, -1, "Исповедь (1/мес.)");
      lines.push(`Исповедь (W+0, ${thr}${fatNote}): бросок <b>${r.total}</b> — <span class="roll-success">Успех</span>. Притязание Бога-хозяина: <b>−1</b>.`);
    } else {
      lines.push(`Исповедь (W+0, ${thr}${fatNote}): бросок <b>${r.total}</b> — <span class="roll-failure">Провал</span>.`);
    }
  } else if (mode.mode === "exorcism") {
    const wpVal = Number(actor.system.characteristics?.wp?.total) || 0;
    const sl = (actor.system.groupSkills?.scholasticLore || []).find(e => /imperial creed|имперск|occult|оккульт/i.test(String(e.specialty || "")));
    const cl = (actor.system.groupSkills?.commonLore || []).find(e => /imperial creed|имперск/i.test(String(e.specialty || "")));
    const isClergy = /Исповедник|Капеллан|Экзорцист|Confessor|Chaplain|Exorcist/i.test(`${actor.system.archetype || ""} ${(actor.system.eliteArchetypes || []).join(" ")}`) || hasExorcist;
    const rankBonus = (rk) => ({ untrained: -20, knows: 0, trained: 10, veteran: 20, expert: 30, master: 40 }[rk] ?? -20);
    const slThr = sl ? (wpVal + rankBonus(sl.rank)) : -Infinity;
    const clThr = cl ? (wpVal + rankBonus(cl.rank) - (isClergy ? 0 : 10)) : -Infinity;
    const baseThr = (sl || cl) ? Math.max(slThr, clThr) : (wpVal - 20);
    const exBon = computeExorcismBonus(actor);
    const extBonus = exBon.total;
    const exSrcTxt = exBon.sources.length ? `, ${exBon.sources.join(" + ")}${exBon.capped ? " → кап +30" : ""}` : "";
    const thr = baseThr + extBonus + fatPen;
    const r = await new Roll("1d100").evaluate(); rolls.push(r);
    const t = evalTest(r.total, thr, testOpts(actor, "wp"));
    if (t.success) {
      const clean = await new Roll("1d5").evaluate(); rolls.push(clean);
      const pts = clean.total + (hasExorcist ? 1 : 0);
      if (mode.exClaim && owner) {
        const th = await import("./throne.mjs");
        await th.shiftClaim(actor, -pts, "Очищающий Экзорцизм");
        lines.push(`Очищающий Экзорцизм (${thr}${exSrcTxt}${fatNote}): бросок <b>${r.total}</b> — <span class="roll-success">Успех</span>. Притязание Бога-хозяина: <b>−${pts}</b>.`);
      } else {
        const res = applyCleansingPoints(actor, pts);
        await actor.update({ "system.corruption.value": res.nextCor, "system.failureCorruption": res.nextFail, "system.failureCleanseHalf": res.nextHalf }, { whNoClaim: true });
        lines.push(`Очищающий Экзорцизм (${thr}${exSrcTxt}${fatNote}): бросок <b>${r.total}</b> — <span class="roll-success">Успех</span>. Очищение: ${pts}${hasExorcist ? " (+1 Exorcist)" : ""} → Порча <b>−${res.removed}</b> (${cor} → ${res.nextCor}).`);
      }
    } else {
      lines.push(`Очищающий Экзорцизм (${thr}${exSrcTxt}${fatNote}): бросок <b>${r.total}</b> — <span class="roll-failure">Провал (${t.deg} Пров.)</span>.`);
    }
  } else if (mode.mode === "shrine") {
    const clean = await new Roll("1d10").evaluate(); rolls.push(clean);
    const failCur = Math.min(cor, Math.max(0, Number(actor.system.failureCorruption) || 0));
    const norm = Math.max(0, cor - failCur);
    const remNorm = Math.min(norm, clean.total);
    let left = clean.total - remNorm;
    let halfNext = Number(actor.system.failureCleanseHalf) || 0;
    let remFail = 0;
    if (left > 0 && failCur > 0) {
      const tot = left + halfNext;
      remFail = Math.min(failCur, Math.floor(tot / 2));
      halfNext = Math.min(1, Math.max(0, tot - remFail * 2));
    }
    const removed = remNorm + remFail;
    const next = Math.max(0, cor - removed);
    await actor.update({ "system.corruption.value": next, "system.failureCorruption": Math.max(0, failCur - remFail), "system.failureCleanseHalf": halfNext }, { whNoClaim: true });
    lines.push(`Паломничество к Святыне (1d10 = ${clean.total}): Порча <b>−${removed}</b> (${cor} → ${next}).`);
  } else if (mode.mode === "atone" && game.user.isGM) {
    const upd = {
      [`flags.${SYS}.faithLocked`]: false,
      [`flags.${SYS}.omenFrozen`]: false,
      [`flags.${SYS}.saintSuppressed`]: false
    };
    const nextVirtue = mode.restoreVirtue && loyalVirtueByKey(mode.restoreVirtue) ? mode.restoreVirtue : null;
    const virtueChanged = !!(nextVirtue && nextVirtue !== actor.system.virtue);
    if (virtueChanged) upd["system.virtue"] = nextVirtue;
    await actor.update(upd);
    const vLabel = virtueChanged ? ` Добродетель возвращена: <b>${esc(loyalVirtueByKey(nextVirtue).label)}</b>.` : "";
    lines.push(`<b>Искупление Прегрешения подтверждено ГМом.</b> Сняты ограничения: ${activeLocks.join(", ")}.${vLabel}`);
  }
  ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor }), rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined,
    content: card(`Очищение: ${esc(actor.name)}`, lines.map(l => `<div class="roll-outcome">${l}</div>`).join("")) }, chatMode()));
}

export { LOYAL_VIRTUES };
