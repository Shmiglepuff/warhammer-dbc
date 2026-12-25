import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { LOYAL_ENGINES, findLoyalEngine } from "../module/loyalists/engines.mjs";
import {
  engineOf,
  engineValue,
  inferSpendFx,
  peekLoyalEngineCharge,
  setEngineMode,
  setEngineValue,
  spendEngine
} from "../module/loyalists/engine.mjs";
import {
  LOYALIST_ELITE_WAVE5_SPECS,
  WAVE5_ENGINE_SPEND_UPGRADES,
  loyalistEliteWave5AttackMods,
  loyalistEliteWave5DamageIn,
  loyalistEliteWave5TestMods,
  resolveLoyalistEliteWave5Derived
} from "../module/constants/loyalist-elites-wave5.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NS = "warhammer-dbc";

function makeActor({
  id = "a1",
  name = "Боец Империума",
  eliteArchetype = "",
  eliteArchetypes = [],
  items = [],
  pr = 5,
  cor = 0,
  ins = 2,
  wounds = { value: 12, max: 16, critical: 0, ablative: 0 },
  fatigue = { value: 1, max: 8 },
  cognition = { value: 6, max: 8 },
  conditions = {},
  chars = {},
  skills = {},
  groupSkills = {},
  flags = {}
} = {}) {
  const baseChars = {
    ws: { base: 50, total: 50, bonus: 5 },
    bs: { base: 50, total: 50, bonus: 5 },
    s: { base: 45, total: 45, bonus: 4 },
    t: { base: 45, total: 45, bonus: 4 },
    ag: { base: 40, total: 40, bonus: 4 },
    int: { base: 60, total: 60, bonus: 6 },
    per: { base: 50, total: 50, bonus: 5 },
    wp: { base: 55, total: 55, bonus: 5 },
    fel: { base: 50, total: 50, bonus: 5 },
    inf: { base: 45, total: 45, bonus: 4 }
  };
  for (const [k, v] of Object.entries(chars)) {
    const val = typeof v === "number" ? { base: v, total: v, bonus: Math.floor(v / 10) } : v;
    baseChars[k] = { ...baseChars[k], ...val };
  }
  const flagStore = { [NS]: structuredClone(flags) };
  const effects = [];
  const actor = {
    id,
    uuid: `Actor.${id}`,
    type: "character",
    name,
    isOwner: true,
    items: items.map((it, idx) => ({ id: it.id || `it${idx}`, system: {}, ...it })),
    effects,
    flags: flagStore,
    system: {
      alignment: "loyalist",
      eliteArchetype,
      eliteArchetypes,
      psyker: { rating: pr, currentRating: pr },
      corruption: { value: cor },
      insanity: { value: ins },
      wounds: { ...wounds },
      fatigue: { ...fatigue },
      cognition: { ...cognition },
      conditions: { ...conditions },
      characteristics: baseChars,
      skills: {
        awareness: { total: 55, rank: "trained" },
        charm: { total: 55, rank: "trained" },
        command: { total: 55, rank: "trained" },
        commerce: { total: 55, rank: "trained" },
        deceive: { total: 55, rank: "trained" },
        inquiry: { total: 55, rank: "trained" },
        interrogate: { total: 55, rank: "trained" },
        intimidate: { total: 55, rank: "trained" },
        linguistics: { total: 55, rank: "trained" },
        logic: { total: 60, rank: "trained" },
        medicae: { total: 60, rank: "trained" },
        psyniscience: { total: 55, rank: "trained" },
        scrutiny: { total: 55, rank: "trained" },
        stealth: { total: 55, rank: "trained" },
        techUse: { total: 65, rank: "veteran" },
        athletics: { total: 55, rank: "trained" },
        ...skills
      },
      groupSkills: {
        scholasticLore: [{ specialty: "Judgement", total: 60, char: "int", rank: "trained" }],
        trade: [{ specialty: "Chymist", total: 60, char: "int", rank: "trained" }],
        ...groupSkills
      }
    },
    getFlag(scope, key) {
      return flagStore[scope]?.[key];
    },
    async setFlag(scope, key, val) {
      flagStore[scope] ||= {};
      flagStore[scope][key] = structuredClone(val);
    },
    async unsetFlag(scope, key) {
      if (flagStore[scope]) delete flagStore[scope][key];
    },
    async update(patch) {
      for (const [p, val] of Object.entries(patch)) {
        const parts = p.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
          cur = cur[parts[i]];
        }
        const last = parts[parts.length - 1];
        if (last.startsWith("-=")) delete cur[last.slice(2)];
        else cur[last] = structuredClone(val);
      }
    },
    async createEmbeddedDocuments(type, docs) {
      if (type !== "ActiveEffect") return [];
      const created = docs.map((d, idx) => ({ id: `ae-${effects.length + idx + 1}`, ...structuredClone(d) }));
      effects.push(...created);
      return created;
    },
    async deleteEmbeddedDocuments(type, ids) {
      if (type !== "ActiveEffect") return [];
      for (let i = effects.length - 1; i >= 0; i--) {
        if (ids.includes(effects[i].id)) effects.splice(i, 1);
      }
      return ids;
    }
  };
  return actor;
}

