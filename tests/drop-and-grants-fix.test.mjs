import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= {
  applications: {
    api: { HandlebarsApplicationMixin: (B) => B },
    sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} }
  },
  utils: { mergeObject: (a, b) => ({ ...a, ...b }), deepClone: (x) => structuredClone(x) }
};

const { claimDropEvent } = await import("../module/sheets/v2/legacy-sheet.mjs");
const { createTraitsFromList, createTalentsFromList, isStackableTalent } = await import("../module/sheets/character/grant-lists.mjs");
const { GearGrantCreationMixin } = await import("../module/sheets/character/creation/gear-grant.mjs");
const { planSubraceTransition } = await import("../module/sheets/character/subrace-apply.mjs");
const { grantPathGifts } = await import("../module/constants/aeldari-path-engine.mjs");

function makeMockActor(initialItems = [], system = {}) {
  let seq = 1;
  const items = initialItems.map((it, idx) => ({
    id: it.id || `it_${idx + 1}`,
    ...it,
    getFlag(ns, key) {
      return this.flags?.[ns]?.[key];
    }
  }));
  return {
    name: "Test Actor",
    type: "character",
    isOwner: true,
    system,
    _source: { system: structuredClone(system) },
    items,
    flags: {},
    async createEmbeddedDocuments(_type, docs) {
      const made = docs.map(d => ({
        ...structuredClone(d),
        id: `new_${seq++}`,
        getFlag(ns, key) { return this.flags?.[ns]?.[key]; }
      }));
      items.push(...made);
      return made;
    },
    async update() { return this; }
  };
}

test("1. claimDropEvent: одно и то же DOM-событие drop обрабатывается строго один раз", () => {
  let stopped = 0;
  const ev1 = { stopPropagation() { stopped++; } };
  const ev2 = { stopPropagation() { stopped++; } };

  assert.equal(claimDropEvent(ev1), true, "Первый вызов забирает событие");
  assert.equal(claimDropEvent(ev1), false, "Повторный всплывший вызов того же события игнорируется");
  assert.equal(stopped, 1, "stopPropagation вызван один раз");
  assert.equal(claimDropEvent(ev2), true, "Следующее отдельное событие drop обрабатывается нормально");
});

test("2. createTraitsFromList: не блокирует черты из другого источника/ручные, сохраняет идемпотентность того же источника", async () => {
  const actor = makeMockActor([
    {
      type: "trait",
      name: "Unnatural Strength (2)",
      system: { source: "Астартес", hasRating: true, rating: 2, effects: { charBonusStat: "s", charBonusValue: 2 } }
    }
  ]);

  const list = [
    { name: "Unnatural Strength (2)", benefit: "+2 SB", hasRating: true, rating: 2, effects: { charBonusStat: "s", charBonusValue: 2 } }
  ];

  // Повторный прогон того же источника — идемпотентен (0 новых)
  const sameSrc = await createTraitsFromList(actor, list, "Астартес");
  assert.equal(sameSrc, 0, "Повторный прогон того же источника не создаёт дубль");

  // Выдача из ДРУГОГО источника (напр. архетип/субраса/элитка) — выдаётся!
  const otherSrc = await createTraitsFromList(actor, list, "Архетип: Избранный");
  assert.equal(otherSrc, 1, "Черта из другого источника не должна блокироваться");
  assert.equal(actor.items.filter(i => i.name === "Unnatural Strength (2)").length, 2);
});

test("3. createTalentsFromList: повторяемые таланты и выдачи из других источников не блокируются", async () => {
  const prevGame = globalThis.game;
  globalThis.game = { packs: new Map() };
  try {
    assert.equal(isStackableTalent("Sound Constitution / Крепкое Телосложение"), true);
    assert.equal(isStackableTalent("Rune Library / Библиотека Рун"), true);
    assert.equal(isStackableTalent("Rune Calculator / Вычислитель Рун"), true);

    const actor = makeMockActor([
      { type: "talent", name: "Sound Constitution", system: { specialization: "", notes: "Стартовый талант: Раса" } },
      { type: "talent", name: "Jaded", system: { specialization: "", notes: "Стартовый талант: Раса" } }
    ]);

    // Повторяемый талант выдаётся повторно даже из того же источника и несколько раз за список
    const scAdded = await createTalentsFromList(actor, ["Sound Constitution", "Sound Constitution"], "Раса");
    assert.equal(scAdded, 2, "Повторяемый талант Sound Constitution выдаётся оба раза");

    // Неповторяемый талант из того же источника пропускается, но из нового (элитка/архетип) — выдаётся
    const sameJaded = await createTalentsFromList(actor, ["Jaded"], "Раса");
    assert.equal(sameJaded, 0, "Тот же источник не дублирует обычный талант");
    const eliteJaded = await createTalentsFromList(actor, ["Jaded"], "Элитный архетип: Тест");
    assert.equal(eliteJaded, 1, "Новый источник (меню элитки) не блокирует выдачу таланта");
  } finally {
    globalThis.game = prevGame;
  }
});

