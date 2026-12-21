// module/implants/test-mods.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Общие хелперы и провайдер модификаторов тестов (TEST_MOD_PROVIDERS)
//  для ВСЕХ имплантов системы (Гемункульские, Друкхари, Бичеватель,
//  Liber Noctis, Аэльдари Психокость, Ядро/Механикус/Скитарии/Мехадендриты).
// ════════════════════════════════════════════════════════════════════════════

import {
  effectiveImplantQuality,
  implantMech,
  isImplantToggleActive,
  resolveImplantEffects
} from "../constants/implant-mechanics.mjs";

const SOCIAL_SKILLS = new Set(["charm", "deceive", "intimidate", "command", "commerce", "inquiry", "interrogate"]);
const LORE_SKILLS   = new Set(["scholasticLore", "forbiddenLore", "commonLore", "lore"]);
const CRAFT_SKILLS  = new Set(["techUse", "trade"]);

export function isInstalledImplant(item) {
  if (!item || (item.type !== "implant" && item.type !== "cybernetic")) return false;
  if (typeof item.getFlag === "function") return Boolean(item.getFlag("warhammer-dbc", "installed"));
  return Boolean(item.flags?.["warhammer-dbc"]?.installed);
}

export function installedImplants(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : (Array.isArray(raw.contents) ? raw.contents : [...raw]);
  return arr.filter(isInstalledImplant);
}

export function effectiveImplantQ(item, actor) {
  const boost = Number(actor?.system?.frameState?.qualityBoost) || 0;
  const q = effectiveImplantQuality(item, boost);
  return q === "artisan" ? "best" : q;
}

export function hasImplantVar(fx, re) {
  return Array.isArray(fx?.selectedVariants) && fx.selectedVariants.some(v => re.test(String(v)));
}

export function isUnarmedWeapon(weapon) {
  if (!weapon) return true;
  const nm = String(weapon.name || "");
  const wt = String(weapon.system?.weaponType || "").toLowerCase();
  return wt === "unarmed"
    || /безоруж|unarmed|кулак|пинок|удар рукой|удар ногой/i.test(nm);
}

export function charBonus(actor, k) {
  return Number(actor?.system?.characteristics?.[k]?.bonus) || 0;
}

/**
 * Собирает модификаторы тестов характеристик и навыков от всех установленных имплантов.
 */
