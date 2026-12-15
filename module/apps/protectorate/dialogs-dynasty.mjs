// module/apps/protectorate/dialogs-dynasty.mjs
// Модальные редакторы подглавы «Династия и Наследие»:
// досье Дома, вехи Наследия (с пресетами), родословная и сокровищница фамильных реликвий.

import {
  DYNASTY_RENOWN, DYNASTY_CREEDS, DYNASTY_LEGACY_KINDS, DYNASTY_LEGACY_PRESETS,
  LINEAGE_STATUSES, HEIRLOOM_CATEGORIES, HEIRLOOM_STATUSES
} from "../../constants/protectorate.mjs";
import { esc } from "../sector-ix.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { NS, clamp, rid } from "./state.mjs";
import { getProtectorateState, saveProtectorateState } from "./store.mjs";

const domRoot = (h) => (h instanceof HTMLElement ? h : (h?.[0] ?? h));

function wireImagePicker(root, btnSel, inputName) {
  const btn = root?.querySelector?.(btnSel);
  const inp = root?.querySelector?.(`[name="${inputName}"]`);
  if (!btn || !inp) return;
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    const FP = foundry?.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    if (!FP) return;
    new FP({
      type: "image",
      current: inp.value || "",
      callback: (path) => { inp.value = path; }
    }).browse();
  });
}

