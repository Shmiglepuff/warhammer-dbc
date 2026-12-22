// module/apps/action-wheel/sectors-char.mjs
// Сектора Колеса действий для персонажей/демонов (атака, защита, Вера, Ночь, пси, техно, ход, тесты, приказы).

import { beginTargeting } from "../../combat/aim.mjs";
import { _reloadWeapon } from "../../combat/reload.mjs";
import { _toggleShield, _rollInnateShield } from "../../combat/shield.mjs";
import { equippedArmorShieldEntries } from "../../constants/drukhari-armor-fields.mjs";
import { _performDodge, _performParry } from "../../combat/defense.mjs";
import { MELEE_STANCES, MELEE_TECHNIQUES, checkMeleeTechnique, pickMeleeTechniqueWeapon } from "../../constants/combat.mjs";
import { getModEffects, effectiveClip, effectiveRoF } from "../../combat/weapon-mods.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { isImperialLoyalist } from "../../constants/races.mjs";
import { PSY_TARGETED, UNARMED_STRIKES, gunMeleeStrike, openSheet } from "../hud.mjs";
import { handWeaponIds } from "../../combat/hand-shield.mjs";
import { actorEliteList } from "../../helpers/elites.mjs";
import { enginesContext, spendEngine } from "../../loyalists/engine.mjs";
import { activePrayerOf } from "../../loyalists/boot.mjs";
import { nightTabFor, sceneState, LIGHT, openSentences, hasTalent, nlCulture, eliteRes, resValue } from "../../nightlords/core.mjs";
import { squadsLedBy, squadsForMember, getCommandModifiers, rollCommandPresence, rollShortCommand } from "../../combat/command.mjs";
import { executeQuickAttack } from "../../combat/auto-combat.mjs";
import { showRange } from "./canvas-overlays.mjs";
import { SYS, weaponIcon, shortName, ruShort, closeAfter, keepOpen, statusSector, moreSector } from "./sectors-units.mjs";

function faithSector(actor) {
  const sys = actor.system || {};
  const sh = actor.sheet;
  const prayers = actor.items.filter(i => i.type === "talent" && i.system?.specialization === "Молитва Воодушевления");
  const miracles = actor.items.filter(i => i.type === "talent" && i.system?.specialization === "Чудо Веры");
  const engs = enginesContext(actor);
  const isLoyal = isImperialLoyalist(actor);
  if (!isLoyal && !prayers.length && !miracles.length && !engs.length) return null;

  const items = [];
  const ap = activePrayerOf(actor);
  if (ap) {
    items.push({
      label: `Молитва: ${shortName(ap.item.name, 20)}`,
      sub: `${ap.rounds} р. · −1 Раунд`,
      gi: "hourglass", on: true,
      tip: `Активная Молитва «${ap.item.name}» (${ap.rounds} р.). Клик — уменьшить счётчик на 1 раунд.`,
      ...keepOpen(async () => {
        const left = ap.rounds - 1;
        if (left <= 0) await actor.unsetFlag(SYS, "activePrayer");
        else await actor.setFlag(SYS, "activePrayer", { id: ap.item.id, rounds: left, allies: ap.allies });
      })
    });
  }
  for (const p of prayers.slice(0, 4)) {
    items.push({
      label: ruShort(p.name, 26), sub: "Молитва", gi: "prayer",
      on: ap?.item?.id === p.id,
      tip: `Молитва Воодушевления: ${p.name}${p.system.benefit ? `\n${p.system.benefit}` : ""}`,
      ...closeAfter(() => sh._activateFaithPrayer?.(p))
    });
  }
  for (const m of miracles.slice(0, 4)) {
    const blocked = !sys.hasTrueFaith || (Number(sys.corruption?.value) || 0) > 20 || !!sys.conditions?.nullField;
    items.push({
      label: ruShort(m.name, 26), sub: "Чудо Веры", gi: "sunbeams", off: blocked,
      tip: `Чудо Веры: ${m.name}${blocked ? "\nНедоступно (нет True Faith / Порча > 20 / нуль-поле)" : ""}${m.system.benefit ? `\n${m.system.benefit}` : ""}`,
      ...closeAfter(() => sh._activateFaithMiracle?.(m))
    });
  }
  const perEngCap = engs.length > 1 ? 2 : 3;
  for (const eng of engs) {
    const v = eng.value, max = eng.max;
    for (const sp of eng.spends.slice(0, perEngCap)) {
      const lbl = sp.badge ? `${shortName(sp.name, 18)} [${sp.badge}]` : shortName(sp.name, 24);
      items.push({
        label: lbl, sub: eng.noCounter ? eng.label : `${eng.label} ${v}/${max}`, gi: eng.icon || "eagle-emblem",
        off: sp.dis,
        tip: `${eng.trait}${eng.noCounter ? "" : ` (${v}/${max})`}: ${sp.tooltip || sp.text}`,
        ...closeAfter(() => spendEngine(actor, sp.i, eng.id))
      });
    }
  }
  if (isLoyal) {
    items.push({
      label: "Очищение", sub: `Порча ${Number(sys.corruption?.value) || 0}`, gi: "chalice-drops",
      tip: "Покаяние, Экзорцизм или Святыня (Книга Трона, гл. VI–VII)",
      ...closeAfter(() => import("../../loyalists/corruption.mjs").then(m => m.openPurification(actor)))
    });
    items.push({
      label: "Вкладка Веры", sub: `Судьба ${Number(sys.fate?.value) || 0}/${Number(sys.fate?.max) || 0}`, gi: "holy-symbol",
      tip: "Открыть вкладку «Вера» на листе персонажа",
      ...closeAfter(() => openSheet(actor, "faith"))
    });
  }
  if (!items.length) return null;
  return {
    key: "faith", label: "Вера", gi: "eagle-emblem",
    hint: "Книга Трона: Молитвы Воодушевления, Чудеса Веры, Элитный Двигатель и Очищение.",
    items
  };
}

