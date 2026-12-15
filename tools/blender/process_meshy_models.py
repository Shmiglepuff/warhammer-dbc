# -*- coding: utf-8 -*-
"""
Lossless PBR normalization and star-binary assembly for Meshy 7.1 + Meshy 7 GLB assets in Blender 5.3.

Preserves Meshy's original UVs and 2K BaseColor / MetallicRoughness / Normal / Occlusion textures
untouched (no re-unwrap, no re-bake, no decimation), normalizes bounding sphere to radius 1.0,
adds white COLOR_0 vertex attribute, extracts targeted emissive masks for glowing windows/lanterns,
assembles the canonical binary-star + cruiser-wreckage model, exports GLB, and renders 1024px Cycles previews.

Usage:
  blender -b --factory-startup -P tools/blender/process_meshy_models.py -- --raw-dir <dir>
"""

import argparse
import math
import os
import random
import sys
import time

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector, noise

from _wh_lib import (
    clear_scene,
    count_tris,
    normalize_to_unit_sphere,
    render_preview_webp,
    setup_cycles_gpu,
)

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "sector", "models", "silence-reach")
PREVIEW_DIR = os.path.join(OUT_DIR, "previews")
BLEND_DIR = os.path.join(SCRIPT_DIR, "out")

DIRECT_MODELS = [
    "world-hive",
    "world-forge",
    "world-shrine",
    "world-agri",
    "world-ocean",
    "world-penal",
    "world-plague",
    "world-fortress",
    "world-ice",
    "world-desert",
    "world-tomb",
    "gasgiant-ringed",
    "gate-webway",
    "fortress-naval",
    "citadel-navigator",
    "dock-void",
    "outpost-asteroid",
    "buoy-border",
    "cruiser-wreck",
    "ship-raider",
    "ship-imperial",
]

RAW_FILE_OVERRIDES = {
    "cruiser-wreck": "star-binary.glb",
}

WARM_EMISSIVE_MODELS = {
    "world-hive",
    "world-forge",
    "world-agri",
    "world-ocean",
    "world-fortress",
    "world-penal",
    "world-desert",
    "gasgiant-ringed",
    "fortress-naval",
    "dock-void",
    "outpost-asteroid",
    "cruiser-wreck",
    "ship-raider",
}

CYAN_WARM_EMISSIVE_MODELS = {
    "ship-imperial",
}

TOXIC_EMISSIVE_MODELS = {
    "world-plague",
    "world-tomb",
    "gate-webway",
}

SHIP_MODELS = {"ship-raider", "ship-imperial"}


def _import_meshy_glb(glb_path: str, joined_name: str):
    """Import a Meshy .glb, clear Y-up parent empties keeping world transforms, apply scale/rot, and join."""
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

    # Smooth normals cleanly without altering topology
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(42.0))
    except Exception:
        pass
    return ob


def _ensure_white_vcol(ob):
    """Ensure active COLOR_0 attribute exists and is pure white (1,1,1,1) so shader AO doesn't darken."""
    while ob.data.color_attributes:
        ob.data.color_attributes.remove(ob.data.color_attributes[0])
    ca = ob.data.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    ob.data.color_attributes.active_color = ca
    ob.data.color_attributes.active_color_index = 0
    arr = np.ones(len(ca.data) * 4, dtype=np.float32)
    ca.data.foreach_set("color", arr)


def _find_principled_and_base_image(mat):
    if not mat or not mat.use_nodes or not mat.node_tree:
        return None, None, False
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return None, None, False

    has_emit_tex = False
    em_in = bsdf.inputs.get("Emission Color")
    if em_in and em_in.is_linked:
        src = em_in.links[0].from_node
        if src.type == "TEX_IMAGE" and src.image:
            has_emit_tex = True

    base_img = None
    bc_in = bsdf.inputs.get("Base Color")
    if bc_in and bc_in.is_linked:
        # Walk backwards through Mix/Multiply nodes (glTF AO wiring) to find BaseColor TexImage
        stack = [bc_in.links[0].from_node]
        visited = set()
        while stack:
            node = stack.pop()
            if node in visited:
                continue
            visited.add(node)
            if node.type == "TEX_IMAGE" and node.image and "occlusion" not in node.image.name.lower():
                base_img = node.image
                break
            for inp in node.inputs:
                if inp.is_linked:
                    stack.append(inp.links[0].from_node)

    return bsdf, base_img, has_emit_tex


