// module/apps/gm-console/combat-enhancements.mjs
// Расширения Трекера боя (#combat) под Warhammer 40k (аддитивно к module/combat/tracker.mjs):
//  • Молниеносный режим (Lightning), Группировка массовки (Group Mooks)
//  • 40k Превосходство числом (+10/+20) и Залповый огонь (Outnumbering & Volley)
//  • Пакетные операции над выделенными токенами (Batch Tokens)
//  • Анти-спойлер имён (hiddenName), быстрый поповер Ран, сворачиваемый Мини-статблок,
//    Отложить ход (Hold Turn), Next-Up напоминание и поддержка уровней сцены Foundry v14.

import { evalTest, testOpts } from "../../helpers/test.mjs";
import { batchUpdateActors, batchUpdateTokens } from "../../helpers/batch-update.mjs";
import { executeQuickAttack } from "../../combat/auto-combat/quick-attack.mjs";
import { SYS, esc, setting, signedMod, refuse } from "./util.mjs";
import { broadcast } from "./sockets.mjs";
import { postSimpleCard, hiddenAliasOf } from "./cards.mjs";
import {
  applyDamage, applyHealing, getConditions, toggleCondition, getCombatantMiniStatblock
} from "./adapter.mjs";

const expandedStatblocks = new Set();
let _wired = false;

/** Расчёт бонуса Превосходства числом по канону Warhammer 40k (2:1 → +10, 3:1+ → +20). */
export function computeOutnumberingBonus(attackerCount, mode = "melee") {
  if (mode !== "melee") return 0;
  const n = Math.max(0, Math.floor(Number(attackerCount) || 0));
  if (n >= 3) return 20;
  if (n >= 2) return 10;
  return 0;
}

/** Сгруппировать инициативу однотипных врагов (например, «Культист (1)..(5)»). */
export async function groupMookInitiatives(combat = globalThis.game?.combat) {
  if (!globalThis.game?.user?.isGM) return refuse("Группировка доступна только ГМу.");
  if (!combat?.combatants?.size) return refuse("Нет активного боя.");
  const normBase = (s) => String(s ?? "").replace(/\s*(?:\(\d+\)|#\d+|\[\d+\]|\d+)$/, "").trim().toLowerCase();
  const buckets = new Map();
  for (const c of combat.combatants) {
    if (c.isDefeated || !c.actor || c.actor.hasPlayerOwner) continue;
    if (!Number.isFinite(c.initiative)) continue;
    const key = normBase(c.name || c.actor.name);
    if (!key) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(c);
  }
  const updates = [];
  let groups = 0;
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0));
    const lead = list[0].initiative;
    groups++;
    for (let i = 1; i < list.length; i++) {
      const nextInit = Number((lead - i * 0.01).toFixed(2));
      if (list[i].initiative !== nextInit) updates.push({ _id: list[i].id, initiative: nextInit });
    }
  }
  if (!updates.length) {
    globalThis.ui?.notifications?.info?.("Однотипные враги уже сгруппированы или нет повторов.");
    return 0;
  }
  await combat.updateEmbeddedDocuments("Combatant", updates);
  globalThis.ui?.notifications?.info?.(`Сгруппировано отрядов: ${groups} (бойцов: ${updates.length}).`);
  return groups;
}