function nightSector(actor) {
  if (!nightTabFor(actor)) return null;
  const st = sceneState(), light = LIGHT[st.light] || LIGHT.normal;
  const items = [];
  const hasCulture = nlCulture(actor);
  const isHerald = actor.items.some(i => i.type === "trait" && /^Вестник Ночи/.test(i.name));
  if (hasCulture || isHerald) {
    items.push({
      label: "Создать ужас", sub: `Ужас ${st.terror}/10`, gi: "death-skull",
      tip: hasCulture ? `Создать Ужас на сцене (сейчас ${st.terror}/10, ${light.label})` : "Вестник Ночи: Знак Ночи и Вокс-визг (+2 Успеха)",
      ...closeAfter(() => import("../../nightlords/widget.mjs").then(m => m.openCreateTerror(actor)))
    });
    if (hasCulture) {
      items.push({
        label: "Потратить Ужас", sub: st.terror ? "−1 Ужас" : "нет Ужаса", gi: "drop", off: st.terror < 1,
        tip: "Потратить 1 Ужас: Fear (1) на атаку или переброс Intimidate",
        ...closeAfter(() => import("../../nightlords/widget.mjs").then(m => m.openSpendTerror(actor)))
      });
    }
  }
  const openSent = openSentences(actor).length;
  items.push({
    label: "Вынести Приговор", sub: `открыто ${openSent}`, gi: "gavel",
    tip: "Вынести Приговор выбранной цели (+10 по ней, −10 к её Страху)",
    ...closeAfter(() => import("../../nightlords/tab.mjs").then(m => m.newSentence(actor)))
  });
  if (hasTalent(actor, "Kill the Light")) {
    items.push({
      label: "Убить свет", sub: light.label, gi: "light-bulb", off: st.light === "dark",
      tip: "BS+10 (фонарь) или Tech-Use+0 (щиток): сцена на шаг темнее",
      ...closeAfter(() => import("../../nightlords/tab.mjs").then(m => m.killTheLight(actor)))
    });
  }
  const vox = actor.items.find(i => /Вокс-визг|Vox[- ]?Shriek/i.test(i.name) && i.type !== "talent");
  if (vox || hasTalent(actor, "Vox Scream")) {
    const voxLim = hasTalent(actor, "Vox Scream") ? 2 : 1;
    const voxUsed = st.used.filter(u => u === `vox:${actor.id}`).length;
    items.push({
      label: "Вокс-визг", sub: voxUsed >= voxLim ? "исчерпан" : `20 м · ${voxLim - voxUsed}/${voxLim}`, gi: "radio-tower", off: voxUsed >= voxLim,
      tip: `Враги в 20 м проходят тест Шока${voxLim > 1 ? " −10 (при Ужасе 3+ глушит приказы по воксу)" : ""}`,
      ...closeAfter(async () => {
        const { nightOp, sceneState: curSceneState } = await import("../../nightlords/core.mjs");
        const { nightCard } = await import("../../nightlords/boot.mjs");
        await nightOp({ usedPush: `vox:${actor.id}` });
        const hasVS = hasTalent(actor, "Vox Scream");
        ChatMessage.create({
          speaker: ChatMessage.getSpeaker({ actor }),
          content: nightCard("Вокс-визг",
            `Вражеские персонажи в 20 м проходят <b>тест Шока${hasVS ? " −10" : " +0"}</b>.${hasVS && curSceneState().terror >= 3 ? " Ужас 3+: до конца следующего Раунда вражеские офицеры не отдают приказов по воксу, Командное Присутствие — 10 м." : ""}`)
        });
      })
    });
  }
  const er = eliteRes(actor);
  if (er) {
    const v = resValue(actor, er), mx = er.max ? er.max(actor) : "";
    const eName = er.eliteName || actorEliteList(actor).join(", ") || actor.system.eliteArchetype;
    items.push({
      label: `${eName}`, sub: `${er.label}: ${v}${mx ? `/${mx}` : ""}`, gi: "batwing-emblem",
      tip: `Открыть пульт «${eName}» на вкладке НОЧЬ`,
      ...closeAfter(() => openSheet(actor, "night"))
    });
  }
  items.push({
    label: "Виджет «НОЧЬ»", sub: `${light.label} · ${st.terror}`, gi: "moon",
    tip: "Открыть/закрыть плавающий виджет Ужаса сцены",
    ...closeAfter(() => import("../../nightlords/widget.mjs").then(m => m.toggleNightWidget()))
  });
  return {
    key: "night", label: "Ночь", gi: "batwing-emblem",
    hint: `Liber Noctis: Ужас сцены ${st.terror}/10 · ${light.label}. Действия ужаса, Приговоры и пульт Легиона.`,
    items
  };
}

