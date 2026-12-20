// module/apps/trade-currency-editor.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Хранилище локальных валют мира (`customTradeCurrencies` / `hiddenTradeCurrencies`)
//  и конструктор ГМа (включая опциональные лорные пресеты в 1 клик).
// ════════════════════════════════════════════════════════════════════════════

import {
  BUILTIN_CURRENCIES,
  BUILTIN_CURRENCY_BY_KEY,
  OPTIONAL_CURRENCY_PRESETS,
  CURRENCY_ICON_PRESETS,
  resolveCurrencyIcon,
  normalizeCustomCurrency,
  mergeTradeCurrencies
} from "../constants/trade-currencies.mjs";
import { esc } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { WhDialog } from "../helpers/dialog.mjs";

const NS = "warhammer-dbc";

export function loadWorldCustomCurrencies() {
  try {
    const raw = globalThis.game?.settings?.get?.(NS, "customTradeCurrencies");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function loadWorldHiddenCurrencies() {
  try {
    const raw = globalThis.game?.settings?.get?.(NS, "hiddenTradeCurrencies");
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch {
    return [];
  }
}

export function getActiveTradeCurrencies() {
  return mergeTradeCurrencies(loadWorldCustomCurrencies(), loadWorldHiddenCurrencies());
}

export function hiddenBuiltinCurrencyCount() {
  const hidden = new Set(loadWorldHiddenCurrencies());
  return BUILTIN_CURRENCIES.filter(c => hidden.has(c.key)).length;
}

export async function saveWorldCurrency(rawCurrency) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Настраивать валюты мира может только ГМ.");
    return null;
  }
  const norm = normalizeCustomCurrency(rawCurrency);
  if (!norm) return null;
  const cur = loadWorldCustomCurrencies().map(c => ({ ...c }));
  const idx = cur.findIndex(c => c?.key === norm.key);
  if (idx >= 0) cur[idx] = norm;
  else cur.push(norm);
  await globalThis.game.settings.set(NS, "customTradeCurrencies", cur);

  const hidden = loadWorldHiddenCurrencies();
  if (hidden.includes(norm.key)) {
    await globalThis.game.settings.set(NS, "hiddenTradeCurrencies", hidden.filter(k => k !== norm.key));
  }
  return norm;
}

export async function deleteWorldCurrency(key) {
  if (!globalThis.game?.user?.isGM) return false;
  const cur = loadWorldCustomCurrencies();
  const next = cur.filter(c => c?.key !== key);
  if (next.length === cur.length) return false;
  await globalThis.game.settings.set(NS, "customTradeCurrencies", next);
  return true;
}

export async function toggleHideBuiltinCurrency(key, hide = true) {
  if (!globalThis.game?.user?.isGM || !BUILTIN_CURRENCY_BY_KEY[key]) return false;
  const active = getActiveTradeCurrencies();
  if (hide && active.length <= 1) {
    globalThis.ui?.notifications?.warn?.("Нельзя скрыть последнюю активную валюту.");
    return false;
  }
  const set = new Set(loadWorldHiddenCurrencies());
  if (hide) set.add(key);
  else set.delete(key);
  await globalThis.game.settings.set(NS, "hiddenTradeCurrencies", [...set]);
  return true;
}

export async function restoreAllHiddenCurrencies() {
  if (!globalThis.game?.user?.isGM) return false;
  await globalThis.game.settings.set(NS, "hiddenTradeCurrencies", []);
  return true;
}

/** Диалог ГМа для добавления / редактирования локальной валюты мира (с готовыми пресетами). */
export async function openCurrencyEditorDialog(initial = null) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Редактировать валюты мира может только ГМ.");
    return null;
  }
  const isEdit = Boolean(initial && initial.key);
  const [{ getActiveTradeMarkets }] = await Promise.all([
    import("./trade-market-editor.mjs"),
    ensureStyle("trade")
  ]);
  const markets = getActiveTradeMarkets();
  const src = initial || {
    key: "",
    name: "",
    short: "",
    symbol: "¤",
    ocPerUnit: 0.1,
    tier: "retail",
    tone: "amber",
    heretical: false,
    xenos: false,
    contraband: false,
    boundMarketKey: "",
    desc: "",
    policyRates: { imperial_only: 0.5, forbidden: 1.0, chaos_only: 0 }
  };

  const curIcon = resolveCurrencyIcon(src);
  const presetBtns = !isEdit
    ? `<div class="tx-ed-span3">
        <div class="tx-ed-dem-head">Быстрый лорный шаблон (по желанию)</div>
        <div class="tx-cur-presets">${OPTIONAL_CURRENCY_PRESETS.map(p =>
          `<button type="button" class="cg-raw tx-ed-dem" data-cur-preset="${esc(p.presetKey)}" data-tooltip="${esc(p.desc)}"><span class="tx-cur-pre-lbl"><img class="tx-cur-ico is-xs" src="${esc(resolveCurrencyIcon(p))}" alt="" decoding="async"/> ${esc(p.short)}</span><b>${p.ocPerUnit >= 1 ? `${p.ocPerUnit} ОЦ` : `1/${Math.round(1 / p.ocPerUnit)}`}</b></button>`
        ).join("")}</div>
      </div>`
    : "";

  const iconPickerHtml = `<div class="tx-ed-span3">
    <div class="tx-ed-dem-head">Значок валюты</div>
    <input type="hidden" name="icon" value="${esc(curIcon)}"/>
    <div class="tx-cur-icon-grid">${CURRENCY_ICON_PRESETS.map(p =>
      `<button type="button" class="cg-raw tx-cur-icon-opt${p.icon === curIcon ? " is-on" : ""}" data-cur-icon="${esc(p.icon)}" data-tooltip="${esc(p.label)}"><img src="${esc(p.icon)}" alt="${esc(p.label)}" decoding="async"/></button>`
    ).join("")}</div>
  </div>`;

  const marketOpts = `<option value="">— не привязана (по юрисдикции) —</option>`
    + markets.map(m => `<option value="${esc(m.key)}" ${src.boundMarketKey === m.key ? "selected" : ""}>${esc(m.name)}</option>`).join("");

  const htmlContent = `<form class="tx-ed-form" data-tx-cur-form="1">
    <div class="tx-ed-grid">
      ${presetBtns}
      ${iconPickerHtml}
      <label class="tx-ed-span2"><span>Полное название валюты</span><input type="text" name="name" value="${esc(src.name)}" placeholder="Например: Жетоны вольной станции" required/></label>
      <label><span>Короткое имя</span><input type="text" name="short" value="${esc(src.short)}" placeholder="Жетоны"/></label>
      <label><span>Символ (1–3 зн.)</span><input type="text" name="symbol" value="${esc(src.symbol)}" maxlength="4" placeholder="¤"/></label>
      <label><span>ОЦ за 1 единицу</span><input type="number" name="ocPerUnit" value="${Number(src.ocPerUnit) || 0.1}" min="0.01" max="10000" step="0.05"/></label>
      <label><span>Класс валюты</span>
        <select name="tier">
          <option value="retail" ${src.tier !== "bullion" ? "selected" : ""}>Мелкая розница (быт)</option>
          <option value="bullion" ${src.tier === "bullion" ? "selected" : ""}>Твёрдый слиток / казна</option>
        </select>
      </label>
      <label><span>Курс: Империум</span><input type="number" name="rateImp" value="${src.policyRates?.imperial_only ?? 0.5}" min="0" max="2.5" step="0.05"/></label>
      <label><span>Курс: Фронтир / Бартер</span><input type="number" name="rateFront" value="${src.policyRates?.forbidden ?? 1.0}" min="0" max="2.5" step="0.05"/></label>
      <label><span>Курс: Хаос / Варбанды</span><input type="number" name="rateChaos" value="${src.policyRates?.chaos_only ?? 0}" min="0" max="2.5" step="0.05"/></label>
      <label class="tx-ed-span2"><span>Привязка к площадке (100% там, 20% в других)</span><select name="boundMarketKey">${marketOpts}</select></label>
      <label><span>Оттенок бейджа</span>
        <select name="tone">
          <option value="gold" ${src.tone === "gold" ? "selected" : ""}>Имперское золото</option>
          <option value="amber" ${src.tone === "amber" ? "selected" : ""}>Портовый янтарь</option>
          <option value="bullion" ${src.tone === "bullion" ? "selected" : ""}>Платина / Ауритий</option>
          <option value="steel" ${src.tone === "steel" ? "selected" : ""}>Оружейная сталь</option>
          <option value="chaos" ${src.tone === "chaos" ? "selected" : ""}>Варп-багрянец</option>
          <option value="xenos" ${src.tone === "xenos" ? "selected" : ""}>Ксено-нефрит</option>
          <option value="aeldari" ${src.tone === "aeldari" ? "selected" : ""}>Психокость</option>
        </select>
      </label>
      <div class="tx-ed-checks tx-ed-span3">
        <label><input type="checkbox" name="heretical" ${src.heretical ? "checked" : ""}/> Ересь (запрет в Империуме)</label>
        <label><input type="checkbox" name="xenos" ${src.xenos ? "checked" : ""}/> Ксеноересь (запрет в Империуме)</label>
        <label><input type="checkbox" name="contraband" ${src.contraband ? "checked" : ""}/> Контрабанда</label>
      </div>
      <label class="tx-ed-span3"><span>Описание</span><textarea name="desc" rows="2" placeholder="Лорное описание валюты или средства расчёта…">${esc(src.desc || "")}</textarea></label>
    </div>
  </form>`;

  let savedResult = null;
  let presetRates = src.rates ? { ...src.rates } : {};

  await new Promise((resolve) => {
    new WhDialog({
      title: isEdit ? `Редактор валюты: ${src.short || src.name}` : "Новая валюта мира (Биржа и Кошелёк)",
      content: htmlContent,
      render: (html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        if (!root) return;
        root.addEventListener("click", (ev) => {
          const iconBtn = ev.target?.closest?.("[data-cur-icon]");
          if (iconBtn) {
            const form = root.querySelector("[data-tx-cur-form]");
            const inp = form?.querySelector("[name='icon']");
            if (inp) inp.value = iconBtn.dataset.curIcon || "";
            root.querySelectorAll("[data-cur-icon]").forEach(b => b.classList.toggle("is-on", b === iconBtn));
            return;
          }
          const btn = ev.target?.closest?.("[data-cur-preset]");
          if (!btn) return;
          const p = OPTIONAL_CURRENCY_PRESETS.find(x => x.presetKey === btn.dataset.curPreset);
          if (!p) return;
          const form = root.querySelector("[data-tx-cur-form]");
          if (!form) return;
          form.querySelector("[name='name']").value = p.name;
          form.querySelector("[name='short']").value = p.short;
          form.querySelector("[name='symbol']").value = p.symbol;
          const nextIcon = resolveCurrencyIcon(p);
          const iconInp = form.querySelector("[name='icon']");
          if (iconInp) iconInp.value = nextIcon;
          root.querySelectorAll("[data-cur-icon]").forEach(b => b.classList.toggle("is-on", b.dataset.curIcon === nextIcon));
          form.querySelector("[name='ocPerUnit']").value = p.ocPerUnit;
          form.querySelector("[name='tier']").value = p.tier;
          form.querySelector("[name='tone']").value = p.tone;
          form.querySelector("[name='rateImp']").value = p.policyRates?.imperial_only ?? 0;
          form.querySelector("[name='rateFront']").value = p.policyRates?.forbidden ?? 1;
          form.querySelector("[name='rateChaos']").value = p.policyRates?.chaos_only ?? 0;
          form.querySelector("[name='heretical']").checked = Boolean(p.heretical);
          form.querySelector("[name='xenos']").checked = Boolean(p.xenos);
          form.querySelector("[name='contraband']").checked = Boolean(p.contraband);
          form.querySelector("[name='desc']").value = p.desc || "";
          presetRates = p.rates ? { ...p.rates } : {};
        });
      },
      buttons: {
        save: {
          label: isEdit ? "Сохранить" : "Добавить в мир",
          default: true,
          callback: async (html) => {
            const root = html instanceof HTMLElement ? html : html?.[0];
            const form = root?.querySelector?.("[data-tx-cur-form]");
            if (!form) return resolve();
            const val = (n) => form.querySelector(`[name="${n}"]`)?.value ?? "";
            const chk = (n) => Boolean(form.querySelector(`[name="${n}"]`)?.checked);
            const name = String(val("name")).trim();
            if (!name) {
              globalThis.ui?.notifications?.warn?.("Укажите название валюты.");
              return resolve();
            }
            savedResult = await saveWorldCurrency({
              key: isEdit ? src.key : "",
              name,
              short: String(val("short")).trim() || name,
              symbol: String(val("symbol")).trim() || "¤",
              icon: String(val("icon")).trim(),
              ocPerUnit: Number(val("ocPerUnit")) || 0.1,
              tier: val("tier") || "retail",
              tone: val("tone") || "amber",
              heretical: chk("heretical"),
              xenos: chk("xenos"),
              contraband: chk("contraband"),
              boundMarketKey: String(val("boundMarketKey")).trim(),
              desc: String(val("desc")).trim(),
              rates: presetRates,
              policyRates: {
                imperial_only: Number(val("rateImp")),
                forbidden: Number(val("rateFront")),
                chaos_only: Number(val("rateChaos"))
              }
            });
            resolve();
          }
        },
        cancel: { label: "Отмена", callback: () => resolve() }
      },
      close: () => resolve()
    }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 620 }).render(true);
  });

  return savedResult;
}
