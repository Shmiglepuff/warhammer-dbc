// module/constants/power-colors.mjs
// Цвета и иконки (Font Awesome) психосил и Техночудес — общие для листа
// (вкладки «Пси»/«Тех») и боевого HUD.

/** Дисциплина психосилы → цвет карточки/чипа. */
export const DISC_COLOR = {
  thaumaturgy: "#74e8ff", sorcery: "#c06fff", highSorcery: "#ff6bd5", daemonology: "#ff5a4d",
  telekinesis: "#6fa8ff", telepathy: "#b48cff", divination: "#ffd24d", biomancy: "#6dff8a",
  pyromancy: "#ff8a3c", slaanesh: "#ff7ad9", nurgle: "#a8d14a", tzeentch: "#4dc3ff",
  chronomancy: "#e6c983", cryomancy: "#a8e8ff", technomancy: "#ff9a3c", geomancy: "#c8a06a",
  fulmination: "#fff27a", umbramancy: "#8a7aa8", librarium: "#5aa0ff", bloodMagic: "#ff4d6a",
  warlock: "#ff6b9e", spiritSeer: "#7dffd8", farseer: "#ffd86b", voidDreamer: "#9b8cff",
  runesFateBattle: "#ffb86b", revenant: "#d0d0d0", phantasmagoria: "#ff9de6", worldSinger: "#8fe08a",
  // «Жабья Книга»: в тон родственных дисциплин системы
  toadFarseer: "#ffd86b", toadVoidDreamer: "#9b8cff",
  toadRevenant: "#d0d0d0", toadHiveMind: "#c77dff", toadBroodMind: "#9d6bff", toadWaaagh: "#8fd14a",
  toadBeasthead: "#6dc24a", toadWeave: "#7dffd8", toadSorcery: "#c06fff", toadBeastmen: "#c8a06a",
  toadSlaanesh: "#ff7ad9", toadNurgle: "#a8d14a", toadTzeentch: "#4dc3ff",
  toadInquisition: "#e0b04d", toadAstartes: "#5aa0ff",
  sigilliteRunes: "#e6c36a"
};
export const discColor = (d) => DISC_COLOR[d] || "#9dffc9";

/** Тип психосилы → иконка. */
export const PSY_ICON = {
  attack: "fa-burst", aura: "fa-circle-radiation", infusion: "fa-flask", duration: "fa-hourglass-half",
  change: "fa-wand-magic-sparkles", touch: "fa-hand-sparkles", indirect: "fa-meteor", summon: "fa-ghost",
  psychicBlade: "fa-khanda", psychicShoot: "fa-bolt", concentration: "fa-brain", cycle: "fa-arrows-spin", other: "fa-eye"
};

/** Типы психосил, требующие цели (перекрестие перед манифестацией). */
export const PSY_TARGETED = new Set(["attack", "psychicShoot", "psychicBlade", "touch", "change", "duration", "indirect"]);

/** Тип Техночуда → цвет и иконка. */
export const TECH_COLOR = { anima: "#7dffd8", doctrine: "#ffd24d", imperative: "#ff9a3c", compensator: "#74e8ff",
  manipula: "#c06fff", passive: "#9dffc9", slavoslovie: "#ff6b9e" };
export const TECH_ICON = { anima: "fa-ghost", doctrine: "fa-scroll", imperative: "fa-satellite-dish", compensator: "fa-bolt",
  manipula: "fa-hand", passive: "fa-shield-halved", slavoslovie: "fa-music" };

/** «English / Русский» → {ru, en}. */
export function splitName(n = "") {
  const i = n.indexOf("/");
  if (i < 0) return { ru: n.trim(), en: "" };
  const en = n.slice(0, i).trim(), ru = n.slice(i + 1).trim();
  return /[а-яё]/i.test(ru) ? { ru, en } : { ru: n.trim(), en: "" };
}
