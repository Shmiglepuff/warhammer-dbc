// module/ui/hit-scan/catalog.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Реестр всех 56 голографических WebP-сканов (382×512) для всех 19 рас,
//  всех 18 субрас, мировоззрений, богов Хаоса, легионов и вариантов с броней/без.
// ═══════════════════════════════════════════════════════════════════════════

export const SCAN_BASE = "systems/warhammer-dbc/assets/cogitator/scans";
const p = (file) => `${SCAN_BASE}/${file}`;

export const SCAN_PROFILES = {
  // ── Люди и имперские классы ──
  human: {
    key: "human", label: "Оперативник Империума", code: "IMPERIUM // OPERATIVE",
    src: p("scan-human.webp"), bareSrc: p("scan-human-bare.webp")
  },
  "human-female": {
    key: "human-female", label: "Оперативник Империума", code: "IMPERIUM // OPERATIVE",
    src: p("scan-human.webp"), bareSrc: p("scan-human-female-bare.webp")
  },
  sororitas: {
    key: "sororitas", label: "Адепта Сороритас", code: "SORORITAS // ARMOR",
    src: p("scan-sororitas.webp"), bareSrc: p("scan-human-female-bare.webp")
  },
  mechanicus: {
    key: "mechanicus", label: "Адептус Механикус", code: "MECHANICUS // AUG",
    src: p("scan-mechanicus.webp"), bareSrc: p("scan-human-bare.webp")
  },
  "mechanicus-chaos": {
    key: "mechanicus-chaos", label: "Тёмный Механикум", code: "DARK MECH // HERETEK",
    src: p("scan-mechanicus-chaos.webp"), bareSrc: p("scan-human-bare.webp")
  },
  psyker: {
    key: "psyker", label: "Псайкер", code: "PSYKER // WARP-LINK",
    src: p("scan-psyker.webp"), bareSrc: p("scan-human-bare.webp")
  },

  // ── Субрасы Людей ──
  "sub-mutant": {
    key: "sub-mutant", label: "Мутант", code: "HUMAN // MUTANT",
    src: p("scan-sub-mutant.webp"), bareSrc: p("scan-sub-mutant.webp")
  },
  "sub-stunted": {
    key: "sub-stunted", label: "Затупленный", code: "HUMAN // BLUNTED",
    src: p("scan-sub-stunted.webp"), bareSrc: p("scan-sub-stunted.webp")
  },
  "sub-afriel": {
    key: "sub-afriel", label: "Африэль", code: "IMPERIUM // AFRIEL",
    src: p("scan-sub-afriel.webp"), bareSrc: p("scan-sub-afriel.webp")
  },
  "sub-inheritor": {
    key: "sub-inheritor", label: "Наследник Хаоса", code: "CHAOS // INHERITOR",
    src: p("scan-sub-inheritor.webp"), bareSrc: p("scan-sub-inheritor.webp")
  },
  "sub-saintblood": {
    key: "sub-saintblood", label: "Кровь Святого", code: "IMPERIUM // SAINT",
    src: p("scan-sub-saintblood.webp"), bareSrc: p("scan-sub-saintblood.webp")
  },
  "sub-pariah": {
    key: "sub-pariah", label: "Пария (Нуль)", code: "NULL // PARIAH",
    src: p("scan-sub-pariah.webp"), bareSrc: p("scan-sub-pariah.webp")
  },
  "sub-discordant": {
    key: "sub-discordant", label: "Дискордант", code: "HAYWIRE // DISCORDANT",
    src: p("scan-sub-discordant.webp"), bareSrc: p("scan-sub-discordant.webp")
  },
  "sub-navigator": {
    key: "sub-navigator", label: "Навигатор (Навис Нобилитэ)", code: "NAVIS // NAVIGATOR",
    src: p("scan-sub-navigator.webp"), bareSrc: p("scan-sub-navigator.webp")
  },

  // ── Астартес (мировоззрения, марки и боги Хаоса) ──
  astartes: {
    key: "astartes", label: "Адептус Астартес", code: "ASTARTES // MK-VII",
    src: p("scan-astartes.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-primaris": {
    key: "astartes-primaris", label: "Астартес Примарис", code: "PRIMARIS // MK-X",
    src: p("scan-astartes-primaris.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-pureseeded": {
    key: "astartes-pureseeded", label: "Чистокровный Астартес", code: "HERESY // PURE-SEEDED",
    src: p("scan-astartes-pureseeded.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-terminator": {
    key: "astartes-terminator", label: "Астартес Терминатор", code: "ASTARTES // TERMINATOR",
    src: p("scan-astartes-terminator.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-renegade": {
    key: "astartes-renegade", label: "Астартес Ренегат", code: "RENEGADE // ASTARTES",
    src: p("scan-astartes-renegade.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-chaos": {
    key: "astartes-chaos", label: "Космодесантник Хаоса", code: "HERETIC // UNDIVIDED",
    src: p("scan-astartes-chaos.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-khorne": {
    key: "astartes-khorne", label: "Берсерк Кхорна", code: "KHORNE // BERZERKER",
    src: p("scan-astartes-khorne.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-nurgle": {
    key: "astartes-nurgle", label: "Чумной Десантник Нургла", code: "NURGLE // PLAGUE",
    src: p("scan-astartes-nurgle.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-tzeentch": {
    key: "astartes-tzeentch", label: "Рубрик / Колдун Тзинча", code: "TZEENTCH // RUBRIC",
    src: p("scan-astartes-tzeentch.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-slaanesh": {
    key: "astartes-slaanesh", label: "Шумовой Десантник Слаанеш", code: "SLAANESH // EXCESS",
    src: p("scan-astartes-slaanesh.webp"), bareSrc: p("scan-astartes-bare.webp")
  },
  "astartes-nightlords": {
    key: "astartes-nightlords", label: "Повелитель Ночи (VIII Легион)", code: "VIII LEGION // NIGHT LORDS",
    src: p("scan-astartes-nightlords.webp"), bareSrc: p("scan-astartes-bare.webp")
  },

  // ── Кустодес ──
  custodes: {
    key: "custodes", label: "Адептус Кустодес", code: "CUSTODES // AURAMITE",
    src: p("scan-custodes.webp"), bareSrc: p("scan-custodes-bare.webp")
  },

  // ── Абхуманы, био-инженерные и отродья ──
  ogryn: {
    key: "ogryn", label: "Огрин / Буллгрин", code: "ABHUMAN // OGRYN",
    src: p("scan-ogryn-armored.webp"), bareSrc: p("scan-ogryn.webp")
  },
  ratling: {
    key: "ratling", label: "Ратлинг", code: "ABHUMAN // RATLING",
    src: p("scan-ratling.webp"), bareSrc: p("scan-ratling.webp")
  },
  squat: {
    key: "squat", label: "Скват (Кин)", code: "KIN // VOID-EXO",
    src: p("scan-squat.webp"), bareSrc: p("scan-squat-bare.webp")
  },
  replicant: {
    key: "replicant", label: "Репликант", code: "ALCHEM // REPLICANT",
    src: p("scan-replicant.webp"), bareSrc: p("scan-replicant.webp")
  },
  yigori: {
    key: "yigori", label: "Йигори (Новые Люди)", code: "BIOLOGIS // YIGORI",
    src: p("scan-yigori.webp"), bareSrc: p("scan-yigori.webp")
  },
  beastman: {
    key: "beastman", label: "Зверолюд", code: "ABHUMAN // BEASTMAN",
    src: p("scan-beastman.webp"), bareSrc: p("scan-beastman.webp")
  },
  "beastman-khorngor": {
    key: "beastman-khorngor", label: "Кхорнгор", code: "BEASTMAN // KHORNGOR",
    src: p("scan-beastman-khorngor.webp"), bareSrc: p("scan-beastman-khorngor.webp")
  },
  "beastman-pestigor": {
    key: "beastman-pestigor", label: "Пестигор", code: "BEASTMAN // PESTIGOR",
    src: p("scan-beastman-pestigor.webp"), bareSrc: p("scan-beastman-pestigor.webp")
  },
  "beastman-slaangor": {
    key: "beastman-slaangor", label: "Слаангор", code: "BEASTMAN // SLAANGOR",
    src: p("scan-beastman-slaangor.webp"), bareSrc: p("scan-beastman-slaangor.webp")
  },
  "beastman-tzaangor": {
    key: "beastman-tzaangor", label: "Тзаангор", code: "BEASTMAN // TZAANGOR",
    src: p("scan-beastman-tzaangor.webp"), bareSrc: p("scan-beastman-tzaangor.webp")
  },
  harpy: {
    key: "harpy", label: "Гарпия", code: "SPAWN // HARPY",
    src: p("scan-harpy.webp"), bareSrc: p("scan-harpy.webp")
  },
  naga: {
    key: "naga", label: "Нага", code: "SPAWN // NAGA",
    src: p("scan-naga.webp"), bareSrc: p("scan-naga.webp")
  },
  splice: {
    key: "splice", label: "Сплайс", code: "SPAWN // SPLICE",
    src: p("scan-splice.webp"), bareSrc: p("scan-splice.webp")
  },

  // ── Аэльдари и ксеносы ──
  azuriane: {
    key: "azuriane", label: "Азуриане", code: "ASURYANI // ASPECT",
    src: p("scan-aeldari.webp"), bareSrc: p("scan-aeldari-bare.webp")
  },
  "sub-eldanar": {
    key: "sub-eldanar", label: "Эльданар (Кровь Эльданеша)", code: "ASURYANI // ELDANAR",
    src: p("scan-sub-eldanar.webp"), bareSrc: p("scan-sub-eldanar.webp")
  },
  drukhari: {
    key: "drukhari", label: "Друкхари", code: "DRUKHARI // KABAL",
    src: p("scan-drukhari.webp"), bareSrc: p("scan-aeldari-bare.webp")
  },
  "sub-trueborn": {
    key: "sub-trueborn", label: "Истиннорождённый", code: "DRUKHARI // TRUEBORN",
    src: p("scan-sub-trueborn.webp"), bareSrc: p("scan-sub-trueborn.webp")
  },
  "drukhari-mandrake": {
    key: "drukhari-mandrake", label: "Мандрагора", code: "DRUKHARI // MANDRAKE",
    src: p("scan-drukhari-mandrake.webp"), bareSrc: p("scan-drukhari-mandrake.webp")
  },
  "drukhari-wrack": {
    key: "drukhari-wrack", label: "Развалина", code: "DRUKHARI // WRACK",
    src: p("scan-drukhari-wrack.webp"), bareSrc: p("scan-drukhari-wrack.webp")
  },
  ynnari: {
    key: "ynnari", label: "Иннари", code: "YNNARI // REBORN",
    src: p("scan-ynnari.webp"), bareSrc: p("scan-aeldari-bare.webp")
  },
  harlequin: {
    key: "harlequin", label: "Арлекин", code: "HARLEQUIN // MASQUE",
    src: p("scan-harlequin.webp"), bareSrc: p("scan-harlequin.webp")
  },
  exodite: {
    key: "exodite", label: "Экзодит", code: "EXODITE // DRAGON",
    src: p("scan-exodite.webp"), bareSrc: p("scan-aeldari-bare.webp")
  },
  halfEldar: {
    key: "halfEldar", label: "Полуэльдар", code: "HYBRID // HALF-ELDAR",
    src: p("scan-halfeldar.webp"), bareSrc: p("scan-halfeldar.webp")
  },
  "sub-grayman": {
    key: "sub-grayman", label: "Серый Человек", code: "OTESHII // GRAYMAN",
    src: p("scan-sub-grayman.webp"), bareSrc: p("scan-sub-grayman.webp")
  },
  sslyth: {
    key: "sslyth", label: "Сслит", code: "XENO // SSLYTH",
    src: p("scan-sslyth.webp"), bareSrc: p("scan-sslyth.webp")
  },
  necron: {
    key: "necron", label: "Некрон", code: "NECRONTYR // ENGRAM",
    src: p("scan-necron.webp"), bareSrc: p("scan-necron.webp")
  }
};

export const SUBRACE_SIGNATURES = {
  mutant:           { tag: "MUTANT",    label: "Мутант",           profile: "sub-mutant" },
  stunted:          { tag: "BLUNTED",   label: "Затупленный",      profile: "sub-stunted" },
  afriel:           { tag: "AFRIEL",    label: "Африэль",          profile: "sub-afriel" },
  inheritor:        { tag: "INHERITOR", label: "Наследник",        profile: "sub-inheritor" },
  saintBlood:       { tag: "SAINT",     label: "Кровь Святого",    profile: "sub-saintblood" },
  primaris:         { tag: "MK-X",      label: "Примарис",         profile: "astartes-primaris" },
  pureSeeded:       { tag: "HERESY",    label: "Чистокровный",     profile: "astartes-pureseeded" },
  pariah:           { tag: "NULL",      label: "Пария",            profile: "sub-pariah" },
  discordant:       { tag: "HAYWIRE",   label: "Дискордант",       profile: "sub-discordant" },
  navigator:        { tag: "NAVIGATOR", label: "Навигатор",        profile: "sub-navigator" },
  eldanar:          { tag: "ELDANAR",   label: "Эльданар",         profile: "sub-eldanar" },
  truebornDrukhari: { tag: "TRUEBORN",  label: "Истиннорождённый", profile: "sub-trueborn" },
  mandrake:         { tag: "MANDRAKE",  label: "Мандрагора",       profile: "drukhari-mandrake" },
  wrack:            { tag: "WRACK",     label: "Развалина",        profile: "drukhari-wrack" },
  grayman:          { tag: "GRAYMAN",   label: "Серый Человек",    profile: "sub-grayman" },
  slaangor:         { tag: "SLAANGOR",  label: "Слаангор",         profile: "beastman-slaangor" },
  pestigor:         { tag: "PESTIGOR",  label: "Пестигор",         profile: "beastman-pestigor" },
  khorngor:         { tag: "KHORNGOR",  label: "Кхорнгор",         profile: "beastman-khorngor" },
  tzaangor:         { tag: "TZAANGOR",  label: "Тзаангор",         profile: "beastman-tzaangor" }
};
