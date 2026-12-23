// «Арсенал Механикум» (книга 13, снимок 712c412f…): абз. 726, 924–925,
// 946, 966, 982, 988, 1052, 1062, 1250–1255, 1273, 1292–1300, 1828, 1935–1940, 1963, 1968.
import test from "node:test";
import assert from "node:assert/strict";
import { SERVITOR_REFLASH_CATALOG, resolveServitorVariants } from "../module/constants/mechanicum-servitors.mjs";
import { SERVITOR_PROFILE_TYPES, renderServitorChoices, resolveServitorChoices as resolve, checkServitorOperator as check,
  recordServitorPlate, isServitorPlate, readServitorPlate } from "../module/mechanicum/servitor-choices.mjs";
import { servitorExample as sample } from "./servitor-choices-fixtures.mjs";

const profession = choices => resolve(["labor-loaded"], choices);
const load = { p0Trade0: "Инженер" };
const pugnis = sample("armed-pugnis", "armed");
const labor = sample("labor-loaded", "labor");
const tech = {
  isOwner: true, name: "Оператор", uuid: "Actor.scribe", items: [],
  system: {
    skills: { medicae: {rank: "knows"}, techUse: {rank: "trained"} },
    groupSkills: { commonLore: [{specialty: "Tech", rank: "trained"}] }
  }
};

test("Каждый паттерн имеет допустимую конфигурацию. Рендер не добавляет полей в сам лист", () => {
  for (const { id, base } of SERVITOR_REFLASH_CATALOG) {
    const choices = sample(id, base);
    const extras = resolve([id], choices);
    assert.ok(extras.ok, id + " " + extras.error);
    const html = renderServitorChoices([id], choices);
    assert.doesNotMatch(html, /\sname=/i);
    for (const k of Object.keys(extras.selectedById[id] ?? {})) {
      assert.ok(html.includes('data-sv-choice="' + k + '"'), id + " " + k);
    }
  }
});

test("База сервитора сохраняет ремёсла при смене программы", () => {
  const base = profession(labor);
  assert.deepEqual(base.baseGroupSkills.map(s => s.specialty), ["Повар", "Плотник"]);
  assert.equal(base.addGroupSkills.at(-1).rank, "veteran");
  assert.equal(base.rarityDelta, 0);
  assert.equal(profession({...labor, mode: "reflash"}).baseGroupSkills.length, 0);
  assert.ok(!profession({...labor, baseTrade0: "Техномат"}).ok);
  assert.ok(!profession({...labor, baseTrade1: "Повар"}).ok);
  assert.ok(!profession({...labor, p0Trade0: "__other__", p0Trade0Custom: "<button>"}).ok);
  assert.doesNotMatch(renderServitorChoices(["labor-loaded"], {...labor, p0Trade0: "__other__", p0Trade0Custom: "<button>"}), /<button>/);
});

test("Архивид и Схизматикал — выборы базовых знаний по таблицам 800–814 и 2032–2052", () => {
  const archivid = resolve([], sample("", "archivid"));
  assert.ok(archivid.ok);
  assert.equal(archivid.baseGroupSkills.length, 12);
  const picks = sample("", "schismatical");
  const schism = resolve([], picks);
  assert.ok(schism.ok);
  assert.equal(schism.baseGroupSkills.length, 13);
  assert.deepEqual(schism.baseTalents, ["Litany of Cleaning (Bolt)", "Litany of Cleaning (Las)"]);
  assert.ok(!resolve([], {...picks, baseLitany1: "Bolt"}).ok);
  assert.ok(!resolve([], {...picks, baseForbidden1: "Механикум"}).ok);
  assert.deepEqual(resolve([], {...picks, mode: "reflash"}).baseTalents, []);
});

