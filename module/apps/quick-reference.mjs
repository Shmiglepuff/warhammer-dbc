// module/apps/quick-reference.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Интерактивная шпаргалка правил Warhammer 40k / DoomBC (ApplicationV2).
//  5 каноничных вкладок, живой поиск по всем разделам, кликабельный
//  калькулятор модификаторов и бросок теста в 1 клик с карточкой в чат.
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { esc } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { rollTest, testOpts, testNotes } from "../helpers/test.mjs";
import { _degWord, chatMode, applyChatMode } from "../helpers/utils.mjs";

const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2 ?? class {};

/** 5 каноничных вкладок шпаргалки правил DoomBC / 40k. */
export const QUICK_REF_TABS = Object.freeze([
  { id: "actions", label: "Действия и ОД",              icon: "fa-solid fa-bolt" },
  { id: "combat",  label: "Бой и Модификаторы",         icon: "fa-solid fa-crosshairs" },
  { id: "cover",   label: "Укрытия и Локации",          icon: "fa-solid fa-shield-halved" },
  { id: "fate",    label: "Судьба / Боль / Бесчестие",  icon: "fa-solid fa-skull" },
  { id: "warp",    label: "Варп, Феномены и Страх",     icon: "fa-solid fa-eye" }
]);

const TAB_LABEL_MAP = Object.freeze(Object.fromEntries(QUICK_REF_TABS.map(t => [t.id, t.label])));

