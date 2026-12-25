// module/constants/aeldari-path-rules-lite.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Лёгкий срез правил навыков Путей Аэльдари (~6 КБ вместо 326 КБ лора),
//  используемый в листах/продвижении без синхронной подгрузки полных книг Путей.
//  Синхронизирован с aeldari-paths.mjs и aeldari-path-book.mjs (проверяется тестом).
// ════════════════════════════════════════════════════════════════════════════
import { specialtyMatches } from "./skills.mjs";

const norm = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[–—−]/g, "-").replace(/\s+/g, " ").trim();
const ANY_SPEC = new Set(["все", "all", "любые", "любое", "любой"]);

export const FORBIDDEN_COR_X = {"knows":1,"trained":2,"veteran":3,"expert":4,"mastery":5};

export const PATH_SKILL_INDEX = {"warlock":{"label":"Путь Варлока","friendly":[{"skill":"command"},{"skill":"parry"},{"skill":"psyniscience"}]},"spiritseer":{"label":"Путь Духовидца","friendly":[{"skill":"psyniscience"},{"skill":"techUse"},{"group":"trade","specs":["Jeweler"]}]},"bonesinger":{"label":"Путь Певца Кости","friendly":[{"group":"forbiddenLore","specs":["Bonesinger"]},{"group":"trade","specs":["Musician"]}]},"farseer":{"label":"Путь Провидца","friendly":[{"group":"forbiddenLore","specs":["Heresy","Warp","Daemons","Psykers"]},{"skill":"psyniscience"}]},"wayseer":{"label":"Путь Путевидца","friendly":[{"group":"forbiddenLore","specs":["SercamBelach"]},{"skill":"psyniscience"}]},"banshee":{"label":"Суинмуре (Воющие Баньши)","friendly":[{"skill":"acrobatics"},{"skill":"dodge"},{"group":"forbiddenLore","specs":["Воющие Баньши"]},{"group":"navigation","specs":["Surface"]},{"skill":"parry"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"group":"operate"},{"skill":"psyniscience"}]},"warpspider":{"label":"Кьюанснанар (Варп-Пауки)","friendly":[{"skill":"dodge"},{"group":"forbiddenLore","specs":["Варп-Пауки"]},{"group":"navigation","specs":["Warp"]},{"skill":"intimidate"},{"skill":"parry"},{"skill":"psyniscience"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"skill":"athletics"},{"group":"operate"}]},"scorpion":{"label":"Меантокатх (Жалящие Скорпионы)","friendly":[{"skill":"acrobatics"},{"skill":"athletics"},{"skill":"dodge"},{"group":"forbiddenLore","specs":["Жалящие Скорпионы"]},{"group":"navigation","specs":["Surface"]},{"skill":"parry"},{"skill":"stealth"},{"skill":"survival"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"group":"operate"}]},"avenger":{"label":"Есиккаман/Диал-Маман (Зловещие Мстители)","friendly":[{"skill":"command"},{"skill":"dodge"},{"group":"forbiddenLore","specs":["Зловещие Мстители"]},{"group":"navigation","specs":["Все"]},{"skill":"parry"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"group":"operate"}]},"firedragon":{"label":"Киамкурон (Огненные Драконы)","friendly":[{"skill":"awareness"},{"skill":"dodge"},{"group":"forbiddenLore","specs":["Огненные Драконы"]},{"skill":"logic"},{"group":"navigation","specs":["Surface"]},{"skill":"security"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"group":"linguistics"},{"group":"operate"}]},"eagle":{"label":"Амон Харакхт (Орлиные Пилоты)","friendly":[{"skill":"awareness"},{"group":"forbiddenLore","specs":["Орлиные Пилоты"]},{"skill":"logic"},{"group":"navigation"},{"group":"operate","specs":["Aeronautica"]},{"skill":"techUse"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"skill":"athletics"},{"skill":"dodge"},{"skill":"parry"},{"skill":"sleightOfHand"}]},"swoopinghawk":{"label":"Меарновас/Сииспеираигх (Пикирующие Ястребы)","friendly":[{"skill":"awareness"},{"skill":"dodge"},{"group":"forbiddenLore","specs":["Пикирующие Ястребы"]},{"group":"navigation"},{"group":"operate","specs":["Surface","Aeronautica"]},{"skill":"techUse"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"skill":"athletics"},{"skill":"parry"}]},"shiningspear":{"label":"Иррикшад (Сверкающие Копья)","friendly":[{"skill":"acrobatics"},{"skill":"charm"},{"skill":"command"},{"skill":"dodge"},{"group":"forbiddenLore","specs":["Сверкающие Копья"]},{"group":"operate","specs":["Aeronautica"]},{"skill":"parry"},{"skill":"techUse"}],"forbidden":[{"skill":"commerce"},{"skill":"deceive"},{"skill":"inquiry"},{"skill":"sleightOfHand"},{"skill":"survival"}]},"darkreaper":{"label":"ОтБуанна (Тёмные Жнецы)","friendly":[{"skill":"athletics"},{"skill":"awareness"},{"group":"forbiddenLore","specs":["Темные Жнецы"]},{"skill":"intimidate"},{"skill":"logic"},{"skill":"techUse"}],"forbidden":[{"type":"social","except":[{"skill":"command"},{"skill":"intimidate"}],"exceptText":"Command и Intimidate"},{"skill":"sleightOfHand"}]},"shadowspectre":{"label":"ОтТанн (Теневые Фантомы)","friendly":[{"skill":"acrobatics"},{"skill":"awareness"},{"skill":"dodge"},{"group":"forbiddenLore","specs":["Теневые Фантомы"]},{"group":"navigation","specs":["Surface"]},{"group":"operate","specs":["Aeronautica"]},{"skill":"stealth"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"skill":"athletics"},{"skill":"sleightOfHand"}]},"player":{"label":"Путь Игрока","friendly":[{"skill":"acrobatics"},{"skill":"charm"},{"group":"trade"}],"forbidden":[{"pick":6,"type":"combat"}]},"diplomat":{"label":"Путь Дипломата","friendly":[{"pick":4,"type":"social"},{"group":"commonLore","specs":["Intrigue"]},{"group":"linguistics"},{"group":"scholasticLore","specs":["Heraldry"]},{"group":"trade","specs":["Calligraphy"]}],"forbidden":[{"pick":6,"type":"combat"}]},"command":{"label":"Путь Командования","friendly":[{"skill":"awareness"},{"skill":"command"},{"group":"commonLore","specs":["Tech","War"]},{"skill":"intimidate"},{"group":"navigation","specs":["Surface"]},{"skill":"scrutiny"}],"forbidden":[{"pick":6,"type":"combat"}]},"cultivator":{"label":"Путь Культиватора","friendly":[{"skill":"charm"},{"group":"commonLore","specs":["Orthos","Sai'lanthresh"]},{"group":"forbiddenLore","specs":["Daemons","Heresy"]},{"skill":"psyniscience"},{"group":"scholasticLore","specs":["Occult"]}],"forbidden":[{"skill":"commerce"},{"skill":"intimidate"},{"group":"trade"}]},"healer":{"label":"Путь Лекаря","friendly":[{"group":"forbiddenLore","specs":["Xenobiology"]},{"skill":"interrogate"},{"skill":"medicae"},{"group":"scholasticLore","specs":["Chymistry"]},{"group":"trade","specs":["Chymist"]}],"forbidden":[{"pick":6,"type":"combat"}]},"chronicler":{"label":"Путь Летописца","friendly":[{"group":"commonLore"},{"group":"forbiddenLore"},{"group":"scholasticLore"},{"group":"trade","specs":["Archaeologist","Instructor","Remembrancer"]}],"forbidden":[{"pick":6,"type":"combat"},{"pick":3,"type":"social"}]},"voidfarer":{"label":"Путь Мореплавателя","friendly":[{"group":"commonLore","specs":["Kionash","Orthos"]},{"group":"forbiddenLore","specs":["SercamBelach"]},{"group":"operate","specs":["Voidship"]},{"group":"navigation","specs":["Stellar"]},{"group":"trade","specs":["Shipwright","Voidfarer"]}],"forbidden":[{"pick":7}]},"outcast":{"label":"Путь Изгоя (Отступника)","friendly":[{"pick":6},{"skill":"survival"}],"forbidden":[{"pick":6}]},"celebration":{"label":"Путь Празднования","friendly":[{"skill":"charm"},{"skill":"commerce"},{"group":"trade","specs":["Dancer","Musician","Painter"]}],"forbidden":[{"pick":6,"type":"combat"}]},"damnation":{"label":"Путь Проклятия","allFriendly":true,"allForbidden":true},"awakening":{"label":"Путь Пробуждения","friendly":[{"skill":"psyniscience"}]},"artisan":{"label":"Путь Ремесленника","friendly":[{"group":"trade"}],"forbidden":[{"pick":6,"type":"combat"}]},"mourning":{"label":"Путь Скорби"},"service":{"label":"Путь Служения","friendly":[{"skill":"charm"},{"pick":3}],"forbidden":[{"pick":3}]},"dreams":{"label":"Путь Сновидений","friendly":[{"skill":"psyniscience"}]},"vaul":{"label":"Путь Ваула","friendly":[{"group":"trade"}],"forbidden":[{"pick":6,"type":"combat"}]},"civilPsyker":{"label":"Путь Гражданского Псайкера","friendly":[{"skill":"psyniscience"}]},"goldenRaptors":{"label":"Арисэдар (Золотые Рапторы)","friendly":[{"skill":"acrobatics"},{"group":"forbiddenLore","specs":["Золотые Рапторы"]},{"skill":"parry"},{"group":"trade","specs":["Dancer","Musician"]}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"group":"operate"},{"skill":"psyniscience"}]},"coiledSerpents":{"label":"Сэймаинаарин (Свернувшиеся Змеи)","friendly":[{"group":"forbiddenLore","specs":["Свернувшиеся Змеи"]},{"skill":"intimidate"},{"skill":"scrutiny"},{"skill":"deceive"},{"skill":"psyniscience"}],"forbidden":[{"skill":"charm"},{"skill":"commerce"},{"skill":"inquiry"}]},"ebonTalons":{"label":"Дорча-Гилиарстилл (Черные Когти)","friendly":[{"skill":"athletics"},{"skill":"dodge"},{"group":"forbiddenLore","specs":["Черные Когти"]},{"skill":"parry"},{"skill":"survival"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"group":"operate"}]},"crystalDragons":{"label":"Субарнсубаст-Куром (Кристальные Драконы)","friendly":[{"group":"forbiddenLore","specs":["Xenobiology"]},{"skill":"medicae"},{"group":"navigation","specs":["Surface"]},{"group":"scholasticLore","specs":["Chymistry"]},{"skill":"survival"},{"group":"trade","specs":["Chymist"]}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"group":"operate"}]},"blindingClaws":{"label":"Йиррикиш-Гилиарстилл (Ослепляющие Когти)","friendly":[{"skill":"athletics"},{"skill":"acrobatics"},{"skill":"parry"},{"skill":"survival"}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"}]},"slicingOrbs":{"label":"Буаниркейланн (Рассекающие Сферы)","friendly":[{"skill":"athletics"},{"skill":"acrobatics"},{"skill":"parry"},{"skill":"survival"},{"group":"navigation","specs":["Surface"]}],"forbidden":[{"type":"social","except":[{"skill":"command"}],"exceptText":"Command"},{"group":"operate"}]},"remembrance":{"label":"Путь Воспоминаний","friendly":[{"skill":"charm"},{"skill":"inquiry"},{"group":"trade","specs":["Calligraphy","Instructor","Remembrancer"]}]},"oblivion":{"label":"Путь Забвения","forbidden":[{"skill":"awareness"},{"skill":"deceive"},{"skill":"inquiry"},{"skill":"interrogate"},{"skill":"scrutiny"}]},"exile":{"label":"Путь Изгнанника"},"mindInterpreter":{"label":"Путь Мыслетолкователя","friendly":[{"group":"linguistics"},{"skill":"psyniscience"}]},"solitude":{"label":"Путь Одиночества","friendly":[{"pick":2}]},"panegyric":{"label":"Путь Панегирика","friendly":[{"skill":"charm"},{"group":"scholasticLore","specs":["Heraldry","Legend","Philosophy"]},{"group":"trade","specs":["Musician","Painter","Remembrancer"]}],"forbidden":[{"pick":6,"type":"combat"}]},"titanHelm":{"label":"Путь Рулевого Титана","friendly":[{"group":"operate","specs":["Surface"]},{"group":"scholasticLore","specs":["Heraldry","Legend","Occult"]},{"skill":"techUse"}]},"tears":{"label":"Путь Слез","friendly":[{"skill":"awareness"},{"group":"forbiddenLore","specs":["Psykers","Warp"]},{"skill":"psyniscience"},{"group":"scholasticLore","specs":["Occult"]}],"forbidden":[{"pick":6,"type":"combat"}]}};

const SKILL_TYPES = {
  acrobatics: ["combat"], athletics: ["combat"], command: ["combat", "social"], dodge: ["combat"], medicae: ["combat"],
  parry: ["combat"], psyniscience: ["combat"], stealth: ["combat"], operate: ["combat"],
  charm: ["social"], commerce: ["social"], deceive: ["social"], inquiry: ["social"], interrogate: ["social"],
  intimidate: ["social"], scrutiny: ["social"], linguistics: ["social"]
};
const isType = (id, type) => (SKILL_TYPES[id?.skill || id?.group] || []).includes(type);

export function pathRows(system) {
  const p = system?.paths;
  return Array.isArray(p) ? p : (p ? Object.values(p) : []);
}

export function activeRows(system) {
  const rows = pathRows(system).filter(r => r?.key && Object.prototype.hasOwnProperty.call(PATH_SKILL_INDEX, r.key));
  if (rows.some(r => r.active === true)) return rows.filter(r => r.active === true);
  if (rows.some(r => r.active === false)) return [];
  return rows.length ? [rows[rows.length - 1]] : [];
}

export function skillIdParse(s) {
  const [kind, a, ...rest] = String(s || "").split(":");
  if (kind === "skill") return { skill: a };
  if (kind === "group") { const spec = rest.join(":"); return { group: a, spec: spec && spec !== "*" ? spec : "" }; }
  return null;
}

function tokenMatches(tok, id) {
  if (!tok || !id) return false;
  if (tok.skill) return id.skill === tok.skill;
  if (tok.group) {
    if (id.group !== tok.group) return false;
    if (!tok.specs?.length || tok.specs.some(s => ANY_SPEC.has(norm(s)))) return true;
    return !id.spec || tok.specs.some(s => specialtyMatches(id.spec, s));
  }
  if (tok.type === "social") {
    if (!isType(id, "social")) return false;
    return !(tok.except || []).some(e => tokenMatches(e, id));
  }
  return false;
}

function pickMatches(picks, id) {
  return (picks || []).map(skillIdParse).filter(Boolean).some(p =>
    p.skill ? p.skill === id.skill : (p.group === id.group && (!p.spec || !id.spec || specialtyMatches(id.spec, p.spec))));
}

export function pathSkillStatus(system, id) {
  const out = { friendly: false, forbidden: false, sources: [], corNote: "" };
  for (const row of activeRows(system)) {
    const book = PATH_SKILL_INDEX[row.key];
    if (!book) continue;
    const label = book.label || row.key;
    if (row.key === "damnation" || (book.allFriendly && book.allForbidden)) {
      out.friendly = true;
      out.forbidden = true;
      out.sources.push(label);
      out.corNote = "Путь Проклятия: все навыки на +1 ступень дружественнее, но при взятии дают Cor как Запретные (1+X).";
      continue;
    }
    const f = Boolean(book.allFriendly) || (book.friendly || []).some(t => tokenMatches(t, id)) || pickMatches(row.picks?.f, id);
    const x = Boolean(book.allForbidden) || (book.forbidden || []).some(t => tokenMatches(t, id)) || pickMatches(row.picks?.x, id);
    if (f) out.friendly = true;
    if (x) out.forbidden = true;
    if (f || x) out.sources.push(label);
  }
  return out;
}

export const friendlier = cat => cat === "enemy" ? "neutral" : "ally";
export const forbiddenCor = rank => 1 + (FORBIDDEN_COR_X[rank] || 0);

const RANK_KEYS = ["untrained", "knows", "trained", "veteran", "expert"];
export function calcForbiddenCor(system, id, oldRank, newRank) {
  const o = RANK_KEYS.indexOf(oldRank || "untrained");
  const n = RANK_KEYS.indexOf(newRank || "untrained");
  if (n <= o) return null;
  const st = pathSkillStatus(system, id);
  if (!st.forbidden) return null;
  let gain = 0;
  for (let r = o + 1; r <= n; r++) gain += forbiddenCor(RANK_KEYS[r]);
  return { gain, sources: st.sources };
}
