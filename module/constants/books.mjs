// module/constants/books.mjs
// Канонический реестр книг системы и нормализация ключей источников (чистый листовой модуль).

export const BOOKS = {
  core:               "Корбук DoomBC",
  throne:             "Книга Трона",
  noctis:             "Liber Noctis",
  void:               "Книга Пустоты",
  aeldari:            "Книга Аэльдари",
  "aeldari-branches": "Книга Аэльдари: Ответвления",
  "aeldari-tech":     "Книга Аэльдари: Техника",
  toad:               "Жабья Книга Псайкеров",
  machines:           "DoomBC Machines",
  mechanicum:         "Механикум и Сервиторы",
  deathcult:          "Ассасин и Культ Смерти",
  necrons:            "Liber Aeternum",
  houserules:         "Хоумрулы"
};

export const BOOK_ORDER = [
  "core", "throne", "noctis", "void",
  "aeldari", "aeldari-branches", "aeldari-tech",
  "toad", "machines", "mechanicum", "deathcult", "necrons", "houserules"
];

export const BOOK_KEY_ALIASES = {
  core:               "core",
  throne:             "throne",
  loyalists:          "throne",
  noctis:             "noctis",
  nightlords:         "noctis",
  void:               "void",
  "void-ships":       "void",
  aeldari:            "aeldari",
  "aeldari-branches": "aeldari-branches",
  "aeldari-tech":     "aeldari-tech",
  toad:               "toad",
  "toad-psyker":      "toad",
  machines:           "machines",
  mechanicum:         "mechanicum",
  mechanicus:         "mechanicum",
  servitors:          "mechanicum",
  "механикум":        "mechanicum",
  "механикум и сервиторы": "mechanicum",
  "арсенал механикум": "mechanicum",
  "сервиторы":        "mechanicum",
  deathcult:          "deathcult",
  "death-cult":       "deathcult",
  assassin:           "deathcult",
  "культ смерти":     "deathcult",
  "культы смерти":    "deathcult",
  "ассасин":          "deathcult",
  necrons:            "necrons",
  necron:             "necrons",
  necrontyr:          "necrons",
  "liber aeternum":   "necrons",
  "книга некрон":     "necrons",
  "книга некронтир":  "necrons",
  "некроны":          "necrons",
  "некронтир":        "necrons",
  houserules:         "houserules",
  houserule:          "houserules",
  hr:                 "houserules",
  "хоумрулы":         "houserules",
  "хоумрул":          "houserules"
};

/** Нормализовать ключ книги (алиасы/регистр/пробелы) → канонический ключ или "". */
export function normalizeBookKey(raw) {
  if (raw === null || raw === undefined) return "";
  const k = String(raw).trim().toLowerCase();
  return BOOK_KEY_ALIASES[k] ?? "";
}
