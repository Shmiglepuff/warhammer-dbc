// module/constants/archetype-art.mjs
// Иллюстрации архетипов и элиток (локальный арт книг, сжатый в assets/chargen-art).
// Общий для мастера создания и реестра элитных архетипов.
const ART = "systems/warhammer-dbc/assets/chargen-art/";
export const artUrl = (key) => key ? foundry.utils.getRoute(`${ART}${key}.webp`) : "";

/** Точка лица/фокуса на арте: [x%, y%, высота/ширина]. Включает 19 панорамных баннеров рас (4:1). */
const FOCUS = {
  "align-heretic":[50,35,1.415], "align-loyalist":[50,22,1.415], "align-renegade":[40,30,1.415],
  "arch-adept":[60,35,1.267], "arch-arbites":[45,25,1.267], "arch-assassin":[55,35,1.267], "arch-deathcult":[48,26,1.333],
  "arch-astartes-battle":[60,55,1.267], "arch-astartes":[55,15,1.267], "arch-chaplain":[55,38,1.267], "arch-commissar":[45,28,1.267],
  "arch-crusader":[40,30,1.267], "arch-culexus":[50,35,1.267], "arch-custodes":[35,24,1.267], "arch-eversor":[45,32,1.267],
  "arch-greyknight":[55,35,1.267], "arch-guard":[45,35,1.267], "arch-inquisitor":[45,15,1.267], "arch-magos":[35,9,1.267],
  "arch-mechanicus":[50,20,1.267], "arch-nl-atramentar":[50,25,1.250], "arch-nl-champion":[45,15,1.250], "arch-nl-claw":[45,13,1.250],
  "arch-nl-clawlord":[45,20,1.250], "arch-nl-contekar":[55,25,1.250], "arch-nl-daemon":[45,30,1.250], "arch-nl-flayer":[55,30,1.250],
  "arch-nl-hunter":[50,20,1.250], "arch-nl-necrosmith":[25,40,1.250], "arch-nl-prophet":[40,27,1.250], "arch-nl-raptor":[45,25,1.250],
  "arch-nl-sorcerer":[40,30,1.250], "arch-nl-terminator":[50,28,1.250], "arch-nl-terrorsq":[40,25,1.250], "arch-nl-torturer":[45,32,1.250],
  "arch-nl-winged":[50,22,1.250], "arch-penance":[55,25,1.267], "arch-preacher":[60,32,1.267], "arch-psyker":[50,12,1.267],
  "arch-rogue":[40,20,1.267], "arch-saint":[45,20,1.267], "arch-silence":[55,29,1.267], "arch-sororitas":[40,7,1.267],
  "arch-stormtrooper":[50,25,1.267], "arch-techpriest":[55,32,1.267], "arch-veteran":[45,40,1.267], "arch-vindicare":[70,22,1.267],
  "race-aeldari":[40,30,0.562], "race-astartes":[35,35,1.415], "race-custodes":[50,40,1.415], "race-human":[50,20,1.415],
  "race-ogryn":[50,30,1.267], "race-xenos":[25,35,0.562],
  "banners/banner-human":[65,50,0.25], "banners/banner-astartes":[65,50,0.25], "banners/banner-custodes":[65,50,0.25],
  "banners/banner-ogryn":[65,50,0.25], "banners/banner-ratling":[65,50,0.25], "banners/banner-beastman":[65,50,0.25],
  "banners/banner-replicant":[65,50,0.25], "banners/banner-yigori":[65,50,0.25], "banners/banner-harpy":[65,50,0.25],
  "banners/banner-naga":[65,50,0.25], "banners/banner-splice":[65,50,0.25], "banners/banner-azuriane":[65,50,0.25],
  "banners/banner-drukhari":[65,50,0.25], "banners/banner-ynnari":[65,50,0.25], "banners/banner-halfEldar":[65,50,0.25],
  "banners/banner-harlequin":[65,50,0.25], "banners/banner-exodite":[65,50,0.25], "banners/banner-squat":[65,50,0.25],
  "banners/banner-sslyth":[65,50,0.25], "banners/banner-necron":[65,50,0.25],
  "step-chars":[50,40,1.415], "step-dossier":[50,30,1.415], "step-faith":[55,32,1.415], "step-gear":[50,25,1.415],
  "step-psy":[50,12,1.415], "step-training":[55,22,1.415]
};
const clamp = (v) => Math.round(Math.max(0, Math.min(100, v)));
/**
 * CSS-переменные кадра шапки: --art, --art-size, --art-pos.
 * Арт занимает правую часть шапки (frac ширины) и сдвигается так, чтобы лицо
 * попало в полосу шапки; box — типичный размер шапки (для пересчёта %).
 */
