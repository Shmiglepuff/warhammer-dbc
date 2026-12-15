// tests/protectorate-controls.test.mjs
// Проверка правки селектов Патента/Указов, отката циклов и очистки/удаления Летописи.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  getProtectorateState,
  saveProtectorateState,
  getLiveProtectorate,
  invalidateProtectorateCache,
  executeProtectorateCycle,
  rollbackProtectorateCycle,
  clearProtectorateHistory,
  deleteProtectorateHistoryEntry
} from "../module/apps/protectorate-engine.mjs";
import { handleProtectorateFieldChange } from "../module/apps/protectorate-ui.mjs";
import { MAX_CYCLE_SNAPSHOTS } from "../module/apps/protectorate/state.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function setupMockFoundry({ isGM = true } = {}) {
  const settings = new Map([
    ["warhammer-dbc.protectorateState", {}],
    ["warhammer-dbc.protectorateCapital", "sys1.body1"],
    ["warhammer-dbc.protectorateOtherCosts", {}],
    ["warhammer-dbc.protectorateContracts", []],
    ["warhammer-dbc.sectorAtlas", {}],
    ["warhammer-dbc.playerDynasty", "Фон Валанциус"]
  ]);
  const notifications = { info: [], warn: [], error: [] };
  const chatMessages = [];

  const body1 = {
    id: "body1",
    name: "Каликсис Прайм",
    type: "celestialBody",
    system: {
      bodyType: "planet",
      worldClass: "civilized",
      population: { size: "medium" },
      resources: { ore: 20, provisions: 15, plasteel: 10 },
      extractiums: [],
      improvements: []
    },
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (k === "system.improvements") this.system.improvements = structuredClone(v);
        else if (k === "system.extractiums") this.system.extractiums = structuredClone(v);
      }
      return this;
    }
  };
  const bodyItems = [body1];
  bodyItems.get = id => bodyItems.find(i => i.id === id);
  bodyItems.find = Array.prototype.find.bind(bodyItems);
  bodyItems.filter = Array.prototype.filter.bind(bodyItems);

  const sys1 = {
    id: "sys1",
    name: "Сцинтилла",
    type: "starSystem",
    visible: true,
    system: { inProtectorate: true, region: "Голгенна" },
    items: bodyItems
  };

  const rtActor = {
    id: "rt1",
    name: "Лорд-Капитан",
    type: "character",
    isOwner: true,
    system: { isRogueTrader: true, profitFactor: 32 },
    async update(patch) {
      if ("system.profitFactor" in patch) this.system.profitFactor = patch["system.profitFactor"];
      return this;
    }
  };

  const actors = [sys1, rtActor];
  actors.get = id => actors.find(a => a.id === id);
  actors.filter = Array.prototype.filter.bind(actors);
  actors.some = Array.prototype.some.bind(actors);

  globalThis.game = {
    user: { isGM, id: isGM ? "gm1" : "pl1" },
    actors,
    settings: {
      get(ns, key) {
        const v = settings.get(`${ns}.${key}`);
        return v !== undefined ? structuredClone(v) : undefined;
      },
      async set(ns, key, val) {
        settings.set(`${ns}.${key}`, structuredClone(val));
        return val;
      }
    }
  };
  globalThis.ui = {
    notifications: {
      info: m => notifications.info.push(m),
      warn: m => notifications.warn.push(m),
      error: m => notifications.error.push(m)
    }
  };
  globalThis.ChatMessage = {
    async create(data) { chatMessages.push(data); return data; }
  };
  globalThis.foundry = {
    utils: {
      randomID: () => "id_" + Math.random().toString(36).slice(2, 10),
      deepClone: x => structuredClone(x)
    }
  };
  invalidateProtectorateCache();
  return { settings, notifications, chatMessages, body1, rtActor };
}

