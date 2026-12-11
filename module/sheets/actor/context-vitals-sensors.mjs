// module/sheets/actor/context-vitals-sensors.mjs
// Боевые стойки/приёмы, сенсоры когитатора, характеристики, досье шапки,
// зоны тела + био-скан, сетка состояний и строка доп. AP по типам урона.

import { CHAR_APTITUDES, aptitudeCat, charAptitudeSet } from "../../constants/advancement.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { MELEE_STANCES, MELEE_TECHNIQUES, checkMeleeTechnique, pickMeleeTechniqueWeapon } from "../../constants/combat.mjs";
import { CONDITIONS_DEF } from "../../constants/conditions.mjs";
import { getModEffects } from "../../combat/weapon-mods.mjs";
import { handWeaponIds } from "../../combat/hand-shield.mjs";
import { fateTerm } from "../../helpers/utils.mjs";
import { resolveHitScan } from "../../ui/cogitator-terminal.mjs";
import { buildBioscan } from "../bioscan.mjs";
import { _charLabel } from "../character/shared.mjs";
import { needContextBlock } from "./lazy-tabs.mjs";
import { buildMinionsSheetContext } from "./context-minions.mjs";
import { getLinkedMinions } from "../../automation/apps/minion-manager.mjs";

const STANCE_NAMES = {
  standard: "Стандартная",
  aggressive: "Агрессивная",
  defensive: "Защитная",
  covering: "Прикрывающая",
  springing: "Пружинящая",
  rapidstrike: "Частокол"
};

const BODY_LOCATIONS = [
  { key: "head",     label: "Голова",  side: "l", ty: 10, ax: 50, ay: 13 },
  { key: "rightArm", label: "П. рука", side: "l", ty: 42, ax: 33, ay: 40 },
  { key: "rightLeg", label: "П. нога", side: "l", ty: 76, ax: 45, ay: 79 },
  { key: "body",     label: "Торс",    side: "r", ty: 24, ax: 52, ay: 32 },
  { key: "leftArm",  label: "Л. рука", side: "r", ty: 50, ax: 67, ay: 40 },
  { key: "leftLeg",  label: "Л. нога", side: "r", ty: 76, ax: 55, ay: 79 }
];

const CONDITION_HINTS = {
  bleeding:       "Конец Хода: d10 (−1 за Обескровливание); 1–5 → +1 Обескровливание, 0 и ниже → смерть. Остановить: Medicae−10 (жгут +40).",
  haemorrhaging:  "За уровень: −1 к тестам смерти от Кровотечения, −5 к тестам T. Больше 5 (у Астартес 10) — раз в минуту тест W или обморок.",
  stunned:        "Нет Действий и Реакций; все атаки по цели +20. Число — раунды.",
  fatigued:       "−10 ко всем тестам, кроме T и Inf. На пороге T.b + W.b — потеря сознания.",
  poisoned:       "Предел Крит. Провала снижен на 10 для всех тестов, кроме T, Inf и Cor.",
  prone:          "WS и Уклонение −20, Stealth +20, SPD ×½, нет Бега и Натиска. Стрельба по цели −20, рукопашная +20.",
  unconscious:    "Беспомощен: рукопашные атаки и выстрелы в упор — авто-попадание и урон ×2; стрельба +30.",
  blinded:        "Авто-провал BS, −30 к WS и тестам зрения; все атаки по нему для него Незримые.",
  deafened:       "Авто-провал тестов слуха, −30 к устным социальным тестам и Командованию.",
  burning:        "Конец Хода: 1d10 E(Fl) без брони и Усталость. Начало Хода: тест W или паника. Потушить себя: A−20.",
  radiation:      "Лучевая болезнь: 1 урона в T каждые 8 часов; лечение — 20 Успехов Medicae−30 (раз в сутки).",
  hallucinogenic: "Галлюцинации: 1d10 по таблице Hallucinogenic на число раундов.",
  pinned:         "Подавлен: в укрытии — одно ОД и BS −20; вне укрытия — все действия на поиск укрытия. Конец Хода — тест W.",
  crippling:      "Калечение (X): урон X каждый Ход, когда тратит оба ОД на физические действия. Снимается медпомощью.",
  addicted:       "Зависимость: периодические тесты срыва (см. препарат)."
};

