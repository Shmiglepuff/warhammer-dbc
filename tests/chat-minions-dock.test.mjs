import test from "node:test";
import assert from "node:assert/strict";

import { classifyChatContent, parseShieldTelemetry } from "../module/helpers/chat-enhance.mjs";
import { linkMinion, setMinionRole, getLinkedMinions } from "../module/automation/apps/minion-manager.mjs";
import { buildMinionsSheetContext } from "../module/sheets/actor/context-minions.mjs";
import { buildSceneDockModel } from "../module/apps/scene-dock.mjs";

function makeFlagActor(id, name, system = {}, items = []) {
  const flags = { "warhammer-dbc": {} };
  return {
    id,
    uuid: `Actor.${id}`,
    name,
    img: `assets/${id}.png`,
    isOwner: true,
    system,
    items,
    flags,
    getFlag(scope, key) {
      return flags[scope]?.[key];
    },
    async setFlag(scope, key, val) {
      flags[scope] ||= {};
      flags[scope][key] = structuredClone(val);
    },
    async unsetFlag(scope, key) {
      if (flags[scope]) delete flags[scope][key];
    }
  };
}

// ── Pillar 1: Chat Message Enhancement ──────────────────────────────────────

test("classifyChatContent detects every DBC category and outcome tone", () => {
  const shActive = classifyChatContent({ html: '<div class="wh-shield-msg shield-msg-active">Щит активирован</div>' });
  assert.equal(shActive.cat, "shield");
  assert.equal(shActive.tone, "ok");

  const shOff = classifyChatContent({ html: '<div class="wh-shield-msg shield-msg-off">Щит деактивирован</div>' });
  assert.equal(shOff.cat, "shield");
  assert.equal(shOff.tone, "off");

  const noo = classifyChatContent({ html: '<div class="wh-roll-result"><div class="roll-header">ИНФОЗРЕНИЕ — ДРАЙЗЕН</div></div>', text: "ИНФОЗРЕНИЕ — Второе зрение Ноосферы" });
  assert.equal(noo.cat, "noosphere");
  assert.equal(noo.tone, "info");

  const hackFail = classifyChatContent({ html: '<div class="wh-cog-hackmsg bad">Провал взлома</div>', text: "Провал взлома" });
  assert.equal(hackFail.cat, "noosphere");
  assert.equal(hackFail.tone, "fail");

  const apo = classifyChatContent({ html: '<div class="shx-apo-chat tone-ok">Рубикон Примарис пройден</div>', text: "Апотекарион: Рубикон Примарис успех" });
  assert.equal(apo.cat, "apothecarion");
  assert.equal(apo.tone, "ok");

  const night = classifyChatContent({ html: '<div class="nl-card">Ужас сцены</div>', text: "Liber Noctis" });
  assert.equal(night.cat, "night");

  const psyCrit = classifyChatContent({ html: '<div class="wh-roll-result is-crit" data-is-psy="1">Психосила</div>', text: "Манифестация" });
  assert.equal(psyCrit.cat, "psy");
  assert.equal(psyCrit.tone, "crit");

  const attack = classifyChatContent({ html: '<div class="wh-roll-result is-ok"><div class="roll-damage-section">12</div></div>' });
  assert.equal(attack.cat, "attack");
  assert.equal(attack.tone, "ok");

  const fumble = classifyChatContent({ html: '<div class="wh-roll-result is-fumble">100</div>' });
  assert.equal(fumble.cat, "roll");
  assert.equal(fumble.tone, "fumble");

  const rp = classifyChatContent({ html: "<p>Во имя Императора!</p>", text: "Во имя Императора!" });
  assert.equal(rp.cat, "rp");
  assert.equal(rp.tone, "neutral");
});

