// module/sheets/item/armor-history.mjs
// Контекст и слушатели листа брони для хоумрулов «Снятый шлем» и
// «Особенности силовой брони Астартес» (Адептус Тяпляпус).

import {
  HELMETLESS_RULES,
  ARMOUR_HISTORY_TABLES,
  ARMOUR_HISTORY_BY_ID,
  CHAOS_GOD_OPTIONS,
  HERO_TRANCE_MODES,
  UNKNOWN_ORIGIN_ROLLS,
  RECONSTRUCTED_ZONES,
  maxHistoryShift,
  shiftHistoryRoll,
  lookupArmourHistory,
  getArmourHistoryDef,
  isPowerArmourItem,
  isHelmetCapableArmor,
  isHelmetOffEffective,
  reconstructedDeltaFromRoll,
  normalizeReconstructedMods,
  readHeroTranceMode
} from "../../constants/power-armour-history.mjs";
import {
  isHelmetlessEnabled,
  isPowerArmourHistoriesEnabled
} from "../../helpers/houserules.mjs";
import { esc } from "../../helpers/html.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";

const TABLE_KEYS = ["history", "scars", "legend"];

function getParentInfBonus(item) {
  const parent = item?.parent;
  if (!parent) return 0;
  if (parent.type !== "character" && parent.type !== "demonPrince" && parent.type !== "daemon") return 0;
  return Number(parent.system?.characteristics?.inf?.bonus) || 0;
}

/** Собрать контекст хоумрулов брони для `templates/item/parts/armor.hbs`. */
export function applyArmorHistoryContext(item, context) {
  if (item.type !== "armor") return;

  const sys = item.system || {};
  const helmetlessEnabled = isHelmetlessEnabled();
  const historiesEnabled  = isPowerArmourHistoriesEnabled();
  const isPower           = isPowerArmourItem(item);
  const canHelmetToggle   = helmetlessEnabled && isHelmetCapableArmor(item);
  const helmetOffEffective = isHelmetOffEffective(item, { enabled: helmetlessEnabled });
  const showHistories     = historiesEnabled && isPower;

  const infBonus = getParentInfBonus(item);
  const maxShift = maxHistoryShift(infBonus);

  const rawList = Array.isArray(sys.armourHistories) ? sys.armourHistories : [];
  const entries = [];
  const activeIds = new Set();
  let heroEntry = null;

  rawList.forEach((raw, idx) => {
    const def = getArmourHistoryDef(raw);
    if (!def) return;
    activeIds.add(def.id);
    if (def.id === "heros_spirit" && !heroEntry && typeof raw === "object") heroEntry = raw;
    const baseRoll = Number(raw?.roll) || def.min;
    const shiftDelta = Math.trunc(Number(raw?.shiftDelta) || 0);
    const shiftedRoll = Number(raw?.shiftedRoll) || baseRoll;
    const tableMeta = ARMOUR_HISTORY_TABLES[def.table];
    entries.push({
      idx,
      id: def.id,
      table: def.table,
      tableLabel: tableMeta?.label || def.table,
      tableShort: tableMeta?.short || def.table,
      name: def.name,
      rollLabel: def.rollLabel,
      baseRoll,
      shiftedRoll,
      shiftDelta,
      isShifted: shiftDelta !== 0,
      canShiftDown: maxShift > 0 && shiftDelta > -maxShift,
      canShiftUp: maxShift > 0 && shiftDelta < maxShift,
      shortEffect: def.shortEffect,
      description: def.description
    });
  });

  const groups = TABLE_KEYS.map(key => {
    const t = ARMOUR_HISTORY_TABLES[key];
    return {
      key: t.key,
      label: t.label,
      entries: t.entries.map(e => ({
        id: e.id,
        name: e.name,
        rollLabel: e.rollLabel,
        shortEffect: e.shortEffect
      }))
    };
  });

  const reconNorm = normalizeReconstructedMods(sys.reconstructedMods);
  const reconByZone = new Map(reconNorm.rows.map(r => [r.zone, r]));
  const reconstructedRows = RECONSTRUCTED_ZONES.map(z => {
    const row = reconByZone.get(z.key);
    const delta = reconNorm.deltas[z.key] || 0;
    return {
      key: z.key,
      label: z.label,
      roll: row?.roll || 0,
      delta,
      deltaLabel: delta > 0 ? "+1 ОБ" : delta < 0 ? "−1 ОБ" : "±0",
      cls: delta > 0 ? "is-pos" : delta < 0 ? "is-neg" : ""
    };
  });

  const retreatCount = Math.max(0, Math.trunc(Number(sys.retreatCount) || 0));
  const unknownRoll = Math.max(0, Math.min(5, Math.trunc(Number(sys.unknownRoll) || 0)));
  const heroTranceMode = readHeroTranceMode(item, heroEntry);

  const hasPristine      = activeIds.has("pristine");
  const hasHeroSpirit    = activeIds.has("heros_spirit");
  const hasReconstructed = activeIds.has("destroyed_and_reconstructed");
  const hasUnknownOrigin = activeIds.has("unknown_origin");
  const hasUnderGodsGaze = activeIds.has("under_gods_gaze");
  const hasUnvanquished  = activeIds.has("unvanquished");

  context.pa = {
    helmetlessEnabled,
    historiesEnabled,
    isPower,
    canHelmetToggle,
    helmetOff: Boolean(sys.helmetOff),
    helmetOffEffective,
    helmetRulesTip: HELMETLESS_RULES.effects.join(" · "),
    helmetActionTip: `${HELMETLESS_RULES.actionDonDoff} ${HELMETLESS_RULES.actionSealed}`,
    showHistories,
    infBonus,
    maxShift,
    entries,
    groups,
    hasAnyState: hasPristine || hasHeroSpirit || hasReconstructed || hasUnknownOrigin || hasUnderGodsGaze || hasUnvanquished,
    hasPristine,
    pristineSoiled: Boolean(sys.pristineSoiled),
    hasHeroSpirit,
    heroTranceMode,
    heroTranceModes: HERO_TRANCE_MODES,
    hasReconstructed,
    reconstructedRows,
    hasUnknownOrigin,
    unknownRoll,
    unknownOriginOptions: Object.values(UNKNOWN_ORIGIN_ROLLS),
    hasUnderGodsGaze,
    chosenGod: String(sys.chosenGod || ""),
    chaosGodOptions: CHAOS_GOD_OPTIONS,
    hasUnvanquished,
    retreatCount,
    unvanquishedBonus: Math.max(0, 10 - retreatCount)
  };
}

