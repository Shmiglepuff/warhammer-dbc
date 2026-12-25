import { wychBlocked } from "../elite/wych.mjs";
import { xenosAttackContext, xenosTestMods } from "../elite/xenos-passives.mjs";
import { mutationTestMods } from "./mutation-effects.mjs";
import { chaosTestMods, chaosAttackContext } from "../elite/chaos-passives.mjs";
import { loyalTestMods, loyalAttackContext } from "../elite/loyal-passives.mjs";
import { eliteTestMods, eliteHitMods, elitePassives } from "./elite-mechanics.mjs";
import { normalizeSlug, toTalentSlug } from "./mech-slugs.mjs";

// module/constants/talent-mechanics.mjs
// Механики Талантов корбука (стр. 60-110) — реестр по английскому имени таланта
// («Mighty Shot / Меткий Выстрел» → "Mighty Shot"). Таланты, чей эффект
// однозначно числовой, считаются сами; ситуативные — галочкой в окне броска
// (условие решает игрок, но число уже подставлено и подписано).
//
//   test[]   — окно теста навыка/характеристики:
//              skill:[ключи SKILLS_DEF/GROUP_SKILLS_DEF] и/или char:[ключи хар-к],
//              mod (число или fn(actor, t)), adv (Преимущество), deg (+Успехи при
//              Успехе), auto (без условия — отмечено сразу), when (условие — подпись).
//   hit[]    — окно атаки, к попаданию: melee/ranged, rof:[режимы], mod, auto, when.
//   roll     — бросок атаки (fn → эффекты): dmg, pen, deg, reliability, props[],
//              tearingExtra, critBonus (+Dmg, если урон уводит Раны в минус).
//   toggle   — условный эффект броска атаки галочкой (Weapon-Tech и т.п.).
//   aim      — уменьшение штрафа Избирательной атаки (melee/ranged).
//   reroll   — памятка о перебросе (показывается в подходящем окне).
//   psy / fatigue / onAdd / dmgIn — психосилы, Усталость, разовые правки, входящий урон.

const half = (n) => Math.ceil((Number(n) || 0) / 2);
const bonus = (a, k) => Number(a.system?.characteristics?.[k]?.bonus) || 0;
const SOCIAL = ["charm", "command", "commerce", "deceive", "inquiry", "interrogate", "intimidate", "scrutiny"];
const isKnife = (w) => /(^|;)\s*Нож/.test(String(w.system?.special || "")) || w.system?.profileLabel === "Нож" || /Нож|Кинжал|Knife|Dagger/i.test(w.name);
const isBlast = (props) => props.some(p => p.key === "blast" || p.key === "spray");

import { physioTestMods, physioRerolls } from "../helpers/physiology.mjs";
import { TALENT_MECH_AELDARI } from "./talent-mech-aeldari.mjs";
import { TALENT_MECH_CORE_EXT } from "./talent-mech-core-ext.mjs";
import { TALENT_MECH_WAVE3 } from "./talent-mech-wave3.mjs";
import {
  archetypeTestMods,
  archetypeAttackMods,
  matchArchetypeSpecs,
  matchAffiliationSpec
} from "./archetype-passives.mjs";
import { combatTraitTestMods } from "./combat-traits-mechanics.mjs";
import { aeldariPathTestMods, aeldariPathAttackMods } from "./warrior-aspects-mechanics.mjs";
import { loyalistEliteWave5TestMods, loyalistEliteWave5AttackMods } from "./loyalist-elites-wave5.mjs";
import { ELITE_TALENTS_WAVE5, wave5EliteTestMods, wave5EliteAttackMods } from "./elites-wave5-passives.mjs";
import { wave6TestMods, wave6AttackMods } from "./legion-curses-subraces.mjs";

/** Внешние поставщики модификаторов (регистрируются модулями, напр. module/nightlords, module/loyalists). */
export const TEST_MOD_PROVIDERS = [];
export const ATTACK_CTX_PROVIDERS = [];
export const ROLL_FX_PROVIDERS = [];
export const PSY_FX_PROVIDERS = [];