test("Досье показывает редкость каждой из семи доступных программ трудового сервитора", () => {
  const html = renderServitorChoices(["labor-loaded"],labor);
  assert.deepEqual(Object.fromEntries(SERVITOR_PROFILE_TYPES.map(([id,,r])=>[id,r])),
    {trade:3,common:3,forbidden:5,scholastic:3,pilot:4,languages:3,exotic:5});
  for (const [id,label,rarity] of SERVITOR_PROFILE_TYPES) {
    assert.ok(html.includes(label));
    assert.equal(profession({p0Type:id}).rarityDelta,rarity-3);
  }
});

test("Профессиональные профили – ранги, языки и изменения редкости относительно базовых +3", () => {
  const forbidden = profession({...load, p0Type: "forbidden", p0Forbidden0: "Механикум"});
  assert.ok(forbidden.ok);
  assert.deepEqual(forbidden.addGroupSkills.map(s => s.rank), ["trained", "knows"]);
  assert.equal(forbidden.rarityDelta, 2);
  assert.equal(profession({p0Type: "pilot", p0Navigation0: "Звёздная", p0Operate0: "Космос"}).rarityDelta, 1);
  assert.ok(!profession({p0Type: "languages", p0Language0: "Тау"}).ok);
  assert.ok(!profession({p0Type: "languages", p0Language0: "Высокий Готик", p0Count: "6"}).ok);
  const x = profession({p0Type: "exotic", p0Exotic0: "Тау", p0Core0: "Бинарный Кант"});
  assert.ok(x.ok);
  assert.equal(x.rarityDelta, 2);
  assert.ok(!profession({p0Type: "exotic", p0Exotic0: "Низкий Готик", p0Core0: "Бинарный Кант"}).ok);
  assert.ok(!profession({...load, p0Type: "common", p0Common0: "Война", p0Common1: "Война"}).ok);
});

test("Многопрофильность требует ГМ, не больше пяти и учитывает наиболее дорогой профиль", t => {
  const prev = globalThis.game;
  t.after(() => { if (prev === undefined) delete globalThis.game; else globalThis.game = prev; });
  globalThis.game = {user: {isGM: false}};
  assert.ok(profession(labor).ok);
  assert.ok(profession({...labor, mode: "reflash"}).ok);
  const many = {...load, profileCount: "5", p1Trade0: "Ювелир", p2Trade0: "Бронник",
    p3Type: "pilot", p3Operate0: "Космос", p3Navigation0: "Звёздная", p4Trade0: "Корабел"};
  assert.ok(!profession(many).ok);
  game.user.isGM = true;
  assert.ok(profession(many).ok);
  assert.equal(profession(many).rarityDelta, 5);
  assert.equal(profession({...many, profileFree: true}).rarityDelta, 1);
  assert.ok(!profession({...many, profileCount: "6"}).ok);
  assert.ok(!profession({...many, p1Trade0: "Инженер"}).ok);
});

test("Ветки и лимиты талантов Пугниса, Клипея, Юпитера и охраны Муниторума", () => {
  const p = choices => resolve(["armed-pugnis"], {...pugnis, ...choices});
  assert.equal(p({}).addTalents.length, 2);
  assert.ok(!p({talent0: pugnis.talent1}).ok);
  assert.ok(!p({talentMode: "single"}).ok);
  assert.ok(!resolve(["armed-jupiter"], pugnis).ok);
  const single = p({talentMode: "single", talent0: "Counter Attack / Контратака"});
  assert.ok(single.ok);
  assert.equal(single.addTalents.length, 1);
  assert.ok(!("talent1" in single.selectedById["armed-pugnis"]));
  assert.equal(resolve(["armed-clipeus"], sample("armed-clipeus","armed")).addTalents.length, 7);
  const guard = resolve(["labor-munitorum-guard"], {...pugnis, mode: "reflash", guardProgram: "armed-pugnis"});
  assert.ok(guard.ok);
  assert.equal(guard.selectedById["labor-munitorum-guard"].talent0, pugnis.talent0);
  assert.ok(!resolve(["labor-munitorum-guard"], {guardProgram:"armed-clipeus"}).ok);
});

