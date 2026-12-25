// tests/world-sync.test.mjs
// Юнит- и интеграционные тесты автообновления готовых персонажей и элиток (module/seed/world-sync.mjs).

import test from "node:test";
import assert from "node:assert/strict";

import {
  ELITE_RENAMES,
  ITEM_RENAMES,
  buildCanonicalCatalog,
  loadCanonicalCatalog,
  planActorSync,
  syncActorFromLibraries,
  syncWorldActors
} from "../module/seed/world-sync.mjs";

const NS = "warhammer-dbc";

/** Применить план обновления к mock-актёру (для проверки идемпотентности). */
function applyPlanToMockActor(actor, plan) {
  // Dot-path helper
  const setPath = (obj, path, val) => {
    const parts = path.split(".");
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = JSON.parse(JSON.stringify(val));
  };
  for (const [k, v] of Object.entries(plan.actorPatch)) setPath(actor, k, v);
  for (const u of plan.itemUpdates) {
    const item = actor.items.find(i => i.id === u._id);
    if (!item) continue;
    for (const [k, v] of Object.entries(u)) {
      if (k === "_id") continue;
      if (k.includes(".")) setPath(item, k, v);
      else item[k] = JSON.parse(JSON.stringify(v));
    }
  }
  if (plan.itemDeletes.length) {
    const del = new Set(plan.itemDeletes);
    actor.items = actor.items.filter(i => !del.has(i.id));
  }
  let seq = 100;
  for (const c of plan.itemCreates) {
    actor.items.push({ ...JSON.parse(JSON.stringify(c)), id: `created_${seq++}` });
  }
}

test("1. Оружие, броня и переименования: обновляет статы из реальных библиотек и сохраняет состояние игрока", async () => {
  const catalog = await loadCanonicalCatalog();

  const actor = {
    name: "Брат Кастор",
    type: "character",
    system: { eliteArchetypes: [], eliteArchetype: "" },
    items: [
      {
        id: "w1",
        name: "Heavy Psycannon / Тяжёлая Психопушка",
        type: "weapon",
        img: "icons/svg/sword.svg",
        system: {
          weaponClass: "heavy",
          weaponType: "exotic",
          range: 150,
          damage: "3d10+12",
          damageType: "rending",
          penetration: 6,
          magazineCur: 180,
          magazineMax: 200,
          equipped: true,
          quality: "good",
          loadedAmmoId: "ammo_psycannon_1",
          book: "toad"
        }
      },
      {
        id: "a1",
        name: "Nemesis Dreadknight / Немезис Дредноут Рыцарь",
        type: "armor",
        img: "icons/svg/shield.svg",
        system: {
          armorType: "power",
          head: 16,
          body: 16,
          leftArm: 16,
          rightArm: 16,
          leftLeg: 16,
          rightLeg: 16,
          strengthBonus: 20,
          unS: 4,
          maxAgility: 30,
          ablative: { value: 30, max: 40 },
          equipped: true,
          quality: "best",
          book: "toad"
        }
      },
      {
        id: "custom1",
        name: "Реликтовый Клинок Капитана (Хоумбрю)",
        type: "weapon",
        img: "worlds/my/sword.webp",
        system: { damage: "2d10+10", penetration: 8, equipped: true }
      }
    ]
  };

  const plan = planActorSync(actor, catalog);
  assert.equal(plan.stats.itemsUpdated, 2);
  assert.equal(plan.stats.itemsRenamed, 2);

  const wUpd = plan.itemUpdates.find(u => u._id === "w1");
  assert.ok(wUpd, "Heavy Psycannon updated");
  assert.equal(wUpd.name, "Heavy Psycannon / Тяжёлая Псипушка");
  assert.equal(wUpd["system.range"], 120);
  assert.equal(wUpd["system.magazineMax"], 120);
  assert.equal(wUpd["system.magazineCur"], 120, "magazineCur мягко клампится до нового magazineMax");
  assert.equal(wUpd["system.book"], "throne");
  assert.equal("system.equipped" in wUpd, false, "equipped не трогается");
  assert.equal("system.quality" in wUpd, false, "quality не трогается");
  assert.equal("system.loadedAmmoId" in wUpd, false, "loadedAmmoId не трогается");

  const aUpd = plan.itemUpdates.find(u => u._id === "a1");
  assert.ok(aUpd, "Nemesis Dreadknight updated");
  assert.equal(aUpd.name, "Nemesis Dreadknight / Немезис Дреднайт");
  assert.equal(aUpd["system.head"], 0);
  assert.equal(aUpd["system.body"], 24);
  assert.equal(aUpd["system.strengthBonus"], 40);
  assert.equal(aUpd["system.unS"], 8);
  assert.equal(aUpd["system.ablative.max"], 50);
  assert.equal("system.ablative.value" in aUpd, false, "Потраченные аблативные раны игрока (30) сохраняются");
  assert.equal("system.equipped" in aUpd, false);
  assert.equal("system.quality" in aUpd, false);

  assert.equal(plan.itemUpdates.find(u => u._id === "custom1"), undefined, "Хоумбрю-предмет не трогается");

  // Идемпотентность: повторный прогон даёт 0 изменений.
  applyPlanToMockActor(actor, plan);
  const second = planActorSync(actor, catalog);
  assert.equal(second.itemUpdates.length, 0);
  assert.equal(second.itemCreates.length, 0);
  assert.equal(second.itemDeletes.length, 0);
  assert.deepEqual(second.actorPatch, {});
});

