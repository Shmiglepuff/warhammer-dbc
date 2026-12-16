# -*- coding: utf-8 -*-
"""
Builds 3 stylized volumetric Warhammer 40k Aeldari architectural 3D forms in Blender 5.3
and exports normalized Hero + LOD GLBs into assets/sector/models/webway/ and lod/:
  1. webway-tunnel-rib.glb     — Carved Wraithbone 3D corridor rib-arch collar (axis = glTF +Z)
  2. webway-seal-ward.glb      — Farseer Runic Seal Ward locking collar (axis = glTF +Z)
  3. webway-astrolabe-ring.glb — Sculpted Aeldari 3D Astrolabe Ring (horizontal glTF XZ plane)

Usage:
  blender -b --factory-startup -P tools/blender/build_webway_arch_forms.py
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
from mathutils import Matrix, Vector

from _wh_lib import clear_scene, count_tris

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "sector", "models", "webway")
LOD_DIR = os.path.join(OUT_DIR, "lod")


def make_pbr_mat(name, base_rgba, metallic=0.1, roughness=0.4, emit_rgb=None, emit_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = base_rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emit_rgb and emit_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (emit_rgb[0], emit_rgb[1], emit_rgb[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    return mat


def add_profile_ring(bm, profile_rz, segs=32, axis="Y", mat_idx=0, twist=0.0, scale_fn=None):
    """Sweeps a closed 2D profile [(r, h), ...] around the given axis ('Y' -> glTF Z, 'Z' -> glTF Y)."""
    n_prof = len(profile_rz)
    rings = []
    for i in range(segs):
        a = (i / segs) * math.pi * 2.0 + twist
        ca, sa = math.cos(a), math.sin(a)
        s_mod = scale_fn(a) if scale_fn else 1.0
        ring = []
        for (r, h) in profile_rz:
            rr = r * s_mod
            if axis == "Y":
                co = (rr * ca, h, rr * sa)
            else:
                co = (rr * ca, rr * sa, h)
            ring.append(bm.verts.new(co))
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    for i in range(segs):
        j = (i + 1) % segs
        r0, r1 = rings[i], rings[j]
        for k in range(n_prof):
            kn = (k + 1) % n_prof
            try:
                f = bm.faces.new((r0[k], r1[k], r1[kn], r0[kn]))
                f.material_index = mat_idx
                f.smooth = True
            except ValueError:
                pass


def add_curved_fin(bm, angle, r_start, r_end, half_w_base, half_w_tip, half_d_base, half_d_tip,
                   sweep_y=0.0, axis="Y", mat_idx=0, steps=6, forked=False):
    """Builds a sculpted tapered & curved Aeldari gothic blade fin protruding radially."""
    ca, sa = math.cos(angle), math.sin(angle)
    tx, tz = -sa, ca  # tangent around ring

    def to_world(rad, tang, ax):
        if axis == "Y":
            return Vector((rad * ca + tang * tx, ax, rad * sa + tang * tz))
        return Vector((rad * ca + tang * tx, rad * sa + tang * tz, ax))

    def build_branch(t_off_tip, r_len_mult=1.0):
        sections = []
        for s in range(steps + 1):
            t = s / steps
            e = t * t * (3.0 - 2.0 * t)
            rad = r_start + (r_end - r_start) * r_len_mult * t
            # Slight graceful S-arch flare
            t_shift = t_off_tip * (t ** 1.65)
            ax_shift = sweep_y * math.sin(t * math.pi * 0.85)
            hw = half_w_base * (1.0 - e) + half_w_tip * e
            hd = half_d_base * (1.0 - e) + half_d_tip * e
            # Diamond/hexagonal stylized sculpted cross-section (crisp central ridge!)
            pts = [
                to_world(rad, t_shift + hw, ax_shift),
                to_world(rad, t_shift + hw * 0.35, ax_shift + hd),
                to_world(rad, t_shift - hw * 0.35, ax_shift + hd),
                to_world(rad, t_shift - hw, ax_shift),
                to_world(rad, t_shift - hw * 0.35, ax_shift - hd),
                to_world(rad, t_shift + hw * 0.35, ax_shift - hd),
            ]
            sections.append([bm.verts.new(p) for p in pts])
        for s in range(steps):
            a_sec, b_sec = sections[s], sections[s + 1]
            for k in range(6):
                kn = (k + 1) % 6
                try:
                    f = bm.faces.new((a_sec[k], a_sec[kn], b_sec[kn], b_sec[k]))
                    f.material_index = mat_idx
                    f.smooth = True
                except ValueError:
                    pass
        # Cap tip with sharp sculpted point
        tip_co = to_world(r_start + (r_end - r_start) * r_len_mult * 1.08, t_off_tip * 1.05, sweep_y * 0.45)
        tip_v = bm.verts.new(tip_co)
        last = sections[-1]
        for k in range(6):
            kn = (k + 1) % 6
            try:
                f = bm.faces.new((last[k], last[kn], tip_v))
                f.material_index = mat_idx
                f.smooth = False
            except ValueError:
                pass

    if forked:
        build_branch(+0.18, 1.0)
        build_branch(-0.18, 1.0)
        build_branch(0.0, 0.72)
    else:
        build_branch(0.0, 1.0)


def add_spirit_gem(bm, center, rx, ry, rz, rot_mat=None, mat_idx=2):
    """Adds a faceted diamond-oval Aeldari Spirit-Stone cabochon."""
    ret = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    verts = ret["verts"]
    for v in verts:
        p = Vector((v.co.x * rx, v.co.y * ry, v.co.z * rz))
        if rot_mat is not None:
            p = rot_mat @ p
        v.co = p + center
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx
            f.smooth = True


def finalize_and_export(name, bm, mats, lod_ratio=0.45):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()

    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    for m in mats:
        ob.data.materials.append(m)

    # White vertex color attribute so GlbMeshRenderer vColor multiplier is 1.0
    ca = ob.data.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    ob.data.color_attributes.active_color = ca
    ob.data.color_attributes.active_color_index = 0
    ca.data.foreach_set("color", np.ones(len(ca.data) * 4, dtype=np.float32))

    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40.0))
    except Exception:
        pass

    hero_tris = count_tris(ob)
    hero_path = os.path.join(OUT_DIR, f"{name}.glb")
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(LOD_DIR, exist_ok=True)

    export_kwargs = dict(
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_normals=True,
        export_texcoords=False,
        export_unused_images=False,
    )
    bpy.ops.export_scene.gltf(filepath=hero_path, **export_kwargs)
    hero_kb = os.path.getsize(hero_path) / 1024.0

    # Create LOD copy via Collapse Decimate
    mod = ob.modifiers.new(name="LodDec", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = lod_ratio
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    lod_tris = count_tris(ob)
    lod_path = os.path.join(LOD_DIR, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=lod_path, **export_kwargs)
    lod_kb = os.path.getsize(lod_path) / 1024.0

    print(f"[ARCH-GLB] {name}: hero={hero_tris} tris ({hero_kb:.1f}KB) | lod={lod_tris} tris ({lod_kb:.1f}KB)")
    return ob


def build_tunnel_rib():
    """Sleek, flush-hugging carved Aeldari Wraithbone Corridor Vault Collar (axis = Blender Y -> glTF +Z)."""
    clear_scene()
    m_bone = make_pbr_mat("Wraithbone_Ivory", (0.95, 0.87, 0.68, 1.0), metallic=0.06, roughness=0.34,
                          emit_rgb=(0.96, 0.86, 0.62), emit_strength=0.14)
    m_gold = make_pbr_mat("Aeldari_Gold", (0.92, 0.72, 0.26, 1.0), metallic=0.45, roughness=0.26,
                          emit_rgb=(0.94, 0.74, 0.26), emit_strength=0.26)
    m_gem = make_pbr_mat("Spirit_Stone", (0.34, 0.88, 0.94, 1.0), metallic=0.12, roughness=0.14,
                         emit_rgb=(0.28, 0.84, 0.92), emit_strength=1.8)

    bm = bmesh.new()
    # Sleek, low-profile double-beveled gothic vault arch collar hugging the tube tightly (NO spiky wings!)
    bone_profile = [
        (0.95, -0.26),
        (1.06, -0.28),
        (1.18, -0.16),
        (1.24,  0.00),
        (1.18,  0.16),
        (1.06,  0.28),
        (0.95,  0.26),
        (0.98,  0.09),
        (0.98, -0.09),
    ]
    add_profile_ring(bm, bone_profile, segs=32, axis="Y", mat_idx=0,
                     scale_fn=lambda a: 1.0 + 0.032 * math.cos(a * 4.0))

    # Flush gilded filigree rim bands embracing the central bone arch
    gold_prof_f = [(1.04, 0.17), (1.19, 0.18), (1.20, 0.25), (1.06, 0.27)]
    gold_prof_b = [(1.04, -0.27), (1.20, -0.25), (1.19, -0.18), (1.04, -0.17)]
    add_profile_ring(bm, gold_prof_f, segs=32, axis="Y", mat_idx=1)
    add_profile_ring(bm, gold_prof_b, segs=32, axis="Y", mat_idx=1)

    # 4 subtle flush-mounted beveled crest bosses + inset Spirit-Stone cabochons (max R = 1.34)
    for k in range(4):
        ang = k * math.pi * 0.5
        add_curved_fin(bm, ang, r_start=1.14, r_end=1.34, half_w_base=0.14, half_w_tip=0.05,
                       half_d_base=0.14, half_d_tip=0.06, sweep_y=0.02, axis="Y", mat_idx=1, steps=3, forked=False)
        ca, sa = math.cos(ang), math.sin(ang)
        rot_y = Matrix.Rotation(-ang, 4, "Y")
        add_spirit_gem(bm, Vector((1.22 * ca, 0.0, 1.22 * sa)), rx=0.075, ry=0.12, rz=0.075, rot_mat=rot_y, mat_idx=2)

    return finalize_and_export("webway-tunnel-rib", bm, [m_bone, m_gold, m_gem], lod_ratio=0.48)


def build_seal_ward():
    """Sleek 3D Farseer Runic Seal Locking Collar (axis = Blender Y -> glTF +Z)."""
    clear_scene()
    m_ash = make_pbr_mat("Sealed_Bronze", (0.38, 0.29, 0.20, 1.0), metallic=0.48, roughness=0.36,
                         emit_rgb=(0.42, 0.26, 0.12), emit_strength=0.14)
    m_gold = make_pbr_mat("Ward_Gold", (0.94, 0.74, 0.28, 1.0), metallic=0.46, roughness=0.24,
                          emit_rgb=(0.96, 0.74, 0.26), emit_strength=0.34)
    m_fire = make_pbr_mat("Farseer_Fire", (1.00, 0.56, 0.14, 1.0), metallic=0.10, roughness=0.18,
                          emit_rgb=(1.00, 0.48, 0.10), emit_strength=3.0)

    bm = bmesh.new()
    # Compact beveled octagonal locking collar hugging the sealed corridor
    collar_prof = [
        (0.92, -0.28),
        (1.14, -0.32),
        (1.28, -0.15),
        (1.28,  0.15),
        (1.14,  0.32),
        (0.92,  0.28),
    ]
    add_profile_ring(bm, collar_prof, segs=16, axis="Y", mat_idx=0)

    # Blazing inner fire-rune seal band
    fire_prof = [(0.86, -0.10), (0.98, -0.12), (0.98, 0.12), (0.86, 0.10)]
    add_profile_ring(bm, fire_prof, segs=24, axis="Y", mat_idx=2)

    # 6 compact beveled locking clamps (max R = 1.48) + glowing inner fiery barrier spokes
    for k in range(6):
        ang = (k / 6.0) * math.pi * 2.0
        add_curved_fin(bm, ang, r_start=1.18, r_end=1.48, half_w_base=0.12, half_w_tip=0.04,
                       half_d_base=0.13, half_d_tip=0.04, sweep_y=0.0, axis="Y", mat_idx=1, steps=3, forked=False)
        add_curved_fin(bm, ang, r_start=0.92, r_end=0.24, half_w_base=0.07, half_w_tip=0.035,
                       half_d_base=0.06, half_d_tip=0.045, sweep_y=0.0, axis="Y", mat_idx=2, steps=3, forked=False)

    add_spirit_gem(bm, Vector((0.0, 0.0, 0.0)), rx=0.24, ry=0.16, rz=0.24, mat_idx=2)
    return finalize_and_export("webway-seal-ward", bm, [m_ash, m_gold, m_fire], lod_ratio=0.50)


def build_astrolabe_ring():
    """Sculpted 3D Golden Aeldari Astrolabe Halo Ring (horizontal in glTF XZ plane)."""
    clear_scene()
    m_gold = make_pbr_mat("Astrolabe_Gold", (0.96, 0.79, 0.34, 1.0), metallic=0.44, roughness=0.24,
                          emit_rgb=(0.98, 0.82, 0.34), emit_strength=0.42)
    m_ivory = make_pbr_mat("Astrolabe_Bone", (0.98, 0.92, 0.76, 1.0), metallic=0.08, roughness=0.32,
                           emit_rgb=(0.98, 0.91, 0.74), emit_strength=0.20)
    m_gem = make_pbr_mat("Astrolabe_Gem", (0.36, 0.94, 0.96, 1.0), metallic=0.15, roughness=0.12,
                         emit_rgb=(0.30, 0.90, 0.98), emit_strength=2.4)

    bm = bmesh.new()
    # Outer sculpted double-ridged golden celestial ring (axis Z -> glTF Y-up horizontal!)
    outer_prof = [
        (0.92, -0.035),
        (0.98, -0.055),
        (1.04,  0.000),
        (0.98,  0.055),
        (0.92,  0.035),
        (0.94,  0.000),
    ]
    add_profile_ring(bm, outer_prof, segs=48, axis="Z", mat_idx=0)

    # Inner wraithbone rune track ring
    inner_prof = [
        (0.73, -0.024),
        (0.78, -0.038),
        (0.81,  0.000),
        (0.78,  0.038),
        (0.73,  0.024),
    ]
    add_profile_ring(bm, inner_prof, segs=40, axis="Z", mat_idx=1)

    # 8 carved radial spokes & outer cardinal spear-finials + spirit-stone nodes
    for k in range(8):
        ang = (k / 8.0) * math.pi * 2.0
        # Radial connecting bridge between inner and outer rings
        add_curved_fin(bm, ang, r_start=0.76, r_end=0.96, half_w_base=0.032, half_w_tip=0.026,
                       half_d_base=0.026, half_d_tip=0.022, sweep_y=0.0, axis="Z", mat_idx=0, steps=2, forked=False)
        ca, sa = math.cos(ang), math.sin(ang)
        if k % 2 == 0:
            # Cardinal ornate pointed spear finial
            add_curved_fin(bm, ang, r_start=1.00, r_end=1.24, half_w_base=0.065, half_w_tip=0.012,
                           half_d_base=0.040, half_d_tip=0.010, sweep_y=0.0, axis="Z", mat_idx=1, steps=3, forked=True)
            add_spirit_gem(bm, Vector((0.97 * ca, 0.97 * sa, 0.0)), rx=0.048, ry=0.048, rz=0.052, mat_idx=2)
        else:
            add_spirit_gem(bm, Vector((0.77 * ca, 0.77 * sa, 0.0)), rx=0.032, ry=0.032, rz=0.038, mat_idx=2)

    return finalize_and_export("webway-astrolabe-ring", bm, [m_gold, m_ivory, m_gem], lod_ratio=0.52)


def main():
    build_tunnel_rib()
    build_seal_ward()
    build_astrolabe_ring()
    print("[ARCH-GLB] Done building all 3 Blender 5.3 stylized Webway architectural forms!")


if __name__ == "__main__":
    main()
