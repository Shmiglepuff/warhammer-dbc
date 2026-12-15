# -*- coding: utf-8 -*-
"""
Remaining 10 canonical Warhammer 40k sector GLB model builders + blackhole-maw (backdrop-only).
Removed non-canon gate-mandeville; renamed beacon-astropathic -> citadel-navigator.
"""

import math
import random
import bmesh
import bpy
from mathutils import Euler, Vector

from _wh_lib import MultiPartMeshBuilder, make_banded_gas_mat, make_procedural_mat


def _surface_rot(n: Vector):
    return Vector((0.0, 0.0, 1.0)).rotation_difference(n.normalized()).to_euler("XYZ")


def _fib_sphere(count, seed=42):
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
# 4. HERO 4: world-shrine (Cardinal / Shrine World: basilica + pilgrim hubs + 2 orbital shrines)
# ---------------------------------------------------------------------------

def build_world_shrine():
    b = MultiPartMeshBuilder()

    # Dedicated 2048 surface atlas: marble continents, pale sacred stone & pilgrim roads
    m_marble = make_procedural_mat(
        "ShrineMarble",
        base_a=(0.74, 0.68, 0.56), base_b=(0.56, 0.49, 0.39),
        edge_col=(0.94, 0.88, 0.74),
        noise_scale=8.0, voronoi_scale=12.0, bevel_radius=0.012, edge_strength=0.45,
        panel_mix=0.22, grime_contrast=0.18,
        export_metallic=0.0, export_roughness=0.58, is_surface=True, seed=51.0,
    )
    m_stone = make_procedural_mat(
        "ShrineSanctumStone",
        base_a=(0.66, 0.60, 0.49), base_b=(0.48, 0.43, 0.34),
        edge_col=(0.92, 0.86, 0.72),
        noise_scale=16.0, voronoi_scale=16.0, bevel_radius=0.012, edge_strength=0.68,
        panel_mix=0.42, grime_contrast=0.18,
        export_metallic=0.0, export_roughness=0.66, is_surface=False, seed=52.0,
    )
    m_gold = make_procedural_mat(
        "ShrineGold",
        base_a=(0.86, 0.66, 0.28), base_b=(0.58, 0.42, 0.16),
        edge_col=(1.0, 0.90, 0.56),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.010, edge_strength=0.84,
        panel_mix=0.40, grime_contrast=0.16,
        export_metallic=1.0, export_roughness=0.24, is_surface=False, seed=53.0,
    )
    m_win = make_procedural_mat(
        "ShrineStainedGlass",
        base_a=(1.0, 0.76, 0.32), base_b=(0.90, 0.50, 0.16),
        edge_col=(1.0, 0.90, 0.58),
        emissive_col=(1.0, 0.66, 0.20), emissive_strength=1.50,
        export_metallic=0.0, export_roughness=0.24, is_surface=False, seed=54.0,
    )

    b.bm_for("marble", m_marble)
    b.bm_for("stone", m_stone)
    b.bm_for("gold", m_gold)
    b.bm_for("win", m_win)

    b.add_uv_sphere("marble", r=0.66, u_segs=128, v_segs=64)

    # Monumental Polar Ecclesiarchy Basilica: cruciform nave + transept + flying buttresses + rose window + twin bell towers
    b.add_cylinder("stone", 0.28, 0.10, segs=16, loc=(0, 0, 0.63))
    b.add_cylinder("gold", 0.29, 0.025, segs=16, loc=(0, 0, 0.68))
    # Cruciform nave & transept
    b.add_paneled_box("stone", "gold", "win", size=(0.44, 0.16, 0.14), loc=(0, 0, 0.73), bevel=0.008, bays_x=5, bays_y=1, add_windows=True)
    b.add_paneled_box("stone", "gold", "win", size=(0.16, 0.38, 0.14), loc=(0, 0, 0.73), bevel=0.008, bays_x=1, bays_y=4, add_windows=True)
    b.add_gothic_arch_row("stone", "gold", "win", length=0.38, height=0.12, depth=0.04, bays=4, loc=(0, 0.10, 0.73))
    b.add_gothic_arch_row("stone", "gold", "win", length=0.38, height=0.12, depth=0.04, bays=4, loc=(0, -0.10, 0.73))
    # Stained glass rose window medallions on nave ends
    for sx in (-0.225, 0.225):
        b.add_cylinder("gold", 0.055, 0.02, segs=16, loc=(sx, 0, 0.74), rot=(0, math.pi * 0.5, 0))
        b.add_cylinder("win", 0.042, 0.024, segs=16, loc=(sx, 0, 0.74), rot=(0, math.pi * 0.5, 0))
    # Central Cathedral Spire + 6 flanking bell-tower spires
    b.add_gothic_spire("stone", "gold", "win", base_r=0.135, total_h=0.52, loc=(0, 0, 0.76))
    for k in range(6):
        ang = k * (math.tau / 6.0)
        n = Vector((math.cos(ang) * 0.34, math.sin(ang) * 0.34, 0.94)).normalized()
        b.add_gothic_spire("stone", "gold", "win", base_r=0.048, total_h=0.24, loc=n * 0.64, rot=_surface_rot(n))

    # 6 Pilgrim Sanctuary Clusters embedded into marble surface (connected by gold causeways)
    rng = random.Random(508)
    sanctuary_centers = [
        Vector((0.88, 0.22, 0.26)).normalized(),
        Vector((-0.82, 0.38, 0.22)).normalized(),
        Vector((0.18, -0.88, 0.20)).normalized(),
        Vector((-0.55, -0.68, -0.30)).normalized(),
        Vector((0.68, -0.35, -0.45)).normalized(),
        Vector((0.05, 0.86, -0.32)).normalized(),
    ]
    for c_n in sanctuary_centers:
        up_ref = Vector((0, 0, 1)) if abs(c_n.z) < 0.9 else Vector((1, 0, 0))
        t1 = c_n.cross(up_ref).normalized()
        t2 = c_n.cross(t1).normalized()
        embed_r = 0.66 - 0.024
        for j in range(14):
            dist_frac = 0.0 if j == 0 else (rng.random() ** 0.75)
            phi = (j * 2.39996) + rng.uniform(-0.2, 0.2)
            theta = dist_frac * 0.16
            n = (c_n * math.cos(theta) + (t1 * math.cos(phi) + t2 * math.sin(phi)) * math.sin(theta)).normalized()
            rot = _surface_rot(n)
            br = 0.042 if j == 0 else rng.uniform(0.016, 0.028)
            bh = 0.16 if j == 0 else rng.uniform(0.055, 0.105)
            b.add_gothic_spire("stone", "gold", "win", base_r=br, total_h=bh, loc=n * embed_r, rot=rot, add_windows=(j < 5))

    # NO golden halo ring! Instead: 2 Orbital Vox-Shrine Stations (matches "Колокол Веры")
    for k, (ang, z_off) in enumerate([(0.65, 0.12), (3.80, -0.14)]):
        ca, sa = math.cos(ang), math.sin(ang)
        p = Vector((0.89 * ca, 0.89 * sa, z_off))
        rot = (0.0, 0.0, ang)
        b.add_paneled_box("stone", "gold", "win", size=(0.14, 0.10, 0.08), loc=p, rot=rot, bevel=0.005, bays_x=2, bays_y=1, add_windows=True)
        b.add_gothic_spire("stone", "gold", "win", base_r=0.040, total_h=0.18, loc=p + Vector((0, 0, 0.03)), rot=rot)
        b.add_tapered_prism("gold", 0.028, 0.0, 0.12, segs=6, loc=p - Vector((0, 0, 0.08)), rot=(math.pi, 0, ang))
        b.add_truss("gold", p, p - Vector((0.08 * ca, 0.08 * sa, 0)), width=0.022, depth=0.020, bays=3, bar_r=0.003)

    return b


# ---------------------------------------------------------------------------
# 5. world-tomb (Dormant Necron Tomb World: barren slate + carved green channels + 3 Monoliths)
# ---------------------------------------------------------------------------

