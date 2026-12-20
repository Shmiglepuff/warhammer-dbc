// Единая русификация отображаемых названий снаряжения.
// Машинные имена Item-документов не изменяются: по ним работают поиск и связи.
import { GEAR_LIBRARY_NAMES } from "./gear-localization-names.mjs";

export const GEAR_NAME_ALIASES = {
  "lasgun":"лазган", "laspistol":"лазпистолет", "long las":"лонглаз",
  "hellgun":"хотшот лазган", "hot shot volley gun":"хотшот залпвинтовка",
  "hotshot pistol":"хотшот пистолет", "autopistol":"автопистолет",
  "bolt pistol":"болт пистолет", "bolter":"болтер", "plasma gun":"плазмаган",
  "plasma pistol":"плазменный пистолет", "plasma cannon":"плазменная пушка",
  "heavy bolter":"тяжёлый болтер", "heavy flamer":"тяжёлый огнемёт",
  "multimelta":"мультимельта", "multi melta":"мультимельта",
  "missile launcher":"ракетница", "lascannon":"лазпушка", "autocannon":"автопушка",
  "shotgun":"двуствольный дробовик", "sniper rifle":"снайперская винтовка",
  "vox legi shotgun":"дробовик вокс леги", "hand flamer":"ручной огнемёт",
  "flamer":"огнемёт", "meltagun":"мельтаган", "plasmagun":"плазмаган",
  "chain sword":"пиломеч", "chain weapon":"цепное оружие", "sword":"меч",
  "poleaxe":"алебарда", "shock weapon":"шоковое оружие", "light bolter":"болтер",
  "power weapon":"силовое оружие", "power sword":"силовой меч",
  "power axe":"силовой топор", "power maul":"силовая палица",
  "force weapon":"психосиловое оружие", "force staff":"психосиловой посох",
  "nemesis force weapon":"психосиловое оружие Немезис",
  "storm bolter":"шторм болтер", "assault bolter":"штурмовой болтер",
  "combi bolter":"комби болтер",
  "heavy bolt pistol":"тяжёлый болт пистолет",
  "bolt rifle":"болт винтовка", "auto bolt rifle":"авто болт винтовка",
  "heavy bolt rifle":"тяжёлая болт винтовка", "shrike bolt rifle":"болт винтовка сорокопут",
  "pyreblaster":"пиробластер",
  "plasma incinerator":"плазменный испепелитель",
  "assault plasma incinerator":"штурмовой плазменный испепелитель",
  "heavy plasma incinerator":"тяжёлый плазменный испепелитель",
  "plasma exterminator":"плазменный экстерминатор",
  "melta rifle":"мельта винтовка", "heavy melta rifle":"тяжёлая мельта винтовка",
  "las fusil":"лаз-фузея", "accelerator autocannon":"ускорительная автопушка",
  "mk x primaris":"мк x примарис",
  "combi flamer":"комби огнемёт", "combi melta":"комби мельта", "combi plasma":"комби плазма",
  "knife":"боевой нож", "combat knife":"боевой нож",
  "astartes combat knife":"боевой нож астартес",
  "frag grenade":"фраг", "frag grenades":"фраг", "frag":"фраг",
  "krak grenade":"крак", "krak grenades":"крак", "krak":"крак",
  "full flak armour":"полная флак броня", "flak armour":"полная флак броня",
  "flak coat":"флак плащ", "flak uniform":"флак униформа", "flak vest":"флак жилет",
  "flak armour flak":"флак шинель", "mesh armour":"ячеистая броня",
  "light carapace":"лёгкий панцирь", "tempestus carapace":"панцирь темпестус",
  "enforcer carapace":"панцирь арбитров", "vulcanized cloak":"вулканизированный плащ",
  "light power armour":"лёгкая силовая броня", "void suit":"пустотный скафандр", "scout armour":"панцирь скаутов",
  "power armour":"силовая броня", "power armour mk iii vii":"силовая броня Mk III–VII",
  "силовая броня сороритас":"силовая броня саббат", "shock maul":"шоковая палица",
  "лёгкая броня госпитальер":"лёгкая силовая броня", "флак ризы":"полная флак броня",
  "флотская униформа":"флак плащ", "пары наручников":"наручники",
  "eviscerator":"эвисцератор", "servo skull":"сервочереп",
  "jump pack":"прыжковый ранец", "grav chute":"гравишют", "gravchute":"гравишют",
  "boarding shield":"абордажный щит", "combat shield":"боевой щит",
  "combi tool":"комби инструмент", "medkit":"аптечка", "vox bead":"вокс бусина",
  "vox caster":"вокс кастер", "loud hailer":"громкоговоритель",
  "magnoculars":"магнокуляры", "rebreather":"ребризер", "cogitator":"когитатор",
  "data slate":"инфопланшет", "dataslate":"инфопланшет",
  "psy focus":"психофокус", "psy-focus":"психофокус", "psychic hood":"психический капюшон",
  "chameleoline cloak":"хамелеолиновый плащ", "narthecium":"нартеций",
  "reductor":"редуктор", "rosarius":"розарий", "signum":"сигнум",
  "robes":"роба", "manacles":"наручники",
  "radium carbine":"радиевый карабин", "galvanic rifle":"гальваническая винтовка",
  "arc rifle":"дуговая винтовка", "radium pistol":"радиевый пистолет",
  "flechette blaster":"флешетный бластер", "phosphor pistol":"фосфорный пистолет",
  "taser goad":"тазерная пика", "transonic blade":"трансзвуковой клинок",
  "shuriken pistol":"сюрикен пистолет", "twin shuriken pistol":"спаренный сюрикен пистолет",
  "monofilament pistol":"мононитевой пистолет", "star pistol":"звёздный пистолет",
  "shuriken catapult":"сюрикен катапульта", "guardian shuriken catapult":"сюрикен катапульта стража",
  "monofilament rifle":"мононитевая винтовка", "ranger rifle":"рейнджерская винтовка",
  "lasblaster":"лазбластер", "lasblaster pistol":"лазбластер пистолет", "pistol lasblaster":"лазбластер пистолет",
  "eldar lasgun":"эльдарский лазган", "eldar raider armor":"эльдарская рейдерская броня",
  "eldar raider armour":"эльдарская рейдерская броня", "ranger mesh armor":"рейнджерская плетёная броня",
  "ranger mesh armour":"рейнджерская плетёная броня", "eldar void armor":"эльдарская пустотная броня",
  "void armor":"пустотный панцирь", "rune armor":"рунная броня", "rune armour":"рунная броня",
  "farseer armour":"броня провидца", "aspect armour":"аспектная броня", "aspect armor":"аспектная броня",
  "guardian armor":"броня стража", "needler pistol":"игольный пистолет", "needler rifle":"игловинтовка",
  "wraithbone staff":"психокостяной посох", "wraithbone weapon":"психокостяное оружие",
  "wraithbone bow":"психокостяной лук", "wraithbone longbow":"психокостяной длинный лук",
  "wraithbone crossbow":"психокостяной арбалет", "wraithbone hand crossbow":"психокостяной ручной арбалет",
  "throwing knife":"метательный нож", "throwing axe":"метательный топор",
  "splinter rifle":"осколочная винтовка", "splinter pistol":"осколочный пистолет",
  "splinter swarm pistol":"осколочный роевой пистолет", "shardcarabine":"осколкарабин",
  "hekatarii blade":"гекатрийский клинок", "hekatrii blade":"гекатрийский клинок",
  "punch dagger":"клинок кулака", "monomolecular blade":"мономолекулярный клинок",
  "wychsuit":"ведьмин костюм", "xenomesh armour":"ксено ячейка", "xeno mesh":"ксено ячейка",
  "xenohide tunic":"туника из ксеношкуры", "kabalite armour":"кабалитская броня",
  "blaster":"бластер", "drukhari autogun":"друкхарийский автоган",
  "drukhari pistol needler":"друкхарийский игольный пистолет",
  "translator rod":"жезл переводчик", "disguise kit":"маскировочный комплект",
  "forgery kit":"подделочный комплект", "comm leach":"комм пиявка",
  "auspex spoofer":"ауспексовая обманка", "chemical laboratory":"хим лаборатория",
  "chemistry analyzer":"анализатор химии", "crystallizer":"кристаллизатор",
  "psychestone":"психокамень", "agaith":"ложное лицо", "dathedhi":"голокостюм",
  "geirgilath":"маска гейргилат",
  // Дополнительное оружие, броня, моды и инструменты из архетипов и рас
  "phosphor blast pistol":"фосфорный бласт-пистолет",
  "blast pistol":"бласт-пистолет",
  "arc maul":"дуговая палица",
  "orthlak duel revolver":"дуэльный револьвер «Ортлак»",
  "bolt revolver":"болт-револьвер",
  "stub revolver":"стаб-револьвер",
  "atrox bolt rifle":"болт-винтовка «Атрокс»",
  "auxiliary grenade launcher":"подствольный гранатомёт",
  "stalker bolter":"болтер «Сталкер»",
  "chainsword":"пиломеч",
  "chainglaive":"пилоглефа",
  "lightning claws":"грозовые когти",
  "power agonizer":"силовой агонайзер",
  "neural whip":"нейрокнут",
  "sacrificial athame":"жертвенный атаме",
  "snare gun":"сетемёт",
  "webber":"паутиномёт",
  "shock shield":"шоковый щит",
  "dragon s breath flamer":"огнемёт «Дыхание Дракона»",
  "dragon s breath pistol":"пистолет «Дыхание Дракона»",
  "dragon s breath":"«Дыхание Дракона»",
  "swooping hawk lasblaster":"лазбластер Пикирующих Ястребов",
  "swooping hawk":"Пикирующих Ястребов",
  "eldar las weapon":"лазерное оружие эльдар",
  "monofilament weapon":"мононитевое оружие",
  "shuriken weapon":"сюрикен-оружие",
  "wraith weapon":"психокостяное оружие",
  "runic weapon":"руническое оружие",
  "digital laser":"пальцевой лазер",
  "digital plasma":"пальцевая плазма",
  "digital needler":"пальцевой игломёт",
  "scorpion tail":"хвост скорпиона",
  "cloudsweeper":"«Разгоняющий Облака»",
  "isitha kasra":"«Исита Касра»",
  "spectral wings":"призрачные крылья",
  "ghostplate armour":"призрачная броня",
  "ghostplate armor":"призрачная броня",
  "skitarii war plate":"боевые латы скитарии",
  "arbites carapace":"панцирь арбитров",
  "scout carapace":"панцирь скаутов",
  "carapace helm":"панцирный шлем",
  "carapace":"панцирь",
  "jack chains":"стальные колодки",
  "xeno hides":"ксеношкуры",
  "cameleoline cloak":"хамелеолиновый плащ",
  "corsair jet pack":"прыжковый ранец корсара",
  "void suit helmet":"шлем пустотного скафандра",
  "void helmet":"пустотный шлем",
  "helmet":"шлем",
  "photo visor":"фотовизор",
  "preysense visor":"охотничий визор",
  "mag boots":"магнитные ботинки",
  "heavy power cable":"тяжёлый силовой кабель",
  "backpack feed":"ранцевая подача",
  "ammo selector":"селектор боеприпасов",
  "pistol grip":"пистолетная рукоять",
  "targeter":"целеуказатель",
  "surgical kit":"хирургический набор",
  "enzyme vat":"ферментный чан",
  "mechanicum implants":"импланты Механикум",
  "spirit stone":"камень душ",
  "bonesinger pattern":"образца Певца Кости",
  "raptor pattern":"образца Раптора",
  "runes of bonesinger":"руны Певца Кости",
  "runes of deception":"руны Обмана",
  "runes of evasion":"руны Уклонения",
  "runes of fleetness":"руны Стремительности",
  "chem injector":"инъектор химии",
  "recoil glove":"перчатка отдачи",
  "stummer":"глушитель звука",
  "hololith":"гололит",
  "retinal display":"ретинальный дисплей",
  "torture tools":"пыточные инструменты",
  "unholy tomes":"запретные тома",
  "mono":"монозаточка",
  "stalker":"«Сталкер»",
  "legion":"Легиона",
  "assault shotgun":"штурмовой дробовик",
  "power rapier":"силовая рапира",
  "carapace chestplate":"панцирный нагрудник",
  "heavy mesh armour":"тяжёлая ячеистая броня",
  "heavy mesh armor":"тяжёлая ячеистая броня",
  "sabbat power armour":"силовая броня «Саббат»",
  "sabbat power armor":"силовая броня «Саббат»",
  "hotshot lasgun":"хотшот лазган",
  "hotshot volleygun":"хотшот залпвинтовка",
  "astartes combat shield":"боевой щит Астартес",
  "glimmersteel blade":"блестящий клинок",
  "agonizer":"агонайзер",
  "ripper gun":"пушка-потрошитель",
  "reinforced flak":"укреплённый флак",
  "flak longcoat":"флак-шинель",
  "smoke grenade":"дымовая граната",
  "smoke grenades":"дымовые гранаты",
  "stun grenade":"оглушающая граната",
  "stun grenades":"оглушающие гранаты",
  "choke grenade":"удушающая граната",
  "choke grenades":"удушающие гранаты",
  "lock shield":"оцепительный щит",
  "mesh undersuit":"ячеистый поддоспешник",
  "dueling laser":"дуэльный лазер",
  "lascarbine":"лазкарабин",
  "storm axe":"штормовая секира",
  "crozius arcanum":"крозиус арканум",
  "autogun":"автоган",
  "pict recorder":"пикт-рекордер",
  "club":"дубинка",
  "multikey":"мультиключ",
  "dartcaster":"дротикомёт",
  "hand crossbow":"ручной арбалет",
  "silencer":"глушитель",
  "syntskin bodyglove":"комбинезон из синтекожи",
  "synskin bodyglove":"комбинезон из синтекожи",
  "stealthed":"скрытное"
};

