// module/necrons/state.mjs
// Лёгкие чистые функции чтения состояния Некрокузнеца из флагов актёра
// (выделено из console.mjs, чтобы necrons/boot.mjs не втягивал UI и arcana-powers на старте).

const SYS = "warhammer-dbc";

/** Определяет законный носитель Некрокузнеца: "astartes" (Панцирный Контур) или "human" (Фрейм). */
export function necrosmithCarrier(actor) {
  const explicit = actor?.getFlag?.(SYS, "necrosmithCarrier") || actor?.getFlag?.(SYS, "necron")?.carrier;
  if (explicit === "astartes" || explicit === "human") return explicit;
  const race = String(actor?.system?.race || "").toLowerCase();
  if (/astartes|csm|space\s*marine|астартес|космодесант/i.test(race)) return "astartes";
  return "human";
}

/** Текущая Стадия Некрокузнеца (0–5) с совместимостью со старыми флагами. */
export function necroStage(actor) {
  const direct = actor?.getFlag?.(SYS, "necrosmithStage");
  if (direct !== undefined && direct !== null) return Math.max(0, Math.min(5, Number(direct) || 0));
  const nFlag = actor?.getFlag?.(SYS, "necron")?.stage;
  if (nFlag !== undefined && nFlag !== null) return Math.max(0, Math.min(5, Number(nFlag) || 0));
  const legacy = actor?.getFlag?.(SYS, "nl")?.necroStage;
  return Math.max(0, Math.min(5, Number(legacy) || 0));
}

export function hackState(actor) {
  const f = actor?.getFlag?.(SYS, "nlHack") || {};
  return {
    hacking: Array.isArray(f.hacking) ? f.hacking : [],
    slaves: Array.isArray(f.slaves) ? f.slaves : [],
    livingMetal: Math.max(0, Number(f.livingMetal) || 0),
    masked: !!f.masked,
    overclocked: (f.overclocked && typeof f.overclocked === "object") ? f.overclocked : {},
    nodalSpent: Math.max(0, Number(f.nodalSpent) || 0)
  };
}

/** Полное состояние флагов Некрона (Liber Aeternum). */
export function necronFlags(actor) {
  const f = actor?.getFlag?.(SYS, "necron") || {};
  return {
    evacuated: !!f.evacuated,
    protocols: f.protocols || [],
    isNecron: Boolean(f.isNecron || actor?.system?.race === "necron"),
    dynasty: String(f.dynasty || ""),
    shellId: String(f.shellId || "awakened"),
    flowingMode: String(f.flowingMode || "none"),
    antiRegenLocked: Boolean(f.antiRegenLocked),
    reanimFails: Math.max(0, Number(f.reanimFails) || 0),
    activeProtocol: f.activeProtocol || null,
    flayer: Math.max(0, Math.min(100, Number(f.flayer) || 0)),
    destroyer: Math.max(0, Math.min(100, Number(f.destroyer) || 0)),
    degradation: Math.max(0, Number(f.degradation) || 0),
    quirks: Array.isArray(f.quirks) ? f.quirks : [],
    triarchOversight: Math.max(0, Math.min(3, Number(f.triarchOversight) || 0)),
    livingMetal: Math.max(0, Number(f.livingMetal) || 0)
  };
}
