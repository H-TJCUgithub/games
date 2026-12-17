"""
HERO_001 重甲刀盾将军 —— Blender 生产脚本
阶段一：真实网格（人体比例）+ 札甲/头盔/护具 + 环首刀 + 蒙皮圆盾 + PBR 材质 + GLB/FBX 导出

用法（无界面）：
  blender --background --factory-startup --python build_hero_001.py -- <项目根> [--render]

约定：
  单位米，Z 轴向上，角色面朝 -Y（Blender 惯例），脚底 z=0
"""
import bpy
import bmesh
import sys
import os
import math
from mathutils import Vector, Euler

# ---------------------------------------------------------------- 基础工具
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def link(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def sel_only(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]


def join_objects(objs, name):
    objs = [o for o in objs if o is not None]
    if not objs:
        return None
    sel_only(objs)
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    return obj


def apply_modifiers(obj):
    sel_only([obj])
    for m in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e:
            print('[WARN] modifier apply failed:', m.name, e)


def cube(size_x, size_y, size_z, loc=(0, 0, 0), rot=(0, 0, 0), name='part'):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (size_x, size_y, size_z)
    o.rotation_euler = Euler(rot, 'XYZ')
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return o


def cyl(radius, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=24, name='cyl'):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=verts, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = Euler(rot, 'XYZ')
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return o


def sphere(radius, loc=(0, 0, 0), seg=24, ring=16, name='sph'):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=seg, ring_count=ring, location=loc)
    o = bpy.context.active_object
    o.name = name
    return o


