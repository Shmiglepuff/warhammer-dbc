import assert from "node:assert/strict";
import test from "node:test";

import { resolveAeldariPathPassives } from "../module/constants/warrior-aspects-mechanics.mjs";
import { applyImplantOperation, createAspirant } from "../module/helpers/apothecarion/pipeline.mjs";
import { cleanTitle, parseRollVerdict } from "../module/helpers/chat-enhance/classify.mjs";
import { installSafeWaitForImages } from "../module/helpers/perf.mjs";
import { appendShipDamageLog, readShipDamageLog } from "../module/helpers/ship-damage.mjs";
import { safeMathEval } from "../module/constants/psy-formula.mjs";
import { sanitizePsyFormulaOrNum } from "../module/helpers/socket-auth/sanitize.mjs";

test("Аспекты — старая строка пути не сбрасывает ранг и вторую атаку мастера", () => {
  const legacy = "Воющие Баньши";
  const master = { key: "banshee", grade: "master", active: true };
  for (const paths of [[legacy, master], [master, legacy]]) {
    const { walkedAspects, maxAttacks } = resolveAeldariPathPassives({ system: { paths } });
    assert.equal(walkedAspects.length, 1);
    assert.equal(walkedAspects[0].grade, "master");
    assert.equal(walkedAspects[0].gradeIdx, 2);
    assert.equal(maxAttacks, 2);
  }
  const novice = resolveAeldariPathPassives({ system: { paths: [legacy] } });
  assert.equal(novice.walkedAspects[0].gradeIdx, 0);
  assert.equal(novice.maxAttacks, 1);
});

test("Апотекарион — провал Сус-ан, смерть и утрата органа отражаются в результате", () => {
  const initial = createAspirant({ lineage: "XIII" });
  for (const [medRoll, flRoll] of [[77, 12], [100, 12], [12, 100]]) {
    const fatal = medRoll === 100 || flRoll === 100;
    const r = applyImplantOperation(initial, "op7_susan", { medRoll, medThreshold: 50, flRoll, flThreshold: 50 });
    assert.equal(r.fatal, fatal);
    assert.equal(r.success, false);
    assert.equal(r.aspirant.lostOrgans.filter(k => k === "susan").length, 1);
    assert.match(r.reason, /без шанса спасти/);
    assert.match(r.reason, fatal ? /погиб/ : /в голову/);
  }
  assert.equal(initial.lostOrgans.includes("susan"), false);
});

test("Чат — составные эмодзи не мешают выделять заголовок и текст после степеней", () => {
  assert.equal(cleanTitle("🧙‍♀️ 🛡️ Защита"), "Защита");
  assert.equal(cleanTitle("👍🏽 2 атаки"), "2 атаки");
  assert.equal(cleanTitle("⚔️"), "⚔️");
  const v = parseRollVerdict({ outcomeText: "🧑‍🚀 Успех (2 СУ) Деталь" });
  assert.equal(v.extraNote, "Деталь");
  assert.equal(v.degrees, 2);
  assert.equal(v.kind, "ok");
});

test("Формулы — вложенные функции, унарный минус, приоритеты и оба формата границ", () => {
  assert.equal(safeMathEval("max(1, ceil((8+2)*3/-4)) + -(-2)"), 3);
  assert.equal(safeMathEval("2 + 3*4 - 15/3"), 9);
  assert.equal(sanitizePsyFormulaOrNum("130", { lo: 1, hi: 17 }).value, "17");
  assert.equal(sanitizePsyFormulaOrNum(-5, 1, 17).value, 1);
});

test("Корабль — журнал при ошибке getFlag дополняется без потери записей", async () => {
  const actor = {
    flags: { "warhammer-dbc": { damageLog: [{ compName: "Мостик", status: "damaged" }] } },
    getFlag() { throw new Error("Missing scope"); },
    async setFlag(scope, field, value) { this.flags[scope][field] = value; }
  };
  await appendShipDamageLog(actor, { compName: "Авгуры", status: "destroyed" });
  assert.deepEqual(readShipDamageLog(actor).map(e => e.compName), ["Авгуры", "Мостик"]);
});

test("Изображения — после ошибки и смены src учитывается только одно событие на элемент", async () => {
  const prev = globalThis.foundry;
  class App { static async waitForImages() {} }
  try {
    globalThis.foundry = { applications: { api: { ApplicationV2: App } } };
    installSafeWaitForImages();
    const [a, b] = ["a", "b"].map(src => Object.assign(new EventTarget(), { src }));
    let ready = false;
    const p = App.waitForImages({ querySelectorAll: () => [a, b] }).then(() => { ready = true; });
    a.dispatchEvent(new Event("error"));
    a.src = "fallback";
    a.dispatchEvent(new Event("load"));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(ready, false);
    b.dispatchEvent(new Event("load"));
    await p;
    assert.equal(ready, true);
  } finally { globalThis.foundry = prev; }
});

test("Стиль сектора — синхронная ошибка вставки допускает повторную загрузку без зависшего опроса", async () => {
  const { ensureRequiredStyle } = await import("../module/helpers/lazy-css.mjs?sync-import");
  const prevDoc = globalThis.document, prevCSS = globalThis.getComputedStyle;
  let attempts = 0, removed = 0;
  try {
    globalThis.getComputedStyle = () => ({ getPropertyValue: () => "1" });
    globalThis.document = {
      styleSheets: [{ href: "/styles/warhammer-dbc.css", ownerRule: { layerName: "system" } }],
      createElement: () => Object.assign(new EventTarget(), { dataset: {}, remove() { removed++; } }),
      head: {
        appendChild(el) {
          attempts++;
          if (attempts === 2) el.sheet = { cssRules: [{ styleSheet: { cssRules: [{}] } }] };
          el.dispatchEvent(new Event("load"));
        }
      }
    };
    await ensureRequiredStyle("sector");
    assert.equal(attempts, 2);
    assert.equal(removed, 1);
  } finally {
    globalThis.document = prevDoc;
    globalThis.getComputedStyle = prevCSS;
  }
});