def _extract_targeted_emissive(ob, model_id: str):
    """Create a targeted emissive mask texture for crimson beacons, toxic greens, cyan drives, or hot amber lights."""
    if model_id == "buoy-border":
        mode = "crimson"
    elif model_id in TOXIC_EMISSIVE_MODELS:
        mode = "toxic"
    elif model_id in CYAN_WARM_EMISSIVE_MODELS:
        mode = "cyan_warm"
    elif model_id in WARM_EMISSIVE_MODELS:
        mode = "warm"
    else:
        return 0

    created = 0
    for slot_idx, slot in enumerate(ob.material_slots):
        mat = slot.material
        bsdf, base_img, has_emit_tex = _find_principled_and_base_image(mat)
        if not bsdf or not base_img or has_emit_tex:
            continue

        w, h = int(base_img.size[0]), int(base_img.size[1])
        if w < 16 or h < 16:
            continue

        px = np.empty(w * h * 4, dtype=np.float32)
        base_img.pixels.foreach_get(px)
        rgba = px.reshape((h, w, 4))
        r = rgba[:, :, 0]
        g = rgba[:, :, 1]
        b = rgba[:, :, 2]

        out = np.zeros_like(rgba)
        out[:, :, 3] = 1.0

        if mode == "crimson":
            # Buoy crimson lantern cage: saturated red well above green & blue
            mask = (r > 0.42) & (r > g * 1.9) & (r > b * 1.9)
            n_hits = int(mask.sum())
            if n_hits <= 50:
                continue
            strength = 2.6
            gain = np.clip((r - np.maximum(g, b) * 1.5) / 0.45, 0.0, 1.0)
            out[mask, 0] = np.clip(r[mask] * gain[mask] * 1.25, 0.0, 1.0)
            out[mask, 1] = np.clip(g[mask] * 0.25 * gain[mask], 0.0, 1.0)
            out[mask, 2] = np.clip(b[mask] * 0.20 * gain[mask], 0.0, 1.0)
        elif mode == "toxic":
            # Necrotic Nurgle craters / Blackstone tomb conduits / Drukhari webway energy
            mask = (g > 0.28) & (g > r * 1.12) & (g > b * 1.12)
            if model_id == "gate-webway":
                portal_mask = (g > 0.20) & (b > 0.22) & (r < 0.26) & ((g + b) > r * 2.3)
                mask = mask | portal_mask
            n_hits = int(mask.sum())
            if n_hits <= 50:
                continue
            strength = 3.8 if model_id == "gate-webway" else 3.0
            gain = np.clip((np.maximum(g, b * 0.85) - r * 0.85) / 0.36, 0.35, 1.0)
            out[mask, 0] = np.clip(r[mask] * 0.45 * gain[mask], 0.0, 1.0)
            out[mask, 1] = np.clip(g[mask] * gain[mask] * 1.35, 0.0, 1.0)
            out[mask, 2] = np.clip(b[mask] * gain[mask] * 1.18, 0.0, 1.0)
        elif mode == "cyan_warm":
            # Imperial plasma engines/beacons (cyan/blue) + warm golden bridge lights
            bright = 0.299 * r + 0.587 * g + 0.114 * b
            warm_mask = (r > 0.72) & (g > 0.45) & (b < 0.36) & ((r - b) > 0.40) & (bright > 0.55)
            cyan_mask = (b > 0.45) & (b > r * 1.32) & (g > 0.28)
            mask = warm_mask | cyan_mask
            n_hits = int(mask.sum())
            if n_hits <= 50:
                continue
            strength = 2.4
            if warm_mask.any():
                ramp = np.clip((bright[warm_mask] - 0.55) / 0.30, 0.0, 1.0)
                out[warm_mask, 0] = np.clip(r[warm_mask] * ramp, 0.0, 1.0)
                out[warm_mask, 1] = np.clip(g[warm_mask] * 0.82 * ramp, 0.0, 1.0)
                out[warm_mask, 2] = np.clip(b[warm_mask] * 0.45 * ramp, 0.0, 1.0)
            if cyan_mask.any():
                cramp = np.clip((b[cyan_mask] - r[cyan_mask] * 1.1) / 0.42, 0.25, 1.0)
                out[cyan_mask, 0] = np.clip(r[cyan_mask] * 0.5 * cramp, 0.0, 1.0)
                out[cyan_mask, 1] = np.clip(g[cyan_mask] * cramp * 1.1, 0.0, 1.0)
                out[cyan_mask, 2] = np.clip(b[cyan_mask] * cramp * 1.25, 0.0, 1.0)
        else:
            # Hot warm amber lights/bays only (excludes weathered brass/gold)
            bright = 0.299 * r + 0.587 * g + 0.114 * b
            mask = (r > 0.72) & (g > 0.45) & (b < 0.36) & ((r - b) > 0.40) & (bright > 0.55)
            n_hits = int(mask.sum())
            if n_hits <= 50:
                continue
            strength = 1.8
            ramp = np.clip((bright - 0.55) / 0.30, 0.0, 1.0)
            out[mask, 0] = np.clip(r[mask] * ramp[mask], 0.0, 1.0)
            out[mask, 1] = np.clip(g[mask] * 0.82 * ramp[mask], 0.0, 1.0)
            out[mask, 2] = np.clip(b[mask] * 0.45 * ramp[mask], 0.0, 1.0)

        em_img = bpy.data.images.new(
            name=f"{model_id}_emit_{slot_idx}",
            width=w,
            height=h,
            alpha=False,
            float_buffer=False,
        )
        em_img.colorspace_settings.name = "sRGB"
        em_img.pixels.foreach_set(out.ravel())
        em_img.pack()

        nt = mat.node_tree
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = em_img
        tex_node.name = f"ExtractedEmissive_{slot_idx}"

        # Reuse UVMap if present
        uv_node = next((n for n in nt.nodes if n.type == "UVMAP"), None)
        if uv_node:
            nt.links.new(uv_node.outputs["UV"], tex_node.inputs["Vector"])

        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = strength
        created += 1
        print(f"  [EMIT] {model_id} slot={slot_idx}: {n_hits} glowing pixels -> strength={strength}")

    return created


