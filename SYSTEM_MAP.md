# Warhammer DBC — Полная карта системы (`v0.9.15`)

> **Назначение документа:** точный навигатор по всей кодовой базе **Warhammer DBC** (Foundry VTT v13–v14) для быстрого поиска нужной механики, безопасного редактирования и контроля границ между блоками.
>
> **Снимок кодовой базы (`v0.9.15`):** `1 290` runtime `.mjs` файлов (`1 288` в `module/` — `445 908` LOC + `warhammer-dbc.mjs` и `critical-tables.mjs`), `162` шаблона `.hbs` (**0** шаблонов ≥ 300 строк), `137` CSS-файлов (сшиваются в 2 core-файла + ленивые бандлы на релизе), `28` встроенных LevelDB-компендиумов, **60** тонких фасадов с модульными блоками, `205` тестовых файлов (`1 507` тестов), `0` циклических зависимостей, `0` битых импортов, `0` XSS-точек.

---

## 1. Быстрый поиск: «Хочу изменить X → открывай файл Y»

| Задача / Механика | Куда идти (точные файлы) |
|---|---|
| **Точка входа системы и порядок загрузки** | `warhammer-dbc.mjs`, `module/boot/init.mjs`, `module/boot/ui.mjs` |
| **Схема данных Actor/Item (поля по умолчанию, миграции v13/v14)** | `module/data/defaults.mjs`, `module/data/models.mjs` |
| **Классы документов (`_preCreate`, `_preUpdate`, расовые замки, рейтинг черт)** | `module/documents/actor.mjs`, `module/documents/item.mjs` |
| **Расчёт характеристик, бонусов, Ран, Судьбы, брони, веса, скорости персонажа** | `module/data/derived/character/` (`index`, `modifiers`, `characteristics`, `psyker-pass2`, `resources`, `armor-stats`, `armor-absorption`, `skills-and-xp`, `encumbrance-movement`) |
| **Расчёт производных статов техники / корабля / орды / звёздной системы** | `module/data/derived/vehicle/` (`index`, `crew-operate`, `traits-effects`), `module/data/derived/ship.mjs`, `module/data/derived/horde.mjs`, `module/data/derived/star-system.mjs` |
| **Броски d100, степени успеха/провала, Неестественные характеристики** | `module/helpers/rolls.mjs` (`evalTest`, `signedDeg`), `module/helpers/fatigue.mjs` |
| **Атака оружием (диалог, профиль, модификаторы, бросок попадания/урона, карточка)** | `module/combat/attack/` (`profile`, `hit-roll`, `damage-roll`, `card-builder`), `module/sheets/character/attack-{calc,dialog-view,dialog-wire,execute}.mjs` |
| **Нанесение урона, щиты, поглощение, крит-таблицы, Орда, GM-релей урона** | `module/combat/damage/` (`shield-roll`, `absorption`, `apply-character`, `apply-horde`, `relay`, `dialog`), `module/constants/critical-tables.mjs`, `module/combat/crit-fx.mjs` |
| **Свойства оружия (94 свойства), модификации оружия/брони, боеприпасы** | `module/constants/weapon-properties.mjs`, `module/combat/weapon-properties.mjs`, `module/combat/weapon-mods.mjs`, `module/combat/armor-mods.mjs`, `module/combat/hand-shield.mjs` |
| **Эффекты свойств оружия в чате (Haywire, Distortion, Monofilament, Vibro)** | `module/constants/weapon-prop-tables.mjs`, `module/hooks/weapon-prop-effects.mjs`, `module/helpers/socket-auth/validate-wprop.mjs` |
| **Уклонение / Парирование, пул реакций, авто-бой (Auto-Combat)** | `module/combat/defense.mjs`, `module/combat/auto-combat/` (`budget`, `defeated`, `resolution`, `quick-attack`, `hooks`), `module/automation/combat/reactions/` (`capacity`, `spend-math`, `state-sync`, `defense-score`) |
| **Инициатива и эффекты начала/конца хода (огонь, кровь, реген, бессмертие, upkeep)** | `module/combat/initiative.mjs`, `module/combat/turn-effects.mjs`, `module/automation/combat/turn/` (`regeneration`, `immunities`, `undying`, `hooks`) |
| **Аблативная броня и кнопка «Отменить урон» (Undo)** | `module/automation/combat/ablative/` (`layers`, `snapshots`, `hooks`, `interception`), регистрация consumer в `module/combat/damage/apply-character.mjs` |
| **Псайкана: конструктор, формулы, превью, каст, Феномены/Угрозы Варпа, AE** | `module/constants/psy-formula.mjs`, `module/constants/psy-constructor.mjs`, `module/constants/psy-effects-compiler.mjs`, `module/helpers/psy-preview.mjs`, `module/combat/psy/` (`evaluate`, `duration`, `active-effect`, `ui-chips`, `apply`, `relay`, `providers`), `module/sheets/character/psy-{rules,dialog,execute,execute-phenomena,execute-card}.mjs`, `module/sheets/item/psy-constructor-{context,listeners}.mjs` |
| **Техночудеса: конструктор, Железо, формулы, превью, каст, Доктрины/Процессы** | `module/constants/tech-constructor.mjs`, `module/constants/tech-header.mjs`, `module/constants/tech-effects-compiler.mjs`, `module/constants/tech-curated-overrides.mjs`, `module/helpers/tech-iron.mjs`, `module/helpers/tech-preview.mjs`, `module/combat/tech-effects.mjs`, `module/sheets/character/tech-{rules,dialog,execute}.mjs`, `module/sheets/item/tech-constructor-{context,listeners}.mjs` |
| **Ожёг Души (Soul Burn) и поглощение Очками Боли Друкхари** | `module/combat/soul-burn.mjs`, `module/hooks/soul-burn.mjs`, `module/helpers/socket-auth/validate-soul-burn.mjs` |
| **Парный бой (Two-Weapon) и Кнопки чата (перебросы, страх, пси-защита, контратака)** | `module/automation/combat/two-weapon/` (`classifiers`, `rules`, `dialog`), `module/automation/combat/chat-actions/` (`card-parser`, `rerolls`, `psy-defense`, `fear`, `counter-attack`, `inject`) |
| **Бой на технике (вираж, таран, попадания, ремонт, стрельба) и лист техники** | `module/combat/vehicle/` (`swerve`, `terrain`, `ram`, `damage`, `fire`, `repair`), `module/sheets/vehicle-sheet.mjs`, `module/sheets/vehicle/*`, `module/apps/vehicle-hud.mjs` |
| **Космический бой, Книга Пустоты (ред. 22.12.2026), корабли, верфь, ангар МЛА, трюм, бортовой журнал и эскадры** | `module/sheets/ship-sheet.mjs`, `module/sheets/ship/*` (`void-console.mjs`, `apothecarion*.mjs`, `drop-assault.mjs`, `damage-control.mjs`), `module/apps/ship-hud.mjs`, `module/constants/ship-*.mjs`, `module/constants/void-*.mjs`, `module/seed/libraries/void-*.mjs` |
| **Отряды и приказы Командования (Command Console)** | `module/combat/command/` (`schema`, `relay`, `store`, `rolls`, `actions`, `morale-talents`, `turn-hook`), `module/apps/command-console.mjs`, `module/apps/command/{context,wire}.mjs` |
| **Активные Эффекты (AE) автоматизации и производный снимок `system.wda`** | `module/automation/core/derived/` (`ability-index`, `snapshot-schema`, `snapshot`, `propagation`, `frenzy`, `movement-ablative`), `module/automation/core/derived/ae/` (`modes-collect`, `key-classifier`, `appliers-stats`, `appliers-combat`) |
| **Элитные архетипы (152 элитки), панель элиток в листе и Хаб Движков** | `module/elite/` (`registry`, `loyal*`, `chaos*`, `xenos*`, `wych*`, `succubus*`, `beast-*`, `blades`, `contest*`, `passive-rules`, `reversal`), `module/constants/elite-archetypes.mjs`, `module/constants/elites/*`, `module/automation/apps/elite-hub/*`, `module/automation/rules/elite/*`, `module/sheets/character/elite-{become,requirements}.mjs` |
| **Импланты, Био-Скан, Хирургеон и Автоматизация Оружия/Брони/Психоматриц** | `module/implants/{boot,test-mods}.mjs`, `module/weapons/{boot,aeldari-drukhari,core-factions}.mjs`, `module/combat/psy-matrices.mjs`, `module/constants/{implants,implant-mechanics,body-map,drukhari-armor-fields}.mjs`, `module/sheets/bioscan.mjs`, `module/apps/surgeon.mjs` |
| **Механикум и Когитатор Сервиторов (12 моделей, 58 программ, пластины, сервиторизация)** | `module/mechanicum/` (`boot`, `servitor-{bases,choices,choices-operator,engine,engine-items,passives,program,surgery,task,ui}`), `module/constants/mechanicum-*.mjs`, `SERVITOR_COGITATOR.md` |
| **Тактические регионы v14, Погода, Языки чата и PDF/Импорт статблоков** | `module/regions/tactical-regions.mjs`, `module/weather/{boot,renderer,shelter-behavior}.mjs`, `module/chat/languages-*.mjs`, `module/apps/character-pdf-*.mjs`, `module/apps/actor-pdf-sheets.mjs`, `module/apps/statblock-importer.mjs` |
| **Миньоны / Спутники (связывание, общая инициатива, UI в окне и в листе «Бой → Свита»)** | `module/automation/apps/minions/` (`links`, `rules`, `initiative`, `conditions-ui`, `templates`, `view`), `module/sheets/actor/context-minions.mjs`, `module/sheets/character/listeners/minions.mjs`, `templates/actor/parts/combat-minions.hbs` |
| **Лоялисты (Throne of the Damned: движки, Чудеса Веры, Святые, Порча)** | `module/constants/loyalist-affiliations.mjs`, `module/constants/loyalist-engines/*`, `module/loyalists/` (`throne`, `engine`, `engines`, `faith`, `fate`, `saint`, `corruption`, `boot`), `module/deathcult/boot.mjs` |
| **Повелители Ночи (Liber Noctis: террор, вкладка, виджет, элитные консоли, некро-взлом)** | `module/constants/nightlords-{chargen,data,elites,library}.mjs`, `module/nightlords/` (`core`, `boot`, `tab`, `tab-render`, `tab-actions`, `widget`, `elite-consoles`, `necro-hack`, `library`, `elites`, `chargen`) |
| **Аэльдари (5 ветвей, Пути Асуриана, Очки Боли, Гемонкулы, каталог)** | `module/constants/aeldari-*.mjs`, `module/constants/drukhari-*.mjs`, `module/constants/haemonculus*.mjs`, `module/sheets/character/listeners/paths.mjs`, `module/apps/chargen/step-aeldari-origin.mjs` |
| **Мастер создания персонажа (CharGen)** | `module/apps/chargen.mjs`, `module/apps/chargen/*` (`30` модулей) |
| **Карта Сектора, 3D-оррерий, Конструктор планет, Паутина, Комморраг и 3D-мастерская районов** | `module/apps/sector-drawer.mjs`, `module/apps/sector/` (`220` файлов: `atlas-*`, `map-*`, `editor-*`, `planet-*`, `system3d/*`, `webgl/*`, `overlay2d/*`, `webway/{workshop/*,diorama/*,controller/*,commorragh/*,webgl/*,inspector/*,canvas/*,overlay/*}`), `module/apps/protectorate/*`, `module/apps/campaign/*`, `PLANET_STUDIO.md`, `COMMORRAGH.md`, `COMMORRAGH-DISTRICTS.md` |
| **GM-Консоль, Взлом Ноосферы, Доска связей/расследований, Биржа и Межсессионка** | `module/apps/gm-console/*`, `module/apps/hacking/*`, `module/apps/relations/*`, `module/apps/trade/*`, `module/apps/downtime/*`, `module/apps/session-recap.mjs`, `module/apps/world-setup-wizard.mjs`, `module/apps/homebrew-studio.mjs` |
| **Завеса, Ритуалы, Варп-Навигация, Императорское Таро, Осквернение оружия** | `module/helpers/veil-state.mjs`, `module/apps/veil/` (`state`, `app`, `rituals`, `warp-journey`, `tarot`, `defile`), `module/apps/veil-overlay.mjs` |
| **Когитатор-терминалы (журналы, взлом, трансляция, аудио, скрин-режимы)** | `module/apps/cogitator/` (`model`, `render-text`, `manager`, `console`, `authoring`, `hack`, `effects`, `cast`, `generator`), `module/ui/cogitator-audio.mjs`, `module/ui/cogitator-terminal.mjs` |
| **Боевой HUD, Радиальное колесо действий, Верхне-левая панель сцены («ВЫ ЗДЕСЬ» / «ТЕХ. ИНФА»), Сцена-Нексус, Бестиарий, Крафт, Battle HQ** | `module/apps/hud/*`, `module/apps/action-wheel/*`, `module/apps/scene-dock.mjs`, `module/apps/nexus/*`, `module/apps/bestiary/*`, `module/apps/craft/*`, `module/apps/battle-hq.mjs`, `module/apps/environment.mjs` |
| **Лист персонажа / Демона / Демон-Принца / Звёздной системы / Предмета** | `module/sheets/actor-sheet.mjs`, `module/sheets/actor/*`, `module/sheets/character/*`, `module/sheets/demon-prince/*`, `module/sheets/star-system/*`, `module/sheets/item-sheet.mjs`, `module/sheets/item/*`, `module/sheets/v2/*` |
| **Окно настроек системы и Хоумрулы** | `module/apps/settings/` (`schema-sections`, `schema-items-client`, `schema-items-world`, `schema-logic`, `render-controls`, `render-sections`, `render`, `wire`, `actions-world`, `app`), `module/helpers/houserules.mjs` |
| **Сидеры компендиумов, раскладка по книгам и авто-синхронизация мира** | `module/seed/runner.mjs`, `module/seed/organize.mjs`, `module/seed/libraries/*`, `module/seed/world-sync/*`, `module/seed/talent-apt-fix.mjs` |
| **Хуки и переработка карточек чата (Imperial Vox-Log, кнопки карт, Судьба, свойства оружия)** | `module/hooks.mjs`, `module/hooks/` (`dataset`, `chat-resolution`, `chat-abilities`, `chat-vehicle-ship`, `weapon-prop-effects`, `soul-burn`, `fate-menu`, `document-lifecycle`), `module/helpers/chat-compact.mjs`, `module/helpers/chat-enhance.mjs`, `styles/cog/cog-chat-vox.css` |
| **UI-темы, кастомный скин `<select>`, звуки, загрузчик шаблонов** | `module/ui/` (`themes`, `select-skin`, `select-skin-theme`, `select-skin-popup`, `sfx`, `cogitator-audio`, `cogitator-terminal`), `module/helpers/template-loader.mjs`, `styles/` |
| **Безопасность сокет-релеев (GM-авторизация, валидация, анти-эксплойт)** | `module/helpers/socket-auth/` (`relay`, `sanitize`, `permissions`, `validate-damage`, `validate-resolution`, `validate-night`, `validate-psy`, `validate-soul-burn`, `validate-wprop`) |

