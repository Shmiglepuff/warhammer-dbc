# -*- coding: utf-8 -*-
"""
Crisp 2K PBR normalization, unsharp-mask clarity pass, targeted emissive window extraction,
and sharp LOD generation for the 6 Meshy 7.1 Commorragh 3D Hero Monuments in Blender 5.3.

Usage:
  blender -b --factory-startup -P tools/blender/process_commorragh_models.py -- --raw-dir <dir>
"""

import argparse
import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bpy
import numpy as np
from mathutils import Vector

from _wh_lib import clear_scene, count_tris

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "sector", "models", "webway")
LOD_DIR = os.path.join(OUT_DIR, "lod")

COMMORRAGH_MODELS = [
    ("commorragh-black-heart",     "emerald"),
    ("commorragh-crucibael",       "crimson_violet"),
    ("commorragh-khaines-gate",    "crimson_violet"),
    ("commorragh-coven-spire",     "cyan_gold"),
    ("commorragh-starport",        "cyan_gold"),
    ("commorragh-shrine",          "warm_gold"),
    ("commorragh-sec-maegra",      "warm_gold"),
    ("commorragh-sprawls",         "crimson_violet"),
    ("commorragh-slave-promenade", "crimson_violet"),
    ("commorragh-bone-pits",       "cyan_gold"),
    ("commorragh-sky-track",       "crimson_violet"),
]

# Высокое чёткое разрешение без мыла (2K Hero / 1K LOD)
HERO_MAX_TRIS = 18000
HERO_MAX_TEX = 2048
LOD_MAX_TRIS = 5000
LOD_MAX_TEX = 1024


def _import_meshy_glb(glb_path: str, joined_name: str):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    created = list(set(bpy.data.objects) - before)
    meshes = [o for o in created if o.type == "MESH"]
    empties = [o for o in created if o.type != "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh objects found in {glb_path}")

    for m in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    for e in empties:
        try:
            bpy.data.objects.remove(e, do_unlink=True)
        except Exception:
            pass

    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = joined_name

    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    try:
        # Острый угол 34° сохраняет бритвенные готические грани обсидиана (без замыливания!)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(34.0))
    except Exception:
        pass
    return ob


def _normalize_monument(ob):
    """Center X/Y, ground bottom cleanly at Z = -0.06, scale bounding radius to 1.0."""
    bpy.context.view_layer.update()
    pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    cz = (min(zs) + max(zs)) * 0.5
    rad = max(max(abs(p.x - cx), abs(p.y - cy), abs(p.z - cz)) for p in pts)
    if rad < 1e-5:
        rad = 1.0
    me = ob.data
    scale = 1.0 / rad
    min_z_scaled = (min(zs) - cz) * scale
    z_lift = -0.06 - min_z_scaled
    n_verts = len(me.vertices)
    if n_verts > 0:
        coords = np.empty(n_verts * 3, dtype=np.float32)
        me.vertices.foreach_get("co", coords)
        pts_np = coords.reshape((n_verts, 3))
        pts_np[:, 0] = (pts_np[:, 0] - cx) * scale
        pts_np[:, 1] = (pts_np[:, 1] - cy) * scale
        pts_np[:, 2] = (pts_np[:, 2] - cz) * scale + z_lift
        me.vertices.foreach_set("co", pts_np.ravel())
    ob.location = (0.0, 0.0, 0.0)
    ob.rotation_euler = (0.0, 0.0, 0.0)
    ob.scale = (1.0, 1.0, 1.0)
    me.update()


def _ensure_white_vcol(ob):
    while ob.data.color_attributes:
        ob.data.color_attributes.remove(ob.data.color_attributes[0])
    ca = ob.data.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    ob.data.color_attributes.active_color = ca
    ob.data.color_attributes.active_color_index = 0
    arr = np.ones(len(ca.data) * 4, dtype=np.float32)
    ca.data.foreach_set("color", arr)


def _find_principled_and_base_image(mat):
    if not mat or not mat.node_tree:
        return None, None, False
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return None, None, False
    em_in = bsdf.inputs.get("Emission Color")
    has_emit = bool(em_in and em_in.is_linked and em_in.links[0].from_node.type == "TEX_IMAGE")
    base_img = None
    bc_in = bsdf.inputs.get("Base Color")
    if bc_in and bc_in.is_linked:
        stack = [bc_in.links[0].from_node]
        seen = set()
        while stack:
            n = stack.pop()
            if n in seen:
                continue
            seen.add(n)
            if n.type == "TEX_IMAGE" and n.image and "occlusion" not in n.image.name.lower():
                base_img = n.image
                break
            for inp in n.inputs:
                if inp.is_linked:
                    stack.append(inp.links[0].from_node)
    return bsdf, base_img, has_emit


