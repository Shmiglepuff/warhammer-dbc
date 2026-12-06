// Геометрические примитивы для чистой симметричной геральдики Warhammer 40k (сетка 64×64, центр 32,32).

const r = (n) => Math.round(n * 100) / 100;

/** Зеркалит левую половину рисунка относительно оси x = 32. */
export const sym = (half) => `${half}<g transform="translate(64 0) scale(-1 1)">${half}</g>`;

/** Поворачивает фрагмент вокруг (cx, cy) на указанные углы (в градусах). */
export const rot = (frag, angles, cx = 32, cy = 32) =>
  angles.map((a) => (a === 0 ? frag : `<g transform="rotate(${a} ${cx} ${cy})">${frag}</g>`)).join("");

/** Строит зубчатую шестерню с внутренним вырезом (fill-rule="evenodd"). */
export function cogRing(cx, cy, rOuter, rRoot, rInner, teeth = 12, toothFrac = 0.44, angleOffset = -90) {
  const step = (Math.PI * 2) / teeth;
  const off = (angleOffset * Math.PI) / 180;
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = off + i * step;
    const a1 = a0 + step * (0.5 - toothFrac * 0.5);
    const a2 = a1 + step * 0.06;
    const a3 = a0 + step * (0.5 + toothFrac * 0.5) - step * 0.06;
    const a4 = a0 + step * (0.5 + toothFrac * 0.5);
    pts.push(
      [cx + rRoot * Math.cos(a0), cy + rRoot * Math.sin(a0)],
      [cx + rRoot * Math.cos(a1), cy + rRoot * Math.sin(a1)],
      [cx + rOuter * Math.cos(a2), cy + rOuter * Math.sin(a2)],
      [cx + rOuter * Math.cos(a3), cy + rOuter * Math.sin(a3)],
      [cx + rRoot * Math.cos(a4), cy + rRoot * Math.sin(a4)]
    );
  }
  const outer = `M${pts.map(([x, y]) => `${r(x)} ${r(y)}`).join("L")}Z`;
  if (!rInner) return outer;
  const hole = `M${r(cx + rInner)} ${r(cy)}A${r(rInner)} ${r(rInner)} 0 1 0 ${r(cx - rInner)} ${r(cy)}A${r(rInner)} ${r(rInner)} 0 1 0 ${r(cx + rInner)} ${r(cy)}Z`;
  return `${outer}${hole}`;
}

/** Классический стилизованный череп Империума с вырезанными глазницами, носом и зубами (evenodd). */
export function imperialSkull(cx = 32, cy = 32, scale = 1) {
  const body = `M0 -13C7.5 -13 12 -8 12 -1C12 3.2 10.2 6.2 8 8.2L7.2 12.8L4.8 12.8L4.8 9.8L2.8 9.8L2.8 13.2L0.8 13.2L0.8 9.8L-0.8 9.8L-0.8 13.2L-2.8 13.2L-2.8 9.8L-4.8 9.8L-4.8 12.8L-7.2 12.8L-8 8.2C-10.2 6.2 -12 3.2 -12 -1C-12 -8 -7.5 -13 0 -13Z`
    // Левая и правая глазницы
    + `M-6.8 -3.5C-4 -4.2 -1.8 -2.8 -1.8 -0.2C-1.8 2 -3.8 3.2 -6.4 2.8C-8.5 2.4 -9.2 0.2 -8.6 -1.8C-8.3 -2.7 -7.7 -3.3 -6.8 -3.5Z`
    + `M6.8 -3.5C4 -4.2 1.8 -2.8 1.8 -0.2C1.8 2 3.8 3.2 6.4 2.8C8.5 2.4 9.2 0.2 8.6 -1.8C8.3 -2.7 7.7 -3.3 6.8 -3.5Z`
    // Носовая полость
    + `M0 1.4L2.1 6L-2.1 6Z`;
  return `<g transform="translate(${r(cx)} ${r(cy)}) scale(${r(scale)})"><path d="${body}"/></g>`;
}

/** Острый геральдический луч (от (cx,cy) вверх длиной len, полуширина baseW). */
export function starRays(cx, cy, count, rInner, rOuter, halfAngleDeg = 10, startDeg = -90) {
  const paths = [];
  for (let i = 0; i < count; i++) {
    const a = ((startDeg + (360 / count) * i) * Math.PI) / 180;
    const da = (halfAngleDeg * Math.PI) / 180;
    const x0 = cx + rInner * Math.cos(a - da), y0 = cy + rInner * Math.sin(a - da);
    const xt = cx + rOuter * Math.cos(a), yt = cy + rOuter * Math.sin(a);
    const x1 = cx + rInner * Math.cos(a + da), y1 = cy + rInner * Math.sin(a + da);
    paths.push(`M${r(x0)} ${r(y0)}L${r(xt)} ${r(yt)}L${r(x1)} ${r(y1)}Z`);
  }
  return `<path d="${paths.join("")}"/>`;
}

/** Кольцо с вырезом (evenodd). */
export function ringPath(cx, cy, rOut, rIn) {
  return `M${r(cx + rOut)} ${r(cy)}A${r(rOut)} ${r(rOut)} 0 1 0 ${r(cx - rOut)} ${r(cy)}A${r(rOut)} ${r(rOut)} 0 1 0 ${r(cx + rOut)} ${r(cy)}Z`
    + `M${r(cx + rIn)} ${r(cy)}A${r(rIn)} ${r(rIn)} 0 1 0 ${r(cx - rIn)} ${r(cy)}A${r(rIn)} ${r(rIn)} 0 1 0 ${r(cx + rIn)} ${r(cy)}Z`;
}
