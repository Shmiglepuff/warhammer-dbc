// module/constants/bestiary-portraits.mjs
// Умный маппер портретов и круглых VTT-токенов для всех 3200+ записей Бестиария.
// Каждый профиль получает пару { img (квадратный портрет), token (круглый VTT-токен в рамке фракции) }
// без единого placeholder mystery-man.svg.

const BASE = "systems/warhammer-dbc/assets/bestiary";
// Сиблинг-фоллбеки для 15 архетипов (пока квота генерации не сбросится),
// чтобы на диске 100% URL вели на реальные .webp без единого 404.
const ART_FALLBACK = {
  tyr_warrior: "tyr_tyrant",
  gsc_magus: "gsc_acolyte",
  gsc_patriarch: "tyr_genestealer",
  ael_aspect_heavy: "ael_aspect_melee",
  ork_warboss: "ork_nob",
  tau_firewarrior: "tau_battlesuit",
  nec_overlord: "nec_warrior",
  nec_destroyer: "nec_warrior",
  vot_grimnyr: "vot_hearthguard",
  beast_dragon: "beast_raptor",
  beast_drukhari: "dae_fleshhound",
  beast_ambull: "tyr_carnifex",
  beast_hrud: "dru_haemonculus",
  beast_enslaver: "tyr_zoanthrope",
  beast_jokaero: "imp_techpriest"
};
const resolveKey = (k) => ART_FALLBACK[k] || k;
const P = (k) => `${BASE}/portraits/${resolveKey(k)}.webp`;
const T = (k) => `${BASE}/tokens/${resolveKey(k)}.webp`;
const TH = (k) => `${BASE}/thumbs/${resolveKey(k)}.webp`;

export const BESTIARY_ART_KEYS = [
  // Batch 1 — Империум (база)
  "imp_guardsman", "imp_kasrkin", "imp_commissar", "imp_arbites", "imp_cybermastiff",
  "imp_servitor", "imp_techpriest", "imp_skitarii", "imp_civilian", "imp_ogryn", "imp_ratling",
  // Batch 2 — Империум (элита) и Космодесант
  "imp_inquisitor", "imp_psyker", "imp_navigator", "imp_sister", "imp_repentia", "imp_silence",
  "imp_assassin", "imp_custodes", "sm_tactical", "sm_terminator", "sm_librarian",
  // Batch 3 — Космодесант Хаоса, Повелители Ночи, Еретики и Подулей
  "csm_marine", "csm_raptor", "csm_terminator", "csm_sorcerer", "csm_berzerker", "csm_noise",
  "csm_apostle", "csm_helbrute", "nl_marine", "chaos_cultist", "ganger_underhive",
  // Batch 4 — Демоны Варпа и Нурглиты
  "dae_bloodletter", "dae_bloodthirster", "dae_fleshhound", "dae_plaguebearer", "dae_guo",
  "dae_plaguemarine", "dae_horror", "dae_loc", "dae_daemonette", "dae_kos", "dae_spawn",
  // Batch 5 — Тираниды и Культ Генокрадов
  "tyr_gaunt", "tyr_genestealer", "tyr_warrior", "tyr_lictor", "tyr_zoanthrope",
  "tyr_carnifex", "tyr_tyrant", "gsc_neophyte", "gsc_acolyte", "gsc_magus", "gsc_patriarch",
  // Batch 6 — Аэльдари, Арлекины и Друкхари
  "ael_guardian", "ael_ranger", "ael_aspect_melee", "ael_aspect_heavy", "ael_farseer",
  "ael_wraith", "ael_harlequin", "dru_kabalite", "dru_wych", "dru_haemonculus", "dru_incubus",
  // Batch 7 — Орки, Тау и Некроны
  "ork_boy", "ork_nob", "ork_weirdboy", "ork_warboss", "ork_grot",
  "tau_firewarrior", "tau_battlesuit", "tau_ethereal", "nec_warrior", "nec_overlord", "nec_destroyer",
  // Batch 8 — Лиги Вотанна и Ксенозвери
  "vot_hearthkyn", "vot_hearthguard", "vot_grimnyr", "beast_raptor", "beast_dragon",
  "beast_treeman", "beast_drukhari", "beast_ambull", "beast_hrud", "beast_enslaver", "beast_jokaero"
];

