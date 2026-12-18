// module/combat/vehicle-defense.mjs
// Чистый Node-тестируемый расчёт защитных модификаторов техники как цели атаки
// (Голополе Эльдар, Титаническое Голополе, Мерцающее Поле Друкхари, Домино Поле
// Арлекинов, Спектральное Поле, Ночной Щит, Скиммер в ближнем бою).
// Без статических импортов тяжёлых библиотек и без зависимости от Foundry globals.

const HOLO_RE    = /Голопол|Holofield|Holo-Field/i;
const TITANIC_RE = /Титаническ.*Голопол|Titanic.*Holofield/i;
const FLICKER_RE = /Мерцающ.*Пол|Flickerfield/i;
const DOMINO_RE  = /Домино\s+Пол|Domino\s+Field/i;
const SPECTRAL_RE = /Спектральн.*Пол|Spectral\s+Field/i;
const NIGHT_RE   = /Ночн.*Щит|Night\s+Shield/i;
const POLY_RE    = /Полихроматическ.*Камуфляж/i;

/**
 * Собрать эффективные защитные флаги цели-техники из `system.derived`
 * с безопасным фоллбэком на `chassis`, встроенные `vehicleTrait`/`vehicleGear`,
 * `specialRules` и активные `options`, если `prepareVehicleData` ещё не вызывался.
 */
function readVehicleDefenseFlags(targetActor) {
  const sys = targetActor?.system || {};
  const der = sys.derived || null;
  const tf  = der?.traitFlags || {};
  const items = Array.isArray(targetActor?.items)
    ? targetActor.items
    : [...(targetActor?.items?.values?.() ?? targetActor?.items ?? [])];

  const rules = [
    ...(Array.isArray(sys.specialRules) ? sys.specialRules : []),
    ...(Array.isArray(sys.factionRules) ? sys.factionRules : []),
    ...(Array.isArray(sys.options) ? sys.options.filter(o => o?.active === true) : [])
  ];

  // Собираем названия источников для точного определения подписи поля.
  const sourceNames = [];
  for (const it of items) {
    if (it?.type === "vehicleTrait") sourceNames.push(String(it.name || ""));
    else if (it?.type === "vehicleGear" && it.system?.active !== false) sourceNames.push(String(it.name || ""));
  }
  for (const r of rules) {
    if (r?.name) sourceNames.push(String(r.name));
  }

  let holoField        = Boolean(der?.holoField || tf.holoField);
  let flickerfield     = Boolean(der?.flickerfield || tf.flickerfield);
  let rangedHitPenalty = Number(der?.rangedHitPenalty) || 0;
  let sizeModHit       = Number(der?.sizeModHit) || 0;
  let nightShield      = Boolean(der?.nightShield || tf.nightShield);
  let apVsLaserCover   = Number(der?.apVsLaserCover) || 0;
  const chassisType    = String(der?.chassisType || sys.chassis?.type || "");

  // Фоллбэк на предметы/правила, если `derived` не заполнен.
  if (!der) {
    for (const it of items) {
      if (!it) continue;
      if (it.type === "vehicleTrait") {
        const e = it.system?.effects || {};
        const nm = String(it.name || "");
        if (e.holoField || HOLO_RE.test(nm) || DOMINO_RE.test(nm)) {
          holoField = true;
          if (TITANIC_RE.test(nm)) sizeModHit = Math.min(sizeModHit, -3);
        }
        if (e.flickerfield || FLICKER_RE.test(nm)) flickerfield = true;
        if (e.nightShield || NIGHT_RE.test(nm)) nightShield = true;
      } else if (it.type === "vehicleGear" && it.system?.active !== false) {
        const e = it.system?.effects || {};
        const nm = String(it.name || "");
        if (e.holoField || HOLO_RE.test(nm) || DOMINO_RE.test(nm)) {
          holoField = true;
          if (TITANIC_RE.test(nm)) sizeModHit = Math.min(sizeModHit, -3);
        }
        if (e.flickerfield || FLICKER_RE.test(nm)) flickerfield = true;
        if (Number(e.rangedHitPenalty) < 0) rangedHitPenalty = Math.min(rangedHitPenalty, Number(e.rangedHitPenalty));
        if (Number(e.sizeModHit) < 0) sizeModHit = Math.min(sizeModHit, Number(e.sizeModHit));
        if (e.nightShield || NIGHT_RE.test(nm)) nightShield = true;
        if (Number(e.apVsLaserCover) > 0) apVsLaserCover = Math.max(apVsLaserCover, Number(e.apVsLaserCover));
        else if (SPECTRAL_RE.test(nm)) apVsLaserCover = Math.max(apVsLaserCover, 20);
        for (const gt of (Array.isArray(e.grantTraits) ? e.grantTraits : [])) {
          const gs = String(gt || "");
          if (HOLO_RE.test(gs) || DOMINO_RE.test(gs)) {
            holoField = true;
            if (TITANIC_RE.test(gs)) sizeModHit = Math.min(sizeModHit, -3);
          }
          if (FLICKER_RE.test(gs)) flickerfield = true;
          if (NIGHT_RE.test(gs)) nightShield = true;
        }
      }
    }
    for (const r of rules) {
      const e = r?.effects || {};
      const nm = String(r?.name || "");
      if (e.holoField || HOLO_RE.test(nm) || DOMINO_RE.test(nm)) {
        holoField = true;
        if (TITANIC_RE.test(nm)) sizeModHit = Math.min(sizeModHit, -3);
      }
      if (e.flickerfield || FLICKER_RE.test(nm)) flickerfield = true;
      if (Number(e.rangedHitPenalty) < 0) rangedHitPenalty = Math.min(rangedHitPenalty, Number(e.rangedHitPenalty));
      if (Number(e.sizeModHit) < 0) sizeModHit = Math.min(sizeModHit, Number(e.sizeModHit));
      if (e.nightShield || NIGHT_RE.test(nm)) nightShield = true;
      if (Number(e.apVsLaserCover) > 0) apVsLaserCover = Math.max(apVsLaserCover, Number(e.apVsLaserCover));
      else if (SPECTRAL_RE.test(nm)) apVsLaserCover = Math.max(apVsLaserCover, 20);
    }
  }

  let fieldLabel = "Голополе Эльдар (Holofield)";
  if (sourceNames.some(n => DOMINO_RE.test(n))) fieldLabel = "Домино Поле Арлекинов";
  else if (sourceNames.some(n => TITANIC_RE.test(n))) fieldLabel = "Титаническое Голополе Эльдар";
  else if (sourceNames.some(n => FLICKER_RE.test(n)) || (flickerfield && !holoField)) {
    fieldLabel = "Мерцающее Поле (Flickerfield)";
  }

  return {
    hasHolo: holoField || flickerfield,
    fieldLabel,
    rangedHitPenalty,
    sizeModHit: (sizeModHit < 0) ? sizeModHit : (sourceNames.some(n => TITANIC_RE.test(n)) ? -3 : sizeModHit),
    nightShield,
    polychromatic: sourceNames.some(n => POLY_RE.test(n)),
    apVsLaserCover,
    isSkimmer: Boolean(der?.skimmer) || chassisType === "skimmer"
  };
}

