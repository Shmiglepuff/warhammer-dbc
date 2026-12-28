// module/necrons/tab-render.mjs
// ════════════════════════════════════════════════════════════════════════
//  HTML-рендер выделенной вкладки «ГРОБНИЦА» (Некроны) и «НЕКРОКУЗНЯ» (Некрокузнец).
//  Единая реликвийная архитектура на уровне вкладок «ПСИ» и «ТЕХ» · «Liber Aeternum».
// ════════════════════════════════════════════════════════════════════════
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import {
  NECRON_DYNASTIES, NECRON_COMMAND_PROTOCOLS, NECRON_SHELL_GRADES,
  NECRON_FLOWING_MODES, NECRON_FLAYER_STAGES, NECRON_DESTROYER_STAGES,
  getDynasty, getShellGrade, isNecrosmith, isNecronActor, isNecronCommander,
  actorMachineRating, actorSuperArmour, computeMaxEternityPoints, computeMaxNodalCharges
} from "../constants/necrons/core.mjs";
import { NECRO_STAGES, NECRO_FRAME_TEXT, NECRO_CARAPACE_TEXT, NECRO_RULES } from "../constants/necrons/elites-necrosmith.mjs";
import { NECROSMITH_RITES } from "../constants/necrons/arcana.mjs";
import { necroStage, necrosmithCarrier, hackState, slaveLimit } from "./console.mjs";
import { necronFlags, currentCurseStage } from "./protocols.mjs";

const ch = (a, k, f = "bonus") => Number(a?.system?.characteristics?.[k]?.[f]) || 0;
const NICO = "systems/warhammer-dbc/assets/necron-icons";
const DYNASTY_CREST_IDS = new Set([
  "ithakas", "maynarkh", "mephrit", "nephrekh", "nihilakh", "novokh",
  "ogdobekh", "oruscar", "outsider", "sautekh", "szarekhan", "thokt"
]);
const STAGE_SHORT = ["Расхититель", "Секреты", "Энграмма", "Реконструкция", "Фазирование", "Вечность"];

function dynastyCrestUrl(dyn) {
  const id = String(dyn?.id || "").toLowerCase();
  if (DYNASTY_CREST_IDS.has(id)) return `systems/warhammer-dbc/assets/necrons/dynasties/${id}.webp`;
  return `${NICO}/ic-dynasty.webp`;
}

function renderNecrosmithHero(actor) {
  const stg = necroStage(actor);
  const carrier = necrosmithCarrier(actor);
  const st = hackState(actor);
  const maxSlaves = slaveLimit(actor);
  const ib = Math.max(1, ch(actor, "int", "bonus"));
  const isS5 = stg >= 5;
  const slotsMax = isS5 ? 6 : (stg >= 1 ? 4 : 0);
  const carrierShort = carrier === "astartes" ? "Панцирный Контур" : "Фрейм Гробниц";
  const carrierDial = carrier === "astartes" ? "Контур" : "Фрейм";
  const stagePips = NECRO_STAGES.map(s => {
    const cls = s.stage < stg ? "is-reserved" : s.stage === stg ? "is-avail" : "is-spent";
    return `<i class="crp-pip ${cls}" data-tooltip="Стадия ${s.stage}: ${esc(s.name)}"></i>`;
  }).join("");

  return `
    <div class="ncr-ticker" aria-hidden="true"><span>◈ TOMBSPLICE // NECRODERMIS-FORGE // STAGE-0${stg} // ${esc(carrierShort.toUpperCase())} // RANGE ${ib * 3}M // LIBER AETERNUM ◈ TOMBSPLICE // NECRODERMIS-FORGE // STAGE-0${stg} // RANGE ${ib * 3}M</span></div>
    <header class="ncr-hero is-smith-hero">
      <div class="crp-dial-col">
        <div class="crp-dial" data-tooltip="Некрокузнец · Расхититель Гробниц (${esc(carrierShort)})">
          <img src="${NICO}/ic-canoptek.webp" alt="" decoding="async" onerror="this.src='systems/warhammer-dbc/assets/elite-icons/elite-necron.webp'"/>
        </div>
        <span class="ncr-dial-tag" data-tooltip="${esc(carrierShort)}">${esc(carrierDial)}</span>
      </div>

      <div class="crp-gauge crp-g-nodal">
        <div class="crp-g-head">
          <span>${gi("circuitry")} СТАДИЯ ПУТИ</span>
          <div class="ncr-stage-ctrls">
            <button type="button" class="ncr-mini-btn" data-ncr="stage-dn" ${stg <= 0 ? "disabled" : ""} data-tooltip="Откатить Стадию"><i class="fa-solid fa-minus"></i></button>
            <button type="button" class="ncr-mini-btn" data-ncr="stage-up" ${stg >= 5 ? "disabled" : ""} data-tooltip="Пройти следующую Стадию (+1d5 Безумия, автовыдача черт Liber Aeternum)"><i class="fa-solid fa-plus"></i></button>
          </div>
        </div>
        <div class="crp-g-read">
          <strong class="crp-slot-num">${stg}</strong>
          <span class="crp-slash">/</span>
          <strong class="crp-slot-max">5</strong>
          <small class="crp-read-meta">${esc(STAGE_SHORT[stg] || "")}</small>
        </div>
        <div class="crp-pips">${stagePips}</div>
      </div>

      <div class="crp-gauge crp-g-proc">
        <div class="crp-g-head">
          <span>${gi("metal-bar")} ЖИВОЙ МЕТАЛЛ И СЕТЬ</span>
          <div class="ncr-stage-ctrls">
            <button type="button" class="ncr-mini-btn" data-ncr="lm-delta" data-d="-1" ${stg < 1 ? "disabled" : ""} data-tooltip="Списать 1 ЖМ"><i class="fa-solid fa-minus"></i></button>
            <button type="button" class="ncr-mini-btn" data-ncr="lm-delta" data-d="1" ${stg < 1 ? "disabled" : ""} data-tooltip="Добавить 1 ЖМ"><i class="fa-solid fa-plus"></i></button>
          </div>
        </div>
        <div class="crp-dual-read">
          <div class="crp-mini-stat" data-tooltip="Запас Живого Металла (открывается на Стадии 1)">
            <small>ЖИВОЙ МЕТАЛЛ</small>
            <b>${st.livingMetal} <span>ЖМ</span></b>
          </div>
          <div class="crp-mini-stat is-cyan" data-tooltip="Порабощённые конструкты некронов">
            <small>КОНСТРУКТЫ</small>
            <b>${st.slaves.length} <span>/ ${maxSlaves}</span></b>
          </div>
        </div>
        <div class="ncr-hero-subpills">
          <span>R1: <b>2</b></span><span>R2: <b>4</b></span><span>R3: <b>8</b></span><span>R4: <b>14</b></span>
        </div>
      </div>

      <div class="crp-kpi" data-tooltip="Дальность Взломанного Протокола (I.b × 3 м) · Слоты Гл. VI: ${slotsMax}">
        <small>ВЗЛОМ · СЛОТЫ ${slotsMax}</small>
        <b>${ib * 3}<small>м</small></b>
        <em>AP 14 · Unn 4</em>
        <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="open-codex" data-sec="necrosmith">${gi("book-cover")}Кодекс</button>
      </div>
    </header>`;
}

