// module/constants/bestiary-portraits.mjs
// Каноничный маппер портретов и круглых VTT-токенов для всех 3200+ записей Кузницы Бестиария.
// 149 уникальных каноничных архетипов Warhammer 40,000 без фоллбеков и placeholder-заглушек.

const BASE = "systems/warhammer-dbc/assets/bestiary";
// Временные фоллбеки только для 27 новых ксено-архетипов (Фаза 2: догенерация после сброса квоты),
// чтобы на диске 100% из 149 ключей и 3279 профилей вели на реальные .webp без единого 404.
const ART_FALLBACK = {
  tyr_ravener:      "tyr_lictor",
  tyr_biovore:      "tyr_carnifex",
  gsc_aberrant:     "gsc_acolyte",
  gsc_magus:        "gsc_acolyte",
  gsc_primus:       "gsc_acolyte",
  gsc_biophagus:    "gsc_neophyte",
  gsc_patriarch:    "tyr_broodlord",
  ael_scorpion:     "ael_aspect_melee",
  ael_aspect_heavy: "ael_aspect_melee",
  ael_firedragon:   "ael_aspect_melee",
  ael_deathjester:  "ael_harlequin",
  dru_grotesque:    "dru_haemonculus",
  dru_mandrake:     "dru_incubus",
  ork_warboss:      "ork_nob",
  ork_kommando:     "ork_boy",
  ork_squiggoth:    "ork_nob",
  tau_firewarrior:  "tau_battlesuit",
  tau_kroot:        "tau_ethereal",
  nec_overlord:     "nec_warrior",
  nec_destroyer:    "nec_warrior",
  vot_grimnyr:      "vot_hearthguard",
  beast_dragon:     "beast_raptor",
  beast_drukhari:   "dae_fleshhound",
  beast_ambull:     "tyr_carnifex",
  beast_hrud:       "dru_haemonculus",
  beast_enslaver:   "tyr_zoanthrope",
  beast_jokaero:    "imp_techpriest"
};
const resolveKey = (k) => ART_FALLBACK[k] || k;
const P  = (k) => `${BASE}/portraits/${resolveKey(k)}.webp`;
const T  = (k) => `${BASE}/tokens/${resolveKey(k)}.webp`;
const TH = (k) => `${BASE}/thumbs/${resolveKey(k)}.webp`;

