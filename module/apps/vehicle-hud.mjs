// ─────────────────────────────────────────────────────────────────────────────
//  HUD ТЕХНИКИ — нижняя панель для акторов типа "vehicle" (каркас HUD v3, как
//  у корабля). Живёт в контейнере боевого HUD (module/apps/hud.mjs).
//  Всегда на виду: Структура, броня по сторонам, ход, ВСЕ орудия «огонь» с
//  магазином и перезарядкой, манёвры. По требованию — Экипаж, Поломки, Ходовая, Свойства.
// ─────────────────────────────────────────────────────────────────────────────

import { CREW_ROLES, CHASSIS_TYPES, CHASSIS_NOTES } from "../constants/vehicle.mjs";
import { _performSwerve, showRamDialog, showTerrainDialog, showRepairDialog } from "../combat/vehicle.mjs";
import { formatTraitRating } from "../sheets/vehicle/context.mjs";
import { resolveHudWeaponIcon } from "../helpers/hud-icons.mjs";

const SYSTEM = "warhammer-dbc";
export const VEH_TPL = `systems/${SYSTEM}/templates/apps/vehicle-hud.hbs`;
const DRAWER_KEY = "wh-hud-veh-drawer";
const ROLE_ICON = { commander: "fa-star", driver: "fa-car", gunner: "fa-crosshairs", loader: "fa-box-open", pilot: "fa-plane", passenger: "fa-user" };

const pct = (v, max) => (max > 0 ? Math.max(0, Math.min(100, Math.round((v / max) * 100))) : 0);
const barColor = p => (p > 66 ? "#4dffa6" : p > 33 ? "#ffc14d" : "#ff6b6b");
const clip = (s, n = 220) => {
  const txt = String(s || "").trim();
  return txt.length > n ? `${txt.slice(0, n - 1).trim()}…` : txt;
};

export function vehicleHudData(actor) {
  const sys = actor.system;
  const d   = sys.derived || {};
  const st  = sys.structure || {};
  const sMax = Number(d.structureMax ?? st.max) || 0, sVal = Number(st.value) || 0;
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
    if (s.uuid) { try { doc = fromUuidSync(s.uuid); } catch { doc = null; } }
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
    const unlimited = cur > 9999 || max > 9999;
    return {
      id: i.id, name: i.name, img: resolveHudWeaponIcon(i), isMelee,
      damage: s.damage || "—", pen: s.penetration || 0, range: s.range || 0,
      cur: unlimited ? "∞" : cur, max: max > 9999 ? "∞" : max,
      canReload: !isMelee && max > 0 && !unlimited,
      magPct: pct(cur, max), empty: !isMelee && max > 0 && !unlimited && cur <= 0,
      reloads: vm.reloads ?? 10, operator: op?.occupied ? op.name : ""
    };
  });

  // Свойства машины для 4-й выдвижной вкладки «Свойства» (vrules)
  const factionRules = (Array.isArray(sys.factionRules) ? sys.factionRules : [])
    .filter(r => r?.name || r?.text)
    .map(r => ({ name: r.name || "Правило фракции", text: String(r.text || "").trim() }));

  const specialRules = (Array.isArray(sys.specialRules) ? sys.specialRules : [])
    .filter(r => r?.name || r?.text)
    .map(r => ({ name: r.name || "Особое правило", text: String(r.text || "").trim() }));

  const vehTraits = actor.items
    .filter(i => i.type === "vehicleTrait")
    .sort((a, b) => a.name.localeCompare(b.name, "ru"))
    .map(i => ({
      id: i.id,
      name: i.name,
      displayRating: formatTraitRating(i.system),
      benefit: i.system?.benefit || clip(i.system?.description, 160)
    }));

  const activeOptions = (Array.isArray(sys.options) ? sys.options : [])
    .filter(o => o?.active)
    .map(o => ({ name: o.name || "Опция", text: clip(o.text, 220) }));

  const activeGear = actor.items
    .filter(i => i.type === "vehicleGear" && i.system?.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"))
    .map(i => ({
      id: i.id,
      name: i.name,
      desc: clip(i.system?.description, 180)
    }));

  const rulesTotal = factionRules.length + specialRules.length + vehTraits.length + activeOptions.length + activeGear.length;

  let drawer = "";
  try { drawer = localStorage.getItem(DRAWER_KEY) || ""; } catch { /* приватный режим */ }

  const states = Array.isArray(sys.damageStates) ? sys.damageStates : [];
  const hasHolo = Boolean(
    d.holoField || d.traitFlags?.holoField
    || actor.items.some(i => (i.type === "vehicleTrait" || (i.type === "vehicleGear" && i.system?.active !== false)) && i.system?.effects?.holoField)
  );
  const hasFlicker = Boolean(
    d.flickerfield || d.traitFlags?.flickerfield
    || actor.items.some(i => (i.type === "vehicleTrait" || (i.type === "vehicleGear" && i.system?.active !== false)) && i.system?.effects?.flickerfield)
  );
  const rawVehImg = String(actor.img || "");
  const vehImg = (!rawVehImg || /mystery-man\.svg|actor-icons\/vehicle\.svg/i.test(rawVehImg))
    ? "systems/warhammer-dbc/assets/rogue-trader/icons/rt-vehicle-tank.webp"
    : rawVehImg;
  const effArm = d.armour || sys.armour || {};
  const vsMax = Number(d.voidShieldsMax ?? sys.voidShields?.max) || 0;
  const vsCount = Number(sys.voidShields?.count ?? vsMax) || 0;
  const onFire = Boolean(sys.onFire || states.some(s => /огон|пожар|fire|горит/i.test(String(s?.label || ""))));
  const brokenTracks = Boolean(
    (Number(sys.chassis?.spdDamage) || 0) > 0
    || states.some(s => /гусениц|ходовая|обездвиж|tracks|wheel/i.test(String(s?.label || "")))
  );
  return {
    vehicle: true, drawer,
    id: actor.id, name: actor.name, img: vehImg, cls: sys.vehicleClass || "",
    struct: {
      value: sVal, max: sMax, crit: Number(st.critical) || 0, color: barColor(sPct), dead: sMax > 0 && sVal <= 0,
      segs: Array.from({ length: segN }, (_, i) => ({ on: sMax > 0 && i < Math.ceil(Math.max(0, sVal) / sMax * segN) }))
    },
    armour: { front: effArm.front ?? 0, side: effArm.side ?? 0, rear: effArm.rear ?? 0 },
    move: { spd: d.effSpd ?? 0, small: d.movement?.smallMove ?? 0, full: d.movement?.fullMove ?? 0,
            man: d.manoeuvreMod ?? 0, swerve: d.swerveMod ?? 0, spdDamage: Number(sys.chassis?.spdDamage) || 0,
            chassis: CHASSIS_TYPES[sys.chassis?.type] || "", note: CHASSIS_NOTES[sys.chassis?.type] || "" },
    swerveDisabled: !!d.swerveDisabled,
    voidShields: vsMax > 0 ? { count: vsCount, max: vsMax } : null,
    onFire, brokenTracks,
    deflector: Number(d.deflector) || 0,
    holo: hasHolo,
    flicker: !hasHolo && hasFlicker,
    halfWrecked: !!d.halfWrecked,
    weapons, gunsEmpty: weapons.filter(w => w.empty).length,
    stations, crewFilled: stations.filter(s => s.occupied).length,
    states,
    factionRules, specialRules, vehTraits, activeOptions, activeGear, rulesTotal,
    isOwner: actor.isOwner
  };
}

