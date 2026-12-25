// Книга Пустоты, 22.12.2026, с. 155–158.
// Все 25 Сил Навигатора с полными структурированными метаданными встречных тестов (`opposed`)
// и 3-ступенчатых эффектов по градациям мастерства (Новичок / Адепт / Мастер).

export const NAVIGATOR_POWER_GRADES = Object.freeze({
  novice: Object.freeze({ key: "novice", rank: 1, label: "Новичок", en: "Novice" }),
  adept:  Object.freeze({ key: "adept",  rank: 2, label: "Адепт",   en: "Adept" }),
  master: Object.freeze({ key: "master", rank: 3, label: "Мастер",  en: "Master" })
});

const EMPTY_EFFECTS = Object.freeze({
  targetScope: "self",
  duration: "instant",
  testMods: [],
  charValueBonuses: [],
  charBonuses: [],
  armourAll: 0,
  initMod: 0,
  speedMod: 0,
  extraReactions: 0,
  conditions: [],
  damage: "",
  damageType: "",
  penetration: 0,
  weaponProps: [],
  fearRating: 0,
  warpShock: null,
  fatigueSelf: 0,
  clearFatigue: 0,
  phenomenaMod: 0,
  specialTags: []
});

function buildEffects(base, grades) {
  const novice = { ...EMPTY_EFFECTS, ...base, ...(grades?.novice || {}) };
  const adept  = { ...novice, ...(grades?.adept || {}) };
  const master = { ...adept,  ...(grades?.master || {}) };
  return {
    ...novice,
    grades: { novice, adept, master }
  };
}

function normalizeOpposed(opposed) {
  if (!opposed || opposed === false) return false;
  if (typeof opposed === "object") {
    return {
      char: String(opposed.char || "wp"),
      skill: String(opposed.skill || ""),
      mod: Number(opposed.mod) || 0,
      label: String(opposed.label || "W+0"),
      safe: Boolean(opposed.safe)
    };
  }
  return { char: "wp", skill: "", mod: 0, label: "W+0", safe: false };
}

const power = (name, xpCost, requirement, action, sustainable, testChar, testMod, opposed, range, powerKind, effect, extra = {}) => {
  const opp = normalizeOpposed(opposed);
  const effects = extra.effects || buildEffects({}, {});
  return {
    name,
    type: "navigatorPower",
    system: {
      description: "",
      notes: `Книга Пустоты, стр. ${extra.page || "155–158"}`,
      xpCost,
      requirement,
      action,
      sustainable,
      freeSustain: sustainable,
      isSustained: false,
      testChar,
      testMod,
      opposed: opp,
      opposedSpec: opp || null,
      range,
      powerKind,
      damage: extra.damage || "",
      damageType: extra.damageType || "energy",
      penetration: Number(extra.penetration) || 0,
      effect,
      effects
    }
  };
};