test("2. Импланты, таланты со специализацией, параметрические черты и психосилы сохраняют личные поля", async () => {
  const catalog = await loadCanonicalCatalog();

  const actor = {
    name: "Псайкер-Библиарий",
    type: "character",
    system: { eliteArchetypes: [], eliteArchetype: "" },
    items: [
      {
        id: "imp1",
        name: "Psi-Booster / Пси-Усилитель",
        type: "implant",
        system: { installed: true, effect: "Устаревший текст", description: "Старое описание", book: "toad" }
      },
      {
        id: "tal1",
        name: "Weapon Training / Владение Оружием",
        type: "talent",
        system: { specialization: "Болтеры", tier: 9, benefit: "Старый текст", granted: true }
      },
      {
        id: "tr1",
        name: "Unnatural Strength (+4) / Сверхъест. Сила",
        type: "trait",
        system: { hasRating: true, rating: 4, benefit: "Старый текст", effects: { charBonusStat: "s", charBonusValue: 4 } }
      },
      {
        id: "psy1",
        name: "Storm of the Emperor's Wrath / Буря Гнева Императора",
        type: "psychicPower",
        system: { damage: "1d10+PR", sustained: true, prRequired: 1, description: "Старое" }
      }
    ]
  };

  const plan = planActorSync(actor, catalog);

  const impUpd = plan.itemUpdates.find(u => u._id === "imp1");
  assert.ok(impUpd, "Psi-Booster updated");
  assert.equal("system.installed" in impUpd, false, "Статус установки импланта (installed) не затирается");
  assert.equal(impUpd["system.book"], "throne");

  const talUpd = plan.itemUpdates.find(u => u._id === "tal1");
  if (talUpd) {
    assert.equal("system.specialization" in talUpd, false, "Выбранная специализация «Болтеры» сохраняется");
    assert.equal("system.granted" in talUpd, false, "Метка granted сохраняется");
  }

  const trUpd = plan.itemUpdates.find(u => u._id === "tr1");
  if (trUpd) {
    assert.equal("system.rating" in trUpd, false, "Рейтинг параметрической черты не затирается");
    assert.equal("system.effects" in trUpd, false, "Эффекты параметрической черты не затираются");
  }

  const psyUpd = plan.itemUpdates.find(u => u._id === "psy1");
  assert.ok(psyUpd, "Storm of the Emperor's Wrath matched despite apostrophe/RU variance");
  assert.equal(psyUpd["system.damage"], "2d10+2×PR");
  assert.equal("system.sustained" in psyUpd, false, "Флаг поддержания (sustained) сохраняется");
});

