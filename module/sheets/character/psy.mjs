// module/sheets/character/psy.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { buildPropertyChatBlock, buildTargetEffectButtons, resolveWeaponPropsList, aggregateAuto, applyDamageDiceMods } from "../../combat/weapon-properties.mjs";
import { psyExpr, psyValue, resolvePsyProps } from "../../combat/psy-formula.mjs";
import { evaluatePsyEffects, buildPsySummaryChips, resolvePsyDurationRounds, buildPsyActionButtonsHtml } from "../../combat/psy-effects.mjs";
import { readVeil, writeVeil } from "../../apps/veil.mjs";
import { talentPsyFx } from "../../constants/talent-mechanics.mjs";
import { getCriticalEffect } from "../../../critical-tables.mjs";
import { HIT_LOCATIONS } from "../../constants/combat.mjs";
import { reverseRoll } from "../../constants/vehicle.mjs";
import { CHARACTERISTICS, SKILL_RANKS } from "../../constants/characteristics.mjs";
import { PSY_DISCIPLINES } from "../../constants/disciplines.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { getPeril, getPhenomenon } from "../../constants/psyker-tables.mjs";
import { toadBprOn, toadFailK, toadPhenOn, toadSplitOn } from "../../helpers/toad-rules.mjs";
import { ASTRO_DISTANCES, ASTRO_INTERFERENCE, PSY_MODES, PSY_NATURES, PSY_PATHS, PSY_POWER_TYPES } from "../../constants/psyker.mjs";
import { AELDARI_RACES, ANCIENT_MASTERY_RACES } from "../../constants/races.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { SKILLS_DEF } from "../../constants/skills.mjs";
import { evalTest, testOpts, unnaturalRating } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { Dialog, _computeWoundDamage, _parsePsyPropsText } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";

/** Варианты биома для дисциплины «Мировой Певец» (Ответвления #3572–3573). */
export const WORLD_SINGER_BIOMES = Object.freeze([
  { key: "none",   mod: 0,  losesIndirect: true,  label: "Нет / без природы (+0, теряет «Непрямое»)" },
  { key: "flora",  mod: 5,  losesIndirect: false, label: "Флора / фауна (+5)" },
  { key: "dense",  mod: 10, losesIndirect: false, label: "Густой лес / джунгли / живая пустыня (+10)" },
  { key: "maiden", mod: 15, losesIndirect: false, label: "Мир-Ведьма / Девы / Экзодитов / Мир-Корабль (+15)" }
]);

const RUNE_FORBIDDEN_DISCIPLINES = new Set([
  "slaanesh", "nurgle", "tzeentch",
  "toadSlaanesh", "toadNurgle", "toadTzeentch",
  "revenant", "toadRevenant", "phantasmagoria"
]);

function _psyActorItems(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return Array.isArray(raw.contents) ? raw.contents : [...raw];
}

/**
 * Проверить, владеет ли кастер Природой Дара «Древнее Мастерство» (Книга Аэльдари #2851).
 * Использует ANCIENT_MASTERY_RACES (Азуриане, Иннари, Арлекины, Экзодиты),
 * чтобы Друкхари, Полуэльдары и Серые Люди не получали её ошибочно без явного трейта/класса.
 */
export function isAncientMasteryCaster(actor) {
  const sys = actor?.system || {};
  if (ANCIENT_MASTERY_RACES.includes(sys.race)) return true;
  if (sys.psyker?.class === "ancientMastery") return true;
  return _psyActorItems(actor).some(i => i?.type === "trait" && /Ancient Mastery|Древнее Мастерство/i.test(String(i.name || "")));
}

/**
 * Проверка Феномена в Обычном режиме Древнего Мастерства (Книга Аэльдари #2851):
 * Феномен срабатывает на дубле 66 при успехе или на крит-провале (96–100),
 * НИКОГДА на не-критических дублях при провале (напр. 77 или 88).
 */
export function eldarNormalPhenomena(rv, success) {
  const roll = Number(rv) || 0;
  const critFail = !success && roll >= 96;
  return (Boolean(success) && roll === 66) || critFail;
}

/**
 * Проверка допустимости манифестации при тPR ≤ 0 (Книга Аэльдари #2853):
 * кастеры Древнего Мастерства могут поддерживать силы при тPR < 0 ценой 1 непоглощ. E/ход до 0 Ран.
 */
export function checkPsySustainAllowance(actor) {
  const psy = actor?.system?.psyker || {};
  const isEldar = isAncientMasteryCaster(actor);
  const baseRating = Math.max(0, Number(psy.rating) || 0);
  const sustain = Math.max(0, Number(psy.sustain) || 0);
  const currentRating = psy.currentRating !== undefined && psy.currentRating !== null
    ? Number(psy.currentRating)
    : (isEldar ? (baseRating - sustain) : Math.max(0, baseRating - sustain));
  const negativeSustain = isEldar && currentRating < 0;
  if (!isEldar && currentRating <= 0) {
    return {
      allowed: false,
      isEldar: false,
      baseRating,
      currentRating,
      negativeSustain: false,
      warning: `тPR равен 0 (все ${sustain} PR уходят на поддержание).`
    };
  }
  return {
    allowed: true,
    isEldar,
    baseRating,
    currentRating,
    negativeSustain,
    warning: (isEldar && currentRating <= 0)
      ? `тPR ${currentRating} ≤ 0 (Древнее Мастерство): тPR < 0 — 1 непоглощаемый E/ход до 0 Ран (затем принудительное развеивание).`
      : ""
  };
}

/** Порог навыка Trade (Musician) (F) для дисциплины «Мировой Певец» (Ответвления #3572). */
export function worldSingerMusicianThreshold(actor) {
  const sys = actor?.system || {};
  const felTotal = Number(sys.characteristics?.fel?.total ?? sys.characteristics?.fel?.base) || 0;
  const trades = Array.isArray(sys.groupSkills?.trade) ? sys.groupSkills.trade : [];
  let bestBonus = -20;
  let found = false;
  for (const entry of trades) {
    const label = String(entry?.specialty || entry?.name || entry?.spec || "");
    if (!/Musician|Музыкант/i.test(label)) continue;
    found = true;
    const rankBonus = SKILL_RANKS[entry.rank]?.bonus ?? -20;
    if (rankBonus > bestBonus) bestBonus = rankBonus;
  }
  return { val: felTotal + bestBonus, found, rankBonus: bestBonus, felTotal };
}

/** Проверка наличия Linguistics (LamEldannar / Eldar) +10 (для Варлока / Провидца Духов, #2878, #2894). */
export function hasEldarLinguistics10(actor) {
  const sys = actor?.system || {};
  const gLing = sys.groupSkills?.linguistics;
  const legacyLing = sys.skills?.linguistics;
  const specs = Array.isArray(gLing) ? gLing
    : (Array.isArray(legacyLing?.specs) ? legacyLing.specs : (Array.isArray(legacyLing?.specializations) ? legacyLing.specializations : []));
  for (const sp of specs) {
    const name = String(sp?.specialty || sp?.name || sp?.spec || "");
    if (!/LamEldannar|Eldar|Aeldari|Эльдар/i.test(name)) continue;
    const r = String(sp?.rank || "").toLowerCase();
    const bonus = SKILL_RANKS[r]?.bonus ?? Number(sp?.adv ?? sp?.bonus ?? -20);
    if (bonus >= 10 || ["trained", "veteran", "expert", "master"].includes(r)) return true;
  }
  return false;
}

/**
 * Модификаторы эльдарских дисциплин: Мировой Певец (биом +0/+5/+10/+15, −30 не-эльдарам,
 * потеря «Непрямое» без природы) и Варлок / Провидец Духов (−30 не-эльдарам, −10 без Рун, −10 без языка).
 */
export function computeAeldariDisciplineMods(actor, discipline, { biome = "none", noRunes = false, noLang = false } = {}) {
  const isAeldari = AELDARI_RACES.includes(actor?.system?.race);
  const notes = [];
  let nonEldarPen = 0;
  let biomeMod = 0;
  let noRunesPen = 0;
  let noLangPen = 0;
  let losesIndirect = false;

  if (discipline === "worldSinger") {
    const bObj = WORLD_SINGER_BIOMES.find(b => b.key === biome) || WORLD_SINGER_BIOMES[0];
    biomeMod = bObj.mod;
    losesIndirect = bObj.losesIndirect;
    if (biomeMod) notes.push(`Мировой Певец (${bObj.label}): +${biomeMod}`);
    if (losesIndirect) notes.push("Мировой Певец: вне природной местности теряется свойство «Непрямое»");
    if (!isAeldari) {
      nonEldarPen = -30;
      notes.push("Мировой Певец (не-эльдар): −30");
    }
  } else if (discipline === "warlock" || discipline === "spiritSeer") {
    const dName = discipline === "warlock" ? "Варлок" : "Провидец Духов";
    if (!isAeldari) {
      nonEldarPen = -30;
      notes.push(`${dName} (не-эльдар): −30`);
    }
    if (noRunes) {
      noRunesPen = -10;
      notes.push(`${dName} (без Эльдарских Рун): −10`);
    }
    if (noLang) {
      noLangPen = -10;
      notes.push(`${dName} (без Linguistics (LamEldannar)+10): −10`);
    }
  }

  return {
    nonEldarPen,
    biomeMod,
    noRunesPen,
    noLangPen,
    totalMod: nonEldarPen + biomeMod + noRunesPen + noLangPen,
    losesIndirect,
    notes
  };
}

/**
 * Проверка правил Путей Силы «Руна Судьбы» и «Руна Битвы» (Книга Аэльдари #2872–2875):
 *  • Запрещены для психосил через Cor и Божественных дисциплин (вкл. Ревенант, Фантасмагория, divine/cor).
 *  • Руна Судьбы требует бPR 6+ (привязка к ауре) и снижает цену поддержания до 0 на 1 манифестацию.
 *  • Руна Битвы разрешена при бPR < 5 (касается кожи/пси-брони) и с бPR 5+ может привязываться к ауре.
 */
export function validateRunePowerWay(pathKey, powerSystem = {}, basePR = 0) {
  if (pathKey !== "runeFate" && pathKey !== "runeBattle") {
    return { ok: true, reason: "", note: "" };
  }
  const disc = String(powerSystem.discipline || "");
  const isCorCast = powerSystem.testChar === "cor" || Boolean(powerSystem.cor);
  const isDivine = Boolean(powerSystem.divine)
    || RUNE_FORBIDDEN_DISCIPLINES.has(disc)
    || PSY_DISCIPLINES?.[disc]?.group === "Божественные";
  if (isCorCast || isDivine) {
    return {
      ok: false,
      reason: "Руна Судьбы / Руна Битвы не может использоваться с психосилами через Cor и Божественными дисциплинами (в т.ч. Ревенант, Фантасмагория).",
      note: ""
    };
  }
  const bpr = Number(basePR) || 0;
  if (pathKey === "runeFate") {
    if (bpr < 6) {
      return {
        ok: false,
        reason: `Руна Судьбы требует бPR 6+ для привязки к ауре (сейчас бPR ${bpr}).`,
        note: ""
      };
    }
    return {
      ok: true,
      reason: "",
      note: "Руна Судьбы (бPR 6+, привязка к ауре): может снизить цену поддержания до 0 (на 1 манифестацию)."
    };
  }
  return {
    ok: true,
    reason: "",
    note: bpr >= 5
      ? "Руна Битвы (бPR 5+): может быть привязана к ауре (вращается вокруг псайкера); 2 разные силы одной стоимости действия поддерживаются как одна."
      : "Руна Битвы (бPR < 5): должна касаться кожи или быть частью психически проводимой брони (привязка к ауре открывается с бPR 5+)."
  };
}

/**
 * Модификаторы псайкера-Друкхари от Очков Боли (Ответвления #71):
 * каждое Очко Боли P даёт +2×P к Манифестации и +2×P к Феноменам;
 * при Феномене тратится 3 Очка Боли (или +3 Cor), при Прорыве — 6 Очков Боли (или +6 Cor).
 */