def _sharpen_albedo_unsharp(base_img, amount: float = 0.42):
    """Лёгкая нерезкая маска 3x3 на albedo-карте в numpy — убирает мыло на обсидиановых стыках и окнах."""
    w, h = int(base_img.size[0]), int(base_img.size[1])
    if w < 64 or h < 64:
        return
    px = np.empty(w * h * 4, dtype=np.float32)
    base_img.pixels.foreach_get(px)
    rgba = px.reshape((h, w, 4))
    rgb = rgba[:, :, :3]
    # Быстрое 3x3 размытие по Гауссу для unsharp mask
    pad = np.pad(rgb, ((1, 1), (1, 1), (0, 0)), mode="edge")
    blur = (
        pad[0:-2, 0:-2] + 2.0 * pad[0:-2, 1:-1] + pad[0:-2, 2:]
        + 2.0 * pad[1:-1, 0:-2] + 4.0 * pad[1:-1, 1:-1] + 2.0 * pad[1:-1, 2:]
        + pad[2:, 0:-2] + 2.0 * pad[2:, 1:-1] + pad[2:, 2:]
    ) * (1.0 / 16.0)
    sharp = np.clip(rgb + (rgb - blur) * amount, 0.0, 1.0)
    rgba[:, :, :3] = sharp
    base_img.pixels.foreach_set(rgba.ravel())
    base_img.pack()


def _extract_commorragh_emissive(ob, mode: str, model_id: str):
    for slot_idx, slot in enumerate(ob.material_slots):
        mat = slot.material
        bsdf, base_img, has_emit = _find_principled_and_base_image(mat)
        if not bsdf or not base_img:
            continue
        _sharpen_albedo_unsharp(base_img, amount=0.42)
        if has_emit:
            continue
        w, h = int(base_img.size[0]), int(base_img.size[1])
        if w < 16 or h < 16:
            continue

        px = np.empty(w * h * 4, dtype=np.float32)
        base_img.pixels.foreach_get(px)
        rgba = px.reshape((h, w, 4))
        r, g, b = rgba[:, :, 0], rgba[:, :, 1], rgba[:, :, 2]
        out = np.zeros_like(rgba)
        out[:, :, 3] = 1.0

        strength = 2.4
        if mode == "emerald":
            mask = (g > 0.28) & (g > r * 1.32) & ((g - r) > 0.09)
            strength = 2.8
            gain = np.clip((g - r) / 0.36, 0.3, 1.0) ** 1.15
            out[mask, 0] = np.clip(r[mask] * 0.25 * gain[mask], 0, 1)
            out[mask, 1] = np.clip(g[mask] * 1.35 * gain[mask], 0, 1)
            out[mask, 2] = np.clip(b[mask] * 0.95 * gain[mask], 0, 1)
        elif mode == "crimson_violet":
            mask = (
                ((r > 0.38) & (r > g * 1.55) & ((r - g) > 0.14))
                | ((b > 0.38) & (r > 0.26) & (b > g * 1.45) & ((b - g) > 0.14))
            )
            strength = 2.7
            gain = np.clip((np.maximum(r, b) - g * 1.1) / 0.38, 0.3, 1.0) ** 1.2
            out[mask, 0] = np.clip(r[mask] * 1.25 * gain[mask], 0, 1)
            out[mask, 1] = np.clip(g[mask] * 0.26 * gain[mask], 0, 1)
            out[mask, 2] = np.clip(b[mask] * 1.20 * gain[mask], 0, 1)
        elif mode == "cyan_gold":
            mask = (b > 0.32) & (g > 0.32) & ((g + b) > r * 1.85) & ((np.maximum(g, b) - r) > 0.12)
            strength = 2.6
            gain = np.clip((np.maximum(g, b) - r) / 0.34, 0.3, 1.0) ** 1.15
            out[mask, 0] = np.clip(r[mask] * 0.30 * gain[mask], 0, 1)
            out[mask, 1] = np.clip(g[mask] * 1.25 * gain[mask], 0, 1)
            out[mask, 2] = np.clip(b[mask] * 1.30 * gain[mask], 0, 1)
        else:
            mask = (r > 0.72) & (g > 0.48) & (b < 0.28) & ((r - b) > 0.45)
            strength = 2.4
            gain = np.clip((r - b - 0.36) / 0.34, 0.3, 1.0) ** 1.2
            out[mask, 0] = np.clip(r[mask] * 1.18 * gain[mask], 0, 1)
            out[mask, 1] = np.clip(g[mask] * 0.90 * gain[mask], 0, 1)
            out[mask, 2] = np.clip(b[mask] * 0.32 * gain[mask], 0, 1)

        hits = int(mask.sum())
        if hits < 40:
            continue
        frac = float(hits) / float(w * h)
        if frac > 0.20:
            strength = max(1.2, round(strength * (0.20 / frac), 2))

        em_img = bpy.data.images.new(name=f"{model_id}_emit_{slot_idx}", width=w, height=h, alpha=False)
        em_img.colorspace_settings.name = "sRGB"
        em_img.pixels.foreach_set(out.ravel())
        em_img.pack()

        nt = mat.node_tree
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = em_img
        uv_node = next((n for n in nt.nodes if n.type == "UVMAP"), None)
        if uv_node:
            nt.links.new(uv_node.outputs["UV"], tex_node.inputs["Vector"])
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = strength
        print(f"  [EMIT] {model_id}: {hits} crisp glowing px (mode={mode}, strength={strength})")


