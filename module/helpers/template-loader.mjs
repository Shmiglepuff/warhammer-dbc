// module/helpers/template-loader.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Двухуровневая предзагрузка Handlebars-партиалов (оптимизация под Radmin VPN):
//   • HOT_TEMPLATES (персонаж + HUD + партиалы корабля и техники) грузятся на
//     init — листы актёров и HUD открываются мгновенно без ошибок missing partial.
//   • DEFERRED_TEMPLATES (редкие вкладки и партиалы предметов + их под-партиалы)
//     подгружаются по запросу (ensureItemPartTemplate / ensureActorTabTemplate /
//     ensureTemplates) или малыми пачками в простое после ready.
// ═══════════════════════════════════════════════════════════════════════════

const BASE = "systems/warhammer-dbc/templates";

export const CHARACTER_TEMPLATES = Object.freeze([
  `${BASE}/actor/parts/header.hbs`,
  `${BASE}/actor/parts/setup-welcome.hbs`,
  `${BASE}/actor/parts/infamy-strip.hbs`,
  `${BASE}/actor/parts/tab-stats.hbs`,
  `${BASE}/actor/parts/tab-combat.hbs`,
  `${BASE}/actor/parts/combat-weapon-card.hbs`,
  `${BASE}/actor/parts/loyal-engine-card.hbs`,
  `${BASE}/actor/parts/tab-abilities.hbs`,
  `${BASE}/actor/parts/tab-psy.hbs`,
  `${BASE}/actor/parts/tab-gear.hbs`,
  `${BASE}/actor/parts/tab-advance.hbs`,
  `${BASE}/actor/parts/tab-notes.hbs`,
  `${BASE}/actor/parts/tab-effects.hbs`
]);

export const SHIP_TEMPLATES = Object.freeze([
  `${BASE}/actor/ship/header.hbs`,
  `${BASE}/actor/ship/tab-bridge.hbs`,
  `${BASE}/actor/ship/tab-combat.hbs`,
  `${BASE}/actor/ship/tab-shipyard.hbs`,
  `${BASE}/actor/ship/tab-hangar.hbs`,
  `${BASE}/actor/ship/tab-apothecarion.hbs`,
  `${BASE}/actor/ship/apothecarion/sub-vault.hbs`,
  `${BASE}/actor/ship/apothecarion/sub-ascension.hbs`,
  `${BASE}/actor/ship/apothecarion/sub-surgery.hbs`,
  `${BASE}/actor/ship/tab-crew.hbs`,
  `${BASE}/actor/ship/tab-cargo.hbs`,
  `${BASE}/actor/ship/tab-notes.hbs`
]);

export const VEHICLE_TEMPLATES = Object.freeze([
  `${BASE}/actor/vehicle/header.hbs`,
  `${BASE}/actor/vehicle/tab-overview.hbs`,
  `${BASE}/actor/vehicle/tab-combat.hbs`,
  `${BASE}/actor/vehicle/tab-crew.hbs`,
  `${BASE}/actor/vehicle/tab-damage.hbs`,
  `${BASE}/actor/vehicle/tab-notes.hbs`
]);

export const HOT_TEMPLATES = Object.freeze([
  ...CHARACTER_TEMPLATES,
  `${BASE}/actor/parts/stats-buffs-strip.hbs`,
  `${BASE}/apps/hud.hbs`
]);

export const RARE_ACTOR_TABS = Object.freeze({
  retinue:     `${BASE}/actor/parts/tab-retinue.hbs`,
  cogitator:   `${BASE}/actor/parts/tab-cogitator.hbs`,
  faith:       `${BASE}/actor/parts/tab-faith.hbs`,
  tech:        `${BASE}/actor/parts/tab-tech.hbs`,
  cryptek:     `${BASE}/actor/parts/tab-cryptek.hbs`,
  nav:         `${BASE}/actor/parts/tab-nav.hbs`,
  possession:  `${BASE}/actor/parts/tab-possession.hbs`,
  haemonculus: `${BASE}/actor/parts/tab-haemonculus.hbs`,
  relations:   `${BASE}/actor/parts/tab-relations.hbs`
});

