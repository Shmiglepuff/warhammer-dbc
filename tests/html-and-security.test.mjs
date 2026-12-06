import test from "node:test";
import assert from "node:assert/strict";
import { esc } from "../module/helpers/html.mjs";
import {
  isPlainObject,
  validateDamageRelay,
  validateAttackResolution,
  validateNightOp
} from "../module/helpers/socket-auth.mjs";

test("esc экранирует HTML-символы и безопасно обрабатывает null/undefined", () => {
  assert.equal(esc(`<img src=x onerror="alert('xss')">&`), "&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;");
  assert.equal(esc(null), "");
  assert.equal(esc(undefined), "");
  assert.equal(esc(42), "42");
});

test("isPlainObject отклоняет массивы, null и __proto__ ключи", () => {
  assert.equal(isPlainObject({ a: 1 }), true);
  assert.equal(isPlainObject(null), false);
  assert.equal(isPlainObject([]), false);
  const sneaky = JSON.parse('{"__proto__":{"polluted":true}}');
  assert.equal(isPlainObject(sneaky), false);
});

function makeUsers(list) {
  const map = new Map(list.map(u => [u.id, u]));
  map.contents = list;
  return map;
}

test("validateDamageRelay: отклоняет поддельный userId, завышенный урон и несанкционированный урон по чужому ПК", () => {
  const gm = { id: "gm", isGM: true };
  const p1 = { id: "p1", isGM: false, character: { id: "a1", ownership: { p1: 3 } } };
  const p2 = { id: "p2", isGM: false };
  const users = makeUsers([gm, p1, p2]);
  const pcOfP1 = { id: "a1", hasPlayerOwner: true, ownership: { p1: 3 } };
  const npc = { id: "npc1", hasPlayerOwner: false, ownership: {} };

  // Неизвестный пользователь
  assert.equal(validateDamageRelay({ userId: "fake", damageData: { rawDamage: 10 } }, { users, actor: npc }).ok, false);

  // Слишком большой урон / NaN
  assert.equal(validateDamageRelay({ userId: "gm", damageData: { rawDamage: 999999 } }, { users, actor: npc }).ok, false);
  assert.equal(validateDamageRelay({ userId: "gm", damageData: { rawDamage: Number.NaN } }, { users, actor: npc }).ok, false);

  // Игрок P2 без карточки атаки не может ударить ПК P1
  const atkWrong = validateDamageRelay(
    { userId: "p2", damageData: { rawDamage: 12 } },
    { users, actor: pcOfP1, message: null }
  );
  assert.equal(atkWrong.ok, false);

  // Игрок P2 со своей карточкой атаки может передать урон
  const atkOk = validateDamageRelay(
    { userId: "p2", damageData: { rawDamage: 12, pen: 4 } },
    { users, actor: pcOfP1, message: { author: { id: "p2" } } }
  );
  assert.equal(atkOk.ok, true);
  assert.equal(atkOk.hits.length, 1);
  assert.equal(atkOk.hits[0].rawDamage, 12);
});

test("validateAttackResolution: разрешает автору/владельцу участника, отклоняет постороннего", () => {
  const p1 = { id: "p1", isGM: false };
  const p2 = { id: "p2", isGM: false };
  const p3 = { id: "p3", isGM: false };
  const users = makeUsers([p1, p2, p3]);
  const message = {
    author: { id: "p1" },
    flags: {
      "warhammer-dbc": {
        attack: {
          actor: { ownership: { p1: 3 } },
          targets: [{ actor: { ownership: { p2: 3 } } }]
        }
      }
    }
  };

  assert.equal(validateAttackResolution({ userId: "p3", resolution: { resolved: true } }, { users, message }).ok, false);
  assert.equal(validateAttackResolution({ userId: "p2", resolution: { resolved: true } }, { users, message }).ok, true);
  assert.equal(validateAttackResolution({ userId: "p1", resolution: { resolved: true } }, { users, message }).ok, true);
});

test("validateNightOp: ограничивает операции игрока, клампит delta terror, пускает ГМа", () => {
  const gm = { id: "gm", isGM: true };
  const p1 = { id: "p1", isGM: false, viewedScene: "sc1" };
  const users = makeUsers([gm, p1]);
  const scene = { id: "sc1", active: true };
  const nlActor = { id: "a1", ownership: { p1: 3 }, isNight: true };
  const nonNlActor = { id: "a2", ownership: { p1: 3 }, isNight: false };

  // Без NL-актора игрок отклонён
  assert.equal(validateNightOp(
    { userId: "p1", op: { terror: 2 } },
    { users, scene, actors: [nonNlActor], isNightUserFn: a => !!a.isNight }
  ).ok, false);

  // Игрок не может сбрасывать resetUsed или менять shift
  assert.equal(validateNightOp(
    { userId: "p1", op: { resetUsed: true } },
    { users, scene, actors: [nlActor], isNightUserFn: a => !!a.isNight }
  ).ok, false);

  // Delta terror игрока ограничивается [-5, +5]
  const pOk = validateNightOp(
    { userId: "p1", op: { terror: 99, light: "dark" } },
    { users, scene, actors: [nlActor], isNightUserFn: a => !!a.isNight }
  );
  assert.equal(pOk.ok, true);
  assert.equal(pOk.op.terror, 5);
  assert.equal(pOk.op.light, "dark");

  // Неверный пресет света отклонён даже у ГМа
  assert.equal(validateNightOp(
    { userId: "gm", op: { light: "ultraviolet" } },
    { users, scene, actors: [] }
  ).ok, false);
});