def bevel(obj, width=0.006, segments=2):
    m = obj.modifiers.new('bev', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(35)
    return m


def shade_smooth(obj):
    sel_only([obj])
    bpy.ops.object.shade_smooth()


# ---------------------------------------------------------------- 材质
TEX_ROOT = ''


def make_pbr_material(name, albedo_file, normal_file=None, rough_file=None, metal_file=None,
                      base_tint=(1, 1, 1, 1), rough_mul=1.0, metal_override=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (600, 0)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (280, 0)
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    def img_node(path, loc, non_color=False):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.location = loc
        try:
            n.image = bpy.data.images.load(path, check_existing=True)
            if non_color:
                n.image.colorspace_settings.name = 'Non-Color'
        except Exception as e:
            print('[WARN] texture load failed:', path, e)
        return n

    p = os.path.join(TEX_ROOT, albedo_file) if albedo_file else None
    if p and os.path.exists(p):
        tex = img_node(p, (-500, 200))
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = base_tint

    if rough_file:
        p = os.path.join(TEX_ROOT, rough_file)
        if os.path.exists(p):
            n = img_node(p, (-500, -80), non_color=True)
            nt.links.new(n.outputs['Color'], bsdf.inputs['Roughness'])
        else:
            bsdf.inputs['Roughness'].default_value = 0.6 * rough_mul
    else:
        bsdf.inputs['Roughness'].default_value = 0.6 * rough_mul

    if metal_override is not None:
        bsdf.inputs['Metallic'].default_value = metal_override
    elif metal_file:
        p = os.path.join(TEX_ROOT, metal_file)
        if os.path.exists(p):
            n = img_node(p, (-500, -360), non_color=True)
            nt.links.new(n.outputs['Color'], bsdf.inputs['Metallic'])
    else:
        bsdf.inputs['Metallic'].default_value = 0.0

    if normal_file:
        p = os.path.join(TEX_ROOT, normal_file)
        if os.path.exists(p):
            n = img_node(p, (-500, -640), non_color=True)
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nm.location = (-180, -640)
            nm.inputs['Strength'].default_value = 1.0
            nt.links.new(n.outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])

    return mat


def build_material_library():
    lib = {}
    sets = {
        'iron': 'M_iron_lamellar',
        'steel': 'M_steel_blade',
        'leather': 'M_leather',
        'cloth': 'M_cloth',
        'skin': 'M_skin',
        'wood': 'M_wood',
        'bronze': 'M_bronze',
    }
    for key, folder in sets.items():
        base = os.path.join(TEX_ROOT, folder, folder)
        lib[key] = make_pbr_material(
            'MAT_' + key,
            base + '_albedo.png',
            base + '_normal.png',
            base + '_roughness.png',
            base + '_metallic.png'
        )
    return lib


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


# ---------------------------------------------------------------- 人体（Skin 修改器）
BODY_JOINTS = {
    'pelvis':    ((0.00, 0.00, 0.95), (0.135, 0.105)),
    'spine1':    ((0.00, 0.00, 1.06), (0.125, 0.100)),
    'spine2':    ((0.00, 0.00, 1.18), (0.135, 0.105)),
    'chest':     ((0.00, 0.00, 1.33), (0.160, 0.120)),
    'neck':      ((0.00, 0.00, 1.50), (0.055, 0.055)),
    'head':      ((0.00, 0.00, 1.60), (0.093, 0.098)),
    'headtop':   ((0.00, 0.00, 1.74), (0.070, 0.075)),
    'uparm.L':   ((0.19, 0.00, 1.42), (0.058, 0.058)),
    'lowarm.L':  ((0.38, 0.00, 1.18), (0.048, 0.048)),
    'hand.L':    ((0.53, 0.00, 0.95), (0.043, 0.038)),
    'uparm.R':   ((-0.19, 0.00, 1.42), (0.058, 0.058)),
    'lowarm.R':  ((-0.38, 0.00, 1.18), (0.048, 0.048)),
    'hand.R':    ((-0.53, 0.00, 0.95), (0.043, 0.038)),
    'thigh.L':   ((0.105, 0.00, 0.90), (0.088, 0.088)),
    'knee.L':    ((0.110, 0.00, 0.50), (0.062, 0.062)),
    'ankle.L':   ((0.110, 0.00, 0.10), (0.050, 0.050)),
    'toe.L':     ((0.110, -0.11, 0.045), (0.040, 0.035)),
    'thigh.R':   ((-0.105, 0.00, 0.90), (0.088, 0.088)),
    'knee.R':    ((-0.110, 0.00, 0.50), (0.062, 0.062)),
    'ankle.R':   ((-0.110, 0.00, 0.10), (0.050, 0.050)),
    'toe.R':     ((-0.110, -0.11, 0.045), (0.040, 0.035)),
}

BODY_EDGES = [
    ('pelvis', 'spine1'), ('spine1', 'spine2'), ('spine2', 'chest'),
    ('chest', 'neck'), ('neck', 'head'), ('head', 'headtop'),
    ('chest', 'uparm.L'), ('uparm.L', 'lowarm.L'), ('lowarm.L', 'hand.L'),
    ('chest', 'uparm.R'), ('uparm.R', 'lowarm.R'), ('lowarm.R', 'hand.R'),
    ('pelvis', 'thigh.L'), ('thigh.L', 'knee.L'), ('knee.L', 'ankle.L'), ('ankle.L', 'toe.L'),
    ('pelvis', 'thigh.R'), ('thigh.R', 'knee.R'), ('knee.R', 'ankle.R'), ('ankle.R', 'toe.R'),
]


def build_body(mat):
    keys = list(BODY_JOINTS.keys())
    idx = {k: i for i, k in enumerate(keys)}
    verts = [BODY_JOINTS[k][0] for k in keys]
    edges = [(idx[a], idx[b]) for a, b in BODY_EDGES]

    me = bpy.data.meshes.new('body_base')
    me.from_pydata(verts, edges, [])
    me.update()
    obj = link(bpy.data.objects.new('Body', me))

    skin = obj.modifiers.new('Skin', 'SKIN')
    skin.use_smooth_shade = True
    for i, k in enumerate(keys):
        r = BODY_JOINTS[k][1]
        d = obj.data.skin_vertices[0].data[i]
        d.radius = r
    # 骨盆设为根
    obj.data.skin_vertices[0].data[idx['pelvis']].use_root = True

    sub = obj.modifiers.new('Sub', 'SUBSURF')
    sub.levels = 2
    sub.render_levels = 2

    apply_modifiers(obj)
    shade_smooth(obj)
    assign(obj, mat)
    return obj


# ---------------------------------------------------------------- 头部细节
def build_head_details(skin_mat, iron_mat, cloth_mat):
    parts = []
    # 头骨略修形
    head = sphere(0.098, (0, 0, 1.615), 32, 24, 'Head')
    head.scale = (1.0, 1.06, 1.12)
    bpy.ops.object.transform_apply(scale=True)
    shade_smooth(head)
    parts.append(assign(head, skin_mat))

    # 鼻梁
    nose = cube(0.032, 0.05, 0.062, (0, -0.098, 1.605), (math.radians(12), 0, 0), 'nose')
    bevel(nose, 0.012, 2)
    apply_modifiers(nose)
    shade_smooth(nose)
    parts.append(assign(nose, skin_mat))

    # 眉骨
    brow = cube(0.105, 0.028, 0.015, (0, -0.086, 1.648), (math.radians(-8), 0, 0), 'brow')
    bevel(brow, 0.008, 2)
    apply_modifiers(brow)
    parts.append(assign(brow, skin_mat))

    # 眼窝阴影（深色球体嵌入）
    eye_mat = bpy.data.materials.new('MAT_eye')
    eye_mat.use_nodes = True
    b = eye_mat.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.02, 0.02, 0.022, 1)
    b.inputs['Roughness'].default_value = 0.25
    for sx in (-1, 1):
        e = sphere(0.019, (sx * 0.042, -0.083, 1.633), 16, 12, 'eye')
        parts.append(assign(e, eye_mat))

    # 下颌
    jaw = cube(0.105, 0.085, 0.058, (0, -0.045, 1.552), (math.radians(-6), 0, 0), 'jaw')
    bevel(jaw, 0.018, 2)
    apply_modifiers(jaw)
    shade_smooth(jaw)
    parts.append(assign(jaw, skin_mat))

    # 束发髻
    bun = sphere(0.052, (0, 0.055, 1.735), 20, 14, 'bun')
    bun.scale = (1.0, 0.9, 0.85)
    bpy.ops.object.transform_apply(scale=True)
    parts.append(assign(bun, cloth_mat))

    # 束发带
    band = cyl(0.062, 0.018, (0, 0.03, 1.712), (math.radians(18), 0, 0), 20, 'hairband')
    parts.append(assign(band, cloth_mat))

    return parts


