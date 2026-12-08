# Graph Report - warhammer-dbc  (2026-12-08)

## Corpus Check
- 521 files · ~2,045,887 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 237 file(s) not represented in the graph (top: .woff2 78, .hbs 60, (none) 51)

## Summary
- 5697 nodes · 17930 edges · 170 communities (159 shown, 11 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 243 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f995be0d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- houserule-daemon-shells.mjs
- context-combat.mjs
- protectorate-engine.mjs
- cogitator-gen.mjs
- elite-view.mjs
- sanity.mjs
- esc
- gi
- combat/command.mjs
- craft.mjs
- sector-system.mjs
- ship/context.mjs
- gear-grant.mjs
- apps/chargen.mjs
- helpers/powers.mjs
- html.mjs
- step-origin-align.mjs
- apps/veil.mjs
- combat/vehicle.mjs
- library.mjs
- tracker.mjs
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
- characteristics.mjs
- packDocs
- actions-combat.mjs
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
- step-aspirations.mjs
- systems-overview.mjs
- systems-overview.mjs
- demon-prince-sheet.mjs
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
- auto-combat.mjs
- actor-sheet.mjs
- elite-archetypes.mjs
- abilities.mjs
- infamy-points.mjs
- escHtml
- tarot.mjs
- core/utils.mjs
- reaction-tracker.mjs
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
- header-chrome.mjs
- character/attack.mjs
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
- hud.mjs
- gear-localization.mjs
- houserules.mjs
- aeldari-arsenal-ext.mjs
- make_scan.py
- esc
- reqSkillLabel
- shield.mjs
- psy.mjs
- nightlords-data.mjs
- drugs-body.mjs
- cogitator-audio.mjs
- CogitatorConsole
- scroll-keeper.mjs
- _at
- WhDialog
- ._projectVM
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- listeners-rules.mjs
- CharGenGearDossierMixin
- CogitatorManager
- vehicle-hud.mjs
- PF
- CharGenEventsComboMixin
- CharGenCharsAptitudesMixin
- perf.mjs
- CharGenApp
- fire-dialog.mjs
- prepareVehicleContext
- CraftWorkshop
- WarhammerSettingsApp
- token-variants.mjs
- editor-wire.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 565 edges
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

## Communities (170 total, 11 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.11
Nodes (43): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, chipHtml(), clampPanelToViewport(), clearArcs(), clearRange() (+35 more)

### Community 1 - "houserule-daemon-shells.mjs"
Cohesion: 0.08
Nodes (26): BRASS_RUNES_RULE, clipParse(), DEF_GEAR_FX, dmgFormula(), dsParse(), dtParse(), DW(), F_KHORNE (+18 more)

### Community 2 - "context-combat.mjs"
Cohesion: 0.13
Nodes (20): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast(), WRAITH_MODES (+12 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.07
Nodes (85): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+77 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (80): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+72 more)

### Community 6 - "sanity.mjs"
Cohesion: 0.39
Nodes (7): DISORDER_LIBRARY, FEAR_RATINGS, lookupTable(), MENTAL_DISORDERS, rollDisorderEntry(), SHOCK_TABLE, TRAUMA_TABLE

### Community 7 - "esc"
Cohesion: 0.06
Nodes (101): CommandConsole, openCommandConsole(), _applyCommandActorOp(), _applyCommandReq(), applyDetailedCommand(), canManageSquad(), _clampInt(), COMMAND_SETTING (+93 more)

### Community 8 - "gi"
Cohesion: 0.13
Nodes (34): gi(), burnFate(), DialogV2(), divineProtection(), grantOmen(), infBase(), martyrdom(), meta() (+26 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (77): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+69 more)

### Community 10 - "craft.mjs"
Cohesion: 0.09
Nodes (18): bankFor(), buildAvailableSkills(), computeCombined(), CRAFT_CATEGORIES, CRAFT_FLAT, CRAFT_GROUPS, CRAFT_QUALITY, CRAFT_TOOLS (+10 more)

### Community 11 - "sector-system.mjs"
Cohesion: 0.07
Nodes (71): bodyDossierHTML(), bodyIcon(), bodyLook(), bodySize(), CLOUD_SPRITE, hashStr(), hoverAttrs(), isStar() (+63 more)

### Community 12 - "ship/context.mjs"
Cohesion: 0.07
Nodes (44): buildCargoTypeOptions(), CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES (+36 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.09
Nodes (33): CreationMixin, cleanGearName(), composeCreationGearRaw(), EXTRA_GEAR_ALIASES, extractGearRequests(), GEAR_PACK_NAMES, GearGrantCreationMixin, gearPackIdsForKind() (+25 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.07
Nodes (54): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps(), applyFrenzyCore() (+46 more)

### Community 15 - "helpers/powers.mjs"
Cohesion: 0.08
Nodes (42): condIconHTML(), CONDITION_ICONS, gearNameRu(), DISC_COLOR, PSY_ICON, PSY_TARGETED, splitName(), TECH_COLOR (+34 more)

### Community 16 - "html.mjs"
Cohesion: 0.09
Nodes (25): publishAttackCard(), resolveAttackHit(), _getCompatibleAmmo(), _reloadWeapon(), _showAmmoSelectDialog(), buildPropertyChatBlock(), buildTargetEffectButtons(), CONDITION_LEVEL_FIELD (+17 more)

### Community 17 - "step-origin-align.mjs"
Cohesion: 0.05
Nodes (88): ALIGN_ART, ALIGNS, APT_CHAR_ICON, APT_CHAR_KEYS, APT_MAX, APT_PRESETS, APT_SPEC_META, ARCH_ART (+80 more)

### Community 18 - "apps/veil.mjs"
Cohesion: 0.05
Nodes (53): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), refreshVeilWindow(), SIGIL_RUNES, _tarotSlots(), DEMON_INF_FORMULAS (+45 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (56): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+48 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (37): ADDON_LIB, _bezier(), BODY_DIRS, BODY_TYPES, bodyDir(), bodyKey(), brainGlyph(), buildBodyLayers() (+29 more)

### Community 21 - "tracker.mjs"
Cohesion: 0.28
Nodes (15): isAutoCombatResolveOn(), statusInfo(), canSee(), conditionChips(), dispositionKey(), inCombat(), onAction(), quickWeapons() (+7 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (47): ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0, GROUP_SKILL_KEY (+39 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (46): AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, classicRecord(), CULT_ROLES, CULTS, DRU_C (+38 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.11
Nodes (34): openEnvironment(), execSceneTeleport(), _inFlightTeleport, _nexusNotify(), openSceneNexus(), SceneNexus, ensureTwilightHookScenes(), addSceneToGroup() (+26 more)

### Community 25 - "._onClick"
Cohesion: 0.13
Nodes (14): currentScene(), readVeil(), veilContainerLabel(), VeilMystic, veilShift(), veilSigil(), writeVeil(), veilIcon() (+6 more)

### Community 26 - "vehicle/context.mjs"
Cohesion: 0.10
Nodes (28): ARMOUR_SIDES, CHASSIS_MANOEUVRE_BONUS, CHASSIS_TYPES, CREW_ACTIONS, LOCATION_LABEL_TO_KEY, MOUNT_NOTES, REPAIR_CONDITIONS, REPAIR_PACE (+20 more)

### Community 27 - "power-armour-history.mjs"
Cohesion: 0.09
Nodes (51): isDarkSightGearActive(), DEFAULT_TALENT_MOD, isPowerArmourFearless(), powerArmourAttackCtxProvider(), powerArmourFearMods(), powerArmourRollFxProvider(), powerArmourTestModProvider(), pushProviderOnce() (+43 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.08
Nodes (20): AELDARI_FULL_GEAR, G(), _GEAR_LIBRARY, GEAR_LIBRARY, AM, AST, AST_R, AST_W (+12 more)

### Community 29 - "aeldari-path-engine.mjs"
Cohesion: 0.06
Nodes (45): clearBestiaryPackCache(), FORBIDDEN_COR_X, LOST_CHANCE, PATH_BOOK, PATH_RULES, ANY_SPEC, EN_FLAT, EN_GROUP (+37 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (34): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, refreshEnvWidget(), _widgetHTML(), _wireEnvDrag(), WX (+26 more)

### Community 31 - "WarhammerShipSheet"
Cohesion: 0.06
Nodes (93): canRunMacroForActor(), denyMacroPermission(), executeCustomAction(), executeDrugMacro(), executeItemMacro(), executePowerMacro(), executeSkillMacro(), executeWeaponMacro() (+85 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.13
Nodes (53): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+45 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (39): applyNightOp(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction(), atramentar() (+31 more)

### Community 34 - "characteristics.mjs"
Cohesion: 0.08
Nodes (54): ALIGN_LABEL, aptitudeCat(), CHAR_STEPS, charAptitudeSet(), charCostXP(), clampIdx(), DYNAMIC_APT_TALENTS, dynamicAptKind() (+46 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "actions-combat.mjs"
Cohesion: 0.08
Nodes (32): getShipCrit(), getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE (+24 more)

### Community 37 - "tab.mjs"
Cohesion: 0.15
Nodes (45): nightCard(), nlOrigin(), originByRoll(), originTraitData(), isClawLord(), eliteResList(), hasTalent(), isCloaked() (+37 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.09
Nodes (37): getEngineDefsForActor(), actorHasElite(), buildChatCard(), canonicalAbilityName(), deleteScopedFlag(), extractTraitRating(), getSetting(), LEGACY_MODULE_ID (+29 more)

### Community 39 - "psychic-powers-library.mjs"
Cohesion: 0.09
Nodes (32): parsePsyProps(), AELDARI_PSY_RAW, addCharBonus(), addCondition(), addTestMod(), addUniqueTag(), CHAR_TOKEN_MAP, cleanFormula() (+24 more)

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
Cohesion: 0.11
Nodes (26): DEFERRED_TEMPLATES, ensureActorTabTemplate(), ensureItemPartTemplate(), ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded (+18 more)

### Community 44 - "NativeDomList"
Cohesion: 0.06
Nodes (11): _collectNodes(), _eventProxy(), _getRecords(), _kebabToCamel(), _listenerStore, _matchesSelector(), NativeDomList, _normSelector() (+3 more)

### Community 45 - "world-sync.mjs"
Cohesion: 0.10
Nodes (44): AMMO_CAT_ICON, DRUG_CAT_ICON, isGenericImg(), isManagedImg(), itemIconFor(), meleeFormIcon(), PSY_DISC, sorceryIcon() (+36 more)

### Community 46 - "common.mjs"
Cohesion: 0.17
Nodes (46): inferMechSlug(), DEF_FX, VEHICLE_TRAITS, registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder(), seedArsenalEquipment(), ICON_PACKS (+38 more)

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

### Community 52 - "step-aspirations.mjs"
Cohesion: 0.12
Nodes (21): CharGenAspirationsMixin, EMPTY_ASP_FX, EMPTY_DIV_FX, EMPTY_SLOT(), fmtDelta(), TABLE_ICON, ASPIRATION_TABLES, aspirationById() (+13 more)

### Community 53 - "systems-overview.mjs"
Cohesion: 0.10
Nodes (24): _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openContractDialog(), openEditImprovementDialog(), openSystemsOverview(), openTitheDialog() (+16 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.12
Nodes (25): DEMON_FORMS, DEMON_KEY_TRAITS, DEMON_WEAPON_PROPS, ASSET(), DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON (+17 more)

### Community 55 - "demon-prince-sheet.mjs"
Cohesion: 0.13
Nodes (22): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), openBattleHQ(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS (+14 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.18
Nodes (39): distScale(), fleetList(), legFormula(), chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview() (+31 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.07
Nodes (38): applyShipIdentity(), _buildShipTokenDiff(), _isSystemShipArt(), SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS (+30 more)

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
Nodes (32): feastOfFearActive(), lightOf(), md(), myActor(), nlData(), sceneState(), terrorOf(), terrorTier() (+24 more)

### Community 62 - "hotbar-macros.mjs"
Cohesion: 0.21
Nodes (15): addSceneControlTools(), buildHotbarMacroSpec(), buildWrappedApiCall(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS, isHandledHotbarDrop(), loadAutoCombat() (+7 more)

### Community 64 - "forgeCatalog"
Cohesion: 0.22
Nodes (18): ability(), aeldariEntries(), asVariant(), baseSystem(), CH(), commonEntries(), drukhariEntries(), forgeCatalog() (+10 more)

### Community 65 - "character.mjs"
Cohesion: 0.07
Nodes (32): AELDARI_BOOK_VEHICLES, AELDARI_BOOK_WEAPONS, AELDARI_FACTION_RULES, applyVehicleCatalogOverlay(), HR_DAEMON_SHELL_VEHICLES, FOLDER_FACTION, _VEHICLE_LIBRARY, VEHICLE_LIBRARY (+24 more)

### Community 66 - "elite-view.mjs"
Cohesion: 0.08
Nodes (48): archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS, IMP, NL (+40 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.19
Nodes (23): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+15 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.12
Nodes (30): canModifyActor(), isActiveGM(), ALL_GEAR_CATEGORIES, buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder() (+22 more)

### Community 69 - "state-storage.mjs"
Cohesion: 0.14
Nodes (43): ATLAS_KEYS, BASE_DIAG, blankAtlas(), buildNormalizedEnvelope(), CANVAS_PRESETS, clampSize(), clone(), createAtlasInEnvelope() (+35 more)

### Community 70 - "implants.mjs"
Cohesion: 0.08
Nodes (19): _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0, BIONICS, CYBERNETICS, FX0 (+11 more)

### Community 71 - "context-ship-space.mjs"
Cohesion: 0.09
Nodes (29): crossedThresholds(), DAEMON_SHIP_DP, findDistortion(), findSubmutation(), SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS, SUB_BATTLE_ARC, SUB_DRUGGED (+21 more)

### Community 72 - "sector-fleet.mjs"
Cohesion: 0.11
Nodes (29): auspexScanBody(), crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), formulaRange(), inaccurate() (+21 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.06
Nodes (33): isAeldari(), parseSkillEntryToDef(), AELDARI_WT_PRIORITY, CharGenTrainingPowersMixin, sortWeaponTrainingOpts(), faithEffect(), getAllowedAeldariPsyDisciplines(), groupSkillKeyOf() (+25 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.12
Nodes (21): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton() (+13 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.13
Nodes (16): _canEditActor(), openRigManager(), _resolveActor(), _rigIdOfLoc(), RigManager, _rigWinId(), wouldCreateCycle(), openRigManager() (+8 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.07
Nodes (42): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, ALL_LOCS, isHandShield(), LOC, parseShieldZones() (+34 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.10
Nodes (20): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+12 more)

### Community 78 - "bestiary-tyranids.mjs"
Cohesion: 0.12
Nodes (17): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+9 more)

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.16
Nodes (17): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE, DEMON_LOCI (+9 more)

### Community 81 - "steps"
Cohesion: 0.07
Nodes (26): GH_TOKEN, REPO, TAG, tag, jobs, release, name, on (+18 more)

### Community 82 - "psy-effects.mjs"
Cohesion: 0.12
Nodes (37): _actorEffects(), _actorItems(), ALLOWED_PSY_KINDS, applyPsyEffectToActor(), buildPsyActionButtonsHtml(), buildPsyActiveEffectData(), buildPsySummaryChips(), CHAR_KEYS (+29 more)

### Community 83 - "imperialEntries"
Cohesion: 0.20
Nodes (19): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+11 more)

### Community 84 - "ship-hud.mjs"
Cohesion: 0.17
Nodes (32): hubResourcePill(), shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit() (+24 more)

### Community 85 - "auto-combat.mjs"
Cohesion: 0.06
Nodes (64): _diaryQueues, autoResolveAttackMessage(), calcMaxAP(), calcMaxReactions(), chooseBestDefense(), computeRemainingHits(), extractAttackHits(), getCombatantForActor() (+56 more)

### Community 86 - "actor-sheet.mjs"
Cohesion: 0.05
Nodes (67): firstMissingChoice(), deadMightContext(), painContext(), addMod(), AELDARI_BRANCHES, AELDARI_MAIN_STATS, AELDARI_PSY_DISCIPLINES_BY_BRANCH, buildExoditeWorldOptions() (+59 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.05
Nodes (39): AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY, FX0, godFromReq(), GODS (+31 more)

### Community 88 - "abilities.mjs"
Cohesion: 0.08
Nodes (28): CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts(), buildChapterOptions(), buildCultureLegionOptions(), buildLegionOptions() (+20 more)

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
Cohesion: 0.19
Nodes (23): actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), handleTurnEndAutomation(), handleTurnStartAutomation() (+15 more)

### Community 93 - "reaction-tracker.mjs"
Cohesion: 0.14
Nodes (34): resolveSingleDamageTarget(), actorHasBattleRage(), BALANCE_PARRY_MOD, calcDetailedReactions(), canWriteDoc(), checkFrenzyReactionBlock(), checkTypedReactionAvailable(), chooseAccurateBestDefense() (+26 more)

### Community 94 - "constants/items.mjs"
Cohesion: 0.11
Nodes (22): buildDisciplineContext(), PSY_DISCIPLINES, TECH_DISCIPLINES, AVAILABILITY, DRUG_CATEGORIES, DRUG_CONDITIONS, DRUG_DELIVERY, DRUG_DELIVERY_RU (+14 more)

### Community 95 - "infamy-points.mjs"
Cohesion: 0.14
Nodes (20): abilityFor(), DEAD_MIGHT_ABILITIES, infamyContext(), infOf(), levelOf(), LOYAL_DESC, LOYAL_LABEL, LOYAL_PATRON (+12 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.18
Nodes (8): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, readVeilForScene()

### Community 97 - "nightlords/boot.mjs"
Cohesion: 0.15
Nodes (21): hasElite(), activeCon(), cid(), nightButtonVisible(), nightFearMods(), sid(), DEF_PC, DEF_STATE (+13 more)

### Community 98 - "bestiary-portraits.mjs"
Cohesion: 0.29
Nodes (12): syncExistingBestiaryArt(), ART_FALLBACK, BESTIARY_ART_KEYS, bestiaryArtKey(), bestiaryTokenDim(), isAstartesBestiaryRecord(), isPlaceholderArt(), P() (+4 more)

### Community 99 - "elite.mjs"
Cohesion: 0.09
Nodes (27): _twinDeleting, _twinLookup(), HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost() (+19 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.15
Nodes (11): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), applyEffectsBlock(), applyGrantedTraits(), prepareVehicleData(), readDriverOperateTotal() (+3 more)

### Community 101 - "._base"
Cohesion: 0.30
Nodes (18): clawSection(), clawState(), combatId(), FRESH(), give(), _giveBusy, givenNow(), infBonus() (+10 more)

### Community 102 - "tech-powers-library.mjs"
Cohesion: 0.17
Nodes (11): parseTechHeader(), ANI, CYB, DISC_BY_FOLDER, MOT, NOO, SUBTYPE_FIX, TC() (+3 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.10
Nodes (24): applyOnAdd(), onAddFx(), itemHasMech(), MECH_SLUGS, normalizeSlug(), toTalentSlug(), ownedTalents(), _resolveTalentKeyBySlug() (+16 more)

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
Cohesion: 0.18
Nodes (25): bbox(), blobPoly(), boxHit(), centroid(), clipHalf(), dist(), distToEdge(), distToSeg() (+17 more)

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
Nodes (9): archGroupOf(), pathStepsUsed(), requiredPathKeys(), CharGenOriginAlignMixin, fmtSigned(), renderChoicePickersHtml(), shortSnippet(), sysPath() (+1 more)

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
Cohesion: 0.11
Nodes (39): evaluateFatiguePenalty(), applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), isLethalCritEffect(), markDead() (+31 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.18
Nodes (14): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+6 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "header-chrome.mjs"
Cohesion: 0.11
Nodes (31): buildQualityChatBlock(), capUpgradeQuality(), DRUKHARI_ACQ, DRUKHARI_QUALITY_LIST, drukhariQualityEffects(), eldarQualityEffects(), isDrukhariItem(), isEldarItem() (+23 more)

### Community 121 - "character/attack.mjs"
Cohesion: 0.10
Nodes (45): charSectors(), wire(), runSingleHandAttack(), beginTargeting(), endTargeting(), tokenAt(), _executeAttackRoll(), buildAttackProfile() (+37 more)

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
Cohesion: 0.17
Nodes (11): BROOD_TELE, {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, unnat, nat, fear, sizeTr
}, CULT_AMBUSH, CULT_CARAPACE, CULT_CREEDS, DARK_SIGHT, GSC_DEFS, gscEntries() (+3 more)

### Community 126 - "preset-silence-reach.mjs"
Cohesion: 0.15
Nodes (24): fitViewRect(), focusSystemOnMap(), doSearch(), body(), buildSilenceReachBlueprint(), docId(), emptyRes(), ensureActorFolder() (+16 more)

### Community 127 - "bestiary-expanded-galaxy.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 128 - "map-render.mjs"
Cohesion: 0.09
Nodes (51): atlasSize(), maxZoomW(), initSectorDrawer(), refreshSectorDrawer(), toggleSectorDrawer(), animateView(), applyCam(), _astroCache (+43 more)

### Community 129 - "CharGenStateDraftMixin"
Cohesion: 0.12
Nodes (9): CharGenCommitMixin, archByRace(), archetypesFor(), inheritedSubracesOf(), walksPaths(), CharGenStateDraftMixin, effectiveAeldariBranch(), isAeldariBranch() (+1 more)

### Community 130 - "boot/init.mjs"
Cohesion: 0.09
Nodes (14): registerCritFx(), AMMO_CATEGORIES, BALANCE_PARRY_MOD, HIT_LOCATIONS, WEAPON_CLASSES, TECH_ICONS, techIcon(), WarhammerItem (+6 more)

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
Nodes (59): faithSector(), nightSector(), ARMOR_PARTS, armorColor(), CHAR_TYPES, clamp(), gunMeleeStrike(), HUD_TYPES (+51 more)

### Community 135 - "gear-localization.mjs"
Cohesion: 0.32
Nodes (6): GEAR_NAME_ALIASES, gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES, normalizeGearName()

### Community 136 - "houserules.mjs"
Cohesion: 0.10
Nodes (30): badgesOf(), BOOK_SHORT_LABELS, descriptionOf(), DISEASE_GOD_LABELS, DISEASE_SEV_LABELS, DISEASE_TYPE_LABELS, folderLabel(), itemDisplayName() (+22 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "esc"
Cohesion: 0.07
Nodes (57): ipCard(), restoreInfamy(), spendDeadMight(), spendPain(), wireVehicleHud(), sceneVeilTotal(), evasionOutcome(), _postPsyApplyCard() (+49 more)

### Community 142 - "reqSkillLabel"
Cohesion: 0.67
Nodes (3): resolveBioSkillBase(), reqSkillLabel(), resolveSkillTotal()

### Community 143 - "shield.mjs"
Cohesion: 0.23
Nodes (18): _deactivatePatch(), _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg(), _shieldNatureIcon(), _shieldNatureLabel(), _shieldTypeLabel() (+10 more)

### Community 145 - "psy.mjs"
Cohesion: 0.11
Nodes (30): CRITICAL_TABLES, getCriticalEffect(), rollAttackDamages(), applyDamageDiceMods(), DAMAGE_TYPES, LOYALIST_PRAYERS_LIBRARY, getPeril(), getPhenomenon() (+22 more)

### Community 146 - "nightlords-data.mjs"
Cohesion: 0.12
Nodes (15): fmt(), FX0, NECRO_IMPLANTS, SLOT, NL_CHARGEN, NL, NL_ELITES_RAW, cloakedTraitData() (+7 more)

### Community 147 - "drugs-body.mjs"
Cohesion: 0.13
Nodes (18): DRUG_CHAR_KEYS, ALL_KEYS, STA_KEYS, VITAL_MAX_STAGE, vitalCharMods(), VITALS, VITALS_MAP, vitalStage() (+10 more)

### Community 148 - "cogitator-audio.mjs"
Cohesion: 0.15
Nodes (22): applyMotionMode(), COGITATOR_CUES, CogitatorAudio, CUE_LEVEL_TRIM, _customBuffers, effectiveCueGain(), _freshMessages, initCogitatorAudio() (+14 more)

### Community 149 - "CogitatorConsole"
Cohesion: 0.18
Nodes (5): bootLines(), CogitatorConsole, getCog(), _refreshManager(), secLabel()

### Community 150 - "scroll-keeper.mjs"
Cohesion: 0.30
Nodes (11): applyScroll(), captureScroll(), ensureScrollTracker(), installScrollKeeper(), pathOf(), resolve(), SCROLL_TAGS, _scrolledByRoot (+3 more)

### Community 151 - "_at"
Cohesion: 0.47
Nodes (10): _at(), _f(), limbActuator(), limbBand(), limbCables(), limbGlyph(), limbPiston(), limbTerminal() (+2 more)

### Community 153 - "WhDialog"
Cohesion: 0.22
Nodes (5): normalizeClasses(), parseIconClass(), resolveDialogV2(), WhDialog, wrapHtml()

### Community 154 - "._projectVM"
Cohesion: 0.18
Nodes (6): _crafterChoices(), _newProject(), bankFromTable(), CRAFT_GI, CRAFT_ICONS, craftIcon()

### Community 155 - "cogitator.mjs"
Cohesion: 0.13
Nodes (25): buildCogStyle(), castShow(), CogCast, _consoles, createCogitator(), defaultCogitator(), escapeRegex(), linkCommand() (+17 more)

### Community 156 - "craft-workshop.mjs"
Cohesion: 0.11
Nodes (22): BIO_QLBL, BIO_SKILL_REQ, CAT_GROUPS, MODE_META, openCraftWorkshop(), QUALITY_SHORT, BIO_OUTCOMES, BIO_TARGET_MAP (+14 more)

### Community 157 - "select-skin.mjs"
Cohesion: 0.21
Nodes (24): buildOptionsDOM(), closeSelectPopup(), commitOption(), COPY_VARS, ensurePopup(), findNextEnabled(), initSelectSkin(), isOptionDisabled() (+16 more)

### Community 158 - "listeners-rules.mjs"
Cohesion: 0.31
Nodes (10): formatGearEffectChips(), formatTraitEffectChips(), normGearKey(), RULE_TAG_LABELS, sgn(), bindVehicleRulesListeners(), installAvailableGear(), openOptionOrVariantDialog() (+2 more)

### Community 161 - "CogitatorManager"
Cohesion: 0.19
Nodes (11): CogitatorManager, cogRoot(), cogSubfolders(), ensureCogRoot(), isCog(), listCogitators(), openCogitator(), openCogitatorManager() (+3 more)

### Community 162 - "vehicle-hud.mjs"
Cohesion: 0.29
Nodes (9): barColor(), clip(), pct(), ROLE_ICON, VEH_TPL, vehicleHudData(), CHASSIS_NOTES, CREW_ROLES (+1 more)

### Community 163 - "PF"
Cohesion: 0.25
Nodes (11): dmgFormula(), dtParse(), M(), parseProps(), PF(), PSTAFF(), PSTAFF5(), PSTAFF_R() (+3 more)

### Community 170 - "perf.mjs"
Cohesion: 0.57
Nodes (7): applyMode(), endDrag(), installFastWindowClose(), installGpuWindowDrag(), installPerf(), markLive(), watchWindowResize()

### Community 177 - "fire-dialog.mjs"
Cohesion: 0.43
Nodes (5): MOUNT_TYPES, VEHICLE_AIM_TARGETS, computeTargetVehicleDefense(), sgn(), showVehicleFireDialog()

### Community 178 - "prepareVehicleContext"
Cohesion: 0.33
Nodes (5): formatRarity(), matchesGearName(), prepareVehicleContext(), resolveDefenseBadges(), stripHtmlToPlain()

### Community 184 - "WarhammerSettingsApp"
Cohesion: 0.21
Nodes (4): nowTimeStr(), readAllValues(), SystemSettingsMenuLauncher, WarhammerSettingsApp

### Community 188 - "token-variants.mjs"
Cohesion: 0.53
Nodes (8): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager()

### Community 192 - "editor-wire.mjs"
Cohesion: 0.13
Nodes (47): deleteSel(), editSel(), finishPolygon(), onMapClick(), pickShip(), promptNewSectorAtlas(), promptRegion(), select() (+39 more)

## Knowledge Gaps
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `esc` to `action-wheel.mjs`, `protectorate-engine.mjs`, `sanity.mjs`, `esc`, `gi`, `sector-system.mjs`, `ship/context.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `helpers/powers.mjs`, `html.mjs`, `step-origin-align.mjs`, `apps/veil.mjs`, `library.mjs`, `tracker.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `vehicle/context.mjs`, `power-armour-history.mjs`, `aeldari-path-engine.mjs`, `tracker.mjs`, `WarhammerShipSheet`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `characteristics.mjs`, `packDocs`, `actions-combat.mjs`, `tab.mjs`, `ship-tokens.mjs`, `apps/veil.mjs`, `legacy-sheet.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `step-aspirations.mjs`, `systems-overview.mjs`, `systems-overview.mjs`, `demon-prince-sheet.mjs`, `inspector.mjs`, `loadCanonicalCatalog`, `init.mjs`, `gi`, `hotbar-macros.mjs`, `elite-view.mjs`, `libraries.mjs`, `apps/environment.mjs`, `sector-fleet.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `psy-effects.mjs`, `ship-hud.mjs`, `auto-combat.mjs`, `actor-sheet.mjs`, `abilities.mjs`, `infamy-points.mjs`, `escHtml`, `core/utils.mjs`, `constants/items.mjs`, `infamy-points.mjs`, `nightlords/boot.mjs`, `elite.mjs`, `._base`, `talent-mechanics.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `journal-import.mjs`, `psy-constructor.mjs`, `CharGenOriginAlignMixin`, `damage.mjs`, `header-chrome.mjs`, `character/attack.mjs`, `vehicle-sheet.mjs`, `bestiary-tyranids.mjs`, `map-render.mjs`, `CharGenStateDraftMixin`, `boot/init.mjs`, `hud.mjs`, `houserules.mjs`, `shield.mjs`, `psy.mjs`, `CogitatorConsole`, `cogitator.mjs`, `craft-workshop.mjs`, `listeners-rules.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `CharGenEventsComboMixin`, `CharGenCharsAptitudesMixin`, `CharGenApp`, `fire-dialog.mjs`, `CraftWorkshop`, `token-variants.mjs`, `editor-wire.mjs`?**
  _High betweenness centrality (0.427) - this node is a cross-community bridge._
- **Are the 73 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 73 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.113107822410148 - nodes in this community are weakly interconnected._
- **Why does `CHARACTERISTICS` connect `character/attack.mjs` to `action-wheel.mjs`, `boot/init.mjs`, `context-combat.mjs`, `hud.mjs`, `esc`, `sanity.mjs`, `esc`, `helpers/powers.mjs`, `step-origin-align.mjs`, `apps/veil.mjs`, `psy.mjs`, `drugs-body.mjs`, `characteristics.mjs`, `world-sync.mjs`, `step-aspirations.mjs`, `elite-view.mjs`, `CharGenTrainingPowersMixin`, `psy-effects.mjs`, `actor-sheet.mjs`, `abilities.mjs`, `constants/items.mjs`, `talent-mechanics.mjs`, `psy-constructor.mjs`, `damage.mjs`, `header-chrome.mjs`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **Should `houserule-daemon-shells.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Why does `CharGenTrainingPowersMixin` connect `CharGenTrainingPowersMixin` to `step-origin-align.mjs`?**
  _High betweenness centrality (0.011) - this node is a cross-community bridge._
- **Should `context-combat.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.13043478260869565 - nodes in this community are weakly interconnected._