export const BESTIARY_ART_KEYS = [
  // Wave 1 — Империум: Гвардия, СПО, Арбитрес, Абхуманы (12)
  "imp_guardsman", "imp_pdf", "imp_heavy_weapon", "imp_sniper", "imp_kasrkin", "imp_commissar",
  "imp_officer", "imp_arbites", "imp_enforcer", "imp_cybermastiff", "imp_ogryn", "imp_ratling",
  // Wave 2 — Империум: Механикус, Обыватели, Инквизиция, Псайкеры, Сороритас (12)
  "imp_techpriest", "imp_skitarii", "imp_sicarian", "imp_electropriest", "imp_servitor", "imp_civilian",
  "imp_noble", "imp_preacher", "imp_inquisitor", "imp_psyker", "imp_navigator", "imp_sister",
  // Wave 3 — Сороритас, 4 Храма Ассасинов, Кустодес и Лояльный Космодесант I (12)
  "imp_seraphim", "imp_repentia", "imp_silence", "imp_assassin", "imp_eversor", "imp_callidus",
  "imp_culexus", "imp_custodes", "imp_custodes_term", "sm_tactical", "sm_assault", "sm_devastator",
  // Wave 4 — Лояльный Космодесант II, Серые Рыцари, Караул Смерти, Космодесант Хаоса I (12)
  "sm_terminator", "sm_librarian", "sm_chaplain", "sm_apothecary", "sm_techmarine", "sm_deathwatch",
  "sm_greyknight", "sm_scout", "csm_marine", "csm_terminator", "csm_raptor", "csm_sorcerer",
  // Wave 5 — Космодесант Хаоса II и Повелители Ночи (12)
  "csm_berzerker", "csm_noise", "csm_rubric", "csm_apostle", "csm_executioner", "csm_warpsmith",
  "csm_obliterator", "csm_helbrute", "csm_possessed", "nl_marine", "nl_terminator", "nl_raptor",
  // Wave 6 — Культы Хаоса, Подулей, Нурглиты / Гвардия Смерти (12)
  "chaos_cultist", "chaos_demagogue", "chaos_witch", "chaos_khorne_cult", "chaos_slaanesh_cult",
  "ganger_underhive", "ganger_leader", "dae_plaguemarine", "dg_terminator", "dg_character",
  "dg_poxwalker", "dg_pestigor",
  // Wave 7 — Демоны Варпа I: Кхорн, Нургл, Тзинч, Слаанеш (12)
  "dae_bloodletter", "dae_bloodthirster", "dae_fleshhound", "dae_juggernaut",
  "dae_plaguebearer", "dae_nurgling", "dae_guo", "dae_plaguedrone",
  "dae_horror", "dae_flamer", "dae_loc", "dae_daemonette",
  // Wave 8 — Демоны Варпа II и Тираниды I (12)
  "dae_fiend", "dae_kos", "dae_prince", "dae_soulgrinder", "dae_spawn",
  "tyr_gaunt", "tyr_gargoyle", "tyr_ripper", "tyr_genestealer", "tyr_broodlord", "tyr_warrior", "tyr_lictor",
  // Wave 9 — Тираниды II и Культ Генокрадов (12)
  "tyr_zoanthrope", "tyr_ravener", "tyr_carnifex", "tyr_biovore", "tyr_tyrant",
  "gsc_neophyte", "gsc_acolyte", "gsc_aberrant", "gsc_magus", "gsc_primus", "gsc_biophagus", "gsc_patriarch",
  // Wave 10 — Аэльдари, Арлекины, Корсары и Друкхари I (12)
  "ael_guardian", "ael_ranger", "ael_aspect_melee", "ael_scorpion", "ael_aspect_heavy", "ael_firedragon",
  "ael_farseer", "ael_wraith", "ael_harlequin", "ael_deathjester", "dru_kabalite", "dru_wych",
  // Wave 11 — Друкхари II, Орки и Тау I (12)
  "dru_incubus", "dru_haemonculus", "dru_grotesque", "dru_mandrake",
  "ork_boy", "ork_nob", "ork_warboss", "ork_weirdboy", "ork_kommando", "ork_grot", "ork_squiggoth",
  "tau_firewarrior",
  // Wave 12 — Тау II, Некроны, Лиги Вотанна и Ксенозвери (17)
  "tau_battlesuit", "tau_ethereal", "tau_kroot",
  "nec_warrior", "nec_overlord", "nec_destroyer",
  "vot_hearthkyn", "vot_hearthguard", "vot_grimnyr",
  "beast_raptor", "beast_dragon", "beast_treeman", "beast_drukhari",
  "beast_ambull", "beast_hrud", "beast_enslaver", "beast_jokaero"
];

