// module/sheets/character/picker-gear.mjs
// Пикер снаряжения из компендиумов (оружие, броня, щиты, боеприпасы, инструменты, импланты).

import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { esc } from "../../helpers/html.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { IMPL_CAT } from "../helpers/combat-gear.mjs";
import { Dialog, centerPicker, pickerPos } from "./shared.mjs";

const IMPL_QUAL_LABEL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };

const GEAR_PACKS = [
  { id: "warhammer-dbc.weapons",    label: "Оружие" },
  { id: "warhammer-dbc.armor",      label: "Броня" },
  { id: "warhammer-dbc.shields",    label: "Силовые щиты" },
  { id: "warhammer-dbc.ammunition", label: "Боеприпасы" },
  { id: "warhammer-dbc.gear",       label: "Снаряжение" },
  { id: "warhammer-dbc.tools",      label: "Инструменты" },
  { id: "warhammer-dbc.implants",   label: "Импланты" }
];

function gearStatLine(d) {
  const g = d.system || {};
  const bits = [];
  if (d.type === "weapon") {
    if (g.damage) bits.push(`${g.damage}${g.damageType ? " " + (DAMAGE_TYPES[g.damageType] || g.damageType) : ""}`);
    if (g.penetration) bits.push(`Проб. ${g.penetration}`);
    if (g.range) bits.push(`${g.range}м`);
    const rof = [g.rof_single, g.rof_semi, g.rof_full].filter(x => x != null);
    if (rof.length && (g.rof_semi || g.rof_full)) bits.push(`RoF ${g.rof_single || "–"}/${g.rof_semi || "–"}/${g.rof_full || "–"}`);
  } else if (d.type === "armor") {
    bits.push(`AP ${g.head || 0}/${g.body || 0}/${g.leftArm || 0}/${g.leftLeg || 0}`);
    if (g.strengthBonus) bits.push(`S +${g.strengthBonus}`);
  } else if (d.type === "forcefield") {
    bits.push(`Щит ${g.ratingMin || 1}-${g.ratingMax || 0}`);
  } else if (d.type === "implant" || d.type === "cybernetic") {
    const catLbl = IMPL_CAT[g.category] ?? g.category;
    if (catLbl) bits.push(catLbl);
    const qLbl = IMPL_QUAL_LABEL[g.quality];
    if (qLbl) bits.push(qLbl);
  }
  if (g.weight) bits.push(`${g.weight}кг`);
  if (g.availability != null) bits.push(`R ${g.availability}`);
  return bits.join(" · ");
}