---

## 2. Архитектура 7 слоёв (строгий однонаправленный DAG)

```mermaid
flowchart TB
  L1["Уровень 1 · module/constants/ (230 файлов, 124k LOC)\nЧистые каталоги (12 книг, 152 элитки, Книга Пустоты, Комморра, сервиторы)"]
  L2["Уровень 2 · module/helpers/ (88 файлов, 19.9k LOC)\nУтилиты, rolls, html/XSS, fatigue, vision, veil-state, tech-iron, socket-auth/* (11)"]
  L3["Уровень 3 · data/ (30) · documents/ (2) · regions/ (1)\nTypeDataModel (v13/v14), defaults, derived/*, WarhammerActor/Item, 4 RegionBehavior"]
  L4["Уровень 4 · combat/ (70) · elite/ (47) · mechanicum/ (11) · implants/ (2) · weapons/ (3) · loyalists/ (16) · nightlords/ (14) · chat/ (7) · weather/ (3) · deathcult/ (1)\nБоевое ядро, движок 152 элиток, Когитатор сервиторов, импланты/оружие, фракции, погода и языки чата"]
  L5["Уровень 5 · module/automation/ (74 файла, 18.4k LOC)\nAE-процессор (wda), аблатив/Undo, реакции, ход, 2-оружия, чат-действия, элитки, миньоны"]
  L6["Уровень 6 · ui/ (13) · sheets/ (158, 49.7k LOC) · apps/ (466, 165.7k LOC)\nТемы/звук/select-skin, ApplicationV2 листы, Сектор/Паутина/Комморра (220), Планеты, GM-консоль, Биржа, Хакинг, Связи, PDF"]
  L7["Уровень 7 · hooks/ (8) · seed/ (34) · boot/ (8) · migrations/ (1)\nЧат- и документ-хуки, GM-сидеры 28 паков, world-sync/*, оркестрация init/setup/ready"]

  L7 --> L6
  L7 --> L5
  L7 --> L4
  L6 --> L5
  L6 --> L4
  L6 --> L3
  L5 --> L4
  L5 --> L3
  L4 --> L3
  L4 --> L2
  L3 --> L2
  L3 --> L1
  L2 --> L1
```