function renderTombHero(actor) {
  const f = necronFlags(actor);
  const dyn = getDynasty(f.dynasty);
  const sh = getShellGrade(f.shellId);
  const mach = actorMachineRating(actor);
  const superAp = actorSuperArmour(actor);
  const maxEp = computeMaxEternityPoints(actor);
  const curEp = Number(actor.system?.fate?.value) || 0;
  const haywire = Number(actor.flags?.["warhammer-dbc"]?.necron?.haywire) || 0;
  const heroCrest = dyn ? dynastyCrestUrl(dyn) : "systems/warhammer-dbc/assets/elite-icons/elite-necron.webp";

  const epPips = Array.from({ length: Math.max(1, maxEp) }, (_, i) =>
    `<i class="crp-pip ${i < curEp ? "is-reserved" : "is-spent"}" data-tooltip="Очко Вечности"></i>`
  ).join("");

  return `
    <div class="ncr-ticker" aria-hidden="true"><span>◈ LIBER AETERNUM // ${esc((dyn?.name || "БЕЗ ДИНАСТИИ").toUpperCase())} // MACHINE ${mach} // LIVING-METAL ${esc(sh.livingMetal)} // ETERNITY ${curEp}/${maxEp} ◈ LIBER AETERNUM // NECRODERMIS-CORE // MACHINE ${mach}</span></div>
    <header class="ncr-hero is-tomb-hero" style="--ncr-dyn:${esc(dyn?.accent || "#2ce67a")}">
      <div class="crp-dial-col">
        <div class="crp-dial is-dynasty" data-tooltip="${esc(dyn ? `${dyn.name} · ${dyn.codeName || ""}` : "Выберите Династию ниже")}">
          <img src="${heroCrest}" alt="" decoding="async" onerror="this.src='systems/warhammer-dbc/assets/elite-icons/elite-necron.webp'"/>
        </div>
        <span class="ncr-dial-tag">${esc(dyn ? dyn.name.replace(/^Династия\s+/i, "") : "Некрон")}</span>
      </div>

      <div class="crp-gauge crp-g-nodal">
        <div class="crp-g-head">
          <span>${gi("crowned-skull")} ОБОЛОЧКА И РЕГЕН</span>
          <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="living-metal" data-tooltip="Бросить регенерацию Живого Металла (${esc(sh.livingMetal)})">↻ ${esc(sh.livingMetal)}</button>
        </div>
        <div class="crp-dual-read">
          <div class="crp-mini-stat" data-tooltip="Броня Machine (и Сверхброня, если есть)">
            <small>MACHINE / AP</small>
            <b>${mach}${superAp ? ` <span>СБ ${superAp}</span>` : ""}</b>
          </div>
          <div class="crp-mini-stat is-cyan" data-tooltip="Слоты модулей Гл. VI">
            <small>СЛОТЫ ГЛ. VI</small>
            <b>${sh.slots}${sh.quantumHull ? ` <span>КЩ</span>` : ""}</b>
          </div>
        </div>
        <div class="ncr-hero-subpills">
          <span class="${f.antiRegenLocked ? "is-bad" : ""}">${f.antiRegenLocked ? "АНТИРЕГЕН БЛОК" : "Реген активен"}</span>
          <span class="${haywire ? "is-bad" : ""}">ЭМИ: <b>${haywire}</b></span>
        </div>
      </div>

      <div class="crp-gauge crp-g-proc">
        <div class="crp-g-head">
          <span>${gi("atom")} ОЧКИ ВЕЧНОСТИ</span>
          <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="eternity-spend" data-tooltip="Потратить Очки Вечности (11 действий по порогам Inf)">Потратить</button>
        </div>
        <div class="crp-g-read">
          <strong class="crp-slot-num is-gold">${curEp}</strong>
          <span class="crp-slash">/</span>
          <strong class="crp-slot-max">${maxEp}</strong>
          <small class="crp-read-meta">не сжигаются · Inf.b</small>
        </div>
        <div class="crp-pips">${epPips}</div>
      </div>

      <div class="crp-kpi" data-tooltip="${esc(actor.system?.archetype || "Некрон")} · ${esc(sh.name)}">
        <small>ГРОБНИЦА</small>
        <b class="ncr-kpi-sm">${esc(sh.livingMetal)}</b>
        <em>${esc(actor.system?.archetype || "Некрон")}</em>
        <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="open-codex" data-sec="overview">${gi("book-cover")}Кодекс</button>
      </div>
    </header>`;
}

