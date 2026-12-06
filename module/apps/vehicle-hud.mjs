// ─────────────────────────────────────────────────────────────────────────────
//  HUD ТЕХНИКИ — нижняя панель для акторов типа "vehicle" (каркас HUD v3, как
//  у корабля). Живёт в контейнере боевого HUD (module/apps/hud.mjs).
//  Всегда на виду: Структура, броня по сторонам, ход, ВСЕ орудия «огонь» с
//  магазином и перезарядкой, манёвры. По требованию — Экипаж, Поломки, Ходовая.
// ─────────────────────────────────────────────────────────────────────────────

import { CREW_ROLES, CHASSIS_TYPES, CHASSIS_NOTES } from "../constants/vehicle.mjs";
import { showRamDialog, showTerrainDialog, showRepairDialog } from "../combat/vehicle.mjs";

const SYSTEM = "warhammer-dbc";
export const VEH_TPL = `systems/${SYSTEM}/templates/apps/vehicle-hud.hbs`;
const DRAWER_KEY = "wh-hud-veh-drawer";
const ROLE_ICON = { commander: "fa-star", driver: "fa-car", gunner: "fa-crosshairs", loader: "fa-box-open", pilot: "fa-plane", passenger: "fa-user" };

const pct = (v, max) => (max > 0 ? Math.max(0, Math.min(100, Math.round((v / max) * 100))) : 0);
const barColor = p => (p > 66 ? "#4dffa6" : p > 33 ? "#ffc14d" : "#ff6b6b");

export function vehicleHudData(actor) {
  const sys = actor.system;
  const d   = sys.derived || {};
  const st  = sys.structure || {};
  const sMax = Number(st.max) || 0, sVal = Number(st.value) || 0;
  const sPct = pct(sVal, sMax);
  const segN = Math.min(Math.max(sMax, 1), 30);

  // Места: подписи «Стрелок-1/2», как на листе.
  const raw = Array.isArray(sys.stations) ? sys.stations : [];
  const total = {}, seen = {};
  raw.forEach(s => { total[s.role] = (total[s.role] || 0) + 1; });
  const stations = raw.map(s => {
    seen[s.role] = (seen[s.role] || 0) + 1;
    const base = CREW_ROLES[s.role] || s.role;
    let doc = null;
    if (s.uuid) { try { doc = fromUuidSync(s.uuid); } catch (e) { doc = null; } }
    const a = doc?.actor ?? doc;
    return {
      id: s.id, label: total[s.role] > 1 ? `${base}-${seen[s.role]}` : base, icon: ROLE_ICON[s.role] || "fa-user",
      occupied: !!s.uuid, name: a?.name || s.name || "", img: a?.img || s.img || "icons/svg/mystery-man.svg",
      bs: a?.system?.characteristics?.bs?.total ?? null
    };
  });

  const weapons = actor.items.filter(i => i.type === "weapon").map(i => {
    const s = i.system, vm = s.vehicleMount || {};
    const isMelee = s.weaponClass === "melee" || s.weaponClass === "thrown";
    const cur = Number(s.magazineCur) || 0, max = Number(s.magazineMax) || 0;
    const op = stations.find(x => x.id === vm.stationId);
    return {
      id: i.id, name: i.name, img: i.img, isMelee,
      damage: s.damage || "—", pen: s.penetration || 0, range: s.range || 0,
      cur: (cur > 9999 || max > 9999) ? "∞" : cur, max: max > 9999 ? "∞" : max,
      magPct: pct(cur, max), empty: !isMelee && max > 0 && cur <= 0,
      reloads: vm.reloads ?? 10, operator: op?.occupied ? op.name : ""
    };
  });

  let drawer = "";
  try { drawer = localStorage.getItem(DRAWER_KEY) || ""; } catch (e) { /* приватный режим */ }

  const states = Array.isArray(sys.damageStates) ? sys.damageStates : [];
  return {
    vehicle: true, drawer,
    id: actor.id, name: actor.name, img: actor.img, cls: sys.vehicleClass || "",
    struct: {
      value: sVal, max: sMax, crit: Number(st.critical) || 0, color: barColor(sPct), dead: sMax > 0 && sVal <= 0,
      segs: Array.from({ length: segN }, (_, i) => ({ on: sMax > 0 && i < Math.ceil(Math.max(0, sVal) / sMax * segN) }))
    },
    armour: { front: sys.armour?.front ?? 0, side: sys.armour?.side ?? 0, rear: sys.armour?.rear ?? 0 },
    move: { spd: d.effSpd ?? 0, small: d.movement?.smallMove ?? 0, full: d.movement?.fullMove ?? 0,
            man: d.manoeuvreMod ?? 0, swerve: d.swerveMod ?? 0, spdDamage: Number(sys.chassis?.spdDamage) || 0,
            chassis: CHASSIS_TYPES[sys.chassis?.type] || "", note: CHASSIS_NOTES[sys.chassis?.type] || "" },
    deflector: Number(d.deflector) || 0, flicker: !!d.flickerfield, halfWrecked: !!d.halfWrecked,
    weapons, gunsEmpty: weapons.filter(w => w.empty).length,
    stations, crewFilled: stations.filter(s => s.occupied).length,
    states, isOwner: actor.isOwner
  };
}

