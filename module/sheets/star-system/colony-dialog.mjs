// module/sheets/star-system/colony-dialog.mjs
// Диалоги управления небесными телами: заселение, экстракциумы, уничтожение цивилизации и развитие колонии.

import {
  XENOS_SPECIES, RESOURCE_TYPES, RESOURCE_ICONS, INHABITANTS,
  WORLD_CLASSES, colonizeUpdate, ruinUpdate, genImprovements, IMP_CATEGORIES
} from "../../constants/star-system.mjs";
import { esc } from "../../helpers/html.mjs";
import { resolveCelestialBodyIcon } from "../../helpers/hud-icons.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

export function colonyDevKey(s) {
  const map = {
    imperial: "imperium", mechanicus: "mechanicus", astartes: "astartes",
    rogueTrader: "rogueTrader", humans: "humans", xenos: "xenos", chaos: "chaos"
  };
  return map[s?.allegiance] || "imperium";
}

/** Заселить тело выбранной фракцией (любое доступное ей присутствие). */
export function openColonizeDialog(item) {
  const fopts = Object.entries(INHABITANTS)
    .filter(([k]) => !["uncharted", "uninhabited"].includes(k))
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const xopts = Object.entries(XENOS_SPECIES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const playerDyn = game.settings.get("warhammer-dbc", "playerDynasty") || "";
  const dynSet = new Set([playerDyn, ...(game.settings.get("warhammer-dbc", "dynasties") || [])].filter(Boolean));
  const dopts = `<option value="">— без династии —</option>`
    + [...dynSet].map(d => `<option value="${esc(d)}" ${d === playerDyn ? "selected" : ""}>${esc(d)}</option>`).join("");
  const wcopts = `<option value="">— авто (по фракции/жизни) —</option>`
    + Object.entries(WORLD_CLASSES).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const isPlanet = (item.system.bodyType || "planet") === "planet";
  const bodyArt = resolveCelestialBodyIcon(item);

  new Dialog({
    title: `Заселить: ${item.name}`,
    content: `<div class="ss-gen">
      <div class="ssx-gen-hero">
        <div class="ssx-gen-hero-orb"><img src="${esc(bodyArt)}" alt=""/></div>
        <div class="ssx-gen-hero-txt">
          <b>${esc(item.name)}</b>
          <small>Назначение фракции, династии и класса мира</small>
        </div>
      </div>
      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-users"></i>Параметры заселения</h4>
        <div class="ss-gen-cols two">
          <label class="ss-gen-field"><span>Фракция</span><select id="col-fac">${fopts}</select></label>
          <label class="ss-gen-field"><span>Вид ксеносов</span><select id="col-xeno">${xopts}</select></label>
          <label class="ss-gen-field ss-col-dyn" style="display:none; grid-column:1 / -1;"><span>Династия (ВТ)</span><select id="col-dyn">${dopts}</select></label>
          ${isPlanet ? `<label class="ss-gen-field ss-col-wc" style="grid-column:1 / -1;"><span>Класс мира</span><select id="col-wc">${wcopts}</select></label>` : ""}
        </div>
      </section>
      <p class="ss-gen-hint">Присутствие подбирается по фракции автоматически (у Друкхари, Стиксис и Азуриан колоний не бывает — будет опорная точка). Класс мира задаётся вручную только для имперских ветвей (Империум/Механикус/Астартес/Вольный Торговец). Оборона перегенерируется.</p>
    </div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-users"></i>', label: "Заселить",
        callback: async html => {
          const key = html.find("#col-fac").val();
          const sp = key === "xenos" ? html.find("#col-xeno").val() : "";
          const wc = html.find("#col-wc").val() || "";
          const upd = colonizeUpdate(key, sp, item.system, wc);
          if (key === "rogueTrader") upd["system.dynasty"] = html.find("#col-dyn").val() || "";
          await item.update(upd);
          ui.notifications.info(`«${item.name}» заселено: ${INHABITANTS[key]}.`);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok",
    render: html => {
      const impBranch = ["imperium", "mechanicus", "astartes", "rogueTrader"];
      const toggle = () => {
        const k = html.find("#col-fac").val();
        html.find(".ss-col-dyn").css("display", k === "rogueTrader" ? "" : "none");
        html.find(".ss-col-wc").css("display", impBranch.includes(k) ? "" : "none");
      };
      html.find("#col-fac").on("change", toggle);
      toggle();
    }
  }, { width: 450, classes: ["warhammer-dbc", "wh-holo", "ssx-builder-dlg"] }).render(true);
}

/** Мобильные Экстракциумы: какие добываемые ресурсы качать в доход протектората. */
export function openExtractiumDialog(item) {
  const base = item.system.resources || {};
  const impBonus = {};
  for (const imp of (item.system.improvements || [])) {
    for (const k in (imp.res || {})) impBonus[k] = (impBonus[k] || 0) + Number(imp.res[k] || 0);
  }
  const RAW = Object.entries(RESOURCE_TYPES).filter(([, d]) => d.cat === "raw").map(([k]) => k);
  const inst = Array.isArray(item.system.extractiums) ? item.system.extractiums : [];
  const avail = RAW.filter(k => (Number(base[k]) || 0) > 0 || impBonus[k]);
  if (!avail.length) {
    ui.notifications.info(`«${item.name}»: нет добываемых ресурсов.`);
    return;
  }
  const rows = avail.map(k => {
    const v = (Number(base[k]) || 0) + (impBonus[k] || 0);
    return `<label class="ss-extr-row"><input type="checkbox" class="ss-extr-cb" data-res="${esc(k)}" ${inst.includes(k) ? "checked" : ""}/>
      <img src="${esc(RESOURCE_ICONS[k])}"/> <span>${esc(RESOURCE_TYPES[k].label)}</span> <b>${v}</b></label>`;
  }).join("");

  new Dialog({
    title: `Мобильные Экстракциумы — ${item.name}`,
    content: `<div class="ss-extr-form"><p class="ss-gen-hint">Отмеченные ресурсы добываются Экстракциумом и идут в доход протектората.</p>${rows}</div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-gears"></i>', label: "Сохранить",
        callback: async html => {
          const next = [];
          html.find(".ss-extr-cb:checked").each((_, cb) => next.push(cb.dataset.res));
          await item.update({ "system.extractiums": next });
          ui.notifications.info(`«${item.name}»: Экстракциумы обновлены (${next.length}).`);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 390, classes: ["warhammer-dbc", "wh-holo", "ssx-builder-dlg"] }).render(true);
}

/** Уничтожить цивилизацию на теле → руины (если масштаб предполагает). */
export async function destroyCivilization(item) {
  const up = ruinUpdate(item.system);
  if (!up) {
    ui.notifications.warn("На этом объекте нет цивилизации, которую можно уничтожить.");
    return;
  }
  const ok = await Dialog.confirm({
    title: "Уничтожить цивилизацию",
    content: `<p>Уничтожить всё население и инфраструктуру на <b>${esc(item.name)}</b>? Объект превратится в руины. Действие необратимо.</p>`
  });
  if (ok) {
    await item.update(up);
    ui.notifications.info(`«${item.name}»: цивилизация уничтожена.`);
  }
}

/** Развитие колонии: улучшения, дающие ресурсы сверх базовых (с отслеживанием открытых окон). */
export function openColonyDevDialog(sheet, item) {
  sheet._colonyDialogs ??= new Map();
  const prev = sheet._colonyDialogs.get(item.id);
  if (prev) {
    sheet._colonyDialogs.delete(item.id);
    prev.close();
  }
  const imps = item.system.improvements || [];
  const rowsHtml = imps.map(im => {
    const bonus = Object.entries(RESOURCE_TYPES).filter(([k]) => Number(im.res?.[k]))
      .map(([k, v]) => `${v.label} +${Number(im.res[k])}`).join(", ");
    return `<div class="ss-imp-row" data-id="${esc(im.id)}">
      <div class="ss-imp-head">
        <b>${esc(im.name)}</b>
        <span class="ss-imp-tools">
          <button type="button" class="imp-flag${im.hidden ? " on" : ""}" data-flag="hidden" data-tooltip="Скрыт до разведки">🕵</button>
          <button type="button" class="imp-flag${im.secret ? " on" : ""}" data-flag="secret" data-tooltip="Тайное (видно после раскрытия)">🔒</button>
          <button type="button" class="imp-del" data-tooltip="Удалить">✕</button>
        </span>
      </div>
      ${im.desc ? `<div class="ss-imp-desc">${esc(im.desc)}</div>` : ""}
      ${bonus ? `<div class="ss-imp-bonus">${esc(bonus)}</div>` : ""}
    </div>`;
  }).join("") || `<p class="ss-imp-empty">Улучшений пока нет.</p>`;

  const resInputs = Object.entries(RESOURCE_TYPES)
    .map(([k, v]) => `<label class="ss-imp-res"><span>${esc(v.label)}</span><input type="number" data-res="${esc(k)}" value="0"/></label>`).join("");
  const catOpts = `<option value="">— без категории —</option>`
    + Object.entries(IMP_CATEGORIES).map(([k, def]) => `<option value="${esc(k)}">${esc(def.label)}</option>`).join("");

  let dlg;
  dlg = new Dialog({
    title: `Развитие колонии — ${item.name}`,
    content: `<div class="ss-colony">
      <div class="ss-imp-list">${rowsHtml}</div>
      <div class="ss-imp-actions">
        <button type="button" class="imp-add" data-tooltip="Добавить своё улучшение">＋ Улучшение</button>
        <button type="button" class="imp-gen" data-tooltip="Сгенерировать по типу объекта">🎲 Сгенерировать</button>
      </div>
      <div class="ss-imp-form" style="display:none;">
        <div class="weapon-row"><input type="text" class="imp-name" placeholder="Название (указ, закон, здание, объект…)"/></div>
        <div class="weapon-row"><select class="imp-cat">${catOpts}</select></div>
        <div class="weapon-row"><input type="text" class="imp-desc" placeholder="Что оно даёт объекту"/></div>
        <div class="ss-imp-chks">
          <label class="ss-imp-chk"><input type="checkbox" class="imp-hidden"/> Скрыт до разведки</label>
          <label class="ss-imp-chk"><input type="checkbox" class="imp-secret"/> Тайное</label>
        </div>
        <div class="ss-imp-grid">${resInputs}</div>
        <div class="ss-imp-form-foot"><button type="button" class="imp-save">Добавить</button></div>
      </div>
    </div>`,
    buttons: { close: { label: "Закрыть" } },
    default: "close",
    close: () => {
      if (sheet._colonyDialogs?.get(item.id) === dlg) sheet._colonyDialogs.delete(item.id);
    },
    render: html => {
      const getImps = () => foundry.utils.deepClone(item.system.improvements || []);
      let busy = false;
      const reopen = async (update) => {
        if (busy) return;
        busy = true;
        try {
          await item.update(update);
          if (sheet._colonyDialogs?.get(item.id) === dlg) sheet._colonyDialogs.delete(item.id);
          dlg.close();
          openColonyDevDialog(sheet, item);
        } finally {
          busy = false;
        }
      };
      html.find(".imp-del").on("click", ev => {
        const id = ev.currentTarget.closest(".ss-imp-row").dataset.id;
        reopen({ "system.improvements": getImps().filter(i => i.id !== id) });
      });
      html.find(".imp-flag").on("click", ev => {
        const id = ev.currentTarget.closest(".ss-imp-row").dataset.id;
        const flag = ev.currentTarget.dataset.flag;
        reopen({ "system.improvements": getImps().map(i => i.id === id ? { ...i, [flag]: !i[flag] } : i) });
      });
      html.find(".imp-add").on("click", () => html.find(".ss-imp-form").toggle());
      html.find(".imp-gen").on("click", () => {
        const add = genImprovements({
          worldClass: item.system.worldClass, key: colonyDevKey(item.system),
          sp: item.system.xenosSpecies, bodyType: item.system.bodyType,
          size: item.system.bodySize, count: 1
        });
        reopen({ "system.improvements": [...getImps(), ...add] });
      });
      html.find(".imp-save").on("click", () => {
        const name = (html.find(".imp-name").val() || "").trim();
        if (!name) { ui.notifications.warn("Введите название улучшения."); return; }
        const res = {};
        html.find("[data-res]").each((_i, el) => { const v = Number(el.value) || 0; if (v) res[el.dataset.res] = v; });
        const imp = {
          id: foundry.utils.randomID(),
          name,
          desc: (html.find(".imp-desc").val() || "").trim(),
          res,
          cat: html.find(".imp-cat").val() || "",
          hidden: html.find(".imp-hidden").is(":checked"),
          secret: html.find(".imp-secret").is(":checked")
        };
        reopen({ "system.improvements": [...getImps(), imp] });
      });
    }
  }, { width: 620, height: 600, resizable: true, classes: ["warhammer-dbc", "wh-holo", "ssx-builder-dlg"] });
  sheet._colonyDialogs.set(item.id, dlg);
  dlg.render(true);
}
