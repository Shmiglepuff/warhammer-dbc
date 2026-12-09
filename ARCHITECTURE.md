# Warhammer DBC — Жёсткая модульно-блочная архитектура системы (`v0.6.5`)

Система **Warhammer DBC** для Foundry VTT v13/v14 построена по строгой **7-уровневой однонаправленной блочной архитектуре** с тонкими обратно-совместимыми фасадами (`0` циклических зависимостей, `0` битых импортов, `0` нарушений границ слоёв, `0` шаблонов `.hbs` ≥ 300 строк, ленивая загрузка тяжёлых каталогов и партиалов для быстрого старта по Radmin VPN). Подробный навигатор «Хочу изменить X → файл Y» см. в [SYSTEM_MAP.md](./SYSTEM_MAP.md).

## 1. Иерархия слоёв и правила зависимостей

Зависимости разрешены **строго сверху вниз** (нижний слой не имеет права импортировать верхний). Инвариант проверяется автоматически в `tests/architecture-and-hardening.test.mjs` и `tools/validate-system.mjs`.

```text
Уровень 1 · module/constants/   Чистые справочники, таблицы, каталоги, conditions, books, critical-tables, elites, loyalist-engines
Уровень 2 · module/helpers/     Чистые утилиты, html, utils, actor-resolve, veil-state, ship-identity, psy-preview, socket-auth/*
Уровень 3 · module/data/ &      TypeDataModel схемы, defaults, производные конвейеры derived/character/*, derived/vehicle, derived/ship,
            module/documents/   классы документов WarhammerActor / WarhammerItem
Уровень 4 · module/combat/ &    Боевое ядро (damage/*, attack/*, psy/*, command/*, auto-combat/*, vehicle/*),
            loyalists/ &        фракционные механики (loyalists/*, nightlords/*)
            nightlords/
Уровень 5 · module/automation/  Движок автоматизации (core/{actor-access,rules-math,derived/*}, combat/{ablative,reactions,turn,two-weapon,chat-actions}/*,
                                rules/{elite,talents}/*, apps/{elite-hub,minions,hotbar}/*)
Уровень 6 · module/ui/ &        Темы/звук/select-skin, листы ApplicationV2 (v2/*, actor/*, character/*, item/*, ship/*, vehicle/*, helpers/*),
            sheets/ & apps/     приложения (veil/*, cogitator/*, action-wheel/*, protectorate/*, hud/*, chargen/*, sector/*, settings/*)
Уровень 7 · module/hooks/ &     Реактивные хуки чата/документов (hooks/*), GM-сидеры и world-sync/*, оркестрация старта (boot/*)
            seed/ & boot/
```

### Запрещённые направления импортов (проверяются автотестом)
- `constants ↛ combat, automation, nightlords, apps, sheets, boot, seed` (формулы псайканы в `constants/psy-formula.mjs`, каталоги Liber Noctis в `constants/nightlords-*.mjs`)
- `helpers ↛ apps, sheets, boot, seed` (обновление UI — через `Hooks.callAll(...)`, обёртка DOM — через `registerDomWrapper`)
- `combat ↛ sheets, apps, boot, seed, root` (`CONDITIONS_DEF` в `constants/conditions.mjs`, Завеса в `helpers/veil-state.mjs`, крит-таблицы в `constants/critical-tables.mjs`, аблатив-потребитель через `registerAblativeDamageConsumer`)
- `loyalists ↛ automation, apps, sheets` (усталость/зрение в `helpers/{fatigue,vision}.mjs`, общие константы в `loyalists/shared.mjs`)
- `nightlords ↛ automation` (усталость/зрение в `helpers/{fatigue,vision}.mjs`)
- `ui ↛ apps, sheets` (открытие меню настроек — через `registerThemeMenuOpener`)
- `sheets ↛ hooks, seed` (`combat/soul-burn.mjs`, `BOOKS` в `constants/books.mjs`, синк актёра через `game.warhammerDBC.syncActor`)
- `apps ↛ boot, seed` (`applyShipIdentity` в `helpers/ship-identity.mjs`, сидеры через `game.warhammerDBC.seed`)
- `seed ↛ sheets` (`talentGroupOf` / `cultFxOf` в `helpers/talent-utils.mjs`)

