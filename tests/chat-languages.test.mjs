// tests/chat-languages.test.mjs
// Тесты системы рунических языков в чате (Outer Wilds Nomai Translator):
//   • Каталог языков (28 языков, 9 профилей письменности, слэш-алиасы)
//   • Детерминированная руническая транслитерация, бинарный кант, частичный диалект
//   • UTF-8 XOR+Base64 payload (кириллица + спецсимволы)
//   • Проверка навыка Лингвистики (точное совпадение, родственный диалект, полиглот, ранги/шифры, legacy)
//   • Права доступа (ГМ, автор, revealAll, персональное revealedTo, навык, диалект, закрыто)
//   • Парсер слэш-команд (/lang, /язык, /eldar, /drukhari, защита /roll, /w, /завеса)
//   • Процедурный SVG-генератор Outer Wilds и классификатор чата (data-wh-cat="lang")

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  LANGUAGES_CATALOG,
  LANGUAGE_SCRIPTS,
  LANGUAGE_BY_ID,
  resolveLanguage,
  getLanguageScript
} from "../module/chat/languages-catalog.mjs";
import {
  stripChatHtmlToPlain,
  transliterateToRunes,
  buildPartialTokens,
  encodeLangPayload,
  decodeLangPayload,
  evaluateActorLanguageAccess,
  listActorKnownLanguages,
  evaluateUserLanguageAccess,
  parseLanguageCommand,
  buildOuterWildsSvg
} from "../module/chat/languages-engine.mjs";
import { classifyChatContent, CHAT_CATEGORIES } from "../module/helpers/chat-enhance/classify.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

test("languages catalog covers Eldar, Drukhari, Necron, Binary, Chaos, Ork, Tau, High Gothic & resolves aliases", () => {
  assert.ok(LANGUAGES_CATALOG.length >= 25, "expected full catalog of 40k languages");
  for (const id of ["eldar", "drukhari", "eldar-old", "harlequin", "necron", "binary", "ork", "tau", "chaos-glyphs", "true-tongue", "high-gothic", "nostraman", "fenrisian"]) {
    assert.ok(LANGUAGE_BY_ID[id], `missing language ${id}`);
    const script = getLanguageScript(id);
    assert.ok(script && script.glyphs.length >= 2, `invalid script for ${id}`);
  }
  assert.equal(resolveLanguage("eldar")?.id, "eldar");
  assert.equal(resolveLanguage("Аэльдари")?.id, "eldar");
  assert.equal(resolveLanguage("druchii")?.id, "drukhari");
  assert.equal(resolveLanguage("друкхари")?.id, "drukhari");
  assert.equal(resolveLanguage("техналингва")?.id, "binary");
  assert.equal(resolveLanguage("некрон")?.id, "necron");
  assert.equal(resolveLanguage("обычный"), null);
  assert.equal(resolveLanguage("Низкий Готик"), null);
});

test("transliterateToRunes is deterministic, preserves whitespace, and binary mode outputs 0/1", () => {
  const sample = "Берегитесь Тени Паутины, дитя звёзд!";
  const r1 = transliterateToRunes(sample, "eldar", 42);
  const r2 = transliterateToRunes(sample, "eldar", 42);
  assert.equal(r1, r2, "transliteration must be deterministic for same seed");
  assert.notEqual(r1, sample, "runes must not contain raw Russian plaintext");
  assert.equal(r1.split(" ").length, sample.split(" ").length, "word spacing must stay aligned for Outer Wilds wave");
  assert.doesNotMatch(r1, /[А-Яа-яЁё]/, "Eldar runes must not leak Cyrillic letters");

  const bin = transliterateToRunes("Инициализация когитатора", "binary", 7);
  assert.match(bin, /^[01·\s]+$/, "Binary Cant must emit 0/1 groups");
  assert.doesNotMatch(bin, /[А-Яа-яЁё]/);
});

test("encodeLangPayload / decodeLangPayload round-trips Cyrillic, quotes and multiline text cleanly", () => {
  const orig = "«Говорит Провидец»:\nПуть закрыт — 03:45!";
  const enc = encodeLangPayload(orig, 99123);
  assert.ok(!enc.includes("Провидец"), "encoded payload must not expose raw UTF-8 plaintext");
  assert.equal(decodeLangPayload(enc, 99123), orig);
});

test("evaluateActorLanguageAccess supports exact match, cognate dialects, cipher difficulty & polyglot", () => {
  const eldarActor = {
    system: {
      groupSkills: {
        linguistics: [
          { specialty: "ЛамЭлданнар (Аэльдари)", rank: "knows" },
          { specialty: "Низкий Готик", rank: "trained" }
        ]
      }
    }
  };
  const exact = evaluateActorLanguageAccess(eldarActor, "eldar");
  assert.equal(exact.level, "full");
  assert.equal(exact.bonus, 0);

  // Cognate dialect: Aeldari reading Drukhari → partial (~58%+)
  const cognate = evaluateActorLanguageAccess(eldarActor, "drukhari", { allowDialectPartial: true });
  assert.equal(cognate.level, "partial");
  assert.ok(cognate.ratio >= 0.55 && cognate.ratio <= 0.85);

  // Cognate disabled → none
  const noCognate = evaluateActorLanguageAccess(eldarActor, "drukhari", { allowDialectPartial: false });
  assert.equal(noCognate.level, "none");

  // Unrelated language → none
  assert.equal(evaluateActorLanguageAccess(eldarActor, "necron").level, "none");

  // Archaic cipher (+10) vs rank "knows" (+0) → partial decryption
  const archaic = evaluateActorLanguageAccess(eldarActor, "eldar", { minRankBonus: 10 });
  assert.equal(archaic.level, "partial");

  // Untrained entry must NEVER grant access
  const untrainedActor = {
    system: { groupSkills: { linguistics: [{ specialty: "Глифы Некронтир", rank: "untrained" }] } }
  };
  assert.equal(evaluateActorLanguageAccess(untrainedActor, "necron").level, "none");

  // Bestiary "Все!" polyglot understands everything
  const polyActor = { system: { groupSkills: { linguistics: [{ specialty: "Все!", rank: "veteran" }] } } };
  assert.equal(evaluateActorLanguageAccess(polyActor, "necron").level, "full");
  assert.ok(listActorKnownLanguages(polyActor).length === LANGUAGES_CATALOG.length);
});

