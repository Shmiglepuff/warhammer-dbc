// module/nightlords/tab.mjs
// Вкладка «НОЧЬ» листа персонажа (Liber Noctis):
//   • tab-render.mjs  — HTML-шаблоны карточек и ключи сцены/боя (по actor.uuid)
//   • tab-actions.mjs — диалоги и операции (Происхождение, Приговоры, Видения, Некрокузнец)
//   • tab.mjs         — точка входа, привязка DOM-слушателей и перерисовка открытых листов

import {
  nlData, nlFlags, setNl, trophyStats, hasTalent,
  sceneState, nightOp, esc, eliteRes, eliteResList, resValue, setRes
} from "./core.mjs";
import { nightCard } from "./boot.mjs";
import { wireNecroConsole } from "./necro-hack.mjs";
import { isClawLord, wireClaw, resetClaw } from "./claw-lord.mjs";
import { wireEliteConsole } from "./elite-consoles.mjs";
import { renderNightTabHTML, sceneKey, combatKey, battleKey, foreseenKey } from "./tab-render.mjs";
import {
  sayNight, infName, infDelta, pickOrigin, baptize, warpBlink,
  killTheLight, rollVision, newSentence, closeSentence, necroStep
} from "./tab-actions.mjs";

export { newSentence, killTheLight };

const DialogV2 = () => foundry.applications.api.DialogV2;
const guide = (actor, section) => import("./guide.mjs").then(m => m.openNightGuide({ actor, section }));

