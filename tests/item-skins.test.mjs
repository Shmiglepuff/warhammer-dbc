import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ITEM_SKIN_SCOPE,
  ITEM_SKIN_FLAG,
  ITEM_SKIN_AUTO,
  ITEM_SKIN_SYSTEM,
  ITEM_SKIN_GROUPS,
  LEGION_ITEM_SKIN_MAP,
  ITEM_SKINS,
  ITEM_SKINS_MAP,
  normItemSkinGod,
  resolveUniqueWeaponSkin,
  resolveActorItemSkin,
  resolveAutoItemSkin,
  resolveItemSkin,
  buildItemSkinGroups,
  actorChangesAffectItemSkin
} from "../module/constants/item-skins.mjs";
import {
  HUD_ICON_DIR,
  WEAPON_ICON_SLOTS,
  NATURAL_WEAPON_ICON_SLOTS,
  ARMOR_ICON_SLOTS,
  UNIQUE_WEAPON_SLOTS,
  UNIQUE_ARMOR_SLOTS,
  PSY_ICON_SLOTS,
  TECH_ICON_SLOTS,
  GEAR_ICON_SLOTS,
  SKINNED_CORE_SKINS,
  LEGION_WEAPON_SKINS,
  SKINNED_WEAPON_SKINS,
  isSystemWeaponIcon,
  isSystemArmorIcon,
  isStockSystemIcon,
  resolveWeaponIconSlot,
  resolveUniqueWeaponSlot,
  resolveArmorIconSlot,
  resolvePsyIcon,
  resolveTechIcon,
  resolveGearIcon,
  resolveHudWeaponIcon,
  resolveHudArmorIcon,
  resolveSheetItemIcon,
  resolveChatIcon
} from "../module/helpers/hud-icons.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeMockItem({ type = "weapon", system = {}, parent = null, skinFlag = undefined } = {}) {
  const flags = { [ITEM_SKIN_SCOPE]: {} };
  if (skinFlag !== undefined) flags[ITEM_SKIN_SCOPE][ITEM_SKIN_FLAG] = skinFlag;
  return {
    type,
    name: "Test Item",
    system,
    parent,
    flags,
    getFlag(scope, key) {
      return flags[scope]?.[key];
    }
  };
}

function makeMockActor({ type = "character", name = "Owner", system = {}, items = [], flags = {} } = {}) {
  return {
    id: "actor-1",
    type,
    name,
    system,
    items,
    flags,
    getFlag(scope, key) {
      return flags[scope]?.[key];
    }
  };
}

test("ITEM_SKINS catalog covers all 23 alignment, chaos god, legion, and faction skins cleanly", () => {
  assert.equal(ITEM_SKINS.length, 23);
  const keys = ITEM_SKINS.map(s => s.key);
  assert.equal(new Set(keys).size, 23);
  assert.equal(Object.keys(LEGION_ITEM_SKIN_MAP).length, 18);
  for (const s of ITEM_SKINS) {
    assert.equal(ITEM_SKINS_MAP[s.key], s);
    assert.ok(s.label && s.shortLabel && s.icon.startsWith("fa-"), `skin ${s.key} missing metadata`);
    assert.ok(ITEM_SKIN_GROUPS.some(g => g.id === s.group), `skin ${s.key} has unknown group ${s.group}`);
  }
  for (const [roman, skinKey] of Object.entries(LEGION_ITEM_SKIN_MAP)) {
    assert.ok(ITEM_SKINS_MAP[skinKey], `Legion ${roman} maps to unknown skin ${skinKey}`);
  }
});

test("normItemSkinGod normalizes Russian and English Chaos god strings", () => {
  assert.equal(normItemSkinGod("Кхорн"), "khorne");
  assert.equal(normItemSkinGod("khorne"), "khorne");
  assert.equal(normItemSkinGod("Нургл"), "nurgle");
  assert.equal(normItemSkinGod("Тзинч"), "tzeentch");
  assert.equal(normItemSkinGod("Слаанеш"), "slaanesh");
  assert.equal(normItemSkinGod("Неделимый"), "undivided");
  assert.equal(normItemSkinGod("Хаос"), "undivided");
  assert.equal(normItemSkinGod(""), "");
});

test("resolveActorItemSkin resolves character alignment, patron god, Night Lords, Aeldari, and Drukhari", () => {
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "loyalist", race: "human" } })), "loyalist");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "renegade", race: "astartes" } })), "renegade");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "heretic", patronGod: "" } })), "undivided");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "heretic", patronGod: "undivided" } })), "undivided");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "heretic", patronGod: "khorne" } })), "khorne");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "heretic", patronGod: "nurgle" } })), "nurgle");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "heretic", patronGod: "tzeentch" } })), "tzeentch");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "heretic", patronGod: "slaanesh" } })), "slaanesh");

  // Night Lords by gene-seed, culture, servant trait, or Necrosmith elite
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "renegade", geneSeed: { legion: "VIII" } } })), "nightlords");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { alignment: "heretic", patronGod: "undivided", geneSeed: { cultureLegion: "VIII" } } })), "nightlords");
  assert.equal(resolveActorItemSkin(makeMockActor({
    system: { alignment: "renegade" },
    items: [{ type: "trait", name: "Отмеченный Ночью" }]
  })), "nightlords");
  assert.equal(resolveActorItemSkin(makeMockActor({
    system: { alignment: "renegade", eliteArchetype: "Некрокузнец" }
  })), "nightlords");
  // Night Lord explicitly pledged to Khorne uses Khorne patron skin
  assert.equal(resolveActorItemSkin(makeMockActor({
    system: { alignment: "heretic", patronGod: "khorne", geneSeed: { legion: "VIII" } }
  })), "khorne");

  // Aeldari & Drukhari
  for (const r of ["azuriane", "ynnari", "harlequin", "exodite", "halfEldar"]) {
    assert.equal(resolveActorItemSkin(makeMockActor({ system: { race: r, alignment: "loyalist" } })), "aeldari");
  }
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { race: "halfEldar", alignment: "heretic", patronGod: "slaanesh" } })), "slaanesh");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { race: "drukhari" } })), "drukhari");
  assert.equal(resolveActorItemSkin(makeMockActor({ system: { race: "sslyth" } })), "drukhari");
});