# ---------------------------------------------------------------- 札甲
def build_lamellar_cuirass(iron_mat, bronze_mat, under_mat):
    """躯干札甲：先做贴身甲壳（防露皮肤），再叠瓦式甲片"""
    parts = []

    # 1) 贴身甲壳：椭圆截面柱体，覆盖胸腹
    shell = cyl(0.20, 0.46, (0, 0, 1.16), (0, 0, 0), 32, 'cuirass_shell')
    shell.scale = (1.02, 0.78, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    shade_smooth(shell)
    parts.append(assign(shell, under_mat))

    # 2) 札甲片：14 列 × 6 行，叠瓦压边
    rows = 6
    cols = 16
    z_start = 1.375
    row_h = 0.076
    plates = []
    for r in range(rows):
        z = z_start - r * row_h * 0.80
        rx = 0.213 - r * 0.004
        ry = 0.163 - r * 0.003
        for c in range(cols):
            a = (c / cols) * math.tau
            x = math.cos(a) * rx
            y = math.sin(a) * ry
            plate = cube(0.079, 0.016, row_h * 1.05,
                         (x, y, z),
                         (math.radians(3), 0, a + math.pi / 2), 'lamellar')
            plates.append(assign(plate, iron_mat))
    plate_obj = join_objects(plates, 'cuirass_plates')
    bevel(plate_obj, 0.003, 1)
    apply_modifiers(plate_obj)
    parts.append(plate_obj)

    cuirass = join_objects(parts, 'Armor_Cuirass')
    return cuirass


def build_chest_disc(bronze_mat):
    """胸前护心镜"""
    d = cyl(0.072, 0.016, (0, -0.152, 1.235), (math.radians(90), 0, 0), 32, 'chest_disc')
    bevel(d, 0.005, 2)
    apply_modifiers(d)
    shade_smooth(d)
    return assign(d, bronze_mat)


def build_pauldron(side, iron_mat, bronze_mat):
    """肩吞兽首 + 三层叠甲"""
    sx = 1 if side == 'L' else -1
    parts = []
    for i in range(3):
        w = 0.135 - i * 0.018
        p = cube(w, 0.155 - i * 0.012, 0.020,
                 (sx * (0.215 + i * 0.012), 0.0, 1.415 - i * 0.045),
                 (0, math.radians(sx * (18 + i * 14)), 0), 'pauldron')
        bevel(p, 0.008, 2)
        apply_modifiers(p)
        parts.append(assign(p, iron_mat))
    # 兽首
    beast = sphere(0.052, (sx * 0.245, -0.02, 1.44), 18, 14, 'pauldron_beast')
    beast.scale = (1.0, 1.25, 0.85)
    bpy.ops.object.transform_apply(scale=True)
    shade_smooth(beast)
    parts.append(assign(beast, bronze_mat))
    return join_objects(parts, 'Armor_Pauldron_' + side)


def build_skirt(iron_mat, leather_mat):
    """甲裙：24 条垂片"""
    parts = []
    n = 24
    for i in range(n):
        a = (i / n) * math.tau
        rx, ry = 0.185, 0.145
        x, y = math.cos(a) * rx, math.sin(a) * ry
        strip = cube(0.044, 0.011, 0.30, (x, y, 0.78),
                     (0, 0, a + math.pi / 2), 'skirt')
        strip.rotation_euler = Euler((math.radians(6), 0, a + math.pi / 2), 'XYZ')
        bpy.ops.object.transform_apply(rotation=True)
        parts.append(assign(strip, iron_mat))
    skirt = join_objects(parts, 'Armor_Skirt')
    bevel(skirt, 0.003, 1)
    apply_modifiers(skirt)

    belt = cyl(0.196, 0.055, (0, 0, 0.955), (0, 0, 0), 32, 'belt')
    belt.scale = (1.0, 0.78, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    assign(belt, leather_mat)
    # 铜扣
    buckle = cube(0.055, 0.02, 0.048, (0, -0.152, 0.955), (0, 0, 0), 'buckle')
    return skirt, belt, buckle


def build_limb_armor(iron_mat, leather_mat, cloth_mat):
    """四肢：衣袖 + 皮护臂 + 铁护腕 + 护胫 + 铁靴（覆盖裸露皮肤）"""
    parts = []
    for sx in (-1, 1):
        rot_y = math.radians(144 * sx)
        # 上臂衣袖
        sleeve = cyl(0.068, 0.30, (sx * 0.29, 0, 1.28), (0, rot_y, 0), 20, 'sleeve')
        shade_smooth(sleeve)
        parts.append(assign(sleeve, cloth_mat))
        # 前臂皮护
        fore = cyl(0.055, 0.24, (sx * 0.45, 0, 1.07), (0, rot_y, 0), 18, 'forearm_cover')
        shade_smooth(fore)
        parts.append(assign(fore, leather_mat))
        # 铁护腕
        b = cyl(0.061, 0.115, (sx * 0.505, 0, 1.005), (0, rot_y, 0), 18, 'bracer')
        bevel(b, 0.004, 1)
        apply_modifiers(b)
        parts.append(assign(b, iron_mat))
        # 护胫
        g = cyl(0.078, 0.32, (sx * 0.11, -0.008, 0.33), (0, 0, 0), 20, 'greave')
        bevel(g, 0.005, 1)
        apply_modifiers(g)
        parts.append(assign(g, iron_mat))
        # 铁靴
        boot = cube(0.118, 0.245, 0.095, (sx * 0.11, -0.035, 0.052), (0, 0, 0), 'boot')
        bevel(boot, 0.026, 3)
        apply_modifiers(boot)
        shade_smooth(boot)
        parts.append(assign(boot, leather_mat))
        cap = cyl(0.086, 0.042, (sx * 0.11, 0, 0.125), (0, 0, 0), 20, 'boot_cap')
        parts.append(assign(cap, iron_mat))
    return join_objects(parts, 'Armor_Limbs')


def build_helmet(iron_mat, bronze_mat, cloth_mat):
    parts = []
    # 盔体
    helm = sphere(0.118, (0, 0.005, 1.700), 28, 20, 'helm_dome')
    helm.scale = (1.0, 1.05, 0.98)
    bpy.ops.object.transform_apply(scale=True)
    shade_smooth(helm)
    parts.append(assign(helm, iron_mat))

    # 盔檐
    brim = cyl(0.131, 0.016, (0, 0, 1.672), (0, 0, 0), 32, 'helm_brim')
    brim.scale = (1.0, 1.02, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    parts.append(assign(brim, bronze_mat))

    # 顿项（护颈）
    for i, (rz, rr) in enumerate([(1.600, 0.116), (1.556, 0.109)]):
        neck = cyl(rr, 0.050, (0, 0.012, rz), (0, 0, 0), 24, 'neck_guard')
        neck.scale = (1.0, 0.95, 1.0)
        bpy.ops.object.transform_apply(scale=True)
        parts.append(assign(neck, iron_mat))

    # 盔顶铁冠
    crown = cyl(0.042, 0.075, (0, 0.005, 1.812), (0, 0, 0), 16, 'crown')
    parts.append(assign(crown, bronze_mat))
    spike = cyl(0.010, 0.075, (0, 0.005, 1.872), (0, 0, 0), 10, 'spike')
    parts.append(assign(spike, bronze_mat))

    # 红缨
    tassel = cyl(0.012, 0.10, (0, 0.045, 1.838), (math.radians(28), 0, 0), 8, 'tassel')
    red = bpy.data.materials.new('MAT_tassel')
    red.use_nodes = True
    rb = red.node_tree.nodes['Principled BSDF']
    rb.inputs['Base Color'].default_value = (0.36, 0.045, 0.035, 1)
    rb.inputs['Roughness'].default_value = 0.85
    parts.append(assign(tassel, red))

    return join_objects(parts, 'Armor_Helmet')


# ---------------------------------------------------------------- 武器
def build_sword(steel_mat, bronze_mat, leather_mat):
    """环首直刀：刀身 + 护手 + 柄 + 环首"""
    parts = []
    blade = cube(0.048, 0.008, 0.72, (0, 0, 0.62), (0, 0, 0), 'blade')
    # 刀刃收锋：缩顶部顶点
    bpy.context.view_layer.objects.active = blade
    bpy.ops.object.mode_set(mode='EDIT')
    bm = bmesh.from_edit_mesh(blade.data)
    for v in bm.verts:
        if v.co.z > 0:
            v.co.x *= 0.30 if v.co.x < 0 else 0.62
    bmesh.update_edit_mesh(blade.data)
    bpy.ops.object.mode_set(mode='OBJECT')
    parts.append(assign(blade, steel_mat))

    guard = cube(0.105, 0.026, 0.018, (0, 0, 0.252), (0, 0, 0), 'guard')
    bevel(guard, 0.004, 1)
    apply_modifiers(guard)
    parts.append(assign(guard, bronze_mat))

    grip = cyl(0.017, 0.155, (0, 0, 0.168), (0, 0, 0), 14, 'grip')
    parts.append(assign(grip, leather_mat))

    ring = cyl(0.030, 0.012, (0, 0, 0.082), (math.radians(90), 0, 0), 18, 'pommel_ring')
    parts.append(assign(ring, bronze_mat))

    sword = join_objects(parts, 'Weapon_Sword_01')
    return sword


def build_shield(wood_mat, iron_mat, bronze_mat):
    """蒙皮圆盾：木质盾面 + 铁缘 + 中心铜泡"""
    parts = []
    disc = cyl(0.32, 0.035, (0, 0, 0), (0, 0, 0), 40, 'shield_disc')
    parts.append(assign(disc, wood_mat))

    rim = cyl(0.335, 0.028, (0, 0, 0.004), (0, 0, 0), 40, 'shield_rim')
    me = rim.data
    bpy.context.view_layer.objects.active = rim
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.delete(type='ONLY_FACE')
    bpy.ops.object.mode_set(mode='OBJECT')
    parts.append(assign(rim, iron_mat))

    boss = sphere(0.062, (0, 0, 0.045), 20, 14, 'shield_boss')
    boss.scale = (1.0, 1.0, 0.55)
    bpy.ops.object.transform_apply(scale=True)
    parts.append(assign(boss, bronze_mat))

    # 盾钉
    for i in range(12):
        a = i / 12 * math.tau
        rivet = cyl(0.011, 0.012, (math.cos(a) * 0.315, math.sin(a) * 0.315, 0.026),
                    (0, 0, 0), 8, 'rivet')
        parts.append(assign(rivet, bronze_mat))

    shield = join_objects(parts, 'Weapon_Shield_01')
    return shield


def build_cloth(parts_mat):
    """战袍下摆"""
    skirt = cyl(0.20, 0.42, (0, 0, 0.66), (0, 0, 0), 28, 'robe')
    o = skirt
    sel_only([o])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.delete(type='ONLY_FACE')
    bpy.ops.object.mode_set(mode='OBJECT')
    sol = o.modifiers.new('sol', 'SOLIDIFY')
    sol.thickness = 0.008
    apply_modifiers(o)
    shade_smooth(o)
    return assign(o, parts_mat)


# ---------------------------------------------------------------- 主流程
def main():
    argv = sys.argv
    args = argv[argv.index('--') + 1:] if '--' in argv else []
    root = args[0] if args else os.getcwd()

    global TEX_ROOT
    TEX_ROOT = os.path.join(root, 'GameAssets', 'Textures', 'PBR')

    out_model = os.path.join(root, 'GameAssets', 'Characters', 'Heroes', 'HERO_001')
    out_src = os.path.join(root, 'GameAssets', 'SourceFiles', 'HERO_001')
    os.makedirs(out_model, exist_ok=True)
    os.makedirs(out_src, exist_ok=True)

    clear_scene()
    mats = build_material_library()

    body = build_body(mats['skin'])
    body.name = 'HERO_001_Body'

    cloth_parts = [build_cloth(mats['cloth'])]
    head_parts = build_head_details(mats['skin'], mats['iron'], mats['cloth'])

    cuirass = build_lamellar_cuirass(mats['iron'], mats['bronze'], mats['cloth'])
    disc = build_chest_disc(mats['bronze'])
    pauldron_l = build_pauldron('L', mats['iron'], mats['bronze'])
    pauldron_r = build_pauldron('R', mats['iron'], mats['bronze'])
    skirt, belt, buckle = build_skirt(mats['iron'], mats['leather'])
    assign(buckle, mats['bronze'])
    limbs = build_limb_armor(mats['iron'], mats['leather'], mats['cloth'])
    helmet = build_helmet(mats['iron'], mats['bronze'], mats['cloth'])

    armor = join_objects([cuirass, disc, pauldron_l, pauldron_r, skirt, limbs, helmet],
                         'HERO_001_Armor')

    sword = build_sword(mats['steel'], mats['bronze'], mats['leather'])
    shield = build_shield(mats['wood'], mats['iron'], mats['bronze'])

    # 摆位：右手持刀（握把对齐手掌），左臂挂盾
    sword.location = (-0.545, -0.03, 0.782)
    sword.rotation_euler = Euler((math.radians(-8), 0, math.radians(5)), 'XYZ')
    shield.location = (0.575, -0.075, 1.03)
    shield.rotation_euler = Euler((math.radians(84), 0, math.radians(12)), 'XYZ')

    # 头部细节并入身体，减少对象数
    head_joined = join_objects(head_parts, 'HERO_001_Head')
    char_body = join_objects([body, cloth_parts[0], head_joined], 'HERO_001_Body')

    # 统计
    def tris(o):
        return sum(len(p.vertices) - 2 for p in o.data.polygons)

    all_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    total = sum(tris(o) for o in all_objs)
    print('[STAT] objects=%d  triangles=%d' % (len(all_objs), total))
    for o in all_objs:
        print('   - %-24s tris=%5d  mats=%d' % (o.name, tris(o), len(o.data.materials)))

    # 导出
    for o in bpy.context.scene.objects:
        o.select_set(True)

    glb = os.path.join(out_model, 'HERO_001.glb')
    bpy.ops.export_scene.gltf(
        filepath=glb,
        export_format='GLB',
        use_selection=False,
        export_apply=True,
        export_yup=True,
    )
    print('[EXPORT] ' + glb + '  %.2f MB' % (os.path.getsize(glb) / 1024 / 1024))

    fbx = os.path.join(out_model, 'HERO_001.fbx')
    try:
        bpy.ops.export_scene.fbx(filepath=fbx, use_selection=False, path_mode='COPY',
                                 embed_textures=True)
        print('[EXPORT] ' + fbx + '  %.2f MB' % (os.path.getsize(fbx) / 1024 / 1024))
    except Exception as e:
        print('[WARN] fbx export failed:', e)

    blend = os.path.join(out_src, 'HERO_001_stage1.blend')
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    print('[SAVE] ' + blend)


main()
