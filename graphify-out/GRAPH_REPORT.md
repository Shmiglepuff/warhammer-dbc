# Graph Report - warhammer-dbc  (2026-12-07)

## Corpus Check
- 505 files · ~1,899,629 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 238 file(s) not represented in the graph (top: .woff2 78, .hbs 61, (none) 51)

## Summary
- 5202 nodes · 16083 edges · 177 communities (166 shown, 11 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 231 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dcf60191`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- journal-import.mjs
- boot/init.mjs
- protectorate-engine.mjs
- cogitator-gen.mjs
- elite-view.mjs
- aeldari-weapons.mjs
- esc
- saint.mjs
- combat/command.mjs
- craft.mjs
- bestiary.mjs
- context.mjs
- gear-grant.mjs
- apps/chargen.mjs
- abilities.mjs
- core/utils.mjs
- state-draft.mjs
- apps/veil.mjs
- combat/vehicle.mjs
- library.mjs
- damage.mjs
- ship-quality.mjs
- damage.mjs
- battle-hq.mjs
- ._onClick
- CharGenApp
- power-armour-history.mjs
- characteristics.mjs
- .getData
- tracker.mjs
- WarhammerShipSheet
- core/utils.mjs
- aeldari-path-engine.mjs
- pickers.mjs
- packDocs
- ship-sheet.mjs
- saint.mjs
- ship-tokens.mjs
- ship-forge.mjs
- apps/veil.mjs
- auto-combat.mjs
- item-sheet.mjs
- hotbar-macros.mjs
- helpers/utils.mjs
- world-sync.mjs
- common.mjs
- inspSystem
- necro-hack.mjs
- craft.mjs
- VeilMystic
- name-gen.mjs
- step-aspirations.mjs
- star-system-sheet.mjs
- systems-overview.mjs
- demon-prince-sheet.mjs
- inspector.mjs
- bestiary-engine.mjs
- craft-workshop.mjs
- shared.mjs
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
- generatorView
- throne.mjs
- elite-archetypes.mjs
- helpers/powers.mjs
- infamy-points.mjs
- escHtml
- tarot.mjs
- ship-combat.mjs
- bestiary-portraits.mjs
- constants/items.mjs
- packDocs
- forgeCatalog
- guide.mjs
- elite.mjs
- constants/items.mjs
- tech-powers-library.mjs
- ._base
- helpers/powers.mjs
- talent-mechanics.mjs
- render.mjs
- WarhammerStarSystemSheet
- WhDialog
- ._executePsychotest
- elite-archetypes.mjs
- index.mjs
- .getData
- psy-constructor.mjs
- app.mjs
- tracker.mjs
- bestiary-expanded-xenos.mjs
- bestiary-nurgle.mjs
- bioscan.mjs
- crit-fx.mjs
- imperial-arsenal.mjs
- organize.mjs
- drukhari-armor-fields.mjs
- hud.mjs
- power-armour.mjs
- bestiary-tyranids.mjs
- scroll-keeper.mjs
- bestiary-gsc.mjs
- WarhammerVehicleSheet
- bestiary-expanded-galaxy.mjs
- map-render.mjs
- CharGenStateDraftMixin
- techIcon
- themes.mjs
- intoxication.mjs
- gear-localization.mjs
- engine.mjs
- infamy-points.mjs
- techIcon
- buildImplantsSvg
- psy.mjs
- legacy-sheet.mjs
- make_scan.py
- loyalists/boot.mjs
- ._rollSkill
- shield.mjs
- fate.mjs
- P
- nightlords-data.mjs
- item-icons.mjs
- cogitator-audio.mjs
- CogitatorConsole
- scroll-keeper.mjs
- _at
- WhDialog
- CraftWorkshop
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- intoxication.mjs
- CharGenGearDossierMixin
- item-sheet.mjs
- CogitatorManager
- possession.mjs
- PF
- nightlords/chargen.mjs
- drukhari-factions.mjs
- CharGenEventsComboMixin
- CharGenCharsAptitudesMixin
- token-variants.mjs
- CharGenApp
- perf.mjs
- WarhammerHordeSheet
- ritual-presets.mjs
- hand-shield.mjs
- craft-icons.mjs
- drukhari-gear.mjs
- aeldari-arsenal-ext.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 529 edges
2. `applyChatMode()` - 145 edges
3. `chatMode()` - 136 edges
4. `evalTest()` - 83 edges
5. `buildAutomationApi()` - 73 edges
6. `rollIcon()` - 66 edges
7. `testOpts()` - 62 edges
8. `wireSectorDrawer()` - 54 edges
9. `VeilMystic` - 44 edges
10. `gi()` - 43 edges

## Surprising Connections (you probably didn't know these)
- `applyDamageToActor()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/damage.mjs → critical-tables.mjs
- `rollAttackDamages()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/attack/damage-roll.mjs → critical-tables.mjs
- `setCourse()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/editor-wire.mjs → module/apps/sector/geometry.mjs
- `buildAutomationApi()` --indirect_call--> `getEngineState()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs
- `buildAutomationApi()` --indirect_call--> `spendEngineAction()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs

## Import Cycles
- None detected.

## Communities (177 total, 11 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.10
Nodes (47): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, chipHtml(), clampPanelToViewport(), clearArcs(), clearRange() (+39 more)

### Community 1 - "journal-import.mjs"
Cohesion: 0.19
Nodes (24): bbox(), blobPoly(), boxHit(), centroid(), clipHalf(), dist(), distToEdge(), distToSeg() (+16 more)

### Community 2 - "boot/init.mjs"
Cohesion: 0.22
Nodes (6): refreshVeilWindow(), AMMO_CATEGORIES, IMPROVEMENT_BONUS, IMPROVEMENTS, registerDataModels(), WarhammerItem

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.06
Nodes (90): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+82 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (82): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+74 more)

