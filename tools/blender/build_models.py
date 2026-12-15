# -*- coding: utf-8 -*-
"""
Procedural Warhammer 40k sector 3D asset generator for Blender 5.3 (13 canonical models).
Usage:
  blender -b --factory-startup -P tools/blender/build_models.py -- --only world-hive,world-forge,fortress-naval
  blender -b --factory-startup -P tools/blender/build_models.py -- --all
"""

import argparse
import math
import os
import random
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bpy
from mathutils import Euler, Vector

from _wh_lib import (
    MultiPartMeshBuilder,
    clear_scene,
    finalize_and_export,
    make_procedural_mat,
)
from _wh_models_extra import EXTRA_BUILDERS

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "sector", "models", "silence-reach")
PREVIEW_DIR = os.path.join(OUT_DIR, "previews")
BLEND_DIR = os.path.join(SCRIPT_DIR, "out")


def _surface_rot_from_normal(n: Vector):
    return Vector((0.0, 0.0, 1.0)).rotation_difference(n.normalized()).to_euler("XYZ")


def _fibonacci_sphere_points(count, seed=42):
    rng = random.Random(seed)
    pts = []
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(count):
        y = 1.0 - (i / float(max(1, count - 1))) * 2.0
        r = math.sqrt(max(0.0, 1.0 - y * y))
        theta = golden * i + rng.uniform(-0.08, 0.08)
        pts.append(Vector((math.cos(theta) * r, math.sin(theta) * r, y)).normalized())
    return pts


# ---------------------------------------------------------------------------
# HERO 1: world-hive (Hive World: ash wastes, colossal primary hive, 5 hive clusters, 3 orbital ports)
# ---------------------------------------------------------------------------

