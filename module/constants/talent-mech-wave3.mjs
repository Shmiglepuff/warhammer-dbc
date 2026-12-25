// module/constants/talent-mech-wave3.mjs
// Wave 3B: автоматизация механик 61 высокоприоритетного таланта:
//  • Базовые боевые (24): Tank Hunter, Dragoon, Master Dragoon, Aim Focus, Sure Shot,
//    Double Tap, Cage Firing, Crossblock, Maine-Gauche, Riposte, Reckless Charge,
//    Eye of the Gods, Hellish Resilience, Never Die, Final Push, Adrenaline Rush,
//    Fanning, Volley Throw, Shocker, Wallop, Welder, Grenade Cooking,
//    Everything a Weapon, Bayonet Charge
//  • Боевые Лоялистов (15): Lasgun Volley, Magnificat Surge, Shock Assault,
//    And They Shall Know No Fear, Overclocked Servos, Machine Spirit's Favour,
//    Master of the Motive Force, Commissarial Presence, Stern Discipline,
//    Fight to the Last, Act of Faith, Purge the Witch, Canticle of Hate,
//    Hymn of Battle, Unbending Law
//  • Псайкана (9): Unburdened, Psychic Resurgence, Wound In Reality, Psychic Precision,
//    Warp Whisper, Psychic Vampire, Signature Powers, Shield of Contempt, Psychic Collapse
//  • Медик, Геносемя и Механикум (13): Radical Treatment, Councilium, Fast Stitches,
//    Restitching, But a Scratch, Reanimate, Placebo, Let It Flow, Hero's Sleep,
//    Taste the Soul, Black Mantle, Cybernetic Rebirth, Cyber-Mantle Calibration
//
// Строго L1 (constants): не импортирует combat/, automation/, sheets/, apps/, helpers/.
// Объединяется в TALENT_MECH в module/constants/talent-mechanics.mjs.

const half = (n) => Math.ceil((Number(n) || 0) / 2);
const bonus = (a, k) => {
  const c = a?.system?.characteristics?.[k];
  if (!c) return 0;
  if (c.bonus !== undefined && c.bonus !== null) return Number(c.bonus) || 0;
  return Math.floor((Number(c.total ?? c.base) || 0) / 10);
};
const charTotal = (a, k) => Number(a?.system?.characteristics?.[k]?.total ?? a?.system?.characteristics?.[k]?.base) || 0;
const corBonus = (a) => Math.floor((Number(a?.system?.corruption?.value) || 0) / 10);

const isKnife = (w) => /(^|;)\s*Нож/.test(String(w?.system?.special || ""))
  || w?.system?.profileLabel === "Нож"
  || /Нож|Кинжал|Knife|Dagger/i.test(w?.name || "");
const isLas = (w) => w?.system?.weaponType === "laser"
  || /лазган|хотшот|лазер|lasgun|lascarbine|laspistol|hotshot|hellgun/i.test(w?.name || "");
const isFlame = (w) => w?.system?.weaponType === "flame"
  || /огнем[ёе]т|flamer|incinerator|инсинератор/i.test(w?.name || "");
const isMelta = (w, props) => w?.system?.weaponType === "melta"
  || (props || []).some(p => p?.key === "melta")
  || /мельта|melta/i.test(w?.name || "");
const isGalvanic = (w) => w?.system?.weaponType === "galvanic"
  || /гальванич|galvanic/i.test(w?.name || "");
const isScatter = (props) => (props || []).some(p => p?.key === "scatter");
const isRevolver = (w) => /револьвер|revolver/i.test(w?.name || "")
  || (w?.system?.weaponClass === "pistol" && /барабан|revolver/i.test(String(w?.system?.special || "")));
const isThrownLight = (w) => (w?.system?.weaponClass === "thrown" && w?.system?.weaponType !== "grenade")
  || /метательн|флешет|дротик|сюрикен|throwing|flechette/i.test(w?.name || "");
const isBayonet = (w) => /штык|bayonet/i.test(`${w?.name || ""} ${w?.system?.special || ""}`);
const isImprovised = (w) => Boolean(w?.system?.improvised)
  || /импровиз|improvised/i.test(`${w?.name || ""} ${w?.system?.special || ""}`);

