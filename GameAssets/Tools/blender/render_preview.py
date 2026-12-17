"""
通用资产预览渲染器
用法：
  blender --background <asset.blend> --python render_preview.py -- <输出目录> <名称> [视角数量]

输出：<名称>_front / _side / _back / _three_quarter .png（1024x1024）
"""
import bpy
import sys
import os
import math
from mathutils import Vector

argv = sys.argv
args = argv[argv.index('--') + 1:] if '--' in argv else []
out_dir = args[0] if args else os.path.join(os.getcwd(), 'Previews')
name = args[1] if len(args) > 1 else 'asset'
res = int(args[2]) if len(args) > 2 else 1024

os.makedirs(out_dir, exist_ok=True)

# ---------------- 渲染设置 ----------------
scene = bpy.context.scene
engines = [e.bl_rna.identifier for e in bpy.types.RenderEngine.__subclasses__()] if False else None
try:
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception:
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except Exception:
        scene.render.engine = 'CYCLES'

scene.render.resolution_x = res
scene.render.resolution_y = res
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
scene.view_settings.view_transform = 'Filmic'
try:
    scene.eevee.taa_render_samples = 64
    scene.eevee.use_gtao = True
except Exception:
    pass

# 世界环境：中性灰棚
world = bpy.data.worlds.new('preview_world') if not scene.world else scene.world
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get('Background')
if bg:
    bg.inputs[0].default_value = (0.055, 0.062, 0.072, 1)
    bg.inputs[1].default_value = 1.0

# ---------------- 计算包围盒 ----------------
meshes = [o for o in scene.objects if o.type == 'MESH']
mn = Vector((1e9, 1e9, 1e9))
mx = Vector((-1e9, -1e9, -1e9))
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        mn = Vector((min(mn.x, w.x), min(mn.y, w.y), min(mn.z, w.z)))
        mx = Vector((max(mx.x, w.x), max(mx.y, w.y), max(mx.z, w.z)))
center = (mn + mx) / 2
size = max(mx.x - mn.x, mx.y - mn.y, mx.z - mn.z)
print('[BBOX] min=%s max=%s size=%.3f' % (tuple(round(v, 3) for v in mn), tuple(round(v, 3) for v in mx), size))

# ---------------- 地台 ----------------
bpy.ops.mesh.primitive_plane_add(size=size * 8, location=(center.x, center.y, mn.z - 0.002))
floor = bpy.context.active_object
fm = bpy.data.materials.new('preview_floor')
fm.use_nodes = True
fb = fm.node_tree.nodes['Principled BSDF']
fb.inputs['Base Color'].default_value = (0.045, 0.048, 0.055, 1)
fb.inputs['Roughness'].default_value = 0.55
floor.data.materials.append(fm)

# ---------------- 三点光 ----------------
def add_light(kind, loc, energy, size_=3.0, color=(1, 1, 1)):
    d = bpy.data.lights.new('L', kind)
    d.energy = energy
    d.color = color
    if kind == 'AREA':
        d.size = size_
    o = bpy.data.objects.new('L', d)
    o.location = loc
    bpy.context.collection.objects.link(o)
    # 指向中心
    direction = center - Vector(loc)
    o.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    return o

add_light('AREA', (center.x + size * 1.5, center.y - size * 1.8, center.z + size * 1.6), 700, size * 2.2, (1.0, 0.96, 0.90))
add_light('AREA', (center.x - size * 1.6, center.y - size * 1.2, center.z + size * 0.9), 260, size * 2.0, (0.72, 0.82, 1.0))
add_light('AREA', (center.x, center.y + size * 2.0, center.z + size * 1.2), 420, size * 2.0, (0.95, 0.90, 1.0))

# ---------------- 相机 ----------------
cam_data = bpy.data.cameras.new('preview_cam')
cam_data.lens = 50
cam = bpy.data.objects.new('preview_cam', cam_data)
bpy.context.collection.objects.link(cam)
scene.camera = cam

dist = size * 2.05


def shoot(angle_deg, tag):
    a = math.radians(angle_deg)
    cam.location = (
        center.x + math.sin(a) * dist,
        center.y - math.cos(a) * dist,
        center.z + size * 0.10
    )
    target = Vector((center.x, center.y, center.z + size * 0.02))
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    path = os.path.join(out_dir, '%s_%s.png' % (name, tag))
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('[RENDER] %s  %.0f KB' % (path, os.path.getsize(path) / 1024))


shoot(0, 'front')
shoot(90, 'side')
shoot(180, 'back')
shoot(35, 'three_quarter')
print('[DONE]')