/** Каноничные справочные записи DoomBC / 40k. Записи с числовым `mod` кликабельны в калькуляторе. */
export const QUICK_REF_ENTRIES = Object.freeze([
  // ── 1. ДЕЙСТВИЯ И ОД ──────────────────────────────────────────────────────
  { id: "act_budget", tab: "actions", group: "Экономика хода и ОД", badge: "1 Полн. / 2 Полу",
    title: "Структура хода (ОД)",
    summary: "В свой Ход персонаж получает 1 Полное действие ИЛИ 2 Полудействия (2 ОД). Свободные действия не тратят ОД (в разумных пределах ГМ). Базово доступна 1 Реакция в раунд (вне своего хода).",
    tags: "од ход полудействие полное свободное реакция budget action" },
  { id: "act_charge", tab: "actions", group: "Полные действия", badge: "Полное · WS +20", mod: 20,
    title: "Натиск (Charge)",
    summary: "Движение минимум на 4 м по прямой (до SPD×3) + рукопашная атака с бонусом WS +20. Нельзя из положения лёжа или в стойке «Частокол».",
    tags: "charge натиск атака движение рывок" },
  { id: "act_full_def", tab: "actions", group: "Полные действия", badge: "Полное · −20 по вам",
    title: "Полная защита / Защитная стойка",
    summary: "Рукопашные атаки по персонажу получают −20, а персонаж получает +1 Реакцию (только на Избегание рукопашных атак). Нельзя совершать атаки (со щитом — атака Полным действием, без Натиска).",
    tags: "all-out defence defensive полная защита стойка" },
  { id: "act_disengage", tab: "actions", group: "Полные действия", badge: "Полное",
    title: "Уход из ближнего боя (Disengage)",
    summary: "Безопасный выход из зоны контакта с врагом (до Полудвижения) без провокации Свободной атаки. Обычный отход без Disengage даёт каждому врагу в контакте Свободную атаку.",
    tags: "disengage уход отступление бб ближний бой" },
  { id: "act_run", tab: "actions", group: "Полные действия", badge: "Полное · SPD×6",
    title: "Бег (Run)",
    summary: "Перемещение на дистанцию SPD×6 м. До следующего хода стрельба по бегущему −20, но рукопашные атаки по нему +20.",
    tags: "run бег спринт скорость" },
  { id: "act_aim_half", tab: "actions", group: "Полудействия", badge: "Полудействие · +10", mod: 10,
    title: "Прицеливание — Полудействие (Aim)",
    summary: "Даёт +10 к следующему броску атаки (WS/BS) в этом или следующем ходу. С Accurate на одиночном выстреле бонус удваивается (+20); с Eldar Accurate сразу +20.",
    tags: "aim прицеливание точность" },
  { id: "act_aim_full", tab: "actions", group: "Полудействия", badge: "Полное · +20", mod: 20,
    title: "Прицеливание — Полное действие (Full Aim)",
    summary: "Даёт +20 к следующему броску атаки. С Accurate на одиночном выстреле даёт +40 (и +1d10 урона за каждые 2 СУ сверх 1-й, до +2d10).",
    tags: "aim full прицеливание полное снайпер" },
  { id: "act_allout_atk", tab: "actions", group: "Полудействия", badge: "Полудействие · WS +30", mod: 30,
    title: "Полная атака (All-Out Attack)",
    summary: "Рукопашная атака с бонусом WS +30, но атакующий полностью теряет возможность совершать Физические Избегания (Уклонение/Парирование) до следующего хода.",
    tags: "all-out attack полная атака ярость" },
  { id: "act_reload", tab: "actions", group: "Полудействия", badge: "По профилю",
    title: "Перезарядка (Reload)",
    summary: "Замена магазина занимает время из профиля оружия (Полудействие, Полное, 2 Полных и т.д.). Талант Rapid Reload сокращает время вдвое (Полное → Полудействие, Полудействие → Свободное).",
    tags: "reload перезарядка магазин патроны" },
  { id: "act_stand", tab: "actions", group: "Полудействия", badge: "Полудействие",
    title: "Встать (Stand Up)",
    summary: "Подняться из положения Лёжа (Prone) стоит Полудействие. С талантом Leap Up — Свободное действие.",
    tags: "stand up встать лежа prone" },
  { id: "act_free_react", tab: "actions", group: "Свободные действия и Реакции", badge: "Своб. / Реакция",
    title: "Уклонение, Парирование и Свободные",
    summary: "Реакции: Уклонение (Dodge / Ag), Парирование (Parry / WS ± Баланс оружия), Перехват. Свободные: короткая фраза, бросить предмет, переключить режим огня, активировать прицел.",
    tags: "dodge parry reaction free уклонение парирование реакция свободное" },

  // ── 2. БОЙ И МОДИФИКАТОРЫ (все кликабельны в калькуляторе) ────────────────
  { id: "mod_rng_pb", tab: "combat", group: "Дистанции стрельбы", badge: "+30", mod: 30,
    title: "В упор (Point Blank)",
    summary: "Цель на расстоянии ≤ 3 м (включая стрельбу из пистолета в ближнем бою, если не связаны иным правилом).",
    tags: "point blank в упор дистанция стрельба bs" },
  { id: "mod_rng_short", tab: "combat", group: "Дистанции стрельбы", badge: "+10", mod: 10,
    title: "Короткая дистанция (Short)",
    summary: "Расстояние до цели ≤ ½ эффективной дальности оружия (окр. вверх).",
    tags: "short range короткая дистанция стрельба" },
  { id: "mod_rng_combat", tab: "combat", group: "Дистанции стрельбы", badge: "±0", mod: 0,
    title: "Боевая дистанция (Standard)",
    summary: "Расстояние от ½ до 1× эффективной дальности оружия — без модификатора.",
    tags: "standard combat range боевая дистанция" },
  { id: "mod_rng_long", tab: "combat", group: "Дистанции стрельбы", badge: "−10", mod: -10,
    title: "Дальняя дистанция (Long)",
    summary: "Расстояние до 2× эффективной дальности оружия.",
    tags: "long range дальняя дистанция" },
  { id: "mod_rng_extreme", tab: "combat", group: "Дистанции стрельбы", badge: "−30", mod: -30,
    title: "Экстремальная дистанция (Extreme)",
    summary: "Расстояние от 2× до 3× эффективной дальности (с Гиростабилизацией штраф снижается до −10).",
    tags: "extreme range экстремальная дистанция" },

  { id: "mod_rof_single", tab: "combat", group: "Режимы огня (Очереди)", badge: "+10", mod: 10,
    title: "Одиночный выстрел (Single)",
    summary: "Точный одиночный выстрел: BS +10, расход 1 патрон, максимум 1 попадание.",
    tags: "single shot одиночный очередь rof" },
  { id: "mod_rof_semi", tab: "combat", group: "Режимы огня (Очереди)", badge: "±0", mod: 0,
    title: "Короткая очередь (Semi-Auto)",
    summary: "BS +0; +1 доп. попадание за каждые 2 СУ сверх 1-й (в пределах скорострельности Semi).",
    tags: "semi auto короткая очередь rof" },
  { id: "mod_rof_full", tab: "combat", group: "Режимы огня (Очереди)", badge: "−10", mod: -10,
    title: "Длинная очередь (Full-Auto)",
    summary: "BS −10; +1 доп. попадание за каждую 1 СУ сверх 1-й (в пределах скорострельности Full).",
    tags: "full auto длинная автоматическая очередь rof" },
  { id: "mod_rof_supp", tab: "combat", group: "Режимы огня (Очереди)", badge: "−20", mod: -20,
    title: "Огонь на подавление (Suppressing Fire)",
    summary: "BS −20 по сектору 45°: цели проходят тест Подавления (WP −20 или спец. штраф), иначе Подавлены.",
    tags: "suppressing fire подавление очередь" },

  { id: "mod_sz_m3", tab: "combat", group: "Размер цели (Size)", badge: "−30", mod: -30,
    title: "Размер −3 (Крошечный / Miniscule)",
    summary: "Сервочереп, дрон, мелкий фамильяр — крайне трудно попасть.",
    tags: "size размер крошечный miniscule" },
  { id: "mod_sz_m2", tab: "combat", group: "Размер цели (Size)", badge: "−20", mod: -20,
    title: "Размер −2 (Мелкий / Puny)",
    summary: "Гретчин, ребёнок, херувим.",
    tags: "size размер мелкий puny" },
  { id: "mod_sz_m1", tab: "combat", group: "Размер цели (Size)", badge: "−10", mod: -10,
    title: "Размер −1 (Малый / Scrawny)",
    summary: "Ратлинг, худой карлик, небольшое животное.",
    tags: "size размер малый scrawny" },
  { id: "mod_sz_p1", tab: "combat", group: "Размер цели (Size)", badge: "+10", mod: 10,
    title: "Размер +1 (Крупный / Hulking)",
    summary: "Астартес, огрин, орк-ноб. У Астартес гасится чертой Nimble (10) в силовой броне.",
    tags: "size размер крупный hulking астартес" },
  { id: "mod_sz_p2", tab: "combat", group: "Размер цели (Size)", badge: "+20", mod: 20,
    title: "Размер +2 (Огромный / Enormous)",
    summary: "Дредноут, сентинель, демон-принц, малая техника.",
    tags: "size размер огромный enormous дредноут" },
  { id: "mod_sz_p3", tab: "combat", group: "Размер цели (Size)", badge: "+30", mod: 30,
    title: "Размер +3 (Массивный / Massive)",
    summary: "Бронетранспортёр «Носорог», танк «Леман Русс», высший демон.",
    tags: "size размер массивный massive танк" },

  { id: "mod_rev_grip", tab: "combat", group: "Ситуативные и Позиционные", badge: "−10", mod: -10,
    title: "Обратный хват (Об)",
    summary: "WS −10 (кроме Выпада; Финт +10), урон использует ½ S.b (▲), досягаемость −2 (мин. 0).",
    tags: "reverse grip обратный хват об клинок" },
  { id: "mod_outnum_2", tab: "combat", group: "Ситуативные и Позиционные", badge: "+10", mod: 10,
    title: "Окружение / Перевес 2 к 1",
    summary: "Атакующий в ближнем бою имеет численный перевес 2:1 против цели (WS +10).",
    tags: "outnumbering ganging окружение перевес 2к1" },
  { id: "mod_outnum_3", tab: "combat", group: "Ситуативные и Позиционные", badge: "+20", mod: 20,
    title: "Окружение / Перевес 3+ к 1",
    summary: "Атакующий в ближнем бою имеет численный перевес 3:1 и выше против цели (WS +20).",
    tags: "outnumbering ganging окружение перевес 3к1" },
  { id: "mod_prone_melee", tab: "combat", group: "Ситуативные и Позиционные", badge: "+20", mod: 20,
    title: "Цель лежит — атака в ближнем бою",
    summary: "Рукопашная атака по лежащей цели (Prone): WS +20.",
    tags: "prone лежит лежачий бб ближний" },
  { id: "mod_prone_ranged", tab: "combat", group: "Ситуативные и Позиционные", badge: "−20", mod: -20,
    title: "Цель лежит — стрельба (не в упор)",
    summary: "Стрельба по лежащей цели (Prone) вне дистанции В упор: BS −20.",
    tags: "prone лежит стрельба дальний" },
  { id: "mod_prone_self", tab: "combat", group: "Ситуативные и Позиционные", badge: "−20", mod: -20,
    title: "Атакующий сам лежит (Prone)",
    summary: "Персонаж на земле: −20 к WS и Уклонению (Dodge); нельзя совершать Натиск.",
    tags: "prone сам лежит уклонение" },
  { id: "mod_invisible", tab: "combat", group: "Ситуативные и Позиционные", badge: "−30", mod: -30,
    title: "Невидимость / Полная тьма",
    summary: "Невидимая цель или полная тьма: −30 к стрельбе (BS) и −20 к ББ (если цель не обнаружена иными чувствами).",
    tags: "invisible darkness невидимость тьма слепота" },
  { id: "mod_pinned", tab: "combat", group: "Ситуативные и Позиционные", badge: "−20", mod: -20,
    title: "Подавление (Pinned)",
    summary: "Подавленный огнём персонаж получает −20 к стрельбе (BS) и не может добровольно покидать укрытие.",
    tags: "pinned подавление огонь" },
  { id: "mod_into_melee", tab: "combat", group: "Ситуативные и Позиционные", badge: "−20", mod: -20,
    title: "Стрельба в ближний бой",
    summary: "Выстрел по цели, связанной рукопашной схваткой с союзником: BS −20 (при промахе риск попасть в союзника).",
    tags: "into melee стрельба в ближний бой" },
  { id: "mod_called_head", tab: "combat", group: "Ситуативные и Позиционные", badge: "−20", mod: -20,
    title: "Избирательная атака (Голова / Рука)",
    summary: "Прицельный удар в конкретную зону: Торс −10, Нога −15, Рука/Голова −20, Сочленение −40, Глаз −50.",
    tags: "called shot избирательная прицельный голова" },
  { id: "mod_stunned", tab: "combat", group: "Ситуативные и Позиционные", badge: "+20", mod: 20,
    title: "Цель Оглушена (Stunned)",
    summary: "Атаки по Оглушённой цели получают +20; цель теряет Nimble и не может совершать действия.",
    tags: "stunned оглушен оглушена" },
  { id: "mod_surprise", tab: "combat", group: "Ситуативные и Позиционные", badge: "+30", mod: 30,
    title: "Цель Врасплох / Скрытая атака",
    summary: "Атака по цели, не ожидающей удара: +30, цель не может Уклоняться/Парировать (Мир смерти игнорирует +30).",
    tags: "surprise врасплох засада скрытая" },
  { id: "mod_fatigue", tab: "combat", group: "Ситуативные и Позиционные", badge: "−10", mod: -10,
    title: "Усталость / Перевес",
    summary: "Наличие уровней Усталости (или перегрузка сверх макс. веса): −10 на тесты (кроме T/Inf/Cor для Усталости).",
    tags: "fatigue encumbrance усталость перевес" },

  // ── 3. УКРЫТИЯ И ЛОКАЦИИ ──────────────────────────────────────────────────
  { id: "loc_rule", tab: "cover", group: "Таблица локаций попаданий (перевёрнутый d100)", badge: "Переворот",
    title: "Как определить локацию попадания",
    summary: "Поменяйте местами десятки и единицы броска попадания d100 (например, бросок 27 → 72 → Правая нога; 04 → 40 → Торс; 10 → 01 → Голова; 00/100 → 100 → Левая нога).",
    tags: "hit location перевернутый d100 локация попадание" },
  { id: "loc_head", tab: "cover", group: "Таблица локаций попаданий (перевёрнутый d100)", badge: "01–10",
    title: "Голова (Head)",
    summary: "10% вероятность. Уязвима к критическим травмам чувств и мозга; при снятом шлеме AP головы = 0.",
    tags: "head голова 01-10" },
  { id: "loc_rarm", tab: "cover", group: "Таблица локаций попаданий (перевёрнутый d100)", badge: "11–20",
    title: "Правая рука (Right Arm)",
    summary: "10% вероятность. Критические эффекты могут выбить оружие или лишить функции руки.",
    tags: "right arm правая рука 11-20" },
  { id: "loc_larm", tab: "cover", group: "Таблица локаций попаданий (перевёрнутый d100)", badge: "21–30",
    title: "Левая рука (Left Arm)",
    summary: "10% вероятность. Часто прикрывается ручным щитом (если экипирован).",
    tags: "left arm левая рука 21-30" },
  { id: "loc_body", tab: "cover", group: "Таблица локаций попаданий (перевёрнутый d100)", badge: "31–70",
    title: "Торс / Корпус (Body)",
    summary: "40% вероятность — самая частая зона попадания.",
    tags: "body torso торс корпус 31-70" },
  { id: "loc_rleg", tab: "cover", group: "Таблица локаций попаданий (перевёрнутый d100)", badge: "71–85",
    title: "Правая нога (Right Leg)",
    summary: "15% вероятность. Криты снижают скорость и могут сбить с ног.",
    tags: "right leg правая нога 71-85" },
  { id: "loc_lleg", tab: "cover", group: "Таблица локаций попаданий (перевёрнутый d100)", badge: "86–00",
    title: "Левая нога (Left Leg)",
    summary: "15% вероятность (включает результат 100 / 00).",
    tags: "left leg левая нога 86-00 86-100" },

  { id: "cov_wood_light", tab: "cover", group: "Укрытия (Броня AP)", badge: "AP 4",
    title: "Лёгкое дерево, стекло, тонкая фанера",
    summary: "Мебель, деревянные двери, бочки, густые ветви. Быстро разрушается очередями.",
    tags: "cover укрытие дерево стекло ap 4" },
  { id: "cov_wood_heavy", tab: "cover", group: "Укрытия (Броня AP)", badge: "AP 8",
    title: "Толстое дерево, мешки с песком, земляной вал",
    summary: "Полевые брустверы, прочные ящики с грузом, баррикады из досок и мешков.",
    tags: "cover укрытие мешки песок бруствер ap 8" },
  { id: "cov_stone", tab: "cover", group: "Укрытия (Броня AP)", badge: "AP 12–16",
    title: "Кирпич, камень (AP 12) · Пласкрит / Бетон (AP 16)",
    summary: "Городские стены, статуи, руины улья, армированный имперский пласкрит.",
    tags: "cover укрытие камень кирпич пласкрит бетон ap 12 16" },
  { id: "cov_plasteel", tab: "cover", group: "Укрытия (Броня AP)", badge: "AP 24",
    title: "Пласталь, переборки корабля, бронеплиты",
    summary: "Палубные переборки, тяжёлые станки мануфакторума, корпуса лёгкой бронетехники.",
    tags: "cover укрытие пласталь металл корабль ap 24" },
  { id: "cov_adamantium", tab: "cover", group: "Укрытия (Броня AP)", badge: "AP 32+",
    title: "Адамантий, бронестворки бункеров",
    summary: "Шлюзы крепостей, тяжёлые бастионы и танковая броня — пробивается лишь мельтой, лазпушками и тяжёлым оружием.",
    tags: "cover укрытие адамантий бункер ap 32" },
  { id: "cov_damage", tab: "cover", group: "Повреждение укрытий", badge: "−1 AP / поп.",
    title: "Разрушение укрытия под огнём",
    summary: "Если попадание приходится в прикрытую локацию, AP укрытия складывается с бронёй цели (и снижается Пробитием Pen). Если итоговый урон превышает AP укрытия, укрытие теряет 1 AP (или 1d5 при взрывах/мельте).",
    tags: "cover damage повреждение разрушение укрытия pen" },

  // ── 4. СУДЬБА / БОЛЬ / БЕСЧЕСТИЕ / МЁРТВОЕ МОГУЩЕСТВО ─────────────────────
  { id: "fate_spend", tab: "fate", group: "Очки Судьбы (Лоялисты / Ренегаты / Аэльдари)", badge: "1 ОС",
    title: "Базовые траты Очка Судьбы",
    summary: "• Перебросить проваленный тест (1 раз на тест).\n• Усиление: +10 к тесту (до броска).\n• Успех: +1 Степень Успеха к успешному тесту.\n• Второе Дыхание: немедленно снять всю Усталость.\n• Исцеление: восстановить 1d5 Ран (сначала снимает крит-раны; у лоялистов на Inf 40 → 1d5+1 + снятие крита, Inf 65 → 1d10 + снятие крита).\n• Скорость: заменить куб Инициативы на 10.\n• Приход в себя: снять Оглушение / Ступор / Шок.\n• Пробуждение: очнуться в начале следующего хода.",
    tags: "fate очки судьбы траты переброс усиление исцеление второе дыхание" },
  { id: "fate_burn", tab: "fate", group: "Очки Судьбы (Лоялисты / Ренегаты / Аэльдари)", badge: "−1 макс. ОС",
    title: "Сжигание Очка Судьбы (Burn Fate)",
    summary: "Навсегда уменьшает максимум Очков Судьбы на 1, чтобы чудом пережить верную смерть, избежать смертельного крита или совершить невозможное (по решению ГМ). В нуль-поле и ауре Парии трата и сжигание ОС запрещены.",
    tags: "burn fate сжигание судьбы смерть спасение нуль-поле" },
  { id: "infamy_tiers", tab: "fate", group: "Очки Бесчестия Хаоса (ОБ)", badge: "Cor 0 / 20 / 60",
    title: "Ступени Очков Бесчестия по Порче",
    summary: "• Cor 0+: Усиление (+10), Переброс, Прилив Сил (снять Усталость), Исцеление (1d5 Ран).\n• Cor 20+: +1 Успех (у Тзинча с Cor 0, с Cor 20 → 1d5 СУ), Усмирение Варпа (переброс Феноменов/Прорывов), Исцеление (снять крит + 1d5+1).\n• Cor 60+: Инициатива +10 / куб = 10, Приход в себя (снять Оглушение/Шок), Исцеление (снять крит + 1d10). Покровитель Бога даёт особую трату и ограничение.",
    tags: "infamy бесчестие хаос порча cor кхорн тзинч нургл слаанеш" },
  { id: "pain_points", tab: "fate", group: "Очки Боли Друкхари («Через Боль»)", badge: "1 / 2 / 3 / 4",
    title: "Накопление и траты Очков Боли",
    summary: "Реакцией впитывает страдания/смерть в радиусе P.b м (+1 Боль, макс. W.b). Работают в нуль-поле! 1 Боль/день вне Паутины против Голодной Суки (иначе +1d5 Cor). Гасят Выжигание Души (3 урона за 1 Боль).\nЦена способностей = строка Cor: Cor 0 → 1, Cor 20 → 2, Cor 40 → 3, Cor 60+ → 4 Боли. Запрещены «Усиление», «+1 Успех» и переброс Длительных тестов.",
    tags: "pain points очки боли друкхари через боль комморраг" },
  { id: "dead_might", tab: "fate", group: "Мёртвое Могущество Иннари («Сила Душ»)", badge: "Макс. W.b×3",
    title: "Сила Душ и траты Мёртвого Могущества",
    summary: "Когда Иннари убивает или кто-то умирает в 10 м — тест W+20: при успехе +1 Мёртвое Могущество (макс. W.b×3).\nТратится как Очки Бесчестия по строке Cor (1 / 2 / 3 / 4 ММ) БЕЗ запретов Друкхари (доступны и Усиление, и +1 Успех), но имеет мистическую природу и подавляется нуль-полями.",
    tags: "dead might мертвое могущество иннари сила душ иннеад" },

  // ── 5. ВАРП, ФЕНОМЕНЫ И СТРАХ ─────────────────────────────────────────────
  { id: "warp_fettered", tab: "warp", group: "Режимы манифестации псайкера", badge: "½ mPR (▲)",
    title: "Скованный / Безопасный (Fettered)",
    summary: "Эффективный пси-рейтинг эPR = ½ mPR (окр. вверх). Психические Феномены и Варп-Прорывы НЕ вызываются.",
    tags: "fettered safe скованный безопасный псайкер pr" },
  { id: "warp_unfettered", tab: "warp", group: "Режимы манифестации псайкера", badge: "mPR · дубль",
    title: "Свободный / Обычный (Unfettered)",
    summary: "Полная мощь: эPR = mPR. Феномен вызывается при любом дубле на успешном психотесте (11, 22…) или натуральном 99. Несвязанные и Демонические псайкеры получают +10 к броску Феноменов.",
    tags: "unfettered normal свободный обычный феномен дубль псайкер" },
  { id: "warp_push", tab: "warp", group: "Режимы манифестации псайкера", badge: "mPR+бонус · ВСЕГДА",
    title: "Прорыв / Усиленный (Push)",
    summary: "Сверхлимитная мощь ценой обязательного Феномена (75+ на таблице → Варп-Прорыв!):\n• Связанный: +3 эPR (+10 к Феномену).\n• Несвязанный: +1..+5 эPR (+5 к Феномену за пункт).\n• Демонический: +1..+4 эPR (+10 за пункт).\n• Древнее Мастерство (Аэльдари): +1..+4 эPR (+15 за пункт).",
    tags: "push усиленный прорыв варп perils phenomena псайкер" },

  { id: "fear_1", tab: "warp", group: "Таблица уровней Страха (тест WP)", badge: "Важн. +10 / Об. +0", mod: 10,
    title: "Страх 1 (Тревожный / Disturbing)",
    summary: "Важные персонажи (игроки): WP +10; Обычные NPC: WP +0. Автоматический успех при Влиянии (Inf) ≥ 20.",
    tags: "fear 1 страх 1 wp воля" },
  { id: "fear_2", tab: "warp", group: "Таблица уровней Страха (тест WP)", badge: "Важн. +0 / Об. −10", mod: 0,
    title: "Страх 2 (Пугающий / Frightening)",
    summary: "Важные персонажи: WP +0; Обычные NPC: WP −10. Автоматический успех при Inf ≥ 40.",
    tags: "fear 2 страх 2 wp воля" },
  { id: "fear_3", tab: "warp", group: "Таблица уровней Страха (тест WP)", badge: "Важн. −10 / Об. −20", mod: -10,
    title: "Страх 3 (Ужасающий / Horrifying)",
    summary: "Важные персонажи: WP −10; Обычные NPC: WP −20. Автоматический успех при Inf ≥ 60.",
    tags: "fear 3 страх 3 wp воля" },
  { id: "fear_4", tab: "warp", group: "Таблица уровней Страха (тест WP)", badge: "Важн. −20 / Об. −30", mod: -20,
    title: "Страх 4 (Невыразимый / Terrifying)",
    summary: "Важные персонажи: WP −20; Обычные NPC: WP −30. Автоматический успех при Inf ≥ 80.",
    tags: "fear 4 страх 4 wp воля демон" },

  { id: "warp_shock", tab: "warp", group: "Шок, Безумие и Порча", badge: "d100 + 10×(СП−1)",
    title: "Таблица Шока (при провале Страха)",
    summary: "Бросок 1d100 + 10 за каждую Степень Провала сверх 1-й:\n• 01–20: Ошеломлён (1 Полудействие в след. ход).\n• 21–40: Дрожь (−10 на тесты кроме T до выхода).\n• 41–60: Пятится (−10, не приближается).\n• 61–80: Замер от ужаса (не действует, −10).\n• 81–100: Паническое бегство.\n• 101–120: Без сознания 1d5 раундов.\n• 121+: Безумный хохот / Кататония / Сердечный приступ (171+).",
    tags: "shock шок страх паника кататония" },
  { id: "warp_insanity", tab: "warp", group: "Шок, Безумие и Порча", badge: "Пороги 10..100",
    title: "Безумие (Insanity) и Ментальная Травма",
    summary: "При пересечении десятков Безумия (или сильной травме) — тест WP на Ментальную Травму / Расстройство (1d100 + 10×(СП−1)). Достижение 100 Безумия окончательно ломает рассудок персонажа.",
    tags: "insanity безумие травма расстройство" },
  { id: "warp_corruption", tab: "warp", group: "Шок, Безумие и Порча", badge: "20/40/60/80/100",
    title: "Порча (Corruption) и Мутации",
    summary: "Пересечение порогов 20 / 40 / 60 / 80 проверяет сопротивление Порче (тест T/WP → Дар Богов или Мутация). У Хаоситов открывает ступени Очков Бесчестия. На 100 Порчи смертный превращается в Отродье Хаоса (или Возносится).",
    tags: "corruption порча мутация дары хаос отродье" }
]);

