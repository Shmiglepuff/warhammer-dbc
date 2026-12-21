// module/apps/veil/state.mjs
// Состояние вкладок окна Завесы и Мистики, сигил, утилиты урона и выбора актёров.

import { TAROT_SPREADS } from "../../constants/tarot.mjs";
import { resolveVeilContainer } from "../../constants/scene-nexus.mjs";
import { clamp } from "../../helpers/utils.mjs";

export function _newJourney() {
  return {
    shipId: "", gellar: "ok", occulum: "ok", warpEngineDmg: false, emergency: false,
    ignoreRiftHazard: false,
    entryLoc: "mandeville", stability: "", stabilityMult: 1, psyMod: 0, beaconHidden: false,
    baseDuration: null, beaconMod: 0, days: 0,
    senseSkill: "", navSkill: "", helmSkill: ""   // Навыки Проводника (Psyniscience/Navigation/Operate)
  };
}

export function _newRitual() {
  return {
    ritualistId: "", name: "", type: "summon",
    skillValue: "", testChar: "", gmMod: -20,
    assistants: 0, assistBonus: 10,
    summon: {}, curseFam: "close", curseSymp: {},
    numerology: {}, numMod: 0, psyker: false, psykerBonus: 0,
    aversionPerFail: 5
  };
}

export function _tarotSlots(spreadKey) {
  return (TAROT_SPREADS[spreadKey]?.positions || []).map(() => ({ cardN: null, reversed: false }));
}

/**
 * Прибавить плоский бонус к строке урона, корректно сохраняя хвостовой тип/заметку
 * (например, "1d10+3 E" + 4 → "1d10+7 E", "1d10 E" + 4 → "1d10+4 E").
 */
export function _addFlatDamage(dmg, n) {
  const s = String(dmg || "").trim();
  const delta = Number(n) || 0;
  if (!delta) return s;

  const m = s.match(/^((?:\d*d\d+)(?:\s*[+-]\s*\d*d\d+)*)((?:\s*[+-]\s*\d+)?)(\s*.*)$/i);
  if (m) {
    const dice = m[1].trim();
    const flatPart = m[2].replace(/\s+/g, "");
    const tail = m[3] || "";
    const cur = flatPart ? (parseInt(flatPart, 10) || 0) : 0;
    const nv = cur + delta;
    const nextFlat = nv === 0 ? "" : `${nv > 0 ? "+" : ""}${nv}`;
    return `${dice}${nextFlat}${tail}`;
  }

  const m2 = s.match(/^(.*?)([+-]\s*\d+)(\s*(?:[^0-9+-].*)?)$/);
  if (m2) {
    const base = m2[1].trim();
    const cur = parseInt(m2[2].replace(/\s+/g, ""), 10) || 0;
    const tail = m2[3] || "";
    const nv = cur + delta;
    const nextFlat = nv === 0 ? "" : `${nv > 0 ? "+" : ""}${nv}`;
    return `${base}${nextFlat}${tail}`.trim();
  }

  const m3 = s.match(/^(\d+)(\s*.*)$/);
  if (m3) {
    const nv = (parseInt(m3[1], 10) || 0) + delta;
    return `${nv}${m3[2] || ""}`;
  }

  return s ? `${s}${delta > 0 ? "+" : ""}${delta}` : `${delta > 0 ? "+" : ""}${delta}`;
}

export function _newDefile() {
  return {
    weaponUuid: "", god: "undivided", demonName: "",
    demonFormula: "lesser", demonWb: 4, demonInf: 8, binding: 3,
    resonance: {}, ironwork: 0, gmMod: 0,
    ritualistId: "", skillValue: "",
    trueNameKnown: false, demonWilling: false, sacrificedAssist: 0
  };
}

export function currentScene() {
  return globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;
}

export function veilContainerLabel(scene, opts = null) {
  const c = resolveVeilContainer(scene, opts);
  if (c.kind === "subgroup") return `Подгруппа: ${c.label}`;
  return c.kind === "group" ? `Группа: ${c.label}` : (scene?.name || "— нет сцены —");
}