test("evaluateUserLanguageAccess enforces GM, author, revealAll, personal revealedTo, skill & locked states", () => {
  const flag = { lang: "drukhari", seed: 1, minRankBonus: 0, revealAll: false, revealedTo: ["u-revealed"] };
  assert.equal(evaluateUserLanguageAccess({ id: "u-gm", isGM: true }, flag).reason, "gm");
  assert.equal(evaluateUserLanguageAccess({ id: "u-auth", isGM: false }, flag, { authorId: "u-auth" }).reason, "author");
  assert.equal(evaluateUserLanguageAccess({ id: "u-revealed", isGM: false }, flag).reason, "revealed");
  assert.equal(evaluateUserLanguageAccess({ id: "u-other", isGM: false }, flag).level, "none");
  assert.equal(evaluateUserLanguageAccess({ id: "u-other", isGM: false }, { ...flag, revealAll: true }).reason, "revealAll");
});

test("buildPartialTokens preserves structure and leaves some words in runes", () => {
  const text = "Древние врата Паутины откроются под луной Комморры для избранных воинов кабала";
  const tokens = buildPartialTokens(text, "drukhari", 12345, 0.55);
  assert.ok(tokens.some(t => t.kind === "text"), "must decode some words");
  assert.ok(tokens.some(t => t.kind === "rune"), "must keep some words in runes");
  assert.equal(tokens.map(t => t.value).join(""), text, "reconstructed text must match original");
});

test("parseLanguageCommand parses /lang, /язык, /eldar, /drukhari and leaves /roll & /завеса untouched", () => {
  const p1 = parseLanguageCommand("/eldar Привет из Паутины");
  assert.equal(p1?.lang?.id, "eldar");
  assert.equal(p1?.text, "Привет из Паутины");

  const p2 = parseLanguageCommand("/язык друкхари Встреча у шпиля");
  assert.equal(p2?.lang?.id, "drukhari");
  assert.equal(p2?.text, "Встреча у шпиля");

  const p3 = parseLanguageCommand("/lang necron");
  assert.equal(p3?.setOnly, true);
  assert.equal(p3?.lang?.id, "necron");

  assert.equal(parseLanguageCommand("/r 1d100"), null);
  assert.equal(parseLanguageCommand("/roll 2d10"), null);
  assert.equal(parseLanguageCommand("/w GM секрет"), null);
  assert.equal(parseLanguageCommand("/завеса +2"), null);
  assert.equal(parseLanguageCommand("Обычное сообщение"), null);

  // Foundry v14 ProseMirror wraps chat input in <p>...</p> / <br>
  const pPm = parseLanguageCommand("<p>/eldar Привет&nbsp;из<br>Паутины &amp; Звёзд</p>");
  assert.equal(pPm?.lang?.id, "eldar");
  assert.equal(pPm?.text, "Привет из\nПаутины & Звёзд");
  assert.equal(stripChatHtmlToPlain("<p>Первая</p><p>Вторая</p>"), "Первая\nВторая");
  assert.equal(stripChatHtmlToPlain("Обычный <текст> без тегов"), "Обычный <текст> без тегов");
});

test("buildOuterWildsSvg generates valid SVG for every script profile and chat classifier recognizes lang cards", () => {
  for (const scriptId of Object.keys(LANGUAGE_SCRIPTS)) {
    const lang = LANGUAGES_CATALOG.find(l => l.script === scriptId);
    assert.ok(lang, `no catalog language uses script ${scriptId}`);
    const svg = buildOuterWildsSvg(lang.id, 777, { decoded: true });
    assert.match(svg, /^<svg class="whl-spiral-svg is-decoded"/);
    assert.match(svg, /pathLength="100"/);
    assert.match(svg, /<\/svg>$/);
  }

  assert.ok(CHAT_CATEGORIES.lang, "CHAT_CATEGORIES must include lang");
  // Even if text contains psy/warp words, .wh-lang-card must classify as 'lang', NOT 'psy'
  const info = classifyChatContent({
    html: '<div class="wh-lang-card" data-lang="eldar">Психосила Варпа</div>',
    text: "Психосила Варпа"
  });
  assert.equal(info.cat, "lang");

  // CSS invariants: zero backdrop-filter in cog-languages.css
  const css = fs.readFileSync(path.join(ROOT, "styles/cog/cog-languages.css"), "utf8");
  assert.doesNotMatch(css, /backdrop-filter/i, "cog-languages.css must not use backdrop-filter");
  assert.ok(css.includes("@keyframes whlSpiralSweep"), "cog-languages.css must define Outer Wilds spiral sweep");
});
