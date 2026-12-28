// module/necrons/tab-render.mjs
// ════════════════════════════════════════════════════════════════════════
//  HTML-рендер выделенной вкладки «ГРОБНИЦА» (Некроны) и «НЕКРОКУЗНЯ» (Некрокузнец).
//  Полностью соответствует «Liber Aeternum».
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
  const clawsStr = stg >= 5 ? "2d10+10 E Pen 10 PF 1–90 Фаз." : stg >= 3 ? "2d10+6 E Pen 7 PF" : stg >= 1 ? "1d10+5 E Pen 5 RS" : "—";

  const rail = NECRO_STAGES.map(s => `
    <span class="ncr-step ${s.stage < stg ? "done" : s.stage === stg ? "cur" : ""}"
          data-tooltip="Стадия ${s.stage}: ${esc(s.name)} (${s.xp} xp) — ${esc(s.gain)}">
      <b>${s.stage}</b><small>${esc(s.name.split(" ")[0])}</small>
    </span>`).join("");

  const hackingChips = st.hacking.map((h, i) => `
    <span class="ncr-chip is-hacking" data-tooltip="Захвачен Взломанным Протоколом">
      ${gi("padlock")}<span>${esc(h.name)}</span>
      <button type="button" class="ncr-chip-act" data-ncr="hack-done" data-i="${i}" data-tooltip="Завершить взлом → Порабощённый"><i class="fa-solid fa-check"></i></button>
      <button type="button" class="ncr-chip-act" data-ncr="hack-drop" data-i="${i}" data-tooltip="Прервать связь"><i class="fa-solid fa-xmark"></i></button>
    </span>`).join("");

  const slaveChips = st.slaves.map((s, i) => `
    <span class="ncr-chip ${s.tapped ? "is-tapped" : ""}">
      ${gi(s.tapped ? "lightning-helix" : "crossed-chains")}<span>${esc(s.name)}</span>${s.tapped ? `<small>⚡питание</small>` : ""}
      <button type="button" class="ncr-chip-act" data-ncr="slave-tap" data-i="${i}" data-tooltip="${s.tapped ? "Отключить питание" : "Питание от конструкта (Техпользование −20)"}"><i class="fa-solid fa-bolt"></i></button>
      <button type="button" class="ncr-chip-act" data-ncr="slave-del" data-i="${i}" data-tooltip="Освободить / уничтожен"><i class="fa-solid fa-xmark"></i></button>
    </span>`).join("");

  const btns = [
    `<button type="button" class="ncr-btn" data-ncr="necro-protocol" data-tooltip="Двурежимный Взломанный Протокол (Боевой Троян 3 режима / Порабощение в ${ib * 3} м)">${gi("circuitry")}Взломанный Протокол</button>`
  ];
  if (stg >= 1) {
    btns.push(`<button type="button" class="ncr-btn" data-ncr="lm-field" data-tooltip="Полевой Съём ЖМ (Полудействие над павшим конструктом, 1/труп): +1d5 Ран и ${isS5 ? "+2◈" : "+1⚙"}">${gi("spark")}Полевой Съём ЖМ</button>`);
  }
  if (stg >= 2) {
    btns.push(`<button type="button" class="ncr-btn ${st.masked ? "is-active" : ""}" data-ncr="necro-mask" data-tooltip="Маскировка Сигнала (Процесс 1, 1${resTag}): снимает Сломанный Резонанс и гасит +1 тик Гробницы">${gi("hooded-figure")}${st.masked ? "Снять маскировку" : `Маскировка (1${resTag})`}</button>`);
    btns.push(`<button type="button" class="ncr-btn" data-ncr="necro-overclock" ${st.slaves.length ? "" : "disabled"} data-tooltip="Форсаж (1/бой, Своб., 1 ОБ/ОС): +20 WS/BS/S/A → 2d10 и Оглушение 1d5">${gi("lightning-storm")}Форсаж (+20)</button>`);
  }
  if (stg >= 3) {
    btns.push(`<button type="button" class="ncr-btn" data-ncr="necro-recon" data-tooltip="Импульс Реконструкции (Полное, 1${resTag}): Техпользование +0 → +1d5+${ib} Ран или снять 1 Крит">${gi("heart-plus")}Реконструкция (1${resTag})</button>`);
  }
  if (stg >= 4) {
    const half = Math.ceil(ib / 2);
    btns.push(`<button type="button" class="ncr-btn" data-ncr="necro-pstep" data-tooltip="Фазовый Шаг (Полудействие, 1${resTag}): перенос на ${ib} м сквозь стены до 2 м">${gi("portal")}Фазовый Шаг (1${resTag})</button>`);
    btns.push(`<button type="button" class="ncr-btn" data-ncr="necro-preflex" data-tooltip="Фазовый Рефлекс (Реакция, 2${resTag}): TU−20 → пропуск удара и сдвиг ${half} м">${gi("shield-reflect")}Фаз. Рефлекс (2${resTag})</button>`);
    btns.push(`<button type="button" class="ncr-btn" data-ncr="necro-plock" data-tooltip="Фазовая Блокировка (Полное, 2${resTag}): TU−20 vs W/I → блок фазы на ${half} р.">${gi("padlock")}Фаз. Блокировка (2${resTag})</button>`);
    btns.push(`<button type="button" class="ncr-btn" data-ncr="pretense-cast" data-tooltip="Притворство (Стадия 4+): эмуляция Телекинеза/Техномантии без Варпа">${gi("eye-shield")}Притворство</button>`);
  }
  if (isS5) {
    btns.push(`<button type="button" class="ncr-btn" data-ncr="necro-sovereign" data-tooltip="Узурпация Командования (Полное, 2◈): Техпользование −20 против I+CR×3 / Командование +10">${gi("crown")}Узурпация (2◈)</button>`);
  }

  let s5ReactorBar = "";
  if (isS5) {
    const maxN = computeMaxNodalCharges(actor, 3);
    const availN = Math.max(0, maxN - st.nodalSpent);
    s5ReactorBar = `<div class="ncr-lm-bar">
      <span class="ncr-lm-val">${gi("lightning-helix")} Нодальный Реактор (CR 3, +9 TU): <b>${availN}/${maxN}◈</b> <small>3 Процесса · Механический Статус Некрона</small></span>
      <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="s5-nodal-regen">↻ +6◈ (10 мин)</button>
    </div>`;
  }

  let ritesCard = "";
  if (stg >= 4) {
    const ritesHtml = NECROSMITH_RITES.map(r => {
      const locked = stg === 4 && r.cr > 2;
      return `<div class="ncr-arc-row">
        <div class="ncr-arc-info">
          <b>${esc(r.name)}</b> <span class="crp-badge">CR ${r.cr}</span>
          <div class="ncr-arc-meta">${esc(r.action)} · ${esc(r.range)} · ${esc(isS5 ? r.testS5 : r.testS4)} · Цена: ${esc(isS5 ? r.costS5 : r.costS4)}</div>
          <p>${esc(r.desc)}</p>
        </div>
        <div class="ncr-arc-act">
          <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="rite-cast" data-id="${r.id}" ${locked ? "disabled" : ""}>${locked ? "Ст. 5" : "Применить"}</button>
        </div>
      </div>`;
    }).join("");
    ritesCard = `<article class="ncr-card ncr-card-wide">
      <header class="ncr-card-head">
        <h3>${gi("lightning-helix")} Похищенные Таинства (9 Общих Ритуалов · ${isS5 ? "CR 3 Реактор" : "CR 2 Гибрид ⚙/⚡"})</h3>
        <span class="ncr-meta">Доступ к 7 Дисциплинам Гл. IV: CR 1–${isS5 ? "3" : "2"} (×2 XP)</span>
      </header>
      ${s5ReactorBar}
      <div class="ncr-arc-list">${ritesHtml}</div>
    </article>`;
  }

  return `
    <article class="ncr-card ncr-card-stages">
      <header class="ncr-card-head">
        <h3>${gi("circuitry")} Пять Стадий Расхитителя Гробниц</h3>
        <div class="ncr-stage-ctrls">
          <span class="ncr-carrier-badge">${esc(carrierTitle)}</span>
          <button type="button" class="ncr-mini-btn" data-ncr="stage-dn" ${stg <= 0 ? "disabled" : ""} data-tooltip="Откатить Стадию"><i class="fa-solid fa-minus"></i></button>
          <span class="ncr-stage-pill">Стадия ${stg}/5</span>
          <button type="button" class="ncr-mini-btn" data-ncr="stage-up" ${stg >= 5 ? "disabled" : ""} data-tooltip="Пройти следующую Стадию (+1d5 Безумия, автовыдача черт Liber Aeternum)"><i class="fa-solid fa-plus"></i></button>
        </div>
      </header>
      <div class="ncr-rail">${rail}</div>
      <div class="ncr-stat-strip">
        <div class="ncr-stat-box"><small>Слоты Гл. VI</small><b>${slotsMax}</b></div>
        <div class="ncr-stat-box"><small>Когти Некродермиса</small><b>${esc(clawsStr)}</b></div>
        <div class="ncr-stat-box"><small>Кап Брони / Unnat</small><b>AP 14 · Unn 4</b></div>
      </div>
      <div class="ncr-stage-desc">
        <b>Стадия ${stg}: ${esc(curStage.name)}</b> — ${esc(curStage.gain)}
        ${nextStage ? `<div class="ncr-next">Следующая (${nextStage.stage}, ${nextStage.xp} xp): <b>${esc(nextStage.name)}</b> · ${esc(nextStage.req)}</div>` : `<div class="ncr-next">Вершина Пути достигнута — Идеал Вечности (Механический Статус Некрона).</div>`}
      </div>
      <details class="ncr-frame-box"><summary>${esc(carrierTitle)}</summary><p>${esc(carrierText)}</p><p><b>Капы и правила:</b> ${esc(NECRO_RULES.caps)} ${esc(NECRO_RULES.cyber)}</p></details>
    </article>

    <article class="ncr-card ncr-card-console">
      <header class="ncr-card-head">
        <h3>${gi("crossed-chains")} Консоль Порабощения и Ковка ЖМ</h3>
        <span class="ncr-meta">Порабощённых: <b>${st.slaves.length}/${maxSlaves}</b>${st.masked ? " · Маскировка (Процесс 1)" : ""}</span>
      </header>
      ${stg >= 1 ? `<div class="ncr-lm-bar">
        <span class="ncr-lm-val">${gi("metal-bar")} Живой Металл: <b>${st.livingMetal}</b> <small>(R1: 2 · R2: 4 · R3: 8 · R4: 14)</small></span>
        <div class="ncr-lm-acts">
          <button type="button" class="ncr-mini-btn" data-ncr="lm-delta" data-d="-1"><i class="fa-solid fa-minus"></i></button>
          <button type="button" class="ncr-mini-btn" data-ncr="lm-delta" data-d="1"><i class="fa-solid fa-plus"></i></button>
          <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="lm-salvage" data-tooltip="Ковка Некродермиса (10 мин): разборка обломков на ЖМ">${gi("spanner")}Разборка</button>
        </div>
      </div>` : ""}
      ${hackingChips ? `<div class="ncr-chips">${hackingChips}</div>` : ""}
      ${slaveChips ? `<div class="ncr-chips">${slaveChips}</div>` : (!hackingChips ? `<p class="ncr-hint">Отметьте конструкт некронов целью (T, дистанция ${ib * 3} м) и запустите «Взломанный Протокол».</p>` : "")}
      <div class="ncr-btn-grid">${btns.join("")}</div>
    </article>
    ${ritesCard}`;
}

