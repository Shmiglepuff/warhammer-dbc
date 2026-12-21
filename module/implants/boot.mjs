// module/implants/boot.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Единая регистрация боевых, скилловых и псайкерских механик ВСЕХ имплантов:
//   • Все 15 Гемункульских имплантов (R4–R5)
//   • Все биоимпланты Друкхари (Обычные, Необычные, Бичеватель)
//   • Ядро: Бионика, Кибернетика, Псибернетика, Скитарии, Мехадендриты,
//     Психокостяная бионика Аэльдари и Гробничная кибернетика (Liber Noctis).
//
//  Подключается один раз на init в module/boot/init.mjs (аналогично mechanicum/boot.mjs).
// ════════════════════════════════════════════════════════════════════════════

import {
  TEST_MOD_PROVIDERS,
  ATTACK_CTX_PROVIDERS,
  ROLL_FX_PROVIDERS,
  PSY_FX_PROVIDERS
} from "../constants/talent-mechanics.mjs";
import { resolveImplantEffects } from "../constants/implant-mechanics.mjs";
import {
  collectImplantTestMods,
  installedImplants,
  effectiveImplantQ,
  hasImplantVar,
  isUnarmedWeapon,
  charBonus
} from "./test-mods.mjs";

let _registered = false;

export function registerImplantMechanics() {
  if (_registered) return;
  _registered = true;

  // ── 1. Модификаторы тестов навыков и характеристик ────────────────────────
  TEST_MOD_PROVIDERS.push(collectImplantTestMods);

  // ── 2. Окно атаки (модификаторы к попаданию и галочки броска) ─────────────
  ATTACK_CTX_PROVIDERS.push((actor, weapon, { isMelee }, res) => {
    if (!actor || actor.type !== "character") return;
    const implants = installedImplants(actor);
    if (!implants.length) return;
    const wName = String(weapon?.name || "");
    const unarmed = isMelee && isUnarmedWeapon(weapon);
    const qBoost = Number(actor.system?.frameState?.qualityBoost) || 0;

    for (const item of implants) {
      const nm = String(item.name || "");
      const cat = String(item.system?.category || "").toLowerCase();
      const q = effectiveImplantQ(item, actor);
      const isBio = cat === "bioimplant";

      if (isBio) {
        // Соматический Арсенал: +10 WS при атаке своим биооружием
        if (isMelee && /somatic arsenal|соматическ[а-яё]* арсенал/i.test(nm)
            && /соматическ[а-яё]* арсенал|somatic arsenal/i.test(wName)) {
          res.hit.push({
            key: "imp-somatic-ws",
            label: "Соматический Арсенал (естественное биооружие)",
            mod: 10,
            auto: true
          });
        }
        // Биотический Резонатор Best.Q: +1d10 к избирательным рукопашным атакам
        if (isMelee && q === "best" && /biotic resonator|биотическ[а-яё]* резонатор/i.test(nm)) {
          res.toggles.push({
            key: "imp-biotic-called",
            label: "Биотический Резонатор (Best.Q): избирательная рукопашная атака (+1d10 урона)"
          });
        }
        // Электрическая Дуга: галочка «электропроводящее оружие» для не-безоружных атак
        if (isMelee && !unarmed && /electric arc|электрическ[а-яё]* дуг/i.test(nm)) {
          res.toggles.push({
            key: "imp-earc-conductive",
            label: q === "best"
              ? "Электрическая Дуга (Best.Q): электропроводящее оружие (Arc 8/2d10, Pen 4, Shocking)"
              : "Электрическая Дуга: электропроводящее оружие (Arc 7/2d10+T.b, Shocking)"
          });
        }
        // Электрическая Железа: безоружный разряд
        if (unarmed && /electric gland|электрическ[а-яё]* желез/i.test(nm)) {
          res.toggles.push({
            key: "imp-egland-zap",
            label: q === "poor"
              ? "Электрическая Железа (Poor.Q): разряд (+1d5+4 E(El))"
              : "Электрическая Железа: разряд (+1d10+8 E(El), Pen 2, Shocking)"
          });
        }
        // Слизистая Кожа Best #1: Едкая слизь
        if (unarmed && q === "best" && /slime skin|слизист[а-яё]* кож/i.test(nm)) {
          const fx = resolveImplantEffects(item, { qualityBoost: qBoost });
          if (hasImplantVar(fx, /едкая\s+слизь/i)) {
            res.toggles.push({
              key: "imp-slime-acid",
              label: "Слизистая Кожа (Best: Едкая слизь): тип урона C, Corrosive (2)"
            });
          }
        }
        // Гидравлические Мышцы Best #1: Гидравлический удар (1/день Mighty + переброс урона)
        if (isMelee && q === "best" && /hydraulic muscles|гидравлическ[а-яё]* мышц/i.test(nm)) {
          const fx = resolveImplantEffects(item, { qualityBoost: qBoost });
          if (hasImplantVar(fx, /гидравлический\s+удар/i)) {
            res.toggles.push({
              key: "imp-hydr-strike",
              label: "Гидравлические Мышцы (Best: Гидравлический удар, 1/день): Mighty и переброс урона"
            });
          }
        }
        // Биологическая Рука Best.Q: +5 WS/BS этой рукой
        if (q === "best" && /flesh-?crafted arm|биологическ[а-яё]* рук/i.test(nm)) {
          res.hit.push({
            key: "imp-farm-best",
            label: "Биологическая Рука (Best.Q): атака этой рукой",
            mod: 5,
            auto: false
          });
        }
      } else {
        // Нейральные Когти: безоружные атаки руками получают Shocking
        if (unarmed && /neural tine|нейральн[а-яё]* когт/i.test(nm)) {
          res.toggles.push({
            key: "imp-ntines-shock",
            label: "Нейральные Когти: безоружная атака руками получает Shocking"
          });
        }
        // Бионическая Рука Best.Q: +5 WS/BS этой рукой
        if (q === "best" && /bionic arm|бионическ[а-яё]* рук/i.test(nm) && !/психокост|wraithbone/i.test(nm)) {
          res.hit.push({
            key: "imp-barm-best",
            label: "Бионическая Рука (Best.Q): атака этой рукой",
            mod: 5,
            auto: false
          });
        }
      }
    }
  });

  // ── 3. Эффекты броска атаки и урона (ROLL_FX_PROVIDERS) ──────────────────
  ROLL_FX_PROVIDERS.push((ctx) => {
    const { actor, weapon, isMelee, toggles = [] } = ctx || {};
    if (!actor || actor.type !== "character") return [];
    const implants = installedImplants(actor);
    if (!implants.length) return [];
    const tset = new Set(Array.isArray(toggles) ? toggles : []);
    const wName = String(weapon?.name || "");
    const unarmed = isMelee && isUnarmedWeapon(weapon);
    const qBoost = Number(actor.system?.frameState?.qualityBoost) || 0;
    const tb = charBonus(actor, "t");
    const out = [];

    for (const item of implants) {
      const nm = String(item.name || "");
      const cat = String(item.system?.category || "").toLowerCase();
      const q = effectiveImplantQ(item, actor);
      const isBio = cat === "bioimplant";

      if (isBio) {
        // 1. Биотический Резонатор (Гемункульский): Concussive(1) всем рукопашным (Best #1: 2), безоружным Resonant, Best called +1d10
        if (isMelee && /biotic resonator|биотическ[а-яё]* резонатор/i.test(nm)) {
          const fx = resolveImplantEffects(item, { qualityBoost: qBoost });
          const concR = (q === "best" && hasImplantVar(fx, /усиленный\s+резонанс/i)) ? 2 : 1;
          const props = [{ key: "concussive", rating: concR }];
          if (unarmed) props.push({ key: "resonant", rating: 0 });
          const called = q === "best" && tset.has("imp-biotic-called");
          out.push({
            props,
            bonusDice: called ? 1 : 0,
            label: called
              ? `Биотический Резонатор (Best.Q): Concussive (${concR}), +1d10 урона (избирательная рукопашная)`
              : `Биотический Резонатор: Concussive (${concR})${unarmed ? ", Resonant" : ""}`
          });
          continue;
        }

        // 2. Электрическая Дуга (Гемункульский): безоружным (и электропроводящему оружию) Arc + Shocking (+ Best Pen 4 / Haywire 0)
        if (isMelee && /electric arc|электрическ[а-яё]* дуг/i.test(nm)
            && (unarmed || tset.has("imp-earc-conductive"))) {
          const fx = resolveImplantEffects(item, { qualityBoost: qBoost });
          const props = [{ key: "shocking", rating: 0 }];
          if (q === "best") {
            props.push({ key: "arc", rating: 8, rating2: "2d10" });
            if (hasImplantVar(fx, /электромагнитный\s+импульс/i)) {
              props.push({ key: "haywire", rating: 0 });
            }
            out.push({
              pen: 4,
              props,
              label: "Электрическая Дуга (Best.Q): Arc (8/2d10), +4 Pen, Shocking"
            });
          } else {
            props.push({ key: "arc", rating: 7, rating2: `2d10+${tb}` });
            out.push({
              props,
              label: `Электрическая Дуга: Arc (7/2d10+${tb}), Shocking`
            });
          }
          continue;
        }

        // 3. Био-Плавильня (Гемункульский): безоружным +8 Pen, Flame, тип урона E
        if (unarmed && /bio-?smelter|био-?плавильн/i.test(nm)) {
          out.push({
            pen: 8,
            props: [{ key: "flame", rating: 0 }],
            damageType: "energy",
            label: "Био-Плавильня: безоружная атака +8 Pen, Flame, тип урона E"
          });
          continue;
        }

        // 4. Миокинетические Волокна (Гемункульский): все рукопашные Flexible + +T.b дистанция
        if (isMelee && /myokinetic fibers|миокинетическ[а-яё]* волок/i.test(nm)) {
          out.push({
            props: [{ key: "flexible", rating: 0 }],
            label: `Миокинетические Волокна: Flexible, +${tb} м к макс. досягаемости`
          });
          continue;
        }

        // 5. Соматический Арсенал (Гемункульский): Best.Q → Reinforced и Power Field
        if (isMelee && q === "best" && /somatic arsenal|соматическ[а-яё]* арсенал/i.test(nm)
            && /соматическ[а-яё]* арсенал|somatic arsenal/i.test(wName)) {
          out.push({
            props: [{ key: "reinforced", rating: 0 }, { key: "powerField", rating: 0 }],
            label: "Соматический Арсенал (Best.Q): Reinforced, Power Field"
          });
          continue;
        }

        // 6. Усиленный Скелет (Друкхари): безоружные +2 Dmg
        if (unarmed && /reinforced skeleton|усиленн[а-яё]* скелет/i.test(nm)) {
          out.push({
            dmg: 2,
            label: "Усиленный Скелет: +2 к урону безоружных атак"
          });
          continue;
        }

        // 7. Усиленные Мышцы Best #2: безоружные Mighty
        if (unarmed && q === "best" && /enhanced muscles|усиленн[а-яё]* мышц/i.test(nm)) {
          const fx = resolveImplantEffects(item, { qualityBoost: qBoost });
          if (hasImplantVar(fx, /железный\s+хват/i)) {
            out.push({
              props: [{ key: "mighty", rating: 0 }],
              label: "Усиленные Мышцы (Best: Железный хват): Mighty"
            });
          }
          continue;
        }

        // 8. Гидравлические Мышцы Best #1/#4
        if (isMelee && q === "best" && /hydraulic muscles|гидравлическ[а-яё]* мышц/i.test(nm)) {
          const fx = resolveImplantEffects(item, { qualityBoost: qBoost });
          if (tset.has("imp-hydr-strike") && hasImplantVar(fx, /гидравлический\s+удар/i)) {
            out.push({
              props: [{ key: "mighty", rating: 0 }],
              label: "Гидравлический удар (1/день): Mighty + переброс всех кубиков урона"
            });
          }
          if (unarmed && hasImplantVar(fx, /сокрушающий\s+удар/i)) {
            out.push({
              props: [{ key: "concussive", rating: 0 }],
              label: "Гидравлические Мышцы (Best: Сокрушающий удар): Concussive (0)"
            });
          }
          continue;
        }

        // 9. Слизистая Кожа Best #1 (тоггл)
        if (unarmed && tset.has("imp-slime-acid") && /slime skin|слизист[а-яё]* кож/i.test(nm)) {
          out.push({
            props: [{ key: "corrosive", rating: 2 }],
            damageType: "chemical",
            label: "Слизистая Кожа (Едкая слизь): Corrosive (2), тип C"
          });
          continue;
        }

        // 10. Электрическая Железа (тоггл)
        if (unarmed && tset.has("imp-egland-zap") && /electric gland|электрическ[а-яё]* желез/i.test(nm)) {
          if (q === "poor") {
            out.push({
              bonusFormula: "1d5+4",
              label: "Электрическая Железа (Poor.Q): +1d5+4 E(El)"
            });
          } else {
            out.push({
              bonusFormula: "1d10+8",
              pen: 2,
              props: [{ key: "shocking", rating: 0 }],
              label: "Электрическая Железа: +1d10+8 E(El), Pen 2, Shocking"
            });
          }
          continue;
        }
      } else {
        // Скелетное Укрепление (Ядро): безоружные +2 Dmg
        if (unarmed && /skeletal petrifaction|скелетн[а-яё]* укреплен/i.test(nm)) {
          out.push({
            dmg: 2,
            label: "Скелетное Укрепление: +2 к урону безоружных атак"
          });
          continue;
        }
        // Нейральные Когти (тоггл): безоружные Shocking
        if (unarmed && tset.has("imp-ntines-shock") && /neural tine|нейральн[а-яё]* когт/i.test(nm)) {
          out.push({
            props: [{ key: "shocking", rating: 0 }],
            label: "Нейральные Когти: Shocking (−10 за каждое повторное попадание)"
          });
          continue;
        }
      }
    }
    return out;
  });

  // ── 4. Псайкерские модификаторы имплантов (PSY_FX_PROVIDERS) ──────────────
  PSY_FX_PROVIDERS.push((actor, _power, fx, opts = {}) => {
    if (!actor || actor.type !== "character") return;
    const implants = installedImplants(actor);
    if (!implants.length) return;
    const isPush = opts?.mode === "push";
    const qBoost = Number(actor.system?.frameState?.qualityBoost) || 0;

    for (const item of implants) {
      const nm = String(item.name || "");
      const cat = String(item.system?.category || "").toLowerCase();
      const q = effectiveImplantQ(item, actor);

      // Эфирные Жилы: −10 к Феноменам в Усиленном режиме (Push)
      if (cat !== "bioimplant" && /aether veins|эфирн[а-яё]* жил/i.test(nm)) {
        if (isPush) {
          fx.phenMod -= 10;
          fx.notes.push("Эфирные Жилы: −10 к Феноменам в Усиленном режиме");
        }
        continue;
      }

      // Пси-Усилитель Друкхари (биоимплант): +1/+2 эPR и модификаторы Феноменов/Прорывов
      if (cat === "bioimplant" && /psi-?amplifier|пси-?усилител/i.test(nm)) {
        const impFx = resolveImplantEffects(item, { qualityBoost: qBoost });
        if (q === "poor") {
          fx.phenMod += 20;
          fx.perilsMod += 10;
          fx.notes.push("Пси-Усилитель (Poor.Q): без +эPR, +20 к Феноменам, +10 к Прорывам");
        } else if (q === "common") {
          fx.ePR += 1;
          fx.phenMod += 15;
          fx.perilsMod += 5;
          fx.notes.push("Пси-Усилитель: +1 эPR, +15 к Феноменам, +5 к Прорывам");
        } else if (q === "good") {
          fx.ePR += 1;
          fx.phenMod += 10;
          fx.notes.push("Пси-Усилитель (Good.Q): +1 эPR, +10 к Феноменам");
        } else {
          const eprAdd = hasImplantVar(impFx, /чистый\s+канал/i) ? 2 : 1;
          fx.ePR += eprAdd;
          if (hasImplantVar(impFx, /успокаивающий\s+резонанс/i)) {
            fx.phenMod -= 10;
            fx.perilsMod -= 10;
            fx.notes.push(`Пси-Усилитель (Best.Q): +${eprAdd} эPR, −10 к Феноменам/Прорывам`);
          } else {
            fx.notes.push(`Пси-Усилитель (Best.Q): +${eprAdd} эPR (без штрафа к Феноменам)`);
          }
        }
        continue;
      }

      // Примарис Цепи: памятка при не-усиленной манифестации
      if (cat !== "bioimplant" && /primaris circuits|примарис цеп/i.test(nm) && !isPush) {
        fx.notes.push("Примарис Цепи: при Феномене тест W+10 (−5 за Успех ценой 1d5+1 в W; Best.Q — Преимущество)");
        continue;
      }

      // Ментальная Цитадель / Нуль-Паразит: блокировка манифестации
      if (cat === "bioimplant" && /mental citadel|ментальн[а-яё]* цитадел|null parasite|нуль-?паразит/i.test(nm)) {
        fx.notes.push(`${nm.split("/")[0].trim()}: блокирует манифестацию психосил, пока установлен!`);
      }
    }
  });
}
