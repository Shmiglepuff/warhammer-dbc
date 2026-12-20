// module/apps/campaign/view-warband.mjs
// Гибридный экран «Протекторат без Патента» (Вольный Торговец + Гвардия)
// для Варбанды / Пиратов / Хаоса (`warband`) и Флота Корсаров Аэльдари (`corsairs`).

import { RESOURCE_TYPES, RESOURCE_ICONS, WORLD_CLASSES } from "../../constants/star-system.mjs";
import { getCampaignModeDef } from "../../constants/campaign-modes.mjs";
import { esc, ixSec, ixKpis, ixNote } from "../sector-ix.mjs";
import { RES_KEYS, RAW_KEYS, hasExtractium } from "../protectorate/state.mjs";
import { bodyIcon } from "../sector-system.mjs";
import { renderRetinuePanel } from "./radial-retinue.mjs";
import { renderWarfrontCampaignCard } from "./view-warfront.mjs";
import {
  starIco, renderModeSwitcher, renderModeGmSection,
  renderEnemiesTab, renderCampaignFleetTab
} from "./shared-ui.mjs";

export function renderWarbandView({ D, snap, isGM }) {
  const st = snap.state;
  const cm = st.campaign;
  const def = getCampaignModeDef(cm.mode);
  const wf = cm.warfront;
  const stage = (D.cmStage === "retinue" || D.cmStage === "havens" || D.cmStage === "raids") ? D.cmStage : "retinue";
  const powerLbl = def.terms.powerLabel || "Дурная Слава";
  const isCorsair = cm.mode === "corsairs";
  const isXenosRaid = cm.mode === "xenosRaidband";
  const spoilsLabel = isXenosRaid ? "Пленники / Добыча" : (isCorsair ? "Камни / Трофеи" : "Добыча (Трофеи)");
  const havensTabLabel = isXenosRaid ? "Тайники и Лагеря" : (isCorsair ? "Гавани и Базы" : "Укрытия и Дань");
  const fleetTitle = isXenosRaid ? "Рейдеры и Баржи Банды" : (isCorsair ? "Флотилия Корсаров" : "Флот Варбанды");

  // ── ЛЕВАЯ КОЛОНКА: Варбанда/Котерия, Дурная Слава/Добыча (вместо Патента!), Базы ──
  const left = `<aside class="px-left cm-left" style="--cm-acc:${def.accent}">
    ${renderModeSwitcher(cm.mode, isGM)}
    <div class="px-dyn cm-org-head">
      <div class="px-crest ${!cm.profile.crest && def.crestImg ? "is-medallion" : ""} ${isGM ? "can" : ""}" ${isGM ? `data-pact="cm-crest" data-tooltip="Выбрать знамя"` : ""}>
        ${(cm.profile.crest || def.crestImg) ? `<img src="${esc(cm.profile.crest || def.crestImg)}" alt=""/>` : `<i class="fa-solid ${def.icon}"></i>`}
      </div>
      <div class="px-dyn-t">
        <small>${esc(cm.profile.subChoice || def.terms.orgLabel)}</small>
        <b>${esc(cm.profile.name || def.tabLabel)}</b>
        ${cm.profile.motto ? `<em>«${esc(cm.profile.motto)}»</em>` : ""}
      </div>
      ${isGM ? `<div class="px-dyn-tools"><a class="px-mini" data-pact="cm-profile-edit" data-tooltip="Править профиль банды / котерии"><i class="fa-solid fa-pen"></i></a></div>` : ""}
    </div>

    ${def.terms.subFieldOptions?.length ? `<div class="cm-subpick">
      <label class="sx-fld"><span>${esc(def.terms.subFieldLabel || "Присяга")}</span>
        <select data-pfield="campaign.profile.subChoice" ${isGM ? "" : "disabled"}>
          ${def.terms.subFieldOptions.map(opt => `<option value="${esc(opt)}" ${cm.profile.subChoice === opt ? "selected" : ""}>${esc(opt)}</option>`).join("")}
        </select>
      </label>
    </div>` : ""}

    <div class="cm-wb-power">
      <div class="cm-wb-pcol">
        <small>${esc(powerLbl)}</small>
        <b>${cm.profile.powerRating}</b>
        ${isGM ? `<div class="cm-st-btns">
          <button type="button" data-pact="cm-power-delta" data-d="-5">−5</button>
          <button type="button" data-pact="cm-power-delta" data-d="-1">−1</button>
          <button type="button" data-pact="cm-power-delta" data-d="1">+1</button>
          <button type="button" data-pact="cm-power-delta" data-d="5">+5</button>
        </div>` : ""}
      </div>
      <div class="cm-wb-pcol">
        <small>${esc(spoilsLabel)}</small>
        <b>${cm.profile.spoils}</b>
        ${isGM ? `<div class="cm-st-btns">
          <button type="button" data-pact="cm-spoils-delta" data-d="-5">−5</button>
          <button type="button" data-pact="cm-spoils-delta" data-d="-1">−1</button>
          <button type="button" data-pact="cm-spoils-delta" data-d="1">+1</button>
          <button type="button" data-pact="cm-spoils-delta" data-d="5">+5</button>
        </div>` : ""}
      </div>
    </div>

    ${ixKpis([
      { v: snap.stats.systemCount, l: "баз / систем", tip: "Подконтрольные укрытия и обложенные данью системы (без Имперского Патента)" },
      { v: snap.fleet.length, l: "кораблей", tip: "Активных кораблей во флотилии" },
      { v: wf.campaigns.length, l: "налётов", tip: "Активные рейды и кампании" },
      { v: wf.enemies.length, l: "целей", tip: "Разведанные конвои, форты и соперники" }
    ])}

    ${ixSec("Подконтрольные системы и гавани", snap.systems.length ? snap.systems.map(s => `
      <div class="px-sysrow">
        <a class="nm" data-pact="goto" data-id="${esc(s.id)}">
          ${starIco(s.starClass)}
          <span>${esc(s.name)}</span>
          <em>${s.bodies.filter(b => b.isColony).length}</em>
        </a>
        <a class="px-mini" data-pact="sys-sheet" data-id="${esc(s.id)}" data-tooltip="Лист системы"><i class="fa-solid fa-book-open"></i></a>
        ${isGM ? `<a class="px-mini bad" data-pact="rem-sys" data-id="${esc(s.id)}" data-tooltip="Убрать из подконтрольных"><i class="fa-solid fa-xmark"></i></a>` : ""}
      </div>`).join("") : ixNote("Системы-укрытия ещё не добавлены — примите систему во вкладке «ГМ» или на карте сектора."), String(snap.systems.length))}
  </aside>`;

  // ── ЦЕНТР: Переключение «Свита Капитана (Круг)» ↔ «Базы и Дань» ↔ «Налёты и Кампании» ──
  const havensHtml = snap.systems.length ? snap.systems.map(s => `
    <section class="px-sys">
      <header>
        ${starIco(s.starClass)}
        <span>${esc(s.name)}</span>
        <em>${esc(s.region || "Пустота")}</em>
        ${s.ships.length ? `<span class="px-sup-pill" style="--tc:#8fb3d9"><i class="fa-solid fa-rocket"></i>${s.ships.length} кор.</span>` : ""}
        <a class="px-mini" data-pact="sys-sheet" data-id="${esc(s.id)}" data-tooltip="Лист системы"><i class="fa-solid fa-book-open"></i></a>
      </header>
      <div class="px-worlds">${s.bodies.map(b => {
        const sysActor = game.actors.get(s.id);
        const bodyItem = sysActor?.items.get(b.id);
        const raws = RAW_KEYS.filter(k => (Number(b.resources[k]) || 0) > 0);
        return `<div class="px-world ${b.isColony ? "" : "dim"}">
          <div class="px-w-head">
            ${bodyItem ? bodyIcon(bodyItem, isGM) : ""}
            <div>
              <b>${esc(b.name)}</b>
              <small>${esc(WORLD_CLASSES[b.worldClass] || (b.bodyType === "station" ? "Пиратская станция" : "Укрытие"))} · Без Имперской Десятины</small>
            </div>
            ${b.isColony ? `<span class="px-def-pill"><i class="fa-solid fa-shield-halved"></i>${b.defense}</span>` : ""}
          </div>
          ${b.isColony ? `<div class="px-w-metrics">
            <div class="px-ord">
              <span class="px-ord-lbl">Контроль <b>${b.order}%</b> <em>${esc(b.orderBand.label)}</em></span>
              <div class="px-bar sm"><i style="width:${b.order}%;background:${b.orderBand.color}"></i></div>
            </div>
          </div>` : ""}
          ${raws.length ? `<div class="px-raws">${raws.map(k => {
            const on = hasExtractium(b.extractiums, k);
            return `<button type="button" class="px-raw ${on ? "on" : ""}" data-pact="extr" data-sys="${s.id}" data-body="${b.id}" data-res="${k}" ${isGM ? "" : "disabled"}>
              <img src="${RESOURCE_ICONS[k]}" alt=""/><span>${RESOURCE_TYPES[k].label}</span><b>+${b.resources[k]}</b>${on ? `<i class="fa-solid fa-check"></i>` : ""}
            </button>`;
          }).join("")}</div>` : ""}
          ${isGM ? `<div class="px-w-acts">
            ${!b.isColony
              ? `<button type="button" class="go" data-pact="colonize" data-sys="${s.id}" data-body="${b.id}"><i class="fa-solid fa-flag"></i>Разбить базу</button>`
              : `<button type="button" data-pact="imp-add" data-sys="${s.id}" data-body="${b.id}"><i class="fa-solid fa-plus"></i>Постройка</button>
                 <button type="button" data-pact="world-meta" data-sys="${s.id}" data-body="${b.id}"><i class="fa-solid fa-user-tie"></i></button>`}
          </div>` : ""}
        </div>`;
      }).join("")}</div>
    </section>`).join("")
    : `<div class="px-empty"><i class="fa-solid ${def.icon}"></i><b>Укрытия и базы ещё не закреплены</b><span>Примите систему во вкладке «ГМ» — здесь работает полная экономика добычи и баз без Имперского Патента и Десятины.</span></div>`;

  const raidsHtml = wf.campaigns.length
    ? `<div class="cm-camp-list">${wf.campaigns.map(c =>
        renderWarfrontCampaignCard(c, wf.operations.filter(o => o.campaignId === c.id), isGM)
      ).join("")}</div>`
    : `<div class="px-empty"><i class="fa-solid fa-skull-crossbones"></i><b>Активных налётов пока нет</b><span>Добавьте рейд или кампанию с причинами успеха и угрозами.</span>
       ${isGM ? `<div class="sx-btns"><button type="button" class="go" data-pact="cm-camp-add"><i class="fa-solid fa-plus"></i>Новый налёт</button></div>` : ""}</div>`;

  const center = `<main class="px-center cm-center" style="--cm-acc:${def.accent}">
    <div class="cm-stage-bar">
      <div class="cm-stage-tabs">
        <button type="button" class="${stage === "retinue" ? "on" : ""}" data-pact="cm-stage" data-stage="retinue">
          <i class="fa-solid fa-circle-nodes"></i>Свита <em>${cm.retinue.members.length}</em>
        </button>
        <button type="button" class="${stage === "havens" ? "on" : ""}" data-pact="cm-stage" data-stage="havens">
          <i class="fa-solid fa-anchor"></i>${esc(havensTabLabel)} <em>${snap.stats.systemCount}</em>
        </button>
        <button type="button" class="${stage === "raids" ? "on" : ""}" data-pact="cm-stage" data-stage="raids">
          <i class="fa-solid fa-crosshairs"></i>${esc(def.terms.campaignsTitle || "Налёты")} <em>${wf.campaigns.length}</em>
        </button>
      </div>
      ${isGM && stage === "raids" ? `<div class="cm-stage-acts">
        <button type="button" class="go" data-pact="cm-camp-add"><i class="fa-solid fa-plus"></i>Налёт</button>
        <button type="button" data-pact="cm-op-add"><i class="fa-solid fa-bolt"></i>Вылазка</button>
      </div>` : ""}
    </div>
    ${stage === "havens" ? havensHtml
      : stage === "raids" ? raidsHtml
      : renderRetinuePanel({ retinue: cm.retinue, modeKey: cm.mode, D, isGM, compact: false })}
  </main>`;

  // ── ПРАВАЯ КОЛОНКА: Флот, Склады (трофеи/ресурсы), Разведка целей, ГМ ──
  const maxBar = Math.max(1, ...RES_KEYS.flatMap(k => [snap.income[k] || 0, snap.expense[k] || 0]));
  const tabStock = ixSec("Склады и Добыча (без Десятины)", `
    ${RES_KEYS.map(k => {
      const inc = snap.income[k] || 0, exp = snap.expense[k] || 0, net = snap.net[k] || 0, stk = snap.stockpile[k] || 0;
      if (!inc && !exp && !stk) return "";
      const wi = Math.round((inc / maxBar) * 100), we = Math.round((exp / maxBar) * 100);
      return `<div class="sx-bal px-bal ${net < 0 ? "neg" : ""}">
        <img src="${RESOURCE_ICONS[k]}" alt=""/><span class="n">${RESOURCE_TYPES[k].label}</span>
        <span class="bars"><i class="inc" style="width:${wi}%"></i><i class="exp" style="width:${we}%"></i></span>
        <span class="v"><em class="inc">+${inc}</em><em class="exp">−${exp}</em><b>${net >= 0 ? "+" : ""}${net}</b></span>
        <span class="stk"><i class="fa-solid fa-boxes-stacked"></i>${stk}</span>
      </div>`;
    }).join("") || ixNote("Склады пусты — захватите ресурсы на базах или отредактируйте запасы вручную.")}
    ${isGM ? `<div class="sx-btns">
      <button type="button" data-pact="stockpile-edit"><i class="fa-solid fa-boxes-stacked"></i>Править склады</button>
      <button type="button" class="go" data-pact="run-cycle"><i class="fa-solid fa-forward-step"></i>Провести цикл (#${st.cycle})</button>
    </div>` : ""}
  `);

  const tabFleet = renderCampaignFleetTab({ snap, isGM, title: fleetTitle });
  const tabEnemies = renderEnemiesTab({
    enemies: wf.enemies,
    isGM,
    title: def.terms.enemiesTitle || "Цели, конвои и соперники",
    emptyText: "Разведданные по конвоям и соперникам пока не заполнены."
  });

  const candidates = game.actors.filter(a => a.type === "starSystem" && !a.system.inProtectorate).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const tabGM = isGM ? `
    ${renderModeGmSection(cm.mode)}
    ${ixSec("Закрепить систему-укрытие", candidates.length ? `
      <div class="px-cands">${candidates.map(a => `<div class="px-cand">
        <span class="nm"><b>${esc(a.name)}</b><small>${esc(a.system.region || "Пустота")}</small></span>
        <a class="px-mini add" data-pact="add-sys" data-id="${esc(a.id)}" data-tooltip="Добавить базу/систему"><i class="fa-solid fa-plus"></i></a>
      </div>`).join("")}</div>` : ixNote("Все системы уже закреплены."), String(candidates.length))}
  ` : null;

  const rTabs = [
    { key: "fleet",   label: "Флот",     icon: "fa-rocket",        count: snap.fleet.length || null,   html: tabFleet },
    { key: "bal",     label: "Склады",   icon: "fa-boxes-stacked", html: tabStock },
    { key: "enemies", label: "Цели",     icon: "fa-skull",         count: wf.enemies.length || null,   html: tabEnemies },
    tabGM != null ? { key: "gm", label: "ГМ", icon: "fa-sliders", html: tabGM } : null
  ].filter(Boolean);
  const curTab = rTabs.find(t => t.key === D.protTab) || rTabs[0];

  const right = `<aside class="px-right cm-right" style="--cm-acc:${def.accent}">
    <nav class="ix-tabs px-tabs">${rTabs.map(t => `<a class="${t === curTab ? "on active" : ""}" data-pact="ptab" data-tab="${t.key}" data-tooltip="${esc(t.label)}"><i class="fa-solid ${t.icon}"></i><span>${esc(t.label)}</span>${t.count ? `<em>${t.count}</em>` : ""}</a>`).join("")}</nav>
    <div class="px-rbody">${curTab.html}</div>
  </aside>`;

  return `<div class="px cm-px cm-eng-warband cm-mode-${cm.mode}" style="--cm-acc:${def.accent}">${left}${center}${right}</div>`;
}