def _decimate_to(ob, target_tris: int):
    cur = count_tris(ob)
    if cur <= target_tris or cur <= 0:
        return cur
    ratio = max(0.001, min(1.0, float(target_tris) / float(cur)))
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    mod = ob.modifiers.new(name="CommDecimate", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    try:
        bpy.ops.object.modifier_apply(modifier=mod.name)
    except Exception:
        ob.modifiers.remove(mod)
    return count_tris(ob)


def _downscale_images(max_dim: int):
    for img in bpy.data.images:
        if img.source not in ("FILE", "GENERATED"):
            continue
        try:
            w, h = int(img.size[0]), int(img.size[1])
        except Exception:
            continue
        if w <= 0 or h <= 0 or (w <= max_dim and h <= max_dim):
            continue
        sc = float(max_dim) / float(max(w, h))
        try:
            img.scale(max(16, int(round(w * sc))), max(16, int(round(h * sc))))
        except Exception:
            pass


def _export_glb(ob, dst_path: str, quality: int = 92):
    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    fmt_items = {it.identifier for it in props["export_image_format"].enum_items}
    img_fmt = "WEBP" if "WEBP" in fmt_items else "AUTO"
    kwargs = dict(
        filepath=dst_path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format=img_fmt,
        export_vertex_color="ACTIVE",
        export_normals=True,
        export_texcoords=True,
        export_unused_images=False,
    )
    if "export_image_quality" in props:
        kwargs["export_image_quality"] = quality
    if "export_webp_fallback" in props:
        kwargs["export_webp_fallback"] = False
    bpy.ops.export_scene.gltf(**kwargs)


def process_one(raw_dir: str, model_id: str, emit_mode: str):
    src = os.path.join(raw_dir, f"{model_id}.glb")
    if not os.path.exists(src):
        print(f"  [SKIP] Missing raw GLB: {src}")
        return False

    clear_scene()
    ob = _import_meshy_glb(src, model_id)
    orig_tris = count_tris(ob)
    _extract_commorragh_emissive(ob, emit_mode, model_id)

    # 1. Crisp 2K Hero GLB (<= 18K tris, 2048px WebP q=92)
    hero_tris = _decimate_to(ob, HERO_MAX_TRIS)
    _normalize_monument(ob)
    _ensure_white_vcol(ob)
    _downscale_images(HERO_MAX_TEX)
    hero_dst = os.path.join(OUT_DIR, f"{model_id}.glb")
    _export_glb(ob, hero_dst, quality=92)

    # 2. Crisp 1K LOD GLB (<= 5K tris, 1024px WebP q=86)
    lod_tris = _decimate_to(ob, LOD_MAX_TRIS)
    _ensure_white_vcol(ob)
    _downscale_images(LOD_MAX_TEX)
    lod_dst = os.path.join(LOD_DIR, f"{model_id}.glb")
    _export_glb(ob, lod_dst, quality=86)

    hero_kb = os.path.getsize(hero_dst) / 1024.0
    lod_kb = os.path.getsize(lod_dst) / 1024.0
    print(f"[COMMORRAGH-GLB] {model_id}: tris {orig_tris} -> hero {hero_tris} ({hero_kb:.0f}KB) / lod {lod_tris} ({lod_kb:.0f}KB)")
    return True


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw-dir", required=True)
    ap.add_argument("--only", default="", help="Comma-separated subset of model IDs to process")
    args = ap.parse_args(argv)

    only_set = {s.strip() for s in args.only.split(",") if s.strip()}
    targets = [(mid, mode) for (mid, mode) in COMMORRAGH_MODELS if (not only_set or mid in only_set)]

    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(LOD_DIR, exist_ok=True)
    done = 0
    for model_id, emit_mode in targets:
        if process_one(args.raw_dir, model_id, emit_mode):
            done += 1
    print(f"[COMMORRAGH-GLB] Processed {done}/{len(targets)} hero monuments into {OUT_DIR}")


if __name__ == "__main__":
    main()