### Жёстко запрещённые границы (проверяются автотестом `tests/architecture-and-hardening.test.mjs`)

| Слой-источник | Запрещённые цели | Как решена связь |
|---|---|---|
| `constants` | `combat`, `automation`, `nightlords`, `apps`, `sheets`, `boot`, `seed` | Чистые `constants/psy-formula.mjs`, `constants/nightlords-{chargen,elites,library}.mjs`, `constants/loyalist-affiliations.mjs` |
| `helpers` | `apps`, `sheets`, `boot`, `seed` | Хуки `Hooks.callAll(...)` и `registerDomWrapper()` в `helpers/dialog.mjs` |
| `combat` | `sheets`, `apps`, `boot`, `seed`, `root` | `registerAblativeDamageConsumer()`, `helpers/fatigue.mjs`, `helpers/veil-state.mjs`, `constants/critical-tables.mjs` |
| `loyalists` | `automation`, `apps`, `sheets` | `helpers/fatigue.mjs`, `helpers/vision.mjs`, `loyalists/shared.mjs` |
| `nightlords` | `automation` | `helpers/fatigue.mjs`, `helpers/vision.mjs` |
| `ui` | `apps`, `sheets` | `registerThemeMenuOpener()` |
| `sheets` | `hooks`, `seed` | `combat/soul-burn.mjs`, `constants/books.mjs`, `game.warhammerDBC.syncActor` |
| `apps` | `boot`, `seed` | `helpers/ship-identity.mjs`, сервис `game.warhammerDBC.seed` |
| `seed` | `sheets` | `helpers/talent-utils.mjs` (`talentGroupOf`, `cultFxOf`) |