function renderNecrosmithCards(actor) {
  const stg = necroStage(actor);
  const carrier = necrosmithCarrier(actor);
  const st = hackState(actor);
  const maxSlaves = slaveLimit(actor);
  const ib = Math.max(1, ch(actor, "int", "bonus"));
  const curStage = NECRO_STAGES[stg] || NECRO_STAGES[0];
  const nextStage = NECRO_STAGES[stg + 1] || null;
  const isS5 = stg >= 5;
  const resTag = isS5 ? "◈" : "⚙";
  const carrierTitle = carrier === "astartes" ? "Панцирный Контур (Астартес · не Фрейм)" : "Фрейм Расхитителя Гробниц (Человек)";
  const carrierText = carrier === "astartes" ? NECRO_CARAPACE_TEXT : NECRO_FRAME_TEXT;
  const slotsMax = isS5 ? 6 : (stg >= 1 ? 4 : 0);
  const clawsStr = stg >= 5 ? "2d10+10 E · Pen 10 · PF" : stg >= 3 ? "2d10+6 E · Pen 7 · PF" : stg >= 1 ? "1d10+5 E · Pen 5 · RS" : "Не пробуждены";
  const progressPct = Math.round((stg / 5) * 100);

  const rail = NECRO_STAGES.map(s => {
    const cls = s.stage < stg ? "done" : s.stage === stg ? "cur" : "locked";
    const shortName = STAGE_SHORT[s.stage] || s.name.split(" ").pop();
    return `<div class="ncr-step ${cls}" data-tooltip="Стадия ${s.stage}: ${esc(s.name)} (${s.xp} XP) — ${esc(s.gain)}">
      <span class="ncr-step-num">${s.stage}</span>
      <b class="ncr-step-lbl">${esc(shortName)}</b>
      <small class="ncr-step-xp">${s.xp ? `${s.xp} XP` : "Старт"}</small>
    </div>`;
  }).join("");

  const hackingChips = st.hacking.map((h, i) => `
    <span class="ncr-chip is-hacking" data-tooltip="Захвачен Взломанным Протоколом">
      ${gi("padlock")}<span>${esc(h.name)}</span><em class="ncr-chip-state">Взлом</em>
      <button type="button" class="ncr-chip-act" data-ncr="hack-done" data-i="${i}" data-tooltip="Завершить взлом → Порабощённый"><i class="fa-solid fa-check"></i></button>
      <button type="button" class="ncr-chip-act" data-ncr="hack-drop" data-i="${i}" data-tooltip="Прервать связь"><i class="fa-solid fa-xmark"></i></button>
    </span>`).join("");

  const slaveChips = st.slaves.map((s, i) => `
    <span class="ncr-chip ${s.tapped ? "is-tapped" : ""}">
      ${gi(s.tapped ? "lightning-helix" : "crossed-chains")}<span>${esc(s.name)}</span>${s.tapped ? `<em class="ncr-chip-state is-pwr">⚡ Питание</em>` : ""}
      <button type="button" class="ncr-chip-act" data-ncr="slave-tap" data-i="${i}" data-tooltip="${s.tapped ? "Отключить питание" : "Питание от конструкта (Технопользование −20)"}"><i class="fa-solid fa-bolt"></i></button>
      <button type="button" class="ncr-chip-act" data-ncr="slave-del" data-i="${i}" data-tooltip="Освободить / уничтожен"><i class="fa-solid fa-xmark"></i></button>
    </span>`).join("");

  const hijackBtns = [
    `<button type="button" class="ncr-act-tile is-primary" data-ncr="necro-protocol" data-tooltip="Двурежимный Взломанный Протокол (Боевой Троян 3 режима / Порабощение в ${ib * 3} м)">
      <span class="ncr-tile-ico">${gi("circuitry")}</span>
      <span class="ncr-tile-tx"><b>Взломанный Протокол</b><small>Троян / Порабощение · ${ib * 3} м</small></span>
    </button>`
  ];
  if (stg >= 2) {
    hijackBtns.push(`<button type="button" class="ncr-act-tile ${st.masked ? "is-active" : ""}" data-ncr="necro-mask" data-tooltip="Маскировка Сигнала (Процесс 1, 1${resTag}): снимает Сломанный Резонанс и гасит +1 тик Гробницы">
      <span class="ncr-tile-ico">${gi("hooded-figure")}</span>
      <span class="ncr-tile-tx"><b>${st.masked ? "Маскировка активна" : "Маскировка Сигнала"}</b><small>Процесс 1 · 1${resTag}</small></span>
    </button>`);
    hijackBtns.push(`<button type="button" class="ncr-act-tile" data-ncr="necro-overclock" ${st.slaves.length ? "" : "disabled"} data-tooltip="Форсаж (1/бой, Своб., 1 ОБ/ОС): +20 WS/BS/S/A → 2d10 и Оглушение 1d5">
      <span class="ncr-tile-ico">${gi("lightning-storm")}</span>
      <span class="ncr-tile-tx"><b>Форсаж (+20)</b><small>1/бой · нужен конструкт</small></span>
    </button>`);
  }
  if (isS5) {
    hijackBtns.push(`<button type="button" class="ncr-act-tile is-gold" data-ncr="necro-sovereign" data-tooltip="Узурпация Командования (Полное, 2◈): Технопользование −20 против I+CR×3 / Командование +10">
      <span class="ncr-tile-ico">${gi("crown")}</span>
      <span class="ncr-tile-tx"><b>Узурпация</b><small>Полное · 2◈</small></span>
    </button>`);
  }

  const phaseBtns = [];
  if (stg >= 3) {
    phaseBtns.push(`<button type="button" class="ncr-act-tile" data-ncr="necro-recon" data-tooltip="Импульс Реконструкции (Полное, 1${resTag}): Технопользование +0 → +1d5+${ib} Ран или снять 1 Крит">
      <span class="ncr-tile-ico">${gi("heart-plus")}</span>
      <span class="ncr-tile-tx"><b>Реконструкция</b><small>+1d5+${ib} Ран · 1${resTag}</small></span>
    </button>`);
  }
  if (stg >= 4) {
    const half = Math.ceil(ib / 2);
    phaseBtns.push(`<button type="button" class="ncr-act-tile" data-ncr="necro-pstep" data-tooltip="Фазовый Шаг (Полудействие, 1${resTag}): перенос на ${ib} м сквозь стены до 2 м">
      <span class="ncr-tile-ico">${gi("portal")}</span>
      <span class="ncr-tile-tx"><b>Фазовый Шаг</b><small>Перенос ${ib} м · 1${resTag}</small></span>
    </button>`);
    phaseBtns.push(`<button type="button" class="ncr-act-tile" data-ncr="necro-preflex" data-tooltip="Фазовый Рефлекс (Реакция, 2${resTag}): TU−20 → пропуск удара и сдвиг ${half} м">
      <span class="ncr-tile-ico">${gi("shield-reflect")}</span>
      <span class="ncr-tile-tx"><b>Фаз. Рефлекс</b><small>Реакция · сдвиг ${half} м · 2${resTag}</small></span>
    </button>`);
    phaseBtns.push(`<button type="button" class="ncr-act-tile" data-ncr="necro-plock" data-tooltip="Фазовая Блокировка (Полное, 2${resTag}): TU−20 vs W/I → блок фазы на ${half} р.">
      <span class="ncr-tile-ico">${gi("padlock")}</span>
      <span class="ncr-tile-tx"><b>Фаз. Блокировка</b><small>Блок фазы ${half} р. · 2${resTag}</small></span>
    </button>`);
    phaseBtns.push(`<button type="button" class="ncr-act-tile" data-ncr="pretense-cast" data-tooltip="Притворство (Стадия 4+): эмуляция Телекинеза/Техномантии без Варпа">
      <span class="ncr-tile-ico">${gi("magic-shield")}</span>
      <span class="ncr-tile-tx"><b>Притворство</b><small>Эмуляция без Варпа</small></span>
    </button>`);
  }

  let s5ReactorBar = "";
  if (isS5) {
    const maxN = computeMaxNodalCharges(actor, 3);
    const availN = Math.max(0, maxN - st.nodalSpent);
    const nPct = maxN > 0 ? Math.round((availN / maxN) * 100) : 0;
    s5ReactorBar = `<div class="ncr-reactor-box">
      <div class="ncr-reactor-top">
        <span class="ncr-lm-val">${gi("lightning-helix")} Нодальный Реактор <small>CR 3 · +9 TU · 3 Процесса</small></span>
        <div class="ncr-lm-acts">
          <b class="ncr-reactor-num">${availN} / ${maxN}◈</b>
          <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="s5-nodal-regen" data-tooltip="Восстановить +6◈ (10 мин)">↻ +6◈</button>
        </div>
      </div>
      <div class="ncr-meter is-gauss"><i style="width:${nPct}%"></i></div>
    </div>`;
  }

  let ritesCard = "";
  if (stg >= 4) {
    const ritesHtml = NECROSMITH_RITES.map(r => {
      const locked = stg === 4 && r.cr > 2;
      return `<article class="ncr-well-card ncr-arc-card ${locked ? "is-locked" : ""}">
        <div class="ncr-arc-top">
          <div class="ncr-arc-title">
            <b>${esc(r.name)}</b>
            <span class="crp-badge">CR ${r.cr}</span>
            <span class="crp-badge is-proc">${esc(isS5 ? r.costS5 : r.costS4)}</span>
          </div>
          <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="rite-cast" data-id="${r.id}" ${locked ? "disabled" : ""}>${locked ? "Ст. 5" : "Применить"}</button>
        </div>
        <div class="ncr-arc-meta">${esc(r.action)} · ${esc(r.range)} · ${esc(isS5 ? r.testS5 : r.testS4)}</div>
        <p class="ncr-arc-desc">${esc(r.desc)}</p>
      </article>`;
    }).join("");
    ritesCard = `<article class="ncr-panel ncr-card-wide">
      <header class="ncr-sec-bar">
        <h3>${gi("lightning-helix")} Похищенные Таинства <span class="ncr-head-cnt">${NECROSMITH_RITES.length}</span></h3>
        <span class="ncr-meta">${isS5 ? "CR 3 Реактор" : "CR 2 Гибрид ⚙/⚡"} · Гл. IV: CR 1–${isS5 ? "3" : "2"} (×2 XP)</span>
      </header>
      ${s5ReactorBar}
      <div class="ncr-arc-grid">${ritesHtml}</div>
    </article>`;
  }

  return `
    <article class="ncr-panel ncr-card-wide ncr-card-stages">
      <header class="ncr-sec-bar">
        <h3>${gi("circuitry")} Пять Стадий Расхитителя Гробниц</h3>
        <span class="ncr-head-cnt">Стадия ${stg}/5</span>
      </header>
      <div class="ncr-rail-wrap">
        <div class="ncr-rail-track"><i style="width:${progressPct}%"></i></div>
        <div class="ncr-rail">${rail}</div>
      </div>
      <div class="ncr-stat-strip is-4">
        <div class="ncr-stat-box"><small>Слоты Гл. VI</small><b>${slotsMax}</b></div>
        <div class="ncr-stat-box"><small>Когти Некродермиса</small><b>${esc(clawsStr)}</b></div>
        <div class="ncr-stat-box"><small>Лимит Брони / Сверх.</small><b>AP 14 · Unn 4</b></div>
        <div class="ncr-stat-box"><small>Дальность взлома</small><b>${ib * 3} м</b></div>
      </div>
      <div class="ncr-stage-callout">
        <div class="ncr-well-card ncr-stage-now">
          <span class="ncr-stage-kicker">ТЕКУЩАЯ СТАДИЯ ${stg}</span>
          <b>${esc(curStage.name)}</b>
          <p>${esc(curStage.gain)}</p>
        </div>
        ${nextStage
          ? `<div class="ncr-well-card ncr-stage-next"><span class="ncr-stage-kicker">СЛЕДУЮЩАЯ · ${nextStage.xp} XP</span><b>${esc(nextStage.name)}</b><p>${esc(nextStage.req)}</p></div>`
          : `<div class="ncr-well-card ncr-stage-next is-max"><span class="ncr-stage-kicker">ВЕРШИНА ПУТИ</span><b>Идеал Вечности</b><p>Полный Механический Статус Некрона и Нодальный Реактор CR 3.</p></div>`}
      </div>
      <details class="ncr-frame-box"><summary>${esc(carrierTitle)} — правила и ограничения</summary><p>${esc(carrierText)}</p><p><b>Капы и правила:</b> ${esc(NECRO_RULES.caps)} ${esc(NECRO_RULES.cyber)}</p></details>
    </article>

    <article class="ncr-panel ncr-card-console">
      <header class="ncr-sec-bar">
        <h3>${gi("crossed-chains")} Консоль Порабощения</h3>
        <span class="ncr-head-cnt">${st.slaves.length}/${maxSlaves}</span>
      </header>
      <div class="ncr-well-card ncr-roster-box">
        ${hackingChips ? `<div class="ncr-chips">${hackingChips}</div>` : ""}
        ${slaveChips ? `<div class="ncr-chips">${slaveChips}</div>` : (!hackingChips ? `<p class="ncr-hint">Отметьте конструкт некронов целью (T, дистанция ${ib * 3} м) и запустите «Взломанный Протокол».</p>` : "")}
      </div>
      <div class="ncr-sublbl">Взлом и контроль конструктов</div>
      <div class="ncr-tile-grid">${hijackBtns.join("")}</div>
      ${phaseBtns.length ? `<div class="ncr-sublbl">Фазовые манёвры и реконструкция</div><div class="ncr-tile-grid">${phaseBtns.join("")}</div>` : ""}
    </article>

    <article class="ncr-panel ncr-card-forge">
      <header class="ncr-sec-bar">
        <h3>${gi("metal-bar")} Горнило Живого Металла</h3>
        <span class="ncr-meta">${stg >= 1 ? "Ковка Некродермиса" : "Стадия 1+"}</span>
      </header>
      <div class="ncr-lm-hero">
        <div class="ncr-lm-readout">
          <img class="ncr-lm-icon" src="${NICO}/ic-reanimation.webp" alt="" decoding="async"/>
          <div>
            <small>ЗАПАС ЖИВОГО МЕТАЛЛА (ЖМ)</small>
            <b class="ncr-lm-big">${st.livingMetal}</b>
          </div>
        </div>
        <div class="ncr-lm-acts">
          <button type="button" class="ncr-mini-btn" data-ncr="lm-delta" data-d="-1" ${stg < 1 ? "disabled" : ""} data-tooltip="Списать 1 ЖМ"><i class="fa-solid fa-minus"></i></button>
          <button type="button" class="ncr-mini-btn" data-ncr="lm-delta" data-d="1" ${stg < 1 ? "disabled" : ""} data-tooltip="Добавить 1 ЖМ"><i class="fa-solid fa-plus"></i></button>
        </div>
      </div>
      <div class="ncr-cost-pills">
        <span><b>R1</b> 2 ЖМ</span>
        <span><b>R2</b> 4 ЖМ</span>
        <span><b>R3</b> 8 ЖМ</span>
        <span><b>R4</b> 14 ЖМ</span>
      </div>
      ${stg >= 1 ? `<div class="ncr-tile-grid">
        <button type="button" class="ncr-act-tile is-primary" data-ncr="lm-field" data-tooltip="Полевой Съём ЖМ (Полудействие над павшим конструктом, 1/труп): +1d5 Ран и ${isS5 ? "+2◈" : "+1⚙"}">
          <span class="ncr-tile-ico">${gi("lightning-helix")}</span>
          <span class="ncr-tile-tx"><b>Полевой Съём ЖМ</b><small>+1d5 Ран и ${isS5 ? "+2◈" : "+1⚙"} · Полуд.</small></span>
        </button>
        <button type="button" class="ncr-act-tile" data-ncr="lm-salvage" data-tooltip="Ковка Некродермиса (10 мин): разборка некронских обломков на единицы Живого Металла">
          <span class="ncr-tile-ico">${gi("spanner")}</span>
          <span class="ncr-tile-tx"><b>Разборка обломков</b><small>10 мин · добыча ЖМ</small></span>
        </button>
      </div>` : `<p class="ncr-hint">Пройдите Стадию 1 («Касание Некродермиса»), чтобы открыть добычу и ковку Живого Металла.</p>`}
      ${s5ReactorBar && stg < 4 ? s5ReactorBar : ""}
    </article>
    ${ritesCard}`;
}

