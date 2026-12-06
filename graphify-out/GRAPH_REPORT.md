# Graph Report - warhammer-dbc  (2026-12-06)

## Corpus Check
- 490 files · ~1,736,677 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 62 file(s) not represented in the graph (top: .hbs 61, (none) 1)

## Summary
- 4915 nodes · 14970 edges · 177 communities (164 shown, 13 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 211 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8e27b415`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- editor-wire.mjs
- damage.mjs
- protectorate-engine.mjs
- cogitator-gen.mjs
- elite-view.mjs
- aeldari-weapons.mjs
- esc
- saint.mjs
- combat/command.mjs
- craft.mjs
- bestiary.mjs
- constants/ship.mjs
- gear-grant.mjs
- apps/chargen.mjs
- abilities.mjs
- core/utils.mjs
- state-draft.mjs
- talent-mechanics.mjs
- combat/vehicle.mjs
- library.mjs
- hooks.mjs
- ship-quality.mjs
- damage.mjs
- battle-hq.mjs
- ._onClick
- CharGenApp
- defense.mjs
- characteristics.mjs
- elite-consoles.mjs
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
- auto-combat.mjs
- actor-sheet.mjs
- constants/items.mjs
- common.mjs
- inspSystem
- necro-hack.mjs
- craft.mjs
- VeilMystic
- name-gen.mjs
- sector-fleet.mjs
- step-training-powers.mjs
- systems-overview.mjs
- demon-prince-sheet.mjs
- inspector.mjs
- bestiary-engine.mjs
- craft-workshop.mjs
- actor-sheet.mjs
- init.mjs
- gi
- automation/init.mjs
- shared.mjs
- daemon-sheet.mjs
- character.mjs
- .getData
- libraries.mjs
- apps/environment.mjs
- ui.mjs
- implants.mjs
- ship-blueprint.mjs
- psy.mjs
- CharGenTrainingPowersMixin
- bestiary-builders.mjs
- constants/environment.mjs
- rig-manager.mjs
- constants/veil.mjs
- aeldari-armor.mjs
- psychic-powers-library.mjs
- implants.mjs
- helpers/powers.mjs
- ammo-library.mjs
- pack-cache.mjs
- chargen-iconography.mjs
- ship-hud.mjs
- runner.mjs
- elite-archetypes.mjs
- toad-rules.mjs
- infamy-points.mjs
- escHtml
- tarot.mjs
- context-combat.mjs
- skills.mjs
- quality.mjs
- library-browser.mjs
- forgeCatalog
- actor.mjs
- ._showElitePicker
- gear-library.mjs
- tech-powers-library.mjs
- ._base
- sheet-helpers.mjs
- talent-mechanics.mjs
- render.mjs
- WarhammerStarSystemSheet
- WhDialog
- WhDialog
- elite-archetypes.mjs
- index.mjs
- step-origin-align.mjs
- bestiary-portraits.mjs
- app.mjs
- WarhammerHordeSheet
- bestiary-expanded-xenos.mjs
- pickers.mjs
- bioscan.mjs
- buildImplantsSvg
- imperial-arsenal.mjs
- organize.mjs
- WarhammerDaemonSheet
- WarhammerSettingsApp
- PickerMixin
- bestiary-tyranids.mjs
- scroll-keeper.mjs
- PF
- psyker-tables.mjs
- techIcon
- map-render.mjs
- CharGenStateDraftMixin
- bestiary-expanded-galaxy.mjs
- themes.mjs
- intoxication.mjs
- buildImplantsSvg
- hud.mjs
- elite.mjs
- techIcon
- vitals.mjs
- chat-compact.mjs
- legacy-sheet.mjs
- bioscan.mjs
- loyalists/boot.mjs
- ship-quality.mjs
- elite-icons.mjs
- drugs-body.mjs
- P
- drukhari-gear.mjs
- boot/init.mjs
- cogitator-audio.mjs
- CogitatorConsole
- scroll-keeper.mjs
- _at
- context.mjs
- CraftWorkshop
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- intoxication.mjs
- CharGenGearDossierMixin
- item-sheet.mjs
- CogitatorManager
- P
- skills-grant.mjs
- ship-combat.mjs
- bestiary-portraits.mjs
- CharGenEventsComboMixin
- CharGenCharsAptitudesMixin
- gear-localization.mjs
- ._rollSkill
- CharGenApp
- hand-shield.mjs
- ritual-presets.mjs
- drukhari-splinter.mjs
- craft-icons.mjs
- helpers/conditions.mjs
- navigator-powers.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 503 edges
2. `applyChatMode()` - 136 edges
3. `chatMode()` - 127 edges
4. `evalTest()` - 80 edges
5. `buildAutomationApi()` - 64 edges
6. `rollIcon()` - 64 edges
7. `testOpts()` - 59 edges
8. `wireSectorDrawer()` - 54 edges
9. `VeilMystic` - 44 edges
10. `WhDialog` - 41 edges

## Surprising Connections (you probably didn't know these)
- `applyDamageToActor()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/damage.mjs → critical-tables.mjs
- `rollAttackDamages()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/attack/damage-roll.mjs → critical-tables.mjs
- `renderRulerBanner()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/map-render.mjs → module/apps/sector/geometry.mjs
- `buildAutomationApi()` --indirect_call--> `getEngineState()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs
- `buildAutomationApi()` --indirect_call--> `spendEngineAction()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs

## Import Cycles
- None detected.

## Communities (177 total, 13 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.09
Nodes (60): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, charSectors(), chipHtml(), clampPanelToViewport(), clearArcs() (+52 more)

### Community 1 - "editor-wire.mjs"
Cohesion: 0.10
Nodes (60): deleteSel(), doSearch(), editSel(), finishPolygon(), onMapClick(), pickShip(), promptRegion(), select() (+52 more)

### Community 2 - "damage.mjs"
Cohesion: 0.12
Nodes (29): getCommandModifiers(), applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), markDead(), OP_LABEL (+21 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.07
Nodes (85): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+77 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (84): genUnique(), addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH (+76 more)

### Community 6 - "aeldari-weapons.mjs"
Cohesion: 0.12
Nodes (26): spendDeadMight(), sceneVeilTotal(), rollPsyOpposed(), _showContestDialog(), _performSwerve(), _resolveRam(), _resolveRepair(), _resolveTerrain() (+18 more)

### Community 7 - "esc"
Cohesion: 0.09
Nodes (71): CommandConsole, openCommandConsole(), applyDetailedCommand(), canManageSquad(), COMMAND_SETTING, createSquadTemplate(), loadCommandSquads(), mutateSquad() (+63 more)

### Community 8 - "saint.mjs"
Cohesion: 0.09
Nodes (48): VIRTUE_MIRROR, loyalVirtueByKey(), gi(), activeSigns(), card(), corOf(), GOD_RU, INSANITY_STEPS (+40 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (77): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+69 more)

### Community 10 - "craft.mjs"
Cohesion: 0.08
Nodes (23): bankFor(), buildAvailableSkills(), computeCombined(), CRAFT_CATEGORIES, CRAFT_FLAT, CRAFT_GROUPS, CRAFT_MATERIALS, CRAFT_QUALITY (+15 more)

### Community 11 - "bestiary.mjs"
Cohesion: 0.09
Nodes (41): systemsData(), ALLEGIANCE, ATMOSPHERE_PRESENCE, ATMOSPHERE_TYPE, BODY_SIZES, BODY_TYPES, CLIMATE, GRAVITY (+33 more)

### Community 12 - "constants/ship.mjs"
Cohesion: 0.10
Nodes (24): CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES, CREW_ACTION_CAP (+16 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.15
Nodes (22): packDocs(), CreationMixin, cleanGearName(), extractGearRequests(), GEAR_PACK_NAMES, GearGrantCreationMixin, gearPackIdsForKind(), LINKED_CUSTODES_WEAPONS (+14 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.06
Nodes (55): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps(), applyFrenzyCore() (+47 more)

### Community 15 - "abilities.mjs"
Cohesion: 0.07
Nodes (32): ASPIRATION_TABLES, aspirationById(), ASPIRATIONS, LOYAL_ASPIRATION_TABLES, CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION (+24 more)

### Community 16 - "core/utils.mjs"
Cohesion: 0.14
Nodes (25): extractActorFearRating(), actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), registerTurnAutomation() (+17 more)

### Community 17 - "state-draft.mjs"
Cohesion: 0.09
Nodes (39): ALIGN_ART, ALIGNS, APT_CHAR_ICON, APT_CHAR_KEYS, APT_MAX, APT_SPEC_META, ARCH_ART, CH (+31 more)

### Community 18 - "talent-mechanics.mjs"
Cohesion: 0.06
Nodes (48): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), SIGIL_RUNES, _tarotSlots(), DEMON_INF_FORMULAS, DEMON_WEAPON_COMMON (+40 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (56): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+48 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (13): ADDON_LIB, BODY_DIRS, BODY_TYPES, CAT_COLORS, IMPLANT_KINDS, JOINTS, LIMB_BY_BODY, LIMB_OUTLINE (+5 more)

### Community 21 - "hooks.mjs"
Cohesion: 0.18
Nodes (16): registerDamageRelay(), SKILL_RANKS, PSY_DISCIPLINES, TECH_DISCIPLINES, fateTerm(), _applyShipHullDamage(), bindVehicleShipHandlers(), _resolveTargetShip() (+8 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (44): ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0, heroTraits() (+36 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (53): AELDARI_CORSAIR_BANDS, AELDARI_WORLDS, AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, classicRecord(), CULT_ROLES (+45 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.12
Nodes (30): openEnvironment(), execSceneTeleport(), _nexusNotify(), openSceneNexus(), SceneNexus, addSceneToGroup(), assignSceneToSub(), cloneGroups() (+22 more)

### Community 25 - "._onClick"
Cohesion: 0.14
Nodes (11): currentScene(), readVeil(), VeilMystic, veilShift(), veilSigil(), writeVeil(), veilIcon(), veilLevelInfo() (+3 more)

### Community 26 - "CharGenApp"
Cohesion: 0.08
Nodes (32): ROLE_ICON, VEH_TPL, wireVehicleHud(), showRamDialog(), showRepairDialog(), showTerrainDialog(), ARMOUR_SIDES, CHASSIS_MANOEUVRE_BONUS (+24 more)

### Community 27 - "defense.mjs"
Cohesion: 0.19
Nodes (22): wire(), _evadeSituational(), evasionOutcome(), _performDodge(), _performParry(), walkerPilot(), handWeaponIds(), BALANCE_PARRY_MOD (+14 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.07
Nodes (20): AELDARI_FULL_GEAR, CLONE_FIELD_TABLE, DRUKHARI_GEAR, SHADOW_FIELD, STUB_RULES, G(), _GEAR_LIBRARY, GEAR_LIBRARY (+12 more)

### Community 29 - "elite-consoles.mjs"
Cohesion: 0.11
Nodes (27): FORBIDDEN_COR_X, LOST_CHANCE, PATH_BOOK, PATH_RULES, activeRows(), ANY_SPEC, EN_FLAT, EN_GROUP (+19 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (35): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, refreshEnvWidget(), _widgetHTML(), _wireEnvDrag(), WX (+27 more)

### Community 31 - "WarhammerShipSheet"
Cohesion: 0.14
Nodes (36): registerHotbarMacros(), addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), captureActorDamageState(), consumeAblativeLayers(), consumeAllAblativePools(), estimateNetDamageForTarget() (+28 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.11
Nodes (57): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+49 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (41): applyNightOp(), hasTalent(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction() (+33 more)

### Community 34 - "pickers.mjs"
Cohesion: 0.17
Nodes (27): aptitudeCat(), CHAR_COST, CHAR_STEPS, charAptitudeSet(), charCostXP(), clampIdx(), DYNAMIC_APT_TALENTS, dynamicAptKind() (+19 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "ship-sheet.mjs"
Cohesion: 0.12
Nodes (16): SHIP_TYPES, ShipActionsCombatMixin, bindCrewCargoDefileListeners(), ShipCrewCargoDefileMixin, bindHangarListeners(), ShipHangarCraftMixin, bindOfficerEditListeners(), bindOfficerPublicListeners() (+8 more)

### Community 37 - "saint.mjs"
Cohesion: 0.14
Nodes (25): actorEliteList(), hasElite(), activeCon(), cid(), nightButtonVisible(), nightFearMods(), sid(), DEF_PC (+17 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.13
Nodes (24): actorHasElite(), bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS, DEFAULT_TALENT_MOD, EXTRA_TALENT_MECH, extractBrutalChargeBonus() (+16 more)

### Community 39 - "ship-forge.mjs"
Cohesion: 0.16
Nodes (39): nightCard(), originByRoll(), originTraitData(), isClawLord(), eliteResList(), nlFlags(), nlPath(), setNl() (+31 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.13
Nodes (38): AP_ZONES, armourRows(), catalogView(), CHARS, chips(), createBar(), DAEMON_GOD_RU, DAEMON_RANK_RU (+30 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.09
Nodes (31): BOOK_KEY_ALIASES, BOOK_NAMES, BOOK_ROOTS, bookOf(), BOOKS, cleanEmpty(), ensurePackFolders(), inSet() (+23 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.14
Nodes (25): buildBestiaryItems(), clone(), createBestiaryActor(), createBestiaryHorde(), defaultSceneCenter(), _docIndex, estimateRecordSoak(), expandTokens() (+17 more)

### Community 43 - "auto-combat.mjs"
Cohesion: 0.10
Nodes (46): BALANCE_PARRY_MOD, calcDetailedReactions(), checkTypedReactionAvailable(), chooseAccurateBestDefense(), computeAccurateDefenseScores(), consumeActorReaction(), effectiveWeaponBalance(), evaluateParryWeapon() (+38 more)

### Community 44 - "actor-sheet.mjs"
Cohesion: 0.06
Nodes (47): CRITICAL_TABLES, getCriticalEffect(), publishAttackCard(), rollAttackDamages(), resolveAttackHit(), psyExpr(), psyValue(), resolvePsyProps() (+39 more)

### Community 45 - "constants/items.mjs"
Cohesion: 0.10
Nodes (21): buildDisciplineContext(), DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY, AVAILABILITY, DRUG_CATEGORIES, DRUG_CHAR_KEYS, DRUG_CONDITIONS (+13 more)

### Community 46 - "common.mjs"
Cohesion: 0.16
Nodes (44): inferMechSlug(), DEF_FX, VEHICLE_TRAITS, registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder(), seedArsenalEquipment(), ICON_PACKS (+36 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (17): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+9 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.14
Nodes (13): ac(), activeTheme(), buildIR(), buildNoiseBuffers(), _last, makeSatCurve(), playSfx(), playUiSfx() (+5 more)

### Community 49 - "craft.mjs"
Cohesion: 0.09
Nodes (26): _twinLinkByName(), applyCatalogOverlay(), applyItemPatch(), applyRawShieldPatch(), clonePatchValue(), dedupKey(), isEmptyAutomationValue(), lookupPatch() (+18 more)

### Community 50 - "VeilMystic"
Cohesion: 0.10
Nodes (34): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+26 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.09
Nodes (56): ATTRS, faIconize(), flushQueue(), GI_PATH, giUrl(), hasEmoji(), iconize(), iconizeHtml() (+48 more)

### Community 52 - "sector-fleet.mjs"
Cohesion: 0.12
Nodes (31): auspexScanBody(), crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), formulaRange(), inaccurate() (+23 more)

### Community 53 - "step-training-powers.mjs"
Cohesion: 0.11
Nodes (14): IMPERIAL_FAITH_TRADITIONS, LOYAL_VIRTUES, TRUE_FAITH_BOOK_NOTES, resolveCultureFx(), NL_CHARGEN, cloakedTraitData(), FX0, NL_ARCHETYPES (+6 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.11
Nodes (24): ASSET(), DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS, DP_GODS_MAP (+16 more)

### Community 55 - "demon-prince-sheet.mjs"
Cohesion: 0.13
Nodes (22): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), openBattleHQ(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS (+14 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.10
Nodes (67): chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview(), inspRegion(), inspRoute(), inspShip() (+59 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.11
Nodes (23): SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, CATEGORY_BASE_SIZE, CATEGORY_ICON, CATEGORY_SIZE_EXCEPTIONS (+15 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.15
Nodes (26): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+18 more)

### Community 59 - "actor-sheet.mjs"
Cohesion: 0.04
Nodes (70): abilityFor(), changeInfamy(), DEAD_MIGHT_ABILITIES, deadMightContext(), infamyContext(), infOf(), ipCard(), levelOf() (+62 more)

### Community 60 - "init.mjs"
Cohesion: 0.22
Nodes (24): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), CORE_ELITE_ENGINES, createEliteEngineHubClass(), detectStageFromActorItems() (+16 more)

### Community 61 - "gi"
Cohesion: 0.10
Nodes (32): feastOfFearActive(), LIGHT, lightOf(), md(), myActor(), nlData(), sceneState(), terrorOf() (+24 more)

### Community 62 - "automation/init.mjs"
Cohesion: 0.08
Nodes (61): getEngineDefsForActor(), openEliteEngineHub(), addSceneControlTools(), buildHotbarMacroSpec(), buildWrappedApiCall(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS (+53 more)

### Community 64 - "daemon-sheet.mjs"
Cohesion: 0.11
Nodes (19): overview(), _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openContractDialog(), openEditImprovementDialog(), openSystemsOverview() (+11 more)

### Community 65 - "character.mjs"
Cohesion: 0.10
Nodes (22): AEL_VEHICLES_RAW, AEL_VWEAPONS_RAW, applyVehicleCatalogOverlay(), _VEHICLE_LIBRARY, VEHICLE_LIBRARY, AIR, ARTY, CHAOS (+14 more)

### Community 66 - ".getData"
Cohesion: 0.16
Nodes (22): hasChargenIcon(), eliteEmblemUrl(), eliteCharParts(), displayName(), eliteCard(), eliteCost(), eliteDossier(), eliteIconKey() (+14 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.19
Nodes (23): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+15 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.14
Nodes (25): isActiveGM(), buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder(), docNameCandidates(), evaluateCandidateMatch() (+17 more)

### Community 69 - "ui.mjs"
Cohesion: 0.26
Nodes (18): getTurnBudget(), isAutoCombatResolveOn(), setTurnBudget(), spendAP(), statusInfo(), canSee(), conditionChips(), dispositionKey() (+10 more)

### Community 70 - "implants.mjs"
Cohesion: 0.08
Nodes (19): _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0, BIONICS, CYBERNETICS, FX0 (+11 more)

### Community 71 - "ship-blueprint.mjs"
Cohesion: 0.15
Nodes (15): SHIP_PROPERTIES, SHIP_PROPERTIES_LIST, ARC_ABBR, ARC_LABEL, ARC_SPOT, BLUEPRINT_ICONS, buildBlueprint(), down() (+7 more)

### Community 72 - "psy.mjs"
Cohesion: 0.09
Nodes (17): AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT, WT_FLAME (+9 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.12
Nodes (13): isAeldari(), CharGenTrainingPowersMixin, faithEffect(), groupSkillKeyOf(), nlCreationExtras(), describeTalentEntry(), displayName(), _getTalentLookup() (+5 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.12
Nodes (21): openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton(), openBestiary() (+13 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.16
Nodes (11): _isValidLoc(), openRigManager(), RigManager, expandSlots(), fits(), isContainerRig(), itemSizeStr(), parseSize() (+3 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.15
Nodes (21): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, computePathPassives(), classifyImplant(), cloneFieldTier(), isHaemonculus() (+13 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.09
Nodes (21): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+13 more)

### Community 78 - "aeldari-armor.mjs"
Cohesion: 0.17
Nodes (7): {
  CH, SK, tr, ab, wp, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, HIVE_FLEETS, INSTINCT, LIVING_AMMO, TYRANID_DEFS, tyranidEntries()

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.14
Nodes (20): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE (+12 more)

### Community 81 - "helpers/powers.mjs"
Cohesion: 0.14
Nodes (18): DISC_COLOR, PSY_ICON, PSY_TARGETED, TECH_COLOR, TECH_ICON, ASTRO_DISTORTION, PSY_ACTIONS, PSY_MODES (+10 more)

### Community 82 - "ammo-library.mjs"
Cohesion: 0.11
Nodes (18): AELDARI_PSY_RAW, BIO, DISC_BY_FOLDER, DIV, dv, GOD, K, P() (+10 more)

### Community 83 - "pack-cache.mjs"
Cohesion: 0.24
Nodes (9): clearBestiaryPackCache(), _twinDeleting, _twinLookup(), _cache, _indexCache, installPackCache(), invalidatePack(), packIndex() (+1 more)

### Community 84 - "chargen-iconography.mjs"
Cohesion: 0.17
Nodes (16): actorEliteEntries(), calcEliteXpCost(), eliteMultiplier(), formatEliteSummary(), parseEliteBaseXp(), CH, checkToken(), EliteBecomeMixin (+8 more)

### Community 85 - "ship-hud.mjs"
Cohesion: 0.20
Nodes (29): hubResourcePill(), shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit() (+21 more)

### Community 86 - "runner.mjs"
Cohesion: 0.17
Nodes (16): baseFiltered(), browse(), byId(), catalog(), filteredCatalog(), generatorView(), header(), options() (+8 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.05
Nodes (37): EXARCH_TALENTS_EXT, PATH_BOOK_EXT, PATHS_EXT, AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY (+29 more)

### Community 88 - "toad-rules.mjs"
Cohesion: 0.27
Nodes (11): get(), isPsyRatingTalent(), MIRACLE_NAMES, PRAYER_NAMES, psyRatingTalentCost(), registerToadSettings(), toadBprOn(), toadFailK() (+3 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.13
Nodes (9): ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, ruName(), SurgeonWindow, SYSTEMS (+1 more)

### Community 90 - "escHtml"
Cohesion: 0.17
Nodes (18): archetypeIconKey(), CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, chargenIconUrl(), ICONS, PAINTERLY_MAP, raceIconKey() (+10 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 92 - "context-combat.mjs"
Cohesion: 0.12
Nodes (22): DW_GODS_MAP, activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldModeEffects(), fieldSuitFor(), GHOST_MODES, Q_ORDER (+14 more)

### Community 93 - "skills.mjs"
Cohesion: 0.20
Nodes (19): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+11 more)

### Community 94 - "quality.mjs"
Cohesion: 0.13
Nodes (18): crossedThresholds(), DAEMON_SHIP_DP, findDistortion(), findSubmutation(), SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS, SUB_BATTLE_ARC, SUB_DRUGGED (+10 more)

### Community 95 - "library-browser.mjs"
Cohesion: 0.15
Nodes (16): descriptionOf(), folderLabel(), itemDisplayName(), metaOf(), openLibraryBrowser(), DISORDER_LIBRARY, FEAR_RATINGS, lookupTable() (+8 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.18
Nodes (9): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, readVeilForScene() (+1 more)

### Community 97 - "actor.mjs"
Cohesion: 0.22
Nodes (18): ability(), aeldariEntries(), asVariant(), baseSystem(), CH(), commonEntries(), drukhariEntries(), forgeCatalog() (+10 more)

### Community 98 - "._showElitePicker"
Cohesion: 0.17
Nodes (10): EliteMixin, getSearchText(), getTalentLookup(), lazyElite(), eliteSearchText(), eliteTalents(), folderNameOf(), indexEliteTalents() (+2 more)

### Community 99 - "gear-library.mjs"
Cohesion: 0.15
Nodes (26): WEAPON_TYPES, buildQualityChatBlock(), capUpgradeQuality(), DRUKHARI_ACQ, DRUKHARI_QUALITY_LIST, drukhariQualityEffects(), eldarQualityEffects(), isDrukhariItem() (+18 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.16
Nodes (7): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), prepareVehicleData(), RESTORE_DEFAULT_PICT, WarhammerActor

### Community 101 - "._base"
Cohesion: 0.33
Nodes (17): clawSection(), clawState(), combatId(), FRESH(), give(), givenNow(), infBonus(), ORDERS (+9 more)

### Community 102 - "sheet-helpers.mjs"
Cohesion: 0.17
Nodes (26): gearNameRu(), splitName(), applyAbilitiesTalentsContext(), applyAspirationsContext(), applyFaithContext(), applyTraitsContext(), mechTags(), paras() (+18 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.13
Nodes (21): applyOnAdd(), onAddFx(), itemHasMech(), MECH_SLUGS, normalizeSlug(), toTalentSlug(), ownedTalents(), _resolveTalentKeyBySlug() (+13 more)

### Community 104 - "render.mjs"
Cohesion: 0.31
Nodes (19): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+11 more)

### Community 105 - "WarhammerStarSystemSheet"
Cohesion: 0.22
Nodes (3): completeSystem(), worldNames(), WarhammerStarSystemSheet

### Community 106 - "WhDialog"
Cohesion: 0.08
Nodes (20): NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY, NAVIGATOR_MUTATIONS, navigatorHouseByKey(), navigatorMutationForRoll(), parseTechHeader(), TYPE_KEYS, ANI (+12 more)

### Community 107 - "WhDialog"
Cohesion: 0.13
Nodes (13): beginTargeting(), endTargeting(), tokenAt(), getShipCrit(), normalizeClasses(), parseIconClass(), resolveDialogV2(), WhDialog (+5 more)

### Community 108 - "elite-archetypes.mjs"
Cohesion: 0.28
Nodes (14): NS, actorHasOtherPlayerOwner(), flagOf(), hasOwnerPerm(), HIT_NUM_BOUNDS, isPlainObject(), NIGHT_OP_KEYS, PROTO_KEYS (+6 more)

### Community 109 - "index.mjs"
Cohesion: 0.29
Nodes (8): SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES, hasEquippedArmor(), itemArray(), resolveAstartesKey(), resolveHitScan(), resolveProfileKey()

### Community 110 - "step-origin-align.mjs"
Cohesion: 0.12
Nodes (20): archByRace(), archetypesFor(), archGroupOf(), PATH_GROUP_COLOR, PATH_GROUP_ICON, PATH_START, RACE_FACTS(), requiredPathKeys() (+12 more)

### Community 111 - "bestiary-portraits.mjs"
Cohesion: 0.18
Nodes (12): applyShipIdentity(), AMMO_CAT_ICON, DRUG_CAT_ICON, isGenericImg(), isManagedImg(), itemIconFor(), meleeFormIcon(), PSY_DISC (+4 more)

### Community 112 - "app.mjs"
Cohesion: 0.32
Nodes (13): mountSettingsConfigBanner(), mountSettingsSidebarButton(), openSystemSettings(), registerSystemSettingsUI(), VALID_SECTIONS, computeSettingsStats(), filterSettings(), SEEDER_LABELS (+5 more)

### Community 114 - "bestiary-expanded-xenos.mjs"
Cohesion: 0.15
Nodes (7): FX0, GOD_GIFT_LIBRARY, GOD_GIFTS, MUTATION_LIBRARY, MUTATION_TABLE, MUTATIONS, subText()

### Community 115 - "pickers.mjs"
Cohesion: 0.18
Nodes (12): ALIGN_LABEL, CHAR_APTITUDES, APTITUDES, GROUP_BY_NAME, GROUP_SKILLS_DEF, SKILL_SPECIALTY_EN, SKILL_SPECIALTY_RU, SKILLS_DEF (+4 more)

### Community 116 - "bioscan.mjs"
Cohesion: 0.23
Nodes (8): _dt, WH_DICE, _whBindTray(), _whBuildTray(), _whDTFormula(), _whMountTray(), _whRenderTray(), _whRollTray()

### Community 117 - "buildImplantsSvg"
Cohesion: 0.20
Nodes (20): _getCompatibleAmmo(), _reloadWeapon(), _showAmmoSelectDialog(), _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg(), _shieldNatureIcon() (+12 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.20
Nodes (13): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+5 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "WarhammerDaemonSheet"
Cohesion: 0.23
Nodes (12): {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, dis, unnat, nat, fear, sizeTr
}, CLOUD_FLIES, CONTAGION(), deathGuardEntries(), DG_COMPANIES, DG_CORE, DISGUSTINGLY, makeRec() (+4 more)

### Community 121 - "WarhammerSettingsApp"
Cohesion: 0.21
Nodes (5): nowTimeStr(), readAllValues(), SystemSettingsMenuLauncher, WarhammerSettingsApp, playCue()

### Community 122 - "PickerMixin"
Cohesion: 0.23
Nodes (3): cleanNorm(), PickerMixin, cultFxOf()

### Community 124 - "scroll-keeper.mjs"
Cohesion: 0.32
Nodes (11): {
  CH, SK, tr: dTrait, ab: dAbility, wp: dWeapon, ff: dShield,
  unnat, nat: natArm, fear, sizeTr, psy: psyRef, dis: disRef, tal: talRef
}, DAEMON_META, daemonEntries(), daemonic(), daemonPrinceEntries(), DIMG(), DTOK(), GOD_SUB (+3 more)

### Community 125 - "PF"
Cohesion: 0.12
Nodes (21): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+13 more)

### Community 126 - "psyker-tables.mjs"
Cohesion: 0.28
Nodes (10): getPeril(), getPhenomenon(), PSY_PERILS, PSY_PHENOMENA, toadEntry(), toadRow(), TOAD_PERILS, TOAD_PHENOMENA (+2 more)

### Community 127 - "techIcon"
Cohesion: 0.32
Nodes (4): TECH_ICONS, techIcon(), VEIL_ICONS, registerHandlebarsHelpers()

### Community 128 - "map-render.mjs"
Cohesion: 0.11
Nodes (47): focusSystemOnMap(), initSectorDrawer(), refreshSectorDrawer(), toggleSectorDrawer(), fleetList(), smoothPath(), animateView(), enterSystem() (+39 more)

### Community 129 - "CharGenStateDraftMixin"
Cohesion: 0.11
Nodes (6): CharGenCommitMixin, walksPaths(), CharGenStateDraftMixin, aptitudeKey(), archAllowed(), nlOrigin()

### Community 130 - "bestiary-expanded-galaxy.mjs"
Cohesion: 0.25
Nodes (11): dmgFormula(), dtParse(), M(), parseProps(), PF(), PSTAFF(), PSTAFF5(), PSTAFF_R() (+3 more)

### Community 131 - "themes.mjs"
Cohesion: 0.14
Nodes (22): applyScreenMode(), currentScreenMode(), evaluateTerminalState(), readEarlyMode(), registerScreenModeSetting(), SCREEN_MODES, setScreenMode(), syncTerminalCasing() (+14 more)

### Community 132 - "intoxication.mjs"
Cohesion: 0.18
Nodes (10): name, private, scripts, check, release, test, validate, validate:strict (+2 more)

### Community 133 - "buildImplantsSvg"
Cohesion: 0.24
Nodes (14): bodyKey(), brainGlyph(), buildImplantsSvg(), eyeGlyph(), heartGlyph(), limbsOf(), lungsGlyph(), organsOf() (+6 more)

### Community 134 - "hud.mjs"
Cohesion: 0.12
Nodes (35): ARMOR_PARTS, armorColor(), clamp(), HUD_TYPES, hudActor(), _hudActorKey(), hudData(), initHUD() (+27 more)

### Community 135 - "elite.mjs"
Cohesion: 0.24
Nodes (10): HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost(), warpCorruption(), ELITE_TALENT_INDEX_FIELDS (+2 more)

### Community 136 - "techIcon"
Cohesion: 0.39
Nodes (7): autoRollInitiative(), initiativePlan(), isKnife(), isPistol(), registerInitiative(), vehicleOperator(), WhCombatant

### Community 137 - "vitals.mjs"
Cohesion: 0.29
Nodes (8): archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS, IMP, NL

### Community 138 - "chat-compact.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 139 - "legacy-sheet.mjs"
Cohesion: 0.18
Nodes (14): DEFERRED_TEMPLATES, ensureActorTabTemplate(), ensureItemPartTemplate(), ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded (+6 more)

### Community 140 - "bioscan.mjs"
Cohesion: 0.22
Nodes (12): bodyDir(), buildBodyLayers(), buildBodyState(), implantCatColor(), ANCHORS, buildBioscan(), CAT_LABEL, n() (+4 more)

### Community 141 - "loyalists/boot.mjs"
Cohesion: 0.22
Nodes (12): ATTACK_CTX_PROVIDERS, PSY_FX_PROVIDERS, ROLL_FX_PROVIDERS, TEST_MOD_PROVIDERS, _chargeQueues, hasItem(), loyalFearMods(), queueChargeTake() (+4 more)

### Community 142 - "ship-quality.mjs"
Cohesion: 0.18
Nodes (10): O_GOOD, QUALITY_LABELS, QUALITY_SP, QUALITY_WEAPON_TYPES, qualityClass(), qualityOptionsFor(), SHIP_QUALITY, W_BEST (+2 more)

### Community 143 - "elite-icons.mjs"
Cohesion: 0.33
Nodes (6): ELITE_ICON_FILES, eliteEmblemKey(), eliteEmblemPath(), GOD_RULES, GROUP_RULES, NAME_RULES

### Community 144 - "drugs-body.mjs"
Cohesion: 0.16
Nodes (16): ALL_KEYS, STA_KEYS, VITAL_MAX_STAGE, vitalCharMods(), VITALS, VITALS_MAP, vitalStage(), IMPL_CAT (+8 more)

### Community 145 - "P"
Cohesion: 0.57
Nodes (7): clamp(), compactCard(), compactChatCards(), el(), hasControl(), kids(), txt()

### Community 146 - "drukhari-gear.mjs"
Cohesion: 0.25
Nodes (7): fmt(), FX0, NECRO_IMPLANTS, SLOT, NL, NL_ELITES_RAW, NL_ELITES

### Community 147 - "boot/init.mjs"
Cohesion: 0.13
Nodes (16): refreshEnvironment(), registerSectorSettings(), refreshVeilWindow(), AMMO_CATEGORIES, IMPROVEMENT_BONUS, IMPROVEMENTS, registerDataModels(), WarhammerItem (+8 more)

### Community 148 - "cogitator-audio.mjs"
Cohesion: 0.15
Nodes (22): applyMotionMode(), clickNoise(), COGITATOR_CUES, CogitatorAudio, CUE_LEVEL_TRIM, _customBuffers, effectiveCueGain(), ensureAudioContext() (+14 more)

### Community 149 - "CogitatorConsole"
Cohesion: 0.21
Nodes (4): bootLines(), CogitatorConsole, getCog(), secLabel()

### Community 150 - "scroll-keeper.mjs"
Cohesion: 0.31
Nodes (10): applyScroll(), ensureScrollTracker(), installScrollKeeper(), pathOf(), resolve(), SCROLL_TAGS, _scrolledByRoot, segment() (+2 more)

### Community 151 - "_at"
Cohesion: 0.47
Nodes (10): _at(), _f(), limbActuator(), limbBand(), limbCables(), limbGlyph(), limbPiston(), limbTerminal() (+2 more)

### Community 153 - "context.mjs"
Cohesion: 0.19
Nodes (20): buildCargoTypeOptions(), cargoRarity(), crewActionsPerSR(), crewActiveRows(), getCargoType(), effectiveWeapon(), shipQualityMods(), applyShipSpaceContext() (+12 more)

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
Cohesion: 0.24
Nodes (8): wrapIxFields(), bindCombatFieldMode(), bindCombatListeners(), assembleTorpedo(), bindMetaListeners(), bindShipQualityListeners(), WarhammerItemSheet, WhItemSheetBase

### Community 161 - "CogitatorManager"
Cohesion: 0.19
Nodes (10): CogitatorManager, cogRoot(), cogSubfolders(), ensureCogRoot(), isCog(), listCogitators(), openCogitator(), openCogitatorManager() (+2 more)

### Community 162 - "P"
Cohesion: 0.29
Nodes (8): _bezier(), buildEcg(), gModule(), hexPath(), mechArm(), mechGlyph(), mechTip(), P()

### Community 163 - "skills-grant.mjs"
Cohesion: 0.23
Nodes (10): clean(), GRP, norm(), rankOf(), SK, SkillsGrantCreationMixin, splitSkillChoice(), STEP (+2 more)

### Community 164 - "ship-combat.mjs"
Cohesion: 0.14
Nodes (15): getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE, SHIP_HISTORIES (+7 more)

### Community 165 - "bestiary-portraits.mjs"
Cohesion: 0.29
Nodes (12): syncExistingBestiaryArt(), ART_FALLBACK, BESTIARY_ART_KEYS, bestiaryArtKey(), bestiaryTokenDim(), isAstartesBestiaryRecord(), isPlaceholderArt(), P() (+4 more)

### Community 168 - "gear-localization.mjs"
Cohesion: 0.32
Nodes (6): GEAR_NAME_ALIASES, gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES, normalizeGearName()

### Community 171 - "hand-shield.mjs"
Cohesion: 0.48
Nodes (6): ALL_LOCS, isHandShield(), LOC, parseShieldZones(), shieldArmorByLocation(), shieldCoverageLabel()

### Community 172 - "ritual-presets.mjs"
Cohesion: 0.40
Nodes (5): applyRitualPreset(), CH, RITUAL_PRESETS, SPEC_SYN, specMatches()

### Community 173 - "drukhari-splinter.mjs"
Cohesion: 0.50
Nodes (3): isSplinter(), SPLINTER_RULES, splinterFullAutoTearing()

## Knowledge Gaps
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `aeldari-weapons.mjs` to `action-wheel.mjs`, `editor-wire.mjs`, `damage.mjs`, `protectorate-engine.mjs`, `esc`, `saint.mjs`, `bestiary.mjs`, `constants/ship.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `abilities.mjs`, `core/utils.mjs`, `state-draft.mjs`, `talent-mechanics.mjs`, `library.mjs`, `hooks.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `CharGenApp`, `defense.mjs`, `elite-consoles.mjs`, `tracker.mjs`, `WarhammerShipSheet`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `pickers.mjs`, `packDocs`, `ship-sheet.mjs`, `saint.mjs`, `ship-forge.mjs`, `apps/veil.mjs`, `auto-combat.mjs`, `actor-sheet.mjs`, `VeilMystic`, `name-gen.mjs`, `sector-fleet.mjs`, `systems-overview.mjs`, `demon-prince-sheet.mjs`, `inspector.mjs`, `actor-sheet.mjs`, `init.mjs`, `gi`, `automation/init.mjs`, `daemon-sheet.mjs`, `character.mjs`, `.getData`, `libraries.mjs`, `apps/environment.mjs`, `ui.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `chargen-iconography.mjs`, `ship-hud.mjs`, `runner.mjs`, `escHtml`, `library-browser.mjs`, `._showElitePicker`, `._base`, `sheet-helpers.mjs`, `talent-mechanics.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `WhDialog`, `index.mjs`, `step-origin-align.mjs`, `WarhammerHordeSheet`, `pickers.mjs`, `buildImplantsSvg`, `PickerMixin`, `bestiary-tyranids.mjs`, `psyker-tables.mjs`, `map-render.mjs`, `buildImplantsSvg`, `hud.mjs`, `elite.mjs`, `vitals.mjs`, `bioscan.mjs`, `CogitatorConsole`, `context.mjs`, `CraftWorkshop`, `cogitator.mjs`, `craft-workshop.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `skills-grant.mjs`, `CharGenEventsComboMixin`, `CharGenCharsAptitudesMixin`, `._rollSkill`?**
  _High betweenness centrality (0.465) - this node is a cross-community bridge._
- **Are the 62 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 62 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08725542041248018 - nodes in this community are weakly interconnected._
- **Why does `CharGenStateDraftMixin` connect `CharGenStateDraftMixin` to `state-draft.mjs`, `WhDialog`, `index.mjs`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `editor-wire.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.10048076923076923 - nodes in this community are weakly interconnected._
- **Why does `registerActorSeeders()` connect `common.mjs` to `character.mjs`, `combat/command.mjs`, `packDocs`, `bestiary-portraits.mjs`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `damage.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.12310606060606061 - nodes in this community are weakly interconnected._