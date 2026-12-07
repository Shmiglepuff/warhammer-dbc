import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

import {
  validateDamageRelay,
  validateAttackResolution,
  validateNightOp,
  validatePsyApply,
  registerGmRequestHandler,
  sendGmRequest
} from "../module/helpers/socket-auth.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { sanitizeSimpleHtml, paras } from "../module/sheets/helpers/abilities.mjs";
import { planActorSync, ACTOR_SYNC_KEYS, buildCanonicalCatalog } from "../module/seed/world-sync.mjs";
import { computeProtectorateSnapshot } from "../module/apps/protectorate-engine.mjs";
import { RESOURCE_TYPES } from "../module/constants/star-system.mjs";

function makeUsers(list) {
  const map = new Map(list.map(u => [u.id, u]));
  map.contents = list;
  return map;
}

test("P0-1: validateAttackResolution резолвит sibling flags['warhammer-dbc'].targets UUID и actorId", () => {
  const gm = { id: "gm", isGM: true };
  const p1 = { id: "p1", isGM: false };
  const p2 = { id: "p2", isGM: false };
  const users = makeUsers([gm, p1, p2]);
  const defenderActor = { id: "def1", ownership: { p1: 3 } };
  const attackerActor = { id: "atk1", ownership: { gm: 3 } };
  const actors = new Map([["def1", defenderActor], ["atk1", attackerActor]]);
  const resolveUuid = (u) => (u === "Scene.s1.Token.t1" ? { actor: defenderActor } : null);

  // Реальная схема card-builder.mjs: targets хранятся в соседнем флаге как UUID-строки
  const message = {
    author: { id: "gm" },
    flags: {
      "warhammer-dbc": {
        attack: { actorId: "atk1", itemId: "w1", threshold: 50 },
        targets: ["Scene.s1.Token.t1"]
      }
    }
  };

  assert.equal(
    validateAttackResolution({ userId: "p1", resolution: { resolved: true, evaded: 1 } }, { users, message, actors, resolveUuid }).ok,
    true,
    "Защищающийся игрок обязан иметь право обновить резолюцию своей защиты"
  );
  assert.equal(
    validateAttackResolution({ userId: "p2", resolution: { resolved: true } }, { users, message, actors, resolveUuid }).ok,
    false,
    "Посторонний игрок должен быть отклонён"
  );
});

test("P0-1: validatePsyApply блокирует инъекцию произвольных ActiveEffect и неавторизованный skipResist", () => {
  const p1 = { id: "p1", isGM: false, viewedScene: "sc1" };
  const users = makeUsers([p1]);
  const pc = { id: "pc1", ownership: { p1: 3 } };
  const boss = { id: "boss1", ownership: {}, hasPlayerOwner: false };
  const scene = {
    id: "sc1",
    active: true,
    tokens: [
      { id: "t1", hidden: false, actor: pc },
      { id: "t2", hidden: true, actor: boss }
    ]
  };
  const psyMsg = { author: { id: "p1" }, flags: { "warhammer-dbc": { psyCast: { pr: 4 } } } };

  // Попытка игрока передать произвольный ActiveEffect с system.wounds.max -> 9999 и system.xp.total -> 99999 должна быть ОТКЛОНЕНА
  const cheatRes = validatePsyApply(
    {
      userId: "p1",
      targetActorUuids: ["Actor.pc1"],
      payload: {
        kind: "buff",
        powerName: "Тест",
        effectData: {
          name: "Чит",
          changes: [
            { key: "system.wounds.max", mode: 2, value: "9999" },
            { key: "system.xp.total", mode: 2, value: "99999" },
            { key: "wda.armor.all", mode: 2, value: "5" }
          ]
        }
      }
    },
    { users, targets: [pc], message: psyMsg, scene }
  );
  assert.equal(cheatRes.ok, false, "Инъекция произвольных system.* ActiveEffect keys обязана отклоняться");

  // Легитимный wda.* эффект проходит валидацию с санитайзом и зажимом значений
  const okBuff = validatePsyApply(
    {
      userId: "p1",
      targetActorUuids: ["Actor.pc1"],
      payload: {
        kind: "buff",
        powerName: "Тест",
        effectData: {
          name: "Щит",
          changes: [{ key: "wda.armor.all", mode: 2, value: "5" }]
        }
      }
    },
    { users, targets: [pc], message: psyMsg, scene }
  );
  assert.equal(okBuff.ok, true, okBuff.reason);
  assert.equal(okBuff.payload.effectData.changes.length, 1);
  assert.equal(okBuff.payload.effectData.changes[0].key, "wda.armor.all");

  // Скрытый токен ГМа не должен мутироваться игроком
  const hiddenRes = validatePsyApply(
    {
      userId: "p1",
      targetActorUuids: ["Actor.boss1"],
      payload: { kind: "condition", conditions: [{ key: "stunned" }], skipResist: true }
    },
    { users, targets: [boss], message: psyMsg, scene }
  );
  assert.equal(hiddenRes.ok, false, "Скрытый NPC ГМа должен быть защищён от мутаций игрока");
});