def build_world_hive():
    b = MultiPartMeshBuilder()

    # Dedicated 2048 surface material: ash wastes, industrial soot & clustered hive sprawl lights
    m_crust = make_procedural_mat(
        "HiveAshWastes",
        base_a=(0.14, 0.13, 0.13), base_b=(0.05, 0.045, 0.045),
        edge_col=(0.30, 0.28, 0.26),
        noise_scale=9.5, voronoi_scale=28.0, bevel_radius=0.010, edge_strength=0.45,
        panel_mix=0.45, grime_contrast=0.25,
        emissive_col=(1.0, 0.62, 0.18), emissive_strength=1.55, emissive_pattern="city_lights",
        export_metallic=0.22, export_roughness=0.76, is_surface=True, seed=11.0,
    )
    m_steel = make_procedural_mat(
        "HiveSteel",
        base_a=(0.24, 0.27, 0.32), base_b=(0.14, 0.16, 0.20),
        edge_col=(0.62, 0.68, 0.76),
        noise_scale=20.0, voronoi_scale=18.0, bevel_radius=0.012, edge_strength=0.78,
        panel_mix=0.55, grime_contrast=0.20,
        export_metallic=0.86, export_roughness=0.38, is_surface=False, seed=12.0,
    )
    m_gold = make_procedural_mat(
        "HiveBrass",
        base_a=(0.78, 0.58, 0.24), base_b=(0.50, 0.36, 0.14),
        edge_col=(1.0, 0.86, 0.50),
        noise_scale=22.0, voronoi_scale=18.0, bevel_radius=0.010, edge_strength=0.82,
        panel_mix=0.45, grime_contrast=0.18,
        export_metallic=1.0, export_roughness=0.26, is_surface=False, seed=13.0,
    )
    m_win = make_procedural_mat(
        "HiveWindows",
        base_a=(1.0, 0.68, 0.22), base_b=(0.90, 0.48, 0.14),
        edge_col=(1.0, 0.84, 0.46),
        emissive_col=(1.0, 0.58, 0.16), emissive_strength=1.60,
        export_metallic=0.0, export_roughness=0.28, is_surface=False, seed=14.0,
    )

    b.bm_for("crust", m_crust)
    b.bm_for("steel", m_steel)
    b.bm_for("gold", m_gold)
    b.bm_for("win", m_win)

    # Smooth high-resolution UV sphere (112x56 -> ~12,320 tris)
    b.add_uv_sphere("crust", r=0.70, u_segs=112, v_segs=56)

    # Dominant mountain-scale Primary Hive Spire on +Z pole
    b.add_tapered_prism("steel", 0.28, 0.21, 0.12, segs=12, loc=(0, 0, 0.68))
    b.add_gothic_spire("steel", "gold", "win", base_r=0.17, total_h=0.58, loc=(0, 0, 0.72), add_windows=True)
    # 6 massive surrounding sub-spires connected via sky-bridges to main spire
    for k in range(6):
        ang = k * (math.tau / 6.0)
        n = Vector((math.cos(ang) * 0.33, math.sin(ang) * 0.33, 0.94)).normalized()
        sub_loc = n * 0.67
        b.add_gothic_spire("steel", "gold", "win", base_r=0.056, total_h=0.26, loc=sub_loc, rot=_surface_rot_from_normal(n))
        b.add_truss("steel", Vector((0, 0, 0.86)), n * 0.82, width=0.022, depth=0.022, bays=3, bar_r=0.004)

    # 6 Major Hive Clusters (22-26 taller stepped towers each, connected by sky-bridges, deeply rooted in ash wastes)
    rng = random.Random(105)
    cluster_centers = [
        Vector((0.86, 0.24, 0.28)).normalized(),
        Vector((-0.78, 0.45, 0.24)).normalized(),
        Vector((0.15, -0.88, 0.22)).normalized(),
        Vector((-0.45, -0.68, -0.35)).normalized(),
        Vector((0.62, -0.32, -0.50)).normalized(),
        Vector((-0.18, 0.84, -0.26)).normalized(),
    ]
    for c_idx, center_n in enumerate(cluster_centers):
        ang_rad = rng.uniform(0.18, 0.24)
        n_towers = rng.randint(20, 24)
        up_ref = Vector((0, 0, 1)) if abs(center_n.z) < 0.9 else Vector((1, 0, 0))
        t1 = center_n.cross(up_ref).normalized()
        t2 = center_n.cross(t1).normalized()
        embed_r = 0.70 - 0.026

        hub_tips = []
        for t_idx in range(n_towers):
            dist_frac = 0.0 if t_idx == 0 else (rng.random() ** 0.75)
            phi = (t_idx * 2.39996) + rng.uniform(-0.25, 0.25)
            theta = dist_frac * ang_rad
            n = (center_n * math.cos(theta) + (t1 * math.cos(phi) + t2 * math.sin(phi)) * math.sin(theta)).normalized()
            rot = _surface_rot_from_normal(n)
            falloff = max(0.24, 1.0 - dist_frac * 0.80)
            base_r = rng.uniform(0.015, 0.028) * (0.75 + 0.55 * falloff)
            h_tot = (rng.uniform(0.15, 0.22) if t_idx == 0 else rng.uniform(0.036, 0.088)) * (0.55 + 0.65 * falloff)
            if t_idx < 4:
                h_tot = max(h_tot, rng.uniform(0.10, 0.16) * falloff)

            h1 = h_tot * 0.44
            h2 = h_tot * 0.34
            b.add_tapered_prism("steel", base_r, base_r * 0.72, h1, segs=8, loc=n * (embed_r + h1 * 0.5), rot=rot)
            b.add_tapered_prism("steel", base_r * 0.68, base_r * 0.42, h2, segs=8, loc=n * (embed_r + h1 + h2 * 0.45), rot=rot)
            if h_tot >= 0.095:
                h3 = h_tot * 0.32
                b.add_tapered_prism("gold", base_r * 0.38, 0.0, h3, segs=8, loc=n * (embed_r + h1 + h2 + h3 * 0.40), rot=rot)
            else:
                b.add_tapered_prism("steel", base_r * 0.40, base_r * 0.10, h_tot * 0.20, segs=6,
                                    loc=n * (embed_r + h1 + h2 + h_tot * 0.08), rot=rot)
            if t_idx % 2 == 0:
                b.add_cylinder("win", base_r * 0.74, h1 * 0.22, segs=8, loc=n * (embed_r + h1 * 0.65), rot=rot)
            if t_idx < 5:
                hub_tips.append(n * (embed_r + h_tot * 0.62))

        # Aqueduct sky-bridges connecting major spires inside the hive cluster
        for h_i in range(1, len(hub_tips)):
            b.add_truss("steel", hub_tips[0], hub_tips[h_i], width=0.014, depth=0.014, bays=3, bar_r=0.0028)

    # 3 Canon Orbital Defence / Tithe Port Platforms (no continuous ring!)
    for k in range(3):
        ang = k * (math.tau / 3.0) + 0.42
        ca, sa = math.cos(ang), math.sin(ang)
        p = Vector((0.92 * ca, 0.92 * sa, 0.08 * math.sin(k * 2.1)))
        prot = (0.0, 0.0, ang)
        b.add_paneled_box("steel", "gold", "win", size=(0.14, 0.20, 0.065), loc=p, rot=prot,
                            bevel=0.005, bays_x=2, bays_y=3, add_windows=True)
        b.add_gothic_spire("steel", "gold", "win", base_r=0.032, total_h=0.13, loc=p + Vector((0, 0, 0.03)), rot=prot)
        # Docking pier gantry extending toward planet orbit
        b.add_truss("steel", p, p - Vector((0.10 * ca, 0.10 * sa, 0.0)), width=0.030, depth=0.026, bays=3, bar_r=0.004)
        # Gun turret on top edge
        b.add_cylinder("gold", 0.022, 0.022, segs=8, loc=p + Vector((0.04 * ca, 0.04 * sa, 0.04)))

    return b