export function drukhariPsyPainMods(actor) {
  const sys = actor?.system || {};
  if (sys.race !== "drukhari") {
    return { active: false, painPoints: 0, manifestBonus: 0, phenBonus: 0, phenPainCost: 3, perilPainCost: 6 };
  }
  const p = Math.max(0, Math.floor(Number(sys.fate?.value) || 0));
  return {
    active: p > 0,
    painPoints: p,
    manifestBonus: p * 2,
    phenBonus: p * 2,
    phenPainCost: 3,
    perilPainCost: 6
  };
}

export class PsyMixin {
  /**
   * Через что кастуется психосила. Прорицание (divination) — через навык
   * Псинаука; также явный выбор testChar="psyniscience" использует навык.
   * Иначе — характеристика (WP/Int/Per/Fel).
   */
  _resolvePsyCastAttr(sys) {
    let key = sys.testChar || "wp";
    if (sys.discipline === "divination" && (key === "per" || !sys.testChar)) key = "psyniscience";
    if (key === "psyniscience") {
      return { key, val: this.actor.system.skills?.psyniscience?.total ?? -20, abbr: "Псинаука" };
    }
    if (key === "logic") {
      return { key, val: this.actor.system.skills?.logic?.total ?? -20, abbr: "Логика" };
    }
    if (key === "cor") {
      // Психотест на Порчу (колдовство/демонология): бросок против значения Порчи.
      return { key, val: this.actor.system.corruption?.value ?? 0, abbr: "Порча" };
    }
    return {
      key,
      val:  this.actor.system.characteristics[key]?.total ?? 0,
      abbr: CHARACTERISTICS[key]?.abbr ?? key.toUpperCase()
    };
  }

