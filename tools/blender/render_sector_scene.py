# -*- coding: utf-8 -*-
"""
Render AAA 4K orthographic Silence Reach sector map (with Meshy 3D worlds) and clean cosmic
backdrop (without models) directly in Blender 5.3 Cycles GPU from silence-reach-layout.json.

Usage:
  blender -b --factory-startup -P tools/blender/render_sector_scene.py
"""

import json
import math
import os
import random
import subprocess
import sys
import time

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from _wh_lib import MultiPartMeshBuilder, clear_scene, make_procedural_mat, setup_cycles_gpu
from _wh_models_extra import build_blackhole_maw_backdrop_object

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
LAYOUT_JSON = os.path.join(SCRIPT_DIR, "data", "silence-reach-layout.json")
GLB_DIR = os.path.join(REPO_ROOT, "assets", "sector", "models", "silence-reach")
OUT_MAPS_DIR = os.path.join(REPO_ROOT, "assets", "sector", "maps", "silence-reach")

SCENE_WEBP = os.path.join(OUT_MAPS_DIR, "silence-reach-scene.webp")
BACKDROP_WEBP = os.path.join(OUT_MAPS_DIR, "silence-reach-backdrop.webp")
BLEND_OUT = os.path.join(SCRIPT_DIR, "out", "silence-reach-sector.blend")

MASK_W = 1400
MASK_H = 840


def hex_to_rgb01(hx, fallback=(0.8, 0.7, 0.5)):
    s = str(hx or "").strip().lstrip("#")
    if len(s) != 6:
        return fallback
    return (int(s[0:2], 16) / 255.0, int(s[2:4], 16) / 255.0, int(s[4:6], 16) / 255.0)


def atlas_to_world(pos, z=0.0):
    x, y = float(pos[0]), float(pos[1])
    return Vector(((x - 1000.0) * 0.01, (600.0 - y) * 0.01, z))


def rasterize_poly_mask(poly, w=MASK_W, h=MASK_H, atlas_w=2000.0, atlas_h=1200.0, blur_sigma=16.0):
    """Vectorized point-in-polygon rasterization + separable Gaussian blur using numpy."""
    if not poly or len(poly) < 3:
        return np.zeros((h, w), dtype=np.float32)

    xs = (np.arange(w, dtype=np.float32) + 0.5) * (atlas_w / w)
    ys = (np.arange(h, dtype=np.float32) + 0.5) * (atlas_h / h)
    gx, gy = np.meshgrid(xs, ys)

    inside = np.zeros((h, w), dtype=bool)
    n = len(poly)
    for i in range(n):
        x1, y1 = float(poly[i][0]), float(poly[i][1])
        x2, y2 = float(poly[(i + 1) % n][0]), float(poly[(i + 1) % n][1])
        cond_y = (y1 > gy) != (y2 > gy)
        denom = (y2 - y1) if abs(y2 - y1) > 1e-6 else 1e-6
        x_int = (x2 - x1) * (gy - y1) / denom + x1
        inside ^= cond_y & (gx < x_int)

    mask = inside.astype(np.float32)
    if blur_sigma > 0.5:
        rad = int(math.ceil(blur_sigma * 2.5))
        kx = np.arange(-rad, rad + 1, dtype=np.float32)
        ker = np.exp(-(kx * kx) / (2.0 * blur_sigma * blur_sigma))
        ker /= ker.sum()
        pad_x = np.pad(mask, ((0, 0), (rad, rad)), mode="edge")
        tmp = np.apply_along_axis(lambda row: np.convolve(row, ker, mode="valid"), 1, pad_x)
        pad_y = np.pad(tmp, ((rad, rad), (0, 0)), mode="edge")
        mask = np.apply_along_axis(lambda col: np.convolve(col, ker, mode="valid"), 0, pad_y)
    return np.flipud(np.clip(mask, 0.0, 1.0))


def save_mask_image(name, mask_2d):
    h, w = mask_2d.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    rgba = np.zeros((h, w, 4), dtype=np.float32)
    rgba[:, :, 0] = mask_2d
    rgba[:, :, 1] = mask_2d
    rgba[:, :, 2] = mask_2d
    rgba[:, :, 3] = 1.0
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def _make_curve_mesh(
    col,
    name,
    points_3d,
    closed=False,
    width=0.010,
    color=(0.8, 0.65, 0.35),
    strength=0.6,
    dashed=False,
    dash_step=2,
    taper_alpha=False,
):
    """Build a crisp emissive 3D ribbon/polyline mesh strip with optional vertex fade."""
    if len(points_3d) < 2:
        return None
    bm = bmesh.new()
    col_layer = bm.loops.layers.color.new("VertFade") if taper_alpha else None
    segs = len(points_3d) if closed else len(points_3d) - 1
    up = Vector((0.0, 0.0, 1.0))

    def _emit_quad(a, b, side_a, side_b, f_a=1.0, f_b=1.0):
        v0 = bm.verts.new(a - side_a)
        v1 = bm.verts.new(a + side_a)
        v2 = bm.verts.new(b + side_b)
        v3 = bm.verts.new(b - side_b)
        face = bm.faces.new((v0, v1, v2, v3))
        if col_layer is not None:
            face.loops[0][col_layer] = (f_a, f_a, f_a, 1.0)
            face.loops[1][col_layer] = (f_a, f_a, f_a, 1.0)
            face.loops[2][col_layer] = (f_b, f_b, f_b, 1.0)
            face.loops[3][col_layer] = (f_b, f_b, f_b, 1.0)

    for i in range(segs):
        p0 = points_3d[i]
        p1 = points_3d[(i + 1) % len(points_3d)]
        d = p1 - p0
        d_xy = Vector((d.x, d.y, 0.0))
        seg_len = d.length
        if d_xy.length < 1e-6 or seg_len < 1e-6:
            continue
        t_start = i / max(1, segs)
        t_end = (i + 1) / max(1, segs)
        w0 = width * (0.28 + 1.05 * t_start) if taper_alpha else width
        w1 = width * (0.28 + 1.05 * t_end) if taper_alpha else width
        f_a = (t_start ** 1.6) if taper_alpha else 1.0
        f_b = (t_end ** 1.6) if taper_alpha else 1.0
        n_dir = d_xy.normalized()
        side0 = up.cross(n_dir) * (w0 * 0.5)
        side1 = up.cross(n_dir) * (w1 * 0.5)

        if not dashed:
            _emit_quad(p0, p1, side0, side1, f_a, f_b)
        else:
            unit_step = 0.22
            n_sub = max(1, int(round(seg_len / unit_step)))
            if n_sub == 1:
                if i % dash_step == 0:
                    _emit_quad(p0, p1, side0, side1, f_a, f_b)
            else:
                for k in range(n_sub):
                    t0 = k / n_sub
                    t1 = min(1.0, (k + 0.58) / n_sub)
                    _emit_quad(p0.lerp(p1, t0), p0.lerp(p1, t1), side0, side1, f_a, f_b)

    me = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)

    mat = bpy.data.materials.new(name + "_Mat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = (*color, 1.0)
    emit.inputs["Strength"].default_value = strength

    if taper_alpha:
        transp = nt.nodes.new("ShaderNodeBsdfTransparent")
        mix_sh = nt.nodes.new("ShaderNodeMixShader")
        attr = nt.nodes.new("ShaderNodeAttribute")
        attr.attribute_name = "VertFade"
        nt.links.new(attr.outputs["Fac"], mix_sh.inputs["Fac"])
        nt.links.new(transp.outputs["BSDF"], mix_sh.inputs[1])
        nt.links.new(emit.outputs["Emission"], mix_sh.inputs[2])
        nt.links.new(mix_sh.outputs["Shader"], out.inputs["Surface"])
    else:
        nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])

    ob.data.materials.append(mat)
    return ob