---

## 3. Потоки данных в рантайме (Boot, Derived, Бой и GM-релей)

```mermaid
flowchart LR
  Boot["warhammer-dbc.mjs\nHooks: init -> setup -> ready"] --> Models["registerDataModels()\n34 TypeDataModel (v13/v14)"]
  Boot --> Templates["preloadTemplates()\n14 HOT + ленивые DEFERRED"]
  Boot --> Services["game.warhammerDBC\nseed / syncActor / automation"]

  Doc["WarhammerActor#prepareDerivedData()"] --> Pass1["Derived Character Pass 1\ncharacteristics + modifiers + armor"]
  Pass1 --> Wda["Automation AE Processor\nsystem.wda + ablative + reactions"]
  Wda --> Pass2["Derived Character Pass 2\npsyker + tech miracles + resources + speed"]

  Player["Игрок нажимает кнопку\n(Урон / Пси / Ожёг / Свойство / Ночь)"] --> Guard["Если не владелец цели:\nSocket emit -> Active GM"]
  Guard --> Auth["socket-auth/validate-*.mjs\nresolveAuthorizedScene + permissions + sanitize"]
  Auth --> Apply["GM применяет мутацию\n(ablativeConsumer -> atomic Undo -> actor.update)"]
```

---

## 4. Реестр модульных фасадов (60 проверенных) и ключевых блоков

