# Graph Report - warhammer-dbc  (2026-12-07)

## Corpus Check
- 515 files · ~1,959,904 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 238 file(s) not represented in the graph (top: .woff2 78, .hbs 61, (none) 51)

## Summary
- 5321 nodes · 16360 edges · 159 communities (153 shown, 6 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 231 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `952da20a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- houserule-daemon-shells.mjs
- context-combat.mjs
- protectorate-engine.mjs
- cogitator-gen.mjs
- elite-view.mjs
- aeldari-weapons.mjs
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
- combat/vehicle.mjs
- power-armour-history.mjs
- characteristics.mjs
- actor-sheet.mjs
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
- helpers/utils.mjs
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
- bestiary-builders.mjs
- psychic-powers-library.mjs
- implants.mjs
- steps
- ammo-library.mjs
- imperialEntries
- ship-hud.mjs
- hooks.mjs
- kitHtml
- elite-archetypes.mjs
- infamy-points.mjs
- escHtml
- tarot.mjs
- bestiary-portraits.mjs
- constants/items.mjs
- packDocs
- forgeCatalog
- guide.mjs
- constants/items.mjs
- tech-powers-library.mjs
- ._base
- defense.mjs
- render.mjs
- WarhammerStarSystemSheet
- tech-powers-library.mjs
- ._executePsychotest
- elite-archetypes.mjs
- index.mjs
- psy-constructor.mjs
- app.mjs
- bestiary-expanded-xenos.mjs
- bestiary-nurgle.mjs
- warhammer-dbc.mjs
- damage.mjs
- imperial-arsenal.mjs
- organize.mjs
- header-chrome.mjs
- boot/init.mjs
- power-armour.mjs
- bestiary-tyranids.mjs
- scroll-keeper.mjs
- bestiary-gsc.mjs
- bestiary-expanded-galaxy.mjs
- map-render.mjs
- CharGenStateDraftMixin
- techIcon
- themes.mjs
- intoxication.mjs
- engine.mjs
- infamy-points.mjs
- houserules.mjs
- buildImplantsSvg
- psy.mjs
- template-loader.mjs
- make_scan.py
- test.mjs
- shield.mjs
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
- CharGenGearDossierMixin
- item-sheet.mjs
- CogitatorManager
- PF
- CharGenEventsComboMixin
- CharGenCharsAptitudesMixin
- perf.mjs
- ritual-presets.mjs
- hud.mjs
- ._projectVM
- aeldari-arsenal-ext.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 533 edges
2. `applyChatMode()` - 147 edges
3. `chatMode()` - 138 edges
4. `evalTest()` - 85 edges
5. `buildAutomationApi()` - 73 edges
6. `rollIcon()` - 66 edges
7. `testOpts()` - 62 edges
8. `wireSectorDrawer()` - 54 edges
9. `VeilMystic` - 44 edges
10. `WhDialog` - 43 edges

## Surprising Connections (you probably didn't know these)
- `applyDamageToActor()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/damage.mjs → critical-tables.mjs
- `rollAttackDamages()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/attack/damage-roll.mjs → critical-tables.mjs
- `buildAutomationApi()` --indirect_call--> `getEngineState()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs
- `buildAutomationApi()` --indirect_call--> `spendEngineAction()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs
- `buildAutomationApi()` --indirect_call--> `getAblativeLayers()`  [INFERRED]
  module/automation/init.mjs → module/automation/combat/ablative-undo.mjs

## Import Cycles
- None detected.

## Communities (159 total, 6 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.09
Nodes (55): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, charSectors(), chipHtml(), clampPanelToViewport(), clearArcs() (+47 more)

### Community 1 - "houserule-daemon-shells.mjs"
Cohesion: 0.08
Nodes (26): BRASS_RUNES_RULE, clipParse(), DEF_GEAR_FX, dmgFormula(), dsParse(), dtParse(), DW(), F_KHORNE (+18 more)

### Community 2 - "context-combat.mjs"
Cohesion: 0.13
Nodes (21): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldModeEffects(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast() (+13 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.07
Nodes (88): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+80 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (83): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+75 more)

### Community 6 - "aeldari-weapons.mjs"
Cohesion: 0.09
Nodes (42): restoreInfamy(), spendDeadMight(), spendPain(), sceneVeilTotal(), _postPsyApplyCard(), rollPsyOpposed(), _resolveRam(), _resolveRepair() (+34 more)

### Community 7 - "esc"
Cohesion: 0.12
Nodes (60): CommandConsole, openCommandConsole(), applyDetailedCommand(), canManageSquad(), COMMAND_SETTING, createSquadTemplate(), loadCommandSquads(), mutateSquad() (+52 more)

### Community 8 - "saint.mjs"
Cohesion: 0.13
Nodes (35): ipCard(), gi(), burnFate(), DialogV2(), divineProtection(), grantOmen(), infBase(), martyrdom() (+27 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (77): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+69 more)

### Community 10 - "craft.mjs"
Cohesion: 0.09
Nodes (18): bankFor(), buildAvailableSkills(), computeCombined(), CRAFT_FLAT, CRAFT_GROUPS, CRAFT_MATERIALS, CRAFT_QUALITY, findSkillOption() (+10 more)

### Community 11 - "sector-system.mjs"
Cohesion: 0.06
Nodes (75): bodyDossierHTML(), bodyIcon(), bodyLook(), bodySize(), GLYPH, hashStr(), hoverAttrs(), isStar() (+67 more)

### Community 12 - "context.mjs"
Cohesion: 0.08
Nodes (42): buildCargoTypeOptions(), CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES (+34 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.09
Nodes (30): TRUE_FAITH_BOOK_NOTES, NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY, NAVIGATOR_MUTATIONS, navigatorHouseByKey(), navigatorMutationForRoll(), packIndex(), ApplyCreationMixin (+22 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.06
Nodes (61): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyActiveEffectsToDerived(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps() (+53 more)

### Community 15 - "helpers/powers.mjs"
Cohesion: 0.05
Nodes (65): condIconHTML(), CONDITION_ICONS, GEAR_NAME_ALIASES, gearNameRu(), gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES (+57 more)

### Community 17 - "step-origin-align.mjs"
Cohesion: 0.04
Nodes (74): CharGenApp, ALIGN_ART, ALIGNS, APT_CHAR_ICON, APT_CHAR_KEYS, APT_MAX, APT_PRESETS, APT_SPEC_META (+66 more)

### Community 18 - "apps/veil.mjs"
Cohesion: 0.05
Nodes (53): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), refreshVeilWindow(), SIGIL_RUNES, _tarotSlots(), DEMON_INF_FORMULAS (+45 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (56): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+48 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (23): ADDON_LIB, _bezier(), BODY_DIRS, BODY_TYPES, bodyDir(), buildBodyLayers(), buildEcg(), CAT_COLORS (+15 more)

### Community 21 - "auto-combat.mjs"
Cohesion: 0.13
Nodes (41): getSetting(), autoResolveAttackMessage(), calcMaxAP(), calcMaxReactions(), computeRemainingHits(), executeQuickAttack(), extractAttackHits(), getCombatantForActor() (+33 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (45): ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0, heroTraits() (+37 more)

### Community 23 - "damage.mjs"
Cohesion: 0.04
Nodes (49): AELDARI_CORSAIR_BANDS, AELDARI_WORLDS, AELDARI_ROLES, ASTARTES_CORE, CHARS, CIVIL_ROLES, CULT_ROLES, CULTS (+41 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.12
Nodes (32): openEnvironment(), execSceneTeleport(), _nexusNotify(), openSceneNexus(), SceneNexus, addSceneToGroup(), assignSceneToSub(), cloneGroups() (+24 more)

### Community 25 - "._onClick"
Cohesion: 0.11
Nodes (16): currentScene(), readVeil(), veilContainerLabel(), VeilMystic, veilShift(), veilSigil(), writeVeil(), buildRitualSkills() (+8 more)

### Community 26 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (73): barColor(), clip(), pct(), ROLE_ICON, vehicleHudData(), wireVehicleHud(), applyDamageToVehicle(), sgn() (+65 more)

### Community 27 - "power-armour-history.mjs"
Cohesion: 0.15
Nodes (37): powerArmourCohesionMod(), actorMatchesChaosGod(), ARMOUR_HISTORY_ALL, ARMOUR_HISTORY_BY_ID, ARMOUR_HISTORY_TABLE_ROLL, ARMOUR_HISTORY_TABLES, CHAOS_GOD_OPTIONS, createEmptyArmorHistoryEffects() (+29 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.08
Nodes (20): AELDARI_FULL_GEAR, G(), _GEAR_LIBRARY, GEAR_LIBRARY, AM, AST, AST_R, AST_W (+12 more)

### Community 29 - "actor-sheet.mjs"
Cohesion: 0.03
Nodes (94): deadMightContext(), painContext(), buildBandSelectOptions(), buildWorldSelectOptions(), getBand(), getWorld(), FORBIDDEN_COR_X, LOST_CHANCE (+86 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (34): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, refreshEnvWidget(), _widgetHTML(), _wireEnvDrag(), WX (+26 more)

### Community 31 - "WarhammerShipSheet"
Cohesion: 0.14
Nodes (35): addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), captureActorDamageState(), consumeAblativeLayers(), consumeAllAblativePools(), estimateNetDamageForTarget(), expireAblativeLayers() (+27 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.10
Nodes (67): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+59 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (40): applyNightOp(), hasTalent(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction() (+32 more)

### Community 34 - "pickers.mjs"
Cohesion: 0.10
Nodes (47): ALIGN_LABEL, aptitudeCat(), CHAR_APTITUDES, CHAR_STEPS, charAptitudeSet(), charCostXP(), clampIdx(), DYNAMIC_APT_TALENTS (+39 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "actions-combat.mjs"
Cohesion: 0.07
Nodes (34): getShipCrit(), getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE (+26 more)

### Community 37 - "saint.mjs"
Cohesion: 0.15
Nodes (17): hasElite(), activeCon(), cid(), nightButtonVisible(), sid(), DEF_PC, DEF_STATE, ELITE_RES (+9 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.13
Nodes (25): actorHasElite(), bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS, DEFAULT_TALENT_MOD, EXTRA_TALENT_MECH, extractBrutalChargeBonus() (+17 more)

### Community 39 - "ship-forge.mjs"
Cohesion: 0.14
Nodes (45): nightCard(), nlOrigin(), originByRoll(), originsFor(), originTraitData(), isClawLord(), eliteResList(), isCloaked() (+37 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.11
Nodes (52): AP_ZONES, baseFiltered(), browse(), byId(), catalog(), catalogView(), CHARS, createBar() (+44 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.08
Nodes (35): DERIVED_ACTOR_PROVIDERS, registerDerivedActorProvider(), BOOK_KEY_ALIASES, BOOK_NAMES, BOOK_ROOTS, bookOf(), BOOKS, cleanEmpty() (+27 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.14
Nodes (25): buildBestiaryItems(), clearBestiaryPackCache(), clone(), createBestiaryActor(), createBestiaryHorde(), defaultSceneCenter(), _docIndex, estimateRecordSoak() (+17 more)

### Community 43 - "legacy-sheet.mjs"
Cohesion: 0.27
Nodes (11): _api(), createWhAppBase(), _FallbackBase(), binaryCant(), decorateCogFrame(), LITANIES, LITANIES_CHAOS, LITANIES_NIGHT (+3 more)

### Community 44 - "helpers/utils.mjs"
Cohesion: 0.12
Nodes (21): publishAttackCard(), _executeAttackRoll(), resolveAttackHit(), _getCompatibleAmmo(), _reloadWeapon(), _showAmmoSelectDialog(), buildPropertyChatBlock(), jamThreshold() (+13 more)

### Community 45 - "world-sync.mjs"
Cohesion: 0.10
Nodes (39): isManagedImg(), inferMechSlug(), itemHasMech(), MECH_SLUGS, normalizeSlug(), NAVIGATOR_POWER_LIBRARY, DEF_FX, VEHICLE_TRAITS (+31 more)

### Community 46 - "common.mjs"
Cohesion: 0.19
Nodes (43): registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder(), seedArsenalEquipment(), ICON_PACKS, registerNavigatorPowersSeeder(), seedArsenalPowers(), _applyRenames() (+35 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (18): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+10 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.12
Nodes (24): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), isAudioContextReady(), MIN_ATTACK_SEC, MIN_BURST_DUR_SEC, mulberry32(), normalizeRms() (+16 more)

### Community 49 - "craft.mjs"
Cohesion: 0.06
Nodes (38): AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT, WT_FLAME (+30 more)

### Community 50 - "VeilMystic"
Cohesion: 0.10
Nodes (34): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+26 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.09
Nodes (56): ATTRS, faIconize(), flushQueue(), GI_PATH, giUrl(), hasEmoji(), iconize(), iconizeHtml() (+48 more)

### Community 52 - "step-aspirations.mjs"
Cohesion: 0.12
Nodes (19): CharGenAspirationsMixin, EMPTY_ASP_FX, EMPTY_DIV_FX, EMPTY_SLOT(), fmtDelta(), TABLE_ICON, ASPIRATION_TABLES, aspirationById() (+11 more)

### Community 53 - "systems-overview.mjs"
Cohesion: 0.12
Nodes (15): _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openSystemsOverview(), _populated(), RAW_KEYS, RES_BODY_TYPES (+7 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.13
Nodes (21): DEMON_WEAPON_PROPS, ASSET(), DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS (+13 more)

### Community 55 - "demon-prince-sheet.mjs"
Cohesion: 0.13
Nodes (22): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), openBattleHQ(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS (+14 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.20
Nodes (37): fleetList(), chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview(), inspRegion(), inspRoute() (+29 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.10
Nodes (25): applyShipIdentity(), isGenericImg(), SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, CATEGORY_BASE_SIZE (+17 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (27): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+19 more)

### Community 59 - "skills-grant.mjs"
Cohesion: 0.23
Nodes (10): clean(), GRP, norm(), rankOf(), SK, SkillsGrantCreationMixin, splitSkillChoice(), STEP (+2 more)

### Community 60 - "init.mjs"
Cohesion: 0.22
Nodes (24): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), CORE_ELITE_ENGINES, createEliteEngineHubClass(), detectStageFromActorItems() (+16 more)

### Community 61 - "gi"
Cohesion: 0.18
Nodes (23): feastOfFearActive(), lightOf(), myActor(), nlData(), sceneState(), terrorOf(), terrorTier(), card() (+15 more)

### Community 62 - "automation/init.mjs"
Cohesion: 0.06
Nodes (76): getEngineDefsForActor(), openEliteEngineHub(), addSceneControlTools(), buildHotbarMacroSpec(), buildWrappedApiCall(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS (+68 more)

### Community 63 - "shared.mjs"
Cohesion: 0.12
Nodes (3): changeInfamy(), ensureActorTabTemplate(), WarhammerCharacterSheet

### Community 64 - "forgeCatalog"
Cohesion: 0.18
Nodes (21): ability(), aeldariEntries(), asVariant(), baseSystem(), CH(), classicRecord(), commonEntries(), drukhariEntries() (+13 more)

### Community 65 - "character.mjs"
Cohesion: 0.06
Nodes (35): AELDARI_BOOK_VEHICLES, AELDARI_BOOK_WEAPONS, AELDARI_FACTION_RULES, AEL_VEHICLES_RAW, AEL_VWEAPONS_RAW, FACTION_SECTION, applyVehicleCatalogOverlay(), HR_DAEMON_SHELL_VEHICLES (+27 more)

### Community 66 - "elite-view.mjs"
Cohesion: 0.05
Nodes (78): archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS, IMP, NL (+70 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.19
Nodes (24): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+16 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.14
Nodes (25): isActiveGM(), buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder(), docNameCandidates(), evaluateCandidateMatch() (+17 more)

### Community 69 - "psy-effects.mjs"
Cohesion: 0.12
Nodes (38): _actorEffects(), _actorItems(), ALLOWED_PSY_KINDS, applyPsyEffectToActor(), buildPsyActionButtonsHtml(), buildPsyActiveEffectData(), buildPsySummaryChips(), CHAR_KEYS (+30 more)

### Community 70 - "implants.mjs"
Cohesion: 0.06
Nodes (24): _twinDeleting, _twinLinkByName(), _twinLookup(), _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0 (+16 more)

### Community 71 - "context-ship-space.mjs"
Cohesion: 0.06
Nodes (45): crossedThresholds(), DAEMON_SHIP_DP, findDistortion(), findSubmutation(), SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS, SUB_BATTLE_ARC, SUB_DRUGGED (+37 more)

### Community 72 - "sector-fleet.mjs"
Cohesion: 0.18
Nodes (22): auspexScanBody(), crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), formulaRange(), inaccurate() (+14 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.07
Nodes (27): isAeldari(), CharGenTrainingPowersMixin, faithEffect(), resolveCultureFx(), _normTech(), techPowerXpCost(), miracleMetaByName(), nlCreationExtras() (+19 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.13
Nodes (20): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton() (+12 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.15
Nodes (12): _isValidLoc(), openRigManager(), RigManager, openRigManager(), expandSlots(), fits(), isContainerRig(), itemSizeStr() (+4 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.08
Nodes (34): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, computePathPassives(), classifyImplant(), IMPROVEMENT_BONUS, CLONE_FIELD_TABLE (+26 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.10
Nodes (20): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+12 more)

### Community 78 - "bestiary-builders.mjs"
Cohesion: 0.13
Nodes (16): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+8 more)

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.14
Nodes (19): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE (+11 more)

### Community 80 - "implants.mjs"
Cohesion: 0.16
Nodes (3): dpGiftCost(), dpGiftsFor(), WarhammerDemonPrinceSheet

### Community 81 - "steps"
Cohesion: 0.08
Nodes (25): GH_TOKEN, TAG, tag, jobs, release, name, on, push (+17 more)

### Community 82 - "ammo-library.mjs"
Cohesion: 0.09
Nodes (30): parsePsyProps(), AELDARI_PSY_RAW, addCharBonus(), addCondition(), addTestMod(), addUniqueTag(), CHAR_TOKEN_MAP, cleanFormula() (+22 more)

### Community 83 - "imperialEntries"
Cohesion: 0.20
Nodes (19): armor(), chem(), fear(), gear(), gun(), imperialEntries(), implant(), kitRef() (+11 more)

### Community 84 - "ship-hud.mjs"
Cohesion: 0.19
Nodes (30): hubResourcePill(), shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit() (+22 more)

### Community 85 - "hooks.mjs"
Cohesion: 0.35
Nodes (9): registerDamageRelay(), _applyShipHullDamage(), bindVehicleShipHandlers(), _resolveTargetShip(), registerHooks(), bindSoulBurnHandlers(), _resolveActorById(), _resolveSoulBurn() (+1 more)

### Community 86 - "kitHtml"
Cohesion: 0.40
Nodes (5): armourRows(), chips(), kitHtml(), shieldRows(), weaponTable()

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.08
Nodes (23): AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY, FX0, godFromReq(), GODS (+15 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.10
Nodes (19): ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, ruName(), SurgeonWindow, SYSTEMS (+11 more)

### Community 90 - "escHtml"
Cohesion: 0.19
Nodes (16): CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, chargenIconUrl(), ICONS, PAINTERLY_MAP, CHAOS_ICONS, cogRing() (+8 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 93 - "bestiary-portraits.mjs"
Cohesion: 0.29
Nodes (12): syncExistingBestiaryArt(), ART_FALLBACK, BESTIARY_ART_KEYS, bestiaryArtKey(), bestiaryTokenDim(), isAstartesBestiaryRecord(), isPlaceholderArt(), P() (+4 more)

### Community 94 - "constants/items.mjs"
Cohesion: 0.09
Nodes (27): buildDisciplineContext(), CORE_DISEASE_LIBRARY, DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY, DISEASE_TYPES, BLOOM_STRAINS, HR_DISEASE_LIBRARY (+19 more)

### Community 95 - "packDocs"
Cohesion: 0.09
Nodes (24): badgesOf(), BOOK_SHORT_LABELS, descriptionOf(), DISEASE_GOD_LABELS, DISEASE_SEV_LABELS, DISEASE_TYPE_LABELS, folderLabel(), itemDisplayName() (+16 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.18
Nodes (8): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, readVeilForScene()

### Community 97 - "guide.mjs"
Cohesion: 0.23
Nodes (9): md(), bookMd(), NightGuide, openNightGuide(), QUOTE, rollWarband(), SECTIONS, strip() (+1 more)

### Community 99 - "constants/items.mjs"
Cohesion: 0.14
Nodes (17): ALL_KEYS, STA_KEYS, VITAL_MAX_STAGE, vitalCharMods(), VITALS, VITALS_MAP, vitalStage(), IMPL_CAT (+9 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.15
Nodes (11): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), applyEffectsBlock(), applyGrantedTraits(), prepareVehicleData(), readDriverOperateTotal() (+3 more)

### Community 101 - "._base"
Cohesion: 0.33
Nodes (17): clawSection(), clawState(), combatId(), FRESH(), give(), givenNow(), infBonus(), ORDERS (+9 more)

### Community 103 - "defense.mjs"
Cohesion: 0.12
Nodes (25): wire(), getCommandModifiers(), _evadeSituational(), evasionOutcome(), _performDodge(), _performParry(), walkerPilot(), toTalentSlug() (+17 more)

### Community 104 - "render.mjs"
Cohesion: 0.20
Nodes (27): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+19 more)

### Community 105 - "WarhammerStarSystemSheet"
Cohesion: 0.22
Nodes (3): completeSystem(), worldNames(), WarhammerStarSystemSheet

### Community 106 - "tech-powers-library.mjs"
Cohesion: 0.17
Nodes (11): parseTechHeader(), ANI, CYB, DISC_BY_FOLDER, MOT, NOO, SUBTYPE_FIX, TC() (+3 more)

### Community 107 - "._executePsychotest"
Cohesion: 0.14
Nodes (21): LOYALIST_PRAYERS_LIBRARY, getPeril(), getPhenomenon(), PSY_PERILS, PSY_PHENOMENA, toadEntry(), toadRow(), TOAD_PERILS (+13 more)

### Community 108 - "elite-archetypes.mjs"
Cohesion: 0.28
Nodes (14): NS, actorHasOtherPlayerOwner(), flagOf(), hasOwnerPerm(), HIT_NUM_BOUNDS, isPlainObject(), NIGHT_OP_KEYS, PROTO_KEYS (+6 more)

### Community 109 - "index.mjs"
Cohesion: 0.29
Nodes (8): SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES, hasEquippedArmor(), itemArray(), resolveAstartesKey(), resolveHitScan(), resolveProfileKey()

### Community 111 - "psy-constructor.mjs"
Cohesion: 0.10
Nodes (28): applyPropRatingValue(), bindPsyConstructorListeners(), charAbbr(), createBlankPsyEffects(), displayHybridNumFormula(), DMG_SHORT, formatPropDisplay(), hasExistingMechanics() (+20 more)

### Community 112 - "app.mjs"
Cohesion: 0.19
Nodes (9): mountSettingsConfigBanner(), mountSettingsSidebarButton(), nowTimeStr(), openSystemSettings(), readAllValues(), registerSystemSettingsUI(), SystemSettingsMenuLauncher, VALID_SECTIONS (+1 more)

### Community 114 - "bestiary-expanded-xenos.mjs"
Cohesion: 0.15
Nodes (7): FX0, GOD_GIFT_LIBRARY, GOD_GIFTS, MUTATION_LIBRARY, MUTATION_TABLE, MUTATIONS, subText()

### Community 115 - "bestiary-nurgle.mjs"
Cohesion: 0.23
Nodes (12): {
  CH, SK, tr, ab, wp, arm, gun, tal, psy, dis, unnat, nat, fear, sizeTr
}, CLOUD_FLIES, CONTAGION(), deathGuardEntries(), DG_COMPANIES, DG_CORE, DISGUSTINGLY, makeRec() (+4 more)

### Community 116 - "warhammer-dbc.mjs"
Cohesion: 0.17
Nodes (11): _dt, WH_DICE, _whBindTray(), _whBuildTray(), _whDTFormula(), _whMountTray(), _whRenderTray(), _whRollTray() (+3 more)

### Community 117 - "damage.mjs"
Cohesion: 0.10
Nodes (35): detectRegenSuppressingDamage(), registerTurnAutomation(), resolveActorByName(), suppressRegeneration(), applyCriticalEffects(), applyOps(), CHAR, DICE (+27 more)

### Community 118 - "imperial-arsenal.mjs"
Cohesion: 0.20
Nodes (13): autoDead(), BY_ID, hasStatus(), markDefeated(), migrateStatusIcons(), registerStatuses(), statusToSheet(), SYNCED (+5 more)

### Community 119 - "organize.mjs"
Cohesion: 0.31
Nodes (12): aeldariExpandedEntries(), {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, ELDAR_CORE, expandedXenosEntries(), MACHINE(), makeRec(), necronEntries() (+4 more)

### Community 120 - "header-chrome.mjs"
Cohesion: 0.15
Nodes (25): WEAPON_TYPES, buildQualityChatBlock(), capUpgradeQuality(), DRUKHARI_ACQ, DRUKHARI_QUALITY_LIST, drukhariQualityEffects(), eldarQualityEffects(), isDrukhariItem() (+17 more)

### Community 121 - "boot/init.mjs"
Cohesion: 0.07
Nodes (47): runSingleHandAttack(), buildAttackProfile(), MELEE_MODES, _showContestDialog(), readVehicleDefenseFlags(), vehicleTargetAttackMods(), effectiveRange(), getInstalledMods() (+39 more)

### Community 122 - "power-armour.mjs"
Cohesion: 0.23
Nodes (11): DEFAULT_TALENT_MOD, isPowerArmourFearless(), powerArmourAttackCtxProvider(), powerArmourFearMods(), powerArmourRollFxProvider(), powerArmourTestModProvider(), pushProviderOnce(), registerPowerArmourProviders() (+3 more)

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
Cohesion: 0.07
Nodes (104): focusSystemOnMap(), initSectorDrawer(), refreshSectorDrawer(), toggleSectorDrawer(), deleteSel(), doSearch(), editSel(), finishPolygon() (+96 more)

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

### Community 134 - "engine.mjs"
Cohesion: 0.12
Nodes (31): faithSector(), openSheet(), PSY_FX_PROVIDERS, activePrayerOf(), _chargeQueues, hasItem(), loyalFearMods(), queueChargeTake() (+23 more)

### Community 135 - "infamy-points.mjs"
Cohesion: 0.14
Nodes (20): abilityFor(), DEAD_MIGHT_ABILITIES, infamyContext(), infOf(), levelOf(), LOYAL_DESC, LOYAL_LABEL, LOYAL_PATRON (+12 more)

### Community 136 - "houserules.mjs"
Cohesion: 0.18
Nodes (17): autoRollInitiative(), initiativePlan(), isKnife(), isPistol(), registerInitiative(), vehicleOperator(), WhCombatant, getAstartesHouseruleMods() (+9 more)

### Community 137 - "buildImplantsSvg"
Cohesion: 0.24
Nodes (14): bodyKey(), brainGlyph(), buildImplantsSvg(), eyeGlyph(), heartGlyph(), limbsOf(), lungsGlyph(), organsOf() (+6 more)

### Community 138 - "psy.mjs"
Cohesion: 0.14
Nodes (18): CRITICAL_TABLES, getCriticalEffect(), rollAttackDamages(), applyDamageDiceMods(), ASTRO_DISTANCES, ASTRO_DISTORTION, ASTRO_INTERFERENCE, PSY_ACTIONS (+10 more)

### Community 139 - "template-loader.mjs"
Cohesion: 0.16
Nodes (13): DEFERRED_TEMPLATES, ensureItemPartTemplate(), ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded, loadFn() (+5 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "test.mjs"
Cohesion: 0.14
Nodes (21): DISORDER_LIBRARY, FEAR_RATINGS, lookupTable(), MENTAL_DISORDERS, rollDisorderEntry(), SHOCK_TABLE, TRAUMA_TABLE, loyalVirtueByKey() (+13 more)

### Community 143 - "shield.mjs"
Cohesion: 0.25
Nodes (16): _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg(), _shieldNatureIcon(), _shieldNatureLabel(), _shieldTypeLabel(), _sstate() (+8 more)

### Community 145 - "P"
Cohesion: 0.57
Nodes (7): clamp(), compactCard(), compactChatCards(), el(), hasControl(), kids(), txt()

### Community 146 - "nightlords-data.mjs"
Cohesion: 0.22
Nodes (8): fmt(), FX0, NECRO_IMPLANTS, SLOT, NL_CHARGEN, NL, NL_ELITES_RAW, NL_ELITES

### Community 147 - "item-icons.mjs"
Cohesion: 0.24
Nodes (9): AMMO_CAT_ICON, DRUG_CAT_ICON, itemIconFor(), meleeFormIcon(), PSY_DISC, sorceryIcon(), TOAD_ICON, TYPE_ICON (+1 more)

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
Cohesion: 0.16
Nodes (8): beginTargeting(), endTargeting(), tokenAt(), normalizeClasses(), parseIconClass(), resolveDialogV2(), WhDialog, wrapHtml()

### Community 154 - "CraftWorkshop"
Cohesion: 0.24
Nodes (4): CraftWorkshop, openCraftWorkshop(), templateSuccesses(), degreesOfSuccess()

### Community 155 - "cogitator.mjs"
Cohesion: 0.14
Nodes (20): castShow(), CogCast, _consoles, createCogitator(), defaultCogitator(), linkCommand(), newPage(), pageCommands() (+12 more)

### Community 156 - "craft-workshop.mjs"
Cohesion: 0.12
Nodes (21): CAT_GROUPS, MODE_META, QUALITY_SHORT, openCraftWorkshop(), BIO_OUTCOMES, BIO_TARGET_MAP, BIO_TARGET_QUALITY, BIO_TEST_SKILLS (+13 more)

### Community 157 - "select-skin.mjs"
Cohesion: 0.24
Nodes (19): buildOptionsDOM(), closeSelectPopup(), commitOption(), COPY_VARS, ensurePopup(), findNextEnabled(), initSelectSkin(), isSkinnedSelect() (+11 more)

### Community 159 - "CharGenGearDossierMixin"
Cohesion: 0.19
Nodes (4): CharGenGearDossierMixin, capFirst(), qualityMix(), imperialFaithByKey()

### Community 160 - "item-sheet.mjs"
Cohesion: 0.24
Nodes (8): wrapIxFields(), bindCombatFieldMode(), bindCombatListeners(), assembleTorpedo(), bindMetaListeners(), bindShipQualityListeners(), WarhammerItemSheet, WhItemSheetBase

### Community 161 - "CogitatorManager"
Cohesion: 0.19
Nodes (10): CogitatorManager, cogRoot(), cogSubfolders(), ensureCogRoot(), isCog(), listCogitators(), openCogitator(), openCogitatorManager() (+2 more)

### Community 163 - "PF"
Cohesion: 0.25
Nodes (11): dmgFormula(), dtParse(), M(), parseProps(), PF(), PSTAFF(), PSTAFF5(), PSTAFF_R() (+3 more)

### Community 170 - "perf.mjs"
Cohesion: 0.50
Nodes (7): applyMode(), endDrag(), installFastWindowClose(), installGpuWindowDrag(), installPerf(), markLive(), watchWindowResize()

### Community 172 - "ritual-presets.mjs"
Cohesion: 0.33
Nodes (6): applyRitualPreset(), CH, RITUAL_PRESETS, ritualPresetGroups(), SPEC_SYN, specMatches()

### Community 173 - "hud.mjs"
Cohesion: 0.11
Nodes (34): nightSector(), ARMOR_PARTS, armorColor(), clamp(), HUD_TYPES, hudActor(), _hudActorKey(), hudData() (+26 more)

### Community 174 - "._projectVM"
Cohesion: 0.18
Nodes (6): _crafterChoices(), _newProject(), bankFromTable(), CRAFT_GI, CRAFT_ICONS, craftIcon()

## Knowledge Gaps
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `aeldari-weapons.mjs` to `action-wheel.mjs`, `protectorate-engine.mjs`, `esc`, `saint.mjs`, `sector-system.mjs`, `context.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `helpers/powers.mjs`, `step-origin-align.mjs`, `apps/veil.mjs`, `library.mjs`, `auto-combat.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `combat/vehicle.mjs`, `power-armour-history.mjs`, `actor-sheet.mjs`, `tracker.mjs`, `WarhammerShipSheet`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `pickers.mjs`, `packDocs`, `actions-combat.mjs`, `saint.mjs`, `ship-forge.mjs`, `apps/veil.mjs`, `legacy-sheet.mjs`, `helpers/utils.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `step-aspirations.mjs`, `systems-overview.mjs`, `systems-overview.mjs`, `demon-prince-sheet.mjs`, `inspector.mjs`, `skills-grant.mjs`, `init.mjs`, `gi`, `automation/init.mjs`, `elite-view.mjs`, `libraries.mjs`, `apps/environment.mjs`, `psy-effects.mjs`, `sector-fleet.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `ship-hud.mjs`, `hooks.mjs`, `kitHtml`, `infamy-points.mjs`, `escHtml`, `packDocs`, `guide.mjs`, `._base`, `defense.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `index.mjs`, `psy-constructor.mjs`, `damage.mjs`, `boot/init.mjs`, `bestiary-tyranids.mjs`, `map-render.mjs`, `engine.mjs`, `infamy-points.mjs`, `buildImplantsSvg`, `psy.mjs`, `template-loader.mjs`, `test.mjs`, `shield.mjs`, `CogitatorConsole`, `WhDialog`, `CraftWorkshop`, `cogitator.mjs`, `craft-workshop.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `CharGenEventsComboMixin`, `CharGenCharsAptitudesMixin`?**
  _High betweenness centrality (0.423) - this node is a cross-community bridge._
- **Are the 71 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 71 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.09273182957393483 - nodes in this community are weakly interconnected._
- **Why does `CharGenStateDraftMixin` connect `CharGenStateDraftMixin` to `step-origin-align.mjs`, `index.mjs`, `gear-grant.mjs`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `houserule-daemon-shells.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08172043010752689 - nodes in this community are weakly interconnected._
- **Why does `WhDialog` connect `WhDialog` to `action-wheel.mjs`, `protectorate-engine.mjs`, `aeldari-weapons.mjs`, `psy.mjs`, `sector-system.mjs`, `context.mjs`, `gear-grant.mjs`, `test.mjs`, `step-origin-align.mjs`, `apps/veil.mjs`, `combat/vehicle.mjs`, `pickers.mjs`, `actions-combat.mjs`, `apps/veil.mjs`, `helpers/utils.mjs`, `systems-overview.mjs`, `skills-grant.mjs`, `elite-view.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `packDocs`, `defense.mjs`, `boot/init.mjs`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `context-combat.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.12666666666666668 - nodes in this community are weakly interconnected._