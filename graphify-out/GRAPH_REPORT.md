# Graph Report - warhammer-dbc  (2026-12-07)

## Corpus Check
- 495 files · ~1,852,332 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 141 file(s) not represented in the graph (top: .woff2 78, .hbs 61, (none) 2)

## Summary
- 4994 nodes · 15168 edges · 170 communities (161 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 213 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c7b0a7a4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- action-wheel.mjs
- journal-import.mjs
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
- auto-combat.mjs
- ship-quality.mjs
- damage.mjs
- battle-hq.mjs
- ._onClick
- CharGenApp
- hud.mjs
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
- reaction-tracker.mjs
- character/attack.mjs
- diseases.mjs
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
- throne.mjs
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
- steps
- ammo-library.mjs
- packIndex
- chargen-iconography.mjs
- ship-hud.mjs
- infamy-points.mjs
- elite-archetypes.mjs
- gi
- infamy-points.mjs
- escHtml
- tarot.mjs
- drukhari-armor-fields.mjs
- charSectors
- vehicle-hud.mjs
- actor-sheet.mjs
- forgeCatalog
- guide.mjs
- elite.mjs
- boot/init.mjs
- tech-powers-library.mjs
- ._base
- abilities.mjs
- rolls.mjs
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
- WarhammerVehicleSheet
- bioscan.mjs
- buildImplantsSvg
- imperial-arsenal.mjs
- organize.mjs
- legacy-sheet.mjs
- drukhari-bio.mjs
- ._onRender
- bestiary-tyranids.mjs
- scroll-keeper.mjs
- PF
- psy.mjs
- techIcon
- map-render.mjs
- CharGenStateDraftMixin
- RigManager
- themes.mjs
- intoxication.mjs
- buildImplantsSvg
- engine.mjs
- drukhari-factions.mjs
- techIcon
- vitals.mjs
- chat-compact.mjs
- legacy-sheet.mjs
- make_scan.py
- talent-mechanics.mjs
- token-variants.mjs
- elite-icons.mjs
- drugs-body.mjs
- P
- nightlords-data.mjs
- perf.mjs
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
- mech-slugs.mjs
- wheelHtml
- ship-combat.mjs
- chaos-patron.mjs
- CharGenEventsComboMixin
- CharGenCharsAptitudesMixin
- CharGenApp
- ._projectVM

## God Nodes (most connected - your core abstractions)
1. `esc()` - 505 edges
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
- `applyDamageToActor()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/damage.mjs → critical-tables.mjs
- `rollAttackDamages()` --calls--> `getCriticalEffect()`  [EXTRACTED]
  module/combat/attack/damage-roll.mjs → critical-tables.mjs
- `setCourse()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/editor-wire.mjs → module/apps/sector/geometry.mjs
- `renderRulerBanner()` --indirect_call--> `inPoly()`  [INFERRED]
  module/apps/sector/map-render.mjs → module/apps/sector/geometry.mjs
- `buildAutomationApi()` --indirect_call--> `getEngineState()`  [INFERRED]
  module/automation/init.mjs → module/automation/apps/elite-engine-hub.mjs

## Import Cycles
- None detected.

## Communities (170 total, 9 thin omitted)

### Community 0 - "action-wheel.mjs"
Cohesion: 0.15
Nodes (31): ARC_STYLE, buildArcsContainer(), CHAR_TYPES, chipHtml(), clampPanelToViewport(), clearArcs(), closeWheel(), drawAnnularSector() (+23 more)

### Community 1 - "journal-import.mjs"
Cohesion: 0.19
Nodes (24): bbox(), blobPoly(), boxHit(), centroid(), clipHalf(), dist(), distToEdge(), distToSeg() (+16 more)

### Community 2 - "damage.mjs"
Cohesion: 0.14
Nodes (22): applyCriticalEffects(), applyOps(), CHAR, DICE, effectsIn(), markDead(), OP_LABEL, parseCritical() (+14 more)

### Community 3 - "protectorate-engine.mjs"
Cohesion: 0.07
Nodes (85): addDaysToCycle(), canAffordStockpile(), clamp(), collectEdictModifiers(), colonizeBodyFromProtectorate(), computeAcquisitionTarget(), computeProtectorateSnapshot(), computeShipRepairCost() (+77 more)

### Community 4 - "cogitator-gen.mjs"
Cohesion: 0.11
Nodes (23): ALERTS, banner(), center(), COG_PRESETS, COG_SECURITY, DISEASES, generateCogitator(), hex() (+15 more)

### Community 5 - "elite-view.mjs"
Cohesion: 0.05
Nodes (80): addPopulation(), ALLEG_ENUM, ALLEG_KEY, ANOM_CAT, ANOM_PUBLIC, ANOM_THREAT, ANOM_TRUTH, applyWorldClass() (+72 more)

### Community 6 - "aeldari-weapons.mjs"
Cohesion: 0.10
Nodes (42): restoreInfamy(), spendDeadMight(), spendPain(), sceneVeilTotal(), rollPsyOpposed(), endOfTurn(), post(), quickTest() (+34 more)

### Community 7 - "esc"
Cohesion: 0.12
Nodes (60): CommandConsole, openCommandConsole(), applyDetailedCommand(), canManageSquad(), COMMAND_SETTING, createSquadTemplate(), loadCommandSquads(), mutateSquad() (+52 more)

### Community 8 - "saint.mjs"
Cohesion: 0.20
Nodes (21): advanceSaint(), applySaintPackage(), ascend(), cor(), DialogV2(), hasCrusadeVow5(), inf(), miracleHook() (+13 more)

### Community 9 - "combat/command.mjs"
Cohesion: 0.03
Nodes (88): _AELDARI_WEAPONS, AELDARI_WEAPONS, AST_ACAN, AST_BOLT, AST_EXO, AST_FLM, AST_GRAV, AST_LAS (+80 more)

### Community 10 - "craft.mjs"
Cohesion: 0.09
Nodes (18): bankFor(), buildAvailableSkills(), computeCombined(), CRAFT_FLAT, CRAFT_GROUPS, CRAFT_MATERIALS, CRAFT_TOOLS, findSkillOption() (+10 more)

### Community 11 - "bestiary.mjs"
Cohesion: 0.07
Nodes (54): GLYPH, LIVABLE, ORBITING, row(), SIZE_PX, SPRITE, STAR_SIZE, STAR_TEX (+46 more)

### Community 12 - "constants/ship.mjs"
Cohesion: 0.06
Nodes (38): CARGO_DAMAGE, CARGO_HOLD_BONUS, CARGO_QUALITY, CARGO_QUALITY_R, CARGO_RARITY_MODS, CARGO_TRADE, crossedThresholds(), DAEMON_SHIP_DP (+30 more)

### Community 13 - "gear-grant.mjs"
Cohesion: 0.16
Nodes (22): CreationMixin, cleanGearName(), extractGearRequests(), GEAR_PACK_NAMES, GearGrantCreationMixin, gearPackIdsForKind(), LINKED_CUSTODES_WEAPONS, normGear() (+14 more)

### Community 14 - "apps/chargen.mjs"
Cohesion: 0.06
Nodes (59): ABSORPTION_SUB_MAPS, actorEffects(), addToIndexMap(), _aeSnapshots, applyActiveEffectsCore(), applyActiveEffectsToDerived(), applyAgBonusDeltaToInitiativeAndMovement(), applyArmorDeltaToSubMaps() (+51 more)

### Community 15 - "abilities.mjs"
Cohesion: 0.08
Nodes (28): CHAPTER, GENE_ORGAN_BY_ID, GENE_SEED_ORGANS, LEGION, resolveGeneMuts(), buildChapterOptions(), buildCultureLegionOptions(), buildLegionOptions() (+20 more)

### Community 16 - "core/utils.mjs"
Cohesion: 0.23
Nodes (18): extractActorFearRating(), actorHasStuffOfNightmares(), actorHasUndying(), applyActorUpdates(), clearRegenerationSuppression(), detectRegenSuppressingDamage(), getRegenerationRating(), handleTurnStartAutomation() (+10 more)

### Community 17 - "state-draft.mjs"
Cohesion: 0.07
Nodes (60): CharGenCommitMixin, ALIGN_ART, ALIGNS, APT_CHAR_ICON, APT_CHAR_KEYS, APT_MAX, APT_SPEC_META, ARCH_ART (+52 more)

### Community 18 - "talent-mechanics.mjs"
Cohesion: 0.05
Nodes (54): _addFlatDamage(), _newDefile(), _newJourney(), _newRitual(), refreshVeilWindow(), SIGIL_RUNES, _tarotSlots(), veilContainerLabel() (+46 more)

### Community 19 - "combat/vehicle.mjs"
Cohesion: 0.04
Nodes (56): ARMAMNT, AUGUR, BRIDGE, C(), CARGO, CREW, DAMAGE, DEFENSE (+48 more)

### Community 20 - "library.mjs"
Cohesion: 0.04
Nodes (20): ADDON_LIB, _bezier(), BODY_DIRS, BODY_TYPES, CAT_COLORS, gModule(), hexPath(), IMPLANT_KINDS (+12 more)

### Community 21 - "auto-combat.mjs"
Cohesion: 0.17
Nodes (29): wire(), autoResolveAttackMessage(), calcMaxReactions(), computeRemainingHits(), extractAttackHits(), handleDefenseFromCard(), saveAttackResolution(), getCommandModifiers() (+21 more)

### Community 22 - "ship-quality.mjs"
Cohesion: 0.05
Nodes (45): ACT, ARMOR_MODS, ASTARTES_BASE, CH_KEY, dmg(), DTYPE, FX0, heroTraits() (+37 more)

### Community 23 - "damage.mjs"
Cohesion: 0.05
Nodes (83): ability(), AELDARI_ROLES, aeldariEntries(), armor(), ASTARTES_CORE, asVariant(), baseSystem(), CH() (+75 more)

### Community 24 - "battle-hq.mjs"
Cohesion: 0.12
Nodes (32): execSceneTeleport(), _nexusNotify(), openSceneNexus(), SceneNexus, addSceneToGroup(), assignSceneToSub(), cloneGroups(), createGroup() (+24 more)

### Community 25 - "._onClick"
Cohesion: 0.13
Nodes (12): currentScene(), readVeil(), VeilMystic, veilShift(), veilSigil(), writeVeil(), buildRitualSkills(), veilIcon() (+4 more)

### Community 26 - "CharGenApp"
Cohesion: 0.13
Nodes (26): applyDamageToVehicle(), ARMOUR_SIDES, CHASSIS_MANOEUVRE_BONUS, CHASSIS_NOTES, CHASSIS_TYPES, CREW_ACTIONS, CREW_ROLES, getVehicleCrit() (+18 more)

### Community 27 - "hud.mjs"
Cohesion: 0.13
Nodes (31): ARMOR_PARTS, armorColor(), clamp(), HUD_TYPES, hudData(), pctOf(), WOUND_COLOR, ALL_LOCS (+23 more)

### Community 28 - "characteristics.mjs"
Cohesion: 0.06
Nodes (24): AELDARI_FULL_GEAR, CLONE_FIELD_TABLE, DRUKHARI_GEAR, SHADOW_FIELD, STUB_RULES, G(), _GEAR_LIBRARY, GEAR_LIBRARY (+16 more)

### Community 29 - "elite-consoles.mjs"
Cohesion: 0.06
Nodes (43): FORBIDDEN_COR_X, LOST_CHANCE, PATH_BOOK, PATH_RULES, ANY_SPEC, EN_FLAT, EN_GROUP, gradeFacts() (+35 more)

### Community 30 - "tracker.mjs"
Cohesion: 0.10
Nodes (34): _applyEnvPos(), CATS, currentScene(), EnvironmentApp, openEnvironment(), refreshEnvWidget(), _widgetHTML(), _wireEnvDrag() (+26 more)

### Community 31 - "WarhammerShipSheet"
Cohesion: 0.14
Nodes (35): addAblativeLayer(), appendSnapshotRing(), applyAblativeInterceptionToChanges(), captureActorDamageState(), consumeAblativeLayers(), consumeAllAblativePools(), estimateNetDamageForTarget(), expireAblativeLayers() (+27 more)

### Community 32 - "core/utils.mjs"
Cohesion: 0.12
Nodes (55): claimRecentSnapshotByName(), correlateDamageMessageToSnapshot(), critFailThreshold(), degWord(), detectCardKind(), failWord(), isFailedRollCard(), parseThresholdFromCardText() (+47 more)

### Community 33 - "aeldari-path-engine.mjs"
Cohesion: 0.14
Nodes (39): hasTalent(), nightOp(), resValue(), setRes(), actorConsoles(), ALT, atAction(), atramentar() (+31 more)

### Community 34 - "pickers.mjs"
Cohesion: 0.07
Nodes (60): ALIGN_LABEL, aptitudeCat(), CHAR_APTITUDES, CHAR_STEPS, charAptitudeSet(), charCostXP(), clampIdx(), DYNAMIC_APT_TALENTS (+52 more)

### Community 35 - "packDocs"
Cohesion: 0.06
Nodes (23): AELDARI_BEASTS_RAW, A, armr(), ASTARTES_TRAITS, BEAST_CHAR, BEAST_FOLDER, BEAST_PROP, beastProps() (+15 more)

### Community 36 - "ship-sheet.mjs"
Cohesion: 0.12
Nodes (16): SHIP_TYPES, ShipActionsCombatMixin, bindCrewCargoDefileListeners(), ShipCrewCargoDefileMixin, bindHangarListeners(), ShipHangarCraftMixin, bindOfficerEditListeners(), bindOfficerPublicListeners() (+8 more)

### Community 37 - "saint.mjs"
Cohesion: 0.12
Nodes (29): nightSector(), actorEliteList(), hasElite(), activeCon(), cid(), feastOfFearActive(), nightButtonVisible(), nightFearMods() (+21 more)

### Community 38 - "ship-tokens.mjs"
Cohesion: 0.13
Nodes (23): actorHasElite(), bonus(), CHAR_ABBR_TO_KEY, currentSceneLightKey(), DARK_SIGHT_ITEM_SLUGS, DEFAULT_TALENT_MOD, EXTRA_TALENT_MECH, extractBrutalChargeBonus() (+15 more)

### Community 39 - "ship-forge.mjs"
Cohesion: 0.15
Nodes (44): nightCard(), nlOrigin(), originByRoll(), originsFor(), originTraitData(), isClawLord(), isCloaked(), nlBlood() (+36 more)

### Community 40 - "apps/veil.mjs"
Cohesion: 0.09
Nodes (58): AP_ZONES, armourRows(), baseFiltered(), browse(), byId(), catalog(), catalogView(), CHARS (+50 more)

### Community 41 - "auto-combat.mjs"
Cohesion: 0.09
Nodes (31): BOOK_KEY_ALIASES, BOOK_NAMES, BOOK_ROOTS, bookOf(), BOOKS, cleanEmpty(), ensurePackFolders(), inSet() (+23 more)

### Community 42 - "item-sheet.mjs"
Cohesion: 0.10
Nodes (38): buildBestiaryItems(), clearBestiaryPackCache(), clone(), createBestiaryActor(), createBestiaryHorde(), defaultSceneCenter(), _docIndex, estimateRecordSoak() (+30 more)

### Community 43 - "reaction-tracker.mjs"
Cohesion: 0.15
Nodes (23): BALANCE_PARRY_MOD, calcDetailedReactions(), checkTypedReactionAvailable(), consumeActorReaction(), effectiveWeaponBalance(), evaluateParryWeapon(), EXEMPT_FATIGUE_CHARS, findCombatantForActor() (+15 more)

### Community 44 - "character/attack.mjs"
Cohesion: 0.07
Nodes (42): CRITICAL_TABLES, getCriticalEffect(), publishAttackCard(), rollAttackDamages(), _executeAttackRoll(), resolveAttackHit(), buildAttackProfile(), MELEE_MODES (+34 more)

### Community 45 - "diseases.mjs"
Cohesion: 0.40
Nodes (3): DISEASE_GODS, DISEASE_LIBRARY, DISEASE_SEVERITY

### Community 46 - "common.mjs"
Cohesion: 0.14
Nodes (44): NAVIGATOR_POWER_LIBRARY, DEF_FX, VEHICLE_TRAITS, registerActorSeeders(), ARSENAL_WATCH_FILES, registerArsenalSeeder(), seedArsenalEquipment(), ICON_PACKS (+36 more)

### Community 47 - "inspSystem"
Cohesion: 0.08
Nodes (18): SYSTEM_DEFAULTS, ACTOR_MODELS, anyField(), ASPIR_LEGACY, fieldFor(), _internals, ITEM_MODELS, LooseArrayField (+10 more)

### Community 48 - "necro-hack.mjs"
Cohesion: 0.12
Nodes (22): computeRms(), createDeterministicIrData(), createDeterministicNoiseData(), MIN_BURST_DUR_SEC, mulberry32(), normalizeRms(), onePoleAlpha(), SAFE_LOOKAHEAD_SEC (+14 more)

### Community 49 - "craft.mjs"
Cohesion: 0.08
Nodes (29): applyCatalogOverlay(), applyItemPatch(), applyRawShieldPatch(), clonePatchValue(), dedupKey(), isEmptyAutomationValue(), lookupPatch(), normalizeArmorModAddProps() (+21 more)

### Community 50 - "VeilMystic"
Cohesion: 0.10
Nodes (34): ARC, ARC_LABEL, CAT_ORDER, CONDITIONS, ESSENTIAL, FACTIONS, fits(), genCargo() (+26 more)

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
Cohesion: 0.14
Nodes (22): DEMON_FORMS, DEMON_KEY_TRAITS, DEMON_WEAPON_PROPS, DP_ASCENSION, DP_FAVOR_RULES, DP_GIFT_NOTE, DP_GIFTS_COMMON, DP_GIFTS_GODS (+14 more)

### Community 55 - "demon-prince-sheet.mjs"
Cohesion: 0.18
Nodes (16): applyAttritionAndMorale(), BATTLE_ORDERS, BATTLE_TERRAINS, BATTLE_TERRAINS_MAP, FORMATION_SCALES, FORMATION_SCALES_MAP, GEAR_TIERS, GEAR_TIERS_MAP (+8 more)

### Community 56 - "inspector.mjs"
Cohesion: 0.12
Nodes (56): chipList(), colorInput(), crumbSector(), inspLabel(), inspOverview(), inspRegion(), inspRoute(), inspShip() (+48 more)

### Community 57 - "bestiary-engine.mjs"
Cohesion: 0.11
Nodes (23): applyShipIdentity(), SHIP_HULL_CATEGORIES, CHAOS_HULLS, HULL_MODEL, MODEL_FALLBACK, SHIP_MODELS, CATEGORY_BASE_SIZE, CATEGORY_ICON (+15 more)

### Community 58 - "craft-workshop.mjs"
Cohesion: 0.16
Nodes (27): baseWord(), BLOCKLIST, cap(), CH, chance(), d(), designation(), EPITHET (+19 more)

### Community 59 - "throne.mjs"
Cohesion: 0.10
Nodes (29): GOD_CLAIM_TEXT, GOD_TYRANNY, GUARD_REGIMENTS, LOYAL_MINDSETS, LOYALIST_ARCHETYPES, LOYALIST_ELITES, LOYALIST_ORIGINS, LOYALIST_PRAYERS_LIBRARY (+21 more)

### Community 60 - "init.mjs"
Cohesion: 0.22
Nodes (24): actorInstanceKey(), addEngineListEntry(), canEditActor(), CHAR_UNNATURAL_PATTERNS, computeEngineCaps(), CORE_ELITE_ENGINES, createEliteEngineHubClass(), detectStageFromActorItems() (+16 more)

### Community 61 - "gi"
Cohesion: 0.21
Nodes (21): lightOf(), myActor(), nlCulture(), nlData(), sceneState(), card(), cultureOf(), html() (+13 more)

### Community 62 - "automation/init.mjs"
Cohesion: 0.08
Nodes (61): getEngineDefsForActor(), openEliteEngineHub(), addSceneControlTools(), buildHotbarMacroSpec(), buildWrappedApiCall(), createAndAssignHotbarMacro(), CUSTOM_ACTION_SPECS, DEFAULT_ITEM_ICONS (+53 more)

### Community 63 - "shared.mjs"
Cohesion: 0.11
Nodes (3): changeInfamy(), chaosPatronMeta(), WarhammerCharacterSheet

### Community 64 - "daemon-sheet.mjs"
Cohesion: 0.11
Nodes (19): _impKey(), _impPlain(), _impTooltip(), openBuildImprovementDialog(), openContractDialog(), openEditImprovementDialog(), openSystemsOverview(), openTitheDialog() (+11 more)

### Community 65 - "character.mjs"
Cohesion: 0.10
Nodes (22): AEL_VEHICLES_RAW, AEL_VWEAPONS_RAW, applyVehicleCatalogOverlay(), _VEHICLE_LIBRARY, VEHICLE_LIBRARY, AIR, ARTY, CHAOS (+14 more)

### Community 66 - ".getData"
Cohesion: 0.16
Nodes (21): hasChargenIcon(), eliteCharParts(), displayName(), eliteCard(), eliteCost(), eliteDossier(), eliteIconKey(), eliteSigil() (+13 more)

### Community 67 - "libraries.mjs"
Cohesion: 0.19
Nodes (24): REROLL_TALENTS, calcTwoWeaponPenalty(), canQuickDraw(), checkTwoWeaponWielder(), collectTwoWeaponPairs(), computeLocalWeaponModAttack(), computeTwoWeaponAttackThreshold(), findLoadedAmmo() (+16 more)

### Community 68 - "apps/environment.mjs"
Cohesion: 0.14
Nodes (25): isActiveGM(), buildEliteTalentItems(), buildEliteTraitItems(), COMPENDIUM_TARGETS, CUSTOM_ELITES, docInEliteFolder(), docNameCandidates(), evaluateCandidateMatch() (+17 more)

### Community 69 - "ui.mjs"
Cohesion: 0.24
Nodes (19): calcMaxAP(), getTurnBudget(), isAutoCombatResolveOn(), setTurnBudget(), spendAP(), statusInfo(), canSee(), conditionChips() (+11 more)

### Community 70 - "implants.mjs"
Cohesion: 0.09
Nodes (19): BIONICS, CYBERNETICS, FX0, _IMPLANT_LIBRARY, IMPLANT_LIBRARY, IMPLANT_WEAPONS, MECH_ENERGY, MECH_FOCUS (+11 more)

### Community 71 - "ship-blueprint.mjs"
Cohesion: 0.09
Nodes (28): SHIP_PROPERTIES, SHIP_PROPERTIES_LIST, clampQuality(), effectiveWeapon(), O_GOOD, QUALITY_LABELS, QUALITY_SP, QUALITY_WEAPON_TYPES (+20 more)

### Community 72 - "psy.mjs"
Cohesion: 0.09
Nodes (17): AEL_AMMO_EXT, AEL_AMODS_EXT, AEL_GEAR_EXT, AEL_WMODS_EXT, _AMMO_LIBRARY, AMMO_LIBRARY, WT_BOLT, WT_FLAME (+9 more)

### Community 73 - "CharGenTrainingPowersMixin"
Cohesion: 0.12
Nodes (14): isAeldari(), CharGenTrainingPowersMixin, faithEffect(), groupSkillKeyOf(), nlCreationExtras(), describeTalentEntry(), displayName(), _getTalentLookup() (+6 more)

### Community 74 - "bestiary-builders.mjs"
Cohesion: 0.11
Nodes (22): refreshEnvironment(), openTarotReader(), openVeilMystic(), execSceneTeleport(), _loadNexus(), _loadSysOverview(), migrateWeaponGrips(), mountBestiaryButton() (+14 more)

### Community 75 - "constants/environment.mjs"
Cohesion: 0.29
Nodes (10): _isValidLoc(), openRigManager(), expandSlots(), fits(), isContainerRig(), itemSizeStr(), parseSize(), RIG_COMFORT_HINT (+2 more)

### Community 76 - "rig-manager.mjs"
Cohesion: 0.15
Nodes (22): armorModApForLocation(), getArmorModEffects(), getInstalledArmorMods(), POWER_ARMOR_TYPES, computePathPassives(), classifyImplant(), fieldModeEffects(), cloneFieldTier() (+14 more)

### Community 77 - "constants/veil.mjs"
Cohesion: 0.09
Nodes (21): A(), _AELDARI_ARMOR, AELDARI_ARMOR, ARMOR_ALIASES, ASP, AST_AEXO, AST_APOW, AST_TERM (+13 more)

### Community 78 - "aeldari-armor.mjs"
Cohesion: 0.17
Nodes (7): {
  CH, SK, tr, ab, wp, tal, psy, unnat, nat, fear, sizeTr
}, DARK_SIGHT, HIVE_FLEETS, INSTINCT, LIVING_AMMO, TYRANID_DEFS, tyranidEntries()

### Community 79 - "psychic-powers-library.mjs"
Cohesion: 0.15
Nodes (17): allegianceMeta(), ASSET(), DEMON_ALLEGIANCES, DEMON_ALLEGIANCES_MAP, DEMON_FORMS_MAP, DEMON_GC2, DEMON_HUE, DEMON_LOCI (+9 more)

### Community 80 - "implants.mjs"
Cohesion: 0.14
Nodes (4): ASSET(), dpGodMeta(), DP_SIGILS, WarhammerDemonPrinceSheet

### Community 81 - "steps"
Cohesion: 0.08
Nodes (25): GH_TOKEN, TAG, tag, jobs, release, name, on, push (+17 more)

### Community 82 - "ammo-library.mjs"
Cohesion: 0.11
Nodes (18): AELDARI_PSY_RAW, BIO, DISC_BY_FOLDER, DIV, dv, GOD, K, P() (+10 more)

### Community 83 - "packIndex"
Cohesion: 0.18
Nodes (7): applyOnAdd(), onAddFx(), _twinDeleting, _twinLinkByName(), _twinLookup(), TALENT_MECH, packIndex()

### Community 84 - "chargen-iconography.mjs"
Cohesion: 0.15
Nodes (19): actorEliteEntries(), calcEliteXpCost(), eliteMultiplier(), formatEliteSummary(), parseEliteBaseXp(), CH, checkToken(), EliteBecomeMixin (+11 more)

### Community 85 - "ship-hud.mjs"
Cohesion: 0.18
Nodes (31): hubResourcePill(), shipSectors(), ARC_ABBR, barColor(), isDown(), KIND_ICON, pct(), _rollInit() (+23 more)

### Community 86 - "infamy-points.mjs"
Cohesion: 0.13
Nodes (22): abilityFor(), DEAD_MIGHT_ABILITIES, deadMightContext(), infamyContext(), infOf(), levelOf(), LOYAL_DESC, LOYAL_LABEL (+14 more)

### Community 87 - "elite-archetypes.mjs"
Cohesion: 0.07
Nodes (26): EXARCH_TALENTS_EXT, PATH_BOOK_EXT, PATHS_EXT, AELDARI_TALENTS_EXT, AELDARI_ELITES, ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY (+18 more)

### Community 88 - "gi"
Cohesion: 0.27
Nodes (15): ipCard(), gi(), burnFate(), DialogV2(), divineProtection(), grantOmen(), infBase(), martyrdom() (+7 more)

### Community 89 - "infamy-points.mjs"
Cohesion: 0.12
Nodes (10): ICONS, IMPL_CAT, kindOf(), openSurgeon(), QUAL, ruName(), SurgeonWindow, SYSTEMS (+2 more)

### Community 90 - "escHtml"
Cohesion: 0.19
Nodes (16): CHARGEN_ARCHETYPE_ICONS, CHARGEN_RACE_ICONS, CHARGEN_SUBRACE_ICONS, chargenIconUrl(), ICONS, PAINTERLY_MAP, CHAOS_ICONS, cogRing() (+8 more)

### Community 91 - "tarot.mjs"
Cohesion: 0.10
Nodes (7): A, AM, DRU_CORE, DRUKHARI_BESTIARY, FX0, M, W

### Community 92 - "drukhari-armor-fields.mjs"
Cohesion: 0.29
Nodes (9): activeFieldMode(), ARMOR_FIELD_SUITS, availableFieldModes(), fieldSuitFor(), GHOST_MODES, Q_ORDER, qAtLeast(), WRAITH_MODES (+1 more)

### Community 93 - "charSectors"
Cohesion: 0.23
Nodes (16): charSectors(), clearRange(), closeAfter(), faithSector(), keepOpen(), moreSector(), ruShort(), shortName() (+8 more)

### Community 94 - "vehicle-hud.mjs"
Cohesion: 0.22
Nodes (14): hudActor(), _hudActorKey(), hudEnv(), initHUD(), refreshHUD(), scheduleHUD(), barColor(), pct() (+6 more)

### Community 95 - "actor-sheet.mjs"
Cohesion: 0.07
Nodes (32): descriptionOf(), folderLabel(), itemDisplayName(), metaOf(), openLibraryBrowser(), DISORDER_LIBRARY, FEAR_RATINGS, lookupTable() (+24 more)

### Community 96 - "forgeCatalog"
Cohesion: 0.17
Nodes (9): GOD_BAG, GODS, _overlay, rand(), refreshVeilOverlay(), VeilOverlay, WORDS, veilTotal() (+1 more)

### Community 97 - "guide.mjs"
Cohesion: 0.23
Nodes (9): md(), bookMd(), NightGuide, openNightGuide(), QUOTE, rollWarband(), SECTIONS, strip() (+1 more)

### Community 98 - "elite.mjs"
Cohesion: 0.11
Nodes (21): HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState(), traitCost(), warpCorruption(), eliteTalentNames() (+13 more)

### Community 99 - "boot/init.mjs"
Cohesion: 0.05
Nodes (64): registerAutoCombat(), AMMO_CATEGORIES, APT_STEMS, CHARACTERISTICS, IMPROVEMENT_BONUS, IMPROVEMENTS, SKILL_RANKS, BALANCE_PARRY_MOD (+56 more)

### Community 100 - "tech-powers-library.mjs"
Cohesion: 0.17
Nodes (7): HORDE_SIZE_LABELS, prepareHordeData(), calcMovement(), prepareStarSystemData(), prepareVehicleData(), RESTORE_DEFAULT_PICT, WarhammerActor

### Community 101 - "._base"
Cohesion: 0.33
Nodes (17): clawSection(), clawState(), combatId(), FRESH(), give(), givenNow(), infBonus(), ORDERS (+9 more)

### Community 102 - "abilities.mjs"
Cohesion: 0.07
Nodes (49): ASPIRATION_TABLES, aspirationById(), ASPIRATIONS, LOYAL_ASPIRATION_TABLES, condIconHTML(), CONDITION_ICONS, GEAR_NAME_ALIASES, gearNameRu() (+41 more)

### Community 103 - "rolls.mjs"
Cohesion: 0.19
Nodes (12): SKILLS_DEF, ownedTalents(), talentAttackContext(), talentDamageIn(), talentFatigueRules(), talentMentions(), talentRerolls(), talentTestMods() (+4 more)

### Community 104 - "render.mjs"
Cohesion: 0.31
Nodes (19): AUDIO_SOUNDBOARD, renderAppearanceSection(), renderAudioSection(), renderCombatSection(), renderInterfaceSection(), renderPresetStrip(), renderResetButton(), renderRulesSection() (+11 more)

### Community 105 - "WarhammerStarSystemSheet"
Cohesion: 0.20
Nodes (4): completeSystem(), ruinUpdate(), worldNames(), WarhammerStarSystemSheet

### Community 106 - "WhDialog"
Cohesion: 0.06
Nodes (27): TRUE_FAITH_BOOK_NOTES, resolveCultureFx(), navigatorHouseByKey(), navigatorMutationForRoll(), parseTechHeader(), ANI, CYB, DISC_BY_FOLDER (+19 more)

### Community 107 - "WhDialog"
Cohesion: 0.14
Nodes (11): beginTargeting(), endTargeting(), tokenAt(), getShipCrit(), normalizeClasses(), parseIconClass(), resolveDialogV2(), WhDialog (+3 more)

### Community 108 - "elite-archetypes.mjs"
Cohesion: 0.28
Nodes (14): NS, actorHasOtherPlayerOwner(), flagOf(), hasOwnerPerm(), HIT_NUM_BOUNDS, isPlainObject(), NIGHT_OP_KEYS, PROTO_KEYS (+6 more)

### Community 109 - "index.mjs"
Cohesion: 0.29
Nodes (8): SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES, hasEquippedArmor(), itemArray(), resolveAstartesKey(), resolveHitScan(), resolveProfileKey()

### Community 110 - ".getData"
Cohesion: 0.11
Nodes (15): CharGenOriginAlignMixin, AELDARI_CORSAIR_BANDS, AELDARI_WORLDS, buildBandSelectOptions(), buildWorldSelectOptions(), getBand(), getWorld(), tokenChips() (+7 more)

### Community 111 - "bestiary-portraits.mjs"
Cohesion: 0.21
Nodes (11): AMMO_CAT_ICON, DRUG_CAT_ICON, isGenericImg(), isManagedImg(), itemIconFor(), meleeFormIcon(), PSY_DISC, sorceryIcon() (+3 more)

### Community 112 - "app.mjs"
Cohesion: 0.15
Nodes (18): mountSettingsConfigBanner(), mountSettingsSidebarButton(), nowTimeStr(), openSystemSettings(), readAllValues(), registerSystemSettingsUI(), SystemSettingsMenuLauncher, VALID_SECTIONS (+10 more)

### Community 113 - "possession.mjs"
Cohesion: 0.15
Nodes (8): ASSET(), MANIFEST_TABLE, POSSESSION_GIFTS, POSSESSION_LIBRARY, POSSESSION_TALENTS, TWIN_SPIRIT_DEMONS, TWIN_SPIRIT_MAP, twinSpiritMeta()

### Community 114 - "bestiary-expanded-xenos.mjs"
Cohesion: 0.15
Nodes (7): FX0, GOD_GIFT_LIBRARY, GOD_GIFTS, MUTATION_LIBRARY, MUTATION_TABLE, MUTATIONS, subText()

### Community 116 - "bioscan.mjs"
Cohesion: 0.44
Nodes (8): _dt, WH_DICE, _whBindTray(), _whBuildTray(), _whDTFormula(), _whMountTray(), _whRenderTray(), _whRollTray()

### Community 117 - "buildImplantsSvg"
Cohesion: 0.16
Nodes (21): _getCompatibleAmmo(), _reloadWeapon(), _showAmmoSelectDialog(), _enforceSingleShieldPerNature(), _repairShield(), _rollShieldActivation(), _shieldChatMsg(), _shieldNatureIcon() (+13 more)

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

### Community 121 - "drukhari-bio.mjs"
Cohesion: 0.20
Nodes (5): _CHEMISTRY_LIBRARY, CHEMISTRY_LIBRARY, DRUKHARI_BIOIMPLANTS, DRUKHARI_CHEMISTRY, FX0

### Community 122 - "._onRender"
Cohesion: 0.40
Nodes (5): BattleHQ, loadRoster(), openBattleHQ(), saveRoster(), buildFormation()

### Community 124 - "scroll-keeper.mjs"
Cohesion: 0.32
Nodes (11): {
  CH, SK, tr: dTrait, ab: dAbility, wp: dWeapon, ff: dShield,
  unnat, nat: natArm, fear, sizeTr, psy: psyRef, dis: disRef, tal: talRef
}, DAEMON_META, daemonEntries(), daemonic(), daemonPrinceEntries(), DIMG(), DTOK(), GOD_SUB (+3 more)

### Community 125 - "PF"
Cohesion: 0.08
Nodes (33): CH(), CHARS, createBestiaryBuilders(), dis(), FX0, gun(), psy(), SK() (+25 more)

### Community 126 - "psy.mjs"
Cohesion: 0.12
Nodes (25): psyExpr(), psyValue(), resolvePsyProps(), ASTRO_DISTANCES, ASTRO_DISTORTION, ASTRO_INTERFERENCE, PSY_ACTIONS, PSY_MODES (+17 more)

### Community 127 - "techIcon"
Cohesion: 0.32
Nodes (4): TECH_ICONS, techIcon(), VEIL_ICONS, registerHandlebarsHelpers()

### Community 128 - "map-render.mjs"
Cohesion: 0.07
Nodes (85): focusSystemOnMap(), initSectorDrawer(), refreshSectorDrawer(), toggleSectorDrawer(), deleteSel(), doSearch(), editSel(), finishPolygon() (+77 more)

### Community 129 - "CharGenStateDraftMixin"
Cohesion: 0.14
Nodes (3): walksPaths(), CharGenStateDraftMixin, archAllowed()

### Community 131 - "themes.mjs"
Cohesion: 0.14
Nodes (22): applyScreenMode(), currentScreenMode(), evaluateTerminalState(), readEarlyMode(), registerScreenModeSetting(), SCREEN_MODES, setScreenMode(), syncTerminalCasing() (+14 more)

### Community 132 - "intoxication.mjs"
Cohesion: 0.18
Nodes (10): name, private, scripts, check, release, test, validate, validate:strict (+2 more)

### Community 133 - "buildImplantsSvg"
Cohesion: 0.24
Nodes (14): bodyKey(), brainGlyph(), buildImplantsSvg(), eyeGlyph(), heartGlyph(), limbsOf(), lungsGlyph(), organsOf() (+6 more)

### Community 134 - "engine.mjs"
Cohesion: 0.22
Nodes (19): engineContext(), engineMax(), engineMode(), engineOf(), engineValue(), GROUP_RANK_ADV, inferSpendFx(), LEGACY_ELITE_ALIASES (+11 more)

### Community 135 - "drukhari-factions.mjs"
Cohesion: 0.20
Nodes (9): buildDrukhariDistrictOptions(), buildDrukhariFactionOptions(), DRUKHARI_COVENS, DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, getDrukhariDistrict(), getDrukhariFaction() (+1 more)

### Community 136 - "techIcon"
Cohesion: 0.39
Nodes (7): autoRollInitiative(), initiativePlan(), isKnife(), isPistol(), registerInitiative(), vehicleOperator(), WhCombatant

### Community 137 - "vitals.mjs"
Cohesion: 0.33
Nodes (8): archetypeArt(), archetypeArtKey(), artFrame(), artUrl(), clamp(), FOCUS, IMP, NL

### Community 138 - "chat-compact.mjs"
Cohesion: 0.39
Nodes (8): ASTARTES_CORE, {
  CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, unnat, nat, fear, sizeTr
}, chaosExpandedEntries(), DARK_SIGHT, expandedGalaxyEntries(), imperialExpandedEntries(), makeRec(), wildGalaxyEntries()

### Community 139 - "legacy-sheet.mjs"
Cohesion: 0.20
Nodes (13): DEFERRED_TEMPLATES, ensureActorTabTemplate(), ensureItemPartTemplate(), ensureTemplates(), HOT_TEMPLATES, _inflight, ITEM_PART_TEMPLATES, _loaded (+5 more)

### Community 140 - "make_scan.py"
Cohesion: 0.33
Nodes (4): dilate(), flood_inside(), load(), save_mask()

### Community 141 - "talent-mechanics.mjs"
Cohesion: 0.10
Nodes (30): loyalVirtueByKey(), ATTACK_CTX_PROVIDERS, PSY_FX_PROVIDERS, ROLL_FX_PROVIDERS, SOCIAL, TEST_MOD_PROVIDERS, activePrayerOf(), _chargeQueues (+22 more)

### Community 142 - "token-variants.mjs"
Cohesion: 0.53
Nodes (8): applyVariant(), currentImg(), FP(), initTokenVariants(), showVariantManager(), showVariantPalette(), tokenVariants(), wireManager()

### Community 143 - "elite-icons.mjs"
Cohesion: 0.32
Nodes (7): ELITE_ICON_FILES, eliteEmblemKey(), eliteEmblemPath(), eliteEmblemUrl(), GOD_RULES, GROUP_RULES, NAME_RULES

### Community 144 - "drugs-body.mjs"
Cohesion: 0.09
Nodes (30): bodyDir(), buildBodyLayers(), buildBodyState(), buildEcg(), implantCatColor(), ALL_KEYS, STA_KEYS, VITAL_MAX_STAGE (+22 more)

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
Cohesion: 0.12
Nodes (27): getDeterministicNoiseOffset(), isAudioContextReady(), MIN_ATTACK_SEC, applyMotionMode(), clickNoise(), COGITATOR_CUES, CogitatorAudio, CUE_LEVEL_TRIM (+19 more)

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
Nodes (18): buildCargoTypeOptions(), cargoRarity(), crewActionsPerSR(), getCargoType(), moralePerInfluence(), schemImage(), ARC_ABBR, CRAFT_FUEL (+10 more)

### Community 154 - "CraftWorkshop"
Cohesion: 0.26
Nodes (3): CraftWorkshop, templateSuccesses(), degreesOfSuccess()

### Community 155 - "cogitator.mjs"
Cohesion: 0.14
Nodes (20): castShow(), CogCast, _consoles, createCogitator(), defaultCogitator(), linkCommand(), newPage(), pageCommands() (+12 more)

### Community 156 - "craft-workshop.mjs"
Cohesion: 0.12
Nodes (21): CAT_GROUPS, MODE_META, openCraftWorkshop(), QUALITY_SHORT, BIO_OUTCOMES, BIO_TARGET_MAP, BIO_TARGET_QUALITY, BIO_TEST_SKILLS (+13 more)

### Community 157 - "select-skin.mjs"
Cohesion: 0.24
Nodes (19): buildOptionsDOM(), closeSelectPopup(), commitOption(), COPY_VARS, ensurePopup(), findNextEnabled(), initSelectSkin(), isSkinnedSelect() (+11 more)

### Community 158 - "intoxication.mjs"
Cohesion: 0.31
Nodes (7): DETOX, excessIntox(), INTOX_TABLE, intoxEffects(), metabolismLevel(), PAIN_PER_TOXICITY, ZERO_TOXICITY_NOTE

### Community 160 - "item-sheet.mjs"
Cohesion: 0.20
Nodes (10): TORPEDO_NAV_SYSTEMS, TORPEDO_WARHEADS, wrapIxFields(), bindCombatFieldMode(), bindCombatListeners(), assembleTorpedo(), bindMetaListeners(), bindShipQualityListeners() (+2 more)

### Community 161 - "CogitatorManager"
Cohesion: 0.19
Nodes (10): CogitatorManager, cogRoot(), cogSubfolders(), ensureCogRoot(), isCog(), listCogitators(), openCogitator(), openCogitatorManager() (+2 more)

### Community 162 - "mech-slugs.mjs"
Cohesion: 0.48
Nodes (6): inferMechSlug(), itemHasMech(), MECH_SLUGS, normalizeSlug(), toTalentSlug(), _resolveTalentKeyBySlug()

### Community 163 - "wheelHtml"
Cohesion: 0.40
Nodes (6): arcPath(), pt(), rad(), wheelHtml(), getCombatantForActor(), maybeMarkDefeated()

### Community 164 - "ship-combat.mjs"
Cohesion: 0.16
Nodes (13): getTorpedoNav(), getTorpedoWarhead(), NODE_STATES, NPC_SHIP_CRITS, NPC_SHIP_ORDERS, RAM_DAMAGE, SHIP_CRIT_TABLE, SHIP_HISTORIES (+5 more)

### Community 174 - "._projectVM"
Cohesion: 0.18
Nodes (6): _crafterChoices(), _newProject(), bankFromTable(), CRAFT_GI, CRAFT_ICONS, craftIcon()

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `esc()` connect `aeldari-weapons.mjs` to `action-wheel.mjs`, `damage.mjs`, `protectorate-engine.mjs`, `esc`, `saint.mjs`, `bestiary.mjs`, `constants/ship.mjs`, `gear-grant.mjs`, `apps/chargen.mjs`, `abilities.mjs`, `core/utils.mjs`, `state-draft.mjs`, `talent-mechanics.mjs`, `library.mjs`, `auto-combat.mjs`, `damage.mjs`, `battle-hq.mjs`, `._onClick`, `CharGenApp`, `hud.mjs`, `elite-consoles.mjs`, `tracker.mjs`, `WarhammerShipSheet`, `core/utils.mjs`, `aeldari-path-engine.mjs`, `pickers.mjs`, `packDocs`, `ship-sheet.mjs`, `saint.mjs`, `ship-forge.mjs`, `apps/veil.mjs`, `character/attack.mjs`, `VeilMystic`, `name-gen.mjs`, `sector-fleet.mjs`, `gi.mjs`, `systems-overview.mjs`, `demon-prince-sheet.mjs`, `inspector.mjs`, `throne.mjs`, `init.mjs`, `gi`, `automation/init.mjs`, `daemon-sheet.mjs`, `character.mjs`, `.getData`, `libraries.mjs`, `apps/environment.mjs`, `ui.mjs`, `CharGenTrainingPowersMixin`, `psychic-powers-library.mjs`, `implants.mjs`, `chargen-iconography.mjs`, `ship-hud.mjs`, `infamy-points.mjs`, `gi`, `escHtml`, `charSectors`, `vehicle-hud.mjs`, `actor-sheet.mjs`, `guide.mjs`, `elite.mjs`, `boot/init.mjs`, `._base`, `abilities.mjs`, `rolls.mjs`, `render.mjs`, `WarhammerStarSystemSheet`, `WhDialog`, `index.mjs`, `.getData`, `WarhammerVehicleSheet`, `buildImplantsSvg`, `._onRender`, `bestiary-tyranids.mjs`, `psy.mjs`, `map-render.mjs`, `buildImplantsSvg`, `engine.mjs`, `talent-mechanics.mjs`, `drugs-body.mjs`, `CogitatorConsole`, `context.mjs`, `CraftWorkshop`, `cogitator.mjs`, `craft-workshop.mjs`, `CharGenGearDossierMixin`, `CogitatorManager`, `wheelHtml`, `CharGenEventsComboMixin`, `CharGenCharsAptitudesMixin`, `CharGenApp`?**
  _High betweenness centrality (0.432) - this node is a cross-community bridge._
- **Are the 62 inferred relationships involving `buildAutomationApi()` (e.g. with `getEngineDefsForActor()` and `getEngineState()`) actually correct?**
  _`buildAutomationApi()` has 62 INFERRED edges - model-reasoned connections that need verification._
- **Should `damage.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.14 - nodes in this community are weakly interconnected._
- **Why does `WarhammerDaemonSheet` connect `bestiary-tyranids.mjs` to `boot/init.mjs`, `shared.mjs`, `aeldari-weapons.mjs`, `psychic-powers-library.mjs`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Should `protectorate-engine.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.07445141065830721 - nodes in this community are weakly interconnected._
- **Why does `wireSectorDrawer()` connect `map-render.mjs` to `journal-import.mjs`, `aeldari-weapons.mjs`, `WarhammerStarSystemSheet`, `sector-fleet.mjs`, `inspector.mjs`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `cogitator-gen.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.11384615384615385 - nodes in this community are weakly interconnected._