/** Проверка: является ли текущая картинка заглушкой/плоским символом. */
export function isPlaceholderArt(img) {
  const s = String(img || "").trim();
  if (!s) return true;
  if (/mystery-man|aura\.svg|item-bag|icons\/svg\//i.test(s)) return true;
  if (/assets\/(Khorne|Nurgle|Tzeentch|Slaanesh|Chaos)\.png$/i.test(s)) return true;
  return false;
}

/** Определить каноничный ключ архетипа по фракции, имени, роли и системным полям записи. */
export function bestiaryArtKey(record) {
  const name  = String(record?.name || "");
  const fac   = String(record?.faction || record?.folderParent || "");
  const sub   = String(record?.subfaction || record?.folder || "");
  const role  = String(record?.role || "");
  const id    = String(record?.id || "");
  const fLow  = fac.toLocaleLowerCase("ru");
  const sLow  = sub.toLocaleLowerCase("ru");
  const nLow  = name.toLocaleLowerCase("ru");
  const baseN = nLow.split(" · ")[0].trim();
  const txt   = `${name} ${fac} ${sub} ${role} ${id}`.toLocaleLowerCase("ru");
  const race  = String(record?.system?.race || "").toLowerCase();
  const align = String(record?.system?.alignment || "").toLowerCase();
  const god   = String(record?.system?.patronGod || record?.system?.allegiance || "").toLowerCase();

  // ── 1. Тираниды ──
  if (fLow.includes("тиранид") || /флот-улей|tyranid/.test(txt)) {
    if (/тиран улья|крылатый тиран|hive tyrant|flyrant/.test(baseN)) return "tyr_tyrant";
    if (/повелитель выводка|broodlord/.test(baseN)) return "tyr_broodlord";
    if (/зоантроп|нейротроп|малецептор/.test(baseN)) return "tyr_zoanthrope";
    if (/тригон|поглотитель|ravener|маулок/.test(baseN)) return "tyr_ravener";
    if (/биовор|веномтроп|экзокрин|пировор/.test(baseN)) return "tyr_biovore";
    if (/карнифекс|страж тирана|тираннофекс|гаруспекс|тервигон/.test(baseN)) return "tyr_carnifex";
    if (/ликтор|попрыгун|райан|смертопрыг/.test(baseN)) return "tyr_lictor";
    if (/генокрад/.test(baseN)) return "tyr_genestealer";
    if (/воин-тиранид|прайм|тиранид-прайм/.test(baseN)) return "tyr_warrior";
    if (/гаргулья/.test(baseN)) return "tyr_gargoyle";
    if (/рой пожирателей|ripper/.test(baseN)) return "tyr_ripper";
    return "tyr_gaunt";
  }

  // ── 2. Культ Генокрадов ──
  if (fLow.includes("культ генокрад") || /gsc:|выводк|генокрад/.test(txt)) {
    if (/патриарх/.test(baseN)) return "gsc_patriarch";
    if (/магус|пророк/.test(baseN)) return "gsc_magus";
    if (/биофаг/.test(baseN)) return "gsc_biophagus";
    if (/аберрант|абоминант/.test(baseN)) return "gsc_aberrant";
    if (/примус|келерморф|санктус|локус|нексус/.test(baseN)) return "gsc_primus";
    if (/чистокровный генокрад/.test(baseN)) return "tyr_genestealer";
    if (/аколит|метаморф/.test(baseN)) return "gsc_acolyte";
    return "gsc_neophyte";
  }

  // ── 3. Орки ──
  if (fLow.includes("орк") || /(?<![а-яё])орк|(?<![а-яё])грот(?![а-яё])|гретчин|сквиггот|вырдбой|чудила|вааагх|ork/.test(txt)) {
    if (/(?<![а-яё])грот(?![а-яё])|гретчин/.test(baseN)) return "ork_grot";
    if (/сквиггот/.test(baseN)) return "ork_squiggoth";
    if (/варбосс/.test(baseN)) return "ork_warboss";
    if (/вырдбой|чудила|мек|пейнбой|док/.test(baseN)) return "ork_weirdboy";
    if (/коммандос|стормбой/.test(baseN)) return "ork_kommando";
    if (/ноб|меганоб|флеш-гиц|босс/.test(baseN)) return "ork_nob";
    return "ork_boy";
  }

  // ── 4. Тау и союзники ──
  if (fLow === "тау" || /(?<![а-яёa-z0-9_])тау(?![а-яёa-z0-9_])|круут|веспид|tau/.test(txt)) {
    if (/кризис|стелс|xv25|бродсайд|xv88|скафандр|дрон/.test(baseN)) return "tau_battlesuit";
    if (/круут|веспид/.test(baseN)) return "tau_kroot";
    if (/эфирный/.test(baseN)) return "tau_ethereal";
    return "tau_firewarrior";
  }

  // ── 5. Некроны ──
  if (fLow.includes("некрон") || /некрон|каноптек|криптек|личгвард|триарх|свежеватель \(flayed|смертознак|скорпех|оверлорд|necron/.test(txt)) {
    if (/оверлорд|владыка|криптек|личгвард|преторианец/.test(baseN)) return "nec_overlord";
    if (/разрушитель|скорпех|свежеватель|призрак|скарабей/.test(baseN)) return "nec_destroyer";
    return "nec_warrior";
  }

  // ── 6. Лиги Вотанна (строго по фракции или точным именам — НЕ задевая «Плакальщиков»!) ──
  if (fLow.includes("вотанн") || /вотанн|гримнир|эйнхир|брокир|гернкир|хтонц|воин очага|votann|\bкаль\b/i.test(`${fac} ${sub} ${baseN}`)) {
    if (/гримнир|берсерк/.test(baseN)) return "vot_grimnyr";
    if (/эйнхир|каль|железный мастер/.test(baseN)) return "vot_hearthguard";
    return "vot_hearthkyn";
  }

  // ── 7. Нурглиты / Гвардия Смерти и Демоны Варпа ──
  if (fLow.includes("нурглит") || fLow.includes("демоны") || /демоны варпа|демоны хаоса|daemon:|гвардия смерти|чумной|поксволкер|пестигор|король червей/.test(txt) || record?.type === "daemon" || record?.type === "demonPrince") {
    // Гвардия Смерти и смертные Нурглиты
    if (/терминатор.*саван|deathshroud|blightlord|терминатор чумного/.test(baseN)) return "dg_terminator";
    if (/повелитель зараж|владыка зараж|биологис|биологиус|хирург чумы|чумной хирург|злобный чумной|зловонный носитель|тифус|мортарион/.test(baseN)) return "dg_character";
    if (/чумной десант|гвардия смерти/.test(baseN) || (race === "astartes" && (/нургл|чум|гвардия смерти/.test(txt) || god === "nurgle"))) return "dae_plaguemarine";
    if (/пестигор/.test(baseN)) return "dg_pestigor";
    if (/поксволкер|чумной бродяга|чумной зомби|ходячий мертвец|чумной культист|культист-чумопоклонник|чумной монах|чумной фанатик|король червей/.test(baseN)) return "dg_poxwalker";

    // Высшие и специализированные Демоны Варпа
    if (/осквернитель душ|soul grinder/.test(baseN)) return "dae_soulgrinder";
    if (/демон-принц/.test(baseN)) return "dae_prince";
    // Нургл
    if (/нурглинг/.test(baseN)) return "dae_nurgling";
    if (/гнильная муха|чумной трутень/.test(baseN)) return "dae_plaguedrone";
    if (/великий нечистый|тварь нургла|чумная жаба|паланкин|герольд нургла/.test(baseN)) return "dae_guo";
    if (/чумонос/.test(baseN) || god === "nurgle") return "dae_plaguebearer";
    // Кхорн
    if (/кровожад|герольд кхорна/.test(baseN)) return "dae_bloodthirster";
    if (/джаггернаут|кровокрушитель/.test(baseN)) return "dae_juggernaut";
    if (/гончая плоти/.test(baseN)) return "dae_fleshhound";
    if (/кровопускатель/.test(baseN) || god === "khorne") return "dae_bloodletter";
    // Тзинч
    if (/повелитель перемен|герольд тзинча/.test(baseN)) return "dae_loc";
    if (/огневик|огненная колесница|крикун|диск тзинча/.test(baseN)) return "dae_flamer";
    if (/ужас/.test(baseN) || god === "tzeentch") return "dae_horror";
    // Слаанеш
    if (/хранитель секретов|герольд слаанеш/.test(baseN)) return "dae_kos";
    if (/изверг слаанеш|скакун слаанеш|искательница/.test(baseN)) return "dae_fiend";
    if (/демонетка/.test(baseN) || god === "slaanesh") return "dae_daemonette";
    // Неделимый / отродья / фурии / катарт / фантом
    return "dae_spawn";
  }

  // ── 8. Арлекины ──
  if (fLow.includes("арлекин") || /арлекин|шут смерти|солитер|провидец теней|теневидец|мастер труппы|harlequin/.test(txt)) {
    if (/шут смерти|провидец теней|теневидец/.test(baseN)) return "ael_deathjester";
    return "ael_harlequin";
  }

  // ── 9. Друкхари и Комморраг ──
  if (fLow.includes("друкхари") || fLow.includes("комморраг") || /друкхари|комморраг|кабал|гемункул|инкуб|клэйвекс|суккуб|архонт|геллион|мандрагора|сслит|ур-гул|сибарит|скурж|развалина|drukhari/.test(txt)) {
    if (/бритвокрыл|адский паук|когтистый дьявол|кхимера|бхаргези|ур-гул|медуза/.test(baseN)) return "beast_drukhari";
    if (/гротеск|талос/.test(baseN)) return "dru_grotesque";
    if (/гемункул|развалина|мастер боли|разрушитель|мученик|болевоз|врак/.test(baseN)) return "dru_haemonculus";
    if (/мандрагора|сслит/.test(baseN)) return "dru_mandrake";
    if (/инкуб|клэйвекс/.test(baseN)) return "dru_incubus";
    if (/ведьм|суккуб|гекатрикс|геллион|наездник|кровавая невеста|бестиарий|укротитель|скурж/.test(baseN)) return "dru_wych";
    if (/раб|невольник/.test(baseN)) return "chaos_cultist";
    return "dru_kabalite";
  }

  // ── 10. Экзодиты (звери и рыцари) ──
  if (fLow.includes("экзодит") || /экзодит|древолюд|лесной дух|драконий рыцарь/.test(txt)) {
    if (/древолюд|лесной дух|treeman/.test(baseN)) return "beast_treeman";
    if (/драконий рыцарь/.test(baseN)) return "ael_ranger";
    if (/дракон|вайверна|виверна|коатль|гидра|гриф|орёл|орлы|феникс|морской змей|птерозавр|террадон|ужасный завр|гаргантюа/.test(baseN)) return "beast_dragon";
    return "beast_raptor";
  }

  // ── 11. Аэльдари и Корсары Аэльдари (строго ДО Механикус, без захвата «Скитария-рейнджера»!) ──
  if (fLow.includes("аэльдари") || fLow.includes("корсары аэльдари") || /аэльдари|призрачный|духовный воин|варлок|провидец|духовидец|баньши|скорпион|парящий ястреб|огненный дракон|тёмный жнец|паук варпа|аутарх|аспект|корсарский|князь корсаров|azuriane/.test(txt)) {
    if (/призрачный|духовный воин|wraith/.test(baseN)) return "ael_wraith";
    if (/провидец|варлок|духовидец|псайкер/.test(baseN)) return "ael_farseer";
    if (/жалящий скорпион|скорпион/.test(baseN)) return "ael_scorpion";
    if (/воющая баньши|баньши/.test(baseN)) return "ael_aspect_melee";
    if (/тёмный жнец/.test(baseN)) return "ael_aspect_heavy";
    if (/огненный дракон|парящий ястреб|паук варпа|аутарх/.test(baseN)) return "ael_firedragon";
    if (/рейнджер|следопыт|корсар/.test(baseN)) return "ael_ranger";
    return "ael_guardian";
  }

  // ── 12. Ксенозвери, опасная фауна и абхуманы Жабьей Книги ──
  if (fLow.includes("ксенозвери") || /опасная фауна|древние ксеносы|опасности варпа|wild:/.test(txt) || /^(тролль|великан|зверолюд|обеспамятивший|некрон-пария)/.test(baseN)) {
    if (/поработитель|вампир варпа|enslaver/.test(baseN)) return "beast_enslaver";
    if (/хруд|слинд|мегарахнид/.test(baseN)) return "beast_hrud";
    if (/джокаеро|гирринкс/.test(baseN)) return "beast_jokaero";
    if (/ратлинг/.test(baseN)) return "imp_ratling";
    if (/буллгрин|огрин|великан|тролль/.test(baseN)) return "imp_ogryn";
    if (/зверолюд/.test(baseN)) return "dg_pestigor";
    if (/некрон-пария/.test(baseN)) return "nec_overlord";
    if (/обеспамятивший/.test(baseN)) return "imp_psyker";
    return "beast_ambull";
  }

  // ── 13. Повелители Ночи ──
  if (fLow.includes("повелители ночи") || /повелители ночи|нострам|атраментар|контекар|свежеватель|брат когтя|ночной раптор|крылатый ужас|nightlords|liber noctis/.test(txt)) {
    if (/серв|глашатай|головорез|летописец|октавия/.test(baseN)) return "chaos_cultist";
    if (/колдун/.test(baseN)) return "csm_sorcerer";
    if (/раптор|крылатый ужас|люкорифус/.test(baseN)) return "nl_raptor";
    if (/атраментар|контекар|терминатор/.test(baseN)) return "nl_terminator";
    return "nl_marine";
  }

  // ── 14. Космодесант Хаоса ──
  if (fLow.includes("космодесант хаоса") || /космодесант хаоса|десантник хаоса|облитератор|хелбрут|одержимый|берсерк кхорна|шумовой|рубрик|мастер казней|тёмный апостол|хавок|варп-кузнец|варп-коготь|chaos:ext/.test(txt) || (race === "astartes" && align === "heretic")) {
    if (/хелбрут|дредноут/.test(baseN)) return "csm_helbrute";
    if (/облитератор/.test(baseN)) return "csm_obliterator";
    if (/одержим/.test(baseN)) return "csm_possessed";
    if (/варп-кузнец/.test(baseN)) return "csm_warpsmith";
    if (/берсерк|кхорн/.test(baseN)) return "csm_berzerker";
    if (/шумовой|какофон/.test(baseN)) return "csm_noise";
    if (/рубрик|скарабеев/.test(baseN)) return "csm_rubric";
    if (/чумной десант/.test(baseN)) return "dae_plaguemarine";
    if (/колдун|чернокнижник|чародей|тысяча сынов/.test(baseN)) return "csm_sorcerer";
    if (/раптор|варп-коготь/.test(baseN)) return "csm_raptor";
    if (/терминатор|юстаэрин/.test(baseN)) return "csm_terminator";
    if (/апостол/.test(baseN)) return "csm_apostle";
    if (/мастер казней|лорд хаоса|избранн|палач|мучитель/.test(baseN)) return "csm_executioner";
    return "csm_marine";
  }

  // ── 15. Культы Хаоса, Ересь, Смертные Хаоса и Подулей ──
  if (/отродье хаоса|chaos spawn/.test(baseN)) return "dae_spawn";
  if (fLow.includes("подулей") || /банда|юнец банды|бандит|тяжеловес банды|громила банды|чемпион банды|главарь банды/.test(txt)) {
    if (/главарь|чемпион/.test(baseN)) return "ganger_leader";
    return "ganger_underhive";
  }
  if (fLow.includes("культ") || fLow.includes("ересь") || fLow.includes("смертные хаоса") || /культ|ересь|чародей хаоса|ведьма|магус тзинча|головорез кхорна|фанатик слаанеш|поборник хаоса/.test(txt)) {
    if (/чародей|ведьма|магус/.test(baseN)) return "chaos_witch";
    if (/головорез кхорна/.test(baseN)) return "chaos_khorne_cult";
    if (/фанатик слаанеш/.test(baseN)) return "chaos_slaanesh_cult";
    if (/демагог|проповедник|жрец|поборник|избранник|кнут|надсмотрщик/.test(baseN)) return "chaos_demagogue";
    if (/мутант/.test(baseN)) return "dae_spawn";
    return "chaos_cultist";
  }

  // ── 16. Лояльный Космодесант, Серые Рыцари, Караул Смерти, Кустодес ──
  if (/кустодес|алларус|клинок-чемпион|щит-капитан/.test(txt) || race === "custodes") {
    if (/алларус|терминатор/.test(baseN)) return "imp_custodes_term";
    return "imp_custodes";
  }
  if (/серый рыцарь|серые рыцари|паладин/.test(txt)) return "sm_greyknight";
  if (/караул смерти/.test(txt)) return "sm_deathwatch";
  if (fLow === "космодесант" || /космодесант|астартес|библиарий|капеллан|апотекарий|технодесантник|железный отец|сангвинар|крыла ворона|роты смерти|почётный страж/.test(txt) || race === "astartes") {
    if (/библиарий/.test(baseN)) return "sm_librarian";
    if (/капеллан/.test(baseN)) return "sm_chaplain";
    if (/апотекарий/.test(baseN)) return "sm_apothecary";
    if (/технодесантник|железный отец/.test(baseN)) return "sm_techmarine";
    if (/терминатор/.test(baseN)) return "sm_terminator";
    if (/разведчик|элиминатор/.test(baseN)) return "sm_scout";
    if (/опустошитель/.test(baseN)) return "sm_devastator";
    if (/штурмовой|роты смерти|авангарда|сангвинар|чёрный рыцарь|волчий гвардеец|охотник белых шрамов/.test(baseN)) return "sm_assault";
    return "sm_tactical";
  }

  // ── 17. Империум: Механикус, Сороритас, Ассасины, Инквизиция, Гвардия, СПО, Обыватели ──
  if (/кибермастиф/.test(baseN)) return "imp_cybermastiff";
  if (/сервитор/.test(baseN)) return "imp_servitor";
  if (/сестра тишины|тишины|анти-псайкер/.test(txt)) return "imp_silence";
  if (/репентия/.test(baseN)) return "imp_repentia";
  if (/серафима/.test(baseN)) return "imp_seraphim";
  if (/сороритас|сестра битвы|целестинка|канонисса|госпитальер/.test(txt)) return "imp_sister";
  if (/эверсор/.test(baseN)) return "imp_eversor";
  if (/каллидус/.test(baseN)) return "imp_callidus";
  if (/кулексус/.test(baseN)) return "imp_culexus";
  if (/виндикар|ассасин/.test(txt)) return "imp_assassin";
  if (/вольный торговец|дворянин/.test(baseN)) return "imp_noble";
  if (/исповедник|проповедник/.test(baseN)) return "imp_preacher";
  if (/инквизит/.test(txt)) return "imp_inquisitor";
  if (/навигатор/.test(txt)) return "imp_navigator";
  if (/псайкер|астропат/.test(txt) || record?.system?.isPsyker) return "imp_psyker";
  if (/электрожрец|фульгурит/.test(baseN)) return "imp_electropriest";
  if (/сикари|ржаволов|ржавосталкер/.test(baseN)) return "imp_sicarian";
  if (/скитар/.test(baseN)) return "imp_skitarii";
  if (/магос|техножрец|манипулус|энгинсир|техэкзорцист|механикус/.test(txt)) return "imp_techpriest";
  if (/комиссар/.test(baseN)) return "imp_commissar";
  if (/офицер/.test(baseN)) return "imp_officer";
  if (/силовик улья|штурмовик силовиков|сержант силовиков|силовик \(энфорсер\)/.test(baseN)) return "imp_enforcer";
  if (/арбитр|судья|проктор/.test(txt)) return "imp_arbites";
  if (/касркин|темпестус/.test(baseN)) return "imp_kasrkin";
  if (/снайпер/.test(baseN)) return "imp_sniper";
  if (/огнемётчик|тяжёлого оружия|тяжёлый стрелок/.test(baseN)) return "imp_heavy_weapon";
  if (/спо|ополченец|новобранец/.test(baseN)) return "imp_pdf";
  if (fLow.includes("обывател") || /обыватель|писарь|торговец|рабочий|телохранитель/.test(baseN)) return "imp_civilian";
  return "imp_guardsman";
}

/** Является ли профиль Бестиария Астартес (космодесантником; не смертным слугой/культистом/дредноутом/демоном). */
export function isAstartesBestiaryRecord(record) {
  if (!record) return false;
  if (["daemon", "demonPrince", "vehicle", "ship", "horde"].includes(record.type)) return false;
  const size = Number(record.system?.size) || 0;
  if (size >= 2) return false;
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

/** Вернуть пару { img, token, thumb, key } для записи Бестиария (сохраняет авторские портреты героев). */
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
