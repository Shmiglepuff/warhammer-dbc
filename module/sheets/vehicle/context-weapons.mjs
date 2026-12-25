// module/sheets/vehicle/context-weapons.mjs
// Орудия, защитные поля, бейджи и чипы эффектов черт техники.

import { MOUNT_TYPES, MOUNT_NOTES } from "../../constants/vehicle.mjs";
import { resolveHudWeaponIcon } from "../../helpers/hud-icons.mjs";

const sgn = n => (n > 0 ? `+${n}` : `${n}`);

export function formatTraitRating(sys) {
  const s = sys || {};
  const lbl = String(s.ratingLabel || "").trim();
  if (lbl) return lbl;
  const parts = [];
  if (s.hasRating) parts.push(s.rating);
  if (s.hasRating2) parts.push(s.rating2);
  if (s.hasRating3) parts.push(s.rating3);
  return parts.length ? parts.join("/") : "";
}

export function formatTraitEffectChips(item) {
  const s = item?.system || {};
  const e = s.effects || {};
  const chips = [];
  if (Number(e.spdMod)) chips.push({ text: `SPD ${sgn(Number(e.spdMod))}`, tone: "ok" });
  if (Number(e.manoeuvreMod)) chips.push({ text: `Ман. ${sgn(Number(e.manoeuvreMod))}`, tone: "ok" });
  if (Number(e.swerveMod)) chips.push({ text: `Вираж ${sgn(Number(e.swerveMod))}`, tone: "ok" });
  if (e.swerveReroll) chips.push({ text: "Вираж ♻", tone: "ok" });
  if (e.extraSwerveReaction) chips.push({ text: "+1 Реакция", tone: "ok" });
  if (e.holoField) chips.push({ text: "Голополе −20", tone: "warp" });
  else if (e.flickerfield) chips.push({ text: "Мерцание −20", tone: "warp" });
  if (e.nightShield) chips.push({ text: "Ночной Щит", tone: "warp" });
  if (e.warded) chips.push({ text: "Warded", tone: "cy" });
  if (e.wraithbone) chips.push({ text: "Психокость", tone: "ok" });
  else if (e.haywireImmune) chips.push({ text: "Иммун. ЭМИ", tone: "ok" });
  if (e.deflectorShield) {
    const r = Number(s.rating) || 0;
    chips.push({ text: r ? `Дефлектор 1–${r}` : "Дефлектор", tone: e.deflectorDaemonic ? "warp" : "cy" });
  }
  if (e.voidShields) {
    const r = Number(s.rating) || 1;
    chips.push({ text: `Пуст. щиты ${r}`, tone: "cy" });
  }
  if (e.autonomous) {
    const ops = [s.rating, s.rating2, s.rating3].filter(v => Number(v) > 0).join("/");
    chips.push({ text: ops ? `Автопилот ${ops}` : "Автопилот", tone: "cy" });
  }
  if (e.ceramite) chips.push({ text: "Керамит", tone: "cy" });
  if (e.conductive) chips.push({ text: "Проводящая", tone: "warn" });
  if (e.volatile) chips.push({ text: "Взрывоопасн.", tone: "bad" });
  if (e.damageControl) chips.push({ text: "Контроль повр.", tone: "ok" });
  if (e.heroicPresence) chips.push({ text: "Героич. прис.", tone: "ok" });
  if (e.eldarWalker) chips.push({ text: "Шагоход Эльдар", tone: "cy" });
  if (e.flyer) chips.push({ text: "Летун", tone: "cy" });
  if (e.openTopped) chips.push({ text: "Open Topped", tone: "warn" });
  if (e.noMove) chips.push({ text: "Неподвижна", tone: "bad" });
  if (e.swerveDisabled) chips.push({ text: "Без Виража", tone: "warn" });
  if (e.smallMoveOnly) chips.push({ text: "Только Малый ход", tone: "warn" });
  if (Number(e.fullMoveSpdMult) > 0) chips.push({ text: `Полный ×${e.fullMoveSpdMult}`, tone: "ok" });
  if (e.ignoreDifficultTerrain) chips.push({ text: "Игнор ландшафта", tone: "ok" });
  if (e.critHalved) chips.push({ text: "½ крита", tone: "ok" });
  if (e.trackHitsToHull) chips.push({ text: "Ходовая→Корпус", tone: "cy" });
  if (e.siege) chips.push({ text: "Осадная", tone: "cy" });
  if (e.reloadRapid) chips.push({ text: "Автозарядник", tone: "ok" });
  if (e.ignoreCrewCrits) chips.push({ text: "Экипаж: иммун. критов", tone: "ok" });
  if (Number(e.spdDamageReduce) > 0) chips.push({ text: `−${e.spdDamageReduce} урон ход.`, tone: "ok" });
  if (Number(e.commandBonus)) chips.push({ text: `Команд. ${sgn(Number(e.commandBonus))}`, tone: "ok" });
  if (Number(e.repairBonus)) chips.push({ text: `Ремонт ${sgn(Number(e.repairBonus))}`, tone: "ok" });
  if (Number(e.fearRating) > 0) chips.push({ text: `Страх (${e.fearRating})`, tone: "warp" });
  if (e.waveSerpentShield) chips.push({ text: "Щит Волнореза", tone: "cy" });
  if (e.legion) chips.push({ text: "Легион", tone: "cy" });
  if (e.indestructibleChassis) chips.push({ text: "Неразрушимое Шасси", tone: "ok" });
  if (e.multiTargeter) chips.push({ text: "Мультиприцел", tone: "ok" });
  if (e.advancedControls) chips.push({ text: "Огонь на ходу", tone: "ok" });
  if (e.advancedTargeting) chips.push({ text: "Залп орудий", tone: "ok" });
  if (e.amphibious) chips.push({ text: "Амфибия", tone: "cy" });
  if (e.assaultRamp) chips.push({ text: "Штурм. рампа", tone: "ok" });
  if (e.fallBreaks) chips.push({ text: "Тормоза падения", tone: "ok" });
  if (e.onslaught) chips.push({ text: "Огонь в Натиске", tone: "warn" });
  if (e.orbitalDeployment) chips.push({ text: "Орбит. высадка", tone: "cy" });
  if (e.superHeavy) chips.push({ text: "Сверхтяжёлая", tone: "cy" });
  if (e.vectorThrusters) chips.push({ text: "Поворот +90°", tone: "ok" });
  if (e.voidcraft) chips.push({ text: "Космолёт", tone: "cy" });
  if (e.vtol) chips.push({ text: "VTOL", tone: "cy" });
  return chips;
}