export const TALENT_MECH = {
  // ── Избегания (Уклонение / Парирование): считаются в карточке защиты ─────
  "Chaotic Pattern":   { test: [{ skill: ["dodge"], mod: 10, auto: true }] },
  "Wall of Iron Faith": { test: [{ skill: ["parry"], mod: (a) => ["defensive", "covering"].includes(a.system?.meleeStance) ? 10 : 0, auto: true, note: "щитом в Защитной или Прикрывающей Стойке (игнорирует −10 Defensive в атаке щитом)" }] },
  "Virtuoso of Protection": { test: [{ skill: ["parry"], mod: (a) => a.system?.meleeStance === "defensive" ? 20 : 0, auto: true }] },
  "Geminae Superia":   { test: [{ skill: ["dodge", "parry"], mod: 10, when: "охраняет Благословлённого / Живого Святого" }] },
  "Lock-Shield Interlock": { test: [{ skill: ["parry"], mod: 10, when: "Стена Оцепления: рядом союзник с Lock/Shock Shield (не складывается с Shield Drill)" }] },
  "Shield Drill":      { test: [{ skill: ["parry"], mod: 10, when: "союзник со щитом в 2 м (не суммируется)" }] },
  "Living Wall":       { test: [{ skill: ["dodge", "parry"], mod: 10, when: "Подопечный или союзная Целестинка в 3 м (не складывается)" }] },
  // ── Внимательность / Стойкость / Смелость / Скорость ──────────────────────
  "Heightened Senses": { test: [{ skill: ["awareness"], char: ["per"], mod: 10, when: (a, t) => `тест чувства «${(t || a)?.spec || "выбранного"}»` }] },
  "Taster":            { test: [{ skill: ["awareness"], char: ["per"], mod: 20, when: "нюх" }, { skill: ["awareness"], char: ["per"], mod: 40, when: "вкус — распознать яд" }] },
  "Sentry":            { test: [{ skill: ["awareness"], adv: true, when: "Awareness свободным действием" }] },
  "Analytical Eye":    { test: [{ skill: ["awareness"], degX2: true, when: "через I, не свободным действием — Успехи ×2" }] },
  "Thiefcatcher":      { test: [{ skill: ["awareness"], deg: (a) => half(bonus(a, "per")), when: "распознать маскировку/Sleight of Hand" }] },
  "Security Detail":   { test: [{ skill: ["awareness"], deg: 1, when: "поиск спрятанного (Unnatural P +2)" }] },
  "Light Sleeper":     { test: [{ skill: ["awareness"], char: ["per"], note: "Во сне считается бодрствующим." }] },
  "Catfall":           { test: [{ skill: ["acrobatics"], mod: 20, when: "Группирование" }] },
  "Decadence":         { test: [{ char: ["t", "wp"], mod: 10, when: "против наркотиков / Зависимости" }] },
  "Resistance":        { test: [{ char: ["t", "wp", "ag"], mod: 10, when: (a, t) => `сопротивление: ${(t || a)?.spec || "специализация"}` }] },
  "Tempered Cocoon":   { test: [{ char: ["t"], mod: 10, adv: true, when: "против жара, холода, вакуума" }] },
  "Thumper":           { test: [{ char: ["t"], adv: true, when: "против Оглушения ударной волной" }] },
  "Fireman":           { test: [{ char: ["ag"], mod: 30, when: "тушение себя или других" }] },
  "Die Hard":          { reroll: "тесты на Кровотечение и смерть от шока" },
  "Iron Jaw":          { test: [{ char: ["t"], note: "Оглушён: тест T+0, чтобы игнорировать." }] },
  "Nerves of Steel":   { reroll: "тесты на Подавление" },
  "Unshakeable Will":  { reroll: "тесты Морали" },
  "Hatred":            { hit: [{ melee: true, mod: 10, when: (a, t) => `цель Ненавистна${(t || a)?.spec ? ` (${(t || a).spec})` : ""}` }],
                         reroll: "Подавление/Страх/Шок/Панику и встречные социальные против Ненавистных" },
  "Sound Constitution":{ onAdd: { woundsMax: 1 } },
  "Psy Rating":        { onAdd: { psyRating: 1 } },
  "Tireless":          { fatigue: "tireless" },
  "Mental Fortitude":  { fatigue: "mentalFortitude" },
  "Hardened Soul":     { dmgIn: { warpSoak: (a) => half(bonus(a, "int")) } },
  "True Grit":         { dmgIn: { trueGrit: true } },

  // ── Социальные / Лидерство / Миньоны / Арсенал / Мудрец ───────────────────
  "Disturbing Voice":  { test: [{ skill: ["intimidate"], mod: 10, auto: true }, { skill: SOCIAL.filter(s => s !== "intimidate"), mod: -10, when: "с пугливыми (гражданские, дети, звери)" }] },
  "Clues from the Crowds": { test: [{ skill: ["inquiry"], mod: 10, when: "сутки расспросов в улье" }] },
  "Cold Hearted":      { test: [{ char: ["wp"], mod: 20, when: "встречный против Charm" }] },
  "Peer":              { test: [{ skill: SOCIAL, mod: (_a, t) => 10 * (t?.maxSpecRanks || t?.ranks || 1), when: (a, t) => `с группой: ${(t || a)?.spec || "Peer"}` }] },
  "Good Reputation":   { test: [{ skill: SOCIAL, mod: 10, when: (a, t) => `с группой: ${(t || a)?.spec || "репутация"}` }] },
  "Enemy":             { test: [{ skill: SOCIAL, mod: (_a, t) => -10 * (t?.maxSpecRanks || t?.ranks || 1), when: (a, t) => `с группой-врагом: ${(t || a)?.spec || "Enemy"} (−10 за уровень)` }] },
  "Pity the Weak":     { test: [{ skill: ["command", "commerce", "deceive", "intimidate"], mod: 10, when: "против более слабых" },
                                { skill: ["charm", "logic"], mod: -10, when: "против более слабых" }] },
  "Rancor":            { test: [{ skill: ["command"], mod: 10, when: "Команда против Ненавистных / на защиту от них" }] },
  "Excessive Wealth":  { test: [{ skill: ["commerce"], char: ["inf"], mod: 10, when: "демонстрация богатства" }] },
  "Lord of War":       { test: [{ skill: ["commerce"], char: ["inf"], mod: 20, when: "опт (1001+) снаряжения R ≤0" }] },
  "Foresight":         { test: [{ char: ["int"], mod: 10, when: "5 минут обдумывания" }] },

  // ── Медик / Крафт / Механикум / Пилот / Оккультист ────────────────────────
  "Master Chirurgeon": { test: [{ skill: ["medicae"], mod: 10, when: "лечение (+2 Раны пациенту)" }] },
  "Field Surgeon":     { test: [{ skill: ["medicae"], mod: -20, when: "госпитальная операция в поле" }] },
  "Cyberpreacher":     { test: [{ skill: ["medicae", "techUse"], adv: true, when: "имплантация бионики/кибернетики" }] },
  "Master Engineseer": { test: [{ skill: ["techUse"], mod: 10, when: "Крафт и ремонт" }] },
  "Slow Shift":        { test: [{ skill: ["techUse", "trade"], mod: 30, adv: true, when: "Крафт, смена +4 часа" }] },
  "Push the Limit":    { test: [{ skill: ["operate"], mod: 10, when: "манёвр; Провал — урон Шасси" }] },
  "Hold Harder!":      { test: [{ skill: ["operate"], mod: 20, when: "манёвр; Провал — Крит 1d5 в Шасси" }] },
  "Dominator":         { test: [{ skill: ["forbiddenLore"], char: ["wp"], adv: true, when: "Демоническое Владычество" }] },
  "Electrovigour":     { test: [{ char: ["t"], adv: true, when: "Техночудо-Компенсатор" }] },

  // ── Пси-стойкость / Псайкана ───────────────────────────────────────────────
  "Orthoproxy":        { test: [{ char: ["wp"], mod: 20, when: "против контроля разума и допроса" }] },
  "Forsaken":          { test: [{ char: ["wp"], mod: -10, when: "против демонических псайкеров / Одержимости" }] },
  "Bastion of Iron Will": { test: [{ char: ["wp"], mod: (a) => 5 * (Number(a.system?.psyker?.currentRating) || 0), when: "встречный против психосилы (+тPR×5)" }] },
  "Defiance":          { test: [{ char: ["wp"], adv: true, when: "встречный против Варп-эффекта Ненавистного" }] },
  "Meditation":        { test: [{ skill: ["psyniscience"], mod: 30, when: "5 минут медитации" }] },
  "Technique Focus":   { psy: { focus: 10 } },     // +10 к психотесту и −10 к Феноменам выбранной силы
  "Child of the Warp": { psy: { pushPR: 1 } },
  "Restraint":         { psy: { restraint: true } },
  "Favoured by the Warp": { psy: { twoPhen: true } },

  // ── Стрелок / Огнемётчик / Метание / Оружейник ─────────────────────────────
  // ── Книга Трона Revised (гл. IV, стр. 122–128) ──────────────────────────
  "Bolter Doctrine":   { hit: [
                           { ranged: true, rof: ["semi"], wType: ["bolt"], mod: 5, when: "нетяжёлый болтер (короткая очередь; +10 при Прицеливании или без движения)" },
                           { ranged: true, rof: ["semi"], wType: ["bolt"], mod: 10, when: "нетяжёлый болтер (короткая очередь с Прицеливанием или без движения)" }
                         ],
                         roll: ({ isMelee, weapon, rofMode }) => (!isMelee && rofMode === "single" && weapon.system.weaponType === "bolt" && weapon.system.weaponClass !== "heavy") ? { pen: 1, label: "Bolter Doctrine: +1 Pen одиночным (нетяжёлый болтер)" } : null },
  "Witch Hunter":      { hit: [{ ranged: true, mod: 10, when: "стрелковая атака по псайкеру (вражеские псайкеры в W.b×3 м получают −10 к манифестации)" }] },
  "Oath of Moment":    { reroll: "проваленные попадания (WS/BS) по цели Клятвы Момента — 1 раз в Раунд", combatReroll: true },
  "Sanctioned Discipline": { psy: { phenMod: -10, normalOnly: true, note: "Связанный псайкер: −10 к Феноменам только в Обычном режиме (не в Push)" } },
  "Warp Ward":         { psy: { perilsMod: -10, note: "−10 к броску Прорыва (1/сцена за 1 Усталость → −15)" } },
  "Sacred Flame":      { toggle: { ranged: true, wType: ["flame"], label: "Sacred Flame (Cor ≤ 20): огнемёт и Горение получают Sanctified", fx: (a) => ((Number(a?.system?.corruption?.value) || 0) <= 20) ? { props: [{ key: "sanctified" }], label: "Sacred Flame: Sanctified (и Горение)" } : { label: "Sacred Flame отключён (Cor > 20)" } } },
  "Cleansing Fire":    { toggle: { ranged: true, label: "Cleansing Fire: +1 Dmg стрельбой/огнемётом по еретикам и мутантам (1/цель за атаку; сожжение → Fear 1 в 10 м)", fx: () => ({ dmg: 1, label: "Cleansing Fire: +1 Dmg" }) } },
  "Wrath of the Faithful": { toggle: { melee: true, label: "Wrath of the Faithful (Cor ≤ 20, Ярость): +2 Dmg и Sanctified по еретикам, мутантам, демонам", fx: (a) => ((Number(a?.system?.corruption?.value) || 0) <= 20) ? { dmg: 2, props: [{ key: "sanctified" }], label: "Wrath of the Faithful: +2 Dmg, Sanctified" } : { label: "Wrath of the Faithful отключён (Cor > 20)" } } },
  "Inquisitor's Gaze": { test: [{ skill: ["scrutiny"], mod: 10, when: "распознавание лжи (1/сцена встречный Scrutiny+0 vs Deceive(W)+0 против Cor 20+)" }] },
  "Xenologist":        { test: [{ skill: ["techUse"], mod: 20, when: "снижение штрафа чужеродной технологии (ксенотех)" }],
                         reroll: "проваленные тесты Forbidden Lore (Xenos) на опознание ксеносов, биологии и артефактов (1/тест)" },
  "Interrogation Mastery": { test: [{ skill: ["interrogate"], deg: (a) => Math.max(1, Math.floor(bonus(a, "wp") / 2)), when: "успешный допрос (+⌊W.b/2⌋, мин. +1 Успех)" }] },
  "Exorcist":          { test: [{ char: ["wp"], mod: 10, when: "Ритуал Экзорцизма (корбук стр. 403–404; не на психосилу Banishment; кап +30)" }],
                         reroll: "проваленный тест Ритуала Экзорцизма (1/сцена); успешное Изгнание снижает Притязание ещё на 1" },
  "Daemon Lore":       { test: [{ char: ["wp"], mod: 10, when: "против изученного демона (Страх, Одержимость, психосилы, Экзорцизм; +20 с сюжетным Истинным Именем)" }] },
  "Hero of the Imperium": { test: [{ char: ["inf"], mod: 20, when: "Давление на военных / армейская и флотская Реквизиция (Inf.b не растёт)" }],
                            reroll: "проваленный тест Command или Морали на глазах у подчинённых (1/сессия)" },
  "Grenadier":         { roll: ({ isMelee, weapon }) => (!isMelee && (weapon.system.weaponType === "grenade" || weapon.system.weaponType === "launcher" || weapon.system.weaponClass === "thrown")) ? { label: "Grenadier (Core стр. 82): мастерство обращения с гранатами" } : null },
  "Trench Bomber":     { hit: [{ ranged: true, wType: ["grenade"], mod: 10, when: "метательная граната (дальность +S.b м; совместим с Grenadier)" }],
                         roll: ({ isMelee, weapon }) => (!isMelee && (weapon.system.weaponType === "grenade" || weapon.system.weaponClass === "thrown")) ? { label: "Trench Bomber: +10 к попаданию и +S.b м дальности броска гранаты" } : null },
  "Take Cover!":       { test: [{ char: ["wp"], mod: 20, when: "тест Подавления в укрытии (Реакция залечь или сместиться на ½ SPD в укрытие)" }] },
  "Unshakeable Faith": { reroll: "проваленный тест Страха, Шока или сопротивления прямой Порче от Варпа/демонов (1/сцена; не на Порчу от Провала и мутации)" },
  "Deny the Witch":    { test: [{ char: ["wp"], mod: -10, when: "действие Пси-Капюшон без Капюшона (дальность W.b×5 м; без бонусов Psychic Hood Training)" }] },
  "Psychic Hood Training": { test: [{ char: ["wp"], mod: 10, when: "действие Пси-Капюшон в надетом Капюшоне (кап бонусов +20; дальность +бPR×5 м)" }] },
  "Emperor's Radiance": { psy: { note: "Emperor's Radiance (Cor ≤ 20): атакующие силы против демонов/одержимых получают Sanctified и +эPR урона (только на 1-е попадание по цели)" } },
  "Omnissiah's Vengeance": { toggle: { label: "Omnissiah's Vengeance (1/Раунд): +I.b Pen (макс. +6) и +1d5 E(El) по технике, автоматону, Machine или силовой броне",
                                       fx: (a) => ({ pen: Math.min(6, Math.max(0, bonus(a, "int"))), bonusFormula: "1d5", label: `Omnissiah's Vengeance: +${Math.min(6, Math.max(0, bonus(a, "int")))} Pen, +1d5 E(El)` }) } },
  "Stare of the Law":  { test: [{ skill: ["intimidate", "interrogate"], mod: 10, deg: 1, when: "против цели Ордера (кап +20 с Дланью Закона; +1 Успех при успехе)" }] },
  "Precinct Contacts": { test: [{ skill: ["inquiry"], mod: 10, when: "через осведомителей и архивы Арбитрес" },
                                { char: ["inf"], mod: 10, when: "Реквизиция в участке Арбитрес любого мира (кап +20 со Значком)" }] },
  "Amputator Drill":   { roll: ({ isMelee, weapon }) => (!isMelee && (weapon.system.weaponType === "solid" || /дробовик|shotgun/i.test(weapon.name || ""))) ? { label: "Amputator Drill: патроны Ампутатор +1 Pen (итого +3 Pen); 1/Ход смена типа патронов / Chamber In свободным действием" } : null },
  "Letter of the Lex": { test: [{ char: ["inf"], mod: 10, when: "Давление со ссылкой на Лекс Империалис (кап +20 с Ордером и Значком; Ордер за 10 мин)" }] },
  "Veteran of Two Eras": { test: [{ skill: ["charm", "command"], mod: 10, when: "общение с братьями-Перворождёнными (носит обычную силовую броню Mk I–VIII без доводки)" }] },
  "Angels of Death":   { test: [{ skill: ["intimidate"], mod: 10, when: "после личного убийства врага (также +1 SPD и +10 к Натиску до конца след. Хода)" }],
                         hit: [{ melee: true, rof: ["charge"], mod: 10, when: "после личного убийства врага до конца след. Хода (+1 SPD)" }] },
  "Rite of Calibration": { test: [{ skill: ["techUse"], mod: 0, when: "10 мин калибровки: +5 к атакам оружия или +1 AP одной зоны брони (1 предмет, не скл. с Blessing of Steel)" }] },

  "Mighty Shot":       { roll: ({ actor, isMelee, props }) => (!isMelee && !isBlast(props)) ? { dmg: half(bonus(actor, "bs")), label: "Mighty Shot" } : null },
  "Bolter Drill":      { roll: ({ isMelee, weapon, hit }) => (!isMelee && hit && weapon.system.weaponType === "bolt") ? { deg: 1, label: "Bolter Drill: +1 Успех" } : null },
  "Crack Shot":        { roll: ({ isMelee }) => !isMelee ? { critBonus: 2 } : null },
  "Plasma Expertise":  { roll: ({ isMelee, weapon, props }) => (!isMelee && weapon.system.weaponType === "plasma" && props.some(p => p.key === "overheats")) ? { reliability: 1, label: "Plasma Expertise: Надёжность +1" } : null },
  "Plasma Mastery":    { roll: ({ isMelee, weapon, maximal }) => (!isMelee && maximal && weapon.system.weaponType === "plasma") ? { dmg: 2, pen: 2, label: "Plasma Mastery: +2 Dmg/Pen и +2 к Blast в Maximal" } : null },
  "Weapon-Tech":       { toggle: { ranged: true, wType: ["plasma", "melta", "exotic"], label: "Weapon-Tech: +I.b Dmg и Pen (оружие настроено)",
                                   fx: (a) => ({ dmg: bonus(a, "int"), pen: bonus(a, "int") }) } },
  "Eye of Vengeance":  { toggle: { ranged: true, label: "Eye of Vengeance: +Inf.b Dmg и Pen (Очко Бесчестия)",
                                   fx: (a) => ({ dmg: bonus(a, "inf"), pen: bonus(a, "inf") }) } },
  "Marksman":          { range: "noLongPenalty" },
  "Bulging Biceps":    { range: "noUnbraced" },
  "Deadeye Shot":      { aim: { ranged: 10 } },
  "Sharpshooter":      { aim: { ranged: 10 } },
  "Litany of Cleaning":{ toggle: { ranged: true, label: "Litany of Cleaning: Надёжность +1 (оружие вычищено)", fx: () => ({ reliability: 1 }) } },

  // ── Рукопашные / Пугилист / Берсерк / Разбойник / Два оружия ───────────────
  "Crushing Blow":     { roll: ({ actor, isMelee }) => isMelee ? { dmg: half(bonus(actor, "ws")), label: "Crushing Blow" } : null },
  "Crippling Strike":  { roll: ({ isMelee }) => isMelee ? { critBonus: 2 } : null },
  "Hammer Blow":       { roll: ({ actor, isMelee, rofMode }) => (isMelee && (rofMode === "allout" || rofMode === "fullatk"))
                           ? { pen: half(bonus(actor, "ws")), props: [{ key: "concussive", rating: 2 }], label: "Hammer Blow: +½WS.b Pen, Concussive (2)" } : null },
  "Flesh Render":      { roll: ({ isMelee, props }) => (isMelee && props.some(p => p.key === "tearing")) ? { tearingExtra: 2, label: "Flesh Render: Рвущее +2 куба" } : null },
  "Knife Fighter":     { roll: ({ isMelee, weapon }) => (isMelee && isKnife(weapon) && /d10/.test(String(weapon.system.damage)))
                           ? { props: [{ key: "extreme", rating: 9 }], label: "Knife Fighter: Extreme (9)" } : null,
                         reroll: "урон ножами" },
  "Berserk Charge":    { hit: [{ melee: true, rof: ["charge"], mod: 10, auto: true, label: "Berserk Charge" }] },
  "Double Team":       { hit: [{ melee: true, mod: 10, when: "численный перевес 2:1+" }] },
  "Steady Footwork":   { range: "noTerrain" },
  "Sure Strike":       { aim: { melee: 10 } },
  "Precise Blow":      { aim: { melee: 10 } },
  "Ambidextrous":      { hit: [{ mod: 10, when: "парное оружие (−10 к штрафу; неосн. рука без −20)" }] },
  "Blade Dancer":      { hit: [{ melee: true, mod: 10, when: "парные мечи" }] },
  "Gunslinger":        { hit: [{ ranged: true, mod: 10, when: "парные пистолеты" }] },
  "Sidearm":           { hit: [{ mod: 10, when: "пистолет + рукопашное" }] },
  "Sideblade":         { hit: [{ mod: 10, when: "парное, одно из них нож" }] },
  "Brawler":           { hit: [{ melee: true, mod: 10, when: "парные кулаки" }] },
  "Fan of Knives":     { hit: [{ ranged: true, mod: 10, when: "парное метательное" }] },
  "Savage":            { toggle: { melee: true, label: "Savage: +2 Успеха (парные когти)", fx: () => ({ deg: 2 }) }, reroll: "одну неудачную атаку парными когтями в Ход" },
  "Blademaster":       { reroll: "неудачную атаку клинковым оружием (раз в Раунд)" },
  "Wrestler":          { reroll: "тест Борьбы / Захвата / Уклонения от Захвата (раз в Ход)" },

  // ── Аэльдари / Друкхари / Арлекины («Книга Аэльдари» и «Ответвления») ─────
  "Eldanesh Technique": {
    roll: ({ actor, isMelee, weapon }) => {
      const agB = bonus(actor, "ag");
      const sB = bonus(actor, "s");
      if (agB <= sB) return null;
      const isThrownOrBow = weapon?.system?.weaponClass === "thrown"
        || (weapon?.system?.weaponProps || []).some(p => (typeof p === "string" ? p : p?.key) === "draw");
      if (!isMelee && !isThrownOrBow) return null;
      return {
        useAgForSb: true,
        label: `Техника Эльданеша: A.b (${agB}) вместо S.b (${sB})`
      };
    },
    toggle: {
      label: "Техника Эльданеша: A.b вместо S.b в расчёте оружия (учитывает Mighty и метание/луки)",
      fx: (a) => ({
        useAgForSb: true,
        label: `Техника Эльданеша: A.b (${bonus(a, "ag")}) вместо S.b (${bonus(a, "s")})`
      })
    }
  },
  "Eldar Agility": {
    test: [{
      char: ["ag"],
      skill: ["acrobatics"],
      mod: 0,
      when: (_a, t) => {
        const r = Math.min(3, t?.ranks || 1);
        return `+${r} ОД в начале хода (до ×3${r >= 3 ? "; +1 действие с типом Атака" : ""})`;
      },
      note: "Эльдарская Ловкость: +1 ОД в начале каждого своего хода за взятие (до 3×); при 3 взятиях +1 действие с типом Атака."
    }]
  },
  "Cruel Desire": {
    test: [{
      char: ["per", "wp"],
      mod: 0,
      auto: true,
      when: "+1 Реакция (только на таланты Боли)",
      note: "Жестокое Желание: +1 дополнительная Реакция в раунд, тратится только на таланты, связанные с Болью."
    }]
  },
  "Master of Pain": {
    test: [{
      char: ["wp", "per"],
      mod: 0,
      when: (_a, t) => `−${Math.min(2, t?.ranks || 1)} Очко Боли к активации талантов за ОБ (до ×2)`,
      note: "Мастер Боли: каждое взятие (до 2×) снижает требуемое кол-во Очков Боли для талантов за Очко Бесчестия на −1."
    }]
  },
  "Speed of the Faolchú": {
    test: [{
      skill: ["dodge", "acrobatics"],
      char: ["ag"],
      mod: 0,
      when: "+2 SPD вне боя; +1/+2 SPD от движения прошлого раунда (или 1/2 Реакции на смещение без провоцирования атак)",
      note: "Скорость Сокола: +2 SPD вне битвы; в битве +1 SPD после полу-/полного движения или +2 SPD после натиска/бега; без движения — 1/2 Реакции на полу-/полное движение без свободных атак."
    }]
  },
  "Lost Nobility": {
    test: [
      { skill: SOCIAL, mod: 10, when: "общение с представителями власти и аристократии" },
      { skill: SOCIAL, mod: 30, when: "социальный тест с обладателем Lost Nobility" },
      { skill: ["linguistics"], mod: 0, note: "Потерянное Благородство: все навыки Linguistics считаются на 1 ступень дружественнее при продвижении." }
    ],
    reroll: "любой социальный тест, кроме Запугивания (1 раз в сцену)"
  },
  "Performance": {
    test: [{
      skill: ["acrobatics", "dodge", "charm", "deceive"],
      char: ["ag"],
      mod: 0,
      when: (a) => `Выступление Арлекина: 1/Раунд за Реакцию + Очко Судьбы → +${bonus(a, "ag")} (A.b) к поглощению урона до след. хода`,
      note: "Выступление (Арлекин): раз в раунд за Реакцию и Очко Судьбы увеличивает поглощение урона на +A.b до начала следующего хода."
    }]
  },
  "Dancing Among The Fire": {
    test: [{
      skill: ["dodge", "parry"],
      adv: true,
      when: "физическое избегание против Короткой или Длинной Очереди (Преимущество)"
    }]
  },
  "Eldar Weapon Training": {
    test: [{
      char: ["ws", "bs"],
      mod: 0,
      note: "Эльдарская Тренировка: владение всеми специализациями Melee Training и Weapon Training для стандартного вооружения Аэльдари (без штрафа −20)."
    }]
  },
  "Kabalite Weapon Training": {
    test: [{
      char: ["ws", "bs"],
      mod: 0,
      note: "Тренировка Кабалита: владение всеми специализациями Melee Training и Weapon Training для вооружения Друкхари (без штрафа −20)."
    }]
  },
  ...TALENT_MECH_AELDARI,
  ...TALENT_MECH_CORE_EXT,
  ...TALENT_MECH_WAVE3,
  ...ELITE_TALENTS_WAVE5
};