### Community 6 - "aeldari-weapons.mjs"
Cohesion: 0.07
Nodes (70): restoreInfamy(), spendDeadMight(), spendPain(), sceneVeilTotal(), _postPsyApplyCard(), rollPsyOpposed(), endOfTurn(), post() (+62 more)

### Community 7 - "esc"
Cohesion: 0.12
Nodes (62): CommandConsole, openCommandConsole(), applyDetailedCommand(), canManageSquad(), COMMAND_SETTING, createSquadTemplate(), loadCommandSquads(), mutateSquad() (+54 more)

### Community 8 - "saint.mjs"
Cohesion: 0.20
Nodes (21): advanceSaint(), applySaintPackage(), ascend(), cor(), DialogV2(), hasCrusadeVow5(), inf(), miracleHook() (+13 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (77): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+69 more)

### Community 10 - "craft.mjs"
Cohesion: 0.08
Nodes (27): CAT_GROUPS, MODE_META, openCraftWorkshop(), QUALITY_SHORT, bankFor(), buildAvailableSkills(), computeCombined(), CRAFT_CATEGORIES (+19 more)

### Community 11 - "bestiary.mjs"
Cohesion: 0.11
Nodes (42): completeAll(), bodiesListHTML(), bodyDossierHTML(), bodyIcon(), bodyLook(), bodySize(), canComplete(), completeSystem() (+34 more)

