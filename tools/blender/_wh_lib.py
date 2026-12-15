# -*- coding: utf-8 -*-
"""
Shared procedural modeling, dual-atlas UV & texture baking (AO baked into albedo),
normalization, high-sample preview rendering, and GLB export helpers (Blender 5.3).
"""

import math
import os
import subprocess
import time
import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector

DEFAULT_MARGIN_PX = 4
HERO_IDS = {"world-hive", "world-forge", "world-shrine", "fortress-naval"}


def clear_scene():
    """Completely reset scene objects and orphan datablocks."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for col in (bpy.data.objects, bpy.data.meshes, bpy.data.materials,
                bpy.data.images, bpy.data.lights, bpy.data.cameras,
                bpy.data.node_groups):
        for item in list(col):
            try:
                col.remove(item, do_unlink=True)
            except Exception:
                pass


def setup_cycles_gpu(samples=32, denoiser=True):
    """Configure Cycles on GPU (OPTIX -> CUDA -> CPU fallback)."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    backend_used = "CPU"
    for dt in ("OPTIX", "CUDA", "NONE"):
        try:
            prefs.compute_device_type = dt
            prefs.get_devices()
            gpu_found = False
            for dev in prefs.devices:
                if dev.type in ("OPTIX", "CUDA"):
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
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.use_denoising = bool(denoiser)
    if denoiser:
        if backend_used == "OPTIX":
            try:
                scene.cycles.denoiser = "OPTIX"
            except Exception:
                pass
        try:
            scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        except Exception:
            pass
        try:
            scene.cycles.denoising_prefilter = "ACCURATE"
        except Exception:
            pass
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transparent_max_bounces = 4
    return backend_used


# ---------------------------------------------------------------------------
# Procedural Bake Shaders (crisp seams & bevel edges, low-contrast grime)
# ---------------------------------------------------------------------------

