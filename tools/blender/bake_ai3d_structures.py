# tools/blender/bake_ai3d_structures.py
# High-to-Low Cycles CUDA Baker (1024px Tangent Normal Map + Curvature/AO PBR Albedo +
# Metallic-Roughness + Emissive) for all 14 Star System orbital structures, gates,
# derelicts, and asteroid field cluster from Hunyuan3D-2 high-poly sculpts.
#
# Run:
#   blender -b --factory-startup -P tools/blender/bake_ai3d_structures.py -- --only all

import bpy
import bmesh
import math
import os
import random
import sys
import numpy as np
from mathutils import Vector, Euler, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

# Reuse proven CUDA baker, PCA normalizer, studio HDRI previewer, and WebP GLB exporter!
import bake_ai3d_wrecks as base

RAW_DIR = r"C:\Users\shami\.gemini\antigravity\brain\cb5bd61b-9e41-45b4-a438-5eba45033bd4\scratch\v0839_ai3d"
PREVIEW_DIR = r"C:\Users\shami\.gemini\antigravity\brain\cb5bd61b-9e41-45b4-a438-5eba45033bd4\scratch\v0839_model_previews"
MODELS_DIR = os.path.join(base.REPO_ROOT, "assets", "sector", "models")


def orient_mesh_for_kind(ob, orient_mode="vessel"):
    """
    Ensure clean canonical orientation in Blender Z-up space before glTF Y-up export:
      - vessel: longest axis -> X, middle -> Y, thinnest -> Z (classic ship / derelict)
      - upright: tallest spire or symmetry axis -> Z (Blender Z -> glTF +Y)
      - gate_ring: thinnest normal of ring -> Y (Blender Y -> glTF Z), so ring stands upright in XY plane!
      - boulder: centered, radius normalized to 1.0 (no forced flattening)
    """
    me = ob.data
    n = len(me.vertices)
    if n == 0:
        return
    coords = np.empty(n * 3, dtype=np.float32)
    me.vertices.foreach_get("co", coords)
    pts = coords.reshape((-1, 3))
    pts -= (pts.min(axis=0) + pts.max(axis=0)) * 0.5

    if orient_mode == "gate_ring":
        cov = np.cov(pts.T)
        evals, evecs = np.linalg.eigh(cov)
        # Smallest eigenvalue = portal hole normal -> map to Blender Y (glTF -Z) so ring stands upright in glTF XY!
        # Preserve original Hunyuan3D-2 vertical UP (+Z) so tall arches / plinths never tip sideways or upside down.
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
    elif orient_mode == "upright":
        # Keep existing vertical axis from Hunyuan3D-2 (after glTF import it is Z-up!), just center & scale.
        pass
    elif orient_mode == "vessel":
        cov = np.cov(pts.T)
        evals, evecs = np.linalg.eigh(cov)
        order = np.argsort(evals)[::-1]
        R = evecs[:, order]
        if np.linalg.det(R) < 0:
            R[:, 2] = -R[:, 2]
        pts = pts @ R

    pts -= (pts.min(axis=0) + pts.max(axis=0)) * 0.5
    max_r = float(np.sqrt((pts ** 2).sum(axis=1)).max())
    if max_r > 1e-6:
        pts /= max_r
    me.vertices.foreach_set("co", pts.ravel())
    me.update()