const ENTRY_BY_ID = Object.freeze(Object.fromEntries(QUICK_REF_ENTRIES.map(e => [e.id, e])));

const ROLL_TARGETS = Object.freeze([
  ...Object.entries(CHARACTERISTICS).map(([key, c]) => ({
    key: `char:${key}`,
    kind: "char",
    charKey: key,
    label: `${c.abbr} · ${c.label}`
  })),
  ...["dodge", "parry", "awareness", "stealth", "athletics", "acrobatics", "medicae", "techUse", "psyniscience", "scrutiny", "intimidate", "charm", "command", "deceive"]
    .filter(k => SKILLS_DEF[k])
    .map(k => ({
      key: `skill:${k}`,
      kind: "skill",
      skillKey: k,
      charKey: SKILLS_DEF[k].char,
      label: `Навык: ${SKILLS_DEF[k].label} (${CHARACTERISTICS[SKILLS_DEF[k].char]?.abbr || ""})`
    }))
]);

/**
 * Чистый подсчёт суммарного модификатора по выбранным ключам записей и ручной правке.
 * Безопасно дедуплицирует ключи и игнорирует неизвестные / нечисловые записи.
 * @param {Iterable<string>} selectedKeys
 * @param {number} [customMod=0]
 * @returns {number}
 */