test("3. Обновление Элитного Архетипа (Загонщик PDF и переименование Орден Сигиллитов → Сигиллит)", async () => {
  const catalog = await loadCanonicalCatalog();
  const zagonArch = catalog.elitesByName.get("загонщик");
  assert.ok(zagonArch && zagonArch.traits.length >= 3);

  const actor = {
    name: "Псарь Волка",
    type: "character",
    system: {
      eliteArchetypes: [{ name: "Загонщик", xp: 3000, order: 0 }],
      eliteArchetype: "Загонщик",
      experience: { spentElite: 3000 },
      wounds: { value: 18, max: 18 }
    },
    items: [
      {
        id: "mk_zag",
        name: "Элитный архетип: Загонщик",
        type: "trait",
        img: "icons/svg/upgrade.svg",
        flags: { [NS]: { eliteGrant: "Загонщик", eliteMarker: { wounds: 0, cor: 0, ins: 0 } } },
        system: { benefit: "Старый текст Загонщика", source: "Элитный архетип", effects: { charValueBonuses: [{ stat: "per", value: 1 }] } }
      },
      {
        id: "old_tr_1",
        name: "Устаревший Трейт Старого Загонщика",
        type: "trait",
        flags: { [NS]: { eliteGrant: "Загонщик" } },
        system: { benefit: "Старая версия до PDF", source: "Элитный архетип: Загонщик" }
      }
    ]
  };

  const plan = planActorSync(actor, catalog);
  assert.equal(plan.stats.elitesSynced, 1);
  assert.equal(plan.stats.markerUpdated, 1);
  assert.equal("system.experience.spentElite" in plan.actorPatch, false, "Потраченный XP игрока не трогается");

  // Атомарная замена 1-в-1 устаревшего спец-трейта + создание остальных новых трейтов из PDF.
  const swapped = plan.itemUpdates.find(u => u._id === "old_tr_1");
  assert.ok(swapped, "Устаревший спец-трейт заменён атомарно на месте");
  assert.equal(plan.itemCreates.length, zagonArch.traits.length - 1, "Добавлены все остальные новые черты Загонщика из PDF");
  assert.equal(plan.itemDeletes.length, 0);

  // Идемпотентность после применения
  applyPlanToMockActor(actor, plan);
  const second = planActorSync(actor, catalog);
  assert.equal(second.itemUpdates.length, 0);
  assert.equal(second.itemCreates.length, 0);
  assert.equal(second.itemDeletes.length, 0);
  assert.deepEqual(second.actorPatch, {});

  // Проверка переименования Орден Сигиллитов / Сигиллит → Последователь Ордена Сигиллитов
  const sigActor = {
    name: "Агент Малкадора",
    type: "character",
    system: {
      eliteArchetypes: [{ name: "Сигиллит", xp: 4000, order: 0 }],
      eliteArchetype: "Сигиллит"
    },
    items: [
      {
        id: "mk_sig",
        name: "Элитный архетип: Сигиллит",
        type: "trait",
        img: "icons/svg/upgrade.svg",
        flags: { [NS]: { eliteGrant: "Сигиллит", eliteMarker: { wounds: 0, cor: 0, ins: 0 } } },
        system: { benefit: "Старое", source: "Элитный архетип", effects: { charValueBonuses: [] } }
      }
    ]
  };
  const sigPlan = planActorSync(sigActor, catalog);
  assert.equal(sigPlan.actorPatch["system.eliteArchetype"], "Последователь Ордена Сигиллитов");
  assert.equal(sigPlan.actorPatch["system.eliteArchetypes"][0].name, "Последователь Ордена Сигиллитов");
  const sigMk = sigPlan.itemUpdates.find(u => u._id === "mk_sig");
  assert.equal(sigMk.name, "Элитный архетип: Последователь Ордена Сигиллитов");
  assert.equal(sigMk[`flags.${NS}.eliteGrant`], "Последователь Ордена Сигиллитов");
  assert.equal(sigPlan.itemCreates.length, 1, "Каноничный трейт Магия Сигиллитов добавлен");
});

