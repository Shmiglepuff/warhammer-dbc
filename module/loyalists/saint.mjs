// module/loyalists/saint.mjs
// ════════════════════════════════════════════════════════════════════════
//  Книга Трона, гл. VII: Беатификация и Живой Святой.
//   Ступени (system.sainthood): 0 — нет, 1 — Почитаемый, 2 — Беатифицированный,
//   3 — Живой Святой. Чудеса при свидетелях — system.saintMiracles (считаются
//   автоматически при каждом Чуде Веры, ГМ правит вручную).
//   • Почитаемый: Благословлённый, Inf 50, 10 Чудес → +Pilgrim Host бесплатно.
//   • Беатифицированный: Inf 75 без тяжких Прегрешений со времени Почитания.
//   • Живой Святой: Inf 100, Cor 0, True Faith, Мученичество → 1d10 ≤ Inf.b.
//     Пакет: +10 W, +10 F, +10 к х-ке Добродетели (Вера — ещё +10 W), +20 Ран,
//     черта «Живой Святой» (Unnatural W/F +3, Fear 2 против еретиков/мутантов/демонов),
//     +5 к максимуму Очков Судьбы (Чудотворец) и Touched by the Fates (+5).
//   • Тяжкое Прегрешение откатывает ступень; Святой теряет за Прегрешение 1d10 Inf.
//   • Порча 1+ у Святого гасит Святую Природу (черта не действует, см. actor.mjs).
// ════════════════════════════════════════════════════════════════════════
import { loyalVirtueByKey } from "../constants/imperial-faith.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { ipCard } from "../apps/infamy-points.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { hasElite } from "../helpers/elites.mjs";
import { packIndex } from "../helpers/pack-cache.mjs";

const SYS = "warhammer-dbc";
const DialogV2 = () => foundry.applications.api.DialogV2;
export const SAINT_STEPS = [
  { n: 1, name: "Почитаемый", cond: "Благословлённый, Inf 50, 10 Чудес Веры при свидетелях",
    fx: "+10 к Реквизиции у Экклезиархии и Сороритас. Пилигримы — Талант Pilgrim Host бесплатно." },
  { n: 2, name: "Беатифицированный", cond: "Inf 75, ни одного тяжкого Прегрешения со времени Почитания",
    fx: "Его Чудо Веры возвращает союзникам в Командном Присутствии 1 Очко Судьбы. Еретики и демоны −10 к Страху и Шоку при виде него." },
  { n: 3, name: "Живой Святой", cond: "Inf 100, Cor 0, Истинная Вера, Мученичество",
    fx: "Возвышение: Святая Мощь, Святая Природа, Сосуд Императора, Чудотворец, Неугасимый." }
];
const VIRTUE_STAT = { valour: "ws", insight: "per", fortitude: "t", perfection: "ag", faith: "wp" };
const STAT_RU = { ws: "WS", per: "P", t: "T", ag: "A", wp: "W" };
export const SAINT_TRAIT = "Живой Святой";
const SAINT_GOLD = { gc: "#ffd77a", gc2: "#8a6a1e", sigil: "systems/warhammer-dbc/assets/virtues/sig-faith.svg" };

export const saintStep = (a) => Math.max(0, Math.min(3, Number(a?.system?.sainthood) || 0));
const inf = (a) => Number(a.system.characteristics?.inf?.total) || 0;
const cor = (a) => Number(a.system.corruption?.value) || 0;
const post = (actor, title, lines, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }), content: ipCard(SAINT_GOLD, title, lines), rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined
}, chatMode()));

/** Проверка условий следующей ступени: [{ok, text}]. */
export function saintChecks(actor) {
  const s = saintStep(actor), sys = actor.system;
  const blessed = hasElite(actor, "Благословлённый");
  const miracles = Number(sys.saintMiracles) || 0;
  if (s === 0) return [
    { ok: blessed, text: "Элитный Архетип «Благословлённый»" },
    { ok: inf(actor) >= 50, text: `Inf 50 (сейчас ${inf(actor)})` },
    { ok: miracles >= 10, text: `10 Чудес Веры при свидетелях (сейчас ${miracles})` }];
  if (s === 1) return [
    { ok: inf(actor) >= 75, text: `Inf 75 (сейчас ${inf(actor)})` },
    { ok: cor(actor) <= 10, text: `Порча не выше 10 — иначе рост заморожен (сейчас ${cor(actor)})` },
    { ok: null, text: "Ни одного тяжкого Прегрешения со времени Почитания (решает ГМ)" }];
  if (s === 2) return [
    { ok: inf(actor) >= 100, text: `Inf 100 (сейчас ${inf(actor)})` },
    { ok: cor(actor) === 0, text: `Порча 0 (сейчас ${cor(actor)})` },
    { ok: !!sys.hasTrueFaith, text: "Трейт True Faith / Истинная Вера" },
    { ok: null, text: "Погиб по правилу Мученичества, отказавшись от Чудесного Спасения" }];
  return [];
}