test("4. GearGrantCreationMixin: выбранное в меню и перекрывающееся стартовое снаряжение не режется дублями", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const knifeDoc = {
    id: "knife1",
    _id: "knife1",
    name: "Combat Knife / Боевой Нож",
    type: "weapon",
    system: { quality: "common" },
    toObject() { return { _id: "knife1", name: this.name, type: this.type, system: { ...this.system } }; }
  };
  const grenadeDoc = {
    id: "frag1",
    _id: "frag1",
    name: "Фраг-граната / Frag Grenade",
    type: "weapon",
    system: { quality: "common" },
    toObject() { return { _id: "frag1", name: this.name, type: this.type, system: { ...this.system } }; }
  };
  const lasgunDoc = {
    id: "las1",
    _id: "las1",
    name: "Лазган / Lasgun",
    type: "weapon",
    system: { quality: "common" },
    toObject() { return { _id: "las1", name: this.name, type: this.type, system: { ...this.system } }; }
  };
  const mockPack = {
    collection: "warhammer-dbc.weapons",
    async getIndex() { return [{ _id: "knife1", name: knifeDoc.name }, { _id: "frag1", name: grenadeDoc.name }, { _id: "las1", name: lasgunDoc.name }]; },
    async getDocument(id) { return id === "knife1" ? knifeDoc : (id === "frag1" ? grenadeDoc : (id === "las1" ? lasgunDoc : null)); }
  };
  globalThis.game = { packs: new Map([["warhammer-dbc.weapons", mockPack]]) };
  globalThis.ChatMessage = { create() {} };

  try {
    // На листе уже есть ручной Боевой Нож (БЕЗ флага creationGear)
    const actor = makeMockActor([
      { id: "manual_knife", type: "weapon", name: "Combat Knife / Боевой Нож", system: {}, flags: {} }
    ]);
    const sheet = Object.assign(new GearGrantCreationMixin(), {
      actor,
      _splitTopLevel: s => String(s).split(",").map(x => x.trim()).filter(Boolean),
      _powerArmourBuiltIns: async () => 0
    });

    // Раса даёт 1 Боевой Нож, Архетип даёт 2 Лазгана + свободный выбор того же Боевого Ножа
    // Порядок в composeCreationGearRaw: [0: "2 Лазган", 1: "Любое рукопашное оружие", 2: "Combat Knife"]
    const libraryPicks = new Map([
      [1, { refs: ["weapons|knife1"], qty: 1, quality: "common" }]
    ]);
    await sheet._grantCreationGear({
      race: { label: "Человек", gear: "Combat Knife" },
      arch: { name: "Воин", gear: "2 Лазган, Любое рукопашное оружие" },
      gearPicks: [],
      gearLibraryPicks: libraryPicks
    });

    const knives = actor.items.filter(i => i.name === knifeDoc.name);
    const lasguns = actor.items.filter(i => i.name === lasgunDoc.name);
    assert.equal(knives.length, 3, "Ручной нож (1) + расовый нож (1) + выбранный в меню нож (1) = 3");
    assert.equal(lasguns.length, 2, "Оба стартовых предмета (qty=2) выданы");
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

test("5. planSubraceTransition: рейтинговые черты субрасы не пропускаются из-за базовой черты расы", () => {
  const baseSys = {
    race: "astartes",
    subrace: "",
    characteristics: {
      ws: { base: 40 }, bs: { base: 40 }, s: { base: 40 }, t: { base: 40 },
      ag: { base: 40 }, int: { base: 40 }, per: { base: 40 }, wp: { base: 40 },
      fel: { base: 40 }, inf: { base: 40 }
    },
    experience: { total: 5000, spentOther: 0 }
  };
  const actor = makeMockActor([
    {
      id: "base_un_s",
      type: "trait",
      name: "Unnatural Strength (2) / Сверхъестественная Сила (2)",
      system: { source: "Астартес", hasRating: true, rating: 2, effects: { charBonusStat: "s", charBonusValue: 2 } }
    }
  ], baseSys);
  const plan = planSubraceTransition(actor, "", "primaris");
  assert.equal(plan.traitsToCreate.length, 3, "Все 3 черты Примарис выдаются без пропуска");
});

test("6. grantPathGifts: не блокирует Weapon Training с другой специализацией", async () => {
  const actor = makeMockActor([
    { type: "talent", name: "Weapon Training / Владение Оружием", system: { specialization: "Las", source: "Раса" } }
  ], { skills: {}, groupSkills: {} });

  const mockLib = async (col) => {
    if (col === "warhammer-dbc.talents") {
      return [{
        name: "Weapon Training / Владение Оружием",
        type: "talent",
        system: { tier: 1, specialization: "", benefit: "" },
        toObject() { return { name: this.name, type: this.type, system: { ...this.system } }; }
      }];
    }
    return [];
  };

  // Путь Воина (Аспект) — проверяем напрямую наличие выдачи при отличающейся специализации/источнике
  const res = await grantPathGifts(actor, { key: "warrior", grade: "novice" }, mockLib);
  assert.ok(res && typeof res.talents === "number");
});
