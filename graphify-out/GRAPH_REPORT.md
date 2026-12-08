# Graph Report - warhammer-dbc  (2026-12-08)

## Corpus Check
- 518 files · ~2,006,840 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 237 file(s) not represented in the graph (top: .woff2 78, .hbs 60, (none) 51)

## Summary
- 5562 nodes · 17223 edges · 181 communities (171 shown, 10 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 241 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `60d57a97`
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
- context.mjs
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
- actions-combat.mjs
- saint.mjs
- ship-tokens.mjs
- ship-forge.mjs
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
- psy-effects.mjs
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
- ammo-library.mjs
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
- packDocs
- forgeCatalog
- guide.mjs
- loadCanonicalCatalog
- elite.mjs
- tech-powers-library.mjs
- ._base
- minion-manager.mjs
- talent-mechanics.mjs
- render.mjs
- WarhammerStarSystemSheet
- tech-powers-library.mjs
- toad-rules.mjs
- journal-import.mjs
- index.mjs
- twilight-hook-npcs.mjs
- psy-constructor.mjs
- app.mjs
- CharGenOriginAlignMixin
- bestiary-expanded-xenos.mjs
- bestiary-nurgle.mjs
- warhammer-dbc.mjs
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
- craft-workshop.mjs
- shield.mjs
- constants/weapon-properties.mjs
- psyker-tables.mjs
- nightlords-data.mjs
- diseases.mjs
- cogitator-audio.mjs
- CogitatorConsole
- scroll-keeper.mjs
- _at
- WhDialog
- CraftWorkshop
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- listeners-rules.mjs
- CharGenGearDossierMixin
- item-sheet.mjs
- CogitatorManager
- vehicle-hud.mjs
- PF
- drukhari-factions.mjs
- PickerMixin
- CharGenEventsComboMixin
- CharGenCharsAptitudesMixin
- P
- gear-localization.mjs
- perf.mjs
- CharGenApp
- ritual-presets.mjs
- refreshHUD
- craft-icons.mjs
- psy-formula.mjs
- aeldari-arsenal-ext.mjs
- fire-dialog.mjs
- prepareVehicleContext
- scaleBestiaryRecord
- veil-icons.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 554 edges
2. `applyChatMode()` - 150 edges
3. `chatMode()` - 141 edges
4. `evalTest()` - 86 edges
5. `buildAutomationApi()` - 75 edges
6. `rollIcon()` - 66 edges
7. `testOpts()` - 65 edges
8. `wireSectorDrawer()` - 59 edges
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
- `renderRulerBanner()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/map-render.mjs → module/apps/sector/geometry.mjs

## Import Cycles
- None detected.

## Communities (181 total, 10 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.11
Nodes (47): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, charSectors(), chipHtml(), clampPanelToViewport(), clearArcs() (+39 more)

### Community 1 - "houserule-daemon-shells.mjs"
Cohesion: 0.08
Nodes (26): BRASS_RUNES_RULE, clipParse(), DEF_GEAR_FX, dmgFormula(), dsParse(), dtParse(), DW(), F_KHORNE (+18 more)

### Community 2 - "context-combat.mjs"
Cohesion: 0.17
Nodes (16): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldModeEffects(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast() (+8 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.07
Nodes (85): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+77 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (82): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+74 more)

### Community 6 - "actor-sheet.mjs"
Cohesion: 0.08
Nodes (41): sceneVeilTotal(), rollPsyOpposed(), APT_STEMS, CHARACTERISTICS, DISORDER_LIBRARY, FEAR_RATINGS, lookupTable(), MENTAL_DISORDERS (+33 more)

### Community 7 - "esc"
Cohesion: 0.06
Nodes (100): CommandConsole, openCommandConsole(), _applyCommandActorOp(), _applyCommandReq(), applyDetailedCommand(), canManageSquad(), _clampInt(), COMMAND_SETTING (+92 more)

### Community 8 - "saint.mjs"
Cohesion: 0.12
Nodes (39): ipCard(), loyalVirtueByKey(), gi(), burnFate(), DialogV2(), divineProtection(), grantOmen(), infBase() (+31 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (77): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+69 more)

### Community 10 - "craft.mjs"
Cohesion: 0.10
Nodes (17): bankFor(), buildAvailableSkills(), computeCombined(), CRAFT_CATEGORIES, CRAFT_FLAT, CRAFT_GROUPS, CRAFT_QUALITY, CRAFT_TOOLS (+9 more)

### Community 11 - "sector-system.mjs"
Cohesion: 0.09
Nodes (42): ALLEGIANCE, ATMOSPHERE_PRESENCE, ATMOSPHERE_TYPE, BODY_SIZES, BODY_TYPES, CLIMATE, GRAVITY, HABITABILITY (+34 more)

### Community 12 - "context.mjs"
Cohesion: 0.07
Nodes (43): buildCargoTypeOptions(), CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES (+35 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.13
Nodes (25): _twinDeleting, _twinLinkByName(), _twinLookup(), packIndex(), CreationMixin, cleanGearName(), extractGearRequests(), GEAR_PACK_NAMES (+17 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.06
Nodes (58): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps(), applyFrenzyCore() (+50 more)

### Community 15 - "helpers/powers.mjs"
Cohesion: 0.09
Nodes (41): condIconHTML(), CONDITION_ICONS, gearNameRu(), DISC_COLOR, discColor(), PSY_ICON, PSY_TARGETED, splitName() (+33 more)

### Community 16 - "RaceLegionCreationMixin"
Cohesion: 0.16
Nodes (4): betcherSpitData(), RaceLegionCreationMixin, ruSkillString(), _splitTopLevelOr()

### Community 17 - "step-origin-align.mjs"
Cohesion: 0.07
Nodes (57): ALIGN_ART, ALIGNS, APT_CHAR_ICON, APT_CHAR_KEYS, APT_MAX, APT_PRESETS, APT_SPEC_META, ARCH_ART (+49 more)

### Community 18 - "apps/veil.mjs"
Cohesion: 0.05
Nodes (55): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), SIGIL_RUNES, _tarotSlots(), SKILL_RANKS, degreesOfSuccess() (+47 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (56): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+48 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (13): ADDON_LIB, BODY_DIRS, BODY_TYPES, CAT_COLORS, IMPLANT_KINDS, JOINTS, LIMB_BY_BODY, LIMB_OUTLINE (+5 more)

### Community 21 - "auto-combat.mjs"
Cohesion: 0.10
Nodes (48): chooseAccurateBestDefense(), autoResolveAttackMessage(), calcMaxAP(), calcMaxReactions(), chooseBestDefense(), computeRemainingHits(), extractAttackHits(), getCombatantForActor() (+40 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (47): ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0, GROUP_SKILL_KEY (+39 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (43): AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, classicRecord(), CULT_ROLES, CULTS, DRU_C (+35 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.11
Nodes (34): execSceneTeleport(), _inFlightTeleport, _nexusNotify(), openSceneNexus(), SceneNexus, ensureTwilightHookScenes(), defaultEnv(), addSceneToGroup() (+26 more)

### Community 25 - "._onClick"
Cohesion: 0.12
Nodes (16): currentScene(), readVeil(), veilContainerLabel(), VeilMystic, veilShift(), veilSigil(), writeVeil(), buildRitualSkills() (+8 more)

### Community 26 - "vehicle/context.mjs"
Cohesion: 0.10
Nodes (28): ARMOUR_SIDES, CHASSIS_MANOEUVRE_BONUS, CHASSIS_TYPES, CREW_ACTIONS, LOCATION_LABEL_TO_KEY, MOUNT_NOTES, REPAIR_CONDITIONS, REPAIR_PACE (+20 more)

### Community 27 - "power-armour-history.mjs"
Cohesion: 0.12
Nodes (43): DEFAULT_TALENT_MOD, isPowerArmourFearless(), powerArmourAttackCtxProvider(), powerArmourFearMods(), powerArmourRollFxProvider(), powerArmourTestModProvider(), pushProviderOnce(), registerPowerArmourProviders() (+35 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.06
Nodes (24): AELDARI_FULL_GEAR, CLONE_FIELD_TABLE, DRUKHARI_GEAR, SHADOW_FIELD, STUB_RULES, G(), _GEAR_LIBRARY, GEAR_LIBRARY (+16 more)

### Community 29 - "aeldari-path-engine.mjs"
Cohesion: 0.10
Nodes (33): FORBIDDEN_COR_X, LOST_CHANCE, PATH_BOOK, PATH_RULES, activeRows(), ANY_SPEC, EN_FLAT, EN_GROUP (+25 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (34): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, openEnvironment(), refreshEnvWidget(), _widgetHTML(), _wireEnvDrag() (+26 more)

### Community 31 - "WarhammerShipSheet"
Cohesion: 0.11
Nodes (43): actorEffectsList(), addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), canEditActor(), captureActorDamageState(), computeActorActiveAeAblative(), consumeAblativeLayers() (+35 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.13
Nodes (52): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+44 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (40): applyNightOp(), hasTalent(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction() (+32 more)

### Community 34 - "pickers.mjs"
Cohesion: 0.10
Nodes (50): ALIGN_LABEL, aptitudeCat(), CHAR_APTITUDES, CHAR_COST, CHAR_STEPS, charAptitudeSet(), charCostXP(), clampIdx() (+42 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "actions-combat.mjs"
Cohesion: 0.07
Nodes (35): getShipCrit(), getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE (+27 more)

### Community 37 - "saint.mjs"
Cohesion: 0.11
Nodes (32): nightSector(), armorColor(), clamp(), hudData(), pctOf(), actorEliteList(), calcEliteXpCost(), eliteMultiplier() (+24 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.13
Nodes (21): bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS, DEFAULT_TALENT_MOD, EXTRA_TALENT_MECH, extractBrutalChargeBonus(), hasAstartesOcculobe() (+13 more)

### Community 39 - "ship-forge.mjs"
Cohesion: 0.15
Nodes (43): nightCard(), nlOrigin(), originByRoll(), originTraitData(), isClawLord(), isCloaked(), nlBlood(), nlFlags() (+35 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.09
Nodes (58): AP_ZONES, armourRows(), baseFiltered(), browse(), byId(), catalog(), catalogView(), CHARS (+50 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.09
Nodes (33): BOOK_KEY_ALIASES, BOOK_NAMES, BOOK_ROOTS, bookOf(), BOOKS, cleanEmpty(), ensurePackFolders(), inSet() (+25 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.11
Nodes (33): buildBestiaryItems(), clearBestiaryPackCache(), clone(), createBestiaryActor(), createBestiaryHorde(), defaultSceneCenter(), _docIndex, estimateRecordSoak() (+25 more)

### Community 43 - "legacy-sheet.mjs"
Cohesion: 0.20
Nodes (15): ensureActorTabTemplate(), ensureItemPartTemplate(), wrapLegacyDom(), _api(), createWhAppBase(), _FallbackBase(), binaryCant(), decorateCogFrame() (+7 more)

### Community 44 - "NativeDomList"
Cohesion: 0.06
Nodes (11): _collectNodes(), _eventProxy(), _getRecords(), _kebabToCamel(), _listenerStore, _matchesSelector(), NativeDomList, _normSelector() (+3 more)

### Community 45 - "world-sync.mjs"
Cohesion: 0.09
Nodes (48): AMMO_CAT_ICON, DRUG_CAT_ICON, isManagedImg(), itemIconFor(), meleeFormIcon(), PSY_DISC, sorceryIcon(), TOAD_ICON (+40 more)

### Community 46 - "common.mjs"
Cohesion: 0.17
Nodes (45): DEF_FX, VEHICLE_TRAITS, registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder(), seedArsenalEquipment(), ICON_PACKS, registerNavigatorPowersSeeder() (+37 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (18): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+10 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.11
Nodes (32): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), getDeterministicNoiseOffset(), getSharedAudioContext(), isAudioContextReady(), MIN_ATTACK_SEC, mulberry32() (+24 more)

### Community 49 - "craft.mjs"
Cohesion: 0.08
Nodes (29): applyCatalogOverlay(), applyItemPatch(), applyRawShieldPatch(), clonePatchValue(), dedupKey(), isEmptyAutomationValue(), lookupPatch(), normalizeArmorModAddProps() (+21 more)

### Community 50 - "VeilMystic"
Cohesion: 0.11
Nodes (33): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+25 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.09
Nodes (56): ATTRS, faIconize(), flushQueue(), GI_PATH, giUrl(), hasEmoji(), iconize(), iconizeHtml() (+48 more)

### Community 52 - "step-aspirations.mjs"
Cohesion: 0.12
Nodes (21): CharGenAspirationsMixin, EMPTY_ASP_FX, EMPTY_DIV_FX, EMPTY_SLOT(), fmtDelta(), TABLE_ICON, ASPIRATION_TABLES, aspirationById() (+13 more)

### Community 53 - "systems-overview.mjs"
Cohesion: 0.11
Nodes (19): _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openContractDialog(), openEditImprovementDialog(), openSystemsOverview(), openTitheDialog() (+11 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.15
Nodes (19): DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS, DP_GODS_MAP, DP_IMMORTALITY (+11 more)

### Community 55 - "demon-prince-sheet.mjs"
Cohesion: 0.15
Nodes (18): openBattleHQ(), openBattleHQ(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS, BATTLE_TERRAINS_MAP, FORMATION_SCALES, FORMATION_SCALES_MAP (+10 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.10
Nodes (68): chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview(), inspRegion(), inspRoute(), inspShip() (+60 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.07
Nodes (38): applyShipIdentity(), _buildShipTokenDiff(), _isSystemShipArt(), isGenericImg(), SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK (+30 more)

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
Cohesion: 0.18
Nodes (24): feastOfFearActive(), lightOf(), myActor(), nlCulture(), nlData(), sceneState(), terrorOf(), terrorTier() (+16 more)

### Community 62 - "automation/init.mjs"
Cohesion: 0.12
Nodes (46): getEngineDefsForActor(), addSceneControlTools(), buildHotbarMacroSpec(), buildWrappedApiCall(), canRunMacroForActor(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS (+38 more)

### Community 64 - "forgeCatalog"
Cohesion: 0.22
Nodes (18): ability(), aeldariEntries(), asVariant(), baseSystem(), CH(), commonEntries(), drukhariEntries(), forgeCatalog() (+10 more)

### Community 65 - "character.mjs"
Cohesion: 0.07
Nodes (32): AELDARI_BOOK_VEHICLES, AELDARI_BOOK_WEAPONS, AELDARI_FACTION_RULES, applyVehicleCatalogOverlay(), HR_DAEMON_SHELL_VEHICLES, FOLDER_FACTION, _VEHICLE_LIBRARY, VEHICLE_LIBRARY (+24 more)

### Community 66 - "elite-view.mjs"
Cohesion: 0.08
Nodes (45): archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS, IMP, NL (+37 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.19
Nodes (25): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+17 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.13
Nodes (27): ALL_GEAR_CATEGORIES, buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder(), docNameCandidates(), evaluateCandidateMatch() (+19 more)

### Community 69 - "psy-effects.mjs"
Cohesion: 0.14
Nodes (30): _actorEffects(), _actorItems(), ALLOWED_PSY_KINDS, applyPsyEffectToActor(), buildPsyActionButtonsHtml(), buildPsyActiveEffectData(), buildPsySummaryChips(), CHAR_KEYS (+22 more)

### Community 70 - "implants.mjs"
Cohesion: 0.09
Nodes (16): DRUKHARI_BIOIMPLANTS, FX0, BIONICS, CYBERNETICS, FX0, _IMPLANT_LIBRARY, IMPLANT_LIBRARY, IMPLANT_WEAPONS (+8 more)

### Community 71 - "context-ship-space.mjs"
Cohesion: 0.09
Nodes (30): crossedThresholds(), DAEMON_SHIP_DP, findDistortion(), findSubmutation(), SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS, SUB_BATTLE_ARC, SUB_DRUGGED (+22 more)

### Community 72 - "sector-fleet.mjs"
Cohesion: 0.12
Nodes (30): auspexScanBody(), canCommand(), crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), fleetList() (+22 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.11
Nodes (13): isAeldari(), CharGenTrainingPowersMixin, faithEffect(), nlCreationExtras(), describeTalentEntry(), displayName(), _getTalentLookup(), _norm() (+5 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.17
Nodes (14): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), mountBestiaryButton(), openBestiary() (+6 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.13
Nodes (16): _canEditActor(), openRigManager(), _resolveActor(), _rigIdOfLoc(), RigManager, _rigWinId(), wouldCreateCycle(), openRigManager() (+8 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.08
Nodes (37): isDarkSightGearActive(), armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, isHandShield(), parseShieldZones(), shieldArmorByLocation() (+29 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.10
Nodes (20): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+12 more)

### Community 78 - "bestiary-tyranids.mjs"
Cohesion: 0.17
Nodes (7): {
  CH, SK, tr, ab, wp, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, HIVE_FLEETS, INSTINCT, LIVING_AMMO, TYRANID_DEFS, tyranidEntries()

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.14
Nodes (20): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE (+12 more)

### Community 80 - "implants.mjs"
Cohesion: 0.14
Nodes (4): ASSET(), dpGodMeta(), DP_SIGILS, WarhammerDemonPrinceSheet

### Community 81 - "steps"
Cohesion: 0.07
Nodes (26): GH_TOKEN, REPO, TAG, tag, jobs, release, name, on (+18 more)

### Community 82 - "ammo-library.mjs"
Cohesion: 0.09
Nodes (32): parsePsyProps(), AELDARI_PSY_RAW, addCharBonus(), addCondition(), addTestMod(), addUniqueTag(), CHAR_TOKEN_MAP, cleanFormula() (+24 more)

### Community 83 - "imperialEntries"
Cohesion: 0.16
Nodes (22): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+14 more)

### Community 84 - "ship-hud.mjs"
Cohesion: 0.18
Nodes (31): hubResourcePill(), shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit() (+23 more)

### Community 85 - "weapon-prop-effects.mjs"
Cohesion: 0.09
Nodes (40): beginTargeting(), endTargeting(), tokenAt(), registerAutoCombat(), runWithoutAPSpend(), registerDamageRelay(), registerPsySocketHandler(), CONDITION_LEVEL_FIELD (+32 more)

### Community 86 - "throne.mjs"
Cohesion: 0.07
Nodes (32): ARCHETYPES, TRUE_FAITH_BOOK_NOTES, resolveCultureFx(), GOD_CLAIM_TEXT, GOD_TYRANNY, GUARD_REGIMENTS, LOYAL_MINDSETS, LOYALIST_ARCHETYPES (+24 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.06
Nodes (34): ZAGONSHCHIK_ELITE, EXARCH_TALENTS_EXT, PATH_BOOK_EXT, PATHS_EXT, AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY (+26 more)

### Community 88 - "abilities.mjs"
Cohesion: 0.09
Nodes (31): CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts(), buildChapterOptions(), buildCultureLegionOptions(), buildLegionOptions() (+23 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.12
Nodes (12): _canEditActor(), ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, _resolveActor(), ruName() (+4 more)

### Community 90 - "escHtml"
Cohesion: 0.20
Nodes (15): CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, ICONS, PAINTERLY_MAP, CHAOS_ICONS, cogRing(), imperialSkull() (+7 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 92 - "core/utils.mjs"
Cohesion: 0.13
Nodes (32): actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), handleTurnEndAutomation(), handleTurnStartAutomation() (+24 more)

### Community 93 - "reaction-tracker.mjs"
Cohesion: 0.15
Nodes (31): actorHasBattleRage(), BALANCE_PARRY_MOD, calcDetailedReactions(), canWriteDoc(), checkFrenzyReactionBlock(), checkTypedReactionAvailable(), computeAccurateDefenseScores(), consumeActorReaction() (+23 more)

### Community 94 - "constants/items.mjs"
Cohesion: 0.06
Nodes (36): DRUG_CATEGORIES, DRUG_CHAR_KEYS, DRUG_CONDITIONS, DRUG_DELIVERY, DRUG_DELIVERY_RU, DRUG_QUALITY, GEAR_CATEGORIES, GEAR_ITEM_TYPES (+28 more)

### Community 95 - "packDocs"
Cohesion: 0.14
Nodes (18): badgesOf(), BOOK_SHORT_LABELS, descriptionOf(), DISEASE_GOD_LABELS, DISEASE_SEV_LABELS, DISEASE_TYPE_LABELS, folderLabel(), itemDisplayName() (+10 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.18
Nodes (8): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, readVeilForScene()

### Community 97 - "guide.mjs"
Cohesion: 0.23
Nodes (9): md(), bookMd(), NightGuide, openNightGuide(), QUOTE, rollWarband(), SECTIONS, strip() (+1 more)

### Community 98 - "loadCanonicalCatalog"
Cohesion: 0.08
Nodes (21): AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT, WT_FLAME (+13 more)

### Community 99 - "elite.mjs"
Cohesion: 0.11
Nodes (21): HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost(), warpCorruption(), eliteTalentNames() (+13 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.14
Nodes (11): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), applyEffectsBlock(), applyGrantedTraits(), prepareVehicleData(), readDriverOperateTotal() (+3 more)

### Community 101 - "._base"
Cohesion: 0.30
Nodes (18): clawSection(), clawState(), combatId(), FRESH(), give(), _giveBusy, givenNow(), infBonus() (+10 more)

### Community 102 - "minion-manager.mjs"
Cohesion: 0.14
Nodes (27): calcOwnerReactions(), canEditActor(), computeSharedInitiativeOrder(), CONDITION_COUNTERS, CONDITION_LABELS, docMatchesUuid(), extractActiveConditions(), findResolvedDocForLink() (+19 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.08
Nodes (38): ATTACK_CTX_PROVIDERS, ownedTalents(), PSY_FX_PROVIDERS, ROLL_FX_PROVIDERS, SOCIAL, talentDamageIn(), talentMentions(), talentRerolls() (+30 more)

### Community 104 - "render.mjs"
Cohesion: 0.31
Nodes (19): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+11 more)

### Community 105 - "WarhammerStarSystemSheet"
Cohesion: 0.22
Nodes (3): completeSystem(), worldNames(), WarhammerStarSystemSheet

### Community 106 - "tech-powers-library.mjs"
Cohesion: 0.09
Nodes (19): NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY, NAVIGATOR_MUTATIONS, navigatorHouseByKey(), navigatorMutationForRoll(), parseTechHeader(), ANI, CYB (+11 more)

### Community 107 - "toad-rules.mjs"
Cohesion: 0.23
Nodes (13): LOYALIST_PRAYERS_LIBRARY, get(), isPsyRatingTalent(), MIRACLE_BY_NAME, miracleMetaByName(), PRAYER_NAMES, psyRatingTalentCost(), registerToadSettings() (+5 more)

### Community 108 - "journal-import.mjs"
Cohesion: 0.18
Nodes (25): bbox(), blobPoly(), boxHit(), centroid(), clipHalf(), dist(), distToEdge(), distToSeg() (+17 more)

### Community 109 - "index.mjs"
Cohesion: 0.25
Nodes (10): SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES, findSubraceSignature(), hasEquippedArmor(), itemArray(), resolveAstartesKey(), resolveHitScan() (+2 more)

### Community 110 - "twilight-hook-npcs.mjs"
Cohesion: 0.10
Nodes (9): ASTARTES_TRAITS, BRAND_FOLDERS, ensureActorFolder(), ensureTwilightHookNPCs(), FX0, OGRYN_TRAITS, portrait(), tokenImg() (+1 more)

### Community 111 - "psy-constructor.mjs"
Cohesion: 0.10
Nodes (28): applyPropRatingValue(), bindPsyConstructorListeners(), charAbbr(), createBlankPsyEffects(), displayHybridNumFormula(), DMG_SHORT, formatPropDisplay(), hasExistingMechanics() (+20 more)

### Community 112 - "app.mjs"
Cohesion: 0.14
Nodes (18): mountSettingsConfigBanner(), mountSettingsSidebarButton(), nowTimeStr(), openSystemSettings(), readAllValues(), registerSystemSettingsUI(), SystemSettingsMenuLauncher, VALID_SECTIONS (+10 more)

### Community 113 - "CharGenOriginAlignMixin"
Cohesion: 0.17
Nodes (8): archGroupOf(), requiredPathKeys(), CharGenOriginAlignMixin, sysPath(), affilKindFor(), originByKey(), originsFor(), ruTraitEntry()

### Community 114 - "bestiary-expanded-xenos.mjs"
Cohesion: 0.15
Nodes (7): FX0, GOD_GIFT_LIBRARY, GOD_GIFTS, MUTATION_LIBRARY, MUTATION_TABLE, MUTATIONS, subText()

### Community 115 - "bestiary-nurgle.mjs"
Cohesion: 0.23
Nodes (12): {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, dis, unnat, nat, fear, sizeTr
}, CLOUD_FLIES, CONTAGION(), deathGuardEntries(), DG_COMPANIES, DG_CORE, DISGUSTINGLY, makeRec() (+4 more)

### Community 116 - "warhammer-dbc.mjs"
Cohesion: 0.14
Nodes (18): _dt, WH_DICE, _whBindTray(), _whBuildTray(), _whDTFormula(), _whMountTray(), _whRenderTray(), _whRollTray() (+10 more)

### Community 117 - "damage.mjs"
Cohesion: 0.12
Nodes (30): applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), isLethalCritEffect(), OP_LABEL, parseCritical() (+22 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.18
Nodes (14): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+6 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "header-chrome.mjs"
Cohesion: 0.13
Nodes (29): buildDisciplineContext(), PSY_DISCIPLINES, TECH_DISCIPLINES, buildQualityChatBlock(), capUpgradeQuality(), DRUKHARI_ACQ, DRUKHARI_QUALITY_LIST, drukhariQualityEffects() (+21 more)

### Community 121 - "boot/init.mjs"
Cohesion: 0.06
Nodes (70): CRITICAL_TABLES, getCriticalEffect(), ARMOR_PARTS, CHAR_TYPES, gunMeleeStrike(), HUD_TYPES, openSheet(), wire() (+62 more)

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
Cohesion: 0.18
Nodes (17): body(), buildSilenceReachBlueprint(), docId(), emptyRes(), ensureActorFolder(), ensureFolder(), ensureTwilightHookJournal(), HOOK_ART (+9 more)

### Community 127 - "bestiary-expanded-galaxy.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 128 - "map-render.mjs"
Cohesion: 0.08
Nodes (80): focusSystemOnMap(), initSectorDrawer(), refreshSectorDrawer(), toggleSectorDrawer(), deleteSel(), doSearch(), editSel(), finishPolygon() (+72 more)

### Community 129 - "CharGenStateDraftMixin"
Cohesion: 0.13
Nodes (4): CharGenCommitMixin, walksPaths(), CharGenStateDraftMixin, archAllowed()

### Community 130 - "boot/init.mjs"
Cohesion: 0.10
Nodes (12): refreshVeilWindow(), registerCritFx(), AMMO_CATEGORIES, IMPROVEMENT_BONUS, IMPROVEMENTS, AVAILABILITY, TECH_ICONS, techIcon() (+4 more)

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
Cohesion: 0.06
Nodes (36): abilityFor(), DEAD_MIGHT_ABILITIES, deadMightContext(), infamyContext(), infOf(), levelOf(), LOYAL_DESC, LOYAL_LABEL (+28 more)

### Community 136 - "houserules.mjs"
Cohesion: 0.18
Nodes (18): _aeInitDelta(), autoRollInitiative(), initiativePlan(), isKnife(), isPistol(), registerInitiative(), vehicleOperator(), WhCombatant (+10 more)

### Community 137 - "buildImplantsSvg"
Cohesion: 0.24
Nodes (14): bodyKey(), brainGlyph(), buildImplantsSvg(), eyeGlyph(), heartGlyph(), limbsOf(), lungsGlyph(), organsOf() (+6 more)

### Community 138 - "bioscan.mjs"
Cohesion: 0.22
Nodes (12): bodyDir(), buildBodyLayers(), buildBodyState(), implantCatColor(), ANCHORS, buildBioscan(), CAT_LABEL, n() (+4 more)

### Community 139 - "template-loader.mjs"
Cohesion: 0.20
Nodes (11): DEFERRED_TEMPLATES, ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded, loadFn(), NEXUS_CARD_TEMPLATE (+3 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "esc"
Cohesion: 0.09
Nodes (40): BattleHQ, loadRoster(), saveRoster(), restoreInfamy(), spendDeadMight(), spendPain(), wireVehicleHud(), _rollActiveShield() (+32 more)

### Community 142 - "craft-workshop.mjs"
Cohesion: 0.20
Nodes (10): BIO_SKILL_REQ, CAT_GROUPS, MODE_META, QUALITY_SHORT, resolveBioSkillBase(), CRAFT_MATERIALS, RARITY_LABELS, RARITY_ORDER (+2 more)

### Community 143 - "shield.mjs"
Cohesion: 0.13
Nodes (27): _getCompatibleAmmo(), _reloadWeapon(), _showAmmoSelectDialog(), _deactivatePatch(), _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg() (+19 more)

### Community 144 - "constants/weapon-properties.mjs"
Cohesion: 0.24
Nodes (10): migrateWeaponGrips(), WEAPON_PROPERTIES, WEAPON_PROPERTIES_LIST, autoFlag(), deriveGrips(), DTYPE, EN_TO_KEY, migrateWeaponGrips() (+2 more)

### Community 145 - "psyker-tables.mjs"
Cohesion: 0.30
Nodes (10): getPeril(), getPhenomenon(), PSY_PERILS, PSY_PHENOMENA, toadEntry(), toadRow(), TOAD_PERILS, TOAD_PHENOMENA (+2 more)

### Community 146 - "nightlords-data.mjs"
Cohesion: 0.22
Nodes (8): fmt(), FX0, NECRO_IMPLANTS, SLOT, NL_CHARGEN, NL, NL_ELITES_RAW, NL_ELITES

### Community 147 - "diseases.mjs"
Cohesion: 0.22
Nodes (7): CORE_DISEASE_LIBRARY, DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY, DISEASE_TYPES, BLOOM_STRAINS, HR_DISEASE_LIBRARY

### Community 148 - "cogitator-audio.mjs"
Cohesion: 0.14
Nodes (23): MIN_BURST_DUR_SEC, applyMotionMode(), clickNoise(), COGITATOR_CUES, CogitatorAudio, CUE_LEVEL_TRIM, _customBuffers, effectiveCueGain() (+15 more)

### Community 149 - "CogitatorConsole"
Cohesion: 0.18
Nodes (5): bootLines(), CogitatorConsole, getCog(), _refreshManager(), secLabel()

### Community 150 - "scroll-keeper.mjs"
Cohesion: 0.31
Nodes (10): applyScroll(), ensureScrollTracker(), installScrollKeeper(), pathOf(), resolve(), SCROLL_TAGS, _scrolledByRoot, segment() (+2 more)

### Community 151 - "_at"
Cohesion: 0.47
Nodes (10): _at(), _f(), limbActuator(), limbBand(), limbCables(), limbGlyph(), limbPiston(), limbTerminal() (+2 more)

### Community 153 - "WhDialog"
Cohesion: 0.16
Nodes (13): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager() (+5 more)

### Community 154 - "CraftWorkshop"
Cohesion: 0.17
Nodes (7): _crafterChoices(), CraftWorkshop, _newProject(), openCraftWorkshop(), templateSuccesses(), bankFromTable(), craftIcon()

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
Cohesion: 0.17
Nodes (5): CharGenGearDossierMixin, capFirst(), qualityMix(), imperialFaithByKey(), ruGearString()

### Community 160 - "item-sheet.mjs"
Cohesion: 0.26
Nodes (7): wrapIxFields(), bindCombatFieldMode(), assembleTorpedo(), bindMetaListeners(), bindShipQualityListeners(), WarhammerItemSheet, WhItemSheetBase

### Community 161 - "CogitatorManager"
Cohesion: 0.26
Nodes (8): CogitatorManager, cogSubfolders(), createCogitator(), ensureCogRoot(), openCogitator(), openCogitatorManager(), quickGenerate(), WhAppBase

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
Cohesion: 0.25
Nodes (9): _bezier(), buildEcg(), gModule(), hexPath(), mechArm(), mechGlyph(), mechTip(), P() (+1 more)

### Community 169 - "gear-localization.mjs"
Cohesion: 0.32
Nodes (6): GEAR_NAME_ALIASES, gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES, normalizeGearName()

### Community 170 - "perf.mjs"
Cohesion: 0.57
Nodes (7): applyMode(), endDrag(), installFastWindowClose(), installGpuWindowDrag(), installPerf(), markLive(), watchWindowResize()

### Community 172 - "ritual-presets.mjs"
Cohesion: 0.33
Nodes (6): applyRitualPreset(), CH, RITUAL_PRESETS, ritualPresetGroups(), SPEC_SYN, specMatches()

### Community 173 - "refreshHUD"
Cohesion: 0.80
Nodes (5): hudActor(), _hudActorKey(), initHUD(), refreshHUD(), scheduleHUD()

### Community 175 - "psy-formula.mjs"
Cohesion: 0.57
Nodes (6): resolvePsyDurationRounds(), PROP_KEY, psyExpr(), psyValue(), resolvePsyProps(), safeMathEval()

### Community 177 - "fire-dialog.mjs"
Cohesion: 0.43
Nodes (5): MOUNT_TYPES, VEHICLE_AIM_TARGETS, computeTargetVehicleDefense(), sgn(), showVehicleFireDialog()

### Community 178 - "prepareVehicleContext"
Cohesion: 0.33
Nodes (5): formatRarity(), matchesGearName(), prepareVehicleContext(), resolveDefenseBadges(), stripHtmlToPlain()

### Community 179 - "scaleBestiaryRecord"
Cohesion: 0.80
Nodes (5): generateBestiary(), generateSquad(), scaleBestiaryRecord(), seeded(), generate()

## Knowledge Gaps
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `esc` to `action-wheel.mjs`, `protectorate-engine.mjs`, `actor-sheet.mjs`, `esc`, `saint.mjs`, `sector-system.mjs`, `context.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `helpers/powers.mjs`, `step-origin-align.mjs`, `apps/veil.mjs`, `library.mjs`, `auto-combat.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `vehicle/context.mjs`, `power-armour-history.mjs`, `aeldari-path-engine.mjs`, `tracker.mjs`, `WarhammerShipSheet`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `pickers.mjs`, `packDocs`, `actions-combat.mjs`, `saint.mjs`, `ship-forge.mjs`, `apps/veil.mjs`, `legacy-sheet.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `step-aspirations.mjs`, `systems-overview.mjs`, `systems-overview.mjs`, `demon-prince-sheet.mjs`, `inspector.mjs`, `skills-grant.mjs`, `init.mjs`, `gi`, `automation/init.mjs`, `elite-view.mjs`, `libraries.mjs`, `apps/environment.mjs`, `psy-effects.mjs`, `sector-fleet.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `ship-hud.mjs`, `weapon-prop-effects.mjs`, `throne.mjs`, `abilities.mjs`, `escHtml`, `core/utils.mjs`, `packDocs`, `guide.mjs`, `loadCanonicalCatalog`, `elite.mjs`, `._base`, `minion-manager.mjs`, `talent-mechanics.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `index.mjs`, `psy-constructor.mjs`, `CharGenOriginAlignMixin`, `warhammer-dbc.mjs`, `damage.mjs`, `header-chrome.mjs`, `boot/init.mjs`, `vehicle-sheet.mjs`, `bestiary-tyranids.mjs`, `map-render.mjs`, `boot/init.mjs`, `engine.mjs`, `.getData`, `buildImplantsSvg`, `bioscan.mjs`, `craft-workshop.mjs`, `shield.mjs`, `CogitatorConsole`, `WhDialog`, `cogitator.mjs`, `listeners-rules.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `PickerMixin`, `CharGenEventsComboMixin`, `CharGenCharsAptitudesMixin`, `fire-dialog.mjs`?**
  _High betweenness centrality (0.449) - this node is a cross-community bridge._
- **Are the 73 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 73 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.11081560283687943 - nodes in this community are weakly interconnected._
- **Why does `CharGenStateDraftMixin` connect `CharGenStateDraftMixin` to `step-origin-align.mjs`, `tech-powers-library.mjs`, `index.mjs`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `houserule-daemon-shells.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Why does `RigManager` connect `constants/environment.mjs` to `CogitatorManager`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `protectorate-engine.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.0741901776384535 - nodes in this community are weakly interconnected._