def build_world_tomb():
    b = MultiPartMeshBuilder()

    # Dedicated 2048 surface atlas: barren lifeless slate/obsidian (NOT glowing circuit grid everywhere!)
    m_crust = make_procedural_mat(
        "TombBarrenCrust",
        base_a=(0.13, 0.14, 0.15), base_b=(0.06, 0.07, 0.08),
        edge_col=(0.24, 0.30, 0.28),
        noise_scale=9.0, voronoi_scale=12.0, bevel_radius=0.010, edge_strength=0.45,
        panel_mix=0.20, grime_contrast=0.22,
        export_metallic=0.22, export_roughness=0.78, is_surface=True, seed=41.0,
    )
    m_blackstone = make_procedural_mat(
        "TombBlackstone",
        base_a=(0.12, 0.15, 0.14), base_b=(0.05, 0.07, 0.06),
        edge_col=(0.28, 0.56, 0.42),
        noise_scale=18.0, voronoi_scale=16.0, bevel_radius=0.010, edge_strength=0.78,
        panel_mix=0.52, grime_contrast=0.16,
        export_metallic=0.82, export_roughness=0.32, is_surface=False, seed=42.0,
    )
    m_gauss = make_procedural_mat(
        "TombDormantGauss",
        base_a=(0.12, 0.82, 0.40), base_b=(0.05, 0.48, 0.22),
        edge_col=(0.45, 0.96, 0.65),
        emissive_col=(0.08, 0.72, 0.32), emissive_strength=1.15,  # Dim dormant emerald glow
        export_metallic=0.0, export_roughness=0.26, is_surface=False, seed=43.0,
    )

    b.bm_for("crust", m_crust)
    b.bm_for("stone", m_blackstone)
    b.bm_for("gauss", m_gauss)

    # Barren lifeless crust with geometrically carved tomb trenches (vertex displacement along angular channels!)
    verts = b.add_uv_sphere("crust", r=0.67, u_segs=128, v_segs=64)
    for v in verts:
        p = v.co
        n = p.normalized()
        # Subtle ancient planetary ridges & craters
        disp = 0.016 * math.sin(n.x * 5.0 + n.y * 3.0) * math.cos(n.z * 4.5)
        # Angular dormant trench channels along geometric bands
        band1 = abs(abs(n.x + n.y * 0.5) - 0.42)
        band2 = abs(abs(n.z - n.x * 0.35) - 0.36)
        if band1 < 0.025 or band2 < 0.025:
            disp -= 0.022
        v.co = p + n * disp

    # Recessed glowing emerald circuit conduits nestled ONLY inside the carved geometric trenches
    for lat in (-0.36, 0.36):
        r_lat = math.sqrt(max(0.05, 1.0 - lat * lat)) * 0.658
        z_lat = lat * 0.658
        b.add_ring_band("gauss", r_in=r_lat - 0.008, r_out=r_lat + 0.008, thickness=0.012, segs=64, loc=(0, 0, z_lat))
    for k in range(4):
        ang = k * (math.pi * 0.5) + 0.3
        b.add_ring_band("gauss", r_in=0.652, r_out=0.664, thickness=0.010, segs=64, rot=(math.pi * 0.5, 0, ang))

    # Grand Stepped Necropolis Ziggurat on +Z pole
    for tier, (rb, rt, h, zc) in enumerate([
        (0.24, 0.19, 0.09, 0.67),
        (0.18, 0.13, 0.09, 0.75),
        (0.12, 0.05, 0.13, 0.85),
    ]):
        b.add_tapered_prism("stone", rb, rt, h, segs=4, loc=(0, 0, zc))
        b.add_cylinder("gauss", rb * 0.94, 0.012, segs=4, loc=(0, 0, zc - h * 0.42))
    b.add_tapered_prism("gauss", 0.042, 0.0, 0.08, segs=4, loc=(0, 0, 0.94))

    # 8 Stepped Necrontyr Pyramid Vaults & Obelisk Clusters sunk cleanly into dead rock
    rng = random.Random(409)
    for c_n in [n for n in _fib_sphere(16, seed=404) if abs(n.z) < 0.68][:8]:
        up_ref = Vector((0, 0, 1)) if abs(c_n.z) < 0.9 else Vector((1, 0, 0))
        t1 = c_n.cross(up_ref).normalized()
        t2 = c_n.cross(t1).normalized()
        embed_r = 0.67 - 0.025
        for j in range(6):
            theta = 0.0 if j == 0 else rng.uniform(0.05, 0.13)
            phi = (j / 6.0) * math.tau + rng.uniform(-0.2, 0.2)
            n = (c_n * math.cos(theta) + (t1 * math.cos(phi) + t2 * math.sin(phi)) * math.sin(theta)).normalized()
            rot = _surface_rot(n)
            pr = 0.058 if j == 0 else rng.uniform(0.020, 0.034)
            ph = 0.11 if j == 0 else rng.uniform(0.045, 0.090)
            b.add_tapered_prism("stone", pr, pr * 0.35, ph * 0.6, segs=4, loc=n * (embed_r + ph * 0.30), rot=rot)
            b.add_tapered_prism("stone", pr * 0.32, pr * 0.12, ph * 0.45, segs=4, loc=n * (embed_r + ph * 0.78), rot=rot)
            if j % 2 == 0:
                b.add_tapered_prism("gauss", pr * 0.22, 0.0, ph * 0.20, segs=4, loc=n * (embed_r + ph * 1.05), rot=rot)

    # 3 Detailed Floating Necron Monoliths with recessed Eternity Gates & Power Crystals
    for k in range(3):
        ang = k * (math.tau / 3.0) + 0.35
        mp = Vector((math.cos(ang) * 0.88, math.sin(ang) * 0.88, 0.14 * math.sin(k * 2.1 + 0.5)))
        mrot = (0.08 * math.sin(k), -0.06 * math.cos(k), ang + 0.4)
        # Main stepped obelisk hull + 4 corner ribs + Eternity Gate portal recess + crystal apex
        b.add_tapered_prism("stone", 0.082, 0.042, 0.22, segs=4, loc=mp, rot=mrot)
        b.add_tapered_prism("stone", 0.048, 0.024, 0.07, segs=4, loc=mp + Vector((0, 0, 0.14)), rot=mrot)
        b.add_tapered_prism("gauss", 0.022, 0.0, 0.06, segs=4, loc=mp + Vector((0, 0, 0.20)), rot=mrot)
        b.add_box("gauss", (0.072, 0.072, 0.085), loc=mp - Vector((0, 0, 0.02)), rot=mrot)

    return b


# ---------------------------------------------------------------------------
# 6. gasgiant-ringed (UV 128x64 banded gas giant + 4 rings + cratered moon + Arco-Refinery)
# ---------------------------------------------------------------------------

def build_gasgiant_ringed():
    b = MultiPartMeshBuilder()

    m_gas = make_banded_gas_mat(
        "GasGiantBands",
        col_a=(0.14, 0.16, 0.34),
        col_b=(0.30, 0.26, 0.50),
        col_c=(0.56, 0.42, 0.56),
        storm_col=(0.82, 0.56, 0.42),
        is_surface=True,
    )
    m_ring_a = make_procedural_mat(
        "GasRingInner",
        base_a=(0.56, 0.52, 0.62), base_b=(0.38, 0.35, 0.44),
        edge_col=(0.74, 0.70, 0.80),
        noise_scale=28.0, voronoi_scale=24.0, edge_strength=0.35, panel_mix=0.20, grime_contrast=0.20,
        export_metallic=0.10, export_roughness=0.68, double_sided=True, is_surface=False, seed=61.0,
    )
    m_ring_b = make_procedural_mat(
        "GasRingOuter",
        base_a=(0.44, 0.46, 0.58), base_b=(0.30, 0.32, 0.42),
        edge_col=(0.66, 0.68, 0.78),
        noise_scale=34.0, voronoi_scale=30.0, edge_strength=0.32, panel_mix=0.20, grime_contrast=0.20,
        export_metallic=0.10, export_roughness=0.72, double_sided=True, is_surface=False, seed=62.0,
    )
    m_moon = make_procedural_mat(
        "GasMoonRock",
        base_a=(0.34, 0.33, 0.38), base_b=(0.22, 0.21, 0.25),
        edge_col=(0.54, 0.52, 0.58),
        noise_scale=14.0, voronoi_scale=10.0, edge_strength=0.45, panel_mix=0.12, grime_contrast=0.22,
        export_metallic=0.0, export_roughness=0.84, is_surface=True, seed=63.0,
    )
    m_ref = make_procedural_mat(
        "ArcoRefineryBrass",
        base_a=(0.72, 0.52, 0.24), base_b=(0.45, 0.32, 0.14),
        edge_col=(0.94, 0.78, 0.46),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.008, edge_strength=0.78,
        export_metallic=0.92, export_roughness=0.32, is_surface=False, seed=64.0,
    )

    b.bm_for("gas", m_gas)
    b.bm_for("ring_a", m_ring_a)
    b.bm_for("ring_b", m_ring_b)
    b.bm_for("moon", m_moon)
    b.bm_for("ref", m_ref)

    tilt = (math.radians(18.0), math.radians(-14.0), 0.0)
    tmat = Euler(tilt, "XYZ").to_matrix()

    # High-res oblate gas giant (128x64)
    b.add_uv_sphere("gas", r=0.52, u_segs=128, v_segs=64, rot=tilt, scale=(1.0, 1.0, 0.93))

    # 4 crisp concentric rings with clear Cassini gaps + embedded ringlet ice boulders
    b.add_ring_band("ring_a", r_in=0.63, r_out=0.73, thickness=0.008, segs=96, rot=tilt)
    b.add_ring_band("ring_b", r_in=0.75, r_out=0.88, thickness=0.009, segs=96, rot=tilt)
    b.add_ring_band("ring_a", r_in=0.905, r_out=0.975, thickness=0.007, segs=96, rot=tilt)
    b.add_ring_band("ring_b", r_in=0.995, r_out=1.035, thickness=0.006, segs=96, rot=tilt)

    # Ringlet asteroids along ring gap
    rng = random.Random(606)
    for k in range(32):
        ang = k * (math.tau / 32.0) + rng.uniform(-0.08, 0.08)
        rr = rng.uniform(0.89, 0.99)
        rp = tmat @ Vector((rr * math.cos(ang), rr * math.sin(ang), rng.uniform(-0.01, 0.01)))
        b.add_icosphere("moon", r=rng.uniform(0.008, 0.016), subdiv=1, loc=rp)

    # Orbiting Cratered Moon
    moon_center = tmat @ Vector((0.80, -0.44, 0.25))
    m_verts = b.add_icosphere("moon", r=0.115, subdiv=4, loc=moon_center)
    craters = [
        (moon_center + Vector((0.08, -0.05, 0.05)), 0.055, 0.022),
        (moon_center + Vector((-0.06, -0.08, -0.02)), 0.048, 0.018),
        (moon_center + Vector((0.02, 0.07, 0.06)), 0.042, 0.016),
    ]
    for v in m_verts:
        n = (v.co - moon_center).normalized()
        for cp, cr, cd in craters:
            d = (v.co - cp).length
            if d < cr:
                t = d / cr
                v.co -= n * ((1.0 - t * t) * cd)

    # Small Mechanicus Arco-Refinery harvesting gas giant atmosphere
    ref_p = tmat @ Vector((-0.66, 0.36, 0.14))
    b.add_paneled_box("ref", None, None, size=(0.085, 0.085, 0.05), loc=ref_p, rot=tilt, bevel=0.004, bays_x=2, bays_y=2)
    b.add_tapered_prism("ref", 0.028, 0.005, 0.09, segs=6, loc=ref_p + tmat @ Vector((0, 0, -0.06)), rot=tilt)
    b.add_gothic_spire("ref", "ref", None, base_r=0.022, total_h=0.09, loc=ref_p + tmat @ Vector((0, 0, 0.02)), rot=tilt, add_windows=False)

    return b


