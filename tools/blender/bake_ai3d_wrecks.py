# -*- coding: utf-8 -*-
"""
AAA High-to-Low Normal Map + Curvature/AO/PBR + Emissive Baker for Hunyuan3D-2 Star System Assets.
Converts raw high-poly Hunyuan3D-2 meshes (~80k-150k tris) into lightweight (~3.5k-5.5k tris)
WebP-textured glTF 2.0 (.glb) assets with baked 1024px Tangent Normal Maps, Curvature/AO PBR Albedo,
Roughness/Metallic variation, and faction Emissive maps matching `silence-reach/cruiser-wreck.glb`.

Usage:
  blender -b --factory-startup -P tools/blender/bake_ai3d_wrecks.py -- --only all
"""

import argparse
import math
import os
import random
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
MODELS_DIR = os.path.join(REPO_ROOT, "assets", "sector", "models")
WRECKS_DIR = os.path.join(MODELS_DIR, "wrecks")
SR_DIR = os.path.join(MODELS_DIR, "silence-reach")
RAW_DIR = "C:/Users/shami/.gemini/antigravity/brain/cb5bd61b-9e41-45b4-a438-5eba45033bd4/scratch/sys6_ai3d"
PREVIEW_DIR = "C:/Users/shami/.gemini/antigravity/brain/cb5bd61b-9e41-45b4-a438-5eba45033bd4/scratch/sys6_model_previews"
STUDIO_HDRI = r"D:\models\assets\hdri\studio_small_09_2k.exr"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for col in (bpy.data.objects, bpy.data.meshes, bpy.data.materials,
                bpy.data.images, bpy.data.lights, bpy.data.cameras,
                bpy.data.node_groups):
        for item in list(col):
            try:
                col.remove(item, do_unlink=True)
            except Exception:
                pass


def setup_cycles_cuda(samples=16):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    backend = "CPU"
    for dt in ("CUDA", "OPTIX", "NONE"):
        try:
            prefs.compute_device_type = dt
            prefs.get_devices()
            found = False
            for dev in prefs.devices:
                if dev.type == dt:
                    dev.use = True
                    found = True
                else:
                    dev.use = False
            if found and dt != "NONE":
                scene.cycles.device = "GPU"
                backend = dt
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
    return backend


def count_tris(ob):
    deps = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(deps)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    ev.to_mesh_clear()
    return n


def set_white_color0(ob):
    while ob.data.color_attributes:
        ob.data.color_attributes.remove(ob.data.color_attributes[0])
    ca = ob.data.color_attributes.new(name="COLOR_0", type="BYTE_COLOR", domain="CORNER")
    ob.data.color_attributes.active_color = ca
    ob.data.color_attributes.active_color_index = 0
    arr = np.ones(len(ca.data) * 4, dtype=np.float32)
    ca.data.foreach_set("color", arr)