async function withStubbedFoundry(rollSeq, fn) {
  const prevRoll = globalThis.Roll;
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;
  const prevConfig = globalThis.CONFIG;
  const messages = [];
  let idx = 0;
  globalThis.Roll = class FakeRoll {
    constructor(formula) { this.formula = formula; this.total = 0; }
    async evaluate() {
      this.total = idx < rollSeq.length ? rollSeq[idx++] : 15;
      return this;
    }
  };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ alias: actor?.name || "" }),
    async create(data) { messages.push(data); return data; }
  };
  globalThis.game = {
    user: { id: "gm", isGM: true, targets: new Set() },
    settings: { get: () => "public" },
    combat: { id: "c1", started: true, round: 2, turn: 0 }
  };
  globalThis.ui = { notifications: { warn() {}, info() {} } };
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  try {
    return await fn(messages);
  } finally {
    globalThis.Roll = prevRoll;
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
    globalThis.CONFIG = prevConfig;
  }
}

// ── 1. Полное покрытие всех 52 двигателей и 147 кнопок ───────────────────────

test("1. All 52 Loyalist Elite Engines (147/147 buttons) have explicit mechanical fx or action", () => {
  const names = Object.keys(LOYAL_ENGINES);
  assert.equal(names.length, 52, "Expected 52 Loyalist Elite Engines");

  const formerlyTextOnly19 = [
    "Паладин Серых Рыцарей",
    "Чемпион Императора",
    "Исповедник",
    "Миссионер",
    "Диалогус",
    "Имагифер",
    "Репентия",
    "Дознаватель",
    "Инквизитор",
    "Вольный Торговец",
    "Сенешаль",
    "Магос Эксплоратор",
    "Магос Кибернетика",
    "Кулексус",
    "Ванус",
    "Вененум",
    "Кастигатор",
    "Детектив",
    "Буллгрин"
  ];
  assert.equal(formerlyTextOnly19.length, 19);

  let totalButtons = 0;
  let actionButtons = 0;
  let fxButtons = 0;
  for (const [engName, eng] of Object.entries(LOYAL_ENGINES)) {
    assert.ok(Array.isArray(eng.spends) && eng.spends.length > 0, `${engName} has spends`);
    for (const sp of eng.spends) {
      totalButtons++;
      const hasAction = Boolean(sp.action);
      const fx = inferSpendFx(sp);
      const hasExplicitFx = Boolean(sp.fx && Object.keys(sp.fx).length > 0);
      if (hasAction) actionButtons++;
      if (hasExplicitFx) fxButtons++;
      assert.ok(
        hasAction || (hasExplicitFx && Object.keys(fx).length > 0),
        `Button without real mechanical fx/action: ${engName} -> ${sp.name}`
      );
    }
  }
  assert.equal(totalButtons, 147);
  assert.ok(actionButtons >= 35, `Expected >= 35 custom action buttons, got ${actionButtons}`);
  assert.ok(fxButtons >= 100, `Expected >= 100 explicit declarative fx buttons, got ${fxButtons}`);

  for (const eName of formerlyTextOnly19) {
    const eng = findLoyalEngine(eName);
    assert.ok(eng, `Engine exists: ${eName}`);
    assert.ok(WAVE5_ENGINE_SPEND_UPGRADES[eName], `Wave 5 upgrade table covers ${eName}`);
    for (const sp of eng.spends) {
      assert.ok(sp.action || (sp.fx && Object.keys(sp.fx).length > 0), `${eName}/${sp.name} upgraded`);
    }
  }
});

// ── 2. Декларативный fx-раннер (AE, conditions, heal, ablative, roll, opposed) ─

