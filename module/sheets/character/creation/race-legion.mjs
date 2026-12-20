// module/sheets/character/creation/race-legion.mjs
// Применение расы, Прошлого (Иннари/Арлекин), Легиона/ордена, геносемени и базовых бросков мастера создания.

import { ARCHETYPES } from "../../../constants/archetypes.mjs";
import { getChapter, getLegion, resolveCulture } from "../../../constants/legions.mjs";
import { RACES, SUBRACE_DATA } from "../../../constants/races.mjs";
import { resolveGeneMuts } from "../../../constants/gene-seed.mjs";
import { physiology, betcherSpitData } from "../../../helpers/physiology.mjs";
import { Dialog, ruSkillString } from "../shared.mjs";
import { esc } from "../../../helpers/html.mjs";

/**
 * Убирает расовые черты, исключённые субрасой (`sub.removesTraits`, напр. Серый Человек
 * теряет Cresldarten, Ishnivelehar, Speak Not Unto The Alien; Тзаангор теряет Natural Weapons и др.).
 */
export function filterRemovedTraits(traits = [], sub = null) {
  if (!Array.isArray(traits)) return [];
  const removes = Array.isArray(sub?.removesTraits) ? sub.removesTraits : [];
  if (!removes.length) return traits;
  const lows = removes.map(r => String(r || "").trim().toLowerCase()).filter(Boolean);
  if (!lows.length) return traits;
  return traits.filter(t => {
    const nm = String(t?.name || "").trim().toLowerCase();
    return !lows.some(rm => nm.startsWith(rm));
  });
}

export class RaceLegionCreationMixin {
  _filterRemovedTraits(traits, sub) {
    return filterRemovedTraits(traits, sub);
  }
  /** Бросает формулу стартовых Ран/Порчи вида "15+1d5", "3d5", "+2к5". */
  async _rollWoundsFormula(formula) {
    if (!formula) return 0;
    const clean = String(formula).trim()
      .replace(/^\+/, "")
      .replace(/(\d*)\s*[кК]\s*(\d+)/g, (_, n, f) => `${n || "1"}d${f}`);
    if (!clean) return 0;
    try {
      if (typeof globalThis.Roll === "function") {
        return Number((await new Roll(clean).evaluate()).total) || 0;
      }
      const m = clean.match(/^(?:(\d+)\s*\+\s*)?(\d*)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);
      if (m) {
        const base = Number(m[1]) || 0;
        const cnt = Math.max(1, Number(m[2]) || 1);
        const faces = Math.max(2, Number(m[3]) || 5);
        const tail = m[5] ? (m[4] === "-" ? -Number(m[5]) : Number(m[5])) : 0;
        let sum = base + tail;
        for (let i = 0; i < cnt; i++) sum += Math.floor(Math.random() * faces) + 1;
        return sum;
      }
      return Number(clean) || 0;
    }
    catch (e) { console.warn("wounds formula:", formula, e); return 0; }
  }

  /** Применяет расовые бонусы (характеристики только в пустые поля + расовые Черты). */
  async _applyRaceData(raceKey) {
    const race = RACES[raceKey];
    if (!race) return;
    const chars = this.actor.system.characteristics;
    const upd = {};
    for (const [k, v] of Object.entries(race.chars || {})) {
      if ((chars[k]?.base || 0) === 0) upd[`system.characteristics.${k}.base`] = v;
    }
    if (Object.keys(upd).length) await this.actor.update(upd);
    const sub = SUBRACE_DATA[this.actor.system.subrace] || null;
    const raceTraits = filterRemovedTraits(race.traits || [], sub);
    let n  = await this._createTraitsFromList(raceTraits, race.label || raceKey);
    if (this.actor.system.subrace === "primaris" && sub?.traits?.length) {
      // Обновляем устаревшие имена/эффекты старой версии Примарис (Сухожильные Катушки / Велизарианская Печь / старый Магнификат)
      const legacyPrimaris = this.actor.items.filter(i =>
        i.type === "trait" && (
          /Сухожильные Катушки|Велизарианская Печь/i.test(String(i.name || ""))
          || (/^Magnificat\b|Магнификат/i.test(String(i.name || "")) && Number(i.system?.effects?.woundsBonus) === 3)
        )
      ).map(i => i.id);
      if (legacyPrimaris.length) await this.actor.deleteEmbeddedDocuments("Item", legacyPrimaris);
      n += await this._createTraitsFromList(sub.traits, sub.label || "Примарис");
    } else if (this.actor.system.subrace === "pureSeeded" && sub?.traits?.length) {
      n += await this._createTraitsFromList(sub.traits, sub.label || "Чистокровный");
    }
    const nt = await this._applyStartingTalents(race.talents || [], race.label || raceKey);
    ui.notifications.info(`🧬 ${race.label}: характеристик ${Object.keys(upd).length}, Черт ${n}, Талантов ${nt}.`);
  }

  // Совместимость: кнопка геносемени применяет расу Астартес
  async _applyAstartesRace() {
    const r = await this._applyRaceData("astartes");
    await this._syncGeneOrganItems();
    return r;
  }