function _wallopConcussiveRating(aimTarget) {
  const t = String(aimTarget || "").toLowerCase();
  if (t === "head") return 0;
  if (t === "arm" || t === "leftarm" || t === "rightarm") return -2;
  return -1;
}

export const TALENT_MECH_WAVE3 = {
  // ── 1. Базовые боевые таланты (24) ─────────────────────────────────────────
  "Tank Hunter": {
    test: [{
      skill: ["commonLore"],
      mod: -10,
      when: "Охотник на Танки (Common Lore War−10, 1/Ход св. д.): +2×I.b к Pen против этой модели техники до конца боя"
    }],
    toggle: {
      ranged: true,
      label: "Охотник на Танки (успех Common Lore War−10): +2×I.b Pen по выбранной модели техники",
      fx: (a) => {
        const pen = 2 * bonus(a, "int");
        return {
          pen,
          label: `Tank Hunter: +${pen} Pen (2×I.b против техники)`,
          cardNote: `Охотник на Танки: +${pen} к Пробитию (2×I.b) против изученной модели техники.`
        };
      }
    }
  },
  "Dragoon": {
    hit: [{
      ranged: true,
      mod: 10,
      when: "Драгун: штраф стрельбы с нестабильной платформы снижен на 10 (пистолеты, винтовки, дл. винтовки)"
    }]
  },
  "Master Dragoon": {
    hit: [{
      ranged: true,
      mod: 20,
      when: "Мастер-Драгун: полностью игнорирует штрафы нестабильной платформы (пистолеты, винтовки, дл. винтовки)"
    }],
    range: "noUnstablePlatform"
  },
  "Aim Focus": {
    hit: [{
      ranged: true,
      mod: 10,
      when: "Фокус на Прицеле (1 Реакция при прицеливании): бонус прицеливания действует на все стрелковые атаки до конца след. Хода"
    }]
  },
  "Sure Shot": {
    toggle: {
      ranged: true,
      label: "Верный Выстрел (1 ОБ/ОС после одиночного выстрела): цель получает −10×СУ к Избеганиям",
      fx: (_a, ctx) => {
        const dos = Math.max(1, Number(ctx?.deg) || 1);
        const mod = -10 * dos;
        return {
          targetEvadeMod: mod,
          label: `Sure Shot: цель ${mod} к Избеганиям (−10×${dos} СУ)`,
          cardNote: `Верный Выстрел (1 ОБ/ОС): Избегания цели получают ${mod} (−10 за каждый Успех попадания).`
        };
      }
    }
  },
  "Double Tap": {
    toggle: {
      ranged: true,
      label: "Двойной Выстрел (не-Избирательная очередь): 1-е попадание в Торс, 2-е в Голову, остальные промах",
      fx: () => ({
        doubleTap: true,
        label: "Double Tap: 1-е попадание → Торс, 2-е → Голова (остальные промах)",
        cardNote: "Двойной Выстрел: первое непогашенное попадание — в Торс, второе — в Голову, дальнейшие попадания считаются промахами."
      })
    }
  },
  "Cage Firing": {
    toggle: {
      ranged: true,
      label: "Огневая Клеть (Широкая Длинная Очередь по 1 цели, −3 эфф. RoF): цель тратит ×2 СУ на Уклонение",
      fx: () => ({
        cageFiring: true,
        evadeCostMult: 2,
        label: "Cage Firing: −3 эфф. RoF, цель тратит ×2 Успехов на Уклонение",
        cardNote: "Огневая Клеть: эффективный RoF −3, цель тратит вдвое больше Успехов для Уклонения."
      })
    }
  },
  "Crossblock": {
    test: [{
      skill: ["parry"],
      mod: 0,
      note: "Крестовой Блок (два рукопашных с Bl ≥ 0): +1 Размер к Парированию, суммирует бонусы Парирования обоих оружий (при парировании обоими — без Counter Attack / Riposte)."
    }]
  },
  "Maine-Gauche": {
    test: [{
      skill: ["parry"],
      mod: 10,
      when: "Мэн-Гош (парное с ножом в неосновной руке): +10/+20 к Парированию второй рукой и переброс Парирования ножом (если нож не атаковал в прошлый Ход)"
    }],
    reroll: "тесты Парирования ножом в парном оружии (если нож не использовался для атаки в прошлый Ход)"
  },
  "Riposte": {
    test: [{
      skill: ["parry"],
      mod: 0,
      note: "Рипост (два оружия, 1/Раунд): при успешном Парировании — немедленная бесплатная базовая атака +0 вторым оружием (Bl ≥ 0, либо пистолет с TWW Ranged); Избегания цели −20."
    }],
    hit: [{
      melee: true,
      mod: 0,
      when: "Рипост: бесплатная контратака вторым оружием +0 после Парирования (Избегания цели −20, 1/Раунд)"
    }],
    toggle: {
      label: "Рипост (контратака после Парирования): Избегания цели −20",
      fx: () => ({
        targetEvadeMod: -20,
        label: "Riposte: Избегания цели −20"
      })
    }
  },
  "Reckless Charge": {
    hit: [{
      melee: true,
      rof: ["charge", "allout", "fullatk"],
      mod: 30,
      when: "Безрассудный Натиск (Натиск + Полная Атака): бонусы и штрафы Полной Атаки (+30 WS, без Избеганий); считается одновременно Натиском и Полной Атакой"
    }]
  },
  "Eye of the Gods": {
    dmgIn: { eyeOfTheGods: true, maxWoundsLostPerRound: 10 },
    test: [{
      char: ["t"],
      mod: 0,
      note: "Взор Богов: потеря не более 10 Ран в Раунд суммарно от рядовых врагов и не более 10 Ран в Раунд от каждого значимого персонажа (как щит-дефлектор)."
    }]
  },
  "Hellish Resilience": {
    dmgIn: {
      hellishResilience: true,
      hellishResilienceSoak: (a) => corBonus(a)
    },
    test: [{
      char: ["t"],
      mod: 0,
      when: (a) => `Адская Живучесть (1 ОБ при непоглощ. уроне): +${corBonus(a)} (Cor.b) к поглощению от этого удара и до конца след. Хода`
    }]
  },
  "Never Die": {
    dmgIn: { neverDie: true },
    test: [{
      char: ["t", "wp"],
      mod: 0,
      note: "Не Умирать (1 ОБ при получении Крит. Эффекта): полностью игнорирует эффекты Критического Эффекта (урон не предотвращается)."
    }]
  },
  "Final Push": {
    dmgIn: { finalPush: true },
    test: [{
      char: ["t"],
      mod: 0,
      when: "Последний Рывок: тест T+0 откладывает применение полученных Критических Эффектов до конца своего Хода"
    }]
  },
  "Adrenaline Rush": {
    test: [{
      skill: ["dodge", "parry"],
      char: ["ag"],
      mod: 0,
      note: "Прилив Адреналина (1/бой или сцену, 1 ОБ): восстанавливает все потраченные Реакции и дистанцию отскока."
    }]
  },
  "Fanning": {
    hit: [{
      ranged: true,
      rof: ["full"],
      mod: 10,
      when: (a) => `Быстрый Курок (револьвер, вторая рука свободна): длинная очередь +0 вместо −10 (RoF 2..${Math.max(2, bonus(a, "bs"))}, без Прицеливания)`
    }],
    roll: ({ isMelee, weapon, rofMode, actor }) => (!isMelee && rofMode === "full" && isRevolver(weapon))
      ? {
          label: `Быстрый Курок: револьвер длинной очередью +0 (RoF 2..${Math.max(2, bonus(actor, "bs"))}, без Прицеливания)`,
          cardNote: "Быстрый Курок: стрельба из револьвера длинной очередью без штрафа −10 и без бонусов Прицеливания."
        }
      : null
  },
  "Volley Throw": {
    hit: [{
      ranged: true,
      rof: ["full"],
      mod: 10,
      when: "Залповый Бросок (метательные ножи/флешеты): длинная очередь +0 вместо −10 (RoF 2–4, без Прицеливания)"
    }],
    roll: ({ isMelee, weapon, rofMode }) => (!isMelee && rofMode === "full" && isThrownLight(weapon))
      ? {
          label: "Залповый Бросок: метательное длинной очередью +0 (RoF 2–4, без Прицеливания)",
          cardNote: "Залповый Бросок: метательное оружие в режиме длинной очереди +0 (RoF 2–4, без Прицеливания)."
        }
      : null
  },
  "Shocker": {
    roll: ({ isMelee, weapon, aimTarget }) => (!isMelee && isGalvanic(weapon) && aimTarget === "head")
      ? {
          props: [{ key: "shocking" }],
          label: "Шокер (Гальваническое, Избирательная в голову): Shocking"
        }
      : null,
    toggle: {
      ranged: true,
      label: "Шокер (Избирательная Гальваническим в голову): попадание получает Shocking",
      fx: () => ({
        props: [{ key: "shocking" }],
        label: "Shocker: Shocking"
      })
    }
  },
  "Wallop": {
    roll: ({ isMelee, props, aimTarget, shortRange, pointBlank }) => {
      if (isMelee || !isScatter(props) || (!shortRange && !pointBlank) || !aimTarget) return null;
      const rating = _wallopConcussiveRating(aimTarget);
      return {
        props: [{ key: "concussive", rating }],
        label: `Трёпка (Scatter вблизи): Concussive (${rating}) на 1-е попадание`
      };
    },
    toggle: {
      ranged: true,
      label: "Трёпка (Избирательная из Scatter вблизи): Concussive (0 голова / −1 торс,нога / −2 рука)",
      fx: (_a, ctx) => {
        const rating = _wallopConcussiveRating(ctx?.aimTarget);
        return {
          props: [{ key: "concussive", rating }],
          label: `Wallop: Concussive (${rating}) на 1-е попадание`
        };
      }
    }
  },
  "Welder": {
    roll: ({ isMelee, weapon, props, aimTarget }) => (!isMelee && isMelta(weapon, props) && aimTarget)
      ? {
          label: "Сварщик (Мельта по технике): +Крит 1d5+1 в выбранную часть",
          cardNote: "Сварщик: при непоглощённом уроне Избирательной атакой Мельты по машине наносит доп. Крит. Эффект 1d5+1 в выбранную часть."
        }
      : null,
    toggle: {
      ranged: true,
      wType: ["melta"],
      label: "Сварщик (Избирательная Мельтой по технике): при непогл. уроне Крит 1d5+1 в цель",
      fx: () => ({
        label: "Welder: Крит 1d5+1 в часть машины",
        cardNote: "Сварщик: при непоглощённом уроне по технике наносит Крит. Эффект 1d5+1 в выбранную часть машины."
      })
    }
  },
  "Grenade Cooking": {
    test: [{
      skill: ["logic"],
      mod: 0,
      when: "Выдержка Гранаты перед броском: при Успехе Уклонения −5×СУ; при Провале граната получает Very Unreliable"
    }],
    toggle: {
      ranged: true,
      wType: ["grenade"],
      label: "Выдержка Гранаты (успех Logic+0): Уклонения цели −5×СУ (по умолч. −10)",
      fx: (_a, ctx) => {
        const dos = Math.max(1, Number(ctx?.deg) || 2);
        const mod = -5 * dos;
        return {
          targetEvadeMod: mod,
          label: `Grenade Cooking: Уклонения цели ${mod} (−5×${dos} СУ)`
        };
      }
    }
  },
  "Everything a Weapon": {
    hit: [{
      melee: true,
      mod: 20,
      when: "Всё — Оружие: без штрафа −20 за импровизированное оружие (в т.ч. стрелковое в ближнем бою)"
    }],
    roll: ({ isMelee, weapon, aimTarget }) => (isMelee && isImprovised(weapon) && aimTarget && aimTarget !== "body")
      ? {
          removeProps: ["primitive"],
          label: "Всё — Оружие (Избирательная не в торс): снимает Primitive"
        }
      : null
  },
  "Bayonet Charge": {
    hit: [{
      melee: true,
      mod: -10,
      when: "Штыковая Атака (штык, базовая атака −10): при попадании свободный выстрел в упор (+30, без штрафа ближнего боя)"
    }],
    roll: ({ isMelee, weapon }) => (isMelee && isBayonet(weapon))
      ? {
          label: "Штыковая Атака: при попадании свободный выстрел в упор (+30)",
          cardNote: "Штыковая Атака: при успешном попадании штыком можно свободным действием выстрелить из винтовки в упор (+30, несмотря на ближний бой)."
        }
      : null
  },

  // ── 2. Боевые таланты Лоялистов (15) ───────────────────────────────────────
  "Lasgun Volley": {
    hit: [{
      ranged: true,
      wType: ["laser"],
      mod: 10,
      when: "Лазерный Залп (≥2 союзника с лаз-оружием уже стреляли по цели): +10 BS, +1 попадание очередью (+1 Dmg одиночным)"
    }],
    toggle: {
      ranged: true,
      wType: ["laser"],
      label: "Лазерный Залп (≥2 союзника вели огонь лаз-оружием по цели): +1 попадание очередью (+1 Dmg одиночным)",
      fx: (_a, ctx) => {
        if (!isLas(ctx?.weapon) && ctx?.weapon) {
          return { label: "Lasgun Volley (только лазган / хотшот-лазган)" };
        }
        const isBurst = Boolean(ctx?.rofMode && ctx.rofMode !== "single");
        return isBurst
          ? {
              deg: 1,
              extraHits: 1,
              label: "Lasgun Volley: +1 доп. попадание очередью (в пределах RoF)",
              cardNote: "Лазерный Залп: +1 дополнительное попадание очередью из лазгана / хотшот-лазгана (в пределах макс. RoF)."
            }
          : {
              dmg: 1,
              label: "Lasgun Volley: +1 Dmg одиночным"
            };
      }
    }
  },
  "Magnificat Surge": {
    test: [{
      char: ["s"],
      mod: 0,
      note: "Разгон Магнификата (Примарис, 1/бой, св. д.): +1 Unnatural S и +2 SPD до конца след. Хода; затем +1 Усталость."
    }],
    toggle: {
      melee: true,
      label: "Разгон Магнификата (1/бой, активно до конца след. Хода): +1 Unnatural S (+1 Dmg) и +2 SPD",
      fx: () => ({
        dmg: 1,
        label: "Magnificat Surge: +1 Unnatural S (+1 Dmg), +2 SPD (после — 1 Усталость)"
      })
    }
  },
  "Shock Assault": {
    hit: [{
      melee: true,
      rof: ["charge", "standard"],
      mod: -10,
      when: "Штурмовой Удар (1 Реакция в 1-й раунд Натиска, 1/бой на цель): доп. Обычная Рукопашная Атака −10"
    }]
  },
  "And They Shall Know No Fear": {
    test: [{
      char: ["wp"],
      mod: 0,
      note: "И Не Ведают Они Страха: иммунитет к несверхъестественному Страху (обычному/ксеносскому); автовыход из Сломленного Отряда и паники от Горения в начале след. Хода (не Подавление/Шок)."
    }]
  },
  "Overclocked Servos": {
    test: [{
      char: ["s"],
      skill: ["athletics"],
      mod: 10,
      when: "Форсированные Сервоприводы (полд., 1/2 хода): +10 к тестам S (не S.b урона) и +2 SPD до конца след. Хода (после — 1 Усталость или 1⚡)"
    }]
  },
  "Machine Spirit's Favour": {
    test: [{
      skill: ["techUse"],
      mod: 0,
      when: "Благоволение Машинного Духа (1/бой, Реакция): отмена Клина, Перегрева (Overheats) или Перегрузки силового щита"
    }]
  },
  "Master of the Motive Force": {
    test: [{
      skill: ["techUse"],
      mod: 0,
      when: (a) => `Владыка Движущей Силы (1/сцену, полн. д.): ремонт 1d5+${bonus(a, "int")} Структуры/Ран Machine или снятие сбоя энергосистемы`
    }]
  },
  "Commissarial Presence": {
    test: [{
      skill: ["command", "intimidate"],
      char: ["wp"],
      mod: 10,
      when: "Комиссарское Присутствие: подчинённые в КП +10 к Морали (+20 до конца боя после показательной казни бегущего/сломленного)"
    }]
  },
  "Stern Discipline": {
    test: [{
      skill: ["command"],
      char: ["wp"],
      mod: 0,
      note: "Суровая Дисциплина: подчинённые в КП проходят тест выхода из Подавления в начале своего Хода и при успехе действуют без штрафов."
    }]
  },
  "Fight to the Last": {
    test: [{
      skill: ["command"],
      char: ["wp"],
      mod: 0,
      note: "Сражаться до Последнего: пока персонаж жив и в поле зрения, подчинённые автопроходят тесты «Сломленного Отряда» и не паникуют от Горения/Удушья."
    }]
  },
  "Act of Faith": {
    test: [{
      char: ["wp"],
      mod: 0,
      note: "Акт Веры (1/сессию): сотворить изученное Чудо Веры I–II Круга без траты Очка Веры/Судьбы (входит в предел 1 бесплатное Чудо/сцену)."
    }]
  },
  "Purge the Witch": {
    roll: ({ isMelee, weapon }) => (!isMelee && isFlame(weapon))
      ? {
          purgeTheWitch: true,
          label: "Очистить Ведьму: срыв поддерживаемых психосил (W+0)",
          cardNote: "Очистить Ведьму: псайкер при непоглощённом уроне от огнемёта проходит W+0 или немедленно теряет все поддерживаемые психосилы (isSustained) и не может кастовать до конца след. Хода."
        }
      : null,
    toggle: {
      ranged: true,
      wType: ["flame"],
      label: "Очистить Ведьму (цель — псайкер): при непогл. уроне W+0 или сброс всех поддерживаемых психосил",
      fx: () => ({
        purgeTheWitch: true,
        label: "Purge the Witch: W+0 или сброс isSustained + запрет каста",
        cardNote: "Очистить Ведьму: псайкер при непоглощённом уроне проходит W+0 или теряет все поддерживаемые психосилы и не может манифестировать до конца след. Хода."
      })
    }
  },
  "Canticle of Hate": {
    test: [{
      skill: ["charm", "command", "intimidate"],
      char: ["fel", "wp"],
      mod: 10,
      when: "Песнь Ненависти (Литания Ненависти полудействием): +10 к чтению Молитвы, если враг совпадает со специализацией Hatred"
    }]
  },
  "Hymn of Battle": {
    test: [{
      char: ["wp"],
      skill: ["charm"],
      mod: 10,
      when: (a) => `Боевой Гимн (слышимость ${bonus(a, "fel") * 5} м): союзникам +2 к Инициативе и +10 против Страха и Подавления (кап +20 с Молитвами)`
    }]
  },
  "Unbending Law": {
    test: [{
      char: ["wp", "inf"],
      skill: ["scrutiny"],
      mod: 20,
      when: "Несгибаемый Закон (фигуранты Ордера): иммунитет к подкупу, +20 к сопротивлению Давлению/Charm/Deceive/Intimidate; оспаривание чужого Давления через W"
    }],
    reroll: "проваленный тест W против социального или ментального давления (1/сцену)"
  },

  // ── 3. Псайкана (9) ────────────────────────────────────────────────────────
  "Unburdened": {
    psy: {
      unburdened: true,
      note: "Необременённый: выбранная психосила игнорирует штраф к тPR от поддержания (если сама ещё не поддерживается; смена — 8 ч медитации)."
    }
  },
  "Psychic Resurgence": {
    psy: {
      resurgence: true,
      note: "Психическое Возрождение (1 ОБ): до начала следующего Хода игнорирует штрафы к тPR от поддержания психосил."
    }
  },
  "Wound In Reality": {
    psy: {
      woundInReality: true,
      note: "Рана в Реальности (≥3 PR на поддержание): до Cor.b бесплатных поддерживаемых сил (за каждую в Cor.b×2 м: −5 Пси-чутьё, +10 Феномены и Варп-Нестабильность; каждые 3 → Завеса +1)."
    }
  },
  "Psychic Precision": {
    psy: {
      precision: true,
      note: "Психическая Точность: −2 эPR для выбора зоны попадания стрелковой психосилы (−4 эPR для сочленений/глаз)."
    }
  },
  "Warp Whisper": {
    psy: {
      warpWhisper: true,
      note: "Варповый Шёпот: −X эPR → −10×X на Пси-чутьё для засекания (в Безопасном режиме успешное засекание перебрасывается)."
    }
  },
  "Psychic Vampire": {
    psy: {
      vampire: true,
      note: "Психический Вампир (1/Раунд при убийстве душевного силой/пси-оружием): W+0 → вылечить 1d5 Ран или снять всю Усталость (как наркотик, Зависимость 6)."
    },
    test: [{
      char: ["wp"],
      mod: 0,
      when: "Психический Вампир (убийство душевного силой/пси-оружием, 1/Раунд): вылечить 1d5 Ран или снять всю Усталость"
    }]
  },
  "Signature Powers": {
    psy: {
      signaturePowers: true,
      note: "Ключевые Силы (до I.b сил, 1/Раунд): трата 1 ОБ на любой тест выбранной силы (вкл. Феномен/Прорыв/сопротивление) без фактической потери ОБ."
    }
  },
  "Shield of Contempt": {
    test: [{
      char: ["wp"],
      mod: 0,
      when: "Щит Презрения (после ритуала 1 ОБ, до встречных тестов): успех — игнор прямой психосилы и тест W+0 кастера на развеивание; провал — Ярость"
    }]
  },
  "Psychic Collapse": {
    psy: {
      psychicCollapse: true,
      note: "Психический Обвал (полд.): развеять свою поддерживаемую силу на себе/оружии → снять чужую силу на себе или автопобеда против Одержимости (вызывает Феномен)."
    },
    test: [{
      char: ["wp"],
      mod: 0,
      note: "Психический Обвал: сброс своей поддерживаемой силы → снятие чужой психосилы на себе или автопобеда во встречном тесте против Одержимости (немедленный Феномен)."
    }]
  },

  // ── 4. Медик, Геносемя и Механикум (13) ────────────────────────────────────
  "Radical Treatment": {
    test: [{
      skill: ["medicae"],
      mod: -10,
      when: "Радикальное Лечение (Первая Помощь): −10 / −20 / −30 к тесту → +1 / +2 / +3 доп. Ран при успехе"
    }]
  },
  "Councilium": {
    test: [{
      skill: ["medicae"],
      mod: 0,
      note: "Консилиум: удваивает макс. ассистентов для любого лечения (до 4 на Первую Помощь) и даёт пациенту +2 Раны за каждого ассистента."
    }]
  },
  "Fast Stitches": {
    test: [{
      skill: ["medicae"],
      mod: 0,
      note: "Быстрые Стежки: Первая Помощь за Полное действие (с Нартецием на десантнике — Полудействие), I.b для лечения лёгких ран вдвое меньше (окр.▲)."
    }]
  },
  "Restitching": {
    test: [{
      skill: ["medicae"],
      mod: 0,
      note: "Перешивание: позволяет повторить неудачную Первую Помощь, если прошло не более I.b минут (в т.ч. после другого медика)."
    }]
  },
  "But a Scratch": {
    test: [{
      skill: ["medicae"],
      mod: 0,
      note: "Просто Царапина: автоматический успех тестов Первой Помощи для Лёгко раненых пациентов."
    }]
  },
  "Reanimate": {
    test: [{
      skill: ["medicae"],
      mod: 0,
      note: "Реанимировать (1/бой или сцену, 1 ОБ, полн. д.): оживить погибшего ≤ Cor.b Раундов назад до 0 Ран (Оглушён 1 Раунд; не при уничтоженной голове / Варп-оружии)."
    }]
  },
  "Placebo": {
    test: [
      {
        skill: ["medicae"],
        mod: -10,
        when: "Плацебо (комб. с Deceive(I)+0, полд., 1/бой на цель): иммунитет к Усталости, урону в хар-ки и текущим Критам на СУ Раундов"
      },
      {
        skill: ["deceive"],
        mod: 0,
        when: "Плацебо (через I, комб. с Medicae−10): иммунитет к Усталости, урону в хар-ки и текущим Критам на СУ Раундов"
      }
    ]
  },
  "Let It Flow": {
    dmgIn: { letItFlow: true },
    test: [{
      char: ["t"],
      mod: 0,
      note: "Пусть Льётся (Геносемя): смерть от Кровотечения заменяется на 1 Усталость; десантник может сознательно не затягивать Кровотечение Ларраманом."
    }]
  },
  "Hero's Sleep": {
    reroll: "неудачные тесты активации Сус-ан мембраны (порог −(10+T.b) Ран вместо −15)",
    test: [{
      char: ["t"],
      mod: 0,
      note: "Сон Героя (Геносемя): переброс активации Сус-ан мембраны; порог активации расширен до −(10+T.b) Ран вместо −15."
    }]
  },
  "Taste the Soul": {
    test: [{
      char: ["per", "t"],
      mod: (a) => half(charTotal(a, "per")),
      when: (a) => `Испробовать Душу: +${half(charTotal(a, "per"))} (+½ P окр.▲) на тесты использования Омофагеи`
    }]
  },
  "Black Mantle": {
    test: [{
      char: ["t"],
      mod: 0,
      note: "Чёрная Мантия (Геносемя): ощущает радиацию; полудействием усиливает Меланохром (защита от радиации −2 вместо −1, урон в T от радиации −1 до мин. 1)."
    }]
  },
  "Cybernetic Rebirth": {
    dmgIn: { machineMin: 2 },
    test: [{
      char: ["t"],
      mod: 0,
      note: "Кибернетическое Перерождение: даёт Трейт Machine (2) (учтено в derived)."
    }]
  },
  "Cyber-Mantle Calibration": {
    test: [{
      skill: ["techUse"],
      mod: 0,
      note: "Калибровка Кибер-Мантии: +1 к максимуму мехадендритов за взятие (можно брать до I.b раз)."
    }]
  }
};