test("resolveActorItemSkin resolves daemon, demonPrince, ship, vehicle, horde, and starSystem", () => {
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "daemon", system: { allegiance: "nurgle" } })), "nurgle");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "demonPrince", system: { allegiance: "tzeentch" } })), "tzeentch");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "daemon", system: { allegiance: "" } })), "undivided");

  // Ships
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "ship", system: { shipModel: "imperium" } })), "loyalist");
  assert.equal(resolveActorItemSkin(makeMockActor({
    type: "ship",
    flags: { [ITEM_SKIN_SCOPE]: { nlVoid: { terror: 2 } } }
  })), "nightlords");
  assert.equal(resolveActorItemSkin(makeMockActor({
    type: "ship",
    items: [{ type: "component", name: "Вокс-Хор Мучеников" }]
  })), "nightlords");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "ship", system: { crewIsChaos: true } })), "undivided");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "ship", system: { shipModel: "aeldari" } })), "aeldari");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "ship", system: { origin: "Пиратский корсар" } })), "renegade");

  // Vehicles
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "vehicle", system: { faction: "Империум" } })), "loyalist");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "vehicle", system: { faction: "Адептус Механикус" } })), "mechanicus");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "vehicle", system: { faction: "Друкхари" } })), "drukhari");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "vehicle", system: { daemonShell: { enabled: true, god: "khorne" } } })), "khorne");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "vehicle", system: { daemonShell: { enabled: true, god: "" } } })), "undivided");

  // Horde & StarSystem
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "horde", system: { faction: "Культисты Слаанеш" } })), "slaanesh");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "horde", system: { faction: "Гвардия Империума" } })), "loyalist");
  assert.equal(resolveActorItemSkin(makeMockActor({ type: "starSystem", system: {} })), "");
});

test("resolveAutoItemSkin handles unowned items by god, heretical, xenos weaponType, and techPower", () => {
  assert.equal(resolveAutoItemSkin(makeMockItem({ type: "talent", system: { god: "Тзинч" } })), "tzeentch");
  assert.equal(resolveAutoItemSkin(makeMockItem({ type: "cargo", system: { heretical: true } })), "undivided");
  assert.equal(resolveAutoItemSkin(makeMockItem({ type: "weapon", system: { weaponType: "splinter" } })), "drukhari");
  assert.equal(resolveAutoItemSkin(makeMockItem({ type: "weapon", system: { weaponType: "shuriken" } })), "aeldari");
  assert.equal(resolveAutoItemSkin(makeMockItem({ type: "techPower", system: {} })), "mechanicus");
  assert.equal(resolveAutoItemSkin(makeMockItem({ type: "weapon", system: { weaponType: "bolt" } })), "");
});

test("resolveItemSkin respects GM override flag, system override, and auto fallback", () => {
  const loyalOwner = makeMockActor({ name: "Вейл", system: { alignment: "loyalist" } });

  const autoRes = resolveItemSkin(makeMockItem({ parent: loyalOwner }));
  assert.equal(autoRes.key, "loyalist");
  assert.equal(autoRes.source, "auto");
  assert.equal(autoRes.override, ITEM_SKIN_AUTO);
  assert.equal(autoRes.isCustom, false);
  assert.equal(autoRes.autoKey, "loyalist");

  // GM manually overrides a Loyalist's weapon to Khorne
  const gmRes = resolveItemSkin(makeMockItem({ parent: loyalOwner, skinFlag: "khorne" }));
  assert.equal(gmRes.key, "khorne");
  assert.equal(gmRes.source, "gm");
  assert.equal(gmRes.override, "khorne");
  assert.equal(gmRes.isCustom, true);
  assert.equal(gmRes.autoKey, "loyalist");
  assert.match(gmRes.badgeHint, /ГМом/);

  // GM sets explicit "system" (no custom skin, inherit active UI theme)
  const sysRes = resolveItemSkin(makeMockItem({ parent: loyalOwner, skinFlag: ITEM_SKIN_SYSTEM }));
  assert.equal(sysRes.key, "");
  assert.equal(sysRes.source, "system");
  assert.equal(sysRes.override, ITEM_SKIN_SYSTEM);
  assert.equal(sysRes.isCustom, true);

  // Unknown flag gracefully falls back to auto
  const badRes = resolveItemSkin(makeMockItem({ parent: loyalOwner, skinFlag: "nonexistent" }));
  assert.equal(badRes.key, "loyalist");
  assert.equal(badRes.source, "auto");
  assert.equal(badRes.isCustom, false);
});

test("buildItemSkinGroups structures all 23 options across 4 groups and marks selected entry", () => {
  const groups = buildItemSkinGroups("aeldari");
  assert.equal(groups.length, 4);
  const all = groups.flatMap(g => g.options);
  assert.equal(all.length, 23);
  assert.deepEqual(all.filter(o => o.selected).map(o => o.key), ["aeldari"]);
});

test("actorChangesAffectItemSkin only triggers on alignment/faction/race/patron mutations", () => {
  assert.equal(actorChangesAffectItemSkin({ system: { alignment: "heretic" } }), true);
  assert.equal(actorChangesAffectItemSkin({ system: { patronGod: "nurgle" } }), true);
  assert.equal(actorChangesAffectItemSkin({ system: { race: "drukhari" } }), true);
  assert.equal(actorChangesAffectItemSkin({ system: { geneSeed: { legion: "VIII" } } }), true);
  assert.equal(actorChangesAffectItemSkin({ system: { daemonShell: { enabled: true } } }), true);
  assert.equal(actorChangesAffectItemSkin({ flags: { [ITEM_SKIN_SCOPE]: { nlVoid: { terror: 1 } } } }), true);

  assert.equal(actorChangesAffectItemSkin({ system: { wounds: { value: 5 } } }), false);
  assert.equal(actorChangesAffectItemSkin({ system: { notes: "hello" } }), false);
  assert.equal(actorChangesAffectItemSkin({}), false);
});

test("cog-item-reliquary.css defines all 11 item skins and every referenced texture exists on disk", () => {
  const cssPath = path.join(ROOT_DIR, "styles", "cog", "cog-item-reliquary.css");
  const css = fs.readFileSync(cssPath, "utf8");

  for (const s of ITEM_SKINS) {
    assert.ok(
      css.includes(`[data-item-skin="${s.key}"]`),
      `cog-item-reliquary.css missing [data-item-skin="${s.key}"]`
    );
  }

  const urls = [...css.matchAll(/url\(["']([^"']+\.webp)["']\)/g)].map(m => m[1]);
  assert.ok(urls.length >= 40, "expected full texture coverage across all 11 skins");
  for (const rel of new Set(urls)) {
    const abs = path.resolve(path.dirname(cssPath), rel);
    assert.ok(fs.existsSync(abs), `missing referenced skin asset: ${rel} -> ${abs}`);
  }
});

