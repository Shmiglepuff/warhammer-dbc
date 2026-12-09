// module/apps/action-wheel.mjs
// Колесо действий — полупрозрачное тактическое радиальное меню токена (замена TokenHUD).
// ПКМ по токену персонажа, корабля или техники открывает колесо вокруг токена:
// сектора — группы действий, при наведении — внешнее кольцо полупрозрачных карточек.
// Поддерживает Книгу Трона (Вера, Молитвы, Чудеса, Двигатель), Liber Noctis (Ночь, Ужас,
// Приговоры, Охота в пустоте), дуги обстрела корабля и горячие клавиши 1–9 / Esc.
// Стандартное меню Foundry — сектор «Ещё → Меню Foundry» или Shift+ПКМ.
import { beginTargeting } from "../combat/aim.mjs";
import { _reloadWeapon } from "../combat/reload.mjs";
import { _toggleShield } from "../combat/shield.mjs";
import { _performDodge, _performParry } from "../combat/defense.mjs";
import { MELEE_STANCES, MELEE_TECHNIQUES, checkMeleeTechnique, pickMeleeTechniqueWeapon } from "../constants/combat.mjs";
import { getModEffects } from "../combat/weapon-mods.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { effectiveWeapon } from "../constants/ship-quality.mjs";
import { splitName } from "../constants/power-colors.mjs";
import { PSY_TARGETED, UNARMED_STRIKES, gunMeleeStrike, openSheet } from "./hud.mjs";
import { handWeaponIds } from "../combat/hand-shield.mjs";
import { shipHudData, _rollInit as shipInit } from "./ship-hud.mjs";
import { tokenVariants, showVariantPalette } from "./token-variants.mjs";
import { actorEliteList } from "../helpers/elites.mjs";
import { engineOf, engineMax, engineValue, spendEngine } from "../loyalists/engine.mjs";
import { activePrayerOf } from "../loyalists/boot.mjs";
import { nightTabFor, sceneState, LIGHT, openSentences, hasTalent, nlCulture, eliteRes, resValue } from "../nightlords/core.mjs";
import { isNightShip, voidTerror, hasVoidNode, stepVoidTerror, resetVoidTerror, wailDialog, cages, takers, seerCell } from "../nightlords/void-hunt.mjs";
import { squadsLedBy, squadsForMember, getCommandModifiers, rollCommandPresence, rollShortCommand } from "../combat/command.mjs";
import { getCombatantForActor, getTurnBudget, executeQuickAttack } from "../combat/auto-combat.mjs";
import { esc } from "../helpers/html.mjs";
import { WHEEL_R_OUT, WHEEL_PANEL_GAP, computeWheelPanelPlacement, isPointInSafeTriangle } from "./action-wheel-layout.mjs";

const SYS = "warhammer-dbc";
const CHAR_TYPES = new Set(["character", "daemon", "demonPrince"]);
const R_IN = 66, R_OUT = WHEEL_R_OUT, R_SUB = 236;

let W = null;          // { el, token, actor, sectors, active, focusSub }
let BYPASS = false;    // следующий bind — стандартное меню Foundry
let RING = null;       // кольцо дальности движения на канвасе
let ARCS = null;       // контейнер дуг обстрела корабля на канвасе
let AIM_ARCS = null;   // временный оверлей дуги во время прицеливания
let _panRaf = 0;
let _canvasRect = null;

function getCanvasRect() {
  if (!_canvasRect) _canvasRect = canvas?.app?.view?.getBoundingClientRect?.() || { left: 0, top: 0 };
  return _canvasRect;
}
window.addEventListener("resize", () => { _canvasRect = null; }, { passive: true });

/* ── Иконки (строго game-icons.net) ───────────────────────────────────── */
function weaponIcon(w) {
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
const shortName = (n, max = 28) => {
  const s = String(n || "").replace(/\s*\(.*?\)\s*/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
};
const ruShort = (n, max = 28) => shortName(splitName(n).ru || n, max);

/* ── Действия ─────────────────────────────────────────────────────────── */
function closeAfter(fn) { return { run: fn, close: true }; }
function keepOpen(fn) { return { run: fn, close: false }; }

let _rangeTimer = null, _rangeBindTimer = null, _rangeOff = null;
function showRange(token, meters, label, color = 0x74e8ff) {
  clearRange();
  if (!canvas?.ready || !token) return;
  const d = canvas.dimensions, px = meters / (d.distance || 1) * d.size;
  const g = new PIXI.Graphics();
  g.lineStyle(3, color, 0.9).beginFill(color, 0.07).drawCircle(0, 0, px + token.w / 2).endFill();
  g.position.set(token.center.x, token.center.y);
  const t = new PIXI.Text(`${label}: ${meters} м`, {
    fontFamily: "Bahnschrift, Arial", fontSize: Math.max(18, d.size * 0.28),
    fill: color, stroke: 0x000000, strokeThickness: 4
  });
  t.anchor.set(0.5, 1); t.position.set(0, -(px + token.w / 2) - 6); g.addChild(t);
  (canvas.controls || canvas.stage).addChild(g);
  RING = g;
  const off = () => { clearRange(); };
  _rangeOff = off;
  _rangeBindTimer = setTimeout(() => {
    _rangeBindTimer = null;
    if (RING === g) canvas?.stage?.once?.("pointerdown", off);
  }, 50);
  _rangeTimer = setTimeout(() => {
    _rangeTimer = null;
    clearRange();
  }, 12000);
}
function clearRange() {
  if (_rangeBindTimer) { clearTimeout(_rangeBindTimer); _rangeBindTimer = null; }
  if (_rangeTimer) { clearTimeout(_rangeTimer); _rangeTimer = null; }
  if (_rangeOff) { canvas?.stage?.off?.("pointerdown", _rangeOff); _rangeOff = null; }
  if (RING) { RING.destroy({ children: true }); RING = null; }
}

/* ── Сектор Книги Трона (Вера и Элитный Двигатель) ───────────────────── */
function faithSector(actor) {
  const sys = actor.system || {};
  const sh = actor.sheet;
  const prayers = actor.items.filter(i => i.type === "talent" && i.system?.specialization === "Молитва Воодушевления");
  const miracles = actor.items.filter(i => i.type === "talent" && i.system?.specialization === "Чудо Веры");
  const eng = engineOf(actor);
  if (sys.alignment !== "loyalist" && !prayers.length && !miracles.length && !eng) return null;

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
      tip: `Молитва Воодушевления: ${esc(p.name)}<br>${esc(p.system.benefit || "")}`,
      ...closeAfter(() => sh._activateFaithPrayer?.(p))
    });
  }
  for (const m of miracles.slice(0, 4)) {
    const blocked = !sys.hasTrueFaith || (Number(sys.corruption?.value) || 0) > 20 || !!sys.conditions?.nullField;
    items.push({
      label: ruShort(m.name, 26), sub: "Чудо Веры", gi: "sunbeams", off: blocked,
      tip: `Чудо Веры: ${esc(m.name)}${blocked ? "<br>Недоступно (нет True Faith / Порча > 20 / нуль-поле)" : ""}<br>${esc(m.system.benefit || "")}`,
      ...closeAfter(() => sh._activateFaithMiracle?.(m))
    });
  }
  if (eng) {
    const v = engineValue(actor), max = engineMax(actor, eng);
    for (let idx = 0; idx < Math.min(3, eng.spends.length); idx++) {
      const sp = eng.spends[idx], cost = Number(sp.cost) || 1;
      items.push({
        label: shortName(sp.name, 24), sub: `${eng.label} ${v}/${max}`, gi: eng.icon || "eagle-emblem",
        off: v < cost,
        tip: `${eng.trait} (${v}/${max}): ${sp.text}`,
        ...closeAfter(() => spendEngine(actor, idx))
      });
    }
  }
  if (sys.alignment === "loyalist") {
    items.push({
      label: "Очищение", sub: `Порча ${Number(sys.corruption?.value) || 0}`, gi: "chalice-drops",
      tip: "Покаяние, Экзорцизм или Святыня (Книга Трона, гл. VI–VII)",
      ...closeAfter(() => import("../loyalists/corruption.mjs").then(m => m.openPurification(actor)))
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

/* ── Сектор Книги Ночи (Liber Noctis) ─────────────────────────────────── */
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
      ...closeAfter(() => import("../nightlords/widget.mjs").then(m => m.openCreateTerror(actor)))
    });
    if (hasCulture) {
      items.push({
        label: "Потратить Ужас", sub: st.terror ? "−1 Ужас" : "нет Ужаса", gi: "drop", off: st.terror < 1,
        tip: "Потратить 1 Ужас: Fear (1) на атаку или переброс Intimidate",
        ...closeAfter(() => import("../nightlords/widget.mjs").then(m => m.openSpendTerror(actor)))
      });
    }
  }
  const openSent = openSentences(actor).length;
  items.push({
    label: "Вынести Приговор", sub: `открыто ${openSent}`, gi: "gavel",
    tip: "Вынести Приговор выбранной цели (+10 по ней, −10 к её Страху)",
    ...closeAfter(() => import("../nightlords/tab.mjs").then(m => m.newSentence(actor)))
  });
  if (hasTalent(actor, "Kill the Light")) {
    items.push({
      label: "Убить свет", sub: light.label, gi: "light-bulb", off: st.light === "dark",
      tip: "BS+10 (фонарь) или Tech-Use+0 (щиток): сцена на шаг темнее",
      ...closeAfter(() => import("../nightlords/tab.mjs").then(m => m.killTheLight(actor)))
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
        const { nightOp, sceneState: curSceneState } = await import("../nightlords/core.mjs");
        const { nightCard } = await import("../nightlords/boot.mjs");
        await nightOp({ usedPush: `vox:${actor.id}` });
        const hasVS = hasTalent(actor, "Vox Scream");
        ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: nightCard("Вокс-визг",
          `Вражеские персонажи в 20 м проходят <b>тест Шока${hasVS ? " −10" : " +0"}</b>.${hasVS && curSceneState().terror >= 3 ? " Ужас 3+: до конца следующего Раунда вражеские офицеры не отдают приказов по воксу, Командное Присутствие — 10 м." : ""}`) });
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
    ...closeAfter(() => import("../nightlords/widget.mjs").then(m => m.toggleNightWidget()))
  });
  return {
    key: "night", label: "Ночь", gi: "batwing-emblem",
    hint: `Liber Noctis: Ужас сцены ${st.terror}/10 · ${light.label}. Действия ужаса, Приговоры и пульт Легиона.`,
    items
  };
}