# ---------------------------------------------------------------------------
# HERO 2: world-forge (Forge World: rusted metal manufactoria + Ring of Iron shipyard)
# ---------------------------------------------------------------------------

def build_world_forge():
    b = MultiPartMeshBuilder()

    # Canon Mechanicus Forge World: rusted copper/iron industrial sprawl, no lava-planet magma!
    m_crust = make_procedural_mat(
        "ForgeMetalCrust",
        base_a=(0.24, 0.14, 0.10), base_b=(0.12, 0.07, 0.05),
        edge_col=(0.48, 0.30, 0.20),
        noise_scale=11.0, voronoi_scale=20.0, bevel_radius=0.010, edge_strength=0.55,
        panel_mix=0.45, grime_contrast=0.22,
        emissive_col=(1.0, 0.40, 0.08), emissive_strength=1.45, emissive_pattern="forge_grid",
        export_metallic=0.68, export_roughness=0.54, is_surface=True, seed=21.0,
    )
    m_iron = make_procedural_mat(
        "ForgeIron",
        base_a=(0.25, 0.22, 0.21), base_b=(0.14, 0.12, 0.11),
        edge_col=(0.58, 0.45, 0.36),
        noise_scale=20.0, voronoi_scale=18.0, bevel_radius=0.012, edge_strength=0.78,
        panel_mix=0.55, grime_contrast=0.20,
        export_metallic=0.86, export_roughness=0.42, is_surface=False, seed=22.0,
    )
    m_brass = make_procedural_mat(
        "ForgeBrass",
        base_a=(0.76, 0.50, 0.22), base_b=(0.48, 0.30, 0.12),
        edge_col=(0.98, 0.80, 0.46),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.010, edge_strength=0.80,
        panel_mix=0.45, grime_contrast=0.18,
        export_metallic=1.0, export_roughness=0.28, is_surface=False, seed=23.0,
    )
    m_furnace = make_procedural_mat(
        "ForgeFurnace",
        base_a=(1.0, 0.42, 0.08), base_b=(0.82, 0.22, 0.03),
        edge_col=(1.0, 0.72, 0.30),
        emissive_col=(1.0, 0.38, 0.06), emissive_strength=1.70,
        export_metallic=0.0, export_roughness=0.30, is_surface=False, seed=24.0,
    )

    b.bm_for("crust", m_crust)
    b.bm_for("iron", m_iron)
    b.bm_for("brass", m_brass)
    b.bm_for("furnace", m_furnace)

    b.add_uv_sphere("crust", r=0.66, u_segs=128, v_segs=64)

    # Polar Mechanicus Data-Vault Citadel with Cog Mechanicum emblem & smokestack ring
    b.add_cylinder("iron", 0.22, 0.12, segs=12, loc=(0, 0, 0.64))
    b.add_cylinder("brass", 0.20, 0.035, segs=12, loc=(0, 0, 0.70))
    # Cog Mechanicum relief ring + teeth atop polar citadel
    b.add_ring_band("brass", r_in=0.13, r_out=0.16, thickness=0.018, segs=24, loc=(0, 0, 0.722))
    for k in range(12):
        ang = k * (math.tau / 12.0)
        b.add_box("brass", (0.032, 0.022, 0.018), loc=(0.168 * math.cos(ang), 0.168 * math.sin(ang), 0.722), rot=(0, 0, ang))
    b.add_tapered_prism("iron", 0.12, 0.065, 0.22, segs=10, loc=(0, 0, 0.82))
    b.add_cylinder("furnace", 0.045, 0.035, segs=10, loc=(0, 0, 0.935))
    for k in range(8):
        ang = k * (math.tau / 8.0)
        cx, cy = math.cos(ang) * 0.155, math.sin(ang) * 0.155
        b.add_cylinder("iron", 0.020, 0.20, segs=8, loc=(cx, cy, 0.80))
        b.add_cylinder("furnace", 0.015, 0.016, segs=8, loc=(cx, cy, 0.905))

    # 14 Dense Manufactoria Foundry Clusters + Conveyor Trusses & Pipe Runs
    rng = random.Random(204)
    forge_centers = [n for n in _fibonacci_sphere_points(32, seed=202) if abs(n.z) < 0.74][:14]
    cluster_anchors = []
    for c_idx, center_n in enumerate(forge_centers):
        up_ref = Vector((0, 0, 1)) if abs(center_n.z) < 0.9 else Vector((1, 0, 0))
        t1 = center_n.cross(up_ref).normalized()
        t2 = center_n.cross(t1).normalized()
        embed_r = 0.66 - 0.022
        c_rot = _surface_rot_from_normal(center_n)

        # Central cylindrical refinery stack + furnace vents
        dome_r = rng.uniform(0.048, 0.070)
        dome_h = rng.uniform(0.055, 0.085)
        b.add_tapered_prism("iron", dome_r, dome_r * 0.78, dome_h, segs=12, loc=center_n * (embed_r + dome_h * 0.5), rot=c_rot)
        b.add_cylinder("brass", dome_r * 0.84, 0.014, segs=12, loc=center_n * (embed_r + dome_h * 0.75), rot=c_rot)
        b.add_cylinder("furnace", dome_r * 0.40, 0.014, segs=12, loc=center_n * (embed_r + dome_h + 0.002), rot=c_rot)
        cluster_anchors.append(center_n * (embed_r + dome_h * 0.55))

        for u_idx in range(11):
            theta = rng.uniform(0.055, 0.14)
            phi = (u_idx / 9.0) * math.tau + rng.uniform(-0.2, 0.2)
            n = (center_n * math.cos(theta) + (t1 * math.cos(phi) + t2 * math.sin(phi)) * math.sin(theta)).normalized()
            rot = _surface_rot_from_normal(n)
            if u_idx % 3 == 0:
                sr, sh = rng.uniform(0.024, 0.038), rng.uniform(0.040, 0.062)
                b.add_tapered_prism("iron", sr, sr * 0.82, sh, segs=8, loc=n * (embed_r + sh * 0.5), rot=rot)
                b.add_cylinder("brass", sr * 0.85, 0.010, segs=8, loc=n * (embed_r + sh * 0.84), rot=rot)
            else:
                sr, sh = rng.uniform(0.010, 0.016), rng.uniform(0.075, 0.13)
                b.add_tapered_prism("iron", sr * 1.15, sr * 0.88, sh, segs=8, loc=n * (embed_r + sh * 0.5), rot=rot)
                if u_idx % 2 == 0:
                    b.add_cylinder("furnace", sr * 0.70, 0.014, segs=8, loc=n * (embed_r + sh + 0.002), rot=rot)

    # Inter-cluster elevated Mechanicus pipe conduits
    for i in range(0, len(cluster_anchors) - 1, 2):
        p0, p1 = cluster_anchors[i], cluster_anchors[i + 1]
        if (p0 - p1).length < 0.65:
            mid = ((p0 + p1) * 0.5).normalized() * 0.72
            b.add_pipe_run("brass", "iron", [p0, mid, p1], radius=0.008, segs=6)

    # Canon Ring of Iron Orbital Shipyard (docks, gantry trusses, cranes, ships in berths — NO cog teeth!)
    ring_tilt = (math.radians(20.0), math.radians(-10.0), 0.0)
    rmat = Euler(ring_tilt, "XYZ").to_matrix()
    b.add_ring_band("iron", r_in=0.83, r_out=0.92, thickness=0.036, segs=72, loc=(0, 0, 0), rot=ring_tilt)
    b.add_ring_band("brass", r_in=0.818, r_out=0.834, thickness=0.046, segs=72, loc=(0, 0, 0), rot=ring_tilt)
    b.add_ring_band("brass", r_in=0.916, r_out=0.932, thickness=0.028, segs=72, loc=(0, 0, 0), rot=ring_tilt)

    # 8 Orbital Shipyard Berths with gantry trusses & docked hulls
    for k in range(8):
        ang = k * (math.tau / 8.0)
        ca, sa = math.cos(ang), math.sin(ang)
        p = rmat @ Vector((0.88 * ca, 0.88 * sa, 0.0))
        b_rot = (ring_tilt[0], ring_tilt[1], ang)
        b.add_paneled_box("iron", "brass", "furnace", size=(0.11, 0.14, 0.068), loc=p, rot=b_rot,
                            bevel=0.005, bays_x=2, bays_y=2, add_windows=True)
        # Outward & inward crane gantry trusses
        p_out = rmat @ Vector((1.01 * ca, 1.01 * sa, 0.02))
        b.add_truss("iron", p, p_out, width=0.028, depth=0.026, bays=3, bar_r=0.004)
        if k % 2 == 0:
            # Cruiser hull under construction inside berth
            hull_p = rmat @ Vector((0.97 * ca, 0.97 * sa, -0.025))
            b.add_box("iron", (0.045, 0.17, 0.035), loc=hull_p, rot=b_rot, bevel=0.004)
            b.add_box("furnace", (0.048, 0.09, 0.012), loc=hull_p, rot=b_rot)

    return b


