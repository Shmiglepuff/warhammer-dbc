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
import { getFaithMiracleSpec } from "../constants/faith-mechanics.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { ipCard, SYS } from "./shared.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { hasElite } from "../helpers/elites.mjs";
import { engineValue } from "./engine.mjs";
import { packIndex } from "../helpers/pack-cache.mjs";

const DialogV2 = () => foundry.applications.api.DialogV2;
export const SAINT_STEPS = [
  { n: 1, name: "Почитаемый", cond: "Inf 60+, Cor ≤ 10, 10 Чудес при свидетелях (1/сцену) или Благословлённый / Обет Крестоносца 5 (считается за 5 из 10)",
    fx: "+10 к Реквизиции у Экклезиархии и Сороритас. Пилигримы — Талант Pilgrim Host бесплатно. Снимает порог Cor 10 для Покаяния/Экзорцизма." },
  { n: 2, name: "Беатифицированный", cond: "Inf 75+, Cor ≤ 10, ни одного тяжкого Прегрешения со времени Почитания",
    fx: "1/сцену в бою или смертельной опасности его Чудо Веры возвращает союзникам в КП 1 Очко Судьбы (не Очки Веры; не срабатывает на переданное очко). Еретики и демоны −10 к Страху и Шоку при виде него." },
  { n: 3, name: "Живой Святой", cond: "Inf 100+, Cor 0, Истинная Вера (или Обет Крестоносца 5), Мученичество",
    fx: "Возвышение (1d10: успех 1–8; при Inf 110+ — 1–9): Святая Мощь, Святая Природа, Сосуд Императора, Чудотворец, Неугасимый, Дары Святости." }
];
const VIRTUE_STAT = { valour: "ws", insight: "per", fortitude: "t", perfection: "ag", faith: "wp" };
const STAT_RU = { ws: "WS", per: "P", t: "T", ag: "A", wp: "W" };
export const SAINT_TRAIT = "Живой Святой";
const SAINT_GOLD = { gc: "#ffd77a", gc2: "#8a6a1e", sigil: "systems/warhammer-dbc/assets/virtues/sig-faith.svg" };

export const saintStep = (a) => Math.max(0, Math.min(3, Number(a?.system?.sainthood) || 0));
const inf = (a) => Number(a.system.characteristics?.inf?.total) || 0;
const cor = (a) => Number(a.system.corruption?.value) || 0;
const hasCrusadeVow5 = (a) => a.items?.some(i => /Ступень 5|Обет Крестоносца.*5|Stage 5/i.test(i.name) && /Обет|Крестонос|Crusade/i.test(`${i.name} ${i.system?.source || ""}`))
  || Number(a.getFlag?.(SYS, "crusadeVowStage")) >= 5
  || (hasElite(a, "Обет Крестоносца") && engineValue(a, "Обет Крестоносца") >= 5);
const post = (actor, title, lines, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }), content: ipCard(SAINT_GOLD, title, lines), rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined
}, chatMode()));