  /**
   * Предметы от органов Геносемени: «Кислотный Плевок» Железы Бетчера (стр. 487)
   * есть, пока орган работает (не утрачен и не выключен мутацией легиона).
   */
  async _syncGeneOrganItems() {
    const NS = "warhammer-dbc";
    const p = physiology(this.actor);
    const spit = this.actor.items.filter(i => i.getFlag(NS, "geneOrgan") === "betcher");
    if (p.betcher && !spit.length) await this.actor.createEmbeddedDocuments("Item", [betcherSpitData()]);
    else if (!p.betcher && spit.length) await this.actor.deleteEmbeddedDocuments("Item", spit.map(i => i.id));
  }

  /** Иннари: бонусы Прошлого (бывшей расы) + Черты Иннари. */
  async _applyYnnari() {
    const past = this.actor.system.ynnariPast;
    if (past && RACES[past]) await this._applyRaceData(past);  // бонусы изначальной расы
    const n = await this._createTraitsFromList(RACES.ynnari.traits || [], "Иннари");
    ui.notifications.info(`Иннари: применены Черты Иннари (${n})${past ? ` и бонусы Прошлого (${RACES[past]?.label})` : ""}.`);
  }

  /** Арлекин: бонусы Прошлого (изначальной расы) + Черты Арлекина. */
  async _applyHarlequin() {
    const past = this.actor.system.harlequinPast;
    if (past && RACES[past]) await this._applyRaceData(past);  // бонусы изначальной расы
    const n = await this._createTraitsFromList(RACES.harlequin.traits || [], "Арлекин");
    ui.notifications.info(`Арлекин: применены Черты Арлекина (${n})${past ? ` и бонусы Прошлого (${RACES[past]?.label})` : ""}.`);
  }

  /**
   * Применяет легион/орден: создаёт Черты «Геносемя/Культура/Проклятье» с текстом
   * (и авто-эффектами, где есть числовые бонусы — Unnatural и т.п.). Повторный
   * запуск обновляет: старые легион-Черты (source «Легион») удаляются.
   */
  async _applyLegion({ silent = false, autoCurse = false } = {}) {
    const gs = this.actor.system.geneSeed || {};
    const legion  = getLegion(gs.legion || "");
    if (!legion) return silent ? 0 : ui.notifications.warn("Сначала выберите Легион на вкладке «Записи».");
    const chapter = getChapter(gs.legion || "", gs.chapter || "");
    const effName = chapter ? `${legion.num} ${chapter.name}` : `${legion.num} ${legion.name}`;
    const geneseed = chapter ? chapter.geneseed : legion.geneseed;
    const curse    = chapter ? chapter.curse    : legion.curse;
    const effects  = (chapter && chapter.effects) || legion.effects || null;
    const choices  = (chapter && chapter.curseChoices) || legion.curseChoices || null;
    const noCurse  = !curse || /^(нет проклятья|—)/i.test(curse.trim());

    // Культура может быть перенята у другого легиона/банды (геносемя сохраняется).
    const cul = (gs.cultureLegion && resolveCulture(gs.cultureLegion, gs.cultureChapter))
              || { name: effName, culture: (chapter ? chapter.culture : legion.culture) };

    const baseList = [
      { name: `Геносемя: ${effName}`, benefit: geneseed, effects: effects ? { charBonuses: effects.charBonuses || [], armourAll: effects.armourAll || 0, fearRating: effects.fearRating || 0, sizeMod: effects.sizeMod || 0 } : undefined },
      { name: `Культура: ${cul.name}`, benefit: cul.culture }
    ];

    const apply = async (curseEntry) => {
      // Удаляем прежние легион-Черты (source «Легион»), чтобы переприменить.
      const old = this.actor.items.filter(i => i.type === "trait" && i.system?.source === "Легион").map(i => i.id);
      if (old.length) await this.actor.deleteEmbeddedDocuments("Item", old);
      // Мутации Геносемени (gene-seed.mjs): трейты (Dark Sight Повелителей Ночи…) и Раны.
      // Чистокровный («Плоть от плоти примарха»): без негативных дефектов имплантов легиона.
      const pureSeeded = physiology(this.actor).pureSeeded;
      const muts = resolveGeneMuts(legion, chapter, { pureSeeded });
      const list = [...baseList, ...muts.traits];
      if (curseEntry) list.push({ name: `Проклятье: ${curseEntry.name}`, benefit: curseEntry.text });
      const n = await this._createTraitsFromList(list, "Легион");
      // Раны от мутации (Бископея Имперских Кулаков +5): прежняя прибавка снимается.
      const prevW = Number(this.actor.getFlag("warhammer-dbc", "legionWounds")) || 0;
      const dW = (muts.wounds || 0) - prevW;
      if (dW) {
        const w = this.actor.system.wounds || {};
        const baseMax = Number(this.actor._source?.system?.wounds?.max ?? w.max) || 0;
        await this.actor.update({
          "system.wounds.max": Math.max(0, baseMax + dW),
          "system.wounds.value": Math.max(0, (w.value || 0) + dW),
          "flags.warhammer-dbc.legionWounds": muts.wounds || 0
        });
      }
      await this._syncGeneOrganItems();
      if (!silent) {
        ui.notifications.info(`Легион применён: ${effName}. Создано Черт: ${n}${effects ? " (числовые бонусы Геносемени применены)" : ""}.`);
      }
      return n;
    };

    // Если у проклятья есть варианты — при создании выбираем подходящее по мировоззрению без модала.
    if (choices && choices.length) {
      if (autoCurse) {
        const align = this.actor.system.alignment || "loyalist";
        const picked = align === "loyalist" ? choices[0] : (choices[1] || choices[0]);
        return await apply(picked);
      }
      return new Promise(resolve => {
        let settled = false;
        const finish = (promise) => {
          if (settled) return;
          settled = true;
          Promise.resolve(promise).finally(() => resolve());
        };
        const buttons = {};
        choices.forEach((ch, i) => {
          buttons[`c${i}`] = { label: ch.name, callback: () => finish(apply(ch)) };
        });
        buttons.none = { label: "Без проклятья", callback: () => finish(apply(null)) };
        new Dialog({
          title: `Проклятье: ${effName}`,
          content: `<div style="padding:6px;font-size:0.9em;">Выберите проклятье:<ul style="margin:6px 0 0;padding-left:16px;">${choices.map(ch => `<li><b>${esc(ch.name)}</b> — ${esc(ch.text)}</li>`).join("")}</ul></div>`,
          buttons,
          default: "c0",
          close: () => { if (!settled) { settled = true; resolve(); } }
        }, { width: 460 }).render(true);
      });
    }

    await apply(noCurse ? null : { name: effName, text: curse });
  }

