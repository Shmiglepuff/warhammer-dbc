// module/mechanicum/boot.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Книга «Арсенал Механикум, Сервиторы, Скитарии и тому подобное» —
//  интеграция всех игровых механик в движок бросков, производных данных и UI:
//   • TEST_MOD_PROVIDERS: Вольтлок (+30 Крафт/Ремонт), Хранилище Эмоций Best.Q
//     (+30 Scrutiny / +10 Соц.), Боевые Латы Сикарийца (+10/+20 Stealth),
//     Генератор Бета-Волн (+20 провокация), Омниспекс (+20 Awareness),
//     Бионика Почтения (+10 Соц. Механикум / +10 Техночудеса), Вольтаик Бластер
//     (−20 Соц. против Корпускариев/Электрожрецов), Посох Контроля (переброс Command),
//     Церебральная Техно-Митра (+5..+25 за 1..5⚙ / ×2 Командование машинами),
//     База Сервитора / Херувим (+40 против Демонической одержимости),
//     Шпиндели для Карабканья (+40 Athletics), Хроногладиатор (Очки Момента).
//   • ATTACK_CTX_PROVIDERS + ROLL_FX_PROVIDERS: Искореняющий Пистолет (3–7м / ≤3м),
//     Инцендиновый Зажигатель (сужение струи Spray → +Dmg/+Pen), Фосфорный Факел
//     (режим очистки 90°), Прорыватель (+5..+35 Pen), Посох Контроля (2р Concussive 0),
//     Адамантиновая Рука (×2 S.b), Маг-Инвертирующий Щит (+2 Dmg/Успех Дуговой Пике),
//     Аспергилла Тарента (+1 Dmg хай-тек / +1 Надёжность), Всплеск Императивов (+20 BS/WS),
//     спец-эффекты Вольтаик Бластера, Нейтронной Фузеи, Эгиды Анбарик и гранат.
//   • registerDerivedActorProvider: Всплеск Императивов (×2 ⚙ макс., +I.b реген, ×3 ⚡ макс.),
//     Боевые Латы Сикарийца (+1⚡ Актуаторных Банок при надевании броней), Бинарная Кора
//     (+I.b/+½I.b Когниции 2-го мозга), Кибернетическая Кора / Гидравлическая Клешня (−10 A
//     при Размере ≤ 0 без Фрейма Доминуса/Секутора/Архимагоса).
//   • game.warhammerDBC.openServitorReflash(actor): 1-клик диалог перепрошивки (56 шаблонов).
// ════════════════════════════════════════════════════════════════════════════