export const ACTOR_TAB_SUBTEMPLATES = Object.freeze({
  abilities: Object.freeze([
    `${BASE}/actor/parts/core-engine-card.hbs`,
    `${BASE}/actor/parts/elite-panel.hbs`
  ]),
  retinue: Object.freeze([
    `${BASE}/actor/parts/combat-minions.hbs`
  ]),
  gear: Object.freeze([
    `${BASE}/actor/parts/gear/weapons.hbs`,
    `${BASE}/actor/parts/gear/armor.hbs`,
    `${BASE}/actor/parts/gear/shields-consumables.hbs`,
    `${BASE}/actor/parts/gear/implants.hbs`
  ]),
  tech: Object.freeze([
    `${BASE}/actor/parts/tech/noosphere-bar.hbs`
  ]),
  effects: Object.freeze([
    `${BASE}/actor/parts/effects/vitals-strip.hbs`,
    `${BASE}/actor/parts/effects/sub-active-effects.hbs`,
    `${BASE}/actor/parts/effects/sub-drugs-diseases.hbs`,
    `${BASE}/actor/parts/effects/sub-mind-mut.hbs`
  ])
});

export const ITEM_PART_TEMPLATES = Object.freeze({
  weapon:          `${BASE}/item/parts/weapon.hbs`,
  weaponMod:       `${BASE}/item/parts/weapon.hbs`,
  ammo:            `${BASE}/item/parts/ammo.hbs`,
  armor:           `${BASE}/item/parts/armor.hbs`,
  armorMod:        `${BASE}/item/parts/armor.hbs`,
  forcefield:      `${BASE}/item/parts/shield.hbs`,
  drug:            `${BASE}/item/parts/drug.hbs`,
  gear:            `${BASE}/item/parts/gear.hbs`,
  tool:            `${BASE}/item/parts/gear.hbs`,
  cybernetic:      `${BASE}/item/parts/implant.hbs`,
  talent:          `${BASE}/item/parts/talent.hbs`,
  ability:         `${BASE}/item/parts/talent.hbs`,
  mutation:        `${BASE}/item/parts/talent.hbs`,
  mentalDisorder:  `${BASE}/item/parts/talent.hbs`,
  trait:           `${BASE}/item/parts/trait.hbs`,
  implant:         `${BASE}/item/parts/implant.hbs`,
  psychicPower:    `${BASE}/item/parts/psychic-power.hbs`,
  techPower:       `${BASE}/item/parts/tech-power.hbs`,
  navigatorPower:  `${BASE}/item/parts/navigator-power.hbs`,
  component:       `${BASE}/item/parts/component.hbs`,
  cargo:           `${BASE}/item/parts/cargo.hbs`,
  torpedo:         `${BASE}/item/parts/torpedo.hbs`,
  disease:         `${BASE}/item/parts/disease.hbs`,
  celestialBody:   `${BASE}/item/parts/celestial-body.hbs`,
  vehicleGear:     `${BASE}/item/parts/vehicle-gear.hbs`,
  vehicleTrait:    `${BASE}/item/parts/vehicle-trait.hbs`,
  smallCraft:      `${BASE}/item/parts/small-craft.hbs`
});

const ITEM_CYBER_TEMPLATE = `${BASE}/item/parts/shared/item-cyber.hbs`;
const ITEM_QCHOICE_TEMPLATE = `${BASE}/item/parts/shared/quality-choice.hbs`;

const WEAPON_SUBTEMPLATES = Object.freeze([
  `${BASE}/item/parts/weapon/weapon-base.hbs`,
  `${BASE}/item/parts/weapon/weapon-mod.hbs`,
  ITEM_QCHOICE_TEMPLATE,
  ITEM_CYBER_TEMPLATE
]);

const ARMOR_SUBTEMPLATES = Object.freeze([
  `${BASE}/item/parts/armor/armor-base.hbs`,
  `${BASE}/item/parts/armor/armor-pa-history.hbs`,
  `${BASE}/item/parts/armor/armor-mod.hbs`,
  ITEM_CYBER_TEMPLATE
]);

const PSY_SUBTEMPLATES = Object.freeze([
  `${BASE}/item/parts/psy/presets-core.hbs`,
  `${BASE}/item/parts/psy/targeting-sustain.hbs`,
  `${BASE}/item/parts/psy/damage-profiles.hbs`,
  `${BASE}/item/parts/psy/effects-conditions.hbs`,
  `${BASE}/item/parts/psy/variants-adv.hbs`
]);

const TECH_SUBTEMPLATES = Object.freeze([
  `${BASE}/item/parts/tech/presets-core.hbs`,
  `${BASE}/item/parts/tech/targeting-sustain.hbs`,
  `${BASE}/item/parts/tech/damage-profiles.hbs`,
  `${BASE}/item/parts/tech/effects-conditions.hbs`,
  `${BASE}/item/parts/tech/variants-adv.hbs`
]);