# ---------------------------------------------------------------------------
# HERO 3: fortress-naval (Ramilies-class Star-fort: central basilica + 4 quadrants w/ bays & docks)
# ---------------------------------------------------------------------------

def build_fortress_naval():
    b = MultiPartMeshBuilder()

    m_steel = make_procedural_mat(
        "FortressSteel",
        base_a=(0.25, 0.28, 0.34), base_b=(0.15, 0.17, 0.22),
        edge_col=(0.68, 0.74, 0.82),
        noise_scale=24.0, voronoi_scale=20.0, bevel_radius=0.012, edge_strength=0.82,
        panel_mix=0.58, grime_contrast=0.18,
        export_metallic=0.88, export_roughness=0.36, is_surface=False, seed=31.0,
    )
    m_brass = make_procedural_mat(
        "FortressGold",
        base_a=(0.80, 0.62, 0.28), base_b=(0.52, 0.38, 0.16),
        edge_col=(1.0, 0.88, 0.56),
        noise_scale=22.0, voronoi_scale=18.0, bevel_radius=0.010, edge_strength=0.84,
        panel_mix=0.45, grime_contrast=0.16,
        export_metallic=1.0, export_roughness=0.26, is_surface=False, seed=32.0,
    )
    m_stone = make_procedural_mat(
        "FortressStone",
        base_a=(0.40, 0.38, 0.35), base_b=(0.26, 0.24, 0.22),
        edge_col=(0.68, 0.65, 0.58),
        noise_scale=16.0, voronoi_scale=14.0, bevel_radius=0.012, edge_strength=0.68,
        panel_mix=0.35, grime_contrast=0.20,
        export_metallic=0.0, export_roughness=0.72, is_surface=False, seed=33.0,
    )
    m_win = make_procedural_mat(
        "FortressWindows",
        base_a=(1.0, 0.70, 0.24), base_b=(0.90, 0.48, 0.14),
        edge_col=(1.0, 0.86, 0.50),
        emissive_col=(1.0, 0.62, 0.18), emissive_strength=1.55,
        export_metallic=0.0, export_roughness=0.25, is_surface=False, seed=34.0,
    )
    m_plasma = make_procedural_mat(
        "FortressPlasma",
        base_a=(0.26, 0.78, 1.0), base_b=(0.10, 0.44, 0.80),
        edge_col=(0.72, 0.94, 1.0),
        emissive_col=(0.24, 0.72, 1.0), emissive_strength=1.70,
        export_metallic=0.0, export_roughness=0.20, is_surface=False, seed=35.0,
    )

    b.bm_for("steel", m_steel)
    b.bm_for("brass", m_brass)
    b.bm_for("stone", m_stone)
    b.bm_for("win", m_win)
    b.bm_for("plasma", m_plasma)

    # Central Basilica Hub (torpedo silos + grand octagonal cathedral citadel)
    b.add_cylinder("steel", 0.31, 0.24, segs=8, loc=(0, 0, 0.0))
    b.add_cylinder("brass", 0.325, 0.04, segs=8, loc=(0, 0, 0.09))
    b.add_cylinder("brass", 0.325, 0.04, segs=8, loc=(0, 0, -0.09))
    b.add_cylinder("stone", 0.24, 0.15, segs=8, loc=(0, 0, 0.18))
    b.add_gothic_spire("stone", "brass", "win", base_r=0.145, total_h=0.58, loc=(0, 0, 0.23))

    # 4 Diagonal Basilica Guard Towers + Torpedo Silo Bays
    for k in range(4):
        ang = k * (math.pi * 0.5) + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        b.add_gothic_spire("steel", "brass", "win", base_r=0.056, total_h=0.28, loc=(ca * 0.24, sa * 0.24, 0.12), rot=(0, 0, ang))
        # Torpedo launch silo face on diagonal hub facets
        b.add_paneled_box("steel", "brass", "plasma", size=(0.075, 0.11, 0.10),
                            loc=(ca * 0.29, sa * 0.29, -0.01), rot=(0, 0, ang),
                            bevel=0.004, bays_x=1, bays_y=2, add_windows=True)

    # Underside Keel & Gellar Reactor Spire
    b.add_tapered_prism("steel", 0.24, 0.09, 0.25, segs=8, loc=(0, 0, -0.22))
    b.add_tapered_prism("brass", 0.09, 0.012, 0.22, segs=8, loc=(0, 0, -0.44))
    b.add_cylinder("plasma", 0.065, 0.045, segs=12, loc=(0, 0, -0.35))

    # 4 Independent Ramilies Quadrants:
    # Each has paneled spine, Gothic arch rows, PAIR of attack craft launch bays, cruiser repair dock + trusses, and lance turrets
    for k in range(4):
        ang = k * (math.pi * 0.5)
        rot = (0.0, 0.0, ang)
        ca, sa = math.cos(ang), math.sin(ang)

        def arm_pos(lx, ly, lz):
            return (ca * lx - sa * ly, sa * lx + ca * ly, lz)

        # Paneled main hull + upper cathedral nave
        b.add_paneled_box("steel", "brass", "win", size=(0.68, 0.21, 0.15),
                            loc=arm_pos(0.56, 0.0, 0.0), rot=rot, bevel=0.009,
                            bays_x=4, bays_y=1, add_windows=True, win_z_frac=0.28)
        b.add_paneled_box("stone", "brass", "win", size=(0.60, 0.13, 0.09),
                            loc=arm_pos(0.54, 0.0, 0.11), rot=rot, bevel=0.006,
                            bays_x=4, bays_y=1, add_windows=True, win_z_frac=0.45)
        b.add_box("steel", (0.58, 0.11, 0.07), loc=arm_pos(0.54, 0.0, -0.10), rot=rot, bevel=0.006)
        b.add_box("brass", (0.61, 0.03, 0.03), loc=arm_pos(0.54, 0.0, 0.165), rot=rot, bevel=0.004)

        # Gothic flying buttress arch rows flanking both sides of upper nave
        for side in (-1.0, 1.0):
            b.add_gothic_arch_row("steel", "brass", "win", length=0.52, height=0.14, depth=0.036, bays=4,
                                  loc=arm_pos(0.54, side * 0.095, 0.07), rot=rot)
            # Pair of Attack Craft Launch Bays (one port, one starboard per quadrant)
            b.add_paneled_box("steel", "brass", "plasma", size=(0.15, 0.11, 0.078),
                                loc=arm_pos(0.45, side * 0.145, -0.015), rot=rot, bevel=0.005,
                                bays_x=2, bays_y=1, add_windows=True)
            # Cruiser Repair Dock + Overhead Gantry Trusses
            b.add_paneled_box("steel", "brass", "win", size=(0.18, 0.10, 0.070),
                                loc=arm_pos(0.74, side * 0.155, -0.015), rot=rot, bevel=0.005,
                                bays_x=2, bays_y=1, add_windows=True)
            b.add_truss("steel", arm_pos(0.66, side * 0.11, 0.045), arm_pos(0.82, side * 0.21, 0.045),
                        width=0.022, depth=0.020, bays=2, bar_r=0.0035)
            # Broadside weapon battery sponson
            b.add_cylinder("brass", 0.016, 0.055, segs=6, loc=arm_pos(0.60, side * 0.13, 0.03),
                           rot=(math.pi * 0.5, 0.0, ang))

        # Twin Lance Turret atop quadrant spine
        b.add_cylinder("steel", 0.042, 0.038, segs=8, loc=arm_pos(0.68, 0.0, 0.175), rot=rot)
        b.add_box("brass", (0.055, 0.046, 0.026), loc=arm_pos(0.68, 0.0, 0.198), rot=rot, bevel=0.003)
        for by in (-0.013, 0.013):
            b.add_cylinder("steel", 0.007, 0.075, segs=6, loc=arm_pos(0.73, by, 0.20),
                           rot=(0.0, math.pi * 0.5, ang))

        # Quadrant Prow Bastion, Cathedral Spire, Sensor Mast & Prow Ram
        b.add_paneled_box("steel", "brass", "win", size=(0.16, 0.22, 0.15),
                            loc=arm_pos(0.90, 0.0, 0.0), rot=rot, bevel=0.008, bays_x=1, bays_y=2, add_windows=True)
        b.add_gothic_spire("steel", "brass", "win", base_r=0.062, total_h=0.28, loc=arm_pos(0.88, 0.0, 0.07), rot=rot)
        b.add_tapered_prism("brass", 0.08, 0.012, 0.12, segs=4,
                            loc=arm_pos(1.01, 0.0, 0.0), rot=(0.0, math.pi * 0.5, ang))
        b.add_pipe_run("brass", "steel", [arm_pos(0.88, 0.0, 0.34), arm_pos(0.88, 0.0, 0.44)], radius=0.005, segs=6)

    return b