export function artFrame(key, { w = 850, h = 170, frac = 0.6 } = {}) {
  if (!key) return "";
  const [fx, fy, ratio] = FOCUS[key] || [50, 30, 1.27];
  const url = artUrl(key);
  if (ratio < 1) {
    // Широкая картинка: cover по высоте, лицо — на 70% ширины шапки.
    const Ws = Math.max(w, h / ratio), px = Ws > w ? clamp((fx / 100 * Ws - w * 0.7) / (Ws - w) * 100) : 50;
    return `--art:url('${url}');--art-size:cover;--art-pos:${px}% ${fy}%`;
  }
  const Hs = w * frac * ratio, py = Hs > h ? clamp((fy / 100 * Hs - h * 0.45) / (Hs - h) * 100) : 50;
  return `--art:url('${url}');--art-size:${Math.round(frac * 100)}% auto;--art-pos:right ${py}%`;
}

// Повелители Ночи (Liber Noctis) — по имени элитки/архетипа.
const NL = [[/раптор|крылат/i, "arch-nl-winged"], [/атрамент|терминатор/i, "arch-nl-atramentar"], [/колдун|чародей|провид|пророк/i, "arch-nl-sorcerer"],
  [/свежеват|апотекар/i, "arch-nl-flayer"], [/повелитель когтя/i, "arch-nl-clawlord"], [/коготь/i, "arch-nl-claw"], [/охотни|разведчик/i, "arch-nl-hunter"],
  [/палач|пытат/i, "arch-nl-torturer"], [/некрокузн/i, "arch-nl-necrosmith"], [/контекар/i, "arch-nl-contekar"], [/отряд ужаса|ужас/i, "arch-nl-terrorsq"]];
// Империум и общие — по имени и группе.
const IMP = [
  [/инквизитор|аколит|дознавател/i, "arch-inquisitor"], [/комиссар/i, "arch-commissar"], [/кулексус|безмолви|пария|сестра тишины/i, "arch-culexus"],
  [/виндикар/i, "arch-vindicare"], [/эверсор/i, "arch-eversor"], [/культ[аы]?\s+смерти|ассасин\s+культа\s+смерти|^ассасин(?:\s|$)/i, "arch-deathcult"], [/каллидус|ассасин|убийц|ванус|венен/i, "arch-assassin"],
  [/серы[йех] рыцар|паладин/i, "arch-greyknight"], [/капеллан|апостол/i, "arch-chaplain"],
  [/библиари|псайкер|чародей|колдун|астропат|видящ|ведьм|хора|мистик/i, "arch-psyker"],
  [/магос|механикус|скитари|секутор|лексмеханик|когитор|электрожрец/i, "arch-magos"], [/техножрец|еретех|технодесант|кузнец|техник|ремесленник/i, "arch-techpriest"],
  [/арбитр|силовик|судья|правосуди|верипекс|кастигатор|проктор|маршал|детектив/i, "arch-arbites"],
  [/сестр|сороритас|целестин|репенти|канонисс|имагифер|диалогус/i, "arch-sororitas"],
  [/благословл|святой|святая|мучени|почитаем/i, "arch-saint"],
  [/кустод|щит-капитан|аллари/i, "arch-custodes"],
  [/капитан ордена|ветеран|терминатор/i, "arch-astartes"], [/караул смерти|ордена астартес|десантник|астартес/i, "arch-astartes-battle"],
  [/штурмовик|темпестус|скион/i, "arch-stormtrooper"], [/гвардеец|солдат|милитарум|офицер|полк/i, "arch-guard"],
  [/проповедник|исповедник|миссионер|фанатик|пилигрим|иерофант/i, "arch-preacher"],
  [/торговец|изгой|пират|контрабанд|наёмник|авантюр|сенешал|пустотный магистр/i, "arch-rogue"], [/крестонос|рыцар|обет/i, "arch-crusader"],
  [/адепт|писарь|учён|летописец|схоласт/i, "arch-adept"], [/кающ|покаян/i, "arch-penance"]
];

/** Ключ иллюстрации для архетипа/элитки: name, group, race, legion (VIII → Повелители Ночи). */
export function archetypeArtKey({ name = "", group = "", race = "", legion = "" } = {}) {
  const text = `${name} ${group}`;
  if (legion === "VIII" || /повелител[иь] ночи/i.test(group)) return NL.find(([re]) => re.test(text))?.[1] || "arch-nl-claw";
  const hit = IMP.find(([re]) => re.test(text));
  if (hit) return hit[1];
  if (/космодесант|астартес/i.test(race)) return "arch-astartes-battle";
  if (/некрон|necron|некронтир|криптек|фаэрон|владыка|гексмарк|король костей|тессеракт|номарх|триарх/i.test(`${race} ${group} ${name}`)) return "banners/banner-necron";
  if (/эльдар|аэльдари|друкхари|арлекин|иннари|экзодит/i.test(`${race} ${group}`)) return "race-aeldari";
  return "";
}
export const archetypeArt = (opts) => artUrl(archetypeArtKey(opts));