// ── Таланты актора: имя (EN до « / »), специализация, число взятий ─────────────
let _slugIndex = null;
let _foldIndex = null;
let _slugIndexCount = -1;
const _foldKey = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
// Стартовые трейты архетипов, сопоставляемые с записями TALENT_MECH без добавления лишних ключей в схему.
const TRAIT_MATCHED_TALENTS = new Set(["Silent Elimination"]);
const TALENT_NAME_ALIASES = {
  "quiet elimination": "Silent Elimination",
  "тихое устранение": "Silent Elimination"
};

function _ensureTalentIndexes() {
  const keys = Object.keys(TALENT_MECH);
  if (!_slugIndex || !_foldIndex || _slugIndexCount !== keys.length) {
    _slugIndex = new Map();
    _foldIndex = new Map();
    for (const k of keys) {
      _slugIndex.set(toTalentSlug(k), k);
      _foldIndex.set(_foldKey(k), k);
    }
    for (const [alias, target] of Object.entries(TALENT_NAME_ALIASES)) {
      if (TALENT_MECH[target]) _foldIndex.set(_foldKey(alias), target);
    }
    _slugIndexCount = keys.length;
  }
}
function _resolveTalentKeyBySlug(slug) {
  const s = normalizeSlug(slug);
  if (!s) return "";
  _ensureTalentIndexes();
  return _slugIndex.get(s) || "";
}
function _resolveTalentKeyByName(en) {
  if (!en) return "";
  if (TALENT_MECH[en]) return en;
  _ensureTalentIndexes();
  return _foldIndex.get(_foldKey(en)) || en;
}