test("parseShieldTelemetry extracts structured chips for technological & sorcerous shields", () => {
  const active = parseShieldTelemetry(
    "Embedded Refractor / Встроенный Рефрактор — рейтинг 1–35, перегрузка 1–10. Тип: Купол, природа: Технологический.",
    "wh-shield-msg shield-msg-active"
  );
  assert.equal(active.statusTag, "АКТИВЕН");
  assert.equal(active.statusTone, "ok");
  assert.equal(active.chips.length, 4);
  assert.equal(active.chips.find(c => c.kind === "rating")?.value, "1–35");
  assert.equal(active.chips.find(c => c.kind === "overload")?.value, "1–10");
  assert.equal(active.chips.find(c => c.kind === "type")?.value, "Купол");
  assert.equal(active.chips.find(c => c.kind === "nature")?.value, "Технологический");
  assert.equal(active.chips.find(c => c.kind === "nature")?.icon, "fa-microchip");

  const sorc = parseShieldTelemetry(
    "Покров Варпа — рейтинг 1-45, без перегрузки. Тип: Дефлектор, природа: Чародейский.",
    "wh-shield-msg shield-msg-overload"
  );
  assert.equal(sorc.statusTag, "ПЕРЕГРУЗКА");
  assert.equal(sorc.statusTone, "warn");
  assert.equal(sorc.chips.find(c => c.kind === "safe")?.value, "нет");
  assert.equal(sorc.chips.find(c => c.kind === "nature")?.icon, "fa-wand-magic-sparkles");

  const off = parseShieldTelemetry("Embedded Refractor выключен.", "wh-shield-msg shield-msg-off");
  assert.equal(off.statusTag, "ОТКЛЮЧЁН");
  assert.equal(off.statusTone, "off");
  assert.equal(off.chips.length, 0);
});

// ── Pillar 2: Character Sheet Minion Manager ────────────────────────────────

test("setMinionRole switches minion role and syncs isMastiff/isBeast flags", async () => {
  const owner = makeFlagActor("own1", "Инквизитор");
  await linkMinion(owner, { uuid: "Actor.m1", alias: "Сервитор Альфа", role: "minion" });
  const r1 = await setMinionRole(owner, "Actor.m1", "mastiff");
  assert.equal(r1.ok, true);
  assert.equal(r1.role, "mastiff");
  let list = getLinkedMinions(owner);
  assert.equal(list[0].role, "mastiff");
  assert.equal(list[0].isMastiff, true);
  assert.equal(list[0].isBeast, false);

  const r2 = await setMinionRole(owner, "Actor.m1", "beast");
  assert.equal(r2.ok, true);
  list = getLinkedMinions(owner);
  assert.equal(list[0].role, "beast");
  assert.equal(list[0].isMastiff, false);
  assert.equal(list[0].isBeast, true);

  const rMissing = await setMinionRole(owner, "Actor.nope", "gunner");
  assert.equal(rMissing.ok, false);
  assert.equal(rMissing.reason, "not-found");
});

test("buildMinionsSheetContext builds cards with HP states, conditions, Highborn loyalty & Zagonshchik validation", async () => {
  const owner = makeFlagActor("own2", "Загонщик Лорд", {
    bio: { homeworldId: "highborn" },
    eliteArchetype: "Загонщик",
    characteristics: { fel: { total: 40 }, per: { total: 45, bonus: 4 }, int: { total: 35, bonus: 3 } }
  });
  const mastiff = makeFlagActor("m1", "Кибермастиф Рекс", {
    wounds: { value: 4, max: 16, critical: 2 },
    conditions: { bleeding: true, bleedingLevel: 2 }
  });
  const missingUuid = "Actor.deleted99";

  await linkMinion(owner, { uuid: mastiff.uuid, alias: mastiff.name, role: "mastiff", initiativeSync: true, isMastiff: true });
  await linkMinion(owner, { uuid: missingUuid, alias: "Потерянный Стрелок", role: "gunner", initiativeSync: false });

  const docs = new Map([[mastiff.uuid, mastiff]]);
  const ctx = buildMinionsSheetContext(owner, { resolveDoc: u => docs.get(u) || null, combat: null });

  assert.equal(ctx.count, 2);
  assert.equal(ctx.hasLinks, true);
  assert.equal(ctx.syncedCount, 1);
  assert.equal(ctx.highbornLoyalty, 10);
  assert.equal(ctx.showZagonBanner, true);
  assert.equal(ctx.validation.activeMastiffs, 1);
  assert.equal(ctx.cards[0].hpPct, 25);
  assert.equal(ctx.cards[0].hpState, "crit");
  assert.equal(ctx.cards[0].loyalty.total, 50);
  assert.ok(ctx.cards[0].conds.some(c => c.key === "bleeding"));
  assert.equal(ctx.cards[1].missing, true);
  assert.equal(ctx.cards[1].hpState, "missing");
});

