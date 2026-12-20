// module/apps/gm-console/adapter-tables.mjs
// Встроенные канонические таблицы Warhammer 40k с ленивыми динамическими импортами.

import { esc } from "./util.mjs";
import { postSimpleCard } from "./cards.mjs";

export const BUILTIN_TABLES_40K = Object.freeze([
  { key: "crit",          label: "Критический урон (1–10)",       icon: "fa-solid fa-skull",             hint: "I / R / E / X по случайной зоне" },
  { key: "shock",         label: "Таблица Шока (Страх)",          icon: "fa-solid fa-ghost",             hint: "1d100 по SHOCK_TABLE" },
  { key: "trauma",        label: "Ментальная Травма",             icon: "fa-solid fa-brain",             hint: "1d100 по TRAUMA_TABLE" },
  { key: "phenomena",     label: "Психический Феномен",           icon: "fa-solid fa-bolt",              hint: "1d74 (поддерживает Жабью книгу)" },
  { key: "perils",        label: "Варп-Прорыв (Perils)",          icon: "fa-solid fa-fire-flame-curved", hint: "1d100 по PSY_PERILS" },
  { key: "warpEnc",       label: "Варп-столкновение",             icon: "fa-solid fa-hurricane",         hint: "1d100 по WARP_ENCOUNTERS" },
  { key: "mutation",      label: "Мутация Хаоса",                 icon: "fa-solid fa-dna",               hint: "Случайная мутация из каталога" },
  { key: "tarot",         label: "Карта Таро Императора",         icon: "fa-solid fa-wand-sparkles",     hint: "Случайная карта Аркана" },
  { key: "curzeVisions",  label: "Видения Кёрза (1d20)",          icon: "fa-solid fa-eye",               hint: "Liber Noctis · 20 видений проклятого провидца" },
  { key: "deathCultCell", label: "Ячейка Культа Смерти (4×1d10)", icon: "fa-solid fa-mask",              hint: "Ассасин и Культ Смерти · Убежище, Обряд, Догма, Хозяин" },
  { key: "name40k",       label: "Имя / Титул 40k",               icon: "fa-solid fa-signature",         hint: "Готик-имя для NPC или локации" }
]);

const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];

