// module/weapons/core-factions.mjs
// Автоматизация уникальных правил оружия базового корбука, Империума, Хаоса, Механикум, Культов Смерти и Серых Рыцарей.

const wName = (w) => String(w?.name || "");
const hasToggle = (ctx, key) => Array.isArray(ctx?.toggles) && ctx.toggles.includes(key);

const isNeuralShredder = (nm) => /Нейральный Шредер|Нейро-Срыватель|Neural Shredder|Neuro-Disruptor/i.test(nm);
const isEmpyrealLance = (nm) => /Empyreal Lance|Эмпирийное Копь[ёе]/i.test(nm);
const isHellblade = (nm) => /Адский Клинок|Hellblade/i.test(nm);
const isMisericorde = (nm) => /Misericorde|Мизерикорд(?!ия)/i.test(nm);
const isBreacher = (nm) => /Breacher|Прорыватель/i.test(nm);
const isDendriteBlade = (nm) => /Dendrite Blade|Дендрит Лезвие/i.test(nm);
const isEradication = (nm) => /Искореняющий (Пистолет|Излучатель)|Eradication/i.test(nm);
const isConversionBeamer = (nm) => /Конверсионный Излучатель|Conversion Beamer/i.test(nm);
const isMagmaCutters = (nm) => /Magma Cutters|Магма-Резаки/i.test(nm);
const isPsilencer = (nm) => /Псиглушитель|Psilencer|Psylencer/i.test(nm);
const isOmnissianAxe = (nm) => /Топор Омниссии|Omnissian Axe/i.test(nm);
const isSimulacrum = (nm) => /Simulacrum Imperialis|Симулякрум Империалис/i.test(nm);
const isBloodskullBurst = (nm) => /Взрыв Сердца Кровавого Черепа/i.test(nm);
const isClawBladesImplant = (nm) => /Когти-Лезвия\s*\(имплант\)/i.test(nm);
const isControlStave = (nm) => /Control Stave|Посох Контроля/i.test(nm);
const isTwoHandConcussive0 = (nm) => /^(?:Силовая Булава|Силовой Кистень|Крозиус Арканум|Проклятый Крозиус)(?=$|[\s/(«"–-])/i.test(nm) || isControlStave(nm);
const isArcusMaul = (nm) => /Шоковая Палица Аркус/i.test(nm);
const isBlastmaster = (nm) => /Бластмастер/i.test(nm);
const isOrthlack = (nm) => /Дуэльный Револьвер Ортхлак/i.test(nm);
const isVoltaicBlaster = (nm) => /Voltaic Blaster|Вольтаик Бластер/i.test(nm);
const isSearingBlade = (nm) => /Прожигающий Клинок/i.test(nm);
const isCtanPhaseKnife = (nm) => /Фазовый Нож К['’]?Тан|C['’]?Tan Phase/i.test(nm);
const isEtherblade = (nm) => /Эфироклинок|Etherblade/i.test(nm);
const isAxonRazor = (nm) => /Аксонная Бритва|Axon Razor/i.test(nm);

/** Провайдер модификаторов диалога атаки для оружия базовых и имперских/хаос/механикум фракций. */
export function coreWeaponAttackCtx(_actor, weapon, { isMelee = false, techniqueOpts = null } = {}, res) {
  const nm = wName(weapon);
  if (!nm) return;

  if (isMelee && isMisericorde(nm) && techniqueOpts?.techKey === "thrust") {
    res.jointAimMod += 10;
    res.eyeAimMod += 10;
    res.notes.push("Мизерикорд (Выпад): дополнительно −10 к штрафу в сочленение или глаз.");
  }
  if (isMelee && isEmpyrealLance(nm)) {
    res.hit.push({ key: "wp-empyreal-psyker", label: "Эмпирийное Копьё: против Псайкера (+10 WS)", mod: 10, auto: false });
    res.toggles.push({ key: "wp-empyreal-psy-dmg", label: "Эмпирийное Копьё: против Псайкера (+1d10 Dmg)" });
  }
  if (isMelee && isHellblade(nm)) {
    res.toggles.push({ key: "wp-hellblade-1", label: "Адский Клинок: 1 убийство в бою (+2 Dmg)" });
    res.toggles.push({ key: "wp-hellblade-3", label: "Адский Клинок: 3 убийства в бою (+6 Dmg)" });
  }
  if (isMelee && isBreacher(nm)) {
    res.toggles.push({ key: "wp-breacher-2", label: "Прорыватель: серия по одной цели (+10 Pen)" });
    res.toggles.push({ key: "wp-breacher-4", label: "Прорыватель: серия по одной цели (+20 Pen)" });
  }
  if (isMelee && isDendriteBlade(nm)) {
    res.toggles.push({ key: "wp-dendrite-power", label: "Дендрит Лезвие: Силовой профиль (E, +4 Dmg, Pen 7, Power Field)" });
  }
  if (isMelee && isArcusMaul(nm)) {
    res.toggles.push({ key: "wp-arcus-power", label: "Шоковая Палица Аркус: Силовой режим (Power Field, Pen 5)" });
  }
  if (!isMelee && isEradication(nm)) {
    res.toggles.push({ key: "wp-erad-mid", label: "Искореняющий луч (средняя дистанция): +1d10 Dmg, +3 Pen" });
    res.toggles.push({ key: "wp-erad-close", label: "Искореняющий луч (ближняя дистанция): +2d10 Dmg, +6 Pen" });
  }
  if (!isMelee && isConversionBeamer(nm)) {
    res.toggles.push({ key: "wp-conv-50", label: "Конверсионный Излучатель (50+ м): +1d10 Dmg, +2 Pen" });
    res.toggles.push({ key: "wp-conv-100", label: "Конверсионный Излучатель (100+ м): +2d10 Dmg, +4 Pen" });
  }
  if (!isMelee && isBlastmaster(nm)) {
    res.toggles.push({ key: "wp-blastmaster-alt", label: "Бластмастер (альт. залп S): 3d10+10 X, Pen 8, Blast (4)" });
  }
  if (!isMelee && isOrthlack(nm)) {
    res.toggles.push({ key: "wp-orthlack-shotgun", label: "Револьвер Ортхлак (дробовик): Scatter, Recoil (4)" });
  }
}

/** Провайдер эффектов броска урона/свойств для оружия базовых и имперских/хаос/механикум фракций. */
export function coreWeaponRollFx(ctx) {
  const { weapon, isMelee, gripKey } = ctx || {};
  const nm = wName(weapon);
  if (!nm) return null;
  const out = [];

  if (!isMelee && isNeuralShredder(nm)) {
    out.push({ soakWithWp: true, label: `${nm}: поглощается через W.b вместо T.b` });
  }
  if (isMelee && isEmpyrealLance(nm)) {
    const patch = { noForcePen: true, label: "Эмпирийное Копьё: Force только к урону (+бPR, без Pen)" };
    if (hasToggle(ctx, "wp-empyreal-psy-dmg")) {
      patch.bonusDice = 1;
      patch.label = "Эмпирийное Копьё (vs Псайкер): +1d10 Dmg, Force только к урону";
    }
    out.push(patch);
  }
  if (isMelee && isHellblade(nm)) {
    if (hasToggle(ctx, "wp-hellblade-3")) out.push({ dmg: 6, label: "Адский Клинок (3 убийства): +6 Dmg" });
    else if (hasToggle(ctx, "wp-hellblade-1")) out.push({ dmg: 2, label: "Адский Клинок (1 убийство): +2 Dmg" });
  }
  if (isMelee && isBreacher(nm)) {
    if (hasToggle(ctx, "wp-breacher-4")) out.push({ pen: 20, label: "Прорыватель (накопл.): +20 Pen" });
    else if (hasToggle(ctx, "wp-breacher-2")) out.push({ pen: 10, label: "Прорыватель (накопл.): +10 Pen" });
  }
  if (isMelee && isDendriteBlade(nm) && hasToggle(ctx, "wp-dendrite-power")) {
    out.push({ dmg: 4, pen: 5, damageType: "energy", props: [{ key: "powerField" }], label: "Дендрит Лезвие (Силовой): E, Power Field" });
  }
  if (isMelee && isArcusMaul(nm) && hasToggle(ctx, "wp-arcus-power")) {
    out.push({ dmg: 3, pen: 4, damageType: "energy", props: [{ key: "powerField" }], label: "Шоковая Палица Аркус (Силовой): E, Pen 5, Power Field" });
  }
  if (!isMelee && isEradication(nm)) {
    if (hasToggle(ctx, "wp-erad-close")) out.push({ bonusDice: 2, pen: 6, label: "Искореняющий луч (ближняя): +2d10 Dmg, +6 Pen" });
    else if (hasToggle(ctx, "wp-erad-mid")) out.push({ bonusDice: 1, pen: 3, label: "Искореняющий луч (средняя): +1d10 Dmg, +3 Pen" });
  }
  if (!isMelee && isConversionBeamer(nm)) {
    if (hasToggle(ctx, "wp-conv-100")) out.push({ bonusDice: 2, pen: 4, label: "Конверсионный Излучатель (100+ м): +2d10 Dmg, +4 Pen" });
    else if (hasToggle(ctx, "wp-conv-50")) out.push({ bonusDice: 1, pen: 2, label: "Конверсионный Излучатель (50+ м): +1d10 Dmg, +2 Pen" });
  }
  if (!isMelee && isBlastmaster(nm) && hasToggle(ctx, "wp-blastmaster-alt")) {
    out.push({ bonusDice: 1, dmg: 4, pen: 4, damageType: "blast", props: [{ key: "blast", rating: 4 }], label: "Бластмастер (альт. режим): Blast (4)" });
  }
  if (!isMelee && isOrthlack(nm) && hasToggle(ctx, "wp-orthlack-shotgun")) {
    out.push({ props: [{ key: "scatter" }, { key: "recoil", rating: 4 }], label: "Ортхлак (дробовик): Scatter, Recoil (4)" });
  }
  if (isMagmaCutters(nm)) {
    out.push({ bypassMeltaPen: 15, label: "Магма-Резаки: против иммунных к Melta Pen → 15" });
  }
  if (isPsilencer(nm)) {
    out.push({ cardNote: "🔮 Псиглушитель: получает бонус Force к Dmg/Pen; может провести Выжигание Души (−20) по одной из целей." });
  }
  if (isVoltaicBlaster(nm)) {
    out.push({ cardNote: "⚡ Вольтаик Бластер: игнорирует AP от Machine; цели с Machine получают 1 непоглощ. E в голову за Провал Shocking." });
  }
  if (isBloodskullBurst(nm)) {
    const q = String(weapon?.system?.quality || "common").toLowerCase();
    if (q === "good" || q === "best" || q === "artisan") {
      out.push({ props: [{ key: "flame" }, { key: "tainted" }, { key: "tearing" }], label: "Сердце Кровавого Черепа (Good.Q+): Flame, Tainted, Tearing vs псайкеры" });
    }
  }
  if (isClawBladesImplant(nm)) {
    const q = String(weapon?.system?.quality || "common").toLowerCase();
    if (q === "best" || q === "artisan") {
      out.push({ props: [{ key: "tearing" }, { key: "toxic", rating: 0 }], label: "Когти-Лезвия (Best.Q): Tearing, Toxic (0)" });
    } else if (q === "good") {
      out.push({ props: [{ key: "tearing" }], label: "Когти-Лезвия (Good.Q): Tearing" });
    }
  }
  if (isMelee && String(gripKey || "") === "2р" && isTwoHandConcussive0(nm)) {
    out.push({ props: [{ key: "concussive", rating: 0 }], label: "Двуручный хват: Concussive (0)" });
  }
  if (isMelee && isSearingBlade(nm)) {
    out.push({
      shieldRatingPenalty: 25,
      cardNote: "🔥 Прожигающий Клинок: −25 к рейтингу техно-щитов; разрушает обычное оружие 100%, способен разрушать Power Field и Reinforced.",
      label: "Прожигающий Клинок: −25 рейтинг щитов"
    });
  }
  if (isMelee && (isCtanPhaseKnife(nm) || isEtherblade(nm))) {
    out.push({
      ignoreShield: true,
      label: `${nm}: игнорирует силовые щиты`
    });
  }
  if (isMelee && isAxonRazor(nm)) {
    out.push({
      cardNote: "⚡ Аксонная Бритва: атаки парируются со штрафом −20; сама не может парировать; не наносит прямой урон, но при пробитии брони включает Crippling (6)."
    });
  }

  return out.length ? out : null;
}

/** Пассивные бонусы навыков от экипированного оружия (Топор Омниссии, Симулякрум, Когти-Лезвия, Посох Контроля). */
export function coreWeaponTestMods(actor, { skillKey = "", charKey = "" } = {}) {
  const mods = [];
  const equipped = (actor?.items || []).filter(i => i.type === "weapon" && i.system?.equipped);
  for (const w of equipped) {
    const nm = wName(w);
    if (skillKey === "techUse" && isOmnissianAxe(nm)) {
      mods.push({ key: "wp-omnissian-tech", talent: "Топор Омниссии", label: "Топор Омниссии (встроенный Комби-Инструмент при подключении к МИУ)", mod: 10, auto: false });
    }
    if (charKey === "wp" && isSimulacrum(nm)) {
      mods.push({ key: "wp-simulacrum-morale", talent: "Симулякрум Империалис", label: "Симулякрум Империалис (поднят): Мораль и Страх (+10)", mod: 10, auto: false });
    }
    if ((skillKey === "medicae" || skillKey === "interrogate") && isClawBladesImplant(nm)) {
      mods.push({ key: "wp-clawblades-med", talent: "Когти-Лезвия", label: "Когти-Лезвия: хирургия / Первая Помощь / пытки (+5)", mod: 5, auto: false });
    }
    if (skillKey === "command" && isControlStave(nm)) {
      mods.push({ key: "wp-ctrlstave-cmd", talent: "Посох Контроля", label: "Посох Контроля (с Короной Маршала): переброс Командования скитариями", mod: 0, auto: false, note: "Переброс Командования скитариями" });
    }
  }
  return mods;
}