export async function openGearPicker(sheet) {
  const actor = sheet.actor;
  const loaded = await Promise.all(GEAR_PACKS.map(async p => {
    const pack = game.packs.get(p.id);
    if (!pack) return null;
    const docs = await packDocs(pack.collection);
    return docs.length ? { p, docs } : null;
  }));

  const groups = [];
  for (const entry of loaded) {
    if (!entry) continue;
    const { p, docs } = entry;
    const byFolder = new Map();
    for (const d of docs) {
      const f = d.folder;
      const parent = f?.folder?.name || "";
      const label = f ? (parent ? `${parent} · ${f.name}` : f.name) : "Прочее";
      if (!byFolder.has(label)) byFolder.set(label, []);
      byFolder.get(label).push(d);
    }
    groups.push({ pack: p, folders: [...byFolder.entries()].sort((a, b) => a[0].localeCompare(b[0], "ru")) });
  }
  if (!groups.length) return ui.notifications.warn("Компендиумы снаряжения не найдены.");

  const rowHtml = (d) => `
    <div class="pick-row" data-name="${esc(String(d.name).toLowerCase())}">
      <div class="pick-head">
        <button type="button" class="pick-exp" data-tooltip="Показать описание">▸</button>
        <span class="pick-name" data-tooltip="Раскрыть">${esc(d.name)}</span>
        <span class="pick-req">${esc(gearStatLine(d))}</span>
        <button type="button" class="pick-add" data-uuid="${d.uuid}" data-tooltip="Добавить на лист">＋</button>
      </div>
      <div class="pick-desc" style="display:none;">${esc(d.system?.special || d.system?.effect || d.system?.description || "—")}</div>
    </div>`;

  const tabs = groups.map((g, i) =>
    `<button type="button" class="gp-tab${i === 0 ? " is-on" : ""}" data-tab="${i}" data-hits="">${esc(g.pack.label)}</button>`).join("");
  const panes = groups.map((g, i) => `
    <div class="gp-pane" data-pane="${i}" style="${i === 0 ? "" : "display:none;"}">
      ${g.folders.map(([label, docs]) => `
        <div class="pick-group">
          <div class="pick-group-head">${esc(label)} <span class="pick-count">${docs.length}</span></div>
          <div class="pick-group-body">${docs.sort((a, b) => a.name.localeCompare(b.name, "ru")).map(rowHtml).join("")}</div>
        </div>`).join("")}
    </div>`).join("");

  new Dialog({
    title: "📚 Библиотека снаряжения",
    content: `<div class="wh-item-picker wh-gear-picker">
      <div class="pick-top"><input type="text" class="pick-search" placeholder="Поиск по названию…"/></div>
      <div class="gp-tabs">${tabs}</div>
      <div class="pick-list">${panes}</div>
    </div>`,
    buttons: { close: { label: "Закрыть" } },
    default: "close",
    render: html => {
      centerPicker(html);
      const root = html.find(".wh-gear-picker")[0];
      if (root) requestAnimationFrame(() => {
        const topH = root.querySelector(".pick-top")?.offsetHeight ?? 0;
        const tabH = root.querySelector(".gp-tabs")?.offsetHeight ?? 0;
        root.style.setProperty("--pick-top-h", `${topH}px`);
        root.style.setProperty("--gp-tabs-h", `${topH + tabH}px`);
      });
      html.find(".gp-tab").on("click", ev => {
        const idx = ev.currentTarget.dataset.tab;
        html.find(".gp-tab").removeClass("is-on");
        ev.currentTarget.classList.add("is-on");
        html.find(".gp-pane").each((_, p) => { p.style.display = p.dataset.pane === idx ? "" : "none"; });
      });
      html.find(".pick-add").on("click", async ev => {
        ev.preventDefault(); ev.stopPropagation();
        const row = ev.currentTarget.closest(".pick-row");
        const doc = await fromUuid(ev.currentTarget.dataset.uuid);
        if (!doc) return;
        const obj = doc.toObject();
        delete obj._id;
        delete obj.folder;
        delete obj.sort;
        await actor.createEmbeddedDocuments("Item", [obj]);
        ui.notifications.info(`Добавлено: ${doc.name}`);
        row?.classList.add("just-added");
      });
      const toggle = (r) => {
        const d = r.querySelector(".pick-desc"), e = r.querySelector(".pick-exp");
        const open = d.style.display !== "none";
        d.style.display = open ? "none" : "block";
        e.textContent = open ? "▸" : "▾";
      };
      html.find(".pick-exp").on("click", ev => { ev.preventDefault(); toggle(ev.currentTarget.closest(".pick-row")); });
      html.find(".pick-name").on("click", ev => toggle(ev.currentTarget.closest(".pick-row")));
      html.find(".pick-search").on("input", ev => {
        const q = ev.currentTarget.value.toLowerCase().trim();
        html.find(".pick-row").each((_, r) => {
          r.classList.toggle("pick-hidden", !!q && !(r.dataset.name || "").includes(q));
        });
        html.find(".pick-group").each((_, g) => {
          g.style.display = g.querySelectorAll(".pick-row:not(.pick-hidden)").length ? "" : "none";
        });
        let firstHit = -1, total = 0;
        html.find(".gp-pane").each((_, pane) => {
          const n = pane.querySelectorAll(".pick-row:not(.pick-hidden)").length;
          total += n;
          if (n && firstHit < 0) firstHit = Number(pane.dataset.pane);
          const tab = html.find(`.gp-tab[data-tab="${pane.dataset.pane}"]`)[0];
          if (tab) {
            tab.dataset.hits = q ? String(n) : "";
            tab.classList.toggle("gp-tab-empty", !!q && !n);
          }
        });
        const active = html.find(".gp-tab.is-on")[0];
        const activeHits = active ? Number(active.dataset.hits || 0) : 0;
        if (q && !activeHits && firstHit >= 0) html.find(`.gp-tab[data-tab="${firstHit}"]`).trigger("click");
        html.find(".gp-empty").remove();
        if (q && !total) {
          html.find(".pick-list").append('<div class="gp-empty">Ничего не найдено</div>');
        }
      });
    }
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-item-picker-dialog"], ...pickerPos(700, 680) }).render(true);
}
