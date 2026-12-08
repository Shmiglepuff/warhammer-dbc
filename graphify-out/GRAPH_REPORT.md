# Graph Report - warhammer-dbc  (2026-12-08)

## Corpus Check
- 520 files · ~2,016,310 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 237 file(s) not represented in the graph (top: .woff2 78, .hbs 60, (none) 51)

## Summary
- 5644 nodes · 17671 edges · 194 communities (186 shown, 8 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 241 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b7058e98`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- houserule-daemon-shells.mjs
- context-combat.mjs
- protectorate-engine.mjs
- cogitator-gen.mjs
- elite-view.mjs
- actor-sheet.mjs
- esc
- saint.mjs
- combat/command.mjs
- craft.mjs
- sector-system.mjs
- constants/ship.mjs
- gear-grant.mjs
- apps/chargen.mjs
- helpers/powers.mjs
- RaceLegionCreationMixin
- step-origin-align.mjs
- apps/veil.mjs
- combat/vehicle.mjs
- library.mjs
- auto-combat.mjs
- ship-quality.mjs
- damage.mjs
- battle-hq.mjs
- ._onClick
- vehicle/context.mjs
- power-armour-history.mjs
- characteristics.mjs
- aeldari-path-engine.mjs
- tracker.mjs
- WarhammerShipSheet
- core/utils.mjs
- aeldari-path-engine.mjs
- pickers.mjs
- packDocs
- ship-sheet.mjs
- saint.mjs
- ship-tokens.mjs
- wire
- apps/veil.mjs
- auto-combat.mjs
- item-sheet.mjs
- legacy-sheet.mjs
- NativeDomList
- world-sync.mjs
- common.mjs
- inspSystem
- necro-hack.mjs
- craft.mjs
- VeilMystic
- name-gen.mjs
- step-aspirations.mjs
- systems-overview.mjs
- systems-overview.mjs
- demon-prince-sheet.mjs
- inspector.mjs
- bestiary-engine.mjs
- craft-workshop.mjs
- skills-grant.mjs
- init.mjs
- gi
- automation/init.mjs
- shared.mjs
- forgeCatalog
- character.mjs
- elite-view.mjs
- libraries.mjs
- apps/environment.mjs
- state-storage.mjs
- implants.mjs
- context-ship-space.mjs
- sector-fleet.mjs
- CharGenTrainingPowersMixin
- bestiary-builders.mjs
- constants/environment.mjs
- rig-manager.mjs
- constants/veil.mjs
- bestiary-tyranids.mjs
- psychic-powers-library.mjs
- implants.mjs
- steps
- psy-effects.mjs
- imperialEntries
- ship-hud.mjs
- weapon-prop-effects.mjs
- throne.mjs
- elite-archetypes.mjs
- abilities.mjs
- infamy-points.mjs
- escHtml
- tarot.mjs
- core/utils.mjs
- reaction-tracker.mjs
- constants/items.mjs
- fate.mjs
- forgeCatalog
- guide.mjs
- advance.mjs
- elite.mjs
- tech-powers-library.mjs
- ._base
- minion-manager.mjs
- talent-mechanics.mjs
- render.mjs
- WarhammerStarSystemSheet
- tech-powers-library.mjs
- gi.mjs
- journal-import.mjs
- index.mjs
- twilight-hook-npcs.mjs
- psy-constructor.mjs
- app.mjs
- CharGenOriginAlignMixin
- bestiary-expanded-xenos.mjs
- bestiary-nurgle.mjs
- dice-tray.mjs
- damage.mjs
- imperial-arsenal.mjs
- organize.mjs
- header-chrome.mjs
- boot/init.mjs
- vehicle-sheet.mjs
- bestiary-tyranids.mjs
- scroll-keeper.mjs
- bestiary-gsc.mjs
- preset-silence-reach.mjs
- bestiary-expanded-galaxy.mjs
- map-render.mjs
- CharGenStateDraftMixin
- boot/init.mjs
- themes.mjs
- intoxication.mjs
- possession.mjs
- engine.mjs
- .getData
- houserules.mjs
- buildImplantsSvg
- bioscan.mjs
- template-loader.mjs
- make_scan.py
- esc
- reqSkillLabel
- shield.mjs
- generateSystem
- psy.mjs
- nightlords-data.mjs
- drugs-body.mjs
- cogitator-audio.mjs
- CogitatorConsole
- sector-drawer.mjs
- _at
- WhDialog
- ._projectVM
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- listeners-rules.mjs
- CharGenGearDossierMixin
- context-ship-space.mjs
- CogitatorManager
- vehicle-hud.mjs
- PF
- drukhari-factions.mjs
- PickerMixin
- CharGenEventsComboMixin
- CharGenCharsAptitudesMixin
- P
- ship/context.mjs
- perf.mjs
- archetype-art.mjs
- ritual-presets.mjs
- hud.mjs
- render
- elite-become.mjs
- damage.mjs
- fire-dialog.mjs
- prepareVehicleContext
- scaleBestiaryRecord
- techIcon
- item-icons.mjs
- ship-blueprint.mjs
- CraftWorkshop
- WarhammerSettingsApp
- ship-combat.mjs
- step-chars-aptitudes.mjs
- loyalists/boot.mjs
- token-variants.mjs
- packIndex
- colonizeUpdate
- elite-icons.mjs
- planCourse
- chaos-patron.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 557 edges
2. `applyChatMode()` - 150 edges
3. `chatMode()` - 141 edges
4. `evalTest()` - 86 edges
5. `buildAutomationApi()` - 75 edges
6. `wireSectorDrawer()` - 72 edges
7. `rollIcon()` - 66 edges
8. `testOpts()` - 65 edges
9. `VeilMystic` - 43 edges
10. `WhDialog` - 43 edges

## Surprising Connections (you probably didn't know these)
- `applyDamageToActor()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/damage.mjs → critical-tables.mjs
- `rollAttackDamages()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/attack/damage-roll.mjs → critical-tables.mjs
- `setCourse()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/editor-wire.mjs → module/apps/sector/geometry.mjs
- `wireSectorDrawer()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/editor-wire.mjs → module/apps/sector/geometry.mjs
- `handleSectorFleetSocket()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/systems-ctx.mjs → module/apps/sector/geometry.mjs

## Import Cycles
- None detected.

## Communities (194 total, 8 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.14
Nodes (31): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, charSectors(), closeAfter(), drawAnnularSector(), drawDashedArc() (+23 more)

### Community 1 - "houserule-daemon-shells.mjs"
Cohesion: 0.08
Nodes (26): BRASS_RUNES_RULE, clipParse(), DEF_GEAR_FX, dmgFormula(), dsParse(), dtParse(), DW(), F_KHORNE (+18 more)

### Community 2 - "context-combat.mjs"
Cohesion: 0.19
Nodes (12): ARMOR_MOD_GROUPS, ARMOR_PROPERTIES, WEAPON_MOD_GROUPS, SHIELD_NATURES, SHIELD_STATUS, SHIELD_TYPES, _ELDAR_SHIELDS, ELDAR_SHIELDS (+4 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.07
Nodes (88): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+80 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.04
Nodes (47): ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, CLIMATE_BY_ZONE, COLONIZERS (+39 more)

### Community 6 - "actor-sheet.mjs"
Cohesion: 0.06
Nodes (47): badgesOf(), BOOK_SHORT_LABELS, descriptionOf(), DISEASE_GOD_LABELS, DISEASE_SEV_LABELS, DISEASE_TYPE_LABELS, folderLabel(), itemDisplayName() (+39 more)

### Community 7 - "esc"
Cohesion: 0.05
Nodes (109): CommandConsole, openCommandConsole(), _diaryQueues, registerAutoCombat(), _applyCommandActorOp(), _applyCommandReq(), applyDetailedCommand(), canManageSquad() (+101 more)

### Community 8 - "saint.mjs"
Cohesion: 0.08
Nodes (44): abilityFor(), DEAD_MIGHT_ABILITIES, deadMightContext(), infamyContext(), infOf(), ipCard(), levelOf(), LOYAL_DESC (+36 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (77): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+69 more)

### Community 10 - "craft.mjs"
Cohesion: 0.08
Nodes (19): bankFor(), buildAvailableSkills(), computeCombined(), CRAFT_CATEGORIES, CRAFT_FLAT, CRAFT_GROUPS, CRAFT_MATERIALS, CRAFT_QUALITY (+11 more)

### Community 11 - "sector-system.mjs"
Cohesion: 0.08
Nodes (65): bodiesListHTML(), bodyDossierHTML(), bodyIcon(), bodyLook(), bodySize(), canComplete(), CLOUD_SPRITE, completeSystem() (+57 more)

### Community 12 - "constants/ship.mjs"
Cohesion: 0.10
Nodes (22): CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES, CREW_ACTION_CAP (+14 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.09
Nodes (33): rollLostChance(), GEAR_NAME_ALIASES, gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES, normalizeGearName(), _cache (+25 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.07
Nodes (58): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps(), applyFrenzyCore() (+50 more)

### Community 15 - "helpers/powers.mjs"
Cohesion: 0.13
Nodes (19): DISC_COLOR, PSY_ICON, PSY_TARGETED, TECH_COLOR, TECH_ICON, ASTRO_DISTANCES, ASTRO_DISTORTION, ASTRO_INTERFERENCE (+11 more)

### Community 16 - "RaceLegionCreationMixin"
Cohesion: 0.17
Nodes (3): RaceLegionCreationMixin, ruSkillString(), _splitTopLevelOr()

### Community 17 - "step-origin-align.mjs"
Cohesion: 0.07
Nodes (63): ALIGN_ART, ALIGNS, APT_MAX, APT_PRESETS, ARCH_ART, archByRace(), archetypesFor(), ELDAR_ARCH_RACES (+55 more)

### Community 18 - "apps/veil.mjs"
Cohesion: 0.06
Nodes (44): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), SIGIL_RUNES, _tarotSlots(), DEMON_INF_FORMULAS, DEMON_WEAPON_COMMON (+36 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (54): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+46 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (13): ADDON_LIB, BODY_DIRS, BODY_TYPES, CAT_COLORS, IMPLANT_KINDS, JOINTS, LIMB_BY_BODY, LIMB_OUTLINE (+5 more)

### Community 21 - "auto-combat.mjs"
Cohesion: 0.11
Nodes (42): autoResolveAttackMessage(), calcMaxAP(), calcMaxReactions(), chooseBestDefense(), computeRemainingHits(), extractAttackHits(), getCombatantForActor(), getTurnBudget() (+34 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (49): parseShipProps(), ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0 (+41 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (43): AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, classicRecord(), CULT_ROLES, CULTS, DRU_C (+35 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.12
Nodes (32): execSceneTeleport(), _inFlightTeleport, _nexusNotify(), openSceneNexus(), SceneNexus, ensureTwilightHookScenes(), defaultEnv(), addSceneToGroup() (+24 more)

### Community 25 - "._onClick"
Cohesion: 0.13
Nodes (16): currentVeilTotal(), currentScene(), readVeil(), veilContainerLabel(), VeilMystic, veilShift(), veilSigil(), writeVeil() (+8 more)

### Community 26 - "vehicle/context.mjs"
Cohesion: 0.10
Nodes (28): ARMOUR_SIDES, CHASSIS_MANOEUVRE_BONUS, CHASSIS_TYPES, CREW_ACTIONS, LOCATION_LABEL_TO_KEY, MOUNT_NOTES, REPAIR_CONDITIONS, REPAIR_PACE (+20 more)

### Community 27 - "power-armour-history.mjs"
Cohesion: 0.15
Nodes (36): powerArmourCohesionMod(), actorMatchesChaosGod(), ARMOUR_HISTORY_ALL, ARMOUR_HISTORY_BY_ID, ARMOUR_HISTORY_TABLE_ROLL, ARMOUR_HISTORY_TABLES, CHAOS_GOD_OPTIONS, createEmptyArmorHistoryEffects() (+28 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.06
Nodes (24): AELDARI_FULL_GEAR, CLONE_FIELD_TABLE, DRUKHARI_GEAR, SHADOW_FIELD, STUB_RULES, G(), _GEAR_LIBRARY, GEAR_LIBRARY (+16 more)

### Community 29 - "aeldari-path-engine.mjs"
Cohesion: 0.11
Nodes (29): FORBIDDEN_COR_X, LOST_CHANCE, PATH_BOOK, PATH_RULES, ANY_SPEC, EN_FLAT, EN_GROUP, gradeFacts() (+21 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (34): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, openEnvironment(), refreshEnvWidget(), _widgetHTML(), _wireEnvDrag() (+26 more)

### Community 31 - "WarhammerShipSheet"
Cohesion: 0.09
Nodes (59): getEngineDefsForActor(), registerHotbarMacros(), registerSceneControlButtons(), actorEffectsList(), addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), canEditActor() (+51 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.10
Nodes (63): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+55 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (41): feastOfFearActive(), applyNightOp(), hasTalent(), nightOp(), resValue(), setRes(), actorConsoles(), ALT (+33 more)

### Community 34 - "pickers.mjs"
Cohesion: 0.14
Nodes (30): ALIGN_LABEL, aptitudeCat(), CHAR_STEPS, charAptitudeSet(), DYNAMIC_APT_TALENTS, dynamicAptKind(), GOD_TO_VIRTUE, normName() (+22 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "ship-sheet.mjs"
Cohesion: 0.13
Nodes (15): SHIP_TYPES, ShipActionsCombatMixin, bindCrewCargoDefileListeners(), bindHangarListeners(), ShipHangarCraftMixin, bindOfficerEditListeners(), bindOfficerPublicListeners(), ShipOfficersMixin (+7 more)

### Community 37 - "saint.mjs"
Cohesion: 0.09
Nodes (57): nightSector(), actorEliteList(), calcEliteXpCost(), eliteMultiplier(), hasElite(), parseEliteBaseXp(), activeCon(), cid() (+49 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.13
Nodes (23): bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS, DEFAULT_TALENT_MOD, EXTRA_TALENT_MECH, extractBrutalChargeBonus(), hasAstartesOcculobe() (+15 more)

### Community 39 - "wire"
Cohesion: 0.40
Nodes (14): nightCard(), setNl(), baptize(), closeSentence(), DialogV2(), infDelta(), infName(), killTheLight() (+6 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.09
Nodes (58): AP_ZONES, armourRows(), baseFiltered(), browse(), byId(), catalog(), catalogView(), CHARS (+50 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.08
Nodes (35): DERIVED_ACTOR_PROVIDERS, registerDerivedActorProvider(), BOOK_KEY_ALIASES, BOOK_NAMES, BOOK_ROOTS, bookOf(), BOOKS, cleanEmpty() (+27 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.11
Nodes (33): buildBestiaryItems(), clearBestiaryPackCache(), clone(), createBestiaryActor(), createBestiaryHorde(), defaultSceneCenter(), _docIndex, estimateRecordSoak() (+25 more)

### Community 43 - "legacy-sheet.mjs"
Cohesion: 0.22
Nodes (15): ensureActorTabTemplate(), ensureItemPartTemplate(), wrapLegacyDom(), _api(), createWhAppBase(), _FallbackBase(), binaryCant(), decorateCogFrame() (+7 more)

### Community 44 - "NativeDomList"
Cohesion: 0.06
Nodes (6): _eventProxy(), _getRecords(), _matchesSelector(), NativeDomList, _normSelector(), _parseEvents()

### Community 45 - "world-sync.mjs"
Cohesion: 0.10
Nodes (40): isManagedImg(), NAVIGATOR_POWER_LIBRARY, DEF_FX, VEHICLE_TRAITS, formatEliteSummary(), ACTOR_SYNC_KEYS, addToBucket(), buildCanonicalCatalog() (+32 more)

### Community 46 - "common.mjs"
Cohesion: 0.19
Nodes (44): inferMechSlug(), registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder(), seedArsenalEquipment(), ICON_PACKS, registerNavigatorPowersSeeder(), seedArsenalPowers() (+36 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (18): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+10 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.11
Nodes (34): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), getDeterministicNoiseOffset(), getSharedAudioContext(), isAudioContextReady(), MIN_ATTACK_SEC, MIN_BURST_DUR_SEC (+26 more)

### Community 49 - "craft.mjs"
Cohesion: 0.05
Nodes (41): _twinLinkByName(), AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT (+33 more)

### Community 50 - "VeilMystic"
Cohesion: 0.11
Nodes (33): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+25 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.24
Nodes (30): card(), ch(), deltaLivingMetal(), DialogV2(), dropHacking(), finishBrokenProtocol(), guard(), hackSection() (+22 more)

### Community 52 - "step-aspirations.mjs"
Cohesion: 0.11
Nodes (21): CH, CharGenAspirationsMixin, EMPTY_ASP_FX, EMPTY_DIV_FX, EMPTY_SLOT(), fmtDelta(), TABLE_ICON, ASPIRATION_TABLES (+13 more)

### Community 53 - "systems-overview.mjs"
Cohesion: 0.13
Nodes (17): _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openSystemsOverview(), _populated(), RAW_KEYS, refreshSystemsOverview() (+9 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.14
Nodes (20): ASSET(), DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS, DP_GODS_MAP (+12 more)

### Community 55 - "demon-prince-sheet.mjs"
Cohesion: 0.14
Nodes (21): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS, BATTLE_TERRAINS_MAP (+13 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.21
Nodes (35): distScale(), fleetList(), chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview(), inspRegion() (+27 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.11
Nodes (23): SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, CATEGORY_BASE_SIZE, CATEGORY_ICON, CATEGORY_SIZE_EXCEPTIONS (+15 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (27): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+19 more)

### Community 59 - "skills-grant.mjs"
Cohesion: 0.23
Nodes (10): clean(), GRP, norm(), rankOf(), SK, SkillsGrantCreationMixin, splitSkillChoice(), STEP (+2 more)

### Community 60 - "init.mjs"
Cohesion: 0.22
Nodes (25): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), CORE_ELITE_ENGINES, createEliteEngineHubClass(), detectStageFromActorItems() (+17 more)

### Community 61 - "gi"
Cohesion: 0.20
Nodes (23): gi(), lightOf(), myActor(), nlData(), sceneState(), terrorOf(), terrorTier(), card() (+15 more)

### Community 62 - "automation/init.mjs"
Cohesion: 0.17
Nodes (27): addSceneControlTools(), buildHotbarMacroSpec(), buildWrappedApiCall(), canRunMacroForActor(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS, denyMacroPermission() (+19 more)

### Community 63 - "shared.mjs"
Cohesion: 0.11
Nodes (3): changeInfamy(), chaosPatronMeta(), WarhammerCharacterSheet

### Community 64 - "forgeCatalog"
Cohesion: 0.22
Nodes (18): ability(), aeldariEntries(), asVariant(), baseSystem(), CH(), commonEntries(), drukhariEntries(), forgeCatalog() (+10 more)

### Community 65 - "character.mjs"
Cohesion: 0.07
Nodes (32): AELDARI_BOOK_VEHICLES, AELDARI_BOOK_WEAPONS, AELDARI_FACTION_RULES, applyVehicleCatalogOverlay(), HR_DAEMON_SHELL_VEHICLES, FOLDER_FACTION, _VEHICLE_LIBRARY, VEHICLE_LIBRARY (+24 more)

### Community 66 - "elite-view.mjs"
Cohesion: 0.16
Nodes (22): hasChargenIcon(), eliteEmblemUrl(), eliteCharParts(), displayName(), eliteCard(), eliteCost(), eliteDossier(), eliteIconKey() (+14 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.20
Nodes (23): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+15 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.13
Nodes (27): ALL_GEAR_CATEGORIES, buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder(), docNameCandidates(), evaluateCandidateMatch() (+19 more)

### Community 69 - "state-storage.mjs"
Cohesion: 0.11
Nodes (62): ATLAS_KEYS, BASE_DIAG, blankAtlas(), buildNormalizedEnvelope(), clampSize(), clone(), createAtlasInEnvelope(), dedupeShipAcrossAtlases() (+54 more)

### Community 70 - "implants.mjs"
Cohesion: 0.07
Nodes (19): _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0, BIONICS, CYBERNETICS, FX0 (+11 more)

### Community 71 - "context-ship-space.mjs"
Cohesion: 0.13
Nodes (17): crossedThresholds(), DAEMON_SHIP_DP, findDistortion(), findSubmutation(), SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS, SUB_BATTLE_ARC, SUB_DRUGGED (+9 more)

### Community 72 - "sector-fleet.mjs"
Cohesion: 0.13
Nodes (27): auspexScanBody(), canCommand(), degrees(), executeCourse(), inaccurate(), MULT, navSkill(), orbitShip() (+19 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.10
Nodes (18): isAeldari(), AELDARI_WT_PRIORITY, CharGenTrainingPowersMixin, sortWeaponTrainingOpts(), faithEffect(), IMPERIAL_FAITH_TRADITIONS, groupSkillKeyOf(), miracleMetaByName() (+10 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.11
Nodes (22): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton() (+14 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.13
Nodes (16): _canEditActor(), openRigManager(), _resolveActor(), _rigIdOfLoc(), RigManager, _rigWinId(), wouldCreateCycle(), openRigManager() (+8 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.09
Nodes (35): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, isHandShield(), parseShieldZones(), shieldArmorByLocation(), shieldCoverageLabel() (+27 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.09
Nodes (21): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+13 more)

### Community 78 - "bestiary-tyranids.mjs"
Cohesion: 0.17
Nodes (7): {
  CH, SK, tr, ab, wp, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, HIVE_FLEETS, INSTINCT, LIVING_AMMO, TYRANID_DEFS, tyranidEntries()

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.14
Nodes (20): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE (+12 more)

### Community 80 - "implants.mjs"
Cohesion: 0.15
Nodes (3): dpGiftCost(), dpGiftsFor(), WarhammerDemonPrinceSheet

### Community 81 - "steps"
Cohesion: 0.07
Nodes (26): GH_TOKEN, REPO, TAG, tag, jobs, release, name, on (+18 more)

### Community 82 - "psy-effects.mjs"
Cohesion: 0.05
Nodes (68): _actorEffects(), _actorItems(), ALLOWED_PSY_KINDS, applyPsyEffectToActor(), buildPsyActionButtonsHtml(), buildPsyActiveEffectData(), buildPsySummaryChips(), CHAR_KEYS (+60 more)

### Community 83 - "imperialEntries"
Cohesion: 0.16
Nodes (22): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+14 more)

### Community 84 - "ship-hud.mjs"
Cohesion: 0.20
Nodes (29): shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit(), SHIP_TPL (+21 more)

### Community 85 - "weapon-prop-effects.mjs"
Cohesion: 0.11
Nodes (32): runWithoutAPSpend(), CONDITION_LEVEL_FIELD, clamp(), compactCard(), compactChatCards(), el(), hasControl(), kids() (+24 more)

### Community 86 - "throne.mjs"
Cohesion: 0.07
Nodes (30): ARCHETYPES, GOD_CLAIM_TEXT, GOD_TYRANNY, GUARD_REGIMENTS, LOYAL_MINDSETS, LOYALIST_ARCHETYPES, LOYALIST_ORIGINS, LOYALIST_PRAYERS_LIBRARY (+22 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.07
Nodes (28): ZAGONSHCHIK_ELITE, EXARCH_TALENTS_EXT, PATH_BOOK_EXT, PATHS_EXT, AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY (+20 more)

### Community 88 - "abilities.mjs"
Cohesion: 0.07
Nodes (49): condIconHTML(), CONDITION_ICONS, gearNameRu(), CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts() (+41 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.12
Nodes (12): _canEditActor(), ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, _resolveActor(), ruName() (+4 more)

### Community 90 - "escHtml"
Cohesion: 0.19
Nodes (16): CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, chargenIconUrl(), ICONS, PAINTERLY_MAP, CHAOS_ICONS, cogRing() (+8 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 92 - "core/utils.mjs"
Cohesion: 0.21
Nodes (22): actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), getRegenerationRating(), handleTurnEndAutomation(), handleTurnStartAutomation(), isFrenziedActor() (+14 more)

### Community 93 - "reaction-tracker.mjs"
Cohesion: 0.15
Nodes (30): actorHasBattleRage(), BALANCE_PARRY_MOD, calcDetailedReactions(), canWriteDoc(), checkFrenzyReactionBlock(), checkTypedReactionAvailable(), chooseAccurateBestDefense(), computeAccurateDefenseScores() (+22 more)

### Community 94 - "constants/items.mjs"
Cohesion: 0.08
Nodes (26): buildDisciplineContext(), TECH_DISCIPLINES, CORE_DISEASE_LIBRARY, DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY, DISEASE_TYPES, BLOOM_STRAINS (+18 more)

### Community 95 - "fate.mjs"
Cohesion: 0.14
Nodes (28): VIRTUE_MIRROR, loyalVirtueByKey(), activeSigns(), applyCleansingPoints(), card(), corOf(), GOD_RU, INSANITY_STEPS (+20 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.17
Nodes (9): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, readVeilForScene() (+1 more)

### Community 97 - "guide.mjs"
Cohesion: 0.21
Nodes (10): md(), bookMd(), NightGuide, openNightGuide(), QUOTE, rollWarband(), SECTIONS, strip() (+2 more)

### Community 98 - "advance.mjs"
Cohesion: 0.13
Nodes (25): charCostXP(), clampIdx(), skillCostXP(), activeRows(), forbiddenCor(), friendlier(), pathSkillStatus(), aptitudeKey() (+17 more)

### Community 99 - "elite.mjs"
Cohesion: 0.12
Nodes (20): HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost(), warpCorruption(), ELITE_TALENT_INDEX_FIELDS (+12 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.14
Nodes (11): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), applyEffectsBlock(), applyGrantedTraits(), prepareVehicleData(), readDriverOperateTotal() (+3 more)

### Community 101 - "._base"
Cohesion: 0.30
Nodes (18): clawSection(), clawState(), combatId(), FRESH(), give(), _giveBusy, givenNow(), infBonus() (+10 more)

### Community 102 - "minion-manager.mjs"
Cohesion: 0.14
Nodes (28): calcOwnerReactions(), canEditActor(), computeSharedInitiativeOrder(), CONDITION_COUNTERS, CONDITION_LABELS, docMatchesUuid(), extractActiveConditions(), findResolvedDocForLink() (+20 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.09
Nodes (31): applyOnAdd(), onAddFx(), DEFAULT_TALENT_MOD, isPowerArmourFearless(), powerArmourAttackCtxProvider(), powerArmourFearMods(), powerArmourRollFxProvider(), powerArmourTestModProvider() (+23 more)

### Community 104 - "render.mjs"
Cohesion: 0.31
Nodes (19): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+11 more)

### Community 106 - "tech-powers-library.mjs"
Cohesion: 0.07
Nodes (25): imperialFaithByKey(), LOYAL_VIRTUES, TRUE_FAITH_BOOK_NOTES, resolveCultureFx(), NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY, NAVIGATOR_MUTATIONS, navigatorHouseByKey() (+17 more)

### Community 107 - "gi.mjs"
Cohesion: 0.12
Nodes (26): ATTRS, faIconize(), flushQueue(), GI_PATH, giUrl(), hasEmoji(), iconize(), iconizeHtml() (+18 more)

### Community 108 - "journal-import.mjs"
Cohesion: 0.17
Nodes (26): bbox(), blobPoly(), boxHit(), centroid(), clipHalf(), dist(), distToEdge(), distToSeg() (+18 more)

### Community 109 - "index.mjs"
Cohesion: 0.28
Nodes (10): SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES, findSubraceSignature(), hasEquippedArmor(), itemArray(), resolveAstartesKey(), resolveHitScan() (+2 more)

### Community 110 - "twilight-hook-npcs.mjs"
Cohesion: 0.10
Nodes (9): ASTARTES_TRAITS, BRAND_FOLDERS, ensureActorFolder(), ensureTwilightHookNPCs(), FX0, OGRYN_TRAITS, portrait(), tokenImg() (+1 more)

### Community 111 - "psy-constructor.mjs"
Cohesion: 0.10
Nodes (28): applyPropRatingValue(), bindPsyConstructorListeners(), charAbbr(), createBlankPsyEffects(), displayHybridNumFormula(), DMG_SHORT, formatPropDisplay(), hasExistingMechanics() (+20 more)

### Community 112 - "app.mjs"
Cohesion: 0.32
Nodes (13): mountSettingsConfigBanner(), mountSettingsSidebarButton(), openSystemSettings(), registerSystemSettingsUI(), VALID_SECTIONS, computeSettingsStats(), filterSettings(), SEEDER_LABELS (+5 more)

### Community 113 - "CharGenOriginAlignMixin"
Cohesion: 0.27
Nodes (3): archGroupOf(), CharGenOriginAlignMixin, originByKey()

### Community 114 - "bestiary-expanded-xenos.mjs"
Cohesion: 0.15
Nodes (7): FX0, GOD_GIFT_LIBRARY, GOD_GIFTS, MUTATION_LIBRARY, MUTATION_TABLE, MUTATIONS, subText()

### Community 115 - "bestiary-nurgle.mjs"
Cohesion: 0.23
Nodes (12): {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, dis, unnat, nat, fear, sizeTr
}, CLOUD_FLIES, CONTAGION(), deathGuardEntries(), DG_COMPANIES, DG_CORE, DISGUSTINGLY, makeRec() (+4 more)

### Community 116 - "dice-tray.mjs"
Cohesion: 0.44
Nodes (8): _dt, WH_DICE, _whBindTray(), _whBuildTray(), _whDTFormula(), _whMountTray(), _whRenderTray(), _whRollTray()

### Community 117 - "damage.mjs"
Cohesion: 0.20
Nodes (16): applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), markDead(), OP_LABEL, parseCritical() (+8 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.18
Nodes (14): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+6 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "header-chrome.mjs"
Cohesion: 0.08
Nodes (40): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast(), WRAITH_MODES (+32 more)

### Community 121 - "boot/init.mjs"
Cohesion: 0.06
Nodes (62): CRITICAL_TABLES, getCriticalEffect(), publishAttackCard(), rollAttackDamages(), _executeAttackRoll(), resolveAttackHit(), buildAttackProfile(), MELEE_MODES (+54 more)

### Community 122 - "vehicle-sheet.mjs"
Cohesion: 0.17
Nodes (7): bindVehicleCrewListeners(), handleDropActor(), migrateLegacyCrew(), persistVehicleStations(), bucketOf(), showVehiclePresetPicker(), WarhammerVehicleSheet

### Community 124 - "scroll-keeper.mjs"
Cohesion: 0.32
Nodes (11): {
  CH, SK, tr: dTrait, ab: dAbility, wp: dWeapon, ff: dShield,
  unnat, nat: natArm, fear, sizeTr, psy: psyRef, dis: disRef, tal: talRef
}, DAEMON_META, daemonEntries(), daemonic(), daemonPrinceEntries(), DIMG(), DTOK(), GOD_SUB (+3 more)

### Community 125 - "bestiary-gsc.mjs"
Cohesion: 0.12
Nodes (21): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+13 more)

### Community 126 - "preset-silence-reach.mjs"
Cohesion: 0.13
Nodes (20): H, PRIMARY_ID, W, body(), buildSilenceReachBlueprint(), docId(), emptyRes(), ensureActorFolder() (+12 more)

### Community 127 - "bestiary-expanded-galaxy.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 128 - "map-render.mjs"
Cohesion: 0.09
Nodes (59): atlasSize(), CANVAS_PRESETS, MAX_H, MAX_W, maxZoomW(), MIN_H, MIN_W, deleteSel() (+51 more)

### Community 129 - "CharGenStateDraftMixin"
Cohesion: 0.12
Nodes (5): CharGenCommitMixin, walksPaths(), CharGenStateDraftMixin, isDivinationsEnabled(), archAllowed()

### Community 130 - "boot/init.mjs"
Cohesion: 0.12
Nodes (16): refreshVeilWindow(), registerCritFx(), AMMO_CATEGORIES, IMPROVEMENT_BONUS, IMPROVEMENTS, BALANCE_PARRY_MOD, SKILLS_DEF, WarhammerItem (+8 more)

### Community 131 - "themes.mjs"
Cohesion: 0.15
Nodes (21): applyScreenMode(), currentScreenMode(), evaluateTerminalState(), readEarlyMode(), registerScreenModeSetting(), SCREEN_MODES, setScreenMode(), syncTerminalCasing() (+13 more)

### Community 132 - "intoxication.mjs"
Cohesion: 0.18
Nodes (10): name, private, scripts, check, release, test, validate, validate:strict (+2 more)

### Community 133 - "possession.mjs"
Cohesion: 0.15
Nodes (8): ASSET(), MANIFEST_TABLE, POSSESSION_GIFTS, POSSESSION_LIBRARY, POSSESSION_TALENTS, TWIN_SPIRIT_DEMONS, TWIN_SPIRIT_MAP, twinSpiritMeta()

### Community 134 - "engine.mjs"
Cohesion: 0.20
Nodes (20): engineContext(), engineMax(), engineMode(), engineOf(), engineValue(), GROUP_RANK_ADV, inferSpendFx(), LEGACY_ELITE_ALIASES (+12 more)

### Community 135 - ".getData"
Cohesion: 0.19
Nodes (11): AELDARI_CORSAIR_BANDS, AELDARI_WORLDS, buildBandSelectOptions(), buildWorldSelectOptions(), getBand(), getWorld(), tokenChips(), buildPathSelectOptions() (+3 more)

### Community 136 - "houserules.mjs"
Cohesion: 0.18
Nodes (18): _aeInitDelta(), autoRollInitiative(), initiativePlan(), isKnife(), isPistol(), registerInitiative(), vehicleOperator(), WhCombatant (+10 more)

### Community 137 - "buildImplantsSvg"
Cohesion: 0.24
Nodes (14): bodyKey(), brainGlyph(), buildImplantsSvg(), eyeGlyph(), heartGlyph(), limbsOf(), lungsGlyph(), organsOf() (+6 more)

### Community 138 - "bioscan.mjs"
Cohesion: 0.27
Nodes (10): buildBodyState(), implantCatColor(), ANCHORS, buildBioscan(), CAT_LABEL, n(), PARTS, plates() (+2 more)

### Community 139 - "template-loader.mjs"
Cohesion: 0.20
Nodes (11): DEFERRED_TEMPLATES, ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded, loadFn(), NEXUS_CARD_TEMPLATE (+3 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "esc"
Cohesion: 0.09
Nodes (47): spendDeadMight(), spendPain(), wireVehicleHud(), sceneVeilTotal(), _postPsyApplyCard(), rollPsyOpposed(), _showContestDialog(), applyDamageToVehicle() (+39 more)

### Community 142 - "reqSkillLabel"
Cohesion: 0.67
Nodes (3): resolveBioSkillBase(), reqSkillLabel(), resolveSkillTotal()

### Community 143 - "shield.mjs"
Cohesion: 0.29
Nodes (16): _deactivatePatch(), _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg(), _shieldNatureIcon(), _shieldNatureLabel(), _shieldTypeLabel() (+8 more)

### Community 144 - "generateSystem"
Cohesion: 0.20
Nodes (27): addPopulation(), applyWorldClass(), chance(), colonyImpCount(), completeSystemPlan(), defFaction(), emptyRes(), genDefense() (+19 more)

### Community 145 - "psy.mjs"
Cohesion: 0.16
Nodes (20): getPeril(), getPhenomenon(), PSY_PERILS, PSY_PHENOMENA, toadEntry(), toadRow(), talentPsyFx(), TOAD_PERILS (+12 more)

### Community 146 - "nightlords-data.mjs"
Cohesion: 0.22
Nodes (8): fmt(), FX0, NECRO_IMPLANTS, SLOT, NL_CHARGEN, NL, NL_ELITES_RAW, NL_ELITES

### Community 147 - "drugs-body.mjs"
Cohesion: 0.12
Nodes (22): bodyDir(), buildBodyLayers(), buildEcg(), ALL_KEYS, STA_KEYS, VITAL_MAX_STAGE, vitalCharMods(), VITALS (+14 more)

### Community 148 - "cogitator-audio.mjs"
Cohesion: 0.15
Nodes (22): applyMotionMode(), COGITATOR_CUES, CogitatorAudio, CUE_LEVEL_TRIM, _customBuffers, effectiveCueGain(), _freshMessages, initCogitatorAudio() (+14 more)

### Community 149 - "CogitatorConsole"
Cohesion: 0.20
Nodes (4): bootLines(), CogitatorConsole, getCog(), secLabel()

### Community 150 - "sector-drawer.mjs"
Cohesion: 0.12
Nodes (29): refreshSectorDrawer(), toggleSectorDrawer(), renderCartouche(), renderHead(), renderLegend(), renderOverlays(), renderSystemLayer(), renderTools() (+21 more)

### Community 151 - "_at"
Cohesion: 0.47
Nodes (10): _at(), _f(), limbActuator(), limbBand(), limbCables(), limbGlyph(), limbPiston(), limbTerminal() (+2 more)

### Community 153 - "WhDialog"
Cohesion: 0.14
Nodes (11): beginTargeting(), endTargeting(), tokenAt(), getShipCrit(), normalizeClasses(), parseIconClass(), resolveDialogV2(), WhDialog (+3 more)

### Community 154 - "._projectVM"
Cohesion: 0.18
Nodes (6): _crafterChoices(), _newProject(), bankFromTable(), CRAFT_GI, CRAFT_ICONS, craftIcon()

### Community 155 - "cogitator.mjs"
Cohesion: 0.12
Nodes (27): buildCogStyle(), castShow(), CogCast, cogRoot(), _consoles, defaultCogitator(), escapeRegex(), isCog() (+19 more)

### Community 156 - "craft-workshop.mjs"
Cohesion: 0.11
Nodes (22): BIO_QLBL, BIO_SKILL_REQ, CAT_GROUPS, MODE_META, openCraftWorkshop(), QUALITY_SHORT, openCraftWorkshop(), BIO_OUTCOMES (+14 more)

### Community 157 - "select-skin.mjs"
Cohesion: 0.21
Nodes (24): buildOptionsDOM(), closeSelectPopup(), commitOption(), COPY_VARS, ensurePopup(), findNextEnabled(), initSelectSkin(), isOptionDisabled() (+16 more)

### Community 158 - "listeners-rules.mjs"
Cohesion: 0.31
Nodes (10): formatGearEffectChips(), formatTraitEffectChips(), normGearKey(), RULE_TAG_LABELS, sgn(), bindVehicleRulesListeners(), installAvailableGear(), openOptionOrVariantDialog() (+2 more)

### Community 159 - "CharGenGearDossierMixin"
Cohesion: 0.20
Nodes (3): CharGenGearDossierMixin, capFirst(), qualityMix()

### Community 160 - "context-ship-space.mjs"
Cohesion: 0.09
Nodes (29): TORPEDO_NAV_SYSTEMS, TORPEDO_WARHEADS, clampQuality(), effectiveWeapon(), O_GOOD, QUALITY_LABELS, QUALITY_SP, QUALITY_WEAPON_TYPES (+21 more)

### Community 161 - "CogitatorManager"
Cohesion: 0.21
Nodes (9): CogitatorManager, cogSubfolders(), createCogitator(), ensureCogRoot(), openCogitator(), openCogitatorManager(), quickGenerate(), _refreshManager() (+1 more)

### Community 162 - "vehicle-hud.mjs"
Cohesion: 0.29
Nodes (9): barColor(), clip(), pct(), ROLE_ICON, VEH_TPL, vehicleHudData(), CHASSIS_NOTES, CREW_ROLES (+1 more)

### Community 163 - "PF"
Cohesion: 0.25
Nodes (11): dmgFormula(), dtParse(), M(), parseProps(), PF(), PSTAFF(), PSTAFF5(), PSTAFF_R() (+3 more)

### Community 164 - "drukhari-factions.mjs"
Cohesion: 0.20
Nodes (9): buildDrukhariDistrictOptions(), buildDrukhariFactionOptions(), DRUKHARI_COVENS, DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, getDrukhariDistrict(), getDrukhariFaction() (+1 more)

### Community 168 - "P"
Cohesion: 0.33
Nodes (7): _bezier(), gModule(), hexPath(), mechArm(), mechGlyph(), mechTip(), P()

### Community 169 - "ship/context.mjs"
Cohesion: 0.18
Nodes (19): buildCargoTypeOptions(), cargoRarity(), crewActionsPerSR(), crewActiveRows(), getCargoType(), moralePerInfluence(), schemImage(), ARC_ABBR (+11 more)

### Community 170 - "perf.mjs"
Cohesion: 0.57
Nodes (7): applyMode(), endDrag(), installFastWindowClose(), installGpuWindowDrag(), installPerf(), markLive(), watchWindowResize()

### Community 171 - "archetype-art.mjs"
Cohesion: 0.15
Nodes (10): CharGenApp, openCharGen(), archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS (+2 more)

### Community 172 - "ritual-presets.mjs"
Cohesion: 0.29
Nodes (6): applyRitualPreset(), CH, RITUAL_PRESETS, ritualPresetGroups(), SPEC_SYN, specMatches()

### Community 173 - "hud.mjs"
Cohesion: 0.10
Nodes (35): ARMOR_PARTS, armorColor(), CHAR_TYPES, clamp(), HUD_TYPES, hudActor(), _hudActorKey(), hudData() (+27 more)

### Community 174 - "render"
Cohesion: 0.19
Nodes (21): chipHtml(), clampPanelToViewport(), clearArcs(), clearRange(), closeWheel(), getCanvasRect(), infoText(), onKey() (+13 more)

### Community 175 - "elite-become.mjs"
Cohesion: 0.18
Nodes (15): actorEliteEntries(), CH, checkToken(), EliteBecomeMixin, eliteReqRows(), enOf(), GROUP_KEYS, orOptions() (+7 more)

### Community 176 - "damage.mjs"
Cohesion: 0.24
Nodes (16): detectRegenSuppressingDamage(), stripDivBlocksByClass(), isLethalCritEffect(), applyDamageList(), applyDamageToActor(), applyDamageToHorde(), applyVolleyToHorde(), _finalizeHordeDefeat() (+8 more)

### Community 177 - "fire-dialog.mjs"
Cohesion: 0.43
Nodes (5): MOUNT_TYPES, VEHICLE_AIM_TARGETS, computeTargetVehicleDefense(), sgn(), showVehicleFireDialog()

### Community 178 - "prepareVehicleContext"
Cohesion: 0.33
Nodes (5): formatRarity(), matchesGearName(), prepareVehicleContext(), resolveDefenseBadges(), stripHtmlToPlain()

### Community 179 - "scaleBestiaryRecord"
Cohesion: 0.80
Nodes (5): generateBestiary(), generateSquad(), scaleBestiaryRecord(), seeded(), generate()

### Community 180 - "techIcon"
Cohesion: 0.32
Nodes (4): TECH_ICONS, techIcon(), VEIL_ICONS, registerHandlebarsHelpers()

### Community 181 - "item-icons.mjs"
Cohesion: 0.18
Nodes (13): applyShipIdentity(), _buildShipTokenDiff(), _isSystemShipArt(), AMMO_CAT_ICON, DRUG_CAT_ICON, isGenericImg(), itemIconFor(), meleeFormIcon() (+5 more)

### Community 182 - "ship-blueprint.mjs"
Cohesion: 0.16
Nodes (14): SHIP_PROPERTIES, SHIP_PROPERTIES_LIST, ARC_ABBR, ARC_LABEL, ARC_SPOT, BLUEPRINT_ICONS, buildBlueprint(), down() (+6 more)

### Community 184 - "WarhammerSettingsApp"
Cohesion: 0.21
Nodes (4): nowTimeStr(), readAllValues(), SystemSettingsMenuLauncher, WarhammerSettingsApp

### Community 185 - "ship-combat.mjs"
Cohesion: 0.16
Nodes (13): getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE, SHIP_HISTORIES (+5 more)

### Community 186 - "step-chars-aptitudes.mjs"
Cohesion: 0.17
Nodes (11): APT_CHAR_ICON, APT_CHAR_KEYS, APT_SPEC_META, CAT_BADGE, CAT_RANK, KEY_COMBAT_SKILLS, parseSkillEntryToDef(), SKILL_LOOKUP (+3 more)

### Community 187 - "loyalists/boot.mjs"
Cohesion: 0.27
Nodes (11): PSY_FX_PROVIDERS, activePrayerOf(), _chargeQueues, hasItem(), loyalFearMods(), queueChargeTake(), registerLoyalistMechanics(), SOCIAL (+3 more)

### Community 188 - "token-variants.mjs"
Cohesion: 0.53
Nodes (8): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager()

### Community 189 - "packIndex"
Cohesion: 0.25
Nodes (4): _twinDeleting, _twinLookup(), packIndex(), eliteTalentNames()

### Community 190 - "colonizeUpdate"
Cohesion: 0.22
Nodes (9): canColonize(), colonizeUpdate(), d(), genPresence(), isLifeHab2(), pickWorldClass(), presKey(), rd() (+1 more)

### Community 191 - "elite-icons.mjs"
Cohesion: 0.33
Nodes (6): ELITE_ICON_FILES, eliteEmblemKey(), eliteEmblemPath(), GOD_RULES, GROUP_RULES, NAME_RULES

### Community 192 - "planCourse"
Cohesion: 0.60
Nodes (5): crosses(), dist(), formulaRange(), legFormula(), planCourse()

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `esc` to `action-wheel.mjs`, `protectorate-engine.mjs`, `actor-sheet.mjs`, `esc`, `saint.mjs`, `sector-system.mjs`, `constants/ship.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `helpers/powers.mjs`, `step-origin-align.mjs`, `apps/veil.mjs`, `library.mjs`, `auto-combat.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `vehicle/context.mjs`, `power-armour-history.mjs`, `aeldari-path-engine.mjs`, `tracker.mjs`, `WarhammerShipSheet`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `pickers.mjs`, `packDocs`, `ship-sheet.mjs`, `saint.mjs`, `wire`, `apps/veil.mjs`, `legacy-sheet.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `step-aspirations.mjs`, `systems-overview.mjs`, `systems-overview.mjs`, `demon-prince-sheet.mjs`, `inspector.mjs`, `skills-grant.mjs`, `init.mjs`, `gi`, `automation/init.mjs`, `elite-view.mjs`, `libraries.mjs`, `apps/environment.mjs`, `sector-fleet.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `psy-effects.mjs`, `ship-hud.mjs`, `weapon-prop-effects.mjs`, `throne.mjs`, `abilities.mjs`, `escHtml`, `core/utils.mjs`, `constants/items.mjs`, `fate.mjs`, `guide.mjs`, `advance.mjs`, `elite.mjs`, `._base`, `minion-manager.mjs`, `talent-mechanics.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `gi.mjs`, `journal-import.mjs`, `psy-constructor.mjs`, `CharGenOriginAlignMixin`, `damage.mjs`, `header-chrome.mjs`, `boot/init.mjs`, `vehicle-sheet.mjs`, `bestiary-tyranids.mjs`, `map-render.mjs`, `engine.mjs`, `buildImplantsSvg`, `bioscan.mjs`, `shield.mjs`, `psy.mjs`, `CogitatorConsole`, `sector-drawer.mjs`, `WhDialog`, `cogitator.mjs`, `craft-workshop.mjs`, `listeners-rules.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `PickerMixin`, `CharGenEventsComboMixin`, `CharGenCharsAptitudesMixin`, `ship/context.mjs`, `archetype-art.mjs`, `hud.mjs`, `render`, `elite-become.mjs`, `damage.mjs`, `fire-dialog.mjs`, `CraftWorkshop`, `step-chars-aptitudes.mjs`, `token-variants.mjs`?**
  _High betweenness centrality (0.451) - this node is a cross-community bridge._
- **Are the 73 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 73 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.13911290322580644 - nodes in this community are weakly interconnected._
- **Why does `CharGenStateDraftMixin` connect `CharGenStateDraftMixin` to `step-origin-align.mjs`, `tech-powers-library.mjs`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **Should `houserule-daemon-shells.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Why does `NativeDomList` connect `NativeDomList` to `advance.mjs`, `legacy-sheet.mjs`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **Should `protectorate-engine.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.07081807081807082 - nodes in this community are weakly interconnected._