def punch_gate_aperture(ob, rx, rz, segs=32, rot_y=0.0):
    """Cut a clean hollow portal opening along the ring's Y-axis (glTF Z) so the WebGL vortex shines through."""
    # Create cutter cylinder along local Z (cross-section XY), apply polygon spin + XZ radii FIRST,
    # then rotate +90° around X so its axis aligns with Blender Y (portal normal) and radii sit cleanly in XZ!
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=1.0, depth=3.0, location=(0.0, 0.0, 0.0))
    cutter = bpy.context.active_object
    cutter.name = "GateHoleCutter"
    if rot_y:
        cutter.rotation_euler = Euler((0.0, 0.0, rot_y), "XYZ")
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    cutter.scale = (rx, rz, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cutter.rotation_euler = Euler((math.pi * 0.5, 0.0, 0.0), "XYZ")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bm_mod = ob.modifiers.new("PunchAperture", "BOOLEAN")
    bm_mod.operation = "DIFFERENCE"
    bm_mod.solver = "FLOAT"
    bm_mod.object = cutter
    try:
        bpy.ops.object.modifier_apply(modifier=bm_mod.name)
    except Exception:
        bm_mod.solver = "EXACT"
        bpy.ops.object.modifier_apply(modifier=bm_mod.name)

    bpy.data.objects.remove(cutter, do_unlink=True)
    # Remove any isolated floating membrane scraps inside the cut
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    kill_verts = [v for v in bm.verts if ((v.co.x / max(rx * 0.96, 1e-4)) ** 2 + (v.co.z / max(rz * 0.96, 1e-4)) ** 2) < 1.0]
    if kill_verts:
        bmesh.ops.delete(bm, geom=kill_verts, context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def import_raw_oriented(glb_path, name, orient_mode="vessel", hole=None):
    bpy.ops.import_scene.gltf(filepath=glb_path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh in {glb_path}")
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    orient_mesh_for_kind(ob, orient_mode)
    if hole:
        punch_gate_aperture(ob, *hole)
    return ob


STRUCT_PROFILES = {
    "derelict-cruiser": {
        "id": "derelict-cruiser",
        "raw": os.path.join(RAW_DIR, "raw_derelict_cruiser.glb"),
        "out": os.path.join(MODELS_DIR, "derelict-cruiser.glb"),
        "orient": "vessel", "tris": 4800,
        "base_dark": (0.11, 0.12, 0.135), "base_mid": (0.24, 0.25, 0.27),
        "accent_col": (0.36, 0.26, 0.14), "edge_col": (0.68, 0.58, 0.42),
        "cavity_col": (0.03, 0.025, 0.028), "zone_mode": "noise",
        "edge_lo": 0.504, "edge_hi": 0.560, "edge_str": 0.78, "cavity_str": 0.86,
        "rough_range": (0.34, 0.78), "metal_range": (0.45, 0.88),
        "emit_col": (1.0, 0.42, 0.10), "emit_mode": "breach_glow", "emit_str": 1.35, "emit_export_str": 1.25,
    },
    "derelict-hulk": {
        "id": "derelict-hulk",
        "raw": os.path.join(RAW_DIR, "raw_derelict_hulk.glb"),
        "out": os.path.join(MODELS_DIR, "derelict-hulk.glb"),
        "orient": "vessel", "tris": 5200,
        "base_dark": (0.10, 0.095, 0.09), "base_mid": (0.23, 0.22, 0.20),
        "accent_col": (0.32, 0.18, 0.12), "edge_col": (0.60, 0.54, 0.44),
        "cavity_col": (0.025, 0.02, 0.02), "zone_mode": "noise",
        "edge_lo": 0.504, "edge_hi": 0.558, "edge_str": 0.76, "cavity_str": 0.88,
        "rough_range": (0.46, 0.88), "metal_range": (0.28, 0.76),
        "emit_col": (0.86, 0.96, 0.28), "emit_mode": "breach_glow", "emit_str": 1.20, "emit_export_str": 1.15,
    },
    "derelict-xenos": {
        "id": "derelict-xenos",
        "raw": os.path.join(RAW_DIR, "raw_derelict_xenos.glb"),
        "out": os.path.join(MODELS_DIR, "derelict-xenos.glb"),
        "orient": "vessel", "tris": 4600,
        "base_dark": (0.34, 0.32, 0.27), "base_mid": (0.64, 0.60, 0.50),
        "accent_col": (0.12, 0.42, 0.42), "edge_col": (0.86, 0.82, 0.72),
        "cavity_col": (0.06, 0.12, 0.13), "zone_mode": "dorsal_z",
        "edge_lo": 0.504, "edge_hi": 0.562, "edge_str": 0.74, "cavity_str": 0.80,
        "rough_range": (0.28, 0.64), "metal_range": (0.18, 0.52),
        "emit_col": (0.18, 0.86, 0.84), "emit_mode": "breach_glow", "emit_str": 1.35, "emit_export_str": 1.25,
    },
    "derelict-fort": {
        "id": "derelict-fort",
        "raw": os.path.join(RAW_DIR, "raw_derelict_fort.glb"),
        "out": os.path.join(MODELS_DIR, "derelict-fort.glb"),
        "orient": "upright", "tris": 5000,
        "base_dark": (0.12, 0.125, 0.135), "base_mid": (0.25, 0.24, 0.23),
        "accent_col": (0.38, 0.28, 0.16), "edge_col": (0.66, 0.58, 0.44),
        "cavity_col": (0.03, 0.025, 0.03), "zone_mode": "noise",
        "edge_lo": 0.504, "edge_hi": 0.560, "edge_str": 0.78, "cavity_str": 0.88,
        "rough_range": (0.38, 0.82), "metal_range": (0.42, 0.84),
        "emit_col": (0.58, 0.82, 1.0), "emit_mode": "breach_glow", "emit_str": 1.15, "emit_export_str": 1.10,
    },
    "station-ring-port": {
        "id": "station-ring-port",
        "raw": os.path.join(RAW_DIR, "raw_station_ring_port.glb"),
        "out": os.path.join(MODELS_DIR, "station-ring-port.glb"),
        "orient": "upright", "tris": 5000,
        "base_dark": (0.13, 0.145, 0.17), "base_mid": (0.27, 0.28, 0.30),
        "accent_col": (0.48, 0.38, 0.20), "edge_col": (0.76, 0.66, 0.44),
        "cavity_col": (0.03, 0.035, 0.05), "zone_mode": "dorsal_z",
        "edge_lo": 0.504, "edge_hi": 0.560, "edge_str": 0.80, "cavity_str": 0.82,
        "rough_range": (0.30, 0.68), "metal_range": (0.48, 0.88),
        "emit_col": (0.48, 0.84, 1.0), "emit_mode": "breach_glow", "emit_str": 1.30, "emit_export_str": 1.25,
    },
    "station-ramilies": {
        "id": "station-ramilies",
        "raw": os.path.join(RAW_DIR, "raw_station_ramilies.glb"),
        "out": os.path.join(MODELS_DIR, "station-ramilies.glb"),
        "orient": "upright", "tris": 5200,
        "base_dark": (0.12, 0.13, 0.155), "base_mid": (0.26, 0.27, 0.29),
        "accent_col": (0.54, 0.42, 0.20), "edge_col": (0.82, 0.70, 0.42),
        "cavity_col": (0.028, 0.03, 0.045), "zone_mode": "dorsal_z",
        "edge_lo": 0.503, "edge_hi": 0.558, "edge_str": 0.82, "cavity_str": 0.84,
        "rough_range": (0.28, 0.66), "metal_range": (0.50, 0.90),
        "emit_col": (1.0, 0.78, 0.36), "emit_mode": "breach_glow", "emit_str": 1.35, "emit_export_str": 1.25,
    },
    "station-mechanicus": {
        "id": "station-mechanicus",
        "raw": os.path.join(RAW_DIR, "raw_station_mechanicus.glb"),
        "out": os.path.join(MODELS_DIR, "station-mechanicus.glb"),
        "orient": "upright", "tris": 5200,
        "base_dark": (0.16, 0.08, 0.065), "base_mid": (0.36, 0.14, 0.10),
        "accent_col": (0.48, 0.30, 0.16), "edge_col": (0.76, 0.56, 0.36),
        "cavity_col": (0.04, 0.018, 0.015), "zone_mode": "noise",
        "edge_lo": 0.504, "edge_hi": 0.560, "edge_str": 0.80, "cavity_str": 0.86,
        "rough_range": (0.34, 0.76), "metal_range": (0.48, 0.88),
        "emit_col": (1.0, 0.48, 0.12), "emit_mode": "breach_glow", "emit_str": 1.45, "emit_export_str": 1.35,
    },
    "station-chaos": {
        "id": "station-chaos",
        "raw": os.path.join(RAW_DIR, "raw_station_chaos.glb"),
        "out": os.path.join(MODELS_DIR, "station-chaos.glb"),
        "orient": "upright", "tris": 5000,
        "base_dark": (0.09, 0.075, 0.09), "base_mid": (0.18, 0.15, 0.17),
        "accent_col": (0.42, 0.12, 0.14), "edge_col": (0.72, 0.56, 0.32),
        "cavity_col": (0.03, 0.01, 0.018), "zone_mode": "dorsal_z",
        "edge_lo": 0.503, "edge_hi": 0.556, "edge_str": 0.82, "cavity_str": 0.86,
        "rough_range": (0.30, 0.72), "metal_range": (0.48, 0.90),
        "emit_col": (1.0, 0.18, 0.30), "emit_mode": "breach_glow", "emit_str": 1.55, "emit_export_str": 1.45,
    },
    "station-xenos": {
        "id": "station-xenos",
        "raw": os.path.join(RAW_DIR, "raw_station_xenos.glb"),
        "out": os.path.join(MODELS_DIR, "station-xenos.glb"),
        "orient": "upright", "tris": 4800,
        "base_dark": (0.38, 0.36, 0.30), "base_mid": (0.70, 0.66, 0.55),
        "accent_col": (0.10, 0.50, 0.48), "edge_col": (0.90, 0.86, 0.74),
        "cavity_col": (0.05, 0.16, 0.16), "zone_mode": "dorsal_z",
        "edge_lo": 0.504, "edge_hi": 0.562, "edge_str": 0.74, "cavity_str": 0.78,
        "rough_range": (0.24, 0.58), "metal_range": (0.16, 0.46),
        "emit_col": (0.22, 0.94, 0.84), "emit_mode": "crevice_gauss", "emit_str": 1.35, "emit_export_str": 1.25,
    },
    "gate-webway": {
        "id": "gate-webway",
        "raw": os.path.join(RAW_DIR, "raw_gate_webway.glb"),
        "out": os.path.join(MODELS_DIR, "gate-webway.glb"),
        "orient": "gate_ring", "hole": (0.36, 0.38, 32, 0.0), "tris": 4600,
        "base_dark": (0.36, 0.33, 0.27), "base_mid": (0.68, 0.63, 0.52),
        "accent_col": (0.14, 0.44, 0.46), "edge_col": (0.90, 0.84, 0.68),
        "cavity_col": (0.08, 0.06, 0.16), "zone_mode": "dorsal_z",
        "edge_lo": 0.504, "edge_hi": 0.560, "edge_str": 0.76, "cavity_str": 0.80,
        "rough_range": (0.26, 0.60), "metal_range": (0.20, 0.52),
        "emit_col": (0.58, 0.44, 1.0), "emit_mode": "crevice_gauss", "emit_str": 1.35, "emit_export_str": 1.25,
    },
    "gate-necron": {
        "id": "gate-necron",
        "raw": os.path.join(RAW_DIR, "raw_gate_necron.glb"),
        "out": os.path.join(MODELS_DIR, "gate-necron.glb"),
        "orient": "gate_ring", "hole": (0.48, 0.48, 8, math.pi / 8.0), "tris": 4600,
        "base_dark": (0.075, 0.085, 0.09), "base_mid": (0.17, 0.185, 0.18),
        "accent_col": (0.34, 0.28, 0.16), "edge_col": (0.62, 0.54, 0.32),
        "cavity_col": (0.02, 0.07, 0.04), "zone_mode": "dorsal_z",
        "edge_lo": 0.504, "edge_hi": 0.558, "edge_str": 0.80, "cavity_str": 0.84,
        "rough_range": (0.26, 0.62), "metal_range": (0.54, 0.92),
        "emit_col": (0.08, 0.96, 0.42), "emit_mode": "crevice_gauss", "emit_str": 1.85, "emit_export_str": 1.65,
    },
    "gate-archeotech": {
        "id": "gate-archeotech",
        "raw": os.path.join(RAW_DIR, "raw_gate_archeotech.glb"),
        "out": os.path.join(MODELS_DIR, "gate-archeotech.glb"),
        "orient": "gate_ring", "tris": 4800,
        "base_dark": (0.18, 0.15, 0.10), "base_mid": (0.40, 0.32, 0.20),
        "accent_col": (0.22, 0.26, 0.30), "edge_col": (0.82, 0.68, 0.40),
        "cavity_col": (0.04, 0.035, 0.025), "zone_mode": "noise",
        "edge_lo": 0.504, "edge_hi": 0.558, "edge_str": 0.82, "cavity_str": 0.84,
        "rough_range": (0.26, 0.64), "metal_range": (0.56, 0.92),
        "emit_col": (0.40, 0.84, 1.0), "emit_mode": "crevice_gauss", "emit_str": 1.40, "emit_export_str": 1.30,
    },
    "gate-chaos": {
        "id": "gate-chaos",
        "raw": os.path.join(RAW_DIR, "raw_gate_chaos.glb"),
        "out": os.path.join(MODELS_DIR, "gate-chaos.glb"),
        "orient": "gate_ring", "hole": (0.43, 0.43, 32, 0.0), "tris": 4800,
        "base_dark": (0.09, 0.075, 0.08), "base_mid": (0.20, 0.16, 0.15),
        "accent_col": (0.44, 0.30, 0.16), "edge_col": (0.74, 0.58, 0.34),
        "cavity_col": (0.04, 0.012, 0.02), "zone_mode": "noise",
        "edge_lo": 0.503, "edge_hi": 0.556, "edge_str": 0.82, "cavity_str": 0.88,
        "rough_range": (0.32, 0.74), "metal_range": (0.48, 0.88),
        "emit_col": (1.0, 0.22, 0.48), "emit_mode": "crevice_gauss", "emit_str": 1.60, "emit_export_str": 1.45,
    },
}


def bake_single_structure(prof):
    # Temporarily override base.import_raw_mesh with our orientation-aware importer
    orig_importer = base.import_raw_mesh
    orient_mode = prof.get("orient", "vessel")
    hole = prof.get("hole")
    base.import_raw_mesh = lambda p, name="high": import_raw_oriented(p, name, orient_mode, hole)
    base.PREVIEW_DIR = PREVIEW_DIR
    try:
        base.bake_high_to_low(
            prof["raw"], prof, prof["out"],
            target_tris=prof.get("tris", 4800),
            tex_sz=1024, emit_sz=512, export_now=True
        )
    finally:
        base.import_raw_mesh = orig_importer


def build_field_asteroids_ai3d():
    """Assemble an organic 3D asteroid cluster from our Hunyuan3D-2 sculpted iron-nickel boulder."""
    base.PREVIEW_DIR = PREVIEW_DIR
    orig_importer = base.import_raw_mesh
    base.import_raw_mesh = lambda p, name="high": import_raw_oriented(p, name, "boulder")
    prof = {
        "id": "field-asteroids",
        "base_dark": (0.09, 0.085, 0.082), "base_mid": (0.24, 0.225, 0.21),
        "accent_col": (0.30, 0.18, 0.11), "edge_col": (0.56, 0.52, 0.46),
        "cavity_col": (0.025, 0.02, 0.018), "zone_mode": "noise",
        "edge_lo": 0.504, "edge_hi": 0.562, "edge_str": 0.74, "cavity_str": 0.88,
        "rough_range": (0.64, 0.94), "metal_range": (0.14, 0.42),
        "emit_col": None, "emit_mode": "none",
    }
    raw_path = os.path.join(RAW_DIR, "raw_field_asteroid.glb")
    try:
        hero = base.bake_high_to_low(raw_path, prof, "", target_tris=420, tex_sz=1024, emit_sz=512, export_now=False)
    finally:
        base.import_raw_mesh = orig_importer

    sml = hero.copy()
    sml.data = hero.data.copy()
    bpy.context.collection.objects.link(sml)
    bpy.ops.object.select_all(action="DESELECT")
    sml.select_set(True)
    bpy.context.view_layer.objects.active = sml
    dec = sml.modifiers.new("SmlDec", "DECIMATE")
    dec.ratio = 0.38
    dec.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=dec.name)

    rng = random.Random(8831)
    clones = []
    # 5 major asteroids + 13 medium/small companion rocks forming a believable 3D ore cluster
    specs = [
        (hero, (0.0, 0.0, 0.02), (0.38, 0.32, 0.30)),
        (hero, (0.52, 0.18, 0.14), (0.26, 0.22, 0.20)),
        (hero, (-0.48, -0.22, -0.10), (0.24, 0.20, 0.22)),
        (hero, (0.16, -0.52, 0.18), (0.20, 0.18, 0.16)),
        (hero, (-0.22, 0.50, -0.16), (0.22, 0.19, 0.17)),
    ]
    for k in range(13):
        a = k * (math.tau / 13.0) + rng.uniform(-0.22, 0.22)
        r = rng.uniform(0.36, 0.88)
        z = rng.uniform(-0.34, 0.34)
        sc = rng.uniform(0.08, 0.16)
        specs.append((sml, (math.cos(a) * r, math.sin(a) * r, z),
                      (sc * rng.uniform(0.75, 1.3), sc * rng.uniform(0.75, 1.25), sc * rng.uniform(0.7, 1.2))))

    for i, (src, pos, sc3) in enumerate(specs):
        ob = src.copy()
        ob.data = src.data.copy()
        ob.name = f"ast_{i:02d}"
        bpy.context.collection.objects.link(ob)
        rot_m = Euler((rng.uniform(0, math.tau), rng.uniform(0, math.tau), rng.uniform(0, math.tau)), "XYZ").to_matrix().to_4x4()
        ob.matrix_world = Matrix.Translation(Vector(pos)) @ rot_m @ Matrix.Diagonal((sc3[0], sc3[1], sc3[2], 1.0))
        clones.append(ob)

    for tmp in (hero, sml):
        bpy.data.objects.remove(tmp, do_unlink=True)

    bpy.ops.object.select_all(action="DESELECT")
    for ob in clones:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = clones[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    cluster = bpy.context.view_layer.objects.active
    cluster.name = "field_asteroids"
    orient_mesh_for_kind(cluster, "boulder")
    base.set_white_color0(cluster)

    out_path = os.path.join(MODELS_DIR, "field-asteroids.glb")
    base.export_webp_glb(cluster, out_path, quality=84)
    base.render_studio_preview(cluster, os.path.join(PREVIEW_DIR, "field-asteroids.png"))
    tris = base.count_tris(cluster)
    kb = os.path.getsize(out_path) / 1024.0
    print(f"[AI3D] field-asteroids    | tris={tris:,} | {kb:6.1f} KB", flush=True)


def main():
    argv = sys.argv
    only = None
    if "--" in argv:
        extra = argv[argv.index("--") + 1:]
        for i, a in enumerate(extra):
            if a == "--only" and i + 1 < len(extra):
                only = [x.strip() for x in extra[i + 1].split(",") if x.strip()]

    all_keys = list(STRUCT_PROFILES.keys()) + ["field-asteroids"]
    targets = all_keys if (not only or "all" in only) else only

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    for key in targets:
        if key == "field-asteroids":
            build_field_asteroids_ai3d()
        elif key in STRUCT_PROFILES:
            bake_single_structure(STRUCT_PROFILES[key])
        else:
            print(f"[AI3D] Unknown target: {key}", flush=True)
    print(f"\n[AI3D] Finished {len(targets)} structure targets!", flush=True)


if __name__ == "__main__":
    main()
