import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { classifyChatContent, parseRollVerdict, parseShieldTelemetry, resolveSpeakerTokenImage } from "../module/helpers/chat-enhance.mjs";
import { resolveHudWeaponIcon, resolveChatIcon, resolveSheetItemIcon, resolveShipWeaponIcon } from "../module/helpers/hud-icons.mjs";
import { linkMinion, setMinionRole, getLinkedMinions } from "../module/automation/apps/minion-manager.mjs";
import { buildMinionsSheetContext } from "../module/sheets/actor/context-minions.mjs";
import {
  buildSceneDockModel,
  resolveActiveSectorName,
  isSceneDockHidden,
  setSceneDockHidden,
  toggleSceneDockHidden
} from "../module/apps/scene-dock.mjs";
import { computeSidebarVisibility, HIDDEN_SIDEBAR_TABS, PLAYER_CORE_TABS } from "../module/ui/sidebar-rail.mjs";
import {
  GROUP_SKILLS_DEF,
  GROUP_SKILL_CATALOG,
  GROUP_SKILL_SPECIALTIES,
  buildGroupSkillSelectModel,
  getGroupSkillSpecMeta,
  ruSpecialty,
  specialtyMatches
} from "../module/constants/skills.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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

  const sys = classifyChatContent({ html: '<div class="wh-roll-result"><div class="roll-header">АВТООБНОВЛЕНИЕ МИРА → V0.6.12</div></div>', text: "АВТООБНОВЛЕНИЕ МИРА → V0.6.12 · Версия системы" });
  assert.equal(sys.cat, "system");
  assert.equal(sys.label, "СИСТЕМА");

  const faith = classifyChatContent({ html: '<div class="wh-dp-card"><div class="wh-dp-card-h">Очки Судьбы восстановлены</div></div>', text: "Очки Судьбы восстановлены" });
  assert.equal(faith.cat, "faith");

  const craft = classifyChatContent({ html: '<div class="wh-craft-msg"><div class="wh-craft-msg-sum ok">Итог смены</div></div>', text: "Мастерская" });
  assert.equal(craft.cat, "craft");
  assert.equal(craft.tone, "ok");

  const nlWidget = classifyChatContent({ html: '<div class="wh-nl-card"><header><b>Создать ужас</b></header></div>', text: "Создать ужас" });
  assert.equal(nlWidget.cat, "night");

  const ship = classifyChatContent({ html: '<div class="wh-roll-result"><button class="wh-ship-dmg-btn">Урон</button></div>', text: "Макробатарея" });
  assert.equal(ship.cat, "ship");

  const rawDice = classifyChatContent({ html: '<div class="dice-roll"><div class="dice-total">42</div></div>', text: "1d100 42" });
  assert.equal(rawDice.cat, "roll");

  const dmgApplied = classifyChatContent({ html: '<div class="wh-roll-result"><div class="roll-header">Урон → Драйзен</div><div class="dmg-absorption-detail">AP 4</div><div class="roll-hit-dmg roll-hit-dmg-bad">7</div></div>', text: "Урон → Драйзен" });
  assert.equal(dmgApplied.cat, "attack");
  assert.equal(dmgApplied.tone, "fail");

  const dmgAbsorbed = classifyChatContent({ html: '<div class="wh-roll-result"><div class="roll-header">Урон → Драйзен</div><div class="dmg-absorption-detail">AP 8</div></div>', text: "Урон → Драйзен" });
  assert.equal(dmgAbsorbed.cat, "attack");
  assert.equal(dmgAbsorbed.tone, "ok");

  const pathLost = classifyChatContent({ html: '<div class="wh-path-card lost"><b>Путь Воина</b></div>', text: "Путь Воина" });
  assert.equal(pathLost.cat, "psy");
  assert.equal(pathLost.tone, "fail");

  const possOk = classifyChatContent({ html: '<div class="wh-poss-card"><div class="wh-poss-card-r"><span class="ok">Успех</span></div></div>', text: "Проявление" });
  assert.equal(possOk.cat, "psy");
  assert.equal(possOk.tone, "ok");

  const veilHigh = classifyChatContent({ html: '<div class="wh-veil-chat wv-tier-3"></div>', text: "Истончение Завесы" });
  assert.equal(veilHigh.cat, "psy");
  assert.equal(veilHigh.tone, "fail");

  const tarot = classifyChatContent({ html: '<div class="wh-tarot-reading"><div class="tr-head">Таро</div></div>', text: "Таро Императора" });
  assert.equal(tarot.cat, "faith");

  const prot = classifyChatContent({ html: '<div class="wh-chat-card sx-jump-card"><div class="wh-cc-head">Приобретение</div></div>', text: "Успех" });
  assert.equal(prot.cat, "ship");
  assert.equal(prot.tone, "ok");
});

test("resolveHudWeaponIcon & resolveChatIcon map stock SVGs to painted 40k webp and preserve custom art", () => {
  assert.ok(resolveHudWeaponIcon({ name: "Болт-пистолет", img: "systems/warhammer-dbc/assets/item-icons/weapon-pistol.svg", system: { weaponClass: "pistol" } }).endsWith("/wpn-pistol.webp"));
  assert.ok(resolveHudWeaponIcon({ name: "Хотшот-лазган", img: "systems/warhammer-dbc/assets/item-icons/weapon-basic.svg", system: { weaponClass: "basic" } }).endsWith("/wpn-rifle.webp"));
  assert.ok(resolveHudWeaponIcon({ name: "Пиломеч", img: "systems/warhammer-dbc/assets/item-icons/weapon-melee.svg", system: { weaponClass: "melee" } }).endsWith("/wpn-chainsword.webp"));
  assert.ok(resolveHudWeaponIcon({ name: "Тяжёлый болтер", img: "icons/svg/sword.svg", system: { weaponClass: "heavy" } }).endsWith("/wpn-heavy.webp"));
  assert.ok(resolveHudWeaponIcon({ name: "Силовой топор", img: "", system: { weaponClass: "melee" } }).endsWith("/wpn-axe.webp"));
  assert.ok(resolveHudWeaponIcon({ name: "Боевой нож", img: "", system: { weaponClass: "melee" } }).endsWith("/wpn-knife.webp"));
  assert.ok(resolveHudWeaponIcon({ name: "Психосиловой посох", img: "", system: { weaponClass: "melee" } }).endsWith("/wpn-staff.webp"));
  assert.ok(resolveHudWeaponIcon({ name: "Силовой кулак", img: "", system: { weaponClass: "melee" } }).endsWith("/wpn-gauntlet.webp"));
  assert.equal(resolveHudWeaponIcon({ name: "Реликтовый клинок", img: "worlds/mygame/custom-blade.webp", system: { weaponClass: "melee" } }), "worlds/mygame/custom-blade.webp");

  assert.ok(resolveChatIcon({ cat: "roll", title: "Уклонение" }).endsWith("/act-dodge.webp"));
  assert.ok(resolveChatIcon({ cat: "roll", title: "Парирование" }).endsWith("/act-parry.webp"));
  assert.ok(resolveChatIcon({ cat: "psy", title: "Молния Варпа" }).endsWith("/mod-psy.webp"));
  assert.ok(resolveChatIcon({ cat: "night", title: "Создать ужас" }).endsWith("/mod-night.webp"));
  assert.ok(resolveChatIcon({ cat: "faith", title: "Молитва" }).endsWith("/mod-faith.webp"));
  assert.ok(resolveChatIcon({ cat: "shield", title: "Рефрактор" }).endsWith("/mod-armor.webp"));

  // Sheet item icons: weapons, armor, ammo, gear, tools, implants (preserving custom art)
  assert.ok(resolveSheetItemIcon({ type: "weapon", name: "Болтер (Астартес)", img: "systems/warhammer-dbc/assets/item-icons/weapon-basic.svg", system: { weaponClass: "basic" } }).endsWith("/wpn-rifle.webp"));
  assert.ok(resolveSheetItemIcon({ type: "weapon", name: "Болт Пистолет", img: "systems/warhammer-dbc/assets/item-icons/weapon-pistol.svg", system: { weaponClass: "pistol" } }).endsWith("/wpn-pistol.webp"));
  assert.ok(resolveSheetItemIcon({ type: "weapon", name: "Боевой Нож Астартес", img: "systems/warhammer-dbc/assets/item-icons/weapon-melee.svg", system: { weaponClass: "melee" } }).endsWith("/wpn-knife.webp"));
  assert.ok(resolveSheetItemIcon({ type: "armor", name: "Силовая Броня", img: "systems/warhammer-dbc/assets/item-icons/armor.svg" }).endsWith("/arm-power.webp"));
  assert.ok(resolveSheetItemIcon({ type: "implant", name: "Бионическое сердце", img: "systems/warhammer-dbc/assets/item-icons/implant.svg", system: { category: "bioimplant" } }).endsWith("/implant/imp-organ.webp"));
  assert.ok(resolveSheetItemIcon({ type: "gear", name: "Ауспекс", img: "systems/warhammer-dbc/assets/item-icons/gear.svg" }).endsWith("/gear/gear-auspex.webp"));
  assert.ok(resolveSheetItemIcon({ type: "ammo", name: "Болтерные патроны", img: "systems/warhammer-dbc/assets/item-icons/ammo-bolt.svg" }).endsWith("/ammo/ammo-bolt.webp"));
  assert.equal(resolveSheetItemIcon({ type: "armor", name: "Авторская броня", img: "worlds/x/my-armor.webp" }), "worlds/x/my-armor.webp");
});

test("resolveSpeakerTokenImage prefers clean actor portrait without round token border, falls back to token texture, skips mystery-man", () => {
  const actorA = { id: "a1", name: "Офицер Гвардии", img: "worlds/w1/officer-portrait.webp", prototypeToken: { texture: { src: "worlds/w1/officer-token.webp" } } };
  const actorB = { id: "a2", name: "Новичок", img: "icons/svg/mystery-man.svg", prototypeToken: { texture: { src: "worlds/w1/recruit-token.webp" } } };
  const actorEmpty = { id: "a3", name: "Пустой", img: "icons/svg/mystery-man.svg", prototypeToken: { texture: { src: "icons/svg/mystery-man.svg" } } };

  const fakeGame = {
    scenes: {
      get: (id) => id === "sc1" ? { tokens: { get: (tid) => tid === "t1" ? { texture: { src: "worlds/w1/live-token.webp" }, actor: actorA } : null } } : null,
      active: { tokens: { find: () => null } }
    },
    actors: {
      get: (id) => ({ a1: actorA, a2: actorB, a3: actorEmpty }[id] || null),
      find: (fn) => [actorA, actorB, actorEmpty].find(fn) || null
    }
  };

  assert.equal(resolveSpeakerTokenImage({ speaker: { scene: "sc1", token: "t1", actor: "a1" } }, { gameRef: fakeGame }), "worlds/w1/officer-portrait.webp");
  assert.equal(resolveSpeakerTokenImage({ speaker: { actor: "a1" } }, { gameRef: fakeGame }), "worlds/w1/officer-portrait.webp");
  assert.equal(resolveSpeakerTokenImage({ speaker: { actor: "a2" } }, { gameRef: fakeGame }), "worlds/w1/recruit-token.webp");
  assert.equal(resolveSpeakerTokenImage({ speaker: { alias: "Офицер Гвардии" } }, { gameRef: fakeGame }), "worlds/w1/officer-portrait.webp");
  assert.equal(resolveSpeakerTokenImage({ speaker: { actor: "a3" } }, { gameRef: fakeGame }), null);
});

test("parseRollVerdict extracts 40k stamp, degrees of success/failure, pips & math fallback", () => {
  const ok = parseRollVerdict({
    outcomeText: "Успех — 4 степени успеха",
    rollVal: "32",
    targetVal: "65",
    classes: "wh-roll-result cc is-ok"
  });
  assert.equal(ok.kind, "ok");
  assert.equal(ok.stamp, "УСПЕХ");
  assert.equal(ok.degrees, 4);
  assert.equal(ok.degLabel, "+4 СУ");
  assert.equal(ok.pipCount, 4);
  assert.equal(ok.extraPips, 0);
  assert.equal(ok.extraNote, "");

  const crit = parseRollVerdict({
    outcomeText: "Крит. успех — 10 степеней успеха · Попадание в голову",
    rollVal: "01",
    targetVal: "95",
    classes: "is-crit"
  });
  assert.equal(crit.kind, "crit");
  assert.equal(crit.degrees, 10);
  assert.equal(crit.degLabel, "+10 СУ");
  assert.equal(crit.pipCount, 8);
  assert.equal(crit.extraPips, 2);
  assert.ok(crit.extraNote.includes("Попадание в голову"));

  const failMath = parseRollVerdict({
    outcomeText: "Провал",
    rollVal: "84",
    targetVal: "52",
    classes: "is-fail"
  });
  assert.equal(failMath.kind, "fail");
  assert.equal(failMath.degrees, 4);
  assert.equal(failMath.degLabel, "−4 СП");

  const dodgeFail = parseRollVerdict({
    outcomeText: "✗ Уклонение провалено — 4 степени. Попадания проходят.",
    rollVal: "84",
    targetVal: "48",
    classes: "is-fail"
  });
  assert.equal(dodgeFail.kind, "fail");
  assert.equal(dodgeFail.degrees, 4);
  assert.equal(dodgeFail.extraNote, "Попадания проходят.");

  const psyOk = parseRollVerdict({
    outcomeText: "Манифестация удалась — 2 степени",
    rollVal: "21",
    targetVal: "55",
    classes: "is-ok"
  });
  assert.equal(psyOk.kind, "ok");
  assert.equal(psyOk.degrees, 2);
  assert.equal(psyOk.extraNote, "");

  const techAuto = parseRollVerdict({
    outcomeText: "Автоматическая активация (без теста)",
    classes: "is-ok"
  });
  assert.equal(techAuto.kind, "ok");
  assert.equal(techAuto.extraNote, "");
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
  assert.equal(model.auspex.top, "-25°C · ☢4");
  assert.ok(model.auspex.sub.includes("Зв +3"));
  assert.ok(model.auspex.sub.includes("Ужас 7"));
  assert.ok(model.activeAlerts.length >= 4);

  // Active sector name resolution (v3 envelope primary + extra atlas)
  const fakeSettings = (k) => k === "sectorAtlas" ? {
    _primaryMeta: { id: "primary", name: "Предел Безмолвия" },
    _extra: { calixis: { name: "Сектор Каликсида" } }
  } : "Сектор";
  assert.equal(resolveActiveSectorName(fakeSettings, ""), "Предел Безмолвия");
  assert.equal(resolveActiveSectorName(fakeSettings, "calixis"), "Сектор Каликсида");
});

