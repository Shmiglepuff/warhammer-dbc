// module/constants/talent-mech-aeldari.mjs
// Механики талантов Аэльдари, Друкхари, Арлекинов, Экзодитов, Иннари, Экзархов и элитных архетипов.
// Объединяется в TALENT_MECH в talent-mechanics.mjs (единая точка резолюции по имени/слагу).

const half = (n) => Math.ceil((Number(n) || 0) / 2);
const bonus = (a, k) => Number(a?.system?.characteristics?.[k]?.bonus) || 0;
const unnat = (a, k) => {
  const c = a?.system?.characteristics?.[k];
  if (!c) return 0;
  const base = Math.floor((Number(c.total) || 0) / 10);
  return Math.max(0, (Number(c.bonus) || 0) - base);
};
const SOCIAL = ["charm", "command", "commerce", "deceive", "inquiry", "interrogate", "intimidate", "scrutiny"];
const isSpear = (w) => /копь[ёея]|пика|глефа|spear|lance|glaive/i.test(`${w?.name || ""} ${w?.system?.special || ""}`);
const isBlade = (w) => /меч|клинок|сабля|рапира|нож|кинжал|клэйв|коса|глефа|sword|blade|knife|dagger|klaive|sabre/i.test(`${w?.name || ""} ${w?.system?.special || ""}`);
const isShurikenOrRocket = (w) => ["shuriken", "rocket", "launcher"].includes(w?.system?.weaponType || "") || /сюрикен|ракет|shuriken|rocket|reaper/i.test(w?.name || "");
const isMono = (props) => (props || []).some(p => p.key === "monofilament");
const isDrukhariWeapon = (w) => ["splinter", "darklight"].includes(w?.system?.weaponType || "")
  || /друкхари|оскол|т[ёе]мн[а-яё]*\s+копь|теплов[а-яё]*\s+копь|дезинтегратор|оссефактор|шреддер|разжижитель|бластер|splinter|darklight/i.test(`${w?.name || ""} ${w?.folder?.name || ""}`);
const isAssassinElimWpn = (w) => {
  const nm = `${w?.name || ""} ${w?.system?.special || ""}`;
  return /нож|кинжал|knife|dagger|игольч|needle/i.test(nm)
    || (w?.system?.weaponType === "splinter" && w?.system?.weaponClass === "pistol");
};
const hasQuietElimTrait = (a) => (a?.items || []).some?.(i =>
  i?.type === "trait" && /^Quiet Elimination\b/i.test(String(i.name || ""))
);
const hasSilentElimEntry = (a) => (a?.items || []).some?.(i =>
  (i?.type === "talent" || i?.type === "trait") && /^(?:Silent Elimination\b|Тихое Устранение$)/i.test(String(i.name || "").trim())
);

