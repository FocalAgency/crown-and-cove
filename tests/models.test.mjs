import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

test('Blender library has complete, instancing-ready meshes at editor scale', async () => {
  const bytes = await readFile(new URL('../src/island.glb', import.meta.url))
  assert.ok(bytes.length < 900_000, 'Keep the compressed stage below 900 KB')
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  const limits = {
    pine: [0.9, 1.25, 430, [1, 2]],
    oak: [0.85, 1.25, 540, [1, 3]],
    rock: [0.45, 1.2, 135, [5]],
    cottage: [2.1, 3.5, 7200, [3, 4, 6]],
    sails: [2, 2.4, 2200, [0]],
    mill: [3.8, 4.9, 7200, [3, 6]],
    lighthouse: [5, 6.2, 11000, [8, 9]],
    lugger: [2, 2.8, 11000, [0]],
  }
  assert.equal(scene.children.length, Object.keys(limits).length)
  for (const [name, [low, high, budget, kinds]] of Object.entries(limits)) {
    const mesh = scene.getObjectByName(name)
    assert.ok(mesh?.isMesh, name)
    assert.deepEqual(mesh.position.toArray(), [0, 0, 0])
    assert.deepEqual(mesh.scale.toArray(), [1, 1, 1])
    const g = mesh.geometry
    g.computeBoundingBox()
    const { min, max } = g.boundingBox
    assert.ok(max.y >= low && max.y <= high && min.y <= 0.02, name + ' pivot and height')
    assert.ok(min.x < 0 && max.x > 0 && min.z < 0 && max.z > 0, name + ' footprint')
    const tris = (g.index?.count ?? g.attributes.position.count) / 3
    assert.ok(tris > 10 && tris <= budget, name + ' triangles ' + tris)
    for (const attr of ['normal', 'color', '_kind']) {
      assert.equal(g.attributes[attr]?.count, g.attributes.position.count, name + ' ' + attr)
      assert.ok(g.attributes[attr].array.every(Number.isFinite))
    }
    const present = new Set(g.attributes._kind.array)
    for (const kind of kinds) assert.ok(present.has(kind), name + ' missing surface ' + kind)
    // Compression must leave even the narrowest details with a visible face.
    const point = (i) => new Vector3().fromBufferAttribute(g.attributes.position, g.index.getX(i))
    const surface = g.attributes._kind
    for (let i = 0; i < g.index.count; i += 3) {
      const a = point(i)
      const normal = point(i + 1)
        .sub(a)
        .cross(point(i + 2).sub(a))
      assert.ok(normal.lengthSq() > 0, name + ' collapsed triangle ' + i / 3)
      const kind = surface.getX(g.index.getX(i))
      assert.equal(surface.getX(g.index.getX(i + 1)), kind, name + ' mixed surface')
      assert.equal(surface.getX(g.index.getX(i + 2)), kind, name + ' mixed surface')
    }
    if (name === 'lugger') assert.ok(g.attributes.uv)
  }
})