### Уровни 1–3: `constants/`, `helpers/`, `data/`
| Фасад | Строк | Внутренние блоки |
|---|---:|---|
| `module/helpers/socket-auth.mjs` | ≤ 60 | `socket-auth/{relay,sanitize,permissions,validate-damage,validate-resolution,validate-night,validate-psy,validate-soul-burn,validate-wprop}.mjs` |
| `module/data/derived/character.mjs` | ≤ 60 | `character/{index,predicates,context,modifiers,armor-stats,characteristics,psyker-pass2,resources,armor-absorption,skills-and-xp,encumbrance-movement}.mjs` |
| `module/data/derived/vehicle.mjs` | 5 | `vehicle/{crew-operate,traits-effects,index}.mjs` |

### Уровень 4: `combat/`, `loyalists/`, `nightlords/`
| Фасад | Строк | Внутренние блоки |
|---|---:|---|
| `module/combat/attack.mjs` | ≤ 100 | `attack/{profile,hit-roll,damage-roll,card-builder}.mjs` |
| `module/combat/damage.mjs` | ≤ 120 | `damage/{shield-roll,absorption,apply-character,apply-horde,relay,dialog}.mjs` |
| `module/combat/psy-effects.mjs` | ≤ 100 | `psy/{evaluate,duration,active-effect,ui-chips,apply,relay,providers}.mjs` |
| `module/combat/tech-effects.mjs` | ≤ 100 | Использует `constants/tech-*`, `helpers/tech-*`, `combat/psy/*` |
| `module/combat/command.mjs` | ≤ 100 | `command/{schema,relay,store,rolls,actions,morale-talents,turn-hook}.mjs` |
| `module/combat/auto-combat.mjs` | ≤ 80 | `auto-combat/{budget,defeated,resolution,quick-attack,hooks}.mjs` |
| `module/combat/vehicle.mjs` | ≤ 80 | `vehicle/{swerve,terrain,ram,damage,fire,repair}.mjs` |
| `module/loyalists/engines.mjs` | ≤ 20 | `constants/loyalist-engines/{astartes-custodes,ecclesiarchy-sororitas,inquisition-rogue-traders,psykers-silence,mechanicus,assassins,arbites-guard,index}.mjs` |
| `module/nightlords/tab.mjs` | 173 | `nightlords/{tab-render,tab-actions}.mjs` |

