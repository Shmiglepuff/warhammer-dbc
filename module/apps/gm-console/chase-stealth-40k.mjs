// module/apps/gm-console/chase-stealth-40k.mjs
// Трекер Погони и Скрытности / Тревоги сектора Warhammer 40k:
//  • 4 режима погони (Улей пешком / Техника и байки / Шпили и крыши / Космос и Пустота)
//  • Колода 40k осложнений, расчёт раундов 1d100 по реальным навыкам, вывод в чат
//  • Шкала Тревоги гарнизона (0..6) с авто-клаксоном, подъёмом Ужаса и автозапуском Волны подкреплений!

import {
  SYS, GMC_TPL, esc, setting, signedMod, makeAppBase, decorateApp, refuse, ensureGmcTemplates
} from "./util.mjs";
import { postSimpleCard } from "./cards.mjs";
import { getPartyActors, rollSkillCheck } from "./adapter.mjs";

const BaseApp = makeAppBase();

export const CHASE_MODES_40K = Object.freeze({
  hive:     { label: "Пешая по Улью (Атлетика)",       skill: "athletics",  stepM: 12 },
  vehicle:  { label: "На технике / байках (Ловкость)", skill: "char:ag",    stepM: 40 },
  spires:   { label: "По шпилям и балкам (Акробатика)", skill: "acrobatics", stepM: 10 },
  void:     { label: "В пустоте / космосе (Воспр.)",   skill: "char:per",   stepM: 500 }
});

export const GUARD_PRESETS_40K = Object.freeze([
  { label: "Пьяные рабочие подулья",         mod: 20 },
  { label: "Патруль СПО / Гвардии",          mod: 0 },
  { label: "Адептус Арбитес с ауспексом",    mod: -10 },
  { label: "Скитарии и сервочерепа-сканеры", mod: -20 },
  { label: "Элита Инквизиции / Астартес",    mod: -30 }
]);

const COMPLICATIONS_40K = {
  hive: [
    { title: "Обвал прометийной трубы", text: "Горячий пар и едкий дым заливают коридор — тест Стойкости (+0) или −1 шаг и 1 Усталость." },
    { title: "Процессия пилигримов Экклезиархии", text: "Толпа фанатиков перегораживает проход — Атлетика (−10) или Ловкость рук, чтобы проскользнуть." },
    { title: "Заклинивший гермошлюз", text: "Проход сужается! Акробатика (−10) в прыжке или Техпользование, чтобы заклинить привод." },
    { title: "Патруль Арбитес на перекрёстке", text: "Вокс-сирены и вспышки фонарей — Скрытность (−10) или смена маршрута (−1 шаг)." }
  ],
  vehicle: [
    { title: "Разлитое масло и обломки шасси", text: "Занос на тракте! Тест Ловкости (−10), иначе потеря управления и −1 шаг." },
    { title: "Тяжёлый грузовой автопоезд", text: "Колонна перекрыла магистраль — проскочить под прицепом (Ловкость −20) или в объезд (−1 шаг)." },
    { title: "Огневая точка на эстакаде", text: "Короткая очередь по курсу! Уклонение (+0) или попадание 1d10+3 I по борту." }
  ],
  spires: [
    { title: "Проржавевший мостик над бездной", text: "Решётка рушится под ногами — Акробатика (−10), иначе срыв и удержание на краю (−2 шага)." },
    { title: "Порыв токсичного ветра шпилей", text: "Видимость падает до 5 м — Восприятие (−10), чтобы не сбиться с маршрута." },
    { title: "Стая кибер-воронов и сервочерепов", text: "Ослепляющий шум крыльев и датчиков — Уклонение (+0) или −1 шаг." }
  ],
  void: [
    { title: "Плотное астероидное поле", text: "Маневрирование между глыбами льда и железа — Восприятие (−20) или повреждение обшивки." },
    { title: "Помехи ауспекса от солнечной вспышки", text: "Сенсоры слепнут на 1 ход — беглец получает +10 на отрыв!" },
    { title: "Гравитационный колодец луны", text: "Опасный грави-манёвр: успешный тест (−10) даёт +2 шага дистанции!" }
  ]
};