/** Диалог выбора таблицы при выпадении 4 (или 5+4) на 1d5. */
async function pickHistoryTableDialog(title, excludeKeys = []) {
  const choices = TABLE_KEYS
    .filter(k => !excludeKeys.includes(k))
    .map(k => ARMOUR_HISTORY_TABLES[k]);
  if (choices.length === 1) return choices[0].key;

  return foundry.applications.api.DialogV2.wait({
    window: { title, icon: "fa-solid fa-shield-halved" },
    classes: ["warhammer-dbc", "wh-cog", "wh-holo"],
    position: { width: 380 },
    content: `<p style="margin:0 0 6px;">Выберите таблицу особенностей силовой брони Астартес:</p>`,
    buttons: choices.map((t, idx) => ({
      action: t.key,
      label: t.label,
      default: idx === 0,
      callback: () => t.key
    })),
    rejectClose: false
  });
}

async function postHistoryChat(item, header, lines, rolls = []) {
  const speaker = item.parent ? ChatMessage.getSpeaker({ actor: item.parent }) : { alias: "Система" };
  await ChatMessage.create(applyChatMode({
    speaker,
    content: `<div class="wh-roll-result">
      <div class="roll-header">${esc(header)} — ${esc(item.name)}</div>
      ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
    </div>`,
    rolls,
    sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, chatMode()));
}

async function rollOnSpecificTable(item, tableKey, extraRolls = [], prefixLines = []) {
  const table = ARMOUR_HISTORY_TABLES[tableKey];
  if (!table) return null;
  const r10 = await new Roll("1d10").evaluate();
  const def = lookupArmourHistory(tableKey, r10.total);
  if (!def) return null;

  const list = foundry.utils.deepClone(item.system.armourHistories || []);
  list.push({
    id: def.id,
    table: def.table,
    roll: r10.total,
    shiftDelta: 0,
    shiftedRoll: r10.total
  });
  await item.update({ "system.armourHistories": list });

  const infB = getParentInfBonus(item);
  const cap = maxHistoryShift(infB);
  const lines = [
    ...prefixLines,
    `Таблица <b>${esc(table.label)}</b> · бросок 1d10: <b>${r10.total}</b> → <b>${esc(def.name)}</b>`,
    `<span style="opacity:.9;">${esc(def.shortEffect)}</span>`,
    ...(cap > 0 ? [`<small>Доступен циклический сдвиг ±${cap} (½ Inf.b ▲) на листе брони.</small>`] : [])
  ];
  await postHistoryChat(item, "Особенность силовой брони", lines, [...extraRolls, r10]);
  return def;
}

/** Привязать слушатели хоумрулов брони на листе предмета. */
export function bindArmorHistoryListeners(sheet, html) {
  const item = sheet.item;
  if (item.type !== "armor") return;

  // ── Тумблер «Снятый шлем» ─────────────────────────────────────────────────
  html.find(".pa-helmet-toggle").on("change", async ev => {
    ev.stopPropagation();
    await item.update({ "system.helmetOff": Boolean(ev.currentTarget.checked) });
  });

  // ── Бросок выбора таблицы (1d5) по точным правилам Doc 2 ──────────────────
  html.find(".pa-roll-table-btn").on("click", async ev => {
    ev.preventDefault();
    const r5 = await new Roll("1d5").evaluate();
    const val = r5.total;

    if (val === 1 || val === 2 || val === 3) {
      const tk = TABLE_KEYS[val - 1];
      await rollOnSpecificTable(item, tk, [r5], [`Выбор таблицы (1d5): <b>${val}</b> → ${esc(ARMOUR_HISTORY_TABLES[tk].label)}`]);
      return;
    }

    if (val === 4) {
      const picked = await pickHistoryTableDialog("Выбор таблицы (1d5 = 4)");
      if (!picked) return;
      await rollOnSpecificTable(item, picked, [r5], [`Выбор таблицы (1d5): <b>4</b> — выбор игрока (${esc(ARMOUR_HISTORY_TABLES[picked].label)})`]);
      return;
    }

    // val === 5: бросить дважды по 1d5 до двух разных результатов (повторные 5 игнорируются).
    const allRolls = [r5];
    const subResults = [];
    const seen = new Set();
    let guard = 0;
    while (subResults.length < 2 && guard < 30) {
      guard++;
      const rr = await new Roll("1d5").evaluate();
      allRolls.push(rr);
      if (rr.total === 5) continue;
      if (seen.has(rr.total)) continue;
      seen.add(rr.total);
      subResults.push(rr.total);
    }

    const pickedTables = [];
    for (const num of subResults) {
      if (num >= 1 && num <= 3) {
        pickedTables.push(TABLE_KEYS[num - 1]);
      } else if (num === 4) {
        const chosen = await pickHistoryTableDialog(
          "1d5 = 5 → выпала 4 (выберите вторую таблицу)",
          pickedTables
        );
        if (chosen) pickedTables.push(chosen);
      }
    }
    if (!pickedTables.length) return;

    const list = foundry.utils.deepClone(item.system.armourHistories || []);
    const lines = [
      `Выбор таблицы (1d5): <b>5</b> — двойной результат (повторные 5 не учитываются): <b>${subResults.join(" и ")}</b>`
    ];
    for (const tk of pickedTables) {
      const r10 = await new Roll("1d10").evaluate();
      allRolls.push(r10);
      const def = lookupArmourHistory(tk, r10.total);
      if (!def) continue;
      list.push({
        id: def.id,
        table: def.table,
        roll: r10.total,
        shiftDelta: 0,
        shiftedRoll: r10.total
      });
      lines.push(
        `Таблица <b>${esc(ARMOUR_HISTORY_TABLES[tk].label)}</b> · 1d10: <b>${r10.total}</b> → <b>${esc(def.name)}</b> (${esc(def.shortEffect)})`
      );
    }
    await item.update({ "system.armourHistories": list });
    await postHistoryChat(item, "Двойная особенность силовой брони", lines, allRolls);
  });

  // ── Прямой бросок 1d10 по конкретной таблице ──────────────────────────────
  html.find(".pa-roll-specific-btn").on("click", async ev => {
    ev.preventDefault();
    const tk = ev.currentTarget.dataset.table;
    if (!tk || !ARMOUR_HISTORY_TABLES[tk]) return;
    await rollOnSpecificTable(item, tk);
  });

  // ── Ручное добавление особенности из выпадашки ────────────────────────────
  html.find(".pa-manual-select").on("change", ev => ev.stopPropagation());
  html.find(".pa-add-manual-btn").on("click", async ev => {
    ev.preventDefault();
    const id = html.find(".pa-manual-select").val();
    const def = ARMOUR_HISTORY_BY_ID[id];
    if (!def) return;
    const list = foundry.utils.deepClone(item.system.armourHistories || []);
    list.push({
      id: def.id,
      table: def.table,
      roll: def.min,
      shiftDelta: 0,
      shiftedRoll: def.min
    });
    await item.update({ "system.armourHistories": list });
  });

  // ── Циклический сдвиг (−1 / +1 в пределах ½ Inf.b ▲) ──────────────────────
  html.find(".pa-shift-btn").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.idx);
    const step = Math.trunc(Number(ev.currentTarget.dataset.step) || 0);
    if (!Number.isInteger(idx) || !step) return;
    const list = foundry.utils.deepClone(item.system.armourHistories || []);
    const raw = list[idx];
    const def = getArmourHistoryDef(raw);
    if (!def) return;
    const infB = getParentInfBonus(item);
    const cap = maxHistoryShift(infB);
    if (cap <= 0) return;

    const baseRoll = Number(raw?.roll) || def.min;
    const curDelta = Math.trunc(Number(raw?.shiftDelta) || 0);
    const nextDelta = Math.max(-cap, Math.min(cap, curDelta + step));
    const nextRoll = shiftHistoryRoll(baseRoll, infB, nextDelta);
    const tableKey = raw?.table || def.table;
    const nextDef = lookupArmourHistory(tableKey, nextRoll);
    if (!nextDef) return;

    list[idx] = {
      ...(typeof raw === "object" ? raw : {}),
      id: nextDef.id,
      table: nextDef.table,
      roll: baseRoll,
      shiftDelta: nextDelta,
      shiftedRoll: nextRoll
    };
    await item.update({ "system.armourHistories": list });
  });

  // ── Удаление особенности ──────────────────────────────────────────────────
  html.find(".pa-remove-btn").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.idx);
    if (!Number.isInteger(idx)) return;
    const list = (item.system.armourHistories || []).filter((_, i) => i !== idx);
    await item.update({ "system.armourHistories": list });
  });

  // ── Состояние: Первозданный (Запятнана) ───────────────────────────────────
  html.find(".pa-pristine-cb").on("change", async ev => {
    ev.stopPropagation();
    await item.update({ "system.pristineSoiled": Boolean(ev.currentTarget.checked) });
  });

  // ── Состояние: Дух героя (Боевой транс) ───────────────────────────────────
  html.find(".pa-trance-select").on("change", async ev => {
    ev.stopPropagation();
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

  // ── Состояние: Уничтоженный и восстановленный (1d10×4 зоны) ───────────────
  html.find(".pa-reconstructed-roll-btn").on("click", async ev => {
    ev.preventDefault();
    const mods = [];
    const rolls = [];
    const parts = [];
    for (const z of RECONSTRUCTED_ZONES) {
      const r = await new Roll("1d10").evaluate();
      rolls.push(r);
      const delta = reconstructedDeltaFromRoll(r.total);
      mods.push({ zone: z.key, roll: r.total, delta });
      const dStr = delta > 0 ? "+1 ОБ" : delta < 0 ? "−1 ОБ" : "без изм.";
      parts.push(`${esc(z.label)}: <b>${r.total}</b> (${dStr})`);
    }
    await item.update({ "system.reconstructedMods": mods });
    await postHistoryChat(item, "Уничтоженный и восстановленный (1d10×4)", [parts.join(" · ")], rolls);
  });

  // ── Состояние: Неизвестное происхождение (1d5) ────────────────────────────
  html.find(".pa-unknown-roll-btn").on("click", async ev => {
    ev.preventDefault();
    const r = await new Roll("1d5").evaluate();
    const spec = UNKNOWN_ORIGIN_ROLLS[r.total];
    await item.update({ "system.unknownRoll": r.total });
    await postHistoryChat(
      item,
      "Неизвестное происхождение (1d5)",
      [`Бросок 1d5: <b>${r.total}</b> → <b>${esc(spec?.label || "")}</b>`],
      [r]
    );
  });
  html.find(".pa-unknown-select").on("change", async ev => {
    ev.stopPropagation();
    const val = Math.max(0, Math.min(5, parseInt(ev.currentTarget.value, 10) || 0));
    await item.update({ "system.unknownRoll": val });
  });

  // ── Состояние: Под взглядом богов (выбор Покровителя) ─────────────────────
  html.find(".pa-god-select").on("change", async ev => {
    ev.stopPropagation();
    await item.update({ "system.chosenGod": String(ev.currentTarget.value || "") });
  });

  // ── Состояние: Непобедимый (счётчик отступлений) ──────────────────────────
  html.find(".pa-retreat-btn").on("click", async ev => {
    ev.preventDefault();
    const step = Math.trunc(Number(ev.currentTarget.dataset.step) || 0);
    const cur = Math.max(0, Math.trunc(Number(item.system.retreatCount) || 0));
    await item.update({ "system.retreatCount": Math.max(0, cur + step) });
  });
}