# ---------------------------------------------------------------------------
# 7. star-binary (Binary Stars + Arc of Ancient Gothic Cruiser Wrecks & Asteroid Debris — NO ring!)
# ---------------------------------------------------------------------------

def build_star_binary():
    b = MultiPartMeshBuilder()

    m_red = make_procedural_mat(
        "BinaryRedStar",
        base_a=(1.0, 0.22, 0.04), base_b=(0.76, 0.08, 0.02),
        edge_col=(1.0, 0.48, 0.16),
        emissive_col=(1.0, 0.18, 0.03), emissive_strength=1.35, emissive_pattern="star_plasma",
        export_metallic=0.0, export_roughness=0.40, is_surface=True, seed=71.0,
    )
    m_blue = make_procedural_mat(
        "BinaryBlueStar",
        base_a=(0.30, 0.70, 1.0), base_b=(0.12, 0.42, 0.88),
        edge_col=(0.68, 0.90, 1.0),
        emissive_col=(0.26, 0.66, 1.0), emissive_strength=1.40, emissive_pattern="star_plasma",
        export_metallic=0.0, export_roughness=0.35, is_surface=True, seed=72.0,
    )
    m_wreck = make_procedural_mat(
        "BinaryWreckSteel",
        base_a=(0.22, 0.24, 0.28), base_b=(0.11, 0.10, 0.12),
        edge_col=(0.54, 0.56, 0.62),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.010, edge_strength=0.76,
        panel_mix=0.52, grime_contrast=0.22,
        export_metallic=0.82, export_roughness=0.48, is_surface=False, seed=73.0,
    )
    m_brass = make_procedural_mat(
        "BinaryWreckBrass",
        base_a=(0.68, 0.48, 0.22), base_b=(0.40, 0.27, 0.12),
        edge_col=(0.90, 0.72, 0.42),
        noise_scale=18.0, voronoi_scale=16.0, bevel_radius=0.008, edge_strength=0.78,
        export_metallic=0.95, export_roughness=0.36, is_surface=False, seed=74.0,
    )
    m_rock = make_procedural_mat(
        "BinaryDebrisRock",
        base_a=(0.24, 0.22, 0.20), base_b=(0.14, 0.13, 0.12),
        edge_col=(0.42, 0.39, 0.36),
        noise_scale=14.0, voronoi_scale=8.0, edge_strength=0.45, panel_mix=0.12,
        export_metallic=0.0, export_roughness=0.86, is_surface=False, seed=75.0,
    )

    b.bm_for("red", m_red)
    b.bm_for("blue", m_blue)
    b.bm_for("wreck", m_wreck)
    b.bm_for("brass", m_brass)
    b.bm_for("rock", m_rock)

    # High-res binary star spheres
    b.add_uv_sphere("red", r=0.28, u_segs=72, v_segs=40, loc=(-0.24, 0.04, 0.0))
    b.add_uv_sphere("blue", r=0.20, u_segs=64, v_segs=36, loc=(0.28, -0.05, 0.0))

    # NO sci-fi harvester ring! Instead: Battlefield Wreckage & Asteroid Debris Belt (Thramas / Dusk Shard)
    rng = random.Random(707)
    tilt = (math.radians(16.0), math.radians(-10.0), 0.0)
    tmat = Euler(tilt, "XYZ").to_matrix()

    # 8 Shattered Imperial Gothic Cruiser Hull Fragments with exposed girder trusses & broken spires
    for k in range(8):
        ang = k * (math.tau / 8.0) + rng.uniform(-0.18, 0.18)
        rr = rng.uniform(0.68, 0.90)
        wp = tmat @ Vector((rr * math.cos(ang), rr * math.sin(ang), rng.uniform(-0.08, 0.08)))
        wrot = (rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), ang + rng.uniform(-0.8, 0.8))
        sc = rng.uniform(0.75, 1.15)
        b.add_paneled_box("wreck", "brass", None, size=(0.20 * sc, 0.075 * sc, 0.060 * sc),
                            loc=wp, rot=wrot, bevel=0.004, bays_x=3, bays_y=1, add_windows=False)
        if k % 2 == 0:
            # Broken gothic prow / cathedral bridge fragment
            b.add_tapered_prism("brass", 0.045 * sc, 0.008, 0.10 * sc, segs=4, loc=wp + Vector((0, 0, 0.04)), rot=wrot)
            b.add_truss("wreck", wp, wp + Vector((0.14 * sc * math.cos(ang), 0.14 * sc * math.sin(ang), 0.04)),
                        width=0.025, depth=0.022, bays=3, bar_r=0.0035)
        else:
            b.add_gothic_spire("wreck", "brass", None, base_r=0.026 * sc, total_h=0.11 * sc, loc=wp, rot=wrot, add_windows=False)

    # 36 Jagged Asteroid & Armor Debris Chunks scattered through the belt
    for k in range(36):
        ang = k * (math.tau / 36.0) + rng.uniform(-0.15, 0.15)
        rr = rng.uniform(0.58, 0.96)
        ap = tmat @ Vector((rr * math.cos(ang), rr * math.sin(ang), rng.uniform(-0.12, 0.12)))
        arot = (rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3))
        verts = b.add_icosphere("rock", r=rng.uniform(0.020, 0.048), subdiv=2, loc=ap, rot=arot,
                                scale=(rng.uniform(0.7, 1.4), rng.uniform(0.7, 1.3), rng.uniform(0.6, 1.2)))
        for v in verts:
            v.co += (v.co - ap) * (0.22 * math.sin(v.co.x * 24.0 + k))

    return b


# ---------------------------------------------------------------------------
# 8. citadel-navigator (Navis Nobilite Navigator Citadel w/ Third Eye emblem & Gothic Tower)
# ---------------------------------------------------------------------------

