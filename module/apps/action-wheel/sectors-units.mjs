// module/apps/action-wheel/sectors-units.mjs
// Общие утилиты секторов и сектора техники, кораблей, статусов и меню «Ещё».

import { beginTargeting } from "../../combat/aim.mjs";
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

export function moreSector(actor, token, openFoundryHud) {
  const items = [
    { label: "Лист", gi: "open-book", tip: "Открыть лист", ...closeAfter(() => actor.sheet.render(true)) },
    { label: "Цель", gi: "targeted", on: token.isTargeted, tip: "Отметить/снять цель", ...keepOpen(() => token.setTarget(!token.isTargeted, { releaseOthers: false })) },
    { label: "В бой", gi: "crossed-swords", on: token.inCombat, tip: "Добавить в бой / убрать", ...keepOpen(() => token.document.toggleCombatant()) },
    { label: "Меню Foundry", gi: "settings-knobs", tip: "Стандартное меню токена (Shift+ПКМ)", ...closeAfter(() => openFoundryHud(token)) }
  ];
  if (game.user.isGM || tokenVariants(actor).length) {
    items.splice(2, 0, { label: "Облик", gi: "duality-mask", tip: "Сменить облик токена", ...closeAfter(() => showVariantPalette(token.document)) });
  }
  if (game.user.isGM) {
    items.splice(items.length - 1, 0, {
      label: token.document.hidden ? "Показать" : "Скрыть",
      gi: "invisible",
      on: token.document.hidden,
      tip: "Видимость токена для игроков",
      ...keepOpen(() => token.document.update({ hidden: !token.document.hidden }))
    });
  }
  return { key: "more", label: "Ещё", gi: "settings-knobs", hint: "Лист, цель, облик, бой, стандартное меню Foundry (Shift+ПКМ).", items };
}

export function vehicleSectors(actor, token, openFoundryHud) {
  const sh = actor.sheet, sys = actor.system || {};
  const weapons = actor.items.filter(i => i.type === "weapon");
  const sectors = [];
  sectors.push({
    key: "attack", label: "Оружие", gi: "turret",
    hint: "Бортовое вооружение техники. Клик — прицеливание и выстрел.",
    items: weapons.map(w => ({
      label: shortName(w.name, 26), sub: w.system.damage || "", gi: weaponIcon(w),
      tip: `${w.name} · ${w.system.damage || ""}`,
      ...closeAfter(() => beginTargeting(actor, w, () => sh._showVehicleFireDialog?.(w)))
    }))
  });
  const mv = [];
  const vd = sys.derived || {};
  const smallM = Number(vd.movement?.smallMove) || 0;
  const fullM  = Number(vd.movement?.fullMove)  || 0;
  if (smallM > 0) mv.push({ label: "Малый ход", sub: `${smallM} м`, gi: "battle-tank", tip: `Малый ход: ${smallM} м (SPD ${vd.effSpd ?? 0})`, ...closeAfter(() => showRange(token, smallM, "Малый ход")) });
  if (fullM > 0)  mv.push({ label: "Полный ход", sub: `${fullM} м`, gi: "speedometer", tip: `Полный ход: ${fullM} м`, ...closeAfter(() => showRange(token, fullM, "Полный ход")) });
  mv.push({ label: "Инициатива", gi: "d10", tip: "Инициатива техники (по водителю/командиру)", ...closeAfter(() => actor.rollInitiative?.({ createCombatants: true })) });
  sectors.push({ key: "move", label: "Ход", gi: "speedometer", hint: "Скорость и манёвренность техники.", items: mv });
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
      { label: "Инициатива", sub: `1d10 + DT ${d.chars?.detection ?? 0}`, gi: "d10", tip: "Инициатива: 1d10 + DT", ...closeAfter(() => shipInit(actor)) }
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
