// tests/fate-and-craft-sync.test.mjs
// Регрессионные тесты:
//   1. Траты Очка Судьбы (+10 и переброс): сохранение ассистентов, Unnatural, талантов и разбор нового порога в чате.
//   2. Синхронизация проектов Мастерской (Крафт / Исследования / Биолаборатория) между ГМом и игроками.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { extractCardTestMeta, evaluateFateTest } from "../module/hooks/fate-menu.mjs";
import { AELDARI_RACES, NON_IMPERIAL_RACES, isImperialLoyalist, isNonImperialRace } from "../module/constants/races.mjs";
import { isLoyalist } from "../module/loyalists/corruption.mjs";
import {
  NS,
  CRAFT_SETTING,
  CRAFT_MIGRATED_SETTING,
  createCraftProjectTemplate,
  sanitizeCraftProject,
  applyCraftPatch,
  mergeLegacyCraftProjects,
  canViewCraftActor,
  canControlCraftActor,
  canEditCraftProject,
  applyCraftOpAsGM,
  registerCraftRefresher,
  unregisterCraftRefresher,
  loadCraftProjects,
  upsertCraftProject,
  patchCraftProject,
  deleteCraftProject,
  migrateLegacyCraftProjects
} from "../module/apps/craft/store.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

// ── 1. Очко Судьбы: +10 и переброс ──────────────────────────────────────────

test("Fate +10 (screenshot regression): 26 vs 31 with 1 assistant -> threshold 41 and +3 DoS (not +2)", () => {
  const actor = { system: { characteristics: { int: { supernatural: 0 } }, traitCharBonus: {}, conditions: {} } };
  const legacyMessage = {
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">INT — Интеллект</div>
        <div class="roll-threshold">Цель: <b>41</b> -20 (мод.) + 10 (ассистенты: 1) → Порог: <b>31</b></div>
        <div class="roll-dice">Бросок: <b>26</b></div>
        <div class="roll-outcome"><span class="roll-success">Успех — 2 успеха</span><div class="roll-threshold"><span class="roll-success">Ассистенты: +1 Успех.</span></div></div>
      </div>`,
    flags: {}
  };

  const meta = extractCardTestMeta(legacyMessage);
  assert.equal(meta.threshold, 31);
  assert.equal(meta.charKey, "int");
  assert.equal(meta.assistants, 1);

  const res = evaluateFateTest(actor, meta, 26, meta.threshold + 10);
  assert.equal(res.success, true);
  assert.equal(res.assistDeg, 1);
  assert.equal(res.deg, 3, "26 vs 41 = 2 base DoS + 1 assistant DoS = 3 DoS");
});

test("Fate +10: preserves Unnatural bonus, talent degX2/deg, turns fail+assistant into success, and stacks on second Fate spend", () => {
  const actor = {
    system: {
      characteristics: { int: { supernatural: 2 } },
      traitCharBonus: {},
      conditions: {}
    }
  };

  // Проваленный бросок 35 против 31 с 1 ассистентом (в тексте нет «Ассистенты: +1 Успех», но есть «(ассистенты: 1)»)
  const failMsg = {
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">INT — Интеллект</div>
        <div class="roll-threshold">Цель: <b>41</b> -20 (мод.) + 10 (ассистенты: 1) → Порог: <b>31</b></div>
        <div class="roll-dice">Бросок: <b>35</b></div>
        <div class="roll-outcome"><span class="roll-failure">Провал — 1 провал</span></div>
      </div>`,
    flags: {}
  };
  const failMeta = extractCardTestMeta(failMsg);
  assert.equal(failMeta.assistants, 1);
  assert.equal(failMeta.charKey, "int");
  const turned = evaluateFateTest(actor, failMeta, 35, failMeta.threshold + 10);
  assert.equal(turned.success, true);
  // 35 vs 41 => 1 base + 1 unnatural (2/2) + 1 assistant = 3
  assert.equal(turned.unnaturalDeg, 1);
  assert.equal(turned.assistDeg, 1);
  assert.equal(turned.deg, 3);

  // Повторная трата Очка Судьбы на карточку со старым и новым форматом порога
  const oldFateCard = {
    content: `<div class="wh-roll-result"><div class="roll-threshold">Порог: <b>31</b> → <b>41</b> (+10)</div></div>`,
    flags: {}
  };
  assert.equal(extractCardTestMeta(oldFateCard).threshold, 41);

  const newFateCard = {
    content: `<div class="wh-roll-result"><div class="roll-threshold">Исходный порог: 31 + 10 (Судьба) → Порог: <b>41</b></div></div>`,
    flags: {
      "warhammer-dbc": {
        charKey: "int",
        testMeta: { charKey: "int", threshold: 41, assistants: 1, talDeg: 1, talDegX2: true }
      }
    }
  };
  const stackMeta = extractCardTestMeta(newFateCard);
  assert.equal(stackMeta.threshold, 41);
  const res2 = evaluateFateTest(actor, stackMeta, 26, stackMeta.threshold + 10);
  // 26 vs 51 => 3 base + 1 unnatural + 1 assistant = 5; x2 = 10; +1 talDeg = 11
  assert.equal(res2.deg, 11);
  assert.equal(res2.talBonusDeg, 6);
});

