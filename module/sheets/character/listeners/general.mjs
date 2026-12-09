// module/sheets/character/listeners/general.mjs — слушатели листа персонажа (рефакторинг 2026-10-26)
// Вызывается из activateListeners как bindGeneral.call(sheet, html) — `this` = лист.
import { CHARACTERISTICS } from "../../../constants/characteristics.mjs";
import { _charLabel } from "../shared.mjs";
import { esc } from "../../../helpers/html.mjs";
import { UNKNOWN_ORIGIN_ROLLS, getArmourHistoryDef } from "../../../constants/power-armour-history.mjs";
import { chatMode, applyChatMode } from "../../../helpers/utils.mjs";
import { openLibraryBrowser } from "../../../apps/library-browser.mjs";

const DISEASE_GROUP_LABELS = {
  common: "Обычные болезни",
  artificial: "Искусственные болезни",
  warp: "Варп-болезни"
};

export function bindGeneral(html) {
  // ── Мастер создания / повторный выбор элитного архетипа ─────────────────
  html.find(".char-wizard-btn").click(ev => {
    ev.preventDefault();
    const hasSetup = !!this.actor.getFlag("warhammer-dbc", "setupDone")
      || !!this.actor.getFlag("warhammer-dbc", "bestiary")
      || !!this.actor.system?.race
      || !!this.actor.system?.archetype
      || (this.actor.items?.size ?? this.actor.items?.length ?? 0) > 0;
    if (!hasSetup) return this._showCreationWizard();
    foundry.applications.api.DialogV2.wait({
      window: { title: "Развитие персонажа" },
      classes: ["dialog", "warhammer-dbc", "wh-holo"],
      position: { width: 480 },
      content: `<div class="wh-creation-menu"><p>Что нужно сделать с «${esc(this.actor.name)}»?</p>
        <p><b>Создание</b> безопасно дополняет пустые поля и недостающие стартовые способности.<br>
        <b>Элитный архетип</b> открывает Становление с проверкой требований и выдачей преимуществ.</p></div>`,
      buttons: [
        { action: "create", label: "Создание персонажа", icon: "fa-solid fa-user-plus", callback: () => this._showCreationWizard() },
        { action: "elite", label: "Элитный архетип", icon: "fa-solid fa-star", default: true, callback: () => this._showElitePicker(html) }
      ],
      rejectClose: false
    });
  });

  // Тактильные капсулы Очков Судьбы / Бесчестия (клик тратит или восстанавливает).
  html.find(".fate-pip[data-fate-idx]").on("click", async ev => {
    ev.preventDefault();
    if (!this.isEditable) return;
    const idx = Number(ev.currentTarget.dataset.fateIdx);
    if (!Number.isFinite(idx)) return;
    const cur = Number(this.actor.system.fate?.value ?? 0);
    const max = Math.max(0, Number(this.actor.system.fate?.max ?? 0));
    const next = (idx + 1 === cur) ? idx : Math.min(max || idx + 1, idx + 1);
    await this.actor.update({ "system.fate.value": Math.max(0, next) });
  });

  // Раскрытие описания таланта/черты/мутации в выпадающей строке под основной.
  html.find(".ability-detail-toggle").on("click", ev => {
    ev.preventDefault(); ev.stopPropagation();
    const id  = ev.currentTarget.dataset.itemId;
    const row = html.find(`.ability-detail-row[data-item-id="${id}"]`);
    const shown = row.toggle().is(":visible");
    ev.currentTarget.textContent = shown ? "▾" : "▸";
    ev.currentTarget.closest("tr")?.classList.toggle("ability-row-open", shown);
  });

  // ── Геносемя (Астартес) ─────────────────────────────────────────────────
  html.find(".gene-origin-input").change(ev => {
    this.actor.update({ "system.geneSeed.origin": ev.currentTarget.value });
  });
  html.find(".gene-apply-btn").click(async ev => {
    ev.preventDefault();
    await this._applyAstartesRace();
  });
  // Орган Геносемени утрачен/возвращён — эффекты пересчитает актор (physiology.mjs).
  html.find(".gene-organ-toggle").click(async ev => {
    ev.preventDefault();
    const id = ev.currentTarget.dataset.organ;
    const lost = new Set(this.actor.system.geneSeed?.lost || []);
    lost.has(id) ? lost.delete(id) : lost.add(id);
    await this.actor.update({ "system.geneSeed.lost": [...lost] });
    if (id === "betcher") await this._syncGeneOrganItems();
  });
  html.find(".gene-spit-btn").click(async ev => {
    ev.preventDefault();
    await this._syncGeneOrganItems();
  });
  // Книга Трона, гл. VII: Падение и Искупление.
  const fate = () => import("../../../loyalists/fate.mjs");
  const saint = () => import("../../../loyalists/saint.mjs");
  html.find(".loy-saint-adv").click(ev => { ev.preventDefault(); saint().then(m => m.advanceSaint(this.actor)); });
  html.find(".loy-saint-ret").click(ev => { ev.preventDefault(); saint().then(m => m.saintReturn(this.actor)); });
  html.find(".loy-saint-hunt").click(ev => { ev.preventDefault(); saint().then(m => m.saintHunt(this.actor)); });
  html.find(".loy-saint-mir").click(ev => { ev.preventDefault(); const n = Math.max(0, (Number(this.actor.system.saintMiracles) || 0) + Number(ev.currentTarget.dataset.d)); this.actor.update({ "system.saintMiracles": n }); });
  html.find(".loy-sin").click(ev => { ev.preventDefault(); fate().then(m => m.transgression(this.actor)); });
  html.find(".loy-omen").click(ev => { ev.preventDefault(); fate().then(m => m.grantOmen(this.actor)); });
  html.find(".loy-fate").click(ev => { ev.preventDefault(); const k = ev.currentTarget.dataset.fate;
    fate().then(m => (k === "escape" ? m.miraculousEscape : k === "protect" ? m.divineProtection : k === "burn" ? m.burnFate : m.martyrdom)(this.actor)); });
  html.find(".loy-purify").click(ev => { ev.preventDefault(); import("../../../loyalists/corruption.mjs").then(m => m.openPurification(this.actor)); });
  html.find(".loy-fall").click(ev => { ev.preventDefault(); import("../../../loyalists/corruption.mjs").then(m => m.openFall(this.actor)); });
  // Книга Трона, гл. II: Притязание Бога-хозяина и Испытание.
  const throne = () => import("../../../loyalists/throne.mjs");
  html.find(".loy-claim-inc").click(ev => { ev.preventDefault(); throne().then(m => m.shiftClaim(this.actor, 1)); });
  html.find(".loy-claim-dec").click(ev => { ev.preventDefault(); throne().then(m => m.shiftClaim(this.actor, -1)); });
  html.find("[data-claim-set]").click(ev => { const n = Number(ev.currentTarget.dataset.claimSet); this.actor.update({ "system.godClaim": n === Number(this.actor.system.godClaim) ? n - 1 : n }); });
  html.find(".loy-affil").change(ev => throne().then(m => m.setAffiliation(this.actor, ev.currentTarget.dataset.kind, ev.currentTarget.value)));
  html.find(".loy-trial").click(ev => { ev.preventDefault(); throne().then(m => m.rollTrial(this.actor)); });
  html.find(".loy-redeem").click(ev => { ev.preventDefault(); import("../../../loyalists/corruption.mjs").then(m => m.openRedemption(this.actor)); });
  html.find(".legion-apply-btn").click(async ev => {
    ev.preventDefault();
    await this._applyLegion();
  });
  // Цена психосилы (синхронно: вкладки «Развитие» и «ПСИ» → авто-сумма в Опыт).
  html.find(".psy-cost-input, .tech-cost-input").on("change", ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) item.update({ "system.cost": parseInt(ev.currentTarget.value) || 0 });
  });
  // Вкл/выкл включаемой системы силовой брони (бонусы учитываются только во вкл.).
  html.find(".armormod-active-toggle").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.update({ "system.active": !item.system.active });
  });

  // ── Хоумрул «Снятый шлем» и быстрые состояния особенностей силовой брони ──
  html.find(".armor-helmet-toggle").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item?.type === "armor") {
      await item.update({ "system.helmetOff": !item.system.helmetOff });
    }
  });
  html.find(".cbx-pa-chip[data-item-id]").on("click", ev => {
    ev.preventDefault(); ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    item?.sheet?.render(true);
  });
  html.find(".pa-quick-pristine").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item?.type === "armor") {
      await item.update({ "system.pristineSoiled": !item.system.pristineSoiled });
    }
  });
  html.find(".pa-quick-trance").on("change", async ev => {
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item?.type !== "armor") return;
    const mode = String(ev.currentTarget.value || "");
    const list = foundry.utils.deepClone(item.system.armourHistories || []);
    for (let i = 0; i < list.length; i++) {
      const def = getArmourHistoryDef(list[i]);
      if (def?.id === "heros_spirit") {
        list[i] = { ...(typeof list[i] === "object" ? list[i] : { id: def.id, table: def.table, roll: def.min }), tranceMode: mode };
      }
    }
    await item.update({
      "system.heroTrance": Boolean(mode),
      "system.armourHistories": list,
      "flags.warhammer-dbc.heroTranceMode": mode
    });
    if (mode) {
      ui.notifications?.info("Дух героя (транс активен): не забудьте начислить 1к10 очков Порчи после окончания боя!");
    }
  });
  html.find(".pa-quick-unknown").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item?.type !== "armor") return;
    const roll = await new Roll("1d5").evaluate();
    const spec = UNKNOWN_ORIGIN_ROLLS[roll.total];
    await item.update({ "system.unknownRoll": roll.total });
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">Неизвестное происхождение — ${esc(item.name)}</div>
        <div class="roll-threshold">Бросок 1d5: <b>${roll.total}</b> → <b>${esc(spec?.label || "")}</b></div>
      </div>`,
      rolls: [roll],
      sound: CONFIG.sounds.dice
    }, chatMode()));
  });

  // ── Установка мода/системы на носитель (инлайн-выпадашка) ────────────────
  html.find(".gear-mod-install").on("change", async ev => {
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    const targetId = ev.currentTarget.value;
    if (item && targetId) await item.update({ "system.installedOn": targetId });
  });

  // ── Снять мод/систему с носителя ─────────────────────────────────────────
  html.find(".gear-mod-uninstall").on("click", async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    // Снятие также выключает включаемую систему (бонусы не должны висеть).
    if (item) await item.update({ "system.installedOn": "", "system.active": false });
  });
  html.find(".ynnari-apply-btn").click(async ev => {
    ev.preventDefault();
    await this._applyYnnari();
  });
  html.find(".harlequin-apply-btn").click(async ev => {
    ev.preventDefault();
    await this._applyHarlequin();
  });
  // Сворачивание гайда имплантов (состояние держится между перерисовками)
  if (this._geneSeedOpen) {
    html.find(".gene-organs").removeClass("collapsed");
    html.find(".gene-toggle-btn").text("▾ Импланты");
  }
  html.find(".gene-toggle-btn").click(ev => {
    ev.preventDefault();
    this._geneSeedOpen = !this._geneSeedOpen;
    html.find(".gene-organs").toggleClass("collapsed", !this._geneSeedOpen);
    ev.currentTarget.textContent = (this._geneSeedOpen ? "▾" : "▸") + " Импланты";
  });

  // Длительность теперь бросается автоматически при применении препарата
  // (см. _applyDrug). Отдельная кнопка-бросок убрана.

  // ── Страх / Безумие / Порча ────────────────────────────────────────────
  html.find(".fear-roll").click(() => this._rollFear());
  html.find(".trauma-roll").click(() => this._rollTrauma());
  html.find(".disorder-roll, .disorder-roll-btn").click(() => this._rollDisorder());
  html.find(".disorder-add-btn").click(() => this._addDisorderDialog());
  html.find(".disorder-test-btn").click(ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) this._rollDisorderTest(item);
  });
  html.find(".disorder-remove-btn").click(async ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.delete();
  });
  html.find(".disorder-name-link").click(ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) item.sheet?.render(true);
  });

  // ── Болезни ───────────────────────────────────────────────────────────
  html.find(".disease-name-link").click(ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) item.sheet?.render(true);
  });
  html.find(".disease-remove-btn").click(async ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.delete();
  });
  html.find(".disease-active-toggle").click(async ev => {
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (item) await item.update({ "system.active": !item.system.active });
  });
  html.find(".disease-add-btn").click(async () => {
    await openLibraryBrowser(this.actor, {
      title: "Библиотека — Болезни",
      packs: ["warhammer-dbc.diseases"],
      filter: d => d.type === "disease",
      groupBy: d => d.system?.poxFamily
        ? "Семейство Поксов"
        : (DISEASE_GROUP_LABELS[d.system?.diseaseType] || "Болезни"),
      custom: {
        label: "Создать свою",
        data: { name: "Новая болезнь", type: "disease", system: { diseaseType: "warp" } }
      }
    });
  });
  html.find(".corruption-roll").click(() => {
    const wp = this.actor.system.characteristics.wp?.total ?? 0;
    this._rollCharacteristic("Воля (Порча)", "WP", wp, "wp");
  });

  // ── Инициатива ────────────────────────────────────────────────────────
  html.find(".initiative-roll-btn").click(async () => {
    // initiativeMod уже учтён формулой через @initiativeMod (см. CONFIG.Combat.initiative)
    if (!this.actor.inCombat) {
      ui.notifications.warn(`${this.actor.name} не участвует в бою — добавьте токен в трекер инициативы.`);
      return;
    }
    await this.actor.rollInitiative({ createCombatants: false, rerollInitiative: true });
  });

  // ── Смена расы ────────────────────────────────────────────────────────
  html.find(".race-select").change(ev => {
    this.actor.update({ "system.race": ev.currentTarget.value, "system.subrace": "" });
  });

  // ── Бросок характеристики (Shift+клик — мгновенный бросок ±0) ──────────
  html.find(".char-roll").click(ev => {
    const fast  = Boolean(ev.shiftKey);
    const key   = ev.currentTarget.dataset.char;
    if (key === "pf") {                       // Фактор Прибыли — не характеристика
      const pf = Number(this.actor.system.profitFactor) || 0;
      this._rollCharacteristic("Фактор Прибыли", "PF", pf, "pf", true, { fast });
      return;
    }
    const meta  = CHARACTERISTICS[key];
    const total = this.actor.system.characteristics[key]?.total ?? 0;
    this._rollCharacteristic(_charLabel(key, this.actor.system.alignment), meta.abbr, total, key, false, { fast });
  });
}
