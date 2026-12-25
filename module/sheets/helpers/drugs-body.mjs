// module/sheets/helpers/drugs-body.mjs
// Препараты, зависимости, психические расстройства, болезни, мутации/дары и медицинский когитатор (Тело).

import { CHARACTERISTICS }                                from "../../constants/characteristics.mjs";
import { CONDITIONS_DEF }                                 from "../../constants/conditions.mjs";
import { DRUG_CATEGORIES, DRUG_DELIVERY, DRUG_CHAR_KEYS } from "../../constants/items.mjs";
import { gearNameRu }                                     from "../../constants/gear-localization.mjs";
import { buildBodyState, buildEcg, implantCatColor }      from "../../constants/body-map.mjs";
import { VITALS, VITAL_MAX_STAGE }                        from "../../constants/vitals.mjs";
import { formatMutationAutoChips }                        from "../../constants/mutation-effects.mjs";
import { IMPL_CAT }                                       from "./combat-gear.mjs";
import { resolveSheetItemIcon }                           from "../../helpers/hud-icons.mjs";
import { PAIN_PER_TOXICITY, intoxEffects }                from "../../constants/intoxication.mjs";
import { getActorToxicity, getActorToughnessBonus }       from "../../helpers/drug-runtime.mjs";

const DIS_GODS  = { "": "", nurgle: "Нургл", tzeentch: "Тзинч", slaanesh: "Слаанеш", khorne: "Кхорн", other: "Иное" };
const DIS_TYPES = { common: "Обычная", artificial: "Искусственная", warp: "Варп" };
const DIS_SEV   = { light: "Лёгкая", severe: "Тяжёлая", deadly: "Смертельная" };
const BLOOM_STRAIN_LABELS = {
  poksus: "Поксус", mortus: "Мортус", nekrosus: "Некросус",
  dolorus: "Долорус", tentarus: "Тентарус", tekhnofag: "Технофаг"
};
const GOD_LABEL = { khorne: "Кхорн", slaanesh: "Слаанеш", nurgle: "Нургл", tzeentch: "Тзинч" };

const _condLabel = (key) => CONDITIONS_DEF[key]?.label || key;

