# Graph Report - warhammer-dbc  (2026-12-08)

## Corpus Check
- 522 files · ~2,092,574 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 238 file(s) not represented in the graph (top: .woff2 78, .hbs 60, (none) 51)

## Summary
- 5946 nodes · 18738 edges · 196 communities (188 shown, 8 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 250 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `24a96a59`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- houserule-daemon-shells.mjs
- elite-become.mjs
- protectorate-engine.mjs
- cogitator-gen.mjs
- elite-view.mjs
- editor-wire.mjs
- esc
- gi
- combat/command.mjs
- craft.mjs
- sector-system.mjs
- constants/ship.mjs
- gear-grant.mjs
- apps/chargen.mjs
- sheet-helpers.mjs
- evalTest
- step-origin-align.mjs
- apps/veil.mjs
- combat/vehicle.mjs
- library.mjs
- item-icons.mjs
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
- pickers.mjs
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
- advance.mjs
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
- ship-quality.mjs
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
- psy.mjs
- imperialEntries
- hotbar-macros.mjs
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
- helpers/powers.mjs
- battle-hq.mjs
- elite.mjs
- tech-powers-library.mjs
- ._base
- tech-powers-library.mjs
- talent-mechanics.mjs
- render.mjs
- WarhammerStarSystemSheet
- packDocs
- wire
- journal-import.mjs
- index.mjs
- twilight-hook-npcs.mjs
- psy-constructor.mjs
- armor-mods.mjs
- CharGenOriginAlignMixin
- bestiary-expanded-xenos.mjs
- bestiary-nurgle.mjs
- gi.mjs
- damage.mjs
- imperial-arsenal.mjs
- organize.mjs
- header-chrome.mjs
- character/attack.mjs
- vehicle-sheet.mjs
- bestiary-tyranids.mjs
- scroll-keeper.mjs
- bestiary-gsc.mjs
- systems-ctx.mjs
- bestiary-expanded-galaxy.mjs
- editor-wire.mjs
- context-ship-space.mjs
- library-browser.mjs
- themes.mjs
- intoxication.mjs
- possession.mjs
- hud.mjs
- gear-localization.mjs
- boot/init.mjs
- initiative.mjs
- guide.mjs
- ship/context.mjs
- make_scan.py
- esc
- auto-combat.mjs
- shield.mjs
- skills-grant.mjs
- toad-rules.mjs
- nightlords-data.mjs
- drugs-body.mjs
- bestiary-portraits.mjs
- CogitatorConsole
- scroll-keeper.mjs
- _at
- actor-sheet.mjs
- craft-icons.mjs
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- listeners-rules.mjs
- visuals.mjs
- buildImplantsSvg
- CogitatorManager
- item-sheet.mjs
- bioscan.mjs
- power-armour.mjs
- intoxication.mjs
- CharGenEventsComboMixin
- apps/chargen.mjs
- craft-workshop.mjs
- template-loader.mjs
- WarhammerHordeSheet
- archetype-art.mjs
- ritual-presets.mjs
- nightlords/chargen.mjs
- houserules.mjs
- vehicle-hud.mjs
- techIcon
- perf.mjs
- preset-picker.mjs
- prepareVehicleContext
- pack-cache.mjs
- createCogitator
- drukhari-gear.mjs
- CraftWorkshop
- WarhammerSettingsApp
- shields.mjs
- vitals.mjs
- chat-compact.mjs
- token-variants.mjs
- ._resolve
- P
- elite-icons.mjs
- fire-dialog.mjs
- chaos-patron.mjs
- helpers/conditions.mjs
- LooseBooleanField

## God Nodes (most connected - your core abstractions)
1. `esc()` - 574 edges
2. `applyChatMode()` - 150 edges
3. `chatMode()` - 141 edges
4. `evalTest()` - 86 edges
5. `buildAutomationApi()` - 75 edges
6. `wireSectorDrawer()` - 72 edges
7. `rollIcon()` - 66 edges
8. `testOpts()` - 65 edges
9. `prepareCharacterData()` - 45 edges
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

## Communities (196 total, 8 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.07
Nodes (79): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, charSectors(), chipHtml(), clampPanelToViewport(), clearArcs() (+71 more)

### Community 1 - "houserule-daemon-shells.mjs"
Cohesion: 0.08
Nodes (26): BRASS_RUNES_RULE, clipParse(), DEF_GEAR_FX, dmgFormula(), dsParse(), dtParse(), DW(), F_KHORNE (+18 more)

### Community 2 - "elite-become.mjs"
Cohesion: 0.12
Nodes (32): actorEliteEntries(), calcEliteXpCost(), chosenEliteSlotLimit(), countEscalatingElites(), ELITE_RACE_MAP, eliteMultiplier(), eliteRaceMatch(), exoditeIgnoresPathReq() (+24 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.07
Nodes (85): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+77 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (82): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+74 more)

### Community 6 - "editor-wire.mjs"
Cohesion: 0.14
Nodes (55): atlasSize(), fitViewRect(), maxZoomW(), focusSystemOnMap(), initSectorDrawer(), deleteSel(), doSearch(), editSel() (+47 more)

### Community 7 - "esc"
Cohesion: 0.06
Nodes (100): CommandConsole, openCommandConsole(), _applyCommandActorOp(), _applyCommandReq(), applyDetailedCommand(), canManageSquad(), _clampInt(), COMMAND_SETTING (+92 more)

### Community 8 - "gi"
Cohesion: 0.20
Nodes (23): hasElite(), gi(), advanceSaint(), applySaintPackage(), ascend(), cor(), DialogV2(), hasCrusadeVow5() (+15 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (90): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+82 more)

### Community 10 - "craft.mjs"
Cohesion: 0.11
Nodes (12): CRAFT_FLAT, CRAFT_GROUPS, CRAFT_MATERIALS, CRAFT_QUALITY, CRAFT_TOOLS, degreesOfSuccess(), LORE_GROUPS, RARITY_DIFF_TABLE (+4 more)

### Community 11 - "sector-system.mjs"
Cohesion: 0.05
Nodes (81): overview(), bodiesListHTML(), bodyDossierHTML(), bodyIcon(), bodyLook(), bodySize(), CLOUD_SPRITE, hashStr() (+73 more)

### Community 12 - "constants/ship.mjs"
Cohesion: 0.11
Nodes (21): CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CREW_ACTION_CAP, CREW_MORALE_TABLE (+13 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.15
Nodes (23): CreationMixin, cleanGearName(), composeCreationGearRaw(), EXTRA_GEAR_ALIASES, extractGearRequests(), GEAR_PACK_NAMES, GearGrantCreationMixin, gearPackIdsForKind() (+15 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.06
Nodes (71): effectiveWeaponBalance(), evaluateParryWeapon(), weaponHasProp(), weaponModParryEffects(), ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots (+63 more)

### Community 15 - "sheet-helpers.mjs"
Cohesion: 0.18
Nodes (23): gearNameRu(), splitName(), applyAbilitiesTalentsContext(), applyFaithContext(), applyTraitsContext(), mechTags(), paras(), sanitizeSimpleHtml() (+15 more)

### Community 16 - "evalTest"
Cohesion: 0.11
Nodes (22): DISORDER_LIBRARY, FEAR_RATINGS, lookupTable(), MENTAL_DISORDERS, rollDisorderEntry(), SHOCK_TABLE, TRAUMA_TABLE, hasHomeworld() (+14 more)

### Community 17 - "step-origin-align.mjs"
Cohesion: 0.05
Nodes (90): CharGenCommitMixin, ALIGN_ART, ALIGNS, applyCharShifts(), APT_CHAR_ICON, APT_CHAR_KEYS, APT_MAX, APT_PRESETS (+82 more)

### Community 18 - "apps/veil.mjs"
Cohesion: 0.06
Nodes (44): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), SIGIL_RUNES, _tarotSlots(), veilContainerLabel(), DEMON_INF_FORMULAS (+36 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (54): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+46 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (13): ADDON_LIB, BODY_DIRS, BODY_TYPES, CAT_COLORS, IMPLANT_KINDS, JOINTS, LIMB_BY_BODY, LIMB_OUTLINE (+5 more)

### Community 21 - "item-icons.mjs"
Cohesion: 0.11
Nodes (21): _dt, WH_DICE, _whBindTray(), _whBuildTray(), _whDTFormula(), _whMountTray(), _whRenderTray(), _whRollTray() (+13 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (51): parseShipProps(), ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0 (+43 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (46): AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, classicRecord(), CULT_ROLES, CULTS, DRU_C (+38 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.12
Nodes (33): execSceneTeleport(), _inFlightTeleport, _nexusNotify(), openSceneNexus(), SceneNexus, ensureTwilightHookScenes(), addSceneToGroup(), assignSceneToSub() (+25 more)

### Community 25 - "._onClick"
Cohesion: 0.14
Nodes (12): currentScene(), readVeil(), VeilMystic, veilShift(), veilSigil(), buildRitualSkills(), veilIcon(), veilLevelInfo() (+4 more)

### Community 26 - "vehicle/context.mjs"
Cohesion: 0.11
Nodes (25): ARMOUR_SIDES, CHASSIS_MANOEUVRE_BONUS, CREW_ACTIONS, LOCATION_LABEL_TO_KEY, MOUNT_NOTES, REPAIR_CONDITIONS, REPAIR_PACE, REPAIR_REQUIREMENTS (+17 more)

### Community 27 - "power-armour-history.mjs"
Cohesion: 0.15
Nodes (30): WEAPON_TYPES, actorMatchesChaosGod(), ARMOUR_HISTORY_ALL, ARMOUR_HISTORY_BY_ID, ARMOUR_HISTORY_TABLE_ROLL, ARMOUR_HISTORY_TABLES, CHAOS_GOD_OPTIONS, createEmptyArmorHistoryEffects() (+22 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.07
Nodes (25): AELDARI_FULL_GEAR, EG(), fx(), FX0, fx(), FX0, G(), _GEAR_LIBRARY (+17 more)

### Community 29 - "aeldari-path-engine.mjs"
Cohesion: 0.10
Nodes (32): FORBIDDEN_COR_X, LOST_CHANCE, PATH_BOOK, PATH_RULES, REOPEN_LOST_CHANCE, ANY_SPEC, bonusPathStepsForXp(), clipEnName() (+24 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (35): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, refreshEnvironment(), refreshEnvWidget(), _widgetHTML(), _wireEnvDrag() (+27 more)

### Community 31 - "ablative-undo.mjs"
Cohesion: 0.10
Nodes (51): pruneDeletedMinionLinks(), registerMinionCleanupHooks(), actorEffectsList(), addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), canEditActor(), captureActorDamageState() (+43 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.11
Nodes (59): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+51 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (38): fearless(), hasTalent(), resValue(), actorConsoles(), ALT, atAction(), atramentar(), bonus() (+30 more)

### Community 34 - "pickers.mjs"
Cohesion: 0.14
Nodes (19): clampIdx(), dynamicAptKind(), resolveTalentAptitudes(), specialTalentCostXP(), talentApts(), talentCostXP(), virtueCatForItem(), cultureCat() (+11 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "ship-sheet.mjs"
Cohesion: 0.12
Nodes (16): SHIP_TYPES, ShipActionsCombatMixin, ICO, bindCrewCargoDefileListeners(), bindHangarListeners(), ShipHangarCraftMixin, bindOfficerEditListeners(), bindOfficerPublicListeners() (+8 more)

### Community 37 - "tab.mjs"
Cohesion: 0.14
Nodes (45): nightCard(), nlOrigin(), originByRoll(), originsFor(), originTraitData(), isClawLord(), eliteResList(), isCloaked() (+37 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.12
Nodes (27): getEngineDefsForActor(), actorHasElite(), getSetting(), bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS, DEFAULT_TALENT_MOD (+19 more)

### Community 39 - "psychic-powers-library.mjs"
Cohesion: 0.09
Nodes (32): parsePsyProps(), AELDARI_PSY_RAW, addCharBonus(), addCondition(), addTestMod(), addUniqueTag(), CHAR_TOKEN_MAP, cleanFormula() (+24 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.11
Nodes (38): AP_ZONES, armourRows(), baseFiltered(), browse(), byId(), catalog(), CHARS, chips() (+30 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.09
Nodes (32): BOOK_KEY_ALIASES, BOOK_NAMES, BOOK_ROOTS, bookOf(), BOOKS, cleanEmpty(), ensurePackFolders(), inSet() (+24 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.16
Nodes (23): buildBestiaryItems(), clone(), createBestiaryActor(), createBestiaryHorde(), defaultSceneCenter(), _docIndex, estimateRecordSoak(), expandTokens() (+15 more)

### Community 43 - "legacy-sheet.mjs"
Cohesion: 0.21
Nodes (15): ensureActorTabTemplate(), ensureItemPartTemplate(), wrapLegacyDom(), _api(), createWhAppBase(), _FallbackBase(), binaryCant(), decorateCogFrame() (+7 more)

### Community 44 - "NativeDomList"
Cohesion: 0.06
Nodes (11): _collectNodes(), _eventProxy(), _getRecords(), _kebabToCamel(), _listenerStore, _matchesSelector(), NativeDomList, _normSelector() (+3 more)

### Community 45 - "world-sync.mjs"
Cohesion: 0.11
Nodes (40): isManagedImg(), NAVIGATOR_POWER_LIBRARY, runStartupSync(), ACTOR_SYNC_KEYS, addToBucket(), buildCanonicalCatalog(), canonicalEffectsFor(), CHAR_MAP (+32 more)

### Community 46 - "common.mjs"
Cohesion: 0.16
Nodes (49): inferMechSlug(), DEF_FX, VEHICLE_TRAITS, registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder(), seedArsenalEquipment(), ICON_PACKS (+41 more)

### Community 47 - "inspSystem"
Cohesion: 0.09
Nodes (16): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+8 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.07
Nodes (56): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), getDeterministicNoiseOffset(), getSharedAudioContext(), isAudioContextReady(), MIN_ATTACK_SEC, MIN_BURST_DUR_SEC (+48 more)

### Community 49 - "apply-catalog.mjs"
Cohesion: 0.06
Nodes (43): AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, A(), _AMMO_LIBRARY, AMMO_LIBRARY, _normCondMod() (+35 more)

### Community 50 - "VeilMystic"
Cohesion: 0.10
Nodes (35): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+27 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.24
Nodes (30): card(), ch(), deltaLivingMetal(), DialogV2(), dropHacking(), finishBrokenProtocol(), guard(), hackSection() (+22 more)

### Community 52 - "step-aspirations.mjs"
Cohesion: 0.13
Nodes (21): CharGenAspirationsMixin, EMPTY_ASP_FX, EMPTY_DIV_FX, EMPTY_SLOT(), fmtDelta(), TABLE_ICON, ASPIRATION_TABLES, aspirationById() (+13 more)

### Community 53 - "advance.mjs"
Cohesion: 0.18
Nodes (26): applyRacialAffinity(), aptitudeCat(), charAffinityCat(), charAptitudeSet(), charCostXP(), crystalMindInsanity(), hasCrystalMind(), isDaemonPsyniscienceLocked() (+18 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.11
Nodes (24): ASSET(), DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS, DP_GODS_MAP (+16 more)

### Community 55 - "isAeldariBranch"
Cohesion: 0.09
Nodes (19): inheritedSubracesOf(), walksPaths(), CharGenStateDraftMixin, cleanPickMap(), EMPTY_HOMEWORLD_STATE(), computeAeldariOriginBundle(), effectiveAeldariBranch(), isAeldariBranch() (+11 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.20
Nodes (36): fleetList(), navSkill(), shipNavigator(), chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview() (+28 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.08
Nodes (36): SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, QUALITY_LABELS, CATEGORY_BASE_SIZE, CATEGORY_ICON (+28 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (27): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+19 more)

### Community 59 - "advancement.mjs"
Cohesion: 0.07
Nodes (38): _actorXpProgress(), AELDARI_CORE_RACES, AELDARI_PSY_DISCIPLINES, AELDARI_PSY_DISCIPLINES_LOW, ALIGN_LABEL, _branchTokens(), CAT_ORDER, CHAR_APTITUDES (+30 more)

### Community 60 - "init.mjs"
Cohesion: 0.22
Nodes (25): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), CORE_ELITE_ENGINES, createEliteEngineHubClass(), detectStageFromActorItems() (+17 more)

### Community 61 - "nightlords/boot.mjs"
Cohesion: 0.08
Nodes (55): nightSector(), clamp(), hudData(), pctOf(), actorEliteList(), activeCon(), cid(), feastOfFearActive() (+47 more)

### Community 62 - "reaction-tracker.mjs"
Cohesion: 0.18
Nodes (28): actorHasBattleRage(), BALANCE_PARRY_MOD, calcDetailedReactions(), canWriteDoc(), checkFrenzyReactionBlock(), checkTypedReactionAvailable(), chooseAccurateBestDefense(), computeAccurateDefenseScores() (+20 more)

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
Cohesion: 0.19
Nodes (24): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+16 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.13
Nodes (27): ALL_GEAR_CATEGORIES, buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder(), docNameCandidates(), evaluateCandidateMatch() (+19 more)

### Community 69 - "state-storage.mjs"
Cohesion: 0.14
Nodes (41): ATLAS_KEYS, BASE_DIAG, blankAtlas(), buildNormalizedEnvelope(), CANVAS_PRESETS, clampSize(), clone(), createAtlasInEnvelope() (+33 more)

### Community 70 - "implants.mjs"
Cohesion: 0.06
Nodes (31): _twinLinkByName(), _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, B(), DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, fx(), FX0 (+23 more)

### Community 71 - "ship-quality.mjs"
Cohesion: 0.09
Nodes (28): crossedThresholds(), DAEMON_SHIP_DP, findDistortion(), findSubmutation(), SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS, SUB_BATTLE_ARC, SUB_DRUGGED (+20 more)

### Community 72 - "sector-fleet.mjs"
Cohesion: 0.17
Nodes (14): MULT, ROUTE_STAB_MOD, ROUTE_UP_LABEL, ROUTE_UPGRADE, SHIP_TINT, ENTRY_LOCATIONS, GUIDE_ESTIMATE, INACCURATE_EXIT (+6 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.08
Nodes (23): freeTalentPoolOptions(), isAeldari(), isBoldBranchTalent(), isEliteOnlyTalent(), AELDARI_WT_PRIORITY, CharGenTrainingPowersMixin, FLAT_SKILL_EN, GROUP_SKILL_EN (+15 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.12
Nodes (21): openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton(), openBestiary() (+13 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.13
Nodes (16): _canEditActor(), openRigManager(), _resolveActor(), _rigIdOfLoc(), RigManager, _rigWinId(), wouldCreateCycle(), openRigManager() (+8 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.14
Nodes (24): armorModApForLocation(), computePathPassives(), classifyImplant(), cloneFieldTier(), isHaemonculus(), actorHomeworldKey(), IMPLANT_MECH, implantMech() (+16 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.09
Nodes (21): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+13 more)

### Community 78 - "bestiary-tyranids.mjs"
Cohesion: 0.12
Nodes (17): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+9 more)

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.14
Nodes (20): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE (+12 more)

### Community 81 - "steps"
Cohesion: 0.07
Nodes (26): GH_TOKEN, REPO, TAG, tag, jobs, release, name, on (+18 more)

### Community 82 - "psy.mjs"
Cohesion: 0.07
Nodes (57): CRITICAL_TABLES, getCriticalEffect(), writeVeil(), applyDamageFormulaDiceMods(), rollAttackDamages(), _actorEffects(), _actorItems(), ALLOWED_PSY_KINDS (+49 more)

### Community 83 - "imperialEntries"
Cohesion: 0.20
Nodes (19): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+11 more)

### Community 84 - "hotbar-macros.mjs"
Cohesion: 0.19
Nodes (26): addSceneControlTools(), buildHotbarMacroSpec(), buildWrappedApiCall(), canRunMacroForActor(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS, denyMacroPermission() (+18 more)

### Community 85 - "auto-combat.mjs"
Cohesion: 0.09
Nodes (40): registerAutoCombat(), runWithoutAPSpend(), registerDamageRelay(), registerPsySocketHandler(), installGmRelay(), registerGmRequestHandler(), fateTerm(), _applyShipHullDamage() (+32 more)

### Community 86 - "actor-sheet.mjs"
Cohesion: 0.06
Nodes (43): firstMissingChoice(), renderChoicePickersHtml(), addMod(), AELDARI_BRANCHES, AELDARI_MAIN_STATS, AELDARI_PSY_DISCIPLINES_BY_BRANCH, buildExoditeWorldOptions(), checkDrukhariOriginRestrictions() (+35 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.05
Nodes (36): EXARCH_TALENTS_EXT, AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY, FX0, godFromReq() (+28 more)

### Community 88 - "abilities.mjs"
Cohesion: 0.06
Nodes (37): CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts(), BASE_STATS, HOMEWORLD_BY_KEY, HOMEWORLDS (+29 more)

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
Cohesion: 0.18
Nodes (25): actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), handleTurnEndAutomation(), handleTurnStartAutomation() (+17 more)

### Community 93 - "minion-manager.mjs"
Cohesion: 0.12
Nodes (33): actorInstanceKey(), applyExoditeBeastSuppression(), calcOwnerReactions(), canEditActor(), computeSharedInitiativeOrder(), CONDITION_COUNTERS, CONDITION_LABELS, createMinionManagerClass() (+25 more)

### Community 94 - "constants/items.mjs"
Cohesion: 0.07
Nodes (32): CORE_DISEASE_LIBRARY, DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY, DISEASE_TYPES, BLOOM_STRAINS, HR_DISEASE_LIBRARY, ARMOR_MOD_GROUPS (+24 more)

### Community 95 - "infamy-points.mjs"
Cohesion: 0.09
Nodes (37): abilityFor(), abilityPointCost(), CEMETERY_FEAR_ABILITY, DEAD_MIGHT_ABILITIES, deadMightContext(), infamyContext(), infamyRowCost(), infOf() (+29 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.13
Nodes (13): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, readVeilForScene() (+5 more)

### Community 97 - "helpers/powers.mjs"
Cohesion: 0.12
Nodes (20): DISC_COLOR, discColor(), PSY_ICON, PSY_TARGETED, TECH_COLOR, TECH_ICON, ASTRO_DISTANCES, ASTRO_DISTORTION (+12 more)

### Community 98 - "battle-hq.mjs"
Cohesion: 0.13
Nodes (22): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), openBattleHQ(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS (+14 more)

### Community 99 - "elite.mjs"
Cohesion: 0.11
Nodes (21): HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost(), warpCorruption(), eliteTalentNames() (+13 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.12
Nodes (14): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), applyEffectsBlock(), applyGrantedTraits(), prepareVehicleData(), readDriverOperateTotal() (+6 more)

### Community 101 - "._base"
Cohesion: 0.27
Nodes (20): clawSection(), clawState(), combatId(), FRESH(), give(), _giveBusy, givenNow(), infBonus() (+12 more)

### Community 102 - "tech-powers-library.mjs"
Cohesion: 0.13
Nodes (14): parseTechHeader(), TYPE_KEYS, ANI, CYB, DISC_BY_FOLDER, MOT, NOO, _normTech() (+6 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.11
Nodes (27): applyOnAdd(), onAddFx(), itemHasMech(), MECH_SLUGS, normalizeSlug(), toTalentSlug(), cruelDesireReactions(), eldarAgilityBonus() (+19 more)

### Community 104 - "render.mjs"
Cohesion: 0.18
Nodes (32): mountSettingsConfigBanner(), mountSettingsSidebarButton(), openSystemSettings(), registerSystemSettingsUI(), VALID_SECTIONS, AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection() (+24 more)

### Community 105 - "WarhammerStarSystemSheet"
Cohesion: 0.22
Nodes (3): completeSystem(), worldNames(), WarhammerStarSystemSheet

### Community 106 - "packDocs"
Cohesion: 0.21
Nodes (3): navigatorMutationForRoll(), packDocs(), PowersCreationMixin

### Community 107 - "wire"
Cohesion: 0.22
Nodes (19): catalogView(), draw(), drawBrowse(), drawDetail(), drawList(), drawPart(), ensureFolder(), initialState() (+11 more)

### Community 108 - "journal-import.mjs"
Cohesion: 0.18
Nodes (25): bbox(), blobPoly(), boxHit(), centroid(), clipHalf(), dist(), distToEdge(), distToSeg() (+17 more)

### Community 109 - "index.mjs"
Cohesion: 0.28
Nodes (10): SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES, findSubraceSignature(), hasEquippedArmor(), itemArray(), resolveAstartesKey(), resolveHitScan() (+2 more)

### Community 110 - "twilight-hook-npcs.mjs"
Cohesion: 0.10
Nodes (9): ASTARTES_TRAITS, BRAND_FOLDERS, ensureActorFolder(), ensureTwilightHookNPCs(), FX0, OGRYN_TRAITS, portrait(), tokenImg() (+1 more)

### Community 111 - "psy-constructor.mjs"
Cohesion: 0.09
Nodes (29): applyPropRatingValue(), bindPsyConstructorListeners(), charAbbr(), createBlankPsyEffects(), displayHybridNumFormula(), DMG_SHORT, formatPropDisplay(), hasExistingMechanics() (+21 more)

### Community 112 - "armor-mods.mjs"
Cohesion: 0.25
Nodes (15): isDarkSightGearActive(), _actorItemsArray(), CHAR_ALIAS_MAP, collectItemSkillBonuses(), _entryMatchesTarget(), _extractInlineSpec(), getArmorModEffects(), getInstalledArmorMods() (+7 more)

### Community 113 - "CharGenOriginAlignMixin"
Cohesion: 0.17
Nodes (8): archGroupOf(), pathStepsUsed(), requiredPathKeys(), CharGenOriginAlignMixin, fmtSigned(), shortSnippet(), originByKey(), ruTraitEntry()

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
Cohesion: 0.08
Nodes (47): suppressRegeneration(), applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), isLethalCritEffect(), markDead() (+39 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.18
Nodes (14): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+6 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "header-chrome.mjs"
Cohesion: 0.09
Nodes (36): buildDisciplineContext(), activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), GHOST_MODES, Q_ORDER, qAtLeast(), WRAITH_MODES (+28 more)

### Community 121 - "character/attack.mjs"
Cohesion: 0.07
Nodes (62): DEATH_WORLD_SURPRISE_NOTE, deathWorldSurpriseCardNote(), publishAttackCard(), warzoneHitLocShiftNote(), _executeAttackRoll(), calcStormMultiplier(), resolveAttackHit(), applyFeralOldWays() (+54 more)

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
Cohesion: 0.07
Nodes (39): PRIMARY_ID, canCommand(), crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), formulaRange() (+31 more)

### Community 127 - "bestiary-expanded-galaxy.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 128 - "editor-wire.mjs"
Cohesion: 0.10
Nodes (42): refreshSectorDrawer(), toggleSectorDrawer(), ptsAttr(), smoothPath(), _astroCache, astrolabeSvg(), colLabel(), drawDraft() (+34 more)

### Community 129 - "context-ship-space.mjs"
Cohesion: 0.07
Nodes (30): getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE, SHIP_HISTORIES (+22 more)

### Community 130 - "library-browser.mjs"
Cohesion: 0.10
Nodes (23): badgesOf(), BOOK_SHORT_LABELS, descriptionOf(), DISEASE_GOD_LABELS, DISEASE_SEV_LABELS, DISEASE_TYPE_LABELS, folderLabel(), itemDisplayName() (+15 more)

### Community 131 - "themes.mjs"
Cohesion: 0.15
Nodes (21): applyScreenMode(), currentScreenMode(), evaluateTerminalState(), readEarlyMode(), registerScreenModeSetting(), SCREEN_MODES, setScreenMode(), syncTerminalCasing() (+13 more)

### Community 132 - "intoxication.mjs"
Cohesion: 0.18
Nodes (10): name, private, scripts, check, release, test, validate, validate:strict (+2 more)

### Community 133 - "possession.mjs"
Cohesion: 0.15
Nodes (8): ASSET(), MANIFEST_TABLE, POSSESSION_GIFTS, POSSESSION_LIBRARY, POSSESSION_TALENTS, TWIN_SPIRIT_DEMONS, TWIN_SPIRIT_MAP, twinSpiritMeta()

### Community 134 - "hud.mjs"
Cohesion: 0.07
Nodes (57): openEnvironment(), ARMOR_PARTS, armorColor(), CHAR_TYPES, gunMeleeStrike(), HUD_TYPES, hudActor(), _hudActorKey() (+49 more)

### Community 135 - "gear-localization.mjs"
Cohesion: 0.32
Nodes (6): GEAR_NAME_ALIASES, gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES, normalizeGearName()

### Community 136 - "boot/init.mjs"
Cohesion: 0.16
Nodes (9): registerSectorSettings(), refreshVeilWindow(), registerCritFx(), AMMO_CATEGORIES, IMPROVEMENT_BONUS, IMPROVEMENTS, registerDataModels(), WarhammerItem (+1 more)

### Community 137 - "initiative.mjs"
Cohesion: 0.29
Nodes (12): _actorItemsList(), _aeInitDelta(), autoRollInitiative(), ELDAR_INIT_RACES, hasEldarTripleInit(), initiativeDiceFormula(), initiativePlan(), isKnife() (+4 more)

### Community 138 - "guide.mjs"
Cohesion: 0.23
Nodes (9): md(), bookMd(), NightGuide, openNightGuide(), QUOTE, rollWarband(), SECTIONS, strip() (+1 more)

### Community 139 - "ship/context.mjs"
Cohesion: 0.19
Nodes (18): buildCargoTypeOptions(), cargoRarity(), crewActionsPerSR(), getCargoType(), moralePerInfluence(), schemImage(), ARC_ABBR, CRAFT_FUEL (+10 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "esc"
Cohesion: 0.07
Nodes (60): restoreInfamy(), spendDeadMight(), spendPain(), wireVehicleHud(), sceneVeilTotal(), _postPsyApplyCard(), rollPsyOpposed(), applyDamageToVehicle() (+52 more)

### Community 142 - "auto-combat.mjs"
Cohesion: 0.12
Nodes (41): autoResolveAttackMessage(), calcMaxAP(), calcMaxReactions(), chooseBestDefense(), computeRemainingHits(), eldarAgilityRanks(), extractAttackHits(), getCombatantForActor() (+33 more)

### Community 143 - "shield.mjs"
Cohesion: 0.20
Nodes (22): _getCompatibleAmmo(), _reloadWeapon(), _showAmmoSelectDialog(), _deactivatePatch(), _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg() (+14 more)

### Community 144 - "skills-grant.mjs"
Cohesion: 0.14
Nodes (20): GROUP_BY_NAME, _normSpec(), ruSpecialty(), SKILL_SPECIALTY_EN, SKILL_SPECIALTY_RU, _specCanonicalSet(), specialtyMatches(), clean() (+12 more)

### Community 145 - "toad-rules.mjs"
Cohesion: 0.15
Nodes (21): getPeril(), getPhenomenon(), PSY_PERILS, PSY_PHENOMENA, toadEntry(), toadRow(), TOAD_PERILS, TOAD_PHENOMENA (+13 more)

### Community 146 - "nightlords-data.mjs"
Cohesion: 0.22
Nodes (8): fmt(), FX0, NECRO_IMPLANTS, SLOT, NL_CHARGEN, NL, NL_ELITES_RAW, NL_ELITES

### Community 147 - "drugs-body.mjs"
Cohesion: 0.16
Nodes (18): bodyDir(), buildBodyLayers(), buildBodyState(), buildEcg(), implantCatColor(), woundStatus(), IMPL_CAT, applyBodyEffectsContext() (+10 more)

### Community 148 - "bestiary-portraits.mjs"
Cohesion: 0.29
Nodes (12): syncExistingBestiaryArt(), ART_FALLBACK, BESTIARY_ART_KEYS, bestiaryArtKey(), bestiaryTokenDim(), isAstartesBestiaryRecord(), isPlaceholderArt(), P() (+4 more)

### Community 149 - "CogitatorConsole"
Cohesion: 0.20
Nodes (3): CogitatorConsole, getCog(), _refreshManager()

### Community 150 - "scroll-keeper.mjs"
Cohesion: 0.31
Nodes (10): applyScroll(), ensureScrollTracker(), installScrollKeeper(), pathOf(), resolve(), SCROLL_TAGS, _scrolledByRoot, segment() (+2 more)

### Community 151 - "_at"
Cohesion: 0.47
Nodes (10): _at(), _f(), limbActuator(), limbBand(), limbCables(), limbGlyph(), limbPiston(), limbTerminal() (+2 more)

### Community 153 - "actor-sheet.mjs"
Cohesion: 0.05
Nodes (56): handWeaponIds(), _showContestDialog(), APT_STEMS, CHARACTERISTICS, checkMeleeTechnique(), gripEffects(), GRIPS, hasMeleeTechniqueTalent() (+48 more)

### Community 155 - "cogitator.mjs"
Cohesion: 0.15
Nodes (22): bootLines(), buildCogStyle(), castShow(), CogCast, _consoles, escapeRegex(), linkCommand(), pageCommands() (+14 more)

### Community 156 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (13): BIO_OUTCOMES, BIO_TARGET_MAP, BIO_TARGET_QUALITY, BIO_TEST_SKILLS, biomassFor(), cyclesFor(), failQuality(), Q_ORDER (+5 more)

### Community 157 - "select-skin.mjs"
Cohesion: 0.21
Nodes (24): buildOptionsDOM(), closeSelectPopup(), commitOption(), COPY_VARS, ensurePopup(), findNextEnabled(), initSelectSkin(), isOptionDisabled() (+16 more)

### Community 158 - "listeners-rules.mjs"
Cohesion: 0.31
Nodes (10): formatGearEffectChips(), formatTraitEffectChips(), normGearKey(), RULE_TAG_LABELS, sgn(), bindVehicleRulesListeners(), installAvailableGear(), openOptionOrVariantDialog() (+2 more)

### Community 159 - "visuals.mjs"
Cohesion: 0.11
Nodes (17): GEAR_QUALITY_LABEL, RACE_FACTS(), truebornBonusGp(), CharGenGearDossierMixin, archIcon(), capFirst(), gearDescriptionHTML(), gearTextParagraphs() (+9 more)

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
Cohesion: 0.31
Nodes (8): ANCHORS, buildBioscan(), CAT_LABEL, n(), PARTS, plates(), range2(), VB

### Community 164 - "power-armour.mjs"
Cohesion: 0.24
Nodes (13): DEFAULT_TALENT_MOD, isPowerArmourFearless(), powerArmourAttackCtxProvider(), powerArmourFearMods(), powerArmourRollFxProvider(), powerArmourTestModProvider(), pushProviderOnce(), registerPowerArmourProviders() (+5 more)

### Community 165 - "intoxication.mjs"
Cohesion: 0.31
Nodes (7): DETOX, excessIntox(), INTOX_TABLE, intoxEffects(), metabolismLevel(), PAIN_PER_TOXICITY, ZERO_TOXICITY_NOTE

### Community 166 - "CharGenEventsComboMixin"
Cohesion: 0.27
Nodes (4): CharGenEventsComboMixin, clearPrefixedPicks(), ensureHomeworldState(), setPickSlot()

### Community 167 - "apps/chargen.mjs"
Cohesion: 0.15
Nodes (4): CharGenCharsAptitudesMixin, parseSkillEntryToDef(), radarSVG(), groupSkillKeyOf()

### Community 168 - "craft-workshop.mjs"
Cohesion: 0.18
Nodes (11): BIO_QLBL, BIO_SKILL_REQ, CAT_GROUPS, MODE_META, QUALITY_SHORT, resolveBioSkillBase(), CRAFT_CATEGORIES, RARITY_ORDER (+3 more)

### Community 169 - "template-loader.mjs"
Cohesion: 0.20
Nodes (11): DEFERRED_TEMPLATES, ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded, loadFn(), NEXUS_CARD_TEMPLATE (+3 more)

### Community 171 - "archetype-art.mjs"
Cohesion: 0.15
Nodes (10): CharGenApp, openCharGen(), archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS (+2 more)

### Community 172 - "ritual-presets.mjs"
Cohesion: 0.33
Nodes (6): applyRitualPreset(), CH, RITUAL_PRESETS, ritualPresetGroups(), SPEC_SYN, specMatches()

### Community 173 - "nightlords/chargen.mjs"
Cohesion: 0.20
Nodes (8): ARCHETYPES, cloakedTraitData(), FX0, NL_ARCHETYPES, NL_CLOAKED_ORIGINS, NL_LEGION, NL_ORIGINS, ORIGIN_EXTRAS

### Community 174 - "houserules.mjs"
Cohesion: 0.30
Nodes (11): getAstartesHouseruleMods(), HOUSERULE_KEYS, isAstartesActor(), isDaemonShellsEnabled(), isExpandedDiseasesEnabled(), isHelmetlessEnabled(), isHouseruleDocAllowed(), readBoolSetting() (+3 more)

### Community 175 - "vehicle-hud.mjs"
Cohesion: 0.29
Nodes (9): barColor(), clip(), pct(), ROLE_ICON, VEH_TPL, vehicleHudData(), CHASSIS_NOTES, CREW_ROLES (+1 more)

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

### Community 180 - "pack-cache.mjs"
Cohesion: 0.27
Nodes (8): clearBestiaryPackCache(), _twinDeleting, _twinLookup(), _cache, _indexCache, installPackCache(), invalidatePack(), packIndex()

### Community 181 - "createCogitator"
Cohesion: 0.50
Nodes (4): createCogitator(), defaultCogitator(), newPage(), rid()

### Community 182 - "drukhari-gear.mjs"
Cohesion: 0.25
Nodes (7): CLONE_FIELD_TABLE, D(), DRUKHARI_GEAR, fx(), FX0, SHADOW_FIELD, STUB_RULES

### Community 183 - "CraftWorkshop"
Cohesion: 0.16
Nodes (7): _crafterChoices(), CraftWorkshop, _newProject(), openCraftWorkshop(), templateSuccesses(), bankFromTable(), craftIcon()

### Community 184 - "WarhammerSettingsApp"
Cohesion: 0.21
Nodes (4): nowTimeStr(), readAllValues(), SystemSettingsMenuLauncher, WarhammerSettingsApp

### Community 185 - "shields.mjs"
Cohesion: 0.31
Nodes (7): SHIELD_NATURES, SHIELD_STATUS, SHIELD_TYPES, _ELDAR_SHIELDS, ELDAR_SHIELDS, _SHIELD_COMPENDIUM, SHIELD_COMPENDIUM

### Community 186 - "vitals.mjs"
Cohesion: 0.29
Nodes (7): ALL_KEYS, STA_KEYS, VITAL_MAX_STAGE, vitalCharMods(), VITALS, VITALS_MAP, vitalStage()

### Community 187 - "chat-compact.mjs"
Cohesion: 0.57
Nodes (7): clamp(), compactCard(), compactChatCards(), el(), hasControl(), kids(), txt()

### Community 188 - "token-variants.mjs"
Cohesion: 0.53
Nodes (8): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager()

### Community 189 - "._resolve"
Cohesion: 0.29
Nodes (6): bankFor(), buildAvailableSkills(), computeCombined(), findSkillOption(), rarityDiff(), suggestOption()

### Community 190 - "P"
Cohesion: 0.33
Nodes (7): _bezier(), gModule(), hexPath(), mechArm(), mechGlyph(), mechTip(), P()

### Community 191 - "elite-icons.mjs"
Cohesion: 0.33
Nodes (6): ELITE_ICON_FILES, eliteEmblemKey(), eliteEmblemPath(), GOD_RULES, GROUP_RULES, NAME_RULES

### Community 192 - "fire-dialog.mjs"
Cohesion: 0.43
Nodes (5): MOUNT_TYPES, VEHICLE_AIM_TARGETS, computeTargetVehicleDefense(), sgn(), showVehicleFireDialog()

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `esc` to `action-wheel.mjs`, `elite-become.mjs`, `protectorate-engine.mjs`, `editor-wire.mjs`, `esc`, `gi`, `sector-system.mjs`, `constants/ship.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `sheet-helpers.mjs`, `evalTest`, `step-origin-align.mjs`, `apps/veil.mjs`, `library.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `power-armour-history.mjs`, `aeldari-path-engine.mjs`, `tracker.mjs`, `ablative-undo.mjs`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `pickers.mjs`, `packDocs`, `ship-sheet.mjs`, `tab.mjs`, `apps/veil.mjs`, `legacy-sheet.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `step-aspirations.mjs`, `advance.mjs`, `systems-overview.mjs`, `isAeldariBranch`, `inspector.mjs`, `advancement.mjs`, `init.mjs`, `nightlords/boot.mjs`, `elite-view.mjs`, `libraries.mjs`, `apps/environment.mjs`, `sector-fleet.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `psy.mjs`, `hotbar-macros.mjs`, `auto-combat.mjs`, `actor-sheet.mjs`, `abilities.mjs`, `escHtml`, `core/utils.mjs`, `minion-manager.mjs`, `constants/items.mjs`, `infamy-points.mjs`, `helpers/powers.mjs`, `battle-hq.mjs`, `elite.mjs`, `._base`, `render.mjs`, `WarhammerStarSystemSheet`, `packDocs`, `wire`, `journal-import.mjs`, `psy-constructor.mjs`, `CharGenOriginAlignMixin`, `gi.mjs`, `damage.mjs`, `header-chrome.mjs`, `character/attack.mjs`, `bestiary-tyranids.mjs`, `systems-ctx.mjs`, `editor-wire.mjs`, `library-browser.mjs`, `hud.mjs`, `guide.mjs`, `ship/context.mjs`, `auto-combat.mjs`, `shield.mjs`, `skills-grant.mjs`, `CogitatorConsole`, `actor-sheet.mjs`, `cogitator.mjs`, `listeners-rules.mjs`, `visuals.mjs`, `buildImplantsSvg`, `CogitatorManager`, `bioscan.mjs`, `CharGenEventsComboMixin`, `apps/chargen.mjs`, `craft-workshop.mjs`, `WarhammerHordeSheet`, `archetype-art.mjs`, `preset-picker.mjs`, `chat-compact.mjs`, `token-variants.mjs`, `fire-dialog.mjs`?**
  _High betweenness centrality (0.439) - this node is a cross-community bridge._
- **Are the 73 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 73 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.07437518819632641 - nodes in this community are weakly interconnected._
- **Why does `applyChatMode()` connect `esc` to `action-wheel.mjs`, `hud.mjs`, `esc`, `gi`, `constants/ship.mjs`, `auto-combat.mjs`, `shield.mjs`, `evalTest`, `apps/veil.mjs`, `actor-sheet.mjs`, `._onClick`, `power-armour-history.mjs`, `listeners-rules.mjs`, `craft-workshop.mjs`, `name-gen.mjs`, `systems-overview.mjs`, `psychic-powers-library.mjs`, `implants.mjs`, `psy.mjs`, `auto-combat.mjs`, `infamy-points.mjs`, `helpers/powers.mjs`, `battle-hq.mjs`, `damage.mjs`, `character/attack.mjs`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `houserule-daemon-shells.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Why does `chatMode()` connect `esc` to `action-wheel.mjs`, `hud.mjs`, `esc`, `gi`, `constants/ship.mjs`, `auto-combat.mjs`, `shield.mjs`, `evalTest`, `apps/veil.mjs`, `actor-sheet.mjs`, `._onClick`, `power-armour-history.mjs`, `listeners-rules.mjs`, `craft-workshop.mjs`, `systems-overview.mjs`, `psychic-powers-library.mjs`, `implants.mjs`, `psy.mjs`, `auto-combat.mjs`, `infamy-points.mjs`, `helpers/powers.mjs`, `battle-hq.mjs`, `damage.mjs`, `character/attack.mjs`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `elite-become.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.11875843454790823 - nodes in this community are weakly interconnected._