test("2. Declarative fx runner executes AE toggle, conditions, ablative, heal, roll+onSuccessFx, and opposed checks", async () => {
  await withStubbedFoundry([12, 10, 88, 15, 20, 14], async (messages) => {
    // 2a. Виндикар — Мёртвый Насест (conditions: prone + toggle AE + stateFlag)
    const vin = makeActor({ eliteArchetype: "Виндикар" });
    const rPerch1 = await spendEngine(vin, 1);
    assert.equal(rPerch1.ok, true);
    assert.equal(vin.system.conditions.prone, true);
    assert.equal(vin.getFlag(NS, "lengState").vindicarePerch, true);
    assert.equal(vin.effects.length, 1);
    assert.equal(vin.effects[0].flags[NS].psyEffect.testMods[0].mod, 30);
    // Повторное нажатие снимает toggle-AE и переключает флаг
    await spendEngine(vin, 1);
    assert.equal(vin.effects.length, 0);
    assert.equal(vin.getFlag(NS, "lengState").vindicarePerch, false);

    // 2b. Буллгрин — Передвижная Бойница (ablative + AE) и Крепкие Кости (roll + clearFatigue onSuccess)
    const bull = makeActor({ eliteArchetype: "Буллгрин", fatigue: { value: 2, max: 8 } });
    const rBull1 = await spendEngine(bull, 0);
    assert.equal(rBull1.ablativeAdded, 4);
    assert.equal(bull.getFlag(NS, "ablativeLayers").length, 1);
    assert.equal(bull.getFlag(NS, "ablativeLayers")[0].value, 4);
    const rBull3 = await spendEngine(bull, 2); // roll 12 <= 45 -> success -> clearFatigue 1
    assert.equal(rBull3.roll.success, true);
    assert.equal(bull.system.fatigue.value, 1);

    // 2c. Кастигатор — Скрутить и Оттеснить (opposed с целью -> prone; без цели -> интерактивная кнопка в чат)
    const cast = makeActor({ eliteArchetype: "Кастигатор" });
    const thug = makeActor({ id: "t1", name: "Бандит", chars: { s: 30 } });
    const rOppTarget = await spendEngine(cast, 2, null, { targetActor: thug }); // 10 vs 88 -> win
    assert.equal(rOppTarget.opposed.won, true);
    assert.equal(thug.system.conditions.prone, true);

    const beforeMsgs = messages.length;
    await spendEngine(cast, 2); // без цели -> интерактивная кнопка
    assert.match(messages[beforeMsgs].content, /data-wh-leng-opposed=/);

    // 2d. Магос Биологис — Мастер Плоти и Стали (heal +½ I.b + clearBleed + clearFatigue)
    const bio = makeActor({ eliteArchetype: "Магос Биологис", chars: { int: 60 } });
    const patient = makeActor({
      id: "p1", name: "Раненый", wounds: { value: 5, max: 14, critical: 1 },
      fatigue: { value: 2, max: 8 }, conditions: { bleeding: true }
    });
    const rBio = await spendEngine(bio, 2, null, { targetActor: patient });
    assert.equal(rBio.healed, 3, "½ I.b = 3");
    assert.equal(patient.system.wounds.critical, 0);
    assert.equal(patient.system.wounds.value, 7);
    assert.equal(patient.system.conditions.bleeding, false);
    assert.equal(patient.system.fatigue.value, 1);

    // 2e. Лексмеханик — Абсолютный Расчёт (roll + onSuccessFx AE +20)
    const lex = makeActor({ eliteArchetype: "Лексмеханик" });
    const rLex = await spendEngine(lex, 0);
    assert.equal(rLex.roll.success, true);
    assert.equal(lex.effects.length, 1);
    assert.equal(lex.effects[0].flags[NS].psyEffect.testMods[0].mod, 20);
  });
});

// ── 3. Все 23 специализированных Wave 5A action-обработчика ──────────────────