function wireNightTab(app, root, actor, NL) {
  const editable = app.isEditable;
  root.querySelectorAll("[data-guide]").forEach(el => el.addEventListener("click", ev => { ev.preventDefault(); guide(actor, el.dataset.guide); }));
  root.querySelectorAll("[data-jump]").forEach(el => el.addEventListener("click", ev => {
    ev.preventDefault();
    const c = root.querySelector(`[data-card="${el.dataset.jump}"]`);
    if (!c) return;
    c.scrollIntoView({ block: "nearest", behavior: "smooth" });
    c.classList.remove("flash"); void c.offsetWidth; c.classList.add("flash");
  }));
  const on = (sel, fn) => root.querySelectorAll(sel).forEach(el => el.addEventListener("click", async ev => {
    ev.preventDefault();
    if (el.disabled || el.hasAttribute("disabled") || el.dataset.busy === "1" || !editable) return;
    el.dataset.busy = "1";
    try {
      await fn(el.dataset, el);
    } catch (err) {
      console.error("Warhammer DBC | nightlords tab action:", err);
    } finally {
      delete el.dataset.busy;
    }
  }));
  if (!editable) root.querySelectorAll("button, input, select").forEach(el => { el.disabled = true; });

  on('[data-nl="origin"]', () => pickOrigin(actor));
  if (eliteResList(actor).length) {
    const resolveEngine = (d, el) => eliteRes(actor, d.elite || el?.closest?.("[data-elite]")?.dataset?.elite);
    on('[data-nl="res"]', (d, el) => { const er = resolveEngine(d, el); if (er) setRes(actor, er, resValue(actor, er) + Number(d.d)); });
    on('[data-nl="res-full"]', (d, el) => {
      const er = resolveEngine(d, el);
      if (!er) return;
      if (er.eliteName === "Повелитель Когтя") resetClaw(actor);
      else setRes(actor, er, er.max(actor));
    });
    if (isClawLord(actor)) wireClaw(root, actor, on);
    wireEliteConsole(root, actor, on);
    on("[data-res-set]", (d, el) => {
      const er = resolveEngine(d, el);
      if (!er) return;
      const n = Number(d.resSet);
      setRes(actor, er, resValue(actor, er) === n ? n - 1 : n);
    });
    on('[data-nl="blink"]', () => warpBlink(actor));
  }
  on('[data-nl="baptism"]', () => baptize(actor));
  wireNecroConsole(on, actor);
  root.querySelector(".nlt-title input")?.addEventListener("change", ev => setNl(actor, { title: ev.target.value.trim() }));
  on('[data-nl="widget"]', () => import("./widget.mjs").then(m => m.toggleNightWidget(true)));
  on('[data-nl="terror"]', () => import("./widget.mjs").then(m => m.openCreateTerror(actor)));
  on('[data-nl="spend-terror"]', () => import("./widget.mjs").then(m => m.openSpendTerror(actor)));
  on('[data-nl="lightsupp"]', async () => {
    const lightSupp = actor.items.find(i => i.type === "gear" && /Глушитель Света/i.test(i.name));
    const qty = Math.max(0, Number(lightSupp?.system?.quantity ?? 1));
    if (lightSupp && qty < 1) return ui.notifications.warn("Глушители Света закончились.");
    const dur = await new Roll("1d5").evaluate();
    if (!(await nightOp({ light: "dark", usedPush: sceneKey(actor, "lightsupp"), reason: `Глушитель Света (${actor.name}): ${dur.total} раунд.`, logAlways: true }))) return;
    if (lightSupp && qty > 0) await lightSupp.update({ "system.quantity": qty - 1 });
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [dur], content: nightCard("Глушитель Света", `${esc(actor.name)} бросает гранату «Глушитель Света»: все источники света в <b>10 м</b> гаснут на <b>${dur.total} Раунд(ов)</b> (осталось: ${Math.max(0, qty - 1)} шт.).`) });
  });
  on('[data-nl="title-call"]', async () => {
    if (!(await nightOp({ used: sceneKey(actor, "title") }))) return;
    sayNight(actor, `«${nlFlags(actor).title}»`, `${esc(actor.name)} называет себя. Враг, слышавший о нём, проходит <b>тест Страха +0</b>.`);
  });
  on('[data-nl="killlight"]', () => killTheLight(actor));
  on('[data-nl="harvest"]', async () => {
    if (!(await nightOp({ terror: 1, used: combatKey(actor, "harvest"), reason: `Жатва Криков (${actor.name})` }))) return;
    sayNight(actor, "Жатва Криков", `Сломленный враг пал от руки ${esc(actor.name)}: Ужас сцены <b>+1</b>.`);
  });
  on('[data-nl="raise"]', async () => {
    const top = [...nlFlags(actor).trophies].sort((a, b) => (Number(b.inf) || 0) - (Number(a.inf) || 0))[0];
    if (!(await nightOp({ used: sceneKey(actor, "raise") }))) return;
    sayNight(actor, "Свежёванный трофей", `${esc(actor.name)} поднимает «${esc(top?.name)}». Враги в 10 м с Inf ниже <b>${Number(top?.inf) || 0}</b> проходят <b>тест Страха (1)</b>.`);
  });
  on('[data-nl="vox"]', async () => {
    if (!(await nightOp({ usedPush: sceneKey(actor, "vox") }))) return;
    sayNight(actor, "Вокс-визг", `Вражеские персонажи в 20 м проходят <b>тест Шока${hasTalent(actor, "Vox Scream") ? " −10" : " +0"}</b>.${hasTalent(actor, "Vox Scream") && sceneState().terror >= 3 ? " Ужас 3+: до конца следующего Раунда вражеские офицеры не отдают приказов по воксу, Командное Присутствие — 10 м." : ""}`);
  });
  on('[data-nl="lord"]', async () => {
    if (!(await nightOp({ terror: { set: Math.max(3, sceneState().terror) }, reason: `Повелитель Страха (${actor.name})` }))) return;
    await setNl(actor, { once: { ...(nlFlags(actor).once || {}), lord: new Date().toDateString() } });
    sayNight(actor, "Повелитель Страха", `Бой начинается с <b>Ужасом 3</b>. Пороги для Когтя ${esc(actor.name)} — 2/5/8 (выставьте в виджете).`);
  });
  on('[data-nl="suppress"]', async () => {
    if (!(await nightOp({ terror: -2, used: sceneKey(actor, "suppress"), reason: `Повелитель Страха: Подавление (${actor.name})` }))) return;
    sayNight(actor, "Повелитель Страха", `${esc(actor.name)} тратит <b>2 Ужаса</b>: выбранный вражеский отряд или Орда немедленно проходит <b>тест Подавления</b>.`);
  });
  on('[data-nl="foreseen"]', async () => {
    if (!(await nightOp({ used: foreseenKey(actor) }))) return;
    await actor.update({ "system.insanity.value": (Number(actor.system.insanity?.value) || 0) + 1 });
    sayNight(actor, "Предвиденный Удар", `${esc(actor.name)} уже видел этот удар во сне: атакующий <b>перебрасывает попадание и берёт худший результат</b>. Цена — <b>+1 Безумие</b>.`);
  });
  on('[data-nl="seer"]', async () => {
    if (!(await nightOp({ used: battleKey(actor, "seer") }))) return;
    sayNight(actor, "Видящий Смерть", `${esc(actor.name)} смотрит на союзника и видит, падёт ли тот в этом бою. <b>ГМ отвечает честно.</b> Раз за бой.`);
  });
  on('[data-nl="refuse"]', async () => {
    const ok = await DialogV2().confirm({ window: { title: "Отказ от Судьбы" }, classes: ["warhammer-dbc"], content: `<p>Раз за кампанию: ГМ меняет одну деталь видения смерти. Цена — Ментальная Травма (корбук, стр. 473) и <b>1d10 Порчи</b>.</p>` });
    if (!ok) return;
    const r = await new Roll("1d10").evaluate();
    await actor.update({ "system.corruption.value": (Number(actor.system.corruption?.value) || 0) + r.total });
    await setNl(actor, { once: { ...(nlFlags(actor).once || {}), refuse: true } });
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [r], content: nightCard("Отказ от Судьбы", `${esc(actor.name)} спорит с даром отца. <b>+${r.total} Порчи</b> и Ментальная Травма (стр. 473).`) });
  });
  on('[data-nl="sent-new"]', () => newSentence(actor));
  on('[data-nl="sent-done"]', d => closeSentence(actor, d.id, true));
  on('[data-nl="sent-fail"]', d => closeSentence(actor, d.id, false));
  on('[data-nl="sent-del"]', d => setNl(actor, { sentences: nlFlags(actor).sentences.filter(s => s.id !== d.id) }));
  on('[data-nl="tr-add"]', () => {
    const tgt = [...game.user.targets][0]?.actor;
    const inf = Number(tgt?.system?.characteristics?.inf?.total) || 0;
    return setNl(actor, { trophies: [...nlFlags(actor).trophies, { name: tgt ? `Трофей: ${tgt.name}` : "Новый трофей", inf, famous: false, head: false }] });
  });
  root.querySelectorAll("[data-tr]").forEach(el => el.addEventListener("change", () => {
    const list = foundry.utils.deepClone(nlFlags(actor).trophies), t = list[Number(el.dataset.tr)];
    if (!t) return;
    t[el.dataset.k] = el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) || 0 : el.value;
    void setNl(actor, { trophies: list });
  }));
  on('[data-nl="tr-del"]', d => setNl(actor, { trophies: nlFlags(actor).trophies.filter((_, i) => i !== Number(d.i)) }));
  on('[data-nl="tr-lose"]', async d => {
    const t = nlFlags(actor).trophies[Number(d.i)];
    await setNl(actor, { trophies: nlFlags(actor).trophies.filter((_, i) => i !== Number(d.i)) });
    await infDelta(actor, -1);
    sayNight(actor, "Трофей потерян", `${esc(actor.name)} лишился трофея «${esc(t?.name)}»: <b>−1 ${infName(actor)}</b>.`);
  });
  on('[data-nl="tr-scene"]', async () => {
    const n = trophyStats(actor).terror;
    if (!(await nightOp({ terror: n, used: sceneKey(actor, "trophy"), reason: `Трофеи ${actor.name}` }))) return;
    sayNight(actor, "Трофеи на виду", `Враги видят трофеи ${esc(actor.name)}: Ужас сцены <b>+${n}</b>.`);
  });
  on('[data-nl="vis-roll"]', () => rollVision(actor, NL));
  on('[data-nl="vis-spent"]', () => {
    const v = nlFlags(actor).vision;
    if (!v) return;
    return setNl(actor, { vision: { ...v, spent: !v.spent } });
  });
  on('[data-nl="vis-clear"]', () => setNl(actor, { vision: null }));
  on('[data-nl="living"]', () => {
    const cur = nlFlags(actor).vision;
    if (!cur) return;
    const v = NL.visions.find(x => x.roll === cur.roll);
    sayNight(actor, "Жить по Видению", `Сцена из видения «${esc(v?.name)}» наступила: <b>Преимущество на все тесты</b> до конца сцены.`);
    return setNl(actor, { vision: { ...cur, spent: true } });
  });
  on('[data-nl="necro"]', d => necroStep(actor, NL, Number(d.d)));
}