/**
 * Рассчитать автоматические защитные модификаторы техники при атаке по ней.
 *
 * @param {object} targetActor — актёр-цель
 * @param {object} [opts]
 * @param {boolean} [opts.isMelee=false] — рукопашная атака
 * @param {boolean} [opts.isPointBlank=false] — дистанция «в упор» (≤ 3 м)
 * @param {boolean} [opts.isLaser=false] — лазерный урон E(Ls)
 * @returns {{
 *   hitMods: Array<{ key: string, label: string, mod: number, auto: boolean }>,
 *   sizeDelta: number,
 *   blockAim: boolean,
 *   blockCalledShot: boolean,
 *   notes: string[]
 * }}
 */
export function vehicleTargetAttackMods(targetActor, {
  isMelee = false,
  isPointBlank = false,
  isLaser = false
} = {}) {
  const empty = { hitMods: [], sizeDelta: 0, blockAim: false, blockCalledShot: false, notes: [] };
  if (!targetActor || targetActor.type !== "vehicle") return empty;

  const st = readVehicleDefenseFlags(targetActor);
  const hitMods = [];
  const notes = [];
  let sizeDelta = 0;
  let blockAim = false;
  let blockCalledShot = false;

  // Голополе Эльдар / Титаническое Голополе / Мерцающее Поле Друкхари / Домино Поле Арлекинов:
  // работает против всех стрелковых атак дальше дистанции «в упор».
  if (st.hasHolo && !isMelee && !isPointBlank) {
    hitMods.push({
      key: "veh_holo",
      label: st.fieldLabel,
      mod: st.rangedHitPenalty < 0 ? st.rangedHitPenalty : -20,
      auto: true
    });
    sizeDelta = st.sizeModHit < 0 ? st.sizeModHit : -2;
    blockAim = true;
    blockCalledShot = true;
  } else if (!st.hasHolo && !isMelee && !isPointBlank) {
    if (st.rangedHitPenalty < 0) {
      hitMods.push({
        key: "veh_ranged_pen",
        label: "Защитное поле цели",
        mod: st.rangedHitPenalty,
        auto: true
      });
    }
    if (st.sizeModHit < 0) sizeDelta = st.sizeModHit;
  }

  // Скиммер в ближнем бою: −10 к рукопашным атакам по нему (DoomBC Machines, стр. 3).
  if (isMelee && st.isSkimmer) {
    hitMods.push({
      key: "veh_skimmer_melee",
      label: "Скиммер в ближнем бою",
      mod: -10,
      auto: true
    });
  }

  // Спектральное Поле: укрытие AP 20 против лазерного урона E(Ls).
  if (st.apVsLaserCover > 0 && isLaser) {
    notes.push(`Спектральное Поле: укрытие AP ${st.apVsLaserCover} против E(Ls)`);
  }

  // Ночной Щит Друкхари: сдвигаемый шаблон смещается на 1d10 м (сторона по 1d8).
  if (st.nightShield) {
    notes.push("Ночной Щит: сдвигаемый шаблон смещается на 1d10 м (сторона смещения по 1d8)");
  }

  // Полихроматический Камуфляж (Пустотный Ткач Арлекинов): максимальный итоговый бонус стрельбы +0.
  if (st.polychromatic && !isMelee) {
    notes.push("Полихроматический Камуфляж: максимальный бонус стрельбы по технике не превышает +0");
  }

  return { hitMods, sizeDelta, blockAim, blockCalledShot, notes };
}