## 2. Карта декомпозированных функциональных блоков (48 фасадов)

Полный реестр всех 48 фасадов и навигация по 25 компендиумам, GM-релеям, шаблонам и стилям вынесены в [SYSTEM_MAP.md](./SYSTEM_MAP.md). Ключевые блоки:

| Слой | Фасад (обратно-совместим) | Подмодули (блоки ответственности) |
|---|---|---|
| **Data** | `module/data/derived/character.mjs` | `character/{index,predicates,context,modifiers,armor-stats,characteristics,psyker-pass2,resources,armor-absorption,skills-and-xp,encumbrance-movement}.mjs` |
| **Helpers** | `module/helpers/socket-auth.mjs` | `socket-auth/{relay,sanitize,permissions,validate-damage,validate-resolution,validate-night,validate-psy}.mjs` |
| **Combat** | `module/combat/attack.mjs` | `attack/{profile,hit-roll,damage-roll,card-builder}.mjs` |
| **Combat** | `module/combat/damage.mjs` | `damage/{shield-roll,absorption,apply-character,apply-horde,relay,dialog}.mjs` |
| **Combat** | `module/combat/psy-effects.mjs` | `psy/{evaluate,duration,active-effect,ui-chips,apply,relay,providers}.mjs` |
| **Combat** | `module/combat/command.mjs` | `command/{store,rolls,actions,morale-talents,turn-hook}.mjs` |
| **Combat** | `module/combat/auto-combat.mjs` | `auto-combat/{budget,defeated,resolution,quick-attack,hooks}.mjs` |
| **Combat** | `module/combat/vehicle.mjs` | `vehicle/{swerve,terrain,ram,damage,fire,repair}.mjs` |
| **Loyalists** | `module/loyalists/engines.mjs` | `constants/loyalist-engines/{astartes-custodes,ecclesiarchy-sororitas,inquisition-rogue-traders,psykers-silence,mechanicus,assassins,arbites-guard,index}.mjs` |
| **Automation** | `module/automation/core/derived-effects.mjs` | `core/{actor-access,rules-math}.mjs`, `core/derived/{ability-index,snapshot,propagation,ae-processor,frenzy,movement-ablative}.mjs` |
| **Automation** | `module/automation/combat/ablative-undo.mjs` | `combat/ablative/{layers,snapshots,interception,hooks}.mjs` |
| **Automation** | `module/automation/combat/reaction-tracker.mjs` | `combat/reactions/{pool,fatigue,defense-score}.mjs` |
| **Automation** | `module/automation/combat/turn-automation.mjs` | `combat/turn/{regeneration,immunities,undying,hooks}.mjs` |
| **Automation** | `module/automation/combat/two-weapon.mjs` | `combat/two-weapon/{classifiers,rules,dialog}.mjs` |
| **Automation** | `module/automation/combat/chat-actions.mjs` | `combat/chat-actions/{card-parser,rerolls,psy-defense,fear,counter-attack,inject}.mjs` |
| **Automation** | `module/automation/apps/elite-engine-hub.mjs` | `apps/elite-hub/{definitions,state,actions,view}.mjs` |
| **Automation** | `module/automation/apps/minion-manager.mjs` | `apps/minions/{links,rules,initiative,view}.mjs` |
| **Automation** | `module/automation/apps/hotbar-macros.mjs` | `apps/hotbar/{spec-builder,executors,hooks}.mjs` |
| **Automation** | `module/automation/rules/elite-gear.mjs` | `constants/elites/zagonshchik.mjs`, `rules/elite/{zagonshchik,compendium-seed,gear-parser,gear-grant}.mjs` |
| **Automation** | `module/automation/rules/talent-pack.mjs` | `rules/talents/{extra-mech,helpers,providers}.mjs` |
| **Sheets** | `module/sheets/actor-sheet.mjs` | `actor/{lazy-tabs,context-origin-factions,context-vitals-sensors,infamy-controller}.mjs` |
| **Sheets** | `module/sheets/sheet-helpers.mjs` | `helpers/{conditions,skills,combat-gear,drugs-body,abilities,powers}.mjs` |
| **Sheets** | `module/sheets/character/{psy,attack,pickers,creation,elite-become}.mjs` | `psy-{rules,dialog,execute}`, `attack-{calc,dialog-view,dialog-wire,execute}`, `grant-lists`/`picker-{abilities,gear}`, `creation/{apply-actor-state,apply-origins,apply-grants,gear-rules,race-legion,powers,gear-grant,skills-grant}`, `elite-requirements` |
| **Sheets** | `module/sheets/item-sheet.mjs` & `item/psy-constructor.mjs` | `item/{context-combat,context-ship-space,context-character,header-chrome,listeners-combat,listeners-meta,psy-constructor-context,psy-constructor-listeners}.mjs`, `constants/psy-constructor.mjs`, `helpers/psy-preview.mjs` |
| **Sheets** | `module/sheets/ship-sheet.mjs` & `vehicle-sheet.mjs` | `ship/{constants,context,officers-drop,shipyard,weapons-fire,hangar-craft,actions-combat,crew-cargo-defile}.mjs`, `vehicle/*` |
| **Apps** | `module/apps/veil.mjs` | `veil/{state,tarot,defile,warp-journey,rituals,app}.mjs` + `helpers/veil-state.mjs` |
| **Apps** | `module/apps/cogitator.mjs` | `cogitator/{model,render-text,manager,console,effects,cast,generator}.mjs` |
| **Apps** | `module/apps/action-wheel.mjs` | `action-wheel/{sectors-char,sectors-units,canvas-overlays,view,controller}.mjs` |
| **Apps** | `module/apps/protectorate-{engine,ui}.mjs` | `protectorate/{state,supply,snapshot,cycle-math,store,actions,view-columns,view-tabs,dialogs,controller}.mjs` |
| **Apps** | `module/apps/hud.mjs` | `hud/{model,view-data,wire,lifecycle}.mjs` |
| **Apps** | `module/apps/chargen.mjs` & `sector-drawer.mjs` & `system-settings.mjs` | `chargen/{constants,visuals,state-draft,step-*,pick-helpers,events-*,combo-widget,commit}.mjs`, `sector/*`, `settings/{schema,render,app}.mjs` |
| **Hooks & Seed** | `module/hooks.mjs`, `module/seed/world-sync.mjs`, `module/seed/libraries.mjs` | `hooks/{dataset,chat-resolution,chat-abilities,chat-vehicle-ship,weapon-prop-effects,soul-burn,fate-menu,document-lifecycle}.mjs`, `world-sync/{config,utils,catalog,match-diff,plan,runner}.mjs`, `libraries/*` |

