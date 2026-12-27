// module/apps/library-browser.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Общий браузер библиотек компендиумов (Псайкана, Техночудеса, Корабельные
//  узлы, Снаряжение/Черты техники, Болезни, Химия и т.д.) в 7-темном
//  Реликварии со сплит-панелью досье, живым поиском и поддержкой onPick.
// ════════════════════════════════════════════════════════════════════════════

import { Dialog, centerPicker, pickerPos } from "../sheets/character/shared.mjs";
import { gearNameRu } from "../constants/gear-localization.mjs";
import { packDocs } from "../helpers/pack-cache.mjs";
import { esc } from "../helpers/html.mjs";
import { isHouseruleDocAllowed } from "../helpers/houserules.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { resolveSheetItemIcon } from "../helpers/hud-icons.mjs";

const DISEASE_TYPE_LABELS = { common: "Обычная", artificial: "Искусственная", warp: "Варп" };
const DISEASE_SEV_LABELS = { light: "Лёгкая", severe: "Тяжёлая", deadly: "Смертельная" };
const DISEASE_GOD_LABELS = { nurgle: "Нургл", tzeentch: "Тзинч", slaanesh: "Слаанеш", khorne: "Кхорн", other: "Иное" };
const VEH_GEAR_CAT_LABELS = {
  general: "Общее", dreadnought: "Дредноут", throne: "Книга Трона",
  aeldari: "Аэльдари", drukhari: "Друкхари", harlequin: "Арлекины",
  exodite: "Экзодиты", daemonShell: "Дем. оболочка", necron: "Некроны"
};
const BOOK_SHORT_LABELS = { machines: "Техника", "aeldari-tech": "Аэльдари", throne: "Книга Трона", necrons: "Liber Aeternum", houserules: "Хоумрул" };
const COMP_KIND_LABELS = {
  hull: "Корпус", drive: "Двигатель", warp: "Варп-двигатель", gellar: "Поле Геллера",
  voidShield: "Пустотный щит", bridge: "Мостик", lifeSustainer: "Жизнеобеспечение", quarters: "Отсеки",
  augur: "Ауспик", weapon: "Орудие", hold: "Трюм", supplemental: "Улучшение"
};

export function itemDisplayName(name) {
  return gearNameRu(name);
}

function folderLabel(doc) {
  const names = [];
  let folder = doc.folder;
  const seen = new Set();
  while (folder && !seen.has(folder.id)) {
    seen.add(folder.id);
    names.unshift(folder.name);
    folder = folder.folder;
  }
  return names.join(" · ");
}

function descriptionOf(doc) {
  const s = doc.system || {};
  if (doc.type === "disease") {
    const lines = [];
    if (s.symptoms) lines.push(`Симптомы: ${s.symptoms}`);
    if (s.vectors) lines.push(`Векторы: ${s.vectors}`);
    if (s.incubation) lines.push(`Инкубация: ${s.incubation}`);
    if (s.cure) lines.push(`Излечение: ${s.cure}`);
    if (s.description) lines.push(s.description);
    if (lines.length) return lines.join("\n");
  }
  if (doc.type === "vehicleTrait" && s.benefit && s.description && s.benefit !== s.description) {
    return `${s.benefit}\n\n${s.description}`;
  }
  return s.benefit || s.description || s.notes || s.effect || "Описание не заполнено.";
}

function metaListOf(doc) {
  const s = doc.system || {};
  const values = [];
  if (doc.type === "talent" && s.tier) values.push(`Ур. ${s.tier}`);
  if (s.prRequired) values.push(`PR ${s.prRequired}`);
  if (s.requirement && !/^(нет|none|—|-)$/i.test(String(s.requirement).trim())) values.push(s.requirement);
  if (doc.type === "component") {
    if (COMP_KIND_LABELS[s.kind]) values.push(COMP_KIND_LABELS[s.kind]);
    if (Number(s.power)) values.push(`Энергия ${s.power}`);
    if (Number(s.space)) values.push(`Место ${s.space}`);
  }
  if (doc.type === "disease") {
    if (DISEASE_TYPE_LABELS[s.diseaseType]) values.push(DISEASE_TYPE_LABELS[s.diseaseType]);
    if (DISEASE_SEV_LABELS[s.severity]) values.push(DISEASE_SEV_LABELS[s.severity]);
    if (DISEASE_GOD_LABELS[s.god]) values.push(DISEASE_GOD_LABELS[s.god]);
    if (s.poxFamily) values.push("Поксы");
  }
  if (doc.type === "vehicleGear") {
    if (VEH_GEAR_CAT_LABELS[s.category]) values.push(VEH_GEAR_CAT_LABELS[s.category]);
    if (s.compatible) values.push(s.compatible);
    const av = Number(s.availability);
    if (Number.isFinite(av)) values.push(`R ${av > 0 ? `+${av}` : av}`);
  }
  if (doc.type === "vehicleTrait") {
    if (BOOK_SHORT_LABELS[s.book]) values.push(BOOK_SHORT_LABELS[s.book]);
    if (s.ratingLabel) values.push(`(${s.ratingLabel})`);
    else if (s.hasRating) values.push(s.hasRating3 ? "(X/Y/Z)" : s.hasRating2 ? "(X/Y)" : "(X)");
  }
  return values;
}