test("Rogue Trader UI assets exist and Scene Dock uses euphonic 'АУСПЕКС МИРА' litany", () => {
  const uiAssets = [
    "assets/rogue-trader/ui/rt-cog-porthole.webp",
    "assets/rogue-trader/ui/rt-wing-finial.webp",
    "assets/rogue-trader/ui/rt-gothic-arch.webp",
    "assets/rogue-trader/ui/rt-purity-seal.webp",
    "assets/rogue-trader/ui/rt-portrait-reliquary.webp",
    "assets/rogue-trader/ui/rt-hud-chassis.webp",
    "assets/rogue-trader/ui/rt-hud-chassis-night.webp",
    "assets/rogue-trader/ui/rt-hud-chassis-khorne.webp",
    "assets/rogue-trader/ui/rt-hud-chassis-nurgle.webp",
    "assets/rogue-trader/ui/rt-hud-chassis-tzeentch.webp",
    "assets/rogue-trader/ui/rt-hud-chassis-slaanesh.webp",
    "assets/rogue-trader/ui/rt-hud-chassis-undivided.webp",
    "assets/rogue-trader/ui/rt-dock-chassis.webp",
    "assets/rogue-trader/ui/rt-dock-chassis-night.webp",
    "assets/rogue-trader/ui/rt-dock-chassis-khorne.webp",
    "assets/rogue-trader/ui/rt-dock-chassis-nurgle.webp",
    "assets/rogue-trader/ui/rt-dock-chassis-tzeentch.webp",
    "assets/rogue-trader/ui/rt-dock-chassis-slaanesh.webp",
    "assets/rogue-trader/ui/rt-dock-chassis-undivided.webp",
    "assets/rogue-trader/ui/rt-wing-finial-night.webp",
    "assets/rogue-trader/ui/rt-wing-finial-khorne.webp",
    "assets/rogue-trader/ui/rt-wing-finial-nurgle.webp",
    "assets/rogue-trader/ui/rt-wing-finial-tzeentch.webp",
    "assets/rogue-trader/ui/rt-wing-finial-slaanesh.webp",
    "assets/rogue-trader/ui/rt-wing-finial-undivided.webp",
    "assets/rogue-trader/ui/rt-chat-panel.webp",
    "assets/rogue-trader/ui/rt-chat-panel-night.webp",
    "assets/rogue-trader/ui/rt-chat-panel-khorne.webp",
    "assets/rogue-trader/ui/rt-chat-panel-nurgle.webp",
    "assets/rogue-trader/ui/rt-chat-panel-tzeentch.webp",
    "assets/rogue-trader/ui/rt-chat-panel-slaanesh.webp",
    "assets/rogue-trader/ui/rt-chat-panel-undivided.webp",
    "assets/rogue-trader/ui/rt-chat-dial.webp",
    "assets/rogue-trader/ui/rt-chat-dial-night.webp",
    "assets/rogue-trader/ui/rt-chat-dial-khorne.webp",
    "assets/rogue-trader/ui/rt-chat-dial-nurgle.webp",
    "assets/rogue-trader/ui/rt-chat-dial-tzeentch.webp",
    "assets/rogue-trader/ui/rt-chat-dial-slaanesh.webp",
    "assets/rogue-trader/ui/rt-chat-dial-undivided.webp",
    "assets/rogue-trader/ui/rt-chat-auspex-well.webp",
    "assets/rogue-trader/ui/rt-chat-auspex-well-night.webp",
    "assets/rogue-trader/ui/rt-chat-auspex-well-khorne.webp",
    "assets/rogue-trader/ui/rt-chat-auspex-well-nurgle.webp",
    "assets/rogue-trader/ui/rt-chat-auspex-well-tzeentch.webp",
    "assets/rogue-trader/ui/rt-chat-auspex-well-slaanesh.webp",
    "assets/rogue-trader/ui/rt-chat-auspex-well-undivided.webp",
    "assets/rogue-trader/ui/rt-chat-lozenge.webp",
    "assets/rogue-trader/ui/rt-chat-lozenge-night.webp",
    "assets/rogue-trader/ui/rt-chat-lozenge-khorne.webp",
    "assets/rogue-trader/ui/rt-chat-lozenge-nurgle.webp",
    "assets/rogue-trader/ui/rt-chat-lozenge-tzeentch.webp",
    "assets/rogue-trader/ui/rt-chat-lozenge-slaanesh.webp",
    "assets/rogue-trader/ui/rt-chat-lozenge-undivided.webp",
    "assets/rogue-trader/ui/rt-chat-ico-frame.webp",
    "assets/rogue-trader/ui/rt-chat-ico-frame-night.webp",
    "assets/rogue-trader/ui/rt-chat-ico-frame-khorne.webp",
    "assets/rogue-trader/ui/rt-chat-ico-frame-nurgle.webp",
    "assets/rogue-trader/ui/rt-chat-ico-frame-tzeentch.webp",
    "assets/rogue-trader/ui/rt-chat-ico-frame-slaanesh.webp",
    "assets/rogue-trader/ui/rt-chat-ico-frame-undivided.webp",
    "assets/rogue-trader/ui/rt-chat-well.webp",
    "assets/rogue-trader/ui/rt-chat-well-night.webp",
    "assets/rogue-trader/ui/rt-chat-well-khorne.webp",
    "assets/rogue-trader/ui/rt-chat-well-nurgle.webp",
    "assets/rogue-trader/ui/rt-chat-well-tzeentch.webp",
    "assets/rogue-trader/ui/rt-chat-well-slaanesh.webp",
    "assets/rogue-trader/ui/rt-chat-well-undivided.webp",
    "assets/rogue-trader/ui/rt-chat-btn.webp",
    "assets/rogue-trader/ui/rt-chat-btn-night.webp",
    "assets/rogue-trader/ui/rt-chat-btn-khorne.webp",
    "assets/rogue-trader/ui/rt-chat-btn-nurgle.webp",
    "assets/rogue-trader/ui/rt-chat-btn-tzeentch.webp",
    "assets/rogue-trader/ui/rt-chat-btn-slaanesh.webp",
    "assets/rogue-trader/ui/rt-chat-btn-undivided.webp",
    "assets/rogue-trader/ui/rt-rail-plate.webp",
    "assets/rogue-trader/ui/rt-rail-plate-night.webp",
    "assets/rogue-trader/ui/rt-rail-plate-khorne.webp",
    "assets/rogue-trader/ui/rt-rail-plate-nurgle.webp",
    "assets/rogue-trader/ui/rt-rail-plate-tzeentch.webp",
    "assets/rogue-trader/ui/rt-rail-plate-slaanesh.webp",
    "assets/rogue-trader/ui/rt-rail-plate-undivided.webp",
    "assets/rogue-trader/ui/rt-rail-btn.webp",
    "assets/rogue-trader/ui/rt-rail-btn-night.webp",
    "assets/rogue-trader/ui/rt-rail-btn-khorne.webp",
    "assets/rogue-trader/ui/rt-rail-btn-nurgle.webp",
    "assets/rogue-trader/ui/rt-rail-btn-tzeentch.webp",
    "assets/rogue-trader/ui/rt-rail-btn-slaanesh.webp",
    "assets/rogue-trader/ui/rt-rail-btn-undivided.webp",
    "assets/rogue-trader/ui/rt-rail-btn-active.webp",
    "assets/rogue-trader/ui/rt-rail-btn-active-night.webp",
    "assets/rogue-trader/ui/rt-rail-btn-active-khorne.webp",
    "assets/rogue-trader/ui/rt-rail-btn-active-nurgle.webp",
    "assets/rogue-trader/ui/rt-rail-btn-active-tzeentch.webp",
    "assets/rogue-trader/ui/rt-rail-btn-active-slaanesh.webp",
    "assets/rogue-trader/ui/rt-rail-btn-active-undivided.webp",
    "assets/rogue-trader/hud-icons/wpn-pistol.webp",
    "assets/rogue-trader/hud-icons/wpn-rifle.webp",
    "assets/rogue-trader/hud-icons/wpn-chainsword.webp",
    "assets/rogue-trader/hud-icons/wpn-heavy.webp",
    "assets/rogue-trader/hud-icons/wpn-axe.webp",
    "assets/rogue-trader/hud-icons/wpn-knife.webp",
    "assets/rogue-trader/hud-icons/wpn-staff.webp",
    "assets/rogue-trader/hud-icons/wpn-gauntlet.webp",
    "assets/rogue-trader/hud-icons/act-dodge.webp",
    "assets/rogue-trader/hud-icons/act-parry.webp",
    "assets/rogue-trader/hud-icons/mod-armor.webp",
    "assets/rogue-trader/hud-icons/mod-faith.webp",
    "assets/rogue-trader/hud-icons/mod-night.webp",
    "assets/rogue-trader/hud-icons/mod-psy.webp",
    "assets/rogue-trader/hud-icons/mod-tech.webp",
    "assets/rogue-trader/hud-icons/mod-skills.webp",
    "assets/rogue-trader/hud-icons/mod-cond.webp",
    "assets/rogue-trader/ui/rt-hud-portrait-metal.webp",
    "assets/rogue-trader/ui/rt-hud-shoulder.webp",
    "assets/rogue-trader/ui/rt-hud-rail-tile.webp",
    "assets/rogue-trader/ui/rt-hud-crest-center.webp",
    "assets/rogue-trader/ui/rt-hud-plate-bg.webp",
    "assets/rogue-trader/ui/rt-pilaster.webp",
    "assets/rogue-trader/ui/rt-candles.webp"
  ];
  for (const rel of uiAssets) {
    const abs = path.join(ROOT_DIR, rel);
    assert.ok(fs.existsSync(abs), `Missing Rogue Trader UI asset: ${rel}`);
    assert.ok(fs.statSync(abs).size > 1000, `Empty/corrupt UI asset: ${rel}`);
  }

  const dockSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/scene-dock.mjs"), "utf8");
  const navCss  = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-nav.css"), "utf8");
  assert.ok(dockSrc.includes("АУСПЕКС МИРА"), "Scene Dock should display euphonic 'АУСПЕКС МИРА' label");
  assert.ok(dockSrc.includes("ПОКАЗАНИЯ АУСПЕКСА"), "Scene Dock popover should display 'ПОКАЗАНИЯ АУСПЕКСА'");
  assert.ok(!dockSrc.includes("ТЕХ. ИНФА"), "Scene Dock should no longer contain 'ТЕХ. ИНФА'");
  assert.ok(dockSrc.includes("wh-sd-card"), "Scene Dock should render unified .wh-sd-card cartouche");
  assert.ok(dockSrc.includes("wh-sd-hide") && dockSrc.includes("wh-sd-restore"), "Scene Dock should include hide/restore toggle buttons");
  assert.ok(dockSrc.includes('data-sd-act="veil"') && dockSrc.includes("Завеса и Мистика"), "Scene Dock control panel should expose Veil & Mystic button");
  assert.ok(dockSrc.includes('data-sd-act="tarot"') && dockSrc.includes("Таро Императора"), "Scene Dock control panel should expose Emperor's Tarot button");
  assert.ok(navCss.includes(".wh-sd-hide") && navCss.includes(".wh-sd-restore"), "cog-nav.css should style hide/restore toggle buttons");

  // Scene Dock hide/show state helper persists to localStorage cleanly
  const lsStore = new Map();
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: k => (lsStore.has(k) ? lsStore.get(k) : null),
    setItem: (k, v) => lsStore.set(k, String(v))
  };
  try {
    setSceneDockHidden(false);
    assert.equal(isSceneDockHidden(), false);
    assert.equal(toggleSceneDockHidden(), true);
    assert.equal(lsStore.get("wh-scene-dock-hidden"), "1");
    assert.equal(toggleSceneDockHidden(), false);
    assert.equal(lsStore.get("wh-scene-dock-hidden"), "0");
  } finally {
    globalThis.localStorage = prevLS;
  }

  // Pause overlay dims full screen via .whp-veil (never display:none, pointer-events:none)
  const uiCss = fs.readFileSync(path.join(ROOT_DIR, "styles/themes/ui.css"), "utf8");
  const veilRule = uiCss.match(/#pause\s+\.whp-veil\s*\{([^}]*)\}/)?.[1] || "";
  assert.ok(veilRule.includes("position: fixed") && veilRule.includes("pointer-events: none"), "Pause .whp-veil must cover full viewport non-blocking");
  assert.ok(!/display:\s*none/i.test(veilRule), "Pause .whp-veil must be visible when paused");
  assert.ok(dockSrc.includes("WEATHER_FA_ICONS") && dockSrc.includes("weatherFaIcon"), "Scene Dock should map weather keys to FontAwesome icons");
  assert.ok(
    /\.wh-sd-cog-frame\s*\{[^}]*z-index:\s*1\b/i.test(navCss) && /\.wh-sd-med-inner\s*\{[^}]*z-index:\s*2\b/i.test(navCss),
    "Scene Dock dial frame must stay behind .wh-sd-med-inner (z-index 1 vs 2) so opaque dial texture never blacks out portrait/sigil"
  );

  const hudTpl = fs.readFileSync(path.join(ROOT_DIR, "templates/apps/hud.hbs"), "utf8");
  const hudCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-hud.css"), "utf8");
  assert.ok(!hudTpl.includes("whx-chassis-seal"), "HUD template should have purity seal removed");
  assert.ok(!hudCss.includes("whx-chassis-seal"), "HUD CSS should have purity seal removed");
  assert.ok(!hudCss.includes("Consolas"), "HUD CSS should use bundled WH Cyrillic fonts instead of Consolas");

  const chatJs = fs.readFileSync(path.join(ROOT_DIR, "module/helpers/chat-enhance.mjs"), "utf8");
  const chatCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-chat-vox.css"), "utf8");
  assert.ok(!chatJs.includes("wh-vx-pips"), "Result well should not render cryptic vertical pips");
  assert.ok(!chatJs.includes("wh-vx-scale"), "Result well should not render unlabeled progress slider");
  assert.ok(!chatJs.includes("makeDialNeedleSvg"), "Chat dial should use full rim glow instead of crooked needle dash");
  assert.ok(!/<line\b[^>]*x1="32"\s+y1="9\.5"/i.test(chatJs), "Chat dial SVG must not draw radial needle tick line");
  assert.ok(chatJs.includes("wh-vx-dial-rim"), "Chat dial SVG should render glowing rim ring");
  assert.ok(
    !/\.wh-sd-aus-gear:hover(?:\s*>\s*i)?\s*\{[^}]*rotate\(/i.test(navCss)
      && /\.wh-sd-aus-gear\s*\{[^}]*display:\s*inline-flex;[^}]*align-items:\s*center;[^}]*justify-content:\s*center/is.test(navCss),
    "Scene Dock gear button must stay centered without rotation animation"
  );
  assert.ok(!chatCss.includes(".wh-vx-pips"), "Chat CSS should have dead pips rules removed");
  assert.ok(!chatCss.includes(".wh-vx-scale"), "Chat CSS should have dead scale slider rules removed");
  assert.ok(
    /\.folder-header\s*\{[^}]*position:\s*sticky/i.test(chatCss),
    "Sidebar .folder-header must preserve position: sticky so Foundry's nested top offsets do not displace headers onto items"
  );
  const folderHdrRule = chatCss.match(/\.folder-header\s*\{([^}]*)\}/i)?.[1] || "";
  assert.ok(
    !/background(?:-color)?\s*:[^;]*!important/i.test(folderHdrRule),
    "Sidebar .folder-header must NOT override background-color with !important (breaks Foundry custom folder colors)"
  );
  const subdirRule = chatCss.match(/\.directory-item\.folder\s*>\s*\.subdirectory\s*\{([^}]*)\}/i)?.[1] || "";
  assert.ok(
    !/border-left(?:-color)?\s*:[^;]*!important/i.test(subdirRule),
    "Sidebar .subdirectory must NOT override border-left-color with !important (breaks Foundry custom folder colors)"
  );
  assert.ok(
    /<\/a>\s*<span class="whx-port-name"/i.test(hudTpl),
    "HUD .whx-port-name must sit outside .whx-orb-port circular mask so names are never clipped"
  );
  const shipRelCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-ship-reliquary.css"), "utf8");
  const apoSubRule = shipRelCss.match(/button\.shx-apo-stbtn\s*\{([^}]*)\}/i)?.[1] || "";
  assert.ok(
    /white-space:\s*nowrap/i.test(apoSubRule) && /height:\s*auto/i.test(apoSubRule),
    "Apothecarion sub-tab buttons must use white-space: nowrap and height: auto so long labels never wrap into borders"
  );

  // Unified World Auspex Control Panel replaces cluttered left-rail #scene-controls stack,
  // and Craft & Research is accessible directly inside Character Sheet Gear tab.
  const bootUiSrc = fs.readFileSync(path.join(ROOT_DIR, "module/boot/ui.mjs"), "utf8");
  const nlBootSrc = fs.readFileSync(path.join(ROOT_DIR, "module/nightlords/boot.mjs"), "utf8");
  for (const legacyBtn of ["wh-systems", "wh-craft", "wh-cog", "wh-relations", "wh-veil", "wh-nexus", "wh-env", "wh-battles", "wh-command"]) {
    assert.ok(!bootUiSrc.includes(`"${legacyBtn}"`), `Left-rail scene control ${legacyBtn} should be consolidated into World Auspex`);
  }
  assert.ok(!nlBootSrc.includes('"wh-night"'), "Left-rail wh-night scene control should be consolidated into World Auspex");
  for (const act of ["relations", "cog", "battles", "craft", "env", "veil", "night"]) {
    assert.ok(dockSrc.includes(`data-sd-act="${act}"`), `World Auspex popover should expose data-sd-act="${act}"`);
  }
  const gearTabTpl = fs.readFileSync(path.join(ROOT_DIR, "templates/actor/parts/tab-gear.hbs"), "utf8");
  const advMetaSrc = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/character/listeners/advance-meta.mjs"), "utf8");
  assert.ok(gearTabTpl.includes("craft-workshop-open-btn"), "Character sheet Gear tab should include Craft & Research button");
  assert.ok(advMetaSrc.includes(".craft-workshop-open-btn") && advMetaSrc.includes("openCraftWorkshop"), "Gear tab Craft button should open CraftWorkshop for actor");
});