def build_citadel_navigator():
    b = MultiPartMeshBuilder()

    m_steel = make_procedural_mat(
        "NavCitadelSteel",
        base_a=(0.24, 0.27, 0.34), base_b=(0.14, 0.16, 0.22),
        edge_col=(0.64, 0.70, 0.80),
        noise_scale=22.0, voronoi_scale=18.0, bevel_radius=0.010, edge_strength=0.80,
        panel_mix=0.56, grime_contrast=0.18,
        export_metallic=0.86, export_roughness=0.36, is_surface=False, seed=81.0,
    )
    m_gold = make_procedural_mat(
        "NavCitadelGold",
        base_a=(0.84, 0.64, 0.28), base_b=(0.54, 0.39, 0.15),
        edge_col=(1.0, 0.88, 0.56),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.008, edge_strength=0.84,
        panel_mix=0.42, grime_contrast=0.16,
        export_metallic=1.0, export_roughness=0.25, is_surface=False, seed=82.0,
    )
    m_stone = make_procedural_mat(
        "NavCitadelStone",
        base_a=(0.36, 0.35, 0.38), base_b=(0.24, 0.23, 0.26),
        edge_col=(0.62, 0.60, 0.66),
        noise_scale=16.0, voronoi_scale=14.0, bevel_radius=0.010, edge_strength=0.65,
        export_metallic=0.0, export_roughness=0.72, is_surface=False, seed=83.0,
    )
    m_win = make_procedural_mat(
        "NavCitadelWindows",
        base_a=(1.0, 0.74, 0.30), base_b=(0.90, 0.52, 0.16),
        edge_col=(1.0, 0.88, 0.56),
        emissive_col=(1.0, 0.64, 0.20), emissive_strength=1.45,
        export_metallic=0.0, export_roughness=0.25, is_surface=False, seed=84.0,
    )
    m_eye = make_procedural_mat(
        "NavThirdEye",
        base_a=(0.45, 0.82, 1.0), base_b=(0.18, 0.50, 0.90),
        edge_col=(0.85, 0.95, 1.0),
        emissive_col=(0.35, 0.78, 1.0), emissive_strength=1.55,
        export_metallic=0.0, export_roughness=0.20, is_surface=False, seed=85.0,
    )

    b.bm_for("steel", m_steel)
    b.bm_for("gold", m_gold)
    b.bm_for("stone", m_stone)
    b.bm_for("win", m_win)
    b.bm_for("eye", m_eye)

    # Central Stepped Gothic Observatory Keep + Deep Void Keel
    b.add_cylinder("steel", 0.26, 0.32, segs=12, loc=(0, 0, -0.02))
    b.add_cylinder("gold", 0.28, 0.04, segs=12, loc=(0, 0, 0.12))
    b.add_cylinder("gold", 0.28, 0.04, segs=12, loc=(0, 0, -0.16))
    b.add_tapered_prism("steel", 0.22, 0.05, 0.42, segs=12, loc=(0, 0, -0.39))
    b.add_tapered_prism("gold", 0.05, 0.008, 0.26, segs=8, loc=(0, 0, -0.72))

    # Upper Tiered Sanctuary & Auspex Dome
    b.add_paneled_box("stone", "gold", "win", size=(0.30, 0.30, 0.24), loc=(0, 0, 0.24), bevel=0.008, bays_x=3, bays_y=3, add_windows=True)
    b.add_uv_sphere("gold", r=0.145, u_segs=32, v_segs=18, loc=(0, 0, 0.38))
    b.add_tapered_prism("gold", 0.045, 0.005, 0.38, segs=8, loc=(0, 0, 0.68))

    # 4 Gothic Buttress Wings + Docking Piers + Arched Galleries
    for k in range(4):
        ang = k * (math.pi * 0.5)
        ca, sa = math.cos(ang), math.sin(ang)
        rot = (0.0, 0.0, ang)
        b.add_paneled_box("steel", "gold", "win", size=(0.24, 0.12, 0.26), loc=(ca * 0.28, sa * 0.28, -0.02),
                            rot=rot, bevel=0.006, bays_x=2, bays_y=1, add_windows=True)
        b.add_gothic_spire("stone", "gold", "win", base_r=0.052, total_h=0.28, loc=(ca * 0.34, sa * 0.34, 0.11), rot=rot)
        b.add_truss("steel", (ca * 0.22, sa * 0.22, -0.14), (ca * 0.42, sa * 0.42, -0.08), width=0.032, depth=0.026, bays=3, bar_r=0.004)
        # Navis Nobilite Third Eye Relief Crest mounted on each outer wing face
        crest_p = (ca * 0.415, sa * 0.415, 0.02)
        b.add_cylinder("gold", 0.056, 0.018, segs=16, loc=crest_p, rot=(0, math.pi * 0.5, ang))
        b.add_box("eye", (0.014, 0.068, 0.028), loc=(ca * 0.424, sa * 0.424, 0.02), rot=rot)
        b.add_cylinder("steel", 0.016, 0.022, segs=12, loc=(ca * 0.428, sa * 0.428, 0.02), rot=(0, math.pi * 0.5, ang))

        # Swept Sensor Relay Antenna Masts
        b.add_pipe_run("gold", "steel", [(ca * 0.18, sa * 0.18, 0.36), (ca * 0.28, sa * 0.28, 0.58)], radius=0.007, segs=6)

    # Twin Outer Auspex Ring-Frames (high-segment crisp geometry, NO glowing psi-ball!)
    b.add_ring_band("steel", r_in=0.38, r_out=0.45, thickness=0.030, segs=64, loc=(0, 0, -0.14))
    b.add_ring_band("gold", r_in=0.445, r_out=0.465, thickness=0.022, segs=64, loc=(0, 0, -0.14))
    for k in range(8):
        ang = k * (math.tau / 8.0) + math.pi / 8.0
        b.add_tapered_prism("gold", 0.016, 0.0, 0.12, segs=6, loc=(0.43 * math.cos(ang), 0.43 * math.sin(ang), -0.08))

    return b


# ---------------------------------------------------------------------------
# 9. dock-void (Imperial Orbital Shipyard: paneled horseshoe + gantry trusses + cruiser in berth)
# ---------------------------------------------------------------------------

def build_dock_void():
    b = MultiPartMeshBuilder()

    m_steel = make_procedural_mat(
        "DockSteel",
        base_a=(0.24, 0.27, 0.33), base_b=(0.14, 0.16, 0.20),
        edge_col=(0.62, 0.68, 0.78),
        noise_scale=22.0, voronoi_scale=18.0, bevel_radius=0.010, edge_strength=0.80,
        panel_mix=0.56, grime_contrast=0.18,
        export_metallic=0.86, export_roughness=0.38, is_surface=False, seed=91.0,
    )
    m_brass = make_procedural_mat(
        "DockBrass",
        base_a=(0.76, 0.56, 0.24), base_b=(0.48, 0.34, 0.14),
        edge_col=(0.98, 0.84, 0.50),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.008, edge_strength=0.82,
        panel_mix=0.44, grime_contrast=0.16,
        export_metallic=1.0, export_roughness=0.28, is_surface=False, seed=92.0,
    )
    m_win = make_procedural_mat(
        "DockLights",
        base_a=(1.0, 0.72, 0.28), base_b=(0.90, 0.48, 0.14),
        edge_col=(1.0, 0.88, 0.54),
        emissive_col=(1.0, 0.64, 0.18), emissive_strength=1.55,
        export_metallic=0.0, export_roughness=0.25, is_surface=False, seed=93.0,
    )
    m_eng = make_procedural_mat(
        "DockEngines",
        base_a=(0.28, 0.80, 1.0), base_b=(0.10, 0.44, 0.82),
        edge_col=(0.76, 0.96, 1.0),
        emissive_col=(0.24, 0.74, 1.0), emissive_strength=1.75,
        export_metallic=0.0, export_roughness=0.20, is_surface=False, seed=94.0,
    )

    b.bm_for("steel", m_steel)
    b.bm_for("brass", m_brass)
    b.bm_for("win", m_win)
    b.bm_for("eng", m_eng)

    # Horseshoe Void-Dock Arc (250 deg, high-segment smooth curves)
    arc_deg = 250.0
    arc_rad = math.radians(arc_deg)
    start_ang = math.radians(-125.0)
    b.add_ring_band("steel", r_in=0.66, r_out=0.88, thickness=0.14, segs=64, rot=(0, 0, start_ang), arc=arc_rad)
    b.add_ring_band("brass", r_in=0.645, r_out=0.675, thickness=0.16, segs=64, rot=(0, 0, start_ang), arc=arc_rad)
    b.add_ring_band("brass", r_in=0.875, r_out=0.905, thickness=0.08, segs=64, rot=(0, 0, start_ang), arc=arc_rad)

    # 10 Paneled Gantry Bastions, Lattice Crane Trusses, Supply Conduits & Lit Bays
    for k in range(10):
        ang = start_ang + (k / 9.0) * arc_rad
        ca, sa = math.cos(ang), math.sin(ang)
        p = Vector((0.77 * ca, 0.77 * sa, 0.03))
        b.add_paneled_box("steel", "brass", "win", size=(0.24, 0.11, 0.22), loc=p, rot=(0, 0, ang),
                            bevel=0.006, bays_x=2, bays_y=1, add_windows=True)
        b.add_tapered_prism("brass", 0.032, 0.0, 0.12, segs=6, loc=(0.82 * ca, 0.82 * sa, 0.20), rot=(0, 0, ang))
        # Inward lattice crane truss reaching over the drydock bay
        b.add_truss("steel", (0.68 * ca, 0.68 * sa, 0.13), (0.38 * ca, 0.38 * sa, 0.11),
                    width=0.034, depth=0.028, bays=4, bar_r=0.004)
        b.add_box("win", (0.04, 0.04, 0.035), loc=(0.38 * ca, 0.38 * sa, 0.09), rot=(0, 0, ang))
        if k < 9:
            ang2 = start_ang + ((k + 1) / 9.0) * arc_rad
            ca2, sa2 = math.cos(ang2), math.sin(ang2)
            b.add_pipe_run("brass", "steel", [(0.74 * ca, 0.74 * sa, 0.14), (0.74 * ca2, 0.74 * sa2, 0.14)], radius=0.008, segs=6)

    # Detailed Imperial Cruiser in Drydock (armored prow ram, cathedral bridge, window rows, plasma thrusters)
    b.add_paneled_box("steel", "brass", "win", size=(0.66, 0.13, 0.11), loc=(0.04, 0.0, 0.0),
                        bevel=0.007, bays_x=6, bays_y=1, add_windows=True, win_z_frac=0.30)
    b.add_tapered_prism("brass", 0.088, 0.012, 0.20, segs=4, loc=(0.46, 0.0, 0.0), rot=(0, math.pi * 0.5, 0))
    b.add_paneled_box("brass", "steel", "win", size=(0.22, 0.09, 0.085), loc=(-0.10, 0.0, 0.08),
                        bevel=0.005, bays_x=3, bays_y=1, add_windows=True)
    b.add_gothic_spire("steel", "brass", "win", base_r=0.038, total_h=0.20, loc=(-0.12, 0.0, 0.12))
    b.add_truss("steel", (-0.18, -0.09, -0.05), (0.18, -0.09, -0.05), width=0.025, depth=0.025, bays=5, bar_r=0.0035)
    b.add_truss("steel", (-0.18, 0.09, -0.05), (0.18, 0.09, -0.05), width=0.025, depth=0.025, bays=5, bar_r=0.0035)
    for ey in (-0.04, 0.0, 0.04):
        b.add_cylinder("eng", 0.022, 0.045, segs=10, loc=(-0.31, ey, 0.0), rot=(0, math.pi * 0.5, 0))

    return b


