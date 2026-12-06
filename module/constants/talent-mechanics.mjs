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

/** Внешние поставщики модификаторов (регистрируются модулями, напр. module/nightlords, module/loyalists). */
export const TEST_MOD_PROVIDERS = [];
export const ATTACK_CTX_PROVIDERS = [];
export const ROLL_FX_PROVIDERS = [];
export const PSY_FX_PROVIDERS = [];

export const TALENT_MECH = {
  // ── Избегания (Уклонение / Парирование): считаются в карточке защиты ─────
  "Chaotic Pattern":   { test: [{ skill: ["dodge"], mod: 10, auto: true }] },
  "Shield Stance":     { test: [{ skill: ["parry"], mod: (a) => a.system?.meleeStance === "defensive" ? 10 : 0, auto: true, note: "щитом в Защитной Стойке" }] },
  "Virtuoso of Protection": { test: [{ skill: ["parry"], mod: (a) => a.system?.meleeStance === "defensive" ? 20 : 0, auto: true }] },
  "Geminae Superia":   { test: [{ skill: ["dodge", "parry"], mod: 10, when: "охраняет Благословлённого / Живого Святого" }] },
  "Accept Any Challenge": { test: [{ skill: ["dodge", "parry"], mod: 10, when: "против принятого вызова" }] },
  "Lock-Shield Chain": { test: [{ skill: ["parry"], mod: 10, when: "рядом арбитр со щитом держит строй" }] },
  "Shield Drill":      { test: [{ skill: ["parry"], mod: 10, when: "союзник со щитом в 2 м" }] },
  "Living Wall":       { test: [{ skill: ["dodge", "parry"], mod: 10, when: "Целестинка в 3 м от носителя таланта" }] },
  "Shroudpsalm":       { test: [{ skill: ["dodge", "parry"], mod: 10, when: "Псалом Покрова — против стрельбы" }] },
  // ── Внимательность / Стойкость / Смелость / Скорость ──────────────────────
  "Heightened Senses": { test: [{ skill: ["awareness"], char: ["per"], mod: 10, when: (t) => `тест чувства «${t.spec || "выбранного"}»` }] },
  "Taster":            { test: [{ skill: ["awareness"], char: ["per"], mod: 20, when: "нюх" }, { skill: ["awareness"], char: ["per"], mod: 40, when: "вкус — распознать яд" }] },
  "Sentry":            { test: [{ skill: ["awareness"], adv: true, when: "Awareness свободным действием" }] },
  "Analytical Eye":    { test: [{ skill: ["awareness"], degX2: true, when: "через I, не свободным действием — Успехи ×2" }] },
  "Thiefcatcher":      { test: [{ skill: ["awareness"], deg: (a) => half(bonus(a, "per")), when: "распознать маскировку/Sleight of Hand" }] },
  "Security Detail":   { test: [{ skill: ["awareness"], deg: 1, when: "поиск спрятанного (Unnatural P +2)" }] },
  "Light Sleeper":     { test: [{ skill: ["awareness"], char: ["per"], note: "Во сне считается бодрствующим." }] },
  "Catfall":           { test: [{ skill: ["acrobatics"], mod: 20, when: "Группирование" }] },
  "Decadence":         { test: [{ char: ["t", "wp"], mod: 10, when: "против наркотиков / Зависимости" }] },
  "Resistance":        { test: [{ char: ["t", "wp", "ag"], mod: 10, when: (t) => `сопротивление: ${t.spec || "специализация"}` }] },
  "Tempered Cocoon":   { test: [{ char: ["t"], mod: 10, adv: true, when: "против жара, холода, вакуума" }] },
  "Thumper":           { test: [{ char: ["t"], adv: true, when: "против Оглушения ударной волной" }] },
  "Fireman":           { test: [{ char: ["ag"], mod: 30, when: "тушение себя или других" }] },
  "Die Hard":          { reroll: "тесты на Кровотечение и смерть от шока" },
  "Iron Jaw":          { test: [{ char: ["t"], note: "Оглушён: тест T+0, чтобы игнорировать." }] },
  "Nerves of Steel":   { reroll: "тесты на Подавление" },
  "Unshakeable Will":  { reroll: "тесты Морали" },
  "Hatred":            { hit: [{ melee: true, mod: 10, when: (t) => `цель Ненавистна${t.spec ? ` (${t.spec})` : ""}` }],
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
  "Peer":              { test: [{ skill: SOCIAL, mod: 10, when: (t) => `с группой: ${t.spec || "Peer"}` }] },
  "Good Reputation":   { test: [{ skill: SOCIAL, mod: 10, when: (t) => `с группой: ${t.spec || "репутация"}` }] },
  "Enemy":             { test: [{ skill: SOCIAL, mod: -10, when: (t) => `с группой-врагом: ${t.spec || "Enemy"} (−10 за уровень)` }] },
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
  // ── Книга Трона (гл. IV) ────────────────────────────────────────────────
  "Bolter Doctrine":   { hit: [{ ranged: true, rof: ["semi"], wType: ["bolt"], mod: 10, auto: true, label: "Bolter Doctrine: полуавтомат" }],
                         roll: ({ isMelee, weapon, rofMode }) => (!isMelee && rofMode === "single" && weapon.system.weaponType === "bolt") ? { pen: 1, label: "Bolter Doctrine: +1 Pen одиночным" } : null },
  "Witch Hunter":      { hit: [{ mod: 10, when: "цель — псайкер" }] },
  "Oath of Moment":    { reroll: "проваленные попадания по цели Клятвы Момента — раз в Раунд", combatReroll: true },
  "Sanctioned Discipline": { psy: { phenMod: -10, note: "Связанный псайкер: −10 к Феноменам" } },
  "Warp Ward":         { psy: { perilsMod: -20, note: "−20 к броску Прорыва" } },
  "Sacred Flame":      { toggle: { ranged: true, wType: ["flame", "melta"], label: "Sacred Flame: +1d5 урона (освящённое пламя по демонам/еретикам)", fx: () => ({ bonusFormula: "1d5", props: [{ key: "sanctified" }], label: "Sacred Flame: +1d5" }) } },
  "Cleansing Fire":    { hit: [{ ranged: true, wType: ["flame", "melta"], mod: 10, when: "цель — демон или мутант" }] },
  "Righteous Fury":    { toggle: { label: "Righteous Fury: +1 к уровню Крита против еретиков/демонов", fx: () => ({ critBonus: 1 }) } },
  "Inquisitor's Gaze": { test: [{ skill: ["scrutiny", "interrogate"], mod: 10, auto: true }] },
  "Xenologist":        { test: [{ skill: ["forbiddenLore", "medicae"], mod: 10, when: "ксеносы" }], hit: [{ mod: 10, when: "цель — изученный ксенос" }] },
  "Interrogation Mastery": { test: [{ skill: ["interrogate"], degX2: true, when: "допрос — Успехи ×2" }] },
  "Exorcist":          { test: [{ skill: ["forbiddenLore"], char: ["wp"], mod: 10, when: "экзорцизм / против демонов" }] },
  "Daemon Lore":       { test: [{ skill: ["forbiddenLore", "awareness"], mod: 10, when: "демоны и следы Варпа" }] },
  "Hero of the Imperium": { test: [{ skill: ["command"], char: ["inf"], mod: 10, when: "с имперцами" }] },
  "Grenadier":         { roll: ({ isMelee, weapon }) => (!isMelee && (weapon.system.weaponType === "grenade" || weapon.system.weaponType === "launcher" || weapon.system.weaponClass === "thrown")) ? { label: "Grenadier: +1 граната (свободн. доставание / уменьш. разброс)" } : null },
  "Take Cover!":       { test: [{ skill: ["dodge"], mod: 10, when: "от стрельбы или взрыва (в укрытие)" }] },
  "Unshakeable Faith": { reroll: "проваленные тесты Страха и Подавления (1/сцену)" },
  "Deny the Witch":    { test: [{ char: ["wp"], mod: 10, when: "сопротивление психосиле" }] },
  "Psychic Hood Training": { test: [{ char: ["wp"], mod: 10, when: "подавление психосилы Психическим Капюшоном" }] },
  "Emperor's Radiance": { psy: { note: "Emperor's Radiance: атакующие силы получают Sanctified и +PR урона по демонам" } },
  "Omnissiah's Vengeance": { hit: [{ mod: 10, when: "цель — еретех, демон-машина или ксенотех" }] },
  "Stare of the Law":  { test: [{ skill: ["intimidate", "interrogate"], mod: 10, when: "именем Лекс Империалис / цель Ордера" }] },
  "Precinct Contacts": { test: [{ skill: ["inquiry"], char: ["inf"], mod: 10, when: "через сеть Арбитрес / улей" }] },
  "Amputator Drill":   { test: [{ skill: ["medicae"], mod: 10, when: "полевая операция / крит. рана" }] },
  "Letter of the Lex": { test: [{ skill: ["commonLore", "scrutiny"], mod: 10, when: "закон и право Империума" }] },
  "Venerated":         { test: [{ skill: ["command"], char: ["inf"], mod: 10, when: "с Экклезиархией и верными" }] },
  "Noble Authority":   { test: [{ skill: ["command", "charm"], char: ["inf"], mod: 10, when: "Давление / имперская аристократия" }] },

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
  "Wrestler":          { reroll: "тест Борьбы / Захвата / Уклонения от Захвата (раз в Ход)" }
};

// ── Таланты актора: имя (EN до « / »), специализация, число взятий ─────────────
let _slugIndex = null;
let _slugIndexCount = -1;
function _resolveTalentKeyBySlug(slug) {
  const s = normalizeSlug(slug);
  if (!s) return "";
  const keys = Object.keys(TALENT_MECH);
  if (!_slugIndex || _slugIndexCount !== keys.length) {
    _slugIndex = new Map();
    for (const k of keys) _slugIndex.set(toTalentSlug(k), k);
    _slugIndexCount = keys.length;
  }
  return _slugIndex.get(s) || "";
}

export function ownedTalents(actor) {
  const out = new Map();
  for (const i of actor?.items ?? []) {
    if (i.type !== "talent") continue;
    const full = String(i.name);
    let en = full.split(" / ")[0].trim();
    const pm = en.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    let spec = i.system?.specialization || "";
    if (pm) { en = pm[1].trim(); spec = spec || pm[2]; }
    const slugKey = _resolveTalentKeyBySlug(i.system?.slug);
    const key = slugKey || en;
    const mech = TALENT_MECH[key];
    const rec = out.get(key) || { en: key, name: full, ru: full.split(" / ")[1] || full, spec, ranks: 0, mech, items: [] };
    rec.ranks += 1; rec.items.push(i);
    out.set(key, rec);
  }
  return out;
}

const val = (v, a, t) => (typeof v === "function" ? v(a, t) : v);

/** Модификаторы теста навыка/характеристики: [{key,label,mod,adv,deg,degX2,auto,note}]. */
export function talentTestMods(actor, { skillKey = "", charKey = "" } = {}) {
  const res = [];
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
  // Органы Геносемени, мутации легиона и расовые тела (helpers/physiology.mjs).
  return res.concat(physioTestMods(actor, { skillKey, charKey }));
}

/** Памятки о перебросах у талантов актора. */
export function talentRerolls(actor) {
  return [...ownedTalents(actor).values()].filter(t => t.mech?.reroll).map(t => `${t.ru}: переброс — ${t.mech.reroll}`)
    .concat(physioRerolls(actor));
}

/**
 * Окно атаки: модификаторы к попаданию, условные эффекты броска и правки штрафов.
 * @returns {{hit:[], toggles:[], aimReduce:number, range:Set<string>, rerolls:string[]}}
 */
export function talentAttackContext(actor, weapon, { isMelee }) {
  const res = { hit: [], toggles: [], aimReduce: 0, range: new Set(), rerolls: [] };
  const wType = weapon?.system?.weaponType || "";
  for (const t of ownedTalents(actor).values()) {
    const m = t.mech; if (!m) continue;
    for (const [i, h] of (m.hit || []).entries()) {
      if ((h.melee && !isMelee) || (h.ranged && isMelee)) continue;
      if (h.wType && !h.wType.includes(wType)) continue;
      const when = val(h.when, actor, t);
      res.hit.push({ key: `${t.en}#${i}`, label: h.label || (when ? `${t.ru}: ${when}` : t.ru), mod: h.mod, auto: !!h.auto, rof: h.rof || null });
    }
    if (m.toggle) {
      const g = m.toggle;
      if (!((g.melee && !isMelee) || (g.ranged && isMelee) || (g.wType && !g.wType.includes(wType))))
        res.toggles.push({ key: t.en, label: g.label });
    }
    if (m.aim) res.aimReduce += (isMelee ? m.aim.melee : m.aim.ranged) || 0;
    if (m.range) res.range.add(m.range);
    if (m.reroll && (m.roll || m.hit || m.toggle || m.combatReroll)) res.rerolls.push(`${t.ru}: ${m.reroll}`);
  }
  for (const p of ATTACK_CTX_PROVIDERS) { try { p(actor, weapon, { isMelee }, res); } catch (e) { console.error(e); } }
  return res;
}

/**
 * Бросок атаки: суммарные эффекты талантов.
 * ctx: { actor, weapon, isMelee, rofMode, maximal, props (resolved), hit, toggles:[en] }
 */
export function talentRollFx(ctx) {
  const fx = { dmg: 0, pen: 0, deg: 0, reliability: 0, props: [], tearingExtra: 0, critBonus: 0, bonusDice: 0, bonusFormulas: [], notes: [] };
  const add = (e, label, additiveCrit = false) => {
    if (!e) return;
    fx.dmg += e.dmg || 0; fx.pen += e.pen || 0; fx.deg += e.deg || 0; fx.reliability += e.reliability || 0;
    fx.bonusDice += e.bonusDice || 0;
    if (e.bonusFormula) fx.bonusFormulas.push(String(e.bonusFormula));
    fx.tearingExtra = Math.max(fx.tearingExtra, e.tearingExtra || 0);
    fx.critBonus = additiveCrit ? (fx.critBonus + (e.critBonus || 0)) : Math.max(fx.critBonus, e.critBonus || 0);
    fx.props.push(...(e.props || []));
    if (e.label || label) fx.notes.push(e.label || label);
  };
  for (const t of ownedTalents(ctx.actor).values()) {
    const m = t.mech; if (!m) continue;
    if (m.roll) add(m.roll(ctx));
    if (m.toggle && (ctx.toggles || []).includes(t.en)) add(m.toggle.fx(ctx.actor), m.toggle.label);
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
export function talentPsyFx(actor, power) {
  const fx = { testMod: 0, phenMod: 0, perilsMod: 0, pushPR: 0, restraint: false, twoPhen: false, notes: [] };
  const pn = String(power?.name || "").toLowerCase();
  for (const t of ownedTalents(actor).values()) {
    const p = t.mech?.psy; if (!p) continue;
    if (p.focus) {
      const specs = t.items.map(i => (i.system?.specialization || i.name.match(/\(([^)]*)\)/)?.[1] || "").toLowerCase()).filter(Boolean);
      if (specs.some(s => pn.includes(s) || s.includes(pn.split(" / ").pop()))) {
        fx.testMod += p.focus; fx.phenMod -= p.focus; fx.notes.push(`${t.ru}: +${p.focus} к психотесту, −${p.focus} к Феноменам`);
      }
    }
    if (p.pushPR)    { fx.pushPR += p.pushPR; fx.notes.push(`${t.ru}: +${p.pushPR} PR в Усиленном режиме`); }
    if (p.restraint) fx.restraint = true;
    if (p.twoPhen)   fx.twoPhen = true;
    if (p.phenMod)   { fx.phenMod += p.phenMod; fx.notes.push(`${t.ru}: ${p.phenMod} к Феноменам`); }
    if (p.perilsMod) { fx.perilsMod += p.perilsMod; fx.notes.push(`${t.ru}: ${p.perilsMod} к Прорыву`); }
    if (p.note && !p.phenMod && !p.perilsMod && !p.pushPR && !p.focus) fx.notes.push(p.note);
  }
  for (const p of PSY_FX_PROVIDERS) {
    try { p(actor, power, fx); } catch (e) { console.error(e); }
  }
  return fx;
}

/** Входящий урон: поправки цели (Hardened Soul, True Grit). */
export function talentDamageIn(actor) {
  const fx = { warpSoak: 0, trueGrit: false };
  for (const t of ownedTalents(actor).values()) {
    const d = t.mech?.dmgIn; if (!d) continue;
    fx.warpSoak += val(d.warpSoak, actor, t) || 0;
    if (d.trueGrit) fx.trueGrit = true;
  }
  return fx;
}

/** Правила Усталости от талантов: Set("tireless" | "mentalFortitude"). */
export function talentFatigueRules(actor) {
  return new Set([...ownedTalents(actor).values()].map(t => t.mech?.fatigue).filter(Boolean));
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
