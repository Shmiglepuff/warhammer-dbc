// module/apps/hud/model.mjs
// Константы HUD, резолв текущего актёра панели, профили ударов и окружение сцены.

import { envView } from "../../constants/environment.mjs";
import { readEnvForScene } from "../../constants/scene-nexus.mjs";

export const SYSTEM = "warhammer-dbc";
export const TPL = `systems/${SYSTEM}/templates/apps/hud.hbs`;
export const EL_ID = "wh-hud";

export const PSY_TARGETED = new Set(["attack", "psychicShoot", "psychicBlade", "touch", "change", "duration", "indirect"]);

export const UNARMED_STRIKES = {
  fist: {
    key: "fist", icon: "fa-hand-fist", label: "Удар кулаком", wsBonus: 0,
    damage: "1d5-3+S.b", damageAstartes: "1d10+S.b", damageType: "impact", pen: 0,
    props: "Primitive", chatNote: ""
  },
  kick: {
    key: "kick", icon: "fa-shoe-prints", label: "Пинок", wsBonus: 0,
    damage: "1d5-1+S.b", damageAstartes: "1d10+2+S.b", damageType: "impact", pen: 0,
    props: "Imprecise, Primitive", chatNote: "Досягаемость 2 м."
  },
  headbutt: {
    key: "headbutt", icon: "fa-user", label: "Удар головой", wsBonus: 0,
    damage: "1d5-4+S.b", damageAstartes: "1d10-1+S.b", damageType: "impact", pen: 0,
    props: "Cheap Shot, Imprecise, Primitive", chatNote: ""
  }
};

export function gunMeleeStrike(weapon) {
  const cls = weapon.system?.weaponClass;
  const p = ({
    pistol:     { dmg: "1d5-2+S.b",  type: "Булава", reach: "1 м",   mod: -10 },
    basic:      { dmg: "1d10-2+S.b", type: "Посох",  reach: "2–3 м", mod: -10 },
    heavy:      { dmg: "2d10-4+S.b", type: "Булава", reach: "3 м",   mod: -20 },
    launcher:   { dmg: "2d10-4+S.b", type: "Булава", reach: "3 м",   mod: -20 },
    stationary: { dmg: "2d10-4+S.b", type: "Булава", reach: "3 м",   mod: -20 }
  })[cls] || { dmg: "1d10-2+S.b", type: "Посох", reach: "2–3 м", mod: -10 };
  return {
    label: weapon.name, headerSuffix: "удар оружием в упор",
    wsBonus: p.mod, damage: p.dmg, damageType: "impact", pen: 0,
    props: "Imprecise, Primitive",
    chatNote: `Импровизированное рукопашное — как ${p.type}, досягаемость ${p.reach}.`
  };
}

export const ARMOR_PARTS = [
  { key: "head",     part: "head",      label: "Голова",      abbr: "Гл" },
  { key: "body",     part: "body",      label: "Торс",        abbr: "Т"  },
  { key: "leftArm",  part: "left-arm",  label: "Левая рука",  abbr: "ЛР" },
  { key: "rightArm", part: "right-arm", label: "Правая рука", abbr: "ПР" },
  { key: "leftLeg",  part: "left-leg",  label: "Левая нога",  abbr: "ЛН" },
  { key: "rightLeg", part: "right-leg", label: "Правая нога", abbr: "ПН" }
];

export const CHAR_TYPES = new Set(["character", "daemon", "demonPrince"]);
export const HUD_TYPES = ["character", "daemon", "demonPrince", "ship", "vehicle"];

export function hudActor() {
  if (!game.user) return null;
  const mine = game.user.character;
  if (game.user.isGM) {
    const t = canvas?.tokens?.controlled?.[0]?.actor;
    if (HUD_TYPES.includes(t?.type)) return t;
    return HUD_TYPES.includes(mine?.type) ? mine : null;
  }
  const t = canvas?.tokens?.controlled?.[0]?.actor;
  if ((t?.type === "ship" || t?.type === "vehicle") && t.isOwner) return t;
  if (CHAR_TYPES.has(mine?.type)) return mine;
  if (CHAR_TYPES.has(t?.type) && t.isOwner) return t;
  const own = game.actors?.filter(a => (CHAR_TYPES.has(a.type) || a.type === "ship") && a.isOwner) ?? [];
  return own.length === 1 ? own[0] : null;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const pctOf = (v, max) => clamp(Math.round((Number(v) || 0) / (Number(max) || 1) * 100), 0, 100);

export function armorColor(ap) {
  ap = Number(ap) || 0;
  if (ap <= 0) return "var(--rt-muted, #6a7c72)";
  if (ap <= 3) return "color-mix(in srgb, var(--hw-crt, #4dffa6) 45%, var(--rt-muted, #4a6b58))";
  if (ap <= 6) return "color-mix(in srgb, var(--hw-crt, #4dffa6) 68%, var(--rt-muted, #4a6b58))";
  if (ap <= 9) return "color-mix(in srgb, var(--hw-crt, #4dffa6) 86%, var(--rt-muted, #4a6b58))";
  return "var(--hw-crt-hi, #a8ffd0)";
}

export const WOUND_COLOR = {
  healthy: "var(--hud-hp-ok, var(--hw-crt, #69d49a))",
  wounded: "#dfbd64",
  nearcrit: "#dd7c35",
  critical: "#d94348"
};

export function hudEnv() {
  try {
    const scene = canvas?.scene ?? game.scenes?.current;
    if (!scene) return null;
    const v = envView(readEnvForScene(scene));
    return {
      weatherIcon: v.weather.icon, weatherLabel: v.weather.label, weatherTone: v.weather.tone,
      temp: v.temp.value, tempTone: v.temp.tone, tempTest: v.temp.testSigned ? `T${v.temp.testSigned}` : "",
      gravity: v.gravity.kind === "zero" ? "0G" : Number(v.gravity.value).toFixed(1) + "G", gravityTone: v.gravity.tone,
      rad: v.rad.active ? `ур. ${v.rad.value}` : "норма", radActive: !!v.rad.active, radTone: v.rad.tone,
      note: v.note || ""
    };
  } catch { return null; }
}