function _iterTalentItems(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : (Array.isArray(raw.contents) ? raw.contents : [...raw]);
  return arr.filter(i => i?.type === "talent");
}

function _normTalentEn(item) {
  const full = String(item?.name || "");
  let en = full.split(" / ")[0].trim().replace(/[’‘`]/g, "'");
  const pm = en.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  if (pm) en = pm[1].trim();
  return en.toLowerCase();
}

/**
 * Производные бонусы талантов Wave 3 для расчёта derived-статов актора:
 *  • Cybernetic Rebirth         → machine: 2
 *  • Cyber-Mantle Calibration   → mechadendriteLimitBonus: +1 за взятие (до I.b раз)
 *  • Eye of the Gods            → maxWoundsLostPerRound: 10, eyeOfTheGods: true
 *  • And They Shall Know No Fear → atsknf: true
 *  • Hero's Sleep               → herosSleep: true, susanThreshold: -(10 + T.b)
 *  • Let It Flow / Black Mantle / Hellish Resilience / Never Die / Final Push
 */
export function resolveWave3TalentDerived(actor) {
  const talents = _iterTalentItems(actor);
  let machine = 0;
  let cyberMantleRanks = 0;
  let eyeOfTheGods = false;
  let hellishResilience = false;
  let neverDie = false;
  let finalPush = false;
  let atsknf = false;
  let letItFlow = false;
  let herosSleep = false;
  let blackMantle = false;

  for (const item of talents) {
    const en = _normTalentEn(item);
    const full = String(item?.name || "");
    if (en === "cybernetic rebirth" || /Кибернетическ[а-яё]*\s+Перерожден/i.test(full)) {
      machine = Math.max(machine, 2);
    } else if (en === "cyber-mantle calibration" || /Калибровк[а-яё]*\s+Кибер-?Мантии/i.test(full)) {
      cyberMantleRanks += 1;
    } else if (en === "eye of the gods" || /Взор\s+Богов/i.test(full)) {
      eyeOfTheGods = true;
    } else if (en === "hellish resilience" || /Адск[а-яё]*\s+Живучест/i.test(full)) {
      hellishResilience = true;
    } else if (en === "never die" || /Не\s+Умирать/i.test(full)) {
      neverDie = true;
    } else if (en === "final push" || /Последн[а-яё]*\s+Рывок/i.test(full)) {
      finalPush = true;
    } else if (en === "and they shall know no fear" || /И\s+Не\s+Ведают\s+Они\s+Страха/i.test(full)) {
      atsknf = true;
    } else if (en === "let it flow" || /Пусть\s+Ль[ёе]тся/i.test(full)) {
      letItFlow = true;
    } else if (en === "hero's sleep" || /Сон\s+Героя/i.test(full)) {
      herosSleep = true;
    } else if (en === "black mantle" || /Ч[ёе]рн[а-яё]*\s+Манти/i.test(full)) {
      blackMantle = true;
    }
  }

  const ib = bonus(actor, "int");
  const tb = bonus(actor, "t");
  const mechadendriteLimitBonus = cyberMantleRanks > 0
    ? (ib > 0 ? Math.min(cyberMantleRanks, ib) : cyberMantleRanks)
    : 0;

  return {
    machine,
    mechadendriteLimitBonus,
    maxWoundsLostPerRound: eyeOfTheGods ? 10 : 0,
    eyeOfTheGods,
    hellishResilience,
    hellishResilienceSoak: hellishResilience ? corBonus(actor) : 0,
    neverDie,
    finalPush,
    atsknf,
    letItFlow,
    herosSleep,
    susanThreshold: herosSleep ? -(10 + tb) : null,
    blackMantle
  };
}