def build_space_plane_and_zones(layout, col_bg):
    """Create 20x12m isotropic volumetric deep-space backdrop with sweeping dust lanes and domain-warped nebulae."""
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.0, 0.0, -0.45))
    back_plane = bpy.context.active_object
    back_plane.name = "SpaceDeepBacking"
    back_plane.scale = (24.0, 15.0, 1.0)
    for c in list(back_plane.users_collection):
        c.objects.unlink(back_plane)
    col_bg.objects.link(back_plane)

    b_mat = bpy.data.materials.new("SpaceDeepBackingMat")
    b_mat.use_nodes = True
    b_nt = b_mat.node_tree
    b_nt.nodes.clear()
    b_out = b_nt.nodes.new("ShaderNodeOutputMaterial")
    b_emit = b_nt.nodes.new("ShaderNodeEmission")
    b_emit.inputs["Color"].default_value = (0.0008, 0.0014, 0.0040, 1.0)
    b_emit.inputs["Strength"].default_value = 1.0
    b_nt.links.new(b_emit.outputs["Emission"], b_out.inputs["Surface"])
    back_plane.data.materials.append(b_mat)

    # Apply exact 20x12m geometry scale so Object coords are 100% isotropic world meters
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.0, 0.0, -0.35))
    plane = bpy.context.active_object
    plane.name = "SpaceBackdropPlane"
    plane.scale = (20.0, 12.0, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for c in list(plane.users_collection):
        c.objects.unlink(plane)
    col_bg.objects.link(plane)

    mat = bpy.data.materials.new("SpaceBackdropMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")

    # 1. Isotropic rotated galactic dust coordinates (-24 deg diagonal sweep)
    map_band = nt.nodes.new("ShaderNodeMapping")
    map_band.inputs["Rotation"].default_value = (0.0, 0.0, math.radians(-24.0))
    map_band.inputs["Scale"].default_value = (1.0, 1.0, 1.0)
    nt.links.new(tc.outputs["Object"], map_band.inputs["Vector"])

    sep_band = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(map_band.outputs["Vector"], sep_band.inputs["Vector"])

    # Soft Gaussian band falloff across rotated Y axis: exp(- (y/3.6)^2 )
    div_y = nt.nodes.new("ShaderNodeMath")
    div_y.operation = "DIVIDE"
    div_y.inputs[1].default_value = 3.8
    nt.links.new(sep_band.outputs["Y"], div_y.inputs[0])

    sq_y = nt.nodes.new("ShaderNodeMath")
    sq_y.operation = "MULTIPLY"
    nt.links.new(div_y.outputs["Value"], sq_y.inputs[0])
    nt.links.new(div_y.outputs["Value"], sq_y.inputs[1])

    neg_y = nt.nodes.new("ShaderNodeMath")
    neg_y.operation = "MULTIPLY"
    neg_y.inputs[1].default_value = -1.0
    nt.links.new(sq_y.outputs["Value"], neg_y.inputs[0])

    band_env = nt.nodes.new("ShaderNodeMath")
    band_env.operation = "EXPONENT"
    nt.links.new(neg_y.outputs["Value"], band_env.inputs[0])

    # Domain warp in isotropic meters for cosmic dust clouds
    n_warp_mw = nt.nodes.new("ShaderNodeTexNoise")
    n_warp_mw.inputs["Scale"].default_value = 0.24
    n_warp_mw.inputs["Detail"].default_value = 4.0
    n_warp_mw.inputs["Roughness"].default_value = 0.58
    nt.links.new(map_band.outputs["Vector"], n_warp_mw.inputs["Vector"])

    mix_mw_vec = nt.nodes.new("ShaderNodeMix")
    mix_mw_vec.data_type = "VECTOR"
    mix_mw_vec.inputs["Factor"].default_value = 0.42
    nt.links.new(map_band.outputs["Vector"], mix_mw_vec.inputs[4])
    nt.links.new(n_warp_mw.outputs["Color"], mix_mw_vec.inputs[5])

    # Cool midnight-sapphire outer clouds + warm inner starlight
    n_cloud = nt.nodes.new("ShaderNodeTexNoise")
    n_cloud.inputs["Scale"].default_value = 0.34
    n_cloud.inputs["Detail"].default_value = 8.0
    n_cloud.inputs["Roughness"].default_value = 0.62
    n_cloud.inputs["Distortion"].default_value = 0.45
    nt.links.new(mix_mw_vec.outputs[1], n_cloud.inputs["Vector"])

    r_sky = nt.nodes.new("ShaderNodeValToRGB")
    r_sky.color_ramp.elements[0].position = 0.30
    r_sky.color_ramp.elements[0].color = (0.0010, 0.0018, 0.0048, 1.0)
    el_mid = r_sky.color_ramp.elements.new(0.58)
    el_mid.color = (0.0075, 0.0175, 0.0440, 1.0)
    r_sky.color_ramp.elements[2].position = 0.84
    r_sky.color_ramp.elements[2].color = (0.0200, 0.0280, 0.0460, 1.0)
    nt.links.new(n_cloud.outputs["Fac"], r_sky.inputs["Fac"])

    # Warm dusty-amber starlight concentrated along the central Milky Way axis
    m_warm = nt.nodes.new("ShaderNodeMath")
    m_warm.operation = "MULTIPLY"
    nt.links.new(band_env.outputs["Value"], m_warm.inputs[0])
    nt.links.new(n_cloud.outputs["Fac"], m_warm.inputs[1])

    m_warm_gain = nt.nodes.new("ShaderNodeMath")
    m_warm_gain.operation = "MULTIPLY"
    m_warm_gain.inputs[1].default_value = 0.72
    nt.links.new(m_warm.outputs["Value"], m_warm_gain.inputs[0])

    mix_warm = nt.nodes.new("ShaderNodeMix")
    mix_warm.data_type = "RGBA"
    mix_warm.blend_type = "ADD"
    mix_warm.inputs[7].default_value = (0.036, 0.024, 0.013, 1.0)
    nt.links.new(m_warm_gain.outputs["Value"], mix_warm.inputs[0])
    nt.links.new(r_sky.outputs["Color"], mix_warm.inputs[6])

    # Dark molecular dust absorption lanes (ridged dark pockets)
    n_dust_lane = nt.nodes.new("ShaderNodeTexNoise")
    n_dust_lane.inputs["Scale"].default_value = 0.48
    n_dust_lane.inputs["Detail"].default_value = 8.0
    n_dust_lane.inputs["Roughness"].default_value = 0.68
    n_dust_lane.inputs["Distortion"].default_value = 0.9
    nt.links.new(mix_mw_vec.outputs[1], n_dust_lane.inputs["Vector"])

    r_lane = nt.nodes.new("ShaderNodeValToRGB")
    r_lane.color_ramp.elements[0].position = 0.34
    r_lane.color_ramp.elements[0].color = (0.28, 0.28, 0.32, 1.0)
    r_lane.color_ramp.elements[1].position = 0.64
    r_lane.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(n_dust_lane.outputs["Fac"], r_lane.inputs["Fac"])

    mix_lane = nt.nodes.new("ShaderNodeMix")
    mix_lane.data_type = "RGBA"
    mix_lane.blend_type = "MULTIPLY"
    mix_lane.inputs[0].default_value = 0.78
    nt.links.new(mix_warm.outputs[2], mix_lane.inputs[6])
    nt.links.new(r_lane.outputs["Color"], mix_lane.inputs[7])
    cur_col = mix_lane.outputs[2]

    # Shared isotropic domain-warped UV displacement for organic polygon-free zones
    n_uv_warp = nt.nodes.new("ShaderNodeTexNoise")
    n_uv_warp.inputs["Scale"].default_value = 0.65
    n_uv_warp.inputs["Detail"].default_value = 5.0
    n_uv_warp.inputs["Roughness"].default_value = 0.62
    n_uv_warp.inputs["Distortion"].default_value = 0.5
    nt.links.new(tc.outputs["Object"], n_uv_warp.inputs["Vector"])

    sub_half = nt.nodes.new("ShaderNodeVectorMath")
    sub_half.operation = "SUBTRACT"
    sub_half.inputs[1].default_value = (0.5, 0.5, 0.5)
    nt.links.new(n_uv_warp.outputs["Color"], sub_half.inputs[0])

    scale_uv = nt.nodes.new("ShaderNodeVectorMath")
    scale_uv.operation = "MULTIPLY"
    scale_uv.inputs[1].default_value = (0.042, 0.070, 0.0)
    nt.links.new(sub_half.outputs["Vector"], scale_uv.inputs[0])

    warped_uv = nt.nodes.new("ShaderNodeVectorMath")
    warped_uv.operation = "ADD"
    nt.links.new(tc.outputs["UV"], warped_uv.inputs[0])
    nt.links.new(scale_uv.outputs["Vector"], warped_uv.inputs[1])

    # Isotropic fine wisps & ridged warp-lightning filaments
    n_neb = nt.nodes.new("ShaderNodeTexNoise")
    n_neb.inputs["Scale"].default_value = 0.85
    n_neb.inputs["Detail"].default_value = 9.0
    n_neb.inputs["Roughness"].default_value = 0.64
    n_neb.inputs["Distortion"].default_value = 1.45
    nt.links.new(tc.outputs["Object"], n_neb.inputs["Vector"])

    r_neb = nt.nodes.new("ShaderNodeValToRGB")
    r_neb.color_ramp.elements[0].position = 0.30
    r_neb.color_ramp.elements[0].color = (0.08, 0.08, 0.08, 1.0)
    r_neb.color_ramp.elements[1].position = 0.78
    r_neb.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(n_neb.outputs["Fac"], r_neb.inputs["Fac"])

    # High-contrast ridged veins for warpstorms
    n_ridge_src = nt.nodes.new("ShaderNodeTexNoise")
    n_ridge_src.inputs["Scale"].default_value = 1.15
    n_ridge_src.inputs["Detail"].default_value = 8.0
    n_ridge_src.inputs["Roughness"].default_value = 0.58
    n_ridge_src.inputs["Distortion"].default_value = 1.6
    nt.links.new(tc.outputs["Object"], n_ridge_src.inputs["Vector"])

    # Ridged transform: 1 - abs(fac*2 - 1), peaked at 0.5 -> sharp filament lines!
    r_vein = nt.nodes.new("ShaderNodeValToRGB")
    r_vein.color_ramp.elements[0].position = 0.38
    r_vein.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    el_pk = r_vein.color_ramp.elements.new(0.50)
    el_pk.color = (1.0, 1.0, 1.0, 1.0)
    r_vein.color_ramp.elements[2].position = 0.62
    r_vein.color_ramp.elements[2].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(n_ridge_src.outputs["Fac"], r_vein.inputs["Fac"])

    for idx, z in enumerate(layout.get("zones", [])):
        if z.get("gmOnly"):
            continue
        kind = z.get("kind", "nebula")
        blur_s = 22.0 if kind == "void" else (11.0 if kind == "hazard" else 18.0)
        mask = rasterize_poly_mask(
            z.get("poly", []),
            w=MASK_W, h=MASK_H,
            atlas_w=float(layout.get("width", 2000)),
            atlas_h=float(layout.get("height", 1200)),
            blur_sigma=blur_s,
        )
        img = save_mask_image(f"ZoneMask_{idx}", mask)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.extension = "CLIP"
        nt.links.new(warped_uv.outputs["Vector"], tex.inputs["Vector"])

        rgb = hex_to_rgb01(z.get("color", "#3aa4d8"))

        if kind == "void":
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.inputs[7].default_value = (0.0003, 0.0005, 0.0014, 1.0)
            fac = nt.nodes.new("ShaderNodeMath")
            fac.operation = "MULTIPLY"
            fac.inputs[1].default_value = 0.94
            nt.links.new(tex.outputs["Color"], fac.inputs[0])
            nt.links.new(fac.outputs["Value"], mix.inputs[0])
            nt.links.new(cur_col, mix.inputs[6])
            cur_col = mix.outputs[2]
        elif kind == "hazard":
            # Very subtle amber quarantine tint so the space underneath stays clean (double perimeter handles legibility)
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "ADD"
            mix.inputs[7].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
            fac = nt.nodes.new("ShaderNodeMath")
            fac.operation = "MULTIPLY"
            fac.inputs[1].default_value = 0.055
            nt.links.new(tex.outputs["Color"], fac.inputs[0])
            nt.links.new(fac.outputs["Value"], mix.inputs[0])
            nt.links.new(cur_col, mix.inputs[6])
            cur_col = mix.outputs[2]
        elif kind == "warpstorm":
            # Smoked dark absorption base + crisp crimson-violet lightning veins
            mix_abs = nt.nodes.new("ShaderNodeMix")
            mix_abs.data_type = "RGBA"
            mix_abs.blend_type = "MULTIPLY"
            mix_abs.inputs[7].default_value = (0.38, 0.24, 0.42, 1.0)
            fac_abs = nt.nodes.new("ShaderNodeMath")
            fac_abs.operation = "MULTIPLY"
            fac_abs.inputs[1].default_value = 0.65
            nt.links.new(tex.outputs["Color"], fac_abs.inputs[0])
            nt.links.new(fac_abs.outputs["Value"], mix_abs.inputs[0])
            nt.links.new(cur_col, mix_abs.inputs[6])

            # Soft glowing magenta cloud
            m_soft = nt.nodes.new("ShaderNodeMath")
            m_soft.operation = "MULTIPLY"
            nt.links.new(tex.outputs["Color"], m_soft.inputs[0])
            nt.links.new(r_neb.outputs["Color"], m_soft.inputs[1])

            m_sg = nt.nodes.new("ShaderNodeMath")
            m_sg.operation = "MULTIPLY"
            m_sg.inputs[1].default_value = 0.22
            nt.links.new(m_soft.outputs["Value"], m_sg.inputs[0])

            mix_glow = nt.nodes.new("ShaderNodeMix")
            mix_glow.data_type = "RGBA"
            mix_glow.blend_type = "ADD"
            mix_glow.inputs[7].default_value = (rgb[0] * 0.9, rgb[1] * 0.65, rgb[2] * 1.15, 1.0)
            nt.links.new(m_sg.outputs["Value"], mix_glow.inputs[0])
            nt.links.new(mix_abs.outputs[2], mix_glow.inputs[6])

            # Bright crimson-violet lightning veins
            m_vein = nt.nodes.new("ShaderNodeMath")
            m_vein.operation = "MULTIPLY"
            nt.links.new(tex.outputs["Color"], m_vein.inputs[0])
            nt.links.new(r_vein.outputs["Color"], m_vein.inputs[1])

            m_vg = nt.nodes.new("ShaderNodeMath")
            m_vg.operation = "MULTIPLY"
            m_vg.inputs[1].default_value = 0.46
            nt.links.new(m_vein.outputs["Value"], m_vg.inputs[0])

            mix_v = nt.nodes.new("ShaderNodeMix")
            mix_v.data_type = "RGBA"
            mix_v.blend_type = "ADD"
            mix_v.inputs[7].default_value = (min(1.0, rgb[0] * 1.4 + 0.25), min(1.0, rgb[1] * 0.8 + 0.10), min(1.0, rgb[2] * 1.3 + 0.20), 1.0)
            nt.links.new(m_vg.outputs["Value"], mix_v.inputs[0])
            nt.links.new(mix_glow.outputs[2], mix_v.inputs[6])
            cur_col = mix_v.outputs[2]
        else:
            # Ionized nebula / xenos cloud with bright wispy filaments + depth contrast
            gain = 0.22 if kind == "nebula" else 0.17
            m_mask = nt.nodes.new("ShaderNodeMath")
            m_mask.operation = "MULTIPLY"
            nt.links.new(tex.outputs["Color"], m_mask.inputs[0])
            nt.links.new(r_neb.outputs["Color"], m_mask.inputs[1])

            m_gain = nt.nodes.new("ShaderNodeMath")
            m_gain.operation = "MULTIPLY"
            m_gain.inputs[1].default_value = gain
            nt.links.new(m_mask.outputs["Value"], m_gain.inputs[0])

            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "ADD"
            mix.inputs[7].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
            nt.links.new(m_gain.outputs["Value"], mix.inputs[0])
            nt.links.new(cur_col, mix.inputs[6])

            # Subtle brighter filament veins inside ionized nebula
            m_rib = nt.nodes.new("ShaderNodeMath")
            m_rib.operation = "MULTIPLY"
            nt.links.new(tex.outputs["Color"], m_rib.inputs[0])
            nt.links.new(r_vein.outputs["Color"], m_rib.inputs[1])

            m_rg = nt.nodes.new("ShaderNodeMath")
            m_rg.operation = "MULTIPLY"
            m_rg.inputs[1].default_value = 0.14
            nt.links.new(m_rib.outputs["Value"], m_rg.inputs[0])

            mix_r = nt.nodes.new("ShaderNodeMix")
            mix_r.data_type = "RGBA"
            mix_r.blend_type = "ADD"
            mix_r.inputs[7].default_value = (min(1.0, rgb[0] * 1.25 + 0.15), min(1.0, rgb[1] * 1.25 + 0.18), min(1.0, rgb[2] * 1.25 + 0.22), 1.0)
            nt.links.new(m_rg.outputs["Value"], mix_r.inputs[0])
            nt.links.new(mix.outputs[2], mix_r.inputs[6])
            cur_col = mix_r.outputs[2]

    nt.links.new(cur_col, emit.inputs["Color"])
    plane.data.materials.append(mat)
    build_cartography_layers(layout, col_bg, None)
    return plane


def build_cartography_layers(layout, col_bg=None, col_models=None):
    """Build Imperial brass astrolabe with degree ticks, subsector borders, hazard double-rings, and layered glowing 3D warp routes."""
    if col_bg is not None:
        # Concentric brass astrolabe rings + outer double bezel
        for r_idx, (rad, w_r, str_r, is_dash) in enumerate((
            (3.20, 0.008, 0.36, False),
            (5.40, 0.007, 0.32, True),
            (7.55, 0.009, 0.42, False),
            (7.68, 0.006, 0.28, False),
        )):
            pts = [Vector((math.cos(math.tau * k / 128) * rad, math.sin(math.tau * k / 128) * rad, -0.18)) for k in range(128)]
            _make_curve_mesh(
                col_bg, f"AstroRing_{r_idx}", pts, closed=True,
                width=w_r, color=(0.82, 0.64, 0.34), strength=str_r,
                dashed=is_dash, dash_step=2,
            )

        # 72 Imperial astrolabe degree ticks (every 5 deg: minor / 15 deg: medium / 45 deg: major)
        for t_idx in range(72):
            ang = (t_idx / 72.0) * math.tau
            is_cardinal = (t_idx % 18 == 0)
            is_major = (t_idx % 9 == 0)
            is_med = (t_idx % 3 == 0)
            r0 = 7.40 if is_cardinal else (7.45 if is_major else (7.49 if is_med else 7.52))
            r1 = 7.82 if is_cardinal else (7.76 if is_major else (7.72 if is_med else 7.68))
            w_t = 0.011 if is_cardinal else (0.008 if is_major else 0.005)
            s_t = 0.58 if is_cardinal else (0.44 if is_major else 0.28)
            p0 = Vector((math.cos(ang) * r0, math.sin(ang) * r0, -0.175))
            p1 = Vector((math.cos(ang) * r1, math.sin(ang) * r1, -0.175))
            _make_curve_mesh(col_bg, f"AstroTick_{t_idx}", [p0, p1], closed=False, width=w_t, color=(0.86, 0.68, 0.36), strength=s_t)

        # Crosshair brass axes
        for ax_idx, (p0, p1) in enumerate((
            (Vector((-9.4, 0.0, -0.18)), Vector((9.4, 0.0, -0.18))),
            (Vector((0.0, -5.6, -0.18)), Vector((0.0, 5.6, -0.18))),
        )):
            _make_curve_mesh(col_bg, f"AstroAxis_{ax_idx}", [p0, p1], closed=False, width=0.006, color=(0.74, 0.58, 0.30), strength=0.26)

        # Subsector borders
        for sb_idx, sb in enumerate(layout.get("subsectors", [])):
            poly = sb.get("poly") or []
            if len(poly) < 3:
                continue
            rgb = hex_to_rgb01(sb.get("color", "#9c8a5a"))
            pts = [atlas_to_world(p, z=-0.14) for p in poly]
            _make_curve_mesh(
                col_bg, f"SubsectorBorder_{sb_idx}", pts, closed=True,
                width=0.010, color=rgb, strength=0.40, dashed=True, dash_step=2,
            )

        # Quarantine / hazard zone double perimeter (public only)
        for z_idx, z in enumerate(layout.get("zones", [])):
            if z.get("gmOnly") or z.get("kind") != "hazard":
                continue
            poly = z.get("poly") or []
            if len(poly) < 3:
                continue
            pts_outer = [atlas_to_world(p, z=-0.11) for p in poly]
            _make_curve_mesh(
                col_bg, f"QuarantineHalo_{z_idx}", pts_outer, closed=True,
                width=0.042, color=(0.98, 0.36, 0.16), strength=0.32, dashed=True, dash_step=2,
            )
            _make_curve_mesh(
                col_bg, f"QuarantineCore_{z_idx}", pts_outer, closed=True,
                width=0.014, color=(1.0, 0.56, 0.24), strength=1.25, dashed=True, dash_step=2,
            )

    if col_models is not None:
        # Layered glowing 3D arched Bezier warp routes (baked into silence-reach-scene.webp)
        route_styles = {
            "stable":    ((0.95, 0.76, 0.36), (0.90, 0.64, 0.22), 1.65, 0.45, 0.015, False),
            "perilous":  ((1.00, 0.48, 0.18), (0.92, 0.32, 0.12), 1.50, 0.42, 0.013, False),
            "uncharted": ((0.72, 0.46, 0.98), (0.58, 0.28, 0.90), 1.35, 0.38, 0.012, True),
        }
        for r_idx, rt in enumerate(layout.get("routes", [])):
            a2 = atlas_to_world(rt["aPos"], z=0.0)
            b2 = atlas_to_world(rt["bPos"], z=0.0)
            c2 = atlas_to_world((rt["cx"], rt["cy"]), z=0.0)
            kind = rt.get("kind", "stable")
            core_rgb, halo_rgb, core_str, halo_str, w_val, is_dash = route_styles.get(kind, route_styles["stable"])
            span = (b2 - a2).length
            arch_z = min(0.22, 0.04 + span * 0.025)
            segs = 30
            pts_core = []
            pts_halo = []
            for s in range(segs + 1):
                t = s / segs
                mt = 1.0 - t
                xy = (a2 * (mt * mt)) + (c2 * (2.0 * mt * t)) + (b2 * (t * t))
                z = -0.04 + arch_z * (4.0 * t * mt)
                pts_core.append(Vector((xy.x, xy.y, z)))
                pts_halo.append(Vector((xy.x, xy.y, z - 0.012)))
            _make_curve_mesh(
                col_models, f"WarpRouteHalo_{r_idx}", pts_halo, closed=False,
                width=w_val * 2.8, color=halo_rgb, strength=halo_str,
                dashed=is_dash, dash_step=2,
            )
            _make_curve_mesh(
                col_models, f"WarpRouteCore_{r_idx}", pts_core, closed=False,
                width=w_val, color=core_rgb, strength=core_str,
                dashed=is_dash, dash_step=2,
            )


def build_pinpoint_starfield(col_bg, layout, seed=40000):
    """Build a realistic astronomical starfield: galactic dust band, deep-field backdrop, open star clusters, and hero stars."""
    rng = random.Random(seed)
    bm = bmesh.new()
    col_layer = bm.loops.layers.color.new("Col")

    palette = [
        (0.84, 0.92, 1.00),  # blue-white O/B
        (0.98, 0.97, 0.94),  # pure white A/F
        (1.00, 0.88, 0.68),  # warm amber G
        (0.66, 0.82, 1.00),  # hot blue
        (1.00, 0.64, 0.44),  # K/M orange-red
    ]

    band_ang = math.radians(-24.0)
    ca, sa = math.cos(band_ang), math.sin(band_ang)

    def add_star(x, y, z, r, rgba):
        ret = bmesh.ops.create_icosphere(bm, subdivisions=0, radius=r)
        for v in ret["verts"]:
            v.co.x += x
            v.co.y += y
            v.co.z += z
            for f in v.link_faces:
                for loop in f.loops:
                    loop[col_layer] = rgba

    # 1. 4,200 fine stars concentrated along the -24 deg galactic dust lane
    for i in range(4200):
        u = rng.uniform(-11.2, 11.2)
        v = rng.gauss(0.0, 2.55)
        x = u * ca - v * sa
        y = u * sa + v * ca
        if abs(x) > 10.6 or abs(y) > 6.4:
            continue
        z = rng.uniform(-0.32, -0.11)
        r = 0.0022 + (rng.random() ** 2.6) * 0.0046
        tint = palette[i % len(palette)]
        bright = 0.25 + (rng.random() ** 1.7) * 0.85
        add_star(x, y, z, r, (min(1.0, tint[0] * bright), min(1.0, tint[1] * bright), min(1.0, tint[2] * bright), 1.0))

    # 2. 1,200 sparse deep-field background stars
    for i in range(1200):
        x = rng.uniform(-10.5, 10.5)
        y = rng.uniform(-6.3, 6.3)
        z = rng.uniform(-0.34, -0.18)
        r = 0.0020 + (rng.random() ** 2.8) * 0.0038
        tint = palette[(i + 2) % len(palette)]
        bright = 0.16 + rng.random() * 0.52
        add_star(x, y, z, r, (min(1.0, tint[0] * bright), min(1.0, tint[1] * bright), min(1.0, tint[2] * bright), 1.0))

    # 3. 14 open star clusters near public nebulae / galactic lane
    cluster_centers = []
    for z in layout.get("zones", []):
        if z.get("gmOnly") or z.get("kind") not in ("nebula", "warpstorm"):
            continue
        poly = z.get("poly") or []
        if poly:
            cx = sum(float(p[0]) for p in poly) / len(poly)
            cy = sum(float(p[1]) for p in poly) / len(poly)
            wp = atlas_to_world((cx, cy), z=-0.16)
            cluster_centers.append((wp.x, wp.y))
    while len(cluster_centers) < 14:
        u = rng.uniform(-8.5, 8.5)
        v = rng.gauss(0.0, 1.8)
        cluster_centers.append((u * ca - v * sa, u * sa + v * ca))

    for c_idx, (cx, cy) in enumerate(cluster_centers[:14]):
        cnt = rng.randint(25, 42)
        c_tint = palette[0 if c_idx % 2 == 0 else 2]
        for _ in range(cnt):
            ang = rng.uniform(0.0, math.tau)
            dist = abs(rng.gauss(0.0, 0.45))
            x = cx + math.cos(ang) * dist
            y = cy + math.sin(ang) * dist
            z = rng.uniform(-0.24, -0.10)
            r = 0.0026 + (rng.random() ** 2.0) * 0.0062
            bright = 0.42 + rng.random() * 0.78
            add_star(x, y, z, r, (min(1.0, c_tint[0] * bright), min(1.0, c_tint[1] * bright), min(1.0, c_tint[2] * bright), 1.0))

    # 4. 40 crisp hero navigation stars
    for i in range(40):
        x = rng.uniform(-9.8, 9.8)
        y = rng.uniform(-5.7, 5.7)
        z = rng.uniform(-0.20, -0.09)
        r = 0.010 + (rng.random() ** 1.5) * 0.0085
        tint = palette[i % len(palette)]
        bright = 0.95 + rng.random() * 0.35
        add_star(x, y, z, r, (min(1.0, tint[0] * bright), min(1.0, tint[1] * bright), min(1.0, tint[2] * bright), 1.0))

    me = bpy.data.meshes.new("StarFieldMesh")
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new("PinpointStarfield", me)
    col_bg.objects.link(ob)

    mat = bpy.data.materials.new("StarFieldMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 2.0
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Col"
    nt.links.new(attr.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    ob.data.materials.append(mat)
    return ob


def _load_glb_template(model_id, glb_cache):
    """Load and normalize a Meshy GLB template once into glb_cache (unlinked from scene)."""
    if model_id in glb_cache:
        return glb_cache[model_id]
    glb_path = os.path.join(GLB_DIR, f"{model_id}.glb")
    if not os.path.exists(glb_path):
        print(f"[WARN] Missing GLB: {glb_path}")
        return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    imported = [o for o in (set(bpy.data.objects) - before) if o.type == "MESH"]
    if not imported:
        return None
    for o in imported:
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for o in list(set(bpy.data.objects) - before):
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in imported:
        o.select_set(True)
    bpy.context.view_layer.objects.active = imported[0]
    if len(imported) > 1:
        bpy.ops.object.join()
    tpl = bpy.context.view_layer.objects.active
    for c in list(tpl.users_collection):
        c.objects.unlink(tpl)
    glb_cache[model_id] = tpl
    return tpl


def _build_limb_star_mat(name, rgb, is_key=False):
    """Emissive star photosphere with spectral limb darkening so gold/blue/orange/red stars stay vivid."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 5.6 if is_key else 4.6

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.42

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    core_rgb = (min(1.0, rgb[0] * 0.45 + 0.55), min(1.0, rgb[1] * 0.45 + 0.52), min(1.0, rgb[2] * 0.45 + 0.48), 1.0)
    limb_rgb = (rgb[0] * 0.92, rgb[1] * 0.78, rgb[2] * 0.72, 1.0)
    mix_col.inputs[6].default_value = core_rgb
    mix_col.inputs[7].default_value = limb_rgb
    nt.links.new(lw.outputs["Facing"], mix_col.inputs[0])
    nt.links.new(mix_col.outputs[2], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def _build_corona_halo_mat(name, rgb, alpha_gain=0.42):
    """Soft radial star corona falloff material using Transparent BSDF + LayerWeight^3."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = (min(1.0, rgb[0] * 1.1), min(1.0, rgb[1] * 1.1), min(1.0, rgb[2] * 1.1), 1.0)
    emit.inputs["Strength"].default_value = 1.9

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.55

    # Facing is 1 at grazing edge, 0 at center -> inverted facing = 1 - facing (1 at center, 0 at edge)
    inv_f = nt.nodes.new("ShaderNodeMath")
    inv_f.operation = "SUBTRACT"
    inv_f.inputs[0].default_value = 1.0
    nt.links.new(lw.outputs["Facing"], inv_f.inputs[1])

    pow_f = nt.nodes.new("ShaderNodeMath")
    pow_f.operation = "POWER"
    pow_f.use_clamp = True
    pow_f.inputs[1].default_value = 2.8
    nt.links.new(inv_f.outputs["Value"], pow_f.inputs[0])

    mul_a = nt.nodes.new("ShaderNodeMath")
    mul_a.operation = "MULTIPLY"
    mul_a.inputs[1].default_value = alpha_gain
    nt.links.new(pow_f.outputs["Value"], mul_a.inputs[0])

    mix_sh = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(mul_a.outputs["Value"], mix_sh.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix_sh.inputs[1])
    nt.links.new(emit.outputs["Emission"], mix_sh.inputs[2])
    nt.links.new(mix_sh.outputs["Shader"], out.inputs["Surface"])
    return mat


def add_star_beacon(col_bg, sys_spec, idx):
    """Place limb-tinted central star(s), translucent spectral coronae, and local point light."""
    pos2 = sys_spec["pos"]
    sys_key = sys_spec.get("key", "")
    is_bh = (sys_spec.get("starClass") == "blackHole" or sys_spec.get("model") == "blackhole-maw")
    is_key = bool(sys_spec.get("isKey"))
    stars = sys_spec.get("stars") or [{"starClass": sys_spec.get("starClass", "yellowDwarf"), "color": sys_spec.get("starColor", "#e9c46a")}]
    wpos = atlas_to_world(pos2, z=0.08)

    if is_bh:
        ld = bpy.data.lights.new(f"StarLight_{idx}", type="POINT")
        ld.energy = 24.0
        ld.color = (0.82, 0.42, 1.0)
        ld.shadow_soft_size = 0.25
        lo = bpy.data.objects.new(f"StarLight_{idx}", ld)
        lo.location = wpos + Vector((0.0, 0.0, 0.34))
        col_bg.objects.link(lo)
        return

    base_r = 0.145 if is_key else 0.115
    rgb0 = hex_to_rgb01(stars[0].get("color", sys_spec.get("starColor", "#e9c46a")))

    if sys_key != "shadow_gate":
        offsets = [Vector((-0.11, 0.045, 0.0)), Vector((0.11, -0.045, 0.0))] if len(stars) >= 2 else [Vector((0.0, 0.0, 0.0))]
        for si, off in enumerate(offsets):
            st_spec = stars[min(si, len(stars) - 1)]
            rgb = hex_to_rgb01(st_spec.get("color", sys_spec.get("starColor", "#e9c46a")))
            sr = base_r * (0.76 if len(stars) >= 2 else 1.0) * (0.85 if si == 1 else 1.0)

            # 1. Core photosphere
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=sr, location=wpos + off)
            st = bpy.context.active_object
            st.name = f"Star_{sys_key}_{si}"
            for c in list(st.users_collection):
                c.objects.unlink(st)
            col_bg.objects.link(st)
            st.data.materials.append(_build_limb_star_mat(f"StarMat_{idx}_{si}", rgb, is_key=is_key))

            # 2. Translucent outer spectral corona
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=sr * 2.25, location=wpos + off)
            halo = bpy.context.active_object
            halo.name = f"StarCorona_{sys_key}_{si}"
            for c in list(halo.users_collection):
                c.objects.unlink(halo)
            col_bg.objects.link(halo)
            halo.location.z -= 0.02
            halo.data.materials.append(_build_corona_halo_mat(f"StarCoronaMat_{idx}_{si}", rgb, alpha_gain=0.45 if is_key else 0.36))

    ld = bpy.data.lights.new(f"StarLight_{idx}", type="POINT")
    ld.energy = 52.0 if is_key else 40.0
    ld.color = rgb0
    ld.shadow_soft_size = 0.16
    lo = bpy.data.objects.new(f"StarLight_{idx}", ld)
    lo.location = wpos + Vector((0.0, 0.0, 0.22))
    col_bg.objects.link(lo)


def _compute_route_angles(sys_pos, routes):
    sx, sy = float(sys_pos[0]), float(sys_pos[1])
    angs = []
    for rt in routes:
        ax, ay = float(rt["aPos"][0]), float(rt["aPos"][1])
        bx, by = float(rt["bPos"][0]), float(rt["bPos"][1])
        cx, cy = float(rt["cx"]), float(rt["cy"])
        if math.hypot(sx - ax, sy - ay) < 1.5:
            angs.append(math.atan2(-(cy - sy), cx - sx))
        elif math.hypot(sx - bx, sy - by) < 1.5:
            angs.append(math.atan2(-(cy - sy), cx - sx))
    return sorted(a % math.tau for a in angs)


def _widest_clear_angle(route_angs, fallback_ang):
    if not route_angs:
        return fallback_ang
    if len(route_angs) == 1:
        return (route_angs[0] + math.pi) % math.tau
    best_mid = fallback_ang
    best_gap = -1.0
    n = len(route_angs)
    for i in range(n):
        a0 = route_angs[i]
        a1 = route_angs[(i + 1) % n]
        gap = (a1 - a0) % math.tau
        if gap > best_gap:
            best_gap = gap
            best_mid = (a0 + gap * 0.5) % math.tau
    return best_mid


def _is_near_route_angle(ang, route_angs, min_sep=0.34):
    a_mod = ang % math.tau
    for ra in route_angs:
        d = abs(a_mod - ra)
        d = min(d, math.tau - d)
        if d < min_sep:
            return True
    return False


def place_system_orrery(col_models, sys_spec, idx, glb_cache, routes):
    """Place a heroic 3D solar system with larger rim-lit Meshy worlds positioned away from warp lanes."""
    sys_key = sys_spec.get("key", "")
    model_id = sys_spec.get("model")
    wpos = atlas_to_world(sys_spec["pos"], z=0.08)
    star_rgb = hex_to_rgb01(sys_spec.get("starColor", "#e9c46a"))

    if model_id == "blackhole-maw":
        ob = build_blackhole_maw_backdrop_object(
            name=f"Core_{sys_key}",
            location=wpos,
            radius=0.44,
        )
        for c in list(ob.users_collection):
            c.objects.unlink(ob)
        col_models.objects.link(ob)
        ob.rotation_euler = (math.radians(-30.0), math.radians(8.0), math.radians(16.0))
    elif sys_key == "shadow_gate":
        # Haunting deep crimson-violet protostar core without garish solid ring
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.14, location=wpos)
        sg_core = bpy.context.active_object
        sg_core.name = f"Core_{sys_key}"
        for c in list(sg_core.users_collection):
            c.objects.unlink(sg_core)
        col_models.objects.link(sg_core)
        sg_core.data.materials.append(_build_limb_star_mat(f"ShadowCoreMat_{idx}", (0.86, 0.22, 0.42), is_key=False))

        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.32, location=wpos)
        sg_halo = bpy.context.active_object
        sg_halo.name = f"CoreHalo_{sys_key}"
        for c in list(sg_halo.users_collection):
            c.objects.unlink(sg_halo)
        col_models.objects.link(sg_halo)
        sg_halo.location.z -= 0.02
        sg_halo.data.materials.append(_build_corona_halo_mat(f"ShadowHaloMat_{idx}", (0.58, 0.14, 0.48), alpha_gain=0.34))

    bodies = (sys_spec.get("bodies") or [])[:4]
    ring_col = (
        star_rgb[0] * 0.45 + 0.50,
        star_rgb[1] * 0.45 + 0.42,
        star_rgb[2] * 0.45 + 0.26,
    )
    route_angs = _compute_route_angles(sys_spec["pos"], routes)
    clear_base = _widest_clear_angle(route_angs, (idx * 1.15) % math.tau)

    for k, body in enumerate(bodies):
        r_orb = 0.34 + k * 0.165
        is_dashed = body.get("bodyType") in ("station", "derelict")
        ring_pts = [
            Vector((wpos.x + math.cos(math.tau * s / 72) * r_orb, wpos.y + math.sin(math.tau * s / 72) * r_orb, 0.04))
            for s in range(72)
        ]
        _make_curve_mesh(
            col_models, f"OrbitRing_{sys_key}_{k}", ring_pts, closed=True,
            width=0.007 if body.get("isMain") else 0.005,
            color=ring_col,
            strength=0.68 if body.get("isMain") else 0.42,
            dashed=is_dashed, dash_step=2,
        )

        cand_ang = (clear_base + k * 2.15) % math.tau
        for step in range(10):
            if not _is_near_route_angle(cand_ang, route_angs, min_sep=0.34):
                break
            cand_ang = (cand_ang + 0.36) % math.tau
        ang = cand_ang

        # Luminous orbital wake arc trailing 48 deg behind the orbiting planet
        wake_span = math.radians(48.0)
        wake_segs = 12
        wake_pts = [
            Vector((
                wpos.x + math.cos(ang - wake_span * (1.0 - s / wake_segs)) * r_orb,
                wpos.y + math.sin(ang - wake_span * (1.0 - s / wake_segs)) * r_orb,
                0.045,
            ))
            for s in range(wake_segs + 1)
        ]
        _make_curve_mesh(
            col_models, f"OrbitWake_{sys_key}_{k}", wake_pts, closed=False,
            width=0.011 if body.get("isMain") else 0.008,
            color=(min(1.0, ring_col[0] * 1.15), min(1.0, ring_col[1] * 1.15), min(1.0, ring_col[2] * 1.15)),
            strength=1.15 if body.get("isMain") else 0.85,
            taper_alpha=True,
        )

        ox = wpos.x + math.cos(ang) * r_orb
        oy = wpos.y + math.sin(ang) * r_orb
        oz = 0.11
        bt = body.get("bodyType", "planet")
        b_rad = (
            0.295 if bt == "gasGiant"
            else 0.270 if body.get("isMain")
            else 0.225 if bt in ("station", "derelict", "warpGate")
            else 0.185
        )
        b_model = body.get("model")

        tpl = _load_glb_template(b_model, glb_cache) if b_model else None
        if tpl is not None:
            inst = tpl.copy()
            inst.data = tpl.data
            inst.name = f"Body_{sys_key}_{k}"
            inst.location = Vector((ox, oy, oz))
            inst.scale = (b_rad, b_rad, b_rad)
            inst.rotation_euler = (math.radians(-46.0), math.radians(8.0), math.radians(((idx + k) % 7 - 3) * 16.0))
            col_models.objects.link(inst)
        else:
            b = MultiPartMeshBuilder()
            m_proc = make_procedural_mat(
                f"ProcBody_{idx}_{k}",
                base_a=(0.24, 0.44, 0.66) if bt == "planet" else (0.72, 0.48, 0.30),
                base_b=(0.12, 0.20, 0.34),
                edge_col=(0.66, 0.80, 0.96),
                noise_scale=6.0, voronoi_scale=5.0, edge_strength=0.38, panel_mix=0.08,
                export_metallic=0.1, export_roughness=0.52, seed=float(idx * 17 + k),
            )
            b.bm_for("p", m_proc)
            b.add_icosphere("p", r=b_rad * 0.72, subdiv=2)
            ob = b.build_object(name=f"Body_{sys_key}_{k}", smooth_angle_deg=45.0)
            ob.location = Vector((ox, oy, oz))
            for c in list(ob.users_collection):
                c.objects.unlink(ob)
            col_models.objects.link(ob)


