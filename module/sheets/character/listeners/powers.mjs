import { navigatorSustainUpdates } from "../../../helpers/navigator.mjs";
// module/sheets/character/listeners/powers.mjs — слушатели листа персонажа (рефакторинг 2026-10-26)
// Вызывается из activateListeners как bindPowers.call(sheet, html) — `this` = лист.
import { imperialFaithByKey } from "../../../constants/imperial-faith.mjs";
import { beginTargeting } from "../../../combat/aim.mjs";
import { SKILL_RANKS } from "../../../constants/characteristics.mjs";
import { SKILLS_DEF } from "../../../constants/skills.mjs";
import { _resolveSoulBurn } from "../../../combat/soul-burn.mjs";
import { PSY_DISCIPLINES, TECH_DISCIPLINES } from "../../../constants/disciplines.mjs";
import { addPsyFocus, removePsyFocus } from "../../../constants/psyker.mjs";
const openLibraryBrowser = (...args) => import("../../../apps/library-browser.mjs").then(m => m.openLibraryBrowser(...args));
import { esc } from "../../../helpers/html.mjs";
import { computeTechUpkeepSummary } from "../../../helpers/tech-preview.mjs";
import { getItemCyberBlockWarning } from "../../../helpers/noosphere-hacking.mjs";
const openCyberHackConsole = (...a) => import("../../../apps/cyber-hack-console.mjs").then(m => m.openCyberHackConsole(...a));
const _noo = () => import("../noosphere-actions.mjs");
const openElectooRechargeDialog = (...a) => _noo().then(m => m.openElectooRechargeDialog(...a));
const openInfoSpeechDialog      = (...a) => _noo().then(m => m.openInfoSpeechDialog(...a));
const openInfoWardingDialog     = (...a) => _noo().then(m => m.openInfoWardingDialog(...a));
const openNoosphericControlDialog = (...a) => _noo().then(m => m.openNoosphericControlDialog(...a));
const postInfoSight             = (...a) => _noo().then(m => m.postInfoSight(...a));
const runNoosphericScan         = (...a) => _noo().then(m => m.runNoosphericScan(...a));
const runTechnomysticAction     = (...a) => _noo().then(m => m.runTechnomysticAction(...a));
import { buildPsySustainUpdate } from "../shared.mjs";
const promptSigillitePsyPurchase = (...a) => import("../psy-dialog.mjs").then(m => m.promptSigillitePsyPurchase(...a));
import { toggleTechSustain } from "../tech-rules.mjs";

