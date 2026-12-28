import { automationHTML,wireAuto } from "./controls.mjs";
import { campaignSections, campaignHTML, wireCampaign } from "./campaign.mjs";
// module/necrons/guide.mjs
// ════════════════════════════════════════════════════════════════════════
//  «Кодекс Liber Aeternum» — полный интерактивный справочник Некронов (ApplicationV2).
// ════════════════════════════════════════════════════════════════════════
import { ensureActorTabStyle } from "../helpers/lazy-css.mjs";
import { esc } from "../helpers/html.mjs";
import {
  NECRON_CORE_FEATURES, NECRON_DYNASTIES, NECRON_COMMAND_PROTOCOLS,
  NECRON_SHELL_GRADES, NECRON_ETERNITY_ACTIONS
} from "../constants/necrons/core.mjs";
import {
  NECRO_STAGES, NECRO_FRAME_TEXT, NECRO_CARAPACE_TEXT, NECRO_RULES, NECRON_ELITES
} from "../constants/necrons/elites.mjs";
import {
  CRYPTEK_DISCIPLINES, CRYPTEK_ASCENSION_STEPS, CRYPTEK_CHAIRS,
  ALL_CRYPTEK_POWERS, CRYPTEK_ANTITHETICS, CRYPTEK_PRETENSE
} from "../constants/necrons/arcana.mjs";
import { NECRON_WEAPON_PROPERTIES, NECRON_ARTIFACTS, NECRON_SHIELDS } from "../constants/necrons/arsenal.mjs";
import { NECRON_ALL_AUGMENTS } from "../constants/necrons/augments.mjs";

const { ApplicationV2 } = foundry.applications.api;

const SECTIONS = [
  ["overview",   "fa-ankh",               "Основы и Живой Металл"],
  ["dynasties",  "fa-crown",              "15 Династий и Путей"],
  ["protocols",  "fa-microchip",          "6 Протоколов и ОВ"],
  ["arcana",     "fa-atom",               "Криптекология (186+12)"],
  ["artifacts",  "fa-gem",                "Арсенал, Щиты, Реликвии"],
  ["augments",   "fa-dna",                "68 Аугментик (Гл. VI)"],
  ["elites",     "fa-chess-king",         "24 Элитных Архетипа"],
  ["necrosmith", "fa-screwdriver-wrench", "Некрокузнец (стр. 96–102)"]
];