def import_raw_mesh(glb_path, name="HighMesh"):
    bpy.ops.import_scene.gltf(filepath=glb_path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    empties = [o for o in bpy.data.objects if o.type != "MESH"]
    for m in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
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
    ob.name = name

    # Center & normalize to unit sphere r = 1.0
    me = ob.data
    n = len(me.vertices)
    coords = np.empty(n * 3, dtype=np.float32)
    me.vertices.foreach_get("co", coords)
    pts = coords.reshape((-1, 3))
    bmin = pts.min(axis=0)
    bmax = pts.max(axis=0)
    pts -= (bmin + bmax) * 0.5
    max_r = float(np.sqrt((pts ** 2).sum(axis=1)).max())
    if max_r > 1e-6:
        pts /= max_r
    me.vertices.foreach_set("co", pts.ravel())
    me.update()
    ob.location = (0, 0, 0)
    ob.rotation_euler = (0, 0, 0)
    ob.scale = (1, 1, 1)

    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.shade_smooth()
    return ob


def make_faction_high_shader(profile):
    """
    Rich geometry-aware Cycles PBR material evaluated on the HIGH-POLY Hunyuan3D-2 sculpt:
    uses Ambient Occlusion (recesses/breaches/grooves), Pointiness (sharp ridges/spines/rivets),
    world-space height/radial masks, and layered 3D noise weathering.
    """
    mat = bpy.data.materials.new(name=f"HighMat_{profile['id']}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0  # Keep 0 during DIFFUSE COLOR bake!
    bsdf.inputs["Roughness"].default_value = 0.5
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep_xyz = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep_xyz.inputs["Vector"])

    # AO node for deep grooves, deck breaches, ribcages, craters
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = profile.get("ao_dist", 0.18)

    # Fine + macro 3D organic/metallic grime variation
    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = profile.get("noise_scale", 9.0)
    n_macro.inputs["Detail"].default_value = 8.0
    n_macro.inputs["Roughness"].default_value = 0.62
    nt.links.new(tc.outputs["Object"], n_macro.inputs["Vector"])

    n_fine = nt.nodes.new("ShaderNodeTexNoise")
    n_fine.inputs["Scale"].default_value = profile.get("fine_scale", 28.0)
    n_fine.inputs["Detail"].default_value = 6.0
    n_fine.inputs["Roughness"].default_value = 0.55
    nt.links.new(tc.outputs["Object"], n_fine.inputs["Vector"])

    # Base hull mix: base_dark <-> base_mid via macro noise
    mix_base = nt.nodes.new("ShaderNodeMix")
    mix_base.data_type = "RGBA"
    mix_base.inputs[6].default_value = (*profile["base_dark"], 1.0)
    mix_base.inputs[7].default_value = (*profile["base_mid"], 1.0)
    nt.links.new(n_macro.outputs["Fac"], mix_base.inputs[0])

    # Secondary accent zone (e.g. Aeldari jade sails at high |Z|, Drukhari burgundy mid-hull, Ork rust patches, Tyranid dark carapace dorsal)
    zone_mode = profile.get("zone_mode", "noise")
    mix_zone = nt.nodes.new("ShaderNodeMix")
    mix_zone.data_type = "RGBA"
    mix_zone.inputs[7].default_value = (*profile["accent_col"], 1.0)
    nt.links.new(mix_base.outputs[2], mix_zone.inputs[6])

    if zone_mode == "abs_z_sails":
        # High |Z| or outer extremities get jade-teal sail tint
        math_az = nt.nodes.new("ShaderNodeMath")
        math_az.operation = "ABSOLUTE"
        nt.links.new(sep_xyz.outputs["Z"], math_az.inputs[0])
        zr = nt.nodes.new("ShaderNodeValToRGB")
        zr.color_ramp.elements[0].position = 0.24
        zr.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        zr.color_ramp.elements[1].position = 0.42
        zr.color_ramp.elements[1].color = (0.88, 0.88, 0.88, 1.0)
        nt.links.new(math_az.outputs["Value"], zr.inputs["Fac"])
        nt.links.new(zr.outputs["Color"], mix_zone.inputs[0])
    elif zone_mode == "dorsal_z":
        zr = nt.nodes.new("ShaderNodeValToRGB")
        zr.color_ramp.elements[0].position = -0.08
        zr.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        zr.color_ramp.elements[1].position = 0.14
        zr.color_ramp.elements[1].color = (0.92, 0.92, 0.92, 1.0)
        nt.links.new(sep_xyz.outputs["Z"], zr.inputs["Fac"])
        nt.links.new(zr.outputs["Color"], mix_zone.inputs[0])
    elif zone_mode == "underside_z":
        zr = nt.nodes.new("ShaderNodeValToRGB")
        zr.color_ramp.elements[0].position = -0.35
        zr.color_ramp.elements[0].color = (0.85, 0.85, 0.85, 1.0)
        zr.color_ramp.elements[1].position = 0.08
        zr.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
        nt.links.new(sep_xyz.outputs["Z"], zr.inputs["Fac"])
        nt.links.new(zr.outputs["Color"], mix_zone.inputs[0])
    else:
        # Patchy battle-wear / rust / warpaint zones
        zr = nt.nodes.new("ShaderNodeValToRGB")
        zr.color_ramp.elements[0].position = 0.46
        zr.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        zr.color_ramp.elements[1].position = 0.68
        zr.color_ramp.elements[1].color = (0.82, 0.82, 0.82, 1.0)
        nt.links.new(n_macro.outputs["Fac"], zr.inputs["Fac"])
        nt.links.new(zr.outputs["Color"], mix_zone.inputs[0])

    # Edge wear / protruding spines / rivets via Pointiness!
    pt_ramp = nt.nodes.new("ShaderNodeValToRGB")
    pt_ramp.color_ramp.elements[0].position = profile.get("edge_lo", 0.505)
    pt_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    pt_ramp.color_ramp.elements[1].position = profile.get("edge_hi", 0.565)
    pt_ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(geom.outputs["Pointiness"], pt_ramp.inputs["Fac"])

    mix_edge = nt.nodes.new("ShaderNodeMix")
    mix_edge.data_type = "RGBA"
    mix_edge.inputs[7].default_value = (*profile["edge_col"], 1.0)
    nt.links.new(mix_zone.outputs[2], mix_edge.inputs[6])
    edge_mul = nt.nodes.new("ShaderNodeMath")
    edge_mul.operation = "MULTIPLY"
    edge_mul.inputs[1].default_value = profile.get("edge_str", 0.72)
    nt.links.new(pt_ramp.outputs["Color"], edge_mul.inputs[0])
    nt.links.new(edge_mul.outputs["Value"], mix_edge.inputs[0])

    # Deep cavity grime/soot via AO!
    cav_ramp = nt.nodes.new("ShaderNodeValToRGB")
    cav_ramp.color_ramp.elements[0].position = 0.25
    cav_ramp.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    cav_ramp.color_ramp.elements[1].position = 0.78
    cav_ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(ao.outputs["AO"], cav_ramp.inputs["Fac"])

    mix_cav = nt.nodes.new("ShaderNodeMix")
    mix_cav.data_type = "RGBA"
    mix_cav.inputs[7].default_value = (*profile["cavity_col"], 1.0)
    nt.links.new(mix_edge.outputs[2], mix_cav.inputs[6])
    cav_mul = nt.nodes.new("ShaderNodeMath")
    cav_mul.operation = "MULTIPLY"
    cav_mul.inputs[1].default_value = profile.get("cavity_str", 0.78)
    nt.links.new(cav_ramp.outputs["Color"], cav_mul.inputs[0])
    nt.links.new(cav_mul.outputs["Value"], mix_cav.inputs[0])

    # Micro surface grain
    mix_grain = nt.nodes.new("ShaderNodeMix")
    mix_grain.data_type = "RGBA"
    mix_grain.blend_type = "MULTIPLY"
    mix_grain.inputs[0].default_value = 0.22
    nt.links.new(mix_cav.outputs[2], mix_grain.inputs[6])
    grain_r = nt.nodes.new("ShaderNodeValToRGB")
    grain_r.color_ramp.elements[0].position = 0.20
    grain_r.color_ramp.elements[0].color = (0.68, 0.68, 0.68, 1.0)
    grain_r.color_ramp.elements[1].position = 0.85
    grain_r.color_ramp.elements[1].color = (1.08, 1.08, 1.08, 1.0)
    nt.links.new(n_fine.outputs["Fac"], grain_r.inputs["Fac"])
    nt.links.new(grain_r.outputs["Color"], mix_grain.inputs[7])
    nt.links.new(mix_grain.outputs[2], bsdf.inputs["Base Color"])

    # Emissive setup (crevice-driven Gauss veins / underside volcanic fissures / breach glow!)
    emit_col = profile.get("emit_col")
    emit_mode = profile.get("emit_mode", "none")
    if emit_col and emit_mode != "none":
        if emit_mode == "crevice_gauss":
            # Deep narrow crevices (low AO & concave pointiness) glow emerald Gauss!
            er = nt.nodes.new("ShaderNodeValToRGB")
            er.color_ramp.elements[0].position = 0.14
            er.color_ramp.elements[0].color = (*emit_col, 1.0)
            er.color_ramp.elements[1].position = 0.42
            er.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
            nt.links.new(ao.outputs["AO"], er.inputs["Fac"])
            nt.links.new(er.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = profile.get("emit_str", 1.55)
        elif emit_mode == "underside_fissures":
            # Glowing volcanic cracks ONLY in deep crevices on the sheared underside (Z < 0.02)!
            vor = nt.nodes.new("ShaderNodeTexVoronoi")
            vor.feature = "DISTANCE_TO_EDGE"
            vor.inputs["Scale"].default_value = 7.5
            vor.inputs["Randomness"].default_value = 0.88
            nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])

            vr = nt.nodes.new("ShaderNodeValToRGB")
            vr.color_ramp.elements[0].position = 0.0
            vr.color_ramp.elements[0].color = (1.0, 0.34, 0.04, 1.0)
            e1 = vr.color_ramp.elements.new(0.05)
            e1.color = (0.78, 0.11, 0.015, 1.0)
            vr.color_ramp.elements[2].position = 0.14
            vr.color_ramp.elements[2].color = (0.0, 0.0, 0.0, 1.0)
            nt.links.new(vor.outputs["Distance"], vr.inputs["Fac"])

            # Mask by underside Z < 0.02 + crevice depth
            zm = nt.nodes.new("ShaderNodeValToRGB")
            zm.color_ramp.elements[0].position = -0.32
            zm.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
            zm.color_ramp.elements[1].position = 0.04
            zm.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
            nt.links.new(sep_xyz.outputs["Z"], zm.inputs["Fac"])

            aom = nt.nodes.new("ShaderNodeValToRGB")
            aom.color_ramp.elements[0].position = 0.15
            aom.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
            aom.color_ramp.elements[1].position = 0.72
            aom.color_ramp.elements[1].color = (0.28, 0.28, 0.28, 1.0)
            nt.links.new(ao.outputs["AO"], aom.inputs["Fac"])

            m1 = nt.nodes.new("ShaderNodeMix")
            m1.data_type = "RGBA"
            m1.blend_type = "MULTIPLY"
            m1.inputs[0].default_value = 1.0
            nt.links.new(vr.outputs["Color"], m1.inputs[6])
            nt.links.new(zm.outputs["Color"], m1.inputs[7])

            m2 = nt.nodes.new("ShaderNodeMix")
            m2.data_type = "RGBA"
            m2.blend_type = "MULTIPLY"
            m2.inputs[0].default_value = 1.0
            nt.links.new(m1.outputs[2], m2.inputs[6])
            nt.links.new(aom.outputs["Color"], m2.inputs[7])

            nt.links.new(m2.outputs[2], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = profile.get("emit_str", 1.75)
        elif emit_mode == "breach_glow":
            # Deepest hull breaches glow faintly (dying reactor / darklight / spirit-stone)
            er = nt.nodes.new("ShaderNodeValToRGB")
            er.color_ramp.elements[0].position = 0.05
            er.color_ramp.elements[0].color = (*emit_col, 1.0)
            er.color_ramp.elements[1].position = 0.24
            er.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
            nt.links.new(ao.outputs["AO"], er.inputs["Fac"])
            nt.links.new(er.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = profile.get("emit_str", 1.25)

    return mat


def bake_high_to_low(raw_glb_path, profile, out_glb_path, target_tris=4600, tex_sz=1024, emit_sz=512, export_now=True):
    """Import Hunyuan3D-2 high-poly sculpt, decimate low-poly, bake Normal + Albedo/AO + Emit -> WebP GLB."""
    t0 = time.time()
    clear_scene()
    backend = setup_cycles_cuda(samples=16)

    high_ob = import_raw_mesh(raw_glb_path, name=f"{profile['id']}_high")
    high_tris = count_tris(high_ob)
    high_mat = make_faction_high_shader(profile)
    high_ob.data.materials.clear()
    high_ob.data.materials.append(high_mat)

    # Create clean game-ready low-poly clone
    low_ob = high_ob.copy()
    low_ob.data = high_ob.data.copy()
    low_ob.name = profile["id"].replace("-", "_")
    bpy.context.collection.objects.link(low_ob)

    bpy.ops.object.select_all(action="DESELECT")
    low_ob.select_set(True)
    bpy.context.view_layer.objects.active = low_ob
    if high_tris > target_tris:
        dec = low_ob.modifiers.new("LowDecimate", "DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = max(0.0004, min(1.0, float(target_tris) / float(high_tris)))
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)
    bpy.ops.object.shade_smooth()

    # Smart UV unwrap low-poly
    while low_ob.data.uv_layers:
        low_ob.data.uv_layers.remove(low_ob.data.uv_layers[0])
    low_ob.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Temporary bake target material on low_ob
    low_mat = bpy.data.materials.new(name=f"BakeTarget_{profile['id']}")
    low_mat.use_nodes = True
    low_ob.data.materials.clear()
    low_ob.data.materials.append(low_mat)
    lnt = low_mat.node_tree
    lnt.nodes.clear()
    lout = lnt.nodes.new("ShaderNodeOutputMaterial")
    lbsdf = lnt.nodes.new("ShaderNodeBsdfPrincipled")
    lnt.links.new(lbsdf.outputs["BSDF"], lout.inputs["Surface"])
    tex_node = lnt.nodes.new("ShaderNodeTexImage")
    lnt.nodes.active = tex_node

    def new_img(suffix, sz, cs="sRGB"):
        im = bpy.data.images.new(f"{profile['id']}_{suffix}", width=sz, height=sz, alpha=False)
        im.colorspace_settings.name = cs
        return im

    scene = bpy.context.scene
    scene.render.bake.target = "IMAGE_TEXTURES"
    scene.render.bake.margin = 6
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = 0.045
    scene.render.bake.max_ray_distance = 0.12
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = True

    def select_pair():
        bpy.ops.object.select_all(action="DESELECT")
        high_ob.select_set(True)
        low_ob.select_set(True)
        bpy.context.view_layer.objects.active = low_ob

    # 1. Bake Tangent-Space Normal Map from 100k sculpt -> 4.6k game mesh!
    t_n = time.time()
    norm_img = new_img("norm", tex_sz, "Non-Color")
    tex_node.image = norm_img
    scene.cycles.samples = 4
    scene.render.bake.normal_space = "TANGENT"
    select_pair()
    bpy.ops.object.bake(type="NORMAL")
    norm_img.pack()
    print(f"    [{profile['id']}] NORMAL ({tex_sz}): {time.time() - t_n:.2f}s", flush=True)

    # 2. Bake Curvature/Zone/Weathering Albedo from high_ob
    t_d = time.time()
    base_img = new_img("base", tex_sz, "sRGB")
    tex_node.image = base_img
    scene.cycles.samples = 12
    select_pair()
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"})
    print(f"    [{profile['id']}] DIFFUSE ({tex_sz}): {time.time() - t_d:.2f}s", flush=True)

    # 3. Bake High-Poly Ambient Occlusion & composite onto BaseColor + build Metallic/Roughness texture!
    t_a = time.time()
    ao_img = new_img("ao", tex_sz, "Non-Color")
    tex_node.image = ao_img
    scene.cycles.samples = 16
    select_pair()
    bpy.ops.object.bake(type="AO")
    print(f"    [{profile['id']}] AO ({tex_sz}): {time.time() - t_a:.2f}s", flush=True)

    b_arr = np.empty(tex_sz * tex_sz * 4, dtype=np.float32)
    a_arr = np.empty(tex_sz * tex_sz * 4, dtype=np.float32)
    base_img.pixels.foreach_get(b_arr)
    ao_img.pixels.foreach_get(a_arr)
    ao_v = np.clip(a_arr.reshape((-1, 4))[:, 0:1], 0.0, 1.0)
    b_rgba = b_arr.reshape((-1, 4))
    ao_mul = 0.42 + 0.58 * ao_v
    b_rgba[:, :3] = np.clip(b_rgba[:, :3] * ao_mul, 0.0, 1.0)
    base_img.pixels.foreach_set(b_rgba.ravel())
    base_img.pack()

    # Derive glTF Metallic-Roughness texture from AO: exposed worn armor smoother & metallic, deep cavities matte/sooty!
    mr_sz = 512
    ao_img.scale(mr_sz, mr_sz)
    mr_ao = np.empty(mr_sz * mr_sz * 4, dtype=np.float32)
    ao_img.pixels.foreach_get(mr_ao)
    ao_s = np.clip(mr_ao.reshape((-1, 4))[:, 0], 0.0, 1.0)
    mr_img = new_img("mr", mr_sz, "Non-Color")
    mr_rgba = np.ones((mr_sz * mr_sz, 4), dtype=np.float32)
    r_lo, r_hi = profile.get("rough_range", (0.36, 0.78))
    m_lo, m_hi = profile.get("metal_range", (0.20, 0.82))
    mr_rgba[:, 0] = ao_s                                  # R = AO
    mr_rgba[:, 1] = np.clip(r_hi - (r_hi - r_lo) * ao_s, 0.08, 0.96)  # G = Roughness
    mr_rgba[:, 2] = np.clip(m_lo + (m_hi - m_lo) * ao_s, 0.0, 0.96)   # B = Metallic
    mr_img.pixels.foreach_set(mr_rgba.ravel())
    mr_img.pack()
    bpy.data.images.remove(ao_img)

    # 4. Bake Emissive if enabled
    emit_img = None
    if profile.get("emit_col") and profile.get("emit_mode", "none") != "none":
        t_e = time.time()
        emit_img = new_img("emit", emit_sz, "sRGB")
        tex_node.image = emit_img
        scene.cycles.samples = 12
        select_pair()
        bpy.ops.object.bake(type="EMIT")
        emit_img.pack()
        print(f"    [{profile['id']}] EMIT ({emit_sz}): {time.time() - t_e:.2f}s", flush=True)

    # Remove high_ob now that all maps are baked
    bpy.data.objects.remove(high_ob, do_unlink=True)

    # Wire clean glTF 2.0 PBR material on low_ob (BaseColor + Normal + MetallicRoughness + Emissive!)
    lnt.nodes.clear()
    lout = lnt.nodes.new("ShaderNodeOutputMaterial")
    lbsdf = lnt.nodes.new("ShaderNodeBsdfPrincipled")
    lnt.links.new(lbsdf.outputs["BSDF"], lout.inputs["Surface"])

    tb = lnt.nodes.new("ShaderNodeTexImage")
    tb.image = base_img
    lnt.links.new(tb.outputs["Color"], lbsdf.inputs["Base Color"])

    tmr = lnt.nodes.new("ShaderNodeTexImage")
    tmr.image = mr_img
    sep_mr = lnt.nodes.new("ShaderNodeSeparateColor")
    lnt.links.new(tmr.outputs["Color"], sep_mr.inputs["Color"])
    lnt.links.new(sep_mr.outputs["Green"], lbsdf.inputs["Roughness"])
    lnt.links.new(sep_mr.outputs["Blue"], lbsdf.inputs["Metallic"])

    tn = lnt.nodes.new("ShaderNodeTexImage")
    tn.image = norm_img
    nmap = lnt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 1.0
    lnt.links.new(tn.outputs["Color"], nmap.inputs["Color"])
    lnt.links.new(nmap.outputs["Normal"], lbsdf.inputs["Normal"])

    if emit_img is not None:
        te = lnt.nodes.new("ShaderNodeTexImage")
        te.image = emit_img
        lnt.links.new(te.outputs["Color"], lbsdf.inputs["Emission Color"])
        lbsdf.inputs["Emission Strength"].default_value = float(profile.get("emit_export_str", 1.35))
    else:
        lbsdf.inputs["Emission Strength"].default_value = 0.0

    set_white_color0(low_ob)

    if export_now:
        export_webp_glb(low_ob, out_glb_path, quality=84)
        render_studio_preview(low_ob, os.path.join(PREVIEW_DIR, f"{profile['id']}.png"))
        tris = count_tris(low_ob)
        kb = os.path.getsize(out_glb_path) / 1024.0
        print(f"[AI3D] {profile['id']:18s} | {backend} | {high_tris:,} -> {tris:,} tris | {kb:6.1f} KB | {time.time()-t0:.1f}s", flush=True)
    return low_ob


def export_webp_glb(ob, glb_path, quality=84):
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


def render_studio_preview(ob, out_png_path, size=640, samples=40, cam_pos=(2.05, -2.15, 1.35)):
    """Render studio preview using real Poly Haven HDRI so metallic armor reflects realistically!"""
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

    world = bpy.data.worlds.new("StudioPreviewWorld")
    scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    wnt.nodes.clear()
    wout = wnt.nodes.new("ShaderNodeOutputWorld")
    mix_sh = wnt.nodes.new("ShaderNodeMixShader")
    lp = wnt.nodes.new("ShaderNodeLightPath")
    bg_cam = wnt.nodes.new("ShaderNodeBackground")
    bg_cam.inputs["Color"].default_value = (0.014, 0.020, 0.032, 1.0)
    bg_cam.inputs["Strength"].default_value = 1.0
    bg_env = wnt.nodes.new("ShaderNodeBackground")
    if os.path.exists(STUDIO_HDRI):
        env_tex = wnt.nodes.new("ShaderNodeTexEnvironment")
        env_tex.image = bpy.data.images.load(STUDIO_HDRI, check_existing=True)
        wnt.links.new(env_tex.outputs["Color"], bg_env.inputs["Color"])
        bg_env.inputs["Strength"].default_value = 0.95
    else:
        bg_env.inputs["Color"].default_value = (0.22, 0.26, 0.34, 1.0)
        bg_env.inputs["Strength"].default_value = 1.2
    wnt.links.new(lp.outputs["Is Camera Ray"], mix_sh.inputs["Fac"])
    wnt.links.new(bg_env.outputs["Background"], mix_sh.inputs[1])
    wnt.links.new(bg_cam.outputs["Background"], mix_sh.inputs[2])
    wnt.links.new(mix_sh.outputs["Shader"], wout.inputs["Surface"])

    def add_sun(name, rot_deg, energy, col):
        ld = bpy.data.lights.new(name, type="SUN")
        ld.energy = energy
        ld.color = col
        ld.angle = math.radians(4.0)
        lo = bpy.data.objects.new(name, ld)
        lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        bpy.context.collection.objects.link(lo)
        return lo

    lights = [
        add_sun("Key", (40, 18, -36), 3.4, (1.0, 0.94, 0.85)),
        add_sun("Rim", (-50, -22, 145), 2.2, (0.50, 0.76, 1.0)),
    ]

    cam_data = bpy.data.cameras.new("PrevCam")
    cam_data.lens = 48.0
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


# =============================================================================
# FACTION PBR PROFILES (matched to Warhammer 40k Battlefleet Gothic / Rogue Trader)
# =============================================================================

WRECK_PROFILES = {
    "wreck-aeldari": {
        "id": "wreck-aeldari",
        "raw": os.path.join(RAW_DIR, "raw_wreck_aeldari.glb"),
        "out": os.path.join(WRECKS_DIR, "wreck-aeldari.glb"),
        "tris": 4600,
        "base_dark": (0.34, 0.30, 0.23),
        "base_mid": (0.58, 0.53, 0.43),
        "accent_col": (0.14, 0.36, 0.34),   # Oxidized Aeldari jade-teal solar sails
        "edge_col": (0.82, 0.74, 0.54),     # Worn gilded wraithbone bevels
        "cavity_col": (0.06, 0.055, 0.05),  # Scorched blast breach cavities
        "zone_mode": "abs_z_sails",
        "edge_lo": 0.504, "edge_hi": 0.560, "edge_str": 0.68, "cavity_str": 0.84,
        "rough_range": (0.34, 0.72), "metal_range": (0.18, 0.56),
        "emit_col": (0.20, 0.88, 0.86), "emit_mode": "breach_glow", "emit_str": 1.15, "emit_export_str": 1.10,
    },
    "wreck-drukhari": {
        "id": "wreck-drukhari",
        "raw": os.path.join(RAW_DIR, "raw_wreck_drukhari.glb"),
        "out": os.path.join(WRECKS_DIR, "wreck-drukhari.glb"),
        "tris": 4800,
        "base_dark": (0.09, 0.09, 0.12),    # Obsidian-slate hull
        "base_mid": (0.20, 0.19, 0.24),
        "accent_col": (0.30, 0.11, 0.17),   # Bruised deep-burgundy kabal plating
        "edge_col": (0.68, 0.54, 0.36),     # Tarnished corroded bronze blade trims & spikes
        "cavity_col": (0.03, 0.025, 0.04),
        "zone_mode": "noise",
        "edge_lo": 0.503, "edge_hi": 0.555, "edge_str": 0.78, "cavity_str": 0.86,
        "rough_range": (0.28, 0.68), "metal_range": (0.42, 0.88),
        "emit_col": (0.88, 0.16, 0.54), "emit_mode": "breach_glow", "emit_str": 1.20, "emit_export_str": 1.15,
    },
    "wreck-ork": {
        "id": "wreck-ork",
        "raw": os.path.join(RAW_DIR, "raw_wreck_ork.glb"),
        "out": os.path.join(WRECKS_DIR, "wreck-ork.glb"),
        "tris": 4800,
        "base_dark": (0.12, 0.11, 0.10),    # Scorched dark riveted iron
        "base_mid": (0.26, 0.24, 0.21),
        "accent_col": (0.42, 0.17, 0.09),   # Rusted iron & faded Goff/Evil Sunz red war-plates
        "edge_col": (0.66, 0.60, 0.50),     # Chipped worn scrap metal teeth & rivet edges
        "cavity_col": (0.03, 0.025, 0.02),
        "zone_mode": "noise",
        "edge_lo": 0.504, "edge_hi": 0.558, "edge_str": 0.76, "cavity_str": 0.88,
        "rough_range": (0.42, 0.84), "metal_range": (0.36, 0.82),
        "emit_col": (1.0, 0.34, 0.05), "emit_mode": "breach_glow", "emit_str": 1.45, "emit_export_str": 1.35,
    },
    "wreck-necron": {
        "id": "wreck-necron",
        "raw": os.path.join(RAW_DIR, "raw_wreck_necron.glb"),
        "out": os.path.join(WRECKS_DIR, "wreck-necron.glb"),
        "tris": 4600,
        "base_dark": (0.08, 0.09, 0.095),   # Ancient Necrodermis obsidian metal
        "base_mid": (0.18, 0.19, 0.18),
        "accent_col": (0.34, 0.28, 0.17),   # Aged bronze ziggurat & crescent bands
        "edge_col": (0.62, 0.52, 0.32),     # Burnished antique bronze edges
        "cavity_col": (0.02, 0.06, 0.035),  # Dark emerald-tinted Gauss recesses
        "zone_mode": "dorsal_z",
        "edge_lo": 0.504, "edge_hi": 0.558, "edge_str": 0.78, "cavity_str": 0.82,
        "rough_range": (0.26, 0.64), "metal_range": (0.52, 0.92),
        "emit_col": (0.06, 0.94, 0.38), "emit_mode": "crevice_gauss", "emit_str": 1.75, "emit_export_str": 1.55,
    },
    "wreck-tyranid": {
        "id": "wreck-tyranid",
        "raw": os.path.join(RAW_DIR, "raw_wreck_tyranid.glb"),
        "out": os.path.join(WRECKS_DIR, "wreck-tyranid.glb"),
        "tris": 5000,
        "base_dark": (0.22, 0.14, 0.13),    # Desiccated fleshy carapace underside
        "base_mid": (0.38, 0.31, 0.24),     # Weathered chitin bone
        "accent_col": (0.20, 0.055, 0.065), # Dark crimson-obsidian dorsal armor shells
        "edge_col": (0.68, 0.58, 0.44),     # Ivory-bone tusks, ribs, dorsal chimney rims
        "cavity_col": (0.06, 0.02, 0.025),  # Ruptured thoracic hollow
        "zone_mode": "dorsal_z",
        "edge_lo": 0.502, "edge_hi": 0.552, "edge_str": 0.82, "cavity_str": 0.86,
        "rough_range": (0.44, 0.86), "metal_range": (0.04, 0.18),
        "emit_col": None, "emit_mode": "none",
    },
}


def build_shattered_shards_ai3d():
    """
    Build `shattered-shards.glb` by baking our Hunyuan3D-2 sculpted jagged planetary crust chunk
    (with 1024px Normal Map + Terraced Basalt Albedo + Volcanic Underside Fissures), then assembling
    28 varied, rotated, asymmetrically scaled continental tectonic slabs in an orbiting debris cloud
    strictly outside r = 0.64..1.00 around origin (0,0,0)!
    """
    t0 = time.time()
    prof = {
        "id": "shattered-shards",
        "base_dark": (0.045, 0.040, 0.042),
        "base_mid": (0.115, 0.105, 0.102),
        "accent_col": (0.04, 0.022, 0.020),
        "edge_col": (0.32, 0.27, 0.23),
        "cavity_col": (0.018, 0.012, 0.012),
        "zone_mode": "underside_z",
        "ao_dist": 0.22,
        "edge_lo": 0.504, "edge_hi": 0.562, "edge_str": 0.72, "cavity_str": 0.90,
        "rough_range": (0.68, 0.94), "metal_range": (0.05, 0.18),
        "emit_col": (1.0, 0.28, 0.04), "emit_mode": "underside_fissures", "emit_str": 2.05, "emit_export_str": 1.80,
    }
    raw_chunk = os.path.join(RAW_DIR, "raw_shattered_chunk.glb")
    # Bake ONE high-detail ~620-tri chunk with 1024px Normal Map + Albedo + Volcanic Underside Emissive
    hero_chunk = bake_high_to_low(raw_chunk, prof, "", target_tris=620, tex_sz=1024, emit_sz=512, export_now=False)

    # Also build a leaner ~160-tri medium-LOD copy sharing the EXACT SAME baked PBR material & UVs!
    med_chunk = hero_chunk.copy()
    med_chunk.data = hero_chunk.data.copy()
    med_chunk.name = "chunk_med"
    bpy.context.collection.objects.link(med_chunk)
    bpy.ops.object.select_all(action="DESELECT")
    med_chunk.select_set(True)
    bpy.context.view_layer.objects.active = med_chunk
    dec_m = med_chunk.modifiers.new("MedDec", "DECIMATE")
    dec_m.ratio = 0.32
    dec_m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dec_m.name)

    # Build a crisp ~75-tri small-splinter copy sharing the EXACT SAME baked PBR material & UVs!
    sml_chunk = hero_chunk.copy()
    sml_chunk.data = hero_chunk.data.copy()
    sml_chunk.name = "chunk_sml"
    bpy.context.collection.objects.link(sml_chunk)
    bpy.ops.object.select_all(action="DESELECT")
    sml_chunk.select_set(True)
    bpy.context.view_layer.objects.active = sml_chunk
    dec_s = sml_chunk.modifiers.new("SmlDec", "DECIMATE")
    dec_s.ratio = 0.15
    dec_s.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dec_s.name)

    rng = random.Random(4099)
    tilt_mat = Euler((math.radians(22.0), math.radians(-14.0), math.radians(16.0)), "XYZ").to_matrix().to_4x4()

    # Place 28 broken continental tectonic chunks around the planet:
    # Inner chunk underside (-Z in local chunk space) points INWARD toward planet origin so volcanic cracks face the planet!
    placements = [
        # 5 Hero Continental Slabs (massive dramatic Cadia-style tectonic chunks!)
        (hero_chunk, 18.0,  0.76,  0.04, (0.20, 0.16, 0.14), 0.15),
        (hero_chunk, 64.0,  0.80, -0.05, (0.16, 0.14, 0.12), 1.40),
        (hero_chunk, 192.0, 0.78, -0.04, (0.18, 0.15, 0.13), 2.80),
        (hero_chunk, -32.0, 0.77,  0.06, (0.15, 0.13, 0.11), 4.10),
        (hero_chunk, 132.0, 0.82,  0.05, (0.14, 0.12, 0.10), 5.20),
    ]
    # 11 Medium Broken Crust Slabs
    for k in range(11):
        deg = k * (360.0 / 11.0) + rng.uniform(-11.0, 11.0)
        rr = rng.uniform(0.75, 0.90)
        zz = rng.uniform(-0.12, 0.12)
        sc = rng.uniform(0.068, 0.105)
        placements.append((med_chunk, deg, rr, zz, (sc * rng.uniform(0.85, 1.25), sc * rng.uniform(0.80, 1.15), sc * rng.uniform(0.65, 1.05)), rng.uniform(0, math.tau)))
    # 16 Small Angular Basalt Splinters
    for k in range(16):
        deg = k * (360.0 / 16.0) + rng.uniform(-8.0, 8.0)
        rr = rng.uniform(0.72, 0.96)
        zz = rng.uniform(-0.15, 0.15)
        sc = rng.uniform(0.030, 0.055)
        placements.append((sml_chunk, deg, rr, zz, (sc * rng.uniform(0.8, 1.3), sc * rng.uniform(0.8, 1.2), sc * rng.uniform(0.7, 1.1)), rng.uniform(0, math.tau)))

    clones = []
    for idx, (src_ob, deg, rr, zz, sc3, spin_z) in enumerate(placements):
        ob = src_ob.copy()
        ob.data = src_ob.data.copy()
        ob.name = f"shard_{idx:02d}"
        bpy.context.collection.objects.link(ob)

        ang = math.radians(deg)
        c_loc = Vector((math.cos(ang) * rr, math.sin(ang) * rr, zz))
        rad_out = c_loc.normalized()
        # Orient local +Z along radial outward so jagged cratered crust faces OUT and glowing volcanic fissures face IN toward the planet!
        align_q = Vector((0.0, 0.0, 1.0)).rotation_difference(rad_out)
        spin_q = Euler((rng.uniform(-0.28, 0.28), rng.uniform(-0.28, 0.28), spin_z), "XYZ").to_quaternion()
        rot_m = (align_q @ spin_q).to_matrix().to_4x4()
        sc_m = Matrix.Diagonal((sc3[0], sc3[1], sc3[2], 1.0))
        tr_m = Matrix.Translation(c_loc)
        ob.matrix_world = tilt_mat @ tr_m @ rot_m @ sc_m
        clones.append(ob)

    # Delete template objects
    for tmp in (hero_chunk, med_chunk, sml_chunk):
        bpy.data.objects.remove(tmp, do_unlink=True)

    # Apply transforms and join into ONE draw-call, ONE-texture shattered-shards.glb!
    bpy.ops.object.select_all(action="DESELECT")
    for ob in clones:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = clones[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    ring_ob = bpy.context.view_layer.objects.active
    ring_ob.name = "shattered_shards"

    # Keep exact origin (0,0,0) and normalize outer radius <= 1.0 while verifying inner clearance >= 0.62!
    me = ring_ob.data
    n = len(me.vertices)
    coords = np.empty(n * 3, dtype=np.float32)
    me.vertices.foreach_get("co", coords)
    pts = coords.reshape((-1, 3))
    dists = np.sqrt((pts ** 2).sum(axis=1))
    max_r = float(dists.max())
    if max_r > 1e-6:
        pts /= max_r
    min_r = float(np.sqrt((pts ** 2).sum(axis=1)).min())
    # Guarantee strict clearance >= 0.615 around planet center for pixel-perfect 3D depth occlusion!
    if min_r < 0.615:
        radial = np.sqrt((pts ** 2).sum(axis=1, keepdims=True))
        dirs = pts / np.maximum(radial, 1e-6)
        radial_clamped = np.maximum(radial, 0.625)
        pts = dirs * radial_clamped
        max_r2 = float(np.sqrt((pts ** 2).sum(axis=1)).max())
        pts /= max_r2
        min_r = float(np.sqrt((pts ** 2).sum(axis=1)).min())
    me.vertices.foreach_set("co", pts.ravel())
    me.update()
    set_white_color0(ring_ob)

    out_path = os.path.join(MODELS_DIR, "shattered-shards.glb")
    export_webp_glb(ring_ob, out_path, quality=84)
    render_studio_preview(ring_ob, os.path.join(PREVIEW_DIR, "shattered-shards.png"), cam_pos=(2.0, -2.1, 1.35))
    tris = count_tris(ring_ob)
    kb = os.path.getsize(out_path) / 1024.0
    print(f"[AI3D] {'shattered-shards':18s} | tris={tris:,} | min_r={min_r:.3f} | {kb:6.1f} KB | {time.time()-t0:.1f}s", flush=True)


def render_existing_imperial_chaos_previews():
    """Re-render studio HDRI previews of wreck-imperial.glb and wreck-chaos.glb so metallic hulls display truly!"""
    for wid in ("wreck-imperial", "wreck-chaos"):
        clear_scene()
        setup_cycles_cuda(samples=36)
        p = os.path.join(WRECKS_DIR, f"{wid}.glb")
        bpy.ops.import_scene.gltf(filepath=p)
        ob = next((o for o in bpy.data.objects if o.type == "MESH"), None)
        if ob:
            render_studio_preview(ob, os.path.join(PREVIEW_DIR, f"{wid}.png"))
            print(f"[PREV] Re-rendered studio HDRI preview: {wid}.png", flush=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="all")
    args = parser.parse_args(argv)

    all_keys = ["shattered-shards", "wreck-aeldari", "wreck-drukhari", "wreck-ork", "wreck-necron", "wreck-tyranid", "previews-ic"]
    targets = all_keys if args.only == "all" else [x.strip() for x in args.only.split(",") if x.strip()]

    t0 = time.time()
    for k in targets:
        if k == "shattered-shards":
            build_shattered_shards_ai3d()
        elif k == "previews-ic":
            render_existing_imperial_chaos_previews()
        elif k in WRECK_PROFILES:
            p = WRECK_PROFILES[k]
            bake_high_to_low(p["raw"], p, p["out"], target_tris=p["tris"], tex_sz=1024, emit_sz=512, export_now=True)
        else:
            raise SystemExit(f"Unknown target: {k}")
    print(f"\n[AI3D] Finished {len(targets)} targets in {time.time() - t0:.1f}s!", flush=True)


if __name__ == "__main__":
    main()
