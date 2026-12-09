// module/sheets/character/listeners/powers.mjs — слушатели листа персонажа (рефакторинг 2026-10-26)
// Вызывается из activateListeners как bindPowers.call(sheet, html) — `this` = лист.
import { imperialFaithByKey } from "../../../constants/imperial-faith.mjs";
import { beginTargeting } from "../../../combat/aim.mjs";
import { SKILL_RANKS } from "../../../constants/characteristics.mjs";
import { SKILLS_DEF } from "../../../constants/skills.mjs";
import { _resolveSoulBurn } from "../../../hooks/soul-burn.mjs";
import { PSY_DISCIPLINES, TECH_DISCIPLINES } from "../../../constants/disciplines.mjs";
import { openLibraryBrowser } from "../../../apps/library-browser.mjs";
import { esc } from "../../../helpers/html.mjs";
import { computeTechUpkeepSummary } from "../../../helpers/tech-preview.mjs";
import { buildPsySustainUpdate } from "../shared.mjs";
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
    // Можно поддерживать только одну Силу навигатора одновременно
    const updates = [];
    for (const it of this.actor.items) {
      if (it.type !== "navigatorPower") continue;
      const want = it.id === id ? on : false;
      if ((it.system.isSustained || false) !== want)
        updates.push({ _id: it.id, "system.isSustained": want });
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
    if (cur.rounds <= 1) await this.actor.unsetFlag("warhammer-dbc", "activePrayer");
    else await this.actor.setFlag("warhammer-dbc", "activePrayer", { ...cur, rounds: cur.rounds - 1 });
  });
  html.find(".fb-active-stop").click(ev => {
    ev.preventDefault();
    this.actor.unsetFlag("warhammer-dbc", "activePrayer");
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

  html.find(".psy-add-btn").click(async ev => {
    ev.preventDefault();
    await openLibraryBrowser(this.actor, {
      title: "Библиотека — Психосилы",
      packs: ["warhammer-dbc.psychic-powers"],
      filter: doc => doc.type === "psychicPower",
      groupBy: doc => PSY_DISCIPLINES[doc.system.discipline]?.label || doc.system.discipline || "Без дисциплины",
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
  html.find(".tech-chat-btn").click(async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await this._postTechMiracleChat(item);
  });
  html.find(".tech-activate-btn").click(ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) this._activateTechMiracle(item, { quick: Boolean(ev.shiftKey) });
  });
  html.find(".cognition-input").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.cognition.value": parseInt(ev.currentTarget.value) || 0 });
  });
  html.find(".energy-input").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.energy.value": parseInt(ev.currentTarget.value) || 0 });
  });
  html.find(".energy-max-input").change(ev => {
    ev.stopPropagation();
    this.actor.update({ "system.energy.max": parseInt(ev.currentTarget.value) || 0 });
  });
  html.find(".cognition-rest-btn").click(async ev => {
    ev.preventDefault();
    const cog = this.actor.system.cognition || { value: 0, max: 0, regen: 0 };
    const regen = Math.max(0, Number(cog.regen) || 0);
    const upkeep = computeTechUpkeepSummary(this.actor);
    const net = Math.max(0, regen - upkeep.cogTotal);
    const cur = Math.max(0, Number(cog.value) || 0);
    const max = Math.max(0, Number(cog.max) || 0);
    const nv = Math.min(max, cur + net);
    await this.actor.update({ "system.cognition.value": nv });
    const parts = [`Когниция: ${cur} → ${nv}/${max} (+${regen} реген`];
    if (upkeep.cogTotal > 0) parts.push(`− ${upkeep.cogTotal} поддержание = +${net}`);
    let note = `${parts.join(" ")})`;
    if (upkeep.energyTotal > 0) note += ` · ⚠ Поддержание Процессов требует ${upkeep.energyTotal} ⚡/ход!`;
    ui.notifications?.info?.(note);
  });
  html.find(".tech-scan-btn").click(() => {
    // Ноосферное Сканирование (стр. 367): тест Tech-Use (P) — от Восприятия, а не Интеллекта!
    const sk  = this.actor.system.skills?.techUse;
    const rankBon = SKILL_RANKS[sk?.rank ?? "untrained"]?.bonus ?? -20;
    const perTot = this.actor.system.characteristics?.per?.total ?? 0;
    const misc   = Number(sk?.misc) || 0;
    this._rollSkill("📡 Ноосферное Сканирование (Tech-Use P)", perTot + rankBon + misc, "per");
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

  html.find(".weapon-attack-roll").click(ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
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
