// module/nightlords/claw-lord.mjs
// ════════════════════════════════════════════════════════════════════════
//  Пульт Повелителя Когтя (Liber Noctis, гл. VI, актуальная редакция):
//  Добыча (Inf 30+, +2 Иниц. и +20 в 1-м Раунде, +1 Страх и +1 Приказ при гибели),
//  Первый Клинок (+Inf.b Pen / +½ Inf.b Pen КП, +1d10 Dmg по напуганной Добыче
//  и +Inf.b Приказов за убийство в Страхе), Приказы Когтя (лимит 2 за Раунд).
//  Состояние — флаг nlClaw, привязан к id текущего боя (новый бой → чистый лист).
// ════════════════════════════════════════════════════════════════════════
import { SYS, hasTalent, esc, eliteRes, resValue, setRes } from "./core.mjs";
import { nightCard } from "./boot.mjs";
import { hasElite } from "../helpers/elites.mjs";

export const isClawLord = (actor) => hasElite(actor, "Повелитель Когтя");

const combatId = () => game.combat?.id || "-";
const roundKey = () => `${combatId()}:${game.combat?.round ?? 0}`;
const FRESH = () => ({ cid: combatId(), prey: null, fell: false, fearBonus: 0, rnd: "", given: 0, ave: false, nfl: false });
const infBonus = (actor) => Number(actor?.system?.characteristics?.inf?.bonus) || Math.floor((Number(actor?.system?.characteristics?.inf?.total) || 0) / 10);

/** Состояние пульта; флаг прошлого боя считается пустым. */
export function clawState(actor) {
  const st = actor?.getFlag?.(SYS, "nlClaw");
  if (!st || (game.combat && st.cid !== combatId())) return FRESH();
  return { ...FRESH(), ...st };
}
const save = (actor, st) => actor.setFlag(SYS, "nlClaw", { ...FRESH(), ...st, cid: combatId() });

/** Новый бой: Добыча, бонус Страха и лимиты сброшены, Приказы — до F.b. */
export async function resetClaw(actor) {
  await save(actor, FRESH());
  const r = eliteRes(actor, "Повелитель Когтя");
  if (r?.combat) await setRes(actor, r, r.max(actor));
}

const say = (actor, title, body) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: nightCard(title, body) });
const givenNow = (st) => (st.rnd === roundKey() ? st.given : 0);

// ── Приказы (Трейт «Приказы Когтя» + таланты) ─────────────────────────────
const ORDERS = [
  { key: "scatter", name: "Рассыпаться!", icon: "fa-arrows-split-up-and-left", cost: 1,
    text: "Выбранные Астартес в КП совершают <b>Полудвижение</b>, не провоцируя свободных атак (не могут войти в базовый контакт с другими враждебными целями)." },
  { key: "charge", name: "В атаку!", icon: "fa-person-running", cost: 1,
    text: "Один выбранный Астартес, не совершавший в этом Раунде действия, немедленно совершает <b>Натиск вне очереди</b> по противнику в своём поле зрения (считается его действием в Раунде)." },
  { key: "shadow", name: "В тень!", icon: "fa-moon", cost: 1,
    text: "Астартес в КП в слабом свете или тьме и вне прямого наблюдения противника считаются <b>Скрытыми</b> до первой атаки, выхода из подходящего укрытия или окончания их следующего Хода." },
  { key: "pincer", name: "Клещи!", icon: "fa-hands-holding-circle", cost: 1, talent: "Pincer", altTalent: "Jaw of the Claw",
    text: "Враг в базовом контакте с 2+ Астартес в КП: до начала следующего Хода Повелителя первая попытка цели совершить не-атакующее действие (кроме защитной Реакции) требует <b>встречного теста WS vs WS</b> одного из братьев. Провал — действие сгорает." },
  { key: "nfl", name: "Вытащить!", icon: "fa-person-walking-arrow-loop-left", cost: 1, talent: "No Fallen Left", once: true,
    text: "Раз за бой при Беспомощном/без сознания Астартес в КП: Повелитель или брат в КП, <b>не тратя Действий или Реакции</b>, перемещается к нему до <b>1×SPD</b> и оттаскивает его ещё на <b>½ (окр.▲) SPD</b> в обход обычных правил." },
  { key: "ave", name: "Ave Dominus Nox!", icon: "fa-skull", cost: 2, talent: "Ave Dominus Nox", once: true, fate: 1,
    text: "Все враги в пределах <b>30 м</b>, видящие или слышащие Повелителя, проходят тест <b>Fear (2)</b> (даже если уже тестировали Страх). Каждый Астартес в КП немедленно получает <b>Полудействие для Движения</b> (может взять в «долг» полудействие из следующего Хода ради Полного движения или Натиска). До конца Раунда первая атака каждого Астартес в КП по провалившему Страх врагу получает <b>+20 и +1d10</b>." }
];
/** Траты Приказов на таланты — вне лимита «два Приказа за Раунд». */
const SPENDS = [
  { key: "pred", name: "Хищник Хищников", icon: "fa-crosshairs", talent: "Predator of Predators",
    text: "За 1 Приказ против Добычи (Inf 50+ или Элитный Архетип) в Базовом контакте при объявлении доп. Атаки/Реакции от Трейта/Таланта: до эффектов цели — <b>встречный тест WS+0 vs WS+0</b>. Победа — доп. атака/Реакция отменена, потраченные Действия и Реакция не возвращаются." }
];