import { TEST_MOD_PROVIDERS, ATTACK_CTX_PROVIDERS, ROLL_FX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import { registerDerivedActorProvider } from "../data/derived/character.mjs";
import { effectiveImplantQuality } from "../constants/implant-mechanics.mjs";
import {
  SERVITOR_REFLASH_CATALOG,
  computeServitorReflashPlan
} from "../constants/mechanicum-servitors.mjs";
import {
  effectiveMechanicumRarity,
  resolveMechanicumDerivedState,
  hasSicarianBattleArmour,
  hasActiveMarshalCrown,
  hasControlStave,
  getEmotionalVault,
  getBetaWaveGenerator,
  hasOmnispex,
  getBionicsOfVeneration,
  hasVoltaicBlaster,
  getCerebralTechnoMitre,
  hasActiveAspergillum,
  hasActiveSurgeWafer,
  hasAdamantineHand,
  hasMagInverterShield,
  hasVoltlockWeapon,
  hasRunicCircuit,
  hasServitorOrCherubTrait,
  hasGladiatorMomentum,
  hasClimbingSpindles
} from "../helpers/mechanicum.mjs";
import { esc } from "../helpers/html.mjs";

const SOCIAL_SKILLS = new Set(["charm", "deceive", "intimidate", "command", "commerce", "inquiry", "interrogate"]);
const PROVOKE_SKILLS = new Set(["intimidate", "charm", "deceive"]);
const CRAFT_SKILLS = new Set(["techUse", "trade"]);
const HI_TECH_TYPES = new Set(["laser", "plasma", "melta", "power", "shock", "exotic", "grav", "graviton", "darklight", "fusion", "prisma", "monofilament"]);

const charBonus = (a, k) => Number(a?.system?.characteristics?.[k]?.bonus) || 0;

let _registered = false;

export function registerMechanicumMechanics() {
  if (_registered) return;
  _registered = true;

  // ── 1. Модификаторы тестов навыков и характеристик ────────────────────────
  TEST_MOD_PROVIDERS.push((actor, { skillKey, charKey }) => {
    if (!actor || actor.type !== "character") return [];
    const out = [];

    // Вольтлок Пистолет / Аркебуза: +30 Крафт и Ремонт
    if (CRAFT_SKILLS.has(skillKey) && hasVoltlockWeapon(actor)) {
      out.push({
        key: "mech-voltlock-craft",
        label: "Оружие Вольтлок: Крафт и Ремонт этого оружия",
        mod: 30,
        auto: false
      });
    }

    // Хранилище Эмоций (Best.Q): +30 Scrutiny, +10 Социальные тесты
    const qBoost = Number(actor.system?.frameState?.qualityBoost) || 0;
    const vault = getEmotionalVault(actor);
    if (vault) {
      const q = effectiveImplantQuality(vault, qBoost);
      if (q === "best" || q === "artisan") {
        if (skillKey === "scrutiny") {
          out.push({
            key: "mech-vault-scrutiny",
            label: "Хранилище Эмоций (Best.Q): когитаторный анализ эмоций",
            mod: 30,
            auto: true
          });
        } else if (SOCIAL_SKILLS.has(skillKey) || charKey === "fel") {
          out.push({
            key: "mech-vault-social",
            label: "Хранилище Эмоций (Best.Q): анализ чужих эмоций",
            mod: 10,
            auto: true
          });
        }
      }
    }

    // Боевые Латы Сикарийца (Мозжечковые Анализаторы Путей): +10 Stealth (+20 в промпустоши/имперском городе)
    if (skillKey === "stealth" && hasSicarianBattleArmour(actor)) {
      out.push({
        key: "mech-sicarian-stealth",
        label: "Боевые Латы Сикарийца (Мозжечковые Анализаторы): базовая скрытность",
        mod: 10,
        auto: true
      });
      out.push({
        key: "mech-sicarian-stealth-urban",
        label: "Боевые Латы Сикарийца: промпустошь или имперский город (удвоение, ещё +10)",
        mod: 10,
        auto: false
      });
    }

    // Генератор Бета-Волн: +20 провокация врага
    if (PROVOKE_SKILLS.has(skillKey) && getBetaWaveGenerator(actor)) {
      out.push({
        key: "mech-betawave-provoke",
        label: "Генератор Бета-Волн (пассив.): провокация, издёвки, вывод врага в Ярость",
        mod: 20,
        auto: false
      });
    }

    // Омниспекс: +20 Awareness (тепло, ноосфера, органика до 200 м)
    if (skillKey === "awareness" && hasOmnispex(actor)) {
      out.push({
        key: "mech-omnispex-aware",
        label: "Омниспекс (до 200 м): поиск источников тепла, ноосферы и органики",
        mod: 20,
        auto: false
      });
    }

    // Бионика Почтения: +10 Соц. тесты и Влияние с Механикум
    if ((SOCIAL_SKILLS.has(skillKey) || charKey === "fel" || charKey === "inf") && getBionicsOfVeneration(actor)) {
      out.push({
        key: "mech-veneration-social",
        label: "Бионика Почтения: Социальные тесты и Влияние в отношении Механикум (любой стороны)",
        mod: 10,
        auto: false
      });
    }

    // Вольтаик Бластер: −20 Соц. тесты (кроме Запугивания) против Корпускариев/Электрожрецов
    if (((SOCIAL_SKILLS.has(skillKey) && skillKey !== "intimidate") || charKey === "fel") && hasVoltaicBlaster(actor)) {
      out.push({
        key: "mech-voltaic-elec-pen",
        label: "Вольтаик Бластер: перманентный штраф против Корпускариев и Электрожрецов",
        mod: -20,
        auto: false
      });
    }

    // Посох Контроля (с активной Короной Маршала): переброс Command по скитариям
    if (skillKey === "command" && hasControlStave(actor) && hasActiveMarshalCrown(actor)) {
      out.push({
        key: "mech-control-stave-cmd",
        label: "Посох Контроля (Корона Маршала): переброс Командования скитариями + доп. Полудействие через Ноосферу",
        mod: 0,
        auto: false,
        note: "Переброс всех тестов Командования скитариями"
      });
    }

    // Церебральная Техно-Митра: 1–5 Когниции → +5..+25 (×2 на Командование машинами)
    const mitre = getCerebralTechnoMitre(actor);
    if (mitre) {
      const q = effectiveImplantQuality(mitre, qBoost);
      const isCmd = skillKey === "command";
      const dbl = isCmd && q !== "poor";
      const step = dbl ? 10 : 5;
      const runicNote = (q === "best" || q === "artisan") && hasRunicCircuit(actor)
        ? " (работает также на Техночудеса, Психосилы и Ритуалы)"
        : (q === "good" || q === "best" || q === "artisan" ? " (работает также на Техночудеса)" : "");
      out.push({
        key: "mech-mitre-1cog",
        label: `Церебральная Техно-Митра (1⚙${dbl ? ", Командование машинами ×2" : ""})${runicNote}`,
        mod: step,
        auto: false
      });
      out.push({
        key: "mech-mitre-3cog",
        label: `Церебральная Техно-Митра (3⚙${dbl ? ", Командование машинами ×2" : ""})`,
        mod: step * 3,
        auto: false
      });
      out.push({
        key: "mech-mitre-5cog",
        label: `Церебральная Техно-Митра (5⚙ макс.${dbl ? ", Командование машинами ×2" : ""})`,
        mod: step * 5,
        auto: false
      });
    }

    // База Сервитора / Херувим: +40 сопротивление Демонической одержимости
    if (charKey === "wp" && hasServitorOrCherubTrait(actor)) {
      out.push({
        key: "mech-servitor-possess",
        label: "База Сервитора / Херувим: сопротивление Демонической одержимости (демону −20)",
        mod: 40,
        auto: false
      });
    }

    // Шпиндели для Карабканья (Самехский Сервитор Искупления): +40 Athletics на Карабканье
    if (skillKey === "athletics" && hasClimbingSpindles(actor)) {
      out.push({
        key: "mech-spindles-climb",
        label: "Шпиндели для Карабканья: +40 на любые тесты Карабканья",
        mod: 40,
        auto: false
      });
    }

    // Хроногладиатор: Очки Момента (+5 за очко к WS, S, A)
    if ((charKey === "ws" || charKey === "s" || charKey === "ag") && hasGladiatorMomentum(actor)) {
      out.push({
        key: "mech-gladiator-mom-1",
        label: "Хроногладиатор: 1 Очко Момента (+5 WS/S/A; макс. A.b)",
        mod: 5,
        auto: false
      });
      out.push({
        key: "mech-gladiator-mom-3",
        label: "Хроногладиатор: 3 Очка Момента (+15 WS/S/A)",
        mod: 15,
        auto: false
      });
    }

    return out;
  });

  // ── 2. Окно атаки (модификаторы к попаданию и галочки броска) ─────────────
  ATTACK_CTX_PROVIDERS.push((actor, weapon, { isMelee }, res) => {
    if (!actor || actor.type !== "character") return;
    const wName = String(weapon?.name || "");
    const wType = String(weapon?.system?.weaponType || "").toLowerCase();
    const sB = charBonus(actor, "s");
    const iB = charBonus(actor, "int");

    // Искореняющий Пистолет: 3–7 м (+1d10 Dmg, +3 Pen) / ≤ 3 м (+2d10 Dmg, +6 Pen)
    if (!isMelee && /Eradication\s+Pistol|Искореняющ[а-яё]*\s+Пистолет/i.test(wName)) {
      res.toggles.push({
        key: "mech-erad-mid",
        label: "Искореняющий Пистолет (3–7 м): +1d10 Dmg и +3 Pen"
      });
      res.toggles.push({
        key: "mech-erad-close",
        label: "Искореняющий Пистолет (≤ 3 м): +2d10 Dmg и +6 Pen"
      });
    }

    // Инцендиновый Зажигатель: сужение струи Spray шагами по 5° → +1 Dmg / шаг, +1 Pen / 2 шага
    if (!isMelee && /Incendine\s+Igniter|Инцендинов[а-яё]*\s+Зажигатель/i.test(wName)) {
      res.toggles.push({
        key: "mech-incendine-2",
        label: "Сужение струи (−10° Spray): +2 Dmg и +1 Pen"
      });
      res.toggles.push({
        key: "mech-incendine-4",
        label: "Сужение струи (−20° Spray): +4 Dmg и +2 Pen"
      });
      res.toggles.push({
        key: "mech-incendine-6",
        label: "Фокус до 0° (−30° Spray): +6 Dmg и +3 Pen (теряет Spray и Linger)"
      });
    }

    // Фосфорный Факел: режим очистки
    if (!isMelee && /Phosphor\s+Torch|Фосфорн[а-яё]*\s+Факел/i.test(wName)) {
      res.toggles.push({
        key: "mech-phosphor-cleanse",
        label: "Режим очистки: Dmg → 0, Spray 90°, Rng +10 м (Flame только по растениям/трупам)"
      });
    }

    // Прорыватель: накапливающийся Pen (+5 за попадание по той же цели, до 40 Pen)
    if (isMelee && /^Breacher\b|Прорыватель/i.test(wName) && !/Катафрон/i.test(wName)) {
      res.toggles.push({ key: "mech-breacher-1", label: "Прорыватель (2-е попадание по цели): +5 Pen (итого 10)" });
      res.toggles.push({ key: "mech-breacher-3", label: "Прорыватель (4-е попадание по цели): +15 Pen (итого 20)" });
      res.toggles.push({ key: "mech-breacher-7", label: "Прорыватель (макс. разгон): +35 Pen (итого 40)" });
    }

    // Посох Контроля: двуручный хват даёт Concussive (0)
    if (isMelee && /Control\s+Stave|Посох\s+Контроля/i.test(wName)) {
      res.toggles.push({
        key: "mech-control-2h",
        label: "Посох Контроля (двуручный хват 2р): получает Concussive (0)"
      });
    }

    // Адамантиновая Рука: Полудействие перед рукопашной атакой → ×2 S.b
    if (isMelee && hasAdamantineHand(actor)) {
      res.toggles.push({
        key: "mech-adamantine-double",
        label: `Адамантиновая Рука (Полудействие перед ударом): удвоить S.b (+${sB} к урону)`
      });
    }

    // Маг-Инвертирующий Щит: перенаправление заряда в Дуговую Пику (+2 Dmg × Успехи T+0, макс. I.b)
    if (hasMagInverterShield(actor) && /Arc\s+Lance|Дуговая\s+Пика|Дуговой\s+Копь/i.test(wName)) {
      res.toggles.push({
        key: "mech-magshield-charge",
        label: `Маг-Инвертирующий Щит (заряд от попадания): +${Math.max(2, iB * 2)} Dmg (макс. I.b×2)`
      });
    }

    // Аспергилла Тарента (активирована): +1 Dmg Высокотехнологичному оружию
    if (hasActiveAspergillum(actor) && HI_TECH_TYPES.has(wType)) {
      res.toggles.push({
        key: "mech-aspergillum-dmg",
        label: "Аспергилла Тарента (свящ. масла активны): +1 Dmg хай-тек оружию, +1 Надёжность"
      });
    }

    // Пластина Всплеска Императивов (активна): +20 WS/BS
    const surge = hasActiveSurgeWafer(actor);
    if (surge) {
      res.hit.push({
        key: "mech-surge-wafer-hit",
        label: "Пластина Всплеска Императивов (активна): +20 BS и WS",
        mod: 20,
        auto: true
      });
    }

    // Хроногладиатор: Очки Момента к WS
    if (isMelee && hasGladiatorMomentum(actor)) {
      res.hit.push({
        key: "mech-gladiator-hit-1",
        label: "Хроногладиатор: +5 WS (1 Очко Момента)",
        mod: 5,
        auto: false
      });
      res.hit.push({
        key: "mech-gladiator-hit-3",
        label: "Хроногладиатор: +15 WS (3 Очка Момента)",
        mod: 15,
        auto: false
      });
    }
  });

  // ── 3. Эффекты броска атаки (урон / Pen / свойства / памятки в чат) ───────
  ROLL_FX_PROVIDERS.push((ctx) => {
    const { actor, weapon, isMelee, toggles = [] } = ctx || {};
    if (!actor || actor.type !== "character") return null;
    const out = [];
    const wName = String(weapon?.name || "");
    const sB = charBonus(actor, "s");
    const iB = charBonus(actor, "int");

    if (toggles.includes("mech-erad-close")) {
      out.push({ bonusDice: 2, pen: 6, label: "Искореняющий Пистолет (≤ 3 м): +2d10 Dmg, +6 Pen" });
    } else if (toggles.includes("mech-erad-mid")) {
      out.push({ bonusDice: 1, pen: 3, label: "Искореняющий Пистолет (3–7 м): +1d10 Dmg, +3 Pen" });
    }

    if (toggles.includes("mech-incendine-6")) {
      out.push({ dmg: 6, pen: 3, label: "Инцендиновый Зажигатель (0° фокус): +6 Dmg, +3 Pen (без Spray и Linger)" });
    } else if (toggles.includes("mech-incendine-4")) {
      out.push({ dmg: 4, pen: 2, label: "Инцендиновый Зажигатель (−20° Spray): +4 Dmg, +2 Pen" });
    } else if (toggles.includes("mech-incendine-2")) {
      out.push({ dmg: 2, pen: 1, label: "Инцендиновый Зажигатель (−10° Spray): +2 Dmg, +1 Pen" });
    }

    if (toggles.includes("mech-phosphor-cleanse")) {
      out.push({ label: "Фосфорный Факел (Режим очистки): Dmg 0, Spray 90°, Rng +10 м (Flame только на растения/трупы)" });
    }

    if (toggles.includes("mech-breacher-7")) {
      out.push({ pen: 35, label: "Прорыватель (макс. разгон): +35 Pen (итого 40 Pen)" });
    } else if (toggles.includes("mech-breacher-3")) {
      out.push({ pen: 15, label: "Прорыватель (серия попаданий): +15 Pen (итого 20 Pen)" });
    } else if (toggles.includes("mech-breacher-1")) {
      out.push({ pen: 5, label: "Прорыватель (повторное попадание): +5 Pen (итого 10 Pen)" });
    }

    if (isMelee && toggles.includes("mech-control-2h")) {
      out.push({ props: [{ key: "concussive", rating: 0 }], label: "Посох Контроля (2р хват): Concussive (0)" });
    }

    if (isMelee && toggles.includes("mech-adamantine-double") && sB > 0) {
      out.push({ dmg: sB, label: `Адамантиновая Рука (удвоенный S.b): +${sB} Dmg` });
    }

    if (toggles.includes("mech-magshield-charge")) {
      const b = Math.max(2, iB * 2);
      out.push({ dmg: b, label: `Маг-Инвертирующий Щит: +${b} Dmg Дуговой Пике` });
    }

    if (toggles.includes("mech-aspergillum-dmg")) {
      out.push({ dmg: 1, label: "Аспергилла Тарента: +1 Dmg хай-тек оружию, +1 Надёжность" });
    }

    // Встроенные авто-памятки уникального оружия Механикум (чтобы в чате всегда была суть)
    if (/Voltaic\s+Blaster|Вольтаик\s+Бластер/i.test(wName)) {
      out.push({ label: "Вольтаик Бластер: дуги имеют Haywire(0)+Shocking; игнор AP от Machine; Machine не автопроходят Shocking и получают 1 Непогл. E в голову за провал; биологические получают Усталость = Провалы" });
    }
    if (/Aegis\s+Anbaric|Эгида\s+Анбарик/i.test(wName)) {
      out.push({ label: "Эгида Анбарик: без урона; Haywire 1d10+5; Shocking со штрафом −40" });
    }
    if (/Neutron\s+Fusil|Нейтронн[а-яё]*\s+Фузея/i.test(wName)) {
      out.push({ label: "Нейтронная Фузея: 2d10 укрытиям на пути; при Экстр./10+ Непогл. урона пробивает насквозь (−1d10/цель); Haywire держится 2 раунда и складывается" });
    }
    if (/Cant\s+Grenade|Кант[\s–-]*Граната/i.test(wName)) {
      out.push({ label: "Кант-Граната: Blast(12) вокс / Blast(6) Ноосфера / Blast(3) авто-оглуш. сервиторов (5р), скитариям T−30, блок Техночудес кроме Аниматеургии, сброс кодов лояльности" });
    }
    if (/Arc\s+Grenade|Дуговая\s+Граната/i.test(wName)) {
      out.push({ label: "Дуговая Граната: дуги с Haywire(0), каскадный переброс с +1 к Arc; без дуги → 2 дуги Haywire(0)" });
    }
    if (/Grav[\s–-]*Wave\s+Shock\s+Grenade|Грав[\s–-]*Волновая/i.test(wName)) {
      out.push({ label: "Грав-Волновая Граната: пехота T−20 (SPD=1, без Бега); техника Operate−30+10×Разм. (SPD=2, Man=0, экипаж Concussive −1)" });
    }

    return out.length ? out : null;
  });

  // ── 4. Производные данные персонажа (Когниция, Энергия, Ловкость, Сикариец) ─
  registerDerivedActorProvider("mechanicum-arsenal", (actor, system) => {
    if (!actor || actor.type !== "character" || !system) return;
    const ms = resolveMechanicumDerivedState(actor, { qualityBoost: system.frameState?.qualityBoost || 0 });
    system.mechanicumState = ms;

    // 4a. Актуаторные Банки Боевых Лат Сикарийца (когда надета как броня): +1⚡
    if (ms.sicarianEnergyBonus > 0 && system.energy) {
      system.energy.bonusMax = (Number(system.energy.bonusMax) || 0) + ms.sicarianEnergyBonus;
      system.energy.maxTotal = Math.max(0, (Number(system.energy.max) || 0) + system.energy.bonusMax);
    }

    // 4b. Бинарная Кора: +I.b к лимиту Когниции и +½ I.b (окр.▲) к регену от 2-го мозга
    if (ms.binaryCortex && system.cognition) {
      if (ms.binaryCogMaxBonus > 0) {
        system.cognition.autoMax = (Number(system.cognition.autoMax) || 0) + ms.binaryCogMaxBonus;
        system.cognition.max = Math.max(0, system.cognition.autoMax + (Number(system.cognition.bonusMax) || 0));
      }
      if (ms.binaryCogRegenBonus > 0) {
        system.cognition.regen = (Number(system.cognition.regen) || 0) + ms.binaryCogRegenBonus;
      }
    }

    // 4c. Пластина Всплеска Императивов (активна в бою): ×2 макс. ⚙, +I.b реген (если не Poor), ×3 макс. ⚡
    if (ms.surgeWaferActive) {
      const ib = Number(system.characteristics?.int?.bonus) || 0;
      if (system.cognition) {
        system.cognition.max = Math.max(0, (Number(system.cognition.max) || 0) * 2);
        if (ms.surgeWaferQuality !== "poor") {
          system.cognition.regen = (Number(system.cognition.regen) || 0) + ib;
        }
      }
      if (system.energy) {
        system.energy.maxTotal = Math.max(0, (Number(system.energy.maxTotal) || 0) * 3);
      }
    }

    // 4d. Бионика Почтения (Good.Q+): −2 к броску Haywire по актору
    if (ms.venerationHaywireReduce > 0 && system.absorption) {
      system.absorption.haywireReduce = (Number(system.absorption.haywireReduce) || 0) + ms.venerationHaywireReduce;
    }
  });

  // ── 5. API и окно 1-клик Перепрошивки Сервиторов (58 канонических шаблонов) ─
  globalThis.Hooks?.once?.("ready", () => {
    globalThis.game = globalThis.game || {};
    game.warhammerDBC = Object.assign(game.warhammerDBC || {}, {
      effectiveMechanicumRarity,
      SERVITOR_REFLASH_CATALOG,
      computeServitorReflashPlan,
      openServitorReflash
    });
  });
}

const BASE_LABELS = {
  armed: "Вооружённый Сервитор (23 класса)",
  labor: "Трудовой Сервитор (10 классов)",
  obliviate: "Обеспамятивший (1 вариант)",
  raptor: "Сервораптор (3 варианта)",
  mastiff: "Кибер-Мастиф (7 паттернов)",
  skull: "Сервочереп (5 модификаций)",
  cherub: "Херувим (3 варианта)",
  schismatical: "Схизматикал (Супермассив)",
  redemption: "Самехский Сервитор Искупления (3 паттерна)",
  techmite: "Техмит (2 варианта)"
};

/**
 * Диалог перепрошивки / применения каноничного подкласса или паттерна к сервитору/механизму.
 */
export async function openServitorReflash(actor) {
  if (!actor) {
    ui?.notifications?.warn?.("Выберите актёра-сервитора для перепрошивки.");
    return null;
  }
  const groups = {};
  for (const v of SERVITOR_REFLASH_CATALOG) {
    if (!groups[v.base]) groups[v.base] = [];
    groups[v.base].push(v);
  }
  const optsHtml = Object.entries(groups).map(([baseKey, list]) => {
    const grpLabel = BASE_LABELS[baseKey] || baseKey;
    const inner = list.map(v => {
      const rTxt = v.raritySet != null ? `R=${v.raritySet}` : (v.rarityDelta ? `R+${v.rarityDelta}` : "R+0");
      return `<option value="${esc(v.id)}">${esc(v.name)} (${esc(rTxt)})${v.reflashable ? "" : " [не перепрошив.]"}</option>`;
    }).join("");
    return `<optgroup label="${esc(grpLabel)}">${inner}</optgroup>`;
  }).join("");

  const first = SERVITOR_REFLASH_CATALOG[0];
  const content = `<div class="wh-reflash-dlg" style="display:flex;flex-direction:column;gap:8px;padding:4px 2px">
    <p style="margin:0;font-size:12px;opacity:.85">Актёр: <b>${esc(actor.name)}</b>. Перепрошивка применяет характеристики, раны, навыки, черты и заметки выбранного канонического класса.</p>
    <label style="display:flex;flex-direction:column;gap:4px;font-size:12px">
      <span>Класс / паттерн механизма:</span>
      <select name="variantId" class="wh-reflash-sel">${optsHtml}</select>
    </label>
    <div class="wh-reflash-preview" style="font-size:12px;line-height:1.45;padding:8px;border:1px solid rgba(255,255,255,.15);border-radius:4px;background:rgba(0,0,0,.25)">${esc(first?.notes || "")}</div>
  </div>`;

  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  if (!DialogV2) return null;

  const chosen = await new Promise(resolve => {
    let settled = false;
    const done = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const dlg = new DialogV2({
      classes: ["warhammer-dbc", "wh-cog"],
      window: { title: "Перепрошивка Сервитора / Шаблон Механизма", icon: "fa-solid fa-microchip" },
      content,
      buttons: [
        {
          action: "apply",
          label: "Применить шаблон",
          icon: "fa-solid fa-check",
          default: true,
          callback: (_ev, _btn, dialog) => {
            const sel = dialog.element?.querySelector(".wh-reflash-sel");
            done(sel?.value || "");
          }
        },
        { action: "cancel", label: "Отмена", callback: () => done(null) }
      ]
    });
    dlg.addEventListener("close", () => done(null));
    dlg.addEventListener("render", () => {
      const sel = dlg.element?.querySelector(".wh-reflash-sel");
      const prev = dlg.element?.querySelector(".wh-reflash-preview");
      if (sel && prev) {
        sel.addEventListener("change", () => {
          const hit = SERVITOR_REFLASH_CATALOG.find(v => v.id === sel.value);
          prev.textContent = hit ? hit.notes : "";
        });
      }
    });
    dlg.render({ force: true });
  });

  if (!chosen) return null;
  const plan = computeServitorReflashPlan(actor, chosen);
  if (!plan.ok) {
    ui?.notifications?.error?.(plan.error);
    return null;
  }

  const actorUpdate = { ...plan.update };
  if (plan.addAp > 0) {
    const curArmor = actor.system?.armor || {};
    for (const loc of ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]) {
      actorUpdate[`system.armor.${loc}`] = (Number(curArmor[loc]) || 0) + Number(plan.addAp);
    }
  }
  if (Object.keys(actorUpdate).length) {
    await actor.update(actorUpdate);
  }

  const CHAR_ABBR_MAP = {
    ws: "ws", bs: "bs", s: "s", t: "t", a: "ag", ag: "ag",
    i: "int", int: "int", p: "per", per: "per", w: "wp", wp: "wp",
    f: "fel", fel: "fel", inf: "inf"
  };
  const parseReflashTraitData = (rawName) => {
    const tName = String(rawName || "").trim();
    const ratingM = tName.match(/\(([^)]+)\)/);
    const numM = ratingM?.[1]?.match(/[+-]?\d+/);
    const ratingVal = numM ? Number(numM[0]) : 0;
    const hasRating = numM != null;
    const effects = {};
    const unM = tName.match(/^Unnatural\s+([A-Za-z]+)\s*\(\+?(\d+)\)/i);
    if (unM) {
      const ck = CHAR_ABBR_MAP[unM[1].toLowerCase()];
      if (ck) effects.charBonuses = [{ stat: ck, value: Number(unM[2]) || 0 }];
    } else if (/^Machine\b/i.test(tName) && hasRating) {
      effects.machine = Math.max(0, ratingVal);
    } else if (/^(?:Hoverer|Flyer)\b/i.test(tName) && hasRating) {
      effects.flyer = Math.max(0, ratingVal);
    } else if (/^Natural\s+Armou?r\b/i.test(tName) && hasRating) {
      effects.armourAll = Math.max(0, ratingVal);
    } else if (/^Size\b/i.test(tName) && hasRating) {
      effects.sizeCategory = ratingVal;
    }
    return {
      name: tName,
      type: "trait",
      img: "icons/svg/item-bag.svg",
      system: {
        benefit: plan.variant.notes,
        source: plan.variant.name,
        hasRating,
        rating: hasRating ? ratingVal : 0,
        effects
      }
    };
  };

  const toCreate = [];
  const itemUpdates = [];
  if (plan.setMachine != null && Number.isFinite(Number(plan.setMachine))) {
    const mVal = Number(plan.setMachine);
    const existingMachine = actor.items.find(i => i.type === "trait" && /^(?:Machine|Машина)(?![A-Za-zА-Яа-яЁё0-9])/i.test(String(i.name || "")));
    if (existingMachine) {
      itemUpdates.push({
        _id: existingMachine.id,
        name: `Machine (${mVal})`,
        "system.hasRating": true,
        "system.rating": mVal,
        "system.effects.machine": mVal
      });
    } else {
      toCreate.push(parseReflashTraitData(`Machine (${mVal})`));
    }
  }
  for (const tName of plan.newTraits) {
    if (!actor.items.some(i => i.type === "trait" && i.name === tName)) {
      toCreate.push(parseReflashTraitData(tName));
    }
  }
  for (const talName of plan.newTalents) {
    if (!actor.items.some(i => i.type === "talent" && i.name === talName)) {
      toCreate.push({ name: talName, type: "talent", img: "icons/svg/upgrade.svg", system: { benefit: `Получено по шаблону «${plan.variant.name}».` } });
    }
  }
  for (const wSpec of (plan.newWeapons || [])) {
    const raw = String(wSpec || "").trim();
    if (!raw) continue;
    const baseName = raw.replace(/\s*\(.*\)\s*$/, "").trim() || raw;
    if (actor.items.some(i => i.type === "weapon" && (i.name === raw || i.name === baseName))) continue;
    const dmgM = raw.match(/(\d+d10(?:\s*[+-]\s*\d+)?)/i);
    const penM = raw.match(/Pen\s*(\d+)/i);
    const isMelee = !/\d+\s*м(?![А-Яа-яЁё])/i.test(raw) || /1[–-]\d+\s*м/i.test(raw);
    toCreate.push({
      name: baseName,
      type: "weapon",
      img: "icons/svg/sword.svg",
      system: {
        weaponClass: isMelee ? "melee" : "basic",
        weaponType: /Power|Силов/i.test(raw) ? "power" : (/Лаз|Las/i.test(raw) ? "laser" : (/Огнем|Зажиг|Flam/i.test(raw) ? "flame" : "exotic")),
        damage: dmgM ? dmgM[1].replace(/\s+/g, "") : "1d10",
        damageType: /\bE\b|Энерг|Лаз|Плазм|Огнем/i.test(raw) ? "energy" : (/\bR\b/i.test(raw) ? "rending" : "impact"),
        penetration: penM ? (Number(penM[1]) || 0) : 0,
        special: raw,
        equipped: true
      }
    });
  }
  if (itemUpdates.length) {
    await actor.updateEmbeddedDocuments("Item", itemUpdates);
  }
  if (toCreate.length) {
    await actor.createEmbeddedDocuments("Item", toCreate);
  }
  ui?.notifications?.info?.(`${actor.name}: применён шаблон «${plan.variant.name}» (${plan.rarityNote}).`);
  return plan;
}
