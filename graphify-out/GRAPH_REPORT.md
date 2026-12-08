# Graph Report - warhammer-dbc  (2026-12-08)

## Corpus Check
- 521 files · ~2,063,806 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 238 file(s) not represented in the graph (top: .woff2 78, .hbs 60, (none) 51)

## Summary
- 5842 nodes · 18368 edges · 178 communities (169 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 244 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3ebf41ae`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- houserule-daemon-shells.mjs
- elite-become.mjs
- protectorate-engine.mjs
- cogitator-gen.mjs
- elite-view.mjs
- sanity.mjs
- esc
- gi
- combat/command.mjs
- craft.mjs
- sector-system.mjs
- constants/ship.mjs
- gear-grant.mjs
- apps/chargen.mjs
- helpers/powers.mjs
- html.mjs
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
- craft.mjs
- VeilMystic
- name-gen.mjs
- isAeldariBranch
- systems-overview.mjs
- systems-overview.mjs
- shared.mjs
- inspector.mjs
- bestiary-engine.mjs
- craft-workshop.mjs
- loadCanonicalCatalog
- init.mjs
- gi
- hotbar-macros.mjs
- shared.mjs
- forgeCatalog
- character.mjs
- elite-view.mjs
- libraries.mjs
- apps/environment.mjs
- state-storage.mjs
- implants.mjs
- ship-blueprint.mjs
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
- auto-combat.mjs
- actor-sheet.mjs
- elite-archetypes.mjs
- abilities.mjs
- infamy-points.mjs
- escHtml
- tarot.mjs
- core/utils.mjs
- automation/init.mjs
- constants/items.mjs
- infamy-points.mjs
- forgeCatalog
- nightlords/boot.mjs
- bestiary-portraits.mjs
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
- dice-tray.mjs
- damage.mjs
- imperial-arsenal.mjs
- organize.mjs
- quality.mjs
- character/attack.mjs
- vehicle-sheet.mjs
- bestiary-tyranids.mjs
- scroll-keeper.mjs
- bestiary-gsc.mjs
- preset-silence-reach.mjs
- bestiary-expanded-galaxy.mjs
- editor-wire.mjs
- ship-combat.mjs
- boot/init.mjs
- themes.mjs
- intoxication.mjs
- possession.mjs
- hud.mjs
- gear-localization.mjs
- packDocs
- aeldari-arsenal-ext.mjs
- throne.mjs
- ship/context.mjs
- make_scan.py
- esc
- chat-resolution.mjs
- shield.mjs
- skills-grant.mjs
- psyker-tables.mjs
- nightlords-data.mjs
- drugs-body.mjs
- cogitator-audio.mjs
- CogitatorConsole
- sector-drawer.mjs
- _at
- WhDialog
- craft-icons.mjs
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- listeners-rules.mjs
- CharGenGearDossierMixin
- item-icons.mjs
- CogitatorManager
- initiative.mjs
- PF
- power-armour.mjs
- intoxication.mjs
- CharGenEventsComboMixin
- apps/chargen.mjs
- warhammer-dbc.mjs
- hand-shield.mjs
- WarhammerHordeSheet
- archetype-art.mjs
- ritual-presets.mjs
- DialogMixin
- CraftWorkshop
- WarhammerSettingsApp
- token-variants.mjs
- systems-ctx.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 570 edges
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

## Communities (178 total, 9 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.11
Nodes (47): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, charSectors(), chipHtml(), clampPanelToViewport(), clearArcs() (+39 more)

### Community 1 - "houserule-daemon-shells.mjs"
Cohesion: 0.08
Nodes (26): BRASS_RUNES_RULE, clipParse(), DEF_GEAR_FX, dmgFormula(), dsParse(), dtParse(), DW(), F_KHORNE (+18 more)

### Community 2 - "elite-become.mjs"
Cohesion: 0.12
Nodes (30): actorEliteEntries(), calcEliteXpCost(), chosenEliteSlotLimit(), countEscalatingElites(), ELITE_RACE_MAP, eliteMultiplier(), eliteRaceMatch(), exoditeIgnoresPathReq() (+22 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.07
Nodes (87): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+79 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (83): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+75 more)

### Community 6 - "sanity.mjs"
Cohesion: 0.23
Nodes (8): DISORDER_LIBRARY, FEAR_RATINGS, lookupTable(), MENTAL_DISORDERS, rollDisorderEntry(), SHOCK_TABLE, TRAUMA_TABLE, SanityMixin

### Community 7 - "esc"
Cohesion: 0.06
Nodes (101): CommandConsole, openCommandConsole(), _applyCommandActorOp(), _applyCommandReq(), applyDetailedCommand(), canManageSquad(), _clampInt(), COMMAND_SETTING (+93 more)

### Community 8 - "gi"
Cohesion: 0.09
Nodes (50): loyalVirtueByKey(), gi(), activeSigns(), applyCleansingPoints(), card(), corOf(), GOD_RU, INSANITY_STEPS (+42 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (79): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+71 more)

### Community 10 - "craft.mjs"
Cohesion: 0.08
Nodes (30): BIO_QLBL, BIO_SKILL_REQ, CAT_GROUPS, MODE_META, openCraftWorkshop(), QUALITY_SHORT, resolveBioSkillBase(), bankFor() (+22 more)

### Community 11 - "sector-system.mjs"
Cohesion: 0.07
Nodes (76): bodiesListHTML(), bodyDossierHTML(), bodyIcon(), bodyLook(), bodySize(), CLOUD_SPRITE, hashStr(), hoverAttrs() (+68 more)

### Community 12 - "constants/ship.mjs"
Cohesion: 0.06
Nodes (40): CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES, crossedThresholds() (+32 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.14
Nodes (23): CreationMixin, cleanGearName(), composeCreationGearRaw(), EXTRA_GEAR_ALIASES, extractGearRequests(), GEAR_PACK_NAMES, GearGrantCreationMixin, gearPackIdsForKind() (+15 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.06
Nodes (66): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyActiveEffectsToDerived(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps() (+58 more)

### Community 15 - "helpers/powers.mjs"
Cohesion: 0.09
Nodes (40): condIconHTML(), CONDITION_ICONS, gearNameRu(), DISC_COLOR, discColor(), PSY_ICON, PSY_TARGETED, splitName() (+32 more)

### Community 16 - "html.mjs"
Cohesion: 0.09
Nodes (32): publishAttackCard(), calcStormMultiplier(), resolveAttackHit(), rollPsyOpposed(), applyDamageDiceMods(), buildPropertyChatBlock(), buildTargetEffectButtons(), fillRating() (+24 more)

### Community 17 - "step-origin-align.mjs"
Cohesion: 0.05
Nodes (96): ALIGN_ART, ALIGNS, ARCH_ART, archByRace(), archetypesFor(), archGroupOf(), BRANCH_RESTRICTED_FOLDERS, CH (+88 more)

### Community 18 - "apps/veil.mjs"
Cohesion: 0.05
Nodes (56): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), SIGIL_RUNES, _tarotSlots(), DEMON_INF_FORMULAS, DEMON_WEAPON_COMMON (+48 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (54): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+46 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (38): ADDON_LIB, _bezier(), BODY_DIRS, BODY_TYPES, bodyDir(), bodyKey(), brainGlyph(), buildBodyLayers() (+30 more)

### Community 21 - "helpers/utils.mjs"
Cohesion: 0.10
Nodes (32): beginTargeting(), endTargeting(), tokenAt(), getTurnBudget(), isAutoCombatResolveOn(), setTurnBudget(), spendAP(), _getCompatibleAmmo() (+24 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (49): parseShipProps(), ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0 (+41 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (46): AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, classicRecord(), CULT_ROLES, CULTS, DRU_C (+38 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.11
Nodes (36): execSceneTeleport(), _inFlightTeleport, _nexusNotify(), openSceneNexus(), SceneNexus, ensureTwilightHookScenes(), defaultEnv(), addSceneToGroup() (+28 more)

### Community 25 - "._onClick"
Cohesion: 0.11
Nodes (15): currentScene(), readVeil(), veilContainerLabel(), VeilMystic, veilShift(), veilSigil(), writeVeil(), lookupAversion() (+7 more)

### Community 26 - "vehicle/context.mjs"
Cohesion: 0.07
Nodes (42): barColor(), clip(), pct(), ROLE_ICON, VEH_TPL, vehicleHudData(), ARMOUR_SIDES, CHASSIS_MANOEUVRE_BONUS (+34 more)

### Community 27 - "power-armour-history.mjs"
Cohesion: 0.16
Nodes (35): powerArmourCohesionMod(), actorMatchesChaosGod(), ARMOUR_HISTORY_ALL, ARMOUR_HISTORY_BY_ID, ARMOUR_HISTORY_TABLE_ROLL, ARMOUR_HISTORY_TABLES, CHAOS_GOD_OPTIONS, createEmptyArmorHistoryEffects() (+27 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.08
Nodes (20): AELDARI_FULL_GEAR, G(), _GEAR_LIBRARY, GEAR_LIBRARY, AM, AST, AST_R, AST_W (+12 more)

### Community 29 - "aeldari-path-engine.mjs"
Cohesion: 0.09
Nodes (36): FORBIDDEN_COR_X, LOST_CHANCE, PATH_BOOK, PATH_RULES, REOPEN_LOST_CHANCE, ANY_SPEC, clipEnName(), EN_FLAT (+28 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (34): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, openEnvironment(), refreshEnvWidget(), _widgetHTML(), _wireEnvDrag() (+26 more)

### Community 31 - "ablative-undo.mjs"
Cohesion: 0.11
Nodes (41): actorEffectsList(), addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), canEditActor(), captureActorDamageState(), computeActorActiveAeAblative(), consumeAblativeLayers() (+33 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.10
Nodes (63): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+55 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (39): applyNightOp(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction(), atramentar() (+31 more)

### Community 34 - "characteristics.mjs"
Cohesion: 0.06
Nodes (80): _actorXpProgress(), AELDARI_CORE_RACES, AELDARI_PSY_DISCIPLINES, AELDARI_PSY_DISCIPLINES_LOW, ALIGN_LABEL, applyRacialAffinity(), aptitudeCat(), _branchTokens() (+72 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "ship-sheet.mjs"
Cohesion: 0.11
Nodes (17): SHIP_TYPES, ShipActionsCombatMixin, ICO, bindCrewCargoDefileListeners(), ShipCrewCargoDefileMixin, bindHangarListeners(), ShipHangarCraftMixin, bindOfficerEditListeners() (+9 more)

### Community 37 - "tab.mjs"
Cohesion: 0.16
Nodes (44): nightCard(), nlOrigin(), originByRoll(), originTraitData(), isClawLord(), hasTalent(), isCloaked(), nlBlood() (+36 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.12
Nodes (28): getEngineDefsForActor(), actorHasElite(), extractTraitRating(), getSetting(), bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS (+20 more)

### Community 39 - "psychic-powers-library.mjs"
Cohesion: 0.09
Nodes (33): parsePsyProps(), AELDARI_PSY_RAW, addCharBonus(), addCondition(), addTestMod(), addUniqueTag(), CHAR_TOKEN_MAP, cleanFormula() (+25 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.09
Nodes (58): AP_ZONES, armourRows(), baseFiltered(), browse(), byId(), catalog(), catalogView(), CHARS (+50 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.09
Nodes (33): BOOK_KEY_ALIASES, BOOK_NAMES, BOOK_ROOTS, bookOf(), BOOKS, cleanEmpty(), ensurePackFolders(), inSet() (+25 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.16
Nodes (23): buildBestiaryItems(), clone(), createBestiaryActor(), createBestiaryHorde(), defaultSceneCenter(), _docIndex, estimateRecordSoak(), expandTokens() (+15 more)

### Community 43 - "legacy-sheet.mjs"
Cohesion: 0.12
Nodes (26): DEFERRED_TEMPLATES, ensureActorTabTemplate(), ensureItemPartTemplate(), ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded (+18 more)

### Community 44 - "NativeDomList"
Cohesion: 0.06
Nodes (11): _collectNodes(), _eventProxy(), _getRecords(), _kebabToCamel(), _listenerStore, _matchesSelector(), NativeDomList, _normSelector() (+3 more)

### Community 45 - "world-sync.mjs"
Cohesion: 0.12
Nodes (38): isManagedImg(), inferMechSlug(), itemHasMech(), MECH_SLUGS, normalizeSlug(), formatEliteSummary(), ACTOR_SYNC_KEYS, addToBucket() (+30 more)

### Community 46 - "common.mjs"
Cohesion: 0.14
Nodes (50): SHIELD_TYPES, _ELDAR_SHIELDS, ELDAR_SHIELDS, _SHIELD_COMPENDIUM, SHIELD_COMPENDIUM, DEF_FX, VEHICLE_TRAITS, registerActorSeeders() (+42 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (18): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+10 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.11
Nodes (34): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), getDeterministicNoiseOffset(), getSharedAudioContext(), isAudioContextReady(), MIN_ATTACK_SEC, MIN_BURST_DUR_SEC (+26 more)

### Community 49 - "craft.mjs"
Cohesion: 0.10
Nodes (23): _twinLinkByName(), applyCatalogOverlay(), applyItemPatch(), applyRawShieldPatch(), clonePatchValue(), dedupKey(), isEmptyAutomationValue(), lookupPatch() (+15 more)

### Community 50 - "VeilMystic"
Cohesion: 0.11
Nodes (33): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+25 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.09
Nodes (56): ATTRS, faIconize(), flushQueue(), GI_PATH, giUrl(), hasEmoji(), iconize(), iconizeHtml() (+48 more)

### Community 52 - "isAeldariBranch"
Cohesion: 0.06
Nodes (34): CharGenCommitMixin, evaluateFateRoll(), parseFateRollTable(), walksPaths(), clearPrefixedPicks(), autoFillChoiceSpecs(), CharGenStateDraftMixin, cleanPickMap() (+26 more)

### Community 53 - "systems-overview.mjs"
Cohesion: 0.12
Nodes (17): _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openSystemsOverview(), _populated(), RAW_KEYS, refreshSystemsOverview() (+9 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.11
Nodes (22): DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS, DP_GODS_MAP, DP_IMMORTALITY (+14 more)

### Community 55 - "shared.mjs"
Cohesion: 0.09
Nodes (22): SKILL_SPECIALTY_RU, cleanNorm(), PickerMixin, applyMixins(), CREATION_ROLL_CHARS, describeTalentEntry(), _EN_GROUP, _EN_SKILL (+14 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.21
Nodes (35): distScale(), fleetList(), chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview(), inspRegion() (+27 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.11
Nodes (23): SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, CATEGORY_BASE_SIZE, CATEGORY_ICON, CATEGORY_SIZE_EXCEPTIONS (+15 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (27): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+19 more)

### Community 59 - "loadCanonicalCatalog"
Cohesion: 0.08
Nodes (21): AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT, WT_FLAME (+13 more)

### Community 60 - "init.mjs"
Cohesion: 0.22
Nodes (25): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), CORE_ELITE_ENGINES, createEliteEngineHubClass(), detectStageFromActorItems() (+17 more)

### Community 61 - "gi"
Cohesion: 0.11
Nodes (33): feastOfFearActive(), lightOf(), md(), myActor(), nlCulture(), nlData(), sceneState(), terrorOf() (+25 more)

### Community 62 - "hotbar-macros.mjs"
Cohesion: 0.21
Nodes (24): buildHotbarMacroSpec(), buildWrappedApiCall(), canRunMacroForActor(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS, denyMacroPermission(), executeCustomAction() (+16 more)

### Community 64 - "forgeCatalog"
Cohesion: 0.22
Nodes (18): ability(), aeldariEntries(), asVariant(), baseSystem(), CH(), commonEntries(), drukhariEntries(), forgeCatalog() (+10 more)

### Community 65 - "character.mjs"
Cohesion: 0.07
Nodes (32): AELDARI_BOOK_VEHICLES, AELDARI_BOOK_WEAPONS, AELDARI_FACTION_RULES, applyVehicleCatalogOverlay(), HR_DAEMON_SHELL_VEHICLES, FOLDER_FACTION, _VEHICLE_LIBRARY, VEHICLE_LIBRARY (+24 more)

### Community 66 - "elite-view.mjs"
Cohesion: 0.16
Nodes (23): hasChargenIcon(), eliteEmblemUrl(), parseEliteBaseXp(), eliteCharParts(), displayName(), eliteCard(), eliteCost(), eliteDossier() (+15 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.18
Nodes (23): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+15 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.13
Nodes (27): ALL_GEAR_CATEGORIES, buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder(), docNameCandidates(), evaluateCandidateMatch() (+19 more)

### Community 69 - "state-storage.mjs"
Cohesion: 0.14
Nodes (42): ATLAS_KEYS, BASE_DIAG, blankAtlas(), buildNormalizedEnvelope(), CANVAS_PRESETS, clampSize(), clone(), createAtlasInEnvelope() (+34 more)

### Community 70 - "implants.mjs"
Cohesion: 0.07
Nodes (20): _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0, AELDARI_WRAITHBONE_IMPLANTS, BIONICS, CYBERNETICS (+12 more)

### Community 71 - "ship-blueprint.mjs"
Cohesion: 0.11
Nodes (26): clampQuality(), effectiveWeapon(), O_GOOD, QUALITY_LABELS, QUALITY_SP, QUALITY_WEAPON_TYPES, qualityClass(), qualityOptionsFor() (+18 more)

### Community 72 - "sector-fleet.mjs"
Cohesion: 0.17
Nodes (22): auspexScanBody(), crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), formulaRange(), inaccurate() (+14 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.08
Nodes (18): freeTalentPoolOptions(), isAeldari(), isBoldBranchTalent(), isEliteOnlyTalent(), isNoAlignRace(), AELDARI_WT_PRIORITY, CharGenTrainingPowersMixin, FLAT_SKILL_EN (+10 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.11
Nodes (22): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton() (+14 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.13
Nodes (16): _canEditActor(), openRigManager(), _resolveActor(), _rigIdOfLoc(), RigManager, _rigWinId(), wouldCreateCycle(), openRigManager() (+8 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.07
Nodes (42): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, computePathPassives(), classifyImplant(), fieldModeEffects(), CLONE_FIELD_TABLE (+34 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.10
Nodes (20): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+12 more)

### Community 78 - "bestiary-tyranids.mjs"
Cohesion: 0.12
Nodes (17): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+9 more)

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.14
Nodes (20): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE (+12 more)

### Community 80 - "implants.mjs"
Cohesion: 0.16
Nodes (4): ASSET(), dpGodMeta(), DP_SIGILS, WarhammerDemonPrinceSheet

### Community 81 - "steps"
Cohesion: 0.07
Nodes (26): GH_TOKEN, REPO, TAG, tag, jobs, release, name, on (+18 more)

### Community 82 - "psy-effects.mjs"
Cohesion: 0.08
Nodes (55): CRITICAL_TABLES, getCriticalEffect(), rollAttackDamages(), _actorEffects(), _actorItems(), ALLOWED_PSY_KINDS, applyPsyEffectToActor(), buildPsyActionButtonsHtml() (+47 more)

### Community 83 - "imperialEntries"
Cohesion: 0.20
Nodes (19): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+11 more)

### Community 84 - "ship-hud.mjs"
Cohesion: 0.19
Nodes (30): hubResourcePill(), shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit() (+22 more)

### Community 85 - "auto-combat.mjs"
Cohesion: 0.08
Nodes (49): registerAutoCombat(), runWithoutAPSpend(), registerDamageRelay(), registerPsySocketHandler(), CONDITION_LEVEL_FIELD, clamp(), compactCard(), compactChatCards() (+41 more)

### Community 86 - "actor-sheet.mjs"
Cohesion: 0.07
Nodes (49): firstMissingChoice(), addMod(), AELDARI_BRANCHES, AELDARI_MAIN_STATS, AELDARI_PSY_DISCIPLINES_BY_BRANCH, buildExoditeWorldOptions(), checkDrukhariOriginRestrictions(), computeAeldariOriginBundle() (+41 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.07
Nodes (29): AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY, FX0, godFromReq(), GODS (+21 more)

### Community 88 - "abilities.mjs"
Cohesion: 0.06
Nodes (37): CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts(), buildChapterOptions(), buildCultureLegionOptions(), buildLegionOptions() (+29 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.09
Nodes (22): _canEditActor(), ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, _resolveActor(), ruName() (+14 more)

### Community 90 - "escHtml"
Cohesion: 0.19
Nodes (16): CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, chargenIconUrl(), ICONS, PAINTERLY_MAP, CHAOS_ICONS, cogRing() (+8 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 92 - "core/utils.mjs"
Cohesion: 0.21
Nodes (22): actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), handleTurnEndAutomation(), handleTurnStartAutomation() (+14 more)

### Community 93 - "automation/init.mjs"
Cohesion: 0.07
Nodes (75): addSceneControlTools(), registerSceneControlButtons(), actorInstanceKey(), applyExoditeBeastSuppression(), calcOwnerReactions(), canEditActor(), computeSharedInitiativeOrder(), CONDITION_COUNTERS (+67 more)

### Community 94 - "constants/items.mjs"
Cohesion: 0.10
Nodes (28): buildDisciplineContext(), PSY_DISCIPLINES, TECH_DISCIPLINES, AVAILABILITY, DRUG_CATEGORIES, DRUG_CHAR_KEYS, DRUG_CONDITIONS, DRUG_DELIVERY (+20 more)

### Community 95 - "infamy-points.mjs"
Cohesion: 0.12
Nodes (26): abilityFor(), abilityPointCost(), DEAD_MIGHT_ABILITIES, deadMightContext(), infamyContext(), infamyRowCost(), infOf(), ipCard() (+18 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.18
Nodes (7): GOD_BAG, GODS, _overlay, rand(), VeilOverlay, WORDS, WARP_GODS_MAP

### Community 97 - "nightlords/boot.mjs"
Cohesion: 0.14
Nodes (25): nightSector(), actorEliteList(), hasElite(), activeCon(), cid(), nightButtonVisible(), nightFearMods(), sid() (+17 more)

### Community 98 - "bestiary-portraits.mjs"
Cohesion: 0.29
Nodes (12): syncExistingBestiaryArt(), ART_FALLBACK, BESTIARY_ART_KEYS, bestiaryArtKey(), bestiaryTokenDim(), isAstartesBestiaryRecord(), isPlaceholderArt(), P() (+4 more)

### Community 99 - "elite.mjs"
Cohesion: 0.10
Nodes (24): _twinDeleting, _twinLookup(), HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost() (+16 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.13
Nodes (14): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), applyEffectsBlock(), applyGrantedTraits(), prepareVehicleData(), readDriverOperateTotal() (+6 more)

### Community 101 - "._base"
Cohesion: 0.30
Nodes (18): clawSection(), clawState(), combatId(), FRESH(), give(), _giveBusy, givenNow(), infBonus() (+10 more)

### Community 102 - "tech-powers-library.mjs"
Cohesion: 0.17
Nodes (11): parseTechHeader(), ANI, CYB, DISC_BY_FOLDER, MOT, NOO, SUBTYPE_FIX, TC() (+3 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.15
Nodes (20): toTalentSlug(), cruelDesireReactions(), eldarAgilityBonus(), _ensureTalentIndexes(), _foldKey(), hasEldarWeaponTraining(), masterOfPainDiscount(), ownedTalents() (+12 more)

### Community 104 - "render.mjs"
Cohesion: 0.31
Nodes (19): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+11 more)

### Community 106 - "navigator-houses.mjs"
Cohesion: 0.21
Nodes (6): NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY, NAVIGATOR_MUTATIONS, navigatorHouseByKey(), navigatorMutationForRoll(), PowersCreationMixin

### Community 107 - "diseases.mjs"
Cohesion: 0.22
Nodes (7): CORE_DISEASE_LIBRARY, DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY, DISEASE_TYPES, BLOOM_STRAINS, HR_DISEASE_LIBRARY

### Community 108 - "journal-import.mjs"
Cohesion: 0.13
Nodes (41): bbox(), blobPoly(), boxHit(), centroid(), clipHalf(), dist(), distToEdge(), distToSeg() (+33 more)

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
Cohesion: 0.16
Nodes (7): pathStepsUsed(), requiredPathKeys(), CharGenOriginAlignMixin, fmtSigned(), shortSnippet(), originByKey(), originsFor()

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
Cohesion: 0.10
Nodes (36): wire(), applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), isLethalCritEffect(), OP_LABEL (+28 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.18
Nodes (14): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+6 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "quality.mjs"
Cohesion: 0.09
Nodes (34): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast(), WRAITH_MODES (+26 more)

### Community 121 - "character/attack.mjs"
Cohesion: 0.11
Nodes (47): runSingleHandAttack(), _executeAttackRoll(), buildAttackProfile(), MELEE_MODES, autoResolveAttackMessage(), calcMaxAP(), calcMaxReactions(), chooseBestDefense() (+39 more)

### Community 122 - "vehicle-sheet.mjs"
Cohesion: 0.14
Nodes (9): VEHICLE_AIM_TARGETS, computeTargetVehicleDefense(), sgn(), showVehicleFireDialog(), bindVehicleCrewListeners(), handleDropActor(), migrateLegacyCrew(), persistVehicleStations() (+1 more)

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

### Community 126 - "preset-silence-reach.mjs"
Cohesion: 0.16
Nodes (19): body(), buildSilenceReachBlueprint(), docId(), emptyRes(), ensureActorFolder(), ensureFolder(), ensureTwilightHookJournal(), HOOK_ART (+11 more)

### Community 127 - "bestiary-expanded-galaxy.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 128 - "editor-wire.mjs"
Cohesion: 0.11
Nodes (56): atlasSize(), fitViewRect(), maxZoomW(), initSectorDrawer(), deleteSel(), doSearch(), editSel(), finishPolygon() (+48 more)

### Community 129 - "ship-combat.mjs"
Cohesion: 0.10
Nodes (22): getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE, SHIP_HISTORIES (+14 more)

### Community 130 - "boot/init.mjs"
Cohesion: 0.10
Nodes (23): refreshVeilWindow(), registerCritFx(), AMMO_CATEGORIES, APT_STEMS, APTITUDES, IMPROVEMENT_BONUS, IMPROVEMENTS, SKILL_RANKS (+15 more)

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
Cohesion: 0.08
Nodes (47): ARMOR_PARTS, armorColor(), CHAR_TYPES, clamp(), HUD_TYPES, hudActor(), _hudActorKey(), hudData() (+39 more)

### Community 135 - "gear-localization.mjs"
Cohesion: 0.32
Nodes (6): GEAR_NAME_ALIASES, gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES, normalizeGearName()

### Community 136 - "packDocs"
Cohesion: 0.13
Nodes (21): clearBestiaryPackCache(), badgesOf(), BOOK_SHORT_LABELS, descriptionOf(), DISEASE_GOD_LABELS, DISEASE_SEV_LABELS, DISEASE_TYPE_LABELS, folderLabel() (+13 more)

### Community 138 - "throne.mjs"
Cohesion: 0.11
Nodes (25): GOD_CLAIM_TEXT, GOD_TYRANNY, GUARD_REGIMENTS, LOYAL_MINDSETS, LOYALIST_ELITES, LOYALIST_ORIGINS, LOYALIST_TALENTS_LIBRARY, LOYALIST_TRAITS_LIBRARY (+17 more)

### Community 139 - "ship/context.mjs"
Cohesion: 0.17
Nodes (19): buildCargoTypeOptions(), cargoRarity(), crewActionsPerSR(), getCargoType(), moralePerInfluence(), CRAFT_KINDS, schemImage(), ARC_ABBR (+11 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "esc"
Cohesion: 0.07
Nodes (60): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), wireVehicleHud(), sceneVeilTotal(), openBattleHQ(), evasionOutcome() (+52 more)

### Community 142 - "chat-resolution.mjs"
Cohesion: 0.23
Nodes (18): computeRemainingHits(), extractAttackHits(), handleDefenseFromCard(), saveAttackResolution(), markDead(), applyDamageToToken(), damageCandidates(), showApplyDamageDialog() (+10 more)

### Community 143 - "shield.mjs"
Cohesion: 0.27
Nodes (17): _deactivatePatch(), _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg(), _shieldNatureIcon(), _shieldNatureLabel(), _shieldTypeLabel() (+9 more)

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
Nodes (17): ALL_KEYS, STA_KEYS, VITAL_MAX_STAGE, vitalCharMods(), VITALS, VITALS_MAP, vitalStage(), IMPL_CAT (+9 more)

### Community 148 - "cogitator-audio.mjs"
Cohesion: 0.15
Nodes (22): applyMotionMode(), COGITATOR_CUES, CogitatorAudio, CUE_LEVEL_TRIM, _customBuffers, effectiveCueGain(), _freshMessages, initCogitatorAudio() (+14 more)

### Community 149 - "CogitatorConsole"
Cohesion: 0.20
Nodes (4): bootLines(), CogitatorConsole, getCog(), secLabel()

### Community 150 - "sector-drawer.mjs"
Cohesion: 0.11
Nodes (34): focusSystemOnMap(), refreshSectorDrawer(), toggleSectorDrawer(), renderCartouche(), renderHead(), renderLegend(), renderOverlays(), renderSystemLayer() (+26 more)

### Community 151 - "_at"
Cohesion: 0.47
Nodes (10): _at(), _f(), limbActuator(), limbBand(), limbCables(), limbGlyph(), limbPiston(), limbTerminal() (+2 more)

### Community 153 - "WhDialog"
Cohesion: 0.16
Nodes (9): normalizeClasses(), parseIconClass(), resolveDialogV2(), WhDialog, wrapHtml(), FACTION_LABELS, bucketOf(), FILTER_BUCKETS (+1 more)

### Community 155 - "cogitator.mjs"
Cohesion: 0.12
Nodes (27): buildCogStyle(), castShow(), CogCast, cogRoot(), _consoles, defaultCogitator(), escapeRegex(), isCog() (+19 more)

### Community 156 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (13): BIO_OUTCOMES, BIO_TARGET_MAP, BIO_TARGET_QUALITY, BIO_TEST_SKILLS, biomassFor(), cyclesFor(), failQuality(), Q_ORDER (+5 more)

### Community 157 - "select-skin.mjs"
Cohesion: 0.21
Nodes (24): buildOptionsDOM(), closeSelectPopup(), commitOption(), COPY_VARS, ensurePopup(), findNextEnabled(), initSelectSkin(), isOptionDisabled() (+16 more)

### Community 158 - "listeners-rules.mjs"
Cohesion: 0.31
Nodes (10): formatGearEffectChips(), formatTraitEffectChips(), normGearKey(), RULE_TAG_LABELS, sgn(), bindVehicleRulesListeners(), installAvailableGear(), openOptionOrVariantDialog() (+2 more)

### Community 159 - "CharGenGearDossierMixin"
Cohesion: 0.23
Nodes (3): gearPointCost(), truebornBonusGp(), CharGenGearDossierMixin

### Community 160 - "item-icons.mjs"
Cohesion: 0.18
Nodes (13): applyShipIdentity(), _buildShipTokenDiff(), _isSystemShipArt(), AMMO_CAT_ICON, DRUG_CAT_ICON, isGenericImg(), itemIconFor(), meleeFormIcon() (+5 more)

### Community 161 - "CogitatorManager"
Cohesion: 0.21
Nodes (9): CogitatorManager, cogSubfolders(), createCogitator(), ensureCogRoot(), openCogitator(), openCogitatorManager(), quickGenerate(), _refreshManager() (+1 more)

### Community 162 - "initiative.mjs"
Cohesion: 0.29
Nodes (12): _actorItemsList(), _aeInitDelta(), autoRollInitiative(), ELDAR_INIT_RACES, hasEldarTripleInit(), initiativeDiceFormula(), initiativePlan(), isKnife() (+4 more)

### Community 163 - "PF"
Cohesion: 0.25
Nodes (11): dmgFormula(), dtParse(), M(), parseProps(), PF(), PSTAFF(), PSTAFF5(), PSTAFF_R() (+3 more)

### Community 164 - "power-armour.mjs"
Cohesion: 0.23
Nodes (11): DEFAULT_TALENT_MOD, isPowerArmourFearless(), powerArmourAttackCtxProvider(), powerArmourFearMods(), powerArmourRollFxProvider(), powerArmourTestModProvider(), pushProviderOnce(), registerPowerArmourProviders() (+3 more)

### Community 165 - "intoxication.mjs"
Cohesion: 0.31
Nodes (7): DETOX, excessIntox(), INTOX_TABLE, intoxEffects(), metabolismLevel(), PAIN_PER_TOXICITY, ZERO_TOXICITY_NOTE

### Community 167 - "apps/chargen.mjs"
Cohesion: 0.08
Nodes (22): applyCharShifts(), APT_CHAR_ICON, APT_CHAR_KEYS, APT_MAX, APT_PRESETS, APT_SPEC_META, POINT_BUY_MAX, POINT_BUY_MIN (+14 more)

### Community 168 - "warhammer-dbc.mjs"
Cohesion: 0.29
Nodes (3): applyOnAdd(), onAddFx(), TALENT_MECH

### Community 169 - "hand-shield.mjs"
Cohesion: 0.39
Nodes (7): ALL_LOCS, equippedWeapons(), isHandShield(), LOC, parseShieldZones(), shieldArmorByLocation(), shieldCoverageLabel()

### Community 171 - "archetype-art.mjs"
Cohesion: 0.15
Nodes (10): CharGenApp, openCharGen(), archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS (+2 more)

### Community 172 - "ritual-presets.mjs"
Cohesion: 0.40
Nodes (5): applyRitualPreset(), CH, RITUAL_PRESETS, SPEC_SYN, specMatches()

### Community 183 - "CraftWorkshop"
Cohesion: 0.19
Nodes (6): _crafterChoices(), CraftWorkshop, _newProject(), templateSuccesses(), bankFromTable(), craftIcon()

### Community 184 - "WarhammerSettingsApp"
Cohesion: 0.21
Nodes (4): nowTimeStr(), readAllValues(), SystemSettingsMenuLauncher, WarhammerSettingsApp

### Community 188 - "token-variants.mjs"
Cohesion: 0.53
Nodes (8): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager()

### Community 192 - "systems-ctx.mjs"
Cohesion: 0.21
Nodes (9): setCourse(), canCommand(), planCourse(), ROUTE_KINDS, collectSystemsPartition(), handleSectorFleetSocket(), systemsData(), _diaryQueues (+1 more)

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `esc` to `action-wheel.mjs`, `elite-become.mjs`, `protectorate-engine.mjs`, `sanity.mjs`, `esc`, `gi`, `craft.mjs`, `sector-system.mjs`, `constants/ship.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `helpers/powers.mjs`, `html.mjs`, `step-origin-align.mjs`, `apps/veil.mjs`, `library.mjs`, `helpers/utils.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `power-armour-history.mjs`, `aeldari-path-engine.mjs`, `tracker.mjs`, `ablative-undo.mjs`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `characteristics.mjs`, `packDocs`, `ship-sheet.mjs`, `tab.mjs`, `apps/veil.mjs`, `legacy-sheet.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `isAeldariBranch`, `systems-overview.mjs`, `systems-overview.mjs`, `shared.mjs`, `inspector.mjs`, `loadCanonicalCatalog`, `init.mjs`, `gi`, `hotbar-macros.mjs`, `elite-view.mjs`, `libraries.mjs`, `apps/environment.mjs`, `sector-fleet.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `psy-effects.mjs`, `ship-hud.mjs`, `auto-combat.mjs`, `actor-sheet.mjs`, `abilities.mjs`, `infamy-points.mjs`, `escHtml`, `core/utils.mjs`, `automation/init.mjs`, `constants/items.mjs`, `infamy-points.mjs`, `nightlords/boot.mjs`, `elite.mjs`, `._base`, `talent-mechanics.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `journal-import.mjs`, `psy-constructor.mjs`, `CharGenOriginAlignMixin`, `damage.mjs`, `quality.mjs`, `character/attack.mjs`, `vehicle-sheet.mjs`, `bestiary-tyranids.mjs`, `editor-wire.mjs`, `boot/init.mjs`, `hud.mjs`, `packDocs`, `throne.mjs`, `ship/context.mjs`, `chat-resolution.mjs`, `shield.mjs`, `skills-grant.mjs`, `CogitatorConsole`, `sector-drawer.mjs`, `WhDialog`, `cogitator.mjs`, `listeners-rules.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `CharGenEventsComboMixin`, `apps/chargen.mjs`, `WarhammerHordeSheet`, `archetype-art.mjs`, `DialogMixin`, `CraftWorkshop`, `token-variants.mjs`?**
  _High betweenness centrality (0.425) - this node is a cross-community bridge._
- **Are the 73 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 73 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.1125886524822695 - nodes in this community are weakly interconnected._
- **Why does `NativeDomList` connect `NativeDomList` to `legacy-sheet.mjs`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Should `houserule-daemon-shells.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Why does `WarhammerDaemonSheet` connect `bestiary-tyranids.mjs` to `boot/init.mjs`, `shared.mjs`, `esc`, `psychic-powers-library.mjs`?**
  _High betweenness centrality (0.012) - this node is a cross-community bridge._
- **Should `elite-become.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.12462462462462462 - nodes in this community are weakly interconnected._