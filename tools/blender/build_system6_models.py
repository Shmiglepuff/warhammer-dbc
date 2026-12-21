# -*- coding: utf-8 -*-
"""
High-craft Blender 5.3 Cycles PBR asset generator for the 6 Star System visual features:
  1. assets/sector/models/shattered-shards.glb     — 3D fractured tectonic crust slabs + glowing magma undersides
  2. assets/sector/models/wrecks/wreck-imperial.glb — Split Imperial Gothic Cruiser (from silence-reach/cruiser-wreck.glb)
  3. assets/sector/models/wrecks/wreck-chaos.glb    — Fractured Chaos Raider Cruiser (sliced & scarred from ship-raider.glb)
  4. assets/sector/models/wrecks/wreck-aeldari.glb  — Sculpted Wraithbone Eclipse Cruiser w/ snapped solar sails
  5. assets/sector/models/wrecks/wreck-drukhari.glb — Sculpted Obsidian Corsair/Torture Cruiser w/ twin scythe prows
  6. assets/sector/models/wrecks/wreck-ork.glb      — Sculpted Riveted Kill Kroozer w/ iron jaw prow & blown exhausts
  7. assets/sector/models/wrecks/wreck-necron.glb   — Sculpted Stepped Crescent Tomb Ship w/ fractured wing & Gauss veins
  8. assets/sector/models/wrecks/wreck-tyranid.glb  — Sculpted Segmented Bio-Ship Carcass w/ exposed ribcage & tendrils

Usage:
  blender -b --factory-startup -P tools/blender/build_system6_models.py -- --only all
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
from mathutils import Euler, Matrix, Vector

from _wh_lib import (
    DEFAULT_MARGIN_PX,
    MultiPartMeshBuilder,
    _create_bake_image,
    _set_active_bake_image_on_all_mats,
    clear_scene,
    count_tris,
    make_procedural_mat,
    normalize_to_unit_sphere,
    smart_uv_unwrap,
)


def _setup_fast_cycles(samples=16):
    """Configure Cycles preferring CUDA (avoids Blender 5.3 OptiX ShaderNodeBevel bake JIT stalls) -> CPU."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    backend_used = "CPU"
    for dt in ("CUDA", "OPTIX", "NONE"):
        try:
            prefs.compute_device_type = dt
            prefs.get_devices()
            gpu_found = False
            for dev in prefs.devices:
                if dev.type == dt:
                    dev.use = True
                    gpu_found = True
                else:
                    dev.use = False
            if gpu_found and dt != "NONE":
                scene.cycles.device = "GPU"
                backend_used = dt
                break
        except Exception:
            continue
    else:
        scene.cycles.device = "CPU"

    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transparent_max_bounces = 2
    return backend_used


def _fast_bake_group(group_ob, tag, base_sz, emit_sz=512, ao_samples=16):
    """Timed Smart-UV + Cycles BaseColor/AO/Emit bake with clean PBR material output."""
    scene = bpy.context.scene
    t0 = time.time()
    smart_uv_unwrap(group_ob, margin=0.004)
    print(f"    uv unwrap: {time.time() - t0:.2f}s", flush=True)

    bpy.ops.object.select_all(action="DESELECT")
    group_ob.select_set(True)
    bpy.context.view_layer.objects.active = group_ob

    has_emissive = any(bool(s.material and s.material.get("wh_is_emissive")) for s in group_ob.material_slots)

    scene.render.bake.target = "IMAGE_TEXTURES"
    scene.render.bake.margin = DEFAULT_MARGIN_PX
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = True
    scene.cycles.samples = 8

    t1 = time.time()
    base_img = _create_bake_image(f"{tag}_base", base_sz, "sRGB")
    _set_active_bake_image_on_all_mats(group_ob, base_img)
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"})
    print(f"    bake DIFFUSE ({base_sz}): {time.time() - t1:.2f}s", flush=True)

    t2 = time.time()
    ao_img = _create_bake_image(f"{tag}_ao", base_sz, "Non-Color")
    _set_active_bake_image_on_all_mats(group_ob, ao_img)
    scene.cycles.samples = ao_samples
    bpy.ops.object.bake(type="AO")
    print(f"    bake AO ({ao_samples}spp): {time.time() - t2:.2f}s", flush=True)

    b_arr = np.empty(base_sz * base_sz * 4, dtype=np.float32)
    a_arr = np.empty(base_sz * base_sz * 4, dtype=np.float32)
    base_img.pixels.foreach_get(b_arr)
    ao_img.pixels.foreach_get(a_arr)
    ao_rgb = 0.42 + 0.58 * np.clip(a_arr.reshape((-1, 4))[:, :3], 0.0, 1.0)
    b_rgba = b_arr.reshape((-1, 4))
    b_rgba[:, :3] = np.clip(b_rgba[:, :3] * ao_rgb, 0.0, 1.0)
    base_img.pixels.foreach_set(b_rgba.ravel())
    base_img.pack()
    bpy.data.images.remove(ao_img)

    emit_img = None
    if has_emissive:
        t3 = time.time()
        emit_img = _create_bake_image(f"{tag}_emit", emit_sz, "sRGB")
        _set_active_bake_image_on_all_mats(group_ob, emit_img)
        scene.cycles.samples = 8
        bpy.ops.object.bake(type="EMIT")
        emit_img.pack()
        print(f"    bake EMIT ({emit_sz}): {time.time() - t3:.2f}s", flush=True)

    pbr_cache = {}
    for slot in group_ob.material_slots:
        src = slot.material
        if not src:
            continue
        m = round(float(src.get("wh_metallic", 0.5)), 2)
        r = round(float(src.get("wh_roughness", 0.5)), 2)
        es = round(float(src.get("wh_emit_str", 0.0)), 2) if src.get("wh_is_emissive") else 0.0
        ds = bool(src.get("wh_double_sided", False))
        key = (m, r, es, ds)
        if key not in pbr_cache:
            em = bpy.data.materials.new(name=f"{tag}_m{len(pbr_cache)}")
            em.use_nodes = True
            em.use_backface_culling = not ds
            nt = em.node_tree
            nt.nodes.clear()
            out = nt.nodes.new("ShaderNodeOutputMaterial")
            bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
            bsdf.inputs["Metallic"].default_value = m
            bsdf.inputs["Roughness"].default_value = r
            nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

            tb = nt.nodes.new("ShaderNodeTexImage")
            tb.image = base_img
            nt.links.new(tb.outputs["Color"], bsdf.inputs["Base Color"])

            if emit_img is not None and es > 0.01:
                te = nt.nodes.new("ShaderNodeTexImage")
                te.image = emit_img
                nt.links.new(te.outputs["Color"], bsdf.inputs["Emission Color"])
                bsdf.inputs["Emission Strength"].default_value = es
            else:
                bsdf.inputs["Emission Strength"].default_value = 0.0
            pbr_cache[key] = em
        slot.material = pbr_cache[key]
    return group_ob

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
MODELS_DIR = os.path.join(REPO_ROOT, "assets", "sector", "models")
WRECKS_DIR = os.path.join(MODELS_DIR, "wrecks")
SR_DIR = os.path.join(MODELS_DIR, "silence-reach")
PREVIEW_DIR = os.path.join(
    "C:/Users/shami/.gemini/antigravity/brain/cb5bd61b-9e41-45b4-a438-5eba45033bd4/scratch/sys6_model_previews"
)


def _set_white_vcol(ob):
    while ob.data.color_attributes:
        ob.data.color_attributes.remove(ob.data.color_attributes[0])
    ca = ob.data.color_attributes.new(name="COLOR_0", type="BYTE_COLOR", domain="CORNER")
    ob.data.color_attributes.active_color = ca
    ob.data.color_attributes.active_color_index = 0
    arr = np.ones(len(ca.data) * 4, dtype=np.float32)
    ca.data.foreach_set("color", arr)
    for slot in ob.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "ATTRIBUTE" and node.attribute_name in ("COLOR_0", "Col", "Attribute", ""):
                node.attribute_name = "COLOR_0"