const DOSSIER_STAMP = {
  loyalist: ["ЧИСТ", "Благонадёжен. Проверено Ордосом."],
  renegade: ["ПОД НАДЗОРОМ", "Ренегат. Подлежит наблюдению."],
  heretic:  ["EXCOMMUNICATE", "Excommunicate Traitoris — отлучён от Империума."],
  xenos:    ["КСЕНОС", "Ксенос. Доступ ограничен."]
};

const DOSSIER_CREST = {
  loyalist: "Аквила Империума",
  renegade: "Расколотая Аквила",
  heretic:  "Звезда Хаоса",
  xenos:    "Руна Аэльдари"
};

const VS_TYPE_LABELS = { energy: "Энерг.", impact: "Удар.", rending: "Реж.", blast: "Взрыв." };

/** Заполняет стойки/приёмы, сенсоры когитатора, характеристики, досье и био-скан. */
export function applyVitalsSensorsContext(sheet, context, tabNeed) {
  const actor = sheet.actor;
  const system = actor.system;
  const needBlock = (block) => needContextBlock(tabNeed, block);

  context.minionCount = getLinkedMinions(actor).length;
  if (needBlock("minions")) {
    context.minions = buildMinionsSheetContext(actor);
  }

  // ── Бой: стойки, приёмы и хит-скан ──────────────────────────────────────
  context.combatStanceCollapsed = !!sheet._combatCollapse?.stance;
  context.combatTechCollapsed = !!sheet._combatCollapse?.tech;
  context.gearCollapse = sheet._gearCollapse || {};

  if (needBlock("combatControls")) {
    context.combatStanceLabel = STANCE_NAMES[system.meleeStance] || "Стандартная";
    const sg = (v) => (v > 0 ? `+${v}` : `−${Math.abs(v)}`);
    const cur = MELEE_STANCES[system.meleeStance] ? system.meleeStance : "standard";
    context.combatStances = Object.entries(MELEE_STANCES).map(([key, d]) => {
      const fx = [];
      if (d.wsBonus) fx.push(`WS ${sg(d.wsBonus)}`);
      if (d.dodgeBonus) fx.push(`Уклонение ${sg(d.dodgeBonus)}`);
      if (d.parryBonus) fx.push(`Парирование ${sg(d.parryBonus)}`);
      if (d.targetEvadeMod) fx.push(`Избегания цели ${sg(d.targetEvadeMod)}`);
      if (d.meleeAttackedMod) fx.push(`рукопашные атаки по нему ${sg(d.meleeAttackedMod)}`);
      if (d.note) fx.push(d.note);
      return {
        key, label: d.label, active: key === cur,
        desc: fx.map(t => t.replace(/[.\s]+$/, "")).join(". ").concat(fx.length ? "." : "") || "Без модификаторов."
      };
    });
    context.combatStanceDesc = context.combatStances.find(st => st.active)?.desc ?? "";

    const { mainId, offId } = handWeaponIds(actor);
    const balModOf = (w) => getModEffects(actor, w).balanceMod || 0;
    context.combatTechniques = Object.entries(MELEE_TECHNIQUES).map(([key, d]) => {
      const isTalentTech = !!d.talentReq;
      const pick = pickMeleeTechniqueWeapon(actor, d, { preferredIds: [mainId, offId], balanceModOf: balModOf });
      const chk = checkMeleeTechnique(actor, d, pick.weapon, { balanceMod: pick.weapon ? balModOf(pick.weapon) : 0 });
      const locked = !chk.hasTalent;
      const unbalanced = chk.hasTalent && !!pick.weapon && !chk.balanceOk;
      const subParts = [d.action || "Полудействие"];
      if (d.minBalance != null) subParts.push(`Бал. ≥ ${d.minBalance}`);
      const tooltip = [
        d.enLabel ? `${d.label} (${d.enLabel})` : d.label,
        d.note,
        chk.reason ? `⚠ ${chk.reason}` : ""
      ].filter(Boolean).join("\n");
      return {
        key, label: d.label, action: subParts.join(" · "),
        modLabel: d.modLabel || `WS ${d.wsBonus >= 0 ? "+" : "−"}${Math.abs(d.wsBonus || 0)}`,
        isTalentTech, locked, unbalanced, tooltip
      };
    });
    context.combatHitScan = resolveHitScan(actor);
  }

  // ── Сенсоры когитатора (нагрузка, Порча, Безумие, Опыт, Судьба, Усталость) ──
  const enc = system.encumbrance || {};
  const encMax = Number(enc.max) || 0, encCur = Number(enc.current) || 0;
  const encPct = encMax ? Math.round((encCur / encMax) * 100) : 0;
  context.encumbrancePct = Math.max(0, Math.min(100, encPct));
  context.encumbranceOver = encPct > 100;
  context.encumbranceLevel = encPct >= 100 ? "over" : encPct >= 66 ? "heavy" : "ok";

  const cor = system.corruption || {};
  const corLimit = Number(cor.limit) || 100;
  const corPct = Math.round(((Number(cor.value) || 0) / corLimit) * 100);
  context.corruptionPct = Math.max(0, Math.min(100, corPct));
  context.corruptionLevel = corPct >= 80 ? "over" : corPct >= 50 ? "heavy" : "ok";

  const insLimit = Number(system.insanity?.limit) || 100;
  const insPct = Math.round(((Number(system.insanity?.value) || 0) / insLimit) * 100);
  context.insanityLimit = insLimit;
  context.insanityPct = Math.max(0, Math.min(100, insPct));
  context.insanityLevel = insPct >= 70 ? "over" : insPct >= 40 ? "heavy" : "ok";

  const xp = system.experience || {};
  const xpTot = Number(xp.total) || 0, xpSpent = Number(xp.spent) || 0;
  context.xpPct = xpTot ? Math.max(0, Math.min(100, Math.round((xpSpent / xpTot) * 100))) : 0;

  const fVal = Number(system.fate?.value) || 0, fMax = Number(system.fate?.max) || 0;
  context.fatePips = Array.from({ length: Math.min(10, Math.max(0, fMax)) }, (_, i) => ({ on: (i + 1) <= fVal }));

  const fatVal = Number(system.fatigue?.value) || 0, fatMax = Number(system.fatigue?.max) || 0;
  const fatPct = fatMax ? Math.round((fatVal / fatMax) * 100) : 0;
  context.fatiguePct = Math.max(0, Math.min(100, fatPct));
  context.fatigueLevel = fatPct >= 100 ? "over" : fatPct >= 66 ? "heavy" : "ok";

  // ── Характеристики, поглощение и досье шапки ────────────────────────────
  const charApts = charAptitudeSet(system.aptitudes);
  context.chars = Object.entries(CHARACTERISTICS).map(([key, meta]) => ({
    key,
    aptCat:       aptitudeCat(charApts, CHAR_APTITUDES[key] || []),
    label:        _charLabel(key, system.alignment),
    abbr:         meta.abbr,
    base:         system.characteristics[key]?.base         ?? 0,
    advance:      system.characteristics[key]?.advance      ?? 0,
    supernatural: system.characteristics[key]?.supernatural ?? 0,
    improvement:  system.characteristics[key]?.improvement  ?? "none",
    grantedImp:   system.characteristics[key]?.grantedImp   ?? "none",
    isGranted:   (system.characteristics[key]?.grantedImp   ?? "none") !== "none",
    total:        system.characteristics[key]?.total        ?? 0,
    bonus:        system.characteristics[key]?.bonus        ?? 0,
    cost:         system.characteristics[key]?.cost         ?? 0,
    charDamage:   system.charDamage?.[key]                  ?? 0
  }));

  context.absorption = system.absorption || {
    head: 0, body: 0, leftArm: 0, rightArm: 0,
    leftLeg: 0, rightLeg: 0, toughnessBonus: 0,
    armorOnly: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 }
  };
  context.fateLabel = fateTerm(system).plural;

  try { context.headMin = localStorage.getItem("wh-cog-head-min") === "1"; } catch (e) { context.headMin = false; }
  {
    const id = String(actor.id || "0000000000000000").toUpperCase();
    const align = context.isAeldari ? "xenos" : (system.alignment || "loyalist");
    const stamp = DOSSIER_STAMP[align] || ["ЧИСТ", ""];
    const bars = [];
    for (let i = 0; i < 34; i++) bars.push(1 + (id.charCodeAt(i % id.length) * (i + 3)) % 3);
    context.dossier = {
      align,
      number: `${id.slice(0, 3)}-${id.slice(3, 7)}-${id.slice(7, 9)}`,
      pict: `0x${id.slice(-4)}`,
      bars,
      stamp: stamp[0],
      stampTitle: stamp[1],
      crestTitle: DOSSIER_CREST[align] || "",
      tag: align === "xenos" ? "ДОСЬЕ ОРДО КСЕНОС" : "ДОСЬЕ АДЕПТУС"
    };
  }

  const tb = system.characteristics?.t?.bonus ?? 0;
  const wb = system.characteristics?.wp?.bonus ?? 0;
  const fatigueThreshold = tb + wb;
  context.fatigueThreshold = fatigueThreshold;
  context.fatigueValue = system.fatigue?.value ?? 0;
  context.fatigueMax = system.fatigue?.max ?? fatigueThreshold;

  // ── Вкладка «Тело»: выноски, био-скан (implant + cybernetic) и сетка состояний ──
  if (needBlock("bodyVitals")) {
    const ab = context.absorption, ao = ab.armorOnly || {};
    context.bodyLoc = BODY_LOCATIONS.map(l => ({
      ...l, ap: ao[l.key] ?? 0, abs: ab[l.key] ?? 0,
      tx: l.side === "l" ? 15 : 85, mx: l.side === "l" ? 22 : 78
    }));

    const installed = actor.items.filter(i =>
      (i.type === "implant" || i.type === "cybernetic") && i.getFlag?.("warhammer-dbc", "installed")
    );
    const raw = installed.map(i => {
      const side = i.getFlag?.("warhammer-dbc", "bodySide");
      const mechPreset = i.getFlag?.("warhammer-dbc", "mechPreset") || "";
      return {
        id: i.id, name: i.name, category: i.system.category || "cybernetic",
        installed: i.system.installed || "", side: side === "left" || side === "right" ? side : undefined,
        mechPreset
      };
    });
    const svgUid = context.svgUid || String(actor.uuid || actor.id || "x").replace(/[^A-Za-z0-9_-]/g, "-");
    context.svgUid = svgUid;
    const bodyScan = context.combatHitScan || resolveHitScan(actor);
    context.bioscan = buildBioscan({
      uid: svgUid, implants: raw, absorption: context.absorption || {},
      bodyType: system.bodyType || "male", mechMark: !!context.body?.mechMark,
      scanSrc: bodyScan?.bareSrc || ""
    });

    const conds = system.conditions || {};
    context.conditionGrid = Object.entries(CONDITIONS_DEF).map(([key, d]) => ({
      key, label: d.label, svg: d.svg, color: d.color, hasLevel: !!d.hasLevel,
      level: d.levelField ? (conds[d.levelField] ?? 0) : 0,
      on: !!conds[key], hint: CONDITION_HINTS[key] || d.label
    }));
    if (context.body) {
      context.body.mindCount = (context.mentalDisorders?.length || 0) + (context.addictions?.length || 0);
      context.body.mutCount = (context.abilityMutations?.length || 0) + (context.godGifts?.length || 0);
    }
  }

  // ── Доп. AP против типов урона (модификации брони) ──────────────────────
  const vs = system.absorption?.vsType || {};
  context.armorVsTypeStr = Object.entries(VS_TYPE_LABELS)
    .filter(([k]) => (vs[k] || 0) !== 0)
    .map(([k, l]) => `${l} +${vs[k]}`)
    .join(" · ");
}