test("4. Выбор характеристики «WS или BS», дельта фиксированных Ран и защита lockSync", () => {
  const catalog = buildCanonicalCatalog({
    elites: [{
      name: "Рыцарь Теста",
      charBonus: "+10 WS или BS, +5 Ран",
      freeTraits: "Unnatural S (+2)",
      gear: "Силовой Меч",
      traits: [["Iron Oath / Железная Клятва", "Новый текст клятвы."]]
    }],
    eliteTraits: [{
      name: "Iron Oath / Железная Клятва",
      type: "trait",
      folder: "Рыцарь Теста",
      system: { benefit: "Новый текст клятвы.", source: "Элитный архетип: Рыцарь Теста", effects: {} }
    }],
    weapons: [{
      name: "Болтер",
      type: "weapon",
      system: { damage: "1d10+9", penetration: 4 }
    }]
  });

  const actor = {
    name: "Дуэлянт",
    type: "character",
    system: {
      eliteArchetypes: [{ name: "Рыцарь Теста", xp: 1000, order: 0 }],
      eliteArchetype: "Рыцарь Теста",
      wounds: { value: 12, max: 15 }
    },
    items: [
      {
        id: "mk1",
        name: "Элитный архетип: Рыцарь Теста",
        type: "trait",
        img: "icons/svg/upgrade.svg",
        flags: { [NS]: { eliteGrant: "Рыцарь Теста", eliteMarker: { wounds: 3, cor: 0, ins: 0 } } },
        system: { benefit: "Старое", source: "Элитный архетип", effects: { charValueBonuses: [{ stat: "bs", value: 5 }] } }
      },
      {
        id: "un_s",
        name: "Unnatural S (+1) / Сверхъест. Сила",
        type: "trait",
        flags: { [NS]: { eliteGrant: "Рыцарь Теста" } },
        system: { benefit: "+1 к бонусу S (Unnatural).", source: "Элитный архетип", effects: { charBonusStat: "s", charBonusValue: 1 } }
      },
      {
        id: "locked_wep",
        name: "Болтер",
        type: "weapon",
        flags: { [NS]: { lockSync: true } },
        system: { damage: "9d10+99", penetration: 20 }
      }
    ]
  };

  const plan = planActorSync(actor, catalog);
  const mkUpd = plan.itemUpdates.find(u => u._id === "mk1");
  assert.deepEqual(mkUpd["system.effects.charValueBonuses"], [{ stat: "bs", value: 10 }], "Выбранная игроком BS сохранена с новым бонусом +10");
  assert.equal(plan.actorPatch["system.wounds.max"], 17, "Дельта Ран +2 (+3 → +5) применена к max");
  assert.equal(plan.actorPatch["system.wounds.value"], 14, "Дельта Ран +2 применена к value");
  assert.equal(mkUpd[`flags.${NS}.eliteMarker`].wounds, 5);

  const unUpd = plan.itemUpdates.find(u => u._id === "un_s");
  assert.equal(unUpd["system.effects.charBonusValue"], 2, "Фиксированный Unnatural S (+1 → +2) обновлён");
  assert.equal(plan.itemUpdates.find(u => u._id === "locked_wep"), undefined, "Предмет с lockSync=true пропущен");
  assert.equal(plan.stats.skippedLocked, 1);

  // Актёр с lockSync=true полностью пропускается
  const lockedActor = { ...actor, flags: { [NS]: { lockSync: true } } };
  const lockedPlan = planActorSync(lockedActor, catalog);
  assert.equal(lockedPlan.itemUpdates.length, 0);
  assert.equal(lockedPlan.itemCreates.length, 0);
  assert.equal(lockedPlan.stats.skippedLocked, 1);
});