test("item-sheet template and JS apply data-item-skin before isEditable guard and restrict switcher to GM", () => {
  const hbs = fs.readFileSync(path.join(ROOT_DIR, "templates", "item", "item-sheet.hbs"), "utf8");
  assert.ok(hbs.includes('data-item-skin="{{ixSkin.key}}"'));
  assert.ok(hbs.includes("ixCanEditSkin"));
  assert.ok(hbs.includes("ix-skin-select"));
  assert.ok(hbs.includes("ix-skin-reset"));
  assert.ok(hbs.includes("ix-skin-badge"));

  const js = fs.readFileSync(path.join(ROOT_DIR, "module", "sheets", "item-sheet.mjs"), "utf8");
  const skinIdx = js.indexOf("applyItemSkinToWindow(this)");
  const editIdx = js.indexOf("if (!this.isEditable) return;");
  assert.ok(skinIdx > 0 && editIdx > 0 && skinIdx < editIdx, "applyItemSkinToWindow must run before isEditable guard");

  const metaJs = fs.readFileSync(path.join(ROOT_DIR, "module", "sheets", "item", "listeners-meta.mjs"), "utf8");
  assert.ok(metaJs.includes("winEl.dataset.itemSkin"), "applyItemSkinToWindow must set data-item-skin on window element");
  assert.ok(metaJs.includes("if (!globalThis.game?.user?.isGM) return;"), "GM-only guard required for item skin switcher");
});

test("all 184 weapon model skin textures (8 base + 22x8 faction & legion skins) exist on disk", () => {
  const baseDir = path.join(ROOT_DIR, "assets", "rogue-trader", "hud-icons");
  assert.equal(WEAPON_ICON_SLOTS.length, 8);
  assert.equal(SKINNED_CORE_SKINS.length, 10);
  assert.equal(LEGION_WEAPON_SKINS.length, 12);
  assert.equal(SKINNED_WEAPON_SKINS.length, 22);

  for (const slot of WEAPON_ICON_SLOTS) {
    const p = path.join(baseDir, `wpn-${slot}.webp`);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing base weapon model: ${p}`);
  }
  for (const skin of SKINNED_WEAPON_SKINS) {
    for (const slot of WEAPON_ICON_SLOTS) {
      const p = path.join(baseDir, "skins", skin, `wpn-${slot}.webp`);
      assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing skinned weapon model: ${skin}/${slot}`);
    }
  }
});

test("resolveHudWeaponIcon, resolveSheetItemIcon, and resolveChatIcon apply faction weapon models without mutating item name", () => {
  const khorneOwner = makeMockActor({ name: "Берсерк", system: { alignment: "heretic", patronGod: "khorne" } });
  const aeldariOwner = makeMockActor({ name: "Аутарх", system: { race: "azuriane" } });
  const drukhariOwner = makeMockActor({ name: "Архонт", system: { race: "drukhari" } });
  const loyalOwner = makeMockActor({ name: "Инквизитор", system: { alignment: "loyalist" } });

  const axe = makeMockItem({
    type: "weapon",
    system: { weaponClass: "melee" },
    parent: khorneOwner
  });
  axe.name = "Цепной топор";
  axe.img = "systems/warhammer-dbc/assets/item-icons/weapon-axe.svg";

  assert.equal(resolveHudWeaponIcon(axe), `${HUD_ICON_DIR}/skins/khorne/wpn-axe.webp`);
  assert.equal(resolveSheetItemIcon(axe), `${HUD_ICON_DIR}/skins/khorne/wpn-axe.webp`);
  assert.equal(axe.name, "Цепной топор", "weapon name must never be mutated by skinning");

  // GM override switches weapon model even on a Loyalist owner
  const overridden = makeMockItem({
    type: "weapon",
    system: { weaponClass: "pistol" },
    parent: loyalOwner,
    skinFlag: "mechanicus"
  });
  overridden.name = "Болт-пистолет";
  overridden.img = `${HUD_ICON_DIR}/wpn-pistol.webp`;
  assert.equal(resolveHudWeaponIcon(overridden), `${HUD_ICON_DIR}/skins/mechanicus/wpn-pistol.webp`);
  assert.equal(overridden.name, "Болт-пистолет");

  // GM override = "system" restores base model
  const sysOnly = makeMockItem({
    type: "weapon",
    system: { weaponClass: "basic" },
    parent: aeldariOwner,
    skinFlag: ITEM_SKIN_SYSTEM
  });
  sysOnly.name = "Сюрикеновая катапульта";
  sysOnly.img = "systems/warhammer-dbc/assets/item-icons/weapon-basic.svg";
  assert.equal(resolveHudWeaponIcon(sysOnly), `${HUD_ICON_DIR}/wpn-rifle.webp`);

  // Aeldari & Drukhari owners auto-resolve to their faction weapon models
  const cat = makeMockItem({ type: "weapon", system: { weaponClass: "basic", weaponType: "shuriken" }, parent: aeldariOwner });
  cat.name = "Сюрикеновая катапульта";
  assert.equal(resolveHudWeaponIcon(cat), `${HUD_ICON_DIR}/skins/aeldari/wpn-rifle.webp`);

  const splint = makeMockItem({ type: "weapon", system: { weaponClass: "basic", weaponType: "splinter" }, parent: drukhariOwner });
  splint.name = "Осколочная винтовка";
  assert.equal(resolveHudWeaponIcon(splint), `${HUD_ICON_DIR}/skins/drukhari/wpn-rifle.webp`);

  // Custom user artwork is always preserved untouched
  const custom = makeMockItem({ type: "weapon", system: { weaponClass: "melee" }, parent: khorneOwner });
  custom.name = "Уникальный клинок";
  custom.img = "worlds/campaign/relic-sword.webp";
  assert.equal(isSystemWeaponIcon(custom.img), false);
  assert.equal(resolveHudWeaponIcon(custom), "worlds/campaign/relic-sword.webp");

  // Chat fallback attack icon inherits speaker actor's alignment skin
  assert.equal(
    resolveChatIcon({ cat: "attack", title: "Атака: Боевой нож", actor: drukhariOwner }),
    `${HUD_ICON_DIR}/skins/drukhari/wpn-knife.webp`
  );
  assert.equal(resolveWeaponIconSlot({ name: "Грозовые когти", system: { weaponClass: "melee" } }), "gauntlet");
});

