// module/sheets/character/psy-dialog.mjs
// Диалог манифестации психосилы и синхронизированный живой предпросмотр (через computePsyManifestPlan).

import { PSY_DISCIPLINES } from "../../constants/disciplines.mjs";
import { ASTRO_DISTANCES, ASTRO_INTERFERENCE, PSY_NATURES, PSY_PATHS, PSY_POWER_TYPES } from "../../constants/psyker.mjs";
import { AELDARI_RACES, isImperialLoyalist } from "../../constants/races.mjs";
import { esc } from "../../helpers/html.mjs";
import { toadFailK, toadSplitOn } from "../../helpers/toad-rules.mjs";
import { peekLoyalEngineCharge } from "../../loyalists/engine.mjs";
import { evaluateActorWarpZones } from "../../regions/tactical-regions.mjs";
import { isActorPariah } from "../../automation/combat/chat-actions/psy-defense.mjs";
import { Dialog } from "./shared.mjs";
import {
  WORLD_SINGER_BIOMES,
  checkPsySustainAllowance,
  computePsyManifestPlan,
  computeSigilliteRuneCastCost,
  drukhariPsyPainMods,
  getAvailablePsyPaths,
  hasEldarLinguistics10,
  isAncientMasteryCaster,
  isSigilliteFollower,
  resolvePsyCastAttr,
  sigilliteRunePurchaseInfo,
  validateRunePowerWay,
  worldSingerMusicianThreshold
} from "./psy-rules.mjs";

const parseIdx = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : -1;
};

const PSY_SIGIL_STD  = "systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod-psy.webp";
const PSY_SIGIL_RUNE = "systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy-sigillite.webp";