test("Reliquary character sheet CSS, Bioscan SVG, and all 51 painted 7-theme assets exist and resolve cleanly", async () => {
  const themes = ["imperium", "night", "khorne", "nurgle", "tzeentch", "slaanesh", "undivided"];
  const kinds = ["portrait", "header", "panel", "stat", "canvas-bg"];
  const sheetAssets = [
    "assets/rogue-trader/sheet/cs-tab-idle.webp",
    "assets/rogue-trader/sheet/cs-tab-active.webp",
    "assets/rogue-trader/sheet/cs-sec-bar.webp",
    "assets/rogue-trader/sheet/cs-well-slot.webp",
    "assets/rogue-trader/sheet/cs-bar-track.webp",
    "assets/rogue-trader/sheet/cs-mini-plate.webp",
    "assets/rogue-trader/sheet/cs-bonus-boss.webp",
    "assets/rogue-trader/sheet/cs-canvas-bg.webp",
    "assets/rogue-trader/sheet/cs-bioscan-frame.webp",
    "assets/rogue-trader/sheet/cs-bioscan-bg.webp",
    "assets/rogue-trader/sheet/cs-tier-1.webp",
    "assets/rogue-trader/sheet/cs-tier-2.webp",
    "assets/rogue-trader/sheet/cs-tier-3.webp",
    "assets/rogue-trader/sheet/cs-tier-trait.webp",
    "assets/rogue-trader/sheet/cs-codex-crest.webp",
    "assets/rogue-trader/sheet/cs-codex-kpi.webp",
    ...themes.flatMap(t => kinds.map(k => `assets/rogue-trader/sheet/cs-${k}-${t}.webp`))
  ];
  assert.equal(sheetAssets.length, 51);
  for (const rel of sheetAssets) {
    const abs = path.join(ROOT_DIR, rel);
    assert.ok(fs.existsSync(abs), `Missing character sheet painted asset: ${rel}`);
    assert.ok(fs.statSync(abs).size > 2000, `Empty/corrupt character sheet asset: ${rel}`);
  }

  const mainCss = fs.readFileSync(path.join(ROOT_DIR, "styles/warhammer-dbc.css"), "utf8");
  assert.ok(mainCss.includes('cog/cog-reliquary-tokens.css'), "warhammer-dbc.css must import cog-reliquary-tokens.css");
  assert.ok(mainCss.includes('cog/cog-sheet-reliquary.css'), "warhammer-dbc.css must import cog-sheet-reliquary.css");
  assert.ok(mainCss.includes('cog/cog-sheet-tabs-reliquary.css'), "warhammer-dbc.css must import cog-sheet-tabs-reliquary.css");

  const relTokensCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-reliquary-tokens.css"), "utf8");
  const relCss = relTokensCss + "\n" + fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-sheet-reliquary.css"), "utf8");
  const tabsCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-sheet-tabs-reliquary.css"), "utf8");
  assert.ok(!relCss.includes("Consolas"), "Reliquary character sheet CSS should not use Consolas");
  assert.ok(!tabsCss.includes("Consolas"), "Reliquary tabs CSS should not use Consolas");
  assert.ok(tabsCss.includes("act-dodge.webp") && tabsCss.includes("act-parry.webp"), "Combat reactions must use painted 40k icons");
  assert.ok(tabsCss.includes("--rt-chat-dial-url"), "Weapon threshold & specialty orbs must use 7-theme painted chrono dials");
  assert.ok(tabsCss.includes("--rt-chat-auspex-url"), "Vitals, ECG, shields, XP, load, and tech gauges must use 7-theme painted auspex bays");
  assert.ok(relCss.includes("repeat(10, minmax(0, 1fr))"), "Characteristics strip must keep all 10 stats on one row");
  assert.ok(relCss.includes("repeat(11, minmax(0, 1fr))"), "Characteristics strip must keep 11 stats (with PF) on one row");
  for (const token of [
    "cs-well-slot.webp",
    "cs-bar-track.webp",
    "cs-mini-plate.webp",
    "cs-bonus-boss.webp",
    "cs-canvas-bg.webp",
    "cs-bioscan-frame.webp",
    "cs-bioscan-bg.webp",
    "cs-tier-1.webp",
    "cs-tier-2.webp",
    "cs-tier-3.webp",
    "cs-tier-trait.webp",
    "cs-codex-crest.webp",
    "cs-codex-kpi.webp"
  ]) {
    assert.ok(relCss.includes(token), `Reliquary CSS must use painted asset: ${token}`);
  }
  for (const sel of [
    "html.wh-theme-night",
    "html.wh-theme-chaos",
    "html.wh-theme-chaos.wh-accent-nurgle",
    "html.wh-theme-chaos.wh-accent-tzeentch",
    "html.wh-theme-chaos.wh-accent-slaanesh",
    "html.wh-theme-chaos.wh-accent-undivided"
  ]) {
    assert.ok(relCss.includes(sel), `Reliquary CSS missing theme block: ${sel}`);
  }

  // Verify Body Bioscan SVG uses painted chamber, viewport frame, mini-plates & medallions
  const { buildBioscan } = await import("../module/sheets/bioscan.mjs");
  const bio = buildBioscan({
    uid: "qa",
    implants: [{ id: "imp1", name: "Бионический глаз", category: "bionic", installed: "eye", side: "left" }],
    absorption: { head: 8, body: 9, leftArm: 7, rightArm: 7, leftLeg: 7, rightLeg: 7, toughnessBonus: 4, armorOnly: { head: 4, body: 5, leftArm: 3, rightArm: 3, leftLeg: 3, rightLeg: 3 } }
  });
  assert.ok(bio.svg.includes("cs-bioscan-bg.webp"), "Bioscan SVG must embed painted gothic chamber backdrop");
  assert.ok(bio.svg.includes("cs-bioscan-frame.webp"), "Bioscan SVG must embed painted viewing viewport frame");
  assert.ok(bio.svg.includes("cs-codex-kpi.webp"), "Bioscan SVG hit-location console must use painted KPI plates");
  assert.ok(bio.svg.includes("scan-human-bare.webp"), "Bioscan SVG must embed 3D X-Ray anatomical hologram");
  assert.ok(bio.svg.includes("clipPath"), "Bioscan SVG chamber and sweep must be strictly clipped inside glass");
  assert.ok(bio.svg.includes("cs-bonus-boss.webp"), "Bioscan SVG implant markers must use painted circular medallions");

  // Verify every file url("...") referenced in both reliquary sheet CSS files resolves on disk
  const urlRe = /url\(["']([^"')]+)["']\)/g;
  let m;
  let checkedUrls = 0;
  for (const [fname, cssText] of [["cog-sheet-reliquary.css", relCss], ["cog-sheet-tabs-reliquary.css", tabsCss]]) {
    urlRe.lastIndex = 0;
    while ((m = urlRe.exec(cssText)) !== null) {
      if (m[1].startsWith("data:")) continue;
      const resolved = path.resolve(path.join(ROOT_DIR, "styles/cog"), m[1]);
      assert.ok(fs.existsSync(resolved), `Broken asset URL in ${fname}: ${m[1]}`);
      checkedUrls++;
    }
  }
  assert.ok(checkedUrls >= 60, `Expected >= 60 verified asset URLs across sheet reliquary CSS, found ${checkedUrls}`);
});

test("Sidebar Rail keeps Journals visible, hides 6 extra tabs for players and lets GM/allowed users toggle visibility", () => {
  assert.deepEqual([...HIDDEN_SIDEBAR_TABS], ["scenes", "items", "tables", "cards", "macros", "playlists"]);
  assert.deepEqual([...PLAYER_CORE_TABS], ["chat", "combat", "actors", "journal", "compendium", "settings"]);

  const chatCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-chat-vox.css"), "utf8");
  assert.ok(!chatCss.includes('[data-tab="journal"]'), "Compact sidebar CSS must keep journal tab visible");

  const pDef = computeSidebarVisibility({ compactMode: true, showAllTabs: false, isGM: false, allowPlayerToggle: false });
  assert.equal(pDef.hideExtra, true);
  assert.equal(pDef.canToggle, false);
  assert.equal(pDef.hiddenTabs.length, 6);

  const pLocked = computeSidebarVisibility({ compactMode: true, showAllTabs: true, isGM: false, allowPlayerToggle: false });
  assert.equal(pLocked.hideExtra, true);
  assert.equal(pLocked.canToggle, false);

  const pAllowed = computeSidebarVisibility({ compactMode: true, showAllTabs: true, isGM: false, allowPlayerToggle: true });
  assert.equal(pAllowed.hideExtra, false);
  assert.equal(pAllowed.canToggle, true);
  assert.equal(pAllowed.expanded, true);

  const gmCol = computeSidebarVisibility({ compactMode: true, showAllTabs: false, isGM: true, allowPlayerToggle: false });
  assert.equal(gmCol.hideExtra, true);
  assert.equal(gmCol.canToggle, true);

  const gmExp = computeSidebarVisibility({ compactMode: true, showAllTabs: true, isGM: true, allowPlayerToggle: false });
  assert.equal(gmExp.hideExtra, false);
  assert.equal(gmExp.expanded, true);
  assert.equal(gmExp.hiddenTabs.length, 0);

  const allOff = computeSidebarVisibility({ compactMode: false, showAllTabs: false, isGM: false, allowPlayerToggle: false });
  assert.equal(allOff.hideExtra, false);
  assert.equal(allOff.canToggle, false);
});