// ── Разметка ──────────────────────────────────────────────────────────────
export function clawSection(actor) {
  const st = clawState(actor), r = eliteRes(actor, "Повелитель Когтя"), have = resValue(actor, r);
  const n = givenNow(st), round = game.combat?.round ?? 0, inCombat = !!game.combat?.started;
  const prey = st.prey;
  const infB = infBonus(actor), allyPen = Math.ceil(infB / 2);
  const firstRound = inCombat && round <= 1 && prey && !st.fell;
  const preyRow = prey
    ? `<div class="clw-prey ${st.fell ? "fell" : ""}"><i class="fa-solid ${st.fell ? "fa-skull-crossbones" : "fa-crosshairs"}"></i>
        <span><b>${esc(prey.name)}</b><small>${st.fell
          ? `Добыча пала${st.fearBonus ? ` · Страх +${st.fearBonus} до конца боя` : ""}`
          : firstRound
            ? "Раунд 1: Повелитель и Астартес варбанды в КП получают +2 Инициативы и +20 к Атакам по Добыче"
            : "Со 2-го Раунда (раз/Раунд): Реакцией или заготовленным Полудействием — брат в КП смещается к Добыче на ½ SPD"}</small></span>
        ${st.fell ? "" : `<button type="button" data-clw="fell" data-tooltip="Добыча погибла от рук Повелителя или братьев в КП: Страх +1 до конца битвы, Приказы +1"><i class="fa-solid fa-skull"></i>Пала</button>
          <button type="button" data-clw="fell-fear" data-tooltip="Добыча убита под действием Страха (Первый Клинок): Страх +1 до конца битвы, Приказы +1 и +${infB} (Inf.b)"><i class="fa-solid fa-ghost"></i>В Страхе (+${infB})</button>`}
        <a data-clw="prey-clear" data-tooltip="Снять Добычу"><i class="fa-solid fa-xmark"></i></a></div>`
    : `<div class="clw-prey none"><i class="fa-solid fa-crosshairs"></i><span><b>Добыча не выбрана</b><small>Значимый противник (Inf 30+); не Миньон и не Орда. Сменить до конца боя нельзя.</small></span>
        <button type="button" data-clw="prey" data-tooltip="Выделите токен цели (T) и нажмите"><i class="fa-solid fa-bullseye"></i>Цель → Добыча</button></div>`;
  const blade = prey && !st.fell
    ? `<div class="clw-blade"><label><i class="fa-solid fa-khanda"></i>Первый Клинок <small>Повелитель: <b>+${infB} Pen</b> · Астартес в КП: <b>+${allyPen} Pen</b> · по Добыче под Страхом: <b>+1d10 Dmg</b> (убил в Страхе → <b>+${infB}</b> Приказов)</small></label></div>`
    : "";
  const btn = (o, spend) => {
    if (o.talent && !hasTalent(actor, o.talent) && !(o.altTalent && hasTalent(actor, o.altTalent))) return "";
    const cost = o.cost ?? 1, used = o.once && st[o.key];
    const why = used ? "раз за бой — уже отдан" : have < cost ? `нужно ${cost} Приказ${cost > 1 ? "а" : ""}`
      : !spend && n >= 2 ? "лимит: два Приказа за Раунд" : o.fate && (Number(actor.system?.fate?.value) || 0) < o.fate ? "нужно Очко Бесчестия" : "";
    return `<button type="button" class="clw-order ${o.key === "ave" ? "ave" : ""}" data-clw="${spend ? "spend" : "order"}" data-key="${o.key}" ${why ? "disabled" : ""}
      data-tooltip="${esc(why || o.text.replace(/<[^>]+>/g, ""))}"><i class="fa-solid ${o.icon}"></i><span>${esc(o.name)}</span><em>${cost}${o.fate ? "+ОБ" : ""}</em></button>`;
  };
  const spends = SPENDS.map(o => btn(o, true)).join("");
  return `<div class="clw">${preyRow}${blade}
    <div class="clw-orders-h"><span>Приказы Когтя</span><small class="${n >= 2 ? "full" : ""}">в Раунде: ${n}/2 · ${n === 0 ? "первый — свободным действием" : n === 1 ? "второй — полудействием" : "лимит исчерпан"}</small></div>
    <div class="clw-orders">${ORDERS.map(o => btn(o, false)).join("")}</div>
    ${spends ? `<div class="clw-orders-h"><span>Траты вне лимита</span></div><div class="clw-orders">${spends}</div>` : ""}</div>`;
}