function renderTombCoreCards(actor) {
  const f = necronFlags(actor);
  const dyn = getDynasty(f.dynasty);
  const sh = getShellGrade(f.shellId);
  const mach = actorMachineRating(actor);
  const superAp = actorSuperArmour(actor);
  const maxEp = computeMaxEternityPoints(actor);
  const curEp = Number(actor.system?.fate?.value) || 0;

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
    <article class="ncr-card">
      <header class="ncr-card-head">
        <h3>${gi("ankh")} Династия, Оболочка и Реанимация</h3>
        <select class="ncr-dynasty-select">
          <option value="">— Выберите Династию / Путь (15) —</option>
          ${groupOpts("great", "6 Великих Династий")}
          ${groupOpts("special", "5 Особых Династий")}
          ${groupOpts("nondynastic", "4 Пути Вне Династий")}
        </select>
      </header>
      ${dyn ? `<div class="ncr-dyn-info" style="--ncr-dyn:${esc(dyn.accent || "#2ce67a")}">
        <div class="ncr-dyn-title">${esc(dyn.name)} · <small>${esc(dyn.codeName || "")}</small></div>
        <p>${esc(dyn.code || "")}</p>
      </div>` : `<p class="ncr-hint">Выберите одну из 15 Династий / Путей Liber Aeternum для Кодекса Династии и любимого Командного Протокола.</p>`}
      <div class="ncr-stat-strip">
        <div class="ncr-stat-box"><small>Machine / Броня</small><b>${mach}${superAp ? ` · СБ ${superAp}` : ""}</b></div>
        <div class="ncr-stat-box"><small>Живой Металл</small><b>${esc(sh.livingMetal)} / ход</b></div>
        <div class="ncr-stat-box"><small>Слоты Гл. VI</small><b>${sh.slots}${sh.quantumHull ? " · Кв. Щит" : ""}</b></div>
        <div class="ncr-stat-box"><small>Очки Вечности</small><b>${curEp} / ${maxEp}</b></div>
      </div>
      <div class="crp-strip">
        <span class="crp-ctrl"><span>Оболочка:</span><select class="ncr-select ncr-shell-select">${shellOpts}</select></span>
        <span class="crp-ctrl"><span>Текучесть:</span><select class="ncr-select ncr-flowing-select">${flowOpts}</select></span>
      </div>
      <div class="ncr-btn-grid">
        <button type="button" class="ncr-btn" data-ncr="living-metal" data-tooltip="Начало хода: Живой Металл (${esc(sh.livingMetal)}, кап +4)">${gi("heart-plus")}Живой Металл (${esc(sh.livingMetal)})</button>
        <button type="button" class="ncr-btn ${f.antiRegenLocked ? "is-danger is-active" : ""}" data-ncr="anti-regen-toggle" data-tooltip="Отметить блокировку Живого Металла (Melta / Corrosive / Distortion / Крит 5+ / Haywire 5+)">${f.antiRegenLocked ? "⛔ Антиреген (БЛОК)" : "Антиреген: нет"}</button>
        <button type="button" class="ncr-btn" data-ncr="reanimate" data-tooltip="Протоколы Реанимации (T +10, штраф −10 за повтор)">${gi("spark")}Реанимация${f.reanimFails ? ` (−${f.reanimFails * 10})` : ""}</button>
        <button type="button" class="ncr-btn" data-ncr="haywire">ЭМИ ${actor.flags?.["warhammer-dbc"]?.necron?.haywire || ""}</button>
        <button type="button" class="ncr-btn" data-ncr="phase-evac" data-tooltip="Аварийное фазирование и спасение через потерю Inf">${gi("portal")}Фазирование</button>
        ${f.evacuated?'<button type="button" class="ncr-btn" data-ncr="rebuild">Завершить сборку</button>':""}
        ${actor.flags?.["warhammer-dbc"]?.necronScars?'<button type="button" class="ncr-btn" data-ncr="repair">Ремонт AP</button>':""}
        <button type="button" class="ncr-btn" data-ncr="eternity-spend" data-tooltip="Потратить Очки Вечности (11 действий по порогам Inf)">${gi("ankh")}Очки Вечности (${curEp})</button>
      </div>
    </article>

    <article class="ncr-card">
      <header class="ncr-card-head">
        <h3>${gi("skull-crossed-bones")} Четыре Проклятия Биопереноса</h3>
        <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="dysphorakh" data-tooltip="Тест Дисфорака (I +0; при провале игрок выбирает реакцию)">${gi("third-eye")}Дисфорак (I +0)</button>
      </header>
      <div class="ncr-curse-row">
        <div class="ncr-curse-top">
          <span><b>Вирус Свежевателя:</b> ${f.flayer}/100 <small>(${esc(flStage?.name || "—")})</small></span>
          <div>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="flayer" data-d="-5">−5</button>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="flayer" data-d="5">+5</button>
          </div>
        </div>
        <div class="ncr-curse-bar"><i style="width:${f.flayer}%"></i></div>
      </div>
      <div class="ncr-curse-row">
        <div class="ncr-curse-top">
          <span><b>Помрачение Уничтожителя:</b> ${f.destroyer}/100 <small>(${esc(dsStage?.name || "—")})</small></span>
          <div>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="destroyer" data-d="-5">−5</button>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="destroyer" data-d="5">+5</button>
          </div>
        </div>
        <div class="ncr-curse-bar"><i style="width:${f.destroyer}%"></i></div>
      </div>
      <div class="ncr-curse-row">
        <div class="ncr-curse-top">
          <span><b>Деградация Энграмм:</b> ${f.degradation} <small>(Причуд: ${f.quirks.length})</small></span>
          <div class="ncr-lm-acts">
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="degradation" data-d="-1">−</button>
            <button type="button" class="ncr-mini-btn" data-ncr="curse-delta" data-k="degradation" data-d="1">+</button>
            <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="quirk-roll">1d20 Причуда</button>
          </div>
        </div>
        ${f.quirks.length ? `<div class="ncr-hint">${f.quirks.map(q => `• ${esc(q)}`).join("<br/>")}</div>` : ""}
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
    return `<div class="ncr-proto-row ${isFav ? "is-fav" : ""} ${isAct ? "is-act" : ""}">
      <div class="ncr-proto-main">
        <b>${esc(p.name)}${isFav ? ` <span class="ncr-tag-dyn">Дир. II авто</span>` : ""}</b>
        <small><b>I:</b> ${esc(p.dir1)}<br/><b>II:</b> ${esc(p.dir2)}</small>
      </div>
      <button type="button" class="ncr-btn ncr-btn-sm" data-ncr="proto-cast" data-id="${p.id}">Активировать</button>
    </div>`;
  }).join("");

  return `
    <article class="ncr-card ncr-card-protocols">
      <header class="ncr-card-head">
        <h3>${gi("crown")} Известные протоколы</h3>
        <button type="button" class="ncr-mini-btn" data-ncr="protocols-list">Изменить список</button>
        <div>
          ${active
            ? `<span class="ncr-meta is-on">Активен: ${esc(active.name)} (${active.dir === "dir2" ? "Дир. II" : "Дир. I"})</span> <button type="button" class="ncr-mini-btn" data-ncr="proto-clear" data-tooltip="Завершить Протокол"><i class="fa-solid fa-xmark"></i></button>`
            : `<span class="ncr-meta">Командование +0 · Дир. II при 2+ успехах, за ОВ или по династии</span>`}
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
  const stg = necroStage(actor);
  const carrier = necrosmithCarrier(actor);
  const title = smith && !necron ? "НЕКРОКУЗНЯ · РАСХИТИТЕЛЬ ГРОБНИЦ" : "ГРОБНИЦА · LIBER AETERNUM";
  const sub = smith && !necron
    ? `Стадия ${stg}/5 · Liber Aeternum (стр. 96–102) · ${carrier === "astartes" ? "Панцирный Контур Астартес" : "Фрейм Расхитителя Гробниц"}`
    : `${esc(actor.system?.archetype || "Некрон")} · Liber Aeternum`;

  return `
    <div class="ncr-wrap">
      <header class="ncr-hero">
        <div class="ncr-hero-crest">
          <img src="systems/warhammer-dbc/assets/elite-icons/elite-necron.webp" alt="" onerror="this.style.display='none'"/>
        </div>
        <div class="ncr-hero-text">
          <h2>${title}</h2>
          <p>${sub}</p>
        </div>
        <div class="ncr-hero-acts">
          <button type="button" class="ncr-btn" data-ncr="open-codex" data-sec="${smith && !necron ? "necrosmith" : "overview"}">
            ${gi("book-cover")}Кодекс Liber Aeternum
          </button>
        </div>
      </header>
      <div class="ncr-grid">
        ${smith ? renderNecrosmithCards(actor) : ""}
        ${necron ? renderTombCoreCards(actor) : ""}
        ${(necron && commander) || (necron && !smith) ? renderCommandProtocolsCard(actor) : ""}
      </div>
    </div>`;
}
