"""Build the articulated game library and its editable miniature figure display."""
import sys
from math import radians
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from kit import Mesh
from studio import paint, surface
from villagers import fisher, farmer, baker, merchant
from royals import guard, king
from fish import mackerel
from deer import buck, doe, fawn

PEOPLE = ('body', 'head', 'thigh.L', 'boot.L', 'thigh.R', 'boot.R',
          'sleeve.L', 'hand.L', 'sleeve.R', 'hand.R', 'mantle', 'accessory')
HERD = ('body', 'neck', 'head', 'ear.L', 'ear.R', 'antlers', 'tail', 'front.L',
        'forefoot.L', 'front.R', 'forefoot.R', 'hind.L', 'hindfoot.L', 'hind.R', 'hindfoot.R')


def display(objects):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 22
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1152
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.world = bpy.data.worlds.new('Window light')
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get('Background')
    bg.inputs[0].default_value = (.77, .88, 1, 1)
    bg.inputs[1].default_value = .78
    green = surface('Sea glass', 0x91B9B7)
    stone = surface('Sandstone', 0xE1CDAA)
    gold = surface('Burnished gold', 0xCCA156)
    navy = surface('Harbour blue', 0x285158)

    def slab(name, center, dimensions, mat, bevel):
        bpy.ops.mesh.primitive_cube_add(size=1, location=center)
        obj = bpy.context.object
        obj.name = name
        obj.dimensions = dimensions
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.data.materials.append(mat)
        edge = obj.modifiers.new('Rounded edges', 'BEVEL')
        edge.width, edge.segments = bevel, 5

    slab('Studio', (0,0,-.17), (120,120,.34), green, .03)
    slab('Quay', (0,.6,.51), (4.65,1.09,1.02), navy, .055)
    slab('Brass inlay', (0,.6,.968), (4.671,1.105,.026), gold, .009)
    slab('Coping', (0,.6,1.055), (4.72,1.15,.103), stone, .032)
    for index, name in enumerate(['fisher','merchant','king','guard','baker','farmer']):
        obj = objects[name]
        obj.location = ((index-2.5)*.765, .53, 1.1065)
        obj.rotation_euler.z = radians([15,9,7,-9,-8,-17][index])
    for name,x,y,angle,scale in [('buck',-1.43,-.67,60,1.04),
                                  ('fawn',0,-.99,-22,.69),('doe',1.39,-.63,-65,1)]:
        obj = objects[name]
        obj.location = (x,y,.005)
        obj.rotation_euler.z = radians(angle)
        obj.scale = (scale,)*3

    objects['mackerel'].location = (3.1,0,.25)
    objects['mackerel'].rotation_euler.z = radians(-75)
    for name, obj in objects.items():
        paint(obj)
        obj.asset_mark()
        names = ('body','tail','fin.L','fin.R') if name=='mackerel' else HERD if name in ('doe','buck','fawn') else PEOPLE
        for i, joint in enumerate(names):
            points = [j for j, attr in enumerate(obj.data.attributes['_kind'].data) if int(attr.value)==i]
            if points:
                obj.vertex_groups.new(name=joint).add(points,1,'REPLACE')
    for pos,size,energy,color in [
            ((-3,-4,6),4,645,(1,.86,.69)),((3,1,4),3,370,(.88,.96,1))]:
        bpy.ops.object.light_add(type='AREA', location=pos)
        lamp = bpy.context.object
        lamp.rotation_euler = (Vector((0,0,1))-lamp.location).to_track_quat('-Z','Y').to_euler()
        lamp.data.energy, lamp.data.size, lamp.data.color = energy, size, color
    bpy.ops.object.camera_add(location=(0,-12,4.5))
    camera = scene.camera = bpy.context.object
    camera.name = 'Village and court'
    camera.rotation_euler = (Vector((0,0,1.14))-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.type, camera.data.ortho_scale = 'ORTHO', 5.35
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = objects['king']
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_perspective = 'CAMERA'
            view.shading.color_type = 'VERTEX'
            view.overlay.show_overlays = False


def build(render):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects = {}
    for create in (fisher, farmer, baker, merchant, king, guard, buck, doe, fawn, mackerel):
        model = Mesh()
        create(model)
        obj = objects[create.__name__] = model.build(create.__name__)
        obj.data.calc_loop_triangles()
        print(obj.name, len(obj.data.loop_triangles), 'tris', tuple(round(v,3) for v in obj.dimensions))
    bpy.ops.export_scene.gltf(
        filepath=str(HERE.parent / 'src/cast.glb'), export_format='GLB', export_yup=True,
        export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression',
        export_animations=False, export_materials='NONE', export_attributes=True,
        export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
    display(objects)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'Islanders.blend'), compress=True)
    if render:
        bpy.context.scene.render.filepath = str(HERE / 'Islanders.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    build('--render' in sys.argv)
