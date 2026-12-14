// tests/chargen-tooltips.test.mjs
// Автотесты быстрых подсказок (data-tooltip) для талантов и черт в Мастере создания персонажа.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  describeTraitEntry,
  talentTooltipText,
  renderTalentChipsHtml,
  renderTraitChipHtml,
  splitTopLevelList
} from "../module/apps/chargen/tooltips.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("splitTopLevelList сохраняет запятые внутри скобок и делит списки талантов", () => {
  const parts = splitTopLevelList("Weapon Training (Chain, Solid Projectile), Quick Draw, Ambidextrous или Jaded");
  assert.deepEqual(parts, [
    "Weapon Training (Chain, Solid Projectile)",
    "Quick Draw",
    "Ambidextrous или Jaded"
  ]);
});

test("talentTooltipText и renderTalentChipsHtml подтягивают описания из TALENT_LIBRARY и безопасно экранируют HTML", () => {
  const tip = talentTooltipText("Quick Draw");
  assert.ok(tip.length > 15, "Quick Draw должен получить описание из библиотеки талантов");
  assert.match(tip, /Ур\./);

  const html = renderTalentChipsHtml("Weapon Training (Chain, Solid Projectile), Quick Draw или Rapid Reload");
  assert.ok(html.includes('class="cg-tal-chips"'));
  assert.ok(html.includes('class="cg-tal-chip"'));
  assert.ok(html.includes("data-tooltip="));
  assert.ok(html.includes('<span class="cg-tal-sep">или</span>'));

  // XSS-защита
  const unsafe = renderTalentChipsHtml('<img src=x onerror=alert(1)>');
  assert.equal(unsafe.includes("<img"), false);
  assert.ok(unsafe.includes("&lt;img"));
});

test("describeTraitEntry и renderTraitChipHtml находят описания черт без inline-текста в TRAIT_LIBRARY", () => {
  // 1. Черта без inline benefit должна подтянуться из TRAIT_LIBRARY
  const darkSight = describeTraitEntry({ name: "Dark Sight" });
  assert.ok(darkSight.description.length > 10, "Dark Sight должен подтягиваться из TRAIT_LIBRARY");
  assert.ok(darkSight.tooltip.includes(darkSight.description));

  const unnat = describeTraitEntry({ name: "Unnatural Strength (+2)" });
  assert.ok(unnat.description.length > 10, "Unnatural Strength (+2) должен подтягиваться из TRAIT_LIBRARY");

  const machine = describeTraitEntry("Machine (3)");
  assert.ok(machine.description.length > 10, "Machine (3) должен подтягиваться из TRAIT_LIBRARY");

  // 2. Собственный benefit приоритетнее фолбэка
  const custom = describeTraitEntry({ name: "Особая черта", benefit: "Уникальный эффект архетипа." });
  assert.equal(custom.description, "Уникальный эффект архетипа.");

  const chipHtml = renderTraitChipHtml({ name: "Dark Sight" });
  assert.ok(chipHtml.includes('class="cg-trait"'));
  assert.ok(chipHtml.includes('data-tooltip="'));
});

test("Все этапы Мастера создания персонажа подключены к хелперам подсказок талантов и черт", () => {
  const files = [
    "module/apps/chargen/step-origin.mjs",
    "module/apps/chargen/step-align-loyalist.mjs",
    "module/apps/chargen/step-homeworld.mjs",
    "module/apps/chargen/step-training.mjs",
    "module/apps/chargen/step-gear-dossier.mjs"
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(src.includes("./tooltips.mjs"), `${rel} должен импортировать ./tooltips.mjs`);
  }
});
