// module/nightlords/claw-lord.mjs
// ════════════════════════════════════════════════════════════════════════
//  Пульт Повелителя Когтя (Liber Noctis, гл. VI, актуальная редакция):
//  Добыча (Inf 30+, +2 Иниц. и +20 в 1-м Раунде, +1 Страх и +1 Приказ при гибели),
//  Первый Клинок (+Inf.b Pen / +½ Inf.b Pen КП, +1d10 Dmg по напуганной Добыче
//  и +Inf.b Приказов за убийство в Страхе), Приказы Когтя (лимит 2 за Раунд).
//  Состояние — флаг nlClaw, привязан к id текущего боя (новый бой → чистый лист).
// ════════════════════════════════════════════════════════════════════════
import { SYS, hasTalent, esc, eliteRes, resValue, setRes, nightOp } from "./core.mjs";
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

// ── Приказы (Трейт «Приказы Когтя» + таланты, Liber Noctis Revised) ────────
const ORDERS = [
  { key: "scatter", name: "Рассыпаться!", icon: "fa-arrows-split-up-and-left", cost: 1,
    text: "До <b>½ F.b (окр.▲)</b> братьев совершают <b>Полудвижение</b> без Свободных Атак (не входя в базовый контакт с врагом)." },
  { key: "charge", name: "В атаку!", icon: "fa-person-running", cost: 1,
    text: "Один выбранный брат, ещё не действовавший в Раунде и не Оглушённый/Подавленный, немедленно совершает <b>Натиск вне очереди</b> (тратит его Ход в Раунде)." },
  { key: "shadow", name: "В тень!", icon: "fa-moon", cost: 1,
    text: "Братья в полутьме или тьме вне прямой видимости получают <b>+20 к Stealth</b> и бесплатный тест на сокрытие до атаки, выхода на свет или конца их следующего Хода." },
  { key: "pincer", name: "Хватка!", icon: "fa-hands-holding-circle", cost: 1, talent: "Jaw of the Claw",
    text: "Враг в базовом контакте с 2+ Астартес в КП: до начала следующего Хода Повелителя первая попытка цели совершить не-рукопашное действие (кроме защитной Реакции) требует <b>встречного теста WS+0 vs WS+0</b> одного из братьев. Провал — действие сгорает." },
  { key: "nfl", name: "Вытащить!", icon: "fa-person-walking-arrow-loop-left", cost: 1, talent: "No Fallen Left", once: true,
    text: "Раз за бой при Беспомощном/без сознания брате в КП: Повелитель или один брат <b>тратит Реакцию</b>, перемещается к упавшему до <b>1×SPD</b> и оттаскивает его ещё на <b>½ (окр.▲) SPD</b> без штрафов переноски." },
  { key: "ave", name: "Ave Dominus Nox!", icon: "fa-skull", cost: 2, talent: "Ave Dominus Nox", once: true, fate: 1,
    text: "Полудействием: все враги в <b>20 м</b>, видящие или слышащие его, проходят тест <b>Fear (2)</b> (даже если уже тестировали Страх). Каждый брат в КП немедленно совершает бесплатное <b>Полудвижение</b>, а первая его атака до конца Раунда по провалившему этот тест врагу получает <b>+10 к попаданию и +1d5 к урону</b>." }
];
/** Траты Приказов на таланты — вне лимита «два Приказа за Раунд». */
const SPENDS = [
  { key: "pred", name: "Хищник Хищников", icon: "fa-crosshairs", talent: "Predator of Predators",
    text: "Реакцией за 1 Приказ против Добычи (Inf 50+ или Элитный Архетип) в Базовом контакте при объявлении доп. атаки/Реакции от Трейта/Таланта: до эффекта цели — <b>встречный тест WS+0 vs WS+0</b>. Победа — доп. атака/Реакция отменена, ресурсы сгорают." }
];