export function showManifestDialog(sheet, item) {
  const sys = item.system;
  const psy = sheet.actor.system.psyker || {};
  const isEldar = isAncientMasteryCaster(sheet.actor);
  const isAeldariRace = AELDARI_RACES.includes(sheet.actor.system.race);
  const nature = isEldar ? "ancientMastery" : (psy.class || "bound");

  if (sheet.actor.system?.implantBlocksPsy || isActorPariah(sheet.actor)) {
    const pariahOnly = isActorPariah(sheet.actor) && !sheet.actor.system?.implantBlocksPsy && !sheet.actor.system?.implantPariah;
    ui.notifications.error(pariahOnly
      ? "Манифестация невозможна: Пария (Неприкасаемый) полностью лишён психического дара."
      : "Манифестация невозможна: установленный имплант (Ментальная Цитадель / Нуль-Паразит) или природа Парии полностью блокирует психосилы.");
    return;
  }
  if (isImperialLoyalist(sheet.actor) && !isAeldariRace && sys.discipline === "highSorcery") {
    ui.notifications.error("Запретная дисциплина: Высшее Колдовство полностью недоступно лоялистам (Книга Трона Revised, стр. 132).");
    return;
  }
  const sustainCheck = checkPsySustainAllowance(sheet.actor);
  const rawCurPR = sustainCheck.currentRating;
  const maxPR = Math.max(0, rawCurPR);
  const basePRNum = Math.max(1, Number(psy.rating) || 1);
  const warpZone = evaluateActorWarpZones(sheet.actor);
  const inNullField = !!sheet.actor.system.conditions?.nullField || warpZone.nullField;
  const nullStrength = Number(sheet.actor.getFlag?.("warhammer-dbc", "nullFieldStrength")) || 6;
  if (!sustainCheck.allowed) {
    ui.notifications.warn(`Невозможно манифестировать «${item.name}»: текущий Пси-Рейтинг (тPR) равен 0 (все ${psy.sustain || 0} PR уходят на поддержание).`);
    return;
  }

  const minPR = 1;
  const cast = typeof sheet._resolvePsyCastAttr === "function"
    ? sheet._resolvePsyCastAttr(sys)
    : resolvePsyCastAttr(sheet.actor, sys);
  const charAbbr = cast.abbr;
  const charVal = cast.val;

  const isWorldSinger = sys.discipline === "worldSinger";
  const isWarlockOrSpirit = sys.discipline === "warlock" || sys.discipline === "spiritSeer";
  const musicianInfo = isWorldSinger ? worldSingerMusicianThreshold(sheet.actor) : null;
  const defaultNoLang = isWarlockOrSpirit && !hasEldarLinguistics10(sheet.actor);
  const drukhariPain = drukhariPsyPainMods(sheet.actor);

  let prOptions = "";
  const top = Math.max(1, isEldar && rawCurPR <= 0 ? basePRNum : maxPR);
  const defaultPrSel = (isEldar && rawCurPR <= 0) ? 1 : top;
  for (let p = minPR; p <= top; p++) {
    prOptions += `<option value="${p}" ${p === defaultPrSel ? "selected" : ""}>${p}</option>`;
  }
  const prWarn = rawCurPR <= 0
    ? `<div class="pm-warn">${esc(sustainCheck.warning || `тPR = ${rawCurPR}: 1 непоглощаемый E/ход до 0 Ран.`)}</div>`
    : (psy.sustain ? `<div class="pm-note">тPR ${rawCurPR} = бPR ${psy.rating || 0} − ${psy.sustain} на поддержание.</div>` : "");

  const isSigRunePower = Boolean(sys.sigilliteRune);
  const availablePaths = getAvailablePsyPaths(sheet.actor, item);
  const defaultPathKey = (isSigRunePower && availablePaths.some(([k]) => k === "sigilliteRunes"))
    ? "sigilliteRunes"
    : "";
  const pathOptions = availablePaths.map(([k, p]) =>
    `<option value="${k}" ${k === defaultPathKey ? "selected" : ""}>${esc(p.label)}</option>`).join("");

  const profiles = sys.profiles || [];
  const variants = sys.variants || [];
  const X_VAR_RE = /(?<![A-Za-zА-Яа-яЁё0-9])X(?![A-Za-zА-Яа-яЁё0-9])/;
  const usesXVar = [
    sys.damage, sys.penFormula, sys.charDamageFormula,
    ...(sys.weaponProps || []).map(p => p?.rating),
    ...profiles.flatMap(p => [p?.damage, p?.penFormula, p?.propsText, p?.charDamageFormula])
  ].some(v => X_VAR_RE.test(String(v ?? "")));
  const NATx = PSY_NATURES[nature] || PSY_NATURES.bound;
  const nonEldarDiscPen = (!isAeldariRace && (isWorldSinger || isWarlockOrSpirit)) ? -30 : 0;
  const isAstroPow = /Астральн(ая Телепатия|ый Слушатель)|Astral (Telepathy|Listener)|Толкование Снов|Dream Deciphering/i.test(item.name || "");
  const nullWarn = inNullField
    ? `<div class="pm-warn">Нуль-поле (Порог ${nullStrength}): продавливание возможно ТОЛЬКО в Усиленном режиме (Push) при эPR &gt; ${nullStrength} (эффект: эPR−${nullStrength}, мин. 1; +20 к Феноменам).</div>`
    : "";
  const warpZoneWarn = warpZone.active
    ? `<div class="pm-warn">Варп-зона (${esc(warpZone.zones.map(z => z.name).join(", "))}): ${[
        warpZone.veilShift ? `Завеса ${warpZone.veilShift > 0 ? `+${warpZone.veilShift}` : warpZone.veilShift}` : "",
        warpZone.perilsBonus ? `+${warpZone.perilsBonus} к Феноменам/Прорывам` : "",
        warpZone.nullField ? "Нуль-поле активно" : ""
      ].filter(Boolean).join(" · ") || "локальное искажение Имматериума"}.</div>`
    : "";
  const drukhariPainWarn = drukhariPain.active
    ? `<div class="pm-note">Псайкер-Друкхари (${drukhariPain.painPoints} Боли): <b>+${drukhariPain.manifestBonus}</b> к манифестации и <b>+${drukhariPain.phenBonus}</b> к Феноменам (Феномен: 3 Боли / Прорыв: 6 Боли).</div>`
    : "";
  const sigCostBase = computeSigilliteRuneCastCost(sheet.actor, sys, { preparedRune: false });
  const sigCostPrep = computeSigilliteRuneCastCost(sheet.actor, sys, { preparedRune: true });
  const defaultSigFocus = sys.action !== "reaction";
  const defaultSigUnholy = sys.discipline === "thaumaturgy";
  const activeLoyalCharge = peekLoyalEngineCharge(sheet.actor);
  const runeStrikeNote = activeLoyalCharge?.sigilliteRuneStrike && Number(activeLoyalCharge.psyEpr) > 0
    ? `<div class="pm-note">Рунный Удар: <b>+${Number(activeLoyalCharge.psyEpr)} эPR</b> (потрачено ${Number(activeLoyalCharge.runeStrikeSpent) || Number(activeLoyalCharge.psyEpr) * 4} Рун; при провале автовозврат +${sigCostBase.ib} Рун).</div>`
    : "";

  const split = toadSplitOn(), failK = toadFailK();
  const psyMeta = {
    item, isEldar, split, failK, isWorldSinger, isWarlockOrSpirit,
    basePR: Number(psy.rating) || 0,
    powerSys: {
      discipline: sys.discipline || "",
      testChar: sys.testChar || "",
      cor: !!sys.cor,
      divine: !!sys.divine,
      sustainable: !!sys.sustainable
    }
  };

  const worldSingerHtml = isWorldSinger ? `
      <div class="pm-row">
        <label><input id="psy-ws-musician" type="checkbox"/> Trade (Musician) (F) (${musicianInfo.val}) вместо ${esc(charAbbr)} (${charVal})</label>
      </div>
      <div class="pm-row">
        <label>Биом (Мировой Певец)</label>
        <select id="psy-ws-biome" class="pm-input pm-wide">
          ${WORLD_SINGER_BIOMES.map(b => `<option value="${esc(b.key)}" data-mod="${b.mod}">${esc(b.label)}</option>`).join("")}
        </select>
      </div>
      ${nonEldarDiscPen ? `<div class="pm-warn">Не-эльдар (Мировой Певец): постоянный штраф −30 к манифестации.</div>` : ""}
      <div class="pm-note" id="pm-ws-indirect-note">Вне природной местности психосила теряет свойство «Непрямое».</div>` : "";

  const warlockSpiritHtml = isWarlockOrSpirit ? `
      ${nonEldarDiscPen ? `<div class="pm-warn">Не-эльдар (${sys.discipline === "warlock" ? "Варлок" : "Провидец Духов"}): постоянный штраф −30 к манифестации.</div>` : ""}
      <div class="pm-row">
        <label><input id="psy-eldar-no-runes" type="checkbox"/> Без Эльдарских Рун (−10)</label>
      </div>
      <div class="pm-row">
        <label><input id="psy-eldar-no-lang" type="checkbox" ${defaultNoLang ? "checked" : ""}/> Без Linguistics (LamEldannar)+10 (−10)</label>
      </div>` : "";

  const discLabel = (PSY_DISCIPLINES?.[sys.discipline]?.label) || "";
  const typeLabel = (PSY_POWER_TYPES?.[sys.powerType]) || sys.powerType || "";
  const dmgLabel = sys.damage ? ` · урон ${esc(sys.damage)}` : "";

  const startSigVisual = isSigRunePower || defaultPathKey === "sigilliteRunes";
  const content = `
    <div class="wh-psy-manifest">
      <div class="pm-header">
        <span class="pm-sigil ${startSigVisual ? "is-sig" : ""}"><img class="pm-sigil-img" src="${startSigVisual ? PSY_SIGIL_RUNE : PSY_SIGIL_STD}" alt="" decoding="async"/></span>
        <div class="pm-titles">
          <div class="pm-name">${esc(item.name)}</div>
          <div class="pm-sub">${esc([discLabel, typeLabel].filter(Boolean).join(" · "))}${dmgLabel}</div>
        </div>
        <span class="pm-nature" data-tooltip="Природа Дара">${esc(NATx.label || nature)}</span>
      </div>

      <div class="pm-preview">
        <div class="pm-prev-thr-wrap">
          <div class="pm-prev-lbl">Порог психотеста (<span id="pm-char-abbr">${esc(charAbbr)}</span>)</div>
          <div class="pm-prev-thr" id="pm-thr">—</div>
        </div>
        <div class="pm-prev-meta">
          <div class="pm-prev-chip">эPR <b id="pm-epr">—</b></div>
          <div class="pm-prev-chip pm-prev-phen" id="pm-phen">—</div>
        </div>
      </div>

      <div class="pm-modes" role="group" aria-label="Режим">
        <button type="button" class="pm-mode" data-mode="safe" data-tooltip="эPR = ½ mPR (▲). Феномены не вызываются.">Безопасный</button>
        <button type="button" class="pm-mode is-on" data-mode="normal" data-tooltip="эPR = mPR. Феномен при дубле на успехе или 99.">Обычный</button>
        <button type="button" class="pm-mode" data-mode="push" data-tooltip="эPR = mPR + бонус Природы. Феномен гарантирован.">Усиленный</button>
      </div>
      <input type="hidden" id="psy-mode" value="normal"/>

      <div class="pm-row">
        <label>Манифест. PR</label>
        <select id="psy-pr" class="pm-input">${prOptions}</select>
        ${(NATx.pushBonusType === "choice") ? `
        <label class="pm-push-lbl" data-tooltip="Бонус к эPR в Усиленном режиме: +${NATx.pushPhenValue} к Феноменам за каждый пункт (стр. 289)">Усиление</label>
        <select id="psy-push-bonus" class="pm-input">
          ${Array.from({ length: NATx.pushChoiceMax || 4 }, (_, i) => `<option value="${i + 1}">+${i + 1}</option>`).join("")}
        </select>` : ""}
      </div>
      ${prWarn}
      ${nullWarn}
      ${warpZoneWarn}
      ${drukhariPainWarn}
      ${runeStrikeNote}
      ${worldSingerHtml}
      ${warlockSpiritHtml}
      ${split ? `
      <div class="pm-row">
        <label data-tooltip="Опц. правило 3 «Жабьей Книги»: каждый эPR, отданный тесту, даёт +10 к психотесту и не идёт в эффект. PR Усиленного режима всегда дают +5 и идут в эффект.">эPR → тест</label>
        <input id="psy-split" class="pm-input pm-num" type="number" value="0" min="0"/>
        <span class="pm-note" id="pm-split-eff"></span>
      </div>` : ""}

      <div class="pm-row">
        <label data-tooltip="Показаны только Пути Силы, открытые талантами, элитным архетипом, навыками или снаряжением персонажа">Путь Силы</label>
        <select id="psy-path" class="pm-input pm-wide">${pathOptions}</select>
      </div>
      <div class="pm-row pm-rune-fate-row" style="display:none">
        <label><input id="psy-rune-fate-free" type="checkbox" checked/> Руна Судьбы: цена поддержания → 0 (на 1 манифестацию)</label>
      </div>
      <div class="pm-note pm-rune-note" style="display:none"></div>
      <div class="pm-note pm-sig-ledger" style="display:none">
        <input id="psy-sigillite-ledger" type="hidden" value="1"/>
        Руна Сигиллитов: <b id="pm-sig-cost-txt">спишет ${sigCostBase.baseCost} Рун</b>
      </div>
      ${sigCostBase.hasPrepared ? `
      <div class="pm-row pm-sig-prepared" style="display:none">
        <label data-tooltip="Талант «Заготовленная Руна» (Prepared Rune): первый раз за бой стоимость выбранной Руны снижается на I.b (${sigCostPrep.ib}), но не ниже 1."><input id="psy-sigillite-prepared" type="checkbox"/> Заготовленная Руна (−I.b ${sigCostPrep.ib}, мин. 1 → ${sigCostPrep.finalCost} Рун)</label>
      </div>` : ""}
      <div class="pm-sig-subpaths" style="display:none">
        <div class="pm-sig-sub-head">Совмещаемые Пути Силы (любые комбинации):</div>
        <div class="pm-sig-sub-grid">
          <label class="pm-sig-chip" data-tooltip="Best.Q Психофокус на все дисциплины псайкера (свободное действие, 1/ход в свой Ход): тест W+0 → Успех +15, Крит. успех +20, Крит. провал без штрафа (0).">
            <input id="psy-sig-focus" type="checkbox" ${defaultSigFocus ? "checked" : ""}/>
            <span><b>Best.Q Психофокус</b><small>W+0: +15 / +20 · крит 0</small></span>
          </label>
          <label class="pm-sig-chip" data-tooltip="Инкантация: +1 эPR, +20 к Феноменам; Полудействие → Полное действие при манифестации.">
            <input id="psy-sig-incantation" type="checkbox"/>
            <span><b>Инкантация</b><small>+1 эPR · +20 Фен.</small></span>
          </label>
          <label class="pm-sig-chip" data-tooltip="Медитация: +3 эPR; требует концентрации и развеивается при Оглушении.">
            <input id="psy-sig-meditation" type="checkbox"/>
            <span><b>Медитация</b><small>+3 эPR · концентрация</small></span>
          </label>
          <label class="pm-sig-chip" data-tooltip="Нечестивые Символы (с возможностью манифестировать Тауматургию): −10 к психотесту; позволяет перебросить Феномен (оставив второй результат) либо расширить область.">
            <input id="psy-sig-unholy" type="checkbox" ${defaultSigUnholy ? "checked" : ""}/>
            <span><b>Нечестивые Символы</b><small>−10 · Тауматургия</small></span>
          </label>
        </div>
        <div class="pm-note pm-sig-focus-note" style="display:none"></div>
      </div>
      ${isAstroPow ? `
      <div class="pm-row">
        <label>Дальность Астропатии</label>
        <select id="psy-astro-dist" class="pm-input pm-wide">
          ${ASTRO_DISTANCES.map(d => `<option value="${d.key}" ${d.key === "subsector" ? "selected" : ""}>${esc(d.label)}</option>`).join("")}
        </select>
      </div>
      <div class="pm-row">
        <label>Помехи Варпа</label>
        <select id="psy-astro-int" class="pm-input pm-wide">
          ${ASTRO_INTERFERENCE.map(x => `<option value="${x.key}">${esc(x.label)}</option>`).join("")}
        </select>
      </div>` : ""}
      ${profiles.length ? `
      <div class="pm-row">
        <label>Профиль</label>
        <select id="psy-profile" class="pm-input pm-wide">
          <option value="-1">Основной</option>
          ${profiles.map((p, i) => `<option value="${i}">${esc(p.label || ("Профиль " + (i + 1)))}${p.damage ? ` (${esc(p.damage)})` : ""}</option>`).join("")}
        </select>
      </div>` : `<input type="hidden" id="psy-profile" value="-1"/>`}
      ${variants.length ? `
      <div class="pm-row">
        <label>Вариация</label>
        <select id="psy-variant" class="pm-input pm-wide">
          <option value="-1">— нет —</option>
          ${variants.map((v, i) => `<option value="${i}">${esc(v.label || ("Вариация " + (i + 1)))}${v.testMod ? ` (${v.testMod >= 0 ? "+" : ""}${v.testMod})` : ""}</option>`).join("")}
        </select>
      </div>` : `<input type="hidden" id="psy-variant" value="-1"/>`}
      ${usesXVar ? `
      <div class="pm-row">
        <label data-tooltip="Переменная X из формулы психосилы (например, выбранная область или вложение силы)">Параметр X</label>
        <input id="psy-x-val" class="pm-input pm-num" type="number" value="1" min="0"/>
      </div>` : ""}

      <details class="pm-adv">
        <summary>Дополнительно</summary>
        <div class="pm-row">
          <label>Мод. PR (±)</label>
          <input id="psy-pr-mod" class="pm-input pm-num" type="number" value="0" data-tooltip="Таланты/ситуации: каст по PR±N"/>
          <label>Доп. мод. теста</label>
          <input id="psy-mod" class="pm-input pm-num" type="number" value="0"/>
        </div>
        <div class="pm-row">
          <label>эPR урона</label>
          <input id="psy-pr-dmg" class="pm-input pm-num" type="number" value="0" min="0" data-tooltip="0 = полный эPR. Можно снизить эPR только для урона (мин. 1)"/>
          <label>эPR дальности</label>
          <input id="psy-pr-range" class="pm-input pm-num" type="number" value="0" min="0" data-tooltip="0 = полный эPR. Можно снизить эPR только для дальности (мин. 1)"/>
        </div>
      </details>
    </div>`;

  const dlg = new Dialog({
    title: `Манифестация: ${item.name}`,
    content,
    buttons: {
      cast: {
        icon: '<i class="fas fa-hat-wizard"></i>', label: "Психотест!",
        callback: async html => {
          await sheet._executePsychotest(item, {
            mPR:              parseInt(html.find("#psy-pr").val(), 10) || minPR,
            prMod:            parseInt(html.find("#psy-pr-mod").val(), 10) || 0,
            mode:             html.find("#psy-mode").val() || "normal",
            path:             html.find("#psy-path").val() || "",
            modifier:         parseInt(html.find("#psy-mod").val(), 10) || 0,
            eldar:            isEldar,
            pushChoice:       parseInt(html.find("#psy-push-bonus").val(), 10) || 1,
            damagePR:         parseInt(html.find("#psy-pr-dmg").val(), 10) || 0,
            rangePR:          parseInt(html.find("#psy-pr-range").val(), 10) || 0,
            split:            parseInt(html.find("#psy-split").val(), 10) || 0,
            profileIdx:       parseIdx(html.find("#psy-profile").val()),
            variantIdx:       parseIdx(html.find("#psy-variant").val()),
            sigilliteLedger:   isSigRunePower,
            sigillitePrepared: html.find("#psy-sigillite-prepared").is(":checked"),
            sigPsychofocus:    html.find("#psy-sig-focus").is(":checked"),
            sigIncantation:    html.find("#psy-sig-incantation").is(":checked"),
            sigMeditation:     html.find("#psy-sig-meditation").is(":checked"),
            sigUnholy:         html.find("#psy-sig-unholy").is(":checked"),
            astroDist:         html.find("#psy-astro-dist").val() || "",
            astroInt:         html.find("#psy-astro-int").val() || "",
            useMusician:      html.find("#psy-ws-musician").is(":checked"),
            worldSingerBiome: html.find("#psy-ws-biome").val() || "none",
            noEldarRunes:     html.find("#psy-eldar-no-runes").is(":checked"),
            noEldarLang:      html.find("#psy-eldar-no-lang").is(":checked"),
            runeFateFree:     html.find("#psy-rune-fate-free").length ? html.find("#psy-rune-fate-free").is(":checked") : true,
            xVal:             usesXVar ? (parseInt(html.find("#psy-x-val").val(), 10) || 0) : null
          });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "cast",
    render: html => wirePsyManifestPreview(sheet, html, psyMeta, dlg)
  }, { classes: ["dialog", "wh-attack-dialog", "warhammer-dbc", "wh-holo", "wh-psy-dialog"], width: 400 });
  dlg.render(true);
}

/** Живой предпросмотр диалога манифестации через общий расчёт computePsyManifestPlan. */
export function wirePsyManifestPreview(sheet, html, m, dlg = null) {
  const el = html[0] ?? html;
  const q = (sel) => el.querySelector(sel);
  const modeInput = q("#psy-mode");
  let lastLayoutSig = "";

  const recalc = () => {
    const path = q("#psy-path")?.value || "";
    const rawMode = modeInput.value || "normal";
    const opts = {
      mPR:              parseInt(q("#psy-pr")?.value, 10) || 0,
      prMod:            parseInt(q("#psy-pr-mod")?.value, 10) || 0,
      mode:             rawMode,
      path,
      modifier:         parseInt(q("#psy-mod")?.value, 10) || 0,
      eldar:            m.isEldar,
      pushChoice:       parseInt(q("#psy-push-bonus")?.value, 10) || 1,
      split:            parseInt(q("#psy-split")?.value, 10) || 0,
      variantIdx:       parseIdx(q("#psy-variant")?.value),
      sigPsychofocus:   Boolean(q("#psy-sig-focus")?.checked),
      sigIncantation:   Boolean(q("#psy-sig-incantation")?.checked),
      sigMeditation:    Boolean(q("#psy-sig-meditation")?.checked),
      sigUnholy:        Boolean(q("#psy-sig-unholy")?.checked),
      astroDist:        q("#psy-astro-dist")?.value || "",
      astroInt:         q("#psy-astro-int")?.value || "",
      useMusician:      m.isWorldSinger && Boolean(q("#psy-ws-musician")?.checked),
      worldSingerBiome: q("#psy-ws-biome")?.value || "none",
      noEldarRunes:     m.isWarlockOrSpirit && Boolean(q("#psy-eldar-no-runes")?.checked),
      noEldarLang:      m.isWarlockOrSpirit && Boolean(q("#psy-eldar-no-lang")?.checked)
    };

    const plan = computePsyManifestPlan(sheet.actor, m.item, opts, {
      getFatiguePenalty: (k) => sheet._getFatiguePenalty(k)
    });

    const sigOn = path === "sigilliteRunes";
    const sigilEl = el.querySelector(".pm-sigil");
    if (sigilEl) {
      const isSigVisual = sigOn || Boolean(m.item?.system?.sigilliteRune);
      sigilEl.classList.toggle("is-sig", isSigVisual);
      const sigilImg = sigilEl.querySelector(".pm-sigil-img");
      const wantSrc = isSigVisual ? PSY_SIGIL_RUNE : PSY_SIGIL_STD;
      if (sigilImg && sigilImg.getAttribute("src") !== wantSrc) sigilImg.setAttribute("src", wantSrc);
    }
    const sigRow = el.querySelector(".pm-sig-ledger");
    if (sigRow) sigRow.style.display = sigOn ? "" : "none";
    const prepRow = el.querySelector(".pm-sig-prepared");
    const prepVis = Boolean(prepRow && sigOn);
    if (prepRow) prepRow.style.display = prepVis ? "" : "none";
    const sigSubBox = el.querySelector(".pm-sig-subpaths");
    if (sigSubBox) sigSubBox.style.display = sigOn ? "" : "none";
    const sigFocusNote = el.querySelector(".pm-sig-focus-note");
    const focusNoteVis = Boolean(sigFocusNote && sigOn && (opts.sigPsychofocus || plan.runeDowngraded));
    if (sigFocusNote) {
      if (focusNoteVis) {
        const parts = [];
        if (opts.sigPsychofocus) parts.push("Best.Q Психофокус: перед психотестом бросок W+0 (Успех +15, Крит +20, Крит. провал 0).");
        if (plan.runeDowngraded) parts.push("Усиленный режим недоступен для Рун Сигиллитов → Обычный.");
        sigFocusNote.textContent = parts.join(" ");
        sigFocusNote.style.display = "";
      } else {
        sigFocusNote.style.display = "none";
      }
    }
    const sigCostTxt = q("#pm-sig-cost-txt");
    if (sigCostTxt && sigOn) {
      const prepOn = Boolean(q("#psy-sigillite-prepared")?.checked);
      const costInfo = computeSigilliteRuneCastCost(sheet.actor, m.item.system, { preparedRune: prepOn });
      sigCostTxt.textContent = costInfo.appliedPrepared
        ? `спишет ${costInfo.finalCost} Рун вместо ${costInfo.baseCost} (Заготовленная Руна)`
        : `спишет ${costInfo.baseCost} Рун`;
    }
    const layoutSig = `${sigOn}|${prepVis}|${focusNoteVis}`;
    if (lastLayoutSig && layoutSig !== lastLayoutSig) dlg?.setPosition?.({ height: "auto" });
    lastLayoutSig = layoutSig;
    const runeFateRow = el.querySelector(".pm-rune-fate-row");
    if (runeFateRow) runeFateRow.style.display = (path === "runeFate" && m.powerSys?.sustainable) ? "" : "none";
    const runeNoteEl = el.querySelector(".pm-rune-note");
    if (runeNoteEl) {
      if (path === "runeFate" || path === "runeBattle") {
        const rChk = validateRunePowerWay(path, m.powerSys, m.basePR);
        const downgradeSuffix = plan.runeDowngraded ? " · Усиленный режим недоступен → Обычный." : "";
        runeNoteEl.textContent = rChk.ok ? `${rChk.note}${downgradeSuffix}` : rChk.reason;
        runeNoteEl.className = rChk.ok ? "pm-note pm-rune-note" : "pm-warn pm-rune-note";
        runeNoteEl.style.display = "";
      } else {
        runeNoteEl.style.display = "none";
      }
    }

    const wsInd = q("#pm-ws-indirect-note");
    if (wsInd) wsInd.style.display = (m.isWorldSinger && (q("#psy-ws-biome")?.value || "none") === "none") ? "" : "none";

    if (m.split) {
      const inp = q("#psy-split");
      if (inp) inp.max = plan.splitCap;
      const eff = q("#pm-split-eff");
      if (eff) eff.textContent = `эффект: эPR ${plan.ePR}`;
    }

    let phenText = "";
    const curPathObj = PSY_PATHS[path];
    if (plan.effMode === "safe") {
      phenText = "Феноменов нет";
    } else if (plan.effMode === "normal") {
      if (curPathObj?.phenOnly99) {
        phenText = "Феномен: только на 99 (Прорыв −30)";
      } else if (curPathObj?.phenOnly66) {
        phenText = "Феномен: только дубль 66";
      } else if (curPathObj?.phenOnly66_99) {
        phenText = "Феномен: только 66 / 99";
      } else {
        phenText = m.isEldar ? "Феномен: дубль 66 / крит-провал" : "Феномен: дубль / 99";
        if (m.failK && !m.isEldar) phenText += ` / провал: ${Math.max(1, 100 - m.failK * plan.fullEPR)}+`;
      }
    } else {
      phenText = "Феномен гарантирован";
    }

    const abbrEl = q("#pm-char-abbr");
    if (abbrEl) abbrEl.textContent = plan.cast.abbr;
    q("#pm-thr").textContent = plan.threshold;
    q("#pm-epr").textContent = m.split && plan.split
      ? `${plan.ePR}${plan.eprSuffix} (+${plan.split} в тест)`
      : `${plan.fullEPR}${plan.eprSuffix}`;
    const phenEl = q("#pm-phen");
    phenEl.textContent = phenText;
    phenEl.classList.toggle("danger", plan.effMode === "push");
    phenEl.classList.toggle("safe", plan.effMode === "safe");
  };

  el.querySelectorAll(".pm-mode").forEach(b => b.addEventListener("click", () => {
    el.querySelectorAll(".pm-mode").forEach(x => x.classList.remove("is-on"));
    b.classList.add("is-on");
    modeInput.value = b.dataset.mode;
    const pushLbl = el.querySelector(".pm-push-lbl");
    const pushSel = q("#psy-push-bonus");
    if (pushLbl && pushSel) {
      const on = b.dataset.mode === "push";
      pushLbl.style.opacity = pushSel.style.opacity = on ? "1" : "0.4";
    }
    recalc();
  }));
  el.querySelectorAll("select, input").forEach(inp => {
    inp.addEventListener("change", recalc);
    inp.addEventListener("input", recalc);
  });

  const details = el.querySelector(".pm-adv");
  if (details) {
    details.addEventListener("toggle", () => dlg?.setPosition?.({ height: "auto" }));
  }
  recalc();
}

/**
 * Доп-меню покупки психосилы для «Последователя Ордена Сигиллитов»:
 * предлагает выбрать «Купить как Руну Сигиллита» (раздел «Руны Сигиллита», 50 / 100 XP)
 * либо «Купить как Обычную психосилу» (раздел её исходной дисциплины, обычная цена XP).
 * Возвращает `false` при отмене (прерывает добавление предмета на лист).
 */
export async function promptSigillitePsyPurchase(actor, data, doc) {
  if (!actor || !data || data.type !== "psychicPower" || !isSigilliteFollower(actor)) {
    return true;
  }
  const info = sigilliteRunePurchaseInfo(actor, doc || data);
  const discKey = String(data.system?.discipline || doc?.system?.discipline || "");
  const discLabel = PSY_DISCIPLINES[discKey]?.label || "Без дисциплины";
  const warns = [];
  if (info.isRestricted) {
    warns.push(info.hasPrometheusFire
      ? `<div class="pm-note">Божественная дисциплина / Либрариум: открыто талантом <b>Прометеев Огонь</b> (<b>${info.runeCost} XP</b> за Руну).</div>`
      : `<div class="pm-warn">Божественные психосилы и Либрариум требуют талант <b>«Прометеев Огонь»</b> (+50 XP → <b>${info.runeCost} XP</b>). Без таланта — только по решению ГМа.</div>`);
  }
  if (!info.prOk) {
    warns.push(`<div class="pm-warn">Для изучения Руны требуется <b>бPR ${info.requiredPR}</b> (у персонажа сейчас бPR ${info.actorPR}).</div>`);
  }
  const content = `
    <div class="wh-psy-manifest" style="display:flex;flex-direction:column;gap:8px;">
      <div>Персонаж — <b>Последователь Ордена Сигиллитов</b>. Как изучить психосилу <b>${esc(data.name || doc?.name || "")}</b>?</div>
      <div class="pm-note">
        <b>• Руна Сигиллита:</b> попадёт в раздел <b>«Руны Сигиллита»</b>, цена <b>${info.runeCost} XP</b> (манифестация тратит бPR психосилы × 2 Рун).<br/>
        <b>• Обычная психосила:</b> попадёт в раздел <b>«${esc(discLabel)}»</b>, стандартная цена <b>${info.regularCost} XP</b>.
      </div>
      ${warns.join("")}
    </div>`;

  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  let choice = null;
  if (DialogV2?.wait) {
    choice = await DialogV2.wait({
      window: { title: "Покупка психосилы — Орден Сигиллитов", icon: "fa-solid fa-wand-sparkles" },
      classes: ["dialog", "warhammer-dbc", "wh-holo"],
      position: { width: 460 },
      rejectClose: false,
      content,
      buttons: [
        {
          action: "rune",
          icon: "fa-solid fa-wand-sparkles",
          label: `Купить как Руну (${info.runeCost} XP)`,
          default: true
        },
        {
          action: "regular",
          icon: "fa-solid fa-book-open",
          label: `Обычная психосила (${info.regularCost} XP)`
        },
        {
          action: "cancel",
          icon: "fa-solid fa-xmark",
          label: "Отмена"
        }
      ]
    });
  } else {
    choice = await new Promise(resolve => {
      new Dialog({
        title: "Покупка психосилы — Орден Сигиллитов",
        content,
        buttons: {
          rune: { icon: '<i class="fas fa-wand-sparkles"></i>', label: `Купить как Руну (${info.runeCost} XP)`, callback: () => resolve("rune") },
          regular: { icon: '<i class="fas fa-book-open"></i>', label: `Обычная (${info.regularCost} XP)`, callback: () => resolve("regular") },
          cancel: { label: "Отмена", callback: () => resolve("cancel") }
        },
        default: "rune",
        close: () => resolve(null)
      }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 460 }).render(true);
    });
  }

  if (choice === "rune") {
    data.system = { ...(data.system || {}), sigilliteRune: true, cost: info.runeCost };
    return true;
  }
  if (choice === "regular") {
    data.system = { ...(data.system || {}), sigilliteRune: false, cost: info.regularCost };
    return true;
  }
  return false;
}