def _export_glb_lossless(ob, glb_path: str):
    """Export GLB with WebP (if supported in Blender 5.3) at quality=92 to preserve 2K PBR detail."""
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob

    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    fmt_items = {it.identifier for it in props["export_image_format"].enum_items}
    img_fmt = "WEBP" if "WEBP" in fmt_items else "AUTO"

    kwargs = dict(
        filepath=glb_path,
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
        kwargs["export_image_quality"] = 92
    if "export_webp_fallback" in props:
        kwargs["export_webp_fallback"] = False

    bpy.ops.export_scene.gltf(**kwargs)
    return img_fmt


def _make_plasma_star_mat(name: str, core_rgb, edge_rgb, emit_strength: float, seed_off: float):
    """Generate a seamless 512x256 equirectangular plasma texture directly in numpy for crisp GLB export."""
    w, h = 512, 256
    u = (np.arange(w, dtype=np.float32) + 0.5) / w * math.tau
    v = (np.arange(h, dtype=np.float32) + 0.5) / h * math.pi
    uu, vv = np.meshgrid(u, v)
    sx = np.sin(vv) * np.cos(uu)
    sy = np.sin(vv) * np.sin(uu)
    sz = np.cos(vv)

    # Multi-frequency sinusoidal turbulence across the sphere (fast & seamless)
    f1 = np.sin(sx * 4.3 + seed_off) * np.cos(sy * 4.1 - seed_off * 0.7) * np.sin(sz * 4.7 + 0.5)
    f2 = np.sin(sx * 9.7 - sy * 6.3 + seed_off * 1.3) * np.cos(sz * 8.9 + sx * 5.1)
    f3 = np.cos(sy * 17.3 + sz * 14.1 - seed_off) * np.sin(sx * 15.7 - sy * 11.2)
    fac = np.clip(0.50 + 0.28 * f1 + 0.14 * f2 + 0.08 * f3, 0.0, 1.0)

    rgba = np.ones((h, w, 4), dtype=np.float32)
    for c in range(3):
        rgba[:, :, c] = np.clip(edge_rgb[c] * (1.0 - fac) + core_rgb[c] * fac, 0.0, 1.0)

    img = bpy.data.images.new(name=f"{name}_tex", width=w, height=h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(rgba.ravel())
    img.pack()

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.40
    bsdf.inputs["Emission Strength"].default_value = float(emit_strength)

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _build_asteroid_belt_object(name: str, specs, seed=77):
    """Build 18 cratered dark rock asteroids into one object with displaced icospheres."""
    rng = random.Random(seed)
    bm = bmesh.new()

    for idx, (loc, rad) in enumerate(specs):
        ret = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rad)
        rot_m = Euler(
            (rng.uniform(0, math.tau), rng.uniform(0, math.tau), rng.uniform(0, math.tau)),
            "XYZ",
        ).to_matrix()
        sx = rng.uniform(0.75, 1.28)
        sy = rng.uniform(0.72, 1.24)
        sz = rng.uniform(0.62, 1.05)
        n_off = Vector((idx * 3.7, idx * 1.9, idx * 5.3))
        for v in ret["verts"]:
            p = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
            disp = 1.0 + 0.24 * noise.noise(p.normalized() * 2.4 + n_off)
            v.co = (rot_m @ (p * disp)) + Vector(loc)

    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)

    mat = bpy.data.materials.new("AsteroidRockMat")
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.14, 0.15, 0.17, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.15
    bsdf.inputs["Roughness"].default_value = 0.88
    ob.data.materials.append(mat)
    return ob


