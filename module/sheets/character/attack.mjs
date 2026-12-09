// module/sheets/character/attack.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { talentAttackContext } from "../../constants/talent-mechanics.mjs";
import { _executeAttackRoll } from "../../combat/attack.mjs";
import { applyFeralOldWays, deathWorldNoSurprise, fortressRangedHatredMods } from "../../combat/attack/profile.mjs";
export { deathWorldNoSurprise, fortressRangedHatredMods };
import { effectiveClip, effectiveRange, effectiveRoF, getModEffects, mergeWeaponPropEntries } from "../../combat/weapon-mods.mjs";
import { aggregateAuto, resolveWeaponPropsList } from "../../combat/weapon-properties.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { GRIPS, MELEE_STANCES, MELEE_TECHNIQUES, checkMeleeTechnique, gripEffects, parseGrips } from "../../constants/combat.mjs";
import { DAMAGE_TYPES, WEAPON_CLASSES } from "../../constants/items.mjs";
import { VEHICLE_AIM_TARGETS } from "../../constants/vehicle.mjs";
import { qualityEffects } from "../../constants/quality.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import { evalTest, testNotes, testOpts } from "../../helpers/test.mjs";
import { _buildAmmoModString, _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { decorateCogFrame } from "../v2/legacy-sheet.mjs";
import { _resolveCharFormula } from "./shared.mjs";
import { beginTargeting } from "../../combat/aim.mjs";
import { getCommandModifiers } from "../../combat/command.mjs";
import { computeAimBonus, computeTargetAttackModifiers } from "../../combat/target-modifiers.mjs";
import { vehicleTargetAttackMods } from "../../combat/vehicle-defense.mjs";
import { esc } from "../../helpers/html.mjs";

export { computeAimBonus };

export class AttackMixin {
  async _showAttackDialog(item, techniqueOpts = {}) {
    const sys     = item.system;
    // forceMelee: стрелковое оружие используется как рукопашное (приклад/в упор,
    // стр. 40) — тест по WS, рукопашные режимы/модификаторы.
    const forceMelee = !!techniqueOpts.forceMelee;
    // Метательное: по умолчанию бросок (BS); не-гранаты можно использовать и
    // как рукопашное (WS) — переключается выбором режима атаки (стр. 35).
    const isThrown  = sys.weaponClass === "thrown" && !forceMelee && !techniqueOpts.techniqueLabel;
    const isGrenade = isThrown && sys.weaponType === "grenade";
    const isMelee = sys.weaponClass === "melee" || (sys.weaponClass === "thrown" && !isThrown) || forceMelee;
    const charKey = isMelee ? "ws" : "bs";

    // ── Хват и профиль выбираются в HUD (флаги оружия) или передаются в opts ──
    //   Здесь применяются молча: пилюль выбора в окне атаки больше нет (стр. 39, 207-221).
    const gripList  = isMelee ? parseGrips(sys.grips) : [];
    const primGrip  = gripList[0] || "";
    const gripKey   = techniqueOpts.gripKey
                   ?? item.getFlag?.("warhammer-dbc", "hudGrip")
                   ?? primGrip;
    const gripDef   = GRIPS[gripKey] ? gripEffects(gripKey, gripKey !== primGrip) : null;
    const atkProfiles = Array.isArray(sys.profiles) ? sys.profiles : [];
    let   profIdx   = techniqueOpts.profileIdx;
    if (profIdx === undefined || profIdx === null) profIdx = item.getFlag?.("warhammer-dbc", "hudProfile");
    profIdx = Number.isFinite(Number(profIdx)) ? Number(profIdx) : -1;
    const atkProfile  = (profIdx >= 0) ? (atkProfiles[profIdx] || null) : null;
    // Обратный хват (Об) на Выпаде (thrust) идёт без штрафа −10 WS (стр. 39).
    const gripWs      = (gripKey === "Об" && techniqueOpts.techKey === "thrust") ? 0 : (gripDef ? gripDef.ws : 0);
    const attackNote  = [
      atkProfile ? `Профиль: ${atkProfile.label || "доп."}${atkProfile.damage ? ` (${atkProfile.damage})` : ""}` : "",
      gripDef ? `Хват: ${gripDef.label}${gripDef.ws ? ` · WS ${gripDef.ws >= 0 ? "+" : ""}${gripDef.ws}` : ""}${gripDef.dmgFlat ? ` · урон ${gripDef.dmgFlat >= 0 ? "+" : ""}${gripDef.dmgFlat}` : ""}${gripDef.sbHalf ? " · ½S.b" : ""} — ${gripDef.note}` : ""
    ].filter(Boolean).join("<br>");

    // ── Особые свойства оружия (+ модификации + боеприпас) ───────────────────
    const modFx      = getModEffects(this.actor, item);
    const loadedAmmo = (!isMelee && sys.loadedAmmoId) ? this.actor.items.get(sys.loadedAmmoId) : null;
    const ammoSys    = loadedAmmo?.system;
    const propSource = (atkProfile && Array.isArray(atkProfile.weaponProps) && atkProfile.weaponProps.length)
      ? { system: { weaponProps: atkProfile.weaponProps } }
      : item;
    // Свойства модификаций (вкл. propDeltas) и заряженного боеприпаса (removeProps/properties/propDeltas, стр. 203)
    const _entries   = mergeWeaponPropEntries(propSource, modFx, loadedAmmo);
    applyFeralOldWays(_entries, this.actor);
    const wProps      = resolveWeaponPropsList(_entries);
    const wp           = aggregateAuto(wProps);
    // Таланты (реестр механик): модификаторы к попаданию, условные эффекты броска,
    // правки штрафов Избирательной/дальности/ландшафта (стр. 60-110).
    const tCtx         = talentAttackContext(this.actor, item, { isMelee });
    // Качество: рукопашное даёт мод на тесты с оружием (Poor −10 / Good +5 / Best +10)
    const qTestMod     = isMelee ? (qualityEffects(item).auto.testMod || 0) : 0;
    const wpAttackMod  = (wp.attackMod || 0) + (modFx.attackMod || 0) + qTestMod;
    const wantShortBox = !isMelee && (wp.meltaShort || wp.scatter);
    const wantMaximal  = !isMelee && wp.maximal;

    const stance      = this.actor.system.meleeStance || "standard";
    const stanceDef   = MELEE_STANCES[stance];
    const stanceBonus = isMelee ? (stanceDef?.wsBonus ?? 0) : 0;

    const ammoAtkMod    = ammoSys?.attackMod ?? 0;
    const extraAimMod   = (modFx.aimMod || 0) + (!isMelee ? (Number(ammoSys?.aimMod) || 0) : 0);
    const currentAiming = this.actor.system.aiming || "none";
    const aimingBonus   = computeAimBonus(currentAiming, wp, isMelee ? "melee" : "single", { extraAimMod });

    // Состояние первой выбранной цели — нужно для штрафов сочленений, техники и защитных полей.
    const tgtActor       = [...(game.user?.targets ?? [])][0]?.actor ?? null;
    const tgtIsVehicle   = tgtActor?.type === "vehicle";
    const tgtDeathWorld  = deathWorldNoSurprise(tgtActor);
    const tgtJointAimMod = tgtActor?.system?.armorQualityMods?.jointAimMod ?? 0;
    const isLaserAttack  = !isMelee && (
      String((!isMelee && ammoSys?.damageSubtype) || modFx.damageSubtype || atkProfile?.damageSubtype || sys.damageSubtype || "").toLowerCase() === "ls"
      || sys.weaponType === "las"
    );
    const vehDef = tgtIsVehicle
      ? vehicleTargetAttackMods(tgtActor, { isMelee, isPointBlank: false, isLaser: isLaserAttack })
      : { hitMods: [], sizeDelta: 0, blockAim: false, blockCalledShot: false, notes: [] };
    const noAimEffective = !!(wp.noAim || vehDef.blockAim);

    const techBonus = techniqueOpts.extraBonus ?? 0;
    const charBase  = (this.actor.system.characteristics[charKey]?.total ?? 0) + (sys.attackBonus || 0) + wpAttackMod + gripWs;
    const charVal   = charBase + techBonus + stanceBonus + (noAimEffective ? 0 : aimingBonus) + ammoAtkMod;

    // Штраф усталости (мод препаратов уже учтён в char.total)
    const hasFatigue = (this.actor.system.fatigue?.value ?? 0) >= 1;

    // Эффективные параметры магазина и RoF с учётом модификаций оружия и боеприпаса
    const effMagMax = effectiveClip(item, modFx, isMelee ? null : loadedAmmo);
    const { single: effRofSingle, semi: effRofSemi, full: effRofFull } = effectiveRoF(item, modFx, isMelee ? null : loadedAmmo);

    const rofModes = [];
    if (isMelee) {
      // Базы рукопашной атаки (стр. 37). Если приём сам является базой
      // (Натиск/Полная/Осторожная), его бонус уже в techBonus — база одна, ±0.
      if (techniqueOpts.isBase) {
        rofModes.push({ value: techniqueOpts.baseKey || "melee", label: `${techniqueOpts.techniqueLabel} (учтено в приёме)`, bonus: 0 });
      } else {
        const cantCharge = !!this.actor.system.conditions?.prone || stance === "rapidstrike";
        const allMeleeBases = [
          { value: "melee",   label: "Стандартная атака (+10)",        bonus: 10  },
          ...(!cantCharge ? [{ value: "charge",  label: "Натиск (+20, движение ≥4м)",     bonus: 20  }] : []),
          { value: "allout",  label: "Полная атака (+30, без Физ. Избеганий)", bonus: 30 },
          { value: "careful", label: "Осторожная атака (−10, Избегания +10)", bonus: -10 },
          { value: "free",    label: "Свободная атака (±0)",           bonus: 0   }
        ];
        const allowed = Array.isArray(techniqueOpts.allowedBases) && techniqueOpts.allowedBases.length
          ? new Set(techniqueOpts.allowedBases) : null;
        for (const m of allMeleeBases) if (!allowed || allowed.has(m.value)) rofModes.push(m);
      }
    } else if (isThrown) {
      const sbT = this.actor.system.characteristics.s?.bonus ?? 0;
      rofModes.push({ value: "throw", label: `Бросок (BS, Rng ${sbT * 3} м)`, bonus: 0 });
      rofModes.push({ value: "melee",  label: "Рукопашная: Стандартная атака (WS +10)", bonus: 10, char: "ws" });
      if (!this.actor.system.conditions?.prone && stance !== "rapidstrike") {
        rofModes.push({ value: "charge", label: "Рукопашная: Натиск (WS +20)", bonus: 20, char: "ws" });
      }
    } else {
      const fmtRofBon = (n) => (n > 0 ? `+${n}` : n < 0 ? `${n}` : "±0");
      const singleBon = 10  + (modFx.singleShotMod || 0);
      const semiBon   = 0   + (modFx.semiMod || 0) + (Number(ammoSys?.semiMod) || 0);
      const fullBon   = -10 + (modFx.fullMod || 0) + (Number(ammoSys?.fullMod) || 0);
      if (effRofSingle > 0)
        rofModes.push({ value: "single", label: `Одиночный выстрел (${fmtRofBon(singleBon)})`, bonus: singleBon });
      if (effRofSemi > 0)
        rofModes.push({ value: "semi",   label: `Короткая очередь (${fmtRofBon(semiBon)}, ${effRofSemi} выстр.)`,  bonus: semiBon });
      if (effRofFull > 0)
        rofModes.push({ value: "full",   label: `Длинная очередь (${fmtRofBon(fullBon)}, ${effRofFull} выстр.)`,   bonus: fullBon });
      // Широкая очередь (стр. 35): RoF −2, расход прежний, Уклонение от неё −20.
      if (effRofSemi >= 3)
        rofModes.push({ value: "wideSemi", label: `Широкая короткая (${fmtRofBon(semiBon)}, до ${effRofSemi - 2} поп., Укл. −20)`, bonus: semiBon });
      if (effRofFull >= 3)
        rofModes.push({ value: "wideFull", label: `Широкая длинная (${fmtRofBon(fullBon)}, до ${effRofFull - 2} поп., Укл. −20)`, bonus: fullBon });
      if (effRofSemi > 0 || effRofFull > 0)
        rofModes.push({ value: "suppression", label: "Стрельба на подавление (−20)", bonus: -20 });
    }

    // Точное (Precise): −20 к штрафу Избирательных по сочленениям и глазам.
    // Если цель — техника (DoomBC Machines, стр. 3), прицел идёт по частям машины!
    const csMod = wp.calledShotMod || 0;
    let aimTargets = tgtIsVehicle
      ? [
          ...VEHICLE_AIM_TARGETS.map(t => ({ value: t.value, label: t.label, penalty: t.penalty, vehiclePart: t.part })),
          ...(isMelee && !tgtActor.system?.derived?.walker
            ? [{ value: "weakspot", label: "Уязвимые места → Корма (−20)", penalty: -20, vehiclePart: "Корпус", forceRear: true }]
            : [])
        ]
      : [
          { value: "",       label: "— Без прицела —",      penalty:   0 },
          { value: "torso",  label: "Торс (−10)",            penalty: -10 },
          { value: "leg",    label: "Нога (−15)",             penalty: -15 },
          { value: "arm",    label: "Рука (−20)",             penalty: -20 },
          { value: "head",   label: "Голова (−20)",           penalty: -20 },
          { value: "joint",  label: "Сочленение/Шея",         penalty: -40 + tgtJointAimMod, precise: true },
          { value: "eye",    label: "Глаз",                   penalty: -50 + tgtJointAimMod, precise: true }
        ];
    // Неточное / Взрывное (Imprecise) / Рассеивание / Широкий Взмах / Голополе/Мерцающее Поле цели:
    // нельзя делать Избирательные попадания.
    if (wp.noCalledShot || techniqueOpts.noCalledShot || vehDef.blockCalledShot) {
      aimTargets = [aimTargets[0]];
    } else if (techniqueOpts.forceHead) {
      // Приём «Оглушить» без Takedown: обязательно в голову, штраф −20 уже в techBonus
      aimTargets = [{ value: "head", label: "Голова (в приёме)", penalty: 0 }];
    }
    // Sure Strike / Precise Blow / Deadeye Shot / Sharpshooter + modFx.calledShotMod (напр. Прицел Окулюс).
    const totalAimReduce = (tCtx.aimReduce || 0) + (modFx.calledShotMod || 0);
    if (totalAimReduce && !techniqueOpts.forceHead) {
      for (const t of aimTargets) {
        if (!t.value) continue;
        t.penalty = totalAimReduce > 0
          ? Math.min(0, t.penalty + totalAimReduce)
          : (t.penalty + totalAimReduce);
      }
    }
    const aimHtml = aimTargets.map(t => {
      const pen = (t.precise && csMod) ? Math.min(0, t.penalty + csMod) : t.penalty;
      // Подпись всегда из фактического штрафа (таланты/Precise меняют его).
      const lbl = t.value ? `${t.label.replace(/\s*\(.*\)\s*$/, "")} (${pen})` : t.label;
      return `<option value="${t.value}" data-penalty="${pen}">${lbl}</option>`;
    }).join("");

    let ammoDialogHtml = "";
    if (!isMelee) {
      const magCur   = sys.magazineCur || 0;
      const magMax   = effMagMax;
      const magCls   = magCur === 0 ? "ammo-empty"
        : magCur <= Math.ceil(magMax * 0.25) ? "ammo-low" : "";
      const ammoMods = loadedAmmo ? _buildAmmoModString(ammoSys) : "";
      ammoDialogHtml = `
        <div class="atk-ammo-block">
          <span class="atk-ammo-label">${rollIcon("spark","#8fd0ff")}Боеприпасы:</span>
          <span class="atk-ammo-name">${loadedAmmo ? esc(loadedAmmo.name) : "стандартные"}</span>
          ${ammoMods ? `<span class="atk-ammo-mods">(${esc(ammoMods)})</span>` : ""}
          <span class="atk-ammo-mag ${magCls}">Магазин: <b>${magCur}/${magMax}</b></span>
        </div>`;
    }

    // Состояние первой выбранной цели — авто-отметки ситуативных модификаторов (единый хелпер target-modifiers.mjs).
    const tgtCond   = tgtActor?.system?.conditions || {};
    const tgtStance = MELEE_STANCES[tgtActor?.system?.meleeStance || "standard"];
    const isEncumbered = (Number(this.actor.system.encumbrance?.current) || 0) > (Number(this.actor.system.encumbrance?.max) || Infinity);
    const tgtMods = computeTargetAttackModifiers(tgtActor, { isMelee, pointBlank: false, wp, vehDef: tgtIsVehicle ? vehDef : null });
    const tgtSize = tgtMods.tgtSize;
    const tgtHelpless = tgtMods.helpless;
    const tgtNimbleFx = tgtMods.nimble;
    const tgtNimble = tgtNimbleFx.rawValue;
    const tgtHolo = tgtMods.holoMod !== 0;
    const tgtClone = Math.abs(tgtMods.cloneMod);
    const effTgtSize = tgtMods.effTgtSize;
    const postHoloRawSize = tgtMods.postHoloRawSize;
    const vehSizeDeltaMod = tgtMods.vehSizeDeltaMod;
    const commonMods = [
      ...vehDef.hitMods.map(m => ({ vehKey: m.key, label: m.label, value: m.mod, autoCheck: m.auto })),
      ...(vehSizeDeltaMod !== 0 ? [{ vehKey: "veh_holo_size", label: `Поле цели: Размер ${vehDef.sizeDelta}`, value: vehSizeDeltaMod, autoCheck: true }] : []),
      ...(tgtHolo ? [{ label: "Голо-Поле Эльдар цели (Holo-Field)", value: -20, autoCheck: true }] : []),
      ...(tgtClone > 0 ? [{ label: `Клонирующее Поле цели (−${tgtClone})`, value: -tgtClone, autoCheck: true }] : []),
      ...(!isMelee && wp.impulse ? [{ label: "Импульсное (очередь; ×2 без движения)", value: 10 }] : []),
      ...(tgtNimbleFx.value > 0 ? [{ label: `Цель Проворна (Nimble ${tgtNimbleFx.value})`, value: -tgtNimbleFx.value, autoCheck: true }] : []),
      ...(tgtNimble > 0 && tgtNimbleFx.suppressed ? [{ label: `Nimble ${tgtNimble} цели снят (Оглушена/Беспомощна)`, value: 0 }] : []),
      ...(!tgtNimble && tgtNimbleFx.base && tgtNimbleFx.note ? [{ label: `Nimble цели снят: ${tgtNimbleFx.note}`, value: 0 }] : []),
      ...(effTgtSize ? [{ label: `Размер цели ${effTgtSize > 0 ? "+" : ""}${effTgtSize}`, value: effTgtSize * 10, autoCheck: true }] : []),
      // Tireless / Mental Fortitude могут снимать штраф (стр. 67).
      { label: "Усталость",     value: -10, autoCheck: hasFatigue && this._getFatiguePenalty(charKey) !== 0 },
      { label: "Перевес",       value: -10, autoCheck: isEncumbered },
      ...(!isMelee ? [{ label: "Слабый свет",   value: -10 }] : []),
      { label: "Дым / туман",   value: isMelee ? -10 : -20 },
      { label: "Тьма",          value: isMelee ? -20 : -30 },
      // Собственные состояния (стр. 43): Ослеплён — BS авто-провал, WS −30; лёжа — WS −20.
      { label: "Ослеплён",      value: isMelee ? -30 : -99, autofail: !isMelee, autoCheck: !!this.actor.system.conditions?.blinded },
      ...(isMelee ? [{ label: "Сам лежит",   value: -20, autoCheck: !!this.actor.system.conditions?.prone }] : []),
      { label: "Цель лежит",    value: isMelee ?  20 : -20, autoCheck: !!tgtCond.prone, proneTgt: !isMelee },
      { label: "Цель бежит",    value: isMelee ?  20 : -20 },
      { label: "Цель Оглушена", value: 20, autoCheck: !!tgtCond.stunned },
      tgtDeathWorld
        ? { label: "Цель Врасплох", value: 0, note: "Паранойя Выжившего (Мир смерти): без +30" }
        : { label: "Цель Врасплох", value: 30 },
      ...(!isMelee ? [{ label: "Цель Беспомощна", value: 30, autoCheck: tgtHelpless }] : []),
      { label: "Скрытая атака", value: 30, note: "цель не знает" }
    ];
    const specificMods = isMelee ? [
      { label: "Трудный ландшафт",       value: -10 },
      { label: "Очень трудный ландшафт", value: -20 },
      { label: "Числ. перевес 2к1",      value:  10 },
      { label: "Числ. перевес 3к1",      value:  20 },
      { label: "Положение выше",         value:  10 },
      { label: "Более длинное оружие",   value:   5 },
      { label: "Бой несколькими руками", value: -20, note: "осн./неосн. рука" },
      // Стойка цели (стр. 38): Защитная −20, Прикрывающая +20 к атакам по ней
      ...(tgtStance?.meleeAttackedMod ? [{ label: `Цель: ${tgtStance.label} стойка`, value: tgtStance.meleeAttackedMod, autoCheck: true }] : [])
    ] : [
      { label: "Подавлен огнём",          value: -20, autoCheck: !!this.actor.system.conditions?.pinned },
      { label: "Стрельба в рукопашную",   value: -20 },
      { label: "Дистанция в упор",        value:  30 },
      { label: "Короткая дистанция",      value:  10 },
      { label: "Боевая дистанция",        value:   0 },
      { label: "Дальняя дистанция",       value: -10 },
      { label: "Экстремальная дистанция", value: wp.gyroStabilized ? -10 : -30 },
      // Тяжёлое оружие (стр. 35): −30 без Закрепления (Гиро-стаб. −10), ещё −10 при Движении
      ...(sys.weaponClass === "heavy" ? [
        { label: "Не закреплено", value: wp.gyroStabilized ? -10 : -30, autoCheck: true, note: "тяжёлое" },
        ...(wp.gyroStabilized ? [] : [{ label: "Двигался в этот Ход", value: -10, note: "тяжёлое" }])
      ] : [])
    ];

    // Таланты, снимающие штрафы: Marksman — дальняя/экстремальная дистанция,
    // Steady Footwork — ландшафт для WS, Bulging Biceps — тяжёлое без Закрепления.
    for (const m of specificMods) {
      const zero = (tCtx.range.has("noLongPenalty") && /Дальняя|Экстремальная/.test(m.label))
                || (tCtx.range.has("noTerrain") && /ландшафт/.test(m.label))
                || (tCtx.range.has("noUnbraced") && m.label === "Не закреплено");
      if (zero) { m.value = 0; m.note = "Талант"; m.autoCheck = false; }
    }
    const makeMods = arr => arr.map(m => {
      const isAF      = m.autofail === true;
      const isChecked = m.autoCheck === true;
      const dispVal   = isAF ? "провал" : (m.value >= 0 ? `+${m.value}` : `${m.value}`);
      const note      = m.note ? ` [${esc(m.note)}]` : "";
      const vehAttr   = m.vehKey ? ` data-veh-key="${esc(m.vehKey)}"` : "";
      const proneAttr = m.proneTgt ? ` data-prone-tgt="1"` : "";
      return `<label class="attack-mod-check${isChecked ? " atk-mod-auto" : ""}">
        <input type="checkbox" class="atk-mod-cb"${vehAttr}${proneAttr}
               data-value="${isAF ? 0 : m.value}" data-label="${esc(m.label)}"
               ${isAF    ? 'data-autofail="true"' : ""}
               ${isChecked ? "checked" : ""}/>
        <span>${esc(m.label)} (${dispVal})${note}${isChecked ? " 😓" : ""}</span>
      </label>`;
    }).join("");

    const stanceWarn = (isMelee && stanceDef?.noAttack)
      ? `<div class="atk-recharge-warn">${rollIcon("warn","#ffb84d")}Защитная стойка: атаковать нельзя (со щитом — только полным действием, без Натиска).</div>` : "";
    const stanceBonusNote = (isMelee && stanceBonus !== 0)
      ? `<span class="atk-stance-badge">${rollIcon("sword")}Стойка: ${stanceBonus >= 0 ? "+" : ""}${stanceBonus}</span>`
      : "";
    const ammoBadge = (!isMelee && ammoAtkMod !== 0)
      ? `<span class="atk-ammo-badge">${rollIcon("spark","#8fd0ff")}Боеприпасы: ${ammoAtkMod >= 0 ? "+" : ""}${ammoAtkMod}</span>`
      : "";

    // ── Условные модификаторы модификаций оружия и боеприпаса (стр. 203) ────
    // Объединяем modFx.condMods и ammo.condMods; каждая запись поддерживает
    // { label, atk, dmg, pen, dmgDice, wp: [str | {key, rating, rating2}], rm: [key], note }.
    const modConds  = Array.isArray(modFx?.condMods) ? modFx.condMods : [];
    const ammoConds = (!isMelee && Array.isArray(ammoSys?.condMods))
      ? ammoSys.condMods.map(c => ({ ...c, source: loadedAmmo?.name || "Боеприпас" }))
      : [];
    const condModList = [...modConds, ...ammoConds];
    const fmtCondProp = (p) => {
      const key = typeof p === "string" ? p : p?.key;
      if (!key) return "";
      const def = WEAPON_PROPERTIES[key];
      const lbl = def?.label || key;
      if (typeof p === "string") return lbl;
      const r = p.rating;
      const r2 = p.rating2;
      const hasR = r !== undefined && r !== null && (def?.rating && !(def?.ratingDice && (!r || r === 0)) || (r !== 0 && r !== ""));
      if (!hasR) return lbl;
      const hasR2 = def?.rating2 && r2 !== undefined && r2 !== null && r2 !== 0 && r2 !== "";
      return `${lbl} (${r}${hasR2 ? "/" + r2 : ""})`;
    };
    const condHeading = (modConds.length && ammoConds.length)
      ? `Модификации и боеприпас: ${esc(loadedAmmo?.name || "")}`
      : (ammoConds.length ? `Боеприпас: ${esc(loadedAmmo?.name || "")}` : "Модификации оружия");
    const showCondSrc = modConds.length > 0 && (ammoConds.length > 0 || new Set(modConds.map(c => c.source).filter(Boolean)).size > 1);
    const ammoCondHtml = condModList.length ? `
        <div class="av-ammo-cond">
          <div class="av-sec-lbl">${rollIcon("spark","#8fd0ff")}${condHeading}</div>
          ${condModList.map((c, i) => {
            const parts = [];
            if (c.atk) parts.push(`${c.atk > 0 ? "+" : ""}${c.atk}`);
            if (c.dmg) parts.push(`${c.dmg > 0 ? "+" : ""}${c.dmg} урона`);
            if (c.pen) parts.push(`${c.pen > 0 ? "+" : ""}${c.pen} Проб.`);
            if (c.dmgDice) parts.push(`${c.dmgDice > 0 ? "+" : ""}${c.dmgDice}d10`);
            for (const p of (c.wp || [])) {
              const s = fmtCondProp(p);
              if (s) parts.push(s);
            }
            for (const k of (c.rm || [])) {
              if (k) parts.push(`−${WEAPON_PROPERTIES[k]?.label || k}`);
            }
            const val = parts.length ? `<span class="avc-val">${parts.map(esc).join(", ")}</span>` : "";
            const note = c.note ? `<span class="avc-note">${esc(c.note)}</span>` : "";
            const srcPrefix = (showCondSrc && c.source) ? `<small>[${esc(c.source)}]</small> ` : "";
            // Пункты без числовых/свойственных эффектов — просто памятка, без галочки.
            const isNote = !c.atk && !c.dmg && !c.pen && !c.dmgDice && !(c.wp || []).length && !(c.rm || []).length;
            return isNote
              ? `<div class="avc-row avc-row-note">${srcPrefix}${esc(c.label)} ${note}</div>`
              : `<label class="avc-row"><input type="checkbox" class="atk-ammo-cond"
                   data-idx="${i}" data-atk="${c.atk || 0}"/>
                   <span class="avc-lbl">${srcPrefix}${esc(c.label)}</span> ${val} ${note}</label>`;
          }).join("")}
        </div>` : "";
    // Блок «Таланты»: галочки к попаданию (с привязкой к режиму атаки) и
    // условные эффекты броска (урон/Pen/Надёжность/Успехи), памятки перебросов.
    const fmtTalLbl = (raw) => {
      const s = String(raw ?? "");
      const idx = s.indexOf(":");
      if (idx <= 0) return `<b>${esc(s)}</b>`;
      return `<b>${esc(s.slice(0, idx).trim())}</b><small>${esc(s.slice(idx + 1).trim())}</small>`;
    };
    const talentHtml = (tCtx.hit.length || tCtx.toggles.length || tCtx.rerolls.length) ? `
        <div class="av-ammo-cond a3-talents">
          <div class="av-sec-lbl">${rollIcon("crown","#ffd36b")}Таланты</div>
          ${tCtx.hit.map(h => `<label class="avc-row"><input type="checkbox" class="atk-tal-cb" data-value="${h.mod}"
              data-auto="${h.auto ? 1 : 0}" data-rof="${(h.rof || []).join(",")}" ${h.auto && !h.rof ? "checked" : ""}/>
              <span class="avc-lbl">${fmtTalLbl(h.label)}</span><span class="avc-val ${h.mod < 0 ? "is-neg" : ""}">${h.mod > 0 ? "+" : ""}${h.mod}</span></label>`).join("")}
          ${tCtx.toggles.map(g => `<label class="avc-row"><input type="checkbox" class="atk-tal-toggle" data-key="${esc(g.key)}"/>
              <span class="avc-lbl">${fmtTalLbl(g.label)}</span></label>`).join("")}
          ${tCtx.rerolls.map(r => `<div class="avc-row avc-row-note">Переброс — ${esc(r)}</div>`).join("")}
        </div>` : "";
    // Талантные приёмы ближнего боя (Swift / Lightning Attack): если окно открыто
    // обычной атакой без заранее выбранного приёма, показываем доступные приёмы
    // прямо на виду с проверкой Баланса оружия и ограничением базы атаки.
    const hasBalSet = modFx.balanceSet !== "" && modFx.balanceSet !== null && modFx.balanceSet !== undefined && Number.isFinite(Number(modFx.balanceSet));
    const techOptsBal = {
      balanceMod: hasBalSet
        ? (Number(modFx.balanceSet) - (parseInt(sys.balance ?? 0, 10) || 0))
        : (modFx.balanceMod || 0),
      gripKey
    };
    const swiftChk = (isMelee && !techniqueOpts.techniqueLabel) ? checkMeleeTechnique(this.actor, "swift", item, techOptsBal) : null;
    const lightChk = (isMelee && !techniqueOpts.techniqueLabel) ? checkMeleeTechnique(this.actor, "lightning", item, techOptsBal) : null;
    const ownedMeleeTechRows = [];
    if (swiftChk?.hasTalent) {
      const sub = swiftChk.balanceOk
        ? "Стандарт./Остор. · 1 поп. за нечётный Успех (до WS.b) · без Cleave/Whirlwind"
        : `Недоступно: Баланс оружия ${swiftChk.balance} (нужен ≥ −1)`;
      ownedMeleeTechRows.push(`<label class="avc-row" data-tooltip="${esc(MELEE_TECHNIQUES.swift.note)}"><input type="checkbox" id="atk-swift" ${swiftChk.balanceOk ? "" : "disabled"}/>
        <span class="avc-lbl"><b>Быстрая Атака (Swift Attack)</b><small>${esc(sub)}</small></span><span class="avc-val is-neg">−10</span></label>`);
    }
    if (lightChk?.hasTalent) {
      const sub = lightChk.balanceOk
        ? "Стандарт./Остор. · 1 поп. за каждый Успех (до WS.b) · без Cleave/Whirlwind"
        : `Недоступно: Баланс оружия ${lightChk.balance} (нужен ≥ 0)`;
      ownedMeleeTechRows.push(`<label class="avc-row" data-tooltip="${esc(MELEE_TECHNIQUES.lightning.note)}"><input type="checkbox" id="atk-lightning" ${lightChk.balanceOk ? "" : "disabled"}/>
        <span class="avc-lbl"><b>Молниеносная Атака (Lightning Attack)</b><small>${esc(sub)}</small></span><span class="avc-val is-neg">−20</span></label>`);
    }
    const techTalentHtml = ownedMeleeTechRows.length ? `
        <div class="av-ammo-cond a3-talents a3-tech-talents">
          <div class="av-sec-lbl">${rollIcon("sword","#ffbf52")}Приёмы талантов</div>
          ${ownedMeleeTechRows.join("")}
        </div>` : "";
    const showFallbackSpecial = isMelee && !techniqueOpts.techniqueLabel && !ownedMeleeTechRows.length && !!game.user?.isGM;
    const fatigueBadge = (hasFatigue && this._getFatiguePenalty(charKey) !== 0)
      ? `<span class="atk-fatigue-badge">${rollIcon("warn","#ffb84d")}−10</span>`
      : "";
    // Бейдж препарата: показываем, если активные препараты меняют выбранную характеристику
    const drugCharMod  = this.actor.system.drugCharMods?.[charKey] ?? 0;
    const drugAtkBadge = drugCharMod !== 0
      ? `<span class="atk-drug-badge" data-tooltip="Уже учтено в пороге">💊 ${drugCharMod > 0 ? "+" : ""}${drugCharMod}</span>`
      : "";

    // Свойства оружия — напоминание + чекбокс короткой дистанции + перезарядка
    const wpDialogList = wProps.map(p => {
      const r = p.def.rating ? ` (${p.rating ?? 0}${p.def.rating2 ? "/" + (p.rating2 ?? 0) : ""})` : "";
      const tip = esc(p.def.desc || "");
      return `<span class="atk-wprop-badge" data-tooltip="${tip}">${p.def.label}${r}</span>`;
    }).join("");
    const wpDialogHtml = wProps.length ? `
      <div class="atk-dlg-modifiers">
        <div class="atk-mods-title">${rollIcon("gear","#8fd0ff")}Свойства оружия</div>
        <div class="atk-wprops-list">${wpDialogList}</div>
      </div>` : "";
    // Мельта: ×2 Pen на Короткой и ближе; Рассеивание: +10 на Короткой и ближе,
    // +1d10 урона только в Упор и в рукопашной (стр. 169-170).
    const shortRangeHtml = wantShortBox ? `
      <label class="attack-mod-check">
        <input type="checkbox" id="atk-shortrange" class="atk-mod-cb" data-value="${wp.scatter ? 10 : 0}"/>
        <span>${rollIcon("target","#4dffa6")}Короткая дистанция или ближе${wp.meltaShort ? " — Мельта ×2 Проб." : ""}${wp.scatter ? " — Рассеив. +10" : ""}</span>
      </label>
      ${wp.scatter ? `<label class="attack-mod-check">
        <input type="checkbox" id="atk-pointblank"/>
        <span>${rollIcon("target","#ff9d4d")}В упор / в рукопашной — Рассеив. +1d10 урона</span>
      </label>` : ""}` : "";
    // Полосы дальности: у оружия свой список бонусов по дистанции (стр. 193-197).
    const bands = Array.isArray(sys.rangeBands) ? sys.rangeBands : [];
    const bandHtml = bands.length ? `
      <label class="attack-mod-check attack-mod-select">
        <span>${rollIcon("target", "#8fd0ff")}Дистанция</span>
        <select id="atk-band">
          <option value="-1">Обычная — без бонусов</option>
          ${bands.map((b, i) => {
            const bits = [];
            if (b.dice) bits.push(`+${b.dice}d10 урона`);
            if (b.dmg)  bits.push(`+${b.dmg} урона`);
            if (b.pen)  bits.push(`+${b.pen} Проб.`);
            return `<option value="${i}">${b.label}${bits.length ? " — " + bits.join(", ") : ""}</option>`;
          }).join("")}
        </select>
      </label>` : "";
    // Выключенное оружие (стр. 209-211): цепное/шоковое/силовое можно погасить
    // свободным действием, и полем Haywire — принудительно.
    const OFF_HINT = { chain: "−2 урона, −1 Проб., без Рвущего",
                       shock: "как примитивное, −2 урона",
                       power: sys.offProfile?.name ? `как «${sys.offProfile.name}»` : "как примитивное" };
    const canOff  = ["chain", "shock", "power"].includes(sys.weaponType);
    const offHtml = (isMelee && canOff) ? `
      <label class="attack-mod-check">
        <input type="checkbox" id="atk-weaponoff"/>
        <span>${rollIcon("bolt", "#ff9d4d")}Оружие выключено / подавлено ЭМИ — ${OFF_HINT[sys.weaponType]}</span>
      </label>` : "";
    const maximalHtml = wantMaximal ? `
      <label class="attack-mod-check">
        <input type="checkbox" id="atk-maximal"/>
        <span>${rollIcon("bolt","#ffb84d")}Максимальный режим (+1d10 урона, +2 Проб., Взрыв(2), ×2 расход, Перезарядка)</span>
      </label>` : "";
    const rechargeWarnHtml = (!isMelee && sys.needsRecharge)
      ? `<div class="atk-recharge-warn">${rollIcon("bolt","#6fe6ff")}Оружие на подзарядке — стрельба раз в 2 хода.</div>`
      : "";

    // ══ Окно атаки (DialogV2, когитатор): шапка с порогом и его расшифровкой,
    //    две колонки (режим | прицеливание), шкала дистанций, чипы ситуаций.
    //    id/классы полей прежние — расчёт и бросок не менялись.
    const splitLbl = (t) => { const i = t.indexOf(" ("); return i < 0 ? [t, ""] : [t.slice(0, i), t.slice(i + 2, -1)]; };
    const sgn = (n) => (n > 0 ? `+${n}` : `${n}`);
    const rofPills = rofModes.map((mm, i) => {
      const [title, note] = splitLbl(mm.label);
      const extra = note.replace(/^[+−±-]?\d+\s*,?\s*/, "");
      return `<label class="a3-mode"><input type="radio" name="atk-rof" value="${mm.value}" data-bonus="${mm.bonus}" data-char="${mm.char || ""}" data-short="${title}" ${i === 0 ? "checked" : ""}/>`
        + `<span class="a3-mode-t">${title}${extra ? `<small>${extra}</small>` : ""}</span><b class="a3-mode-b">${mm.bonus ? sgn(mm.bonus) : "±0"}</b></label>`;
    }).join("");
    const aimHalfVal = (wp.eldarAccurate ? 20 : 10) + extraAimMod;
    const aimFullVal = (wp.eldarAccurate ? 40 : 20) + extraAimMod;
    const aimingPills = (wp.eldarAccurate
      ? [["none", 0, "Нет"], ["half", aimHalfVal, `Полу → Полн. ${sgn(aimHalfVal)}`], ["full", aimFullVal, `Полное ×2 ${sgn(aimFullVal)}`]]
      : [["none", 0, "Нет"], ["half", aimHalfVal, `Полу ${sgn(aimHalfVal)}`], ["full", aimFullVal, `Полное ${sgn(aimFullVal)}`]]
    ).map(([v, bon, lbl]) => {
      const blocked = vehDef.blockAim && v !== "none";
      const checked = vehDef.blockAim ? (v === "none") : (currentAiming === v);
      return `<label class="a3-seg-i"${blocked ? ' data-tooltip="Поле цели блокирует Прицеливание (кроме дистанции «в упор»)"' : ""}><input type="radio" name="atk-aiming" value="${v}" data-bonus="${bon}" ${checked ? "checked" : ""} ${blocked ? "disabled" : ""}/><span>${lbl}</span></label>`;
    }).join("");

    const gripHasEffect = gripDef && (gripDef.ws || gripDef.dmgFlat || (gripDef.addProps?.length) || gripDef.sbHalf);
    const gripProfileNote = (atkProfile || gripHasEffect || gripList.length > 1) ? `
        <div class="av-gripnote a3-note">${rollIcon("sword","#6fe6ff")}${attackNote}</div>` : "";

    // Дистанции — цветная шкала зон (стрелковое с дальностью, либо метательное S.b×3).
    const pbRange = (Number(modFx.pointBlankRange) > 0) ? Number(modFx.pointBlankRange) : 3;
    let rangeBarHtml = "", atkRange = 0;
    if (!isMelee && (sys.range > 0 || isThrown)) {
      // Rng × моды оружия и заряженного патрона (стр. 35) — тот же расчёт, что на листе.
      const { mult: rngMult, add: rngAdd, eff: baseEff } = effectiveRange(this.actor, item);
      const effRng = baseEff > 0 ? baseEff : Math.max(0, (this.actor.system.characteristics.s?.bonus ?? 0) * 3);
      atkRange = effRng;
      if (effRng > 0) {
        const exPen = wp.gyroStabilized ? "−10" : "−30";
        const z = [["pb", "В упор", `≤${pbRange} м`, "+30"], ["sh", "Короткая", `≤${Math.ceil(effRng / 2)} м`, "+10"],
                   ["cb", "Боевая", `≤${effRng} м`, "±0"], ["lg", "Дальняя", `≤${effRng * 2} м`, "−10"], ["ex", "Экстрем.", `≤${effRng * 3} м`, exPen]];
        rangeBarHtml = `<div class="a3-range" data-tooltip="Rng ${sys.range || effRng} м${rngMult !== 1 ? ` ×${rngMult}` : ""}${rngAdd ? ` ${sgn(rngAdd)} м` : ""} = ${effRng} м. В ближнем бою — в упор, но ±0.">
          ${z.map(([k, n, d, m]) => `<span class="a3-rz rz-${k}" data-rz="${k}" data-tooltip="Выбрать дистанцию: ${n}"><b>${m}</b><small>${n}</small><em>${d}</em></span>`).join("")}</div>`;
      }
    }

    const charOpts = Object.entries(CHARACTERISTICS).map(([k, m]) => {
      const v = this.actor.system.characteristics[k]?.total ?? 0;
      return `<option value="${k}" ${k === charKey ? "selected" : ""}>${m.abbr} (${v})</option>`;
    }).join("");
    const coverHtml = (isMelee || isThrown) ? "" : `<label class="attack-mod-check attack-mod-select a3-cover">
          <span>${rollIcon("shield","#8fd0ff")}AP укрытия цели</span>
          <input id="atk-cover" type="number" min="0" value="0" data-tooltip="Двери/стол 4 · мебель 5 · бронестекло 6 · ящики/мешки 8 · бронедверь 12 · рокрит 16 · армопласт/окоп 32 (стр. 36). Против взрывов ×2–×4."/>
        </label>`;
    const vehSideHtml = tgtIsVehicle ? `<label class="attack-mod-check attack-mod-select">
          <span>${rollIcon("shield","#e6c473")}Сторона брони техники</span>
          <select id="atk-veh-side">
            <option value="">Авто (по положению)</option>
            <option value="front">Лобовая</option>
            <option value="side">Бортовая</option>
            <option value="rear">Кормовая</option>
            <option value="roof">Крыша</option>
            <option value="bottom">Днище</option>
          </select>
        </label>` : "";
    const stepByStepHtml = (isMelee && wp.stepByStep) ? `
      <label class="attack-mod-check">
        <input type="checkbox" id="atk-stepbystep" class="atk-mod-cb" data-value="10" data-label="Шаг за Шагом"/>
        <span>${rollIcon("sword","#6fe6ff")}Шаг за Шагом (+10 Атака/Парирование/манёвры в ближнем бою)</span>
      </label>` : "";
    const helplessHtml = tgtHelpless ? `<label class="attack-mod-check"><input type="checkbox" id="atk-helpless" checked/><span>${rollIcon("target","#ff6b6b")}Цель Беспомощна: в рукопашной/в упор — авто-попадание, урон ×2</span></label>` : "";
    const fortressHatredMods = fortressRangedHatredMods(this.actor, isMelee);
    const fortressHatredHtml = fortressHatredMods.length
      ? fortressHatredMods.map(m => `<label class="attack-mod-check"><input type="checkbox" class="atk-mod-cb atk-fortress-hatred" data-value="${m.value}" data-label="${esc(m.label)}"/><span>${rollIcon("target","#ff9d4d")}${esc(m.label)}</span></label>`).join("")
      : "";
    const togglesInner = `${vehSideHtml}${stepByStepHtml}${fortressHatredHtml}${shortRangeHtml}${bandHtml}${offHtml}${maximalHtml}${coverHtml}${helplessHtml}`;
    const slash = item.name.indexOf("/");
    const nameRu = slash > 0 && /[а-яё]/i.test(item.name.slice(slash + 1)) ? item.name.slice(slash + 1).trim() : item.name;

    // Карточка цели: кто выбран перекрестием и что про него важно для атаки.
    const _tgts = [...(game.user?.targets ?? [])];
    const _tTok = _tgts[0] || null;
    const vehNotesList = [
      ...(vehDef.blockAim || vehDef.blockCalledShot
        ? ["Поле цели: Прицеливание и Избирательные атаки запрещены (работает дальше дистанции «в упор»)."]
        : []),
      ...vehDef.notes
    ];
    const vehNotesHtml = vehNotesList.length
      ? `<div class="a3-note">${rollIcon("shield", "#8fd0ff")}${vehNotesList.map(n => esc(n)).join("<br>")}</div>`
      : "";
    const tgtCardHtml = _tTok ? `
        <div class="a3-tgt">
          <img src="${esc(_tTok.document?.texture?.src || tgtActor?.img || "")}" alt=""/>
          <div class="a3-tgt-t"><small>Цель${_tgts.length > 1 ? ` (выбрано ${_tgts.length})` : ""}</small><b>${esc(_tTok.name || tgtActor?.name || "")}</b></div>
          <div class="a3-tgt-chips">
            <span id="a3-tgt-dist" class="hidden"></span>
            ${tgtSize ? `<span class="${tgtSize > 0 ? "good" : "bad"}">Размер ${tgtSize > 0 ? "+" : ""}${tgtSize}${vehDef.sizeDelta ? ` (${postHoloRawSize >= 0 ? "+" : ""}${postHoloRawSize})` : ""} (${effTgtSize * 10 >= 0 ? "+" : ""}${effTgtSize * 10})</span>` : (vehDef.sizeDelta ? `<span class="bad">Размер ${vehDef.sizeDelta}</span>` : "")}
            ${vehDef.blockAim ? `<span class="bad">Поле (без прицела)</span>` : ""}
            ${isMelee && tgtActor?.system?.meleeStance && tgtActor.system.meleeStance !== "standard" ? `<span>Стойка: ${esc(tgtStance?.label || "")}</span>` : ""}
            ${tgtNimbleFx.value > 0 ? `<span class="bad">Проворна ${tgtNimbleFx.value} (−${tgtNimbleFx.value})</span>` : (tgtNimble > 0 && tgtNimbleFx.suppressed ? `<span>Проворна ${tgtNimble} (снята)</span>` : "")}
            ${tgtHelpless ? `<span class="good">Беспомощна</span>` : ""}
            ${tgtCond.stunned ? `<span class="good">Оглушена</span>` : ""}
            ${tgtCond.prone ? `<span>Лежит</span>` : ""}
            ${tgtDeathWorld ? `<span class="bad" data-tooltip="Паранойя Выжившего (Мир смерти): атаки Врасплох не получают бонус +30">Мир смерти (без +30 Врасплох)</span>` : ""}
          </div>
        </div>${vehNotesHtml}` : `
        <div class="a3-tgt none"><i class="fa-solid fa-crosshairs"></i><div class="a3-tgt-t"><small>Цель</small><b>не выбрана</b></div>
          <div class="a3-tgt-chips"><span>«Выбрать цель» — перекрестие на карте</span></div></div>`;

    const cmdAtk = getCommandModifiers(this.actor, { kind: "attack", isMelee });
    const cmdMaxBid = cmdAtk.bringItDownAvailable ? Math.floor(cmdAtk.bringItDownSourceBonus / 20) : 0;
    const cmdDialogHtml = (cmdAtk.bonus > 0 || cmdAtk.presence.extreme || cmdAtk.extraAimHalf || cmdAtk.syncOnslaught || cmdAtk.grantedTalent) ? `
      <div class="av-mod-block a3-cmd-block">
        <div class="av-mod-head">Командование</div>
        <div class="av-mod-grid">
          ${cmdAtk.bonus > 0 ? `<label class="attack-mod-check"><input type="checkbox" class="atk-mod-cb" data-value="${cmdAtk.bonus}" data-label="Командование" checked/><span>${esc(cmdAtk.bonusSource)}</span></label>` : ""}
          ${cmdMaxBid > 0 ? `<label class="attack-mod-check"><input type="checkbox" id="atk-bring-it-down" class="atk-mod-cb" data-value="-20" data-label="Валите Это!"/><span>Валите Это! (−20 попадание → +1d10 урона по Размер 2+)</span></label>` : ""}
          ${cmdAtk.presence.extreme ? `<div class="a3-note">Командное Присутствие #1: разрешён Экстремальный Урон.</div>` : ""}
          ${cmdAtk.extraAimHalf && !isMelee ? `<div class="a3-note">Залповый Огонь: доступно доп. полудействие на Прицеливание (+Подавление цели при 3+ стрелках).</div>` : ""}
          ${cmdAtk.syncOnslaught && isMelee ? `<div class="a3-note">Синхронный Натиск: после удара — Давление свободным действием (+10 за соратника в контакте).</div>` : ""}
          ${cmdAtk.grantedTalent ? `<div class="a3-note">Особая Тактика: временный талант <b>${esc(cmdAtk.grantedTalent)}</b>.</div>` : ""}
        </div>
      </div>` : "";

    const content = `
      <div class="wh-attack-form wh-atk3 ${isMelee ? "is-melee" : "is-ranged"}">
        ${techniqueOpts.techniqueLabel ? `
        <div class="atk-technique-note a3-note">
          ${rollIcon("sword")}Приём: <b>${techniqueOpts.techniqueLabel}</b>
          ${techniqueOpts.stanceLabel ? ` · Стойка: <b>${techniqueOpts.stanceLabel}</b>` : ""}
          ${techniqueOpts.techniqueNote ? `<div class="atk-technique-desc">${techniqueOpts.techniqueNote}</div>` : ""}
          ${techniqueOpts.chatNote ? `<div class="atk-technique-chatnote">${techniqueOpts.chatNote}</div>` : ""}
        </div>` : ""}

        <div class="a3-head">
          <img class="a3-img" src="${esc(item.img)}" alt=""/>
          <div class="a3-title">
            <div class="a3-name">${esc(nameRu)}</div>
            <div class="a3-sub">${forceMelee ? "в упор / приклад" : esc(WEAPON_CLASSES[sys.weaponClass] || "")}${sys.damage ? ` · <b>${esc(sys.damage)}</b>` : ""}${sys.penetration ? ` · Пб ${sys.penetration}` : ""}${!isMelee && sys.range ? ` · ${sys.range} м` : ""}</div>
            <div class="a3-badges">${stanceBonusNote}${ammoBadge}${fatigueBadge}${drugAtkBadge}</div>
          </div>
          <div class="a3-dial" data-tooltip="Итоговый порог теста">
            <small>ПОРОГ</small>
            <b id="atk-total-display">${charVal}</b>
            <input id="atk-threshold" type="hidden" value="${charVal}"/>
          </div>
        </div>
        <div class="a3-breakdown" id="atk-breakdown"></div>
        ${tgtCardHtml}

        ${stanceWarn}${rechargeWarnHtml}${ammoDialogHtml}${wpDialogHtml}${gripProfileNote}

        <div class="a3-grid">
          <section class="a3-col">
            <div class="a3-lbl">Режим атаки</div>
            <div class="a3-modes">${rofPills}</div>
          </section>
          <section class="a3-col">
            <div class="a3-lbl">Прицеливание</div>
            <div class="a3-seg">${aimingPills}</div>
            <div class="a3-lbl">Прицельно в…</div>
            <select id="atk-aim" class="av-input">${aimHtml}</select>
            <div class="a3-pair">
              <label><span class="a3-lbl">Характеристика</span><select id="atk-char" class="av-input">${charOpts}</select></label>
              <label><span class="a3-lbl">Доп. мод</span><input id="atk-modifier" class="av-input av-num" type="number" value="0"/></label>
            </div>
          </section>
        </div>

        ${rangeBarHtml}
        ${togglesInner.trim() ? `<div class="a3-toggles">${togglesInner}</div>` : ""}
        ${ammoCondHtml}
        ${cmdDialogHtml}
        ${techTalentHtml}
        ${talentHtml}

        <details class="av-adv a3-adv">
          <summary>Ситуативные модификаторы<span class="av-adv-hint">— разверни, если нужны</span></summary>
          <div class="av-mod-block">
            <div class="av-mod-head">Общие</div>
            <div class="av-mod-grid">${makeMods(commonMods)}</div>
          </div>
          <div class="av-mod-block">
            <div class="av-mod-head">${isMelee ? "Рукопашные" : "Стрелковые"}</div>
            <div class="av-mod-grid">${makeMods(specificMods)}</div>
          </div>
          ${showFallbackSpecial ? `<div class="av-mod-block">
            <div class="av-mod-head">Особые приёмы (ГМ)</div>
            <div class="av-mod-grid">
              <label class="attack-mod-check"><input type="checkbox" id="atk-swift"/><span>Быстрая Атака (−10; попадание за нечётный Успех, макс. WS.b)</span></label>
              <label class="attack-mod-check"><input type="checkbox" id="atk-lightning"/><span>Молниеносная Атака (−20; попадание за Успех, макс. WS.b)</span></label>
            </div>
          </div>` : ""}
        </details>
      </div>`;

    let autoFail = false;
    const doRoll = async (rootEl) => {
      const root = rootEl?.[0] ?? rootEl;
      const q = sel => root?.querySelector?.(sel) ?? null;
      const qAll = sel => root?.querySelectorAll?.(sel) ?? [];
      if (autoFail) {
        await ChatMessage.create(applyChatMode({
          speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: `<div class="wh-roll-result">
            <div class="roll-header">${rollIcon("sword")}${esc(item.name)}</div>
            <div class="roll-outcome">
              <span class="roll-failure">Автоматический провал (Ослеплён)</span>
            </div></div>`
        }, chatMode()));
        return null;
      }

      const selectedChar = q("#atk-char")?.value;
      const threshold    = parseInt(q("#atk-threshold")?.value) || 0;
      const modifier     = parseInt(q("#atk-modifier")?.value)  || 0;
      const rofChecked   = q("input[name='atk-rof']:checked");
      const rofMode      = rofChecked?.value || rofModes[0]?.value;
      const rofBonus     = parseInt(rofChecked?.dataset.bonus) || 0;
      const aimSel       = q("#atk-aim");
      const aimVal       = aimSel?.value;
      const aimPenalty   = parseInt(aimSel?.options?.[aimSel.selectedIndex]?.dataset?.penalty) || 0;
      const aimTarget    = aimTargets.find(t => t.value === aimVal);
      const newAiming    = q("input[name='atk-aiming']:checked")?.value || "none";
      const pointBlank   = Boolean(q("#atk-pointblank")?.checked)
                        || Boolean(q('.atk-mod-cb[data-label="Дистанция в упор"]')?.checked);

      let modSum = 0;
      const thrownMeleeNow = isThrown && (rofMode === "melee" || rofMode === "charge");
      qAll(".atk-mod-cb:not([data-autofail]):checked").forEach(cb => {
        modSum += parseInt(cb.dataset.value) || 0;
      });
      if (thrownMeleeNow) {
        qAll(".atk-mod-cb[data-autofail='true']:checked").forEach(() => { modSum -= 30; });
      }
      // Отмеченные условные эффекты модификаций оружия и боеприпаса (стр. 203):
      // бонус к тесту плюс урон, пробитие, кубы урона, свойства (с рейтингами) и снятия свойств.
      const ammoCondSel = [];
      qAll(".atk-ammo-cond:checked").forEach(cb => {
        modSum += parseInt(cb.dataset.atk) || 0;
        const c = condModList[parseInt(cb.dataset.idx)];
        if (c) ammoCondSel.push(c);
      });
      qAll(".atk-tal-cb:checked:not(:disabled)").forEach(cb => { modSum += parseInt(cb.dataset.value) || 0; });
      const talentToggles   = [...qAll(".atk-tal-toggle:checked")].map(cb => cb.dataset.key);
      const ammoCondDmg     = ammoCondSel.reduce((n, c) => n + (Number(c.dmg) || 0), 0);
      const ammoCondPen     = ammoCondSel.reduce((n, c) => n + (Number(c.pen) || 0), 0);
      const ammoCondDmgDice = ammoCondSel.reduce((n, c) => n + (Number(c.dmgDice) || 0), 0);
      const ammoCondProps   = ammoCondSel.flatMap(c => c.wp || []);
      const ammoCondRemove  = ammoCondSel.flatMap(c => c.rm || []);

      const techPreSwift = !!techniqueOpts.isSwift;
      const techPreLight = !!techniqueOpts.isLightning;
      const isSwift      = techPreSwift || Boolean(q("#atk-swift")?.checked);
      const isLightning  = techPreLight || Boolean(q("#atk-lightning")?.checked);
      // Быстрая/Молниеносная — приёмы (стр. 72-73): −10 / −20; только один.
      // Если приём уже передан через techniqueOpts, его штраф уже учтён в techBonus.
      const isAllOut    = rofMode === "allout" || techniqueOpts.baseKey === "fullatk";
      const extraBonus  = (!techPreSwift && !techPreLight)
        ? (isLightning ? -20 : (isSwift ? -10 : 0))
        : 0;
      const effectiveTechOpts = (!techniqueOpts.techniqueLabel && (isSwift || isLightning))
        ? (() => {
            const td = MELEE_TECHNIQUES[isLightning ? "lightning" : "swift"];
            return {
              ...techniqueOpts,
              techKey: isLightning ? "lightning" : "swift",
              techniqueLabel: td.label,
              techniqueNote: td.note,
              stanceLabel: stanceDef?.label,
              chatNote: td.chatNote,
              isSwift, isLightning,
              noCleaveWhirlwind: true
            };
          })()
        : techniqueOpts;
      // Мод хвата (gripWs) уже вошёл в charBase/threshold; мод препаратов — в char.total.
      const finalThreshold = threshold + modifier + modSum + rofBonus + aimPenalty + extraBonus;

      await this.actor.update({ "system.aiming": "none" });

      const shortRange = Boolean(q("#atk-shortrange")?.checked);
      const bandIdx    = Number(q("#atk-band")?.value ?? -1);
      const weaponOff  = Boolean(q("#atk-weaponoff")?.checked);
      const maximal    = Boolean(q("#atk-maximal")?.checked);

      const vehicleSide = aimTarget?.forceRear ? "rear" : (tgtIsVehicle ? (q("#atk-veh-side")?.value || "") : "");
      // Профиль атаки + хват выбраны в HUD (см. начало метода): применяем молча.
      await _executeAttackRoll(
        this.actor, item, selectedChar, finalThreshold, rofMode, aimTarget,
        {
          isSwift, isLightning, isAllOut,
          techniqueOpts: effectiveTechOpts,
          shortRange, maximal, bandIdx, pointBlank, vehicleSide,
          cover: parseInt(q("#atk-cover")?.value) || 0,
          helpless: Boolean(q("#atk-helpless")?.checked),
          aimed: newAiming !== "none" && !(wp.noAim || (vehDef.blockAim && !pointBlank)),
          profile: atkProfile, attackNote,
          weaponOff, gripKey,
          gripProps: gripDef ? gripDef.addProps : [],
          gripDmgFlat: gripDef ? gripDef.dmgFlat : 0,
          gripSbHalf: gripDef ? gripDef.sbHalf : false,
          gripSecDieDrop: !!(gripDef?.secDieDrop),
          // Условные эффекты модификаций и боеприпаса, отмеченные игроком (стр. 203).
          ammoCondProps, ammoCondRemove, ammoCondDmg, ammoCondPen, ammoCondDmgDice, talentToggles,
          ammoCondLabels: ammoCondSel.map(c => c.label),
          aimingLabel: (newAiming !== "none" && !(wp.noAim || (vehDef.blockAim && !pointBlank)))
            ? (wp.eldarAccurate
                ? (newAiming === "half"
                    ? `Полу-прицеливание → Полное (${sgn(20 + extraAimMod)}, Эльдарское Меткое)`
                    : `Полное прицеливание ×2 (${sgn(40 + extraAimMod)}, Эльдарское Меткое)`)
                : (newAiming === "half"
                    ? `Полу-прицеливание (${sgn(10 + extraAimMod)})`
                    : `Полное прицеливание (${sgn(20 + extraAimMod)})`))
            : "",
          commandPresence: !!cmdAtk.presence.extreme,
          bringItDownDice: q("#atk-bring-it-down")?.checked ? 1 : 0,
          targetDeathWorld: tgtDeathWorld
        }
      );
      return true;
    };

    const wire = (dialog) => {
      const root = dialog.element;
      if (!root || root.dataset.a3Wired) return;
      root.dataset.a3Wired = "1";
      decorateCogFrame(root);
      const q = sel => root.querySelector(sel);
      const qAll = sel => root.querySelectorAll(sel);
      const updateTotal = () => {
        const rofSelVal = q("input[name='atk-rof']:checked")?.value;
        const thrownMeleeNow = isThrown && (rofSelVal === "melee" || rofSelVal === "charge");
        autoFail = false;
        if (!thrownMeleeNow && q(".atk-mod-cb[data-autofail='true']:checked")) {
          autoFail = true;
        }
        if (autoFail) {
          const disp = q("#atk-total-display");
          if (disp) { disp.textContent = "ПРОВАЛ"; disp.classList.add("is-fail"); }
          const bd = q("#atk-breakdown");
          if (bd) bd.innerHTML = `<span class="a3-bd bad">Ослеплён — авто-провал</span>`;
          return;
        }
        const ck      = q("#atk-char")?.value;
        const cTot    = this.actor.system.characteristics[ck]?.total ?? 0;
        const base    = cTot + (sys.attackBonus || 0) + wpAttackMod + techBonus + stanceBonus + ammoAtkMod + gripWs;
        const mod     = parseInt(q("#atk-modifier")?.value)  || 0;
        const swiftCb = Boolean(q("#atk-swift")?.checked);
        const lightCb = Boolean(q("#atk-lightning")?.checked);
        // Быстрая / Молниеносная Атака разрешают только Стандартную и Осторожную базу.
        if (isMelee && !techniqueOpts.techniqueLabel) {
          const restrictBase = swiftCb || lightCb;
          qAll("input[name='atk-rof']").forEach(el => {
            const bad = restrictBase && (el.value === "charge" || el.value === "allout");
            el.disabled = bad;
            if (bad && el.checked) {
              el.checked = false;
              const meleeRof = q("input[name='atk-rof'][value='melee']");
              if (meleeRof) meleeRof.checked = true;
            }
          });
        }
        const rofEl  = q("input[name='atk-rof']:checked");
        const rofBon = parseInt(rofEl?.dataset.bonus) || 0;
        const aimSel = q("#atk-aim");
        const aimPen = parseInt(aimSel?.options?.[aimSel.selectedIndex]?.dataset?.penalty) || 0;
        const pbOn   = Boolean(q("#atk-pointblank")?.checked)
                    || Boolean(q('.atk-mod-cb[data-label="Дистанция в упор"]')?.checked);
        if (vehDef.blockAim) {
          qAll("input[name='atk-aiming']").forEach(el => {
            const dis = !pbOn && el.value !== "none";
            el.disabled = dis;
            if (dis && el.checked) {
              el.checked = false;
              const noneAim = q("input[name='atk-aiming'][value='none']");
              if (noneAim) noneAim.checked = true;
            }
          });
        }
        // Меткое (стр. 166) и Эльдарское Меткое (Книга Аэльдари #1736):
        // Eldar Accurate превращает Полу (+10) → Полное (+20), Полное (+20) → ×2 (+40).
        const aimingVal = q("input[name='atk-aiming']:checked")?.value || "none";
        const aimBon = computeAimBonus(aimingVal, wp, rofEl?.value, { blocked: vehDef.blockAim && !pbOn, extraAimMod });
        const extra  = (!techniqueOpts.isSwift && !techniqueOpts.isLightning)
                     ? (lightCb ? -20 : (swiftCb ? -10 : 0))
                     : 0;
        let modsSit = 0;
        qAll(".atk-mod-cb:not([data-autofail]):checked").forEach(cb => {
          modsSit += parseInt(cb.dataset.value) || 0;
        });
        if (thrownMeleeNow) {
          qAll(".atk-mod-cb[data-autofail='true']:checked").forEach(() => { modsSit -= 30; });
        }
        // Условные модификаторы боеприпаса (стр. 203) — считаем отдельно,
        // чтобы сводка ситуативных не приписывала себе патронные бонусы.
        let modsAmmo = 0;
        qAll(".atk-ammo-cond:checked").forEach(cb => {
          modsAmmo += parseInt(cb.dataset.atk) || 0;
        });
        // Таланты с привязкой к режиму (Berserk Charge — только Натиск).
        const rofNow = rofEl?.value;
        qAll(".atk-tal-cb").forEach(cb => {
          const rf = (cb.dataset.rof || "").split(",").filter(Boolean);
          if (!rf.length) return;
          const ok = rf.includes(rofNow);
          cb.disabled = !ok;
          if (cb.dataset.auto === "1") cb.checked = ok;
        });
        let modsTal = 0;
        qAll(".atk-tal-cb:checked:not(:disabled)").forEach(cb => { modsTal += parseInt(cb.dataset.value) || 0; });
        const mods  = modsSit + modsAmmo + modsTal;
        const total = base + aimBon + mod + mods + rofBon + aimPen + extra;
        const thrEl = q("#atk-threshold");
        if (thrEl) thrEl.value = String(base + aimBon);
        const disp = q("#atk-total-display");
        if (disp) { disp.textContent = String(total); disp.classList.remove("is-fail"); }

        // Расшифровка порога — из чего он сложился.
        const picked = [...qAll(".atk-mod-cb:checked")];
        const names  = picked.map(cb =>
          (cb.closest("label")?.textContent || "").trim().replace(/\s+/g, " "));
        const parts = [[CHARACTERISTICS[ck]?.abbr ?? ck, cTot, true],
          ["Оружие", (sys.attackBonus || 0) + wpAttackMod], ["Хват", gripWs], ["Стойка", stanceBonus],
          ["Приём", techBonus], ["Боеприпас", ammoAtkMod], [rofEl?.dataset.short || "Режим", rofBon],
          ["Прицел", aimBon], ["Цель прицела", aimPen], ["Ситуации", modsSit, false, picked.length > 0, names.join(", ")], ["Боеприпас (усл.)", modsAmmo], ["Таланты", modsTal],
          ["Особая атака", extra], ["Доп.", mod]];
        const bd = q("#atk-breakdown");
        if (bd) {
          bd.innerHTML = parts
            .filter(([, v, keep, keepZero]) => keep || v || keepZero)
            .map(([n, v, first, , tip]) => `<span class="a3-bd ${first ? "base" : (v > 0 ? "pos" : v < 0 ? "neg" : "")}"${tip ? ` data-tooltip="${esc(tip)}"` : ""}>${n} <b>${first ? v : sgn(v)}</b></span>`)
            .join("") + `<span class="a3-bd eq">= <b>${total}</b></span>`;
        }

        // Блок ситуативных свёрнут по умолчанию — его сводка видна в заголовке.
        const hint = q(".av-adv-hint");
        if (hint) {
          if (picked.length) {
            hint.classList.add("is-active");
            hint.textContent = `— активно ${picked.length} (${sgn(modsSit)}): ${names.join(", ")}`;
          } else {
            hint.classList.remove("is-active");
            hint.textContent = "— разверни, если нужны";
          }
        }
        qAll(".attack-mod-check, .avc-row").forEach(l => l.classList.toggle("is-on", !!l.querySelector("input:checked")));
      };
      qAll("#atk-char, #atk-aim").forEach(el => el.addEventListener("change", updateTotal));
      q("#atk-modifier")?.addEventListener("input", updateTotal);
      // Метательное: режим «рукопашная» переключает характеристику на WS и сбрасывает стрелковые дистанции.
      if (isThrown) qAll("input[name='atk-rof']").forEach(el => el.addEventListener("change", ev => {
        const modeVal = ev.currentTarget.value;
        const asMelee = modeVal === "melee" || modeVal === "charge";
        const charSel = q("#atk-char");
        if (charSel) charSel.value = ev.currentTarget.dataset.char || "bs";
        if (asMelee) {
          for (const lbl of ["Дистанция в упор", "Короткая дистанция", "Боевая дистанция", "Дальняя дистанция", "Экстремальная дистанция", "Стрельба в рукопашную"]) {
            const cb = q(`.atk-mod-cb[data-label="${lbl}"]`);
            if (cb) cb.checked = false;
          }
          qAll("#atk-shortrange, #atk-pointblank, .atk-fortress-hatred").forEach(cb => { cb.checked = false; });
          qAll(".a3-rz[data-rz]").forEach(z => z.classList.remove("is-on"));
        }
        const rangeBar = q(".a3-range");
        if (rangeBar) rangeBar.style.display = asMelee ? "none" : "";
      }));
      // Быстрая и Молниеносная взаимоисключающие.
      q("#atk-swift")?.addEventListener("change", ev => {
        if (ev.currentTarget.checked) { const lt = q("#atk-lightning"); if (lt) lt.checked = false; }
      });
      q("#atk-lightning")?.addEventListener("change", ev => {
        if (ev.currentTarget.checked) { const sw = q("#atk-swift"); if (sw) sw.checked = false; }
      });
      qAll(".atk-mod-cb, .atk-ammo-cond, .atk-tal-cb, .atk-tal-toggle, input[name='atk-rof'], input[name='atk-aiming'], #atk-swift, #atk-lightning, #atk-shortrange, #atk-pointblank, #atk-weaponoff, #atk-maximal, #atk-helpless")
        .forEach(el => el.addEventListener("change", updateTotal));
      // Шкала дистанции: клик выбирает зону = соответствующий модификатор (повторный — снимает).
      const RZ = { pb: "Дистанция в упор", sh: "Короткая дистанция", cb: "Боевая дистанция", lg: "Дальняя дистанция", ex: "Экстремальная дистанция" };
      const rzCb = k => q(`.atk-mod-cb[data-label="${RZ[k]}"]`);
      let lastVehPb = false;
      const syncRz = () => {
        qAll(".a3-rz[data-rz]").forEach(z => z.classList.toggle("is-on", !!rzCb(z.dataset.rz)?.checked));
        const isPb = !!rzCb("pb")?.checked || !!q("#atk-pointblank")?.checked;
        // Стрельба по лежачей цели в упор идёт без штрафа −20 (корбук, стр. 32).
        const proneCb = q(".atk-mod-cb[data-prone-tgt='1']");
        if (proneCb) {
          proneCb.dataset.value = isPb ? "0" : "-20";
          const lblSpan = proneCb.closest("label")?.querySelector("span");
          if (lblSpan) lblSpan.textContent = isPb ? "Цель лежит (±0 в упор)" : "Цель лежит (-20)";
        }
        if (vehDef.blockAim || vehDef.sizeDelta) {
          if (isPb !== lastVehPb) {
            lastVehPb = isPb;
            for (const vk of ["veh_holo", "veh_holo_size"]) {
              const cb = q(`.atk-mod-cb[data-veh-key="${vk}"]`);
              if (cb) cb.checked = !isPb;
            }
          }
        }
      };
      qAll(".a3-rz[data-rz]").forEach(z => z.addEventListener("click", () => {
        const on = !rzCb(z.dataset.rz)?.checked;
        for (const k of Object.keys(RZ)) { const cb = rzCb(k); if (cb) cb.checked = on && k === z.dataset.rz; }
        const sr = q("#atk-shortrange");
        if (sr) sr.checked = on && (z.dataset.rz === "pb" || z.dataset.rz === "sh");
        const pb = q("#atk-pointblank");
        if (pb) pb.checked = on && z.dataset.rz === "pb";
        syncRz(); updateTotal();
      }));
      qAll(".atk-mod-cb").forEach(el => el.addEventListener("change", syncRz));
      // Автоподбор зоны по расстоянию между токенами стрелка и единственной цели.
      const autoZone = (() => {
        if (!atkRange || !canvas?.ready) return null;
        const tgt = game.user.targets.size === 1 ? [...game.user.targets][0] : null;
        const me = this.actor.getActiveTokens?.()[0];
        if (!tgt || !me) return null;
        let d;
        try { d = canvas.grid.measurePath([me.center, tgt.center]).distance; } catch (e) { return null; }
        const k = d <= pbRange ? "pb" : d <= atkRange / 2 ? "sh" : d <= atkRange ? "cb" : d <= atkRange * 2 ? "lg" : d <= atkRange * 3 ? "ex" : "out";
        return { k, d: Math.round(d * 10) / 10 };
      })();
      if (autoZone) {
        const ZN = { pb: "в упор", sh: "короткая", cb: "боевая", lg: "дальняя", ex: "экстремальная", out: "вне дальности" };
        const dEl = root.querySelector("#a3-tgt-dist");
        if (dEl) { dEl.textContent = `${autoZone.d} м · ${ZN[autoZone.k]}`; dEl.classList.remove("hidden"); dEl.classList.toggle("bad", autoZone.k === "out" || autoZone.k === "ex"); }
        const bar = root.querySelector(".a3-range");
        if (autoZone.k === "out") {
          bar?.insertAdjacentHTML("afterend", `<div class="a3-note a3-out">${rollIcon("warn","#ffb84d")}Цель в ${autoZone.d} м — дальше Rng×3 (${atkRange * 3} м): выстрел невозможен (стр. 35).</div>`);
        } else if (!Object.keys(RZ).some(k => rzCb(k)?.checked)) {
          root.querySelector(`.a3-rz[data-rz="${autoZone.k}"]`)?.click();
          bar?.setAttribute("data-tooltip", `${bar.dataset.tooltip || ""} До цели ${autoZone.d} м — зона выбрана автоматически.`);
        }
      }
      syncRz();
      const fitViewport = () => {
        if (!dialog?.element) return;
        const maxH = Math.max(320, (window.innerHeight || 900) - 24);
        dialog.setPosition?.({ height: "auto" });
        const rect = dialog.element.getBoundingClientRect?.();
        if (!rect) return;
        const clampedH = Math.min(rect.height, maxH);
        const curTop = Number(dialog.position?.top ?? rect.top) || 12;
        const safeTop = Math.max(12, Math.min(curTop, Math.max(12, (window.innerHeight || 900) - clampedH - 12)));
        if (Math.abs(safeTop - curTop) > 1 || rect.height > maxH + 1) {
          dialog.setPosition?.({ top: safeTop, height: rect.height > maxH ? maxH : "auto" });
        }
      };
      // Сворачивание «Ситуативные модификаторы» — подгоняем высоту окна в пределах экрана.
      root.querySelector(".av-adv")?.addEventListener("toggle", () => requestAnimationFrame(fitViewport));
      updateTotal();
      requestAnimationFrame(() => {
        fitViewport();
        const scroller = dialog.element?.querySelector(".dialog-content");
        if (scroller) scroller.scrollTop = 0;
      });
    };

    const holder = document.createElement("div");
    holder.innerHTML = content;
    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: `Атака: ${item.name}`, icon: isMelee ? "fa-solid fa-hand-fist" : "fa-solid fa-crosshairs", resizable: true },
      classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-atk-dialog", "wh-atk3-dialog"],
      position: { width: 600, height: "auto" },
      content: holder,
      buttons: [
        { action: "roll", label: "Бросок!", icon: "fa-solid fa-dice-d20", default: true, class: "a3-roll",
          callback: (_ev, _btn, dialog) => doRoll(dialog.element) },
        ...(canvas?.ready ? [{ action: "retarget", label: _tTok ? "Сменить цель" : "Выбрать цель", icon: "fa-solid fa-crosshairs", class: "a3-retarget",
          callback: () => "retarget" }] : []),
        { action: "cancel", label: "Отмена", icon: "fa-solid fa-xmark", type: "button", class: "a3-cancel" }
      ],
      rejectClose: false,
      render: (_ev, dialog) => wire(dialog)
    });
    if (result === "retarget") {
      beginTargeting(this.actor, item, () => this._showAttackDialog(item, techniqueOpts), techniqueOpts.techniqueLabel || "");
      return null;
    }
    return result === true ? true : null;
  }

  async _showAttackDialogWithTechnique(item, techDef, stanceDef, techKey = "") {
    await this._showAttackDialog(item, {
      techKey,
      techniqueLabel: techDef.label,
      techniqueNote:  techDef.note,
      stanceLabel:    stanceDef?.label,
      chatNote:       techDef.chatNote,
      targetDodgeMod: techDef.targetDodgeMod ?? 0,
      targetParryMod: techDef.targetParryMod ?? 0,
      extraBonus:     techDef.wsBonus,
      isBase:         !!techDef.isBase,
      baseKey:        techDef.isBase ? ({ "Натиск": "charge", "Полная Атака": "fullatk" }[techDef.label] || "careful") : "",
      allowedBases:   Array.isArray(techDef.allowedBases) ? techDef.allowedBases : null,
      isSwift:        !!techDef.isSwift,
      isLightning:    !!techDef.isLightning,
      noCleaveWhirlwind: !!techDef.noCleaveWhirlwind,
      sbHalf:         !!techDef.sbHalf,
      ignoreDome:     !!techDef.ignoreDome,
      noCalledShot:   !!techDef.noCalledShot,
      forceHead:      !!techDef.forceHead,
      ignorePrimitive: !!techDef.ignorePrimitive,
      stunOnly:       !!techDef.stunOnly
    });
  }

  async _showAttackDialogNoWeapon(techDef) {
    const ws      = this.actor.system.characteristics.ws?.total ?? 0;
    const stance  = this.actor.system.meleeStance || "standard";
    const stBon   = MELEE_STANCES[stance]?.wsBonus ?? 0;
    const fatigue = this._getFatiguePenalty("ws");
    const ac      = this.actor.system.conditions || {};
    const atkCond = (ac.blinded ? -30 : 0) + (ac.prone ? -20 : 0);
    // Учитываем модификаторы текущей цели (Размер, Nimble, Клон-поле, Стойка, Оглушён, Лежит, Беспомощен).
    const tgtActor = [...(game.user?.targets ?? [])][0]?.actor ?? null;
    const tgtMods  = computeTargetAttackModifiers(tgtActor, { isMelee: true });
    // База «Стандартная Атака» даёт +10 (стр. 37), если приём сам не является
    // базой (Натиск/Полная/Осторожная уже несут свой бонус в wsBonus).
    const baseBon = techDef.isBase ? 0 : 10;
    // WS уже включает мод препаратов (см. prepareDerivedData)
    const final   = ws + baseBon + techDef.wsBonus + stBon + fatigue + atkCond + tgtMods.totalMod;

    const roll     = await new Roll("1d100").evaluate();
    const rv       = roll.total;
    const test     = evalTest(rv, final, testOpts(this.actor, "ws"));
    if (tgtMods.helpless && !test.success) {
      test.success = true;
      test.deg = 1;
      test.critFail = false;
      test.autoFail = false;
    }
    const hit      = test.success;
    const deg      = test.deg;
    const wsB      = Math.max(1, this.actor.system.characteristics.ws?.bonus ?? 1);
    const hitsCount = !hit ? 0
      : techDef.isLightning ? Math.min(deg, wsB)
      : techDef.isSwift     ? Math.min(Math.ceil(deg / 2), wsB)
      : 1;
    const hitsNote = hitsCount > 1 ? ` (${hitsCount} попадани${hitsCount < 5 ? "я" : "й"})` : "";
    const rollMode = chatMode();
    const outcome  = (hit
      ? `<span class="roll-success">Попадание — ${deg} ${_degWord(deg)}${hitsNote}</span>`
      : `<span class="roll-failure">Промах — ${deg} ${_degWord(deg)}</span>`) + testNotes(test);

    // Место попадания по перевёрнутым цифрам (rv === 100 → 100 Л. Нога; стр. 34)
    const locRoll = rv === 100 ? 100 : Math.min(Math.max(parseInt(String(rv).padStart(2, "0").split("").reverse().join(""), 10) || 1, 1), 100);
    const HIT_LOC_RANGES = [
      [1, 10, "Голова"], [11, 20, "П. Рука"], [21, 30, "Л. Рука"],
      [31, 70, "Торс"], [71, 85, "П. Нога"], [86, 100, "Л. Нога"]
    ];
    const hitLocLabel = techDef.forceHead
      ? "Голова"
      : (HIT_LOC_RANGES.find(([a, b]) => locRoll >= a && locRoll <= b)?.[2] || "Торс");

    // Вооружённый получает +20 на Парирование безоружных атак (стр. 40);
    // Крит. Успех атаки даёт −30 к Избеганиям (стр. 34).
    const evCrit = test.critSuccess ? -30 : 0;
    const evCost = techDef.cheapShot ? 2 : 1;
    const atkSize = Number(this.actor.system?.sizeTotal ?? this.actor.system?.size) || 0;
    const unarmedParry = techDef.headerSuffix ? 0 : 20;
    const defButtons = hit ? `
      <div class="roll-defense-section">
        <div class="roll-defense-title">${rollIcon("shield","#4dffa6")}Защита цели (выберите токен защищающегося):</div>
        <div class="roll-defense-btns">
          <button class="wh-dodge-btn" type="button" data-extra-mod="${evCrit}" data-hits="${Math.max(1, hitsCount)}" data-cost="${evCost}">Уклонение</button>
          <button class="wh-parry-btn" type="button" data-extra-mod="${evCrit}" data-hits="${Math.max(1, hitsCount)}" data-cost="${evCost}"
            data-attacker-size="${atkSize}" data-unarmed-attack="${unarmedParry ? 1 : 0}">Парирование</button>
        </div>
      </div>` : "";

    // Урон безоружного удара (стр. 40): база I(Cr) +S.b; у Астартес — профиль
    // в квадратных скобках (например, кулак 1d5−3 → 1d10). Применяется через кнопку.
    const allRolls = [roll];
    let unarmedDmgSection = "";
    if (hit && techDef.damage) {
      // Профиль в квадратных скобках — Талант Unarmed Warrior (стр. 40), а не раса.
      const isAstartes = this.actor.items.some(i => i.type === "talent" && /Unarmed Warrior|Безоружный Воин/i.test(i.name));
      const dmgSrc = (isAstartes && techDef.damageAstartes) ? techDef.damageAstartes : techDef.damage;
      const dmgFormula = _resolveCharFormula(dmgSrc, this.actor.system.characteristics, this.actor.system.corruptionBonus ?? 0);
      try {
        const dmgRoll = await new Roll(dmgFormula).evaluate();
        allRolls.push(dmgRoll);
        let hasExtreme = false;
        for (const term of (dmgRoll.terms || [])) {
          if (term.faces && term.results) {
            for (const r of term.results) if (r.active && r.result >= term.faces) hasExtreme = true;
          }
        }
        if (this.actor.system?.minorNpc) hasExtreme = false;
        const dtLabel = DAMAGE_TYPES[techDef.damageType] || techDef.damageType || "Ударный";
        unarmedDmgSection = `
          <div class="roll-damage-section">
            <div class="roll-damage-label">Урон (${dtLabel}, Проб. ${techDef.pen || 0})${isAstartes ? " · Unarmed Warrior" : ""}: <b>${dmgRoll.total}</b>${techDef.props ? ` · ${techDef.props}` : ""}${hasExtreme ? " · <b>Экстремальный!</b>" : ""}</div>
            <button class="wh-apply-dmg-btn" type="button"
              data-damage="${dmgRoll.total}" data-penetration="${techDef.pen || 0}"
              data-damage-type="${techDef.damageType || "impact"}" data-subtype="Cr"
              data-hit-location="${hitLocLabel}" data-melee-size="${atkSize}"
              data-primitive="${techDef.ignorePrimitive ? 0 : 1}" data-extreme="${hasExtreme ? 1 : 0}"
              data-helpless="${tgtMods.helpless ? 1 : 0}"
              data-stun-only="${techDef.stunOnly ? 1 : 0}"
              data-weapon-name="${esc(techDef.label)}" data-attacker="${esc(this.actor.name)}">
              Применить урон: ${dmgRoll.total}${tgtMods.helpless ? " (×2 Беспомощна)" : ""} → ${hitLocLabel}
            </button>
          </div>`;
      } catch (e) { console.error("Безоружный урон:", e); }
    }

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-technique-block">${rollIcon("sword")}Приём: <b>${techDef.label}</b>
            ${techDef.chatNote
              ? `<div class="roll-technique-note">${techDef.chatNote}</div>` : ""}
          </div>
          <div class="roll-header">${rollIcon("sword")}${techDef.label} ${techDef.headerSuffix ? `— ${techDef.headerSuffix}` : "(без оружия)"}</div>
          <div class="roll-threshold">
            WS: <b>${ws}</b>
            ${baseBon ? ` база +${baseBon}` : ""}
            ${stBon !== 0 ? ` стойка ${stBon >= 0 ? "+" : ""}${stBon}` : ""}
            ${techDef.wsBonus !== 0 ? ` ${techDef.wsBonus >= 0 ? "+" : ""}${techDef.wsBonus}` : ""}
            ${fatigue !== 0 ? ` усталость ${fatigue}` : ""}
            ${atkCond !== 0 ? ` состояния ${atkCond}` : ""}
            ${tgtMods.parts.length ? ` · цель: ${esc(tgtMods.parts.join(", "))}` : ""}
            ${tgtMods.helpless ? ` · Беспомощна (авто-попадание)` : ""}
            → Порог: <b>${final}</b>
          </div>
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${outcome}</div>
          ${unarmedDmgSection}
          ${defButtons}
        </div>`,
      rolls: allRolls, sound: CONFIG.sounds.dice
    }, rollMode));
  }

  // ── Добавление предмета ───────────────────────────────────────────────────
}