def make_procedural_mat(
    name,
    base_a=(0.22, 0.25, 0.30),
    base_b=(0.15, 0.17, 0.21),
    edge_col=(0.56, 0.62, 0.70),
    noise_scale=16.0,
    voronoi_scale=16.0,
    bevel_radius=0.012,
    edge_strength=0.72,
    panel_mix=0.55,
    grime_contrast=0.22,
    emissive_col=None,
    emissive_strength=0.0,
    emissive_pattern=None,
    export_metallic=0.85,
    export_roughness=0.38,
    double_sided=False,
    is_surface=False,
    seed=1.0,
):
    """
    Procedural bake material (Metallic=0 during DIFFUSE COLOR bake).
    `wh_surface=True` routes geometry into a dedicated high-res surface atlas separate from buildings.
    """
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat["wh_metallic"] = float(export_metallic)
    mat["wh_roughness"] = float(export_roughness)
    mat["wh_emit_str"] = float(emissive_strength)
    mat["wh_is_emissive"] = bool(emissive_col is not None and emissive_strength > 0.01)
    mat["wh_double_sided"] = bool(double_sided)
    mat["wh_surface"] = bool(is_surface)

    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0  # Keep 0 so DIFFUSE COLOR bake doesn't black out metals
    bsdf.inputs["Roughness"].default_value = 0.5
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Location"].default_value = (seed * 3.17, seed * 1.91, seed * 5.23)
    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])

    # Gentle low-contrast tonal variation (<= 25% grime so no fuzzy moss noise)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = noise_scale
    noise.inputs["Detail"].default_value = 5.0
    noise.inputs["Roughness"].default_value = 0.50
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])

    # Tightly clamped blend between base_a and subtle grime base_b
    g_mix = (
        base_a[0] * (1.0 - grime_contrast) + base_b[0] * grime_contrast,
        base_a[1] * (1.0 - grime_contrast) + base_b[1] * grime_contrast,
        base_a[2] * (1.0 - grime_contrast) + base_b[2] * grime_contrast,
    )
    mix_noise = nt.nodes.new("ShaderNodeMix")
    mix_noise.data_type = "RGBA"
    mix_noise.inputs[6].default_value = (*g_mix, 1.0)
    mix_noise.inputs[7].default_value = (*base_a, 1.0)
    nt.links.new(noise.outputs["Fac"], mix_noise.inputs[0])

    # Crisp narrow Voronoi plating seams (no wide muddy dark stripes)
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = voronoi_scale
    vor.inputs["Randomness"].default_value = 0.18
    nt.links.new(mapping.outputs["Vector"], vor.inputs["Vector"])

    seam_ramp = nt.nodes.new("ShaderNodeValToRGB")
    seam_ramp.color_ramp.elements[0].position = 0.0
    seam_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    seam_ramp.color_ramp.elements[1].position = 0.028
    seam_ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(vor.outputs["Distance"], seam_ramp.inputs["Fac"])

    mix_seam = nt.nodes.new("ShaderNodeMix")
    mix_seam.data_type = "RGBA"
    mix_seam.inputs[6].default_value = (base_a[0] * 0.35, base_a[1] * 0.35, base_a[2] * 0.35, 1.0)
    nt.links.new(mix_noise.outputs[2], mix_seam.inputs[7])

    seam_fac = nt.nodes.new("ShaderNodeMath")
    seam_fac.operation = "MULTIPLY_ADD"
    seam_fac.inputs[1].default_value = panel_mix
    seam_fac.inputs[2].default_value = 1.0 - panel_mix
    nt.links.new(seam_ramp.outputs["Color"], seam_fac.inputs[0])
    nt.links.new(seam_fac.outputs["Value"], mix_seam.inputs[0])

    # Sharp Bevel normal-dot edge highlight for crisp gothic armor edges
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    bevel = nt.nodes.new("ShaderNodeBevel")
    bevel.samples = 4
    bevel.inputs["Radius"].default_value = bevel_radius

    vdot = nt.nodes.new("ShaderNodeVectorMath")
    vdot.operation = "DOT_PRODUCT"
    nt.links.new(geom.outputs["Normal"], vdot.inputs[0])
    nt.links.new(bevel.outputs["Normal"], vdot.inputs[1])

    edge_ramp = nt.nodes.new("ShaderNodeValToRGB")
    edge_ramp.color_ramp.elements[0].position = 0.89
    edge_ramp.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    edge_ramp.color_ramp.elements[1].position = 0.994
    edge_ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(vdot.outputs["Value"], edge_ramp.inputs["Fac"])

    edge_mul = nt.nodes.new("ShaderNodeMath")
    edge_mul.operation = "MULTIPLY"
    edge_mul.inputs[1].default_value = edge_strength
    nt.links.new(edge_ramp.outputs["Color"], edge_mul.inputs[0])

    mix_edge = nt.nodes.new("ShaderNodeMix")
    mix_edge.data_type = "RGBA"
    mix_edge.inputs[7].default_value = (*edge_col, 1.0)
    nt.links.new(edge_mul.outputs["Value"], mix_edge.inputs[0])
    nt.links.new(mix_seam.outputs[2], mix_edge.inputs[6])
    nt.links.new(mix_edge.outputs[2], bsdf.inputs["Base Color"])

    # Emissive setup
    if emissive_col is not None and emissive_strength > 0.01:
        ec = (*emissive_col, 1.0)
        if emissive_pattern == "city_lights":
            # Fine glowing urban arteries + pinpoint light nodes inside city belts
            v1 = nt.nodes.new("ShaderNodeTexVoronoi")
            v1.feature = "DISTANCE_TO_EDGE"
            v1.inputs["Scale"].default_value = 38.0
            v1.inputs["Randomness"].default_value = 0.20
            nt.links.new(mapping.outputs["Vector"], v1.inputs["Vector"])
            cr = nt.nodes.new("ShaderNodeValToRGB")
            cr.color_ramp.elements[0].position = 0.0
            cr.color_ramp.elements[0].color = ec
            cr.color_ramp.elements[1].position = 0.022
            cr.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
            nt.links.new(v1.outputs["Distance"], cr.inputs["Fac"])

            v2 = nt.nodes.new("ShaderNodeTexVoronoi")
            v2.feature = "F1"
            v2.inputs["Scale"].default_value = 60.0
            nt.links.new(mapping.outputs["Vector"], v2.inputs["Vector"])
            cr2 = nt.nodes.new("ShaderNodeValToRGB")
            cr2.color_ramp.elements[0].position = 0.0
            cr2.color_ramp.elements[0].color = (ec[0], ec[1] * 0.9, ec[2] * 0.7, 1.0)
            cr2.color_ramp.elements[1].position = 0.14
            cr2.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
            nt.links.new(v2.outputs["Distance"], cr2.inputs["Fac"])

            add_l = nt.nodes.new("ShaderNodeMix")
            add_l.data_type = "RGBA"
            add_l.blend_type = "ADD"
            add_l.inputs[0].default_value = 1.0
            nt.links.new(cr.outputs["Color"], add_l.inputs[6])
            nt.links.new(cr2.outputs["Color"], add_l.inputs[7])

            n2 = nt.nodes.new("ShaderNodeTexNoise")
            n2.inputs["Scale"].default_value = 4.6
            n2.inputs["Detail"].default_value = 4.0
            nt.links.new(mapping.outputs["Vector"], n2.inputs["Vector"])
            nr = nt.nodes.new("ShaderNodeValToRGB")
            nr.color_ramp.elements[0].position = 0.52
            nr.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
            nr.color_ramp.elements[1].position = 0.68
            nr.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
            nt.links.new(n2.outputs["Fac"], nr.inputs["Fac"])

            emix = nt.nodes.new("ShaderNodeMix")
            emix.data_type = "RGBA"
            emix.blend_type = "MULTIPLY"
            emix.inputs[0].default_value = 1.0
            nt.links.new(add_l.outputs[2], emix.inputs[6])
            nt.links.new(nr.outputs["Color"], emix.inputs[7])
            nt.links.new(emix.outputs[2], bsdf.inputs["Emission Color"])
        elif emissive_pattern == "forge_grid":
            # Subtle Mechanicus foundry lights & furnace vents in metallic manufactoria (no lava planet!)
            v1 = nt.nodes.new("ShaderNodeTexVoronoi")
            v1.feature = "F1"
            v1.inputs["Scale"].default_value = 44.0
            v1.inputs["Randomness"].default_value = 0.15
            nt.links.new(mapping.outputs["Vector"], v1.inputs["Vector"])
            cr = nt.nodes.new("ShaderNodeValToRGB")
            cr.color_ramp.elements[0].position = 0.0
            cr.color_ramp.elements[0].color = ec
            cr.color_ramp.elements[1].position = 0.14
            cr.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
            nt.links.new(v1.outputs["Distance"], cr.inputs["Fac"])

            n2 = nt.nodes.new("ShaderNodeTexNoise")
            n2.inputs["Scale"].default_value = 5.5
            n2.inputs["Detail"].default_value = 4.0
            nt.links.new(mapping.outputs["Vector"], n2.inputs["Vector"])
            nr = nt.nodes.new("ShaderNodeValToRGB")
            nr.color_ramp.elements[0].position = 0.54
            nr.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
            nr.color_ramp.elements[1].position = 0.72
            nr.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
            nt.links.new(n2.outputs["Fac"], nr.inputs["Fac"])

            emix = nt.nodes.new("ShaderNodeMix")
            emix.data_type = "RGBA"
            emix.blend_type = "MULTIPLY"
            emix.inputs[0].default_value = 1.0
            nt.links.new(cr.outputs["Color"], emix.inputs[6])
            nt.links.new(nr.outputs["Color"], emix.inputs[7])
            nt.links.new(emix.outputs[2], bsdf.inputs["Emission Color"])
        elif emissive_pattern == "star_plasma":
            n_pl = nt.nodes.new("ShaderNodeTexNoise")
            n_pl.inputs["Scale"].default_value = 8.0
            n_pl.inputs["Detail"].default_value = 6.0
            nt.links.new(mapping.outputs["Vector"], n_pl.inputs["Vector"])
            cr = nt.nodes.new("ShaderNodeValToRGB")
            cr.color_ramp.elements[0].position = 0.25
            cr.color_ramp.elements[0].color = (ec[0] * 0.55, ec[1] * 0.55, ec[2] * 0.55, 1.0)
            cr.color_ramp.elements[1].position = 0.78
            cr.color_ramp.elements[1].color = (min(1.0, ec[0] * 1.25 + 0.12), min(1.0, ec[1] * 1.25 + 0.12), min(1.0, ec[2] * 1.25 + 0.12), 1.0)
            nt.links.new(n_pl.outputs["Fac"], cr.inputs["Fac"])
            nt.links.new(cr.outputs["Color"], bsdf.inputs["Emission Color"])
            nt.links.new(cr.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            bsdf.inputs["Emission Color"].default_value = ec
        bsdf.inputs["Emission Strength"].default_value = float(emissive_strength)
    else:
        bsdf.inputs["Emission Color"].default_value = (0.0, 0.0, 0.0, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.0

    return mat


def make_banded_gas_mat(name, col_a, col_b, col_c, storm_col, double_sided=False, is_surface=True):
    """Crisp turbulent horizontal atmospheric bands + great vortex storm for gas giants."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat["wh_metallic"] = 0.0
    mat["wh_roughness"] = 0.62
    mat["wh_emit_str"] = 0.0
    mat["wh_is_emissive"] = False
    mat["wh_double_sided"] = bool(double_sided)
    mat["wh_surface"] = bool(is_surface)

    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.62
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.wave_profile = "SIN"
    wave.inputs["Scale"].default_value = 5.5
    wave.inputs["Distortion"].default_value = 5.2
    wave.inputs["Detail"].default_value = 6.0
    wave.inputs["Detail Scale"].default_value = 1.8
    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.14
    ramp.color_ramp.elements[0].color = (*col_a, 1.0)
    e1 = ramp.color_ramp.elements.new(0.46)
    e1.color = (*col_b, 1.0)
    e2 = ramp.color_ramp.elements.new(0.74)
    e2.color = (*col_c, 1.0)
    ramp.color_ramp.elements[3].position = 0.92
    ramp.color_ramp.elements[3].color = (*storm_col, 1.0)
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


# ---------------------------------------------------------------------------
# BMesh Hard-Surface & Gothic Greeble Primitives
# ---------------------------------------------------------------------------

def _trs_matrix(loc, rot, scale):
    m = Euler(rot, "XYZ").to_matrix().to_4x4()
    m[0][0] *= scale[0]; m[1][0] *= scale[0]; m[2][0] *= scale[0]
    m[0][1] *= scale[1]; m[1][1] *= scale[1]; m[2][1] *= scale[1]
    m[0][2] *= scale[2]; m[1][2] *= scale[2]; m[2][2] *= scale[2]
    m.translation = Vector(loc)
    return m


class MultiPartMeshBuilder:
    """Collects geometry separated by material key, then merges cleanly."""

    def __init__(self):
        self.bms = {}   # mat_key -> bmesh
        self.mats = {}  # mat_key -> bpy.types.Material

    def bm_for(self, key, mat=None):
        if key not in self.bms:
            self.bms[key] = bmesh.new()
        if mat is not None:
            self.mats[key] = mat
        return self.bms[key]

    def add_box(self, key, size=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0):
        bm = self.bm_for(key)
        sx, sy, sz = size
        mat = _trs_matrix(loc, rot, (1, 1, 1))
        ret = bmesh.ops.create_cube(bm, size=1.0)
        verts = ret["verts"]
        for v in verts:
            v.co.x *= sx
            v.co.y *= sy
            v.co.z *= sz
            v.co = mat @ v.co
        if bevel > 0.0:
            edges = list({e for v in verts for e in v.link_edges})
            bmesh.ops.bevel(
                bm, geom=edges, offset=bevel, segments=1,
                profile=0.5, affect="EDGES", clamp_overlap=True
            )
        return verts

    def add_paneled_box(
        self,
        steel_key,
        trim_key=None,
        win_key=None,
        size=(1, 1, 1),
        loc=(0, 0, 0),
        rot=(0, 0, 0),
        bevel=0.008,
        bays_x=3,
        bays_y=1,
        add_windows=False,
        win_z_frac=0.35,
    ):
        """
        Armored gothic hull block with real geometric recessed armor panels (inset + negative extrude),
        pilaster ribs, optional trim ribs, and optional recessed lit windows on vertical walls.
        """
        sx, sy, sz = size
        mat = _trs_matrix(loc, rot, (1, 1, 1))

        # Core beveled armored hull
        self.add_box(steel_key, size=size, loc=loc, rot=rot, bevel=bevel)

        # Build recessed armor bays + pilaster ribs on X-facing and Y-facing sides
        def add_side_bays(axis, n_bays, span_len, wall_off, perp_w):
            if n_bays < 1:
                return
            bay_len = span_len / float(n_bays)
            rib_w = min(bay_len * 0.16, sz * 0.25)
            frame_t = min(0.016, min(sx, sy) * 0.08)
            for i in range(n_bays + 1):
                u = -span_len * 0.5 + i * bay_len
                if axis == "X":
                    # Wall along X (Y = +-wall_off)
                    for sign in (-1.0, 1.0):
                        p = mat @ Vector((u, sign * (wall_off + frame_t * 0.35), 0.0))
                        self.add_box(trim_key or steel_key, (rib_w, frame_t, sz * 0.96), loc=p, rot=rot, bevel=frame_t * 0.25)
                        if i < n_bays:
                            uc = u + bay_len * 0.5
                            # Upper & lower recessed armor bezel plates
                            bp_p = mat @ Vector((uc, sign * (wall_off - frame_t * 0.15), 0.0))
                            self.add_box(steel_key, (bay_len * 0.72, frame_t * 0.9, sz * 0.76), loc=bp_p, rot=rot, bevel=frame_t * 0.2)
                            if add_windows and win_key:
                                wp = mat @ Vector((uc, sign * (wall_off + frame_t * 0.32), sz * 0.04))
                                self.add_box(win_key, (bay_len * 0.48, frame_t * 0.55, sz * win_z_frac), loc=wp, rot=rot)
                else:
                    for sign in (-1.0, 1.0):
                        p = mat @ Vector((sign * (wall_off + frame_t * 0.35), u, 0.0))
                        self.add_box(trim_key or steel_key, (frame_t, rib_w, sz * 0.96), loc=p, rot=rot, bevel=frame_t * 0.25)
                        if i < n_bays:
                            uc = u + bay_len * 0.5
                            bp_p = mat @ Vector((sign * (wall_off - frame_t * 0.15), uc, 0.0))
                            self.add_box(steel_key, (frame_t * 0.9, bay_len * 0.72, sz * 0.76), loc=bp_p, rot=rot, bevel=frame_t * 0.2)
                            if add_windows and win_key:
                                wp = mat @ Vector((sign * (wall_off + frame_t * 0.32), uc, sz * 0.04))
                                self.add_box(win_key, (frame_t * 0.55, bay_len * 0.48, sz * win_z_frac), loc=wp, rot=rot)

        add_side_bays("X", bays_x, sx * 0.88, sy * 0.5, sy)
        add_side_bays("Y", bays_y, sy * 0.88, sx * 0.5, sx)

    def add_window_strip(self, win_key, frame_key, length, height, depth, count, loc=(0, 0, 0), rot=(0, 0, 0)):
        """Row of framed recessed lancet/porthole windows along local X axis."""
        mat = _trs_matrix(loc, rot, (1, 1, 1))
        step = length / float(max(1, count))
        win_w = step * 0.56
        for i in range(count):
            lx = -length * 0.5 + (i + 0.5) * step
            self.add_box(win_key, (win_w, depth, height), loc=mat @ Vector((lx, 0.0, 0.0)), rot=rot)
            if frame_key and i < count - 1:
                self.add_box(frame_key, (step * 0.24, depth * 1.35, height * 1.25),
                             loc=mat @ Vector((lx + step * 0.5, 0.0, 0.0)), rot=rot, bevel=depth * 0.15)

    def add_pipe_run(self, pipe_key, joint_key, points, radius=0.012, segs=8):
        """Continuous cylindrical pipe/conduit following polyline points with flange joints."""
        if len(points) < 2:
            return
        pts = [Vector(p) for p in points]
        z_up = Vector((0.0, 0.0, 1.0))
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            d = b - a
            length = d.length
            if length < 1e-5:
                continue
            mid = (a + b) * 0.5
            rot = z_up.rotation_difference(d.normalized()).to_euler("XYZ")
            self.add_cylinder(pipe_key, radius, length, segs=segs, loc=mid, rot=rot)
            if joint_key:
                self.add_cylinder(joint_key, radius * 1.45, radius * 1.4, segs=segs, loc=a, rot=rot)
        if joint_key:
            d_end = (pts[-1] - pts[-2]).normalized()
            rot_end = z_up.rotation_difference(d_end).to_euler("XYZ")
            self.add_cylinder(joint_key, radius * 1.45, radius * 1.4, segs=segs, loc=pts[-1], rot=rot_end)

    def add_truss(self, truss_key, p_start, p_end, width=0.05, depth=0.05, bays=4, bar_r=0.007):
        """Open lattice structural gantry truss between two 3D points."""
        a, b = Vector(p_start), Vector(p_end)
        axis = b - a
        L = axis.length
        if L < 1e-5:
            return
        dir_v = axis.normalized()
        up_ref = Vector((0, 0, 1)) if abs(dir_v.z) < 0.92 else Vector((1, 0, 0))
        right = dir_v.cross(up_ref).normalized() * (width * 0.5)
        up = right.cross(dir_v).normalized() * (depth * 0.5)

        corners = [
            (-right - up),
            (right - up),
            (right + up),
            (-right + up),
        ]
        # 4 longitudinal chords (square 4-sided cross-section keeps tris crisp & compact)
        for c in corners:
            self.add_pipe_run(truss_key, None, [a + c, b + c], radius=bar_r, segs=4)

        # Cross frames & diagonal struts on 2 opposing faces per bay
        for i in range(bays + 1):
            t0 = i / float(bays)
            base0 = a.lerp(b, t0)
            ring0 = [base0 + c for c in corners]
            for j in range(4):
                self.add_pipe_run(truss_key, None, [ring0[j], ring0[(j + 1) % 4]], radius=bar_r * 0.85, segs=4)
            if i < bays:
                t1 = (i + 1) / float(bays)
                base1 = a.lerp(b, t1)
                ring1 = [base1 + c for c in corners]
                for j in (0, 2):
                    self.add_pipe_run(truss_key, None, [ring0[j], ring1[(j + 1) % 4]], radius=bar_r * 0.72, segs=4)

    def add_gothic_arch_row(self, stone_key, trim_key, win_key, length, height, depth, bays, loc=(0, 0, 0), rot=(0, 0, 0)):
        """Row of pointed gothic buttress arches with inset lit lancet windows."""
        mat = _trs_matrix(loc, rot, (1, 1, 1))
        step = length / float(max(1, bays))
        for i in range(bays + 1):
            lx = -length * 0.5 + i * step
            # Buttress column
            self.add_box(stone_key, (step * 0.24, depth * 1.15, height), loc=mat @ Vector((lx, 0, 0)), rot=rot, bevel=step * 0.03)
            self.add_tapered_prism(trim_key, step * 0.14, 0.0, height * 0.34, segs=4,
                                   loc=mat @ Vector((lx, 0, height * 0.67)), rot=rot)
            if i < bays:
                cx = lx + step * 0.5
                # Lancet arch hood
                self.add_tapered_prism(trim_key, step * 0.42, step * 0.10, height * 0.28, segs=4,
                                       loc=mat @ Vector((cx, 0, height * 0.42)), rot=rot)
                if win_key:
                    self.add_box(win_key, (step * 0.46, depth * 0.72, height * 0.68),
                                 loc=mat @ Vector((cx, 0, -height * 0.05)), rot=rot)

    def add_tapered_prism(self, key, r_bot=0.2, r_top=0.1, h=1.0, segs=8, loc=(0, 0, 0), rot=(0, 0, 0), cap_ends=True):
        bm = self.bm_for(key)
        ret = bmesh.ops.create_cone(
            bm, cap_ends=cap_ends, cap_tris=False, segments=segs,
            radius1=r_bot, radius2=r_top, depth=h
        )
        mat = _trs_matrix(loc, rot, (1, 1, 1))
        for v in ret["verts"]:
            v.co = mat @ v.co
        return ret["verts"]

    def add_cylinder(self, key, r=0.2, h=1.0, segs=16, loc=(0, 0, 0), rot=(0, 0, 0), cap_ends=True):
        return self.add_tapered_prism(key, r, r, h, segs=segs, loc=loc, rot=rot, cap_ends=cap_ends)

    def add_uv_sphere(self, key, r=1.0, u_segs=128, v_segs=64, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        bm = self.bm_for(key)
        ret = bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=r)
        mat = _trs_matrix(loc, rot, scale)
        for v in ret["verts"]:
            v.co = mat @ v.co
        return ret["verts"]

    def add_icosphere(self, key, r=1.0, subdiv=6, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        bm = self.bm_for(key)
        ret = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
        mat = _trs_matrix(loc, rot, scale)
        for v in ret["verts"]:
            v.co = mat @ v.co
        return ret["verts"]

    def add_ring_band(self, key, r_in=1.1, r_out=1.35, thickness=0.04, segs=64, loc=(0, 0, 0), rot=(0, 0, 0), arc=math.tau):
        """Solid rectangular-cross-section ring band (or partial arc)."""
        bm = self.bm_for(key)
        mat = _trs_matrix(loc, rot, (1, 1, 1))
        half_t = thickness * 0.5
        closed = abs(arc - math.tau) < 1e-4
        steps = segs if closed else segs + 1
        rings = []
        for i in range(steps):
            a = (i / segs) * arc
            ca, sa = math.cos(a), math.sin(a)
            pts = [
                Vector((r_in * ca, r_in * sa, -half_t)),
                Vector((r_out * ca, r_out * sa, -half_t)),
                Vector((r_out * ca, r_out * sa, half_t)),
                Vector((r_in * ca, r_in * sa, half_t)),
            ]
            rings.append([bm.verts.new(mat @ p) for p in pts])

        for i in range(segs):
            r0 = rings[i]
            r1 = rings[(i + 1) % len(rings)] if closed else rings[i + 1]
            for j in range(4):
                jn = (j + 1) % 4
                try:
                    bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                except ValueError:
                    pass
        if not closed:
            try:
                bm.faces.new(tuple(reversed(rings[0])))
                bm.faces.new(tuple(rings[-1]))
            except ValueError:
                pass

    def add_gothic_spire(self, steel_key, gold_key, win_key, base_r=0.14, total_h=0.55, loc=(0, 0, 0), rot=(0, 0, 0), add_windows=True):
        """Detailed multi-tiered Imperial Gothic cathedral spire with flying buttresses, arched galleries, and recessed windows."""
        mat = _trs_matrix(loc, rot, (1, 1, 1))

        def xform(p):
            return mat @ Vector(p)

        # Tiered armored base & collar
        self.add_tapered_prism(steel_key, base_r * 1.15, base_r * 0.96, total_h * 0.18, segs=8, loc=xform((0, 0, total_h * 0.09)), rot=rot)
        self.add_tapered_prism(steel_key, base_r * 0.90, base_r * 0.62, total_h * 0.42, segs=8, loc=xform((0, 0, total_h * 0.36)), rot=rot)
        # 4 buttress piers + flying struts + corner pinnacles
        for k in range(4):
            ang = k * (math.pi * 0.5) + math.pi * 0.25
            ca, sa = math.cos(ang), math.sin(ang)
            bx, by = ca * base_r * 0.96, sa * base_r * 0.96
            self.add_box(steel_key, (base_r * 0.34, base_r * 0.34, total_h * 0.42),
                         loc=xform((bx, by, total_h * 0.22)), rot=(rot[0], rot[1], rot[2] + ang), bevel=base_r * 0.04)
            # Flying arch strut inward
            self.add_box(steel_key, (base_r * 0.45, base_r * 0.14, total_h * 0.08),
                         loc=xform((bx * 0.72, by * 0.72, total_h * 0.36)), rot=(rot[0], rot[1], rot[2] + ang), bevel=base_r * 0.02)
            self.add_tapered_prism(gold_key, base_r * 0.20, 0.0, total_h * 0.20,
                                   segs=4, loc=xform((bx, by, total_h * 0.51)), rot=rot)
        # Gold collar & upper belfry + lancet windows
        self.add_cylinder(gold_key, base_r * 0.70, total_h * 0.06, segs=8, loc=xform((0, 0, total_h * 0.59)), rot=rot)
        self.add_tapered_prism(steel_key, base_r * 0.54, base_r * 0.36, total_h * 0.18, segs=8, loc=xform((0, 0, total_h * 0.70)), rot=rot)
        self.add_tapered_prism(gold_key, base_r * 0.40, base_r * 0.012, total_h * 0.32, segs=8, loc=xform((0, 0, total_h * 0.94)), rot=rot)
        if add_windows and win_key:
            for k in range(4):
                ang = k * (math.pi * 0.5)
                wx = math.cos(ang) * base_r * 0.78
                wy = math.sin(ang) * base_r * 0.78
                self.add_box(win_key, (base_r * 0.15, base_r * 0.15, total_h * 0.22),
                             loc=xform((wx, wy, total_h * 0.34)), rot=(rot[0], rot[1], rot[2] + ang))
                self.add_box(win_key, (base_r * 0.10, base_r * 0.10, total_h * 0.12),
                             loc=xform((wx * 0.62, wy * 0.62, total_h * 0.70)), rot=(rot[0], rot[1], rot[2] + ang))

    def build_object(self, name="WHModel", smooth_angle_deg=35.0):
        """Assemble all bmeshes into a single multi-material Blender object."""
        objs = []
        for key, bm in self.bms.items():
            if len(bm.verts) == 0:
                bm.free()
                continue
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            me = bpy.data.meshes.new(f"{name}_{key}")
            bm.to_mesh(me)
            bm.free()
            ob = bpy.data.objects.new(f"{name}_{key}", me)
            bpy.context.collection.objects.link(ob)
            mat = self.mats.get(key)
            if mat is not None:
                ob.data.materials.append(mat)
            objs.append(ob)

        if not objs:
            raise RuntimeError("No geometry built")

        bpy.ops.object.select_all(action="DESELECT")
        for ob in objs:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = name

        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle_deg))
        try:
            wn = ob.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
            wn.keep_sharp = True
            bpy.ops.object.modifier_apply(modifier=wn.name)
        except Exception:
            pass
        return ob


# ---------------------------------------------------------------------------
# Normalization, Dual-Atlas UV, Texture-Baked AO, White COLOR_0, GLB Export
# ---------------------------------------------------------------------------

def normalize_to_unit_sphere(ob):
    """Center bounding box at origin and uniformly scale so max vertex radius == 1.0."""
    me = ob.data
    n = len(me.vertices)
    coords = np.empty(n * 3, dtype=np.float32)
    me.vertices.foreach_get("co", coords)
    pts = coords.reshape((-1, 3))
    bmin = pts.min(axis=0)
    bmax = pts.max(axis=0)
    center = (bmin + bmax) * 0.5
    pts -= center
    max_r = float(np.sqrt((pts ** 2).sum(axis=1)).max())
    if max_r > 1e-6:
        pts /= max_r
    me.vertices.foreach_set("co", pts.ravel())
    me.update()
    ob.location = (0.0, 0.0, 0.0)
    ob.rotation_euler = (0.0, 0.0, 0.0)
    ob.scale = (1.0, 1.0, 1.0)
    return float(np.sqrt((pts ** 2).sum(axis=1)).max())


def smart_uv_unwrap(ob, margin=0.003):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    while ob.data.uv_layers:
        ob.data.uv_layers.remove(ob.data.uv_layers[0])
    ob.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=margin)
    bpy.ops.object.mode_set(mode="OBJECT")


def _create_bake_image(name, size, colorspace="sRGB"):
    img = bpy.data.images.new(name=name, width=size, height=size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = colorspace
    return img


def _set_active_bake_image_on_all_mats(ob, img):
    for slot in ob.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        for n in list(nt.nodes):
            if n.name == "__bake_target":
                nt.nodes.remove(n)
        node = nt.nodes.new("ShaderNodeTexImage")
        node.name = "__bake_target"
        node.image = img
        nt.nodes.active = node


def _split_object_by_surface_flag(ob):
    """
    Split `ob` into up to two objects: (surf_ob, struct_ob) based on material `wh_surface`.
    Both remain visible in scene during baking so contact AO is captured accurately across them.
    """
    surface_slots = {
        idx for idx, s in enumerate(ob.material_slots)
        if s.material and bool(s.material.get("wh_surface", False))
    }
    struct_slots = {
        idx for idx, s in enumerate(ob.material_slots)
        if idx not in surface_slots
    }
    if not surface_slots:
        return None, ob
    if not struct_slots:
        return ob, None

    def make_filtered_copy(suffix, keep_indices):
        copy_ob = ob.copy()
        copy_ob.data = ob.data.copy()
        copy_ob.name = f"{ob.name}_{suffix}"
        bpy.context.collection.objects.link(copy_ob)
        bm = bmesh.new()
        bm.from_mesh(copy_ob.data)
        del_faces = [f for f in bm.faces if f.material_index not in keep_indices]
        if del_faces:
            bmesh.ops.delete(bm, geom=del_faces, context="FACES")
        bm.to_mesh(copy_ob.data)
        bm.free()
        copy_ob.data.update()
        # Strip unused material slots safely
        bpy.ops.object.select_all(action="DESELECT")
        copy_ob.select_set(True)
        bpy.context.view_layer.objects.active = copy_ob
        bpy.ops.object.material_slot_remove_unused()
        return copy_ob

    surf_ob = make_filtered_copy("surf", surface_slots)
    struct_ob = make_filtered_copy("struct", struct_slots)
    bpy.data.objects.remove(ob, do_unlink=True)
    return surf_ob, struct_ob


def _bake_single_group(group_ob, tag, base_sz, emit_sz=1024, ao_samples=32):
    """Unwrap dedicated UV, bake BaseColor + Texture AO ([0.45..1.0] * BaseColor) + optional Emissive, assign clean PBR."""
    scene = bpy.context.scene
    smart_uv_unwrap(group_ob, margin=0.003)

    bpy.ops.object.select_all(action="DESELECT")
    group_ob.select_set(True)
    bpy.context.view_layer.objects.active = group_ob

    has_emissive = any(bool(s.material and s.material.get("wh_is_emissive")) for s in group_ob.material_slots)

    # 1. Bake Base Color (DIFFUSE COLOR only)
    scene.render.bake.target = "IMAGE_TEXTURES"
    scene.render.bake.margin = DEFAULT_MARGIN_PX
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = True
    scene.cycles.samples = 16

    base_img = _create_bake_image(f"{tag}_base", base_sz, "sRGB")
    _set_active_bake_image_on_all_mats(group_ob, base_img)
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"})

    # 2. Bake Ambient Occlusion into dedicated texture and multiply cleanly onto BaseColor
    ao_img = _create_bake_image(f"{tag}_ao", base_sz, "Non-Color")
    _set_active_bake_image_on_all_mats(group_ob, ao_img)
    scene.cycles.samples = ao_samples
    bpy.ops.object.bake(type="AO")

    b_arr = np.empty(base_sz * base_sz * 4, dtype=np.float32)
    a_arr = np.empty(base_sz * base_sz * 4, dtype=np.float32)
    base_img.pixels.foreach_get(b_arr)
    ao_img.pixels.foreach_get(a_arr)
    ao_rgb = 0.45 + 0.55 * np.clip(a_arr.reshape((-1, 4))[:, :3], 0.0, 1.0)
    b_rgba = b_arr.reshape((-1, 4))
    b_rgba[:, :3] = np.clip(b_rgba[:, :3] * ao_rgb, 0.0, 1.0)
    base_img.pixels.foreach_set(b_rgba.ravel())
    base_img.pack()
    bpy.data.images.remove(ao_img)

    # 3. Bake Emissive if group has any emissive slots
    emit_img = None
    if has_emissive:
        emit_img = _create_bake_image(f"{tag}_emit", emit_sz, "sRGB")
        _set_active_bake_image_on_all_mats(group_ob, emit_img)
        scene.cycles.samples = 12
        bpy.ops.object.bake(type="EMIT")
        emit_img.pack()

    # 4. Replace bake materials with clean export PBR materials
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


def bake_dual_atlas_and_white_vcol(ob, model_id):
    """
    Split mesh into dedicated Surface (`wh_surface=True`) and Structures (`wh_surface=False`) UV atlases,
    bake crisp texture AO ([0.45..1.0]) into BaseColor, rejoin, and write pure white COLOR_0.
    """
    is_hero = model_id in HERO_IDS
    surf_ob, struct_ob = _split_object_by_surface_flag(ob)

    # Bake resolutions per plan:
    # Heroes: surface 2048 + structures 2048 + emit 1024
    # Others: 2048 for primary group + 1024 for secondary group + emit 1024
    if surf_ob is not None and struct_ob is not None:
        surf_sz = 2048
        struct_sz = 2048 if is_hero else 1024
        _bake_single_group(surf_ob, f"{model_id}_surf", base_sz=surf_sz, emit_sz=1024, ao_samples=32)
        _bake_single_group(struct_ob, f"{model_id}_struct", base_sz=struct_sz, emit_sz=1024, ao_samples=32)
        bpy.ops.object.select_all(action="DESELECT")
        surf_ob.select_set(True)
        struct_ob.select_set(True)
        bpy.context.view_layer.objects.active = surf_ob
        bpy.ops.object.join()
        out_ob = bpy.context.view_layer.objects.active
    elif surf_ob is not None:
        _bake_single_group(surf_ob, f"{model_id}_surf", base_sz=2048, emit_sz=1024, ao_samples=32)
        out_ob = surf_ob
    else:
        _bake_single_group(struct_ob, f"{model_id}_struct", base_sz=2048, emit_sz=1024, ao_samples=32)
        out_ob = struct_ob

    out_ob.name = model_id.replace("-", "_")

    # Fill COLOR_0 with pure white 1.0 (AO is already crisply baked into BaseColor texture)
    while out_ob.data.color_attributes:
        out_ob.data.color_attributes.remove(out_ob.data.color_attributes[0])
    ca = out_ob.data.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    out_ob.data.color_attributes.active_color = ca
    out_ob.data.color_attributes.active_color_index = 0
    arr = np.ones(len(ca.data) * 4, dtype=np.float32)
    ca.data.foreach_set("color", arr)
    return out_ob


def render_preview_webp(ob, out_webp_path, size=1024, samples=192):
    """Render high-sample 1024x1024 transparent Cycles preview with accurate albedo+normal denoising & subtle sharpen."""
    os.makedirs(os.path.dirname(out_webp_path), exist_ok=True)
    tmp_png = out_webp_path + ".tmp.png"
    scene = bpy.context.scene
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
        scene.cycles.denoising_prefilter = "ACCURATE"
    except Exception:
        pass
    try:
        scene.view_settings.view_transform = "AgX"
        avail = [e.identifier for e in scene.view_settings.bl_rna.properties["look"].enum_items]
        for cand in ("AgX - Medium High Contrast", "Medium High Contrast"):
            if cand in avail:
                scene.view_settings.look = cand
                break
    except Exception:
        pass

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.025, 0.032, 0.055, 1.0)
        bg.inputs["Strength"].default_value = 0.7

    def add_sun(name, rot_deg, energy, col):
        ld = bpy.data.lights.new(name, type="SUN")
        ld.energy = energy
        ld.color = col
        ld.angle = math.radians(3.2)
        lo = bpy.data.objects.new(name, ld)
        lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        bpy.context.collection.objects.link(lo)
        return lo

    lights = [
        add_sun("KeyLight", (42, 18, -36), 3.9, (1.0, 0.94, 0.86)),
        add_sun("RimLight", (-55, -20, 145), 2.2, (0.45, 0.72, 1.0)),
        add_sun("FillLight", (18, -60, 110), 1.1, (0.55, 0.65, 0.85)),
    ]

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 52.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((2.35, -2.55, 1.75))
    cam_obj.location = cam_pos
    direction = (Vector((0.0, 0.0, 0.0)) - cam_pos).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj
    scene.render.filepath = tmp_png
    bpy.ops.render.render(write_still=True)

    subprocess.run(
        ["magick", tmp_png, "-unsharp", "0x0.6+0.6+0.01", "-quality", "92", out_webp_path],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    if os.path.exists(tmp_png):
        os.remove(tmp_png)
    for lo in lights + [cam_obj]:
        bpy.data.objects.remove(lo, do_unlink=True)


def export_glb(ob, glb_path, jpeg_quality=88):
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=jpeg_quality,
        export_vertex_color="ACTIVE",
        export_normals=True,
        export_texcoords=True,
        export_unused_images=False,
    )


def count_tris(ob):
    deps = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(deps)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    ev.to_mesh_clear()
    return n


def finalize_and_export(
    builder,
    model_id,
    out_dir,
    preview_dir,
    blend_dir=None,
    smooth_deg=35.0,
    preview_samples=192,
):
    t0 = time.time()
    setup_cycles_gpu(samples=32)
    ob = builder.build_object(name=model_id.replace("-", "_"), smooth_angle_deg=smooth_deg)
    radius = normalize_to_unit_sphere(ob)
    ob = bake_dual_atlas_and_white_vcol(ob, model_id)

    if blend_dir:
        os.makedirs(blend_dir, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(blend_dir, f"{model_id}.blend"))

    glb_path = os.path.join(out_dir, f"{model_id}.glb")
    export_glb(ob, glb_path, jpeg_quality=88)
    prev_path = os.path.join(preview_dir, f"{model_id}.webp")
    render_preview_webp(ob, prev_path, size=1024, samples=preview_samples)

    tris = count_tris(ob)
    fsize = os.path.getsize(glb_path)
    dt = time.time() - t0
    print(f"[WH3D] {model_id}: tris={tris:,} size={fsize/1024:.1f}KB radius={radius:.4f} time={dt:.1f}s")
    return {"id": model_id, "tris": tris, "bytes": fsize, "radius": radius, "glb": glb_path, "preview": prev_path}
