// module/apps/action-wheel/sectors-units.mjs
// Общие утилиты секторов и сектора техники, кораблей, статусов и меню «Ещё».

import { beginTargeting } from "../../combat/aim.mjs";
import { _performSwerve, showRamDialog, showTerrainDialog, showRepairDialog } from "../../combat/vehicle.mjs";
import { splitName } from "../../constants/power-colors.mjs";
import { shipHudData, _rollInit as shipInit } from "../ship-hud.mjs";
import { tokenVariants, showVariantPalette } from "../token-variants.mjs";
import { isNightShip, voidTerror, hasVoidNode, stepVoidTerror, resetVoidTerror, wailDialog, cages, takers, seerCell } from "../../nightlords/void-hunt.mjs";
import { showRange } from "./canvas-overlays.mjs";

export const SYS = "warhammer-dbc";

export function weaponIcon(w) {
  const n = String(w.name || "").toLowerCase(), c = w.system?.weaponClass;
  if (/болт/.test(n)) return "bolter-gun";
  if (/огнем|прометий|flamer/.test(n)) return "flamethrower";
  if (/лаз|лас|las|плазм|мельт/.test(n)) return "laser-gun";
  if (/пулем|автопуш|миниган|stub|autocannon/.test(n)) return "minigun";
  if (/пистол|револьв/.test(n)) return "pistol-gun";
  if (/ракет|гранатом|missile/.test(n)) return "missile-launcher";
  if (/дробов|shotgun/.test(n)) return "shotgun-rounds";
  if (/цепн|chain/.test(n)) return "chainsaw";
  if (/нож|кинжал|клинок кинж|dagger|knife/.test(n)) return "plain-dagger";
  if (/топор|axe/.test(n)) return "battle-axe";
  if (/алебард|копь|глеф|halberd|spear|glaive/.test(n)) return "halberd";
  if (/молот|hammer|булав|mace/.test(n)) return "warhammer";
  if (/меч|клинок|sword|blade/.test(n)) return "energy-sword";
  if (/гранат/.test(n)) return "stick-grenade";
  if (c === "melee") return "crossed-swords";
  if (c === "thrown") return "stick-grenade";
  if (c === "pistol") return "pistol-gun";
  return "crosshair";
}