export function resolveDefenseBadges(actor, sys, derived) {
  const d = derived || {};
  const tf = d.traitFlags || {};
  const traits = actor.items.filter(i => i.type === "vehicleTrait");
  const activeGear = actor.items.filter(i => i.type === "vehicleGear" && i.system?.active !== false);
  const anyFx = (key, includeGear = true) => Boolean(
    d[key] || tf[key]
    || traits.some(t => t.system?.effects?.[key])
    || (includeGear && activeGear.some(g => g.system?.effects?.[key]))
  );

  const hasHolo = anyFx("holoField");
  const isDomino = hasHolo && traits.some(t => /домино|domino/i.test(t.name));
  const hasFlicker = anyFx("flickerfield", false);
  const hasNightShield = anyFx("nightShield");
  const hasWarded = anyFx("warded");
  const hasWraithbone = anyFx("wraithbone", false);
  const hasHaywireImmune = hasWraithbone || anyFx("haywireImmune");
  const hasAeldariPilot = (sys.factionRules || []).some(r => r?.id === "global-aeldari-pilot");
  const hasSwerveReroll = anyFx("swerveReroll", false) || hasAeldariPilot;
  const hasExtraSwerve = anyFx("extraSwerveReaction", false) || hasAeldariPilot;

  const gearDeflector = activeGear.reduce((m, g) => Math.max(m, Number(g.system?.effects?.deflector) || 0), 0);
  const deflector = Math.max(Number(d.deflector) || 0, gearDeflector);
  const deflectorDaemonic = Boolean(
    d.deflectorDaemonic || activeGear.some(g => (Number(g.system?.effects?.deflector) || 0) >= deflector && g.system?.effects?.deflectorDaemonic)
  );
  const apVsLaserCover = Number(d.apVsLaserCover)
    || activeGear.reduce((s, g) => s + (Number(g.system?.effects?.apVsLaserCover) || 0), 0);
  const vsMax = Number(d.voidShieldsMax) || Number(sys.voidShields?.max) || 0;
  const vsRaw = sys.voidShields?.count ?? d.voidShieldsActive ?? vsMax;
  const vsActive = vsMax > 0 ? Math.max(0, Math.min(vsMax, Number(vsRaw) || 0)) : 0;

  const badges = [];
  if (hasHolo) {
    badges.push({
      cls: "warp", icon: "fa-wand-sparkles",
      text: isDomino ? "Домино Поле −20" : "Голополе −20",
      tip: "Стрельба дальше «в упор» −20; Size для попаданий −2; нельзя Прицеливание и Избирательные атаки."
    });
  } else if (hasFlicker) {
    badges.push({
      cls: "warp", icon: "fa-wand-sparkles",
      text: "Мерцающее Поле −20",
      tip: "Стрельба дальше «в упор» −20; Size для попаданий −2; нельзя Прицеливание и Избирательные атаки."
    });
  }
  if (hasNightShield) {
    badges.push({ cls: "warp", icon: "fa-moon", text: "Ночной Щит", tip: "Сдвигаемые шаблоны по машине смещаются на 1d10 м." });
  }
  if (hasWarded) {
    badges.push({ cls: "cy", icon: "fa-star-of-life", text: "Ограждённая", tip: "Warded: сопротивление психосилам и варп-эффектам." });
  }
  if (hasWraithbone) {
    badges.push({ cls: "ok", icon: "fa-shield-virus", text: "Психокость · Иммун. ЭМИ", tip: "Игнорирует техн. Haywire; авторемонт 1 Структуры / 6 ч и 1 поломки / 24 ч." });
  } else if (hasHaywireImmune) {
    badges.push({ cls: "ok", icon: "fa-bolt-slash", text: "Иммунитет ЭМИ", tip: "Игнорирует эффекты Haywire." });
  }
  if (vsMax > 0) {
    badges.push({ cls: "cy", icon: "fa-circle-dot", text: `Пустотные Щиты ${vsActive}/${vsMax}`, tip: `Активных Пустотных Щитов: ${vsActive} из ${vsMax}.` });
  }
  if (deflector > 0) {
    badges.push({
      cls: deflectorDaemonic ? "warp" : "cy", icon: "fa-shield",
      text: `Дефлектор 1–${deflector}`,
      tip: `${deflectorDaemonic ? "Колдовской" : "Технологический"} щит-дефлектор — попадание отражается на 1d100 ≤ ${deflector}.`
    });
  }
  if (apVsLaserCover > 0) {
    badges.push({ cls: "cy", icon: "fa-sun", text: `Спектр. Поле +${apVsLaserCover} AP`, tip: `+${apVsLaserCover} AP против лазерного оружия / укрытия.` });
  }
  if (hasSwerveReroll || hasExtraSwerve) {
    badges.push({
      cls: "ok", icon: "fa-rotate",
      text: hasSwerveReroll && hasExtraSwerve ? "Вираж ♻ +1 Реакция" : hasSwerveReroll ? "Вираж ♻" : "+1 Реакция (Вираж)",
      tip: "Переброс Виража, Полного Хода и Хаотичного Маневрирования; +1 Реакция только на Вираж."
    });
  }
  if (d.autonomous) {
    badges.push({
      cls: "", icon: "fa-robot", text: "Автопилот",
      tip: `Автопилот: BS ${d.autonomousBS} · Operate ${d.autonomousOperate} · Awareness ${d.autonomousAwareness}`
    });
  }
  if (d.waveSerpentShield || tf.waveSerpentShield) {
    const discharged = Boolean(d.waveSerpentDischarged || tf.waveSerpentDischarged);
    const wsDefl = Number(d.waveSerpentDeflector || tf.waveSerpentDeflector) || 30;
    badges.push({
      cls: discharged ? "warn" : "cy",
      icon: "fa-wave-square",
      text: discharged ? "Волнорез: РАЗРЯЖЕН" : `Щит Волнореза 1–${wsDefl}`,
      tip: discharged
        ? "Щит Волнореза разряжен — пассивная защита Лба и Бортов отключена до перезарядки."
        : "Щит Волнореза активен (защищает Лоб и Борта; доступен Разряд на вкладке «Бой»)."
    });
  }
  if (d.multiTargeter || tf.multiTargeter) {
    badges.push({
      cls: "ok", icon: "fa-crosshairs", text: "Мультиприцел",
      tip: "Независимая стрельба из разных орудий по разным целям без штрафа за разделение огня."
    });
  }
  if (d.legion || tf.legion) {
    badges.push({
      cls: d.legionPenalty < 0 ? "warn" : "cy",
      icon: "fa-helmet-safety",
      text: d.legionSynergy ? "Легион · Астартес" : "Легион",
      tip: d.legionNote || "Машина Адептус Астартес: не-Астартес (Размер < 1 и S.b < 8) получают −20 на управление."
    });
  }
  if (d.indestructibleChassis || tf.indestructibleChassis) {
    badges.push({
      cls: "ok", icon: "fa-shield-halved", text: "Неразрушимое Шасси",
      tip: "Крит −1; ремонт крит-повреждений восстанавливает 1 Стр. за нечётный СУ; уничтоженную машину можно чинить от −10 Стр."
    });
  }

  return { badges, deflector, deflectorDaemonic, hasFlicker, hasHolo, vsMax, vsActive };
}

