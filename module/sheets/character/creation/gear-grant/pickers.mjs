// module/sheets/character/creation/gear-grant/pickers.mjs
// Списки разрешённых опций и диалоги выбора стартового снаряжения.

import { Dialog, ruGearString } from "../../shared.mjs";
import { gearNameRu } from "../../../../constants/gear-localization.mjs";
import { packDocs } from "../../../../helpers/pack-cache.mjs";
import { esc } from "../../../../helpers/html.mjs";
import { resolveSheetItemIcon, resolveUniqueWeaponSlot } from "../../../../helpers/hud-icons.mjs";
import { resolveActorItemSkin, resolveAutoItemSkin, resolveFolderHintSkin } from "../../../../constants/item-skins.mjs";
import { effectiveGearRarity, creationGearDocAllowed } from "../gear-rules.mjs";
import { gearPackIdsForKind } from "./aliases.mjs";

/** Разрешённые варианты свободной выдачи для встроенного этапа мастера. */
export async function creationGearOptions(req, context = {}) {
  const validPacks = gearPackIdsForKind(req.kind)
    .map(id => ({ id, pack: game.packs?.get?.(`warhammer-dbc.${id}`) }))
    .filter(p => p.pack);
  const packDocLists = await Promise.all(validPacks.map(p => packDocs(p.pack.collection)));
  const draftSkin = context?.raceKey ? resolveActorItemSkin({
    type: "character",
    system: {
      race: context.raceKey,
      subrace: context.subKey || "",
      alignment: context.align || "loyalist",
      patronGod: context.god || "",
      geneSeed: { legion: context.legion || "", cultureLegion: context.cultLegion || "" },
      archetype: context.arch?.name || ""
    }
  }) : "";
  const options = [];
  validPacks.forEach(({ id }, idx) => {
    for (const doc of packDocLists[idx] || []) {
      if (!creationGearDocAllowed(doc, req, context)) continue;
      const name = gearNameRu(doc.name);
      const eff = effectiveGearRarity(doc, context);
      const folderHint = String(doc?.folder?.name || "");
      const docType = String(doc?.type || "").toLowerCase();
      const useDraftSkin = draftSkin && draftSkin !== "loyalist"
        && (docType === "weapon" || docType === "armor" || docType === "forcefield")
        && !resolveUniqueWeaponSlot(doc)
        && !resolveAutoItemSkin(doc)
        && !resolveFolderHintSkin(folderHint);
      const img = resolveSheetItemIcon(doc, useDraftSkin ? { folderHint, skin: draftSkin } : { folderHint });
      options.push({
        value: `${id}|${doc.id || doc._id}`, name, rawName: doc.name, img,
        rarity: eff.rarity, baseRarity: eff.base, rarityShift: eff.shift,
        description: doc.system?.description || doc.system?.benefit || doc.system?.effect || "",
        search: `${doc.name} ${name}`.toLocaleLowerCase("ru")
      });
    }
  });
  return options.sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

/** Компактный выбор только разрешённых стартовых предметов: фракция, тип, редкость. */
export async function promptGearLibraryChoices(requests, context = {}) {
  const result = new Map();
  if (!requests.length) return result;
  // Нужны папки: без них нельзя отличить обычную имперскую броню от
  // Кустодес, Астартес, Арлекинов и прочих закрытых арсеналов.
  const uniquePackIds = [...new Set(requests.flatMap(req => gearPackIdsForKind(req.kind)))];
  const docsByPackId = new Map(await Promise.all(uniquePackIds.map(async id => {
    const pack = game.packs?.get?.(`warhammer-dbc.${id}`);
    return [id, pack ? await packDocs(pack.collection) : []];
  })));
  const rows = [];
  for (const req of requests) {
    const options = [];
    for (const id of gearPackIdsForKind(req.kind)) {
      for (const doc of docsByPackId.get(id) || []) {
        if (!creationGearDocAllowed(doc, req, context)) continue;
        const rarity = effectiveGearRarity(doc, context).rarity;
        options.push({ value: `${id}|${doc.id || doc._id}`, name: gearNameRu(doc.name), rarity });
      }
    }
    options.sort((a, b) => a.name.localeCompare(b.name, "ru"));
    if (!options.length) continue;
    const optionHtml = options.map(o => `<label class="fgc-option" data-search="${esc(o.name.toLowerCase())}">
        <input type="checkbox" value="${esc(o.value)}"/><span>${esc(o.name)}</span><small>R ${o.rarity}</small></label>`).join("");
    rows.push(`<details class="fgc-request" data-i="${req.index}" data-qty="${req.qty}"${rows.length ? "" : " open"}>
        <summary><span class="fgc-title" title="${esc(ruGearString(req.label))}">${esc(ruGearString(req.label))}</span><span class="fgc-count">0 / ${req.qty}</span></summary>
        <div class="fgc-body"><input type="search" class="fgc-search" placeholder="Найти предмет…" autocomplete="off"/>
          <div class="fgc-list">${optionHtml}</div>
          <small>Доступно: ${options.length}. Можно выбрать не более ${req.qty}; качество применится после выдачи.</small>
        </div></details>`);
  }
  if (!rows.length) return result;
  await new Promise(resolve => {
    new Dialog({
      title: "Стартовое снаряжение: свободный выбор",
      content: `<div class="wh-talent-choices wh-gear-library"><p class="wtc-hint">Показаны только предметы, разрешённые типом, фракцией и редкостью этого выбора.</p>${rows.join("")}</div>`,
      buttons: { ok: { label: "Добавить выбранное", callback: html => {
        html.find(".fgc-request").each((_, el) => {
          const req = requests.find(r => r.index === Number(el.dataset.i));
          const selected = [...el.querySelectorAll("input[type=checkbox]:checked")].map(o => o.value);
          if (!req || !selected.length) return;
          result.set(req.index, {
            refs: selected.slice(0, req.qty),
            qty: req.qty,
            quality: req.quality,
            qualities: req.qualities,
            tierQualities: req.tierQualities
          });
        });
        resolve();
      } } },
      default: "ok", close: () => resolve(),
      render: html => {
        html.find(".fgc-request").each((_, el) => {
          const qty = Number(el.dataset.qty) || 1;
          const checks = [...el.querySelectorAll(".fgc-option input[type=checkbox]")];
          const countEl = el.querySelector(".fgc-count");
          const update = () => {
            const n = checks.filter(input => input.checked).length;
            if (countEl) countEl.textContent = `${n} / ${qty}`;
            for (const input of checks) input.disabled = n >= qty && !input.checked;
          };
          el.querySelector(".fgc-search")?.addEventListener("input", ev => {
            const q = String(ev.currentTarget.value || "").toLowerCase().trim();
            el.querySelectorAll(".fgc-option").forEach(row => {
              row.hidden = !!q && !(row.dataset.search || "").includes(q);
            });
          });
          for (const input of checks) input.addEventListener("change", update);
          update();
        });
      }
    }, { width: 700, classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-talent-dialog", "wh-gear-library-dialog"] }).render(true);
  });
  return result;
}

/** Диалог выбора «на выбор» снаряжения. choiceDefs — массивы строк; возвращает выбранные[]. */
export function promptGearChoices(choiceDefs) {
  if (!choiceDefs?.length) return Promise.resolve([]);
  const rows = choiceDefs.map((opts, i) =>
    `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">Снаряжение:</label><select class="wtc-sel" data-i="${i}">${opts.map(o => `<option value="${esc(o)}">${esc(ruGearString(o))}</option>`).join("")}</select></div>`
  ).join("");
  return new Promise(resolve => {
    new Dialog({
      title: "Выбор стартового снаряжения",
      content: `<div class="wh-talent-choices"><p class="wtc-hint">Архетип/раса даёт снаряжение на выбор — уточни:</p>${rows}</div>`,
      buttons: { ok: { label: "Применить", callback: html => {
        const res = []; html.find("select[data-i]").each((_, el) => { res[Number(el.dataset.i)] = el.value; }); resolve(res);
      } } },
      default: "ok", close: () => resolve(choiceDefs.map(o => o[0]))
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-talent-dialog"], width: 480 }).render(true);
  });
}
