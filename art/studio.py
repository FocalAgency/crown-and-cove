"""A lit, editable library view. Studio geometry stays out of the web export."""
from math import radians
import bpy
from mathutils import Vector
from kit import rgb


def surface(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb(color), 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = mat.diffuse_color
    bsdf.inputs['Roughness'].default_value = .78
    return mat


def paint(obj):
    data = obj.data
    # The landscape shader in Three adds instance tints. Mirror them here
    # without changing the Paint layer used in the actual game.
    summer = {2: 0x43825B, 3: 0x92AB43, 5: 0x978F87}
    if obj.name in ('pine', 'oak', 'rock'):
        colors = data.color_attributes.new(name='Summer', type='FLOAT_COLOR', domain='POINT')
        for dest, src, kind in zip(colors.data, data.color_attributes['Paint'].data, data.attributes['_kind'].data):
            tint = rgb(summer.get(int(kind.value), 0xFFFFFF))
            dest.color = (*[a*b for a, b in zip(src.color, tint)], 1)
        layer = 'Summer'
    else:
        layer = 'Paint'
    mat = surface(obj.name + ' | palette', 0xFFFFFF)
    nodes = mat.node_tree
    stroke = nodes.nodes.new('ShaderNodeVertexColor')
    stroke.layer_name = layer
    stroke.location = (-440, 250)
    nodes.links.new(stroke.outputs['Color'], nodes.nodes.get('Principled BSDF').inputs['Base Color'])
    data.materials.append(mat)


def platform(name, loc, radius, top):
    def disc(suffix, r, z, depth, mat, bevel):
        bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=r, depth=depth, location=(*loc, z))
        obj = bpy.context.object
        obj.name = name + suffix
        obj.data.materials.append(mat)
        mod = obj.modifiers.new('Eased edge', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
    disc(' | porcelain', radius, -.254, .408, bpy.data.materials['Ivory'], .048)
    disc(' | inlay', radius-.023, -.05, .1, top, .025)


def stage(objects):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 20
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1120
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    world = bpy.data.worlds.new('Diffuse skylight')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes.get('Background').inputs[0].default_value = (.69, .82, 1, 1)
    world.node_tree.nodes.get('Background').inputs[1].default_value = .68
    surface('Ivory', 0xF0E6D6)
    turf = surface('Marram grass', 0x9BA665)
    sand = surface('Warm sand', 0xE2C997)
    sea = surface('Shallows', 0x37AFAF)
    backdrop = surface('Sea glass', 0x94B4B2)
    bpy.ops.mesh.primitive_plane_add(size=180, location=(0, 0, -.46))
    bpy.context.object.name = 'Studio floor'
    bpy.context.object.data.materials.append(backdrop)
    platform('Headland', (-4.77, 1.91), 2.05, turf)
    platform('Cottage', (-.16, -.17), 2.04, sand)
    platform('Mill', (4.48, 2.18), 1.95, turf)
    platform('Woods', (-3.55, -3.48), 1.78, turf)
    platform('Harbour', (3.37, -3.64), 2.19, sea)
    poses = {
        'lighthouse': (-4.33, 1.88, 0, 1, -19),
        'cottage': (-.21, -.05, .062, 1.09, 26),
        'mill': (4.5, 2.37, 0, .99, -23),
        'lugger': (3.37, -3.64, 0, 1.14, 68),
        'pine': (-2.79, -3.22, 0, 2.8, 6),
        'oak': (-4.37, -3.56, 0, 1.77, 16),
        'rock': (-3.41, -4.36, 0, .62, -12),
    }
    for obj in objects.values():
        paint(obj)
        obj.asset_mark()
    for name, (x, y, z, scale, angle) in poses.items():
        obj = objects[name]
        obj.location = (x, y, z)
        obj.scale = (scale,)*3
        obj.rotation_euler.z = radians(angle)
    rotor = objects['sails']
    rotor.parent = objects['mill']
    rotor.location = (0, -1.195, 2.98)
    rotor.rotation_euler.y = radians(-34)
    for name, pos, size, power, color in [
        ('Afternoon sun', (-7, -6, 13), 6, 2450, (1, .84, .65)),
        ('Horizon', (6, 6, 10), 7, 1740, (.80, .94, 1)),
    ]:
        bpy.ops.object.light_add(type='AREA', location=pos)
        lamp = bpy.context.object
        lamp.name = name
        lamp.rotation_euler = (-lamp.location).to_track_quat('-Z', 'Y').to_euler()
        lamp.data.energy = power
        lamp.data.shape = 'DISK'
        lamp.data.size = size
        lamp.data.color = color
    bpy.ops.object.camera_add(location=(0, -26, 13.55))
    camera = scene.camera = bpy.context.object
    camera.name = 'Library view'
    camera.rotation_euler = (Vector((0, 0, 1.87)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 16.5
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = objects['lighthouse']
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.region_3d.view_perspective = 'CAMERA'
                view.shading.color_type = 'VERTEX'
                view.overlay.show_overlays = False