/** Точка входа: лист → контейнер вкладки. */
export async function renderNightTab(app, root, selectedElite = null) {
  if (!root) return;
  const NL = await nlData();
  const actor = app.actor;
  if (selectedElite && (!app.isEditable || actor.isOwner === false)) return;
  root.innerHTML = renderNightTabHTML(actor, NL, selectedElite);
  wireNightTab(app, root, actor, NL);
}

/** Перерисовать вкладку без полного рендера листа (после изменения сцены). */
export function refreshNightTabs() {
  const apps = new Set([
    ...Object.values(globalThis.ui?.windows || {}),
    ...(globalThis.foundry?.applications?.instances?.values?.() || [])
  ]);
  for (const app of apps) {
    const el = app?.element instanceof HTMLElement ? app.element : app?.element?.[0];
    if (!el) continue;
    if (app._nightTabRendered) {
      const root = el.querySelector('.tab[data-tab="night"] > .nlt-root, .nlt-tab > .nlt-root');
      if (root) renderNightTab(app, root);
    }
    for (const panel of el.querySelectorAll(".elq-card .elq-console.nlt-root")) {
      if (!panel.childElementCount || panel.dataset.loading) continue;
      const eliteName = panel.closest(".elq-card")?.dataset?.name;
      if (eliteName) renderNightTab(app, panel, eliteName);
    }
  }
}