function defaultState() {
  return {
    tab: "chase",
    chase: { mode: "hive", round: 0, gap: 3, maxGap: 8, runners: [], pursuers: [], lastComplication: null },
    stealth: { alarm: 0, maxAlarm: 6, guardMod: -10, waveId: "", triggered: false }
  };
}

let _memState = defaultState();

function readState() {
  const sc = globalThis.canvas?.scene;
  const saved = sc?.getFlag?.(SYS, "gmcChaseStealth");
  if (saved && typeof saved === "object") {
    return globalThis.foundry.utils.mergeObject(defaultState(), globalThis.foundry.utils.deepClone(saved), { inplace: false });
  }
  return globalThis.foundry.utils.deepClone(_memState);
}

async function saveState(st) {
  _memState = globalThis.foundry.utils.deepClone(st);
  const sc = globalThis.canvas?.scene;
  if (sc && globalThis.game?.user?.isGM) await sc.setFlag(SYS, "gmcChaseStealth", _memState);
}

export function computeAlarmStage(alarm, maxAlarm = 6) {
  const a = Number(alarm) || 0;
  const m = Math.max(1, Number(maxAlarm) || 6);
  if (a >= m) return { key: "alarm", label: "ТРЕВОГА! ОБНАРУЖЕНЫ!", tone: "danger" };
  if (a / m >= 0.65) return { key: "search", label: "Активный поиск", tone: "warn" };
  if (a > 0) return { key: "suspicion", label: "Подозрение", tone: "warn" };
  return { key: "calm", label: "Чисто (скрыты)", tone: "ok" };
}

export function openChaseStealth() {
  if (!globalThis.game?.user?.isGM) return refuse("Трекер Погони и Тревоги доступен только ГМу.");
  const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-chase") ?? new ChaseStealthApp();
  app.render({ force: true });
  return app;
}