def process_direct_model(model_id: str, raw_glb: str):
    t0 = time.time()
    clear_scene()
    setup_cycles_gpu(samples=32)

    ob = _import_meshy_glb(raw_glb, model_id.replace("-", "_"))
    if model_id in SHIP_MODELS:
        xs = [v.co.x for v in ob.data.vertices]
        ys = [v.co.y for v in ob.data.vertices]
        dx = max(xs) - min(xs)
        dy = max(ys) - min(ys)
        rot_z = (math.pi * 0.5 if dy > dx else 0.0) + math.pi  # orient prow toward +X
        ob.rotation_euler = (0.0, 0.0, rot_z)
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        print(f"  [ALIGN] {model_id}: rotated {math.degrees(rot_z):.0f}deg Z -> +X forward")
    radius = normalize_to_unit_sphere(ob)
    if model_id in SHIP_MODELS:
        xs = [v.co.x for v in ob.data.vertices]
        ys = [v.co.y for v in ob.data.vertices]
        zs = [v.co.z for v in ob.data.vertices]
        print(f"  [BOUNDS] {model_id}: X=[{min(xs):.2f},{max(xs):.2f}] Y=[{min(ys):.2f},{max(ys):.2f}] Z=[{min(zs):.2f},{max(zs):.2f}]")
    _ensure_white_vcol(ob)
    _extract_targeted_emissive(ob, model_id)

    os.makedirs(BLEND_DIR, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, f"{model_id}.blend"))

    glb_path = os.path.join(OUT_DIR, f"{model_id}.glb")
    img_fmt = _export_glb_lossless(ob, glb_path)

    prev_path = os.path.join(PREVIEW_DIR, f"{model_id}.webp")
    render_preview_webp(ob, prev_path, size=1024, samples=128)

    tris = count_tris(ob)
    fsize = os.path.getsize(glb_path)
    print(f"[MESHY-3D] {model_id}: tris={tris:,} fmt={img_fmt} size={fsize/1024:.1f}KB radius={radius:.4f} time={time.time()-t0:.1f}s")
    return {"id": model_id, "tris": tris, "bytes": fsize, "radius": radius, "fmt": img_fmt}


