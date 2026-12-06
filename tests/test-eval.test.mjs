import test from "node:test";
import assert from "node:assert/strict";
import { evalTest, signedDeg } from "../module/helpers/test.mjs";

test("evalTest: базовый успех и провал d100", () => {
  const pass = evalTest(35, 50);
  assert.equal(pass.success, true);
  assert.equal(pass.deg, 2);
  assert.equal(pass.critSuccess, false);
  assert.equal(pass.critFail, false);

  const exact = evalTest(50, 50);
  assert.equal(exact.success, true);
  assert.equal(exact.deg, 1);

  const fail = evalTest(65, 50);
  assert.equal(fail.success, false);
  assert.equal(fail.deg, 2);
});

test("evalTest: критический успех (1-5), критический провал (96-100) и автопровал при threshold <= 0", () => {
  const cs = evalTest(4, 15);
  assert.equal(cs.critSuccess, true);
  assert.equal(cs.success, true);

  // Крит. провал перекрывает даже высокий предел 105
  const cf = evalTest(96, 105);
  assert.equal(cf.critFail, true);
  assert.equal(cf.success, false);

  // Порог Отравления снижает critFailAt до 86
  const poisonedFail = evalTest(86, 95, { critFailAt: 86 });
  assert.equal(poisonedFail.critFail, true);
  assert.equal(poisonedFail.success, false);

  // Предел <= 0: даже бросок 1 проваливается (autoFail)
  const af = evalTest(1, 0);
  assert.equal(af.autoFail, true);
  assert.equal(af.critSuccess, false);
  assert.equal(af.success, false);
});

test("evalTest: Unnatural (X) добавляет +floor(X/2) степеней только при успехе", () => {
  const passUn = evalTest(40, 45, { unnatural: 5 });
  assert.equal(passUn.success, true);
  assert.equal(passUn.unnaturalDeg, 2);
  assert.equal(passUn.deg, 3); // 1 от броска + 2 от Unnatural

  const failUn = evalTest(60, 45, { unnatural: 6 });
  assert.equal(failUn.success, false);
  assert.equal(failUn.unnaturalDeg, 0);
  assert.equal(failUn.deg, 2);
});

test("signedDeg возвращает +N на успех и -N на провал", () => {
  assert.equal(signedDeg(25, 45), 3);
  assert.equal(signedDeg(65, 45), -3);
});