test("3. All 23 custom Wave 5A action handlers execute cleanly with real state/AE/roll/damage effects", async () => {
  await withStubbedFoundry([35, 10, 85, 19, 14, 9, 12, 18, 3, 15, 70, 12, 4, 80, 10], async () => {
    // Паладин Серых Рыцарей (3 actions)
    const pal = makeActor({ eliteArchetype: "Паладин Серых Рыцарей", pr: 4 });
    await setEngineValue(pal, 4);
    const daemon = makeActor({ id: "d1", name: "Кровопускатель", chars: { wp: 35 }, wounds: { value: 15, max: 15, critical: 0 } });
    const p1 = await spendEngine(pal, 0, null, { seals: 1, targetActor: daemon });
    assert.equal(p1.left, 3);
    assert.equal(daemon.effects.length, 1);
    const p2 = await spendEngine(pal, 1, null, { seals: 1 });
    assert.equal(p2.left, 2);
    assert.equal(p2.total, 50); // 35 + 15
    const p3 = await spendEngine(pal, 2, null, { targetActor: daemon }); // 10 vs 85 -> win, 3d10=19
    assert.equal(p3.won, true);
    assert.equal(p3.dmg, 19);
    assert.equal(daemon.system.wounds.critical, 4);

    // Ветеран Караула Смерти (2 actions: protocol + ammo)
    const dw = makeActor({ eliteArchetype: "Ветеран Караула Смерти" });
    await setEngineValue(dw, 4);
    await setEngineMode(dw, 2); // Маллеус
    const dw1 = await spendEngine(dw, 0);
    assert.equal(dw1.protocol, "malleus");
    const dw2 = await spendEngine(dw, 1, null, { ammo: "vengeance" });
    assert.equal(dw2.ammo, "vengeance");
    assert.equal(dw2.left, 3);
    assert.equal(peekLoyalEngineCharge(dw).atkPen, 5);

    // Чемпион Императора (Circle of Judgement)
    const champ = makeActor({ eliteArchetype: "Чемпион Императора" });
    const ch1 = await spendEngine(champ, 0, null, { sign: "pen", targetActor: daemon });
    assert.equal(ch1.sign, "pen");
    assert.equal(peekLoyalEngineCharge(champ).atkPen, 2);

    // Щит-Капитан (Ka'tah stance)
    const sc = makeActor({ eliteArchetype: "Щит-Капитан" });
    await setEngineMode(sc, 2); // Рендакс
    const sc1 = await spendEngine(sc, 0);
    assert.equal(sc1.stance, "rendax");
    assert.equal(peekLoyalEngineCharge(sc).atkPen, 2);

    // Аллари (Ballistus Volley)
    const all = makeActor({ eliteArchetype: "Аллари" });
    await setEngineValue(all, 6);
    const al1 = await spendEngine(all, 0); // hit 14 <= 50, dmg 9
    assert.equal(al1.hit, true);
    assert.equal(al1.dmg, 9);
    assert.equal(al1.left, 5);

    // Исповедник (Seal of the Confessional)
    const conf = makeActor({ eliteArchetype: "Исповедник" });
    const ally = makeActor({ id: "al1", name: "Гвардеец", ins: 5 });
    const cf1 = await spendEngine(conf, 0, null, { targetActor: ally });
    assert.equal(cf1.ev.success, true);
    assert.equal(ally.system.insanity.value, 4);
    assert.equal(ally.effects.length, 1);

    // Имагифер (Tales of the Saint)
    const img = makeActor({ eliteArchetype: "Имагифер" });
    await setEngineMode(img, 1); // Сказание Стойкой
    const im1 = await spendEngine(img, 0);
    assert.equal(im1.tale, "stoic");
    assert.equal(img.effects.length, 1);

    // Репентия (Thirst for Absolution below half wounds)
    const rep = makeActor({ eliteArchetype: "Репентия", wounds: { value: 5, max: 16, critical: 0 }, conditions: { pinned: true } });
    const rp1 = await spendEngine(rep, 0, null, { ignoreCrit: true });
    assert.equal(rp1.belowHalf, true);
    assert.equal(rep.system.conditions.pinned, false);
    assert.equal(rp1.critIgnored, true);

    // Мастер Оружия (Boarding Cadre)
    const arms = makeActor({ eliteArchetype: "Мастер Оружия" });
    const ar1 = await spendEngine(arms, 0);
    assert.equal(ar1.active, true);

    // Пустотный Магистр (Heart of the Vessel)
    const vm = makeActor({ eliteArchetype: "Пустотный Магистр" });
    const vm1 = await spendEngine(vm, 0, null, { focus: "gunnery" });
    assert.equal(vm1.focus, "gunnery");

    // Примарис-Псайкер (Iron Collar of Containment)
    const prim = makeActor({ eliteArchetype: "Примарис-Псайкер", wounds: { value: 12, max: 14, critical: 0 }, fatigue: { value: 0, max: 8 } });
    const pr1 = await spendEngine(prim, 0); // 1d5 = 3
    assert.equal(pr1.dmg, 3);
    assert.equal(prim.system.fatigue.value, 1);
    assert.equal(prim.system.wounds.value, 9);
    assert.equal(peekLoyalEngineCharge(prim).psyPhen, -20);

    // Сестра Тишины (Focused Null Burst)
    const sos = makeActor({ eliteArchetype: "Сестра Тишины", fatigue: { value: 0, max: 8 } });
    await setEngineValue(sos, 2);
    const s1 = await spendEngine(sos, 0, null, { targetActor: daemon });
    assert.equal(s1.penalty, -25);
    assert.equal(s1.left, 1);
    const s2 = await spendEngine(sos, 0, null, { targetActor: daemon });
    assert.equal(sos.system.fatigue.value, 2, "2nd burst in combat costs 2 Fatigue");
    assert.equal(s2.left, 0);

    // Магос Доминус (Autosimulacra heal + Tactical Jamming)
    const dom = makeActor({ eliteArchetype: "Магос Доминус", wounds: { value: 10, max: 15, critical: 0 } });
    const dmHeal = await spendEngine(dom, 2, null, { mode: "heal" });
    assert.equal(dmHeal.healed, 1);
    assert.equal(dom.system.wounds.value, 11);
    const enemyBot = makeActor({ id: "b1", name: "Сервитор", skills: { techUse: { total: 30 } } });
    const dmJam = await spendEngine(dom, 2, null, { mode: "jam", targetActor: enemyBot }); // 15 vs 70 -> win
    assert.equal(dmJam.won, true);
    assert.equal(enemyBot.effects.length, 1);

    // Магос Кибернетика (Doctrina Wafer + Datasmith Repair)
    const cyb = makeActor({ eliteArchetype: "Магос Кибернетика" });
    await setEngineMode(cyb, 2); // Эгида
    const cy1 = await spendEngine(cyb, 0, null, { targetActor: enemyBot });
    assert.equal(cy1.wafer, "aegis");
    enemyBot.system.wounds.value = 5;
    const cy2 = await spendEngine(cyb, 1, null, { targetActor: enemyBot }); // roll 12 (DoS 6) + 1d5=4 -> +10
    assert.equal(cy2.ev.success, true);
    assert.ok(cy2.healed >= 5);

    // Виндикар (Master of the Exitus)
    const vin = makeActor({ eliteArchetype: "Виндикар" });
    const vn1 = await spendEngine(vin, 2, null, { round: "turbopenetrator" });
    assert.equal(vn1.round, "turbopenetrator");
    assert.equal(peekLoyalEngineCharge(vin).atkPen, 5);

    // Кулексус (Etherium + Drain)
    const cul = makeActor({ eliteArchetype: "Кулексус" });
    const cu1 = await spendEngine(cul, 0, null, { mode: "compressed" });
    assert.equal(cu1.mode, "compressed");
    assert.equal(peekLoyalEngineCharge(cul).def, 20);
    const cu2 = await spendEngine(cul, 1, null, { targetActor: daemon }); // 80 > 25 -> drained!
    assert.equal(cu2.charges, 5);
    assert.equal(cu2.drained, true);

    // Верипекс (Attach Dossier)
    const ver = makeActor({ eliteArchetype: "Верипекс" });
    await setEngineValue(ver, 4);
    const vr1 = await spendEngine(ver, 2, null, { targetActor: daemon });
    assert.equal(vr1.mod, 20);

    // Детектив (Flash the Badge + Badge Reveal talent)
    const det = makeActor({
      eliteArchetype: "Детектив",
      items: [{ type: "talent", name: "Badge Reveal / Сорвать Маску" }]
    });
    const dt1 = await spendEngine(det, 2, null, { targetActor: daemon });
    assert.equal(dt1.hasReveal, true);
    assert.equal(dt1.affected, 1);
    assert.equal(peekLoyalEngineCharge(det).atkHit, 30);
  });
});