# ---------------------------------------------------------------------------
# 10. outpost-asteroid (Subdiv-5 cratered asteroid w/ dedicated 2048 rock texture + citadel & hangar)
# ---------------------------------------------------------------------------

def build_outpost_asteroid():
    b = MultiPartMeshBuilder()

    # Dedicated 2048 surface atlas for rock boulder (no Voronoi tiling!)
    m_rock = make_procedural_mat(
        "AsteroidRock",
        base_a=(0.26, 0.23, 0.20), base_b=(0.15, 0.13, 0.11),
        edge_col=(0.44, 0.40, 0.36),
        noise_scale=10.0, voronoi_scale=8.0, bevel_radius=0.012, edge_strength=0.45,
        panel_mix=0.05, grime_contrast=0.22,
        export_metallic=0.0, export_roughness=0.88, is_surface=True, seed=101.0,
    )
    m_steel = make_procedural_mat(
        "OutpostSteel",
        base_a=(0.24, 0.26, 0.31), base_b=(0.14, 0.16, 0.19),
        edge_col=(0.58, 0.62, 0.70),
        noise_scale=20.0, voronoi_scale=18.0, bevel_radius=0.010, edge_strength=0.80,
        panel_mix=0.55, grime_contrast=0.18,
        export_metallic=0.84, export_roughness=0.40, is_surface=False, seed=102.0,
    )
    m_brass = make_procedural_mat(
        "OutpostBrass",
        base_a=(0.74, 0.55, 0.24), base_b=(0.46, 0.33, 0.13),
        edge_col=(0.94, 0.78, 0.46),
        noise_scale=18.0, voronoi_scale=16.0, bevel_radius=0.008, edge_strength=0.82,
        export_metallic=1.0, export_roughness=0.30, is_surface=False, seed=103.0,
    )
    m_win = make_procedural_mat(
        "OutpostLights",
        base_a=(1.0, 0.68, 0.22), base_b=(0.88, 0.44, 0.12),
        edge_col=(1.0, 0.84, 0.44),
        emissive_col=(1.0, 0.58, 0.16), emissive_strength=1.60,
        export_metallic=0.0, export_roughness=0.26, is_surface=False, seed=104.0,
    )

    b.bm_for("rock", m_rock)
    b.bm_for("steel", m_steel)
    b.bm_for("brass", m_brass)
    b.bm_for("win", m_win)

    # High-res subdiv-5 displaced boulder (~20,480 tris) with 6 realistic impact craters
    verts = b.add_icosphere("rock", r=0.66, subdiv=5, scale=(1.18, 0.92, 0.82))
    craters = [
        (Vector((0.42, 0.32, 0.22)), 0.26, 0.11),
        (Vector((-0.50, -0.22, 0.14)), 0.30, 0.13),
        (Vector((0.12, -0.54, -0.18)), 0.24, 0.10),
        (Vector((-0.20, 0.40, -0.34)), 0.22, 0.09),
        (Vector((-0.44, 0.26, 0.28)), 0.20, 0.08),
        (Vector((0.26, 0.44, -0.14)), 0.22, 0.09),
    ]
    for v in verts:
        p = v.co
        disp = (
            0.10 * math.sin(p.x * 4.2 + 0.5) * math.cos(p.y * 3.8 - 0.3)
            + 0.06 * math.sin(p.z * 5.7 + p.x * 3.1)
            + 0.03 * math.cos(p.y * 8.4 - p.z * 6.2)
            + 0.015 * math.sin(p.x * 13.0 + p.y * 11.0)
        )
        n = p.normalized()
        p += n * disp
        for c_pos, c_rad, c_depth in craters:
            d = (p - c_pos).length
            if d < c_rad:
                t = d / c_rad
                bowl = (1.0 - t * t) * c_depth
                rim = math.exp(-((t - 0.88) ** 2) / 0.022) * (c_depth * 0.34)
                p -= n * (bowl - rim)

    # Embedded Gothic Citadel Bastion sunk deep into top rocky ridge (no protruding square base!)
    b.add_paneled_box("steel", "brass", "win", size=(0.30, 0.24, 0.24), loc=(-0.10, 0.04, 0.46), bevel=0.008, bays_x=3, bays_y=2, add_windows=True)
    b.add_gothic_spire("steel", "brass", "win", base_r=0.105, total_h=0.40, loc=(-0.11, 0.04, 0.54))
    b.add_gothic_arch_row("steel", "brass", "win", length=0.26, height=0.12, depth=0.04, bays=3, loc=(-0.10, -0.09, 0.52))

    # Excavated Recessed Hangar Bay on front-facing flank (+X / -Y) with gantry truss & landing lights
    h_loc = (0.35, -0.32, 0.04)
    h_rot = (0.0, 0.0, math.radians(-42.0))
    b.add_paneled_box("steel", "brass", None, size=(0.34, 0.26, 0.18), loc=h_loc, rot=h_rot, bevel=0.007, bays_x=3, bays_y=2)
    b.add_box("win", (0.04, 0.18, 0.09), loc=(0.46, -0.42, 0.04), rot=h_rot)
    b.add_truss("steel", (0.46, -0.42, 0.12), (0.62, -0.56, 0.10), width=0.06, depth=0.025, bays=3, bar_r=0.004)

    # Rock-hugging Pipeline Conduits + Fuel Silos + 3 Defense Gun Turrets + Vox Mast
    b.add_pipe_run("brass", "steel", [(-0.04, 0.04, 0.48), (0.14, 0.28, 0.46), (0.30, -0.20, 0.16)], radius=0.010, segs=8)
    b.add_pipe_run("steel", "brass", [(-0.22, -0.10, 0.48), (-0.42, -0.26, 0.32)], radius=0.009, segs=8)
    for tx, ty, tz, tang in [(0.14, 0.36, 0.43, 0.4), (-0.40, -0.22, 0.34, 2.5), (0.28, -0.08, 0.36, -0.6)]:
        b.add_cylinder("steel", 0.052, 0.07, segs=10, loc=(tx, ty, tz))
        b.add_box("brass", (0.065, 0.055, 0.036), loc=(tx, ty, tz + 0.04), rot=(0, 0, tang), bevel=0.004)
        for off in (-0.014, 0.014):
            b.add_cylinder("steel", 0.008, 0.10, segs=6, loc=(tx + 0.05 * math.cos(tang), ty + 0.05 * math.sin(tang) + off, tz + 0.045),
                           rot=(0, math.pi * 0.5, tang))
    b.add_tapered_prism("brass", 0.014, 0.002, 0.30, segs=8, loc=(-0.32, -0.16, 0.54))

    return b