/** Проверка: является ли текущая картинка заглушкой/плоским символом. */
export function isPlaceholderArt(img) {
  const s = String(img || "").trim();
  if (!s) return true;
  if (/mystery-man|aura\.svg|item-bag|icons\/svg\//i.test(s)) return true;
  if (/assets\/(Khorne|Nurgle|Tzeentch|Slaanesh|Chaos)\.png$/i.test(s)) return true;
  return false;
}

/** Определить ключ архетипа по имени, фракции, подфракции и системным полям записи. */
export function bestiaryArtKey(record) {
  const name = String(record?.name || "");
  const fac  = String(record?.faction || record?.folderParent || "");
  const sub  = String(record?.subfaction || record?.folder || "");
  const role = String(record?.role || "");
  const id   = String(record?.id || "");
  const txt  = `${name} ${fac} ${sub} ${role} ${id}`.toLocaleLowerCase("ru");
  const nLow = name.toLocaleLowerCase("ru");
  const race = String(record?.system?.race || "").toLowerCase();
  const align = String(record?.system?.alignment || "").toLowerCase();
  const god = String(record?.system?.patronGod || record?.system?.allegiance || "").toLowerCase();

  // ── 1. Тираниды ──
  if (/тиранид|флот-улей|tyranid/.test(txt)) {
    if (/тиран улья|крылатый тиран|hive tyrant|flyrant/.test(nLow)) return "tyr_tyrant";
    if (/зоантроп|нейротроп|малецептор/.test(nLow)) return "tyr_zoanthrope";
    if (/карнифекс|тригон|страж тирана|тираннофекс|экзокрин|биовор|веномтроп|гаруспекс|маулок|тервигон/.test(nLow)) return "tyr_carnifex";
    if (/ликтор|попрыгун|райан|рейвенер|смертопрыг/.test(nLow)) return "tyr_lictor";
    if (/генокрад|повелитель выводка|broodlord/.test(nLow)) return "tyr_genestealer";
    if (/воин-тиранид|прайм|тиранид-прайм/.test(nLow)) return "tyr_warrior";
    return "tyr_gaunt";
  }

  // ── 2. Культ Генокрадов ──
  if (/культ генокрад|gsc:|выводк|генокрад/.test(txt)) {
    if (/патриарх/.test(nLow)) return "gsc_patriarch";
    if (/магус|пророк/.test(nLow)) return "gsc_magus";
    if (/аколит|аберрант|метаморф|примус|келерморф|санктус|биопфаг|нексус/.test(nLow)) return "gsc_acolyte";
    return "gsc_neophyte";
  }

  // ── 3. Орки ──
  if (/орк|грот|гретчин|сквиг|вырдбой|чудила|вааагх|ork/.test(txt)) {
    if (/грот|гретчин/.test(nLow)) return "ork_grot";
    if (/варбосс|сквиггот/.test(nLow)) return "ork_warboss";
    if (/вырдбой|чудила|мек|пейнбой|док/.test(nLow)) return "ork_weirdboy";
    if (/ноб|меганоб|флеш-гиц|босс/.test(nLow)) return "ork_nob";
    return "ork_boy";
  }

  // ── 4. Тау и союзники ──
  if (/(?<![а-яёa-z0-9_])тау(?![а-яёa-z0-9_])|круут|веспид|tau/.test(txt)) {
    if (/кризис|стелс|xv25|бродсайд|xv88|скафандр|дрон/.test(nLow)) return "tau_battlesuit";
    if (/эфирный|круут|веспид/.test(nLow)) return "tau_ethereal";
    return "tau_firewarrior";
  }

  // ── 5. Некроны ──
  if (/некрон|каноптек|криптек|личгвард|триарх|свежеватель \(flayed|смертознак|скорпех|оверлорд|necron/.test(txt)) {
    if (/оверлорд|владыка|криптек|личгвард|преторианец/.test(nLow)) return "nec_overlord";
    if (/разрушитель|скорпех|свежеватель|призрак|скарабей/.test(nLow)) return "nec_destroyer";
    return "nec_warrior";
  }

  // ── 6. Лиги Вотанна ──
  if (/вотанн|гримнир|эйнхир|каль|брокир|гернкир|хтонц|воин очага|votann/.test(txt)) {
    if (/гримнир|берсерк/.test(nLow)) return "vot_grimnyr";
    if (/эйнхир|каль|железный мастер/.test(nLow)) return "vot_hearthguard";
    return "vot_hearthkyn";
  }

  // ── 7. Демоны Варпа и Нурглиты ──
  if (/демоны варпа|демоны хаоса|daemon:|нурглит|гвардия смерти|чумной|поксволкер|пестигор|король червей/.test(txt) || record?.type === "daemon" || record?.type === "demonPrince") {
    // Нурглиты-смертные и Гвардия Смерти
    if (/чумной десант|гвардия смерти|терминатор.*чум|биологиус|хирург чумы|колокольчик|вредитель|злобный чумной|владыка зараж|тифус|мортарион/.test(nLow) || (race === "astartes" && (/нургл|чум|гвардия смерти/.test(txt) || god === "nurgle"))) {
      return "dae_plaguemarine";
    }
    if (/великий нечистый|тварь нургла|чумная жаба|паланкин|гнильная муха|чумной трутень|демон-принц нургла|герольд нургла/.test(nLow)) return "dae_guo";
    if (/чумонос|нурглинг|чумной зомби|поксволкер|чумной бродяга|чумной фанатик|чумной монах|пестигор|король червей|культист-чумопоклонник/.test(nLow) || god === "nurgle") return "dae_plaguebearer";
    // Кхорн
    if (/кровожад|демон-принц кхорна|герольд кхорна/.test(nLow)) return "dae_bloodthirster";
    if (/гончая плоти|джаггернаут|кровокрушитель/.test(nLow)) return "dae_fleshhound";
    if (/кровопускатель/.test(nLow) || god === "khorne") return "dae_bloodletter";
    // Тзинч
    if (/повелитель перемен|герольд тзинча|демон-принц тзинча/.test(nLow)) return "dae_loc";
    if (/ужас|огневик|крикун|диск тзинча|огненная колесница/.test(nLow) || god === "tzeentch") return "dae_horror";
    // Слаанеш
    if (/хранитель секретов|изверг слаанеш|демон-принц слаанеш|герольд слаанеш/.test(nLow)) return "dae_kos";
    if (/демонетка|скакун слаанеш|искательница/.test(nLow) || god === "slaanesh") return "dae_daemonette";
    // Неделимый / отродья / фурии / осквернитель душ
    return "dae_spawn";
  }

  // ── 8. Арлекины, Друкхари, Комморраг, Аэльдари, Экзодиты ──
  if (/арлекин|шут смерти|солитер|провидец теней|теневидец|мастер труппы|harlequin/.test(txt)) return "ael_harlequin";

  if (/друкхари|комморраг|кабал|ведьм|гемункул|инкуб|клэйвекс|суккуб|архонт|геллион|мандрагора|сслит|ур-гул|drukhari/.test(txt)) {
    if (/бритвокрыл|адский паук|когтистый дьявол|кхимера|бхаргези|ур-гул|медуза/.test(nLow)) return "beast_drukhari";
    if (/гемункул|разрушитель|гротеск|мученик|болевоз|врак|талос/.test(nLow)) return "dru_haemonculus";
    if (/инкуб|клэйвекс|мандрагора|сслит/.test(nLow)) return "dru_incubus";
    if (/ведьм|суккуб|гекатрикс|геллион|наездник|кровавая невеста|бестиарий|укротитель/.test(nLow)) return "dru_wych";
    if (/раб|невольник/.test(nLow)) return "chaos_cultist";
    return "dru_kabalite";
  }

  if (/экзодит|аэльдари|корсар|призрачный|духовный воин|древолюд|лесной дух|варлок|провидец|духовидец|баньши|скорпион|ястреб|дракон|жнец|паук варпа|рейнджер|azuriane|exodite/.test(txt)) {
    if (/древолюд|лесной дух|treeman/.test(nLow)) return "beast_treeman";
    if (/дракон|мегадон|вайверна|виверна|коатль|карнозавр|тиранно|ужасный завр|гигантск|гриф|орёл|орлы/.test(nLow)) return "beast_dragon";
    if (/змея|драколит|рептилион|василиск|раптор|саламандр|террадон|стегадон|бастиладон|трицера|джиринкс|звер/.test(nLow) && /экзодит/.test(txt)) return "beast_raptor";
    if (/призрачный|духовный воин|wraith/.test(nLow)) return "ael_wraith";
    if (/провидец|варлок|духовидец|псайкер/.test(nLow)) return "ael_farseer";
    if (/баньши|скорпион|аспект.*ближ|рыцарь/.test(nLow)) return "ael_aspect_melee";
    if (/жнец|огненный дракон|паук варпа|ястреб|опустошитель/.test(nLow)) return "ael_aspect_heavy";
    if (/рейнджер|следопыт|корсар/.test(nLow)) return "ael_ranger";
    return "ael_guardian";
  }

  // ── 9. Ксенозвери, опасная фауна и Жабья Книга (монстры) ──
  if (/ксенозвери|опасная фауна|древние ксеносы|опасности варпа|абхуманы|wild:/.test(txt) || /тролль|великан|зверолюд/.test(nLow)) {
    if (/поработитель|вампир варпа|enslaver/.test(nLow)) return "beast_enslaver";
    if (/хруд|слинд|мегарахнид/.test(nLow)) return "beast_hrud";
    if (/джокаеро|гирринкс/.test(nLow)) return "beast_jokaero";
    if (/ратлинг/.test(nLow)) return "imp_ratling";
    if (/буллгрин|огрин|великан|тролль/.test(nLow)) return "imp_ogryn";
    if (/зверолюд/.test(nLow)) return "dae_spawn";
    return "beast_ambull";
  }

  // ── 10. Повелители Ночи и Космодесант Хаоса ──
  if (/повелители ночи|нострамо|атраментар|контекар|свежеватель|коготь|nightlords|liber noctis/.test(txt)) {
    if (/серв|глашатай|головорез|летописец/.test(nLow)) return "chaos_cultist";
    if (/колдун/.test(nLow)) return "csm_sorcerer";
    if (/раптор|крылатый/.test(nLow)) return "csm_raptor";
    if (/атраментар|контекар|терминатор/.test(nLow)) return "csm_terminator";
    return "nl_marine";
  }

  if (/космодесант хаоса|десантник хаоса|облитератор|хелбрут|одержимый|берсерк кхорна|шумовой|рубрик|мастер казней|тёмный апостол|хавок|варп-кузнец|варп-коготь|chaos:ext/.test(txt) || (race === "astartes" && align === "heretic")) {
    if (/хелбрут|дредноут/.test(nLow)) return "csm_helbrute";
    if (/облитератор|терминатор/.test(nLow)) return "csm_terminator";
    if (/берсерк|кхорн/.test(nLow)) return "csm_berzerker";
    if (/шумовой|какофон/.test(nLow)) return "csm_noise";
    if (/колдун|чернокнижник|рубрик|чародей|тысяча сынов/.test(nLow)) return "csm_sorcerer";
    if (/раптор|варп-коготь/.test(nLow)) return "csm_raptor";
    if (/апостол|казн|чемпион|лорд|избранн/.test(nLow)) return "csm_apostle";
    if (/одержим/.test(nLow)) return "dae_spawn";
    return "csm_marine";
  }

  // ── 11. Культы Хаоса, Смертные Хаоса, Отродья, Подулей ──
  if (/отродье хаоса|chaos spawn|мутант/.test(nLow)) return "dae_spawn";
  if (/культ|ересь|смертные хаоса|чародей хаоса|ведьма|магус тзинча|головорез кхорна|фанатик слаанеш|поборник хаоса/.test(txt)) {
    if (/чародей|ведьма|магус/.test(nLow)) return "csm_sorcerer";
    return "chaos_cultist";
  }
  if (/подулей|банда|юнец банды|бандит|тяжеловес банды|громила банды|чемпион банды|главарь банды/.test(txt)) {
    return "ganger_underhive";
  }

  // ── 12. Лояльный Космодесант, Серые Рыцари, Кустодес ──
  if (/кустодес|алларус|клинок-чемпион|щит-капитан/.test(txt) || race === "custodes") return "imp_custodes";
  if (/серый рыцарь|серые рыцари|паладин|терминатор/.test(txt)) return "sm_terminator";
  if (/космодесант|астартес|караул смерти|библиарий|капеллан|апотекарий|технодесантник/.test(txt) || race === "astartes") {
    if (/библиарий|капеллан/.test(nLow)) return "sm_librarian";
    if (/терминатор/.test(nLow)) return "sm_terminator";
    return "sm_tactical";
  }

  // ── 13. Империум: спецорганизации, Сороритас, Механикус, Гвардия, СПО, Обыватели ──
  if (/кибермастиф/.test(nLow)) return "imp_cybermastiff";
  if (/сервитор/.test(nLow)) return "imp_servitor";
  if (/сестра тишины|тишины|анти-псайкер/.test(txt)) return "imp_silence";
  if (/репентия/.test(nLow)) return "imp_repentia";
  if (/сороритас|сестра битвы|целестинка|серафима|канонисса|госпитальер/.test(txt)) return "imp_sister";
  if (/виндикар|эверсор|каллидус|кулексус|ассасин/.test(txt)) return "imp_assassin";
  if (/инквизит|вольный торговец|исповедник/.test(txt)) return "imp_inquisitor";
  if (/навигатор/.test(txt)) return "imp_navigator";
  if (/псайкер|астропат/.test(txt) || record?.system?.isPsyker) return "imp_psyker";
  if (/скитар|сикарий|ржавосталкер|электрожрец/.test(txt)) return "imp_skitarii";
  if (/магос|техножрец|манипулус|энгинсир|механикус/.test(txt)) return "imp_techpriest";
  if (/комиссар|офицер/.test(nLow)) return "imp_commissar";
  if (/арбитр|силовик|судья|проктор|энфорсер/.test(txt)) return "imp_arbites";
  if (/касркин|темпестус|ветеран|снайпер|штурмовик/.test(nLow)) return "imp_kasrkin";
  if (/обывател|писарь|торговец|дворянин|рабочий|проповедник|телохранитель/.test(txt)) return "imp_civilian";
  return "imp_guardsman";
}

/** Является ли профиль Бестиария Астартес (космодесантником; не смертным слугой/культистом/дредноутом/демоном). */
export function isAstartesBestiaryRecord(record) {
  if (!record) return false;
  if (["daemon", "demonPrince", "vehicle", "ship", "horde"].includes(record.type)) return false;
  const size = Number(record.system?.size) || 0;
  if (size >= 2) return false; // Дредноуты, Хелбруты, Облитераторы остаются 2×2 / 3×3
  const tags = Array.isArray(record.tags) ? record.tags.map(t => String(t).toLowerCase()) : [];
  if (tags.includes("слуга") || tags.includes("человек")) return false;
  const name = String(record.name || "");
  const faction = String(record.faction || "");
  const sub = String(record.subfaction || record.folder || "");
  const parent = String(record.folderParent || "");
  const meta = `${faction} ${sub} ${parent} ${name}`.toLowerCase();
  if (/слуги|(?<![а-яёa-z0-9_])серв(?![а-яёa-z0-9_])|культист|навигатор|октавия|септимус|дракон раптор|дредноут|хелбрут|облитератор|сервитор|обывател/.test(meta)) return false;
  if (record.system?.geneSeed?.legion) return true;
  if (tags.includes("астартес")) return true;
  if (/^(космодесант|космодесант хаоса|повелители ночи|серые рыцари|караул смерти)$/i.test(faction.trim())) return true;
  if (/астартес|герои легиона|серые рыцари|караул смерти/i.test(`${sub} ${parent}`)) return true;
  if (/^(библиарий|серый рыцарь|тёмный апостол|космодесант|десантник|терминатор|капитан астартес|апотекарий|капеллан|технодесантник|чемпион хаоса|берсеркер|чумной десантник|шумовой десантник|рубрикатор|раптор хаоса|хавок|избранный хаоса|конрад кёрз|яго севатарион|талос|ксарл|вандред|люкорифус|вариэль)/i.test(name.trim())) return true;
  return false;
}

/** Размер токена (в клетках сетки) для записи Бестиария: все Астартес — 1.5×1.5. */
export function bestiaryTokenDim(record) {
  const actorSize = Number(record?.system?.size) || 0;
  if (actorSize >= 3) return 3;
  if (actorSize === 2) return 2;
  if (isAstartesBestiaryRecord(record)) return 1.5;
  return 1;
}

/** Вернуть пару { img, token, key } для записи Бестиария (сохраняет авторские портреты героев). */
export function resolveBestiaryArt(record) {
  const key = bestiaryArtKey(record);
  const existingImg = record?.img;
  const keepCustom = existingImg && !isPlaceholderArt(existingImg);
  return {
    key,
    img: keepCustom ? existingImg : P(key),
    token: keepCustom ? (record?.prototypeToken?.texture?.src || existingImg) : T(key),
    thumb: keepCustom ? existingImg : TH(key)
  };
}