function renderTombCoreCards(actor) {
  const f = necronFlags(actor);
  const dyn = getDynasty(f.dynasty);
  const sh = getShellGrade(f.shellId);
  const maxEp = computeMaxEternityPoints(actor);
  const curEp = Number(actor.system?.fate?.value) || 0;
  const haywire = Number(actor.flags?.["warhammer-dbc"]?.necron?.haywire) || 0;

  const groupOpts = (grp, label) => {
    const items = NECRON_DYNASTIES.filter(d => d.group === grp)
      .map(d => `<option value="${d.id}" ${f.dynasty === d.id ? "selected" : ""}>${esc(d.name)}</option>`).join("");
    return items ? `<optgroup label="${label}">${items}</optgroup>` : "";
  };
  const shellOpts = NECRON_SHELL_GRADES.map(g =>
    `<option value="${g.id}" ${sh.id === g.id ? "selected" : ""}>${g.grade}. ${esc(g.name)} (Machine ${g.machine}${g.superArmour ? `, СБ ${g.superArmour}` : ""})</option>`
  ).join("");
  const flowOpts = NECRON_FLOWING_MODES.map(m =>
    `<option value="${m.id}" ${f.flowingMode === m.id ? "selected" : ""}>${esc(m.name)}</option>`
  ).join("");

  const flStage = currentCurseStage(NECRON_FLAYER_STAGES, f.flayer);
  const dsStage = currentCurseStage(NECRON_DESTROYER_STAGES, f.destroyer);

  return `
    <article class="ncr-panel">
      <header class="ncr-sec-bar">
        <h3>${gi("crowned-skull")} Династия, Оболочка и Реанимация</h3>
      </header>
      <div class="ncr-select-grid is-3">
        <label class="ncr-fld"><span>Династия / Путь</span>
          <select class="ncr-select ncr-dynasty-select">
            <option value="">— Выберите (15) —</option>
            ${groupOpts("great", "6 Великих Династий")}
            ${groupOpts("special", "5 Особых Династий")}
            ${groupOpts("nondynastic", "4 Пути Вне Династий")}
          </select>
        </label>
        <label class="ncr-fld"><span>Оболочка некродермиса</span><select class="ncr-select ncr-shell-select">${shellOpts}</select></label>
        <label class="ncr-fld"><span>Текучесть формы</span><select class="ncr-select ncr-flowing-select">${flowOpts}</select></label>
      </div>
      ${dyn ? `<div class="ncr-well-card ncr-dyn-info is-with-crest" style="--ncr-dyn:${esc(dyn.accent || "#2ce67a")}">
        <img class="ncr-dyn-crest" src="${dynastyCrestUrl(dyn)}" alt="" decoding="async"/>
        <div>
          <div class="ncr-dyn-title">${esc(dyn.name)} · <small>${esc(dyn.codeName || "")}</small></div>
          <p>${esc(dyn.code || "")}</p>
        </div>
      </div>` : `<p class="ncr-hint">Выберите одну из 15 Династий / Путей Liber Aeternum для Кодекса Династии и любимого Командного Протокола.</p>`}
      <div class="ncr-sublbl">Протоколы Живого Металла и выживания</div>
      <div class="ncr-tile-grid is-compact">
        <button type="button" class="ncr-act-tile is-primary" data-ncr="living-metal" data-tooltip="Начало хода: Живой Металл (${esc(sh.livingMetal)}, кап +4)">
          <span class="ncr-tile-ico">${gi("heart-plus")}</span>
          <span class="ncr-tile-tx"><b>Живой Металл</b><small>${esc(sh.livingMetal)} / ход</small></span>
        </button>
        <button type="button" class="ncr-act-tile ${f.antiRegenLocked ? "is-danger is-active" : ""}" data-ncr="anti-regen-toggle" data-tooltip="Отметить блокировку Живого Металла (Melta / Corrosive / Distortion / Крит 5+ / Haywire 5+)">
          <span class="ncr-tile-ico">${gi("broken-shield")}</span>
          <span class="ncr-tile-tx"><b>Антиреген</b><small>${f.antiRegenLocked ? "БЛОК регена" : "Не активен"}</small></span>
        </button>
        <button type="button" class="ncr-act-tile" data-ncr="reanimate" data-tooltip="Протоколы Реанимации (T +10, штраф −10 за повтор)">
          <span class="ncr-tile-ico">${gi("lightning-helix")}</span>
          <span class="ncr-tile-tx"><b>Реанимация</b><small>${f.reanimFails ? `Штраф −${f.reanimFails * 10}` : "T +10"}</small></span>
        </button>
        <button type="button" class="ncr-act-tile ${haywire ? "is-danger" : ""}" data-ncr="haywire" data-tooltip="Отметить или сбросить уровень поля Haywire / ЭМИ">
          <span class="ncr-tile-ico">${gi("lightning-storm")}</span>
          <span class="ncr-tile-tx"><b>ЭМИ / Haywire</b><small>${haywire ? `Уровень ${haywire}` : "Чисто (0)"}</small></span>
        </button>
        <button type="button" class="ncr-act-tile" data-ncr="phase-evac" data-tooltip="Аварийное фазирование и спасение через потерю Inf">
          <span class="ncr-tile-ico">${gi("portal")}</span>
          <span class="ncr-tile-tx"><b>Фазирование</b><small>Аварийный выход</small></span>
        </button>
        <button type="button" class="ncr-act-tile is-gold" data-ncr="eternity-spend" data-tooltip="Потратить Очки Вечности (11 действий по порогам Inf)">
          <span class="ncr-tile-ico">${gi("atom")}</span>
          <span class="ncr-tile-tx"><b>Очки Вечности</b><small>Доступно: ${curEp} / ${maxEp}</small></span>
        </button>
        ${f.evacuated ? `<button type="button" class="ncr-act-tile is-primary" data-ncr="rebuild"><span class="ncr-tile-ico">${gi("cog")}</span><span class="ncr-tile-tx"><b>Завершить сборку</b><small>Выход из стазиса</small></span></button>` : ""}
        ${actor.flags?.["warhammer-dbc"]?.necronScars ? `<button type="button" class="ncr-act-tile" data-ncr="repair"><span class="ncr-tile-ico">${gi("spanner")}</span><span class="ncr-tile-tx"><b>Ремонт AP</b><small>Восстановить броню</small></span></button>` : ""}
      </div>
    </article>

    <article class="ncr-panel">
      <header class="ncr-sec-bar">
        <h3>${gi("skull-crossed-bones")} Четыре Проклятия Биопереноса</h3>
        <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="dysphorakh" data-tooltip="Тест Дисфорака (I +0; при провале игрок выбирает реакцию)">${gi("third-eye")}Дисфорак (I +0)</button>
      </header>
      <div class="ncr-dysph-note">
        <span><b>Дисфорак:</b> фантомная память о плоти и дыхании. При триггере — тест <b>I +0</b>; провал даёт выбор реакции без потери воли.</span>
      </div>
      <div class="ncr-well-card ncr-curse-row">
        <div class="ncr-curse-top">
          <span><b>Вирус Свежевателя</b> <em class="ncr-curse-stage">${esc(flStage?.name || "Чист")}</em></span>
          <div class="ncr-lm-acts">
            <b class="ncr-curse-num">${f.flayer}/100</b>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="flayer" data-d="-5">−5</button>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="flayer" data-d="5">+5</button>
          </div>
        </div>
        <div class="ncr-curse-bar"><i style="width:${f.flayer}%"></i><span class="ncr-ctick" style="left:25%"></span><span class="ncr-ctick" style="left:50%"></span><span class="ncr-ctick" style="left:75%"></span></div>
        ${flStage?.effect ? `<small class="ncr-curse-fx">${esc(flStage.effect)}</small>` : ""}
      </div>
      <div class="ncr-well-card ncr-curse-row">
        <div class="ncr-curse-top">
          <span><b>Помрачение Уничтожителя</b> <em class="ncr-curse-stage">${esc(dsStage?.name || "Чист")}</em></span>
          <div class="ncr-lm-acts">
            <b class="ncr-curse-num">${f.destroyer}/100</b>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="destroyer" data-d="-5">−5</button>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="destroyer" data-d="5">+5</button>
          </div>
        </div>
        <div class="ncr-curse-bar is-dest"><i style="width:${f.destroyer}%"></i><span class="ncr-ctick" style="left:25%"></span><span class="ncr-ctick" style="left:50%"></span><span class="ncr-ctick" style="left:75%"></span></div>
        ${dsStage?.effect ? `<small class="ncr-curse-fx">${esc(dsStage.effect)}</small>` : ""}
      </div>
      <div class="ncr-well-card ncr-curse-row">
        <div class="ncr-curse-top">
          <span><b>Деградация Энграмм</b> <em class="ncr-curse-stage">Причуд: ${f.quirks.length}</em></span>
          <div class="ncr-lm-acts">
            <b class="ncr-curse-num">${f.degradation}</b>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="degradation" data-d="-1"><i class="fa-solid fa-minus"></i></button>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="degradation" data-d="1"><i class="fa-solid fa-plus"></i></button>
            <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="quirk-roll"><i class="fa-solid fa-dice-d20"></i> Причуда</button>
          </div>
        </div>
        ${f.quirks.length
          ? `<ul class="ncr-quirk-list">${f.quirks.map(q => `<li>${esc(q)}</li>`).join("")}</ul>`
          : `<small class="ncr-curse-fx">Энграммы стабильны. Накопленные дефекты памяти и ритуальные причуды отображаются здесь.</small>`}
      </div>
    </article>`;
}

