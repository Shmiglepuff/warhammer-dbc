# Warhammer DBC — Жёсткая модульно-блочная архитектура системы (`v0.9.15`)

Система **Warhammer DBC** для Foundry VTT v13/v14 построена по строгой **7-уровневой однонаправленной блочной архитектуре** с тонкими обратно-совместимыми фасадами (`0` циклических зависимостей, `0` битых импортов, `0` нарушений границ слоёв, `0` шаблонов `.hbs` ≥ 300 строк, ленивая загрузка тяжёлых каталогов, Картографа и партиалов для быстрого старта по Radmin VPN). Подробный навигатор «Хочу изменить X → файл Y» см. в [SYSTEM_MAP.md](./SYSTEM_MAP.md).

## 1. Иерархия слоёв и правила зависимостей

Зависимости разрешены **строго сверху вниз** (нижний слой не имеет права импортировать верхний). Инвариант проверяется автоматически в `tests/architecture-and-hardening.test.mjs` и `tools/validate-system.mjs`.

```text
Уровень 1 · module/constants/   Чистые справочники, таблицы, каталоги (12 книг, 152 элитки, Книга Пустоты, Комморра, сервиторы)
Уровень 2 · module/helpers/     Чистые утилиты, html, utils, actor-resolve, veil-state, ship-identity, psy/tech-preview, socket-auth/*
Уровень 3 · module/data/ &      TypeDataModel схемы, defaults, производные конвейеры derived/{character/*,vehicle/*,ship,horde,star-system},
            documents/ &        классы документов WarhammerActor / WarhammerItem, нативные тактические RegionBehavior
            regions/
Уровень 4 · module/combat/ &    Боевое ядро (damage/*, attack/*, psy/*, command/*, auto-combat/*, vehicle/*),
            elite/ · implants/  движок 152 элитных архетипов (elite/*), автоматизация имплантов (implants/*) и оружия (weapons/*),
            weapons/ · mechanicum/ Когитатор сервиторов (mechanicum/*), фракции (loyalists/*, nightlords/*, deathcult/*),
            loyalists/ · nightlords/ погода/укрытия (weather/*) и языки чата (chat/*)
Уровень 5 · module/automation/  Движок автоматизации (core/{actor-access,rules-math,derived/*}, combat/{ablative,reactions,turn,two-weapon,chat-actions}/*,
                                rules/{elite,talents}/*, apps/{elite-hub,minions,hotbar}/*)
Уровень 6 · module/ui/ &        Темы/звук/select-skin, листы ApplicationV2 (v2/*, actor/*, character/*, item/*, ship/*, vehicle/*, helpers/*),
            sheets/ & apps/     приложения (sector/* включая Planet Studio, Паутину и 3D-мастерскую Комморры, gm-console/*, hacking/*,
                                relations/*, trade/*, protectorate/*, campaign/*, veil/*, cogitator/*, action-wheel/*, hud/*, chargen/*, settings/*)
Уровень 7 · module/hooks/ &     Реактивные хуки чата/документов (hooks/*), GM-сидеры 28 паков и world-sync/*,
            seed/ & boot/ &     оркестрация старта (boot/*) и разовые миграции (migrations/*)
            migrations/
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

## 2. Карта декомпозированных функциональных блоков (60 фасадов + новые домены)

Полный реестр фасадов и навигация по 28 компендиумам, GM-релеям, шаблонам и стилям вынесены в [SYSTEM_MAP.md](./SYSTEM_MAP.md). Ключевые блоки:

| Слой | Фасад / Домен | Подмодули (блоки ответственности) |
|---|---|---|
| **Data** | `module/data/derived/character.mjs` | `character/{index,predicates,context,modifiers,armor-stats,characteristics,psyker-pass2,resources,armor-absorption,skills-and-xp,encumbrance-movement}.mjs` |
| **Helpers** | `module/helpers/socket-auth.mjs` | `socket-auth/{relay,sanitize,permissions,validate-damage,validate-resolution,validate-night,validate-psy,validate-soul-burn,validate-wprop,validate-cyber,validate-hack}.mjs` |
| **Regions** | `module/regions/tactical-regions.mjs` | 4 нативных `RegionBehavior`: `tacticalCover`, `tacticalHazard`, `warpZone`, `tacticalTerrain` |
| **Combat** | `module/combat/{attack,damage,psy-effects,command,auto-combat,vehicle}.mjs` | `attack/*`, `damage/*`, `psy/*`, `command/*`, `auto-combat/*`, `vehicle/*`, `psy-matrices.mjs` |
| **Elite** | `module/elite/registry.mjs` | 47 модулей (`loyal*`, `chaos*`, `xenos*`, `wych*`, `succubus*`, `beast-*`, `blades`, `contest*`, `night-support`, `passive-rules`, `reversal`) — 152 элитных архетипа |
| **Implants & Weapons** | `module/implants/boot.mjs`, `module/weapons/boot.mjs` | `implants/test-mods.mjs`, `weapons/{aeldari-drukhari,core-factions}.mjs` — провайдеры бросков и пассивов |
| **Mechanicum** | `module/mechanicum/boot.mjs` | `servitor-{bases,choices,choices-operator,engine,engine-items,passives,program,surgery,task,ui}.mjs` — Когитатор сервиторов ([SERVITOR_COGITATOR.md](./SERVITOR_COGITATOR.md)) |
| **Loyalists / NL / Chat / Weather** | `module/loyalists/*`, `module/nightlords/*`, `module/chat/*`, `module/weather/*` | `constants/loyalist-engines/*`, `nightlords/tab-{render,actions}.mjs`, `chat/languages-*.mjs`, `weather/{boot,renderer,shelter-behavior}.mjs` |
| **Automation** | `module/automation/{core,combat,apps,rules}/*` | `derived/*`, `ae/*`, `ablative/*`, `reactions/*`, `turn/*`, `two-weapon/*`, `chat-actions/*`, `elite-hub/*`, `minions/*`, `hotbar/*`, `elite/*`, `talents/*` |
| **Sheets** | `module/sheets/{actor,item,ship,vehicle,star-system,demon-prince}-sheet.mjs` | `actor/*`, `character/*`, `item/*`, `ship/*` (включая `void-console.mjs` и `apothecarion-*`), `vehicle/*`, `helpers/*`, `v2/*` |
| **Apps · Сектор и Комморра** | `module/apps/sector-drawer.mjs` (`220` файлов) | `sector/{atlas-*,map-*,editor-*,planet-*,system3d/*,webgl/*,overlay2d/*}`, `sector/webway/{workshop/*,diorama/*,controller/*,commorragh/*,webgl/*,inspector/*,canvas/*,overlay/*}` ([PLANET_STUDIO.md](./PLANET_STUDIO.md), [COMMORRAGH.md](./COMMORRAGH.md), [COMMORRAGH-DISTRICTS.md](./COMMORRAGH-DISTRICTS.md)) |
| **Apps · Прочие** | `module/apps/*` | `gm-console/*`, `chargen/*`, `hacking/*`, `relations/*`, `trade/*`, `protectorate/*`, `campaign/*`, `cogitator/*`, `settings/*`, `veil/*`, `action-wheel/*`, `downtime/*`, `hud/*`, `nexus/*`, `craft/*`, `bestiary/*`, `command/*`, `character-pdf-*`, `statblock-importer.mjs` |
| **Hooks & Seed** | `module/hooks.mjs`, `module/seed/{runner,libraries,world-sync}.mjs` | `hooks/*`, `seed/libraries/*` (включая `void-rules-data.mjs`, `void-adversaries.mjs`, `void-beasts.mjs`), `seed/world-sync/*` |

## 3. Модульные шаблоны (`.hbs`) и стили (`.css`)

- **Все 162 шаблона разбиты на компактные партиалы (`0` файлов ≥ 300 строк):**
  - `templates/actor/` (`58`), `templates/apps/` (`57`), `templates/item/` (`47`).
  - `HOT_TEMPLATES` (`15` шаблонов) предзагружаются на `init`; редкие вкладки (`cogitator`, `faith`, `tech`, `nav`, `possession`, `haemonculus`, `relations`), корабли, техника и предметы грузятся лениво через `module/helpers/template-loader.mjs`.
- **Стили (`styles/`, 137 файлов):** разделены на слои (`base/`, `sheets/`, `ui/`, `cog/`, `themes/`, корневые и `lazy-*`); при сборке `npm run release` сшиваются и минифицируются в 2 core-файла + ленивые бандлы с вырезкой неиспользуемых `--c-*`/`--cr-*` токенов.

## 4. Конвейер проверки качества

- `npm run check` — проверка синтаксиса всех `.mjs` файлов (`1 529` файлов).
- `npm test` — полный прогон всех юнит-, регрессионных и архитектурных тестов (`1 507` тестов в `205` файлах).
- `npm run validate` — статический граф импортов, поиск циклов, проверка 28 паков, 94 свойств оружия, 12 книг, 152 элитных архетипов, CSS-токенов, необъявленных идентификаторов и XSS-сканер.
- `npm run release` — сборка оптимизированного релиза (esbuild code-splitting + CSS prune) в `dist/warhammer-dbc/`.
