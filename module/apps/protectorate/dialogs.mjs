// module/apps/protectorate/dialogs.mjs
// Все диалоги Протектората и общие диалоги систем (нативный DOM, без jQuery h[0]).

import { worldKey, worldMeta } from "./state.mjs";
import {
  RESOURCE_TYPES, RESOURCE_ICONS, TITHE_GRADES, TITHE_RATES, WORLD_CLASSES,
  IMP_CATEGORIES, improvementPool, makeImprovement, improvementOutput, improvementFlow, improvementEffects
} from "../../constants/star-system.mjs";
import {
  COLONY_TIERS, BUILD_COSTS, COLONIZE_COST,
  ACQ_RARITY_MOD, ACQ_SCALE_MOD, ACQ_QUALITY_MOD, ACQ_STOCKPILE_UNIT
} from "../../constants/protectorate.mjs";
import { esc } from "../sector-ix.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { NS, RES_KEYS, canManageProtectorate } from "./state.mjs";
import { defaultTierForBody } from "./snapshot.mjs";
import { computeAcquisitionTarget } from "./cycle-math.mjs";
import { getLiveProtectorate, getProtectorateState, saveProtectorateState } from "./store.mjs";
import { performAcquisitionRoll, enqueueBuild, colonizeBodyFromProtectorate } from "./actions.mjs";

export { canManageProtectorate };

const domRoot = (h) => (h instanceof HTMLElement ? h : (h?.[0] ?? h));