// ── 4. Все 11 топовых элитных архетипов Wave 5A (чистый L1 API) ──────────────

test("4. LOYALIST_ELITE_WAVE5_SPECS covers all 11 required Loyalist & Mechanicum elites with pure L1 API", () => {
  const keys = Object.keys(LOYALIST_ELITE_WAVE5_SPECS);
  assert.equal(keys.length, 11);

  const requiredNames = [
    "Ветеран Караула Смерти",
    "Магос Кибернетика",
    "Магос Доминус",
    "Магос Редуктор",
    "Детектив",
    "Астропат-Трансцендент",
    "Имагифер",
    "Канонисса",
    "Крестоносец",
    "Виндикар",
    "Щит-Капитан"
  ];
  const specNames = Object.values(LOYALIST_ELITE_WAVE5_SPECS).map(s => s.name);
  for (const n of requiredNames) {
    assert.ok(specNames.includes(n), `Missing elite spec: ${n}`);
  }

  // 4.1 Ветеран Караула Смерти
  const dw = makeActor({
    eliteArchetype: "Ветеран Караула Смерти",
    flags: { lengMap: { "Ветеран Караула Смерти": { mode: 2 } }, lengState: { watchAmmo: "kraken" } },
    items: [{ type: "talent", name: "Field Autopsy / Контр-Синтез" }]
  });
  const dwAtk = loyalistEliteWave5AttackMods(dw, {
    isMelee: false,
    weapon: { name: "Болтер Караула", system: { weaponType: "bolt", weaponClass: "basic" } },
    targetIsXenos: true,
    targetIsVehicle: true,
    calledShot: true
  });
  assert.equal(dwAtk.pen, 5, "Malleus +2 + Kraken +3 = +5 Pen");
  assert.equal(dwAtk.hitMod, 20, "Weak Link removes called shot penalty");
  assert.equal(dwAtk.bonusDice, 1, "Field Autopsy +1d10 vs xenos");

  // 4.2 Магос Кибернетика
  const cyb = makeActor({
    eliteArchetype: "Магос Кибернетика",
    flags: { lengState: { doctrinaWafer: "aegis" } },
    items: [{ type: "talent", name: "Sanctified Cortex / Освящённый Кортекс" }]
  });
  const cybDer = resolveLoyalistEliteWave5Derived(cyb);
  assert.equal(cybDer.armourAll, 2);
  const cybIn = loyalistEliteWave5DamageIn(cyb);
  assert.equal(cybIn.dmgReduce, 2);
  assert.equal(cybIn.psyResistBonus, 20);

  // 4.3 Магос Доминус
  const dom = makeActor({
    eliteArchetype: "Магос Доминус",
    chars: { int: 70, ag: 30 },
    flags: { lengState: { dominusPriority: true } },
    items: [{ type: "talent", name: "Noospheric Crossfire / Перекрёстный Ноосферный Огонь" }]
  });
  assert.equal(resolveLoyalistEliteWave5Derived(dom).initMod, 4, "I.b 7 - A.b 3 = +4 Init");
  const domAtk = loyalistEliteWave5AttackMods(dom, { isMelee: false, targetIsVehicle: true, targetInCover: true });
  assert.equal(domAtk.hitMod, 10);
  assert.equal(domAtk.pen, 2);
  assert.equal(domAtk.ignoreCover, true);

  // 4.4 Магос Редуктор
  const red = makeActor({
    eliteArchetype: "Магос Редуктор",
    chars: { int: 60 },
    items: [
      { type: "talent", name: "Breach Specialist / Мастер Пролома" },
      { type: "talent", name: "Sapper’s Precision / Сапёрная Выучка" }
    ]
  });
  const redMods = loyalistEliteWave5TestMods(red, { skillKey: "techUse" });
  assert.ok(redMods.some(r => r.mod === 20 && r.talent === "Алгебра Подрыва"));
  assert.ok(redMods.some(r => r.mod === 20 && r.talent === "Сапёрная Выучка"));
  const redAtk = loyalistEliteWave5AttackMods(red, {
    weapon: { name: "Мельта-бомба", system: { weaponType: "melta" } },
    targetIsStructure: true
  });
  assert.equal(redAtk.pen, 2);
  assert.equal(redAtk.hitMod, 10);
  assert.equal(redAtk.dmg, 6);
  assert.equal(redAtk.bonusDice, 1);

  // 4.5 Детектив
  const det = makeActor({
    eliteArchetype: "Детектив",
    items: [
      { type: "talent", name: "Shadow Tail / Незримый Хвост" },
      { type: "talent", name: "Nose for Lies / Нюх на Ложь" },
      { type: "talent", name: "Badge Reveal / Сорвать Маску" }
    ]
  });
  const detStealth = loyalistEliteWave5TestMods(det, { skillKey: "stealth" });
  assert.equal(detStealth.length, 2, "Deep Cover + Shadow Tail");
  assert.equal(loyalistEliteWave5TestMods(det, { skillKey: "scrutiny" })[0].mod, 10);
  assert.equal(loyalistEliteWave5AttackMods(det, { fromAmbush: true }).hitMod, 30);

  // 4.6 Астропат-Трансцендент (все 5/5 талантов + гашение при Cor >= 21)
  const trans = makeActor({
    eliteArchetype: "Астропат-Трансцендент",
    pr: 7,
    cor: 5,
    items: [
      { type: "talent", name: "Choir of One / Хор Одного" },
      { type: "talent", name: "Empyreal Anchor / Эмпирейный Якорь" },
      { type: "talent", name: "Soul Beacon / Маяк Души" },
      { type: "talent", name: "Witness of the Throne / Свидетель Трона" },
      { type: "talent", name: "The Last Message / Последнее Послание" }
    ]
  });
  const transDer = resolveLoyalistEliteWave5Derived(trans);
  assert.equal(transDer.summaryChips.length, 6, "Core + all 5/5 Transcendent talents");
  assert.equal(loyalistEliteWave5TestMods(trans, { charKey: "t" })[0].mod, 15, "Choir of One +15 T");
  const transIn = loyalistEliteWave5DamageIn(trans, { isDaemon: true });
  assert.equal(transIn.psyResistBonus, 25, "Beacon +10 + Empyreal Anchor +15");
  assert.ok(loyalistEliteWave5AttackMods(trans, { targetIsDaemon: true }).notes.some(n => n.includes("Последнее Послание")));
  // Проверка блокировки при Порче 21+
  trans.system.corruption.value = 21;
  assert.equal(resolveLoyalistEliteWave5Derived(trans).summaryChips.length, 0);
  assert.equal(loyalistEliteWave5DamageIn(trans, { isDaemon: true }).psyResistBonus, 0);

  // 4.7 Имагифер
  const img = makeActor({
    eliteArchetype: "Имагифер",
    flags: { lengState: { imagifierTale: "stoic" } },
    items: [{ type: "talent", name: "Rally to the Standard / Сбор у Святыни" }]
  });
  assert.equal(loyalistEliteWave5DamageIn(img, { pen: 4 }).dmgReduce, 1);
  assert.equal(loyalistEliteWave5TestMods(img, { charKey: "wp" })[0].mod, 10);
  img.flags[NS].lengState.imagifierTale = "warrior";
  assert.equal(loyalistEliteWave5AttackMods(img, { isMelee: true }).dmg, 1);

  // 4.8 Канонисса
  const can = makeActor({
    eliteArchetype: "Канонисса",
    flags: { activePrayer: { rounds: 2 } },
    items: [
      { type: "talent", name: "Vow of the Commander / Обет Командира" },
      { type: "talent", name: "Formation of the Sororitas / Строй Сороритас" },
      { type: "talent", name: "Anointed Blade / Освящённый Клинок" }
    ]
  });
  const canCmd = loyalistEliteWave5TestMods(can, { skillKey: "command" });
  assert.equal(canCmd[0].mod, 10);
  assert.equal(canCmd[0].auto, true);
  const canAtk = loyalistEliteWave5AttackMods(can, {
    isMelee: true, rofMode: "charge", targetCondemned: true,
    weapon: { name: "Силовой меч", system: { weaponType: "power" } }
  });
  assert.equal(canAtk.hitMod, 10);
  assert.equal(canAtk.dmg, 1);
  assert.equal(canAtk.pen, 4, "Trinity +2 + Charge +1 + Anointed +1");
  assert.equal(loyalistEliteWave5DamageIn(can, { isBlast: true }).dmgReduce, 1);

  // 4.9 Крестоносец
  const crus = makeActor({
    eliteArchetype: "Крестоносец",
    items: [
      { type: "weapon", name: "Штормовой щит", system: { weaponType: "shield", equipped: true } },
      { type: "talent", name: "Wall of Iron Faith / Стена Стойкости" },
      { type: "talent", name: "Shield Slam / Таранный Удар Щитом" },
      { type: "talent", name: "Oathsworn / Присягнувший" },
      { type: "talent", name: "Blade of Purgation / Клинок Очищения" }
    ]
  });
  assert.equal(loyalistEliteWave5TestMods(crus, { skillKey: "parry" })[0].mod, 10);
  const crusSword = loyalistEliteWave5AttackMods(crus, {
    isMelee: true, targetIsDaemon: true,
    weapon: { name: "Освящённый силовой меч", system: { weaponType: "power", weaponProps: [{ key: "sanctified" }] } }
  });
  assert.equal(crusSword.pen, 2);
  assert.equal(crusSword.dmg, 2);
  const crusIn = loyalistEliteWave5DamageIn(crus, { isDaemon: true, isWarpWeapon: true });
  assert.equal(crusIn.dmgReduce, 2);
  assert.equal(crusIn.psyResistBonus, 30, "Silent Vigil +10 + Oathsworn +20");

  // 4.10 Виндикар
  const vin = makeActor({
    eliteArchetype: "Виндикар",
    flags: { lengState: { exitusRound: "turbopenetrator", vindicarePerch: true } },
    items: [
      { type: "talent", name: "Headshot Verdict / Приговор Экзитуса" },
      { type: "talent", name: "Overwatch of the Spire / Караул Шпиля" }
    ]
  });
  const vinAtk = loyalistEliteWave5AttackMods(vin, {
    isMelee: false, aimed: true, calledShot: true, overwatch: true,
    weapon: { name: "Винтовка Экзитус", system: { weaponType: "solid" } }
  });
  assert.equal(vinAtk.hitMod, 30, "Measured Shot +20 + Overwatch of the Spire +10");
  assert.equal(vinAtk.pen, 5);
  assert.equal(vinAtk.bonusDice, 2);
  assert.equal(vinAtk.ignoreCover, true);
  assert.equal(vinAtk.critBonus, 1);

  // 4.11 Щит-Капитан
  const sc = makeActor({
    eliteArchetype: "Щит-Капитан",
    chars: { int: 60, ag: 40 },
    flags: { lengState: { kataStance: "rendax" } },
    items: [
      { type: "armor", name: "Броня Аурамита", system: { equipped: true } },
      { type: "talent", name: "Auramite Temper / Закалка Аурамита" },
      { type: "talent", name: "Sworn Guardian / Клятвенный Страж" }
    ]
  });
  assert.equal(resolveLoyalistEliteWave5Derived(sc).initMod, 2);
  const scAtk = loyalistEliteWave5AttackMods(sc, { isMelee: true, targetSize: 2 });
  assert.equal(scAtk.pen, 2);
  const scIn = loyalistEliteWave5DamageIn(sc, { isMelta: true, pen: 10 });
  assert.equal(scIn.dmgReduce, 2);
});