test("editor-panel-wire scopes [data-tab] to .sx-tabs so .sx-body[data-tab] never re-renders selects", () => {
  const src = fs.readFileSync(path.join(ROOT, "module/apps/sector/editor-panel-wire.mjs"), "utf8");
  assert.match(src, /\.sx-tabs \[data-tab\]/);
  assert.doesNotMatch(src, /closest\("\[data-act\],\[data-tab\]/);
});

test("handleProtectorateFieldChange updates warrant.age, warrant.origin and edicts and trims excess privileges", async () => {
  setupMockFoundry({ isGM: true });
  let renders = 0;
  const render = () => { renders++; };

  // Start with 2 privileges and switch to 'recent' (1 slot) -> privileges must trim to 1
  const initSt = getProtectorateState();
  initSt.warrant.privileges = ["frontierMonopoly", "titheCharter"];
  await saveProtectorateState(initSt);

  await handleProtectorateFieldChange({ dataset: { pfield: "warrant.age" }, value: "recent" }, render);
  let st = getProtectorateState();
  assert.equal(st.warrant.age, "recent");
  assert.equal(st.warrant.privileges.length, 1);

  await handleProtectorateFieldChange({ dataset: { pfield: "warrant.age" }, value: "crusade" }, render);
  await handleProtectorateFieldChange({ dataset: { pfield: "warrant.origin" }, value: "emperor" }, render);
  await handleProtectorateFieldChange({ dataset: { pfield: "edicts.tithePolicy" }, value: "overpay" }, render);
  await handleProtectorateFieldChange({ dataset: { pfield: "edicts.laborPolicy" }, value: "forced" }, render);

  st = getProtectorateState();
  assert.equal(st.warrant.age, "crusade");
  assert.equal(st.warrant.origin, "emperor");
  assert.equal(st.edicts.tithePolicy, "overpay");
  assert.equal(st.edicts.laborPolicy, "forced");
  assert.equal(renders, 5);
  assert.ok(getLiveProtectorate().pf.effective > 40);
});

test("executeProtectorateCycle + rollbackProtectorateCycle restores full state, planet builds, and PF", async () => {
  const { body1, rtActor } = setupMockFoundry({ isGM: true });

  const st0 = getProtectorateState();
  st0.daysInCycle = 45;
  st0.stockpile.plasteel = 50;
  st0.stockpile.provisions = 40;
  st0.queues = [
    {
      id: "q_imp", sysId: "sys1", bodyId: "body1", kind: "improvement",
      label: "Бастион", cat: "military",
      payload: { imp: { id: "imp_bastion", name: "Бастион", cat: "military" } },
      cyclesLeft: 1, cyclesTotal: 1
    },
    {
      id: "q_ext", sysId: "sys1", bodyId: "body1", kind: "extractium",
      label: "Экстракциум Руды", cat: "raw",
      payload: { resKey: "ore" },
      cyclesLeft: 1, cyclesTotal: 1
    }
  ];
  await saveProtectorateState(st0);
  const pfBefore = getLiveProtectorate().pf.effective;

  // Run Cycle #1 -> moves to Cycle #2 and applies both builds to body1
  const run1 = await executeProtectorateCycle({ advanceWorldTime: false, syncPF: true });
  assert.ok(run1);
  let after1 = getProtectorateState();
  assert.equal(after1.cycle, 2);
  assert.equal(after1.history.length, 1);
  assert.equal(after1.cycleSnapshots.length, 1);
  assert.equal(after1.cycleSnapshots[0].appliedBuilds.length, 2);
  assert.equal(body1.system.improvements.length, 1);
  assert.deepEqual(body1.system.extractiums, ["ore"]);

  // Run Cycle #2 -> moves to Cycle #3
  await executeProtectorateCycle({ advanceWorldTime: false, syncPF: true });
  let after2 = getProtectorateState();
  assert.equal(after2.cycle, 3);
  assert.equal(after2.history.length, 2);
  assert.equal(after2.cycleSnapshots.length, 2);
  // Snapshots never nest recursively
  assert.deepEqual(after2.cycleSnapshots[0].prevState.cycleSnapshots, []);

  // Roll back Cycle #2 -> back to Cycle #2 (builds from Cycle #1 remain!)
  const rb2 = await rollbackProtectorateCycle({ syncPF: true });
  assert.equal(rb2.mode, "snapshot");
  assert.equal(rb2.restoredCycle, 2);
  assert.equal(getProtectorateState().cycle, 2);
  assert.equal(getProtectorateState().history.length, 1);
  assert.equal(body1.system.improvements.length, 1);
  assert.deepEqual(body1.system.extractiums, ["ore"]);

  // Roll back Cycle #1 -> back to Cycle #1, stockpile, queues, history AND builds reverted!
  const rb1 = await rollbackProtectorateCycle({ syncPF: true });
  assert.equal(rb1.mode, "snapshot");
  assert.equal(rb1.restoredCycle, 1);
  assert.equal(rb1.revertedBuilds, 2);

  const restored = getProtectorateState();
  assert.equal(restored.cycle, 1);
  assert.equal(restored.daysInCycle, 45);
  assert.equal(restored.stockpile.plasteel, 50);
  assert.equal(restored.stockpile.provisions, 40);
  assert.equal(restored.queues.length, 2);
  assert.equal(restored.history.length, 0);
  assert.equal(restored.cycleSnapshots.length, 0);
  assert.equal(body1.system.improvements.length, 0);
  assert.deepEqual(body1.system.extractiums, []);
  assert.equal(rtActor.system.profitFactor, pfBefore);
});

test("cycleSnapshots is bounded to MAX_CYCLE_SNAPSHOTS", async () => {
  setupMockFoundry({ isGM: true });
  for (let i = 0; i < MAX_CYCLE_SNAPSHOTS + 3; i++) {
    await executeProtectorateCycle({ advanceWorldTime: false, syncPF: false });
  }
  const st = getProtectorateState();
  assert.equal(st.cycle, MAX_CYCLE_SNAPSHOTS + 4);
  assert.equal(st.cycleSnapshots.length, MAX_CYCLE_SNAPSHOTS);
  assert.equal(st.cycleSnapshots[0].cycle, MAX_CYCLE_SNAPSHOTS + 3);
});

test("rollbackProtectorateCycle supports fallback counter rollback for pre-update cycles without snapshots", async () => {
  setupMockFoundry({ isGM: true });
  const st = getProtectorateState();
  st.cycle = 4;
  st.daysInCycle = 30;
  st.cycleSnapshots = [];
  st.history = [
    { cycle: 3, eventTitle: "Событие 3" },
    { cycle: 2, eventTitle: "Событие 2" }
  ];
  await saveProtectorateState(st);

  const res = await rollbackProtectorateCycle({ syncPF: false });
  assert.equal(res.mode, "counter");
  assert.equal(res.restoredCycle, 3);
  const after = getProtectorateState();
  assert.equal(after.cycle, 3);
  assert.equal(after.daysInCycle, 0);
  assert.equal(after.history.length, 1);
  assert.equal(after.history[0].cycle, 2);

  // Rolling back at Cycle #1 does nothing
  after.cycle = 1;
  await saveProtectorateState(after);
  assert.equal(await rollbackProtectorateCycle({ syncPF: false }), null);
});

test("clearProtectorateHistory and deleteProtectorateHistoryEntry update live snapshot immediately and enforce GM guard", async () => {
  setupMockFoundry({ isGM: true });
  const st = getProtectorateState();
  st.history = [
    { cycle: 3, eventTitle: "Третий" },
    { cycle: 2, eventTitle: "Второй" },
    { cycle: 1, eventTitle: "Первый" }
  ];
  await saveProtectorateState(st);

  // Warm cache
  assert.equal(getLiveProtectorate().state.history.length, 3);

  // Non-GM cannot delete or clear or rollback
  game.user.isGM = false;
  assert.equal(await deleteProtectorateHistoryEntry(1), false);
  assert.equal(await clearProtectorateHistory(), false);
  assert.equal(await rollbackProtectorateCycle(), null);
  assert.equal(getLiveProtectorate().state.history.length, 3);

  // GM deletes middle entry
  game.user.isGM = true;
  assert.equal(await deleteProtectorateHistoryEntry(1), true);
  let live = getLiveProtectorate();
  assert.deepEqual(live.state.history.map(h => h.cycle), [3, 1]);

  // GM clears entire chronicle
  assert.equal(await clearProtectorateHistory(), true);
  live = getLiveProtectorate();
  assert.equal(live.state.history.length, 0);
  // Clearing empty history returns false cleanly
  assert.equal(await clearProtectorateHistory(), false);
});

test("Protectorate zoom clamps to [0.75..1.75] in 5% steps, renders header toolbar for players, and wires wheel/hotkeys", async () => {
  const { readFileSync } = await import("node:fs");
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const {
    D, PROT_ZOOM_MIN, PROT_ZOOM_MAX, clampProtZoom, setProtZoom
  } = await import("../module/apps/sector/state-storage.mjs");

  assert.equal(clampProtZoom(0.2), PROT_ZOOM_MIN);
  assert.equal(clampProtZoom(3.5), PROT_ZOOM_MAX);
  assert.equal(clampProtZoom("bad"), 1);
  assert.equal(clampProtZoom(1.12), 1.1);
  assert.equal(clampProtZoom(1.24), 1.25);

  const prev = D.protZoom;
  try {
    assert.equal(setProtZoom(1.3), 1.3);
    assert.equal(D.protZoom, 1.3);
    assert.equal(setProtZoom(1), 1);
  } finally {
    D.protZoom = prev;
  }

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const chromeSrc = readFileSync(path.join(root, "module/apps/sector/map-chrome.mjs"), "utf8");
  const wireSrc = readFileSync(path.join(root, "module/apps/sector/editor-wire.mjs"), "utf8");
  const ptrSrc = readFileSync(path.join(root, "module/apps/sector/editor-canvas-pointer.mjs"), "utf8");
  const cssSrc = readFileSync(path.join(root, "styles/cog/cog-sector.css"), "utf8");

  assert.ok(chromeSrc.includes('data-act="prot-zoom"') && chromeSrc.includes('data-act="prot-zoom-reset"'));
  assert.ok(wireSrc.includes('D.tab === "prot"') && wireSrc.split(/\r?\n/).length <= 60);
  assert.ok(ptrSrc.includes('ev.target.closest(".sx-prot")'));
  assert.ok(cssSrc.includes("zoom: var(--px-zoom, 1)"));
});
