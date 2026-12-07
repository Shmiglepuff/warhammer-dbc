# Graph Report - warhammer-dbc  (2026-12-07)

## Corpus Check
- 496 files · ~1,858,298 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 141 file(s) not represented in the graph (top: .woff2 78, .hbs 61, (none) 2)

## Summary
- 5023 nodes · 15325 edges · 167 communities (154 shown, 13 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 213 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2db1195e`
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
- gi
- combat/command.mjs
- craft.mjs
- bestiary.mjs
- context.mjs
- gear-grant.mjs
- apps/chargen.mjs
- abilities.mjs
- core/utils.mjs
- state-draft.mjs
- talent-mechanics.mjs
- combat/vehicle.mjs
- library.mjs
- auto-combat.mjs
- ship-quality.mjs
- damage.mjs
- battle-hq.mjs
- ._onClick
- CharGenApp
- shared.mjs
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
- hotbar-macros.mjs
- character/attack.mjs
- world-sync.mjs
- common.mjs
- inspSystem
- necro-hack.mjs
- craft.mjs
- VeilMystic
- name-gen.mjs
- sector-fleet.mjs
- gi.mjs
- systems-overview.mjs
- demon-prince-sheet.mjs
- inspector.mjs
- bestiary-engine.mjs
- craft-workshop.mjs
- helpers/utils.mjs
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
- context-ship-space.mjs
- psy.mjs
- CharGenTrainingPowersMixin
- bestiary-builders.mjs
- constants/environment.mjs
- rig-manager.mjs
- constants/veil.mjs
- aeldari-armor.mjs
- psychic-powers-library.mjs
- implants.mjs
- steps
- ammo-library.mjs
- tarot.mjs
- chargen-iconography.mjs
- ship-hud.mjs
- actor-sheet.mjs
- elite-archetypes.mjs
- header-chrome.mjs
- infamy-points.mjs
- escHtml
- tarot.mjs
- drukhari-armor-fields.mjs
- helpers/powers.mjs
- context-combat.mjs
- packDocs
- forgeCatalog
- guide.mjs
- elite.mjs
- constants/items.mjs
- tech-powers-library.mjs
- ._base
- abilities.mjs
- talent-mechanics.mjs
- render.mjs
- WarhammerStarSystemSheet
- WhDialog
- WhDialog
- elite-archetypes.mjs
- index.mjs
- .getData
- bestiary-portraits.mjs
- app.mjs
- possession.mjs
- bestiary-expanded-xenos.mjs
- bestiary-nurgle.mjs
- bioscan.mjs
- buildImplantsSvg
- imperial-arsenal.mjs
- organize.mjs
- legacy-sheet.mjs
- quality.mjs
- psyker-tables.mjs
- bestiary-tyranids.mjs
- scroll-keeper.mjs
- PF
- psy.mjs
- PF
- map-render.mjs
- CharGenStateDraftMixin
- RigManager
- themes.mjs
- intoxication.mjs
- gear-localization.mjs
- hud.mjs
- drukhari-factions.mjs
- techIcon
- vitals.mjs
- vitals.mjs
- legacy-sheet.mjs
- make_scan.py
- loyalists/boot.mjs
- ._rollSkill
- elite-archetypes.mjs
- drugs-body.mjs
- P
- nightlords-data.mjs
- perf.mjs
- cogitator-audio.mjs
- CogitatorConsole
- scroll-keeper.mjs
- _at
- helpers/conditions.mjs
- CraftWorkshop
- cogitator.mjs
- craft-workshop.mjs
- select-skin.mjs
- intoxication.mjs
- CharGenGearDossierMixin
- item-sheet.mjs
- CogitatorManager
- DialogMixin
- CharGenEventsComboMixin
- CharGenCharsAptitudesMixin
- CharGenApp
- craft-icons.mjs

## God Nodes (most connected - your core abstractions)
1. `esc()` - 509 edges
2. `applyChatMode()` - 137 edges
3. `chatMode()` - 128 edges
4. `evalTest()` - 81 edges
5. `buildAutomationApi()` - 64 edges
6. `rollIcon()` - 64 edges
7. `testOpts()` - 60 edges
8. `wireSectorDrawer()` - 54 edges
9. `VeilMystic` - 44 edges
10. `gi()` - 43 edges

## Surprising Connections (you probably didn't know these)
- `rollAttackDamages()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/attack/damage-roll.mjs → critical-tables.mjs
- `applyDamageToActor()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/damage.mjs → critical-tables.mjs
- `setCourse()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/editor-wire.mjs → module/apps/sector/geometry.mjs
- `renderRulerBanner()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/map-render.mjs → module/apps/sector/geometry.mjs
- `buildAutomationApi()` --indirect_call--> `getEngineDefsForActor()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs

## Import Cycles
- None detected.

## Communities (167 total, 13 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.10
Nodes (49): ARC_STYLE, arcPath(), buildArcsContainer(), CHAR_TYPES, chipHtml(), clampPanelToViewport(), clearArcs(), clearRange() (+41 more)

### Community 1 - "journal-import.mjs"
Cohesion: 0.20
Nodes (23): bbox(), blobPoly(), boxHit(), centroid(), clipHalf(), dist(), distToEdge(), distToSeg() (+15 more)

### Community 2 - "boot/init.mjs"
Cohesion: 0.08
Nodes (21): refreshVeilWindow(), applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), markDead(), OP_LABEL (+13 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.07
Nodes (86): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+78 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (79): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+71 more)