export function ownedTalents(actor) {
  const out = new Map();
  for (const i of actor?.items ?? []) {
    if ((i.type !== "talent" && i.type !== "trait") || wychBlocked(actor, i)) continue;
    const full = String(i.name);
    let en = full.split(" / ")[0].trim().replace(/[’‘`]/g, "'");
    const pm = en.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    let spec = String(i.system?.specialization || "").trim();
    if (pm) { en = pm[1].trim(); spec = spec || pm[2].trim(); }
    const slugKey = _resolveTalentKeyBySlug(i.system?.slug);
    const key = slugKey || _resolveTalentKeyByName(en);
    const mech = TALENT_MECH[key];
    if (i.type === "trait" && !TRAIT_MATCHED_TALENTS.has(key)) continue;
    let rec = out.get(key);
    if (!rec) {
      rec = {
        en: key, name: full, ru: full.split(" / ")[1] || full,
        spec: "", specs: [], specCounts: Object.create(null), maxSpecRanks: 0,
        ranks: 0, mech, items: []
      };
      out.set(key, rec);
    }
    if (spec && !rec.specs.includes(spec)) rec.specs.push(spec);
    rec.spec = rec.specs.join(", ");
    const specKey = spec.toLowerCase();
    rec.specCounts[specKey] = (rec.specCounts[specKey] || 0) + 1;
    if (rec.specCounts[specKey] > rec.maxSpecRanks) rec.maxSpecRanks = rec.specCounts[specKey];
    rec.ranks += 1;
    rec.items.push(i);
  }
  return out;
}

const val = (v, a, t) => (typeof v === "function" ? v(a, t) : v);

/** Модификаторы теста навыка/характеристики: [{key,label,mod,adv,deg,degX2,auto,note}]. */
export function talentTestMods(actor, { skillKey = "", charKey = "", spec = "" } = {}) {
  const res = eliteTestMods(actor, { skillKey, charKey, spec });
  res.push(...xenosTestMods(actor, { skillKey, charKey, spec }));
  res.push(...chaosTestMods(actor, { skillKey, charKey, spec }), ...loyalTestMods(actor, { skillKey, charKey, spec }));
  for (const t of ownedTalents(actor).values()) {
    for (const [i, e] of (t.mech?.test || []).entries()) {
      const bySkill = skillKey && e.skill?.includes(skillKey);
      const byChar  = !skillKey && charKey && e.char?.includes(charKey);
      if (!bySkill && !byChar) continue;
      const when = val(e.when, actor, t);
      res.push({ key: `${t.en}#${i}`, talent: t.ru, label: when ? `${t.ru}: ${when}` : t.ru,
        mod: val(e.mod, actor, t) || 0, adv: !!e.adv, deg: val(e.deg, actor, t) || 0, degX2: !!e.degX2,
        auto: !!e.auto, note: e.note || "" });
    }
  }
  // Внешние источники (Liber Noctis: трофеи, видения, свет…) — module/nightlords.
  for (const p of TEST_MOD_PROVIDERS) { try { res.push(...(p(actor, { skillKey, charKey }) || [])); } catch (e) { console.error(e); } }
  // Проникающее (снаряд застрял в голове): −10 на все действия до извлечения.
  const piercingAllPen = Number(actor?.system?.piercingPenalties?.allActionsPenalty) || 0;
  if (piercingAllPen !== 0) {
    res.push({
      key: "cond#piercing-head",
      talent: "Проникающее (Голова)",
      label: "Проникающее (снаряд в голове): штраф на все действия",
      mod: piercingAllPen,
      adv: false,
      dis: false,
      deg: 0,
      degX2: false,
      auto: true,
      note: "Снаряд застрял в голове (−10 на все действия до извлечения)."
    });
  }
  // Органы Геносемени, мутации легиона, мутации/Дары Богов, архетипы/полки/ордена, боевые черты и расовые тела.
  return res.concat(
    physioTestMods(actor, { skillKey, charKey }),
    mutationTestMods(actor, { skillKey, charKey, spec }),
    archetypeTestMods(actor, { skillKey, charKey, spec }),
    combatTraitTestMods(actor, { skillKey, charKey, spec }),
    aeldariPathTestMods(actor, { skillKey, charKey, spec }),
    loyalistEliteWave5TestMods(actor, { skillKey, charKey, spec }),
    wave5EliteTestMods(actor, { skillKey, charKey, spec }),
    wave6TestMods(actor, { skillKey, charKey, spec })
  );
}

