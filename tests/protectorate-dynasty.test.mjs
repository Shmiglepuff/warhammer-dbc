import test from "node:test";
import assert from "node:assert/strict";

globalThis.game ??= {
  user: { isGM: true, id: "gm" },
  settings: { get: () => null },
  actors: { filter: () => [], some: () => false, get: () => null }
};

const {
  DYNASTY_RENOWN, DYNASTY_CREEDS, DYNASTY_LEGACY_KINDS, DYNASTY_LEGACY_PRESETS,
  LINEAGE_STATUSES, HEIRLOOM_CATEGORIES, HEIRLOOM_STATUSES, defaultProtectorateState
} = await import("../module/constants/protectorate.mjs");
const { normalizeProtectorateState, collectEdictModifiers } = await import("../module/apps/protectorate/state.mjs");
const { computeProtectorateSnapshot } = await import("../module/apps/protectorate/snapshot.mjs");
const { renderDynastyTab } = await import("../module/apps/protectorate/view-dynasty.mjs");

test("normalizeProtectorateState migrates legacy worlds without dynasty with zero PF drift", () => {
  const legacyRaw = defaultProtectorateState();
  delete legacyRaw.dynasty;
  const st = normalizeProtectorateState(legacyRaw);
  assert.ok(st.dynasty, "dynasty sub-object must be populated");
  assert.equal(st.dynasty.creed, "none");
  assert.equal(st.dynasty.renown, "respected");
  assert.deepEqual(st.dynasty.legacies, []);
  assert.deepEqual(st.dynasty.lineage, []);
  assert.deepEqual(st.dynasty.heirlooms, []);

  const mods = collectEdictModifiers(st);
  assert.equal(mods.dynastyPfMod, 0, "default dynasty must not alter existing PF");
});

test("collectEdictModifiers & snapshot fold active creed, legacies, and held heirlooms into PF and stats", () => {
  const baseSnap = computeProtectorateSnapshot({ state: defaultProtectorateState() });
  const raw = defaultProtectorateState();
  raw.dynasty = {
    founded: "412.M38",
    homeworld: "Даргонус",
    founder: "Аврелий фон Валанциус",
    currentHead: "Теодора",
    heir: "Наследник",
    flagship: "«Неугасимый Свет»",
    renown: "pillar",
    creed: "pragmatic", // +1 PF, +5% contractBonus
    history: "Хроника великого рода.",
    gmSecrets: "Секретный пакт с Ордо Ксенос",
    legacies: [
      { id: "l1", kind: "triumph", title: "Победа у Разлома", active: true, pfMod: 2, defBonus: 10, orderDrift: 1, surveyBonus: 5, scrutiny: 1, raidRisk: 0 },
      { id: "l2", kind: "stain",   title: "Снятое проклятие", active: false, pfMod: -4, orderDrift: -5, defBonus: -10, scrutiny: 3, raidRisk: 2 }
    ],
    lineage: [
      { id: "m1", name: "Аврелий", title: "I Лорд-Капитан", status: "deceased", years: "412–510.M38" }
    ],
    heirlooms: [
      { id: "h1", name: "Перстень-печать", category: "regalia", status: "wielded", pfMod: 1 },
      { id: "h2", name: "Утраченный реликварий", category: "relic", status: "lost", pfMod: 3 },
      { id: "h3", name: "Заложенная хартия", category: "archive", status: "pledged", pfMod: 2 }
    ]
  };
  const snap = computeProtectorateSnapshot({ state: raw });
  // +1 (creed pragmatic) +2 (active legacy l1) +1 (wielded heirloom h1) = +4 PF; inactive l2 and lost/pledged h2/h3 ignored!
  assert.equal(snap.mods.dynastyPfMod, 4);
  assert.equal(snap.pf.dynastyMod, 4);
  assert.equal(snap.pf.effective, baseSnap.pf.effective + 4);
  assert.equal(snap.mods.defBonus, baseSnap.mods.defBonus + 10);
  assert.equal(snap.mods.orderDrift, baseSnap.mods.orderDrift + 1);
  assert.equal(snap.mods.surveyBonus, baseSnap.mods.surveyBonus + 5);
  assert.equal(snap.mods.scrutiny, baseSnap.mods.scrutiny + 1);
  assert.ok(snap.mods.contractBonus > baseSnap.mods.contractBonus, "pragmatic creed adds contractBonus");
});