### Community 12 - "context.mjs"
Cohesion: 0.07
Nodes (46): buildCargoTypeOptions(), CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES (+38 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.16
Nodes (22): packIndex(), CreationMixin, cleanGearName(), extractGearRequests(), GEAR_PACK_NAMES, GearGrantCreationMixin, gearPackIdsForKind(), LINKED_CUSTODES_WEAPONS (+14 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.07
Nodes (56): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyActiveEffectsToDerived(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps() (+48 more)

### Community 15 - "abilities.mjs"
Cohesion: 0.08
Nodes (27): CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts(), buildChapterOptions(), buildCultureLegionOptions(), buildLegionOptions() (+19 more)

### Community 16 - "core/utils.mjs"
Cohesion: 0.22
Nodes (17): extractActorFearRating(), actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), registerTurnAutomation() (+9 more)

### Community 17 - "state-draft.mjs"
Cohesion: 0.09
Nodes (48): ALIGN_ART, ALIGNS, APT_MAX, ARCH_ART, archByRace(), archetypesFor(), archGroupOf(), CH (+40 more)

### Community 18 - "apps/veil.mjs"
Cohesion: 0.06
Nodes (48): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), SIGIL_RUNES, _tarotSlots(), DEMON_INF_FORMULAS, DEMON_WEAPON_COMMON (+40 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (56): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+48 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (13): ADDON_LIB, BODY_DIRS, BODY_TYPES, CAT_COLORS, IMPLANT_KINDS, JOINTS, LIMB_BY_BODY, LIMB_OUTLINE (+5 more)

### Community 21 - "damage.mjs"
Cohesion: 0.11
Nodes (38): autoResolveAttackMessage(), calcMaxReactions(), computeRemainingHits(), extractAttackHits(), getCombatantForActor(), handleDefenseFromCard(), maybeMarkDefeated(), saveAttackResolution() (+30 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (45): ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0, heroTraits() (+37 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (43): AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, classicRecord(), CULT_ROLES, CULTS, DRU_C (+35 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.12
Nodes (30): openEnvironment(), execSceneTeleport(), _nexusNotify(), openSceneNexus(), SceneNexus, addSceneToGroup(), assignSceneToSub(), cloneGroups() (+22 more)

### Community 25 - "._onClick"
Cohesion: 0.13
Nodes (13): currentScene(), readVeil(), VeilMystic, veilShift(), veilSigil(), writeVeil(), veilIcon(), veilLevelInfo() (+5 more)

### Community 26 - "CharGenApp"
Cohesion: 0.11
Nodes (33): barColor(), pct(), ROLE_ICON, VEH_TPL, vehicleHudData(), wireVehicleHud(), applyDamageToVehicle(), showRepairDialog() (+25 more)

### Community 27 - "power-armour-history.mjs"
Cohesion: 0.19
Nodes (23): actorMatchesChaosGod(), ARMOUR_HISTORY_ALL, ARMOUR_HISTORY_BY_ID, ARMOUR_HISTORY_TABLE_ROLL, ARMOUR_HISTORY_TABLES, CHAOS_GOD_OPTIONS, getArmourHistoryDef(), HELMETLESS_RULES (+15 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.08
Nodes (20): AELDARI_FULL_GEAR, G(), _GEAR_LIBRARY, GEAR_LIBRARY, AM, AST, AST_R, AST_W (+12 more)

### Community 29 - ".getData"
Cohesion: 0.07
Nodes (39): AELDARI_CORSAIR_BANDS, AELDARI_WORLDS, buildBandSelectOptions(), buildWorldSelectOptions(), getBand(), getWorld(), FORBIDDEN_COR_X, LOST_CHANCE (+31 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (35): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, refreshEnvWidget(), _widgetHTML(), _wireEnvDrag(), WX (+27 more)

### Community 31 - "WarhammerShipSheet"
Cohesion: 0.15
Nodes (33): addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), captureActorDamageState(), consumeAblativeLayers(), consumeAllAblativePools(), estimateNetDamageForTarget(), expireAblativeLayers() (+25 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.12
Nodes (54): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+46 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (40): applyNightOp(), hasTalent(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction() (+32 more)

### Community 34 - "pickers.mjs"
Cohesion: 0.07
Nodes (58): APT_CHAR_ICON, APT_CHAR_KEYS, APT_SPEC_META, CAT_BADGE, CAT_RANK, KEY_COMBAT_SKILLS, parseSkillEntryToDef(), SKILL_LOOKUP (+50 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "ship-sheet.mjs"
Cohesion: 0.14
Nodes (13): ShipActionsCombatMixin, ICO, bindCrewCargoDefileListeners(), bindHangarListeners(), ShipHangarCraftMixin, bindOfficerEditListeners(), bindOfficerPublicListeners(), ShipOfficersMixin (+5 more)

### Community 37 - "saint.mjs"
Cohesion: 0.14
Nodes (25): nightSector(), actorEliteList(), hasElite(), activeCon(), cid(), nightButtonVisible(), nightFearMods(), sid() (+17 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.13
Nodes (24): actorHasElite(), bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS, DEFAULT_TALENT_MOD, EXTRA_TALENT_MECH, extractBrutalChargeBonus() (+16 more)

### Community 39 - "ship-forge.mjs"
Cohesion: 0.15
Nodes (43): nightCard(), nlOrigin(), originByRoll(), originTraitData(), isClawLord(), isCloaked(), nlBlood(), nlFlags() (+35 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.13
Nodes (38): AP_ZONES, armourRows(), catalogView(), CHARS, chips(), createBar(), DAEMON_GOD_RU, DAEMON_RANK_RU (+30 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.08
Nodes (33): BOOK_KEY_ALIASES, BOOK_NAMES, BOOK_ROOTS, bookOf(), BOOKS, cleanEmpty(), ensurePackFolders(), inSet() (+25 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.14
Nodes (25): buildBestiaryItems(), clone(), createBestiaryActor(), createBestiaryHorde(), defaultSceneCenter(), _docIndex, estimateRecordSoak(), expandTokens() (+17 more)

### Community 43 - "hotbar-macros.mjs"
Cohesion: 0.18
Nodes (22): buildHotbarMacroSpec(), buildWrappedApiCall(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS, executeCustomAction(), executeDrugMacro(), executeItemMacro() (+14 more)

### Community 44 - "helpers/utils.mjs"
Cohesion: 0.07
Nodes (36): CRITICAL_TABLES, getCriticalEffect(), publishAttackCard(), rollAttackDamages(), _executeAttackRoll(), resolveAttackHit(), _getCompatibleAmmo(), _reloadWeapon() (+28 more)

### Community 45 - "world-sync.mjs"
Cohesion: 0.11
Nodes (34): DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY, isManagedImg(), DEF_FX, VEHICLE_TRAITS, formatEliteSummary(), ACTOR_SYNC_KEYS (+26 more)

### Community 46 - "common.mjs"
Cohesion: 0.17
Nodes (45): inferMechSlug(), NAVIGATOR_POWER_LIBRARY, registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder(), seedArsenalEquipment(), ICON_PACKS, registerNavigatorPowersSeeder() (+37 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (17): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+9 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.12
Nodes (24): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), isAudioContextReady(), MIN_ATTACK_SEC, MIN_BURST_DUR_SEC, mulberry32(), normalizeRms() (+16 more)

### Community 49 - "craft.mjs"
Cohesion: 0.06
Nodes (39): AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT, WT_FLAME (+31 more)

### Community 50 - "VeilMystic"
Cohesion: 0.10
Nodes (34): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+26 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.09
Nodes (56): ATTRS, faIconize(), flushQueue(), GI_PATH, giUrl(), hasEmoji(), iconize(), iconizeHtml() (+48 more)

### Community 52 - "step-aspirations.mjs"
Cohesion: 0.10
Nodes (25): APT_PRESETS, TAROT_CIPHERS, CharGenAspirationsMixin, EMPTY_ASP_FX, EMPTY_DIV_FX, EMPTY_SLOT(), fmtDelta(), TABLE_ICON (+17 more)

### Community 53 - "star-system-sheet.mjs"
Cohesion: 0.07
Nodes (50): _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openSystemsOverview(), _populated(), RAW_KEYS, RES_BODY_TYPES (+42 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.12
Nodes (21): DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS, DP_GODS_MAP, DP_IMMORTALITY (+13 more)

### Community 55 - "demon-prince-sheet.mjs"
Cohesion: 0.13
Nodes (22): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), openBattleHQ(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS (+14 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.23
Nodes (33): fleetList(), chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview(), inspRegion(), inspRoute() (+25 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.07
Nodes (38): applyShipIdentity(), SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, SHIP_PROPERTIES, SHIP_PROPERTIES_LIST (+30 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (27): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+19 more)

### Community 59 - "shared.mjs"
Cohesion: 0.09
Nodes (31): GROUP_BY_NAME, _normSpec(), ruSpecialty(), SKILL_SPECIALTY_EN, SKILL_SPECIALTY_RU, specialtyMatches(), clean(), GRP (+23 more)

### Community 60 - "init.mjs"
Cohesion: 0.20
Nodes (26): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), CORE_ELITE_ENGINES, createEliteEngineHubClass(), detectStageFromActorItems() (+18 more)

### Community 61 - "gi"
Cohesion: 0.18
Nodes (25): gi(), feastOfFearActive(), lightOf(), myActor(), nlCulture(), nlData(), sceneState(), terrorOf() (+17 more)

### Community 62 - "automation/init.mjs"
Cohesion: 0.07
Nodes (62): getEngineDefsForActor(), registerHotbarMacros(), registerSceneControlButtons(), actorInstanceKey(), calcOwnerReactions(), canEditActor(), computeSharedInitiativeOrder(), CONDITION_LABELS (+54 more)

### Community 63 - "shared.mjs"
Cohesion: 0.09
Nodes (5): changeInfamy(), CHAOS_PATRONS, CHAOS_PATRONS_MAP, chaosPatronMeta(), WarhammerCharacterSheet

### Community 64 - "forgeCatalog"
Cohesion: 0.22
Nodes (18): ability(), aeldariEntries(), asVariant(), baseSystem(), CH(), commonEntries(), drukhariEntries(), forgeCatalog() (+10 more)

### Community 65 - "character.mjs"
Cohesion: 0.10
Nodes (22): AEL_VEHICLES_RAW, AEL_VWEAPONS_RAW, applyVehicleCatalogOverlay(), _VEHICLE_LIBRARY, VEHICLE_LIBRARY, AIR, ARTY, CHAOS (+14 more)

### Community 66 - "elite-view.mjs"
Cohesion: 0.07
Nodes (52): virtueCatForItem(), archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS, IMP (+44 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.19
Nodes (24): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+16 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.12
Nodes (28): itemMatchesDarkSight(), canonicalAbilityName(), toSlug(), buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder() (+20 more)

### Community 69 - "psy-effects.mjs"
Cohesion: 0.12
Nodes (33): _actorEffects(), _actorItems(), ALLOWED_PSY_KINDS, applyPsyEffectToActor(), buildPsyActionButtonsHtml(), buildPsyActiveEffectData(), buildPsySummaryChips(), CHAR_KEYS (+25 more)

### Community 70 - "implants.mjs"
Cohesion: 0.06
Nodes (24): _twinDeleting, _twinLinkByName(), _twinLookup(), _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0 (+16 more)

### Community 71 - "context-ship-space.mjs"
Cohesion: 0.08
Nodes (31): crossedThresholds(), DAEMON_SHIP_DP, findDistortion(), findSubmutation(), SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS, SUB_BATTLE_ARC, SUB_DRUGGED (+23 more)

### Community 72 - "sector-fleet.mjs"
Cohesion: 0.11
Nodes (33): auspexScanBody(), canCommand(), crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), formulaRange() (+25 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.14
Nodes (8): CharGenTrainingPowersMixin, faithEffect(), resolveCultureFx(), groupSkillKeyOf(), miracleMetaByName(), nlCreationExtras(), describeTalentEntry(), ruTalentEntry()

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.11
Nodes (22): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton() (+14 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.15
Nodes (12): _isValidLoc(), openRigManager(), RigManager, openRigManager(), expandSlots(), fits(), isContainerRig(), itemSizeStr() (+4 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.11
Nodes (36): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, computePathPassives(), cloneFieldTier(), isHaemonculus(), IMPLANT_MECH (+28 more)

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
Cohesion: 0.16
Nodes (4): ASSET(), dpGodMeta(), DP_SIGILS, WarhammerDemonPrinceSheet

### Community 81 - "steps"
Cohesion: 0.08
Nodes (25): GH_TOKEN, TAG, tag, jobs, release, name, on, push (+17 more)

### Community 82 - "ammo-library.mjs"
Cohesion: 0.09
Nodes (30): parsePsyProps(), AELDARI_PSY_RAW, addCharBonus(), addCondition(), addTestMod(), addUniqueTag(), CHAR_TOKEN_MAP, cleanFormula() (+22 more)

### Community 83 - "imperialEntries"
Cohesion: 0.16
Nodes (22): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+14 more)

### Community 84 - "ship-hud.mjs"
Cohesion: 0.18
Nodes (31): hubResourcePill(), shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit() (+23 more)

### Community 85 - "generatorView"
Cohesion: 0.17
Nodes (16): baseFiltered(), browse(), byId(), catalog(), filteredCatalog(), generatorView(), header(), options() (+8 more)

### Community 86 - "throne.mjs"
Cohesion: 0.12
Nodes (25): GOD_CLAIM_TEXT, GOD_TYRANNY, GUARD_REGIMENTS, LOYAL_MINDSETS, LOYALIST_ELITES, LOYALIST_ORIGINS, LOYALIST_PRAYERS_LIBRARY, LOYALIST_TALENTS_LIBRARY (+17 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.07
Nodes (29): AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY, FX0, godFromReq(), GODS (+21 more)

### Community 88 - "helpers/powers.mjs"
Cohesion: 0.14
Nodes (18): PSY_DISCIPLINES, TECH_DISCIPLINES, DISC_COLOR, PSY_ICON, PSY_TARGETED, TECH_COLOR, TECH_ICON, ITEM_QUALITY (+10 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.10
Nodes (18): ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, ruName(), SurgeonWindow, SYSTEMS (+10 more)

### Community 90 - "escHtml"
Cohesion: 0.19
Nodes (16): CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, chargenIconUrl(), ICONS, PAINTERLY_MAP, CHAOS_ICONS, cogRing() (+8 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 92 - "ship-combat.mjs"
Cohesion: 0.14
Nodes (15): getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE, SHIP_HISTORIES (+7 more)

### Community 93 - "bestiary-portraits.mjs"
Cohesion: 0.29
Nodes (12): syncExistingBestiaryArt(), ART_FALLBACK, BESTIARY_ART_KEYS, bestiaryArtKey(), bestiaryTokenDim(), isAstartesBestiaryRecord(), isPlaceholderArt(), P() (+4 more)

### Community 94 - "constants/items.mjs"
Cohesion: 0.09
Nodes (25): buildDisciplineContext(), ARMOR_MOD_GROUPS, ARMOR_PROPERTIES, AVAILABILITY, DRUG_CONDITIONS, DRUG_DELIVERY_RU, DRUG_QUALITY, GEAR_CATEGORIES (+17 more)

### Community 95 - "packDocs"
Cohesion: 0.17
Nodes (15): clearBestiaryPackCache(), descriptionOf(), folderLabel(), itemDisplayName(), metaOf(), openLibraryBrowser(), _cache, _indexCache (+7 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.17
Nodes (9): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, readVeilForScene() (+1 more)

### Community 97 - "guide.mjs"
Cohesion: 0.23
Nodes (9): md(), bookMd(), NightGuide, openNightGuide(), QUOTE, rollWarband(), SECTIONS, strip() (+1 more)

### Community 98 - "elite.mjs"
Cohesion: 0.11
Nodes (21): HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost(), warpCorruption(), eliteTalentNames() (+13 more)

### Community 99 - "constants/items.mjs"
Cohesion: 0.11
Nodes (24): bodyDir(), buildBodyLayers(), buildEcg(), implantCatColor(), DRUG_CATEGORIES, DRUG_CHAR_KEYS, DRUG_DELIVERY, ALL_KEYS (+16 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.16
Nodes (7): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), prepareVehicleData(), RESTORE_DEFAULT_PICT, WarhammerActor

### Community 101 - "._base"
Cohesion: 0.33
Nodes (17): clawSection(), clawState(), combatId(), FRESH(), give(), givenNow(), infBonus(), ORDERS (+9 more)

### Community 102 - "helpers/powers.mjs"
Cohesion: 0.13
Nodes (28): condIconHTML(), CONDITION_ICONS, gearNameRu(), WEAPON_TYPES, HERO_TRANCE_MODES, UNKNOWN_ORIGIN_ROLLS, splitName(), applyAbilitiesTalentsContext() (+20 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.13
Nodes (21): applyOnAdd(), onAddFx(), itemHasMech(), MECH_SLUGS, normalizeSlug(), toTalentSlug(), ownedTalents(), _resolveTalentKeyBySlug() (+13 more)

### Community 104 - "render.mjs"
Cohesion: 0.20
Nodes (27): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+19 more)

### Community 106 - "WhDialog"
Cohesion: 0.07
Nodes (23): IMPERIAL_FAITH_TRADITIONS, LOYAL_VIRTUES, TRUE_FAITH_BOOK_NOTES, NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY, NAVIGATOR_MUTATIONS, navigatorHouseByKey(), navigatorMutationForRoll() (+15 more)

### Community 107 - "._executePsychotest"
Cohesion: 0.12
Nodes (24): getPeril(), getPhenomenon(), PSY_PERILS, PSY_PHENOMENA, toadEntry(), toadRow(), TOAD_PERILS, TOAD_PHENOMENA (+16 more)

### Community 108 - "elite-archetypes.mjs"
Cohesion: 0.28
Nodes (14): registerAutoCombat(), actorHasOtherPlayerOwner(), flagOf(), hasOwnerPerm(), HIT_NUM_BOUNDS, isPlainObject(), NIGHT_OP_KEYS, PROTO_KEYS (+6 more)

### Community 109 - "index.mjs"
Cohesion: 0.29
Nodes (8): SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES, hasEquippedArmor(), itemArray(), resolveAstartesKey(), resolveHitScan(), resolveProfileKey()

### Community 110 - ".getData"
Cohesion: 0.23
Nodes (4): requiredPathKeys(), CharGenOriginAlignMixin, affilKindFor(), originByKey()

### Community 111 - "psy-constructor.mjs"
Cohesion: 0.09
Nodes (30): WEAPON_PROPERTIES_LIST, _ensurePsyChatDelegation(), applyPropRatingValue(), bindPsyConstructorListeners(), charAbbr(), createBlankPsyEffects(), displayHybridNumFormula(), DMG_SHORT (+22 more)

### Community 112 - "app.mjs"
Cohesion: 0.19
Nodes (9): mountSettingsConfigBanner(), mountSettingsSidebarButton(), nowTimeStr(), openSystemSettings(), readAllValues(), registerSystemSettingsUI(), SystemSettingsMenuLauncher, VALID_SECTIONS (+1 more)

### Community 113 - "tracker.mjs"
Cohesion: 0.14
Nodes (24): beginTargeting(), endTargeting(), tokenAt(), calcMaxAP(), getTurnBudget(), isAutoCombatResolveOn(), setTurnBudget(), spendAP() (+16 more)

### Community 114 - "bestiary-expanded-xenos.mjs"
Cohesion: 0.15
Nodes (7): FX0, GOD_GIFT_LIBRARY, GOD_GIFTS, MUTATION_LIBRARY, MUTATION_TABLE, MUTATIONS, subText()

### Community 115 - "bestiary-nurgle.mjs"
Cohesion: 0.23
Nodes (12): {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, dis, unnat, nat, fear, sizeTr
}, CLOUD_FLIES, CONTAGION(), deathGuardEntries(), DG_COMPANIES, DG_CORE, DISGUSTINGLY, makeRec() (+4 more)

### Community 116 - "bioscan.mjs"
Cohesion: 0.44
Nodes (8): _dt, WH_DICE, _whBindTray(), _whBuildTray(), _whDTFormula(), _whMountTray(), _whRenderTray(), _whRollTray()

### Community 117 - "crit-fx.mjs"
Cohesion: 0.26
Nodes (11): applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), markDead(), OP_LABEL, parseCritical() (+3 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.20
Nodes (13): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+5 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "drukhari-armor-fields.mjs"
Cohesion: 0.15
Nodes (20): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldModeEffects(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast() (+12 more)

### Community 121 - "hud.mjs"
Cohesion: 0.08
Nodes (66): charSectors(), ARMOR_PARTS, armorColor(), clamp(), gunMeleeStrike(), HUD_TYPES, hudActor(), _hudActorKey() (+58 more)

### Community 122 - "power-armour.mjs"
Cohesion: 0.22
Nodes (14): DEFAULT_TALENT_MOD, isPowerArmourFearless(), powerArmourAttackCtxProvider(), powerArmourFearMods(), powerArmourRollFxProvider(), powerArmourTestModProvider(), pushProviderOnce(), registerPowerArmourProviders() (+6 more)

### Community 124 - "scroll-keeper.mjs"
Cohesion: 0.32
Nodes (11): {
  CH, SK, tr: dTrait, ab: dAbility, wp: dWeapon, ff: dShield,
  unnat, nat: natArm, fear, sizeTr, psy: psyRef, dis: disRef, tal: talRef
}, DAEMON_META, daemonEntries(), daemonic(), daemonPrinceEntries(), DIMG(), DTOK(), GOD_SUB (+3 more)

### Community 125 - "bestiary-gsc.mjs"
Cohesion: 0.12
Nodes (21): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+13 more)

### Community 127 - "bestiary-expanded-galaxy.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 128 - "map-render.mjs"
Cohesion: 0.08
Nodes (79): focusSystemOnMap(), initSectorDrawer(), refreshSectorDrawer(), toggleSectorDrawer(), deleteSel(), doSearch(), editSel(), finishPolygon() (+71 more)

### Community 129 - "CharGenStateDraftMixin"
Cohesion: 0.12
Nodes (5): CharGenCommitMixin, walksPaths(), CharGenStateDraftMixin, isDivinationsEnabled(), archAllowed()

### Community 130 - "techIcon"
Cohesion: 0.32
Nodes (4): TECH_ICONS, techIcon(), VEIL_ICONS, registerHandlebarsHelpers()

### Community 131 - "themes.mjs"
Cohesion: 0.14
Nodes (22): applyScreenMode(), currentScreenMode(), evaluateTerminalState(), readEarlyMode(), registerScreenModeSetting(), SCREEN_MODES, setScreenMode(), syncTerminalCasing() (+14 more)

### Community 132 - "intoxication.mjs"
Cohesion: 0.18
Nodes (10): name, private, scripts, check, release, test, validate, validate:strict (+2 more)

### Community 133 - "gear-localization.mjs"
Cohesion: 0.32
Nodes (6): GEAR_NAME_ALIASES, gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES, normalizeGearName()

### Community 134 - "engine.mjs"
Cohesion: 0.22
Nodes (19): engineContext(), engineMax(), engineMode(), engineOf(), engineValue(), GROUP_RANK_ADV, inferSpendFx(), LEGACY_ELITE_ALIASES (+11 more)

### Community 135 - "infamy-points.mjs"
Cohesion: 0.14
Nodes (20): abilityFor(), DEAD_MIGHT_ABILITIES, deadMightContext(), infamyContext(), infOf(), levelOf(), LOYAL_DESC, LOYAL_LABEL (+12 more)

### Community 136 - "techIcon"
Cohesion: 0.39
Nodes (7): autoRollInitiative(), initiativePlan(), isKnife(), isPistol(), registerInitiative(), vehicleOperator(), WhCombatant

### Community 137 - "buildImplantsSvg"
Cohesion: 0.15
Nodes (21): _bezier(), bodyKey(), brainGlyph(), buildImplantsSvg(), eyeGlyph(), gModule(), heartGlyph(), hexPath() (+13 more)

### Community 138 - "psy.mjs"
Cohesion: 0.22
Nodes (15): resolvePsyDurationRounds(), PROP_KEY, psyExpr(), psyValue(), resolvePsyProps(), safeMathEval(), ASTRO_DISTANCES, ASTRO_DISTORTION (+7 more)

### Community 139 - "legacy-sheet.mjs"
Cohesion: 0.12
Nodes (25): DEFERRED_TEMPLATES, ensureActorTabTemplate(), ensureItemPartTemplate(), ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded (+17 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "loyalists/boot.mjs"
Cohesion: 0.25
Nodes (13): PSY_FX_PROVIDERS, activePrayerOf(), _chargeQueues, hasItem(), loyalFearMods(), queueChargeTake(), registerLoyalistMechanics(), SOCIAL (+5 more)

### Community 143 - "shield.mjs"
Cohesion: 0.29
Nodes (15): _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg(), _shieldNatureIcon(), _shieldNatureLabel(), _shieldTypeLabel(), _sstate() (+7 more)

### Community 144 - "fate.mjs"
Cohesion: 0.26
Nodes (14): ipCard(), burnFate(), DialogV2(), divineProtection(), grantOmen(), infBase(), martyrdom(), meta() (+6 more)

### Community 145 - "P"
Cohesion: 0.57
Nodes (7): clamp(), compactCard(), compactChatCards(), el(), hasControl(), kids(), txt()

### Community 146 - "nightlords-data.mjs"
Cohesion: 0.22
Nodes (8): fmt(), FX0, NECRO_IMPLANTS, SLOT, NL_CHARGEN, NL, NL_ELITES_RAW, NL_ELITES

### Community 147 - "item-icons.mjs"
Cohesion: 0.17
Nodes (10): AMMO_CAT_ICON, DRUG_CAT_ICON, isGenericImg(), itemIconFor(), meleeFormIcon(), PSY_DISC, sorceryIcon(), TOAD_ICON (+2 more)

### Community 148 - "cogitator-audio.mjs"
Cohesion: 0.13
Nodes (26): getDeterministicNoiseOffset(), applyMotionMode(), clickNoise(), COGITATOR_CUES, CogitatorAudio, CUE_LEVEL_TRIM, _customBuffers, effectiveCueGain() (+18 more)

### Community 149 - "CogitatorConsole"
Cohesion: 0.21
Nodes (4): bootLines(), CogitatorConsole, getCog(), secLabel()

### Community 150 - "scroll-keeper.mjs"
Cohesion: 0.30
Nodes (11): applyScroll(), captureScroll(), ensureScrollTracker(), installScrollKeeper(), pathOf(), resolve(), SCROLL_TAGS, _scrolledByRoot (+3 more)

### Community 151 - "_at"
Cohesion: 0.47
Nodes (10): _at(), _f(), limbActuator(), limbBand(), limbCables(), limbGlyph(), limbPiston(), limbTerminal() (+2 more)

### Community 153 - "WhDialog"
Cohesion: 0.20
Nodes (5): normalizeClasses(), parseIconClass(), resolveDialogV2(), WhDialog, wrapHtml()

### Community 154 - "CraftWorkshop"
Cohesion: 0.19
Nodes (6): _crafterChoices(), CraftWorkshop, _newProject(), templateSuccesses(), bankFromTable(), craftIcon()

### Community 155 - "cogitator.mjs"
Cohesion: 0.14
Nodes (20): castShow(), CogCast, _consoles, createCogitator(), defaultCogitator(), linkCommand(), newPage(), pageCommands() (+12 more)

### Community 156 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (13): BIO_OUTCOMES, BIO_TARGET_MAP, BIO_TARGET_QUALITY, BIO_TEST_SKILLS, biomassFor(), cyclesFor(), failQuality(), Q_ORDER (+5 more)

### Community 157 - "select-skin.mjs"
Cohesion: 0.24
Nodes (19): buildOptionsDOM(), closeSelectPopup(), commitOption(), COPY_VARS, ensurePopup(), findNextEnabled(), initSelectSkin(), isSkinnedSelect() (+11 more)

### Community 158 - "intoxication.mjs"
Cohesion: 0.31
Nodes (7): DETOX, excessIntox(), INTOX_TABLE, intoxEffects(), metabolismLevel(), PAIN_PER_TOXICITY, ZERO_TOXICITY_NOTE

### Community 159 - "CharGenGearDossierMixin"
Cohesion: 0.19
Nodes (4): CharGenGearDossierMixin, capFirst(), qualityMix(), imperialFaithByKey()

### Community 160 - "item-sheet.mjs"
Cohesion: 0.24
Nodes (8): wrapIxFields(), bindCombatFieldMode(), bindCombatListeners(), assembleTorpedo(), bindMetaListeners(), bindShipQualityListeners(), WarhammerItemSheet, WhItemSheetBase

### Community 161 - "CogitatorManager"
Cohesion: 0.19
Nodes (10): CogitatorManager, cogRoot(), cogSubfolders(), ensureCogRoot(), isCog(), listCogitators(), openCogitator(), openCogitatorManager() (+2 more)

### Community 162 - "possession.mjs"
Cohesion: 0.15
Nodes (8): ASSET(), MANIFEST_TABLE, POSSESSION_GIFTS, POSSESSION_LIBRARY, POSSESSION_TALENTS, TWIN_SPIRIT_DEMONS, TWIN_SPIRIT_MAP, twinSpiritMeta()

### Community 163 - "PF"
Cohesion: 0.25
Nodes (11): dmgFormula(), dtParse(), M(), parseProps(), PF(), PSTAFF(), PSTAFF5(), PSTAFF_R() (+3 more)

### Community 164 - "nightlords/chargen.mjs"
Cohesion: 0.20
Nodes (8): LOYALIST_ARCHETYPES, cloakedTraitData(), FX0, NL_ARCHETYPES, NL_CLOAKED_ORIGINS, NL_LEGION, NL_ORIGINS, ORIGIN_EXTRAS

### Community 165 - "drukhari-factions.mjs"
Cohesion: 0.20
Nodes (9): buildDrukhariDistrictOptions(), buildDrukhariFactionOptions(), DRUKHARI_COVENS, DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, getDrukhariDistrict(), getDrukhariFaction() (+1 more)

### Community 168 - "token-variants.mjs"
Cohesion: 0.53
Nodes (8): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager()

### Community 170 - "perf.mjs"
Cohesion: 0.50
Nodes (7): applyMode(), endDrag(), installFastWindowClose(), installGpuWindowDrag(), installPerf(), markLive(), watchWindowResize()

### Community 172 - "ritual-presets.mjs"
Cohesion: 0.33
Nodes (5): applyRitualPreset(), CH, RITUAL_PRESETS, SPEC_SYN, specMatches()

### Community 173 - "hand-shield.mjs"
Cohesion: 0.48
Nodes (6): ALL_LOCS, isHandShield(), LOC, parseShieldZones(), shieldArmorByLocation(), shieldCoverageLabel()

### Community 175 - "drukhari-gear.mjs"
Cohesion: 0.29
Nodes (4): CLONE_FIELD_TABLE, DRUKHARI_GEAR, SHADOW_FIELD, STUB_RULES

## Knowledge Gaps
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `aeldari-weapons.mjs` to `action-wheel.mjs`, `journal-import.mjs`, `protectorate-engine.mjs`, `esc`, `saint.mjs`, `craft.mjs`, `bestiary.mjs`, `context.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `abilities.mjs`, `core/utils.mjs`, `state-draft.mjs`, `apps/veil.mjs`, `library.mjs`, `damage.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `CharGenApp`, `power-armour-history.mjs`, `.getData`, `tracker.mjs`, `WarhammerShipSheet`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `pickers.mjs`, `packDocs`, `ship-sheet.mjs`, `saint.mjs`, `ship-forge.mjs`, `apps/veil.mjs`, `hotbar-macros.mjs`, `helpers/utils.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `step-aspirations.mjs`, `star-system-sheet.mjs`, `systems-overview.mjs`, `demon-prince-sheet.mjs`, `inspector.mjs`, `shared.mjs`, `init.mjs`, `gi`, `automation/init.mjs`, `character.mjs`, `elite-view.mjs`, `libraries.mjs`, `apps/environment.mjs`, `psy-effects.mjs`, `sector-fleet.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `ship-hud.mjs`, `generatorView`, `throne.mjs`, `helpers/powers.mjs`, `infamy-points.mjs`, `escHtml`, `packDocs`, `guide.mjs`, `elite.mjs`, `._base`, `helpers/powers.mjs`, `talent-mechanics.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `._executePsychotest`, `index.mjs`, `.getData`, `psy-constructor.mjs`, `tracker.mjs`, `hud.mjs`, `bestiary-tyranids.mjs`, `map-render.mjs`, `engine.mjs`, `infamy-points.mjs`, `buildImplantsSvg`, `psy.mjs`, `legacy-sheet.mjs`, `._rollSkill`, `shield.mjs`, `fate.mjs`, `CogitatorConsole`, `CraftWorkshop`, `cogitator.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `CharGenEventsComboMixin`, `CharGenCharsAptitudesMixin`, `CharGenApp`, `WarhammerHordeSheet`?**
  _High betweenness centrality (0.468) - this node is a cross-community bridge._
- **Are the 71 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 71 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.10372340425531915 - nodes in this community are weakly interconnected._
- **Why does `CharGenStateDraftMixin` connect `CharGenStateDraftMixin` to `state-draft.mjs`, `WhDialog`, `index.mjs`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `protectorate-engine.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.06099009900990099 - nodes in this community are weakly interconnected._
- **Why does `CHARACTERISTICS` connect `aeldari-weapons.mjs` to `action-wheel.mjs`, `boot/init.mjs`, `esc`, `psy.mjs`, `abilities.mjs`, `state-draft.mjs`, `apps/veil.mjs`, `pickers.mjs`, `helpers/utils.mjs`, `world-sync.mjs`, `step-aspirations.mjs`, `shared.mjs`, `elite-view.mjs`, `psy-effects.mjs`, `helpers/powers.mjs`, `constants/items.mjs`, `constants/items.mjs`, `helpers/powers.mjs`, `psy-constructor.mjs`, `hud.mjs`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `cogitator-gen.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.11384615384615385 - nodes in this community are weakly interconnected._