export const NAVIGATOR_POWER_LIBRARY = [
  // 1. Held in my Gaze / Замри пред моим взором
  power(
    "Held in my Gaze / Замри пред моим взором", 100, "Psyniscience +10", "half", true, "wp", 0,
    { char: "wp", skill: "", mod: 0, label: "W+0", safe: false },
    "5×P.b. метров", "Концентрация, Ментальное",
    "Немигающий глаз навигатора останавливается на существе и пронзает взором плоть и кости, дабы увидеть его нематериальную сущность. Эту силу обычно применяют против псайкеров — она может лишить их сил и не позволить использовать свой дар. Кроме того, она неизменно действенна против существ, имеющих прочную связь с варпом — например, демонов, на которых может оказать очень красочное и опустошительное воздействие. Навигатор выбирает цель, обладающую чертами Daemonic или Psyker, находящуюся в поле своего зрения и не дальше, чем в 5×P.b. метров, и предпринимает с ней встречный тест W. В случае Успеха жертва замирает на месте и остаётся замершей, пока навигатор поддерживает силу. Обездвиженная цель должна побеждать навигатора во встречном тесте W всякий раз, когда она хочет применить психосилу или какие-либо связанные с варпом черты. Если цель оказывается вне дальности действия силы или пропадает из поля зрения навигатора, сила прекращает действовать. Демоны, ставшие жертвами этой силы, получают +W.b. урона от черты Warp Weapon.",
    {
      page: 155,
      effects: buildEffects(
        {
          targetScope: "enemies",
          duration: "sustain",
          damageType: "energy",
          weaponProps: ["warpWeapon"],
          specialTags: ["antiDaemon", "antiPsyker", "immobilize", "warpWeaponBonusWb"]
        },
        {
          novice: {
            damage: "+W.b",
            speedMod: -4,
            testMods: [{ scope: "wp", mod: -10, label: "Замри пред моим взором (встречный W на психосилы)" }],
            conditions: [{ key: "pinned", note: "Обездвижен взором Навигатора; встречный W для психосил/варп-черт" }]
          },
          adept: {
            damage: "+W.b+2",
            speedMod: -6,
            testMods: [{ scope: "wp", mod: -20, label: "Замри пред моим взором (Адепт)" }],
            conditions: [{ key: "pinned", note: "Обездвижен взором Навигатора (−20 W на психосилы)" }]
          },
          master: {
            damage: "+2*W.b",
            speedMod: -8,
            testMods: [{ scope: "wp", mod: -30, dis: true, label: "Замри пред моим взором (Мастер)" }],
            conditions: [
              { key: "pinned", note: "Обездвижен взором Навигатора (Помеха на психосилы)" },
              { key: "stunned", rounds: "1", resistChar: "wp", resistMod: -10, note: "Ошеломление от сокрушающего взора" }
            ]
          }
        }
      )
    }
  ),

  // 2. Tracks in the Stars / Следы среди звёзд
  power(
    "Tracks in the Stars / Следы среди звёзд", 250, "Psyniscience +10", "half", true, "per", 0,
    false,
    "2×P.b. ПЕ", "Концентрация, Ментальное",
    "Когда корабль движется, и в обычном космосе, и в варпе, он оставляет среди звёзд слабый след — медленно гаснущую тень варп-двигателя. Полагаясь на третий глаз, навигатор может видеть этот след и идти по нему. Используя тест P +0, навигатор может взять варп-след корабля в обычном космосе так же, как если бы он использовал навык Survival. Навигатор способен взять след, оставленный количество недель (+0), месяцев (−10) или лет (−30) назад, не превышающее его P.b., хотя размеры и мощность корабля могут изменить это ограничение. Этот след должен проходить в 2×P.b. пустотных единиц от корабля навигатора.",
    {
      page: 156,
      effects: buildEffects(
        { targetScope: "self", duration: "sustain", specialTags: ["warpTracking", "voidNavigation"] },
        {
          novice: {
            testMods: [
              { scope: "survival", mod: 10, label: "Следы среди звёзд (выслеживание в космосе)" },
              { scope: "navigation", mod: 10, label: "Следы среди звёзд" }
            ]
          },
          adept: {
            charValueBonuses: [{ stat: "per", value: 5 }],
            testMods: [
              { scope: "survival", mod: 20, label: "Следы среди звёзд (Адепт)" },
              { scope: "navigation", mod: 20, label: "Следы среди звёзд (Адепт)" }
            ]
          },
          master: {
            charValueBonuses: [{ stat: "per", value: 10 }],
            testMods: [
              { scope: "survival", mod: 30, adv: true, label: "Следы среди звёзд (Мастер)" },
              { scope: "navigation", mod: 30, adv: true, label: "Следы среди звёзд (Мастер)" }
            ]
          }
        }
      )
    }
  ),

  // 3. Foreshadowing / Прозрение
  power(
    "Foreshadowing / Прозрение", 100, "P 35", "half", false, "per", 0,
    false,
    "Сам", "Концентрация, Ментальное",
    "Благодаря третьему глазу навигатор может видеть ближайшее будущее и, опираясь на это знание, действовать по-другому, чтобы избежать вреда и направить ход событий себе на благо. Увы, копнув слишком глубоко, навигатор может и не справиться с полученной силой и пасть жертвой лжи варпа. Успешно пройдя тест P +0, навигатор узнаёт три секрета ближайшего будущего. Он может «потратить» секрет в свой следующий ход, чтобы получить бонус +10 к любому тесту. Использование одного секрета не опасно. Однако навигатор может использовать два или даже все три секрета, чтобы получить к одному тесту бонус +20 или даже +30. За каждый использованный секрет после первого навигатор должен бросить 1d10. Если выпадет 9 или 10, вместо бонуса он получает штраф −10. Секреты нельзя отложить «на потом» — они потеряются после следующего раунда. Применять эту силу больше чем раз в час опасно, так как никто не должен слишком много знать о собственном будущем. За каждое применение этой силы сверх первого в течение часа навигатор получает 1d5 Порчи.",
    {
      page: 156,
      effects: buildEffects(
        {
          targetScope: "self",
          duration: "1",
          warpShock: { corruptionFormula: "1d5", trigger: "Повторное применение в течение часа; 9–10 на d10 при трате 2–3 секретов → −10" },
          specialTags: ["precognition", "futureSecrets"]
        },
        {
          novice: {
            testMods: [{ scope: "all", mod: 10, label: "Прозрение (1 секрет будущего)" }]
          },
          adept: {
            testMods: [{ scope: "all", mod: 20, label: "Прозрение (2 секрета; риск 9–10 на d10)" }]
          },
          master: {
            testMods: [{ scope: "all", mod: 30, adv: true, label: "Прозрение (3 секрета будущего)" }]
          }
        }
      )
    }
  ),

  // 4. The Course Untravelled / Нехоженые пути
  power(
    "The Course Untravelled / Нехоженые пути", 150, "W 35, P 35", "half", false, "wp", -10,
    false,
    "2×P.b. м", "Движение, Ментальное",
    "Время подобно не стреле, что летит точно в цель, но сложной паутине из мгновений и вероятностей. Эта способность позволяет навигатору говорить с этой паутиной, перешагивать из одного мига в другой, меняя своё положение в материальном мире. Применение этой силы очень опасно, ведь навигатор при этом не двигается по-настоящему, а скорее перемещается в желаемое для него иное будущее. Такие игры с течением времени могут привести к увечьям и безумию. Если навигатор успешно пройдёт тест W −10, он сможет переместиться в любую точку, отстоящую от него не далее, чем на количество метров, равное 2×P.b., если при этом он мог бы перейти в эту точку нормальным способом — пройти, пролезть, проплыть. Если навигатор проваливает тест, он получает Оглушение на один раунд и никуда не перемещается. Если навигатор получает в тесте 4+ Провала, он получает Оглушение на 1d10 раундов и одно очко Порчи. В любом случае (даже если тест удался) навигатор получает один уровень Усталости в конце раунда, ибо перемещение истощает его тело.",
    {
      page: 156,
      effects: buildEffects(
        {
          targetScope: "self",
          duration: "1",
          fatigueSelf: 1,
          warpShock: { failStunRounds: "1", critFail4DoFStun: "1d10", critFail4DoFCorruption: 1 },
          specialTags: ["temporalStep", "teleport"]
        },
        {
          novice: {
            speedMod: 2,
            testMods: [{ scope: "evade", mod: 10, label: "Нехоженые пути (временной сдвиг 2×P.b. м)" }]
          },
          adept: {
            speedMod: 4,
            testMods: [{ scope: "evade", mod: 20, label: "Нехоженые пути (Адепт · 3×P.b. м)" }]
          },
          master: {
            speedMod: 6,
            initMod: 2,
            testMods: [{ scope: "evade", mod: 30, adv: true, label: "Нехоженые пути (Мастер · 4×P.b. м)" }]
          }
        }
      )
    }
  ),

  // 5. The Lidless Stare / Немигающий взор
  power(
    "The Lidless Stare / Немигающий взор", 50, "W 20", "full", false, "wp", 0,
    { char: "wp", skill: "", mod: 0, label: "W+0 (+30 отвернувшись)", safe: false },
    "15 м", "Концентрация, Атака",
    "Стоит навигатору полностью открыть варп-глаз, и любой, кто посмотрит в него, узрит могущественную нереальность имматериума, коей не может вынести ничей разум. В одно мгновение жертвам этого взора является хаос, что кипит под оболочкой реальности — для многих это становится последним, что они видели в жизни. В качестве Полного Действия навигатор предпринимает встречный тест W с любым, кто смотрит в его варп-глаз. Сам навигатор предпринимает тест один раз и сравнивает его с результатами всех жертв. Если навигатор набрал больше Успехов, его противник получает 1d10 +W.b. E урона со свойствами Warp Weapon, Tainted, Concussive (1). Однако сам навигатор получает 1 уровень Усталости за каждое применение, а если тест W даст 2+ Провала, то получает 2 уровня Усталости. Немигающий взор действует на всех — друзей и врагов — смотревших в глаз навигатора, когда тот применил эту силу. Дальность воздействия взора — 15 метров (туман или дымка понижают её до пяти метров). Взор никак не действует на неприкасаемых, неживых, демонов и иных созданий варпа. Если враг знает, что навигатор сейчас применит эту силу, он может отвернуться, но опасно даже просто оставаться в поле зрения навигатора. Глаз сам притягивает к себе чужие взоры — потому попытка отвернуться не спасает полностью, а лишь предоставляет бонус +30 к встречному тесту. Противники, что не знают о присутствии навигатора, также получают этот бонус.",
    {
      page: 156,
      damage: "1d10+W.b",
      damageType: "energy",
      penetration: 0,
      effects: buildEffects(
        {
          targetScope: "enemies",
          duration: "instant",
          damageType: "energy",
          penetration: 0,
          weaponProps: ["warpWeapon", "tainted", "concussive"],
          fatigueSelf: 1,
          warpShock: { fatigueOn2DoF: 2, avertedBonus: 30, immuneTypes: ["untouchable", "daemon", "unliving"] },
          specialTags: ["gazeAttack", "aoeCone15m", "warpWeapon"]
        },
        {
          novice: {
            damage: "1d10+W.b",
            fearRating: 0,
            conditions: [{ key: "stunned", rounds: "1", resistChar: "t", resistMod: 0, note: "Concussive (1) от Немигающего взора" }]
          },
          adept: {
            damage: "1d10+W.b+DoS",
            fearRating: 1,
            conditions: [{ key: "stunned", rounds: "1", resistChar: "t", resistMod: -10, note: "Concussive (2) от Немигающего взора (Адепт)" }]
          },
          master: {
            damage: "2d10+W.b",
            fearRating: 2,
            conditions: [{ key: "stunned", rounds: "1d5", resistChar: "t", resistMod: -20, note: "Concussive (3) от Немигающего взора (Мастер)" }]
          }
        }
      )
    }
  ),

  // 6. A Cloud in the Warp / Мгла в Варпе
  power(
    "A Cloud in the Warp / Мгла в Варпе", 150, "W 30", "half", true, "wp", 0,
    { char: "per", skill: "psyniscience", mod: -10, label: "Psyniscience (P) −10", safe: true },
    "Сам или радиус W.b. метров", "Ментальное, Концентрация",
    "Навигатор может видеть и понимать течения варпа, а потому способен скрывать своё присутствие от всех, кто может заметить его через имматериум. Это не делает навигатора невидимым в обычном мире, но способно укрыть от псайкеров и сбить с толку существ, что накрепко связаны с Эмпиреями — например, демонов и других сущностей варпа. Пройдя тест W, навигатор окутывается незримым покровом, что вынуждает всех, пользующихся пси-зрением, способностью обнаруживать скрытое или прорицаниями, предпринимать тест P −10, чтобы заметить навигатора. Также это работает на демонов и сущности варпа. Также навигатор может спрятать всех, находящихся от него в радиусе W.b. метров, но покров слабеет: тест P тех, кто пытается их заметить, получает +10 вместо −10.",
    {
      page: 156,
      effects: buildEffects(
        { targetScope: "self", duration: "sustain", specialTags: ["warpShroud", "antiDetection"] },
        {
          novice: {
            phenomenaMod: 0,
            testMods: [{ scope: "stealth", mod: 10, label: "Мгла в Варпе (скрыт от псайкеров и демонов)" }]
          },
          adept: {
            targetScope: "allies",
            phenomenaMod: -5,
            testMods: [{ scope: "stealth", mod: 20, label: "Мгла в Варпе (Адепт · покров союзников)" }]
          },
          master: {
            targetScope: "allies",
            phenomenaMod: -10,
            testMods: [{ scope: "stealth", mod: 30, adv: true, label: "Мгла в Варпе (Мастер · непроницаемая мгла)" }]
          }
        }
      )
    }
  ),

  // 7. Tides of Time and Space / Волны времени и пространства
  power(
    "Tides of Time and Space / Волны времени и пространства", 300, "Psyniscience +10", "free", false, "per", -10,
    false,
    "Сам", "Ментальное, Концентрация",
    "Изучая потоки варпа вокруг, навигатор может предугадать будущие события и выбиться из обычного хода вещей, выбрав нужное течение и следуя ему. Это очень полезная, но также очень опасная способность — стоит навигатору потерять власть над происходящим, как кошмарные последствия не заставят себя ждать. Каждый раунд, когда навигатор хочет использовать эту силу, он может предпринять тест P, чтобы прочесть линии времени. В случае Успеха он удваивает A.b. при расчёте инициативы и получает дополнительное Полудействие и Реакцию. При 4+ Провалах навигатор выпадает из реальности и появляется на том же месте спустя 1d5 раундов. Если на этом месте теперь что-то или кто-то находится, навигатор появляется в точке, наиболее близкой к тому месту, из которого он пропал (направление «сдвига» выбирает игрок). Независимо от того, была сила успешно применена или нет, навигатор получает один уровень Усталости в конце раунда, всякий раз, когда он её применяет.",
    {
      page: 156,
      effects: buildEffects(
        {
          targetScope: "self",
          duration: "1",
          fatigueSelf: 1,
          warpShock: { vanishedRoundsOn4DoF: "1d5" },
          specialTags: ["extraHalfAction", "doubleAgInit", "temporalHaste"]
        },
        {
          novice: {
            initMod: "A.b",
            extraReactions: 1,
            speedMod: 0
          },
          adept: {
            initMod: "A.b+2",
            extraReactions: 1,
            speedMod: 1,
            testMods: [{ scope: "evade", mod: 10, label: "Волны времени и пространства (Адепт)" }]
          },
          master: {
            initMod: "2*A.b",
            extraReactions: 2,
            speedMod: 2,
            testMods: [{ scope: "evade", mod: 20, label: "Волны времени и пространства (Мастер)" }]
          }
        }
      )
    }
  ),

  // 8. Gaze into the Abyss / Взгляд в бездну
  power(
    "Gaze into the Abyss / Взгляд в бездну", 150, "Psyniscience +10", "half", true, "per", 0,
    { char: "wp", skill: "", mod: 0, label: "W+0 (скрыть печать Варпа)", safe: true },
    "10×P.b. метров", "Ментальное, Концентрация",
    "Эта сила позволяет навигатору видеть отражение существа или предмета в варпе и зреть то, чего не увидишь, оставаясь в реальном мире. Эта сила особенно полезна для выявления псайкеров и демонов, но также с её помощью можно обнаруживать остаточную психическую скверну или выслеживать могущественных психических сущностей. Успешно пройдя тест P, навигатор может определить, несёт ли предмет или существо печать варпа. Также он может узнать, наделён ли исследуемый объект пси-рейтингом и не запятнан ли он скверной (под «запятнанным скверной» понимается тот, кто обладает 20+ очками Порчи, варп-мутациями, одержим демонами и т. д.). Впрочем, псайкеры, заключившие сделку с демонами, отчасти защищены от этой способности. Они могут предпринять встречный тест W vs P навигатора — Успех в этом тесте скроет их истинную природу. Также при помощи этой силы можно выслеживать могущественных психических созданий или исчадий варпа.",
    {
      page: 156,
      effects: buildEffects(
        { targetScope: "self", duration: "sustain", specialTags: ["warpSight", "detectTaint", "detectPsyker"] },
        {
          novice: {
            testMods: [
              { scope: "psyniscience", mod: 10, label: "Взгляд в бездну (выявление варпа/скверны)" },
              { scope: "awareness", mod: 10, label: "Взгляд в бездну" }
            ]
          },
          adept: {
            charValueBonuses: [{ stat: "per", value: 5 }],
            testMods: [
              { scope: "psyniscience", mod: 20, label: "Взгляд в бездну (Адепт)" },
              { scope: "awareness", mod: 20, label: "Взгляд в бездну (Адепт)" }
            ]
          },
          master: {
            charValueBonuses: [{ stat: "per", value: 10 }],
            testMods: [
              { scope: "psyniscience", mod: 30, adv: true, label: "Взгляд в бездну (Мастер)" },
              { scope: "awareness", mod: 30, adv: true, label: "Взгляд в бездну (Мастер)" }
            ]
          }
        }
      )
    }
  ),

  // 9. Vigil in the Void / Бдение в Пустоте
  power(
    "Vigil in the Void / Бдение в Пустоте", 200, "P 40", "full", true, "per", 0,
    false,
    "100×P.b. км или P.b. ПЕ в космосе", "Ментальное, Концентрация",
    "Навигатор может чувствовать сильные возмущения в варпе — открытые порталы, входящие и выходящие из него корабли, варп-разломы, потоки варпа в штормах и пр. масштабные варп-феномены. Успех: пока навигатор поддерживает силу, он видит угрозы варпа в пределах Дальности и получает +10 к тестам Navigation (Warp).",
    {
      page: 157,
      effects: buildEffects(
        { targetScope: "self", duration: "sustain", specialTags: ["warpDisturbanceSense", "voidNavigation"] },
        {
          novice: {
            testMods: [{ scope: "navigation", mod: 10, label: "Бдение в Пустоте (Navigation Warp)" }]
          },
          adept: {
            testMods: [
              { scope: "navigation", mod: 20, label: "Бдение в Пустоте (Адепт)" },
              { scope: "psyniscience", mod: 10, label: "Бдение в Пустоте (Адепт)" }
            ]
          },
          master: {
            testMods: [
              { scope: "navigation", mod: 30, adv: true, label: "Бдение в Пустоте (Мастер)" },
              { scope: "psyniscience", mod: 20, label: "Бдение в Пустоте (Мастер)" }
            ]
          }
        }
      )
    }
  ),

  // 10. Void Watcher / Зрящий в пустоту
  power(
    "Void Watcher / Зрящий в пустоту", 100, "P 35", "half", true, "per", 0,
    false,
    "2×P.b. ПЕ", "Ментальное, Концентрация",
    "Используя эту силу, навигатор вглядывается в пустоту вокруг корабля и изучает её. Так он может заметить, как врагов — пустотных существ, поджидающие в засаде корабли или мины — так и более привычные опасности, вроде астероидов и космического мусора. Взгляд умелого и опытного навигатора может пронзать миллионы километров космоса и видеть всё в мельчайших деталях. Навигатор предпринимает тест P, чтобы увидеть объекты на расстоянии 2×P.b. ПЕ. Модификаторы за расстояние и возможные находки остаются на усмотрение МИ. Об «увиденных» посредством этой силы находках навигатор узнаёт лишь то, что можно узнать при обычном осмотре.",
    {
      page: 157,
      effects: buildEffects(
        { targetScope: "self", duration: "sustain", specialTags: ["voidSight", "spaceSurvey"] },
        {
          novice: {
            testMods: [{ scope: "awareness", mod: 10, label: "Зрящий в пустоту (обзор 2×P.b. ПЕ)" }]
          },
          adept: {
            charValueBonuses: [{ stat: "per", value: 5 }],
            testMods: [{ scope: "awareness", mod: 20, label: "Зрящий в пустоту (Адепт)" }]
          },
          master: {
            charValueBonuses: [{ stat: "per", value: 10 }],
            testMods: [{ scope: "awareness", mod: 30, adv: true, label: "Зрящий в пустоту (Мастер)" }]
          }
        }
      )
    }
  ),

  // 11. Analyze Reflections / Анализировать отражения
  power(
    "Analyze Reflections / Анализировать отражения", 150, "Void Watcher", "free", true, "per", -10,
    false,
    "2×P.b. ПЕ", "Ментальное",
    "Эта сила позволяет как часть применения силы Зрящий в пустоту проанализировать варп-отражения замеченных объектов. Пройдя тест P −10, навигатор может узнать о наблюдаемом объекте какие-либо подробности (например, какие ископаемые содержит астероид или какой на обнаруженном корабле экипаж).",
    {
      page: 157,
      effects: buildEffects(
        { targetScope: "self", duration: "sustain", specialTags: ["voidAnalysis", "requiresVoidWatcher"] },
        {
          novice: {
            testMods: [
              { scope: "scrutiny", mod: 10, label: "Анализировать отражения" },
              { scope: "logic", mod: 10, label: "Анализировать отражения" }
            ]
          },
          adept: {
            testMods: [
              { scope: "scrutiny", mod: 20, label: "Анализировать отражения (Адепт)" },
              { scope: "logic", mod: 20, label: "Анализировать отражения (Адепт)" }
            ]
          },
          master: {
            charValueBonuses: [{ stat: "int", value: 5 }],
            testMods: [
              { scope: "scrutiny", mod: 30, adv: true, label: "Анализировать отражения (Мастер)" },
              { scope: "logic", mod: 30, adv: true, label: "Анализировать отражения (Мастер)" }
            ]
          }
        }
      )
    }
  ),

  // 12. Inward View / Внутренний взор
  power(
    "Inward View / Внутренний взор", 100, "W 30", "extended", false, "wp", 0,
    false,
    "Сам", "Концентрация",
    "Время применения — 5 минут. Третий глаз — не только окно в варп, но и путь к внутреннему покою. Навигаторы древних домов часами медитируют в фамильных реклюзиамах и постигают тайны, недоступные прочим смертным. Пройдя тест W +0, навигатор снимает 1 уровень Усталости и получает +10 к первому тесту, связанному с расследованиями или анализом, в течение следующего часа. Применять силу можно не чаще раза в сутки. Усталость от варп-транса сила снимает только после выхода корабля из варпа.",
    {
      page: 157,
      effects: buildEffects(
        { targetScope: "self", duration: "1h", specialTags: ["meditation", "oncePerDay"] },
        {
          novice: {
            clearFatigue: 1,
            testMods: [
              { scope: "logic", mod: 10, label: "Внутренний взор (расследование/анализ)" },
              { scope: "scrutiny", mod: 10, label: "Внутренний взор" }
            ]
          },
          adept: {
            clearFatigue: 2,
            testMods: [
              { scope: "logic", mod: 20, label: "Внутренний взор (Адепт)" },
              { scope: "scrutiny", mod: 20, label: "Внутренний взор (Адепт)" }
            ]
          },
          master: {
            clearFatigue: 3,
            charValueBonuses: [{ stat: "wp", value: 5 }],
            testMods: [
              { scope: "logic", mod: 30, adv: true, label: "Внутренний взор (Мастер)" },
              { scope: "scrutiny", mod: 30, adv: true, label: "Внутренний взор (Мастер)" }
            ]
          }
        }
      )
    }
  ),

  // 13. Evil Eye / Дурной глаз
  power(
    "Evil Eye / Дурной глаз", 150, "W 35", "full", false, "wp", 0,
    { char: "wp", skill: "", mod: 0, label: "W+0 (затем W−20 для снятия)", safe: false },
    "P.b. метров", "Ментальное, Концентрация",
    "Во многих мирах детей пугают трёхглазыми мутантами, что проклинают одним взглядом. В этих сказках есть доля правды: навигатор может превратить человека в маяк для голодных духов варпа, и те понемногу пожирают его разум и удачу. Навигатор проходит встречный тест W +0 vs W +0 цели. Если он побеждает, всё оружие цели получает свойство Unreliable, а сама цель — −10 ко всем тестам. Сразу после этого цель один раз проходит тест W −20, и при Успехе проклятие спадает. Иначе оно держится 1d5 дней и ещё день за каждый Успех навигатора. Раньше срока его снимает только трата Очка Бесчестия. На одной цели может лежать только одно такое проклятие.",
    {
      page: 157,
      effects: buildEffects(
        {
          targetScope: "enemies",
          duration: "1d5+DoS days",
          warpShock: { shakeOffChar: "wp", shakeOffMod: -20, removeWithInfamyPoint: true },
          specialTags: ["curse", "weaponsUnreliable"]
        },
        {
          novice: {
            testMods: [{ scope: "all", mod: -10, label: "Дурной глаз (оружие Unreliable)" }]
          },
          adept: {
            testMods: [{ scope: "all", mod: -15, label: "Дурной глаз (Адепт · оружие Unreliable)" }]
          },
          master: {
            charValueBonuses: [{ stat: "wp", value: -10 }],
            testMods: []
          }
        }
      )
    }
  ),

  // 14. Baleful Watcher / Зловещий надзиратель
  power(
    "Baleful Watcher / Зловещий надзиратель", 100, "P 35", "half", false, "per", 0,
    false,
    "в поле зрения", "Ментальное, Концентрация",
    "Эту силу называют ещё Пронзающим взглядом. С её помощью навигатор находит безопасный путь сквозь самые плотные скопления энергий варпа, а обратив её на человека, видит то, что скрыто за тонкой плёнкой реальности. Пройдя тест P +0, навигатор узнаёт истинную природу одного противника в поле зрения: броню на каждой зоне, T.b. и пси-рейтинг, если он есть.",
    {
      page: 157,
      effects: buildEffects(
        { targetScope: "self", duration: "scene", specialTags: ["revealArmorTbPr", "tacticalAnalysis"] },
        {
          novice: {
            testMods: [{ scope: "scrutiny", mod: 10, label: "Зловещий надзиратель (броня, T.b., PR цели)" }]
          },
          adept: {
            testMods: [
              { scope: "scrutiny", mod: 20, label: "Зловещий надзиратель (Адепт)" },
              { scope: "attack", mod: 5, label: "Зловещий надзиратель (уязвимые зоны)" }
            ]
          },
          master: {
            testMods: [
              { scope: "scrutiny", mod: 30, label: "Зловещий надзиратель (Мастер)" },
              { scope: "attack", mod: 10, label: "Зловещий надзиратель (уязвимые зоны)" }
            ]
          }
        }
      )
    }
  ),

  // 15. Warp Vigil / Надзор сквозь варп
  power(
    "Warp Vigil / Надзор сквозь варп", 150, "P 35, Dodge +0", "full", false, "per", 0,
    false,
    "Сам", "Концентрация",
    "Навигатор, ведущий корабль сквозь варп, привык мгновенно отвечать на капризы имматериума. В схватке это чутьё позволяет ему уйти от удара за миг до того, как удар нанесён. Пройдя тест P +0, навигатор до конца сцены может совершать ещё одно Избегание в раунд. Дополнительное Избегание тратит Полудействие его следующего хода.",
    {
      page: 157,
      effects: buildEffects(
        { targetScope: "self", duration: "scene", specialTags: ["extraEvade", "costsNextHalfAction"] },
        {
          novice: {
            extraReactions: 1,
            testMods: [{ scope: "evade", mod: 5, label: "Надзор сквозь варп (+1 Избегание/раунд)" }]
          },
          adept: {
            extraReactions: 1,
            testMods: [{ scope: "evade", mod: 15, label: "Надзор сквозь варп (Адепт · +1 Избегание)" }]
          },
          master: {
            extraReactions: 2,
            testMods: [{ scope: "evade", mod: 25, label: "Надзор сквозь варп (Мастер · +2 Избегания)" }]
          }
        }
      )
    }
  ),

  // 16. Pass Unscathed / Оберег от порчи
  power(
    "Pass Unscathed / Оберег от порчи", 200, "W 40", "full", false, "wp", -10,
    false,
    "3×P.b. метров", "Ментальное",
    "Навигаторские дома издавна умеют ослаблять разрушительное дыхание имматериума — и для себя, и для тех, кто рядом. Пройдя тест W −10, навигатор на W.b. минут защищает одну цель: каждый раз, получая Порчу, она получает на 1 очко меньше, но не меньше 1. На одной цели может действовать только один оберег. Когда действие силы кончается, навигатор проходит тест T +0 или получает 1 уровень Усталости.",
    {
      page: 157,
      effects: buildEffects(
        {
          targetScope: "allies",
          duration: "W.b min",
          warpShock: { endTestChar: "t", endTestMod: 0, failFatigue: 1 },
          specialTags: ["corruptionWard", "noStack"]
        },
        {
          novice: {
            armourAll: 0,
            charValueBonuses: [{ stat: "wp", value: 5 }],
            testMods: [{ scope: "fear", mod: 10, label: "Оберег от порчи (−1 к получаемой Порче, мин. 1)" }]
          },
          adept: {
            armourAll: 1,
            charValueBonuses: [{ stat: "wp", value: 10 }],
            testMods: [{ scope: "fear", mod: 20, label: "Оберег от порчи (Адепт · −2 к Порче, мин. 1)" }]
          },
          master: {
            armourAll: 2,
            charValueBonuses: [{ stat: "wp", value: 15 }],
            testMods: [{ scope: "fear", mod: 30, label: "Оберег от порчи (Мастер · −3 к Порче, мин. 1)" }]
          }
        }
      )
    }
  ),

  // 17. Vision of Hell / Образы преисподней
  power(
    "Vision of Hell / Образы преисподней", 200, "W 40, The Lidless Stare", "full", false, "wp", 0,
    { char: "wp", skill: "", mod: 0, label: "W+0 (+30 отвернувшись)", safe: false },
    "15 м", "Концентрация, Атака",
    "Одни навигаторы в бою просто ранят реальность Немигающим взором. Другие учатся показывать врагу истинный ужас варпа, и от такого зрелища на колени падают даже бесстрашные. Навигатор проходит встречный тест W +0 со всеми, кто смотрит в его варп-глаз. Демоны, машины и неживые существа этой силе не подвержены. Проигравший немедленно бросает 1d10 по таблице свойства Hallucinogenic (Основная книга, Глава IV: Арсенал). Эффект длится столько раундов, на сколько Успехов навигатор его превзошёл (до минимума в 1). Сам навигатор получает 1 уровень Усталости. Отвернуться от взгляда можно по тем же правилам, что и у Немигающего взора.",
    {
      page: 157,
      effects: buildEffects(
        {
          targetScope: "enemies",
          duration: "DoS",
          fatigueSelf: 1,
          warpShock: { hallucinogenicTable: "1d10", avertedBonus: 30, immuneTypes: ["daemon", "machine", "unliving"] },
          specialTags: ["gazeAttack", "hallucinogenic", "aoeCone15m"]
        },
        {
          novice: {
            fearRating: 1,
            conditions: [{ key: "hallucinogenic", rounds: "DoS", note: "Бросок 1d10 по таблице Hallucinogenic" }]
          },
          adept: {
            fearRating: 2,
            testMods: [{ scope: "fear", mod: -10, label: "Образы преисподней (Адепт)" }],
            conditions: [{ key: "hallucinogenic", rounds: "DoS", note: "Таблица Hallucinogenic + Страх (2)" }]
          },
          master: {
            fearRating: 3,
            testMods: [{ scope: "fear", mod: -20, dis: true, label: "Образы преисподней (Мастер)" }],
            conditions: [
              { key: "hallucinogenic", rounds: "DoS", note: "Таблица Hallucinogenic + Страх (3)" },
              { key: "pinned", note: "Сломлен ужасом Варпа" }
            ]
          }
        }
      )
    }
  ),

  // 18. Eye of Oblivion / Око забвения
  power(
    "Eye of Oblivion / Око забвения", 200, "P 40", "full", false, "per", 0,
    false,
    "в поле зрения", "Концентрация",
    "Третий глаз видит нити, что связывают смертную оболочку врага с его волей к жизни. Удар по этим нитям ранит саму природу противника. Пройдя тест P +0, навигатор отмечает уязвимые места одной цели в поле зрения. Первая атака навигатора по этой цели в каждом ходу наносит дополнительно P.b. урона. Это может быть стрелковая или рукопашная атака, но не сила навигатора. Эффект длится до конца следующего хода и ещё ход за каждый Успех.",
    {
      page: 157,
      effects: buildEffects(
        { targetScope: "self", duration: "1+DoS", specialTags: ["bonusDamageFirstAttack", "markTarget"] },
        {
          novice: {
            damage: "+P.b",
            penetration: 0,
            testMods: [{ scope: "attack", mod: 5, label: "Око забвения (+P.b урона первой атакой)" }]
          },
          adept: {
            damage: "+P.b+2",
            penetration: 2,
            testMods: [{ scope: "attack", mod: 10, label: "Око забвения (Адепт · +P.b+2 урона, Pen +2)" }]
          },
          master: {
            damage: "+2*P.b",
            penetration: 4,
            testMods: [{ scope: "attack", mod: 15, label: "Око забвения (Мастер · +2×P.b урона, Pen +4)" }]
          }
        }
      )
    }
  ),

  // 19. Seek the Path / Поиск пути
  power(
    "Seek the Path / Поиск пути", 200, "P 40", "half", false, "per", 0,
    false,
    "Сам", "Концентрация",
    "Навигатор ищет в течениях варпа удар, на который враг не успеет ответить, и любые попытки защититься оказываются бессмысленны. Пройдя тест P +0, навигатор использует P вместо WS и BS в тестах атаки. Эффект длится до конца его следующего хода и ещё ход за каждый Успех.",
    {
      page: 158,
      effects: buildEffects(
        { targetScope: "self", duration: "1+DoS", specialTags: ["usePerForAttack", "precogStrike"] },
        {
          novice: {
            testMods: [{ scope: "attack", mod: 10, label: "Поиск пути (P вместо WS/BS)" }]
          },
          adept: {
            testMods: [{ scope: "attack", mod: 15, label: "Поиск пути (Адепт · P вместо WS/BS)" }]
          },
          master: {
            testMods: [{ scope: "attack", mod: 20, adv: true, label: "Поиск пути (Мастер · P вместо WS/BS + Преимущество)" }]
          }
        }
      )
    }
  ),

  // 20. Aether Doldrums / Тишина в эфире
  power(
    "Aether Doldrums / Тишина в эфире", 250, "W 40, Psyniscience +10", "full", true, "wp", -10,
    { char: "t", skill: "", mod: 0, label: "T+0 (демоны: или Оглушение 1 р.)", safe: true },
    "радиус 5×P.b. метров", "Ментальное, Концентрация",
    "Опытный навигатор находит затишье даже посреди варп-шторма. В реальном мире такая область ослабляет псайкеров и тянет демонов обратно в бездну, из которой они вышли. Пройдя тест W −10, навигатор создаёт вокруг себя область затишья, которая держится, пока он поддерживает силу. В начале своего хода он может развеять её Свободным действием. Пока область существует, в конце каждого своего хода навигатор проходит тест T +0 или получает 1 уровень Усталости. Псайкеры в области получают −10 к психотестам, а демоны в конце своего хода проходят тест T +0 или получают Оглушение на один Раунд.",
    {
      page: 158,
      effects: buildEffects(
        {
          targetScope: "enemies",
          duration: "sustain",
          warpShock: { casterEndTurnChar: "t", casterEndTurnMod: 0, failFatigue: 1 },
          specialTags: ["antiPsyker", "antiDaemon", "auraZone"]
        },
        {
          novice: {
            phenomenaMod: -10,
            testMods: [
              { scope: "psyniscience", mod: -10, label: "Тишина в эфире (−10 к психотестам)" },
              { scope: "wp", mod: -10, label: "Тишина в эфире (псайкеры)" }
            ],
            conditions: [{ key: "stunned", rounds: "1", resistChar: "t", resistMod: 0, note: "Демоны в Тишине в эфире (T+0)" }]
          },
          adept: {
            phenomenaMod: -20,
            testMods: [
              { scope: "psyniscience", mod: -20, label: "Тишина в эфире (Адепт · −20 к психотестам)" },
              { scope: "wp", mod: -20, label: "Тишина в эфире (Адепт)" }
            ],
            conditions: [{ key: "stunned", rounds: "1", resistChar: "t", resistMod: -10, note: "Демоны в Тишине в эфире (T−10)" }]
          },
          master: {
            phenomenaMod: -30,
            testMods: [
              { scope: "psyniscience", mod: -30, dis: true, label: "Тишина в эфире (Мастер · −30 к психотестам)" },
              { scope: "wp", mod: -30, dis: true, label: "Тишина в эфире (Мастер)" }
            ],
            conditions: [{ key: "stunned", rounds: "1d5", resistChar: "t", resistMod: -20, note: "Демоны в Тишине в эфире (T−20)" }]
          }
        }
      )
    }
  ),

  // 21. Ebb and Flow / Приливы и отливы
  power(
    "Ebb and Flow / Приливы и отливы", 250, "W 40, Tides of Time and Space", "half", true, "wp", 0,
    { char: "wp", skill: "", mod: 0, label: "W+0", safe: false },
    "в поле зрения", "Ментальное, Концентрация",
    "В варпе время течёт иначе, и навигатор учится двигаться по его волнам. Он открывает врагу ложь линейного времени, и тот начинает двигаться, словно увязая в патоке. Навигатор проходит встречный тест W +0 с одной целью в поле зрения, которая видит его варп-глаз. При победе, пока сила поддерживается и цель остаётся в поле зрения навигатора, цель не может совершать Реакции, а тесты Избегания против её атак получают +10.",
    {
      page: 158,
      effects: buildEffects(
        { targetScope: "enemies", duration: "sustain", specialTags: ["noReactions", "evadeBonusAgainst", "temporalSlow"] },
        {
          novice: {
            speedMod: -1,
            initMod: -2,
            testMods: [{ scope: "attack", mod: -10, label: "Приливы и отливы (без Реакций; врагам +10 Избегания)" }]
          },
          adept: {
            speedMod: -2,
            initMod: -4,
            testMods: [{ scope: "attack", mod: -20, label: "Приливы и отливы (Адепт · без Реакций; +20 Избегания)" }]
          },
          master: {
            speedMod: -3,
            initMod: -6,
            charValueBonuses: [{ stat: "ag", value: -10 }],
            testMods: [{ scope: "attack", mod: -30, dis: true, label: "Приливы и отливы (Мастер · без Реакций)" }]
          }
        }
      )
    }
  ),

  // 22. Warp Unbound / Варп освобождённый
  power(
    "Warp Unbound / Варп освобождённый", 300, "P 40, W 40, Held in my Gaze", "full", false, "wp", 0,
    { char: "wp", skill: "", mod: 0, label: "W+0", safe: false },
    "3×P.b. метров", "Атака, Ментальное",
    "Вглядываясь прямо в разум колдуна, навигатор проламывает преграду между ним и имматериумом и выпускает бурю, что разрушает жертву изнутри. Навигатор выбирает псайкера или демона в пределах дальности силы и проходит с ним встречный тест W +0. При победе цель получает 1d10 +W.b. урона со свойством Warp Weapon и не может применять психосилы в Безопасном режиме до конца следующего Раунда и ещё Раунд за каждый Успех навигатора.",
    {
      page: 158,
      damage: "1d10+W.b",
      damageType: "energy",
      penetration: 0,
      effects: buildEffects(
        {
          targetScope: "enemies",
          duration: "1+DoS",
          damageType: "energy",
          penetration: 0,
          weaponProps: ["warpWeapon"],
          specialTags: ["antiPsyker", "antiDaemon", "noSafePsyMode", "warpWeapon"]
        },
        {
          novice: {
            damage: "1d10+W.b",
            warpShock: { blockSafePsyMode: true, extraPhenomenaMod: 10 },
            testMods: [{ scope: "wp", mod: -10, label: "Варп освобождённый (нет Безопасного режима)" }]
          },
          adept: {
            damage: "1d10+W.b+DoS",
            warpShock: { blockSafePsyMode: true, extraPhenomenaMod: 20 },
            testMods: [{ scope: "wp", mod: -15, label: "Варп освобождённый (Адепт · +20 к Феноменам)" }]
          },
          master: {
            damage: "2d10+W.b",
            warpShock: { blockSafePsyMode: true, extraPhenomenaMod: 30 },
            testMods: [{ scope: "wp", mod: -20, dis: true, label: "Варп освобождённый (Мастер · +30 к Феноменам)" }]
          }
        }
      )
    }
  ),

  // 23. Warp Interference / Варп-помехи
  power(
    "Warp Interference / Варп-помехи", 200, "P 40", "extended", false, "per", -20,
    false,
    "P.b. ПЕ", "Концентрация",
    "Навигатор ведёт корабль между волнами имматериума и прячет его от чужих авгуров. Навигатор применяет эту силу в космическом бою. Пройдя тест P −20, он выбирает один вражеский корабль в пределах дальности, и этот корабль получает −10 к DT на один СХ и ещё на один СХ за каждый Успех.",
    {
      page: 158,
      effects: buildEffects(
        { targetScope: "enemies", duration: "1+DoS", specialTags: ["voidCombat", "shipDetectionPenalty"] },
        {
          novice: {
            testMods: [{ scope: "awareness", mod: -10, label: "Варп-помехи (−10 DT вражеского корабля)" }]
          },
          adept: {
            testMods: [{ scope: "awareness", mod: -15, label: "Варп-помехи (Адепт · −15 DT корабля)" }]
          },
          master: {
            testMods: [{ scope: "awareness", mod: -20, dis: true, label: "Варп-помехи (Мастер · −20 DT корабля)" }]
          }
        }
      )
    }
  ),

  // 24. Warp Wave / Варп-волна
  power(
    "Warp Wave / Варп-волна", 250, "W 40", "extended", false, "wp", -20,
    false,
    "3×P.b. ПЕ", "Концентрация",
    "Навигатор приоткрывает варп рядом с врагом, и волна имматериума сбивает его с курса. Навигатор применяет эту силу в космическом бою. Пройдя тест W −20, он выбирает в пределах дальности любой корабль до гранд-крейсера включительно, и цель поворачивает на 45°. Однако линкор волна не разворачивает. Если же цель Полуразрушена, она получает ещё 1d10 урона HI без учёта брони и щитов.",
    {
      page: 158,
      effects: buildEffects(
        {
          targetScope: "enemies",
          duration: "instant",
          damageType: "energy",
          penetration: 99,
          specialTags: ["voidCombat", "turnShip45", "crippledHullDamage"]
        },
        {
          novice: {
            damage: "1d10",
            testMods: [{ scope: "operate", mod: -10, label: "Варп-волна (разворот 45°; 1d10 HI полуразрушенному)" }]
          },
          adept: {
            damage: "1d10+2",
            testMods: [{ scope: "operate", mod: -20, label: "Варп-волна (Адепт · разворот 45°, 1d10+2 HI)" }]
          },
          master: {
            damage: "2d10",
            testMods: [{ scope: "operate", mod: -30, label: "Варп-волна (Мастер · разворот 90°, 2d10 HI)" }]
          }
        }
      )
    }
  ),

  // 25. Scanning the Aether / Сканирование эфира
  power(
    "Scanning the Aether / Сканирование эфира", 150, "P 35, Psyniscience +10", "extended", false, "psyniscience", -10,
    false,
    "3×P.b. ПЕ", "Концентрация",
    "Навигатор прощупывает третьим глазом течения варпа вокруг корабля и видит то, что скрыто от авгуров. Пройдя тест Psyniscience(P) −10, навигатор до начала следующего СХ корабля даёт ему те же бонусы, что и Активная авгурия, но на дальности силы. Если комплекс авгуров корабля повреждён или уничтожен, до начала следующего СХ корабля он считается исправным.",
    {
      page: 158,
      effects: buildEffects(
        { targetScope: "self", duration: "1", specialTags: ["voidCombat", "activeAugury", "bypassDamagedAugur"] },
        {
          novice: {
            testMods: [
              { scope: "awareness", mod: 10, label: "Сканирование эфира (Активная авгурия 3×P.b. ПЕ)" },
              { scope: "psyniscience", mod: 10, label: "Сканирование эфира" }
            ]
          },
          adept: {
            testMods: [
              { scope: "awareness", mod: 20, label: "Сканирование эфира (Адепт · Активная авгурия)" },
              { scope: "psyniscience", mod: 20, label: "Сканирование эфира (Адепт)" }
            ]
          },
          master: {
            charValueBonuses: [{ stat: "per", value: 10 }],
            testMods: [
              { scope: "awareness", mod: 30, adv: true, label: "Сканирование эфира (Мастер)" },
              { scope: "psyniscience", mod: 30, adv: true, label: "Сканирование эфира (Мастер)" }
            ]
          }
        }
      )
    }
  )
];
