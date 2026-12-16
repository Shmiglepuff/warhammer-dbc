# -*- coding: utf-8 -*-
"""
Lossless PBR normalization, targeted emissive extraction, and fast LOD generation
for the 10 Meshy 7.1 + Meshy 7 Webway 3D monument GLB assets in Blender 5.3.

Usage:
  blender -b --factory-startup -P tools/blender/process_webway_models.py -- --raw-dir <dir>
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

WEBWAY_MODELS = [
    ("webway-nexus", "gold_cyan"),
    ("webway-gate", "cyan_gold"),
    ("webway-warp-rift", "crimson_violet"),
    ("webway-dolmen", "emerald"),
    ("webway-city", "warm_gold"),
    ("webway-hub", "cyan_gold"),
    ("webway-terminal", "cyan_gold"),
    ("webway-pocket", "violet_gold"),
    ("webway-special", "warm_gold"),
    ("webway-dead-end", "crimson_amber"),
    ("webway-horizon-citadel", "warm_gold"),
    ("webway-horizon-viaduct", "warm_gold"),
    ("webway-horizon-vault", "warm_gold"),
    ("webway-junction", "cyan_gold"),
    ("webway-drukhari-spire", "crimson_violet"),
    ("webway-daemon-bastion", "crimson_violet"),
    ("webway-necron-pylon", "emerald"),
    ("webway-ilmaea-cage", "violet_gold"),
    ("webway-chasm-island", "warm_gold"),
]

CENTERED_MODELS = {"webway-ilmaea-cage"}

HERO_MAX_TRIS = 12000
HERO_MAX_TEX = 1024
LOD_MAX_TRIS = 2400
LOD_MAX_TEX = 512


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
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(42.0))
    except Exception:
        pass
    return ob


def _normalize_webway_monument(ob, centered: bool = False):
    """Center X/Y, place bottom gently at Z = -0.12 (or centered at Z=0 for floating orbs), scale radius to 1.0."""
    bpy.context.view_layer.update()
    pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    cz = (min(zs) + max(zs)) * 0.5
    rad = max(
        max(abs(p.x - cx), abs(p.y - cy), abs(p.z - cz))
        for p in pts
    )
    if rad < 1e-5:
        rad = 1.0
    me = ob.data
    scale = 1.0 / rad
    min_z_scaled = (min(zs) - cz) * scale
    z_lift = 0.0 if centered else (-0.12 - min_z_scaled)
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


def _extract_webway_emissive(ob, mode: str, model_id: str):
    for slot_idx, slot in enumerate(ob.material_slots):
        mat = slot.material
        bsdf, base_img, has_emit = _find_principled_and_base_image(mat)
        if not bsdf or not base_img or has_emit:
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

        strength = 2.0
        if mode == "emerald":
            mask = (g > 0.32) & (g > r * 1.35) & (g > b * 1.22) & ((g - np.maximum(r, b)) > 0.10)
            strength = 2.8
            gain = np.clip((g - np.maximum(r, b)) / 0.36, 0.25, 1.0) ** 1.25
            out[mask, 0] = np.clip(r[mask] * 0.30 * gain[mask], 0, 1)
            out[mask, 1] = np.clip(g[mask] * 1.30 * gain[mask], 0, 1)
            out[mask, 2] = np.clip(b[mask] * 0.90 * gain[mask], 0, 1)
        elif mode == "crimson_violet":
            mask = (
                ((r > 0.44) & (r > g * 1.65) & ((r - g) > 0.18))
                | ((b > 0.42) & (r > 0.30) & (b > g * 1.55) & ((b - g) > 0.16))
            )
            strength = 2.6
            gain = np.clip((np.maximum(r, b) - g * 1.15) / 0.42, 0.25, 1.0) ** 1.3
            out[mask, 0] = np.clip(r[mask] * 1.20 * gain[mask], 0, 1)
            out[mask, 1] = np.clip(g[mask] * 0.32 * gain[mask], 0, 1)
            out[mask, 2] = np.clip(b[mask] * 1.22 * gain[mask], 0, 1)
        elif mode == "crimson_amber":
            mask = (r > 0.52) & (r > b * 2.0) & (r > g * 1.35) & ((r - b) > 0.28)
            strength = 2.4
            gain = np.clip((r - b * 1.4) / 0.42, 0.25, 1.0) ** 1.3
            out[mask, 0] = np.clip(r[mask] * 1.20 * gain[mask], 0, 1)
            out[mask, 1] = np.clip(g[mask] * 0.50 * gain[mask], 0, 1)
            out[mask, 2] = np.clip(b[mask] * 0.22 * gain[mask], 0, 1)
        elif mode in ("cyan_gold", "gold_cyan"):
            cyan = (b > 0.36) & (g > 0.36) & ((g + b) > r * 1.95) & ((np.maximum(g, b) - r) > 0.14)
            mask = cyan
            strength = 2.4 if mode == "cyan_gold" else 2.1
            if cyan.any():
                gain = np.clip((np.maximum(g, b) - r) / 0.36, 0.28, 1.0) ** 1.2
                out[cyan, 0] = np.clip(r[cyan] * 0.35 * gain[cyan], 0, 1)
                out[cyan, 1] = np.clip(g[cyan] * 1.20 * gain[cyan], 0, 1)
                out[cyan, 2] = np.clip(b[cyan] * 1.28 * gain[cyan], 0, 1)
        elif mode == "violet_gold":
            violet = (
                ((b > 0.38) & (r > 0.26) & (b > g * 1.35) & ((b - g) > 0.12))
                | ((b > 0.48) & (g > 0.44) & (r < 0.36))
            )
            mask = violet
            strength = 2.5
            if violet.any():
                gain = np.clip((b - np.minimum(r, g)) / 0.36, 0.28, 1.0) ** 1.2
                out[violet, 0] = np.clip(r[violet] * 1.12 * gain[violet], 0, 1)
                out[violet, 1] = np.clip(g[violet] * 0.55 * gain[violet], 0, 1)
                out[violet, 2] = np.clip(b[violet] * 1.28 * gain[violet], 0, 1)
        else:
            # warm_gold: ONLY ultra-saturated glowing amber crystals & spire lanterns, never ivory wraithbone
            mask = (r > 0.88) & (g > 0.66) & (b < 0.28) & ((r - b) > 0.62)
            strength = 1.9
            if mask.any():
                gain = np.clip((r - b - 0.52) / 0.32, 0.25, 1.0) ** 1.3
                out[mask, 0] = np.clip(r[mask] * 1.10 * gain[mask], 0, 1)
                out[mask, 1] = np.clip(g[mask] * 0.88 * gain[mask], 0, 1)
                out[mask, 2] = np.clip(b[mask] * 0.35 * gain[mask], 0, 1)

        hits = int(mask.sum())
        if hits < 40:
            continue
        frac = float(hits) / float(w * h)
        if frac > 0.18:
            strength = max(1.1, round(strength * (0.18 / frac), 2))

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
        print(f"  [EMIT] {model_id}: {hits} glowing px (mode={mode}, strength={strength})")


def _decimate_to(ob, target_tris: int):
    cur = count_tris(ob)
    if cur <= target_tris or cur <= 0:
        return cur
    ratio = max(0.0005, min(1.0, float(target_tris) / float(cur)))
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    mod = ob.modifiers.new(name="WebwayDecimate", type="DECIMATE")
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


def _export_glb(ob, dst_path: str, quality: int = 86):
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
    _extract_webway_emissive(ob, emit_mode, model_id)

    # 1. Hero GLB (crisp 1024px WebP PBR, <= 12K tris for instant VPN streaming & sharp close-ups)
    hero_tris = _decimate_to(ob, HERO_MAX_TRIS)
    _normalize_webway_monument(ob, centered=(model_id in CENTERED_MODELS))
    _ensure_white_vcol(ob)
    _downscale_images(HERO_MAX_TEX)
    hero_dst = os.path.join(OUT_DIR, f"{model_id}.glb")
    _export_glb(ob, hero_dst, quality=86)

    # 2. Fast LOD GLB (512px WebP PBR, <= 2.4K tris for 60 FPS zoomed-out network overview)
    lod_tris = _decimate_to(ob, LOD_MAX_TRIS)
    _ensure_white_vcol(ob)
    _downscale_images(LOD_MAX_TEX)
    lod_dst = os.path.join(LOD_DIR, f"{model_id}.glb")
    _export_glb(ob, lod_dst, quality=78)

    hero_kb = os.path.getsize(hero_dst) / 1024.0
    lod_kb = os.path.getsize(lod_dst) / 1024.0
    print(f"[WEBWAY-GLB] {model_id}: tris {orig_tris} -> hero {hero_tris} ({hero_kb:.0f}KB) / lod {lod_tris} ({lod_kb:.0f}KB)")
    return True


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw-dir", required=True)
    args = ap.parse_args(argv)

    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(LOD_DIR, exist_ok=True)
    done = 0
    for model_id, emit_mode in WEBWAY_MODELS:
        if process_one(args.raw_dir, model_id, emit_mode):
            done += 1
    print(f"[WEBWAY-GLB] Processed {done}/{len(WEBWAY_MODELS)} monuments into {OUT_DIR}")


if __name__ == "__main__":
    main()