test("5. syncWorldActors: обновляет актёров мира и непривязанные токены (не дублируя привязанные) и шлёт шёпот ГМу", async () => {
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;
  const prevChat = globalThis.ChatMessage;

  const calls = { actorUpdates: 0, itemUpdates: 0, chats: [], toasts: [] };
  const makeRuntimeActor = (name, itemDamage) => ({
    name,
    type: "character",
    isOwner: true,
    system: { eliteArchetypes: [], eliteArchetype: "" },
    items: [
      {
        id: "w1",
        name: "Sublimator / Сублиматор",
        type: "weapon",
        system: { range: 20, magazineMax: 4, magazineCur: 4, damage: itemDamage, book: "toad" }
      }
    ],
    async update() { calls.actorUpdates++; },
    async updateEmbeddedDocuments(_type, upds) { calls.itemUpdates += upds.length; },
    async createEmbeddedDocuments() {},
    async deleteEmbeddedDocuments() {}
  });

  const worldActor = makeRuntimeActor("Рыцарь Титана", "2d10+16");
  const unlinkedTokenActor = makeRuntimeActor("Паладин (токен)", "2d10+16");
  const linkedTokenActor = makeRuntimeActor("Дубль-привязанный", "2d10+16");

  globalThis.game = {
    user: { id: "gm1", isGM: true },
    users: [{ id: "gm1", isGM: true }],
    system: { version: "0.2.1" },
    actors: [worldActor],
    scenes: [
      {
        name: "Корабль-Крепость",
        tokens: [
          { name: "Паладин", actorLink: false, actor: unlinkedTokenActor },
          { name: "Рыцарь Титана", actorLink: true, actor: linkedTokenActor }
        ]
      }
    ]
  };
  globalThis.ui = { notifications: { info: (m) => calls.toasts.push(m), warn: () => {}, error: () => {} } };
  globalThis.ChatMessage = { create: async (d) => { calls.chats.push(d); } };

  try {
    const rep = await syncWorldActors({ reason: "upgrade", fromVersion: "0.1.1", toVersion: "0.2.1" });
    assert.equal(rep.actorsChecked, 2, "Проверен 1 актёр мира + 1 непривязанный токен (привязанный не дублировался)");
    assert.equal(rep.actorsUpdated, 1);
    assert.equal(rep.tokensUpdated, 1);
    assert.equal(rep.itemsUpdated, 2);
    assert.equal(calls.itemUpdates, 2);
    assert.equal(calls.chats.length, 1, "Отправлен один шёпот-отчёт ГМу");
    assert.deepEqual(calls.chats[0].whisper, ["gm1"]);
    assert.match(calls.chats[0].content, /v0\.1\.1.*v0\.2\.1/);
  } finally {
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
    globalThis.ChatMessage = prevChat;
  }
});

test("6. syncActorFromLibraries: проверяет права доступа (не-владелец и не-ГМ блокируется)", async () => {
  const prevGame = globalThis.game;
  globalThis.game = { user: { isGM: false } };
  try {
    const res = await syncActorFromLibraries({ name: "Чужой", isOwner: false, items: [] }, { notify: false });
    assert.equal(res.changed, false);
  } finally {
    globalThis.game = prevGame;
  }
});

test("7. planActorSync: автоматически очищает фантомные склонности leadership и inf у существующих персонажей", () => {
  const catalog = buildCanonicalCatalog({});
  const actor = {
    name: "Кесарион",
    type: "character",
    system: { aptitudes: ["ws", "leadership", "offence", "inf", "Лидерство", "Влияние (Inf)"] },
    items: []
  };
  const plan = planActorSync(actor, catalog);
  assert.deepEqual(plan.actorPatch["system.aptitudes"], ["ws", "offence"]);
});

test("8. planActorSync: при обновлении силовой брони сохраняет состояние снятого шлема и особенностей брони", async () => {
  const catalog = await loadCanonicalCatalog();
  const actor = {
    name: "Брат Варион",
    type: "character",
    system: { eliteArchetypes: [], eliteArchetype: "" },
    items: [
      {
        id: "pa_sync_1",
        name: "Nemesis Dreadknight / Немезис Дредноут Рыцарь",
        type: "armor",
        img: "icons/svg/shield.svg",
        system: {
          armorType: "power",
          head: 16,
          body: 16,
          leftArm: 16,
          rightArm: 16,
          leftLeg: 16,
          rightLeg: 16,
          strengthBonus: 20,
          unS: 4,
          maxAgility: 30,
          equipped: true,
          quality: "best",
          book: "toad",
          helmetOff: true,
          armourHistories: [{ id: "pristine", table: "scars", roll: 10 }],
          pristineSoiled: true,
          reconstructedMods: [{ zone: "body", roll: 9 }],
          chosenGod: "khorne",
          heroTrance: true,
          unknownRoll: 4,
          retreatCount: 2
        }
      }
    ]
  };

  const plan = planActorSync(actor, catalog);
  const aUpd = plan.itemUpdates.find(u => u._id === "pa_sync_1");
  assert.ok(aUpd, "Канонические поля брони обновились");
  for (const field of [
    "helmetOff",
    "armourHistories",
    "pristineSoiled",
    "reconstructedMods",
    "chosenGod",
    "heroTrance",
    "unknownRoll",
    "retreatCount"
  ]) {
    assert.equal(`system.${field}` in aUpd, false, `Поле экземпляра system.${field} не затирается при синхронизации`);
  }
});