export function wireVehicleHud(el, actor) {
  if (!actor) return;
  const sheet = actor.sheet;
  const own   = actor.isOwner;
  const bar   = el.querySelector(".whx-bar");

  el.querySelector("[data-toggle-hotbar]")?.addEventListener("click", () => {
    document.body.classList.toggle("wh-hotbar-on");
  });

  for (const n of el.querySelectorAll("[data-veh-open]")) n.addEventListener("click", () => actor.sheet.render(true));

  const setDrawer = (key) => {
    if (!bar) return;
    bar.dataset.open = key;
    el.querySelectorAll("[data-drawer]").forEach(x => x.classList.toggle("active", x.dataset.drawer === key));
    try { localStorage.setItem(DRAWER_KEY, key); } catch { /* приватный режим */ }
  };
  for (const t of el.querySelectorAll("[data-drawer]")) {
    t.addEventListener("click", () => {
      if (!bar) return;
      const key = bar.dataset.open === t.dataset.drawer ? "" : t.dataset.drawer;
      setDrawer(key);
    });
  }
  for (const b of el.querySelectorAll("[data-drawer-close]")) {
    b.addEventListener("click", ev => { ev.preventDefault(); setDrawer(""); });
  }

  for (const b of el.querySelectorAll("[data-vs-delta]")) {
    b.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      if (!own) return;
      const max = Number(actor.system.derived?.voidShieldsMax ?? actor.system.voidShields?.max) || 0;
      const cur = Number(actor.system.voidShields?.count ?? max) || 0;
      const next = Math.max(0, Math.min(max, cur + (Number(b.dataset.vsDelta) || 0)));
      if (next !== cur) actor.update({ "system.voidShields.count": next });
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
    swerve:  () => _performSwerve(actor),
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
    const max = Number(actor.system.derived?.structureMax ?? st.max) || 0, now = Number(st.value) || 0;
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
