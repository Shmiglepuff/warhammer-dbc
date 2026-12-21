// module/sheets/ship/drop-assault.mjs
// 1-клик орбитальная высадка десанта / абордаж корабля на активную тактическую сцену:
// выбор десантного средства, ростер отряда, бросок посадки и рассеивания, спавн токенов формацией.

import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { evalTest, testNotes } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { unitToMetersFactor } from "../../combat/tactical-geometry.mjs";
import { resolveOfficerStat } from "./officers-drop.mjs";
import { ICO } from "./constants.mjs";

const SYS = "warhammer-dbc";

export const DROP_CRAFT_PROFILES = Object.freeze({
  dropPod: {
    key: "dropPod",
    label: "Десантная капсула (Drop Pod)",
    shortLabel: "Десантная капсула",
    icon: "fa-meteor",
    skill: "operate",
    skillLabel: "Operate / Command + CR",
    testMod: -10,
    baseScatterMeters: 6,
    scatterMultiplier: 2,
    precisionDos: 3,
    warpRisk: false,
    capacity: 10,
    roughLandingDamage: "Жёсткий удар при посадке: тест Ag+0 или 1d10 Ударного урона (без укрытия).",
    desc: "Стремительная орбитальная высадка. Высокий риск рассеивания и жёсткой посадки при провале."
  },
  assaultBoat: {
    key: "assaultBoat",
    label: "Штурмовая лодка / Абордажный бот",
    shortLabel: "Штурмовая лодка",
    icon: "fa-anchor",
    skill: "command",
    skillLabel: "Command + CR",
    testMod: 0,
    baseScatterMeters: 4,
    scatterMultiplier: 1.5,
    precisionDos: 2,
    warpRisk: false,
    capacity: 12,
    roughLandingDamage: "Тяжёлое пробитие обшивки: тест T+0 или +1 Усталость у штурмовой группы.",
    desc: "Бронированный абордажный бот с мельта-резаками для прорыва корпуса вражеского судна."
  },
  lander: {
    key: "lander",
    label: "Десантный челнок «Аквила» / «Арвус»",
    shortLabel: "Десантный челнок",
    icon: "fa-shuttle-space",
    skill: "operate",
    skillLabel: "Operate + CR",
    testMod: 10,
    baseScatterMeters: 2,
    scatterMultiplier: 1,
    precisionDos: 1,
    warpRisk: false,
    capacity: 12,
    roughLandingDamage: "Жёсткое касание шасси: отряд дезориентирован (−10 в первом раунде).",
    desc: "Точная управляемая посадка и выгрузка личного состава с минимальным отклонением."
  },
  gunship: {
    key: "gunship",
    label: "Громовой Ястреб / Штормовой Орёл",
    shortLabel: "Штурмовой корабль",
    icon: "fa-jet-fighter",
    skill: "operate",
    skillLabel: "Operate / Command + CR",
    testMod: 5,
    baseScatterMeters: 3,
    scatterMultiplier: 1,
    precisionDos: 2,
    warpRisk: false,
    capacity: 16,
    roughLandingDamage: "Уклонение от зенитного огня: тест Ag+0 или десант начинает высадку Ничком.",
    desc: "Тяжёлый десантно-штурмовой борт с прикрытием огнём при заходе на посадку."
  },
  teleportarium: {
    key: "teleportarium",
    label: "Телепортариум",
    shortLabel: "Телепортариум",
    icon: "fa-bolt",
    skill: "techUse",
    skillLabel: "Tech-Use / Command + CR",
    testMod: -10,
    baseScatterMeters: 8,
    scatterMultiplier: 2.5,
    precisionDos: 3,
    warpRisk: true,
    capacity: 6,
    roughLandingDamage: "Искажение Варпа при телепортации: тест WP −10 или 1d5 Очков Порчи / Варп-феномен!",
    desc: "Мгновенная переброска сквозь Имматериум. При провале грозит сильное рассеивание и Варп-аномалия."
  }
});

const DIR_LABELS = ["С", "С-В", "В", "В-Ю-В", "Ю-В", "Ю", "Ю-З", "З", "З-С-З", "С-З"];

/**
 * Чистый расчёт рассеивания высадки:
 * возвращает смещение `[dxMeters, dyMeters]`, описание и предупреждение о жёсткой посадке / Варп-сбое при `dof > 0`.
 */