test("Катафрон — 16 талантов и 12 повышений навыков с пределом +20", () => {
  const id = "armed-kataphron-breacher";
  const k = sample(id,"armed");
  const plan = resolve([id], k);
  assert.equal(plan.addTalents.length, 16);
  assert.equal(plan.addSkills.awareness, "veteran");
  assert.equal(plan.addSkills.dodge, "veteran");
  assert.equal(plan.addSkills.techUse, "knows");
  assert.ok(!resolve([id], {...k, katSkill11: "dodge"}).ok);
  assert.ok(!resolve([id], {...k, talent0: "Assassin Strike / Удар Ассасина", talent1: "Crushing Blow / Крушащий Удар"}).ok);
  assert.ok(!resolve([id], {...k, talent0: "False Advance / Ложный Натиск", talent1: "Gatekeeper / Привратник"}).ok);
});

test("Мимир получает четыре отдельные бесплатные психосилы одной школы", () => {
  const id = "skull-mimir";
  const picks = sample(id,"skull");
  const powers = resolve([id], picks).addEquipment;
  assert.equal(powers.length, 4);
  assert.ok(powers.every(p => p.type === "psychicPower" && p.system.cost === 0 && p.system.prRequired <= 3));
  assert.ok(!resolve([id], {...picks, mimirPower1: picks.mimirPower0}).ok);
  assert.ok(!resolve([id], {...picks, mimirSchool: "sorcery"}).ok);
  const minor = { mimirPower0: "Spark / Искра", mimirPower1: "Wisp / Светлячок",
    mimirPower2: "Flash / Вспышка", mimirPower3: "Infestation / Нашествие" };
  assert.match(resolve([id], minor).error, /Forbidden Lore/);
  const skull = {system:{groupSkills:{forbiddenLore:[{specialty:"Псайкеры", rank:"knows"}]}}};
  assert.ok(resolve([id], minor, skull).ok);
  assert.ok(!resolve([id], {...minor, mimirPower3:"Sense Presence / Чутьё Присутствия"}, skull).ok);
  skull.system.groupSkills.forbiddenLore[0].rank="trained";
  assert.ok(resolve([id], {...minor, mimirPower3:"Sense Presence / Чутьё Присутствия"}, skull).ok);
});

test("Допуск к операции отличает Медика, Техпользование, Войну и Технологию", () => {
  const op = structuredClone(tech);
  assert.ok(check(op, {mode:"surgery"}).ok);
  assert.ok(check(op, {mode:"reflash"}).ok);
  op.system.groupSkills.commonLore[0].specialty = "Война";
  assert.ok(!check(op, {mode:"surgery"}).ok);
  assert.ok(check(op, {mode:"reflash"}).ok);
  op.system.groupSkills.forbiddenLore = [{specialty: "Mechanicum", rank: "knows"}];
  assert.ok(check(op, {mode:"surgery"}).ok);
  op.system.skills.medicae.rank = "untrained";
  assert.ok(!check(op, {mode:"surgery"}).ok);
  op.system.skills.techUse.rank = "knows";
  assert.ok(!check(op, {mode:"reflash"}).ok);
  const lethal = {mode: "create", ids:["armed-tractoris"], choices:{tractorisSafety:"lethal"}};
  assert.ok(!check(op,lethal).ok);
  op.system.groupSkills.forbiddenLore = [{specialty: "Mechanicum",rank:"trained"}, {specialty:"Астартес", rank:"trained"}];
  assert.ok(check(op,lethal).ok);
});