/** Пакетная правка всех выделенных токенов сцены (урон / лечение / усталость / статус / скрытость). */
export async function openBatchTokensDialog() {
  if (!globalThis.game?.user?.isGM) return refuse("Пакетная правка доступна только ГМу.");
  const tokens = globalThis.canvas?.tokens?.controlled ?? [];
  if (!tokens.length) return refuse("Выделите один или несколько токенов на сцене.");
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const stOpts = `<option value="">— не менять —</option>`
    + getConditions().map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("");
  const preview = tokens.slice(0, 6).map(t => t.name).join(", ") + (tokens.length > 6 ? ` (+${tokens.length - 6})` : "");

  const data = await DialogV2.prompt({
    window: { title: `Массовая правка токенов (${tokens.length})` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <div class="gmc-span2 gmc-small"><b>Выделено:</b> ${esc(preview)}</div>
      <label><span>Урон (через броню / Blast)</span><input type="number" name="blastDmg" value="0" min="0"></label>
      <label><span>Пробитие (Pen)</span><input type="number" name="pen" value="0" min="0"></label>
      <label><span>Прямой урон (−Раны)</span><input type="number" name="directDmg" value="0" min="0"></label>
      <label><span>Исцеление (+Раны)</span><input type="number" name="heal" value="0" min="0"></label>
      <label><span>Δ Усталость</span><input type="number" name="fat" value="0" step="1"></label>
      <label><span>Статус WH_STATUSES</span><select name="status">${stOpts}</select></label>
      <label><span>Действие со статусом</span><select name="stMode"><option value="add">Наложить</option><option value="remove">Снять</option></select></label>
      <label style="flex-direction:row;align-items:center;gap:6px;margin-top:16px"><input type="checkbox" name="toggleHidden"><span>Переключить скрытость</span></label>
    </div>`,
    ok: {
      label: "Применить ко всем",
      callback: (_e, btn) => {
        const f = btn.form.elements;
        return {
          blastDmg: Number(f.blastDmg.value) || 0,
          pen: Number(f.pen.value) || 0,
          directDmg: Number(f.directDmg.value) || 0,
          heal: Number(f.heal.value) || 0,
          fat: Number(f.fat.value) || 0,
          status: f.status.value,
          stMode: f.stMode.value,
          toggleHidden: f.toggleHidden.checked
        };
      }
    },
    rejectClose: false
  });
  if (!data) return 0;

  const fatBatch = [];
  const hiddenBatch = [];
  for (const tok of tokens) {
    const a = tok.actor;
    if (a) {
      if (data.blastDmg > 0) await applyDamage(a, { rawDamage: data.blastDmg, penetration: data.pen, damageType: "blast", weaponName: "Взрыв / Массовый урон" });
      if (data.directDmg > 0) await applyDamage(a, { direct: true, amount: data.directDmg });
      if (data.heal > 0) await applyHealing(a, data.heal);
      if (data.fat) {
        const cur = Number(a.system?.fatigue?.value) || 0;
        fatBatch.push({ actor: a, patch: { "system.fatigue.value": Math.max(0, cur + data.fat) } });
      }
      if (data.status) await toggleCondition(a, data.status, data.stMode === "add");
    }
    if (data.toggleHidden && tok.document) hiddenBatch.push({ tokenDoc: tok.document, patch: { hidden: !tok.document.hidden } });
  }
  if (fatBatch.length) await batchUpdateActors(fatBatch);
  if (hiddenBatch.length) await batchUpdateTokens(hiddenBatch);
  globalThis.ui?.notifications?.info?.(`Обработано токенов: ${tokens.length}.`);
  return tokens.length;
}

/** 40k Превосходство числом (+10/+20) и Залповый огонь группы выделенных врагов. */
export async function openOutnumberingVolleyDialog() {
  if (!globalThis.game?.user?.isGM) return refuse("Доступно только ГМу.");
  let attackers = (globalThis.canvas?.tokens?.controlled ?? []).filter(t => t?.actor);
  if (attackers.length < 2 && globalThis.game?.combat?.combatants?.size) {
    attackers = [...globalThis.game.combat.combatants]
      .filter(c => !c.isDefeated && c.actor && !c.actor.hasPlayerOwner && c.token?.object)
      .map(c => c.token.object);
  }
  if (attackers.length < 2) {
    return refuse("Выделите на сцене минимум 2 токена атакующих (или начните бой с 2+ врагами).");
  }
  const target = [...(globalThis.game?.user?.targets ?? [])][0] ?? null;
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;

  const data = await DialogV2.prompt({
    window: { title: `40k Залп / Превосходство (${attackers.length} бойцов)` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <div class="gmc-span2 gmc-small"><b>Атакующие (${attackers.length}):</b> ${esc(attackers.slice(0, 6).map(t => t.name).join(", "))}${attackers.length > 6 ? "…" : ""}<br>
        <b>Цель:</b> ${target ? esc(target.name) : "<i>не выбрана (нажмите T на цели для прямого урона)</i>"}</div>
      <label><span>Тип атаки</span><select name="mode"><option value="melee">Ближний бой (WS + Превосходство ${signedMod(computeOutnumberingBonus(attackers.length, "melee"))})</option><option value="ranged">Залповый огонь (BS)</option></select></label>
      <label><span>Доп. модификатор</span><input type="number" name="mod" value="0" step="5"></label>
      <label><span>Формула урона попадания</span><input type="text" name="dmgFormula" value="1d10+3"></label>
      <label><span>Пробитие (Pen)</span><input type="number" name="pen" value="0" min="0"></label>
    </div>`,
    ok: {
      label: "Выполнить залп",
      callback: (_e, btn) => ({
        mode: btn.form.elements.mode.value,
        mod: Number(btn.form.elements.mod.value) || 0,
        dmgFormula: btn.form.elements.dmgFormula.value.trim() || "1d10+3",
        pen: Number(btn.form.elements.pen.value) || 0
      })
    },
    rejectClose: false
  });
  if (!data) return null;

  const charKey = data.mode === "melee" ? "ws" : "bs";
  const outBonus = computeOutnumberingBonus(attackers.length, data.mode);
  const rows = [];
  let hits = 0;
  let totalDmg = 0;

  for (const tok of attackers) {
    const a = tok.actor;
    const base = Number(a.system?.characteristics?.[charKey]?.total) || Number(a.system?.characteristics?.[charKey]?.base) || 35;
    const thr = base + outBonus + data.mod;
    const r = await new globalThis.Roll("1d100").evaluate();
    const ev = evalTest(r.total, thr, testOpts(a, charKey));
    let dmgVal = 0;
    if (ev.success) {
      hits++;
      const dr = await new globalThis.Roll(data.dmgFormula).evaluate();
      dmgVal = dr.total;
      totalDmg += dmgVal;
    }
    rows.push(`<tr>
      <td>${esc(tok.name)}</td>
      <td>${r.total}/${thr}</td>
      <td class="${ev.success ? "roll-success" : "roll-failure"}">${ev.success ? `Попал (+${ev.deg}) · <b>${dmgVal}</b>` : `Промах`}</td>
    </tr>`);
  }

  const headSub = `${data.mode === "melee" ? `Превосходство ${signedMod(outBonus)}` : "Залповый огонь"} · Попаданий: ${hits}/${attackers.length}`;
  const body = `<table class="gmc-mini-tbl"><thead><tr><th>Боец</th><th>d100</th><th>Итог</th></tr></thead><tbody>${rows.join("")}</tbody></table>
    <p style="margin:6px 0 0"><b>Всего попаданий:</b> ${hits} · <b>Суммарный сырой урон:</b> ${totalDmg} (Pen ${data.pen})</p>`;

  await postSimpleCard(null, target ? `Залп → ${target.name}` : "Групповой залп врагов", body, {
    subtitle: headSub,
    icon: "fa-solid fa-users-rays"
  });
  return { hits, totalDmg };
}

async function openRowVitalPopover(actor) {
  if (!globalThis.game?.user?.isGM || !actor) return;
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const isHorde = actor.type === "horde";
  const isVeh = actor.type === "vehicle";
  const lbl = isHorde ? "Магнитуда" : (isVeh ? "Структура" : "Раны");
  const cur = isHorde ? (actor.system?.magnitude?.value ?? 0) : (isVeh ? (actor.system?.structure?.value ?? 0) : (actor.system?.wounds?.value ?? 0));
  const max = isHorde ? (actor.system?.magnitude?.start ?? 0) : (isVeh ? (actor.system?.structure?.max ?? 0) : (actor.system?.wounds?.max ?? 0));

  const res = await DialogV2.prompt({
    window: { title: `${lbl}: ${actor.name} (${cur}/${max})` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <label><span>Урон (−${lbl})</span><input type="number" name="dmg" value="0" min="0" autofocus></label>
      <label><span>Лечение (+${lbl})</span><input type="number" name="heal" value="0" min="0"></label>
      <div class="gmc-span2" style="display:flex;gap:5px;flex-wrap:wrap">
        <button type="button" class="gmc-btn gmc-btn-sm" data-quick-d="-5">−5</button>
        <button type="button" class="gmc-btn gmc-btn-sm" data-quick-d="-1">−1</button>
        <button type="button" class="gmc-btn gmc-btn-sm" data-quick-d="1">+1</button>
        <button type="button" class="gmc-btn gmc-btn-sm" data-quick-d="5">+5</button>
        <button type="button" class="gmc-btn gmc-btn-sm" data-quick-d="full">Полн.</button>
      </div>
    </div>`,
    render: (_ev, app) => {
      app.element?.addEventListener("click", async (ev) => {
        const b = ev.target instanceof Element ? ev.target.closest("[data-quick-d]") : null;
        if (!b) return;
        const v = b.dataset.quickD;
        if (v === "full") await applyHealing(actor, max, { clearFatigue: false });
        else {
          const n = Number(v);
          if (n < 0) await applyDamage(actor, { direct: true, amount: Math.abs(n) });
          else await applyHealing(actor, n);
        }
        app.close();
      });
    },
    ok: {
      label: "Применить",
      callback: (_e, btn) => ({ dmg: Number(btn.form.elements.dmg.value) || 0, heal: Number(btn.form.elements.heal.value) || 0 })
    },
    rejectClose: false
  });
  if (!res) return;
  if (res.dmg > 0) await applyDamage(actor, { direct: true, amount: res.dmg });
  if (res.heal > 0) await applyHealing(actor, res.heal);
}

async function toggleHiddenName(actor) {
  if (!globalThis.game?.user?.isGM || !actor) return;
  const cur = hiddenAliasOf(actor);
  if (cur) {
    await actor.unsetFlag(SYS, "hiddenName");
    globalThis.ui?.notifications?.info?.(`Имя «${actor.name}» раскрыто игрокам.`);
  } else {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const alias = await DialogV2.prompt({
      window: { title: `Скрыть имя: ${actor.name}` },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<label style="display:flex;flex-direction:column;gap:4px"><span>Псевдоним для игроков</span><input type="text" name="alias" value="Неизвестный противник" autofocus></label>`,
      ok: { label: "Скрыть", callback: (_e, btn) => btn.form.elements.alias.value.trim() || "Неизвестный противник" },
      rejectClose: false
    });
    if (alias) await actor.setFlag(SYS, "hiddenName", alias);
  }
  globalThis.ui?.combat?.render?.();
}

async function holdCombatantTurn(combat, cb) {
  if (!combat || !cb || !Number.isFinite(cb.initiative)) return;
  const turns = combat.turns || [];
  const idx = turns.findIndex(t => t.id === cb.id);
  if (idx < 0 || idx >= turns.length - 1) return;
  const next = turns[idx + 1];
  const nextInit = Number(next?.initiative);
  if (!Number.isFinite(nextInit)) return;
  const after = turns[idx + 2];
  const afterInit = Number(after?.initiative);
  const newInit = Number.isFinite(afterInit) && nextInit - afterInit > 0.02
    ? Number(((nextInit + afterInit) / 2).toFixed(2))
    : Number((nextInit - 0.01).toFixed(2));
  await combat.setInitiative(cb.id, newInit);
}

function renderMiniStatblockEl(actor) {
  const sb = getCombatantMiniStatblock(actor);
  if (!sb) return null;
  const box = document.createElement("div");
  box.className = "gmc-mini-stat";
  box.addEventListener("click", (e) => e.stopPropagation());

  const wpns = sb.weapons.map(w =>
    `<button type="button" class="gmc-ms-chip" data-ms-wpn="${esc(w.id)}" data-tooltip="Быстрая атака (${esc(w.dmg)}, Pen ${w.pen})">⚔ ${esc(w.name)}</button>`
  ).join("");
  const sts = sb.statuses.map(s =>
    `<button type="button" class="gmc-ms-chip${s.active ? " is-on" : ""}" data-ms-st="${esc(s.id)}">${esc(s.name)}</button>`
  ).join("");

  box.innerHTML = `<div class="gmc-small">${esc(sb.armorLine)}</div>
    <div class="gmc-small">${esc(sb.vitalsLine)}</div>
    ${wpns ? `<div class="gmc-ms-wpns">${wpns}</div>` : ""}
    ${sts ? `<div class="gmc-ms-sts">${sts}</div>` : ""}`;

  box.addEventListener("click", async (ev) => {
    const wBtn = ev.target instanceof Element ? ev.target.closest("[data-ms-wpn]") : null;
    if (wBtn) {
      const item = actor.items?.get?.(wBtn.dataset.msWpn);
      if (item) await executeQuickAttack(actor, item);
      return;
    }
    const sBtn = ev.target instanceof Element ? ev.target.closest("[data-ms-st]") : null;
    if (sBtn) {
      await toggleCondition(actor, sBtn.dataset.msSt, null);
      globalThis.ui?.combat?.render?.();
    }
  });
  return box;
}

function enhanceCombatTracker(_app, html) {
  const root = html instanceof globalThis.HTMLElement ? html : html?.[0];
  if (!root) return;
  const combat = globalThis.game?.combat;
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const lightning = isGM && Boolean(setting("gmcCombatLightning", false));
  root.classList.toggle("is-gmc-lightning", lightning);

  // 1. Панель инструментов ГМа вверху трекера боя
  if (isGM && combat && !root.querySelector(".gmc-cbt-bar")) {
    const list = root.querySelector(".combat-tracker, ol.directory-list, .directory-list");
    if (list?.parentElement) {
      const bar = document.createElement("div");
      bar.className = "gmc-cbt-bar";
      bar.innerHTML = `
        <button type="button" class="gmc-cbt-btn${lightning ? " is-on" : ""}" data-cb-act="lightning" data-tooltip="Компактный режим «Молния»"><i class="fa-solid fa-bolt"></i> Молния</button>
        <button type="button" class="gmc-cbt-btn" data-cb-act="group" data-tooltip="Сгруппировать инициативу однотипных врагов"><i class="fa-solid fa-layer-group"></i> Групп.</button>
        <button type="button" class="gmc-cbt-btn" data-cb-act="volley" data-tooltip="40k Превосходство (+10/+20) и Залп выделенных врагов"><i class="fa-solid fa-users-rays"></i> Залп</button>
        <button type="button" class="gmc-cbt-btn" data-cb-act="batch" data-tooltip="Пакетный урон / статусы по выделенным токенам"><i class="fa-solid fa-users-gear"></i> Токены</button>
      `;
      bar.addEventListener("click", async (ev) => {
        const b = ev.target instanceof Element ? ev.target.closest("[data-cb-act]") : null;
        if (!b) return;
        const a = b.dataset.cbAct;
        if (a === "lightning") await globalThis.game.settings.set(SYS, "gmcCombatLightning", !lightning);
        else if (a === "group") await groupMookInitiatives(combat);
        else if (a === "volley") await openOutnumberingVolleyDialog();
        else if (a === "batch") await openBatchTokensDialog();
      });
      list.parentElement.insertBefore(bar, list);
    }
  }

  if (!combat) return;

  // 2. Построчное улучшение каждого участника боя
  for (const li of root.querySelectorAll("li.combatant[data-combatant-id]")) {
    const cb = combat.combatants?.get?.(li.dataset.combatantId);
    const actor = cb?.actor;
    if (!cb || !actor) continue;

    // Анти-спойлер для игроков
    const alias = hiddenAliasOf(actor);
    const nameEl = li.querySelector(".token-name h4, .token-name .name");
    if (alias && nameEl) {
      if (!isGM) nameEl.textContent = alias;
      else nameEl.dataset.tooltip = `Скрыто от игроков как: ${alias}`;
    }

    if (!isGM) continue;
    const ctrl = li.querySelector(".combatant-controls") ?? li.querySelector(".token-name");
    if (!ctrl || li.querySelector(".gmc-cbt-tools")) continue;

    const tools = document.createElement("span");
    tools.className = "gmc-cbt-tools";
    tools.addEventListener("click", (e) => e.stopPropagation());

    const mkBtn = (ico, tip, cls, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `gmc-cbt-mini ${cls || ""}`;
      b.dataset.tooltip = tip;
      b.innerHTML = `<i class="${ico}" aria-hidden="true"></i>`;
      b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); fn(); });
      return b;
    };

    tools.append(
      mkBtn("fa-solid fa-heart-pulse", "Быстро изменить Раны / Магнитуду / Структуру", "", () => openRowVitalPopover(actor)),
      mkBtn("fa-solid fa-list-ul", "Мини-статблок (Броня, оружие, статусы)", expandedStatblocks.has(cb.id) ? "is-on" : "", () => {
        if (expandedStatblocks.has(cb.id)) expandedStatblocks.delete(cb.id);
        else expandedStatblocks.add(cb.id);
        globalThis.ui?.combat?.render?.();
      }),
      mkBtn("fa-solid fa-hourglass-half", "Отложить ход (сдвинуть ниже в инициативе)", "", () => holdCombatantTurn(combat, cb))
    );

    if (!actor.hasPlayerOwner) {
      tools.append(mkBtn(alias ? "fa-solid fa-mask" : "fa-regular fa-eye-slash", alias ? `Имя скрыто («${alias}») — раскрыть` : "Скрыть настоящее имя от игроков", alias ? "is-on" : "", () => toggleHiddenName(actor)));
    } else if (combat.combatant?.id === cb.id) {
      tools.append(mkBtn("fa-solid fa-bell", "Напомнить игроку о его ходе", "", () => {
        const userIds = [...(globalThis.game?.users ?? [])].filter(u => !u.isGM && u.active && actor.testUserPermission?.(u, "OWNER")).map(u => u.id);
        if (userIds.length) broadcast("combatNextUp", { userIds, name: actor.name, nudge: true });
        globalThis.ui?.notifications?.info?.(`Напоминание отправлено: ${actor.name}.`);
      }));
    }

    ctrl.append(tools);

    if (expandedStatblocks.has(cb.id)) {
      const sbEl = renderMiniStatblockEl(actor);
      if (sbEl) li.append(sbEl);
    }
  }
}