export const fmtCost = (cost = {}) => Object.entries(cost)
  .filter(([, v]) => Number(v) > 0)
  .map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} ${v}`)
  .join(" · ");

export const costChipsHtml = (cost = {}, cls = "cost") => Object.entries(cost)
  .filter(([k, v]) => Number(v) > 0 && Boolean(RESOURCE_TYPES[k] || RESOURCE_ICONS[k]))
  .map(([k, v]) => {
    const ico = RESOURCE_ICONS[k];
    const lbl = RESOURCE_TYPES[k]?.label || k;
    return `<span class="${cls}" data-tooltip="${esc(lbl)}">${ico ? `<img src="${ico}" alt=""/>` : `${esc(lbl)} `}${cls === "cost" ? "−" : "+"}${v}</span>`;
  })
  .join("");

export function openAcquisitionDialog(atlasData = null) {
  const snap = getLiveProtectorate(atlasData);
  const pf = snap.pf.effective;
  const isGM = !!game.user?.isGM;
  const rarOpts = Object.entries(ACQ_RARITY_MOD).map(([k, v]) => `<option value="${k}" ${k === "0" ? "selected" : ""}>${esc(v.label)} (${v.mod >= 0 ? "+" : ""}${v.mod})</option>`).join("");
  const sclOpts = Object.values(ACQ_SCALE_MOD).map(v => `<option value="${v.key}">${esc(v.label)} (${v.mod >= 0 ? "+" : ""}${v.mod})</option>`).join("");
  const qualOpts = Object.values(ACQ_QUALITY_MOD).map(v => `<option value="${v.key}" ${v.key === "common" ? "selected" : ""}>${esc(v.label)} (${v.mod >= 0 ? "+" : ""}${v.mod})</option>`).join("");
  const stkOpts = RES_KEYS.map(k => `<option value="${k}">${esc(RESOURCE_TYPES[k].label)} (склад: ${snap.stockpile[k] || 0})</option>`).join("");

  const html = `<div class="sx-dlg px-acq-dlg">
    <div class="px-acq-banner">
      <div><small>Эффективный ФП</small><b>${pf}</b></div>
      <div class="arrow">→</div>
      <div><small>Итоговый порог</small><b data-acq-target>${pf}</b></div>
    </div>
    <label><span>Предмет / Сделка</span><input type="text" name="itemName" placeholder="напр. Силовой клинок, партия лазганов, контракт наёмников…"/></label>
    <div class="px-dlg-row">
      <label><span>Редкость</span><select name="rarity">${rarOpts}</select></label>
      <label><span>Качество</span><select name="quality">${qualOpts}</select></label>
    </div>
    <label><span>Масштаб партии</span><select name="scale">${sclOpts}</select></label>
    <div class="px-dlg-row">
      <label><span>Временное сжигание ФП (+10 за −1 ФП)</span><input type="number" name="burnPf" min="0" max="5" value="0" ${isGM ? "" : 'disabled data-tooltip="Сжигание ФП применяет Мастер"'}/></label>
      <label><span>Доп. модификатор</span><input type="number" name="extraMod" value="0"/></label>
    </div>
    <div class="px-dlg-row">
      <label><span>Усиление со складов (+10 за ${ACQ_STOCKPILE_UNIT} ед.)</span>
        <select name="stockpileSteps" ${isGM ? "" : 'disabled data-tooltip="Трату складов применяет Мастер"'}><option value="0">Без траты складов (+0)</option><option value="1">−${ACQ_STOCKPILE_UNIT} со склада (+10)</option><option value="2">−${ACQ_STOCKPILE_UNIT * 2} со склада (+20)</option></select>
      </label>
      <label><span>Ресурс со склада</span><select name="stockpileKey" ${isGM ? "" : "disabled"}>${stkOpts}</select></label>
    </div>
  </div>`;

  const readOpts = (root) => {
    const q = (n) => root?.querySelector?.(`[name="${n}"]`);
    return {
      itemName: (q("itemName")?.value || "").trim(),
      rarity: q("rarity")?.value || "0",
      quality: q("quality")?.value || "common",
      scale: q("scale")?.value || "",
      burnPf: isGM ? (Number(q("burnPf")?.value) || 0) : 0,
      extraMod: Number(q("extraMod")?.value) || 0,
      stockpileSteps: isGM ? (Number(q("stockpileSteps")?.value) || 0) : 0,
      stockpileKey: q("stockpileKey")?.value || ""
    };
  };

  new WhDialog({
    title: "Тест Фактора Прибыли — Приобретение",
    content: html,
    buttons: {
      roll: {
        icon: '<i class="fa-solid fa-dice-d20"></i>', label: "Бросок ФП!",
        callback: async h => {
          const root = domRoot(h);
          await performAcquisitionRoll(readOpts(root?.querySelector?.(".sx-dlg") || root));
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "roll",
    render: h => {
      const root = domRoot(h);
      const dlgRoot = root?.querySelector?.(".sx-dlg") || root;
      const out = root?.querySelector?.("[data-acq-target]");
      const upd = () => {
        const calc = computeAcquisitionTarget(pf, readOpts(dlgRoot));
        if (out) out.textContent = String(calc.target);
      };
      dlgRoot?.addEventListener("input", upd);
      dlgRoot?.addEventListener("change", upd);
      upd();
    }
  }, { classes: ["warhammer-dbc", "wh-holo", "wh-sx-dlg"], width: 520 }).render(true);
}

export function openBuildImprovementDialog(sysActor, bodyItem, onDone) {
  const st = getProtectorateState();
  const s = bodyItem.system;
  const key = s.allegiance === "mechanicus" ? "mechanicus" : s.allegiance === "astartes" ? "astartes" : s.allegiance === "chaos" ? "chaos" : "rogueTrader";
  const pool = improvementPool({ bodyType: s.bodyType, worldClass: s.worldClass, key });
  const existing = new Set((s.improvements || []).map(i => i.name));
  const avail = pool.filter(p => !existing.has(p.n));

  const fmtImpPreview = (p) => {
    if (!p) return "";
    const { gives, spends } = improvementFlow({ res: p.r, cat: p.c });
    const fx = improvementEffects(p);
    const g = Object.entries(gives).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} +${v}`).join(", ");
    const s = Object.entries(spends).map(([k, v]) => `${RESOURCE_TYPES[k]?.label || k} −${v}`).join(", ");
    const fxParts = [
      fx.def ? `Оборона +${fx.def}` : "",
      fx.order ? `Порядок ${fx.order > 0 ? "+" : ""}${fx.order}` : "",
      fx.orderDrift ? `Дрейф ${fx.orderDrift > 0 ? "+" : ""}${fx.orderDrift}/ц.` : "",
      fx.pf ? `ФП +${fx.pf}` : "",
      fx.shipyard ? "Верфь (−30% ремонт)" : "",
      fx.scrutiny ? `Ордосы +${fx.scrutiny}` : ""
    ].filter(Boolean).join(" · ");
    return `<div>${esc(p.d || "")}</div>
      ${g ? `<div style="color:var(--wh-ok);margin-top:3px"><b>Даёт:</b> ${esc(g)}</div>` : ""}
      ${s ? `<div style="color:var(--wh-fail)"><b>Тратит:</b> ${esc(s)}</div>` : ""}
      ${fxParts ? `<div style="color:var(--cs-rim-hi, #e8ca82)"><b>Эффекты:</b> ${esc(fxParts)}</div>` : ""}`;
  };

  const html = `<div class="sx-dlg">
    <p class="sx-dlg-hint">${st.sandboxMode ? "Режим Песочницы: постройка завершится мгновенно и без траты складов." : "Стоимость списывается со складов Протектората; постройка идёт в очередь циклов."}</p>
    <label><span>Проект развития</span>
      <select name="preset">${avail.map((p, i) => {
        const sp = BUILD_COSTS[p.c] || BUILD_COSTS._default;
        const catLbl = IMP_CATEGORIES[p.c]?.label || p.c;
        return `<option value="${i}">${esc(p.n)} [${esc(catLbl)}] · ${st.sandboxMode ? "мгновенно" : `${sp.cycles} ц. (${fmtCost(sp.cost)})`}</option>`;
      }).join("")}<option value="_custom">— Свой проект (вручную) —</option></select>
    </label>
    <div class="px-imp-preview" data-imp-preview></div>
    <div data-custom-fields style="display:none">
      <label><span>Название</span><input type="text" name="cname" placeholder="Название сооружения"/></label>
      <label><span>Категория</span><select name="ccat">${Object.entries(IMP_CATEGORIES).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("")}</select></label>
      <label><span>Описание</span><input type="text" name="cdesc" placeholder="Краткий эффект…"/></label>
    </div>
  </div>`;

  new WhDialog({
    title: `Постройка на ${bodyItem.name}`,
    content: html,
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-hammer"></i>', label: st.sandboxMode ? "Построить" : "В очередь",
        callback: async h => {
          const root = domRoot(h);
          const dlgRoot = root?.querySelector?.(".sx-dlg") || root;
          const q = (n) => dlgRoot?.querySelector?.(`[name="${n}"]`);
          let imp, cat;
          if (q("preset")?.value === "_custom") {
            const name = (q("cname")?.value || "").trim();
            if (!name) return;
            cat = q("ccat")?.value || "";
            imp = makeImprovement({ n: name, d: (q("cdesc")?.value || "").trim(), r: {}, c: cat });
          } else {
            const p = avail[Number(q("preset")?.value)];
            if (!p) return;
            cat = p.c;
            imp = makeImprovement(p);
          }
          const ok = await enqueueBuild(sysActor, bodyItem, { kind: "improvement", label: `${imp.name} (${bodyItem.name})`, cat, payload: { imp } });
          if (ok && onDone) onDone();
        }
      },
      cancel: { label: "Отмена" }
    },
    render: h => {
      const root = domRoot(h);
      const sel = root?.querySelector?.("[name=preset]");
      const box = root?.querySelector?.("[data-custom-fields]");
      const prev = root?.querySelector?.("[data-imp-preview]");
      if (!sel || !box) return;
      const toggle = () => {
        const isCust = sel.value === "_custom";
        box.style.display = isCust ? "block" : "none";
        if (prev) {
          prev.style.display = isCust ? "none" : "block";
          prev.innerHTML = isCust ? "" : fmtImpPreview(avail[Number(sel.value)]);
        }
      };
      sel.addEventListener("change", toggle);
      toggle();
    }
  }, { classes: ["warhammer-dbc", "wh-holo", "wh-sx-dlg"], width: 500 }).render(true);
}