export function buildVehicleWeaponsContext(actor, stations, labelById) {
  return actor.items
    .filter(i => i.type === "weapon")
    .map(i => {
      const s = i.system;
      const vm = s.vehicleMount || {};
      const isMelee = s.weaponClass === "melee";
      const isThrown = s.weaponClass === "thrown";
      const stOp = stations.find(x => x.id === vm.stationId);
      return {
        id: i.id, name: i.name, img: resolveHudWeaponIcon(i), isMelee, isThrown,
        magPct: (Number(s.magazineMax) || 0) > 0
          ? Math.max(0, Math.min(100, Math.round((Number(s.magazineCur) || 0) / Number(s.magazineMax) * 100))) : 0,
        magEmpty: !isMelee && !isThrown && (Number(s.magazineMax) || 0) > 0 && !(Number(s.magazineCur) > 0),
        damage: s.damage || "—",
        pen: s.penetration || 0,
        range: s.range || 0,
        mag: (Number(s.magazineCur) > 9999 || Number(s.magazineMax) > 9999) ? "∞" : `${s.magazineCur ?? 0}/${s.magazineMax ?? 0}`,
        rof: `${s.rof_single ?? 0}/${s.rof_semi ?? 0}/${s.rof_full ?? 0}`,
        stationId: vm.stationId || "",
        stationLabel: vm.stationId ? (labelById[vm.stationId] || "—") : "—",
        operator: stOp?.occupied ? stOp.name : "",
        operatorBs: stOp?.bs ?? null,
        mount: vm.mount || "turret",
        mountLabel: MOUNT_TYPES[vm.mount] || vm.mount || "",
        mountNote: MOUNT_NOTES[vm.mount] || "",
        hArc: vm.hArc || "",
        vArc: vm.vArc || "",
        standard: !!vm.standard,
        reloads: vm.reloads ?? 10,
        options: (vm.options || []).map(n => ({ name: n, sel: n === i.name })),
        hasOptions: (vm.options || []).length > 1
      };
    });
}