test("Scene Nexus painted CSS is imported, uses zero dashed/Consolas styles, and resolves all asset URLs", () => {
  const mainCss = fs.readFileSync(path.join(ROOT_DIR, "styles/warhammer-dbc.css"), "utf8");
  assert.ok(mainCss.includes('cog/cog-scene-nexus.css'), "warhammer-dbc.css must import cog-scene-nexus.css");

  const nxCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-scene-nexus.css"), "utf8");
  assert.ok(!nxCss.includes("Consolas"), "Scene Nexus CSS should not use Consolas");
  assert.ok(!/border[^;]*dashed/i.test(nxCss), "Scene Nexus CSS should not use dashed HTML borders");
  for (const token of [
    "cs-canvas-bg.webp",
    "rt-chat-auspex-well.webp",
    "rt-chat-well.webp",
    "rt-chat-btn.webp",
    "rt-rail-btn.webp",
    "rt-rail-btn-active.webp",
    "rt-chat-panel.webp",
    "--rt-sigil-url"
  ]) {
    assert.ok(nxCss.includes(token), `Scene Nexus CSS must reference painted asset/token: ${token}`);
  }

  const urlRe = /url\(["']([^"')]+)["']\)/g;
  let m;
  let checkedUrls = 0;
  while ((m = urlRe.exec(nxCss)) !== null) {
    if (m[1].startsWith("data:")) continue;
    const resolved = path.resolve(path.join(ROOT_DIR, "styles/cog"), m[1]);
    assert.ok(fs.existsSync(resolved), `Broken asset URL in cog-scene-nexus.css: ${m[1]}`);
    checkedUrls++;
  }
  assert.ok(checkedUrls >= 6, `Expected >= 6 verified asset URLs in cog-scene-nexus.css, found ${checkedUrls}`);
});

test("Voidship Bridge HUD v4 has all 7 faction chassis, resolves ship icons, preserves vehicle HUD and all CSS asset URLs", () => {
  // 1) Ship weapon icon resolver (L1)
  assert.ok(resolveShipWeaponIcon({ name: "Макробатарея Марс", img: "icons/svg/item-bag.svg", system: { weapon: { wType: "macrobattery" } } }).endsWith("/ship/ship-macrobattery.webp"));
  assert.ok(resolveShipWeaponIcon({ name: "Лэнс Солнцебог", img: "", system: { weapon: { wType: "lance" } } }).endsWith("/ship/ship-lance.webp"));
  assert.ok(resolveShipWeaponIcon({ name: "Нова-пушка", img: "", system: { weapon: { wType: "nova" } } }).endsWith("/ship/ship-nova.webp"));
  assert.ok(resolveShipWeaponIcon({ name: "Торпеды", img: "", system: { weapon: { wType: "torpedo" } } }).endsWith("/ship/ship-torpedo.webp"));
  assert.ok(resolveShipWeaponIcon("bay").endsWith("/ship/ship-hangar.webp"));
  assert.equal(
    resolveShipWeaponIcon({ name: "Реликтовый лэнс", img: "worlds/w1/custom-lance.webp", system: { weapon: { wType: "lance" } } }),
    "worlds/w1/custom-lance.webp"
  );

  // 2) All 7 bespoke wide-wing painted Voidship Bridge Chassis exist on disk
  const chassisFiles = [
    "assets/rogue-trader/ui/rt-ship-chassis.webp",
    "assets/rogue-trader/ui/rt-ship-chassis-night.webp",
    "assets/rogue-trader/ui/rt-ship-chassis-khorne.webp",
    "assets/rogue-trader/ui/rt-ship-chassis-nurgle.webp",
    "assets/rogue-trader/ui/rt-ship-chassis-tzeentch.webp",
    "assets/rogue-trader/ui/rt-ship-chassis-slaanesh.webp",
    "assets/rogue-trader/ui/rt-ship-chassis-undivided.webp"
  ];
  for (const rel of chassisFiles) {
    const abs = path.join(ROOT_DIR, rel);
    assert.ok(fs.existsSync(abs), `Missing Voidship HUD painted chassis: ${rel}`);
    assert.ok(fs.statSync(abs).size > 20000, `Voidship HUD chassis looks empty/corrupt: ${rel}`);
  }

  // 3) Theme wiring in rogue-trader.css & cog-hud.css
  const rtCss = fs.readFileSync(path.join(ROOT_DIR, "styles/themes/rogue-trader.css"), "utf8");
  for (const rel of chassisFiles) {
    assert.ok(rtCss.includes(path.basename(rel)), `rogue-trader.css missing --rt-ship-chassis-url for ${path.basename(rel)}`);
  }
  assert.ok(rtCss.includes(".whx-bar:not(.whx-char):not(.whs4)"), "rogue-trader.css must exempt .whs4 from rectangular bar chrome");

  const hudCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-hud.css"), "utf8");
  assert.ok(hudCss.includes(".whx-bar:not(.whx-char):not(.whs4)"), "cog-hud.css must exempt .whs4 from rectangular bar chrome");

  // 4) Template preserves every Voidship HUD action & omits purity seal
  const shipTpl = fs.readFileSync(path.join(ROOT_DIR, "templates/apps/ship-hud.hbs"), "utf8");
  assert.ok(shipTpl.includes("whx-bar whx-ship whs4 is-ship-chassis"), "ship-hud.hbs must mount .whs4 chassis layout");
  assert.ok(!shipTpl.includes("rt-purity-seal"), "ship-hud.hbs must not include a purity seal");
  for (const hook of [
    "data-ship-open", "data-ship-hi", "data-ship-shields", "data-fire-id",
    "data-arc-hl", "data-arc-row", "data-ship-act", "data-drawer",
    "data-drawer-close", "data-toggle-hotbar", "data-node-toggle", "data-supplies"
  ]) {
    assert.ok(shipTpl.includes(hook), `ship-hud.hbs missing required handler attribute: ${hook}`);
  }

  // 5) cog-ship-hud.css covers all 7 themes + modes, preserves .whx-veh, has zero Consolas/invalid color-mix, and valid URLs
  const shipCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-ship-hud.css"), "utf8");
  assert.ok(!shipCss.includes("Consolas"), "cog-ship-hud.css must not use Consolas");
  assert.ok(!/color-mix\([^)]*1[1-9]\d%/.test(shipCss), "cog-ship-hud.css must not use invalid >100% percentages in color-mix()");
  assert.ok(shipCss.includes(".whx-veh .whs-id") && shipCss.includes(".whx-veh .whs-gun"), "cog-ship-hud.css must preserve .whx-veh rules");
  for (const sel of [
    "html.wh-theme-night .whx-bar.whx-ship.whs4",
    "html.wh-theme-chaos .whx-bar.whx-ship.whs4",
    "html.wh-theme-chaos.wh-accent-nurgle .whx-bar.whx-ship.whs4",
    "html.wh-theme-chaos.wh-accent-tzeentch .whx-bar.whx-ship.whs4",
    "html.wh-theme-chaos.wh-accent-slaanesh .whx-bar.whx-ship.whs4",
    "html.wh-theme-chaos.wh-accent-undivided .whx-bar.whx-ship.whs4",
    "html.wh-theme-imperium.wh-mode-amber .whx-bar.whx-ship.whs4",
    "html.wh-theme-imperium.wh-mode-contrast .whx-bar.whx-ship.whs4"
  ]) {
    assert.ok(shipCss.includes(sel), `cog-ship-hud.css missing theme/mode block: ${sel}`);
  }

  const urlRe = /url\(["']([^"')]+)["']\)/g;
  let m;
  let checkedUrls = 0;
  while ((m = urlRe.exec(shipCss)) !== null) {
    if (m[1].startsWith("data:")) continue;
    const resolved = path.resolve(path.join(ROOT_DIR, "styles/cog"), m[1]);
    assert.ok(fs.existsSync(resolved), `Broken asset URL in cog-ship-hud.css: ${m[1]}`);
    checkedUrls++;
  }
  assert.ok(checkedUrls >= 5, `Expected >= 5 verified asset URLs in cog-ship-hud.css, found ${checkedUrls}`);
});

test("Rogue Trader painted dialog CSS & roll/buff UX controls are wired cleanly with valid asset URLs", () => {
  const mainCss = fs.readFileSync(path.join(ROOT_DIR, "styles/warhammer-dbc.css"), "utf8");
  assert.ok(mainCss.includes("cog/cog-dialogs-rt.css"), "warhammer-dbc.css must import cog-dialogs-rt.css");

  const dlgCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-dialogs-rt.css"), "utf8");
  assert.ok(!dlgCss.includes("Consolas"), "Painted dialogs CSS should not use Consolas");
  assert.ok(!/border[^;]*dashed/i.test(dlgCss), "Painted dialogs CSS should not use dashed HTML borders");
  for (const token of [
    "cs-canvas-bg.webp",
    "rt-chat-panel.webp",
    "rt-chat-dial.webp",
    "rt-chat-ico-frame.webp",
    "rt-chat-auspex-well.webp",
    "rt-chat-well.webp",
    "rt-chat-btn.webp",
    "rt-rail-btn.webp",
    "--rt-sigil-url",
    "repeat(14, minmax(0, 1fr))",
    ".wt-mod-box"
  ]) {
    assert.ok(dlgCss.includes(token), `cog-dialogs-rt.css must include painted asset/layout rule: ${token}`);
  }

  const urlRe = /url\(["']([^"')]+)["']\)/g;
  let m;
  let checkedUrls = 0;
  while ((m = urlRe.exec(dlgCss)) !== null) {
    if (m[1].startsWith("data:")) continue;
    const resolved = path.resolve(path.join(ROOT_DIR, "styles/cog"), m[1]);
    assert.ok(fs.existsSync(resolved), `Broken asset URL in cog-dialogs-rt.css: ${m[1]}`);
    checkedUrls++;
  }
  assert.ok(checkedUrls >= 8, `Expected >= 8 verified asset URLs in cog-dialogs-rt.css, found ${checkedUrls}`);

  const rollsSrc = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/character/rolls.mjs"), "utf8");
  assert.ok(rollsSrc.includes('data-nudge="-10"') && rollsSrc.includes('data-nudge="10"'), "Skill roll dialog should expose ±10/±5 quick modifier steppers");
  assert.ok(rollsSrc.includes("resolveChatIcon"), "Skill roll dialog should render painted 40k action icon");

  const atkViewSrc = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/character/attack-dialog-view.mjs"), "utf8");
  assert.ok(atkViewSrc.includes("resolveHudWeaponIcon(item)"), "Attack dialog should replace stock green weapon SVG via resolveHudWeaponIcon");

  const buffsSrc = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/character/listeners/active-buffs.mjs"), "utf8");
  assert.ok(buffsSrc.includes("wh-ae-dialog"), "Create buff dialog should attach wh-ae-dialog class");
  assert.ok(!buffsSrc.includes('style="display:grid;grid-template-columns:1fr 100px 100px'), "Create buff dialog should not use rigid inline grid styles");
});

