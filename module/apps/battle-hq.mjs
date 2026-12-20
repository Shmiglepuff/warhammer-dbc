// module/apps/battle-hq.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  ШТАБ МАСШТАБНЫХ БИТВ («Книга Битв») — лениво загружаемое окно ApplicationV2.
//  Строгая геометрия прокрутки по AGENTS.md: inset:0 + flex-column + min-height:0.
// ═════════════════════════════════════════════════════════════════════════════

import {
  UNIT_TYPES, FORMATION_SCALES, TECH_LEVELS, TRAINING_LEVELS, GEAR_TIERS,
  BATTLE_TERRAINS, BATTLE_ORDERS, KEY_EVENTS,
  buildFormation, resolveFormationClash, applyAttritionAndMorale
} from "../constants/battles.mjs";
import { evalTest } from "../helpers/test.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import { esc } from "../helpers/html.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

let _inst = null;
let _syncWired = false;
export function openBattleHQ(tab = "roster") {
  if (!_syncWired && typeof globalThis.Hooks?.on === "function") {
    _syncWired = true;
    globalThis.Hooks.on("updateSetting", (setting) => {
      if (setting?.key === `warhammer-dbc.${SETTING_KEY}` && _inst?.rendered) {
        _inst.render();
      }
    });
  }
  if (!_inst) _inst = new BattleHQ();
  if (tab) _inst._tab = tab;
  _inst.render({ force: true });
  return _inst;
}

const SETTING_KEY = "battleFormations";

/**
 * Безопасная загрузка ростера: каждая запись разбирается отдельно, битая запись
 * логируется и пропускается; ошибка чтения самой настройки помечается `loadFailed`,
 * чтобы мутации не перезаписали настройку пустым массивом.
 */
export function loadRosterState() {
  let raw;
  try {
    raw = game.settings.get("warhammer-dbc", SETTING_KEY);
  } catch (e) {
    console.error("warhammer-dbc | BattleHQ loadRoster failed:", e);
    return { list: [], loadFailed: true };
  }
  if (raw == null) return { list: [], loadFailed: false };
  if (!Array.isArray(raw)) {
    console.error("warhammer-dbc | BattleHQ battleFormations setting is corrupted (not an array):", raw);
    return { list: [], loadFailed: true };
  }
  const list = [];
  for (let i = 0; i < raw.length; i++) {
    try {
      if (!raw[i] || typeof raw[i] !== "object") throw new Error("Formation entry is not an object");
      list.push(buildFormation(raw[i]));
    } catch (err) {
      console.error(`warhammer-dbc | BattleHQ skipping corrupt formation at index ${i}:`, err, raw[i]);
    }
  }
  return { list, loadFailed: false };
}

function loadRosterForMutation() {
  const res = loadRosterState();
  if (res.loadFailed) {
    ui.notifications?.error("Штаб Битв: не удалось прочитать ростер формирований — изменение отменено для защиты данных.");
    return null;
  }
  return res.list;
}

async function saveRoster(list) {
  if (!game.user.isGM) {
    ui.notifications?.warn("Только ГМ может изменять ростер формирований.");
    return false;
  }
  await game.settings.set("warhammer-dbc", SETTING_KEY, list);
  return true;
}