test("P0-1: validateNightOp сохраняет keepSorcererId владельца и валидирует terror даже для ГМа", () => {
  const gm = { id: "gm", isGM: true };
  const p1 = { id: "p1", isGM: false, viewedScene: "sc1" };
  const users = makeUsers([gm, p1]);
  const scene = { id: "sc1", active: true };
  const sorc = { id: "sorc1", ownership: { p1: 3 }, isNight: true };

  const okKeep = validateNightOp(
    { userId: "p1", op: { light: "bright", keepSorcererId: "sorc1" } },
    { users, scene, actors: [sorc], isNightUserFn: a => !!a.isNight }
  );
  assert.equal(okKeep.ok, true);
  assert.equal(okKeep.op.keepSorcererId, "sorc1");

  const badGmTerror = validateNightOp(
    { userId: "gm", op: { terror: Number.NaN } },
    { users, scene, actors: [] }
  );
  assert.equal(badGmTerror.ok, false, "NaN terror обязан отклоняться даже для ГМа");
});

test("P0-1: sendGmRequest при activeGM вызывает зарегистрированный обработчик напрямую с серверным user", async () => {
  const prevGame = globalThis.game;
  const gm = { id: "gm-1", isGM: true };
  let received = null;
  registerGmRequestHandler("p0TestAction", async (payload, requester) => {
    received = { payload, requesterId: requester.id };
  });
  globalThis.game = { user: gm, users: { activeGM: gm } };
  try {
    const ok = await sendGmRequest("p0TestAction", { x: 42 });
    assert.equal(ok, true);
    assert.deepEqual(received, { payload: { x: 42 }, requesterId: "gm-1" });
  } finally {
    globalThis.game = prevGame;
  }
});

test("P0-2: ACTOR_SYNC_KEYS не перезаписывает cost/xpCost и enHalf не перезаписывает именной предмет", () => {
  assert.equal(ACTOR_SYNC_KEYS.talent.includes("cost"), false);
  assert.equal(ACTOR_SYNC_KEYS.psychicPower.includes("cost"), false);
  assert.equal(ACTOR_SYNC_KEYS.techPower.includes("cost"), false);
  assert.equal(ACTOR_SYNC_KEYS.navigatorPower.includes("xpCost"), false);

  const stockBolt = {
    type: "weapon",
    name: "Болтер",
    system: { damage: "1d10+5", penetration: 4, range: 100 }
  };
  const customActor = {
    id: "a1",
    type: "character",
    name: "Капитан",
    system: {},
    items: [
      {
        id: "i1",
        type: "weapon",
        name: "Болтер / Именной болтер капитана",
        system: { damage: "2d10+8", penetration: 8, range: 120 },
        flags: {}
      }
    ]
  };
  const catalog = buildCanonicalCatalog({ items: [stockBolt] });
  const plan = planActorSync(customActor, catalog);
  assert.equal(plan.itemUpdates.length, 0, "Именной предмет «Болтер / Именной болтер капитана» не должен сопоставляться со стоковым «Болтер»");
});