export function wireVehicleHud(el, actor) {
  if (!actor) return;
  const sheet = actor.sheet;
  const own   = actor.isOwner;
  const bar   = el.querySelector(".whx-bar");

  for (const n of el.querySelectorAll("[data-veh-open]")) n.addEventListener("click", () => actor.sheet.render(true));

  for (const t of el.querySelectorAll("[data-drawer]")) {
    t.addEventListener("click", () => {
      const key = bar.dataset.open === t.dataset.drawer ? "" : t.dataset.drawer;
      bar.dataset.open = key;
      el.querySelectorAll("[data-drawer]").forEach(x => x.classList.toggle("active", x.dataset.drawer === key));
      try { localStorage.setItem(DRAWER_KEY, key); } catch (e) { /* приватный режим */ }
    });
  }

  // Огонь (окно стрельбы техники) и перезарядка из боекомплекта.
  for (const b of el.querySelectorAll("[data-vfire]")) {
    b.addEventListener("click", () => {
      const it = actor.items.get(b.dataset.vfire);
      if (it && own) sheet._showVehicleFireDialog(it);
    });
    b.addEventListener("contextmenu", ev => { ev.preventDefault(); actor.items.get(b.dataset.vfire)?.sheet.render(true); });
  }
  for (const b of el.querySelectorAll("[data-vreload]")) {
    b.addEventListener("click", ev => {
      ev.stopPropagation();
      const it = actor.items.get(b.dataset.vreload);
      if (it && own) sheet._reloadVehicleWeapon(it);
    });
  }

  const act = {
    ram:     () => showRamDialog(actor),
    terrain: () => showTerrainDialog(actor),
    repair:  () => showRepairDialog(actor)
  };
  for (const b of el.querySelectorAll("[data-veh-act]")) {
    b.addEventListener("click", () => { if (own) act[b.dataset.vehAct]?.(); });
  }

  // Структура: колесо мыши — ±1.
  el.querySelector("[data-veh-struct]")?.addEventListener("wheel", ev => {
    if (!own) return;
    ev.preventDefault();
    const st = actor.system.structure || {};
    const max = Number(st.max) || 0, now = Number(st.value) || 0;
    const next = Math.max(0, Math.min(max, now + (ev.deltaY < 0 ? 1 : -1)));
    if (next !== now) actor.update({ "system.structure.value": next });
  }, { passive: false });

  // Снять поломку/эффект.
  for (const b of el.querySelectorAll("[data-state-del]")) {
    b.addEventListener("click", () => {
      if (!own) return;
      const list = (actor.system.damageStates || []).filter(s => s.id !== b.dataset.stateDel);
      actor.update({ "system.damageStates": list });
    });
  }
}