export function openWorldMetaDialog(bodyItem, onDone) {
  const st = getProtectorateState();
  const snap = getLiveProtectorate();
  const sysId = bodyItem.parent?.id;
  const bodyView = snap.systems.find(s => s.id === sysId)?.bodies.find(b => b.id === bodyItem.id);
  const meta = worldMeta(st, sysId, bodyItem.id);
  const s = bodyItem.system || {};
  const hasPop = !!(s.population?.size || (Number(s.resources?.manpower) || 0) > 0);
  const inferredTier = defaultTierForBody({ bodyType: s.bodyType, worldClass: s.worldClass, hasPop }, false);
  const defaultTier = (meta.tier && COLONY_TIERS[meta.tier] && meta.tier !== "capital")
    ? meta.tier
    : (inferredTier === "capital" ? "province" : inferredTier);
  const defaultOrder = meta.order ?? bodyView?.order ?? 65;

  const html = `<div class="sx-dlg">
    <label><span>Наместник / Губернатор</span><input type="text" name="governor" value="${esc(meta.governor || "")}" placeholder="Имя губернатора или Дом…"/></label>
    <div class="px-dlg-row">
      <label><span>Порядок (0–100)</span><input type="number" name="order" min="0" max="100" value="${defaultOrder}"/></label>
      <label><span>Доп. гарнизон (+5 Обороны/ед.)</span><input type="number" name="garrison" min="0" max="20" value="${meta.garrison ?? 0}"/></label>
    </div>
    <label><span>Уровень развития</span>
      <select name="tier">${Object.values(COLONY_TIERS).filter(t => t.key !== "capital").map(t => `<option value="${t.key}" ${defaultTier === t.key ? "selected" : ""}>${esc(t.label)}</option>`).join("")}</select>
    </label>
  </div>`;

  new WhDialog({
    title: `Управление миром: ${bodyItem.name}`,
    content: html,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-floppy-disk"></i>', label: "Сохранить",
        callback: async h => {
          const root = domRoot(h);
          const dlgRoot = root?.querySelector?.(".sx-dlg") || root;
          const q = (n) => dlgRoot?.querySelector?.(`[name="${n}"]`);
          const cur = getProtectorateState();
          cur.worlds[worldKey(sysId, bodyItem.id)] = {
            ...worldMeta(cur, sysId, bodyItem.id),
            governor: (q("governor")?.value || "").trim(),
            order: Math.max(0, Math.min(100, Math.round(Number(q("order")?.value) || 0))),
            garrison: Math.max(0, Math.min(20, Math.round(Number(q("garrison")?.value) || 0))),
            tier: q("tier")?.value || defaultTier
          };
          await saveProtectorateState(cur);
          if (onDone) onDone();
        }
      },
      cancel: { label: "Отмена" }
    }
  }, { classes: ["warhammer-dbc", "wh-holo", "wh-sx-dlg"], width: 420 }).render(true);
}