export function computeDropScatter({
  success = true,
  dos = 1,
  dof = 0,
  craftKey = "dropPod",
  rollDir10 = 1,
  rollDist5 = 1
} = {}) {
  const profile = DROP_CRAFT_PROFILES[craftKey] || DROP_CRAFT_PROFILES.dropPod;
  const dirIdx = (((Math.trunc(Number(rollDir10) || 1) - 1) % 10) + 10) % 10;
  const angleDeg = dirIdx * 36;
  const dirLabel = DIR_LABELS[dirIdx] || "С";
  const rad = (angleDeg * Math.PI) / 180;
  const ux = Math.sin(rad);
  const uy = -Math.cos(rad);
  const distDie = Math.max(1, Math.min(5, Math.trunc(Number(rollDist5) || 1)));
  const effDos = Math.max(0, Math.trunc(Number(dos) || 0));
  const effDof = Math.max(0, Math.trunc(Number(dof) || 0));

  let scatterMeters = 0;
  let roughLanding = false;
  let warpMishap = false;
  let warning = "";
  let description = "";

  if (success && effDof === 0) {
    if (effDos >= profile.precisionDos) {
      scatterMeters = 0;
      description = `Точная посадка в расчётную точку (${profile.shortLabel}, отклонение 0 м).`;
    } else {
      const rawDrift = (distDie * (profile.baseScatterMeters / 3)) - effDos;
      scatterMeters = Math.max(0, Math.round(rawDrift * 10) / 10);
      description = scatterMeters > 0
        ? `Небольшое смещение на ${scatterMeters} м (${dirLabel}, ${angleDeg}°).`
        : `Точная посадка в расчётную точку (${profile.shortLabel}, отклонение 0 м).`;
    }
  } else {
    const failDeg = Math.max(1, effDof);
    scatterMeters = Math.round((profile.baseScatterMeters + distDie * profile.scatterMultiplier * failDeg) * 10) / 10;
    roughLanding = true;
    warpMishap = Boolean(profile.warpRisk && failDeg >= 2);
    warning = warpMishap
      ? `${profile.roughLandingDamage} Критический сбой Телепортариума (${failDeg} пров.) — проверьте таблицу Варп-феноменов!`
      : profile.roughLandingDamage;
    description = `Жёсткая посадка! Отклонение ${scatterMeters} м (${dirLabel}, ${angleDeg}°).`;
  }

  const dxMeters = scatterMeters > 0 ? (Math.round(ux * scatterMeters * 10) / 10 || 0) : 0;
  const dyMeters = scatterMeters > 0 ? (Math.round(uy * scatterMeters * 10) / 10 || 0) : 0;

  return {
    dxMeters,
    dyMeters,
    offsetMeters: [dxMeters, dyMeters],
    scatterMeters,
    angleDeg,
    dirLabel,
    roughLanding,
    warpMishap,
    warning,
    description,
    craftKey: profile.key,
    craftLabel: profile.label
  };
}

/**
 * Расставляет N токенов десантной группы в тактической круговой/клиновой формации
 * вокруг точки высадки без перекрытий (гарантированное расстояние ≥ spacingPx).
 */
export function computeFormationOffsets(count, spacingPx = 100) {
  const n = Math.max(0, Math.trunc(Number(count) || 0));
  if (n === 0) return [];
  const step = Math.max(10, Number(spacingPx) || 100);
  const out = [{ dx: 0, dy: 0 }];
  if (n === 1) return out;

  let placed = 1;
  let ring = 1;
  while (placed < n) {
    const ringCap = 6 * ring;
    const onRing = Math.min(ringCap, n - placed);
    const radius = ring * step;
    const startAngle = -Math.PI / 2;
    for (let i = 0; i < onRing; i++) {
      const theta = startAngle + (2 * Math.PI * i) / onRing;
      const dx = Math.round(Math.cos(theta) * radius) || 0;
      const dy = Math.round(Math.sin(theta) * radius) || 0;
      out.push({ dx, dy });
    }
    placed += onRing;
    ring += 1;
  }
  return out;
}