BUILDERS = {
    "world-hive": build_world_hive,
    "world-forge": build_world_forge,
    "fortress-naval": build_fortress_naval,
    **EXTRA_BUILDERS,
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="", help="Comma-separated model IDs to build")
    parser.add_argument("--all", action="store_true", help="Build all registered models")
    parser.add_argument("--no-blend", action="store_true", help="Skip saving .blend files")
    args = parser.parse_args(argv)

    if args.only:
        targets = [x.strip() for x in args.only.split(",") if x.strip()]
    else:
        targets = list(BUILDERS.keys())

    unknown = [t for t in targets if t not in BUILDERS]
    if unknown:
        raise SystemExit(f"Unknown model IDs: {unknown}. Available: {list(BUILDERS.keys())}")

    results = []
    for mid in targets:
        clear_scene()
        builder = BUILDERS[mid]()
        res = finalize_and_export(
            builder,
            model_id=mid,
            out_dir=OUT_DIR,
            preview_dir=PREVIEW_DIR,
            blend_dir=None if args.no_blend else BLEND_DIR,
        )
        results.append(res)

    print("\n=== BUILD SUMMARY ===")
    total_kb = 0.0
    for r in results:
        kb = r["bytes"] / 1024.0
        total_kb += kb
        print(f"  {r['id']:22s} | tris={r['tris']:7,d} | size={kb:7.1f} KB | radius={r['radius']:.4f}")
    print(f"TOTAL SIZE: {total_kb/1024.0:.2f} MB ({len(results)} models)")


if __name__ == "__main__":
    main()
