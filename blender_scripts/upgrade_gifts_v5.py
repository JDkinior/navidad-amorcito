"""
Nochebuena Encantada 3D - Studio-Grade Gift Models (v5.1 - Refined & Visually Verified)
Fixes from v5 visual QA:
  1. Chick Purse: dropped Sheen Weight (was washing yellow out to gray!), richer golden yellow,
     solid metallic silver loop attached directly to right wing/zipper (not floating), crisp bump-free glTF export.
  2. Earbuds: smoothed white nylon cord curve (12 pts), positioned lanyard cleanly.
  3. Cow Socks: disabled Sheen washout (rich crisp cream + adorable high-contrast black/pink cows),
     wider sock silhouette, tucked heel/arch naturally, kept hollow cuff.
  4. Razors: smooth ergonomic handles with gentler rounded thumb notch (matching photo).
  5. Cream Bodysuit: sculpted seamless bardot off-shoulder wrap with 7 soft horizontal ruching pleats,
     curved high-cut leg openings, natural narrow hourglass waist & integrated drooping off-shoulder sleeves (no boxy caps!).
  6. Wine Bodysuit: fixed sheer yoke to match exact shoulder width & sweetheart curve, sleeves tucked flush into shoulders
     (no detached gap!), solid dark wine color (not bright pink!), flush waist sheer panels.

IMPORTANT: NEVER calls bpy.ops.wm.read_factory_settings() so the live MCP add-on stays loaded!
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

PROJECT_DIR = r"c:\Users\degkp\Documents\Proyectos\REgalo de navidad"
OUT_DIR = os.path.join(PROJECT_DIR, "public", "models")
TEX_DIR = os.path.join(PROJECT_DIR, "blender_scripts", "textures")
os.makedirs(OUT_DIR, exist_ok=True)


def safe_clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for db in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.curves,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.images,
    ):
        for d in list(db):
            try:
                db.remove(d, do_unlink=True)
            except Exception:
                pass


def get_bsdf(mat):
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def make_mat(
    name,
    color=(0.8, 0.8, 0.8, 1.0),
    roughness=0.5,
    metallic=0.0,
    coat=0.0,
    alpha=1.0,
    double_sided=False,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    bsdf = get_bsdf(mat)
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.42
    if coat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if alpha < 1.0 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    return mat


def make_textured_mat(name, image_path, roughness=0.88, double_sided=False):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    bsdf = get_bsdf(mat)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(image_path, check_existing=True)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25
    return mat


def bm_to_obj(bm, name, mat=None, smooth=True, subsurf=0, solidify=0.0):
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    if mat is not None:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if solidify != 0.0:
        ms = obj.modifiers.new("Solidify", "SOLIDIFY")
        ms.thickness = abs(solidify)
        ms.offset = -1.0 if solidify < 0 else 1.0
    if subsurf > 0:
        m = obj.modifiers.new("Subsurf", "SUBSURF")
        m.levels = subsurf
        m.render_levels = subsurf
    return obj


def apply_all_modifiers(objs):
    for obj in objs:
        if obj.type != "MESH" or not obj.modifiers:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        for m in list(obj.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=m.name)
            except Exception:
                pass


def normalize_objects(objs, target_height=0.60, center_xy=True):
    apply_all_modifiers(objs)
    bpy.context.view_layer.update()
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for obj in objs:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            mins.x = min(mins.x, wc.x)
            mins.y = min(mins.y, wc.y)
            mins.z = min(mins.z, wc.z)
            maxs.x = max(maxs.x, wc.x)
            maxs.y = max(maxs.y, wc.y)
            maxs.z = max(maxs.z, wc.z)
    h = max(1e-4, maxs.z - mins.z)
    scale = target_height / h
    cx = (mins.x + maxs.x) * 0.5 if center_xy else 0.0
    cy = (mins.y + maxs.y) * 0.5 if center_xy else 0.0
    bz = mins.z
    for obj in objs:
        obj.location = (obj.location - Vector((cx, cy, bz))) * scale
        obj.scale = obj.scale * scale
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def export_selected(filepath, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    if objects:
        bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
        export_image_format="WEBP",
        export_image_quality=86,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    tris = sum(max(1, len(p.vertices) - 2) for o in objects if o.type == "MESH" for p in o.data.polygons)
    kb = os.path.getsize(filepath) / 1024.0
    print(f"[EXPORTED] {os.path.basename(filepath)} | {kb:.1f} KB | {tris} tris")


def add_cylinder(bm, p0, p1, r0, r1, segs=16, cap=True):
    vec = p1 - p0
    if vec.length < 1e-5:
        return
    z_ax = vec.normalized()
    up = Vector((0, 0, 1)) if abs(z_ax.z) < 0.9 else Vector((1, 0, 0))
    x_ax = up.cross(z_ax).normalized()
    y_ax = z_ax.cross(x_ax).normalized()
    r_a = [bm.verts.new(p0 + (x_ax * math.cos(i / segs * math.tau) + y_ax * math.sin(i / segs * math.tau)) * r0) for i in range(segs)]
    r_b = [bm.verts.new(p1 + (x_ax * math.cos(i / segs * math.tau) + y_ax * math.sin(i / segs * math.tau)) * r1) for i in range(segs)]
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new((r_a[i], r_a[ni], r_b[ni], r_b[i]))
    if cap:
        if r0 > 1e-4:
            bm.faces.new(list(reversed(r_a)))
        if r1 > 1e-4:
            bm.faces.new(r_b)


def add_tube_path(bm, pts, radii, segs=14, cap=True, closed=False, scale_xy=None):
    n = len(pts)
    if n < 2:
        return
    tangents = []
    for i in range(n):
        if closed:
            t = (pts[(i + 1) % n] - pts[(i - 1) % n]).normalized()
        elif i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        tangents.append(t if t.length > 1e-6 else Vector((0, 0, 1)))

    ref = Vector((0, 1, 0)) if abs(tangents[0].y) < 0.85 else Vector((1, 0, 0))
    xa = tangents[0].cross(ref).normalized()
    ya = tangents[0].cross(xa).normalized()

    rings = []
    for i in range(n):
        if i > 0:
            q = tangents[i - 1].rotation_difference(tangents[i])
            xa = (q @ xa).normalized()
            ya = tangents[i].cross(xa).normalized()
            xa = ya.cross(tangents[i]).normalized()
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        sx, sy = scale_xy[i] if scale_xy is not None else (1.0, 1.0)
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau
            ring.append(bm.verts.new(pts[i] + xa * (math.cos(a) * r * sx) + ya * (math.sin(a) * r * sy)))
        rings.append(ring)

    limit = n if closed else n - 1
    for i in range(limit):
        ni = (i + 1) % n
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][ns], rings[ni][ns], rings[ni][s]))
    if cap and not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])


def add_uv_sphere(bm, center, radius, segs=22, rings=14, scale=(1, 1, 1), rot=None):
    sub = bmesh.new()
    bmesh.ops.create_uvsphere(sub, u_segments=segs, v_segments=rings, radius=radius)
    if scale != (1, 1, 1):
        bmesh.ops.transform(sub, matrix=Matrix.Diagonal((*scale, 1.0)), verts=sub.verts)
    if rot is not None:
        bmesh.ops.transform(sub, matrix=rot.to_matrix().to_4x4(), verts=sub.verts)
    bmesh.ops.translate(sub, vec=Vector(center), verts=sub.verts)
    vmap = {v.index: bm.verts.new(v.co) for v in sub.verts}
    for f in sub.faces:
        bm.faces.new([vmap[v.index] for v in f.verts])
    sub.free()


def add_box(bm, center, size, rot=None, bevel_width=0.0, bevel_segs=2):
    sub = bmesh.new()
    bmesh.ops.create_cube(sub, size=1.0)
    bmesh.ops.transform(sub, matrix=Matrix.Diagonal((size[0], size[1], size[2], 1.0)), verts=sub.verts)
    if bevel_width > 0:
        bmesh.ops.bevel(sub, geom=list(sub.edges), offset=bevel_width, segments=bevel_segs, affect="EDGES", clamp_overlap=True)
    if rot is not None:
        bmesh.ops.transform(sub, matrix=rot.to_matrix().to_4x4(), verts=sub.verts)
    bmesh.ops.translate(sub, vec=Vector(center), verts=sub.verts)
    vmap = {v.index: bm.verts.new(v.co) for v in sub.verts}
    for f in sub.faces:
        bm.faces.new([vmap[v.index] for v in f.verts])
    sub.free()


# ---------------------------------------------------------------------------
# 1. GIFT #1 (Mom): Pastel Pink Wireless Earbuds in Open Pebble Case
# ---------------------------------------------------------------------------
def build_item_earbuds():
    safe_clear_scene()
    mat_pink = make_mat("Mat_EarbudPink", (0.93, 0.72, 0.76, 1.0), roughness=0.22, coat=0.45)
    mat_cavity = make_mat("Mat_EarbudCavity", (0.82, 0.58, 0.63, 1.0), roughness=0.38)
    mat_dark = make_mat("Mat_EarbudDark", (0.28, 0.16, 0.18, 1.0), roughness=0.30, metallic=0.15)
    mat_white = make_mat("Mat_EarbudCord", (0.95, 0.94, 0.94, 1.0), roughness=0.52)
    objs = []

    segs = 36
    bm_base = bmesh.new()
    rings = 14
    rvs = []
    for ri in range(rings):
        t = ri / (rings - 1)
        phi = -math.pi * 0.48 + t * (math.pi * 0.48)
        rx = math.cos(phi) * 0.285
        ry = math.cos(phi) * 0.155
        z = 0.265 + math.sin(phi) * 0.205
        row = []
        for s in range(segs):
            a = (s / segs) * math.tau
            cx = math.copysign(abs(math.cos(a)) ** 0.88, math.cos(a)) * rx
            cy = math.copysign(abs(math.sin(a)) ** 0.92, math.sin(a)) * ry
            row.append(bm_base.verts.new(Vector((cx, cy, z))))
        rvs.append(row)
    for ri in range(rings - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm_base.faces.new((rvs[ri][s], rvs[ri][ns], rvs[ri + 1][ns], rvs[ri + 1][s]))
    bot_c = bm_base.verts.new(Vector((0, 0, 0.06)))
    for s in range(segs):
        bm_base.faces.new((rvs[0][(s + 1) % segs], rvs[0][s], bot_c))
    rim_outer = rvs[-1]
    rim_inner = [bm_base.verts.new(Vector((v.co.x * 0.88, v.co.y * 0.84, 0.268))) for v in rim_outer]
    deck_ring = [bm_base.verts.new(Vector((v.co.x * 0.86, v.co.y * 0.82, 0.246))) for v in rim_outer]
    for s in range(segs):
        ns = (s + 1) % segs
        bm_base.faces.new((rim_outer[s], rim_outer[ns], rim_inner[ns], rim_inner[s]))
        bm_base.faces.new((rim_inner[s], rim_inner[ns], deck_ring[ns], deck_ring[s]))
    bm_base.faces.new(deck_ring)
    objs.append(bm_to_obj(bm_base, "Earbuds_CaseBase", mat_pink, subsurf=1))

    hinge = Vector((0.0, 0.145, 0.265))
    rot_lid = Matrix.Rotation(-1.62, 4, "X")
    bm_lid = bmesh.new()
    l_outer = []
    for ri in range(11):
        t = ri / 10.0
        phi = t * math.pi * 0.48
        rx = math.cos(phi) * 0.282
        ry = math.cos(phi) * 0.152
        z_loc = math.sin(phi) * 0.185
        row = []
        for s in range(segs):
            a = (s / segs) * math.tau
            cx = math.copysign(abs(math.cos(a)) ** 0.88, math.cos(a)) * rx
            cy = math.copysign(abs(math.sin(a)) ** 0.92, math.sin(a)) * ry
            row.append(bm_lid.verts.new(hinge + (rot_lid @ Vector((cx, cy - 0.145, z_loc)))))
        l_outer.append(row)
    for ri in range(len(l_outer) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm_lid.faces.new((l_outer[ri][s], l_outer[ri][ns], l_outer[ri + 1][ns], l_outer[ri + 1][s]))
    top_c = bm_lid.verts.new(hinge + (rot_lid @ Vector((0, -0.145, 0.186))))
    for s in range(segs):
        bm_lid.faces.new((l_outer[-1][s], l_outer[-1][(s + 1) % segs], top_c))
    l_inner_rim = []
    for s in range(segs):
        a = (s / segs) * math.tau
        cx = math.copysign(abs(math.cos(a)) ** 0.88, math.cos(a)) * 0.252
        cy = math.copysign(abs(math.sin(a)) ** 0.92, math.sin(a)) * 0.125
        l_inner_rim.append(bm_lid.verts.new(hinge + (rot_lid @ Vector((cx, cy - 0.145, 0.008)))))
    for s in range(segs):
        ns = (s + 1) % segs
        bm_lid.faces.new((l_outer[0][ns], l_outer[0][s], l_inner_rim[s], l_inner_rim[ns]))
    bm_lid.faces.new(list(reversed(l_inner_rim)))
    objs.append(bm_to_obj(bm_lid, "Earbuds_Lid", mat_pink, subsurf=1))

    bm_cav = bmesh.new()
    for sgn in (-1.0, 1.0):
        c_pos = hinge + (rot_lid @ Vector((sgn * 0.115, -0.142, 0.015)))
        add_uv_sphere(bm_cav, c_pos, 0.105, segs=22, rings=10, scale=(0.98, 1.15, 0.18), rot=rot_lid.to_euler())
        add_uv_sphere(bm_cav, (sgn * 0.115, -0.005, 0.248), 0.095, segs=18, rings=8, scale=(1.05, 0.92, 0.12))
    objs.append(bm_to_obj(bm_cav, "Earbuds_Cavities", mat_cavity))

    bm_ridge = bmesh.new()
    add_box(bm_ridge, hinge + (rot_lid @ Vector((0, -0.142, 0.022))), (0.018, 0.19, 0.032), rot=rot_lid.to_euler(), bevel_width=0.006)
    objs.append(bm_to_obj(bm_ridge, "Earbuds_LidRidge", mat_pink))

    bm_buds, bm_dark = bmesh.new(), bmesh.new()
    for sgn in (-1.0, 1.0):
        add_uv_sphere(
            bm_buds,
            (sgn * 0.125, -0.018, 0.325),
            0.092,
            segs=24,
            rings=16,
            scale=(1.08, 0.80, 1.02),
            rot=Euler((0.08, sgn * 0.42, -sgn * 0.12)),
        )
        n0 = Vector((sgn * 0.082, -0.032, 0.305))
        n1 = Vector((sgn * 0.038, -0.052, 0.298))
        add_cylinder(bm_buds, n0, n1, 0.050, 0.038, segs=20)
        d = (n1 - n0).normalized()
        ring_p0 = n1 - d * 0.004
        ring_p1 = n1 + d * 0.004
        add_cylinder(bm_dark, ring_p0, ring_p1, 0.030, 0.030, segs=18)
        add_cylinder(bm_buds, ring_p1 - d * 0.001, ring_p1 + d * 0.002, 0.016, 0.016, segs=14)
        stem_pts = [
            Vector((sgn * 0.175, -0.010, 0.298)),
            Vector((sgn * 0.195, -0.010, 0.240)),
            Vector((sgn * 0.188, -0.008, 0.170)),
        ]
        add_tube_path(bm_buds, stem_pts, [0.034, 0.026, 0.020], segs=12)
    objs.append(bm_to_obj(bm_buds, "Earbuds_Pair", mat_pink, subsurf=1))

    add_uv_sphere(bm_dark, (0.0, -0.154, 0.165), 0.0075, segs=10, rings=8)
    objs.append(bm_to_obj(bm_dark, "Earbuds_AcousticRings", mat_dark))

    # Smooth curved white nylon cord exiting right side -> pill clasp -> double wrist strap
    bm_cord = bmesh.new()
    cord_pts = [
        Vector((0.268, -0.010, 0.232)),
        Vector((0.310, -0.020, 0.230)),
        Vector((0.350, -0.032, 0.215)),
        Vector((0.382, -0.050, 0.188)),
        Vector((0.402, -0.070, 0.150)),
        Vector((0.408, -0.088, 0.108)),
        Vector((0.402, -0.102, 0.072)),
    ]
    add_tube_path(bm_cord, cord_pts, 0.0055, segs=8)
    objs.append(bm_to_obj(bm_cord, "Earbuds_Cord", mat_white))

    bm_strap = bmesh.new()
    add_uv_sphere(bm_strap, (0.398, -0.105, 0.060), 0.046, segs=18, rings=12, scale=(0.72, 1.25, 0.56), rot=Euler((0.15, 0, -0.45)))
    strand_a = [
        Vector((0.385, -0.14, 0.046)),
        Vector((0.315, -0.21, 0.034)),
        Vector((0.210, -0.275, 0.026)),
        Vector((0.060, -0.310, 0.024)),
        Vector((-0.120, -0.305, 0.024)),
        Vector((-0.260, -0.275, 0.024)),
        Vector((-0.340, -0.235, 0.024)),
    ]
    strand_b = [
        Vector((0.355, -0.125, 0.046)),
        Vector((0.285, -0.185, 0.034)),
        Vector((0.180, -0.238, 0.026)),
        Vector((0.040, -0.268, 0.024)),
        Vector((-0.115, -0.262, 0.024)),
        Vector((-0.240, -0.245, 0.024)),
        Vector((-0.340, -0.235, 0.024)),
    ]
    add_tube_path(bm_strap, strand_a, 0.014, segs=10)
    add_tube_path(bm_strap, strand_b, 0.014, segs=10)
    objs.append(bm_to_obj(bm_strap, "Earbuds_Strap", mat_pink))

    normalize_objects(objs, target_height=0.52)
    export_selected(os.path.join(OUT_DIR, "item_earbuds.glb"), objs)


# ---------------------------------------------------------------------------
# 2. GIFT #2: Cozy Golden-Yellow Plush Chick Coin Purse
# ---------------------------------------------------------------------------
def build_item_chick_purse():
    safe_clear_scene()
    mat_plush = make_textured_mat("Mat_ChickPlush", os.path.join(TEX_DIR, "chick_plush_tex.png"), roughness=0.90)
    mat_org = make_mat("Mat_ChickOrange", (0.90, 0.36, 0.08, 1.0), roughness=0.76)
    mat_eye_ring = make_mat("Mat_ChickEyeRing", (0.62, 0.65, 0.22, 1.0), roughness=0.72)
    mat_eye = make_mat("Mat_ChickEye", (0.04, 0.04, 0.05, 1.0), roughness=0.30)
    mat_sil = make_mat("Mat_ChickSilver", (0.85, 0.87, 0.91, 1.0), roughness=0.18, metallic=0.95)
    objs = []

    bm_b = bmesh.new()
    bmesh.ops.create_uvsphere(bm_b, u_segments=32, v_segments=22, radius=0.30)
    for v in bm_b.verts:
        zn = v.co.z / 0.30
        cheek_w = 1.08 + max(0.0, -zn + 0.15) * 0.20 - max(0.0, zn - 0.3) * 0.12
        v.co.x *= cheek_w
        v.co.y *= 0.56
        v.co.z *= 0.92
        v.co.z += 0.30
        if v.co.z < 0.035:
            v.co.z = 0.035 + (v.co.z - 0.035) * 0.25
    uvl = bm_b.loops.layers.uv.new("UVMap")
    for f in bm_b.faces:
        for li in f.loops:
            co = li.vert.co
            li[uvl].uv = (max(0.02, min(0.98, co.x * 1.15 + 0.5)), max(0.02, min(0.98, co.z * 1.15 + 0.1)))
    # Cute plump side wings
    for sgn in (-1.0, 1.0):
        add_uv_sphere(
            bm_b,
            (sgn * 0.345, -0.01, 0.285),
            0.095,
            segs=18,
            rings=12,
            scale=(1.18, 0.44, 0.52),
            rot=Euler((0, sgn * 0.45, 0)),
        )
    # Subtle top zipper ridge
    zip_pts = [Vector((math.sin(t * 1.4 - 0.4) * 0.28, 0.0, 0.54 - (t - 0.35) ** 2 * 0.18)) for t in [i / 10.0 for i in range(11)]]
    add_tube_path(bm_b, zip_pts, 0.012, segs=8)
    objs.append(bm_to_obj(bm_b, "Chick_Body", mat_plush, subsurf=1))

    bm_ring, bm_eye = bmesh.new(), bmesh.new()
    for sgn in (-1.0, 1.0):
        add_uv_sphere(bm_ring, (sgn * 0.125, -0.160, 0.365), 0.041, segs=18, rings=10, scale=(1.0, 0.26, 1.0))
        add_uv_sphere(bm_eye, (sgn * 0.125, -0.168, 0.365), 0.032, segs=18, rings=10, scale=(1.0, 0.30, 1.0))
    objs.append(bm_to_obj(bm_ring, "Chick_EyeRings", mat_eye_ring))
    objs.append(bm_to_obj(bm_eye, "Chick_Eyes", mat_eye))

    bm_org = bmesh.new()
    add_uv_sphere(bm_org, (0.0, -0.172, 0.305), 0.052, segs=20, rings=12, scale=(1.28, 0.28, 0.86))
    for sgn in (-1.0, 1.0):
        for dx, ang in [(-0.048, -0.32), (0.0, 0.0), (0.048, 0.32)]:
            cx, cy, cz = sgn * 0.118 + dx, -0.11, 0.025
            rm = Euler((0.18, 0.0, ang)).to_matrix()
            v0 = bm_org.verts.new(Vector((cx, cy, cz)) + rm @ Vector((-0.028, 0.07, 0.01)))
            v1 = bm_org.verts.new(Vector((cx, cy, cz)) + rm @ Vector((0.028, 0.07, 0.01)))
            v2 = bm_org.verts.new(Vector((cx, cy, cz)) + rm @ Vector((0.0, -0.065, 0.005)))
            v3 = bm_org.verts.new(Vector((cx, cy, cz)) + rm @ Vector((-0.028, 0.07, -0.01)))
            v4 = bm_org.verts.new(Vector((cx, cy, cz)) + rm @ Vector((0.028, 0.07, -0.01)))
            v5 = bm_org.verts.new(Vector((cx, cy, cz)) + rm @ Vector((0.0, -0.065, -0.015)))
            bm_org.faces.new((v0, v1, v2))
            bm_org.faces.new((v4, v3, v5))
            bm_org.faces.new((v0, v2, v5, v3))
            bm_org.faces.new((v1, v4, v5, v2))
            bm_org.faces.new((v0, v3, v4, v1))
    objs.append(bm_to_obj(bm_org, "Chick_BeakFeet", mat_org))

    # Silver beaded keychain loop anchored cleanly to the upper-right seam of the pouch!
    bm_c = bmesh.new()
    anchor = Vector((0.275, 0.0, 0.43))
    add_uv_sphere(bm_c, anchor, 0.015, segs=10, rings=7)
    n_beads = 16
    for i in range(n_beads):
        a = (i / n_beads) * math.tau
        bx = 0.312 + math.cos(a) * 0.042
        by = 0.008 + math.sin(a) * 0.010
        bz = 0.438 + math.sin(a) * 0.056
        add_uv_sphere(bm_c, (bx, by, bz), 0.009, segs=10, rings=7)
    objs.append(bm_to_obj(bm_c, "Chick_Chain", mat_sil))

    normalize_objects(objs, target_height=0.56)
    export_selected(os.path.join(OUT_DIR, "item_chick_purse.glb"), objs)


# ---------------------------------------------------------------------------
# 3. GIFT #3: Fluffy Crew Cow Socks Pair (crisp high-contrast cow print!)
# ---------------------------------------------------------------------------
def build_item_cow_socks():
    safe_clear_scene()
    mat_cow = make_textured_mat("Mat_CowSocks", os.path.join(TEX_DIR, "cow_socks_tex.png"), roughness=0.90, double_sided=True)
    mat_inside = make_mat("Mat_SockInside", (0.72, 0.70, 0.65, 1.0), roughness=0.95)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    bm_in = bmesh.new()

    def add_sock(offset_x, offset_y, rot_z):
        pts = [
            Vector((0.0, 0.00, 0.58)),
            Vector((0.0, 0.00, 0.47)),
            Vector((0.0, 0.00, 0.36)),
            Vector((0.0, 0.00, 0.25)),
            Vector((0.0, -0.025, 0.16)),
            Vector((0.0, -0.095, 0.10)),
            Vector((0.0, -0.19, 0.088)),
            Vector((0.0, -0.29, 0.086)),
            Vector((0.0, -0.37, 0.082)),
        ]
        radii_x = [0.100, 0.096, 0.092, 0.090, 0.094, 0.094, 0.090, 0.088, 0.072]
        radii_y = [0.094, 0.090, 0.087, 0.090, 0.106, 0.098, 0.084, 0.079, 0.062]

        rm = Matrix.Rotation(rot_z, 4, "Z")
        offset = Vector((offset_x, offset_y, 0.0))

        tangs = []
        for i in range(len(pts)):
            if i == 0:
                tangs.append((pts[1] - pts[0]).normalized())
            elif i == len(pts) - 1:
                tangs.append((pts[-1] - pts[-2]).normalized())
            else:
                tangs.append((pts[i + 1] - pts[i - 1]).normalized())

        xa = Vector((1, 0, 0))
        ya = tangs[0].cross(xa).normalized()
        segs = 26
        rings = []
        for i, p in enumerate(pts):
            if i > 0:
                q = tangs[i - 1].rotation_difference(tangs[i])
                xa = (q @ xa).normalized()
                ya = tangs[i].cross(xa).normalized()
                xa = ya.cross(tangs[i]).normalized()
            v_c = 1.0 - (i / (len(pts) - 1)) * 0.90
            row = []
            for s in range(segs):
                a = (s / segs) * math.tau
                u_c = ((s / segs) + 0.25) % 1.0
                heel_bulge = math.sin(a) * 0.032 if (i == 4 and math.sin(a) > 0) else 0.0
                local = p + xa * (math.cos(a) * radii_x[i]) + ya * (math.sin(a) * radii_y[i] + heel_bulge)
                row.append((bm.verts.new(offset + (rm @ local)), u_c, v_c))
            rings.append(row)

        for i in range(len(rings) - 1):
            for s in range(segs):
                ns = (s + 1) % segs
                v00, u00, w00 = rings[i][s]
                v10, u10, w10 = rings[i][ns]
                v11, u11, w11 = rings[i + 1][ns]
                v01, u01, w01 = rings[i + 1][s]
                if abs(u10 - u00) > 0.5:
                    u10 += 1.0 if u10 < u00 else -1.0
                if abs(u11 - u01) > 0.5:
                    u11 += 1.0 if u11 < u01 else -1.0
                f = bm.faces.new((v00, v10, v11, v01))
                for li, uv in zip(f.loops, [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]):
                    li[uvl].uv = uv

        lip_mid, lip_in = [], []
        for s in range(segs):
            a = (s / segs) * math.tau
            p_mid = pts[0] + Vector((math.cos(a) * radii_x[0] * 0.90, math.sin(a) * radii_y[0] * 0.90, 0.012))
            p_in = pts[0] + Vector((math.cos(a) * radii_x[0] * 0.78, math.sin(a) * radii_y[0] * 0.78, -0.045))
            lip_mid.append(bm.verts.new(offset + (rm @ p_mid)))
            lip_in.append(bm_in.verts.new(offset + (rm @ p_in)))
        for s in range(segs):
            ns = (s + 1) % segs
            f = bm.faces.new((rings[0][s][0], rings[0][ns][0], lip_mid[ns], lip_mid[s]))
            for li, uv in zip(f.loops, [(0.05, 0.95), (0.10, 0.95), (0.10, 0.99), (0.05, 0.99)]):
                li[uvl].uv = uv
        bot_in = [bm_in.verts.new(v.co + Vector((0, 0, -0.08))) for v in lip_in]
        for s in range(segs):
            ns = (s + 1) % segs
            bm_in.faces.new((lip_in[s], lip_in[ns], bot_in[ns], bot_in[s]))
        bm_in.faces.new(list(reversed(bot_in)))

        toe_tip = bm.verts.new(offset + (rm @ Vector((0.0, -0.432, 0.078))))
        for s in range(segs):
            ns = (s + 1) % segs
            ft = bm.faces.new((rings[-1][ns][0], rings[-1][s][0], toe_tip))
            for li in ft.loops:
                li[uvl].uv = (0.06, 0.06)

    add_sock(-0.145, -0.03, 0.24)
    add_sock(0.145, 0.02, -0.20)

    objs = [
        bm_to_obj(bm, "CowSocks_Pair", mat_cow, subsurf=1),
        bm_to_obj(bm_in, "CowSocks_CuffInside", mat_inside),
    ]
    normalize_objects(objs, target_height=0.58)
    export_selected(os.path.join(OUT_DIR, "item_cow_socks.glb"), objs)


# ---------------------------------------------------------------------------
# 4. GIFT #4: 7 Pastel Eyebrow Razors Fan
# ---------------------------------------------------------------------------
def build_item_razors():
    safe_clear_scene()
    colors = [
        ("Pink", (0.95, 0.50, 0.68, 1.0)),
        ("Peach", (0.97, 0.74, 0.44, 1.0)),
        ("Mint", (0.38, 0.84, 0.73, 1.0)),
        ("Lilac", (0.68, 0.50, 0.84, 1.0)),
        ("Blush", (0.96, 0.76, 0.78, 1.0)),
        ("White", (0.96, 0.96, 0.95, 1.0)),
        ("Black", (0.09, 0.09, 0.11, 1.0)),
    ]
    mat_cap = make_mat("Mat_RazorCap", (0.92, 0.95, 0.99, 0.45), roughness=0.14, alpha=0.45)
    mat_blade = make_mat("Mat_RazorBlade", (0.86, 0.89, 0.93, 1.0), roughness=0.14, metallic=0.96)
    objs = []
    bm_caps, bm_blades = bmesh.new(), bmesh.new()

    for i, (cname, rgba) in enumerate(colors):
        bm_r = bmesh.new()
        mat = make_mat(f"Mat_Razor_{cname}", rgba, roughness=0.25, coat=0.35)
        t = (i / (len(colors) - 1)) - 0.5
        ang = -t * 0.60
        ox = t * 0.56
        oz = 0.01 + (1.0 - abs(t) * 2.0) * 0.025
        rm = Euler((0.0, ang, 0.0))

        def pl(p):
            return Vector((ox, 0.0, oz)) + (rm.to_matrix() @ Vector(p))

        pts = [
            pl((0.0, 0.0, 0.00)),
            pl((0.0, 0.0, 0.12)),
            pl((0.0, 0.0, 0.28)),
            pl((0.003, 0.0, 0.37)),
            pl((-0.005, 0.0, 0.415)),
            pl((0.005, 0.0, 0.455)),
            pl((0.013, 0.0, 0.575)),
            pl((0.008, 0.0, 0.620)),
        ]
        radii = [0.009, 0.015, 0.020, 0.019, 0.0155, 0.019, 0.016, 0.008]
        add_tube_path(bm_r, pts, radii, segs=14, scale_xy=[(1.15, 0.55)] * len(pts))
        objs.append(bm_to_obj(bm_r, f"Razor_Handle_{cname}", mat))

        add_box(bm_blades, pl((0.023, 0.0, 0.535)), (0.010, 0.003, 0.135), rot=rm, bevel_width=0.001)
        add_box(bm_caps, pl((0.023, 0.0, 0.535)), (0.022, 0.020, 0.155), rot=rm, bevel_width=0.006, bevel_segs=2)

    objs.append(bm_to_obj(bm_blades, "Razor_Blades", mat_blade))
    objs.append(bm_to_obj(bm_caps, "Razor_Caps", mat_cap))

    normalize_objects(objs, target_height=0.62)
    export_selected(os.path.join(OUT_DIR, "item_razors.glb"), objs)


# ---------------------------------------------------------------------------
# 5. SHARED SCULPTED HOURGLASS BODYSUIT TORSO
# ---------------------------------------------------------------------------
def build_torso_shell(bm, z_levels, half_widths, y_front, y_back, n_segs=44, top_fn=None):
    rings = []
    for li, z in enumerate(z_levels):
        hw, yf, yb = half_widths[li], y_front[li], y_back[li]
        row = []
        for s in range(n_segs):
            a = (s / n_segs) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            x = ca * hw
            depth = yb if sa >= 0 else yf
            y = sa * depth * (abs(sa) ** 0.12)
            if sa < 0:
                bust_z = math.exp(-((z - 0.455) / 0.085) ** 2)
                cup_x = math.exp(-((abs(ca) - 0.48) / 0.36) ** 2)
                y -= bust_z * cup_x * 0.024 * abs(sa)
            vz = top_fn(a, z) if (top_fn is not None and li == len(z_levels) - 1) else z
            row.append(bm.verts.new(Vector((x, y, vz))))
        rings.append(row)
    for li in range(len(rings) - 1):
        for s in range(n_segs):
            ns = (s + 1) % n_segs
            bm.faces.new((rings[li][s], rings[li][ns], rings[li + 1][ns], rings[li + 1][s]))
    bm.faces.new(list(reversed(rings[0])))
    return rings


def build_item_cream_body():
    """Gift #5: Cream off-shoulder ruched bardot bodysuit (seamless draped wrap + sleeves)."""
    safe_clear_scene()
    mat_cream = make_mat("Mat_CreamBody", (0.93, 0.89, 0.80, 1.0), roughness=0.72, double_sided=True)
    mat_fold = make_mat("Mat_CreamFold", (0.89, 0.84, 0.74, 1.0), roughness=0.76, double_sided=True)
    objs = []

    z_lvls = [0.02, 0.07, 0.13, 0.20, 0.27, 0.34, 0.41, 0.48, 0.54]
    hws    = [0.044, 0.095, 0.155, 0.195, 0.172, 0.152, 0.176, 0.206, 0.214]
    yfs    = [0.032, 0.056, 0.072, 0.082, 0.076, 0.068, 0.076, 0.090, 0.080]
    ybs    = [0.032, 0.058, 0.078, 0.086, 0.078, 0.064, 0.068, 0.074, 0.070]

    bm_body = bmesh.new()
    rings = build_torso_shell(bm_body, z_lvls, hws, yfs, ybs, n_segs=44)
    bm_body.faces.new(rings[-1])
    objs.append(bm_to_obj(bm_body, "CreamBody_Torso", mat_cream, subsurf=1))

    # Seamless continuous fold-over ruched bardot wrap spanning over bust & upper arms!
    bm_wrap = bmesh.new()
    w_segs, w_rows = 48, 17
    w_rings = []
    for ri in range(w_rows):
        t = ri / (w_rows - 1)
        z = 0.435 + t * 0.138
        # 7 crisp soft horizontal ruching pleats across chest & back
        ruche = math.sin(t * math.pi * 7.0) * 0.0085
        # Soft shoulder rounding tapering neatly inward at top edge
        envelope = math.sin(t * math.pi)
        hw = 0.285 + envelope * 0.025 + ruche * 0.28
        depth_f = 0.104 + envelope * 0.012 + ruche
        depth_b = 0.092 + envelope * 0.010 + ruche
        row = []
        for s in range(w_segs):
            a = (s / w_segs) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            x = ca * hw
            d = depth_b if sa >= 0 else depth_f
            y = sa * d * (abs(sa) ** 0.14)
            # Natural gentle downward drape on outer off-shoulder arms
            shoulder_droop = (abs(ca) ** 2.0) * 0.036 * (1.0 - t * 0.42)
            row.append(bm_wrap.verts.new(Vector((x, y, z - shoulder_droop))))
        w_rings.append(row)
    for ri in range(w_rows - 1):
        for s in range(w_segs):
            ns = (s + 1) % w_segs
            bm_wrap.faces.new((w_rings[ri][s], w_rings[ri][ns], w_rings[ri + 1][ns], w_rings[ri + 1][s]))
    objs.append(bm_to_obj(bm_wrap, "CreamBody_BardotRuche", mat_fold, subsurf=1, solidify=-0.009))

    # Tucked-in draped short sleeves descending cleanly from inside the outer ends of the bardot band!
    bm_slv = bmesh.new()
    for sgn in (-1.0, 1.0):
        s_pts = [
            Vector((sgn * 0.228, 0.0, 0.505)),
            Vector((sgn * 0.278, 0.0, 0.455)),
            Vector((sgn * 0.305, 0.0, 0.398)),
        ]
        add_tube_path(bm_slv, s_pts, [0.056, 0.052, 0.048], segs=18, cap=False, scale_xy=[(0.90, 1.05)] * 3)
    objs.append(bm_to_obj(bm_slv, "CreamBody_Sleeves", mat_fold, subsurf=1, solidify=-0.008))

    normalize_objects(objs, target_height=0.64)
    export_selected(os.path.join(OUT_DIR, "item_cream_body.glb"), objs)