export const TALENT_MECH_AELDARI = {
  // ── Друкхари и Таланты Боли ────────────────────────────────────────────────
  "Cruelty": {
    toggle: {
      melee: true,
      label: "Жестокость (Cruelty): Proven (3) примитивным/безоружным/естественным по паникующей/сбитой/обездвиженной цели",
      fx: () => ({ props: [{ key: "proven", rating: 3 }], label: "Cruelty: Proven (3)" })
    }
  },
  "Siphon Pain": {
    test: [{ char: ["wp"], mod: 0, note: "Сифон Боли: в начале боя свободным действием получить до 3 непоглощ. урона → столько же Очков Боли (в броне друкхари)." }]
  },
  "A Lost Ray of Light": {
    test: [{ char: ["wp"], mod: 0, when: "встречный против нематериальной психосилы (+5 за каждое потраченное Очко Боли)" }]
  },
  "Enjoyment": {
    test: [{ char: ["t"], mod: 0, note: "Наслаждение: 1/бой при получении выбранного эффекта от врага +1 Очко Боли без траты Реакции." }]
  },
  "Share The Pain": {
    test: [{ char: ["wp"], mod: 0, note: "Разделяя Боль: передача 1 Очка Боли союзному друкхари за Реакцию обоих." }]
  },
  "That's Not All": {
    test: [{ char: ["ws"], mod: 0, note: "Ещё Не Всё: цель успешного Оглушения при сбивании с ног не может применить Вскочить (+1 ОД на подъём)." }]
  },
  "Hekatrii Technique": {
    test: [{ char: ["ws"], mod: 0, note: "Техника Гекатрии: стойка для парного оружия (−1 Реакция, без Финта, безлимитные Быстрые/Молниеносные атаки за 1 Усталость сверх 1-й)." }]
  },
  "Pain After Pain": {
    toggle: {
      label: "Боль За Болью (1/Раунд): Избирательная по цели с Отравлением/Кровотечением/Crippling/Piercing → +1 уровень (+1 Обескровливание)",
      fx: () => ({ label: "Pain After Pain: +1 уровень состояния / +1 Обескровливание" })
    }
  },
  "Disciple Of Shaimesh": {
    test: [{ skill: ["trade"], mod: 0, note: "Учение Шаимеш: ручные яды для Отравителя не требуют Избирательных попаданий и могут использоваться другими." }]
  },
  "Agony From Afar": {
    test: [{ skill: ["psyniscience"], char: ["per"], mod: 0, when: (a, t) => `дальность поглощения Боли +${bonus(a, "per") * (t?.ranks || 1)} м` }]
  },
  "Copious Slaughter": {
    test: [{ char: ["ws"], mod: 0, note: "Обильная Резня: в ближнем бою получает Боль даже с существ, защищённых от боли (Астартес, Орки, Сслиты, Скитарии)." }]
  },
  "Deep Fear": {
    test: [{ char: ["wp"], mod: 0, note: "Глубокий Страх: убийство цели в состоянии Страха/Шока/Ужаса даёт +1 доп. Очко Боли." }]
  },
  "Sadistic Pleasure": {
    test: [{ char: ["per", "wp"], mod: 0, note: "Садистическое Наслаждение: можно тратить Полудействия помимо Реакций на поглощение Боли." }]
  },
  "Skillful Torture": {
    test: [{ skill: ["interrogate"], mod: -20, when: "пытка беспомощной цели 5 мин: +2 Боли и лечение 1d5 хар-к (+1 Боли и 1d5 за каждые 3 Успеха)" }]
  },
  "Bottomless Soul": {
    test: [{ char: ["wp"], mod: 0, when: (a, t) => `максимум Очков Боли +${bonus(a, "wp") * Math.min(3, t?.ranks || 1)} (учтено автоматически)` }]
  },

  // ── Друкхари — Элиты (Ведьма, Суккуб, Ламия, Длань Архонта, Инкуб) ─────────
  "Bloodbride": {
    test: [{ char: ["ws", "wp"], mod: 0, note: "Кровавая Невеста: вход/выход из Ярости свободным действием без штрафов (кроме штрафа к BS); убийство в Ярости → +1 ОД (не для Атак)." }]
  },
  "Superagility": {
    dmgIn: { superagility: true },
    test: [{ skill: ["dodge"], char: ["ag"], mod: 0, when: (a) => `Сверхловкость (без брони/Ведьмин костюм): −${half(bonus(a, "ag"))} видимого урона (мин 1) и −${Math.ceil(bonus(a, "ag") / 3)} попад. очередей, быстрых и молниеносных атак (мин 1)` }]
  },
  "Lhamaean Kiss": {
    test: [{ skill: ["trade"], mod: 10, when: "Ламийский Поцелуй (Chymist I+10 vs T+0): 1d5 непоглощ. C(Tx)/Успех, Toxic (+1); воздушный поцелуй в T.b м (BS+30 в Голову, 1d10+I.b C(Tx), 0 Pen)" }]
  },
  "Salt On The Wound": {
    test: [{ char: ["ag"], mod: 10, when: (a) => `после непоглощ. урона достать с удобной разгрузки яд Рана/Контакт (−${bonus(a, "int") * 2} сопротивление цели)` }]
  },
  "Hands In A Poison": {
    test: [{ char: ["t"], mod: 0, note: "Руки В Яде: иммунитет к ядам R≤2 (низших рас R≤3), авто-распознавание; касание без перчаток наносит Best.Q Смертельный Яд." }]
  },
  "Cruelty of the Poison": {
    toggle: {
      label: "Жестокость Яда (цель Отравлена): Toxic +2, −20 сопротивлению яду, тест Chymist−10 → +рейтинг яда к Dmg",
      fx: (_a, ctx) => {
        const tox = (ctx?.props || []).find(p => p.key === "toxic");
        const r = Number(tox?.rating) || 2;
        return {
          dmg: r,
          props: [{ key: "toxic", rating: r + 2 }],
          label: `Cruelty of the Poison: +${r} Dmg, Toxic +2, цель −20 на сопротивление`
        };
      }
    }
  },
  "Daughter of Shaimesh": {
    test: [{ skill: ["trade"], mod: 0, note: "Дочь Шаимеш: Детокс не снимает её яд на 1–8 (1d10); за 12 Боли проваливает Toxic цели; за 10 Боли Toxic(0) аура I.b×3 м." }]
  },
  "Kabalite Gunner": {
    range: "noUnbraced",
    toggle: {
      ranged: true,
      label: "Кабалитский Стрелок (не двигался в прошл. ходу): полный BS.b вместо ½BS.b в талантах Стрелка",
      fx: (a, ctx) => {
        if (!isDrukhariWeapon(ctx?.weapon)) return { label: "Kabalite Gunner (только оружие Друкхари)" };
        const extra = Math.max(0, bonus(a, "bs") - half(bonus(a, "bs")));
        return extra > 0
          ? { dmg: extra, label: `Kabalite Gunner: полный BS.b (+${extra} Dmg сверх ½BS.b)` }
          : { label: "Kabalite Gunner: Auto-Stabilized + полный BS.b" };
      }
    }
  },
  "Cold Face": {
    test: [{ char: ["wp"], mod: 0, note: "Холодное Лицо: рейтинг Страха врагов −2 (кроме Высших Демонов), Hallucinogenic −W.b (мин −1)." }],
    reroll: "проваленный тест против Страха при наличии заказчика на поле боя"
  },
  "Let's Finish It Faster": {
    hit: [{ melee: true, mod: (a) => bonus(a, "ws") * 2, when: (a) => `отказ от Очков Боли на весь бой (+${bonus(a, "ws") * 2} WS)` }],
    toggle: {
      melee: true,
      label: "Закончим Быстрее (отказ от Боли): +WS.b к урону рукопашных атак",
      fx: (a) => ({ dmg: bonus(a, "ws"), label: `Let's Finish It Faster: +${bonus(a, "ws")} Dmg` })
    }
  },
  "Sword Duel": {
    test: [{ skill: ["parry"], char: ["ws", "ag"], mod: 0, when: (a) => `Дуэль Мечей (в рукопашной): чародейский дефлектор 1–${bonus(a, "ag") * 3}/− против стрельбы; 2+ раунд — любые приёмы с любой базой` }]
  },
  "Disciple Tormentor": {
    test: [{ char: ["ws", "inf"], mod: 0, note: "Ученик Мучителя: враги с Inf ниже в рукопашной проходят Страх (до 3 при убийстве в сочленение); бесплатный Финт в начале хода." }]
  },
  "The Teachings of Arhra": {
    test: [{ skill: ["stealth"], char: ["ws"], mod: 0, note: "Учения Архры: бонусы Пути Жалящих Скорпионов на уровне Мастер (снимает штраф Aspect: Жалящие Скорпионы)." }]
  },
  "Klaivex": {
    test: [{ skill: ["command"], char: ["ws"], mod: 0, note: "Клэйвекс: WS вместо F для командования Инкубами; Unnatural WS → +6 с Клэйвом, +8 с Полуклэйвом (автоматически)." }]
  },

  // ── Азуриане / Певцы Кости / Иннари / Видящие / Избранный Иши ──────────────
  "Dexterity Technique": {
    test: [{ skill: ["athletics", "acrobatics"], mod: 0, note: "Техника Ловкости: можно использовать Acrobatics вместо Athletics в соревновательных и длительных тестах." }]
  },
  "Nimble Blade": {
    test: [{ skill: ["acrobatics"], char: ["ws", "s"], mod: 0, note: "Ловкий Клинок: Acrobatics(A)+0 вместо WS/S в тестах Disarm и Blade Binding." }]
  },
  "Unexpected Strike": {
    toggle: {
      label: "Неожиданный Удар (цель Врасплох): +P.b к Dmg (стрельба — до короткой дистанции)",
      fx: (a) => ({ dmg: bonus(a, "per"), label: `Unexpected Strike: +${bonus(a, "per")} Dmg (P.b)` })
    }
  },
  "Dexterous Fighter": {
    test: [{ char: ["ws", "ag"], mod: 0, note: "Ловкий Боец: эльдарское оружие Bl 1+ — смена хвата и стойки между атаками (при A 55 и Bl 2 — между попаданиями)." }]
  },
  "Fast And Swift": {
    test: [{ skill: ["stealth"], adv: true, deg: (a) => half(bonus(a, "ag")), auto: true, when: "Преимущество Stealth и +½A.b СУ в соревновательных" }]
  },
  "Ultanesh Technique": {
    test: [{ skill: ["parry", "acrobatics"], mod: 0, note: "Техника Ультанеша: Acrobatics(A) вместо Parry(WS) в защите (авто-выбор лучшего в карточке Парирования)." }]
  },
  "Asuryani Speed": {
    test: [{ char: ["ag", "ws"], mod: 0, note: "Скорость Асуриан: Быстрая/Молниеносная с базой Натиск (+1 Реакция); одиночная атака в конце Бега за Реакцию." }]
  },
  "Death Dance": {
    toggle: {
      melee: true,
      label: "Смертельный Танец (1/бой после Натиска): Brutal Charge (+A.b к урону)",
      fx: (a) => ({ dmg: bonus(a, "ag"), label: `Death Dance (Brutal Charge): +${bonus(a, "ag")} Dmg` })
    }
  },
  "Secrets of the Seer": {
    test: [{ char: ["ws", "wp"], mod: 0, note: "Секреты Видящих: открывает владение оружием со свойством Witch's Edge." }]
  },
  "Understanding the Path": {
    reroll: "любой небоевой тест своего Пути (1/сцена; даже при повторном провале — успех с 1 СУ)"
  },
  "Mind of a Thousand": {
    test: [{ char: ["wp"], mod: 30, when: "в броне Экзарха против психосил разума (автоуспех Страх/Подавление/Паника; в броне Лорда-Феникса — From Beyond)" }]
  },
  "Song of the Wraith": {
    test: [{ skill: ["command", "forbiddenLore"], mod: 0, note: "Песня Призрака: Forbidden Lore (Bonesinger) вместо Command для психокостяных конструктов." }]
  },
  "Deadly Effectiveness": {
    test: [{ char: ["ws"], mod: 0, note: "Смертоносная Эффективность (1/Раунд): убийство цели в раунде Финта → +2 ОД и доп. рукопашная атака вне лимита." }]
  },
  "Conductor of Death": {
    toggle: {
      label: "Проводник Смерти (5 Мёртвого Могущества): Extreme (6/−1) и +W.b к урону",
      fx: (a, ctx) => {
        const curExt = (ctx?.props || []).find(p => p.key === "extreme");
        const nextExt = curExt ? Math.max(1, (Number(curExt.rating) || 10) - 1) : 6;
        return {
          dmg: bonus(a, "wp"),
          props: [{ key: "extreme", rating: Math.min(6, nextExt) }],
          label: `Conductor of Death: +${bonus(a, "wp")} Dmg, Extreme (${Math.min(6, nextExt)})`
        };
      }
    }
  },
  "Vulnerability": {
    test: [{ char: ["wp"], mod: 0, note: "Уязвимость (1/Раунд): вместо непоглощённого урона нанести 1d10+W.b урона в W цели." }]
  },
  "One Against A Hundred": {
    dmgIn: { oneAgainstAHundred: true },
    hit: [{ mod: 0, when: "против Орды/Низших Миньонов: Преимущество на все тесты, макс. 10 непоглощ. урона/раунд" }],
    toggle: {
      melee: true,
      label: "Один Против Сотни (против Орды): Devastating (WS.b) и Преимущество",
      fx: (a) => ({ props: [{ key: "devastating", rating: Math.max(1, bonus(a, "ws")) }], label: `One Against A Hundred: Devastating (${bonus(a, "ws")})` })
    }
  },
  "Blade of Death": {
    roll: ({ actor, isMelee, weapon }) => {
      if (!isMelee || !isBlade(weapon)) return null;
      const dm = actor?.system?.deadMight;
      const atMax = dm && Number(dm.max) > 0 && Number(dm.value) >= Number(dm.max);
      return atMax ? { props: [{ key: "warpWeapon" }], label: "Blade of Death (макс. Мёртвое Могущество): Warp Weapon" } : null;
    },
    toggle: {
      melee: true,
      label: "Клинок Смерти (макс. Мёртвое Могущество): Warp Weapon для клинкового оружия",
      fx: () => ({ props: [{ key: "warpWeapon" }], label: "Blade of Death: Warp Weapon" })
    }
  },
  "True Protection": {
    test: [{ skill: ["parry"], char: ["ws"], mod: 0, note: "Истинная Защита: можно использовать Parry(WS) для всех тестов WS (включая атакующие); 1/Раунд Финт свободным действием." }]
  },
  "Ishar": {
    test: [{ char: ["int"], mod: 0, note: "Ишар: Unnatural I → 6 и +I.b макс. Ран (учтено автоматически); непоглощ. удар отключает сверхъестественные мутации на 1 Раунд." }]
  },
  "Difference of Minds": {
    psy: { note: "Разница Умов: бонус к манифестации = разнице W (при разнице 40+ — Автоуспех с Unnatural W успехами)." }
  },
  "Lost Farseer": {
    psy: { phenMod: -10, note: "Заблудившийся Провидец: Unnatural P/W (+2), переброс неудачных психотестов; в Push только +5 к Феноменам за +1 PR вместо +15." },
    reroll: "неудачные психотесты (Заблудившийся Провидец)"
  },

  // ── Экзархи Аспектов ───────────────────────────────────────────────────────
  "Exarch of the Howling Banshees": {
    hit: [
      { melee: true, mod: 20, when: "рукопашная в сочленение при помощи прыжка (+20)" },
      { ranged: true, mod: 20, when: "стрельба из пистолетов после прыжка (+20)" }
    ]
  },
  "Exarch of the Warp Spiders": {
    roll: ({ props }) => isMono(props)
      ? { rerollDmgBest: true, label: "Экзарх Варп-Пауков: переброс урона Monofilament (выбор лучшего)" }
      : null,
    reroll: "урон всех атак со свойством Monofilament",
    combatReroll: true
  },
  "Exarch of the Striking Scorpions": {
    hit: [
      { mod: 10, when: "против цели с Parry ИЛИ Stealth ниже (складывается до +20)" },
      { mod: 20, when: "против цели с Parry И Stealth ниже" }
    ]
  },
  "Exarch of the Dire Avengers": {
    test: [{ skill: ["command"], mod: 0, note: "Экзарх Зловещих Мстителей: +1 ОД только на тесты Командования эльдарами." }]
  },
  "Exarch of the Fire Dragons": {
    dmgIn: { fireDragonAp: true },
    test: [{ char: ["int"], mod: 0, when: (a) => `броня Экзарха Огненных Драконов: +${bonus(a, "int")} AP против E (+${bonus(a, "int") * 2} AP против E(Fl))` }]
  },
  "Exarch of the Shining Spears": {
    hit: [{ mod: 10, auto: false, when: "атака Копьём (Экзарх Сияющих Копий +10)" }],
    roll: ({ weapon }) => isSpear(weapon) ? { label: "Экзарх Сияющих Копий: +10 атака Копьём, +5 Dmg за каждый Размер цели > 0" } : null,
    toggle: {
      label: "Экзарх Сияющих Копий: цель Размера 1+ (+5 Dmg за каждый Размер; базово +5)",
      fx: () => ({ dmg: 5, label: "Экзарх Сияющих Копий: +5 Dmg (Размер > 0)" })
    }
  },
  "Exarch of the Dark Reapers": {
    hit: [
      { ranged: true, rof: ["single", "semi", "wideSemi"], mod: 10, when: "без движения с прошл. раунда (сюрикен/ракетное)" },
      { ranged: true, rof: ["full", "wideFull"], mod: 30, when: "без движения с прошл. раунда (сюрикен/ракетное)" }
    ]
  },
  "Exarch of the Shadow Spectres": {
    test: [{ char: ["bs"], mod: 0, note: "Экзарх Теневых Фантомов: +1 к свойству Prisma от любого источника (учтено в расчёте Призмы)." }]
  },
  "Exarch of the Golden Raptors": {
    hit: [{ melee: true, mod: (a) => bonus(a, "ws"), when: (a) => `аура Золотого Раптора (+${bonus(a, "ws")} WS; ×3 с Force/Power/Sanctified/Tainted/Cognis)` }]
  },
  "Exarch of the Blinding Claw": {
    dmgIn: { apVsWarpWeapon: true },
    test: [{ char: ["t"], mod: 0, note: "Экзарх Ослепляющих Когтей: AP брони и щитов работают против Warp-Weapon и Техночудес; иммунитет к снижению AP (Corrosive и т.п.)." }]
  },
  "Exarch of the Slicing Orbs": {
    test: [{ char: ["bs"], mod: 0, note: "Экзарх Рассекающих Сфер: метание Дротика с Силовым Лезвием на +3 Успеха перегружает вражеский щит (неперегружаемый откл. на 1 раунд)." }]
  },

  // ── Арлекины (Шут Смерти, Теневидец, Солитер, Мимик, Мастер Труппы) ────────
  "Quick Death": {
    roll: ({ actor, isMelee, rofMode, aimed, props }) => {
      if (isMelee) return null;
      const bsb = bonus(actor, "bs");
      // Если уже есть Mighty Shot (добавляет ½BS.b на не-взрывное), добираем разницу до полного BS.b;
      // если нет Mighty Shot (или оружие взрывное) — даём полный BS.b.
      const hasMightyShot = actor?.items?.some?.(i => i.type === "talent" && /^Mighty Shot\b/i.test(String(i.name || "")));
      const isBlastOrSpray = (props || []).some(p => p.key === "blast" || p.key === "spray");
      const baseAdd = (hasMightyShot && !isBlastOrSpray) ? Math.max(0, bsb - half(bsb)) : bsb;
      const aimSingleAdd = (rofMode === "single" && aimed) ? unnat(actor, "bs") : 0;
      const total = baseAdd + aimSingleAdd;
      if (total <= 0) return null;
      return {
        dmg: total,
        label: `Быстрая Смерть: полный BS.b (+${total} Dmg${aimSingleAdd ? `, в т.ч. +${aimSingleAdd} Unn.BS` : ""})`
      };
    }
  },
  "Sweeping Storm": {
    hit: [{ ranged: true, rof: ["suppression"], mod: 20, auto: true, label: "Сметающий Шторм: Подавление BS+0 (вместо BS−20), цель −10" }]
  },
  "A Bit of a Hassle": {
    psy: { note: "Лёгкий Морок: цели под галлюцинациями получают −20 на сопротивление психосилам." }
  },
  "Conductive Hand": {
    roll: ({ isMelee }) => isMelee
      ? { props: [{ key: "hallucinogenic", rating: 2 }], label: "Проводящая Длань: Hallucinogenic (2)" }
      : null
  },
  "Skill of Killing": {
    aim: { melee: 0, noJointPenalty: true },
    roll: ({ isMelee }) => isMelee
      ? { props: [{ key: "eldarAccurate" }, { key: "eldarPrecise" }], label: "Мастерство Убийства: без штрафа в сочленения, Eldar Accurate & Eldar Precise" }
      : null
  },
  "Just the Light": {
    test: [{ skill: ["dodge"], char: ["ag"], mod: 0, when: (a) => `Лишь Свет (после хода движения): неперегружаемый чародейский дефлектор 1–${bonus(a, "ag") * 2}/−` }]
  },
  "Silent Elimination": {
    hit: [{ melee: true, mod: 20, when: "атака Врасплох со спины (Незримая, +1d10 и +1/СУ к Dmg)" }],
    roll: ({ actor, weapon, aimTarget }) => {
      if (!hasQuietElimTrait(actor)) return null;
      const aim = aimTarget?.value || "";
      if (aim !== "joint" && aim !== "eye") return null;
      return isAssassinElimWpn(weapon)
        ? { props: [{ key: "tearing" }], label: "Quiet Elimination (Шея/Глаза): Tearing" }
        : null;
    },
    toggle: {
      label: "Тихое Устранение (Врасплох): +1d10 Dmg (+1/СУ для Мимика; бесшумная гибель)",
      fx: (a, ctx) => {
        const isMime = hasSilentElimEntry(a) || !hasQuietElimTrait(a);
        const degDmg = isMime ? Math.max(0, Number(ctx?.deg) || 0) : 0;
        return {
          bonusDice: 1,
          dmg: degDmg,
          label: degDmg > 0
            ? `Silent Elimination: +1d10 Dmg (+${degDmg} за СУ)`
            : "Quiet Elimination: +1d10 Dmg (Врасплох, бесшумная гибель)"
        };
      }
    }
  },
  "To Fan The Flames": {
    hit: [
      { mod: 10, when: "Разжечь Пламя 1 пт (Избегания −30, Щит −10)" },
      { mod: 30, when: "Разжечь Пламя 3 пт (Избегания −50, Щит −30)" },
      { mod: 50, when: "Разжечь Пламя 5 пт (Избегания −70, Щит −50)" }
    ]
  },
  "Mask of Asuryan": {
    test: [{ skill: SOCIAL, adv: true, when: "Маска Азуриана активна: социальные и командные тесты с эльдар (Unn I/F +2)" }]
  },
  "Mask of Khaine": {
    hit: [
      { melee: true, mod: 0, when: "Маска Кхейна активна: Преимущество на рукопашные атаки (Unn WS/BS +4, Ярость)" },
      { ranged: true, mod: 0, when: "Маска Кхейна активна: Преимущество на стрельбу на Короткой дистанции" }
    ]
  },
  "Mask of Isha": {
    test: [{ skill: ["medicae"], mod: (a) => bonus(a, "per") * 3, when: (a) => `Маска Иши активна: лечение союзников (+${bonus(a, "per") * 3}, Unn I +2)` }]
  },
  "Mask of Vaul": {
    test: [{ char: ["wp"], mod: 20, when: "Маска Ваула активна: сопротивление психосилам/техночудесам (+1 качество снаряжения, Unn I +2)" }]
  },
  "Mask of Lileath": {
    psy: { note: "Маска Лилеат (активна): +P.b к психосилам Прорицания и +1 ход длительности." }
  },
  "Mask of Morai-Heg": {
    test: [{ char: ["int", "wp"], mod: 0, when: (a) => `Маска Морай-Хег активна (+${bonus(a, "fel")} к I и W)` }]
  },

  // ── Экзодиты (Воин Троп, Танцор Войны, Лесной Владыка, Воин Курноуса) ──────
  "Virtuoso of Weapons": {
    hit: [{ melee: true, mod: 10, when: (a, t) => `Виртуоз Оружия (${(t || a)?.spec || "выбранный вид"}): +10, Extreme(9/−1), Proven(3/+1), +1 Качество` }],
    toggle: {
      melee: true,
      label: "Виртуоз Оружия (выбранный вид): Extreme (9/−1), Proven (3/+1)",
      fx: (_a, ctx) => {
        const curExt = (ctx?.props || []).find(p => p.key === "extreme");
        const curProv = (ctx?.props || []).find(p => p.key === "proven");
        const nextExt = curExt ? Math.max(1, (Number(curExt.rating) || 10) - 1) : 9;
        const nextProv = curProv ? ((Number(curProv.rating) || 0) + 1) : 3;
        return {
          props: [{ key: "extreme", rating: nextExt }, { key: "proven", rating: nextProv }],
          label: `Virtuoso of Weapons: Extreme (${nextExt}), Proven (${nextProv})`
        };
      }
    }
  },
  "Stopping Force": {
    roll: ({ isMelee, rofMode, props }) => {
      if (!isMelee || rofMode !== "free") return null;
      const curExt = (props || []).find(p => p.key === "extreme");
      const curProv = (props || []).find(p => p.key === "proven");
      const nextExt = curExt ? Math.max(1, (Number(curExt.rating) || 10) - 1) : 7;
      const nextProv = curProv ? ((Number(curProv.rating) || 0) + 1) : 4;
      return {
        props: [{ key: "extreme", rating: nextExt }, { key: "proven", rating: nextProv }],
        label: `Останавливающая Сила (Своб. атака): Extreme (${nextExt}), Proven (${nextProv})`
      };
    }
  },
  "Determination To Fight": {
    dmgIn: { determinationToFight: true },
    test: [{
      skill: ["parry"],
      mod: (a) => ((Number(a?.system?.wounds?.value) || 0) < 0 && a?.system?.meleeStance === "defensive") ? 30 : 0,
      auto: true,
      when: "при отрицательных ранах в Защитной стойке (+30 Парир., урон −W.b и −WS.b)"
    }]
  },
  "Eternal Guardian": {
    toggle: {
      label: "Вечный Страж (против ранее побеждённой фракции): +2 Dmg/+1 Pen (+3/+2 с Hatred)",
      fx: () => ({ dmg: 2, pen: 1, label: "Eternal Guardian: +2 Dmg, +1 Pen" })
    }
  },
  "Cognition of Dance": {
    test: [{ skill: ["dodge", "parry"], mod: 5, when: "Познание Танца (+1 Реакция Уклонения; +5 за успешное Уклонение/Парирование до +30)" }]
  },
  "Incessant Dance": {
    hit: [
      { melee: true, mod: 10, when: "Непрекращающийся Танец: 1-я серия по той же цели (+10)" },
      { melee: true, mod: 20, when: "Непрекращающийся Танец: 2-я серия по той же цели (+20)" },
      { melee: true, mod: 30, when: "Непрекращающийся Танец: 3+ серии по той же цели (+30)" }
    ]
  },
  "Art of Speed": {
    toggle: {
      melee: true,
      label: "Искусство Скорости: +разница SPD к урону (введите разницу или базово +A.b)",
      fx: (a) => ({ dmg: Math.max(1, Number(a?.system?.movement?.half) || bonus(a, "ag")), label: "Art of Speed: +разница SPD к урону" })
    }
  },
  "Knightly Legacy": {
    toggle: {
      melee: true,
      label: "Рыцарское Наследие (верховой Натиск): +1d10 Dmg копьём (+1d5 иным), цель −5/СУ уклонения",
      fx: (_a, ctx) => isSpear(ctx?.weapon)
        ? { bonusDice: 1, label: "Knightly Legacy (Копьё): +1d10 Dmg (+S.b скакуна)" }
        : { bonusFormula: "1d5", label: "Knightly Legacy: +1d5 Dmg (+S.b скакуна)" }
    }
  },
  "Hero of Myths": {
    hit: [{ mod: 10, when: "Герой Мифов: +10 и +1 СУ за каждый уровень Размера цели выше вашего" }],
    toggle: {
      label: "Герой Мифов (цель крупнее): +1 Успех (+1d10 копьём за нечётный Размер цели)",
      fx: (_a, ctx) => isSpear(ctx?.weapon)
        ? { deg: 1, bonusDice: 1, label: "Hero of Myths: +1 СУ, +1d10 копьём" }
        : { deg: 1, label: "Hero of Myths: +1 СУ" }
    }
  }
};
