"""Build the game library and its editable Blender scene with npm run models."""
from pathlib import Path
import sys

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from kit import Mesh
from buildings import cottage, mill, sails
from coast import lighthouse, lugger


def vegetation(source):
    models = {}
    for line in source.read_text().splitlines():
        if line in ('pine', 'oak', 'rock'):
            mesh = models[line] = Mesh()
        else:
            kind, paint, *values = line.split()
            coords = list(map(float, values))
            mesh.face([coords[i:i+3] for i in (0, 3, 6)], int(paint, 16), int(kind))
    return models


def build(folder, render=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    models = vegetation(folder / 'nature.txt')
    for construct in (cottage, mill, sails, lighthouse, lugger):
        model = models[construct.__name__] = Mesh()
        construct(model)
    objects = {name: model.build(name) for name, model in models.items()}
    for name, obj in objects.items():
        obj.data.calc_loop_triangles()
        print(name, len(obj.data.loop_triangles), 'triangles')
    # Export local geometry before positioning the assets for the studio view.
    bpy.ops.export_scene.gltf(
        filepath=str(folder / 'island.glb'), export_format='GLB', export_yup=True,
        export_meshopt_compression_enable=True, export_meshopt_extension='EXT_meshopt_compression',
        export_animations=False, export_materials='NONE', export_attributes=True,
        export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True,
        export_cameras=False, export_lights=False)
    from studio import stage
    stage(objects)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'Headlands.blend'), compress=True)
    if render:
        bpy.context.scene.render.filepath = str(HERE / 'Headlands.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    build(Path(args[0]), '--render' in args)