function badgesOf(doc) {
  const s = doc.system || {};
  const pills = [];
  if (s.fanmade) pills.push(`<span class="pick-tag pick-tag-fan" data-tooltip="Авторская запись (В)">(В)</span>`);
  if (s.houserule) pills.push(`<span class="pick-tag pick-tag-hr" data-tooltip="Контент хоумрула">Хоумрул</span>`);
  return pills.join("");
}

function buildLibDossier(entry, { actorName, onPick, pickLabel }) {
  if (!entry) {
    return `<div class="lb-detail-empty"><i class="fa-solid fa-book-open"></i><b>Выберите запись из каталога</b><small>Здесь отображается полное описание, требования и кнопка выдачи.</small></div>`;
  }
  const { doc, label, name, iconSrc, metaArr, id } = entry;
  const s = doc.system || {};
  const stats = [];
  if (s.discipline) stats.push(["Дисциплина", s.discipline]);
  if (s.action) stats.push(["Действие", s.action]);
  if (s.range) stats.push(["Дальность", s.range]);
  if (s.sustained) stats.push(["Поддержание", String(s.sustained)]);
  if (s.prRequired) stats.push(["Порог PR", String(s.prRequired)]);
  if (s.xpCost || s.cost) stats.push(["Цена XP", String(s.xpCost || s.cost)]);
  if (doc.type === "component") {
    if (COMP_KIND_LABELS[s.kind]) stats.push(["Тип узла", COMP_KIND_LABELS[s.kind]]);
    if (s.power != null) stats.push(["Энергия", String(s.power)]);
    if (s.space != null) stats.push(["Место", String(s.space)]);
    if (s.sp != null) stats.push(["Очки корабля", String(s.sp)]);
  }
  if (s.availability != null && Number.isFinite(Number(s.availability))) {
    const av = Number(s.availability);
    stats.push(["Редкость", `R ${av > 0 ? `+${av}` : av}`]);
  }
  if (!stats.length && metaArr.length) {
    metaArr.slice(0, 4).forEach((m, i) => stats.push([i === 0 ? "Параметр" : "Деталь", m]));
  }
  const showAlt = name.toLowerCase() !== String(doc.name || "").trim().toLowerCase();
  const ctaText = typeof onPick === "function" ? (pickLabel || "Выбрать") : `Добавить на лист «${actorName}»`;

  return `<div class="lb-dos">
    <header class="lb-dos-head">
      <div class="lb-dos-ico"><img src="${esc(iconSrc)}" alt=""/></div>
      <div class="lb-dos-title">
        <div class="lb-dos-crumb">${esc(label)}</div>
        <h3>${esc(name)}</h3>
        ${showAlt ? `<div class="lb-dos-sub">${esc(doc.name)}</div>` : ""}
      </div>
    </header>
    ${stats.length ? `<div class="lb-dos-stats">${stats.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>` : ""}
    <div class="lb-dos-body">${esc(descriptionOf(doc)).replace(/\n/g, "<br>")}</div>
    <footer class="lb-dos-foot">
      <button type="button" class="lb-dos-cta" data-add="${esc(id)}"><i class="fa-solid fa-plus"></i> ${esc(ctaText)}</button>
    </footer>
  </div>`;
}

/**
 * Открывает библиотеку и копирует выбранные Item-документы на актора (или в onPick).
 * filter получает документ; prepare получает plain object перед созданием.
 */
export async function openLibraryBrowser(actor, {
  title = "Библиотека",
  packs = [],
  filter = null,
  groupBy = null,
  prepare = null,
  custom = null,
  onPick = null,
  pickLabel = "+ Выбрать",
  includeDisabledHouserules = false,
  empty = "В этой библиотеке пока нет доступных записей."
} = {}) {
  const [, loadedPacks] = await Promise.all([
    ensureStyle("libraries"),
    Promise.all(packs.map(async collection => {
      const pack = game.packs.get(collection);
      if (!pack) {
        console.warn(`Warhammer DBC | Библиотека не найдена: ${collection}`);
        return null;
      }
      return { collection, docs: await packDocs(pack.collection) };
    }))
  ]);
  const documents = [];
  for (const entry of loadedPacks) {
    if (!entry) continue;
    for (const doc of entry.docs) {
      if (!includeDisabledHouserules && !isHouseruleDocAllowed(doc)) continue;
      if (!filter || filter(doc)) documents.push({ doc, pack: entry.collection });
    }
  }

  const groups = new Map();
  const byId = new Map();
  for (const raw of documents) {
    const { doc, pack } = raw;
    const label = groupBy?.(doc) || folderLabel(doc) || doc.system?.discipline || doc.system?.powerKind || "Библиотека";
    const id = `${pack}|${doc.id}`;
    const name = itemDisplayName(doc.name);
    const iconSrc = resolveSheetItemIcon(doc, { folderHint: label });
    const metaArr = metaListOf(doc);
    const meta = metaArr.join(" · ");
    const searchStr = `${doc.name} ${name} ${label} ${meta} ${doc.system?.compatible || ""}`.toLocaleLowerCase("ru").replace(/ё/g, "е");
    const entry = { id, doc, pack, label, name, iconSrc, metaArr, meta, badges: badgesOf(doc), searchStr };
    byId.set(id, entry);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(entry);
  }
  const ordered = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru"));
  for (const [, entries] of ordered) entries.sort((a, b) => a.name.localeCompare(b.name, "ru"));

  const firstEntry = ordered[0]?.[1]?.[0] || null;
  let selectedId = firstEntry?.id || "";

  const body = ordered.map(([label, entries], gIdx) => {
    const openFirst = gIdx === 0;
    return `<section class="pick-group">
      <button type="button" class="pick-group-head" data-group-toggle aria-expanded="${String(openFirst)}">${esc(label)}<span class="pick-count">${entries.length}</span></button>
      <div class="pick-group-body${openFirst ? "" : " pick-hidden"}">${entries.map(e => `
        <article class="pick-row${e.id === selectedId ? " is-sel" : ""}" data-entry="${esc(e.id)}" data-search="${esc(e.searchStr)}">
          <div class="pick-head">
            <img class="pick-ico" src="${esc(e.iconSrc)}" alt="" loading="lazy"/>
            <span class="pick-name" data-tooltip="${esc(e.doc.name)}">${esc(e.name)}</span>
            ${e.badges}
            ${e.meta ? `<span class="pick-req">${esc(e.meta)}</span>` : ""}
            <button type="button" class="pick-add" data-add="${esc(e.id)}" data-tooltip="${esc(typeof onPick === "function" ? pickLabel : `Добавить: ${e.name}`)}"><i class="fa-solid fa-plus"></i></button>
          </div>
        </article>`).join("")}</div>
    </section>`;
  }).join("");

  const groupOptions = ordered.length > 1
    ? `<select class="pick-grp" aria-label="Раздел"><option value="">Все разделы (${documents.length})</option>${ordered.map(([l, arr]) => `<option value="${esc(l)}">${esc(l)} (${arr.length})</option>`).join("")}</select>`
    : "";

  const content = `<div class="wh-item-picker wh-library-browser lb-shell lb-two-col">
    <section class="lb-center">
      <div class="pick-top lb-toolbar">
        <div class="lb-search-wrap"><i class="fa-solid fa-magnifying-glass"></i><input type="search" class="pick-search lb-search" placeholder="Поиск по названию, тегу или параметрам…" autocomplete="off"/></div>
        ${groupOptions}
        ${custom ? `<button type="button" class="pick-custom" data-custom><i class="fa-solid fa-pen"></i> ${esc(custom.label || "Создать своё")}</button>` : ""}
      </div>
      <div class="pick-list lb-list">${body || `<div class="pick-library-empty"><i class="fa-solid fa-book-open"></i><p>${esc(empty)}</p></div>`}</div>
    </section>
    <aside class="lb-detail" aria-label="Досье записи"></aside>
  </div>`;

  const dialog = new Dialog({
    title,
    content,
    buttons: {},
    render: html => {
      centerPicker(html);
      const root = html instanceof HTMLElement ? html : html?.[0];
      if (!root) return;
      const detailEl = root.querySelector(".lb-detail");
      const searchEl = root.querySelector(".pick-search");
      const grpEl = root.querySelector(".pick-grp");

      const updateDetail = () => {
        if (!detailEl) return;
        const dossier = buildLibDossier(byId.get(selectedId) || null, {
          actorName: actor?.name || "персонажа",
          onPick,
          pickLabel
        });
        detailEl.innerHTML = dossier;
      };

      const applyFilters = () => {
        const query = String(searchEl?.value || "").trim().toLocaleLowerCase("ru").replace(/ё/g, "е");
        const words = query.split(/\s+/).filter(Boolean);
        const grpVal = String(grpEl?.value || "");
        root.querySelectorAll(".pick-group").forEach(group => {
          const gLabel = group.querySelector("[data-group-toggle]")?.childNodes?.[0]?.textContent?.trim() || "";
          const grpMatch = !grpVal || gLabel === grpVal;
          let visible = false;
          group.querySelectorAll(".pick-row").forEach(row => {
            const hay = (row.dataset.search || "").replace(/ё/g, "е");
            const ok = grpMatch && (!words.length || words.every(w => hay.includes(w)));
            row.hidden = !ok;
            if (ok) visible = true;
          });
          group.hidden = !visible;
          if (words.length || grpVal) {
            group.querySelector(".pick-group-body")?.classList.toggle("pick-hidden", !visible);
            group.querySelector("[data-group-toggle]")?.setAttribute("aria-expanded", String(visible));
          }
        });
      };

      const commitAdd = async (id, button) => {
        if (!id || button?.disabled) return;
        const entry = byId.get(id);
        if (!entry) return;
        if (button) button.disabled = true;
        try {
          if (typeof onPick === "function") {
            await onPick(entry.doc);
          } else if (actor) {
            const data = entry.doc.toObject();
            delete data._id;
            delete data.folder;
            delete data.sort;
            if (prepare) {
              const prepRes = await prepare(data, entry.doc);
              if (prepRes === false) return;
            }
            const [created] = await actor.createEmbeddedDocuments("Item", [data]);
            ui.notifications.info(`${entry.name} — добавлено на лист «${actor.name}».`);
            if (created && !actor.sheet?.rendered) actor.sheet?.render(true);
          }
          root.querySelector(`.pick-row[data-entry="${CSS.escape(id)}"]`)?.classList.add("just-added");
        } catch (error) {
          console.error("Warhammer DBC | library browser", error);
          ui.notifications.error("Не удалось добавить предмет из библиотеки.");
        } finally {
          if (button) button.disabled = false;
        }
      };

      searchEl?.addEventListener("input", applyFilters);
      grpEl?.addEventListener("change", applyFilters);

      root.addEventListener("click", ev => {
        const gBtn = ev.target?.closest?.("[data-group-toggle]");
        if (gBtn) {
          ev.preventDefault();
          const expanded = gBtn.getAttribute("aria-expanded") !== "true";
          gBtn.setAttribute("aria-expanded", String(expanded));
          gBtn.closest(".pick-group")?.querySelector(".pick-group-body")?.classList.toggle("pick-hidden", !expanded);
          return;
        }
        const addBtn = ev.target?.closest?.("[data-add]");
        if (addBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          commitAdd(addBtn.dataset.add, addBtn);
          return;
        }
        const customBtn = ev.target?.closest?.("[data-custom]");
        if (customBtn && custom && !customBtn.disabled) {
          ev.preventDefault();
          customBtn.disabled = true;
          Promise.resolve(typeof custom.data === "function" ? custom.data() : foundry.utils.deepClone(custom.data))
            .then(async data => {
              if (!data || !actor) return;
              const [created] = await actor.createEmbeddedDocuments("Item", [data]);
              dialog.close();
              created?.sheet?.render(true);
            })
            .catch(err => {
              console.error("Warhammer DBC | library browser custom", err);
              ui.notifications?.error("Не удалось создать пользовательский предмет.");
            })
            .finally(() => { customBtn.disabled = false; });
          return;
        }
        const row = ev.target?.closest?.(".pick-row[data-entry]");
        if (row) {
          selectedId = row.dataset.entry;
          root.querySelectorAll(".pick-row.is-sel").forEach(n => n.classList.remove("is-sel"));
          row.classList.add("is-sel");
          updateDetail();
        }
      });

      updateDetail();
    }
  }, {
    ...pickerPos(1040, 720),
    classes: ["dialog", "warhammer-dbc", "wh-cog", "wh-holo", "wh-item-picker-dialog", "wh-library-browser-dialog"],
    resizable: true
  });
  dialog.render(true);
  return dialog;
}