// ── 5. Качество: L1-чистота, ноль кириллических \b/\w, XSS-экранирование, лимиты строк ─

test("5. Quality constraints: L1 purity, zero Cyrillic \\b/\\w, XSS escaping, and strict line limits", async () => {
  const wave5ConstPath = path.join(ROOT, "module/constants/loyalist-elites-wave5.mjs");
  const wave5ConstSrc = fs.readFileSync(wave5ConstPath, "utf8");
  const importRe = /(?:import|export)\s+[\s\S]*?from\s+["']([^"']+)["']/g;
  let m;
  while ((m = importRe.exec(wave5ConstSrc)) !== null) {
    assert.ok(m[1].startsWith("./"), `Pure L1 violation in loyalist-elites-wave5.mjs: ${m[1]}`);
  }

  const ownedFiles = [
    "module/loyalists/engines.mjs",
    "module/loyalists/engine.mjs",
    "module/loyalists/engine-actions.mjs",
    "module/loyalists/actions/wave5-actions.mjs",
    "module/constants/loyalist-elites-wave5.mjs"
  ];
  for (const rel of ownedFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    // Проверяем отсутствие кириллических \b / \w в регулярках
    assert.doesNotMatch(src, /\\b[А-Яа-яЁё]|[А-Яа-яЁё]\\b/, `Cyrillic \\b in ${rel}`);
    assert.doesNotMatch(src, /\\w[А-Яа-яЁё]|[А-Яа-яЁё]\\w/, `Cyrillic \\w in ${rel}`);
  }

  assert.ok(fs.readFileSync(path.join(ROOT, "module/loyalists/engines.mjs"), "utf8").split(/\r?\n/).length <= 20);
  assert.ok(fs.readFileSync(path.join(ROOT, "module/loyalists/engine.mjs"), "utf8").split(/\r?\n/).length <= 900);
  assert.ok(fs.readFileSync(path.join(ROOT, "module/loyalists/engine-actions.mjs"), "utf8").split(/\r?\n/).length <= 1000);
  assert.ok(fs.readFileSync(path.join(ROOT, "module/loyalists/actions/wave5-actions.mjs"), "utf8").split(/\r?\n/).length <= 1000);

  // Проверка XSS-экранирования динамического имени цели в чат-карточках Wave 5A
  await withStubbedFoundry([10, 90], async (messages) => {
    const det = makeActor({ eliteArchetype: "Детектив", name: '<img src=x onerror="alert(1)">' });
    const badTarget = makeActor({ id: "xss", name: '<script>alert("pwn")</script>' });
    await spendEngine(det, 2, null, { targetActor: badTarget });
    const html = messages[0]?.content || "";
    assert.ok(!html.includes("<script>"), "Unescaped <script> in Wave 5A chat card");
    assert.ok(html.includes("&lt;script&gt;"), "Target name must be HTML-escaped");
  });
});