function _cleanSummary(text, maxLen = 110) {
  const plain = String(text || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (!plain) return "";
  return plain.length > maxLen ? `${plain.slice(0, maxLen - 1).trimEnd()}…` : plain;
}

// ── Сводка специальных эффектов препарата ─────────────────────────────────────
function _buildSpecialSummary(sys) {
  const fx    = sys.specialEffects || {};
  const lines = [];

  if (fx.removesBleedingLevels > 0)
    lines.push(`🩸 Снимает ${fx.removesBleedingLevels} ур. Кровотечения`);
  if (fx.removesHaemorrhagingLevels > 0)
    lines.push(`💔 Снимает ${fx.removesHaemorrhagingLevels} ур. Обескровливания`);
  if (fx.removesFatigueLevels > 0)
    lines.push(`😓 Снимает ${fx.removesFatigueLevels} ур. Усталости`);
  if (fx.grantsFatigue > 0)
    lines.push(`😓 Добавляет ${fx.grantsFatigue} ур. Усталости`);
  if (fx.removesWounds > 0)
    lines.push(`❤️ Восстанавливает ${fx.removesWounds} Ран`);
  if (fx.healFormula)
    lines.push(`❤️ Лечение: ${fx.healFormula}`);
  if (fx.woundDamage)
    lines.push(`💥 Урон в Раны: ${fx.woundDamage}`);
  if (fx.healsWoundsPerRound)
    lines.push(`❤️ Лечит ${fx.healsWoundsPerRound} Ран/раунд`);
  if (fx.removesCondition) {
    const lvl = Number(fx.removesConditionLevel) || 0;
    lines.push(`✅ Снимает${lvl > 0 ? ` ${lvl} ур.` : ""}: ${_condLabel(fx.removesCondition)}`);
  }
  if (fx.grantsCondition) {
    const lvl = Number(fx.grantsConditionLevel) || 1;
    lines.push(`🔴 Накладывает${lvl > 1 ? ` ${lvl} ур.` : ""}: ${_condLabel(fx.grantsCondition)}`);
  }
  if (fx.immuneToPoisons)
    lines.push(`🛡️ Иммунитет к ядам`);
  if (fx.bonusVsPoisons && fx.bonusVsPoisons !== 0)
    lines.push(`🛡️ Бонус против ядов: +${fx.bonusVsPoisons}`);
  if (fx.counteractsDrugs)
    lines.push(`🔄 Нейтрализует активные препараты`);
  if (fx.removesRadiation)
    lines.push(`☢️ Снимает радиацию`);
  if (fx.reduceDamageOnHit && fx.reduceDamageOnHit !== 0)
    lines.push(`🛡️ Уменьш. урон: −${fx.reduceDamageOnHit}`);
  if (fx.noSleepNeeded)
    lines.push(`💡 Не нужен сон`);
  if (fx.noFatigueFromMarch)
    lines.push(`🥾 Нет Усталости от марша`);
  if (fx.customEffect)
    lines.push(`📌 ${fx.customEffect}`);

  return lines;
}

// ── Сводка специальных эффектов ПОСТ-эффекта ─────────────────────────────────
function _buildAfterSpecialSummary(sys) {
  const fx    = sys.afterEffectSpecial || {};
  const lines = [];

  if (fx.removesBleedingLevels > 0)
    lines.push(`🩸 Снимает ${fx.removesBleedingLevels} ур. Кровотечения`);
  if (fx.removesHaemorrhagingLevels > 0)
    lines.push(`💔 Снимает ${fx.removesHaemorrhagingLevels} ур. Обескровливания`);
  if (fx.removesFatigueLevels > 0)
    lines.push(`😓 Снимает ${fx.removesFatigueLevels} ур. Усталости`);
  if (fx.grantsFatigue > 0)
    lines.push(`😓 Добавляет ${fx.grantsFatigue} ур. Усталости`);
  if (fx.removesWounds > 0)
    lines.push(`❤️ Восстанавливает ${fx.removesWounds} Ран`);
  if (fx.woundDamage)
    lines.push(`💥 Урон в Раны: ${fx.woundDamage}`);
  if (fx.grantsCondition) {
    const lvl = Number(fx.grantsConditionLevel) || 1;
    lines.push(`🔴 Накладывает${lvl > 1 ? ` ${lvl} ур.` : ""}: ${_condLabel(fx.grantsCondition)}`);
  }
  if (fx.customEffect)
    lines.push(`📌 ${fx.customEffect}`);

  return lines;
}

// ── Строка модификаторов характеристик ───────────────────────────────────────
function _buildStatModsDisplay(statMods) {
  const parts = [];
  for (const [k, v] of Object.entries(statMods || {})) {
    if (v && v !== 0) {
      parts.push(`${DRUG_CHAR_KEYS[k] ?? k} ${v > 0 ? "+" : ""}${v}`);
    }
  }
  return parts.join(", ");
}

// ── Данные одного препарата ───────────────────────────────────────────────────
function _buildDrugData(item) {
  const s = item.system;

  const isAfterEffect = (s.activeEffect?.isActive && s.activeEffect?.isAfterEffect) || false;

  // Модификаторы для текущего режима (основной или пост)
  const currentStatMods = isAfterEffect
    ? (s.afterEffectStatMods || {})
    : (s.statMods || {});

  const statModsDisplay = _buildStatModsDisplay(currentStatMods);
  const specialSummary = isAfterEffect
    ? _buildAfterSpecialSummary(s)
    : _buildSpecialSummary(s);
  const rawSummary = s.effect
    || s.poisonEffect
    || [statModsDisplay, ...specialSummary].filter(Boolean).join(" · ")
    || s.description
    || s.notes
    || "";

  return {
    id:              item.id,
    img:             resolveSheetItemIcon(item),
    name:            gearNameRu(item.name),
    drugCategory:    s.drugCategory     || "medicine",
    categoryLabel:   DRUG_CATEGORIES[s.drugCategory] ?? s.drugCategory,
    deliveryMethod:  s.deliveryMethod   || "injection",
    deliveryLabel:   DRUG_DELIVERY[s.deliveryMethod] ?? s.deliveryMethod,
    quantity:        s.quantity         ?? 0,
    weight:          s.weight           ?? 0,
    totalWeight:     Math.round((s.weight || 0) * (s.quantity || 0) * 100) / 100,
    duration:        s.duration         || "",
    // Основной эффект и краткое описание для вкладки Снаряжение
    effect:          s.effect           || "",
    description:     s.description      || "",
    notes:           s.notes            || "",
    summary:         _cleanSummary(rawSummary),
    summaryFull:     String(rawSummary || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
    statMods:        s.statMods         || {},
    statModsDisplay,
    specialEffects:  s.specialEffects   || {},
    specialSummary,
    // Пост-эффект
    hasAfterEffect:      s.hasAfterEffect           || false,
    afterEffect:         s.afterEffect              || "",
    afterEffectDice:     s.afterEffectDice          || "",
    afterEffectStatMods: s.afterEffectStatMods      || {},
    afterEffectSpecial:  s.afterEffectSpecial       || {},
    // Состояние активности
    isActive:        s.activeEffect?.isActive          || false,
    isAfterEffect:   isAfterEffect,
    isAfterActive:   isAfterEffect,
    afterEffectMult: Number(s.activeEffect?.afterEffectMult) || 1,
    roundsRemaining: s.activeEffect?.roundsRemaining   || 0,
    toxicity:        Number(s.toxicity)                || 0,
    // Активный урон в характеристику (во время пост-эффекта)
    charDamageDisplay: (isAfterEffect && s.activeEffect?.charDamageStat && (s.activeEffect?.charDamageAmount || 0) > 0)
      ? `${CHARACTERISTICS[s.activeEffect.charDamageStat]?.abbr ?? s.activeEffect.charDamageStat.toUpperCase()} −${s.activeEffect.charDamageAmount}`
      : "",
    // Зависимость
    addiction:         s.addiction                       || {},
    hasAddiction:      s.addiction?.hasAddiction         || false,
    isAddicted:        s.addiction?.isAddicted           || false,
    addictionTestChar: (s.addiction?.testChar || "t").toLowerCase(),
    addictionTestMod:  s.addiction?.testMod ?? 0,
    // Яды
    poisonVector:   s.poisonVector     || [],
    poisonTestChar: s.poisonTestChar   || "t",
    poisonTestMod:  s.poisonTestMod    || 0,
    poisonEffect:   s.poisonEffect     || ""
  };
}

// ── Зависимости: список фактических зависимостей персонажа ────────────────────
function _buildAddictions(allItems) {
  const result = [];

  for (const item of allItems) {
    if (item.type !== "drug") continue;
    const s   = item.system;
    const add = s.addiction || {};
    // В панель «Зависимости» попадают только ФАКТИЧЕСКИЕ зависимости персонажа
    if (!add.hasAddiction || !add.isAddicted) continue;

    const testCharKey   = (add.testChar || "t").toLowerCase();
    const testCharUpper = testCharKey.toUpperCase();
    const testMod       = add.testMod ?? 0;

    result.push({
      id:           item.id,
      name:         gearNameRu(item.name),
      drugCategory: s.drugCategory || "medicine",
      testCharKey,
      testChar:     testCharUpper,
      testMod,
      frequency:    add.frequency || "",
      penalty:      add.penalty   || "",
      minDose:      add.minDose   || 0,
      isAddicted:   add.isAddicted || false
    });
  }

  return result;
}

/** Заполнить список препаратов (вкладки Снаряжение и Тело). */
export function applyDrugsContext(context, allItems) {
  const allDrugs      = allItems.filter(i => i.type === "drug").map(_buildDrugData);
  context.gearDrugs   = allDrugs;
  context.activeDrugs = allDrugs.filter(d => d.isActive);
}

/** Заполнить контекст вкладки «Тело» (зависимости, расстройства, болезни, мед-когитатор, мутации и дары). */
export function applyBodyEffectsContext(context, actor, system, allItems) {
  context.addictions = _buildAddictions(allItems);

  // ── Панель Интоксикации (Друкхари или накопленная Токсичность > 0) ────────
  const curTox = getActorToxicity(actor);
  const isDrukhari = system.race === "drukhari" || Boolean(system.painActive);
  const tb = getActorToughnessBonus(actor);
  const intoxState = intoxEffects(curTox, tb);
  const painVal = Number(system.fate?.value) || 0;
  const hasAfterEffectDrug = allItems.some(
    i => i.type === "drug" && i.system?.activeEffect?.isActive && i.system?.activeEffect?.isAfterEffect
  );
  const intoxPenalties = [];
  if (intoxState.fx.fatigue > 0) intoxPenalties.push(`+${intoxState.fx.fatigue} несним. Усталость`);
  if (intoxState.fx.poisoned) intoxPenalties.push("Отравлен");
  if (intoxState.fx.detoxBlocked) intoxPenalties.push("Детокс забл.");
  if (intoxState.fx.afterEffectMult > 1) intoxPenalties.push(`Пост-эффект ×${intoxState.fx.afterEffectMult}`);
  if (intoxState.fx.charMod) intoxPenalties.push(`${intoxState.fx.charMod} ко всем`);
  if (intoxState.fx.coma) intoxPenalties.push("Кома");

  context.intoxicationBar = {
    show: isDrukhari || curTox > 0,
    isDrukhari,
    toxicity: intoxState.intox,
    metabolism: intoxState.metabolism,
    excess: intoxState.excess,
    tier: intoxState.tier,
    tierAlert: intoxState.excess > 0,
    tierCrit: intoxState.excess >= 5,
    penalties: intoxPenalties,
    painVal,
    painCost: PAIN_PER_TOXICITY,
    hasAfterEffectDrug,
    canBurnPain: isDrukhari && intoxState.intox > 0 && painVal >= PAIN_PER_TOXICITY,
    canDecay: intoxState.intox > 0
  };

  context.mentalDisorders = allItems.filter(i => i.type === "mentalDisorder").map(i => {
    const abbr = CHARACTERISTICS[i.system.testChar]?.abbr ?? "W";
    const mod  = i.system.testMod || 0;
    return {
      id: i.id, name: gearNameRu(i.name),
      desc:        i.system.description || "",
      testLabel:   `${abbr}${mod >= 0 ? "+" : ""}${mod}`,
      testCharKey: i.system.testChar || "wp",
      testMod:     mod
    };
  });

  context.diseases = allItems.filter(i => i.type === "disease").map(i => {
    const s = i.system;
    return {
      id: i.id, name: gearNameRu(i.name),
      isWarp:        s.diseaseType === "warp",
      isArtificial:  s.diseaseType === "artificial",
      typeLabel:     DIS_TYPES[s.diseaseType] || "Обычная",
      severityLabel: DIS_SEV[s.severity] || "",
      godLabel:      DIS_GODS[s.god] || "",
      fanmade:       Boolean(s.fanmade),
      houserule:     Boolean(s.houserule),
      poxFamily:     Boolean(s.poxFamily),
      strainLabel:   BLOOM_STRAIN_LABELS[s.strain] || (s.strain || ""),
      symptoms:      s.symptoms || "",
      vectors:       s.vectors || "",
      incubation:    s.incubation || "",
      cure:          s.cure || "",
      active:        !!s.active
    };
  });

  // ── ТЕЛО (медицинский когитатор) ───────────────────────────────────────────
  // На фигуре показываем ТОЛЬКО хирургически установленные импланты и кибернетику (флаг),
  // а не всё, что лежит в снаряжении. Установка — через окно хирургикона.
  const implItems = allItems.filter(i =>
    (i.type === "implant" || i.type === "cybernetic") && i.getFlag?.("warhammer-dbc", "installed")
  );
  const rawImplants = implItems.map(i => {
    const side = i.getFlag?.("warhammer-dbc", "bodySide");
    return {
      name:      gearNameRu(i.name),
      category:  i.system.category || "cybernetic",
      installed: i.system.installed || "",
      side:      side === "left" || side === "right" ? side : undefined
    };
  });
  const bodyState = buildBodyState(rawImplants);
  const legend    = bodyState.cats.map(c => ({ label: IMPL_CAT[c] ?? c, color: implantCatColor(c) }));
  const deceased  = !!actor.getFlag?.("warhammer-dbc", "deceased");

  context.body = {
    skinColor:      bodyState.overlays.skin ? implantCatColor(bodyState.overlays.skin) : "",
    mechMark:       rawImplants.some(i => /cyber-?mantle|кибер-?мантия/i.test(i.name)),
    ecg:            buildEcg(system, deceased),
    legend,
    mechCount:      bodyState.mechadendrites,
    conditionCount: context.activeConditions.length,
    diseaseCount:   context.diseases.length,
    disorderCount:  context.mentalDisorders.length,
    drugCount:      context.activeDrugs.length,
    // Жизненные потребности (корбук 483): Голод/Жажда/Сон
    life: VITALS.map(v => {
      const val = Math.max(0, Math.min(VITAL_MAX_STAGE, Math.round(Number(system.vitals?.[v.key]) || 0)));
      const st  = v.stages[val];
      return {
        key: v.key, label: v.label, icon: v.icon, tone: v.tone, action: v.action,
        stage: val, max: VITAL_MAX_STAGE, stageLabel: st.label, fx: st.fx,
        pen: st.pen, scope: v.scope,
        pips: [1, 2, 3].map(n => ({ on: n <= val })),
        alert: val > 0, crit: val >= VITAL_MAX_STAGE
      };
    })
  };

  // Мутации и Дары Богов — вкладка «Тело».
  const allMut = allItems.filter(i => i.type === "mutation");
  const formatMutRow = (i, extra = {}) => {
    const mInfo = formatMutationAutoChips(i, actor);
    const autoList = [...mInfo.chips, ...mInfo.testChips];
    return {
      id:          i.id,
      name:        i.name,
      sub:         mInfo.currentSub || "",
      hasSubOpts:  mInfo.subOptions.length > 0,
      autoSummary: autoList.slice(0, 3).join(" · "),
      autoFull:    autoList.join(" · "),
      benefit:     i.system.benefit || i.system.description || "",
      ...extra
    };
  };
  context.abilityMutations = allMut.filter(i => !i.system.god).map(i => formatMutRow(i));
  context.godGifts = allMut.filter(i => !!i.system.god).map(i => formatMutRow(i, {
    godLabel: GOD_LABEL[i.system.god] || i.system.god
  }));
}
