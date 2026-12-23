// Canvas не наследует переменные CSS. Цвета берём с Картографа при смене
// темы или размера текста, без повторного чтения стилей в каждом кадре.
const defaults = {
  "bg-0":"#050a08", "bg-2":"#11201a", "edge-hi":"#f0d58c",
  "ink":"#e3dac2", "ink-hi":"#f6eed8", "ink-dim":"#92ad9f",
  "acc":"#5bf0a8", "acc-hi":"#b6ffda"
};

function palette(style, key) {
  const tokens = {};
  for (const [name, fallback] of Object.entries(defaults)) {
    const value = style?.getPropertyValue("--sx-" + name)?.trim();
    // В выносках к цвету добавляется байт прозрачности.
    tokens[name] = /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  }
  const size = Math.round(parseFloat(style?.getPropertyValue("--wfz")) || 0);
  const family = style?.getPropertyValue("--f-label")?.trim() || '"WH PT Sans Narrow", sans-serif';
  return {
    key, size, base:tokens["bg-0"], panel:tokens["bg-2"], edge:tokens["edge-hi"],
    ink:tokens.ink, bright:tokens["ink-hi"], muted:tokens["ink-dim"],
    accent:tokens.acc, active:tokens["acc-hi"],
    font:`600 ${13+size}px ${family}`, sub:`400 ${12+size}px ${family}`
  };
}

export const defaultMapTheme = palette(null, "");
const cached = new WeakMap();
export function mapTheme(host) {
  const doc = host?.ownerDocument;
  if (!doc?.defaultView) return defaultMapTheme;
  const key = doc.documentElement.className;
  const current = cached.get(host);
  if (current?.key === key) return current;
  const theme = palette(doc.defaultView.getComputedStyle(host), key);
  cached.set(host, theme);
  return theme;
}
