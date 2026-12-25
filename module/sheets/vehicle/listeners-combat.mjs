// module/sheets/vehicle/listeners-combat.mjs
// Слушатели боевых действий, орудий, оснащения, повреждений, пустотных щитов, Дредноута и Демонических Оболочек.

import { VEHICLE_BREAKAGES, VEHICLE_STATUS_EFFECTS } from "../../constants/vehicle.mjs";
import {
  _performSwerve,
  showRamDialog,
  showTerrainDialog,
  showRepairDialog,
  setVehicleAltitude,
  showVehicleCrashDialog,
  dischargeWaveSerpentShield,
  rechargeWaveSerpentShield
} from "../../combat/vehicle.mjs";
const openLibraryBrowser = (...args) => import("../../apps/library-browser.mjs").then(m => m.openLibraryBrowser(...args));
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { openContextMenu } from "../v2/dom-compat.mjs";

const GEAR_IMG = "systems/warhammer-dbc/assets/actor-icons/vehicle.svg";

/** Перезарядка орудия техники из его боекомплекта (vehicleMount.reloads). */
export async function reloadVehicleWeapon(actor, item) {
  const s = item.system;
  const vm = s.vehicleMount || {};
  const magMax = Number(s.magazineMax) || 0;
  const magCur = Number(s.magazineCur) || 0;
  const reloads = (vm.reloads === undefined || vm.reloads === null || vm.reloads === "")
    ? 10
    : Math.max(0, Number(vm.reloads) || 0);

  if (magMax <= 0) return ui.notifications.info(`${item.name}: у орудия не задан магазин (Магазин макс.).`);
  if (magCur >= magMax) return ui.notifications.info(`${item.name}: магазин уже полон (${magCur}/${magMax}).`);
  if (reloads <= 0) return ui.notifications.warn(`${item.name}: боекомплект пуст — нечем перезаряжать.`);

  await item.update({ "system.magazineCur": magMax, "system.vehicleMount.reloads": reloads - 1 });
  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">🔄 Перезарядка — ${esc(item.name)}</div>
      <div class="roll-outcome"><span class="roll-success">Магазин <b>${magMax}/${magMax}</b> · Боекомплект осталось: <b>${reloads - 1}</b></span></div>
      ${reloads - 1 === 0 ? `<div class="roll-allout-note">Боекомплект этого орудия исчерпан — перезарядка возможна только снаружи/в снабжении.</div>` : ""}
    </div>`
  }, rollMode));
}

/** Тест Рассудка Дредноута (DoomBC Machines). */
async function rollDreadnoughtSanity(actor) {
  const s = actor.system;
  const pilotSeat = (s.stations || []).find(st => (st.role === "pilot" || st.role === "driver") && st.uuid);
  let pilot = null;
  if (pilotSeat?.uuid) {
    try { const d = await fromUuid(pilotSeat.uuid); pilot = d?.actor ?? d; } catch { pilot = null; }
  }
  const wp = pilot?.system?.characteristics?.wp?.total ?? 40;
  const hasPod = actor.items.some(i => i.type === "vehicleGear" && i.system.active !== false && /Hibernation|Гибернац/i.test(i.name));
  const hasIron = pilot?.items?.some(i => i.type === "talent" && /Ironclad Will|Железная Воля/i.test(i.name));
  const hasEternal = Boolean(
    s.derived?.crewTalents?.sanityLossHalved
    || pilot?.items?.some(i => i.type === "talent" && /Eternal Vigil|Вечное Бдение/i.test(i.name))
  );
  const bonus = (hasPod ? 20 : 0) + (hasIron ? 20 : 0);
  const thr = wp + bonus;
  const r = await new Roll("1d100").evaluate();
  const res = evalTest(r.total, thr, pilot ? testOpts(pilot, "wp") : {});
  const curSan = Number(s.dreadnought?.sanity ?? 50);
  const sanityLoss = res.success ? 0 : (hasEternal ? Math.floor(res.deg / 2) : res.deg);
  const nextSan = res.success ? curSan : Math.max(0, curSan - sanityLoss);
  if (!res.success && sanityLoss > 0) await actor.update({ "system.dreadnought.sanity": nextSan });

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">🧠 Тест Рассудка Дредноута — ${esc(actor.name)}</div>
      <div class="roll-threshold">W пилота (${pilot ? esc(pilot.name) : "баз. 40"}): <b>${wp}</b>${bonus ? ` + ${bonus} (Гибернация/Железная Воля)` : ""} → Порог: <b>${thr}</b> · 1d100: <b>${r.total}</b></div>
      <div class="roll-outcome">${res.success
        ? `<span class="roll-success">Рассудок сохранён (${res.deg} СУ)!</span> Текущий Рассудок: <b>${curSan}</b>.`
        : `<span class="roll-failure">Потеря рассудка (−${sanityLoss}${hasEternal ? `, Вечное Бдение: ${res.deg}÷2 ▼` : ""})!</span> Рассудок: <b>${curSan} → ${nextSan}</b>${nextSan === 0 ? " — ДРЕДНОУТ ПОГРУЖАЕТСЯ В БЕЗУМИЕ!" : ""}.`}</div>
    </div>`,
    rolls: [r], sound: CONFIG.sounds.dice
  }, chatMode()));
}