function _inferProfileKeyFromCraftItem(item) {
  const kind = String(item?.system?.craftKind || "").toLowerCase();
  const name = String(item?.name || "").toLowerCase();
  if (/teleport|телепорт/i.test(name)) return "teleportarium";
  if (/drop\s*pod|капсул/i.test(name)) return "dropPod";
  if (/thunderhawk|storm\s*eagle|ястреб|орёл|gunship/i.test(name)) return "gunship";
  if (/aquila|arvus|lander|челнок|шаттл/i.test(name) || kind === "support" || kind === "aeronautica") return "lander";
  if (kind === "assaultboat" || /assault|штурм|абордаж|shark|акул/i.test(name)) return "assaultBoat";
  return "lander";
}

/** Собирает список доступных десантных средств из ангара корабля (`smallCraft`) + штатные профили. */
export function collectDropCraftOptions(shipActor) {
  const options = [];
  const items = shipActor?.items ? [...shipActor.items] : [];
  for (const it of items) {
    if (!it || it.type !== "smallCraft") continue;
    if (it.system?.strength === "destroyed") continue;
    const profileKey = _inferProfileKeyFromCraftItem(it);
    const prof = DROP_CRAFT_PROFILES[profileKey] || DROP_CRAFT_PROFILES.lander;
    const qty = Math.max(1, Number(it.system?.qty) || 1);
    const cr = Number(it.system?.cr);
    options.push({
      id: `item:${it.id}`,
      itemId: it.id,
      craftKey: prof.key,
      label: `${it.name} (${prof.shortLabel}, ×${qty})`,
      cr: Number.isFinite(cr) ? cr : null,
      fromHangar: true
    });
  }
  for (const prof of Object.values(DROP_CRAFT_PROFILES)) {
    options.push({
      id: `std:${prof.key}`,
      itemId: "",
      craftKey: prof.key,
      label: prof.label,
      cr: null,
      fromHangar: false
    });
  }
  return options;
}

/**
 * Собирает кандидатов в десантную группу:
 *  • назначенные офицеры корабля (`system.officers`) и персонажи игроков (выбраны по умолчанию);
 *  • когорты Апотекариона, Астартес, сервиторы и прочие боевые акторы (`character` / `horde`).
 */
export function collectDeployableSquadActors(shipActor, actorsList = null) {
  const source = actorsList
    ? [...actorsList]
    : [...(globalThis.game?.actors?.values?.() ?? globalThis.game?.actors ?? [])];
  const shipId = shipActor?.id || "";

  const officerUuids = new Set();
  const officerTitles = new Map();
  for (const o of (shipActor?.system?.officers || [])) {
    if (!o?.uuid) continue;
    officerUuids.add(String(o.uuid));
    officerTitles.set(String(o.uuid), String(o.title || "Офицер"));
  }

  const out = [];
  const seenIds = new Set();

  for (const a of source) {
    if (!a || a.id === shipId || seenIds.has(a.id)) continue;
    if (a.type === "ship") continue;
    if (!["character", "horde", "vehicle", "daemon", "demonPrince"].includes(a.type)) continue;
    seenIds.add(a.id);

    const uuid = String(a.uuid || `Actor.${a.id}`);
    const isOfficer = officerUuids.has(uuid);
    const isPlayerChar = Boolean(a.hasPlayerOwner && a.type === "character");
    const isApoOrServitor = Boolean(
      a.flags?.[SYS]?.apothecarion
      || a.flags?.[SYS]?.cohortId
      || /апотекар|когорт|cohort|сервитор|servitor|астартес|astartes|десант|штурм/i.test(String(a.name || ""))
    );

    let group = "other";
    let groupLabel = "Боевые единицы";
    let priority = 3;
    if (isOfficer) {
      group = "officer";
      groupLabel = `Офицер (${officerTitles.get(uuid) || "Экипаж"})`;
      priority = 0;
    } else if (isPlayerChar) {
      group = "pc";
      groupLabel = "Персонаж игрока";
      priority = 1;
    } else if (isApoOrServitor) {
      group = "cohort";
      groupLabel = "Когорта / Сервиторы";
      priority = 2;
    }

    out.push({
      id: a.id,
      uuid,
      name: String(a.name || "Боец"),
      img: String(a.img || "icons/svg/mystery-man.svg"),
      type: a.type,
      group,
      groupLabel,
      priority,
      defaultChecked: isOfficer || isPlayerChar
    });
  }

  out.sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name, "ru"));
  return out;
}