test("all 184 armor & shield model skin textures (8 base + 22x8 faction & legion skins) exist on disk", () => {
  const baseDir = path.join(ROOT_DIR, "assets", "rogue-trader", "hud-icons");
  assert.equal(ARMOR_ICON_SLOTS.length, 8);
  assert.equal(SKINNED_WEAPON_SKINS.length, 22);

  for (const slot of ARMOR_ICON_SLOTS) {
    const p = path.join(baseDir, `arm-${slot}.webp`);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing base armor model: ${p}`);
  }
  for (const skin of SKINNED_WEAPON_SKINS) {
    for (const slot of ARMOR_ICON_SLOTS) {
      const p = path.join(baseDir, "skins", skin, `arm-${slot}.webp`);
      assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing skinned armor model: ${skin}/${slot}`);
    }
  }
});

test("resolveHudArmorIcon & resolveSheetItemIcon skin armor, terminator, aspect, and shields without mutating name", () => {
  const loyalOwner   = makeMockActor({ name: "Инквизитор", system: { alignment: "loyalist" } });
  const khorneOwner  = makeMockActor({ name: "Берсерк", system: { alignment: "heretic", patronGod: "khorne" } });
  const nlOwner      = makeMockActor({ name: "Севатар", system: { alignment: "renegade", geneSeed: { legion: "VIII" } } });
  const aeldariOwner = makeMockActor({ name: "Аутарх", system: { race: "azuriane" } });
  const drukhariOwner = makeMockActor({ name: "Архонт", system: { race: "drukhari" } });
  const tzeentchOwner = makeMockActor({ name: "Колдун", system: { alignment: "heretic", patronGod: "tzeentch" } });

  // Loyalist power armor -> base arm-power.webp
  const impPower = makeMockItem({ type: "armor", system: { armorType: "power", body: 8 }, parent: loyalOwner });
  impPower.name = "Силовая Броня Mk VII";
  impPower.img = "systems/warhammer-dbc/assets/item-icons/armor.svg";
  assert.equal(resolveHudArmorIcon(impPower), `${HUD_ICON_DIR}/arm-power.webp`);
  assert.equal(resolveSheetItemIcon(impPower), `${HUD_ICON_DIR}/arm-power.webp`);
  assert.equal(impPower.name, "Силовая Броня Mk VII", "armor name must never be mutated");

  // Khorne Terminator -> skins/khorne/arm-terminator.webp
  const khTerm = makeMockItem({ type: "armor", system: { armorType: "power", body: 12 }, parent: khorneOwner });
  khTerm.name = "Терминаторская Броня Пожирателя";
  assert.equal(resolveHudArmorIcon(khTerm), `${HUD_ICON_DIR}/skins/khorne/arm-terminator.webp`);
  assert.equal(khTerm.name, "Терминаторская Броня Пожирателя");

  // Night Lords Carapace -> skins/nightlords/arm-carapace.webp
  const nlCara = makeMockItem({ type: "armor", system: { armorType: "carapace", body: 6 }, parent: nlOwner });
  nlCara.name = "Панцирный Доспех";
  assert.equal(resolveHudArmorIcon(nlCara), `${HUD_ICON_DIR}/skins/nightlords/arm-carapace.webp`);

  // Aeldari Aspect Armour -> skins/aeldari/arm-aspect.webp
  const aelAsp = makeMockItem({ type: "armor", system: { armorType: "aspect", body: 7 }, parent: aeldariOwner });
  aelAsp.name = "Аспектная Броня";
  assert.equal(resolveHudArmorIcon(aelAsp), `${HUD_ICON_DIR}/skins/aeldari/arm-aspect.webp`);

  // Drukhari Forcefield / Shield weapon -> skins/drukhari/arm-shield.webp
  const drField = makeMockItem({ type: "forcefield", system: { ratingMax: 45 }, parent: drukhariOwner });
  drField.name = "Теневое Поле";
  assert.equal(resolveSheetItemIcon(drField), `${HUD_ICON_DIR}/skins/drukhari/arm-shield.webp`);

  const drShield = makeMockItem({ type: "weapon", system: { weaponClass: "melee", shieldAP: 4 }, parent: drukhariOwner });
  drShield.name = "Штурмовой щит";
  assert.equal(resolveSheetItemIcon(drShield), `${HUD_ICON_DIR}/skins/drukhari/arm-shield.webp`);

  // GM override changes armor model even on a Loyalist owner (including upgrading from mod-armor.webp)
  const gmArmor = makeMockItem({
    type: "armor",
    system: { armorType: "flak", body: 4 },
    parent: loyalOwner,
    skinFlag: "mechanicus"
  });
  gmArmor.name = "Флак-броня";
  gmArmor.img = `${HUD_ICON_DIR}/mod-armor.webp`;
  assert.equal(isSystemArmorIcon(gmArmor.img), true);
  assert.equal(resolveHudArmorIcon(gmArmor), `${HUD_ICON_DIR}/skins/mechanicus/arm-flak.webp`);

  // Custom user armor artwork is always preserved untouched
  const customArmor = makeMockItem({ type: "armor", system: { armorType: "power" }, parent: khorneOwner });
  customArmor.name = "Реликтовые Латы";
  customArmor.img = "worlds/campaign/my-custom-armor.webp";
  assert.equal(isSystemArmorIcon(customArmor.img), false);
  assert.equal(resolveHudArmorIcon(customArmor), "worlds/campaign/my-custom-armor.webp");

  // Chat shield card with speaker actor uses faction shield model
  assert.equal(
    resolveChatIcon({ cat: "shield", title: "Диск-барьер", actor: tzeentchOwner }),
    `${HUD_ICON_DIR}/skins/tzeentch/arm-shield.webp`
  );

  // All 8 slot classifiers
  assert.equal(resolveArmorIconSlot({ type: "armor", system: { armorType: "simple" } }), "simple");
  assert.equal(resolveArmorIconSlot({ type: "armor", system: { armorType: "flak" } }), "flak");
  assert.equal(resolveArmorIconSlot({ type: "armor", system: { armorType: "mesh" } }), "mesh");
  assert.equal(resolveArmorIconSlot({ type: "armor", system: { armorType: "carapace" } }), "carapace");
  assert.equal(resolveArmorIconSlot({ type: "armor", system: { armorType: "power" } }), "power");
  assert.equal(resolveArmorIconSlot({ type: "armor", name: "Броня Терминатора", system: { armorType: "power" } }), "terminator");
  assert.equal(resolveArmorIconSlot({ type: "armor", system: { armorType: "aspect" } }), "aspect");
  assert.equal(resolveArmorIconSlot({ type: "forcefield", name: "Железный Нимб" }), "shield");
});