test("Group Skill Catalog covers DoomBC Core & expansion books without duplicates and supports dropdown model", () => {
  for (const gk of Object.keys(GROUP_SKILLS_DEF)) {
    const secs = GROUP_SKILL_CATALOG[gk];
    assert.ok(Array.isArray(secs) && secs.length > 0, `Missing catalog sections for group ${gk}`);
    const seen = new Set();
    for (const sec of secs) {
      assert.ok(sec.section && sec.items.length > 0, `Empty section in ${gk}`);
      for (const it of sec.items) {
        const key = it.name.toLowerCase();
        assert.ok(!seen.has(key), `Duplicate specialty '${it.name}' in group ${gk}`);
        seen.add(key);
        assert.ok(it.hint && it.hint.length > 8, `Missing rulebook hint for ${gk}:${it.name}`);
      }
    }
    assert.equal(GROUP_SKILL_SPECIALTIES[gk].length, seen.size);
  }

  // Spot-check previously missing book specializations across Core, Throne, Noctis, Aeldari, Legions
  assert.ok(getGroupSkillSpecMeta("commonLore", "Милитарум Темпестус"));
  assert.ok(getGroupSkillSpecMeta("commonLore", "Знать"));
  assert.ok(getGroupSkillSpecMeta("commonLore", "Преступный мир"));
  assert.ok(getGroupSkillSpecMeta("forbiddenLore", "Ересь Хоруса и Долгая Война"));
  assert.ok(getGroupSkillSpecMeta("forbiddenLore", "Последователи Хаоса"));
  assert.ok(getGroupSkillSpecMeta("forbiddenLore", "Ксено-Оккультизм"));
  assert.ok(getGroupSkillSpecMeta("forbiddenLore", "Xenos (Ork)"));
  assert.ok(getGroupSkillSpecMeta("forbiddenLore", "Xenos (Necron)"));
  assert.ok(getGroupSkillSpecMeta("forbiddenLore", "Жалящие Скорпионы"));
  assert.ok(getGroupSkillSpecMeta("linguistics", "Thoughtmark"));
  assert.ok(getGroupSkillSpecMeta("linguistics", "Нострамский"));
  assert.ok(getGroupSkillSpecMeta("linguistics", "Фенрисийский"));
  assert.ok(getGroupSkillSpecMeta("navigation", "Паутина"));
  assert.equal(getGroupSkillSpecMeta("operate", "Космос")?.char, "int");
  assert.equal(getGroupSkillSpecMeta("operate", "Voidship")?.char, "int");
  assert.equal(getGroupSkillSpecMeta("trade", "Каллиграф")?.char, "ag");
  assert.equal(getGroupSkillSpecMeta("trade", "Повар")?.char, "per");
  assert.ok(getGroupSkillSpecMeta("trade", "Земляные работы"));
  assert.ok(getGroupSkillSpecMeta("trade", "Фермер"));
  assert.equal(ruSpecialty("Thoughtmark"), "Мыслезнак");
  assert.equal(specialtyMatches("Мыслезнак", "Thoughtmark"), true);

  // Dropdown model marks owned entries (including EN↔RU matches) and selects first available
  const model = buildGroupSkillSelectModel("operate", [{ specialty: "Surface" }]);
  const flat = model.sections.flatMap(s => s.items);
  assert.equal(flat.find(x => x.name === "Поверхность")?.owned, true);
  assert.equal(flat.find(x => x.name === "Авиа")?.owned, false);
  assert.equal(model.firstAvailable, "Авиа");

  // Dialog & template wiring
  const dlgSrc = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/character/dialogs.mjs"), "utf8");
  assert.ok(dlgSrc.includes("wh-spec-select") && dlgSrc.includes("wh-spec-filter"), "Add-group-skill dialog should render categorized dropdown + search filter");
  assert.ok(!dlgSrc.includes("#0c2418"), "dialogs.mjs should not contain hardcoded inline green background styles");

  const advTpl = fs.readFileSync(path.join(ROOT_DIR, "templates/actor/parts/tab-advance.hbs"), "utf8");
  assert.ok(advTpl.includes("{{entry.charAbbr}}"), "tab-advance.hbs should render per-entry charAbbr (e.g. Int for Operate: Voidship)");
});

test("Voidship Sheet Reliquary CSS covers all 8 tabs, 7 themes, zero Consolas, valid URLs, and ship portrait fallback", () => {
  const entryCss = fs.readFileSync(path.join(ROOT_DIR, "styles/warhammer-dbc.css"), "utf8");
  assert.ok(entryCss.includes('@import url("cog/cog-ship-reliquary.css")'), "warhammer-dbc.css must import cog-ship-reliquary.css");

  const relCss  = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-ship-reliquary.css"), "utf8");
  const baseCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-ship.css"), "utf8");

  assert.ok(!/Consolas/i.test(relCss), "cog-ship-reliquary.css must not use Consolas");
  assert.ok(!/Consolas/i.test(baseCss), "cog-ship.css must not use Consolas");

  // Guard against CSS Color 5 invalid color-mix percentages (>100%)
  const mixRe = /color-mix\([^)]*\b(\d+(?:\.\d+)?)%/g;
  let mm;
  while ((mm = mixRe.exec(relCss)) !== null) {
    assert.ok(Number(mm[1]) <= 100, `Invalid >100% color-mix value in cog-ship-reliquary.css: ${mm[0]}`);
  }

  for (const sel of [
    "html .application.wh-cog.wh-holo.ship .shx",
    "html.wh-theme-night .application.wh-cog.wh-holo.ship .shx",
    "html.wh-theme-chaos .application.wh-cog.wh-holo.ship .shx",
    "html.wh-theme-chaos.wh-accent-nurgle .application.wh-cog.wh-holo.ship .shx",
    "html.wh-theme-chaos.wh-accent-tzeentch .application.wh-cog.wh-holo.ship .shx",
    "html.wh-theme-chaos.wh-accent-slaanesh .application.wh-cog.wh-holo.ship .shx",
    "html.wh-theme-chaos.wh-accent-undivided .application.wh-cog.wh-holo.ship .shx",
    "html.wh-theme-imperium.wh-mode-amber .application.wh-cog.wh-holo.ship .shx",
    "html.wh-theme-imperium.wh-mode-contrast .application.wh-cog.wh-holo.ship .shx",
    "--cs-panel-url",
    "--cs-header-url",
    "--cs-portrait-url",
    "--cs-stat-url",
    "--cs-canvas-url",
    "--rt-chat-btn-url",
    "--rt-chat-well-url",
    "--rt-chat-ico-url",
    ".shx-bridge",
    ".brx-char",
    ".shx-deck",
    ".nlv-terror",
    ".yd-ship-wrap",
    ".shx-craft",
    "button.shx-apo-stbtn.active",
    "input.ship-officer-title",
    ".shx-cargo",
    ".shx-distort",
    ".sfd-total"
  ]) {
    assert.ok(relCss.includes(sel), `cog-ship-reliquary.css must include rule/token: ${sel}`);
  }

  const urlRe = /url\(["']([^"')]+)["']\)/g;
  let u;
  let checkedUrls = 0;
  while ((u = urlRe.exec(relCss)) !== null) {
    if (u[1].startsWith("data:")) continue;
    const resolved = path.resolve(path.join(ROOT_DIR, "styles/cog"), u[1]);
    assert.ok(fs.existsSync(resolved), `Broken asset URL in cog-ship-reliquary.css: ${u[1]}`);
    checkedUrls++;
  }
  assert.ok(checkedUrls >= 15, `Expected >= 15 verified asset URLs in cog-ship-reliquary.css, found ${checkedUrls}`);

  // Ship portrait fallback when actor.img is default mystery-man.svg
  const ctxSrc = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/ship/context.mjs"), "utf8");
  const hdrTpl = fs.readFileSync(path.join(ROOT_DIR, "templates/actor/ship/header.hbs"), "utf8");
  assert.ok(ctxSrc.includes("context.shipImg") && ctxSrc.includes("rt-ship-imperial.webp"), "ship context.mjs should provide painted rt-ship-imperial.webp fallback");
  assert.ok(hdrTpl.includes('src="{{shipImg}}"'), "ship header.hbs should render {{shipImg}}");
  assert.ok(fs.existsSync(path.join(ROOT_DIR, "assets/rogue-trader/icons/rt-ship-imperial.webp")), "rt-ship-imperial.webp fallback asset must exist");
});

