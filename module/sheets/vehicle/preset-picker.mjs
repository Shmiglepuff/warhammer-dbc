// module/sheets/vehicle/preset-picker.mjs
// Выбор готового шаблона техники с фильтрами фракций/книг, хоумрул-гейтингом и прокруткой по AGENTS.md.

import { CHASSIS_TYPES, VEHICLE_TYPES } from "../../constants/vehicle.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { isHouseruleDocAllowed } from "../../helpers/houserules.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { FACTION_LABELS } from "./context.mjs";

const FILTER_BUCKETS = [
  { key: "all", label: "Все" },
  { key: "imperium", label: "Империум / Хаос" },
  { key: "asuryani", label: "Аэльдари" },
  { key: "drukhari", label: "Друкхари" },
  { key: "harlequins", label: "Арлекины / Экзодиты" },
  { key: "necrons", label: "Некроны" },
  { key: "dreadnought", label: "Дредноуты" },
  { key: "daemonShells", label: "Дем. оболочки" }
];

function bucketOf(actorDoc) {
  const s = actorDoc.system || {};
  if (s.houserule === "daemonShells" || s.daemonShell?.enabled) return "daemonShells";
  if (s.faction === "asuryani") return "asuryani";
  if (s.faction === "drukhari") return "drukhari";
  if (s.faction === "harlequins" || s.faction === "exodites") return "harlequins";
  if (s.faction === "necrons") return "necrons";
  if (s.faction === "dreadnought" || s.dreadnought?.enabled) return "dreadnought";
  return "imperium";
}

/** Открыть окно выбора готовой боевой машины и перенести её шаблон на текущий актор. */
export async function showVehiclePresetPicker(actor) {
  const pack = game.packs.get("warhammer-dbc.vehicles");
  if (!pack) return ui.notifications.error("Библиотека техники не найдена.");

  const presets = (await packDocs(pack.collection))
    .filter(a => a.type === "vehicle" && isHouseruleDocAllowed(a))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));

  const bucketCounts = { all: presets.length };
  for (const a of presets) {
    const bk = bucketOf(a);
    bucketCounts[bk] = (bucketCounts[bk] || 0) + 1;
  }

  const filterHtml = FILTER_BUCKETS
    .filter(b => b.key === "all" || (bucketCounts[b.key] || 0) > 0)
    .map(b => `<button type="button" class="veh-preset-pill ${b.key === "all" ? "is-active" : ""}" data-bucket="${esc(b.key)}">${esc(b.label)} <span>${bucketCounts[b.key] || 0}</span></button>`)
    .join("");

  const cards = presets.map(a => {
    const s = a.system || {};
    const bk = bucketOf(a);
    const factionLbl = FACTION_LABELS[s.faction] || s.subfaction || "";
    const meta = [factionLbl, VEHICLE_TYPES[s.vehicleType], CHASSIS_TYPES[s.chassis?.type]]
      .filter(Boolean).join(" · ");
    const ap = `${s.armour?.front ?? 0}/${s.armour?.side ?? 0}/${s.armour?.rear ?? 0}`;
    const struct = Number(s.structure?.max) || 0;
    const rulesCount = (s.factionRules?.length || 0) + (s.specialRules?.length || 0);
    const traitsCount = a.items.filter(i => i.type === "vehicleTrait").length;
    const optsCount = (s.options?.length || 0) + (s.variants?.length || 0);

    const pills = [
      `AP ${ap}`,
      struct ? `Стр. ${struct}` : "",
      rulesCount ? `★ ${rulesCount} прав.` : "",
      traitsCount ? `◆ ${traitsCount} черт` : "",
      optsCount ? `⚙ ${optsCount} опц.` : ""
    ].filter(Boolean);

    const hrBadge = s.houserule ? `<em class="veh-preset-hr">Хоумрул</em>` : "";
    const searchStr = `${a.name} ${meta} ${s.vehicleClass || ""} ${s.subfaction || ""}`.toLocaleLowerCase("ru");

    return `<button type="button" class="wh-vehicle-preset" data-preset="${esc(a.id)}" data-bucket="${esc(bk)}" data-search="${esc(searchStr)}">
      <img src="${esc(a.img)}" alt=""/>
      <span class="veh-preset-body">
        <b>${esc(a.name)} ${hrBadge}</b>
        <small>${esc(meta || s.vehicleClass || "Готовый шаблон")}</small>
        <span class="veh-preset-stats">${pills.map(p => `<i>${esc(p)}</i>`).join("")}</span>
      </span>
      <i class="fa-solid fa-arrow-right"></i>
    </button>`;
  }).join("");

  const dialog = new Dialog({
    title: "Библиотека — Готовая техника",
    content: `<div class="wh-vehicle-presets">
      <div class="veh-preset-top">
        <input type="search" class="wh-vehicle-preset-search" placeholder="Найти машину, фракцию или класс…" autocomplete="off"/>
        <div class="veh-preset-filters">${filterHtml}</div>
      </div>
      <div class="wh-vehicle-preset-list">${cards || "<p class='shx-empty'>В библиотеке пока нет доступных машин.</p>"}</div>
    </div>`,
    buttons: {
      close: { icon: '<i class="fa-solid fa-xmark"></i>', label: "Закрыть" }
    },
    default: "close",
    render: html => {
      let activeBucket = "all";
      const applyFilter = () => {
        const query = String(html.find(".wh-vehicle-preset-search").val() || "").trim().toLocaleLowerCase("ru");
        html.find(".wh-vehicle-preset").each((_, el) => {
          const okBucket = activeBucket === "all" || el.dataset.bucket === activeBucket;
          const okSearch = !query || (el.dataset.search || "").includes(query);
          el.hidden = !(okBucket && okSearch);
        });
      };

      html.find(".wh-vehicle-preset-search").on("input", applyFilter);
      html.find(".veh-preset-pill").on("click", ev => {
        ev.preventDefault();
        activeBucket = ev.currentTarget.dataset.bucket || "all";
        html.find(".veh-preset-pill").removeClass("is-active");
        ev.currentTarget.classList.add("is-active");
        applyFilter();
      });

      html.find(".wh-vehicle-preset").on("click", async ev => {
        const button = ev.currentTarget;
        if (button.disabled) return;
        const source = presets.find(a => a.id === button.dataset.preset);
        if (!source) return;
        button.disabled = true;
        try {
          const items = source.items.map(item => {
            const data = item.toObject();
            delete data._id;
            delete data.folder;
            delete data.sort;
            return data;
          });
          await actor.update({
            name: source.name,
            img: source.img,
            system: foundry.utils.deepClone(source.system)
          });
          if (items.length) await actor.createEmbeddedDocuments("Item", items);
          await actor.setFlag("warhammer-dbc", "setupDone", true);
          await dialog.close();
          ui.notifications.info(`${source.name} — шаблон перенесён на лист.`);
        } catch (error) {
          console.error("Warhammer DBC | vehicle preset", error);
          ui.notifications.error("Не удалось перенести шаблон техники.");
          button.disabled = false;
        }
      });
    }
  }, {
    classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-vehicle-preset-dialog"],
    width: 720,
    height: 680,
    resizable: true
  });
  dialog.render(true);
  return dialog;
}