export function openStockpileDialog(onDone) {
  const st = getProtectorateState();
  const html = `<div class="sx-dlg">
    <p class="sx-dlg-hint">Прямая корректировка складов Протектората (только Мастер).</p>
    <div class="px-costs">${RES_KEYS.map(k => `<label><img src="${RESOURCE_ICONS[k]}" alt=""/><span>${RESOURCE_TYPES[k].label}</span>
      <input type="number" min="0" name="s_${k}" value="${st.stockpile[k] || 0}"/></label>`).join("")}</div>
  </div>`;
  new WhDialog({
    title: "Склады Протектората",
    content: html,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-floppy-disk"></i>', label: "Сохранить",
        callback: async h => {
          const root = domRoot(h);
          const dlgRoot = root?.querySelector?.(".sx-dlg") || root;
          const cur = getProtectorateState();
          for (const k of RES_KEYS) cur.stockpile[k] = Math.max(0, Math.round(Number(dlgRoot?.querySelector?.(`[name="s_${k}"]`)?.value) || 0));
          await saveProtectorateState(cur);
          if (onDone) onDone();
        }
      },
      cancel: { label: "Отмена" }
    }
  }, { classes: ["warhammer-dbc", "wh-holo", "wh-sx-dlg"], width: 480 }).render(true);
}

export function openColonizeDialog(sysActor, bodyItem, onDone) {
  const st = getProtectorateState();
  const classes = ["frontier", "mining", "agri", "industrial", "fortress", "civilised", "shrine"];
  const html = `<div class="sx-dlg">
    <p class="sx-dlg-hint">${st.sandboxMode ? "Режим Песочницы: колония будет основана без списания ресурсов." : `Стоимость основания аванпоста: ${fmtCost(COLONIZE_COST)}.`}</p>
    <label><span>Профиль колонии</span>
      <select name="wc">${classes.map(c => `<option value="${c}">${esc(WORLD_CLASSES[c] || c)}</option>`).join("")}</select>
    </label>
  </div>`;
  new WhDialog({
    title: `Колонизация: ${bodyItem.name}`,
    content: html,
    buttons: {
      ok: {
        icon: '<i class="fa-solid fa-flag"></i>', label: "Основать аванпост",
        callback: async h => {
          const root = domRoot(h);
          const wc = root?.querySelector?.("[name=wc]")?.value || "frontier";
          const ok = await colonizeBodyFromProtectorate(sysActor, bodyItem, { worldClass: wc });
          if (ok && onDone) onDone();
        }
      },
      cancel: { label: "Отмена" }
    }
  }, { classes: ["warhammer-dbc", "wh-holo", "wh-sx-dlg"], width: 420 }).render(true);
}