# ---------------------------------------------------------------------------
# 11. bastion-defense (Orbital Defence Platform: paneled octo-fort + twin macro-cannon + shield pylons)
# ---------------------------------------------------------------------------

def build_bastion_defense():
    b = MultiPartMeshBuilder()

    m_steel = make_procedural_mat(
        "BastionSteel",
        base_a=(0.26, 0.29, 0.35), base_b=(0.15, 0.17, 0.22),
        edge_col=(0.66, 0.72, 0.80),
        noise_scale=20.0, voronoi_scale=18.0, bevel_radius=0.010, edge_strength=0.82,
        panel_mix=0.58, grime_contrast=0.18,
        export_metallic=0.88, export_roughness=0.36, is_surface=False, seed=111.0,
    )
    m_brass = make_procedural_mat(
        "BastionBrass",
        base_a=(0.78, 0.58, 0.26), base_b=(0.50, 0.36, 0.14),
        edge_col=(1.0, 0.86, 0.52),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.009, edge_strength=0.84,
        panel_mix=0.45, grime_contrast=0.16,
        export_metallic=1.0, export_roughness=0.26, is_surface=False, seed=112.0,
    )
    m_shield = make_procedural_mat(
        "BastionShield",
        base_a=(0.26, 0.78, 1.0), base_b=(0.10, 0.42, 0.80),
        edge_col=(0.75, 0.96, 1.0),
        emissive_col=(0.24, 0.72, 1.0), emissive_strength=1.65,
        export_metallic=0.0, export_roughness=0.22, is_surface=False, seed=113.0,
    )
    m_win = make_procedural_mat(
        "BastionEmbrasure",
        base_a=(1.0, 0.70, 0.24), base_b=(0.88, 0.48, 0.14),
        edge_col=(1.0, 0.84, 0.48),
        emissive_col=(1.0, 0.60, 0.18), emissive_strength=1.50,
        export_metallic=0.0, export_roughness=0.25, is_surface=False, seed=114.0,
    )

    b.bm_for("steel", m_steel)
    b.bm_for("brass", m_brass)
    b.bm_for("shield", m_shield)
    b.bm_for("win", m_win)

    # Multi-tiered octagonal armored bastion hull + tapered reactor keel
    b.add_cylinder("steel", 0.66, 0.20, segs=16, loc=(0, 0, 0.04))
    b.add_cylinder("brass", 0.70, 0.05, segs=16, loc=(0, 0, 0.14))
    b.add_tapered_prism("steel", 0.56, 0.24, 0.30, segs=16, loc=(0, 0, -0.19))
    b.add_cylinder("brass", 0.32, 0.08, segs=16, loc=(0, 0, -0.36))
    b.add_tapered_prism("steel", 0.38, 0.22, 0.18, segs=16, loc=(0, 0, -0.47))
    b.add_cylinder("shield", 0.18, 0.04, segs=16, loc=(0, 0, -0.57))

    # 8 Armored Perimeter Bastion Facets (paneled boxes + gun embrasures + buttresses + void-shield pylons)
    for k in range(8):
        ang = k * (math.tau / 8.0) + math.pi / 8.0
        ca, sa = math.cos(ang), math.sin(ang)
        b.add_paneled_box("steel", "brass", "win", size=(0.18, 0.30, 0.16),
                            loc=(ca * 0.64, sa * 0.64, 0.17), rot=(0, 0, ang),
                            bevel=0.007, bays_x=1, bays_y=3, add_windows=True)
        b.add_truss("steel", (ca * 0.50, sa * 0.50, -0.18), (ca * 0.66, sa * 0.66, 0.04),
                    width=0.045, depth=0.035, bays=3, bar_r=0.005)
        if k % 2 == 0:
            # Void-shield generator spire + energy emitter orb + cooling conduits
            b.add_tapered_prism("steel", 0.065, 0.032, 0.18, segs=8, loc=(ca * 0.54, sa * 0.54, 0.29), rot=(0, 0, ang))
            b.add_icosphere("shield", r=0.044, subdiv=2, loc=(ca * 0.54, sa * 0.54, 0.40))
            b.add_pipe_run("brass", "steel", [(ca * 0.36, sa * 0.36, 0.18), (ca * 0.52, sa * 0.52, 0.22)], radius=0.009, segs=6)
        else:
            # Sensor antenna spire
            b.add_tapered_prism("brass", 0.016, 0.003, 0.22, segs=6, loc=(ca * 0.64, sa * 0.64, 0.36))

    # Upper Turret Barbette + Paneled Macro-Cannon Turret House + Twin Sleeved Barrels
    b.add_cylinder("brass", 0.38, 0.07, segs=24, loc=(0, 0, 0.18))
    b.add_paneled_box("steel", "brass", "win", size=(0.44, 0.36, 0.20), loc=(-0.02, 0.0, 0.31),
                        bevel=0.012, bays_x=3, bays_y=3, add_windows=True, win_z_frac=0.22)
    b.add_box("brass", (0.36, 0.28, 0.045), loc=(-0.02, 0.0, 0.42), bevel=0.006)
    b.add_gothic_spire("steel", "brass", None, base_r=0.042, total_h=0.16, loc=(-0.14, 0.0, 0.44), add_windows=False)

    for by in (-0.088, 0.088):
        # Armored gun sleeve + recoil cylinders + heavy muzzle brake
        b.add_paneled_box("steel", "brass", None, size=(0.24, 0.095, 0.095), loc=(0.25, by, 0.31), bevel=0.006, bays_x=2, bays_y=1)
        b.add_cylinder("brass", 0.036, 0.44, segs=16, loc=(0.49, by, 0.31), rot=(0, math.pi * 0.5, 0))
        b.add_cylinder("steel", 0.046, 0.075, segs=16, loc=(0.71, by, 0.31), rot=(0, math.pi * 0.5, 0))
        b.add_cylinder("steel", 0.016, 0.22, segs=8, loc=(0.38, by, 0.365), rot=(0, math.pi * 0.5, 0))

    return b


# ---------------------------------------------------------------------------
# 12. anomaly-rift (Volumetric multi-arm Warp Rift + pulled debris + detailed containment pylons)
# ---------------------------------------------------------------------------