test("all 88 natural & exotic weapon icons (8 base + 10x8 faction skins) exist on disk and resolve cleanly", () => {
  const baseDir = path.join(ROOT_DIR, "assets", "rogue-trader", "hud-icons");
  assert.equal(NATURAL_WEAPON_ICON_SLOTS.length, 8);

  for (const slot of NATURAL_WEAPON_ICON_SLOTS) {
    const p = path.join(baseDir, `nat-${slot}.webp`);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing base natural weapon model: ${p}`);
  }
  for (const skin of SKINNED_CORE_SKINS) {
    for (const slot of NATURAL_WEAPON_ICON_SLOTS) {
      const p = path.join(baseDir, "skins", skin, `nat-${slot}.webp`);
      assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing skinned natural weapon model: ${skin}/${slot}`);
    }
  }

  const nurgleOwner = makeMockActor({ name: "Чумной Зверь", system: { alignment: "heretic", patronGod: "nurgle" } });
  const drukhariOwner = makeMockActor({ name: "Сслит", system: { race: "sslyth" } });
  const mechOwner = makeMockActor({ name: "Магос", system: { alignment: "loyalist" } });

  // Bite / Укус must NEVER fall back to chainsword!
  const bite = makeMockItem({ type: "weapon", system: { weaponClass: "melee" }, parent: nurgleOwner });
  bite.name = "Укус";
  assert.equal(resolveHudWeaponIcon(bite), `${HUD_ICON_DIR}/skins/nurgle/nat-bite.webp`);
  assert.equal(bite.name, "Укус");

  // Claws, tentacles, horns, spit, whips, grenades, bows
  assert.equal(resolveWeaponIconSlot({ name: "Бритвенные Когти", system: { weaponClass: "melee" } }), "claw");
  assert.equal(resolveWeaponIconSlot({ name: "Скорпионий Хвост", system: { weaponClass: "melee" } }), "tentacle");
  assert.equal(resolveWeaponIconSlot({ name: "Механодендрит-клешня", system: { weaponClass: "melee" } }), "tentacle");
  assert.equal(resolveWeaponIconSlot({ name: "Пронзающие Рога", system: { weaponClass: "melee" } }), "horn");
  assert.equal(resolveWeaponIconSlot({ name: "Кислотный Плевок", system: { weaponClass: "basic" } }), "spit");
  assert.equal(resolveWeaponIconSlot({ name: "Агонайзер", system: { weaponClass: "melee" } }), "whip");
  assert.equal(resolveWeaponIconSlot({ name: "Фраг-граната", system: { weaponClass: "thrown" } }), "grenade");
  assert.equal(resolveWeaponIconSlot({ name: "Гранатомёт", system: { weaponClass: "heavy" } }), "heavy");
  assert.equal(resolveWeaponIconSlot({ name: "Длинный лук", system: { weaponClass: "basic" } }), "bow");

  // Drukhari Agoniser & Mechanicus Mechadendrite (with GM override)
  const agoniser = makeMockItem({ type: "weapon", system: { weaponClass: "melee" }, parent: drukhariOwner });
  agoniser.name = "Агонайзер";
  assert.equal(resolveHudWeaponIcon(agoniser), `${HUD_ICON_DIR}/skins/drukhari/nat-whip.webp`);

  const mechTendril = makeMockItem({ type: "weapon", system: { weaponClass: "melee" }, parent: mechOwner, skinFlag: "mechanicus" });
  mechTendril.name = "Боевой Механодендрит";
  assert.equal(resolveHudWeaponIcon(mechTendril), `${HUD_ICON_DIR}/skins/mechanicus/nat-tentacle.webp`);
});

test("all 18 Astartes Legions auto-resolve from geneSeed.legion/cultureLegion and skin both weapons and armors cleanly", () => {
  const expected = {
    I: "darkangels",
    III: "slaanesh",
    IV: "ironwarriors",
    V: "whitescars",
    VI: "spacewolves",
    VII: "imperialfists",
    VIII: "nightlords",
    IX: "bloodangels",
    X: "ironhands",
    XII: "khorne",
    XIII: "ultramarines",
    XIV: "nurgle",
    XV: "tzeentch",
    XVI: "undivided",
    XVII: "wordbearers",
    XVIII: "salamanders",
    XIX: "ravenguard",
    XX: "alphalegion"
  };

  for (const [roman, skin] of Object.entries(expected)) {
    const marine = makeMockActor({
      name: `Астартес ${roman}`,
      system: { alignment: "loyalist", race: "astartes", geneSeed: { legion: roman } }
    });
    assert.equal(resolveActorItemSkin(marine), skin, `Legion ${roman} must auto-resolve to ${skin}`);

    const bolter = makeMockItem({ type: "weapon", system: { weaponClass: "basic" }, parent: marine });
    bolter.name = "Болтер Годвина";
    assert.equal(resolveHudWeaponIcon(bolter), `${HUD_ICON_DIR}/skins/${skin}/wpn-rifle.webp`);
    assert.equal(bolter.name, "Болтер Годвина");

    const pa = makeMockItem({ type: "armor", system: { armorType: "power" }, parent: marine });
    pa.name = "Силовая Броня Астартес";
    assert.equal(resolveHudArmorIcon(pa), `${HUD_ICON_DIR}/skins/${skin}/arm-power.webp`);
    assert.equal(pa.name, "Силовая Броня Астартес");
  }

  // Culture legion overrides source gene-seed when different (chimeric/adopted marine)
  const adopted = makeMockActor({
    name: "Приёмный брат",
    system: { alignment: "loyalist", race: "astartes", geneSeed: { legion: "XIII", cultureLegion: "XVIII" } }
  });
  assert.equal(resolveActorItemSkin(adopted), "salamanders");

  // Legion-specific weapon & armor slots + safe core-skin fallback for natural weapons
  const alphaMarine = makeMockActor({ system: { alignment: "renegade", geneSeed: { legion: "XX" } } });
  const paleSpear = makeMockItem({ type: "weapon", system: { weaponClass: "melee" }, parent: alphaMarine });
  paleSpear.name = "Палео-копьё";
  assert.equal(resolveHudWeaponIcon(paleSpear), `${HUD_ICON_DIR}/skins/alphalegion/wpn-axe.webp`);

  const alphaArmor = makeMockItem({ type: "armor", system: { armorType: "power" }, parent: alphaMarine });
  alphaArmor.name = "Силовая Броня Mk VI";
  assert.equal(resolveHudArmorIcon(alphaArmor), `${HUD_ICON_DIR}/skins/alphalegion/arm-power.webp`);

  const ihMarine = makeMockActor({ system: { alignment: "loyalist", geneSeed: { legion: "X" } } });
  const ihArmor = makeMockItem({ type: "armor", system: { armorType: "terminator" }, parent: ihMarine });
  assert.equal(resolveHudArmorIcon(ihArmor), `${HUD_ICON_DIR}/skins/ironhands/arm-terminator.webp`);

  const wbMarine = makeMockActor({ system: { alignment: "heretic", patronGod: "undivided", geneSeed: { legion: "XVII" } } });
  const wbBite = makeMockItem({ type: "weapon", system: { weaponClass: "melee" }, parent: wbMarine });
  wbBite.name = "Укус";
  assert.equal(resolveHudWeaponIcon(wbBite), `${HUD_ICON_DIR}/skins/undivided/nat-bite.webp`);

  const ultraMarine = makeMockActor({ system: { alignment: "loyalist", geneSeed: { legion: "XIII" } } });
  const gladius = makeMockItem({ type: "weapon", system: { weaponClass: "melee" }, parent: ultraMarine });
  gladius.name = "Силовой Гладиус";
  assert.equal(resolveHudWeaponIcon(gladius), `${HUD_ICON_DIR}/skins/ultramarines/wpn-chainsword.webp`);
  const ultraShield = makeMockItem({ type: "forcefield", system: { ratingMax: 45 }, parent: ultraMarine });
  assert.equal(resolveHudArmorIcon(ultraShield), `${HUD_ICON_DIR}/skins/ultramarines/arm-shield.webp`);
});