/** Диалог контракта Протектората (отвязан от конкретного инстанса окна). */
export function openContractDialog(contract, onSave = null) {
  const c = contract || { id: "", name: "", cost: {}, income: {}, gain: "" };
  const cost = c.cost || {}, incomeR = c.income || {};
  const grid = (cls, vals) => Object.entries(RESOURCE_TYPES).map(([k, def]) =>
    `<label class="ss-contract-res" data-tooltip="${def.label}">
      <img src="${RESOURCE_ICONS[k]}"/><span>${def.label}</span>
      <input type="number" class="${cls}" data-res="${k}" value="${Number(vals[k]) || 0}" min="0"/>
    </label>`).join("");
  new WhDialog({
    title: contract ? `Контракт — ${c.name || ""}` : "Новый контракт",
    content: `<div class="ss-gen">
      <label class="ss-gen-field"><span>Название контракта</span><input type="text" id="contract-name" value="${esc(c.name || "")}" placeholder="напр. Поставка провизии Гильдии"/></label>
      <div class="ss-gen-field"><span>Отдаёшь — ресурсы (в расход)</span><div class="ss-contract-grid">${grid("contract-cost", cost)}</div></div>
      <div class="ss-gen-field"><span>Получаешь — ресурсы (в доход)</span><div class="ss-contract-grid">${grid("contract-income", incomeR)}</div></div>
      <label class="ss-gen-field"><span>Получаешь — услуги / договорённости (текст)</span><textarea id="contract-gain" rows="3" placeholder="Впишите вручную: наёмный флот, право прохода, покровительство…">${esc(c.gain || "")}</textarea></label>
    </div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-file-signature"></i>', label: contract ? "Сохранить" : "Заключить",
        callback: async h => {
          const root = domRoot(h);
          const name = (root?.querySelector?.("#contract-name")?.value || "").trim() || "Контракт";
          const gain = (root?.querySelector?.("#contract-gain")?.value || "").trim();
          const readGrid = (cls) => {
            const o = {};
            root?.querySelectorAll?.(`.${cls}`)?.forEach(i => { const v = Number(i.value) || 0; if (v) o[i.dataset.res] = v; });
            return o;
          };
          const costObj = readGrid("contract-cost");
          const incomeObj = readGrid("contract-income");
          const list = foundry.utils.deepClone(game.settings.get(NS, "protectorateContracts") || []);
          if (contract && c.id) {
            const idx = list.findIndex(x => x.id === c.id);
            if (idx >= 0) list[idx] = { ...list[idx], name, cost: costObj, income: incomeObj, gain };
          } else {
            list.push({ id: foundry.utils.randomID(), name, cost: costObj, income: incomeObj, gain });
          }
          await game.settings.set(NS, "protectorateContracts", list);
          if (typeof onSave === "function") onSave();
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 460, classes: ["warhammer-dbc", "wh-holo", "wh-sx-dlg"] }).render(true);
}

/** Диалог редактирования уже установленного улучшения планеты. */
export function openEditImprovementDialog(actor, item, imp, onSave = null) {
  const res = imp.res || {}, cost = imp.cost || {};
  const catOpts = `<option value="">— без категории —</option>` +
    Object.entries(IMP_CATEGORIES).map(([k, def]) => `<option value="${k}" ${k === imp.cat ? "selected" : ""}>${def.label}</option>`).join("");
  const resRows = Object.entries(RESOURCE_TYPES).map(([k, def]) =>
    `<div class="ss-imp-res-row" data-tooltip="${def.label}">
      <div class="ss-imp-res-name"><img src="${RESOURCE_ICONS[k]}"/> <span>${def.label}</span></div>
      <div class="ss-imp-res-inputs">
        <input type="number" class="imp-give" data-res="${k}" value="${Number(res[k]) || 0}" min="0" data-tooltip="Сколько даёт"/>
        <input type="number" class="imp-spend" data-res="${k}" value="${Number(cost[k]) || 0}" min="0" data-tooltip="Своя цена (0 = по формуле)"/>
      </div>
     </div>`).join("");
  new WhDialog({
    title: `Изменить улучшение — ${imp.name}`,
    content: `<div class="ss-gen">
      <label class="ss-gen-field"><span>Название</span><input type="text" id="imp-name" value="${esc(imp.name || "")}"/></label>
      <label class="ss-gen-field"><span>Тип улучшения</span><select id="imp-cat">${catOpts}</select></label>
      <label class="ss-gen-field"><span>Описание</span><input type="text" id="imp-cdesc" value="${esc(imp.desc || "")}"/></label>
      <div class="ss-imp-chks" style="display:flex; gap:14px; margin-top:6px;">
        <label><input type="checkbox" id="imp-hidden" ${imp.hidden ? "checked" : ""}/> Скрыт до разведки</label>
        <label><input type="checkbox" id="imp-secret" ${imp.secret ? "checked" : ""}/> Тайное</label>
      </div>
      <p class="ss-gen-hint">«Даёт» — производство. «Своя цена» — расход вручную (0 = считается по формулам: цепочки + рабочая сила).</p>
      <div class="ss-imp-res-grid">${resRows}</div>
    </div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-pen"></i>', label: "Сохранить",
        callback: async h => {
          const root = domRoot(h);
          const newRes = {}, newCost = {};
          root?.querySelectorAll?.(".imp-give")?.forEach(i  => { const v = Number(i.value) || 0; if (v) newRes[i.dataset.res]  = v; });
          root?.querySelectorAll?.(".imp-spend")?.forEach(i => { const v = Number(i.value) || 0; if (v) newCost[i.dataset.res] = v; });
          const updated = {
            ...imp,
            name: (root?.querySelector?.("#imp-name")?.value || "").trim() || imp.name,
            desc: (root?.querySelector?.("#imp-cdesc")?.value || "").trim(),
            cat: root?.querySelector?.("#imp-cat")?.value || "",
            res: newRes,
            hidden: !!root?.querySelector?.("#imp-hidden")?.checked,
            secret: !!root?.querySelector?.("#imp-secret")?.checked
          };
          if (Object.keys(newCost).length) updated.cost = newCost; else delete updated.cost;
          const list = (item.system.improvements || []).map(x => x.id === imp.id ? updated : x);
          await item.update({ "system.improvements": list });
          ui.notifications.info(`«${item.name}»: улучшение «${updated.name}» изменено.`);
          if (typeof onSave === "function") onSave();
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 480, classes: ["warhammer-dbc", "wh-holo", "wh-sx-dlg"] }).render(true);
}

/** Диалог имперской десятины: уровень изъятия и освобождение по ресурсам. */
export function openTitheDialog(actor, item, onSave = null) {
  const s = item.system;
  const grade = s.tithe || "aptusNon";
  const exempt = new Set(s.titheExempt || []);
  const base = s.resources || {};
  const impBonus = {};
  for (const imp of (s.improvements || [])) {
    const out = improvementOutput(imp);
    for (const k in out) impBonus[k] = (impBonus[k] || 0) + Number(out[k] || 0);
  }
  const produced = Object.keys(RESOURCE_TYPES).filter(k => (Number(base[k]) || 0) > 0 || (impBonus[k] || 0) > 0);
  const gradeOpts = Object.entries(TITHE_GRADES).map(([k, v]) =>
    `<option value="${k}" ${k === grade ? "selected" : ""}>${v} — ${Math.round((TITHE_RATES[k] || 0) * 100)}%</option>`).join("");
  const resRows = produced.length ? produced.map(k =>
    `<label class="ss-tithe-res"><input type="checkbox" class="tithe-exempt" data-res="${k}" ${exempt.has(k) ? "checked" : ""}/>
      <img src="${RESOURCE_ICONS[k]}"/> <span>${RESOURCE_TYPES[k].label}</span></label>`).join("")
    : `<p class="ss-gen-hint">Мир пока ничего не производит — освобождать нечего.</p>`;
  new WhDialog({
    title: `Десятина — ${item.name}`,
    content: `<div class="ss-gen">
      <label class="ss-gen-field"><span>Уровень десятины</span><select id="tithe-grade">${gradeOpts}</select></label>
      <p class="ss-gen-hint">Указанная доля добываемых и производимых ресурсов мира изымается в имперскую десятину. «Aptus Non» — не взимается. Ниже можно освободить отдельные ресурсы, не трогая остальные.</p>
      <div class="ss-gen-field"><span>Освободить от десятины</span><div class="ss-tithe-grid">${resRows}</div></div>
    </div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-landmark"></i>', label: "Применить",
        callback: async h => {
          const root = domRoot(h);
          const g = root?.querySelector?.("#tithe-grade")?.value || "aptusNon";
          const ex = [...(root?.querySelectorAll?.(".tithe-exempt:checked") || [])].map(e => e.dataset.res);
          await item.update({ "system.tithe": g, "system.titheExempt": ex });
          ui.notifications.info(`«${item.name}»: десятина — ${TITHE_GRADES[g]}.`);
          if (typeof onSave === "function") onSave();
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 420, classes: ["warhammer-dbc", "wh-holo", "wh-sx-dlg"] }).render(true);
}