test("9. planActorSync: синхронизирует структурированные эффекты и поля психосил, сохраняя runtime-состояние поддержания", async () => {
  const catalog = await loadCanonicalCatalog();
  const actor = {
    name: "Библиарий-Эпистолярий",
    type: "character",
    system: { eliteArchetypes: [], eliteArchetype: "" },
    items: [
      {
        id: "psy_sync_1",
        name: "Godkin / Богорождённый",
        type: "psychicPower",
        img: "icons/svg/daze.svg",
        system: {
          discipline: "librarium",
          powerType: "infusion",
          prRequired: 7,
          cost: 750,
          book: "",
          requirement: "",
          duration: "",
          targetMode: "",
          extraTypes: [],
          effects: {
            charBonusStat: "", charBonusValue: 0, charBonuses: [],
            armourAll: 0, fearRating: 0, sizeMod: 0, grantedTraits: ""
          },
          // Runtime-поля экземпляра (НЕ должны затираться)
          isSustained: true,
          cycleFree: true,
          manifestedEPR: 8,
          manifestedBPR: 7,
          manifestedDoS: 4,
          notes: "Личная пометка игрока"
        }
      },
      {
        id: "psy_custom_1",
        name: "Авторский Вихрь Хоумбрю",
        type: "psychicPower",
        img: "icons/svg/daze.svg",
        system: {
          discipline: "telekinesis",
          damage: "3d10+PR",
          effects: { armourFormula: "PR" }
        }
      }
    ]
  };

  const plan = planActorSync(actor, catalog);
  const pUpd = plan.itemUpdates.find(u => u._id === "psy_sync_1");
  assert.ok(pUpd, "Каноническая психосила Godkin получила обновление из библиотеки");
  assert.equal(pUpd["system.book"], "core");
  assert.equal(pUpd["system.duration"], "PR Раундов");
  assert.equal(pUpd["system.targetMode"], "self");
  assert.ok(pUpd["system.requirement"].includes("Might of Heroes"));
  assert.equal(pUpd["system.effects"]?.ablativeFormula, "3*PR");

  // Runtime-поля экземпляра и личные заметки не тронуты
  for (const field of ["isSustained", "cycleFree", "manifestedEPR", "manifestedBPR", "manifestedDoS", "notes"]) {
    assert.equal(`system.${field}` in pUpd, false, `Runtime-поле system.${field} не затирается при синхронизации`);
  }

  // Кастомная хоумбрю-психосила не тронута
  assert.equal(plan.itemUpdates.find(u => u._id === "psy_custom_1"), undefined, "Хоумбрю-психосила не тронута");

  // Идемпотентность
  applyPlanToMockActor(actor, plan);
  const second = planActorSync(actor, catalog);
  assert.equal(second.itemUpdates.length, 0);
});