export class ChaseStealthApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gmc-chase",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-gmc-app", "wh-gmc-chase"],
    window: { title: "Погоня и Скрытность / Тревога 40k", icon: "fa-solid fa-person-running", resizable: true },
    position: { width: 640, height: 540 },
    actions: {
      setTab: ChaseStealthApp.#onSetTab,
      shiftGap: ChaseStealthApp.#onShiftGap,
      addRunners: ChaseStealthApp.#onAddRunners,
      addPursuers: ChaseStealthApp.#onAddPursuers,
      rollChaseRound: ChaseStealthApp.#onRollChaseRound,
      rollComplication: ChaseStealthApp.#onRollComplication,
      resetChase: ChaseStealthApp.#onResetChase,
      shiftAlarm: ChaseStealthApp.#onShiftAlarm,
      rollStealthGroup: ChaseStealthApp.#onRollStealthGroup,
      resetStealth: ChaseStealthApp.#onResetStealth
    }
  };

  static PARTS = { main: { template: `${GMC_TPL}/chase-stealth.hbs` } };

  async _prepareContext() {
    await ensureGmcTemplates([`${GMC_TPL}/chase-stealth.hbs`]);
    const st = readState();
    const modeCfg = CHASE_MODES_40K[st.chase.mode] || CHASE_MODES_40K.hive;
    const trackCells = [];
    for (let i = 0; i <= st.chase.maxGap; i++) {
      trackCells.push({
        step: i,
        isPursuer: i === 0,
        isRunner: i === st.chase.gap,
        isPassed: i > 0 && i < st.chase.gap
      });
    }
    const waves = (setting("gmcEncounterPresets", { list: [] })?.list ?? []).map(w => ({
      id: w.id, name: w.name, selected: w.id === st.stealth.waveId
    }));
    return {
      isChase: st.tab !== "stealth",
      isStealth: st.tab === "stealth",
      chase: st.chase,
      stealth: st.stealth,
      gapMeters: st.chase.gap * modeCfg.stepM,
      trackCells,
      chaseModes: Object.entries(CHASE_MODES_40K).map(([key, v]) => ({ key, label: v.label, selected: key === st.chase.mode })),
      guardPresets: GUARD_PRESETS_40K.map(g => ({ ...g, signed: signedMod(g.mod), selected: g.mod === st.stealth.guardMod })),
      alarmStage: computeAlarmStage(st.stealth.alarm, st.stealth.maxAlarm),
      waves
    };
  }

  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    const el = this.element;
    if (!el) return;
    decorateApp(el);
    el.querySelector("select[name='chaseMode']")?.addEventListener("change", async (ev) => {
      const st = readState(); st.chase.mode = ev.currentTarget.value; await saveState(st); this.render();
    });
    el.querySelector("select[name='guardPreset']")?.addEventListener("change", async (ev) => {
      const st = readState(); st.stealth.guardMod = Number(ev.currentTarget.value) || 0; await saveState(st);
    });
    el.querySelector("select[name='alarmWave']")?.addEventListener("change", async (ev) => {
      const st = readState(); st.stealth.waveId = ev.currentTarget.value; await saveState(st);
    });
  }

  static async #onSetTab(_ev, target) {
    const st = readState(); st.tab = target.dataset.tab || "chase"; await saveState(st); this.render();
  }

  static async #onShiftGap(_ev, target) {
    const st = readState();
    st.chase.gap = Math.max(0, Math.min(st.chase.maxGap, st.chase.gap + (Number(target.dataset.delta) || 0)));
    await saveState(st);
    this.render();
  }

  static async #onAddRunners() {
    const st = readState();
    const ctrl = (globalThis.canvas?.tokens?.controlled ?? []).map(t => t.actor).filter(Boolean);
    const list = ctrl.length ? ctrl : getPartyActors();
    st.chase.runners = list.map(a => ({ uuid: a.uuid, name: a.name }));
    await saveState(st);
    this.render();
  }

  static async #onAddPursuers() {
    const st = readState();
    const ctrl = (globalThis.canvas?.tokens?.controlled ?? []).map(t => t.actor).filter(Boolean);
    if (!ctrl.length) return refuse("Выделите токены преследователей на сцене.");
    st.chase.pursuers = ctrl.map(a => ({ uuid: a.uuid, name: a.name }));
    await saveState(st);
    this.render();
  }

  static async #onRollChaseRound() {
    const st = readState();
    const modeCfg = CHASE_MODES_40K[st.chase.mode] || CHASE_MODES_40K.hive;
    const runners = st.chase.runners.map(x => globalThis.fromUuidSync?.(x.uuid)).filter(Boolean);
    const pursuers = st.chase.pursuers.map(x => globalThis.fromUuidSync?.(x.uuid)).filter(Boolean);
    if (!runners.length) return refuse("Добавьте хотя бы одного беглеца.");

    let runScore = 0; let purScore = 0;
    for (const a of runners) {
      const r = await rollSkillCheck(a, modeCfg.skill, { messageMode: "gm", labelOverride: `Погоня (Беглец)` });
      if (r) runScore += r.result.success ? r.result.deg : -r.result.deg;
    }
    for (const a of pursuers) {
      const r = await rollSkillCheck(a, modeCfg.skill, { messageMode: "gm", labelOverride: `Погоня (Преследователь)` });
      if (r) purScore += r.result.success ? r.result.deg : -r.result.deg;
    }
    const avgRun = runScore / runners.length;
    const avgPur = pursuers.length ? (purScore / pursuers.length) : 0;
    const delta = avgRun > avgPur + 0.5 ? 1 : (avgPur > avgRun + 0.5 ? -1 : 0);
    st.chase.round++;
    st.chase.gap = Math.max(0, Math.min(st.chase.maxGap, st.chase.gap + delta));
    await saveState(st);

    const verdict = st.chase.gap <= 0 ? "ДОГНАЛИ! Начинается схватка!"
      : (st.chase.gap >= st.chase.maxGap ? "ОТОРВАЛИСЬ! Погоня завершена." : `Дистанция: ${st.chase.gap}/${st.chase.maxGap} (${st.chase.gap * modeCfg.stepM} м)`);
    await postSimpleCard(null, `Погоня — Раунд ${st.chase.round}`, `<p><b>${esc(verdict)}</b> (${delta > 0 ? "+1 шаг отрыва" : delta < 0 ? "−1 шаг, догоняют" : "темп равный"}).</p>`, {
      subtitle: modeCfg.label, icon: "fa-solid fa-person-running"
    });
    this.render();
  }

  static async #onRollComplication() {
    const st = readState();
    const deck = COMPLICATIONS_40K[st.chase.mode] || COMPLICATIONS_40K.hive;
    const pick = deck[Math.floor(Math.random() * deck.length)];
    st.chase.lastComplication = pick;
    await saveState(st);
    await postSimpleCard(null, `Осложнение погони: ${pick.title}`, `<p>${esc(pick.text)}</p>`, {
      icon: "fa-solid fa-bolt"
    });
    this.render();
  }

  static async #onResetChase() {
    const st = readState();
    st.chase = defaultState().chase;
    await saveState(st);
    this.render();
  }

  static async #triggerAlarmEffects(st) {
    if (st.stealth.triggered) return;
    st.stealth.triggered = true;
    await saveState(st);
    import("./soundboard.mjs").then(m => m.broadcastSound?.({ key: "klaxon" })).catch(() => {});
    await postSimpleCard(null, "ТРЕВОГА СЕКТОРА!", `<p>Гарнизон поднял боевую тревогу (${st.stealth.alarm}/${st.stealth.maxAlarm})! Включается оцепление и поиск нарушителей.</p>`, {
      icon: "fa-solid fa-triangle-exclamation"
    });
    if (st.stealth.waveId) {
      import("./encounter-director.mjs").then(m => m.triggerEncounterWave?.(st.stealth.waveId)).catch(() => {});
    }
  }

  static async #onShiftAlarm(_ev, target) {
    const st = readState();
    st.stealth.alarm = Math.max(0, Math.min(st.stealth.maxAlarm, st.stealth.alarm + (Number(target.dataset.delta) || 0)));
    if (st.stealth.alarm < st.stealth.maxAlarm) st.stealth.triggered = false;
    await saveState(st);
    if (st.stealth.alarm >= st.stealth.maxAlarm) await ChaseStealthApp.#triggerAlarmEffects(st);
    this.render();
  }

  static async #onRollStealthGroup() {
    const st = readState();
    const party = getPartyActors();
    if (!party.length) return refuse("Нет героев для проверки Скрытности.");
    let fails = 0;
    const rows = [];
    for (const a of party) {
      const r = await rollSkillCheck(a, "stealth", { mod: st.stealth.guardMod, messageMode: "gm" });
      if (r) {
        if (!r.result.success) fails += r.result.critFail ? 2 : 1;
        rows.push(`<tr><td>${esc(a.name)}</td><td>${r.result.roll.total}/${r.threshold}</td><td class="${r.result.success ? "roll-success" : "roll-failure"}">${r.result.success ? `+${r.result.deg}` : `−${r.result.deg}`}</td></tr>`);
      }
    }
    if (fails > 0) st.stealth.alarm = Math.min(st.stealth.maxAlarm, st.stealth.alarm + Math.min(3, fails));
    await saveState(st);
    await postSimpleCard(null, `Скрытность отряда (Тревога ${st.stealth.alarm}/${st.stealth.maxAlarm})`, `<table class="gmc-mini-tbl"><tbody>${rows.join("")}</tbody></table>`, {
      subtitle: `Караул ${signedMod(st.stealth.guardMod)} · Провалов: ${fails}`, icon: "fa-solid fa-user-secret", messageMode: "gm"
    });
    if (st.stealth.alarm >= st.stealth.maxAlarm) await ChaseStealthApp.#triggerAlarmEffects(st);
    this.render();
  }

  static async #onResetStealth() {
    const st = readState();
    st.stealth = defaultState().stealth;
    await saveState(st);
    this.render();
  }
}