// ── Pillar 3: Top-Left Scene Nexus + Tech-Info Dock ─────────────────────────

test("buildSceneDockModel formats fallback location, Nexus group eyebrow, telemetry pills & sorted player orbs", () => {
  const empty = buildSceneDockModel({});
  assert.equal(empty.sceneName, "Неизвестное место");
  assert.equal(empty.eyebrow, "ВЫ ЗДЕСЬ");
  assert.equal(empty.thumb, "");
  assert.equal(empty.summaryPills.length, 1);

  const model = buildSceneDockModel({
    scene: {
      id: "sc1",
      name: "Мостик «Тирана»",
      thumb: "maps/bridge.webp",
      grid: { distance: 2, units: "м" },
      tokens: [{ id: "t1" }, { id: "t2" }, { id: "t3" }]
    },
    group: { id: "g1", name: "Крейсер Тиран" },
    subgroup: { id: "sg1", name: "Палуба I" },
    veil: { base: 3, manual: 0, god: "tzeentch", factors: {}, rituals: [] },
    env: { weather: "storm", temp: -25, gravity: 0.8, rad: 4, note: "Кислотные испарения" },
    night: { terror: 7, light: "dark", shift: 0 },
    combat: { started: true, round: 3, turn: 1, combatants: [{}, {}, {}, {}] },
    scenes: [
      { id: "sc1", name: "Мостик «Тирана»" },
      { id: "sc2", name: "Апотекарион" }
    ],
    users: [
      { id: "uGM", name: "Мастер", isGM: true, active: true, color: "#16467a", viewedScene: "sc1" },
      { id: "u1", name: "Игрок 1", isGM: false, active: true, color: "#b85d19", viewedScene: "sc1", character: { id: "a1", name: "Драйзен" } },
      { id: "u2", name: "Игрок 2", isGM: false, active: true, color: "javascript:bad", viewedScene: "sc2", character: { id: "a2", name: "Ворр" } },
      { id: "uOff", name: "Оффлайн", isGM: false, active: false, color: "#111111" }
    ],
    isGM: true
  });

  assert.equal(model.eyebrow, "ВЫ ЗДЕСЬ · Крейсер Тиран · Палуба I");
  assert.equal(model.thumb, "maps/bridge.webp");
  assert.equal(model.alertTone, "danger");
  assert.equal(model.veil.signed, "+3");
  assert.equal(model.veil.godLabel, "Тзинч");
  assert.equal(model.env.radLvl, 4);
  assert.equal(model.night.terror, 7);
  assert.equal(model.night.terrorTone, "high");
  assert.equal(model.sceneMeta.gridText, "2 м");
  assert.equal(model.sceneMeta.tokenCount, 3);
  assert.equal(model.sceneMeta.combatText, "Раунд 3 · ход 2/4");
  assert.equal(model.summaryPills.length, 2);

  // Offline user filtered out, players sorted before GM, unsafe color sanitized
  assert.equal(model.players.length, 3);
  assert.equal(model.players[0].initial, "В");
  assert.match(model.players[0].color, /^#[0-9a-fA-F]{6}$/);
  assert.equal(model.players[0].onThisScene, false);
  assert.ok(model.players[0].tooltip.includes("Апотекарион"));
  assert.equal(model.players[1].initial, "Д");
  assert.equal(model.players[1].onThisScene, true);
  assert.equal(model.players[2].isGM, true);
  assert.equal(model.players[2].initial, "М");
});