export function collectImplantTestMods(actor, { skillKey, charKey }) {
  if (!actor || actor.type !== "character") return [];
  const implants = installedImplants(actor);
  if (!implants.length) return [];

  const out = [];
  const qBoost = Number(actor.system?.frameState?.qualityBoost) || 0;
  let mechatendrilCount = 0;

  const pushMod = (key, label, mod, auto = false, note = "") => {
    if (!mod && !note) return;
    out.push({ key, label, mod, auto, ...(note ? { note } : {}) });
  };

  for (const item of implants) {
    const nm = String(item.name || "");
    const cat = String(item.system?.category || "").toLowerCase();
    const q = effectiveImplantQ(item, actor);
    const isBio = cat === "bioimplant";
    const isNecro = cat === "necrodermal";
    const isWraith = /психокост|wraithbone/i.test(nm);
    const mech = implantMech(nm, cat);
    const toggleOn = mech?.toggle ? isImplantToggleActive(item, mech) : false;
    const fx = (isBio || q === "best") ? resolveImplantEffects(item, { qualityBoost: qBoost }) : null;

    // ════════════════════════════════════════════════════════════════════
    //  ГЕМУНКУЛЬСКИЕ ИМПЛАНТЫ (15)
    // ════════════════════════════════════════════════════════════════════
    if (isBio) {
      if (/cellular carapace|клеточн[а-яё]* брон/i.test(nm)) {
        if (skillKey === "stealth" && q === "best" && hasImplantVar(fx, /мимикрия/i)) {
          pushMod("imp-cc-mimicry", "Клеточная Броня (Best: Мимикрия)", 20, true);
        }
        continue;
      }
      if (/living blood|живая кров/i.test(nm)) {
        if (charKey === "t") {
          pushMod("imp-lb-poison", "Живая Кровь: против ядов и болезней в крови", 20, false);
        }
        continue;
      }
      if (/mental citadel|ментальн[а-яё]* цитадел/i.test(nm)) {
        if (charKey === "wp") {
          pushMod("imp-mc-psy", "Ментальная Цитадель: против психосил и варпа", 30, false);
        }
        continue;
      }
      if (/metabolic engine|метаболическ[а-яё]* двигател/i.test(nm)) {
        if (q === "best" && hasImplantVar(fx, /феромонный\s+контроль/i) && (SOCIAL_SKILLS.has(skillKey) || charKey === "fel")) {
          pushMod("imp-me-phero", "Метаболический Двигатель (Best: Феромоны): вдыхающим запах (+40 соблазнение)", 20, false);
        }
        continue;
      }
      if (/bio-?forge|био-?кузн/i.test(nm)) {
        if (skillKey === "medicae" || skillKey === "trade" || skillKey === "scholasticLore") {
          pushMod("imp-bf-lab", "Био-Кузня: Best.Q Medkit / Surgical Kit / Chemical Lab / Analyzer", 30, false);
        }
        continue;
      }

      // ── БИОИМПЛАНТЫ ДРУКХАРИ (ОБЫЧНЫЕ) ────────────────────────────────
      if (/flesh-?crafted ears|биологическ[а-яё]* слух/i.test(nm)) {
        if (skillKey === "awareness" || charKey === "per") {
          if (q === "poor") pushMod("imp-fears-p", "Биологический Слух (Poor.Q): слух", -20, false);
          else if (q === "good" || q === "best") pushMod("imp-fears-gb", "Биологический Слух (Good/Best): слух", 10, false);
        }
        if (q === "best" && hasImplantVar(fx, /паразитический\s+шепот/i)
            && ["charm", "commerce", "deceive", "intimidate"].includes(skillKey)) {
          pushMod("imp-fears-whisp", "Биологический Слух (Best: Паразитический шёпот)", 10, true);
        }
        continue;
      }
      if (/flesh-?crafted heart|биологическ[а-яё]* сердц/i.test(nm)) {
        if (charKey === "t") {
          const m = q === "poor" ? -10 : (q === "good" ? 10 : (q === "best" ? 20 : 0));
          if (m) pushMod("imp-fheart-fat", "Биологическое Сердце: против Усталости", m, false);
        }
        continue;
      }
      if (/flesh-?crafted lungs|биологическ[а-яё]* л[её]гк/i.test(nm)) {
        if (q === "poor" && skillKey === "stealth") pushMod("imp-flungs-st", "Биологические Лёгкие (Poor.Q): хрип/свист", -10, true);
        if ((q === "good" || q === "best") && charKey === "t") pushMod("imp-flungs-gas", "Биологические Лёгкие (Best.Q Респиратор): против вдыхаемых газов", 30, false);
        continue;
      }
      if (/flesh-?crafted scent|биологическ[а-яё]* нюх/i.test(nm)) {
        if ((q === "good" || q === "best") && (skillKey === "awareness" || charKey === "per")) {
          pushMod("imp-fscent-aw", "Биологический Нюх: обоняние", 10, false);
        }
        if (q === "best" && skillKey === "survival") {
          pushMod("imp-fscent-surv", "Биологический Нюх (Best.Q): выслеживание по запаху", 20, false);
        }
        if (q === "best" && hasImplantVar(fx, /эмоциональный\s+сенсор/i) && (SOCIAL_SKILLS.has(skillKey) || charKey === "fel")) {
          pushMod("imp-fscent-soc", "Биологический Нюх (Best: Эмоциональный сенсор)", 10, true);
        }
        continue;
      }
      if (/flesh-?crafted eye|биологическ[а-яё]* глаз/i.test(nm)) {
        if (skillKey === "awareness" || charKey === "per") {
          if (q === "poor") pushMod("imp-feye-p", "Биологический Глаз (Poor.Q): зрение", -10, false);
          else if (q === "best") pushMod("imp-feye-b", "Биологический Глаз (Best.Q): зрение", 10, false);
        }
        continue;
      }
      if (/flesh-?crafted cortex|биологическ[а-яё]* кортикальн/i.test(nm)) {
        if ((q === "good" || q === "best") && (skillKey === "logic" || LORE_SKILLS.has(skillKey))) {
          pushMod("imp-fcort-lore", "Биологический Кортикальный (Good/Best): Logic / вспоминание Знаний", 20, false);
        }
        if (q === "best" && hasImplantVar(fx, /доп\.\s*глаза/i) && (skillKey === "awareness" || charKey === "per")) {
          pushMod("imp-fcort-eyes", "Биологический Кортикальный (Best: Доп. глаза)", 10, true);
        }
        continue;
      }

      // ── БИОИМПЛАНТЫ ДРУКХАРИ (НЕОБЫЧНЫЕ) ──────────────────────────────
      if (/reinforced skeleton|усиленн[а-яё]* скелет/i.test(nm)) {
        if (skillKey === "acrobatics") {
          const pen = q === "poor" ? -20 : (q === "common" ? -10 : (q === "good" ? -5 : 0));
          if (pen) pushMod("imp-rskel-acr", "Усиленный Скелет: тяжесть костей", pen, true);
        }
        continue;
      }
      if (/spined skeleton|шипаст[а-яё]* скелет/i.test(nm)) {
        if ((SOCIAL_SKILLS.has(skillKey) && skillKey !== "intimidate") || charKey === "fel") {
          const pen = q === "poor" ? -20 : (q === "best" ? 0 : -10);
          if (pen) pushMod("imp-sskel-soc", "Шипастый Скелет: пугающий вид (кроме Запугивания)", pen, true);
        }
        if (q === "best" && hasImplantVar(fx, /усиленный\s+захват/i) && skillKey === "athletics") {
          pushMod("imp-sskel-climb", "Шипастый Скелет (Best: Усиленный захват): Карабканье", 40, false);
        }
        continue;
      }
      if (/flexible skeleton|гибк[а-яё]* скелет/i.test(nm)) {
        if (skillKey === "acrobatics" && q !== "poor") {
          const bon = (q === "best" && hasImplantVar(fx, /акробатический\s+гений/i)) ? 30 : 15;
          pushMod("imp-fskel-acr", "Гибкий Скелет", bon, true);
        }
        if (skillKey === "dodge" && q === "best" && hasImplantVar(fx, /кнут-?позвоночник/i)) {
          pushMod("imp-fskel-dodge", "Гибкий Скелет (Best: Кнут-позвоночник)", 30, true);
        }
        if (q !== "poor" && (skillKey === "acrobatics" || skillKey === "athletics" || charKey === "ag")) {
          pushMod("imp-fskel-grap", "Гибкий Скелет: выход из Захвата/Борьбы", 20, false);
        }
        continue;
      }
      if (/shock-?absorbing muscles|мышц[а-яё]*-?амортизатор/i.test(nm)) {
        if (charKey === "t") {
          const bon = q === "poor" ? 5 : (q === "common" ? 10 : 20);
          pushMod("imp-sam-t", "Мышцы-Амортизаторы: против Борьбы/сдвига/перегруппировки", bon, false);
        }
        continue;
      }
      if (/speeding muscles|скоростн[а-яё]* мышц/i.test(nm)) {
        if (charKey === "t" && q !== "best") {
          const pen = q === "poor" ? -40 : (q === "good" ? -10 : -20);
          pushMod("imp-spm-fat", "Скоростные Мышцы: против получения Усталости", pen, false);
        }
        continue;
      }
      if (/chameleon hide|шкур[а-яё]*-?хамелеон/i.test(nm)) {
        if (skillKey === "stealth") {
          const base = q === "poor" ? 10 : 20;
          const extra = (q === "best" && hasImplantVar(fx, /тактильная\s+адаптация/i)) ? 10 : 0;
          pushMod("imp-cham-st", "Шкура-Хамелеон", base + extra, true);
        }
        if (skillKey === "athletics" && q === "best" && hasImplantVar(fx, /тактильная\s+адаптация/i)) {
          pushMod("imp-cham-climb", "Шкура-Хамелеон (Best: Тактильная адаптация): Карабканье", 20, false);
        }
        continue;
      }
      if (/chitinous skin|хитинов[а-яё]* кож/i.test(nm)) {
        if (skillKey === "acrobatics" && q !== "best") {
          const pen = q === "poor" ? -30 : (q === "good" ? -10 : -20);
          pushMod("imp-chit-acr", "Хитиновая Кожа: скованность пластин", pen, true);
        }
        if (skillKey === "stealth" && q === "best" && hasImplantVar(fx, /камуфляжные\s+пластины/i)) {
          pushMod("imp-chit-camo", "Хитиновая Кожа (Best: Камуфляжные пластины, неподвижно)", 20, false);
        }
        continue;
      }
      if (/sandhide|песчан[а-яё]* шкур/i.test(nm)) {
        if (charKey === "t") {
          const bon = q === "poor" ? 5 : (q === "common" ? 10 : 20);
          pushMod("imp-sand-heat", "Песчаная Шкура: против жары", bon, false);
        }
        if (skillKey === "stealth" && q === "best" && hasImplantVar(fx, /тепловой\s+камуфляж/i)) {
          pushMod("imp-sand-ir", "Песчаная Шкура (Best: Тепловой камуфляж): против ИК", 30, false);
        }
        continue;
      }
      if (/slime skin|слизист[а-яё]* кож/i.test(nm)) {
        if (skillKey === "acrobatics" || skillKey === "athletics" || charKey === "ag") {
          const bon = (q === "best" && hasImplantVar(fx, /слизь-?смазка/i)) ? 40 : (q === "poor" ? 30 : 20);
          pushMod("imp-slime-grap", "Слизистая Кожа: выход из Захвата/Борьбы", bon, false);
        }
        if ((SOCIAL_SKILLS.has(skillKey) || charKey === "fel") && q !== "best") {
          const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
          pushMod("imp-slime-soc", "Слизистая Кожа: внешний вид", pen, true);
        }
        continue;
      }
      if (/toxic skin|ядовит[а-яё]* кож/i.test(nm)) {
        if (q !== "best") {
          const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
          if (charKey === "t") pushMod("imp-tox-t", "Ядовитая Кожа: против ядов и болезней", pen, false);
          if ((SOCIAL_SKILLS.has(skillKey) && skillKey !== "intimidate") || charKey === "fel") {
            pushMod("imp-tox-soc", "Ядовитая Кожа: запах и оттенок", pen, true);
          }
        }
        continue;
      }
      if (/voidskin|пустотн[а-яё]* кож/i.test(nm)) {
        if (q !== "best" && (skillKey === "stealth" || SOCIAL_SKILLS.has(skillKey))) {
          const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
          pushMod("imp-bvoid-pen", "Пустотная Кожа (био): открытый покров", pen, false);
        }
        if (q === "best" && hasImplantVar(fx, /усиленная\s+герметизация/i) && charKey === "t") {
          pushMod("imp-bvoid-gas", "Пустотная Кожа (Best): против газов/контактных токсинов", 10, false);
        }
        continue;
      }
      if (/emotion controller|контроллер эмоц/i.test(nm)) {
        if (charKey === "wp") {
          pushMod("imp-ec-wp", "Контроллер Эмоций: против страха/шока/подавления/контроля разума", q === "poor" ? 30 : 20, false);
          if (q === "best" && hasImplantVar(fx, /пси-?фильтр/i)) {
            pushMod("imp-ec-psy", "Контроллер Эмоций (Best: Пси-фильтр): против пси на разум", 30, false);
          }
        }
        if (q === "poor" && (SOCIAL_SKILLS.has(skillKey) || charKey === "fel")) {
          pushMod("imp-ec-psoc", "Контроллер Эмоций (Poor.Q): все социальные", -20, true);
        } else if (skillKey === "charm" || skillKey === "deceive") {
          if (q === "best" && hasImplantVar(fx, /эмоциональная\s+мимикрия/i)) {
            pushMod("imp-ec-mim", "Контроллер Эмоций (Best: Эмоциональная мимикрия)", 20, true);
          } else if (q === "common" || q === "good") {
            pushMod("imp-ec-soc", "Контроллер Эмоций: бесстрастность", q === "good" ? -5 : -10, true);
          }
        }
        continue;
      }
      if (/enhanced reflexes|ускоренн[а-яё]* рефлекс/i.test(nm)) {
        if (q !== "poor" && (skillKey === "dodge" || skillKey === "parry")) {
          const bon = (q === "best" && hasImplantVar(fx, /рефлекторное\s+уклонение/i)) ? 20 : 10;
          pushMod("imp-eref-ev", "Ускоренные Рефлексы: Физическое Избегание", bon, true);
        }
        continue;
      }
      if (/pain conduction network|болепроводящ[а-яё]* сет/i.test(nm)) {
        if (charKey === "t" && q !== "best") {
          const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
          pushMod("imp-pcn-t", "Болепроводящая Сеть: против ядов и болезней", pen, false);
        }
        continue;
      }
      if (/agony pump|насос[а-яё]* страдан/i.test(nm)) {
        if ((SOCIAL_SKILLS.has(skillKey) || charKey === "fel") && q !== "best") {
          const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
          pushMod("imp-agony-soc", "Насос Страданий: фоновый шум боли", pen, true);
        }
        continue;
      }
      if (/pheromone gland|феромонн[а-яё]* желез/i.test(nm)) {
        const bon = q === "poor" ? 10 : 20;
        const isScare = hasImplantVar(fx, /устрашающ/i);
        const isCalm  = hasImplantVar(fx, /успокаивающ/i);
        if ((isScare || (!isScare && !isCalm)) && skillKey === "intimidate") {
          pushMod("imp-phero-int", "Феромонная Железа (устрашающая, 20 м)", bon, false);
        }
        if ((isCalm || (!isScare && !isCalm)) && (skillKey === "charm" || skillKey === "commerce")) {
          pushMod("imp-phero-ch", "Феромонная Железа (успокаивающая, 20 м)", bon, false);
        }
        continue;
      }
      if (/poison glands|ядовит[а-яё]* желез/i.test(nm)) {
        if (charKey === "t" && q !== "best") {
          const pen = q === "poor" ? -30 : (q === "good" ? -5 : -20);
          pushMod("imp-pg-t", "Ядовитые Железы: против ядов и болезней", pen, false);
        }
        continue;
      }
      if (/spore gland|споров[а-яё]* желез/i.test(nm)) {
        if (charKey === "t" && q !== "best") {
          const pen = q === "poor" ? -30 : (q === "good" ? -5 : -20);
          pushMod("imp-spg-t", "Споровая Железа: против респираторных болезней", pen, false);
        }
        continue;
      }
      if (/terror gland|желез[а-яё]* страх/i.test(nm)) {
        if (charKey === "wp" && q !== "best") {
          const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
          pushMod("imp-tg-wp", "Железа Страха: против страха/запугивания", pen, false);
        }
        if (skillKey === "intimidate" && q === "best" && hasImplantVar(fx, /аура\s+страха/i)) {
          pushMod("imp-tg-int", "Железа Страха (Best: Аура страха)", 10, true);
        }
        continue;
      }
      if (/voice resonator|резонатор голос/i.test(nm)) {
        if (q === "best" && hasImplantVar(fx, /гипнотический\s+голос/i)
            && ["charm", "intimidate", "interrogate"].includes(skillKey)) {
          pushMod("imp-vr-hyp", "Резонатор Голоса (Best: Гипнотический голос)", 20, true);
        }
        continue;
      }
      if (/living bioreactor|живой биореактор/i.test(nm)) {
        if (charKey === "t") {
          pushMod("imp-lbr-hung", "Живой Биореактор: против голода", q === "poor" ? 20 : 30, false);
          if (q === "best" && hasImplantVar(fx, /очистка\s+крови/i)) {
            pushMod("imp-lbr-blood", "Живой Биореактор (Best: Очистка крови): против ядов/болезней в крови", 30, false);
          }
        }
        if (q !== "best" && (skillKey === "stealth" || (SOCIAL_SKILLS.has(skillKey) && skillKey !== "intimidate"))) {
          const pen = q === "poor" ? -30 : (q === "good" ? -10 : -20);
          pushMod("imp-lbr-ind", "Живой Биореактор: запах и жар в помещениях", pen, false);
        }
        continue;
      }
      if (/heart echo|эхолот сердц/i.test(nm)) {
        if (q === "best" && hasImplantVar(fx, /допросист/i) && ["deceive", "interrogate", "intimidate"].includes(skillKey)) {
          pushMod("imp-he-int", "Эхолот Сердца (Best: Допросист, по 1 цели)", 20, false);
        }
        if (q === "best" && hasImplantVar(fx, /диагност/i) && skillKey === "medicae") {
          pushMod("imp-he-med", "Эхолот Сердца (Best: Диагност)", 10, false);
        }
        continue;
      }
      if (/mind shield|ментальн[а-яё]* щит/i.test(nm)) {
        if (charKey === "wp") {
          const bon = (q === "best" && hasImplantVar(fx, /усиленная\s+изоляция/i)) ? 30 : (q === "poor" ? 10 : 20);
          pushMod("imp-msh-wp", "Ментальный Щит: против пси-атак и контроля разума", bon, false);
        }
        if (q !== "best") {
          if (skillKey === "charm") {
            pushMod("imp-msh-ch", "Ментальный Щит: эмоциональная закрытость", -30, true);
          } else if (SOCIAL_SKILLS.has(skillKey) || charKey === "fel") {
            const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
            pushMod("imp-msh-soc", "Ментальный Щит: закрытость", pen, true);
          }
        }
        continue;
      }
      if (/pain sensor|сенсор бол/i.test(nm)) {
        if (skillKey === "awareness" || charKey === "per") {
          pushMod("imp-psens-aw", "Сенсор Боли: обнаружение раненых/пытаемых", q === "poor" ? 10 : 20, false);
        }
        continue;
      }
      if (/oculus symbiote|глаз-?шпион/i.test(nm)) {
        if (q !== "best" && (skillKey === "awareness" || charKey === "per")) {
          const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
          pushMod("imp-ocul-vis", "Глаз-Шпион: затуманивание собственного зрения", pen, false);
        }
        continue;
      }
      if (/emotion feeder|эмоциональн[а-яё]* паразит/i.test(nm)) {
        if (skillKey === "deceive" || skillKey === "intimidate") {
          pushMod("imp-efeed-soc", "Эмоциональный Паразит", q === "poor" ? 5 : 10, true);
        }
        continue;
      }
      if (/mind companion|ментальн[а-яё]* спутник/i.test(nm)) {
        if (skillKey === "logic") {
          pushMod("imp-mcomp-log", "Ментальный Спутник", q === "poor" ? 5 : 10, true);
        } else if (LORE_SKILLS.has(skillKey)) {
          const bon = (q === "best" && hasImplantVar(fx, /база\s+данных/i)) ? 20 : (q === "poor" ? 5 : 10);
          pushMod("imp-mcomp-lore", "Ментальный Спутник", bon, true);
        }
        continue;
      }
      if (/para-?lungs|пара-?л[её]гк/i.test(nm)) {
        if (charKey === "t") {
          pushMod("imp-plungs-gas", "Пара-Лёгкие: против удушья и вдыхаемых газов", q === "poor" ? 5 : 20, false);
        }
        if (q !== "best" && (skillKey === "dodge" || skillKey === "acrobatics")) {
          const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
          pushMod("imp-plungs-ag", "Пара-Лёгкие: скованность торса", pen, false);
        }
        continue;
      }
      if (/sanguine mantle|кровососущ[а-яё]* плащ/i.test(nm)) {
        if (skillKey === "stealth") {
          if (q === "best" && hasImplantVar(fx, /ночной\s+покров/i)) {
            pushMod("imp-smant-st", "Кровососущий Плащ (Best: Ночной покров)", 20, true);
          } else if (q !== "best") {
            const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
            pushMod("imp-smant-pen", "Кровососущий Плащ: багровый блеск", pen, true);
          }
        }
        continue;
      }
      if (/swarm colony|роев[а-яё]* колони/i.test(nm)) {
        if (skillKey === "stealth" && q !== "best") {
          const pen = q === "poor" ? -30 : (q === "good" ? -5 : -20);
          pushMod("imp-swarm-st", "Роевая Колония: жужжание", pen, true);
        }
        continue;
      }
      if (/living armor|живой доспех/i.test(nm)) {
        if (q !== "best") {
          if (skillKey === "stealth") {
            const pen = q === "poor" ? -25 : (q === "good" ? -5 : -15);
            pushMod("imp-larm-st", "Живой Доспех: чавканье", pen, true);
          } else if ((SOCIAL_SKILLS.has(skillKey) && skillKey !== "intimidate") || charKey === "fel") {
            const pen = q === "poor" ? -20 : (q === "good" ? -5 : -10);
            pushMod("imp-larm-soc", "Живой Доспех: внешний вид", pen, true);
          }
        }
        continue;
      }
      if (/shadow shroud|покров теней/i.test(nm)) {
        if (skillKey === "stealth") {
          const bon = (q === "best" && hasImplantVar(fx, /полная\s+невидимость/i)) ? 40 : (q === "poor" ? 20 : 30);
          pushMod("imp-sshr-st", "Покров Теней (тусклый свет / тьма)", bon, toggleOn);
        }
        if (skillKey === "dodge" && q === "best" && hasImplantVar(fx, /теневое\s+преломление/i)) {
          pushMod("imp-sshr-dg", "Покров Теней (Best: Теневое преломление, +30 в тьме)", 20, toggleOn);
        }
        continue;
      }
      if (/shadow symbiote|тенев[а-яё]* симбиот/i.test(nm)) {
        if (skillKey === "stealth") {
          pushMod("imp-ssym-st", "Теневой Симбиот (тусклый свет / тьма)", q === "poor" ? 10 : 20, toggleOn);
        }
        continue;
      }
      if (/chrono worm|хроно-?паразит/i.test(nm)) {
        if (skillKey === "logic") {
          pushMod("imp-cworm-log", "Хроно-Паразит", q === "poor" ? 10 : 20, true);
        }
        continue;
      }
      if (/heartworm|сердечн[а-яё]* паразит/i.test(nm)) {
        if (charKey === "t") {
          pushMod("imp-hworm-fat", "Сердечный Паразит: против Усталости", 10, false);
        }
        continue;
      }
      if (/ink parasite|живая татуировк/i.test(nm)) {
        if (skillKey === "stealth" && hasImplantVar(fx, /маскирующая/i)) {
          pushMod("imp-ink-st", "Живая Татуировка (Маскирующая)", 10, true);
        }
        if (skillKey === "stealth" && hasImplantVar(fx, /акустическая/i)) {
          pushMod("imp-ink-ac", "Живая Татуировка (Акустическая): против акустических сенсоров", 20, false);
        }
        if ((skillKey === "awareness" || charKey === "per") && hasImplantVar(fx, /сенсорная/i)) {
          pushMod("imp-ink-per", "Живая Татуировка (Сенсорная)", 10, true);
        }
        if (charKey === "wp" && hasImplantVar(fx, /волевая/i)) {
          pushMod("imp-ink-wp", "Живая Татуировка (Волевая): против Страха и Подавления", 10, false);
        }
        if (charKey === "t" && hasImplantVar(fx, /терморегулирующая/i)) {
          pushMod("imp-ink-th", "Живая Татуировка (Терморегулирующая): против экстрем. температур", 20, false);
        }
        continue;
      }

      // ── БИЧЕВАТЕЛЬ (SCOURGE) ───────────────────────────────────────────
      if (/modified muscles|модифицированн[а-яё]* мышц/i.test(nm)) {
        if (skillKey === "operate") {
          const ab = charBonus(actor, "ag");
          if (ab > 0) pushMod("imp-modm-fly", "Модифицированные Мышцы (в полёте, A.b×5)", ab * 5, false);
        }
        continue;
      }
      if (/bat wings|крылья летучей мыш|monoclaws|монокогт/i.test(nm)) {
        if (skillKey === "athletics") {
          pushMod(`imp-climb-${item.id || nm}`, `${nm.split("/")[0].trim()}: Карабканье`, 20, false);
        }
        continue;
      }
      if (/wings of a hawk|крылья ястреб|feathers of a hawk|перья ястреб/i.test(nm)) {
        if (skillKey === "operate") {
          pushMod(`imp-hawk-${item.id || nm}`, `${nm.split("/")[0].trim()}: Operate (Aeronautica)`, 20, false);
        }
        continue;
      }
      if (/shadow wings|теневые крыль/i.test(nm)) {
        if (skillKey === "stealth") {
          pushMod("imp-shw-st", "Теневые Крылья: в тусклом свете или тьме", 20, false);
        }
        continue;
      }
      if (/folding respirator mask|складн[а-яё]* маск[а-яё]*-?респиратор/i.test(nm)) {
        if (charKey === "t") {
          pushMod("imp-fresp-gas", "Складная Маска-Респиратор (Best.Q): против вдыхаемых газов", 30, false);
        }
        continue;
      }
      if (/multivoice|мультиголос/i.test(nm)) {
        if (skillKey === "deceive") {
          pushMod("imp-mvoice-dec", "Мультиголос (Mimic): имитация голосов/звуков", 20, false);
        }
        continue;
      }
      continue;
    }

    // ════════════════════════════════════════════════════════════════════
    //  ГРОБНИЧНАЯ КИБЕРНЕТИКА (LIBER NOCTIS, 16)
    // ════════════════════════════════════════════════════════════════════
    if (isNecro) {
      if (/thermal signature regulator|регулятор тепловой сигнатур/i.test(nm)) {
        if (skillKey === "stealth") {
          const bon = q === "poor" ? 10 : (q === "best" ? 30 : 20);
          pushMod("imp-necro-th", "Регулятор Тепловой Сигнатуры: против тепловых сенсоров", bon, false);
        }
        continue;
      }
      if (/optical refraction veil|оптическая рефракционная завес/i.test(nm)) {
        if (skillKey === "stealth" && q !== "poor") {
          const bon = q === "best" ? 20 : 10;
          pushMod("imp-necro-opt", "Оптическая Рефракционная Завеса: против взгляда (≤½ SPD)", bon, toggleOn);
        }
        continue;
      }
      if (/noospheric resonator|резонатор ноосфер/i.test(nm)) {
        if (q === "best" && skillKey === "forbiddenLore") {
          pushMod("imp-necro-res", "Резонатор Ноосферы (Best.Q): анализ ноосферного сигнала", 10, false);
        }
        continue;
      }
      if (/dynastic cipher matrix|матрица династического шифр/i.test(nm)) {
        if ((q === "good" || q === "best") && skillKey === "forbiddenLore") {
          pushMod("imp-necro-ciph", "Матрица Династического Шифра: анализ династических протоколов", q === "best" ? 20 : 10, false);
        }
        continue;
      }
      if (/noospheric firewall|ноосферный файрвол/i.test(nm)) {
        if (q !== "poor" && (skillKey === "techUse" || charKey === "wp" || charKey === "int")) {
          pushMod("imp-necro-fw", "Ноосферный Файрвол: против взлома кибернетики/Ноосферы", q === "best" ? 20 : 10, false);
        }
        continue;
      }
      if (/inertial balance matrix|матрица инерционного равновес/i.test(nm)) {
        if (q !== "poor" && (skillKey === "acrobatics" || skillKey === "athletics" || charKey === "ag" || charKey === "s")) {
          pushMod("imp-necro-ib", "Матрица Инерционного Равновесия: против Сбивания/Сдвига", q === "best" ? 20 : 10, false);
        }
        continue;
      }
      continue;
    }

    // ════════════════════════════════════════════════════════════════════
    //  ПСИХОКОСТЯНАЯ БИОНИКА АЭЛЬДАРИ
    // ════════════════════════════════════════════════════════════════════
    if (isWraith) {
      if (/eyes|глаз/i.test(nm) && (skillKey === "awareness" || charKey === "per")) {
        pushMod("imp-wb-eyes", "Психокостяные Бионические Глаза: зрение", 10, false);
      }
      continue;
    }

    // ════════════════════════════════════════════════════════════════════
    //  ЯДРО: МЕХАНИКУС / БИОНИКА / КИБЕРНЕТИКА / СКИТАРИИ / МЕХАДЕНДРИТЫ
    // ════════════════════════════════════════════════════════════════════
    if (/mechatendril|мехатендрил/i.test(nm)) {
      mechatendrilCount++;
      continue;
    }
    if (/respirator unit|респиратор/i.test(nm) && charKey === "t") {
      pushMod("imp-resp-gas", "Респиратор: против вдыхаемых газов", 30, false);
    } else if (/electro-?graft|электро-?имплант|электро-?графт/i.test(nm) && (skillKey === "operate" || skillKey === "techUse")) {
      pushMod("imp-eg-mach", "Электро-Имплантат: управление машинами через порт", q === "best" ? 10 : 5, false);
    } else if (/bionic hearing|бионическ[а-яё]* слух/i.test(nm) && q === "poor" && (skillKey === "awareness" || charKey === "per")) {
      pushMod("imp-bh-p", "Бионический Слух (Poor.Q): слух", -20, false);
    } else if (/bionic heart|бионическ[а-яё]* сердц/i.test(nm) && charKey === "t") {
      const m = q === "poor" ? -10 : ((q === "good" || q === "best") ? 10 : 0);
      if (m) pushMod("imp-bheart-fat", "Бионическое Сердце: против Усталости", m, false);
    } else if (/bionic lungs|бионическ[а-яё]* л[её]гк/i.test(nm)) {
      if (q === "poor" && skillKey === "stealth") pushMod("imp-blungs-st", "Бионические Лёгкие (Poor.Q): шумное дыхание", -10, true);
      if ((q === "good" || q === "best") && charKey === "t") pushMod("imp-blungs-gas", "Бионические Лёгкие (Респиратор): против вдыхаемых газов", 30, false);
    } else if (/bionic scent|бионическ[а-яё]* нюх/i.test(nm)) {
      if ((q === "good" || q === "best") && (skillKey === "awareness" || charKey === "per")) pushMod("imp-bscent-aw", "Бионический Нюх: обоняние", 10, false);
      if (q === "best" && skillKey === "survival") pushMod("imp-bscent-surv", "Бионический Нюх (Best.Q): выслеживание по запаху", 20, false);
    } else if (/bionic eye|бионическ[а-яё]* глаз/i.test(nm) && q === "best" && (skillKey === "awareness" || charKey === "per")) {
      pushMod("imp-beye-vis", "Бионический Глаз (Best.Q): зрение", 10, false);
    } else if (/cortical implant|кортикальн[а-яё]* имплант/i.test(nm) && (q === "good" || q === "best") && (skillKey === "logic" || LORE_SKILLS.has(skillKey))) {
      pushMod("imp-cort-lore", "Кортикальный Имплант (Good/Best): Logic / Знания (вспоминание)", 20, false);
    } else if (/scribe-?tine|писарск[а-яё]* когот/i.test(nm) && (LORE_SKILLS.has(skillKey) || skillKey === "linguistics" || skillKey === "trade")) {
      pushMod("imp-scribe-rw", "Писарский Коготь: чтение и написание текстов", 10, false);
    } else if (/blade tine|когт.?-?лезв/i.test(nm) && (skillKey === "medicae" || skillKey === "interrogate")) {
      pushMod("imp-blade-med", "Когти-Лезвия: хирургия, Первая Помощь и пытки", 5, false);
    } else if (/neural tine|нейральн[а-яё]* когт/i.test(nm) && (SOCIAL_SKILLS.has(skillKey) || charKey === "fel")) {
      const bon = q === "best" ? 30 : (q === "good" ? 25 : 20);
      pushMod("imp-ntine-soc", "Нейральные Когти: при физическом контакте", bon, false);
    } else if (/interface port|интерфейсн[а-яё]* порт/i.test(nm) && (skillKey === "techUse" || skillKey === "operate" || skillKey === "security")) {
      pushMod("imp-iport-tech", "Интерфейсный Порт: тесты с подключённой техникой", 20, false);
    } else if (/\bmiu\b|мысле-импульс|миу/i.test(nm) && (skillKey === "operate" || skillKey === "techUse")) {
      pushMod("imp-miu-op", "МИУ: работа с подключённой машиной", q === "best" ? 20 : 10, false);
    } else if (/ranger visor|визор[а-яё]* рейнджер/i.test(nm) && (skillKey === "awareness" || charKey === "per")) {
      pushMod("imp-rvis-vis", "Визоры Рейнджера: зрение", (q === "good" || q === "best") ? 20 : 10, false);
    } else if (/target focus module|модул[а-яё]* прицельн[а-яё]* фокус/i.test(nm) && skillKey === "awareness") {
      pushMod("imp-tfm-aw", "Модуль Прицельного Фокуса: пассивная Внимательность", -30, false);
    } else if (/scapuli superior|скапули супериор/i.test(nm)) {
      if (skillKey === "operate") pushMod("imp-scap-fly", "Скапули Супериор: Operate (Aeronautica)", 20, false);
      else if (SOCIAL_SKILLS.has(skillKey) || charKey === "fel") {
        pushMod("imp-scap-soc", "Скапули Супериор: отчуждённое восприятие", (q === "good" || q === "best") ? -15 : -30, true);
      } else if (skillKey === "scrutiny" && (q === "good" || q === "best")) {
        pushMod("imp-scap-scr", "Скапули Супериор (Good/Best): Проницательность", -30, true);
      }
    } else if (/prehensile dataspike|цепк[а-яё]* даташип/i.test(nm) && skillKey === "acrobatics") {
      pushMod("imp-dspike-acr", "Цепкий Даташип (балансир)", 10, true);
    } else if (/crux mechanicus|крукс механикус/i.test(nm) && (SOCIAL_SKILLS.has(skillKey) || charKey === "fel")) {
      pushMod("imp-crux-cmd", "Крукс Механикус: соц. тесты и Командование Скитариями", 10, false);
    } else if (/all-?seeing eye|всевидящее око/i.test(nm) && (q === "good" || q === "best") && (skillKey === "awareness" || charKey === "per")) {
      pushMod("imp-ase-vis", "Всевидящее Око: зрение", q === "best" ? 20 : 10, false);
    } else if (/noise reductor|шумов[а-яё]* редуктор/i.test(nm) && (q === "good" || q === "best") && (skillKey === "awareness" || charKey === "per")) {
      pushMod("imp-nred-hear", "Шумовой Редуктор: слух", q === "best" ? 20 : 10, false);
    } else if (/fabrication module|модуль фабрикаци/i.test(nm) && (q === "good" || q === "best") && CRAFT_SKILLS.has(skillKey)) {
      pushMod("imp-fab-cr", "Модуль Фабрикации: тесты с использованием материалов", q === "best" ? 10 : 5, false);
    } else if (/medicae mechadendrite|медицинск[а-яё]* мехадендрит/i.test(nm) && (skillKey === "medicae" || skillKey === "interrogate")) {
      pushMod("imp-mmech-med", "Медицинский Мехадендрит: практические Medicae / пытки", 10, false);
    } else if (/optical mechadendrite|оптическ[а-яё]* мехадендрит/i.test(nm)) {
      if (skillKey === "awareness" || charKey === "per") pushMod("imp-omech-vis", "Оптический Мехадендрит: зрение (+20 при осмотре)", 10, false);
      if (CRAFT_SKILLS.has(skillKey)) pushMod("imp-omech-cr", "Оптический Мехадендрит: тонкий Крафт", 10, false);
    } else if (/technical mechadendrite|техническ[а-яё]* мехадендрит/i.test(nm) && skillKey === "techUse") {
      pushMod("imp-tmech-rep", "Технический Мехадендрит: ремонт/запуск (не Крафт)", 10, false);
    } else if (/manipulator mechadendrite|манипулятор мехадендрит|servo-?arm|серво-?рук/i.test(nm) && skillKey === "athletics") {
      pushMod(`imp-marm-cl-${item.id || nm}`, `${nm.split("/")[0].trim()}: впиться в опору (Карабканье)`, 20, false);
    } else if (/fyceline torch|фуцелинов[а-яё]* факел/i.test(nm) && CRAFT_SKILLS.has(skillKey)) {
      pushMod("imp-fyc-rep", "Фуцелиновый Факел: ремонт (+30 перекраска/косметика)", 10, false);
    } else if (/plasma cutter|плазменн[а-яё]* резак/i.test(nm) && CRAFT_SKILLS.has(skillKey)) {
      pushMod("imp-pcut-weld", "Плазменный Резак: резка/сварка", 20, false);
    }
  }

  if (mechatendrilCount > 0 && CRAFT_SKILLS.has(skillKey)) {
    pushMod("imp-mechatendril-cr", `Мехатендрил ×${mechatendrilCount}: тесты Крафта`, mechatendrilCount * 5, false);
  }

  return out;
}
