# -*- coding: utf-8 -*-
"""
AAA Orbital Structures, Gates, Derelicts, Asteroid Cluster & Crisp Fleet Wrecks
for Warhammer DBC Star System 3D Orrery (Blender 5.3.0).

Zero blobby AI clay, zero black vertex-color bugs:
  - 9 Lossless 2K Meshy-7 Warhammer 40k hero models (preserving original 2K painted
    BaseColor / Normal / MetallicRoughness / Emissive textures & Col attribute intact)
  - 5 Bespoke 10/10 Meshy-7 kitbash + seamless hard-surface CAD + 2K Poly Haven PBR models:
      * station-mechanicus: seamless 20-tooth beveled Martian iron Cogwheel Ring + 2K Meshy Cathedral hub
      * derelict-fort:      sheared 2K Meshy Ramilies Star Fort + drifting wing + dark rusted girders
      * derelict-hulk:      true 2K Meshy Space Hulk (outpost-asteroid + cruiser-wreck + ship-raider fused!)
      * derelict-xenos:     sheared 2K Meshy Obsidian/Cyan Xenos Cruiser with severed wing
      * field-asteroids:    18 craggy ridged-Voronoi volcanic basalt & iron-ore asteroids (2K Poly Haven dark_rock)
  - 2 Fixed crisp fleet wrecks (wreck-imperial, wreck-chaos) with intact Meshy-7 silhouettes!

Run:
  blender -b --factory-startup -P tools/blender/build_aaa_orbital_models.py -- --only all
"""

import math
import os
import random
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bake_ai3d_wrecks as base

REPO_ROOT = base.REPO_ROOT
MODELS_DIR = os.path.join(REPO_ROOT, "assets", "sector", "models")
SR_DIR = os.path.join(MODELS_DIR, "silence-reach")
WW_DIR = os.path.join(MODELS_DIR, "webway")
WRECKS_DIR = os.path.join(MODELS_DIR, "wrecks")
TEX_ROOT = r"D:\models\assets\textures"
PREVIEW_DIR = r"C:\Users\shami\.gemini\antigravity\brain\cb5bd61b-9e41-45b4-a438-5eba45033bd4\scratch\v0839_aaa_previews"


# ---------------------------------------------------------------------------
# Safe Vertex-Color & Material Helpers (NEVER break Meshy ShaderNodeVertexColor!)
# ---------------------------------------------------------------------------

def ensure_white_vcol_safe(ob):
    """
    Guarantee pure-white (1,1,1,1) active vertex color attribute while keeping
    existing Blender/Meshy ShaderNodeVertexColor links 100% intact!
    (Deleting 'Col' and renaming to 'COLOR_0' broke Blender's imported 'Col' link -> black!)
    """
    me = ob.data
    target_name = None
    if me.color_attributes:
        target_name = me.color_attributes[0].name
        # Remove duplicates if any, keep primary attribute name
        while len(me.color_attributes) > 1:
            me.color_attributes.remove(me.color_attributes[-1])
        ca = me.color_attributes[0]
    else:
        target_name = "Col"
        ca = me.color_attributes.new(name=target_name, type="BYTE_COLOR", domain="CORNER")

    me.color_attributes.active_color = ca
    me.color_attributes.active_color_index = 0
    arr = np.ones(len(ca.data) * 4, dtype=np.float32)
    ca.data.foreach_set("color", arr)

    # Ensure every material's VertexColor / Attribute node references `target_name` (or unlinks dead names)
    for mat in me.materials:
        if not mat or not mat.node_tree:
            continue
        for nd in mat.node_tree.nodes:
            if nd.type == "VERTEX_COLOR":
                nd.layer_name = target_name
            elif nd.type == "ATTRIBUTE" and nd.attribute_name in ("Col", "Color", "COLOR_0"):
                nd.attribute_name = target_name