test("System-wide Reliquary overhaul modules (Item, Actors+VehHUD, Combat+Wheel, Apps) resolve all assets, themes and portrait fallbacks", () => {
  const entryCss = fs.readFileSync(path.join(ROOT_DIR, "styles/warhammer-dbc.css"), "utf8");
  const modules = [
    "styles/cog/cog-item-reliquary.css",
    "styles/cog/cog-actors-reliquary.css",
    "styles/cog/cog-combat-wheel-reliquary.css",
    "styles/cog/cog-apps-reliquary.css"
  ];
  const urlRe = /url\(["']([^"')]+)["']\)/g;
  const mixRe = /color-mix\([^)]*\b(\d+(?:\.\d+)?)%/g;
  let totalUrls = 0;

  for (const rel of modules) {
    assert.ok(entryCss.includes(rel.replace(/^styles\//, "")), `warhammer-dbc.css must import ${rel}`);
    const css = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
    assert.ok(!/Consolas/i.test(css), `${rel} must not use Consolas`);
    let m;
    while ((m = mixRe.exec(css)) !== null) {
      assert.ok(Number(m[1]) <= 100, `Invalid >100% color-mix in ${rel}: ${m[0]}`);
    }
    let u;
    while ((u = urlRe.exec(css)) !== null) {
      if (u[1].startsWith("data:")) continue;
      const resolved = path.resolve(path.join(ROOT_DIR, path.dirname(rel)), u[1]);
      assert.ok(fs.existsSync(resolved), `Broken asset URL in ${rel}: ${u[1]}`);
      totalUrls++;
    }
  }
  assert.ok(totalUrls >= 40, `Expected >= 40 verified painted asset URLs across Reliquary overhaul CSS, found ${totalUrls}`);

  // Vehicle HUD 4th drawer (vrules) bugfix + painted portraits
  const vehHudCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-vehicle-hud.css"), "utf8");
  assert.ok(vehHudCss.includes('data-open="vrules"') && vehHudCss.includes('data-panel="vrules"'), "cog-vehicle-hud.css must open vrules drawer");

  const vehCtx = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/vehicle/context.mjs"), "utf8");
  const vehHud = fs.readFileSync(path.join(ROOT_DIR, "module/apps/vehicle-hud.mjs"), "utf8");
  const hordeJs = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/horde-sheet.mjs"), "utf8");
  assert.ok(vehCtx.includes("rt-vehicle-tank.webp"), "vehicle context.mjs should fallback to rt-vehicle-tank.webp");
  assert.ok(vehHud.includes("rt-vehicle-tank.webp"), "vehicle-hud.mjs should fallback to rt-vehicle-tank.webp");
  assert.ok(hordeJs.includes("rt-horde-swarm.webp"), "horde-sheet.mjs should fallback to rt-horde-swarm.webp");

  // Cleaned Consolas leaks in combat tracker, action wheel and horde sheet
  for (const rel of ["styles/ui/combat-tracker.css", "styles/ui/action-wheel.css", "styles/sheets/horde-sheet.css"]) {
    const css = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
    assert.ok(!/Consolas/i.test(css), `${rel} should have Consolas replaced with WH Tektur`);
  }
});

test("Async getData regression guard: lazy tab hydration and daemon/demon-prince sheets await getData", () => {
  const actorSheet = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/actor-sheet.mjs"), "utf8");
  assert.match(
    actorSheet,
    /const\s+ctx\s*=\s*await\s+this\.getData\(\{\s*onlyTab:\s*tab\s*\}\)/,
    "_hydrateLazyTab must await async this.getData({ onlyTab: tab }) so lazy tabs never render with a Promise"
  );
  for (const rel of ["module/sheets/daemon-sheet.mjs", "module/sheets/demon-prince-sheet.mjs"]) {
    const src = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
    assert.match(src, /async\s+getData\s*\(/, `${rel} must declare async getData() when extending WarhammerCharacterSheet`);
    assert.match(src, /await\s+super\.getData\s*\(/, `${rel} must await super.getData()`);
  }
});

test("Melee weapon grip resolution, HUD hover grip selector, and compact multi-hit chat parsing", async () => {
  const { resolveWeaponGrips, gripShortEffect } = await import("../module/constants/combat.mjs");
  const { hudData } = await import("../module/apps/hud/view-data.mjs");

  // Unmigrated knife (blank system.grips) still resolves canonical 1р / Об grips
  const knifeGrips = resolveWeaponGrips({ name: "Боевой нож / Combat Knife", system: { weaponClass: "melee", grips: "", special: "" } });
  assert.deepEqual(knifeGrips, ["1р", "Об"]);
  assert.equal(gripShortEffect("1р", false), "осн.");
  assert.equal(gripShortEffect("Об", true), "−10 WS, ½S.b");
  assert.equal(gripShortEffect("2р", true), "+3 ур.");

  // Bastard / long sword resolves 1р / 2р / Об even if grips field is empty
  const swordGrips = resolveWeaponGrips({ name: "Силовой полуторный меч", system: { weaponClass: "melee", grips: "", special: "" } });
  assert.ok(swordGrips.includes("1р") && swordGrips.includes("2р") && swordGrips.includes("Об"));

  // Explicit system.grips takes precedence
  const customGrips = resolveWeaponGrips({ name: "Копьё", system: { weaponClass: "melee", grips: "2р, Мх", special: "" } });
  assert.deepEqual(customGrips, ["2р", "Мх"]);

  // HUD view-data exposes rich gripOpts & updates live WS threshold when hudGrip changes
  const makeActor = (gripFlag = "") => {
    const weapon = {
      id: "w1",
      name: "Боевой нож",
      type: "weapon",
      img: "systems/warhammer-dbc/assets/rogue-trader/icons/wpn-knife.webp",
      system: { equipped: true, weaponClass: "melee", damage: "1d5+2", penetration: 0, grips: "", special: "", attackBonus: 0, magazineMax: 0 },
      getFlag: (_ns, k) => (k === "hudGrip" ? gripFlag : undefined)
    };
    return {
      id: "a1",
      name: "Доктор Сильван",
      type: "character",
      isOwner: true,
      img: "",
      items: Object.assign([weapon], { get: (id) => (id === "w1" ? weapon : null) }),
      getFlag: (_ns, k) => (k === "hudMainHand" ? "w1" : ""),
      system: {
        characteristics: { ws: { total: 41 }, bs: { total: 35 }, ag: { total: 40 }, s: { total: 35, bonus: 3 }, t: { total: 35, bonus: 3 }, wp: { total: 40, bonus: 4 } },
        skills: { dodge: { total: 40 }, parry: { total: 36 } },
        wounds: { value: 14, max: 14, critical: 0 },
        fatigue: { value: 0, max: 7 },
        fate: { value: 2, max: 3 },
        meleeStance: "standard",
        conditions: {},
        absorption: { head: 3, body: 3, leftArm: 3, rightArm: 3, leftLeg: 3, rightLeg: 3, armorOnly: {} }
      }
    };
  };
  const prevGame = globalThis.game;
  globalThis.game = { user: { isGM: false }, settings: { get: () => false } };
  let vStd, vRev;
  try {
    vStd = hudData(makeActor(""));
    vRev = hudData(makeActor("Об"));
  } finally {
    if (prevGame === undefined) delete globalThis.game;
    else globalThis.game = prevGame;
  }
  assert.equal(vStd.mainHand.threshold, 41);
  assert.equal(vStd.mainHand.activeGripShort, "1р");
  assert.equal(vStd.mainHand.hasMultiGrips, true);
  assert.equal(vStd.mainHand.gripOpts.length, 2);
  assert.equal(vRev.mainHand.threshold, 31, "Reverse grip (-10 WS) must update HUD WS threshold live");
  assert.equal(vRev.mainHand.activeGripShort, "Об");

  // Multi-hit chat verdict parsing must NOT clip 'степеней' into stray 'й (10 попаданий)'
  const burst = parseRollVerdict({
    outcomeText: "Попадание — 12 степеней (10 попаданий)",
    rollVal: "31",
    targetVal: "143",
    classes: "is-ok"
  });
  assert.equal(burst.degrees, 12);
  assert.equal(burst.extraNote, "10 попаданий");

  const hudTpl = fs.readFileSync(path.join(ROOT_DIR, "templates/apps/hud.hbs"), "utf8");
  assert.ok(hudTpl.includes("whx-grip-list") && hudTpl.includes("data-grip-set"), "hud.hbs must render hover grip selector list");

  const hudWire = fs.readFileSync(path.join(ROOT_DIR, "module/apps/hud/wire.mjs"), "utf8");
  const hudLife = fs.readFileSync(path.join(ROOT_DIR, "module/apps/hud/lifecycle.mjs"), "utf8");
  const hudCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-hud.css"), "utf8");
  assert.ok(hudWire.includes("pinSocketPopup") && hudWire.includes("clearPinnedSocketPopup"), "wire.mjs must pin weapon popup across grip/profile selection");
  assert.ok(hudLife.includes("keepPopSlot") && hudLife.includes("pinSocketPopup(el, keepSlot)"), "lifecycle.mjs must restore open weapon popup after same-actor HUD re-render");
  assert.ok(hudCss.includes(".whx-socket.is-pop-open .whx-sock-pop"), "cog-hud.css must keep .whx-sock-pop visible while .is-pop-open is active");

  const compactSrc = fs.readFileSync(path.join(ROOT_DIR, "module/helpers/chat-compact.mjs"), "utf8");
  assert.ok(compactSrc.includes("cc-burst-sum") && compactSrc.includes("cc-hits-fold") && compactSrc.includes("cc-hit-defl"),
    "chat-compact.mjs must compact multi-hit bursts with zone summary, foldable hit list, and inline deflagrate buttons");
});

test("Total audit regression guard: Parry/Dodge verdict, Cyrillic regexes, Psy/Tech extreme-level, Daemon preload", async () => {
  // 1. Successful Parry/Dodge ('Атака промахивается.') must NEVER be misclassified as fail!
  const parryOkWithCls = parseRollVerdict({
    outcomeText: "Парирование успешно — 1 степень! Атака промахивается.",
    rollVal: "25",
    targetVal: "34",
    classes: "wh-roll-result cc is-ok <span class=\"roll-success\">Парирование успешно — 1 степень! Атака промахивается.</span>"
  });
  assert.equal(parryOkWithCls.kind, "ok");
  assert.equal(parryOkWithCls.stamp, "УСПЕХ");
  assert.equal(parryOkWithCls.degrees, 1);
  assert.equal(parryOkWithCls.degLabel, "+1 СУ");

  const dodgeOkNoCls = parseRollVerdict({
    outcomeText: "Уклонение успешно — 2 степени! Атака промахивается.",
    rollVal: "18",
    targetVal: "35",
    classes: ""
  });
  assert.equal(dodgeOkNoCls.kind, "ok");
  assert.equal(dodgeOkNoCls.degLabel, "+2 СУ");

  const dodgeNotEnough = parseRollVerdict({
    outcomeText: "Уклонение удалось (1 степень), но Успехов не хватает ни на одно попадание.",
    rollVal: "32",
    targetVal: "35",
    classes: "roll-failure"
  });
  assert.equal(dodgeNotEnough.kind, "fail");

  // 2. Russian parametric traits, gear quality, and Chief Apothecary regexes work on Cyrillic strings
  const { PARAMETRIC_TRAIT_RE } = await import("../module/seed/world-sync/config.mjs");
  for (const t of ["Страх (3)", "Размер (5)", "Полёт (8)", "Полет (6)", "Парение (4)", "Машина (4)", "Псайкер (3)"]) {
    assert.ok(PARAMETRIC_TRAIT_RE.test(t), `PARAMETRIC_TRAIT_RE must match Russian trait '${t}'`);
  }

  const { extractGearQuality } = await import("../module/automation/rules/elite/gear-parser.mjs");
  assert.equal(extractGearQuality("Силовой меч (Хорошее качество)"), "good");
  assert.equal(extractGearQuality("Болтер (Лучшее качество)"), "best");
  assert.equal(extractGearQuality("Лазган (Плохое качество)"), "poor");

  const { RE_SENIOR_APOTHECARY_POST } = await import("../module/helpers/ship-apothecarion.mjs");
  assert.ok(RE_SENIOR_APOTHECARY_POST.test("Старший Апотекарий"));
  assert.ok(RE_SENIOR_APOTHECARY_POST.test("Главный Апотекарий"));

  // 3. Damage dataset parity (damageSubtype fallback + card-parser fields + Psy/Tech extremeLevel)
  const { dmgFromDataset } = await import("../module/hooks/dataset.mjs");
  const { parseDamageButtonDataset } = await import("../module/automation/combat/chat-actions/card-parser.mjs");
  assert.equal(dmgFromDataset({ damageSubtype: "El" }).subtype, "El");
  const parsed = parseDamageButtonDataset({ damage: "15", damageSubtype: "Fl", ignoreArmor: "1", meltaDoubled: "1", shieldRatingPenalty: "-10", basePenetration: "4" });
  assert.equal(parsed.subtype, "Fl");
  assert.equal(parsed.ignoreArmor, true);
  assert.equal(parsed.meltaDoubled, true);
  assert.equal(parsed.shieldRatingPenalty, -10);
  assert.equal(parsed.basePenetration, 4);

  for (const rel of ["module/sheets/character/psy-execute-card.mjs", "module/sheets/character/tech-execute.mjs"]) {
    const src = fs.readFileSync(path.join(ROOT_DIR, rel), "utf8");
    assert.ok(src.includes("data-extreme-level=") && src.includes("data-ignore-deflector="), `${rel} must emit data-extreme-level and data-ignore-deflector`);
  }

  // 4. Daemon & Demon Prince sheets preload both gear and combat subtemplates
  const legSheet = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/v2/legacy-sheet.mjs"), "utf8");
  assert.ok(legSheet.includes('ensureActorTabTemplate("combat")'), "legacy-sheet.mjs must preload combat subtemplates (combat-minions.hbs) for Daemon/DemonPrince sheets");

  // 5. Zero Cyrillic \b or \w regex traps across module/
  const walk = (d, out = []) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (e.name.endsWith(".mjs")) out.push(p);
    }
    return out;
  };
  const cyrTraps = [];
  for (const fp of walk(path.join(ROOT_DIR, "module"))) {
    const lines = fs.readFileSync(fp, "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i].trim();
      if (s.startsWith("//") || s.startsWith("*")) continue;
      for (const m of lines[i].matchAll(/(?<!:)\/(?![/*])((?:\\.|[^/\\\n])+)\/([gimsuy]*)/g)) {
        const pat = m[1];
        if (/[А-Яа-яЁё]/.test(pat) && /(?:[А-Яа-яЁё]\??\]?\??\\b|\\b\[?[А-Яа-яЁё]|[А-Яа-яЁё]\]?\\w)/.test(pat)) {
          cyrTraps.push(`${path.relative(ROOT_DIR, fp)}:${i + 1}`);
        }
      }
    }
  }
  assert.deepEqual(cyrTraps, [], `Found broken Cyrillic regexes using \\b or \\w: ${cyrTraps.join(", ")}`);
});

test("7-theme Rogue Trader sector map reliquary & Silence Reach preset assets and CSS invariants", () => {
  const entryCss = fs.readFileSync(path.join(ROOT_DIR, "styles/warhammer-dbc.css"), "utf8");
  const polishIdx = entryCss.indexOf('url("sector-polish.css")');
  const relIdx = entryCss.indexOf('url("cog/cog-sector-reliquary.css")');
  assert.ok(polishIdx > 0 && relIdx > polishIdx, "cog/cog-sector-reliquary.css must be imported AFTER sector-polish.css");

  const relCssPath = path.join(ROOT_DIR, "styles/cog/cog-sector-reliquary.css");
  const relCss = fs.readFileSync(relCssPath, "utf8");
  for (const sel of [
    "#wh-sector",
    "html.wh-theme-night #wh-sector",
    "html.wh-theme-chaos #wh-sector",
    "html.wh-theme-chaos.wh-accent-nurgle #wh-sector",
    "html.wh-theme-chaos.wh-accent-tzeentch #wh-sector",
    "html.wh-theme-chaos.wh-accent-slaanesh #wh-sector",
    "html.wh-theme-chaos.wh-accent-undivided #wh-sector"
  ]) {
    assert.ok(relCss.includes(sel), `cog-sector-reliquary.css must theme ${sel}`);
  }

  for (const m of relCss.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    const raw = m[1];
    if (/^(?:data:|https?:)/i.test(raw)) continue;
    const resolved = path.resolve(path.dirname(relCssPath), raw.split("?")[0]);
    assert.ok(fs.existsSync(resolved), `Missing sector reliquary CSS asset: ${raw} -> ${resolved}`);
  }

  const baseSectorCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-sector.css"), "utf8");
  assert.ok(!/\.px-acq-banner b[^}]*Consolas/i.test(baseSectorCss), "cog-sector.css must not hardcode Consolas on .px-acq-banner b");

  for (const rel of [
    "assets/rogue-trader/ui/rt-sector-nebula.webp",
    "assets/rogue-trader/ui/rt-compass-rose.webp"
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT_DIR, rel)), `Missing sector art asset: ${rel}`);
  }

  const backdropSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/map-backdrop.mjs"), "utf8");
  assert.ok(backdropSrc.includes("rt-sector-nebula.webp"), "map-backdrop.mjs must use rt-sector-nebula.webp");

  const drawerSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector-drawer.mjs"), "utf8");
  assert.ok(drawerSrc.includes("rt-compass-rose.webp"), "sector-drawer.mjs must wire rt-compass-rose.webp");

  const srSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/preset-silence-reach.mjs"), "utf8");
  const srDataSrc = fs.readFileSync(path.join(ROOT_DIR, "data/sector/preset-silence-reach.json"), "utf8");
  const srData = JSON.parse(srDataSrc);
  const srAll = `${srSrc}\n${srDataSrc}`;
  assert.ok(srAll.includes("resolveCelestialBodyIcon") && srAll.includes("star-sun.webp") && srAll.includes("star-blackhole.webp"), "preset-silence-reach must assign painted spectral star-*.webp icons including star-blackhole.webp");
  assert.ok(!srSrc.includes("star-warp.webp"), "preset-silence-reach.mjs must NOT hardcode star-warp.webp");
  const badStarWarp = (srData.systems || []).flatMap(sys => (sys.bodies || []).filter(b => {
    const bt = b?.system?.bodyType;
    return (bt === "star" || bt === "blackHole") && String(b?.img || "").includes("star-warp.webp");
  }));
  assert.deepEqual(badStarWarp, [], "preset-silence-reach must NOT assign spiked Chaos portal star-warp.webp to stars or black holes");
  const ultimaLbl = (srData.labels || []).find(l => /Внешние Марки Ультима/.test(l?.text || ""));
  assert.ok(ultimaLbl && Number(ultimaLbl.x) >= 600, "Silence Reach top-left external label must clear the cartouche (x >= 600)");
  for (const m of srAll.matchAll(/systems\/warhammer-dbc\/(assets\/[^"'`\s]+?\.webp)/g)) {
    assert.ok(fs.existsSync(path.join(ROOT_DIR, m[1])), `Missing Silence Reach asset: ${m[1]}`);
  }

  const sysLookSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/system-look.mjs"), "utf8");
  assert.ok(sysLookSrc.includes("resolveCelestialBodyIcon") && sysLookSrc.includes("rt-sector-nebula.webp") && sysLookSrc.includes("star-blackhole.webp"), "system-look.mjs must use 3D animated RGBA WebP sprites and Rogue Trader nebula backdrop");

  const sysRenSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/system-render.mjs"), "utf8");
  assert.ok(sysRenSrc.includes("pl-art") && sysRenSrc.includes("art-sun") && sysRenSrc.includes("ix-planet-card") && sysRenSrc.includes("--ang:"), "system-render.mjs must render animated planets/suns, dossier showcase, and quadrant spread");
  assert.ok(!sysRenSrc.includes("bh-sing") && !sysRenSrc.includes('class="flare"') && !sysRenSrc.includes('class="sv-shadow"'), "system-render.mjs must not overlay bh-sing, horizontal flare stripe, or 760px diagonal shadow box");
  assert.ok(sysRenSrc.includes("sv-mv-point") && sysRenSrc.includes("mv-svg") && !sysRenSrc.includes("MANDEVILLE_ART"), "system-render.mjs must render Mandeville Point as a pure-SVG navigational coordinate waypoint");
  assert.ok(sysRenSrc.includes("sv-umbra") && sysRenSrc.includes("sv-ring-arr") && sysRenSrc.includes("sv-brk") && sysRenSrc.includes("sv-cog-top") && sysRenSrc.includes("belt-rock-"), "system-render.mjs must render Rogue Trader system auspex HUD, directional orbit arrows, umbra cones, and volumetric asteroid belts");
  for (const bfn of ["belt-rock-0.webp", "belt-rock-1.webp"]) {
    assert.ok(fs.existsSync(path.join(ROOT_DIR, "assets/sector/sprites", bfn)), `Missing volumetric belt asset: ${bfn}`);
  }
});

test("3D-axis rotating RGBA WebP celestials, classic Black Hole, clean stars, engraved borders, and centered hazard zones", async () => {
  const animDir = path.join(ROOT_DIR, "assets/sector/anim");
  const requiredWebps = [
    "star-blackhole.webp", "star-yellow.webp", "star-orange.webp", "star-red.webp",
    "star-red-giant.webp", "star-supergiant.webp", "star-blue.webp", "star-white.webp",
    "star-flare.webp", "star-pulsar.webp", "star-protostar.webp",
    "planet-terra-0.webp", "planet-ocean-0.webp", "planet-jungle-0.webp", "planet-desert-0.webp",
    "planet-ice-0.webp", "planet-lava-0.webp", "planet-hive-0.webp", "planet-forge-0.webp",
    "planet-toxic-0.webp", "planet-death-0.webp", "planet-barren-0.webp", "planet-dead-0.webp",
    "planet-gas-tan-0.webp", "planet-gas-tan-ring.webp", "planet-gas-cold-ring.webp", "planet-gas-violet-ring.webp"
  ];
  for (const fn of requiredWebps) {
    const abs = path.join(animDir, fn);
    assert.ok(fs.existsSync(abs), `Missing animated celestial WebP: ${fn}`);
    const buf = fs.readFileSync(abs).subarray(0, 64);
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `Invalid RIFF header on ${fn}`);
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP", `Invalid WEBP signature on ${fn}`);
    assert.ok(buf.includes(Buffer.from("ANIM")), `Animated WebP missing ANIM chunk: ${fn}`);
  }
  const leftoverGifs = fs.readdirSync(animDir).filter(f => f.endsWith(".gif"));
  assert.equal(leftoverGifs.length, 0, `Legacy 1-bit GIFs must not remain in assets/sector/anim: ${leftoverGifs.join(", ")}`);

  for (const fn of ["star-blackhole.webp", "star-blue.webp", "star-orange.webp", "star-protostar.webp", "star-pulsar.webp", "star-red.webp", "star-white.webp"]) {
    assert.ok(fs.existsSync(path.join(ROOT_DIR, "assets/rogue-trader/hud-icons/star", fn)), `Missing static star class icon: ${fn}`);
  }

  const { resolveCelestialBodyIcon } = await import("../module/helpers/hud-icons.mjs");
  const bhLegacy = resolveCelestialBodyIcon({
    name: "Пасть Безмолвия",
    type: "celestialBody",
    img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/star/star-warp.webp",
    system: { bodyType: "star", starClass: "blackHole" }
  });
  assert.ok(bhLegacy.endsWith("/star/star-blackhole.webp"), `Black hole must upgrade away from star-warp.webp to star-blackhole.webp, got ${bhLegacy}`);

  const { planetSprite, starAnimSprite } = await import("../module/apps/sector/system-look.mjs");
  assert.ok(starAnimSprite("blackHole").endsWith("/anim/star-blackhole.webp"));
  assert.ok(starAnimSprite("pulsar").endsWith("/anim/star-pulsar.webp"));
  assert.ok(planetSprite({ id: "bh1", name: "Пасть", system: { bodyType: "star", starClass: "blackHole" } }, true).endsWith("/anim/star-blackhole.webp"));
  assert.ok(planetSprite({ id: "hive1", name: "Рэнос Прайм", system: { bodyType: "planet", worldClass: "hive" } }, true).includes("/anim/planet-hive-"));
  assert.ok(planetSprite({ id: "gas1", name: "Борей", system: { bodyType: "gasGiant", climate: "ice", description: "ледяные кольца" } }, true).endsWith("/anim/planet-gas-cold-ring.webp"));

  const mapSvgSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/map-svg.mjs"), "utf8");
  assert.ok(!mapSvgSrc.includes("MAP_ART.keyRing") && !mapSvgSrc.includes("MAP_ART.protRing") && !mapSvgSrc.includes("MAP_ART.reticle"),
    "map-svg.mjs must not overlay heavy metallic ring/reticle images around stars");
  assert.ok(!mapSvgSrc.includes('class="spk"'), "map-svg.mjs must not draw cross spike lines on stars");
  assert.ok(mapSvgSrc.includes("sec-outline") && mapSvgSrc.includes("hazard-wash") && mapSvgSrc.includes("hazard-cordon") && mapSvgSrc.includes("void-art") && mapSvgSrc.includes("void-cordon") && !mapSvgSrc.includes("hazard-hatch"),
    "map-svg.mjs must render clean open-space sector outline, refined Imperial Interdiction hazard zones (without diagonal hatch), and organic Barnard-68 dead void zones");
});

test("resolveCelestialBodyIcon prioritizes molten lava worlds over corrosive fumes", async () => {
  const { resolveCelestialBodyIcon } = await import("../module/helpers/hud-icons.mjs");
  const renos1 = resolveCelestialBodyIcon({
    name: "Рэнос I",
    type: "celestialBody",
    system: { bodyType: "planet", climate: "burning", atmosphereType: "corrosive", worldEnv: "dead" }
  });
  assert.ok(renos1.endsWith("/star/star-death.webp"), `Expected lava world star-death.webp, got ${renos1}`);
});

test("chat footer Font Awesome icons are not overridden by label font-family", () => {
  const chatCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-chat-vox.css"), "utf8");
  const blockMatch = chatCss.match(/#chat #chat-controls select,[\s\S]*?\}/);
  assert.ok(blockMatch, "Expected #chat-controls shared styling block in cog-chat-vox.css");
  assert.ok(
    !/font-family\s*:/i.test(blockMatch[0]),
    "Shared #chat-controls/#roll-privacy button rule must NOT set font-family (breaks Font Awesome icons)"
  );
  assert.ok(
    chatCss.includes('#chat #roll-privacy button:not(.icon):not([class*="fa-"])'),
    "font-family override must exclude .icon and fa-* buttons"
  );
});

test("sector map uses 15 painted assets with zero heavy SVG filters or GPU blend/mask bottlenecks", () => {
  const paintedAssets = [
    "assets/rogue-trader/ui/rt-sector-cartouche.webp",
    "assets/rogue-trader/sector/zone-warpstorm.webp",
    "assets/rogue-trader/sector/zone-nebula.webp",
    "assets/rogue-trader/sector/zone-void.webp",
    "assets/rogue-trader/sector/zone-xenos.webp",
    "assets/rogue-trader/sector/zone-chaos.webp",
    "assets/rogue-trader/sector/zone-hazard.webp",
    "assets/rogue-trader/sector/map-key-ring.webp",
    "assets/rogue-trader/sector/map-prot-ring.webp",
    "assets/rogue-trader/sector/map-reticle.webp",
    "assets/rogue-trader/sector/map-crest-sector.webp",
    "assets/rogue-trader/sector/map-ship-imperial.webp",
    "assets/rogue-trader/sector/map-ship-raider.webp",
    "assets/rogue-trader/sector/map-blackhole.webp",
    "assets/rogue-trader/sector/map-lost-seal.webp"
  ];
  for (const rel of paintedAssets) {
    assert.ok(fs.existsSync(path.join(ROOT_DIR, rel)), `Missing painted sector asset: ${rel}`);
  }

  const backdropSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/map-backdrop.mjs"), "utf8");
  assert.ok(!/feTurbulence|feDisplacementMap|feGaussianBlur/.test(backdropSrc), "map-backdrop.mjs must not contain heavy CPU SVG filters");
  assert.ok(backdropSrc.includes("sx-void-tint") && backdropSrc.includes("ZONE_ART") && backdropSrc.includes("MAP_ART"));

  const sysRenSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/system-render.mjs"), "utf8");
  assert.ok(!/feGaussianBlur|svSoft/.test(sysRenSrc), "system-render.mjs must not contain heavy SVG Gaussian blur filters");

  const relCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-sector-reliquary.css"), "utf8");
  assert.ok(!/mix-blend-mode|mask-image|background-blend-mode|backdrop-filter/.test(relCss), "cog-sector-reliquary.css must have zero GPU-stalling blend/mask/backdrop rules");
  assert.ok(relCss.includes("rt-sector-cartouche.webp") && relCss.includes("contain: strict"));

  const baseSectorCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-sector.css"), "utf8");
  const svBefore = baseSectorCss.match(/#wh-sector \.sx-sysview::before\s*\{[^}]*\}/);
  assert.ok(svBefore && !/mix-blend-mode/.test(svBefore[0]), "cog-sector.css .sx-sysview::before must not use mix-blend-mode");

  const ptrSrc = [
    "module/apps/sector/editor-canvas-pointer.mjs",
    "module/apps/sector/editor-wire/pointer-svg-drag.mjs"
  ].map(rel => fs.readFileSync(path.join(ROOT_DIR, rel), "utf8")).join("\n");
  assert.ok(ptrSrc.includes("RT.lastRenderW") && ptrSrc.includes('D.drag.mode = "ship"') && ptrSrc.includes("drop-target"),
    "editor-canvas-pointer.mjs must skip full SVG rebuild on pure pan and support ship drag-and-drop");
});

test("moveShipFree moves ships without warp checks, rescues from inWarp, and clears plan", async () => {
  const { moveShipFree } = await import("../module/apps/sector-fleet.mjs");
  let saved = null;
  const A = {
    pos: { sysA: [100, 100], sysB: [420, 260], sysC: [700, 310] },
    ships: { ship1: { sys: "sysA", body: "body1", inWarp: true } },
    plan: { ship: "ship1", to: "sysC", legs: [{ a: "sysA", b: "sysB" }, { a: "sysB", b: "sysC" }] },
    jump: null
  };
  const nodes = {
    sysA: { id: "sysA", name: "Сумеречный Затон", pos: [100, 100] },
    sysB: { id: "sysB", name: "Порог Скорби", pos: [420, 260] },
    sysC: { id: "sysC", name: "Феррум-Ноктис", pos: [700, 310] }
  };
  const res = await moveShipFree(
    { A, nodes, ship: { id: "ship1", name: "Первый Полумрак" }, saveAtlas: async next => { saved = next; } },
    "ship1",
    "sysC",
    { path: ["sysA", "sysB", "sysC"], silent: true }
  );
  assert.ok(res && saved === A, "moveShipFree must save and return atlas");
  assert.equal(A.ships.ship1.sys, "sysC");
  assert.equal(A.ships.ship1.body, "");
  assert.equal(A.ships.ship1.inWarp, false);
  assert.equal(A.plan, null);
  assert.deepEqual(A.jump?.path, ["sysA", "sysB", "sysC"]);

  const inspSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/inspector.mjs"), "utf8");
  const wireSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/editor-panel-wire.mjs"), "utf8");
  const sockSrc = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/systems-ctx.mjs"), "utf8");
  assert.ok(inspSrc.includes('data-act="ship-exec-free"') && inspSrc.includes('data-act="ship-move-free"'));
  assert.ok(wireSrc.includes('case "ship-exec-free":') && wireSrc.includes('case "ship-move-free":'));
  assert.ok(sockSrc.includes('data.op === "freeMove"'));
});

test("character sheet fixes: buffs moved to Body tab, banner removed, talent click, sticky headers, WPN badge & gene-seed button", () => {
  const tabStats = fs.readFileSync(path.join(ROOT_DIR, "templates/actor/parts/tab-stats.hbs"), "utf8");
  const tabEffects = fs.readFileSync(path.join(ROOT_DIR, "templates/actor/parts/tab-effects.hbs"), "utf8");
  assert.ok(!tabStats.includes("stats-buffs-strip.hbs"), "stats-buffs-strip.hbs must be moved off tab-stats");
  assert.ok(tabEffects.includes("stats-buffs-strip.hbs"), "stats-buffs-strip.hbs must be mounted on Body tab (tab-effects)");

  const tabAbilities = fs.readFileSync(path.join(ROOT_DIR, "templates/actor/parts/tab-abilities.hbs"), "utf8");
  assert.ok(!tabAbilities.includes("wh-creation-reopen") && !tabAbilities.includes("Создание и Становление"),
    "Creation banner must be removed from tab-abilities");

  const tabAdvance = fs.readFileSync(path.join(ROOT_DIR, "templates/actor/parts/tab-advance.hbs"), "utf8");
  assert.ok(tabAdvance.includes('class="advtal-bought-name advtal-open-btn"') && tabAdvance.includes('data-item-id="{{p.id}}"'),
    "Advancements talents must be clickable to open item sheet");

  const actorSheet = fs.readFileSync(path.join(ROOT_DIR, "module/sheets/actor-sheet.mjs"), "utf8");
  assert.ok(actorSheet.includes('.advtal-bought[data-item-id]'), "actor-sheet.mjs must bind click handler to open talent sheet");

  const weaponCard = fs.readFileSync(path.join(ROOT_DIR, "templates/actor/parts/combat-weapon-card.hbs"), "utf8");
  assert.ok(!weaponCard.includes("≤"), "combat-weapon-card.hbs must not use broken ≤ glyph in WH Oswald");

  const relSheetCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-sheet-reliquary.css"), "utf8");
  assert.ok(relSheetCss.includes("background-color: var(--cs-bg-1, #0c1210) !important;") && relSheetCss.includes("position: sticky !important;"),
    "Reliquary table sticky headers must have an opaque background");

  const tabsRelCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-sheet-tabs-reliquary.css"), "utf8");
  assert.ok(tabsRelCss.includes(".wpx-card::before") && tabsRelCss.includes(".advance-xp:not(.cg-fold)") && tabsRelCss.includes(".cbx-mrow"),
    "cog-sheet-tabs-reliquary.css must hide WPN-0x badge, prevent XP clip, and wrap Movement row cleanly");

  const compCss = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-components.css"), "utf8");
  assert.ok(compCss.includes(".cg-fold > .panel-title :is(.gene-toggle-btn, .paths-toggle-btn)"),
    "Gene-seed implants toggle button must be hidden when gene-seed panel is collapsed");
});

test("Craft Workshop 7-theme Reliquary overhaul resolves all painted assets and enforces UI invariants", async () => {
  const entryCss = fs.readFileSync(path.join(ROOT_DIR, "styles/warhammer-dbc.css"), "utf8");
  const appsIdx = entryCss.indexOf('url("cog/cog-apps-reliquary.css")');
  const craftRelIdx = entryCss.indexOf('url("cog/cog-craft-reliquary.css")');
  assert.ok(appsIdx > 0 && craftRelIdx > appsIdx, "cog/cog-craft-reliquary.css must be imported after cog/cog-apps-reliquary.css");

  const craftRelPath = path.join(ROOT_DIR, "styles/cog/cog-craft-reliquary.css");
  const css = fs.readFileSync(craftRelPath, "utf8");
  assert.ok(!/Consolas/i.test(css), "cog-craft-reliquary.css must not use Consolas");
  assert.ok(!/backdrop-filter/i.test(css), "cog-craft-reliquary.css must not use backdrop-filter");
  assert.ok(!/border(?:-bottom|-style)?\s*:\s*[^;]*(?:dashed|dotted)/i.test(css), "cog-craft-reliquary.css must not use dashed/dotted HTML borders");

  for (const token of [
    "--rt-chat-panel-url", "--rt-chat-dial-url", "--rt-chat-auspex-url",
    "--rt-chat-btn-url", "--rt-chat-ico-url", "--rt-chat-well-url",
    "--rt-rail-btn-url", "--cs-canvas-url", "--cs-header-url"
  ]) {
    assert.ok(css.includes(token), `cog-craft-reliquary.css must use 7-theme Reliquary token ${token}`);
  }
  assert.ok(css.includes(".cwx-shift .hz") && css.includes("display: none"), "Craft CTA must hide legacy hazard stripe .hz");
  assert.ok(css.includes(".cwx-bankrow") && css.includes("flex-direction: column"), "Craft bank + quality row must stack cleanly without cramping");

  let urlCount = 0;
  for (const m of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    const raw = m[1];
    if (/^(?:data:|https?:)/i.test(raw)) continue;
    const resolved = path.resolve(path.dirname(craftRelPath), raw.split("?")[0]);
    assert.ok(fs.existsSync(resolved), `Missing craft reliquary asset: ${raw} -> ${resolved}`);
    urlCount++;
  }
  assert.ok(urlCount >= 10, `Expected >= 10 painted sheet texture URLs in cog-craft-reliquary.css, found ${urlCount}`);

  const { CRAFT_ART, craftArtIcon } = await import("../module/constants/craft-icons.mjs");
  const artEntries = Object.entries(CRAFT_ART);
  assert.ok(artEntries.length >= 46, `Expected >= 46 painted craft icons in CRAFT_ART, got ${artEntries.length}`);
  const uniquePaths = new Set(artEntries.map(([, v]) => v));
  assert.equal(uniquePaths.size, artEntries.length, "Every painted icon in CRAFT_ART must point to a unique asset path");
  for (const [k, src] of artEntries) {
    const rel = src.replace(/^systems\/warhammer-dbc\//, "");
    assert.ok(fs.existsSync(path.join(ROOT_DIR, rel)), `Missing painted craft icon for ${k}: ${rel}`);
  }
  assert.ok(craftArtIcon("grp-weapon").includes("<img class=\"craft-art-ico\""), "craftArtIcon must render painted img tag");
});

test("Cogitator 3.0: scene pins projection, interactive preset actions, persistent hacks & 7-theme Reliquary CSS", async () => {
  const { listSceneCogPins, projectWorldToScreen, clampPinSize, DEFAULT_PIN_SIZE, PIN_SIZE_PRESETS, SCENE_PINS_FLAG } = await import("../module/apps/cogitator/scene-pins.mjs");
  const { defaultCogitator, newCogAction, countCogActions, getCogOwnerIds, buildOwnerOwnershipPatch, canEditCogitator } = await import("../module/apps/cogitator/model.mjs");
  const { generateCogitator, COG_PRESETS } = await import("../module/apps/cogitator-gen.mjs");

  // Multi-owner normalization & ownership diff
  assert.deepEqual(getCogOwnerIds({ ownerUserId: "u1", ownerUserIds: ["u1", "u2", "u3", "u2"] }), ["u1", "u2", "u3"]);
  assert.deepEqual(getCogOwnerIds({ ownerUserId: "legacy1" }), ["legacy1"]);
  const ownPatch = buildOwnerOwnershipPatch(["u1", "u2"], ["u2", "u3"], { makePrivate: true });
  assert.equal(ownPatch["ownership.u1"], -1);
  assert.equal(ownPatch["ownership.u3"], 3);
  assert.equal(ownPatch["ownership.default"], 0);
  const fakeJournal = { getFlag: () => ({ ownerUserIds: ["u2", "u3"] }) };
  assert.equal(canEditCogitator(fakeJournal, { id: "u3", isGM: false }), true);
  assert.equal(canEditCogitator(fakeJournal, { id: "u9", isGM: false }), false);

  // Scene pin size clamping & presets
  assert.equal(clampPinSize(undefined), DEFAULT_PIN_SIZE);
  assert.equal(clampPinSize(10), 36);
  assert.equal(clampPinSize(500), 240);
  assert.equal(clampPinSize(88.4), 88);
  assert.ok(PIN_SIZE_PRESETS.length >= 4);

  const fakeScene = {
    flags: {
      "warhammer-dbc": {
        [SCENE_PINS_FLAG]: [
          { id: "p1", journalId: "j1", label: "Терминал", x: 1000, y: 500 },
          { broken: true }
        ]
      }
    }
  };
  const pins = listSceneCogPins(fakeScene);
  assert.equal(pins.length, 1);
  assert.equal(pins[0].journalId, "j1");

  const pt = projectWorldToScreen(1000, 500, { a: 0.5, b: 0, c: 0, d: 0.5, tx: 100, ty: 50 }, { left: 10, top: 20 });
  assert.deepEqual(pt, { x: 610, y: 320 });

  globalThis.foundry ||= { utils: { randomID: (n = 8) => "id" + "x".repeat(Math.max(1, n - 2)) } };
  const def = defaultCogitator("ТЕСТ");
  assert.equal(def.clickableTokens, true, "defaultCogitator should enable clickable links by default");
  assert.ok(Array.isArray(def.hackedPages));

  const act = newCogAction("sceneDoors");
  assert.equal(act.type, "sceneDoors");
  assert.equal(act.locked, true);

  for (const presetKey of Object.keys(COG_PRESETS)) {
    const gen = generateCogitator({ preset: presetKey });
    assert.equal(gen.clickableTokens, true, `Preset ${presetKey} should enable clickable links`);
    if (COG_PRESETS[presetKey].diary) {
      assert.equal(gen.pages[0]?.input, true, "Diary preset start page should be an input log page");
      assert.equal(gen.pages[0]?.inputMode, "log", "Diary preset should use top-down Barotrauma log mode");
    } else {
      assert.ok(countCogActions(gen) >= 2, `Preset ${presetKey} should include >= 2 interactive actions`);
    }
  }

  const entryCss = fs.readFileSync(path.join(ROOT_DIR, "styles/warhammer-dbc.css"), "utf8");
  assert.ok(entryCss.includes('url("cog/cog-cogitator-reliquary.css")'), "warhammer-dbc.css must import cog-cogitator-reliquary.css");

  const relPath = path.join(ROOT_DIR, "styles/cog/cog-cogitator-reliquary.css");
  const css = fs.readFileSync(relPath, "utf8");
  assert.ok(!/Consolas/i.test(css), "cog-cogitator-reliquary.css must not use Consolas");
  assert.ok(!/backdrop-filter/i.test(css), "cog-cogitator-reliquary.css must not use backdrop-filter");
  assert.ok(css.includes("#wh-cog-scene-pins") && css.includes(".wh-cog-pin-plate") && css.includes(".cog-act-deck") && css.includes(".cge-studio"), "Must style scene pins, action deck, and 3-tab Cogitator Studio");
  for (const m of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    if (/^(?:data:|https?:)/i.test(m[1])) continue;
    const resolved = path.resolve(path.dirname(relPath), m[1].split("?")[0]);
    assert.ok(fs.existsSync(resolved), `Missing cogitator reliquary asset: ${m[1]}`);
  }
});

test("Combat QoL: auto-skip dead turns, turn-dock state & sector fitViewRect framing", async () => {
  const { isCombatantDead, findNextLivingTurn } = await import("../module/combat/initiative.mjs");
  const { buildTurnDockState } = await import("../module/combat/turn-dock.mjs");
  const { fitViewRect } = await import("../module/apps/sector/atlas-geometry.mjs");

  const turns = [
    { id: "c0", name: "Драйзен", defeated: false, isOwner: true },
    { id: "c1", name: "Культист 1", defeated: true },
    { id: "c2", name: "Культист 2", defeated: false, actor: { statuses: new Set(["dead"]) } },
    { id: "c3", name: "Мирена", defeated: false, isOwner: false }
  ];
  assert.equal(isCombatantDead(turns[0]), false);
  assert.equal(isCombatantDead(turns[1]), true);
  assert.equal(isCombatantDead(turns[2]), true);
  assert.deepEqual(findNextLivingTurn(turns, 0, 1), { turn: 3, roundDelta: 0 });
  assert.deepEqual(findNextLivingTurn(turns, 3, 1), { turn: 0, roundDelta: 1 });
  assert.deepEqual(findNextLivingTurn(turns, 3, -1), { turn: 0, roundDelta: 0 });
  assert.equal(findNextLivingTurn([{ id: "d1", defeated: true }, { id: "d2", defeated: true }], 0, 1), null);

  const dockSt = buildTurnDockState(
    { id: "cmb1", started: true, round: 2, combatant: turns[0], turns },
    { isGM: false }
  );
  assert.equal(dockSt.round, 2);
  assert.equal(dockSt.isMyTurn, true);
  assert.equal(dockSt.canPass, true);
  assert.equal(dockSt.nextName, "Мирена");
  assert.equal(buildTurnDockState({ started: false, combatant: turns[0], turns }, { isGM: true }), null);

  const tight = fitViewRect({ width: 2000, height: 1200, pos: { s1: [400, 300], s2: [1400, 350], s3: [1000, 900] } });
  assert.ok(tight.w < 2000, `fitViewRect should frame placed systems tighter than full canvas, got ${tight.w}`);
  const blank = fitViewRect({ width: 2000, height: 1200, pos: {} });
  assert.ok(blank.w >= 2000, "fitViewRect on empty atlas should fit full canvas");
});

test("Sector Map v0.7.0: 10 painted role medallions, 1:1 HD zoom, fullscreen drawer & RT warp streams", async () => {
  const { ROLE_ART, warpRoutePaths } = await import("../module/apps/sector/map-backdrop.mjs");
  const expectedRoles = ["forge", "hive", "fortress", "shrine", "agri", "beacon", "shipyard", "pirate", "xenos", "chaos"];
  for (const r of expectedRoles) {
    assert.ok(ROLE_ART[r], `ROLE_ART missing ${r}`);
    const rel = `assets/rogue-trader/sector/role-${r}.webp`;
    const full = path.join(ROOT_DIR, rel);
    assert.ok(fs.existsSync(full), `Missing painted medallion asset: ${rel}`);
    assert.ok(fs.statSync(full).size > 4000, `Medallion asset too small: ${rel}`);
  }
  const st = warpRoutePaths([100, 100], [420, 260], "r1", "stable");
  const pe = warpRoutePaths([100, 100], [420, 260], "r2", "perilous");
  const uc = warpRoutePaths([100, 100], [420, 260], "r3", "uncharted");
  assert.ok(st.main.startsWith("M100.0 100.0") && st.fray1.length > 10 && st.spurs === "");
  assert.ok(pe.fray1.length > 20 && pe.fray2.length > 20 && pe.spurs.length > 10);
  assert.ok(uc.fray1.length > 20 && uc.fray2.length > 20 && uc.spurs.length > 10);

  const mapSvg = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/map-svg.mjs"), "utf8");
  assert.ok(mapSvg.includes('class="rb-art"') && !mapSvg.includes('class="rb-bg"') && mapSvg.includes("warpRoutePaths"),
    "map-svg.mjs must render painted role medallions (rb-art) and Rogue Trader multi-filament warp routes");
  const sysRen = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/system-render.mjs"), "utf8");
  assert.ok(sysRen.includes("sv-cam-hd") && sysRen.includes("sv-orb-hd") && sysRen.includes("sv-moon-hd") && sysRen.includes("sv-belt-hd"),
    "system-render.mjs must use 1:1 screen-space HD orbits to keep zoomed planets/stations razor-sharp");
  const chrome = fs.readFileSync(path.join(ROOT_DIR, "module/apps/sector/map-chrome.mjs"), "utf8");
  assert.ok(chrome.includes("lg-role-art") && chrome.includes("sx-tools-grp") && chrome.includes("hint-finish-poly") && chrome.includes("sx-close-btn"),
    "map-chrome.mjs must render painted legend medallions, grouped labeled editor dock, interactive polygon buttons, and top-right collapse button");
  const css = fs.readFileSync(path.join(ROOT_DIR, "styles/cog/cog-sector-reliquary.css"), "utf8");
  assert.ok(css.includes("width: 100vw;") && css.includes("height: 100vh;") && css.includes(".sx-route.r-perilous path.spurs"),
    "cog-sector-reliquary.css must enable fullscreen sector drawer and Rogue Trader warp route styles");
});