export function computeQuickModifierTotal(selectedKeys = [], customMod = 0) {
  const uniq = new Set(Array.isArray(selectedKeys) ? selectedKeys : (selectedKeys ? [...selectedKeys] : []));
  let sum = 0;
  for (const id of uniq) {
    const entry = ENTRY_BY_ID[id];
    if (entry && typeof entry.mod === "number" && Number.isFinite(entry.mod)) {
      sum += entry.mod;
    }
  }
  const extra = Number(customMod);
  if (Number.isFinite(extra)) {
    sum += Math.max(-200, Math.min(200, Math.trunc(extra)));
  }
  return sum;
}

function _fmtSigned(n) {
  const v = Number(n) || 0;
  if (v > 0) return `+${v}`;
  if (v < 0) return `−${Math.abs(v)}`;
  return "±0";
}

function _activeActor() {
  const controlled = globalThis.canvas?.tokens?.controlled;
  if (Array.isArray(controlled) && controlled.length > 0 && controlled[0]?.actor) {
    return controlled[0].actor;
  }
  return globalThis.game?.user?.character || null;
}

function _resolveBaseForTarget(actor, targetKey) {
  const spec = ROLL_TARGETS.find(t => t.key === targetKey) || ROLL_TARGETS[0];
  if (!actor) return { spec, base: 30, charKey: spec.charKey, detail: "база 30 (нет актёра)" };
  const chars = actor.system?.characteristics || {};
  if (spec.kind === "char") {
    const c = chars[spec.charKey];
    const base = Number(c?.total ?? c?.base ?? 30) || 0;
    return { spec, base, charKey: spec.charKey, detail: `${CHARACTERISTICS[spec.charKey]?.abbr || spec.charKey} ${base}` };
  }
  const sk = actor.system?.skills?.[spec.skillKey];
  const charTotal = Number(chars[spec.charKey]?.total ?? chars[spec.charKey]?.base ?? 30) || 0;
  const rankBonus = SKILL_RANKS[sk?.rank]?.bonus ?? -20;
  const base = Number.isFinite(Number(sk?.total)) ? Number(sk.total) : (charTotal + rankBonus);
  return { spec, base, charKey: spec.charKey, detail: `${SKILLS_DEF[spec.skillKey]?.label || spec.skillKey} ${base}` };
}