function renderCommandProtocolsCard(actor) {
  const f = necronFlags(actor);
  const dyn = getDynasty(f.dynasty);
  const active = f.activeProtocol;
  const rows = NECRON_COMMAND_PROTOCOLS.filter(p => !f.protocols.length || f.protocols.includes(p.id)).map(p => {
    const isFav = dyn?.favoriteProtocol === p.id;
    const isAct = active?.id === p.id;
    return `<article class="ncr-well-card ncr-proto-row ${isFav ? "is-fav" : ""} ${isAct ? "is-act" : ""}">
      <div class="ncr-proto-main">
        <b>${esc(p.name)}${isFav ? ` <span class="ncr-tag-dyn">Дир. II авто</span>` : ""}${isAct ? ` <span class="ncr-tag-act">АКТИВЕН</span>` : ""}</b>
        <small><b>I:</b> ${esc(p.dir1)}<br/><b>II:</b> ${esc(p.dir2)}</small>
      </div>
      <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="proto-cast" data-id="${p.id}">Активировать</button>
    </article>`;
  }).join("");

  return `
    <article class="ncr-panel ncr-card-protocols">
      <header class="ncr-sec-bar">
        <h3>${gi("crown")} Командные Протоколы</h3>
        <div class="ncr-proto-head-acts">
          ${active
            ? `<span class="ncr-meta is-on">Активен: ${esc(active.name)} (${active.dir === "dir2" ? "Дир. II" : "Дир. I"})</span> <button type="button" class="ncr-mini-btn" data-ncr="proto-clear" data-tooltip="Завершить Протокол"><i class="fa-solid fa-xmark"></i></button>`
            : `<span class="ncr-meta">Командование +0 · Дир. II: 2+ СУ / ОВ / династия</span>`}
          <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="protocols-list" data-tooltip="Выбрать доступные персонажу Командные Протоколы"><i class="fa-solid fa-sliders"></i><span>Изменить список</span></button>
        </div>
      </header>
      <div class="ncr-proto-list">${rows}</div>
    </article>`;
}

/** Полный HTML вкладки «ГРОБНИЦА» / «НЕКРОКУЗНЯ» (строго Liber Aeternum). */
export function renderNecronTabHTML(actor) {
  const smith = isNecrosmith(actor);
  const necron = isNecronActor(actor);
  const commander = isNecronCommander(actor);
  const heroHtml = smith && !necron ? renderNecrosmithHero(actor) : renderTombHero(actor);

  return `
    <div class="ncr-wrap ${smith && !necron ? "is-necrosmith" : "is-tomb"}">
      ${heroHtml}
      <div class="ncr-grid">
        ${smith ? renderNecrosmithCards(actor) : ""}
        ${necron ? renderTombCoreCards(actor) : ""}
        ${(necron && commander) || (necron && !smith) ? renderCommandProtocolsCard(actor) : ""}
      </div>
    </div>`;
}