/** Привязка боевых слушателей на редактируемом листе техники. */
export function bindVehicleCombatListeners(sheet, html) {
  const actor = sheet.actor;
  const idOf = ev => ev.currentTarget.closest("[data-item-id]")?.dataset.itemId;

  // ── Тест Рассудка Дредноута ──
  html.find(".veh-sanity-btn").on("click", async ev => {
    ev.preventDefault();
    await rollDreadnoughtSanity(actor);
  });

  // ── Ресурс Демонической Оболочки (− / + / ручной ввод) ──
  const setDaemonResource = async (nextVal) => {
    const ds = actor.system.daemonShell || {};
    const max = Number(ds.resourceMax) || 0;
    const clamped = max > 0 ? Math.max(0, Math.min(max, nextVal)) : Math.max(0, nextVal);
    await actor.update({ "system.daemonShell.resourceValue": clamped });
  };
  html.find(".veh-ds-res-dec").on("click", async ev => {
    ev.preventDefault();
    const cur = Number(actor.system.daemonShell?.resourceValue) || 0;
    await setDaemonResource(cur - 1);
  });
  html.find(".veh-ds-res-inc").on("click", async ev => {
    ev.preventDefault();
    const cur = Number(actor.system.daemonShell?.resourceValue) || 0;
    await setDaemonResource(cur + 1);
  });
  html.find(".veh-ds-res-input").on("change", async ev => {
    ev.stopPropagation();
    const val = parseInt(ev.currentTarget.value);
    if (Number.isFinite(val)) await setDaemonResource(val);
  });

  // ── Пустотные Щиты (если есть у машины) ──
  html.find(".veh-vs-dec").on("click", async ev => {
    ev.preventDefault();
    const cur = Number(actor.system.voidShields?.count ?? actor.system.derived?.voidShieldsActive ?? 0);
    await actor.update({ "system.voidShields.count": Math.max(0, cur - 1) });
  });
  html.find(".veh-vs-inc").on("click", async ev => {
    ev.preventDefault();
    const max = Number(actor.system.derived?.voidShieldsMax || actor.system.voidShields?.max || 0);
    const cur = Number(actor.system.voidShields?.count ?? actor.system.derived?.voidShieldsActive ?? 0);
    const next = max > 0 ? Math.min(max, cur + 1) : cur + 1;
    await actor.update({ "system.voidShields.count": next });
  });

  // ── Орудия ──
  html.find(".veh-library-weapon").on("click", async () => {
    await openLibraryBrowser(actor, {
      title: "Библиотека — Орудия техники",
      packs: ["warhammer-dbc.vehicle-weapons"],
      filter: doc => doc.type === "weapon",
      prepare: data => { data.system.vehicleMount = { ...(data.system.vehicleMount || {}), isMounted: true }; },
      custom: { label: "Создать своё", data: { name: "Новое орудие", type: "weapon", system: { weaponClass: "heavy", vehicleMount: { isMounted: true } } } }
    });
  });

  html.find(".veh-create-weapon").on("click", async () => {
    const [it] = await actor.createEmbeddedDocuments("Item", [
      { name: "Новое орудие", type: "weapon", system: { weaponClass: "heavy", vehicleMount: { isMounted: true } } }
    ]);
    it?.sheet.render(true);
  });

  html.find(".veh-weapon-open").on("click", ev => actor.items.get(idOf(ev))?.sheet.render(true));

  html.find(".veh-weapon-swap").on("change", async ev => {
    ev.stopPropagation();
    const id = idOf(ev);
    const name = ev.currentTarget.value;
    const item = actor.items.get(id);
    if (!item || item.name === name) return;
    // Динамический импорт — сохраняем чистоту eager boot графа!
    const { VEHICLE_WEAPONS } = await import("../../constants/vehicle-weapons-library.mjs");
    const src = VEHICLE_WEAPONS.find(w => w.name === name);
    if (!src) return ui.notifications.warn(`Профиль «${name}» не найден в библиотеке орудий техники.`);
    const vm = foundry.utils.deepClone(item.system.vehicleMount || {});
    const sys = foundry.utils.deepClone(src.system);
    sys.vehicleMount = vm;
    // Запоминаем загруженный магазин каждого профиля, включая пустой.
    const saved = item.getFlag("warhammer-dbc", "vehicleMagazines") ?? [];
    const magazines = saved.filter(m => m.name !== item.name && vm.options?.includes(m.name));
    magazines.push({ name: item.name, rounds: Number(item.system.magazineCur) || 0 });
    const previous = magazines.find(m => m.name === src.name);
    if (previous) sys.magazineCur = Math.max(0, Math.min(Number(sys.magazineMax) || 0, previous.rounds));
    await item.update({ name: src.name, img: src.img, system: sys, "flags.warhammer-dbc.vehicleMagazines": magazines });
  });

  html.find(".veh-mount-field").on("change", ev => {
    ev.stopPropagation();
    const id = idOf(ev);
    const el = ev.currentTarget;
    const val = el.type === "checkbox" ? el.checked
      : el.type === "number" ? Math.max(0, parseInt(el.value) || 0)
      : el.value;
    if (id) actor.items.get(id)?.update({ [`system.vehicleMount.${el.dataset.field}`]: val });
  });

  html.find(".veh-fire-weapon").on("click", ev => {
    const it = actor.items.get(idOf(ev));
    if (it) sheet._showVehicleFireDialog(it);
  });

  html.find(".veh-reload-weapon").on("click", ev => {
    const it = actor.items.get(idOf(ev));
    if (it) sheet._reloadVehicleWeapon(it);
  });

  html.find(".veh-weapon-row").on("contextmenu", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    sheet._closeCtxMenu();
    const id = ev.currentTarget.dataset.itemId;
    const item = actor.items.get(id);
    if (!item) return;
    const ctx = openContextMenu({
      html: `<div class="wh-context-menu">
        <div class="wh-ctx-item wh-ctx-edit">Редактировать</div>
        <div class="wh-ctx-item wh-ctx-delete">Удалить</div>
      </div>`,
      x: ev.clientX,
      y: ev.clientY,
      delay: 50
    });
    if (!ctx) return;
    ctx.menu.querySelector(".wh-ctx-edit")?.addEventListener("click", e2 => {
      e2.stopPropagation(); sheet._closeCtxMenu(); item.sheet.render(true);
    });
    ctx.menu.querySelector(".wh-ctx-delete")?.addEventListener("click", e2 => {
      e2.stopPropagation(); sheet._closeCtxMenu(); item.delete();
    });
  });

  // ── Снаряжение техники ──
  html.find(".veh-library-gear").on("click", async () => {
    await openLibraryBrowser(actor, {
      title: "Библиотека — Снаряжение техники",
      packs: ["warhammer-dbc.vehicle-equipment"],
      filter: doc => doc.type === "vehicleGear",
      custom: { label: "Создать своё", data: { name: "Новое снаряжение", type: "vehicleGear", img: GEAR_IMG } }
    });
  });
  html.find(".veh-create-gear").on("click", async () => {
    const [it] = await actor.createEmbeddedDocuments("Item", [
      { name: "Новое снаряжение", type: "vehicleGear", img: GEAR_IMG }
    ]);
    it?.sheet.render(true);
  });
  html.find(".veh-gear-open").on("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    actor.items.get(idOf(ev))?.sheet.render(true);
  });
  html.find(".vhx-gear-pwr, .veh-gear-toggle").on("click", ev => {
    ev.stopPropagation();
  });
  html.find(".veh-gear-toggle").on("change", ev => {
    ev.stopPropagation();
    actor.items.get(idOf(ev))?.update({ "system.active": ev.currentTarget.checked });
  });
  html.find(".veh-gear-del").on("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    actor.items.get(idOf(ev))?.delete();
  });

  // ── Шкала Структуры (колесо мыши ±1) и боевые манёвры ──
  html.find("[data-vhx-struct]").each((_, el) => el.addEventListener("wheel", ev => {
    if (!sheet.isEditable) return;
    ev.preventDefault();
    const st = actor.system.structure || {};
    const max = Number(actor.system.derived?.structureMax ?? st.max) || 0;
    const now = Number(st.value) || 0;
    const next = Math.max(0, Math.min(max, now + (ev.deltaY < 0 ? 1 : -1)));
    if (next !== now) actor.update({ "system.structure.value": next });
  }, { passive: false }));

  html.find(".veh-ram").on("click", () => showRamDialog(actor));
  html.find(".veh-terrain").on("click", () => showTerrainDialog(actor));
  html.find(".veh-repair").on("click", () => showRepairDialog(actor));
  html.find(".veh-swerve").on("click", () => _performSwerve(actor));
  html.find(".veh-crash").on("click", () => showVehicleCrashDialog(actor));
  html.find(".veh-altitude-select").on("change", async ev => {
    ev.stopPropagation();
    await setVehicleAltitude(actor, ev.currentTarget.value);
  });
  html.find(".veh-ws-discharge").on("click", async ev => {
    ev.preventDefault();
    await dischargeWaveSerpentShield(actor);
  });
  html.find(".veh-ws-recharge").on("click", async ev => {
    ev.preventDefault();
    await rechargeWaveSerpentShield(actor);
  });

  // ── Трекер состояний машины ──
  html.find(".veh-state-select").on("change", ev => ev.stopPropagation());
  html.find(".veh-state-add").on("click", async () => {
    const val = html.find(".veh-state-select").val();
    if (!val) return;
    const [kind, idxStr] = String(val).split(":");
    const idx = parseInt(idxStr);
    const src = kind === "breakage" ? VEHICLE_BREAKAGES[idx] : VEHICLE_STATUS_EFFECTS[idx];
    if (!src) return;
    const states = foundry.utils.deepClone(actor.system.damageStates || []);
    states.push({ id: foundry.utils.randomID(), kind, label: src.name, note: src.text });
    await actor.update({ "system.damageStates": states });
  });
  html.find(".veh-state-del").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-state-id]")?.dataset.stateId;
    const states = (actor.system.damageStates || []).filter(s => s.id !== id);
    const hasActiveFire = states.some(s => {
      const txt = typeof s === "string" ? s : String(s?.label || s?.name || s?.key || "");
      return /(?:^|[^а-яёa-z0-9_])Пожар(?!отуш)/i.test(txt) && !/Последствия\s+Пожара/i.test(txt);
    });
    const upd = { "system.damageStates": states };
    if (!hasActiveFire) upd["system.fireRounds"] = 0;
    await actor.update(upd);
  });
}