/** Памятки о перебросах у талантов актора. */
export function talentRerolls(actor) {
  return [...ownedTalents(actor).values()].filter(t => t.mech?.reroll).map(t => `${t.ru}: переброс — ${t.mech.reroll}`)
    .concat(physioRerolls(actor));
}

/**
 * Окно атаки: модификаторы к попаданию, условные эффекты броска и правки штрафов.
 * @returns {{hit:[], toggles:[], aimReduce:number, jointAimMod:number, eyeAimMod:number, headAimMod:number, noJointPenalty:boolean, range:Set<string>, rerolls:string[], notes:string[]}}
 */
export function talentAttackContext(actor, weapon, opts = {}) {
  const { isMelee = false, techniqueOpts = null } = opts || {};
  const res = {
    hit: eliteHitMods(actor, isMelee), toggles: [], aimReduce: 0,
    jointAimMod: 0, eyeAimMod: 0, headAimMod: 0, noJointPenalty: false,
    range: new Set(), rerolls: [], notes: []
  };
  if (elitePassives(actor?.items).has("matter")) res.jointAimMod += 20;
  const wType = weapon?.system?.weaponType || "";
  for (const t of ownedTalents(actor).values()) {
    const m = t.mech; if (!m) continue;
    for (const [i, h] of (m.hit || []).entries()) {
      if ((h.melee && !isMelee) || (h.ranged && isMelee)) continue;
      if (h.wType && !h.wType.includes(wType)) continue;
      const when = val(h.when, actor, t);
      const hMod = val(h.mod, actor, t) || 0;
      res.hit.push({ key: `${t.en}#${i}`, label: h.label || (when ? `${t.ru}: ${when}` : t.ru), mod: hMod, auto: !!h.auto, rof: h.rof || null });
    }
    if (m.toggle) {
      const g = m.toggle;
      if (!((g.melee && !isMelee) || (g.ranged && isMelee) || (g.wType && !g.wType.includes(wType))))
        res.toggles.push({ key: t.en, label: g.label });
    }
    if (m.aim) {
      res.aimReduce += (isMelee ? m.aim.melee : m.aim.ranged) || 0;
      if (m.aim.joint) res.jointAimMod += val(m.aim.joint, actor, t) || 0;
      if (m.aim.eye) res.eyeAimMod += val(m.aim.eye, actor, t) || 0;
      if (m.aim.head && (isMelee || m.aim.ranged !== undefined)) res.headAimMod += val(m.aim.head, actor, t) || 0;
      if (m.aim.noJointPenalty && (isMelee || m.aim.ranged !== undefined)) res.noJointPenalty = true;
    }
    if (m.range) res.range.add(m.range);
    if (m.reroll && (m.roll || m.hit || m.toggle || m.combatReroll)) res.rerolls.push(`${t.ru}: ${m.reroll}`);
  }
  for (const p of ATTACK_CTX_PROVIDERS) { try { p(actor, weapon, { isMelee, techniqueOpts }, res); } catch (e) { console.error(e); } }
  chaosAttackContext(actor, weapon, opts, res);
  loyalAttackContext(actor, weapon, opts, res);
  xenosAttackContext(actor, weapon, opts, res);
  const archAtk = archetypeAttackMods(actor, { isMelee, weapon });
  if (archAtk.hitMod) {
    res.hit.push({
      key: "arch#hitMod",
      label: archAtk.notes?.[0] || "Архетип / Принадлежность",
      mod: archAtk.hitMod,
      auto: true,
      rof: null
    });
  }
  for (const n of (archAtk.notes || [])) {
    if (n && !res.notes.includes(n)) res.notes.push(n);
  }
  // Ситуативные hitMod архетипов и принадлежностей (Натиск, засада, прицеливание, Вызов, Литании и т.д.) — галочки opt-in (auto: false).
  const matchedArchSpecs = [...matchArchetypeSpecs(actor)];
  const matchedAffilSpec = matchAffiliationSpec(actor);
  if (matchedAffilSpec) matchedArchSpecs.push(matchedAffilSpec);
  const archBaseCtx = { isMelee, weapon };
  for (const spec of matchedArchSpecs) {
    if (!spec || typeof spec.attackMods !== "function") continue;
    const specTag = spec.id || spec.name || "spec";
    const baseHit = Number((spec.attackMods(actor, archBaseCtx) || {}).hitMod) || 0;
    const pushCond = (suffix, modVal, label, rof = null) => {
      const m = Number(modVal) || 0;
      if (!m) return;
      const key = `arch#${specTag}#${suffix}`;
      if (res.hit.some(h => h.key === key)) return;
      res.hit.push({ key, label: label || spec.name || "Архетип", mod: m, auto: false, rof });
    };
    let chargeDelta = 0;
    if (isMelee) {
      const chFx = spec.attackMods(actor, { ...archBaseCtx, rofMode: "charge" }) || {};
      chargeDelta = (Number(chFx.hitMod) || 0) - baseHit;
      if (chargeDelta) pushCond("charge", chargeDelta, chFx.notes?.[0], ["charge"]);
    }
    const ambFx = spec.attackMods(actor, { ...archBaseCtx, fromAmbush: true }) || {};
    const ambushDelta = (Number(ambFx.hitMod) || 0) - baseHit;
    if (ambushDelta) pushCond("ambush", ambushDelta, ambFx.notes?.[0], null);
    if (isMelee) {
      const caFx = spec.attackMods(actor, { ...archBaseCtx, rofMode: "charge", fromAmbush: true }) || {};
      const caDelta = (Number(caFx.hitMod) || 0) - baseHit - chargeDelta - ambushDelta;
      if (caDelta) pushCond("chargeAmbush", caDelta, caFx.notes?.[0], ["charge"]);
    }
    if (!ambushDelta) {
      const aimFx = spec.attackMods(actor, { ...archBaseCtx, aimed: true }) || {};
      const aimDelta = (Number(aimFx.hitMod) || 0) - baseHit;
      if (aimDelta) pushCond("aimed", aimDelta, aimFx.notes?.[0], null);
    }
    if (!isMelee) {
      const cfFx = spec.attackMods(actor, { ...archBaseCtx, crossfire: true }) || {};
      const cfDelta = (Number(cfFx.hitMod) || 0) - baseHit;
      if (cfDelta) pushCond("crossfire", cfDelta, cfFx.notes?.[0], null);
      const lrFx = spec.attackMods(actor, { ...archBaseCtx, longRange: true }) || {};
      const lrDelta = (Number(lrFx.hitMod) || 0) - baseHit;
      if (lrDelta) pushCond("longRange", lrDelta, lrFx.notes?.[0], null);
    } else {
      const litFx = spec.attackMods(actor, { ...archBaseCtx, litaniesActive: true }) || {};
      const litDelta = (Number(litFx.hitMod) || 0) - baseHit;
      if (litDelta) pushCond("litanies", litDelta, litFx.notes?.[0], null);
      const duelFx = spec.attackMods(actor, { ...archBaseCtx, duel: true }) || {};
      const duelDelta = (Number(duelFx.hitMod) || 0) - baseHit;
      if (duelDelta) pushCond("duel", duelDelta, duelFx.notes?.[0], null);
    }
    const oathFx = spec.attackMods(actor, { ...archBaseCtx, oathTarget: true }) || {};
    const oathDelta = (Number(oathFx.hitMod) || 0) - baseHit;
    if (oathDelta) pushCond("oath", oathDelta, oathFx.notes?.[0], null);
  }
  const pathAtk = aeldariPathAttackMods(actor, { isMelee, weapon });
  if (pathAtk.hitMod) {
    res.hit.push({
      key: "aelPath#hitMod",
      label: pathAtk.notes?.[0] || "Путь Азуриана / Воинский Аспект",
      mod: pathAtk.hitMod,
      auto: true,
      rof: null
    });
  }
  for (const n of (pathAtk.notes || [])) {
    if (n && !res.notes.includes(n)) res.notes.push(n);
  }
  const wave6BaseAtk = wave6AttackMods(actor, { isMelee, weapon });
  for (const [kTag, eAtk] of [
    ["loyalW5", loyalistEliteWave5AttackMods(actor, { isMelee, weapon })],
    ["eliteW5", wave5EliteAttackMods(actor, { isMelee, weapon })],
    ["wave6", wave6BaseAtk]
  ]) {
    if (eAtk?.hitMod) {
      res.hit.push({ key: `${kTag}#hitMod`, label: eAtk.notes?.[0] || "Элитный архетип", mod: eAtk.hitMod, auto: true, rof: null });
    }
    for (const n of (eAtk?.notes || [])) {
      if (n && !res.notes.includes(n)) res.notes.push(n);
    }
  }
  // Ситуативные hitMod проклятий легионов / происхождений Wave 6 (напр. Raven Guard Натиск, Alpha Legion засада, Хаос).
  const w6BaseHit = Number(wave6BaseAtk?.hitMod) || 0;
  if (isMelee) {
    const w6Charge = wave6AttackMods(actor, { isMelee: true, weapon, rofMode: "charge" });
    const w6ChargeDelta = (Number(w6Charge?.hitMod) || 0) - w6BaseHit;
    if (w6ChargeDelta) {
      res.hit.push({
        key: "wave6#charge",
        label: w6Charge.notes?.[0] || "Наследие Легиона (Натиск)",
        mod: w6ChargeDelta,
        auto: false,
        rof: ["charge"]
      });
    }
    const w6Chaos = wave6AttackMods(actor, { isMelee: true, weapon, targetIsChaos: true, targetIsDaemon: true });
    const w6ChaosDelta = (Number(w6Chaos?.hitMod) || 0) - w6BaseHit;
    if (w6ChaosDelta) {
      res.hit.push({
        key: "wave6#vsChaos",
        label: w6Chaos.notes?.[0] || "Ненависть к Хаосу / Демонам",
        mod: w6ChaosDelta,
        auto: false,
        rof: null
      });
    }
  }
  const w6Ambush = wave6AttackMods(actor, { isMelee, weapon, fromAmbush: true });
  const w6AmbushDelta = (Number(w6Ambush?.hitMod) || 0) - w6BaseHit;
  if (w6AmbushDelta) {
    res.hit.push({
      key: "wave6#ambush",
      label: w6Ambush.notes?.[0] || "Засада (Наследие / Происхождение)",
      mod: w6AmbushDelta,
      auto: false,
      rof: null
    });
  }
  // Проникающее (снаряд застрял в голове): −10 на все атаки до извлечения.
  const piercingAllPen = Number(actor?.system?.piercingPenalties?.allActionsPenalty) || 0;
  if (piercingAllPen !== 0) {
    res.hit.push({
      key: "cond#piercing-head",
      label: "Проникающее (снаряд в голове)",
      mod: piercingAllPen,
      auto: true,
      rof: null
    });
  }
  return res;
}