### Уровень 5: `automation/`
| Фасад | Строк | Внутренние блоки |
|---|---:|---|
| `module/automation/core/derived-effects.mjs` | ≤ 130 | `core/{actor-access,rules-math}.mjs`, `core/derived/{ability-index,snapshot-schema,snapshot,propagation,ae-processor,frenzy,movement-ablative}.mjs` |
| `module/automation/core/derived/ae-processor.mjs` | 99 | `ae/{modes-collect,key-classifier,appliers-stats,appliers-combat}.mjs` |
| `module/automation/combat/ablative-undo.mjs` | ≤ 70 | `ablative/{layers,snapshots,interception,hooks}.mjs` |
| `module/automation/combat/reaction-tracker.mjs` | ≤ 60 | `reactions/{pool,capacity,spend-math,state-sync,fatigue,defense-score}.mjs` |
| `module/automation/combat/reactions/pool.mjs` | 28 | `reactions/{capacity,spend-math,state-sync}.mjs` |
| `module/automation/combat/turn-automation.mjs` | ≤ 60 | `turn/{regeneration,immunities,undying,hooks}.mjs` |
| `module/automation/combat/two-weapon.mjs` | ≤ 50 | `two-weapon/{classifiers,rules,dialog}.mjs` |
| `module/automation/combat/chat-actions.mjs` | ≤ 100 | `chat-actions/{card-parser,rerolls,psy-defense,fear,counter-attack,inject}.mjs` |
| `module/automation/apps/elite-engine-hub.mjs` | ≤ 60 | `elite-hub/{definitions,defs-core,defs-expansions,state,actions,view}.mjs` |
| `module/automation/apps/elite-hub/definitions.mjs` | 57 | `elite-hub/{defs-core,defs-expansions}.mjs` |
| `module/automation/apps/minion-manager.mjs` | ≤ 60 | `minions/{links,rules,initiative,conditions-ui,templates,view}.mjs` |
| `module/automation/apps/hotbar-macros.mjs` | ≤ 50 | `hotbar/{spec-builder,executors,hooks}.mjs` |
| `module/automation/rules/elite-gear.mjs` | ≤ 50 | `rules/elite/{zagonshchik,compendium-seed,gear-parser,gear-grant}.mjs` |
| `module/automation/rules/talent-pack.mjs` | ≤ 40 | `rules/talents/{extra-mech,helpers,providers}.mjs` |

### Уровень 6: `sheets/`, `apps/`, `ui/`
| Фасад | Строк | Внутренние блоки |
|---|---:|---|
| `module/sheets/actor-sheet.mjs` | 500 | `actor/{lazy-tabs,context-origin-factions,context-vitals-sensors,infamy-controller}.mjs`, `character/listeners/active-buffs.mjs` |
| `module/sheets/sheet-helpers.mjs` | ≤ 120 | `helpers/{conditions,skills,combat-gear,drugs-body,abilities,powers,active-buffs}.mjs` |
| `module/sheets/character/psy.mjs` | ≤ 60 | `psy-{rules,dialog,execute,execute-phenomena,execute-card}.mjs` |
| `module/sheets/character/tech.mjs` | ≤ 50 | `tech-{rules,dialog,execute}.mjs` |
| `module/sheets/character/attack.mjs` | ≤ 80 | `attack-{calc,dialog-view,dialog-wire,execute}.mjs` |
| `module/sheets/character/pickers.mjs` | ≤ 50 | `grant-lists.mjs`, `picker-{abilities,gear}.mjs` |
| `module/sheets/character/creation.mjs` | ≤ 100 | `creation/{apply-actor-state,apply-origins,apply-grants,gear-rules,race-legion,powers,gear-grant,skills-grant}.mjs` |
| `module/sheets/character/listeners/advance.mjs` | 20 | `listeners/{advance-chars,advance-skills,advance-meta}.mjs` |
| `module/sheets/item-sheet.mjs` | ≤ 140 | `item/{context-combat,context-ship-space,context-character,header-chrome,listeners-combat,listeners-meta,psy-constructor*,tech-constructor*}.mjs` |
| `module/sheets/item/psy-constructor.mjs` | ≤ 60 | `item/psy-constructor-{context,listeners}.mjs`, `constants/psy-constructor.mjs`, `helpers/psy-preview.mjs` |
| `module/sheets/item/tech-constructor.mjs` | ≤ 50 | `item/tech-constructor-{context,listeners}.mjs`, `constants/tech-constructor.mjs`, `helpers/tech-preview.mjs` |
| `module/sheets/ship-sheet.mjs` | ≤ 160 | `ship/{constants,context,officers-drop,shipyard,weapons-fire,hangar-craft,actions-combat,crew-cargo-defile}.mjs` |
| `module/sheets/vehicle-sheet.mjs` | ≤ 140 | `vehicle/{context,context-weapons,context-crew-rules,listeners,listeners-rules,actions}.mjs` |
| `module/sheets/star-system-sheet.mjs` | 236 | `star-system/{context-orbit,colony-dialog,generator-dialog}.mjs` |
| `module/sheets/demon-prince-sheet.mjs` | 232 | `demon-prince/{gifts,ascension}.mjs` |
| `module/sheets/v2/legacy-sheet.mjs` | 407 | `v2/{cog-chrome,legacy-tabs,dom-compat,legacy-app}.mjs` |
| `module/apps/veil.mjs` | ≤ 40 | `veil/{state,tarot,defile,warp-journey,rituals,app}.mjs` |
| `module/apps/cogitator.mjs` | ≤ 30 | `cogitator/{model,render-text,manager,console,authoring,hack,effects,cast,generator}.mjs` |
| `module/apps/action-wheel.mjs` | ≤ 30 | `action-wheel/{sectors-char,sectors-units,canvas-overlays,view,controller}.mjs` |
| `module/apps/protectorate-{engine,ui}.mjs` | ≤ 70 | `protectorate/{state,supply,snapshot,cycle-math,store,actions,planet-menu,view-columns,view-tabs,dialogs,controller}.mjs` |
| `module/apps/hud.mjs` | ≤ 30 | `hud/{model,view-data,wire,lifecycle}.mjs` |
| `module/apps/chargen.mjs` | ≤ 240 | `chargen/{constants,visuals,state-draft,choice-helpers,draft-storage,randomizer,step-origin,step-align-loyalist,step-homeworld,step-aeldari-origin,step-chars,step-aptitudes,step-faith,step-training,step-powers,step-aspirations,step-gear-dossier,pick-helpers,events-*,combo-widget,commit}.mjs` |
| `module/apps/sector-drawer.mjs` | ≤ 220 | `sector/{atlas-geometry,atlas-envelope,atlas-transform,atlas-store,map-backdrop,map-camera,map-chrome,map-svg,map-render,editor-dialogs,editor-map-actions,editor-panel-wire,editor-canvas-pointer,editor-wire,inspector,protectorate-tab,system-look,system-layout,system-render,preset-silence-reach,twilight-hook-npcs}.mjs` |
| `module/apps/systems-overview.mjs` | 31 | Редирект в `sector-drawer.mjs` + реэкспорт `protectorate/planet-menu.mjs` (мёртвый класс удалён) |
| `module/apps/bestiary.mjs` | 5 | `bestiary/{state,view-catalog,view-generator,app}.mjs` |
| `module/apps/scene-nexus.mjs` | 6 | `nexus/{teleport,context,app}.mjs` |
| `module/apps/command-console.mjs` | 92 | `command/{context,wire}.mjs` |
| `module/apps/craft-workshop.mjs` | 359 | `craft/{bio-vm,project-vm}.mjs` |
| `module/apps/system-settings.mjs` | ≤ 30 | `settings/{schema,schema-sections,schema-items-client,schema-items-world,schema-logic,render,render-controls,render-sections,wire,actions-world,app}.mjs` |
| `module/ui/select-skin.mjs` | 213 | `ui/{select-skin-theme,select-skin-popup}.mjs` |