const SIGIL_RUNES = ["ᚠ", "ᚢ", "ᚦ", "ᚨ", "ᚱ", "ᚲ", "ᚷ", "ᚹ", "ᚺ", "ᚾ", "ᛁ", "ᛃ", "ᛇ", "ᛈ", "ᛉ", "ᛊ"];

export function veilSigil(total) {
  const t = clamp(Number(total) || 0, -5, 5);
  const C = 130;
  const pt = (deg, r) => {
    const a = (deg - 90) * Math.PI / 180;
    return [C + r * Math.cos(a), C + r * Math.sin(a)];
  };
  const ward = Math.max(0, -t) / 5;
  const warp = Math.max(0, t) / 5;
  const litRunes = Math.round((t < 0 ? ward : warp) * 16);
  const runes = SIGIL_RUNES.map((g, i) => {
    const [x, y] = pt(i * 22.5, 112);
    const lit = i < litRunes;
    return {
      g, x: x.toFixed(1), y: (y + 5).toFixed(1), rot: (i * 22.5).toFixed(1),
      cls: lit ? (t < 0 ? "ward" : "warp") : "", d: (i * 0.09).toFixed(2)
    };
  });
  const litRays = Math.round(warp * 8);
  const RAY_ORDER = [0, 4, 2, 6, 1, 5, 3, 7];
  const rays = Array.from({ length: 8 }, (_, i) => {
    const rank = RAY_ORDER.indexOf(i);
    const deg = i * 45;
    const [x1, y1] = pt(deg, 22), [x2, y2] = pt(deg, 78);
    const [hl, hl2] = [pt(deg - 7, 66), pt(deg + 7, 66)];
    return {
      x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1),
      head: `${x2.toFixed(1)},${y2.toFixed(1)} ${hl[0].toFixed(1)},${hl[1].toFixed(1)} ${hl2[0].toFixed(1)},${hl2[1].toFixed(1)}`,
      lit: rank < litRays, d: (rank * 0.12).toFixed(2)
    };
  });
  const mp = (deg, r) => {
    const a = (deg - 90) * Math.PI / 180;
    return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  };
  const miniDots = runes.map((r, i) => {
    const [x, y] = mp(i * 22.5, 44);
    return { x: x.toFixed(1), y: y.toFixed(1), cls: r.cls };
  });
  const miniRays = rays.map((r, i) => {
    const [x1, y1] = mp(i * 45, 9), [x2, y2] = mp(i * 45, 30);
    return { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), lit: r.lit };
  });
  return {
    sRunes: runes, sRays: rays, sMiniDots: miniDots, sMiniRays: miniRays,
    sWard: ward.toFixed(3), sWarp: warp.toFixed(3),
    sSpin: (90 - warp * 70 + ward * 60).toFixed(0), sStable: t === 0
  };
}

export function navigatorsList() {
  const fromTokens = (globalThis.canvas?.tokens?.placeables || [])
    .map(t => t.actor).filter(a => a?.type === "character" && a.system?.subrace === "navigator");
  const all = (globalThis.game?.actors || []).filter(a => a.type === "character" && a.system?.subrace === "navigator");
  const map = new Map();
  for (const a of [...fromTokens, ...all]) if (a && !map.has(a.id)) map.set(a.id, a);
  return [...map.values()];
}

export function resolveNavigator(app) {
  const navs = navigatorsList();
  let actor = navs.find(a => a.id === app._uiState.navId) || null;
  if (!actor && navs.length) {
    actor = navs[0];
    app._uiState.navId = actor.id;
  } else if (!actor) {
    app._uiState.navId = "";
  }
  return actor;
}

export function ritualActorsList() {
  const ids = new Set((globalThis.canvas?.tokens?.placeables || []).map(t => t.actor?.id).filter(Boolean));
  return (globalThis.game?.actors || [])
    .filter(a => a.type === "character" && ids.has(a.id) && (game.user.isGM || a.isOwner))
    .map(a => ({ id: a.id, name: a.name }))
    .sort((x, y) => x.name.localeCompare(y.name, "ru"));
}