/**
 * Бросок атаки: суммарные эффекты талантов и особых правил оружия.
 * ctx: { actor, weapon, isMelee, rofMode, maximal, props (resolved), hit, toggles:[en], aimTarget, pointBlank, shortRange, aimed, gripKey, deg }
 */
export function talentRollFx(ctx) {
  const fx = {
    dmg: 0, pen: 0, deg: 0, reliability: 0, props: [], removeProps: [], tearingExtra: 0,
    critBonus: 0, extraExtremeLevel: 0, bonusDice: 0, bonusFormulas: [], targetEvadeMod: 0, shieldRatingPenalty: 0,
    damageType: "", damageSubtype: "",
    useAgForSb: false, useWpbForSb: false, noForcePen: false,
    halfTargetTb: false, tripleNetDamage: false, soakWithWp: false, ignoreOrganicTb: false,
    ignoreArmor: false, ignoreShield: false, bypassMeltaPen: 0,
    rerollDmgBest: false, dieAdd: 0, dmgMult: 1, unarmedD10: false, unarmedWarrior: false,
    sniperAssassin: false, penMult: 1,
    doubleTap: false, cageFiring: false, evadeCostMult: 1, extraHits: 0, purgeTheWitch: false,
    notes: [], cardNotes: []
  };
  const add = (e, label, additiveCrit = false) => {
    if (!e) return;
    fx.dmg += e.dmg || 0; fx.pen += e.pen || 0; fx.deg += e.deg || 0; fx.reliability += e.reliability || 0;
    fx.bonusDice += e.bonusDice || 0;
    if (e.firstHitDice) fx.firstHitDice = (fx.firstHitDice || 0) + e.firstHitDice;
    if (e.executionerShot) fx.executionerShot = true;
    if (e.noDamage) fx.noDamage = true;
    if (e.doubleTap) fx.doubleTap = true;
    if (e.cageFiring) fx.cageFiring = true;
    if (Number(e.evadeCostMult) > 1) fx.evadeCostMult = Math.max(fx.evadeCostMult, Number(e.evadeCostMult));
    if (Number(e.extraHits) > 0) fx.extraHits += Number(e.extraHits);
    if (e.purgeTheWitch) fx.purgeTheWitch = true;
    fx.extraExtremeLevel += e.extraExtremeLevel || 0;
    fx.targetEvadeMod += e.targetEvadeMod || 0;
    fx.shieldRatingPenalty += e.shieldRatingPenalty || 0;
    if (e.bonusFormula) fx.bonusFormulas.push(String(e.bonusFormula));
    if (e.damageType) fx.damageType = e.damageType;
    if (e.damageSubtype) fx.damageSubtype = e.damageSubtype;
    fx.tearingExtra = Math.max(fx.tearingExtra, e.tearingExtra || 0);
    fx.critBonus = additiveCrit ? (fx.critBonus + (e.critBonus || 0)) : Math.max(fx.critBonus, e.critBonus || 0);
    if (Array.isArray(e.props)) fx.props.push(...e.props);
    if (Array.isArray(e.removeProps)) fx.removeProps.push(...e.removeProps);
    if (e.useAgForSb) fx.useAgForSb = true;
    if (e.useWpbForSb) fx.useWpbForSb = true;
    if (e.noForcePen) fx.noForcePen = true;
    if (e.halfTargetTb) fx.halfTargetTb = true;
    if (e.tripleNetDamage) fx.tripleNetDamage = true;
    if (e.soakWithWp) fx.soakWithWp = true;
    if (e.ignoreOrganicTb) fx.ignoreOrganicTb = true;
    if (e.ignoreArmor) fx.ignoreArmor = true;
    if (e.ignoreShield) fx.ignoreShield = true;
    if (e.bypassMeltaPen > 0) fx.bypassMeltaPen = fx.bypassMeltaPen > 0 ? Math.min(fx.bypassMeltaPen, e.bypassMeltaPen) : e.bypassMeltaPen;
    if (e.rerollDmgBest) fx.rerollDmgBest = true;
    if (e.dieAdd) fx.dieAdd += Number(e.dieAdd) || 0;
    if (e.dmgMult && Number(e.dmgMult) > 1) fx.dmgMult *= Number(e.dmgMult);
    if (e.penMult && Number(e.penMult) > 1) fx.penMult *= Number(e.penMult);
    if (e.unarmedD10) fx.unarmedD10 = true;
    if (e.unarmedWarrior) fx.unarmedWarrior = true;
    if (e.sniperAssassin) fx.sniperAssassin = true;
    if (e.label || label) fx.notes.push(e.label || label);
    if (Array.isArray(e.cardNotes)) fx.cardNotes.push(...e.cardNotes);
    else if (e.cardNote) fx.cardNotes.push(String(e.cardNote));
  };
  for (const t of ownedTalents(ctx.actor).values()) {
    const m = t.mech; if (!m) continue;
    if (m.roll) add(m.roll(ctx));
    if (m.toggle && (ctx.toggles || []).includes(t.en)) add(m.toggle.fx(ctx.actor, ctx), m.toggle.label);
  }
  for (const p of ROLL_FX_PROVIDERS) {
    try {
      const res = p(ctx);
      if (Array.isArray(res)) for (const e of res) add(e, null, true);
      else add(res, null, true);
    } catch (e) { console.error(e); }
  }
  return fx;
}

