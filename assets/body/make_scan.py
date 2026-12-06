# Обработка PNG-фигуры для био-скана: из тонких контуров частей делает
#  • <part>-fill.png  — залитая область части (силуэт поделён между частями
#                        по ближайшему контуру),
#  • <part>-line.png  — утолщённый контур части + тонкие швы на стыках,
#  • органы (heart/lungs/brain) — заливка внутри собственного контура,
#  • scan.json        — опорные точки (центроиды частей, нижние сегменты конечностей).
# Запуск: python make_scan.py <папка sm-исходников> <папка вывода>
import sys, json
import numpy as np
from PIL import Image, ImageDraw

src, out = sys.argv[1], sys.argv[2]
PARTS = ["head", "body", "left-arm", "right-arm", "left-leg", "right-leg"]
ORGANS = ["heart", "lungs", "brain"]

def load(name):
    return np.array(Image.open(f"{src}/{name}.png").convert("RGBA"))[..., 3] > 40

def dilate(m, r):
    o = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r: continue
            sh = np.zeros_like(m)
            ys = slice(max(dy, 0), m.shape[0] + min(dy, 0)); yd = slice(max(-dy, 0), m.shape[0] + min(-dy, 0))
            xs = slice(max(dx, 0), m.shape[1] + min(dx, 0)); xd = slice(max(-dx, 0), m.shape[1] + min(-dx, 0))
            sh[ys, xs] = m[yd, xd]
            o |= sh
    return o

def flood_inside(line):
    im = Image.fromarray((line * 255).astype("uint8"), "L").copy()
    ImageDraw.floodfill(im, (0, 0), 128)
    a = np.array(im)
    return a != 128          # интерьер + сам контур

def save_mask(m, path, alpha=255, feather=True):
    a = (m * alpha).astype("float32")
    if feather:  # мягкий край в 1px
        k = np.zeros_like(a)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k += np.roll(np.roll(a, dy, 0), dx, 1)
        a = np.maximum(a * 0.6 + k * 0.1, 0)
    rgba = np.zeros(m.shape + (4,), "uint8"); rgba[..., :3] = 255; rgba[..., 3] = np.clip(a, 0, 255).astype("uint8")
    Image.fromarray(rgba, "RGBA").save(path, optimize=True)

lines = {p: load(p) for p in PARTS}
H, W = next(iter(lines.values())).shape
allline = np.zeros((H, W), bool)
for m in lines.values(): allline |= m
inside = flood_inside(dilate(allline, 1))

# Разметка силуэта по ближайшему контуру части (BFS-волна от контуров).
lab = np.zeros((H, W), "int8")
for i, p in enumerate(PARTS, 1): lab[(lines[p]) & (lab == 0)] = i
for _ in range(400):
    free = inside & (lab == 0)
    if not free.any(): break
    grew = False
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nb = np.roll(np.roll(lab, dy, 0), dx, 1)
        take = free & (nb > 0) & (lab == 0)
        if take.any(): lab[take] = nb[take]; grew = True
    if not grew: break

# Голова заканчивается у основания шеи (ниже — торс, без клина в грудь).
neck_y = int(np.where(lines["head"])[0].max()) + 2
hb = PARTS.index("head") + 1; bb = PARTS.index("body") + 1
lab[(lab == hb) & (np.arange(H)[:, None] > neck_y)] = bb
meta = {"size": [W, H], "parts": {}, "organs": {}}
for i, p in enumerate(PARTS, 1):
    region = (lab == i) & inside
    save_mask(region, f"{out}/{p}-fill.png")
    # шов: край области, граничащий с другой частью
    other = np.zeros((H, W), bool)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        nb = np.roll(np.roll(lab, dy, 0), dx, 1)
        other |= region & (nb > 0) & (nb != i)
    edge = dilate(lines[p], 3)
    seam = dilate(other, 1) & ~edge
    rgba = np.zeros((H, W, 4), "uint8"); rgba[..., :3] = 255
    rgba[..., 3] = np.where(edge, 255, np.where(seam, 110, 0)).astype("uint8")
    Image.fromarray(rgba, "RGBA").save(f"{out}/{p}-line.png", optimize=True)
    ys, xs = np.where(region)
    y0, y1 = ys.min(), ys.max()
    low = ys > (y0 + (y1 - y0) * 0.55)           # нижний сегмент (предплечье / голень)
    meta["parts"][p] = {
        "c": [int(xs.mean()), int(ys.mean())],
        "low": [int(xs[low].mean()), int(ys[low].mean())],
        "bbox": [int(xs.min()), int(y0), int(xs.max()), int(y1)]
    }

for o in ORGANS:
    ln = load(o)
    fill = flood_inside(dilate(ln, 1))
    save_mask(fill & ~dilate(ln, 2), f"{out}/{o}-fill.png")
    rgba = np.zeros((H, W, 4), "uint8"); rgba[..., :3] = 255; rgba[..., 3] = (dilate(ln, 2) * 255).astype("uint8")
    Image.fromarray(rgba, "RGBA").save(f"{out}/{o}-line.png", optimize=True)
    ys, xs = np.where(fill)
    meta["organs"][o] = {"c": [int(xs.mean()), int(ys.mean())], "bbox": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]}

json.dump(meta, open(f"{out}/scan.json", "w"), indent=1)
print(json.dumps(meta))
