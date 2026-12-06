# Warhammer DBC — Модульно-блочная архитектура системы

Система **Warhammer DBC** для Foundry VTT v13/v14 организована в виде изолированных функциональных блоков с тонкими обратно-совместимыми фасадами (`0` циклических зависимостей, `0` битых импортов, ленивая загрузка тяжёлых библиотек для быстрого старта и работы по Radmin VPN).

## Карта верхнеуровневых блоков (`module/`)

| Блок | Назначение | Ключевые точки входа |
|---|---|---|
| `module/boot/` | Инициализация Foundry (`init`/`ready`), регистрация листов, настроек, сокетов, горячих клавиш, токенов | `init.mjs`, `ui.mjs`, `notes.mjs`, `tokens.mjs`, `weapon-twins.mjs` |
| `module/data/` | `TypeDataModel` схемы для всех 7 типов Акторов и 27 типов Предметов (Foundry v14) | `actor-models.mjs`, `item-models.mjs` |
| `module/documents/` | Классы документов `WarhammerActor`, `WarhammerItem` и производные расчёты (`prepareDerivedData`) | `actor.mjs`, `item.mjs` |
| `module/hooks/` | Реактивные обработчики чата и бросков (разбиты по доменам, фасад `module/hooks.mjs`) | `dataset.mjs`, `chat-resolution.mjs`, `chat-abilities.mjs`, `chat-vehicle-ship.mjs`, `weapon-prop-effects.mjs`, `soul-burn.mjs`, `fate-menu.mjs` |
| `module/combat/` | Боевое ядро: пайплайн атаки (`attack/*`), урон, криты, защита, щиты, статусы, трекер | `attack.mjs` → `attack/{profile,hit-roll,damage-roll,card-builder}.mjs`, `damage.mjs`, `defense.mjs`, `statuses.mjs`, `tracker.mjs` |
| `module/sheets/` | Листы ApplicationV2 (`LegacySheetMixin`) для персонажей, предметов, кораблей, орды, техники, демонов | `actor-sheet.mjs`, `sheet-helpers.mjs` → `helpers/*`, `item-sheet.mjs` → `item/*`, `ship-sheet.mjs` → `ship/*`, `character/creation.mjs` → `creation/*` |
| `module/apps/` | Интерактивные приложения: HUD, Колесо действий, Мастер создания, Карта сектора, Завеса, Когитатор | `hud.mjs`, `action-wheel.mjs`, `chargen.mjs` → `chargen/*`, `sector-drawer.mjs` → `sector/*`, `veil.mjs`, `cogitator.mjs` |
| `module/automation/` | Автоматизация боя, реакций, откатов урона, миньонов, элитных двигателей и кнопок чата | `init.mjs`, `combat/chat-actions.mjs` → `chat-actions/*`, `combat/ablative-undo.mjs`, `rules/elite-gear.mjs` |
| `module/helpers/` | Чистые переиспользуемые утилиты: HTML-экранирование, математика, кэш компендиумов, шаблоны, perf, иконки | `html.mjs`, `utils.mjs`, `pack-cache.mjs`, `template-loader.mjs`, `perf.mjs`, `dialog.mjs`, `gi.mjs`, `test.mjs` |
| `module/ui/` | Темы (Империум / Хаос + 5 Богов / Нострамо), звук, кастомный select-skin, терминал и адаптивные голограммы | `themes.mjs`, `sfx.mjs`, `cogitator-audio.mjs`, `select-skin.mjs`, `cogitator-terminal.mjs`, `hit-scan/*` |
| `module/loyalists/` & `module/nightlords/` | Тематические механики Книги Трона и Liber Noctis (лениво подключаемые данные) | `loyalists/*`, `nightlords/*` |
| `module/seed/` | Ленивый GM-сидер 25 компендиумов с ETag-инвалидацией (`runner.mjs` → динамически `libraries.mjs`) | `runner.mjs`, `libraries.mjs` → `libraries/{common,items-core,mods-talents,nightlords-implants,arsenal-equipment,arsenal-powers,actors}.mjs` |
| `module/constants/` | Справочники, библиотеки и каталоги (тяжёлые каталоги патчей и элитных архетипов загружаются лениво) | `elite-archetypes.mjs`, `nightlords-elites.mjs`, `gear-localization-names.mjs`, `catalog/*` |

## Декомпозиция 10 крупных модулей в блочную структуру

| Фасад (обратно-совместим) | Подмодули (блоки ответственности) |
|---|---|
| `module/hooks.mjs` | `module/hooks/{dataset,chat-resolution,chat-abilities,chat-vehicle-ship,weapon-prop-effects,soul-burn,fate-menu}.mjs` |
| `module/combat/attack.mjs` | `module/combat/attack/{profile,hit-roll,damage-roll,card-builder}.mjs` |
| `module/sheets/sheet-helpers.mjs` | `module/sheets/helpers/{conditions,skills,combat-gear,drugs-body,abilities,powers}.mjs` |
| `module/sheets/item-sheet.mjs` | `module/sheets/item/{context-combat,context-ship-space,context-character,header-chrome,listeners-combat,listeners-meta}.mjs` |
| `module/sheets/ship-sheet.mjs` | `module/sheets/ship/{constants,context,officers-drop,shipyard,weapons-fire,hangar-craft,actions-combat,crew-cargo-defile}.mjs` |
| `module/sheets/character/creation.mjs` | `module/sheets/character/creation/{gear-rules,race-legion,powers,gear-grant,skills-grant,apply}.mjs` |
| `module/automation/combat/chat-actions.mjs` | `module/automation/combat/chat-actions/{card-parser,rerolls,psy-defense,fear,counter-attack,inject}.mjs` |
| `module/apps/chargen.mjs` | `module/apps/chargen/{constants,visuals,state-draft,step-origin-align,step-training-powers,step-chars-aptitudes,step-gear-dossier,events-combo,commit}.mjs` |
| `module/apps/sector-drawer.mjs` | `module/apps/sector/{state-storage,geometry,systems-ctx,map-render,inspector,protectorate-tab,editor-wire,journal-import}.mjs` |
| `module/seed/libraries.mjs` | `module/seed/libraries/{common,items-core,mods-talents,nightlords-implants,arsenal-equipment,arsenal-powers,actors}.mjs` |
| `module/ui/cogitator-terminal.mjs` (био-скан) | `module/ui/hit-scan/{catalog,index}.mjs` (56 WebP-сканов для всех 19 рас, всех 18 субрас, фракций Астартес и режимов в броне / без брони) |
| `module/apps/system-settings.mjs` | `module/apps/settings/{schema,render,app}.mjs` (единый пульт настроек системы: облик, звук, FPS, бой, правила и библиотеки) |

## Конвейер сборки, стилей и проверки

- **Стили (`styles/`):** при разработке разделены на логические слои (`base/`, `sheets/`, `ui/`, `cog/`, `themes/`, `automation.css`). Сборка `node tools/build-release.mjs` объединяет все CSS `@import` в 2 минифицированных бандла (`styles/warhammer-dbc.css` + `styles/automation.css`) и удаляет неиспользуемые `--c-*`/`--cr-*` токены.
- **Проверка целостности:**
  - `npm run check` — проверка синтаксиса всех `.mjs` файлов.
  - `npm test` — набор юнит- и регрессионных тестов (`tests/*.test.mjs`).
  - `npm run validate` — статический граф импортов, поиск циклов, валидация 25 компендиумов, 92 свойств оружия, 9 книг, 152 элитных архетипов и XSS-сканер.
  - `graphify-out/` — граф знаний архитектуры системы (исключается из релиза `dist/`).