/** Проверка условий следующей ступени (Книга Трона Revised, стр. 197–199): [{ok, text}]. */
export function saintChecks(actor) {
  const s = saintStep(actor), sys = actor.system;
  const blessed = hasElite(actor, "Благословлённый") || hasCrusadeVow5(actor);
  const miracles = Number(sys.saintMiracles) || 0;
  const effMiracles = miracles + (blessed ? 5 : 0);
  if (s === 0) return [
    { ok: inf(actor) >= 60, text: `Inf 60+ (сейчас ${inf(actor)})` },
    { ok: cor(actor) <= 10, text: `Порча ≤ 10 — иначе рост заморожен (сейчас ${cor(actor)})` },
    { ok: effMiracles >= 10, text: `10 Чудес при свидетелях (1/сцену) или подвигов; сейчас ${miracles}${blessed ? " + 5 (Благословлённый / Обет 5)" : ""}` }];
  if (s === 1) return [
    { ok: inf(actor) >= 75, text: `Inf 75+ (сейчас ${inf(actor)})` },
    { ok: cor(actor) <= 10, text: `Порча ≤ 10 — иначе рост заморожен (сейчас ${cor(actor)})` },
    { ok: null, text: "Ни одного тяжкого Прегрешения со времени Почитания (решает ГМ)" }];
  if (s === 2) return [
    { ok: inf(actor) >= 100, text: `Inf 100+ (сейчас ${inf(actor)})` },
    { ok: cor(actor) === 0, text: `Порча 0 (сейчас ${cor(actor)})` },
    { ok: !!(sys.hasTrueFaith || hasCrusadeVow5(actor)), text: "Трейт True Faith / Истинная Вера (или Обет Крестоносца 5)" },
    { ok: null, text: "Погиб по правилу Мученичества, отказавшись от всех способов спастись" }];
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
    dimmed: s === 3 && (cor(actor) > 0 || !!actor.getFlag?.(SYS, "saintSuppressed"))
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

/** Возвышение (Revised, стр. 198): мученическая смерть → 1d10: успех 1–8 (при Inf 110+ — 1–9) → Живой Святой. */
export async function ascend(actor) {
  if (!game.user.isGM) return ui.notifications.warn("Возвышение проводит ГМ.");
  if (saintStep(actor) >= 3) return ui.notifications.info(`${actor.name} уже Живой Святой.`);
  const checks = saintChecks(actor);
  const curInf = inf(actor);
  const thr = curInf >= 110 ? 9 : 8;
  const ok = await DialogV2().confirm({
    window: { title: "Возвышение — Живой Святой", icon: "fa-solid fa-sun" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p><b>${esc(actor.name)}</b> принял мученическую смерть. Бросок 1d10: успех на <b>1–${thr}</b>${curInf >= 110 ? " (Inf 110+)" : " (при Inf 110+ — 1–9)"} — Император возвращает его через 1d5 Раундов или дней.</p>
      <ul>${checks.map(c => `<li>${c.ok === true ? gi("check-mark") : c.ok === false ? gi("cancel") : gi("help")} ${c.text}</li>`).join("")}</ul>`
  });
  if (!ok) return;
  const r = await new Roll("1d10").evaluate();
  if (r.total > thr) {
    return post(actor, `${gi("holy-symbol")} Мученик — ${esc(actor.name)}`, [`1d10 = <b>${r.total}</b> > ${thr}. Император не вернул его: Мученичество срабатывает как обычно, посмертная Беатификация превращает одну его значимую вещь в реликвию.`], [r]);
  }
  const back = await new Roll("1d5").evaluate();
  const form = await applySaintPackage(actor);
  if (!form) return;
  await post(actor, `${gi("sunbeams")} Живой Святой — ${esc(actor.name)}`, [
    `1d10 = <b>${r.total}</b> ≤ ${thr}. Император возвращает Своего избранника через <b>${back.total}</b> Раундов или дней.`,
    "Святая Мощь, Святая Природа (вкл. Unnatural T +2, From Beyond, иммунитет к обычному Оглушению/Кровотечению), Сосуд Императора, Чудотворец (3/сессию, 1/сцену) и Неугасимый (< 75) — в силе. Демоны в Варпе почуяли его."
  ], [r, back]);
}

/** Пакет Возвышения (Книга Трона Revised, гл. VII, стр. 198–199). Идемпотентен через флаг saintPackageApplied. */
export async function applySaintPackage(actor) {
  if (!actor) return null;
  if (actor.getFlag?.(SYS, "saintPackageApplied") || actor.flags?.[SYS]?.saintPackageApplied) {
    ui.notifications?.info?.(`${actor.name}: пакет Возвышения Живого Святого уже применён.`);
    return "applied";
  }
  const sys = actor.system, vk = sys.virtue || "faith", vstat = VIRTUE_STAT[vk] || "wp";
  const form = await DialogV2().wait({
    window: { title: "Святая Природа — облик Святого", icon: "fa-solid fa-sun" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: "<p>Выберите проявление Святой Природы:</p>",
    buttons: [
      { action: "wings", label: "Крылья — Flyer (12)", default: true },
      { action: "halo", label: "Ореол Императора — свет 30 м" }
    ]
  });
  if (!form) return null;
  if (actor.getFlag?.(SYS, "saintPackageApplied") || actor.flags?.[SYS]?.saintPackageApplied) return "applied";
  const base = (k) => Number(sys.characteristics?.[k]?.base) || 0;
  const add = { wp: 10, fel: 10 }; add[vstat] = (add[vstat] || 0) + 10;
  const newMax = (Number(actor._source?.system?.wounds?.max ?? sys.wounds?.max) || 0) + 20;
  const upd = {
    "system.sainthood": 3,
    "system.wounds.max": newMax,
    "system.wounds.value": newMax,
    "system.wounds.critical": 0,
    [`flags.${SYS}.saintSuppressed`]: false,
    [`flags.${SYS}.saintPackageApplied`]: true
  };
  for (const [k, v] of Object.entries(add)) upd[`system.characteristics.${k}.base`] = base(k) + v;
  await actor.update(upd);
  const v = loyalVirtueByKey(vk);
  const desc = `<p><b>Книга Трона Revised, гл. VII — Возвышение (стр. 198–199).</b></p>
    <p><b>Святая Мощь.</b> +10 W, +10 F, +20 Ран, +10 ${STAT_RU[vstat]} (${v?.label || "Вера"}) — уже внесены в характеристики.</p>
    <p><b>Святая Природа.</b> Unnatural W (+3), Unnatural F (+3), Unnatural T (+2), From Beyond, Fear (2) против еретиков/мутантов/демонов, Dark Sight, Regeneration (3) с автоматическим тестом T, Sanctified Flesh, иммунитет к Оглушению и Кровотечению от обычного оружия (пробивается Daemonic / Warp Weapon / Tainted), Touched by the Fates (+5 — единожды). ${form === "halo" ? "Ореол Императора (свет 30 м: союзникам +10 к Морали и против психосил; демоны и еретики −10 к атакам по Святому)." : "Крылья (Flyer 12)."}</p>
    <p><b>Сосуд Императора.</b> Всё оружие (включая безоружные атаки) — Sanctified и +1d10 урона против демонов. В пределах W.b×3 м подавляет Daemonic Presence; демоны, получившие урон от Святого или находящиеся в W.b м и не нанёсшие урон в свой прошлый Ход, проходят Warp Instability с −10.</p>
    <p><b>Чудотворец.</b> До 3 изученных Чудес Веры за сессию бесплатно (не более 1 бесплатного Чуда за сцену; ограничение III Круга 1/13ч сохраняется; при Cor 1+ отключено).</p>
    <p><b>Неугасимый.</b> Не использует Божественную Защиту (Чудесное Спасение доступно). Погибнув, возвращается через 1d10 дней (−1d10 Влияния); ниже 75 — следующая смерть окончательна.</p>
    <p><b>Бремя Святости.</b> Обычное Прегрешение: −1d10 Inf; Тяжкое Прегрешение: −2d10 Inf и подавление Святой Природы до искупления. Раз в сессию 1d10: на 1–3 по следу идёт Высший Демон или культ.</p>
    <p><b>Дары Святости (опц., стр. 199).</b> За каждые +10 Inf выше 100 — 1 Дар (+10 макс. Ран; Святой Щит 1–35/—; Второе Проявление; Освящённое Воинство; Посредник Трона +1 бесплатное Чудо/сессию).</p>
    <p><b>Порча.</b> Иммунен к Порче, кроме Порчи от Провала. С любой Порчей (Cor 1+) теряет Святую Природу и Сосуд Императора, пока не очистится до 0.</p>`;
  if (!actor.items.some(i => i.type === "trait" && i.name === SAINT_TRAIT)) {
    const toAdd = [{
      name: SAINT_TRAIT, type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/sun.svg",
      system: { description: desc, effects: { charBonuses: [{ stat: "wp", value: 3 }, { stat: "fel", value: 3 }, { stat: "t", value: 2 }], fearRating: 2 } },
      flags: { [SYS]: { saintNature: true } }
    }, {
      name: "Touched by the Fates (+5) / Избранный Судьбой", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/sparkles.svg",
      system: { rating: 5, hasRating: true, description: "<p>Живой Святой: максимум Очков Судьбы +5 (Святая Природа, не складывается с другими Touched by the Fate).</p>" },
      flags: { [SYS]: { saintNature: true } }
    }, {
      name: "From Beyond / Из-за Грани", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/holy-symbol.svg",
      system: { description: "<p>Святая Природа: иммунитет к Страху, Шоку, контролю разума и Безумию от Страха/Варпа (Безумие от спасения сохраняется).</p>" },
      flags: { [SYS]: { saintNature: true } }
    }, {
      name: "Dark Sight / Ночное Зрение", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/all-seeing-eye.svg",
      system: { description: "<p>Святая Природа: видит в темноте без штрафов.</p>" },
      flags: { [SYS]: { saintNature: true } }
    }, {
      name: "Regeneration (3) / Регенерация (3)", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/heart-plus.svg",
      system: { rating: 3, hasRating: true, description: "<p>Святая Природа: автоматически восстанавливает 3 Раны в начале каждого Хода (тест T+0 проходится автоматически).</p>" },
      flags: { [SYS]: { saintNature: true } }
    }, {
      name: "Sanctified Flesh / Освящённая Плоть", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/spiked-halo.svg",
      system: { description: "<p>Святая Природа: тело освящено, безоружные удары — Sanctified; демоны в рукопашной/захвате получают 1d5 E (Святой) игнорируя AP и Daemonic.</p>" },
      flags: { [SYS]: { saintNature: true } }
    }, form === "halo" ? {
      name: "Ореол Императора / Emperor's Halo", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/spiked-halo.svg",
      system: { description: "<p>Святая Природа: свет Императора в радиусе 30 м; союзники в свете получают +10 к Морали и сопротивлению психосилам, а демоны и еретики — −10 к атакам по Святому.</p>" },
      flags: { [SYS]: { saintNature: true } }
    } : {
      name: "Flyer (12) / Крылья Святого", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/angel-wings.svg",
      system: { rating: 12, hasRating: true, effects: { flyer: 12 }, description: "<p>Святая Природа: крылья света, скорость полёта 12.</p>" },
      flags: { [SYS]: { saintNature: true } }
    }];
    if (!sys.hasTrueFaith) {
      toAdd.push({
        name: "True Faith / Истинная Вера", type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/dove.svg",
        system: { description: "<p>Даровано при Возвышении (Обет Крестоносца 5): 3 Очка Веры (отдельная шкала) и доступ к Чудесам Веры (гл. VI).</p>" }
      });
    }
    await actor.createEmbeddedDocuments("Item", toAdd);
  }
  return form;
}

/** Неугасимый (Revised, стр. 198): возвращение после смерти; окончательная смерть при Inf < 75. */
export async function saintReturn(actor) {
  if (!actor) return;
  if (!game.user?.isGM && !actor.isOwner) {
    return ui.notifications?.warn?.("Возвращение Святого доступно только ГМу или владельцу персонажа.");
  }
  const r = await new Roll("1d10").evaluate(), d = await new Roll("1d10").evaluate();
  const before = Number(actor.system.characteristics?.inf?.base) || 0, after = Math.max(0, before - r.total);
  const wMax = Number(actor.system.wounds?.max) || 0;
  await actor.update({ "system.characteristics.inf.base": after, "system.wounds.value": wMax, "system.wounds.critical": 0 });
  // Снимаем статус «dead» и флаг combatant.defeated (если ГМ)
  try {
    const hasDead = !!actor.statuses?.has?.("dead") || !!actor.effects?.some?.(e => e.statuses?.has?.("dead"));
    if (hasDead && typeof actor.toggleStatusEffect === "function") {
      await actor.toggleStatusEffect("dead", { active: false });
    }
  } catch (e) { console.warn("warhammer-dbc | saintReturn clear dead:", e); }
  if (game.user?.isGM && game.combat?.combatants) {
    try {
      const isTok = Boolean(actor.isToken || actor.token);
      const tokUuid = actor.token?.uuid || "";
      const tokId = actor.token?.id || (!isTok ? (actor.getActiveTokens?.()[0]?.id || "") : "");
      const cbs = [...game.combat.combatants].filter(c => {
        if (!c?.defeated) return false;
        if (isTok) {
          return (tokUuid && c.token?.uuid === tokUuid)
            || (tokId && c.tokenId === tokId)
            || (actor.uuid && c.actor?.uuid === actor.uuid);
        }
        return (tokId && c.tokenId === tokId)
          || (actor.uuid && c.actor?.uuid === actor.uuid)
          || (c.actorId === actor.id && c.token?.actorLink !== false);
      });
      if (cbs.length) {
        if (typeof game.combat.updateEmbeddedDocuments === "function") {
          await game.combat.updateEmbeddedDocuments("Combatant", cbs.map(c => ({ _id: c.id, defeated: false })));
        } else {
          for (const cb of cbs) await cb.update?.({ defeated: false });
        }
      }
    } catch (e) { console.warn("warhammer-dbc | saintReturn clear defeated:", e); }
  }
  const total = inf(actor);
  await post(actor, `${gi("sunbeams")} Неугасимый — ${esc(actor.name)}`, [
    `Святой возвращается через <b>${d.total}</b> дней (Раны восстановлены: ${wMax}/${wMax}). Влияние: <b>−${r.total}</b> (${before} → ${after}).`,
    total < 75 ? "<b>Влияние ниже 75 — следующая смерть окончательна.</b>" : "Пока Влияние не ниже 75, он вернётся снова."
  ], [d, r]);
}

/** Бремя Святости: раз в сессию — не идёт ли по следу Высший Демон. */
export async function saintHunt(actor) {
  const r = await new Roll("1d10").evaluate();
  await post(actor, `${gi("sun")} Бремя Святости — ${esc(actor.name)}`, [
    r.total <= 3 ? `1d10 = <b>${r.total}</b>: <b>по следу Святого идёт Высший Демон или культ.</b>` : `1d10 = <b>${r.total}</b>: в эту сессию Варп молчит.`
  ], [r]);
}

/** Прегрешение (вызывается из fate.mjs): откат ступени или цена Святого (−1d10 / −2d10 + подавление при Тяжком). */
export async function onTransgression(actor, grave) {
  const s = saintStep(actor), lines = [], rolls = [];
  if (s === 3) {
    const r = await new Roll(grave ? "2d10" : "1d10").evaluate(); rolls.push(r);
    const before = Number(actor.system.characteristics?.inf?.base) || 0;
    const upd = { "system.characteristics.inf.base": Math.max(0, before - r.total) };
    if (grave) upd[`flags.${SYS}.saintSuppressed`] = true;
    await actor.update(upd);
    lines.push(grave
      ? `Бремя Святости (Тяжкое): <b>−${r.total}</b> Влияния; Святая Природа подавлена до искупления.`
      : `Бремя Святости: <b>−${r.total}</b> Влияния.`);
  } else if (grave && s > 0) {
    await actor.update({ "system.sainthood": s - 1 });
    lines.push(`Ступень святости откатывается: <b>${esc(SAINT_STEPS[s - 1].name)}</b> → ${s - 1 ? esc(SAINT_STEPS[s - 2].name) : "нет"}.`);
  }
  return { lines, rolls };
}

const _saintFlagQueues = new WeakMap();
const _claimedMiracleScenes = new Set();
const _claimedActOfFaith = new Set();

function _readFlag(actor, key) {
  if (!actor) return undefined;
  if (typeof actor.getFlag === "function") return actor.getFlag(SYS, key);
  return actor.flags?.[SYS]?.[key];
}

/** Есть ли у персонажа талант «Act of Faith / Акт Веры» (Книга Трона, гл. IV). */
export function hasActOfFaithTalent(actor) {
  const raw = actor?.items;
  if (!raw) return false;
  const arr = Array.isArray(raw) ? raw : (Array.isArray(raw.contents) ? raw.contents : [...raw]);
  return arr.some(i => i?.type === "talent" && /Act\s+of\s+Faith|Акт\s+Веры/i.test(String(i.name || "")));
}

/** Сбрасывает использование таланта «Act of Faith / Акт Веры» на новую сессию. */
export async function resetActOfFaith(actor) {
  if (!actor || typeof actor.update !== "function") return false;
  await actor.update({ [`flags.${SYS}.actOfFaithUsed`]: false });
  return true;
}

function _miracleCircle(item) {
  const spec = getFaithMiracleSpec(item?.name);
  const raw = Number(spec?.circle ?? item?.system?.circle ?? item?.system?.tier);
  return Number.isFinite(raw) && raw > 0 ? raw : 1;
}

/** Чудо Веры (Revised, стр. 187, 198): счёт чудес (1/сцену), Чудотворец (3/сессию, 1 бесплатное/сцену, Cor 0), Акт Веры (1/сессию I–II Круг, макс. 1 бесплатное/сцену), Беатифицированный (1/сцену). */
export function miracleHook(actor, item, { commit = false } = {}) {
  const s = saintStep(actor), notes = [];
  const sceneId = globalThis.canvas?.scene?.id || "no-scene";
  const actorKey = String(actor?.uuid || actor?.id || "");
  const claimKey = `${actorKey}|${sceneId}`;
  const alreadyFreeScene = _readFlag(actor, "freeMiracleScene") === sceneId || _claimedMiracleScenes.has(claimKey);
  const alreadyCountScene = _readFlag(actor, "saintMiracleScene") === sceneId;
  const suppressed = cor(actor) > 0 || !!_readFlag(actor, "saintSuppressed");
  const flagUpdates = {};
  let free = false;
  let freeSource = "";
  if (s === 3 && !suppressed && !alreadyFreeScene) {
    const used = Array.isArray(_readFlag(actor, "saintFreeMiracles")) ? _readFlag(actor, "saintFreeMiracles") : [];
    const maxFree = 3 + (Number(_readFlag(actor, "saintExtraFreeMiracles")) || 0);
    if (used.length < maxFree && !used.includes(item?.id)) {
      free = true;
      freeSource = "miracleWorker";
      flagUpdates[`flags.${SYS}.saintFreeMiracles`] = [...used, item?.id];
      flagUpdates[`flags.${SYS}.freeMiracleScene`] = sceneId;
      if (commit) {
        _claimedMiracleScenes.add(claimKey);
        const prev = _saintFlagQueues.get(actor) || Promise.resolve();
        const next = prev
          .then(async () => {
            const latest = Array.isArray(_readFlag(actor, "saintFreeMiracles")) ? _readFlag(actor, "saintFreeMiracles") : [];
            if (latest.includes(item?.id) || latest.length >= maxFree) return;
            await actor.update({
              [`flags.${SYS}.saintFreeMiracles`]: [...latest, item?.id],
              [`flags.${SYS}.freeMiracleScene`]: sceneId
            });
          })
          .catch(err => {
            console.error("Warhammer DBC | saintFreeMiracles:", err);
          })
          .finally(() => {
            _claimedMiracleScenes.delete(claimKey);
          });
        _saintFlagQueues.set(actor, next);
      }
      notes.push(`Чудотворец (${used.length + 1}/${maxFree} за сессию, макс. 1 бесплатное за сцену): без траты Очка Веры/Судьбы.`);
    }
  }
  // Талант «Act of Faith / Акт Веры»: 1 бесплатное Чудо Веры I–II Круга за сессию, соблюдая предел 1 бесплатное/сцену.
  if (!free && !alreadyFreeScene && hasActOfFaithTalent(actor) && cor(actor) <= 20) {
    const circle = _miracleCircle(item);
    const actUsed = Boolean(_readFlag(actor, "actOfFaithUsed")) || _claimedActOfFaith.has(actorKey);
    if (!actUsed && circle <= 2) {
      free = true;
      freeSource = "actOfFaith";
      flagUpdates[`flags.${SYS}.actOfFaithUsed`] = true;
      flagUpdates[`flags.${SYS}.freeMiracleScene`] = sceneId;
      if (commit) {
        _claimedMiracleScenes.add(claimKey);
        _claimedActOfFaith.add(actorKey);
        const prev = _saintFlagQueues.get(actor) || Promise.resolve();
        const next = prev
          .then(async () => {
            if (_readFlag(actor, "actOfFaithUsed") || _readFlag(actor, "freeMiracleScene") === sceneId) return;
            await actor.update({
              [`flags.${SYS}.actOfFaithUsed`]: true,
              [`flags.${SYS}.freeMiracleScene`]: sceneId
            });
          })
          .catch(err => {
            console.error("Warhammer DBC | actOfFaithUsed:", err);
          })
          .finally(() => {
            _claimedMiracleScenes.delete(claimKey);
            _claimedActOfFaith.delete(actorKey);
          });
        _saintFlagQueues.set(actor, next);
      }
      notes.push("Акт Веры (1/сессию, Чудо I–II Круга, макс. 1 бесплатное за сцену): без траты Очка Веры/Судьбы.");
    }
  }
  if (s >= 2) notes.push("Беатифицированный (1/сцену в бою/опасности): союзники в КП восстанавливают 1 Очко Судьбы (не Очки Веры; не срабатывает на переданное очко).");
  return { free, freeSource, notes, count: !alreadyCountScene, sceneId, flagUpdates };
}