def setup_compositor_glare():
    """Add gentle Blender 5.3 Fog Glow + subtle star diffraction Streaks in compositor."""
    scene = bpy.context.scene
    scene.use_nodes = True
    try:
        ng = bpy.data.node_groups.new("SectorBloom", "CompositorNodeTree")
        scene.compositing_node_group = ng
        ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        rl = ng.nodes.new("CompositorNodeRLayers")

        glow = ng.nodes.new("CompositorNodeGlare")
        glow.inputs["Type"].default_value = "Fog Glow"
        glow.inputs["Quality"].default_value = "High"
        glow.inputs["Threshold"].default_value = 1.15
        glow.inputs["Smoothness"].default_value = 0.24
        glow.inputs["Strength"].default_value = 0.45
        glow.inputs["Size"].default_value = 0.68

        streaks = ng.nodes.new("CompositorNodeGlare")
        streaks.inputs["Type"].default_value = "Streaks"
        streaks.inputs["Quality"].default_value = "High"
        streaks.inputs["Threshold"].default_value = 2.8
        streaks.inputs["Strength"].default_value = 0.32
        streaks.inputs["Streaks"].default_value = 4
        streaks.inputs["Streaks Angle"].default_value = math.radians(15.0)
        streaks.inputs["Fade"].default_value = 0.84

        go = ng.nodes.new("NodeGroupOutput")
        ng.links.new(rl.outputs["Image"], glow.inputs["Image"])
        ng.links.new(glow.outputs["Image"], streaks.inputs["Image"])
        ng.links.new(streaks.outputs["Image"], go.inputs["Image"])
        return True
    except Exception as exc:
        print(f"[WARN] Compositor glare skipped ({exc}); using raw Cycles render")
        scene.use_nodes = False
        return False