function handleTurnChange(combat) {
  if (!combat?.started) return;
  // 1. Напоминание Next-Up следующему игроку (отправляет только activeGM)
  if (globalThis.game?.users?.activeGM?.isSelf && Array.isArray(combat.turns) && combat.turns.length > 1) {
    const curIdx = Number(combat.turn) || 0;
    for (let step = 1; step < combat.turns.length; step++) {
      const nextCb = combat.turns[(curIdx + step) % combat.turns.length];
      if (!nextCb || nextCb.isDefeated || nextCb.hidden) continue;
      const actor = nextCb.actor;
      if (actor?.hasPlayerOwner) {
        const userIds = [...(globalThis.game?.users ?? [])]
          .filter(u => !u.isGM && u.active && actor.testUserPermission?.(u, "OWNER"))
          .map(u => u.id);
        if (userIds.length) broadcast("combatNextUp", { userIds, name: actor.name, nudge: false });
      }
      break;
    }
  }

  // 2. Следование за уровнем сцены Foundry v14 (Scene Levels)
  if (setting("gmcCombatFollowLevel", true)) {
    const tokDoc = combat.combatant?.token;
    const sc = globalThis.canvas?.scene;
    if (tokDoc && sc?.levels?.size > 1 && tokDoc.level && sc.viewLevel && sc.level?.id !== tokDoc.level) {
      try { sc.viewLevel(tokDoc.level); } catch { /* ignore */ }
    }
  }
}

export function registerCombatEnhancements() {
  if (_wired || !globalThis.Hooks?.on) return;
  _wired = true;
  globalThis.Hooks.on("renderCombatTracker", enhanceCombatTracker);
  globalThis.Hooks.on("combatTurnChange", handleTurnChange);
}
