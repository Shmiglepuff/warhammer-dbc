// module/automation/rules/talents/extra-mech.mjs
// Расширенный реестр механик талантов EXTRA_TALENT_MECH (совместим со схемой TALENT_MECH).

import { isKnifeWeapon, isFistOrUnarmedWeapon } from "../../core/rules-math.mjs";

const half = (n) => Math.ceil((Number(n) || 0) / 2);
const bonus = (actor, key) => Number(actor?.system?.characteristics?.[key]?.bonus) || 0;

const isUnarmedOrKnife = (w) =>
  !w
  || isKnifeWeapon(w)
  || isFistOrUnarmedWeapon(w)
  || w?.system?.weaponType === "unarmed"
  || w?.system?.weaponClass === "unarmed";

const TWO_WEAPON_WIELDER_DEF = {
  test: [{
    char: ["ws", "bs"],
    mod: 0,
    note: "Два Оружия: открывает парную атаку двумя руками за Полное действие со штрафом −20 (снижается Ambidextrous или профильными талантами)."
  }]
};

const TWO_WEAPON_MASTER_DEF = {
  hit: [{
    mod: 20,
    when: "Мастер Двух Оружий: полностью снимает штраф −20 при бое двумя руками"
  }]
};

export const EXTRA_TALENT_MECH = {
  // ── Боевые / Рукопашные (14; Swift/Lightning Attack встроены в ядро combat.mjs) ─
  "Counter Attack": {
    hit: [{
      melee: true,
      mod: -10,
      when: "Контратака после успешного Парирования (свободная базовая рукопашная атака, WS −10, 1/Раунд)"
    }]
  },
  "Combat Master": {
    test: [{
      skill: ["parry", "dodge"],
      char: ["ws"],
      mod: 0,
      note: "Мастер Боя: враги не получают бонусов численного перевеса (2:1, 3:1) против носителя."
    }],
    hit: [{
      melee: true,
      mod: 0,
      when: "Мастер Боя: противники не получают бонуса за численный перевес"
    }]
  },
  "Assassin Strike": {
    test: [{
      skill: ["acrobatics"],
      mod: 0,
      note: "Удар Ассасина: после попадания в рукопашной — тест Acrobatics+0 для бесплатного Полудвижения."
    }],
    hit: [{
      melee: true,
      mod: 0,
      when: "Удар Ассасина: после попадания — Acrobatics+0 для бесплатного Полудвижения"
    }]
  },
  "Whirlwind of Death": {
    hit: [{
      melee: true,
      mod: 0,
      when: "Ураган Смерти: +½WS.b (окр.▲) урона Величине (Magnitude) Орды в рукопашной"
    }]
  },
  "Thunder Charge": {
    hit: [{
      melee: true,
      rof: ["charge"],
      mod: 0,
      when: "Громовой Натиск: Напролом (Overrun) наносит урон и сбивает с ног (Knockdown) при 5+ степенях провала цели"
    }]
  },
  "Furious Assault": {
    hit: [{
      melee: true,
      rof: ["allout"],
      mod: 0,
      when: "Яростный Штурм: дополнительная рукопашная атака (полудействие/Реакция) после Полной атаки"
    }]
  },
  "Takedown": {
    toggle: {
      melee: true,
      label: "Вырубание: оглушение вместо летального урона (тест T+0 или Оглушён на 1d5 р.)",
      fx: () => ({
        props: [{ key: "shocking" }],
        label: "Вырубание: несмертельный удар (T+0 или Оглушён на 1d5 р.)"
      })
    }
  },
  "Disarm": {
    test: [{
      char: ["ws"],
      skill: ["parry"],
      mod: 0,
      note: "Обезоружить: встречный тест WS, чтобы выбить оружие противника (при 3+ Успехах — перехватить)."
    }]
  },
  "Street Fighting": {
    roll: ({ actor, isMelee, weapon }) => {
      if (!isMelee || !isUnarmedOrKnife(weapon)) return null;
      const critBonus = Math.min(5, Math.max(1, half(bonus(actor, "ws"))));
      return {
        critBonus,
        label: `Уличный Боец: +${critBonus} к Криту (½WS.b, макс. 5; безоружный / нож)`
      };
    }
  },
  "Blind Fighting": {
    hit: [{
      melee: true,
      mod: 15,
      when: "Бой Вслепую: вслепую / во тьме (вдвое снижает штраф −30 → −15)"
    }]
  },
  "Devastating Assault": {
    hit: [{
      melee: true,
      rof: ["allout"],
      mod: 0,
      when: "Сокрушительный Штурм: при попадании Полной атакой — бесплатная 2-я рукопашная атака"
    }]
  },
  "Preternatural Speed": {
    hit: [{
      melee: true,
      rof: ["charge"],
      mod: 0,
      when: "Запредельная Скорость: удвоенная дистанция Натиска (Натиск ×2)"
    }]
  },
  "Frenzy": {
    test: [{
      char: ["ws", "bs", "s", "int", "wp", "fel"],
      mod: 0,
      note: "Ярость: при активном состоянии Ярости действуют +10 WS/S/W и −20 BS/I/F, иммунитет к Усталости, Оглушению, Страху и Подавлению (без Избеганий и Бегства)."
    }]
  },
  "Battle Rage": {
    test: [
      {
        skill: ["parry"],
        mod: 0,
        note: "Боевая Ярость: позволяет Парировать, находясь в Ярости (штрафы −20 I/F сохраняются)."
      },
      {
        char: ["wp"],
        mod: 0,
        note: "Боевая Ярость: позволяет перебросить проваленный тест W для выхода из Ярости."
      }
    ],
    reroll: "тест Силы Воли (W) для выхода из Ярости"
  },

  // ── Стрелковые и Мобильность (10 + 2 алиаса компендиума) ──────────────────
  "Hip Shooting": {
    hit: [{
      ranged: true,
      rof: ["single"],
      mod: 0,
      when: "Стрельба от Бедра: одиночный выстрел в рамках Полного Движения"
    }]
  },
  "Independent Targeting": {
    hit: [{
      ranged: true,
      mod: 0,
      when: "Независимое Прицеливание: стрельба из двух орудий по целям >10 м друг от друга"
    }]
  },
  "Target Selection": {
    hit: [{
      ranged: true,
      mod: 20,
      when: "Выбор Целей: стрельба в рукопашную (отменяет штраф −20, без риска попасть по союзнику)"
    }]
  },
  "Hard Target": {
    test: [{
      skill: ["dodge"],
      mod: 0,
      note: "Трудная Цель: после Натиска или Бега стрелковые атаки противников по носителю получают штраф −10 BS до начала его следующего Хода."
    }]
  },
  "Sprint": {
    test: [{
      skill: ["athletics"],
      char: ["ag"],
      mod: 0,
      note: "Спринт: Полное Движение +A.b метров или Бег ×2 (2 раунда подряд дают +1 Усталость)."
    }]
  },
  "Leap Up": {
    test: [{
      skill: ["acrobatics"],
      char: ["ag"],
      mod: 0,
      note: "Вскочить: встать из положения Лёжа за Свободное действие."
    }]
  },
  "Quick Draw": {
    test: [{
      char: ["ag"],
      mod: 0,
      note: "Быстрое Выхватывание: достать Пистолет, Основное или 1H рукопашное оружие за Свободное действие."
    }],
    hit: [{
      mod: 0,
      when: "Быстрое Выхватывание: Свободное действие достать Пистолет / Основное / 1H рукопашное"
    }]
  },
  "Rapid Reload": {
    test: [{
      char: ["ag"],
      mod: 0,
      note: "Быстрая Перезарядка: сокращает время перезарядки оружия вдвое."
    }],
    hit: [{
      ranged: true,
      mod: 0,
      when: "Быстрая Перезарядка: время перезарядки сокращено вдвое"
    }]
  },
  "Two-Weapon Wielder": TWO_WEAPON_WIELDER_DEF,
  "Two Weapon Wielder": TWO_WEAPON_WIELDER_DEF,
  "Two-Weapon Master": TWO_WEAPON_MASTER_DEF,
  "Two Weapon Master": TWO_WEAPON_MASTER_DEF,

  // ── Разум / Социальные / Лидерство / Выживание (8) ────────────────────────
  "Fearless": {
    test: [{
      char: ["wp"],
      mod: 0,
      note: "Бесстрашный: иммунитет к Страху и Подавлению (отступление требует тест W+0)."
    }]
  },
  "Jaded": {
    test: [{
      char: ["wp"],
      mod: 0,
      note: "Пресыщенный: иммунитет к мирскому Ужасу и Безумию (кроме демонов и порождений Варпа)."
    }]
  },
  "Iron Discipline": {
    test: [{
      skill: ["command"],
      mod: 0,
      note: "Железная Дисциплина: подчинённые в видимости могут перебросить проваленные тесты Морали (Страх и Подавление)."
    }],
    reroll: "проваленные тесты Страха и Подавления для подчинённых в видимости"
  },
  "Air of Authority": {
    test: [{
      skill: ["command"],
      mod: 0,
      note: "Аура Власти: Командование действует на F.b×20 целей (включая неподчинённых)."
    }]
  },
  "Inspire Wrath": {
    test: [{
      skill: ["charm"],
      mod: 0,
      note: "Вдохновить Гнев: тест Charm+0 наделяет союзников талантом Hatred (Ненависть)."
    }]
  },
  "Master Orator": {
    test: [{
      skill: ["charm", "command"],
      mod: 0,
      note: "Мастер Оратор: воздействует на толпу ×10 от обычного числа целей."
    }]
  },
  "Paranoia": {
    test: [{
      skill: ["awareness"],
      char: ["per"],
      mod: 0,
      note: "Паранойя: +2 к Инициативе и тайные проверки ГМа на обнаружение скрытых угроз."
    }]
  },
  "Step Aside": {
    test: [{
      skill: ["dodge", "parry"],
      mod: 0,
      note: "Шаг в Сторону: +1 дополнительная Реакция в Раунд на Избегание (Уклонение или Парирование)."
    }]
  },

  // ── Кастомные таланты элитного архетипа «Загонщик» (DoomBC Core · Отступники, 7) ──
  "Split-Second Relay": {
    test: [{
      char: ["ag", "per"],
      mod: 0,
      note: "Ретранслятор Рефлексов: единый бросок Инициативы Загонщика и мастифов по max(A.b, P.b) и свободное чередование Полудействий в одном Ходе."
    }]
  },
  "Vicious Tether": {
    test: [{
      char: ["s"],
      mod: 10,
      when: "рывок стального поводка (S+10 vs S цели в Захвате/Укусе мастифа, сбивает с ног и подтягивает на S.b м)"
    }]
  },
  "Acoustic Blindspot": {
    test: [{
      skill: ["stealth"],
      mod: 0,
      note: "Акустическая Тень: −30 к тестам слуха и аудио-сенсорам врагов, пока мастиф в «Машине» в 15 м; ложный вокс-сигнал (Awareness(P)−10 в 20 м)."
    }]
  },
  "Cannibalize Chassis": {
    test: [{
      skill: ["techUse"],
      mod: 0,
      note: "Потрошение Хрома: 10 мин (Tech-Use+0) → 1 трофейный узел (до 3); 1 ч (Tech-Use−10) → спинная турель (SP/Las/Stub ≤R1), модуль или электрокожух (1d5+2 E(El) Shocking, 3/бой)."
    }]
  },
  "Cortical Override": {
    toggle: {
      label: "Перегрузка Моста: Синхронный Срыв (1/бой, I.b Раундов — оба режима + +1 Реакция, затем 1d10 E в голову)",
      fx: () => ({ label: "Синхронный Срыв активен" })
    }
  },
  "Hound of the Precinct": {
    test: [{
      skill: ["techUse"],
      mod: 0,
      note: "Пёс Превосходства: 1 кибермастиф — Превосходящий Миньон (+1 бионика); перенос кортикального блока в новое шасси (1 смена, Tech-Use−20, потеря 1 Inf вместо 1d5)."
    }]
  },
  "Law of the Stray": {
    hit: [{
      mod: 10,
      auto: false,
      label: "Закон Бродячей Стаи: Цепная Травля (1 ОС/ОБ в Кольце Загона — до 2 доп. Свободных Атак +10)"
    }]
  },

  // ── Кастомный элитный архетип «Холодный Торговец» (Cold Trader · 2000 XP, ребаланс) ──
  "Gilded Underworld": {
    test: [
      {
        skill: ["commerce", "deceive", "charm"],
        mod: 10,
        when: "Салон и Подполье: аристократия, зверинцы, ямы, гедонисты, контрабандисты и ксено-дельцы (не складывается с Peer той же фракции и др. бонусами архетипа)"
      },
      {
        skill: ["commerce", "deceive", "charm", "inquiry", "scrutiny"],
        mod: 0,
        note: "Двойной Мандат (1/сцена): можно поменять характеристику теста между F и I."
      }
    ]
  },
  "Cold Trade Connoisseur": {
    test: [
      {
        skill: ["commerce", "forbiddenLore", "medicae"],
        char: ["inf"],
        mod: 10,
        when: "Клеймо Холодной Торговли: оценка, Реквизиция и Торговля экзотической фауной, бионикой, омоложением и ксенотехом (или −1 Редкости для R1–R3 при Сети ≥ 1)"
      },
      {
        skill: ["inquiry", "commonLore", "forbiddenLore"],
        mod: 10,
        when: "Запрос по Сети (Сеть ≥ 2, 1/сцена): сведения о товаре, поставщике, маршруте или персоне в системе (не складывается с др. бонусами архетипа)"
      }
    ]
  },
  "Silk & Alibi": {
    test: [{
      skill: ["commerce", "deceive"],
      mod: 0,
      note: "Безупречное Прикрытие: подставная контора удерживает Сеть ≥ 1 в порту и даёт −10/−20 к Inquiry/Logic против грузов и контактов; 1/сцена Светский Уход (Выход из Боя за Полудействие + −10 по первой атаке или выхват скрытого оружия)."
    }]
  },
  "Velvet Dagger": {
    test: [{
      skill: ["sleightOfHand"],
      mod: 20,
      when: "Бархатный Кинжал: сокрытие компактного оружия, перстней Digital, хим-инжекторов и ампул (−20 к обыску/ауспексам)"
    }],
    hit: [{
      mod: 10,
      when: "Бархатный Кинжал (1/сцена): внезапный удар скрытым оружием по цели, не ожидавшей атаки (+1 Pen или +2 Dmg по локации без брони)"
    }]
  },
  "Gilded Tongue": {
    test: [{
      skill: ["charm", "commerce"],
      mod: 10,
      when: "Позолоченный Язык: удержать от насилия/доноса или смягчить отношение с даром/пробником/Услугой (+1 Успех при успехе; не складывается с «Салоном и Подпольем»)"
    }]
  },
  "Menagerie Broker": {
    test: [
      {
        skill: ["commerce", "survival", "charm", "intimidate"],
        mod: 10,
        when: "Хозяин Закрытого Зверинца: скупка, перевозка, оценка, дрессура и усмирение экзотической фауны (не складывается с «Салоном и Подпольем»)"
      },
      {
        skill: ["dodge", "parry", "awareness", "scrutiny"],
        mod: 10,
        when: "Хозяин Закрытого Зверинца: против зверей и существ с трейтом Bestial"
      }
    ]
  },
  "Forbidden Rejuvenat": {
    test: [{
      skill: ["charm", "commerce", "deceive"],
      mod: 15,
      when: "Эликсир Сомнительной Юности: передача 1 дозы «Сыворотки Бледного Шпиля» аристократу, гедонисту или сановнику (не складывается с др. бонусами архетипа; 3+ Успеха → +1 Услуга, 1/сессия)"
    }]
  },
  "Xeno-Bionics & Contraband": {
    test: [
      {
        skill: ["medicae", "techUse"],
        mod: 10,
        when: "Запретная Бионика: установка, калибровка и маскировка ксено-имплантов и подпольной бионики"
      },
      {
        skill: ["deceive", "security"],
        mod: 15,
        when: "Двойное Дно: подделка таможенных, медицинских и ветеринарных накладных (−20 к досмотру I.b×2 ЛГ в стазис-тайниках)"
      }
    ]
  },
  "Crown of the Syndicate": {
    test: [{
      skill: ["charm", "commerce", "deceive", "inquiry", "intimidate"],
      mod: 10,
      when: "Некоронованный Брокер: усиление 1 выбранного Peer (Знать / Преступный мир) до Good Reputation (+20 суммарно; макс. Услуг +1 до 5; 1/сессия Перехват Поставщика)"
    }]
  },
  "Patron of the Spire Pits": {
    test: [{
      skill: ["commerce"],
      char: ["inf"],
      mod: 15,
      when: "Покровитель Ям и Салонов: торговый профицит +15 после успешного Закрытого Аукциона (треб. Сеть ≥ 2, −1 Канал; 1 Реквизиция/Торговля в системе, без стекинга)"
    }]
  },
  "Secret Contract": {
    test: [{
      skill: ["commerce", "inquiry"],
      char: ["inf"],
      mod: 0,
      note: "Тайный Контракт (T3): Сеть ≥ 3 открывает заказ лотов R 4 из Каталога Холодной Торговли (1/арка, −1 Канал); 1/сессия «Гарантия Канала» за 1 Услугу страхует Канал от провала на 3+ Провалах и даёт +1 Успех на сделке R 1–R 3."
    }]
  }
};