### Уровень 7: `hooks/`, `seed/`, `boot/`
| Фасад | Строк | Внутренние блоки |
|---|---:|---|
| `module/hooks.mjs` | 40 | `hooks/{dataset,chat-resolution,chat-abilities,chat-vehicle-ship,weapon-prop-effects,soul-burn,fate-menu,document-lifecycle}.mjs` |
| `module/seed/libraries.mjs` | ≤ 60 | `libraries/{common,sync-keys,diff-helpers,pack-ops,pack-seeder,fill-mod-library,items-core,arsenal-equipment,arsenal-powers,actors,elites,aeldari,imperial,houserules,nightlords-implants}.mjs` |
| `module/seed/world-sync.mjs` | ≤ 40 | `world-sync/{config,utils,catalog,match-diff,plan,runner}.mjs` |

---

## 5. Карта безопасности GM-релеев (`socket-auth`)

Все сетевые операции от имени не-ГМ игроков проходят через `module/helpers/socket-auth/`:

| Операция | Релей-обработчик | Валидатор | Ключевые проверки |
|---|---|---|---|
| **Нанесение урона** (`whApplyDamage`) | `module/combat/damage/relay.mjs` | `validate-damage.mjs` | `resolveAuthorizedScene(tokenDoc, req)`, лимиты урона/пробития, санитизация `weaponProps`/`distortionRating`, `ChatMessage` proof |
| **Запись исхода атаки** (`whResolution`) | `module/combat/auto-combat/hooks.mjs` | `validate-resolution.mjs` | Проверка `messageId`, сцены, владельца защитника, whitelist полей |
| **Пси / Техно эффекты** (`whPsyApply`) | `module/combat/psy/relay.mjs` | `validate-psy.mjs` | Дедупликация целей, `resolveAuthorizedScene`, запрет подмены PC-владельца, `isGM \|\| validMsg` для Завесы, whitelist `SPECIAL_TAG_KEYS`, санитизация `testMods` |
| **Ожёг Души** (`whSoulBurn`) | `module/hooks/soul-burn.mjs` | `validate-soul-burn.mjs` | `resolveAuthorizedScene`, наличие реальной карточки атаки/психосилы, кламп урона, GM-аудит шёпотом |
| **Эффекты свойств оружия** (`whWeaponPropEffect`) | `module/hooks/weapon-prop-effects.mjs` | `validate-wprop.mjs` | `resolveAuthorizedScene`, whitelist эффектов (`haywire`/`distortion`/`monofilament`/`vibro`), валидация формулы `Roll.validate` |
| **Ночной террор (Liber Noctis)** (`whNightOp`) | `module/nightlords/boot.mjs` | `validate-night.mjs` | `Number.isFinite` для `terror`/`shift`/`round`, права сцены/актёра |
| **Отряды Командования** (`whCommandActorOp`) | `module/combat/command/relay.mjs` | `command/relay.mjs` | `isSquadLeaderActor` по строгому UUID, запрет добавления врагов/чужих NPC без прав |
| **Ноосферный взлом и кибер-статусы** | `module/apps/hacking/*`, `module/helpers/noosphere-hacking.mjs` | `validate-hack.mjs`, `validate-cyber.mjs` | Проверка сессии/участников, прав на цель и валидация кибер-эффектов |

