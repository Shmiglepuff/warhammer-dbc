// Из текста извлекаются только фиксированные обозначения и целые числа.
// Строки пользователя не передаются в Roll и не вычисляются как произвольный код.
const ids = { A: "ag", S: "s", T: "t", I: "int", W: "wp", P: "per", F: "fel", WS: "ws", BS: "bs", Inf: "inf" };
const bounded = value => Number.isInteger(value) && Math.abs(value) <= 10000;
function source(key, sys) {
  if (key === "Cor.b") return Math.floor(sys?.corruption?.value / 10);
  if (key === "бPR") return sys?.psyker?.rating;
  if (key === "тPR") return sys?.psyker?.currentRating;
  return sys?.characteristics?.[ids[key.split(".")[0]]]?.bonus;
}

export function eliteFormulas(text, sys) {
  const values = new Map(), actions = new Map();
  if (sys) {
    for (const m of text.matchAll(/(?<![\p{L}\d.])(Cor\.b|[тб]PR)(?![\p{L}\d])/gu)) {
      const n = source(m[1], sys);
      if (bounded(n)) values.set(m[1], n);
    }
    const products = /(?<![\p{L}\d.])(?:(\d{1,3})\s*×\s*)?((?:Inf|Cor|WS|BS|[ASTIWPF])\.b|[тб]PR)(?:\s*×\s*(\d{1,3}))?(?![\p{L}\d]|\s*×)/gu;
    for (const m of text.matchAll(products)) {
      if (!m[1] && !m[3]) continue;
      const n = source(m[2], sys) * Number(m[1] ?? 1) * Number(m[3] ?? 1);
      if (bounded(n)) values.set(m[0].replace(/\s/g, ""), n);
    }
    const dice = /(?<![\p{L}\d.])([1-9]\d?)d(100|20|10|8|6|5|4|3|2)\s*([+−–-])\s*((?:Inf|Cor|WS|BS|[ASTIWPF])\.b|[тб]PR)(?![\p{L}\d]|\s*[+−–×*/-]\s*[\p{L}\d])/gu;
    for (const m of text.matchAll(dice)) {
      if (Number(m[1]) > 20 || /(?:\.b|\d|PR)\s*[+×−-]\s*$/u.test(text.slice(0, m.index))) continue;
      const mod = source(m[4], sys) * (m[3] === "+" ? 1 : -1);
      if (!bounded(mod)) continue;
      const key = m[1] + "d" + m[2] + (mod >= 0 ? "+" : "") + mod;
      const hint = m[0] + " · бросить с текущим значением персонажа";
      actions.set(key, { key, label: key, dice: true, hint });
    }
  }
  return {
    actions: [...actions.values()],
    values: [...values].map(([name, value]) => ({ name, value: name + " = " + value }))
  };
}