test("all 71 unique weapon models, Custodes Auramite armor, 8 Psy, 8 Tech & 16 Gear icons exist on disk and resolve cleanly", () => {
  const hudRoot = path.join(ROOT_DIR, "assets", "rogue-trader", "hud-icons");
  const uniqueDir = path.join(hudRoot, "unique");
  assert.equal(UNIQUE_WEAPON_SLOTS.length, 71);
  assert.equal(new Set(UNIQUE_WEAPON_SLOTS).size, 71);

  for (const slot of [...UNIQUE_WEAPON_SLOTS, ...UNIQUE_ARMOR_SLOTS]) {
    const p = path.join(uniqueDir, `${slot}.webp`);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing unique model: ${p}`);
  }
  for (const slot of PSY_ICON_SLOTS) {
    const p = path.join(hudRoot, "psy", `${slot}.webp`);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing psy icon: ${p}`);
  }
  for (const slot of TECH_ICON_SLOTS) {
    const p = path.join(hudRoot, "tech", `${slot}.webp`);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing tech icon: ${p}`);
  }
  for (const slot of GEAR_ICON_SLOTS) {
    const p = path.join(hudRoot, "gear", `${slot}.webp`);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 500, `missing gear icon: ${p}`);
  }

  // Canonical test matrix covering ALL 71 unique weapon slots 1-to-1
  const sampleWeapons = [
    ["unq-guardian-spear",       "Копьё Стража", {}],
    ["unq-sentinel-blade",       "Клинок Часового", {}],
    ["unq-castellan-axe",        "Топор Кастеляна", {}],
    ["unq-praesidium-shield",    "Щит Претория", { shieldAP: 6 }],
    ["unq-misericordia",         "Мизерикордия / Misericordia", {}],
    ["unq-executioner-greatblade", "Клинок Палача", {}],
    ["unq-black-sword",          "Black Sword / Чёрный Меч", {}],
    ["unq-simulacrum",           "Simulacrum Imperialis / Симулякрум Империалис", {}],
    ["unq-nemesis-sword",        "Немезис Двуручный Меч", {}],
    ["unq-nemesis-halberd",      "Немезис Алебарда", {}],
    ["unq-nemesis-hammer",       "Немезис Двуручный Молот Демонов", {}],
    ["unq-nemesis-flail",        "Немезис Кистень", {}],
    ["unq-nemesis-dreadfist",    "Роковой Кулак Немезис", {}],
    ["unq-psycannon",            "Тяжёлая Псипушка", {}],
    ["unq-psylencer",            "Псиглушитель Гатлинга", {}],
    ["unq-incinerator",          "Тяжёлый Сжигатель", {}],
    ["unq-exitus-rifle",         "Винтовка Экзитус", {}],
    ["unq-exitus-pistol",        "Пистолет Экзитус", {}],
    ["unq-ctan-phase-blade",     "Фазовый Нож К'Тан", {}],
    ["unq-neural-shredder",      "Нейральный Шредер", {}],
    ["unq-animus-speculum",      "Арканный Глаз (Анимус Спекулюм)", {}],
    ["unq-digital-ring",         "Пальцевый Лазер", {}],
    ["unq-webber",               "Паутинник", {}],
    ["unq-needler",              "Игловинтовка", {}],
    ["unq-chainglaive",          "Нострамская Пилоглефа", {}],
    ["unq-nl-relic-claw",        "Коготь Последней Ночи", {}],
    ["unq-flayer-cleaver",       "Тесак Мясника", {}],
    ["unq-sonic-blaster",        "Бластмастер [Альт]", {}],
    ["unq-manreaper",            "Жнец Людей", {}],
    ["unq-hellblade",            "Адский Клинок", {}],
    ["unq-black-mace",           "Чёрная Булава", {}],
    ["unq-athame",               "Жертвенный Атам", {}],
    ["unq-volkite",              "Волькитовая Кулеврина", {}],
    ["unq-grav-weapon",          "Гравган", {}],
    ["unq-arquebus",             "Трансурановая Аркебуза", {}],
    ["unq-arc-weapon",           "Дуговая Винтовка", {}],
    ["unq-phosphor",             "Фосфорный Бласт Карабин", {}],
    ["unq-conversion-beamer",    "Конверсионный Излучатель", {}],
    ["unq-transonic",            "Трансзвуковая Бритва", {}],
    ["unq-men-of-iron",          "Болтер Железных Людей", {}],
    ["unq-singing-spear",        "Поющий Двуручный Меч", {}],
    ["unq-diresword",            "Зловещий Меч", {}],
    ["unq-aeldari-executioner",  "Палач", {}],
    ["unq-firepike",             "Огненная Пика", {}],
    ["unq-deathspinner",         "Смертопряд", {}],
    ["unq-prism-rifle",          "Призменный Бластер", {}],
    ["unq-reaper-launcher",      "Ракетница Бури", {}],
    ["unq-kurnous-bow",          "Лук Курноуса (Экзодиты)", {}],
    ["unq-harlequin-kiss",       "Поцелуй Арлекина", {}],
    ["unq-harlequin-embrace",    "Объятие Арлекина", {}],
    ["unq-cegorach-rose",        "Роза Цегораха", {}],
    ["unq-shrieker-cannon",      "Сюрикенная Пушка Шута Смерти (Крикун)", {}],
    ["unq-huskblade",            "Клинок Обдиратель", {}],
    ["unq-haemonculus-scissor",  "Рука-Ножницы", {}],
    ["unq-ossefactor",           "Оссефактор", {}],
    ["unq-obsidian-orb",         "Обсидиановая Сфера", {}],
    ["unq-tau-pulse",            "Импульсная Винтовка (Тау)", {}],
    ["unq-deathwatch-shotgun",   "L. Deathwatch Shotgun / Дробовик Караула Смерти", {}],
    ["unq-grav-hammer",          "Гравитонный Таран", {}],
    ["unq-servo-arm",            "Серво-Рука", {}],
    ["unq-frost-weapon",         "Морозный Осколок", {}],
    ["unq-vortex-grenade",       "Вихревая Граната", {}],
    ["unq-demon-sword",          "Клинок Безумия", { weaponClass: "melee", demonWeapon: { enabled: true, god: "tzeentch" } }],
    ["unq-demon-gun",            "Пушка Душ", { weaponClass: "heavy", demonWeapon: { enabled: true, god: "undivided" } }],
    ["unq-crozius",              "Крозиус Арканум", {}],
    ["unq-balistus",             "Наручный Гранатомёт «Баллистус»", {}],
    ["unq-vratine-bolter",       "Вратинский Болтер", {}],
    ["unq-brute-shield",         "Brute Shield / Щит Громилы", { shieldAP: 5 }],
    ["unq-plague-blade",         "Чумной Меч", {}],
    ["unq-staff-of-change",      "Посох Перемен", {}],
    ["unq-dark-lance",           "Тёмное Копьё", {}]
  ];

  const covered = new Set();
  for (const [expectedSlot, name, sys] of sampleWeapons) {
    const it = makeMockItem({ type: "weapon", system: sys });
    it.name = name;
    assert.equal(resolveUniqueWeaponSlot(it), expectedSlot, `"${name}" should resolve to ${expectedSlot}`);
    assert.equal(resolveHudWeaponIcon(it), `${HUD_ICON_DIR}/unique/${expectedSlot}.webp`);
    assert.equal(resolveSheetItemIcon(it), `${HUD_ICON_DIR}/unique/${expectedSlot}.webp`);
    assert.equal(it.name, name, "weapon name must never be mutated");
    covered.add(expectedSlot);
  }
  assert.equal(covered.size, 71, "all 71 unique weapon slots must be covered by sampleWeapons");

  // Custodes Auramite armor + Compendium folderHint skinning (e.g. Aeldari shields in Книга Аэльдари · Азуриане)
  assert.equal(resolveSheetItemIcon({ type: "armor", name: "Броня Аурамита", img: "systems/warhammer-dbc/assets/item-icons/armor.svg", system: { armorType: "power" } }), `${HUD_ICON_DIR}/unique/unq-auramite-armor.webp`);
  assert.equal(
    resolveSheetItemIcon({ type: "forcefield", name: "Celestial Shield / Небесный Щит", img: "systems/warhammer-dbc/assets/item-icons/forcefield.svg" }, { folderHint: "Книга Аэльдари · Азуриане" }),
    `${HUD_ICON_DIR}/skins/aeldari/arm-shield.webp`
  );

  // Psykana, Tech Miracles, and Iconic Gear resolvers
  assert.equal(resolvePsyIcon({ type: "psychicPower", name: "Огненный шар", img: "systems/warhammer-dbc/assets/item-icons/psy-pyromancy.svg" }), `${HUD_ICON_DIR}/psy/psy-pyromancy.webp`);
  assert.equal(resolvePsyIcon({ type: "navigatorPower", name: "Взгляд Навигатора", img: "systems/warhammer-dbc/assets/item-icons/navigatorpower.svg" }), `${HUD_ICON_DIR}/psy/psy-divination.webp`);
  assert.equal(resolveTechIcon({ type: "techPower", name: "Ноосферный щит", system: { discipline: "nootheurgy" } }), `${HUD_ICON_DIR}/tech/tech-nootheurgy.webp`);
  assert.equal(resolveTechIcon({ type: "techPower", name: "Скрапкод-проклятие", system: { subtype: "Скрапкод" } }), `${HUD_ICON_DIR}/tech/tech-scrapcode.webp`);
  assert.equal(resolveGearIcon({ type: "gear", name: "Vox-Bead / Вокс Бусина" }), `${HUD_ICON_DIR}/gear/gear-vox-bead.webp`);
  assert.equal(resolveGearIcon({ type: "gear", name: "Инквизиторская Розетта" }), `${HUD_ICON_DIR}/gear/gear-rosette.webp`);
  assert.equal(resolveGearIcon({ type: "gear", name: "Servo-skull / Сервочереп" }), `${HUD_ICON_DIR}/gear/gear-servoskull.webp`);
  assert.equal(resolveGearIcon({ type: "gear", name: "Spirit Stone / Камень Душ" }), `${HUD_ICON_DIR}/gear/gear-spirit-stone.webp`);
  assert.equal(resolveGearIcon({ type: "gear", name: "Шлем Ужаса" }), `${HUD_ICON_DIR}/gear/gear-nl-trophy.webp`);
  assert.equal(isStockSystemIcon("systems/warhammer-dbc/assets/item-icons/forcefield.svg"), true);
  assert.equal(isStockSystemIcon("worlds/campaign/my-custom-icon.webp"), false);

  // No false positives on ordinary Imperial weapons
  assert.equal(resolveUniqueWeaponSlot({ name: "Болтер Годвина", system: { weaponClass: "basic" } }), "");
  assert.equal(resolveUniqueWeaponSlot({ name: "Плазменный Сжигатель", system: { weaponClass: "basic" } }), "");
  assert.equal(resolveUniqueWeaponSlot({ name: "Цепной топор", system: { weaponClass: "melee" } }), "");
});

test("unique, relic, xenos, Mechanicus, Night Lords & Daemon weapons auto-resolve authentic skins, unique models & GM overrides", () => {
  const coldTrader = makeMockActor({ name: "Холодный Торговец", system: { alignment: "loyalist", race: "human" } });

  // Active Daemon Weapon adopts bound Chaos God's sheet skin AND unique living daemon model
  const daemonBlade = makeMockItem({
    type: "weapon",
    system: { weaponClass: "melee", demonWeapon: { enabled: true, god: "tzeentch" } },
    parent: coldTrader
  });
  daemonBlade.name = "Клинок Безумия";
  assert.equal(resolveUniqueWeaponSkin(daemonBlade, { owned: true }), "tzeentch");
  assert.equal(resolveHudWeaponIcon(daemonBlade), `${HUD_ICON_DIR}/unique/unq-demon-sword.webp`);
  assert.equal(daemonBlade.name, "Клинок Безумия");

  const daemonBolter = makeMockItem({
    type: "weapon",
    system: { weaponClass: "basic", demonWeapon: { enabled: true, god: "khorne" } },
    parent: coldTrader
  });
  daemonBolter.name = "Проклятый Болтер";
  assert.equal(resolveUniqueWeaponSkin(daemonBolter, { owned: true }), "khorne");
  assert.equal(resolveHudWeaponIcon(daemonBolter), `${HUD_ICON_DIR}/unique/unq-demon-gun.webp`);

  // Named relics & exotic faction weapons keep their authentic origin sheet skin & dedicated unique model
  const cases = [
    ["Нострамская Пилоглефа", "melee", "exotic", "nightlords", `${HUD_ICON_DIR}/unique/unq-chainglaive.webp`],
    ["Коготь Последней Ночи", "melee", "exotic", "nightlords", `${HUD_ICON_DIR}/unique/unq-nl-relic-claw.webp`],
    ["Жнец Людей", "melee", "exotic", "nurgle", `${HUD_ICON_DIR}/unique/unq-manreaper.webp`],
    ["Бластмастер [Альт]", "basic", "exotic", "slaanesh", `${HUD_ICON_DIR}/unique/unq-sonic-blaster.webp`],
    ["Адский Клинок", "melee", "exotic", "khorne", `${HUD_ICON_DIR}/unique/unq-hellblade.webp`],
    ["Посох Перемен", "melee", "psychic", "tzeentch", `${HUD_ICON_DIR}/unique/unq-staff-of-change.webp`],
    ["Жертвенный Атам", "melee", "exotic", "undivided", `${HUD_ICON_DIR}/unique/unq-athame.webp`],
    ["Волькитовая Кулеврина", "heavy", "laser", "mechanicus", `${HUD_ICON_DIR}/unique/unq-volkite.webp`],
    ["Трансзвуковая Бритва", "melee", "exotic", "mechanicus", `${HUD_ICON_DIR}/unique/unq-transonic.webp`],
    ["Гравитонный Таран", "melee", "exotic", "mechanicus", `${HUD_ICON_DIR}/unique/unq-grav-hammer.webp`],
    ["Поцелуй Арлекина", "melee", "exotic", "aeldari", `${HUD_ICON_DIR}/unique/unq-harlequin-kiss.webp`],
    ["Огненная Пика", "basic", "fusion", "aeldari", `${HUD_ICON_DIR}/unique/unq-firepike.webp`],
    ["Лук Курноуса (Экзодиты)", "basic", "exotic", "aeldari", `${HUD_ICON_DIR}/unique/unq-kurnous-bow.webp`],
    ["Паучий Укус", "melee", "power", "aeldari", `${HUD_ICON_DIR}/skins/aeldari/wpn-knife.webp`],
    ["Клинок Обдиратель", "melee", "power", "drukhari", `${HUD_ICON_DIR}/unique/unq-huskblade.webp`],
    ["Оссефактор", "heavy", "exotic", "drukhari", `${HUD_ICON_DIR}/unique/unq-ossefactor.webp`],
    ["Обсидиановая Сфера", "heavy", "exotic", "drukhari", `${HUD_ICON_DIR}/unique/unq-obsidian-orb.webp`],
    ["Black Sword / Чёрный Меч", "melee", "power", "imperialfists", `${HUD_ICON_DIR}/unique/unq-black-sword.webp`],
    ["Морозный Осколок", "melee", "exotic", "spacewolves", `${HUD_ICON_DIR}/unique/unq-frost-weapon.webp`]
  ];

  for (const [name, weaponClass, weaponType, expectedSkin, expectedIcon] of cases) {
    const it = makeMockItem({ type: "weapon", system: { weaponClass, weaponType }, parent: coldTrader });
    it.name = name;
    assert.equal(resolveUniqueWeaponSkin(it, { owned: true }), expectedSkin, `Unique weapon "${name}" sheet skin mismatch`);
    assert.equal(resolveHudWeaponIcon(it), expectedIcon, `Unique weapon "${name}" icon mismatch`);
    assert.equal(it.name, name);
  }

  // GM manual skin override cleanly takes precedence over unique model when GM explicitly reskins an item
  const gmCorruptedSpear = makeMockItem({
    type: "weapon",
    system: { weaponClass: "melee", weaponType: "exotic" },
    parent: coldTrader,
    skinFlag: "khorne"
  });
  gmCorruptedSpear.name = "Копьё Стража";
  assert.equal(resolveHudWeaponIcon(gmCorruptedSpear), `${HUD_ICON_DIR}/skins/khorne/wpn-axe.webp`);

  // Unowned Custodes / Grey Knights / Assassinorum relics auto-resolve to loyalist sheet skin + dedicated unique model
  const spear = makeMockItem({ type: "weapon", system: { weaponClass: "melee", weaponType: "exotic" } });
  spear.name = "Копьё Стража";
  assert.equal(resolveAutoItemSkin(spear), "loyalist");
  assert.equal(resolveHudWeaponIcon(spear), `${HUD_ICON_DIR}/unique/unq-guardian-spear.webp`);

  const dart = makeMockItem({ type: "weapon", system: { weaponClass: "pistol", weaponType: "exotic" } });
  dart.name = "Дротикомёт Вененум / Venenum Dartcaster";
  assert.equal(resolveWeaponIconSlot(dart), "pistol");
  assert.equal(resolveHudWeaponIcon(dart), `${HUD_ICON_DIR}/unique/unq-needler.webp`);

  const praesidium = makeMockItem({ type: "weapon", system: { weaponClass: "melee", shieldAP: 6 } });
  praesidium.name = "Президиум Протектива";
  assert.equal(resolveSheetItemIcon(praesidium), `${HUD_ICON_DIR}/unique/unq-praesidium-shield.webp`);
});