/** Психосила: эффекты талантов на манифестацию. */
export function talentPsyFx(actor, power, opts = {}) {
  const fx = { testMod: 0, phenMod: 0, perilsMod: 0, pushPR: 0, ePR: 0, restraint: false, twoPhen: false, notes: [] };
  const pn = String(power?.name || "").toLowerCase();
  const isPush = opts?.mode === "push";
  for (const t of ownedTalents(actor).values()) {
    const p = t.mech?.psy; if (!p) continue;
    if (p.focus && pn) {
      const specs = t.items.map(i => (i.system?.specialization || i.name.match(/\(([^)]*)\)/)?.[1] || "").trim().toLowerCase()).filter(Boolean);
      const ruPart = pn.split(" / ").pop().trim();
      const enPart = pn.split(" / ")[0].trim();
      if (specs.some(s => pn.includes(s) || (ruPart && s.includes(ruPart)) || (enPart && s.includes(enPart)))) {
        fx.testMod += p.focus; fx.phenMod -= p.focus; fx.notes.push(`${t.ru}: +${p.focus} к психотесту, −${p.focus} к Феноменам`);
      }
    }
    if (p.pushPR)    { fx.pushPR += p.pushPR; fx.notes.push(`${t.ru}: +${p.pushPR} PR в Усиленном режиме`); }
    if (p.restraint) fx.restraint = true;
    if (p.twoPhen)   fx.twoPhen = true;
    if (p.phenMod) {
      if (p.normalOnly && isPush) {
        fx.notes.push(`${t.ru}: бонус к Феноменам не действует в Усиленном режиме`);
      } else {
        fx.phenMod += p.phenMod; fx.notes.push(`${t.ru}: ${p.phenMod} к Феноменам`);
      }
    }
    if (p.perilsMod) { fx.perilsMod += p.perilsMod; fx.notes.push(`${t.ru}: ${p.perilsMod} к Прорыву`); }
    if (p.note && !p.phenMod && !p.perilsMod && !p.pushPR && !p.focus) fx.notes.push(p.note);
  }
  for (const p of PSY_FX_PROVIDERS) {
    try { p(actor, power, fx, opts); } catch (e) { console.error(e); }
  }
  return fx;
}