### Community 6 - "aeldari-weapons.mjs"
Cohesion: 0.07
Nodes (55): spendDeadMight(), spendPain(), currentScene(), readVeil(), sceneVeilTotal(), veilShift(), writeVeil(), getCommandModifiers() (+47 more)

### Community 7 - "esc"
Cohesion: 0.12
Nodes (61): CommandConsole, openCommandConsole(), applyDetailedCommand(), canManageSquad(), COMMAND_SETTING, createSquadTemplate(), loadCommandSquads(), mutateSquad() (+53 more)

### Community 8 - "gi"
Cohesion: 0.09
Nodes (50): ipCard(), loyalVirtueByKey(), gi(), activeSigns(), applyCleansingPoints(), card(), corOf(), GOD_RU (+42 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (77): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+69 more)

### Community 10 - "craft.mjs"
Cohesion: 0.08
Nodes (22): bankFor(), buildAvailableSkills(), computeCombined(), CRAFT_CATEGORIES, CRAFT_FLAT, CRAFT_GROUPS, CRAFT_MATERIALS, CRAFT_QUALITY (+14 more)

### Community 11 - "bestiary.mjs"
Cohesion: 0.08
Nodes (63): completeAll(), bodiesListHTML(), bodyDossierHTML(), bodyIcon(), bodyLook(), bodySize(), canComplete(), completeSystem() (+55 more)