## 3. Модульные шаблоны (`.hbs`) и стили (`.css`)

- **Крупные листы разбиты на переиспользуемые партиалы (≤ 240 строк):**
  - `templates/actor/ship/*.hbs` (8 партиалов, подгружаются лениво через `ensureShipTemplates()`)
  - `templates/actor/vehicle/*.hbs` (6 партиалов, подгружаются лениво через `ensureVehicleTemplates()`)
  - `templates/actor/parts/combat-weapon-card.hbs` (общая карточка ближнего/дальнего оружия)
  - `templates/item/parts/psy/*.hbs` (5), `armor/*.hbs` (3), `weapon/*.hbs` (2), `drug/*.hbs` (4), `shared/{condition-select-options,gear-automation}.hbs`
- **Стили (`styles/`):** разделены на слои (`base/`, `sheets/`, `ui/`, `cog/`, `themes/`, `automation.css`); при сборке `npm run release` сшиваются и минифицируются в 2 файла с вырезкой неиспользуемых `--c-*`/`--cr-*` токенов.

## 4. Конвейер проверки качества

- `npm run check` — проверка синтаксиса всех `.mjs` файлов.
- `npm test` — полный прогон всех юнит-, регрессионных и архитектурных тестов (`tests/*.test.mjs`).
- `npm run validate` — статический граф импортов, поиск циклов, проверка 25 паков, 94 свойств оружия, 10 книг, 150 элитных архетипов, CSS-токенов и XSS-сканер.
- `npm run release` — сборка оптимизированного релиза в `dist/warhammer-dbc/`.