def build_anomaly_rift():
    b = MultiPartMeshBuilder()

    m_core = make_procedural_mat(
        "RiftVoidCore",
        base_a=(0.04, 0.01, 0.08), base_b=(0.01, 0.0, 0.02),
        edge_col=(0.45, 0.15, 0.65),
        emissive_col=(0.22, 0.04, 0.38), emissive_strength=0.45,
        export_metallic=0.0, export_roughness=0.90, is_surface=False, seed=121.0,
    )
    m_swirl = make_procedural_mat(
        "RiftSwirl",
        base_a=(0.54, 0.10, 0.84), base_b=(0.24, 0.04, 0.48),
        edge_col=(0.86, 0.36, 1.0),
        emissive_col=(0.60, 0.12, 0.88), emissive_strength=1.20, emissive_pattern="star_plasma",
        export_metallic=0.0, export_roughness=0.35, is_surface=False, seed=122.0,
    )
    m_pylon = make_procedural_mat(
        "RiftPylon",
        base_a=(0.18, 0.16, 0.22), base_b=(0.08, 0.07, 0.11),
        edge_col=(0.68, 0.45, 0.82),
        noise_scale=18.0, voronoi_scale=16.0, bevel_radius=0.010, edge_strength=0.78,
        panel_mix=0.52, export_metallic=0.86, export_roughness=0.34, is_surface=False, seed=123.0,
    )
    m_debris = make_procedural_mat(
        "RiftDebris",
        base_a=(0.24, 0.22, 0.24), base_b=(0.12, 0.11, 0.13),
        edge_col=(0.50, 0.44, 0.54),
        noise_scale=14.0, voronoi_scale=10.0, edge_strength=0.50, panel_mix=0.18,
        export_metallic=0.40, export_roughness=0.72, is_surface=False, seed=124.0,
    )

    b.bm_for("core", m_core)
    b.bm_for("swirl", m_swirl)
    b.bm_for("pylon", m_pylon)
    b.bm_for("debris", m_debris)

    tilt = (math.radians(24.0), math.radians(-10.0), 0.0)
    rmat = Euler(tilt, "XYZ").to_matrix()

    b.add_uv_sphere("core", r=0.20, u_segs=48, v_segs=24, scale=(1.0, 1.0, 0.72), rot=tilt)

    # 6 Volumetric 3D Twisted Warp Ribbon Streams (thick extruded cross-section, NOT flat!)
    bm_sw = b.bm_for("swirl")
    steps = 48
    for arm in range(6):
        base_a = arm * (math.tau / 6.0)
        z_layer = 0.03 * ((arm % 2) * 2 - 1)
        rings = []
        for i in range(steps + 1):
            t = i / float(steps)
            r = 0.18 + t * 0.74
            ang = base_a + t * math.pi * 2.4
            w = 0.095 * (1.0 - 0.68 * t) * math.sin(min(1.0, t * 4.0) * math.pi * 0.5)
            h = 0.028 * (1.0 - 0.60 * t)
            z_off = z_layer * (1.0 - t) + 0.06 * math.sin(t * math.pi * 2.5 + arm) * (1.0 - t)
            ca, sa = math.cos(ang), math.sin(ang)
            pts = [
                rmat @ Vector(((r - w) * ca, (r - w) * sa, z_off - h)),
                rmat @ Vector(((r + w) * ca, (r + w) * sa, z_off - h)),
                rmat @ Vector(((r + w) * ca, (r + w) * sa, z_off + h)),
                rmat @ Vector(((r - w) * ca, (r - w) * sa, z_off + h)),
            ]
            rings.append([bm_sw.verts.new(p) for p in pts])
        for i in range(steps):
            r0, r1 = rings[i], rings[i + 1]
            for j in range(4):
                jn = (j + 1) % 4
                try:
                    bm_sw.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                except ValueError:
                    pass
        try:
            bm_sw.faces.new(tuple(reversed(rings[0])))
            bm_sw.faces.new(tuple(rings[-1]))
        except ValueError:
            pass

    # Pulled ship hull shards & asteroid boulders spiraling into the rift
    rng = random.Random(1208)
    for k in range(28):
        ang = rng.uniform(0, math.tau)
        rr = rng.uniform(0.32, 0.88)
        dp = rmat @ Vector((rr * math.cos(ang), rr * math.sin(ang), rng.uniform(-0.14, 0.14)))
        drot = (rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3))
        if k % 3 == 0:
            b.add_paneled_box("debris", None, None, size=(0.075, 0.040, 0.032), loc=dp, rot=drot, bevel=0.003, bays_x=2, bays_y=1)
        else:
            b.add_icosphere("debris", r=rng.uniform(0.018, 0.036), subdiv=2, loc=dp, rot=drot)

    # 4 Detailed Gothic Containment Pylons with trusses, buttresses & glowing shard cores
    for k in range(4):
        ang = k * (math.pi * 0.5) + 0.35
        p = rmat @ Vector((0.86 * math.cos(ang), 0.86 * math.sin(ang), 0.10 * (1 if k % 2 == 0 else -1)))
        prot = (tilt[0], tilt[1], ang)
        b.add_paneled_box("pylon", None, "swirl", size=(0.11, 0.11, 0.24), loc=p, rot=prot, bevel=0.005, bays_x=2, bays_y=2, add_windows=True)
        b.add_tapered_prism("pylon", 0.065, 0.015, 0.16, segs=6, loc=p + rmat @ Vector((0, 0, 0.18)), rot=prot)
        b.add_tapered_prism("pylon", 0.055, 0.010, 0.14, segs=6, loc=p - rmat @ Vector((0, 0, 0.18)), rot=(tilt[0] + math.pi, tilt[1], ang))
        b.add_icosphere("swirl", r=0.042, subdiv=2, loc=p + rmat @ Vector((0, 0, 0.28)))
        b.add_truss("pylon", p, p - rmat @ Vector((0.12 * math.cos(ang), 0.12 * math.sin(ang), 0)),
                    width=0.024, depth=0.024, bays=3, bar_r=0.0035)

    return b


# ---------------------------------------------------------------------------
# 13. buoy-border (Inquisition Quarantine Buoy w/ Rosette "I" + beacon cage + tattered banner)
# ---------------------------------------------------------------------------

def build_buoy_border():
    b = MultiPartMeshBuilder()

    m_steel = make_procedural_mat(
        "BuoySteel",
        base_a=(0.24, 0.26, 0.30), base_b=(0.14, 0.15, 0.18),
        edge_col=(0.58, 0.62, 0.68),
        noise_scale=22.0, voronoi_scale=16.0, bevel_radius=0.010, edge_strength=0.80,
        panel_mix=0.56, grime_contrast=0.18,
        export_metallic=0.86, export_roughness=0.38, is_surface=False, seed=141.0,
    )
    m_brass = make_procedural_mat(
        "BuoyBrass",
        base_a=(0.80, 0.60, 0.26), base_b=(0.50, 0.36, 0.14),
        edge_col=(1.0, 0.86, 0.50),
        noise_scale=20.0, voronoi_scale=16.0, bevel_radius=0.008, edge_strength=0.84,
        panel_mix=0.42, grime_contrast=0.16,
        export_metallic=1.0, export_roughness=0.26, is_surface=False, seed=142.0,
    )
    m_red = make_procedural_mat(
        "BuoyWarningRed",
        base_a=(1.0, 0.20, 0.12), base_b=(0.75, 0.06, 0.04),
        edge_col=(1.0, 0.50, 0.32),
        emissive_col=(1.0, 0.14, 0.06), emissive_strength=1.65,
        export_metallic=0.0, export_roughness=0.24, is_surface=False, seed=143.0,
    )
    m_banner = make_procedural_mat(
        "BuoyBanner",
        base_a=(0.48, 0.09, 0.09), base_b=(0.30, 0.05, 0.05),
        edge_col=(0.82, 0.62, 0.28),
        noise_scale=14.0, voronoi_scale=8.0, bevel_radius=0.006, edge_strength=0.52,
        panel_mix=0.15, export_metallic=0.0, export_roughness=0.78, double_sided=True, is_surface=False, seed=144.0,
    )

    b.bm_for("steel", m_steel)
    b.bm_for("brass", m_brass)
    b.bm_for("red", m_red)
    b.bm_for("banner", m_banner)

    # Armored Spherical-Octagonal Body, Paneled Upper Drum, Stabilizer Fins & Trusses
    b.add_uv_sphere("steel", r=0.24, u_segs=48, v_segs=24, loc=(0, 0, -0.04))
    b.add_cylinder("brass", 0.268, 0.055, segs=32, loc=(0, 0, -0.04))
    b.add_paneled_box("steel", "brass", "red", size=(0.24, 0.24, 0.28), loc=(0, 0, 0.20), bevel=0.008, bays_x=2, bays_y=2, add_windows=True)
    b.add_tapered_prism("steel", 0.19, 0.04, 0.32, segs=16, loc=(0, 0, -0.34))
    b.add_tapered_prism("brass", 0.04, 0.0, 0.24, segs=8, loc=(0, 0, -0.60))

    # Top Red Exterminatus Warning Beacon + Cage Lattice Bars
    b.add_uv_sphere("red", r=0.088, u_segs=24, v_segs=16, loc=(0, 0, 0.45))
    b.add_ring_band("brass", r_in=0.14, r_out=0.175, thickness=0.020, segs=32, loc=(0, 0, 0.45))
    b.add_ring_band("brass", r_in=0.11, r_out=0.145, thickness=0.018, segs=32, loc=(0, 0, 0.56))
    for k in range(6):
        ang = k * (math.tau / 6.0)
        b.add_pipe_run("brass", "steel",
                       [(0.155 * math.cos(ang), 0.155 * math.sin(ang), 0.34),
                        (0.125 * math.cos(ang), 0.125 * math.sin(ang), 0.56)],
                       radius=0.007, segs=6)
    b.add_tapered_prism("brass", 0.022, 0.004, 0.34, segs=8, loc=(0, 0, 0.72))

    # 4 Armored Stabilizer Fins + Trusses + Vox Antennas
    for k in range(4):
        ang = k * (math.pi * 0.5)
        ca, sa = math.cos(ang), math.sin(ang)
        b.add_paneled_box("steel", "brass", None, size=(0.16, 0.028, 0.22),
                            loc=(ca * 0.24, sa * 0.24, -0.18), rot=(0, 0, ang), bevel=0.004, bays_x=2, bays_y=1)
        b.add_truss("steel", (ca * 0.14, sa * 0.14, -0.02), (ca * 0.28, sa * 0.28, -0.10),
                    width=0.022, depth=0.020, bays=2, bar_r=0.0035)
        b.add_tapered_prism("brass", 0.010, 0.002, 0.28, segs=6, loc=(ca * 0.15, sa * 0.15, 0.62), rot=(0, 0, ang))

    # Inquisition Rosette "I" (vertical bar + 3 crossbars + central diamond) mounted on hull & banner!
    def add_inquisition_I(loc_xyz, rot_xyz, scale=1.0):
        # Vertical spine
        b.add_box("brass", (0.018 * scale, 0.016 * scale, 0.16 * scale), loc=loc_xyz, rot=rot_xyz, bevel=0.002 * scale)
        # 3 crossbars
        for dz, w in [(-0.056, 0.068), (0.0, 0.095), (0.056, 0.068)]:
            b.add_box("brass", (0.018 * scale, w * scale, 0.016 * scale),
                      loc=(loc_xyz[0], loc_xyz[1], loc_xyz[2] + dz * scale), rot=rot_xyz, bevel=0.002 * scale)
        # Central crimson skull/gem lozenge
        b.add_box("red", (0.022 * scale, 0.032 * scale, 0.032 * scale), loc=loc_xyz, rot=rot_xyz)

    add_inquisition_I((-0.128, 0.0, 0.20), (0, 0, 0), scale=1.05)
    add_inquisition_I((0.0, -0.128, 0.20), (0, 0, math.pi * 0.5), scale=1.05)

    # Side Hanging Standard Banner with Geometric Fringe & Raised Inquisition "I" Emblem
    b.add_cylinder("brass", 0.016, 0.44, segs=8, loc=(0.24, 0.0, 0.22), rot=(0, math.pi * 0.5, 0))
    b.add_box("banner", (0.28, 0.008, 0.42), loc=(0.30, 0.0, -0.02))
    # Tattered heraldic twin-tails + gold fringe
    for tx in (0.22, 0.30, 0.38):
        b.add_tapered_prism("banner", 0.046, 0.0, 0.11, segs=4, loc=(tx, 0.0, -0.28), rot=(math.pi, 0, math.pi * 0.25))
    add_inquisition_I((0.30, 0.0, 0.0), (0, 0, math.pi * 0.5), scale=1.45)

    return b