/** Сборка кинематографичной Reliquary-карточки телеметрии высадки десанта. */
export function buildDropTelemetryChatHtml({
  shipName = "Корабль",
  craftLabel = "",
  sceneName = "",
  skillLabel = "Operate / Command",
  skillVal = 40,
  crBonus = 0,
  craftMod = 0,
  extraMod = 0,
  threshold = 40,
  rollTotal = 0,
  evalResult = null,
  scatter = null,
  deployedNames = [],
  landingCoords = null
} = {}) {
  const res = evalResult || { success: true, deg: 1 };
  const outcome = res.success
    ? `<span class="roll-success">Высадка успешна — ${res.deg} ${_degWord(res.deg)}</span>`
    : `<span class="roll-failure">Отклонение при высадке — ${res.deg} ${_degWord(res.deg)}</span>`;
  const modBits = [
    `${esc(skillLabel)} ${skillVal}`,
    crBonus ? `CR ${crBonus >= 0 ? "+" : ""}${crBonus}` : "",
    craftMod ? `борт ${craftMod >= 0 ? "+" : ""}${craftMod}` : "",
    extraMod ? `мод ${extraMod >= 0 ? "+" : ""}${extraMod}` : ""
  ].filter(Boolean).join(" · ");

  const rosterHtml = deployedNames.length
    ? `<div class="roll-target-line"><i class="fa-solid fa-users"></i> Высаженный отряд (${deployedNames.length}): ${deployedNames.map(n => `<b>${esc(n)}</b>`).join(", ")}</div>`
    : "";
  const coordNote = landingCoords
    ? ` · Координаты: (${Math.round(landingCoords.x)}, ${Math.round(landingCoords.y)})`
    : "";
  const warnHtml = scatter?.warning
    ? `<div class="roll-allout-note"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(scatter.warning)}</div>`
    : "";

  return `
    <div class="wh-roll-result wh-drop-assault-card">
      <div class="roll-header">${ICO.hit} Орбитальная высадка — ${esc(shipName)}</div>
      <div class="roll-threshold">
        Средство: <b>${esc(craftLabel)}</b>${sceneName ? ` · Сцена: <b>${esc(sceneName)}</b>` : ""}${coordNote}
      </div>
      <div class="roll-threshold">${modBits} → Порог: <b>${threshold}</b></div>
      <div class="roll-dice">${ICO.dice} 1d100: <b>${rollTotal}</b></div>
      <div class="roll-outcome">${outcome}${testNotes(res)}</div>
      ${scatter?.description ? `<div class="roll-suppression">${esc(scatter.description)}</div>` : ""}
      ${warnHtml}
      ${rosterHtml}
    </div>`;
}

function _resolveLandingOrigin(scene) {
  const controlled = globalThis.canvas?.tokens?.controlled?.[0];
  if (controlled?.center) {
    return { x: Math.round(controlled.center.x), y: Math.round(controlled.center.y), source: `Токен «${controlled.name}»` };
  }
  const target = [...(globalThis.game?.user?.targets ?? [])][0];
  if (target?.center) {
    return { x: Math.round(target.center.x), y: Math.round(target.center.y), source: `Цель «${target.name}»` };
  }
  const rect = globalThis.canvas?.dimensions?.sceneRect;
  if (rect && Number.isFinite(rect.width) && Number.isFinite(rect.height)) {
    return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2), source: "Центр сцены" };
  }
  const w = Number(scene?.width) || 2000;
  const h = Number(scene?.height) || 2000;
  return { x: Math.round(w / 2), y: Math.round(h / 2), source: "Центр сцены" };
}

function _snapToGrid(x, y, gridSize) {
  const grid = globalThis.canvas?.grid;
  if (typeof grid?.getSnappedPoint === "function") {
    try {
      const pt = grid.getSnappedPoint({ x, y }, { mode: 1 });
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) return { x: pt.x, y: pt.y };
    } catch { /* fallback below */ }
  }
  const gs = Math.max(10, Number(gridSize) || 100);
  return {
    x: Math.round(x / gs) * gs,
    y: Math.round(y / gs) * gs
  };
}

/**
 * Открывает Reliquary-диалог 1-клик высадки десанта / абордажа корабля на активную сцену.
 */