export class NecronCodex extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "wh-necron-codex",
    classes: ["warhammer-dbc", "wh-necron-codex"],
    window: { title: "Кодекс Liber Aeternum", icon: "fa-solid fa-ankh", resizable: true },
    position: { width: 920, height: 700 }
  };

  constructor(opts = {}) {
    const viewport=globalThis.innerWidth || 1200;
    const width=Math.min(920,Math.max(480,viewport-24));
    super({...opts,position:{width,left:Math.max(8,Math.round((viewport-width)/2)),...opts.position}});
    this.section = opts.section || "overview";
    this.actor = opts.actor || null;
  }

  async _renderHTML() {
    await ensureActorTabStyle("necron");
    const nav = [...SECTIONS,...campaignSections()].map(([k, i, l]) =>
      `<a class="ncrg-nav-i ${k === this.section ? "on" : ""}" data-sec="${k}"><i class="fa-solid ${i}"></i><span>${l}</span></a>`
    ).join("");
    return `<div class="ncrg-root">
      <nav class="ncrg-nav">
        <div class="ncrg-mark">
          <img src="systems/warhammer-dbc/assets/elite-icons/elite-necron.webp" alt="" onerror="this.style.display='none'"/>
          <b>Liber Aeternum</b>
          <small>Кодекс Бессмертных Династий</small>
        </div>
        ${nav}
      </nav>
      <section class="ncrg-body">${this._section()}</section>
    </div>`;
  }

  _replaceHTML(html, content) {
    const prev = content.querySelector(".ncrg-body");
    const keep = prev?.dataset.sec === this.section ? prev.scrollTop : 0;
    content.innerHTML = html;
    const body = content.querySelector(".ncrg-body");
    body.dataset.sec = this.section;
    body.scrollTop = keep;
  }

  _onRender() {
    const rect=this.element.getBoundingClientRect?.();
    if(rect?.width && (rect.left<0 || rect.right>globalThis.innerWidth)) {
      this.setPosition({left:Math.max(8,Math.floor((globalThis.innerWidth-rect.width)/2))});
    }
    wireAuto(this);
    wireCampaign(this);
    this.element.querySelectorAll(".ncrg-nav [data-sec]").forEach(a => a.addEventListener("click", () => {
      this.section = a.dataset.sec;
      this.render();
    }));
  }

  _section() {
    const S = this.section;
    if (!SECTIONS.some(r=>r[0]===S)) {
      if(S==="tomb")return campaignHTML(S,this.shardId);
      const live='<div data-auto-panel class="ncrg-card">'+automationHTML(this,S)+'</div>';
      if(S==="operations")return "<h2>Операции на листе</h2>"+live;
      return live+'<details class="ncrg-deck" open><summary>Справочник и планирование без изменения листа</summary>'+campaignHTML(S,this.shardId)+'</details>';
    }
    if (S === "overview") {
      return `<h2>Базовые Механики Liber Aeternum</h2>
        <p class="ncrg-lead">Живой Металл (кап +4), Сверхброня (потолок 7), Протоколы Реанимации, 5 Градаций Текучей Оболочки и 11 оружейных свойств.</p>
        <div class="ncrg-cards">
          ${NECRON_CORE_FEATURES.map(f => `<div class="ncrg-card"><h4>${esc(f.name)}</h4><p>${esc(f.benefit || f.desc || "")}</p></div>`).join("")}
        </div>
        <h3>5 Градаций Текучей Оболочки</h3>
        <div class="ncrg-cards">
          ${NECRON_SHELL_GRADES.map(g => `<div class="ncrg-card"><h4>${g.grade}. ${esc(g.name)} <small>Machine ${g.machine}${g.superArmour ? ` · СБ ${g.superArmour}` : ""}</small></h4><p>Живой Металл: <b>${esc(g.livingMetal)}</b> · Слоты Гл. VI: <b>${g.slots}</b>${g.quantumHull ? " · Квантовый Щит Корпуса" : ""} · ${esc(g.req)}</p></div>`).join("")}
        </div>
        <h3>11 Свойств Оружия Некронов</h3>
        <div class="ncrg-cards">
          ${NECRON_WEAPON_PROPERTIES.map(p => `<div class="ncrg-card"><h4>${esc(p.name)}</h4><p>${esc(p.desc || p.text || "")}</p></div>`).join("")}
        </div>`;
    }
    if (S === "dynasties") {
      return `<h2>15 Династий и Путей (6 Великих + 5 Особых + 4 Вне Династий)</h2>
        <p class="ncrg-lead">Любимый Командный Протокол династии автоматически активируется на усиленной Директиве II.</p>
        <div class="ncrg-cards">
          ${NECRON_DYNASTIES.map(d => `<div class="ncrg-card" style="border-left:3px solid ${esc(d.accent || "#2ce67a")}">
            <h4>${esc(d.name)} <small>(${esc(d.en)}) · ${esc(d.codeName || "")}</small></h4>
            <p class="ncrg-meta">${esc(d.capital || "")} · Скидка: ${esc((d.eliteDiscounts || []).join(", ") || "—")}</p>
            <p>${esc(d.code || "")}</p>
          </div>`).join("")}
        </div>`;
    }
    if (S === "protocols") {
      return `<h2>6 Командных Протоколов (5 Раундов)</h2>
        <div class="ncrg-cards">
          ${NECRON_COMMAND_PROTOCOLS.map(p => `<div class="ncrg-card">
            <h4>${esc(p.name)} <small>(${esc(p.en)})</small></h4>
            <p><b>Директива I:</b> ${esc(p.dir1)}</p>
            <p><b>Директива II:</b> ${esc(p.dir2)}</p>
            <p class="ncrg-meta">Дальность: ${esc(p.range)}</p>
          </div>`).join("")}
        </div>
        <h3>11 Действий Очков Вечности</h3>
        <div class="ncrg-cards">
          ${NECRON_ETERNITY_ACTIONS.map(a => `<div class="ncrg-card"><h4>${esc(a.name)} <small>${a.cost} ОВ${a.minInf ? ` · Inf ${a.minInf}+` : ""}</small></h4><p>${esc(a.desc)}</p></div>`).join("")}
        </div>`;
    }
    if (S === "arcana") {
      return `<h2>Криптекология · CR 1–6, 7 Дисциплин (${ALL_CRYPTEK_POWERS.length} сил + ${CRYPTEK_ANTITHETICS.length} Антитетики)</h2>
        <p class="ncrg-lead">Нодальные Заряды = I.b×2 + CR. Тест: Tech-Use / Искусства Криптеков + 3×CR + Фокус (−10/+5/+10/+15). Процессы резервируют Заряды и возвращают их мгновенно при закрытии.</p>
        <h3>Ступени Возвышения CR 1–6</h3>
        <div class="ncrg-cards">
          ${CRYPTEK_ASCENSION_STEPS.map(s => `<div class="ncrg-card"><h4>CR ${s.cr}: ${esc(s.title)} <small>(${s.xp} XP)</small></h4><p>${esc(s.desc || s.grants || "")}</p></div>`).join("")}
        </div>
        <h3>7 Дисциплин Конклавов</h3>
        <div class="ncrg-cards">
          ${Object.values(CRYPTEK_DISCIPLINES).map(d => `<div class="ncrg-card"><h4>${esc(d.code)}. ${esc(d.name)} <small>(${d.count} техночар)</small></h4><p>${esc(d.desc)}</p></div>`).join("")}
        </div>
        <h3>8 Кафедр Конклава (CR 2+)</h3>
        <div class="ncrg-cards">
          ${CRYPTEK_CHAIRS.filter(c => c.id !== "none").map(c => `<div class="ncrg-card"><h4>${esc(c.name)} <small>${esc(c.conclaves)}</small></h4><p><b>Бой:</b> ${esc(c.combat)}<br/><b>Стратегия:</b> ${esc(c.strategic)}</p></div>`).join("")}
        </div>`;
    }
    if (S === "artifacts") {
      return `<h2>Неперегружаемые Щиты (${NECRON_SHIELDS.length}), Аркана и Реликвии (${NECRON_ARTIFACTS.length})</h2>
        <div class="ncrg-cards">
          ${NECRON_SHIELDS.map(s => `<div class="ncrg-card"><h4>${esc(s.name)} <small>${s.rating === 0 ? "Оптический пояс" : "Щит 1–" + s.rating}${s.overload ? ` / ПГ ${s.overload}` : " (без ПГ)"}</small></h4><p>${esc(s.desc || s.system?.description || "")}</p></div>`).join("")}
          ${NECRON_ARTIFACTS.map(a => `<div class="ncrg-card"><h4>${esc(a.name)} <small>${esc(a.rarity || "")}</small></h4><p>${esc(a.desc || a.description || a.system?.description || "")}</p></div>`).join("")}
        </div>`;
    }
    if (S === "augments") {
      return `<h2>Аугментика Некродермиса (${NECRON_ALL_AUGMENTS.length} узлов, Гл. VI)</h2>
        <div class="ncrg-cards">
          ${NECRON_ALL_AUGMENTS.map(a => `<div class="ncrg-card"><h4>${esc(a.name)} <small>Тир ${a.tier || ""} · ${esc(a.rarity || "")}</small></h4><p>${esc(a.desc || a.description || a.effect || "")}</p></div>`).join("")}
        </div>`;
    }
    if (S === "elites") {
      return `<h2>24 Элитных Архетипа Liber Aeternum</h2>
        <div class="ncrg-cards">
          ${NECRON_ELITES.map(e => `<div class="ncrg-card"><h4>${esc(e.name)} <small>${e.xp || ""} XP · ${esc(e.group || "")}</small></h4><p class="ncrg-meta">${esc(e.req || "")}</p><p>${esc(e.become || e.desc || "")}</p></div>`).join("")}
        </div>`;
    }
    const elite = NECRON_ELITES.find(e => e.name === "Некрокузнец") || NECRON_ELITES[NECRON_ELITES.length - 1];
    return `<h2>Некрокузнец (Расхититель Гробниц · Liber Aeternum, стр. 96–102)</h2>
      <p class="ncrg-lead">Требования: ${esc(elite?.req || "")}</p>
      <div class="ncrg-cards">
        <div class="ncrg-card"><h4>Носитель Астартес (Панцирный Контур · НЕ Фрейм)</h4><p>${esc(NECRO_CARAPACE_TEXT)}</p></div>
        <div class="ncrg-card"><h4>Носитель Человек (Фрейм Расхитителя Гробниц)</h4><p>${esc(NECRO_FRAME_TEXT)}</p></div>
      </div>
      <h3>Пять Стадий (0–5)</h3>
      <div class="ncrg-cards">${NECRO_STAGES.map(s => `<div class="ncrg-card">
        <h4>Стадия ${s.stage}: ${esc(s.name)} <small>(${s.xp} xp · ${esc(s.req)})</small></h4>
        <p>${esc(s.text || s.gain)}</p>
      </div>`).join("")}</div>
      <h3>Капы, Аугментики и Притворство</h3>
      <div class="ncrg-cards">
        <div class="ncrg-card"><h4>Капы Брони и Unnatural</h4><p>${esc(NECRO_RULES.caps)}</p></div>
        <div class="ncrg-card"><h4>Аугментики Гл. VI</h4><p>${esc(NECRO_RULES.cyber)}</p></div>
        <div class="ncrg-card"><h4>Похищенные Таинства и Притворство</h4><p>${esc(NECRO_RULES.rites)} ${esc(CRYPTEK_PRETENSE.req)}</p></div>
      </div>`;
  }
}

let _codexInst = null;
export function openNecronCodex(opts = {}) {
  if (_codexInst) {
    if (opts.section) _codexInst.section = opts.section;
    if (opts.actor) _codexInst.actor = opts.actor;
    return _codexInst.render({ force: true });
  }
  _codexInst = new NecronCodex(opts);
  const origClose = _codexInst.close.bind(_codexInst);
  _codexInst.close = async (...a) => { _codexInst = null; return origClose(...a); };
  return _codexInst.render({ force: true });
}
