"""Assemble editable Blender meshes in the game's Y-up local coordinates."""
from math import cos, sin, tau

import bpy
import bmesh
from mathutils import Vector, Matrix


def rgb(hex_code):
    return tuple(((v + .055) / 1.055)**2.4 if v > .04045 else v / 12.92
                 for v in (((hex_code >> shift) & 255) / 255 for shift in (16, 8, 0)))


class Mesh:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.palette = []
        self.lookup = {}

    def face(self, points, color, kind=0):
        # Split only at paint or surface boundaries. Flat normals are kept
        # per loop by Blender and exported with the glTF vertices.
        indices = []
        for x, y, z in points:
            key = (x, -z, y, color, kind)
            if key not in self.lookup:
                self.lookup[key] = len(self.vertices)
                self.vertices.append(key[:3])
                self.palette.append((color, kind))
            indices.append(self.lookup[key])
        if len(set(indices)) >= 3:
            self.faces.append(list(dict.fromkeys(indices)))

    def box(self, center, size, color, kind=0, *, pitch=0, yaw=0, roll=0, bevel=0):
        rotation = (Matrix.Rotation(yaw, 3, 'Y') @ Matrix.Rotation(pitch, 3, 'X')
                    @ Matrix.Rotation(roll, 3, 'Z'))
        origin = Vector(center)
        if bevel:
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1)
            for v in bm.verts:
                v.co = Vector(size) * v.co
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, .49 * min(size)),
                            segments=1, affect='EDGES')
            for face in bm.faces:
                self.face([origin + rotation @ v.co for v in face.verts], color, kind)
            bm.free()
            return
        x, y, z = (d / 2 for d in size)
        points = [origin + rotation @ Vector((a, b, c)) for c in (-z, z)
                  for b in (-y, y) for a in (-x, x)]
        for quad in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 4, 6, 2),
                     (1, 3, 7, 5), (0, 1, 5, 4), (2, 6, 7, 3)):
            self.face([points[i] for i in quad], color, kind)

    def tube(self, a, b, radius, color, kind=0, *, top=None, sides=8):
        a, b = Vector(a), Vector(b)
        axis = (b - a).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        offsets = [u*cos(i*tau/sides) + v*sin(i*tau/sides) for i in range(sides)]
        lo = [a + p * radius for p in offsets]
        hi = [b + p * (radius if top is None else top) for p in offsets]
        self.face(lo[::-1], color, kind)
        self.face(hi, color, kind)
        for i in range(sides):
            self.face([lo[i-1], lo[i], hi[i], hi[i-1]], color, kind)

    def ring(self, center, radius, thickness, color, kind=0, *, sides=24):
        def point(i, j):
            a, b = tau * (i % sides) / sides, tau * (j % 6) / 6
            r = radius + thickness*cos(b)
            return Vector(center) + Vector((r*sin(a), thickness*sin(b), r*cos(a)))
        for i in range(sides):
            for j in range(6):
                self.face([point(i,j), point(i+1,j), point(i+1,j+1), point(i,j+1)], color, kind)

    def build(self, name):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices, [], self.faces)
        if data.validate(verbose=True):
            raise ValueError(f'Invalid mesh: {name}')
        data.update()
        colors = data.color_attributes.new(name='Paint', type='BYTE_COLOR', domain='POINT')
        colors.data.foreach_set('color', [v for c, _ in self.palette for v in (*rgb(c), 1)])
        data.color_attributes.active_color = colors
        kinds = data.attributes.new(name='_kind', type='FLOAT', domain='POINT')
        kinds.data.foreach_set('value', [k for _, k in self.palette])
        if name == 'lugger':
            uv = data.uv_layers.new(name='Grain')
            for loop in data.loops:
                x, neg_z, y = self.vertices[loop.vertex_index]
                uv.data[loop.index].uv = (-neg_z*(.45 if y < .415 else 1.1), (y+x*.49)*1.47)
        obj = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(obj)
        return obj