/** Входящий урон: поправки цели (Hardened Soul, True Grit, Superagility, Determination To Fight, Экзархи, Ведьмины клинки). */
export function talentDamageIn(actor) {
  const fx = {
    warpSoak: 0, trueGrit: false, superagility: false, determinationToFight: false,
    apVsWarpWeapon: false, fireDragonAp: false, rollingWithPunches: false,
    painIsAnIllusion: false, oneAgainstAHundred: false, snakeEater: false,
    immortolatorActive: false, witchbladeOfIsha: false
  };
  for (const t of ownedTalents(actor).values()) {
    const d = t.mech?.dmgIn; if (!d) continue;
    fx.warpSoak += val(d.warpSoak, actor, t) || 0;
    if (d.trueGrit) fx.trueGrit = true;
    if (d.superagility) fx.superagility = true;
    if (d.determinationToFight) fx.determinationToFight = true;
    if (d.apVsWarpWeapon) fx.apVsWarpWeapon = true;
    if (d.fireDragonAp) fx.fireDragonAp = true;
    if (d.rollingWithPunches) fx.rollingWithPunches = true;
    if (d.painIsAnIllusion) fx.painIsAnIllusion = true;
    if (d.oneAgainstAHundred) fx.oneAgainstAHundred = true;
    if (d.snakeEater) fx.snakeEater = true;
  }
  // Активное экипированное особое оружие Аэльдари, дающее защитные свойства владельцу.
  for (const it of actor?.items ?? []) {
    if (it.type !== "weapon" || !it.system?.equipped) continue;
    const nm = String(it.name || "");
    if (/Самосожжение|Immortolator/i.test(nm) && actor?.system?.isPsyker) fx.immortolatorActive = true;
    if (/Ведьмин Клинок Иши|Witchblade of Isha/i.test(nm)) fx.witchbladeOfIsha = true;
  }
  return fx;
}

/** Правила Усталости от талантов: Set("tireless" | "mentalFortitude"). */
export function talentFatigueRules(actor) {
  return new Set([...ownedTalents(actor).values()].map(t => t.mech?.fatigue).filter(Boolean));
}

/** Бонус ОД от «Eldar Agility / Эльдарская Ловкость» (+1 ОД за взятие до 3×; на 3-м +1 действие Атака). */
export function eldarAgilityBonus(actor) {
  const rec = ownedTalents(actor).get("Eldar Agility");
  const ranks = Math.min(3, rec?.ranks || 0);
  return { ranks, ap: ranks, extraAttack: ranks >= 3 };
}

/** Доп. Реакция на таланты Боли от «Cruel Desire / Жестокое Желание». */
export function cruelDesireReactions(actor) {
  return ownedTalents(actor).has("Cruel Desire") ? 1 : 0;
}

/** Снижение стоимости талантов за ОБ в Очках Боли от «Master of Pain / Мастер Боли» (до −2). */
export function masterOfPainDiscount(actor) {
  const rec = ownedTalents(actor).get("Master of Pain");
  return Math.min(2, rec?.ranks || 0);
}

/** Проверка владения эльдарским / кабалитским оружием по талантам тренировки. */
export function hasEldarWeaponTraining(actor, kind = "any") {
  const owned = ownedTalents(actor);
  if (kind === "eldar") return owned.has("Eldar Weapon Training");
  if (kind === "kabalite") return owned.has("Kabalite Weapon Training");
  return owned.has("Eldar Weapon Training") || owned.has("Kabalite Weapon Training");
}

/**
 * Памятки «таланты, упоминающие этот навык» — для талантов без строки в реестре.
 * Ищем английское имя навыка или его русскую подпись в тексте таланта.
 */
export function talentMentions(actor, { en = "", ru = "" } = {}) {
  const res = [];
  const reEn = en ? new RegExp(`\\b${en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i") : null;
  for (const t of ownedTalents(actor).values()) {
    if (t.mech?.test) continue;
    const txt = String(t.items[0].system?.benefit || t.items[0].system?.description || "");
    if ((reEn && reEn.test(txt)) || (ru && txt.toLowerCase().includes(ru.toLowerCase())))
      res.push({ name: t.ru, text: txt.replace(/<[^>]+>/g, "").slice(0, 400) });
  }
  return res;
}