def main():
    t0 = time.time()
    with open(LAYOUT_JSON, "r", encoding="utf-8") as f:
        layout = json.load(f)

    clear_scene()
    backend = setup_cycles_gpu(samples=128, denoiser=True)
    print(f"[RENDER] Cycles backend: {backend}")

    scene = bpy.context.scene
    scene.render.resolution_x = 4800
    scene.render.resolution_y = 2880
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        pass

    world = bpy.data.worlds.new("SilenceReachWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.0015, 0.003, 0.008, 1.0)
        bg.inputs["Strength"].default_value = 0.12

    col_bg = bpy.data.collections.new("SectorBackdrop")
    col_models = bpy.data.collections.new("SectorModels")
    scene.collection.children.link(col_bg)
    scene.collection.children.link(col_models)

    build_space_plane_and_zones(layout, col_bg)
    build_cartography_layers(layout, col_bg=None, col_models=col_models)
    build_pinpoint_starfield(col_bg, layout, seed=40000)

    glb_cache = {}
    routes = layout.get("routes", [])
    for idx, sys_spec in enumerate(layout.get("systems", [])):
        if not sys_spec.get("discovered", True):
            continue
        add_star_beacon(col_bg, sys_spec, idx)
        place_system_orrery(col_models, sys_spec, idx, glb_cache, routes)

    # Dramatic cosmic directional lights: warm key + strong cool sapphire rim + gentle lift
    def add_sun(name, rot_deg, energy, col):
        ld = bpy.data.lights.new(name, type="SUN")
        ld.energy = energy
        ld.color = col
        ld.angle = math.radians(3.5)
        lo = bpy.data.objects.new(name, ld)
        lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        col_bg.objects.link(lo)

    add_sun("SectorKeySun", (36, 20, -35), 2.4, (1.0, 0.94, 0.84))
    add_sun("SectorRimSun", (-44, -26, 138), 3.4, (0.44, 0.76, 1.0))
    add_sun("SectorFillSun", (18, -32, 22), 0.45, (0.70, 0.80, 1.0))

    cam_d = bpy.data.cameras.new("SectorOrthoCam")
    cam_d.type = "ORTHO"
    cam_d.ortho_scale = 20.0
    cam_d.sensor_fit = "HORIZONTAL"
    cam_d.clip_start = 0.1
    cam_d.clip_end = 50.0
    cam_o = bpy.data.objects.new("SectorOrthoCam", cam_d)
    cam_o.location = (0.0, 0.0, 10.0)
    cam_o.rotation_euler = (0.0, 0.0, 0.0)
    col_bg.objects.link(cam_o)
    scene.camera = cam_o

    setup_compositor_glare()

    os.makedirs(OUT_MAPS_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)

    tmp_scene_png = SCENE_WEBP + ".tmp.png"
    scene.render.filepath = tmp_scene_png
    bpy.ops.render.render(write_still=True)
    subprocess.run(
        ["magick", tmp_scene_png, "-quality", "92", SCENE_WEBP],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    if os.path.exists(tmp_scene_png):
        os.remove(tmp_scene_png)

    col_models.hide_render = True
    scene.render.resolution_x = 4000
    scene.render.resolution_y = 2400
    scene.cycles.samples = 64
    tmp_bg_png = BACKDROP_WEBP + ".tmp.png"
    scene.render.filepath = tmp_bg_png
    bpy.ops.render.render(write_still=True)
    subprocess.run(
        ["magick", tmp_bg_png, "-quality", "92", BACKDROP_WEBP],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    if os.path.exists(tmp_bg_png):
        os.remove(tmp_bg_png)

    print(
        f"[RENDER] Done in {time.time() - t0:.1f}s -> "
        f"scene={os.path.getsize(SCENE_WEBP)/1024:.0f}KB, backdrop={os.path.getsize(BACKDROP_WEBP)/1024:.0f}KB"
    )


if __name__ == "__main__":
    main()
