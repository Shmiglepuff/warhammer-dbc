// Общий браузер предметов компендиев: поиск, группы, описания и копирование на актора.
import { Dialog, centerPicker, pickerPos } from "../sheets/character/shared.mjs";
import { gearNameRu } from "../constants/gear-localization.mjs";
import { packDocs } from "../helpers/pack-cache.mjs";
import { esc } from "../helpers/html.mjs";
import { isHouseruleDocAllowed } from "../helpers/houserules.mjs";
import { resolveSheetItemIcon } from "../helpers/hud-icons.mjs";

const DISEASE_TYPE_LABELS = {
  common: "Обычная",
  artificial: "Искусственная",
  warp: "Варп"
};
const DISEASE_SEV_LABELS = {
  light: "Лёгкая",
  severe: "Тяжёлая",
  deadly: "Смертельная"
};
const DISEASE_GOD_LABELS = {
  nurgle: "Нургл",
  tzeentch: "Тзинч",
  slaanesh: "Слаанеш",
  khorne: "Кхорн",
  other: "Иное"
};
const VEH_GEAR_CAT_LABELS = {
  general: "Общее",
  dreadnought: "Дредноут",
  throne: "Книга Трона",
  aeldari: "Аэльдари",
  drukhari: "Друкхари",
  harlequin: "Арлекины",
  exodite: "Экзодиты",
  daemonShell: "Дем. оболочка"
};
const BOOK_SHORT_LABELS = {
  machines: "Техника",
  "aeldari-tech": "Аэльдари",
  throne: "Книга Трона",
  houserules: "Хоумрул"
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

function metaOf(doc) {
  const s = doc.system || {};
  const values = [];
  if (doc.type === "talent" && s.tier) values.push(`Ур. ${s.tier}`);
  if (s.prRequired) values.push(`PR ${s.prRequired}`);
  if (s.requirement && !/^(нет|none|—|-)$/i.test(String(s.requirement).trim())) values.push(s.requirement);
  if (doc.type === "component") {
    const kind = { hull: "Корпус", drive: "Двигатель", warp: "Варп-двигатель", gellar: "Поле Геллера",
      voidShield: "Пустотный щит", bridge: "Мостик", lifeSustainer: "Жизнеобеспечение", quarters: "Отсеки",
      augur: "Ауспик", weapon: "Орудие", hold: "Трюм", supplemental: "Улучшение" }[s.kind];
    if (kind) values.push(kind);
    if (Number(s.power)) values.push(`Энергия ${s.power}`);
    if (Number(s.space)) values.push(`Место ${s.space}`);
  }
  if (doc.type === "disease") {
    const tLabel = DISEASE_TYPE_LABELS[s.diseaseType];
    if (tLabel) values.push(tLabel);
    if (DISEASE_SEV_LABELS[s.severity]) values.push(DISEASE_SEV_LABELS[s.severity]);
    if (DISEASE_GOD_LABELS[s.god]) values.push(DISEASE_GOD_LABELS[s.god]);
    if (s.poxFamily) values.push("Поксы");
  }
  if (doc.type === "vehicleGear") {
    const cat = VEH_GEAR_CAT_LABELS[s.category];
    if (cat) values.push(cat);
    if (s.compatible) values.push(s.compatible);
    const av = Number(s.availability);
    if (Number.isFinite(av)) values.push(`R ${av > 0 ? `+${av}` : av}`);
  }
  if (doc.type === "vehicleTrait") {
    const bk = BOOK_SHORT_LABELS[s.book];
    if (bk) values.push(bk);
    if (s.ratingLabel) values.push(`(${s.ratingLabel})`);
    else if (s.hasRating) values.push(s.hasRating3 ? "(X/Y/Z)" : s.hasRating2 ? "(X/Y)" : "(X)");
  }
  return values.join(" · ");
}

function badgesOf(doc) {
  const s = doc.system || {};
  const pills = [];
  if (s.fanmade) {
    pills.push(`<span class="pick-tag pick-tag-fan" data-tooltip="Авторская болезнь (В)">(В)</span>`);
  }
  if (s.houserule) {
    pills.push(`<span class="pick-tag pick-tag-hr" data-tooltip="Контент хоумрула">Хоумрул</span>`);
  }
  return pills.join("");
}

/**
 * Открывает библиотеку и копирует выбранные Item-документы на актора.
 * filter получает документ; prepare получает plain object перед созданием.
 */
export async function openLibraryBrowser(actor, {
  title = "Библиотека",
  packs = [],
  filter = null,
  groupBy = null,
  prepare = null,
  custom = null,
  includeDisabledHouserules = false,
  empty = "В этой библиотеке пока нет доступных записей."
} = {}) {
  const loadedPacks = await Promise.all(packs.map(async collection => {
    const pack = game.packs.get(collection);
    if (!pack) {
      console.warn(`Warhammer DBC | Библиотека не найдена: ${collection}`);
      return null;
    }
    return { collection, docs: await packDocs(pack.collection) };
  }));
  const documents = [];
  for (const entry of loadedPacks) {
    if (!entry) continue;
    for (const doc of entry.docs) {
      if (!includeDisabledHouserules && !isHouseruleDocAllowed(doc)) continue;
      if (!filter || filter(doc)) documents.push({ doc, pack: entry.collection });
    }
  }

  const groups = new Map();
  for (const entry of documents) {
    const { doc } = entry;
    const group = groupBy?.(doc) || folderLabel(doc) || doc.system?.discipline || doc.system?.powerKind || "Библиотека";
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(entry);
  }
  const ordered = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru"));
  for (const [, entries] of ordered) entries.sort((a, b) => itemDisplayName(a.doc.name).localeCompare(itemDisplayName(b.doc.name), "ru"));

  const body = ordered.map(([label, entries]) => `<section class="pick-group">
    <button type="button" class="pick-group-head" data-group-toggle aria-expanded="false">${esc(label)}<span class="pick-count">${entries.length}</span></button>
    <div class="pick-group-body pick-hidden">${entries.map(({ doc, pack }) => {
      const id = `${pack}|${doc.id}`;
      const name = itemDisplayName(doc.name);
      const iconSrc = resolveSheetItemIcon(doc, { folderHint: label });
      const meta = metaOf(doc);
      const badges = badgesOf(doc);
      const searchStr = `${doc.name} ${name} ${label} ${meta} ${doc.system?.compatible || ""}`.toLocaleLowerCase("ru");
      return `<article class="pick-row" data-entry="${esc(id)}" data-search="${esc(searchStr)}">
        <div class="pick-head">
          <button type="button" class="pick-exp" data-expand aria-label="Показать описание">▸</button>
          <img class="pick-ico" src="${esc(iconSrc)}" alt="" loading="lazy"/>
          <span class="pick-name" data-expand data-tooltip="${esc(doc.name)}">${esc(name)}</span>
          ${badges}
          ${meta ? `<span class="pick-req">${esc(meta)}</span>` : ""}
          <button type="button" class="pick-add" data-add="${esc(id)}" data-tooltip="Добавить: ${esc(name)}"><i class="fa-solid fa-plus"></i></button>
        </div>
        <div class="pick-desc pick-hidden">${esc(descriptionOf(doc)).replace(/\n/g, "<br>")}</div>
      </article>`;
    }).join("")}</div></section>`).join("");

  const content = `<div class="wh-item-picker wh-library-browser">
    <div class="pick-top"><input type="search" class="pick-search" placeholder="Название на русском или английском…" autocomplete="off"/>
      ${custom ? `<button type="button" class="pick-custom" data-custom><i class="fa-solid fa-pen"></i> ${esc(custom.label || "Создать своё")}</button>` : ""}</div>
    <div class="pick-list">${body || `<div class="pick-library-empty"><i class="fa-solid fa-book-open"></i><p>${esc(empty)}</p></div>`}</div>
  </div>`;

  const byId = new Map(documents.map(entry => [`${entry.pack}|${entry.doc.id}`, entry.doc]));
  const dialog = new Dialog({
    title,
    content,
    buttons: {},
    render: html => {
      centerPicker(html);
      const root = html instanceof HTMLElement ? html : html?.[0];
      if (!root) return;
      root.querySelector(".pick-search")?.addEventListener("input", ev => {
        const query = String(ev.currentTarget.value || "").trim().toLocaleLowerCase("ru");
        root.querySelectorAll(".pick-row").forEach(row => { row.hidden = !!query && !row.dataset.search.includes(query); });
        root.querySelectorAll(".pick-group").forEach(group => {
          const visible = [...group.querySelectorAll(".pick-row")].some(row => !row.hidden);
          group.hidden = !visible;
          group.querySelector(".pick-group-body")?.classList.toggle("pick-hidden", !query);
          group.querySelector("[data-group-toggle]")?.setAttribute("aria-expanded", String(!!query));
        });
      });
      root.querySelectorAll("[data-group-toggle]").forEach(btn => btn.addEventListener("click", ev => {
        ev.preventDefault();
        const button = ev.currentTarget;
        const expanded = button.getAttribute("aria-expanded") !== "true";
        button.setAttribute("aria-expanded", String(expanded));
        button.closest(".pick-group")?.querySelector(".pick-group-body")?.classList.toggle("pick-hidden", !expanded);
      }));
      root.querySelectorAll("[data-expand]").forEach(el => el.addEventListener("click", ev => {
        ev.preventDefault();
        const row = ev.currentTarget.closest(".pick-row");
        if (!row) return;
        const desc = row.querySelector(".pick-desc");
        const shown = desc?.classList.toggle("pick-hidden") === false;
        const exp = row.querySelector(".pick-exp");
        if (exp) exp.textContent = shown ? "▾" : "▸";
      }));
      root.querySelectorAll("[data-add]").forEach(btn => btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const button = ev.currentTarget;
        if (button.disabled) return;
        const source = byId.get(button.dataset.add);
        if (!source) return;
        button.disabled = true;
        try {
          const data = source.toObject();
          delete data._id;
          delete data.folder;
          delete data.sort;
          if (prepare) prepare(data, source);
          const [created] = await actor.createEmbeddedDocuments("Item", [data]);
          button.closest(".pick-row")?.classList.add("just-added");
          ui.notifications.info(`${itemDisplayName(source.name)} — добавлено на лист «${actor.name}».`);
          if (created && !actor.sheet?.rendered) actor.sheet?.render(true);
        } catch (error) {
          console.error("Warhammer DBC | library browser", error);
          ui.notifications.error("Не удалось добавить предмет из библиотеки.");
        } finally { button.disabled = false; }
      }));
      root.querySelectorAll("[data-custom]").forEach(btn => btn.addEventListener("click", async ev => {
        ev.preventDefault();
        const button = ev.currentTarget;
        if (!custom || button.disabled) return;
        button.disabled = true;
        try {
          const data = typeof custom.data === "function" ? await custom.data() : foundry.utils.deepClone(custom.data);
          if (!data) return;
          const [created] = await actor.createEmbeddedDocuments("Item", [data]);
          dialog.close();
          created?.sheet?.render(true);
        } catch (error) {
          console.error("Warhammer DBC | library browser custom", error);
          ui.notifications?.error("Не удалось создать пользовательский предмет.");
        } finally {
          button.disabled = false;
        }
      }));
    }
  }, {
    ...pickerPos(820, 700),
    classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-item-picker-dialog", "wh-library-browser-dialog"]
  });
  dialog.render(true);
  return dialog;
}