const DRUG_SUBTEMPLATES = Object.freeze([
  `${BASE}/item/parts/drug/drug-core.hbs`,
  `${BASE}/item/parts/drug/drug-aftereffect.hbs`,
  `${BASE}/item/parts/drug/drug-effects.hbs`,
  `${BASE}/item/parts/drug/drug-poison-addiction.hbs`,
  `${BASE}/item/parts/shared/condition-select-options.hbs`
]);

const AMMO_SUBTEMPLATES = Object.freeze([
  `${BASE}/item/parts/ammo/weapon-types.hbs`,
  `${BASE}/item/parts/ammo/modifiers.hbs`,
  `${BASE}/item/parts/ammo/props-conds.hbs`
]);

const GEAR_SUBTEMPLATES = Object.freeze([
  `${BASE}/item/parts/shared/gear-automation.hbs`,
  ITEM_QCHOICE_TEMPLATE,
  ITEM_CYBER_TEMPLATE
]);

const IMPLANT_SUBTEMPLATES = Object.freeze([
  ITEM_QCHOICE_TEMPLATE,
  ITEM_CYBER_TEMPLATE
]);

const CYBER_ONLY_SUBTEMPLATES = Object.freeze([
  ITEM_CYBER_TEMPLATE
]);

export const ITEM_PART_SUBTEMPLATES = Object.freeze({
  weapon:       WEAPON_SUBTEMPLATES,
  weaponMod:    WEAPON_SUBTEMPLATES,
  ammo:         AMMO_SUBTEMPLATES,
  armor:        ARMOR_SUBTEMPLATES,
  armorMod:     ARMOR_SUBTEMPLATES,
  forcefield:   CYBER_ONLY_SUBTEMPLATES,
  implant:      IMPLANT_SUBTEMPLATES,
  cybernetic:   IMPLANT_SUBTEMPLATES,
  vehicleGear:  CYBER_ONLY_SUBTEMPLATES,
  psychicPower: PSY_SUBTEMPLATES,
  techPower:    TECH_SUBTEMPLATES,
  drug:         DRUG_SUBTEMPLATES,
  gear:         GEAR_SUBTEMPLATES,
  tool:         GEAR_SUBTEMPLATES
});

export const SURGEON_SLOT_TEMPLATE             = `${BASE}/apps/surgeon-slot.hbs`;
export const NEXUS_CARD_TEMPLATE               = `${BASE}/apps/nexus-card.hbs`;
export const NEXUS_SHIP_MAP_TEMPLATE           = `${BASE}/apps/nexus-ship-map.hbs`;
export const NEXUS_SHIP_MAP_INSPECTOR_TEMPLATE = `${BASE}/apps/nexus-ship-map-inspector.hbs`;

export const VEIL_SUBTEMPLATES = Object.freeze([
  `${BASE}/apps/veil/tab-veil.hbs`,
  `${BASE}/apps/veil/tab-rituals.hbs`,
  `${BASE}/apps/veil/tab-nav.hbs`,
  `${BASE}/apps/veil/tab-tarot.hbs`,
  `${BASE}/apps/veil/tab-defile.hbs`
]);

export const COMMAND_SUBTEMPLATES = Object.freeze([
  `${BASE}/apps/command/tab-orders.hbs`,
  `${BASE}/apps/command/tab-squad.hbs`,
  `${BASE}/apps/command/tab-rules.hbs`
]);

export const CRAFT_SUBTEMPLATES = Object.freeze([
  `${BASE}/apps/craft/panel-core-craft.hbs`,
  `${BASE}/apps/craft/panel-bio.hbs`
]);

export const TRADE_SUBTEMPLATES = Object.freeze([
  `${BASE}/apps/trade/pan-deals-rail.hbs`,
  `${BASE}/apps/trade/pan-offer-wallet.hbs`,
  `${BASE}/apps/trade/pan-want-currency.hbs`,
  `${BASE}/apps/trade/tab-contracts.hbs`,
  `${BASE}/apps/trade/tab-markets.hbs`,
  `${BASE}/apps/trade/tab-codex.hbs`
]);