def import_glb_parts(glb_path, name_prefix="part"):
    """Import a .glb preserving all 2K materials & UVs, clear parent empties, apply transforms."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    created = list(set(bpy.data.objects) - before)
    meshes = [o for o in created if o.type == "MESH"]
    empties = [o for o in created if o.type != "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh in {glb_path}")

    for idx, m in enumerate(meshes):
        bpy.ops.object.select_all(action="DESELECT")
        m.select_set(True)
        bpy.context.view_layer.objects.active = m
        bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        m.name = f"{name_prefix}_{idx}"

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
    ob.name = name_prefix
    return ob


def gentle_uv_safe_decimate(ob, ratio):
    """Reduce triangle count gently while preserving UV seams and sharp gothic silhouettes."""
    if ratio >= 0.99:
        return
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    dec = ob.modifiers.new("GentleDec", "DECIMATE")
    dec.decimate_type = "COLLAPSE"
    dec.ratio = max(0.18, min(1.0, float(ratio)))
    dec.delimit = {"UV", "SEAM"}
    bpy.ops.object.modifier_apply(modifier=dec.name)


def normalize_object_bounds(ob, orient="keep", scale_to=1.0):
    """Center mesh at origin, optionally orient canonically, and scale bounding sphere to `scale_to`."""
    me = ob.data
    n = len(me.vertices)
    if n == 0:
        return
    coords = np.empty(n * 3, dtype=np.float32)
    me.vertices.foreach_get("co", coords)
    pts = coords.reshape((-1, 3))
    pts -= (pts.min(axis=0) + pts.max(axis=0)) * 0.5

    if orient == "gate_ring":
        cov = np.cov(pts.T)
        evals, evecs = np.linalg.eigh(cov)
        ax_thin = evecs[:, 0].astype(np.float64)
        ax_thin /= max(np.linalg.norm(ax_thin), 1e-8)
        up_ref = np.array([0.0, 0.0, 1.0], dtype=np.float64)
        ax_h = up_ref - np.dot(up_ref, ax_thin) * ax_thin
        if np.linalg.norm(ax_h) < 0.2:
            ax_h = evecs[:, 1].astype(np.float64)
        ax_h /= max(np.linalg.norm(ax_h), 1e-8)
        if ax_h[2] < 0:
            ax_h = -ax_h
        ax_w = np.cross(ax_thin, ax_h)
        ax_w /= max(np.linalg.norm(ax_w), 1e-8)
        R = np.column_stack([ax_w, ax_thin, ax_h])
        if np.linalg.det(R) < 0:
            R[:, 0] = -R[:, 0]
        pts = (pts @ R).astype(np.float32)
    elif orient == "vessel":
        cov = np.cov(pts.T)
        evals, evecs = np.linalg.eigh(cov)
        order = np.argsort(evals)[::-1]
        R = evecs[:, order]
        if np.linalg.det(R) < 0:
            R[:, 2] = -R[:, 2]
        if R[2, 2] < 0:
            R[:, 1] = -R[:, 1]
            R[:, 2] = -R[:, 2]
        pts = (pts @ R).astype(np.float32)

    pts -= (pts.min(axis=0) + pts.max(axis=0)) * 0.5
    max_r = float(np.sqrt((pts ** 2).sum(axis=1)).max())
    if max_r > 1e-6:
        pts *= (scale_to / max_r)
    me.vertices.foreach_set("co", pts.ravel())
    me.update()
    ob.location = (0, 0, 0)
    ob.rotation_euler = (0, 0, 0)
    ob.scale = (1, 1, 1)


def normalize_group_objects(objs, scale_to=1.0):
    """Apply transforms across all objects, center & normalize combined bounding sphere together."""
    all_pts = []
    for ob in objs:
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        n = len(ob.data.vertices)
        if n == 0:
            continue
        c = np.empty(n * 3, dtype=np.float32)
        ob.data.vertices.foreach_get("co", c)
        all_pts.append(c.reshape((-1, 3)))
    if not all_pts:
        return
    cat = np.concatenate(all_pts, axis=0)
    center = (cat.min(axis=0) + cat.max(axis=0)) * 0.5
    shifted = cat - center
    max_r = float(np.sqrt((shifted ** 2).sum(axis=1)).max())
    inv = (scale_to / max_r) if max_r > 1e-6 else 1.0
    for ob in objs:
        n = len(ob.data.vertices)
        if n == 0:
            continue
        c = np.empty(n * 3, dtype=np.float32)
        ob.data.vertices.foreach_get("co", c)
        pts = (c.reshape((-1, 3)) - center) * inv
        ob.data.vertices.foreach_set("co", pts.ravel())
        ob.data.update()


def join_and_clean(objs, name):
    # Ensure every object has a matching 'Col' white vertex color BEFORE joining so none default to black!
    for ob in objs:
        ensure_white_vcol_safe(ob)
        # Standardize attribute name to 'Col' on all parts before join so they merge seamlessly
        me = ob.data
        if me.color_attributes and me.color_attributes[0].name != "Col":
            me.color_attributes[0].name = "Col"
            for mat in me.materials:
                if not mat or not mat.node_tree:
                    continue
                for nd in mat.node_tree.nodes:
                    if nd.type == "VERTEX_COLOR":
                        nd.layer_name = "Col"
                    elif nd.type == "ATTRIBUTE" and nd.attribute_name in ("Color", "COLOR_0"):
                        nd.attribute_name = "Col"

    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ensure_white_vcol_safe(ob)
    return ob


def transform_packed_images(ob, mode="none"):
    """Apply crisp color/emissive pixel transforms on packed Meshy-7 images without re-baking."""
    if mode == "none":
        return
    touched = set()
    for mat in ob.data.materials:
        if not mat or not mat.node_tree:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue

        emit_imgs = set()
        em_in = bsdf.inputs.get("Emission Color")
        if em_in and em_in.is_linked:
            n = em_in.links[0].from_node
            if n.type == "TEX_IMAGE" and n.image:
                emit_imgs.add(n.image)

        base_imgs = set()
        bc_in = bsdf.inputs.get("Base Color")
        if bc_in and bc_in.is_linked:
            stack = [bc_in.links[0].from_node]
            seen = set()
            while stack:
                nd = stack.pop()
                if nd in seen:
                    continue
                seen.add(nd)
                if nd.type == "TEX_IMAGE" and nd.image and "occlusion" not in nd.image.name.lower():
                    base_imgs.add(nd.image)
                for inp in nd.inputs:
                    if inp.is_linked:
                        stack.append(inp.links[0].from_node)

        def edit_img(im, fn):
            if not im or im in touched:
                return
            touched.add(im)
            w, h = im.size[0], im.size[1]
            if w <= 0 or h <= 0:
                return
            px = np.empty(w * h * 4, dtype=np.float32)
            im.pixels.foreach_get(px)
            arr = px.reshape((-1, 4))
            fn(arr)
            im.pixels.foreach_set(np.clip(arr, 0.0, 1.0).ravel())
            im.pack()

        if mode == "archeotech_cyan":
            def _to_cyan(arr):
                r, g, b = arr[:, 0], arr[:, 1], arr[:, 2]
                mag = np.clip((np.minimum(r, b) - g * 0.72) * 3.2, 0.0, 1.0)
                lum = 0.35 * r + 0.25 * g + 0.40 * b
                arr[:, 0] = r * (1.0 - mag) + (lum * 0.26) * mag
                arr[:, 1] = g * (1.0 - mag) + np.clip(lum * 1.18, 0.0, 1.0) * mag
                arr[:, 2] = b * (1.0 - mag) + np.clip(lum * 1.38, 0.0, 1.0) * mag

            for im in base_imgs | emit_imgs:
                edit_img(im, _to_cyan)
            bsdf.inputs["Emission Strength"].default_value = max(
                float(bsdf.inputs["Emission Strength"].default_value or 0.0), 1.65
            )

        elif mode == "chaos_crimson":
            def _to_crimson(arr):
                r, g, b = arr[:, 0], arr[:, 1], arr[:, 2]
                vio = np.clip((b - g * 0.75) * 2.8, 0.0, 1.0)
                lum = np.maximum(r, b)
                arr[:, 0] = r * (1.0 - vio) + np.clip(lum * 1.35, 0.0, 1.0) * vio
                arr[:, 1] = g * (1.0 - vio) + (lum * 0.16) * vio
                arr[:, 2] = b * (1.0 - vio) + (lum * 0.14) * vio

            for im in emit_imgs:
                edit_img(im, _to_crimson)
            for im in base_imgs:
                def _darken_crimson(arr):
                    _to_crimson(arr)
                    arr[:, :3] *= np.array([1.02, 0.90, 0.88], dtype=np.float32)
                edit_img(im, _darken_crimson)
            bsdf.inputs["Emission Strength"].default_value = max(
                float(bsdf.inputs["Emission Strength"].default_value or 0.0), 1.75
            )

        elif mode == "mechanicus_mars":
            def _to_mars(arr):
                arr[:, 0] = np.clip(arr[:, 0] * 0.88 + 0.055, 0.0, 1.0)
                arr[:, 1] = np.clip(arr[:, 1] * 0.56 + 0.015, 0.0, 1.0)
                arr[:, 2] = np.clip(arr[:, 2] * 0.46 + 0.010, 0.0, 1.0)
            for im in base_imgs:
                edit_img(im, _to_mars)

        elif mode == "charred_soot":
            def _scorch(arr):
                arr[:, :3] = np.power(np.clip(arr[:, :3], 0.0, 1.0), 1.12) * 0.88
            for im in base_imgs:
                edit_img(im, _scorch)


# ---------------------------------------------------------------------------
# Real 2K Poly Haven PBR Material Loader
# ---------------------------------------------------------------------------

def _find_tex_file(pack_name, token):
    d = os.path.join(TEX_ROOT, pack_name)
    if not os.path.isdir(d):
        return None
    for fn in sorted(os.listdir(d)):
        if token.lower() in fn.lower() and fn.lower().endswith((".jpg", ".png")):
            return os.path.join(d, fn)
    return None


def make_polyhaven_pbr_mat(
    mat_name,
    pack_name,
    tint=(1.0, 1.0, 1.0),
    uv_scale=2.0,
    rough_min=0.55,
    rough_max=0.92,
    metallic_val=0.72,
    normal_str=1.25,
    resize_to=1024,
):
    mat = bpy.data.materials.new(name=mat_name)
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    diff_p = _find_tex_file(pack_name, "diff")
    norm_p = _find_tex_file(pack_name, "nor_gl")
    rough_p = _find_tex_file(pack_name, "rough")
    metal_p = _find_tex_file(pack_name, "metal")

    def load_resized_img(path, suffix, colorspace="sRGB", tint_rgb=None):
        im = bpy.data.images.load(path, check_existing=False)
        im.name = f"{mat_name}_{suffix}"
        if resize_to and (im.size[0] > resize_to or im.size[1] > resize_to):
            im.scale(resize_to, resize_to)
        if tint_rgb is not None and tint_rgb != (1.0, 1.0, 1.0):
            w, h = im.size[0], im.size[1]
            px = np.empty(w * h * 4, dtype=np.float32)
            im.pixels.foreach_get(px)
            arr = px.reshape((-1, 4))
            arr[:, 0] = np.clip(arr[:, 0] * tint_rgb[0], 0.0, 1.0)
            arr[:, 1] = np.clip(arr[:, 1] * tint_rgb[1], 0.0, 1.0)
            arr[:, 2] = np.clip(arr[:, 2] * tint_rgb[2], 0.0, 1.0)
            im.pixels.foreach_set(arr.ravel())
        im.colorspace_settings.name = colorspace
        im.pack()
        return im

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    if diff_p:
        diff_im = load_resized_img(diff_p, "base", "sRGB", tint_rgb=tint)
        tb = nt.nodes.new("ShaderNodeTexImage")
        tb.image = diff_im
        nt.links.new(mp.outputs["Vector"], tb.inputs["Vector"])
        nt.links.new(tb.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*tint, 1.0)

    if norm_p:
        norm_im = load_resized_img(norm_p, "norm", "Non-Color")
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = norm_im
        nt.links.new(mp.outputs["Vector"], tn.inputs["Vector"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_str
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    mr_sz = min(resize_to, 512)
    r_chan = np.full(mr_sz * mr_sz, (rough_min + rough_max) * 0.5, dtype=np.float32)
    m_chan = np.full(mr_sz * mr_sz, metallic_val, dtype=np.float32)

    if rough_p:
        rim = bpy.data.images.load(rough_p, check_existing=False)
        rim.scale(mr_sz, mr_sz)
        rpx = np.empty(mr_sz * mr_sz * 4, dtype=np.float32)
        rim.pixels.foreach_get(rpx)
        rv = np.clip(rpx.reshape((-1, 4))[:, 0], 0.0, 1.0)
        r_chan = np.clip(rough_min + rv * (rough_max - rough_min), 0.08, 0.98)
        bpy.data.images.remove(rim)

    if metal_p:
        mim = bpy.data.images.load(metal_p, check_existing=False)
        mim.scale(mr_sz, mr_sz)
        mpx = np.empty(mr_sz * mr_sz * 4, dtype=np.float32)
        mim.pixels.foreach_get(mpx)
        mv = np.clip(mpx.reshape((-1, 4))[:, 0], 0.0, 1.0)
        m_chan = np.clip(mv * metallic_val, 0.0, 0.96)
        bpy.data.images.remove(mim)
    else:
        m_chan = np.clip(metallic_val * (1.25 - 0.55 * r_chan), 0.0, 0.95)

    mr_im = bpy.data.images.new(f"{mat_name}_mr", width=mr_sz, height=mr_sz, alpha=False)
    mr_im.colorspace_settings.name = "Non-Color"
    mr_rgba = np.ones((mr_sz * mr_sz, 4), dtype=np.float32)
    mr_rgba[:, 0] = 1.0
    mr_rgba[:, 1] = r_chan
    mr_rgba[:, 2] = m_chan
    mr_im.pixels.foreach_set(mr_rgba.ravel())
    mr_im.pack()

    tmr = nt.nodes.new("ShaderNodeTexImage")
    tmr.image = mr_im
    nt.links.new(mp.outputs["Vector"], tmr.inputs["Vector"])
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tmr.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    return mat


def make_emissive_mat(mat_name, col=(1.0, 0.45, 0.10), strength=2.6):
    mat = bpy.data.materials.new(name=mat_name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*col, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.35
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Emission Color"].default_value = (*col, 1.0)
    bsdf.inputs["Emission Strength"].default_value = strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def assign_box_uvs(ob, scale=1.8):
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv_layer = me.uv_layers.active.data
    for poly in me.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv = (v.x * scale, v.y * scale)
            elif ax >= ay:
                uv = (v.y * scale, v.z * scale)
            else:
                uv = (v.x * scale, v.z * scale)
            uv_layer[li].uv = uv


def add_sharp_autosmooth(ob, angle_deg=35.0):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle_deg))
    except Exception:
        bpy.ops.object.shade_flat()


def _create_bmesh_object(name, bm, mat, uv_scale=2.2, bevel_w=0.005):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel_w > 0:
        try:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_w, segments=1, affect="EDGES", clamp_overlap=True)
        except Exception:
            pass
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    assign_box_uvs(ob, scale=uv_scale)
    add_sharp_autosmooth(ob, 35.0)
    return ob


def finalize_and_export(ob, out_path, key, quality=84):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    ensure_white_vcol_safe(ob)
    base.export_webp_glb(ob, out_path, quality=quality)
    base.render_studio_preview(ob, os.path.join(PREVIEW_DIR, f"{key}.png"))
    tris = base.count_tris(ob)
    kb = os.path.getsize(out_path) / 1024.0
    print(f"[AAA] {key:20s} | tris={tris:7,d} | {kb:7.1f} KB", flush=True)


# ---------------------------------------------------------------------------
# GROUP 1: 9 Lossless 2K Meshy-7 Hero Models + 2 Crisp UV-Safe Fleet Wrecks
# ---------------------------------------------------------------------------

MESHY_DIRECT = {
    # key: (src_path, orient, tint_mode, out_dir, decimate_ratio)
    "station-ramilies":  (os.path.join(SR_DIR, "fortress-naval.glb"),          "keep",      "none",            MODELS_DIR, 1.0),
    "station-ring-port": (os.path.join(SR_DIR, "dock-void.glb"),               "keep",      "none",            MODELS_DIR, 1.0),
    "derelict-cruiser":  (os.path.join(SR_DIR, "cruiser-wreck.glb"),           "keep",      "none",            MODELS_DIR, 1.0),
    "station-xenos":     (os.path.join(WW_DIR, "webway-city.glb"),             "keep",      "none",            MODELS_DIR, 1.0),
    "station-chaos":     (os.path.join(WW_DIR, "webway-drukhari-spire.glb"),   "keep",      "chaos_crimson",   MODELS_DIR, 1.0),
    "gate-webway":       (os.path.join(SR_DIR, "gate-webway.glb"),             "gate_ring", "none",            MODELS_DIR, 1.0),
    "gate-necron":       (os.path.join(WW_DIR, "webway-dolmen.glb"),           "gate_ring", "none",            MODELS_DIR, 1.0),
    "gate-chaos":        (os.path.join(WW_DIR, "commorragh-khaines-gate.glb"), "gate_ring", "none",            MODELS_DIR, 1.0),
    "gate-archeotech":   (os.path.join(WW_DIR, "webway-ilmaea-cage.glb"),      "gate_ring", "archeotech_cyan", MODELS_DIR, 1.0),
    # Crisp non-crumpled fleet battleground wrecks (UV-safe gentle 0.35 decimate -> ~12k crisp tris!)
    "wreck-imperial":    (os.path.join(SR_DIR, "cruiser-wreck.glb"),           "vessel",    "none",            WRECKS_DIR, 0.35),
    "wreck-chaos":       (os.path.join(SR_DIR, "ship-raider.glb"),             "vessel",    "none",            WRECKS_DIR, 0.45),
}


def build_meshy_direct(key):
    src, orient, tint_mode, out_dir, dec_ratio = MESHY_DIRECT[key]
    base.clear_scene()
    base.setup_cycles_cuda(samples=16)
    ob = import_glb_parts(src, name_prefix=key.replace("-", "_"))
    gentle_uv_safe_decimate(ob, dec_ratio)
    normalize_object_bounds(ob, orient=orient, scale_to=1.0)
    transform_packed_images(ob, tint_mode)
    finalize_and_export(ob, os.path.join(out_dir, f"{key}.glb"), key)


# ---------------------------------------------------------------------------
# GROUP 2A: station-mechanicus (Seamless Extruded 20-Tooth Cogwheel + 2K Meshy Hub!)
# ---------------------------------------------------------------------------

def _add_extruded_ring_quads(bm, radii_outer, r_in, z_bot, z_top):
    """Build a 100% seamless closed ring mesh (ZERO pie-wedge gaps!) from polar outer contour."""
    n = len(radii_outer)
    v_in_b, v_in_t, v_out_b, v_out_t = [], [], [], []
    for i, (ang, r_out) in enumerate(radii_outer):
        ca, sa = math.cos(ang), math.sin(ang)
        v_in_b.append(bm.verts.new((ca * r_in, sa * r_in, z_bot)))
        v_in_t.append(bm.verts.new((ca * r_in, sa * r_in, z_top)))
        v_out_b.append(bm.verts.new((ca * r_out, sa * r_out, z_bot)))
        v_out_t.append(bm.verts.new((ca * r_out, sa * r_out, z_top)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v_in_t[i], v_out_t[i], v_out_t[j], v_in_t[j]))  # Top face
        bm.faces.new((v_in_b[j], v_out_b[j], v_out_b[i], v_in_b[i]))  # Bottom face
        bm.faces.new((v_out_b[i], v_out_b[j], v_out_t[j], v_out_t[i]))  # Outer wall
        bm.faces.new((v_in_b[j], v_in_b[i], v_in_t[i], v_in_t[j]))      # Inner wall


def build_station_mechanicus():
    base.clear_scene()
    base.setup_cycles_cuda(samples=16)

    # 1. Central Gothic Domed Cathedral Hub (real 2K Meshy-7 citadel-navigator.glb tinted to Martian iron/brass!)
    hub = import_glb_parts(os.path.join(SR_DIR, "citadel-navigator.glb"), name_prefix="mech_hub")
    normalize_object_bounds(hub, orient="keep", scale_to=0.68)
    transform_packed_images(hub, "mechanicus_mars")

    # 2. Grimdark Martian 2K Poly Haven PBR materials (dark charcoal iron + oxidized Mars crimson + aged brass!)
    m_mars_iron = make_polyhaven_pbr_mat(
        "MechMarsIron", "rusty_metal_04",
        tint=(0.44, 0.14, 0.10), uv_scale=2.6,
        rough_min=0.55, rough_max=0.88, metallic_val=0.80, normal_str=1.35, resize_to=1024
    )
    m_dark_steel = make_polyhaven_pbr_mat(
        "MechDarkSteel", "metal_plate_02",
        tint=(0.24, 0.24, 0.26), uv_scale=3.2,
        rough_min=0.48, rough_max=0.82, metallic_val=0.88, normal_str=1.25, resize_to=1024
    )
    m_brass = make_polyhaven_pbr_mat(
        "MechBrass", "metal_plate_02",
        tint=(0.68, 0.48, 0.20), uv_scale=3.2,
        rough_min=0.38, rough_max=0.68, metallic_val=0.92, normal_str=1.05, resize_to=512
    )
    m_forge_glow = make_emissive_mat("MechForgeGlow", col=(1.0, 0.42, 0.06), strength=3.0)

    bm_iron = bmesh.new()
    bm_steel = bmesh.new()
    bm_brass = bmesh.new()
    bm_glow = bmesh.new()

    def add_box(bm, size, loc=(0, 0, 0), rot=(0, 0, 0)):
        m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=m)

    def add_cyl(bm, r1, r2, h, segs=12, loc=(0, 0, 0), rot=(0, 0, 0)):
        m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h, matrix=m)

    # Seamless continuous 16-tooth Mechanicus Cogwheel profile (ZERO pie-wedge gaps!)
    n_teeth = 16
    r_in = 0.56
    r_root = 0.78
    r_tip = 0.98
    cog_pts = []
    for i in range(n_teeth):
        base_a = i * (math.tau / n_teeth)
        step = math.tau / n_teeth
        # Crisp trapezoidal cog tooth profile (4 points per tooth)
        cog_pts.append((base_a + step * 0.00, r_root))
        cog_pts.append((base_a + step * 0.16, r_root))
        cog_pts.append((base_a + step * 0.22, r_tip))
        cog_pts.append((base_a + step * 0.56, r_tip))
        cog_pts.append((base_a + step * 0.62, r_root))
        cog_pts.append((base_a + step * 0.90, r_root))
    _add_extruded_ring_quads(bm_iron, cog_pts, r_in=r_in, z_bot=-0.075, z_top=0.075)

    # Seamless dark-steel upper & lower armored flange rings + inner antique brass ring
    circle_pts = [(k * math.tau / 48.0, 0.775) for k in range(48)]
    _add_extruded_ring_quads(bm_steel, circle_pts, r_in=0.59, z_bot=0.075, z_top=0.102)
    _add_extruded_ring_quads(bm_steel, circle_pts, r_in=0.59, z_bot=-0.102, z_top=-0.075)
    brass_pts = [(k * math.tau / 48.0, 0.605) for k in range(48)]
    _add_extruded_ring_quads(bm_brass, brass_pts, r_in=0.55, z_bot=-0.095, z_top=0.112)

    # Recessed glowing molten forge bays + heavy smokestacks around the cog ring
    for i in range(n_teeth):
        ang_gap = (i + 0.78) * (math.tau / n_teeth)
        cg, sg = math.cos(ang_gap), math.sin(ang_gap)
        add_box(bm_glow, (0.04, 0.068, 0.056), loc=(cg * (r_root + 0.004), sg * (r_root + 0.004), 0.0), rot=(0, 0, ang_gap))
        ang_t = (i + 0.39) * (math.tau / n_teeth)
        ct, st = math.cos(ang_t), math.sin(ang_t)
        # Brass rib cap on each cog tooth
        add_box(bm_brass, (0.18, 0.036, 0.022), loc=(ct * 0.88, st * 0.88, 0.082), rot=(0, 0, ang_t))
        if i % 2 == 0:
            # Tall industrial forge furnace chimney
            add_cyl(bm_steel, 0.024, 0.017, 0.16, segs=8, loc=(ct * 0.69, st * 0.69, 0.17))
            add_cyl(bm_brass, 0.026, 0.026, 0.020, segs=8, loc=(ct * 0.69, st * 0.69, 0.24))

    # 4 Massive Radial Truss Spokes & Cantilevered Drydock Gantry Cranes
    for k in range(4):
        ang = k * (math.pi * 0.5) + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        add_box(bm_steel, (0.44, 0.11, 0.055), loc=(ca * 0.38, sa * 0.38, -0.02), rot=(0, 0, ang))
        add_box(bm_brass, (0.44, 0.022, 0.085), loc=(ca * 0.38 - sa * 0.055, sa * 0.38 + ca * 0.055, -0.01), rot=(0, 0, ang))
        add_box(bm_brass, (0.44, 0.022, 0.085), loc=(ca * 0.38 + sa * 0.055, sa * 0.38 - ca * 0.055, -0.01), rot=(0, 0, ang))
        # Crane bastion tower + cantilevered truss boom
        tx, ty = ca * 0.69, sa * 0.69
        add_box(bm_iron, (0.09, 0.10, 0.28), loc=(tx, ty, 0.19), rot=(0, 0, ang))
        add_box(bm_brass, (0.105, 0.115, 0.026), loc=(tx, ty, 0.33), rot=(0, 0, ang))
        add_box(bm_steel, (0.28, 0.032, 0.032), loc=(ca * 0.55, sa * 0.55, 0.30), rot=(0, -0.18, ang))
        add_box(bm_steel, (0.14, 0.032, 0.18), loc=(tx, ty, -0.16), rot=(0, 0, ang))
        add_box(bm_glow, (0.04, 0.06, 0.045), loc=(ca * 0.65, sa * 0.65, 0.22), rot=(0, 0, ang))

    parts = [
        hub,
        _create_bmesh_object("mech_iron", bm_iron, m_mars_iron, uv_scale=2.2, bevel_w=0.005),
        _create_bmesh_object("mech_steel", bm_steel, m_dark_steel, uv_scale=2.8, bevel_w=0.004),
        _create_bmesh_object("mech_brass", bm_brass, m_brass, uv_scale=3.0, bevel_w=0.003),
        _create_bmesh_object("mech_glow", bm_glow, m_forge_glow, uv_scale=1.0, bevel_w=0.0),
    ]
    normalize_group_objects(parts, scale_to=1.0)
    final = join_and_clean(parts, "station_mechanicus")
    finalize_and_export(final, os.path.join(MODELS_DIR, "station-mechanicus.glb"), "station-mechanicus")


# ---------------------------------------------------------------------------
# GROUP 2B: derelict-fort (Battle-Shattered 2K Meshy-7 Ramilies Fort)
# ---------------------------------------------------------------------------

def _bisect_keep_side(ob, plane_co, plane_no, clear_inner=True):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    bmesh.ops.bisect_plane(
        bm, geom=geom,
        plane_co=Vector(plane_co),
        plane_no=Vector(plane_no).normalized(),
        clear_inner=clear_inner,
        clear_outer=not clear_inner
    )
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def build_derelict_fort():
    base.clear_scene()
    base.setup_cycles_cuda(samples=16)

    main_fort = import_glb_parts(os.path.join(SR_DIR, "fortress-naval.glb"), name_prefix="fort_main")
    normalize_object_bounds(main_fort, orient="keep", scale_to=0.92)
    transform_packed_images(main_fort, "charred_soot")

    severed = main_fort.copy()
    severed.data = main_fort.data.copy()
    severed.name = "fort_severed"
    bpy.context.collection.objects.link(severed)

    cut_co = (0.14, 0.08, 0.0)
    cut_no = (0.76, 0.62, 0.18)
    _bisect_keep_side(main_fort, cut_co, cut_no, clear_inner=False)
    _bisect_keep_side(severed, cut_co, cut_no, clear_inner=True)

    severed.location = (0.22, 0.18, -0.07)
    severed.rotation_euler = Euler((math.radians(22), math.radians(-16), math.radians(14)), "XYZ")

    _bisect_keep_side(main_fort, (-0.34, -0.28, 0.18), (-0.7, -0.5, 0.5), clear_inner=False)

    # Dark charred iron twisted girders jutting from the torn wound (no boxy glow balls!)
    m_rust = make_polyhaven_pbr_mat(
        "FortWreckRust", "metal_plate_02",
        tint=(0.24, 0.22, 0.20), uv_scale=3.2,
        rough_min=0.68, rough_max=0.94, metallic_val=0.72, normal_str=1.25, resize_to=512
    )
    m_ember = make_emissive_mat("FortWreckEmber", col=(1.0, 0.34, 0.06), strength=2.6)

    bm_rust = bmesh.new()
    bm_ember = bmesh.new()
    rng = random.Random(4091)
    for k in range(16):
        ang = rng.uniform(-0.5, 0.7)
        z = rng.uniform(-0.20, 0.20)
        ln = rng.uniform(0.10, 0.24)
        loc = (0.12 + rng.uniform(-0.07, 0.09), 0.06 + rng.uniform(-0.07, 0.09), z)
        rot = (rng.uniform(-0.35, 0.35), rng.uniform(-0.30, 0.30), ang + 0.65)
        m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((ln, 0.011, 0.014, 1.0))
        bmesh.ops.create_cube(bm_rust, size=1.0, matrix=m)
    # Thin glowing reactor breach slits tucked inside the snapped hull ribs
    for pos, sz in [((0.11, 0.05, 0.03), (0.04, 0.016, 0.05)), ((0.14, 0.01, -0.07), (0.035, 0.015, 0.04))]:
        m = Matrix.Translation(pos) @ Matrix.Diagonal((*sz, 1.0))
        bmesh.ops.create_cube(bm_ember, size=1.0, matrix=m)

    parts = [
        main_fort,
        severed,
        _create_bmesh_object("fort_girders", bm_rust, m_rust, uv_scale=3.0, bevel_w=0.002),
        _create_bmesh_object("fort_ember", bm_ember, m_ember, uv_scale=1.0, bevel_w=0.0),
    ]
    normalize_group_objects(parts, scale_to=1.0)
    final = join_and_clean(parts, "derelict_fort")
    finalize_and_export(final, os.path.join(MODELS_DIR, "derelict-fort.glb"), "derelict-fort")


# ---------------------------------------------------------------------------
# GROUP 2C: derelict-hulk (True Full-Detail 2K Meshy-7 Space Hulk Kitbash!)
# ---------------------------------------------------------------------------

def build_derelict_hulk():
    base.clear_scene()
    base.setup_cycles_cuda(samples=16)

    # Fuse 3 FULL-RES 2K Meshy-7 Warhammer assets with gentle UV-safe decimation (ZERO smooth eggs, ZERO crumpled lod!)
    ast_core = import_glb_parts(os.path.join(SR_DIR, "outpost-asteroid.glb"), name_prefix="hulk_ast")
    gentle_uv_safe_decimate(ast_core, 0.35)
    normalize_object_bounds(ast_core, orient="keep", scale_to=0.72)
    ast_core.location = (-0.04, 0.02, -0.06)
    ast_core.rotation_euler = Euler((0.32, -0.24, 0.42), "XYZ")

    cruiser = import_glb_parts(os.path.join(SR_DIR, "cruiser-wreck.glb"), name_prefix="hulk_cruiser")
    gentle_uv_safe_decimate(cruiser, 0.32)
    normalize_object_bounds(cruiser, orient="vessel", scale_to=0.90)
    cruiser.location = (0.14, 0.08, 0.05)
    cruiser.rotation_euler = Euler((0.20, -0.16, 0.38), "XYZ")

    raider = import_glb_parts(os.path.join(SR_DIR, "ship-raider.glb"), name_prefix="hulk_raider")
    gentle_uv_safe_decimate(raider, 0.42)
    normalize_object_bounds(raider, orient="vessel", scale_to=0.76)
    raider.location = (-0.18, -0.14, 0.06)
    raider.rotation_euler = Euler((-0.34, 0.45, -2.28), "XYZ")

    # Subtle glowing warp-green internal plasma veins deep between the fused hulls
    m_tox = make_emissive_mat("HulkWarpCore", col=(0.64, 0.96, 0.14), strength=2.8)
    bm_tox = bmesh.new()
    for pos, sz, rot in [
        ((0.03, -0.02, 0.04), (0.14, 0.026, 0.036), (0.2, 0.1, 0.5)),
        ((-0.11, -0.06, 0.09), (0.10, 0.022, 0.028), (-0.3, 0.4, -1.2)),
    ]:
        m = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((*sz, 1.0))
        bmesh.ops.create_cube(bm_tox, size=1.0, matrix=m)
    tox_ob = _create_bmesh_object("hulk_glow", bm_tox, m_tox, uv_scale=1.0, bevel_w=0.0)

    parts = [ast_core, cruiser, raider, tox_ob]
    normalize_group_objects(parts, scale_to=1.0)
    final = join_and_clean(parts, "derelict_hulk")
    finalize_and_export(final, os.path.join(MODELS_DIR, "derelict-hulk.glb"), "derelict-hulk")


# ---------------------------------------------------------------------------
# GROUP 2D: derelict-xenos (Battle-Broken 2K Meshy-7 Obsidian/Cyan Xenos Vessel)
# ---------------------------------------------------------------------------

def build_derelict_xenos():
    base.clear_scene()
    base.setup_cycles_cuda(samples=16)

    hull = import_glb_parts(os.path.join(WW_DIR, "commorragh-starport.glb"), name_prefix="xenos_hull")
    normalize_object_bounds(hull, orient="keep", scale_to=0.92)
    hull.rotation_euler = Euler((0.0, math.radians(82), math.radians(12)), "XYZ")
    bpy.ops.object.select_all(action="DESELECT")
    hull.select_set(True)
    bpy.context.view_layer.objects.active = hull
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    wing = hull.copy()
    wing.data = hull.data.copy()
    wing.name = "xenos_wing"
    bpy.context.collection.objects.link(wing)

    cut_co = (-0.06, 0.22, 0.02)
    cut_no = (0.28, 0.94, 0.18)
    _bisect_keep_side(hull, cut_co, cut_no, clear_inner=False)
    _bisect_keep_side(wing, cut_co, cut_no, clear_inner=True)

    wing.location = (-0.12, 0.22, -0.05)
    wing.rotation_euler = Euler((math.radians(22), math.radians(-16), math.radians(24)), "XYZ")

    parts = [hull, wing]
    normalize_group_objects(parts, scale_to=1.0)
    final = join_and_clean(parts, "derelict_xenos")
    finalize_and_export(final, os.path.join(MODELS_DIR, "derelict-xenos.glb"), "derelict-xenos")


# ---------------------------------------------------------------------------
# GROUP 2E: field-asteroids (18 Razor-Sharp Craggy Ridged Volcanic Asteroids!)
# ---------------------------------------------------------------------------

def _make_craggy_asteroid(name, radius, seed, mat, disp_tex_vor, disp_tex_noise, target_tris=420):
    """
    Build a genuinely jagged, sharp-ridged, cratered volcanic space asteroid AT UNIT SCALE (r=1.0)
    so noise/Voronoi frequencies carve deep fractures equally on BOTH giant and tiny asteroids,
    then scale down cleanly to `radius`. ZERO smooth beans or potatoes!
    """
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1.0, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name

    rng = random.Random(seed)
    ob.scale = (rng.uniform(0.74, 1.32), rng.uniform(0.68, 1.24), rng.uniform(0.56, 1.08))
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    emp = bpy.data.objects.new(f"tx_{name}", None)
    emp.location = (rng.uniform(-30, 30), rng.uniform(-30, 30), rng.uniform(-30, 30))
    emp.rotation_euler = (rng.uniform(0, 6.28), rng.uniform(0, 6.28), rng.uniform(0, 6.28))
    bpy.context.collection.objects.link(emp)

    # 1. Macro Voronoi angular rock cleavage at unit scale (works identically for all sizes!)
    d1 = ob.modifiers.new("VoronoiCrag", "DISPLACE")
    d1.texture = disp_tex_vor
    d1.texture_coords = "OBJECT"
    d1.texture_coords_object = emp
    d1.strength = 0.62
    d1.mid_level = 0.45
    bpy.ops.object.modifier_apply(modifier=d1.name)

    # 2. Secondary craggy ridged multifractal ledges & impact craters
    d2 = ob.modifiers.new("NoisePits", "DISPLACE")
    d2.texture = disp_tex_noise
    d2.texture_coords = "OBJECT"
    d2.texture_coords_object = emp
    d2.strength = 0.34
    d2.mid_level = 0.50
    bpy.ops.object.modifier_apply(modifier=d2.name)

    bpy.data.objects.remove(emp, do_unlink=True)

    # 3. Scale cleanly to target radius AFTER full-detail cragging!
    ob.scale = (radius, radius, radius)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # 4. Crisp decimation so cliff ridges & angular rock facets stay sharp!
    cur_tris = base.count_tris(ob)
    if cur_tris > target_tris:
        dec = ob.modifiers.new("AstDec", "DECIMATE")
        dec.ratio = max(0.05, float(target_tris) / float(cur_tris))
        bpy.ops.object.modifier_apply(modifier=dec.name)

    ob.data.materials.append(mat)
    assign_box_uvs(ob, scale=2.2 / max(radius, 0.12))
    add_sharp_autosmooth(ob, 24.0)
    return ob


def build_field_asteroids():
    base.clear_scene()
    base.setup_cycles_cuda(samples=16)

    # Scale-invariant procedural rock displacement textures (evaluated at unit sphere r=1.0!)
    tex_vor = bpy.data.textures.new("AstVoronoi", type="VORONOI")
    tex_vor.noise_scale = 0.58
    tex_vor.distance_metric = "DISTANCE"
    tex_vor.weight_1 = -1.0
    tex_vor.weight_2 = 1.0  # F2 - F1 sharp rock fracture ledges!
    tex_vor.contrast = 1.75

    tex_crag = bpy.data.textures.new("AstCrag", type="MUSGRAVE")
    tex_crag.musgrave_type = "RIDGED_MULTIFRACTAL"
    tex_crag.noise_scale = 0.36
    tex_crag.octaves = 4.0
    tex_crag.dimension_max = 0.80

    # Real 2K Poly Haven dark volcanic basalt + oxidized iron-ore basalt PBR!
    m_rock_dark = make_polyhaven_pbr_mat(
        "AsteroidDarkBasalt", "dark_rock",
        tint=(0.44, 0.45, 0.48), uv_scale=1.9,
        rough_min=0.78, rough_max=0.96, metallic_val=0.18, normal_str=1.80, resize_to=1024
    )
    m_rock_iron = make_polyhaven_pbr_mat(
        "AsteroidIronBasalt", "dark_rock_02",
        tint=(0.54, 0.42, 0.34), uv_scale=2.1,
        rough_min=0.68, rough_max=0.92, metallic_val=0.38, normal_str=1.75, resize_to=1024
    )

    rng = random.Random(9421)
    rocks = []

    hero_specs = [
        ((0.00,  0.00,  0.02), 0.36, m_rock_dark, 620),
        ((0.46,  0.18,  0.14), 0.25, m_rock_iron, 460),
        ((-0.44, -0.20, -0.10), 0.23, m_rock_dark, 460),
        ((0.14, -0.48,  0.16), 0.20, m_rock_iron, 400),
        ((-0.22,  0.46, -0.14), 0.21, m_rock_dark, 400),
    ]
    for i, (pos, rad, mat, tris) in enumerate(hero_specs):
        ob = _make_craggy_asteroid(f"ast_hero_{i}", rad, 5000 + i * 37, mat, tex_vor, tex_crag, target_tris=tris)
        ob.location = pos
        ob.rotation_euler = Euler((rng.uniform(0, 6.28), rng.uniform(0, 6.28), rng.uniform(0, 6.28)), "XYZ")
        rocks.append(ob)

    for k in range(13):
        a = k * (math.tau / 13.0) + rng.uniform(-0.22, 0.22)
        dist = rng.uniform(0.38, 0.86)
        z = rng.uniform(-0.34, 0.34)
        rad = rng.uniform(0.068, 0.145)
        mat = m_rock_iron if (k % 3 == 0) else m_rock_dark
        ob = _make_craggy_asteroid(f"ast_sm_{k}", rad, 6000 + k * 53, mat, tex_vor, tex_crag, target_tris=240)
        ob.location = (math.cos(a) * dist, math.sin(a) * dist, z)
        ob.rotation_euler = Euler((rng.uniform(0, 6.28), rng.uniform(0, 6.28), rng.uniform(0, 6.28)), "XYZ")
        rocks.append(ob)

    normalize_group_objects(rocks, scale_to=1.0)
    final = join_and_clean(rocks, "field_asteroids")
    finalize_and_export(final, os.path.join(MODELS_DIR, "field-asteroids.glb"), "field-asteroids")


CUSTOM_BUILDERS = {
    "station-mechanicus": build_station_mechanicus,
    "derelict-fort":      build_derelict_fort,
    "derelict-hulk":      build_derelict_hulk,
    "derelict-xenos":     build_derelict_xenos,
    "field-asteroids":    build_field_asteroids,
}


def main():
    argv = sys.argv
    only = None
    if "--" in argv:
        extra = argv[argv.index("--") + 1:]
        for i, a in enumerate(extra):
            if a == "--only" and i + 1 < len(extra):
                only = [x.strip() for x in extra[i + 1].split(",") if x.strip()]

    all_keys = list(MESHY_DIRECT.keys()) + list(CUSTOM_BUILDERS.keys())
    targets = all_keys if (not only or "all" in only) else only

    t_all = time.time()
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    for key in targets:
        if key in MESHY_DIRECT:
            build_meshy_direct(key)
        elif key in CUSTOM_BUILDERS:
            CUSTOM_BUILDERS[key]()
        else:
            print(f"[AAA] Unknown target: {key}", flush=True)

    print(f"\n[AAA] Finished {len(targets)} AAA models in {time.time() - t_all:.1f}s!", flush=True)


if __name__ == "__main__":
    main()
