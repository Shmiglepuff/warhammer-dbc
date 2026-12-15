// module/apps/protectorate/view-dynasty.mjs
// Подглава «Династия» в консоли Протектората: досье Дома, хроника и происхождение,
// вехи Наследия, родословная Лорд-Капитанов и сокровищница фамильных реликвий.

import {
  DYNASTY_RENOWN, DYNASTY_CREEDS, DYNASTY_LEGACY_KINDS,
  LINEAGE_STATUSES, HEIRLOOM_CATEGORIES, HEIRLOOM_STATUSES
} from "../../constants/protectorate.mjs";
import { esc, ixSec, ixNote } from "../sector-ix.mjs";

function legacyFxChips(leg) {
  return [
    leg.pfMod ? `ФП ${leg.pfMod > 0 ? "+" : ""}${leg.pfMod}` : "",
    leg.orderDrift ? `Порядок ${leg.orderDrift > 0 ? "+" : ""}${leg.orderDrift}/ц.` : "",
    leg.defBonus ? `Оборона ${leg.defBonus > 0 ? "+" : ""}${leg.defBonus}` : "",
    leg.surveyBonus ? `Разведка ${leg.surveyBonus > 0 ? "+" : ""}${leg.surveyBonus}` : "",
    leg.scrutiny ? `Ордосы +${leg.scrutiny}` : "",
    leg.raidRisk ? `Риск налётов +${leg.raidRisk}` : ""
  ].filter(Boolean);
}