export const DEFERRED_TEMPLATES = Object.freeze([
  ...new Set([
    ...SHIP_TEMPLATES,
    ...VEHICLE_TEMPLATES,
    ...Object.values(RARE_ACTOR_TABS),
    ...Object.values(ACTOR_TAB_SUBTEMPLATES).flat(),
    ...Object.values(ITEM_PART_TEMPLATES),
    ...Object.values(ITEM_PART_SUBTEMPLATES).flat(),
    SURGEON_SLOT_TEMPLATE,
    NEXUS_CARD_TEMPLATE,
    NEXUS_SHIP_MAP_TEMPLATE,
    NEXUS_SHIP_MAP_INSPECTOR_TEMPLATE,
    ...VEIL_SUBTEMPLATES,
    ...COMMAND_SUBTEMPLATES,
    ...CRAFT_SUBTEMPLATES,
    ...TRADE_SUBTEMPLATES
  ])
]);

const _loaded = new Set();
const _inflight = new Map();

function loadFn() {
  return globalThis.foundry?.applications?.handlebars?.loadTemplates || globalThis.loadTemplates;
}

/** Идемпотентно загрузить указанные шаблоны (дедупликация параллельных запросов). */
export function ensureTemplates(paths = []) {
  const fn = loadFn();
  if (typeof fn !== "function") return Promise.resolve();
  const missing = [];
  const waits = [];
  for (const p of paths) {
    if (!p || _loaded.has(p)) continue;
    const cur = _inflight.get(p);
    if (cur) { waits.push(cur); continue; }
    missing.push(p);
  }
  if (missing.length) {
    const batch = Promise.resolve(fn(missing))
      .then(() => { for (const p of missing) { _loaded.add(p); _inflight.delete(p); } })
      .catch(err => { for (const p of missing) _inflight.delete(p); throw err; });
    for (const p of missing) _inflight.set(p, batch);
    waits.push(batch);
  }
  return waits.length ? Promise.all(waits) : Promise.resolve();
}

export function ensureItemPartTemplate(type) {
  const tpl  = ITEM_PART_TEMPLATES[type];
  const subs = ITEM_PART_SUBTEMPLATES[type] || [];
  const all  = tpl ? [tpl, ...subs] : [...subs];
  return all.length ? ensureTemplates(all) : Promise.resolve();
}

export function ensureCharacterCoreTemplates() {
  return ensureTemplates([...HOT_TEMPLATES, ...ACTOR_TAB_SUBTEMPLATES.abilities]);
}

export function ensureActorTabTemplate(tab) {
  const tpl  = RARE_ACTOR_TABS[tab];
  const subs = ACTOR_TAB_SUBTEMPLATES[tab] || [];
  const all  = tpl ? [tpl, ...subs] : [...subs];
  return all.length ? ensureTemplates(all) : Promise.resolve();
}

export function ensureShipTemplates() {
  return ensureTemplates(SHIP_TEMPLATES);
}

export function ensureVehicleTemplates() {
  return ensureTemplates(VEHICLE_TEMPLATES);
}

/** Лёгкий фоновый прогрев (только частые подшаблоны листа персонажа; корабли/техника/предметы/окна грузятся строго при открытии). */
export const WARMUP_TEMPLATES = Object.freeze([
  ...ACTOR_TAB_SUBTEMPLATES.abilities,
  ...ACTOR_TAB_SUBTEMPLATES.retinue,
  ...ACTOR_TAB_SUBTEMPLATES.gear,
  ...ACTOR_TAB_SUBTEMPLATES.effects
]);

/** Плавный фоновый прогрев базовых под-партиалов листа персонажа в простое (не нагружает Radmin VPN лишними 82 шаблонами). */
export function scheduleDeferredTemplateWarmup(batchSize = 4, initialDelayMs = 3000) {
  const queue = WARMUP_TEMPLATES.filter(p => !_loaded.has(p));
  if (!queue.length) return;
  const rIC = globalThis.requestIdleCallback || (cb => setTimeout(cb, 250));
  const step = () => {
    const next = [];
    while (queue.length && next.length < batchSize) {
      const p = queue.shift();
      if (!_loaded.has(p) && !_inflight.has(p)) next.push(p);
    }
    if (!next.length) return;
    ensureTemplates(next).catch(err => console.warn("Warhammer DBC | deferred template warmup:", err)).finally(() => {
      if (queue.length) setTimeout(() => rIC(step, { timeout: 2000 }), 450);
    });
  };
  setTimeout(() => rIC(step, { timeout: 2500 }), initialDelayMs);
}