def make_magma_fissure_mat(name, seed=213.0):
    """Charred obsidian-basalt underside laced with narrow incandescent volcanic magma fissures (zero flat peach!)."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat["wh_metallic"] = 0.06
    mat["wh_roughness"] = 0.82
    mat["wh_emit_str"] = 1.65
    mat["wh_is_emissive"] = True
    mat["wh_double_sided"] = False
    mat["wh_surface"] = False

    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.78
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (seed * 2.1, seed * 3.7, seed * 1.3)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    # Dark charred basalt base color with slight ash variation
    n_base = nt.nodes.new("ShaderNodeTexNoise")
    n_base.inputs["Scale"].default_value = 14.0
    n_base.inputs["Detail"].default_value = 6.0
    nt.links.new(mp.outputs["Vector"], n_base.inputs["Vector"])
    mix_b = nt.nodes.new("ShaderNodeMix")
    mix_b.data_type = "RGBA"
    mix_b.inputs[6].default_value = (0.045, 0.032, 0.030, 1.0)
    mix_b.inputs[7].default_value = (0.14, 0.095, 0.082, 1.0)
    nt.links.new(n_base.outputs["Fac"], mix_b.inputs[0])
    nt.links.new(mix_b.outputs[2], bsdf.inputs["Base Color"])

    # Distorted Voronoi crack network for glowing molten magma veins!
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 9.5
    vor.inputs["Randomness"].default_value = 0.85
    nt.links.new(mp.outputs["Vector"], vor.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (1.0, 0.36, 0.04, 1.0)
    e_mid = ramp.color_ramp.elements.new(0.055)
    e_mid.color = (0.82, 0.12, 0.015, 1.0)
    ramp.color_ramp.elements[2].position = 0.15
    ramp.color_ramp.elements[2].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.65
    return mat


def _export_webp_glb(ob, glb_path, quality=82):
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
        kwargs["export_image_quality"] = quality
    if "export_webp_fallback" in props:
        kwargs["export_webp_fallback"] = False
    bpy.ops.export_scene.gltf(**kwargs)


def _render_preview_png(ob, out_png_path, size=640, samples=48, cam_pos=(2.15, -2.25, 1.45)):
    os.makedirs(os.path.dirname(out_png_path), exist_ok=True)
    scene = bpy.context.scene
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        pass

    world = bpy.data.worlds.new("PrevWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.015, 0.022, 0.036, 1.0)
        bg.inputs["Strength"].default_value = 0.8

    def add_sun(name, rot_deg, energy, col):
        ld = bpy.data.lights.new(name, type="SUN")
        ld.energy = energy
        ld.color = col
        ld.angle = math.radians(3.5)
        lo = bpy.data.objects.new(name, ld)
        lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        bpy.context.collection.objects.link(lo)
        return lo

    lights = [
        add_sun("Key", (42, 18, -36), 4.2, (1.0, 0.94, 0.85)),
        add_sun("Rim", (-52, -20, 145), 2.4, (0.48, 0.72, 1.0)),
        add_sun("Fill", (20, -60, 110), 1.2, (0.55, 0.65, 0.82)),
    ]

    cam_data = bpy.data.cameras.new("PrevCam")
    cam_data.lens = 50.0
    cam_obj = bpy.data.objects.new("PrevCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cp = Vector(cam_pos)
    cam_obj.location = cp
    cam_obj.rotation_euler = (Vector((0, 0, 0)) - cp).normalized().to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj
    scene.render.filepath = out_png_path
    bpy.ops.render.render(write_still=True)

    for lo in lights + [cam_obj]:
        bpy.data.objects.remove(lo, do_unlink=True)


def _add_lofted_tube(b, key, rings_pts, cap_start=True, cap_end=True):
    """Loft a list of closed 3D point loops (each loop same length) into clean manifold geometry."""
    bm = b.bm_for(key)
    v_rings = [[bm.verts.new(Vector(p)) for p in loop] for loop in rings_pts]
    n_seg = len(v_rings[0])
    for i in range(len(v_rings) - 1):
        r0, r1 = v_rings[i], v_rings[i + 1]
        for j in range(n_seg):
            jn = (j + 1) % n_seg
            try:
                bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            except ValueError:
                pass
    if cap_start and len(v_rings[0]) >= 3:
        try:
            bm.faces.new(tuple(reversed(v_rings[0])))
        except ValueError:
            pass
    if cap_end and len(v_rings[-1]) >= 3:
        try:
            bm.faces.new(tuple(v_rings[-1]))
        except ValueError:
            pass
    return v_rings


def _add_curved_blade(b, key, spine_pts, half_widths, half_thicks, mirror_y=False, jagged_end=False, normal_axis=(0.0, 0.0, 1.0)):
    """Build a crisp tapered, twist-free beveled airfoil/blade wing along a 3D spine curve."""
    signs = (-1.0, 1.0) if mirror_y else (1.0,)
    ref_n = Vector(normal_axis).normalized()
    for sy in signs:
        rings = []
        n = len(spine_pts)
        for i, p in enumerate(spine_pts):
            pv = Vector((p[0], p[1] * sy, p[2]))
            if i == 0:
                nxt = Vector((spine_pts[1][0], spine_pts[1][1] * sy, spine_pts[1][2]))
                tang = (nxt - pv).normalized()
            elif i == n - 1:
                prv = Vector((spine_pts[i - 1][0], spine_pts[i - 1][1] * sy, spine_pts[i - 1][2]))
                tang = (pv - prv).normalized()
            else:
                prv = Vector((spine_pts[i - 1][0], spine_pts[i - 1][1] * sy, spine_pts[i - 1][2]))
                nxt = Vector((spine_pts[i + 1][0], spine_pts[i + 1][1] * sy, spine_pts[i + 1][2]))
                tang = (nxt - prv).normalized()
            # Stable twist-free frame: chord perpendicular to tang & ref_n, side completes right-handed frame
            chord = ref_n.cross(tang)
            if chord.length < 1e-4:
                alt = Vector((0.0, 1.0, 0.0)) if abs(ref_n.y) < 0.8 else Vector((0.0, 0.0, 1.0))
                chord = alt.cross(tang)
            chord.normalize()
            side = tang.cross(chord).normalized()
            w = max(0.002, half_widths[i])
            t = max(0.0015, half_thicks[i])
            if jagged_end and i == n - 1:
                loop = [
                    pv + chord * (w * 0.94) + tang * 0.022,
                    pv + chord * (w * 0.30) + side * t - tang * 0.016,
                    pv - chord * (w * 0.35) + side * (t * 0.8) + tang * 0.028,
                    pv - chord * (w * 0.90) - tang * 0.014,
                    pv - chord * (w * 0.35) - side * (t * 0.8) + tang * 0.028,
                    pv + chord * (w * 0.30) - side * t - tang * 0.016,
                ]
            else:
                loop = [
                    pv + chord * w,
                    pv + chord * (w * 0.30) + side * t,
                    pv - chord * (w * 0.36) + side * (t * 0.72),
                    pv - chord * w,
                    pv - chord * (w * 0.36) - side * (t * 0.72),
                    pv + chord * (w * 0.30) - side * t,
                ]
            rings.append(loop)
        _add_lofted_tube(b, key, rings, cap_start=True, cap_end=True)


def _import_and_clean_glb(glb_path, target_tris=3600, max_tex_dim=768):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=glb_path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    empties = [o for o in bpy.data.objects if o.type != "MESH"]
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

    # Decimate cleanly while preserving UVs and material slots
    cur_tris = count_tris(ob)
    if cur_tris > target_tris:
        ratio = max(0.05, min(1.0, float(target_tris) / float(cur_tris)))
        mod = ob.modifiers.new("WreckDecimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    # Downscale images cleanly & re-pack so Blender never discards scaled pixel buffers
    for img in bpy.data.images:
        if img.source not in ("FILE", "GENERATED"):
            continue
        try:
            w, h = int(img.size[0]), int(img.size[1])
            if max(w, h) > max_tex_dim:
                sc = float(max_tex_dim) / float(max(w, h))
                img.scale(max(16, int(round(w * sc))), max(16, int(round(h * sc))))
                img.pack()
        except Exception:
            pass

    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40.0))
    normalize_to_unit_sphere(ob)
    _set_white_vcol(ob)
    return ob


def _finalize_sculpted(builder, model_id, out_path, base_sz=768, emit_sz=512, smooth_deg=34.0, keep_origin=False):
    t0 = time.time()
    backend = _setup_fast_cycles(samples=16)
    for bm in builder.bms.values():
        if len(bm.verts) > 0:
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    ob = builder.build_object(name=model_id.replace("-", "_"), smooth_angle_deg=smooth_deg)
    if keep_origin:
        me = ob.data
        n = len(me.vertices)
        coords = np.empty(n * 3, dtype=np.float32)
        me.vertices.foreach_get("co", coords)
        pts = coords.reshape((-1, 3))
        max_r = float(np.sqrt((pts ** 2).sum(axis=1)).max())
        if max_r > 1e-6:
            pts /= max_r
        me.vertices.foreach_set("co", pts.ravel())
        me.update()
        ob.location = (0, 0, 0)
        ob.rotation_euler = (0, 0, 0)
        ob.scale = (1, 1, 1)
    else:
        normalize_to_unit_sphere(ob)

    print(f"[STEP] {model_id} ({backend}, {count_tris(ob)} tris) baking...", flush=True)
    _fast_bake_group(ob, model_id.replace("-", "_"), base_sz=base_sz, emit_sz=emit_sz, ao_samples=16)
    _set_white_vcol(ob)
    _export_webp_glb(ob, out_path, quality=82)
    prev_path = os.path.join(PREVIEW_DIR, f"{model_id}.png")
    _render_preview_png(ob, prev_path, size=512, samples=28)
    tris = count_tris(ob)
    kb = os.path.getsize(out_path) / 1024.0
    print(f"[SYS6] {model_id:20s} | {backend} | tris={tris:6,d} | size={kb:6.1f} KB | {time.time()-t0:.1f}s", flush=True)
    return ob


# =============================================================================
# 1. SHATTERED PLANET 3D TECTONIC CRUST SHARDS RING (shattered-shards.glb)
# =============================================================================

def build_shattered_shards():
    """
    Origin-centered 3D fractured continental crust slabs & angular basalt shards orbiting
    outside radius 0.61..1.00 (safe clearance around planet core r=0.55 when drawn at 1.82x planet radius!).
    Inner broken faces glow with cooling molten mantle magma; outer faces are charred basalt crust.
    """
    clear_scene()
    b = MultiPartMeshBuilder()

    m_basalt = make_procedural_mat(
        "ShatterBasalt",
        base_a=(0.15, 0.13, 0.13), base_b=(0.06, 0.05, 0.055),
        edge_col=(0.42, 0.34, 0.28),
        noise_scale=18.0, voronoi_scale=14.0, bevel_radius=0.014, edge_strength=0.74,
        panel_mix=0.16, grime_contrast=0.30,
        export_metallic=0.14, export_roughness=0.86, is_surface=False, seed=211.0,
    )
    m_crust = make_procedural_mat(
        "ShatterCharredCrust",
        base_a=(0.24, 0.18, 0.15), base_b=(0.09, 0.07, 0.065),
        edge_col=(0.56, 0.42, 0.31),
        noise_scale=22.0, voronoi_scale=16.0, bevel_radius=0.012, edge_strength=0.76,
        panel_mix=0.22, grime_contrast=0.28,
        export_metallic=0.18, export_roughness=0.82, is_surface=False, seed=212.0,
    )
    m_magma = make_magma_fissure_mat("ShatterMagmaShear", seed=213.0)

    b.bm_for("basalt", m_basalt)
    b.bm_for("crust", m_crust)
    b.bm_for("magma", m_magma)

    rng = random.Random(4099)
    tilt_mat = Euler((math.radians(22.0), math.radians(-14.0), math.radians(16.0)), "XYZ").to_matrix()

    def make_rock_slab(center_local, rad_dir, sizes, subdiv=2, has_magma_underside=True, mat_key="crust", seed_k=1):
        """Sculpt an angular fractured continental crust slab with sharp cliff facets & glowing volcanic underside veins."""
        sx, sy, sz = sizes
        bm_tmp = bmesh.new()
        bmesh.ops.create_icosphere(bm_tmp, subdivisions=subdiv, radius=1.0)

        up_ref = Vector((0, 0, 1)) if abs(rad_dir.z) < 0.9 else Vector((1, 0, 0))
        tang = rad_dir.cross(up_ref).normalized()
        binorm = rad_dir.cross(tang).normalized()
        rot_l = Matrix((tang, rad_dir, binorm)).transposed()

        # Sharp angular tectonic cleavage planes
        cut_planes = []
        for c in range(7):
            ca = rng.uniform(0, math.tau)
            cz = rng.uniform(-0.85, 0.85)
            cr = math.sqrt(max(0.05, 1.0 - cz * cz))
            cn = Vector((cr * math.cos(ca), cr * math.sin(ca), cz)).normalized()
            cd = rng.uniform(0.52, 0.82)
            cut_planes.append((cn, cd))

        for v in bm_tmp.verts:
            p = v.co.copy()
            for cn, cd in cut_planes:
                proj = p.dot(cn)
                if proj > cd:
                    p -= cn * (proj - cd) * 0.88
            jag = (
                0.22 * math.sin(p.x * 4.8 + seed_k * 1.7) * math.cos(p.z * 4.3 - seed_k)
                + 0.14 * math.cos(p.y * 6.9 + p.x * 3.8 + seed_k)
                + 0.08 * math.sin(p.z * 11.4 - p.y * 8.1)
            )
            p *= (1.0 + jag)
            p = Vector((p.x * sx, p.y * sy, p.z * sz))
            v.co = tilt_mat @ (center_local + rot_l @ p)

        bmesh.ops.recalc_face_normals(bm_tmp, faces=bm_tmp.faces)
        world_rad = (tilt_mat @ rad_dir).normalized()

        for f in bm_tmp.faces:
            fn = f.normal
            use_magma = has_magma_underside and (fn.dot(world_rad) < -0.18)
            target_bm = b.bm_for("magma" if use_magma else mat_key)
            new_vs = [target_bm.verts.new(v.co) for v in f.verts]
            try:
                target_bm.faces.new(new_vs)
            except ValueError:
                pass
        bm_tmp.free()

    # 2 MASSIVE Continental Tectonic Wedge Blocks (Cadia-style sundered crust chunks) + 5 Large Slabs!
    hero_specs = [
        # (angle_deg, dist, z_off, (tang, thick, height), subdiv, has_magma)
        (20.0,  0.72,  0.04, (0.215, 0.072, 0.145), 3, True),
        (196.0, 0.75, -0.05, (0.185, 0.066, 0.125), 3, True),
        (68.0,  0.77, -0.04, (0.142, 0.052, 0.098), 2, True),
        (-34.0, 0.74,  0.06, (0.135, 0.050, 0.092), 2, True),
        (134.0, 0.79,  0.05, (0.128, 0.048, 0.088), 2, True),
        (256.0, 0.80, -0.03, (0.118, 0.045, 0.082), 2, True),
        (308.0, 0.76,  0.03, (0.112, 0.044, 0.078), 2, True),
    ]
    for idx, (deg, rr, zz, szs, sdv, mag) in enumerate(hero_specs):
        ang = math.radians(deg)
        rad_dir = Vector((math.cos(ang), math.sin(ang), zz * 0.45)).normalized()
        c_loc = Vector((math.cos(ang) * rr, math.sin(ang) * rr, zz))
        make_rock_slab(c_loc, rad_dir, szs, subdiv=sdv, has_magma_underside=mag, mat_key="crust" if idx % 2 == 0 else "basalt", seed_k=idx + 1)

    # 16 Medium Jagged Crust Shards & Tectonic Splinters orbiting along the ruptured belt
    for k in range(16):
        ang = math.radians(k * (360.0 / 16.0) + rng.uniform(-9.0, 9.0))
        rr = rng.uniform(0.69, 0.91)
        zz = rng.uniform(-0.12, 0.12)
        rad_dir = Vector((math.cos(ang), math.sin(ang), rng.uniform(-0.3, 0.3))).normalized()
        c_loc = Vector((math.cos(ang) * rr, math.sin(ang) * rr, zz))
        s_t = rng.uniform(0.054, 0.095)
        s_r = s_t * rng.uniform(0.38, 0.62)
        s_h = s_t * rng.uniform(0.56, 0.92)
        make_rock_slab(
            c_loc, rad_dir, (s_t, s_r, s_h),
            subdiv=2, has_magma_underside=(rr < 0.80 and k % 2 == 0),
            mat_key="basalt" if k % 2 else "crust", seed_k=20 + k
        )

    # 28 Crisp Small Angular Debris Chunks trailing in outer orbital stream
    for k in range(28):
        ang = math.radians(k * (360.0 / 28.0) + rng.uniform(-7.0, 7.0))
        rr = rng.uniform(0.66, 0.98)
        zz = rng.uniform(-0.16, 0.16)
        rad_dir = Vector((math.cos(ang), math.sin(ang), rng.uniform(-0.4, 0.4))).normalized()
        c_loc = Vector((math.cos(ang) * rr, math.sin(ang) * rr, zz))
        s_t = rng.uniform(0.022, 0.048)
        make_rock_slab(
            c_loc, rad_dir, (s_t, s_t * 0.56, s_t * 0.78),
            subdiv=1, has_magma_underside=False, mat_key="basalt", seed_k=60 + k
        )

    out_path = os.path.join(MODELS_DIR, "shattered-shards.glb")
    return _finalize_sculpted(b, "shattered-shards", out_path, base_sz=768, emit_sz=512, smooth_deg=20.0, keep_origin=True)


# =============================================================================
# 2. IMPERIAL WRECK (from silence-reach/cruiser-wreck.glb — AAA split Gothic cruiser)
# =============================================================================

def build_wreck_imperial():
    src = os.path.join(SR_DIR, "cruiser-wreck.glb")
    ob = _import_and_clean_glb(src, target_tris=3800, max_tex_dim=768)
    _setup_fast_cycles(samples=28)
    out_path = os.path.join(WRECKS_DIR, "wreck-imperial.glb")
    _export_webp_glb(ob, out_path, quality=84)
    _render_preview_png(ob, os.path.join(PREVIEW_DIR, "wreck-imperial.png"), size=512, samples=28)
    print(f"[SYS6] {'wreck-imperial':20s} | tris={count_tris(ob):6,d} | size={os.path.getsize(out_path)/1024.0:6.1f} KB", flush=True)
    return ob


# =============================================================================
# 3. CHAOS WRECK (fractured & battle-scarred from silence-reach/ship-raider.glb)
# =============================================================================

def build_wreck_chaos():
    src = os.path.join(SR_DIR, "ship-raider.glb")
    ob = _import_and_clean_glb(src, target_tris=3800, max_tex_dim=768)

    # Literally snap the Chaos Raider Cruiser cleanly in two across its waist & tilt the severed bow!
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    # Find dominant long axis (X or Y or Z)
    xs = [v.co.x for v in bm.verts]
    ys = [v.co.y for v in bm.verts]
    zs = [v.co.z for v in bm.verts]
    spans = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
    long_axis = int(np.argmax(spans))

    # Separate faces along a jagged diagonal cut plane near 0.08 of the long axis
    front_faces = []
    for f in bm.faces:
        c = f.calc_center_median()
        val = c[long_axis] + 0.06 * c[(long_axis + 1) % 3] + 0.03 * math.sin(c[(long_axis + 2) % 3] * 14.0)
        if val > 0.06:
            front_faces.append(f)

    # Split edges between front and aft so vertices tear cleanly without stretching triangles!
    front_set = set(front_faces)
    split_edges = [e for e in bm.edges if len(e.link_faces) == 2 and (e.link_faces[0] in front_set) != (e.link_faces[1] in front_set)]
    if split_edges:
        bmesh.ops.split_edges(bm, edges=split_edges)

    # Re-collect separated front verts and displace + tilt them as a sheared floating hull half
    front_verts = set()
    for f in bm.faces:
        c = f.calc_center_median()
        val = c[long_axis] + 0.06 * c[(long_axis + 1) % 3] + 0.03 * math.sin(c[(long_axis + 2) % 3] * 14.0)
        if val > 0.06:
            for v in f.verts:
                front_verts.add(v)

    shift = Vector((0, 0, 0))
    shift[long_axis] = 0.11
    shift[(long_axis + 1) % 3] = 0.035
    rot_m = Euler((math.radians(11.0), math.radians(-14.0), math.radians(13.0)), "XYZ").to_matrix()
    pivot = Vector((0, 0, 0))
    pivot[long_axis] = 0.06
    for v in front_verts:
        v.co = pivot + rot_m @ (v.co - pivot) + shift

    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    normalize_to_unit_sphere(ob)
    _set_white_vcol(ob)
    _setup_fast_cycles(samples=28)

    out_path = os.path.join(WRECKS_DIR, "wreck-chaos.glb")
    _export_webp_glb(ob, out_path, quality=84)
    _render_preview_png(ob, os.path.join(PREVIEW_DIR, "wreck-chaos.png"), size=512, samples=28)
    print(f"[SYS6] {'wreck-chaos':20s} | tris={count_tris(ob):6,d} | size={os.path.getsize(out_path)/1024.0:6.1f} KB", flush=True)
    return ob


# =============================================================================
# 4. AELDARI WRECK (Sculpted Wraithbone Eclipse/Shadow Cruiser w/ Snapped Sails)
# =============================================================================

def build_wreck_aeldari():
    clear_scene()
    b = MultiPartMeshBuilder()

    m_bone = make_procedural_mat(
        "AeldariWraithbone",
        base_a=(0.48, 0.43, 0.34), base_b=(0.24, 0.21, 0.17),
        edge_col=(0.76, 0.70, 0.58),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.010, edge_strength=0.72,
        panel_mix=0.42, grime_contrast=0.24,
        export_metallic=0.20, export_roughness=0.50, is_surface=False, seed=301.0,
    )
    m_teal = make_procedural_mat(
        "AeldariSailJade",
        base_a=(0.11, 0.28, 0.27), base_b=(0.05, 0.13, 0.14),
        edge_col=(0.34, 0.62, 0.58),
        noise_scale=24.0, voronoi_scale=18.0, bevel_radius=0.008, edge_strength=0.78,
        panel_mix=0.52, grime_contrast=0.22,
        export_metallic=0.58, export_roughness=0.38, is_surface=False, seed=302.0,
    )
    m_gold = make_procedural_mat(
        "AeldariBrass",
        base_a=(0.70, 0.54, 0.26), base_b=(0.40, 0.30, 0.14),
        edge_col=(0.94, 0.80, 0.48),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.008, edge_strength=0.82,
        export_metallic=0.94, export_roughness=0.30, is_surface=False, seed=303.0,
    )
    m_gem = make_procedural_mat(
        "AeldariSpiritGlow",
        base_a=(0.24, 0.88, 0.86), base_b=(0.10, 0.46, 0.56),
        edge_col=(0.78, 0.98, 1.0),
        emissive_col=(0.24, 0.88, 0.84), emissive_strength=1.55,
        export_metallic=0.0, export_roughness=0.22, is_surface=False, seed=304.0,
    )

    b.bm_for("bone", m_bone)
    b.bm_for("teal", m_teal)
    b.bm_for("gold", m_gold)
    b.bm_for("gem", m_gem)

    # Graceful curved spindle hull (2 broken halves: main fore/mid hull + slightly canted aft engine tail)
    def build_spindle(x_vals, wy_vals, wz_vals, offset=(0, 0, 0), rot=(0, 0, 0), key="bone"):
        rm = Euler(rot, "XYZ").to_matrix()
        ov = Vector(offset)
        rings = []
        for x, wy, wz in zip(x_vals, wy_vals, wz_vals):
            loop = []
            for k in range(10):
                a = k * (math.tau / 10.0)
                # Tapered graceful diamond-oval cross-section
                py = math.cos(a) * wy
                pz = math.sin(a) * wz
                if abs(math.sin(a)) > 0.7:
                    pz *= 1.18
                loop.append(ov + rm @ Vector((x, py, pz)))
            rings.append(loop)
        _add_lofted_tube(b, key, rings, cap_start=True, cap_end=True)

    # Forward & mid wraithbone needle hull
    build_spindle(
        [-0.10, 0.08, 0.28, 0.52, 0.74, 0.94],
        [0.105, 0.125, 0.115, 0.082, 0.044, 0.008],
        [0.095, 0.115, 0.100, 0.072, 0.038, 0.008],
        key="bone"
    )
    # Recessed emerald-jade dorsal hull sleeve & gold ribs
    build_spindle(
        [-0.08, 0.14, 0.36, 0.56],
        [0.080, 0.132, 0.118, 0.068],
        [0.062, 0.088, 0.074, 0.046],
        offset=(0, 0, 0.035), key="teal"
    )
    for rx in (-0.02, 0.14, 0.30, 0.46):
        b.add_cylinder("gold", 0.088 - rx * 0.06, 0.016, segs=12, loc=(rx, 0, 0.01), rot=(0, math.pi * 0.5, 0))

    # Snapped aft drive section (drifting behind & tilted 12 deg)
    build_spindle(
        [-0.78, -0.58, -0.36, -0.18],
        [0.026, 0.068, 0.095, 0.092],
        [0.024, 0.062, 0.088, 0.085],
        offset=(-0.05, 0.03, -0.02), rot=(0.14, -0.10, 0.12), key="bone"
    )
    # Glowing damaged spirit-stone core inside the waist fracture
    b.add_icosphere("gem", r=0.052, subdiv=2, loc=(-0.12, 0.01, 0.0), scale=(1.3, 0.75, 0.75))
    b.add_truss("gold", (-0.22, 0.02, -0.01), (-0.06, -0.01, 0.01), width=0.045, depth=0.04, bays=3, bar_r=0.005)

    # Iconic Sweeping Crescent Solar Sails (twist-free normal_axis!)
    sail_intact = [
        (0.06, 0.08, 0.04),
        (-0.04, 0.24, 0.16),
        (-0.18, 0.42, 0.32),
        (-0.36, 0.54, 0.46),
        (-0.56, 0.56, 0.52),
    ]
    _add_curved_blade(b, "teal", sail_intact, [0.14, 0.17, 0.15, 0.10, 0.02], [0.014, 0.012, 0.010, 0.007, 0.004], normal_axis=(0.0, -0.6, 0.8))
    _add_curved_blade(b, "gold", [(p[0] + 0.09, p[1], p[2]) for p in sail_intact], [0.028, 0.026, 0.020, 0.014, 0.006], [0.018, 0.015, 0.012, 0.009, 0.005], normal_axis=(0.0, -0.6, 0.8))

    # Starboard sail: snapped jaggedly mid-span + detached tip drifting nearby!
    sail_broken = [
        (0.06, -0.08, 0.04),
        (-0.04, -0.24, 0.15),
        (-0.17, -0.39, 0.28),
    ]
    _add_curved_blade(b, "teal", sail_broken, [0.14, 0.17, 0.14], [0.014, 0.012, 0.010], jagged_end=True, normal_axis=(0.0, 0.6, 0.8))
    _add_curved_blade(b, "gold", [(p[0] + 0.09, p[1], p[2]) for p in sail_broken], [0.028, 0.024, 0.018], [0.018, 0.014, 0.011], jagged_end=True, normal_axis=(0.0, 0.6, 0.8))

    # Detached drifting sail tip
    sail_tip = [
        (-0.34, -0.56, 0.36),
        (-0.50, -0.64, 0.46),
        (-0.66, -0.65, 0.50),
    ]
    _add_curved_blade(b, "teal", sail_tip, [0.11, 0.075, 0.018], [0.010, 0.007, 0.004], normal_axis=(0.0, 0.6, 0.8))

    # Ventral swept keel fin (vertical plane normal_axis=(0,1,0) -> zero twist!)
    keel_fin = [
        (0.12, 0.0, -0.08),
        (-0.04, 0.0, -0.24),
        (-0.26, 0.0, -0.34),
        (-0.46, 0.0, -0.32),
    ]
    _add_curved_blade(b, "bone", keel_fin, [0.12, 0.11, 0.075, 0.018], [0.016, 0.013, 0.009, 0.004], normal_axis=(0.0, 1.0, 0.0))
    b.add_uv_sphere("gem", r=0.038, u_segs=18, v_segs=12, loc=(0.34, 0.0, 0.095), scale=(2.2, 0.85, 0.7))
    # Twin side weapon pods
    for sy in (-1.0, 1.0):
        b.add_tapered_prism("gold", 0.034, 0.012, 0.34, segs=8, loc=(0.38, sy * 0.13, -0.01), rot=(0, math.pi * 0.5, 0))
        b.add_cylinder("gem", 0.014, 0.06, segs=8, loc=(0.56, sy * 0.13, -0.01), rot=(0, math.pi * 0.5, 0))

    out_path = os.path.join(WRECKS_DIR, "wreck-aeldari.glb")
    return _finalize_sculpted(b, "wreck-aeldari", out_path, base_sz=768, emit_sz=512, smooth_deg=36.0)


# =============================================================================
# 5. DRUKHARI WRECK (Sculpted Obsidian Scythe-Prow Corsair Cruiser Wreck)
# =============================================================================

def build_wreck_drukhari():
    clear_scene()
    b = MultiPartMeshBuilder()

    m_obs = make_procedural_mat(
        "DrukhariObsidian",
        base_a=(0.15, 0.15, 0.20), base_b=(0.06, 0.06, 0.09),
        edge_col=(0.46, 0.48, 0.58),
        noise_scale=22.0, voronoi_scale=18.0, bevel_radius=0.009, edge_strength=0.80,
        panel_mix=0.52, grime_contrast=0.22,
        export_metallic=0.82, export_roughness=0.34, is_surface=False, seed=401.0,
    )
    m_plum = make_procedural_mat(
        "DrukhariPlumArmor",
        base_a=(0.28, 0.10, 0.19), base_b=(0.13, 0.04, 0.09),
        edge_col=(0.58, 0.28, 0.40),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.008, edge_strength=0.74,
        panel_mix=0.45, grime_contrast=0.20,
        export_metallic=0.68, export_roughness=0.40, is_surface=False, seed=402.0,
    )
    m_brass = make_procedural_mat(
        "DrukhariBoneBrass",
        base_a=(0.64, 0.50, 0.30), base_b=(0.36, 0.26, 0.15),
        edge_col=(0.88, 0.74, 0.48),
        noise_scale=18.0, voronoi_scale=14.0, bevel_radius=0.008, edge_strength=0.78,
        export_metallic=0.88, export_roughness=0.36, is_surface=False, seed=403.0,
    )
    m_dark = make_procedural_mat(
        "DrukhariDarklight",
        base_a=(0.88, 0.18, 0.54), base_b=(0.48, 0.06, 0.28),
        edge_col=(1.0, 0.58, 0.82),
        emissive_col=(0.92, 0.16, 0.54), emissive_strength=1.65,
        export_metallic=0.0, export_roughness=0.20, is_surface=False, seed=404.0,
    )

    b.bm_for("obs", m_obs)
    b.bm_for("plum", m_plum)
    b.bm_for("brass", m_brass)
    b.bm_for("dark", m_dark)

    # Razor-edged faceted diamond spine hull
    hull_x = [-0.82, -0.56, -0.24, 0.08, 0.36, 0.56]
    hull_w = [0.032, 0.11, 0.155, 0.145, 0.095, 0.025]
    hull_h = [0.028, 0.088, 0.112, 0.098, 0.062, 0.018]
    rings = []
    for x, w, h in zip(hull_x, hull_w, hull_h):
        # Sharp hexagonal razor cross-section
        rings.append([
            (x, 0.0, h * 1.15),
            (x, w, h * 0.22),
            (x, w * 0.78, -h * 0.52),
            (x, 0.0, -h * 1.10),
            (x, -w * 0.78, -h * 0.52),
            (x, -w, h * 0.22),
        ])
    _add_lofted_tube(b, "obs", rings, cap_start=True, cap_end=True)

    # Sleek Swept Razor-Crest Dorsal Spines (NOT boxy blocks!)
    crest_x = [-0.56, -0.38, -0.18, 0.04, 0.26]
    crest_rings = []
    for x in crest_x:
        sc = 1.0 - abs(x + 0.14) * 0.55
        crest_rings.append([
            (x, 0.0, 0.14 * sc),
            (x, 0.095 * sc, 0.085 * sc),
            (x, 0.065 * sc, 0.045 * sc),
            (x, -0.065 * sc, 0.045 * sc),
            (x, -0.095 * sc, 0.085 * sc),
        ])
    _add_lofted_tube(b, "plum", crest_rings, cap_start=True, cap_end=True)
    for rx in (-0.42, -0.22, -0.02, 0.16):
        sc = 1.0 - abs(rx + 0.12) * 0.48
        b.add_tapered_prism("brass", 0.024 * sc, 0.003, 0.19 * sc, segs=4, loc=(rx - 0.05, 0, 0.17 * sc), rot=(0, -0.46, 0))

    # Twin Swept Forward Scythe-Mandible Prow Blades (horizontal normal_axis=(0,0,1) -> razor crisp, zero twist!)
    prow_port = [
        (0.22, 0.11, 0.0),
        (0.46, 0.22, 0.01),
        (0.72, 0.23, 0.015),
        (0.96, 0.11, 0.005),
    ]
    _add_curved_blade(b, "obs", prow_port, [0.088, 0.082, 0.062, 0.010], [0.020, 0.016, 0.012, 0.004], normal_axis=(0.0, 0.0, 1.0))
    _add_curved_blade(b, "plum", [(p[0] - 0.02, p[1] * 0.90, p[2] + 0.016) for p in prow_port], [0.040, 0.036, 0.026, 0.006], [0.010, 0.009, 0.007, 0.003], normal_axis=(0.0, 0.0, 1.0))

    prow_stbd = [
        (0.22, -0.11, 0.0),
        (0.44, -0.21, -0.01),
        (0.62, -0.22, -0.015),
    ]
    _add_curved_blade(b, "obs", prow_stbd, [0.088, 0.080, 0.058], [0.020, 0.016, 0.012], jagged_end=True, normal_axis=(0.0, 0.0, 1.0))

    # Barbed Swept Wing-Blades (horizontal normal_axis=(0,0,1))
    wing_l = [(-0.08, 0.13, 0.01), (-0.24, 0.34, 0.05), (-0.46, 0.56, 0.10), (-0.64, 0.64, 0.13)]
    _add_curved_blade(b, "obs", wing_l, [0.125, 0.135, 0.085, 0.014], [0.015, 0.012, 0.009, 0.004], normal_axis=(0.0, 0.0, 1.0))
    wing_r = [(-0.08, -0.13, 0.01), (-0.22, -0.32, 0.04), (-0.38, -0.46, 0.07)]
    _add_curved_blade(b, "obs", wing_r, [0.125, 0.125, 0.082], [0.015, 0.012, 0.009], jagged_end=True, normal_axis=(0.0, 0.0, 1.0))

    # Tall curved dorsal hook-sail + jagged ventral keel blade (vertical normal_axis=(0,1,0))
    dorsal_sail = [(-0.12, 0.0, 0.09), (-0.28, 0.0, 0.28), (-0.50, 0.0, 0.42), (-0.68, 0.0, 0.46)]
    _add_curved_blade(b, "plum", dorsal_sail, [0.115, 0.105, 0.072, 0.012], [0.014, 0.011, 0.008, 0.004], normal_axis=(0.0, 1.0, 0.0))
    ventral_blade = [(0.10, 0.0, -0.08), (-0.06, 0.0, -0.25), (-0.28, 0.0, -0.32)]
    _add_curved_blade(b, "obs", ventral_blade, [0.105, 0.082, 0.018], [0.013, 0.010, 0.004], normal_axis=(0.0, 1.0, 0.0))

    # Darklight breach core & glowing barbed engine slits
    b.add_icosphere("dark", r=0.052, subdiv=2, loc=(0.06, -0.09, 0.02), scale=(1.5, 0.7, 0.8))
    b.add_box("dark", (0.28, 0.024, 0.024), loc=(-0.38, 0.0, 0.08))
    for sy in (-0.06, 0.06):
        b.add_tapered_prism("brass", 0.036, 0.020, 0.16, segs=6, loc=(-0.74, sy, -0.01), rot=(0, -math.pi * 0.5, 0))
        b.add_cylinder("dark", 0.018, 0.04, segs=8, loc=(-0.82, sy, -0.01), rot=(0, math.pi * 0.5, 0))

    out_path = os.path.join(WRECKS_DIR, "wreck-drukhari.glb")
    return _finalize_sculpted(b, "wreck-drukhari", out_path, base_sz=768, emit_sz=512, smooth_deg=28.0)


# =============================================================================
# 6. ORK WRECK (Sculpted Riveted Kill Kroozer w/ Iron Jaw Prow & Blown Engines)
# =============================================================================

def build_wreck_ork():
    clear_scene()
    b = MultiPartMeshBuilder()

    m_iron = make_procedural_mat(
        "OrkDarkIron",
        base_a=(0.20, 0.19, 0.18), base_b=(0.09, 0.08, 0.08),
        edge_col=(0.54, 0.51, 0.47),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.011, edge_strength=0.82,
        panel_mix=0.62, grime_contrast=0.28,
        export_metallic=0.84, export_roughness=0.52, is_surface=False, seed=501.0,
    )
    m_rust = make_procedural_mat(
        "OrkRustPlate",
        base_a=(0.44, 0.20, 0.10), base_b=(0.22, 0.09, 0.05),
        edge_col=(0.72, 0.44, 0.24),
        noise_scale=18.0, voronoi_scale=12.0, bevel_radius=0.010, edge_strength=0.76,
        panel_mix=0.55, grime_contrast=0.30,
        export_metallic=0.62, export_roughness=0.64, is_surface=False, seed=502.0,
    )
    m_brass = make_procedural_mat(
        "OrkScrapBrass",
        base_a=(0.58, 0.44, 0.22), base_b=(0.30, 0.22, 0.10),
        edge_col=(0.82, 0.68, 0.40),
        noise_scale=18.0, voronoi_scale=14.0, bevel_radius=0.008, edge_strength=0.78,
        export_metallic=0.90, export_roughness=0.44, is_surface=False, seed=503.0,
    )
    m_fire = make_procedural_mat(
        "OrkFurnaceBreach",
        base_a=(1.0, 0.42, 0.08), base_b=(0.70, 0.14, 0.04),
        edge_col=(1.0, 0.78, 0.34),
        emissive_col=(1.0, 0.36, 0.06), emissive_strength=1.55, emissive_pattern="star_plasma",
        export_metallic=0.0, export_roughness=0.35, is_surface=False, seed=504.0,
    )

    b.bm_for("iron", m_iron)
    b.bm_for("rust", m_rust)
    b.bm_for("brass", m_brass)
    b.bm_for("fire", m_fire)

    # Chunky asymmetric armored Kroozer hull blocks (2 halves separated by blown breach)
    b.add_paneled_box("iron", "rust", None, size=(0.54, 0.30, 0.24), loc=(-0.22, 0.0, 0.0), bevel=0.010, bays_x=4, bays_y=2)
    b.add_paneled_box("rust", "iron", None, size=(0.38, 0.34, 0.22), loc=(0.32, 0.02, -0.02), rot=(0.08, -0.07, 0.06), bevel=0.010, bays_x=3, bays_y=2)

    # Overlapping welded scrap armor plates at crooked angles
    b.add_box("rust", (0.28, 0.045, 0.24), loc=(-0.10, 0.175, 0.02), rot=(0.12, 0.04, 0.06), bevel=0.006)
    b.add_box("iron", (0.32, 0.045, 0.20), loc=(-0.26, -0.175, -0.02), rot=(-0.10, -0.05, -0.04), bevel=0.006)
    b.add_box("brass", (0.24, 0.22, 0.045), loc=(0.18, 0.02, 0.12), rot=(0.05, -0.12, 0.08), bevel=0.005)

    # Massive Snaggle-Toothed Steel Iron-Jaw Prow + Central Mega-Kannon!
    b.add_box("iron", (0.26, 0.36, 0.08), loc=(0.60, 0.02, 0.08), rot=(0.05, -0.22, 0.04), bevel=0.007)
    b.add_box("rust", (0.28, 0.34, 0.08), loc=(0.60, 0.02, -0.10), rot=(0.05, 0.20, 0.04), bevel=0.007)
    for ty in (-0.13, -0.06, 0.01, 0.08, 0.15):
        b.add_tapered_prism("brass", 0.032, 0.004, 0.12, segs=4, loc=(0.72, ty, 0.04), rot=(0, math.pi * 0.55, 0))
        b.add_tapered_prism("iron", 0.030, 0.004, 0.11, segs=4, loc=(0.72, ty + 0.02, -0.06), rot=(0, math.pi * 0.45, 0))
    # Huge prow kannon barrel sticking out of the maw
    b.add_cylinder("iron", 0.048, 0.34, segs=12, loc=(0.72, 0.02, -0.01), rot=(0, math.pi * 0.5, 0.04))
    b.add_cylinder("brass", 0.058, 0.055, segs=12, loc=(0.86, 0.02, -0.01), rot=(0, math.pi * 0.5, 0.04))

    # Crooked Stacked Ork Bridge Fortress + Twin Gun Turrets + Exhaust Pipes
    b.add_paneled_box("iron", "brass", None, size=(0.24, 0.20, 0.20), loc=(-0.16, 0.02, 0.20), rot=(0.04, -0.06, 0.08), bevel=0.008, bays_x=2, bays_y=2)
    b.add_paneled_box("rust", "iron", None, size=(0.16, 0.15, 0.14), loc=(-0.18, 0.04, 0.34), rot=(-0.05, 0.04, -0.10), bevel=0.006, bays_x=2, bays_y=1)
    # Jagged crooked iron banner pole & boss glyph
    b.add_pipe_run("iron", "brass", [(-0.18, 0.04, 0.40), (-0.22, 0.06, 0.58)], radius=0.012, segs=6)
    b.add_box("rust", (0.016, 0.14, 0.10), loc=(-0.22, 0.06, 0.53), rot=(0, 0.08, 0.22), bevel=0.003)

    # Broadside gun-deck barrels
    for bx in (-0.28, -0.14, 0.0):
        for sy in (-1.0, 1.0):
            b.add_cylinder("brass", 0.018, 0.12, segs=8, loc=(bx, sy * 0.20, 0.02), rot=(math.pi * 0.5, 0, 0))

    # Blown midship breach with twisted girders + smoldering furnace core
    b.add_truss("iron", (0.02, -0.10, -0.06), (0.18, -0.08, 0.06), width=0.045, depth=0.04, bays=3, bar_r=0.006)
    b.add_truss("iron", (0.02, 0.12, 0.06), (0.18, 0.10, -0.04), width=0.045, depth=0.04, bays=3, bar_r=0.006)
    b.add_icosphere("fire", r=0.082, subdiv=2, loc=(0.08, 0.0, -0.01), scale=(1.1, 0.9, 0.8))

    # 5 Clustered Mismatched Engine Exhaust Drums at Stern (heavy iron tubes!)
    engs = [
        (-0.56, 0.0, 0.02, 0.072, 0.24),
        (-0.54, 0.11, 0.07, 0.054, 0.20),
        (-0.55, -0.11, 0.06, 0.056, 0.22),
        (-0.53, 0.09, -0.08, 0.058, 0.19),
        (-0.56, -0.10, -0.07, 0.052, 0.21),
    ]
    for ex, ey, ez, er, el in engs:
        b.add_tapered_prism("iron", er * 1.08, er * 0.88, el, segs=10, loc=(ex, ey, ez), rot=(0, math.pi * 0.5, 0))
        b.add_cylinder("brass", er * 1.14, 0.024, segs=10, loc=(ex - el * 0.35, ey, ez), rot=(0, math.pi * 0.5, 0))
    b.add_cylinder("fire", 0.048, 0.04, segs=10, loc=(-0.67, 0.0, 0.02), rot=(0, math.pi * 0.5, 0))

    out_path = os.path.join(WRECKS_DIR, "wreck-ork.glb")
    return _finalize_sculpted(b, "wreck-ork", out_path, base_sz=768, emit_sz=512, smooth_deg=30.0)


# =============================================================================
# 7. NECRON WRECK (Sculpted Stepped Crescent Tomb Ship w/ Fractured Wing & Gauss)
# =============================================================================

def build_wreck_necron():
    clear_scene()
    b = MultiPartMeshBuilder()

    m_necro = make_procedural_mat(
        "NecronLivingMetal",
        base_a=(0.14, 0.16, 0.17), base_b=(0.06, 0.07, 0.08),
        edge_col=(0.44, 0.50, 0.48),
        noise_scale=24.0, voronoi_scale=20.0, bevel_radius=0.009, edge_strength=0.84,
        panel_mix=0.60, grime_contrast=0.18,
        export_metallic=0.92, export_roughness=0.30, is_surface=False, seed=601.0,
    )
    m_bronze = make_procedural_mat(
        "NecronAgedBronze",
        base_a=(0.56, 0.44, 0.24), base_b=(0.30, 0.22, 0.11),
        edge_col=(0.86, 0.72, 0.42),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.008, edge_strength=0.82,
        panel_mix=0.45, grime_contrast=0.16,
        export_metallic=0.96, export_roughness=0.28, is_surface=False, seed=602.0,
    )
    m_gauss = make_procedural_mat(
        "NecronGaussEmerald",
        base_a=(0.05, 0.78, 0.30), base_b=(0.02, 0.38, 0.14),
        edge_col=(0.40, 1.0, 0.62),
        emissive_col=(0.06, 0.90, 0.34), emissive_strength=1.55,
        export_metallic=0.0, export_roughness=0.22, is_surface=False, seed=603.0,
    )

    b.bm_for("necro", m_necro)
    b.bm_for("bronze", m_bronze)
    b.bm_for("gauss", m_gauss)

    # Sweeping Stepped Crescent Tomb-Scythe Wing (Port wing intact, Starboard fractured near tip!)
    def build_crescent_arc(t_vals, offset=(0, 0, 0), rot=(0, 0, 0)):
        rm = Euler(rot, "XYZ").to_matrix()
        ov = Vector(offset)
        rings = []
        for t in t_vals:
            # t in [-1..+1]: arc sweeps backward from center (0) to forward-swept scythe horns!
            ang = t * 1.28
            cx = -0.34 + 0.68 * (1.0 - math.cos(ang))
            cy = 0.86 * math.sin(ang)
            taper = max(0.10, 1.0 - 0.84 * (abs(t) ** 1.45))
            chord = 0.24 * taper
            thick = 0.068 * taper
            # Local tangent
            tx = 0.68 * math.sin(ang)
            ty = 0.86 * math.cos(ang)
            tlen = math.hypot(tx, ty) or 1.0
            nx, ny = ty / tlen, -tx / tlen  # normal along chord
            # Stepped beveled trapezoidal cross-section
            pts_l = [
                (cx + nx * chord, cy + ny * chord, 0.0),
                (cx + nx * chord * 0.42, cy + ny * chord * 0.42, thick),
                (cx - nx * chord * 0.48, cy - ny * chord * 0.48, thick * 0.86),
                (cx - nx * chord, cy - ny * chord, 0.0),
                (cx - nx * chord * 0.48, cy - ny * chord * 0.48, -thick * 0.72),
                (cx + nx * chord * 0.42, cy + ny * chord * 0.42, -thick * 0.82),
            ]
            rings.append([ov + rm @ Vector(p) for p in pts_l])
        _add_lofted_tube(b, "necro", rings, cap_start=True, cap_end=True)

        # Stepped armor ribs + glowing emerald Gauss trench along the arc
        for k in range(len(t_vals) - 1):
            tm = 0.5 * (t_vals[k] + t_vals[k + 1])
            ang = tm * 1.28
            cx = -0.34 + 0.68 * (1.0 - math.cos(ang))
            cy = 0.86 * math.sin(ang)
            taper = max(0.14, 1.0 - 0.82 * (abs(tm) ** 1.45))
            p_world = ov + rm @ Vector((cx, cy, 0.0))
            yaw = math.atan2(0.86 * math.cos(ang), 0.68 * math.sin(ang)) + rot[2]
            if k % 2 == 0:
                b.add_box("bronze", (0.042 * taper, 0.36 * taper, 0.145 * taper), loc=p_world, rot=(rot[0], rot[1], yaw), bevel=0.004)
            b.add_box("gauss", (0.12 * taper, 0.022 * taper, 0.148 * taper), loc=p_world, rot=(rot[0], rot[1], yaw))

    # Main intact crescent from t = -0.58 to +1.00
    main_ts = [-0.58 + (1.58 * i / 14.0) for i in range(15)]
    build_crescent_arc(main_ts)

    # Sheared-off starboard crescent horn drifting detached!
    tip_ts = [-1.00 + (0.32 * i / 4.0) for i in range(5)]
    build_crescent_arc(tip_ts, offset=(0.06, -0.09, 0.05), rot=(0.18, -0.14, -0.16))

    # Central Stepped Ziggurat Monolith Spine + Glowing Reactor Core
    b.add_paneled_box("necro", "bronze", None, size=(0.56, 0.24, 0.14), loc=(-0.20, 0.0, 0.02), bevel=0.009, bays_x=4, bays_y=2)
    b.add_tapered_prism("necro", 0.16, 0.075, 0.14, segs=4, loc=(-0.22, 0.0, 0.14), rot=(0, 0, math.pi * 0.25))
    b.add_tapered_prism("bronze", 0.095, 0.022, 0.10, segs=4, loc=(-0.22, 0.0, 0.24), rot=(0, 0, math.pi * 0.25))
    b.add_tapered_prism("necro", 0.15, 0.035, 0.16, segs=4, loc=(-0.22, 0.0, -0.12), rot=(math.pi, 0, math.pi * 0.25))

    # Central floating emerald core crystal inside stepped cradle
    b.add_icosphere("gauss", r=0.062, subdiv=1, loc=(-0.02, 0.0, 0.10), scale=(1.4, 0.85, 0.85))
    # Rear stepped spine fin
    b.add_box("necro", (0.34, 0.048, 0.18), loc=(-0.56, 0.0, 0.04), rot=(0, -0.18, 0), bevel=0.006)
    b.add_box("gauss", (0.28, 0.054, 0.022), loc=(-0.56, 0.0, 0.05), rot=(0, -0.18, 0))

    out_path = os.path.join(WRECKS_DIR, "wreck-necron.glb")
    return _finalize_sculpted(b, "wreck-necron", out_path, base_sz=768, emit_sz=512, smooth_deg=26.0)


# =============================================================================
# 8. TYRANID WRECK (Sculpted Segmented Bio-Ship Carcass w/ Ribcage & Tendrils)
# =============================================================================

def build_wreck_tyranid():
    clear_scene()
    b = MultiPartMeshBuilder()

    # Hive Fleet Behemoth/Leviathan grimdark chitin: dark blood-plum obsidian carapace + ochre-bone ribs + amber bio-sac
    m_cara = make_procedural_mat(
        "TyranidCarapace",
        base_a=(0.17, 0.055, 0.085), base_b=(0.06, 0.018, 0.035),
        edge_col=(0.46, 0.18, 0.24),
        noise_scale=20.0, voronoi_scale=14.0, bevel_radius=0.010, edge_strength=0.78,
        panel_mix=0.28, grime_contrast=0.30,
        export_metallic=0.22, export_roughness=0.52, is_surface=False, seed=701.0,
    )
    m_bone = make_procedural_mat(
        "TyranidChitinBone",
        base_a=(0.42, 0.35, 0.27), base_b=(0.18, 0.14, 0.11),
        edge_col=(0.68, 0.59, 0.46),
        noise_scale=18.0, voronoi_scale=12.0, bevel_radius=0.010, edge_strength=0.70,
        panel_mix=0.18, grime_contrast=0.28,
        export_metallic=0.06, export_roughness=0.74, is_surface=False, seed=702.0,
    )
    m_bile = make_magma_fissure_mat("TyranidBioGlow", seed=703.0)

    b.bm_for("cara", m_cara)
    b.bm_for("bone", m_bone)
    b.bm_for("bile", m_bile)

    # Sculpted Ribbed Organic Bio-Hull (angular faceted muscular spine, ruptured mid-thorax!)
    body_x = [-0.54, -0.34, -0.14, 0.08, 0.30, 0.52, 0.68]
    body_w = [0.055, 0.110, 0.145, 0.160, 0.145, 0.105, 0.048]
    body_h = [0.050, 0.095, 0.125, 0.135, 0.125, 0.088, 0.042]
    rings = []
    for i, (x, w, h) in enumerate(zip(body_x, body_w, body_h)):
        cy = 0.025 * math.sin(x * 2.5)
        cz = 0.018 * math.cos(x * 2.0)
        # Sharp ridged organic cross-section (not a smooth cylinder!)
        loop = []
        for k in range(12):
            a = k * (math.tau / 12.0)
            ridge = 1.0 + 0.14 * math.cos(a * 6.0 + i * 0.5)
            loop.append((x, cy + math.cos(a) * w * ridge, cz + math.sin(a) * h * ridge))
        rings.append(loop)
    _add_lofted_tube(b, "bone", rings, cap_start=True, cap_end=True)

    # 5 Overlapping Swept-Back Jagged V-Chevron Chitin Carapace Plates (NOT round pillows!)
    def add_chevron_plate(px, length, width, height, flare=0.16):
        """Arched swept-back V-shaped chitin shell hugging the dorsal spine with sharp serrated edges."""
        cy = 0.025 * math.sin(px * 2.5)
        plate_rings = []
        # Sweep from anterior crest -> broad flared shoulders -> trailing swept-back twin points
        u_steps = [0.0, 0.32, 0.68, 1.0]
        for u in u_steps:
            # Anterior point leads forward, outer flanks sweep backward like real Tyranid carapace armor!
            w_u = width * (0.22 + 0.92 * math.sin(u * math.pi * 0.65 + 0.18))
            h_u = height * (0.72 + 0.48 * u)
            x_c = px + length * (0.55 - u * 1.10)
            sweep_back = -flare * (0.35 + 0.65 * u)
            t_u = 0.022 * (1.0 - 0.55 * u)
            # Arched hood cross-section wrapping down the flanks
            loop = [
                (x_c, cy, h_u + t_u),
                (x_c + sweep_back * 0.45, cy + w_u * 0.56, h_u * 0.72 + t_u),
                (x_c + sweep_back, cy + w_u, h_u * 0.14 + t_u),
                (x_c + sweep_back, cy + w_u * 0.88, h_u * 0.08 - t_u),
                (x_c + sweep_back * 0.45, cy + w_u * 0.48, h_u * 0.58 - t_u),
                (x_c, cy, h_u * 0.80 - t_u),
                (x_c + sweep_back * 0.45, cy - w_u * 0.48, h_u * 0.58 - t_u),
                (x_c + sweep_back, cy - w_u * 0.88, h_u * 0.08 - t_u),
                (x_c + sweep_back, cy - w_u, h_u * 0.14 + t_u),
                (x_c + sweep_back * 0.45, cy - w_u * 0.56, h_u * 0.72 + t_u),
            ]
            plate_rings.append(loop)
        _add_lofted_tube(b, "cara", plate_rings, cap_start=True, cap_end=True)
        # Swept dorsal bone chimney/horn crest atop each carapace plate
        b.add_tapered_prism("bone", 0.028, 0.004, height * 0.85, segs=5, loc=(px - length * 0.25, cy, height * 1.18), rot=(0, -0.58, 0))

    # Leave a ruptured gap at px = -0.04 exposing jagged broken ribcage + dying glowing bio-sac!
    for px, pl, pw, ph in (
        (0.50, 0.22, 0.145, 0.135),
        (0.32, 0.26, 0.195, 0.165),
        (0.14, 0.27, 0.220, 0.180),
        (-0.22, 0.25, 0.190, 0.160),
        (-0.40, 0.21, 0.145, 0.130),
    ):
        add_chevron_plate(px, pl, pw, ph)

    # Ruptured Thoracic Cavity: Exposed Curved Bone Ribs & Dying Molten Bio-Sac!
    for rx in (-0.12, -0.05, 0.02, 0.08):
        for sy in (-1.0, 1.0):
            rib_pts = [
                (rx, sy * 0.04, -0.06),
                (rx + 0.01, sy * 0.16, 0.01),
                (rx + 0.02, sy * 0.20, 0.11),
                (rx + 0.01, sy * 0.11, 0.19 if sy > 0 else 0.12),
            ]
            b.add_pipe_run("bone", None, rib_pts, radius=0.014, segs=6)
    b.add_icosphere("bile", r=0.084, subdiv=2, loc=(-0.03, 0.01, 0.05), scale=(1.4, 0.9, 0.85))

    # Massive Sweeping Curved Chitin Head Mandible Tusks + Scythe Lateral Bio-Claws (twist-free!)
    for sy in (-1.0, 1.0):
        tusk = [
            (0.52, sy * 0.08, -0.01),
            (0.72, sy * 0.19, -0.02),
            (0.90, sy * 0.15, 0.01),
            (1.02, sy * 0.04, 0.03),
        ]
        if sy < 0:
            tusk = tusk[:3]
        _add_curved_blade(b, "bone", tusk, [0.044, 0.036, 0.022, 0.006][:len(tusk)], [0.026, 0.020, 0.013, 0.004][:len(tusk)], jagged_end=(sy < 0), normal_axis=(0.0, 0.0, 1.0))
        # Swept scythe chitin lateral claws (NOT flat pink tabs!)
        claw = [
            (0.28, sy * 0.14, 0.01),
            (0.16, sy * 0.30, 0.03),
            (-0.04, sy * 0.42, 0.02),
            (-0.24, sy * 0.40, -0.01),
        ]
        _add_curved_blade(b, "cara", claw, [0.072, 0.064, 0.044, 0.010], [0.024, 0.018, 0.012, 0.004], normal_axis=(0.0, 0.0, 1.0))
        _add_curved_blade(b, "bone", [(p[0] + 0.04, p[1], p[2] - 0.01) for p in claw], [0.022, 0.018, 0.014, 0.005], [0.014, 0.011, 0.008, 0.003], normal_axis=(0.0, 0.0, 1.0))

    # 6 Gnarled Trailing Bio-Whip Tentacles streaming aft from the carcass
    tent_specs = [
        (0.0,  0.02, 0.48, 0.028, 0.0),
        (0.08, 0.06, 0.54, 0.023, 1.2),
        (-0.08, 0.05, 0.42, 0.022, 2.4),
        (0.07, -0.06, 0.50, 0.021, 3.8),
        (-0.07, -0.05, 0.40, 0.020, 5.1),
        (0.02, -0.09, 0.36, 0.018, 0.7),
    ]
    for oy, oz, length, r0, ph in tent_specs:
        t_rings = []
        steps = 8
        for i in range(steps + 1):
            u = i / float(steps)
            px = -0.48 - u * length
            py = oy + math.sin(u * 4.5 + ph) * (0.04 + 0.11 * u)
            pz = oz + math.cos(u * 3.8 + ph) * (0.03 + 0.08 * u)
            rr = max(0.004, r0 * (1.0 - 0.84 * u))
            loop = [(px, py + math.cos(k * math.tau / 6.0) * rr, pz + math.sin(k * math.tau / 6.0) * rr) for k in range(6)]
            t_rings.append(loop)
        _add_lofted_tube(b, "bone", t_rings, cap_start=True, cap_end=True)

    out_path = os.path.join(WRECKS_DIR, "wreck-tyranid.glb")
    return _finalize_sculpted(b, "wreck-tyranid", out_path, base_sz=768, emit_sz=512, smooth_deg=30.0)


BUILDERS = {
    "shattered-shards": build_shattered_shards,
    "wreck-imperial": build_wreck_imperial,
    "wreck-chaos": build_wreck_chaos,
    "wreck-aeldari": build_wreck_aeldari,
    "wreck-drukhari": build_wreck_drukhari,
    "wreck-ork": build_wreck_ork,
    "wreck-necron": build_wreck_necron,
    "wreck-tyranid": build_wreck_tyranid,
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="all", help="Comma-separated model IDs or 'all'")
    args = parser.parse_args(argv)

    targets = list(BUILDERS.keys()) if args.only == "all" else [x.strip() for x in args.only.split(",") if x.strip()]
    t0 = time.time()
    for mid in targets:
        if mid not in BUILDERS:
            raise SystemExit(f"Unknown model id: {mid}")
        BUILDERS[mid]()
    print(f"\n[SYS6] Done {len(targets)} models in {time.time() - t0:.1f}s -> previews in {PREVIEW_DIR}")


if __name__ == "__main__":
    main()
