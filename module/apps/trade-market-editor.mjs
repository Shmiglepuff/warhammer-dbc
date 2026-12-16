// module/apps/trade-market-editor.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Хранилище локальных площадок мира (`customTradeMarkets` / `hiddenTradeMarkets`)
//  и диалог ГМа для добавления / редактирования торговых площадок кампании.
// ════════════════════════════════════════════════════════════════════════════

import {
  TRADE_MARKETS,
  TRADE_MARKET_BY_KEY,
  DEMAND_CATEGORY_LABELS,
  normalizeCustomMarket,
  mergeTradeMarkets
} from "../constants/trade-barter.mjs";
import { esc } from "../helpers/html.mjs";
import { WhDialog } from "../helpers/dialog.mjs";

const NS = "warhammer-dbc";

export function loadWorldCustomMarkets() {
  try {
    const raw = globalThis.game?.settings?.get?.(NS, "customTradeMarkets");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function loadWorldHiddenMarkets() {
  try {
    const raw = globalThis.game?.settings?.get?.(NS, "hiddenTradeMarkets");
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch {
    return [];
  }
}

export function getActiveTradeMarkets() {
  return mergeTradeMarkets(loadWorldCustomMarkets(), loadWorldHiddenMarkets());
}

export async function saveWorldMarket(rawMarket) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Настраивать торговые площадки мира может только ГМ.");
    return null;
  }
  const norm = normalizeCustomMarket(rawMarket);
  if (!norm) return null;
  const cur = loadWorldCustomMarkets().map(m => ({ ...m }));
  const idx = cur.findIndex(m => m?.key === norm.key);
  if (idx >= 0) cur[idx] = norm;
  else cur.unshift(norm);
  await globalThis.game.settings.set(NS, "customTradeMarkets", cur);

  const hidden = loadWorldHiddenMarkets();
  if (hidden.includes(norm.key)) {
    await globalThis.game.settings.set(NS, "hiddenTradeMarkets", hidden.filter(k => k !== norm.key));
  }
  return norm;
}

export async function deleteWorldMarket(key) {
  if (!globalThis.game?.user?.isGM) return false;
  const cur = loadWorldCustomMarkets();
  const next = cur.filter(m => m?.key !== key);
  if (next.length === cur.length) return false;
  await globalThis.game.settings.set(NS, "customTradeMarkets", next);
  return true;
}

export async function toggleHideBuiltinMarket(key, hide = true) {
  if (!globalThis.game?.user?.isGM || !TRADE_MARKET_BY_KEY[key]) return false;
  const set = new Set(loadWorldHiddenMarkets());
  if (hide) set.add(key);
  else set.delete(key);
  await globalThis.game.settings.set(NS, "hiddenTradeMarkets", [...set]);
  return true;
}

export async function restoreAllHiddenMarkets() {
  if (!globalThis.game?.user?.isGM) return false;
  await globalThis.game.settings.set(NS, "hiddenTradeMarkets", []);
  return true;
}

const DEMAND_STATE_META = {
  norm: { mult: null, cls: "is-norm", badge: "×1.0" },
  high: { mult: 1.4,  cls: "is-high", badge: "×1.40" },
  low:  { mult: 0.6,  cls: "is-low",  badge: "×0.60" },
  ban:  { mult: 0,    cls: "is-ban",  badge: "Запрет" }
};

function _demandStateFor(mult) {
  if (mult === 0) return "ban";
  if (Number.isFinite(mult) && mult >= 1.2) return "high";
  if (Number.isFinite(mult) && mult > 0 && mult <= 0.75) return "low";
  return "norm";
}

function _demandBadge(state, mult) {
  if (state === "ban") return "Запрет";
  if (state === "norm") return "×1.0";
  const val = Number.isFinite(mult) ? mult : DEMAND_STATE_META[state].mult;
  return `×${val.toFixed(2)}`;
}

export async function openMarketEditorDialog(initial = null) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Редактировать торговые площадки может только ГМ.");
    return null;
  }
  const isEdit = Boolean(initial && initial.key);
  const src = initial || {
    key: "",
    group: "Площадки мира",
    name: "",
    short: "",
    reqPolicy: "forbidden",
    jurisdiction: "Локальная площадка · Бартер",
    spread: 0.20,
    brokerSkill: 45,
    maxRarity: 3,
    acceptsHeretic: true,
    acceptsXenos: true,
    acceptsContraband: true,
    desc: "",
    demand: {}
  };

  const existingGroups = [...new Set(
    getActiveTradeMarkets().filter(m => m.isCustom).map(m => m.group).filter(Boolean)
  )];
  if (!existingGroups.includes("Площадки мира")) existingGroups.push("Площадки мира");

  const demandEntries = Object.entries(DEMAND_CATEGORY_LABELS).map(([k, lbl]) => {
    const rawM = src.demand?.[k];
    const st = _demandStateFor(rawM);
    const valAttr = rawM != null ? String(rawM) : "";
    return `<button type="button" class="tx-ed-dem ${DEMAND_STATE_META[st].cls}" data-ed-dem="${esc(k)}" data-ed-state="${st}" data-ed-val="${esc(valAttr)}"><span>${esc(lbl)}</span><b>${esc(_demandBadge(st, rawM))}</b></button>`;
  }).join("");

  const policyOpts = [
    ["forbidden", "Только Бартер (реквизиция не действует)"],
    ["imperial_only", "Империум (реквизиция лоялистам, остальным бартер)"],
    ["imperial_or_pact", "Культ Машины (имперский пакт / бартер)"],
    ["chaos_only", "Хаос (дань по Бесчестью −10 / бартер)"]
  ].map(([k, lbl]) => `<option value="${k}" ${src.reqPolicy === k ? "selected" : ""}>${esc(lbl)}</option>`).join("");

  const groupSuggestions = existingGroups.map(g => `<option value="${esc(g)}"></option>`).join("");
  const spreadPct = Math.round((Number(src.spread) || 0.20) * 100);

  const content = `<form class="tx-ed-form" autocomplete="off">
    <div class="tx-ed-grid">
      <label class="tx-ed-span2"><span>Название площадки / торговца *</span>
        <input type="text" name="name" value="${esc(src.name || "")}" placeholder="Напр. Фактория Барона, Подпольный док…" required/>
      </label>
      <label><span>Краткое имя (в чате и сводке)</span>
        <input type="text" name="short" value="${esc(src.short || "")}" placeholder="Авто из названия"/>
      </label>
      <label><span>Группа / Локация</span>
        <input type="text" name="group" list="tx-ed-groups" value="${esc(src.group || "Площадки мира")}" placeholder="Напр. Станция «Порт-Край»"/>
        <datalist id="tx-ed-groups">${groupSuggestions}</datalist>
      </label>
      <label class="tx-ed-span2"><span>Юрисдикция / подпись</span>
        <input type="text" name="jurisdiction" value="${esc(src.jurisdiction || "")}" placeholder="Напр. Независимая станция · Закон силы"/>
      </label>
      <label class="tx-ed-span2"><span>Закон Юрисдикции (Реквизиция)</span>
        <select name="reqPolicy">${policyOpts}</select>
      </label>
      <label><span>Маржа площадки (%)</span>
        <input type="number" name="spreadPct" value="${spreadPct}" min="5" max="60" step="1"/>
      </label>
      <label><span>Навык брокера</span>
        <input type="number" name="brokerSkill" value="${Number(src.brokerSkill) || 45}" min="15" max="95" step="1"/>
      </label>
      <label><span>Потолок редкости (R +0..+5)</span>
        <input type="number" name="maxRarity" value="${Number(src.maxRarity ?? 3)}" min="0" max="5" step="1"/>
      </label>
      <div class="tx-ed-checks tx-ed-span3">
        <label><input type="checkbox" name="acceptsHeretic" ${src.acceptsHeretic ? "checked" : ""}/> Принимает ересь</label>
        <label><input type="checkbox" name="acceptsXenos" ${src.acceptsXenos !== false ? "checked" : ""}/> Принимает ксенотех</label>
        <label><input type="checkbox" name="acceptsContraband" ${src.acceptsContraband !== false ? "checked" : ""}/> Принимает контрабанду</label>
      </div>
      <label class="tx-ed-span3"><span>Описание площадки и условий обмена</span>
        <textarea name="desc" rows="2" placeholder="Кто держит рынок, что здесь ценят и чем опасно нарушать уговор…">${esc(src.desc || "")}</textarea>
      </label>
    </div>
    <div class="tx-ed-dem-head">Матрица спроса · клик по категории переключает: Обычн. → Премия (×1.40) → Дёшево (×0.60) → Запрет</div>
    <div class="tx-ed-dem-grid">${demandEntries}</div>
  </form>`;

  const cycleOrder = ["norm", "high", "low", "ban"];
  return new Promise((resolve) => {
    let settled = false;
    const finish = (v) => { if (!settled) { settled = true; resolve(v); } };

    new WhDialog({
      title: isEdit ? `Настройка площадки: ${src.short || src.name}` : "Новая торговая площадка мира",
      content,
      buttons: {
        save: {
          icon: '<i class="fa-solid fa-check"></i>',
          label: isEdit ? "Сохранить в этом мире" : "Добавить в этот мир",
          default: true,
          callback: async (html) => {
            const root = html instanceof HTMLElement ? html : html?.[0];
            const form = root?.querySelector?.(".tx-ed-form") || root;
            if (!form) return finish(null);
            const val = (n) => form.querySelector(`[name="${n}"]`)?.value ?? "";
            const chk = (n) => Boolean(form.querySelector(`[name="${n}"]`)?.checked);
            const name = String(val("name")).trim();
            if (!name) {
              globalThis.ui?.notifications?.warn?.("Укажите название площадки.");
              return finish(null);
            }
            const demand = {};
            form.querySelectorAll("[data-ed-dem]").forEach(btn => {
              const st = btn.dataset.edState;
              const k = btn.dataset.edDem;
              if (st === "norm") return;
              const rawV = Number(btn.dataset.edVal);
              if (st === "ban") demand[k] = 0;
              else if (Number.isFinite(rawV) && rawV > 0) demand[k] = rawV;
              else demand[k] = DEMAND_STATE_META[st].mult;
            });
            const slug = name.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, "_").replace(/^_|_$/g, "").slice(0, 22) || "market";
            const key = isEdit ? src.key : `world_${slug}_${Date.now().toString(36).slice(-4)}`;
            const saved = await saveWorldMarket({
              key,
              group: String(val("group")).trim() || "Площадки мира",
              name,
              short: String(val("short")).trim(),
              reqPolicy: val("reqPolicy"),
              jurisdiction: String(val("jurisdiction")).trim(),
              spread: (Number(val("spreadPct")) || 20) / 100,
              brokerSkill: Number(val("brokerSkill")) || 45,
              maxRarity: Number(val("maxRarity") || 3),
              acceptsHeretic: chk("acceptsHeretic"),
              acceptsXenos: chk("acceptsXenos"),
              acceptsContraband: chk("acceptsContraband"),
              desc: String(val("desc")).trim(),
              demand
            });
            finish(saved);
          }
        },
        cancel: {
          icon: '<i class="fa-solid fa-xmark"></i>',
          label: "Отмена",
          callback: () => finish(null)
        }
      },
      render: (html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        if (!root) return;
        root.querySelectorAll("[data-ed-dem]").forEach(btn => {
          btn.addEventListener("click", (ev) => {
            ev.preventDefault();
            const curSt = btn.dataset.edState || "norm";
            const nextSt = cycleOrder[(cycleOrder.indexOf(curSt) + 1) % cycleOrder.length];
            const meta = DEMAND_STATE_META[nextSt];
            btn.dataset.edState = nextSt;
            btn.dataset.edVal = meta.mult === null ? "" : String(meta.mult);
            btn.className = `tx-ed-dem ${meta.cls}`;
            const b = btn.querySelector("b");
            if (b) b.textContent = meta.badge;
          });
        });
      },
      close: () => finish(null)
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 640 }).render(true);
  });
}

export function hiddenBuiltinCount() {
  const hidden = new Set(loadWorldHiddenMarkets());
  return TRADE_MARKETS.filter(m => hidden.has(m.key)).length;
}