# ---------------------------------------------------------------------------
# 14. blackhole-maw (BACKDROP SCENE ONLY — NOT exported to GLB)
# ---------------------------------------------------------------------------

def build_blackhole_maw_backdrop_object(name="BlackHoleMaw", location=(0, 0, 0), radius=0.45):
    """Build procedural Black Hole + tilted violet accretion disk directly into scene for Cycles backdrop."""
    b = MultiPartMeshBuilder()

    m_eh = bpy.data.materials.new("MawEventHorizon")
    m_eh.use_nodes = True
    nt = m_eh.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    bsdf.inputs["Roughness"].default_value = 1.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    m_disk = bpy.data.materials.new("MawAccretionDisk")
    m_disk.use_nodes = True
    nt_d = m_disk.node_tree
    nt_d.nodes.clear()
    out_d = nt_d.nodes.new("ShaderNodeOutputMaterial")
    mix_sh = nt_d.nodes.new("ShaderNodeMixShader")
    transp = nt_d.nodes.new("ShaderNodeBsdfTransparent")
    emit_d = nt_d.nodes.new("ShaderNodeEmission")
    emit_d.inputs["Strength"].default_value = 2.6
    nt_d.links.new(transp.outputs["BSDF"], mix_sh.inputs[1])
    nt_d.links.new(emit_d.outputs["Emission"], mix_sh.inputs[2])
    nt_d.links.new(mix_sh.outputs["Shader"], out_d.inputs["Surface"])

    tc_d = nt_d.nodes.new("ShaderNodeTexCoord")
    vlen = nt_d.nodes.new("ShaderNodeVectorMath")
    vlen.operation = "LENGTH"
    nt_d.links.new(tc_d.outputs["Object"], vlen.inputs[0])

    mr = nt_d.nodes.new("ShaderNodeMapRange")
    mr.clamp = True
    mr.inputs["From Min"].default_value = 0.35
    mr.inputs["From Max"].default_value = 0.98
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 1.0
    nt_d.links.new(vlen.outputs["Value"], mr.inputs["Value"])

    r_col = nt_d.nodes.new("ShaderNodeValToRGB")
    r_col.color_ramp.elements[0].position = 0.0
    r_col.color_ramp.elements[0].color = (1.0, 0.56, 0.14, 1.0)
    e_mid = r_col.color_ramp.elements.new(0.28)
    e_mid.color = (0.58, 0.16, 0.88, 1.0)
    e_out = r_col.color_ramp.elements.new(0.78)
    e_out.color = (0.12, 0.04, 0.24, 1.0)
    r_col.color_ramp.elements[3].position = 1.0
    r_col.color_ramp.elements[3].color = (0.0, 0.0, 0.0, 1.0)
    nt_d.links.new(mr.outputs["Result"], r_col.inputs["Fac"])
    nt_d.links.new(r_col.outputs["Color"], emit_d.inputs["Color"])

    r_alpha = nt_d.nodes.new("ShaderNodeValToRGB")
    r_alpha.color_ramp.elements[0].position = 0.0
    r_alpha.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ea1 = r_alpha.color_ramp.elements.new(0.08)
    ea1.color = (0.95, 0.95, 0.95, 1.0)
    ea2 = r_alpha.color_ramp.elements.new(0.42)
    ea2.color = (0.75, 0.75, 0.75, 1.0)
    r_alpha.color_ramp.elements[3].position = 1.0
    r_alpha.color_ramp.elements[3].color = (0.0, 0.0, 0.0, 1.0)
    nt_d.links.new(mr.outputs["Result"], r_alpha.inputs["Fac"])

    n_sw = nt_d.nodes.new("ShaderNodeTexNoise")
    n_sw.inputs["Scale"].default_value = 7.0
    n_sw.inputs["Detail"].default_value = 6.0
    n_sw.inputs["Distortion"].default_value = 2.6
    nt_d.links.new(tc_d.outputs["Object"], n_sw.inputs["Vector"])

    n_ramp = nt_d.nodes.new("ShaderNodeValToRGB")
    n_ramp.color_ramp.elements[0].position = 0.25
    n_ramp.color_ramp.elements[0].color = (0.28, 0.28, 0.28, 1.0)
    n_ramp.color_ramp.elements[1].position = 0.80
    n_ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt_d.links.new(n_sw.outputs["Fac"], n_ramp.inputs["Fac"])

    mul_a = nt_d.nodes.new("ShaderNodeMath")
    mul_a.operation = "MULTIPLY"
    nt_d.links.new(r_alpha.outputs["Color"], mul_a.inputs[0])
    nt_d.links.new(n_ramp.outputs["Color"], mul_a.inputs[1])
    nt_d.links.new(mul_a.outputs["Value"], mix_sh.inputs["Fac"])

    m_photon = bpy.data.materials.new("MawPhotonRing")
    m_photon.use_nodes = True
    nt_p = m_photon.node_tree
    nt_p.nodes.clear()
    out_p = nt_p.nodes.new("ShaderNodeOutputMaterial")
    emit_p = nt_p.nodes.new("ShaderNodeEmission")
    emit_p.inputs["Color"].default_value = (1.0, 0.86, 0.62, 1.0)
    emit_p.inputs["Strength"].default_value = 3.8
    nt_p.links.new(emit_p.outputs["Emission"], out_p.inputs["Surface"])

    b.bm_for("eh", m_eh)
    b.bm_for("disk", m_disk)
    b.bm_for("photon", m_photon)

    b.add_icosphere("eh", r=0.34, subdiv=4)
    tilt = (math.radians(32.0), math.radians(-18.0), math.radians(15.0))
    b.add_ring_band("photon", r_in=0.345, r_out=0.38, thickness=0.012, segs=64, rot=tilt)
    b.add_ring_band("disk", r_in=0.39, r_out=0.72, thickness=0.016, segs=64, rot=tilt)
    b.add_ring_band("disk", r_in=0.74, r_out=0.98, thickness=0.010, segs=64, rot=tilt)

    ob = b.build_object(name=name, smooth_angle_deg=45.0)
    ob.location = location
    ob.scale = (radius, radius, radius)
    return ob


EXTRA_BUILDERS = {
    "world-tomb": build_world_tomb,
    "world-shrine": build_world_shrine,
    "gasgiant-ringed": build_gasgiant_ringed,
    "star-binary": build_star_binary,
    "citadel-navigator": build_citadel_navigator,
    "dock-void": build_dock_void,
    "outpost-asteroid": build_outpost_asteroid,
    "bastion-defense": build_bastion_defense,
    "anomaly-rift": build_anomaly_rift,
    "buoy-border": build_buoy_border,
}
