# Graph Report - warhammer-dbc  (2026-12-07)

## Corpus Check
- 502 files · ~1,878,444 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 141 file(s) not represented in the graph (top: .woff2 78, .hbs 61, (none) 2)

## Summary
- 5117 nodes · 15746 edges · 160 communities (153 shown, 7 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 219 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fc6abed1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- editor-wire.mjs
- boot/init.mjs
- protectorate-engine.mjs
- cogitator-gen.mjs
- elite-view.mjs
- aeldari-weapons.mjs
- esc
- gi
- combat/command.mjs
- craft.mjs
- bestiary.mjs
- context.mjs
- WhDialog
- apps/chargen.mjs
- abilities.mjs
- core/utils.mjs
- state-draft.mjs
- apps/veil.mjs
- combat/vehicle.mjs
- library.mjs
- auto-combat.mjs
- ship-quality.mjs
- damage.mjs
- battle-hq.mjs
- ._onClick
- CharGenApp
- power-armour-history.mjs
- characteristics.mjs
- actor-sheet.mjs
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
- buildAutomationApi
- systems-overview.mjs
- demon-prince-sheet.mjs
- inspector.mjs
- bestiary-engine.mjs
- craft-workshop.mjs
- context.mjs
- init.mjs
- gi
- minion-manager.mjs
- shared.mjs
- forgeCatalog
- character.mjs
- .getData
- libraries.mjs
- apps/environment.mjs
- constants/veil.mjs
- implants.mjs
- context-ship-space.mjs
- psy.mjs
- CharGenTrainingPowersMixin
- bestiary-builders.mjs
- constants/environment.mjs
- rig-manager.mjs
- constants/veil.mjs
- bestiary-builders.mjs
- psychic-powers-library.mjs
- implants.mjs
- steps
- ammo-library.mjs
- imperialEntries
- chargen-iconography.mjs
- generatorView
- throne.mjs
- elite-archetypes.mjs
- hooks.mjs
- infamy-points.mjs
- escHtml
- tarot.mjs
- ship-combat.mjs
- bestiary-portraits.mjs
- context-combat.mjs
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
- ship-corruption.mjs
- elite-archetypes.mjs
- index.mjs
- .getData
- tech-powers-library.mjs
- app.mjs
- packIndex
- bestiary-expanded-xenos.mjs
- bestiary-nurgle.mjs
- bioscan.mjs
- damage.mjs
- imperial-arsenal.mjs
- organize.mjs
- legacy-sheet.mjs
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
- techIcon
- vitals.mjs
- legacy-sheet.mjs
- make_scan.py
- loyalists/boot.mjs
- ._rollSkill
- elite-icons.mjs
- P
- nightlords-data.mjs
- cogitator-audio.mjs
- CogitatorConsole
- scroll-keeper.mjs
- _at
- CraftWorkshop
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- intoxication.mjs
- CharGenGearDossierMixin
- item-sheet.mjs
- CogitatorManager
- CharGenEventsComboMixin
- CharGenCharsAptitudesMixin
- craft-icons.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 520 edges
2. `applyChatMode()` - 141 edges
3. `chatMode()` - 132 edges
4. `evalTest()` - 81 edges
5. `buildAutomationApi()` - 64 edges
6. `rollIcon()` - 64 edges
7. `testOpts()` - 60 edges
8. `wireSectorDrawer()` - 54 edges
9. `VeilMystic` - 44 edges
10. `gi()` - 43 edges

## Surprising Connections (you probably didn't know these)
- `applyDamageToActor()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/damage.mjs → critical-tables.mjs
- `rollAttackDamages()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/attack/damage-roll.mjs → critical-tables.mjs
- `renderRulerBanner()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/map-render.mjs → module/apps/sector/geometry.mjs
- `buildAutomationApi()` --indirect_call--> `getEngineDefsForActor()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs
- `buildAutomationApi()` --indirect_call--> `getEngineState()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs

## Import Cycles
- None detected.

## Communities (160 total, 7 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.07
Nodes (83): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, charSectors(), chipHtml(), clampPanelToViewport(), clearArcs() (+75 more)

### Community 1 - "editor-wire.mjs"
Cohesion: 0.10
Nodes (60): deleteSel(), doSearch(), editSel(), finishPolygon(), onMapClick(), pickShip(), promptRegion(), select() (+52 more)

### Community 2 - "boot/init.mjs"
Cohesion: 0.09
Nodes (20): refreshVeilWindow(), registerCritFx(), AMMO_CATEGORIES, APT_STEMS, IMPROVEMENT_BONUS, IMPROVEMENTS, SKILL_RANKS, GEAR_ITEM_TYPES (+12 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.05
Nodes (104): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+96 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (82): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+74 more)

### Community 6 - "aeldari-weapons.mjs"
Cohesion: 0.07
Nodes (59): restoreInfamy(), spendDeadMight(), spendPain(), sceneVeilTotal(), rollPsyOpposed(), _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation() (+51 more)

### Community 7 - "esc"
Cohesion: 0.12
Nodes (62): CommandConsole, openCommandConsole(), applyDetailedCommand(), canManageSquad(), COMMAND_SETTING, createSquadTemplate(), loadCommandSquads(), mutateSquad() (+54 more)

### Community 8 - "gi"
Cohesion: 0.06
Nodes (67): abilityFor(), DEAD_MIGHT_ABILITIES, infamyContext(), infOf(), ipCard(), levelOf(), LOYAL_DESC, LOYAL_LABEL (+59 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (88): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+80 more)

### Community 10 - "craft.mjs"
Cohesion: 0.08
Nodes (23): bankFor(), buildAvailableSkills(), computeCombined(), CRAFT_CATEGORIES, CRAFT_FLAT, CRAFT_GROUPS, CRAFT_MATERIALS, CRAFT_QUALITY (+15 more)

### Community 11 - "bestiary.mjs"
Cohesion: 0.08
Nodes (56): bodyLook(), bodySize(), GLYPH, hashStr(), hoverAttrs(), layout(), LIVABLE, orbitDur() (+48 more)

### Community 12 - "context.mjs"
Cohesion: 0.09
Nodes (24): CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES, CREW_ACTION_CAP (+16 more)

### Community 13 - "WhDialog"
Cohesion: 0.06
Nodes (44): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager() (+36 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.07
Nodes (56): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyActiveEffectsToDerived(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps() (+48 more)

### Community 15 - "abilities.mjs"
Cohesion: 0.08
Nodes (26): CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts(), buildChapterOptions(), buildCultureLegionOptions(), buildLegionOptions() (+18 more)

### Community 16 - "core/utils.mjs"
Cohesion: 0.15
Nodes (26): actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), handleTurnEndAutomation(), handleTurnStartAutomation() (+18 more)

### Community 17 - "state-draft.mjs"
Cohesion: 0.05
Nodes (60): CharGenApp, ALIGN_ART, ALIGNS, APT_MAX, APT_PRESETS, ARCH_ART, archByRace(), archetypesFor() (+52 more)

### Community 18 - "apps/veil.mjs"
Cohesion: 0.05
Nodes (67): auspexScanBody(), crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), formulaRange(), inaccurate() (+59 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (56): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+48 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (38): ADDON_LIB, _bezier(), BODY_DIRS, BODY_TYPES, bodyDir(), bodyKey(), brainGlyph(), buildBodyLayers() (+30 more)

### Community 21 - "auto-combat.mjs"
Cohesion: 0.12
Nodes (41): autoResolveAttackMessage(), calcMaxAP(), calcMaxReactions(), chooseBestDefense(), computeRemainingHits(), executeQuickAttack(), extractAttackHits(), getCombatantForActor() (+33 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (45): ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0, heroTraits() (+37 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (49): AELDARI_CORSAIR_BANDS, AELDARI_WORLDS, AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, CULT_ROLES, CULTS (+41 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.12
Nodes (31): execSceneTeleport(), _nexusNotify(), openSceneNexus(), SceneNexus, addSceneToGroup(), assignSceneToSub(), cloneGroups(), createGroup() (+23 more)

### Community 25 - "._onClick"
Cohesion: 0.12
Nodes (14): currentScene(), readVeil(), veilContainerLabel(), VeilMystic, veilShift(), veilSigil(), writeVeil(), veilIcon() (+6 more)

### Community 26 - "CharGenApp"
Cohesion: 0.11
Nodes (33): barColor(), pct(), ROLE_ICON, vehicleHudData(), wireVehicleHud(), showRamDialog(), showRepairDialog(), showTerrainDialog() (+25 more)

### Community 27 - "power-armour-history.mjs"
Cohesion: 0.15
Nodes (36): powerArmourCohesionMod(), actorMatchesChaosGod(), ARMOUR_HISTORY_ALL, ARMOUR_HISTORY_BY_ID, ARMOUR_HISTORY_TABLE_ROLL, ARMOUR_HISTORY_TABLES, CHAOS_GOD_OPTIONS, createEmptyArmorHistoryEffects() (+28 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.08
Nodes (20): AELDARI_FULL_GEAR, G(), _GEAR_LIBRARY, GEAR_LIBRARY, AM, AST, AST_R, AST_W (+12 more)

### Community 29 - "actor-sheet.mjs"
Cohesion: 0.05
Nodes (64): deadMightContext(), painContext(), buildBandSelectOptions(), buildWorldSelectOptions(), getBand(), getWorld(), FORBIDDEN_COR_X, LOST_CHANCE (+56 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (35): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, openEnvironment(), refreshEnvWidget(), _widgetHTML(), _wireEnvDrag() (+27 more)

### Community 31 - "WarhammerShipSheet"
Cohesion: 0.12
Nodes (41): registerHotbarMacros(), registerSceneControlButtons(), addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), captureActorDamageState(), consumeAblativeLayers(), consumeAllAblativePools() (+33 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.14
Nodes (48): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+40 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (40): applyNightOp(), hasTalent(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction() (+32 more)

### Community 34 - "pickers.mjs"
Cohesion: 0.06
Nodes (68): APT_CHAR_ICON, APT_CHAR_KEYS, APT_SPEC_META, CAT_BADGE, CAT_RANK, KEY_COMBAT_SKILLS, SKILL_LOOKUP, ALIGN_LABEL (+60 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "ship-sheet.mjs"
Cohesion: 0.13
Nodes (15): SHIP_TYPES, ShipActionsCombatMixin, bindCrewCargoDefileListeners(), bindHangarListeners(), ShipHangarCraftMixin, bindOfficerEditListeners(), bindOfficerPublicListeners(), ShipOfficersMixin (+7 more)

### Community 37 - "saint.mjs"
Cohesion: 0.11
Nodes (32): nightSector(), armorColor(), clamp(), hudData(), pctOf(), actorEliteList(), calcEliteXpCost(), eliteMultiplier() (+24 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.13
Nodes (25): getEngineDefsForActor(), actorHasElite(), bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS, DEFAULT_TALENT_MOD, EXTRA_TALENT_MECH (+17 more)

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
Cohesion: 0.19
Nodes (21): buildHotbarMacroSpec(), buildWrappedApiCall(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS, executeCustomAction(), executeDrugMacro(), executeItemMacro() (+13 more)

### Community 44 - "helpers/utils.mjs"
Cohesion: 0.05
Nodes (67): CRITICAL_TABLES, getCriticalEffect(), publishAttackCard(), rollAttackDamages(), _executeAttackRoll(), resolveAttackHit(), buildAttackProfile(), MELEE_MODES (+59 more)

### Community 45 - "world-sync.mjs"
Cohesion: 0.10
Nodes (38): applyShipIdentity(), AMMO_CAT_ICON, DRUG_CAT_ICON, isGenericImg(), isManagedImg(), itemIconFor(), meleeFormIcon(), PSY_DISC (+30 more)

### Community 46 - "common.mjs"
Cohesion: 0.14
Nodes (47): inferMechSlug(), itemHasMech(), MECH_SLUGS, normalizeSlug(), DEF_FX, VEHICLE_TRAITS, registerActorSeeders(), ARSENAL_WATCH_FILES (+39 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (18): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+10 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.11
Nodes (25): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), getDeterministicNoiseOffset(), MIN_ATTACK_SEC, MIN_BURST_DUR_SEC, mulberry32(), normalizeRms() (+17 more)

### Community 49 - "craft.mjs"
Cohesion: 0.09
Nodes (25): _twinLinkByName(), applyCatalogOverlay(), applyItemPatch(), applyRawShieldPatch(), clonePatchValue(), dedupKey(), isEmptyAutomationValue(), lookupPatch() (+17 more)

### Community 50 - "VeilMystic"
Cohesion: 0.10
Nodes (34): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+26 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.09
Nodes (56): ATTRS, faIconize(), flushQueue(), GI_PATH, giUrl(), hasEmoji(), iconize(), iconizeHtml() (+48 more)

### Community 52 - "step-aspirations.mjs"
Cohesion: 0.12
Nodes (20): CharGenAspirationsMixin, EMPTY_ASP_FX, EMPTY_DIV_FX, EMPTY_SLOT(), fmtDelta(), TABLE_ICON, ASPIRATION_TABLES, aspirationById() (+12 more)

### Community 53 - "buildAutomationApi"
Cohesion: 0.17
Nodes (24): BALANCE_PARRY_MOD, calcDetailedReactions(), checkTypedReactionAvailable(), chooseAccurateBestDefense(), computeAccurateDefenseScores(), consumeActorReaction(), effectiveWeaponBalance(), evaluateParryWeapon() (+16 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.13
Nodes (22): ASSET(), DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS, DP_GODS_MAP (+14 more)

### Community 55 - "demon-prince-sheet.mjs"
Cohesion: 0.14
Nodes (21): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS, BATTLE_TERRAINS_MAP (+13 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.19
Nodes (41): fleetList(), chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview(), inspRegion(), inspRoute() (+33 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.08
Nodes (34): SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, CATEGORY_BASE_SIZE, CATEGORY_ICON, CATEGORY_SIZE_EXCEPTIONS (+26 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (27): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+19 more)

### Community 59 - "context.mjs"
Cohesion: 0.16
Nodes (20): buildCargoTypeOptions(), cargoRarity(), crewActionsPerSR(), getCargoType(), moralePerInfluence(), CRAFT_KINDS, schemImage(), ARC_ABBR (+12 more)

### Community 60 - "init.mjs"
Cohesion: 0.20
Nodes (26): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), CORE_ELITE_ENGINES, createEliteEngineHubClass(), detectStageFromActorItems() (+18 more)

### Community 61 - "gi"
Cohesion: 0.18
Nodes (24): feastOfFearActive(), lightOf(), myActor(), nlCulture(), nlData(), sceneState(), terrorOf(), terrorTier() (+16 more)

### Community 62 - "minion-manager.mjs"
Cohesion: 0.13
Nodes (23): actorInstanceKey(), calcOwnerReactions(), canEditActor(), computeSharedInitiativeOrder(), CONDITION_LABELS, createMinionManagerClass(), findResolvedDocForLink(), FORBIDDEN_WEAPON_CLASSES (+15 more)

### Community 63 - "shared.mjs"
Cohesion: 0.13
Nodes (3): changeInfamy(), ensureActorTabTemplate(), WarhammerCharacterSheet

### Community 64 - "forgeCatalog"
Cohesion: 0.18
Nodes (21): ability(), aeldariEntries(), asVariant(), baseSystem(), CH(), classicRecord(), commonEntries(), drukhariEntries() (+13 more)

### Community 65 - "character.mjs"
Cohesion: 0.10
Nodes (22): AEL_VEHICLES_RAW, AEL_VWEAPONS_RAW, applyVehicleCatalogOverlay(), _VEHICLE_LIBRARY, VEHICLE_LIBRARY, AIR, ARTY, CHAOS (+14 more)

### Community 66 - ".getData"
Cohesion: 0.16
Nodes (21): hasChargenIcon(), eliteCharParts(), displayName(), eliteCard(), eliteCost(), eliteDossier(), eliteIconKey(), eliteSigil() (+13 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.18
Nodes (25): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+17 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.12
Nodes (28): itemMatchesDarkSight(), canonicalAbilityName(), toSlug(), buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder() (+20 more)

### Community 69 - "constants/veil.mjs"
Cohesion: 0.12
Nodes (15): _addFlatDamage(), DEMON_INF_FORMULAS, DEMON_WEAPON_COMMON, DEMON_WEAPON_TABLES, DW_GODS, DW_GODS_MAP, propsFromRow(), rollDemonProperty() (+7 more)

### Community 70 - "implants.mjs"
Cohesion: 0.07
Nodes (19): _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0, BIONICS, CYBERNETICS, FX0 (+11 more)

### Community 71 - "context-ship-space.mjs"
Cohesion: 0.08
Nodes (32): crossedThresholds(), parseWeaponCapacity(), SHIP_PROPERTIES, SHIP_PROPERTIES_LIST, clampQuality(), O_GOOD, QUALITY_LABELS, QUALITY_SP (+24 more)

### Community 72 - "psy.mjs"
Cohesion: 0.07
Nodes (22): AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT, WT_FLAME (+14 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.07
Nodes (27): isAeldari(), CharGenTrainingPowersMixin, faithEffect(), resolveCultureFx(), groupSkillKeyOf(), nlCreationExtras(), applyMixins(), describeTalentEntry() (+19 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.11
Nodes (22): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton() (+14 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.15
Nodes (12): _isValidLoc(), openRigManager(), RigManager, openRigManager(), expandSlots(), fits(), isContainerRig(), itemSizeStr() (+4 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.09
Nodes (33): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, isHandShield(), parseShieldZones(), shieldArmorByLocation(), shieldCoverageLabel() (+25 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.09
Nodes (21): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+13 more)

### Community 78 - "bestiary-builders.mjs"
Cohesion: 0.13
Nodes (16): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+8 more)

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.14
Nodes (20): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE (+12 more)

### Community 81 - "steps"
Cohesion: 0.08
Nodes (25): GH_TOKEN, TAG, tag, jobs, release, name, on, push (+17 more)

### Community 82 - "ammo-library.mjs"
Cohesion: 0.11
Nodes (18): AELDARI_PSY_RAW, BIO, DISC_BY_FOLDER, DIV, dv, GOD, K, P() (+10 more)

### Community 83 - "imperialEntries"
Cohesion: 0.20
Nodes (19): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+11 more)

### Community 84 - "chargen-iconography.mjs"
Cohesion: 0.18
Nodes (15): actorEliteEntries(), CH, checkToken(), EliteBecomeMixin, eliteReqRows(), enOf(), GROUP_KEYS, orOptions() (+7 more)

### Community 85 - "generatorView"
Cohesion: 0.17
Nodes (16): baseFiltered(), browse(), byId(), catalog(), filteredCatalog(), generatorView(), header(), options() (+8 more)

### Community 86 - "throne.mjs"
Cohesion: 0.12
Nodes (24): GOD_CLAIM_TEXT, GOD_TYRANNY, GUARD_REGIMENTS, LOYAL_MINDSETS, LOYALIST_ELITES, LOYALIST_ORIGINS, LOYALIST_PRAYERS_LIBRARY, LOYALIST_TALENTS_LIBRARY (+16 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.07
Nodes (26): EXARCH_TALENTS_EXT, PATH_BOOK_EXT, PATHS_EXT, AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY (+18 more)

### Community 88 - "hooks.mjs"
Cohesion: 0.23
Nodes (12): registerDamageRelay(), PSY_DISCIPLINES, TECH_DISCIPLINES, _applyShipHullDamage(), bindVehicleShipHandlers(), _resolveTargetShip(), registerHooks(), bindSoulBurnHandlers() (+4 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.10
Nodes (19): ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, ruName(), SurgeonWindow, SYSTEMS (+11 more)

### Community 90 - "escHtml"
Cohesion: 0.20
Nodes (15): CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, ICONS, PAINTERLY_MAP, CHAOS_ICONS, cogRing(), imperialSkull() (+7 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 92 - "ship-combat.mjs"
Cohesion: 0.14
Nodes (15): getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE, SHIP_HISTORIES (+7 more)

### Community 93 - "bestiary-portraits.mjs"
Cohesion: 0.29
Nodes (12): syncExistingBestiaryArt(), ART_FALLBACK, BESTIARY_ART_KEYS, bestiaryArtKey(), bestiaryTokenDim(), isAstartesBestiaryRecord(), isPlaceholderArt(), P() (+4 more)

### Community 94 - "context-combat.mjs"
Cohesion: 0.15
Nodes (18): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast(), WRAITH_MODES (+10 more)

### Community 95 - "packDocs"
Cohesion: 0.18
Nodes (15): clearBestiaryPackCache(), descriptionOf(), folderLabel(), itemDisplayName(), metaOf(), openLibraryBrowser(), _cache, _indexCache (+7 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.18
Nodes (8): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, readVeilForScene()

### Community 97 - "guide.mjs"
Cohesion: 0.23
Nodes (9): md(), bookMd(), NightGuide, openNightGuide(), QUOTE, rollWarband(), SECTIONS, strip() (+1 more)

### Community 98 - "elite.mjs"
Cohesion: 0.15
Nodes (18): HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost(), warpCorruption(), ELITE_TALENT_INDEX_FIELDS (+10 more)

### Community 99 - "constants/items.mjs"
Cohesion: 0.08
Nodes (32): ARMOR_MOD_GROUPS, ARMOR_PROPERTIES, AVAILABILITY, DRUG_CATEGORIES, DRUG_CHAR_KEYS, DRUG_CONDITIONS, DRUG_DELIVERY, DRUG_DELIVERY_RU (+24 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.16
Nodes (7): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), prepareVehicleData(), RESTORE_DEFAULT_PICT, WarhammerActor

### Community 101 - "._base"
Cohesion: 0.33
Nodes (17): clawSection(), clawState(), combatId(), FRESH(), give(), givenNow(), infBonus(), ORDERS (+9 more)

### Community 102 - "helpers/powers.mjs"
Cohesion: 0.10
Nodes (36): condIconHTML(), CONDITION_ICONS, gearNameRu(), DISC_COLOR, discColor(), PSY_ICON, PSY_TARGETED, splitName() (+28 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.17
Nodes (11): applyOnAdd(), onAddFx(), toTalentSlug(), ownedTalents(), _resolveTalentKeyBySlug(), SOCIAL, TALENT_MECH, talentAttackContext() (+3 more)

### Community 104 - "render.mjs"
Cohesion: 0.31
Nodes (19): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+11 more)

### Community 105 - "WarhammerStarSystemSheet"
Cohesion: 0.22
Nodes (3): completeSystem(), worldNames(), WarhammerStarSystemSheet

### Community 106 - "WhDialog"
Cohesion: 0.13
Nodes (11): TRUE_FAITH_BOOK_NOTES, NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY, NAVIGATOR_MUTATIONS, navigatorHouseByKey(), navigatorMutationForRoll(), _normTech(), techPowerXpCost() (+3 more)

### Community 107 - "ship-corruption.mjs"
Cohesion: 0.15
Nodes (12): DAEMON_SHIP_DP, findDistortion(), findSubmutation(), SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS, SUB_BATTLE_ARC, SUB_DRUGGED, SUB_GODS (+4 more)

### Community 108 - "elite-archetypes.mjs"
Cohesion: 0.28
Nodes (14): NS, actorHasOtherPlayerOwner(), flagOf(), hasOwnerPerm(), HIT_NUM_BOUNDS, isPlainObject(), NIGHT_OP_KEYS, PROTO_KEYS (+6 more)

### Community 109 - "index.mjs"
Cohesion: 0.29
Nodes (8): SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES, hasEquippedArmor(), itemArray(), resolveAstartesKey(), resolveHitScan(), resolveProfileKey()

### Community 110 - ".getData"
Cohesion: 0.23
Nodes (4): requiredPathKeys(), CharGenOriginAlignMixin, sysPath(), originByKey()

### Community 111 - "tech-powers-library.mjs"
Cohesion: 0.17
Nodes (11): parseTechHeader(), ANI, CYB, DISC_BY_FOLDER, MOT, NOO, SUBTYPE_FIX, TC() (+3 more)

### Community 112 - "app.mjs"
Cohesion: 0.16
Nodes (17): mountSettingsConfigBanner(), mountSettingsSidebarButton(), nowTimeStr(), openSystemSettings(), readAllValues(), registerSystemSettingsUI(), SystemSettingsMenuLauncher, VALID_SECTIONS (+9 more)

### Community 113 - "packIndex"
Cohesion: 0.21
Nodes (6): _twinDeleting, _twinLookup(), packIndex(), eliteTalentNames(), EliteMixin, lazyElite()

### Community 114 - "bestiary-expanded-xenos.mjs"
Cohesion: 0.15
Nodes (7): FX0, GOD_GIFT_LIBRARY, GOD_GIFTS, MUTATION_LIBRARY, MUTATION_TABLE, MUTATIONS, subText()

### Community 115 - "bestiary-nurgle.mjs"
Cohesion: 0.23
Nodes (12): {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, dis, unnat, nat, fear, sizeTr
}, CLOUD_FLIES, CONTAGION(), deathGuardEntries(), DG_COMPANIES, DG_CORE, DISGUSTINGLY, makeRec() (+4 more)

### Community 116 - "bioscan.mjs"
Cohesion: 0.26
Nodes (8): _dt, WH_DICE, _whBindTray(), _whBuildTray(), _whDTFormula(), _whMountTray(), _whRenderTray(), _whRollTray()

### Community 117 - "damage.mjs"
Cohesion: 0.11
Nodes (32): applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), markDead(), OP_LABEL, parseCritical() (+24 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.20
Nodes (13): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+5 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "legacy-sheet.mjs"
Cohesion: 0.27
Nodes (11): _api(), createWhAppBase(), _FallbackBase(), binaryCant(), decorateCogFrame(), LITANIES, LITANIES_CHAOS, LITANIES_NIGHT (+3 more)

### Community 121 - "hud.mjs"
Cohesion: 0.07
Nodes (63): ARMOR_PARTS, HUD_TYPES, hudActor(), _hudActorKey(), initHUD(), PSY_TARGETED, refreshHUD(), scheduleHUD() (+55 more)

### Community 122 - "power-armour.mjs"
Cohesion: 0.25
Nodes (10): DEFAULT_TALENT_MOD, isPowerArmourFearless(), powerArmourAttackCtxProvider(), powerArmourFearMods(), powerArmourRollFxProvider(), powerArmourTestModProvider(), pushProviderOnce(), registerPowerArmourProviders() (+2 more)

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

### Community 127 - "bestiary-expanded-galaxy.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 128 - "map-render.mjs"
Cohesion: 0.10
Nodes (49): focusSystemOnMap(), initSectorDrawer(), refreshSectorDrawer(), toggleSectorDrawer(), smoothPath(), animateView(), applyCam(), enterSystem() (+41 more)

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

### Community 136 - "techIcon"
Cohesion: 0.21
Nodes (14): autoRollInitiative(), initiativePlan(), isKnife(), isPistol(), registerInitiative(), vehicleOperator(), WhCombatant, getAstartesHouseruleMods() (+6 more)

### Community 137 - "vitals.mjs"
Cohesion: 0.33
Nodes (8): archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS, IMP, NL

### Community 139 - "legacy-sheet.mjs"
Cohesion: 0.16
Nodes (13): DEFERRED_TEMPLATES, ensureItemPartTemplate(), ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded, loadFn() (+5 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "loyalists/boot.mjs"
Cohesion: 0.23
Nodes (14): PSY_FX_PROVIDERS, TEST_MOD_PROVIDERS, activePrayerOf(), _chargeQueues, hasItem(), loyalFearMods(), queueChargeTake(), registerLoyalistMechanics() (+6 more)

### Community 142 - "._rollSkill"
Cohesion: 0.29
Nodes (7): getCommandModifiers(), talentMentions(), talentRerolls(), talentTestMods(), RollMixin, SKILL_EN, skillKeyFromLabel()

### Community 143 - "elite-icons.mjs"
Cohesion: 0.32
Nodes (7): ELITE_ICON_FILES, eliteEmblemKey(), eliteEmblemPath(), eliteEmblemUrl(), GOD_RULES, GROUP_RULES, NAME_RULES

### Community 145 - "P"
Cohesion: 0.57
Nodes (7): clamp(), compactCard(), compactChatCards(), el(), hasControl(), kids(), txt()

### Community 146 - "nightlords-data.mjs"
Cohesion: 0.22
Nodes (8): fmt(), FX0, NECRO_IMPLANTS, SLOT, NL_CHARGEN, NL, NL_ELITES_RAW, NL_ELITES

### Community 148 - "cogitator-audio.mjs"
Cohesion: 0.14
Nodes (25): isAudioContextReady(), applyMotionMode(), clickNoise(), COGITATOR_CUES, CogitatorAudio, CUE_LEVEL_TRIM, _customBuffers, effectiveCueGain() (+17 more)

### Community 149 - "CogitatorConsole"
Cohesion: 0.21
Nodes (4): bootLines(), CogitatorConsole, getCog(), secLabel()

### Community 150 - "scroll-keeper.mjs"
Cohesion: 0.31
Nodes (10): applyScroll(), ensureScrollTracker(), installScrollKeeper(), pathOf(), resolve(), SCROLL_TAGS, _scrolledByRoot, segment() (+2 more)

### Community 151 - "_at"
Cohesion: 0.47
Nodes (10): _at(), _f(), limbActuator(), limbBand(), limbCables(), limbGlyph(), limbPiston(), limbTerminal() (+2 more)

### Community 154 - "CraftWorkshop"
Cohesion: 0.19
Nodes (6): _crafterChoices(), CraftWorkshop, _newProject(), openCraftWorkshop(), bankFromTable(), craftIcon()

### Community 155 - "cogitator.mjs"
Cohesion: 0.14
Nodes (20): castShow(), CogCast, _consoles, createCogitator(), defaultCogitator(), linkCommand(), newPage(), pageCommands() (+12 more)

### Community 156 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (17): CAT_GROUPS, MODE_META, QUALITY_SHORT, BIO_OUTCOMES, BIO_TARGET_MAP, BIO_TARGET_QUALITY, BIO_TEST_SKILLS, biomassFor() (+9 more)

### Community 157 - "select-skin.mjs"
Cohesion: 0.24
Nodes (19): buildOptionsDOM(), closeSelectPopup(), commitOption(), COPY_VARS, ensurePopup(), findNextEnabled(), initSelectSkin(), isSkinnedSelect() (+11 more)

### Community 158 - "intoxication.mjs"
Cohesion: 0.31
Nodes (7): DETOX, excessIntox(), INTOX_TABLE, intoxEffects(), metabolismLevel(), PAIN_PER_TOXICITY, ZERO_TOXICITY_NOTE

### Community 160 - "item-sheet.mjs"
Cohesion: 0.12
Nodes (21): buildDisciplineContext(), WEAPON_TYPES, itemSpecificQuality(), normQuality(), qualityInfo(), applyCharacterContext(), applyQualityReminders(), buildItemHeader() (+13 more)

### Community 161 - "CogitatorManager"
Cohesion: 0.19
Nodes (10): CogitatorManager, cogRoot(), cogSubfolders(), ensureCogRoot(), isCog(), listCogitators(), openCogitator(), openCogitatorManager() (+2 more)

### Community 167 - "CharGenCharsAptitudesMixin"
Cohesion: 0.21
Nodes (3): CharGenCharsAptitudesMixin, parseSkillEntryToDef(), radarSVG()

## Knowledge Gaps
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `aeldari-weapons.mjs` to `action-wheel.mjs`, `editor-wire.mjs`, `protectorate-engine.mjs`, `esc`, `gi`, `bestiary.mjs`, `context.mjs`, `WhDialog`, `apps/chargen.mjs`, `abilities.mjs`, `core/utils.mjs`, `state-draft.mjs`, `apps/veil.mjs`, `library.mjs`, `auto-combat.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `CharGenApp`, `power-armour-history.mjs`, `actor-sheet.mjs`, `tracker.mjs`, `WarhammerShipSheet`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `pickers.mjs`, `packDocs`, `ship-sheet.mjs`, `saint.mjs`, `ship-forge.mjs`, `apps/veil.mjs`, `auto-combat.mjs`, `hotbar-macros.mjs`, `helpers/utils.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `step-aspirations.mjs`, `systems-overview.mjs`, `demon-prince-sheet.mjs`, `inspector.mjs`, `context.mjs`, `init.mjs`, `gi`, `minion-manager.mjs`, `character.mjs`, `.getData`, `libraries.mjs`, `apps/environment.mjs`, `constants/veil.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `chargen-iconography.mjs`, `generatorView`, `throne.mjs`, `hooks.mjs`, `infamy-points.mjs`, `escHtml`, `packDocs`, `guide.mjs`, `elite.mjs`, `._base`, `helpers/powers.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `index.mjs`, `.getData`, `packIndex`, `damage.mjs`, `legacy-sheet.mjs`, `hud.mjs`, `map-render.mjs`, `engine.mjs`, `legacy-sheet.mjs`, `._rollSkill`, `CogitatorConsole`, `CraftWorkshop`, `cogitator.mjs`, `craft-workshop.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `CharGenEventsComboMixin`, `CharGenCharsAptitudesMixin`?**
  _High betweenness centrality (0.437) - this node is a cross-community bridge._
- **Are the 62 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 62 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.06791510611735331 - nodes in this community are weakly interconnected._
- **Why does `CharGenStateDraftMixin` connect `CharGenStateDraftMixin` to `state-draft.mjs`, `WhDialog`, `index.mjs`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `editor-wire.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.09557109557109557 - nodes in this community are weakly interconnected._
- **Why does `CHARACTERISTICS` connect `hud.mjs` to `action-wheel.mjs`, `boot/init.mjs`, `aeldari-weapons.mjs`, `esc`, `._rollSkill`, `abilities.mjs`, `state-draft.mjs`, `apps/veil.mjs`, `actor-sheet.mjs`, `item-sheet.mjs`, `pickers.mjs`, `helpers/utils.mjs`, `world-sync.mjs`, `step-aspirations.mjs`, `.getData`, `CharGenTrainingPowersMixin`, `chargen-iconography.mjs`, `context-combat.mjs`, `constants/items.mjs`, `helpers/powers.mjs`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `boot/init.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.09462365591397849 - nodes in this community are weakly interconnected._