function charSectors(actor, token) {
  const sh = actor.sheet, sys = actor.system || {};
  const sectors = [];

  const eq = actor.items.filter(i => i.type === "weapon" && i.system.equipped);
  const { mainId, offId } = handWeaponIds(actor);
  eq.sort((a, b) => (a.id === mainId ? -2 : a.id === offId ? -1 : 0) - (b.id === mainId ? -2 : b.id === offId ? -1 : 0));
  const atk = [];
  for (const w of eq) {
    const hand = w.id === mainId ? "Пр." : w.id === offId ? "Лев." : "";
    const isMelee = w.system.weaponClass === "melee";
    const magMax = Number(w.system.magazineMax) || 0, magCur = Number(w.system.magazineCur) || 0;
    const dmgShort = String(w.system.damage || "").replace(/\s*\(.*?\)/g, "").trim();
    const penVal = Number(w.system.penetration) || 0;
    const statBits = [
      hand,
      dmgShort ? `${dmgShort}${penVal ? ` · P${penVal}` : ""}` : "",
      (!isMelee && magMax > 0) ? `${magCur}/${magMax}` : ""
    ].filter(Boolean).join(" · ");
    const dry = !isMelee && magMax > 0 && magCur <= 0;
    atk.push({
      group: "Оружие в руках",
      cost: "½Д",
      label: shortName(w.name, 26), sub: statBits || (isMelee ? "ближн." : "стрельба"), gi: weaponIcon(w),
      off: dry,
      quickRun: dry ? null : () => executeQuickAttack(actor, w),
      tip: `${esc(w.name)} (${statBits || "оружие"})<br>ЛКМ — выбрать цель и диалог · Shift+ЛКМ или ⚡ — быстрая атака`,
      ...closeAfter(() => beginTargeting(actor, w, () => sh._showAttackDialog?.(w)))
    });
    if (!isMelee && w.system.weaponClass !== "thrown") {
      if (magMax > 0 && magCur < magMax) {
        atk.push({ group: "Приёмы и действия", cost: "½Д", label: `Перезарядка`, sub: `${shortName(w.name, 16)} (${magCur}/${magMax})`, gi: "reload-gun-barrel", tip: `Перезарядить: ${esc(w.name)}`, ...closeAfter(() => _reloadWeapon(actor, w)) });
      }
      atk.push({ group: "Приёмы и действия", cost: "½Д", label: "Удар в упор", sub: shortName(w.name, 18), gi: "punch-blast", tip: `${w.name} как рукопашное (стр. 40)`, ...closeAfter(() => beginTargeting(actor, w, () => sh._showAttackDialogNoWeapon?.(gunMeleeStrike(w)), `${w.name} (в упор)`)) });
    }
  }
  // Талантные приёмы ближнего боя (Быстрая / Молниеносная Атака) — в отдельной группе.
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
      tip: `${td.label} (${td.enLabel}) · ${esc(w.name)}<br>${td.note}${chk.reason ? `<br>⚠ ${chk.reason}` : ""}`,
      ...closeAfter(() => {
        if (!chk.balanceOk) { ui.notifications.warn(chk.reason); return; }
        beginTargeting(actor, w, () => sh._showAttackDialogWithTechnique?.(w, td, stDef, tk), td.label);
      })
    });
  }
  for (const [k, gi] of [["fist", "punch"], ["kick", "leather-boot"], ["headbutt", "knockout"]]) {
    const s = UNARMED_STRIKES[k];
    if (s) atk.push({ group: "Безоружный бой", compact: true, cost: "½Д", label: s.label, gi, tip: `${s.label}: ${s.damage}`, ...closeAfter(() => beginTargeting(actor, null, () => sh._showAttackDialogNoWeapon?.(s), s.label)) });
  }
  sectors.push({ key: "attack", label: "Атака", gi: "crosshair", hint: "ЛКМ — прицеливание и диалог · Shift+ЛКМ или ⚡ — мгновенная быстрая атака по цели.", items: atk });

  const def = [
    { group: "Реакции и защита", cost: "Реакц", label: "Уклонение", sub: sys.skills?.dodge?.total != null ? `порог ${sys.skills.dodge.total}` : "", gi: "run", tip: "Реакция: уклонение от одного попадания", ...closeAfter(() => _performDodge(actor)) },
    { group: "Реакции и защита", cost: "Реакц", label: "Парирование", sub: sys.skills?.parry?.total != null ? `порог ${sys.skills.parry.total}` : "", gi: "sword-clash", tip: "Реакция: парирование ближней атаки", ...closeAfter(() => _performParry(actor)) }
  ];
  const fields = actor.items.filter(i => i.type === "forcefield");
  const field = fields.find(f => f.system.status === "active") || fields[0];
  if (field) def.push({ group: "Реакции и защита", cost: "Своб", label: "Силовое поле", sub: field.system.status === "active" ? `рейтинг ${field.system.currentRating || 0}` : "выкл.", gi: "energy-shield", on: field.system.status === "active", tip: `${field.name}: ${field.system.status === "active" ? "выключить" : "включить"}`, ...keepOpen(() => _toggleShield(actor, field)) });
  for (const [k, st] of Object.entries(MELEE_STANCES)) {
    def.push({
      group: "Стойки ближнего боя",
      cost: "Своб",
      label: st.label, sub: (sys.meleeStance || "standard") === k ? "активна" : "стойка",
      gi: k === "aggressive" ? "sword-brandish" : k === "defensive" ? "riot-shield" : k === "covering" ? "shield-reflect" : k === "springing" ? "falling" : "fencer",
      on: (sys.meleeStance || "standard") === k, tip: `Стойка «${st.label}»${st.note ? "<br>" + st.note : ""}`,
      ...keepOpen(() => actor.update({ "system.meleeStance": k }))
    });
  }
  sectors.push({ key: "defense", label: "Защита", gi: "checked-shield", hint: "Реакции против попаданий, силовое поле и стойка ближнего боя.", items: def });

  const faith = faithSector(actor);
  if (faith) sectors.push(faith);

  const night = nightSector(actor);
  if (night) sectors.push(night);

  const powers = actor.items.filter(i => i.type === "psychicPower");
  if (powers.length) sectors.push({
    key: "psy", label: "Пси", gi: "third-eye",
    hint: "Психосилы персонажа. Клик — выбор цели и окно манифестации.",
    items: powers.map(p => ({
      label: ruShort(p.name, 26), sub: p.system.isSustained ? "активна" : `PR ${p.system.prRequired || 0}`, gi: "lightning-helix", on: !!p.system.isSustained,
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

  const tech = actor.items.filter(i => i.type === "techPower");
  if (tech.length) sectors.push({
    key: "tech", label: "Техно", gi: "circuitry",
    hint: "Техночудеса и Таинства Криптеков.",
    items: tech.map(t => ({
      label: ruShort(t.name, 26), sub: t.system.sustained ? "процесс" : `⚙${t.system.cognitionCost || 0}${t.system.energyCost ? ` ⚡${t.system.energyCost}` : ""}`, gi: "cog", on: !!t.system.sustained, tip: t.name,
      ...closeAfter(() => sh._activateTechMiracle?.(t))
    }))
  });

  const mv = sys.movement || {};
  sectors.push({
    key: "move", label: "Ход", gi: "boot-prints",
    hint: "Показать на карте кольцо дальности: полуход, полный ход, натиск, бег.",
    items: [
      ["halfMove", "Полуход", "boot-prints", "½Д"], ["move", "Полный ход", "run", "ПД"], ["charge", "Натиск", "sword-brandish", "ПД"], ["run", "Бег", "falling", "ПД"]
    ].filter(([k]) => Number(mv[k]) > 0).map(([k, l, gi, cost]) => ({
      label: l, sub: `${mv[k]} м`, gi, cost, tip: `${l}: ${mv[k]} м — кольцо дальности на карте`,
      ...closeAfter(() => showRange(token, Number(mv[k]), l))
    }))
  });

  const chars = sys.characteristics || {};
  const tests = Object.entries(CHARACTERISTICS || {}).filter(([k]) => chars[k] && k !== "inf").map(([k, meta]) => {
    const total = Number(chars[k].total ?? chars[k].value ?? 0);
    return { label: meta.abbr || k.toUpperCase(), sub: String(total), gi: "rolling-dices", tip: `Тест: ${meta.label || k} (${total})`, ...closeAfter(() => sh._rollCharacteristic?.(meta.label || k, meta.abbr || k, total, k)) };
  });
  tests.unshift({ label: "Инициатива", gi: "d10", tip: "Бросить инициативу (добавит в бой)", ...closeAfter(() => actor.rollInitiative?.({ createCombatants: true })) });
  if (sh._rollFear) tests.push({ label: "Страх", gi: "terror", tip: "Тест Страха (с учётом Ночи и Книги Трона)", ...closeAfter(() => sh._rollFear()) });
  sectors.push({ key: "tests", label: "Тесты", gi: "rolling-dices", hint: "Бросок характеристики с текущим значением, инициатива, тест Страха.", items: tests });

  // Командование (DoomBC, стр. 51–52): короткая подпись «Приказ» не обрезается в секторе колеса.
  const ledSquads = squadsLedBy(actor);
  const subSquads = squadsForMember(actor);
  const hasCmdSkill = (sys.skills?.command?.rank && sys.skills.command.rank !== "untrained");
  if (ledSquads.length || subSquads.length || hasCmdSkill) {
    const cmdItems = [
      { group: "Управление", label: "Командный Пульт", sub: ledSquads[0]?.name || subSquads[0]?.name || "отряды", gi: "megaphone",
        tip: "Открыть Командный Пульт (Слаженность, Риск, Присутствие, Команды, Брифинг)",
        ...closeAfter(() => game.warhammerDBC?.openCommandConsole?.(actor.id)) }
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
  sectors.push(moreSector(actor, token));
  return sectors;
}

function vehicleSectors(actor, token) {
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
  sectors.push(moreSector(actor, token));
  return sectors;
}

function statusSector(actor) {
  const list = (CONFIG.statusEffects || []).filter(s => s.id && s.hud !== false);
  return {
    key: "status", label: "Статус", gi: "heart-beats",
    hint: "Клик — включить/снять состояние. Колесо остаётся открытым.",
    items: list.map(s => ({
      label: game.i18n.localize(s.name || s.label || s.id), img: s.img, on: actor.statuses?.has(s.id),
      tip: game.i18n.localize(s.name || s.label || s.id) + (s.description ? `<br>${s.description}` : ""),
      ...keepOpen(() => actor.toggleStatusEffect?.(s.id))
    }))
  };
}

function moreSector(actor, token) {
  const items = [
    { label: "Лист", gi: "open-book", tip: "Открыть лист", ...closeAfter(() => actor.sheet.render(true)) },
    { label: "Цель", gi: "targeted", on: token.isTargeted, tip: "Отметить/снять цель", ...keepOpen(() => token.setTarget(!token.isTargeted, { releaseOthers: false })) },
    { label: "В бой", gi: "crossed-swords", on: token.inCombat, tip: "Добавить в бой / убрать", ...keepOpen(() => token.document.toggleCombatant()) },
    { label: "Меню Foundry", gi: "settings-knobs", tip: "Стандартное меню токена (Shift+ПКМ)", ...closeAfter(() => { BYPASS = true; token.layer.hud.bind(token); }) }
  ];
  if (game.user.isGM || tokenVariants(actor).length) items.splice(2, 0, { label: "Облик", gi: "duality-mask", tip: "Сменить облик токена", ...closeAfter(() => showVariantPalette(token.document)) });
  if (game.user.isGM) items.splice(items.length - 1, 0, { label: token.document.hidden ? "Показать" : "Скрыть", gi: "invisible", on: token.document.hidden, tip: "Видимость токена для игроков", ...keepOpen(() => token.document.update({ hidden: !token.document.hidden })) });
  return { key: "more", label: "Ещё", gi: "settings-knobs", hint: "Лист, цель, облик, бой, стандартное меню Foundry (Shift+ПКМ).", items };
}

function shipSectors(actor, token) {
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
      tip: `${esc(g.name)} · ${esc(g.arcLabel)}<br>S${g.strength} · ${esc(g.damage)} · крит ${g.crit} · ${g.range} ПЕ (макс. ${(Number(g.range) || 0) * 2} ПЕ)${g.down ? "<br>УЗЕЛ НЕ РАБОТАЕТ" : ""}`,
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
  sectors.push(moreSector(actor, token));
  return sectors;
}

/* ── Геометрия и разметка колеса ──────────────────────────────────────── */
const rad = a => (a - 90) * Math.PI / 180;
const pt = (r, a) => [r * Math.cos(rad(a)), r * Math.sin(rad(a))];
function arcPath(a0, a1, r0, r1) {
  const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${x0},${y0} A${r1},${r1} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 0 ${x3},${y3} Z`;
}

function wheelTheme(actor) {
  if (actor.type === "ship") return isNightShip(actor) ? "theme-night" : "theme-ship";
  if (actor.type === "vehicle") return "theme-veh";
  if (nightTabFor(actor)) return "theme-night";
  if (actor.system?.alignment === "loyalist") return "theme-loyal";
  return "";
}

function hubResourcePill(actor) {
  if (actor.type === "ship") {
    const d = shipHudData(actor);
    if (isNightShip(actor)) return `<span class="aw-pill night"><i class="wh-gi gi-moon"></i>Ужас ${voidTerror(actor)}/5</span>`;
    return `<span class="aw-pill ${d.vsDown ? "bad" : ""}"><i class="wh-gi gi-energy-shield"></i>Щиты ${d.vsNow}/${d.vsBase}</span>`;
  }
  if (actor.type === "vehicle") {
    const vd = actor.system?.derived || {};
    return `<span class="aw-pill"><i class="wh-gi gi-speedometer"></i>SPD ${vd.effSpd ?? 0} · ${vd.movement?.fullMove ?? 0} м</span>`;
  }
  if (nightTabFor(actor)) {
    const st = sceneState();
    return `<span class="aw-pill night"><i class="wh-gi gi-moon"></i>Ужас ${st.terror}</span>`;
  }
  const fMax = Number(actor.system?.fate?.max) || 0;
  if (fMax > 0) {
    const fVal = Number(actor.system?.fate?.value) || 0;
    const lbl = actor.system?.alignment === "loyalist" ? "Судьба" : "Бесч.";
    return `<span class="aw-pill"><i class="wh-gi gi-sparkles"></i>${lbl} ${fVal}/${fMax}</span>`;
  }
  return "";
}

function wheelHtml() {
  const { sectors, actor } = W;
  const n = sectors.length, step = 360 / n, gap = 2.0;
  const S = R_OUT + 28;
  const segs = sectors.map((s, i) => {
    const a0 = i * step - step / 2 + gap / 2, a1 = (i + 1) * step - step / 2 - gap / 2, mid = i * step;
    const [ix, iy] = pt((R_IN + R_OUT) / 2, mid);
    const empty = !s.items?.length;
    return `<g class="aw-seg seg-${esc(s.key)} ${W.active === i ? "on" : ""} ${empty ? "empty" : ""}" data-seg="${i}">
      <path d="${arcPath(a0, a1, R_IN, R_OUT)}"/>
      <foreignObject x="${ix - 43}" y="${iy - 25}" width="86" height="50"><div xmlns="http://www.w3.org/1999/xhtml" class="aw-seg-in"><i class="wh-gi gi-${s.gi}"></i><span>${esc(s.label)}</span></div></foreignObject>
    </g>`;
  }).join("");

  const isShip = actor.type === "ship", isVeh = actor.type === "vehicle";
  const curHp = isShip ? Number(actor.system.hullIntegrity?.value ?? 0) : isVeh ? Number(actor.system.structure?.value ?? 0) : Number(actor.system.wounds?.value ?? 0);
  const maxHp = isShip ? Number(actor.system.derived?.hullIntegrityMax ?? actor.system.hullIntegrity?.max ?? 0) : isVeh ? Number(actor.system.structure?.max ?? 0) : Number(actor.system.wounds?.max ?? 0);
  const hpPct = maxHp > 0 ? Math.max(0, Math.min(100, Math.round(curHp / maxHp * 100))) : 0;
  const hpState = hpPct <= 33 ? "bad" : hpPct <= 66 ? "warn" : "ok";
  const ringR = R_IN - 4;
  const circ = 2 * Math.PI * ringR;
  const dashOff = (circ * (1 - hpPct / 100)).toFixed(1);
  const hpLbl = isShip ? "Корпус" : isVeh ? "Стр." : "Раны";

  const cb = getCombatantForActor(actor);
  let budgetHtml = "";
  if (cb && !isShip && !isVeh) {
    const b = getTurnBudget(cb);
    const apDots = Array.from({ length: Math.max(1, b.apMax) }, (_, i) => `<i class="aw-ap ${i < b.ap ? "on" : ""}"></i>`).join("");
    const rDots = Array.from({ length: Math.max(1, b.reactMax) }, (_, i) => `<i class="aw-re ${i < b.react ? "on" : ""}"></i>`).join("");
    budgetHtml = `<div class="aw-hub-ap" data-tooltip="ОД: ${b.ap}/${b.apMax} · Реакции: ${b.react}/${b.reactMax}">${apDots}<span class="aw-ap-sep">·</span>${rDots}</div>`;
  }

  return `<div class="aw-shell">
    <svg class="aw-svg" viewBox="${-S} ${-S} ${2 * S} ${2 * S}" width="${2 * S}" height="${2 * S}">
      <circle class="aw-halo-outer" r="${R_OUT + 12}"/>
      <circle class="aw-halo" r="${R_OUT + 4}"/>
      ${segs}
      <circle class="aw-hub" r="${R_IN - 5}"/>
      <circle class="aw-hub-track" r="${ringR}"/>
      <circle class="aw-hub-hp ${hpState}" r="${ringR}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOff}" transform="rotate(-90)"/>
    </svg>
    <div class="aw-hubin">
      <b>${esc(shortName(W.token.name, 16))}</b>
      <small>${hpLbl} ${curHp}/${maxHp}</small>
      ${budgetHtml}
      ${hubResourcePill(actor)}
      <span class="aw-hubbtns">
        <button type="button" class="aw-pin ${PINNED ? "on" : ""}" data-tooltip="Закрепить колесо" aria-label="Закрепить"><i class="wh-gi gi-pin"></i></button>
        <button type="button" class="aw-sheet" data-tooltip="Открыть лист персонажа" aria-label="Лист"><i class="wh-gi gi-open-book"></i></button>
        <button type="button" class="aw-close" data-tooltip="Закрыть (Esc)" aria-label="Закрыть"><i class="wh-gi gi-cancel"></i></button>
      </span>
    </div>
    <div class="aw-subs"></div>
  </div>`;
}

function targetPillHtml() {
  const selfKey = W?.actor?.uuid || W?.actor?.id;
  const tgt = [...(game.user?.targets ?? [])].find(t => t !== W?.token && (t?.actor?.uuid || t?.actor?.id) !== selfKey);
  if (!tgt) return "";
  let distStr = "";
  if (W?.token?.center && tgt.center && canvas?.grid?.measurePath) {
    try {
      const d = canvas.grid.measurePath([W.token.center, tgt.center])?.distance;
      if (Number.isFinite(d)) distStr = ` · ${Math.round(d)} м`;
    } catch (e) {}
  }
  return `<span class="aw-tgt-pill" data-tooltip="Текущая цель атаки (Shift+Клик или ⚡ ударит сразу)"><i class="fa-solid fa-crosshairs"></i><b>${esc(shortName(tgt.name, 16))}</b>${distStr}<button type="button" class="aw-tgt-clr" data-tooltip="Сбросить цель">×</button></span>`;
}

function chipHtml(it, k) {
  const arcBadge = it.arcAbbr ? `<span class="aw-arc aw-arc-${esc(it.arc || "none")}">${esc(it.arcAbbr)}</span>` : "";
  const costBadge = it.cost ? `<span class="aw-cost aw-cost-${it.cost === "ПД" ? "full" : it.cost === "Реакц" ? "react" : it.cost === "Своб" ? "free" : "half"}">${esc(it.cost)}</span>` : "";
  const hotkey = k < 9 ? `<kbd class="aw-key">${k + 1}</kbd>` : "";
  const qBtn = it.quickRun ? `<button type="button" class="aw-qatk" data-qsub="${k}" data-tooltip="⚡ Быстрая атака по текущей цели без диалога" aria-label="Быстрая атака: ${esc(it.label)}" style="min-height:0;padding:0;margin:0;"><i class="fa-solid fa-bolt"></i></button>` : "";
  return `<div class="aw-sub in-panel ${it.compact ? "compact" : ""} ${it.on ? "on" : ""} ${it.off ? "off" : ""}" data-sub="${k}">
    <button type="button" class="aw-sub-main" data-sub="${k}" aria-label="${esc(it.label)}" style="display:flex;flex:1 1 auto;min-width:0;width:auto;height:auto;min-height:0;align-items:center;gap:inherit;background:transparent;border:0;padding:0;margin:0;color:inherit;font:inherit;text-align:inherit;cursor:inherit;box-shadow:none;">
      <span class="aw-ic">${it.img ? `<img src="${esc(it.img)}" alt=""/>` : `<i class="wh-gi gi-${it.gi || "cog"}"></i>`}</span>
      <span class="aw-t"><b>${esc(it.label)}</b>${(it.sub || arcBadge) ? `<span class="aw-meta">${arcBadge}${it.sub ? `<em>${esc(it.sub)}</em>` : ""}</span>` : ""}</span>
    </button>
    ${qBtn}${costBadge}${hotkey}${it.on ? `<i class="aw-dot"></i>` : ""}
  </div>`;
}

function subsHtml(i) {
  const s = W.sectors[i]; if (!s?.items?.length) return "";
  const n = s.items.length;
  const hasGroups = s.items.some(it => it.group);
  const cols = (!hasGroups && n > 10) ? 3 : 2;
  let bodyHtml = "";
  if (hasGroups) {
    const groups = new Map();
    s.items.forEach((it, idx) => {
      const g = it.group || "Прочее";
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push({ it, idx });
    });
    bodyHtml = [...groups.entries()].map(([gName, list]) => {
      const isMiniRow = list.every(x => x.it.compact);
      return `<div class="aw-grp">
        <div class="aw-grp-h">${esc(gName)}</div>
        <div class="aw-panel-grid ${isMiniRow ? "mini3" : ""}" style="--cols:${isMiniRow ? 3 : 2}">${list.map(({ it, idx }) => chipHtml(it, idx)).join("")}</div>
      </div>`;
    }).join("");
  } else {
    bodyHtml = `<div class="aw-panel-grid" style="--cols:${cols}">${s.items.map((it, k) => chipHtml(it, k)).join("")}</div>`;
  }
  const initSide = preferredWheelSide(i, W.sectors.length);
  return `<div class="aw-panel ${initSide}" data-side="${initSide}">
    <div class="aw-panel-head">
      <div class="aw-panel-h"><i class="wh-gi gi-${s.gi}"></i>${esc(s.label)}</div>
      ${targetPillHtml()}
    </div>
    <div class="aw-panel-body">${bodyHtml}</div>
    <div class="aw-panel-foot">${infoText()}</div>
  </div>`;
}

function preferredWheelSide(segIndex, totalSectors) {
  const n = Math.max(1, Number(totalSectors) || 1);
  const idx = ((Number(segIndex) || 0) % n + n) % n;
  const mid = ((idx * 360 / n) % 360 + 360) % 360;
  if (mid <= 28 || mid >= 332) return "top";
  if (mid >= 152 && mid <= 208) return "bottom";
  return mid < 180 ? "right" : "left";
}

/* ── Секторы обстрела и радиус атаки корабля (Книга Пустоты v.2, стр. 137) ── */
const ARC_STYLE = {
  prow:   { color: 0xffbf52, label: "Нос" },
  dorsal: { color: 0xb07cff, label: "Надпалубное" },
  port:   { color: 0xff5a5a, label: "Левый борт" },
  star:   { color: 0x56d8ff, label: "Правый борт" },
  keel:   { color: 0x6dffb0, label: "Киль" }
};

export function shipArcAngles(actor, arcKey, wType = "") {
  const st = String(actor?.system?.shipType || "");
  const isEscort = st === "transport" || st === "raider" || st === "frigate";
  const prowWide = !isEscort && wType !== "nova" && (wType !== "torpedo" || st === "battleship");
  switch (arcKey) {
    case "prow":   return prowWide ? [-135, 135] : [-45, 45];
    case "port":   return [-135, -45];
    case "star":   return [45, 135];
    case "dorsal": return [-135, 135];
    case "keel":   return [-180, 180];
    default:       return null;
  }
}

function drawDashedArc(g, radius, a0, a1, color, width = 2, alpha = 0.7, dashPx = 14, gapPx = 10) {
  if (radius <= 0) return;
  const dashA = dashPx / radius, gapA = gapPx / radius, stepA = dashA + gapA;
  g.lineStyle(width, color, alpha);
  for (let a = a0; a < a1; a += stepA) {
    const end = Math.min(a1, a + dashA);
    g.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
    g.arc(0, 0, radius, a, end);
  }
}

function drawAnnularSector(g, rIn, rOut, a0, a1, fullCircle) {
  if (fullCircle) {
    g.drawCircle(0, 0, rOut);
    if (rIn > 0) g.beginHole().drawCircle(0, 0, rIn).endHole();
    return;
  }
  const ix0 = Math.cos(a0) * rIn, iy0 = Math.sin(a0) * rIn;
  const ox0 = Math.cos(a0) * rOut, oy0 = Math.sin(a0) * rOut;
  const ix1 = Math.cos(a1) * rIn, iy1 = Math.sin(a1) * rIn;
  g.moveTo(ix0, iy0);
  g.lineTo(ox0, oy0);
  g.arc(0, 0, rOut, a0, a1, false);
  g.lineTo(ix1, iy1);
  g.arc(0, 0, rIn, a1, a0, true);
  g.closePath();
}

function makeLabel(text, color, fontSize) {
  const t = new PIXI.Text(text, {
    fontFamily: "Bahnschrift, Arial", fontWeight: "700", fontSize,
    fill: color, stroke: 0x05070c, strokeThickness: 4, align: "center"
  });
  t.anchor.set(0.5);
  return t;
}

function buildArcsContainer(token, items, focusItem = null) {
  if (!canvas?.ready || !token?.center) return null;
  const d = canvas.dimensions;
  const units = String(canvas.scene?.grid?.units || "").trim();
  const isVU = /пе|vu|void/i.test(units);
  const vuPx = isVU ? (d.size / (d.distance || 1)) : d.size;
  const hullR = Math.max(token.w, token.h) * 0.45;
  const rot = Number(token.document?.rotation) || 0;
  const rotRad = (rot - 90) * Math.PI / 180;
  const actor = token.actor;
  const fontSize = Math.max(14, Math.min(26, Math.round(d.size * 0.2)));

  const root = new PIXI.Container();
  root.position.set(token.center.x, token.center.y);
  root.eventMode = "none";

  const nose = new PIXI.Graphics();
  const nr = hullR + 10;
  nose.lineStyle(2, 0xe6c983, 0.85).beginFill(0xe6c983, 0.85);
  nose.moveTo(Math.cos(rotRad) * (nr + 12), Math.sin(rotRad) * (nr + 12));
  nose.lineTo(Math.cos(rotRad - 0.16) * nr, Math.sin(rotRad - 0.16) * nr);
  nose.lineTo(Math.cos(rotRad + 0.16) * nr, Math.sin(rotRad + 0.16) * nr);
  nose.closePath().endFill();
  root.addChild(nose);

  if (focusItem?.arc && ARC_STYLE[focusItem.arc]) {
    const style = ARC_STYLE[focusItem.arc];
    const bounds = shipArcAngles(actor, focusItem.arc, focusItem.wType || "");
    if (!bounds) { root.destroy({ children: true }); return null; }
    const [deg0, deg1] = bounds;
    const fullCircle = (deg1 - deg0) >= 360;
    const a0 = (rot + deg0 - 90) * Math.PI / 180;
    const a1 = (rot + deg1 - 90) * Math.PI / 180;
    const midA = fullCircle ? rotRad : (a0 + a1) / 2;
    const rng = Number(focusItem.range) || 0;
    const rStd = rng > 0 ? hullR + rng * vuPx : hullR + Math.max(token.w, token.h) * 2.2;
    const rShort = rng > 0 ? hullR + (rng / 2) * vuPx : hullR + (rStd - hullR) * 0.5;
    const rLong = rng > 0 ? hullR + (rng * 2) * vuPx : 0;

    const g = new PIXI.Graphics();
    if (rLong > rStd) {
      g.lineStyle(0).beginFill(style.color, 0.045);
      drawAnnularSector(g, rStd, rLong, a0, a1, fullCircle);
      g.endFill();
      drawDashedArc(g, rLong, a0, a1, style.color, 1.8, 0.55, 16, 12);
    }
    g.lineStyle(0).beginFill(style.color, 0.11);
    drawAnnularSector(g, rShort, rStd, a0, a1, fullCircle);
    g.endFill();
    g.lineStyle(0).beginFill(style.color, 0.19);
    drawAnnularSector(g, hullR, rShort, a0, a1, fullCircle);
    g.endFill();

    g.lineStyle(2.5, style.color, 0.95);
    if (fullCircle) {
      g.drawCircle(0, 0, rStd);
    } else {
      const outerR = rLong > rStd ? rLong : rStd;
      g.lineStyle(2.2, style.color, 0.85);
      g.moveTo(Math.cos(a0) * hullR, Math.sin(a0) * hullR);
      g.lineTo(Math.cos(a0) * outerR, Math.sin(a0) * outerR);
      g.moveTo(Math.cos(a1) * hullR, Math.sin(a1) * hullR);
      g.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      g.lineStyle(2.8, style.color, 0.98);
      g.moveTo(Math.cos(a0) * rStd, Math.sin(a0) * rStd);
      g.arc(0, 0, rStd, a0, a1, false);
      g.lineStyle(1.4, style.color, 0.55);
      g.moveTo(Math.cos(a0) * hullR, Math.sin(a0) * hullR);
      g.arc(0, 0, hullR, a0, a1, false);
    }
    drawDashedArc(g, rShort, a0, a1, 0x9dffc9, 1.8, 0.85, 10, 8);
    root.addChild(g);

    const unitNote = isVU ? "ПЕ" : "ПЕ*";
    if (rng > 0) {
      const tShort = makeLabel(`½ · ${rng / 2} ${unitNote} (+10)`, 0x9dffc9, Math.max(12, fontSize - 2));
      tShort.position.set(Math.cos(midA) * rShort, Math.sin(midA) * rShort);
      root.addChild(tShort);
      const tStd = makeLabel(`${style.label} · ${rng} ${unitNote} (0)`, style.color, fontSize);
      tStd.position.set(Math.cos(midA) * (rStd + 16), Math.sin(midA) * (rStd + 16));
      root.addChild(tStd);
      if (rLong > rStd) {
        const tLong = makeLabel(`макс. ${rng * 2} ${unitNote} (−10)`, 0xffb4a2, Math.max(12, fontSize - 2));
        tLong.position.set(Math.cos(midA) * (rLong + 16), Math.sin(midA) * (rLong + 16));
        root.addChild(tLong);
      }
    } else {
      const tStd = makeLabel(style.label, style.color, fontSize);
      tStd.position.set(Math.cos(midA) * (rStd - 20), Math.sin(midA) * (rStd - 20));
      root.addChild(tStd);
    }

    if (rng > 0 && canvas.tokens?.placeables) {
      const a = token.center;
      const tg = new PIXI.Graphics();
      root.addChild(tg);
      for (const other of canvas.tokens.placeables) {
        if (!other.visible || other === token || other.actor?.type !== "ship" || !other.center) continue;
        const b = other.center;
        const dx = b.x - a.x, dy = b.y - a.y;
        const pxDist = Math.hypot(dx, dy);
        const vuDist = Math.max(0, (pxDist - hullR) / vuPx);
        const bearing = Math.atan2(dx, -dy) * 180 / Math.PI;
        const rel = ((bearing - rot + 540) % 360) - 180;
        const inArc = fullCircle || (rel >= deg0 && rel <= deg1);
        if (!inArc || vuDist > rng * 2 + 0.25) continue;
        const mod = vuDist <= rng / 2 ? "+10" : vuDist <= rng ? "0" : "−10";
        const col = vuDist <= rng / 2 ? 0x6dffb0 : vuDist <= rng ? 0xffd25a : 0xff7a6b;
        const tr = Math.max(other.w, other.h) * 0.54;
        tg.lineStyle(2.5, col, 0.95).drawCircle(dx, dy, tr);
        const tag = makeLabel(`${Math.round(vuDist * 10) / 10} ПЕ · ${mod}`, col, Math.max(12, fontSize - 2));
        tag.position.set(dx, dy - tr - 12);
        root.addChild(tag);
      }
    }
    return root;
  }

  const byArc = new Map();
  for (const it of items) {
    if (!it.arc || !ARC_STYLE[it.arc] || it.off) continue;
    const key = it.arc;
    const e = byArc.get(key) || { n: 0, range: 0, wType: it.wType || "" };
    e.n++;
    e.range = Math.max(e.range, Number(it.range) || 0);
    byArc.set(key, e);
  }
  if (!byArc.size) { root.destroy({ children: true }); return null; }

  const order = ["keel", "dorsal", "port", "star", "prow"];
  for (const key of order) {
    const e = byArc.get(key); if (!e) continue;
    const style = ARC_STYLE[key];
    const bounds = shipArcAngles(actor, key, e.wType);
    if (!bounds) continue;
    const [deg0, deg1] = bounds;
    const fullCircle = (deg1 - deg0) >= 360;
    const a0 = (rot + deg0 - 90) * Math.PI / 180;
    const a1 = (rot + deg1 - 90) * Math.PI / 180;
    const midA = fullCircle ? rotRad + Math.PI : (a0 + a1) / 2;
    const R = e.range > 0 ? hullR + e.range * vuPx : hullR + Math.max(token.w, token.h) * (key === "keel" ? 1.3 : key === "dorsal" ? 1.55 : 1.8);

    const g = new PIXI.Graphics();
    g.lineStyle(2, style.color, 0.78).beginFill(style.color, 0.085);
    drawAnnularSector(g, hullR, R, a0, a1, fullCircle);
    g.endFill();
    root.addChild(g);

    const lr = Math.min(R - 18, Math.max(hullR + 36, R * 0.74));
    const lbl = `${style.label}${e.n > 1 ? ` ×${e.n}` : ""}${e.range ? ` · ${e.range} ПЕ` : ""}`;
    const t = makeLabel(lbl, style.color, fontSize);
    t.position.set(Math.cos(midA) * lr, Math.sin(midA) * lr);
    root.addChild(t);
  }
  return root;
}

function clearArcs() { if (ARCS) { ARCS.destroy({ children: true }); ARCS = null; } }

function syncArcs(focusItem = null) {
  if (!W) return clearArcs();
  const s = W.sectors[W.active];
  if (W.actor.type !== "ship" || s?.key !== "fire") return clearArcs();
  clearArcs();
  const c = buildArcsContainer(W.token, s.items, focusItem);
  if (c) { (canvas.controls || canvas.stage).addChild(c); ARCS = c; }
}

export function showShipWeaponArc(token, weaponItem) {
  if (AIM_ARCS) { AIM_ARCS.destroy({ children: true }); AIM_ARCS = null; }
  if (!token || !weaponItem || !canvas?.ready) return () => {};
  const wp = effectiveWeapon(weaponItem.system);
  const itemDesc = {
    arc: weaponItem.system?.weapon?.arc || "",
    wType: wp.wType || "",
    range: Number(wp.range) || 0,
    label: weaponItem.name
  };
  const c = buildArcsContainer(token, [itemDesc], itemDesc);
  if (c) { (canvas.controls || canvas.stage).addChild(c); AIM_ARCS = c; }
  return () => {
    if (AIM_ARCS) { AIM_ARCS.destroy({ children: true }); AIM_ARCS = null; }
  };
}

/* Строка-подсказка под колесом */
function infoText(it) {
  if (!it) { const s = W.sectors[W.active]; return s ? `<b>${esc(s.label)}</b><span>${esc(s.hint || "Наведите на действие или нажмите 1–9. Клик — выполнить.")}</span>` : ""; }
  const tip = String(it.tip || "").replace(/<br\s*\/?>/gi, " · ").replace(/<[^>]+>/g, "");
  return `<b>${esc(it.label)}${it.sub ? ` · ${esc(it.sub)}` : ""}</b><span>${esc(tip)}${it.on ? " · ВКЛ" : ""}${it.off ? " · недоступно" : ""}</span>`;
}

/* ── Жизненный цикл ───────────────────────────────────────────────────── */
let PINNED = (() => { try { return localStorage.getItem("wh-aw-pinned") === "1"; } catch (e) { return false; } })();

function clampPanelToViewport() {
  if (!W?.el) return;
  const panel = W.el.querySelector(".aw-panel");
  if (!panel) return;
  const sb = document.getElementById("sidebar");
  const sbRect = sb?.getBoundingClientRect?.();
  const maxRight = Math.min(innerWidth - 10, (sbRect && sbRect.left > innerWidth * 0.45 ? sbRect.left : innerWidth) - 10);
  const minLeft = 56;
  const margin = 12;
  const wheelX = W.screenX ?? (innerWidth / 2);
  const wheelY = W.screenY ?? (innerHeight / 2);
  const segIndex = W.active ?? 0;
  const totalSectors = W.sectors?.length || 1;
  const initSide = preferredWheelSide(segIndex, totalSectors);

  panel.classList.remove("top", "bottom", "left", "right");
  panel.classList.add(initSide);
  let rect = panel.getBoundingClientRect();
  let pos = computeWheelPanelPlacement({
    segIndex, totalSectors, wheelX, wheelY,
    panelW: rect.width, panelH: rect.height,
    viewportW: innerWidth, viewportH: innerHeight,
    maxRight, minLeft, margin, rOut: R_OUT, gap: WHEEL_PANEL_GAP
  });

  // Если панель переключилась между вертикальным (top/bottom) и боковым (left/right)
  // режимом, её ограничение max-height меняется — перемеряем и пересчитываем координаты.
  const orientChanged = ((initSide === "top" || initSide === "bottom") !== (pos.side === "top" || pos.side === "bottom"));
  if (orientChanged) {
    panel.classList.remove("top", "bottom", "left", "right");
    panel.classList.add(pos.side);
    rect = panel.getBoundingClientRect();
    pos = computeWheelPanelPlacement({
      segIndex, totalSectors, wheelX, wheelY,
      panelW: rect.width, panelH: rect.height,
      viewportW: innerWidth, viewportH: innerHeight,
      maxRight, minLeft, margin, rOut: R_OUT, gap: WHEEL_PANEL_GAP
    });
  }

  panel.classList.remove("top", "bottom", "left", "right");
  panel.classList.add(pos.side);
  panel.dataset.side = pos.side;
  panel.style.left = `${pos.left}px`;
  panel.style.top = `${pos.top}px`;
  W.panelSide = pos.side;
}

function position() {
  if (!W?.el) return;
  let x = innerWidth / 2, y = innerHeight / 2;
  if (canvas?.ready && canvas.stage && W.token?.center) {
    const p = canvas.stage.worldTransform.apply(W.token.center);
    const b = getCanvasRect();
    const mx = R_OUT + 48;
    const my = Math.min(Math.round(innerHeight * 0.3), Math.max(R_OUT + 64, 230));
    x = Math.min(innerWidth - mx, Math.max(mx, b.left + p.x));
    y = Math.min(innerHeight - my, Math.max(my, b.top + p.y));
  }
  W.screenX = x;
  W.screenY = y;
  W.el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  clampPanelToViewport();
}

function schedulePosition() {
  if (!W?.el || _panRaf) return;
  _panRaf = requestAnimationFrame(() => { _panRaf = 0; position(); });
}

function render() {
  if (!W) return;
  W.sectors = W.actor.type === "ship" ? shipSectors(W.actor, W.token)
    : W.actor.type === "vehicle" ? vehicleSectors(W.actor, W.token)
    : charSectors(W.actor, W.token);
  const th = wheelTheme(W.actor);
  W.el.className = `wh-aw ${th} ${PINNED ? "pinned" : ""}`.trim();
  W.el.innerHTML = wheelHtml();
  position();
  requestAnimationFrame(() => syncArcs());
  if (W.active != null) {
    if (W.active >= W.sectors.length) W.active = 0;
    W.el.querySelector(".aw-subs").innerHTML = subsHtml(W.active);
    clampPanelToViewport();
  }
}

function cancelPendingSeg() {
  if (!W) return;
  if (W.pendingTimer) { clearTimeout(W.pendingTimer); W.pendingTimer = null; }
  W.pendingSeg = null;
}

function setActive(i, force = false) {
  if (!W || (W.active === i && !force)) return;
  cancelPendingSeg();
  W.active = i;
  W.focusSub = null;
  W.el.querySelectorAll(".aw-seg").forEach(g => g.classList.toggle("on", Number(g.dataset.seg) === i));
  W.el.querySelector(".aw-subs").innerHTML = subsHtml(i);
  clampPanelToViewport();
  syncArcs();
}

async function runSubAction(subIdx, { quick = false } = {}) {
  if (!W) return;
  const it = W.sectors[W.active]?.items?.[subIdx];
  if (!it || it.off) return;
  const fn = (quick && it.quickRun) ? it.quickRun : it.run;
  const close = it.close && !PINNED;
  if (close) closeWheel();
  try { await fn(); } catch (e) { console.error("Колесо действий:", e); }
  if (!close && W) { const a = W.active; render(); setActive(a, true); }
}

let _openTimer = null;
export function closeWheel() {
  if (_openTimer) { clearTimeout(_openTimer); _openTimer = null; }
  if (!W) return;
  cancelPendingSeg();
  if (_panRaf) { cancelAnimationFrame(_panRaf); _panRaf = 0; }
  W.el.remove(); W = null; clearArcs();
  document.removeEventListener("pointerdown", onOutside, true);
  document.removeEventListener("keydown", onKey, true);
}
function onOutside(ev) {
  if (!W || W.el.contains(ev.target) || PINNED) return;
  if (ev.target.closest?.(".application, .window-app, #tooltip, .tooltip")) return;
  closeWheel();
}
function onKey(ev) {
  if (!W) return;
  if (ev.key === "Escape") {
    if (ev.defaultPrevented) return;
    const active = document.activeElement;
    if (active && (active.matches?.("input, textarea, select, [contenteditable]") || active.closest?.("[contenteditable]"))) return;
    if (document.getElementById("wh-select-popup")?.classList.contains("is-open")) return;
    if (document.querySelector("dialog[open], .application.dialog, .app.dialog, .dialog.window-app, [role='dialog']:not(#wh-action-wheel), [role='alertdialog'], #context-menu")) return;
    ev.preventDefault();
    ev.stopPropagation();
    closeWheel();
    return;
  }
  // Горячие клавиши 1–9 (и Shift+1–9 для переключения секторов через физический ev.code Digit1..9)
  const dm = /^(?:Digit|Numpad)([1-9])$/.exec(ev.code || "") || /^([1-9])$/.exec(ev.key || "");
  if (dm && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
    const active = document.activeElement;
    const tag = active?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active?.isContentEditable || active?.closest?.("[contenteditable]")) return;
    const idx = Number(dm[1]) - 1;
    if (ev.shiftKey) {
      if (idx < W.sectors.length) { ev.preventDefault(); ev.stopPropagation(); setActive(idx); }
    } else if (W.active != null && W.sectors[W.active]?.items?.[idx]) {
      ev.preventDefault(); ev.stopPropagation(); runSubAction(idx);
    }
  }
}

export function openWheel(token) {
  if (W?.token === token) { closeWheel(); return; }
  closeWheel();
  _canvasRect = null;
  const el = document.createElement("div");
  el.id = "wh-action-wheel"; el.className = "wh-aw";
  document.body.appendChild(el);
  W = {
    el, token, actor: token.actor, active: null, focusSub: null, sectors: [],
    panelSide: null, lastSegPtr: null, prevPtr: null, curPtr: null,
    pendingSeg: null, pendingTimer: null, opened: Date.now()
  };
  render();
  const firstFull = W.sectors.findIndex(s => s.items?.length);
  if (firstFull >= 0) setActive(firstFull);
  el.addEventListener("pointermove", ev => {
    if (!W) return;
    W.prevPtr = W.curPtr;
    W.curPtr = { x: ev.clientX, y: ev.clientY };
    if (ev.target.closest?.(".aw-panel")) {
      cancelPendingSeg();
      return;
    }
    const g = ev.target.closest?.(".aw-seg");
    if (!g) return;
    const idx = Number(g.dataset.seg);
    if (idx === W.active) {
      W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
      cancelPendingSeg();
      return;
    }
    if (W.pendingSeg === idx) {
      const panel = W.el.querySelector(".aw-panel");
      const inCone = panel && isPointInSafeTriangle(
        ev.clientX, ev.clientY, W.lastSegPtr, panel.getBoundingClientRect(), W.panelSide,
        { prev: W.prevPtr }
      );
      if (!inCone) {
        cancelPendingSeg();
        W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
        setActive(idx);
      }
    }
  });
  el.addEventListener("pointerover", ev => {
    if (!W) return;
    if (ev.target.closest?.(".aw-panel")) cancelPendingSeg();
    const g = ev.target.closest?.(".aw-seg");
    if (g) {
      const idx = Number(g.dataset.seg);
      if (idx === W.active) {
        cancelPendingSeg();
        W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
        return;
      }
      const panel = W.el.querySelector(".aw-panel");
      const inCone = panel && W.panelSide && W.lastSegPtr && isPointInSafeTriangle(
        ev.clientX, ev.clientY, W.lastSegPtr, panel.getBoundingClientRect(), W.panelSide,
        { prev: W.curPtr || W.prevPtr }
      );
      if (inCone) {
        if (W.pendingSeg !== idx) {
          cancelPendingSeg();
          W.pendingSeg = idx;
          W.pendingTimer = setTimeout(() => {
            if (!W || W.pendingSeg !== idx) return;
            W.pendingTimer = null;
            W.pendingSeg = null;
            if (W.curPtr) W.lastSegPtr = { ...W.curPtr };
            setActive(idx);
          }, 180);
        }
        return;
      }
      cancelPendingSeg();
      W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
      setActive(idx);
      return;
    }
    const b = ev.target.closest?.(".aw-sub");
    const subIdx = b ? Number(b.dataset.sub) : null;
    if (subIdx === W.focusSub) return;
    W.focusSub = subIdx;
    const foot = W?.el.querySelector(".aw-panel-foot");
    const it = subIdx != null ? W.sectors[W.active]?.items?.[subIdx] : null;
    if (foot) foot.innerHTML = infoText(it);
    if (W?.sectors[W.active]?.key === "fire") syncArcs(it);
  });
  el.addEventListener("click", async ev => {
    const seg = ev.target.closest(".aw-seg");
    if (seg && W) {
      cancelPendingSeg();
      W.lastSegPtr = { x: ev.clientX, y: ev.clientY };
      setActive(Number(seg.dataset.seg));
      return;
    }
    if (ev.target.closest(".aw-pin")) {
      PINNED = !PINNED; try { localStorage.setItem("wh-aw-pinned", PINNED ? "1" : "0"); } catch (e) { /* приватный режим */ }
      W.el.classList.toggle("pinned", PINNED); W.el.querySelector(".aw-pin")?.classList.toggle("on", PINNED); return;
    }
    if (ev.target.closest(".aw-sheet")) { const a = W?.actor; if (!PINNED) closeWheel(); a?.sheet?.render(true); return; }
    if (ev.target.closest(".aw-close")) { closeWheel(); return; }
    if (ev.target.closest(".aw-tgt-clr")) {
      game.user.targets.forEach(t => t.setTarget(false, { releaseOthers: false, groupSelection: true }));
      const a = W?.active; if (W) { render(); if (a != null) setActive(a, true); }
      return;
    }
    const q = ev.target.closest(".aw-qatk");
    if (q && W) {
      ev.preventDefault(); ev.stopPropagation();
      await runSubAction(Number(q.dataset.qsub), { quick: true });
      return;
    }
    const b = ev.target.closest(".aw-sub"); if (!b || !W) return;
    await runSubAction(Number(b.dataset.sub), { quick: ev.shiftKey });
  });
  el.addEventListener("contextmenu", ev => ev.preventDefault());
  _openTimer = setTimeout(() => {
    _openTimer = null;
    if (!W) return;
    document.addEventListener("pointerdown", onOutside, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
}

function useWheel(token) {
  if (BYPASS) return false;
  try { if (!game.settings.get(SYS, "actionWheel")) return false; } catch (e) { return false; }
  if (game.keyboard?.isModifierActive?.("Shift")) return false;
  const a = token?.actor;
  return !!a && a.isOwner && (CHAR_TYPES.has(a.type) || a.type === "ship" || a.type === "vehicle");
}

export function registerActionWheel() {
  game.settings.register(SYS, "actionWheel", {
    name: "Колесо действий вместо меню токена",
    hint: "ПКМ по токену персонажа, корабля или техники открывает полупрозрачное радиальное колесо действий. Стандартное меню Foundry — Shift+ПКМ или «Ещё → Меню Foundry».",
    scope: "client", config: true, type: Boolean, default: true
  });
  const C = CONFIG.Token?.hudClass ?? foundry.applications?.hud?.TokenHUD;
  if (!C || C.prototype._whWheel) return;
  const orig = C.prototype.bind;
  C.prototype.bind = async function (object, ...rest) {
    if (useWheel(object)) {
      try { await this.close?.(); } catch (e) { /* ignore */ }
      openWheel(object);
      return this;
    }
    BYPASS = false;
    return await orig.call(this, object, ...rest);
  };
  C.prototype._whWheel = true;
  Hooks.on("canvasPan", () => schedulePosition());
  Hooks.on("canvasTearDown", () => {
    closeWheel(); clearRange();
    if (AIM_ARCS) { AIM_ARCS.destroy({ children: true }); AIM_ARCS = null; }
  });
  Hooks.on("deleteToken", doc => { if (W?.token?.document === doc) closeWheel(); });
  Hooks.on("updateToken", doc => { if (W?.token?.document === doc) requestAnimationFrame(() => { position(); syncArcs(); }); });
  const sameWheelActor = (doc) => {
    if (!W?.actor || !doc) return false;
    const a = doc === W.actor ? doc : doc?.parent;
    if (!a) return false;
    return (W.actor.uuid && a.uuid) ? a.uuid === W.actor.uuid : a === W.actor;
  };
  const refresh = (doc) => { if (W && sameWheelActor(doc)) render(); };
  Hooks.on("updateActor", refresh);
  Hooks.on("createItem", refresh);
  Hooks.on("updateItem", refresh);
  Hooks.on("deleteItem", refresh);
  Hooks.on("createActiveEffect", refresh);
  Hooks.on("deleteActiveEffect", refresh);
}
