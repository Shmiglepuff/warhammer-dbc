import js from "@eslint/js";

// Runtime names provided by Foundry and the browser. The Node and build-only
// variables below are scoped to their respective loaders.
const globals = Object.fromEntries(`
  Actor Actors ActiveEffect ActorSheet ActiveEffectConfig Application Combat Combatant
  CombatTracker ChatLog ChatMessage CompendiumCollection ContextMenu CONST CONFIG Dialog
  DialogV2 DocumentSheet DragDrop FilePicker Folder FormApplication FormDataExtended fromUuid
  fromUuidSync foundry game canvas ui Hooks $ jQuery Handlebars Item Items ItemSheet
  JournalEntry JournalEntryPage Macro MeasuredTemplate PIXI Region renderTemplate loadTemplates
  Roll RollTable Scene SettingsConfig socketlib TextEditor Token TokenDocument AudioHelper Ray
  Draggable User FolderConfig WorldCollection SearchFilter Tabs VideoHelper Levels
  MouseInteractionManager SortingHelpers CanvasAnimation HTMLElement Element window document
  localStorage sessionStorage navigator setTimeout clearTimeout setInterval clearInterval
  console URL URLSearchParams Blob File FileReader FormData Event InputEvent CustomEvent
  MouseEvent KeyboardEvent Image Audio AudioContext DOMParser AbortController MutationObserver
  ResizeObserver IntersectionObserver requestAnimationFrame cancelAnimationFrame performance
  getComputedStyle CSS Worker OffscreenCanvas fetch Response Request Headers structuredClone
  btoa atob crypto location history WebSocket WebGL2RenderingContext TextDecoder TextEncoder
  queueMicrotask indexedDB matchMedia confirm prompt alert Node HTMLInputElement
  HTMLSelectElement HTMLTextAreaElement HTMLFormElement HTMLCanvasElement Intl screen
  devicePixelRatio innerHeight innerWidth self addEventListener removeEventListener getSelection
  EventTarget Buffer NodeFilter HTMLImageElement createImageBitmap Option
`.trim().split(/\s+/).map(key => [key, "readonly"]));

export default [
  {
    files: ["module/**/*.mjs", "critical-tables.mjs", "warhammer-dbc.mjs"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": "off",
      "no-empty": "off",
      "no-control-regex": "off",
      "no-useless-escape": "off",
      "no-irregular-whitespace": "off",
      "no-self-compare": "error",
      "no-template-curly-in-string": "error",
      "no-unreachable-loop": "error",
      "no-dupe-else-if": "error",
      "no-constructor-return": "error",
      "no-promise-executor-return": "off",
      "no-unmodified-loop-condition": "error",
      "no-return-assign": ["error", "except-parens"],
      "no-unsafe-optional-chaining": "error",
      "no-use-before-define": ["error", {"functions": false, "classes": false, "variables": true, "allowNamedExports": true}],
      "no-restricted-syntax": "off",
    }
  },
  {
    files: ["module/helpers/json-data.mjs"],
    languageOptions: { globals: { process: "readonly", __WH_BUNDLED__: "readonly" } }
  },
  {
    files: ["module/seed/runner.mjs"],
    languageOptions: { globals: { __WH_SEED_HASH__: "readonly", __WH_BUNDLED__: "readonly" } }
  }
];