---

## 6. Шаблоны (`.hbs`) и стили (`.css`)

### Шаблоны (`templates/` — 162 файла: `actor/` 58, `apps/` 57, `item/` 47; 0 файлов ≥ 300 строк)
- **Горячий кеш (`HOT_TEMPLATES` = 15 файлов, ≤ 15)** в `module/helpers/template-loader.mjs` — грузится на `init` для мгновенного открытия базовых окон (включая `stats-buffs-strip.hbs` и `apps/hud.hbs`).
- **Ленивые партиалы (`DEFERRED_TEMPLATES`)** — догружаются по требованию через `ensureActorTabTemplate`, `ensureShipTemplates`, `ensureVehicleTemplates`, `ensureItemPartTemplates`, `ensureTemplates` (редкие вкладки, включая `tab-cogitator.hbs` и `elite-panel.hbs`, корабли, техника, предметы и приложения).

### Стили (`styles/` — 137 файлов: `cog/` 65, `ui/` 30, `sheets/` 25, `themes/` 8, `base/` 2, root 7)
- `styles/warhammer-dbc.css` — корневой манифест `@import` для слоёв `themes/`, `base/`, `sheets/`, `ui/`, `cog/`.
- `styles/automation.css` — автономные стили встроенного движка автоматизации.
- На релизе `tools/build-release.mjs` сшивает и минифицирует CSS в 2 core-файла + ленивые бандлы (включая темы и Картограф/Паутину/Комморру) с вырезкой неиспользуемых токенов.

---

## 7. Компендиумы (`packs/`, 28 шт.) и автообновление мира

| Папка компендиумов | Паки (`system.json`) | Сидер (`module/seed/libraries/`) |
|---|---|---|
| **Арсенал** | `weapons`, `ammunition`, `armor`, `shields`, `armour-systems`, `armor-mods`, `weapon-mods`, `gear`, `tools`, `chemistry`, `implants` | `arsenal-equipment.mjs`, `items-core.mjs`, `aeldari.mjs`, `imperial.mjs`, `nightlords-implants.mjs`, `mods-talents.mjs` |
| **Продвижение** | `traits`, `talents` | `items-core.mjs`, `elites.mjs`, `aeldari.mjs`, `imperial.mjs`, `mods-talents.mjs` |
| **Псайкана и Мистика** | `psychic-powers`, `tech-powers`, `navigator-powers` | `arsenal-powers.mjs` |
| **Порча и Хаос** | `diseases`, `mutations` | `items-core.mjs`, `houserules.mjs` |
| **Корабли и техника** | `ship-components`, `vehicle-equipment`, `vehicle-traits`, `vehicle-weapons`, `vehicles`, `small-craft` | `arsenal-equipment.mjs`, `actors.mjs`, `aeldari.mjs`, `houserules.mjs` |
| **Книга Пустоты** | `void-reference` (JournalEntry), `void-tables` (RollTable), `void-adversaries` (Actor) | `void-rules-data.mjs`, `void-edition.mjs`, `void-adversaries.mjs`, `void-beasts.mjs`, `void-ork-upgrades.mjs` |
| **Другое** | `bestiary` | `actors.mjs` |

- Сервис в рантайме: `game.warhammerDBC.seed` (`getStatus`, `runSeed`, `organizeLibraries`, `syncWorldActors`, `syncActorFromLibraries`).
- При старте новой версии активный ГМ запускает `runStartupSync()` (`module/seed/runner.mjs`), который выборочно обновляет компендиумы (пропуская неизменённые по ETag), раскладывает папки книг и неразрушающе синхронизирует актёров и непривязанные токены через `module/seed/world-sync/`.

---

## 8. Команды проверки и релиза

```powershell
npm.cmd run check       # Синтаксис всех .mjs файлов (1 529 файлов)
npm.cmd test            # Полный прогон всех unit/regression/architecture тестов (1 507 тестов)
npm.cmd run validate    # Граф импортов, 0 циклов, 28 паков, 94 свойства, 152 элитки, XSS-сканер, CSS-токены
npm.cmd run release     # Сборка чистого оптимизированного релиза в dist/warhammer-dbc/
```
