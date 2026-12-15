import math
import os
import sys
import bpy

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC_DIR = os.path.join(ROOT_DIR, "assets", "sector", "models", "silence-reach")
LOD_DIR = os.path.join(SRC_DIR, "lod")

DEFAULT_TARGET_TRIS = 2400
BINARY_TARGET_TRIS = 3600
MAX_TEX_DIM = 512


def scene_tri_count():
    total = 0
    for obj in bpy.data.objects:
        if obj.type != "MESH" or not obj.data:
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
    return total


def decimate_scene(target_tris):
    current = scene_tri_count()
    if current <= target_tris or current <= 0:
        return current
    ratio = max(0.03, min(1.0, float(target_tris) / float(current)))
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.data and len(o.data.polygons) > 12]
    for obj in meshes:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new(name="LODDecimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            obj.modifiers.remove(mod)
    return scene_tri_count()


def downscale_images(max_dim=MAX_TEX_DIM):
    for img in bpy.data.images:
        if img.source not in ("FILE", "GENERATED"):
            continue
        try:
            w, h = int(img.size[0]), int(img.size[1])
        except Exception:
            continue
        if w <= 0 or h <= 0 or (w <= max_dim and h <= max_dim):
            continue
        scale = float(max_dim) / float(max(w, h))
        nw = max(16, int(round(w * scale)))
        nh = max(16, int(round(h * scale)))
        try:
            img.scale(nw, nh)
        except Exception as err:
            print(f"[LOD] image scale skipped for {img.name}: {err}", file=sys.stderr)


def export_lod_glb(dst_path):
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    fmt_items = [item.identifier for item in props["export_image_format"].enum_items]
    img_fmt = "WEBP" if "WEBP" in fmt_items else "AUTO"
    kwargs = {
        "filepath": dst_path,
        "export_format": "GLB",
        "export_yup": True,
        "export_apply": True,
        "export_materials": "EXPORT",
        "export_vertex_color": "ACTIVE",
        "export_normals": True,
        "export_texcoords": True,
        "export_unused_images": False,
        "export_image_format": img_fmt,
    }
    if "export_image_quality" in props:
        kwargs["export_image_quality"] = 80
    if "export_webp_fallback" in props:
        kwargs["export_webp_fallback"] = False
    bpy.ops.export_scene.gltf(**kwargs)


def process_one(filename):
    src_path = os.path.join(SRC_DIR, filename)
    dst_path = os.path.join(LOD_DIR, filename)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src_path)
    before = scene_tri_count()
    target = BINARY_TARGET_TRIS if filename == "star-binary.glb" else DEFAULT_TARGET_TRIS
    after = decimate_scene(target)
    downscale_images(MAX_TEX_DIM)
    export_lod_glb(dst_path)
    src_kb = os.path.getsize(src_path) / 1024.0
    dst_kb = os.path.getsize(dst_path) / 1024.0
    print(f"[LOD] {filename}: tris {before} -> {after}, size {src_kb:.0f}KB -> {dst_kb:.0f}KB")


def main():
    os.makedirs(LOD_DIR, exist_ok=True)
    files = sorted(f for f in os.listdir(SRC_DIR) if f.lower().endswith(".glb"))
    if not files:
        raise RuntimeError(f"No .glb files found in {SRC_DIR}")
    for filename in files:
        process_one(filename)
    print(f"[LOD] Built {len(files)} LOD GLBs in {LOD_DIR}")


if __name__ == "__main__":
    main()