export async function rollBuiltin40kTable(tableKey, { whisper = true, silent = false } = {}) {
  let title = "";
  let subtitle = "";
  let body = "";

  if (tableKey === "crit") {
    const { CRITICAL_TABLES } = await import("../../constants/critical-tables.mjs");
    const types = [["impact", "Ударный (I)"], ["rending", "Режущий (R)"], ["energy", "Энергетический (E)"], ["blast", "Взрывной (X)"]];
    const locs = [["head", "Голова"], ["torso", "Торс"], ["arm", "Рука"], ["leg", "Нога"]];
    const [tk, tLbl] = pickOne(types);
    const [lk, lLbl] = pickOne(locs);
    const rows = CRITICAL_TABLES?.[tk]?.[lk] || [];
    const lvl = randInt(1, Math.min(10, rows.length || 10));
    const entry = rows.find(r => r[0] === lvl) || rows[rows.length - 1];
    title = `Критический урон ${lvl} — ${lLbl}`;
    subtitle = tLbl;
    body = entry ? entry[1] : "Критическое повреждение.";
  } else if (tableKey === "shock" || tableKey === "trauma") {
    const mod = await import("../../constants/fear-tables.mjs");
    const arr = tableKey === "shock" ? mod.SHOCK_TABLE : mod.TRAUMA_TABLE;
    const roll = randInt(1, 100);
    const hit = arr.find(r => roll >= r.min && roll <= r.max) || arr[arr.length - 1];
    title = tableKey === "shock" ? `Шок (${roll})` : `Ментальная Травма (${roll})`;
    subtitle = "1d100";
    body = hit?.text || "";
  } else if (tableKey === "phenomena" || tableKey === "perils") {
    const mod = await import("../../constants/psyker-tables.mjs");
    const arr = tableKey === "phenomena" ? mod.PSY_PHENOMENA : mod.PSY_PERILS;
    const maxR = tableKey === "phenomena" ? 74 : 100;
    const roll = randInt(1, maxR);
    const hit = arr.find(r => roll >= r.min && roll <= r.max) || arr[arr.length - 1];
    title = `${hit?.label || "Варп"} (${roll})`;
    subtitle = tableKey === "phenomena" ? "Психический Феномен" : "Варп-Прорыв";
    body = hit?.text || "";
  } else if (tableKey === "warpEnc") {
    const { WARP_ENCOUNTERS } = await import("../../constants/warp-travel.mjs");
    const roll = randInt(1, 100);
    const hit = WARP_ENCOUNTERS.find(r => roll >= r.min && roll <= r.max) || WARP_ENCOUNTERS[0];
    title = `${hit.name} (${roll})`;
    subtitle = "Варп-столкновение";
    body = hit.text;
  } else if (tableKey === "mutation") {
    const mod = await import("../../constants/mutations.mjs");
    const pool = mod.MUTATIONS_LIST || mod.MUTATIONS || Object.values(mod).find(v => Array.isArray(v) && v.length > 5) || [];
    const hit = pool.length ? pickOne(pool) : { name: "Клеймо Варпа", desc: "Необычный знак Имматериума." };
    title = hit.name || hit.label || "Мутация Хаоса";
    subtitle = "Таблица мутаций";
    body = hit.effect || hit.desc || hit.description || hit.text || "";
  } else if (tableKey === "tarot") {
    const mod = await import("../../constants/tarot.mjs");
    const deck = mod.TAROT_CARDS || Object.values(mod).find(v => Array.isArray(v) && v.length > 10) || [];
    const card = deck.length ? pickOne(deck) : { name: "Трон Императора", upright: "Стойкость и долг." };
    const reversed = Math.random() < 0.35;
    title = `${card.name || card.title || "Аркан"}${reversed ? " (Перевёрнутая)" : ""}`;
    subtitle = "Таро Императора";
    body = (reversed ? (card.reversed || card.inverted || card.meaningRev) : (card.upright || card.meaning || card.desc)) || card.text || "";
  } else if (tableKey === "curzeVisions") {
    const { nlData } = await import("../../nightlords/core.mjs");
    const nl = await nlData();
    const pool = Array.isArray(nl?.visions) ? nl.visions : [];
    const hit = pool.length ? pickOne(pool) : { roll: 1, name: "Тень Тсагуальсы", text: "Мрачное предзнаменование." };
    title = `${hit.name || "Видение"} (${hit.roll ?? randInt(1, 20)})`;
    subtitle = "Видения Кёрза · Liber Noctis (1d20)";
    body = hit.text || "";
  } else if (tableKey === "deathCultCell") {
    const { rollDeathCultCell } = await import("../../constants/death-cult.mjs");
    const cell = rollDeathCultCell();
    title = `Ячейка Культа Смерти (${cell.rolls.hideout}/${cell.rolls.initiation}/${cell.rolls.dogma}/${cell.rolls.patron})`;
    subtitle = "Ассасин и Культ Смерти · 4×1d10";
    body = `Убежище [${cell.rolls.hideout}]: ${cell.hideout}\n`
      + `Обряд посвящения [${cell.rolls.initiation}]: ${cell.initiation}\n`
      + `Догма и эстетика [${cell.rolls.dogma}]: ${cell.dogma}\n`
      + `Хозяин и цель [${cell.rolls.patron}]: ${cell.patron}\n`
      + `Зацепка («${cell.hook.title}»): ${cell.hook.text}`;
  } else if (tableKey === "name40k") {
    const mod = await import("../../constants/name-gen.mjs");
    const gen = typeof mod.generateGothicName === "function" ? mod.generateGothicName()
      : (typeof mod.genSystemName === "function" ? mod.genSystemName() : null);
    const fallbackFirst = ["Кассиан", "Валерия", "Торн", "Северин", "Малахай", "Октавия", "Деций", "Морвейн", "Луциан", "Кальпурн", "Аурелия", "Корвин"];
    const fallbackLast = ["Ванс", "Келл", "фон Драке", "Соларис", "Ворн", "Кросс", "Теннебрис", "Аквилон", "Гракх", "Мортис"];
    title = gen || `${pickOne(fallbackFirst)} ${pickOne(fallbackLast)}`;
    subtitle = "Генератор имён 40k";
    body = `Сгенерированное имя: ${title}`;
  } else {
    return null;
  }

  if (!silent) {
    const actionsHtml = whisper
      ? `<div class="gmc-card-actions gmc-gm-only"><button type="button" class="gmc-btn-mini" data-gmc-act="gmRevealTable"><i class="fa-solid fa-eye"></i> Показать игрокам</button><button type="button" class="gmc-btn-mini" data-gmc-act="gmCopyToNotes"><i class="fa-solid fa-note-sticky"></i> В заметки</button></div>`
      : "";
    await postSimpleCard(null, title, `<p>${esc(body)}</p>${actionsHtml}`, {
      subtitle,
      icon: "fa-solid fa-dice-d20",
      messageMode: whisper ? "gm" : "public",
      flags: { gmcTableResult: { title, subtitle, body } }
    });
  }
  return { title, subtitle, body };
}