def build_star_binary_from_wreck(raw_wreck_glb: str):
    t0 = time.time()
    clear_scene()
    setup_cycles_gpu(samples=32)

    # 1. Import Meshy Gothic cruiser wreck and normalize to radius 1.0 (preserving original PBR materials)
    wreck_tpl = _import_meshy_glb(raw_wreck_glb, "CruiserWreck")
    normalize_to_unit_sphere(wreck_tpl)

    # 2. Primary Orange-Red Star & Secondary Blue-White Star
    def add_star(sname, loc, r, mat):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r, location=loc)
        s_ob = bpy.context.active_object
        s_ob.name = sname
        s_ob.data.materials.append(mat)
        return s_ob

    mat_star1 = _make_plasma_star_mat("BinaryStarOrange", (1.0, 0.72, 0.30), (0.95, 0.28, 0.08), 3.2, 1.7)
    mat_star2 = _make_plasma_star_mat("BinaryStarBlue", (0.92, 0.98, 1.0), (0.36, 0.68, 1.0), 3.6, 4.9)

    star1 = add_star("StarPrimary", (-0.24, 0.08, 0.02), 0.26, mat_star1)
    star2 = add_star("StarSecondary", (0.26, -0.09, -0.02), 0.18, mat_star2)

    # 3. 3 Battle-Scarred Meshy Cruiser Wreck Segments orbiting along an inclined arc
    wreck_specs = [
        ((0.76, 0.12, 0.14), 0.30, (0.32, -0.45, 1.25)),
        ((-0.68, -0.44, -0.10), 0.23, (-0.42, 0.28, -2.05)),
        ((0.06, 0.80, -0.14), 0.19, (0.18, 0.52, 0.45)),
    ]
    wrecks = []
    for idx, (loc, sc, rot_rad) in enumerate(wreck_specs):
        w_ob = wreck_tpl.copy()
        w_ob.data = wreck_tpl.data.copy()
        w_ob.name = f"WreckHulk_{idx}"
        w_ob.location = loc
        w_ob.scale = (sc, sc, sc)
        w_ob.rotation_euler = rot_rad
        bpy.context.collection.objects.link(w_ob)
        wrecks.append(w_ob)

    bpy.data.objects.remove(wreck_tpl, do_unlink=True)

    # 4. 18 Cratered Dark Rock Asteroids scattered along the same orbital wreckage arc
    rng = random.Random(40000)
    ast_specs = []
    for i in range(18):
        ang = (i / 18.0) * math.tau + rng.uniform(-0.14, 0.14)
        rad_orbit = rng.uniform(0.62, 0.92)
        z_off = math.sin(ang * 1.0 + 0.6) * 0.16 + rng.uniform(-0.07, 0.07)
        loc = (math.cos(ang) * rad_orbit, math.sin(ang) * rad_orbit, z_off)
        ast_r = rng.uniform(0.030, 0.072)
        ast_specs.append((loc, ast_r))
    asteroids = _build_asteroid_belt_object("WreckAsteroids", ast_specs, seed=77)

    # Join all parts cleanly into star_binary
    all_parts = [star1, star2, asteroids, *wrecks]
    for p in all_parts:
        bpy.ops.object.select_all(action="DESELECT")
        p.select_set(True)
        bpy.context.view_layer.objects.active = p
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    bpy.ops.object.select_all(action="DESELECT")
    for p in all_parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = all_parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = "star_binary"

    radius = normalize_to_unit_sphere(ob)
    _ensure_white_vcol(ob)

    os.makedirs(BLEND_DIR, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, "star-binary.blend"))

    glb_path = os.path.join(OUT_DIR, "star-binary.glb")
    img_fmt = _export_glb_lossless(ob, glb_path)

    prev_path = os.path.join(PREVIEW_DIR, "star-binary.webp")
    render_preview_webp(ob, prev_path, size=1024, samples=128)

    tris = count_tris(ob)
    fsize = os.path.getsize(glb_path)
    print(f"[MESHY-3D] star-binary: tris={tris:,} fmt={img_fmt} size={fsize/1024:.1f}KB radius={radius:.4f} time={time.time()-t0:.1f}s")
    return {"id": "star-binary", "tris": tris, "bytes": fsize, "radius": radius, "fmt": img_fmt}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", required=True)
    parser.add_argument("--only", nargs="*", default=[])
    args = parser.parse_args(argv)

    raw_only = []
    for tok in (args.only or []):
        raw_only.extend(s.strip() for s in tok.split(",") if s.strip())
    only = set(raw_only) if raw_only else None

    results = []
    for mid in DIRECT_MODELS:
        if only and mid not in only:
            continue
        raw_name = RAW_FILE_OVERRIDES.get(mid, f"{mid}.glb")
        raw_glb = os.path.join(args.raw_dir, raw_name)
        if not os.path.exists(raw_glb):
            raise FileNotFoundError(f"Missing raw GLB: {raw_glb}")
        results.append(process_direct_model(mid, raw_glb))

    if not only or "star-binary" in only:
        raw_wreck = os.path.join(args.raw_dir, "star-binary.glb")
        if not os.path.exists(raw_wreck):
            raise FileNotFoundError(f"Missing raw GLB: {raw_wreck}")
        results.append(build_star_binary_from_wreck(raw_wreck))

    print("\n=== SUMMARY ===")
    for r in results:
        print(f"  {r['id']:20s} tris={r['tris']:7,d}  size={r['bytes']/1024:7.1f}KB  fmt={r['fmt']}  radius={r['radius']:.4f}")


if __name__ == "__main__":
    main()