export function charSectors(actor, token, openFoundryHud) {
  const sh = actor.sheet, sys = actor.system || {};
  const sectors = [];

  const eq = actor.items.filter(i => i.type === "weapon" && i.system.equipped);
  const { mainId, offId } = handWeaponIds(actor);
  eq.sort((a, b) => (a.id === mainId ? -2 : a.id === offId ? -1 : 0) - (b.id === mainId ? -2 : b.id === offId ? -1 : 0));
  const atk = [];
  for (const w of eq) {
    const hand = w.id === mainId ? "Пр." : w.id === offId ? "Лев." : "";
    const isMelee = w.system.weaponClass === "melee";
    const isThrown = w.system.weaponClass === "thrown";
    const modFx = getModEffects(actor, w);
    const ammo = (!isMelee && !isThrown && w.system.loadedAmmoId) ? actor.items?.get?.(w.system.loadedAmmoId) || null : null;
    const magMax = (isMelee || isThrown) ? 0 : effectiveClip(w, modFx, ammo);
    const magCur = Number(w.system.magazineCur) || 0;
    const dmgShort = String(w.system.damage || "").replace(/\s*\(.*?\)/g, "").trim();
    const penVal = Math.max(0, (Number(w.system.penetration) || 0) + (Number(modFx.penMod) || 0) + (Number(ammo?.system?.penMod ?? ammo?.system?.penetrationMod) || 0));
    const statBits = [
      hand,
      dmgShort ? `${dmgShort}${penVal ? ` · P${penVal}` : ""}` : "",
      (!isMelee && !isThrown && magMax > 0) ? `${magCur}/${magMax}` : ""
    ].filter(Boolean).join(" · ");
    const dry = !isMelee && !isThrown && magMax > 0 && magCur <= 0;
    atk.push({
      group: "Оружие в руках",
      cost: "½Д",
      label: shortName(w.name, 26), sub: statBits || (isMelee ? "ближн." : "стрельба"), gi: weaponIcon(w),
      off: dry,
      quickRun: dry ? null : () => executeQuickAttack(actor, w),
      tip: `${w.name} (${statBits || "оружие"})\nЛКМ — выбрать цель и диалог · Shift+ЛКМ или ⚡ — быстрая атака`,
      ...closeAfter(() => beginTargeting(actor, w, () => sh._showAttackDialog?.(w)))
    });
    if (!isMelee && w.system.weaponClass !== "thrown") {
      const rof = effectiveRoF(w, modFx, ammo);
      if (rof.full > 0 || (Number(w.system.rof_full) || 0) > 0) {
        atk.push({
          group: "Приёмы и действия", cost: "ПД", label: "Подавляющий огонь",
          sub: `${shortName(w.name, 14)} · BS −20`, gi: "bullet-impacts", off: dry || !!w.system.needsRecharge,
          tip: `${w.name}: Полное действие, BS −20, сектор 45°, 1 поп. за 2 Успеха, тест Подавления (WP −20)`,
          ...closeAfter(() => import("../../combat/tactical-geometry.mjs").then(m => m.executeSuppressiveFire(actor, w, {
            attackerToken: token || actor.getActiveTokens?.()?.[0] || null,
            targetTokens: [...(game.user?.targets ?? [])]
          })))
        });
      }
      if (magMax > 0 && magCur < magMax) {
        atk.push({
          group: "Приёмы и действия", cost: "½Д", label: "Перезарядка",
          sub: `${shortName(w.name, 16)} (${magCur}/${magMax})`, gi: "reload-gun-barrel",
          tip: `Перезарядить: ${w.name}`, ...closeAfter(() => _reloadWeapon(actor, w))
        });
      }
      atk.push({
        group: "Приёмы и действия", cost: "½Д", label: "Удар в упор",
        sub: shortName(w.name, 18), gi: "punch-blast",
        tip: `${w.name} как рукопашное (стр. 40)`,
        ...closeAfter(() => beginTargeting(actor, w, () => sh._showAttackDialogNoWeapon?.(gunMeleeStrike(w)), `${w.name} (в упор)`))
      });
    }
  }
  const stDef = MELEE_STANCES[sys.meleeStance || "standard"];
  const balModOf = (w) => getModEffects(actor, w).balanceMod || 0;
  for (const tk of ["swift", "lightning"]) {
    const td = MELEE_TECHNIQUES[tk];
    if (!td) continue;
    const pick = pickMeleeTechniqueWeapon(actor, td, { preferredIds: [mainId, offId], balanceModOf: balModOf });
    const chk = checkMeleeTechnique(actor, td, pick.weapon, { balanceMod: pick.weapon ? balModOf(pick.weapon) : 0 });
    if (!chk.hasTalent || !pick.weapon) continue;
    const w = pick.weapon;
    atk.push({
      group: "Приёмы и действия",
      cost: "ПД",
      label: td.label,
      sub: chk.balanceOk ? `${shortName(w.name, 14)} · ${td.modLabel}` : `Бал. ${chk.balance} < ${td.minBalance}`,
      gi: td.gi || "sword-brandish",
      off: !chk.balanceOk,
      tip: `${td.label} (${td.enLabel}) · ${w.name}\n${td.note}${chk.reason ? `\n⚠ ${chk.reason}` : ""}`,
      ...closeAfter(() => {
        if (!chk.balanceOk) { ui.notifications.warn(chk.reason); return; }
        beginTargeting(actor, w, () => sh._showAttackDialogWithTechnique?.(w, td, stDef, tk), td.label);
      })
    });
  }
  for (const [k, gi] of [["fist", "punch"], ["kick", "leather-boot"], ["headbutt", "knockout"]]) {
    const s = UNARMED_STRIKES[k];
    if (s) {
      atk.push({
        group: "Безоружный бой", compact: true, cost: "½Д", label: s.label, gi,
        tip: `${s.label}: ${s.damage}`,
        ...closeAfter(() => beginTargeting(actor, null, () => sh._showAttackDialogNoWeapon?.(s), s.label))
      });
    }
  }
  sectors.push({ key: "attack", label: "Атака", gi: "crosshair", hint: "ЛКМ — прицеливание и диалог · Shift+ЛКМ или ⚡ — мгновенная быстрая атака по цели.", items: atk });

  const def = [
    { group: "Реакции и защита", cost: "Реакц", label: "Уклонение", sub: sys.skills?.dodge?.total != null ? `порог ${sys.skills.dodge.total}` : "", gi: "run", tip: "Реакция: уклонение от одного попадания", ...closeAfter(() => _performDodge(actor)) },
    { group: "Реакции и защита", cost: "Реакц", label: "Парирование", sub: sys.skills?.parry?.total != null ? `порог ${sys.skills.parry.total}` : "", gi: "sword-clash", tip: "Реакция: парирование ближней атаки", ...closeAfter(() => _performParry(actor)) }
  ];
  const shieldEntries = [];
  for (const i of actor.items) {
    if (i.type === "forcefield") shieldEntries.push({ item: i, s: i.system });
    else if ((i.type === "implant" || i.type === "cybernetic") && i.getFlag?.(SYS, "installed") && i.system?.shield?.enabled) {
      shieldEntries.push({ item: i, s: i.system.shield });
    }
  }
  for (const e of equippedArmorShieldEntries(actor.items)) {
    shieldEntries.push({ item: e.item, name: e.name, innateKind: e.innateKind, s: { status: "active", currentRating: e.ratingMax } });
  }
  const fieldEntry = shieldEntries
    .filter(x => x.s?.status === "active")
    .sort((a, b) => (Number(b.s?.currentRating) || 0) - (Number(a.s?.currentRating) || 0))[0] || shieldEntries[0];
  if (fieldEntry?.innateKind) {
    def.push({
      group: "Реакции и защита", cost: "Своб", label: "Силовое поле",
      sub: `рейтинг ${fieldEntry.s.currentRating || 0}`,
      gi: "energy-shield", on: true,
      tip: `${fieldEntry.name}: встроен в броню — бросок щита d100`,
      ...keepOpen(() => _rollInnateShield(actor, fieldEntry.innateKind, fieldEntry.item.id))
    });
  } else if (fieldEntry) {
    const isAct = fieldEntry.s?.status === "active";
    def.push({
      group: "Реакции и защита", cost: "Своб", label: "Силовое поле",
      sub: isAct ? `рейтинг ${fieldEntry.s.currentRating || 0}` : "выкл.",
      gi: "energy-shield", on: isAct,
      tip: `${fieldEntry.item.name}: ${isAct ? "выключить" : "включить"}`,
      ...keepOpen(() => _toggleShield(actor, fieldEntry.item))
    });
  }
  for (const [k, st] of Object.entries(MELEE_STANCES)) {
    def.push({
      group: "Стойки ближнего боя",
      cost: "Своб",
      label: st.label, sub: (sys.meleeStance || "standard") === k ? "активна" : "стойка",
      gi: k === "aggressive" ? "sword-brandish" : k === "defensive" ? "riot-shield" : k === "covering" ? "shield-reflect" : k === "springing" ? "falling" : "fencer",
      on: (sys.meleeStance || "standard") === k,
      tip: `Стойка «${st.label}»${st.note ? "\n" + st.note : ""}`,
      ...keepOpen(() => actor.update({ "system.meleeStance": k }))
    });
  }
  sectors.push({ key: "defense", label: "Защита", gi: "checked-shield", hint: "Реакции против попаданий, силовое поле и стойка ближнего боя.", items: def });

  const faith = faithSector(actor);
  if (faith) sectors.push(faith);

  const night = nightSector(actor);
  if (night) sectors.push(night);

  const powers = actor.items.filter(i => i.type === "psychicPower");
  if (powers.length) {
    sectors.push({
      key: "psy", label: "Пси", gi: "third-eye",
      hint: "Психосилы персонажа. Клик — выбор цели и окно манифестации.",
      items: powers.map(p => ({
        label: ruShort(p.name, 26), sub: p.system.isSustained ? "активна" : `PR ${p.system.prRequired || 0}`,
        gi: "lightning-helix", on: !!p.system.isSustained,
        tip: `${p.name}${p.system.isSustained ? " · поддерживается" : ""}`,
        ...closeAfter(() => {
          const m = () => sh._showManifestDialog?.(p);
          const tMode = String(p.system?.targetMode || "").trim();
          const needsTarget = (tMode === "self" || tMode === "weapon")
            ? false
            : (tMode === "enemy" || tMode === "ally" ? true : PSY_TARGETED.has(p.system.powerType));
          if (needsTarget && canvas?.ready) beginTargeting(actor, p, m);
          else m();
        })
      }))
    });
  }

  const tech = actor.items.filter(i => i.type === "techPower");
  if (tech.length) {
    sectors.push({
      key: "tech", label: "Техно", gi: "circuitry",
      hint: "Техночудеса и Таинства Криптеков.",
      items: tech.map(t => ({
        label: ruShort(t.name, 26),
        sub: t.system.sustained ? "процесс" : `⚙${t.system.cognitionCost || 0}${t.system.energyCost ? ` ⚡${t.system.energyCost}` : ""}`,
        gi: "cog", on: !!t.system.sustained, tip: t.name,
        ...closeAfter(() => sh._activateTechMiracle?.(t))
      }))
    });
  }

  // Сектор «Взлом» — Консоль Кибервойны (1d100), двери сцены (запрос ГМу / opt-in) и Конструктор ГМа
  const isGmUser = Boolean(game.user?.isGM);
  const lockedState = CONST.WALL_DOOR_STATES?.LOCKED ?? 2;
  const sceneLockedDoors = [...(canvas?.scene?.walls || [])].filter(w =>
    w && Number(w.door) > 0 && Number(w.ds) === lockedState
    && w.getFlag?.("warhammer-dbc", "hackBlocked") !== true
    && (Number(w.door) !== 2 || isGmUser)
  );
  const hasHackSkill = (sys.skills?.techUse?.rank && sys.skills.techUse.rank !== "untrained")
    || (sys.skills?.security?.rank && sys.skills.security.rank !== "untrained")
    || tech.length > 0;
  if (isGmUser || hasHackSkill || sceneLockedDoors.length > 0) {
    const hackItems = [];
    if (isGmUser) {
      hackItems.push({
        group: "Управление ГМа",
        label: "Конструктор Взломов",
        sub: "7 механик · ГМ",
        gi: "key",
        tip: "Открыть Конструктор мини-игр взлома ГМа (цепочки, библиотека, персональная выдача и живой пульт)",
        ...closeAfter(() => import("../hacking/boot.mjs").then(m => m.openHackHub({ actor })))
      });
    }
    if (isGmUser || hasHackSkill) {
      hackItems.push({
        group: "Терминалы",
        label: "Консоль Кибервойны",
        sub: "Ноосфера / Вокс",
        gi: "circuitry",
        tip: "Электронный взлом предметов, Нумерика, Скрапкод, Техзорцизм и перехват Вокса",
        ...closeAfter(() => import("../cyber-hack-console.mjs").then(m => m.openCyberHackConsole(actor)))
      });
    }
    for (let di = 0; di < Math.min(4, sceneLockedDoors.length); di++) {
      const w = sceneLockedDoors[di];
      const kind = String(w.getFlag?.("warhammer-dbc", "hackLockKind") || "mechanical");
      const lv = Math.max(1, Math.min(10, Math.trunc(Number(w.getFlag?.("warhammer-dbc", "hackLevel")) || 4)));
      const dName = String(w.getFlag?.("warhammer-dbc", "hackName") || "").trim() || `Дверь #${di + 1}`;
      const selfOk = isGmUser || w.getFlag?.("warhammer-dbc", "hackPlayerSelf") === true;
      hackItems.push({
        group: "Запертые двери сцены",
        label: shortName(dName, 24),
        sub: selfOk ? `${kind === "mechanical" ? "Отмычка" : "Взлом"} · Ур.${lv}` : "Запрос ГМу",
        gi: kind === "mechanical" ? "key" : "padlock",
        tip: selfOk
          ? `Взломать запертую дверь «${dName}» (Уровень сложности ${lv}/10)`
          : `Отправить запрос ГМу на взлом запертой двери «${dName}»`,
        ...closeAfter(() => import("../hacking/boot.mjs").then(m => m.openDoorHack(w, actor)))
      });
    }
    if (hackItems.length) {
      sectors.push({
        key: "hack", label: "Взлом", gi: "key",
        hint: isGmUser
          ? "Конструктор мини-игр взлома ГМа, запертые двери на сцене и Консоль Кибервойны."
          : "Консоль Кибервойны и запросы на взлом запертых дверей сцены.",
        items: hackItems
      });
    }
  }

  const mv = sys.movement || {};
  sectors.push({
    key: "move", label: "Ход", gi: "boot-prints",
    hint: "Показать на карте кольцо дальности: полуход, полный ход, натиск, бег.",
    items: [
      ["halfMove", "Полуход", "boot-prints", "½Д"], ["move", "Полный ход", "run", "ПД"],
      ["charge", "Натиск", "sword-brandish", "ПД"], ["run", "Бег", "falling", "ПД"]
    ].filter(([k]) => Number(mv[k]) > 0).map(([k, l, gi, cost]) => ({
      label: l, sub: `${mv[k]} м`, gi, cost, tip: `${l}: ${mv[k]} м — кольцо дальности на карте`,
      ...closeAfter(() => showRange(token, Number(mv[k]), l))
    }))
  });

  const chars = sys.characteristics || {};
  const tests = Object.entries(CHARACTERISTICS || {}).filter(([k]) => chars[k] && k !== "inf").map(([k, meta]) => {
    const total = Number(chars[k].total ?? chars[k].value ?? 0);
    return {
      label: meta.abbr || k.toUpperCase(), sub: String(total), gi: "rolling-dices",
      tip: `Тест: ${meta.label || k} (${total})`,
      ...closeAfter(() => sh._rollCharacteristic?.(meta.label || k, meta.abbr || k, total, k))
    };
  });
  tests.unshift({ label: "Инициатива", gi: "d10", tip: "Бросить инициативу (добавит в бой)", ...closeAfter(() => actor.rollInitiative?.({ createCombatants: true })) });
  if (sh._rollFear) tests.push({ label: "Страх", gi: "terror", tip: "Тест Страха (с учётом Ночи и Книги Трона)", ...closeAfter(() => sh._rollFear()) });
  sectors.push({ key: "tests", label: "Тесты", gi: "rolling-dices", hint: "Бросок характеристики с текущим значением, инициатива, тест Страха.", items: tests });

  const ledSquads = squadsLedBy(actor);
  const subSquads = squadsForMember(actor);
  const hasCmdSkill = (sys.skills?.command?.rank && sys.skills.command.rank !== "untrained");
  if (ledSquads.length || subSquads.length || hasCmdSkill) {
    const cmdItems = [
      {
        group: "Управление", label: "Командный Пульт", sub: ledSquads[0]?.name || subSquads[0]?.name || "отряды", gi: "megaphone",
        tip: "Открыть Командный Пульт (Слаженность, Риск, Присутствие, Команды, Брифинг)",
        ...closeAfter(() => game.warhammerDBC?.openCommandConsole?.(actor.id))
      }
    ];
    if (ledSquads.length) {
      const sq = ledSquads[0];
      if (sq.role !== "coordinator") {
        cmdItems.push({
          group: "Боевые команды", cost: "Своб",
          label: sq.presenceActive ? "Присутствие: активно" : "Присутствие",
          sub: `Слаж. ${sq.cohesion >= 0 ? "+" : ""}${sq.cohesion}`, gi: "crown", on: !!sq.presenceActive,
          tip: "Свободное действие: активировать Командное Присутствие (Command+0)",
          ...closeAfter(() => rollCommandPresence(sq.id, sq.presenceMode || "extreme"))
        });
      }
      cmdItems.push({
        group: "Боевые команды", cost: "½Д",
        label: "Воодушевление", sub: "+Усп×1 всем", gi: "loudspeaker",
        tip: "Короткая Команда: +(Успехи×1) всем подчинённым до след. хода",
        ...closeAfter(() => rollShortCommand(sq.id, { subKind: "inspire" }))
      });
      cmdItems.push({
        group: "Боевые команды", cost: "½Д",
        label: "Общая: Атаки", sub: "+Усп×3 атаки", gi: "crossed-swords",
        tip: "Короткая Команда: +(Успехи×3) на атаки всем подчинённым",
        ...closeAfter(() => rollShortCommand(sq.id, { subKind: "general", generalCategory: "attack" }))
      });
      cmdItems.push({
        group: "Боевые команды", cost: "½Д",
        label: "Укрепл. Морали", sub: "+Усп×5 Мораль", gi: "shield",
        tip: "Короткая Команда: +(Успехи×5) на Мораль + сброс Подавления/Шока",
        ...closeAfter(() => rollShortCommand(sq.id, { subKind: "morale" }))
      });
    } else if (subSquads.length) {
      const m = getCommandModifiers(actor, { kind: "attack" });
      if (m.activeCommands.length) {
        for (const label of m.activeCommands.slice(0, 4)) {
          cmdItems.push({ group: "Активные баффы", label: shortName(label, 26), sub: "активно", gi: "star-medal", on: true, tip: label, ...keepOpen(() => {}) });
        }
      }
    }
    sectors.push({
      key: "command", label: "Приказ", gi: "megaphone",
      hint: "Командование (DoomBC, стр. 51–52): Присутствие, Короткие/Детальные Команды, Слаженность.",
      items: cmdItems
    });
  }

  sectors.push(statusSector(actor));
  sectors.push(moreSector(actor, token, openFoundryHud));
  return sectors;
}
