// module/constants/aeldari-path-passives.mjs
// Лёгкий индекс автоматических пассивов Путей Аэльдари (без 210 КБ лора и описаний).

export const PATH_GRADE_ORDER = ["novice", "next", "master", "lost"];

export const AELDARI_PATH_AUTO = Object.freeze({
  warlock: {
    next: { charBonus: { wp: 2 } },
    lost: { charBonus: { wp: 2 } }
  },
  spiritseer: {
    next: { charBonus: { wp: 2 } },
    lost: { charBonus: { wp: 2 } }
  },
  bonesinger: {
    next: { charBonus: { wp: 2 } },
    lost: { charBonus: { wp: 2 } }
  },
  farseer: {
    next:   { charBonus: { wp: 2 } },
    master: { charBonus: { wp: 2 } },
    lost:   { charBonus: { wp: 2 } }
  },
  damnation: {
    novice: { corLimit: 25, whilePure: true },
    next:   { corLimit: 25, whilePure: true },
    master: { corLimit: 25, whilePure: true },
    lost:   { corLimit: 50 }
  },
  civilPsyker: {
    lost: { charBonus: { wp: 1 } }
  },
  ebonTalons: {
    novice: { charBonus: { s: 1, t: 1 } },
    next:   { charBonus: { s: 1, t: 1 } },
    master: { charBonus: { s: 1, t: 1 } },
    lost:   { charBonus: { s: 1, t: 1 } }
  }
});

const _CHAOS_ALIGNS = new Set(["khorne", "nurgle", "slaanesh", "tzeentch", "unaligned"]);

/**
 * Кумулятивные пассивы по достигнутым градациям Путей Аэльдари.
 * paths: [{ key, grade }]
 * opts: { pure?: boolean, alignment?: string } (по умолчанию pure = true)
 * → { charBonus: { wp: 2, ... }, corLimit: 25 }
 */
export function computePathPassives(paths, opts = {}) {
  const charBonus = {};
  let corLimit = 0;
  if (!Array.isArray(paths) || !paths.length) return { charBonus, corLimit };
  const pure = typeof opts === "boolean"
    ? opts
    : (opts?.pure !== undefined
      ? Boolean(opts.pure)
      : (opts?.alignment ? !_CHAOS_ALIGNS.has(String(opts.alignment).toLowerCase()) : true));
  for (const row of paths) {
    const autoGrades = AELDARI_PATH_AUTO[row?.key];
    if (!autoGrades) continue;
    const gradeIdx = PATH_GRADE_ORDER.indexOf(row.grade);
    if (gradeIdx < 0) continue;
    const localChar = {};
    let localCor = 0;
    for (let i = 0; i <= gradeIdx; i++) {
      const auto = autoGrades[PATH_GRADE_ORDER[i]];
      if (!auto) continue;
      if (auto.charBonus) {
        for (const [k, v] of Object.entries(auto.charBonus)) {
          localChar[k] = (localChar[k] || 0) + v;
        }
      }
      if (auto.corLimit && (!auto.whilePure || pure)) {
        localCor = Math.max(localCor, auto.corLimit);
      }
    }
    for (const [k, v] of Object.entries(localChar)) {
      charBonus[k] = (charBonus[k] || 0) + v;
    }
    corLimit = Math.max(corLimit, localCor);
  }
  return { charBonus, corLimit };
}