  /** Резолвит объекты расы/архетипа/субрасы/«Прошлого» по выбранным ключам мастера. */
  _resolveCreation({ raceKey, subraceKey, archKey, ynnariPast, harlequinPast }) {
    const race = RACES[raceKey];
    const arch = ARCHETYPES[archKey];
    const sub  = SUBRACE_DATA[subraceKey];
    const pastKey = raceKey === "ynnari" ? ynnariPast
                  : raceKey === "harlequin" ? harlequinPast : "";
    let past = (pastKey && RACES[pastKey]) ? RACES[pastKey] : null;
    // Если у расы свои характеристики (Арлекин — как Мим), от Прошлого остаются
    // только расовые Черты: ни характеристик, ни навыков, ни талантов.
    if (past && race?.chars) past = { label: past.label, traits: past.traits };
    // Иннари с Прошлым Арлекина: у RACES.harlequin нет собственной строки skills
    // (навыки лежат в архетипе hqMime), поэтому для не-Мим архетипов подтягиваем их,
    // не дублируя при выборе самого hqMime.
    if (raceKey === "ynnari" && pastKey === "harlequin" && past && !past.skills && archKey !== "hqMime" && ARCHETYPES.hqMime?.skills) {
      past = { ...past, skills: ARCHETYPES.hqMime.skills };
    }
    return { race, arch, sub, past, pastKey };
  }

  /** Плоская база характеристик до броска: раса (+ Прошлое) + архетип + субраса. */
  _creationCharSum({ race, past, arch, sub }) {
    const sum = {};
    for (const [k, v] of Object.entries(race?.chars    || {})) sum[k] = (sum[k] || 0) + v;
    for (const [k, v] of Object.entries(past?.chars    || {})) sum[k] = (sum[k] || 0) + v;
    for (const [k, v] of Object.entries(arch?.charBonus || {})) sum[k] = (sum[k] || 0) + v;
    for (const [k, v] of Object.entries(sub?.charMods   || {})) sum[k] = (sum[k] || 0) + v;
    return sum;
  }

  /** Число бонусных бросков расы и субрасы (по выбранным ключам мастера). */
  _creationBonusRolls(raceKey, pastKey = "", subKey = "") {
    const r = RACES[raceKey];
    const sub = SUBRACE_DATA[subKey];
    if (sub?.bonusRolls != null) return Number(sub.bonusRolls) || 0;
    // Иннари своих характеристик не имеют — броски берутся от Прошлого.
    const base = Number(r?.chars ? r.bonusRolls : RACES[pastKey]?.bonusRolls) || 0;
    const subAdd = Number(sub?.bonusRollsAdd) || 0;
    return base + subAdd;
  }

  /** Один комплект метода «Генерация»: 9 (+бонус) бросков 2d10, берём 9 старших. */
  _rollCharSet(bonusRolls = 0) {
    const d = () => 1 + Math.floor(Math.random() * 10);
    const r2 = () => d() + d();
    const vals = Array.from({ length: 9 + bonusRolls }, r2).sort((a, b) => b - a).slice(0, 9);
    return { vals, sum: vals.reduce((s, v) => s + v, 0) };
  }

  /** Мастер создания — окно «Реестр Империума» (module/apps/chargen.mjs). */
  async _showCreationWizard() { (await import("../../../apps/chargen.mjs")).openCharGen(this); }

  /** Перевод строки навыков на русский (для окна мастера создания). */
  _ruSkills(str) { return ruSkillString(str); }
}