export const normalizeGearName = value => String(value || "").toLowerCase()
  .replace(/[‑–—']/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const libraryNames = new Map(Object.entries(GEAR_LIBRARY_NAMES));
for (const [en, ru] of Object.entries(GEAR_NAME_ALIASES)) libraryNames.set(normalizeGearName(en), ru);

function findTopLevelSlash(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(" || ch === "[" || ch === "«") depth++;
    else if (ch === ")" || ch === "]" || ch === "»") depth = Math.max(0, depth - 1);
    else if (ch === "/" && depth === 0) return i;
  }
  return -1;
}

export function gearNameRu(raw) {
  const text = String(raw || "").trim();
  if (!text) return "";
  // Режем только двуязычные пары «English / Русское» или «Русское / English» по слешу ВНЕ скобок.
  // Названия вида «Отсеки (Крейсеры/Гранд)» или «Пернатое/Шипованное» сохраняются целиком.
  const slashIdx = findTopLevelSlash(text);
  if (slashIdx > 0) {
    const left = text.slice(0, slashIdx).trim();
    const right = text.slice(slashIdx + 1).trim();
    if (left && right) {
      const leftCore = left.replace(/\([^)]*\)/g, "").trim();
      const rightCore = right.replace(/\([^)]*\)/g, "").trim();
      const leftHasRu = /[а-яё]/i.test(leftCore);
      const leftHasEn = /[a-z]/i.test(leftCore);
      const rightHasRu = /[а-яё]/i.test(rightCore);
      const rightHasEn = /[a-z]/i.test(rightCore);
      if (!leftHasRu && leftHasEn && rightHasRu) return right;
      if (leftHasRu && !rightHasRu && rightHasEn) return left;
    }
  }
  return libraryNames.get(normalizeGearName(text)) || text;
}

// Ленивая компиляция ~350 RegExp: не тратим время на старте Foundry, пока gearTextRu не вызвана.
let _sortedEntries = null;
function getSortedEntries() {
  if (_sortedEntries) return _sortedEntries;
  _sortedEntries = [...libraryNames.entries()]
    .filter(([en]) => en.length >= 3)
    .sort((a, b) => b[0].length - a[0].length)
    .map(([en, ru]) => [
      new RegExp(`(?<![\\p{L}\\p{N}])${en.split(" ").map(p => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s\\-‑–']+?")}(?![\\p{L}\\p{N}])`, "giu"),
      ru
    ]);
  return _sortedEntries;
}

export function gearTextRu(raw) {
  let out = String(raw || "");
  if (!out) return "";
  for (const [re, ru] of getSortedEntries()) out = out.replace(re, ru);
  out = out
    .replace(/(?<![\p{L}\p{N}])L\.\s*/gu, "Л. ")
    .replace(/\bCombi-(?=[\p{L}])/giu, "Комби-")
    .replace(/\bPower(?=\s*\/|\s+[\p{L}])/giu, "Силовое")
    .replace(/\bVoid\b/gi, "Пустот.")
    .replace(/\bFeed\b/gi, "подача")
    .replace(/\bIntimidate\b/gi, "Запугивание")
    .replace(/\bBest\.?Q\b/gi, "Лучш.К")
    .replace(/\bGood\.?Q\b/gi, "Хор.К")
    .replace(/\bPoor\.?Q\b/gi, "Плох.К")
    .replace(/\bComm(?:on)?\.?Q\b/gi, "Обычн.К")
    .replace(/\bArts\.?Q\b/gi, "Маст.К");
  return out;
}