/** Контекст панели «Святость» на вкладке «Записи». */
export function saintContext(actor) {
  const s = saintStep(actor);
  return {
    step: s, isSaint: s === 3, miracles: Number(actor.system.saintMiracles) || 0,
    steps: SAINT_STEPS.map(x => ({ ...x, on: s >= x.n, next: s + 1 === x.n })),
    checks: saintChecks(actor).map(c => ({ ...c, icon: c.ok === true ? "wh-gi gi-check-mark" : c.ok === false ? "wh-gi gi-cancel" : "wh-gi gi-help" })),
    next: SAINT_STEPS[s] || null,
    advLabel: SAINT_STEPS[s] ? (SAINT_STEPS[s].n === 3 ? "Возвышение" : `Признать: ${SAINT_STEPS[s].name}`) : "",
    dimmed: s === 3 && cor(actor) > 0
  };
}

/** ГМ признаёт следующую ступень (Почитаемый / Беатифицированный). */
export async function advanceSaint(actor) {
  if (!game.user.isGM) return ui.notifications.warn("Ступень святости признаёт ГМ.");
  const s = saintStep(actor);
  if (s >= 2) return ascend(actor);
  const step = SAINT_STEPS[s], checks = saintChecks(actor), bad = checks.filter(c => c.ok === false);
  const ok = await DialogV2().confirm({
    window: { title: step.name, icon: "fa-solid fa-sun" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p>Признать <b>${esc(actor.name)}</b> — <b>${esc(step.name)}</b>?</p><ul>${checks.map(c => `<li>${c.ok === true ? "✓" : c.ok === false ? "✗" : "?"} ${c.text}</li>`).join("")}</ul>
      ${bad.length ? "<p><i>Не все условия выполнены — признать всё равно (решение ГМа)?</i></p>" : ""}<p>${step.fx}</p>`
  });
  if (!ok) return;
  await actor.update({ "system.sainthood": step.n });
  const lines = [`<b>${esc(step.name)}.</b> ${step.fx}`];
  if (step.n === 1) {
    const pack = game.packs.get(`${SYS}.talents`);
    const index = pack ? await packIndex(pack.collection) : [];
    const e = index.find(x => /^Pilgrim Host/i.test(x.name));
    if (e && !actor.items.some(i => /^Pilgrim Host/i.test(i.name))) {
      const [docObj] = await Promise.all([pack.getDocument(e._id)]);
      if (docObj) {
        const doc = docObj.toObject(); doc.system.cost = 0;
        await actor.createEmbeddedDocuments("Item", [doc]); lines.push("Талант <b>Pilgrim Host</b> получен бесплатно.");
      }
    }
  }
  await post(actor, `${gi("sun")} ${esc(step.name)} — ${esc(actor.name)}`, lines);
}

/** Возвышение: мученическая смерть → 1d10 ≤ Inf.b → Живой Святой. */
export async function ascend(actor) {
  if (!game.user.isGM) return ui.notifications.warn("Возвышение проводит ГМ.");
  if (saintStep(actor) >= 3) return ui.notifications.info(`${actor.name} уже Живой Святой.`);
  const checks = saintChecks(actor);
  const ok = await DialogV2().confirm({
    window: { title: "Возвышение — Живой Святой", icon: "fa-solid fa-sun" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p><b>${esc(actor.name)}</b> принял мученическую смерть. Бросок 1d10: результат не больше Inf.b (${Number(actor.system.characteristics?.inf?.bonus) || 0}) — Император возвращает его через 1d5 Раундов или дней.</p>
      <ul>${checks.map(c => `<li>${c.ok === true ? gi("check-mark") : c.ok === false ? gi("cancel") : gi("help")} ${c.text}</li>`).join("")}</ul>`
  });
  if (!ok) return;
  const infB = Number(actor.system.characteristics?.inf?.bonus) || 0;
  const r = await new Roll("1d10").evaluate();
  if (r.total > infB) {
    return post(actor, `${gi("holy-symbol")} Мученик — ${esc(actor.name)}`, [`1d10 = <b>${r.total}</b> > Inf.b ${infB}. Император не вернул его: Мученичество срабатывает как обычно, посмертная Беатификация превращает его вещи в реликвии.`], [r]);
  }
  const back = await new Roll("1d5").evaluate();
  const form = await applySaintPackage(actor);
  if (!form) return;
  await post(actor, `${gi("sunbeams")} Живой Святой — ${esc(actor.name)}`, [
    `1d10 = <b>${r.total}</b> ≤ Inf.b ${infB}. Император возвращает Своего избранника через <b>${back.total}</b> Раундов или дней.`,
    "Святая Мощь, Святая Природа, Сосуд Императора, Чудотворец и Неугасимый — в силе. Демоны в Варпе почуяли его."
  ], [r, back]);
}

/** Пакет Возвышения (гл. VII «Живой Святой»). */
export async function applySaintPackage(actor) {
  const sys = actor.system, vk = sys.virtue || "faith", vstat = VIRTUE_STAT[vk] || "wp";
  const form = await DialogV2().wait({
    window: { title: "Святая Природа — облик Святого", icon: "fa-solid fa-sun" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: "<p>Выберите проявление Святой Природы:</p>",
    buttons: [
      { action: "wings", label: "Крылья — Flyer (12)", default: true },
      { action: "halo", label: "Ореол — свет 30 м" }
    ]
  });
  if (!form) return null;
  const base = (k) => Number(sys.characteristics?.[k]?.base) || 0;
  const add = { wp: 10, fel: 10 }; add[vstat] = (add[vstat] || 0) + 10;
  const newMax = (Number(sys.wounds?.max) || 0) + 20;
  const upd = { "system.sainthood": 3, "system.wounds.max": newMax, "system.wounds.value": newMax, "system.wounds.critical": 0 };
  for (const [k, v] of Object.entries(add)) upd[`system.characteristics.${k}.base`] = base(k) + v;
  await actor.update(upd);
  const v = loyalVirtueByKey(vk);
  const desc = `<p><b>Книга Трона, гл. VII — Возвышение.</b></p>
    <p><b>Святая Мощь.</b> +10 W, +10 F, +20 Ран, +10 ${STAT_RU[vstat]} (${v?.label || "Вера"}) — уже внесены в характеристики.</p>
    <p><b>Святая Природа.</b> Unnatural W (+3), Unnatural F (+3), Fear (2) — только против еретиков, мутантов и демонов, Dark Sight, Regeneration (3), Sanctified Flesh, Touched by the Fates (+5). ${form === "halo" ? "Ореол (свет 30 м)." : "Крылья (Flyer 12)."}</p>
    <p><b>Сосуд Императора.</b> Всё оружие, включая безоружные атаки, — Sanctified и +1d10 урона против демонов. Демоны в W.b×5 м не используют Daemonic Presence и проходят Warp Instability в начале каждого Раунда.</p>
    <p><b>Чудотворец.</b> Каждое изученное Чудо Веры — раз за сессию без траты Очка Судьбы. Максимум Очков Судьбы +5.</p>
    <p><b>Неугасимый.</b> Не использует Чудесное Спасение и Божественную Защиту. Погибнув, возвращается через 1d10 дней (−1d10 Влияния); ниже 90 — следующая смерть окончательна.</p>
    <p><b>Бремя Святости.</b> Каждое Прегрешение — −1d10 Влияния. Демоны чуют Святого: раз в сессию 1d10, на 1–3 по следу идёт Высший Демон или культ.</p>
    <p><b>Порча.</b> Иммунен к Порче, кроме Порчи от Провала. С любой Порчей теряет Святую Природу и Сосуд Императора, пока не очистится.</p>`;
  if (!actor.items.some(i => i.type === "trait" && i.name === SAINT_TRAIT)) {
    const toAdd = [{
      name: SAINT_TRAIT, type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/sun.svg",
      system: { description: desc, effects: { charBonuses: [{ stat: "wp", value: 3 }, { stat: "fel", value: 3 }], fearRating: 2 } },
      flags: { [SYS]: { saintNature: true } }
    }, {
      name: "Touched by the Fates (+5) / Избранный Судьбой", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/sparkles.svg",
      system: { rating: 5, description: "<p>Живой Святой: максимум Очков Судьбы +5 (Святая Природа).</p>" },
      flags: { [SYS]: { saintNature: true } }
    }, {
      name: "Dark Sight / Ночное Зрение", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/all-seeing-eye.svg",
      system: { description: "<p>Святая Природа: видит в темноте без штрафов.</p>" },
      flags: { [SYS]: { saintNature: true } }
    }, {
      name: "Regeneration (3) / Регенерация (3)", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/heart-plus.svg",
      system: { rating: 3, hasRating: true, description: "<p>Святая Природа: восстанавливает 3 Раны в начале каждого Хода при успешном тесте T+0.</p>" },
      flags: { [SYS]: { saintNature: true } }
    }, {
      name: "Sanctified Flesh / Освящённая Плоть", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/spiked-halo.svg",
      system: { description: "<p>Святая Природа: тело освящено, безоружные удары — Sanctified.</p>" },
      flags: { [SYS]: { saintNature: true } }
    }, form === "halo" ? {
      name: "Ореол Святого / Saintly Halo", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/spiked-halo.svg",
      system: { description: "<p>Святая Природа: излучает свет Императора в радиусе 30 м, разгоняя тьму.</p>" },
      flags: { [SYS]: { saintNature: true } }
    } : {
      name: "Flyer (12) / Крылья Святого", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/angel-wings.svg",
      system: { rating: 12, hasRating: true, description: "<p>Святая Природа: крылья света, скорость полёта 12.</p>" },
      flags: { [SYS]: { saintNature: true } }
    }];
    await actor.createEmbeddedDocuments("Item", toAdd);
  }
  return form;
}

/** Неугасимый: возвращение после смерти. */
export async function saintReturn(actor) {
  const r = await new Roll("1d10").evaluate(), d = await new Roll("1d10").evaluate();
  const before = Number(actor.system.characteristics?.inf?.base) || 0, after = Math.max(0, before - r.total);
  const wMax = Number(actor.system.wounds?.max) || 0;
  await actor.update({ "system.characteristics.inf.base": after, "system.wounds.value": wMax, "system.wounds.critical": 0 });
  const total = inf(actor);
  await post(actor, `${gi("sunbeams")} Неугасимый — ${esc(actor.name)}`, [
    `Святой возвращается через <b>${d.total}</b> дней (Раны восстановлены: ${wMax}/${wMax}). Влияние: <b>−${r.total}</b> (${before} → ${after}).`,
    total < 90 ? "<b>Влияние ниже 90 — следующая смерть окончательна.</b>" : "Пока Влияние не ниже 90, он вернётся снова."
  ], [d, r]);
}

/** Бремя Святости: раз в сессию — не идёт ли по следу Высший Демон. */
export async function saintHunt(actor) {
  const r = await new Roll("1d10").evaluate();
  await post(actor, `${gi("sun")} Бремя Святости — ${esc(actor.name)}`, [
    r.total <= 3 ? `1d10 = <b>${r.total}</b>: <b>по следу Святого идёт Высший Демон или культ.</b>` : `1d10 = <b>${r.total}</b>: в эту сессию Варп молчит.`
  ], [r]);
}

/** Прегрешение (вызывается из fate.mjs): откат ступени или цена Святого. */
export async function onTransgression(actor, grave) {
  const s = saintStep(actor), lines = [], rolls = [];
  if (s === 3) {
    const r = await new Roll("1d10").evaluate(); rolls.push(r);
    const before = Number(actor.system.characteristics?.inf?.base) || 0;
    await actor.update({ "system.characteristics.inf.base": Math.max(0, before - r.total) });
    lines.push(`Бремя Святости: <b>−${r.total}</b> Влияния.`);
  } else if (grave && s > 0) {
    await actor.update({ "system.sainthood": s - 1 });
    lines.push(`Ступень святости откатывается: <b>${esc(SAINT_STEPS[s - 1].name)}</b> → ${s - 1 ? esc(SAINT_STEPS[s - 2].name) : "нет"}.`);
  }
  return { lines, rolls };
}

const _saintFlagQueues = new WeakMap();

/** Чудо Веры: счёт чудес, бесплатное чудо Святого, напоминание Беатифицированного. */
export function miracleHook(actor, item) {
  const s = saintStep(actor), notes = [];
  let free = false;
  if (s === 3 && cor(actor) === 0) {
    const used = actor.getFlag(SYS, "saintFreeMiracles") || [];
    if (!used.includes(item.id)) {
      free = true;
      const prev = _saintFlagQueues.get(actor) || Promise.resolve();
      const next = prev
        .then(() => {
          const latest = actor.getFlag(SYS, "saintFreeMiracles") || [];
          if (latest.includes(item.id)) return;
          return actor.setFlag(SYS, "saintFreeMiracles", [...latest, item.id]);
        })
        .catch(err => console.error("Warhammer DBC | saintFreeMiracles:", err));
      _saintFlagQueues.set(actor, next);
      notes.push("Чудотворец: это Чудо в сессии — без траты Очка Судьбы.");
    }
  }
  if (s >= 2) notes.push("Беатифицированный: союзники в Командном Присутствии восстанавливают 1 Очко Судьбы.");
  return { free, notes, count: true };
}