// ── Разметка ──────────────────────────────────────────────────────────────
export function clawSection(actor) {
  const st = clawState(actor), r = eliteRes(actor, "Повелитель Когтя"), have = resValue(actor, r);
  const n = givenNow(st), round = game.combat?.round ?? 0, inCombat = !!game.combat?.started;
  const prey = st.prey;
  const infB = infBonus(actor), lordPen = Math.min(4, Math.ceil(infB / 2));
  const firstRound = inCombat && round <= 1 && prey && !st.fell;
  const preyRow = prey
    ? `<div class="clw-prey ${st.fell ? "fell" : ""}"><i class="fa-solid ${st.fell ? "fa-skull-crossbones" : "fa-crosshairs"}"></i>
        <span><b>${esc(prey.name)}</b><small>${st.fell
          ? `Добыча пала${st.fearBonus ? ` · Страх +${st.fearBonus} (макс. Fear 2) до конца боя` : ""}`
          : firstRound
            ? "Раунд 1: Повелитель и Астартес Когтя в КП получают +2 Инициативы и +10 к атакам по Добыче"
            : "Со 2-го Раунда (раз/Раунд): Реакцией — брат в КП смещается к Добыче на ½ SPD"}</small></span>
        ${st.fell ? "" : `<button type="button" data-clw="fell" data-tooltip="Добыча убита: Страх +1 (до Fear 2), +1 Ужас сцены, Приказы +1"><i class="fa-solid fa-skull"></i>Пала</button>
          <button type="button" data-clw="fell-fear" data-tooltip="Повелитель лично добил Добычу в Страхе/Шоке/Подавлении или при Ужасе 3+: Страх +1 (до Fear 2), +1 Ужас сцены, Приказы +2"><i class="fa-solid fa-ghost"></i>В Страхе (+2)</button>`}
        <a data-clw="prey-clear" data-tooltip="Снять Добычу"><i class="fa-solid fa-xmark"></i></a></div>`
    : `<div class="clw-prey none"><i class="fa-solid fa-crosshairs"></i><span><b>Добыча не выбрана</b><small>Значимый противник (Inf 30+); не Миньон и не Орда. Сменить до конца боя нельзя.</small></span>
        <button type="button" data-clw="prey" data-tooltip="Выделите токен цели (T) и нажмите"><i class="fa-solid fa-bullseye"></i>Цель → Добыча</button></div>`;
  const blade = prey && !st.fell
    ? `<div class="clw-blade"><label><i class="fa-solid fa-khanda"></i>Первый Клинок <small>Повелитель: <b>+${lordPen} Pen</b> · Астартес в КП: <b>+2 Pen</b> · 1/Раунд по Добыче в Страхе/Шоке/Подавлении или при Ужасе 3+: <b>+1d5 Dmg</b> (добил лично → <b>+2</b> Приказа)</small></label></div>`
    : "";
  const btn = (o, spend) => {
    if (o.talent && !hasTalent(actor, o.talent)) return "";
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
  const infB = infBonus(actor), lordPen = Math.min(4, Math.ceil(infB / 2));
  say(actor, "Добыча названа", `${esc(actor.name)} выбирает Добычей <b>${esc(st.prey.name)}</b>. В первом Раунде Повелитель и Астартес Когтя в КП получают <b>+2 к Инициативе</b> и <b>+10 к атакам</b> по Добыче.<br><small>Первый Клинок: рукопашные Повелителя +${lordPen} Pen, Астартес в КП +2 Pen; 1/Раунд по Добыче в Страхе/Шоке/Подавлении или при Ужасе 3+ — +1d5 урона.</small>`);
}
async function preyFell(actor, feared = false) {
  const st = clawState(actor);
  if (!st.prey || st.fell) return;
  st.fell = true;
  st.fearBonus = Math.min(1, (Number(st.fearBonus) || 0) + 1);
  await save(actor, st);
  await nightOp({ terror: 1, reason: `Гибель Добычи (${st.prey.name})` });
  const r = eliteRes(actor, "Повелитель Когтя"), cur = resValue(actor, r), max = r.max(actor);
  const gain = feared ? 2 : 1;
  const next = Math.min(max, cur + gain);
  const restored = Math.max(0, next - cur);
  if (restored > 0) await setRes(actor, r, next);
  say(actor, feared ? "Добыча пала в Страхе" : "Добыча пала",
    `<b>${esc(st.prey.name)}</b> повержен. Рейтинг Страха ${esc(actor.name)} до конца битвы <b>+1 (до макс. Fear 2)</b>, Ужас сцены <b>+1</b>.${restored > 0 ? ` Восстановлено Приказов: <b>+${restored}</b> (до макс. ${max}).` : " Запас Приказов полон."}`);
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
  on('[data-clw="prey-clear"]', async () => { const st = clawState(actor); st.prey = null; st.fell = false; await save(actor, st); });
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
