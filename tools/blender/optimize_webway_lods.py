# -*- coding: utf-8 -*-
"""
Fast overview LOD optimizer for the 10 Meshy Webway 3D monument GLBs.
Reads the already-normalized 12K-tri Hero GLBs in assets/sector/models/webway/,
welds UV-island slivers, decimates cleanly to <= 2200 tris, strips unused
overview-distance Normal/Occlusion maps while preserving BaseColor + MR + Emissive
at 384px WebP (q=74), and writes ultra-fast LODs into assets/sector/models/webway/lod/.

Usage:
  blender -b --factory-startup -P tools/blender/optimize_webway_lods.py
"""

import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bmesh
import bpy
import numpy as np

from _wh_lib import clear_scene, count_tris

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
HERO_DIR = os.path.join(REPO_ROOT, "assets", "sector", "models", "webway")
LOD_DIR = os.path.join(HERO_DIR, "lod")

MODELS = [
    "webway-nexus",
    "webway-gate",
    "webway-warp-rift",
    "webway-dolmen",
    "webway-city",
    "webway-hub",
    "webway-terminal",
    "webway-pocket",
    "webway-special",
    "webway-dead-end",
    "webway-junction",
    "webway-drukhari-spire",
    "webway-daemon-bastion",
    "webway-necron-pylon",
    "webway-ilmaea-cage",
    "webway-chasm-island",
]

LOD_TARGET_TRIS = 2200
LOD_MAX_TEX = 384
LOD_WEBP_QUALITY = 74


def _ensure_white_vcol(ob):
    while ob.data.color_attributes:
        ob.data.color_attributes.remove(ob.data.color_attributes[0])
    ca = ob.data.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    ob.data.color_attributes.active_color = ca
    ob.data.color_attributes.active_color_index = 0
    arr = np.ones(len(ca.data) * 4, dtype=np.float32)
    ca.data.foreach_set("color", arr)


def _strip_overview_heavy_maps(ob):
    """On distant overview LODs (~40px tall on screen), strip Normal & Occlusion maps
    while keeping BaseColor, MetallicRoughness, and Emissive intact."""
    for slot in ob.material_slots:
        mat = slot.material
        if not mat or not mat.node_tree:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            norm_in = bsdf.inputs.get("Normal")
            if norm_in and norm_in.is_linked:
                for lnk in list(norm_in.links):
                    nt.links.remove(lnk)
        # Remove glTF Settings occlusion node links if present
        for n in list(nt.nodes):
            if n.type == "GROUP" and n.node_tree and "gltf" in n.node_tree.name.lower():
                for inp in n.inputs:
                    if inp.is_linked and "occlusion" in inp.name.lower():
                        for lnk in list(inp.links):
                            nt.links.remove(lnk)
            elif n.type == "NORMAL_MAP":
                nt.nodes.remove(n)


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


def _optimize_one(model_id: str):
    hero_path = os.path.join(HERO_DIR, f"{model_id}.glb")
    lod_path = os.path.join(LOD_DIR, f"{model_id}.glb")
    if not os.path.exists(hero_path):
        print(f"  [SKIP] Missing hero: {hero_path}")
        return 0, 0

    before_kb = os.path.getsize(lod_path) / 1024.0 if os.path.exists(lod_path) else 0.0
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=hero_path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh in {hero_path}")
    for m in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
    ob = meshes[0]
    ob.name = model_id

    # Gentle weld of disconnected micro-slivers so Collapse Decimate cleanly reaches <= 2200 tris
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0025)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()

    # Up to 2 decimate passes if needed to reliably reach target
    for _pass in range(2):
        cur = count_tris(ob)
        if cur <= LOD_TARGET_TRIS:
            break
        ratio = max(0.05, min(0.95, float(LOD_TARGET_TRIS) / float(cur)))
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        mod = ob.modifiers.new(name="LodDecimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(48.0))
    except Exception:
        pass

    _ensure_white_vcol(ob)
    _strip_overview_heavy_maps(ob)
    _downscale_images(LOD_MAX_TEX)

    os.makedirs(LOD_DIR, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    fmt_items = {it.identifier for it in props["export_image_format"].enum_items}
    img_fmt = "WEBP" if "WEBP" in fmt_items else "AUTO"
    kwargs = dict(
        filepath=lod_path,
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
        kwargs["export_image_quality"] = LOD_WEBP_QUALITY
    if "export_webp_fallback" in props:
        kwargs["export_webp_fallback"] = False
    bpy.ops.export_scene.gltf(**kwargs)

    after_kb = os.path.getsize(lod_path) / 1024.0
    final_tris = count_tris(ob)
    print(f"[WEBWAY-LOD] {model_id}: {final_tris} tris | {before_kb:.0f}KB -> {after_kb:.0f}KB")
    return before_kb, after_kb


def main():
    tot_before = 0.0
    tot_after = 0.0
    for mid in MODELS:
        b, a = _optimize_one(mid)
        tot_before += b
        tot_after += a
    print(f"[WEBWAY-LOD] Total LOD transfer: {tot_before:.0f}KB -> {tot_after:.0f}KB (saved {tot_before - tot_after:.0f}KB)")


if __name__ == "__main__":
    main()