test("Пластина переносит профиль, но не квалификацию автора. Запись недоступна без собственных знаний", async () => {
  const ids = ["labor-loaded"];
  const ctx = {ids, choices:labor, mode:"reflash", extras:profession(labor), variants:resolveServitorVariants(ids).variants};
  const author = {...structuredClone(tech), createEmbeddedDocuments: async (type, items) => items};
  const receiver = {...structuredClone(tech), uuid:"Actor.reader"};
  assert.ok(!check(receiver, ctx).ok);
  await assert.rejects(recordServitorPlate(author,ctx), /Инженер/);
  author.system.groupSkills.trade = [{specialty:"Engineer",rank:"veteran"}];
  const plate = await recordServitorPlate(author,ctx);
  assert.ok(isServitorPlate(plate));
  assert.equal(readServitorPlate(plate).groups.length,1);
  assert.equal(readServitorPlate(plate).choices.p0Trade0,"Инженер");
  assert.ok(!("baseTrade0" in readServitorPlate(plate).choices));
  assert.ok(!check(receiver,{...ctx,plate}).ok);
  receiver.items.push(plate);
  assert.ok(check(receiver,{...ctx,plate}).ok);
  assert.ok(!check(receiver,{...ctx,plate,extras:profession({p0Trade0:"Плотник"})}).ok);
  receiver.system.skills.techUse.rank="knows";
  assert.ok(!check(receiver,{...ctx,plate}).ok);
  assert.ok(!isServitorPlate({...plate,system:{quantity:0}}));
});

test("Монозадачный сервитор §1303. Пороги навыков и хотбар, повторная подготовка и смена программы", async t => {
  const {prepareSkillsAndXp} = await import("../module/data/derived/character/skills-and-xp.mjs");
  const {executeSkillMacro} = await import("../module/automation/apps/hotbar/executors.mjs");
  const prior = globalThis.game;
  t.after(() => { if (prior === undefined) delete globalThis.game; else globalThis.game = prior; });
  const state = {base:"labor", ids:["labor-monotask"], choices:{monoTrade0:"Инженер"}};
  const system = {
    experience: {total:0},
    characteristics: {int:{total:30}, s:{total:50}, ag:{total:25}},
    skills: {athletics:{rank:"knows"}, acrobatics:{rank:"knows"}},
    groupSkills: {
      trade: [{specialty:"Инженер", rank:"trained"}, {specialty:"Техномат", rank:"trained"}],
      commonLore: [{specialty:"Технология",rank:"knows"}]
    }
  };
  const rolls = [];
  const actor = {id:"mono", system, flags:{"warhammer-dbc":{servitor:state}}, isOwner:true,
    sheet: {_rollSkill: (...args) => rolls.push(args)}};
  globalThis.game = {actors: new Map([[actor.id,actor]]), user:{isGM:false}};
  const ctx = {actor,system,chars:system.characteristics,diseaseAcrobaticsMod:-10,
    buckets:{trait:[],talent:[],psychicPower:[],techPower:[]}};
  const totals = () => {
    prepareSkillsAndXp(ctx);
    const {skills,groupSkills} = system;
    return [skills.athletics.total,skills.acrobatics.total,groupSkills.commonLore[0].total,
      groupSkills.trade[0].total,groupSkills.trade[1].total];
  };
  assert.deepEqual(totals(), [20,-15,0,60,10]);
  assert.deepEqual(totals(), [20,-15,0,60,10]);
  await executeSkillMacro("mono","trade:Инженер");
  await executeSkillMacro("mono","trade:Техномат");
  await executeSkillMacro("mono","athletics");
  assert.deepEqual(rolls.map(r => r[1]), [60,10,20]);
  state.choices={monoTrade0:"__other__",monoTrade0Custom:"Technomat"};
  assert.deepEqual(totals(), [20,-15,0,10,60]);
  state.base="armed";
  assert.deepEqual(totals(), [50,15,30,40,40]);
  state.base="labor";
  state.ids=["labor-loaded"];
  assert.deepEqual(totals(), [50,15,30,40,40]);
  delete actor.flags["warhammer-dbc"].servitor;
  assert.deepEqual(totals(), [50,15,30,40,40]);
});