test("10. Защита ручных правок (manualFields) и веса: Когитатор 1 кг вместо 20 кг и кастомные поля не сбрасываются при world-sync", async () => {
  const { WarhammerItem } = await import("../module/documents/item.mjs");
  const { collectManualFieldsFromUpdate, formatManualFieldLabels } = await import("../module/helpers/item-manual-fields.mjs");

  const catalog = await loadCanonicalCatalog();

  // 1) Регрессия: игрок изменил вес Когитатора с 20 на 1 (Good.Q миниатюризация) — _preUpdate фиксирует manualFields
  const cogItem = new WarhammerItem();
  cogItem.parent = { documentName: "Actor" };
  cogItem.type = "tool";
  cogItem.name = "Cogitator / Когитатор";
  cogItem.system = { weight: 20, quality: "good", quantity: 1, availability: 1, description: "База" };
  cogItem.flags = {};
  const editPatch = { system: { weight: 1, quantity: 2, quality: "best", availability: 1 } };
  await cogItem._preUpdate(editPatch, {}, "player1");
  assert.deepEqual(
    editPatch.flags?.[NS]?.manualFields,
    ["weight"],
    "В manualFields фиксируется только реально изменённое статическое поле weight (не quantity/quality/неизменённая availability)"
  );

  // Системный вызов world-sync (options.whWorldSync=true) НЕ записывает поля в manualFields
  const syncPatch = { system: { description: "Новое описание из библиотеки" } };
  await cogItem._preUpdate(syncPatch, { whWorldSync: true }, "gm1");
  assert.equal(syncPatch.flags?.[NS]?.manualFields, undefined);

  // 2) Проверка planActorSync:
  //    a) Когитатор с уже изменённым весом 1 кг БЕЗ флага manualFields (наследие до патча) — вес 1 кг НЕ сбрасывается на 20!
  //    b) Когитатор с manualFields=["weight"] и весом 0 кг (встроенный) — вес 0 кг НЕ сбрасывается на 20!
  //    c) Оружие с manualFields=["damage","description"] — урон и описание игрока сохраняются, а нетронутый book обновляется!
  const actor = {
    name: "Техножрец-Эксплоратор",
    type: "character",
    system: { eliteArchetypes: [], eliteArchetype: "" },
    items: [
      {
        id: "cog_legacy",
        name: "Cogitator / Когитатор",
        type: "tool",
        system: { toolCategory: "general", availability: 1, weight: 1, quality: "good", book: "" }
      },
      {
        id: "cog_zero",
        name: "Cogitator / Когитатор",
        type: "tool",
        flags: { [NS]: { manualFields: ["weight"] } },
        system: { toolCategory: "general", availability: 1, weight: 0, quality: "best", book: "" }
      },
      {
        id: "w_custom",
        name: "Heavy Psycannon / Тяжёлая Псипушка",
        type: "weapon",
        flags: { [NS]: { manualFields: ["damage", "description", "weight"] } },
        system: {
          weaponClass: "heavy",
          weaponType: "exotic",
          range: 150,
          damage: "4d10+20",
          weight: 5,
          description: "Кастомная реликвия игрока",
          book: "toad"
        }
      }
    ]
  };

  const plan = planActorSync(actor, catalog);

  const legacyUpd = plan.itemUpdates.find(u => u._id === "cog_legacy");
  if (legacyUpd) {
    assert.equal("system.weight" in legacyUpd, false, "Ретроактивная защита: ненулевой вес Когитатора (1 кг) не сбрасывается на 20 кг");
  }
  const zeroUpd = plan.itemUpdates.find(u => u._id === "cog_zero");
  if (zeroUpd) {
    assert.equal("system.weight" in zeroUpd, false, "Вес 0 кг с manualFields=['weight'] не сбрасывается на 20 кг");
  }
  const wUpd = plan.itemUpdates.find(u => u._id === "w_custom");
  assert.ok(wUpd, "Нетронутые библиотечные поля оружия (book/range) продолжают обновляться");
  assert.equal("system.damage" in wUpd, false, "Ручной урон не затирается");
  assert.equal("system.description" in wUpd, false, "Ручное описание не затирается");
  assert.equal("system.weight" in wUpd, false, "Ручной вес не затирается");
  assert.equal(wUpd["system.book"], "throne", "Нетронутая книга обновилась");
  assert.equal(wUpd["system.range"], 120, "Нетронутая дальность обновилась");

  // Проверка читаемых подписей тултипа и накопления manualFields
  assert.equal(formatManualFieldLabels(["weight", "damage"]), "вес, урон");
  const acc = collectManualFieldsFromUpdate(
    { flags: { [NS]: { manualFields: ["weight"] } }, system: { damage: "1d10", effects: { apAll: 0 } } },
    { "system.damage": "2d10", "system.effects.apAll": 2 }
  );
  assert.deepEqual(acc, ["damage", "effects", "weight"]);

  // Проверка, что syncActorFromLibraries передаёт { whWorldSync: true } в updateEmbeddedDocuments
  let capturedOpts = null;
  const mockActor = {
    name: "Тест опций",
    type: "character",
    isOwner: true,
    system: { eliteArchetypes: [], eliteArchetype: "" },
    items: [actor.items[2]],
    async update() {},
    async updateEmbeddedDocuments(_type, _upds, opts) { capturedOpts = opts; },
    async createEmbeddedDocuments() {},
    async deleteEmbeddedDocuments() {}
  };
  await syncActorFromLibraries(mockActor, { catalog, notify: false });
  assert.equal(capturedOpts?.whWorldSync, true, "world-sync обязан помечать свои обновления { whWorldSync: true }");
});