export const shortName = (n, max = 28) => {
  const s = String(n || "").replace(/\s*\(.*?\)\s*/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
};
export const ruShort = (n, max = 28) => shortName(splitName(n).ru || n, max);

export function closeAfter(fn) { return { run: fn, close: true }; }
export function keepOpen(fn) { return { run: fn, close: false }; }

export function statusSector(actor) {
  const list = (CONFIG.statusEffects || []).filter(s => s.id && s.hud !== false);
  return {
    key: "status", label: "Статус", gi: "heart-beats",
    hint: "Клик — включить/снять состояние. Колесо остаётся открытым.",
    items: list.map(s => ({
      label: game.i18n.localize(s.name || s.label || s.id), img: s.img, on: actor.statuses?.has(s.id),
      tip: game.i18n.localize(s.name || s.label || s.id) + (s.description ? `\n${s.description}` : ""),
      ...keepOpen(() => actor.toggleStatusEffect?.(s.id))
    }))
  };
}

export function isMultiTokenWheelOn() {
  try { return game.settings.get(SYS, "actionWheelMultiToken") !== false; }
  catch { return true; }
}

/**
 * Определить целевую группу токенов для массовых действий сектора «Ещё» («В бой», «Скрыть», «Цель»).
 * Если включена настройка и выделено >1 токена (включая текущий), применяем ко всем выделенным.
 */
export function resolveBatchTokens(token, controlled = globalThis.canvas?.tokens?.controlled, enabled = isMultiTokenWheelOn()) {
  if (!token) return [];
  if (!enabled || !Array.isArray(controlled) || controlled.length <= 1) return [token];
  const contains = controlled.some(t => t === token || (t?.id && t.id === token.id));
  return contains ? controlled.filter(Boolean) : [token];
}

export async function batchToggleCombat(targets) {
  const list = (targets || []).filter(Boolean);
  const docs = list.map(t => t.document).filter(Boolean);
  if (!docs.length) return;
  if (docs.length === 1) return docs[0].toggleCombatant();
  const allIn = list.every(t => Boolean(t.inCombat ?? t.document?.inCombat));
  const wantIn = !allIn;
  const DocCls = globalThis.CONFIG?.Token?.documentClass ?? globalThis.TokenDocument;
  if (wantIn && typeof DocCls?.createCombatants === "function") {
    const toAdd = docs.filter(d => !d.inCombat);
    if (toAdd.length) return DocCls.createCombatants(toAdd);
    return;
  }
  if (!wantIn && typeof DocCls?.deleteCombatants === "function") {
    const toDel = docs.filter(d => d.inCombat);
    if (toDel.length) return DocCls.deleteCombatants(toDel);
    return;
  }
  for (const d of docs) {
    if (Boolean(d.inCombat) !== wantIn) await d.toggleCombatant();
  }
}

export async function batchToggleHidden(targets) {
  const docs = (targets || []).map(t => t?.document).filter(Boolean);
  if (!docs.length) return;
  const allHidden = docs.every(d => Boolean(d.hidden));
  const nextHidden = !allHidden;
  if (docs.length === 1) return docs[0].update({ hidden: nextHidden });
  const byScene = new Map();
  for (const d of docs) {
    const sc = d.parent;
    if (!sc) continue;
    if (!byScene.has(sc)) byScene.set(sc, []);
    byScene.get(sc).push({ _id: d.id, hidden: nextHidden });
  }
  if (byScene.size) {
    await Promise.all([...byScene.entries()].map(([sc, updates]) => sc.updateEmbeddedDocuments("Token", updates)));
  } else {
    await Promise.all(docs.map(d => d.update({ hidden: nextHidden })));
  }
}

export function batchToggleTarget(targets) {
  const list = (targets || []).filter(Boolean);
  if (!list.length) return;
  const allTargeted = list.every(t => Boolean(t.isTargeted));
  const next = !allTargeted;
  list.forEach((t, i) => t.setTarget?.(next, { releaseOthers: false, groupSelection: i < list.length - 1 }));
}

export function moreSector(actor, token, openFoundryHud) {
  const batch = resolveBatchTokens(token);
  const multi = batch.length > 1;
  const subN = multi ? `${batch.length} ток.` : "";
  const allTargeted = batch.every(t => Boolean(t.isTargeted));
  const allInCombat = batch.every(t => Boolean(t.inCombat ?? t.document?.inCombat));
  const allHidden = batch.every(t => Boolean(t.document?.hidden));

  const items = [
    { label: "Лист", gi: "open-book", tip: "Открыть лист", ...closeAfter(() => actor.sheet.render(true)) },
    {
      label: "Цель",
      sub: subN,
      gi: "targeted",
      on: allTargeted,
      tip: multi
        ? (allTargeted ? `Снять цель со всех выделенных (${batch.length})` : `Отметить целью все выделенные токены (${batch.length})`)
        : "Отметить/снять цель",
      ...keepOpen(() => batchToggleTarget(batch))
    },
    {
      label: allInCombat ? "Из боя" : "В бой",
      sub: subN,
      gi: "crossed-swords",
      on: allInCombat,
      tip: multi
        ? (allInCombat ? `Убрать все выделенные токены (${batch.length}) из боя` : `Добавить все выделенные токены (${batch.length}) в бой`)
        : "Добавить в бой / убрать",
      ...keepOpen(() => batchToggleCombat(batch))
    },
    { label: "Меню Foundry", gi: "settings-knobs", tip: "Стандартное меню токена (Shift+ПКМ)", ...closeAfter(() => openFoundryHud(token)) }
  ];
  if (game.user.isGM || tokenVariants(actor).length) {
    items.splice(2, 0, { label: "Облик", gi: "duality-mask", tip: "Сменить облик токена", ...closeAfter(() => showVariantPalette(token.document)) });
  }
  if (game.user.isGM) {
    items.splice(items.length - 1, 0, {
      label: allHidden ? "Показать" : "Скрыть",
      sub: subN,
      gi: "invisible",
      on: allHidden,
      tip: multi
        ? (allHidden ? `Показать все выделенные токены (${batch.length}) игрокам` : `Скрыть все выделенные токены (${batch.length}) от игроков`)
        : "Видимость токена для игроков",
      ...keepOpen(() => batchToggleHidden(batch))
    });
  }
  const hint = multi
    ? `Выделено токенов: ${batch.length} — «Цель», «В бой» и «Скрыть» сработают на все выделенные.`
    : "Лист, цель, облик, бой, стандартное меню Foundry (Shift+ПКМ).";
  return { key: "more", label: "Ещё", gi: "settings-knobs", hint, items };
}

export function vehicleSectors(actor, token, openFoundryHud) {
  const sh = actor.sheet, sys = actor.system || {};
  const weapons = actor.items.filter(i => i.type === "weapon");
  const sectors = [];
  const atkItems = [];
  for (const w of weapons) {
    const isMelee = w.system.weaponClass === "melee" || w.system.weaponClass === "thrown";
    const cur = Number(w.system.magazineCur) || 0, max = Number(w.system.magazineMax) || 0;
    const unlimited = cur > 9999 || max > 9999;
    const hasMag = !isMelee && max > 0 && !unlimited;
    const dry = hasMag && cur <= 0;
    const subParts = [w.system.damage || "", hasMag ? `${cur}/${max}` : ""].filter(Boolean);
    atkItems.push({
      group: "Вооружение",
      label: shortName(w.name, 26), sub: subParts.join(" · "), gi: weaponIcon(w),
      off: dry,
      tip: `${w.name} · ${w.system.damage || ""}${hasMag ? ` · магазин ${cur}/${max}` : ""}`,
      ...closeAfter(() => beginTargeting(actor, w, () => sh._showVehicleFireDialog?.(w)))
    });
    if (hasMag && cur < max) {
      atkItems.push({
        group: "Перезарядка",
        label: `Перезарядить: ${shortName(w.name, 16)}`, sub: `${cur}/${max}`, gi: "reload-gun-barrel",
        tip: `Перезарядить ${w.name} из боекомплекта`,
        ...closeAfter(() => sh._reloadVehicleWeapon?.(w))
      });
    }
  }
  sectors.push({
    key: "attack", label: "Оружие", gi: "turret",
    hint: "Бортовое вооружение и перезарядка техники.",
    items: atkItems
  });
  const mv = [];
  const vd = sys.derived || {};
  const smallM = Number(vd.movement?.smallMove) || 0;
  const fullM  = Number(vd.movement?.fullMove)  || 0;
  if (smallM > 0) mv.push({ label: "Малый ход", sub: `${smallM} м`, gi: "battle-tank", tip: `Малый ход: ${smallM} м (SPD ${vd.effSpd ?? 0})`, ...closeAfter(() => showRange(token, smallM, "Малый ход")) });
  if (fullM > 0)  mv.push({ label: "Полный ход", sub: `${fullM} м`, gi: "speedometer", tip: `Полный ход: ${fullM} м`, ...closeAfter(() => showRange(token, fullM, "Полный ход")) });
  mv.push({ label: "Вираж", sub: vd.swerveDisabled ? "недоступен" : `Operate ${vd.swerveMod >= 0 ? "+" : ""}${vd.swerveMod ?? 0}`, gi: "run", off: !!vd.swerveDisabled, tip: "Реакция: уклонение техники от попадания", ...closeAfter(() => _performSwerve(actor)) });
  mv.push({ label: "Таран", gi: "battering-ram", tip: "Таран машиной", ...closeAfter(() => showRamDialog(actor)) });
  mv.push({ label: "Ландшафт", gi: "mountain-road", tip: "Проверка трудного ландшафта (Operate)", ...closeAfter(() => showTerrainDialog(actor)) });
  mv.push({ label: "Ремонт", gi: "spanner", tip: "Полевой ремонт техники", ...closeAfter(() => showRepairDialog(actor)) });
  mv.push({ label: "Инициатива", gi: "d10", tip: "Инициатива техники (по водителю/командиру)", ...closeAfter(() => actor.rollInitiative?.({ createCombatants: true })) });
  sectors.push({ key: "move", label: "Ход и манёвр", gi: "speedometer", hint: "Скорость, вираж, таран, ландшафт и ремонт техники.", items: mv });
  sectors.push(statusSector(actor));
  sectors.push(moreSector(actor, token, openFoundryHud));
  return sectors;
}

export function shipSectors(actor, token, openFoundryHud) {
  const sh = actor.sheet, d = shipHudData(actor);
  const sectors = [];
  sectors.push({
    key: "fire", label: "Огонь", gi: "bright-explosion",
    hint: "Наведите на орудие — на карте видны сектор обстрела, зоны дальности (+10 / 0 / −10) и цели в дуге.",
    items: d.guns.map(g => ({
      label: shortName(g.name, 30),
      sub: `S${g.strength} · ${g.damage}${g.range ? ` · ${g.range} ПЕ` : ""}`,
      arc: g.arcKey,
      arcAbbr: g.arcAbbr,
      wType: g.wKey,
      range: Number(g.range) || 0,
      gi: g.wKey === "lance" ? "lightning-helix" : g.wKey === "torpedo" ? "rocket" : g.wKey === "nova" ? "sun" : g.wKey === "bay" ? "jet-fighter" : "bright-explosion",
      off: g.down,
      tip: `${g.name} · ${g.arcLabel}\nS${g.strength} · ${g.damage} · крит ${g.crit} · ${g.range} ПЕ (макс. ${(Number(g.range) || 0) * 2} ПЕ)${g.down ? "\nУЗЕЛ НЕ РАБОТАЕТ" : ""}`,
      ...closeAfter(() => { const it = actor.items.get(g.id); if (it) sh._aimAndFire?.(it); })
    }))
  });
  sectors.push({
    key: "orders", label: "Приказы", gi: "megaphone",
    hint: "Боевые действия корабля: залп, турели, таран, абордаж, крит, инициатива.",
    items: [
      { label: "Залп", sub: "макробатареи", gi: "bright-explosion", tip: "Залп макробатарей дуги", ...closeAfter(() => sh._showSalvoDialog?.()) },
      { label: "Турели", sub: `TR ${d.chars?.turretRating ?? 0}`, gi: "turret", tip: "Турели — защита от торпед и малых судов", ...closeAfter(() => sh._showTurretDialog?.()) },
      { label: "Таран", sub: `SPD ${d.chars?.speed ?? 0}`, gi: "rocket", tip: "Таран", ...closeAfter(() => sh._showRamDialog?.()) },
      { label: "Абордаж", gi: "two-shadows", tip: "Абордаж", ...closeAfter(() => sh._showBoardingDialog?.()) },
      { label: "Крит", gi: "explosion-rays", tip: "Бросок по таблице критических попаданий", ...closeAfter(() => sh._rollShipCrit?.()) },
      { label: "Инициатива", sub: `1d10 + DT.b ${Math.floor(Math.max(0, Number(d.chars?.detection) || 0) / 10)}`, gi: "d10", tip: `Инициатива: 1d10 + бонус DT (${d.chars?.detection ?? 0})`, ...closeAfter(() => shipInit(actor)) }
    ]
  });
  if (isNightShip(actor)) {
    const vt = voidTerror(actor);
    const hunt = [
      { label: "Погасить огни", sub: `Ужас ${vt}/5 → +1`, gi: "blindfold", off: vt >= 5, tip: "СР незамеченным на Тихом ходу в 5 ПЕ от жертвы: +1 Ужас пустоты", ...keepOpen(() => stepVoidTerror(actor, 1)) },
      { label: "Сброс охоты", sub: `Ужас ${vt} → 0`, gi: "cycle", off: vt === 0, tip: "Охота завершена — обнулить Ужас пустоты", ...keepOpen(() => resetVoidTerror(actor)) }
    ];
    if (hasVoidNode(actor, "Вокс-Хор Мучеников")) hunt.push({ label: "Вопль в эфире", sub: "−CM в 10 ПЕ", gi: "radio-tower", tip: "Вокс-Хор Мучеников: Intimidate/Interrogate +0", ...closeAfter(() => wailDialog(actor)) });
    if (hasVoidNode(actor, "Клетки Распятых")) hunt.push({ label: "Клетки Распятых", sub: "−1d5 CM", gi: "falling", tip: "Первый СР боя: враги теряют 1d5 CM", ...closeAfter(() => cages(actor)) });
    if (hasVoidNode(actor, "Отсеки Похитителей")) hunt.push({ label: "Похитители", sub: "+1d5 CP", gi: "crossed-chains", tip: "После Абордажа: +1d5 CP за счёт рабов", ...closeAfter(() => takers(actor)) });
    if (hasVoidNode(actor, "Келья Провидца")) hunt.push({ label: "Келья Провидца", sub: "W+0 · СР", gi: "all-seeing-eye", tip: "В начале СР: тест W+0 — ГМ раскрывает намерение вражеского корабля", ...closeAfter(() => seerCell(actor)) });
    sectors.push({
      key: "voidhunt", label: "Охота", gi: "batwing-emblem",
      hint: `Liber Noctis — Охота в пустоте: Ужас пустоты ${vt}/5 (+${vt * 5} Command при Абордаже).`,
      items: hunt
    });
  }
  sectors.push({
    key: "shields", label: "Щиты", gi: "energy-shield",
    hint: "Управление пустотными щитами корабля.",
    items: [
      {
        label: d.vsDown ? "Поднять щиты" : "Схлопнуть щиты",
        sub: `Щиты ${d.vsNow}/${d.vsBase}`,
        gi: "energy-shield", on: !d.vsDown,
        tip: "Пустотные щиты: схлопнуты / восстановлены",
        ...keepOpen(() => actor.update({ "system.voidShieldsDown": !actor.system.voidShieldsDown }))
      }
    ]
  });
  sectors.push({
    key: "crew", label: "Экипаж", gi: "conversation",
    hint: "Бунт, подавление, мораль и пополнение экипажа.",
    items: [
      { label: "Тест бунта", gi: "mailed-fist", tip: "Проверка на бунт экипажа", ...closeAfter(() => sh._rollMutiny?.()) },
      { label: "Подавить бунт", gi: "gavel", tip: "Подавление бунта", ...closeAfter(() => sh._showMutinyQuell?.()) },
      { label: "Мораль", sub: `CM ${d.crew.cm}/${d.crew.cmMax}`, gi: "heart-plus", tip: "Восстановление морали экипажа", ...closeAfter(() => sh._showCrewRecovery?.("morale")) },
      { label: "Пополнить", sub: `CP ${d.crew.cp}%`, gi: "upgrade", tip: "Пополнение численности экипажа", ...closeAfter(() => sh._showCrewRecovery?.("population")) }
    ]
  });
  sectors.push(moreSector(actor, token, openFoundryHud));
  return sectors;
}