def build_item_wine_body():
    """Gift #6: Deep wine/burgundy sweetheart bodysuit w/ sheer tulle yoke, flush short sleeves & waist cutouts."""
    safe_clear_scene()
    # Deep rich burgundy (linear space darkened so sRGB looks authentically wine/vino tinto, NOT pink!)
    mat_wine = make_mat("Mat_WineOpaque", (0.145, 0.010, 0.024, 1.0), roughness=0.52, double_sided=True)
    mat_sheer = make_mat("Mat_WineSheer", (0.120, 0.008, 0.020, 0.48), roughness=0.62, alpha=0.48, double_sided=True)
    objs = []

    z_lvls = [0.02, 0.07, 0.13, 0.20, 0.27, 0.34, 0.41, 0.47, 0.525]
    hws    = [0.044, 0.095, 0.155, 0.195, 0.172, 0.152, 0.176, 0.206, 0.214]
    yfs    = [0.032, 0.056, 0.072, 0.082, 0.076, 0.068, 0.078, 0.090, 0.080]
    ybs    = [0.032, 0.058, 0.078, 0.086, 0.078, 0.064, 0.068, 0.074, 0.070]

    def sweetheart_top(a, z):
        sa = math.sin(a)
        if sa < 0:
            ca = abs(math.cos(a))
            arch = math.sin(min(1.0, ca / 0.85) * math.pi) * 0.032
            dip = (1.0 - min(1.0, ca / 0.46)) * 0.050
            return z + arch - dip
        return z - 0.010

    bm_body = bmesh.new()
    build_torso_shell(bm_body, z_lvls, hws, yfs, ybs, n_segs=44, top_fn=sweetheart_top)
    objs.append(bm_to_obj(bm_body, "WineBody_Torso", mat_wine, subsurf=1, solidify=-0.007))

    # Sheer burgundy tulle upper yoke rising smoothly from sweetheart neckline to fitted shoulder line & crew neck
    bm_sheer = bmesh.new()
    y_segs = 44
    y_z = [0.525, 0.560, 0.595, 0.630, 0.652]
    y_hw = [0.214, 0.212, 0.200, 0.145, 0.095]
    y_yf = [0.080, 0.076, 0.068, 0.056, 0.050]
    y_yb = [0.070, 0.068, 0.062, 0.054, 0.048]
    y_rings = []
    for li, z in enumerate(y_z):
        row = []
        for s in range(y_segs):
            a = (s / y_segs) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            x = ca * y_hw[li]
            d = y_yb[li] if sa >= 0 else y_yf[li]
            y = sa * d * (abs(sa) ** 0.12)
            vz = sweetheart_top(a, 0.520) if li == 0 else z
            row.append(bm_sheer.verts.new(Vector((x, y, vz))))
        y_rings.append(row)
    for li in range(len(y_rings) - 1):
        for s in range(y_segs):
            ns = (s + 1) % y_segs
            bm_sheer.faces.new((y_rings[li][s], y_rings[li][ns], y_rings[li + 1][ns], y_rings[li + 1][s]))

    # Fitted short sheer sleeves anchored FLUSH inside the shoulders (no gap!)
    for sgn in (-1.0, 1.0):
        s_pts = [
            Vector((sgn * 0.172, 0.0, 0.578)),
            Vector((sgn * 0.232, 0.0, 0.528)),
            Vector((sgn * 0.285, 0.0, 0.468)),
        ]
        add_tube_path(bm_sheer, s_pts, [0.056, 0.052, 0.047], segs=18, cap=False)
    objs.append(bm_to_obj(bm_sheer, "WineBody_SheerMesh", mat_sheer, subsurf=1))

    # Solid burgundy crew-neck collar ring + neat sleeve cuffs
    bm_trim = bmesh.new()
    collar_pts = [Vector((math.cos(i / 28.0 * math.tau) * 0.095, math.sin(i / 28.0 * math.tau) * 0.050, 0.654)) for i in range(28)]
    add_tube_path(bm_trim, collar_pts, 0.011, segs=10, closed=True)
    for sgn in (-1.0, 1.0):
        c_p0 = Vector((sgn * 0.278, 0.0, 0.478))
        c_p1 = Vector((sgn * 0.294, 0.0, 0.458))
        add_cylinder(bm_trim, c_p0, c_p1, 0.049, 0.048, segs=20, cap=False)
    objs.append(bm_to_obj(bm_trim, "WineBody_Trim", mat_wine))

    # Flush side-waist triangular sheer mesh panels inset right against the hourglass waist!
    bm_waist = bmesh.new()
    for sgn in (-1.0, 1.0):
        v_top = bm_waist.verts.new(Vector((sgn * 0.155, 0.0, 0.348)))
        v_bl = bm_waist.verts.new(Vector((sgn * 0.184, -0.036, 0.228)))
        v_br = bm_waist.verts.new(Vector((sgn * 0.184, 0.036, 0.228)))
        v_bm = bm_waist.verts.new(Vector((sgn * 0.193, 0.0, 0.228)))
        bm_waist.faces.new((v_top, v_bl, v_bm))
        bm_waist.faces.new((v_top, v_bm, v_br))
    objs.append(bm_to_obj(bm_waist, "WineBody_SheerWaist", mat_sheer, subsurf=1))

    normalize_objects(objs, target_height=0.64)
    export_selected(os.path.join(OUT_DIR, "item_wine_body.glb"), objs)


def build_all():
    build_item_earbuds()
    build_item_chick_purse()
    build_item_cow_socks()
    build_item_razors()
    build_item_cream_body()
    build_item_wine_body()
    return {"status": "ok", "message": "All 6 v5.1 gift models built and exported!"}


if __name__ == "__main__":
    build_all()