test("chat-compact.mjs parses arrow threshold (31 -> 41) as final threshold 41 and rolls.mjs persists testMeta", () => {
  const compactSrc = fs.readFileSync(path.join(ROOT, "module/helpers/chat-compact.mjs"), "utf8");
  const mRx = compactSrc.match(/txt\(t\)\.matchAll\(\/(.+?)\/gi\)/);
  assert.ok(mRx, "chat-compact threshold matchAll regex present");
  const rx = new RegExp(mRx[1], "gi");

  const legacyText = "Порог: 31 → 41 (+10)";
  assert.equal([...legacyText.matchAll(rx)].pop()?.[1], "41");

  const newText = "Исходный порог: 31 + 10 (Судьба) → Порог: 41";
  assert.equal([...newText.matchAll(rx)].pop()?.[1], "41");

  const normalText = "Цель: 41 -20 (мод.) + 10 (ассистенты: 1) → Порог: 31";
  assert.equal([...normalText.matchAll(rx)].pop()?.[1], "31");

  const rollsSrc = fs.readFileSync(path.join(ROOT, "module/sheets/character/rolls.mjs"), "utf8");
  assert.equal((rollsSrc.match(/testMeta:\s*\{/g) || []).length >= 2, true, "rolls.mjs writes testMeta for skill and char tests");
});

// ── 2. Синхронизация Мастерской (Крафт / Исследования / Биолаборатория) ─────

test("Craft store: mergeLegacyCraftProjects merges GM + players flags, drops blank drafts, keeps higher progress", () => {
  const blank = createCraftProjectTemplate("craft");
  const gmProj = sanitizeCraftProject({
    id: "projA",
    title: "Болтер Мк.IV",
    mode: "craft",
    project: { accumulated: 5, shifts: 2, fatigue: 2, log: [] }
  });
  const playerProjNewer = sanitizeCraftProject({
    id: "projA",
    title: "Болтер Мк.IV",
    mode: "craft",
    project: { accumulated: 11, shifts: 4, fatigue: 4, log: [] }
  });
  const bioProj = sanitizeCraftProject({
    id: "projBio",
    title: "Чан Гемункула",
    mode: "bio",
    bioImplant: "Костный Клинок",
    bioCycle: 2
  });

  const merged = mergeLegacyCraftProjects([], [
    { userId: "gm1", projects: [blank, gmProj] },
    { userId: "pl1", projects: [playerProjNewer, bioProj] }
  ]);

  assert.equal(merged.length, 2, "blank draft dropped when meaningful projects exist");
  assert.equal(merged.find(p => p.id === "projA")?.project.accumulated, 11, "higher progress wins on duplicate id");
  assert.equal(merged.find(p => p.id === "projBio")?.createdBy, "pl1");
});

test("Craft store: atomic GM & player relay sync, permissions, concurrent field isolation & migration", async () => {
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;

  const settingsStore = new Map([
    [`${NS}.${CRAFT_SETTING}`, []],
    [`${NS}.${CRAFT_MIGRATED_SETTING}`, false]
  ]);
  const warns = [];
  const gmUser = {
    id: "gm1",
    isGM: true,
    getFlag: (_ns, key) => key === CRAFT_SETTING
      ? { projects: [{ id: "legacy1", title: "Силовой Меч", mode: "craft", crafterId: "actP1", project: { accumulated: 4, shifts: 1, fatigue: 1, log: [] } }] }
      : null
  };
  const player1 = { id: "pl1", isGM: false, getFlag: () => null };
  const player2 = { id: "pl2", isGM: false, getFlag: () => null };

  const actorP1 = {
    id: "actP1",
    name: "Кесарион",
    hasPlayerOwner: true,
    ownership: { pl1: 3 },
    testUserPermission: (u, lvl) => (u.id === "pl1" ? true : lvl === "OBSERVER")
  };
  const actorsMap = new Map([["actP1", actorP1]]);

  let refreshCount = 0;
  const onRefresh = () => { refreshCount++; };
  registerCraftRefresher(onRefresh);

  try {
    globalThis.ui = { notifications: { warn: (m) => warns.push(m) } };
    globalThis.game = {
      user: gmUser,
      users: { activeGM: gmUser, contents: [gmUser, player1, player2] },
      actors: { get: (id) => actorsMap.get(id) || null },
      settings: {
        get: (ns, key) => settingsStore.get(`${ns}.${key}`),
        set: async (ns, key, val) => { settingsStore.set(`${ns}.${key}`, structuredClone(val)); }
      }
    };

    // 1. Одноразовая миграция старых флагов в настройку мира
    const migrated = await migrateLegacyCraftProjects();
    assert.equal(migrated, true);
    assert.equal(loadCraftProjects().length, 1);
    assert.equal(loadCraftProjects()[0].id, "legacy1");

    // 2. Права: игрок 1 владеет actP1 → может редактировать и бросать; игрок 2 → только просмотр
    const proj = loadCraftProjects()[0];
    assert.equal(canEditCraftProject(proj, gmUser), true);
    assert.equal(canEditCraftProject(proj, player1), true);
    assert.equal(canControlCraftActor(actorP1, player1), true);
    assert.equal(canViewCraftActor(actorP1, player2), true);
    assert.equal(canEditCraftProject(proj, player2), false);
    assert.equal(canControlCraftActor(actorP1, player2), false);

    // 3. ГМ меняет gmMod, а Игрок 1 атомарно обновляет прогресс смены — правки не затирают друг друга
    const gmOk = await patchCraftProject("legacy1", { gmMod: 10 });
    assert.equal(gmOk, true);
    const p1Ok = await applyCraftOpAsGM({
      op: "patch",
      projectId: "legacy1",
      patch: { project: { accumulated: 9, shifts: 2, fatigue: 2, log: [{ n: 2, rv: 26, limit: 51, dos: 4, gain: 5 }] } }
    }, player1);
    assert.equal(p1Ok, true);

    const after = loadCraftProjects()[0];
    assert.equal(after.gmMod, 10, "GM gmMod preserved after player shift patch");
    assert.equal(after.project.accumulated, 9, "player shift accumulated persisted");
    assert.equal(after.project.shifts, 2);

    // 4. Игрок 2 НЕ может изменить или удалить чужой проект или присвоить чужого крафтера
    assert.equal(await applyCraftOpAsGM({ op: "patch", projectId: "legacy1", patch: { title: "HACKED" } }, player2), false);
    assert.equal(await applyCraftOpAsGM({ op: "delete", projectId: "legacy1" }, player2), false);
    assert.equal(await applyCraftOpAsGM({ op: "upsert", project: { id: "hijack1", title: "Чужой", crafterId: "actP1" } }, player2), false);
    assert.equal(loadCraftProjects().length, 1);
    assert.equal(loadCraftProjects()[0].title, "Силовой Меч");

    // 5. Игрок 2 может создать и удалить СВОЙ незакреплённый проект
    assert.equal(await applyCraftOpAsGM({ op: "upsert", project: { id: "p2own", title: "Свой проект", mode: "research" } }, player2), true);
    assert.equal(loadCraftProjects().length, 2);
    assert.equal(await applyCraftOpAsGM({ op: "delete", projectId: "p2own" }, player2), true);
    assert.equal(loadCraftProjects().length, 1);

    // 6. Игрок без активного ГМа в сети получает понятное предупреждение
    globalThis.game.user = player1;
    globalThis.game.users.activeGM = null;
    const offlineOk = await upsertCraftProject({ id: "off1", title: "Оффлайн" });
    assert.equal(offlineOk, false);
    assert.ok(warns.some(w => /активный ГМ/i.test(w)));

    // 7. Санитайзер отсекает __proto__ и зажимает крайние числа
    const patched = applyCraftPatch(after, { gmMod: 9999, assistants: -5, title: "Ок" });
    assert.equal(patched.gmMod, 200);
    assert.equal(patched.assistants, 0);
    assert.ok(refreshCount >= 3);
  } finally {
    unregisterCraftRefresher(onRefresh);
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
  }
});

// ── 3. Аэльдари и ксеносы не являются имперскими лоялистами ─────────────────

test("Aeldari & Sslyth are never Imperial Loyalists even with alignment='loyalist' and can cast High Sorcery", () => {
  for (const race of NON_IMPERIAL_RACES) {
    assert.equal(isNonImperialRace(race), true);
    const a = { type: "character", system: { race, alignment: "loyalist" } };
    assert.equal(isImperialLoyalist(a), false, `${race} must NOT be Imperial Loyalist`);
    assert.equal(isLoyalist(a), false, `loyalists/corruption.isLoyalist(${race}) must be false`);
  }
  for (const race of ["human", "astartes", "custodes"]) {
    assert.equal(isImperialLoyalist({ type: "character", system: { race, alignment: "loyalist" } }), true);
    assert.equal(isImperialLoyalist({ type: "character", system: { race, alignment: "renegade" } }), false);
    assert.equal(isImperialLoyalist({ type: "character", system: { race, alignment: "heretic" } }), false);
  }

  // Все ветви Аэльдари (вкл. halfEldar) не блокируются при касте Высшего Колдовства в psy-dialog.mjs
  const psyDialog = fs.readFileSync(path.join(ROOT, "module/sheets/character/psy-dialog.mjs"), "utf8");
  assert.match(psyDialog, /isImperialLoyalist\(sheet\.actor\)\s*&&\s*!isAeldariRace\s*&&\s*sys\.discipline\s*===\s*"highSorcery"/);
  const psyExec = fs.readFileSync(path.join(ROOT, "module/sheets/character/psy-execute.mjs"), "utf8");
  assert.match(psyExec, /const\s+isLoyal\s*=\s*isImperialLoyalist\(actor\)/);
  const psyPhen = fs.readFileSync(path.join(ROOT, "module/sheets/character/psy-execute-phenomena.mjs"), "utf8");
  assert.match(psyPhen, /isImperialLoyalist\(actor\)/);
  assert.ok(AELDARI_RACES.every(r => r === "halfEldar" || isNonImperialRace(r)));
});