// ── Действия ──────────────────────────────────────────────────────────────
async function setPrey(actor) {
  const t = [...(game.user.targets || [])][0];
  if (!t?.actor) return ui.notifications.warn("Выделите целью (T) токен противника, затем нажмите снова.");
  if (t.actor.type === "horde") return ui.notifications.warn("Орда не может быть Добычей.");
  const st = clawState(actor);
  st.prey = { uuid: t.document.uuid, name: t.name || t.actor.name }; st.fell = false;
  await save(actor, st);
  const infB = infBonus(actor), allyPen = Math.ceil(infB / 2);
  say(actor, "Добыча названа", `${esc(actor.name)} выбирает Добычей <b>${esc(st.prey.name)}</b>. В первом Раунде Повелитель и Астартес варбанды в КП получают <b>+2 к Инициативе</b> и <b>+20 к Атакам</b> по Добыче.<br><small>Первый Клинок: рукопашные Повелителя +${infB} Pen, Астартес в КП +${allyPen} Pen; по Добыче под действием Страха — +1d10 урона.</small>`);
}
async function preyFell(actor, feared = false) {
  const st = clawState(actor);
  if (!st.prey || st.fell) return;
  st.fell = true;
  st.fearBonus = (Number(st.fearBonus) || 0) + 1;
  await save(actor, st);
  const r = eliteRes(actor, "Повелитель Когтя"), cur = resValue(actor, r), max = r.max(actor);
  const infB = infBonus(actor);
  const gain = feared ? (1 + infB) : 1;
  const next = Math.min(max, cur + gain);
  const restored = Math.max(0, next - cur);
  if (restored > 0) await setRes(actor, r, next);
  say(actor, feared ? "Добыча пала в Страхе" : "Добыча пала",
    `<b>${esc(st.prey.name)}</b> повержен. Рейтинг Страха ${esc(actor.name)} до конца битвы <b>+1</b>.${restored > 0 ? ` Восстановлено Приказов: <b>+${restored}</b>${feared ? ` (+1 Добыча, +${infB} Первый Клинок; лимит ${max})` : ` (до макс. ${max})`}.` : " Запас Приказов полон."}`);
}
const _giveBusy = new WeakSet();

async function give(actor, key, spend) {
  const o = (spend ? SPENDS : ORDERS).find(x => x.key === key); if (!o) return;
  if (_giveBusy.has(actor)) return;
  _giveBusy.add(actor);
  try {
    const st = clawState(actor), r = eliteRes(actor, "Повелитель Когтя"), have = resValue(actor, r), cost = o.cost ?? 1;
    if (have < cost) return ui.notifications.warn(`Не хватает Приказов (${have}/${cost}).`);
    if (o.once && st[o.key]) return ui.notifications.warn(`«${o.name}» — раз за бой.`);
    const n = givenNow(st);
    if (!spend && n >= 2) return ui.notifications.warn("За Раунд — не больше двух Приказов.");
    if (o.fate) {
      const fate = Number(actor.system?.fate?.value) || 0;
      if (fate < o.fate) return ui.notifications.warn("Нужно Очко Бесчестия.");
      await actor.update({ "system.fate.value": fate - o.fate });
    }
    if (!spend) { st.rnd = roundKey(); st.given = n + 1; }
    if (o.once) st[o.key] = true;
    await save(actor, st);
    await setRes(actor, r, have - cost);
    const act = spend ? "трата вне лимита" : n === 0 ? "свободное действие" : "полудействие";
    const orderTitle = spend ? o.name : `Приказ: «${o.name}»`;
    say(actor, orderTitle, `${o.text}<br><small>Приказов −${cost}${o.fate ? ", Очко Бесчестия −1" : ""} · ${act}. Действует на Астартес в Командном Присутствии в момент отдачи.</small>`);
  } finally {
    _giveBusy.delete(actor);
  }
}

export function wireClaw(root, actor, on) {
  on('[data-clw="prey"]', () => setPrey(actor));
  on('[data-clw="prey-clear"]', async () => { const st = clawState(actor); st.prey = null; st.fell = false; st.fearBonus = 0; await save(actor, st); });
  on('[data-clw="fell"]', () => preyFell(actor, false));
  on('[data-clw="fell-fear"]', () => preyFell(actor, true));
  on('[data-clw="order"]', d => give(actor, d.key, false));
  on('[data-clw="spend"]', d => give(actor, d.key, true));
}

let _registered = false;

export function registerClawLordHooks() {
  if (_registered || typeof Hooks === "undefined") return;
  _registered = true;
  // Новый Раунд — лимит «два Приказа» обнулился: перерисовать открытые листы Повелителей.
  Hooks.on("updateCombat", (combat, diff) => {
    if (!("round" in diff) && !("started" in diff)) return;
    for (const c of combat.combatants) if (isClawLord(c.actor) && c.actor.sheet?.rendered) c.actor.sheet.render(false);
  });
}
registerClawLordHooks();