### Community 12 - "context.mjs"
Cohesion: 0.08
Nodes (43): buildCargoTypeOptions(), CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, CARGO_TYPES (+35 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.13
Nodes (26): _twinDeleting, _twinLookup(), packIndex(), CreationMixin, cleanGearName(), extractGearRequests(), GEAR_PACK_NAMES, GearGrantCreationMixin (+18 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.07
Nodes (58): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyActiveEffectsToDerived(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps() (+50 more)

### Community 15 - "abilities.mjs"
Cohesion: 0.09
Nodes (19): CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts(), CULT, getChapter(), getLegion() (+11 more)

### Community 16 - "core/utils.mjs"
Cohesion: 0.13
Nodes (29): registerHotbarMacros(), actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), handleTurnEndAutomation() (+21 more)

### Community 17 - "state-draft.mjs"
Cohesion: 0.07
Nodes (60): CharGenCommitMixin, ALIGN_ART, ALIGNS, APT_CHAR_ICON, APT_CHAR_KEYS, APT_MAX, APT_SPEC_META, ARCH_ART (+52 more)

### Community 18 - "talent-mechanics.mjs"
Cohesion: 0.07
Nodes (41): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), SIGIL_RUNES, _tarotSlots(), veilContainerLabel(), DEMON_INF_FORMULAS (+33 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (54): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+46 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (35): ADDON_LIB, _bezier(), BODY_DIRS, BODY_TYPES, bodyKey(), brainGlyph(), buildEcg(), buildImplantsSvg() (+27 more)

### Community 21 - "auto-combat.mjs"
Cohesion: 0.10
Nodes (41): CRITICAL_TABLES, getCriticalEffect(), autoResolveAttackMessage(), calcMaxAP(), calcMaxReactions(), chooseBestDefense(), computeRemainingHits(), extractAttackHits() (+33 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (50): parseShipProps(), cloakedTraitData(), NL_CLOAKED_ORIGINS, NL_ORIGINS, ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY (+42 more)

### Community 23 - "damage.mjs"
Cohesion: 0.05
Nodes (83): ability(), AELDARI_ROLES, aeldariEntries(), armor(), ASTARTES_CORE, asVariant(), baseSystem(), CH() (+75 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.12
Nodes (33): execSceneTeleport(), _nexusNotify(), openSceneNexus(), SceneNexus, addSceneToGroup(), assignSceneToSub(), cloneGroups(), createGroup() (+25 more)

### Community 25 - "._onClick"
Cohesion: 0.14
Nodes (10): VeilMystic, veilSigil(), TECH_ICONS, techIcon(), VEIL_ICONS, veilIcon(), degWord(), lookupTable() (+2 more)

### Community 26 - "CharGenApp"
Cohesion: 0.08
Nodes (34): barColor(), pct(), ROLE_ICON, vehicleHudData(), wireVehicleHud(), showRamDialog(), showRepairDialog(), showTerrainDialog() (+26 more)

### Community 27 - "shared.mjs"
Cohesion: 0.08
Nodes (29): GROUP_BY_NAME, SKILL_SPECIALTY_EN, SKILL_SPECIALTY_RU, clean(), GRP, norm(), rankOf(), SK (+21 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.06
Nodes (24): AELDARI_FULL_GEAR, CLONE_FIELD_TABLE, DRUKHARI_GEAR, SHADOW_FIELD, STUB_RULES, G(), _GEAR_LIBRARY, GEAR_LIBRARY (+16 more)

### Community 29 - "elite-consoles.mjs"
Cohesion: 0.09
Nodes (32): FORBIDDEN_COR_X, LOST_CHANCE, PATH_BOOK, PATH_RULES, ANY_SPEC, EN_FLAT, EN_GROUP, gradeFacts() (+24 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.09
Nodes (35): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, openEnvironment(), refreshEnvWidget(), _widgetHTML(), _wireEnvDrag() (+27 more)

### Community 31 - "WarhammerShipSheet"
Cohesion: 0.14
Nodes (35): addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), captureActorDamageState(), consumeAblativeLayers(), consumeAllAblativePools(), estimateNetDamageForTarget(), expireAblativeLayers() (+27 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.15
Nodes (45): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+37 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (40): applyNightOp(), hasTalent(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction() (+32 more)

### Community 34 - "pickers.mjs"
Cohesion: 0.09
Nodes (48): ALIGN_LABEL, aptitudeCat(), CHAR_APTITUDES, CHAR_STEPS, charAptitudeSet(), charCostXP(), clampIdx(), DYNAMIC_APT_TALENTS (+40 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "ship-sheet.mjs"
Cohesion: 0.07
Nodes (33): getShipCrit(), getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE (+25 more)

### Community 37 - "saint.mjs"
Cohesion: 0.12
Nodes (26): nightSector(), actorEliteList(), calcEliteXpCost(), eliteMultiplier(), hasElite(), parseEliteBaseXp(), activeCon(), cid() (+18 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.12
Nodes (26): getEngineDefsForActor(), actorHasElite(), bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS, DEFAULT_TALENT_MOD, EXTRA_TALENT_MECH (+18 more)

### Community 39 - "ship-forge.mjs"
Cohesion: 0.16
Nodes (43): nightCard(), originTraitData(), eliteResList(), isCloaked(), isNecrosmith(), nlBlood(), nlCulture(), nlFlags() (+35 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.09
Nodes (61): AP_ZONES, armourRows(), baseFiltered(), browse(), byId(), catalog(), catalogView(), CHARS (+53 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.06
Nodes (41): GOD_CLAIM_TEXT, GOD_TYRANNY, GUARD_REGIMENTS, LOYAL_MINDSETS, LOYALIST_ARCHETYPES, LOYALIST_PRAYERS_LIBRARY, LOYALIST_TALENTS_LIBRARY, LOYALIST_TRAITS_LIBRARY (+33 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.12
Nodes (32): buildBestiaryItems(), clone(), createBestiaryActor(), _docIndex, expandTokens(), FALLBACK, generateBestiary(), generateSquad() (+24 more)

### Community 43 - "hotbar-macros.mjs"
Cohesion: 0.17
Nodes (23): addSceneControlTools(), buildHotbarMacroSpec(), buildWrappedApiCall(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS, executeCustomAction(), executeDrugMacro() (+15 more)

### Community 44 - "character/attack.mjs"
Cohesion: 0.08
Nodes (54): runSingleHandAttack(), publishAttackCard(), rollAttackDamages(), _executeAttackRoll(), resolveAttackHit(), buildAttackProfile(), MELEE_MODES, executeQuickAttack() (+46 more)

### Community 45 - "world-sync.mjs"
Cohesion: 0.10
Nodes (36): DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY, isManagedImg(), NAVIGATOR_POWER_LIBRARY, DEF_FX, VEHICLE_TRAITS, formatEliteSummary() (+28 more)

### Community 46 - "common.mjs"
Cohesion: 0.17
Nodes (43): inferMechSlug(), MECH_SLUGS, registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder(), seedArsenalEquipment(), ICON_PACKS, registerNavigatorPowersSeeder() (+35 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (18): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+10 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.12
Nodes (24): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), isAudioContextReady(), MIN_ATTACK_SEC, MIN_BURST_DUR_SEC, mulberry32(), normalizeRms() (+16 more)

### Community 49 - "craft.mjs"
Cohesion: 0.09
Nodes (26): _twinLinkByName(), applyCatalogOverlay(), applyItemPatch(), applyRawShieldPatch(), clonePatchValue(), dedupKey(), isEmptyAutomationValue(), lookupPatch() (+18 more)

### Community 50 - "VeilMystic"
Cohesion: 0.11
Nodes (32): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+24 more)

### Community 51 - "name-gen.mjs"
Cohesion: 0.24
Nodes (30): card(), ch(), deltaLivingMetal(), DialogV2(), dropHacking(), finishBrokenProtocol(), guard(), hackSection() (+22 more)

### Community 52 - "sector-fleet.mjs"
Cohesion: 0.13
Nodes (29): auspexScanBody(), crosses(), currentVeilTotal(), degrees(), dist(), executeCourse(), formulaRange(), inaccurate() (+21 more)

### Community 53 - "gi.mjs"
Cohesion: 0.12
Nodes (26): ATTRS, faIconize(), flushQueue(), GI_PATH, giUrl(), hasEmoji(), iconize(), iconizeHtml() (+18 more)

### Community 54 - "systems-overview.mjs"
Cohesion: 0.13
Nodes (21): ASSET(), DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS, DP_GODS, DP_GODS_MAP (+13 more)

### Community 55 - "demon-prince-sheet.mjs"
Cohesion: 0.13
Nodes (22): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), openBattleHQ(), applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS (+14 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.21
Nodes (35): fleetList(), chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview(), inspRegion(), inspRoute() (+27 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.08
Nodes (34): SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, CATEGORY_BASE_SIZE, CATEGORY_ICON, CATEGORY_SIZE_EXCEPTIONS (+26 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (27): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+19 more)

### Community 59 - "helpers/utils.mjs"
Cohesion: 0.15
Nodes (13): DISORDER_LIBRARY, FEAR_RATINGS, lookupTable(), MENTAL_DISORDERS, rollDisorderEntry(), SHOCK_TABLE, TRAUMA_TABLE, _CHAR_BONUS_KEYS (+5 more)

### Community 60 - "init.mjs"
Cohesion: 0.22
Nodes (24): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), createEliteEngineHubClass(), detectStageFromActorItems(), extractUnnaturalFromItems() (+16 more)

### Community 61 - "gi"
Cohesion: 0.18
Nodes (23): feastOfFearActive(), lightOf(), myActor(), nlData(), sceneState(), terrorOf(), terrorTier(), card() (+15 more)

### Community 62 - "automation/init.mjs"
Cohesion: 0.08
Nodes (51): CORE_ELITE_ENGINES, actorInstanceKey(), calcOwnerReactions(), canEditActor(), computeSharedInitiativeOrder(), CONDITION_LABELS, createMinionManagerClass(), findResolvedDocForLink() (+43 more)

### Community 63 - "shared.mjs"
Cohesion: 0.12
Nodes (3): changeInfamy(), ensureActorTabTemplate(), WarhammerCharacterSheet

### Community 64 - "daemon-sheet.mjs"
Cohesion: 0.10
Nodes (23): _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openContractDialog(), openEditImprovementDialog(), openSystemsOverview(), openTitheDialog() (+15 more)

### Community 65 - "character.mjs"
Cohesion: 0.10
Nodes (22): AEL_VEHICLES_RAW, AEL_VWEAPONS_RAW, applyVehicleCatalogOverlay(), _VEHICLE_LIBRARY, VEHICLE_LIBRARY, AIR, ARTY, CHAOS (+14 more)

### Community 66 - ".getData"
Cohesion: 0.17
Nodes (20): hasChargenIcon(), displayName(), eliteCard(), eliteCost(), eliteDossier(), eliteIconKey(), eliteSigil(), GOD_ICONS (+12 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.19
Nodes (24): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+16 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.12
Nodes (29): itemMatchesDarkSight(), canonicalAbilityName(), isActiveGM(), toSlug(), buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES (+21 more)

### Community 69 - "ui.mjs"
Cohesion: 0.20
Nodes (22): getTurnBudget(), isAutoCombatResolveOn(), setTurnBudget(), spendAP(), _getCompatibleAmmo(), _reloadWeapon(), _showAmmoSelectDialog(), statusInfo() (+14 more)

### Community 70 - "implants.mjs"
Cohesion: 0.07
Nodes (24): _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0, BIONICS, CYBERNETICS, FX0 (+16 more)

### Community 71 - "context-ship-space.mjs"
Cohesion: 0.06
Nodes (44): crossedThresholds(), DAEMON_SHIP_DP, findDistortion(), findSubmutation(), SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS, SUB_BATTLE_ARC, SUB_DRUGGED (+36 more)

### Community 72 - "psy.mjs"
Cohesion: 0.09
Nodes (17): AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT, WT_FLAME (+9 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.14
Nodes (9): isAeldari(), CharGenTrainingPowersMixin, faithEffect(), groupSkillKeyOf(), nlCreationExtras(), describeTalentEntry(), displayName(), ruTalentEntry() (+1 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.12
Nodes (21): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton() (+13 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.29
Nodes (10): _isValidLoc(), openRigManager(), expandSlots(), fits(), isContainerRig(), itemSizeStr(), parseSize(), RIG_COMFORT_HINT (+2 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.13
Nodes (24): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, computePathPassives(), classifyImplant(), cloneFieldTier(), isHaemonculus() (+16 more)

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

### Community 81 - "steps"
Cohesion: 0.08
Nodes (25): GH_TOKEN, TAG, tag, jobs, release, name, on, push (+17 more)

### Community 82 - "ammo-library.mjs"
Cohesion: 0.11
Nodes (18): AELDARI_PSY_RAW, BIO, DISC_BY_FOLDER, DIV, dv, GOD, K, P() (+10 more)

### Community 83 - "tarot.mjs"
Cohesion: 0.16
Nodes (13): _byN, cardByN(), cardImgSrc(), cardSuitLine(), cardTitle(), TAROT_IMAGES, resolveTarotRitual(), SUIT_HINTS (+5 more)

### Community 84 - "chargen-iconography.mjs"
Cohesion: 0.17
Nodes (16): actorEliteEntries(), CH, checkToken(), EliteBecomeMixin, eliteCharParts(), eliteReqRows(), enOf(), GROUP_KEYS (+8 more)

### Community 85 - "ship-hud.mjs"
Cohesion: 0.18
Nodes (31): hubResourcePill(), shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit() (+23 more)

### Community 86 - "actor-sheet.mjs"
Cohesion: 0.06
Nodes (54): abilityFor(), DEAD_MIGHT_ABILITIES, deadMightContext(), infamyContext(), infOf(), levelOf(), LOYAL_DESC, LOYAL_LABEL (+46 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.07
Nodes (28): AELDARI_TALENTS_EXT, TRUE_FAITH_BOOK_NOTES, resolveCultureFx(), AEL_EXT_FOLDER, APT, apt(), FX0, T() (+20 more)

### Community 88 - "header-chrome.mjs"
Cohesion: 0.19
Nodes (13): buildDisciplineContext(), PSY_DISCIPLINES, TECH_DISCIPLINES, WEAPON_TYPES, itemSpecificQuality(), applyCharacterContext(), applyQualityReminders(), buildItemHeader() (+5 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.13
Nodes (9): ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, ruName(), SurgeonWindow, SYSTEMS (+1 more)

### Community 90 - "escHtml"
Cohesion: 0.19
Nodes (16): CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, chargenIconUrl(), ICONS, PAINTERLY_MAP, CHAOS_ICONS, cogRing() (+8 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 92 - "drukhari-armor-fields.mjs"
Cohesion: 0.22
Nodes (13): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldModeEffects(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast() (+5 more)

### Community 93 - "helpers/powers.mjs"
Cohesion: 0.21
Nodes (12): DISC_COLOR, PSY_ICON, PSY_TARGETED, TECH_COLOR, TECH_ICON, PSY_ACTIONS, NOOSPHERE_ACTIONS, TECH_ACTIONS (+4 more)

### Community 94 - "context-combat.mjs"
Cohesion: 0.21
Nodes (11): ARMOR_MOD_GROUPS, ARMOR_PROPERTIES, WEAPON_MOD_GROUPS, SHIELD_NATURES, SHIELD_STATUS, SHIELD_TYPES, _ELDAR_SHIELDS, ELDAR_SHIELDS (+3 more)

### Community 95 - "packDocs"
Cohesion: 0.17
Nodes (15): clearBestiaryPackCache(), descriptionOf(), folderLabel(), itemDisplayName(), metaOf(), openLibraryBrowser(), _cache, _indexCache (+7 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.17
Nodes (9): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, veilTotal() (+1 more)

### Community 97 - "guide.mjs"
Cohesion: 0.21
Nodes (10): md(), bookMd(), NightGuide, openNightGuide(), QUOTE, rollWarband(), SECTIONS, strip() (+2 more)

### Community 98 - "elite.mjs"
Cohesion: 0.12
Nodes (20): HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost(), warpCorruption(), ELITE_TALENT_INDEX_FIELDS (+12 more)

### Community 99 - "constants/items.mjs"
Cohesion: 0.17
Nodes (15): AVAILABILITY, DRUG_CATEGORIES, DRUG_CHAR_KEYS, DRUG_CONDITIONS, DRUG_DELIVERY, DRUG_DELIVERY_RU, DRUG_QUALITY, GEAR_CATEGORIES (+7 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.19
Nodes (5): prepareHordeData(), prepareStarSystemData(), prepareVehicleData(), RESTORE_DEFAULT_PICT, WarhammerActor

### Community 101 - "._base"
Cohesion: 0.33
Nodes (17): clawSection(), clawState(), combatId(), FRESH(), give(), givenNow(), infBonus(), ORDERS (+9 more)

### Community 102 - "abilities.mjs"
Cohesion: 0.12
Nodes (33): ASPIRATION_TABLES, aspirationById(), ASPIRATIONS, LOYAL_ASPIRATION_TABLES, gearNameRu(), buildChapterOptions(), buildCultureLegionOptions(), buildLegionOptions() (+25 more)

### Community 103 - "talent-mechanics.mjs"
Cohesion: 0.14
Nodes (19): applyOnAdd(), onAddFx(), normalizeSlug(), toTalentSlug(), ownedTalents(), _resolveTalentKeyBySlug(), SOCIAL, TALENT_MECH (+11 more)

### Community 104 - "render.mjs"
Cohesion: 0.20
Nodes (27): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+19 more)

### Community 106 - "WhDialog"
Cohesion: 0.08
Nodes (20): NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY, NAVIGATOR_MUTATIONS, navigatorHouseByKey(), navigatorMutationForRoll(), parseTechHeader(), TYPE_KEYS, ANI (+12 more)

### Community 107 - "WhDialog"
Cohesion: 0.16
Nodes (13): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager() (+5 more)

### Community 108 - "elite-archetypes.mjs"
Cohesion: 0.28
Nodes (14): NS, actorHasOtherPlayerOwner(), flagOf(), hasOwnerPerm(), HIT_NUM_BOUNDS, isPlainObject(), NIGHT_OP_KEYS, PROTO_KEYS (+6 more)

### Community 109 - "index.mjs"
Cohesion: 0.29
Nodes (8): SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES, hasEquippedArmor(), itemArray(), resolveAstartesKey(), resolveHitScan(), resolveProfileKey()

### Community 110 - ".getData"
Cohesion: 0.18
Nodes (7): archGroupOf(), requiredPathKeys(), CharGenOriginAlignMixin, affilKindFor(), originByKey(), originsFor(), ruTraitEntry()

### Community 111 - "bestiary-portraits.mjs"
Cohesion: 0.14
Nodes (11): applyShipIdentity(), AMMO_CAT_ICON, DRUG_CAT_ICON, isGenericImg(), itemIconFor(), meleeFormIcon(), PSY_DISC, sorceryIcon() (+3 more)

### Community 112 - "app.mjs"
Cohesion: 0.19
Nodes (9): mountSettingsConfigBanner(), mountSettingsSidebarButton(), nowTimeStr(), openSystemSettings(), readAllValues(), registerSystemSettingsUI(), SystemSettingsMenuLauncher, VALID_SECTIONS (+1 more)

### Community 113 - "possession.mjs"
Cohesion: 0.15
Nodes (8): ASSET(), MANIFEST_TABLE, POSSESSION_GIFTS, POSSESSION_LIBRARY, POSSESSION_TALENTS, TWIN_SPIRIT_DEMONS, TWIN_SPIRIT_MAP, twinSpiritMeta()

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

### Community 117 - "buildImplantsSvg"
Cohesion: 0.29
Nodes (15): _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg(), _shieldNatureIcon(), _shieldNatureLabel(), _shieldTypeLabel(), _sstate() (+7 more)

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

### Community 121 - "quality.mjs"
Cohesion: 0.22
Nodes (12): DRUKHARI_ACQ, DRUKHARI_QUALITY_LIST, drukhariQualityEffects(), eldarQualityEffects(), isDrukhariItem(), isEldarItem(), ITEM_QUALITY, ITEM_QUALITY_LIST (+4 more)

### Community 122 - "psyker-tables.mjs"
Cohesion: 0.30
Nodes (10): getPeril(), getPhenomenon(), PSY_PERILS, PSY_PHENOMENA, toadEntry(), toadRow(), TOAD_PERILS, TOAD_PHENOMENA (+2 more)

### Community 124 - "scroll-keeper.mjs"
Cohesion: 0.32
Nodes (11): {
  CH, SK, tr: dTrait, ab: dAbility, wp: dWeapon, ff: dShield,
  unnat, nat: natArm, fear, sizeTr, psy: psyRef, dis: disRef, tal: talRef
}, DAEMON_META, daemonEntries(), daemonic(), daemonPrinceEntries(), DIMG(), DTOK(), GOD_SUB (+3 more)

### Community 125 - "PF"
Cohesion: 0.09
Nodes (29): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+21 more)

### Community 126 - "psy.mjs"
Cohesion: 0.19
Nodes (14): psyExpr(), psyValue(), resolvePsyProps(), ASTRO_DISTANCES, ASTRO_DISTORTION, ASTRO_INTERFERENCE, PSY_MODES, PSY_NATURES (+6 more)

### Community 127 - "PF"
Cohesion: 0.25
Nodes (11): dmgFormula(), dtParse(), M(), parseProps(), PF(), PSTAFF(), PSTAFF5(), PSTAFF_R() (+3 more)

### Community 128 - "map-render.mjs"
Cohesion: 0.08
Nodes (83): focusSystemOnMap(), initSectorDrawer(), refreshSectorDrawer(), toggleSectorDrawer(), deleteSel(), doSearch(), editSel(), finishPolygon() (+75 more)

### Community 129 - "CharGenStateDraftMixin"
Cohesion: 0.12
Nodes (4): walksPaths(), CharGenStateDraftMixin, archAllowed(), nlOrigin()

### Community 131 - "themes.mjs"
Cohesion: 0.14
Nodes (22): applyScreenMode(), currentScreenMode(), evaluateTerminalState(), readEarlyMode(), registerScreenModeSetting(), SCREEN_MODES, setScreenMode(), syncTerminalCasing() (+14 more)

### Community 132 - "intoxication.mjs"
Cohesion: 0.18
Nodes (10): name, private, scripts, check, release, test, validate, validate:strict (+2 more)

### Community 133 - "gear-localization.mjs"
Cohesion: 0.32
Nodes (6): GEAR_NAME_ALIASES, gearTextRu(), getSortedEntries(), libraryNames, GEAR_LIBRARY_NAMES, normalizeGearName()

### Community 134 - "hud.mjs"
Cohesion: 0.08
Nodes (49): charSectors(), ARMOR_PARTS, armorColor(), clamp(), gunMeleeStrike(), HUD_TYPES, hudActor(), _hudActorKey() (+41 more)

### Community 135 - "drukhari-factions.mjs"
Cohesion: 0.20
Nodes (9): buildDrukhariDistrictOptions(), buildDrukhariFactionOptions(), DRUKHARI_COVENS, DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, getDrukhariDistrict(), getDrukhariFaction() (+1 more)

### Community 136 - "techIcon"
Cohesion: 0.39
Nodes (7): autoRollInitiative(), initiativePlan(), isKnife(), isPistol(), registerInitiative(), vehicleOperator(), WhCombatant

### Community 137 - "vitals.mjs"
Cohesion: 0.33
Nodes (8): archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS, IMP, NL

### Community 138 - "vitals.mjs"
Cohesion: 0.29
Nodes (7): ALL_KEYS, STA_KEYS, VITAL_MAX_STAGE, vitalCharMods(), VITALS, VITALS_MAP, vitalStage()

### Community 139 - "legacy-sheet.mjs"
Cohesion: 0.18
Nodes (13): DEFERRED_TEMPLATES, ensureItemPartTemplate(), ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded, loadFn() (+5 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "loyalists/boot.mjs"
Cohesion: 0.19
Nodes (16): ATTACK_CTX_PROVIDERS, PSY_FX_PROVIDERS, ROLL_FX_PROVIDERS, TEST_MOD_PROVIDERS, activePrayerOf(), _chargeQueues, hasItem(), loyalFearMods() (+8 more)

### Community 143 - "elite-archetypes.mjs"
Cohesion: 0.15
Nodes (17): AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY, FX0, godFromReq(), GODS, talentItem() (+9 more)

### Community 144 - "drugs-body.mjs"
Cohesion: 0.13
Nodes (23): bodyDir(), buildBodyLayers(), buildBodyState(), implantCatColor(), ANCHORS, buildBioscan(), CAT_LABEL, n() (+15 more)

### Community 145 - "P"
Cohesion: 0.57
Nodes (7): clamp(), compactCard(), compactChatCards(), el(), hasControl(), kids(), txt()

### Community 146 - "nightlords-data.mjs"
Cohesion: 0.43
Nodes (3): NL_CHARGEN, NL_ELITES_RAW, NL_ELITES

### Community 147 - "perf.mjs"
Cohesion: 0.50
Nodes (7): applyMode(), endDrag(), installFastWindowClose(), installGpuWindowDrag(), installPerf(), markLive(), watchWindowResize()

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

### Community 154 - "CraftWorkshop"
Cohesion: 0.16
Nodes (7): _crafterChoices(), CraftWorkshop, _newProject(), openCraftWorkshop(), bankFromTable(), degreesOfSuccess(), craftIcon()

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
Cohesion: 0.22
Nodes (9): TORPEDO_WARHEADS, wrapIxFields(), bindCombatFieldMode(), bindCombatListeners(), assembleTorpedo(), bindMetaListeners(), bindShipQualityListeners(), WarhammerItemSheet (+1 more)

### Community 161 - "CogitatorManager"
Cohesion: 0.19
Nodes (10): CogitatorManager, cogRoot(), cogSubfolders(), ensureCogRoot(), isCog(), listCogitators(), openCogitator(), openCogitatorManager() (+2 more)

## Knowledge Gaps
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `aeldari-weapons.mjs` to `action-wheel.mjs`, `boot/init.mjs`, `protectorate-engine.mjs`, `esc`, `gi`, `bestiary.mjs`, `context.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `abilities.mjs`, `core/utils.mjs`, `state-draft.mjs`, `talent-mechanics.mjs`, `library.mjs`, `auto-combat.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `CharGenApp`, `shared.mjs`, `elite-consoles.mjs`, `tracker.mjs`, `WarhammerShipSheet`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `pickers.mjs`, `packDocs`, `ship-sheet.mjs`, `saint.mjs`, `ship-forge.mjs`, `apps/veil.mjs`, `hotbar-macros.mjs`, `character/attack.mjs`, `world-sync.mjs`, `VeilMystic`, `name-gen.mjs`, `sector-fleet.mjs`, `gi.mjs`, `systems-overview.mjs`, `demon-prince-sheet.mjs`, `inspector.mjs`, `helpers/utils.mjs`, `init.mjs`, `gi`, `automation/init.mjs`, `daemon-sheet.mjs`, `character.mjs`, `.getData`, `libraries.mjs`, `apps/environment.mjs`, `ui.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `tarot.mjs`, `chargen-iconography.mjs`, `ship-hud.mjs`, `actor-sheet.mjs`, `header-chrome.mjs`, `escHtml`, `packDocs`, `guide.mjs`, `elite.mjs`, `._base`, `abilities.mjs`, `talent-mechanics.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `index.mjs`, `.getData`, `buildImplantsSvg`, `legacy-sheet.mjs`, `bestiary-tyranids.mjs`, `psy.mjs`, `map-render.mjs`, `hud.mjs`, `legacy-sheet.mjs`, `._rollSkill`, `drugs-body.mjs`, `CogitatorConsole`, `CraftWorkshop`, `cogitator.mjs`, `craft-workshop.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `CharGenEventsComboMixin`, `CharGenCharsAptitudesMixin`, `CharGenApp`?**
  _High betweenness centrality (0.449) - this node is a cross-community bridge._
- **Are the 62 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 62 INFERRED edges - model-reasoned connections that need verification._
- **Should `action-wheel.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.09795918367346938 - nodes in this community are weakly interconnected._
- **Why does `wireSectorDrawer()` connect `map-render.mjs` to `journal-import.mjs`, `aeldari-weapons.mjs`, `bestiary.mjs`, `sector-fleet.mjs`, `inspector.mjs`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `boot/init.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.08253968253968254 - nodes in this community are weakly interconnected._
- **Why does `CharGenStateDraftMixin` connect `CharGenStateDraftMixin` to `state-draft.mjs`, `WhDialog`, `index.mjs`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `protectorate-engine.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.07328907048008172 - nodes in this community are weakly interconnected._