test("renderDynastyTab renders full dossier, escapes HTML, and hides GM secrets from players", () => {
  const raw = defaultProtectorateState();
  raw.dynasty = {
    founded: "M39",
    homeworld: "Сцинтилла",
    founder: "Лорд <script>alert(1)</script>",
    currentHead: "Капитан Аларик",
    renown: "legendary",
    creed: "dogmatic",
    history: "Великая история Дома.",
    gmSecrets: "СЕКРЕТ_ТОЛЬКО_ДЛЯ_ГМ",
    legacies: [{ id: "l1", kind: "vow", title: "Клятва Трона", era: "M41", desc: "Защищать рубеж", gmNote: "ГМ_ЗАМЕТКА_ВЕХИ", active: true, pfMod: 1 }],
    lineage: [{ id: "p1", name: "Аларик I", title: "Основатель", epithet: "«Непокорный»", status: "reigning", note: "Правит твёрдо", gmNote: "ГМ_ТАЙНА_РОД" }],
    heirlooms: [{ id: "h1", name: "Клинок Зари", category: "relic", status: "held", holder: "Капитан", pfMod: 1, desc: "Силовой клинок предков", gmNote: "ГМ_ТАЙНА_РЕЛИК" }]
  };
  const snap = computeProtectorateSnapshot({ state: raw });

  const gmHtml = renderDynastyTab({ snap, isGM: true, dynName: "Фон Валанциус", crest: "", motto: "Per Aspera" });
  assert.ok(gmHtml.includes("Фон Валанциус"));
  assert.ok(gmHtml.includes("Клятва Трона"));
  assert.ok(gmHtml.includes("Аларик I"));
  assert.ok(gmHtml.includes("Клинок Зари"));
  assert.ok(gmHtml.includes("СЕКРЕТ_ТОЛЬКО_ДЛЯ_ГМ"));
  assert.ok(gmHtml.includes("ГМ_ЗАМЕТКА_ВЕХИ"));
  assert.ok(gmHtml.includes("ГМ_ТАЙНА_РОД"));
  assert.ok(gmHtml.includes("ГМ_ТАЙНА_РЕЛИК"));
  assert.equal(gmHtml.includes("<script>"), false, "HTML must be escaped");

  const playerHtml = renderDynastyTab({ snap, isGM: false, dynName: "Фон Валанциус", crest: "", motto: "Per Aspera" });
  assert.ok(playerHtml.includes("Фон Валанциус"));
  assert.ok(playerHtml.includes("Клятва Трона"));
  assert.equal(playerHtml.includes("СЕКРЕТ_ТОЛЬКО_ДЛЯ_ГМ"), false, "GM secrets must be hidden from players");
  assert.equal(playerHtml.includes("ГМ_ЗАМЕТКА_ВЕХИ"), false, "Legacy GM note must be hidden from players");
  assert.equal(playerHtml.includes("ГМ_ТАЙНА_РОД"), false, "Lineage GM note must be hidden from players");
  assert.equal(playerHtml.includes("ГМ_ТАЙНА_РЕЛИК"), false, "Heirloom GM note must be hidden from players");
  assert.equal(playerHtml.includes('data-pact="dyn-profile-edit"'), false, "Players must not see GM edit buttons");
});

test("Dynasty legacy presets and catalog constants are structurally valid", () => {
  assert.ok(Object.keys(DYNASTY_RENOWN).length >= 5);
  assert.ok(Object.keys(DYNASTY_CREEDS).length >= 5);
  assert.ok(Object.keys(DYNASTY_LEGACY_KINDS).length >= 5);
  assert.ok(Object.keys(LINEAGE_STATUSES).length >= 5);
  assert.ok(Object.keys(HEIRLOOM_CATEGORIES).length >= 5);
  assert.ok(Object.keys(HEIRLOOM_STATUSES).length >= 4);
  for (const p of DYNASTY_LEGACY_PRESETS) {
    assert.ok(p.key && p.label, "each preset needs key & label");
    assert.ok(DYNASTY_LEGACY_KINDS[p.kind], `preset ${p.key} must reference valid legacy kind`);
  }
});