export function bindPowers(html) {
  // ── Силы навигатора (вкладка НАВ) ──────────────────────────────────────
  html.find(".nav-add-btn").click(async ev => {
    ev.preventDefault();
    await openLibraryBrowser(this.actor, {
      title: "Библиотека — Силы навигатора",
      packs: ["warhammer-dbc.navigator-powers"],
      filter: doc => doc.type === "navigatorPower",
      groupBy: doc => doc.system.powerKind || "Силы навигатора",
      empty: "Каталог пока пуст. Создайте силу вручную или добавьте её в компендиум «Силы навигатора».",
      custom: { label: "Создать свою", data: { name: "Новая сила навигатора", type: "navigatorPower" } }
    });
  });
  html.find(".nav-activate-btn").click(ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) this._activateNavigatorPower(item);
  });
  html.find(".nav-sustain-cb").change(async ev => {
    ev.stopPropagation();
    const id = ev.currentTarget.dataset.itemId;
    const on = ev.currentTarget.checked;
    const updates = navigatorSustainUpdates(this.actor.items, id, on);
    if (!updates.length && on && !this.actor.items.get(id)?.system.isSustained) {
      ev.currentTarget.checked = false;
      ui.notifications.warn("Снимите обычное поддержание перед применением другой силы.");
    }
    if (updates.length) await this.actor.updateEmbeddedDocuments("Item", updates);
  });

  // ── Истинная Вера и Молитвы («Книга Трона») ────────────────────────────
  html.find(".faith-library-btn").click(async ev => {
    ev.preventDefault();
    await openLibraryBrowser(this.actor, {
      title: "Библиотека — Имперская Вера",
      packs: ["warhammer-dbc.talents"],
      filter: doc => doc.type === "talent" && ["Чудо Веры", "Молитва Воодушевления"].includes(doc.system.specialization),
      groupBy: doc => doc.system.specialization
    });
  });
  html.find(".faith-miracle-btn").click(ev => {
    ev.preventDefault();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) this._activateFaithMiracle(item);
  });
  html.find(".faith-prayer-btn").click(ev => {
    ev.preventDefault();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) this._activateFaithPrayer(item);
  });
  html.find(".faith-null-cb").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.conditions.nullField": ev.currentTarget.checked });
  });
  html.find(".fb-trad-select").change(ev => {
    ev.stopPropagation();
    const t = imperialFaithByKey(ev.currentTarget.value);
    this.actor.update({
      "system.imperialFaith.traditionKey": t?.key || "",
      "system.imperialFaith.tradition": t?.name || "",
      ...(t?.patron ? {} : { "system.imperialFaith.patronSaint": "" })
    });
  });
  html.find(".fb-saint-input").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.imperialFaith.patronSaint": ev.currentTarget.value.trim() });
  });
  html.find(".fb-active-tick").click(async ev => {
    ev.preventDefault();
    const cur = this.actor.getFlag("warhammer-dbc", "activePrayer");
    if (!cur) return;
    if (cur.rounds <= 1) {
      const { stopActivePrayer } = await import("../powers.mjs");
      await stopActivePrayer(this.actor);
    } else {
      await this.actor.setFlag("warhammer-dbc", "activePrayer", { ...cur, rounds: cur.rounds - 1 });
    }
  });
  html.find(".fb-active-stop").click(async ev => {
    ev.preventDefault();
    const { stopActivePrayer } = await import("../powers.mjs");
    await stopActivePrayer(this.actor);
  });
  html.find(".fb-miracle-stop").click(async ev => {
    ev.preventDefault();
    const { stopSustainedMiracle } = await import("../powers.mjs");
    await stopSustainedMiracle(this.actor);
  });
  html.find(".faith-spend-btn").click(async ev => {
    ev.preventDefault();
    const kind = ev.currentTarget.dataset.spend;
    if (!kind) return;
    const { spendTrueFaithAction } = await import("../powers.mjs");
    await spendTrueFaithAction(this.actor, kind);
  });
  html.find(".faith-abhor-reset-btn").click(async ev => {
    ev.preventDefault();
    const { resetAbhorCorruption } = await import("../powers.mjs");
    await resetAbhorCorruption(this.actor);
  });
  html.find(".fb-remove").click(async ev => {
    ev.preventDefault();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Убрать с листа" },
      classes: ["warhammer-dbc", "wh-holo"],
      rejectClose: false,
      content: `<p>Убрать «${esc(item.name)}» с листа? Опыт не возвращается автоматически.</p>`
    });
    if (ok) await item.delete();
  });

  // ── Псайкана ──────────────────────────────────────────────────────────
  // Базовый PR и Природа Дара редактируются и в ПСИ, и в Развитии — через
  // class-обработчики (без name=), чтобы не было конфликта дублей в форме.
  html.find(".psy-rating-input").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.psyker.rating": parseInt(ev.currentTarget.value) || 0 });
  });
  html.find(".psy-class-select").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.psyker.class": ev.currentTarget.value });
  });

  // ── Фокусы дисциплин (выбор из списка или ввод пользовательского) ──
  html.find(".psy-focus-toggle").click(ev => {
    ev.preventDefault();
    const btn = ev.currentTarget;
    const panel = btn.closest(".pcx-focuses")?.querySelector(".pcx-focus-add");
    if (!panel) return;
    const willOpen = panel.hidden;
    panel.hidden = !willOpen;
    btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    if (willOpen) panel.querySelector(".psy-focus-select")?.focus({ preventScroll: true });
  });
  html.find(".psy-focus-select").change(async ev => {
    ev.stopPropagation();
    const key = String(ev.currentTarget.value || "").trim();
    ev.currentTarget.value = "";
    if (!key) return;
    const res = addPsyFocus(this.actor.system.psyker?.focuses, { key });
    if (!res.added) {
      if (res.reason === "duplicate") ui.notifications?.info?.(`Фокус «${res.entry?.label}» уже добавлен.`);
      return;
    }
    await this.actor.update({ "system.psyker.focuses": res.list });
  });
  const submitCustomFocus = async (rootEl) => {
    const inp = rootEl?.querySelector(".psy-focus-custom");
    const raw = String(inp?.value || "").trim();
    if (!raw) return;
    const res = addPsyFocus(this.actor.system.psyker?.focuses, { customLabel: raw });
    if (!res.added) {
      if (res.reason === "duplicate") ui.notifications?.info?.(`Фокус «${res.entry?.label}» уже добавлен.`);
      return;
    }
    if (inp) inp.value = "";
    await this.actor.update({ "system.psyker.focuses": res.list });
  };
  html.find(".psy-focus-custom-add").click(ev => {
    ev.preventDefault();
    submitCustomFocus(ev.currentTarget.closest(".pcx-focus-add"));
  });
  html.find(".psy-focus-custom").on("keydown", ev => {
    if (ev.key !== "Enter" || ev.isComposing || ev.originalEvent?.isComposing) return;
    ev.preventDefault();
    ev.stopPropagation();
    submitCustomFocus(ev.currentTarget.closest(".pcx-focus-add"));
  });
  html.find(".psy-focus-del").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const id = String(ev.currentTarget.dataset.focusId || "").trim();
    if (!id) return;
    const next = removePsyFocus(this.actor.system.psyker?.focuses, id);
    await this.actor.update({ "system.psyker.focuses": next });
  });

  html.find(".psy-add-btn").click(async ev => {
    ev.preventDefault();
    await openLibraryBrowser(this.actor, {
      title: "Библиотека — Психосилы",
      packs: ["warhammer-dbc.psychic-powers"],
      filter: doc => doc.type === "psychicPower",
      groupBy: doc => PSY_DISCIPLINES[doc.system.discipline]?.label || doc.system.discipline || "Без дисциплины",
      prepare: (data, doc) => promptSigillitePsyPurchase(this.actor, data, doc),
      custom: { label: "Создать свою", data: { name: "Новая психосила", type: "psychicPower" } }
    });
  });
  html.find(".psy-sustain-cb").change(async ev => {
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    // Ручное включение — обычное (платное) поддержание с фиксацией manifestedEPR/bPR/DoS; бесплатный Цикл ставит манифестация.
    if (item) await item.update(buildPsySustainUpdate(this.actor, item, ev.currentTarget.checked));
  });
  html.find(".psy-manifest-btn").click(ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) this._showManifestDialog(item);
  });
  html.find(".psy-sense-btn").click(() => this._rollPsyniscience());
  html.find(".psy-hood-btn").click(() => this._rollPsyWpTest(
    "🛡️ Пси-капюшон",
    "Реакция: встречный тест W+PR×5 — уменьшает Успехи вражеской манифестации на ваши (при равенстве/больше — гасит силу)."));
  html.find(".psy-soulburn-btn").click(() => _resolveSoulBurn(this.actor.id, this.actor.uuid));

  // ── Техночудеса ─────────────────────────────────────────────────────────
  html.find(".tech-add-btn").click(async ev => {
    ev.preventDefault();
    await openLibraryBrowser(this.actor, {
      title: "Библиотека — Техночудеса",
      packs: ["warhammer-dbc.tech-powers"],
      filter: doc => doc.type === "techPower",
      groupBy: doc => `${TECH_DISCIPLINES[doc.system.discipline]?.label || "Без дисциплины"} · ${doc.system.subtype || "Общие техночудеса"}`,
      custom: { label: "Создать своё", data: { name: "Новое Техночудо", type: "techPower" } }
    });
  });
  html.find(".tech-sustain-cb").change(async ev => {
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    await toggleTechSustain(this.actor, item, ev.currentTarget.checked);
  });
  // Славословие: отметка компиляции (X×5 минут; расходуется при успешной активации).
  html.find(".tech-compile-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.update({ "system.compiled": !item.system.compiled });
  });
  html.find(".tech-activate-btn").click(ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) this._activateTechMiracle(item, { quick: Boolean(ev.shiftKey) });
  });
  html.find(".cognition-input, .cognition-max-input, .energy-input, .energy-max-input").on("focus", ev => {
    try { ev.currentTarget.select(); } catch {}
  });
  html.find(".cognition-input").change(ev => {
    ev.stopPropagation();
    const raw = Math.max(0, parseInt(ev.currentTarget.value, 10) || 0);
    const cog = this.actor.system.cognition || {};
    const curMax = Math.max(0, Number(cog.max) || 0);
    const autoMax = Math.max(0, Number(cog.autoMax ?? curMax) || 0);
    if (curMax <= 0 && raw > 0) {
      this.actor.update({
        "system.cognition.bonusMax": raw - autoMax,
        "system.cognition.value": raw
      });
      return;
    }
    const next = curMax > 0 ? Math.min(curMax, raw) : raw;
    ev.currentTarget.value = String(next);
    this.actor.update({ "system.cognition.value": next });
  });
  html.find(".cognition-max-input").change(ev => {
    ev.stopPropagation();
    const txt = String(ev.currentTarget.value ?? "").trim();
    const cog = this.actor.system.cognition || {};
    const autoMax = Math.max(0, Number(cog.autoMax ?? cog.max) || 0);
    if (txt === "") {
      this.actor.update({ "system.cognition.bonusMax": 0 });
      return;
    }
    const desired = Math.max(0, parseInt(txt, 10) || 0);
    this.actor.update({ "system.cognition.bonusMax": desired - autoMax });
  });
  html.find(".cognition-max-reset").click(ev => {
    ev.preventDefault();
    ev.stopPropagation();
    this.actor.update({ "system.cognition.bonusMax": 0 });
  });
  html.find(".energy-input").change(ev => {
    ev.stopPropagation();
    const raw = Math.max(0, parseInt(ev.currentTarget.value, 10) || 0);
    const en = this.actor.system.energy || {};
    const maxTotal = Math.max(0, Number(en.maxTotal ?? en.max) || 0);
    if (maxTotal <= 0 && raw > 0) {
      this.actor.update({
        "system.energy.max": raw,
        "system.energy.value": raw
      });
      return;
    }
    const next = maxTotal > 0 ? Math.min(maxTotal, raw) : raw;
    ev.currentTarget.value = String(next);
    this.actor.update({ "system.energy.value": next });
  });
  html.find(".energy-max-input").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.energy.max": Math.max(0, parseInt(ev.currentTarget.value, 10) || 0) });
  });
  html.find(".cognition-rest-btn").click(async ev => {
    ev.preventDefault();
    const cog = this.actor.system.cognition || { value: 0, max: 0, regen: 0 };
    const regen = Math.max(0, Number(cog.regen) || 0);
    const upkeep = computeTechUpkeepSummary(this.actor);
    const cur = Math.max(0, Number(cog.value) || 0);
    const max = Math.max(0, Number(cog.max) || 0);
    // DoomBC Core стр. 367: сначала регенерация ½I.b до максимума, ЗАТЕМ оплата Процессов и среды Ноосферы.
    const afterRegen = max > 0 ? Math.min(max, cur + regen) : (cur + regen);
    const nv = Math.max(0, afterRegen - upkeep.cogTotal);
    const upd = { "system.cognition.value": nv };
    if (this.actor.system.noosphere?.scannedRound) upd["system.noosphere.scannedRound"] = false;
    await this.actor.update(upd);
    const parts = [`Когниция: ${cur} + ${regen} → ${afterRegen}`];
    if (upkeep.cogTotal > 0) parts.push(`− ${upkeep.cogTotal} поддержание = ${nv}/${max}`);
    else parts.push(`(${nv}/${max})`);
    let note = parts.join(" ");
    if (afterRegen < upkeep.cogTotal) note += " · ⚠ Нехватка Когниции: отключите лишние Процессы!";
    if (upkeep.energyTotal > 0) note += ` · ⚠ Поддержание Процессов требует ${upkeep.energyTotal} ⚡/ход!`;
    ui.notifications?.info?.(note);
  });
  html.find(".tech-scan-btn").click(ev => {
    ev.preventDefault();
    runNoosphericScan(this.actor, { quick: Boolean(ev.shiftKey) });
  });
  html.find(".tech-electoo-btn").click(ev => {
    ev.preventDefault();
    openElectooRechargeDialog(this.actor);
  });
  // ── Ноосфера: подключение, среда, жрецы, 5 действий, Консоль Взлома, Техномистик ──
  html.find(".noos-connect-cb").change(ev => {
    ev.stopPropagation();
    const on = Boolean(ev.currentTarget.checked);
    const upd = { "system.noosphere.connected": on };
    if (!on) upd["system.noosphere.scannedRound"] = false;
    this.actor.update(upd);
  });
  html.find(".noos-env-select").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.noosphere.env": String(ev.currentTarget.value || "standard") });
  });
  html.find(".noos-peers-select").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.noosphere.peersCount": Math.max(1, parseInt(ev.currentTarget.value, 10) || 1) });
  });
  html.find(".noos-action-btn").click(ev => {
    ev.preventDefault();
    const act = ev.currentTarget.dataset.action;
    if (act === "inforech") return openInfoSpeechDialog(this.actor);
    if (act === "infosight") return postInfoSight(this.actor);
    if (act === "nooscan") return runNoosphericScan(this.actor, { quick: Boolean(ev.shiftKey) });
    if (act === "nooscontrol") return openNoosphericControlDialog(this.actor);
    if (act === "infoguard") return openInfoWardingDialog(this.actor);
  });
  html.find(".cyber-hack-console-btn").click(ev => {
    ev.preventDefault();
    openCyberHackConsole(this.actor);
  });
  html.find(".tech-talent-act-btn").click(ev => {
    ev.preventDefault();
    runTechnomysticAction(this.actor, ev.currentTarget.dataset.kind);
  });
  // Кнопки генерации ⚙/⚡ от имплантов Кибернетики Механикум
  html.find(".tech-gen-btn").click(ev => {
    const d = ev.currentTarget.dataset;
    const item = this.actor.items.get(d.itemId);
    this._techGenResource(item, {
      res: d.res, amount: parseInt(d.amount) || 0,
      fromCognition: parseInt(d.fromCog) || 0
    });
  });
  // Тумблеры энергосистем (Печь Плоти / Солнечный Конвертер)
  html.find(".tech-toggle-cb").change(async ev => {
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.setFlag("warhammer-dbc", "techActive", ev.currentTarget.checked);
  });

  html.find(".weapon-equip-cb").change(async ev => {
    ev.stopPropagation();
    const itemId   = ev.currentTarget.dataset.itemId;
    const equipped = ev.currentTarget.checked;
    const item     = this.actor.items.get(itemId);
    if (item) await item.update({ "system.equipped": equipped });
  });

  html.find(".armor-equip-cb").change(async ev => {
    ev.stopPropagation();
    const itemId   = ev.currentTarget.dataset.itemId;
    const equipped = ev.currentTarget.checked;
    const item     = this.actor.items.get(itemId);
    if (item) await item.update({ "system.equipped": equipped });
  });

  html.find(".weapon-attack-roll").click(async ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    const cyberWarn = getItemCyberBlockWarning(item, this.actor);
    if (cyberWarn) {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Оружие выведено из строя / заражено Скрапкодом" },
        classes: ["warhammer-dbc", "wh-holo"],
        rejectClose: false,
        content: `<p>${esc(cyberWarn)}</p><p>Всё равно открыть диалог атаки (например, по решению ГМа)?</p>`,
        yes: { label: "Продолжить" },
        no:  { label: "Отмена" }
      });
      if (!ok) return;
    }
    // Стрельба по клику: у стрелкового/метательного оружия без уже выбранной
    // цели — сперва прицеливание перекрестием, диалог откроется по выбору цели.
    // Ближний бой и уже назначенная цель — сразу диалог (прежнее поведение).
    // Любая атака — сперва перекрестие (как в HUD и колесе действий): клик по цели → окно атаки.
    // Пробел в режиме прицеливания — атака без цели.
    if (canvas?.ready && this.actor.getActiveTokens?.().length) {
      beginTargeting(this.actor, item, () => this._showAttackDialog(item));
    } else {
      this._showAttackDialog(item);
    }
  });
}