test("P0-2: character.mjs — нет NaN в тыльной броне головы без шлема, quantity:0 весит 0, fate.max учитывает burned/fateMaxMod", () => {
  const actor = {
    id: "c1",
    type: "character",
    flags: { "warhammer-dbc": { fateMaxMod: -1 } },
    system: structuredClone(SYSTEM_DEFAULTS.Actor.character),
    items: [
      {
        id: "arm1",
        type: "armor",
        name: "Силовая Броня",
        system: {
          ...structuredClone(SYSTEM_DEFAULTS.Item.armor),
          equipped: true,
          armorType: "power",
          helmetOff: true,
          head: 8, body: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8,
          maxAgility: 100,
          apSecond: { kind: "rear", head: 6, body: 7, arms: 6, legs: 6 }
        }
      },
      {
        id: "ammo1",
        type: "ammo",
        name: "Пустой магазин",
        system: { ...structuredClone(SYSTEM_DEFAULTS.Item.ammo), quantity: 0, weight: 2 }
      }
    ]
  };
  actor.system.characteristics.inf.base = 40; // inf.bonus = 4 -> базовая судьба 4
  actor.system.fate.max = 4;
  actor.system.fate.burned = 1; // + fateMaxMod -1 -> итого макс. 2

  const prevGame = globalThis.game;
  globalThis.game = {
    settings: {
      settings: new Map([["warhammer-dbc.hrHelmetlessPowerArmour", {}]]),
      get: (_ns, k) => (k === "hrHelmetlessPowerArmour" ? true : false)
    }
  };
  try {
    prepareCharacterData(actor);
  } finally {
    globalThis.game = prevGame;
  }

  assert.equal(Number.isNaN(actor.system.absorption.rear.head), false, "Тыльная броня головы при helmetOff не должна быть NaN");
  assert.equal(actor.system.absorption.rear.head, 0);
  assert.equal(actor.system.encumbrance.current, 0, "Расходник с quantity === 0 должен весить 0");
  assert.equal(actor.system.fate.max, 2, "Постоянные штрафы fate.burned и fateMaxMod обязаны уменьшать fate.max");
});

test("P0-2: defaults.mjs объявляет ранее стрипавшиеся поля TypeDataModel", () => {
  assert.equal("naturalArmour" in SYSTEM_DEFAULTS.Item.trait.effects, true);
  assert.equal("eldar" in SYSTEM_DEFAULTS.Item.gear, true);
  assert.equal("book" in SYSTEM_DEFAULTS.Item.talent, true);
  assert.equal("reach" in SYSTEM_DEFAULTS.Item.weapon, true);
  assert.equal("burned" in SYSTEM_DEFAULTS.Actor.character.fate, true);
});

test("P0-3: Протекторат использует RESOURCE_TYPES[k].cat, считает добычу Экстрактиумов и уважает outputMul: 0", () => {
  const rawKeys = Object.keys(RESOURCE_TYPES).filter(k => RESOURCE_TYPES[k].cat === "raw");
  assert.ok(rawKeys.length > 0);
  const firstRaw = rawKeys[0];
  const mockSys = {
    id: "sys1",
    name: "Тестовая система",
    bodies: [
      {
        id: "b1",
        name: "Рудный мир",
        bodyType: "planet",
        hasPop: true,
        resources: { [firstRaw]: 3 },
        extractiums: [firstRaw],
        improvements: []
      }
    ]
  };
  const res = computeProtectorateSnapshot({
    systems: [mockSys],
    routes: [],
    capitalRef: "sys1.b1",
    state: {}
  });
  assert.ok((res.income?.[firstRaw] || 0) > 0, `Экстрактиум для ${firstRaw} должен давать положительную добычу`);

  const halted = computeProtectorateSnapshot({
    systems: [mockSys],
    routes: [],
    capitalRef: "sys1.b1",
    state: { crises: [{ id: "c1", sysId: "sys1", bodyId: "b1", effect: { outputMul: 0 } }] }
  });
  assert.equal(halted.income?.[firstRaw] || 0, 0, "Кризис с outputMul: 0 должен полностью останавливать добычу");
});

test("P0-4: sanitizeSimpleHtml / paras() вырезает XSS из описаний талантов", () => {
  const payload = `<p>Текст</p><img src=x onerror="alert(1)"><b onclick="evil()">Жирный</b><script>alert(2)</script>`;
  const clean = paras(payload);
  assert.equal(/onerror|onclick|<script|<img/i.test(clean), false, "XSS-векторы должны быть полностью удалены");
  assert.equal(clean.includes("<p>Текст</p>"), true);
  assert.equal(clean.includes("<b>Жирный</b>"), true);
});

test("P0-1: .github/workflows/release.yml не интерполирует github.event.inputs внутри run-скриптов", () => {
  const wf = fs.readFileSync(path.join(ROOT, ".github/workflows/release.yml"), "utf8");
  const lines = wf.split(/\r?\n/);
  let inRun = false;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (/^\s*run\s*:/.test(ln)) { inRun = true; continue; }
    if (inRun && /^\s*-\s+name:|\s*env:|\s*with:|\s*uses:/.test(ln)) { inRun = false; }
    if (inRun) {
      assert.equal(ln.includes("github.event.inputs"), false, `Небезопасная интерполяция inputs на строке ${i + 1}`);
    }
  }
});
