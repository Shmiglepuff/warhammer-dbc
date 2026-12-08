# Graph Report - warhammer-dbc  (2026-12-08)

## Corpus Check
- 522 files · ~2,072,561 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 238 file(s) not represented in the graph (top: .woff2 78, .hbs 60, (none) 51)

## Summary
- 5891 nodes · 18564 edges · 185 communities (179 shown, 6 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 244 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `83c2902f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- houserule-daemon-shells.mjs
- elite-become.mjs
- protectorate-engine.mjs
- cogitator-gen.mjs
- elite-view.mjs
- protectorate-ui.mjs
- esc
- gi
- combat/command.mjs
- craft.mjs
- sector-system.mjs
- constants/ship.mjs
- gear-grant.mjs
- apps/chargen.mjs
- helpers/powers.mjs
- evalTest
- step-origin-align.mjs
- apps/veil.mjs
- combat/vehicle.mjs
- library.mjs
- helpers/utils.mjs
- ship-quality.mjs
- damage.mjs
- battle-hq.mjs
- ._onClick
- vehicle/context.mjs
- power-armour-history.mjs
- characteristics.mjs
- aeldari-path-engine.mjs
- tracker.mjs
- ablative-undo.mjs
- core/utils.mjs
- aeldari-path-engine.mjs
- characteristics.mjs
- packDocs
- ship-sheet.mjs
- tab.mjs
- ship-tokens.mjs
- psychic-powers-library.mjs
- apps/veil.mjs
- auto-combat.mjs
- item-sheet.mjs
- legacy-sheet.mjs
- NativeDomList
- world-sync.mjs
- common.mjs
- inspSystem
- necro-hack.mjs
- apply-catalog.mjs
- VeilMystic
- name-gen.mjs
- step-aspirations.mjs
- systems-overview.mjs
- systems-overview.mjs
- isAeldariBranch
- inspector.mjs
- bestiary-engine.mjs
- craft-workshop.mjs
- advancement.mjs
- init.mjs
- nightlords/boot.mjs
- reaction-tracker.mjs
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
- automation/init.mjs
- imperialEntries
- ship-hud.mjs
- auto-combat.mjs
- actor-sheet.mjs
- elite-archetypes.mjs
- abilities.mjs
- infamy-points.mjs
- escHtml
- tarot.mjs
- core/utils.mjs
- minion-manager.mjs
- constants/items.mjs
- infamy-points.mjs
- forgeCatalog
- psy.mjs
- battle-hq.mjs
- elite.mjs
- tech-powers-library.mjs
- ._base
- tech-powers-library.mjs
- talent-mechanics.mjs
- render.mjs
- WarhammerStarSystemSheet
- navigator-houses.mjs
- diseases.mjs
- journal-import.mjs
- index.mjs
- twilight-hook-npcs.mjs
- psy-constructor.mjs
- app.mjs
- CharGenOriginAlignMixin
- bestiary-expanded-xenos.mjs
- bestiary-nurgle.mjs
- gi.mjs
- damage.mjs
- imperial-arsenal.mjs
- organize.mjs
- quality.mjs
- character/attack.mjs
- vehicle-sheet.mjs
- bestiary-tyranids.mjs
- scroll-keeper.mjs
- bestiary-gsc.mjs
- systems-ctx.mjs
- bestiary-expanded-galaxy.mjs
- editor-wire.mjs
- ship-combat.mjs
- boot/init.mjs
- themes.mjs
- intoxication.mjs
- possession.mjs
- engine.mjs
- gear-localization.mjs
- hud.mjs
- context-combat.mjs
- guide.mjs
- ship/context.mjs
- make_scan.py
- esc
- auto-combat.mjs
- html.mjs
- skills-grant.mjs
- psyker-tables.mjs
- nightlords-data.mjs
- drugs-body.mjs
- cogitator-audio.mjs
- CogitatorConsole
- scroll-keeper.mjs
- _at
- WhDialog
- craft-icons.mjs
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- listeners-rules.mjs
- CharGenGearDossierMixin
- buildImplantsSvg
- CogitatorManager
- item-sheet.mjs
- bioscan.mjs
- power-armour.mjs
- intoxication.mjs
- CharGenEventsComboMixin
- apps/chargen.mjs
- charSectors
- hand-shield.mjs
- WarhammerHordeSheet
- archetype-art.mjs
- ritual-presets.mjs
- loyalists/boot.mjs
- houserules.mjs
- vehicle-hud.mjs
- techIcon
- perf.mjs
- preset-picker.mjs
- prepareVehicleContext
- scaleBestiaryRecord
- createCogitator
- CraftWorkshop
- WarhammerSettingsApp
- token-variants.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 572 edges
2. `applyChatMode()` - 150 edges
3. `chatMode()` - 141 edges
4. `evalTest()` - 86 edges
5. `buildAutomationApi()` - 75 edges
6. `wireSectorDrawer()` - 72 edges
7. `rollIcon()` - 66 edges
8. `testOpts()` - 65 edges
9. `prepareCharacterData()` - 44 edges
10. `VeilMystic` - 43 edges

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

## Communities (185 total, 6 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.14
Nodes (35): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, chipHtml(), clampPanelToViewport(), clearArcs(), clearRange() (+27 more)

### Community 1 - "houserule-daemon-shells.mjs"
Cohesion: 0.08
Nodes (26): BRASS_RUNES_RULE, clipParse(), DEF_GEAR_FX, dmgFormula(), dsParse(), dtParse(), DW(), F_KHORNE (+18 more)

### Community 2 - "elite-become.mjs"
Cohesion: 0.10
Nodes (35): _twinDeleting, _twinLookup(), actorEliteEntries(), calcEliteXpCost(), chosenEliteSlotLimit(), countEscalatingElites(), ELITE_RACE_MAP, eliteMultiplier() (+27 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.09
Nodes (42): collectEdictModifiers(), computeProtectorateSnapshot(), computeSupplyNetwork(), CORE_ECON_KEYS, CRIT_DEFICIT_KEYS, defaultTierForBody(), hasExtractium(), normalizeProtectorateState() (+34 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (83): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+75 more)

### Community 6 - "protectorate-ui.mjs"
Cohesion: 0.14
Nodes (44): addDaysToCycle(), canAffordStockpile(), clamp(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeShipRepairCost(), computeShipResupplyCost(), deductStockpile() (+36 more)

### Community 7 - "esc"
Cohesion: 0.07
Nodes (98): CommandConsole, openCommandConsole(), _applyCommandActorOp(), _applyCommandReq(), applyDetailedCommand(), canManageSquad(), _clampInt(), COMMAND_SETTING (+90 more)

### Community 8 - "gi"
Cohesion: 0.13
Nodes (36): loyalVirtueByKey(), hasElite(), gi(), burnFate(), DialogV2(), divineProtection(), grantOmen(), infBase() (+28 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (90): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+82 more)

### Community 10 - "craft.mjs"
Cohesion: 0.09
Nodes (22): resolveBioSkillBase(), bankFor(), bankFromTable(), buildAvailableSkills(), computeCombined(), CRAFT_FLAT, CRAFT_GROUPS, CRAFT_MATERIALS (+14 more)

### Community 11 - "sector-system.mjs"
Cohesion: 0.08
Nodes (67): bodiesListHTML(), bodyDossierHTML(), bodyIcon(), bodyLook(), bodySize(), canComplete(), CLOUD_SPRITE, completeSystem() (+59 more)

### Community 12 - "constants/ship.mjs"
Cohesion: 0.07
Nodes (34): CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES, DAEMON_SHIP_DP (+26 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.15
Nodes (24): CreationMixin, cleanGearName(), composeCreationGearRaw(), EXTRA_GEAR_ALIASES, extractGearRequests(), GEAR_PACK_NAMES, GearGrantCreationMixin, gearPackIdsForKind() (+16 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.06
Nodes (58): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps(), applyFrenzyCore() (+50 more)

### Community 15 - "helpers/powers.mjs"
Cohesion: 0.11
Nodes (37): activeRows(), friendlier(), pathRows(), pathSkillStatus(), condIconHTML(), CONDITION_ICONS, gearNameRu(), DISC_COLOR (+29 more)

### Community 16 - "evalTest"
Cohesion: 0.09
Nodes (35): runWithoutAPSpend(), rollPsyOpposed(), DISORDER_LIBRARY, FEAR_RATINGS, lookupTable(), MENTAL_DISORDERS, rollDisorderEntry(), SHOCK_TABLE (+27 more)

### Community 17 - "step-origin-align.mjs"
Cohesion: 0.04
Nodes (108): ALIGN_ART, ALIGNS, applyCharShifts(), APT_CHAR_ICON, APT_CHAR_KEYS, APT_MAX, APT_PRESETS, APT_SPEC_META (+100 more)

### Community 18 - "apps/veil.mjs"
Cohesion: 0.05
Nodes (57): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), SIGIL_RUNES, _tarotSlots(), veilContainerLabel(), degreesOfSuccess() (+49 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (54): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+46 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (22): ADDON_LIB, _bezier(), BODY_DIRS, BODY_TYPES, buildEcg(), CAT_COLORS, gModule(), hexPath() (+14 more)

### Community 21 - "helpers/utils.mjs"
Cohesion: 0.11
Nodes (27): wire(), beginTargeting(), endTargeting(), tokenAt(), isAutoCombatResolveOn(), _getCompatibleAmmo(), _reloadWeapon(), _showAmmoSelectDialog() (+19 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (52): parseShipProps(), cloakedTraitData(), NL_CLOAKED_ORIGINS, NL_ORIGINS, ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY (+44 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (46): AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, classicRecord(), CULT_ROLES, CULTS, DRU_C (+38 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.12
Nodes (32): execSceneTeleport(), _inFlightTeleport, _nexusNotify(), openSceneNexus(), SceneNexus, ensureTwilightHookScenes(), defaultEnv(), addSceneToGroup() (+24 more)

### Community 25 - "._onClick"
Cohesion: 0.13
Nodes (15): currentScene(), readVeil(), sceneVeilTotal(), VeilMystic, veilShift(), veilSigil(), writeVeil(), buildRitualSkills() (+7 more)

### Community 26 - "vehicle/context.mjs"
Cohesion: 0.11
Nodes (25): ARMOUR_SIDES, CHASSIS_MANOEUVRE_BONUS, CREW_ACTIONS, LOCATION_LABEL_TO_KEY, MOUNT_NOTES, MOUNT_TYPES, REPAIR_CONDITIONS, REPAIR_PACE (+17 more)

### Community 27 - "power-armour-history.mjs"
Cohesion: 0.15
Nodes (36): powerArmourCohesionMod(), actorMatchesChaosGod(), ARMOUR_HISTORY_ALL, ARMOUR_HISTORY_BY_ID, ARMOUR_HISTORY_TABLE_ROLL, ARMOUR_HISTORY_TABLES, CHAOS_GOD_OPTIONS, createEmptyArmorHistoryEffects() (+28 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.08
Nodes (21): AELDARI_FULL_GEAR, G(), _GEAR_LIBRARY, GEAR_LIBRARY, AM, AST, AST_R, AST_W (+13 more)

### Community 29 - "aeldari-path-engine.mjs"
Cohesion: 0.09
Nodes (34): FORBIDDEN_COR_X, LOST_CHANCE, PATH_BOOK, PATH_RULES, REOPEN_LOST_CHANCE, ANY_SPEC, bonusPathStepsForXp(), clipEnName() (+26 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (36): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, openEnvironment(), refreshEnvWidget(), _widgetHTML(), _wireEnvDrag() (+28 more)

### Community 31 - "ablative-undo.mjs"
Cohesion: 0.12
Nodes (35): actorEffectsList(), addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), captureActorDamageState(), computeActorActiveAeAblative(), consumeAblativeLayers(), consumeAllAblativePools() (+27 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.10
Nodes (66): canEditActor(), claimRecentSnapshotByName(), getDamageSnapshots(), popDamageSnapshot(), undoDamageFromSnapshot(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord() (+58 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (40): applyNightOp(), hasTalent(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction() (+32 more)

### Community 34 - "characteristics.mjs"
Cohesion: 0.09
Nodes (51): ALIGN_LABEL, applyRacialAffinity(), aptitudeCat(), CHAR_APTITUDES, charAffinityCat(), charAptitudeSet(), charCostXP(), clampIdx() (+43 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "ship-sheet.mjs"
Cohesion: 0.13
Nodes (15): SHIP_TYPES, ShipActionsCombatMixin, bindCrewCargoDefileListeners(), bindHangarListeners(), ShipHangarCraftMixin, bindOfficerEditListeners(), bindOfficerPublicListeners(), ShipOfficersMixin (+7 more)

### Community 37 - "tab.mjs"
Cohesion: 0.14
Nodes (46): actorEliteList(), nightCard(), originByRoll(), originTraitData(), isClawLord(), eliteResList(), isCloaked(), isNecrosmith() (+38 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.12
Nodes (27): createEliteEngineHubClass(), getEngineDefsForActor(), actorHasElite(), getSetting(), bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS (+19 more)

### Community 39 - "psychic-powers-library.mjs"
Cohesion: 0.09
Nodes (32): parsePsyProps(), AELDARI_PSY_RAW, addCharBonus(), addCondition(), addTestMod(), addUniqueTag(), CHAR_TOKEN_MAP, cleanFormula() (+24 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.09
Nodes (58): AP_ZONES, armourRows(), baseFiltered(), browse(), byId(), catalog(), catalogView(), CHARS (+50 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.09
Nodes (34): BOOK_KEY_ALIASES, BOOK_NAMES, BOOK_ROOTS, bookOf(), BOOKS, cleanEmpty(), ensurePackFolders(), inSet() (+26 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.11
Nodes (33): buildBestiaryItems(), clearBestiaryPackCache(), clone(), createBestiaryActor(), createBestiaryHorde(), defaultSceneCenter(), _docIndex, estimateRecordSoak() (+25 more)

### Community 43 - "legacy-sheet.mjs"
Cohesion: 0.23
Nodes (14): ensureItemPartTemplate(), wrapLegacyDom(), _api(), createWhAppBase(), _FallbackBase(), binaryCant(), decorateCogFrame(), LegacySheetMixin() (+6 more)

### Community 44 - "NativeDomList"
Cohesion: 0.06
Nodes (11): _collectNodes(), _eventProxy(), _getRecords(), _kebabToCamel(), _listenerStore, _matchesSelector(), NativeDomList, _normSelector() (+3 more)

### Community 45 - "world-sync.mjs"
Cohesion: 0.09
Nodes (47): applyShipIdentity(), _buildShipTokenDiff(), _isSystemShipArt(), AMMO_CAT_ICON, DRUG_CAT_ICON, isGenericImg(), isManagedImg(), itemIconFor() (+39 more)

### Community 46 - "common.mjs"
Cohesion: 0.15
Nodes (48): inferMechSlug(), MECH_SLUGS, toTalentSlug(), DEF_FX, VEHICLE_TRAITS, registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder() (+40 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (18): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+10 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.11
Nodes (34): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), getDeterministicNoiseOffset(), getSharedAudioContext(), isAudioContextReady(), MIN_ATTACK_SEC, MIN_BURST_DUR_SEC (+26 more)

### Community 49 - "apply-catalog.mjs"
Cohesion: 0.05
Nodes (49): _twinLinkByName(), AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT (+41 more)

### Community 50 - "VeilMystic"
Cohesion: 0.11
Nodes (33): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+25 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.24
Nodes (30): card(), ch(), deltaLivingMetal(), DialogV2(), dropHacking(), finishBrokenProtocol(), guard(), hackSection() (+22 more)

### Community 52 - "step-aspirations.mjs"
Cohesion: 0.13
Nodes (21): CharGenAspirationsMixin, EMPTY_ASP_FX, EMPTY_DIV_FX, EMPTY_SLOT(), fmtDelta(), TABLE_ICON, ASPIRATION_TABLES, aspirationById() (+13 more)

### Community 53 - "systems-overview.mjs"
Cohesion: 0.11
Nodes (19): _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openContractDialog(), openEditImprovementDialog(), openSystemsOverview(), openTitheDialog() (+11 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.12
Nodes (23): ASSET(), DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS, DP_GODS_MAP (+15 more)

### Community 55 - "isAeldariBranch"
Cohesion: 0.11
Nodes (11): CharGenCommitMixin, inheritedSubracesOf(), walksPaths(), CharGenStateDraftMixin, cleanPickMap(), EMPTY_HOMEWORLD_STATE(), effectiveAeldariBranch(), isAeldariBranch() (+3 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.21
Nodes (35): fleetList(), navSkill(), shipNavigator(), chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview() (+27 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.08
Nodes (35): SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, CATEGORY_BASE_SIZE, CATEGORY_ICON, CATEGORY_SIZE_EXCEPTIONS (+27 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (27): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+19 more)

### Community 59 - "advancement.mjs"
Cohesion: 0.08
Nodes (34): _actorXpProgress(), AELDARI_CORE_RACES, AELDARI_PSY_DISCIPLINES, AELDARI_PSY_DISCIPLINES_LOW, _branchTokens(), CAT_ORDER, CHAR_COST, CHAR_STEPS (+26 more)

### Community 60 - "init.mjs"
Cohesion: 0.22
Nodes (24): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), CORE_ELITE_ENGINES, detectStageFromActorItems(), extractUnnaturalFromItems() (+16 more)

### Community 61 - "nightlords/boot.mjs"
Cohesion: 0.09
Nodes (45): nightSector(), hudData(), activeCon(), cid(), feastOfFearActive(), nightButtonVisible(), nightFearMods(), sid() (+37 more)

### Community 62 - "reaction-tracker.mjs"
Cohesion: 0.14
Nodes (33): resolveSingleDamageTarget(), actorHasBattleRage(), BALANCE_PARRY_MOD, calcDetailedReactions(), canWriteDoc(), checkFrenzyReactionBlock(), checkTypedReactionAvailable(), computeAccurateDefenseScores() (+25 more)

### Community 63 - "shared.mjs"
Cohesion: 0.10
Nodes (4): changeInfamy(), fatiguePenaltyForActor(), ensureActorTabTemplate(), WarhammerCharacterSheet

### Community 64 - "forgeCatalog"
Cohesion: 0.22
Nodes (18): ability(), aeldariEntries(), asVariant(), baseSystem(), CH(), commonEntries(), drukhariEntries(), forgeCatalog() (+10 more)

### Community 65 - "character.mjs"
Cohesion: 0.07
Nodes (32): AELDARI_BOOK_VEHICLES, AELDARI_BOOK_WEAPONS, AELDARI_FACTION_RULES, applyVehicleCatalogOverlay(), HR_DAEMON_SHELL_VEHICLES, FOLDER_FACTION, _VEHICLE_LIBRARY, VEHICLE_LIBRARY (+24 more)

### Community 66 - "elite-view.mjs"
Cohesion: 0.10
Nodes (33): hasChargenIcon(), ELITE_ICON_FILES, eliteEmblemKey(), eliteEmblemPath(), eliteEmblemUrl(), GOD_RULES, GROUP_RULES, NAME_RULES (+25 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.18
Nodes (23): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+15 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.12
Nodes (28): ALL_GEAR_CATEGORIES, buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder(), docNameCandidates(), evaluateCandidateMatch() (+20 more)

### Community 69 - "state-storage.mjs"
Cohesion: 0.13
Nodes (42): ATLAS_KEYS, BASE_DIAG, blankAtlas(), buildNormalizedEnvelope(), CANVAS_PRESETS, clampSize(), clone(), createAtlasInEnvelope() (+34 more)

### Community 70 - "implants.mjs"
Cohesion: 0.07
Nodes (20): _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0, AELDARI_WRAITHBONE_IMPLANTS, BIONICS, CYBERNETICS (+12 more)

### Community 71 - "context-ship-space.mjs"
Cohesion: 0.08
Nodes (33): crossedThresholds(), parseWeaponCapacity(), SHIP_PROPERTIES, SHIP_PROPERTIES_LIST, clampQuality(), effectiveWeapon(), O_GOOD, QUALITY_LABELS (+25 more)

### Community 72 - "sector-fleet.mjs"
Cohesion: 0.23
Nodes (17): crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), formulaRange(), inaccurate(), legFormula() (+9 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.07
Nodes (27): freeTalentPoolOptions(), isAeldari(), isBoldBranchTalent(), isEliteOnlyTalent(), isNoAlignRace(), parseSkillEntryToDef(), AELDARI_WT_PRIORITY, CharGenTrainingPowersMixin (+19 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.11
Nodes (22): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton() (+14 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.13
Nodes (16): _canEditActor(), openRigManager(), _resolveActor(), _rigIdOfLoc(), RigManager, _rigWinId(), wouldCreateCycle(), openRigManager() (+8 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.09
Nodes (34): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, computePathPassives(), classifyImplant(), CLONE_FIELD_TABLE, cloneFieldTier() (+26 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.09
Nodes (21): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+13 more)

### Community 78 - "bestiary-tyranids.mjs"
Cohesion: 0.12
Nodes (17): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+9 more)

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.14
Nodes (20): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE (+12 more)

### Community 80 - "implants.mjs"
Cohesion: 0.15
Nodes (3): dpGiftCost(), dpGiftsFor(), WarhammerDemonPrinceSheet

### Community 81 - "steps"
Cohesion: 0.07
Nodes (26): GH_TOKEN, REPO, TAG, tag, jobs, release, name, on (+18 more)

### Community 82 - "automation/init.mjs"
Cohesion: 0.07
Nodes (80): openEliteEngineHub(), addSceneControlTools(), buildHotbarMacroSpec(), buildWrappedApiCall(), canRunMacroForActor(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS (+72 more)

### Community 83 - "imperialEntries"
Cohesion: 0.20
Nodes (19): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+11 more)

### Community 84 - "ship-hud.mjs"
Cohesion: 0.19
Nodes (30): hubResourcePill(), shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit() (+22 more)

### Community 85 - "auto-combat.mjs"
Cohesion: 0.09
Nodes (44): registerAutoCombat(), registerDamageRelay(), clamp(), compactCard(), compactChatCards(), el(), hasControl(), kids() (+36 more)

### Community 86 - "actor-sheet.mjs"
Cohesion: 0.06
Nodes (65): addMod(), AELDARI_BRANCHES, AELDARI_MAIN_STATS, AELDARI_PSY_DISCIPLINES_BY_BRANCH, buildExoditeWorldOptions(), checkDrukhariOriginRestrictions(), computeAeldariOriginBundle(), extractOriginTrait() (+57 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.05
Nodes (36): EXARCH_TALENTS_EXT, PATH_BOOK_EXT, PATHS_EXT, AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY (+28 more)

### Community 88 - "abilities.mjs"
Cohesion: 0.06
Nodes (37): CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts(), buildChapterOptions(), buildCultureLegionOptions(), buildLegionOptions() (+29 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.08
Nodes (23): _canEditActor(), ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, _resolveActor(), ruName() (+15 more)

### Community 90 - "escHtml"
Cohesion: 0.19
Nodes (16): CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, chargenIconUrl(), ICONS, PAINTERLY_MAP, CHAOS_ICONS, cogRing() (+8 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 92 - "core/utils.mjs"
Cohesion: 0.21
Nodes (23): actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), handleTurnEndAutomation(), handleTurnStartAutomation() (+15 more)

### Community 93 - "minion-manager.mjs"
Cohesion: 0.12
Nodes (37): actorInstanceKey(), applyExoditeBeastSuppression(), calcOwnerReactions(), canEditActor(), computeSharedInitiativeOrder(), CONDITION_COUNTERS, CONDITION_LABELS, createMinionManagerClass() (+29 more)

### Community 94 - "constants/items.mjs"
Cohesion: 0.10
Nodes (26): buildDisciplineContext(), AVAILABILITY, DRUG_CATEGORIES, DRUG_CHAR_KEYS, DRUG_CONDITIONS, DRUG_DELIVERY, DRUG_DELIVERY_RU, DRUG_QUALITY (+18 more)

### Community 95 - "infamy-points.mjs"
Cohesion: 0.12
Nodes (28): abilityFor(), abilityPointCost(), CEMETERY_FEAR_ABILITY, DEAD_MIGHT_ABILITIES, deadMightContext(), infamyContext(), infamyRowCost(), infOf() (+20 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.18
Nodes (8): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, readVeilForScene()

### Community 97 - "psy.mjs"
Cohesion: 0.14
Nodes (24): CRITICAL_TABLES, getCriticalEffect(), rollAttackDamages(), applyDamageDiceMods(), DAMAGE_TYPES, talentPsyFx(), reverseRoll(), get() (+16 more)

### Community 98 - "battle-hq.mjs"
Cohesion: 0.13
Nodes (22): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), openBattleHQ(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS (+14 more)

### Community 99 - "elite.mjs"
Cohesion: 0.15
Nodes (14): HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost(), warpCorruption(), ELITE_TALENT_INDEX_FIELDS (+6 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.13
Nodes (14): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), applyEffectsBlock(), applyGrantedTraits(), prepareVehicleData(), readDriverOperateTotal() (+6 more)

### Community 101 - "._base"
Cohesion: 0.30
Nodes (18): clawSection(), clawState(), combatId(), FRESH(), give(), _giveBusy, givenNow(), infBonus() (+10 more)

### Community 102 - "tech-powers-library.mjs"
Cohesion: 0.14
Nodes (13): parseTechHeader(), TYPE_KEYS, ANI, CYB, DISC_BY_FOLDER, MOT, NOO, _normTech() (+5 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.07
Nodes (43): _dt, WH_DICE, _whBindTray(), _whBuildTray(), _whDTFormula(), _whMountTray(), _whRenderTray(), _whRollTray() (+35 more)

### Community 104 - "render.mjs"
Cohesion: 0.31
Nodes (19): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+11 more)

### Community 106 - "navigator-houses.mjs"
Cohesion: 0.18
Nodes (7): NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY, NAVIGATOR_MUTATIONS, navigatorHouseByKey(), navigatorMutationForRoll(), techPowerXpCost(), PowersCreationMixin

### Community 107 - "diseases.mjs"
Cohesion: 0.22
Nodes (7): CORE_DISEASE_LIBRARY, DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY, DISEASE_TYPES, BLOOM_STRAINS, HR_DISEASE_LIBRARY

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
Cohesion: 0.07
Nodes (37): ASTRO_DISTANCES, ASTRO_DISTORTION, ASTRO_INTERFERENCE, PSY_ACTIONS, PSY_MODES, PSY_NATURES, PSY_PATHS, PSY_POWER_TYPES (+29 more)

### Community 112 - "app.mjs"
Cohesion: 0.32
Nodes (13): mountSettingsConfigBanner(), mountSettingsSidebarButton(), openSystemSettings(), registerSystemSettingsUI(), VALID_SECTIONS, computeSettingsStats(), filterSettings(), SEEDER_LABELS (+5 more)

### Community 113 - "CharGenOriginAlignMixin"
Cohesion: 0.09
Nodes (17): archGroupOf(), pathStepsUsed(), requiredPathKeys(), CharGenOriginAlignMixin, fmtSigned(), renderChoicePickersHtml(), shortSnippet(), originByKey() (+9 more)

### Community 114 - "bestiary-expanded-xenos.mjs"
Cohesion: 0.15
Nodes (7): FX0, GOD_GIFT_LIBRARY, GOD_GIFTS, MUTATION_LIBRARY, MUTATION_TABLE, MUTATIONS, subText()

### Community 115 - "bestiary-nurgle.mjs"
Cohesion: 0.23
Nodes (12): {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, dis, unnat, nat, fear, sizeTr
}, CLOUD_FLIES, CONTAGION(), deathGuardEntries(), DG_COMPANIES, DG_CORE, DISGUSTINGLY, makeRec() (+4 more)

### Community 116 - "gi.mjs"
Cohesion: 0.12
Nodes (26): ATTRS, faIconize(), flushQueue(), GI_PATH, giUrl(), hasEmoji(), iconize(), iconizeHtml() (+18 more)

### Community 117 - "damage.mjs"
Cohesion: 0.11
Nodes (36): evaluateFatiguePenalty(), applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), isLethalCritEffect(), markDead() (+28 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.18
Nodes (14): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+6 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "quality.mjs"
Cohesion: 0.22
Nodes (19): applyShieldOverloadQuality(), buildQualityChatBlock(), capUpgradeQuality(), DRUKHARI_ACQ, DRUKHARI_QUALITY_LIST, drukhariQualityEffects(), eldarQualityEffects(), isDrukhariItem() (+11 more)

### Community 121 - "character/attack.mjs"
Cohesion: 0.07
Nodes (66): runSingleHandAttack(), DEATH_WORLD_SURPRISE_NOTE, deathWorldSurpriseCardNote(), publishAttackCard(), warzoneHitLocShiftNote(), _executeAttackRoll(), calcStormMultiplier(), resolveAttackHit() (+58 more)

### Community 122 - "vehicle-sheet.mjs"
Cohesion: 0.19
Nodes (5): bindVehicleCrewListeners(), handleDropActor(), migrateLegacyCrew(), persistVehicleStations(), WarhammerVehicleSheet

### Community 124 - "scroll-keeper.mjs"
Cohesion: 0.32
Nodes (11): {
  CH, SK, tr: dTrait, ab: dAbility, wp: dWeapon, ff: dShield,
  unnat, nat: natArm, fear, sizeTr, psy: psyRef, dis: disRef, tal: talRef
}, DAEMON_META, daemonEntries(), daemonic(), daemonPrinceEntries(), DIMG(), DTOK(), GOD_SUB (+3 more)

### Community 125 - "bestiary-gsc.mjs"
Cohesion: 0.17
Nodes (11): BROOD_TELE, {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, unnat, nat, fear, sizeTr
}, CULT_AMBUSH, CULT_CARAPACE, CULT_CREEDS, DARK_SIGHT, GSC_DEFS, gscEntries() (+3 more)

### Community 126 - "systems-ctx.mjs"
Cohesion: 0.10
Nodes (49): listAtlasEntries(), resolveActiveAtlasId(), finishPolygon(), setCourse(), canCommand(), orbitShip(), autoPlace(), clearMap() (+41 more)

### Community 127 - "bestiary-expanded-galaxy.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 128 - "editor-wire.mjs"
Cohesion: 0.09
Nodes (71): atlasSize(), fitViewRect(), maxZoomW(), focusSystemOnMap(), initSectorDrawer(), refreshSectorDrawer(), toggleSectorDrawer(), deleteSel() (+63 more)

### Community 129 - "ship-combat.mjs"
Cohesion: 0.14
Nodes (15): getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE, SHIP_HISTORIES (+7 more)

### Community 130 - "boot/init.mjs"
Cohesion: 0.05
Nodes (43): badgesOf(), BOOK_SHORT_LABELS, descriptionOf(), DISEASE_GOD_LABELS, DISEASE_SEV_LABELS, DISEASE_TYPE_LABELS, folderLabel(), itemDisplayName() (+35 more)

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

### Community 135 - "gear-localization.mjs"
Cohesion: 0.32
Nodes (6): GEAR_NAME_ALIASES, gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES, normalizeGearName()

### Community 136 - "hud.mjs"
Cohesion: 0.15
Nodes (19): ARMOR_PARTS, armorColor(), CHAR_TYPES, clamp(), gunMeleeStrike(), HUD_TYPES, hudActor(), _hudActorKey() (+11 more)

### Community 137 - "context-combat.mjs"
Cohesion: 0.19
Nodes (14): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldModeEffects(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast() (+6 more)

### Community 138 - "guide.mjs"
Cohesion: 0.23
Nodes (9): md(), bookMd(), NightGuide, openNightGuide(), QUOTE, rollWarband(), SECTIONS, strip() (+1 more)

### Community 139 - "ship/context.mjs"
Cohesion: 0.16
Nodes (20): buildCargoTypeOptions(), cargoRarity(), crewActionsPerSR(), getCargoType(), moralePerInfluence(), CRAFT_KINDS, schemImage(), ARC_ABBR (+12 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "esc"
Cohesion: 0.08
Nodes (42): wireVehicleHud(), _postPsyApplyCard(), applyDamageToVehicle(), _performSwerve(), _resolveRam(), _resolveRepair(), _resolveTerrain(), sgn() (+34 more)

### Community 142 - "auto-combat.mjs"
Cohesion: 0.18
Nodes (25): autoResolveAttackMessage(), calcMaxAP(), calcMaxReactions(), computeRemainingHits(), eldarAgilityRanks(), extractAttackHits(), getCombatantForActor(), getTurnBudget() (+17 more)

### Community 143 - "html.mjs"
Cohesion: 0.13
Nodes (27): _deactivatePatch(), _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg(), _shieldNatureIcon(), _shieldNatureLabel(), _shieldTypeLabel() (+19 more)

### Community 144 - "skills-grant.mjs"
Cohesion: 0.20
Nodes (13): clean(), GRP, norm(), promoteRank(), RANK_ORDER, rankOf(), SK, SkillsGrantCreationMixin (+5 more)

### Community 145 - "psyker-tables.mjs"
Cohesion: 0.30
Nodes (10): getPeril(), getPhenomenon(), PSY_PERILS, PSY_PHENOMENA, toadEntry(), toadRow(), TOAD_PERILS, TOAD_PHENOMENA (+2 more)

### Community 146 - "nightlords-data.mjs"
Cohesion: 0.22
Nodes (8): fmt(), FX0, NECRO_IMPLANTS, SLOT, NL_CHARGEN, NL, NL_ELITES_RAW, NL_ELITES

### Community 147 - "drugs-body.mjs"
Cohesion: 0.14
Nodes (18): ALL_KEYS, STA_KEYS, VITAL_MAX_STAGE, vitalCharMods(), VITALS, VITALS_MAP, vitalStage(), IMPL_CAT (+10 more)

### Community 148 - "cogitator-audio.mjs"
Cohesion: 0.15
Nodes (22): applyMotionMode(), COGITATOR_CUES, CogitatorAudio, CUE_LEVEL_TRIM, _customBuffers, effectiveCueGain(), _freshMessages, initCogitatorAudio() (+14 more)

### Community 149 - "CogitatorConsole"
Cohesion: 0.20
Nodes (3): CogitatorConsole, getCog(), _refreshManager()

### Community 150 - "scroll-keeper.mjs"
Cohesion: 0.19
Nodes (12): _diaryQueues, applyScroll(), captureScroll(), ensureScrollTracker(), installScrollKeeper(), pathOf(), resolve(), SCROLL_TAGS (+4 more)

### Community 151 - "_at"
Cohesion: 0.47
Nodes (10): _at(), _f(), limbActuator(), limbBand(), limbCables(), limbGlyph(), limbPiston(), limbTerminal() (+2 more)

### Community 153 - "WhDialog"
Cohesion: 0.16
Nodes (9): VEHICLE_AIM_TARGETS, normalizeClasses(), parseIconClass(), resolveDialogV2(), WhDialog, wrapHtml(), computeTargetVehicleDefense(), sgn() (+1 more)

### Community 155 - "cogitator.mjs"
Cohesion: 0.15
Nodes (22): bootLines(), buildCogStyle(), castShow(), CogCast, _consoles, escapeRegex(), linkCommand(), pageCommands() (+14 more)

### Community 156 - "craft-workshop.mjs"
Cohesion: 0.12
Nodes (21): BIO_QLBL, BIO_SKILL_REQ, CAT_GROUPS, MODE_META, QUALITY_SHORT, BIO_OUTCOMES, BIO_TARGET_MAP, BIO_TARGET_QUALITY (+13 more)

### Community 157 - "select-skin.mjs"
Cohesion: 0.21
Nodes (24): buildOptionsDOM(), closeSelectPopup(), commitOption(), COPY_VARS, ensurePopup(), findNextEnabled(), initSelectSkin(), isOptionDisabled() (+16 more)

### Community 158 - "listeners-rules.mjs"
Cohesion: 0.31
Nodes (10): formatGearEffectChips(), formatTraitEffectChips(), normGearKey(), RULE_TAG_LABELS, sgn(), bindVehicleRulesListeners(), installAvailableGear(), openOptionOrVariantDialog() (+2 more)

### Community 159 - "CharGenGearDossierMixin"
Cohesion: 0.17
Nodes (6): gearPointCost(), truebornBonusGp(), CharGenGearDossierMixin, capFirst(), qualityMix(), getSolarFlareBrother()

### Community 160 - "buildImplantsSvg"
Cohesion: 0.24
Nodes (14): bodyKey(), brainGlyph(), buildImplantsSvg(), eyeGlyph(), heartGlyph(), limbsOf(), lungsGlyph(), organsOf() (+6 more)

### Community 161 - "CogitatorManager"
Cohesion: 0.21
Nodes (10): CogitatorManager, cogRoot(), cogSubfolders(), ensureCogRoot(), isCog(), listCogitators(), openCogitator(), openCogitatorManager() (+2 more)

### Community 162 - "item-sheet.mjs"
Cohesion: 0.26
Nodes (7): wrapIxFields(), bindCombatFieldMode(), assembleTorpedo(), bindMetaListeners(), bindShipQualityListeners(), WarhammerItemSheet, WhItemSheetBase

### Community 163 - "bioscan.mjs"
Cohesion: 0.22
Nodes (12): bodyDir(), buildBodyLayers(), buildBodyState(), implantCatColor(), ANCHORS, buildBioscan(), CAT_LABEL, n() (+4 more)

### Community 164 - "power-armour.mjs"
Cohesion: 0.23
Nodes (11): DEFAULT_TALENT_MOD, isPowerArmourFearless(), powerArmourAttackCtxProvider(), powerArmourFearMods(), powerArmourRollFxProvider(), powerArmourTestModProvider(), pushProviderOnce(), registerPowerArmourProviders() (+3 more)

### Community 165 - "intoxication.mjs"
Cohesion: 0.31
Nodes (7): DETOX, excessIntox(), INTOX_TABLE, intoxEffects(), metabolismLevel(), PAIN_PER_TOXICITY, ZERO_TOXICITY_NOTE

### Community 166 - "CharGenEventsComboMixin"
Cohesion: 0.30
Nodes (3): CharGenEventsComboMixin, ensureHomeworldState(), setPickSlot()

### Community 168 - "charSectors"
Cohesion: 0.35
Nodes (12): charSectors(), closeAfter(), faithSector(), keepOpen(), moreSector(), ruShort(), shortName(), statusSector() (+4 more)

### Community 169 - "hand-shield.mjs"
Cohesion: 0.39
Nodes (7): ALL_LOCS, equippedWeapons(), isHandShield(), LOC, parseShieldZones(), shieldArmorByLocation(), shieldCoverageLabel()

### Community 171 - "archetype-art.mjs"
Cohesion: 0.15
Nodes (10): CharGenApp, openCharGen(), archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS (+2 more)

### Community 172 - "ritual-presets.mjs"
Cohesion: 0.33
Nodes (6): applyRitualPreset(), CH, RITUAL_PRESETS, ritualPresetGroups(), SPEC_SYN, specMatches()

### Community 173 - "loyalists/boot.mjs"
Cohesion: 0.27
Nodes (11): PSY_FX_PROVIDERS, activePrayerOf(), _chargeQueues, hasItem(), loyalFearMods(), queueChargeTake(), registerLoyalistMechanics(), SOCIAL (+3 more)

### Community 174 - "houserules.mjs"
Cohesion: 0.30
Nodes (11): getAstartesHouseruleMods(), HOUSERULE_KEYS, isAstartesActor(), isDaemonShellsEnabled(), isExpandedDiseasesEnabled(), isHomeworldsEnabled(), isHouseruleDocAllowed(), readBoolSetting() (+3 more)

### Community 175 - "vehicle-hud.mjs"
Cohesion: 0.33
Nodes (8): barColor(), clip(), pct(), ROLE_ICON, vehicleHudData(), CHASSIS_NOTES, CREW_ROLES, formatTraitRating()

### Community 176 - "techIcon"
Cohesion: 0.32
Nodes (4): TECH_ICONS, techIcon(), VEIL_ICONS, registerHandlebarsHelpers()

### Community 177 - "perf.mjs"
Cohesion: 0.57
Nodes (7): applyMode(), endDrag(), installFastWindowClose(), installGpuWindowDrag(), installPerf(), markLive(), watchWindowResize()

### Community 178 - "preset-picker.mjs"
Cohesion: 0.33
Nodes (6): CHASSIS_TYPES, VEHICLE_TYPES, FACTION_LABELS, bucketOf(), FILTER_BUCKETS, showVehiclePresetPicker()

### Community 179 - "prepareVehicleContext"
Cohesion: 0.33
Nodes (5): formatRarity(), matchesGearName(), prepareVehicleContext(), resolveDefenseBadges(), stripHtmlToPlain()

### Community 180 - "scaleBestiaryRecord"
Cohesion: 0.80
Nodes (5): generateBestiary(), generateSquad(), scaleBestiaryRecord(), seeded(), generate()

### Community 181 - "createCogitator"
Cohesion: 0.50
Nodes (4): createCogitator(), defaultCogitator(), newPage(), rid()

### Community 183 - "CraftWorkshop"
Cohesion: 0.18
Nodes (6): _crafterChoices(), CraftWorkshop, _newProject(), openCraftWorkshop(), templateSuccesses(), craftIcon()

### Community 184 - "WarhammerSettingsApp"
Cohesion: 0.21
Nodes (4): nowTimeStr(), readAllValues(), SystemSettingsMenuLauncher, WarhammerSettingsApp

### Community 188 - "token-variants.mjs"
Cohesion: 0.53
Nodes (8): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager()

## Knowledge Gaps
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `esc` to `action-wheel.mjs`, `elite-become.mjs`, `protectorate-engine.mjs`, `protectorate-ui.mjs`, `esc`, `gi`, `sector-system.mjs`, `constants/ship.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `helpers/powers.mjs`, `evalTest`, `step-origin-align.mjs`, `apps/veil.mjs`, `library.mjs`, `helpers/utils.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `power-armour-history.mjs`, `aeldari-path-engine.mjs`, `tracker.mjs`, `ablative-undo.mjs`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `characteristics.mjs`, `packDocs`, `ship-sheet.mjs`, `tab.mjs`, `ship-tokens.mjs`, `apps/veil.mjs`, `auto-combat.mjs`, `legacy-sheet.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `step-aspirations.mjs`, `systems-overview.mjs`, `systems-overview.mjs`, `isAeldariBranch`, `inspector.mjs`, `init.mjs`, `nightlords/boot.mjs`, `elite-view.mjs`, `libraries.mjs`, `apps/environment.mjs`, `sector-fleet.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `automation/init.mjs`, `ship-hud.mjs`, `auto-combat.mjs`, `actor-sheet.mjs`, `abilities.mjs`, `escHtml`, `core/utils.mjs`, `minion-manager.mjs`, `infamy-points.mjs`, `psy.mjs`, `battle-hq.mjs`, `elite.mjs`, `._base`, `talent-mechanics.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `journal-import.mjs`, `psy-constructor.mjs`, `CharGenOriginAlignMixin`, `gi.mjs`, `damage.mjs`, `quality.mjs`, `character/attack.mjs`, `bestiary-tyranids.mjs`, `systems-ctx.mjs`, `editor-wire.mjs`, `boot/init.mjs`, `engine.mjs`, `guide.mjs`, `ship/context.mjs`, `auto-combat.mjs`, `html.mjs`, `skills-grant.mjs`, `CogitatorConsole`, `WhDialog`, `cogitator.mjs`, `craft-workshop.mjs`, `listeners-rules.mjs`, `CharGenGearDossierMixin`, `buildImplantsSvg`, `CogitatorManager`, `bioscan.mjs`, `CharGenEventsComboMixin`, `apps/chargen.mjs`, `charSectors`, `WarhammerHordeSheet`, `archetype-art.mjs`, `preset-picker.mjs`, `token-variants.mjs`?**
  _High betweenness centrality (0.435) - this node is a cross-community bridge._
- **Are the 73 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 73 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.1365079365079365 - nodes in this community are weakly interconnected._
- **Why does `CHARACTERISTICS` connect `boot/init.mjs` to `action-wheel.mjs`, `elite-become.mjs`, `esc`, `hud.mjs`, `context-combat.mjs`, `esc`, `html.mjs`, `evalTest`, `step-origin-align.mjs`, `apps/veil.mjs`, `drugs-body.mjs`, `helpers/powers.mjs`, `characteristics.mjs`, `world-sync.mjs`, `step-aspirations.mjs`, `elite-view.mjs`, `automation/init.mjs`, `actor-sheet.mjs`, `abilities.mjs`, `constants/items.mjs`, `psy.mjs`, `psy-constructor.mjs`, `character/attack.mjs`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **Should `houserule-daemon-shells.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Why does `applyChatMode()` connect `esc` to `engine.mjs`, `esc`, `gi`, `constants/ship.mjs`, `auto-combat.mjs`, `html.mjs`, `evalTest`, `helpers/powers.mjs`, `apps/veil.mjs`, `helpers/utils.mjs`, `._onClick`, `power-armour-history.mjs`, `craft-workshop.mjs`, `listeners-rules.mjs`, `name-gen.mjs`, `systems-overview.mjs`, `psychic-powers-library.mjs`, `implants.mjs`, `automation/init.mjs`, `ship-hud.mjs`, `auto-combat.mjs`, `actor-sheet.mjs`, `infamy-points.mjs`, `psy.mjs`, `battle-hq.mjs`, `damage.mjs`, `character/attack.mjs`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **Should `elite-become.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._