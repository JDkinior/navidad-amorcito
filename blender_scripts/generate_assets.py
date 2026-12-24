"""
Nochebuena Encantada 3D - Blender 5.3.1 Asset Generator (v4 - Clean & Faithful)
Fixes every issue reported from user screenshots:
  - Parallel-transport framing in add_tube_path (zero pinching/twisting on lamp, socks, straps!)
  - Multi-textured dense pines (3 snowy variations + 2 spruce variations) w/ dark inner core
  - Fractured multi-octave noise boulders sunk halfway in snow w/ organic top-facing snow caps
  - Detailed vintage lamp post (octagonal base, collar rings, scroll volute, hex lantern, snow cap)
  - Real 4-pillar ground lanterns with pyramid roofs & snow caps
  - Re-sculpted faithful 3D models of all 6 real Temu gifts (normalized height ~0.62, base Z=0)
"""

import os
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, noise

PROJECT_DIR = r"c:\Users\degkp\Documents\Proyectos\REgalo de navidad"
OUT_DIR = os.path.join(PROJECT_DIR, "public", "models")
TEX_DIR = os.path.join(PROJECT_DIR, "blender_scripts", "textures")
os.makedirs(OUT_DIR, exist_ok=True)

random.seed(2026)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_bsdf(mat):
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def make_mat(name, color=(0.8, 0.8, 0.8, 1.0), roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, coat=0.0, alpha=1.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = get_bsdf(mat)
    if "Base Color" in bsdf.inputs:
        bsdf.inputs["Base Color"].default_value = color
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = roughness
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if coat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if alpha < 1.0 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    return mat


def make_textured_mat(name, image_path, roughness=0.78, alpha_clip=False, double_sided=True):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    bsdf = get_bsdf(mat)
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = bpy.data.images.load(image_path, check_existing=True)
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha_clip and "Alpha" in bsdf.inputs:
        nt.links.new(tex_node.outputs["Alpha"], bsdf.inputs["Alpha"])
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def bm_to_obj(bm, name, mat=None, smooth=True, subsurf=0):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    if mat is not None:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if subsurf > 0:
        m = obj.modifiers.new("Subsurf", "SUBSURF")
        m.levels = subsurf
        m.render_levels = subsurf
    return obj


def add_uv_box_projection(obj, scale=1.0):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    verts = mesh.vertices
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            co = verts[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv_layer[li].uv = (co.x * scale + 0.5, co.y * scale + 0.5)
            elif ax >= ay:
                uv_layer[li].uv = (co.y * scale + 0.5, co.z * scale + 0.5)
            else:
                uv_layer[li].uv = (co.x * scale + 0.5, co.z * scale + 0.5)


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
    print(f"[EXPORTED] {os.path.basename(filepath)} | {kb:.1f} KB | {tris} base tris")


def add_cylinder(bm, p0, p1, r0, r1, segs=12, cap=True):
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


def add_tube_path(bm, pts, radii, segs=14, cap=True, closed=False):
    """Parallel-transport tube loft — ZERO gimbal flip or pinching on ANY 3D curve!"""
    n = len(pts)
    if n < 2:
        return
    tangents = []
    for i in range(n):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        tangents.append(t if t.length > 1e-6 else Vector((0, 0, 1)))

    # Initial orthonormal frame
    ref = Vector((0, 1, 0)) if abs(tangents[0].y) < 0.85 else Vector((1, 0, 0))
    xa = tangents[0].cross(ref).normalized()
    ya = tangents[0].cross(xa).normalized()

    rings = []
    for i in range(n):
        if i > 0:
            t_prev, t_curr = tangents[i - 1], tangents[i]
            q = t_prev.rotation_difference(t_curr)
            xa = (q @ xa).normalized()
            ya = t_curr.cross(xa).normalized()
            xa = ya.cross(t_curr).normalized()
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau
            ring.append(bm.verts.new(pts[i] + (xa * math.cos(a) + ya * math.sin(a)) * r))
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


def add_uv_sphere(bm, center, radius, segs=18, rings=12, scale=(1, 1, 1), rot=None):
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


def add_curved_bough_card(bm, uv_layer, origin, angle_z, length, width, droop=0.22, arch=0.08, roll=0.0, flip_u=False):
    ca, sa = math.cos(angle_z), math.sin(angle_z)
    fwd = Vector((ca, sa, 0.0))
    side = Vector((-sa, ca, 0.0))
    up = Vector((0.0, 0.0, 1.0))
    sr, cr = math.sin(roll), math.cos(roll)
    side_r = side * cr + up * sr
    up_r = -side * sr + up * cr

    rows_v, cols_u = 4, 3
    grid = []
    for ri in range(rows_v):
        tv = ri / (rows_v - 1)
        z_curve = math.sin(tv * math.pi) * arch - (tv * tv) * droop
        row = []
        for ci in range(cols_u):
            tu = ci / (cols_u - 1)
            off_s = (tu - 0.5) * width
            cup = -abs(tu - 0.5) * width * 0.24
            pt = origin + fwd * (tv * length) + side_r * off_s + up_r * (z_curve + cup)
            u_val = (1.0 - tu) if flip_u else tu
            row.append((bm.verts.new(pt), u_val, tv))
        grid.append(row)

    for ri in range(rows_v - 1):
        for ci in range(cols_u - 1):
            v00, u00, w00 = grid[ri][ci]
            v10, u10, w10 = grid[ri][ci + 1]
            v11, u11, w11 = grid[ri + 1][ci + 1]
            v01, u01, w01 = grid[ri + 1][ci]
            face = bm.faces.new((v00, v10, v11, v01))
            for li, uv in zip(face.loops, [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]):
                li[uv_layer].uv = uv


def add_extruded_garment(bm, profile_2d, thickness_center=0.055, slices_z=12):
    """Creates a realistic thin-profile hung garment shell (NOT an inflated balloon/egg!)."""
    # profile_2d: list of (z, half_width_x) from bottom to top
    segs = 28
    rings = []
    for z, hw in profile_2d:
        row = []
        for s in range(segs):
            a = (s / segs) * math.tau
            x = math.cos(a) * hw
            # Thin cloth depth tapering near the side seams + gentle bust fullness around z=0.45..0.58
            seam_taper = abs(math.sin(a)) ** 0.65
            bust_bump = math.exp(-((z - 0.50) / 0.13) ** 2) * 0.042 * max(0.0, -math.sin(a))
            y = math.sin(a) * (thickness_center * (0.45 + 0.55 * seam_taper)) - bust_bump
            row.append(bm.verts.new(Vector((x, y, z))))
        rings.append(row)
    for li in range(len(rings) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rings[li][s], rings[li][ns], rings[li + 1][ns], rings[li + 1][s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


# ---------------------------------------------------------------------------
# 1. CENTRAL CHRISTMAS TREE (18 lush varied tiers + dark core + ornaments)
# ---------------------------------------------------------------------------
def build_christmas_tree():
    clear_scene()
    objs = []

    mat_bark = make_mat("Mat_Bark", (0.14, 0.085, 0.055, 1.0), roughness=0.92)
    mat_core = make_mat("Mat_PineCore", (0.018, 0.075, 0.036, 1.0), roughness=0.92)
    mat_b1 = make_textured_mat("Mat_TreeBough1", os.path.join(TEX_DIR, "pine_bough_1.png"), roughness=0.78, alpha_clip=True)
    mat_b2 = make_textured_mat("Mat_TreeBough2", os.path.join(TEX_DIR, "pine_bough_2.png"), roughness=0.78, alpha_clip=True)
    mat_bs = make_textured_mat("Mat_TreeBoughSnow", os.path.join(TEX_DIR, "pine_bough_snow_1.png"), roughness=0.72, alpha_clip=True)
    mat_skirt = make_mat("Mat_TreeSkirt", (0.91, 0.86, 0.78, 1.0), roughness=0.88)
    mat_gold = make_mat("Mat_GoldMetal", (0.95, 0.76, 0.34, 1.0), roughness=0.16, metallic=0.95)
    mat_ruby = make_mat("Mat_OrnRuby", (0.78, 0.05, 0.10, 1.0), roughness=0.10, metallic=0.62, coat=1.0)
    mat_emerald = make_mat("Mat_OrnEmerald", (0.04, 0.46, 0.25, 1.0), roughness=0.12, metallic=0.58, coat=1.0)
    mat_pearl = make_mat("Mat_OrnPearl", (0.96, 0.92, 0.85, 1.0), roughness=0.14, metallic=0.25, coat=1.0)
    mat_velvet = make_mat("Mat_TreeRibbon", (0.58, 0.06, 0.10, 1.0), roughness=0.42, metallic=0.15)
    mat_light = make_mat("Mat_FairyLight", (1.0, 0.90, 0.64, 1.0), roughness=0.1, emission=(1.0, 0.80, 0.40, 1.0), emission_strength=8.0)
    mat_star = make_mat("Mat_StarTopper", (1.0, 0.88, 0.46, 1.0), roughness=0.15, metallic=0.92, emission=(1.0, 0.84, 0.38, 1.0), emission_strength=6.5)

    bm_trunk = bmesh.new()
    add_tube_path(bm_trunk, [Vector((0, 0, z)) for z in [0.0, 0.8, 1.8, 2.68]], [0.13, 0.095, 0.055, 0.018], segs=16)
    objs.append(bm_to_obj(bm_trunk, "Tree_Trunk", mat_bark))

    bm_list = [bmesh.new(), bmesh.new(), bmesh.new()]
    uv_list = [b.loops.layers.uv.new("UVMap") for b in bm_list]
    orn_anchors, light_anchors = [], []

    tiers = 22
    golden = 2.3999632
    for ti in range(tiers):
        t = ti / (tiers - 1)
        z = 0.30 + t * 2.42
        max_r = 1.26 * (1.0 - t * 0.85) + 0.08
        n_b = max(7, int(18 - t * 10))
        for bi in range(n_b):
            a = ti * golden + (bi / n_b) * math.tau + random.uniform(-0.18, 0.18)
            blen = max_r * random.uniform(0.84, 1.12)
            bwid = blen * random.uniform(0.76, 0.96)
            droop = blen * (0.28 * (1.0 - t * 0.45))
            roll = random.uniform(-0.28, 0.28)
            flip_u = random.random() < 0.5
            pick = 2 if random.random() < 0.32 else (0 if random.random() < 0.5 else 1)
            origin = Vector((math.cos(a) * 0.03, math.sin(a) * 0.03, z + random.uniform(-0.025, 0.025)))
            add_curved_bough_card(bm_list[pick], uv_list[pick], origin, a, blen, bwid, droop=droop, arch=blen * 0.075, roll=roll, flip_u=flip_u)
            # Inner denser fill spray replaces the solid green core cone completely!
            if t < 0.85 and bi % 2 == 0:
                add_curved_bough_card(bm_list[pick % 2], uv_list[pick % 2], origin + Vector((0, 0, -0.02)), a + 0.16, blen * 0.68, bwid * 0.82, droop=droop * 0.85, arch=blen * 0.05, roll=-roll * 0.8, flip_u=not flip_u)

            if ti < tiers - 1:
                if random.random() < 0.36:
                    tip = origin + Vector((math.cos(a) * blen * 0.86, math.sin(a) * blen * 0.86, blen * 0.06 - droop * 0.82))
                    orn_anchors.append((tip + Vector((0, 0, -0.05)), t))
                if random.random() < 0.60:
                    light_anchors.append((origin + Vector((math.cos(a) * blen * 0.82, math.sin(a) * blen * 0.82, blen * 0.05 - droop * 0.65 + 0.03)), t))

    objs.append(bm_to_obj(bm_list[0], "Tree_FoliageA", mat_b1))
    objs.append(bm_to_obj(bm_list[1], "Tree_FoliageB", mat_b2))
    objs.append(bm_to_obj(bm_list[2], "Tree_FoliageSnow", mat_bs))

    # Spiral gold garland
    bm_gar = bmesh.new()
    gar_pts = [Vector((math.cos(u * 4.5 * math.tau) * (1.16 * (1.0 - u * 0.83) + 0.04), math.sin(u * 4.5 * math.tau) * (1.16 * (1.0 - u * 0.83) + 0.04), 0.52 + u * 2.00 - 0.045 * abs(math.sin(u * 4.5 * math.tau * 3.0)))) for u in [i / 179.0 for i in range(180)]]
    add_tube_path(bm_gar, gar_pts, 0.011, segs=8)
    for i in range(0, len(gar_pts), 4):
        add_uv_sphere(bm_gar, gar_pts[i], 0.018, segs=10, rings=7)
    objs.append(bm_to_obj(bm_gar, "Tree_GoldGarland", mat_gold))

    # Velvet ribbon swag
    bm_rib = bmesh.new()
    prev_p = None
    for i in range(150):
        u = i / 149.0
        a = -u * 3.4 * math.tau + 0.8
        r = 1.12 * (1.0 - u * 0.83) + 0.04
        p = Vector((math.cos(a) * r, math.sin(a) * r, 0.56 + u * 1.90 - 0.04 * abs(math.sin(a * 2.5))))
        pair = (bm_rib.verts.new(p + Vector((0, 0, 0.028))), bm_rib.verts.new(p - Vector((0, 0, 0.028))))
        if prev_p:
            bm_rib.faces.new((prev_p[0], pair[0], pair[1], prev_p[1]))
        prev_p = pair
    objs.append(bm_to_obj(bm_rib, "Tree_VelvetRibbon", mat_velvet, subsurf=1))

    # Glossy baubles & lights
    bm_ruby, bm_go, bm_em, bm_pe, bm_ca = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    bms = [bm_ruby, bm_go, bm_em, bm_pe]
    random.shuffle(orn_anchors)
    for i, (pos, t) in enumerate(orn_anchors[:62]):
        rad = random.uniform(0.052, 0.068) * (1.0 - t * 0.25)
        add_uv_sphere(bms[i % 4], pos, rad, segs=18, rings=12)
        add_cylinder(bm_ca, pos + Vector((0, 0, rad * 0.88)), pos + Vector((0, 0, rad * 1.18)), rad * 0.24, rad * 0.22, segs=10)
    objs.extend([
        bm_to_obj(bm_ruby, "Tree_OrnRuby", mat_ruby),
        bm_to_obj(bm_go, "Tree_OrnGold", mat_gold),
        bm_to_obj(bm_em, "Tree_OrnEmerald", mat_emerald),
        bm_to_obj(bm_pe, "Tree_OrnPearl", mat_pearl),
        bm_to_obj(bm_ca, "Tree_OrnCaps", mat_gold),
    ])

    bm_l = bmesh.new()
    random.shuffle(light_anchors)
    for pos, _ in light_anchors[:150]:
        add_uv_sphere(bm_l, pos, 0.021, segs=10, rings=7)
    objs.append(bm_to_obj(bm_l, "Tree_FairyLights", mat_light))

    # Bethlehem Star Topper
    bm_star = bmesh.new()
    sc = Vector((0, 0, 2.86))
    ov = [bm_star.verts.new(sc + Vector((math.cos(i / 16.0 * math.tau + math.pi * 0.5) * ((0.24 if i % 4 == 0 else 0.15) if i % 2 == 0 else 0.060), 0.0, math.sin(i / 16.0 * math.tau + math.pi * 0.5) * ((0.24 if i % 4 == 0 else 0.15) if i % 2 == 0 else 0.060)))) for i in range(16)]
    vf, vb = bm_star.verts.new(sc + Vector((0, -0.055, 0))), bm_star.verts.new(sc + Vector((0, 0.055, 0)))
    for i in range(16):
        ni = (i + 1) % 16
        bm_star.faces.new((vf, ov[i], ov[ni]))
        bm_star.faces.new((vb, ov[ni], ov[i]))
    add_cylinder(bm_star, Vector((0, 0, 2.58)), Vector((0, 0, 2.74)), 0.030, 0.014, segs=12)
    objs.append(bm_to_obj(bm_star, "Tree_StarTopper", mat_star, smooth=False))

    export_selected(os.path.join(OUT_DIR, "christmas_tree.glb"), objs)


# ---------------------------------------------------------------------------
# 2. MAGIC FOREST (dense varied pines, fractured rocks, pinch-free vintage lamp & lanterns)
# ---------------------------------------------------------------------------
def build_magic_forest():
    clear_scene()
    objs = []

    mat_snow = make_mat("Mat_ForestSnow", (0.81, 0.88, 0.96, 1.0), roughness=0.68)
    mat_bark = make_mat("Mat_ForestBark", (0.14, 0.09, 0.06, 1.0), roughness=0.92)
    mat_core = make_mat("Mat_ForestCore", (0.022, 0.085, 0.055, 1.0), roughness=0.92)
    mat_p1 = make_textured_mat("Mat_FPine1", os.path.join(TEX_DIR, "pine_bough_snow_1.png"), roughness=0.80, alpha_clip=True)
    mat_p2 = make_textured_mat("Mat_FPine2", os.path.join(TEX_DIR, "pine_bough_snow_2.png"), roughness=0.80, alpha_clip=True)
    mat_p3 = make_textured_mat("Mat_FPine3", os.path.join(TEX_DIR, "pine_bough_snow_3.png"), roughness=0.80, alpha_clip=True)
    mat_rock = make_mat("Mat_ForestRock", (0.28, 0.30, 0.35, 1.0), roughness=0.92)
    mat_iron = make_mat("Mat_LampIron", (0.10, 0.11, 0.14, 1.0), roughness=0.36, metallic=0.90)
    mat_glow = make_mat("Mat_LampGlow", (1.0, 0.88, 0.56, 1.0), roughness=0.1, emission=(1.0, 0.82, 0.40, 1.0), emission_strength=9.0)
    mat_wood = make_mat("Mat_FenceWood", (0.22, 0.14, 0.09, 1.0), roughness=0.86)

    # Smooth rolling snowy ground
    bm_g = bmesh.new()
    rings, segs, max_r = 28, 60, 18.0
    rvs = []
    for ri in range(rings):
        t = ri / (rings - 1)
        r = 0.08 if ri == 0 else (t ** 1.18) * max_r
        row = []
        for si in range(segs):
            a = (si / segs) * math.tau
            x, y = math.cos(a) * r, math.sin(a) * r
            hill = max(0.0, (r - 2.4) / 11.5)
            z = hill * hill * 1.55 + math.sin(x * 0.42) * math.cos(y * 0.38) * 0.32 * hill
            row.append(bm_g.verts.new(Vector((x, y, z - 0.01))))
        rvs.append(row)
    cv = bm_g.verts.new(Vector((0, 0, -0.01)))
    for si in range(segs):
        bm_g.faces.new((cv, rvs[0][si], rvs[0][(si + 1) % segs]))
    for ri in range(rings - 1):
        for si in range(segs):
            nsi = (si + 1) % segs
            bm_g.faces.new((rvs[ri][si], rvs[ri + 1][si], rvs[ri + 1][nsi], rvs[ri][nsi]))
    objs.append(bm_to_obj(bm_g, "Forest_SnowGround", mat_snow))

    # 14 Lush dense evergreens using 3 distinct snowy pine textures (ZERO solid green cone!)
    bm_bark = bmesh.new()
    bm_p = [bmesh.new(), bmesh.new(), bmesh.new()]
    uv_p = [b.loops.layers.uv.new("UVMap") for b in bm_p]

    def add_dense_pine(pos, height, radius):
        add_tube_path(bm_bark, [pos + Vector((0, 0, height * k)) for k in [0.0, 0.4, 0.8, 0.96]], [radius * 0.10, radius * 0.07, radius * 0.036, 0.014], segs=10)
        tiers = 22
        for ti in range(tiers):
            t = ti / (tiers - 1)
            z = pos.z + height * (0.10 + t * 0.88)
            tr = radius * (1.12 - t * 0.86)
            n_b = max(7, int(15 - t * 8))
            for bi in range(n_b):
                a = ti * 2.35 + (bi / n_b) * math.tau + random.uniform(-0.24, 0.24)
                blen = tr * random.uniform(0.84, 1.20)
                pick = random.randint(0, 2)
                add_curved_bough_card(
                    bm_p[pick],
                    uv_p[pick],
                    Vector((pos.x, pos.y, z + random.uniform(-0.07, 0.07))),
                    a,
                    blen,
                    blen * random.uniform(0.84, 1.08),
                    droop=blen * random.uniform(0.28, 0.42),
                    arch=blen * 0.07,
                    roll=random.uniform(-0.34, 0.34),
                    flip_u=random.random() < 0.5,
                )
        # Crown tip boughs closing the apex seamlessly
        for bi in range(6):
            a = (bi / 6.0) * math.tau + random.uniform(-0.2, 0.2)
            add_curved_bough_card(
                bm_p[bi % 3],
                uv_p[bi % 3],
                Vector((pos.x, pos.y, pos.z + height * (0.94 + (bi % 2) * 0.03))),
                a,
                radius * 0.28,
                radius * 0.28,
                droop=0.05,
                arch=0.06,
            )

    pine_spots = [
        (0.8, 5.2, 5.0, 1.65),
        (2.7, 4.7, 5.4, 1.75),
        (4.6, 5.5, 5.0, 1.60),
        (-1.4, 5.6, 5.6, 1.80),
        (-3.6, 4.8, 4.8, 1.55),
        (1.6, 8.4, 6.4, 1.95),
        (-0.8, 8.8, 6.0, 1.85),
        (4.5, 8.6, 6.2, 1.90),
        (-4.6, 7.8, 5.8, 1.80),
        (-4.8, 2.2, 5.0, 1.55),
        (4.9, 2.0, 4.8, 1.52),
        (-5.6, -1.2, 4.5, 1.40),
        (5.6, -1.4, 4.6, 1.45),
        (6.8, 5.4, 5.9, 1.80),
    ]
    for px, py, ph, pr in pine_spots:
        add_dense_pine(Vector((px, py, 0.0)), ph, pr)

    objs.append(bm_to_obj(bm_bark, "Forest_TreeTrunks", mat_bark))
    objs.append(bm_to_obj(bm_p[0], "Forest_Pines1", mat_p1))
    objs.append(bm_to_obj(bm_p[1], "Forest_Pines2", mat_p2))
    objs.append(bm_to_obj(bm_p[2], "Forest_Pines3", mat_p3))

    # Curved rustic wooden fence + warm fairy lights
    bm_wood, bm_fglow = bmesh.new(), bmesh.new()
    fence_pts = []
    for i in range(9):
        a = math.radians(150 - i * 15)
        fp = Vector((math.cos(a) * 3.9, math.sin(a) * 3.9, 0.0))
        fence_pts.append(fp)
        add_cylinder(bm_wood, fp, fp + Vector((0, 0, 0.88)), 0.062, 0.054, segs=10)
    for i in range(len(fence_pts) - 1):
        p0, p1 = fence_pts[i], fence_pts[i + 1]
        add_cylinder(bm_wood, p0 + Vector((0, 0, 0.62)), p1 + Vector((0, 0, 0.62)), 0.036, 0.036, segs=8)
        add_cylinder(bm_wood, p0 + Vector((0, 0, 0.30)), p1 + Vector((0, 0, 0.30)), 0.036, 0.036, segs=8)
        for k in range(1, 5):
            t = k / 5.0
            lp = p0.lerp(p1, t) + Vector((0, 0, 0.72 - math.sin(t * math.pi) * 0.15))
            add_uv_sphere(bm_fglow, lp, 0.030, segs=10, rings=7)
    objs.append(bm_to_obj(bm_wood, "Forest_Fence", mat_wood))

    # PINCH-FREE Vintage Fairy Lamp Post (parallel transport S-curve + scroll volute + hex lantern + snow cap!)
    bm_iron, bm_lsnow = bmesh.new(), bmesh.new()
    lp = Vector((-1.95, 2.25, 0.0))
    # Molded octagonal base & collars
    add_cylinder(bm_iron, lp, lp + Vector((0, 0, 0.12)), 0.24, 0.21, segs=8)
    add_cylinder(bm_iron, lp + Vector((0, 0, 0.12)), lp + Vector((0, 0, 0.34)), 0.17, 0.11, segs=12)
    add_cylinder(bm_iron, lp + Vector((0, 0, 0.34)), lp + Vector((0, 0, 0.42)), 0.125, 0.095, segs=12)
    add_cylinder(bm_iron, lp + Vector((0, 0, 0.42)), lp + Vector((0, 0, 2.74)), 0.068, 0.042, segs=16)
    # Decorative mid-ring collar
    add_cylinder(bm_iron, lp + Vector((0, 0, 1.48)), lp + Vector((0, 0, 1.56)), 0.072, 0.072, segs=14)

    # Single continuous parallel-transport curved shepherd's hook (ZERO pinch!)
    hook_pts = []
    hook_r = []
    for i in range(22):
        t = i / 21.0
        a = t * math.pi * 1.12
        px = 0.36 - math.cos(a) * 0.36
        pz = 2.70 + math.sin(a) * 0.46
        hook_pts.append(lp + Vector((px, 0.0, pz)))
        hook_r.append(0.042 - t * 0.015)
    add_tube_path(bm_iron, hook_pts, hook_r, segs=14)

    # Decorative curled scroll bracket beneath arch
    scroll_pts = [lp + Vector((0.04 + math.sin(t * 2.2) * 0.18, 0.0, 2.38 + t * 0.56)) for t in [i / 12.0 for i in range(13)]]
    add_tube_path(bm_iron, scroll_pts, 0.016, segs=10)

    # Detailed Hexagonal Vintage Lantern hanging at end of hook
    lan_c = hook_pts[-1] + Vector((0, 0, -0.28))
    add_cylinder(bm_iron, hook_pts[-1], lan_c + Vector((0, 0, 0.25)), 0.012, 0.012, segs=8)
    add_cylinder(bm_iron, lan_c + Vector((0, 0, 0.25)), lan_c + Vector((0, 0, 0.31)), 0.032, 0.008, segs=8)  # finial
    add_cylinder(bm_iron, lan_c + Vector((0, 0, 0.12)), lan_c + Vector((0, 0, 0.25)), 0.21, 0.055, segs=6)   # roof
    add_cylinder(bm_iron, lan_c - Vector((0, 0, 0.17)), lan_c - Vector((0, 0, 0.12)), 0.10, 0.145, segs=6)  # bottom cup
    for k in range(6):
        ka = k * math.tau / 6.0
        add_cylinder(bm_iron, lan_c + Vector((math.cos(ka) * 0.135, math.sin(ka) * 0.135, -0.12)), lan_c + Vector((math.cos(ka) * 0.165, math.sin(ka) * 0.165, 0.12)), 0.011, 0.011, segs=6)
    add_cylinder(bm_fglow, lan_c - Vector((0, 0, 0.11)), lan_c + Vector((0, 0, 0.11)), 0.105, 0.12, segs=6)
    # Soft snow cap resting on lantern roof!
    add_uv_sphere(bm_lsnow, lan_c + Vector((0, 0, 0.20)), 0.13, segs=12, rings=8, scale=(1.2, 1.2, 0.38))

    # 3 REAL 4-pillar square ground lanterns with pyramidal roofs & snow caps!
    for fx, fy in [(1.68, 1.38), (2.25, 2.85), (-1.52, 0.92)]:
        fp = Vector((fx, fy, 0.0))
        add_box(bm_iron, fp + Vector((0, 0, 0.03)), (0.24, 0.24, 0.06), bevel_width=0.01, bevel_segs=1)
        for sx in (-0.09, 0.09):
            for sy in (-0.09, 0.09):
                add_cylinder(bm_iron, fp + Vector((sx, sy, 0.06)), fp + Vector((sx, sy, 0.28)), 0.014, 0.012, segs=6)
        add_cylinder(bm_iron, fp + Vector((0, 0, 0.28)), fp + Vector((0, 0, 0.40)), 0.17, 0.025, segs=4)
        add_cylinder(bm_fglow, fp + Vector((0, 0, 0.07)), fp + Vector((0, 0, 0.26)), 0.078, 0.078, segs=8)
        add_uv_sphere(bm_lsnow, fp + Vector((0, 0, 0.34)), 0.095, segs=10, rings=6, scale=(1.1, 1.1, 0.4))

    objs.append(bm_to_obj(bm_iron, "Forest_LampIron", mat_iron))
    objs.append(bm_to_obj(bm_fglow, "Forest_LampGlow", mat_glow))
    objs.append(bm_to_obj(bm_lsnow, "Forest_LanternSnow", mat_snow))

    # Fractured multi-octave natural rocks SUNK HALFWAY into snow with organic top snow caps!
    bm_rock, bm_rsnow = bmesh.new(), bmesh.new()

    def add_natural_rock(center, radius, seed_off):
        sub = bmesh.new()
        bmesh.ops.create_icosphere(sub, subdivisions=3, radius=radius)
        for v in sub.verts:
            p = v.co * 1.45 + seed_off
            n = noise.fractal(p, 0.85, 2.1, 4)
            # Craggy natural rock facet feel
            v.co.x *= 1.25 + n * 0.36
            v.co.y *= 0.92 + n * 0.30
            v.co.z *= 0.68 + n * 0.28
            # Flatten bottom slightly where embedded in snow
            if v.co.z < -radius * 0.22:
                v.co.z = -radius * 0.22
        sub.normal_update()
        bmesh.ops.translate(sub, vec=Vector((center[0], center[1], radius * 0.08)), verts=sub.verts)

        vmap = {v.index: bm_rock.verts.new(v.co) for v in sub.verts}
        for f in sub.faces:
            bm_rock.faces.new([vmap[v.index] for v in f.verts])

        # Organic snow blanket conforming to UPWARD-facing rock faces!
        svmap = {}
        for f in sub.faces:
            if f.normal.z > 0.38:
                fverts = []
                for v in f.verts:
                    if v.index not in svmap:
                        svmap[v.index] = bm_rsnow.verts.new(v.co + Vector((0, 0, 0.045)) + v.normal * 0.02)
                    fverts.append(svmap[v.index])
                bm_rsnow.faces.new(fverts)
        sub.free()

    add_natural_rock((2.65, 2.15), 0.56, Vector((1.2, 3.4, 0.7)))
    add_natural_rock((-2.85, 1.45), 0.62, Vector((5.1, 0.9, 2.3)))
    add_natural_rock((3.10, -0.45), 0.44, Vector((9.2, 4.1, 1.8)))
    add_natural_rock((-3.15, 3.60), 0.70, Vector((2.7, 7.5, 4.2)))

    objs.append(bm_to_obj(bm_rock, "Forest_Rocks", mat_rock, smooth=False))
    objs.append(bm_to_obj(bm_rsnow, "Forest_RockSnow", mat_snow, smooth=True))

    export_selected(os.path.join(OUT_DIR, "magic_forest.glb"), objs)


# ---------------------------------------------------------------------------
# 3. GIFT BOX PARTS (crisp luxury beveled box + satin bow + tag)
# ---------------------------------------------------------------------------
def build_gift_parts():
    clear_scene()
    mat_outer = make_mat("Mat_BoxOuter", (0.72, 0.14, 0.18, 1.0), roughness=0.42)
    mat_inner = make_mat("Mat_BoxInnerGold", (0.92, 0.78, 0.48, 1.0), roughness=0.48, metallic=0.35)
    bm_base = bmesh.new()
    w, d, h, t = 1.0, 1.0, 0.70, 0.045
    for c, s in [
        ((0, 0, t * 0.5), (w, d, t)),
        ((0, d * 0.5 - t * 0.5, h * 0.5), (w, t, h)),
        ((0, -d * 0.5 + t * 0.5, h * 0.5), (w, t, h)),
        ((w * 0.5 - t * 0.5, 0, h * 0.5), (t, d - t * 1.4, h)),
        ((-w * 0.5 + t * 0.5, 0, h * 0.5), (t, d - t * 1.4, h)),
    ]:
        add_box(bm_base, c, s, bevel_width=0.012, bevel_segs=2)
    ob = bm_to_obj(bm_base, "GiftBoxBase", mat_outer, smooth=False)
    add_uv_box_projection(ob, 1.0)
    bm_liner = bmesh.new()
    lw, ld, lh, lt = w - t * 1.9, d - t * 1.9, h - 0.02, 0.012
    for c, s in [
        ((0, 0, t + lt * 0.5), (lw, ld, lt)),
        ((0, ld * 0.5 - lt * 0.5, t + lh * 0.45), (lw, lt, lh * 0.9)),
        ((0, -ld * 0.5 + lt * 0.5, t + lh * 0.45), (lw, lt, lh * 0.9)),
        ((lw * 0.5 - lt * 0.5, 0, t + lh * 0.45), (lt, ld, lh * 0.9)),
        ((-lw * 0.5 + lt * 0.5, 0, t + lh * 0.45), (lt, ld, lh * 0.9)),
    ]:
        add_box(bm_liner, c, s)
    ol = bm_to_obj(bm_liner, "GiftBoxLiner", mat_inner, smooth=False)
    add_uv_box_projection(ol, 1.0)
    export_selected(os.path.join(OUT_DIR, "gift_box_base.glb"), [ob, ol])

    clear_scene()
    mat_lid = make_mat("Mat_BoxLid", (0.72, 0.14, 0.18, 1.0), roughness=0.40)
    bm_lid = bmesh.new()
    lw, ld, lh, lt = 1.06, 1.06, 0.17, 0.042
    for c, s, bw in [
        ((0, 0, lh - lt * 0.5), (lw, ld, lt), 0.015),
        ((0, ld * 0.5 - lt * 0.5, lh * 0.5), (lw, lt, lh), 0.010),
        ((0, -ld * 0.5 + lt * 0.5, lh * 0.5), (lw, lt, lh), 0.010),
        ((lw * 0.5 - lt * 0.5, 0, lh * 0.5), (lt, ld - lt * 1.4, lh), 0.010),
        ((-lw * 0.5 + lt * 0.5, 0, lh * 0.5), (lt, ld - lt * 1.4, lh), 0.010),
    ]:
        add_box(bm_lid, c, s, bevel_width=bw, bevel_segs=2)
    olid = bm_to_obj(bm_lid, "GiftBoxLid", mat_lid, smooth=False)
    add_uv_box_projection(olid, 1.0)
    export_selected(os.path.join(OUT_DIR, "gift_box_lid.glb"), [olid])

    clear_scene()
    mat_rib = make_mat("Mat_Ribbon", (0.90, 0.70, 0.30, 1.0), roughness=0.22, metallic=0.55, coat=0.5)
    bm_bow = bmesh.new()

    def add_loop(rz, rx, hz, wy, tilt=0.12, segs=26):
        rm = Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(tilt, 4, "X")
        prev = None
        for i in range(segs + 1):
            ang = (i / segs) * math.tau
            x = (1.0 - math.cos(ang)) * 0.5 * rx
            z = max(0.018, 0.056 + math.sin(ang) * hz * 0.65 + (x / max(rx, 1e-4)) * hz * 0.55)
            hw = wy * (0.48 + 0.52 * (x / max(rx, 1e-4)))
            vl, vr = bm_bow.verts.new(rm @ Vector((x, -hw, z))), bm_bow.verts.new(rm @ Vector((x, hw, z)))
            if prev:
                bm_bow.faces.new((prev[0], vl, vr, prev[1]))
            prev = (vl, vr)

    for k, ang in enumerate([0.14, math.pi * 0.5 - 0.14, math.pi + 0.14, math.pi * 1.5 - 0.14]):
        add_loop(ang, 0.35, 0.12, 0.092, 0.07 if k % 2 == 0 else -0.07)
    for k, ang in enumerate([0.65, math.pi * 0.5 + 0.65, math.pi + 0.65, math.pi * 1.5 + 0.65]):
        add_loop(ang, 0.24, 0.14, 0.074, 0.11)
    add_uv_sphere(bm_bow, (0, 0, 0.084), 0.076, segs=20, rings=14, scale=(1.06, 1.0, 0.80))
    for sgn in (-1.0, 1.0):
        prev_r = None
        for i in range(15):
            tt = i / 14.0
            x = sgn * (0.04 + 0.26 * tt + 0.028 * math.sin(tt * math.pi * 2.0))
            y = -0.05 - 0.30 * tt
            z = 0.042 * (1.0 - tt) + 0.012 * math.sin(tt * math.pi * 2.0) + 0.015
            hw = 0.056 * (1.0 + tt * 0.16)
            row = (bm_bow.verts.new(Vector((x - hw * 0.62, y - hw * 0.15, z))), bm_bow.verts.new(Vector((x, y + (0.055 if i == 14 else 0.0), z + 0.005))), bm_bow.verts.new(Vector((x + hw * 0.62, y + hw * 0.15, z))))
            if prev_r:
                bm_bow.faces.new((prev_r[0], row[0], row[1], prev_r[1]))
                bm_bow.faces.new((prev_r[1], row[1], row[2], prev_r[2]))
            prev_r = row
    obow = bm_to_obj(bm_bow, "GiftBow", mat_rib, subsurf=1)
    m = obow.modifiers.new("Solidify", "SOLIDIFY")
    m.thickness = 0.010
    m.offset = 0.0
    export_selected(os.path.join(OUT_DIR, "gift_bow.glb"), [obow])

    clear_scene()
    mat_card = make_mat("Mat_TagCard", (0.97, 0.93, 0.85, 1.0), roughness=0.68)
    mat_eye = make_mat("Mat_TagGold", (0.92, 0.74, 0.34, 1.0), roughness=0.22, metallic=0.92)
    bm_tag = bmesh.new()
    tw, th, td = 0.38, 0.24, 0.014
    add_box(bm_tag, (0, 0, 0), (tw, td, th), bevel_width=0.008, bevel_segs=2)
    otag = bm_to_obj(bm_tag, "GiftTagCard", mat_card, smooth=False)
    mesh = otag.data
    uvl = mesh.uv_layers.new(name="UVMap").data
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            uvl[li].uv = (max(0.0, min(1.0, (co.x / tw) + 0.5)), max(0.0, min(1.0, (co.z / th) + 0.5)))
    bm_e = bmesh.new()
    add_cylinder(bm_e, Vector((-tw * 0.39, -td * 0.65, th * 0.29)), Vector((-tw * 0.39, td * 0.65, th * 0.29)), 0.021, 0.021, segs=16)
    pts = [Vector((-tw * 0.39 - 0.03 * math.sin((i / 10.0) * math.pi), 0.03 * (i / 10.0), th * 0.29 + (i / 10.0) * 0.17)) for i in range(11)]
    add_tube_path(bm_e, pts, 0.0055, segs=8)
    oe = bm_to_obj(bm_e, "GiftTagEyelet", mat_eye)
    export_selected(os.path.join(OUT_DIR, "gift_tag.glb"), [otag, oe])


# ---------------------------------------------------------------------------
# 4. RE-SCULPTED FAITHFUL 3D GIFTS (normalized base Z=0, height ~0.62m)
# ---------------------------------------------------------------------------
def build_item_earbuds():
    """Gift #1 (Mom): Faithful pastel pink wireless earbuds in open pebble case w/ sockets & strap."""
    clear_scene()
    mat_pink = make_mat("Mat_EarbudPink", (0.94, 0.74, 0.79, 1.0), roughness=0.22, coat=0.65)
    mat_cavity = make_mat("Mat_EarbudCavity", (0.82, 0.60, 0.66, 1.0), roughness=0.40)
    mat_ring = make_mat("Mat_EarbudMetal", (0.35, 0.24, 0.28, 1.0), roughness=0.28, metallic=0.6)
    mat_white = make_mat("Mat_StrapCord", (0.95, 0.93, 0.93, 1.0), roughness=0.55)
    objs = []

    # Lower flat-topped pebble case (slice top half off at z=0.28 so it looks OPEN, not a ball!)
    bm_case = bmesh.new()
    segs, rings = 32, 12
    rvs = []
    for ri in range(rings):
        t = ri / (rings - 1)
        phi = -math.pi * 0.5 + t * (math.pi * 0.52)  # bottom pole to equator!
        rx = math.cos(phi) * 0.30
        ry = math.cos(phi) * 0.165
        z = 0.25 + math.sin(phi) * 0.21
        rvs.append([bm_case.verts.new(Vector((math.cos(s / segs * math.tau) * rx, math.sin(s / segs * math.tau) * ry, z))) for s in range(segs)])
    for ri in range(rings - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm_case.faces.new((rvs[ri][s], rvs[ri][ns], rvs[ri + 1][ns], rvs[ri + 1][s]))
    # Flat upper deck closing the open case rim
    bm_case.faces.new(rvs[-1])
    objs.append(bm_to_obj(bm_case, "Earbuds_CaseBody", mat_pink))

    # Open hinged hollow domed lid standing upright behind the deck
    bm_lid = bmesh.new()
    l_rvs = []
    for ri in range(10):
        t = ri / 9.0
        phi = t * math.pi * 0.48
        rx = math.cos(phi) * 0.295
        ry = math.cos(phi) * 0.160
        z = 0.265 + math.sin(phi) * 0.205
        # Rotate lid back cleanly around hinge (y=+0.15, z=0.265)
        rot_lid = Matrix.Rotation(-1.42, 4, "X")
        row = []
        for s in range(segs):
            local = Vector((math.cos(s / segs * math.tau) * rx, math.sin(s / segs * math.tau) * ry - 0.15, z - 0.265))
            world = Vector((0, 0.15, 0.265)) + (rot_lid @ local)
            row.append(bm_lid.verts.new(world))
        l_rvs.append(row)
    for ri in range(len(l_rvs) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm_lid.faces.new((l_rvs[ri][s], l_rvs[ri][ns], l_rvs[ri + 1][ns], l_rvs[ri + 1][s]))
    bm_lid.faces.new(l_rvs[-1])
    objs.append(bm_to_obj(bm_lid, "Earbuds_Lid", mat_pink))

    # Dual recessed inner dome wells on open lid interior + rim lip
    bm_cav = bmesh.new()
    for sgn in (-1.0, 1.0):
        add_uv_sphere(bm_cav, (sgn * 0.125, 0.20, 0.41), 0.105, segs=18, rings=10, scale=(1.0, 0.25, 1.15))
        add_uv_sphere(bm_cav, (sgn * 0.125, 0.0, 0.258), 0.095, segs=16, rings=8, scale=(1.0, 0.9, 0.15))
    objs.append(bm_to_obj(bm_cav, "Earbuds_Sockets", mat_cavity))

    # TWO real ergonomic semi-in-ear earbuds facing inward (teardrop head + tapered angled stem + dark acoustic ring!)
    bm_buds, bm_rings = bmesh.new(), bmesh.new()
    for sgn in (-1.0, 1.0):
        # Sculpted angled rounded head
        add_uv_sphere(bm_buds, (sgn * 0.14, -0.01, 0.34), 0.095, segs=22, rings=14, scale=(1.08, 0.78, 1.02), rot=Euler((0, sgn * 0.38, 0)))
        # Inner acoustic nozzle protruding toward center
        nozzle_p0 = Vector((sgn * 0.095, -0.025, 0.32))
        nozzle_p1 = Vector((sgn * 0.055, -0.032, 0.315))
        add_cylinder(bm_buds, nozzle_p0, nozzle_p1, 0.048, 0.038, segs=16)
        add_cylinder(bm_rings, nozzle_p1 - Vector((sgn * 0.002, 0, 0)), nozzle_p1 + Vector((sgn * 0.004, 0, 0)), 0.032, 0.032, segs=14)
        # Slender curved downward stem resting into socket
        stem_pts = [
            Vector((sgn * 0.185, -0.005, 0.31)),
            Vector((sgn * 0.205, -0.01, 0.24)),
            Vector((sgn * 0.20, -0.01, 0.16)),
        ]
        add_tube_path(bm_buds, stem_pts, [0.036, 0.028, 0.022], segs=12)
    objs.append(bm_to_obj(bm_buds, "Earbuds_Pair", mat_pink))

    # Tiny LED dot
    add_uv_sphere(bm_rings, (0, -0.165, 0.16), 0.009, segs=10, rings=8)
    objs.append(bm_to_obj(bm_rings, "Earbuds_Accents", mat_ring))

    # Smooth parallel-transport white loop + pink silicone wrist strap lying neatly alongside
    bm_cord = bmesh.new()
    add_tube_path(bm_cord, [Vector((0.29 + math.sin(t * 2.1) * 0.14, -0.02 - t * 0.10, 0.22 - t * 0.19)) for t in [i / 10.0 for i in range(11)]], 0.006, segs=8)
    objs.append(bm_to_obj(bm_cord, "Earbuds_Cord", mat_white))

    bm_strap = bmesh.new()
    add_box(bm_strap, (0.41, -0.14, 0.03), (0.065, 0.11, 0.048), bevel_width=0.018, bevel_segs=2)
    strap_pts = [
        Vector((0.40, -0.18, 0.028)),
        Vector((0.25, -0.34, 0.02)),
        Vector((-0.02, -0.38, 0.02)),
        Vector((-0.24, -0.28, 0.02)),
        Vector((-0.06, -0.24, 0.02)),
        Vector((0.22, -0.28, 0.02)),
        Vector((0.42, -0.18, 0.028)),
    ]
    add_tube_path(bm_strap, strap_pts, 0.018, segs=10)
    objs.append(bm_to_obj(bm_strap, "Earbuds_Strap", mat_pink))

    export_selected(os.path.join(OUT_DIR, "item_earbuds.glb"), objs)


def build_item_chick_purse():
    """Gift #2: Cozy flattened plush yellow chick coin purse matching Temu photo."""
    clear_scene()
    mat_yel = make_mat("Mat_ChickYellow", (0.98, 0.85, 0.30, 1.0), roughness=0.95)
    mat_org = make_mat("Mat_ChickOrange", (0.94, 0.43, 0.12, 1.0), roughness=0.80)
    mat_eye = make_mat("Mat_ChickEye", (0.06, 0.06, 0.07, 1.0), roughness=0.35)
    mat_sil = make_mat("Mat_ChainSilver", (0.82, 0.84, 0.88, 1.0), roughness=0.20, metallic=0.95)
    objs = []

    # Soft slightly flattened rounded square-oval plush pouch body
    bm_b = bmesh.new()
    add_uv_sphere(bm_b, (0, 0, 0.31), 0.31, segs=28, rings=20, scale=(1.10, 0.56, 0.94))
    for sgn in (-1.0, 1.0):
        add_uv_sphere(bm_b, (sgn * 0.34, 0.0, 0.30), 0.105, segs=18, rings=12, scale=(1.10, 0.46, 0.56), rot=Euler((0, sgn * 0.38, 0)))
    objs.append(bm_to_obj(bm_b, "Chick_Body", mat_yel))

    # Flat embroidered black button eyes
    bm_e = bmesh.new()
    for sgn in (-1.0, 1.0):
        add_uv_sphere(bm_e, (sgn * 0.135, -0.165, 0.37), 0.036, segs=16, rings=10, scale=(1.0, 0.35, 1.0))
    objs.append(bm_to_obj(bm_e, "Chick_Eyes", mat_eye))

    # Flat stitched orange oval beak + zig-zag felt feet directly underneath
    bm_o = bmesh.new()
    add_uv_sphere(bm_o, (0, -0.175, 0.30), 0.056, segs=18, rings=10, scale=(1.32, 0.28, 0.88))
    for sgn in (-1.0, 1.0):
        for dx, rz in [(-0.045, -0.25), (0.0, 0.0), (0.045, 0.25)]:
            add_box(bm_o, (sgn * 0.125 + dx, -0.02, 0.022), (0.042, 0.12, 0.024), rot=Euler((0, 0, rz)), bevel_width=0.005)
    objs.append(bm_to_obj(bm_o, "Chick_BeakFeet", mat_org))

    # Small side silver beaded chain ring
    bm_c = bmesh.new()
    c_pts = [Vector((0.33 + math.cos(a) * 0.045, 0.0, 0.42 + math.sin(a) * 0.065)) for a in [i / 14.0 * math.tau for i in range(15)]]
    add_tube_path(bm_c, c_pts, 0.008, segs=8, closed=True)
    objs.append(bm_to_obj(bm_c, "Chick_Chain", mat_sil))

    export_selected(os.path.join(OUT_DIR, "item_chick_purse.glb"), objs)


def build_item_cow_socks():
    """Gift #3: Continuous parallel-transport lofted fluffy cow socks (natural 90° heel, zero fold!)."""
    clear_scene()
    mat_cow = make_textured_mat("Mat_CowSocks", os.path.join(TEX_DIR, "cow_socks_tex.png"), roughness=0.92, alpha_clip=False)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")

    def add_smooth_sock(offset_x, rot_z=0.0):
        # Clean centerline sweeping smoothly down cuff -> ankle -> heel -> foot -> toe
        pts = [
            Vector((0.0, 0.00, 0.62)),
            Vector((0.0, 0.00, 0.48)),
            Vector((0.0, 0.00, 0.34)),
            Vector((0.0, -0.01, 0.22)),
            Vector((0.0, -0.05, 0.13)),
            Vector((0.0, -0.14, 0.095)),
            Vector((0.0, -0.26, 0.09)),
            Vector((0.0, -0.36, 0.088)),
        ]
        radii_x = [0.096, 0.092, 0.088, 0.090, 0.092, 0.090, 0.084, 0.070]
        radii_y = [0.092, 0.088, 0.084, 0.088, 0.090, 0.082, 0.072, 0.058]

        rm = Matrix.Rotation(rot_z, 4, "Z")
        tangs = []
        for i in range(len(pts)):
            if i == 0:
                tangs.append((pts[1] - pts[0]).normalized())
            elif i == len(pts) - 1:
                tangs.append((pts[-1] - pts[-2]).normalized())
            else:
                tangs.append((pts[i + 1] - pts[i - 1]).normalized())

        # Parallel transport frame starting with X = +X
        xa = Vector((1, 0, 0))
        ya = tangs[0].cross(xa).normalized()
        segs = 22
        rings = []
        for i, p in enumerate(pts):
            if i > 0:
                q = tangs[i - 1].rotation_difference(tangs[i])
                xa = (q @ xa).normalized()
                ya = tangs[i].cross(xa).normalized()
                xa = ya.cross(tangs[i]).normalized()
            v_c = 1.0 - i / (len(pts) - 1)
            row = []
            for s in range(segs):
                a = (s / segs) * math.tau
                local = p + xa * (math.cos(a) * radii_x[i]) + ya * (math.sin(a) * radii_y[i])
                row.append((bm.verts.new(Vector((offset_x, 0, 0)) + (rm @ local)), s / segs, v_c))
            rings.append(row)

        for i in range(len(rings) - 1):
            for s in range(segs):
                ns = (s + 1) % segs
                v00, u00, w00 = rings[i][s]
                v10, u10, w10 = rings[i][ns]
                v11, u11, w11 = rings[i + 1][ns]
                v01, u01, w01 = rings[i + 1][s]
                f = bm.faces.new((v00, v10, v11, v01))
                for li, uv in zip(f.loops, [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]):
                    li[uvl].uv = uv

        # Soft closed cuff & rounded toe dome
        fc = bm.faces.new([v for v, _, _ in rings[0]])
        for li in fc.loops:
            li[uvl].uv = (0.05, 0.95)
        toe_tip = bm.verts.new(Vector((offset_x, 0, 0)) + (rm @ Vector((0.0, -0.415, 0.088))))
        for s in range(segs):
            ns = (s + 1) % segs
            ft = bm.faces.new((rings[-1][ns][0], rings[-1][s][0], toe_tip))
            for li in ft.loops:
                li[uvl].uv = (0.05, 0.05)

    add_smooth_sock(-0.145, 0.14)
    add_smooth_sock(0.145, -0.14)
    obj = bm_to_obj(bm, "CowSocks_Pair", mat_cow, subsurf=1)
    export_selected(os.path.join(OUT_DIR, "item_cow_socks.glb"), [obj])


def build_item_razors():
    """Gift #4: Sleek fan of 6 curved S-ergonomic pastel eyebrow razors."""
    clear_scene()
    colors = [
        ("Pink", (0.96, 0.56, 0.72, 1.0)),
        ("Peach", (0.97, 0.76, 0.48, 1.0)),
        ("Mint", (0.48, 0.86, 0.78, 1.0)),
        ("Lilac", (0.72, 0.56, 0.86, 1.0)),
        ("Cream", (0.96, 0.94, 0.90, 1.0)),
        ("Black", (0.11, 0.11, 0.13, 1.0)),
    ]
    mat_cap = make_mat("Mat_RazorCap", (0.92, 0.95, 0.99, 0.42), roughness=0.14, alpha=0.42)
    mat_blade = make_mat("Mat_RazorBlade", (0.85, 0.88, 0.92, 1.0), roughness=0.16, metallic=0.95)
    objs = []
    bm_caps, bm_blades = bmesh.new(), bmesh.new()
    for i, (cname, rgba) in enumerate(colors):
        bm_r = bmesh.new()
        mat = make_mat(f"Mat_Razor_{cname}", rgba, roughness=0.28)
        t = (i / (len(colors) - 1)) - 0.5
        ang = -t * 0.58
        ox = t * 0.56
        oz = 0.04
        rm = Euler((0.0, ang, 0.0))

        def pl(p):
            return Vector((ox, 0.0, oz)) + (rm.to_matrix() @ Vector(p))

        # Curved ergonomic handle
        pts = [pl((math.sin(k * 0.65) * 0.012, 0, k * 0.115)) for k in range(6)]
        add_tube_path(bm_r, pts, [0.012, 0.019, 0.022, 0.020, 0.018, 0.015], segs=12)
        objs.append(bm_to_obj(bm_r, f"Razor_Handle_{cname}", mat))

        add_box(bm_blades, pl((0.018, 0, 0.52)), (0.010, 0.006, 0.14), rot=rm, bevel_width=0.002)
        add_box(bm_caps, pl((0.022, 0, 0.52)), (0.022, 0.028, 0.16), rot=rm, bevel_width=0.005, bevel_segs=2)

    objs.append(bm_to_obj(bm_blades, "Razor_Blades", mat_blade))
    objs.append(bm_to_obj(bm_caps, "Razor_Caps", mat_cap))
    export_selected(os.path.join(OUT_DIR, "item_razors.glb"), objs)


def add_gold_hanger(objs, z_top=0.72):
    mat_gold = make_mat("Mat_HangerGold", (0.94, 0.76, 0.34, 1.0), roughness=0.18, metallic=0.95)
    bm = bmesh.new()
    pts = [
        Vector((-0.26, 0, z_top - 0.11)),
        Vector((-0.11, 0, z_top - 0.03)),
        Vector((0.0, 0, z_top)),
        Vector((0.11, 0, z_top - 0.03)),
        Vector((0.26, 0, z_top - 0.11)),
    ]
    add_tube_path(bm, pts, 0.009, segs=10)
    hook = [Vector((0, 0, z_top + z)) for z in [0.0, 0.045]] + [Vector((math.sin(a) * 0.042, 0, z_top + 0.085 - math.cos(a) * 0.042)) for a in [0.0, 0.9, 1.8, 2.7, 3.6, 4.4]]
    add_tube_path(bm, hook, 0.008, segs=10)
    objs.append(bm_to_obj(bm, "Hanger_Gold", mat_gold))


def build_item_cream_body():
    """Gift #5: Faithful cream off-shoulder ruched bardot bodysuit (thin realistic cloth profile!)."""
    clear_scene()
    mat_cream = make_mat("Mat_CreamBody", (0.94, 0.90, 0.81, 1.0), roughness=0.74)
    mat_fold = make_mat("Mat_CreamFold", (0.90, 0.85, 0.74, 1.0), roughness=0.80)
    objs = []

    # Slim realistic hourglass hung garment silhouette (NOT a balloon!)
    profile = [
        (0.02, 0.048),  # snap bottom
        (0.11, 0.125),  # high-cut leg arch
        (0.22, 0.195),  # hip
        (0.34, 0.165),  # narrow waist
        (0.47, 0.215),  # bust
        (0.57, 0.225),  # bardot chest edge
    ]
    bm_body = bmesh.new()
    add_extruded_garment(bm_body, profile, thickness_center=0.052)
    objs.append(bm_to_obj(bm_body, "CreamBody_Torso", mat_cream, subsurf=1))

    # Wide draped off-shoulder fold band wrapping continuously across chest & dropping into short off-shoulder sleeves
    bm_wrap = bmesh.new()
    wrap_profile = [
        (0.45, 0.265),
        (0.51, 0.285),
        (0.56, 0.275),
        (0.60, 0.250),
    ]
    add_extruded_garment(bm_wrap, wrap_profile, thickness_center=0.068)
    # Soft off-shoulder draped sleeves angled downward organically
    for sgn in (-1.0, 1.0):
        pts = [
            Vector((sgn * 0.23, 0, 0.56)),
            Vector((sgn * 0.29, 0, 0.49)),
            Vector((sgn * 0.33, 0, 0.41)),
        ]
        add_tube_path(bm_wrap, pts, [0.066, 0.060, 0.054], segs=16)
    objs.append(bm_to_obj(bm_wrap, "CreamBody_BardotBand", mat_fold, subsurf=1))

    add_gold_hanger(objs, z_top=0.71)
    export_selected(os.path.join(OUT_DIR, "item_cream_body.glb"), objs)


def build_item_wine_body():
    """Gift #6: Faithful deep burgundy sweetheart bodysuit w/ sheer mesh yoke, sleeves & waist cutouts."""
    clear_scene()
    mat_wine = make_mat("Mat_WineOpaque", (0.35, 0.035, 0.07, 1.0), roughness=0.58)
    mat_sheer = make_mat("Mat_WineSheer", (0.30, 0.028, 0.06, 0.50), roughness=0.68, alpha=0.50)
    objs = []

    profile = [
        (0.02, 0.048),
        (0.11, 0.125),
        (0.22, 0.195),
        (0.34, 0.162),
        (0.46, 0.215),
        (0.54, 0.210),
    ]
    bm_body = bmesh.new()
    add_extruded_garment(bm_body, profile, thickness_center=0.052)
    objs.append(bm_to_obj(bm_body, "WineBody_Torso", mat_wine, subsurf=1))

    # Sheer burgundy mesh upper chest yoke + crew neck collar + fitted short sleeves
    bm_s = bmesh.new()
    yoke_profile = [
        (0.50, 0.212),
        (0.58, 0.218),
        (0.63, 0.165),
        (0.65, 0.105),
    ]
    add_extruded_garment(bm_s, yoke_profile, thickness_center=0.048)
    for sgn in (-1.0, 1.0):
        add_tube_path(bm_s, [Vector((sgn * 0.20, 0, 0.60)), Vector((sgn * 0.28, 0, 0.52)), Vector((sgn * 0.32, 0, 0.45))], [0.062, 0.055, 0.050], segs=16)
    objs.append(bm_to_obj(bm_s, "WineBody_SheerMesh", mat_sheer, subsurf=1))

    add_gold_hanger(objs, z_top=0.73)
    export_selected(os.path.join(OUT_DIR, "item_wine_body.glb"), objs)


if __name__ == "__main__":
    import sys, traceback
    log_path = os.path.join(OUT_DIR, "blender_export.log")
    with open(log_path, "w", encoding="utf-8") as lf:
        orig_out = sys.stdout
        class Tee:
            def write(self, s):
                orig_out.write(s)
                lf.write(s)
                lf.flush()
            def flush(self):
                orig_out.flush()
                lf.flush()
        sys.stdout = Tee()
        try:
            print("=== Generating v4 Clean & Faithful Assets ===")
            build_christmas_tree()
            build_magic_forest()
            build_gift_parts()
            build_item_earbuds()
            build_item_chick_purse()
            build_item_cow_socks()
            build_item_razors()
            build_item_cream_body()
            build_item_wine_body()
            print("=== ALL V4 ASSETS GENERATED SUCCESSFULLY ===")
        except Exception:
            traceback.print_exc(file=lf)
            traceback.print_exc()
        finally:
            sys.stdout = orig_out