test("11. World sync detects cancelled creation/deletion and keeps Russian Fear distinct from obsolete grants", async () => {
  const name = "Рыцарь Теста";
  const source = "Элитный архетип: " + name;
  const item = (id, label) => ({
    id, name: label, type: "trait", system: { source, effects: {}, rating: 1 },
    flags: { [NS]: { eliteGrant: name } }
  });
  const actor = {
    name: "Дуэлянт", type: "character", isOwner: true,
    system: { eliteArchetypes: [{ name, xp: 1000, order: 0 }], eliteArchetype: name },
    items: [item("fear", "Страх (1)")],
    async updateEmbeddedDocuments(_type, updates) { return updates; },
    async createEmbeddedDocuments() { return []; },
    async deleteEmbeddedDocuments() { return []; }
  };
  const makeCatalog = traits => buildCanonicalCatalog({
    elites: [{ name, freeTraits: "Fear (3)", traits: traits.map(tr => [tr, "Описание"]) }],
    eliteTraits: traits.map(tr => ({ name: tr, type: "trait", folder: name, system: { source, benefit: "Описание", effects: {} } }))
  });
  const catalog = makeCatalog(["Тестовая черта"]);
  const plan = planActorSync(actor, catalog);
  assert.equal(plan.itemCreates.length, 1);
  assert.equal(plan.itemDeletes.length, 0);
  assert.equal(plan.itemUpdates.find(u => u._id === "fear")["system.rating"], 3);
  await assert.rejects(syncActorFromLibraries(actor, { catalog }), /Создание.*0 из 1/);
  actor.items.push(item("old", "Устаревшая черта"));
  const clear = makeCatalog([]);
  assert.deepEqual(planActorSync(actor, clear).itemDeletes, ["old"]);
  await assert.rejects(syncActorFromLibraries(actor, { catalog: clear }), /Удаление.*0 из 1/);
});

test("12. On retry, sync only the affected synthetic actor even with a shared actor ID", async t => {
  const prevGame = globalThis.game;
  t.after(() => { globalThis.game = prevGame; });
  const make = () => ({
    id: "shared", type: "character", name: "Боец", isOwner: true, system: {},
    items: [{ id: "w", type: "weapon", name: "Sublimator / Сублиматор", system: { damage: "1d10+111", book: "toad" } }],
    async updateEmbeddedDocuments() { assert.fail("Unrelated actor was updated"); }
  });
  const gm = { id: "gm", isGM: true };
  const a = make(), b = make(), base = make();
  const token = (id, actor) => ({ id, uuid: "Scene.test.Token." + id, actorLink: false, actor });
  const first = token("first", a), other = token("other", b);
  globalThis.game = { user: gm, users: { activeGM: gm }, actors: [base], scenes: [{ id: "test", tokens: [first, other] }] };
  a.updateEmbeddedDocuments = async () => [];
  const opts = { postReport: false, quiet: true, reason: "retry" };
  const partial = await syncWorldActors({ ...opts, onlyIds: [first.uuid] });
  assert.equal(partial.errors, 1);
  assert.deepEqual(partial.failedIds, [first.uuid]);
  a.updateEmbeddedDocuments = async (_type, updates) => updates;
  const retry = await syncWorldActors({ ...opts, onlyIds: partial.failedIds });
  assert.equal(retry.errors, 0);
  assert.equal(retry.actorsChecked, 1);
  assert.equal(retry.tokensUpdated, 1);
  assert.equal(retry.actorsUpdated, 0);
});