export class BattleHQ extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-battle-hq",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-battle-hq"],
    window: { title: "Штаб Битв — Масштабные Сражения", resizable: true, icon: "fa-solid fa-chess-rook" },
    position: { width: 980, height: 740 }
  };

  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/battle-hq.hbs" }
  };

  constructor(opts = {}) {
    super(opts);
    this._tab = "roster";
    this._clash = { attackerId: "", defenderId: "", terrain: "open", extraCover: 0, aaCover: 0, surprise: false, orderMod: 0, orbital: "" };
    this._builder = { name: "", side: "ally", unitType: "infMed", scale: "battalion", tech: "modern", training: "tithe", gear: "standard", personnel: 500 };
    this._orderPick = { formationId: "", orderKey: "attack", extraMod: 0 };
    this._busy = false;
  }

  async _runGuarded(label, fn) {
    if (this._busy) return;
    this._busy = true;
    try {
      return await fn();
    } catch (err) {
      console.error(`warhammer-dbc | BattleHQ (${label}):`, err);
      ui.notifications?.error(`Штаб Битв: ${err?.message || "ошибка выполнения действия"}`);
    } finally {
      this._busy = false;
    }
  }

  async _prepareContext() {
    await ensureStyles(["battle-hq", "battle-hq-rt"]);
    const { list: roster, loadFailed } = loadRosterState();
    const hasId = (id) => Boolean(id && roster.some(f => f.id === id));
    if (!hasId(this._clash.attackerId)) this._clash.attackerId = roster[0]?.id || "";
    if (!hasId(this._clash.defenderId)) {
      this._clash.defenderId = (roster[1] && roster[1].id !== this._clash.attackerId ? roster[1].id : roster[0]?.id) || "";
    }
    if (!hasId(this._orderPick.formationId)) this._orderPick.formationId = roster[0]?.id || "";

    const preview = buildFormation(this._builder);
    const enriched = roster.map(f => {
      const mPen = f.isTitan ? 0 : -5 * Math.floor(Math.max(0, f.moraleMax - f.morale) / 20);
      const strPct = f.strengthMax > 0 ? Math.round((f.strength / f.strengthMax) * 100) : 0;
      const morPct = f.moraleMax > 0 ? Math.round((f.morale / f.moraleMax) * 100) : 100;
      const ordObj = BATTLE_ORDERS.find(o => o.key === f.order);
      const terObj = BATTLE_TERRAINS.find(t => t.key === f.terrain);
      return {
        ...f, mPen, strPct, morPct,
        orderLabel: ordObj?.label || f.order,
        terrainLabel: terObj?.label || f.terrain,
        lowMorale: !f.isTitan && f.moraleMax > 0 && f.morale <= Math.floor(f.moraleMax * 0.5)
      };
    });

    return {
      isGM: game.user.isGM,
      loadFailed,
      tab: this._tab,
      isRoster: this._tab === "roster",
      isClash: this._tab === "clash",
      isOrders: this._tab === "orders",
      isEvents: this._tab === "events",
      roster: enriched,
      allies: enriched.filter(f => f.side === "ally"),
      enemies: enriched.filter(f => f.side === "enemy"),
      builder: this._builder,
      preview,
      clash: this._clash,
      orderPick: this._orderPick,
      unitTypes: UNIT_TYPES.map(u => ({ ...u, selected: u.key === this._builder.unitType })),
      scales: FORMATION_SCALES.map(s => ({ ...s, selected: s.key === this._builder.scale })),
      techs: TECH_LEVELS.map(t => ({ ...t, selected: t.key === this._builder.tech })),
      trainings: TRAINING_LEVELS.map(t => ({ ...t, selected: t.key === this._builder.training })),
      gears: GEAR_TIERS.map(g => ({ ...g, selected: g.key === this._builder.gear })),
      terrains: BATTLE_TERRAINS.map(t => ({ ...t, selected: t.key === this._clash.terrain })),
      orders: BATTLE_ORDERS.map(o => ({ ...o, selected: o.key === this._orderPick.orderKey })),
      events: KEY_EVENTS
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    decorateCogFrame(this.element);
    const el = this.element;
    if (!el) return;

    // Вкладки
    el.querySelectorAll("[data-bhq-tab]").forEach(btn => {
      btn.addEventListener("click", () => { this._tab = btn.dataset.bhqTab; this.render(); });
    });

    // Конструктор формирования
    el.querySelectorAll("[data-b-field]").forEach(inp => {
      inp.addEventListener("change", () => {
        const k = inp.dataset.bField;
        if (k === "personnel") {
          const n = parseInt(inp.value, 10);
          this._builder[k] = Number.isFinite(n) ? Math.max(0, n) : 100;
        } else {
          this._builder[k] = inp.value;
        }
        if (k === "scale") {
          const sc = FORMATION_SCALES.find(s => s.key === inp.value);
          if (sc) this._builder.personnel = sc.defaultPersonnel;
        }
        this.render();
      });
    });

    el.querySelector("[data-act='add-formation']")?.addEventListener("click", () => this._runGuarded("add-formation", async () => {
      const list = loadRosterForMutation();
      if (!list) return;
      const created = buildFormation({ ...this._builder, id: foundry.utils.randomID() });
      list.push(created);
      if (!(await saveRoster(list))) return;
      this._builder.name = "";
      this.render();
    }));

    // Действия с формированиями в ростере
    el.querySelectorAll("[data-del-id]").forEach(btn => btn.addEventListener("click", () => this._runGuarded("del-formation", async () => {
      const id = btn.dataset.delId;
      const list = loadRosterForMutation();
      if (!list) return;
      const next = list.filter(f => f.id !== id);
      if (!(await saveRoster(next))) return;
      if (this._clash.attackerId === id) this._clash.attackerId = next[0]?.id || "";
      if (this._clash.defenderId === id) this._clash.defenderId = next[1]?.id || next[0]?.id || "";
      if (this._orderPick.formationId === id) this._orderPick.formationId = next[0]?.id || "";
      this.render();
    })));

    el.querySelectorAll("[data-init-id]").forEach(btn => btn.addEventListener("click", () => this._runGuarded("init-roll", async () => {
      const f = loadRosterState().list.find(x => x.id === btn.dataset.initId);
      if (!f) return;
      const r = await new Roll(`1d10 + ${f.initBonus}`).evaluate();
      await ChatMessage.create(applyChatMode({
        speaker: { alias: "Штаб Битв" },
        content: `<div class="wh-roll-result"><div class="roll-header">⚔️ Инициатива — ${esc(f.name)}</div>
          <div class="roll-threshold">${esc(f.unitLabel)} · Выучка ${f.trainingSkill} (+${f.initBonus})</div>
          <div class="roll-outcome">Инициатива: <b>${r.total}</b></div></div>`,
        rolls: [r], sound: CONFIG.sounds.dice
      }, chatMode()));
    })));

    el.querySelectorAll("[data-morale-id]").forEach(btn => btn.addEventListener("click", () => this._runGuarded("morale-roll", async () => {
      const f = loadRosterState().list.find(x => x.id === btn.dataset.moraleId);
      if (!f) return;
      if (f.isTitan) return ui.notifications.info(`${f.name}: Титаны проходят все тесты Боевого Духа автоматически!`);
      const r = await new Roll("1d100").evaluate();
      const res = evalTest(r.total, f.moraleMax);
      await ChatMessage.create(applyChatMode({
        speaker: { alias: "Штаб Битв" },
        content: `<div class="wh-roll-result"><div class="roll-header">🏳️ Тест Боевого Духа — ${esc(f.name)}</div>
          <div class="roll-threshold">Порог (исходный дух): <b>${f.moraleMax}</b> (текущий ${f.morale}) · 1d100: <b>${r.total}</b></div>
          <div class="roll-outcome">${res.success
            ? `<span class="roll-success">Строй удержан (${res.deg} СУ)!</span>`
            : `<span class="roll-failure">Провал (${res.deg} СП) — ФОРМИРОВАНИЕ БЕЖИТ С ПОЛЯ БОЯ!</span>`}</div></div>`,
        rolls: [r], sound: CONFIG.sounds.dice
      }, chatMode()));
    })));

    el.querySelectorAll("[data-dig-id]").forEach(btn => btn.addEventListener("click", () => this._runGuarded("dig-in", async () => {
      const list = loadRosterForMutation();
      if (!list) return;
      const f = list.find(x => x.id === btn.dataset.digId);
      if (!f) return;
      if (!game.user.isGM) return saveRoster(list);
      let gain = 10;
      const rolls = [];
      if (f.isTank) {
        const r = await new Roll("1d10").evaluate(); rolls.push(r); gain = r.total;
      } else {
        const r = await new Roll("1d100").evaluate(); rolls.push(r);
        gain = evalTest(r.total, f.trainingSkill).success ? 10 : 5;
      }
      f.cover = (Number(f.cover) || 0) + gain;
      if (!(await saveRoster(list))) return;
      await ChatMessage.create(applyChatMode({
        speaker: { alias: "Штаб Битв" },
        content: `<div class="wh-roll-result"><div class="roll-header">🛡️ Окапывание — ${esc(f.name)}</div>
          <div class="roll-outcome">Получено <b>+${gain}</b> очков укрытия (итого укрытие: <b>${f.cover}</b>).</div></div>`,
        rolls, sound: CONFIG.sounds.dice
      }, chatMode()));
      this.render();
    })));

    el.querySelectorAll("[data-adj-id]").forEach(btn => btn.addEventListener("click", () => this._runGuarded("adjust-formation", async () => {
      const list = loadRosterForMutation();
      if (!list) return;
      const f = list.find(x => x.id === btn.dataset.adjId);
      if (!f) return;
      const field = btn.dataset.adjField;
      const delta = parseInt(btn.dataset.adjDelta) || 0;
      if (field === "strength") f.strength = Math.max(0, Math.min(f.strengthMax, f.strength + delta));
      if (field === "morale")   f.morale   = Math.max(0, Math.min(f.moraleMax, f.morale + delta));
      if (field === "cover")    f.cover    = Math.max(0, (f.cover || 0) + delta);
      if (!(await saveRoster(list))) return;
      this.render();
    })));

    // Вкладка «Столкновение»
    el.querySelectorAll("[data-c-field]").forEach(inp => {
      inp.addEventListener("change", () => {
        const k = inp.dataset.cField;
        if (inp.type === "checkbox") this._clash[k] = inp.checked;
        else if (["extraCover", "aaCover", "orderMod"].includes(k)) this._clash[k] = parseInt(inp.value) || 0;
        else this._clash[k] = inp.value;
      });
    });

    el.querySelector("[data-act='run-clash']")?.addEventListener("click", () => this._runClash());

    // Вкладка «Приказы»
    el.querySelectorAll("[data-o-field]").forEach(inp => {
      inp.addEventListener("change", () => {
        const k = inp.dataset.oField;
        this._orderPick[k] = k === "extraMod" ? (parseInt(inp.value) || 0) : inp.value;
      });
    });
    el.querySelector("[data-act='issue-order']")?.addEventListener("click", () => this._issueOrder());

    // Вкладка «Ключевые события»
    el.querySelectorAll("[data-event-post]").forEach(btn => btn.addEventListener("click", () => this._runGuarded("event-post", async () => {
      const ev = KEY_EVENTS.find(e => e.key === btn.dataset.eventPost);
      if (!ev) return;
      await ChatMessage.create(applyChatMode({
        speaker: { alias: "Штаб Битв" },
        content: `<div class="wh-roll-result"><div class="roll-header">⚡ Ключевое событие (${esc(ev.diff)}) — ${esc(ev.label)}</div>
          <div class="roll-threshold"><b>Тест:</b> ${esc(ev.test)}</div>
          <div class="roll-outcome">${esc(ev.desc)}</div>
          <div class="dmg-tb-note">Успех события даёт всем задействованным формированиям +20 на тесты и +1d10 урона в следующем раунде.</div></div>`
      }, chatMode()));
    })));
  }

  async _runClash() {
    return this._runGuarded("run-clash", async () => {
      if (!game.user?.isGM) {
        ui.notifications?.warn("Только ГМ может проводить столкновения формирований.");
        return;
      }
      const list = loadRosterForMutation();
      if (!list) return;
      const c = this._clash;
      const defender = list.find(f => f.id === c.defenderId);
      const attacker = c.orbital ? null : list.find(f => f.id === c.attackerId);
      if (!defender) return ui.notifications.warn("Выберите обороняющееся формирование.");
      if (!c.orbital && !attacker) return ui.notifications.warn("Выберите атакующее формирование.");

      const diceFormula = c.orbital ? "5d10" : `${attacker.diceCount}d10`;
      const onsRoll = await new Roll(diceFormula).evaluate();
      const rolls = [onsRoll];

      const res = resolveFormationClash({
        attacker, defender,
        rollTotal: onsRoll.total,
        terrainKey: c.terrain,
        extraCover: c.extraCover,
        aaCover: c.aaCover,
        surprise: c.surprise,
        orderDamageMod: c.orderMod,
        orbitalMode: c.orbital
      });

      let moraleLoss = 0;
      if (res.moraleDice > 0) {
        const mRoll = await new Roll(`${res.moraleDice}d10`).evaluate();
        rolls.push(mRoll);
        moraleLoss = mRoll.total;
      }
      const attr = applyAttritionAndMorale({
        moraleBefore: defender.morale,
        moraleMax: defender.moraleMax,
        moraleLoss,
        isTitan: defender.isTitan
      });

      defender.strength = res.newStrength;
      if (!defender.isTitan) defender.morale = attr.moraleAfter;
      if (!(await saveRoster(list))) return;

      const atkTitle = c.orbital === "lance" ? "☄️ Орбитальный Лэнс (75+5d10)"
        : c.orbital === "macro" ? "💥 Орбитальная Макробатарея (40+5d10)"
        : `${esc(attacker.name)} (${attacker.onsFormula})`;
      const alerts = [];
      if (res.destroyed) alerts.push("💀 <b>Численность = 0: ФОРМИРОВАНИЕ РАЗБИТО!</b>");
      if (attr.routed) alerts.push("🏳️ <b>Боевой дух = 0: ФОРМИРОВАНИЕ БЕЖИТ!</b>");
      else if (attr.needQuarterCheck) alerts.push("⚠️ <b>Дух ≤ 25%: требуется тест Боевого духа!</b>");
      else if (attr.needHalfCheck) alerts.push("⚠️ <b>Дух ≤ 50%: требуется тест Боевого духа!</b>");
      if (res.orbitalBreak) alerts.push("⚠️ <b>Орбитальный удар:</b> пережившие бегут, если командир не пройдёт Command (F) −40!");

      await ChatMessage.create(applyChatMode({
        speaker: { alias: "Штаб Битв" },
        content: `<div class="wh-roll-result">
          <div class="roll-header">⚔️ Столкновение: ${atkTitle} → ${esc(defender.name)}</div>
          <div class="roll-threshold">Бросок (${diceFormula}): <b>${onsRoll.total}</b> → Наступление (ONS): <b>${res.rawOns}</b>${res.halfAir ? " <i>(½ по авиации)</i>" : ""} · Оборона (DEF + укр. ${res.coverTotal}): <b>${res.defTotal}</b></div>
          <div class="roll-outcome">Урон по Численности: <b>${res.netDamage}</b> · Численность: <b>${res.prevStr} → ${res.newStrength}</b> / ${defender.strengthMax}</div>
          ${!defender.isTitan ? `<div class="roll-threshold">Потеря Духа (${res.moraleDice}d10): <b>−${moraleLoss}</b> → Дух: <b>${attr.moraleAfter} / ${defender.moraleMax}</b>${attr.moralePenalty ? ` (штраф истощения ${attr.moralePenalty})` : ""}</div>` : ""}
          ${alerts.length ? `<div class="roll-allout-note">${alerts.join("<br/>")}</div>` : ""}
        </div>`,
        rolls, sound: CONFIG.sounds.dice
      }, chatMode()));
      this.render();
    });
  }

  async _issueOrder() {
    return this._runGuarded("issue-order", async () => {
      if (!game.user?.isGM) {
        ui.notifications?.warn("Только ГМ может отдавать приказы формированиям.");
        return;
      }
      const list = loadRosterForMutation();
      if (!list) return;
      const f = list.find(x => x.id === this._orderPick.formationId);
      const ord = BATTLE_ORDERS.find(o => o.key === this._orderPick.orderKey);
      if (!f || !ord) return ui.notifications.warn("Выберите формирование и приказ.");

      const mPen = f.isTitan ? 0 : -5 * Math.floor(Math.max(0, f.moraleMax - f.morale) / 20);
      const rolls = [];
      let outcome = `<span>Приказ отдан (тест не требуется).</span>`;
      let orderPassed = true;
      if (ord.test) {
        const thr = f.trainingSkill + ord.mod + mPen + (Number(this._orderPick.extraMod) || 0);
        const r = await new Roll("1d100").evaluate();
        rolls.push(r);
        const res = evalTest(r.total, thr);
        orderPassed = res.success;
        outcome = `Порог (${f.trainingSkill}${ord.mod ? ` ${ord.mod}` : ""}${mPen ? ` ${mPen} истощ.` : ""}${this._orderPick.extraMod ? ` ${this._orderPick.extraMod >= 0 ? "+" : ""}${this._orderPick.extraMod}` : ""}): <b>${thr}</b> · 1d100: <b>${r.total}</b> → ${res.success ? `<span class="roll-success">Успех (${res.deg} СУ)</span>` : `<span class="roll-failure">Провал (${res.deg} СП — приказ не принят)</span>`}`;
      }

      if (orderPassed) {
        f.order = ord.key;
        if (!(await saveRoster(list))) return;
      }

      await ChatMessage.create(applyChatMode({
        speaker: { alias: "Штаб Битв" },
        content: `<div class="wh-roll-result">
          <div class="roll-header">📜 Приказ: ${esc(ord.label)} — ${esc(f.name)}</div>
          <div class="roll-threshold">${outcome}</div>
          <div class="dmg-tb-note">${esc(ord.desc)}</div>
        </div>`,
        rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined
      }, chatMode()));
      this.render();
    });
  }
}