/** 1. Редактор досье, хроники, пути и тайн Династии. */
export function openDynastyProfileDialog({ onSave = null } = {}) {
  const st = getProtectorateState();
  const d = st.dynasty || {};
  const dynName = game.settings.get(NS, "playerDynasty") || "";
  const motto = game.settings.get(NS, "dynastyMotto") || "";

  const renownOpts = Object.values(DYNASTY_RENOWN).map(r =>
    `<option value="${esc(r.key)}" ${(d.renown || "respected") === r.key ? "selected" : ""}>${esc(r.label)}</option>`).join("");
  const creedOpts = Object.values(DYNASTY_CREEDS).map(c =>
    `<option value="${esc(c.key)}" ${(d.creed || "none") === c.key ? "selected" : ""}>${esc(c.label)}</option>`).join("");

  const content = `<div class="ss-gen px-lore-dlg">
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Имя Династии</span>
        <input type="text" name="name" value="${esc(dynName)}" placeholder="Напр.: Фон Валанциус"/>
      </label>
      <label class="ss-gen-field"><span>Девиз Дома</span>
        <input type="text" name="motto" value="${esc(motto)}" placeholder="Per Aspera Ad Astra"/>
      </label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Слава и вес в секторе</span><select name="renown">${renownOpts}</select></label>
      <label class="ss-gen-field"><span>Путь / Этос Династии</span><select name="creed">${creedOpts}</select></label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Эпоха / год основания</span>
        <input type="text" name="founded" value="${esc(d.founded || "")}" placeholder="Напр.: 412.M38 · После Отступничества"/>
      </label>
      <label class="ss-gen-field"><span>Родовой мир / Гнездо дома</span>
        <input type="text" name="homeworld" value="${esc(d.homeworld || "")}" placeholder="Даргонус, Сцинтилла или Флотское происхождение"/>
      </label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Основатель Династии</span>
        <input type="text" name="founder" value="${esc(d.founder || "")}" placeholder="Имя первого Лорд-Капитана"/>
      </label>
      <label class="ss-gen-field"><span>Нынешний Лорд-Капитан</span>
        <input type="text" name="currentHead" value="${esc(d.currentHead || "")}" placeholder="Правящий Вольный Торговец"/>
      </label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Наследник / Преемник</span>
        <input type="text" name="heir" value="${esc(d.heir || "")}" placeholder="Имя или «Линия оспаривается»"/>
      </label>
      <label class="ss-gen-field"><span>Родовой Флагман</span>
        <input type="text" name="flagship" value="${esc(d.flagship || "")}" placeholder="Название и класс корабля"/>
      </label>
    </div>
    <label class="ss-gen-field"><span>Хроника и происхождение Дома (видят игроки)</span>
      <textarea name="history" rows="5" placeholder="Расскажите о возвышении Династии, старых войнах, источниках богатства и судьбе Патента…">${esc(d.history || "")}</textarea>
    </label>
    <label class="ss-gen-field is-gm-fld"><span><i class="fa-solid fa-eye-slash"></i> Скрытые тайны Дома (только ГМ)</span>
      <textarea name="gmSecrets" rows="3" placeholder="Скрытые сделки предков, скелеты в склепах, настоящая цена Патента…">${esc(d.gmSecrets || "")}</textarea>
    </label>
  </div>`;

  new WhDialog({
    title: "Досье и Наследие Династии",
    content,
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-crown"></i>',
        label: "Сохранить досье",
        callback: async (html) => {
          const root = domRoot(html);
          const q = (n) => root?.querySelector?.(`[name="${n}"]`);
          await game.settings.set(NS, "playerDynasty", (q("name")?.value || "").trim());
          await game.settings.set(NS, "dynastyMotto", (q("motto")?.value || "").trim());
          const next = getProtectorateState();
          next.dynasty = {
            ...next.dynasty,
            renown: q("renown")?.value || "respected",
            creed: q("creed")?.value || "none",
            founded: (q("founded")?.value || "").trim(),
            homeworld: (q("homeworld")?.value || "").trim(),
            founder: (q("founder")?.value || "").trim(),
            currentHead: (q("currentHead")?.value || "").trim(),
            heir: (q("heir")?.value || "").trim(),
            flagship: (q("flagship")?.value || "").trim(),
            history: (q("history")?.value || "").trim(),
            gmSecrets: (q("gmSecrets")?.value || "").trim()
          };
          await saveProtectorateState(next);
          if (typeof onSave === "function") onSave();
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 600, classes: ["warhammer-dbc", "wh-sx-dlg", "wh-px-lore-dlg"] }).render(true);
}

/** 2. Редактор вехи / черты Наследия Дома (с быстрыми пресетами). */
export function openDynastyLegacyDialog(entry = null, { onSave = null } = {}) {
  const isEdit = !!entry;
  const leg = entry || {
    id: "", kind: "origin", title: "", era: "", desc: "", gmNote: "", active: true,
    pfMod: 0, orderDrift: 0, defBonus: 0, surveyBonus: 0, scrutiny: 0, raidRisk: 0
  };
  const kindOpts = Object.values(DYNASTY_LEGACY_KINDS).map(k =>
    `<option value="${esc(k.key)}" ${(leg.kind || "origin") === k.key ? "selected" : ""}>${esc(k.label)}</option>`).join("");
  const presetOpts = DYNASTY_LEGACY_PRESETS.map(p =>
    `<option value="${esc(p.key)}">${esc(p.label)}</option>`).join("");

  const hasFx = !!(leg.pfMod || leg.orderDrift || leg.defBonus || leg.surveyBonus || leg.scrutiny || leg.raidRisk);

  const content = `<div class="ss-gen px-lore-dlg">
    ${!isEdit ? `<label class="ss-gen-field"><span>Быстрый шаблон Наследия (необязательно)</span>
      <select name="preset">${presetOpts}</select>
    </label>` : ""}
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Название вехи / черты</span>
        <input type="text" name="title" value="${esc(leg.title || "")}" placeholder="Напр.: Кровь Первооткрывателей"/>
      </label>
      <label class="ss-gen-field"><span>Категория</span><select name="kind">${kindOpts}</select></label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Эпоха / Датировка</span>
        <input type="text" name="era" value="${esc(leg.era || "")}" placeholder="M37, Цикл #4, Эпоха основания…"/>
      </label>
      <label class="sx-check" style="align-self:end;padding-bottom:6px"><input type="checkbox" name="active" ${leg.active !== false ? "checked" : ""}/> Активно влияет на Дом</label>
    </div>
    <label class="ss-gen-field"><span>Описание Наследия (видят игроки)</span>
      <textarea name="desc" rows="4" placeholder="Как это событие или традиция сформировало Династию…">${esc(leg.desc || "")}</textarea>
    </label>
    <details class="px-fold" ${hasFx ? "open" : ""}>
      <summary><i class="fa-solid fa-sliders"></i> Стратегические модификаторы (необязательно)</summary>
      <div class="px-dlg-row3">
        <label class="ss-gen-field"><span>±ФП</span><input type="number" name="pfMod" min="-10" max="10" value="${Number(leg.pfMod) || 0}"/></label>
        <label class="ss-gen-field"><span>±Порядок / цикл</span><input type="number" name="orderDrift" min="-10" max="10" value="${Number(leg.orderDrift) || 0}"/></label>
        <label class="ss-gen-field"><span>±Оборона миров</span><input type="number" name="defBonus" min="-30" max="30" value="${Number(leg.defBonus) || 0}"/></label>
      </div>
      <div class="px-dlg-row3">
        <label class="ss-gen-field"><span>±Разведка</span><input type="number" name="surveyBonus" min="-20" max="30" value="${Number(leg.surveyBonus) || 0}"/></label>
        <label class="ss-gen-field"><span>Внимание Ордосов</span><input type="number" name="scrutiny" min="0" max="5" value="${Number(leg.scrutiny) || 0}"/></label>
        <label class="ss-gen-field"><span>Риск налётов</span><input type="number" name="raidRisk" min="0" max="5" value="${Number(leg.raidRisk) || 0}"/></label>
      </div>
    </details>
    <label class="ss-gen-field is-gm-fld"><span><i class="fa-solid fa-eye-slash"></i> Скрытая заметка ГМа</span>
      <textarea name="gmNote" rows="2" placeholder="Истинная подоплёка или будущий сюжетный крючок…">${esc(leg.gmNote || "")}</textarea>
    </label>
  </div>`;

  new WhDialog({
    title: isEdit ? `Править Наследие — ${leg.title}` : "Новая веха Наследия Династии",
    content,
    render: (html) => {
      const root = domRoot(html);
      const pSel = root?.querySelector?.('[name="preset"]');
      if (!pSel) return;
      pSel.addEventListener("change", () => {
        const p = DYNASTY_LEGACY_PRESETS.find(x => x.key === pSel.value);
        if (!p || p.key === "custom") return;
        const setV = (n, v) => { const el = root.querySelector(`[name="${n}"]`); if (el) el.value = String(v ?? ""); };
        setV("kind", p.kind);
        setV("title", p.title);
        setV("era", p.era);
        setV("desc", p.desc);
        setV("pfMod", p.pfMod);
        setV("orderDrift", p.orderDrift);
        setV("defBonus", p.defBonus);
        setV("surveyBonus", p.surveyBonus);
        setV("scrutiny", p.scrutiny);
        setV("raidRisk", p.raidRisk);
      });
    },
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-scroll"></i>',
        label: isEdit ? "Сохранить" : "Вписать Наследие",
        callback: async (html) => {
          const root = domRoot(html);
          const q = (n) => root?.querySelector?.(`[name="${n}"]`);
          const title = (q("title")?.value || "").trim();
          if (!title) { ui.notifications?.warn("Введите название вехи Наследия."); return; }
          const st = getProtectorateState();
          const item = {
            id: leg.id || rid(),
            kind: q("kind")?.value || "origin",
            title,
            era: (q("era")?.value || "").trim(),
            desc: (q("desc")?.value || "").trim(),
            gmNote: (q("gmNote")?.value || "").trim(),
            active: !!q("active")?.checked,
            pfMod: clamp(Math.round(Number(q("pfMod")?.value) || 0), -10, 10),
            orderDrift: clamp(Math.round(Number(q("orderDrift")?.value) || 0), -10, 10),
            defBonus: clamp(Math.round(Number(q("defBonus")?.value) || 0), -30, 30),
            surveyBonus: clamp(Math.round(Number(q("surveyBonus")?.value) || 0), -20, 30),
            scrutiny: clamp(Math.round(Number(q("scrutiny")?.value) || 0), 0, 5),
            raidRisk: clamp(Math.round(Number(q("raidRisk")?.value) || 0), 0, 5)
          };
          const list = Array.isArray(st.dynasty.legacies) ? [...st.dynasty.legacies] : [];
          const idx = list.findIndex(x => x.id === item.id);
          if (idx >= 0) list[idx] = item; else list.push(item);
          st.dynasty.legacies = list;
          await saveProtectorateState(st);
          if (typeof onSave === "function") onSave(item);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 580, classes: ["warhammer-dbc", "wh-sx-dlg", "wh-px-lore-dlg"] }).render(true);
}

/** 3. Редактор персоны в Родословной (Линии Крови). */
export function openDynastyLineageDialog(entry = null, { onSave = null } = {}) {
  const isEdit = !!entry;
  const m = entry || { id: "", name: "", title: "", epithet: "", years: "", status: "deceased", img: "", note: "", gmNote: "" };
  const statusOpts = Object.values(LINEAGE_STATUSES).map(s =>
    `<option value="${esc(s.key)}" ${(m.status || "deceased") === s.key ? "selected" : ""}>${esc(s.label)}</option>`).join("");

  const content = `<div class="ss-gen px-lore-dlg">
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Имя</span>
        <input type="text" name="name" value="${esc(m.name || "")}" placeholder="Напр.: Теодора фон Валанциус"/>
      </label>
      <label class="ss-gen-field"><span>Прозвище / Эпитет</span>
        <input type="text" name="epithet" value="${esc(m.epithet || "")}" placeholder="«Звезда Фронтира»"/>
      </label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Титул / Роль в Доме</span>
        <input type="text" name="title" value="${esc(m.title || "")}" placeholder="I Лорд-Капитан, Регент, Наследник…"/>
      </label>
      <label class="ss-gen-field"><span>Статус</span><select name="status">${statusOpts}</select></label>
    </div>
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Годы правления / жизни</span>
        <input type="text" name="years" value="${esc(m.years || "")}" placeholder="Напр.: 640–782.M41"/>
      </label>
      <label class="ss-gen-field"><span>Портрет (необязательно)</span>
        <div class="px-img-pick">
          <input type="text" name="img" value="${esc(m.img || "")}" placeholder="Путь к изображению…"/>
          <button type="button" class="px-pick-btn" data-tooltip="Выбрать файл"><i class="fa-solid fa-folder-open"></i></button>
        </div>
      </label>
    </div>
    <label class="ss-gen-field"><span>Деяния и след в истории Дома</span>
      <textarea name="note" rows="4" placeholder="Чем прославился или опозорился этот представитель Династии…">${esc(m.note || "")}</textarea>
    </label>
    <label class="ss-gen-field is-gm-fld"><span><i class="fa-solid fa-eye-slash"></i> Заметка ГМа</span>
      <textarea name="gmNote" rows="2" placeholder="Тайна гибели, скрытые потомки, заговор…">${esc(m.gmNote || "")}</textarea>
    </label>
  </div>`;

  new WhDialog({
    title: isEdit ? `Родословная — ${m.name}` : "Новый представитель в Родословной",
    content,
    render: (html) => wireImagePicker(domRoot(html), ".px-pick-btn", "img"),
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-crown"></i>',
        label: isEdit ? "Сохранить" : "Добавить",
        callback: async (html) => {
          const root = domRoot(html);
          const q = (n) => root?.querySelector?.(`[name="${n}"]`);
          const name = (q("name")?.value || "").trim();
          if (!name) { ui.notifications?.warn("Введите имя представителя Династии."); return; }
          const st = getProtectorateState();
          const item = {
            id: m.id || rid(),
            name,
            title: (q("title")?.value || "").trim(),
            epithet: (q("epithet")?.value || "").trim(),
            years: (q("years")?.value || "").trim(),
            status: q("status")?.value || "deceased",
            img: (q("img")?.value || "").trim(),
            note: (q("note")?.value || "").trim(),
            gmNote: (q("gmNote")?.value || "").trim()
          };
          const list = Array.isArray(st.dynasty.lineage) ? [...st.dynasty.lineage] : [];
          const idx = list.findIndex(x => x.id === item.id);
          if (idx >= 0) list[idx] = item; else list.push(item);
          st.dynasty.lineage = list;
          await saveProtectorateState(st);
          if (typeof onSave === "function") onSave(item);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 560, classes: ["warhammer-dbc", "wh-sx-dlg", "wh-px-lore-dlg"] }).render(true);
}

/** 4. Редактор фамильной Реликвии / Регалии Дома. */
export function openDynastyHeirloomDialog(entry = null, { onSave = null } = {}) {
  const isEdit = !!entry;
  const hr = entry || { id: "", name: "", category: "relic", status: "held", holder: "", img: "", pfMod: 0, desc: "", gmNote: "" };
  const catOpts = Object.values(HEIRLOOM_CATEGORIES).map(c =>
    `<option value="${esc(c.key)}" ${(hr.category || "relic") === c.key ? "selected" : ""}>${esc(c.label)}</option>`).join("");
  const stOpts = Object.values(HEIRLOOM_STATUSES).map(s =>
    `<option value="${esc(s.key)}" ${(hr.status || "held") === s.key ? "selected" : ""}>${esc(s.label)}</option>`).join("");

  const content = `<div class="ss-gen px-lore-dlg">
    <div class="px-dlg-row">
      <label class="ss-gen-field"><span>Название реликвии / регалии</span>
        <input type="text" name="name" value="${esc(hr.name || "")}" placeholder="Напр.: Перстень-печать Основателя"/>
      </label>
      <label class="ss-gen-field"><span>Категория</span><select name="category">${catOpts}</select></label>
    </div>
    <div class="px-dlg-row3">
      <label class="ss-gen-field"><span>Статус</span><select name="status">${stOpts}</select></label>
      <label class="ss-gen-field"><span>Хранитель / Место</span>
        <input type="text" name="holder" value="${esc(hr.holder || "")}" placeholder="Хранилище флагмана, Лорд-Капитан…"/>
      </label>
      <label class="ss-gen-field"><span>±ФП (престиж)</span>
        <input type="number" name="pfMod" min="-5" max="10" value="${Number(hr.pfMod) || 0}"/>
      </label>
    </div>
    <label class="ss-gen-field"><span>Изображение / Иконка (необязательно)</span>
      <div class="px-img-pick">
        <input type="text" name="img" value="${esc(hr.img || "")}" placeholder="Путь к иконке…"/>
        <button type="button" class="px-pick-btn" data-tooltip="Выбрать файл"><i class="fa-solid fa-folder-open"></i></button>
      </div>
    </label>
    <label class="ss-gen-field"><span>Описание и легенда (видят игроки)</span>
      <textarea name="desc" rows="4" placeholder="История происхождения, репутация и особенности реликвии…">${esc(hr.desc || "")}</textarea>
    </label>
    <label class="ss-gen-field is-gm-fld"><span><i class="fa-solid fa-eye-slash"></i> Скрытые свойства / заметка ГМа</span>
      <textarea name="gmNote" rows="2" placeholder="Скрытые археотех-функции, проклятие или охотники за реликвией…">${esc(hr.gmNote || "")}</textarea>
    </label>
  </div>`;

  new WhDialog({
    title: isEdit ? `Реликвия Дома — ${hr.name}` : "Новая фамильная реликвия / регалия",
    content,
    render: (html) => wireImagePicker(domRoot(html), ".px-pick-btn", "img"),
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-gem"></i>',
        label: isEdit ? "Сохранить" : "Внести в сокровищницу",
        callback: async (html) => {
          const root = domRoot(html);
          const q = (n) => root?.querySelector?.(`[name="${n}"]`);
          const name = (q("name")?.value || "").trim();
          if (!name) { ui.notifications?.warn("Введите название реликвии."); return; }
          const st = getProtectorateState();
          const item = {
            id: hr.id || rid(),
            name,
            category: q("category")?.value || "relic",
            status: q("status")?.value || "held",
            holder: (q("holder")?.value || "").trim(),
            img: (q("img")?.value || "").trim(),
            pfMod: clamp(Math.round(Number(q("pfMod")?.value) || 0), -5, 10),
            desc: (q("desc")?.value || "").trim(),
            gmNote: (q("gmNote")?.value || "").trim()
          };
          const list = Array.isArray(st.dynasty.heirlooms) ? [...st.dynasty.heirlooms] : [];
          const idx = list.findIndex(x => x.id === item.id);
          if (idx >= 0) list[idx] = item; else list.push(item);
          st.dynasty.heirlooms = list;
          await saveProtectorateState(st);
          if (typeof onSave === "function") onSave(item);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 560, classes: ["warhammer-dbc", "wh-sx-dlg", "wh-px-lore-dlg"] }).render(true);
}