export function renderDynastyTab({ snap, isGM, dynName, crest, motto }) {
  const st = snap.state;
  const d = st.dynasty || {};
  const renown = DYNASTY_RENOWN[d.renown] || DYNASTY_RENOWN.respected;
  const creed = DYNASTY_CREEDS[d.creed] || DYNASTY_CREEDS.none;
  const legacies = Array.isArray(d.legacies) ? d.legacies : [];
  const lineage = Array.isArray(d.lineage) ? d.lineage : [];
  const heirlooms = Array.isArray(d.heirlooms) ? d.heirlooms : [];

  const facts = [
    ["Основана", d.founded],
    ["Родовой мир", d.homeworld],
    ["Основатель", d.founder],
    ["Лорд-Капитан", d.currentHead],
    ["Наследник", d.heir],
    ["Флагман", d.flagship]
  ].filter(([, val]) => Boolean(val));

  const creedFx = creed.fx || {};
  const creedChips = [
    creedFx.pfMod ? `ФП ${creedFx.pfMod > 0 ? "+" : ""}${creedFx.pfMod}` : "",
    creedFx.orderDrift ? `Порядок ${creedFx.orderDrift > 0 ? "+" : ""}${creedFx.orderDrift}/ц.` : "",
    creedFx.orderBaseMod ? `Баз. Порядок +${creedFx.orderBaseMod}` : "",
    creedFx.defBonus ? `Оборона +${creedFx.defBonus}` : "",
    creedFx.surveyBonus ? `Разведка +${creedFx.surveyBonus}` : "",
    creedFx.contractBonus ? `Контракты +${Math.round(creedFx.contractBonus * 100)}%` : "",
    creedFx.scrutiny ? `Ордосы +${creedFx.scrutiny}` : ""
  ].filter(Boolean);

  const dossierHtml = `
    <div class="px-dyn-dossier">
      <div class="px-dyn-hero">
        <div class="px-dyn-crest-sm ${isGM ? "can" : ""}" ${isGM ? `data-pact="crest" data-tooltip="Сменить герб Династии"` : ""}>
          ${crest ? `<img src="${esc(crest)}" alt=""/>` : `<i class="fa-solid fa-crown"></i>`}
        </div>
        <div class="px-dyn-hero-meta">
          <b>${esc(dynName || "Безымянная Династия")}</b>
          ${motto ? `<em>«${esc(motto)}»</em>` : ""}
          <div class="px-dyn-badges">
            <span class="px-dyn-badge" style="--dc:${renown.color}" data-tooltip="${esc(renown.desc)}"><i class="fa-solid ${renown.icon}"></i>${esc(renown.label)}</span>
            ${creed.key !== "none" ? `<span class="px-dyn-badge" style="--dc:${creed.color}" data-tooltip="${esc(creed.desc)}"><i class="fa-solid ${creed.icon}"></i>${esc(creed.label)}</span>` : ""}
          </div>
        </div>
        ${isGM ? `<div class="px-cr-tools">
          <a class="px-mini" data-pact="dyn-chronicle-chat" data-tooltip="Опубликовать вестник Дома в чат"><i class="fa-solid fa-bullhorn"></i></a>
          <a class="px-mini" data-pact="dyn-profile-edit" data-tooltip="Править досье и хронику Династии"><i class="fa-solid fa-pen"></i></a>
        </div>` : ""}
      </div>
      ${creedChips.length ? `<div class="px-dip-fx">${creedChips.map(t => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
      ${facts.length ? `<dl class="px-dyn-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
      ${d.history
        ? `<div class="px-dyn-chronicle">${esc(d.history)}</div>`
        : ixNote(isGM ? "Летопись происхождения Дома не заполнена. Нажмите «Править досье», чтобы вписать историю, основателя, родной мир и путь Династии." : "Хроника происхождения Династии пока не записана.")}
      ${isGM && d.gmSecrets ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> <b>Тайны Дома (ГМ):</b> ${esc(d.gmSecrets)}</div>` : ""}
      ${isGM ? `<div class="sx-btns"><button type="button" data-pact="dyn-profile-edit"><i class="fa-solid fa-feather-pointed"></i>Править досье Дома</button></div>` : ""}
    </div>`;

  const legaciesHtml = `
    ${legacies.length ? legacies.map(leg => {
      const kd = DYNASTY_LEGACY_KINDS[leg.kind] || DYNASTY_LEGACY_KINDS.origin;
      const fx = legacyFxChips(leg);
      const active = leg.active !== false;
      return `<div class="px-dyn-card ${active ? "" : "is-muted"}" style="--dc:${kd.color}">
        <div class="px-dyn-card-h">
          <i class="fa-solid ${kd.icon}" style="color:${kd.color}"></i>
          <div class="px-dyn-card-t">
            <b>${esc(leg.title)}</b>
            <small>${esc(kd.label)}${leg.era ? ` · ${esc(leg.era)}` : ""}${!active ? " · Угасло / исполнено" : ""}</small>
          </div>
          ${isGM ? `<div class="px-cr-tools">
            <a class="px-mini" data-pact="dyn-legacy-toggle" data-id="${esc(leg.id)}" data-tooltip="${active ? "Пометить угасшим (отключить эффекты)" : "Вновь активировать черту"}"><i class="fa-solid ${active ? "fa-toggle-on" : "fa-toggle-off"}"></i></a>
            <a class="px-mini" data-pact="dyn-legacy-chat" data-id="${esc(leg.id)}" data-tooltip="Показать в чате"><i class="fa-solid fa-bullhorn"></i></a>
            <a class="px-mini" data-pact="dyn-legacy-edit" data-id="${esc(leg.id)}" data-tooltip="Править"><i class="fa-solid fa-pen"></i></a>
            <a class="px-mini bad" data-pact="dyn-legacy-del" data-id="${esc(leg.id)}" data-tooltip="Удалить"><i class="fa-solid fa-xmark"></i></a>
          </div>` : ""}
        </div>
        ${fx.length ? `<div class="px-dip-fx">${fx.map(t => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
        ${leg.desc ? `<div class="px-dyn-card-body">${esc(leg.desc)}</div>` : ""}
        ${isGM && leg.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(leg.gmNote)}</div>` : ""}
      </div>`;
    }).join("") : ixNote("Вехи Наследия ещё не вписаны — добавьте кровные традиции, древние подвиги, клятвы предков или родовые проклятия.")}
    ${isGM ? `<div class="sx-btns"><button type="button" data-pact="dyn-legacy-add"><i class="fa-solid fa-plus"></i>Добавить Наследие</button></div>` : ""}`;

  const lineageHtml = `
    ${lineage.length ? `<div class="px-lineage-list">${lineage.map((m, idx) => {
      const stDef = LINEAGE_STATUSES[m.status] || LINEAGE_STATUSES.deceased;
      return `<div class="px-lin-card" style="--dc:${stDef.color}">
        <div class="px-lin-top">
          <div class="px-lin-ava">${m.img ? `<img src="${esc(m.img)}" alt=""/>` : `<i class="fa-solid ${stDef.icon}" style="color:${stDef.color}"></i>`}</div>
          <div class="px-lin-id">
            <b>${esc(m.name)}${m.epithet ? ` <em>${esc(m.epithet)}</em>` : ""}</b>
            <small>${[m.title, m.years].filter(Boolean).map(esc).join(" · ") || esc(stDef.label)}</small>
          </div>
          <span class="px-ch-pill" style="--stc:${stDef.color}">${esc(stDef.label)}</span>
          ${isGM ? `<div class="px-cr-tools">
            ${idx > 0 ? `<a class="px-mini" data-pact="dyn-lineage-move" data-id="${esc(m.id)}" data-d="-1" data-tooltip="Выше в родословной"><i class="fa-solid fa-chevron-up"></i></a>` : ""}
            ${idx < lineage.length - 1 ? `<a class="px-mini" data-pact="dyn-lineage-move" data-id="${esc(m.id)}" data-d="1" data-tooltip="Ниже в родословной"><i class="fa-solid fa-chevron-down"></i></a>` : ""}
            <a class="px-mini" data-pact="dyn-lineage-chat" data-id="${esc(m.id)}" data-tooltip="Опубликовать в чат"><i class="fa-solid fa-bullhorn"></i></a>
            <a class="px-mini" data-pact="dyn-lineage-edit" data-id="${esc(m.id)}" data-tooltip="Править"><i class="fa-solid fa-pen"></i></a>
            <a class="px-mini bad" data-pact="dyn-lineage-del" data-id="${esc(m.id)}" data-tooltip="Удалить"><i class="fa-solid fa-xmark"></i></a>
          </div>` : ""}
        </div>
        ${m.note ? `<div class="px-dyn-card-body">${esc(m.note)}</div>` : ""}
        ${isGM && m.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(m.gmNote)}</div>` : ""}
      </div>`;
    }).join("")}</div>` : ixNote("Родословная пуста — впишите основателя, прежних Лорд-Капитанов, наследников или опальных претендентов.")}
    ${isGM ? `<div class="sx-btns"><button type="button" data-pact="dyn-lineage-add"><i class="fa-solid fa-user-plus"></i>Добавить в родословную</button></div>` : ""}`;

  const heirloomsHtml = `
    ${heirlooms.length ? heirlooms.map(hr => {
      const cat = HEIRLOOM_CATEGORIES[hr.category] || HEIRLOOM_CATEGORIES.relic;
      const hst = HEIRLOOM_STATUSES[hr.status] || HEIRLOOM_STATUSES.held;
      return `<div class="px-dyn-card ${hst.active ? "" : "is-muted"}" style="--dc:${cat.color}">
        <div class="px-dyn-card-h">
          <div class="px-hr-ico">${hr.img ? `<img src="${esc(hr.img)}" alt=""/>` : `<i class="fa-solid ${cat.icon}" style="color:${cat.color}"></i>`}</div>
          <div class="px-dyn-card-t">
            <b>${esc(hr.name)}</b>
            <small>${esc(cat.label)}${hr.holder ? ` · ${esc(hr.holder)}` : ""}</small>
          </div>
          <span class="px-ch-pill" style="--stc:${hst.color}">${esc(hst.label)}</span>
          ${isGM ? `<div class="px-cr-tools">
            <a class="px-mini" data-pact="dyn-heirloom-chat" data-id="${esc(hr.id)}" data-tooltip="Опубликовать в чат"><i class="fa-solid fa-bullhorn"></i></a>
            <a class="px-mini" data-pact="dyn-heirloom-edit" data-id="${esc(hr.id)}" data-tooltip="Править"><i class="fa-solid fa-pen"></i></a>
            <a class="px-mini bad" data-pact="dyn-heirloom-del" data-id="${esc(hr.id)}" data-tooltip="Удалить"><i class="fa-solid fa-xmark"></i></a>
          </div>` : ""}
        </div>
        ${hr.pfMod ? `<div class="px-dip-fx"><span>ФП ${hr.pfMod > 0 ? "+" : ""}${hr.pfMod}${hst.active ? "" : " (неактивно)"}</span></div>` : ""}
        ${hr.desc ? `<div class="px-dyn-card-body">${esc(hr.desc)}</div>` : ""}
        ${isGM && hr.gmNote ? `<div class="px-dip-gmnote"><i class="fa-solid fa-eye-slash"></i> ${esc(hr.gmNote)}</div>` : ""}
      </div>`;
    }).join("") : ixNote("Сокровищница реликвий пуста — добавьте фамильное оружие, регалии Патента, легендарные корабли, поместья или тайные архивы.")}
    ${isGM ? `<div class="sx-btns"><button type="button" data-pact="dyn-heirloom-add"><i class="fa-solid fa-gem"></i>Добавить реликвию</button></div>` : ""}`;

  return `
    ${ixSec("Досье и Происхождение Дома", dossierHtml)}
    ${ixSec("Наследие Дома", legaciesHtml, String(legacies.length))}
    ${ixSec("Родословная и Линия Крови", lineageHtml, String(lineage.length))}
    ${ixSec("Фамильные Реликвии и Регалии", heirloomsHtml, String(heirlooms.length))}`;
}