export function openDropAssaultDialog(shipActor, { defaultCraftKey = "" } = {}) {
  if (!shipActor) return null;
  const scene = globalThis.canvas?.scene || globalThis.game?.scenes?.active || null;
  const craftOpts = collectDropCraftOptions(shipActor);
  const candidates = collectDeployableSquadActors(shipActor);
  const origin = _resolveLandingOrigin(scene);

  const shipCR = Number(shipActor.system?.derived?.chars?.crewRating ?? shipActor.system?.crew?.ratingValue ?? 30) || 30;
  const pilot = resolveOfficerStat(shipActor, /пилот|рулев|штурман|капитан|старпом|абордаж|командир/i, ["ag", "fel"], { fallback: shipCR });
  const defaultSkill = Math.max(20, Number(pilot.value) || shipCR);
  const defaultCrMod = Math.max(0, Math.round((shipCR - 30) / 2));

  const craftSelectHtml = craftOpts.map((c, idx) => {
    const sel = defaultCraftKey ? (c.craftKey === defaultCraftKey && idx === craftOpts.findIndex(x => x.craftKey === defaultCraftKey)) : idx === 0;
    return `<option value="${esc(c.id)}" data-craft-key="${esc(c.craftKey)}" data-cr="${c.cr ?? ""}" ${sel ? "selected" : ""}>${esc(c.label)}</option>`;
  }).join("");

  const squadListHtml = candidates.length
    ? candidates.map(a => `
        <label class="attack-mod-check da-actor-row" style="display:flex;align-items:center;gap:6px;padding:3px 6px;">
          <input type="checkbox" class="da-actor-cb" value="${esc(a.id)}" ${a.defaultChecked ? "checked" : ""}/>
          <img src="${esc(a.img)}" alt="" style="width:22px;height:22px;object-fit:cover;border-radius:2px;"/>
          <span style="flex:1;min-width:0;"><b>${esc(a.name)}</b> <small style="opacity:.75;">· ${esc(a.groupLabel)}</small></span>
        </label>`).join("")
    : `<div class="a3-note">Нет доступных персонажей или когорт в списке акторов мира.</div>`;

  const sceneWarn = scene
    ? `<div class="a3-note"><i class="fa-solid fa-map-location-dot"></i> Целевая сцена: <b>${esc(scene.name)}</b> · Точка: ${esc(origin.source)}</div>`
    : `<div class="atk-recharge-warn"><i class="fa-solid fa-triangle-exclamation"></i> Нет активной сцены на канвасе — активируйте тактическую карту перед высадкой!</div>`;

  const content = `
    <div class="wh-attack-form wh-atk3 wh-drop-assault-dlg" style="display:flex;flex-direction:column;gap:8px;padding:4px 2px;">
      ${sceneWarn}
      <div class="a3-pair" style="display:grid;grid-template-columns:1fr;gap:6px;">
        <label><span class="a3-lbl">Десантное средство</span>
          <select id="da-craft" class="av-input">${craftSelectHtml}</select>
        </label>
        <div id="da-craft-desc" class="a3-note"></div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
        <label><span class="a3-lbl">Навык (Operate/Cmd)</span>
          <input id="da-skill" class="av-input av-num" type="number" value="${defaultSkill}"/>
        </label>
        <label><span class="a3-lbl">Бонус CR борта</span>
          <input id="da-cr" class="av-input av-num" type="number" value="${defaultCrMod}"/>
        </label>
        <label><span class="a3-lbl">Доп. мод</span>
          <input id="da-mod" class="av-input av-num" type="number" value="0"/>
        </label>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;align-items:end;">
        <label><span class="a3-lbl">Координата X (px)</span>
          <input id="da-x" class="av-input av-num" type="number" value="${origin.x}"/>
        </label>
        <label><span class="a3-lbl">Координата Y (px)</span>
          <input id="da-y" class="av-input av-num" type="number" value="${origin.y}"/>
        </label>
        <div class="a3-note" style="margin:0;text-align:center;">Порог: <b id="da-thr-preview">${defaultSkill + defaultCrMod}</b></div>
      </div>

      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="a3-lbl">Десантная группа (<span id="da-count">0</span>)</span>
          <span style="display:flex;gap:6px;">
            <button type="button" class="a3-sw-btn da-sel-all">Всех</button>
            <button type="button" class="a3-sw-btn da-sel-none">Снять</button>
          </span>
        </div>
        <div style="max-height:210px;overflow-y:auto;display:flex;flex-direction:column;gap:3px;padding-right:4px;">
          ${squadListHtml}
        </div>
      </div>
    </div>`;

  const dlg = new Dialog({
    title: `Высадка десанта — ${shipActor.name}`,
    content,
    render: (html) => {
      const root = html?.[0] ?? html;
      if (!root?.querySelector) return;
      const q = sel => root.querySelector(sel);
      const qAll = sel => [...root.querySelectorAll(sel)];
      const syncPreview = () => {
        const selOpt = q("#da-craft")?.selectedOptions?.[0];
        const key = selOpt?.dataset?.craftKey || "dropPod";
        const prof = DROP_CRAFT_PROFILES[key] || DROP_CRAFT_PROFILES.dropPod;
        const skill = parseInt(q("#da-skill")?.value, 10) || 0;
        const cr = parseInt(q("#da-cr")?.value, 10) || 0;
        const mod = parseInt(q("#da-mod")?.value, 10) || 0;
        const thr = skill + cr + mod + (prof.testMod || 0);
        const thrEl = q("#da-thr-preview");
        if (thrEl) thrEl.textContent = String(thr);
        const descEl = q("#da-craft-desc");
        if (descEl) {
          const mSign = prof.testMod > 0 ? `+${prof.testMod}` : `${prof.testMod}`;
          descEl.textContent = `${prof.desc} (${prof.skillLabel}, мод. борта ${mSign}, вмест. до ${prof.capacity}).`;
        }
        const cntEl = q("#da-count");
        if (cntEl) cntEl.textContent = String(qAll(".da-actor-cb:checked").length);
      };
      q("#da-craft")?.addEventListener("change", () => {
        const selOpt = q("#da-craft")?.selectedOptions?.[0];
        const itemCr = selOpt?.dataset?.cr;
        if (itemCr !== undefined && itemCr !== "" && Number.isFinite(Number(itemCr))) {
          const crInp = q("#da-cr");
          if (crInp) crInp.value = String(Number(itemCr));
        }
        syncPreview();
      });
      for (const id of ["#da-skill", "#da-cr", "#da-mod"]) {
        q(id)?.addEventListener("input", syncPreview);
      }
      qAll(".da-actor-cb").forEach(cb => cb.addEventListener("change", syncPreview));
      q(".da-sel-all")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        qAll(".da-actor-cb").forEach(cb => { cb.checked = true; });
        syncPreview();
      });
      q(".da-sel-none")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        qAll(".da-actor-cb").forEach(cb => { cb.checked = false; });
        syncPreview();
      });
      syncPreview();
    },
    buttons: {
      deploy: {
        icon: '<i class="fa-solid fa-meteor"></i>',
        label: "Высадить десант!",
        callback: async (html) => {
          const root = html?.[0] ?? html;
          const activeScene = globalThis.canvas?.scene || globalThis.game?.scenes?.active;
          if (!activeScene) {
            globalThis.ui?.notifications?.warn?.("Нет активной сцены для высадки десанта.");
            return false;
          }
          const pickedIds = [...(root?.querySelectorAll?.(".da-actor-cb:checked") || [])].map(cb => cb.value).filter(Boolean);
          const actors = pickedIds.map(id => globalThis.game?.actors?.get?.(id)).filter(Boolean);
          if (!actors.length) {
            globalThis.ui?.notifications?.warn?.("Выберите хотя бы одного бойца для высадки.");
            return false;
          }

          const selOpt = root.querySelector("#da-craft")?.selectedOptions?.[0];
          const craftKey = selOpt?.dataset?.craftKey || "dropPod";
          const craftLabel = selOpt?.textContent?.trim() || DROP_CRAFT_PROFILES[craftKey]?.label || "Десант";
          const prof = DROP_CRAFT_PROFILES[craftKey] || DROP_CRAFT_PROFILES.dropPod;

          const skillVal = parseInt(root.querySelector("#da-skill")?.value, 10) || 0;
          const crBonus = parseInt(root.querySelector("#da-cr")?.value, 10) || 0;
          const extraMod = parseInt(root.querySelector("#da-mod")?.value, 10) || 0;
          const baseX = parseInt(root.querySelector("#da-x")?.value, 10) || origin.x;
          const baseY = parseInt(root.querySelector("#da-y")?.value, 10) || origin.y;
          const threshold = skillVal + crBonus + extraMod + (prof.testMod || 0);

          const roll = await new globalThis.Roll("1d100").evaluate();
          const dirRoll = await new globalThis.Roll("1d10").evaluate();
          const distRoll = await new globalThis.Roll("1d5").evaluate();
          const res = evalTest(roll.total, threshold);
          const scatter = computeDropScatter({
            success: res.success,
            dos: res.success ? res.deg : 0,
            dof: res.success ? 0 : res.deg,
            craftKey,
            rollDir10: dirRoll.total,
            rollDist5: distRoll.total
          });

          const gridSize = Number(globalThis.canvas?.dimensions?.size ?? activeScene.grid?.size) || 100;
          const gridDistance = Number(globalThis.canvas?.dimensions?.distance ?? activeScene.grid?.distance) || 2;
          const units = String(activeScene.grid?.units ?? "м");
          const pxPerMeter = gridSize / Math.max(0.1, gridDistance * unitToMetersFactor(units));

          const rect = globalThis.canvas?.dimensions?.sceneRect;
          const minX = rect ? rect.x + gridSize : gridSize;
          const minY = rect ? rect.y + gridSize : gridSize;
          const maxX = rect ? Math.max(minX, rect.x + rect.width - gridSize) : Math.max(minX, (Number(activeScene.width) || 2000) - gridSize);
          const maxY = rect ? Math.max(minY, rect.y + rect.height - gridSize) : Math.max(minY, (Number(activeScene.height) || 2000) - gridSize);

          const landX = Math.max(minX, Math.min(maxX, Math.round(baseX + scatter.dxMeters * pxPerMeter)));
          const landY = Math.max(minY, Math.min(maxY, Math.round(baseY + scatter.dyMeters * pxPerMeter)));

          const offsets = computeFormationOffsets(actors.length, gridSize);
          const tokenPayloads = [];
          for (let i = 0; i < actors.length; i++) {
            const a = actors[i];
            const off = offsets[i] || { dx: 0, dy: 0 };
            const rawX = Math.max(minX, Math.min(maxX, landX + off.dx));
            const rawY = Math.max(minY, Math.min(maxY, landY + off.dy));
            const snapped = _snapToGrid(rawX, rawY, gridSize);
            let td = null;
            if (typeof a.getTokenDocument === "function") {
              try {
                const doc = await a.getTokenDocument({ x: snapped.x, y: snapped.y });
                td = doc?.toObject ? doc.toObject() : doc;
              } catch { td = null; }
            }
            if (!td) {
              const proto = a.prototypeToken?.toObject ? a.prototypeToken.toObject() : (a.prototypeToken || {});
              td = {
                ...proto,
                name: proto.name || a.name,
                actorId: a.id,
                texture: proto.texture || { src: a.img || "icons/svg/mystery-man.svg" },
                x: snapped.x,
                y: snapped.y
              };
            } else {
              td.x = snapped.x;
              td.y = snapped.y;
            }
            tokenPayloads.push(td);
          }

          await activeScene.createEmbeddedDocuments("Token", tokenPayloads);
          globalThis.canvas?.animatePan?.({ x: landX, y: landY, duration: 600 });

          const chatHtml = buildDropTelemetryChatHtml({
            shipName: shipActor.name,
            craftLabel,
            sceneName: activeScene.name,
            skillLabel: prof.skillLabel,
            skillVal,
            crBonus,
            craftMod: prof.testMod,
            extraMod,
            threshold,
            rollTotal: roll.total,
            evalResult: res,
            scatter,
            deployedNames: actors.map(a => a.name),
            landingCoords: { x: landX, y: landY }
          });

          const dropMsg = {
            speaker: globalThis.ChatMessage.getSpeaker?.({ actor: shipActor }) ?? { alias: shipActor.name },
            content: chatHtml,
            rolls: [roll, dirRoll, distRoll],
            sound: globalThis.CONFIG?.sounds?.dice
          };
          await globalThis.ChatMessage?.create?.(globalThis.game?.settings ? applyChatMode(dropMsg, chatMode()) : dropMsg);

          globalThis.ui?.notifications?.info?.(`Высажено токенов: ${tokenPayloads.length} (${craftLabel})`);
          return true;
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "deploy"
  }, {
    classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog", "wh-attack-dialog"],
    width: 560,
    resizable: true
  });
  dlg.render(true);
  return dlg;
}
