import test from "node:test";
import assert from "node:assert/strict";
import { clampMenuPosition, buildItemChatHtml, HIT_ZONE_META } from "../module/sheets/character/qol-helpers.mjs";

test("clampMenuPosition keeps context menu strictly inside viewport bounds", () => {
  assert.deepEqual(clampMenuPosition(120, 240, 200, 160, 1280, 720), { left: 120, top: 240 });
  assert.deepEqual(clampMenuPosition(1250, 700, 200, 160, 1280, 720), { left: 1072, top: 552 });
  assert.deepEqual(clampMenuPosition(-50, -20, 200, 160, 1280, 720), { left: 8, top: 8 });
});

test("buildItemChatHtml renders safe escaped item telemetry card for weapons and armor", () => {
  const html = buildItemChatHtml({
    name: `Болтер <"Гнев"> & 'Сила'`,
    type: "weapon",
    img: `icons/gun.webp`,
    system: {
      damage: "1d10+5 X",
      penetration: 4,
      range: "100 м",
      rof: "S/3/-",
      weight: 7,
      benefit: "<b>Разрывной</b> выстрел <script>alert(1)</script>"
    }
  });
  assert.equal(html.includes("<script>"), false);
  assert.equal(html.includes("&lt;&quot;Гнев&quot;&gt;"), true);
  assert.equal(html.includes("&amp; &#39;Сила&#39;"), true);
  assert.equal(html.includes("1d10+5 X"), true);
  assert.equal(html.includes("Оружие"), true);

  const armorHtml = buildItemChatHtml({
    name: "Карапаксная броня",
    type: "armor",
    system: { armor: { head: 5, body: 6, arms: 5, legs: 5 }, weight: 15 }
  });
  assert.equal(armorHtml.includes("Г5/К6/Р5/Н5"), true);
  assert.equal(armorHtml.includes("Броня"), true);
});

test("HIT_ZONE_META covers all 6 d100 hit locations with canonical damage.mjs labels", () => {
  const keys = Object.keys(HIT_ZONE_META).sort();
  assert.deepEqual(keys, ["body", "head", "leftArm", "leftLeg", "rightArm", "rightLeg"]);
  assert.equal(HIT_ZONE_META.head.hitLocation, "Голова");
  assert.equal(HIT_ZONE_META.body.hitLocation, "Торс");
  assert.equal(HIT_ZONE_META.rightArm.hitLocation, "П. Рука");
  assert.equal(HIT_ZONE_META.leftArm.hitLocation, "Л. Рука");
  assert.equal(HIT_ZONE_META.rightLeg.hitLocation, "П. Нога");
  assert.equal(HIT_ZONE_META.leftLeg.hitLocation, "Л. Нога");
});