  _showManifestDialog(item) {
    const sys      = item.system;
    const psy      = this.actor.system.psyker || {};
    const isEldar  = isAncientMasteryCaster(this.actor);
    const isAeldariRace = AELDARI_RACES.includes(this.actor.system.race);
    // Аэльдари с Древним Мастерством (ANCIENT_MASTERY_RACES или явный трейт/класс) используют ancientMastery.
    const nature   = isEldar ? "ancientMastery" : (psy.class || "bound");
    // Манифест. PR (mPR) — свободный выбор от 1 до текущего Пси-Рейтинга (тPR),
    // стр. 289: тPR = бPR −1 за каждую поддерживаемую силу, а эPR можно снижать
    // «на любое значение до минимума в 1». `prRequired` — требование ИЗУЧЕНИЯ
    // силы («кроме требований»), а не нижняя граница манифестации, поэтому
    // список не должен им ограничиваться.
    // Книга Трона Revised (гл. V, стр. 132): Высшее Колдовство полностью недоступно лоялистам.
    if (this.actor.system.alignment === "loyalist" && sys.discipline === "highSorcery") {
      ui.notifications.error(`Запретная дисциплина: Высшее Колдовство полностью недоступно лоялистам (Книга Трона Revised, стр. 132).`);
      return;
    }
    const sustainCheck = checkPsySustainAllowance(this.actor);
    const rawCurPR = sustainCheck.currentRating;
    const maxPR    = Math.max(0, rawCurPR);
    const basePRNum = Math.max(1, Number(psy.rating) || 1);
    // Нуль-поле (Книга Трона Revised, стр. 171): продавливание возможно ТОЛЬКО в Усиленном режиме (Push), если эPR > Порог Подавления.
    const inNullField = !!this.actor.system.conditions?.nullField;
    const nullStrength = Number(this.actor.getFlag?.("warhammer-dbc", "nullFieldStrength")) || 6;
    if (!sustainCheck.allowed) {
      ui.notifications.warn(`Невозможно манифестировать «${item.name}»: текущий Пси-Рейтинг (тPR) равен 0 (все ${psy.sustain || 0} PR уходят на поддержание).`);
      return;
    }
    const minPR    = 1;
    const cast     = this._resolvePsyCastAttr(sys);
    const charAbbr = cast.abbr;
    const charVal  = cast.val;

    const isWorldSinger = sys.discipline === "worldSinger";
    const isWarlockOrSpirit = sys.discipline === "warlock" || sys.discipline === "spiritSeer";
    const musicianInfo = isWorldSinger ? worldSingerMusicianThreshold(this.actor) : null;
    const defaultNoLang = isWarlockOrSpirit && !hasEldarLinguistics10(this.actor);
    const drukhariPain = drukhariPsyPainMods(this.actor);

    let prOptions = "";
    const top = Math.max(1, isEldar && rawCurPR <= 0 ? basePRNum : maxPR);
    const defaultPrSel = (isEldar && rawCurPR <= 0) ? 1 : top;
    for (let p = minPR; p <= top; p++)
      prOptions += `<option value="${p}" ${p === defaultPrSel ? "selected" : ""}>${p}</option>`;
    // тPR ≤ 0: для Древнего Мастерства предупреждаем о 1 непоглощаемом E/ход до 0 Ран (Книга Аэльдари #2853).
    const prWarn = rawCurPR <= 0
      ? `<div class="pm-warn">${esc(sustainCheck.warning || `тPR = ${rawCurPR}: 1 непоглощаемый E/ход до 0 Ран.`)}</div>`
      : (psy.sustain ? `<div class="pm-note">тPR ${rawCurPR} = бPR ${psy.rating || 0} − ${psy.sustain} на поддержание.</div>` : "");

    const pathOptions = Object.entries(PSY_PATHS).map(([k, p]) =>
      `<option value="${k}">${p.label}</option>`).join("");

    // Доп. профили атаки и вариации броска
    const profiles = sys.profiles || [];
    const variants = sys.variants || [];
    // Данные для живого предпросмотра порога/Феномена (клиентская сторона).
    const NATx = PSY_NATURES[nature] || PSY_NATURES.bound;
    const natData = {
      normalPhenMod: NATx.normalPhenMod || 0,
      pushBonusType: NATx.pushBonusType || "fixed",
      pushBonus:     NATx.pushBonus || 0,
      pushFormula:   NATx.pushFormula || "",
      pushPhenType:  NATx.pushPhenType || "flat",
      pushPhenValue: NATx.pushPhenValue || 0
    };
    const pathData = Object.fromEntries(Object.entries(PSY_PATHS).map(([k, p]) => [k, {
      ePR: p.ePR || 0, testMod: p.testMod || 0, phenMod: p.phenMod || 0, dyn: p.dynamicTestMod || ""
    }]));
    const dynBonus = { t: this.actor.system.characteristics?.t?.bonus ?? 0,
                       wp: this.actor.system.characteristics?.wp?.bonus ?? 0 };
    const powerMod = (Number(sys.testMod) || 0) + talentPsyFx(this.actor, item).testMod;
    const variantMods = variants.map(v => Number(v.testMod) || 0);
    const fatigueChar = cast.key === "psyniscience" ? "per" : (cast.key === "logic" ? "int" : cast.key);
    const fatigueMod = this._getFatiguePenalty(fatigueChar);
    const felFatigueMod = this._getFatiguePenalty("fel");
    const nonEldarDiscPen = (!isAeldariRace && (isWorldSinger || isWarlockOrSpirit)) ? -30 : 0;
    const isAstroPow = /Астральн(ая Телепатия|ый Слушатель)|Astral (Telepathy|Listener)|Толкование Снов|Dream Deciphering/i.test(item.name || "");
    const nullWarn = inNullField
      ? `<div class="pm-warn">Нуль-поле (Порог ${nullStrength}): продавливание возможно ТОЛЬКО в Усиленном режиме (Push) при эPR &gt; ${nullStrength} (эффект: эPR−${nullStrength}, мин. 1; +20 к Феноменам).</div>`
      : "";
    const drukhariPainWarn = drukhariPain.active
      ? `<div class="pm-note">Псайкер-Друкхари (${drukhariPain.painPoints} Боли): <b>+${drukhariPain.manifestBonus}</b> к манифестации и <b>+${drukhariPain.phenBonus}</b> к Феноменам (Феномен: 3 Боли / Прорыв: 6 Боли).</div>`
      : "";
    // Опц. правила Жабы: деление эPR (3) и Феномен при провале (1).
    const split = toadSplitOn(), failK = toadFailK();
    const psyMeta = {
      charVal, charAbbr, powerMod, natData, pathData, dynBonus, variantMods, isEldar,
      fatigueMod, felFatigueMod, split, failK,
      isWorldSinger, musicianVal: musicianInfo?.val ?? charVal,
      isWarlockOrSpirit, nonEldarDiscPen,
      drukhariPainBonus: drukhariPain.manifestBonus,
      basePR: Number(psy.rating) || 0,
      powerSys: { discipline: sys.discipline || "", testChar: sys.testChar || "", cor: !!sys.cor, divine: !!sys.divine, sustainable: !!sys.sustainable }
    };

    const worldSingerHtml = isWorldSinger ? `
        <div class="pm-row">
          <label><input id="psy-ws-musician" type="checkbox"/> Trade (Musician) (F) (${musicianInfo.val}) вместо ${esc(charAbbr)} (${charVal})</label>
        </div>
        <div class="pm-row">
          <label>Биом (Мировой Певец)</label>
          <select id="psy-ws-biome" class="pm-input pm-wide">
            ${WORLD_SINGER_BIOMES.map(b => `<option value="${esc(b.key)}" data-mod="${b.mod}">${esc(b.label)}</option>`).join("")}
          </select>
        </div>
        ${nonEldarDiscPen ? `<div class="pm-warn">Не-эльдар (Мировой Певец): постоянный штраф −30 к манифестации.</div>` : ""}
        <div class="pm-note" id="pm-ws-indirect-note">Вне природной местности психосила теряет свойство «Непрямое».</div>` : "";

    const warlockSpiritHtml = isWarlockOrSpirit ? `
        ${nonEldarDiscPen ? `<div class="pm-warn">Не-эльдар (${sys.discipline === "warlock" ? "Варлок" : "Провидец Духов"}): постоянный штраф −30 к манифестации.</div>` : ""}
        <div class="pm-row">
          <label><input id="psy-eldar-no-runes" type="checkbox"/> Без Эльдарских Рун (−10)</label>
        </div>
        <div class="pm-row">
          <label><input id="psy-eldar-no-lang" type="checkbox" ${defaultNoLang ? "checked" : ""}/> Без Linguistics (LamEldannar)+10 (−10)</label>
        </div>` : "";

    const discLabel = (PSY_DISCIPLINES?.[sys.discipline]?.label) || "";
    const typeLabel = (PSY_POWER_TYPES?.[sys.powerType]) || sys.powerType || "";
    const dmgLabel  = sys.damage ? ` · урон ${sys.damage}` : "";

    const content = `
      <div class="wh-psy-manifest">
        <div class="pm-header">
          <span class="pm-sigil">✨</span>
          <div class="pm-titles">
            <div class="pm-name">${esc(item.name)}</div>
            <div class="pm-sub">${[discLabel, typeLabel].filter(Boolean).join(" · ")}${dmgLabel}</div>
          </div>
          <span class="pm-nature" data-tooltip="Природа Дара">${NATx.label || nature}</span>
        </div>

        <div class="pm-preview">
          <div class="pm-prev-thr-wrap">
            <div class="pm-prev-lbl">Порог психотеста (${charAbbr})</div>
            <div class="pm-prev-thr" id="pm-thr">—</div>
          </div>
          <div class="pm-prev-meta">
            <div class="pm-prev-chip">эPR <b id="pm-epr">—</b></div>
            <div class="pm-prev-chip pm-prev-phen" id="pm-phen">—</div>
          </div>
        </div>

        <div class="pm-modes" role="group" aria-label="Режим">
          <button type="button" class="pm-mode" data-mode="safe" data-tooltip="эPR = ½ mPR (▲). Феномены не вызываются.">Безопасный</button>
          <button type="button" class="pm-mode is-on" data-mode="normal" data-tooltip="эPR = mPR. Феномен при дубле на успехе или 99.">Обычный</button>
          <button type="button" class="pm-mode" data-mode="push" data-tooltip="эPR = mPR + бонус Природы. Феномен гарантирован.">Усиленный</button>
        </div>
        <input type="hidden" id="psy-mode" value="normal"/>

        <div class="pm-row">
          <label>Манифест. PR</label>
          <select id="psy-pr" class="pm-input">${prOptions}</select>
          ${(NATx.pushBonusType === "choice") ? `
          <label class="pm-push-lbl" data-tooltip="Бонус к эPR в Усиленном режиме: +${NATx.pushPhenValue} к Феноменам за каждый пункт (стр. 289)">Усиление</label>
          <select id="psy-push-bonus" class="pm-input">
            ${Array.from({ length: NATx.pushChoiceMax || 4 }, (_, i) => `<option value="${i + 1}">+${i + 1}</option>`).join("")}
          </select>` : ""}
        </div>
        ${prWarn}
        ${nullWarn}
        ${drukhariPainWarn}
        ${worldSingerHtml}
        ${warlockSpiritHtml}
        ${split ? `
        <div class="pm-row">
          <label data-tooltip="Опц. правило 3 «Жабьей Книги»: каждый эPR, отданный тесту, даёт +10 к психотесту и не идёт в эффект. PR Усиленного режима всегда дают +5 и идут в эффект.">эPR → тест</label>
          <input id="psy-split" class="pm-input pm-num" type="number" value="0" min="0"/>
          <span class="pm-note" id="pm-split-eff"></span>
        </div>` : ""}

        <div class="pm-row">
          <label>Путь Силы</label>
          <select id="psy-path" class="pm-input pm-wide">${pathOptions}</select>
        </div>
        <div class="pm-row pm-rune-fate-row" style="display:none">
          <label><input id="psy-rune-fate-free" type="checkbox" checked/> Руна Судьбы: цена поддержания → 0 (на 1 манифестацию)</label>
        </div>
        <div class="pm-note pm-rune-note" style="display:none"></div>
        <div class="pm-row pm-sig-ledger" style="display:none">
          <label><input id="psy-sigillite-ledger" type="checkbox" checked/> Руна из Реестра (спишет ${Math.max(2, (Number(sys.prRequired) || 1) * 2)} Рун)</label>
        </div>
        ${isAstroPow ? `
        <div class="pm-row">
          <label>Дальность Астропатии</label>
          <select id="psy-astro-dist" class="pm-input pm-wide">
            ${ASTRO_DISTANCES.map(d => `<option value="${d.key}" ${d.key === "subsector" ? "selected" : ""}>${esc(d.label)}</option>`).join("")}
          </select>
        </div>
        <div class="pm-row">
          <label>Помехи Варпа</label>
          <select id="psy-astro-int" class="pm-input pm-wide">
            ${ASTRO_INTERFERENCE.map(x => `<option value="${x.key}">${esc(x.label)}</option>`).join("")}
          </select>
        </div>` : ""}
        ${profiles.length ? `
        <div class="pm-row">
          <label>Профиль</label>
          <select id="psy-profile" class="pm-input pm-wide">
            <option value="-1">Основной</option>
            ${profiles.map((p, i) => `<option value="${i}">${esc(p.label || ("Профиль " + (i + 1)))}${p.damage ? ` (${esc(p.damage)})` : ""}</option>`).join("")}
          </select>
        </div>` : `<input type="hidden" id="psy-profile" value="-1"/>`}
        ${variants.length ? `
        <div class="pm-row">
          <label>Вариация</label>
          <select id="psy-variant" class="pm-input pm-wide">
            <option value="-1">— нет —</option>
            ${variants.map((v, i) => `<option value="${i}">${esc(v.label || ("Вариация " + (i + 1)))}${v.testMod ? ` (${v.testMod >= 0 ? "+" : ""}${v.testMod})` : ""}</option>`).join("")}
          </select>
        </div>` : `<input type="hidden" id="psy-variant" value="-1"/>`}

        <details class="pm-adv">
          <summary>Дополнительно</summary>
          <div class="pm-row">
            <label>Мод. PR (±)</label>
            <input id="psy-pr-mod" class="pm-input pm-num" type="number" value="0" data-tooltip="Таланты/ситуации: каст по PR±N"/>
            <label>Доп. мод. теста</label>
            <input id="psy-mod" class="pm-input pm-num" type="number" value="0"/>
          </div>
          <div class="pm-row">
            <label>эPR урона</label>
            <input id="psy-pr-dmg" class="pm-input pm-num" type="number" value="0" min="0" data-tooltip="0 = полный эPR. Можно снизить эPR только для урона (мин. 1)"/>
            <label>эPR дальности</label>
            <input id="psy-pr-range" class="pm-input pm-num" type="number" value="0" min="0" data-tooltip="0 = полный эPR. Можно снизить эPR только для дальности (мин. 1)"/>
          </div>
        </details>
      </div>`;

    const dlg = new Dialog({
      title: `Манифестация: ${item.name}`,
      content,
      buttons: {
        cast: {
          icon: '<i class="fas fa-hat-wizard"></i>', label: "Психотест!",
          callback: async html => {
            await this._executePsychotest(item, {
              mPR:      parseInt(html.find("#psy-pr").val())     || minPR,
              prMod:    parseInt(html.find("#psy-pr-mod").val()) || 0,
              mode:     html.find("#psy-mode").val()             || "normal",
              path:     html.find("#psy-path").val()             || "",
              modifier: parseInt(html.find("#psy-mod").val())    || 0,
              eldar:    isEldar,
              pushChoice: parseInt(html.find("#psy-push-bonus").val()) || 1,
              damagePR: parseInt(html.find("#psy-pr-dmg").val())   || 0,
              rangePR:  parseInt(html.find("#psy-pr-range").val()) || 0,
              split:    parseInt(html.find("#psy-split").val())    || 0,
              profileIdx: parseInt(html.find("#psy-profile").val()) ?? -1,
              variantIdx: parseInt(html.find("#psy-variant").val()) ?? -1,
              sigilliteLedger: html.find("#psy-sigillite-ledger").is(":checked"),
              astroDist: html.find("#psy-astro-dist").val() || "",
              astroInt:  html.find("#psy-astro-int").val() || "",
              useMusician: html.find("#psy-ws-musician").is(":checked"),
              worldSingerBiome: html.find("#psy-ws-biome").val() || "none",
              noEldarRunes: html.find("#psy-eldar-no-runes").is(":checked"),
              noEldarLang:  html.find("#psy-eldar-no-lang").is(":checked"),
              runeFateFree: html.find("#psy-rune-fate-free").length ? html.find("#psy-rune-fate-free").is(":checked") : true
            });
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "cast",
      render: html => this._wirePsyManifestPreview(html, psyMeta, dlg)
    }, { classes: ["dialog", "wh-attack-dialog", "warhammer-dbc", "wh-holo", "wh-psy-dialog"], width: 400 });
    dlg.render(true);
  }

  // Живой предпросмотр окна манифестации: пилюли режима + пересчёт порога/эPR/Феномена.
  _wirePsyManifestPreview(html, m, dlg = null) {
    const el = html[0] ?? html;
    const q = (sel) => el.querySelector(sel);
    const modeInput = q("#psy-mode");

    const recalc = () => {
      const mode  = modeInput.value || "normal";
      const mPR0  = parseInt(q("#psy-pr")?.value) || 0;
      const prMod = parseInt(q("#psy-pr-mod")?.value) || 0;
      const mod   = parseInt(q("#psy-mod")?.value) || 0;
      const path  = q("#psy-path")?.value || "";
      const varIdx = parseInt(q("#psy-variant")?.value ?? "-1");
      const pMR = Math.max(0, mPR0 + prMod);

      let ePR = pMR, phenText = "", eprSuffix = "", pushPart = 0;
      if (mode === "safe") { ePR = Math.ceil(pMR / 2); phenText = "Феноменов нет"; }
      else if (mode === "normal") { ePR = pMR; phenText = m.isEldar ? "Феномен: дубль 66 / крит-провал" : "Феномен: дубль / 99"; }
      else {
        let pb = 0;
        if (m.natData.pushBonusType === "choice" || m.isEldar) pb = parseInt(q("#psy-push-bonus")?.value) || 1;
        else if (m.natData.pushBonusType === "roll") { pb = 0; eprSuffix = `+${m.natData.pushFormula || "1d5"}`; }
        else pb = m.natData.pushBonus || 0;
        ePR = pMR + pb;
        pushPart = pb;
        phenText = "Феномен гарантирован";
      }
      const pd = m.pathData[path] || { ePR: 0, testMod: 0, phenMod: 0, dyn: "" };
      const sigRow = el.querySelector(".pm-sig-ledger");
      if (sigRow) sigRow.style.display = (path === "sigilliteRunes") ? "" : "none";
      const runeFateRow = el.querySelector(".pm-rune-fate-row");
      if (runeFateRow) runeFateRow.style.display = (path === "runeFate" && m.powerSys?.sustainable) ? "" : "none";
      const runeNoteEl = el.querySelector(".pm-rune-note");
      if (runeNoteEl) {
        if (path === "runeFate" || path === "runeBattle") {
          const rChk = validateRunePowerWay(path, m.powerSys, m.basePR);
          runeNoteEl.textContent = rChk.ok ? rChk.note : `⚠ ${rChk.reason}`;
          runeNoteEl.className = rChk.ok ? "pm-note pm-rune-note" : "pm-warn pm-rune-note";
          runeNoteEl.style.display = "";
        } else {
          runeNoteEl.style.display = "none";
        }
      }
      ePR += pd.ePR || 0;
      const pathTest = (pd.testMod || 0) + (pd.dyn ? (m.dynBonus[pd.dyn] || 0) : 0);
      const varMod = (varIdx >= 0) ? (m.variantMods[varIdx] || 0) : 0;
      // Опц. правило 1 Жабы: при провале — Феномен на 100 − k×эPR (кроме Безопасного и Аэльдари).
      if (m.failK && mode === "normal" && !m.isEldar) phenText += ` / провал: ${Math.max(1, 100 - m.failK * ePR)}+`;
      // Опц. правило 3 Жабы: эPR → тест по +10, PR Усиления — по +5, без обычных +5 за эPR.
      let eprBonus = 5 * ePR, splitN = 0;
      if (m.split) {
        const inp = q("#psy-split");
        const cap = Math.max(0, Math.min(ePR - pushPart, ePR - 1));
        splitN = Math.max(0, Math.min(cap, parseInt(inp?.value) || 0));
        if (inp) inp.max = cap;
        eprBonus = 10 * splitN + 5 * pushPart;
        const eff = q("#pm-split-eff");
        if (eff) eff.textContent = `эффект: эPR ${ePR - splitN}`;
      }
      const useMus = m.isWorldSinger && Boolean(q("#psy-ws-musician")?.checked);
      const curCharVal = useMus ? m.musicianVal : m.charVal;
      const curFatMod = useMus ? (m.felFatigueMod || 0) : (m.fatigueMod || 0);
      const biomeSel = q("#psy-ws-biome");
      const biomeMod = m.isWorldSinger ? (parseInt(biomeSel?.options?.[biomeSel.selectedIndex]?.dataset?.mod || "0") || 0) : 0;
      const wsInd = q("#pm-ws-indirect-note");
      if (wsInd) wsInd.style.display = (m.isWorldSinger && (biomeSel?.value || "none") === "none") ? "" : "none";
      const eldarDiscPen = (m.nonEldarDiscPen || 0)
        + (m.isWarlockOrSpirit && q("#psy-eldar-no-runes")?.checked ? -10 : 0)
        + (m.isWarlockOrSpirit && q("#psy-eldar-no-lang")?.checked ? -10 : 0);
      const thr = curCharVal + eprBonus + mod + pathTest + m.powerMod + varMod + curFatMod + biomeMod + eldarDiscPen + (m.drukhariPainBonus || 0);

      q("#pm-thr").textContent = thr;
      q("#pm-epr").textContent = m.split && splitN ? `${ePR - splitN}${eprSuffix} (+${splitN} в тест)` : `${ePR}${eprSuffix}`;
      const phenEl = q("#pm-phen");
      phenEl.textContent = phenText;
      phenEl.classList.toggle("danger", mode === "push");
      phenEl.classList.toggle("safe", mode === "safe");
    };

    // Пилюли режима.
    el.querySelectorAll(".pm-mode").forEach(b => b.addEventListener("click", () => {
      el.querySelectorAll(".pm-mode").forEach(x => x.classList.remove("is-on"));
      b.classList.add("is-on");
      modeInput.value = b.dataset.mode;
      // Поле «Усиление» актуально только в Усиленном режиме.
      const pushLbl = el.querySelector(".pm-push-lbl");
      const pushSel = q("#psy-push-bonus");
      if (pushLbl && pushSel) { const on = b.dataset.mode === "push"; pushLbl.style.opacity = pushSel.style.opacity = on ? "1" : "0.4"; }
      recalc();
    }));
    el.querySelectorAll("select, input").forEach(inp => {
      inp.addEventListener("change", recalc);
      inp.addEventListener("input", recalc);
    });

    // Раскрытие «Дополнительно» — растянуть окно диалога под новый контент,
    // иначе блок обрезается.
    const details = el.querySelector(".pm-adv");
    if (details) {
      details.addEventListener("toggle", () => dlg?.setPosition?.({ height: "auto" }));
    }
    recalc();
  }

  async _executePsychotest(item, opts) {
    const sys      = item.system;
    const psy      = this.actor.system.psyker || {};
    const nature   = opts.eldar ? "ancientMastery" : (psy.class || "bound");
    const NAT      = PSY_NATURES[nature] || PSY_NATURES.bound;
    const PATH     = PSY_PATHS[opts.path] || PSY_PATHS[""];
    // Проверка ограничений Рун Судьбы / Битвы (Книга Аэльдари #2872–2875):
    // запрещено для Cor-сил и Божественных дисциплин (вкл. Ревенант, Фантасмагория); Руна Судьбы требует бPR 6+.
    const runeCheck = validateRunePowerWay(opts.path, sys, Number(psy.rating) || 0);
    if (!runeCheck.ok) {
      ui.notifications.warn(runeCheck.reason);
      return;
    }
    // Руны Судьбы/Битвы: манифестация только в Безопасном/Обычном режиме.
    let runeNote = runeCheck.note || "";
    if (PATH.runeMode && opts.mode === "push") {
      opts.mode = "normal";
      runeNote = `${runeNote ? `${runeNote} · ` : ""}Руна: Усиленный режим недоступен — использован Обычный.`;
    }
    const MODE     = PSY_MODES[opts.mode] || PSY_MODES.normal;
    const cast     = (sys.discipline === "worldSinger" && opts.useMusician)
      ? { key: "fel", val: worldSingerMusicianThreshold(this.actor).val, abbr: "Trade (Musician) (F)" }
      : this._resolvePsyCastAttr(sys);
    const charVal  = cast.val;
    const charAbbr = cast.abbr;

    // ── Эффективный Пси-Рейтинг и модификатор к броску Феноменов ──────────────
    // Манифест. PR с учётом модификатора (таланты/ситуации: PR±N), мин. 0.
    const prMod = opts.prMod || 0;
    const mPR   = Math.max(0, (opts.mPR || 0) + prMod);
    let ePR = mPR;
    let pushBonus = 0;
    let phenMod = 0;
    // Таланты: Technique Focus, Child of the Warp, Restraint, Favoured by the Warp, Sanctioned Discipline.
    const tpfx = talentPsyFx(this.actor, item, { mode: opts.mode });
    if (opts.mode === "safe") {
      // Restraint (стр. 101): эPR = тPR−3 вместо ½тPR, если так выгоднее.
      ePR = tpfx.restraint ? Math.max(Math.ceil(mPR / 2), mPR - 3) : Math.ceil(mPR / 2);
    } else if (opts.mode === "normal") {
      ePR = mPR;
      phenMod = NAT.normalPhenMod;
    } else { // push (Усиленный)
      if (NAT.pushBonusType === "roll") {
        const r = await new Roll(NAT.pushFormula).evaluate();
        pushBonus = r.total;
      } else if (NAT.pushBonusType === "choice") {
        pushBonus = Math.max(1, Math.min(NAT.pushChoiceMax || 4, opts.pushChoice || 1));
      } else pushBonus = NAT.pushBonus;
      ePR = mPR + pushBonus + tpfx.pushPR;
      phenMod = NAT.pushPhenType === "flat"
        ? NAT.pushPhenValue
        : NAT.pushPhenValue * pushBonus;
    }

    // ── Бонусы Пути Силы ──────────────────────────────────────────────────────
    ePR     += (PATH.ePR || 0) + (tpfx.ePR || 0);
    phenMod += (PATH.phenMod || 0) + tpfx.phenMod;

    // Книга Трона Revised (стр. 171): Продавливание Нуль-поля (Push + эPR > Порог → эффект эPR − Порог, мин. 1; +20 к Феноменам).
    const inNullField = !!this.actor.system.conditions?.nullField;
    const nullStrength = Number(this.actor.getFlag?.("warhammer-dbc", "nullFieldStrength")) || 6;
    let nullPushedNote = "";
    if (inNullField) {
      if (opts.mode !== "push" || ePR <= nullStrength) {
        ui.notifications.warn(`Нуль-поле (Порог ${nullStrength}): продавливание возможно ТОЛЬКО в Усиленном режиме (Push) при эPR > ${nullStrength} (получено: ${MODE.label}, эPR ${ePR}).`);
        return;
      }
      const origEPR = ePR;
      ePR = Math.max(1, ePR - nullStrength);
      phenMod += 20;
      nullPushedNote = `Нуль-поле (Порог ${nullStrength}) продавлено в Усиленном режиме: расчётный эPR <b>${origEPR} → ${ePR}</b>, <b>+20</b> к Феноменам (не забудьте штраф ауры на психотест).`;
    }
    // Пока псайкер поддерживает хотя бы одну психосилу: +10 на все Феномены (стр. 289)
    // + эффекты phenomenaMod поддерживаемых психосил (напр. Укрепить Вуаль) и ActiveEffect.
    const basePR = Number(psy.rating) || 0;
    const curPR  = Number(psy.currentRating) || 0;
    const sustainedPowers = this.actor.items.filter(i => i.type === "psychicPower" && i.system.isSustained);
    const sustainPhen = sustainedPowers.length ? 10 : 0;
    phenMod += sustainPhen;
    let sustainedPsyPhenMod = 0;
    for (const sp of sustainedPowers) {
      const spEv = evaluatePsyEffects(sp, {
        pr: Number(sp.system.manifestedEPR) || curPR || basePR,
        basePR,
        currentPR: curPR,
        deg: Number(sp.system.manifestedDoS) || 1,
        actor: this.actor
      });
      if (spEv.phenomenaMod) sustainedPsyPhenMod += spEv.phenomenaMod;
    }
    for (const ef of (this.actor.effects || [])) {
      if (!ef || ef.disabled || ef.isSuppressed) continue;
      const pe = ef.flags?.["warhammer-dbc"]?.psyEffect;
      if (pe?.phenomenaMod) sustainedPsyPhenMod += Number(pe.phenomenaMod) || 0;
    }
    if (sustainedPsyPhenMod) {
      phenMod += sustainedPsyPhenMod;
      tpfx.notes.push(`Психосилы: ${sustainedPsyPhenMod >= 0 ? "+" : ""}${sustainedPsyPhenMod} к Феноменам`);
    }
    // Liber Noctis: заряд Теней Колдуна Нострамо (+5 к манифестации / −10 к Феноменам) — на эту силу.
    const shadowCh = await import("../../nightlords/elite-consoles.mjs").then(m => m.takeShadowCharge(this.actor)).catch(() => ({ test: 0, phen: 0, note: "" }));
    phenMod += shadowCh.phen;
    // Книга Трона: снимаем накопленный пси-заряд Элитного Двигателя напрямую (работает и для несвязанных токенов).
    await import("../../loyalists/engine.mjs").then(m => m.takeLoyalEngineCharge(this.actor, "psy")).catch(() => null);
    const pathLabel = PATH.label || "";
    // Проверка Телесной Конверсии: недоступна Астартес, демонам и одержимым (стр. 291).
    let corpusAllowed = !!PATH.corpusConversion;
    let corpusBlockNote = "";
    if (corpusAllowed) {
      const raceK = this.actor.system.race || "";
      const isDaemonOrAstartes = raceK === "astartes" || this.actor.type === "daemon" || this.actor.type === "demonPrince"
        || this.actor.items.some(i => i.type === "trait" && /Daemonic|Демон|Possessed|Одержим|Black Carapace/i.test(i.name || ""));
      if (isDaemonOrAstartes) {
        corpusAllowed = false;
        corpusBlockNote = "Телесная Конверсия недоступна Астартес, демонам и одержимым — эффект Пути не применён.";
        ui.notifications.warn(corpusBlockNote);
      }
    }
    // Динамический бонус Пути от характеристики
    const pathDynMod = PATH.dynamicTestMod
      ? (this.actor.system.characteristics[PATH.dynamicTestMod]?.bonus ?? 0) : 0;

    // Психофокус: отдельный тест W+0 (свободное действие, 1/ход). Успех → +10,
    // крит. успех → +15, крит. провал → −10 (по общим правилам стр. 25).
    let focusMod = 0, focusNote = "", focusRoll = null;
    if (PATH.focusTest) {
      const wpv   = this.actor.system.characteristics.wp?.total ?? 0;
      const wpFat = this._getFatiguePenalty("wp");
      const fThr  = wpv + wpFat;
      focusRoll   = await new Roll("1d100").evaluate();
      const fv    = focusRoll.total;
      const ft    = evalTest(fv, fThr, testOpts(this.actor, "wp"));
      if (ft.critSuccess)   focusMod = 15;
      else if (ft.success)  focusMod = 10;
      else if (ft.critFail) focusMod = -10;
      const fWord = ft.critSuccess ? "крит. успех" : ft.success ? "успех" : ft.critFail ? "крит. провал" : "провал";
      const fCls  = focusMod >= 0 ? "roll-success" : "roll-failure";
      focusNote = `<div class="roll-defense-note">${rollIcon("spark","#c98bff")}Психофокус (W ${fThr}): бросок <b>${fv}</b> → <span class="${fCls}">${fWord}${focusMod ? `, ${focusMod > 0 ? "+" : ""}${focusMod}` : ", без бонуса"}</span> к психотесту. <i>(свободное действие, 1/ход, в свой Ход)</i></div>`;
    }
    const pathTestMod = (PATH.testMod || 0) + pathDynMod + focusMod;

    const actorUpdates = {}; // накопленные изменения (Порча Варп-Шока, Раны Конверсии)

    // ── Опциональные правила «Жабьей Книги Псайкеров» (настройки мира) ───────
    const toadNotes = [];
    // Опц. правило 2: +2×бPR ко всем броскам Феноменов от психотестов.
    if (toadBprOn() && (psy.rating || 0) > 0) {
      phenMod += 2 * psy.rating;
      toadNotes.push(`+${2 * psy.rating} к Феноменам (2×бPR)`);
    }
    // Опц. правило 3: эPR делится на тест (+10 за PR) и эффект; PR Усиления — +5 и в эффект.
    const fullEPR  = ePR;                       // вся зачерпнутая сила — для ступени Феномена
    const pushPart = opts.mode === "push" ? pushBonus + (tpfx.pushPR || 0) : 0;
    const splitOn  = toadSplitOn();
    const split    = splitOn ? Math.max(0, Math.min(opts.split || 0, ePR - pushPart, ePR - 1)) : 0;
    const eprTest  = splitOn ? 10 * split + 5 * pushPart : 5 * ePR;
    ePR -= split;
    if (splitOn && (split || pushPart)) toadNotes.push(`эPR ${fullEPR}: ${split} в тест (+${10 * split})${pushPart ? `, Усиление ${pushPart} (+${5 * pushPart})` : ""}, ${ePR} в эффект`);

    // ── Эффективный PR по аспектам ─────────────────────────────────────────────
    // Псайкер может независимо снизить эPR для урона и дальности (минимум 1),
    // не трогая эPR психотеста. 0 в диалоге = использовать полный эPR.
    const clampPR  = (v) => (v > 0 ? Math.max(1, Math.min(ePR, v)) : ePR);
    const damagePR = clampPR(opts.damagePR || 0);
    const rangePR  = clampPR(opts.rangePR  || 0);
    const aspectsDiffer = damagePR !== ePR || rangePR !== ePR;

    // ── Профиль атаки и вариация броска ────────────────────────────────────────
    // Если выбран доп. профиль — берём его урон/тип/пробитие/свойства/урон-в-хар-ку,
    // иначе основной. Вариация добавляет свой модификатор к психотесту.
    const profile = (opts.profileIdx >= 0) ? (sys.profiles || [])[opts.profileIdx] : null;
    const atk = profile ? {
      damage:    profile.damage, damageType: profile.damageType || "energy",
      pen:       Number(profile.penetration) || 0,
      penF:      profile.penFormula || "",
      sub:       profile.damageSubtype || "",
      props:     (Array.isArray(profile.weaponProps) && profile.weaponProps.length)
        ? profile.weaponProps
        : _parsePsyPropsText(profile.propsText),
      charStat:  profile.charDamageStat || "",
      charForm:  profile.charDamageFormula || "",
      label:     profile.label || "профиль"
    } : {
      damage:    sys.damage, damageType: sys.damageType || "energy",
      pen:       Number(sys.penetration) || 0,
      penF:      sys.penFormula || "",
      sub:       sys.damageSubtype || "",
      props:     sys.weaponProps || [],
      charStat:  sys.charDamageStat || "",
      charForm:  sys.charDamageFormula || "",
      label:     "основной"
    };
    const variant    = (opts.variantIdx >= 0) ? (sys.variants || [])[opts.variantIdx] : null;
    const variantMod = Number(variant?.testMod) || 0;

    const powerMod  = (sys.testMod || 0) + tpfx.testMod; // свой мод силы + Technique Focus
    const fatKey = cast.key === "psyniscience" ? "per" : (cast.key === "logic" ? "int" : cast.key);
    const fatigueMod = this._getFatiguePenalty(fatKey);   // стр. 43
    // Книга Аэльдари (docx): Порча мешает Древнему Мастерству (−Cor.b × 10 к психотесту).
    const eldarCorPen = opts.eldar ? -(Math.floor((Number(this.actor.system.corruption?.value) || 0) / 10) * 10) : 0;

    // Книга Трона Revised (стр. 143–144): Родная Землюшка — бонус Linguistics (Fenrisian) для Темпестас/Прорицания/Криомантии.
    let nativeSoilBonus = 0, nativeSoilNote = "";
    if (PATH.nativeSoil) {
      const discOk = sys.discipline === "divination" || sys.discipline === "cryomancy" || /Темпестас|Tempestas/i.test(sys.subtype || "");
      if (discOk) {
        const gLing = this.actor.system.groupSkills?.linguistics;
        const legacyLing = this.actor.system.skills?.linguistics;
        const lSpecs = Array.isArray(gLing) ? gLing
          : (Array.isArray(legacyLing?.specs) ? legacyLing.specs : (Array.isArray(legacyLing?.specializations) ? legacyLing.specializations : []));
        const rankAdv = { knows: 0, trained: 10, veteran: 20, expert: 30, master: 40 };
        for (const sp of lSpecs) {
          if (!/fenris|фенрис/i.test(sp?.specialty || sp?.name || sp?.spec || "")) continue;
          const rStr = typeof sp?.rank === "string" ? sp.rank.toLowerCase() : "";
          const adv = (rStr in rankAdv) ? rankAdv[rStr] : (Number(sp?.adv ?? sp?.bonus ?? -1));
          const rankNum = Number(sp?.rank ?? sp?.level ?? 0) || 0;
          if (sp?.mastery || rStr === "master" || rankNum >= 5 || adv >= 40) nativeSoilBonus = Math.max(nativeSoilBonus, 15);
          else if (rStr === "veteran" || rStr === "expert" || rankNum >= 3 || adv >= 20) nativeSoilBonus = Math.max(nativeSoilBonus, 10);
          else if (rStr === "knows" || rStr === "trained" || rankNum >= 1 || adv >= 0) nativeSoilBonus = Math.max(nativeSoilBonus, 5);
        }
        if (nativeSoilBonus) nativeSoilNote = `Родная Землюшка (Linguistics Fenrisian): <b>+${nativeSoilBonus}</b> к психотесту`;
      }
    }

    // Астропатия (стр. 184): модификаторы дальности и помех к психотесту и искажению.
    const astroDistObj = ASTRO_DISTANCES.find(d => d.key === opts.astroDist) || null;
    const astroIntObj = ASTRO_INTERFERENCE.find(x => x.key === opts.astroInt) || null;
    const astroTestMod = (astroDistObj?.testMod || 0) + (astroIntObj?.testMod || 0);
    const astroDistMod = (astroDistObj?.distMod || 0) + (astroIntObj?.distMod || 0);

    // Псайкер-Друкхари (Ответвления #71): +2×P к Манифестации и +2×P к Феноменам.
    const drukhariPain = drukhariPsyPainMods(this.actor);
    if (drukhariPain.active) {
      phenMod += drukhariPain.phenBonus;
    }
    // Эльдарские дисциплины: Мировой Певец (биом / −30 не-эльдарам / потеря «Непрямое»), Варлок / Провидец Духов (−30 / −10 / −10).
    const aeldariDisc = computeAeldariDisciplineMods(this.actor, sys.discipline || "", {
      biome: opts.worldSingerBiome || "none",
      noRunes: Boolean(opts.noEldarRunes),
      noLang: Boolean(opts.noEldarLang)
    });

    const threshold = charVal + eprTest + (opts.modifier || 0) + pathTestMod + nativeSoilBonus + astroTestMod + powerMod + variantMod + fatigueMod + shadowCh.test + eldarCorPen + aeldariDisc.totalMod + drukhariPain.manifestBonus;
    const roll = await new Roll("1d100").evaluate();
    const rv   = roll.total;
    // Unnatural по характеристике психотеста (стр. 25); у Псинауки/Порчи его нет, у Логики — Интеллект.
    const unKey = (cast.key === "psyniscience" || cast.key === "cor") ? null : fatKey;
    // Книга Трона Revised, гл. V: запретные дисциплины, еретические Пути, Сигиллиты, Астропатия.
    const loyalNotes = [];
    if (eldarCorPen) loyalNotes.push(`Порча Аэльдари: штраф <b>${eldarCorPen}</b> к Древнему Мастерству (−Cor.b×10)`);
    if (drukhariPain.active) loyalNotes.push(`Псайкер-Друкхари (${drukhariPain.painPoints} Боли): <b>+${drukhariPain.manifestBonus}</b> к манифестации, <b>+${drukhariPain.phenBonus}</b> к Феноменам`);
    for (const dn of aeldariDisc.notes) loyalNotes.push(esc(dn));
    if (opts.eldar && curPR < 0) loyalNotes.push(`<b>тPR &lt; 0 (${curPR}):</b> 1 непоглощаемый E/ход до 0 Ран (Древнее Мастерство)`);
    if (nullPushedNote) loyalNotes.push(nullPushedNote);
    if (nativeSoilNote) loyalNotes.push(nativeSoilNote);
    const isLoyal = this.actor.system.alignment === "loyalist";
    if (shadowCh.note) loyalNotes.push(shadowCh.note);
    if (isLoyal && PATH.loyalSin) loyalNotes.push(`<b>Путь «${PATH.label}» — Прегрешение</b> независимо от Добродетели; пуритане считают его ересью`);
    if (PATH.litanyLimit) {
      const isRare = ["cryomancy", "fulmination", "malediction", "pyromancy", "bloodMagic"].includes(sys.discipline);
      if (sys.action === "full" || sys.action === "reaction" || isRare) {
        loyalNotes.push(`⚠️ Литании Санкционирования (стр. 131): силы Полного действия, Реакции и Редких дисциплин этим Путём усиливать нельзя.`);
      }
    }
    // Единый пул Рун Сигиллитов (`leng`, стр. 169): списываем (треб. бPR × 2, мин. 2) ТОЛЬКО для Рун из Реестра.
    const curCorVal = Number(this.actor.system.corruption?.value) || 0;
    if (opts.path === "sigilliteRunes") {
      if (opts.sigilliteLedger !== false) {
        const { engineValue, setEngineValue } = await import("../../loyalists/engine.mjs");
        const runeCost = Math.max(2, (Number(sys.prRequired) || 1) * 2);
        const curPool = engineValue(this.actor);
        const nextPool = Math.max(0, curPool - runeCost);
        await setEngineValue(this.actor, nextPool);
        loyalNotes.push(`Рунный Реестр: списано <b>${runeCost}</b> Рун (треб. бPR ${sys.prRequired || 1}×2; остаток: <b>${nextPool}</b>${curPool < runeCost ? " — нехватка Рун!" : ""})`);
      } else {
        loyalNotes.push(`Руны Сигиллитов: обычная выученная психосила — Руны Реестра не тратятся.`);
      }
      if (curCorVal >= 31) {
        loyalNotes.push(`Нестабильность Шифра (Cor ${curCorVal} ≥ 31): модификатор Прорывов от Рун отключён${rv >= 96 && rv <= 99 ? "; бросок 96–99 → <b>+1 Порча от Провала</b>" : ""}.`);
        if (rv >= 96 && rv <= 99) {
          actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + 1;
        }
      }
    }

    const astralFatigue = /Астральн(ая Телепатия|ый Слушатель)|Astral (Telepathy|Listener)/i.test(item.name);
    const astralDistort = /Астральн(ая Телепатия|ый Слушатель)|Astral (Telepathy|Listener)|Толкование Снов|Dream Deciphering/i.test(item.name);
    let { success, deg } = evalTest(rv, threshold, { ...testOpts(this.actor, fatKey), unnatural: unKey ? unnaturalRating(this.actor, unKey) : 0 });
    // Книга Аэльдари (docx): Безопасный режим — авто-успех до проверок последствий успеха, число успехов = ½ тPR (окр. ▲).
    if (opts.eldar && opts.mode === "safe") {
      success = true;
      deg = Math.max(1, Math.ceil(mPR / 2));
    }
    const allRolls = focusRoll ? [roll, focusRoll] : [roll];

    // Книга Трона Revised (стр. 132): Запретные дисциплины лоялистов.
    if (isLoyal) {
      const disc = sys.discipline || "";
      const sub = sys.subtype || "";
      const isDivine = ["slaanesh", "nurgle", "tzeentch", "toadSlaanesh", "toadNurgle", "toadTzeentch"].includes(disc);
      if (isDivine) {
        const cr = await new Roll("1d5").evaluate(); allRolls.push(cr);
        actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + cr.total;
        loyalNotes.push(`<b>Запретная Божественная дисциплина:</b> тяжкое Прегрешение и <b>+${cr.total} Порчи от Провала</b> (1d5).`);
      } else if (disc === "sorcery" || disc === "toadSorcery") {
        if (success) {
          actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + 1;
          loyalNotes.push(`<b>Колдовство (только Радикалы):</b> +1 Порча от Провала за успешную манифестацию (пуритане карают как ересь).`);
        } else {
          loyalNotes.push(`<b>Колдовство:</b> доступно только Радикалам (пуритане карают как ересь).`);
        }
      } else if (disc === "daemonology") {
        if (/Пагубн|Malefic/i.test(sub)) {
          let addC = 0;
          if (curCorVal <= 29) { const cr = await new Roll("1d5").evaluate(); allRolls.push(cr); addC = cr.total; }
          else if (curCorVal <= 59) addC = 1;
          if (addC) actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + addC;
          loyalNotes.push(`<b>Пагубная Демонология (только Радикалы):</b>${addC ? ` <b>+${addC} Порчи от Провала</b>` : ""} (+1 за час поддержания).`);
        } else if (curCorVal >= 30) {
          loyalNotes.push(`<b>Чистая Демонология (Cor ${curCorVal} ≥ 30):</b> обжигает псайкера по правилам корбука (стр. 309).`);
        }
      } else if (disc === "bloodMagic") {
        const gs = this.actor.system.geneSeed || {};
        const isIX = /Кровав\w*\s+Ангел|Blood\s+Angel|Сангвин|\bIX\b/i.test(
          `${gs.chapter || ""} ${gs.legion || ""} ${gs.cultureChapter || ""} ${gs.cultureLegion || ""} ${this.actor.system.chapter || ""} ${this.actor.system.legion || ""} ${this.actor.system.archetype || ""}`
        );
        if (isIX) {
          loyalNotes.push(`Сангвинария (IX Легион): без Порчи при использовании крови врагов в бою (−10 соц. тесты с пуританами при раскрытии).`);
        } else if (success) {
          actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + 1;
          loyalNotes.push(`<b>Магия Крови (приравнена к Колдовству):</b> только Радикалам; <b>+1 Порча от Провала</b>.`);
        }
      }
    }
    // Книга Трона Revised, гл. V (стр. 183–184): Астропатия — цена и искажение посланий.
    if (astralFatigue) {
      const { addFatigue } = await import("../../combat/fatigue.mjs");
      await addFatigue(this.actor, 1);
      loyalNotes.push("Астропатия: <b>+1 Усталость</b>; важное послание (решает ГМ) — тест T+0, провал → <b>1d5 временного урона к W</b> (1/сутки покоя; при 96–00 или 5+ Провалах −1 W навсегда).");
    }
    if (astralDistort) {
      if (astroDistObj) loyalNotes.push(`Дальность: ${esc(astroDistObj.label)} (доставка: ${esc(astroDistObj.time)}).`);
      if (success && deg >= 3) {
        loyalNotes.push(`Искажение послания: <b>3+ Успеха — послание доходит чисто!</b>`);
      } else if (!success && deg >= 3) {
        const { ASTRO_DISTORTION } = await import("../../constants/psyker.mjs");
        const d = ASTRO_DISTORTION.at(-1);
        loyalNotes.push(`Искажение послания (<b>3+ Провала — авто-Крик 10+</b>): <b>${esc(d.name)}.</b> ${d.text}`);
      } else {
        const { ASTRO_DISTORTION } = await import("../../constants/psyker.mjs");
        let formula = "1d8";
        if (!success) {
          const extra = Math.max(0, deg - 1) + astroDistMod;
          formula = extra > 0 ? `1d10 + ${extra}` : (extra < 0 ? `1d10 - ${Math.abs(extra)}` : "1d10");
        } else {
          formula = astroDistMod > 0 ? `1d8 + ${astroDistMod}` : (astroDistMod < 0 ? `1d8 - ${Math.abs(astroDistMod)}` : "1d8");
        }
        const dr = await new Roll(formula).evaluate();
        allRolls.push(dr);
        let resVal = Math.max(1, dr.total);
        // Успешный тест не может вызвать 9 или 10+ без модификаторов шторма или отсутствия ретранслятора (стр. 184).
        if (success && !astroIntObj?.breaksCap) resVal = Math.min(8, resVal);
        const d = ASTRO_DISTORTION.find(x => resVal >= x.min && resVal <= x.max) || ASTRO_DISTORTION.at(-1);
        loyalNotes.push(`Искажение послания (${formula} = ${resVal}): <b>${esc(d.name)}.</b> ${d.text}`);
      }
    }

    // Телесная Конверсия (стр. 291): при Успехе +T.b Успехов ценой 1d10 урона в характеристику T.
    let corpusTDmg = 0, corpusAddDeg = 0;
    if (corpusAllowed && success) {
      const tbVal = this.actor.system.characteristics?.t?.bonus ?? 0;
      corpusAddDeg = tbVal;
      deg += corpusAddDeg;
      const cRoll = await new Roll("1d10").evaluate();
      allRolls.push(cRoll);
      corpusTDmg = cRoll.total;
      const curTDmg = Number(this.actor.system.charDamage?.t) || 0;
      actorUpdates["system.charDamage.t"] = curTDmg + corpusTDmg;
    } else if (PATH.woundCost) {
      Object.assign(actorUpdates, _computeWoundDamage(this.actor.system, PATH.woundCost));
    }

    // ── Авто-урон (для атакующих сил и любых сил с заполненным уроном при успехе) ──
    // Формулы книги (2×PR, ½PR (окр.▲), PRd10, Cor.b, Успехи) считаются от эPR
    // урона: Pen, рейтинги свойств (Blast (PR)) и сама формула урона.
    const shootType  = sys.shootSubtype || "";
    const isDamaging = Boolean(atk.damage) || ["attack", "psychicShoot", "psychicBlade"].includes(sys.powerType) || !!shootType;
    const fCtx       = { pr: damagePR, basePR, currentPR: curPR, deg: success ? deg : 0, dof: success ? 0 : deg, actor: this.actor };
    if (atk.penF) atk.pen = psyValue(atk.penF, fCtx) ?? atk.pen;
    const atkProps   = resolveWeaponPropsList(resolvePsyProps(atk.props, fCtx));   // свойства атаки (профиля)
    const wpAuto     = aggregateAuto(atkProps);
    const attackerTokenUuid = (this.actor.token ?? this.actor.getActiveTokens?.()[0]?.document)?.uuid || "";
    const targetDocs = [...(game.user?.targets ?? [])].map(t => t.document).filter(Boolean);
    let damageSection = "";
    if (success && isDamaging && atk.damage) {
      const dmgBase = psyExpr(atk.damage, fCtx);
      const dmgFormula = dmgBase ? applyDamageDiceMods(dmgBase, wpAuto) : null;
      // Число попаданий по типу Психострельбы (стр. 290): Снаряд/Взрыв/Дыхание — 1;
      // Обстрел (короткая очередь) — по 1 за нечётный Успех = ceil(deg/2);
      // Шторм (длинная очередь) — по 1 за каждый Успех = deg.
      let hits = 1, hitsNote = "";
      if (shootType === "barrage") { hits = Math.max(1, Math.ceil(deg / 2)); hitsNote = `Психический Обстрел: <b>${hits}</b> попад. (по 1 за нечётный из ${deg} Успехов).`; }
      else if (shootType === "storm") { hits = Math.max(1, deg); hitsNote = `Психический Шторм: <b>${hits}</b> попад. (по 1 за каждый из ${deg} Успехов).`; }
      else if (shootType === "breath") hitsNote = "Психическое Дыхание: попадание по всем целям под шаблоном, кто не прошёл тест A+0.";
      // Место попадания — реверс психотеста (как у стрельбы); Взрыв/Дыхание/Спрей
      // всегда в Торс (стр. 34); 3-е и далее попадания очереди — в Торс.
      const areaHit = ["blast", "breath"].includes(shootType) || atkProps.some(p => p.key === "blast" || p.key === "spray");
      const locRoll = reverseRoll(rv);
      const baseLoc = areaHit ? "Торс" : (HIT_LOCATIONS.find(l => locRoll >= l.min && locRoll <= l.max)?.label ?? "Торс");
      const locFor  = (h) => (hits > 1 && h >= 2) ? "Торс" : baseLoc;
      const hordeHits = (atkProps.find(p => p.key === "blast")?.rating || 0) + (atkProps.some(p => p.key === "flame") ? 1 : 0);
      try {
        if (!dmgFormula) throw new Error(`формула «${atk.damage}» требует выбора (X/?)`);
        const dtLabel = DAMAGE_TYPES[atk.damageType] || atk.damageType;
        const pen     = atk.pen;
        const hitLines = [];
        for (let h = 0; h < hits; h++) {
          const dmgRoll = await new Roll(dmgFormula).evaluate();
          allRolls.push(dmgRoll);
          // Экстремальный урон (стр. 34): куб урона на максимуме (или ≥ Extreme (X)).
          let extreme = false;
          for (const term of dmgRoll.terms) {
            if (!term.faces || !term.results) continue;
            const thr = wpAuto.extremeThreshold < 10 ? wpAuto.extremeThreshold : term.faces;
            if (term.results.some(r => r.active && r.result >= thr)) extreme = true;
          }
          if (this.actor.system?.minorNpc && !(wpAuto.extremeThreshold < 10)) extreme = false;
          const loc = locFor(h);
          let exLine = "";
          if (extreme) {
            const ex = await new Roll("1d5").evaluate();
            allRolls.push(ex);
            const crit = getCriticalEffect(atk.damageType, loc, ex.total);
            exLine = `<div class="roll-crit-effect">Экстремальный урон ${ex.total}${crit ? `: ${crit}` : ""}</div>`;
          }
          hitLines.push(`
            <div class="roll-damage-hit">
              <span>${hits > 1 ? `Попадание #${h + 1}` : "Урон"} (${esc(dtLabel)}${atk.sub ? `(${esc(atk.sub)})` : ""}, Проб. ${pen}): <b>${dmgRoll.total}</b></span>
              <button class="wh-apply-dmg-btn" type="button"
                data-damage="${dmgRoll.total}" data-penetration="${pen}"
                data-damage-type="${esc(atk.damageType)}" data-subtype="${esc(atk.sub || "")}" data-hit-location="${esc(loc)}"
                data-weapon-name="${esc(item.name)}" data-attacker="${esc(this.actor.name)}"
                data-attacker-token="${esc(attackerTokenUuid)}"
                data-felling="${wpAuto.fellingRating}" data-primitive="${wpAuto.primitive ? 1 : 0}"
                data-ignore-shield="${wpAuto.ignoreShield ? 1 : 0}" data-ignore-hand-shield="${wpAuto.ignoreHandShield ? 1 : 0}"
                data-warp-soak="${wpAuto.warpSoak ? 1 : 0}" data-lance="${wpAuto.lance ? 1 : 0}"
                data-power-field="${wpAuto.powerField ? 1 : 0}" data-melta="${wpAuto.melta || wpAuto.meltaShort ? 1 : 0}"
                data-sanctified="${wpAuto.sanctified ? 1 : 0}" data-force="${wpAuto.forcePR ? 1 : 0}"
                data-extreme="${extreme ? 1 : 0}"
                data-devastating="${wpAuto.devastatingRating || 0}" data-horde-hits="${hordeHits}"
                data-change-rating="${wpAuto.changeRating || 0}" data-bane-rating="${wpAuto.baneRating || 0}"
                data-distortion="${wpAuto.distortionRating > 0 ? 1 : 0}"
                data-distortion-rating="${wpAuto.distortionRating || 0}"
                data-blast="${areaHit ? 1 : 0}">
                ${dmgRoll.total} → ${esc(loc)}
              </button>
              ${exLine}
            </div>`);
        }
        const applyAllBtn = hits > 1
          ? `<button class="wh-apply-all-btn" type="button" data-tooltip="Применить все попадания к цели">Применить всё (${hits})</button>`
          : "";
        damageSection = `
          <div class="roll-damage-section roll-apply-dmg-section">
            ${hitsNote ? `<div class="roll-threshold" style="font-size:0.82em;">${hitsNote}${profile ? ` Профиль «${esc(atk.label)}».` : ""}${hits > 1 ? " Вторичные цели (в 2м) — попадания в Торс." : ""}</div>` : (profile ? `<div class="roll-threshold" style="font-size:0.82em;">Профиль «${esc(atk.label)}».</div>` : "")}
            ${!areaHit ? `<div class="roll-threshold" style="font-size:0.82em;">Место попадания: <b>${esc(baseLoc)}</b> (реверс ${locRoll}). Психострельба попадает автоматически и не бывает Избирательной (стр. 290).</div>` : ""}
            ${hitLines.join("")}
            ${applyAllBtn}
          </div>`;
      } catch(e) {
        ui.notifications.warn(`Не удалось бросить урон психосилы: ${atk.damage}`);
        console.error(e);
      }
    }

    // ── Урон в характеристику (если задан) ─────────────────────────────────────
    let charDamageSection = "";
    let charDamageRollTotal = null;
    if (success && atk.charStat && atk.charForm) {
      try {
        const cdRoll = await new Roll(psyExpr(atk.charForm, fCtx) ?? "0").evaluate();
        allRolls.push(cdRoll);
        charDamageRollTotal = cdRoll.total;
        const cdAbbr = CHARACTERISTICS[atk.charStat]?.abbr || atk.charStat.toUpperCase();
        charDamageSection = `
          <div class="roll-damage-section">
            <div class="roll-damage-label">Урон в характеристику <b>${esc(cdAbbr)}</b>: <b>${cdRoll.total}</b></div>
            <div class="roll-threshold" style="font-size:0.82em;">Примените к соответствующей характеристике цели (минуя Раны).</div>
          </div>`;
      } catch(e) {
        ui.notifications.warn(`Не удалось бросить урон в характеристику: ${atk.charForm}`);
      }
    }

    // ── Оценка структурированных эффектов психосилы, сводные бейджи и 1-клик действия ─
    const effectCtx = { ...fCtx, pr: ePR };
    const psyEval = evaluatePsyEffects(item, effectCtx);
    const durInfo = resolvePsyDurationRounds(sys.duration, effectCtx);
    const summaryChips = buildPsySummaryChips(psyEval, sys);
    const psyChipsSection = summaryChips.length
      ? `<div class="wh-psy-chips">${summaryChips.map(ch => `<span class="wh-psy-chip wh-psy-chip-${esc(ch.tone)}">${esc(ch.text)}</span>`).join("")}</div>`
      : "";
    const psyActionsSection = success
      ? buildPsyActionButtonsHtml(item, psyEval, durInfo, {
          casterActorUuid: this.actor.uuid || "",
          charDamageStat: atk.charStat || psyEval.charDamageStat,
          charDamageFormula: atk.charForm ? (psyExpr(atk.charForm, fCtx) || atk.charForm) : psyEval.charDamageFormula,
          charDamageRolled: charDamageRollTotal
        })
      : "";

    // ── Свойства атаки психосилы: памятки + кнопки эффектов на цель ─────────────
    let attackPropsSection = "";
    if (success && isDamaging && atkProps.length) {
      const propBlock  = buildPropertyChatBlock(atkProps);
      const effectBtns = buildTargetEffectButtons(atkProps, { hit: true, netDamageKnown: false });
      attackPropsSection = (propBlock || "") + (effectBtns || "");
    }

    // ── Встречный тест цели (стр. 25) ─────────────────────────────────────────
    // Психо-встречный проваливается сам, если провален психотест; иначе цель
    // бросает свой тест кнопкой (кто владеет целью или ГМ).
    let opposedSection = "";
    const opp = sys.opposed || {};
    if (opp.char) {
      const oppLabel = `${CHARACTERISTICS[opp.char]?.abbr ?? opp.char.toUpperCase()}${opp.mod >= 0 ? "+" : ""}${opp.mod || 0}`;
      opposedSection = success
        ? `<div class="roll-damage-section psy-opposed">
             <div class="roll-section-head">Встречный тест${opp.safe ? " (безопасный, vss)" : ""}: цель — <b>${oppLabel}</b></div>
             <button class="wh-psy-oppose-btn" type="button"
               data-caster="${this.actor.uuid}" data-power="${esc(item.name)}" data-deg="${deg}" data-threshold="${threshold}"
               data-char="${opp.char}" data-mod="${opp.mod || 0}" data-safe="${opp.safe ? 1 : 0}">
               ${rollIcon("spark","#c98bff")}Сопротивление цели: ${oppLabel}
             </button>
             <div class="roll-threshold" style="font-size:0.8em;">Отметьте цель (или выделите её токен) и нажмите — бросок за цель.</div>
           </div>`
        : `<div class="roll-threshold" style="font-size:0.82em;">Встречный тест не нужен: провал психотеста проваливает встречный (стр. 25).</div>`;
    }

    // ── Поддержание: успешная поддерживаемая сила встаёт на поддержание ──────
    // Аэльдари Push (Книга Аэльдари): выдаёт Цикл (бPR) ДО оценки бесплатного поддержания!
    // Цикл (X) (стр. 290): при эPR ≥ X поддержание бесплатно (не снижает тPR),
    // не более ½I.b (▲) таких сил; Малые психосилы в этот лимит не входят.
    const eldarPushCycle = (opts.eldar && opts.mode === "push") ? Math.max(1, basePR) : 0;
    let sustainLine = "";
    if (success && sys.sustainable) {
      if (!sys.isSustained) {
        const minor = /Малые/i.test(sys.subtype || "");
        const baseCyc = Number(sys.cycle) || 0;
        const cyc = eldarPushCycle > 0
          ? (baseCyc > 0 ? Math.min(baseCyc, eldarPushCycle) : eldarPushCycle)
          : baseCyc;
        const freeUsed = this.actor.items.filter(i => i.type === "psychicPower" && i.system.isSustained
          && i.system.cycleFree && !/Малые/i.test(i.system.subtype || "")).length;
        const freeMax = Math.ceil((this.actor.system.characteristics?.int?.bonus ?? 0) / 2);
        const runeFateFree = opts.path === "runeFate" && opts.runeFateFree !== false;
        const cycleFree = runeFateFree || (cyc > 0 && ePR >= cyc && (minor || freeUsed < freeMax));
        await item.update({
          "system.isSustained": true,
          "system.cycleFree": cycleFree,
          "system.manifestedEPR": ePR,
          "system.manifestedBPR": basePR,
          "system.manifestedDoS": deg
        });
        const sustainCostNow = cycleFree ? 0 : (sys.sustainCost ?? 1);
        const nextCurPR = curPR - sustainCostNow;
        const negWarn = (opts.eldar && nextCurPR < 0)
          ? ` · <span style="color:#ff8a7a;"><b>тPR ${nextCurPR} &lt; 0: 1 непоглощаемый E/ход до 0 Ран!</b></span>`
          : "";
        sustainLine = `<div class="roll-threshold" style="font-size:0.85em;">${rollIcon("spark","#c98bff")}Поддерживается${runeFateFree
          ? ` <b>бесплатно (0 PR)</b> — Руна Судьбы (на 1 манифестацию)`
          : cycleFree
            ? ` <b>бесплатно</b> — Цикл (${cyc}${eldarPushCycle && !baseCyc ? ", Древнее Мастерство" : ""})${minor ? ", Малая" : `, ${freeUsed + 1}/${freeMax} по ½I.b`}`
            : ` — тPR −${sys.sustainCost ?? 1}${cyc > 0 ? ` (Цикл ${cyc}: ${ePR < cyc ? `нужен эPR ${cyc}+` : `лимит ½I.b = ${freeMax} занят`})` : ""}`}${negWarn}. Снять — в листе или HUD.</div>`;
      } else {
        await item.update({
          "system.manifestedEPR": ePR,
          "system.manifestedBPR": basePR,
          "system.manifestedDoS": deg
        });
      }
    }

    // ── Феномен / Прорыв ──────────────────────────────────────────────────────
    let phenomena = false;
    const isDouble = (rv % 11 === 0) || rv === 100;
    if (PATH.phenOnly66) {
      // Руны Судьбы/Битвы: Феномен только на броске 66 в Обычном режиме.
      phenomena = (opts.mode === "normal") && success && rv === 66;
    } else if (PATH.phenOnly66_99) {
      // Родная Землюшка (Книга Трона Revised, стр. 143–144): Феномен только на 66 и 99 в Обычном режиме.
      phenomena = (opts.mode === "normal") && (rv === 66 || rv === 99);
    } else if (PATH.phenOnly88_99) {
      // Руны Сигиллитов (Книга Трона Revised, стр. 169): Феномен на дублях 88 и 99 в Обычном режиме.
      phenomena = (opts.mode === "normal") && (rv === 88 || rv === 99);
    } else if (PATH.phenOnly99) {
      phenomena = rv === 99;
    } else if (opts.eldar) {
      // Эльдарские правила Феноменов по режимам (Книга Аэльдари, docx):
      if (opts.mode === "safe") {
        phenomena = false;                                   // Безопасный — никогда
      } else if (opts.mode === "normal") {
        // Книга Аэльдари #2851: только дубль 66 при успехе или крит-провал (96–100) — НЕ не-крит дубли!
        phenomena = eldarNormalPhenomena(rv, success);
      } else { // push — в новом docx ВСЕГДА вызывает Феномен и даёт Цикл (бPR)
        phenomena = true;
        loyalNotes.push(`Усиленное Древнее Мастерство: гарантированный Феномен; сила получает <b>Цикл (${this.actor.system.psyker?.rating || 1})</b>`);
      }
    } else if (MODE.phenomena === "always") {
      phenomena = true;
    } else if (MODE.phenomena === "double") {
      phenomena = (success && isDouble) || rv === 99;
    }

    // Опц. правило 1 Жабы: провал психотеста может вызвать Феномен (1d100 ≥ 100 − k×эPR).
    const failK = toadFailK();
    if (!phenomena && failK && !success && opts.mode !== "safe" && !opts.eldar && !PATH.phenOnly66) {
      const fr = await new Roll("1d100").evaluate();
      allRolls.push(fr);
      const need = Math.max(1, 100 - failK * fullEPR);
      phenomena = fr.total >= need;
      toadNotes.push(`Феномен при провале (k=${failK}): 1d100 = ${fr.total}, нужно ${need}+ → ${phenomena ? "<b>Феномен</b>" : "нет"}`);
    }

    let phenSection = "";
    let perilTriggered = false;
    if (phenomena) {
      let phenRoll = await new Roll(`1d100 + ${phenMod}`).evaluate();
      allRolls.push(phenRoll);
      let favNote = "";
      if (tpfx.twoPhen) {
        // Favoured by the Warp (стр. 101): два броска, псайкер выбирает — берём мягчайший.
        const alt = await new Roll(`1d100 + ${phenMod}`).evaluate();
        allRolls.push(alt);
        favNote = `Favoured by the Warp: броски ${phenRoll.total} и ${alt.total} — выбран меньший.`;
        if (alt.total < phenRoll.total) phenRoll = alt;
      }
      const phenVal = phenRoll.total;
      const phen = getPhenomenon(phenVal, fullEPR);
      const TIER = ["", "эPR 1–7", "эPR 8–14", "эPR 15+"];
      const prevLine = (e) => (e.toad && e.prev?.length)
        ? `<div class="psy-phen-text" style="font-size:.85em;opacity:.8">Нижние ступени: ${e.prev.map((t, i) => `<b>${TIER[i + 1]}:</b> ${t}`).join(" ")}</div>` : "";
      const anomalyLine = (e) => (e.toad && e.anomaly)
        ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">Аномалия${e.anomalyForced ? " (эPR 15+ — остаётся всегда)" : " (если Феномен повторится на том же месте)"}: ${e.anomaly}</div>` : "";
      // Сохраняем Аномалию Феномена (Жабья Книга) в флаг Завесы текущей сцены, чтобы не терялась в чате.
      if (phen.toad && phen.anomaly && game.scenes?.current && game.user?.isGM) {
        try {
          const sc = game.scenes.current;
          const v = readVeil(sc);
          const list = Array.isArray(v.anomalies) ? v.anomalies : [];
          const hit = list.find(a => a.label === phen.label);
          if (hit) hit.count = (hit.count || 1) + 1;
          else list.unshift({ label: phen.label, text: phen.anomaly, forced: !!phen.anomalyForced, count: 1, time: Date.now() });
          v.anomalies = list.slice(0, 25);
          writeVeil(sc, v).catch(err => console.warn("warhammer-dbc | psy veil anomaly write:", err));
        } catch (err) {
          console.warn("warhammer-dbc | psy veil anomaly:", err);
        }
      }
      phenSection = `
        <div class="psy-phenomenon">
          <div class="psy-phen-header">⚠️ Психический Феномен (бросок ${phenVal}${phenMod !== 0 ? `, мод ${phenMod >= 0 ? "+" : ""}${phenMod}` : ""})</div>
          <div class="psy-phen-name">${phen.label}${phen.toad ? ` <span style="font-size:.8em;opacity:.75">· ${TIER[phen.tier]}</span>` : ""}</div>
          <div class="psy-phen-text">${phen.text}</div>
          ${prevLine(phen)}
          ${anomalyLine(phen)}
          ${favNote ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">${favNote}</div>` : ""}
          ${(NAT.ignoresOwnPhenomena && !phen.peril) ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">Демонический дар: негативные эффекты собственного Феномена на псайкера не действуют (стр. 289).</div>` : ""}
        </div>`;

      // Прорыв (если Феномен переходит в Прорыв)
      if (phen.peril) {
        perilTriggered = true;
        // Книга Трона Revised: Warp Ward (−10 к Прорыву), Руны Сигиллитов (−15, кап −25, откл. при Cor 31+).
        let pathPerils = PATH.perilsMod || 0;
        if (opts.path === "sigilliteRunes" && curCorVal >= 31) pathPerils = 0;
        let combinedReduce = (tpfx.perilsMod || 0) + pathPerils;
        if (PATH.perilsCap && combinedReduce < PATH.perilsCap) combinedReduce = PATH.perilsCap;
        const perilMod  = (toadPhenOn() ? phenMod : 0) + combinedReduce;
        const perilRoll = await new Roll(perilMod ? `1d100 + ${perilMod}` : "1d100").evaluate();
        allRolls.push(perilRoll);
        const peril = getPeril(perilRoll.total, fullEPR);
        phenSection += `
          <div class="psy-peril">
            <div class="psy-peril-header">💀 ВАРП-ПРОРЫВ! (бросок ${perilRoll.total}${perilMod ? `, мод ${perilMod >= 0 ? "+" : ""}${perilMod}` : ""})</div>
            <div class="psy-peril-name">${peril.label}${peril.toad ? ` <span style="font-size:.8em;opacity:.75">· ${TIER[peril.tier]}</span>` : ""}</div>
            <div class="psy-peril-text">${peril.text}</div>
            ${prevLine(peril)}
            ${this.actor.system.alignment === "loyalist" ? `<div class="psy-peril-text" style="opacity:.8"><i>Книга Трона:</i> надзиратель в поле зрения может Реакцией атаковать псайкера как Беспомощную цель.</div>` : ""}
          </div>`;
      }
    } else if (opts.mode === "safe") {
      phenSection = `<div class="roll-threshold" style="font-size:0.85em;">Безопасный режим — Феномены не вызываются.</div>`;
    } else {
      phenSection = `<div class="roll-threshold" style="font-size:0.85em;color:var(--cog-phos, #6ee7b7);">Феномен не вызван.</div>`;
    }

    // ── Варп-Шок: не-Хаоситы получают Порчу при Феномене (1d5 при Прорыве) ──────
    // Арлекин (Will of Cegorach, Ответвления #2788): не получает Порчу (Cor = 0).
    // Псайкер-Друкхари (Ответвления #71): Феномен → 3 Очка Боли (или +3 Cor), Прорыв → 6 Очков Боли (или +6 Cor).
    const isChaosCaster = NAT.isChaos || this.actor.system.alignment === "heretic";
    const isHarlequinCorImmune = this.actor.system.race === "harlequin"
      || _psyActorItems(this.actor).some(i => i?.type === "trait" && /Will of Cegorach|Воля Цегораха/i.test(String(i.name || "")));
    let warpShockSection = "";
    if (phenomena && isHarlequinCorImmune) {
      warpShockSection = `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Воля Цегораха (Арлекин): иммунитет к Порче от Варп-Шока (Cor остаётся 0).</div>`;
    } else if (phenomena && !isChaosCaster) {
      let corrAmt = 1;
      if (perilTriggered) {
        const corrRoll = await new Roll("1d5").evaluate();
        allRolls.push(corrRoll);
        corrAmt = corrRoll.total;
      }
      const curCorr = actorUpdates["system.corruption.value"] ?? (this.actor.system.corruption?.value || 0);
      actorUpdates["system.corruption.value"] = curCorr + corrAmt;
      warpShockSection = `<div class="psy-warpshock">🌀 Варп-Шок: <b>+${corrAmt} Порчи</b>${perilTriggered ? " (1d5 — за Прорыв)" : ""}. Не-Хаоситы в радиусе PR×5 м от Прорыва: тест W+0 или +1 Порчи.</div>`;
    } else if (phenomena && NAT.isChaos) {
      warpShockSection = `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Демонический дар игнорирует негативные эффекты собственных Феноменов (но не Прорывов).</div>`;
    }
    if (phenomena && this.actor.system.race === "drukhari") {
      const painCost = perilTriggered ? drukhariPain.perilPainCost : drukhariPain.phenPainCost;
      warpShockSection += `<div class="psy-warpshock">💜 Псайкер-Друкхари (${perilTriggered ? "Варп-Прорыв" : "Феномен"}): потратьте <b>${painCost} Очк. Боли</b> или получите <b>+${painCost} Порчи</b> (Ответвления #71).</div>`;
    }

    // Цена Конверсии в чат
    let conversionLine = "";
    if (corpusBlockNote) {
      conversionLine = `<div class="roll-threshold" style="font-size:0.85em;color:#ffb84d;">⚠️ ${corpusBlockNote}</div>`;
    } else if (corpusTDmg > 0) {
      conversionLine = `<div class="roll-threshold" style="font-size:0.85em;color:#ff7a6b;">${rollIcon("blood","#ff6b6b")}Телесная Конверсия: <b>+${corpusAddDeg} Успехов</b> ценой <b>${corpusTDmg}</b> урона в T (1d10).</div>`;
    } else if (PATH.woundCost) {
      conversionLine = `<div class="roll-threshold" style="font-size:0.85em;color:#ff7a6b;">${rollIcon("blood","#ff6b6b")}Телесная Конверсия: −${PATH.woundCost} Раны.</div>`;
    }

    // Применяем накопленные изменения (Раны/Порча)
    if (Object.keys(actorUpdates).length) await this.actor.update(actorUpdates);

    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      flags: {
        "warhammer-dbc": {
          targets: targetDocs.map(t => t.uuid),
          psyCast: {
            itemId: item.id,
            actorUuid: this.actor.uuid || "",
            pr: ePR,
            damagePR,
            basePR,
            deg: success ? deg : 0
          }
        }
      },
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark","#c98bff")}${esc(item.name)}</div>
          <div class="roll-threshold">
            Природа: <b>${NAT.label}</b> | Режим: <b>${MODE.label}</b>${pathLabel ? ` | Путь: <b>${pathLabel}</b>` : ""}
          </div>
          <div class="roll-threshold">
            mPR <b>${opts.mPR}</b>${prMod ? ` ${prMod >= 0 ? "+" : ""}${prMod} = <b>${mPR}</b>` : ""} → эPR <b>${ePR}</b>${pushBonus ? ` (Усиление +${pushBonus})` : ""}${PATH.ePR ? ` (Путь +${PATH.ePR})` : ""}
          </div>
          ${aspectsDiffer ? `<div class="roll-threshold" style="font-size:0.82em;">эPR по аспектам: тест <b>${ePR}</b>${isDamaging ? ` · урон <b>${damagePR}</b>` : ""} · дальность <b>${rangePR}</b></div>` : ""}
          ${sys.range ? `<div class="roll-threshold" style="font-size:0.82em;">Дальность: ${esc(String(sys.range).replace(/\bPR\b/gi, rangePR))}</div>` : ""}
          <div class="roll-threshold">
            ${charAbbr}: <b>${charVal}</b> ${splitOn ? `+ ${eprTest} (эPR → тест)` : `+ 5×${ePR}`}${opts.modifier ? ` ${opts.modifier >= 0 ? "+" : ""}${opts.modifier}` : ""}${pathTestMod ? ` ${pathTestMod >= 0 ? "+" : ""}${pathTestMod} (Путь)` : ""}${nativeSoilBonus ? ` +${nativeSoilBonus} (Родная Землюшка)` : ""}${astroTestMod ? ` ${astroTestMod >= 0 ? "+" : ""}${astroTestMod} (Астропатия)` : ""}${powerMod ? ` ${powerMod >= 0 ? "+" : ""}${powerMod} (Сила/Таланты)` : ""}${variantMod ? ` ${variantMod >= 0 ? "+" : ""}${variantMod} (Вариация)` : ""}${fatigueMod ? ` ${fatigueMod} (Усталость)` : ""}${shadowCh.test ? ` ${shadowCh.test >= 0 ? "+" : ""}${shadowCh.test} (Тень)` : ""}${eldarCorPen ? ` ${eldarCorPen} (Порча)` : ""}${aeldariDisc.totalMod ? ` ${aeldariDisc.totalMod >= 0 ? "+" : ""}${aeldariDisc.totalMod} (Дисциплина)` : ""}${drukhariPain.manifestBonus ? ` +${drukhariPain.manifestBonus} (Боль)` : ""}
            → Порог: <b>${threshold}</b>
          </div>
          ${variant ? `<div class="roll-threshold" style="font-size:0.82em;">Вариация: <b>${esc(variant.label || "—")}</b>${variant.note ? ` — ${esc(variant.note)}` : ""}</div>` : ""}
          ${PATH.note ? `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Путь: ${PATH.note}</div>` : ""}
          ${tpfx.notes.length ? `<div class="roll-threshold" style="font-size:0.82em;">Таланты: ${tpfx.notes.join(" · ")}</div>` : ""}
          ${toadNotes.length ? `<div class="roll-threshold" style="font-size:0.82em;" data-tooltip="Опциональные правила «Жабьей Книги Псайкеров» (автор — Жаба)">Жаба: ${toadNotes.join(" · ")}</div>` : ""}
          ${runeNote ? `<div class="roll-threshold" style="font-size:0.82em;color:#ff8a7a;">${runeNote}</div>` : ""}
          ${loyalNotes.length ? `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-brass-3, #e6c983);">Книга Трона: ${loyalNotes.join(" · ")}</div>` : ""}
          ${focusNote}
          ${psyChipsSection}
          <div class="roll-dice">${(opts.eldar && opts.mode === "safe") ? "Психотест: <b>Авто-успех</b> (Безопасный режим)" : `Психотест: <b>${rv}</b>`}</div>
          <div class="roll-outcome">
            ${success
              ? `<span class="roll-success">Манифестация удалась — ${deg} ${_degWord(deg)}</span>`
              : `<span class="roll-failure">Психотест провален — ${deg} ${_degWord(deg)}</span>`}
          </div>
          ${success ? `<div class="roll-defense-btns" style="margin-top:4px;">
            <button type="button" class="wh-psy-interfere-btn" data-caster-deg="${deg}" data-threshold="${threshold}" data-power-name="${esc(item.name)}" data-tooltip="Жабья Книга: Реакция Вмешательство (выберите токен защитника) — снимает Успехи манифестации 1:1">⚔️ Вмешательство</button>
          </div>` : ""}
          ${psyActionsSection}
          ${conversionLine}
          ${damageSection}
          ${charDamageSection}
          ${attackPropsSection}
          ${opposedSection}
          ${sustainLine}
          ${phenSection}
          ${warpShockSection}
        </div>`,
      rolls: allRolls,
      sound: CONFIG.sounds.dice
    }, rollMode));
  }

  _rollPsyniscience() {
    const def = SKILLS_DEF.psyniscience;
    const sk  = this.actor.system.skills?.psyniscience;
    this._rollSkill(def?.label ?? "Пси-чутьё", sk?.total ?? -20, def?.char ?? "per");
  }

  /** Тест W + PR×5 (для Пси-капюшона и Выжигания Души). */
  async _rollPsyWpTest(label, note) {
    const wp  = this.actor.system.characteristics.wp?.total ?? 0;
    const pr  = this.actor.system.psyker?.currentRating ?? 0;
    const fat = this._getFatiguePenalty("wp");
    const eff = wp + 5 * pr + fat;
    const roll = await new Roll("1d100").evaluate();
    const rv   = roll.total;
    // Общий тест (стр. 25): 1–5 / 96+ — крит., Предел ≤0 — провал.
    const _t      = evalTest(rv, eff, testOpts(this.actor, "wp"));
    const success = _t.success;
    const deg     = _t.deg;
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${label}</div>
          <div class="roll-threshold">WP: <b>${wp}</b> + 5×PR(${pr})${fat ? ` 😓 ${fat}` : ""} → Порог: <b>${eff}</b></div>
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">
            ${success
              ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
              : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`}
          </div>
          <div class="roll-threshold" style="font-size:0.85em;color:var(--cog-phos-dim, #9fc2b0);">${note}</div>
        </div>`,
      rolls: [roll],
      sound: CONFIG.sounds.dice
    }, rollMode));
  }
}
