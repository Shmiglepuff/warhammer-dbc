import { nextModifier,skillRoll } from "../../necrons/reactions.mjs";
import { bloodPenalty } from "../../helpers/elite-blood.mjs";
// module/sheets/character/rolls.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { talentTestMods, talentMentions, talentRerolls } from "../../constants/talent-mechanics.mjs";
import { getCommandModifiers } from "../../combat/command.mjs";
import { collectItemSkillBonuses } from "../../combat/armor-mods.mjs";
import { testNotes, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { Dialog } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";
import { resolveChatIcon } from "../../helpers/hud-icons.mjs";
import { hasHomeworld } from "../../constants/homeworlds.mjs";

export const SCHOLA_WP_NOTE = "Закалка (Схола): штрафы W ополовинены";

/** Максимальное число ассистентов в тесте: стандартно 2 (стр. 25), Промышленный мир («Ну-ка вместе») — до 3. */
export function maxAssistantsForActor(actor) {
  return hasHomeworld(actor, "industrial") ? 3 : 2;
}

/** Варианты числа ассистентов для диалога теста: [0, 1, 2] или [0, 1, 2, 3] для Промышленного мира. */
export function assistantOptionsForActor(actor) {
  const max = maxAssistantsForActor(actor);
  return Array.from({ length: max + 1 }, (_, i) => i);
}

/**
 * Схола Прогениум («Закалка»): ополовинивает любые действующие отрицательные штрафы
 * к тестам Воли (W), например −30 → −15, −20 → −10, −10 → −5.
 */
export function applyScholaWillpowerHalving(actor, charKey, modifier = 0, fatiguePenalty = 0) {
  const modIn = Number(modifier) || 0;
  const fatIn = Number(fatiguePenalty) || 0;
  if (!hasHomeworld(actor, "schola") || String(charKey || "").toLowerCase() !== "wp") {
    return { modifier: modIn, fatiguePenalty: fatIn, applied: false, saved: 0 };
  }
  const modOut = modIn < 0 ? Math.ceil(modIn / 2) : modIn;
  const fatOut = fatIn < 0 ? Math.ceil(fatIn / 2) : fatIn;
  const saved = (modOut - modIn) + (fatOut - fatIn);
  return { modifier: modOut, fatiguePenalty: fatOut, applied: saved > 0, saved };
}

/** Ситуативные чекбоксы родного мира для окна теста навыка/характеристики. */
export function homeworldTestMods(actor, { skillKey = "", charKey = "" } = {}) {
  if (!actor) return [];
  const sk = String(skillKey || "");
  const ck = String(charKey || "").toLowerCase();
  const out = [];
  if (hasHomeworld(actor, "frontier") && sk === "techUse") {
    out.push(
      { talent: "Пограничный мир", label: "Модификация оружия (Пограничный)", mod: 20, adv: false, deg: 0, degX2: false, auto: false },
      { talent: "Пограничный мир", label: "Ремонт своих вещей (Пограничный)", mod: 10, adv: false, deg: 0, degX2: false, auto: false }
    );
  }
  if (hasHomeworld(actor, "hive") && sk === "navigation") {
    out.push({ talent: "Мир-улей", label: "Navigate (Surface) в помещении (Мир-улей)", mod: 20, adv: false, deg: 0, degX2: false, auto: false });
  }
  if (hasHomeworld(actor, "highborn") && sk === "command") {
    out.push({ talent: "Знать", label: "Прямые подчинённые (Знать)", mod: 5, adv: false, deg: 0, degX2: false, auto: false });
  }
  if (hasHomeworld(actor, "voidborn") && (sk === "acrobatics" || sk === "athletics" || ["ag", "s", "t"].includes(ck))) {
    out.push({ talent: "Пустота", label: "Против вращения в невесомости (Пустота)", mod: 20, adv: false, deg: 0, degX2: false, auto: false });
  }
  if (hasHomeworld(actor, "pleasure") && ck === "t") {
    out.push({ talent: "Мир Удовольствий", label: "Тест Зависимости (Мир Удовольствий)", mod: 10, adv: false, deg: 0, degX2: false, auto: false });
  }
  return out;
}

/** Модификаторы теста из активных модификаций брони (`effects.skillBonuses`) и снаряжения/инструментов (`system.bonuses`). */
export function itemBonusTestMods(actor, { skillKey = "", spec = "", charKey = "" } = {}) {
  const res = collectItemSkillBonuses(actor, { skill: skillKey, spec, charKey });
  const out = [];
  for (const m of res.flatMods) {
    out.push({
      talent: m.source,
      label: m.label,
      mod: m.value,
      adv: false,
      deg: 0,
      degX2: false,
      auto: true,
      note: m.note || ""
    });
  }
  for (const m of res.condMods) {
    out.push({
      talent: m.source,
      label: m.label,
      mod: m.value,
      adv: false,
      deg: 0,
      degX2: false,
      auto: false,
      note: m.note || ""
    });
  }
  return out;
}

// Английские имена навыков (как в тексте талантов) — для памяток «упоминает навык».
const SKILL_EN = { acrobatics: "Acrobatics", athletics: "Athletics", awareness: "Awareness", charm: "Charm",
  command: "Command", commerce: "Commerce", deceive: "Deceive", dodge: "Dodge", inquiry: "Inquiry",
  interrogate: "Interrogate", intimidate: "Intimidate", logic: "Logic", medicae: "Medicae", parry: "Parry",
  psyniscience: "Psyniscience", scrutiny: "Scrutiny", security: "Security", sleightOfHand: "Sleight of Hand",
  stealth: "Stealth", survival: "Survival", techUse: "Tech-Use", commonLore: "Common Lore",
  forbiddenLore: "Forbidden Lore", scholasticLore: "Scholastic Lore", linguistics: "Linguistics",
  navigation: "Navigation", operate: "Operate", trade: "Trade" };

/** Ключ навыка по подписи броска («Медика», «Общие знания: Империум»). */
export function skillKeyFromLabel(label) {
  const l = String(label || "").replace(/^[^\p{L}]+/u, "").split(":")[0].trim().toLowerCase();
  for (const [k, d] of [...Object.entries(SKILLS_DEF), ...Object.entries(GROUP_SKILLS_DEF)])
    if (d.label.toLowerCase() === l) return k;
  if (/tech-use|техпольз/i.test(label)) return "techUse";
  if (/пси.?чуть|психонаук/i.test(label)) return "psyniscience";
  return "";
}

export class RollMixin {
  // Блок «Таланты» окна теста: модификаторы из реестра (галочки; безусловные
  // отмечены), памятки о перебросах и таланты, упоминающие навык (стр. 60-110).
  _talentTestBlock(ctx) {
    const mods = [...talentTestMods(this.actor, ctx)];
    // Командование (стр. 51–52): подтягиваем активную Короткую Команду (кроме пси/техно/социальных тестов).
    try {
      const sk = ctx.skillKey || "";
      const isPsyOrTech = ["psyniscience", "techUse"].includes(sk);
      const isSocial = ["charm", "deceive", "inquiry", "commerce", "interrogate"].includes(sk);
      const cmd = getCommandModifiers(this.actor, { kind: sk ? "skill" : "char", skillKey: sk, charKey: ctx.charKey || "", isPsyOrTech, isSocial });
      if (cmd.bonus > 0) {
        mods.unshift({ talent: "Командование", label: `Командование: ${cmd.bonusSource}`, mod: cmd.bonus, adv: false, deg: 0, degX2: false, auto: true });
      }
    } catch (e) { console.warn("warhammer-dbc | talentTestBlock command modifiers:", e); }
    mods.push(...homeworldTestMods(this.actor, ctx));
    mods.push(...itemBonusTestMods(this.actor, ctx));
    const mentions = ctx.skillKey ? talentMentions(this.actor, { en: SKILL_EN[ctx.skillKey], ru: (SKILLS_DEF[ctx.skillKey] || GROUP_SKILLS_DEF[ctx.skillKey])?.label }) : [];
    const rerolls = talentRerolls(this.actor);
    if (!mods.length && !mentions.length && !rerolls.length) return "";
    const fx = (m) => [m.mod ? `${m.mod > 0 ? "+" : ""}${m.mod}` : "", m.adv ? "Преимущество" : "", m.dis ? "Помеха" : "", m.deg ? `+${m.deg} Усп.` : "", m.degX2 ? "Успехи ×2" : ""].filter(Boolean).join(", ");
    return `
      <div class="roll-dlg-talents">
        <div class="roll-dlg-tal-head">Таланты</div>
        ${mods.map(m => m.note && !m.mod && !m.adv && !m.dis && !m.deg && !m.degX2
          ? `<div class="roll-dlg-tal-note">${esc(m.talent)}: ${esc(m.note)}</div>`
          : `<label class="roll-dlg-tal"><input type="checkbox" class="tal-mod" data-mod="${m.mod}" data-adv="${m.adv ? 1 : 0}" data-dis="${m.dis ? 1 : 0}"
               data-deg="${m.deg}" data-degx2="${m.degX2 ? 1 : 0}" data-name="${esc(m.talent)}" data-alt="${esc(m.group || "")}" data-cap="${esc(m.cap || "")}" ${m.auto ? "checked" : ""}/>
               <span>${esc(m.label)}</span> <b>${fx(m)}</b></label>`).join("")}
        ${rerolls.length ? `<details class="roll-dlg-tal-more"><summary>Перебросы (${rerolls.length})</summary>${rerolls.map(r => `<div class="roll-dlg-tal-note">${esc(r)}</div>`).join("")}</details>` : ""}
        ${mentions.length ? `<details class="roll-dlg-tal-more"><summary>Упоминают навык (${mentions.length})</summary>${mentions.map(m => `<div class="roll-dlg-tal-note" data-tooltip="${esc(m.text)}">${esc(m.name)}</div>`).join("")}</details>` : ""}
      </div>`;
  }

  _showSkillRollDialog(label, baseTotal, defaultChar, hideCharSelect = false, ctx = {}) {
    // Окно теста (DialogV2, когитатор): шапка с порогом и расшифровкой, плитки характеристик,
    // шкала сложности (стр. 25), режим броска, ассистенты, таланты. Возвращает прежний объект.
    const chars = this.actor.system.characteristics || {};
    const defaultCharTotal = chars[defaultChar]?.total ?? 0;
    const rankBonus = baseTotal - defaultCharTotal;
    const isSkill = !!ctx.skillKey || rankBonus !== 0;
    const DIFF = [[60, "Тривиальная"], [50, "Элементарная"], [40, "Простая"], [30, "Лёгкая"], [20, "Рутинная"], [10, "Обычная"], [0, "Непростая"],
                  [-10, "Трудная"], [-20, "Тяжёлая"], [-30, "Очень тяжёлая"], [-40, "Изнурительная"], [-50, "Карающая"], [-60, "Адская"]];
    const sgn = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");
    const assistOpts = assistantOptionsForActor(this.actor);
    const assistTip = assistOpts.length > 3
      ? "Каждый ассистент: +10 и +1 Успех при успехе (Промышленный мир «Ну-ка вместе»: допускается до 3 ассистентов)."
      : "Каждый ассистент: +10 и +1 Успех при успехе; обычно не больше двух (стр. 25).";
    const charTiles = Object.entries(CHARACTERISTICS).filter(([k]) => chars[k]).map(([k, m]) =>
      `<label class="wt-char ${k === defaultChar ? "on" : ""}" data-tooltip="${esc(m.label)}"><input type="radio" name="wt-char" value="${k}" ${k === defaultChar ? "checked" : ""}/><small>${esc(m.abbr)}</small><b>${chars[k]?.total ?? 0}</b></label>`).join("");
    const diffPills = DIFF.map(([v, l]) => `<label class="wt-diff ${v > 0 ? "easy" : v < 0 ? "hard" : "zero"}" data-tooltip="${esc(l)} (${sgn(v)})"><input type="radio" name="wt-diff" value="${v}" ${v === 0 ? "checked" : ""}/><b>${sgn(v)}</b><small>${esc(l)}</small></label>`).join("");
    const content = `
      <div class="wt-form">
        <div class="wt-head">
          <span class="wt-ico"><img src="${esc(resolveChatIcon({ cat: "roll", title: label }))}" alt=""/></span>
          <div class="wt-title"><b>${esc(label)}</b><small>${isSkill ? `Навык${rankBonus ? ` · ранг ${sgn(rankBonus)}` : ""}` : "Характеристика"}</small></div>
          <div class="wt-dial" data-tooltip="Итоговый порог теста"><small>ПОРОГ</small><b id="wt-total">${baseTotal}</b></div>
        </div>
        <div class="wt-break" id="wt-break"></div>
        ${hideCharSelect ? "" : `<div class="wt-lbl">Характеристика</div><div class="wt-chars">${charTiles}</div>`}
        <div class="wt-lbl">Сложность</div>
        <div class="wt-diffs">${diffPills}</div>
        <div class="wt-row3">
          <label class="wt-base-field"><span class="wt-lbl">База теста</span><input id="skill-target" type="number" value="${baseTotal}"/></label>
          <div class="wt-mod-field"><span class="wt-lbl">Доп. модификатор</span>
            <div class="wt-mod-box">
              <button type="button" class="wt-nudge neg" data-nudge="-10" data-tooltip="−10 к модификатору">−10</button>
              <button type="button" class="wt-nudge neg" data-nudge="-5" data-tooltip="−5 к модификатору">−5</button>
              <input id="skill-modifier" type="number" value="${Number(ctx.preset) || 0}" aria-label="Доп. модификатор"/>
              <button type="button" class="wt-nudge pos" data-nudge="5" data-tooltip="+5 к модификатору">+5</button>
              <button type="button" class="wt-nudge pos" data-nudge="10" data-tooltip="+10 к модификатору">+10</button>
            </div>
          </div>
          <div class="wt-assist-field"><span class="wt-lbl" data-tooltip="${esc(assistTip)}">Ассистенты</span>
            <div class="wt-seg${assistOpts.length >= 4 ? " wt-seg-4" : ""}">${assistOpts.map(n => `<label><input type="radio" name="wt-assist" value="${n}" ${n === 0 ? "checked" : ""}/><span>${n ? `+${n * 10}` : "нет"}</span></label>`).join("")}</div></div>
        </div>
        <div><span class="wt-lbl" data-tooltip="Два броска: лучший (Преимущество) или худший (Помеха); вместе гасятся (стр. 26).">Бросок</span>
          <div class="wt-seg wt-mode">
            <label><input type="radio" name="wt-mode" value="normal" checked/><span><i class="wh-gi gi-d10"></i>Обычный</span></label>
            <label class="adv"><input type="radio" name="wt-mode" value="adv"/><span><i class="wh-gi gi-upgrade"></i>Преимущество</span></label>
            <label class="dis"><input type="radio" name="wt-mode" value="dis"/><span><i class="wh-gi gi-falling"></i>Помеха</span></label>
          </div></div>
        <div id="wt-talents-wrap">${this._talentTestBlock({ skillKey: ctx.skillKey || "", spec: ctx.spec || "", charKey: ctx.charKey || defaultChar })}</div>
      </div>`;

    const holder = document.createElement("div");
    holder.innerHTML = content;
    let charKey = defaultChar;
    const read = (root) => {
      const q = (sel) => root.querySelector(sel);
      const tal = { mod: 0, adv: false, dis: false, deg: 0, degX2: false, names: [] };
      let prefectus = 0;
      root.querySelectorAll(".tal-mod:checked").forEach(cb => {
        const amount = parseInt(cb.dataset.mod) || 0;
        if (cb.dataset.cap === "prefectus") prefectus += amount;
        else tal.mod += amount;
        tal.deg += parseInt(cb.dataset.deg) || 0;
        if (cb.dataset.adv === "1") tal.adv = true;
        if (cb.dataset.dis === "1") tal.dis = true;
        if (cb.dataset.degx2 === "1") tal.degX2 = true;
        tal.names.push(cb.dataset.name);
      });
      tal.mod += Math.min(20, prefectus);
      const diffEl = q("input[name='wt-diff']:checked");
      const diff = parseInt(diffEl?.value) || 0;
      const diffLabel = DIFF.find(([v]) => v === diff)?.[1] || "";
      const mod = parseInt(q("#skill-modifier")?.value) || 0;
      let mode = q("input[name='wt-mode']:checked")?.value || "normal";
      let advN = (mode === "adv" ? 1 : 0) + (tal.adv ? 1 : 0);
      let disN = (mode === "dis" ? 1 : 0) + (tal.dis ? 1 : 0);
      mode = (advN > 0 && disN === 0) ? "adv" : ((disN > 0 && advN === 0) ? "dis" : "normal");
      return { charKey, target: parseInt(q("#skill-target")?.value) || 0, diff, diffLabel, mod, tal, mode,
        assistants: Math.max(0, parseInt(q("input[name='wt-assist']:checked")?.value) || 0) };
    };
    const wire = (dialog) => {
      const root = dialog.element;
      const upd = ev => {
        const input = ev?.target;
        if (input?.checked && input.dataset?.alt) {
          for (const other of root.querySelectorAll(".tal-mod:checked")) {
            if (other !== input && other.dataset.alt === input.dataset.alt) other.checked = false;
          }
        }
        const r = read(root);
        const rawFat = this._getFatiguePenalty?.(charKey) || 0;
        const rawModSum = r.diff + r.mod + r.tal.mod;
        const schola = applyScholaWillpowerHalving(this.actor, charKey, rawModSum, rawFat);
        const fat = schola.fatiguePenalty;
        const scholaModGain = schola.modifier - rawModSum;
        const haem = String(charKey).toLowerCase() === "t" ? bloodPenalty(this.actor.system) : 0;
        const armorAg = String(charKey).toLowerCase() === "ag" ? (Number(this.actor.system.armorQualityMods?.agiMod) || 0) : 0;
        const parts = [[CHARACTERISTICS[charKey]?.abbr || charKey, r.target, true], ["сложность", r.diff], ["мод.", r.mod], ["таланты", r.tal.mod], ["Закалка (Схола)", scholaModGain], ["ассистенты", r.assistants * 10], ["броня (Poor.Q)", armorAg], ["усталость", fat], ["обескровливание", haem]];
        const total = parts.reduce((s2, [, v]) => s2 + (Number(v) || 0), 0);
        root.querySelector("#wt-total").textContent = total;
        root.querySelector(".wt-dial")?.classList.toggle("low", total <= 0);
        root.querySelector("#wt-break").innerHTML = parts.filter(([, v, base]) => base || v).map(([l, v, base]) => `<span class="${base ? "base" : v > 0 ? "good" : "bad"}">${esc(l)} ${base ? v : sgn(v)}</span>`).join("")
          + (r.mode !== "normal" ? `<span class="${r.mode === "adv" ? "good" : "bad"}">${r.mode === "adv" ? "Преимущество" : "Помеха"}</span>` : "");
        root.querySelectorAll(".wt-diff, .wt-char, .wt-seg label").forEach(l => l.classList.toggle("on", !!l.querySelector("input")?.checked));
      };
      root.querySelectorAll("input[name='wt-char']").forEach(inp => inp.addEventListener("change", () => {
        charKey = inp.value;
        root.querySelector("#skill-target").value = (chars[charKey]?.total ?? 0) + rankBonus;
        const talWrap = root.querySelector("#wt-talents-wrap");
        if (talWrap) {
          talWrap.innerHTML = this._talentTestBlock({ skillKey: ctx.skillKey || "", spec: ctx.spec || "", charKey });
          talWrap.querySelectorAll("input, select").forEach(el => {
            el.addEventListener("input", upd);
            el.addEventListener("change", upd);
          });
        }
        upd();
      }));
      root.querySelectorAll(".wt-nudge[data-nudge]").forEach(btn => btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        const inp = root.querySelector("#skill-modifier");
        if (!inp) return;
        inp.value = (parseInt(inp.value, 10) || 0) + (parseInt(btn.dataset.nudge, 10) || 0);
        upd();
      }));
      root.querySelectorAll("input, select").forEach(el => el.addEventListener("input", upd));
      root.querySelectorAll("input, select").forEach(el => el.addEventListener("change", upd));
      upd();
      requestAnimationFrame(() => {
        const rect = dialog?.element?.getBoundingClientRect?.();
        const maxH = Math.max(320, (window.innerHeight || 900) - 24);
        if (!rect) return;
        const safeTop = Math.max(12, Math.min(Number(dialog.position?.top ?? rect.top) || 12, Math.max(12, (window.innerHeight || 900) - Math.min(rect.height, maxH) - 12)));
        if (rect.height > maxH + 1 || safeTop !== (dialog.position?.top ?? rect.top)) {
          dialog.setPosition?.({ top: safeTop, height: rect.height > maxH ? maxH : "auto" });
        }
      });
    };
    return foundry.applications.api.DialogV2.wait({
      window: { title: `Проверка: ${label}`, icon: "fa-solid fa-dice-d20", resizable: true },
      classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-test-dialog"],
      position: { width: 616, height: "auto" },
      content: holder,
      buttons: [
        { action: "roll", label: "Бросок!", icon: "fa-solid fa-dice-d20", default: true, class: "wt-roll",
          callback: (_ev, _btn, dialog) => {
            const r = read(dialog.element);
            return {
              charKey: r.charKey, target: r.target,
              modifier: r.diff + r.mod + r.tal.mod,
              diff: r.diff, diffLabel: r.diffLabel, manualMod: r.mod,
              mode: r.mode, tal: r.tal, assistants: r.assistants
            };
          } },
        { action: "cancel", label: "Отмена", icon: "fa-solid fa-xmark", type: "button", class: "wt-cancel", callback: () => null }
      ],
      render: (_ev, dialog) => wire(dialog),
      rejectClose: false
    }).then(r => (r && typeof r === "object") ? r : null);
  }

  /** Собирает безусловные (auto: true) бонусы талантов и Командования для быстрого броска (Shift+Клик). */
  _autoTalentSummary(ctx) {
    const mods = [...talentTestMods(this.actor, ctx)];
    try {
      const sk = ctx.skillKey || "";
      const isPsyOrTech = ["psyniscience", "techUse"].includes(sk);
      const isSocial = ["charm", "deceive", "inquiry", "commerce", "interrogate"].includes(sk);
      const cmd = getCommandModifiers(this.actor, { kind: sk ? "skill" : "char", skillKey: sk, charKey: ctx.charKey || "", isPsyOrTech, isSocial });
      if (cmd.bonus > 0) {
        mods.unshift({ talent: "Командование", label: `Командование: ${cmd.bonusSource}`, mod: cmd.bonus, adv: false, deg: 0, degX2: false, auto: true });
      }
    } catch (e) { console.warn("warhammer-dbc | autoTalentSummary command modifiers:", e); }
    mods.push(...itemBonusTestMods(this.actor, ctx));
    const tal = { mod: 0, adv: false, dis: false, deg: 0, degX2: false, names: [] };
    for (const m of mods) {
      if (!m.auto) continue;
      if (!m.mod && !m.adv && !m.dis && !m.deg && !m.degX2) continue;
      tal.mod += Number(m.mod) || 0;
      tal.deg += Number(m.deg) || 0;
      if (m.adv) tal.adv = true;
      if (m.dis) tal.dis = true;
      if (m.degX2) tal.degX2 = true;
      tal.names.push(m.talent);
    }
    return tal;
  }

  _formatModBreakdown(result, effMod) {
    const parts = [];
    const sgn = (n) => (n >= 0 ? `+${n}` : `${n}`);
    if (result?.diff) parts.push(`${sgn(result.diff)} (${esc(result.diffLabel || "сложность")})`);
    if (result?.manualMod) parts.push(`${sgn(result.manualMod)} (мод.)`);
    if (result?.tal?.mod) parts.push(`${sgn(result.tal.mod)} (таланты/снаряжение)`);
    if (!parts.length && effMod) parts.push(`${sgn(effMod)}`);
    return parts.length ? ` ${parts.join(" ")}` : "";
  }

  // ── Бросок навыка ─────────────────────────────────────────────────────────

  async _rollSkill(label, baseTotal, defaultChar, { fast = false, preset = 0 } = {}) {
    const colonIdx = String(label || "").indexOf(":");
    const spec = colonIdx >= 0 ? String(label).slice(colonIdx + 1).trim() : "";
    const ctx = { skillKey: skillKeyFromLabel(label), spec, charKey: defaultChar, preset };
    let result;
    if (fast) {
      const tal = this._autoTalentSummary(ctx);
      const fastMode = (tal.adv && !tal.dis) ? "adv" : ((tal.dis && !tal.adv) ? "dis" : "normal");
      result = { charKey: defaultChar, target: baseTotal, modifier: tal.mod, diff: 0, diffLabel: "", manualMod: 0, mode: fastMode, tal, assistants: 0 };
    } else {
      result = await this._showSkillRollDialog(label, baseTotal, defaultChar, false, ctx);
    }
    if (!result) return;
    const { target, modifier } = result;
    const charKey  = result.charKey || defaultChar;

    // Усталость считается по ФАКТИЧЕСКОЙ характеристике теста (T/Inf освобождены).
    const rawFatigue = this._getFatiguePenalty(charKey);
    // Схола Прогениум («Закалка»): штрафы к тестам W ополовиниваются.
    const schola = applyScholaWillpowerHalving(this.actor, charKey, modifier, rawFatigue);
    const effMod = schola.modifier;
    const fatiguePenalty = schola.fatiguePenalty;
    // Обескровливание (стр. 43): −5 к тестам T за каждый уровень.
    const haemPenalty = String(charKey).toLowerCase() === "t" ? bloodPenalty(this.actor.system) : 0;
    // Броня Poor.Q (стр. 165): −10 на тесты Ловкости.
    const armorAgMod = String(charKey).toLowerCase() === "ag" ? (Number(this.actor.system.armorQualityMods?.agiMod) || 0) : 0;

    // Мод препаратов уже входит в target (через char.total → итог навыка)
    const assist   = result.assistants || 0;
    const eff      = target + effMod + fatiguePenalty + haemPenalty + armorAgMod + 10 * assist + await nextModifier(this.actor);
    const charAbbr = CHARACTERISTICS[charKey]?.abbr ?? charKey;
    const rollMode = chatMode();
    // Стр. 25-26: 1–5/96+ — крит., Предел ≤0 — провал, Unnatural +½X Успеха,
    // Преимущество/Помеха, ассистенты.
    const test     = await skillRoll(this.actor,eff, { ...testOpts(this.actor, charKey), mode: result.mode, assistants: assist });
    const roll     = test.roll;
    const rv       = roll.total;
    const deg      = this._applyTalentDeg(test, result.tal);
    const outcome  = (test.success
      ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
      : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`) + testNotes(test);
    const modStr   = this._formatModBreakdown(result, effMod);

    const messageData = applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${esc(label)}${fast ? ` <span class="wh-fast-tag" data-tooltip="Быстрый бросок (Shift+клик)">[⚡]</span>` : ""}</div>
          <div class="roll-threshold">
            ${charAbbr}: <b>${target}</b>${modStr}
            ${armorAgMod !== 0 ? ` ${armorAgMod} (Броня Poor.Q)` : ""}
            ${fatiguePenalty !== 0 ? ` − ${-fatiguePenalty} (😓 Усталость)` : ""}
            ${haemPenalty !== 0 ? ` − ${-haemPenalty} (Обескровливание)` : ""}
            ${assist ? ` + ${10 * assist} (ассистенты: ${assist})` : ""}
            → Порог: <b>${eff}</b>
            ${schola.applied ? ` · ${esc(SCHOLA_WP_NOTE)}` : ""}
          </div>
          ${result.tal?.names.length ? `<div class="roll-threshold" style="font-size:0.82em;">Таланты: ${result.tal.names.map(esc).join(", ")}</div>` : ""}
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${outcome}</div>
        </div>`,
      rolls: test.rolls,
      sound: CONFIG.sounds.dice,
      flags: {
        "warhammer-dbc": {
          charKey,
          testMeta: {
            charKey,
            threshold: eff,
            assistants: assist,
            talDeg: Number(result.tal?.deg) || 0,
            talDegX2: Boolean(result.tal?.degX2)
          }
        }
      }
    }, rollMode);

    await ChatMessage.create(messageData);
  }

  async _rollCharacteristic(label, abbr, threshold, charKey, hideCharSelect = false, { fast = false, preset = 0 } = {}) {
    let result;
    if (fast) {
      const tal = this._autoTalentSummary({ charKey });
      const fastMode = (tal.adv && !tal.dis) ? "adv" : ((tal.dis && !tal.adv) ? "dis" : "normal");
      result = { charKey, target: threshold, modifier: tal.mod, diff: 0, diffLabel: "", manualMod: 0, mode: fastMode, tal, assistants: 0 };
    } else {
      result = await this._showSkillRollDialog(label, threshold, charKey, hideCharSelect, { charKey, preset });
    }
    if (!result) return;
    const { target, modifier } = result;
    const key = result.charKey || charKey;

    const rawFatigue = this._getFatiguePenalty(key);
    // Схола Прогениум («Закалка»): штрафы к тестам W ополовиниваются.
    const schola = applyScholaWillpowerHalving(this.actor, key, modifier, rawFatigue);
    const effMod = schola.modifier;
    const fatiguePenalty = schola.fatiguePenalty;
    // Обескровливание (стр. 43): −5 к тестам T за каждый уровень.
    const haemPenalty = String(key).toLowerCase() === "t" ? bloodPenalty(this.actor.system) : 0;
    // Броня Poor.Q (стр. 165): −10 на тесты Ловкости.
    const armorAgMod = String(key).toLowerCase() === "ag" ? (Number(this.actor.system.armorQualityMods?.agiMod) || 0) : 0;

    // Мод препаратов уже входит в target (через char.total)
    const assist   = result.assistants || 0;
    const eff      = target + effMod + fatiguePenalty + haemPenalty + armorAgMod + 10 * assist + await nextModifier(this.actor);
    const effAbbr  = CHARACTERISTICS[key]?.abbr ?? abbr;
    const rollMode = chatMode();
    const test     = await skillRoll(this.actor,eff, { ...testOpts(this.actor, key), mode: result.mode, assistants: assist });
    const roll     = test.roll;
    const rv       = roll.total;
    const deg      = this._applyTalentDeg(test, result.tal);
    const outcome  = (test.success
      ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
      : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`) + testNotes(test);
    const modStr   = this._formatModBreakdown(result, effMod);

    const messageData = applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${esc(effAbbr)} — ${esc(label)}${fast ? ` <span class="wh-fast-tag" data-tooltip="Быстрый бросок (Shift+клик)">[⚡]</span>` : ""}</div>
          <div class="roll-threshold">
            Цель: <b>${target}</b>${modStr}
            ${armorAgMod !== 0 ? ` ${armorAgMod} (Броня Poor.Q)` : ""}
            ${fatiguePenalty !== 0 ? ` − ${-fatiguePenalty} (😓 Усталость)` : ""}
            ${haemPenalty !== 0 ? ` − ${-haemPenalty} (Обескровливание)` : ""}
            ${assist ? ` + ${10 * assist} (ассистенты: ${assist})` : ""}
            → Порог: <b>${eff}</b>
            ${schola.applied ? ` · ${esc(SCHOLA_WP_NOTE)}` : ""}
          </div>
          ${result.tal?.names.length ? `<div class="roll-threshold" style="font-size:0.82em;">Таланты: ${result.tal.names.map(esc).join(", ")}</div>` : ""}
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${outcome}</div>
        </div>`,
      rolls: test.rolls,
      sound: CONFIG.sounds.dice,
      flags: {
        "warhammer-dbc": {
          charKey: key,
          testMeta: {
            charKey: key,
            threshold: eff,
            assistants: assist,
            talDeg: Number(result.tal?.deg) || 0,
            talDegX2: Boolean(result.tal?.degX2)
          }
        }
      }
    }, rollMode);

    await ChatMessage.create(messageData);
  }

  _degWord(n) { return _degWord(n); }

  /** Доп. Успехи от талантов (только при Успехе): ×2, затем +N. */
  _applyTalentDeg(test, tal) {
    if (!test.success || !tal) return test.deg;
    let d = test.deg;
    if (tal.degX2) d *= 2;
    d += tal.deg || 0;
    test.deg = d;
    return d;
  }

  // ── Тест Зависимости ───────────────────────────────────────────────────────
}