export class QuickReferenceApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "wh-quick-reference",
    classes: ["warhammer-dbc", "wh-quick-ref"],
    window: {
      title: "Шпаргалка правил 40k · Warhammer DBC",
      icon: "fa-solid fa-book-open",
      resizable: true
    },
    position: {
      width: 920,
      height: 680
    }
  };

  constructor(options = {}) {
    super(options);
    const validTabs = new Set(QUICK_REF_TABS.map(t => t.id));
    this._activeTab = validTabs.has(options.tab) ? options.tab : "actions";
    this._search = "";
    this._selectedMods = new Set();
    this._customMod = 0;
    this._rollTarget = "char:ws";
    this._rollMode = "normal"; // "normal" | "adv" | "dis"
  }

  setTab(tab) {
    if (QUICK_REF_TABS.some(t => t.id === tab)) {
      this._activeTab = tab;
    }
  }

  async _renderHTML() {
    await ensureStyle("quick-ref");

    const q = this._search.trim().toLowerCase();
    const isSearching = Boolean(q);
    const entries = isSearching
      ? QUICK_REF_ENTRIES.filter(e =>
          `${e.title} ${e.summary} ${e.group} ${e.badge} ${e.tags || ""}`.toLowerCase().includes(q)
        )
      : QUICK_REF_ENTRIES.filter(e => e.tab === this._activeTab);

    // Группировка по секциям
    const groups = new Map();
    for (const e of entries) {
      const grpKey = isSearching ? `${TAB_LABEL_MAP[e.tab] || e.tab} · ${e.group}` : e.group;
      if (!groups.has(grpKey)) groups.set(grpKey, []);
      groups.get(grpKey).push(e);
    }

    const tabsHtml = QUICK_REF_TABS.map(t => {
      const active = !isSearching && t.id === this._activeTab;
      return `<button type="button" class="whqr-tab ${active ? "is-active" : ""}" data-tab="${esc(t.id)}" aria-selected="${active ? "true" : "false"}">
        <i class="${esc(t.icon)}" aria-hidden="true"></i>
        <span>${esc(t.label)}</span>
      </button>`;
    }).join("");

    let bodyHtml = "";
    if (!entries.length) {
      bodyHtml = `<div class="whqr-empty">
        <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
        <p>По запросу «${esc(this._search)}» правил не найдено.</p>
        <button type="button" class="whqr-btn" data-act="clear-search">Сбросить поиск</button>
      </div>`;
    } else {
      const secHtml = [];
      for (const [grpTitle, items] of groups.entries()) {
        const cards = items.map(e => {
          const isMod = typeof e.mod === "number";
          const picked = isMod && this._selectedMods.has(e.id);
          const tone = isMod ? (e.mod > 0 ? "is-pos" : e.mod < 0 ? "is-neg" : "is-zero") : "";
          const badgeHtml = `<span class="whqr-badge ${tone}">${esc(e.badge)}</span>`;
          if (isMod) {
            return `<button type="button" class="whqr-card is-clickable ${picked ? "is-picked" : ""}" data-toggle-mod="${esc(e.id)}" aria-pressed="${picked ? "true" : "false"}">
              <div class="whqr-card-head">
                <span class="whqr-check"><i class="fa-solid ${picked ? "fa-square-check" : "fa-square"}" aria-hidden="true"></i></span>
                <strong class="whqr-card-title">${esc(e.title)}</strong>
                ${badgeHtml}
              </div>
              <p class="whqr-card-text">${esc(e.summary).replace(/\n/g, "<br/>")}</p>
            </button>`;
          }
          return `<article class="whqr-card">
            <div class="whqr-card-head">
              <strong class="whqr-card-title">${esc(e.title)}</strong>
              ${badgeHtml}
            </div>
            <p class="whqr-card-text">${esc(e.summary).replace(/\n/g, "<br/>")}</p>
          </article>`;
        }).join("");
        secHtml.push(`<section class="whqr-section">
          <h3 class="whqr-sec-title">${esc(grpTitle)}</h3>
          <div class="whqr-grid">${cards}</div>
        </section>`);
      }
      bodyHtml = secHtml.join("");
    }

    const totalMod = computeQuickModifierTotal(this._selectedMods, this._customMod);
    const totalTone = totalMod > 0 ? "is-pos" : totalMod < 0 ? "is-neg" : "is-zero";
    const actor = _activeActor();
    const { base } = _resolveBaseForTarget(actor, this._rollTarget);
    const previewThr = base + totalMod;

    const pickedPills = [...this._selectedMods]
      .map(id => ENTRY_BY_ID[id])
      .filter(Boolean)
      .map(e => `<button type="button" class="whqr-chip" data-remove-mod="${esc(e.id)}" title="Убрать модификатор">
        <span>${esc(e.title)} (${esc(_fmtSigned(e.mod))})</span>
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>`).join("");

    const targetOpts = ROLL_TARGETS.map(t =>
      `<option value="${esc(t.key)}"${t.key === this._rollTarget ? " selected" : ""}>${esc(t.label)}</option>`
    ).join("");

    return `<div class="whqr-shell">
      <header class="whqr-topbar">
        <div class="whqr-title">
          <i class="fa-solid fa-book-open" aria-hidden="true"></i>
          <div>
            <h2>Шпаргалка правил 40k</h2>
            <span>DoomBC · Быстрые таблицы, модификаторы и бросок в 1 клик</span>
          </div>
        </div>
        <div class="whqr-search-wrap">
          <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          <input type="search" class="whqr-search" value="${esc(this._search)}" placeholder="Поиск по всем 5 разделам (натиск, укрытие, страх, push…)"/>
          ${this._search ? `<button type="button" class="whqr-clear-x" data-act="clear-search" aria-label="Очистить"><i class="fa-solid fa-xmark"></i></button>` : ""}
        </div>
      </header>

      <nav class="whqr-tabs" role="tablist" aria-label="Разделы шпаргалки">${tabsHtml}</nav>

      <main class="whqr-scroll">${bodyHtml}</main>

      <footer class="whqr-calc">
        <div class="whqr-calc-top">
          <div class="whqr-calc-summary">
            <span class="whqr-calc-lbl">Калькулятор модификатора:</span>
            <span class="whqr-total ${totalTone}">Итого: ${esc(_fmtSigned(totalMod))}</span>
            <label class="whqr-custom-wrap" title="Дополнительная ручная правка">
              <span>Свой ±</span>
              <input type="number" class="whqr-custom-input" min="-200" max="200" step="5" value="${esc(this._customMod)}"/>
            </label>
            ${(this._selectedMods.size > 0 || this._customMod !== 0)
              ? `<button type="button" class="whqr-btn whqr-reset-btn" data-act="reset-mods"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Сброс</button>`
              : ""}
          </div>
          <div class="whqr-chips">${pickedPills || `<span class="whqr-chips-hint">Нажмите на любую карточку модификатора во вкладке «Бой и Модификаторы», чтобы сложить их.</span>`}</div>
        </div>

        <div class="whqr-roll-bar">
          <span class="whqr-actor-tag" title="${actor ? esc(`Активный персонаж: ${actor.name}`) : "Выделите токен или выберите персонажа в профиле"}">
            <i class="fa-solid fa-user" aria-hidden="true"></i>
            ${actor ? esc(actor.name) : "Нет актёра (база 30)"}
          </span>
          <select class="whqr-select" data-act="roll-target" aria-label="Тестируемая характеристика или навык">${targetOpts}</select>
          <div class="whqr-mode-seg" role="group" aria-label="Режим броска">
            <button type="button" class="whqr-mode-btn ${this._rollMode === "dis" ? "is-on" : ""}" data-roll-mode="dis" title="Помеха (два d100, худший)">Помеха</button>
            <button type="button" class="whqr-mode-btn ${this._rollMode === "normal" ? "is-on" : ""}" data-roll-mode="normal">Обычн.</button>
            <button type="button" class="whqr-mode-btn ${this._rollMode === "adv" ? "is-on" : ""}" data-roll-mode="adv" title="Преимущество (два d100, лучший)">Преим.</button>
          </div>
          <button type="button" class="whqr-roll-btn" data-act="roll-quick-test">
            <i class="fa-solid fa-dice-d20" aria-hidden="true"></i>
            Бросить тест с модификатором (Предел ${previewThr})
          </button>
        </div>
      </footer>
    </div>`;
  }

  _replaceHTML(html, content) {
    const prevScroll = content.querySelector(".whqr-scroll")?.scrollTop || 0;
    const activeEl = document.activeElement;
    const wasSearch = activeEl instanceof HTMLInputElement && activeEl.classList.contains("whqr-search");
    const selStart = wasSearch ? activeEl.selectionStart : null;
    const selEnd = wasSearch ? activeEl.selectionEnd : null;

    content.innerHTML = html;

    const nextScroll = content.querySelector(".whqr-scroll");
    if (nextScroll && prevScroll > 0) nextScroll.scrollTop = prevScroll;
    if (wasSearch) {
      const nextSearch = content.querySelector(".whqr-search");
      if (nextSearch instanceof HTMLInputElement) {
        nextSearch.focus({ preventScroll: true });
        if (selStart != null && selEnd != null) {
          try { nextSearch.setSelectionRange(selStart, selEnd); } catch { /* ignore */ }
        }
      }
    }
  }

  _onRender() {
    const el = this.element;
    if (!el) return;

    el.querySelectorAll("[data-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        this._activeTab = btn.dataset.tab;
        this._search = "";
        const sc = el.querySelector(".whqr-scroll");
        if (sc) sc.scrollTop = 0;
        this.render();
      });
    });

    el.querySelector(".whqr-search")?.addEventListener("input", ev => {
      this._search = ev.currentTarget.value;
      this.render();
    });

    el.querySelectorAll('[data-act="clear-search"]').forEach(btn => {
      btn.addEventListener("click", () => {
        this._search = "";
        this.render();
      });
    });

    el.querySelectorAll("[data-toggle-mod]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.toggleMod;
        if (this._selectedMods.has(id)) this._selectedMods.delete(id);
        else this._selectedMods.add(id);
        this.render();
      });
    });

    el.querySelectorAll("[data-remove-mod]").forEach(btn => {
      btn.addEventListener("click", () => {
        this._selectedMods.delete(btn.dataset.removeMod);
        this.render();
      });
    });

    el.querySelector(".whqr-custom-input")?.addEventListener("change", ev => {
      const n = Number(ev.currentTarget.value);
      this._customMod = Number.isFinite(n) ? Math.max(-200, Math.min(200, Math.trunc(n))) : 0;
      this.render();
    });

    el.querySelector('[data-act="reset-mods"]')?.addEventListener("click", () => {
      this._selectedMods.clear();
      this._customMod = 0;
      this.render();
    });

    el.querySelector('[data-act="roll-target"]')?.addEventListener("change", ev => {
      this._rollTarget = ev.currentTarget.value;
      this.render();
    });

    el.querySelectorAll("[data-roll-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        this._rollMode = btn.dataset.rollMode;
        this.render();
      });
    });

    el.querySelector('[data-act="roll-quick-test"]')?.addEventListener("click", () => this._rollQuickTest());
  }

  async _rollQuickTest() {
    const actor = _activeActor();
    if (!actor) {
      globalThis.ui?.notifications?.warn("Выделите токен на сцене или назначьте своего персонажа, чтобы бросить тест.");
      return;
    }

    const totalMod = computeQuickModifierTotal(this._selectedMods, this._customMod);
    const { spec, base, charKey, detail } = _resolveBaseForTarget(actor, this._rollTarget);
    const threshold = base + totalMod;
    const opts = { ...testOpts(actor, charKey), mode: this._rollMode };
    const res = await rollTest(threshold, opts);

    const modParts = [...this._selectedMods]
      .map(id => ENTRY_BY_ID[id])
      .filter(Boolean)
      .map(e => `${e.title} (${_fmtSigned(e.mod)})`);
    if (this._customMod) modParts.push(`Своя правка (${_fmtSigned(this._customMod)})`);

    const outcomeCls = res.success ? "roll-success" : "roll-failure";
    const outcomeWord = res.success ? "Успех" : "Провал";
    const modSummary = modParts.length
      ? `<div class="roll-threshold" style="font-size:0.86em;">Модификаторы: ${esc(modParts.join(" · "))}</div>`
      : "";

    const content = `<div class="wh-roll-result">
      <div class="roll-header">${esc(spec.label)} — ${esc(actor.name)}</div>
      <div class="roll-threshold">База: <b>${esc(detail)}</b> · Модификатор: <b>${esc(_fmtSigned(totalMod))}</b> · Предел: <b>${threshold}</b></div>
      ${modSummary}
      <div class="roll-dice">Бросок d100: <b>${res.roll.total}</b></div>
      <div class="roll-outcome"><span class="${outcomeCls}">${outcomeWord} — ${res.deg} ${esc(_degWord(res.deg))}</span></div>
      ${testNotes(res)}
    </div>`;

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content,
      rolls: res.rolls,
      sound: globalThis.CONFIG?.sounds?.dice
    }, chatMode()));
  }
}

/** Открыть окно «Шпаргалка правил 40k» (singleton) на указанной вкладке. */
export function openQuickReference(initialTab = "actions") {
  const existing = globalThis.foundry?.applications?.instances?.get?.("wh-quick-reference");
  if (existing instanceof QuickReferenceApp) {
    if (initialTab) existing.setTab(initialTab);
    existing.render({ force: true });
    existing.bringToFront?.();
    return existing;
  }
  const app = new QuickReferenceApp({ tab: initialTab });
  app.render({ force: true });
  return app;
}
